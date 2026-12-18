// 개발용 상태 전환 (?dev=1). 정적 화면 확인이 끝나면 WS/mock 재생으로 대체
import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  fixtureConfirmWait,
  fixtureDocCards,
  fixtureFallback,
  fixtureJournal,
  fixtureLog,
  fixtureSkill,
  fixtureVerifying,
  fixtureWithheld,
} from '../../mock/officerFixtures'
import { sessionActions, useSessionStore, type SessionState } from '../../store/session'
import styles from './DevPanel.module.css'

const started = () => Date.now() - (8 * 60 + 42) * 1000

const base = (): Partial<SessionState> => ({
  socket: 'open',
  role: 'officer',
  counterName: '○○동 주민센터 3번 창구',
  skill: fixtureSkill,
  peer: { officer: true, tablet: true },
  sessionId: 'S-demo',
  startedAt: started(),
  endedAt: null,
  phase: 'idle',
  recog: { state: 'signing', handsInFrame: true },
  partial: null,
  confirmWait: null,
  log: fixtureLog,
  docCards: null,
  journalReady: null,
  journal: null,
  error: null,
})

const scenarios: { label: string; apply: () => Partial<SessionState> }[] = [
  {
    label: 'waiting',
    apply: () => ({
      ...base(),
      phase: 'waiting',
      sessionId: null,
      startedAt: null,
      log: [],
      peer: { officer: true, tablet: true },
    }),
  },
  { label: 'active', apply: () => base() },
  {
    label: 'verifying',
    apply: () => ({
      ...base(),
      recog: { state: 'processing', handsInFrame: true },
      log: [fixtureVerifying],
      confirmWait: fixtureConfirmWait(),
    }),
  },
  { label: 'delivered', apply: () => base() },
  { label: 'fallback', apply: () => ({ ...base(), log: [fixtureFallback] }) },
  { label: 'withheld', apply: () => ({ ...base(), log: [fixtureWithheld] }) },
  { label: 'docs', apply: () => ({ ...base(), docCards: fixtureDocCards }) },
  {
    label: 'handsOut',
    apply: () => ({ ...base(), recog: { state: 'idle', handsInFrame: false } }),
  },
  {
    label: 'journal',
    apply: () => ({
      ...base(),
      phase: 'ended',
      endedAt: started() + (8 * 60 + 42) * 1000,
      docCards: fixtureDocCards,
      journalReady: { journalId: 'j-1', sessionId: 'S-demo' },
      journal: fixtureJournal,
    }),
  },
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
  // ?dev=1&phase=verifying 처럼 처음부터 특정 상태로 열기
  useEffect(() => {
    if (initial) applyScenario(initial)
  }, [initial])

  return (
    <nav className={styles.panel} aria-label="개발용 상태 전환">
      <span>dev</span>
      {scenarios.map((s) => (
        <button key={s.label} type="button" onClick={() => applyScenario(s.label)}>
          {s.label}
        </button>
      ))}
    </nav>
  )
}
