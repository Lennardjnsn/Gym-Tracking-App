import type { ActivityLevel, Exercise, FoodLogEntry, Goal, MealType, Nutrients, Settings, TrainingProfile, Workout } from '../db/types'

/**
 * Energy & macro targets.
 * BMR: Mifflin-St Jeor. Everyday activity (without training) as a PAL factor;
 * training is added per day from the logged workouts, so it isn't counted twice.
 */

export const ACTIVITY_LABELS: Record<ActivityLevel, { title: string; text: string; pal: number }> = {
  sedentary: { title: 'Wenig Bewegung', text: 'Bürojob, wenig zu Fuß (< 5.000 Schritte)', pal: 1.25 },
  light: { title: 'Etwas Bewegung', text: 'Viel stehen oder gehen (5–9.000 Schritte)', pal: 1.4 },
  active: { title: 'Aktiv', text: 'Viel auf den Beinen (10–14.000 Schritte)', pal: 1.55 },
  very_active: { title: 'Sehr aktiv', text: 'Körperliche Arbeit (15.000+ Schritte)', pal: 1.75 },
}

/** kcal relative to maintenance, by goal */
export const GOAL_KCAL: Record<Goal, { delta: number; text: string }> = {
  hypertrophy: { delta: 250, text: 'leichter Überschuss (+250 kcal) für Muskelaufbau' },
  strength: { delta: 150, text: 'kleiner Überschuss (+150 kcal) für Kraft' },
  fat_loss: { delta: -450, text: 'moderates Defizit (−450 kcal) – Muskeln bleiben erhalten' },
  fitness: { delta: 0, text: 'Erhaltung – Gewicht halten' },
}

/** g protein per kg body weight, by goal */
export const GOAL_PROTEIN: Record<Goal, number> = { hypertrophy: 2.0, strength: 1.8, fat_loss: 2.2, fitness: 1.6 }

export const MEALS: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: 'Frühstück' },
  { id: 'lunch', label: 'Mittagessen' },
  { id: 'dinner', label: 'Abendessen' },
  { id: 'snack', label: 'Snacks' },
]

export function mealForTime(d = new Date()): MealType {
  const h = d.getHours()
  if (h < 10) return 'breakfast'
  if (h < 14) return 'lunch'
  if (h >= 17 && h < 22) return 'dinner'
  return 'snack'
}

export function missingForTargets(p?: TrainingProfile): string[] {
  const out: string[] = []
  if (!p?.bodyWeightKg) out.push('Gewicht')
  if (!p?.heightCm) out.push('Größe')
  if (!p?.birthYear) out.push('Alter')
  if (!p?.sex) out.push('Geschlecht')
  return out
}

export function bmr(p: TrainingProfile, weightKg: number): number {
  const age = new Date().getFullYear() - (p.birthYear ?? 1995)
  const base = 10 * weightKg + 6.25 * (p.heightCm ?? 175) - 5 * age
  return Math.round(p.sex === 'female' ? base - 161 : base + 5)
}

/** Rough calories burned in a workout: MET × kg × hours (strength ≈ 5 MET, cardio ≈ 8 MET). */
export function workoutKcal(w: Workout, exercises: Map<string, Exercise>, weightKg: number): number {
  const end = w.endedAt ?? Date.now()
  const totalH = Math.min(3, Math.max(0, (end - w.startedAt) / 3600000))
  let cardioH = 0
  let hasStrength = false
  for (const we of w.exercises) {
    const ex = exercises.get(we.exerciseId)
    const done = we.sets.filter((s) => s.done)
    if (!ex || !done.length) continue
    if (ex.primaryMuscle === 'cardio' || ex.type === 'distance_duration' || ex.type === 'activity') {
      cardioH += done.reduce((t, s) => t + (s.durationSec ?? 0), 0) / 3600
    } else hasStrength = true
  }
  cardioH = Math.min(cardioH, totalH)
  // without logged times a strength session is mostly pauses – use 5 MET for the whole duration
  const strengthH = hasStrength ? Math.max(0, totalH - cardioH) : 0
  return Math.round(weightKg * (strengthH * 5 + cardioH * 8))
}

export interface DayTargets extends Nutrients {
  bmr: number
  everyday: number
  training: number
  goalDelta: number
  /** user set a fixed calorie target */
  fixed: boolean
  /** target is below BMR (too aggressive) */
  belowBmr: boolean
}

export function dayTargets(settings: Settings, weightKg: number, trainingKcal: number): DayTargets | null {
  const p = settings.profile
  if (!p || missingForTargets({ ...p, bodyWeightKg: weightKg }).length) return null
  const b = bmr(p, weightKg)
  const pal = ACTIVITY_LABELS[p.activity ?? 'light'].pal
  const everyday = Math.round(b * pal) - b
  const goalDelta = GOAL_KCAL[p.goal].delta
  const fixed = !!settings.nutrition?.kcalOverride
  const kcal = fixed ? settings.nutrition!.kcalOverride! + trainingKcal : Math.round(b + everyday + trainingKcal + goalDelta)
  const protein = Math.round((settings.nutrition?.proteinPerKg ?? GOAL_PROTEIN[p.goal]) * weightKg)
  const fat = Math.round(Math.max(0.8 * weightKg, (kcal * 0.25) / 9))
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  return { kcal, protein, carbs, fat, bmr: b, everyday, training: trainingKcal, goalDelta, fixed, belowBmr: kcal < b }
}

export function sumNutrients(entries: Nutrients[]): Nutrients {
  return entries.reduce(
    (a, e) => ({ kcal: a.kcal + e.kcal, protein: a.protein + e.protein, carbs: a.carbs + e.carbs, fat: a.fat + e.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

export function scale(per100: Nutrients, grams: number): Nutrients {
  const f = grams / 100
  return {
    kcal: Math.round(per100.kcal * f),
    protein: Math.round(per100.protein * f * 10) / 10,
    carbs: Math.round(per100.carbs * f * 10) / 10,
    fat: Math.round(per100.fat * f * 10) / 10,
  }
}

export const g = (v: number) => `${Math.round(v)} g`

export function byMeal(entries: FoodLogEntry[]): Record<MealType, FoodLogEntry[]> {
  const out: Record<MealType, FoodLogEntry[]> = { breakfast: [], lunch: [], dinner: [], snack: [] }
  for (const e of entries) out[e.meal].push(e)
  for (const k of Object.keys(out) as MealType[]) out[k].sort((a, b) => a.createdAt - b.createdAt)
  return out
}
