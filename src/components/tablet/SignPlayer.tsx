// clips를 순서대로 이어 재생 (frontend-contract.md 7절). 재생 규칙 6절은 store(phase, playRun)가 정한다.
// <video muted playsInline> 두 개를 번갈아 쓰고, 다음 클립을 미리 불러 두고,
// 현재 클립이 끝나기 150ms 전에 다음 영상으로 바꾼다.
// 영상을 못 불러오면 그 단어 label을 크게 보여 주는 카드를 clip.durationMs 동안 대신 보여 준다.
// 키포인트 파일이 있는 단어는 3D 아바타로, 없는 단어는 영상 → 카드 순서. 주소에 avatar=0이면 아바타를 끔.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { NORMAL_SPEED, SLOW_SPEED, sessionActions, useSessionStore } from '../../store/session'
import type { Clip } from '../../types/contract'
import type AvatarStageType from './avatar/AvatarStage'
import type { Segment } from './avatar/AvatarStage'
import type { Library } from './avatar/library'
import styles from './SignPlayer.module.css'

const SWITCH_EARLY_MS = 150
const START_GUARD_MS = 3000 // 이 안에 재생이 시작되지 않으면 카드로 대신 (정한 값)
const POLL_MS = 40
const PREVIEW_CARD_MS = 1500 // 되묻기 후보 미리보기 카드 시간. Candidate에는 durationMs가 없어서 정함

type Shown = { slot: number; card: string | null; kp: Segment | null } | null
type Kit = { Stage: typeof AvatarStageType; library: Library }

let segmentKey = 0

// three.js는 아바타를 켠 때만 불러옴. 'off'면 영상·카드로만 재생
function useAvatarKit(wanted: boolean) {
  const [kit, setKit] = useState<Kit | 'off' | null>(null)
  useEffect(() => {
    if (!wanted) return
    let alive = true
    Promise.all([import('./avatar/AvatarStage'), import('./avatar/library').then((m) => m.openLibrary())])
      .then(([stage, library]) => alive && setKit({ Stage: stage.default, library }))
      .catch(() => alive && setKit('off'))
    return () => {
      alive = false
    }
  }, [wanted])
  return { kit: wanted ? kit : 'off', disable: () => setKit('off') }
}

// 요약 화면처럼 store의 sign.play 대신 직접 목록을 넘겨 재생할 때
export interface OwnPlayback {
  clips: Clip[]
  run: number // 바뀔 때마다 처음부터 다시
  onIndex: (i: number) => void
  onEnd: () => void
}

