// 시연용 수어 동작 생성. 실행: node scripts/make-sign-kp.ts
// 손 모양·방향·움직임은 한국수어사전 설명(docs/sign-notes.md), 손목 위치는 P01 녹화를 참고해 손으로 만든 것.
// 녹화의 손가락 값은 쓰지 않음(얼굴만 첫 프레임에서 가져옴). 학습·시험 데이터로 쓰지 말 것.
// 실행하면 손목 경로를 녹화와 비교한 표도 출력함 (x·y만, 어깨 중심·어깨 너비 기준)
import { readFileSync, writeFileSync } from 'node:fs'
import { mixShape, PRESETS, shapePoints, type PresetName, type Shape } from './hand-presets.ts'
import { mix, smooth, type V } from './hand-shape.ts'
import { retarget } from '../src/components/tablet/avatar/retarget.ts'

const DIR = new URL('../public/media/kp/welfare-center/', import.meta.url)
const W = 1280
const H = 720
const FPS = 30
const SHOULDER = 230 // 어깨 너비(px). 아래 위치의 단위
const MID = [640, 380] // 어깨 중심(px)

// 위치 [x, y]: 어깨 중심 기준, 어깨 너비 배. x+ 화면 오른쪽(수어자의 왼쪽), y+ 아래
// 방향 [x, y, z]: x+ 화면 오른쪽, y+ 위, z+ 앞(보는 사람 쪽)
type At = [number, number]
interface Pose {
  shape: PresetName
  at: At // 손목 위치
  f: V // 손가락이 향하는 방향
  p: V // 손바닥이 보는 방향
}
const pose = (shape: PresetName, at: At, f: V, p: V): Pose => ({ shape, at, f, p })

const IN_BODY: V = [0, 0, -1]
const OUT: V = [0, 0, 1]
const L_REST = pose('힘뺌', [0.65, 1.4], [0, -1, 0], [-1, 0, 0])

export interface Step {
  move: number // 앞 자세에서 옮겨 오는 프레임
  hold: number
  r: Pose
  l: Pose
}
const step = (move: number, hold: number, r: Pose, l: Pose): Step => ({ move, hold, r, l })

// ── 장애: 두 손의 2·5지 끝을 맞댐 ──
const jangae = (r: At, l: At) => ({
  r: pose('장애', r, [0.95, 0.3, 0], IN_BODY),
  l: pose('장애', l, [-0.95, 0.3, 0], IN_BODY),
})

// ── 장애인연금 = 장애인(장애 + 사람) + 연금 ──
const 사람 = (r: At, l: At) => ({
  r: pose('새끼엄지', r, [0.3, 0.95, 0], IN_BODY),
  l: pose('새끼엄지', l, [-0.3, 0.95, 0], IN_BODY),
})
const 장애1 = jangae([-0.6, 0.31], [0.55, 0.31])
const 장애2 = jangae([-0.48, 0.31], [0.44, 0.31])
const 사람1 = 사람([-0.45, 0.36], [0.38, 0.38])
const 사람2 = 사람([-0.8, 0.25], [0.78, 0.25])
// 연금: 1·5지 끝을 붙여 오른쪽 가슴 앞에서 두 번 전후로. 앞뒤는 손끝 기울기와 작은 위치 변화로 표현
const 연금뒤 = pose('집기', [-0.34, 0.45], [0.55, 0.8, 0.1], [0.3, -0.2, -0.9])
const 연금앞 = pose('집기', [-0.4, 0.4], [0.35, 0.6, 0.7], [0.3, -0.2, -0.9])

// ── 장애수당 = 장애 + 왼손 엄지 등을 오른손 1·5지 끝으로 두 번 ──
const 수당왼 = pose('엄지', [0.36, 0.5], [0.6, 0.8, 0], OUT)
const 수당뗌 = pose('집기', [-0.28, 0.18], [0.95, 0.3, 0], IN_BODY)
const 수당댐 = pose('집기', [-0.1, 0.27], [0.95, 0.3, 0], IN_BODY)

