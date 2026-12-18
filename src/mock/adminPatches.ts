// 관리 웹 mock (?mock=1). 로그인 없이 메모리의 패치로 동작. 화면 구성안(PDF 8쪽)의 예시를 따름.
import type { Patch } from '../types/contract'
import type { AdminApi } from '../pages/admin/api'

const initial = (): Patch[] => [
  {
    patchId: 'PT-0031',
    skillId: 'welfare-center',
    baseVersion: '1.0.0',
    fromFeedback: 'FB-0112',
    status: 'ready',
    changes: [
      { op: 'vocab.confusable.add', gloss: '장애수당', value: '장애인연금' },
      {
        op: 'intent.add',
        intent: {
          code: 'apply_housing_benefit',
          label: '주거급여 신청',
          triggerGlosses: ['주거급여'],
          welfareQuery: '주거급여',
        },
      },
    ],
    evalCases: [{ id: 'EC-1' }],
    evalRun: { runId: 'EV-0015', status: 'passed', accuracy: 0.9, highRiskRecall: 1.0 },
    needs: [
      {
        type: 'clip_and_recording',
        gloss: '주거급여',
        reason: 'vocab에 없는 수어 단어라 클립과 학습 녹화가 필요',
      },
    ],
    review: ['admin'],
    feedbackText: '이 창구는 주거급여 문의도 많아. 그리고 장애수당이랑 장애인연금 자꼬 헷갈려.',
    createdAt: '2026-12-18T14:12:00+09:00',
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
    feedbackText: '약 이름은 항상 다시 물어봐 주세요',
    createdAt: '2026-12-18T11:40:00+09:00',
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
    feedbackText: '권한을 다 열어 주세요',
    createdAt: '2026-12-17T16:05:00+09:00',
  },
]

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
      const items = patches.filter((p) => p.status === status).map((p) => ({ ...p }))
      return { items, page: 0, size: 20, total: items.length }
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
      p.newVersion = '1.0.1'
      return { patchId: id, status: 'applied', skillId: p.skillId, newVersion: '1.0.1', reloaded: true }
    },
    async reject(id) {
      await wait()
      find(id).status = 'rejected'
    },
    async rollback(skillId, version) {
      await wait()
      return { skillId, version, previousVersion: '1.0.1', deployState: 'deployed' }
    },
    async skillNames() {
      return { 'welfare-center': '주민센터 복지 상담', 'hospital-desk': '병원 원무 창구' }
    },
  }
}
