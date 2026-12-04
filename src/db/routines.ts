import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { Routine, RoutineExercise, Workout, WorkoutExercise, WorkoutSet } from './types'
import { getActiveWorkout } from './workouts'

const uid = () => crypto.randomUUID()

export function useRoutines(): Routine[] | undefined {
  return useLiveQuery(() => db.routines.orderBy('order').toArray(), [])
}

async function saveRoutine(r: Routine) {
  r.exerciseIds = Array.from(new Set(r.exercises.map((e) => e.exerciseId)))
  r.updatedAt = Date.now()
  await db.routines.put(r)
}

export async function createRoutine(name: string, exercises: RoutineExercise[] = []): Promise<string> {
  const last = await db.routines.orderBy('order').last()
  const now = Date.now()
  const r: Routine = {
    id: uid(),
    name: name.trim() || 'Neuer Plan',
    order: (last?.order ?? -1) + 1,
    exercises,
    exerciseIds: [],
    createdAt: now,
    updatedAt: now,
  }
  await saveRoutine(r)
  return r.id
}

export async function mutateRoutine(id: string, fn: (r: Routine) => void): Promise<void> {
  await db.transaction('rw', db.routines, async () => {
    const r = await db.routines.get(id)
    if (!r) return
    fn(r)
    await saveRoutine(r)
  })
}

export async function duplicateRoutine(id: string): Promise<string | undefined> {
  const r = await db.routines.get(id)
  if (!r) return
  const ssMap = new Map<string, string>()
  const exercises = r.exercises.map((e) => ({
    ...e,
    id: uid(),
    supersetId: e.supersetId ? (ssMap.get(e.supersetId) ?? ssMap.set(e.supersetId, uid()).get(e.supersetId)) : undefined,
  }))
  return createRoutine(`${r.name} (Kopie)`, exercises)
}

export async function deleteRoutine(id: string): Promise<void> {
  await db.routines.delete(id)
}

export async function moveRoutine(id: string, dir: -1 | 1): Promise<void> {
  const all = await db.routines.orderBy('order').toArray()
  const i = all.findIndex((r) => r.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= all.length) return
  ;[all[i], all[j]] = [all[j], all[i]]
  await db.transaction('rw', db.routines, async () => {
    for (let k = 0; k < all.length; k++) await db.routines.update(all[k].id, { order: k })
  })
}

export function newRoutineExercise(exerciseId: string, defaults: { repMin: number; repMax: number }): RoutineExercise {
  return { id: uid(), exerciseId, sets: 3, repMin: defaults.repMin, repMax: defaults.repMax }
}

/** The plan that comes after the one trained most recently (rotation). */
export async function getNextRoutine(): Promise<Routine | undefined> {
  const routines = await db.routines.orderBy('order').toArray()
  if (routines.length === 0) return undefined
  const recent = await db.workouts.orderBy('startedAt').reverse().filter((w) => !!w.endedAt && !!w.routineId).first()
  const i = recent ? routines.findIndex((r) => r.id === recent.routineId) : -1
  return routines[(i + 1) % routines.length]
}

/** Start a workout from a plan. */
export async function startRoutine(routineId: string): Promise<string> {
  const active = await getActiveWorkout()
  if (active) return active.id
  const r = await db.routines.get(routineId)
  if (!r) throw new Error('Plan nicht gefunden')
  const ssMap = new Map<string, string>()
  const exercises: WorkoutExercise[] = r.exercises.map((re) => {
    const sets: WorkoutSet[] = [
      ...Array.from({ length: re.warmupSets ?? 0 }, () => ({ id: uid(), kind: 'warmup' as const, done: false })),
      ...Array.from({ length: Math.max(1, re.sets) }, () => ({ id: uid(), kind: 'normal' as const, done: false })),
    ]
    if (re.supersetId && !ssMap.has(re.supersetId)) ssMap.set(re.supersetId, uid())
    return {
      id: uid(),
      exerciseId: re.exerciseId,
      supersetId: re.supersetId ? ssMap.get(re.supersetId) : undefined,
      restSec: re.restSec,
      notes: re.notes,
      repMin: re.repMin,
      repMax: re.repMax,
      sets,
    }
  })
  const w: Workout = {
    id: uid(),
    name: r.name,
    routineId: r.id,
    startedAt: Date.now(),
    exercises,
    exerciseIds: Array.from(new Set(exercises.map((e) => e.exerciseId))),
  }
  await db.workouts.add(w)
  return w.id
}

