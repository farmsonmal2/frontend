// 서버 이벤트(type)별로 store 액션을 부른다. 진짜 소켓과 mock이 같은 함수로 들어온다.
import { sessionActions, useSessionStore } from '../store/session'
import type { ErrorBody, ServerMessage } from '../types/contract'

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
      break

    // 공무원 웹 + 태블릿
    case 'caption.show':
      sessionActions.applyCaption(msg.payload, msg.ts)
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
