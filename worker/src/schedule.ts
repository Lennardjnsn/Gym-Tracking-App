/** Pure scheduling logic (testable without Workers runtime). */

export interface Reminders {
  /** 0 = Monday … 6 = Sunday */
  trainingDays: number[]
  trainingTime: string
  meals: Partial<Record<'breakfast' | 'lunch' | 'dinner', string>>
  weighIn?: string
  /** evening protein check, e.g. "20:30" */
  proteinCheck?: string
}

export type PushKind = 'training' | 'meal' | 'weigh' | 'protein' | 'post'

export interface Due {
  kind: PushKind
  meal?: 'breakfast' | 'lunch' | 'dinner'
}

/** Local weekday (0 = Mon) and minute of day for a UTC instant in a time zone. */
export function localTime(ms: number, tz: string): { weekday: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday'))
  return { weekday, minute: Number(get('hour')) * 60 + Number(get('minute')) }
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Reminders with a time in the window (from, to] – both UTC ms, to - from ≤ 1 day. */
export function dueBetween(r: Reminders, tz: string, from: number, to: number): Due[] {
  const a = localTime(from, tz)
  const b = localTime(to, tz)
  const hit = (hhmm: string | undefined, days?: number[]) => {
    if (!hhmm || !/^\d\d:\d\d$/.test(hhmm)) return false
    const t = toMin(hhmm)
    if (a.weekday === b.weekday) return t > a.minute && t <= b.minute && (!days || days.includes(b.weekday))
    // window crosses midnight
    return (t > a.minute && (!days || days.includes(a.weekday))) || (t <= b.minute && (!days || days.includes(b.weekday)))
  }
  const out: Due[] = []
  if (r.trainingDays?.length && hit(r.trainingTime, r.trainingDays)) out.push({ kind: 'training' })
  for (const meal of ['breakfast', 'lunch', 'dinner'] as const) if (hit(r.meals?.[meal])) out.push({ kind: 'meal', meal })
  if (hit(r.weighIn)) out.push({ kind: 'weigh' })
  if (hit(r.proteinCheck)) out.push({ kind: 'protein' })
  return out
}
