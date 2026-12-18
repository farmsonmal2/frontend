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

// 기본 자세. 농인 본인의 오른쪽이 화면 왼쪽. 어깨 너비 320px = 화면의 25%
const R_SHOULDER: P = [480, 380, -0.15]
const L_SHOULDER: P = [800, 380, -0.15]
const R_REST: P = [520, 600, -0.45]
const L_REST: P = [760, 600, -0.45]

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

// 손 21점: [엄지 쪽(px), 손가락 방향(px)]. 0 손목, 1~4 엄지, 5~8 검지, 9~12 중지, 13~16 약지, 17~20 새끼
const HAND: [number, number][] = [
  [0, 0],
  [22, 15], [38, 32], [48, 50], [55, 66],
  [18, 55], [22, 80], [24, 98], [25, 114],
  [2, 58], [2, 86], [2, 106], [2, 122],
  [-13, 54], [-16, 80], [-17, 98], [-18, 112],
  [-26, 48], [-31, 66], [-34, 80], [-36, 93],
]

// side: 1 오른손, -1 왼손. 손바닥이 앞을 향하고 손가락은 몸 가운데 위쪽
function hand(wrist: P, side: 1 | -1): P[] {
  const dx = 0.5 * side
  const dy = -Math.sqrt(1 - dx * dx)
  return HAND.map(([s, a]) => [
    wrist[0] + (dx * a - dy * s * side) * 0.9,
    wrist[1] + (dy * a + dx * s * side) * 0.9,
    -a * 0.0002, // 손 z는 손목 기준
  ])
}

const elbow = (s: P, w: P, side: 1 | -1): P => [
  (s[0] + w[0]) / 2 - 60 * side,
  Math.max(s[1] + 140, (s[1] + w[1]) / 2 + 60),
  (s[2] + w[2]) / 2,
]

// Pose 0~24
function pose(r: P, l: P): P[] {
  const re = elbow(R_SHOULDER, r, 1)
  const le = elbow(L_SHOULDER, l, -1)
  const finger = (w: P, dx: number, dy: number): P => [w[0] + dx, w[1] + dy, w[2]]
  return [
    [640, 215, -0.45], // 0 코
    [655, 198, -0.42], [665, 198, -0.42], [675, 198, -0.42], // 1~3 왼눈
    [625, 198, -0.42], [615, 198, -0.42], [605, 198, -0.42], // 4~6 오른눈
    [705, 215, -0.25], [575, 215, -0.25], // 7, 8 귀
    [662, 250, -0.4], [618, 250, -0.4], // 9, 10 입
    L_SHOULDER, R_SHOULDER, // 11, 12
    le, re, // 13, 14
    l, r, // 15, 16
    finger(l, -25, -55), finger(r, 25, -55), // 17, 18 새끼
    finger(l, -45, -70), finger(r, 45, -70), // 19, 20 검지
    finger(l, -45, -40), finger(r, 45, -40), // 21, 22 엄지
    [750, 700, 0], [530, 700, 0], // 23, 24 골반
  ]
}

// 얼굴 40점: 눈썹 왼 5·오른 5, 눈 왼 6·오른 6, 입술 16, 코끝, 턱끝 (contracts/face40.json의 묶음 순서를 가정)
function face(): P[] {
  const brow = (cx: number): P[] => [-2, -1, 0, 1, 2].map((k) => [cx + k * 9, 180 + k * k * 1.2, -0.02])
  const ring = (cx: number, cy: number, rx: number, ry: number, n: number): P[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2
      return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, -0.02]
    })
  return [
    ...brow(668), ...brow(612),
    ...ring(668, 198, 12, 5, 6), ...ring(612, 198, 12, 5, 6),
    ...ring(640, 250, 28, 9, 16),
    [640, 215, -0.05],
    [640, 278, 0],
  ]
}

mkdirSync(OUT, { recursive: true })
const startTs = Date.parse('2026-12-19T10:00:00+09:00')

for (const [gloss, motion] of Object.entries(motions)) {
  const frames = Array.from({ length: FRAMES }, (_, i) => {
    const { r, l } = motion(i / (FRAMES - 1))
    return {
      frameId: i,
      captureTs: startTs + Math.round((i * 1000) / FPS),
      frameW: W,
      frameH: H,
      handsVisible: true,
      lh: flat(hand(l, -1)),
      rh: flat(hand(r, 1)),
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
