// KpFrame 한 장을 매끈한 캐릭터로 그림. 좌표 변환은 toWorld 하나, 나머지는 모양.
import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { KpFrame } from '../../../types/contract'

const Z_SCALE = 0.4 // 몸·손 깊이 배율
// 비율은 모두 어깨 너비(pose 11·12 거리) 기준이라 실제 데이터에서도 유지됨
const HEAD_DIAMETER = 0.6
const SMILE = 0.08 // 입꼬리를 올리는 정도
// 얼굴 40점의 순서 (backend/contracts/face40.json): 눈썹 0~9, 눈 10~21, 입술 22~37, 코끝 38, 턱 39
// 입술 안 순서: 바깥 12점(0 = 61번 입꼬리, 6 = 291번 입꼬리) 뒤에 안쪽 12~15 = 78, 308, 13(위), 14(아래)
const LIPS = 22
const MOUTH_LINE = [[0, 12], [1, 11], [13, 14], [5, 7], [6, 13]] // 왼 입꼬리 → 오른 입꼬리
// 그리는 머리(반지름 기준)에서 눈 높이, 눈에서 입꼬리까지 거리
const EYE_AT = 0.28
const EYE_TO_MOUTH = 0.83
const NECK_SHOW = 0.08 // 목둘레 앞쪽 위로 보이는 목
const NECK_R = 0.135
const NECK_BASE = 0.2 // 어깨 관절에서 목둘레까지 높이
const HOLE_R = 0.148 // 목둘레 구멍 (목보다 살짝 큼)
const NECK_DIP = 0.04 // 목둘레 앞쪽이 내려간 깊이
const BAND = 0.035 // 목둘레 띠 폭
const AROUND = 48
const SHOULDER_R = 0.125
const ELBOW_R = 0.095
const SHOULDER_DROP = 0.05
const BROW_TILT = 0.1 // 눈썹 기울기 한계(라디안). 화나 보이지 않게
const HEAD_R = 0.1 // 머리 모양을 만드는 기준 크기 (그릴 때 늘리고 줄임)
const HEAD_TALL = 1.08
const PALM_SPAN = 0.097 // 손 굵기의 기준: 손목~중지 뿌리 길이
const UP = new THREE.Vector3(0, 1, 0)
const HAIR = '#3a2317' // 짙은 갈색 (아바타 전용)
const SKIN = '#f0bd94' // 따뜻한 밝은 살색 (아바타 전용)
const INK = '#1b1b1f'

// 손가락: 지나는 관절 번호, 뿌리 굵기, 끝 굵기
const FINGERS: [number[], number, number][] = [
  [[0, 1, 2, 3, 4], 0.0165, 0.0112],
  [[5, 6, 7, 8], 0.0145, 0.0102],
  [[9, 10, 11, 12], 0.0148, 0.0102],
  [[13, 14, 15, 16], 0.0142, 0.01],
  [[17, 18, 19, 20], 0.013, 0.0092],
]
// 손바닥: 손목·5·9·13·17번을 감싸는 두께 있는 둥근 판 [관절 번호, 두께의 절반]
const PALM: [number, number][] = [
  [5, 0.0165], [9, 0.0168], [13, 0.0162], [17, 0.0152],
]
const WRIST_R = 0.016
const WRIST_HALF = 0.1 // 손목 폭: 5~17번 간격에 대한 비율. 좁게 해서 손목을 잘록하게
const WRIST_SLEEVE = 0.027

const sphereGeo = new THREE.SphereGeometry(1, 24, 18)
// 둥근 덩어리를 만들 때 점마다 둘러 찍는 방향
function directions(detail: number): THREE.Vector3[] {
  const geo = new THREE.IcosahedronGeometry(1, detail)
  const position = geo.getAttribute('position')
  const seen = new Map<string, THREE.Vector3>()
  for (let i = 0; i < position.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(position, i)
    seen.set(`${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`, v)
  }
  geo.dispose()
  return [...seen.values()]
}
const PALM_DIRS = directions(2)

// 공 여러 개를 감싼 매끈한 덩어리 [중심, 반지름]
function blob(balls: [THREE.Vector3, number][], dirs: THREE.Vector3[]): THREE.BufferGeometry {
  const hull = new ConvexGeometry(balls.flatMap(([c, r]) => dirs.map((d) => c.clone().addScaledVector(d, r))))
  hull.deleteAttribute('normal') // 법선을 다시 계산해 면을 매끈하게
  hull.deleteAttribute('uv')
  const smooth = mergeVertices(hull)
  smooth.computeVertexNormals()
  hull.dispose()
  return smooth
}

