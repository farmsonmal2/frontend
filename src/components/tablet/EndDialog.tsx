import { useEffect, useRef } from 'react'
import styles from './EndDialog.module.css'

export default function EndDialog({
  open,
  onEnd,
  onCancel,
}: {
  open: boolean
  onEnd: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="end-title" onCancel={onCancel}>
      <h2 id="end-title" className={styles.title}>
        상담을 끝낼까요?
      </h2>
      <div className={styles.actions}>
        <button type="button" className={styles.end} onClick={onEnd}>
          끝내기
        </button>
        <button type="button" className={styles.keep} onClick={onCancel} autoFocus>
          계속하기
        </button>
      </div>
    </dialog>
  )
}
