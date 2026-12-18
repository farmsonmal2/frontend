// .kp.json 읽기, 프레임 보간, 파일 이어 붙이기
import * as THREE from 'three'
import type { KpFrame } from '../../../types/contract'
import { retarget } from './retarget'

export interface KpRecording {
  format: 'sonmal-kp'
  version: 1
  kind: 'word' | 'sentence'
  glosses: string[]
  fps: number
  meta?: { mock?: boolean; note?: string } // mock이면 "시연용" 표시
  frames: KpFrame[]
}

export const BRIDGE_SEC = 0.2 // 파일 사이 이음 시간

export async function loadRecording(url: string): Promise<KpRecording> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  const data = (await res.json()) as KpRecording
  if (data.format !== 'sonmal-kp' || data.version !== 1 || !data.frames?.length) {
    throw new Error(`${url}: sonmal-kp v1 파일이 아니에요`)
  }
  return { ...data, frames: retarget(data.frames) } // 몸은 고정, 팔·손만 녹화대로
}

function lerpArray(a: number[] | undefined, b: number[] | undefined, t: number): number[] | undefined {
  // 한쪽에만 있으면(손·얼굴이 안 잡힘) 가까운 쪽 프레임을 따름
  if (!a || !b) return t < 0.5 ? a : b
  return a.map((v, i) => v + (b[i] - v) * t)
}

// 손은 손목 위치 + 손 방향 + 손 안쪽 모양으로 나눔.
// 점마다 직선 보간하면 손이 뒤집힐 때 중간에서 납작해짐
function splitHand(hand: number[], aspect: number) {
  // 손 z는 x와 같은 단위라 x와 z에 화면 비율을 곱해 길이를 맞춤
  const points = Array.from({ length: 21 }, (_, i) =>
    new THREE.Vector3(hand[i * 3] * aspect, hand[i * 3 + 1], hand[i * 3 + 2] * aspect),
  )
  const wrist = points[0].clone()
  const x = points[5].clone().sub(wrist).normalize()
  const normal = x.clone().cross(points[17].clone().sub(wrist)).normalize()
  if (normal.lengthSq() < 0.5) return null // 세 점이 한 줄이면 방향을 정할 수 없음
  const basis = new THREE.Matrix4().makeBasis(x, normal.clone().cross(x), normal)
  const turn = new THREE.Quaternion().setFromRotationMatrix(basis)
  const inverse = turn.clone().invert()
  return { wrist, turn, shape: points.map((p) => p.sub(wrist).applyQuaternion(inverse)) }
}

function lerpHand(a: KpFrame, b: KpFrame, side: 'lh' | 'rh', t: number): number[] | undefined {
  const from = a[side]
  const to = b[side]
  if (!from || !to) return lerpArray(from, to, t)
  const aspect = a.frameW / a.frameH
  const p = splitHand(from, aspect)
  const q = splitHand(to, b.frameW / b.frameH)
  if (!p || !q) return lerpArray(from, to, t)
  const wrist = p.wrist.lerp(q.wrist, t)
  const turn = p.turn.slerp(q.turn, t)
  return p.shape.flatMap((v, i) => {
    const point = v.lerp(q.shape[i], t).applyQuaternion(turn).add(wrist)
    return [point.x / aspect, point.y, point.z / aspect]
  })
}

export function lerpFrame(a: KpFrame, b: KpFrame, t: number): KpFrame {
  return {
    ...a,
    lh: lerpHand(a, b, 'lh', t),
    rh: lerpHand(a, b, 'rh', t),
    pose: lerpArray(a.pose, b.pose, t)!,
    face: lerpArray(a.face, b.face, t),
  }
}

function frameAt(rec: KpRecording, sec: number): KpFrame {
  const pos = Math.min(Math.max(sec * rec.fps, 0), rec.frames.length - 1)
  const i = Math.floor(pos)
  return lerpFrame(rec.frames[i], rec.frames[Math.min(i + 1, rec.frames.length - 1)], pos - i)
}

export interface Sample {
  frame: KpFrame
  index: number // 지금 파일 번호 (이음 구간에서는 다음 파일)
}

// 전체 길이. loop면 마지막 → 첫 파일 이음까지 포함
export function duration(recs: KpRecording[], loop: boolean): number {
  const play = recs.reduce((sum, r) => sum + r.frames.length / r.fps, 0)
  return play + BRIDGE_SEC * (loop ? recs.length : recs.length - 1)
}

export function sample(recs: KpRecording[], sec: number): Sample {
  let t = sec
  for (let i = 0; i < recs.length; i++) {
    const len = recs[i].frames.length / recs[i].fps
    if (t < len) return { frame: frameAt(recs[i], t), index: i }
    t -= len
    if (t < BRIDGE_SEC) {
      const next = (i + 1) % recs.length
      const from = recs[i].frames[recs[i].frames.length - 1]
      return { frame: lerpFrame(from, recs[next].frames[0], t / BRIDGE_SEC), index: next }
    }
    t -= BRIDGE_SEC
  }
  const last = recs.length - 1
  return { frame: recs[last].frames[recs[last].frames.length - 1], index: last }
}
