// 관리 웹 · 개선 제안(패치) 승인 (/admin/patches). 화면 구성안 PDF 8쪽.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import LoginForm from '../../components/admin/LoginForm'
import PatchDetail from '../../components/admin/PatchDetail'
import { createMockAdminApi } from '../../mock/adminPatches'
import type { Patch, PatchStatus } from '../../types/contract'
import { AuthError, isLoggedIn, logout, realApi, type FeedbackInfo } from './api'
import styles from './Patches.module.css'

type Tab = Extract<PatchStatus, 'ready' | 'eval_failed' | 'needs_input'>
const TABS: { status: Tab; label: string }[] = [
  { status: 'ready', label: '승인 대기' },
  { status: 'eval_failed', label: '시험 실패' },
  { status: 'needs_input', label: '사람 확인 필요' },
]

type Lists = Record<Tab, Patch[]>

function changeSummary(p: Patch): string {
  if (p.changes.length === 0) return '자동 변경 불가'
  return p.needs.length > 0 ? `${p.changes.length}건 · 할 일 ${p.needs.length}건` : `${p.changes.length}건`
}

export default function Patches() {
  const [params] = useSearchParams()
  const mock = params.get('mock') === '1'
  const api = useMemo(() => (mock ? createMockAdminApi() : realApi), [mock])

  const [authed, setAuthed] = useState(() => mock || isLoggedIn())
  const [tab, setTab] = useState<Tab>('ready')
  const [lists, setLists] = useState<Lists | null>(null)
  const [infos, setInfos] = useState<Record<string, FeedbackInfo | null>>({})
  const [skillNames, setSkillNames] = useState<Record<string, string>>({})
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<Patch | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null) // 목록 오류
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const fail = useCallback((e: unknown, set: (m: string) => void) => {
    if (e instanceof AuthError) {
      logout()
      setAuthed(false)
    } else {
      set(e instanceof Error ? e.message : '문제가 생겼어요.')
    }
  }, [])

  // 목록 새로 불러오기 (처음, 승인·반려 뒤)
  const reload = useCallback(async () => {
    try {
      const [ready, eval_failed, needs_input] = await Promise.all(TABS.map((t) => api.listPatches(t.status)))
      const next = { ready, eval_failed, needs_input }
      setError(null)
      setLists(next)
      const all = [...ready, ...eval_failed, ...needs_input]
      const pairs = await Promise.all(all.map(async (p) => [p.patchId, await api.feedbackInfo(p)] as const))
      setInfos(Object.fromEntries(pairs))
    } catch (e) {
      fail(e, setError)
    }
  }, [api, fail])

  useEffect(() => {
    if (!authed) return
    // 불러온 뒤에만 setState 하므로 연쇄 렌더가 아님
    // oxlint-disable-next-line react/set-state-in-effect
    void reload()
    api.skillNames().then(setSkillNames, (e) => fail(e, setError))
  }, [authed, api, reload, fail])

  const select = (id: string | null) => {
    setSelectedId(id)
    setDetail(null)
    setActionError(null)
  }

  // 하나를 고르면 상세를 불러옴
  useEffect(() => {
    if (!selectedId) return
    let stale = false
    api.getPatch(selectedId).then(
      (p) => {
        if (!stale) setDetail(p)
      },
      (e) => {
        if (!stale) fail(e, setActionError)
      },
    )
    return () => {
      stale = true
    }
  }, [selectedId, api, fail])

  if (!authed) {
    return (
      <div className={styles.root}>
        <Header />
        <LoginForm onLoggedIn={() => setAuthed(true)} />
      </div>
    )
  }

  const list = lists?.[tab] ?? []
  const skillName = (id: string) => skillNames[id] ?? id

  const done = async (message: string) => {
    setNotice(message)
    select(null)
    await reload()
  }

  const approve = async (interpreterChecked: boolean) => {
    if (!detail) return
    setBusy(true)
    setActionError(null)
    try {
      const r = await api.approve(detail.patchId, { comment: '', interpreterChecked })
      await done(`${r.patchId}을(를) 적용했어요. (${skillName(r.skillId)} ${r.newVersion})`)
    } catch (e) {
      fail(e, setActionError)
    } finally {
      setBusy(false)
    }
  }

  const reject = async (reason: string) => {
    if (!detail) return
    setBusy(true)
    setActionError(null)
    try {
      await api.reject(detail.patchId, reason)
      await done(`${detail.patchId}을(를) 반려했어요.`)
    } catch (e) {
      fail(e, setActionError)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.root}>
      <Header />
      <main className={styles.page}>
        <h2 className={styles.title}>개선 제안</h2>
        <p className={styles.desc}>
          창구 공무원이 보낸 제안을 AI가 Skill 변경안으로 바꿨어요. 시험을 통과한 변경안만 승인할 수 있어요.
        </p>

        {notice && (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <div className={styles.tabs} role="tablist" aria-label="상태">
          {TABS.map((t) => (
            <button
              key={t.status}
              type="button"
              role="tab"
              aria-selected={tab === t.status}
              className={styles.tab}
              onClick={() => {
                setTab(t.status)
                select(null)
              }}
            >
              {t.label} {lists ? lists[t.status].length : ''}
            </button>
          ))}
        </div>

        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">제안</th>
              <th scope="col">Skill</th>
              <th scope="col">상태</th>
              <th scope="col">바뀔 내용</th>
            </tr>
          </thead>
          <tbody>
            {!lists && (
              <tr>
                <td colSpan={4} className={styles.empty}>
                  불러오고 있어요
                </td>
              </tr>
            )}
            {lists && list.length === 0 && (
              <tr>
                <td colSpan={4} className={styles.empty}>
                  이 상태의 제안이 없어요.
                </td>
              </tr>
            )}
            {list.map((p) => (
              <tr key={p.patchId} className={p.patchId === selectedId ? styles.selected : undefined}>
                <td>
                  <button
                    type="button"
                    className={styles.link}
                    aria-current={p.patchId === selectedId ? 'true' : undefined}
                    onClick={() => select(p.patchId)}
                  >
                    {infos[p.patchId]?.text ?? p.patchId}
                  </button>
                </td>
                <td>{skillName(p.skillId)}</td>
                <td>
                  <span className={`${styles.badge} ${styles[p.status]}`}>
                    {TABS.find((t) => t.status === p.status)?.label ?? p.status}
                  </span>
                </td>
                <td>{changeSummary(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {selectedId && !detail && !actionError && <p className={styles.empty}>불러오고 있어요</p>}
        {selectedId && !detail && actionError && (
          <p className={styles.error} role="alert">
            {actionError}
          </p>
        )}
        {detail && (
          <PatchDetail
            key={detail.patchId}
            patch={detail}
            skillName={skillName(detail.skillId)}
            info={infos[detail.patchId] ?? null}
            busy={busy}
            error={actionError}
            onApprove={approve}
            onReject={reject}
          />
        )}
      </main>
    </div>
  )
}

function Header() {
  return (
    <header className={styles.header}>
      <strong>손말 하네스 관리</strong>
      <span className={styles.nav} aria-current="page">
        개선 제안
      </span>
    </header>
  )
}
