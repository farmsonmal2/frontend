import { useEffect, useState } from 'react'
import {
  selectTabletPhase,
  sessionActions,
  useSessionStore,
  type ActiveConfirm,
} from '../../store/session'
import { send } from '../../ws/socket'
import AvatarPlaceholder from '../common/AvatarPlaceholder'
import styles from './BottomBand.module.css'

const GUIDE = '공무원이 말하면 왼쪽에 수어로 보여 드려요. 수어로 말하면 공무원에게 전달돼요.'

export default function BottomBand() {
  const phase = useSessionStore(selectTabletPhase)
  const socket = useSessionStore((s) => s.socket)
  const confirm = useSessionStore((s) => s.confirm)

  // offline이어도 열려 있던 되묻기 창은 그대로 두고 버튼만 비활성
  if (confirm && phase !== 'ended') return <ConfirmBand confirm={confirm} disabled={socket !== 'open'} />
  if (phase === 'idle' || phase === 'playing' || phase === 'offline') {
    return (
      <div className={styles.guide}>
        <p className={styles.guideText}>{GUIDE}</p>
        <div className={styles.barSlot} />
      </div>
    )
  }
  return null
}

function ConfirmBand({ confirm, disabled }: { confirm: ActiveConfirm; disabled: boolean }) {
  const phase = useSessionStore((s) => s.phase)
  const picks = useSessionStore((s) => s.picks)
  const previewCandId = useSessionStore((s) => s.previewCandId)
  const pickedLabels = useSessionStore((s) => s.pickedLabels)

  const done = phase === 'confirmed'
  // 항목이 여럿이면 아직 안 고른 첫 항목의 후보를 보여 줌 (끝났으면 마지막 항목)
  const item =
    confirm.items.find((it) => !(it.itemId in picks)) ?? confirm.items[confirm.items.length - 1]

  return (
    <div className={styles.confirm} role="group" aria-labelledby="confirm-title">
      <div className={styles.confirmBody}>
        <div className={styles.confirmText}>
          {done ? (
            <h2 id="confirm-title" className={styles.title} role="status">
              {pickedLabels.join(', ')}(으)로 공무원에게 전달했어요.
            </h2>
          ) : (
            <>
              <h2 id="confirm-title" className={styles.title}>
                방금 한 수어, 이 뜻이 맞나요?
              </h2>
              <p className={styles.desc}>수어 영상을 보고 맞는 것을 고르세요. 고르면 바로 전달돼요.</p>
            </>
          )}
        </div>
        <div className={styles.cands}>
          {item.candidates.map((c) => {
            const chosen = done && picks[item.itemId] === c.candId
            const previewing = !done && previewCandId === c.candId
            return (
              <button
                key={c.candId}
                type="button"
                className={`${styles.cand} ${chosen ? styles.chosen : ''} ${previewing ? styles.previewing : ''}`}
                disabled={disabled || done}
                aria-pressed={previewing || chosen}
                onClick={() => {
                  const pick = sessionActions.tapCandidate(c.candId)
                  if (pick) send('confirm.pick', pick)
                }}
              >
                <span className={styles.thumb} aria-hidden="true">
                  <Thumb key={c.thumbUrl} url={c.thumbUrl} />
                  <span className={styles.play} />
                </span>
                <span className={styles.candWord}>
                  <span>{c.label}</span>
                  {previewing && <span className={styles.candHint}>이걸로 할게요</span>}
                </span>
              </button>
            )
          })}
          {!done && (
            <button
              type="button"
              className={styles.none}
              disabled={disabled}
              onClick={() => {
                const pick = sessionActions.noneMatched()
                if (pick) send('confirm.pick', pick)
              }}
            >
              다시 할게요
            </button>
          )}
        </div>
      </div>
      <div className={styles.barSlot}>{!done && <TimerBar confirm={confirm} />}</div>
    </div>
  )
}

// thumbUrl을 못 불러오면 자리표시
function Thumb({ url }: { url: string }) {
  const [failed, setFailed] = useState(false)
  if (!url || failed) return <AvatarPlaceholder className={styles.thumbImg} />
  return <img className={styles.thumbImg} src={url} alt="" onError={() => setFailed(true)} />
}

// 받은 순간부터 timeoutMs를 줄여 그림. 마감 판정은 서버가 함
function TimerBar({ confirm }: { confirm: ActiveConfirm }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [confirm.confirmId, confirm.startedAt])
  const left = Math.max(0, confirm.timeoutMs - (now - confirm.startedAt))
  return <div className={styles.bar} style={{ width: `${(left / confirm.timeoutMs) * 100}%` }} aria-hidden="true" />
}
