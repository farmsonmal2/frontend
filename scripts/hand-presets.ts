// 손 모양 프리셋 5개와, 녹화의 손가락 굽힘에 가장 가까운 것을 고르는 함수
import { finger, FINGERS, HAND_SCALE, mix, THUMB_FIST, THUMB_OPEN, thumb, type V } from './hand-shape.ts'

interface Preset {
  curl: [number, number, number, number] // 검지~새끼, 0 폄 ~ 1 접음
  thumb: number // 0 폄 ~ 1 접음
  feature: number[] // 고를 때 비교하는 값: 엄지, 검지~새끼 (0 폄 ~ 1 접음)
}

export const PRESETS = {
  주먹: { curl: [1, 1, 1, 1], thumb: 1, feature: [1, 1, 1, 1, 1] },
  편손: { curl: [0, 0, 0, 0], thumb: 0, feature: [0, 0, 0, 0, 0] },
  검지: { curl: [0, 1, 1, 1], thumb: 1, feature: [1, 0, 1, 1, 1] },
  엄지: { curl: [1, 1, 1, 1], thumb: 0, feature: [0, 1, 1, 1, 1] },
  C자: { curl: [0.55, 0.55, 0.55, 0.55], thumb: 0.4, feature: [0.4, 0.6, 0.6, 0.6, 0.6] },
} satisfies Record<string, Preset>

export type PresetName = keyof typeof PRESETS

// 손 안의 좌표 21점 (MediaPipe 순서, px)
export function presetPoints(name: PresetName): V[] {
  const p = PRESETS[name]
  return [
    [0, 0, 0],
    ...thumb(p.thumb ? THUMB_FIST : THUMB_OPEN, p.thumb),
    ...FINGERS.flatMap((f, i) => finger(f, p.curl[i])),
  ].map(([s, a, n]): V => mix([0, 0, 0], [s, a, n], HAND_SCALE))
}

const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i])
const angle = (a: number[], b: number[]) =>
  Math.acos(Math.min(Math.max(a.reduce((sum, v, i) => sum + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b) || 1), -1), 1))

// points: 녹화 손 21점 (px). 손가락 굽힘 정도가 가장 가까운 프리셋
export function nearestPreset(points: number[][]): PresetName {
  const d = (a: number, b: number) => sub(points[b], points[a])
  const fingers = [5, 9, 13, 17].map((m) => {
    const bent = angle(d(0, m), d(m, m + 1)) + angle(d(m, m + 1), d(m + 1, m + 2)) + angle(d(m + 1, m + 2), d(m + 2, m + 3))
    return Math.min(bent / ((250 * Math.PI) / 180), 1) // 250도 = 꽉 접음
  })
  // 엄지는 끝이 검지 뿌리에서 떨어진 거리로 봄 (손바닥 길이의 1배면 편 것, 0.4배면 접은 것)
  const out = Math.hypot(...d(5, 4)) / (Math.hypot(...d(0, 9)) || 1)
  const value = [Math.min(Math.max((1 - out) / 0.6, 0), 1), ...fingers]
  const gap = (name: PresetName) => Math.hypot(...sub(PRESETS[name].feature, value))
  return (Object.keys(PRESETS) as PresetName[]).reduce((best, name) => (gap(name) < gap(best) ? name : best))
}
