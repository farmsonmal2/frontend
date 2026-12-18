// 개발용: 웹캠 대신 실제 녹화(P01 원본)를 원래 속도로 kp.frame으로 보냄
import { useEffect, useState } from 'react'
import type { KpRecording } from '../../vendor/device-web/types'
import { startReplay, stopKpInput, useKpInput } from './kpInput'
import styles from './TestPanel.module.css'

const BASE = '/media/kp/welfare-center/'

export default function ReplayControl({ active }: { active: boolean }) {
  const [files, setFiles] = useState<[gloss: string, file: string][]>([])
  const [file, setFile] = useState('')
  const [failed, setFailed] = useState(false)
  const replaying = useKpInput((s) => s.mode === 'replay')

  useEffect(() => {
    fetch(`${BASE}index.json`)
      .then((res) => res.json() as Promise<Record<string, string>>)
      .then((index) => {
        // 손으로 만든 동작(정제본·사전 기반)은 인식 시험에 안 맞아 실제 녹화 원본만
        const list = Object.entries(index)
          .filter(([, name]) => name.includes('__P01__'))
          .map(([gloss, name]): [string, string] => [gloss, name.replace('__clean', '')])
        setFiles(list)
        setFile(list[0]?.[1] ?? '')
      })
      .catch(() => setFailed(true))
  }, [])

  const play = async () => {
    try {
      const res = await fetch(BASE + encodeURIComponent(file))
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      startReplay((await res.json()) as KpRecording)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }

  return (
    <div className={styles.row}>
      <select className={styles.input} value={file} onChange={(e) => setFile(e.target.value)} aria-label="재생할 녹화">
        {files.map(([gloss, name]) => (
          <option key={name} value={name}>
            {gloss}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={styles.btn}
        disabled={!replaying && (!active || !file)}
        onClick={() => (replaying ? stopKpInput() : void play())}
      >
        {replaying ? '재생 정지' : '녹화 재생'}
      </button>
      {failed && <span role="alert">녹화 파일을 읽지 못했어요.</span>}
    </div>
  )
}
