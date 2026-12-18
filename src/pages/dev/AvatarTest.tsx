// /dev/avatar: 키포인트 파일을 골라 3D 아바타로 확인. 같은 단어의 원본 녹화와 정제본을 바꿔 가며 비교
// 원본은 public에 둔 복사본을 씀 (../backend/skills/welfare-center/eval/recordings와 같은 파일)
import { useEffect, useState } from 'react'
import AvatarView from '../../components/tablet/avatar/AvatarView'
import { loadRecording, type KpRecording } from '../../components/tablet/avatar/kp'
import styles from './AvatarTest.module.css'

const BASE = '/media/kp/welfare-center/'
const DICT = '__P00__' // 녹화 없이 사전 설명만 보고 만든 파일
const SPEEDS = [0.5, 1]
const CLEAN = '__clean'

interface Entry {
  gloss: string
  original: string
  clean?: string
}

export default function AvatarTest() {
  const [entries, setEntries] = useState<Entry[]>([])
  const [gloss, setGloss] = useState<string | null>(null)
  const [wantClean, setWantClean] = useState(true)
  const [recordings, setRecordings] = useState<KpRecording[]>([])
  const [shown, setShown] = useState('') // 지금 화면의 파일 이름
  const [error, setError] = useState<string | null>(null)
  const [loop, setLoop] = useState(true)
  const [run, setRun] = useState(0)
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    fetch(`${BASE}index.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`index.json: HTTP ${res.status}`)
        return res.json() as Promise<Record<string, string>>
      })
      .then((index) => {
        const list = Object.entries(index).map(([g, name]) => ({
          gloss: g,
          original: name.replace(CLEAN, ''),
          clean: name.includes(CLEAN) ? name : undefined,
        }))
        setEntries(list)
        setGloss(list[0]?.gloss ?? null)
      })
      .catch((e: unknown) => setError(String(e)))
  }, [])

  const entry = entries.find((e) => e.gloss === gloss)
  const file = entry && ((wantClean && entry.clean) || entry.original)

  useEffect(() => {
    if (!file) return
    let stale = false // 빠르게 바꿔 눌렀을 때 늦게 온 파일은 버림
    loadRecording(BASE + encodeURIComponent(file)).then(
      (rec) => {
        if (stale) return
        setRecordings([rec])
        setShown(file)
        setError(null)
      },
      (e: unknown) => {
        if (stale) return
        setRecordings([])
        setShown('')
        setError(String(e))
      },
    )
    return () => {
      stale = true
    }
  }, [file])

  const toggle = (label: string, pressed: boolean, onClick: () => void, disabled = false) => (
    <button key={label} type="button" aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {label}
    </button>
  )
  const words = (list: Entry[]) => list.map((e) => toggle(e.gloss, e.gloss === gloss, () => setGloss(e.gloss)))
  const recorded = entries.filter((e) => !e.original.includes(DICT))
  const fromDict = entries.filter((e) => e.original.includes(DICT))
  const isClean = !!entry?.clean && wantClean

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>3D 아바타 테스트</h1>
      <div className={styles.actions} role="group" aria-label="녹화 단어">
        <span>녹화</span>
        {words(recorded)}
      </div>
      <div className={styles.actions} role="group" aria-label="사전 기반 단어">
        <span>사전 기반 (녹화 검증 없음)</span>
        {words(fromDict)}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className={styles.stage}>
        <AvatarView recordings={recordings} loop={loop} run={run} speed={speed} />
      </div>
      <p className={styles.file} role="status">
        {shown}
      </p>
      <div className={styles.actions}>
        {toggle('원본', !isClean, () => setWantClean(false), entry?.original.includes(DICT))}
        {toggle('정제본', isClean, () => setWantClean(true), !entry?.clean)}
        {toggle('처음부터 재생', false, () => setRun((r) => r + 1))}
        {toggle(loop ? '반복 재생 켜짐' : '반복 재생 꺼짐', loop, () => setLoop((v) => !v))}
        {SPEEDS.map((v) => toggle(`${v}×`, speed === v, () => setSpeed(v)))}
      </div>
    </main>
  )
}
