// 손 모양 프리셋. make-sign-kp.ts가 씀. 1지~5지는 검지·중지·약지·새끼·엄지
import { finger, FINGERS, HAND_SCALE, mix, reach, thumb, THUMB_FIST, THUMB_OPEN, type V } from './hand-shape.ts'

export interface Shape {
  curl: [number, number, number, number] // 검지~새끼, 0 폄 ~ 1 접음
  thumb: V[] // 엄지 마디의 목표 방향
  bend: number // 엄지가 thumb 모양까지 간 정도
}

const open = (curl: Shape['curl']): Shape => ({ curl, thumb: THUMB_OPEN, bend: 0 })
const fold = (curl: Shape['curl'], bend = 1): Shape => ({ curl, thumb: THUMB_FIST, bend })
// 엄지 끝이 손가락 i(0 검지)의 끝에 닿는 모양
const touch = (curl: Shape['curl'], i: number): Shape => ({ curl, thumb: reach(finger(FINGERS[i], curl[i])[3]), bend: 1 })

export const PRESETS = {
  편손: open([0, 0, 0, 0]),
  주먹: fold([1, 1, 1, 1]),
  힘뺌: fold([0.2, 0.22, 0.25, 0.28], 0.15),
  검지: fold([0, 1, 1, 1]),
  엄지: open([1, 1, 1, 1]),
  엄지굽힘: fold([1, 1, 1, 1], 0.65),
  C자: fold([0.55, 0.55, 0.55, 0.55], 0.4),
  장애: touch([0.45, 0.6, 1, 1], 1), // 3·4지를 접고 1지를 반쯤 구부림, 2·5지 끝 맞댐
  새끼엄지: open([1, 1, 1, 0]), // 4·5지 폄
  기역: open([0, 1, 1, 1]), // 1·5지 폄
  집기: touch([0.6, 1, 1, 1], 0), // 1·5지 끝 맞댐
  갈고리: fold([0.45, 0.45, 1, 1]), // 1·2지를 펴서 구부림
  디귿: fold([0.35, 1, 1, 1], 0.2), // 1·5지를 'ㄷ'자 모양으로
  모음: touch([0.5, 0.5, 0.55, 0.62], 1), // 편 손가락 끝을 모아 붙임
  // 5·1·2·3·4지 순으로 접기 (5개를 다 접으면 주먹)
  접기1: fold([0, 0, 0, 0]),
  접기2: fold([1, 0, 0, 0]),
  접기3: fold([1, 1, 0, 0]),
  접기4: fold([1, 1, 1, 0]),
} satisfies Record<string, Shape>

export type PresetName = keyof typeof PRESETS

export function mixShape(a: Shape, b: Shape, t: number): Shape {
  return {
    curl: a.curl.map((c, i) => c + (b.curl[i] - c) * t) as Shape['curl'],
    thumb: a.thumb.map((v, k) => mix(v, b.thumb[k], t)),
    bend: a.bend + (b.bend - a.bend) * t,
  }
}

// 손 안의 좌표 21점 (MediaPipe 순서, px) [엄지 쪽, 손가락, 손바닥]
export function shapePoints(shape: Shape): V[] {
  return [
    [0, 0, 0] as V,
    ...thumb(shape.thumb, shape.bend),
    ...FINGERS.flatMap((f, i) => finger(f, shape.curl[i])),
  ].map((p): V => mix([0, 0, 0], p, HAND_SCALE))
}
