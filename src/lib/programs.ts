import type { Exercise, Experience, Goal, TrainingProfile } from '../db/types'
import {
  ABS, BENCH, buildRoutines, CABLE_ROW, CALVES, CHEST_FLY, CURL, DIPS, FULL_A, FULL_B, FULL_C, type GeneratedRoutine,
  HAMMER, HINGE, HIP_THRUST, INCLINE, LATERAL, LEG_CURL, LEG_EXT, LEG_PRESS, LEGS, LOWER_A, LOWER_B, OHP, P, PLANK, PULL,
  PULLUP, PUSH, REAR_DELT, ROW, S, SPLIT_SQUAT, SQUAT, type Template, TRICEPS, TRICEPS_OH, UPPER_A, UPPER_B, VERTICAL_PULL,
} from './planGenerator'

/**
 * Plan library: well-known training structures under generic names.
 * Exercises are matched against the user's own library, so renamed/archived exercises are respected.
 */

const SQUAT_BB = S('quads', true, 'Kniebeuge (Langhantel)', 'Frontkniebeuge', 'Beinpresse')
const BENCH_BB = S('chest', true, 'Bankdrücken (Langhantel)', 'Bankdrücken (Kurzhantel)')
const ROW_BB = S('back', true, 'Langhantelrudern', 'T-Bar-Rudern', 'Kurzhantelrudern (einarmig)')
const OHP_BB = S('shoulders', true, 'Schulterdrücken (Langhantel, stehend)', 'Schulterdrücken (Kurzhantel)')
const DEADLIFT = S('lower_back', true, 'Kreuzheben', 'Rumänisches Kreuzheben')
const PULLOVER = S('lats', false, 'Pullover am Kabel', 'Latzug (eng)')
const SHRUGS = S('traps', false, 'Shrugs (Kurzhantel)')
const FRONT_RAISE = S('shoulders', false, 'Frontheben (Kurzhantel)', 'Seitheben (Kabel)')
const CURL_2 = S('biceps', false, 'Schrägbank-Curls', 'Bizepscurls am Kabel', 'Preacher Curls (Maschine)')
const CLOSE_BENCH = S('triceps', true, 'Enges Bankdrücken', 'Dips')
const ABDUCTORS = S('abductors', false, 'Abduktorenmaschine')
const ADDUCTORS = S('adductors', false, 'Adduktorenmaschine')
const T = (name: string, ...slots: Template['slots']): Template => ({ name, slots })

export interface Program {
  id: string
  name: string
  tagline: string
  description: string
  days: number
  minutes: number
  levels: Experience[]
  goals: Goal[]
  /** Rep/rest defaults for slots without a fixed prescription */
  goal: Goal
  equipment?: TrainingProfile['equipment']
  templates: Template[]
  /** Shown with a "Beliebt" badge */
  popular?: boolean
  tips?: string[]
}

