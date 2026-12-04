import Dexie, { type EntityTable } from 'dexie'
import { buildSeedExercises } from './seed'
import type { BodyEntry, Exercise, Routine, Settings, Workout } from './types'
import { DEFAULT_SETTINGS } from './types'

export class SetlistDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>
  workouts!: EntityTable<Workout, 'id'>
  routines!: EntityTable<Routine, 'id'>
  body!: EntityTable<BodyEntry, 'id'>
  settings!: EntityTable<Settings, 'id'>

  constructor() {
    super('setlist')
    this.version(1).stores({
      exercises: 'id, name, primaryMuscle, archived, favorite',
      workouts: 'id, startedAt, endedAt, routineId, *exerciseIds',
      routines: 'id, order, *exerciseIds',
      body: 'id, date',
      settings: 'id',
    })

    this.on('populate', async (tx) => {
      await tx.table('exercises').bulkAdd(buildSeedExercises())
      await tx.table('settings').add(DEFAULT_SETTINGS)
    })
  }
}

export const db = new SetlistDB()

export const ALL_TABLES = ['exercises', 'workouts', 'routines', 'body', 'settings'] as const
