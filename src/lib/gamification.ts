import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { Exercise, Settings, Workout } from '../db/types'
import { doneWorkingSets, estimate1RM, setVolume } from './calc'

/**
 * Gamification is derived from the training history every time – nothing extra is stored,
 * so editing or deleting a workout always keeps XP, streaks and badges consistent.
 */

export const XP = { workout: 50, set: 5, record: 25, weekGoal: 100, bodyEntry: 10 }

const DAY = 86400000

/** Monday 00:00 (local) of the week containing t. */
export function weekStart(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  const dow = (d.getDay() + 6) % 7 // Mon=0
  d.setDate(d.getDate() - dow)
  return d.getTime()
}
const prevWeek = (ws: number) => weekStart(ws - 3 * DAY)

export function weeklyGoalOf(s: Settings): number {
  return s.weeklyGoal ?? s.profile?.daysPerWeek ?? 3
}

export interface GameStats {
  xp: number
  level: number
  levelTitle: string
  levelFloor: number
  levelCeil: number
  weeklyGoal: number
  thisWeek: number
  /** Mon..Sun: trained that day this week */
  weekDays: boolean[]
  streak: number
  bestStreak: number
  weeksGoalMet: number
  workouts: number
  sets: number
  volumeKg: number
  records: number
  early: boolean
  late: boolean
  maxWeekWorkouts: number
  bodyEntries: number
  routines: number
}

/** XP needed to reach a level (L1 = 0, L2 = 250, L3 = 750, L4 = 1500 …) */
export const levelXp = (l: number) => 125 * l * (l - 1)

const TITLES: [number, string][] = [
  [1, 'Neuling'],
  [3, 'Stammgast'],
  [6, 'Athlet'],
  [10, 'Eisen-Profi'],
  [15, 'Bestie'],
  [20, 'Legende'],
]

export function computeGame(
  workouts: Workout[],
  exercises: Map<string, Exercise>,
  opts: { weeklyGoal: number; bodyEntries: number; routines: number; now?: number },
): GameStats {
  const now = opts.now ?? Date.now()
  const done = workouts.filter((w) => w.endedAt).sort((a, b) => a.startedAt - b.startedAt)

  let sets = 0
  let volumeKg = 0
  let records = 0
  let early = false
  let late = false
  const best = new Map<string, number>()
  const perWeek = new Map<number, number>()

  for (const w of done) {
    const h = new Date(w.startedAt).getHours()
    if (h < 7) early = true
    if (h >= 21) late = true
    const ws = weekStart(w.startedAt)
    perWeek.set(ws, (perWeek.get(ws) ?? 0) + 1)
    for (const we of w.exercises) {
      const ex = exercises.get(we.exerciseId)
      const ds = doneWorkingSets(we.sets)
      sets += ds.length
      if (!ex || !ds.length) continue
      volumeKg += ds.reduce((s, x) => s + setVolume(ex.type, x), 0)
      // a record = this session beats every earlier session of the exercise
      const score =
        ex.type === 'weight_reps'
          ? Math.max(...ds.map((s) => estimate1RM(s.weightKg ?? 0, s.reps ?? 0)))
          : ex.type === 'bodyweight_reps' || ex.type === 'assisted_bodyweight'
            ? Math.max(...ds.map((s) => s.reps ?? 0))
            : Math.max(...ds.map((s) => s.distanceM ?? s.durationSec ?? 0))
      if (score <= 0) continue
      const prev = best.get(ex.id)
      if (prev !== undefined && score > prev + 1e-9) records++
      if (prev === undefined || score > prev) best.set(ex.id, score)
    }
  }

  const goal = Math.max(1, opts.weeklyGoal)
  const met = (ws: number) => (perWeek.get(ws) ?? 0) >= goal
  const current = weekStart(now)

  // current streak: this week counts once reached; an unfinished current week doesn't break it
  let streak = 0
  let ws = met(current) ? current : prevWeek(current)
  while (met(ws)) {
    streak++
    ws = prevWeek(ws)
  }

  // best streak over all weeks
  let bestStreak = 0
  let weeksGoalMet = 0
  if (done.length) {
    let run = 0
    for (let w = weekStart(done[0].startedAt); w <= current; w = weekStart(w + 8 * DAY)) {
      if (met(w)) {
        run++
        weeksGoalMet++
        bestStreak = Math.max(bestStreak, run)
      } else if (w !== current) run = 0
    }
  }

  const weekDays = Array.from({ length: 7 }, () => false)
  for (const w of done) if (w.startedAt >= current) weekDays[(new Date(w.startedAt).getDay() + 6) % 7] = true

  const xp =
    done.length * XP.workout + sets * XP.set + records * XP.record + weeksGoalMet * XP.weekGoal + opts.bodyEntries * XP.bodyEntry
  let level = 1
  while (xp >= levelXp(level + 1)) level++
  const levelTitle = [...TITLES].reverse().find(([l]) => level >= l)![1]

  return {
    xp,
    level,
    levelTitle,
    levelFloor: levelXp(level),
    levelCeil: levelXp(level + 1),
    weeklyGoal: goal,
    thisWeek: perWeek.get(current) ?? 0,
    weekDays,
    streak,
    bestStreak,
    weeksGoalMet,
    workouts: done.length,
    sets,
    volumeKg,
    records,
    early,
    late,
    maxWeekWorkouts: Math.max(0, ...perWeek.values()),
    bodyEntries: opts.bodyEntries,
    routines: opts.routines,
  }
}

