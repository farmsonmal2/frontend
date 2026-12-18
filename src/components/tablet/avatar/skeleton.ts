// KpFrame 한 장을 매끈한 캐릭터로 그림. 좌표 변환은 toWorld 하나, 나머지는 모양.
import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { KpFrame } from '../../../types/contract'

const Z_SCALE = 0.4 // 몸·손 깊이 배율
const HEAD_R = 0.1
const HEAD_TALL = 1.08
const TORSO_HALF_DEPTH = 0.075
const SKIN = '#f0bd94' // 따뜻한 밝은 살색 (아바타 전용)
const INK = '#1b1b1f'

// 손가락: 지나는 관절 번호, 뿌리 굵기, 끝 굵기
const FINGERS: [number[], number, number][] = [
  [[1, 2, 3, 4], 0.0175, 0.0115],
  [[5, 6, 7, 8], 0.0145, 0.0102],
  [[9, 10, 11, 12], 0.0148, 0.0102],
  [[13, 14, 15, 16], 0.0142, 0.01],
  [[17, 18, 19, 20], 0.013, 0.0092],
]
// 손바닥: 이 점들을 감싸는 둥근 덩어리 [관절 번호, 두께(반지름)]
const PALM: [number, number][] = [
  [0, 0.025], [1, 0.022], [2, 0.017], [5, 0.0165], [9, 0.0165], [13, 0.016], [17, 0.0148],
]
const ARM = { shoulder: 0.058, elbow: 0.042, wrist: 0.027 }

const sphereGeo = new THREE.SphereGeometry(1, 24, 18)
// 손바닥 덩어리를 만들 때 점마다 둘러 찍는 방향
const AROUND = (() => {
  const geo = new THREE.IcosahedronGeometry(1, 1)
  const position = geo.getAttribute('position')
  const seen = new Map<string, THREE.Vector3>()
  for (let i = 0; i < position.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(position, i)
    seen.set(`${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`, v)
  }
  geo.dispose()
  return [...seen.values()]
})()

export interface Avatar {
  group: THREE.Group
  update: (frame: KpFrame) => void
  dispose: () => void
}