// ── 상담: 마주 본 두 엄지를 두 번 굽혔다 폄 ──
const 상담 = (shape: PresetName) => ({
  r: pose(shape, [-0.46, 0.33], [0.7, 0, 0.7], [0.7, 0, -0.7]),
  l: pose(shape, [0.32, 0.33], [-0.7, 0, 0.7], [-0.7, 0, -0.7]),
})

// ── 어떻게 = 어느(검지 흔들기) + 방법(4지 옆면 두 번 맞부딪치기) ──
const 어느 = (at: At, lean: number) => pose('검지', at, [lean, 1, 0], OUT)
const 방법 = (r: At, l: At) => ({
  r: pose('갈고리', r, [0.6, 0.8, 0], IN_BODY),
  l: pose('갈고리', l, [-0.6, 0.8, 0], IN_BODY),
})
// 첫 번째는 녹화처럼 왼손이 바깥에서 크게 들어옴
const 방법벌림 = 방법([-0.78, 0], [0.62, 0.22])
const 방법뗌 = 방법([-0.72, 0.08], [0.32, 0.3])
const 방법댐 = 방법([-0.62, 0.08], [0.13, 0.27])

// ── 얼마: 손바닥 위, 5·1·2·3·4지 순으로 접기 ──
const 셈 = (shape: PresetName, at: At) => pose(shape, at, [0.75, 0.15, 0.65], [-0.25, 0.85, 0.45])

// ── 원하다: 1·5지 끝을 목에 댔다가 내밀면서 붙임 ──
const 목 = pose('기역', [-0.22, 0.3], [0.2, 0.98, -0.05], IN_BODY)
const 내밈 = pose('집기', [-0.14, 0.45], [0.2, 0.65, 0.7], IN_BODY)

// ── 감사: 왼 손등(바닥 아래)에 오른손 4지 옆면을 두 번 ──
const 왼손등 = (at: At) => pose('편손', at, [-0.8, 0, 0.6], [0, -1, 0])
const 감사왼1 = 왼손등([-0.11, 0.3]) // 녹화처럼 처음 대는 동안 안쪽으로 옮겨 감
const 감사왼2 = 왼손등([-0.31, 0.32])
const 감사오 = (at: At) => pose('편손', at, [0.5, 0.1, 0.7], [0.8, 0, -0.55])
const 감사위 = 감사오([-0.38, 0])
const 감사댐 = 감사오([-0.35, 0.27])

export const SIGNS: Record<string, Step[]> = {
  장애인연금: [
    step(0, 8, 장애1.r, 장애1.l),
    step(7, 6, 장애2.r, 장애2.l),
    step(9, 4, 사람1.r, 사람1.l),
    step(10, 8, 사람2.r, 사람2.l),
    step(12, 4, 연금뒤, L_REST),
    step(6, 2, 연금앞, L_REST),
    step(6, 2, 연금뒤, L_REST),
    step(6, 2, 연금앞, L_REST),
    step(6, 6, 연금뒤, L_REST),
  ],
  장애수당: [
    step(0, 8, jangae([-0.66, 0.18], [0.4, 0.35]).r, jangae([-0.66, 0.18], [0.4, 0.35]).l),
    step(7, 8, jangae([-0.6, 0.19], [0.32, 0.36]).r, jangae([-0.6, 0.19], [0.32, 0.36]).l),
    step(10, 4, 수당뗌, 수당왼),
    step(6, 3, 수당댐, 수당왼),
    step(6, 2, 수당뗌, 수당왼),
    step(6, 8, 수당댐, 수당왼),
  ],
  상담: [
    step(0, 10, 상담('엄지').r, 상담('엄지').l),
    step(7, 2, 상담('엄지굽힘').r, 상담('엄지굽힘').l),
    step(7, 2, 상담('엄지').r, 상담('엄지').l),
    step(7, 2, 상담('엄지굽힘').r, 상담('엄지굽힘').l),
    step(7, 10, 상담('엄지').r, 상담('엄지').l),
  ],
  어떻게: [
    step(0, 6, 어느([-0.84, -0.06], 0), L_REST),
    step(7, 0, 어느([-0.58, 0.05], 0.35), L_REST), // 왼쪽(화면 오른쪽)으로 흔듦
    step(7, 2, 어느([-0.84, -0.05], -0.15), L_REST),
    step(10, 3, 방법벌림.r, 방법벌림.l),
    step(6, 3, 방법댐.r, 방법댐.l),
    step(6, 2, 방법뗌.r, 방법뗌.l),
    step(6, 9, 방법댐.r, 방법댐.l),
  ],
  얼마: [
    step(0, 10, 셈('편손', [-0.32, 0.27]), L_REST),
    step(6, 2, 셈('접기1', [-0.33, 0.3]), L_REST),
    step(6, 2, 셈('접기2', [-0.35, 0.32]), L_REST),
    step(6, 2, 셈('접기3', [-0.37, 0.34]), L_REST),
    step(6, 2, 셈('접기4', [-0.38, 0.36]), L_REST),
    step(6, 10, 셈('주먹', [-0.39, 0.39]), L_REST),
  ],
  원하다: [step(0, 12, 목, L_REST), step(14, 14, 내밈, L_REST)],
  감사: [
    step(0, 4, 감사오([-0.59, -0.4]), 감사왼1),
    step(12, 4, 감사댐, 감사왼1),
    step(7, 2, 감사위, 감사왼2),
    step(7, 10, 감사댐, 감사왼2),
  ],
}

