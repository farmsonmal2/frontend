import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// StrictMode는 쓰지 않음 (WS 이중 연결 방지)
createRoot(document.getElementById('root')!).render(<App />)