export type BadgeIcon = 'start' | 'dumbbell' | 'flame' | 'trophy' | 'weight' | 'sunrise' | 'moon' | 'target' | 'clipboard' | 'scale'

export interface Achievement {
  id: string
  title: string
  text: string
  icon: BadgeIcon
  value: (g: GameStats) => number
  target: number
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', title: 'Erster Schritt', text: 'Dein erstes Training', icon: 'start', value: (g) => g.workouts, target: 1 },
  { id: 'w10', title: 'Dranbleiber', text: '10 Trainings', icon: 'dumbbell', value: (g) => g.workouts, target: 10 },
  { id: 'w50', title: 'Stammgast', text: '50 Trainings', icon: 'dumbbell', value: (g) => g.workouts, target: 50 },
  { id: 'w100', title: 'Hunderter-Club', text: '100 Trainings', icon: 'dumbbell', value: (g) => g.workouts, target: 100 },
  { id: 'goal1', title: 'Wochenziel', text: 'Wochenziel erreicht', icon: 'target', value: (g) => g.weeksGoalMet, target: 1 },
  { id: 's4', title: 'Feuer gefangen', text: '4 Wochen in Folge', icon: 'flame', value: (g) => g.bestStreak, target: 4 },
  { id: 's12', title: 'Unaufhaltsam', text: '12 Wochen in Folge', icon: 'flame', value: (g) => g.bestStreak, target: 12 },
  { id: 'pr1', title: 'Rekord!', text: 'Erster persönlicher Rekord', icon: 'trophy', value: (g) => g.records, target: 1 },
  { id: 'pr25', title: 'Rekordjäger', text: '25 Rekorde', icon: 'trophy', value: (g) => g.records, target: 25 },
  { id: 'pr100', title: 'Rekordmaschine', text: '100 Rekorde', icon: 'trophy', value: (g) => g.records, target: 100 },
  { id: 't10', title: '10 Tonnen', text: '10.000 kg bewegt', icon: 'weight', value: (g) => g.volumeKg, target: 10_000 },
  { id: 't100', title: '100 Tonnen', text: '100.000 kg bewegt', icon: 'weight', value: (g) => g.volumeKg, target: 100_000 },
  { id: 't1000', title: 'Eine Million', text: '1.000.000 kg bewegt', icon: 'weight', value: (g) => g.volumeKg, target: 1_000_000 },
  { id: 'early', title: 'Frühaufsteher', text: 'Training vor 7 Uhr', icon: 'sunrise', value: (g) => (g.early ? 1 : 0), target: 1 },
  { id: 'late', title: 'Nachteule', text: 'Training nach 21 Uhr', icon: 'moon', value: (g) => (g.late ? 1 : 0), target: 1 },
  { id: 'plan', title: 'Mit Plan', text: 'Einen Trainingsplan angelegt', icon: 'clipboard', value: (g) => g.routines, target: 1 },
  { id: 'scale', title: 'Auf der Waage', text: '10 Gewichtseinträge', icon: 'scale', value: (g) => g.bodyEntries, target: 10 },
]

export const earned = (g: GameStats) => ACHIEVEMENTS.filter((a) => a.value(g) >= a.target)

async function loadInputs() {
  const [workouts, exList, bodyEntries, routines, settings] = await Promise.all([
    db.workouts.toArray(),
    db.exercises.toArray(),
    db.body.filter((b) => b.weightKg != null).count(),
    db.routines.count(),
    db.settings.get('app'),
  ])
  const exercises = new Map(exList.map((e) => [e.id, e]))
  const weeklyGoal = settings ? weeklyGoalOf(settings) : 3
  return { workouts, exercises, opts: { weeklyGoal, bodyEntries, routines } }
}

export function useGame(): GameStats | undefined {
  return useLiveQuery(async () => {
    const i = await loadInputs()
    return computeGame(i.workouts, i.exercises, i.opts)
  }, [])
}

/** What a finished workout earned: XP gained, level-up and new badges. */
export function useWorkoutReward(workoutId: string | undefined) {
  return useLiveQuery(async () => {
    if (!workoutId) return undefined
    const i = await loadInputs()
    const after = computeGame(i.workouts, i.exercises, i.opts)
    const before = computeGame(i.workouts.filter((w) => w.id !== workoutId), i.exercises, i.opts)
    const had = new Set(earned(before).map((a) => a.id))
    return {
      xp: after.xp - before.xp,
      after,
      levelUp: after.level > before.level,
      weekGoalReached: after.weeksGoalMet > before.weeksGoalMet,
      newBadges: earned(after).filter((a) => !had.has(a.id)),
    }
  }, [workoutId])
}
