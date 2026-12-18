// kp.frame 입력(웹캠 / 녹화 재생) 제어. 한 번에 한 입력만 켜고, 상담 중일 때만 서버로 보냄
import { create } from 'zustand'
import { useSessionStore } from '../../store/session'
import type { KpFrame, KeypointSource } from '../../types/contract'
import { createReplaySource } from '../../vendor/device-web/replay'
import type { KpRecording } from '../../vendor/device-web/types'
import { createWebcamSource } from '../../vendor/device-web/webcam'
import { send } from '../../ws/socket'

export type KpMode = 'off' | 'loading' | 'webcam' | 'replay'
export const useKpInput = create<{ mode: KpMode; error: string | null }>(() => ({ mode: 'off', error: null }))

const TAIL_MS = 1500 // 서버는 손 없는 상태가 1초 이어져야 문장을 끝냄
const TAIL_FPS = 30

// 점 겹쳐 그리기용. 프레임마다 React를 다시 그리지 않게 콜백 하나만 둠
let draw: (f: KpFrame | null) => void = () => {}
export function onKpFrame(fn: (f: KpFrame | null) => void) {
  draw = fn
  return () => {
    draw = () => {}
  }
}

let source: KeypointSource | null = null
let generation = 0 // stop()이나 새 입력마다 증가. 늦게 끝난 시작을 버리는 데 씀
let starting: Promise<unknown> = Promise.resolve()

function emit(frame: KpFrame) {
  const s = useSessionStore.getState()
  if (s.sessionId && s.phase !== 'ended') send('kp.frame', frame)
  draw(frame)
}

export function stopKpInput() {
  generation++
  source?.stop()
  source = null
  draw(null)
  useKpInput.setState({ mode: 'off' })
}

export async function startWebcam(video: HTMLVideoElement) {
  stopKpInput()
  const mine = generation
  useKpInput.setState({ mode: 'loading', error: null })
  // 앞의 시작이 아직 안 끝났으면 기다림 (같은 <video>를 두 입력이 잡지 않게)
  await starting
  if (mine !== generation) return
  const cam = createWebcamSource(video)
  source = cam
  const run = cam.start((f) => mine === generation && emit(f))
  starting = run.catch(() => {})
  try {
    await run
    // 불러오는 중에 정지했으면 모듈이 뒤늦게 켜지므로 다시 끔
    if (mine !== generation) return cam.stop()
    useKpInput.setState({ mode: 'webcam' })
  } catch (e) {
    cam.stop()
    console.warn('[kp] 웹캠 시작 실패', e)
    if (mine !== generation) return
    source = null
    useKpInput.setState({
      mode: 'off',
      error: '웹캠 인식을 시작하지 못했어요. 카메라 권한과 모델 파일(npm run mediapipe)을 확인해 주세요.',
    })
  }
}

// 녹화 끝에 손 없는 프레임을 덧붙여 서버가 문장을 끝내게 함
function withTail(rec: KpRecording): KpRecording {
  const last = rec.frames[rec.frames.length - 1]
  const tail = Array.from({ length: Math.ceil((TAIL_MS * TAIL_FPS) / 1000) }, (_, i) => {
    const frame = { ...last, handsVisible: false, captureTs: last.captureTs + Math.round(((i + 1) * 1000) / TAIL_FPS) }
    delete frame.lh
    delete frame.rh
    return frame
  })
  return { ...rec, frames: [...rec.frames, ...tail] }
}

export function startReplay(recording: KpRecording) {
  stopKpInput()
  const mine = generation
  source = createReplaySource(withTail(recording), { onEnd: () => mine === generation && stopKpInput() })
  useKpInput.setState({ mode: 'replay', error: null })
  void source.start(emit)
}
