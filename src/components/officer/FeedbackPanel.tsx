import { useEffect, useRef, useState } from 'react'
import { useSessionStore } from '../../store/session'
import { eulReul, maskSensitive } from '../common/format'
import styles from './FeedbackPanel.module.css'

// POST /api/feedback 연결은 개선 제안 단계(작업 순서 7)에서. 지금은 입력과 "같이 보내는 정보" 표시까지
export default function FeedbackPanel({
  open,
  onClose,
  onSend,
}: {
  open: boolean
  onClose: () => void
  onSend?: (text: string) => void
}) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  const log = useSessionStore((s) => s.log)

  useEffect(() => {
    if (open) ref.current?.focus()
  }, [open])

  // 가장 최근 농인 문장 (refs가 없으면 서버도 직전 문장을 붙임)
  const lastDeaf = [...log].reverse().find((e) => e.kind === 'deaf' && e.text)
  const sentence = lastDeaf?.kind === 'deaf' ? lastDeaf.text : undefined
  const confirmedGlosses = lastDeaf?.kind === 'deaf' ? (lastDeaf.confirmed ?? []).map((c) => c.gloss) : []
  const confirmResult =
    confirmedGlosses.length > 0
      ? `농인이 ${confirmedGlosses.map((g) => `${g}${eulReul(g)}`).join(', ')} 고름`
      : null

  return (
    <aside className={styles.panel} aria-label="개선 제안" hidden={!open}>
      <div className={styles.head}>
        <h2 className={styles.title}>개선 제안</h2>
        <button type="button" className={styles.close} aria-label="개선 제안 닫기" onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <p className={styles.desc}>
        불편했던 점을 적어 주세요. 관리자가 확인하고 시험을 통과하면 다음 상담부터 바뀌어요.
      </p>

      <label className={styles.label} htmlFor="feedback-text">
        무엇이 불편했나요
      </label>
      <textarea
        id="feedback-text"
        ref={ref}
        className={styles.input}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />

      <section className={styles.attach} aria-label="같이 보내는 정보">
        <h3 className={styles.attachTitle}>같이 보내는 정보</h3>
        <dl className={styles.list}>
          {sentence && (
            <>
              <dt>관련 문장</dt>
              <dd>{maskSensitive(sentence)}</dd>
            </>
          )}
          {confirmResult && (
            <>
              <dt>되묻기 결과</dt>
              <dd>{maskSensitive(confirmResult)}</dd>
            </>
          )}
        </dl>
        <p className={styles.mask}>인식 후보와 되묻기 기록은 개인정보를 가린 뒤 함께 보내요.</p>
      </section>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.send}
          disabled={text.trim() === ''}
          onClick={() => onSend?.(text.trim())}
        >
          보내기
        </button>
        <button type="button" className={styles.cancel} onClick={onClose}>
          취소
        </button>
      </div>
      <p className={styles.foot}>보낸 제안은 관리 웹의 개선 제안에서 처리 상태를 볼 수 있어요.</p>
    </aside>
  )
}