// ───────────── Plan ↔ workout differences ─────────────

function shape(exs: { exerciseId: string; warmup: number; working: number; superset: boolean }[]) {
  return exs.map((e) => `${e.exerciseId}:${e.warmup}:${e.working}:${e.superset ? 1 : 0}`).join('|')
}

/** True if the finished workout differs from its plan (exercises, order, set counts, supersets). */
export async function workoutDiffersFromRoutine(workoutId: string): Promise<boolean> {
  const w = await db.workouts.get(workoutId)
  if (!w?.routineId) return false
  const r = await db.routines.get(w.routineId)
  if (!r) return false
  const fromWorkout = w.exercises.map((e) => ({
    exerciseId: e.exerciseId,
    warmup: e.sets.filter((s) => s.kind === 'warmup').length,
    working: e.sets.filter((s) => s.kind !== 'warmup').length,
    superset: !!e.supersetId,
  }))
  const fromPlan = r.exercises.map((e) => ({
    exerciseId: e.exerciseId,
    warmup: e.warmupSets ?? 0,
    working: e.sets,
    superset: !!e.supersetId,
  }))
  return shape(fromWorkout) !== shape(fromPlan)
}

/** Rewrites the plan to match what was actually trained, keeping rep ranges/notes where possible. */
export async function updateRoutineFromWorkout(workoutId: string): Promise<void> {
  const w = await db.workouts.get(workoutId)
  if (!w?.routineId) return
  await mutateRoutine(w.routineId, (r) => {
    const old = new Map(r.exercises.map((e) => [e.exerciseId, e]))
    r.exercises = w.exercises.map((we) => {
      const prev = old.get(we.exerciseId)
      return {
        id: prev?.id ?? uid(),
        exerciseId: we.exerciseId,
        supersetId: we.supersetId,
        sets: we.sets.filter((s) => s.kind !== 'warmup').length,
        warmupSets: we.sets.filter((s) => s.kind === 'warmup').length || undefined,
        repMin: prev?.repMin ?? we.repMin,
        repMax: prev?.repMax ?? we.repMax,
        restSec: we.restSec ?? prev?.restSec,
        notes: prev?.notes,
      }
    })
  })
}

/** Human-readable list of differences between a finished workout and its plan. */
export async function describeRoutineDiff(workoutId: string): Promise<string[]> {
  const w = await db.workouts.get(workoutId)
  const r = w?.routineId ? await db.routines.get(w.routineId) : undefined
  if (!w || !r) return []
  const names = new Map((await db.exercises.toArray()).map((e) => [e.id, e.name]))
  const name = (id: string) => names.get(id) ?? 'Unbekannt'
  const planIds = r.exercises.map((e) => e.exerciseId)
  const doneIds = w.exercises.map((e) => e.exerciseId)
  const out: string[] = []
  for (const id of planIds) if (!doneIds.includes(id)) out.push(`Entfernt: ${name(id)}`)
  for (const id of doneIds) if (!planIds.includes(id)) out.push(`Neu: ${name(id)}`)
  for (const re of r.exercises) {
    const we = w.exercises.find((e) => e.exerciseId === re.exerciseId)
    if (!we) continue
    const working = we.sets.filter((s) => s.kind !== 'warmup').length
    const warm = we.sets.filter((s) => s.kind === 'warmup').length
    if (working !== re.sets) out.push(`${name(re.exerciseId)}: ${re.sets} → ${working} ${working === 1 ? 'Satz' : 'Sätze'}`)
    if (warm !== (re.warmupSets ?? 0)) out.push(`${name(re.exerciseId)}: ${re.warmupSets ?? 0} → ${warm} Aufwärmsätze`)
  }
  const order = (ids: string[]) => ids.filter((id) => planIds.includes(id) && doneIds.includes(id)).join()
  if (out.length === 0 && order(planIds) !== order(doneIds)) out.push('Andere Reihenfolge')
  if (out.length === 0) out.push('Supersätze geändert')
  return out
}
