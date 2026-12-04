import type { Equipment, Exercise, ExerciseType, MuscleGroup } from './types'

type SeedRow = [name: string, type: ExerciseType, primary: MuscleGroup, secondary: MuscleGroup[], equipment: Equipment]

// Starter library with common German gym names. Every entry is fully editable,
// renamable and can be archived – it is only a starting point.
const ROWS: SeedRow[] = [
  // Brust
  ['Bankdrücken (Langhantel)', 'weight_reps', 'chest', ['triceps', 'shoulders'], 'barbell'],
  ['Bankdrücken (Kurzhantel)', 'weight_reps', 'chest', ['triceps', 'shoulders'], 'dumbbell'],
  ['Schrägbankdrücken (Langhantel)', 'weight_reps', 'chest', ['shoulders', 'triceps'], 'barbell'],
  ['Schrägbankdrücken (Kurzhantel)', 'weight_reps', 'chest', ['shoulders', 'triceps'], 'dumbbell'],
  ['Brustpresse (Maschine)', 'weight_reps', 'chest', ['triceps', 'shoulders'], 'machine'],
  ['Butterfly (Maschine)', 'weight_reps', 'chest', [], 'machine'],
  ['Cable Crossover', 'weight_reps', 'chest', ['shoulders'], 'cable'],
  ['Fliegende (Kurzhantel)', 'weight_reps', 'chest', [], 'dumbbell'],
  ['Dips', 'bodyweight_reps', 'chest', ['triceps', 'shoulders'], 'bodyweight'],
  ['Liegestütze', 'bodyweight_reps', 'chest', ['triceps', 'shoulders'], 'bodyweight'],

  // Rücken
  ['Klimmzüge', 'bodyweight_reps', 'lats', ['biceps', 'back'], 'bodyweight'],
  ['Klimmzüge (unterstützt)', 'assisted_bodyweight', 'lats', ['biceps', 'back'], 'machine'],
  ['Latzug (breit)', 'weight_reps', 'lats', ['biceps', 'back'], 'cable'],
  ['Latzug (eng)', 'weight_reps', 'lats', ['biceps', 'back'], 'cable'],
  ['Langhantelrudern', 'weight_reps', 'back', ['lats', 'biceps', 'rear_delts'], 'barbell'],
  ['Kurzhantelrudern (einarmig)', 'weight_reps', 'back', ['lats', 'biceps'], 'dumbbell'],
  ['Rudern am Kabel (sitzend)', 'weight_reps', 'back', ['lats', 'biceps', 'rear_delts'], 'cable'],
  ['Rudermaschine (Brustgestützt)', 'weight_reps', 'back', ['lats', 'rear_delts', 'biceps'], 'machine'],
  ['T-Bar-Rudern', 'weight_reps', 'back', ['lats', 'biceps'], 'barbell'],
  ['Pullover am Kabel', 'weight_reps', 'lats', [], 'cable'],
  ['Shrugs (Kurzhantel)', 'weight_reps', 'traps', ['forearms'], 'dumbbell'],
  ['Kreuzheben', 'weight_reps', 'lower_back', ['hamstrings', 'glutes', 'back', 'traps', 'forearms'], 'barbell'],
  ['Rückenstrecker (Hyperextensions)', 'bodyweight_reps', 'lower_back', ['glutes', 'hamstrings'], 'bodyweight'],

  // Schultern
  ['Schulterdrücken (Langhantel, stehend)', 'weight_reps', 'shoulders', ['triceps'], 'barbell'],
  ['Schulterdrücken (Kurzhantel)', 'weight_reps', 'shoulders', ['triceps'], 'dumbbell'],
  ['Schulterpresse (Maschine)', 'weight_reps', 'shoulders', ['triceps'], 'machine'],
  ['Seitheben (Kurzhantel)', 'weight_reps', 'shoulders', [], 'dumbbell'],
  ['Seitheben (Kabel)', 'weight_reps', 'shoulders', [], 'cable'],
  ['Reverse Butterfly (Maschine)', 'weight_reps', 'rear_delts', ['back'], 'machine'],
  ['Face Pulls', 'weight_reps', 'rear_delts', ['traps', 'back'], 'cable'],
  ['Frontheben (Kurzhantel)', 'weight_reps', 'shoulders', [], 'dumbbell'],

  // Arme
  ['Bizepscurls (Langhantel)', 'weight_reps', 'biceps', ['forearms'], 'barbell'],
  ['Bizepscurls (SZ-Stange)', 'weight_reps', 'biceps', ['forearms'], 'ez_bar'],
  ['Bizepscurls (Kurzhantel)', 'weight_reps', 'biceps', ['forearms'], 'dumbbell'],
  ['Hammercurls', 'weight_reps', 'biceps', ['forearms'], 'dumbbell'],
  ['Schrägbank-Curls', 'weight_reps', 'biceps', [], 'dumbbell'],
  ['Bizepscurls am Kabel', 'weight_reps', 'biceps', [], 'cable'],
  ['Preacher Curls (Maschine)', 'weight_reps', 'biceps', [], 'machine'],
  ['Trizepsdrücken am Kabel (Seil)', 'weight_reps', 'triceps', [], 'cable'],
  ['Trizepsdrücken am Kabel (Stange)', 'weight_reps', 'triceps', [], 'cable'],
  ['Überkopf-Trizepsstrecken (Kabel)', 'weight_reps', 'triceps', [], 'cable'],
  ['French Press (SZ-Stange)', 'weight_reps', 'triceps', [], 'ez_bar'],
  ['Enges Bankdrücken', 'weight_reps', 'triceps', ['chest', 'shoulders'], 'barbell'],
  ['Unterarmcurls', 'weight_reps', 'forearms', [], 'dumbbell'],

  // Beine
  ['Kniebeuge (Langhantel)', 'weight_reps', 'quads', ['glutes', 'adductors', 'lower_back'], 'barbell'],
  ['Frontkniebeuge', 'weight_reps', 'quads', ['glutes', 'abs'], 'barbell'],
  ['Hackenschmidt-Kniebeuge', 'weight_reps', 'quads', ['glutes'], 'machine'],
  ['Beinpresse', 'weight_reps', 'quads', ['glutes', 'adductors'], 'machine'],
  ['Beinstrecker', 'weight_reps', 'quads', [], 'machine'],
  ['Bulgarian Split Squat', 'weight_reps', 'quads', ['glutes', 'adductors'], 'dumbbell'],
  ['Ausfallschritte (Kurzhantel)', 'weight_reps', 'quads', ['glutes'], 'dumbbell'],
  ['Rumänisches Kreuzheben', 'weight_reps', 'hamstrings', ['glutes', 'lower_back'], 'barbell'],
  ['Beinbeuger (liegend)', 'weight_reps', 'hamstrings', [], 'machine'],
  ['Beinbeuger (sitzend)', 'weight_reps', 'hamstrings', [], 'machine'],
  ['Hip Thrust (Langhantel)', 'weight_reps', 'glutes', ['hamstrings'], 'barbell'],
  ['Adduktorenmaschine', 'weight_reps', 'adductors', [], 'machine'],
  ['Abduktorenmaschine', 'weight_reps', 'abductors', ['glutes'], 'machine'],
  ['Wadenheben (stehend)', 'weight_reps', 'calves', [], 'machine'],
  ['Wadenheben (sitzend)', 'weight_reps', 'calves', [], 'machine'],

  // Bauch
  ['Crunches', 'bodyweight_reps', 'abs', [], 'bodyweight'],
  ['Kabel-Crunches', 'weight_reps', 'abs', [], 'cable'],
  ['Beinheben (hängend)', 'bodyweight_reps', 'abs', ['obliques'], 'bodyweight'],
  ['Plank', 'duration', 'abs', ['obliques'], 'bodyweight'],
  ['Russian Twists', 'bodyweight_reps', 'obliques', ['abs'], 'bodyweight'],
  ['Bauchmaschine', 'weight_reps', 'abs', [], 'machine'],

  // Ganzkörper
  ['Farmer’s Walk', 'weight_duration', 'forearms', ['traps', 'full_body'], 'dumbbell'],
  ['Kettlebell Swings', 'weight_reps', 'glutes', ['hamstrings', 'lower_back'], 'kettlebell'],

  // Cardio & Sport
  ['Laufband', 'distance_duration', 'cardio', [], 'cardio_machine'],
  ['Crosstrainer', 'distance_duration', 'cardio', [], 'cardio_machine'],
  ['Fahrrad-Ergometer', 'distance_duration', 'cardio', [], 'cardio_machine'],
  ['Rudergerät', 'distance_duration', 'cardio', ['back'], 'cardio_machine'],
  ['Stairmaster', 'duration', 'cardio', ['glutes', 'quads'], 'cardio_machine'],
  ['Laufen (draußen)', 'distance_duration', 'cardio', [], 'other'],
  ['Fußball', 'activity', 'cardio', [], 'other'],
  ['Schwimmen', 'distance_duration', 'cardio', ['full_body'], 'other'],
]

export function buildSeedExercises(): Exercise[] {
  const now = Date.now()
  return ROWS.map(([name, type, primaryMuscle, secondaryMuscles, equipment]) => ({
    id: crypto.randomUUID(),
    name,
    type,
    primaryMuscle,
    secondaryMuscles,
    equipment,
    favorite: false,
    archived: false,
    builtIn: true,
    createdAt: now,
    updatedAt: now,
  }))
}
