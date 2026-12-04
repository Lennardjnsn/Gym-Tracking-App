import type { Equipment, ExerciseType, MuscleGroup } from '../db/types'

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  chest: 'Brust',
  back: 'Oberer Rücken',
  lats: 'Latissimus',
  traps: 'Trapez',
  lower_back: 'Unterer Rücken',
  shoulders: 'Schultern',
  rear_delts: 'Hintere Schulter',
  biceps: 'Bizeps',
  triceps: 'Trizeps',
  forearms: 'Unterarme',
  abs: 'Bauch',
  obliques: 'Seitliche Bauchmuskeln',
  quads: 'Quadrizeps',
  hamstrings: 'Beinbeuger',
  glutes: 'Gesäß',
  calves: 'Waden',
  adductors: 'Adduktoren',
  abductors: 'Abduktoren',
  neck: 'Nacken',
  full_body: 'Ganzkörper',
  cardio: 'Cardio',
  other: 'Sonstiges',
}

/** Display order for grouped lists. */
export const MUSCLE_ORDER: MuscleGroup[] = [
  'chest',
  'back',
  'lats',
  'traps',
  'lower_back',
  'shoulders',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'adductors',
  'abductors',
  'neck',
  'full_body',
  'cardio',
  'other',
]

/** Coarse regions used for filter chips. */
export const MUSCLE_REGIONS: { id: string; label: string; muscles: MuscleGroup[] }[] = [
  { id: 'chest', label: 'Brust', muscles: ['chest'] },
  { id: 'back', label: 'Rücken', muscles: ['back', 'lats', 'traps', 'lower_back'] },
  { id: 'shoulders', label: 'Schultern', muscles: ['shoulders', 'rear_delts'] },
  { id: 'arms', label: 'Arme', muscles: ['biceps', 'triceps', 'forearms'] },
  { id: 'legs', label: 'Beine', muscles: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'] },
  { id: 'core', label: 'Bauch', muscles: ['abs', 'obliques'] },
  { id: 'cardio', label: 'Cardio & Sport', muscles: ['cardio', 'full_body'] },
  { id: 'other', label: 'Sonstiges', muscles: ['neck', 'other'] },
]

export const TYPE_LABELS: Record<ExerciseType, string> = {
  weight_reps: 'Gewicht × Wiederholungen',
  bodyweight_reps: 'Körpergewicht (+ Zusatzgewicht)',
  assisted_bodyweight: 'Körpergewicht mit Unterstützung',
  duration: 'Zeit',
  weight_duration: 'Gewicht × Zeit',
  distance_duration: 'Distanz + Zeit',
  activity: 'Aktivität (Dauer)',
}

export const TYPE_HINTS: Record<ExerciseType, string> = {
  weight_reps: 'z. B. Bankdrücken, Kniebeuge',
  bodyweight_reps: 'z. B. Klimmzüge, Dips, Liegestütze',
  assisted_bodyweight: 'z. B. Klimmzüge an der Maschine mit Gegengewicht',
  duration: 'z. B. Plank, Wall Sit',
  weight_duration: 'z. B. Farmer’s Walk',
  distance_duration: 'z. B. Laufband, Rudergerät, Rad',
  activity: 'z. B. Fußball, Schwimmen, Yoga',
}

export const TYPE_ORDER: ExerciseType[] = [
  'weight_reps',
  'bodyweight_reps',
  'assisted_bodyweight',
  'duration',
  'weight_duration',
  'distance_duration',
  'activity',
]

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Langhantel',
  dumbbell: 'Kurzhantel',
  machine: 'Maschine',
  cable: 'Kabelzug',
  smith: 'Multipresse',
  ez_bar: 'SZ-Stange',
  kettlebell: 'Kettlebell',
  band: 'Band',
  bodyweight: 'Körpergewicht',
  cardio_machine: 'Cardio-Gerät',
  other: 'Sonstiges',
}

export const EQUIPMENT_ORDER: Equipment[] = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'smith',
  'ez_bar',
  'kettlebell',
  'band',
  'bodyweight',
  'cardio_machine',
  'other',
]
