// 녹화 좌표를 "가만히 서 있는 몸"에 옮겨 붙임. 파일을 읽을 때 클립마다 한 번만 계산한다.
// 몸통·어깨·머리는 고정 자세, 녹화에서는 팔·손(어깨 기준 상대 위치)과 표정, 살짝의 끄덕임만 씀.
// 좌표 단위: x = (kp.x - 0.5) × 화면비, y = kp.y - 0.5 (아래가 +)
import type { KpFrame } from '../../../types/contract.ts'

type P = [x: number, y: number, z: number]

const W = 1280
const H = 720
const ASPECT = W / H

// 고정 자세 (kp 정규화 좌표). make-sign-kp.ts의 몸 자세와 같음
const BODY: Record<number, P> = {
  0: [0.5, 0.375, -0.32],
  7: [0.5375, 0.375, -0.18],
  8: [0.4625, 0.375, -0.18],
  11: [0.59, 0.528, -0.108],
  12: [0.41, 0.528, -0.108],
  23: [0.5625, 0.917, 0],
  24: [0.4375, 0.917, 0],
}
const SHOULDER_W = 0.18 * ASPECT
const SHOULDER_Y = 0.028
const SHOULDER_Z = -0.108
const ELBOW_LOW = 0.288 // 팔을 내렸을 때 팔꿈치 높이. 이보다 아래로는 안 내림
const WRIST_LOW = 0.32
const HALF_WIDTH = 0.9 * SHOULDER_W // 손·팔이 벌어지는 한계
const Z_GAIN = 0.35 // 녹화의 깊이는 값이 커서 줄여 씀
const ELBOW_Z: [number, number] = [-0.38, -0.15]
const WRIST_Z = -0.36 // 손목 깊이는 녹화를 쓰지 않고 몸 앞 일정한 거리
const HAND_Z = 0.07 // 손목 기준 손 깊이 한계
const NOD = 0.012
const WRONG_HAND = 0.8 * SHOULDER_W
// 얼굴 (contracts/face40.json 순서). skeleton.ts가 이 기준으로 머리에 붙임
export const FACE_EYE_Y = -0.142
export const FACE_SPAN = 0.052 // 눈 ~ 입꼬리
const CALIBRATE = 10 // 크기·위치를 정하는 처음 프레임 수
const SMOOTH = 2 // 앞뒤 몇 프레임을 평균할지

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

// 앞뒤 프레임 이동 평균. 미리 계산하므로 늦게 따라오지 않음. 값이 없는 프레임(손이 안 잡힘)은 건너뜀
function smooth(track: (number[] | undefined)[]): (number[] | undefined)[] {
  return track.map((cur, i) => {
    if (!cur) return undefined
    const near = [cur]
    for (let d = 1; d <= SMOOTH; d++) {
      // 양쪽이 다 있을 때만 더해서 처음·끝에서 한쪽으로 쏠리지 않게
      const [a, b] = [track[i - d], track[i + d]]
      if (!a || !b) break
      near.push(a, b)
    }
    return cur.map((_, k) => mean(near.map((v) => v[k])))
  })
}

