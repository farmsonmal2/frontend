// 수어 영상이 들어오기 전 자리표시 (SignPlayer가 생기면 교체)
export default function AvatarPlaceholder({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 150" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
      <rect width="200" height="150" fill="#CFD6CD" />
      <g stroke="#9AA59C" strokeWidth="9" strokeLinecap="round">
        <line x1="62" y1="118" x2="42" y2="76" />
        <line x1="138" y1="118" x2="158" y2="76" />
      </g>
      <circle cx="40" cy="72" r="9" fill="#9AA59C" />
      <circle cx="160" cy="72" r="9" fill="#9AA59C" />
      <circle cx="100" cy="52" r="20" fill="#9AA59C" />
      <path d="M58 150 C58 104 142 104 142 150 Z" fill="#818B83" />
    </svg>
  )
}
