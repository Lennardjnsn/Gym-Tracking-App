// Domain model for Setlist.
// Exercises are referenced everywhere by their stable `id`; the name is only a label,
// so renaming an exercise never touches history.

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'lats'
  | 'traps'
  | 'lower_back'
  | 'shoulders'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'adductors'
  | 'abductors'
  | 'neck'
  | 'full_body'
  | 'cardio'
  | 'other'

/** Determines which fields are logged per set. */
export type ExerciseType =
  | 'weight_reps' // Bankdrücken: kg × Wdh.
  | 'bodyweight_reps' // Klimmzüge: Wdh. (+ optional Zusatzgewicht)
  | 'assisted_bodyweight' // Unterstützte Klimmzüge: Wdh. mit Gegengewicht
  | 'duration' // Plank: Zeit
  | 'weight_duration' // Farmer's Walk: kg × Zeit
  | 'distance_duration' // Laufband, Rudergerät: Distanz + Zeit
  | 'activity' // Fußball, Schwimmen: Dauer (+ Intensität)

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'smith'
  | 'ez_bar'
  | 'kettlebell'
  | 'band'
  | 'bodyweight'
  | 'cardio_machine'
  | 'other'

export interface Exercise {
  id: string
  name: string
  type: ExerciseType
  primaryMuscle: MuscleGroup
  secondaryMuscles: MuscleGroup[]
  equipment: Equipment
  /** Weight step for +/− buttons. Undefined → global default. */
  weightIncrementKg?: number
  /** Rest after a set. Undefined → global default. */
  restSec?: number
  notes?: string
  favorite: boolean
  /** Archived exercises are hidden from pickers but keep their history. */
  archived: boolean
  /** True for exercises shipped with the app (still fully editable). */
  builtIn: boolean
  createdAt: number
  updatedAt: number
}

export type SetKind = 'warmup' | 'normal' | 'drop' | 'failure'

export interface SetValues {
  weightKg?: number
  reps?: number
  durationSec?: number
  distanceM?: number
}

export interface WorkoutSet extends SetValues {
  id: string
  kind: SetKind
  /** Rate of perceived exertion, 6–10. */
  rpe?: number
  /** Reps in reserve. */
  rir?: number
  done: boolean
  doneAt?: number
  /** Rest after this particular set (overrides the exercise's rest). */
  restSec?: number
}

export interface WorkoutExercise {
  id: string
  exerciseId: string
  /** Exercises sharing a supersetId are performed back to back. */
  supersetId?: string
  restSec?: number
  notes?: string
  /** Target rep range from the plan, e.g. 8–12 */
  repMin?: number
  repMax?: number
  sets: WorkoutSet[]
}

export interface Workout {
  id: string
  name: string
  routineId?: string
  startedAt: number
  endedAt?: number
  notes?: string
  exercises: WorkoutExercise[]
  /** Denormalised for indexed lookups ("all workouts containing exercise X"). */
  exerciseIds: string[]
}

export interface RoutineExercise {
  id: string
  exerciseId: string
  supersetId?: string
  /** Number of working sets */
  sets: number
  warmupSets?: number
  repMin?: number
  repMax?: number
  restSec?: number
  notes?: string
}

export interface Routine {
  id: string
  name: string
  notes?: string
  order: number
  exercises: RoutineExercise[]
  exerciseIds: string[]
  createdAt: number
  updatedAt: number
}

export interface BodyEntry {
  id: string
  /** Local date, YYYY-MM-DD. */
  date: string
  weightKg?: number
  bodyFatPct?: number
  /** e.g. { waist: 82, chest: 104 } in cm */
  measurements?: Record<string, number>
  notes?: string
}

export type ThemeSetting = 'dark' | 'light' | 'system'

export type Goal = 'hypertrophy' | 'strength' | 'fat_loss' | 'fitness'
export type Experience = 'beginner' | 'intermediate' | 'advanced'
export type EquipmentAccess = 'gym' | 'home_dumbbells' | 'bodyweight'

export interface TrainingProfile {
  goal: Goal
  experience: Experience
  daysPerWeek: number
  sessionMinutes: number
  equipment: EquipmentAccess
  focus: MuscleGroup[]
  bodyWeightKg?: number
}

export interface Settings {
  id: 'app'
  theme: ThemeSetting
  defaultRestSec: number
  defaultWeightIncrementKg: number
  /** Ask for RPE/RIR when logging sets. */
  showRpe: boolean
  /** Start the rest timer automatically after ticking a set. */
  autoRest: boolean
  /** Default rep range for new plan exercises. */
  defaultRepMin: number
  defaultRepMax: number
  profile?: TrainingProfile
  /** Optional target body weight. */
  bodyGoalKg?: number
  /** Workouts per week for the weekly goal / streak (defaults to profile.daysPerWeek or 3). */
  weeklyGoal?: number
  /** Onboarding finished or skipped. */
  onboarded: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  theme: 'dark',
  defaultRestSec: 90,
  defaultWeightIncrementKg: 2.5,
  showRpe: false,
  autoRest: true,
  defaultRepMin: 8,
  defaultRepMax: 12,
  onboarded: false,
}