// 좌표 변환. 몸은 z에 Z_SCALE, 손은 화면 비율을 곱함
function place(out: THREE.Vector3, f: KpFrame, src: number[], i: number, zScale = Z_SCALE, zBase = 0) {
  return out.set((src[i * 3] - 0.5) * (f.frameW / f.frameH), -(src[i * 3 + 1] - 0.5), zBase - src[i * 3 + 2] * zScale)
}

// 화면에 담을 범위: 머리 위부터 아래쪽 팔꿈치(13·14) 밑 어깨 너비 10%까지
export interface Framing {
  top: number
  cut: number // 화면 아래 끝
  centerX: number
  frontZ: number // 가슴 앞면 깊이 (아래 끝을 맞추는 기준)
  headZ: number
  halfWidth: number // 팔과 손이 벌어지는 폭의 절반
}

export function measure(frames: KpFrame[]): Framing {
  const v = new THREE.Vector3()
  const at = (f: KpFrame, i: number) => place(new THREE.Vector3(), f, f.pose, i)
  const first = frames[0]
  const [left, right] = [at(first, 11), at(first, 12)]
  const width = left.distanceTo(right)
  const mid = left.clone().add(right).multiplyScalar(0.5)
  const radius = (HEAD_DIAMETER / 2) * width
  const chin = mid.y + (NECK_BASE - NECK_DIP + NECK_SHOW) * width
  let elbow = Infinity
  let half = width * 0.625
  for (const f of frames) {
    for (const i of [13, 14]) elbow = Math.min(elbow, place(v, f, f.pose, i).y)
    for (const i of [13, 14, 15, 16]) half = Math.max(half, Math.abs(place(v, f, f.pose, i).x - mid.x))
    for (const hand of [f.lh, f.rh]) {
      if (hand) for (let i = 0; i < 21; i++) half = Math.max(half, Math.abs(place(v, f, hand, i).x - mid.x))
    }
  }
  return {
    top: chin + radius * HEAD_TALL * 2.1, // 머리카락까지
    cut: elbow - 0.1 * width,
    centerX: mid.x,
    frontZ: mid.z + 0.19 * width,
    headZ: at(first, 7).add(at(first, 8)).z / 2 + radius * 0.5,
    halfWidth: half + 0.03,
  }
}

export interface Avatar {
  group: THREE.Group
  // floor: 몸통을 여기까지만 그림
  update: (frame: KpFrame, floor?: number) => void
  dispose: () => void
}

