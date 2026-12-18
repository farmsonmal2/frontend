// 3D 아바타 테스트용 가짜 .kp.json 생성기. 실행: node scripts/make-mock-kp.ts
// 진짜 수어가 아니라 손으로 만든 움직임이다. 학습·시험 데이터로 쓰지 말 것.
// 형식은 API 명세 6.3 (프레임은 frontend-contract.md 10절 KpFrame).
import { mkdirSync, writeFileSync } from 'node:fs'

const W = 1280
const H = 720
const FPS = 30
const FRAMES = 36 // 1.2초
const OUT = new URL('../public/media/kp/welfare-center/', import.meta.url)

type P = [x: number, y: number, z: number] // x, y는 1280×720 픽셀, z는 MediaPipe식 상대 깊이(음수가 앞)

const round = (v: number) => Math.round(v * 10000) / 10000
const flat = (points: P[]) => points.flatMap(([x, y, z]) => [round(x / W), round(y / H), round(z)])

const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const smooth = (t: number) => t * t * (3 - 2 * t)

// 키프레임 [진행률, 위치] 사이를 부드럽게
function path(u: number, keys: [number, P][]): P {
  for (let i = 1; i < keys.length; i++) {
    const [t0, a] = keys[i - 1]
    const [t1, b] = keys[i]
    if (u <= t1) return mix(a, b, smooth((u - t0) / (t1 - t0)))
  }
  return keys[keys.length - 1][1]
}

// 기본 자세. 농인 본인의 오른쪽이 화면 왼쪽. 어깨 너비 230px = 화면의 18%.
// 아래 어깨·손목·팔꿈치 좌표는 fit()으로 어깨 중심 쪽에 줄여서 씀 (팔 길이도 같이 줄어듦)
const BODY = 0.72
const fit = ([x, y, z]: P): P => [640 + (x - 640) * BODY, 380 + (y - 380) * BODY, z * BODY]
const R_SHOULDER: P = [480, 380, -0.15]
const L_SHOULDER: P = [800, 380, -0.15]
const R_REST: P = [520, 560, -0.45]
const L_REST: P = [760, 560, -0.45]

const motions: Record<string, (u: number) => { r: P; l: P }> = {
  // 오른손을 가슴 앞으로 올렸다 내림
  신분증: (u) => ({ r: path(u, [[0, R_REST], [0.35, [600, 430, -0.7]], [0.65, [600, 430, -0.7]], [1, R_REST]]), l: L_REST }),
  // 두 손을 모았다 벌림
  통장: (u) => ({
    r: path(u, [[0, R_REST], [0.3, [600, 480, -0.65]], [0.45, [600, 480, -0.65]], [0.75, [430, 480, -0.65]], [1, R_REST]]),
    l: path(u, [[0, L_REST], [0.3, [680, 480, -0.65]], [0.45, [680, 480, -0.65]], [0.75, [850, 480, -0.65]], [1, L_REST]]),
  }),
  // 오른손을 좌우로 흔듦
  사본: (u) => {
    const up: P = [500, 430, -0.65]
    const r = path(u, [[0, R_REST], [0.2, up], [0.8, up], [1, R_REST]])
    const wave = u > 0.2 && u < 0.8 ? Math.sin(((u - 0.2) / 0.6) * Math.PI * 4) * 80 : 0
    return { r: [r[0] + wave, r[1], r[2]], l: L_REST }
  },
  // 두 손을 앞에서 몸쪽으로 당김
  가져오다: (u) => ({
    r: path(u, [[0, R_REST], [0.3, [520, 450, -1.1]], [0.45, [520, 450, -1.1]], [0.75, [590, 520, -0.45]], [1, R_REST]]),
    l: path(u, [[0, L_REST], [0.3, [760, 450, -1.1]], [0.45, [760, 450, -1.1]], [0.75, [690, 520, -0.45]], [1, L_REST]]),
  }),
}

