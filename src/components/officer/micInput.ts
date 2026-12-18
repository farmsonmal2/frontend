// 누르고 말하기 한 번: audio.start → PCM 바이너리(100ms) → audio.end (frontend-contract.md 3절)
import { useSessionStore } from '../../store/session'
import { createMicCapture } from '../../vendor/device-web/mic'
import { send, sendAudio } from '../../ws/socket'

export interface TalkEvents {
  live(): void // 첫 음성을 보냄 (이때부터 말하면 됨)
  notice(text: string): void // 말한 게 전달되지 않았을 때의 안내
}

// 앞 발화의 audio.end를 보낸 뒤에 다음 발화를 시작 (AUDIO_ALREADY_OPEN 방지)
let queue: Promise<void> = Promise.resolve()

// 연결이 끊겨 audio.end를 못 보낸 발화. 서버는 열린 채로 두므로 다음 발화 전에 닫음
let unclosed: { clientUttId: string; durationMs: number; sessionId: string } | null = null

function micMessage(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return '마이크가 차단돼 있어요. 주소창 옆 설정에서 마이크를 허용해 주세요.'
  if (name === 'NotFoundError') return '마이크를 찾지 못했어요. 연결을 확인해 주세요.'
  if (name === 'NotReadableError') return '다른 프로그램이 마이크를 쓰고 있는지 확인해 주세요.'
  return '마이크를 켜지 못했어요.'
}

const inSession = () => {
  const s = useSessionStore.getState()
  return !!s.sessionId && s.phase !== 'ended'
}

/** 버튼을 누를 때 부르고, 돌려받은 함수를 뗄 때 부름 */
export function startTalk(events: TalkEvents): () => void {
  const clientUttId = `u-${Math.random().toString(36).slice(2, 10)}`
  let released = false
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = () => {
      released = true
      resolve()
    }
  })

  const talk = async () => {
    if (released) return
    if (!navigator.mediaDevices) return events.notice('https 주소에서만 마이크를 쓸 수 있어요.')
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    try {
      // 허용 창에 답하는 동안 버튼에서 손을 뗀 경우
      if (released) return events.notice('마이크가 준비됐어요. 버튼을 누른 채로 말해 주세요.')
      const mic = createMicCapture({ stream })
      let sending = false
      await mic.start((pcm) => {
        if (!sending) {
          if (released || !inSession()) return
          if (unclosed?.sessionId === useSessionStore.getState().sessionId) {
            const { clientUttId: id, durationMs } = unclosed
            if (send('audio.end', { clientUttId: id, durationMs })) unclosed = null
          }
          sending = send('audio.start', { clientUttId, sampleRate: 16000, format: 'pcm_s16le' })
          if (!sending) return
          events.live()
        }
        sendAudio(pcm)
      })
      await held
      const { durationMs } = await mic.stop() // 남은 소리를 마저 보낸 뒤 끝남
      if (sending) {
        const sessionId = useSessionStore.getState().sessionId
        if (inSession() && !send('audio.end', { clientUttId, durationMs }))
          unclosed = { clientUttId, durationMs, sessionId: sessionId! }
      } else events.notice('너무 짧았어요. “듣고 있어요”가 보이면 말해 주세요.')
    } finally {
      stream.getTracks().forEach((t) => t.stop())
    }
  }

  queue = queue.then(talk).catch((e) => events.notice(micMessage(e)))
  return release
}
