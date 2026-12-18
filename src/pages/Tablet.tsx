import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import BottomBand from '../components/tablet/BottomBand'
import Conversation from '../components/tablet/Conversation'
import DevPanel from '../components/tablet/DevPanel'
import Header from '../components/tablet/Header'
import SignStage from '../components/tablet/SignStage'
import SummaryView from '../components/tablet/SummaryView'
import { selectTabletPhase, sessionActions, useSessionStore } from '../store/session'
import { connect, disconnect, isFatalClose } from '../ws/socket'
import styles from './Tablet.module.css'

export default function Tablet() {
  const [params] = useSearchParams()
  const counter = params.get('counter')
  const dev = params.get('dev') === '1'
  const mock = params.get('mock') === '1'
  const phase = useSessionStore(selectTabletPhase)
  const error = useSessionStore((s) => s.error)
  const hasSummary = useSessionStore((s) => s.summary !== null)

  useEffect(() => {
    sessionActions.setCounter(counter)
  }, [counter])

  useEffect(() => {
    if (!counter) return
    connect({ role: 'tablet', counter, mock })
    return disconnect
  }, [counter, mock])

  const replayEnabled = phase === 'idle' || phase === 'playing'

  return (
    <div className={styles.root}>
      <div className={styles.app}>
        <Header />

        {phase === 'offline' && !isFatalClose(error) && (
          <p className={styles.conn} role="status">
            연결이 끊겼어요. 다시 연결하는 중이에요.
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error.message}
          </p>
        )}

        {phase === 'waiting' && (
          <main className={styles.center}>
            <p className={styles.big}>창구를 확인하고 있어요</p>
          </main>
        )}
        {phase === 'ended' && hasSummary && <SummaryView />}
        {phase === 'ended' && !hasSummary && (
          <main className={styles.center}>
            <p className={styles.big}>상담이 끝났어요. 이용해 주셔서 감사해요.</p>
          </main>
        )}
        {phase !== 'waiting' && phase !== 'ended' && (
          <main className={styles.main}>
            <SignStage replayEnabled={replayEnabled} />
            <Conversation />
          </main>
        )}

        <BottomBand />
      </div>

      {dev && <DevPanel />}
    </div>
  )
}
