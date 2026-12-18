// 손 21점을 "방향만 녹화, 길이는 고정"으로 다시 만듦. 원본·정제본·보간 프레임 모두 그릴 때 거침
import * as THREE from 'three'

// 길이는 모두 손 길이(손목 → 중지 끝)에 대한 비율
const THUMB = [0.22, 0.18, 0.15, 0.12]
// 검지~새끼: 손바닥 뼈 각도(도, +면 엄지 쪽), 손바닥 뼈 길이, 마디 길이
const FINGERS: [number, number, number[]][] = [
  [17, 0.53, [0.2, 0.13, 0.11]],
  [2, 0.52, [0.22, 0.15, 0.11]],
  [-12, 0.49, [0.2, 0.14, 0.11]],
  [-26, 0.46, [0.16, 0.1, 0.1]],
]
export const PALM_RATIO = FINGERS[1][1]

const BACK = -10 // 손등 쪽으로 꺾이는 한계(도)
const FLEX = [90, 110, 90] // 마디별 손바닥 쪽 한계
const SIDE = [15, 4, 4] // 마디별 좌우 벌어짐 한계. 뿌리만 벌어지고 나머지는 경첩
const THUMB_FLEX = 80
const THUMB_SIDE = 20

const FLIPPED = -40 // 검지~새끼의 가운데+끝마디 꺾임 평균(도)이 이보다 손등 쪽이면 뒤집힌 손

const rad = THREE.MathUtils.degToRad
const clamp = THREE.MathUtils.clamp

export interface Hand {
  points: THREE.Vector3[] // MediaPipe 순서 21점
  palm: THREE.Vector3 // 손바닥이 보는 방향
  palmar: THREE.Vector3[] // palmar[j] = 점 j에서 끝나는 마디의 손바닥 쪽 방향 (j = 1~20)
}

// v에서 dir 성분을 뺀 단위 벡터
const across = (v: THREE.Vector3, dir: THREE.Vector3) => v.clone().addScaledVector(dir, -v.dot(dir)).normalize()

// 이전 마디 기준으로 꺾임·벌어짐을 제한한 방향. palmar는 새 마디를 따라 돌림
function bend(d: THREE.Vector3, prev: THREE.Vector3, palmar: THREE.Vector3, max: number, side: number) {
  const lateral = prev.clone().cross(palmar)
  let flex = Math.atan2(d.dot(palmar), d.dot(prev))
  if (flex < rad(-100)) flex = rad(max) // 뒤로 한참 넘어간 값은 꽉 접은 것
  flex = clamp(flex, rad(BACK), rad(max))
  const turn = clamp(Math.asin(clamp(d.dot(lateral), -1, 1)), rad(-side), rad(side))
  const out = prev
    .clone()
    .multiplyScalar(Math.cos(flex))
    .addScaledVector(palmar, Math.sin(flex))
    .multiplyScalar(Math.cos(turn))
    .addScaledVector(lateral, Math.sin(turn))
    .normalize()
  palmar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(prev, out))
  return out
}

// 검지~새끼의 가운데 + 끝마디가 palm 쪽으로 꺾인 각의 평균. 음수면 손등 쪽.
// 마디마다 따로 부호를 정해 더함. 첫 마디와 끝마디를 한 번에 비교하면 90도 넘게 접힌 손(주먹)의 부호가 뒤집힘
function curl(source: THREE.Vector3[], palm: THREE.Vector3) {
  let sum = 0
  for (const mcp of [5, 9, 13, 17]) {
    // 경첩축은 손바닥 뼈(손목 → 뿌리) 기준으로 고정. 이 축으로 +면 손바닥 쪽
    const hinge = source[mcp].clone().sub(source[0]).cross(palm).normalize()
    const dirs = [0, 1, 2].map((k) => source[mcp + k + 1].clone().sub(source[mcp + k]).normalize())
    for (const k of [1, 2]) {
      sum += Math.atan2(dirs[k - 1].clone().cross(dirs[k]).dot(hinge), dirs[k - 1].dot(dirs[k]))
    }
  }
  return sum / 4
}

export function buildHand(source: THREE.Vector3[], right: boolean, length: number): Hand {
  const wrist = source[0]
  // 손바닥 좌표: x 손가락 쪽, s 엄지 쪽, n 손바닥 쪽
  const x = source[5].clone().add(source[9]).add(source[13]).add(source[17]).multiplyScalar(0.25).sub(wrist).normalize()
  const s = across(source[5].clone().sub(source[17]), x)
  const n = right ? s.clone().cross(x) : x.clone().cross(s)
  // 손가락이 손등 쪽으로 크게 꺾여 있으면 사람 손이 아니므로, 깊이 값이 틀려 앞뒤가 뒤집힌 것으로 봄
  if (curl(source, n) < rad(FLIPPED)) n.negate()
  const data = (from: number, to: number) => source[to].clone().sub(source[from]).normalize()

  const points = source.map(() => wrist.clone())
  const palmar = source.map(() => n.clone())
  const extend = (from: number, dir: THREE.Vector3, len: number) =>
    points[from + 1].copy(points[from]).addScaledVector(dir, len * length)

  // 엄지: 첫 마디는 녹화 방향 그대로, 나머지만 제한
  let dir = data(0, 1)
  points[1].copy(wrist).addScaledVector(dir, THUMB[0] * length)
  const thumbPalm = across(n.clone().multiplyScalar(0.5).addScaledVector(s, -1), dir)
  palmar[1].copy(thumbPalm)
  for (let j = 1; j < 4; j++) {
    dir = bend(data(j, j + 1), dir, thumbPalm, THUMB_FLEX, THUMB_SIDE)
    extend(j, dir, THUMB[j])
    palmar[j + 1].copy(thumbPalm)
  }

  FINGERS.forEach(([angle, metacarpal, lengths], i) => {
    const mcp = 5 + i * 4
    let dir = x.clone().multiplyScalar(Math.cos(rad(angle))).addScaledVector(s, Math.sin(rad(angle)))
    points[mcp].copy(wrist).addScaledVector(dir, metacarpal * length)
    const toPalm = across(n, dir)
    palmar[mcp].copy(toPalm)
    lengths.forEach((len, k) => {
      dir = bend(data(mcp + k, mcp + k + 1), dir, toPalm, FLEX[k], SIDE[k])
      extend(mcp + k, dir, len)
      palmar[mcp + k + 1].copy(toPalm)
    })
  })

  return { points, palm: n, palmar }
}
