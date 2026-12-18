import { useSessionStore } from '../../store/session'
import styles from './Conversation.module.css'

export default function Conversation() {
  const sign = useSessionStore((s) => s.sign)
  const turns = useSessionStore((s) => s.turns)
  // 되묻기 중에는 공무원 말 대신 내 수어를 이해한 문장(draftText)
  const draftText = useSessionStore((s) => (s.phase === 'confirming' ? s.confirm?.draftText : undefined))
  const recent = turns.slice(-6)

  return (
    <section className={styles.panel} aria-label="공무원 말과 대화 기록">
      <div className={styles.current} aria-live="polite">
        {draftText !== undefined ? (
          <>
            <p className={styles.label}>내 수어를 이렇게 이해했어요</p>
            <p className={styles.text}>{draftText}</p>
            <p className={styles.hint}>아래에서 맞는 뜻을 골라 주세요.</p>
          </>
        ) : (
          sign && (
            <>
              <p className={styles.label}>공무원이 말했어요</p>
              <p className={styles.text}>{sign.easyText}</p>
            </>
          )
        )}
      </div>
      <ul className={styles.history} aria-label="대화 기록">
        {recent.map((t) => (
          <li key={t.id} className={styles.turn}>
            <strong>{t.speaker === 'deaf' ? '나' : '공무원'}</strong> {t.text}
          </li>
        ))}
      </ul>
    </section>
  )
}
