// WebSocket 연결·재연결·ping/pong·봉투 (frontend-contract.md 1·2·5.2절)
import { sessionActions, useSessionStore } from '../store/session'
import {
  CLOSE_CODE,
  NO_RECONNECT_CLOSE_CODES,
  type ClientEventType,
  type ClientToServerEvents,
  type Envelope,
  type ErrorBody,
  type ServerMessage,
} from '../types/contract'
import { handleMessage } from './handlers'

export type Side = 'officer' | 'tablet'
export interface ConnectOptions {
  role: Side
  counter: string
  mock?: boolean // ?mock=1: 소켓 대신 mock/scenario.ts
}

// mock/scenario.ts가 돌려주는 것
export interface MockTransport {
  send<K extends ClientEventType>(type: K, payload: ClientToServerEvents[K]): boolean
  close(): void
}

const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000] // 이후 8초 유지
const DEFAULT_PING_MS = 10_000
const OFFSET_SAMPLES = 5

// 다시 연결하지 않는 close 코드의 안내. 서버가 준 message가 없어서 직접 정함
const FATAL_CLOSE: Record<number, ErrorBody> = {
  [CLOSE_CODE.UNAUTHORIZED]: {
    code: 'UNAUTHORIZED',
    message: '기기 설정을 확인해 주세요. (기기 토큰이 맞지 않아요)',
    retryable: false,
  },
  [CLOSE_CODE.COUNTER_NOT_FOUND]: {
    code: 'COUNTER_NOT_FOUND',
    message: '창구 주소를 확인해 주세요.',
    retryable: false,
  },
  [CLOSE_CODE.REPLACED]: {
    code: 'REPLACED',
    message: '다른 탭에서 열려 있어서 이 화면은 멈췄어요.',
    retryable: false,
  },
}

/** 4001·4004·4009로 닫혀서 다시 연결하지 않는 상태 */
export function isFatalClose(e: ErrorBody | null): boolean {
  return !!e && Object.values(FATAL_CLOSE).some((f) => f.code === e.code)
}

let conn: ConnectOptions | null = null
let ws: WebSocket | null = null
let mock: MockTransport | null = null
let epoch = 0 // connect/disconnect마다 증가. 늦게 끝난 mock import를 버리는 데 씀

let seq = 0 // 연결마다 1부터
let attempt = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined
let pingTimer: ReturnType<typeof setInterval> | undefined
let pingSentAt = 0
let offsets: number[] = []
let offset = 0 // 서버 시각 - 내 시각 (ms)

/** 서버 기준 시각 */
export function serverNow(): number {
  return Date.now() + offset
}

function addOffsetSample(sample: number) {
  offsets = [...offsets, sample].slice(-OFFSET_SAMPLES)
  const sorted = [...offsets].sort((a, b) => a - b)
  offset = sorted[Math.floor(sorted.length / 2)]
}

function stopPing() {
  clearInterval(pingTimer)
  pingTimer = undefined
}

function startPing(intervalMs: number) {
  stopPing()
  pingTimer = setInterval(() => {
    pingSentAt = Date.now()
    send('ping', {})
  }, intervalMs)
}

export function send<K extends ClientEventType>(type: K, payload: ClientToServerEvents[K]): boolean {
  if (mock) return mock.send(type, payload)
  if (!ws || ws.readyState !== WebSocket.OPEN) return false
  const sessionId = useSessionStore.getState().sessionId
  const env: Envelope<ClientToServerEvents[K]> = {
    type,
    v: 1,
    seq: ++seq,
    ts: Date.now(),
    ...(sessionId ? { sessionId } : {}),
    payload,
  }
  ws.send(JSON.stringify(env))
  return true
}

// 화면에 그린 직후(두 번째 프레임)에 ack. 탭이 가려져 프레임이 안 돌면 200ms 뒤에라도 보냄
function afterPaint(cb: () => void) {
  let done = false
  const run = () => {
    if (done) return
    done = true
    cb()
  }
  requestAnimationFrame(() => requestAnimationFrame(run))
  setTimeout(run, 200)
}

