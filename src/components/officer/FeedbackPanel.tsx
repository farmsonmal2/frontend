import { useEffect, useRef, useState } from 'react'
import { useSessionStore } from '../../store/session'
import type { FeedbackContext, FeedbackRequest } from '../../types/contract'
import { getFeedbackContext, postFeedback } from '../../ws/socket'
import { eulReul, maskSensitive } from '../common/format'
import styles from './FeedbackPanel.module.css'

const MAX_TEXT = 1000 // 서버 제한

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string }

export default function FeedbackPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const sessionId = useSessionStore((s) => s.sessionId)
  const ref = useRef<HTMLTextAreaElement>(null)
  const log = useSessionStore((s) => s.log)

  useEffect(() => {
    if (open) ref.current?.focus()
  }, [open])

  // 가장 최근 농인 문장 (refs가 없으면 서버도 직전 문장을 붙임)
  const lastDeaf = [...log].reverse().find((e) => e.kind === 'deaf' && e.text)
  const sentence = lastDeaf?.kind === 'deaf' ? lastDeaf.text : undefined
  const confirmedGlosses = lastDeaf?.kind === 'deaf' ? (lastDeaf.confirmed ?? []).map((c) => c.gloss) : []
  const captionId = lastDeaf?.id
  const confirmId = lastDeaf?.kind === 'deaf' ? lastDeaf.confirmId : undefined
  const pickedKey = confirmedGlosses.join('\n')

  // 서버가 실제로 같이 저장할 정보. 문장이 바뀌면 다시 받고, 실패하면 화면에서 만든 정보를 씀
  const key = JSON.stringify([sessionId, captionId, confirmId, sentence, pickedKey])
  const [fetched, setFetched] = useState<{ key: string; data: FeedbackContext } | null>(null)
  useEffect(() => {
    if (!open || !sessionId) return
    let stale = false
    getFeedbackContext(
      { sessionId, ...(captionId ? { captionId } : {}), ...(confirmId ? { confirmId } : {}) },
      { sentence, picked: pickedKey ? pickedKey.split('\n') : [] },
    ).then(
      (data) => {
        if (!stale) setFetched({ key, data })
      },
      () => {}, // 화면 정보 그대로
    )
    return () => {
      stale = true
    }
  }, [open, sessionId, captionId, confirmId, sentence, pickedKey, key])
  const server = fetched?.key === key ? fetched.data : null

  const picked = server ? (server.confirmation?.picked ?? []) : confirmedGlosses
  const outcome = server?.confirmation?.outcome
  const confirmResult =
    picked.length > 0
      ? `농인이 ${picked.map((g) => `${g}${eulReul(g)}`).join(', ')} 고름`
      : outcome === 'none_matched'
        ? '농인이 "다시 할게요"를 고름'
        : outcome === 'timeout'
          ? '시간 안에 고르지 않음'
          : null
  const shownSentence = server ? server.sentence : sentence && maskSensitive(sentence)
  const candidates = (server?.confirmation?.candidates ?? [])
    .map((words) => words.map((c) => `${c.gloss} ${Math.round(c.score * 100)}%`).join(', '))
    .filter(Boolean)

  const send = async () => {
    const body: FeedbackRequest = {
      ...(sessionId ? { sessionId } : {}),
      source: 'monitor_web',
      text: text.trim(),
      ...(lastDeaf ? { refs: { captionId: lastDeaf.id } } : {}),
    }
    setStatus({ kind: 'sending' })
    try {
      await postFeedback(body)
      setText('')
      setStatus({ kind: 'sent' })
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : '보내지 못했어요.' })
    }
  }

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
        maxLength={MAX_TEXT}
        aria-describedby="feedback-left"
        onChange={(e) => {
          setText(e.target.value)
          if (status.kind === 'sent' || status.kind === 'error') setStatus({ kind: 'idle' })
        }}
      />

      <p id="feedback-left" className={styles.left}>
        {MAX_TEXT - text.length}자 남음
      </p>

      <section className={styles.attach} aria-label="같이 보내는 정보">
        <h3 className={styles.attachTitle}>같이 보내는 정보</h3>
        <dl className={styles.list}>
          {shownSentence && (
            <>
              <dt>관련 문장</dt>
              <dd>{shownSentence}</dd>
            </>
          )}
          {candidates.length > 0 && (
            <>
              <dt>인식 후보</dt>
              {candidates.map((c, i) => (
                <dd key={i}>{c}</dd>
              ))}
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
          disabled={text.trim() === '' || status.kind === 'sending'}
          onClick={send}
        >
          {status.kind === 'sending' ? '보내는 중' : '보내기'}
        </button>
        <button type="button" className={styles.cancel} onClick={onClose}>
          취소
        </button>
      </div>
      {status.kind === 'sent' && (
        <p className={styles.sent} role="status">
          보냈어요
        </p>
      )}
      {status.kind === 'error' && (
        <p className={styles.failed} role="alert">
          {status.message}
        </p>
      )}
      <p className={styles.foot}>보낸 제안은 관리 웹의 개선 제안에서 처리 상태를 볼 수 있어요.</p>
    </aside>
  )
}
