const kgFormatter = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })

/** 62.5 → "62,5" */
export function formatNumber(n: number | undefined): string {
  return n === undefined || Number.isNaN(n) ? '' : kgFormatter.format(n)
}

export function formatKg(n: number | undefined): string {
  return n === undefined ? '–' : `${formatNumber(n)} kg`
}

/** Accepts "62,5" or "62.5"; returns undefined for empty / invalid input. */
export function parseDecimal(input: string): number | undefined {
  const s = input.trim().replace(',', '.')
  if (s === '') return undefined
  const n = Number(s)
  return Number.isFinite(n) ? n : undefined
}

/** 90 → "1:30", 45 → "0:45", 3725 → "1:02:05" */
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (x: number) => String(x).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

export function formatRest(sec: number): string {
  if (sec < 60) return `${sec} s`
  return sec % 60 === 0 ? `${sec / 60} min` : `${formatDuration(sec)} min`
}

/** Short initials for list avatars: "Bankdrücken" → "Ba" */
export function initials(label: string): string {
  return label.replace(/[^\p{L}]/gu, '').slice(0, 2)
}