// 비교 구간: [이름, 손, 녹화 시작·끝 프레임, 생성 시작·끝 자세 번호(SIGNS의 순서), 비고]
type Segment = [string, 'r' | 'l', number, number, number, number, string?]
const SEGMENTS: Record<string, Segment[]> = {
  장애인연금: [
    ['장애: 두 손 모으기', 'r', 9, 15, 0, 1],
    ['장애: 두 손 모으기', 'l', 9, 15, 0, 1],
    ['사람: 양옆으로 벌리기', 'r', 36, 45, 2, 3, '사전 장애인연금 없음. 녹화의 벌리는 동작은 장애인(장애+사람)'],
    ['사람: 양옆으로 벌리기', 'l', 36, 45, 2, 3],
    ['연금: 가슴 앞', 'r', 60, 78, 4, 8, '사전의 앞뒤 움직임은 x·y로 비교 불가'],
  ],
  장애수당: [
    ['장애: 두 손 맞대기', 'r', 12, 24, 0, 1],
    ['장애: 두 손 맞대기', 'l', 12, 24, 0, 1],
    ['수당: 왼 엄지에 두드리기', 'r', 45, 57, 2, 3, '이 구간 녹화에 왼손이 안 잡혀 왼손은 사전대로'],
  ],
  상담: [
    ['엄지 굽혔다 펴기', 'r', 30, 63, 0, 4],
    ['엄지 굽혔다 펴기', 'l', 30, 63, 0, 4],
  ],
  어떻게: [
    ['어느: 왼쪽으로 흔들기', 'r', 18, 24, 0, 1],
    ['어느: 되돌아오기', 'r', 27, 33, 1, 2],
    ['방법: 첫 맞부딪침', 'r', 42, 48, 3, 4, '사전은 두 손이 같이 움직임. 녹화는 왼손이 주로 움직이고 높이도 다름. 녹화를 따름'],
    ['방법: 첫 맞부딪침', 'l', 42, 48, 3, 4],
  ],
  얼마: [['손가락 접기', 'r', 18, 45, 0, 5, '녹화처럼 접으며 조금 내려감']],
  원하다: [['목에서 내밀기', 'r', 24, 36, 0, 1, '사전은 앞으로 내밈. 녹화의 아래·안쪽 이동을 함께 넣음']],
  감사: [
    ['오른손 내려 대기', 'r', 24, 30, 0, 1],
    ['오른손 들기', 'r', 30, 36, 1, 2],
    ['왼손 받치기', 'l', 30, 39, 1, 3],
  ],
}

const NEAR = 0.25 // 위치가 맞다고 보는 거리 (어깨 너비 배)
const STILL = 0.15 // 이보다 적게 움직이면 정지
const WRIST = { l: 15, r: 16 }

