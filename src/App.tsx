import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Officer from './pages/Officer'
import Tablet from './pages/Tablet'
import Patches from './pages/admin/Patches'
import SkillChat from './pages/admin/SkillChat'
import SkillCompose from './pages/admin/SkillCompose'

// three.js가 태블릿·공무원 화면 묶음에 들어가지 않게 따로 불러옴
const AvatarTest = lazy(() => import('./pages/dev/AvatarTest'))

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/officer" element={<Officer />} />
        <Route path="/tablet" element={<Tablet />} />
        <Route path="/admin/patches" element={<Patches />} />
        <Route path="/admin/skills/compose" element={<SkillCompose />} />
        <Route path="/admin/skills/chat" element={<SkillChat />} />
        <Route
          path="/dev/avatar"
          element={
            <Suspense fallback={null}>
              <AvatarTest />
            </Suspense>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
