// 태블릿 재생용: 단어 하나(segment)를 재생하고 끝나면 알림. 앞 단어의 마지막 자세에서 200ms로 이어 감
import { useEffect, useRef } from 'react'
import { BRIDGE_SEC, lerpFrame, sample, type KpRecording } from './kp'
import { createScene } from './scene'
import type { KpFrame } from '../../../types/contract'
import styles from './AvatarView.module.css'

export interface Segment {
  recording: KpRecording
  key: number // 바뀌면 새 단어
}

export default function AvatarStage({
  segment,
  speed,
  onDone,
  onFail,
}: {
  segment: Segment | null
  speed: number
  onDone: (key: number) => void
  onFail: () => void // WebGL을 못 여는 기기
}) {
  const host = useRef<HTMLDivElement>(null)
  const props = useRef({ segment, speed, onDone, onFail })
  useEffect(() => {
    props.current = { segment, speed, onDone, onFail }
  })

  useEffect(() => {
    const el = host.current
    if (!el) return
    let key: number | null = null
    let time = 0
    let done = false
    let from: KpFrame | null = null
    let shownFrame: KpFrame | null = null
    try {
      return createScene(el, (dt) => {
        const { segment: seg, speed: rate, onDone: finish } = props.current
        if (!seg) {
          key = null
          shownFrame = null
          return null
        }
        if (seg.key !== key) {
          key = seg.key
          time = 0
          done = false
          from = shownFrame
        } else {
          time += dt * rate
        }
        const rec = seg.recording
        const bridge = from ? BRIDGE_SEC : 0
        const length = rec.frames.length / rec.fps
        if (from && time < bridge) {
          shownFrame = lerpFrame(from, rec.frames[0], time / bridge)
        } else {
          shownFrame = sample([rec], Math.min(time - bridge, length - 1e-6)).frame
          if (!done && time - bridge >= length) {
            done = true
            finish(seg.key)
          }
        }
        return shownFrame
      })
    } catch {
      props.current.onFail()
    }
  }, [])

  return (
    <div
      ref={host}
      className={styles.host}
      style={{ visibility: segment ? 'visible' : 'hidden' }}
      role="img"
      aria-label="3D 수어 아바타"
    />
  )
}
