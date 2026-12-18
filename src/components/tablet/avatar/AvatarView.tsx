// .kp.json 목록을 3D 아바타로 이어 재생
import { useEffect, useRef, useState } from 'react'
import { duration, sample, type KpRecording } from './kp'
import { createScene } from './scene'
import { measure } from './skeleton'
import styles from './AvatarView.module.css'

export default function AvatarView({
  recordings,
  loop,
  run,
  speed,
  onIndex,
}: {
  recordings: KpRecording[]
  loop: boolean
  run: number // 바뀌면 처음부터
  speed: number // 재생 배율. 보간은 시간 기준이라 느려도 부드러움
  onIndex?: (i: number) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  // 재생 값은 ref로 넘겨 3D 장면을 다시 만들지 않음
  const play = useRef({ loop, run, speed, onIndex })
  useEffect(() => {
    play.current = { loop, run, speed, onIndex }
  })

  useEffect(() => {
    const el = host.current
    if (!el || recordings.length === 0) return
    let time = 0
    let run = play.current.run
    let index = -1
    const framing = measure(recordings.flatMap((r) => r.frames)) // 구도는 처음 한 번만
    try {
      return createScene(el, 8, (dt) => {
        const state = play.current
        if (state.run !== run) {
          run = state.run
          time = 0
        } else {
          time += dt * state.speed
        }
        const total = duration(recordings, state.loop)
        time = state.loop ? time % total : Math.min(time, total)
        const current = sample(recordings, time)
        if (current.index !== index) {
          index = current.index
          state.onIndex?.(index)
        }
        return { frame: current.frame, framing }
      })
    } catch {
      setFailed(true)
    }
  }, [recordings])

  return (
    <div ref={host} className={styles.host} role="img" aria-label="3D 수어 아바타">
      {failed && <p className={styles.failed}>이 기기에서는 3D 화면을 열 수 없어요.</p>}
    </div>
  )
}
