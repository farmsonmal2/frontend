import type { RecogState } from '../../types/contract'
import { useSessionStore } from '../../store/session'
import CameraView from './CameraView'
import styles from './RecogPanel.module.css'

const STATE_TEXT: Record<RecogState, string> = {
  idle: '대기 중이에요',
  signing: '수어를 보고 있어요',
  processing: '문장을 만들고 있어요',
}

export default function RecogPanel() {
  const recog = useSessionStore((s) => s.recog)

  return (
    <div className={styles.row}>
      <CameraView />

      <section className={styles.status} aria-label="수어 인식 상태">
        <p className={styles.label}>수어 인식</p>
        <p className={styles.state} aria-live="polite">
          {STATE_TEXT[recog.state]}
        </p>
        {recog.handsInFrame ? (
          <p className={styles.sub}>손이 화면 안에 있어요</p>
        ) : (
          <p className={styles.handsOut} role="alert">
            손이 화면 밖에 있어요
          </p>
        )}
      </section>
    </div>
  )
}
