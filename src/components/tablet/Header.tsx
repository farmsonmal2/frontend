import { selectTabletPhase, useSessionStore } from '../../store/session'
import styles from './Header.module.css'

function counterNumber(counterId: string | null): string {
  const m = counterId?.match(/(\d+)$/)
  return m ? String(Number(m[1])) : '-'
}

export default function Header() {
  const counterId = useSessionStore((s) => s.counterId)
  const counterName = useSessionStore((s) => s.counterName)
  const phase = useSessionStore(selectTabletPhase)
  const inSession = phase !== 'waiting' && phase !== 'ended'
  const live = inSession && phase !== 'offline'

  return (
    <header className={styles.header}>
      <div className={styles.badge} aria-label={`${counterNumber(counterId)}번 창구`}>
        <span aria-hidden="true">{counterNumber(counterId)}</span>
      </div>
      <div className={styles.titles}>
        <h1 className={styles.name}>{counterName ?? counterId ?? ''}</h1>
        {live && (
          <p className={styles.live}>
            <span className={styles.dot} aria-hidden="true" />
            통역이 켜져 있어요
          </p>
        )}
      </div>
    </header>
  )
}
