// 관리 웹 상단 메뉴
import { NavLink, useLocation } from 'react-router-dom'
import styles from './AdminHeader.module.css'

const MENU = [
  { to: '/admin/patches', label: '개선 제안' },
  { to: '/admin/skills/compose', label: 'Skill 조립' },
  { to: '/admin/skills/chat', label: '대화로 만들기' },
]

export default function AdminHeader() {
  const { search } = useLocation() // ?mock=1 을 메뉴 이동에도 유지
  return (
    <header className={styles.header}>
      <strong>손말 하네스 관리</strong>
      <nav className={styles.nav} aria-label="관리 메뉴">
        {MENU.map((m) => (
          <NavLink key={m.to} to={{ pathname: m.to, search }} className={styles.item}>
            {m.label}
          </NavLink>
        ))}
      </nav>
    </header>
  )
}
