import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { BodyEntry } from './types'

export { dateToTime, localDate } from '../lib/dates'

/** Weight entries, newest first. */
export function useWeightEntries(): BodyEntry[] | undefined {
  return useLiveQuery(async () => (await db.body.orderBy('date').reverse().toArray()).filter((e) => e.weightKg != null), [])
}

/** One weight per day: an existing entry for that date is updated. */
export async function setWeight(date: string, weightKg: number | undefined): Promise<void> {
  await db.transaction('rw', db.body, db.settings, async () => {
    const existing = await db.body.where('date').equals(date).first()
    if (weightKg == null || weightKg <= 0) {
      if (existing) await db.body.delete(existing.id)
      return
    }
    if (existing) await db.body.update(existing.id, { weightKg })
    else await db.body.add({ id: crypto.randomUUID(), date, weightKg })
    // keep the profile's body weight current (newest entry)
    const newest = await db.body.orderBy('date').last()
    const s = await db.settings.get('app')
    if (s?.profile && newest?.weightKg) await db.settings.put({ ...s, profile: { ...s.profile, bodyWeightKg: newest.weightKg } })
  })
}

export async function deleteBodyEntry(id: string): Promise<void> {
  await db.body.delete(id)
}
