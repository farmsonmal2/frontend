import { useState } from 'react'
import { useSessionStore } from '../../store/session'
import styles from './TalkButton.module.css'

// 누르는 동안 audio.start → 바이너리 → audio.end (마이크 연결은 디바이스 모듈 단계에서)
export default function TalkButton({
  onHoldStart,
  onHoldEnd,
}: {
  onHoldStart?: () => void
  onHoldEnd?: () => void
}) {
  const offline = useSessionStore((s) => s.socket !== 'open')
  const [holding, setHolding] = useState(false)

  const start = () => {
    if (holding || offline) return
    setHolding(true)
    onHoldStart?.()
  }
  const end = () => {
    if (!holding) return
    setHolding(false)
    onHoldEnd?.()
  }

  return (
    <button
      type="button"
      className={`${styles.btn} ${holding ? styles.holding : ''}`}
      disabled={offline}
      aria-pressed={holding}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        start()
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault()
          start()
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') end()
      }}
      onBlur={end}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="9" y="3" width="6" height="12" rx="3" stroke="currentColor" strokeWidth="2" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      누르고 있는 동안 말하기
    </button>
  )
}
