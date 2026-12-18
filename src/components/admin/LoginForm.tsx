import { useState } from 'react'
import { login } from '../../pages/admin/api'
import styles from './LoginForm.module.css'

export default function LoginForm({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          await login(username, password)
          onLoggedIn()
        } catch (err) {
          setError(err instanceof Error ? err.message : '로그인하지 못했어요.')
        } finally {
          setBusy(false)
        }
      }}
    >
      <h2 className={styles.title}>관리자 로그인</h2>
      <label htmlFor="admin-user">아이디</label>
      <input
        id="admin-user"
        value={username}
        autoComplete="username"
        onChange={(e) => setUsername(e.target.value)}
      />
      <label htmlFor="admin-pass">비밀번호</label>
      <input
        id="admin-pass"
        type="password"
        value={password}
        autoComplete="current-password"
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit" disabled={busy || !username || !password}>
        로그인
      </button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