// ── 손 ──
// 손 안의 좌표 [s 엄지 쪽, a 손가락 방향, n 손바닥 앞] (px)
type V = [s: number, a: number, n: number]
const HAND_SCALE = 0.95
const add = (p: V, d: V, len: number): V => [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len]
const unit = (v: V): V => {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const clamp = (t: number) => Math.min(Math.max(t, 0), 1)
// 마디 k(0 뿌리, 1 가운데, 2 끝)는 조금씩 늦게 접힘
const joint = (curl: number, k: number) => smooth(clamp((curl - 0.15 * k) / 0.7))

// 검지, 중지, 약지, 새끼
const FINGERS: { base: V; len: number[]; spread: number }[] = [
  { base: [22, 55, 0], len: [28, 20, 16], spread: 10 },
  { base: [4, 58, 0], len: [31, 22, 17], spread: 1 },
  { base: [-14, 54, 0], len: [28, 20, 16], spread: -8 },
  { base: [-31, 47, 0], len: [21, 16, 14], spread: -18 },
]
const BEND = [80, 100, 70] // 마디별 최대 굽힘(도)

function finger(f: (typeof FINGERS)[number], curl: number): V[] {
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
const THUMB_OPEN: V[] = [[0.78, 0.62, 0], [0.62, 0.78, 0], [0.48, 0.88, 0]]
const THUMB_FIST: V[] = [[0.25, 0.8, 0.55], [-0.5, 0.65, 0.57], [-0.9, 0.2, 0.4]]

function thumb(target: V[], amount: number): V[] {
  const points: V[] = [THUMB_BASE]
  THUMB_LEN.forEach((len, k) => {
    const d = unit(mix(THUMB_OPEN[k], target[k], joint(amount, k)))
    points.push(add(points[k], d, len))
  })
  return points
}

// 엄지 끝이 goal에 닿는 마디 방향 (FABRIK)
function reach(goal: V): V[] {
  const p = thumb(THUMB_FIST, 0.5)
  const toward = (from: V, to: V, len: number): V => add(from, unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]), len)
  for (let n = 0; n < 30; n++) {
    p[3] = goal
    for (let k = 2; k >= 1; k--) p[k] = toward(p[k + 1], p[k], THUMB_LEN[k])
    for (let k = 1; k <= 3; k++) p[k] = toward(p[k - 1], p[k], THUMB_LEN[k - 1])
  }
  return [0, 1, 2].map((k) => unit([p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1], p[k + 1][2] - p[k][2]]))
}

interface Shape {
  curl: [number, number, number, number] // 검지~새끼, 0 폄 ~ 1 접음
  thumb: V[]
  bend: number // 엄지가 thumb 모양까지 간 정도
  yaw: number // 손을 세로축으로 돌린 각(도). +면 엄지 쪽이 앞으로
}

// yaw: 팔뚝 축 회전(도). 0 손바닥이 앞, -90 손바닥이 몸 안쪽(중립), -180 손등이 앞
const NEUTRAL = -90
const RELAXED: Shape = { curl: [0.2, 0.22, 0.25, 0.28], thumb: THUMB_FIST, bend: 0.15, yaw: NEUTRAL }
const OPEN: Shape = { curl: [0, 0, 0, 0], thumb: THUMB_OPEN, bend: 0, yaw: 0 }
const FIST: Shape = { curl: [1, 1, 1, 1], thumb: THUMB_FIST, bend: 1, yaw: 0 }
const POINT: Shape = { ...FIST, curl: [0, 1, 1, 1] }
// 손바닥 오므리기: 손끝을 모음
const CUP: Shape = { curl: [0.55, 0.55, 0.55, 0.55], thumb: THUMB_FIST, bend: 0.6, yaw: 0 }
const PINCH_INDEX = 0.6
const PINCH: Shape = {
  curl: [PINCH_INDEX, 0.95, 0.95, 0.95],
  thumb: reach(finger(FINGERS[0], PINCH_INDEX)[3]),
  bend: 1,
  yaw: -45, // 집는 모양이 보이게 비스듬히
}

function mixShape(a: Shape, b: Shape, t: number): Shape {
  return {
    curl: a.curl.map((c, i) => c + (b.curl[i] - c) * t) as Shape['curl'],
    // 엄지 목표 방향과 정도를 함께 옮김
    thumb: a.thumb.map((v, k) => mix(v, b.thumb[k], t)),
    bend: a.bend + (b.bend - a.bend) * t,
    yaw: a.yaw + (b.yaw - a.yaw) * smooth(t), // 회전은 천천히 시작하고 멈춤
  }
}

