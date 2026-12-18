// Skill 조립·대화로 만들기 정적 목업의 고정 데이터 (서버 API 없음, 기획안 PDF 9·10쪽)
// [개수]는 기획안의 빈칸을 그대로 둔 것

export type AskMode = 'basic' | 'strict' | 'minimal'

export const ENGINES = [
  { label: '수어 인식', options: ['단어 인식 모델 v3'] },
  { label: '문장 만들기', options: ['자체 서버 언어모델'] },
  { label: '음성 인식', options: ['whisper'] },
  { label: '수어 보여 주기', options: ['수어 영상 이어 붙이기'] },
  { label: '음성 읽어 주기', options: ['브라우저 음성'] },
]

// locked: 사용자가 바꿀 수 없는 기능
export const FEATURES = [
  { id: 'confirm', label: '되묻기', note: '항상 켜짐', locked: true },
  { id: 'docs', label: '서류 안내', note: '복지 조회 도구가 막혀 있어 끔', locked: true },
  { id: 'journal', label: '상담일지', locked: false },
  { id: 'summary', label: '오늘의 요약 (태블릿)', locked: false },
  { id: 'writing', label: '필담', locked: false },
  { id: 'interpreter', label: '통역사 호출 (준비 중)', locked: true },
]

export const ASK_MODES: { id: AskMode; label: string; note: string }[] = [
  { id: 'basic', label: '기본', note: '고위험 단어는 상담에서 처음 나올 때만 확인' },
  { id: 'strict', label: '엄격', note: '고위험 단어는 나올 때마다 확인. 병원·금융 창구 권장' },
  { id: 'minimal', label: '최소', note: '인식이 불확실할 때만 확인' },
]

export type DraftKey = 'docs' | 'journal' | 'risk'

export interface ChatAnswer {
  id: string
  button: string
  say: string // 눌렀을 때 대화에 남는 내 말
  reply: string
  fills?: DraftKey
}

export const FIRST_ASK = '은행 창구용 Skill 만들어 줘. 계좌 개설이랑 예금 해지 상담이 많아.'
export const FIRST_REPLY = `은행 창구 Skill 초안을 만들었어요. 상담 의도는 계좌 개설과 예금 해지 두 가지이고, 금액·계좌·받는 사람을 고위험 단어로 넣었어요.
금융 창구라서 되묻기는 엄격 모드로 잡았어요. 두 가지를 확인해 주세요.
1. 신분증 외에 안내할 서류가 담긴 문서가 있나요?
2. 상담일지 양식은 주민센터와 같게 쓸까요?`

// 묶음 순서대로 보여 주고, 한 묶음을 다 답하면 다음 묶음이 나옴
export const ANSWER_STEPS: ChatAnswer[][] = [
  [
    {
      id: 'docs',
      button: '문서 올리기',
      say: '서류 안내 문서를 올릴게.',
      reply: '올려 주신 문서를 참고 문서에 넣었어요. (화면 설계라 실제 파일은 올라가지 않아요.)',
      fills: 'docs',
    },
    {
      id: 'journal',
      button: '상담일지는 같게',
      say: '상담일지는 주민센터와 같게 해 줘.',
      reply: '상담일지 양식은 주민센터와 같게 맞췄어요.',
      fills: 'journal',
    },
  ],
  [
    {
      id: 'risk',
      button: '해지 금액은 꼭 다시 물어봐 줘',
      say: '예금 해지할 때 해지 금액은 꼭 다시 물어봐 줘.',
      reply:
        "고위험 규칙에 '해지 금액'을 넣었어요. 해지 금액이 나오면 상담에서 몇 번째든 농인에게 다시 확인해요. 이걸 확인하는 시험도 1개 만들었어요.",
      fills: 'risk',
    },
  ],
  [
    {
      id: 'no-confirm',
      button: '되묻기는 꺼 줘',
      say: '되묻기는 꺼 줘.',
      reply: '되묻기는 끌 수 없어요. 잘못 전달되지 않도록 모든 창구에서 항상 켜져 있어요.',
    },
    {
      id: 'tools',
      button: '조회 도구도 열어 줘',
      say: '조회 도구도 열어 줘.',
      reply: '도구 권한은 대화로 바꿀 수 없어요. 도구 권한 화면에서 관리자가 직접 정해요.',
    },
  ],
]
