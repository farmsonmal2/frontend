// 서버 없이 쓰는 가짜 서버 (?mock=1). frontend-contract.md 11절 순서.
// 공무원 탭이 "서버" 역할(시나리오를 돌림), 태블릿 탭은 BroadcastChannel로 같은 쪽지를 받고
// confirm.pick을 공무원 탭으로 돌려보낸다. 받은 쪽지는 진짜 소켓과 같은 handleMessage로 들어간다.
import { sessionActions } from '../store/session'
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
import { fixtureDocCards, fixtureJournal, fixtureSkill } from './officerFixtures'
import { fixtureConfirm, fixtureSign } from './tabletFixtures'

// mock은 오늘의 요약(summary-card)까지 켠 Skill
const skill = { ...fixtureSkill, features: ['confirm', 'doc-guide', 'journal', 'summary-card'] }

const summaryClip = (gloss: string) => ({
  gloss,
  kind: 'word' as const,
  label: gloss,
  clipUrl: `/media/clips/${gloss}.mp4`,
  durationMs: 1200,
})
// 서버(SummaryCard)와 같은 모양: text는 줄바꿈 없는 한 문단, 나눠 보여 줄 값이 따로 옴
const SUMMARY = {
  text: '오늘 상담: 장애인연금 신청. 필요한 서류: 신분증, 통장 사본 (본인 이름으로 된 것). 다음에 할 일: 주소지 읍·면·동 주민센터에 방문해 신청한다.',
  topics: ['장애인연금 신청'],
  docs: ['신분증', '통장 사본 (본인 이름으로 된 것)'],
  next: ['주소지 읍·면·동 주민센터에 방문해 신청한다.'],
  clips: ['장애인연금', '신청', '신분증', '통장', '사본', '가져오다'].map(summaryClip),
}

// GET /api/feedback/context 의 mock 응답. 문장과 고른 단어는 화면의 대화 기록에서 가져옴
export function mockFeedbackContext(sentence?: string, picked: string[] = []): FeedbackContext {
  if (!sentence) return {}
  return {
    sentence,
    confirmation: {
      confirmId: fixtureConfirm.confirmId,
      candidates: fixtureConfirm.items.map((it) => it.candidates.map(({ gloss, score }) => ({ gloss, score }))),
      outcome: 'confirmed',
      picked,
    },
  }
}

