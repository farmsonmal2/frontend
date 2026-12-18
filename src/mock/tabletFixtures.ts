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

// 공무원 발화. README에는 공무원 문장이 없어 따로 정함. 수어는 실제 녹화가 있는 단어만 씀
// 녹화 길이(ms). 아바타는 파일 길이대로 재생함
const RECORDED: Record<string, number> = {
  장애인연금: 2900,
  장애수당: 2300,
  상담: 2600,
  어떻게: 2700,
  얼마: 2500,
  원하다: 2600,
  모르다: 2400,
  감사: 2400,
}

export const officerSign = (no: number, text: string, glosses: string[]): SignPlayPayload => {
  const clips = glosses.map((g) => ({ ...clip(g, g), durationMs: RECORDED[g] }))
  return {
    playId: `p-${no}`,
    utteranceId: `utt-${no}`,
    turnId: `t-${no}`,
    text,
    easyText: text,
    clips,
    totalMs: clips.reduce((sum, c) => sum + c.durationMs, 0),
  }
}

export const OFFICER = {
  ask: { text: '어떤 상담 원하세요?', glosses: ['상담', '어떻게', '원하다'] },
  pension: { text: '장애인연금 상담 원하세요?', glosses: ['장애인연금', '상담', '원하다'] },
  which: { text: '장애수당 말고 장애인연금이요?', glosses: ['장애수당', '장애인연금'] },
  howMuch: { text: '장애인연금 얼마 받는지 알려 드릴게요.', glosses: ['장애인연금', '얼마'] },
  docs: { text: '필요한 서류는 화면으로 보여 드릴게요.', glosses: [] }, // 자막과 서류 카드만
  thanks: { text: '감사합니다.', glosses: ['감사'] },
}

export const fixtureSign = officerSign(4, OFFICER.pension.text, OFFICER.pension.glosses)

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
  { id: 't-1', speaker: 'officer', text: OFFICER.ask.text },
  { id: 't-2', speaker: 'deaf', text: '장애인연금 상담하러 왔어요.' },
  { id: 't-3', speaker: 'deaf', text: '장애수당도 받고 싶어요.' },
  { id: 't-4', speaker: 'officer', text: OFFICER.pension.text },
]
