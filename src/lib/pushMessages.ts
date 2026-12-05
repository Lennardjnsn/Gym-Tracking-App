import { db } from '../db/db'
import type { Exercise, MealType } from '../db/types'
import { formatNumber } from './format'
import { BUILTIN_FOODS } from './foods'
import { adviseMeal } from './mealAdvice'
import { dayTargets, MEALS, sumNutrients, workoutKcal } from './nutrition'
import { computeCoach, loadCoachInput } from './coach'

/**
 * Builds the notification text from local data. Runs inside the service worker,
 * so nothing about food or training ever has to go to the push server.
 */

export type PushKind = 'training' | 'meal' | 'weigh' | 'protein' | 'post' | 'test'
export interface PushData {
  kind: PushKind
  meal?: 'breakfast' | 'lunch' | 'dinner'
}
export interface ComposedNotification {
  title: string
  body: string
  /** hash route inside the app */
  path: string
  tag: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

async function today() {
  const date = localDate()
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const [settings, weights, log, workouts, foods] = await Promise.all([
    db.settings.get('app'),
    db.body.orderBy('date').reverse().limit(1).toArray(),
    db.foodLog.where('date').equals(date).toArray(),
    db.workouts.where('startedAt').aboveOrEqual(start.getTime()).toArray(),
    db.foods.orderBy('useCount').reverse().limit(60).toArray(),
  ])
  const weightKg = weights[0]?.weightKg ?? settings?.profile?.bodyWeightKg
  let trainingKcal = 0
  if (workouts.length && weightKg) {
    const ids = [...new Set(workouts.flatMap((w) => w.exerciseIds))]
    const ex = new Map((await db.exercises.bulkGet(ids)).filter((e): e is Exercise => !!e).map((e) => [e.id, e]))
    trainingKcal = workouts.reduce((s, w) => s + (w.endedAt ? workoutKcal(w, ex, weightKg) : 0), 0)
  }
  const targets = settings && weightKg ? dayTargets(settings, weightKg, trainingKcal) : null
  const eaten = sumNutrients(log)
  return { date, settings, weightKg, log, workouts, foods, targets, eaten, weighedToday: weights[0]?.date === date }
}

type Day = Awaited<ReturnType<typeof today>>

function status(d: Day): string {
  if (!d.targets) return 'Trag dein Essen ein, um auf Kurs zu bleiben.'
  const kcal = Math.round(d.targets.kcal - d.eaten.kcal)
  const prot = Math.round(d.targets.protein - d.eaten.protein)
  const k = kcal >= 0 ? `noch ${formatNumber(kcal)} kcal` : `${formatNumber(-kcal)} kcal über dem Ziel`
  const p = prot > 0 ? `${formatNumber(prot)} g Eiweiß offen` : 'Eiweißziel erreicht ✓'
  return `Heute: ${k} · ${p}`
}

/** "z. B. 250 g Magerquark" – from the user's own foods first. */
function suggestion(d: Day, post: boolean): string | undefined {
  if (!d.targets || !d.weightKg || !d.settings?.profile) return undefined
  const remaining = {
    kcal: d.targets.kcal - d.eaten.kcal,
    protein: d.targets.protein - d.eaten.protein,
    carbs: d.targets.carbs - d.eaten.carbs,
    fat: d.targets.fat - d.eaten.fat,
  }
  const finished = d.workouts.filter((w) => w.endedAt)
  const a = adviseMeal({
    now: new Date(),
    goal: d.settings.profile.goal,
    weightKg: d.weightKg,
    remaining: post ? remaining : { ...remaining, protein: Math.max(remaining.protein, 16) },
    target: d.targets,
    eatenToday: d.eaten,
    lastWorkout: post ? finished[finished.length - 1] : undefined,
    activeWorkout: post,
    trainedToday: d.workouts.length > 0,
    myFoods: d.foods,
  })
  const s = a?.suggestions[0]
  return s ? s.parts.map((p) => `${formatNumber(p.grams)} g ${p.food.name}`).join(' + ') : undefined
}

/** Protein-dense snack – prefers foods the user eats often. */
function proteinSnack(d: Day, protein: number): string | undefined {
  const ids = new Set(d.foods.map((f) => f.id))
  const pool = [...d.foods, ...BUILTIN_FOODS.filter((f) => !ids.has(f.id))].filter(
    (f) => f.per100.protein / Math.max(1, f.per100.kcal) >= 0.1 && (f.per100.fat * 9) / Math.max(1, f.per100.kcal) < 0.4,
  )
  const f = pool.sort((a, b) => b.useCount - a.useCount)[0]
  if (!f) return undefined
  const serving = f.servingG ?? 100
  const grams = Math.round(Math.min(serving * 2, Math.max(serving * 0.5, (protein / f.per100.protein) * 100)) / 5) * 5
  return `${formatNumber(grams)} g ${f.name} (≈ ${formatNumber(Math.round((f.per100.protein * grams) / 100))} g Eiweiß)`
}

export async function composeNotification(data: PushData): Promise<ComposedNotification> {
  const d = await today()
  const trained = d.workouts.some((w) => w.endedAt)
  switch (data.kind) {
    case 'test':
      return { title: 'Push funktioniert ✓', body: 'So erinnert dich Plates an Training, Essen und Eiweiß.', path: '#/profile/reminders', tag: 'test' }

    case 'training': {
      if (trained) return { title: 'Heute schon trainiert 💪', body: status(d), path: '#/nutrition', tag: 'training' }
      const routines = await db.routines.orderBy('order').toArray()
      const last = await db.workouts.orderBy('startedAt').reverse().filter((w) => !!w.endedAt && !!w.routineId).first()
      const next = routines.length ? routines[(Math.max(-1, routines.findIndex((r) => r.id === last?.routineId)) + 1) % routines.length] : undefined
      // one coach line: a stalled lift in today's plan beats generic tips
      let tip = ''
      try {
        const coach = computeCoach(await loadCoachInput())
        const inPlan = new Set(next?.exercises.map((e) => e.exerciseId) ?? [])
        const t =
          coach.insights.find((i) => i.id.startsWith('stall-') && inPlan.has(i.id.slice(6))) ??
          coach.insights.find((i) => i.area === 'training' && i.tone !== 'win' && !i.id.startsWith('goal'))
        if (t) tip = t.id.startsWith('stall-') ? `Coach: ${t.title} – heute ein leichteres Training.` : `Coach: ${t.title}.`
      } catch {
        // tips are optional
      }
      return {
        title: 'Zeit fürs Training 🏋️',
        body: `${next ? `„${next.name}“ ist dran.` : 'Heute ist Trainingstag.'} ${tip || (d.targets ? status(d) : '')}`.trim(),
        path: '#/training',
        tag: 'training',
      }
    }

    case 'meal': {
      const meal = (data.meal ?? 'lunch') as MealType
      const label = MEALS.find((m) => m.id === meal)?.label ?? 'Mahlzeit'
      const logged = d.log.some((e) => e.meal === meal)
      if (logged) return { title: `${label} ✓`, body: status(d), path: '#/nutrition', tag: `meal-${meal}` }
      return {
        title: `${label} eintragen 🍽️`,
        body: `Foto machen – Plates erkennt den Rest. ${status(d)}`,
        path: `#/nutrition/add?meal=${meal}`,
        tag: `meal-${meal}`,
      }
    }

    case 'weigh':
      return d.weighedToday
        ? { title: 'Gewicht eingetragen ✓', body: status(d), path: '#/stats/body', tag: 'weigh' }
        : { title: 'Kurz wiegen ⚖️', body: 'Morgens, nüchtern – so bleibt dein Kalorienziel genau.', path: '#/stats/body', tag: 'weigh' }

    case 'protein': {
      if (!d.targets) return { title: 'Wie war dein Tag?', body: 'Trag kurz dein Essen ein.', path: '#/nutrition', tag: 'protein' }
      const open = Math.round(d.targets.protein - d.eaten.protein)
      if (open <= 10) return { title: 'Eiweißziel erreicht ✓', body: `${formatNumber(Math.round(d.eaten.protein))} g heute – stark!`, path: '#/nutrition', tag: 'protein' }
      const s = proteinSnack(d, Math.min(open, 40))
      return { title: `Noch ${formatNumber(open)} g Eiweiß offen`, body: s ? `Zum Beispiel: ${s}` : status(d), path: '#/nutrition', tag: 'protein' }
    }

    case 'post': {
      const grams = d.weightKg ? Math.round(Math.min(45, Math.max(20, 0.35 * d.weightKg))) : 30
      const s = suggestion(d, true)
      return {
        title: 'Mahlzeit nach dem Training 🍗',
        body: `${grams} g Eiweiß + Kohlenhydrate für die Regeneration.${s ? ` Z. B. ${s}` : ''}`,
        path: '#/nutrition',
        tag: 'post',
      }
    }
  }
}
