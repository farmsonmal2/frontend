import { sessionActions, useSessionStore } from '../../store/session'
import SignPlayer from './SignPlayer'
import styles from './SignStage.module.css'

export default function SignStage({ replayEnabled }: { replayEnabled: boolean }) {
  const sign = useSessionStore((s) => s.sign)
  const playIndex = useSessionStore((s) => s.playIndex)
  const confirm = useSessionStore((s) => s.confirm)
  const previewCandId = useSessionStore((s) => s.previewCandId)
  const slow = useSessionStore((s) => s.slow)

  const previewLabel = confirm?.items
    .flatMap((it) => it.candidates)
    .find((c) => c.candId === previewCandId)?.label

  const clips = sign?.clips ?? []

  return (
    <section className={styles.stage} aria-label="수어 영상">
      <div className={styles.frame}>
        <SignPlayer className={styles.video} />
        <div className={styles.tools}>
          {clips.length > 0 && (
            <button
              type="button"
              className={styles.tool}
              disabled={!replayEnabled}
              onClick={() => sessionActions.replay()}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              수어 다시 보기
            </button>
          )}
          <button type="button" className={styles.tool} aria-pressed={slow} onClick={() => sessionActions.toggleSlow()}>
            천천히 보기
          </button>
        </div>
      </div>
      <div className={styles.words}>
        {previewLabel ? (
          <p className={styles.preview} aria-live="polite">
            {previewLabel}
          </p>
        ) : (
          clips.length > 0 && (
            <ul className={styles.chips} aria-label="수어 단어">
              {clips.map((c, i) => {
                const state = i === playIndex ? 'now' : i < playIndex ? 'past' : 'next'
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
          )
        )}
      </div>
    </section>
  )
}
