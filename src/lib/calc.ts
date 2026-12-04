import type { Exercise, Workout, WorkoutSet } from '../db/types'

/** Estimated one-rep max (Epley). Only meaningful up to ~12 reps. */
export function estimate1RM(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0
  if (reps === 1) return weightKg
  return weightKg * (1 + reps / 30)
}

export function doneWorkingSets(sets: WorkoutSet[]): WorkoutSet[] {
  return sets.filter((s) => s.done && s.kind !== 'warmup')
}

/** Tonnage (kg × reps) of completed working sets with an external load. */
export function setVolume(type: Exercise['type'], s: WorkoutSet): number {
  if (type !== 'weight_reps' && type !== 'bodyweight_reps') return 0
  return (s.weightKg ?? 0) * (s.reps ?? 0)
}

export interface WorkoutTotals {
  durationSec: number
  sets: number
  volumeKg: number
  exercises: number
}

export function workoutTotals(w: Workout, exercises: Map<string, Exercise>): WorkoutTotals {
  let sets = 0
  let volumeKg = 0
  let exercisesWithSets = 0
  for (const we of w.exercises) {
    const ex = exercises.get(we.exerciseId)
    const done = doneWorkingSets(we.sets)
    if (done.length) exercisesWithSets++
    sets += done.length
    if (ex) volumeKg += done.reduce((sum, s) => sum + setVolume(ex.type, s), 0)
  }
  const end = w.endedAt ?? Date.now()
  return { durationSec: Math.round((end - w.startedAt) / 1000), sets, volumeKg, exercises: exercisesWithSets }
}

export interface ExerciseBest {
  maxWeight: number
  best1RM: number
  maxReps: number
  maxDuration: number
}

export function bestOf(sets: WorkoutSet[]): ExerciseBest {
  const b: ExerciseBest = { maxWeight: 0, best1RM: 0, maxReps: 0, maxDuration: 0 }
  for (const s of doneWorkingSets(sets)) {
    b.maxWeight = Math.max(b.maxWeight, s.weightKg ?? 0)
    b.best1RM = Math.max(b.best1RM, estimate1RM(s.weightKg ?? 0, s.reps ?? 0))
    b.maxReps = Math.max(b.maxReps, s.reps ?? 0)
    b.maxDuration = Math.max(b.maxDuration, s.durationSec ?? 0)
  }
  return b
}
