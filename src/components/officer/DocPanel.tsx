import type { DocSource } from '../../types/contract'
import { useFeature, useSessionStore } from '../../store/session'
import styles from './DocPanel.module.css'

const SOURCE_TEXT: Record<DocSource, string> = {
  skill_doc: 'Skill 참고 문서 기준',
  welfare_api: '복지서비스 조회 결과',
}

export default function DocPanel({
  feedbackOpen,
  onFeedbackClick,
}: {
  feedbackOpen: boolean
  onFeedbackClick: () => void
}) {
  const docOn = useFeature('doc-guide')
  const docs = useSessionStore((s) => s.docCards)
  const source = docs?.cards[0] ? SOURCE_TEXT[docs.cards[0].source] : null

  return (
    <section className={styles.panel} aria-label="필요 서류">
      <div className={styles.top}>
        <h2 className={styles.heading}>필요 서류</h2>
        {docOn && docs && (
          <>
            <p className={styles.source}>
              {docs.intent.label}
              {source && ` · ${source}`}
            </p>
            <ul className={styles.cards}>
              {docs.cards.map((c) => (
                <li key={c.name} className={styles.card}>
                  <p className={styles.name}>{c.name}</p>
                  {c.note && <p className={styles.note}>{c.note}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className={styles.bottom}>
        <p className={styles.ask}>쓰다가 불편한 점이 있었나요?</p>
        <button
          type="button"
          className={styles.feedback}
          aria-expanded={feedbackOpen}
          onClick={onFeedbackClick}
        >
          개선 제안
        </button>
      </div>
    </section>
  )
}
