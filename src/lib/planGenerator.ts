import type { Equipment, Exercise, MuscleGroup, RoutineExercise, Settings, TrainingProfile } from '../db/types'

/**
 * Rule-based plan suggestion from the onboarding answers.
 * Evidence-based defaults: 2× frequency per muscle where possible, compounds first,
 * rep ranges and rests by goal, volume by experience.
 */

export interface Slot {
  /** Preferred exercise names, first match wins */
  names: string[]
  muscle: MuscleGroup
  compound: boolean
  /** Fixed prescription (used by the plan library); otherwise derived from goal/experience */
  sets?: number
  reps?: [number, number]
  rest?: number
}

/** Same slot with a fixed prescription. */
export const P = (slot: Slot, sets: number, reps: [number, number], rest?: number): Slot => ({ ...slot, sets, reps, rest })

export const S = (muscle: MuscleGroup, compound: boolean, ...names: string[]): Slot => ({ muscle, compound, names })

// ── Building blocks ──
export const SQUAT = S('quads', true, 'Kniebeuge (Langhantel)', 'Beinpresse', 'Bulgarian Split Squat', 'Ausfallschritte (Kurzhantel)')
export const LEG_PRESS = S('quads', true, 'Beinpresse', 'Hackenschmidt-Kniebeuge', 'Bulgarian Split Squat', 'Ausfallschritte (Kurzhantel)')
export const SPLIT_SQUAT = S('quads', true, 'Bulgarian Split Squat', 'Ausfallschritte (Kurzhantel)')
export const HINGE = S('hamstrings', true, 'Rumänisches Kreuzheben', 'Kreuzheben', 'Kettlebell Swings')
export const LEG_CURL = S('hamstrings', false, 'Beinbeuger (liegend)', 'Beinbeuger (sitzend)', 'Rumänisches Kreuzheben')
export const LEG_EXT = S('quads', false, 'Beinstrecker', 'Ausfallschritte (Kurzhantel)')
export const HIP_THRUST = S('glutes', true, 'Hip Thrust (Langhantel)', 'Kettlebell Swings')
export const CALVES = S('calves', false, 'Wadenheben (stehend)', 'Wadenheben (sitzend)')
export const BENCH = S('chest', true, 'Bankdrücken (Langhantel)', 'Bankdrücken (Kurzhantel)', 'Brustpresse (Maschine)', 'Liegestütze')
export const INCLINE = S('chest', true, 'Schrägbankdrücken (Kurzhantel)', 'Schrägbankdrücken (Langhantel)', 'Liegestütze')
export const CHEST_FLY = S('chest', false, 'Butterfly (Maschine)', 'Cable Crossover', 'Fliegende (Kurzhantel)')
export const DIPS = S('chest', true, 'Dips', 'Brustpresse (Maschine)', 'Liegestütze')
export const ROW = S('back', true, 'Langhantelrudern', 'Rudermaschine (Brustgestützt)', 'Kurzhantelrudern (einarmig)')
export const CABLE_ROW = S('back', true, 'Rudern am Kabel (sitzend)', 'Kurzhantelrudern (einarmig)', 'T-Bar-Rudern')
export const VERTICAL_PULL = S('lats', true, 'Latzug (breit)', 'Klimmzüge', 'Klimmzüge (unterstützt)')
export const PULLUP = S('lats', true, 'Klimmzüge', 'Klimmzüge (unterstützt)', 'Latzug (eng)')
export const OHP = S('shoulders', true, 'Schulterdrücken (Kurzhantel)', 'Schulterpresse (Maschine)', 'Schulterdrücken (Langhantel, stehend)')
export const LATERAL = S('shoulders', false, 'Seitheben (Kurzhantel)', 'Seitheben (Kabel)')
export const REAR_DELT = S('rear_delts', false, 'Face Pulls', 'Reverse Butterfly (Maschine)')
export const CURL = S('biceps', false, 'Bizepscurls (SZ-Stange)', 'Bizepscurls (Kurzhantel)', 'Bizepscurls am Kabel')
export const HAMMER = S('biceps', false, 'Hammercurls', 'Schrägbank-Curls')
export const TRICEPS = S('triceps', false, 'Trizepsdrücken am Kabel (Seil)', 'Trizepsdrücken am Kabel (Stange)', 'French Press (SZ-Stange)')
export const TRICEPS_OH = S('triceps', false, 'Überkopf-Trizepsstrecken (Kabel)', 'French Press (SZ-Stange)')
export const ABS = S('abs', false, 'Kabel-Crunches', 'Beinheben (hängend)', 'Crunches')
export const PLANK = S('abs', false, 'Plank', 'Crunches')

export interface Template {
  name: string
  slots: Slot[]
}

