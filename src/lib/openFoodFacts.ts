import type { Food } from '../db/types'

/** Open Food Facts: free, open product database with very good coverage of German supermarket products. */

const FIELDS = 'code,product_name,product_name_de,brands,nutriments,serving_quantity,serving_size'

interface OffProduct {
  code?: string
  product_name?: string
  product_name_de?: string
  brands?: string
  serving_quantity?: number | string
  serving_size?: string
  nutriments?: Record<string, number | string | undefined>
}

const num = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v) : (v as number)
  return Number.isFinite(n) ? n : undefined
}

export function offToFood(p: OffProduct): Food | null {
  const n = p.nutriments ?? {}
  const kcal = num(n['energy-kcal_100g']) ?? (num(n['energy_100g']) !== undefined ? num(n['energy_100g'])! / 4.184 : undefined)
  const name = (p.product_name_de || p.product_name || '').trim()
  if (!name || kcal === undefined || !p.code) return null
  const serving = num(p.serving_quantity)
  return {
    id: `off:${p.code}`,
    name,
    brand: p.brands?.split(',')[0]?.trim() || undefined,
    barcode: p.code,
    per100: {
      kcal: Math.round(kcal),
      protein: Math.round((num(n['proteins_100g']) ?? 0) * 10) / 10,
      carbs: Math.round((num(n['carbohydrates_100g']) ?? 0) * 10) / 10,
      fat: Math.round((num(n['fat_100g']) ?? 0) * 10) / 10,
    },
    servingG: serving && serving > 0 && serving < 2000 ? serving : undefined,
    servingName: serving && p.serving_size ? `1 Portion (${p.serving_size})` : undefined,
    source: 'off',
    useCount: 0,
  }
}

export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<Food | null> {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`, { signal })
  if (res.status === 404) return null
  if (!res.ok) throw new Error('Produktdatenbank nicht erreichbar')
  const data = (await res.json()) as { status?: number; product?: OffProduct }
  if (!data.product || data.status === 0) return null
  return offToFood({ ...data.product, code })
}

export async function searchProducts(query: string, signal?: AbortSignal): Promise<Food[]> {
  const url =
    `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}` +
    `&search_simple=1&action=process&json=1&page_size=25&lc=de&cc=de&fields=${FIELDS}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error('Produktdatenbank nicht erreichbar')
  const data = (await res.json()) as { products?: OffProduct[] }
  const seen = new Set<string>()
  return (data.products ?? [])
    .map(offToFood)
    .filter((f): f is Food => !!f && !seen.has(f.id) && !!seen.add(f.id))
}
