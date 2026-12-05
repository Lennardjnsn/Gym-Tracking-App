import { dateToTime, localDate } from './dates'
import { db } from '../db/db'
import type { BodyEntry, Exercise, FoodLogEntry, Goal, MuscleGroup, Settings, Workout } from '../db/types'
import { DEFAULT_SETTINGS } from '../db/types'
import { doneWorkingSets, estimate1RM, setVolume } from './calc'
import { formatNumber } from './format'
import { weekStart, weeklyGoalOf } from './week'
import { dayTargets, workoutKcal } from './nutrition'
import { nextTarget, plateauLength, type Session } from './progression'

/**
 * The coach: reads everything the user logs (training, food, body weight) and turns it into
 * a few prioritised, actionable insights plus the numbers for the overview page.
 * Pure function of the local data – nothing is stored or sent anywhere.
 */

const DAY = 86400000

export type InsightArea = 'training' | 'ernaehrung' | 'koerper'
export type InsightTone = 'win' | 'tip' | 'warn'

export interface Insight {
  id: string
  area: InsightArea
  tone: InsightTone
  title: string
  text: string
  /** higher = shown first */
  prio: number
  action?: { label: string; path: string }
}

export interface WeekStats {
  start: number
  workouts: number
  sets: number
  volumeKg: number
  prs: number
  /** days with any food logged */
  daysLogged: number
  kcalAvg?: number
  proteinAvg?: number
  /** logged days within ±10 % of the kcal target */
  kcalOnTarget: number
  /** logged days reaching ≥ 90 % of the protein target */
  proteinOnTarget: number
  weightAvg?: number
}

export interface MuscleRegionStat {
  id: RegionId
  label: string
  sets: number
}

export interface NutritionDay {
  date: string
  kcal: number
  protein: number
  logged: boolean
  targetKcal?: number
  targetProtein?: number
}

export interface CoachReport {
  insights: Insight[]
  thisWeek: WeekStats
  lastWeek: WeekStats
  lastWeekSoFar: WeekStats
  /** last 8 weeks, oldest first */
  weeks: { start: number; workouts: number; volumeKg: number }[]
  weeklyGoal: number
  /** hard sets per region, rolling 7 days */
  muscles: MuscleRegionStat[]
  /** last 7 days incl. today, oldest first */
  nutrition: NutritionDay[]
  /** kg per week from the last ~3 weeks of weigh-ins */
  weightRate?: number
  hasTraining: boolean
  hasFood: boolean
  goal?: Goal
}

type RegionId = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core'

