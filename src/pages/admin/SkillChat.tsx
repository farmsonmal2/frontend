// 관리 웹 · 대화로 Skill 만들기 (/admin/skills/chat). 정적 목업, 화면 구성안 PDF 10쪽.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AdminHeader from '../../components/admin/AdminHeader'
import { ANSWER_STEPS, FIRST_ASK, FIRST_REPLY, type DraftKey } from '../../mock/adminSkills'
import styles from './SkillChat.module.css'

interface Message {
  me: boolean
  text: string
}

export default function SkillChat() {
  const { search } = useLocation()
  const [messages, setMessages] = useState<Message[]>([
    { me: true, text: FIRST_ASK },
    { me: false, text: FIRST_REPLY },
  ])
  const [answered, setAnswered] = useState<string[]>([])
  const [filled, setFilled] = useState<DraftKey[]>([])
  const [latest, setLatest] = useState<DraftKey | null>(null) // 방금 바뀐 항목 (초록 테두리)
  const [input, setInput] = useState('')
  const [saveNote, setSaveNote] = useState<string | null>(null)
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [messages])

  const step = ANSWER_STEPS.find((s) => s.some((a) => !answered.includes(a.id))) ?? []
  const answers = step.filter((a) => !answered.includes(a.id))

  const send = (e: FormEvent) => {
    e.preventDefault()
    const text = input.trim()
    if (!text) return
    setMessages((m) => [
      ...m,
      { me: true, text },
      { me: false, text: '화면 설계라 직접 쓴 말에는 아직 답하지 않아요. 위의 버튼을 눌러 주세요.' },
    ])
    setInput('')
  }

  const item = (key: DraftKey) => `${styles.item} ${latest === key ? styles.changed : ''}`

  return (
    <div className={styles.root}>
      <AdminHeader />
      <main className={styles.page}>
        <section className={styles.chat}>
          <div className={styles.head}>
            <h1>
              대화로 Skill 만들기 <small>다음 단계 기능 · 화면 설계</small>
            </h1>
            <p>어떤 창구에서 어떤 상담을 하는지 말하면 AI가 Skill 초안을 만들어요. 오른쪽 초안은 대화할 때마다 바뀌어요.</p>
          </div>

          <div className={styles.log} ref={logRef} role="log" aria-label="대화">
            {messages.map((m, i) => (
              <div key={i} className={m.me ? styles.mine : styles.ai}>
                {!m.me && <span>AI</span>}
                <p>{m.text}</p>
              </div>
            ))}
            <div className={styles.answers}>
              {answers.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setAnswered((v) => [...v, a.id])
                    setMessages((m) => [...m, { me: true, text: a.say }, { me: false, text: a.reply }])
                    const key = a.fills
                    if (key) setFilled((v) => [...v, key])
                    setLatest(key ?? null)
                  }}
                >
                  {a.button}
                </button>
              ))}
            </div>
          </div>

          <form className={styles.form} onSubmit={send}>
            <label htmlFor="skillMessage">메시지</label>
            <div>
              <textarea
                id="skillMessage"
                rows={2}
                value={input}
                placeholder="예: 계좌번호는 수어로 받지 말고 화면으로 확인하게 해 줘"
                onChange={(e) => setInput(e.target.value)}
              />
              <button type="submit" className={styles.primary}>
                보내기
              </button>
            </div>
            <p>
              대화로 바꿀 수 있는 것: 상담 의도, 고위험 단어, 쉬운 말 용어, 기능 켜고 끄기. 되묻기는 끌 수 없어요.
              도구 권한은 대화로 바꿀 수 없고, 도구 권한 화면에서 관리자가 직접 정해요.
            </p>
          </form>
        </section>

        <aside className={styles.draft} aria-label="Skill 초안">
          <div className={styles.draftHead}>
            <div>
              <p>Skill 초안 · 0.1.0</p>
              <h2>은행 창구</h2>
            </div>
            <span>시험 전</span>
          </div>
          <dl>
            <div className={styles.item}>
              <dt>상담 의도</dt>
              <dd className={styles.chips}>
                <span>계좌 개설</span>
                <span>예금 해지</span>
              </dd>
            </div>
            <div className={item('risk')}>
              <dt>고위험 단어 (되묻기 대상)</dt>
              <dd className={styles.chips}>
                <span>금액</span>
                <span>계좌</span>
                <span>받는 사람</span>
                {filled.includes('risk') && <span className={styles.newChip}>해지 금액 · 방금 추가</span>}
              </dd>
            </div>
            <div className={styles.item}>
              <dt>수어 어휘</dt>
              <dd>
                기존 어휘에서 [개수]개 가져옴<small>새 단어 [개수]개는 클립 촬영이 필요해요</small>
              </dd>
            </div>
            <div className={item('docs')}>
              <dt>참고 문서</dt>
              <dd>{filled.includes('docs') ? '은행 서류 안내 문서 (예시)' : <small>아직 없음</small>}</dd>
            </div>
            <div className={item('journal')}>
              <dt>상담일지 양식</dt>
              <dd>{filled.includes('journal') ? '주민센터와 같음' : <small>아직 안 정함</small>}</dd>
            </div>
            <div className={styles.item}>
              <dt>기능</dt>
              <dd>되묻기(항상) · 상담일지 · 오늘의 요약</dd>
            </div>
            <div className={styles.item}>
              <dt>판단 기준</dt>
              <dd>엄격 · 응답 15초 · 되묻기 2번 실패 시 통역사 안내</dd>
            </div>
            <div className={styles.item}>
              <dt>도구</dt>
              <dd>
                <small>아직 없음. 도구 권한 화면에서 정해요</small>
              </dd>
            </div>
            <div className={item('risk')}>
              <dt>시험 문항</dt>
              <dd>자동으로 만든 [개수]개 · 고위험 단어마다 1개 이상</dd>
            </div>
          </dl>
          <button
            type="button"
            className={styles.primary}
            onClick={() => setSaveNote('화면 설계라 실제로 저장하거나 시험하지 않아요.')}
          >
            저장하고 시험하기
          </button>
          <Link className={styles.secondary} to={{ pathname: '/admin/skills/compose', search }}>
            Skill 조립 화면에서 자세히 고치기
          </Link>
          <p className={styles.note} role="status">
            {saveNote}
          </p>
          <p className={styles.note}>시험을 통과하고 개선 제안 화면에서 승인해야 창구에 연결돼요.</p>
        </aside>
      </main>
    </div>
  )
}