export function createAvatar(color: THREE.Color): Avatar {
  const group = new THREE.Group()
  const matte = (c: THREE.ColorRepresentation) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0 })
  const cloth = matte(color)
  cloth.side = THREE.DoubleSide // 목둘레 구멍 안쪽도 옷으로 보이게
  const band = matte(color.clone().multiplyScalar(0.82)) // 목둘레 띠는 아주 살짝만 진하게
  band.side = THREE.DoubleSide
  const skin = matte(SKIN)
  const ink = matte(INK)
  const trim = matte(color.clone().multiplyScalar(0.7)) // 소매 끝
  const hairMat = new THREE.MeshStandardMaterial({ color: HAIR, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
  const handSkin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })
  const nailMat = new THREE.MeshStandardMaterial({ color: '#f6c3b8', roughness: 0.7, metalness: 0 })
  const backTone = new THREE.Color(SKIN)
  const palmTone = backTone.clone().lerp(new THREE.Color('#ffdcc4'), 0.6) // 손바닥 쪽은 아주 조금 밝고 따뜻하게
  // 법선이 손바닥 쪽(toPalm)을 향할수록 밝은 색
  const tintPalm = (geo: THREE.BufferGeometry, toPalm: (i: number) => THREE.Vector3) => {
    const normals = geo.getAttribute('normal')
    const colors = new Float32Array(normals.count * 3)
    const n = new THREE.Vector3()
    const c = new THREE.Color()
    for (let i = 0; i < normals.count; i++) {
      const t = THREE.MathUtils.smoothstep(n.fromBufferAttribute(normals, i).dot(toPalm(i)), -0.2, 0.6)
      c.copy(backTone).lerp(palmTone, t).toArray(colors, i * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  }
  const dynamic: THREE.Mesh[] = [] // 매 프레임 모양을 새로 만드는 것
  const fixed: THREE.BufferGeometry[] = []

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true) => {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.castShadow = shadow
    mesh.receiveShadow = shadow
    group.add(mesh)
    return mesh
  }
  const replace = (mesh: THREE.Mesh, geo: THREE.BufferGeometry) => {
    mesh.geometry.dispose()
    mesh.geometry = geo
  }
  const ball = (mat: THREE.Material, r = 1, shadow = true) => {
    const m = add(sphereGeo, mat, shadow)
    m.scale.setScalar(r)
    return m
  }

  // 점들을 지나는 매끈한 튜브. radius(u)로 굵기를 바꿈. 열린 튜브는 양 끝을 같은 굵기로 둥글게 막음
  const makeTube = (mat: THREE.Material, segments: number, ends: (0 | 1)[] = [0, 1], shadow = true) => {
    const mesh = add(new THREE.BufferGeometry(), mat, shadow)
    dynamic.push(mesh)
    const caps = ends.map((end) => ({ end, mesh: ball(mat, 1, shadow) }))
    const center = new THREE.Vector3()
    const v = new THREE.Vector3()
    return {
      meshes: [mesh, ...caps.map((c) => c.mesh)],
      set(points: THREE.Vector3[], radius: (u: number) => number, palmAt?: (u: number) => THREE.Vector3) {
        const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
        const radial = 12
        const geo = new THREE.TubeGeometry(curve, segments, 1, radial)
        const position = geo.getAttribute('position')
        for (let i = 0; i <= segments; i++) {
          curve.getPointAt(i / segments, center)
          const r = radius(i / segments)
          for (let j = 0; j <= radial; j++) {
            const k = i * (radial + 1) + j
            v.fromBufferAttribute(position, k).sub(center).multiplyScalar(r).add(center)
            position.setXYZ(k, v.x, v.y, v.z)
          }
        }
        if (palmAt) tintPalm(geo, (k) => palmAt(Math.floor(k / (radial + 1)) / segments))
        replace(mesh, geo)
        for (const { end, mesh: cap } of caps) {
          cap.position.copy(points[end === 0 ? 0 : points.length - 1])
          cap.scale.setScalar(radius(end))
        }
      },
    }
  }

  // ── 몸: 둥근 목둘레 구멍이 있는 맨투맨. 모양은 setTorso에서 만듦 ──
  const torso = new THREE.Mesh(new THREE.BufferGeometry(), [band, cloth])
  torso.castShadow = true
  torso.receiveShadow = true
  group.add(torso)
  dynamic.push(torso)
  const cuffGeo = new THREE.CylinderGeometry(0.0295, 0.0295, 0.026, 24)
  fixed.push(cuffGeo)
  const neck = makeTube(skin, 4, [])

  // ── 머리와 머리카락: 한 묶음으로 같이 돎 ──
  const headGroup = new THREE.Group()
  group.add(headGroup)
  const inHead = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    headGroup.add(mesh)
    return mesh
  }
  inHead(sphereGeo, skin).scale.set(HEAD_R, HEAD_R * HEAD_TALL, HEAD_R)
  // 헤어 캡: 반구를 뒤로 기울여 앞은 이마 위, 뒤는 목덜미 쪽까지
  const capGeo = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.5)
  capGeo.rotateX(-0.8)
  inHead(capGeo, hairMat).scale.set(HEAD_R * 1.07, HEAD_R * HEAD_TALL * 1.07, HEAD_R * 1.07)
  // 앞머리: 이마선을 따라 옆으로 넘긴 짧은 가닥
  const onSkull = (x: number, y: number) => {
    const z = HEAD_R * Math.sqrt(Math.max(1 - (x / HEAD_R) ** 2 - (y / (HEAD_R * HEAD_TALL)) ** 2, 0))
    return new THREE.Vector3(x, y, z + 0.003)
  }
  const bangCurve = new THREE.CatmullRomCurve3([onSkull(-0.064, 0.064), onSkull(-0.025, 0.08), onSkull(0.018, 0.081), onSkull(0.056, 0.068)])
  const bangGeo = new THREE.TubeGeometry(bangCurve, 20, 0.011, 12)
  fixed.push(capGeo, bangGeo)
  inHead(bangGeo, hairMat)
  for (const t of [0, 1]) inHead(sphereGeo, hairMat).position.copy(bangCurve.getPoint(t))
  headGroup.children.slice(-2).forEach((m) => m.scale.setScalar(0.011))

  // ── 팔과 손 ──
  const makeHand = () => {
    const palm = add(new THREE.BufferGeometry(), handSkin)
    dynamic.push(palm)
    // 엄지는 손목에서 시작해 손바닥의 엄지 두덩을 이룸
    const fingers = FINGERS.map(() => {
      const tube = makeTube(handSkin, 16, [])
      const tip = ball(skin)
      return { ...tube, tip, meshes: [...tube.meshes, tip] }
    })
    const nails = FINGERS.map(() => ball(nailMat, 1, false))
    return { palm, fingers, nails, meshes: [palm, ...fingers.flatMap((f) => f.meshes), ...nails] }
  }
  // 소매: 어깨 쪽은 몸통에, 손목 쪽은 소매 끝에 가려지므로 마개가 필요 없음
  const makeArm = () => ({ sleeve: makeTube(cloth, 28, []), elbow: ball(cloth), cuff: add(cuffGeo, trim) })
  const arms = { l: makeArm(), r: makeArm() }
  const hands = { l: makeHand(), r: makeHand() }

  // ── 얼굴 (그림자 없음) ──
  const brows = [makeTube(ink, 12, [0, 1], false), makeTube(ink, 12, [0, 1], false)]
  const eyes = [ball(ink, 1, false), ball(ink, 1, false)]
  const lips = makeTube(ink, 20, [0, 1], false)
  const opening = ball(ink, 1, false) // 입을 벌렸을 때만 보임
  const faceMeshes = [...brows.flatMap((b) => b.meshes), ...eyes, ...lips.meshes, opening]

  const pose = Array.from({ length: 25 }, () => new THREE.Vector3())
  const handPoints = Array.from({ length: 21 }, () => new THREE.Vector3())
  const shoulderMid = new THREE.Vector3()
  const hipMid = new THREE.Vector3()
  const earMid = new THREE.Vector3()
  const axisX = new THREE.Vector3()
  const axisY = new THREE.Vector3()
  const axisZ = new THREE.Vector3()
  const headBasis = new THREE.Matrix4()
  const torsoShape = new Float32Array(9) // 마지막으로 만든 몸통의 기준값
  const palmNormal = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  // 손바닥 판, 손가락, 손톱. right는 오른손
  function drawHand(hand: ReturnType<typeof makeHand>, right: boolean, size: number) {
    const p = handPoints
    palmNormal.subVectors(p[5], p[0]).cross(p[17].clone().sub(p[0])).normalize()
    if (!right) palmNormal.negate()

    const across = p[5].clone().sub(p[17]).multiplyScalar(WRIST_HALF)
    const balls: [THREE.Vector3, number][] = PALM.map(([i, r]) => [p[i], r * size])
    balls.push([p[0].clone().add(across), WRIST_R * size], [p[0].clone().sub(across), WRIST_R * size])
    const shape = blob(balls, PALM_DIRS)
    tintPalm(shape, () => palmNormal)
    replace(hand.palm, shape)

    FINGERS.forEach(([joints, base, tip], i) => {
      const points = joints.map((j) => p[j])
      const dirs = points.slice(1).map((v, n) => v.clone().sub(points[n]).normalize())
      // 손등 방향을 마디가 꺾이는 만큼 따라 돌림. 엄지는 바깥쪽으로 틀어져 있음
      const dorsal = palmNormal.clone().negate()
      let along = p[joints[joints.length - 4]].clone().sub(p[0]).normalize()
      if (i === 0) {
        dorsal.multiplyScalar(0.5).add(p[5].clone().sub(p[17]).normalize()).normalize()
        along = dirs[0]
      }
      const toPalm = dirs.map((dir) => {
        dorsal.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(along, dir))
        along = dir
        return dorsal.clone().negate()
      })
      const finger = hand.fingers[i]
      finger.set(
        points,
        (u) => (base + (tip - base) * u) * size,
        (u) => toPalm[Math.min(Math.floor(u * toPalm.length), toPalm.length - 1)],
      )
      finger.tip.position.copy(points[points.length - 1])
      finger.tip.scale.setScalar(tip * size)

      // 손톱: 끝마디의 손등 쪽
      const dir = dirs[dirs.length - 1]
      const up = dorsal.clone().addScaledVector(dir, -dorsal.dot(dir)).normalize()
      const nail = hand.nails[i]
      const r = tip * size
      nail.position.copy(points[points.length - 2]).lerp(points[points.length - 1], 0.68).addScaledVector(up, r * 0.9)
      nail.quaternion.setFromRotationMatrix(basis.makeBasis(dir.clone().cross(up).normalize(), dir, up))
      nail.scale.set(r * 0.72, r * 1.15, r * 0.3)
    })
  }

  // 몸통 모양은 어깨·골반이 눈에 띄게 움직였을 때만 다시 만듦.
  // 목둘레에서 어깨, 허리로 내려가는 둥근 고리들을 이어 붙임
  function setTorso(left: THREE.Vector3, right: THREE.Vector3, top: number, floor: number) {
    const next = [left.x, left.y, left.z, right.x, right.y, right.z, hipMid.x, floor, top]
    if (next.every((v, i) => Math.abs(v - torsoShape[i]) < 0.004)) return
    torsoShape.set(next)
    const w = left.distanceTo(right)
    const sy = shoulderMid.y
    const bottom = Math.min(floor, sy - 0.8 * w) - 0.2 * w // 모양의 끝. floor 아래는 그리지 않음
    // [반너비, 높이, 반깊이]: 목에서 어깨 끝으로 둥글게 내려가고 허리로 갈수록 좁아짐
    const profile = new THREE.CatmullRomCurve3(
      [
        [HOLE_R * w, top, HOLE_R * w],
        [0.31 * w, top - 0.045 * w, 0.165 * w],
        [0.5 * w, sy + 0.095 * w, 0.175 * w],
        [0.61 * w, sy + 0.01 * w, 0.19 * w],
        [0.625 * w, sy - 0.08 * w, 0.195 * w],
        [0.55 * w, sy - 0.22 * w, 0.19 * w],
        [0.45 * w, sy - 0.4 * w, 0.195 * w],
        [0.39 * w, sy - 0.7 * w, 0.175 * w],
        [0.4 * w, bottom, 0.175 * w],
      ].map(([a, y, b]) => new THREE.Vector3(a, y, b)),
      false,
      'centripetal',
    )
    const length = profile.getLength()
    const first = Math.min((BAND * w) / length, 0.2)
    const stops = [0, first / 2, first, ...Array.from({ length: 30 }, (_, i) => first + ((1 - first) * (i + 1)) / 30)]
    const tilt = (left.y - right.y) / (left.x - right.x || 1)
    const position: number[] = []
    const ring = new THREE.Vector3()
    let rings = 0
    let reached = false
    stops.forEach((u) => {
      if (reached) return
      profile.getPointAt(Math.min(u, 1), ring)
      reached = ring.y <= floor
      if (reached) ring.y = floor
      rings++
      const lower = THREE.MathUtils.smoothstep(u, 0, 0.35) // 아래로 갈수록 골반 중심, 살짝 각진 둥근 단면
      const cx = THREE.MathUtils.lerp(shoulderMid.x, hipMid.x, u)
      const cz = THREE.MathUtils.lerp(shoulderMid.z, hipMid.z, u)
      const power = 1 - 0.18 * lower
      for (let j = 0; j < AROUND; j++) {
        const angle = (j / AROUND) * Math.PI * 2
        const [c, s] = [Math.cos(angle), Math.sin(angle)]
        const x = ring.x * Math.sign(c) * Math.abs(c) ** power
        const dip = NECK_DIP * w * Math.max(s, 0) ** 2 * (1 - lower)
        position.push(cx + x, ring.y + tilt * x * lower - dip, cz + ring.z * s)
      }
    })
    const index: number[] = []
    for (let r = 0; r < rings - 1; r++) {
      for (let j = 0; j < AROUND; j++) {
        const a = r * AROUND + j
        const b = r * AROUND + ((j + 1) % AROUND)
        index.push(a, b, a + AROUND, b, b + AROUND, a + AROUND)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const bandCount = 2 * AROUND * 6
    geo.addGroup(0, bandCount, 0)
    geo.addGroup(bandCount, index.length - bandCount, 1)
    replace(torso, geo)
  }

  function update(f: KpFrame, floor = -0.6) {
    const aspect = f.frameW / f.frameH
    const toWorld = (out: THREE.Vector3, src: number[], i: number, zScale = Z_SCALE, zBase = 0) =>
      place(out, f, src, i, zScale, zBase)

    for (let i = 0; i < 25; i++) toWorld(pose[i], f.pose, i)

    shoulderMid.addVectors(pose[11], pose[12]).multiplyScalar(0.5)
    hipMid.addVectors(pose[23], pose[24]).multiplyScalar(0.5)
    const width = pose[11].distanceTo(pose[12])

    // 머리: 크기와 높이는 어깨에서, 좌우·앞뒤와 방향은 귀(7·8)와 코에서
    const radius = (HEAD_DIAMETER / 2) * width
    const top = shoulderMid.y + NECK_BASE * width // 목둘레 뒤쪽 높이
    const chinY = top - (NECK_DIP - NECK_SHOW) * width
    earMid.addVectors(pose[7], pose[8]).multiplyScalar(0.5)
    headGroup.position.set(earMid.x, chinY + radius * HEAD_TALL, earMid.z)
    headGroup.scale.setScalar(radius / HEAD_R)
    axisX.subVectors(pose[7], pose[8]).normalize()
    axisZ.subVectors(pose[0], earMid)
    axisZ.addScaledVector(axisX, -axisZ.dot(axisX)).normalize()
    axisY.crossVectors(axisZ, axisX)
    if (axisY.lengthSq() > 0.5) headGroup.quaternion.setFromRotationMatrix(headBasis.makeBasis(axisX, axisY, axisZ))
    const head = headGroup.position

    const shoulders = [11, 12].map((i) => pose[i].clone().setY(pose[i].y - SHOULDER_DROP * width))
    setTorso(shoulders[0], shoulders[1], top, floor)
    // 목은 구멍 가운데를 곧게 지나 몸통 안으로 들어감
    neck.set(
      [
        new THREE.Vector3(shoulderMid.x, top - 0.12 * width, shoulderMid.z),
        new THREE.Vector3(shoulderMid.x, top, shoulderMid.z),
        new THREE.Vector3(head.x, chinY + radius * 0.35, head.z - radius * 0.15),
      ],
      () => NECK_R * width,
    )

    for (const side of ['l', 'r'] as const) {
      const [e, w] = side === 'l' ? [13, 15] : [14, 16]
      const points = side === 'l' ? f.lh : f.rh
      const hand = hands[side]
      for (const m of hand.meshes) m.visible = !!points
      let wrist = pose[w]
      let size = 1 // 손 크기에 맞춘 굵기 배율
      if (points) {
        // 손은 x·y 그대로, z는 pose 손목 z에 손 z(손목 기준)를 더함.
        // 손 z는 x와 같은 비율로 키워야 손가락 굽힘이 납작해지지 않음
        for (let i = 0; i < 21; i++) toWorld(handPoints[i], points, i, aspect, -f.pose[w * 3 + 2] * Z_SCALE)
        size = handPoints[0].distanceTo(handPoints[9]) / PALM_SPAN
        drawHand(hand, side === 'r', size)
        wrist = handPoints[0]
      }
      // 소매: 어깨 → 팔꿈치 → 손목. 끝이 손목을 살짝 덮음
      const arm = arms[side]
      const start = shoulders[side === 'l' ? 0 : 1]
      const upper = start.distanceTo(pose[e])
      const split = upper / (upper + pose[e].distanceTo(wrist) || 1)
      const [shoulderR, elbowR, wristR] = [SHOULDER_R * 0.96 * width, ELBOW_R * width, WRIST_SLEEVE * size]
      arm.sleeve.set([start, pose[e], wrist], (u) =>
        u < split
          ? THREE.MathUtils.lerp(shoulderR, elbowR, u / split)
          : THREE.MathUtils.lerp(elbowR, wristR, (u - split) / (1 - split || 1)),
      )
      arm.elbow.scale.setScalar(elbowR * 0.98)
      arm.cuff.scale.setScalar(size)
      arm.elbow.position.copy(pose[e])
      const along = wrist.clone().sub(pose[e]).normalize()
      arm.cuff.position.copy(wrist).addScaledVector(along, -0.005)
      arm.cuff.quaternion.setFromUnitVectors(UP, along)
    }

    // ── 얼굴: x·y만 쓰고 머리 앞면에 붙임 ──
    const face = f.face
    for (const m of faceMeshes) m.visible = !!face
    if (!face) return
    // 실제 얼굴은 귀 간격에 비해 위아래로 길어서, 눈~입꼬리 거리로 크기를 맞추고 눈 높이에 붙임
    const at = (i: number) => toWorld(new THREE.Vector3(), face, i)
    let eyeY = 0
    for (let i = 10; i < 22; i++) eyeY += at(i).y / 12
    const span = eyeY - (at(LIPS).y + at(LIPS + 6).y) / 2
    const fitFace = span > 0 ? (EYE_TO_MOUTH * radius) / span : 1
    const unitSize = radius / HEAD_R
    const flat = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => {
        const p = at(from + i)
        return p.set(head.x + (p.x - earMid.x) * fitFace, head.y + EYE_AT * radius + (p.y - eyeY) * fitFace, 0)
      })
    const onHead = (p: THREE.Vector3, lift = 0.002) => {
      const dx = (p.x - head.x) / radius
      const dy = (p.y - head.y) / (radius * HEAD_TALL)
      p.z = head.z + radius * Math.sqrt(Math.max(1 - dx * dx - dy * dy, 0)) + lift
      return p
    }

    // 눈썹: 높이는 데이터를 따르되 거의 수평인 부드러운 곡선
    brows.forEach((brow, i) => {
      const points = flat(i * 5, 5).sort((a, b) => a.x - b.x)
      const mid = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length)
      const [first, last] = [points[0], points[points.length - 1]]
      const half = (last.x - first.x) / 2
      const tilt = Math.tan(THREE.MathUtils.clamp(Math.atan2(last.y - first.y, last.x - first.x), -BROW_TILT, BROW_TILT))
      brow.set(
        [-1, 0, 1].map((n) => onHead(new THREE.Vector3(mid.x + n * half, mid.y + n * half * tilt + (n ? -0.07 : 0.14) * half, 0))),
        () => 0.0036 * unitSize,
      )
    })

    // 눈: 검은 타원. 눈 점들의 높이/너비 비율로 뜬 정도를 정함
    eyes.forEach((eye, i) => {
      const box = new THREE.Box3().setFromPoints(flat(10 + i * 6, 6))
      const size = box.getSize(new THREE.Vector3())
      const open = THREE.MathUtils.clamp(size.y / (size.x || 1) / 0.36, 0.15, 1.3)
      onHead(box.getCenter(eye.position), 0)
      eye.scale.set(0.0095, 0.0135 * open, 0.005).multiplyScalar(unitSize)
    })

    // 입: 입꼬리·윗입술 안쪽 → 아랫입술 안쪽 가운데를 지나는 곡선 하나
    const mouth = flat(LIPS, 16)
    const width40 = mouth[0].distanceTo(mouth[6])
    const line = MOUTH_LINE.map(([a, b], n) => {
      const p = mouth[a].clone().add(mouth[b]).multiplyScalar(0.5)
      // 입꼬리만 아주 살짝 올림 (가운데 0, 양 끝이 입 너비의 8%)
      p.y += SMILE * width40 * ((n - 2) / 2) ** 2
      return p
    })
    const center = line[2]
    // 안쪽 입술(13·14) 사이가 벌어진 만큼 입을 연 것으로
    const gap = Math.abs(mouth[14].y - mouth[15].y) / (width40 || 1)
    const open = THREE.MathUtils.clamp((gap - 0.06) / 0.3, 0, 1)
    lips.set(line.map((p) => onHead(p)), () => 0.0038 * unitSize)
    opening.visible = open > 0
    onHead(opening.position.set(center.x, center.y - 0.006 * open, 0), 0)
    opening.scale.set(width40 * 0.28, 0.011 * open * unitSize, 0.004)
  }

  return {
    group,
    update,
    dispose() {
      for (const m of dynamic) m.geometry.dispose()
      for (const g of fixed) g.dispose()
      for (const m of [cloth, band, skin, ink, trim, hairMat, handSkin, nailMat]) m.dispose()
    },
  }
}