export const FULL_A: Template = { name: 'Ganzkörper A', slots: [SQUAT, BENCH, ROW, OHP, LEG_CURL, CURL, TRICEPS, PLANK] }
export const FULL_B: Template = { name: 'Ganzkörper B', slots: [HINGE, INCLINE, VERTICAL_PULL, LEG_PRESS, LATERAL, HAMMER, TRICEPS_OH, ABS] }
export const FULL_C: Template = { name: 'Ganzkörper C', slots: [SPLIT_SQUAT, DIPS, CABLE_ROW, HIP_THRUST, REAR_DELT, CURL, CALVES, PLANK] }

export const UPPER_A: Template = { name: 'Oberkörper A', slots: [BENCH, ROW, OHP, VERTICAL_PULL, LATERAL, CURL, TRICEPS, REAR_DELT] }
export const UPPER_B: Template = { name: 'Oberkörper B', slots: [INCLINE, PULLUP, CABLE_ROW, DIPS, LATERAL, HAMMER, TRICEPS_OH, CHEST_FLY] }
export const LOWER_A: Template = { name: 'Unterkörper A', slots: [SQUAT, HINGE, LEG_EXT, LEG_CURL, CALVES, ABS] }
export const LOWER_B: Template = { name: 'Unterkörper B', slots: [HINGE, LEG_PRESS, SPLIT_SQUAT, LEG_CURL, HIP_THRUST, CALVES, PLANK] }

export const PUSH: Template = { name: 'Push', slots: [BENCH, OHP, INCLINE, LATERAL, CHEST_FLY, TRICEPS, TRICEPS_OH] }
export const PULL: Template = { name: 'Pull', slots: [PULLUP, ROW, CABLE_ROW, REAR_DELT, CURL, HAMMER, ABS] }
export const LEGS: Template = { name: 'Beine', slots: [SQUAT, HINGE, LEG_PRESS, LEG_CURL, LEG_EXT, CALVES, PLANK] }

export interface SplitInfo {
  name: string
  description: string
  templates: Template[]
}

export function chooseSplit(p: TrainingProfile): SplitInfo {
  const d = p.daysPerWeek
  if (d <= 2)
    return { name: 'Ganzkörper', description: '2× pro Woche den ganzen Körper – jeder Muskel wird 2× trainiert.', templates: [FULL_A, FULL_B] }
  if (d === 3 && p.experience === 'beginner')
    return { name: 'Ganzkörper', description: '3× pro Woche Ganzkörper im Wechsel A/B/C – ideal zum Einstieg.', templates: [FULL_A, FULL_B, FULL_C] }
  if (d === 3)
    return { name: 'Push / Pull / Beine', description: 'Drücken, Ziehen, Beine – jede Einheit mit vollem Fokus.', templates: [PUSH, PULL, LEGS] }
  if (d === 4)
    return { name: 'Oberkörper / Unterkörper', description: '4 Einheiten im Wechsel – jeder Muskel 2× pro Woche.', templates: [UPPER_A, LOWER_A, UPPER_B, LOWER_B] }
  if (d === 5)
    return { name: 'Oberkörper / Unterkörper + PPL', description: 'Kombination für 5 Tage – hohe Frequenz bei guter Erholung.', templates: [UPPER_A, LOWER_A, PUSH, PULL, LEGS] }
  return { name: 'Push / Pull / Beine (2×)', description: 'Der Klassiker für 6 Tage: die drei Pläne laufen 2× pro Woche durch.', templates: [PUSH, PULL, LEGS] }
}

export const EQUIPMENT_BY_ACCESS: Record<TrainingProfile['equipment'], Equipment[] | null> = {
  gym: null, // everything
  home_dumbbells: ['dumbbell', 'bodyweight', 'kettlebell', 'band', 'other'],
  bodyweight: ['bodyweight', 'band', 'other'],
}

export interface GoalDefaults {
  compound: [number, number]
  isolation: [number, number]
  restCompound: number
  restIsolation: number
}

export const GOAL_DEFAULTS: Record<TrainingProfile['goal'], GoalDefaults> = {
  hypertrophy: { compound: [6, 10], isolation: [10, 15], restCompound: 150, restIsolation: 90 },
  strength: { compound: [3, 6], isolation: [8, 12], restCompound: 180, restIsolation: 90 },
  fat_loss: { compound: [8, 12], isolation: [12, 15], restCompound: 90, restIsolation: 60 },
  fitness: { compound: [8, 12], isolation: [12, 15], restCompound: 90, restIsolation: 60 },
}

export function exercisesPerSession(minutes: number): number {
  if (minutes <= 45) return 5
  if (minutes <= 60) return 6
  if (minutes <= 75) return 7
  return 8
}

export interface GeneratedRoutine {
  name: string
  exercises: Omit<RoutineExercise, 'id'>[]
}

export function generatePlan(profile: TrainingProfile, library: Exercise[]): { split: SplitInfo; routines: GeneratedRoutine[] } {
  const split = chooseSplit(profile)
  return {
    split,
    routines: buildRoutines(split.templates, library, {
      goal: profile.goal,
      experience: profile.experience,
      equipment: profile.equipment,
      focus: profile.focus,
      perSession: exercisesPerSession(profile.sessionMinutes),
    }),
  }
}