// 키프레임 [진행률, 손 모양]. 마디의 시간차를 살리려고 curl은 일정한 속도로 바꿈
function shapePath(u: number, keys: [number, Shape][]): Shape {
  for (let i = 1; i < keys.length; i++) {
    const [t0, a] = keys[i - 1]
    const [t1, b] = keys[i]
    if (u <= t1) return mixShape(a, b, (u - t0) / (t1 - t0))
  }
  return keys[keys.length - 1][1]
}

// 손등이 보는 사람 쪽: 중립에서 반대로 90도
const back = (s: Shape): Shape => ({ ...s, yaw: -180 })

// 깊이(pose z) 1이 아바타에서 차지하는 길이를 px로 (배율 0.4 × 화면 높이)
const Z_PX = 0.4 * H
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// MediaPipe 순서 21점. side: 1 오른손, -1 왼손
function hand(wrist: P, from: P, side: 1 | -1, shape: Shape): P[] {
  // 손가락 축 = 팔꿈치 → 손목
  const along = unit([wrist[0] - from[0], wrist[1] - from[1], (wrist[2] - from[2]) * Z_PX])
  // yaw 0의 손바닥 방향: 카메라 쪽(-z)에서 팔뚝 성분을 뺌
  const front = unit([along[0] * along[2], along[1] * along[2], along[2] * along[2] - 1])
  const thumbSide = cross(along, front).map((v) => v * side)
  const yaw = (shape.yaw * Math.PI) / 180
  const local: V[] = [
    [0, 0, 0],
    ...thumb(shape.thumb, shape.bend),
    ...FINGERS.flatMap((f, i) => finger(f, shape.curl[i])),
  ]
  return local.map(([s0, a0, n0]) => {
    const s = (s0 * Math.cos(yaw) - n0 * Math.sin(yaw)) * HAND_SCALE
    const n = (s0 * Math.sin(yaw) + n0 * Math.cos(yaw)) * HAND_SCALE
    const a = a0 * HAND_SCALE
    const at = (k: number) => thumbSide[k] * s + along[k] * a + front[k] * n
    return [wrist[0] + at(0), wrist[1] + at(1), at(2) / W] // 손 z는 손목 기준, x와 같은 단위
  })
}

// 단어별 손 모양 변화
const shapes: Record<string, (u: number) => { r: Shape; l: Shape }> = {
  // 주먹 → 검지만 펴기 (손등)
  신분증: (u) => ({
    r: shapePath(u, [[0, RELAXED], [0.31, back(FIST)], [0.42, back(FIST)], [0.6, back(POINT)], [0.69, back(POINT)], [1, RELAXED]]),
    l: RELAXED,
  }),
  // 손바닥 폈다 오므리기
  통장: (u) => {
    const s = shapePath(u, [[0, RELAXED], [0.31, OPEN], [0.38, OPEN], [0.52, CUP], [0.58, CUP], [0.69, OPEN], [1, RELAXED]])
    return { r: s, l: s }
  },
  // 엄지와 검지로 집기
  사본: (u) => ({
    r: shapePath(u, [[0, RELAXED], [0.31, PINCH], [0.69, PINCH], [1, RELAXED]]),
    l: RELAXED,
  }),
  // 다섯 손가락 폈다 쥐기 (손등)
  가져오다: (u) => {
    const s = shapePath(u, [[0, RELAXED], [0.31, back(OPEN)], [0.38, back(OPEN)], [0.6, back(FIST)], [0.69, back(FIST)], [1, RELAXED]])
    return { r: s, l: s }
  },
}

// 팔꿈치는 손목보다 아래·바깥, 깊이는 손목을 따라가 팔뚝이 화면을 향해 눕지 않게
const elbow = (s: P, w: P, side: 1 | -1): P => [
  s[0] - 55 * side,
  Math.min(Math.max(w[1] + 120, s[1] + 170), s[1] + 260),
  w[2] + 0.12,
]