interface Posed {
  frameW: number
  frameH: number
  pose: number[]
}
// 손목 [x, y] (어깨 중심 기준, 어깨 너비 배). base는 어깨를 재는 프레임 (녹화는 그 순간의 어깨)
function wristAt(frames: Posed[], base: Posed[], n: number, side: 'r' | 'l') {
  const at = (f: Posed, i: number) => [f.pose[i * 3] * f.frameW, f.pose[i * 3 + 1] * f.frameH]
  const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  const mid = [0, 1].map((k) => avg(base.map((f) => (at(f, 11)[k] + at(f, 12)[k]) / 2)))
  const width = avg(base.map((f) => Math.hypot(at(f, 11)[0] - at(f, 12)[0], at(f, 11)[1] - at(f, 12)[1])))
  // 앞뒤 한 프레임과의 중간값
  const near = [n - 1, n, n + 1].map((i) => at(frames[Math.min(Math.max(i, 0), frames.length - 1)], WRIST[side]))
  return [0, 1].map((k) => (near.map((p) => p[k]).sort((a, b) => a - b)[1] - mid[k]) / width)
}
const xy = (v: number[]) => v.map((n) => n.toFixed(2)).join(', ')
function heading([x, y]: number[]) {
  if (Math.hypot(x, y) < STILL) return '정지'
  const names = ['오른쪽', '오른쪽 아래', '아래', '왼쪽 아래', '왼쪽', '왼쪽 위', '위', '오른쪽 위']
  return names[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8]
}
function sameWay(a: number[], b: number[]) {
  const [la, lb] = [Math.hypot(...a), Math.hypot(...b)]
  if (la < STILL || lb < STILL) return Math.abs(la - lb) < STILL
  return (a[0] * b[0] + a[1] * b[1]) / (la * lb) > 0.7
}
const mark = (ok: boolean) => (ok ? 'O' : 'X')
const table = [
  '| 단어 · 구간 | 손 | 시작 녹화 / 생성 | 끝 녹화 / 생성 | 방향 녹화 / 생성 (화면 기준) | 시작·끝·방향 | 비고 |',
  '|---|---|---|---|---|---|---|',
]

