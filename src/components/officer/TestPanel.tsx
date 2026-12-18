// 개발용 test.gloss / test.speech 입력 (?dev=1일 때만 Officer가 그림). 인식·음성 없이 서버에 주입
import { useState } from 'react'
import { useSessionStore } from '../../store/session'
import type { WordGuess } from '../../types/contract'
import { send } from '../../ws/socket'
import ReplayControl from './ReplayControl'
import styles from './TestPanel.module.css'

// 되묻기 시험용: 장애인연금 0.612 / 장애수당 0.301 (startMs·endMs는 임의 값)
const CONFUSABLE_WORDS: WordGuess[] = [
  {
    i: 0,
    top3: [
      { gloss: '장애인연금', score: 0.612 },
      { gloss: '장애수당', score: 0.301 },
    ],
    startMs: 0,
    endMs: 800,
  },
]

export default function TestPanel() {
  const active = useSessionStore((s) => s.socket === 'open' && !!s.sessionId && s.phase !== 'ended')
  const [gloss, setGloss] = useState('')
  const [speech, setSpeech] = useState('')

  const glosses = gloss
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean)

  return (
    <section className={styles.panel} aria-label="테스트 입력 (개발용)">
      <form
        className={styles.row}
        onSubmit={(e) => {
          e.preventDefault()
          if (active && glosses.length > 0) send('test.gloss', { glosses })
        }}
      >
        <input
          className={styles.input}
          value={gloss}
          onChange={(e) => setGloss(e.target.value)}
          placeholder="단어를 쉼표로: 장애인연금, 신청, 오다"
          aria-label="test.gloss 단어"
        />
        <button type="submit" className={styles.btn} disabled={!active || glosses.length === 0}>
          단어 보내기
        </button>
        <button
          type="button"
          className={styles.btn}
          disabled={!active}
          onClick={() => send('test.gloss', { words: CONFUSABLE_WORDS })}
        >
          되묻기 시험 (장애인연금 0.612 / 장애수당 0.301)
        </button>
      </form>
      <form
        className={styles.row}
        onSubmit={(e) => {
          e.preventDefault()
          const text = speech.trim()
          if (active && text) send('test.speech', { text })
        }}
      >
        <input
          className={styles.input}
          value={speech}
          onChange={(e) => setSpeech(e.target.value)}
          placeholder="공무원 말: 신분증과 통장 사본을 가지고 오셨나요?"
          aria-label="test.speech 문장"
        />
        <button type="submit" className={styles.btn} disabled={!active || speech.trim() === ''}>
          문장 보내기
        </button>
      </form>
      <ReplayControl active={active} />
      {!active && <p className={styles.note}>상담을 시작하면 보낼 수 있어요.</p>}
    </section>
  )
}
