// 손 모양(21점)을 만드는 공용 코드. make-mock-kp.ts(가짜 데이터)와 make-sign-kp.ts(시연용 수어)가 같이 씀
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

// 손 안의 좌표 [s 엄지 쪽, a 손가락 방향, n 손바닥 앞] (px)
export type V = [s: number, a: number, n: number]
export const HAND_SCALE = 0.95
export const add = (p: V, d: V, len: number): V => [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len]
export const unit = (v: V): V => {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const clamp = (t: number) => Math.min(Math.max(t, 0), 1)
// 마디 k(0 뿌리, 1 가운데, 2 끝)는 조금씩 늦게 접힘
const joint = (curl: number, k: number) => smooth(clamp((curl - 0.15 * k) / 0.7))

// 검지, 중지, 약지, 새끼
export const FINGERS: { base: V; len: number[]; spread: number }[] = [
  { base: [22, 55, 0], len: [28, 20, 16], spread: 10 },
  { base: [4, 58, 0], len: [31, 22, 17], spread: 1 },
  { base: [-14, 54, 0], len: [28, 20, 16], spread: -8 },
  { base: [-31, 47, 0], len: [21, 16, 14], spread: -18 },
]
const BEND = [80, 100, 70] // 마디별 최대 굽힘(도)

export function finger(f: (typeof FINGERS)[number], curl: number): V[] {
  const side = ((f.spread * (1 - curl * 0.8)) * Math.PI) / 180
  const points: V[] = [f.base]
  let angle = 0
  f.len.forEach((len, k) => {
    angle += (BEND[k] * joint(curl, k) * Math.PI) / 180
    const d: V = [Math.sin(side) * Math.cos(angle), Math.cos(side) * Math.cos(angle), Math.sin(angle)]
    points.push(add(points[k], d, len))
  })
  return points
}

const THUMB_BASE: V = [24, 16, 0]
const THUMB_LEN = [30, 24, 19]
export const THUMB_OPEN: V[] = [[0.78, 0.62, 0], [0.62, 0.78, 0], [0.48, 0.88, 0]]
export const THUMB_FIST: V[] = [[0.25, 0.8, 0.55], [-0.5, 0.65, 0.57], [-0.9, 0.2, 0.4]]

export function thumb(target: V[], amount: number): V[] {
  const points: V[] = [THUMB_BASE]
  THUMB_LEN.forEach((len, k) => {
    const d = unit(mix(THUMB_OPEN[k], target[k], joint(amount, k)))
    points.push(add(points[k], d, len))
  })
  return points
}

// 엄지 끝이 goal에 닿는 마디 방향 (FABRIK)
export function reach(goal: V): V[] {
  const p = thumb(THUMB_FIST, 0.5)
  const toward = (from: V, to: V, len: number): V => add(from, unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]), len)
  for (let n = 0; n < 30; n++) {
    p[3] = goal
    for (let k = 2; k >= 1; k--) p[k] = toward(p[k + 1], p[k], THUMB_LEN[k])
    for (let k = 1; k <= 3; k++) p[k] = toward(p[k - 1], p[k], THUMB_LEN[k - 1])
  }
  return [0, 1, 2].map((k) => unit([p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1], p[k + 1][2] - p[k][2]]))
}
