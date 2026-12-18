import { useState } from 'react'
import type { Patch } from '../../types/contract'
import { fmtReceived } from './format'
import styles from './PatchDetail.module.css'

// 화면 구성안(PDF 8쪽)의 시험 기준
const MIN_ACCURACY = 85
const MIN_RECALL = 100

const OP_LABEL: Record<string, string> = {
  'vocab.confusable.add': '헷갈리는 단어 쌍 추가',
  'intent.add': '상담 의도 추가',
  'risk.add': '고위험 단어 추가',
}

// 0~1이면 퍼센트로, 이미 퍼센트면 그대로
const pct = (v: number) => Math.round(v <= 1 ? v * 100 : v)
const score = (v: number | undefined) => (v === undefined ? '-' : `${pct(v)}%`)
const below = (v: number | undefined, min: number) => v !== undefined && pct(v) < min

const show = (v: unknown) =>
  Array.isArray(v) ? v.map(String).join(' ↔ ') : typeof v === 'string' ? v : JSON.stringify(v)

type Change = Patch['changes'][number]

// 명세의 changes 모양: vocab.confusable.add {gloss, value}, intent.add {intent}. 나머지는 필드를 그대로 나열
function ChangeBody({ change: c }: { change: Change }) {
  if (c.op === 'vocab.confusable.add' && typeof c.gloss === 'string' && typeof c.value === 'string') {
    return (
      <>
        <p className={styles.field}>
          {c.gloss} ↔ {c.value}
        </p>
        <p className={styles.sub}>둘 중 하나가 후보에 나오면 다른 하나도 되묻기 후보로 보여 줘요</p>
      </>
    )
  }
  const intent = c.intent as
    | { label?: string; triggerGlosses?: string[]; welfareQuery?: string }
    | undefined
  if (c.op === 'intent.add' && intent?.label) {
    return (
      <>
        <p className={styles.field}>{intent.label}</p>
        {intent.triggerGlosses && (
          <p className={styles.sub}>이 단어가 나오면: {intent.triggerGlosses.join(', ')}</p>
        )}
        {intent.welfareQuery && <p className={styles.sub}>복지서비스 조회어: {intent.welfareQuery}</p>}
      </>
    )
  }
  return Object.entries(c)
    .filter(([k]) => k !== 'op')
    .map(([k, v]) => (
      <p key={k} className={styles.field}>
        <span className={styles.key}>{k}</span> {show(v)}
      </p>
    ))
}

const EVAL_TEXT = { passed: '기준 통과', failed: '기준 미달', running: '시험 중' } as const

export default function PatchDetail({
  patch,
  skillName,
  busy,
  error,
  onApprove,
  onReject,
  onRollback,
  rolledBack,
}: {
  patch: Patch
  skillName: string
  busy: boolean
  error: string | null
  onApprove: (interpreterChecked: boolean) => void
  onReject: (reason: string) => void
  onRollback: () => void
  rolledBack?: string
}) {
  const [checked, setChecked] = useState(false)
  const [reason, setReason] = useState('')
  const needsInterpreter = patch.review.includes('interpreter')
  const canApprove = patch.status === 'ready' && (!needsInterpreter || checked) && !busy
  const run = patch.evalRun

  return (
    <article className={styles.card} aria-label={`${patch.patchId} 상세`}>
      <div className={styles.main}>
        <p className={styles.meta}>
          {patch.patchId} · {skillName} {patch.baseVersion} 기준
          {fmtReceived(patch.createdAt) && ` · ${fmtReceived(patch.createdAt)}에 받음`}
        </p>

        <h3 className={styles.h}>받은 제안</h3>
        <div className={styles.quote}>
          {patch.feedbackText ? (
            <p>{patch.feedbackText}</p>
          ) : (
            <p className={styles.muted}>제안 번호 {patch.fromFeedback}</p>
          )}
        </div>

        <h3 className={styles.h}>바뀔 내용</h3>
        {patch.changes.length === 0 ? (
          <p className={styles.muted}>자동으로 바꿀 수 있는 내용이 없어요.</p>
        ) : (
          <ul className={styles.list}>
            {patch.changes.map((c, i) => (
              <li key={i} className={styles.change}>
                <p className={styles.sub}>{OP_LABEL[c.op] ?? c.op}</p>
                <ChangeBody change={c} />
              </li>
            ))}
          </ul>
        )}

        {patch.needs.length > 0 && (
          <>
            <h3 className={styles.h}>사람이 할 일</h3>
            <ul className={styles.list}>
              {patch.needs.map((n, i) => (
                <li key={i} className={styles.need}>
                  {n.gloss && <strong>'{n.gloss}' </strong>}
                  {n.reason}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className={styles.side}>
        <h3 className={styles.h}>
          시험 결과
          {run?.mock && <span className={styles.mock}>모의 점수 · 실제 측정 아님</span>}
        </h3>
        {run ? (
          <>
            <dl className={styles.eval}>
              <dt>문장 통역 정확도</dt>
              <dd className={below(run.accuracy, MIN_ACCURACY) ? styles.bad : undefined}>
                {score(run.accuracy)} / {MIN_ACCURACY}%
              </dd>
              <dt>고위험 단어 확인</dt>
              <dd className={below(run.highRiskRecall, MIN_RECALL) ? styles.bad : undefined}>
                {score(run.highRiskRecall)} / {MIN_RECALL}%
              </dd>
              <dt>새로 만든 시험</dt>
              <dd>{patch.evalCases.length}개</dd>
            </dl>
            <p className={run.status === 'passed' ? styles.pass : styles.fail}>
              {run.status === 'passed' ? '✓ ' : ''}
              {EVAL_TEXT[run.status]}
            </p>
          </>
        ) : (
          <p className={styles.muted}>시험 결과가 아직 없어요.</p>
        )}

        {patch.status === 'applied' ? (
          <>
            <h3 className={styles.h}>적용됨</h3>
            <p className={styles.sub}>
              {patch.newVersion ? `${patch.newVersion} 버전으로 적용했어요.` : '적용한 변경안이에요.'}
            </p>
            {rolledBack ? (
              <p className={styles.pass} role="status">
                {rolledBack}
              </p>
            ) : (
              <button type="button" className={styles.reject} disabled={busy} onClick={onRollback}>
                이전 버전으로 되돌리기
              </button>
            )}
          </>
        ) : (
          <>
            <h3 className={styles.h}>승인</h3>
            <p className={styles.sub}>
              승인하면 새 버전으로 저장되고 다음 상담부터 적용돼요. 문제가 생기면 {patch.baseVersion}으로 되돌릴 수 있어요.
            </p>
            {needsInterpreter && (
              <label className={styles.check}>
                <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                수어통역사가 바뀐 어휘를 확인했어요
              </label>
            )}
            <button type="button" className={styles.approve} disabled={!canApprove} onClick={() => onApprove(checked)}>
              승인하고 적용
            </button>
            {patch.status !== 'ready' && <p className={styles.sub}>승인 대기 상태일 때만 승인할 수 있어요.</p>}

            <label className={styles.h} htmlFor={`reject-${patch.patchId}`}>
              반려 이유
            </label>
            <textarea
              id={`reject-${patch.patchId}`}
              className={styles.reason}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <button
              type="button"
              className={styles.reject}
              disabled={busy || reason.trim() === ''}
              onClick={() => onReject(reason.trim())}
            >
              반려
            </button>
          </>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </article>
  )
}