const sub = (a: number[], b: number[]): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v: V): V => {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const round = (v: number) => Math.round(v * 10000) / 10000

interface State {
  shape: Shape
  at: number[]
  f: V
  p: V
}
const state = (p: Pose): State => ({ shape: PRESETS[p.shape], at: p.at, f: unit(p.f), p: unit(p.p) })
// 위치·방향은 ease-in-out, 손가락은 일정한 속도 (마디의 시간차를 살림). 가짜 데이터와 같은 방식
const between = (a: State, b: State, t: number): State => ({
  shape: mixShape(a.shape, b.shape, t),
  at: a.at.map((v, i) => v + (b.at[i] - v) * smooth(t)),
  f: unit(mix(a.f, b.f, smooth(t))),
  p: unit(mix(a.p, b.p, smooth(t))),
})

const px = (at: number[]): V => [MID[0] + at[0] * SHOULDER, MID[1] + at[1] * SHOULDER, 0]

// 손 21점 (kp 좌표, z는 손목 기준이고 음수가 앞). side 1 오른손, -1 왼손
function hand(s: State, side: 1 | -1) {
  const along = s.f
  const front = unit(sub(s.p, along.map((v) => v * dot(s.p, along))))
  // 손바닥이 앞이고 손가락이 위인 오른손은 엄지가 화면 오른쪽
  const thumbSide = cross(along, front).map((v) => v * side)
  const wrist = px(s.at)
  return shapePoints(s.shape).flatMap(([a, b, c]) => {
    const [x, y, z] = [0, 1, 2].map((k) => thumbSide[k] * a + along[k] * b + front[k] * c)
    return [round((wrist[0] + x) / W), round((wrist[1] - y) / H), round(-z / W)]
  })
}

// Pose 0~24. 몸은 retarget.ts의 고정 자세와 같고 팔꿈치·손목만 손을 따라감
function body(r: State, l: State) {
  const norm = (x: number, y: number, z: number) => [round(x / W), round(y / H), z]
  const R_SHOULDER = px([-0.5, 0])
  const L_SHOULDER = px([0.5, 0])
  const elbow = (s: V, w: V, side: 1 | -1) =>
    norm(s[0] - 40 * side, Math.min(Math.max(w[1] + 90, s[1] + 120), s[1] + 190), -0.26)
  const [rw, lw] = [px(r.at), px(l.at)]
  const wrist = (w: V) => norm(w[0], w[1], -0.36)
  const points: Record<number, number[]> = {
    7: [0.5375, 0.375, -0.18],
    8: [0.4625, 0.375, -0.18],
    11: norm(L_SHOULDER[0], L_SHOULDER[1], -0.108),
    12: norm(R_SHOULDER[0], R_SHOULDER[1], -0.108),
    13: elbow(L_SHOULDER, lw, -1),
    14: elbow(R_SHOULDER, rw, 1),
    23: [0.5625, 0.917, 0],
    24: [0.4375, 0.917, 0],
  }
  for (const j of [15, 17, 19, 21]) points[j] = wrist(lw)
  for (const j of [16, 18, 20, 22]) points[j] = wrist(rw)
  return Array.from({ length: 25 }, (_, i) => points[i] ?? [0.5, 0.375, -0.32]).flat()
}

const index: Record<string, string> = JSON.parse(readFileSync(new URL('index.json', DIR), 'utf8'))

for (const [gloss, steps] of Object.entries(SIGNS)) {
  const source = `${gloss}__P01__05.kp.json`
  const rec = JSON.parse(readFileSync(new URL(source, DIR), 'utf8'))
  const face = rec.frames.find((f: { face?: number[] }) => f.face)?.face

  const states: [State, State][] = []
  const stepAt: number[] = [] // 자세마다 도착한 프레임
  steps.forEach((s, i) => {
    const next: [State, State] = [state(s.r), state(s.l)]
    const last = states[states.length - 1]
    for (let n = 1; i > 0 && n <= s.move; n++) {
      const [r, l] = last
      states.push([between(r, next[0], n / (s.move + 1)), between(l, next[1], n / (s.move + 1))])
    }
    stepAt.push(states.length)
    for (let n = 0; n < Math.max(s.hold, 1); n++) states.push(next)
  })

  const frames = states.map(([r, l], i) => ({
    frameId: i,
    captureTs: rec.frames[0].captureTs + Math.round((i * 1000) / FPS),
    frameW: W,
    frameH: H,
    handsVisible: true,
    lh: hand(l, -1),
    rh: hand(r, 1),
    pose: body(r, l),
    face,
  }))
  const ms = Math.round((frames.length * 1000) / FPS)
  const name = `${gloss}__P01__05__clean.kp.json`
  writeFileSync(
    new URL(name, DIR),
    JSON.stringify({
      ...rec,
      fps: FPS,
      segments: [{ gloss, startMs: 0, endMs: ms }],
      meta: { note: `한국수어사전 설명과 ${source}의 손목 위치를 참고해 손으로 만든 시연용 동작. 학습·시험에 쓰지 않음` },
      frames,
    }),
  )
  index[gloss] = name

  const drawn = retarget(frames) // 아바타가 실제로 그리는 좌표
  for (const [label, side, from, to, a, b, note] of SEGMENTS[gloss]) {
    const real = [from, to].map((n) => wristAt(rec.frames, [rec.frames[n]], n, side))
    const made = [a, b].map((k) => wristAt(drawn, drawn.slice(0, 1), stepAt[k], side))
    const [moveReal, moveMade] = [real, made].map(([p, q]) => [q[0] - p[0], q[1] - p[1]])
    const near = (i: number) => Math.hypot(real[i][0] - made[i][0], real[i][1] - made[i][1]) <= NEAR
    table.push(
      `| ${gloss} · ${label} | ${side === 'r' ? '오른' : '왼'} | ${xy(real[0])} / ${xy(made[0])} | ${xy(real[1])} / ${xy(made[1])} | ${heading(moveReal)} / ${heading(moveMade)} | ${mark(near(0))}·${mark(near(1))}·${mark(sameWay(moveReal, moveMade))} | ${note ?? ''} |`,
    )
  }
  console.log(name, frames.length, `${ms}ms`)
}

console.log('\n' + table.join('\n'))
writeFileSync(new URL('index.json', DIR), JSON.stringify(index, null, 2) + '\n')
