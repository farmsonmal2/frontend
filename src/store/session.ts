import { create } from 'zustand'
import type {
  CaptionShowPayload,
  ConfirmClosedPayload,
  ConfirmItem,
  ConfirmPickPayload,
  ConfirmRequestPayload,
  ErrorBody,
  HelloPayload,
  PeerStatus,
  Role,
  SessionStartedPayload,
  SignPlayPayload,
  SkillInfo,
  Speaker,
  SummaryCardShowPayload,
} from '../types/contract'

// CLAUDE.md 태블릿 phase 표. offline은 소켓 상태에서 계산한다(selectTabletPhase).
export type TabletPhase =
  | 'waiting'
  | 'idle'
  | 'playing'
  | 'confirming'
  | 'confirmed'
  | 'offline'
  | 'ended'
type StoredPhase = Exclude<TabletPhase, 'offline'>

export type SocketState = 'connecting' | 'open' | 'closed'

export interface Turn {
  id: string
  speaker: Speaker
  text: string
}

export interface ActiveConfirm {
  confirmId: string
  captionId: string
  draftText: string
  items: ConfirmItem[]
  timeoutMs: number
  startedAt: number // 받은 순간(Date.now). expiresAt은 쓰지 않음
}

export interface SessionState {
  socket: SocketState
  role: Role | null
  counterId: string | null
  counterName: string | null
  skill: SkillInfo | null
  peer: PeerStatus
  sessionId: string | null

  phase: StoredPhase
  sign: SignPlayPayload | null // 지금(또는 마지막) 수어 영상
  playIndex: number // -1 시작 전, clips.length 재생 끝
  pendingSign: SignPlayPayload | null // 되묻기 중 온 sign.play (마지막 것만)

  confirm: ActiveConfirm | null
  previewCandId: string | null // 한 번 눌러 미리보기 중인 후보
  picks: Record<string, string> // itemId → candId
  pickedLabels: string[]

  turns: Turn[]
  summary: SummaryCardShowPayload | null
  error: ErrorBody | null
}

const initialState: SessionState = {
  socket: 'connecting',
  role: null,
  counterId: null,
  counterName: null,
  skill: null,
  peer: { officer: false, tablet: false },
  sessionId: null,
  phase: 'waiting',
  sign: null,
  playIndex: -1,
  pendingSign: null,
  confirm: null,
  previewCandId: null,
  picks: {},
  pickedLabels: [],
  turns: [],
  summary: null,
  error: null,
}

export const useSessionStore = create<SessionState>(() => initialState)

const { setState: set, getState: get } = useSessionStore

export const CONFIRMED_HOLD_MS = 2000
let confirmedTimer: ReturnType<typeof setTimeout> | undefined

function clearConfirmedTimer() {
  clearTimeout(confirmedTimer)
  confirmedTimer = undefined
}

function pushTurn(turns: Turn[], turn: Turn): Turn[] {
  const i = turns.findIndex((t) => t.id === turn.id)
  const next = i >= 0 ? turns.map((t, k) => (k === i ? turn : t)) : [...turns, turn]
  return next.slice(-50)
}

function startSign(p: SignPlayPayload): Partial<SessionState> {
  // clips가 비어 있으면 자막(easyText)만 보여 줌
  const hasClips = p.clips.length > 0
  return {
    sign: p,
    pendingSign: null,
    playIndex: hasClips ? 0 : -1,
    phase: hasClips ? 'playing' : 'idle',
  }
}

// 되묻기 창이 닫히거나 "전달했어요" 표시가 끝난 뒤: 들고 있던 sign.play가 있으면 재생, 없으면 idle
function settleConfirm() {
  clearConfirmedTimer()
  const { pendingSign } = get()
  set({
    confirm: null,
    previewCandId: null,
    picks: {},
    pickedLabels: [],
    ...(pendingSign ? startSign(pendingSign) : { phase: 'idle' as const }),
  })
}

