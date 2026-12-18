import { useEffect, useState } from 'react'
import { useFeature, useSessionStore, type ConfirmWait, type DeafEntry, type LogEntry } from '../../store/session'
import { fmtClock } from '../common/format'
import styles from './ConversationLog.module.css'

function Remaining({ wait }: { wait: ConfirmWait }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [wait.confirmId, wait.receivedAt])
  const left = Math.max(0, wait.remainingMs - (now - wait.receivedAt))
  return <span>남은 시간 {Math.ceil(left / 1000)}초</span>
}

function DeafCard({ e, wait }: { e: DeafEntry; wait: ConfirmWait | null }) {
  const confirmOn = useFeature('confirm')
  const waiting = wait?.captionId === e.id
  return (
    <li className={styles.card}>
      <p className={styles.meta}>농인 · {fmtClock(e.at)}</p>
      {e.status === 'verifying' && (
        <>
          <p className={styles.muted}>농인이 확인하고 있어요</p>
          {waiting && (
            <p className={styles.note}>
              <Remaining wait={wait} />
            </p>
          )}
        </>
      )}
      {(e.status === 'delivered' || e.status === 'fallback') && (
        <>
          <p className={styles.text}>{e.text}</p>
          {e.status === 'fallback' && <p className={styles.note}>문장 다듬기 없이 전달됨</p>}
          {confirmOn && e.confirmed && e.confirmed.length > 0 && (
            <p className={styles.confirmed}>
              <span aria-hidden="true">✓ </span>농인 확인함 · {e.confirmed.map((c) => c.gloss).join(', ')}
            </p>
          )}
        </>
      )}
      {e.status === 'withheld' && (
        <p className={styles.withheld}>농인 확인을 받지 못해 전달하지 않았어요</p>
      )}
    </li>
  )
}

function Entry({ e, wait }: { e: LogEntry; wait: ConfirmWait | null }) {
  if (e.kind === 'deaf') return <DeafCard e={e} wait={wait} />
  return (
    <li className={`${styles.card} ${styles.mine}`}>
      <p className={styles.meta}>나 · {fmtClock(e.at)}</p>
      <p className={styles.text}>{e.text}</p>
      <p className={styles.note}>태블릿에 수어로 보여 줬어요</p>
    </li>
  )
}

export default function ConversationLog() {
  const log = useSessionStore((s) => s.log)
  const partial = useSessionStore((s) => s.partial)
  const wait = useSessionStore((s) => s.confirmWait)

  return (
    <section className={styles.section} aria-label="대화">
      <h2 className={styles.heading}>대화</h2>
      <ul className={styles.list}>
        {log.map((e) => (
          <Entry key={e.id} e={e} wait={wait} />
        ))}
        {partial && (
          <li className={`${styles.card} ${styles.partial}`}>
            <p className={styles.meta}>농인</p>
            <p className={styles.muted}>{partial.glosses.join(' ')}</p>
            {wait?.captionId === partial.captionId && <p className={styles.note}>확인 대기 중</p>}
          </li>
        )}
      </ul>
    </section>
  )
}
