// /dev/avatar: 가짜 키포인트로 3D 아바타 시험 (태블릿 화면에는 아직 안 붙임)
import { useEffect, useState } from 'react'
import AvatarView from '../../components/tablet/avatar/AvatarView'
import { loadRecording, type KpRecording } from '../../components/tablet/avatar/kp'
import { NORMAL_SPEED, SLOW_SPEED } from '../../store/session'
import styles from './AvatarTest.module.css'

const GLOSSES = ['신분증', '통장', '사본', '가져오다']
const SPEEDS = [SLOW_SPEED, NORMAL_SPEED, 1]
const url = (gloss: string) => `/media/kp/welfare-center/${encodeURIComponent(`${gloss}__P00__01.kp.json`)}`

export default function AvatarTest() {
  const [recordings, setRecordings] = useState<KpRecording[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loop, setLoop] = useState(true)
  const [run, setRun] = useState(0)
  const [speed, setSpeed] = useState(NORMAL_SPEED)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    Promise.all(GLOSSES.map((g) => loadRecording(url(g))))
      .then(setRecordings)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>3D 아바타 테스트 (가짜 데이터, 진짜 수어 아님)</h1>
      {error && <p role="alert">{error}</p>}
      <div className={styles.stage}>
        <AvatarView recordings={recordings} loop={loop} run={run} speed={speed} onIndex={setIndex} />
      </div>
      <ul className={styles.words} aria-label="수어 단어">
        {GLOSSES.map((g, i) => (
          <li key={g} className={i === index ? styles.now : styles.word} aria-current={i === index ? 'true' : undefined}>
            {g}
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <button type="button" onClick={() => setRun((r) => r + 1)}>
          처음부터 재생
        </button>
        <button type="button" aria-pressed={loop} onClick={() => setLoop((v) => !v)}>
          {loop ? '반복 재생 켜짐' : '반복 재생 꺼짐'}
        </button>
        {SPEEDS.map((v) => (
          <button key={v} type="button" aria-pressed={speed === v} onClick={() => setSpeed(v)}>
            {v.toFixed(1)}배
          </button>
        ))}
      </div>
    </main>
  )
}
