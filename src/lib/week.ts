import type { Settings } from '../db/types'

const DAY = 86400000

/** Monday 00:00 (local) of the week containing t. */
export function weekStart(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  const dow = (d.getDay() + 6) % 7 // Mon=0
  d.setDate(d.getDate() - dow)
  return d.getTime()
}
export const prevWeek = (ws: number) => weekStart(ws - 3 * DAY)

export function weeklyGoalOf(s: Settings): number {
  return s.weeklyGoal ?? s.profile?.daysPerWeek ?? 3
}