// Pose 0~24. 머리는 최종 좌표, 팔은 줄이기 전 좌표를 받아 fit()
function pose(r: P, l: P): P[] {
  const re = elbow(R_SHOULDER, r, 1)
  const le = elbow(L_SHOULDER, l, -1)
  const finger = (w: P, dx: number, dy: number): P => fit([w[0] + dx, w[1] + dy, w[2]])
  return [
    [640, 270, -0.32], // 0 코
    [651, 258, -0.3], [658, 258, -0.3], [665, 258, -0.3], // 1~3 왼눈
    [629, 258, -0.3], [622, 258, -0.3], [615, 258, -0.3], // 4~6 오른눈
    [688, 270, -0.18], [592, 270, -0.18], // 7, 8 귀
    [656, 296, -0.29], [624, 296, -0.29], // 9, 10 입
    fit(L_SHOULDER), fit(R_SHOULDER), // 11, 12
    fit(le), fit(re), // 13, 14
    fit(l), fit(r), // 15, 16
    finger(l, -25, -55), finger(r, 25, -55), // 17, 18 새끼
    finger(l, -45, -70), finger(r, 45, -70), // 19, 20 검지
    finger(l, -45, -40), finger(r, 45, -40), // 21, 22 엄지
    [720, 660, 0], [560, 660, 0], // 23, 24 골반
  ]
}

// 얼굴 40점: 눈썹 왼 5·오른 5, 눈 왼 6·오른 6, 입술 16, 코끝, 턱끝 (contracts/face40.json의 순서)
function face(): P[] {
  // 코(640, 215) 기준으로 만든 뒤 작아진 머리 위치(코 640, 270)로 옮김
  const place = ([x, y, z]: P): P => [640 + (x - 640) * BODY, 270 + (y - 215) * BODY, z]
  const brow = (cx: number): P[] => [-2, -1, 0, 1, 2].map((k) => [cx + k * 9, 180 + k * k * 1.2, -0.02])
  const ring = (cx: number, cy: number, rx: number, ry: number, n: number): P[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2
      return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, -0.02]
    })
  const points: P[] = [
    ...brow(668), ...brow(612),
    ...ring(668, 198, 12, 5, 6), ...ring(612, 198, 12, 5, 6),
    // 바깥 입술 12점은 한쪽 입꼬리에서 윗입술 → 아랫입술 순, 안쪽 4점은 두 입꼬리·위·아래
    ...Array.from({ length: 12 }, (_, i): P => {
      const a = Math.PI + (i / 12) * Math.PI * 2
      return [640 + Math.cos(a) * 28, 250 + Math.sin(a) * 9, -0.02]
    }),
    [615, 250, -0.02],
    [665, 250, -0.02],
    [640, 249, -0.02],
    [640, 251, -0.02],
    [640, 215, -0.05],
    [640, 278, 0],
  ]
  return points.map(place)
}

mkdirSync(OUT, { recursive: true })
const startTs = Date.parse('2026-12-19T10:00:00+09:00')

for (const [gloss, motion] of Object.entries(motions)) {
  const frames = Array.from({ length: FRAMES }, (_, i) => {
    const u = i / (FRAMES - 1)
    const { r, l } = motion(u)
    const shape = shapes[gloss](u)
    return {
      frameId: i,
      captureTs: startTs + Math.round((i * 1000) / FPS),
      frameW: W,
      frameH: H,
      handsVisible: true,
      lh: flat(hand(fit(l), fit(elbow(L_SHOULDER, l, -1)), -1, shape.l)),
      rh: flat(hand(fit(r), fit(elbow(R_SHOULDER, r, 1)), 1, shape.r)),
      pose: flat(pose(r, l)),
      face: flat(face()),
    }
  })
  const recording = {
    format: 'sonmal-kp',
    version: 1,
    kind: 'word',
    glosses: [gloss],
    signer: 'P00',
    consent: true,
    recordedAt: '2026-12-19T10:00:00+09:00',
    fps: FPS,
    meta: { mock: true, note: '진짜 수어가 아니라 3D 아바타 테스트용으로 만든 가짜 데이터. 학습·시험에 쓰지 않음' },
    segments: [{ gloss, startMs: 0, endMs: (FRAMES * 1000) / FPS }],
    frames,
  }
  const name = `${gloss}__P00__01.kp.json`
  writeFileSync(new URL(name, OUT), JSON.stringify(recording))
  console.log(name, frames.length)
}
// index.json은 실제 녹화를 연결해 두었으므로 덮어쓰지 않음. 가짜 파일은 /dev/avatar에서만 씀
