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
  /** why the coach deviates from plain double progression */
  kind?: 'deload' | 'comeback' | 'reset' | 'back'
  reason?: string
}

/** One finished session of an exercise. */
export interface Session {
  t: number
  sets: WorkoutSet[]
  repMin?: number
  repMax?: number
}

const DAY = 86400000

export function roundToIncrement(v: number, inc: number): number {
  const step = inc > 0 ? inc : 2.5
  return Math.max(step, Math.round(v / step) * step)
}

/** Best estimated 1RM of a session's loaded working sets (0 when none). */
export function sessionE1rm(sets: WorkoutSet[]): number {
  return Math.max(0, ...doneWorkingSets(sets).map((s) => estimate1RM(s.weightKg ?? 0, s.reps ?? 0)))
}

const topWeight = (sets: WorkoutSet[]) => Math.max(0, ...doneWorkingSets(sets).map((s) => s.weightKg ?? 0))

/**
 * Plateau: at least 4 sessions and the last three didn't beat the best before them.
 * Returns the number of stalled sessions (≥ 3) or 0.
 */
export function plateauLength(history: Session[]): number {
  if (history.length < 4) return 0
  const e = history.map((h) => sessionE1rm(h.sets))
  let n = 0
  // count from newest backwards while the session doesn't beat everything older than it
  for (let i = 0; i < e.length - 1; i++) {
    const olderBest = Math.max(...e.slice(i + 1))
    if (e[i] > olderBest * 1.005) break
    n++
  }
  return n >= 3 ? n : 0
}

/**
 * Next target from the whole history (newest first), not just the last session:
 * double progression plus plateau → deload, long break → comeback,
 * missed reps twice → slightly lighter, after a deload → back to the old weight.
 */
export function smartTarget(
  type: Exercise['type'],
  history: Session[],
  repMin: number | undefined,
  repMax: number | undefined,
  incrementKg: number,
  now = Date.now(),
): NextTarget | undefined {
  if (!history.length) return undefined
  const base = nextTarget(type, history[0].sets, repMin, repMax, incrementKg)
  if (!base || type !== 'weight_reps' || base.weightKg == null) return base
  const hi = repMax ?? 12
  const lo = repMin ?? Math.max(1, hi - 4)
  const top = topWeight(history[0].sets)
  const days = (now - history[0].t) / DAY

  if (days >= 21) {
    const w = roundToIncrement(top * 0.9, incrementKg)
    return { weightKg: w, reps: lo, text: `${kg(w)} × ${lo}`, kind: 'comeback', reason: `${Math.round(days / 7)} Wochen Pause – locker einsteigen, Gelenke und Sehnen brauchen ein Training zum Ankommen.` }
  }

  // just deloaded? → back to the previous working weight
  const prevTops = history.slice(1, 4).map((h) => topWeight(h.sets))
  const prevTop = Math.max(0, ...prevTops)
  if (prevTop > 0 && top < prevTop * 0.95 && history.length >= 4 && plateauLength(history.slice(1)) > 0) {
    return { weightKg: prevTop, reps: lo, heavier: true, text: `${kg(prevTop)} × ${lo}`, kind: 'back', reason: 'Erholt nach dem leichten Training – jetzt wieder aufs alte Gewicht, meist geht es danach weiter nach oben.' }
  }

  const stalled = plateauLength(history)
  // no second deload right after one – give the weight a few sessions first
  const deloadedRecently = history.slice(1, 5).some((h, i) => {
    const after = history.slice(i + 2, i + 5).map((x) => topWeight(x.sets))
    return after.length > 0 && topWeight(h.sets) < Math.max(...after) * 0.95
  })
  if (stalled >= 3 && base.heavier) {
    return { ...base, reason: `Seit ${stalled} Trainings gleiches Gewicht und du schaffst alle Wiederholungen – Zeit für mehr Gewicht!` }
  }
  if (stalled >= 3 && !deloadedRecently) {
    const w = roundToIncrement(top * 0.9, incrementKg)
    if (w < top) {
      return { weightKg: w, reps: lo, text: `${kg(w)} × ${lo}`, kind: 'deload', reason: `Seit ${stalled} Trainings kein neuer Bestwert. Ein leichteres Training (−10 %) lässt den Körper aufholen – danach geht's weiter.` }
    }
  }

  // missed the lower rep target twice at the same weight → a bit lighter
  if (history.length >= 2) {
    const missed = history.slice(0, 2).every((h) => {
      const t = topWeight(h.sets)
      const reps = doneWorkingSets(h.sets).filter((s) => s.weightKg === t).map((s) => s.reps ?? 0)
      return t === top && reps.length > 0 && Math.min(...reps) < lo
    })
    if (missed) {
      const w = roundToIncrement(top - (incrementKg > 0 ? incrementKg : 2.5), incrementKg)
      if (w < top) return { weightKg: w, reps: lo, text: `${kg(w)} × ${lo}`, kind: 'reset', reason: `Zweimal unter ${lo} Wdh. – etwas leichter und sauber im Zielbereich, dann wieder steigern.` }
    }
  }
  return base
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

/** Finished sessions per exercise, newest first (optionally only before a time / without one workout). */
export async function loadSessions(exerciseIds: string[], opts: { before?: number; excludeWorkoutId?: string } = {}): Promise<Map<string, Session[]>> {
  const out = new Map<string, Session[]>()
  for (const id of new Set(exerciseIds)) {
    const ws = await db.workouts.where('exerciseIds').equals(id).toArray()
    out.set(
      id,
      ws
        .filter((w) => w.endedAt && w.id !== opts.excludeWorkoutId && (opts.before == null || w.startedAt <= opts.before))
        .sort((a, b) => b.startedAt - a.startedAt)
        .map((w) => ({ t: w.startedAt, sets: w.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets.filter((s) => s.done)) }))
        .filter((h) => h.sets.length > 0),
    )
  }
  return out
}