export interface BuildOptions {
  goal: TrainingProfile['goal']
  experience: TrainingProfile['experience']
  equipment: TrainingProfile['equipment']
  focus: MuscleGroup[]
  perSession?: number
}

/** Turns slot templates into concrete routines using the user's exercise library. */
export function buildRoutines(templates: Template[], library: Exercise[], o: BuildOptions): GeneratedRoutine[] {
  const allowed = EQUIPMENT_BY_ACCESS[o.equipment]
  const pool = library.filter((e) => !e.archived && (!allowed || allowed.includes(e.equipment)))
  const byName = new Map(pool.map((e) => [e.name.toLocaleLowerCase('de'), e]))
  const goal = GOAL_DEFAULTS[o.goal]
  const perSession = o.perSession ?? Infinity
  const profile = { experience: o.experience, focus: o.focus }

  return templates.map((t) => {
    const used = new Set<string>()
    const exercises: GeneratedRoutine['exercises'] = []
    for (const slot of t.slots) {
      if (exercises.length >= perSession) break
      const match =
        slot.names.map((n) => byName.get(n.toLocaleLowerCase('de'))).find((e) => e && !used.has(e.id)) ??
        pool.find((e) => e.primaryMuscle === slot.muscle && !used.has(e.id) && e.type !== 'duration')
      if (!match) continue
      used.add(match.id)
      const compound = slot.compound
      const [repMin, repMax] = slot.reps ?? (compound ? goal.compound : goal.isolation)
      let sets = slot.sets ?? (profile.experience === 'beginner' ? 3 : compound && profile.experience === 'advanced' ? 4 : 3)
      if (profile.focus.includes(match.primaryMuscle)) sets += 1
      const timed = match.type === 'duration'
      exercises.push({
        exerciseId: match.id,
        sets,
        repMin: timed ? undefined : repMin,
        repMax: timed ? undefined : repMax,
        restSec: slot.rest ?? (compound ? goal.restCompound : goal.restIsolation),
      })
    }
    return { name: t.name, exercises }
  })
}

const DEFAULT_REP_RANGE: Record<TrainingProfile['goal'], [number, number]> = {
  hypertrophy: [8, 12],
  strength: [4, 6],
  fat_loss: [10, 15],
  fitness: [10, 15],
}

/** Global defaults derived from the profile. */
export function settingsFromProfile(profile: TrainingProfile): Partial<Settings> {
  const g = GOAL_DEFAULTS[profile.goal]
  const [defaultRepMin, defaultRepMax] = DEFAULT_REP_RANGE[profile.goal]
  return {
    profile,
    defaultRepMin,
    defaultRepMax,
    defaultRestSec: Math.round((g.restCompound + g.restIsolation) / 2 / 15) * 15,
    onboarded: true,
  }
}

export const GOAL_LABELS: Record<TrainingProfile['goal'], { title: string; text: string }> = {
  hypertrophy: { title: 'Muskelaufbau', text: 'Mehr Muskelmasse und eine bessere Form' },
  strength: { title: 'Maximalkraft', text: 'Schwerere Gewichte bei den Grundübungen' },
  fat_loss: { title: 'Fett verlieren', text: 'Definition – Muskeln erhalten, Fett abbauen' },
  fitness: { title: 'Fit & gesund', text: 'Allgemeine Fitness, Haltung, Wohlbefinden' },
}

export const EXPERIENCE_LABELS: Record<TrainingProfile['experience'], { title: string; text: string }> = {
  beginner: { title: 'Einsteiger', text: 'Weniger als 1 Jahr regelmäßiges Training' },
  intermediate: { title: 'Fortgeschritten', text: '1–3 Jahre regelmäßig' },
  advanced: { title: 'Erfahren', text: 'Mehr als 3 Jahre, Technik sitzt' },
}

export const EQUIPMENT_ACCESS_LABELS: Record<TrainingProfile['equipment'], { title: string; text: string }> = {
  gym: { title: 'Fitnessstudio', text: 'Hanteln, Maschinen, Kabelzug' },
  home_dumbbells: { title: 'Zuhause mit Hanteln', text: 'Kurzhanteln, evtl. Bank & Kettlebell' },
  bodyweight: { title: 'Nur Körpergewicht', text: 'Ohne Geräte, evtl. Klimmzugstange' },
}

/** Exercise names in order of preference (first = most common choice) – used for suggestions. */
export const PREFERRED_NAMES: string[] = Array.from(
  new Set(
    [SQUAT, BENCH, ROW, VERTICAL_PULL, OHP, HINGE, LEG_PRESS, INCLINE, PULLUP, CABLE_ROW, DIPS, LATERAL, REAR_DELT, CURL, TRICEPS,
      LEG_CURL, LEG_EXT, HIP_THRUST, CALVES, CHEST_FLY, HAMMER, TRICEPS_OH, SPLIT_SQUAT, ABS, PLANK].flatMap((s) => s.names),
  ),
)
