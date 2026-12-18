// 고정된 손(buildHand)에 프리셋을 적용했을 때 손가락이 손바닥 쪽으로 굽는지 확인. 실행: node scripts/check-hand.ts
import * as THREE from 'three'
import { buildHand } from '../src/components/tablet/avatar/hand.ts'
import { PRESETS, shapePoints, type PresetName } from './hand-presets.ts'

const TURNS = [0, 90, 180, 270].flatMap((y) => [-60, 0, 60].map((x) => new THREE.Euler((x * Math.PI) / 180, (y * Math.PI) / 180, 0.4)))
const deg = (r: number) => Math.round((r * 180) / Math.PI)

// 마디가 이전 마디에서 손바닥 쪽으로 꺾인 각(도). 음수면 손등 쪽
function flexes(p: THREE.Vector3[], palm: THREE.Vector3, mcp: number) {
  const chain = [0, mcp, mcp + 1, mcp + 2, mcp + 3]
  const dirs = chain.slice(1).map((j, k) => p[j].clone().sub(p[chain[k]]).normalize())
  const hinge = dirs[0].clone().cross(palm).normalize()
  // 좌우 벌어짐은 빼고 경첩축 성분만
  return [1, 2, 3].map((k) => deg(Math.atan2(dirs[k - 1].clone().cross(dirs[k]).dot(hinge), dirs[k - 1].dot(dirs[k]))))
}

let failed = 0
let wrongPalm = 0
console.log('| 손 모양 | 손 | 검지 | 중지 | 약지 | 새끼 | (마디 꺾임 합, 도) | 최소 마디 각 |')
console.log('|---|---|---|---|---|---|---|---|')
for (const name of Object.keys(PRESETS) as PresetName[]) {
  for (const right of [true, false]) {
    const worst = [999, 999, 999, 999]
    let low = 999
    for (const turn of TURNS) {
      // 손 안의 좌표 [엄지 쪽, 손가락, 손바닥] → 화면 좌표(x 오른쪽, y 위, z 보는 사람 쪽).
      // 손바닥이 앞이고 손가락이 위인 오른손은 엄지가 화면 오른쪽(몸 안쪽), 왼손은 그 거울
      const points = shapePoints(PRESETS[name]).map(([s, a, n]) => new THREE.Vector3(right ? s : -s, a, n).applyEuler(turn))
      const hand = buildHand(points, right, 100)
      const truth = new THREE.Vector3(0, 0, 1).applyEuler(turn)
      if (hand.palm.dot(truth) <= 0) wrongPalm++
      ;[5, 9, 13, 17].forEach((mcp, i) => {
        const f = flexes(hand.points, truth, mcp)
        worst[i] = Math.min(worst[i], f[0] + f[1] + f[2])
        low = Math.min(low, ...f)
      })
    }
    if (low < -10) failed++
    console.log(`| ${name} | ${right ? '오른' : '왼'} | ${worst.join(' | ')} | | ${low} |`)
  }
}
if (wrongPalm) console.log(`실패: 손바닥 방향이 반대로 잡힌 경우 ${wrongPalm}건`)
console.log(failed ? `실패 ${failed}건: 손등 쪽으로 10도 넘게 꺾임` : '통과: 모든 손가락이 손바닥 쪽으로 굽음')
process.exit(failed || wrongPalm ? 1 : 0)
