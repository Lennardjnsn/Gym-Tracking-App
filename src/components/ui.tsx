import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { parentOf } from '../lib/nav'

/** iOS-style large title that collapses into a small, blurred bar once scrolled away. */
export function LargeTitle({ title, action }: { title: string; action?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setCompact(!e.isIntersecting && e.boundingClientRect.top < 60), { rootMargin: '-56px 0px 0px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <>
      <div className={`nav-compact${compact ? ' show' : ''}`} aria-hidden={!compact}>
        <span>{title}</span>
      </div>
      <div className="large-title">
        <h1 ref={ref}>{title}</h1>
        {action}
      </div>
    </>
  )
}

interface TopBarProps {
  title?: string
  /** Back button label; goes to the previous screen (or `backTo` / the parent when there is none). */
  back?: string
  backTo?: string
  left?: ReactNode
  right?: ReactNode
}

export function TopBar({ title, back, backTo, left, right }: TopBarProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const goBack = () => {
    // 'default' = first screen of this app session → there is nothing to go back to
    if (location.key !== 'default') navigate(-1)
    else navigate(backTo ?? parentOf(location.pathname), { replace: true })
  }
  return (
    <header className="topbar">
      <div className="topbar__left">
        {left ??
          (back !== undefined && (
            <button className="topbar__btn" onClick={goBack}>
              <ChevronLeft size={26} strokeWidth={2.2} style={{ marginLeft: -6 }} />
              {back}
            </button>
          ))}
      </div>
      <div className="topbar__title">{title}</div>
      <div className="topbar__right">{right}</div>
    </header>
  )
}

export function Section({
  title,
  aside,
  footer,
  children,
}: {
  title?: ReactNode
  aside?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="section">
      {(title || aside) && (
        <div className="section__header">
          <span>{title}</span>
          {aside}
        </div>
      )}
      {children}
      {footer && <div className="section__footer">{footer}</div>}
    </section>
  )
}

interface RowProps {
  title: ReactNode
  sub?: ReactNode
  value?: ReactNode
  leading?: ReactNode
  trailing?: ReactNode
  chevron?: boolean
  onClick?: () => void
  variant?: 'danger' | 'accent'
}

export function Row({ title, sub, value, leading, trailing, chevron, onClick, variant }: RowProps) {
  const cls = ['row', onClick && 'row--tappable', variant && `row--${variant}`].filter(Boolean).join(' ')
  const content = (
    <>
      {leading}
      <div className="row__main">
        <div className="row__title">{title}</div>
        {sub && <div className="row__sub">{sub}</div>}
      </div>
      {value !== undefined && <span className="row__value">{value}</span>}
      {trailing}
      {chevron && <ChevronRight size={18} className="row__chevron" />}
    </>
  )
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`toggle${on ? ' on' : ''}`}
      onClick={() => onChange(!on)}
    />
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty__icon">{icon}</div>
      <h2>{title}</h2>
      <p>{text}</p>
      {children && <div style={{ marginTop: 20 }}>{children}</div>}
    </div>
  )
}

export function Sheet({
  open,
  onClose,
  title,
  left,
  right,
  children,
}: {
  open: boolean
  onClose: () => void
  title?: string
  left?: ReactNode
  right?: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  const [drag, setDrag] = useState(0)
  const start = useRef<number | null>(null)
  if (!open) return null
  // swipe the grabber/header down to close
  const onTouchStart = (e: React.TouchEvent) => (start.current = e.touches[0].clientY)
  const onTouchMove = (e: React.TouchEvent) => start.current !== null && setDrag(Math.max(0, e.touches[0].clientY - start.current))
  const onTouchEnd = () => {
    if (drag > 90) onClose()
    setDrag(0)
    start.current = null
  }
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
      >
        <div className="sheet__drag" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
          <div className="sheet__grabber" />
          {(title || left || right) && (
            <div className="sheet__header">
              <div style={{ minWidth: 60 }}>
                {left ?? (
                  <button className="sheet__close" aria-label="Schließen" onClick={onClose}>
                    <X size={18} strokeWidth={2.5} />
                  </button>
                )}
              </div>
              <div className="sheet__title">{title}</div>
              <div style={{ minWidth: 60, textAlign: 'right' }}>{right}</div>
            </div>
          )}
        </div>
        {children}
      </div>
    </div>
  )
}

export interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel: string
  destructive?: boolean
}

export function ConfirmSheet({
  options,
  onConfirm,
  onCancel,
}: {
  options: ConfirmOptions | null
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Sheet open={!!options} onClose={onCancel}>
      {options && (
        <div className="stack" style={{ paddingTop: 8 }}>
          <div style={{ textAlign: 'center', padding: '4px 8px 8px' }}>
            <div style={{ fontWeight: 600, fontSize: 17 }}>{options.title}</div>
            {options.message && <div className="hint" style={{ marginTop: 6, fontSize: 14 }}>{options.message}</div>}
          </div>
          <button
            className={`btn btn--block ${options.destructive ? 'btn--danger' : 'btn--primary'}`}
            onClick={onConfirm}
          >
            {options.confirmLabel}
          </button>
          <button className="btn btn--block" onClick={onCancel}>
            Abbrechen
          </button>
        </div>
      )}
    </Sheet>
  )
}
