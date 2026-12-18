// 관리 웹 mock (?mock=1). 로그인 없이 메모리의 패치로 동작. 화면 구성안(PDF 8쪽)의 예시를 따름.
import type { Patch } from '../types/contract'
import type { AdminApi, FeedbackInfo } from '../pages/admin/api'

const initial = (): Patch[] => [
  {
    patchId: 'PT-0031',
    skillId: 'welfare-center',
    baseVersion: '1.0.0',
    fromFeedback: 'FB-0112',
    status: 'ready',
    changes: [
      { op: 'vocab.confusable.add', glosses: ['장애수당', '장애인연금'] },
      { op: 'intent.add', code: 'housing_benefit', label: '주거급여 신청' },
    ],
    evalCases: [{ id: 'EC-1' }],
    evalRun: { runId: 'EV-0031', status: 'passed', accuracy: 0.88, highRiskRecall: 1 },
    needs: [{ type: 'clip_missing', gloss: '주거급여', reason: '수어 클립과 학습 녹화가 필요해요' }],
    review: ['admin', 'interpreter'],
  },
  {
    patchId: 'PT-0030',
    skillId: 'hospital-desk',
    baseVersion: '1.2.0',
    fromFeedback: 'FB-0109',
    status: 'eval_failed',
    changes: [{ op: 'risk.add', gloss: '약 이름' }],
    evalCases: [{ id: 'EC-2' }],
    evalRun: { runId: 'EV-0030', status: 'failed', accuracy: 0.82, highRiskRecall: 1 },
    needs: [],
    review: ['admin'],
  },
  {
    patchId: 'PT-0029',
    skillId: 'welfare-center',
    baseVersion: '1.0.0',
    fromFeedback: 'FB-0105',
    status: 'needs_input',
    changes: [],
    evalCases: [],
    needs: [{ type: 'permission', reason: '도구 권한은 이 화면에서 바꿀 수 없어요' }],
    review: ['admin'],
  },
]

const feedback: Record<string, FeedbackInfo> = {
  'PT-0031': {
    text: '장애수당이랑 장애인연금을 자꾸 헷갈려요. 이 창구는 주거급여 문의도 많아요.',
    context: '3번 창구 모니터 웹 · 관련 문장 "장애인연금을 신청하려고 왔어요."',
  },
  'PT-0030': { text: '약 이름은 항상 다시 물어봐 주세요' },
  'PT-0029': { text: '권한을 다 열어 주세요' },
}

const wait = () => new Promise((r) => setTimeout(r, 300))

export function createMockAdminApi(): AdminApi {
  const patches = initial()
  const find = (id: string) => {
    const p = patches.find((x) => x.patchId === id)
    if (!p) throw new Error('찾을 수 없는 제안이에요.')
    return p
  }
  return {
    async listPatches(status) {
      await wait()
      return patches.filter((p) => p.status === status).map((p) => ({ ...p }))
    },
    async getPatch(id) {
      await wait()
      return { ...find(id) }
    },
    async approve(id, body) {
      await wait()
      const p = find(id)
      if (p.status !== 'ready') throw new Error('승인할 수 있는 상태가 아니에요.')
      if (p.review.includes('interpreter') && !body.interpreterChecked) {
        throw new Error('수어통역사 확인이 필요해요.')
      }
      p.status = 'applied'
      return { patchId: id, status: 'applied', skillId: p.skillId, newVersion: '1.0.1', reloaded: true }
    },
    async reject(id) {
      await wait()
      find(id).status = 'rejected'
    },
    async skillNames() {
      return { 'welfare-center': '주민센터 복지 상담', 'hospital-desk': '병원 원무 창구' }
    },
    async feedbackInfo(p) {
      return feedback[p.patchId] ?? null
    },
  }
}
