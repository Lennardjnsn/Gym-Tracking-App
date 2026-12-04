import { db } from '../db/db'
import type { Exercise, Workout, WorkoutSet } from '../db/types'
import { doneWorkingSets, estimate1RM } from './calc'
import { formatDuration, formatNumber } from './format'

/**
 * Progression helpers: compare a session with the previous one and
 * suggest the next target (double progression: reps first, then weight).
 */

const kg = (v: number) => `${formatNumber(Math.round(v * 100) / 100)} kg`

export interface NextTarget {
  weightKg?: number
  reps?: number
  durationSec?: number
  text: string
  /** true when the weight goes up */
  heavier?: boolean
}

export function nextTarget(
  type: Exercise['type'],
  sets: WorkoutSet[],
  repMin: number | undefined,
  repMax: number | undefined,
  incrementKg: number,
): NextTarget | undefined {
  const work = doneWorkingSets(sets)
  if (!work.length) return undefined
  if (type === 'weight_reps') {
    const loaded = work.filter((s) => (s.weightKg ?? 0) > 0 && (s.reps ?? 0) > 0)
    if (!loaded.length) return undefined
    const top = Math.max(...loaded.map((s) => s.weightKg!))
    const minReps = Math.min(...loaded.filter((s) => s.weightKg === top).map((s) => s.reps!))
    const hi = repMax ?? 12
    const lo = repMin ?? Math.max(1, hi - 4)
    if (minReps >= hi) {
      const w = top + incrementKg
      return { weightKg: w, reps: lo, heavier: true, text: `${kg(w)} × ${lo}` }
    }
    const r = Math.max(lo, minReps + 1)
    return { weightKg: top, reps: r, text: `${kg(top)} × ${r}` }
  }
  if (type === 'bodyweight_reps' || type === 'assisted_bodyweight') {
    const r = Math.max(...work.map((s) => s.reps ?? 0))
    if (!r) return undefined
    return { reps: r + 1, text: `${r + 1} Wdh.` }
  }
  if (type === 'duration' || type === 'weight_duration') {
    const d = Math.max(...work.map((s) => s.durationSec ?? 0))
    if (!d) return undefined
    const next = d + (d >= 120 ? 15 : 5)
    return { durationSec: next, text: formatDuration(next) }
  }
  return undefined
}

export interface Comparison {
  exerciseId: string
  label: string
  now: number
  prev?: number
  format: (v: number) => string
  /** best set of this session, e.g. "80 kg × 6" */
  bestNow: string
  bestPrev?: string
  /** relative change of the main metric (0.05 = +5 %) */
  delta?: number
}

function sessionMetric(type: Exercise['type'], sets: WorkoutSet[]) {
  const work = doneWorkingSets(sets)
  if (!work.length) return undefined
  if (type === 'weight_reps') {
    const vol = work.reduce((t, s) => t + (s.weightKg ?? 0) * (s.reps ?? 0), 0)
    const best = [...work].sort((a, b) => estimate1RM(b.weightKg ?? 0, b.reps ?? 0) - estimate1RM(a.weightKg ?? 0, a.reps ?? 0))[0]
    return { label: 'Volumen', v: vol, fmt: (v: number) => (v >= 10000 ? `${formatNumber(Math.round(v / 100) / 10)} t` : `${formatNumber(Math.round(v))} kg`), best: `${kg(best.weightKg ?? 0)} × ${best.reps ?? 0}` }
  }
  if (type === 'bodyweight_reps' || type === 'assisted_bodyweight') {
    const reps = work.reduce((t, s) => t + (s.reps ?? 0), 0)
    return { label: 'Wdh. gesamt', v: reps, fmt: (v: number) => `${Math.round(v)} Wdh.`, best: `${Math.max(...work.map((s) => s.reps ?? 0))} Wdh.` }
  }
  if (type === 'distance_duration') {
    const m = work.reduce((t, s) => t + (s.distanceM ?? 0), 0)
    return { label: 'Distanz', v: m, fmt: (v: number) => `${formatNumber(Math.round(v / 10) / 100)} km`, best: `${formatNumber(Math.round(m / 10) / 100)} km` }
  }
  const d = work.reduce((t, s) => t + (s.durationSec ?? 0), 0)
  return { label: 'Zeit', v: d, fmt: formatDuration, best: formatDuration(Math.max(...work.map((s) => s.durationSec ?? 0))) }
}

/** Per exercise: this session vs. the previous session with that exercise. */
export async function compareWithPrevious(w: Workout, exercises: Map<string, Exercise>): Promise<Comparison[]> {
  const out: Comparison[] = []
  for (const we of w.exercises) {
    const ex = exercises.get(we.exerciseId)
    if (!ex) continue
    const now = sessionMetric(ex.type, we.sets)
    if (!now || now.v <= 0) continue
    const candidates = await db.workouts.where('exerciseIds').equals(we.exerciseId).toArray()
    const prevW = candidates.filter((c) => c.endedAt && c.id !== w.id && c.startedAt < w.startedAt).sort((a, b) => b.startedAt - a.startedAt)[0]
    const prevSets = prevW?.exercises.filter((e) => e.exerciseId === we.exerciseId).flatMap((e) => e.sets) ?? []
    const prev = sessionMetric(ex.type, prevSets)
    out.push({
      exerciseId: we.exerciseId,
      label: now.label,
      now: now.v,
      prev: prev?.v,
      format: now.fmt,
      bestNow: now.best,
      bestPrev: prev?.best,
      delta: prev && prev.v > 0 ? now.v / prev.v - 1 : undefined,
    })
  }
  return out
}
