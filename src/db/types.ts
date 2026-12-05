// Domain model for Plates.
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
  heightCm?: number
  birthYear?: number
  sex?: Sex
  /** Everyday activity without training */
  activity?: ActivityLevel
}

export type Sex = 'male' | 'female'
export type ActivityLevel = 'sedentary' | 'light' | 'active' | 'very_active'

// ───────────── Nutrition ─────────────

export interface Nutrients {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export type FoodSource = 'builtin' | 'off' | 'custom' | 'ai' | 'recipe'

/** One line of a recipe, e.g. "500 g Hackfleisch" */
export interface RecipeIngredient {
  /** original line from the recipe */
  text: string
  name: string
  grams: number
  /** nutrients per 100 g – missing for spices and unrecognized lines */
  per100?: Nutrients
  foodId?: string
  kind: 'food' | 'spice' | 'unknown'
  on: boolean
}

export interface RecipeInfo {
  servings: number
  ingredients: RecipeIngredient[]
  url?: string
  importedFrom: 'link' | 'photo' | 'text'
}

export interface Food {
  id: string
  name: string
  brand?: string
  barcode?: string
  /** per 100 g (or 100 ml) */
  per100: Nutrients
  /** a typical portion, e.g. 1 egg = 60 g */
  servingG?: number
  servingName?: string
  /** built-in category (see FOOD_CATEGORIES) */
  category?: string
  /** extra search words, e.g. "Eier Hühnerei" */
  synonyms?: string
  source: FoodSource
  useCount: number
  lastUsed?: number
  /** portion logged last time – the next portion starts there */
  lastGrams?: number
  favorite?: boolean
  /** set for own recipes: per100/servingG are computed from the ingredients */
  recipe?: RecipeInfo
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface FoodLogEntry extends Nutrients {
  id: string
  /** Local date YYYY-MM-DD */
  date: string
  meal: MealType
  foodId?: string
  name: string
  grams: number
  createdAt: number
}

export interface ReminderSettings {
  /** 0 = Monday … 6 = Sunday */
  trainingDays: number[]
  /** HH:MM */
  trainingTime: string
  meals: Partial<Record<'breakfast' | 'lunch' | 'dinner', string>>
  /** HH:MM, daily weigh-in reminder */
  weighIn?: string
  /** HH:MM, evening "protein left?" check (push only) */
  proteinCheck?: string
  /** push notifications enabled on this device */
  push?: boolean
  /** minutes after a finished workout for the "eat now" push; undefined = off */
  postWorkoutMin?: number
}

export interface NutritionSettings {
  /** Fixed daily calorie target instead of the calculated one */
  kcalOverride?: number
  /** g protein per kg body weight */
  proteinPerKg?: number
  /** Show nutrition tips/reminders in the app */
  tips: boolean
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
  nutrition?: NutritionSettings
  reminders?: ReminderSettings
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
