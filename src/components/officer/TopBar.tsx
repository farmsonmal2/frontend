import { useEffect, useState } from 'react'
import { useSessionStore } from '../../store/session'
import { fmtElapsed } from '../common/format'
import styles from './TopBar.module.css'

function Elapsed() {
  const startedAt = useSessionStore((s) => s.startedAt)
  const endedAt = useSessionStore((s) => s.endedAt)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (endedAt) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [endedAt])
  if (!startedAt) return null
  return <span className={styles.time}>상담 {fmtElapsed((endedAt ?? now) - startedAt)}</span>
}

export default function TopBar({
  view,
  onStart,
  onEnd,
}: {
  view: 'waiting' | 'active' | 'ended'
  onStart?: () => void
  onEnd?: () => void
}) {
  const counterName = useSessionStore((s) => s.counterName ?? s.counterId ?? '')
  const skill = useSessionStore((s) => s.skill)
  const tablet = useSessionStore((s) => s.peer.tablet)

  return (
    <header className={styles.bar}>
      <strong className={styles.brand}>손말</strong>
      <p className={styles.where}>
        {counterName}
        {skill && ` · ${skill.name} ${skill.version}`}
      </p>
      <p className={styles.peer}>
        <span className={`${styles.dot} ${tablet ? styles.on : styles.off}`} aria-hidden="true" />
        태블릿 {tablet ? '연결됨' : '연결 안 됨'}
      </p>
      {view !== 'waiting' && <Elapsed />}
      {view === 'active' && (
        <button type="button" className={styles.btn} onClick={onEnd}>
          상담 종료
        </button>
      )}
      {view !== 'active' && (
        <button type="button" className={styles.btn} onClick={onStart}>
          상담 시작
        </button>
      )}
    </header>
  )
}
