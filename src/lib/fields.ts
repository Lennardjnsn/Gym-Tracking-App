import type { ExerciseType, SetValues, WorkoutSet } from '../db/types'
import { formatDuration, formatNumber } from './format'

export type FieldKey = keyof SetValues

export interface FieldDef {
  key: FieldKey
  /** Column header */
  label: string
  /** Shown in the number pad title */
  longLabel: string
  /** Optional value (e.g. extra weight on pull-ups) – a set can be completed without it. */
  optional?: boolean
}

const WEIGHT: FieldDef = { key: 'weightKg', label: 'kg', longLabel: 'Gewicht (kg)' }
const REPS: FieldDef = { key: 'reps', label: 'Wdh.', longLabel: 'Wiederholungen' }
const TIME: FieldDef = { key: 'durationSec', label: 'Zeit', longLabel: 'Zeit' }
const DIST: FieldDef = { key: 'distanceM', label: 'km', longLabel: 'Distanz (km)' }

export const FIELDS: Record<ExerciseType, FieldDef[]> = {
  weight_reps: [WEIGHT, REPS],
  bodyweight_reps: [{ ...WEIGHT, label: '+kg', longLabel: 'Zusatzgewicht (kg)', optional: true }, REPS],
  assisted_bodyweight: [{ ...WEIGHT, label: '−kg', longLabel: 'Unterstützung (kg)', optional: true }, REPS],
  duration: [TIME],
  weight_duration: [WEIGHT, TIME],
  distance_duration: [{ ...DIST, optional: true }, TIME],
  activity: [{ ...TIME, label: 'Dauer', longLabel: 'Dauer' }],
}

/** Display a single field value; undefined → '' */
export function formatField(key: FieldKey, v: number | undefined): string {
  if (v === undefined) return ''
  switch (key) {
    case 'durationSec':
      return formatDuration(v)
    case 'distanceM':
      return formatNumber(Math.round(v) / 1000)
    default:
      return formatNumber(v)
  }
}

/** Compact one-line summary of a set, e.g. "60 kg × 10", "+10 kg × 8", "1:30", "5 km · 25:00" */
export function formatSet(type: ExerciseType, s: SetValues): string {
  const w = s.weightKg
  const r = s.reps
  switch (type) {
    case 'weight_reps':
      return `${formatNumber(w ?? 0)} kg × ${r ?? 0}`
    case 'bodyweight_reps':
      return w ? `+${formatNumber(w)} kg × ${r ?? 0}` : `${r ?? 0} Wdh.`
    case 'assisted_bodyweight':
      return w ? `−${formatNumber(w)} kg × ${r ?? 0}` : `${r ?? 0} Wdh.`
    case 'duration':
    case 'activity':
      return formatDuration(s.durationSec ?? 0)
    case 'weight_duration':
      return `${formatNumber(w ?? 0)} kg · ${formatDuration(s.durationSec ?? 0)}`
    case 'distance_duration':
      return [s.distanceM ? `${formatField('distanceM', s.distanceM)} km` : '', formatDuration(s.durationSec ?? 0)]
        .filter(Boolean)
        .join(' · ')
  }
}

/** A set can be ticked off once all non-optional fields have a value (own or from "last time"). */
export function isComplete(type: ExerciseType, s: SetValues): boolean {
  return FIELDS[type].every((f) => f.optional || (s[f.key] !== undefined && s[f.key]! > 0))
}

export const isWorkingSet = (s: WorkoutSet) => s.kind !== 'warmup'
