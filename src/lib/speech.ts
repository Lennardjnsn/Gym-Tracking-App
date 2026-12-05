import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Dictation via the browser's speech recognition (Safari/Chrome: "webkitSpeechRecognition").
 * Where it's missing, the keyboard's own mic key still works in every text field.
 */

interface RecResult { isFinal: boolean; 0: { transcript: string } }
interface RecEvent { results: ArrayLike<RecResult> }
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: RecEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionCtor = new () => Recognition

function ctor(): RecognitionCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export const speechSupported = () => typeof window !== 'undefined' && !!ctor()

const ERRORS: Record<string, string> = {
  'not-allowed': 'Mikrofon nicht erlaubt. Erlaube es in den Einstellungen (Safari → Mikrofon) oder nutze die 🎤-Taste der Tastatur.',
  'service-not-allowed': 'Spracheingabe ist hier nicht verfügbar. Nutze die 🎤-Taste der Tastatur.',
  'no-speech': 'Nichts gehört – tippe aufs Mikrofon und sprich einfach los.',
  'audio-capture': 'Kein Mikrofon gefunden.',
  network: 'Spracheingabe braucht gerade Internet.',
}

/**
 * Starts listening; `onText` gets the full text (what was there before + what's said so far).
 * Stops by itself after a short pause, so a single tap is enough.
 */
export function useSpeech(onText: (text: string) => void, silenceMs = 2200) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<Recognition | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const cb = useRef(onText)
  cb.current = onText

  const stop = useCallback(() => {
    window.clearTimeout(timer.current)
    rec.current?.stop()
  }, [])

  const start = useCallback(
    (before = '') => {
      const C = ctor()
      if (!C) return false
      rec.current?.abort()
      setError(null)
      const r = new C()
      r.lang = 'de-DE'
      r.continuous = true
      r.interimResults = true
      const base = before.trim() ? before.trim() + ' ' : ''
      const arm = () => {
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => r.stop(), silenceMs)
      }
      r.onresult = (e) => {
        // rebuild from all results each time – robust against Safari repeating final chunks
        let said = ''
        for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript
        cb.current((base + said.trim()).replace(/\s+/g, ' '))
        arm()
      }
      r.onerror = (e) => {
        if (e.error !== 'aborted') setError(ERRORS[e.error] ?? 'Spracheingabe hat nicht geklappt – versuch es nochmal.')
      }
      r.onend = () => {
        window.clearTimeout(timer.current)
        setListening(false)
        if (rec.current === r) rec.current = null
      }
      rec.current = r
      try {
        r.start()
        setListening(true)
        timer.current = window.setTimeout(() => r.stop(), 8000) // nothing said at all
        return true
      } catch {
        setError('Spracheingabe konnte nicht starten.')
        return false
      }
    },
    [silenceMs],
  )

  useEffect(() => () => rec.current?.abort(), [])
  return { supported: speechSupported(), listening, error, start, stop, clearError: () => setError(null) }
}