function onMessage(raw: unknown) {
  if (typeof raw !== 'string') return // 바이너리는 공무원 음성 전용
  let msg: ServerMessage
  try {
    msg = JSON.parse(raw)
  } catch {
    return
  }
  if (!msg || typeof msg.type !== 'string') return

  if (msg.type === 'pong') {
    if (pingSentAt) {
      const t1 = Date.now()
      addOffsetSample(msg.payload.serverTs - (pingSentAt + t1) / 2)
      pingSentAt = 0
    }
    return
  }
  if (msg.type === 'hello') {
    addOffsetSample(msg.payload.config.serverTs - Date.now()) // 첫 값은 대략
    startPing(msg.payload.config.pingIntervalMs || DEFAULT_PING_MS)
  }

  handleMessage(msg)

  if (msg.type === 'caption.show' || msg.type === 'confirm.request' || msg.type === 'sign.play') {
    const { type: refType, seq: refSeq } = msg
    afterPaint(() => send('client.ack', { refType, refSeq, shownAt: serverNow() }))
  }
}

function buildUrl({ role, counter }: ConnectOptions): string | null {
  const base = import.meta.env.VITE_WS_URL as string | undefined
  if (!base) return null
  const token =
    ((role === 'officer'
      ? import.meta.env.VITE_DEVICE_TOKEN_OFFICER
      : import.meta.env.VITE_DEVICE_TOKEN_TABLET) as string | undefined) ?? ''
  const url = new URL(base, location.href)
  url.protocol = url.protocol.replace('http', 'ws') // 상대 경로(/ws)를 쓸 때
  url.searchParams.set('role', role)
  url.searchParams.set('counter', counter)
  url.searchParams.set('token', token)
  return url.toString()
}

function open() {
  if (!conn) return
  const url = buildUrl(conn)
  if (!url) return
  const sock = new WebSocket(url)
  ws = sock
  seq = 0

  sock.onopen = () => {
    if (ws !== sock) return
    attempt = 0
    sessionActions.setSocket('open')
    startPing(DEFAULT_PING_MS) // hello가 오면 config.pingIntervalMs로 바꿈
  }
  sock.onmessage = (e) => {
    if (ws === sock) onMessage(e.data)
  }
  sock.onclose = (e) => {
    if (ws !== sock) return
    ws = null
    stopPing()
    sessionActions.setSocket('closed')
    if (NO_RECONNECT_CLOSE_CODES.includes(e.code)) {
      const fatal = FATAL_CLOSE[e.code]
      if (fatal) sessionActions.setError(fatal)
      return
    }
    // 4008 IDLE_TIMEOUT을 포함한 나머지는 자동 재연결: 1초 → 2초 → 4초 → 8초
    const delay = RECONNECT_DELAYS_MS[Math.min(attempt, RECONNECT_DELAYS_MS.length - 1)]
    attempt += 1
    retryTimer = setTimeout(open, delay)
  }
}

export function connect(opts: ConnectOptions): void {
  disconnect()
  conn = opts
  const mine = epoch
  sessionActions.setSocket('connecting')

  if (opts.mock) {
    void import('../mock/scenario').then((m) => {
      if (mine !== epoch) return
      mock = m.startMock(opts.role, opts.counter)
    })
    return
  }
  if (!buildUrl(opts)) {
    console.warn('[ws] VITE_WS_URL이 없어요. .env.local을 확인하거나 &mock=1로 열어 주세요.')
    return
  }
  open()
}

export function disconnect(): void {
  epoch += 1
  conn = null
  clearTimeout(retryTimer)
  stopPing()
  attempt = 0
  pingSentAt = 0
  mock?.close()
  mock = null
  if (ws) {
    const old = ws
    ws = null // onclose가 재연결하지 않게
    old.close(1000)
  }
}
