import type { Food, Goal, Nutrients, Workout } from '../db/types'
import { BUILTIN_FOODS } from './foods'
import { scale } from './nutrition'

/**
 * Rule-based "what should I eat now" – evidence-based sports nutrition basics,
 * filled with foods the user actually eats.
 */

export type AdviceKind = 'post' | 'pre' | 'protein' | 'evening' | 'over'

export interface Suggestion {
  parts: { food: Food; grams: number }[]
  total: Nutrients
}

export interface Advice {
  kind: AdviceKind
  title: string
  text: string
  suggestions: Suggestion[]
}

const proteinDensity = (f: Food) => f.per100.protein / Math.max(1, f.per100.kcal) // g per kcal
const carbShare = (f: Food) => (f.per100.carbs * 4) / Math.max(1, f.per100.kcal)
const fatShare = (f: Food) => (f.per100.fat * 9) / Math.max(1, f.per100.kcal)
const portion = (f: Food) => f.servingG ?? 100

/** User's foods first (by use), then built-ins as fallback. Drinks/sweets out. */
function pool(mine: Food[]): Food[] {
  const own = [...mine].filter((f) => f.per100.kcal > 20).sort((a, b) => b.useCount - a.useCount)
  const ids = new Set(own.map((f) => f.id))
  const ok = new Set(['fleisch', 'fisch', 'milch', 'kaese', 'brot', 'getreide', 'kartoffel', 'huelsen', 'obst', 'sport'])
  const avoid = /Wurst|Würstchen|Salami|Bacon|Schinken|Leberkäse|Schnitzel \(paniert|Nuggets|Schweinebauch|Ente|Pommes|Kroketten|Croissant|Bratkartoffeln|Kartoffelsalat|Pudding|Fruchtjoghurt|Sahne|Crème|Rosinen|Datteln|Knuspermüsli|Cornflakes|Calamari|Fischstäbchen|Matjes|Makrele|\(roh\)/
  return [...own, ...BUILTIN_FOODS.filter((f) => !ids.has(f.id) && ok.has(f.category ?? '') && !avoid.test(f.name))]
}

const round5 = (g: number) => Math.max(5, Math.round(g / 5) * 5)

function combine(parts: { food: Food; grams: number }[]): Suggestion {
  const total = parts.reduce<Nutrients>(
    (a, p) => {
      const n = scale(p.food.per100, p.grams)
      return { kcal: a.kcal + n.kcal, protein: a.protein + n.protein, carbs: a.carbs + n.carbs, fat: a.fat + n.fat }
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
  return { parts, total }
}

/** Portion of a protein food that gives ~targetProtein, limited to 0.5–2 servings. */
function proteinPortion(f: Food, targetProtein: number) {
  const g = (targetProtein / Math.max(0.1, f.per100.protein)) * 100
  return round5(Math.min(portion(f) * 2, Math.max(portion(f) * 0.5, g)))
}

function pickDistinct(list: Food[], n: number): Food[] {
  const out: Food[] = []
  const seen = new Set<string>()
  for (const f of list) {
    const key = f.name.split(/[ (]/)[0].toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(f)
    if (out.length >= n) break
  }
  return out
}

export function adviseMeal(opts: {
  now: Date
  goal: Goal
  weightKg: number
  remaining: Nutrients
  target: Nutrients
  eatenToday: Nutrients
  lastWorkout?: Workout
  activeWorkout?: boolean
  /** typical training hour (0–23) if the user usually trains at a fixed time */
  usualHour?: number
  trainedToday: boolean
  myFoods: Food[]
}): Advice | null {
  const { now, remaining, weightKg } = opts
  const foods = pool(opts.myFoods)
  const proteinFoods = foods.filter((f) => proteinDensity(f) >= 0.08 && fatShare(f) < 0.5)
  const carbFoods = foods.filter((f) => carbShare(f) >= 0.6 && f.per100.kcal >= 40)
  const hour = now.getHours() + now.getMinutes() / 60
  const minsSinceWorkout = opts.lastWorkout?.endedAt ? (now.getTime() - opts.lastWorkout.endedAt) / 60000 : Infinity
  const postProtein = Math.round(Math.min(45, Math.max(20, 0.35 * weightKg)))

  if (remaining.kcal < -150) {
    return {
      kind: 'over',
      title: 'Kalorienziel für heute erreicht',
      text: 'Wenn du noch Hunger hast: Gemüse, Salat oder ein eiweißreicher Snack mit wenig Kalorien (z. B. Magerquark) halten dich auf Kurs.',
      suggestions: [],
    }
  }

  // ── Right after training (or during) ──
  if (opts.activeWorkout || minsSinceWorkout < 120) {
    const carbTarget = opts.goal === 'fat_loss' ? 30 : 60
    const suggestions = pickDistinct(proteinFoods, 3).map((pf, i) => {
      const cf = carbFoods[i % Math.max(1, carbFoods.length)]
      const parts = [{ food: pf, grams: proteinPortion(pf, postProtein) }]
      if (cf) parts.push({ food: cf, grams: round5(Math.min(portion(cf) * 2, (carbTarget / Math.max(1, cf.per100.carbs)) * 100)) })
      return combine(parts)
    })
    return {
      kind: 'post',
      title: opts.activeWorkout ? 'Nach dem Training' : 'Jetzt: Mahlzeit nach dem Training',
      text: `Innerhalb von ~2 Stunden: ${postProtein} g Eiweiß für die Regeneration${
        opts.goal === 'fat_loss' ? ' und etwas Kohlenhydrate' : ' plus Kohlenhydrate, um die Speicher aufzufüllen'
      }.`,
      suggestions,
    }
  }

  // ── Before training ──
  if (!opts.trainedToday && opts.usualHour !== undefined) {
    const until = opts.usualHour - hour
    if (until > 0.75 && until <= 3) {
      const light = until < 1.5
      const suggestions = pickDistinct(carbFoods.filter((f) => fatShare(f) < 0.25), 3).map((cf, i) => {
        const pf = proteinFoods.filter((f) => fatShare(f) < 0.3)[i]
        const parts = [{ food: cf, grams: round5(Math.min(portion(cf) * 1.5, ((light ? 30 : 50) / Math.max(1, cf.per100.carbs)) * 100)) }]
        if (pf && !light) parts.push({ food: pf, grams: proteinPortion(pf, 20) })
        return combine(parts)
      })
      return {
        kind: 'pre',
        title: `Vor dem Training (ca. ${Math.round(opts.usualHour)} Uhr)`,
        text: light
          ? 'Weniger als 1,5 Stunden bis zum Training: ein leicht verdaulicher Snack mit schnellen Kohlenhydraten, wenig Fett und Ballaststoffen.'
          : '1,5–3 Stunden vorher: Kohlenhydrate für Energie und etwas Eiweiß, wenig Fett – dann liegt nichts schwer im Magen.',
        suggestions,
      }
    }
  }

  // ── Protein behind schedule ──
  const dayFrac = Math.min(1, Math.max(0, (hour - 7) / 14)) // 7–21 Uhr
  const proteinBehind = opts.target.protein * dayFrac - opts.eatenToday.protein
  if (remaining.protein > 15 && (hour >= 17 || proteinBehind > 30)) {
    const need = Math.min(50, Math.round(remaining.protein))
    const suggestions = pickDistinct(
      [...proteinFoods].sort((a, b) => proteinDensity(b) - proteinDensity(a)),
      3,
    ).map((pf) => combine([{ food: pf, grams: proteinPortion(pf, Math.min(need, 40)) }]))
    return {
      kind: hour >= 19 ? 'evening' : 'protein',
      title: `Noch ${Math.round(remaining.protein)} g Eiweiß offen`,
      text:
        hour >= 19
          ? 'Ein eiweißreicher Abendsnack hilft dir, dein Ziel zu erreichen – z. B. Quark oder Skyr, die lange sättigen.'
          : 'Du liegst beim Eiweiß hinter deinem Tagesplan. Baue in die nächste Mahlzeit eine gute Eiweißquelle ein.',
      suggestions: suggestions.filter((s) => s.total.kcal <= Math.max(150, remaining.kcal + 100)),
    }
  }
  return null
}

/** Typical training hour from past workouts (median), if the user is consistent (≥ 4 workouts). */
export function usualTrainingHour(workouts: Workout[]): number | undefined {
  const hours = workouts
    .filter((w) => w.endedAt)
    .slice(-20)
    .map((w) => {
      const d = new Date(w.startedAt)
      return d.getHours() + d.getMinutes() / 60
    })
    .sort((a, b) => a - b)
  if (hours.length < 4) return undefined
  const mid = hours[Math.floor(hours.length / 2)]
  const spread = hours[Math.floor(hours.length * 0.75)] - hours[Math.floor(hours.length * 0.25)]
  return spread <= 3 ? mid : undefined
}
