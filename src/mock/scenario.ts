// 서버 없이 쓰는 가짜 서버 (?mock=1). frontend-contract.md 11절 순서.
// 공무원 탭이 "서버" 역할(시나리오를 돌림), 태블릿 탭은 BroadcastChannel로 같은 쪽지를 받고
// confirm.pick을 공무원 탭으로 돌려보낸다. 받은 쪽지는 진짜 소켓과 같은 handleMessage로 들어간다.
import { NORMAL_SPEED, sessionActions } from '../store/session'
import type {
  ClientEventType,
  ClientToServerEvents,
  ConfirmPickPayload,
  FeedbackContext,
  ServerEventType,
  ServerMessage,
  ServerToClientEvents,
  SessionEndReason,
} from '../types/contract'
import { handleMessage, setJournalLoader } from '../ws/handlers'
import type { MockTransport, Side } from '../ws/socket'
import {
  fixtureDocCards,
  fixtureJournal,
  fixtureSkill,
  hospitalDepartmentCards,
  hospitalJournal,
  hospitalRegisterCards,
  hospitalSkill,
} from './officerFixtures'
import { fixtureConfirm, fixtureConfirmOther, OFFICER, officerSign } from './tabletFixtures'

// 시나리오는 backend/README.md의 시연 표. 창구 번호가 HP로 시작하면 병원(8~11번), 아니면 주민센터(1~7번)
// 주민센터 mock은 오늘의 요약(summary-card)까지 켬. 실제 Skill 설정(SKILL.md)에는 아직 없음
const welfare = { ...fixtureSkill, features: ['confirm', 'doc-guide', 'journal', 'summary-card'] }
const hospital = { ...hospitalSkill, features: ['confirm', 'doc-guide', 'journal'] }

const summaryClip = (gloss: string) => ({
  gloss,
  kind: 'word' as const,
  label: gloss,
  clipUrl: `/media/clips/${gloss}.mp4`,
  durationMs: 1200,
})
// 서버(SummaryCard)와 같은 규칙: 보낸 서류 카드와 Skill 문서의 글자만 씀. text는 줄바꿈 없는 한 문단
const summaryDocs = fixtureDocCards.cards.map((c) => (c.note ? `${c.name} (${c.note})` : c.name))
const NEXT = '가까운 읍·면·동 주민센터에 방문하거나 복지로 누리집에서 신청한다. 주소지가 아닌 주민센터에서도 된다.'
const SUMMARY = {
  text: `오늘 상담: 장애인연금 신청. 필요한 서류: ${summaryDocs.join(', ')}. 다음에 할 일: ${NEXT}`,
  topics: ['장애인연금 신청'],
  docs: summaryDocs,
  next: [NEXT],
  clips: ['장애인연금', '신청', '신분증', '통장', '사본', '가져오다'].map(summaryClip),
}

// GET /api/feedback/context 의 mock 응답. 문장과 고른 단어는 화면의 대화 기록에서 가져옴
export function mockFeedbackContext(sentence?: string, picked: string[] = []): FeedbackContext {
  if (!sentence) return {}
  if (picked.length === 0) return { sentence } // 되묻지 않은 문장
  const asked = picked[0] === '장애수당' ? fixtureConfirmOther : fixtureConfirm
  return {
    sentence,
    confirmation: {
      confirmId: asked.confirmId,
      candidates: asked.items.map((it) => it.candidates.map(({ gloss, score }) => ({ gloss, score }))),
      outcome: 'confirmed',
      picked,
    },
  }
}

type Target = Side | 'both'
const SIDES: Side[] = ['officer', 'tablet']
const CONFIRM_TIMEOUT_MS = 15_000

type Wire =
  | { kind: 'who' } // 서버 → 탭들: 접속해 있으면 다시 알려 줘
  | { kind: 'join'; role: Side }
  | { kind: 'leave'; role: Side }
  | { kind: 'event'; role: Side; msg: ServerMessage } // 서버 → 해당 탭
  | { kind: 'client'; from: Side; type: ClientEventType; payload: unknown } // 탭 → 서버

