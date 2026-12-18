// 실제 녹화를 시연용으로 정제. 실행: node scripts/refine-kp.ts
// 손이 거의 멈춘 핵심 자세만 골라, 그 사이를 손목 위치 ease-in-out으로 이어 새 파일을 만든다.
// 원본은 그대로 두고 *__clean.kp.json을 만든 뒤 index.json이 그것을 가리키게 한다.
// 사람이 다듬은 움직임이라 학습·시험 데이터로 쓰지 말 것.
import { readFileSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'

const DIR = new URL('../public/media/kp/welfare-center/', import.meta.url)
const FPS = 30
const HOLD = 8 // 핵심 자세에 머무는 프레임
const MOVE = 14 // 자세 사이를 옮겨 가는 프레임

// 핵심 자세의 원본 프레임 번호. 손목 속도가 낮은 구간에서 골랐음 (앞뒤 준비 동작은 빠짐)
const KEYS: Record<string, number[]> = {
  장애인연금: [11, 24, 33, 45],
  장애수당: [16, 36, 46, 59],
  상담: [30, 39, 45, 51, 58],
  어떻게: [38, 42, 54],
  얼마: [18, 26, 36, 46],
  원하다: [23, 30, 35],
  감사: [27, 36, 46],
}

interface Frame {
  frameId: number
  captureTs: number
  frameW: number
  frameH: number
  handsVisible: boolean
  pose: number[]
  face?: number[]
  lh?: number[]
  rh?: number[]
}
type Side = 'lh' | 'rh'
const SIDES: Side[] = ['lh', 'rh']
const ELBOW: Record<Side, number> = { lh: 13, rh: 14 }
const WRIST: Record<Side, number> = { lh: 15, rh: 16 }

const load = (name: string) => JSON.parse(readFileSync(new URL(name, DIR), 'utf8'))
const point = (src: number[], i: number) => src.slice(i * 3, i * 3 + 3)
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const round = (values: number[]) => values.map((v) => Math.round(v * 10000) / 10000)

// 녹화는 좌우를 가끔 바꿔 붙이고 배경을 손으로 잡기도 함:
// 너무 작은 손은 버리고, 화면 왼쪽 절반이면 오른손(rh)으로 다시 나눔
function handsOf(f: Frame): Partial<Record<Side, number[]>> {
  const out: Partial<Record<Side, number[]>> = {}
  for (const h of [f.lh, f.rh]) {
    if (!h) continue
    const size = Math.hypot((h[27] - h[0]) * f.frameW, (h[28] - h[1]) * f.frameH, (h[29] - h[2]) * f.frameW)
    if (size > 60) out[h[0] < 0.5 ? 'rh' : 'lh'] = h
  }
  return out
}

// 마디 [부모, 자식]. 부모가 먼저 오는 순서
const BONES = [1, 5, 9, 13, 17].flatMap((root) =>
  [0, root, root + 1, root + 2].map((from, k) => [from, root + k]),
)

// 손 = 손 방향 + 손바닥 기준의 마디 벡터
function split(hand: number[], aspect: number) {
  const points = Array.from({ length: 21 }, (_, i) =>
    new THREE.Vector3(hand[i * 3] * aspect, hand[i * 3 + 1], hand[i * 3 + 2] * aspect),
  )
  const x = points[5].clone().sub(points[0]).normalize()
  const normal = x.clone().cross(points[17].clone().sub(points[0])).normalize()
  const basis = new THREE.Matrix4().makeBasis(x, normal.clone().cross(x), normal)
  const turn = new THREE.Quaternion().setFromRotationMatrix(basis)
  const inverse = turn.clone().invert()
  return { turn, bones: BONES.map(([from, to]) => points[to].clone().sub(points[from]).applyQuaternion(inverse)) }
}

// 손 방향과 마디 방향을 쿼터니언 slerp로 잇고, 주어진 손목 위치에서부터 마디를 차례로 붙임
function placeHand(a: number[], b: number[], wrist: number[], t: number, aspect: number) {
  if (t === 0 || a === b) return a.map((v, i) => v - a[i % 3] + wrist[i % 3])
  const p = split(a, aspect)
  const q = split(b, aspect)
  const turn = p.turn.slerp(q.turn, t)
  const points = [new THREE.Vector3(wrist[0] * aspect, wrist[1], wrist[2] * aspect)]
  BONES.forEach(([from, to], i) => {
    const [u, v] = [p.bones[i], q.bones[i]]
    const length = u.length() + (v.length() - u.length()) * t
    const dir = u.clone().normalize()
    const full = new THREE.Quaternion().setFromUnitVectors(dir, v.clone().normalize())
    dir.applyQuaternion(new THREE.Quaternion().slerp(full, t)).applyQuaternion(turn)
    points[to] = points[from].clone().addScaledVector(dir, length)
  })
  return points.flatMap((v) => [v.x / aspect, v.y, v.z / aspect])
}

// 손을 내린 자세: 얼마 녹화의 끝부분(팔을 내리고 서 있음)
const rest: Frame = load('얼마__P01__05.kp.json').frames[70]
const shoulderMid = (pose: number[]) => mix(point(pose, 11), point(pose, 12), 0.5)

const index: Record<string, string> = load('index.json')

for (const [gloss, keys] of Object.entries(KEYS)) {
  const source = `${gloss}__P01__05.kp.json`
  const rec = load(source)
  const frames: Frame[] = keys.map((k) => rec.frames[k])
  const aspect = frames[0].frameW / frames[0].frameH

  // 몸통은 첫 자세로 고정. 손이 없는 쪽 팔은 내린 자세
  const body = frames[0].pose
  const shift = shoulderMid(body).map((v, i) => v - shoulderMid(rest.pose)[i])
  const poses = frames.map((f) => {
    const hands = handsOf(f)
    const arm = SIDES.map((side) => {
      const hand = hands[side]
      const at = (i: number) => point(rest.pose, i).map((v, k) => v + shift[k])
      return {
        side,
        hand,
        elbow: hand ? point(f.pose, ELBOW[side]) : at(ELBOW[side]),
        // z는 pose 값, x·y는 손의 손목과 맞춤
        wrist: hand ? [hand[0], hand[1], f.pose[WRIST[side] * 3 + 2]] : at(WRIST[side]),
      }
    })
    return { f, lh: arm[0], rh: arm[1] }
  })
  // 어떤 자세에서 손이 안 잡혔으면 가장 가까운 자세의 손 모양을 빌림
  const shapeAt = (side: Side, k: number) =>
    poses
      .map((p, i) => ({ hand: p[side].hand, d: Math.abs(i - k) }))
      .filter((p) => p.hand)
      .sort((a, b) => a.d - b.d)[0]?.hand

  const out: Frame[] = []
  const emit = (a: number, b: number, t: number) => {
    const [from, to] = [poses[a], poses[b]]
    const pose = [...body]
    const set = (i: number, v: number[]) => pose.splice(i * 3, 3, ...v)
    for (const i of [0, 7, 8]) set(i, mix(point(from.f.pose, i), point(to.f.pose, i), t))
    const hands: Partial<Record<Side, number[]>> = {}
    for (const side of SIDES) {
      const wrist = mix(from[side].wrist, to[side].wrist, t)
      set(ELBOW[side], mix(from[side].elbow, to[side].elbow, t))
      for (let j = WRIST[side]; j <= WRIST[side] + 6; j += 2) set(j, wrist)
      const [p, q] = [shapeAt(side, a), shapeAt(side, b)]
      if (p && q) {
        // 손 z는 손목 기준 값이라 pose의 손목 z를 쓰지 않음
        const z = p[2] + (q[2] - p[2]) * t
        hands[side] = round(placeHand(p, q, [wrist[0], wrist[1], z], t, aspect))
      }
    }
    const face = from.f.face && to.f.face ? round(mix(from.f.face, to.f.face, t)) : from.f.face
    const n = out.length
    out.push({
      frameId: n,
      captureTs: rec.frames[0].captureTs + Math.round((n * 1000) / FPS),
      frameW: from.f.frameW,
      frameH: from.f.frameH,
      handsVisible: !!(hands.lh || hands.rh),
      pose: round(pose),
      face,
      ...hands,
    })
  }

  keys.forEach((_, k) => {
    if (k > 0) for (let i = 1; i <= MOVE; i++) emit(k - 1, k, ease(i / (MOVE + 1)))
    for (let i = 0; i < HOLD; i++) emit(k, k, 0)
  })

  const ms = Math.round((out.length * 1000) / FPS)
  const name = `${gloss}__P01__05__clean.kp.json`
  writeFileSync(
    new URL(name, DIR),
    JSON.stringify({
      ...rec,
      fps: FPS,
      segments: [{ gloss, startMs: 0, endMs: ms }],
      meta: { note: `${source}의 프레임 ${keys.join(', ')}를 이어 만든 시연용 정제본. 학습·시험에 쓰지 않음` },
      frames: out,
    }),
  )
  index[gloss] = name
  console.log(name, out.length, `${ms}ms`)
}

writeFileSync(new URL('index.json', DIR), JSON.stringify(index, null, 2) + '\n')
