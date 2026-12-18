// 오늘의 요약 (module.summary-card.show). 화면 구성안 PDF 6쪽.
import { useEffect, useMemo, useState } from 'react'
import { sessionActions, useSessionStore } from '../../store/session'
import SignPlayer from './SignPlayer'
import styles from './SummaryView.module.css'

const AUTO_BACK_MS = 60_000

export default function SummaryView() {
  const summary = useSessionStore((s) => s.summary)
  const slow = useSessionStore((s) => s.slow)
  const [run, setRun] = useState(0)
  const [index, setIndex] = useState(-1)

  // 화면 구성안: 1분 뒤 처음 화면으로
  useEffect(() => {
    const id = setTimeout(() => sessionActions.backToStart(), AUTO_BACK_MS)
    return () => clearTimeout(id)
  }, [])

  const clips = useMemo(() => summary?.clips ?? [], [summary])
  // SignPlayer가 다시 시작하지 않도록 값이 바뀔 때만 새로 만듦
  const own = useMemo(
    () => ({ clips, run, onIndex: setIndex, onEnd: () => setIndex(clips.length) }),
    [clips, run],
  )

  if (!summary) return null

  // 서버가 나눠 보낸 값이 있으면 칸으로, 없으면 text 그대로
  const sections = [
    { title: '신청한 것', items: summary.topics ?? [] },
    { title: '필요한 서류', items: summary.docs ?? [] },
    { title: '다음에 할 일', items: summary.next ?? [] },
  ].filter((x) => x.items.length > 0)

  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <h2 className={styles.title}>오늘 상담 요약</h2>
        <p className={styles.auto}>이 화면은 1분 뒤 처음 화면으로 돌아가요</p>
      </div>

      <div className={styles.body}>
        <section className={styles.stage} aria-label="요약 수어 영상">
          <div className={styles.frame}>
            <SignPlayer className={styles.video} own={own} />
            {clips.length > 0 && (
              <p className={styles.count}>
                수어 영상 {Math.min(Math.max(index + 1, 1), clips.length)} / {clips.length}
              </p>
            )}
          </div>
          {clips.length > 0 && (
            <ul className={styles.chips} aria-label="수어 단어">
              {clips.map((c, i) => {
                const state = i === index ? 'now' : i < index ? 'past' : 'next'
                return (
                  <li
                    key={`${c.gloss}-${i}`}
                    className={`${styles.chip} ${styles[state]}`}
                    aria-current={state === 'now' ? 'true' : undefined}
                  >
                    {c.label}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className={styles.text} aria-label="요약">
          {sections.length > 0 ? (
            sections.map((x) => (
              <div key={x.title} className={styles.section}>
                <h3 className={styles.label}>{x.title}</h3>
                <ul className={styles.items}>
                  {x.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            ))
          ) : (
            <p className={styles.card}>{summary.text}</p>
          )}
          <p className={styles.ai}>이 요약은 AI가 만들었어요. 다른 점이 있으면 공무원에게 알려 주세요.</p>
        </section>
      </div>

      <div className={styles.actions}>
        {clips.length > 0 && (
          <button
            type="button"
            className={styles.replay}
            onClick={() => {
              setIndex(-1)
              setRun((r) => r + 1)
            }}
          >
            수어로 다시 보기
          </button>
        )}
        {clips.length > 0 && (
          <button type="button" className={styles.slow} aria-pressed={slow} onClick={() => sessionActions.toggleSlow()}>
            천천히 보기
          </button>
        )}
        <button type="button" className={styles.home} onClick={() => sessionActions.backToStart()}>
          처음 화면으로
        </button>
      </div>
    </main>
  )
}
