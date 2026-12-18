import { useEffect, useRef, useState } from 'react'
import { useSessionStore } from '../../store/session'
import { startTalk } from './micInput'
import styles from './TalkButton.module.css'

// 누르는 동안 마이크를 켜서 서버로 보냄 (micInput.ts)
export default function TalkButton() {
  const offline = useSessionStore((s) => s.socket !== 'open')
  const [holding, setHolding] = useState(false)
  const [live, setLive] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const stopRef = useRef<(() => void) | null>(null)

  const end = () => {
    const stop = stopRef.current
    if (!stop) return
    stopRef.current = null
    stop()
    setHolding(false)
    setLive(false)
  }
  const start = () => {
    if (stopRef.current || offline) return
    setHolding(true)
    setNotice(null)
    const stop = startTalk({
      live: () => {
        if (stopRef.current === stop) setLive(true)
      },
      notice: (text) => {
        if (stopRef.current === stop) end()
        setNotice(text)
      },
    })
    stopRef.current = stop
  }

  // 화면에서 사라지면(상담 종료 등) 마이크를 끔. 연결이 끊기면 disabled라 pointerup이 안 와서 여기서 끝냄
  useEffect(() => {
    const unsubscribe = useSessionStore.subscribe((s) => {
      if (s.socket !== 'open') end()
    })
    return () => {
      unsubscribe()
      stopRef.current?.()
    }
  }, [])

  return (
    <>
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
        {!holding ? '누르고 있는 동안 말하기' : live ? '듣고 있어요' : '마이크 준비 중…'}
      </button>
      {notice && (
        <p className={styles.notice} role="alert">
          {notice}
        </p>
      )}
    </>
  )
}
