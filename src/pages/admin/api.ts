// 관리 웹 REST (frontend-contract.md 8절). fetch만 쓰고, JWT는 메모리에만 둔다.
import type {
  AdminLoginResponse,
  AdminSkillList,
  Patch,
  PatchApproveRequest,
  PatchApproveResponse,
  PatchList,
  PatchStatus,
  RollbackResponse,
} from '../../types/contract'

export class AuthError extends Error {}

let accessToken: string | null = null // 메모리에만. 새로고침하면 다시 로그인
let expiresAt = 0

export const isLoggedIn = () => accessToken !== null && Date.now() < expiresAt
export function logout() {
  accessToken = null
  expiresAt = 0
}

export interface AdminApi {
  listPatches(status: PatchStatus): Promise<PatchList> // total은 전체 개수, items는 첫 페이지
  getPatch(patchId: string): Promise<Patch>
  approve(patchId: string, body: PatchApproveRequest): Promise<PatchApproveResponse>
  reject(patchId: string, reason: string): Promise<void>
  rollback(skillId: string, version: string): Promise<RollbackResponse>
  /** skillId → 이름 (실패하면 빈 객체) */
  skillNames(): Promise<Record<string, string>>
}

// 로그인 실패인데 응답에 message가 없을 때 보여 줄 문구
const LOGIN_FALLBACK: Record<number, string> = {
  401: '아이디나 비밀번호가 맞지 않아요.',
  429: '잠시 후 다시 시도해 주세요.',
}

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}, auth = true): Promise<T> {
  const base = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')
  if (!base) throw new Error('서버 주소(VITE_API_URL)가 설정되지 않았어요.')
  if (auth && !isLoggedIn()) {
    logout()
    throw new AuthError('다시 로그인해 주세요.')
  }
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(auth ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  })
  if (res.status === 401 && auth) {
    logout()
    throw new AuthError('로그인이 끝났어요. 다시 로그인해 주세요.')
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { message?: unknown } | null
    const fallback = (!auth && LOGIN_FALLBACK[res.status]) || `요청에 실패했어요 (HTTP ${res.status})`
    throw new Error(typeof err?.message === 'string' && err.message ? err.message : fallback)
  }
  return (await res.json().catch(() => ({}))) as T
}

export async function login(username: string, password: string): Promise<void> {
  const r = await call<AdminLoginResponse>('/admin/login', { method: 'POST', body: { username, password } }, false)
  accessToken = r.accessToken
  expiresAt = Date.now() + r.expiresIn * 1000
}

export const realApi: AdminApi = {
  listPatches: (status) => call<PatchList>(`/admin/patches?status=${status}`),
  getPatch: (id) => call<Patch>(`/admin/patches/${encodeURIComponent(id)}`),
  approve: (id, body) =>
    call<PatchApproveResponse>(`/admin/patches/${encodeURIComponent(id)}/approve`, { method: 'POST', body }),
  async reject(id, reason) {
    await call(`/admin/patches/${encodeURIComponent(id)}/reject`, { method: 'POST', body: { reason } })
  },
  rollback: (skillId, version) =>
    call<RollbackResponse>(`/admin/skills/${encodeURIComponent(skillId)}/rollback`, { method: 'POST', body: { version } }),
  async skillNames() {
    try {
      const r = await call<AdminSkillList>('/admin/skills')
      return Object.fromEntries(r.items.map((s) => [s.skillId, s.name]))
    } catch (e) {
      if (e instanceof AuthError) throw e
      return {}
    }
  },
}
