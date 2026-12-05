import { Delete, Minus, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FieldKey } from '../lib/fields'
import { formatDuration, formatNumber } from '../lib/format'
import { Sheet } from './ui'

export interface NumberPadTarget {
  field: FieldKey
  title: string
  subtitle?: string
  value: number | undefined
  /** "Last time" value, used when stepping from an empty field */
  placeholder: number | undefined
  /** Step for the ± buttons in the field's display unit (kg, reps, s, km) */
  step: number
  /** Label of the primary button: "Weiter" moves on to the next field */
  nextLabel: string
}

interface Props {
  target: NumberPadTarget | null
  onClose: () => void
  /** value in storage units (kg, reps, seconds, meters) */
  onCommit: (value: number | undefined) => void
}

// Conversions between storage units and what is typed.
const toDisplay = (field: FieldKey, v: number | undefined) =>
  v === undefined ? undefined : field === 'distanceM' ? v / 1000 : v
const fromDisplay = (field: FieldKey, v: number | undefined) =>
  v === undefined ? undefined : field === 'distanceM' ? Math.round(v * 1000) : v

function secondsToDigits(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const str = h > 0 ? `${h}${String(m).padStart(2, '0')}${String(s).padStart(2, '0')}` : `${m}${String(s).padStart(2, '0')}`
  return str.replace(/^0+/, '')
}

/** Digits are filled from the right like a microwave: "130" → 1:30 */
function digitsToSeconds(d: string): number {
  const p = d.padStart(6, '0')
  return Number(p.slice(0, 2)) * 3600 + Number(p.slice(2, 4)) * 60 + Number(p.slice(4, 6))
}

function textToNumber(field: FieldKey, text: string): number | undefined {
  if (text === '') return undefined
  if (field === 'durationSec') return digitsToSeconds(text)
  const n = Number(text.replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

function numberToText(field: FieldKey, n: number | undefined): string {
  if (n === undefined) return ''
  if (field === 'durationSec') return secondsToDigits(Math.round(n))
  return formatNumber(n).replace(/\./g, '')
}

export function NumberPad({ target, onClose, onCommit }: Props) {
  const [text, setText] = useState('')
  const [fresh, setFresh] = useState(true)

  useEffect(() => {
    if (target) {
      setText(numberToText(target.field, toDisplay(target.field, target.value)))
      setFresh(true)
    }
  }, [target])

  if (!target) return <Sheet open={false} onClose={onClose}>{null}</Sheet>

  const { field } = target
  const decimals = field === 'weightKg' || field === 'distanceM'
  const placeholderDisplay = toDisplay(field, target.placeholder)

  const press = (key: string) => {
    let base = fresh ? '' : text
    setFresh(false)
    if (key === ',') {
      if (!decimals || base.includes(',')) return
      base = base === '' ? '0' : base
      return setText(base + ',')
    }
    if (field === 'durationSec' && base.length >= 6) return
    if (field === 'reps' && base.length >= 3) return
    if (decimals) {
      const [int, frac] = base.split(',')
      if (frac !== undefined && frac.length >= 2) return
      if (frac === undefined && int.length >= 4) return
    }
    setText(base === '0' ? key : base + key)
  }

  const backspace = () => {
    setFresh(false)
    setText((t) => t.slice(0, -1))
  }

  const step = (dir: 1 | -1) => {
    setFresh(false)
    const current = textToNumber(field, text) ?? placeholderDisplay ?? 0
    let next = Math.max(0, current + dir * target.step)
    if (decimals) next = Math.round(next * 100) / 100
    setText(numberToText(field, next))
  }

  const commit = () => {
    const n = textToNumber(field, text)
    onCommit(fromDisplay(field, n))
  }

  const value = textToNumber(field, text)
  const display =
    text === ''
      ? null
      : field === 'durationSec'
        ? formatDuration(value ?? 0)
        : text
  const placeholderText =
    placeholderDisplay === undefined
      ? '0'
      : field === 'durationSec'
        ? formatDuration(placeholderDisplay)
        : formatNumber(placeholderDisplay)

  const stepLabel = field === 'durationSec' ? `${target.step} s` : formatNumber(target.step)

  return (
    <Sheet open onClose={() => (commit(), onClose())}>
      <div className="numpad">
        <div className="numpad__head">
          <div className="numpad__title">{target.title}</div>
          {target.subtitle && <div className="numpad__sub">{target.subtitle}</div>}
        </div>

        <div className="numpad__display-row">
          <button className="numpad__step" onClick={() => step(-1)} aria-label={`minus ${stepLabel}`}>
            <Minus size={18} />
            {stepLabel}
          </button>
          <div className={`numpad__display${fresh ? ' numpad__display--fresh' : ''}`}>
            {display ?? <span className="numpad__placeholder">{placeholderText}</span>}
          </div>
          <button className="numpad__step" onClick={() => step(1)} aria-label={`plus ${stepLabel}`}>
            <Plus size={18} />
            {stepLabel}
          </button>
        </div>

        <div className="numpad__keys">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
            <button key={k} className="numpad__key" onClick={() => press(k)}>
              {k}
            </button>
          ))}
          <button className="numpad__key numpad__key--muted" onClick={() => press(',')} disabled={!decimals}>
            {decimals ? ',' : ''}
          </button>
          <button className="numpad__key" onClick={() => press('0')}>
            0
          </button>
          <button className="numpad__key numpad__key--muted" onClick={backspace} aria-label="Löschen">
            <Delete size={22} />
          </button>
        </div>

        <button
          className="btn btn--primary btn--block"
          onClick={() => {
            // "Weiter" without typing accepts the grey suggestion (last time / target)
            const n = textToNumber(field, text)
            onCommit(n !== undefined ? fromDisplay(field, n) : target.placeholder)
          }}
        >
          {target.nextLabel}
        </button>
      </div>
    </Sheet>
  )
}
