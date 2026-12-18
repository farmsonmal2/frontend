const pad = (n: number) => String(n).padStart(2, '0')

/** epoch ms 또는 ISO 문자열 → "14:01" (기기 현지 시각) */
export function fmtClock(at: number | string): string {
  const d = new Date(at)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 경과 ms → "08:42" (1시간 이상이면 "1:08:42") */
export function fmtElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

/** 개선 제안 패널에서 보여 줄 때 주민번호·계좌번호·전화번호를 가림 */
export function maskSensitive(text: string): string {
  return text
    .replace(/\b(\d{6})[-\s]?([1-4])\d{6}\b/g, '$1-$2******') // 주민등록번호
    .replace(/\b(01\d)[-\s]?\d{3,4}[-\s]?\d{4}\b/g, '$1-****-****') // 휴대전화
    .replace(/\b0\d{1,2}[-\s]\d{3,4}[-\s]\d{4}\b/g, (m) => m.replace(/\d/g, '*')) // 일반 전화
    .replace(/\b\d{2,6}(?:-\d{2,8}){1,3}\b/g, (m) => m.replace(/\d/g, '*')) // 하이픈 계좌번호
    .replace(/\b\d{10,16}\b/g, (m) => '*'.repeat(m.length)) // 숫자만 이어진 계좌번호
}

/** 받침 유무에 따라 을/를 */
export function eulReul(word: string): string {
  const code = word.charCodeAt(word.length - 1)
  const hasBatchim = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0
  return hasBatchim ? '을' : '를'
}
