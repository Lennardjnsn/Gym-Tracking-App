import { useLiveQuery } from 'dexie-react-hooks'
import { bestOf, type ExerciseBest } from '../lib/calc'
import { db } from './db'
import type { Exercise, SetKind, Workout, WorkoutExercise, WorkoutSet } from './types'

const uid = () => crypto.randomUUID()

export function defaultWorkoutName(date = new Date()): string {
  const h = date.getHours()
  if (h < 11) return 'Morgentraining'
  if (h < 14) return 'Mittagstraining'
  if (h < 18) return 'Nachmittagstraining'
  return 'Abendtraining'
}

// ───────────── Queries ─────────────

export async function getActiveWorkout(): Promise<Workout | undefined> {
  return db.workouts.filter((w) => !w.endedAt).first()
}

export function useActiveWorkout(): Workout | null | undefined {
  return useLiveQuery(async () => (await getActiveWorkout()) ?? null, [])
}

export async function getCompletedWorkouts(): Promise<Workout[]> {
  const all = await db.workouts.orderBy('startedAt').reverse().toArray()
  return all.filter((w) => !!w.endedAt)
}

/** Sets of the most recent completed workout containing this exercise. */
export async function getPreviousSets(exerciseId: string, excludeWorkoutId?: string): Promise<WorkoutSet[]> {
  const candidates = await db.workouts.where('exerciseIds').equals(exerciseId).toArray()
  const last = candidates
    .filter((w) => w.endedAt && w.id !== excludeWorkoutId)
    .sort((a, b) => b.startedAt - a.startedAt)[0]
  if (!last) return []
  return last.exercises.find((e) => e.exerciseId === exerciseId)?.sets.filter((s) => s.done) ?? []
}

/** History of one exercise, newest first: [{ workout, sets }] */
export async function getExerciseHistory(exerciseId: string) {
  const workouts = await db.workouts.where('exerciseIds').equals(exerciseId).toArray()
  return workouts
    .filter((w) => w.endedAt)
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((w) => ({
      workout: w,
      sets: w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.done)),
    }))
    .filter((h) => h.sets.length > 0)
}

// ───────────── Mutations ─────────────

/** Read-modify-write a workout atomically. */
export async function mutateWorkout(id: string, fn: (w: Workout) => void): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(id)
    if (!w) return
    fn(w)
    w.exerciseIds = Array.from(new Set(w.exercises.map((e) => e.exerciseId)))
    await db.workouts.put(w)
  })
}

export async function startWorkout(name = defaultWorkoutName()): Promise<string> {
  const active = await getActiveWorkout()
  if (active) return active.id
  const w: Workout = { id: uid(), name, startedAt: Date.now(), exercises: [], exerciseIds: [] }
  await db.workouts.add(w)
  return w.id
}

function newSet(kind: SetKind = 'normal'): WorkoutSet {
  return { id: uid(), kind, done: false }
}

/** Builds the sets for a newly added exercise from last time (same count & kinds), else 3 empty sets. */
async function initialSets(exerciseId: string, workoutId: string): Promise<WorkoutSet[]> {
  const prev = await getPreviousSets(exerciseId, workoutId)
  if (prev.length === 0) return [newSet(), newSet(), newSet()]
  // Values stay empty: "last time" is shown as placeholder and adopted when ticking off.
  return prev.map((p) => newSet(p.kind))
}

export async function addExercises(workoutId: string, exerciseIds: string[]): Promise<void> {
  const additions: WorkoutExercise[] = []
  for (const exerciseId of exerciseIds) {
    additions.push({ id: uid(), exerciseId, sets: await initialSets(exerciseId, workoutId) })
  }
  await mutateWorkout(workoutId, (w) => {
    w.exercises.push(...additions)
  })
}

export async function replaceExercise(workoutId: string, workoutExerciseId: string, newExerciseId: string) {
  const sets = await initialSets(newExerciseId, workoutId)
  await mutateWorkout(workoutId, (w) => {
    const we = w.exercises.find((e) => e.id === workoutExerciseId)
    if (!we) return
    we.exerciseId = newExerciseId
    // Keep what was already logged; otherwise start fresh from the new exercise's history.
    if (!we.sets.some((s) => s.done)) we.sets = sets
  })
}

export async function addSet(workoutId: string, workoutExerciseId: string): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    const we = w.exercises.find((e) => e.id === workoutExerciseId)
    if (!we) return
    const last = we.sets[we.sets.length - 1]
    // Copy the previous set's values – the next set is usually the same.
    we.sets.push({
      ...newSet(last?.kind === 'warmup' ? 'normal' : (last?.kind ?? 'normal')),
      weightKg: last?.weightKg,
      reps: last?.reps,
      durationSec: last?.durationSec,
      distanceM: last?.distanceM,
    })
  })
}

export async function updateSet(
  workoutId: string,
  workoutExerciseId: string,
  setId: string,
  patch: Partial<WorkoutSet>,
): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    const s = w.exercises.find((e) => e.id === workoutExerciseId)?.sets.find((x) => x.id === setId)
    if (s) Object.assign(s, patch)
  })
}

