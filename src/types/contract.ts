// frontend-contract.md 기준 타입. 계약서와 다른 이름을 새로 만들지 말 것.

// ───────── 2. 봉투 ─────────
export interface Envelope<T = unknown> {
  type: string;
  v: 1;
  seq: number;
  ts: number; // epoch ms
  sessionId?: string; // session.started 전에는 없음
  payload: T; // 없으면 {}
}

// ───────── 3. 공통 값 ─────────
export type Role = "officer" | "tablet" | "admin";
export type CaptionStatus = "verifying" | "delivered" | "withheld" | "fallback";
export type HighRiskType = "benefit" | "amount" | "date" | "account";
export type ConfirmReason = "high_risk" | "low_confidence";
export type ConfirmOutcome = "confirmed" | "none_matched" | "timeout";
export type RetryReason = "RECOGNITION_LOW" | "NONE_MATCHED";
export type RecogState = "idle" | "signing" | "processing";
export type ClipKind = "word" | "fingerspell" | "number";
export type DocSource = "welfare_api" | "skill_doc";
export type SessionEndReason = "done" | "handoff" | "abort";
export type Speaker = "deaf" | "officer";

// ───────── 4. 공통 객체 ─────────
export interface WordGuess {
  i: number;
  top3: { gloss: string; score: number }[];
  startMs: number;
  endMs: number;
}
export interface Candidate {
  candId: string;
  gloss: string;
  label: string; // 태블릿에 보여 줄 쉬운 한국어
  clipUrl: string;
  thumbUrl: string;
  score: number;
}
export interface Clip {
  gloss: string;
  kind: ClipKind;
  label: string; // 수어 영상 아래 보여 줄 단어
  clipUrl: string;
  durationMs: number;
}
export interface DocCard {
  name: string;
  note?: string;
  source: DocSource;
  sourceRef: string;
}
export interface ErrorBody {
  code: string;
  message: string;
  retryable: boolean;
  refSeq?: number;
}
export interface SkillInfo {
  skillId: string;
  name: string;
  version: string;
  // "doc-guide"(서류 카드) | "journal"(상담일지) | "summary-card"(오늘의 요약) | "confirm"(되묻기)
  // 없으면 기본값 ["confirm", "doc-guide", "journal"]. 개선 제안은 항상 표시
  // "confirm"은 features에 없어도 항상 켜져 있음(끌 수 없음)
  features?: string[];
}
export interface ConfirmItem {
  itemId: string; // "w0", "w1" ...
  i: number;
  reason: ConfirmReason;
  highRiskType?: HighRiskType;
  candidates: Candidate[]; // 2~3개, 점수 높은 순
}

// ───────── 5.1 연결·세션 (공통) ─────────
export interface PeerStatus {
  officer: boolean;
  tablet: boolean;
}
export interface HelloPayload {
  role: Role;
  counter: { counterId: string; name: string };
  skill: SkillInfo;
  activeSessionId?: string;
  peer: PeerStatus;
  config: {
    kpFpsActive: number;
    kpFpsIdle: number;
    confirmTimeoutMs: number;
    pingIntervalMs: number;
    serverTs: number;
  };
}
export type PeerStatusPayload = PeerStatus;
export interface SessionStartPayload {
  deviceType: "monitor_web" | "glass"; // 우리는 monitor_web만 보냄
}
export interface SessionStartedPayload {
  sessionId: string;
  counterId: string;
  skill: SkillInfo;
  startedAt: number; // epoch ms
}
export interface SessionEndPayload {
  reason: SessionEndReason;
}
export interface SessionEndedPayload {
  sessionId: string;
  reason: SessionEndReason;
  endedAt: number; // epoch ms
  turns: number;
}
export type PingPayload = Record<string, never>;
export interface PongPayload {
  serverTs: number;
}
export type ErrorPayload = ErrorBody;
export interface ClientAckPayload {
  refType: "caption.show" | "confirm.request" | "sign.play";
  refSeq: number;
  shownAt: number; // Date.now() + offset
}

// ───────── 5.3 공무원 웹 → 서버 ─────────
// 표정 값 (서버 스키마의 선택 필드)
export interface KpExpr {
  browUp: number;
  browDown: number;
  eyeWide: number;
  headYaw: number;
  headPitch: number;
}
export interface KpFramePayload {
  frameId: number;
  captureTs: number;
  frameW: number;
  frameH: number;
  handsVisible: boolean;
  lh?: number[]; // 길이 63
  rh?: number[]; // 길이 63
  pose: number[]; // 길이 75
  face?: number[]; // 길이 120
  expr?: KpExpr;
}
export interface AudioStartPayload {
  clientUttId: string;
  sampleRate: 16000;
  format: "pcm_s16le";
}
export interface AudioEndPayload {
  clientUttId: string;
  durationMs: number;
}
export type TestGlossPayload = { glosses: string[] } | { words: WordGuess[] };
export interface TestSpeechPayload {
  text: string;
}

