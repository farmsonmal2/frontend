// 정적 공무원 화면 확인용 가짜 데이터 (contract 타입 그대로). 개발용.
import type { DocCardsPayload, Journal, SkillInfo } from '../types/contract'
import type { ConfirmWait, LogEntry } from '../store/session'

export const fixtureSkill: SkillInfo = {
  skillId: 'welfare-center',
  name: '주민센터 복지 상담',
  version: '1.1.0',
}

export const hospitalSkill: SkillInfo = {
  skillId: 'hospital',
  name: '병원 원무 창구',
  version: '0.4.0',
}

const t = (h: number, m: number) => new Date(2026, 11, 18, h, m).getTime()

export const fixtureLog: LogEntry[] = [
  {
    kind: 'deaf',
    id: 'cap-1',
    turnId: 't-1',
    at: t(14, 1),
    status: 'delivered',
    text: '장애인연금 상담하러 왔어요.',
    glosses: ['장애인연금', '상담', '오다'],
    confirmed: [{ gloss: '장애인연금', highRiskType: 'benefit' }],
  },
  {
    kind: 'deaf',
    id: 'cap-2',
    turnId: 't-2',
    at: t(14, 2),
    status: 'delivered',
    text: '장애수당도 받고 싶어요.',
    glosses: ['장애수당', '받다', '원하다'],
    confirmed: [{ gloss: '장애수당', highRiskType: 'benefit' }],
  },
  {
    kind: 'officer',
    id: 't-4',
    at: t(14, 3),
    text: '장애인연금은 신분증과 통장 사본을 가져와서 신청하세요.',
  },
]

export const fixtureVerifying: LogEntry = {
  kind: 'deaf',
  id: 'cap-1',
  turnId: 't-1',
  at: t(14, 1),
  status: 'verifying',
  glosses: ['장애인연금', '상담', '오다'],
}

export const fixtureFallback: LogEntry = {
  kind: 'deaf',
  id: 'cap-1',
  turnId: 't-1',
  at: t(14, 1),
  status: 'fallback',
  text: '장애인연금 상담 오다',
  glosses: ['장애인연금', '상담', '오다'],
  confirmed: [{ gloss: '장애인연금', highRiskType: 'benefit' }],
}

export const fixtureWithheld: LogEntry = {
  kind: 'deaf',
  id: 'cap-1',
  turnId: 't-1',
  at: t(14, 1),
  status: 'withheld',
  glosses: ['장애인연금', '상담', '오다'],
}

export const fixtureConfirmWait = (): ConfirmWait => ({
  confirmId: 'c-1',
  captionId: 'cap-1',
  itemCount: 1,
  remainingMs: 15000,
  receivedAt: Date.now(),
})

// 서류 이름·note는 Skill 문서의 "구비서류" 그대로
const pensionDoc = (name: string, note?: string) => ({
  name,
  ...(note ? { note } : {}),
  source: 'skill_doc' as const,
  sourceRef: 'welfare-center/docs/disability-pension#구비서류',
})
export const fixtureDocCards: DocCardsPayload = {
  turnId: 't-3',
  intent: { code: 'apply_disability_pension', label: '장애인연금 신청' },
  service: { serviceId: 'WLF00003249', name: '장애인연금' },
  cards: [
    pensionDoc('신분증'),
    pensionDoc('통장 사본', '본인 명의, 계좌 확인이 안 될 때만'),
    pensionDoc('사회보장급여 신청서', '작성 서류'),
    pensionDoc('소득·재산 신고서', '작성 서류'),
    pensionDoc('금융정보 등 제공 동의서', '작성 서류, 본인과 배우자'),
  ],
  cached: false,
}

export const hospitalRegisterCards: DocCardsPayload = {
  turnId: 't-1',
  intent: { code: 'register_visit', label: '진료 접수' },
  cards: [{ name: '신분증', source: 'skill_doc', sourceRef: 'hospital/docs/registration.md#구비서류' }],
  cached: false,
}

export const hospitalDepartmentCards: DocCardsPayload = {
  turnId: 't-2',
  intent: { code: 'guide_department', label: '진료과 안내' },
  cards: [{ name: '이비인후과', note: '본관 2층', source: 'skill_doc', sourceRef: 'hospital/docs/departments.md#코감기' }],
  cached: false,
}

const at = (time: string) => `2026-12-18T${time}+09:00`
const said = (turnId: string, text: string, time: string) => ({
  turnId,
  speaker: 'deaf' as const,
  text,
  status: 'delivered' as const,
  at: at(time),
})

export const fixtureJournal: Journal = {
  journalId: 'j-1',
  sessionId: 'S-demo',
  counterId: 'CC-003',
  skillId: 'welfare-center',
  startedAt: at('14:00:00'),
  endedAt: at('14:08:42'),
  summary:
    '농인 민원인이 장애인연금 상담과 장애수당 신청을 문의했고, 장애인연금 신청에 필요한 신분증과 통장 사본(본인 명의)을 안내했다.',
  intent: { code: 'apply_disability_pension', label: '장애인연금 신청' },
  docs: fixtureDocCards.cards,
  turns: [
    said('t-1', '장애인연금 상담하러 왔어요.', '14:01:10'),
    said('t-2', '장애수당도 받고 싶어요.', '14:02:05'),
    said('t-3', '어떻게 신청해요?', '14:03:00'),
    { turnId: 't-4', speaker: 'officer', text: '장애인연금은 신분증과 통장 사본을 가져와서 신청하세요.', at: at('14:03:30') },
    said('t-5', '장애인연금은 얼마 받아요?', '14:04:40'),
    said('t-6', '맞아요.', '14:05:30'),
    said('t-7', '몰라요.', '14:06:10'),
    said('t-8', '감사합니다.', '14:08:30'),
  ],
  confirmations: [
    { confirmId: 'c-1', outcome: 'confirmed', glosses: ['장애인연금'] },
    { confirmId: 'c-2', outcome: 'confirmed', glosses: ['장애수당'] },
  ],
  needsReview: false,
  aiGenerated: true,
}

export const hospitalJournal: Journal = {
  journalId: 'j-2',
  sessionId: 'S-demo-hp',
  counterId: 'HP-001',
  skillId: 'hospital',
  startedAt: at('15:00:00'),
  endedAt: at('15:03:20'),
  summary: '농인 환자가 코감기가 심해 접수하러 왔고, 신분증을 내고 이비인후과(본관 2층)로 가도록 안내했다.',
  intent: { code: 'register_visit', label: '진료 접수' },
  docs: hospitalRegisterCards.cards,
  turns: [
    said('t-1', '신청하고 싶어요.', '15:00:40'),
    said('t-2', '코감기가 심해서 왔어요.', '15:01:30'),
    said('t-3', '감사합니다.', '15:03:10'),
  ],
  confirmations: [],
  needsReview: false,
  aiGenerated: true,
}