export function createAvatar(color: THREE.Color): Avatar {
  const group = new THREE.Group()
  const matte = (c: THREE.ColorRepresentation) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0 })
  const cloth = matte(color)
  const skin = matte(SKIN)
  const ink = matte(INK)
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
  const makeTube = (mat: THREE.Material, segments: number, closed = false, shadow = true) => {
    const mesh = add(new THREE.BufferGeometry(), mat, shadow)
    dynamic.push(mesh)
    const caps = closed ? [] : [ball(mat, 1, shadow), ball(mat, 1, shadow)]
    const center = new THREE.Vector3()
    const v = new THREE.Vector3()
    return {
      meshes: [mesh, ...caps],
      set(points: THREE.Vector3[], radius: (u: number) => number) {
        const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal')
        const radial = 12
        const geo = new THREE.TubeGeometry(curve, segments, 1, radial, closed)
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
        replace(mesh, geo)
        caps.forEach((cap, end) => {
          cap.position.copy(points[end === 0 ? 0 : points.length - 1])
          cap.scale.setScalar(radius(end))
        })
      },
    }
  }

  // ── 몸: 어깨가 둥근 후드티 ──
  const profile = [
    [0, -0.5], [0.4, -0.5], [0.44, -0.2], [0.49, 0.12], [0.52, 0.27], [0.49, 0.37], [0.38, 0.45], [0.2, 0.495], [0, 0.5],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const torsoGeo = new THREE.LatheGeometry(profile, 40)
  const hoodGeo = new THREE.TorusGeometry(0.072, 0.03, 14, 36)
  fixed.push(torsoGeo, hoodGeo)
  const torso = add(torsoGeo, cloth)
  const hood = add(hoodGeo, cloth)
  const neck = makeTube(skin, 4)
  const head = ball(skin)
  head.scale.set(HEAD_R, HEAD_R * HEAD_TALL, HEAD_R)

  // ── 팔과 손 ──
  const makeHand = () => {
    const palm = add(new THREE.BufferGeometry(), skin)
    dynamic.push(palm)
    const fingers = FINGERS.map(() => makeTube(skin, 16))
    return { palm, fingers, meshes: [palm, ...fingers.flatMap((f) => f.meshes)] }
  }
  const arms = { l: makeTube(cloth, 28), r: makeTube(cloth, 28) }
  const hands = { l: makeHand(), r: makeHand() }

  // ── 얼굴 (그림자 없음) ──
  const brows = [makeTube(ink, 12, false, false), makeTube(ink, 12, false, false)]
  const eyes = [ball(ink, 1, false), ball(ink, 1, false)]
  const lips = makeTube(ink, 40, true, false)
  const faceMeshes = [...brows.flatMap((b) => b.meshes), ...eyes, ...lips.meshes]

  const pose = Array.from({ length: 25 }, () => new THREE.Vector3())
  const handPoints = Array.from({ length: 21 }, () => new THREE.Vector3())
  const shoulderMid = new THREE.Vector3()
  const hipMid = new THREE.Vector3()

  function setPalm(mesh: THREE.Mesh) {
    const cloud = PALM.flatMap(([i, r]) => AROUND.map((d) => handPoints[i].clone().addScaledVector(d, r)))
    const hull = new ConvexGeometry(cloud)
    hull.deleteAttribute('normal') // 법선을 다시 계산해 면을 매끈하게
    const smooth = mergeVertices(hull)
    smooth.computeVertexNormals()
    hull.dispose()
    replace(mesh, smooth)
  }

  function update(f: KpFrame) {
    const aspect = f.frameW / f.frameH
    const toWorld = (out: THREE.Vector3, src: number[], i: number, zScale = Z_SCALE, zBase = 0) =>
      out.set((src[i * 3] - 0.5) * aspect, -(src[i * 3 + 1] - 0.5), zBase - src[i * 3 + 2] * zScale)

    for (let i = 0; i < 25; i++) toWorld(pose[i], f.pose, i)

    // 몸통: 어깨(11·12)와 골반(23·24). 아래는 화면 밖까지 내림
    shoulderMid.addVectors(pose[11], pose[12]).multiplyScalar(0.5)
    hipMid.addVectors(pose[23], pose[24]).multiplyScalar(0.5)
    const top = shoulderMid.y + 0.055
    const bottom = hipMid.y - 0.12
    const width = pose[11].distanceTo(pose[12])
    torso.position.set((shoulderMid.x + hipMid.x) / 2, (top + bottom) / 2, (shoulderMid.z + hipMid.z) / 2)
    torso.scale.set(width * 1.02, top - bottom, TORSO_HALF_DEPTH / 0.52)
    torso.rotation.z = Math.atan2(pose[11].y - pose[12].y, pose[11].x - pose[12].x)
    hood.position.set(shoulderMid.x, top - 0.008, shoulderMid.z - 0.012)
    hood.rotation.x = Math.PI / 2 - 0.3

    head.position.copy(pose[0])
    // 짧고 굵은 목
    const chin = head.position.clone().setY(head.position.y - HEAD_R * 0.6)
    neck.set([shoulderMid.clone().setY(shoulderMid.y + 0.02), chin], () => 0.047)

    for (const side of ['l', 'r'] as const) {
      const [s, e, w] = side === 'l' ? [11, 13, 15] : [12, 14, 16]
      const points = side === 'l' ? f.lh : f.rh
      const hand = hands[side]
      for (const m of hand.meshes) m.visible = !!points
      let wrist = pose[w]
      if (points) {
        // 손은 x·y 그대로, z는 pose 손목 z에 손 z(손목 기준)를 더함.
        // 손 z는 x와 같은 비율로 키워야 손가락 굽힘이 납작해지지 않음
        for (let i = 0; i < 21; i++) toWorld(handPoints[i], points, i, aspect, -f.pose[w * 3 + 2] * Z_SCALE)
        setPalm(hand.palm)
        FINGERS.forEach(([joints, base, tip], i) =>
          hand.fingers[i].set(joints.map((j) => handPoints[j]), (u) => base + (tip - base) * u),
        )
        wrist = handPoints[0]
      }
      // 소매: 어깨 → 팔꿈치 → 손목
      const upper = pose[s].distanceTo(pose[e])
      const split = upper / (upper + pose[e].distanceTo(wrist) || 1)
      arms[side].set([pose[s], pose[e], wrist], (u) =>
        u < split
          ? THREE.MathUtils.lerp(ARM.shoulder, ARM.elbow, u / split)
          : THREE.MathUtils.lerp(ARM.elbow, ARM.wrist, (u - split) / (1 - split || 1)),
      )
    }

    // ── 얼굴: x·y만 쓰고 머리 앞면에 붙임 ──
    const face = f.face
    for (const m of faceMeshes) m.visible = !!face
    if (!face) return
    const flat = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => toWorld(new THREE.Vector3(), face, from + i))
    const onHead = (p: THREE.Vector3, lift = 0.002) => {
      const dx = (p.x - head.position.x) / HEAD_R
      const dy = (p.y - head.position.y) / (HEAD_R * HEAD_TALL)
      p.z = head.position.z + HEAD_R * Math.sqrt(Math.max(1 - dx * dx - dy * dy, 0)) + lift
      return p
    }

    // 눈썹: 점을 x 순서로 지나는 짧고 둥근 선
    brows.forEach((brow, i) => {
      const points = flat(i * 5, 5).sort((a, b) => a.x - b.x)
      brow.set(points.map((p) => onHead(p)), () => 0.0042)
    })

    // 눈: 검은 타원. 눈 점들의 높이/너비 비율로 뜬 정도를 정함
    eyes.forEach((eye, i) => {
      const box = new THREE.Box3().setFromPoints(flat(10 + i * 6, 6))
      const size = box.getSize(new THREE.Vector3())
      const open = THREE.MathUtils.clamp(size.y / (size.x || 1) / 0.36, 0.15, 1.3)
      onHead(box.getCenter(eye.position), 0)
      eye.scale.set(0.0095, 0.0135 * open, 0.005)
    })

    // 입: 입술 점을 둘레 순서로 잇는 곡선 하나 (점 번호 순서에 기대지 않음)
    const mouth = flat(22, 16)
    const mid = mouth.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(mouth.length)
    mouth.sort((a, b) => Math.atan2(a.y - mid.y, a.x - mid.x) - Math.atan2(b.y - mid.y, b.x - mid.x))
    lips.set(mouth.map((p) => onHead(p)), () => 0.0036)
  }

  return {
    group,
    update,
    dispose() {
      for (const m of dynamic) m.geometry.dispose()
      for (const g of fixed) g.dispose()
      for (const m of [cloth, skin, ink]) m.dispose()
    },
  }
}