export function retarget(frames: KpFrame[]): KpFrame[] {
  const point = (f: KpFrame, src: number[], i: number): P => [
    ((src[i * 3] - 0.5) * f.frameW) / f.frameH,
    src[i * 3 + 1] - 0.5,
    src[i * 3 + 2],
  ]

  // ── 클립마다 한 번: 녹화의 어깨 중점·너비, 얼굴 크기, 고개 높이 ──
  const first = frames.slice(0, CALIBRATE)
  const shoulders = first.map((f) => [point(f, f.pose, 11), point(f, f.pose, 12)])
  const origin: P = [0, 1, 2].map((k) => mean(shoulders.map(([l, r]) => (l[k] + r[k]) / 2))) as P
  const scale = SHOULDER_W / (mean(shoulders.map(([l, r]) => Math.hypot(l[0] - r[0], l[1] - r[1]))) || SHOULDER_W)
  const eye = (f: KpFrame, face: number[], k: 0 | 1) =>
    mean(Array.from({ length: 12 }, (_, i) => point(f, face, 10 + i)[k]))
  const spans = first.flatMap((f) =>
    f.face ? [(point(f, f.face, 22)[1] + point(f, f.face, 28)[1]) / 2 - eye(f, f.face, 1)] : [],
  )
  const faceScale = spans.length && mean(spans) > 0 ? FACE_SPAN / mean(spans) : scale
  const nodOf = (f: KpFrame) => point(f, f.pose, 0)[1] - (point(f, f.pose, 7)[1] + point(f, f.pose, 8)[1]) / 2
  const nod0 = mean(first.map(nodOf))

  const move = (p: P): P => [
    (p[0] - origin[0]) * scale,
    SHOULDER_Y + (p[1] - origin[1]) * scale,
    SHOULDER_Z + (p[2] - origin[2]) * scale * Z_GAIN,
  ]

  // ── 프레임마다: 팔·손·얼굴·끄덕임만 뽑아서 떨림 보정 ──
  // 손이 안 잡힌 프레임은 마지막으로 잡힌 프레임의 손·팔을 그대로 씀. source[side][n] = 가져올 프레임
  const rawHands = (['lh', 'rh'] as const).map((side) =>
      frames.map((f) => {
        const src = f[side]
        if (!src) return undefined
        const wrist = move(point(f, src, 0))
        // 그쪽 팔 손목에서 멀면 반대 손을 잘못 잡은 것으로 보고 버림
        const own = move(point(f, f.pose, side === 'lh' ? 15 : 16))
        if (Math.hypot(wrist[0] - own[0], wrist[1] - own[1]) > WRONG_HAND) return undefined
        // 손 모양은 그대로 두고, 화면 밖이면 손 전체를 안으로 옮김
        const dx = clamp(wrist[0], -HALF_WIDTH, HALF_WIDTH) - wrist[0]
        const dy = Math.min(wrist[1], WRIST_LOW) - wrist[1]
        return Array.from({ length: 21 }, (_, i) => {
          const p = move(point(f, src, i))
          return [p[0] + dx, p[1] + dy, clamp(src[i * 3 + 2] * scale, -HAND_Z, HAND_Z)]
        }).flat()
      }),
  )
  const source = rawHands.map((track) => {
    let last: number | null = null
    return track.map((hand, n) => {
      if (hand) last = n
      return last ?? n
    })
  })
  const hold = <T,>(track: T[], side: number) => source[side].map((n) => track[n])
  const hands = rawHands.map((track, side) => smooth(hold(track, side)))
  const arm = (i: number, side: number, low: number, z: [number, number]) => {
    const track = frames.map((f) => {
      const [x, y, depth] = move(point(f, f.pose, i))
      return [clamp(x, -HALF_WIDTH, HALF_WIDTH), Math.min(y, low), clamp(depth, ...z)]
    })
    return smooth(hold(track, side))
  }
  const elbows = [arm(13, 0, ELBOW_LOW, ELBOW_Z), arm(14, 1, ELBOW_LOW, ELBOW_Z)]
  const wrists = [arm(15, 0, WRIST_LOW, [WRIST_Z, WRIST_Z]), arm(16, 1, WRIST_LOW, [WRIST_Z, WRIST_Z])]
  const faces = smooth(
    frames.map((f) => {
      const src = f.face
      if (!src) return undefined
      const [ex, ey] = [eye(f, src, 0), eye(f, src, 1)]
      return Array.from({ length: src.length / 3 }, (_, i) => {
        const p = point(f, src, i)
        return [(p[0] - ex) * faceScale, FACE_EYE_Y + (p[1] - ey) * faceScale, src[i * 3 + 2]]
      }).flat()
    }),
  )
  const nods = smooth(frames.map((f) => [clamp((nodOf(f) - nod0) * scale, -NOD, NOD)]))

  // ── 다시 kp 좌표로 ──
  const toKp = (values: number[], zIsKp = true) =>
    values.map((v, i) => (i % 3 === 0 ? v / ASPECT + 0.5 : i % 3 === 1 ? v + 0.5 : zIsKp ? v : 0))

  return frames.map((f, n) => {
    const pose = Array.from({ length: 25 }, (_, i) => BODY[i] ?? BODY[0]).flat()
    const set = (i: number, values: number[]) => pose.splice(i * 3, 3, ...values)
    set(0, [BODY[0][0], BODY[0][1] + nods[n]![0], BODY[0][2]])
    ;[13, 14].forEach((i, side) => set(i, toKp(elbows[side][n]!)))
    // 손가락 쪽 pose 점(17~22)은 손목에 붙여 둠
    ;[15, 16].forEach((i, side) => {
      const wrist = toKp(wrists[side][n]!)
      for (const j of [i, i + 2, i + 4, i + 6]) set(j, wrist)
    })
    const [lh, rh] = hands.map((track) => track[n])
    const face = faces[n]
    return {
      ...f,
      frameW: W,
      frameH: H,
      pose,
      lh: lh && toKp(lh),
      rh: rh && toKp(rh),
      face: face && toKp(face),
    }
  })
}
