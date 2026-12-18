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

export const fixtureSign: SignPlayPayload = {
  playId: 'p-1',
  utteranceId: 'utt-1',
  turnId: 't-2',
  text: '신분증과 통장 사본을 가지고 오셨나요?',
  easyText: '신분증과 통장 사본을 가지고 오셨나요?',
  clips: [
    clip('신분증', '신분증'),
    clip('통장', '통장'),
    clip('사본', '사본'),
    clip('가져오다', '가져오다'),
  ],
  totalMs: 4800,
}

export const fixtureConfirm: ConfirmRequestPayload = {
  confirmId: 'c-1',
  captionId: 'cap-1',
  draftText: '장애인연금을 신청하려고 왔어요.',
  items: [
    {
      itemId: 'w0',
      i: 0,
      reason: 'high_risk',
      highRiskType: 'benefit',
      candidates: [
        {
          candId: 'k0',
          gloss: '장애인연금',
          label: '장애인연금',
          clipUrl: '/media/clips/장애인연금.mp4',
          thumbUrl: '/media/thumbs/장애인연금.jpg',
          score: 0.612,
        },
        {
          candId: 'k1',
          gloss: '장애수당',
          label: '장애수당',
          clipUrl: '/media/clips/장애수당.mp4',
          thumbUrl: '/media/thumbs/장애수당.jpg',
          score: 0.301,
        },
      ],
    },
  ],
  timeoutMs: 20000,
  expiresAt: 0,
}

export const fixtureTurns: Turn[] = [
  { id: 't-1', speaker: 'deaf', text: '장애인연금 신청하려고 왔어요.' },
  { id: 't-1b', speaker: 'officer', text: '네, 신청 도와드릴게요.' },
]
