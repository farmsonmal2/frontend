// 정적 공무원 화면 확인용 가짜 데이터 (contract 타입 그대로). 개발용.
import type { DocCardsPayload, Journal, SkillInfo } from '../types/contract'
import type { ConfirmWait, LogEntry } from '../store/session'

export const fixtureSkill: SkillInfo = {
  skillId: 'welfare-center',
  name: '주민센터 복지 상담',
  version: '1.0.0',
}

const t = (h: number, m: number) => new Date(2026, 11, 18, h, m).getTime()

export const fixtureLog: LogEntry[] = [
  {
    kind: 'deaf',
    id: 'cap-1',
    turnId: 't-1',
    at: t(14, 1),
    status: 'delivered',
    text: '장애인연금을 신청하려고 왔어요.',
    glosses: ['장애인연금', '신청', '오다'],
    confirmed: [{ gloss: '장애인연금', highRiskType: 'benefit' }],
  },
  {
    kind: 'officer',
    id: 't-2',
    at: t(14, 1),
    text: '신분증과 통장 사본을 가지고 오셨나요?',
  },
  {
    kind: 'deaf',
    id: 'cap-2',
    turnId: 't-3',
    at: t(14, 2),
    status: 'delivered',
    text: '네, 가져왔어요.',
    glosses: ['네', '가져오다'],
  },
]

export const fixtureVerifying: LogEntry = {
  kind: 'deaf',
  id: 'cap-1',
  turnId: 't-1',
  at: t(14, 1),
  status: 'verifying',
  glosses: ['장애인연금', '신청', '오다'],
}

export const fixtureFallback: LogEntry = {
  kind: 'deaf',
  id: 'cap-1',
  turnId: 't-1',
  at: t(14, 1),
  status: 'fallback',
  text: '장애인연금 신청 오다',
  glosses: ['장애인연금', '신청', '오다'],
  confirmed: [{ gloss: '장애인연금', highRiskType: 'benefit' }],
}

export const fixtureWithheld: LogEntry = {
  kind: 'deaf',
  id: 'cap-1',
  turnId: 't-1',
  at: t(14, 1),
  status: 'withheld',
  glosses: ['장애인연금', '신청', '오다'],
}

export const fixtureConfirmWait = (): ConfirmWait => ({
  confirmId: 'c-1',
  captionId: 'cap-1',
  itemCount: 1,
  remainingMs: 15000,
  receivedAt: Date.now(),
})

export const fixtureDocCards: DocCardsPayload = {
  turnId: 't-1',
  intent: { code: 'disability_pension', label: '장애인연금 신청' },
  service: { serviceId: 'svc-dp', name: '장애인연금' },
  cards: [
    { name: '신분증', source: 'skill_doc', sourceRef: 'welfare-center/docs/disability-pension#id' },
    {
      name: '통장 사본',
      note: '본인 명의',
      source: 'skill_doc',
      sourceRef: 'welfare-center/docs/disability-pension#bankbook',
    },
  ],
  cached: false,
}

export const fixtureJournal: Journal = {
  journalId: 'j-1',
  sessionId: 'S-demo',
  counterId: 'CC-003',
  skillId: 'welfare-center',
  startedAt: '2026-12-18T14:00:00+09:00',
  endedAt: '2026-12-18T14:08:42+09:00',
  summary:
    '농인 민원인이 장애인연금 신청을 문의했고, 신분증과 통장 사본(본인 명의)을 안내했다. 민원인은 서류를 가져왔다고 답했다.',
  intent: { code: 'disability_pension', label: '장애인연금 신청' },
  docs: fixtureDocCards.cards,
  turns: [
    { turnId: 't-1', speaker: 'deaf', text: '장애인연금을 신청하려고 왔어요.', status: 'delivered', at: '2026-12-18T14:01:10+09:00' },
    { turnId: 't-2', speaker: 'officer', text: '신분증과 통장 사본을 가지고 오셨나요?', at: '2026-12-18T14:01:40+09:00' },
    { turnId: 't-3', speaker: 'deaf', text: '네, 가져왔어요.', status: 'delivered', at: '2026-12-18T14:02:05+09:00' },
  ],
  confirmations: [{ confirmId: 'c-1', outcome: 'confirmed', glosses: ['장애인연금'] }],
  needsReview: false,
  aiGenerated: true,
}