type Target = Side | 'both'
const SIDES: Side[] = ['officer', 'tablet']
const CONFIRM_TIMEOUT_MS = 15_000
const DEAF_TURN = 't-1'
const GLOSSES = ['장애인연금', '신청', '오다']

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
      counter: { counterId: counter, name: `○○동 주민센터 ${counterNo}번 창구` },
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

  // 11절 순서. 중간에 sleep이 false(중단)면 바로 끝낸다.
  async function play(signal: AbortSignal): Promise<void> {
    emit('both', 'session.started', {
      sessionId: sessionId!,
      counterId: counter,
      skill,
      startedAt: Date.now(),
    })

    let n = 1
    let pick: ConfirmPickPayload
    for (;;) {
      const captionId = `cap-${n}`
      const confirmId = `c-${n}`

      if (!(await sleep(600, signal))) return
      emit('officer', 'recog.state', { state: 'signing', handsInFrame: true })
      for (let i = 1; i <= GLOSSES.length; i++) {
        if (!(await sleep(700, signal))) return
        emit('officer', 'recog.partial', { captionId, glosses: GLOSSES.slice(0, i) })
      }
      if (!(await sleep(700, signal))) return
      emit('officer', 'recog.state', { state: 'processing', handsInFrame: true })

      // 되묻기: 태블릿에는 confirm.request, 공무원에게는 verifying + waiting
      emit('tablet', 'confirm.request', {
        ...fixtureConfirm,
        confirmId,
        captionId,
        timeoutMs: CONFIRM_TIMEOUT_MS,
        expiresAt: Date.now() + CONFIRM_TIMEOUT_MS,
      })
      emit('officer', 'caption.show', {
        captionId,
        turnId: DEAF_TURN,
        direction: 'deaf_to_officer',
        status: 'verifying',
        glosses: GLOSSES,
        speak: false,
        confirmId,
      })
      emit('officer', 'confirm.status', {
        confirmId,
        captionId,
        state: 'waiting',
        itemCount: fixtureConfirm.items.length,
        remainingMs: CONFIRM_TIMEOUT_MS,
      })

      const got = await waitForPick(confirmId, signal)
      if (!got) return
      if (got === 'timeout') {
        // 시간 초과: confirm.closed(timeout) → confirm.status(closed) → caption.show(withheld)
        emit('tablet', 'confirm.closed', { confirmId, outcome: 'timeout' })
        emit('officer', 'confirm.status', {
          confirmId,
          captionId,
          state: 'closed',
          itemCount: fixtureConfirm.items.length,
          outcome: 'timeout',
        })
        emit('both', 'caption.show', {
          captionId,
          turnId: DEAF_TURN,
          direction: 'deaf_to_officer',
          status: 'withheld',
          glosses: GLOSSES,
          speak: false,
          confirmId,
        })
        emit('officer', 'recog.state', { state: 'idle', handsInFrame: true })
        return
      }
      pick = got

      const outcome = pick.noneMatched ? 'none_matched' : 'confirmed'
      emit('tablet', 'confirm.closed', { confirmId, outcome })
      emit('officer', 'confirm.status', {
        confirmId,
        captionId,
        state: 'closed',
        itemCount: fixtureConfirm.items.length,
        outcome,
      })
      if (!pick.noneMatched) break

      // "다시 할게요": 전달하지 않고 다시 해 달라고 한 뒤 처음부터 다시
      if (!(await sleep(300, signal))) return
      emit('both', 'caption.show', {
        captionId,
        turnId: DEAF_TURN,
        direction: 'deaf_to_officer',
        status: 'withheld',
        glosses: GLOSSES,
        speak: false,
        confirmId,
      })
      emit('both', 'retry.request', {
        captionId,
        reason: 'NONE_MATCHED',
        message: '다시 한 번 수어로 말해 주세요.',
      })
      emit('officer', 'recog.state', { state: 'idle', handsInFrame: true })
      n += 1
    }

    // 고른 후보로 문장을 만들어 전달
    const picked = fixtureConfirm.items[0].candidates.find((c) => c.candId === pick.picks[0]?.candId)
    const gloss = picked?.gloss ?? fixtureConfirm.items[0].candidates[0].gloss
    if (!(await sleep(300, signal))) return
    emit('both', 'caption.show', {
      captionId: `cap-${n}`,
      turnId: DEAF_TURN,
      direction: 'deaf_to_officer',
      status: 'delivered',
      text: fixtureConfirm.draftText.replace('장애인연금', gloss),
      glosses: [gloss, ...GLOSSES.slice(1)],
      speak: true,
      confirmId: `c-${n}`,
      confirmed: [{ gloss, highRiskType: 'benefit' }],
    })
    emit('officer', 'recog.state', { state: 'idle', handsInFrame: true })

    if (!(await sleep(800, signal))) return
    emit('officer', 'doc.cards', fixtureDocCards)

    if (!(await sleep(1200, signal))) return
    emit('officer', 'speech.text', {
      clientUttId: 'u-mock-1',
      utteranceId: fixtureSign.utteranceId,
      turnId: fixtureSign.turnId,
      text: fixtureSign.text,
    })

    if (!(await sleep(300, signal))) return
    emit('tablet', 'sign.play', fixtureSign)
    // sign.play까지만 자동. 상담 종료는 공무원이 session.end를 보낼 때만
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
    emit('both', 'session.ended', { sessionId: id, reason, endedAt: Date.now(), turns: 2 })
    summaryTimer = setTimeout(() => emit('tablet', 'module.summary-card.show', SUMMARY), 300)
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
    setJournalLoader(async (id) => ({ ...fixtureJournal, sessionId: id }))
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
