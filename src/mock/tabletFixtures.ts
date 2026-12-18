// 정적 태블릿 화면 확인용 가짜 데이터 (contract 타입 그대로). 개발용.
import type { ConfirmRequestPayload, SignPlayPayload } from '../types/contract'
import type { Turn } from '../store/session'

const clip = (gloss: string, label: string) => ({
  gloss,
  kind: 'word' as const,
  label,
  clipUrl: `/media/clips/${gloss}.mp4`,
  durationMs: 1200,
})

// 공무원 답변(시나리오 3번). README에는 발화 문장이 없어 Skill 문서(disability-pension.md)의 서류로 정함
const ANSWER = '장애인연금은 신분증과 통장 사본을 가져와서 신청하세요.'
export const fixtureSign: SignPlayPayload = {
  playId: 'p-1',
  utteranceId: 'utt-1',
  turnId: 't-4',
  text: ANSWER,
  easyText: ANSWER,
  clips: ['장애인연금', '신분증', '통장', '사본', '가져오다', '신청'].map((g) => clip(g, g)),
  totalMs: 7200,
}

const candidate = (candId: string, gloss: string, score: number) => ({
  candId,
  gloss,
  label: gloss,
  clipUrl: `/media/clips/${gloss}.mp4`,
  thumbUrl: `/media/thumbs/${gloss}.jpg`,
  score,
})

const confirmRequest = (draftText: string, first: number, second: number): ConfirmRequestPayload => ({
  confirmId: 'c-1',
  captionId: 'cap-1',
  draftText,
  items: [
    {
      itemId: 'w0',
      i: 0,
      reason: 'high_risk',
      highRiskType: 'benefit',
      candidates: [candidate('k0', '장애인연금', first), candidate('k1', '장애수당', second)],
    },
  ],
  timeoutMs: 15000,
  expiresAt: 0,
})

// 시나리오 1번: 첫 후보(장애인연금)가 맞음
export const fixtureConfirm = confirmRequest('장애인연금 상담하러 왔어요.', 0.61, 0.3)
// 시나리오 2번: 첫 후보가 틀려서 다른 후보(장애수당)를 고름
export const fixtureConfirmOther = confirmRequest('장애인연금도 받고 싶어요.', 0.52, 0.41)

export const fixtureTurns: Turn[] = [
  { id: 't-1', speaker: 'deaf', text: '장애인연금 상담하러 왔어요.' },
  { id: 't-2', speaker: 'deaf', text: '장애수당도 받고 싶어요.' },
  { id: 't-3', speaker: 'deaf', text: '어떻게 신청해요?' },
  { id: 't-4', speaker: 'officer', text: ANSWER },
]
