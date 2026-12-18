// gloss → 키포인트 파일 (public/media/kp/welfare-center/index.json)
import { loadRecording, type KpRecording } from './kp'

const BASE = '/media/kp/welfare-center/'

export interface Library {
  has: (gloss: string) => boolean
  peek: (gloss: string) => KpRecording | undefined // 이미 받아 둔 것
  load: (gloss: string) => Promise<KpRecording | null> // 못 받으면 null
}

export async function openLibrary(): Promise<Library> {
  const res = await fetch(`${BASE}index.json`)
  if (!res.ok) throw new Error(`index.json: HTTP ${res.status}`)
  const index = new Map(Object.entries((await res.json()) as Record<string, string>))
  const loading = new Map<string, Promise<KpRecording | null>>()
  const loaded = new Map<string, KpRecording>()
  return {
    has: (gloss) => index.has(gloss),
    peek: (gloss) => loaded.get(gloss),
    load(gloss) {
      let p = loading.get(gloss)
      if (!p) {
        p = loadRecording(BASE + encodeURIComponent(index.get(gloss)!)).then(
          (rec) => {
            loaded.set(gloss, rec)
            return rec
          },
          () => {
            loading.delete(gloss) // 다음에 다시 시도
            return null
          },
        )
        loading.set(gloss, p)
      }
      return p
    },
  }
}