// ───────── 5.4 서버 → 공무원 웹 ─────────
export interface RecogStatePayload {
  state: RecogState;
  handsInFrame: boolean;
}
export interface RecogPartialPayload {
  captionId: string;
  glosses: string[];
}
export interface CaptionShowPayload {
  captionId: string;
  turnId: string;
  direction: "deaf_to_officer";
  status: CaptionStatus;
  text?: string; // verifying, withheld에는 없음
  glosses: string[];
  speak: boolean;
  confirmId?: string;
  confirmed?: { gloss: string; highRiskType: HighRiskType }[];
  mood?: "question" | "negation" | "negQuestion"; // 표정으로 본 문장 유형
  moodConf?: "high" | "low";
}
export interface ConfirmStatusPayload {
  confirmId: string;
  captionId: string;
  state: "waiting" | "closed";
  itemCount: number;
  remainingMs?: number;
  outcome?: ConfirmOutcome;
}
export interface RetryRequestPayload {
  captionId: string;
  reason: RetryReason;
  message: string;
}
export interface SpeechTextPayload {
  clientUttId: string;
  utteranceId: string;
  turnId: string;
  text: string;
}
export interface DocCardsPayload {
  turnId: string;
  intent: { code: string; label: string };
  service?: { serviceId: string; name: string };
  cards: DocCard[];
  cached: boolean;
}
export interface JournalReadyPayload {
  journalId: string;
  sessionId: string;
}

// ───────── 5.5 서버 → 태블릿 ─────────
export interface SignPlayPayload {
  playId: string;
  utteranceId: string;
  turnId: string;
  text: string;
  easyText: string;
  clips: Clip[];
  totalMs: number;
}
export interface ConfirmRequestPayload {
  confirmId: string;
  captionId: string;
  draftText: string;
  items: ConfirmItem[];
  timeoutMs: number;
  expiresAt: number; // epoch ms. 프론트는 쓰지 않음
}
export interface ConfirmClosedPayload {
  confirmId: string;
  outcome: ConfirmOutcome;
}
export interface SummaryCardShowPayload {
  text: string;
  clips: Clip[];
  topics?: string[]; // 신청한 것
  docs?: string[]; // 필요한 서류
  next?: string[]; // 다음에 할 일
}

// ───────── 5.6 태블릿 → 서버 ─────────
export interface ConfirmPickPayload {
  confirmId: string;
  picks: { itemId: string; candId: string }[];
  noneMatched: boolean;
}

// ───────── 이벤트 type → payload 맵 ─────────
export interface ServerToClientEvents {
  hello: HelloPayload;
  "peer.status": PeerStatusPayload;
  "session.started": SessionStartedPayload;
  "session.ended": SessionEndedPayload;
  pong: PongPayload;
  error: ErrorPayload;
  // 공무원 웹
  "recog.state": RecogStatePayload;
  "recog.partial": RecogPartialPayload;
  "confirm.status": ConfirmStatusPayload;
  "speech.text": SpeechTextPayload;
  "doc.cards": DocCardsPayload;
  "journal.ready": JournalReadyPayload;
  // 공무원 웹 + 태블릿
  "caption.show": CaptionShowPayload;
  "retry.request": RetryRequestPayload;
  // 태블릿
  "sign.play": SignPlayPayload;
  "confirm.request": ConfirmRequestPayload;
  "confirm.closed": ConfirmClosedPayload;
  "module.summary-card.show": SummaryCardShowPayload;
}

export interface ClientToServerEvents {
  ping: PingPayload;
  "client.ack": ClientAckPayload;
  // 공무원 웹
  "session.start": SessionStartPayload;
  "session.end": SessionEndPayload;
  "kp.frame": KpFramePayload;
  "audio.start": AudioStartPayload;
  "audio.end": AudioEndPayload;
  "test.gloss": TestGlossPayload;
  "test.speech": TestSpeechPayload;
  // 태블릿
  "confirm.pick": ConfirmPickPayload;
}

export type ServerEventType = keyof ServerToClientEvents;
export type ClientEventType = keyof ClientToServerEvents;

/** type으로 좁혀지는 서버→클라 메시지 유니온 (핸들러 switch용) */
export type ServerMessage = {
  [K in ServerEventType]: Omit<Envelope<ServerToClientEvents[K]>, "type"> & { type: K };
}[ServerEventType];

// ───────── 1. 연결 / 9. 오류 코드 ─────────
export const CLOSE_CODE = {
  UNAUTHORIZED: 4001,
  COUNTER_NOT_FOUND: 4004,
  IDLE_TIMEOUT: 4008,
  REPLACED: 4009,
} as const;

/** 다시 연결하지 않는 close 코드 */
export const NO_RECONNECT_CLOSE_CODES: readonly number[] = [
  CLOSE_CODE.UNAUTHORIZED,
  CLOSE_CODE.COUNTER_NOT_FOUND,
  CLOSE_CODE.REPLACED,
];

