// 태블릿 재생용: 단어 하나(segment)를 재생하고 끝나면 알림. 앞 단어의 마지막 자세에서 200ms로 이어 감
import { useEffect, useRef } from 'react'
import { BRIDGE_SEC, lerpFrame, sample, type KpRecording } from './kp'
import { createScene } from './scene'
import { measure, type Framing } from './skeleton'
import type { KpFrame } from '../../../types/contract'
import styles from './AvatarView.module.css'

export interface Segment {
  recording: KpRecording
  key: number // 바뀌면 새 단어
}

export default function AvatarStage({
  segment,
  speed,
  playKey,
  topInset,
  onDone,
  onFail,
}: {
  segment: Segment | null
  speed: number
  playKey: number // 재생 한 번마다 다름. 구도는 그 재생의 첫 단어로 정하고 고정
  topInset: number
  onDone: (key: number) => void
  onFail: () => void // WebGL을 못 여는 기기
}) {
  const host = useRef<HTMLDivElement>(null)
  const props = useRef({ segment, speed, playKey, onDone, onFail })
  useEffect(() => {
    props.current = { segment, speed, playKey, onDone, onFail }
  })

  useEffect(() => {
    const el = host.current
    if (!el) return
    let key: number | null = null
    let time = 0
    let done = false
    let from: KpFrame | null = null
    let shownFrame: KpFrame | null = null
    let framing: Framing | null = null
    let framedFor: number | null = null
    try {
      return createScene(el, topInset, (dt) => {
        const { segment: seg, speed: rate, playKey: play, onDone: finish } = props.current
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
        if (!framing || framedFor !== play) {
          framing = measure(rec.frames)
          framedFor = play
        }
        return { frame: shownFrame, framing }
      })
    } catch {
      props.current.onFail()
    }
  }, [topInset])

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
