import { Trash2 } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'

const ACTION_WIDTH = 88

/** iOS-style: swipe a row to the left to reveal a delete button. */
export function SwipeToDelete({ children, onDelete }: { children: ReactNode; onDelete: () => void }) {
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; y: number; base: number; locked: 'x' | 'y' | null } | null>(null)

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    start.current = { x: t.clientX, y: t.clientY, base: offset, locked: null }
  }
  const onTouchMove = (e: React.TouchEvent) => {
    const s = start.current
    if (!s) return
    const t = e.touches[0]
    const dx = t.clientX - s.x
    const dy = t.clientY - s.y
    if (!s.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      s.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
    }
    if (s.locked !== 'x') return
    setDragging(true)
    setOffset(Math.min(0, Math.max(-ACTION_WIDTH * 1.4, s.base + dx)))
  }
  const onTouchEnd = () => {
    const s = start.current
    start.current = null
    setDragging(false)
    if (!s || s.locked !== 'x') return
    setOffset((o) => (o < -ACTION_WIDTH / 2 ? -ACTION_WIDTH : 0))
  }

  return (
    <div className="swipe">
      <button
        className="swipe__action"
        style={{ width: ACTION_WIDTH, opacity: offset < 0 ? 1 : 0 }}
        aria-label="Löschen"
        tabIndex={offset < 0 ? 0 : -1}
        onClick={() => {
          setOffset(0)
          onDelete()
        }}
      >
        <Trash2 size={18} />
        Löschen
      </button>
      <div
        className="swipe__content"
        style={{ transform: `translateX(${offset}px)`, transition: dragging ? 'none' : 'transform 0.2s ease' }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onClickCapture={(e) => {
          // a tap on an opened row closes it instead of triggering the cell
          if (offset !== 0) {
            e.stopPropagation()
            e.preventDefault()
            setOffset(0)
          }
        }}
      >
        {children}
      </div>
    </div>
  )
}
