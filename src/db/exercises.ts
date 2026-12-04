import { db } from './db'
import type { Exercise } from './types'

export type ExerciseDraft = Omit<Exercise, 'id' | 'createdAt' | 'updatedAt' | 'builtIn' | 'archived' | 'favorite'> &
  Partial<Pick<Exercise, 'favorite' | 'archived'>>

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

/** Case-insensitive duplicate check, optionally ignoring one exercise (when editing). */
export async function findDuplicateName(name: string, ignoreId?: string): Promise<Exercise | undefined> {
  const wanted = normalizeName(name).toLocaleLowerCase('de')
  const all = await db.exercises.toArray()
  return all.find((e) => e.id !== ignoreId && e.name.toLocaleLowerCase('de') === wanted)
}

export async function createExercise(draft: ExerciseDraft): Promise<string> {
  const now = Date.now()
  const exercise: Exercise = {
    ...draft,
    name: normalizeName(draft.name),
    favorite: draft.favorite ?? false,
    archived: draft.archived ?? false,
    builtIn: false,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  }
  await db.exercises.add(exercise)
  return exercise.id
}

export async function updateExercise(id: string, patch: Partial<Exercise>): Promise<void> {
  const clean = { ...patch, updatedAt: Date.now() }
  if (clean.name !== undefined) clean.name = normalizeName(clean.name)
  await db.exercises.update(id, clean)
}

export async function toggleFavorite(ex: Exercise): Promise<void> {
  await db.exercises.update(ex.id, { favorite: !ex.favorite, updatedAt: Date.now() })
}

export interface ExerciseUsage {
  workouts: number
  routines: number
}

export async function getUsage(id: string): Promise<ExerciseUsage> {
  const [workouts, routines] = await Promise.all([
    db.workouts.where('exerciseIds').equals(id).count(),
    db.routines.where('exerciseIds').equals(id).count(),
  ])
  return { workouts, routines }
}

/** Only exercises without any history may be deleted; everything else gets archived. */
export async function deleteExercise(id: string): Promise<void> {
  const usage = await getUsage(id)
  if (usage.workouts > 0 || usage.routines > 0) {
    throw new Error('Übung wird noch verwendet und kann nur archiviert werden.')
  }
  await db.exercises.delete(id)
}

/**
 * Merge `sourceId` into `targetId`: all workouts and routines that reference the source
 * now reference the target, then the source is removed. Useful for cleaning up duplicates.
 */
export async function mergeExercises(sourceId: string, targetId: string): Promise<void> {
  if (sourceId === targetId) return
  await db.transaction('rw', db.exercises, db.workouts, db.routines, async () => {
    const replaceIds = (ids: string[]) => Array.from(new Set(ids.map((x) => (x === sourceId ? targetId : x))))

    const workouts = await db.workouts.where('exerciseIds').equals(sourceId).toArray()
    for (const w of workouts) {
      w.exercises = w.exercises.map((we) => (we.exerciseId === sourceId ? { ...we, exerciseId: targetId } : we))
      w.exerciseIds = replaceIds(w.exerciseIds)
      await db.workouts.put(w)
    }

    const routines = await db.routines.where('exerciseIds').equals(sourceId).toArray()
    for (const r of routines) {
      r.exercises = r.exercises.map((re) => (re.exerciseId === sourceId ? { ...re, exerciseId: targetId } : re))
      r.exerciseIds = replaceIds(r.exerciseIds)
      r.updatedAt = Date.now()
      await db.routines.put(r)
    }

    const source = await db.exercises.get(sourceId)
    const target = await db.exercises.get(targetId)
    if (source?.favorite && target && !target.favorite) {
      await db.exercises.update(targetId, { favorite: true })
    }
    await db.exercises.delete(sourceId)
  })
}