export type ErrorCode =
  | "PEER_OFFLINE"
  | "AGENT_UNAVAILABLE"
  | "SESSION_NOT_ACTIVE"
  | "AUDIO_ALREADY_OPEN"
  | "STT_EMPTY"
  | "BAD_PICK"
  | "CONFIRM_EXPIRED"
  | "JOURNAL_NOT_READY"
  | "BAD_MESSAGE"
  | "FORBIDDEN"
  | "UNAUTHORIZED"
  | "COUNTER_NOT_FOUND"
  | "REPLACED"
  | "IDLE_TIMEOUT"
  | "BAD_REQUEST"
  | "BAD_EVENT_TYPE"
  | "SESSION_NOT_FOUND"
  | "EVAL_RUNNING"
  | "EVAL_GATE_FAILED"
  | "PATCH_NOT_READY"
  | "PATCH_CONFLICT"
  | "PATCH_SCOPE_DENIED"
  | "MODEL_VOCAB_MISMATCH"
  | "TOOL_NOT_ALLOWED"
  | "UPSTREAM_TIMEOUT"
  | "RATE_LIMITED"
  | "INTERNAL";

// ───────── 8. REST ─────────
export interface Journal {
  journalId: string;
  sessionId: string;
  counterId: string;
  skillId: string;
  startedAt: string; // ISO 8601
  endedAt: string; // ISO 8601
  summary: string;
  intent?: { code: string; label: string };
  docs: DocCard[];
  turns: {
    turnId: string;
    speaker: Speaker;
    text: string;
    status?: CaptionStatus;
    at: string; // ISO 8601
  }[];
  confirmations: { confirmId: string; outcome: ConfirmOutcome; glosses: string[] }[];
  needsReview: boolean;
  aiGenerated: true; // "AI가 작성한 초안" 표시
}

export interface FeedbackRequest {
  sessionId?: string;
  source: "monitor_web";
  text: string;
  refs?: { captionId?: string; confirmId?: string };
}
// GET /api/feedback/context: 제안에 같이 갈 정보 (개인정보는 서버가 가려서 줌)
export interface FeedbackContext {
  sentence?: string;
  confirmation?: {
    confirmId: string;
    candidates: { gloss: string; score: number }[][]; // 단어마다 후보 목록
    outcome?: ConfirmOutcome;
    picked: string[];
  };
}
// POST /api/admin/skills/{skillId}/rollback
export interface RollbackResponse {
  skillId: string;
  version: string;
  previousVersion?: string;
  deployState: "deployed";
}
export interface FeedbackResponse {
  feedbackId: string;
  status: "analyzing";
}

// 관리 웹
export interface AdminLoginRequest {
  username: string;
  password: string;
}
export interface AdminLoginResponse {
  accessToken: string;
  expiresIn: number; // 초
}

export type PatchStatus =
  | "analyzing"
  | "eval_running"
  | "ready"
  | "eval_failed"
  | "needs_input"
  | "applied"
  | "rejected";

export type EvalStatus = "running" | "passed" | "failed";
export type DeployState = "deployed" | "blocked" | "draft";

export interface Patch {
  patchId: string;
  skillId: string;
  baseVersion: string;
  fromFeedback: string;
  status: PatchStatus;
  changes: { op: string; [k: string]: unknown }[]; // 예: vocab.confusable.add, intent.add, risk.add
  evalCases: unknown[];
  evalRun?: {
    runId: string;
    status: EvalStatus;
    accuracy?: number;
    highRiskRecall?: number;
    fallbackCases?: number; // LLM 없이 대체 문장으로 채점한 문항 수
    mock?: boolean; // true면 실시간 mock으로 낸 점수 (실제 성능 아님)
  };
  newVersion?: string; // 승인해서 만든 버전
  needs: { type: string; gloss?: string; reason: string }[]; // 사람이 해야 할 일
  review: ("admin" | "interpreter")[];
  feedbackText?: string; // 공무원이 쓴 제안 원문 (올 예정인 선택 필드)
  createdAt?: string; // 받은 시각, ISO 8601 (올 예정인 선택 필드)
}

export interface PatchList {
  items: Patch[];
  page: number;
  size: number;
  total: number;
}

export interface PatchApproveRequest {
  comment: string;
  interpreterChecked: boolean;
}
export interface PatchApproveResponse {
  patchId: string;
  status: "applied";
  skillId: string;
  newVersion: string;
  reloaded: boolean;
}
export interface PatchRejectRequest {
  reason: string;
}

export interface AdminSkillItem {
  skillId: string;
  name: string;
  version: string;
  deployState: DeployState;
  counters: string[];
  lastEval?: {
    runId: string;
    passed: boolean;
    accuracy: number;
    highRiskRecall: number;
    finishedAt: string; // ISO 8601
  };
}
export interface AdminSkillList {
  items: AdminSkillItem[];
  page: number;
  size: number;
  total: number;
}

// ───────── 10. 디바이스 모듈 (packages/device-web) ─────────
export interface KpFrame {
  frameId: number;
  captureTs: number;
  frameW: number;
  frameH: number;
  handsVisible: boolean;
  lh?: number[];
  rh?: number[];
  pose: number[];
  face?: number[];
  expr?: KpExpr;
}
export interface KeypointSource {
  start(onFrame: (f: KpFrame) => void): Promise<void>;
  stop(): void;
}
export interface MicCapture {
  start(onChunk: (pcm: ArrayBuffer) => void): Promise<void>;
  stop(): Promise<{ durationMs: number }>;
}
