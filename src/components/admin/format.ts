// 받은 시각(ISO 8601) → "12월 18일 14:12". 없거나 읽을 수 없으면 undefined
export function fmtReceived(iso?: string): string | undefined {
  if (!iso) return undefined
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return undefined
  return d.toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}
