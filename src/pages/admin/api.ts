// 관리 웹 REST (frontend-contract.md 8절). fetch만 쓰고, JWT는 메모리에만 둔다.
import type {
  AdminLoginResponse,
  AdminSkillList,
  Patch,
  PatchApproveRequest,
  PatchApproveResponse,
  PatchStatus,
} from '../../types/contract'

export class AuthError extends Error {}

let accessToken: string | null = null // 메모리에만. 새로고침하면 다시 로그인
let expiresAt = 0

export const isLoggedIn = () => accessToken !== null && Date.now() < expiresAt
export function logout() {
  accessToken = null
  expiresAt = 0
}

/** 제안 원문처럼 Patch 응답에 없는 화면용 정보 (mock만 채움) */
export interface FeedbackInfo {
  text: string
  context?: string
}

export interface AdminApi {
  listPatches(status: PatchStatus): Promise<Patch[]>
  getPatch(patchId: string): Promise<Patch>
  approve(patchId: string, body: PatchApproveRequest): Promise<PatchApproveResponse>
  reject(patchId: string, reason: string): Promise<void>
  /** skillId → 이름 (실패하면 빈 객체) */
  skillNames(): Promise<Record<string, string>>
  feedbackInfo(patch: Patch): Promise<FeedbackInfo | null>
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
    throw new Error(typeof err?.message === 'string' ? err.message : `요청에 실패했어요 (HTTP ${res.status})`)
  }
  return (await res.json().catch(() => ({}))) as T
}

export async function login(username: string, password: string): Promise<void> {
  const r = await call<AdminLoginResponse>('/admin/login', { method: 'POST', body: { username, password } }, false)
  accessToken = r.accessToken
  expiresAt = Date.now() + r.expiresIn * 1000
}

export const realApi: AdminApi = {
  async listPatches(status) {
    const r = await call<Patch[] | { items?: Patch[] }>(`/admin/patches?status=${status}`)
    return Array.isArray(r) ? r : (r.items ?? [])
  },
  getPatch: (id) => call<Patch>(`/admin/patches/${encodeURIComponent(id)}`),
  approve: (id, body) =>
    call<PatchApproveResponse>(`/admin/patches/${encodeURIComponent(id)}/approve`, { method: 'POST', body }),
  async reject(id, reason) {
    await call(`/admin/patches/${encodeURIComponent(id)}/reject`, { method: 'POST', body: { reason } })
  },
  async skillNames() {
    try {
      const r = await call<AdminSkillList>('/admin/skills')
      return Object.fromEntries(r.items.map((s) => [s.skillId, s.name]))
    } catch (e) {
      if (e instanceof AuthError) throw e
      return {}
    }
  },
  // 계약서 Patch에는 제안 원문이 없음
  feedbackInfo: async () => null,
}
