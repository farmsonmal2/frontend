// KpFrame 한 장을 three.js 아바타로. 관절은 구, 관절 사이는 원기둥(양 끝 구와 합쳐 캡슐 모양)
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { KpFrame } from '../../../types/contract'

const Z_SCALE = 0.4 // 몸·손 깊이 배율
const HEAD_R = 0.1
const TORSO_DEPTH = 0.14

const UP = new THREE.Vector3(0, 1, 0)
const sphereGeo = new THREE.SphereGeometry(1, 20, 14)
const rodGeo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true)

// 손가락 마디 연결 (MediaPipe 손 번호)
const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]

// 손바닥 면: 손목과 손가락 뿌리(5·9·13·17)
const PALM = [0, 5, 9, 13, 17]
const PALM_HALF = 0.014 // 면 두께의 절반

export interface Avatar {
  group: THREE.Group
  update: (frame: KpFrame) => void
  dispose: () => void
}

export function createAvatar(color: THREE.Color): Avatar {
  const group = new THREE.Group()
  const white = new THREE.Color('#fff')
  const material = (mix: number) => new THREE.MeshStandardMaterial({ color: color.clone().lerp(white, mix), roughness: 0.7 })
  // 손이 몸통과 구별되게 손·머리는 밝게
  const body = material(0)
  const arm = material(0.18)
  const skin = material(0.55)
  const knuckle = material(0.25) // 손가락 관절은 마디보다 진하게
  const palmMat = material(0.8) // 손바닥은 밝게
  const backMat = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.55), roughness: 0.8 }) // 손등은 어둡게
  const palmGeos: THREE.BufferGeometry[] = []
  const mark = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.35), roughness: 0.8 })

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  const ball = (r: number, mat: THREE.Material) => {
    const m = add(sphereGeo, mat)
    m.scale.setScalar(r)
    return m
  }
  const bone = (r: number, mat: THREE.Material) => {
    const rod = add(rodGeo, mat)
    const dir = new THREE.Vector3()
    return (a: THREE.Vector3, b: THREE.Vector3) => {
      dir.subVectors(b, a)
      const len = dir.length()
      rod.position.addVectors(a, b).multiplyScalar(0.5)
      rod.scale.set(r, len || 1e-6, r)
      if (len > 0) rod.quaternion.setFromUnitVectors(UP, dir.divideScalar(len))
    }
  }

  const torsoGeo = new RoundedBoxGeometry(1, 1, 1, 4, 0.2)
  const torso = add(torsoGeo, body)
  const head = ball(HEAD_R, skin)
  const neck = bone(0.035, skin)

  const makeArm = () => ({
    upper: bone(0.04, arm),
    fore: bone(0.034, arm),
    shoulder: ball(0.052, arm),
    elbow: ball(0.04, arm),
    wrist: ball(0.032, arm),
  })
  // 손바닥 쪽과 손등 쪽을 면 두 장으로. 삼각형 앞면이 바깥을 향하도록 감는 방향을 정함
  const makePalmSide = (mat: THREE.Material, reversed: boolean) => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PALM.length * 3), 3))
    geo.setIndex([1, 2, 3].flatMap((i) => (reversed ? [0, i + 1, i] : [0, i, i + 1])))
    palmGeos.push(geo)
    const mesh = add(geo, mat)
    mesh.frustumCulled = false // 점이 매 프레임 바뀜
    return mesh
  }
  // 오른손은 0→5→17 순서가 손바닥에서 볼 때 반시계, 왼손은 반대
  const makeHand = (right: boolean) => {
    const joints = Array.from({ length: 21 }, (_, i) => ball(i === 0 ? 0.026 : 0.0165, i === 0 ? skin : knuckle))
    const bones = HAND_BONES.map(() => bone(0.013, skin))
    const first = group.children.length - joints.length - bones.length
    const meshes = group.children.slice(first)
    const palm = makePalmSide(palmMat, !right)
    const dorsum = makePalmSide(backMat, right)
    return { right, joints, bones, palm, dorsum, meshes: [...meshes, palm, dorsum] }
  }
  const arms = { l: makeArm(), r: makeArm() }
  const hands = { l: makeHand(false), r: makeHand(true) }

  const brows = Array.from({ length: 10 }, () => ball(0.006, mark))
  const eyes = [ball(0.011, mark), ball(0.011, mark)]
  const lips = Array.from({ length: 16 }, () => ball(0.005, mark))
  const faceMeshes = [...brows, ...eyes, ...lips]

  const pose = Array.from({ length: 25 }, () => new THREE.Vector3())
  const handPoints = Array.from({ length: 21 }, () => new THREE.Vector3())
  const shoulderMid = new THREE.Vector3()
  const hipMid = new THREE.Vector3()
  const facePoint = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const edge = new THREE.Vector3()

  // offset: 손바닥이 향하는 방향으로 면을 띄우는 거리
  function setPalm(mesh: THREE.Mesh, offset: number) {
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    PALM.forEach((p, i) => {
      const v = handPoints[p]
      position.setXYZ(i, v.x + normal.x * offset, v.y + normal.y * offset, v.z + normal.z * offset)
    })
    position.needsUpdate = true
    mesh.geometry.computeVertexNormals()
  }

  function update(f: KpFrame) {
    const aspect = f.frameW / f.frameH
    const toWorld = (out: THREE.Vector3, src: number[], i: number, zScale = Z_SCALE, zBase = 0) =>
      out.set((src[i * 3] - 0.5) * aspect, -(src[i * 3 + 1] - 0.5), zBase - src[i * 3 + 2] * zScale)

    for (let i = 0; i < 25; i++) toWorld(pose[i], f.pose, i)

    // 몸통: 어깨(11·12)와 골반(23·24)
    shoulderMid.addVectors(pose[11], pose[12]).multiplyScalar(0.5)
    hipMid.addVectors(pose[23], pose[24]).multiplyScalar(0.5)
    torso.position.addVectors(shoulderMid, hipMid).multiplyScalar(0.5)
    torso.scale.set(pose[11].distanceTo(pose[12]) * 0.95, Math.abs(shoulderMid.y - hipMid.y) + 0.06, TORSO_DEPTH)
    torso.rotation.z = Math.atan2(pose[11].y - pose[12].y, pose[11].x - pose[12].x)

    head.position.copy(pose[0])
    neck(shoulderMid, head.position)

    for (const side of ['l', 'r'] as const) {
      const [s, e, w] = side === 'l' ? [11, 13, 15] : [12, 14, 16]
      const points = side === 'l' ? f.lh : f.rh
      const hand = hands[side]
      for (const m of hand.meshes) m.visible = !!points
      let wrist = pose[w]
      if (points) {
        // 손은 x·y 그대로, z는 pose 손목 z에 손 z(손목 기준)를 더함.
        // 손 z는 x와 같은 비율로 키워야 손가락 굽힘이 납작해지지 않음
        for (let i = 0; i < 21; i++) {
          toWorld(handPoints[i], points, i, aspect, -f.pose[w * 3 + 2] * Z_SCALE)
          hand.joints[i].position.copy(handPoints[i])
        }
        HAND_BONES.forEach(([a, b], i) => hand.bones[i](handPoints[a], handPoints[b]))
        normal.subVectors(handPoints[5], handPoints[0])
        normal.cross(edge.subVectors(handPoints[17], handPoints[0])).normalize()
        if (!hand.right) normal.negate()
        setPalm(hand.palm, PALM_HALF)
        setPalm(hand.dorsum, -PALM_HALF)
        wrist = hand.joints[0].position
      }
      const a = arms[side]
      a.shoulder.position.copy(pose[s])
      a.elbow.position.copy(pose[e])
      a.wrist.position.copy(wrist)
      a.upper(pose[s], pose[e])
      a.fore(pose[e], wrist)
    }

    // 얼굴: x·y만 쓰고 머리 구의 앞면에 붙임 (구에 묻히지 않고, 점 순서에 덜 민감)
    const face = f.face
    for (const m of faceMeshes) m.visible = !!face
    if (!face) return
    const onHead = (target: THREE.Mesh, from: number, count = 1) => {
      let x = 0
      let y = 0
      for (let i = from; i < from + count; i++) {
        toWorld(facePoint, face, i)
        x += facePoint.x / count
        y += facePoint.y / count
      }
      const dx = x - head.position.x
      const dy = y - head.position.y
      target.position.set(x, y, head.position.z + Math.sqrt(Math.max(HEAD_R ** 2 - dx * dx - dy * dy, 0)) + 0.002)
    }
    brows.forEach((m, i) => onHead(m, i))
    onHead(eyes[0], 10, 6)
    onHead(eyes[1], 16, 6)
    lips.forEach((m, i) => onHead(m, 22 + i))
  }

  return {
    group,
    update,
    dispose() {
      torsoGeo.dispose()
      for (const g of palmGeos) g.dispose()
      for (const m of [body, arm, skin, knuckle, palmMat, backMat, mark]) m.dispose()
    },
  }
}
