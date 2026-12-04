import { Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatDuration } from '../lib/format'
import { useNow } from './RestTimer'
import { Sheet } from './ui'

export interface StopwatchTarget {
  title: string
  subtitle?: string
  /** Last time's duration, shown as goal */
  target?: number
}

interface Props {
  target: StopwatchTarget | null
  onClose: () => void
  onDone: (seconds: number) => void
  onManual: () => void
}

/** Stopwatch for timed sets (plank, wall sit, farmer's walk …). */
export function Stopwatch({ target, onClose, onDone, onManual }: Props) {
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [accumulated, setAccumulated] = useState(0)
  const running = startedAt !== null
  const now = useNow(running, 200)

  useEffect(() => {
    if (target) {
      setStartedAt(null)
      setAccumulated(0)
    }
  }, [target])

  if (!target) return <Sheet open={false} onClose={onClose}>{null}</Sheet>

  const elapsedMs = accumulated + (running ? now - startedAt : 0)
  const seconds = Math.floor(elapsedMs / 1000)
  const reached = target.target !== undefined && seconds >= target.target

  const toggle = () => {
    if (running) {
      setAccumulated(elapsedMs)
      setStartedAt(null)
    } else {
      setStartedAt(Date.now())
    }
  }

  const close = () => {
    // never lose a measured time by accidentally closing the sheet
    if (seconds > 0) onDone(seconds)
    else onClose()
  }

  return (
    <Sheet open onClose={close}>
      <div className="numpad">
        <div className="numpad__head">
          <div className="numpad__title">{target.title}</div>
          <div className="numpad__sub">
            {target.subtitle}
            {target.target !== undefined && ` · Zuletzt ${formatDuration(target.target)}`}
          </div>
        </div>

        <div className={`stopwatch__time${reached ? ' stopwatch__time--reached' : ''}`}>{formatDuration(seconds)}</div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          <button
            className="stopwatch__btn"
            aria-label="Zurücksetzen"
            disabled={running || elapsedMs === 0}
            onClick={() => setAccumulated(0)}
          >
            <RotateCcw size={26} />
          </button>
          <button className={`stopwatch__btn stopwatch__btn--main${running ? ' running' : ''}`} onClick={toggle}>
            {running ? <Pause size={34} fill="currentColor" /> : <Play size={34} fill="currentColor" />}
          </button>
          <div style={{ width: 64 }} />
        </div>

        <button className="btn btn--primary btn--block" disabled={seconds === 0} onClick={() => onDone(seconds)}>
          Zeit übernehmen
        </button>
        <button className="btn btn--block" style={{ background: 'none', color: 'var(--accent)' }} onClick={onManual}>
          Zeit manuell eingeben
        </button>
      </div>
    </Sheet>
  )
}
