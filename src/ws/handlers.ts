// 서버 이벤트(type)별로 store 액션을 부른다. 진짜 소켓과 mock이 같은 함수로 들어온다.
import { sessionActions, useSessionStore } from '../store/session'
import type { CaptionShowPayload, ErrorBody, Journal, ServerMessage } from '../types/contract'

const ERROR_SHOW_MS = 6000
let errorTimer: ReturnType<typeof setTimeout> | undefined

// 오류·다시 해 달라는 안내는 잠깐 보여 주고 지움 (message는 서버가 준 것 그대로)
function showNotice(body: ErrorBody) {
  clearTimeout(errorTimer)
  sessionActions.setError(body)
  errorTimer = setTimeout(() => {
    if (useSessionStore.getState().error === body) sessionActions.setError(null)
  }, ERROR_SHOW_MS)
}

// ── 공무원 웹: speak=true인 문장을 ko-KR로 읽기 (captionId마다 한 번) ──
const spoken = new Set<string>()

function speakOnce(p: CaptionShowPayload) {
  if (!p.speak || !p.text || spoken.has(p.captionId)) return
  if (useSessionStore.getState().role !== 'officer' || !('speechSynthesis' in window)) return
  spoken.add(p.captionId)
  const u = new SpeechSynthesisUtterance(p.text)
  u.lang = 'ko-KR'
  window.speechSynthesis.speak(u)
}

// ── 상담일지: GET {VITE_API_URL}/sessions/{sessionId}/journal ──
const JOURNAL_RETRY_MS = 1500
export type JournalLoader = (sessionId: string) => Promise<Journal>
const NOT_READY = 'JOURNAL_NOT_READY'

const fetchJournal: JournalLoader = async (sessionId) => {
  const base = import.meta.env.VITE_API_URL as string | undefined
  if (!base) throw new Error('VITE_API_URL이 없어요')
  const token = (import.meta.env.VITE_DEVICE_TOKEN_OFFICER as string | undefined) ?? ''
  const res = await fetch(`${base.replace(/\/$/, '')}/sessions/${encodeURIComponent(sessionId)}/journal`, {
    headers: { 'X-Device-Token': token },
  })
  if (res.ok) return (await res.json()) as Journal
  const body = (await res.json().catch(() => null)) as { code?: unknown; message?: unknown } | null
  // 404라도 아직 만드는 중일 때만 다시 시도. SESSION_NOT_FOUND 등은 서버 message를 보여 줌
  if (body?.code === NOT_READY) throw new Error(NOT_READY)
  throw new Error(typeof body?.message === 'string' ? body.message : `HTTP ${res.status}`)
}

let loadJournal: JournalLoader = fetchJournal
/** mock이 목업 일지를 돌려주는 로더로 바꿈. null이면 진짜 REST */
export function setJournalLoader(fn: JournalLoader | null) {
  loadJournal = fn ?? fetchJournal
}

async function fillJournal(sessionId: string) {
  const still = () => useSessionStore.getState().journalReady?.sessionId === sessionId
  for (let tryNo = 0; tryNo < 2; tryNo++) {
    try {
      const journal = await loadJournal(sessionId)
      if (still()) sessionActions.setJournal(journal)
      return
    } catch (e) {
      // JOURNAL_NOT_READY는 잠깐 뒤 한 번만 다시
      if (tryNo === 0 && e instanceof Error && e.message === NOT_READY) {
        await new Promise((r) => setTimeout(r, JOURNAL_RETRY_MS))
        if (!still()) return
        continue
      }
      if (still()) {
        showNotice({
          code: NOT_READY,
          message: e instanceof Error && e.message !== NOT_READY ? e.message : '상담일지를 아직 불러오지 못했어요.',
          retryable: true,
        })
      }
      return
    }
  }
}

function handleError(e: ErrorBody) {
  if (e.code === 'BAD_PICK') sessionActions.reopenConfirm()
  else if (e.code === 'CONFIRM_EXPIRED') sessionActions.dropConfirm()
  showNotice(e)
}

export function handleMessage(msg: ServerMessage): void {
  switch (msg.type) {
    case 'hello':
      sessionActions.applyHello(msg.payload)
      break
    case 'peer.status':
      sessionActions.setPeer(msg.payload)
      break
    case 'session.started':
      spoken.clear()
      sessionActions.startSession(msg.payload)
      break
    case 'session.ended':
      sessionActions.endSession({ endedAt: msg.payload.endedAt })
      break
    case 'pong':
      break // 시각 맞추기는 socket.ts에서 처리
    case 'error':
      handleError(msg.payload)
      break

    // 공무원 웹
    case 'recog.state':
      sessionActions.applyRecogState(msg.payload)
      break
    case 'recog.partial':
      sessionActions.applyRecogPartial(msg.payload)
      break
    case 'confirm.status':
      sessionActions.applyConfirmStatus(msg.payload)
      break
    case 'speech.text':
      sessionActions.applySpeechText(msg.payload, msg.ts)
      break
    case 'doc.cards':
      sessionActions.applyDocCards(msg.payload)
      break
    case 'journal.ready':
      sessionActions.applyJournalReady(msg.payload)
      void fillJournal(msg.payload.sessionId)
      break

    // 공무원 웹 + 태블릿
    case 'caption.show':
      sessionActions.applyCaption(msg.payload, msg.ts)
      speakOnce(msg.payload)
      break
    case 'retry.request':
      showNotice({ code: msg.payload.reason, message: msg.payload.message, retryable: true })
      break

    // 태블릿
    case 'sign.play':
      sessionActions.showSignPlay(msg.payload)
      break
    case 'confirm.request':
      sessionActions.requestConfirm(msg.payload)
      break
    case 'confirm.closed':
      sessionActions.closeConfirm(msg.payload)
      break
    case 'module.summary-card.show':
      sessionActions.setSummary(msg.payload)
      break

    default: {
      const unknown: never = msg
      console.warn('[ws] 처리하지 않는 이벤트', unknown)
    }
  }
}
