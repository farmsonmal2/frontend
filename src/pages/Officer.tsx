import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import ConversationLog from '../components/officer/ConversationLog'
import DevPanel from '../components/officer/DevPanel'
import TestPanel from '../components/officer/TestPanel'
import DocPanel from '../components/officer/DocPanel'
import FeedbackPanel from '../components/officer/FeedbackPanel'
import JournalView from '../components/officer/JournalView'
import RecogPanel from '../components/officer/RecogPanel'
import TalkButton from '../components/officer/TalkButton'
import TopBar from '../components/officer/TopBar'
import { sessionActions, useFeature, useSessionStore } from '../store/session'
import { connect, disconnect, isFatalClose, send } from '../ws/socket'
import styles from './Officer.module.css'

export default function Officer() {
  const [params] = useSearchParams()
  const counter = params.get('counter')
  const dev = params.get('dev') === '1'
  const mock = params.get('mock') === '1'
  const phase = useSessionStore((s) => s.phase)
  const socket = useSessionStore((s) => s.socket)
  const error = useSessionStore((s) => s.error)
  const journalOn = useFeature('journal')
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  useEffect(() => {
    sessionActions.setCounter(counter)
  }, [counter])

  useEffect(() => {
    if (!counter) return
    connect({ role: 'officer', counter, mock })
    return disconnect
  }, [counter, mock])

  const view = phase === 'waiting' ? 'waiting' : phase === 'ended' ? 'ended' : 'active'

  const onStart = () => send('session.start', { deviceType: 'monitor_web' })
  const onEnd = () => send('session.end', { reason: 'done' })

  return (
    <div className={styles.root}>
      <TopBar view={view} onStart={onStart} onEnd={onEnd} />

      {socket === 'closed' && !isFatalClose(error) && (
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

      {dev && <TestPanel />}
      {dev && <DevPanel />}
    </div>
  )
}
