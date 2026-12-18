// 실제 녹화를 시연용으로 정제. 실행: node scripts/refine-kp.ts
// 손이 거의 멈춘 핵심 자세만 골라, 그 사이를 손목 위치 ease-in-out으로 이어 새 파일을 만든다.
// 녹화의 손가락 값은 쓰지 않고, 손 모양은 아래 SHAPES의 프리셋을 씀.
// 녹화에서 쓰는 것: 손목 x·y, 손이 향하는 방향(손목 → 손가락 뿌리, 화면 안), 손바닥·손등 중 보이는 쪽
// 원본은 그대로 두고 *__clean.kp.json을 만든 뒤 index.json이 그것을 가리키게 한다.
// 사람이 다듬은 움직임이라 학습·시험 데이터로 쓰지 말 것.
import { readFileSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { nearestPreset, presetPoints, type PresetName } from './hand-presets.ts'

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

// 단어별 손 모양. 핵심 자세 순서대로 [오른손, 왼손]. 여기를 고치고 다시 실행하면 바뀜
// 고를 수 있는 값: 주먹 편손 검지 엄지 C자 ('-'는 녹화에 그 손이 없음)
// 비워 두거나 지우면 녹화와 가장 가까운 것을 자동으로 고름
type Pick = PresetName | '-'
const SHAPES: Record<string, [Pick, Pick][]> = {
  장애인연금: [['C자', 'C자'], ['C자', 'C자'], ['C자', 'C자'], ['C자', 'C자']],
  장애수당: [['편손', 'C자'], ['편손', 'C자'], ['편손', 'C자'], ['편손', 'C자']],
  상담: [['C자', '주먹'], ['C자', '주먹'], ['주먹', '주먹'], ['C자', 'C자'], ['C자', '주먹']],
  어떻게: [['엄지', 'C자'], ['편손', '편손'], ['편손', '편손']],
  얼마: [['편손', '-'], ['C자', '-'], ['C자', '-'], ['C자', '-']],
  원하다: [['C자', '-'], ['검지', '-'], ['C자', '-']],
  감사: [['편손', '편손'], ['편손', '편손'], ['편손', '편손']],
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

// 프리셋 손을 녹화의 손 방향(화면 안)과 보이는 쪽에 맞춰 놓음. 손목이 원점인 kp 좌표
function shapeHand(name: PresetName, recorded: number[][], side: Side, f: Frame) {
  const from = (i: number) => [recorded[i][0] - recorded[0][0], recorded[i][1] - recorded[0][1]]
  const knuckles = [5, 9, 13, 17].map(from)
  const [x, y] = [0, 1].map((k) => knuckles.reduce((sum, p) => sum + p[k], 0))
  const length = Math.hypot(x, y) || 1
  const along = [x / length, y / length]
  // 검지 뿌리와 새끼 뿌리가 도는 방향으로 손바닥(1)·손등(-1)을 정함
  const [index, pinky] = [knuckles[0], knuckles[3]]
  const mirror = side === 'rh' ? 1 : -1
  const facing = (index[0] * pinky[1] - index[1] * pinky[0]) * mirror > 0 ? 1 : -1
  // 오른손 손바닥이 앞이고 손가락이 위면 엄지는 화면 왼쪽
  const thumbSide = [along[1] * mirror * facing, -along[0] * mirror * facing]
  return presetPoints(name).flatMap(([s, a, n]) => [
    (thumbSide[0] * s + along[0] * a) / f.frameW,
    (thumbSide[1] * s + along[1] * a) / f.frameH,
    (-facing * n) / f.frameW, // 음수가 카메라 쪽
  ])
}

const index: Record<string, string> = load('index.json')
const table: [string, [Pick, Pick][]][] = []

for (const [gloss, keys] of Object.entries(KEYS)) {
  const source = `${gloss}__P01__05.kp.json`
  const rec = load(source)
  const frames: Frame[] = keys.map((k) => rec.frames[k])
  const aspect = frames[0].frameW / frames[0].frameH

  // 몸통은 첫 자세로 고정. 녹화에 한 번도 안 잡힌 손은 내린 자세
  const body = frames[0].pose
  const shift = shoulderMid(body).map((v, i) => v - shoulderMid(rest.pose)[i])
  const detected = frames.map(handsOf)
  const arms = SIDES.map((side) =>
    frames.map((_, k) => {
      // 손이 안 잡힌 자세는 마지막으로 잡힌 자세를 유지. 처음부터 없으면 첫 정상 자세
      let from = detected.slice(0, k + 1).findLastIndex((h) => h[side])
      if (from < 0) from = detected.findIndex((h) => h[side])
      const at = (i: number) => point(rest.pose, i).map((v, n) => v + shift[n])
      if (from < 0) return { elbow: at(ELBOW[side]), wrist: at(WRIST[side]), hand: undefined, pick: '-' as Pick }
      const source = frames[from]
      const raw = detected[from][side]!
      const pts = Array.from({ length: 21 }, (_, i) => [
        raw[i * 3] * source.frameW,
        raw[i * 3 + 1] * source.frameH,
        raw[i * 3 + 2] * source.frameW,
      ])
      const pick = (SHAPES[gloss]?.[k]?.[side === 'rh' ? 0 : 1] ?? nearestPreset(pts)) as PresetName
      return {
        elbow: point(source.pose, ELBOW[side]),
        wrist: [raw[0], raw[1], 0], // 깊이는 retarget이 몸 앞 일정한 거리로 고정
        hand: shapeHand(pick, pts, side, source),
        pick: pick as Pick,
      }
    }),
  )
  const poses = frames.map((f, k) => ({ f, rh: arms[SIDES.indexOf('rh')][k], lh: arms[SIDES.indexOf('lh')][k] }))
  table.push([gloss, keys.map((_, k) => [poses[k].rh.pick, poses[k].lh.pick])])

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
      const [p, q] = [from[side].hand, to[side].hand]
      // 손 z는 손목 기준 값이라 손목은 0
      if (p && q) hands[side] = round(placeHand(p, q, [wrist[0], wrist[1], 0], t, aspect))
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

console.log('\n| 단어 | 자세 (원본 프레임) | 오른손 | 왼손 |\n|---|---|---|---|')
for (const [gloss, picks] of table) {
  picks.forEach(([r, l], k) => console.log(`| ${gloss} | ${k + 1} (${KEYS[gloss][k]}) | ${r} | ${l} |`))
}

writeFileSync(new URL('index.json', DIR), JSON.stringify(index, null, 2) + '\n')
