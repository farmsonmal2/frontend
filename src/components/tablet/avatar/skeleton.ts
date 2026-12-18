// KpFrame 한 장을 매끈한 캐릭터로 그림. 좌표 변환은 toWorld 하나, 나머지는 모양.
import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { KpFrame } from '../../../types/contract'

const Z_SCALE = 0.4 // 몸·손 깊이 배율
const HEAD_R = 0.1
const UP = new THREE.Vector3(0, 1, 0)
const HEAD_TALL = 1.08
const NECK_RATIO = 0.15 // 목 길이 / 어깨 너비
const NECK_R = 0.049
const SHOULDER_DROP = 0.014 // 소매 시작점을 어깨 관절보다 살짝 내림 (목이 보이게)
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
const ARM = { shoulder: 0.056, elbow: 0.042, wrist: 0.027 }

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
const BODY_DIRS = directions(3)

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
  const trim = matte(color.clone().multiplyScalar(0.7)) // 칼라·소매 끝
  const hairMat = new THREE.MeshStandardMaterial({ color: HAIR, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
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
      set(points: THREE.Vector3[], radius: (u: number) => number) {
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
        replace(mesh, geo)
        for (const { end, mesh: cap } of caps) {
          cap.position.copy(points[end === 0 ? 0 : points.length - 1])
          cap.scale.setScalar(radius(end))
        }
      },
    }
  }

  // ── 몸: 어깨까지 한 덩어리인 맨투맨 ──
  const torso = add(new THREE.BufferGeometry(), cloth)
  dynamic.push(torso)
  const collarGeo = new THREE.TorusGeometry(NECK_R + 0.006, 0.011, 14, 40)
  const cuffGeo = new THREE.CylinderGeometry(0.0295, 0.0295, 0.026, 24)
  fixed.push(collarGeo, cuffGeo)
  const collar = add(collarGeo, trim)
  collar.rotation.x = Math.PI / 2 + 0.16 // 앞이 살짝 낮게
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
    const palm = add(new THREE.BufferGeometry(), skin)
    dynamic.push(palm)
    // 엄지는 손목에서 시작해 손바닥의 엄지 두덩을 이룸
    const fingers = FINGERS.map(() => makeTube(skin, 16))
    return { palm, fingers, meshes: [palm, ...fingers.flatMap((f) => f.meshes)] }
  }
  // 소매: 어깨 쪽은 몸통에, 손목 쪽은 소매 끝에 가려지므로 마개가 필요 없음
  const makeArm = () => ({ sleeve: makeTube(cloth, 28, []), elbow: ball(cloth, ARM.elbow * 0.98), cuff: add(cuffGeo, trim) })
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
  function setPalm(mesh: THREE.Mesh) {
    const across = handPoints[5].clone().sub(handPoints[17]).multiplyScalar(WRIST_HALF)
    const balls: [THREE.Vector3, number][] = PALM.map(([i, r]) => [handPoints[i], r])
    balls.push([handPoints[0].clone().add(across), WRIST_R], [handPoints[0].clone().sub(across), WRIST_R])
    replace(mesh, blob(balls, PALM_DIRS))
  }

  // 몸통 모양은 어깨·골반이 눈에 띄게 움직였을 때만 다시 만듦
  function setTorso(left: THREE.Vector3, right: THREE.Vector3, top: number) {
    const next = [left.x, left.y, left.z, right.x, right.y, right.z, hipMid.x, hipMid.y, top]
    if (next.every((v, i) => Math.abs(v - torsoShape[i]) < 0.004)) return
    torsoShape.set(next)
    const width = left.distanceTo(right)
    const at = (from: THREE.Vector3, x: number, y: number) => new THREE.Vector3(from.x + x, y, from.z)
    const bottom = hipMid.y - 0.14
    const chest = THREE.MathUtils.lerp(shoulderMid.y, bottom, 0.3)
    replace(
      torso,
      blob(
        [
          [left, ARM.shoulder + 0.002],
          [right, ARM.shoulder + 0.002],
          [at(shoulderMid, -0.06, top - 0.032), 0.032],
          [at(shoulderMid, 0.06, top - 0.032), 0.032],
          [at(shoulderMid, -width * 0.2, chest), 0.086],
          [at(shoulderMid, width * 0.2, chest), 0.086],
          [at(hipMid, -width * 0.3, bottom), 0.082],
          [at(hipMid, width * 0.3, bottom), 0.082],
        ],
        BODY_DIRS,
      ),
    )
  }

  function update(f: KpFrame) {
    const aspect = f.frameW / f.frameH
    const toWorld = (out: THREE.Vector3, src: number[], i: number, zScale = Z_SCALE, zBase = 0) =>
      out.set((src[i * 3] - 0.5) * aspect, -(src[i * 3 + 1] - 0.5), zBase - src[i * 3 + 2] * zScale)

    for (let i = 0; i < 25; i++) toWorld(pose[i], f.pose, i)

    shoulderMid.addVectors(pose[11], pose[12]).multiplyScalar(0.5)
    hipMid.addVectors(pose[23], pose[24]).multiplyScalar(0.5)
    const width = pose[11].distanceTo(pose[12])

    // 머리: 중심은 양 귀(7·8) 중간보다 살짝 아래, 방향은 귀를 잇는 선과 코
    earMid.addVectors(pose[7], pose[8]).multiplyScalar(0.5)
    headGroup.position.set(earMid.x, earMid.y - 0.012, earMid.z)
    axisX.subVectors(pose[7], pose[8]).normalize()
    axisZ.subVectors(pose[0], earMid)
    axisZ.addScaledVector(axisX, -axisZ.dot(axisX)).normalize()
    axisY.crossVectors(axisZ, axisX)
    if (axisY.lengthSq() > 0.5) headGroup.quaternion.setFromRotationMatrix(headBasis.makeBasis(axisX, axisY, axisZ))
    const head = headGroup.position

    // 몸통 윗선은 턱에서 목 길이만큼 아래
    const chinY = head.y - HEAD_R * HEAD_TALL
    const top = chinY - width * NECK_RATIO
    const shoulders = [11, 12].map((i) => pose[i].clone().setY(pose[i].y - SHOULDER_DROP))
    setTorso(shoulders[0], shoulders[1], top)
    collar.position.set(shoulderMid.x, top - 0.004, shoulderMid.z + 0.006)
    neck.set(
      [new THREE.Vector3(shoulderMid.x, top - 0.03, shoulderMid.z), new THREE.Vector3(head.x, chinY + 0.035, head.z - 0.015)],
      () => NECK_R,
    )

    for (const side of ['l', 'r'] as const) {
      const [e, w] = side === 'l' ? [13, 15] : [14, 16]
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
      // 소매: 어깨 → 팔꿈치 → 손목. 끝이 손목을 살짝 덮음
      const arm = arms[side]
      const start = shoulders[side === 'l' ? 0 : 1]
      const upper = start.distanceTo(pose[e])
      const split = upper / (upper + pose[e].distanceTo(wrist) || 1)
      arm.sleeve.set([start, pose[e], wrist], (u) =>
        u < split
          ? THREE.MathUtils.lerp(ARM.shoulder, ARM.elbow, u / split)
          : THREE.MathUtils.lerp(ARM.elbow, ARM.wrist, (u - split) / (1 - split || 1)),
      )
      arm.elbow.position.copy(pose[e])
      const along = wrist.clone().sub(pose[e]).normalize()
      arm.cuff.position.copy(wrist).addScaledVector(along, -0.005)
      arm.cuff.quaternion.setFromUnitVectors(UP, along)
    }

    // ── 얼굴: x·y만 쓰고 머리 앞면에 붙임 ──
    const face = f.face
    for (const m of faceMeshes) m.visible = !!face
    if (!face) return
    const flat = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => toWorld(new THREE.Vector3(), face, from + i))
    const onHead = (p: THREE.Vector3, lift = 0.002) => {
      const dx = (p.x - head.x) / HEAD_R
      const dy = (p.y - head.y) / (HEAD_R * HEAD_TALL)
      p.z = head.z + HEAD_R * Math.sqrt(Math.max(1 - dx * dx - dy * dy, 0)) + lift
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

    // 입: 윗입술과 아랫입술 가운데를 지나는 곡선 하나
    const mouth = flat(22, 16)
    const box = new THREE.Box3().setFromPoints(mouth)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    // 가로로 다섯 구간의 위아래 가운데를 이음 (점 번호 순서에 기대지 않음)
    const line = [-0.5, -0.25, 0, 0.25, 0.5].map((k) => {
      const x = center.x + size.x * k
      const near = [...mouth].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).slice(0, 2)
      return new THREE.Vector3(x, (near[0].y + near[1].y) / 2, 0)
    })
    // 다문 입술의 높이/너비(약 0.4)보다 클 때만 벌어짐
    const open = THREE.MathUtils.clamp((size.y / (size.x || 1) - 0.45) / 0.35, 0, 1)
    lips.set(line.map((p) => onHead(p)), () => 0.0038)
    opening.visible = open > 0
    onHead(opening.position.set(center.x, center.y - 0.006 * open, 0), 0)
    opening.scale.set(size.x * 0.28, 0.011 * open, 0.004)
  }

  return {
    group,
    update,
    dispose() {
      for (const m of dynamic) m.geometry.dispose()
      for (const g of fixed) g.dispose()
      for (const m of [cloth, skin, ink, trim, hairMat]) m.dispose()
    },
  }
}