function sleep(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false)
    const onAbort = () => {
      clearTimeout(id)
      resolve(false)
    }
    const id = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve(true)
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export function startMock(role: Side, counter: string): MockTransport {
  const channel = new BroadcastChannel(`sonmal-mock:${counter}`)
  const isServer = role === 'officer'
  const joined = new Set<Side>()
  const seqs: Record<Side, number> = { officer: 0, tablet: 0 }
  const counterNo = Number(counter.match(/(\d+)$/)?.[1] ?? 0)
  const isHospital = counter.startsWith('HP') // 병원 QR = 병원 창구 주소
  const skill = isHospital ? hospital : welfare
  const counterName = isHospital ? `병원 원무 ${counterNo}번 창구` : `○○동 주민센터 ${counterNo}번 창구`

  let sessionId: string | null = null
  let running: AbortController | null = null
  let waitingPick: { confirmId: string; resolve: (p: ConfirmPickPayload | null) => void } | null = null
  let journalTimer: ReturnType<typeof setTimeout> | undefined
  let summaryTimer: ReturnType<typeof setTimeout> | undefined
  let helloTimer: ReturnType<typeof setTimeout> | undefined

  const post = (w: Wire) => channel.postMessage(w)

  // ── 서버 쪽 ──
  function emit<K extends ServerEventType>(to: Target, type: K, payload: ServerToClientEvents[K]) {
    for (const r of to === 'both' ? SIDES : [to]) {
      if (!joined.has(r)) continue // 접속 안 한 쪽에는 안 보냄
      const msg = {
        type,
        v: 1,
        seq: ++seqs[r],
        ts: Date.now(),
        ...(sessionId ? { sessionId } : {}),
        payload,
      } as unknown as ServerMessage
      if (r === role) handleMessage(msg)
      else post({ kind: 'event', role: r, msg })
    }
  }

  const peer = () => ({ officer: joined.has('officer'), tablet: joined.has('tablet') })

  function sendHello(r: Side) {
    emit(r, 'hello', {
      role: r,
      counter: { counterId: counter, name: counterName },
      skill,
      ...(running && sessionId ? { activeSessionId: sessionId } : {}),
      peer: peer(),
      config: {
        kpFpsActive: 30,
        kpFpsIdle: 2,
        confirmTimeoutMs: CONFIRM_TIMEOUT_MS,
        pingIntervalMs: 10_000,
        serverTs: Date.now(),
      },
    })
    emit('both', 'peer.status', peer())
  }

  // 선택을 기다림. 중단되면 null, CONFIRM_TIMEOUT_MS가 지나면 'timeout'
  function waitForPick(confirmId: string, signal: AbortSignal) {
    return new Promise<ConfirmPickPayload | 'timeout' | null>((resolve) => {
      if (signal.aborted) return resolve(null)
      const timer = setTimeout(() => done('timeout'), CONFIRM_TIMEOUT_MS)
      const done = (p: ConfirmPickPayload | 'timeout' | null) => {
        clearTimeout(timer)
        signal.removeEventListener('abort', onAbort)
        waitingPick = null
        resolve(p)
      }
      const onAbort = () => done(null)
      signal.addEventListener('abort', onAbort, { once: true })
      waitingPick = { confirmId, resolve: done }
    })
  }

  // 시연 표의 순서대로. 중간에 sleep이 false(중단)면 바로 끝낸다.
  let captionNo = 0
  let turnNo = 0
  let confirmNo = 0

  // 손을 움직여 단어가 차례로 잡히는 구간. 중단되면 false
  async function signing(captionId: string, glosses: string[], signal: AbortSignal) {
    emit('officer', 'recog.state', { state: 'signing', handsInFrame: true })
    for (let i = 1; i <= glosses.length; i++) {
      if (!(await sleep(700, signal))) return false
      emit('officer', 'recog.partial', { captionId, glosses: glosses.slice(0, i) })
    }
    if (!(await sleep(700, signal))) return false
    emit('officer', 'recog.state', { state: 'processing', handsInFrame: true })
    return true
  }

  function deliver(
    captionId: string,
    turnId: string,
    text: string,
    glosses: string[],
    confirmed?: { confirmId: string; gloss: string },
  ) {
    emit('both', 'caption.show', {
      captionId,
      turnId,
      direction: 'deaf_to_officer',
      status: 'delivered',
      text,
      glosses,
      speak: true,
      ...(confirmed
        ? { confirmId: confirmed.confirmId, confirmed: [{ gloss: confirmed.gloss, highRiskType: 'benefit' as const }] }
        : {}),
    })
    emit('officer', 'recog.state', { state: 'idle', handsInFrame: true })
  }

  // 되묻지 않는 문장
  async function say(glosses: string[], text: string, signal: AbortSignal) {
    const captionId = `cap-${++captionNo}`
    const turnId = `t-${++turnNo}`
    if (!(await sleep(2500, signal))) return false
    if (!(await signing(captionId, glosses, signal))) return false
    if (!(await sleep(500, signal))) return false
    deliver(captionId, turnId, text, glosses)
    return true
  }

  // 되묻는 문장: 첫 단어를 태블릿에서 고르게 하고, 고른 단어로 문장을 만듦
  async function ask(
    glosses: string[],
    request: typeof fixtureConfirm,
    sentence: (gloss: string) => string,
    signal: AbortSignal,
  ) {
    const turnId = `t-${++turnNo}`
    const { candidates } = request.items[0]
    for (;;) {
      const captionId = `cap-${++captionNo}`
      const confirmId = `c-${++confirmNo}`
      const status = { confirmId, captionId, itemCount: request.items.length }
      const caption = { captionId, turnId, direction: 'deaf_to_officer' as const, glosses, speak: false, confirmId }

      if (!(await sleep(1500, signal))) return false
      if (!(await signing(captionId, glosses, signal))) return false

      // 태블릿에는 confirm.request, 공무원에게는 verifying + waiting
      emit('tablet', 'confirm.request', {
        ...request,
        confirmId,
        captionId,
        timeoutMs: CONFIRM_TIMEOUT_MS,
        expiresAt: Date.now() + CONFIRM_TIMEOUT_MS,
      })
      emit('officer', 'caption.show', { ...caption, status: 'verifying' })
      emit('officer', 'confirm.status', { ...status, state: 'waiting', remainingMs: CONFIRM_TIMEOUT_MS })

      const got = await waitForPick(confirmId, signal)
      if (!got) return false
      const outcome = got === 'timeout' ? 'timeout' : got.noneMatched ? 'none_matched' : 'confirmed'
      emit('tablet', 'confirm.closed', { confirmId, outcome })
      emit('officer', 'confirm.status', { ...status, state: 'closed', outcome })

      if (got !== 'timeout' && !got.noneMatched) {
        const gloss = candidates.find((c) => c.candId === got.picks[0]?.candId)?.gloss ?? candidates[0].gloss
        if (!(await sleep(300, signal))) return false
        deliver(captionId, turnId, sentence(gloss), [gloss, ...glosses.slice(1)], { confirmId, gloss })
        return true
      }

      // 시간 초과·"다시 할게요": 전달하지 않음
      if (!(await sleep(300, signal))) return false
      emit('both', 'caption.show', { ...caption, status: 'withheld' })
      emit('officer', 'recog.state', { state: 'idle', handsInFrame: true })
      if (got === 'timeout') return true // 다음 장면으로
      emit('both', 'retry.request', {
        captionId,
        reason: 'NONE_MATCHED',
        message: '다시 한 번 수어로 말해 주세요.',
      })
    }
  }

  // 공무원 말: 자막과 수어. 태블릿에서 다 볼 때까지 기다림
  async function officerSays({ text, glosses }: { text: string; glosses: string[] }, signal: AbortSignal) {
    const sign = officerSign(++turnNo, text, glosses)
    if (!(await sleep(1200, signal))) return false
    const { utteranceId, turnId } = sign
    emit('officer', 'speech.text', { clientUttId: `u-mock-${turnNo}`, utteranceId, turnId, text })
    if (!(await sleep(300, signal))) return false
    emit('tablet', 'sign.play', sign)
    return sleep(glosses.length ? sign.totalMs / NORMAL_SPEED + 800 : 2500, signal)
  }

  async function playWelfare(signal: AbortSignal) {
    if (!(await officerSays(OFFICER.ask, signal))) return
    // 1, 2. 되묻기 (2번은 다른 후보를 골라 문장이 고쳐짐)
    if (!(await ask(['장애인연금', '상담', '오다'], fixtureConfirm, (g) => `${g} 상담하러 왔어요.`, signal))) return
    if (!(await officerSays(OFFICER.pension, signal))) return
    if (!(await ask(['장애인연금', '받다', '원하다'], fixtureConfirmOther, (g) => `${g}도 받고 싶어요.`, signal))) return
    if (!(await officerSays(OFFICER.which, signal))) return

    // 3. 신청 방법 질문  4. 이미 확인한 단어는 다시 안 물음
    if (!(await say(['신청', '어떻게'], '어떻게 신청해요?', signal))) return
    if (!(await say(['장애인연금', '얼마', '받다'], '장애인연금은 얼마 받아요?', signal))) return
    if (!(await officerSays(OFFICER.howMuch, signal))) return
    emit('officer', 'doc.cards', { ...fixtureDocCards, turnId: `t-${turnNo + 1}` })
    if (!(await officerSays(OFFICER.docs, signal))) return

    // 5. 짧은 대답
    if (!(await say(['맞다'], '맞아요.', signal))) return
    if (!(await say(['모르다'], '몰라요.', signal))) return

    // 6. 애매한 동작: 재입력 안내
    if (!(await sleep(2500, signal))) return
    emit('officer', 'recog.state', { state: 'signing', handsInFrame: true })
    if (!(await sleep(900, signal))) return
    emit('officer', 'recog.state', { state: 'processing', handsInFrame: true })
    if (!(await sleep(500, signal))) return
    emit('both', 'retry.request', { captionId: `cap-${++captionNo}`, reason: 'RECOGNITION_LOW', message: '다시 해 주세요.' })
    emit('officer', 'recog.state', { state: 'idle', handsInFrame: true })

    // 7. 감사 (상담 종료는 공무원이 누름)
    if (!(await say(['감사'], '감사합니다.', signal))) return
    await officerSays(OFFICER.thanks, signal)
  }

  async function playHospital(signal: AbortSignal) {
    // 9. 병원 어휘
    if (!(await say(['신청', '원하다'], '신청하고 싶어요.', signal))) return
    if (!(await sleep(800, signal))) return
    emit('officer', 'doc.cards', hospitalRegisterCards)
    // 10. 증상 전달, 진료과 안내
    if (!(await say(['코감기', '심하다', '오다'], '코감기가 심해서 왔어요.', signal))) return
    if (!(await sleep(800, signal))) return
    emit('officer', 'doc.cards', hospitalDepartmentCards)
    // 11. 감사
    await say(['감사'], '감사합니다.', signal)
  }

  async function play(signal: AbortSignal): Promise<void> {
    captionNo = turnNo = confirmNo = 0
    emit('both', 'session.started', {
      sessionId: sessionId!,
      counterId: counter,
      skill,
      startedAt: Date.now(),
    })
    await (isHospital ? playHospital(signal) : playWelfare(signal))
  }

  function begin() {
    if (running) return
    const ac = new AbortController()
    running = ac
    sessionId = `S-mock-${Date.now().toString(36)}`
    void play(ac.signal)
  }

  function finish(reason: SessionEndReason) {
    if (!running || !sessionId) return
    running.abort()
    running = null
    const id = sessionId
    emit('both', 'session.ended', { sessionId: id, reason, endedAt: Date.now(), turns: turnNo })
    if (!isHospital) summaryTimer = setTimeout(() => emit('tablet', 'module.summary-card.show', SUMMARY), 300)
    journalTimer = setTimeout(() => {
      emit('officer', 'journal.ready', { journalId: 'j-1', sessionId: id })
    }, 500)
  }

  // 클라이언트가 서버로 보낸 이벤트
  function onClient(from: Side, type: ClientEventType, payload: unknown) {
    if (type === 'session.start' && from === 'officer') {
      if (!joined.has('tablet')) {
        emit('officer', 'error', { code: 'PEER_OFFLINE', message: '태블릿을 켜 주세요', retryable: true })
        return
      }
      begin()
    } else if (type === 'session.end' && from === 'officer') {
      finish((payload as ClientToServerEvents['session.end']).reason)
    } else if (type === 'confirm.pick' && from === 'tablet') {
      const p = payload as ConfirmPickPayload
      if (waitingPick?.confirmId === p.confirmId) waitingPick.resolve(p)
    }
  }

  // ── 탭 사이 쪽지 ──
  channel.onmessage = (e: MessageEvent<Wire>) => {
    const w = e.data
    switch (w.kind) {
      case 'event':
        if (w.role === role) handleMessage(w.msg)
        break
      case 'who':
        if (!isServer) post({ kind: 'join', role })
        break
      case 'join':
        if (isServer && w.role !== role) {
          joined.add(w.role)
          sendHello(w.role)
        }
        break
      case 'leave':
        if (isServer && w.role !== role) {
          joined.delete(w.role)
          emit('both', 'peer.status', peer())
        }
        break
      case 'client':
        if (isServer) onClient(w.from, w.type, w.payload)
        break
    }
  }

  const onHide = () => post({ kind: 'leave', role })
  window.addEventListener('pagehide', onHide)

  sessionActions.setSocket('open')
  if (isServer) {
    // journal.ready를 받으면 REST 대신 목업 일지를 채움
    setJournalLoader(async (id) => ({ ...(isHospital ? hospitalJournal : fixtureJournal), sessionId: id }))
    joined.add('officer')
    post({ kind: 'who' }) // 먼저 열려 있던 태블릿이 다시 join 하게
    helloTimer = setTimeout(() => sendHello('officer'), 0)
  } else {
    post({ kind: 'join', role })
  }

  return {
    send(type, payload) {
      if (isServer) onClient(role, type, payload)
      else post({ kind: 'client', from: role, type, payload })
      return true
    },
    close() {
      window.removeEventListener('pagehide', onHide)
      clearTimeout(helloTimer)
      clearTimeout(journalTimer)
      clearTimeout(summaryTimer)
      if (isServer) setJournalLoader(null)
      running?.abort()
      running = null
      post({ kind: 'leave', role })
      channel.close()
    },
  }
}