export const sessionActions = {
  setCounter(counterId: string | null) {
    set({ counterId })
  },

  setSocket(socket: SocketState) {
    set({ socket })
  },

  applyHello(p: HelloPayload) {
    const prev = get()
    let phase: StoredPhase
    if (p.activeSessionId) {
      // 같은 세션으로 다시 붙은 경우 화면 상태를 유지 (confirm.request가 다시 오면 그때 갱신)
      phase = prev.sessionId === p.activeSessionId ? prev.phase : 'idle'
    } else {
      phase = prev.phase === 'ended' ? 'ended' : 'waiting'
    }
    set({
      role: p.role,
      counterId: p.counter.counterId,
      counterName: p.counter.name,
      skill: p.skill,
      peer: p.peer,
      sessionId: p.activeSessionId ?? null,
      phase,
      ...(p.activeSessionId ? {} : { confirm: null, sign: null, pendingSign: null }),
    })
  },

  setPeer(peer: PeerStatus) {
    set({ peer })
  },

  startSession(p: SessionStartedPayload) {
    clearConfirmedTimer()
    set({
      sessionId: p.sessionId,
      counterId: p.counterId,
      skill: p.skill,
      phase: 'idle',
      sign: null,
      playIndex: -1,
      pendingSign: null,
      confirm: null,
      previewCandId: null,
      picks: {},
      pickedLabels: [],
      turns: [],
      summary: null,
      error: null,
    })
  },

  endSession() {
    clearConfirmedTimer()
    set({ phase: 'ended', confirm: null, previewCandId: null, picks: {}, pendingSign: null })
  },

  // sign.play
  showSignPlay(p: SignPlayPayload) {
    const { phase, turns } = get()
    const nextTurns = pushTurn(turns, { id: p.turnId, speaker: 'officer', text: p.easyText })
    if (phase === 'confirming' || phase === 'confirmed') {
      // 되묻기 창이 열린 동안 온 것은 들고 있다가 닫힌 뒤 재생. 여러 개면 마지막 것만
      set({ pendingSign: p, turns: nextTurns })
    } else {
      set({ ...startSign(p), turns: nextTurns })
    }
  },

  // SignPlayer가 재생 위치를 알려 줄 때
  setPlayIndex(playIndex: number) {
    set({ playIndex })
  },

  finishPlay() {
    const { phase, sign } = get()
    if (phase !== 'playing') return
    set({ phase: 'idle', playIndex: sign ? sign.clips.length : -1 })
  },

  // "다시 보기": 서버에 묻지 않고 같은 clips를 처음부터
  replay() {
    const { sign, phase } = get()
    if (!sign || sign.clips.length === 0) return
    if (phase !== 'idle' && phase !== 'playing') return
    set({ phase: 'playing', playIndex: 0 })
  },

  // confirm.request
  requestConfirm(p: ConfirmRequestPayload) {
    const prev = get().confirm
    if (prev && prev.confirmId === p.confirmId) {
      // 같은 confirmId(재연결 복구): 창은 그대로, 타이머만 새 timeoutMs로 교체
      set({ confirm: { ...prev, timeoutMs: p.timeoutMs, startedAt: Date.now() } })
      return
    }
    clearConfirmedTimer()
    set({
      // 재생 중이었다면 멈추고(phase가 playing에서 벗어남) 창 표시. 다시 보기로만 재개
      phase: 'confirming',
      confirm: {
        confirmId: p.confirmId,
        captionId: p.captionId,
        draftText: p.draftText,
        items: p.items,
        timeoutMs: p.timeoutMs,
        startedAt: Date.now(),
      },
      previewCandId: null,
      picks: {},
      pickedLabels: [],
    })
  },

  // 후보 버튼. 처음 누르면 미리보기, 같은 버튼을 한 번 더 누르면 선택.
  // 모든 항목을 고르면 서버로 보낼 payload를 돌려준다(보낸 뒤 phase는 confirmed). 아니면 null.
  tapCandidate(candId: string): ConfirmPickPayload | null {
    const s = get()
    if (s.socket !== 'open' || s.phase !== 'confirming' || !s.confirm) return null
    const item = s.confirm.items.find((it) => !(it.itemId in s.picks))
    const cand = item?.candidates.find((c) => c.candId === candId)
    if (!item || !cand) return null

    if (s.previewCandId !== candId) {
      set({ previewCandId: candId })
      return null
    }

    const picks = { ...s.picks, [item.itemId]: candId }
    const pickedLabels = [...s.pickedLabels, cand.label]
    const done = s.confirm.items.every((it) => it.itemId in picks)
    if (!done) {
      set({ picks, pickedLabels, previewCandId: null })
      return null
    }

    set({ picks, pickedLabels, previewCandId: null, phase: 'confirmed' })
    clearConfirmedTimer()
    confirmedTimer = setTimeout(() => {
      if (get().phase === 'confirmed') settleConfirm()
    }, CONFIRMED_HOLD_MS)
    return {
      confirmId: s.confirm.confirmId,
      picks: s.confirm.items.map((it) => ({ itemId: it.itemId, candId: picks[it.itemId] })),
      noneMatched: false,
    }
  },

  // "다시 할게요"
  noneMatched(): ConfirmPickPayload | null {
    const s = get()
    if (s.socket !== 'open' || s.phase !== 'confirming' || !s.confirm) return null
    const payload: ConfirmPickPayload = {
      confirmId: s.confirm.confirmId,
      picks: [],
      noneMatched: true,
    }
    settleConfirm()
    return payload
  },

  // confirm.closed: 결과는 뒤에 오는 caption.show로 표시
  closeConfirm(p: ConfirmClosedPayload) {
    const { confirm, phase } = get()
    if (!confirm || confirm.confirmId !== p.confirmId) return
    // confirmed 상태면 "전달했어요" 표시가 끝난 뒤 정리
    if (phase === 'confirming') settleConfirm()
  },

  // caption.show: 태블릿 대화 기록에는 전달된 농인 문장만
  applyCaption(p: CaptionShowPayload) {
    if ((p.status === 'delivered' || p.status === 'fallback') && p.text) {
      set({ turns: pushTurn(get().turns, { id: p.captionId, speaker: 'deaf', text: p.text }) })
    }
  },

  setSummary(summary: SummaryCardShowPayload) {
    set({ summary })
  },

  setError(error: ErrorBody | null) {
    set({ error })
  },

  reset() {
    clearConfirmedTimer()
    set(initialState, true)
  },
}

// ── 선택자 ──
export function selectTabletPhase(s: SessionState): TabletPhase {
  return s.socket === 'closed' ? 'offline' : s.phase
}
