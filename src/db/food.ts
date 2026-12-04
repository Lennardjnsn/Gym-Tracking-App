import { useLiveQuery } from 'dexie-react-hooks'
import { scale } from '../lib/nutrition'
import { db } from './db'
import type { Food, FoodLogEntry, MealType, Nutrients } from './types'

export function useDayLog(date: string): FoodLogEntry[] | undefined {
  return useLiveQuery(() => db.foodLog.where('date').equals(date).toArray(), [date])
}

/** Remember a food (built-in / online / AI) locally so it shows up under "Zuletzt" and works offline. */
async function remember(food: Food): Promise<string> {
  const existing = await db.foods.get(food.id)
  const now = Date.now()
  if (existing) await db.foods.update(food.id, { useCount: existing.useCount + 1, lastUsed: now })
  else await db.foods.add({ ...food, useCount: 1, lastUsed: now })
  return food.id
}

export async function logFood(food: Food, grams: number, meal: MealType, date: string): Promise<void> {
  const foodId = await remember(food)
  await db.foodLog.add({
    id: crypto.randomUUID(),
    date,
    meal,
    foodId,
    name: food.brand ? `${food.name} (${food.brand})` : food.name,
    grams,
    createdAt: Date.now(),
    ...scale(food.per100, grams),
  })
}

/** Log a ready-made item (e.g. from the photo analysis) – also stored as a food for next time. */
export async function logItems(items: { name: string; grams: number; nutrients: Nutrients }[], meal: MealType, date: string) {
  await db.transaction('rw', db.foods, db.foodLog, async () => {
    for (const it of items) {
      const per100 =
        it.grams > 0
          ? {
              kcal: Math.round((it.nutrients.kcal / it.grams) * 100),
              protein: Math.round((it.nutrients.protein / it.grams) * 1000) / 10,
              carbs: Math.round((it.nutrients.carbs / it.grams) * 1000) / 10,
              fat: Math.round((it.nutrients.fat / it.grams) * 1000) / 10,
            }
          : { kcal: 0, protein: 0, carbs: 0, fat: 0 }
      const existing = (await db.foods.where('name').equals(it.name).toArray()).find((f) => f.source === 'ai')
      const foodId = existing?.id ?? `ai:${crypto.randomUUID()}`
      if (existing) await db.foods.update(foodId, { per100, useCount: existing.useCount + 1, lastUsed: Date.now() })
      else await db.foods.add({ id: foodId, name: it.name, per100, servingG: it.grams, source: 'ai', useCount: 1, lastUsed: Date.now() })
      await db.foodLog.add({ id: crypto.randomUUID(), date, meal, foodId, name: it.name, grams: it.grams, createdAt: Date.now(), ...it.nutrients })
    }
  })
}

export async function quickAdd(name: string, n: Nutrients, meal: MealType, date: string) {
  await db.foodLog.add({ id: crypto.randomUUID(), date, meal, name: name || 'Schnell erfasst', grams: 0, createdAt: Date.now(), ...n })
}

export async function updateEntry(entry: FoodLogEntry, patch: { grams?: number; meal?: MealType }) {
  const grams = patch.grams ?? entry.grams
  let n: Nutrients = entry
  if (patch.grams !== undefined && entry.grams > 0) {
    const f = grams / entry.grams
    n = {
      kcal: Math.round(entry.kcal * f),
      protein: Math.round(entry.protein * f * 10) / 10,
      carbs: Math.round(entry.carbs * f * 10) / 10,
      fat: Math.round(entry.fat * f * 10) / 10,
    }
  }
  await db.foodLog.update(entry.id, { ...patch, grams, kcal: n.kcal, protein: n.protein, carbs: n.carbs, fat: n.fat })
}

export async function deleteEntry(id: string) {
  await db.foodLog.delete(id)
}

/** Copy all entries of a meal from another day (e.g. "Frühstück wie gestern"). */
export async function copyMeal(fromDate: string, meal: MealType, toDate: string) {
  const src = await db.foodLog.where('date').equals(fromDate).filter((e) => e.meal === meal).toArray()
  const now = Date.now()
  await db.foodLog.bulkAdd(src.map((e, i) => ({ ...e, id: crypto.randomUUID(), date: toDate, createdAt: now + i })))
  return src.length
}

export async function saveCustomFood(food: Omit<Food, 'id' | 'source' | 'useCount'>): Promise<Food> {
  const f: Food = { ...food, id: `custom:${crypto.randomUUID()}`, source: 'custom', useCount: 0 }
  await db.foods.add(f)
  return f
}

export function useRecentFoods(limit = 30): Food[] | undefined {
  return useLiveQuery(() => db.foods.orderBy('lastUsed').reverse().limit(limit).toArray(), [limit])
}

export function useMyFoods(): Food[] | undefined {
  return useLiveQuery(() => db.foods.toArray(), [])
}
