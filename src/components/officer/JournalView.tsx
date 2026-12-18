import type { ConfirmOutcome } from '../../types/contract'
import { useSessionStore } from '../../store/session'
import { fmtClock } from '../common/format'
import styles from './JournalView.module.css'

const OUTCOME_TEXT: Record<ConfirmOutcome, string> = {
  confirmed: '농인이 확인함',
  none_matched: '맞는 것이 없다고 함',
  timeout: '시간 안에 확인하지 못함',
}

export default function JournalView() {
  const journal = useSessionStore((s) => s.journal)
  const ready = useSessionStore((s) => s.journalReady)

  if (!journal) {
    return (
      <main className={styles.page}>
        <h2 className={styles.title}>상담일지</h2>
        <p className={styles.wait} role="status">
          {ready ? '상담일지를 불러오고 있어요' : '상담일지를 만들고 있어요'}
        </p>
      </main>
    )
  }

  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <h2 className={styles.title}>상담일지</h2>
        <span className={styles.ai}>AI가 작성한 초안</span>
        {journal.needsReview && <span className={styles.review}>확인 필요</span>}
      </div>
      <p className={styles.when}>
        {fmtClock(journal.startedAt)} – {fmtClock(journal.endedAt)}
      </p>

      <section className={styles.block}>
        <h3>요약</h3>
        <p className={styles.summary}>{journal.summary}</p>
      </section>

      {journal.docs.length > 0 && (
        <section className={styles.block}>
          <h3>필요 서류{journal.intent && ` · ${journal.intent.label}`}</h3>
          <ul className={styles.docs}>
            {journal.docs.map((d) => (
              <li key={d.name}>
                {d.name}
                {d.note && <span className={styles.note}> ({d.note})</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.block}>
        <h3>대화</h3>
        <ul className={styles.turns}>
          {journal.turns.map((t) => (
            <li key={t.turnId}>
              <span className={styles.who}>
                {t.speaker === 'deaf' ? '농인' : '공무원'} · {fmtClock(t.at)}
              </span>
              {t.text}
            </li>
          ))}
        </ul>
      </section>

      {journal.confirmations.length > 0 && (
        <section className={styles.block}>
          <h3>되묻기 확인</h3>
          <ul className={styles.docs}>
            {journal.confirmations.map((c) => (
              <li key={c.confirmId}>
                {c.glosses.join(', ')} — {OUTCOME_TEXT[c.outcome]}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