export async function removeSet(workoutId: string, workoutExerciseId: string, setId: string): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    const we = w.exercises.find((e) => e.id === workoutExerciseId)
    if (we) we.sets = we.sets.filter((s) => s.id !== setId)
  })
}

export async function updateWorkoutExercise(
  workoutId: string,
  workoutExerciseId: string,
  patch: Partial<WorkoutExercise>,
): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    const we = w.exercises.find((e) => e.id === workoutExerciseId)
    if (we) Object.assign(we, patch)
  })
}

export async function removeWorkoutExercise(workoutId: string, workoutExerciseId: string): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    w.exercises = w.exercises.filter((e) => e.id !== workoutExerciseId)
    cleanupSupersets(w)
  })
}

export async function moveWorkoutExercise(workoutId: string, workoutExerciseId: string, dir: -1 | 1): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    const i = w.exercises.findIndex((e) => e.id === workoutExerciseId)
    const j = i + dir
    if (i < 0 || j < 0 || j >= w.exercises.length) return
    ;[w.exercises[i], w.exercises[j]] = [w.exercises[j], w.exercises[i]]
    cleanupSupersets(w)
  })
}

/** Links an exercise with the next one into a superset (or extends an existing one). */
export async function linkSupersetWithNext(workoutId: string, workoutExerciseId: string): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    const i = w.exercises.findIndex((e) => e.id === workoutExerciseId)
    const a = w.exercises[i]
    const b = w.exercises[i + 1]
    if (!a || !b) return
    const group = a.supersetId ?? b.supersetId ?? uid()
    const old = b.supersetId
    a.supersetId = group
    b.supersetId = group
    // merge b's former group into this one
    if (old && old !== group) w.exercises.forEach((e) => e.supersetId === old && (e.supersetId = group))
  })
}

export async function unlinkSuperset(workoutId: string, workoutExerciseId: string): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    const we = w.exercises.find((e) => e.id === workoutExerciseId)
    if (we) we.supersetId = undefined
    cleanupSupersets(w)
  })
}

/** Superset groups must be contiguous and have ≥ 2 members. */
function cleanupSupersets(w: Workout) {
  w.exercises.forEach((e, i) => {
    if (!e.supersetId) return
    const prev = w.exercises[i - 1]
    const next = w.exercises[i + 1]
    if (prev?.supersetId !== e.supersetId && next?.supersetId !== e.supersetId) e.supersetId = undefined
  })
}

export async function renameWorkout(workoutId: string, name: string): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    w.name = name.trim() || w.name
  })
}

export async function setWorkoutNotes(workoutId: string, notes: string): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    w.notes = notes.trim() || undefined
  })
}

export async function discardWorkout(workoutId: string): Promise<void> {
  await db.workouts.delete(workoutId)
}

export const deleteWorkout = discardWorkout

export interface PersonalRecord {
  exerciseId: string
  kind: 'weight' | '1rm' | 'reps' | 'duration'
  value: number
  previous: number
}

/** Ends the workout: drops unfinished sets & empty exercises, returns new personal records. */
export async function finishWorkout(workoutId: string): Promise<PersonalRecord[]> {
  const before = await db.workouts.get(workoutId)
  if (!before) return []

  await mutateWorkout(workoutId, (w) => {
    w.exercises = w.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
      .filter((e) => e.sets.length > 0)
    cleanupSupersets(w)
    w.endedAt = Date.now()
  })

  const w = (await db.workouts.get(workoutId))!
  const exercises = new Map((await db.exercises.bulkGet(w.exerciseIds)).filter(Boolean).map((e) => [e!.id, e!]))
  const records: PersonalRecord[] = []

  for (const exerciseId of w.exerciseIds) {
    const ex = exercises.get(exerciseId)
    if (!ex) continue
    const history = (await getExerciseHistory(exerciseId)).filter((h) => h.workout.id !== workoutId)
    if (history.length === 0) continue // first time is a baseline, not a record
    const prev = bestOf(history.flatMap((h) => h.sets))
    const now = bestOf(w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets))
    records.push(...compareBests(ex, now, prev))
  }
  return records
}

function compareBests(ex: Exercise, now: ExerciseBest, prev: ExerciseBest): PersonalRecord[] {
  const out: PersonalRecord[] = []
  const add = (kind: PersonalRecord['kind'], a: number, b: number) =>
    a > b && b > 0 && out.push({ exerciseId: ex.id, kind, value: a, previous: b })
  switch (ex.type) {
    case 'weight_reps':
      add('weight', now.maxWeight, prev.maxWeight)
      if (!(now.maxWeight > prev.maxWeight)) add('1rm', now.best1RM, prev.best1RM)
      break
    case 'bodyweight_reps':
      add('reps', now.maxReps, prev.maxReps)
      add('weight', now.maxWeight, prev.maxWeight)
      break
    case 'duration':
    case 'weight_duration':
      add('duration', now.maxDuration, prev.maxDuration)
      break
  }
  return out
}
