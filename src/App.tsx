import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Officer from './pages/Officer'
import Tablet from './pages/Tablet'
import Patches from './pages/admin/Patches'
import SkillChat from './pages/admin/SkillChat'
import SkillCompose from './pages/admin/SkillCompose'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/officer" element={<Officer />} />
        <Route path="/tablet" element={<Tablet />} />
        <Route path="/admin/patches" element={<Patches />} />
        <Route path="/admin/skills/compose" element={<SkillCompose />} />
        <Route path="/admin/skills/chat" element={<SkillChat />} />
      </Routes>
    </BrowserRouter>
  )
}