export const PROGRAMS: Program[] = [
  {
    id: 'fullbody-3',
    name: 'Ganzkörper 3×',
    tagline: 'Der beste Start ins Krafttraining',
    description: 'Drei Ganzkörper-Einheiten im Wechsel A/B/C. Jeder Muskel wird 3× pro Woche trainiert – ideal, um Technik und Kraft schnell aufzubauen.',
    days: 3, minutes: 60, levels: ['beginner', 'intermediate'], goals: ['hypertrophy', 'fitness', 'fat_loss'], goal: 'hypertrophy',
    templates: [FULL_A, FULL_B, FULL_C], popular: true,
    tips: ['Mindestens einen Ruhetag zwischen den Einheiten.', 'Schaffst du überall die obere Wiederholungszahl, erhöhe das Gewicht.'],
  },
  {
    id: 'strength-5x5',
    name: 'Kraft-Basics 5×5',
    tagline: 'Wenige Grundübungen, jede Woche schwerer',
    description: 'Zwei Einheiten A/B im Wechsel, 3× pro Woche. 5 Sätze à 5 Wiederholungen mit langen Pausen. Schaffst du alle Sätze, kommen beim nächsten Mal 2,5 kg drauf.',
    days: 3, minutes: 50, levels: ['beginner', 'intermediate'], goals: ['strength'], goal: 'strength', popular: true,
    templates: [
      T('Kraft A', P(SQUAT_BB, 5, [5, 5], 180), P(BENCH_BB, 5, [5, 5], 180), P(ROW_BB, 5, [5, 5], 180)),
      T('Kraft B', P(SQUAT_BB, 5, [5, 5], 180), P(OHP_BB, 5, [5, 5], 180), P(DEADLIFT, 1, [5, 5], 240)),
    ],
    tips: ['Starte leicht – lieber zu leicht als zu schwer.', 'Schaffst du ein Gewicht 3× hintereinander nicht, reduziere es um 10 %.'],
  },
  {
    id: 'ppl-3',
    name: 'Push / Pull / Beine',
    tagline: 'Der Klassiker: Drücken, Ziehen, Beine',
    description: 'Jede Einheit hat einen klaren Fokus. Mit 3 Tagen wird jeder Muskel 1× pro Woche trainiert, dafür mit viel Volumen.',
    days: 3, minutes: 70, levels: ['intermediate', 'advanced'], goals: ['hypertrophy'], goal: 'hypertrophy', popular: true,
    templates: [PUSH, PULL, LEGS],
  },
  {
    id: 'upper-lower-4',
    name: 'Oberkörper / Unterkörper',
    tagline: '4 Tage, jeder Muskel 2× pro Woche',
    description: 'Oben und unten im Wechsel. Ausgewogenes Verhältnis aus Frequenz, Volumen und Erholung – passt für Muskelaufbau und Kraft.',
    days: 4, minutes: 60, levels: ['beginner', 'intermediate', 'advanced'], goals: ['hypertrophy', 'strength', 'fitness'], goal: 'hypertrophy', popular: true,
    templates: [UPPER_A, LOWER_A, UPPER_B, LOWER_B],
  },
  {
    id: 'power-hyp-4',
    name: 'Kraft & Masse',
    tagline: '2 schwere + 2 Volumen-Tage',
    description: 'Oberkörper/Unterkörper mit zwei Gesichtern: zwei Kraft-Tage mit wenigen, schweren Wiederholungen und zwei Masse-Tage mit mehr Volumen.',
    days: 4, minutes: 75, levels: ['intermediate', 'advanced'], goals: ['strength', 'hypertrophy'], goal: 'strength',
    templates: [
      T('Oberkörper Kraft', P(BENCH_BB, 4, [3, 5], 180), P(ROW_BB, 4, [3, 5], 180), P(OHP, 3, [5, 8], 150), P(VERTICAL_PULL, 3, [6, 10], 120), P(CURL, 3, [6, 10], 90), P(TRICEPS, 3, [6, 10], 90)),
      T('Unterkörper Kraft', P(SQUAT_BB, 4, [3, 5], 180), P(DEADLIFT, 3, [3, 5], 210), P(LEG_PRESS, 3, [8, 12], 120), P(LEG_CURL, 3, [6, 10], 90), P(CALVES, 4, [6, 10], 60)),
      T('Oberkörper Masse', P(INCLINE, 4, [8, 12], 120), P(CABLE_ROW, 4, [8, 12], 120), P(CHEST_FLY, 3, [10, 15], 90), P(PULLUP, 3, [8, 12], 120), P(LATERAL, 4, [12, 15], 60), P(HAMMER, 3, [10, 12], 60), P(TRICEPS_OH, 3, [10, 12], 60)),
      T('Unterkörper Masse', P(LEG_PRESS, 4, [10, 15], 120), P(SPLIT_SQUAT, 3, [8, 12], 90), P(LEG_EXT, 3, [12, 15], 60), P(LEG_CURL, 3, [10, 15], 60), P(HIP_THRUST, 3, [8, 12], 90), P(CALVES, 4, [10, 15], 60)),
    ],
  },
  {
    id: 'bro-5',
    name: 'Klassischer 5er-Split',
    tagline: 'Ein Muskel pro Tag, maximaler Pump',
    description: 'Brust, Rücken, Schultern, Beine, Arme – jeder Tag gehört einer Muskelgruppe. Viel Volumen pro Einheit, dafür 1× pro Woche.',
    days: 5, minutes: 60, levels: ['intermediate', 'advanced'], goals: ['hypertrophy'], goal: 'hypertrophy', popular: true,
    templates: [
      T('Brust', P(BENCH, 4, [6, 10], 150), P(INCLINE, 4, [8, 12], 120), P(DIPS, 3, [8, 12], 90), P(CHEST_FLY, 3, [12, 15], 60), ABS),
      T('Rücken', P(PULLUP, 4, [6, 10], 150), P(ROW, 4, [8, 10], 120), P(CABLE_ROW, 3, [10, 12], 90), P(PULLOVER, 3, [12, 15], 60), P(SHRUGS, 3, [10, 15], 60)),
      T('Schultern', P(OHP, 4, [6, 10], 150), P(LATERAL, 4, [12, 15], 60), P(FRONT_RAISE, 3, [10, 12], 60), P(REAR_DELT, 4, [12, 15], 60), PLANK),
      T('Beine', P(SQUAT, 4, [6, 10], 180), P(LEG_PRESS, 3, [10, 12], 120), P(HINGE, 3, [8, 10], 120), P(LEG_EXT, 3, [12, 15], 60), P(LEG_CURL, 3, [10, 15], 60), P(CALVES, 4, [10, 15], 60)),
      T('Arme', P(CLOSE_BENCH, 3, [6, 10], 120), P(CURL, 3, [8, 12], 90), P(TRICEPS, 3, [10, 12], 60), P(HAMMER, 3, [10, 12], 60), P(TRICEPS_OH, 3, [10, 15], 60), P(CURL_2, 3, [10, 15], 60)),
    ],
  },
  {
    id: 'ppl-6',
    name: 'Push / Pull / Beine 2×',
    tagline: '6 Tage, für Fortgeschrittene',
    description: 'Zwei Varianten jeder Einheit, die nacheinander durchlaufen. Jeder Muskel 2× pro Woche mit abwechselnden Übungen.',
    days: 6, minutes: 60, levels: ['advanced', 'intermediate'], goals: ['hypertrophy'], goal: 'hypertrophy',
    templates: [
      T('Push A', BENCH, OHP, INCLINE, LATERAL, TRICEPS, TRICEPS_OH),
      T('Pull A', PULLUP, ROW, REAR_DELT, CURL, HAMMER, ABS),
      T('Beine A', SQUAT, HINGE, LEG_EXT, LEG_CURL, CALVES),
      T('Push B', INCLINE, DIPS, OHP, LATERAL, CHEST_FLY, TRICEPS_OH),
      T('Pull B', VERTICAL_PULL, CABLE_ROW, ROW, REAR_DELT, CURL_2, HAMMER),
      T('Beine B', HINGE, LEG_PRESS, SPLIT_SQUAT, LEG_CURL, HIP_THRUST, CALVES),
    ],
  },
  {
    id: 'antagonist-6',
    name: 'Brust/Rücken · Schultern/Arme · Beine',
    tagline: 'Antagonisten-Split der Golden Era',
    description: 'Gegenspieler-Muskeln teilen sich einen Tag. Hohe Frequenz und viel Volumen – nur mit guter Erholung zu empfehlen.',
    days: 6, minutes: 75, levels: ['advanced'], goals: ['hypertrophy'], goal: 'hypertrophy',
    templates: [
      T('Brust & Rücken', BENCH, PULLUP, INCLINE, ROW, CHEST_FLY, PULLOVER, ABS),
      T('Schultern & Arme', OHP, LATERAL, REAR_DELT, CURL, CLOSE_BENCH, HAMMER, TRICEPS),
      T('Beine', SQUAT, LEG_PRESS, HINGE, LEG_EXT, LEG_CURL, CALVES),
    ],
  },
  {
    id: 'lower-focus-4',
    name: 'Po & Beine Fokus',
    tagline: 'Unterkörper betont, Oberkörper im Gleichgewicht',
    description: 'Zwei Unterkörper-Tage mit Schwerpunkt Po und Oberschenkel, dazu zwei kürzere Oberkörper-Tage.',
    days: 4, minutes: 60, levels: ['beginner', 'intermediate'], goals: ['hypertrophy', 'fitness', 'fat_loss'], goal: 'hypertrophy',
    templates: [
      T('Po & Beinbeuger', P(HIP_THRUST, 4, [8, 12], 120), HINGE, SPLIT_SQUAT, LEG_CURL, ABDUCTORS),
      T('Oberkörper A', BENCH, ROW, OHP, LATERAL, TRICEPS),
      T('Beine & Po', SQUAT, LEG_PRESS, LEG_EXT, ADDUCTORS, CALVES, PLANK),
      T('Oberkörper B', VERTICAL_PULL, INCLINE, CABLE_ROW, REAR_DELT, CURL),
    ],
  },
  {
    id: 'fullbody-2',
    name: 'Ganzkörper kompakt',
    tagline: '2× pro Woche, unter einer Stunde',
    description: 'Für volle Wochen: zwei Ganzkörper-Einheiten mit den wichtigsten Übungen. Wenig Zeit, trotzdem spürbare Fortschritte.',
    days: 2, minutes: 45, levels: ['beginner', 'intermediate', 'advanced'], goals: ['fitness', 'hypertrophy', 'fat_loss'], goal: 'fitness',
    templates: [T('Ganzkörper A', SQUAT, BENCH, ROW, OHP, PLANK), T('Ganzkörper B', HINGE, INCLINE, VERTICAL_PULL, LATERAL, ABS)],
  },
  {
    id: 'cut-3',
    name: 'Definition',
    tagline: 'Muskeln halten, kurze Pausen',
    description: 'Ganzkörper mit moderaten Gewichten, höheren Wiederholungen und kurzen Pausen. Kombiniere es mit Schritten oder Cardio und einem leichten Kaloriendefizit.',
    days: 3, minutes: 50, levels: ['beginner', 'intermediate', 'advanced'], goals: ['fat_loss', 'fitness'], goal: 'fat_loss',
    templates: [FULL_A, FULL_B, FULL_C].map((t) => ({ ...t, slots: t.slots.slice(0, 7) })),
  },
  {
    id: 'home-db-3',
    name: 'Zuhause mit Kurzhanteln',
    tagline: 'Kein Studio nötig',
    description: 'Ganzkörper A/B/C nur mit Kurzhanteln, Bank und Körpergewicht. Die Übungen werden passend zu deiner Ausrüstung gewählt.',
    days: 3, minutes: 45, levels: ['beginner', 'intermediate'], goals: ['fitness', 'hypertrophy', 'fat_loss'], goal: 'hypertrophy',
    equipment: 'home_dumbbells', templates: [FULL_A, FULL_B, FULL_C],
  },
  {
    id: 'bodyweight-3',
    name: 'Ohne Geräte',
    tagline: 'Nur Körpergewicht, überall machbar',
    description: 'Liegestütze, Klimmzüge, Kniebeugen-Varianten und Core. Ideal für unterwegs oder als Einstieg.',
    days: 3, minutes: 40, levels: ['beginner'], goals: ['fitness', 'fat_loss'], goal: 'fitness',
    equipment: 'bodyweight', templates: [FULL_A, FULL_B],
  },
]

export const LEVEL_SHORT: Record<Experience, string> = { beginner: 'Einsteiger', intermediate: 'Fortgeschritten', advanced: 'Erfahren' }

/** Higher = better fit to the user's profile. */
export function scoreProgram(p: Program, profile?: TrainingProfile): number {
  if (!profile) return p.popular ? 1 : 0
  let s = 0
  if (p.goals[0] === profile.goal) s += 4
  else if (p.goals.includes(profile.goal)) s += 2
  if (p.levels.includes(profile.experience)) s += 2
  s += Math.max(0, 3 - Math.abs(p.days - profile.daysPerWeek) * 1.5)
  if (p.equipment && p.equipment !== profile.equipment) s -= 6
  if (!p.equipment && profile.equipment !== 'gym') s -= 1
  if (p.popular) s += 0.5
  return s
}

export function buildProgram(p: Program, library: Exercise[], profile?: TrainingProfile): GeneratedRoutine[] {
  return buildRoutines(p.templates, library, {
    goal: p.goal,
    experience: profile?.experience ?? p.levels[0],
    equipment: p.equipment ?? profile?.equipment ?? 'gym',
    focus: profile?.focus ?? [],
  })
}
