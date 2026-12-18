// 개발용 상태 전환 (?dev=1). 정적 화면 확인이 끝나면 WS/mock 재생으로 대체
import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { sessionActions, useSessionStore, type SessionState } from '../../store/session'
import { fixtureConfirm, fixtureSign, fixtureTurns } from '../../mock/tabletFixtures'
import type { ActiveConfirm } from '../../store/session'
import styles from './DevPanel.module.css'

const base: Partial<SessionState> = {
  socket: 'open',
  counterName: '○○동 주민센터 3번 창구',
  sessionId: 'S-demo',
  turns: fixtureTurns,
  sign: fixtureSign,
  pendingSign: null,
  confirm: null,
  previewCandId: null,
  picks: {},
  pickedLabels: [],
}

const demoConfirm: ActiveConfirm = {
  confirmId: fixtureConfirm.confirmId,
  captionId: fixtureConfirm.captionId,
  draftText: fixtureConfirm.draftText,
  items: fixtureConfirm.items,
  timeoutMs: fixtureConfirm.timeoutMs,
  startedAt: 0,
}

const scenarios: { label: string; apply: () => Partial<SessionState> }[] = [
  { label: 'waiting', apply: () => ({ ...base, socket: 'connecting', phase: 'waiting', sign: null, turns: [] }) },
  { label: 'idle', apply: () => ({ ...base, phase: 'idle', playIndex: fixtureSign.clips.length }) },
  { label: 'playing', apply: () => ({ ...base, phase: 'playing', playIndex: 1 }) },
  {
    label: 'confirming',
    apply: () => ({ ...base, phase: 'confirming', playIndex: 1, confirm: { ...demoConfirm, startedAt: Date.now() } }),
  },
  {
    label: 'confirmed',
    apply: () => ({
      ...base,
      phase: 'confirmed',
      playIndex: 1,
      confirm: demoConfirm,
      picks: { w0: 'k0' },
      pickedLabels: ['장애인연금'],
    }),
  },
  { label: 'offline', apply: () => ({ ...base, socket: 'closed', phase: 'idle', playIndex: fixtureSign.clips.length }) },
  { label: 'ended', apply: () => ({ ...base, phase: 'ended', sign: null }) },
]

function applyScenario(label: string) {
  const s = scenarios.find((x) => x.label === label)
  if (!s) return
  const { counterId } = useSessionStore.getState()
  sessionActions.reset()
  useSessionStore.setState({ ...s.apply(), counterId })
}

export default function DevPanel() {
  const [params] = useSearchParams()
  const initial = params.get('phase')
  // ?dev=1&phase=confirming 처럼 처음부터 특정 상태로 열기
  useEffect(() => {
    if (initial) applyScenario(initial)
  }, [initial])
  const phase = useSessionStore((s) => (s.socket === 'closed' ? 'offline' : s.phase))
  return (
    <nav className={styles.panel} aria-label="개발용 상태 전환">
      <span>dev</span>
      {scenarios.map((s) => (
        <button
          key={s.label}
          type="button"
          aria-pressed={phase === s.label}
          onClick={() => applyScenario(s.label)}
        >
          {s.label}
        </button>
      ))}
    </nav>
  )
}
