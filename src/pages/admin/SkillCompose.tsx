// 관리 웹 · Skill 조립 (/admin/skills/compose). 정적 목업, 화면 구성안 PDF 9쪽.
import { useState } from 'react'
import AdminHeader from '../../components/admin/AdminHeader'
import { ASK_MODES, ENGINES, FEATURES, type AskMode } from '../../mock/adminSkills'
import styles from './SkillCompose.module.css'

// 지금 창구에 적용된 0.3.0과, 화면을 열었을 때 고치던 초안
const SAVED = { newRule: false, mode: 'basic' as AskMode, on: ['confirm', 'docs', 'journal', 'summary'] }
const DRAFT = { newRule: true, mode: 'strict' as AskMode, on: ['confirm', 'journal', 'summary'] }

export default function SkillCompose() {
  const [mode, setMode] = useState(DRAFT.mode)
  const [on, setOn] = useState(DRAFT.on)
  const [message, setMessage] = useState<string | null>(null)

  const changed =
    Number(DRAFT.newRule !== SAVED.newRule) +
    Number(mode !== SAVED.mode) +
    FEATURES.filter((f) => on.includes(f.id) !== SAVED.on.includes(f.id)).length

  const soon = (what: string) => () => setMessage(`${what}: 다음 단계에서 고를 수 있어요.`)

  const packs = [
    { name: '수어 어휘', note: 'medical-sign 0.4.0 · 단어 [개수]개', action: '바꾸기' },
    { name: '참고 문서', note: '접수·수납 안내 문서 [개수]개', action: '바꾸기' },
    { name: '고위험 규칙', rules: ['약 이름', '용량', '날짜'], action: '고치기' },
    { name: '쉬운 말 용어', note: 'medical-easy 0.3.0', action: '바꾸기' },
  ]

  return (
    <div className={styles.root}>
      <AdminHeader />
      <main className={styles.page}>
        <div>
          <p className={styles.sub}>HP-001 창구 · 0.3.0을 고치는 중</p>
          <h1 className={styles.title}>
            병원 원무 창구 <small className={styles.stage}>다음 단계 기능 · 화면 설계</small>
          </h1>
          <div className={styles.intro}>
            <p>
              코드는 그대로 두고, 이 창구가 쓸 팩과 엔진, 기능, 판단 기준만 골라요. 저장하면 시험부터 다시 돌고,
              통과해야 창구에 적용돼요.
            </p>
            <span className={styles.count}>바뀐 곳 {changed}개</span>
            <button
              type="button"
              className={styles.primary}
              onClick={() => setMessage('화면 설계라 실제로 저장하거나 시험하지 않아요.')}
            >
              저장하고 시험하기
            </button>
          </div>
          <p className={styles.message} role="status">
            {message}
          </p>
        </div>

        <div className={styles.grid}>
          <section className={styles.card}>
            <h2>팩</h2>
            <p className={styles.hint}>이 창구가 알고 있는 것</p>
            {packs.map((p) => (
              <div key={p.name} className={styles.row}>
                <div>
                  <strong>{p.name}</strong>
                  {p.note && <p className={styles.hint}>{p.note}</p>}
                  {p.rules && (
                    <ul className={styles.chips}>
                      {p.rules.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                      <li className={styles.added}>+ 진료과 (새로)</li>
                    </ul>
                  )}
                </div>
                <button type="button" className={styles.secondary} aria-label={`${p.name} ${p.action}`} onClick={soon(p.name)}>
                  {p.action}
                </button>
              </div>
            ))}
          </section>

          <section className={styles.card}>
            <h2>엔진</h2>
            <p className={styles.hint}>어떤 엔진으로 처리할지. 응답이 없으면 정책의 대체 순서로 넘어가요</p>
            {ENGINES.map((e) => (
              <label key={e.label} className={styles.row}>
                {e.label}
                <select className={styles.select}>
                  {e.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
            ))}
          </section>

          <section className={styles.card}>
            <h2>기능</h2>
            <p className={styles.hint}>켜진 기능만 공무원 화면과 태블릿에 나타나요</p>
            {FEATURES.map((f) => (
              <label key={f.id} className={`${styles.check} ${f.locked ? styles.locked : ''}`}>
                <input
                  type="checkbox"
                  checked={on.includes(f.id)}
                  disabled={f.locked}
                  onChange={(e) => setOn(e.target.checked ? [...on, f.id] : on.filter((id) => id !== f.id))}
                />
                <span>
                  {f.label}
                  {f.note && <small>{f.note}</small>}
                </span>
              </label>
            ))}
          </section>

          <section className={styles.card}>
            <h2>판단 기준</h2>
            <p className={styles.hint}>언제 되묻고, 언제 사람에게 넘길지</p>
            <fieldset className={styles.modes}>
              <legend>되묻기 방식</legend>
              {ASK_MODES.map((m) => (
                <label key={m.id} className={styles.mode}>
                  <input type="radio" name="askMode" checked={mode === m.id} onChange={() => setMode(m.id)} />
                  <span>
                    {m.label}
                    <small>{m.note}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <dl className={styles.facts}>
              <div>
                <dt>농인 응답 기다리는 시간</dt>
                <dd>15초</dd>
              </div>
              <div>
                <dt>통역사·필담 전환 안내</dt>
                <dd>되묻기 2번 연속 실패 시</dd>
              </div>
            </dl>
          </section>
        </div>
      </main>
    </div>
  )
}
