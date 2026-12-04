import { Minus, Plus, X } from 'lucide-react'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { formatDuration } from '../lib/format'

interface RestState {
  endsAt: number
  totalSec: number
  label?: string
}

interface RestApi {
  state: RestState | null
  start: (sec: number, label?: string) => void
  adjust: (deltaSec: number) => void
  stop: () => void
}

const STORAGE_KEY = 'setlist-rest'
const RestContext = createContext<RestApi | null>(null)

// ───────────── Sound ─────────────
// iOS only allows audio after a user gesture; the ✓ tap that starts the timer unlocks it.
let audioCtx: AudioContext | null = null
let scheduled: OscillatorNode[] = []

function unlockAudio() {
  try {
    audioCtx ??= new AudioContext()
    if (audioCtx.state === 'suspended') void audioCtx.resume()
  } catch {
    audioCtx = null
  }
}

function cancelBeeps() {
  scheduled.forEach((o) => {
    try {
      o.stop()
    } catch {
      /* already stopped */
    }
  })
  scheduled = []
}

/** Schedules three short beeps at the end of the rest (works even if the UI thread is busy). */
function scheduleBeeps(inSec: number) {
  cancelBeeps()
  if (!audioCtx || inSec < 0) return
  const t0 = audioCtx.currentTime + inSec
  ;[0, 0.25, 0.5].forEach((offset, i) => {
    const osc = audioCtx!.createOscillator()
    const gain = audioCtx!.createGain()
    osc.frequency.value = i === 2 ? 1320 : 880
    gain.gain.setValueAtTime(0.0001, t0 + offset)
    gain.gain.exponentialRampToValueAtTime(0.4, t0 + offset + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.18)
    osc.connect(gain).connect(audioCtx!.destination)
    osc.start(t0 + offset)
    osc.stop(t0 + offset + 0.2)
    scheduled.push(osc)
  })
}

function load(): RestState | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as RestState | null
    return s && s.endsAt > Date.now() - 5000 ? s : null
  } catch {
    return null
  }
}

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RestState | null>(load)

  useEffect(() => {
    if (state) localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    else localStorage.removeItem(STORAGE_KEY)
  }, [state])

  const start = useCallback((sec: number, label?: string) => {
    if (sec <= 0) return
    unlockAudio()
    scheduleBeeps(sec)
    setState({ endsAt: Date.now() + sec * 1000, totalSec: sec, label })
  }, [])

  const adjust = useCallback((delta: number) => {
    setState((s) => {
      if (!s) return s
      const endsAt = Math.max(Date.now() + 1000, s.endsAt + delta * 1000)
      scheduleBeeps((endsAt - Date.now()) / 1000)
      return { ...s, endsAt, totalSec: Math.max(1, s.totalSec + delta) }
    })
  }, [])

  const stop = useCallback(() => {
    cancelBeeps()
    setState(null)
  }, [])

  return <RestContext.Provider value={{ state, start, adjust, stop }}>{children}</RestContext.Provider>
}

export function useRestTimer(): RestApi {
  const ctx = useContext(RestContext)
  if (!ctx) throw new Error('useRestTimer outside provider')
  return ctx
}

function useNow(active: boolean, intervalMs = 250) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    const t = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(t)
  }, [active, intervalMs])
  return now
}

/** Floating rest-timer bar shown at the bottom of the workout screen. */
export function RestTimerBar() {
  const { state, adjust, stop } = useRestTimer()
  const now = useNow(!!state)
  const finishedHandled = useRef(false)

  // clamp: `now` can be a few ms stale right after starting
  const remaining = state ? Math.min(state.totalSec, Math.ceil((state.endsAt - now) / 1000)) : 0
  const finished = !!state && remaining <= 0

  useEffect(() => {
    if (!state) {
      finishedHandled.current = false
      return
    }
    if (finished && !finishedHandled.current) {
      finishedHandled.current = true
      navigator.vibrate?.([200, 100, 200])
      const t = window.setTimeout(stop, 4000)
      return () => window.clearTimeout(t)
    }
    if (!finished) finishedHandled.current = false
  }, [finished, state, stop])

  if (!state) return null
  const progress = Math.min(1, Math.max(0, 1 - (state.endsAt - now) / (state.totalSec * 1000)))

  return (
    <div className={`rest-bar${finished ? ' rest-bar--done' : ''}`} role="timer" aria-live="polite">
      <div className="rest-bar__progress" style={{ transform: `scaleX(${progress})` }} />
      <button className="rest-bar__btn" aria-label="15 Sekunden weniger" onClick={() => adjust(-15)} disabled={finished}>
        <Minus size={18} />
        15
      </button>
      <div className="rest-bar__center">
        <div className="rest-bar__time">{finished ? 'Los geht’s!' : formatDuration(remaining)}</div>
        <div className="rest-bar__label">{finished ? 'Pause vorbei' : (state.label ?? 'Pause')}</div>
      </div>
      <button className="rest-bar__btn" aria-label="15 Sekunden mehr" onClick={() => adjust(15)} disabled={finished}>
        <Plus size={18} />
        15
      </button>
      <button className="rest-bar__close" aria-label="Pause beenden" onClick={stop}>
        <X size={18} />
      </button>
    </div>
  )
}

export { useNow }
