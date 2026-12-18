// 웹캠 미리보기 + 손 좌표 점. 거울 반전은 화면(CSS)만, 전송 좌표는 원본
import { useEffect, useRef, type ReactNode } from 'react'
import { onKpFrame, startWebcam, stopKpInput, useKpInput } from './kpInput'
import styles from './CameraView.module.css'

const DOT = 6 // 영상 1280px 기준 점 반지름

// children: 버튼 오른쪽에 붙는 인식 상태. 켜져 있을 때만 영상을 크게
export default function CameraView({ children }: { children?: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const mode = useKpInput((s) => s.mode)
  const error = useKpInput((s) => s.error)

  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    const off = onKpFrame((f) => {
      if (f && (el.width !== f.frameW || el.height !== f.frameH)) {
        el.width = f.frameW
        el.height = f.frameH
      }
      ctx.clearRect(0, 0, el.width, el.height)
      if (!f) return
      ctx.fillStyle = '#6fcfb0'
      for (const hand of [f.lh, f.rh]) {
        for (let i = 0; hand && i < hand.length; i += 3) {
          ctx.beginPath()
          ctx.arc(hand[i] * el.width, hand[i + 1] * el.height, DOT, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    })
    // 상담이 끝나거나 화면을 나가면 카메라를 끔
    return () => {
      stopKpInput()
      off()
    }
  }, [])

  const on = mode !== 'off'
  return (
    <div className={styles.root}>
      <div className={`${styles.view} ${on ? styles.big : ''}`}>
        <video ref={video} className={styles.layer} muted playsInline aria-label="웹캠 미리보기" />
        <canvas ref={canvas} className={styles.layer} width={1280} height={720} aria-hidden="true" />
        <span className={styles.tag}>
          {mode === 'off' && '웹캠이 꺼져 있어요'}
          {mode === 'loading' && '인식 모델을 불러오는 중이에요'}
          {mode === 'webcam' && '키포인트만 전송 중'}
          {mode === 'replay' && '녹화 재생 중'}
        </span>
      </div>
      <div className={styles.bar}>
        <button type="button" className={styles.btn} onClick={() => (on ? stopKpInput() : void startWebcam(video.current!))}>
          {on ? '정지' : '웹캠 시작'}
        </button>
        {children}
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
