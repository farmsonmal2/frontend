import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // 서버 IP는 .env.local에서 읽음. VITE_ 접두사가 없어 브라우저 코드에는 안 들어감
  const env = loadEnv(mode, process.cwd(), '')
  const realtimeHost = env.REALTIME_HOST || 'localhost'

  return {
    plugins: [react(), basicSsl()],
    // src/vendor/device-web의 MediaPipe Worker (module worker)
    worker: { format: 'es' },
    optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
    // 오디오 worklet은 작아도 data: URL로 넣지 않고 파일로 (addModule)
    build: { assetsInlineLimit: (file: string) => (file.endsWith('pcm16-worklet.js') ? false : undefined) },
    server: {
      host: true, // 태블릿 접속용
      https: {},
      // HTTPS 화면에서 http/ws 서버를 부를 수 있게 개발 서버가 대신 넘김
      proxy: {
        // REST와 WS는 백엔드의 한 앱(8080)에서 같이 돎
        '/api': `http://${realtimeHost}:8080`,
        '/ws': { target: `ws://${realtimeHost}:8080`, ws: true },
      },
    },
  }
})