export const REGIONS: { id: RegionId; label: string; muscles: MuscleGroup[] }[] = [
  { id: 'chest', label: 'Brust', muscles: ['chest'] },
  { id: 'back', label: 'Rücken', muscles: ['back', 'lats', 'traps', 'lower_back'] },
  { id: 'shoulders', label: 'Schultern', muscles: ['shoulders', 'rear_delts'] },
  { id: 'arms', label: 'Arme', muscles: ['biceps', 'triceps', 'forearms'] },
  { id: 'legs', label: 'Beine & Po', muscles: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'] },
  { id: 'core', label: 'Bauch', muscles: ['abs', 'obliques'] },
]
const regionOf = new Map<MuscleGroup, RegionId>(REGIONS.flatMap((r) => r.muscles.map((m) => [m, r.id] as const)))

const dateOf = (t: number) => localDate(new Date(t))
const kg1 = (v: number) => formatNumber(Math.round(v * 10) / 10)

export interface CoachInput {
  workouts: Workout[]
  exercises: Map<string, Exercise>
  food: FoodLogEntry[]
  /** entries with weightKg, any order */
  weights: BodyEntry[]
  settings: Settings
  now?: number
}

/** Least-squares slope in kg per week. */
function weeklySlope(points: { t: number; v: number }[]): number | undefined {
  if (points.length < 3) return undefined
  const span = points[points.length - 1].t - points[0].t
  if (span < 9 * DAY) return undefined
  const n = points.length
  const mx = points.reduce((s, p) => s + p.t, 0) / n
  const my = points.reduce((s, p) => s + p.v, 0) / n
  let num = 0
  let den = 0
  for (const p of points) {
    num += (p.t - mx) * (p.v - my)
    den += (p.t - mx) ** 2
  }
  return den ? (num / den) * 7 * DAY : undefined
}

function sessionScore(ex: Exercise, sets: ReturnType<typeof doneWorkingSets>): number {
  if (!sets.length) return 0
  if (ex.type === 'weight_reps') return Math.max(...sets.map((s) => estimate1RM(s.weightKg ?? 0, s.reps ?? 0)))
  if (ex.type === 'bodyweight_reps' || ex.type === 'assisted_bodyweight') return Math.max(...sets.map((s) => s.reps ?? 0))
  return Math.max(...sets.map((s) => s.distanceM ?? s.durationSec ?? 0))
}

export function computeCoach(input: CoachInput): CoachReport {
  const now = input.now ?? Date.now()
  const { exercises, settings } = input
  const done = input.workouts.filter((w) => w.endedAt).sort((a, b) => a.startedAt - b.startedAt)
  const goal = settings.profile?.goal
  const weeklyGoal = Math.max(1, weeklyGoalOf(settings))
  const today = dateOf(now)
  const curWeek = weekStart(now)
  const prevWeek = weekStart(curWeek - 3 * DAY)

  // ── weights & targets per day
  const weights = input.weights.filter((w) => w.weightKg != null).sort((a, b) => a.date.localeCompare(b.date))
  const weightAt = (date: string) =>
    [...weights].reverse().find((w) => w.date <= date)?.weightKg ?? weights[0]?.weightKg ?? settings.profile?.bodyWeightKg

  // ── per workout: PRs, volume, sets; per exercise: sessions
  const best = new Map<string, number>()
  const prTimes: number[] = []
  const sessions = new Map<string, Session[]>() // newest first after the loop
  const perWeek = new Map<number, { workouts: number; volumeKg: number; sets: number }>()
  for (const w of done) {
    const ws = weekStart(w.startedAt)
    const agg = perWeek.get(ws) ?? { workouts: 0, volumeKg: 0, sets: 0 }
    agg.workouts++
    for (const we of w.exercises) {
      const ex = exercises.get(we.exerciseId)
      const ds = doneWorkingSets(we.sets)
      agg.sets += ds.length
      if (!ex || !ds.length) continue
      agg.volumeKg += ds.reduce((s, x) => s + setVolume(ex.type, x), 0)
      const score = sessionScore(ex, ds)
      if (score > 0) {
        const prev = best.get(ex.id)
        if (prev !== undefined && score > prev + 1e-9) prTimes.push(w.startedAt)
        if (prev === undefined || score > prev) best.set(ex.id, score)
      }
      const list = sessions.get(ex.id) ?? []
      list.unshift({ t: w.startedAt, sets: ds, repMin: we.repMin, repMax: we.repMax })
      sessions.set(ex.id, list)
    }
    perWeek.set(ws, agg)
  }

  // ── food per day
  const foodByDate = new Map<string, { kcal: number; protein: number }>()
  for (const f of input.food) {
    const d = foodByDate.get(f.date) ?? { kcal: 0, protein: 0 }
    d.kcal += f.kcal
    d.protein += f.protein
    foodByDate.set(f.date, d)
  }
  const trainingKcalOn = (date: string, wKg: number) => {
    const start = dateToTime(date) - 12 * 3600000
    return done.filter((w) => w.startedAt >= start && w.startedAt < start + DAY).reduce((s, w) => s + workoutKcal(w, exercises, wKg), 0)
  }
  const targetsOn = (date: string) => {
    const wKg = weightAt(date)
    return wKg ? dayTargets(settings, wKg, trainingKcalOn(date, wKg)) : null
  }

  const weekStats = (start: number, cut?: number): WeekStats => {
    const end = cut ?? weekStart(start + 8 * DAY)
    const agg = perWeek.get(start)
    let daysLogged = 0
    let kcal = 0
    let protein = 0
    let kcalOnTarget = 0
    let proteinOnTarget = 0
    for (let t = start + 12 * 3600000; t < end; t += DAY) {
      const date = dateOf(t)
      if (date > today) break
      const f = foodByDate.get(date)
      if (!f || date === today) continue // today is still in progress
      daysLogged++
      kcal += f.kcal
      protein += f.protein
      const tg = targetsOn(date)
      if (tg) {
        if (Math.abs(f.kcal - tg.kcal) <= tg.kcal * 0.1) kcalOnTarget++
        if (f.protein >= tg.protein * 0.9) proteinOnTarget++
      }
    }
    const ws = weights.filter((w) => {
      const t = dateToTime(w.date)
      return t >= start && t < end
    })
    return {
      start,
      workouts: agg?.workouts ?? 0,
      sets: agg?.sets ?? 0,
      volumeKg: agg?.volumeKg ?? 0,
      prs: prTimes.filter((t) => t >= start && t < end).length,
      daysLogged,
      kcalAvg: daysLogged ? kcal / daysLogged : undefined,
      proteinAvg: daysLogged ? protein / daysLogged : undefined,
      kcalOnTarget,
      proteinOnTarget,
      weightAvg: ws.length ? ws.reduce((s, w) => s + w.weightKg!, 0) / ws.length : undefined,
    }
  }
  const thisWeek = weekStats(curWeek)
  const lastWeek = weekStats(prevWeek)
  // same point of last week, for fair deltas while the current week is still running
  const lastWeekSoFar = weekStats(prevWeek, prevWeek + (now - curWeek))

  const weeks: CoachReport['weeks'] = []
  for (let i = 7, ws = curWeek; i >= 0; i--) {
    weeks.unshift({ start: ws, workouts: perWeek.get(ws)?.workouts ?? 0, volumeKg: perWeek.get(ws)?.volumeKg ?? 0 })
    ws = weekStart(ws - 3 * DAY)
  }

  // ── muscle regions, rolling 7 days (primary = 1 set, secondary = ½)
  const regionSets = new Map<RegionId, number>()
  const regionSets14 = new Map<RegionId, number>()
  for (const w of done) {
    if (w.startedAt < now - 14 * DAY) continue
    const recent = w.startedAt >= now - 7 * DAY
    for (const we of w.exercises) {
      const ex = exercises.get(we.exerciseId)
      const n = doneWorkingSets(we.sets).length
      if (!ex || !n) continue
      const add = (m: MuscleGroup, f: number) => {
        const r = regionOf.get(m)
        if (!r) return
        regionSets14.set(r, (regionSets14.get(r) ?? 0) + n * f)
        if (recent) regionSets.set(r, (regionSets.get(r) ?? 0) + n * f)
      }
      const regionsHit = new Set<RegionId>()
      add(ex.primaryMuscle, 1)
      const pr = regionOf.get(ex.primaryMuscle)
      if (pr) regionsHit.add(pr)
      for (const m of ex.secondaryMuscles ?? []) {
        const r = regionOf.get(m)
        if (r && !regionsHit.has(r)) {
          regionsHit.add(r)
          add(m, 0.5)
        }
      }
    }
  }
  const muscles = REGIONS.map((r) => ({ id: r.id, label: r.label, sets: Math.round((regionSets.get(r.id) ?? 0) * 2) / 2 }))

  // ── nutrition, last 7 days
  const nutrition: NutritionDay[] = []
  for (let i = 6; i >= 0; i--) {
    const date = dateOf(dateToTime(today) - i * DAY)
    const f = foodByDate.get(date)
    const tg = targetsOn(date)
    nutrition.push({ date, kcal: f?.kcal ?? 0, protein: f?.protein ?? 0, logged: !!f, targetKcal: tg?.kcal, targetProtein: tg?.protein })
  }

  // ── weight trend
  const recentWeights = weights.filter((w) => dateToTime(w.date) >= now - 28 * DAY).map((w) => ({ t: dateToTime(w.date), v: w.weightKg! }))
  const weightRate = weeklySlope(recentWeights)
  const currentWeight = weights[weights.length - 1]?.weightKg ?? settings.profile?.bodyWeightKg

  // ─────────────────────────── insights ───────────────────────────
  const out: Insight[] = []
  const push = (i: Insight) => out.push(i)
  const hasTraining = done.length > 0
  const hasFood = input.food.length > 0
  const lastWorkout = done[done.length - 1]
  const daysSince = lastWorkout ? Math.floor((dateToTime(today) - dateToTime(dateOf(lastWorkout.startedAt))) / DAY) : undefined
  const dow = (new Date(now).getDay() + 6) % 7 // Mon = 0
  const daysLeft = 7 - dow // incl. today

  if (!hasTraining) {
    push({ id: 'first', area: 'training', tone: 'tip', prio: 90, title: 'Los geht’s mit dem ersten Training', text: 'Sobald du trainierst, erkennt Plates deine Fortschritte, schlägt dir Gewichte vor und sagt dir, wann du steigern oder entlasten solltest.', action: { label: 'Training starten', path: '/training' } })
  }

  // frequency & week goal
  if (hasTraining && daysSince != null && daysSince >= 5) {
    push({ id: 'gap', area: 'training', tone: 'warn', prio: 85 + Math.min(10, daysSince - 5), title: `${daysSince} Tage ohne Training`, text: daysSince >= 14 ? 'Kein Problem – starte etwas leichter. Plates nimmt beim Einstieg automatisch ca. 10 % Gewicht raus.' : 'Ein kurzes Training reicht heute schon, um dranzubleiben. Jede Einheit zählt für deine Serie.', action: { label: 'Training starten', path: '/training' } })
  }
  const left = weeklyGoal - thisWeek.workouts
  if (hasTraining && left <= 0) {
    push({ id: 'goal-done', area: 'training', tone: 'win', prio: 60, title: 'Wochenziel geschafft 🎉', text: thisWeek.workouts > weeklyGoal ? `${thisWeek.workouts} Trainings – mehr als geplant. Gönn dir auch Erholung, da wachsen die Muskeln.` : `${thisWeek.workouts} von ${weeklyGoal} Trainings. Genau so baut man Fortschritt auf.` })
  } else if (hasTraining && left > 0 && left <= daysLeft) {
    const tight = left >= daysLeft - 1
    push({ id: 'goal-left', area: 'training', tone: tight ? 'warn' : 'tip', prio: tight ? 75 : 40, title: `Noch ${left} ${left === 1 ? 'Training' : 'Trainings'} bis zum Wochenziel`, text: `${daysLeft === 1 ? 'Heute ist der letzte Tag' : `${daysLeft} Tage bleiben`} diese Woche.${tight ? ' Plane es am besten gleich fest ein.' : ''}`, action: { label: 'Training starten', path: '/training' } })
  }

  // records this week
  if (thisWeek.prs > 0) {
    push({ id: 'prs', area: 'training', tone: 'win', prio: 70, title: `${thisWeek.prs} ${thisWeek.prs === 1 ? 'neuer Rekord' : 'neue Rekorde'} diese Woche 🏆`, text: lastWeek.prs ? `Letzte Woche waren es ${lastWeek.prs}. Du wirst stärker!` : 'Dein Training wirkt – weiter so.', action: { label: 'Verlauf ansehen', path: '/history' } })
  }

  // strength progress & plateaus per exercise (weight exercises, active in the last 6 weeks)
  const progress: { ex: Exercise; pct: number }[] = []
  const stalls: { ex: Exercise; n: number; heavier: boolean }[] = []
  for (const [id, list] of sessions) {
    const ex = exercises.get(id)
    if (!ex || ex.type !== 'weight_reps' || !list.length || list[0].t < now - 42 * DAY) continue
    const win = list.filter((s) => s.t >= now - 42 * DAY)
    if (win.length >= 3) {
      const first = Math.max(...win.slice(-1).map((s) => sessionScore(ex, s.sets)))
      const lastBest = Math.max(...win.slice(0, 2).map((s) => sessionScore(ex, s.sets)))
      if (first > 0) progress.push({ ex, pct: lastBest / first - 1 })
    }
    const n = plateauLength(list)
    if (n >= 3) stalls.push({ ex, n, heavier: !!nextTarget(ex.type, list[0].sets, list[0].repMin, list[0].repMax, settings.defaultWeightIncrementKg)?.heavier })
  }
  const stalled = new Set(stalls.map((s) => s.ex.id))
  progress.sort((a, b) => b.pct - a.pct)
  const topProgress = progress.filter((p) => p.pct >= 0.04 && !stalled.has(p.ex.id)).slice(0, 2)
  if (topProgress.length) {
    const [a, b] = topProgress
    push({ id: 'progress', area: 'training', tone: 'win', prio: 55, title: `${a.ex.name}: +${Math.round(a.pct * 100)} % Kraft`, text: `Geschätztes Maximalgewicht in den letzten Wochen${b ? `, ${b.ex.name} +${Math.round(b.pct * 100)} %` : ''}. Die Progression funktioniert.`, action: { label: 'Details', path: `/exercises/${a.ex.id}` } })
  }
  stalls.sort((a, b) => b.n - a.n)
  for (const s of stalls.slice(0, 3)) {
    if (s.heavier) {
      push({ id: `heavier-${s.ex.id}`, area: 'training', tone: 'tip', prio: 63, title: `${s.ex.name}: mehr Gewicht!`, text: `Seit ${s.n} Trainings dasselbe Gewicht – und du schaffst alle Wiederholungen. Plates schlägt dir beim nächsten Mal +${formatNumber(settings.defaultWeightIncrementKg)} kg vor.`, action: { label: 'Verlauf', path: `/exercises/${s.ex.id}` } })
      continue
    }
    push({ id: `stall-${s.ex.id}`, area: 'training', tone: 'tip', prio: 65, title: `${s.ex.name} stagniert`, text: `Seit ${s.n} Trainings kein neuer Bestwert. Plates schlägt beim nächsten Mal ein leichteres Training vor (−10 %) – danach geht es meist wieder bergauf. Auch gut: mehr Schlaf und genug Eiweiß.`, action: { label: 'Verlauf', path: `/exercises/${s.ex.id}` } })
  }

  // muscle balance (only with enough recent training)
  const recentWorkouts = done.filter((w) => w.startedAt >= now - 14 * DAY).length
  if (recentWorkouts >= 3) {
    const neglected = REGIONS.filter((r) => ['chest', 'back', 'shoulders', 'legs'].includes(r.id) && (regionSets14.get(r.id) ?? 0) < 1)
    if (neglected.length) {
      const names = neglected.map((r) => r.label)
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}` : names[0]
      push({ id: 'neglect', area: 'training', tone: 'tip', prio: 58, title: `${list} ${names.length === 1 ? 'kam' : 'kamen'} zu kurz`, text: `In den letzten 2 Wochen gab es dafür kaum Sätze. Ein ausgewogener Plan beugt Verletzungen vor und sieht besser aus.`, action: { label: 'Pläne ansehen', path: '/programs' } })
    }
    const pushSets = (regionSets14.get('chest') ?? 0) + (regionSets14.get('shoulders') ?? 0)
    const pullSets = regionSets14.get('back') ?? 0
    if (pushSets >= 10 && pullSets > 0 && pushSets > pullSets * 1.8) {
      push({ id: 'pushpull', area: 'training', tone: 'tip', prio: 45, title: 'Mehr ziehen als drücken', text: `${formatNumber(Math.round(pushSets))} Sätze Drücken vs. ${formatNumber(Math.round(pullSets))} Sätze Rücken in 2 Wochen. Ein paar Sätze Rudern oder Klimmzüge mehr halten die Schultern gesund.` })
    }
    const low = muscles.filter((m) => ['chest', 'back', 'legs'].includes(m.id) && m.sets > 0 && m.sets < 6)
    if (!neglected.length && low.length && (goal === 'hypertrophy' || goal === 'strength')) {
      push({ id: 'volume', area: 'training', tone: 'tip', prio: 35, title: 'Mehr Sätze für mehr Muskeln', text: `${low.map((m) => `${m.label} ${formatNumber(m.sets)}`).join(', ')} Sätze diese Woche. Für Muskelaufbau sind etwa 10–20 harte Sätze pro Muskel und Woche ideal.` })
    }
  }

  // recovery
  const trainingDays7 = new Set(done.filter((w) => w.startedAt >= now - 7 * DAY).map((w) => dateOf(w.startedAt))).size
  if (trainingDays7 >= 6) {
    push({ id: 'rest', area: 'training', tone: 'tip', prio: 50, title: 'Plan einen Ruhetag ein', text: `${trainingDays7} Trainingstage in 7 Tagen. Muskeln wachsen in der Pause – ein freier Tag macht dich stärker, nicht schwächer.` })
  }
  // long hard block → lighter week
  const lastWeeks = weeks.slice(-7, -1)
  if (lastWeeks.length === 6 && lastWeeks.every((w) => w.workouts >= weeklyGoal) && lastWeeks.every((w) => w.volumeKg > 0)) {
    const minV = Math.min(...lastWeeks.map((w) => w.volumeKg))
    const maxV = Math.max(...lastWeeks.map((w) => w.volumeKg))
    if (minV > maxV * 0.75) {
      push({ id: 'deload-week', area: 'training', tone: 'tip', prio: 42, title: '6 starke Wochen am Stück 💪', text: 'Zeit für eine leichtere Woche: gleiche Übungen, ca. die Hälfte der Sätze. Danach bist du frischer und stärker.' })
    }
  }

  // ── nutrition
  const tgToday = targetsOn(today)
  if (!tgToday && settings.onboarded) {
    push({ id: 'setup-food', area: 'ernaehrung', tone: 'tip', prio: 30, title: 'Kalorienbedarf berechnen', text: 'Mit Größe, Alter und Aktivität passt Plates deine Ziele an jedes Training an – und kann dir sagen, ob du genug isst.', action: { label: 'Einrichten', path: '/nutrition/setup' } })
  }
  const past7 = nutrition.filter((d) => d.date !== today)
  const logged = past7.filter((d) => d.logged)
  if (tgToday && hasFood) {
    if (logged.length === 0) {
      push({ id: 'log-gap', area: 'ernaehrung', tone: 'warn', prio: 55, title: 'Ernährung eine Woche nicht eingetragen', text: 'Schon 3 Tage pro Woche reichen, damit Plates sieht, ob deine Kalorien zum Ziel passen. Tipp: Lieblingsgerichte als Rezept speichern.', action: { label: 'Essen eintragen', path: '/nutrition/add' } })
    } else if (logged.length >= 3) {
      const withTg = logged.filter((d) => d.targetProtein)
      const pAvg = withTg.reduce((s, d) => s + d.protein, 0) / Math.max(1, withTg.length)
      const pTg = withTg.reduce((s, d) => s + (d.targetProtein ?? 0), 0) / Math.max(1, withTg.length)
      const pHit = withTg.filter((d) => d.protein >= (d.targetProtein ?? 0) * 0.9).length
      if (pTg && pAvg < pTg * 0.85) {
        push({ id: 'protein-low', area: 'ernaehrung', tone: 'tip', prio: 62, title: `Im Schnitt ${formatNumber(Math.round(pAvg))} g Eiweiß – Ziel ${formatNumber(Math.round(pTg))} g`, text: `Es fehlen etwa ${formatNumber(Math.round(pTg - pAvg))} g pro Tag. Einfach dazu: 250 g Skyr (+28 g), 1 Dose Thunfisch (+30 g) oder ein Shake (+25 g).`, action: { label: 'Essen eintragen', path: '/nutrition/add' } })
      } else if (pHit >= Math.min(5, withTg.length) && withTg.length >= 3) {
        push({ id: 'protein-ok', area: 'ernaehrung', tone: 'win', prio: 38, title: `Eiweißziel an ${pHit} von ${withTg.length} Tagen 🥩`, text: 'Damit haben deine Muskeln alles, was sie zum Wachsen brauchen.' })
      }
      const kAvg = withTg.reduce((s, d) => s + d.kcal, 0) / Math.max(1, withTg.length)
      const kTg = withTg.reduce((s, d) => s + (d.targetKcal ?? 0), 0) / Math.max(1, withTg.length)
      if (kTg && Math.abs(kAvg - kTg) > kTg * 0.15) {
        const over = kAvg > kTg
        push({ id: 'kcal-off', area: 'ernaehrung', tone: 'tip', prio: 48, title: `Ø ${formatNumber(Math.round(kAvg))} kcal – ${over ? 'über' : 'unter'} dem Ziel`, text: over ? `Etwa ${formatNumber(Math.round(kAvg - kTg))} kcal mehr als geplant. Kleine Hebel: Getränke, Öl beim Kochen, Snacks am Abend.` : `Etwa ${formatNumber(Math.round(kTg - kAvg))} kcal weniger als geplant${goal === 'hypertrophy' || goal === 'strength' ? ' – so wird Muskelaufbau schwer' : ''}. Falls du nicht alles einträgst, ist das okay – sonst lieber etwas mehr essen.` })
      }
    }
  } else if (tgToday && !hasFood && hasTraining) {
    push({ id: 'start-food', area: 'ernaehrung', tone: 'tip', prio: 33, title: 'Ernährung macht den halben Erfolg', text: 'Trag ein paar Tage dein Essen ein – Plates zeigt dir dann, ob Kalorien und Eiweiß zu deinem Ziel passen.', action: { label: 'Essen eintragen', path: '/nutrition/add' } })
  }

  // ── body: weight trend vs goal
  const lastWeigh = weights[weights.length - 1]
  const weighDays = lastWeigh ? Math.floor((dateToTime(today) - dateToTime(lastWeigh.date)) / DAY) : undefined
  if (weightRate != null && currentWeight && goal) {
    const pct = weightRate / currentWeight
    const rateTxt = `${weightRate >= 0 ? '+' : '−'}${kg1(Math.abs(weightRate))} kg/Woche`
    if (goal === 'hypertrophy' || goal === 'strength') {
      if (weightRate < 0.05) {
        push({ id: 'bulk-flat', area: 'koerper', tone: 'tip', prio: 64, title: `Gewicht ${weightRate < -0.1 ? 'sinkt' : 'stagniert'} (${rateTxt})`, text: 'Für Muskelaufbau solltest du langsam zunehmen (ca. +0,25 kg/Woche). Iss etwa 150–200 kcal mehr pro Tag – z. B. eine Handvoll Nüsse oder eine Banane mit Erdnussbutter.', action: { label: 'Kalorienziel anpassen', path: '/nutrition/setup' } })
      } else if (pct > 0.006) {
        push({ id: 'bulk-fast', area: 'koerper', tone: 'tip', prio: 52, title: `Du nimmst schnell zu (${rateTxt})`, text: 'Mehr als ca. 0,5 % pro Woche ist oft schon Fett. Etwa 150 kcal weniger am Tag halten den Aufbau sauber.', action: { label: 'Kalorienziel anpassen', path: '/nutrition/setup' } })
      } else {
        push({ id: 'bulk-ok', area: 'koerper', tone: 'win', prio: 36, title: `Perfektes Aufbau-Tempo (${rateTxt})`, text: 'Langsam und stetig – so baust du Muskeln auf, ohne viel Fett.' })
      }
    } else if (goal === 'fat_loss') {
      if (weightRate > -0.1) {
        push({ id: 'cut-flat', area: 'koerper', tone: 'tip', prio: 66, title: `Gewicht sinkt nicht (${rateTxt})`, text: 'Iss etwa 150–200 kcal weniger pro Tag oder geh täglich 3.000 Schritte mehr. Wichtig: Eiweiß hoch halten, damit die Muskeln bleiben.', action: { label: 'Kalorienziel anpassen', path: '/nutrition/setup' } })
      } else if (pct < -0.01) {
        push({ id: 'cut-fast', area: 'koerper', tone: 'warn', prio: 68, title: `Zu schnell abgenommen (${rateTxt})`, text: 'Mehr als 1 % pro Woche kostet oft Muskeln und Kraft. Iss etwa 200 kcal mehr – nachhaltig ist schneller am Ziel.', action: { label: 'Kalorienziel anpassen', path: '/nutrition/setup' } })
      } else {
        push({ id: 'cut-ok', area: 'koerper', tone: 'win', prio: 46, title: `Ideales Abnehm-Tempo (${rateTxt})`, text: 'Du verlierst Fett, ohne Muskeln zu opfern. Genau so weitermachen.' })
      }
    } else if (Math.abs(weightRate) > 0.3) {
      push({ id: 'maint-drift', area: 'koerper', tone: 'tip', prio: 40, title: `Gewicht ${weightRate > 0 ? 'steigt' : 'sinkt'} (${rateTxt})`, text: `Für dein Ziel „Fit bleiben“ ist das etwas viel. ${weightRate > 0 ? 'Etwa 150 kcal weniger' : 'Etwa 150 kcal mehr'} pro Tag halten das Gewicht stabil.` })
    }
    const target = settings.bodyGoalKg
    if (target && Math.abs(target - currentWeight) >= 0.5 && Math.sign(target - currentWeight) === Math.sign(weightRate) && Math.abs(weightRate) >= 0.05) {
      const wk = Math.ceil(Math.abs(target - currentWeight) / Math.abs(weightRate))
      if (wk <= 104) push({ id: 'eta', area: 'koerper', tone: 'win', prio: 34, title: `Zielgewicht in ca. ${wk} ${wk === 1 ? 'Woche' : 'Wochen'}`, text: `Noch ${kg1(Math.abs(target - currentWeight))} kg bis ${kg1(target)} kg – bei deinem aktuellen Tempo.` })
    }
  }
  if (hasTraining && (weighDays == null || weighDays >= 7)) {
    push({ id: 'weigh', area: 'koerper', tone: 'tip', prio: weighDays == null ? 28 : 32, title: weighDays == null ? 'Gewicht eintragen' : `Seit ${weighDays} Tagen nicht gewogen`, text: 'Mit 2–3 Messungen pro Woche erkennt Plates, ob deine Kalorien zum Ziel passen, und passt die Empfehlungen an.', action: { label: 'Gewicht eintragen', path: '/stats/body' } })
  }

  out.sort((a, b) => b.prio - a.prio)
  return { insights: out, thisWeek, lastWeek, lastWeekSoFar, weeks, weeklyGoal, muscles, nutrition, weightRate, hasTraining, hasFood, goal }
}

export async function loadCoachInput(): Promise<CoachInput> {
  const since = localDate(new Date(Date.now() - 35 * DAY))
  const [workouts, exList, food, weights, settings] = await Promise.all([
    db.workouts.toArray(),
    db.exercises.toArray(),
    db.foodLog.where('date').aboveOrEqual(since).toArray(),
    db.body.filter((b) => b.weightKg != null).toArray(),
    db.settings.get('app'),
  ])
  return { workouts, exercises: new Map(exList.map((e) => [e.id, e])), food, weights, settings: { ...DEFAULT_SETTINGS, ...settings } }
}
