import type { RecogState } from '../../types/contract'
import { useSessionStore } from '../../store/session'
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
      {/* 웹캠 미리보기 자리. 거울 반전은 화면(CSS)만, 전송 좌표는 원본 */}
      <div className={styles.cam}>
        <svg viewBox="0 0 160 100" className={styles.camSvg} aria-hidden="true">
          <circle cx="80" cy="30" r="12" fill="none" stroke="#8fa0a0" strokeWidth="1.5" />
          <g fill="#6fcfb0">
            <circle cx="52" cy="62" r="2" />
            <circle cx="58" cy="58" r="2" />
            <circle cx="108" cy="58" r="2" />
            <circle cx="114" cy="62" r="2" />
          </g>
          <path d="M40 100 C40 70 120 70 120 100" fill="none" stroke="#8fa0a0" strokeWidth="1.5" />
        </svg>
        <span className={styles.camTag}>키포인트만 전송 중</span>
      </div>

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