export default function SignPlayer({ className, own }: { className?: string; own?: OwnPlayback }) {
  const sign = useSessionStore((s) => s.sign)
  const playing = useSessionStore((s) => s.phase === 'playing')
  const playRun = useSessionStore((s) => s.playRun)
  // 되묻기 후보를 처음 누르면 그 후보의 clipUrl을 한 번 재생 (창은 그대로)
  const previewCand = useSessionStore((s) =>
    s.confirm && s.previewCandId
      ? (s.confirm.items.flatMap((it) => it.candidates).find((c) => c.candId === s.previewCandId) ?? null)
      : null,
  )
  const previewClips = useMemo<Clip[] | null>(
    () =>
      previewCand
        ? [
            {
              gloss: previewCand.gloss,
              kind: 'word',
              label: previewCand.label,
              clipUrl: previewCand.clipUrl,
              durationMs: PREVIEW_CARD_MS,
            },
          ]
        : null,
    [previewCand],
  )
  const isPreview = !own && previewClips !== null
  const clips = own
    ? own.clips.length > 0
      ? own.clips
      : null
    : (previewClips ?? (playing && sign && sign.clips.length > 0 ? sign.clips : null))
  const run = own ? own.run : playRun
  const video0 = useRef<HTMLVideoElement>(null)
  const video1 = useRef<HTMLVideoElement>(null)
  const [shown, setShown] = useState<Shown>(null)
  const [params] = useSearchParams()
  const { kit, disable } = useAvatarKit(params.get('avatar') !== '0')
  const avatarDone = useRef<(key: number) => void>(() => {})

  // 재생 속도. 바뀌어도 처음부터 다시 재생하지 않음
  const speed = useSessionStore((s) => (s.slow ? SLOW_SPEED : NORMAL_SPEED))
  const speedRef = useRef(speed)
  useEffect(() => {
    speedRef.current = speed
    for (const v of [video0.current, video1.current]) {
      if (!v) continue
      v.defaultPlaybackRate = speed // src를 새로 넣어도 유지
      v.playbackRate = speed
    }
  }, [speed])

  useEffect(() => {
    const v0 = video0.current
    const v1 = video1.current
    if (!clips || !v0 || !v1 || kit === null) return // kit === null: 아바타 불러오는 중
    const library = kit === 'off' ? null : kit.library
    const list = clips
    const vids = [v0, v1]
    const loadedIndex = [-1, -1] // 각 video에 지금 들어 있는 클립 번호
    const failed: boolean[] = []
    let index = -1
    let isCard = false
    let isAvatar = false
    let waitingKey = -1 // 재생 중인 아바타 단어
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let guard: ReturnType<typeof setTimeout> | undefined

    const hasKp = (i: number) => library?.has(list[i].gloss) ?? false

    const loadVideo = (i: number) => {
      const slot = i % 2
      loadedIndex[slot] = i
      vids[slot].src = list[i].clipUrl
    }

    const preload = (i: number) => {
      if (i >= list.length) return
      if (hasKp(i)) void library!.load(list[i].gloss)
      else loadVideo(i)
    }

    const showCard = (i: number) => {
      clearTimeout(guard)
      clearTimeout(timer)
      vids[i % 2].pause()
      isCard = true
      setShown({ slot: i % 2, card: list[i].label, kp: null })
      timer = setTimeout(next, list[i].durationMs / speedRef.current)
    }

    const playVideo = (i: number) => {
      if (failed[i]) return showCard(i)
      setShown({ slot: i % 2, card: null, kp: null })
      vids[i % 2].play().catch(() => {
        if (index === i) showCard(i)
      })
      guard = setTimeout(() => {
        if (index === i) showCard(i)
      }, START_GUARD_MS)
    }

    const playAvatar = (i: number) => {
      const start = (recording: Segment['recording']) => {
        waitingKey = ++segmentKey
        setShown({ slot: i % 2, card: null, kp: { recording, key: waitingKey } })
      }
      const ready = library!.peek(list[i].gloss)
      if (ready) return start(ready)
      void library!.load(list[i].gloss).then((recording) => {
        if (cancelled || index !== i) return
        if (recording) return start(recording)
        // 파일을 못 받으면 영상으로
        isAvatar = false
        loadVideo(i)
        playVideo(i)
      })
    }

    const show = (i: number) => {
      clearTimeout(timer)
      clearTimeout(guard)
      if (index >= 0) vids[index % 2].pause()
      index = i
      isCard = false
      isAvatar = hasKp(i)
      waitingKey = -1
      if (own) own.onIndex(i)
      else if (!isPreview) sessionActions.setPlayIndex(i)
      preload(i + 1)
      if (isAvatar) playAvatar(i)
      else playVideo(i)
    }

    avatarDone.current = (key) => {
      if (isAvatar && key === waitingKey) next()
    }

    function next() {
      if (index + 1 < list.length) show(index + 1)
      else if (own) own.onEnd()
      else if (isPreview) setShown(null)
      else sessionActions.finishPlay()
    }

    vids.forEach((v, slot) => {
      v.onerror = () => {
        const i = loadedIndex[slot]
        failed[i] = true
        if (i === index) showCard(i)
      }
      v.onplaying = () => {
        if (loadedIndex[slot] === index) clearTimeout(guard)
      }
      v.onended = () => {
        if (loadedIndex[slot] === index && !isCard) next()
      }
    })

    // 끝나기 150ms 전에 다음 영상으로 (마지막 클립은 ended에서 끝냄)
    const poll = setInterval(() => {
      if (index < 0 || isCard || isAvatar || index + 1 >= list.length) return
      const v = vids[index % 2]
      // 남은 시간은 영상 시간이라 속도를 곱해 실제 150ms에 맞춤
      if (v.duration - v.currentTime <= (SWITCH_EARLY_MS / 1000) * speedRef.current) next()
    }, POLL_MS)

    preload(0)
    show(0)

    return () => {
      cancelled = true
      avatarDone.current = () => {}
      clearInterval(poll)
      clearTimeout(timer)
      clearTimeout(guard)
      for (const v of vids) {
        v.onerror = null
        v.onplaying = null
        v.onended = null
        v.pause()
        v.removeAttribute('src')
        v.load()
      }
      setShown(null)
    }
  }, [clips, isPreview, run, own, kit])

  const cls = (slot: number) =>
    `${styles.video} ${shown && !shown.card && !shown.kp && shown.slot === slot ? styles.visible : ''}`

  return (
    <div className={className ? `${styles.root} ${className}` : styles.root}>
      {!shown && <p className={styles.idle}>공무원이 말하면 여기에 수어가 나와요</p>}
      <video ref={video0} className={cls(0)} muted playsInline preload="auto" aria-hidden="true" />
      <video ref={video1} className={cls(1)} muted playsInline preload="auto" aria-hidden="true" />
      {kit !== null && kit !== 'off' && (
        <div className={styles.kp}>
          <kit.Stage segment={shown?.kp ?? null} speed={speed} playKey={run} topInset={own ? 8 : 72} onDone={(key) => avatarDone.current(key)} onFail={disable} />
        </div>
      )}
      {shown?.kp?.recording.meta?.mock && <p className={styles.mock}>시연용 예시 동작</p>}
      {shown?.card && (
        <p className={styles.card} aria-hidden="true">
          {shown.card}
        </p>
      )}
    </div>
  )
}
