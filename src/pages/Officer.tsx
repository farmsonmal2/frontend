import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import ConversationLog from '../components/officer/ConversationLog'
import DevPanel from '../components/officer/DevPanel'
import DocPanel from '../components/officer/DocPanel'
import FeedbackPanel from '../components/officer/FeedbackPanel'
import JournalView from '../components/officer/JournalView'
import RecogPanel from '../components/officer/RecogPanel'
import TalkButton from '../components/officer/TalkButton'
import TopBar from '../components/officer/TopBar'
import { fixtureJournal, fixtureSkill } from '../mock/officerFixtures'
import { sessionActions, useFeature, useSessionStore } from '../store/session'
import styles from './Officer.module.css'

export default function Officer() {
  const [params] = useSearchParams()
  const counter = params.get('counter')
  const dev = params.get('dev') === '1'
  const phase = useSessionStore((s) => s.phase)
  const socket = useSessionStore((s) => s.socket)
  const error = useSessionStore((s) => s.error)
  const journalOn = useFeature('journal')
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  useEffect(() => {
    sessionActions.setCounter(counter)
  }, [counter])

  const view = phase === 'waiting' ? 'waiting' : phase === 'ended' ? 'ended' : 'active'

  // 상담 시작/종료 이벤트 전송은 WS 단계에서. 지금은 ?dev=1일 때만 화면을 바꿈
  const onStart = dev
    ? () =>
        sessionActions.startSession({
          sessionId: 'S-demo',
          counterId: counter ?? 'CC-003',
          skill: fixtureSkill,
          startedAt: Date.now(),
        })
    : undefined
  const onEnd = dev
    ? () => {
        sessionActions.endSession()
        sessionActions.applyJournalReady({ journalId: 'j-1', sessionId: 'S-demo' })
        sessionActions.setJournal(fixtureJournal)
      }
    : undefined

  return (
    <div className={styles.root}>
      <TopBar view={view} onStart={onStart} onEnd={onEnd} />

      {socket === 'closed' && (
        <p className={styles.alert} role="status">
          연결이 끊겼어요. 다시 연결하는 중이에요.
        </p>
      )}
      {error && (
        <p className={styles.alert} role="alert">
          {error.message}
        </p>
      )}

      {view === 'ended' ? (
        <div className={styles.scroll}>
          {journalOn ? <JournalView /> : <p className={styles.ended}>상담이 끝났어요.</p>}
        </div>
      ) : (
        <div className={styles.main}>
          <section className={styles.left}>
            {view === 'active' ? (
              <>
                <RecogPanel />
                <ConversationLog />
                <TalkButton />
              </>
            ) : (
              <p className={styles.idle}>상담 시작을 누르면 통역이 시작돼요.</p>
            )}
          </section>
          <section className={styles.middle}>
            {view === 'active' && (
              <DocPanel feedbackOpen={feedbackOpen} onFeedbackClick={() => setFeedbackOpen((o) => !o)} />
            )}
          </section>
          <section className={styles.right}>
            <FeedbackPanel open={view === 'active' && feedbackOpen} onClose={() => setFeedbackOpen(false)} />
          </section>
        </div>
      )}

      {dev && <DevPanel />}
    </div>
  )
}
