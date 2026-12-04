import type { Exercise, Workout, WorkoutSet } from '../db/types'
import { doneWorkingSets, estimate1RM, setVolume } from './calc'
import { formatSet } from './fields'
import { formatDuration, formatNumber } from './format'

export type Metric = 'weight' | 'e1rm' | 'volume' | 'reps' | 'duration' | 'distance'

export interface MetricDef {
  id: Metric
  label: string
  /** Format a value for axis/tooltip */
  format: (v: number) => string
}

const kg = (v: number) => `${formatNumber(Math.round(v * 10) / 10)} kg`

export const METRICS: Record<Metric, MetricDef> = {
  weight: { id: 'weight', label: 'Gewicht', format: kg },
  e1rm: { id: 'e1rm', label: '1RM (geschätzt)', format: kg },
  volume: { id: 'volume', label: 'Volumen', format: (v) => (v >= 10000 ? `${formatNumber(Math.round(v / 100) / 10)} t` : `${formatNumber(Math.round(v))} kg`) },
  reps: { id: 'reps', label: 'Wiederholungen', format: (v) => `${Math.round(v)} Wdh.` },
  duration: { id: 'duration', label: 'Zeit', format: (v) => formatDuration(v) },
  distance: { id: 'distance', label: 'Distanz', format: (v) => `${formatNumber(Math.round(v / 10) / 100)} km` },
}

/** Which metrics make sense for an exercise type – first one is the default. */
export function metricsFor(type: Exercise['type']): Metric[] {
  switch (type) {
    case 'weight_reps':
      return ['weight', 'e1rm', 'volume']
    case 'bodyweight_reps':
      return ['reps', 'weight']
    case 'assisted_bodyweight':
      return ['reps']
    case 'duration':
    case 'activity':
      return ['duration']
    case 'weight_duration':
      return ['weight', 'duration']
    case 'distance_duration':
      return ['distance', 'duration']
  }
}

export interface Point {
  t: number
  v: number
  /** e.g. "60 kg × 10" – the set behind the value */
  detail: string
  workoutId: string
}

/** One point per session, oldest → newest. Sessions without a value for the metric are skipped. */
export function buildSeries(
  exercise: Exercise,
  history: { workout: Workout; sets: WorkoutSet[] }[],
  metric: Metric,
): Point[] {
  const points: Point[] = []
  for (const h of [...history].reverse()) {
    const sets = doneWorkingSets(h.sets)
    if (sets.length === 0) continue
    let best: WorkoutSet | undefined
    let v = 0
    // highest value wins; on ties the set with more reps
    const pick = (value: (s: WorkoutSet) => number) => {
      for (const s of sets) {
        const x = value(s)
        if (x > v || (x === v && best && (s.reps ?? 0) > (best.reps ?? 0))) {
          v = x
          best = s
        }
      }
    }
    switch (metric) {
      case 'weight':
        pick((s) => s.weightKg ?? 0)
        break
      case 'e1rm':
        pick((s) => estimate1RM(s.weightKg ?? 0, s.reps ?? 0))
        break
      case 'volume':
        v = sets.reduce((sum, s) => sum + setVolume(exercise.type, s), 0)
        break
      case 'reps':
        pick((s) => s.reps ?? 0)
        break
      case 'duration':
        pick((s) => s.durationSec ?? 0)
        break
      case 'distance':
        pick((s) => s.distanceM ?? 0)
        break
    }
    if (v <= 0) continue
    points.push({
      t: h.workout.startedAt,
      v,
      detail: metric === 'volume' ? `${sets.length} Sätze` : best ? formatSet(exercise.type, best) : '',
      workoutId: h.workout.id,
    })
  }
  return points
}

/** "Nice" axis ticks: 3–5 round values covering [min, max]. */
export function niceTicks(min: number, max: number, target = 4): number[] {
  if (min === max) {
    const pad = Math.max(1, Math.abs(min) * 0.1)
    min -= pad
    max += pad
  }
  const span = max - min
  const raw = span / target
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= target) ?? 10 * mag
  const start = Math.floor(min / step) * step
  const ticks: number[] = []
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Math.round(v * 1000) / 1000)
  return ticks
}
