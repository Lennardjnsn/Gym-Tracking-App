import { db } from '../db/db'
import type { Food, Nutrients, RecipeInfo, RecipeIngredient } from '../db/types'
import { parsePart } from './describe'
import { BUILTIN_FOODS, normalize } from './foods'
import { scale } from './nutrition'
import { PUSH_SERVER } from './push'

/**
 * Recipes: import from a link, a pasted text or (with the AI key) a screenshot,
 * then log a portion with one tap. Recipes are stored as foods with source "recipe",
 * so they show up in search and "Zuletzt" like everything else.
 */

export interface RecipeDraft {
  id?: string
  title: string
  servings: number
  ingredients: RecipeIngredient[]
  url?: string
  importedFrom: RecipeInfo['importedFrom']
  note?: string
}

const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

/** Salt, pepper, herbs, water … – listed, but without calories. */
const SPICE =
  /\b(salz\w*|pfeffer\w*|gewurz\w*|paprikapulver|currypulver|curry|kreuzkummel|kumin|cumin|oregano|basilikum|thymian|rosmarin|petersilie|schnittlauch|koriander\w*|dill|muskat\w*|zimt|chili\w*|cayenne\w*|lorbeer\w*|wasser|eiswurfel|krauter\w*|knoblauchpulver|zwiebelpulver|backpulver|natron|gelatine|majoran|salbei|minze|kurkuma|garam masala|nach geschmack|fett fur die form|ol fur die form|butter fur die form)\b/
const OPTIONAL = /^(evtl|eventuell|ggf|gegebenenfalls|optional|nach belieben|wer mag)\b\.?\s*/i
const CONTAINER = /^(\d+(?:[.,]\d+)?)?\s*(dose|dosen|pck|packung|packungen|packchen|paeckchen|glas|glaser|glaeser|becher|flasche|flaschen|tute|tuete|beutel)\b/

/** "1/2" → 0.5, "1 ½" → 1.5, "2-3" → 2.5 */
function numbers(t: string): string {
  return t
    .replace(/(\d+)\s*½/g, (_, a) => String(Number(a) + 0.5))
    .replace(/(\d+)\s*¼/g, (_, a) => String(Number(a) + 0.25))
    .replace(/(\d+)\s*¾/g, (_, a) => String(Number(a) + 0.75))
    .replace(/½/g, '0.5')
    .replace(/¼/g, '0.25')
    .replace(/¾/g, '0.75')
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_, a, b) => String(Math.round((Number(a) / Number(b)) * 100) / 100))
    .replace(/(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)/g, (_, a, b) => String((Number(a.replace(',', '.')) + Number(b.replace(',', '.'))) / 2))
}

/** Prefer raw weights in recipes: "Nudeln (gekocht)" → "Nudeln (roh)". */
function rawVariant(f: Food): Food {
  if (!/\((gekocht|gebraten)/.test(f.name)) return f
  const base = f.name.replace(/\s*\(.*$/, '')
  return BUILTIN_FOODS.find((b) => b.name === `${base} (roh)` || b.name === `${base} (trocken)`) ?? f
}

/** Descriptions that only confuse the food search ("trockener Weißwein", "frische Petersilie"). */
const ADJECTIVES = /\b(trockene[rsn]?|frische[rsn]?|frisch|gehackte[rsn]?|gehackt|fein|feine[rsn]?|grob|grobe[rsn]?|kleine[rsn]?|klein|große[rsn]?|groß|mittelgroße[rsn]?|reife[rsn]?|gewürfelte[rsn]?|gewürfelt|geschälte[rsn]?|geschält|zimmerwarme[rsn]?|weiche[rsn]?|kalte[rsn]?|warme[rsn]?|tk|tiefgekühlte[rsn]?|bio|kurze[rsn]?|lange[rsn]?|dünne[rsn]?|dicke[rsn]?)\b/gi

/** Typical contents when a recipe says "1 Dose" or "1 Becher" without grams. */
const CONTAINER_G: [RegExp, number][] = [
  [/^dose/, 400],
  [/^becher/, 200],
  [/^(pck|packung|packchen|paeckchen)/, 250],
  [/^flasche/, 500],
  [/^(beutel|tute|tuete)/, 125],
]

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** One recipe line → ingredient. Returns null for headings like "Für den Teig:". */
export function parseIngredient(line: string, mine: Food[]): RecipeIngredient | null {
  const text = line.replace(/\s+/g, ' ').trim()
  if (!text || text.length > 160 || /:$/.test(text)) return null
  let t = text
  const optional = OPTIONAL.test(t)
  t = t.replace(OPTIONAL, '')
  // grams hidden in brackets: "1 Dose Tomaten (800 g)" / "1 Dose (425 ml) Tomaten"
  const inner = t.match(/\((?:[^)]*?)(\d+(?:[.,]\d+)?)\s*(g|ml|kg|l)\b[^)]*\)/i)
  const innerG = inner ? Number(inner[1].replace(',', '.')) * (/^(kg|l)$/i.test(inner[2]) ? 1000 : 1) : undefined
  t = t
    .replace(/\((n|e|en|er|s|nen|in)\)/gi, '') // Zwiebel(n), Ei(er)
    .replace(/\/(n|e|en|er|s)\b/gi, '') // Zehe/n
    .replace(/\([^)]*\)/g, ' ') // (z. B. Gouda)
    .replace(/,\s*(gestr|gestrichen|gehauft|gehäuft|gestrichene?r?|gehäufte?r?)\.?/gi, '')
    .replace(/\b(gestr|gehäuft|gehauft)\.?\s/gi, '')
    .replace(/\b(ca|circa|etwa|ungefähr)\.?\s/gi, '')
  t = numbers(t).replace(/(\d),(\d)/g, '$1.$2').replace(/\bhand\s+voll\b/gi, 'Handvoll')
  t = t.replace(/\.(?=\s|$)/g, ' ')
  // "Käse, geriebener" / "Margarine oder Butter" → keep the main word
  let main = t.split(/,|;/)[0].split(/\s+oder\s+/i)[0].trim()
  const n = normalize(main)

  const containerHit = normalize(t).match(CONTAINER)
  if (containerHit && innerG) {
    const count = containerHit[1] ? Number(containerHit[1].replace(',', '.')) : 1
    main = main.replace(/^(\d+(?:[.,]\d+)?)?\s*\S+/, `${Math.round(count * innerG)} g`)
  }
  const explicitG = /\b\d+(?:\.\d+)?\s*(g|ml|kg|l)\b/i.test(main) && !/^(\d+(?:\.\d+)?)\s*(g|ml)\s*$/.test(main)

  if (SPICE.test(n) && !(explicitG && /\b([2-9]\d|\d{3,})\s*(g|ml)/.test(n))) {
    return { text, name: titleCase(main.replace(/^[\d.\s]+\S*\s+/, '') || main), grams: 0, kind: 'spice', on: true }
  }
  // "etwas Rotwein" → a splash
  if (/^etwas\s/i.test(main)) main = main.replace(/^etwas\s/i, '10 g ')

  const query = main.replace(ADJECTIVES, ' ').replace(/\s+/g, ' ').trim()
  const r = parsePart(query, mine) ?? parsePart(t.replace(/,/g, ' ').replace(ADJECTIVES, ' '), mine)
  if (!r || typeof r === 'string') {
    return { text, name: titleCase(main.replace(/^[\d.\s]+(g|ml|kg|l|el|tl|stück|stk)?\s*/i, '') || main), grams: 0, kind: 'unknown', on: !optional }
  }
  const food = rawVariant(r.food)
  let grams = r.grams
  // "1 Becher Sahne" = 200 g, not one spoonful – unless the food's own portion already is that container
  if (containerHit && !innerG) {
    const word = containerHit[2]
    const own = normalize(food.servingName ?? '')
    const fam = CONTAINER_G.find(([re]) => re.test(word))
    const g = fam?.[1]
    const count = containerHit[1] ? Number(containerHit[1].replace(',', '.')) : 1
    const ownIsContainer = !!fam && own.split(/\s+/).some((w) => fam[0].test(w))
    if (g && !ownIsContainer && (food.servingG ?? 0) < g * 0.6) grams = Math.round(count * (/abgetropft/.test(normalize(food.name)) ? g * 0.6 : g))
  }
  return { text, name: food.name, grams, per100: food.per100, foodId: food.id, kind: 'food', on: !optional }
}

/** Ingredient-looking lines from a pasted recipe (skips the instructions). */
export function parseRecipeText(raw: string, mine: Food[]): RecipeDraft {
  const lines = raw.split(/\n|•|·|•/).map((l) => l.replace(/^[\s\-*–▢☐□✓]+/, '').trim()).filter(Boolean)
  const servings = Number(normalize(raw).match(/(?:fur|für|ergibt)?\s*(\d+)\s*(personen|portionen|pers\.?|port\.?|stuck|stück)\b/)?.[1]) || 2
  let title = ''
  const ingredients: RecipeIngredient[] = []
  for (const [i, l] of lines.entries()) {
    const amount = /^[\d½¼¾]/.test(l) || /^(etwas|eine?|zwei|drei|vier|fünf|halbe?|prise|salz|pfeffer)\b/i.test(l)
    const sentence = l.split(/\s+/).length > 9 || /[.!?]$/.test(l)
    if (!amount && i === 0 && l.length <= 70 && !sentence) {
      title = l.replace(/[:#*]/g, '').trim()
      continue
    }
    if (sentence || /(zutaten|zubereitung|anleitung|portionen|personen)\s*:?$/i.test(l)) continue
    if (!amount && l.split(/\s+/).length > 4) continue
    const ing = parseIngredient(l, mine)
    if (ing && (amount || ing.kind !== 'unknown')) ingredients.push(ing)
  }
  return { title: title || 'Mein Rezept', servings, ingredients, importedFrom: 'text' }
}

export const ingredientNutrients = (i: RecipeIngredient): Nutrients => (i.per100 && i.on ? scale(i.per100, i.grams) : ZERO)

export function recipeTotals(d: Pick<RecipeDraft, 'ingredients' | 'servings'>) {
  const used = d.ingredients.filter((i) => i.on && i.kind === 'food' && i.per100)
  const total = used.map(ingredientNutrients).reduce((a, n) => ({ kcal: a.kcal + n.kcal, protein: a.protein + n.protein, carbs: a.carbs + n.carbs, fat: a.fat + n.fat }), ZERO)
  const grams = used.reduce((a, i) => a + i.grams, 0)
  const s = Math.max(1, d.servings)
  const perPortion: Nutrients = { kcal: total.kcal / s, protein: total.protein / s, carbs: total.carbs / s, fat: total.fat / s }
  return { total, grams, perPortion, portionG: grams > 0 ? Math.round(grams / s) : 0 }
}

export async function saveRecipe(d: RecipeDraft): Promise<Food> {
  const { total, grams, portionG } = recipeTotals(d)
  const per100: Nutrients =
    grams > 0
      ? {
          kcal: Math.round((total.kcal / grams) * 100),
          protein: Math.round((total.protein / grams) * 1000) / 10,
          carbs: Math.round((total.carbs / grams) * 1000) / 10,
          fat: Math.round((total.fat / grams) * 1000) / 10,
        }
      : ZERO
  const id = d.id ?? `recipe:${crypto.randomUUID()}`
  const prev = d.id ? await db.foods.get(d.id) : undefined
  const food: Food = {
    id,
    name: d.title.trim() || 'Mein Rezept',
    per100,
    servingG: portionG || 100,
    servingName: '1 Portion',
    source: 'recipe',
    useCount: prev?.useCount ?? 0,
    lastUsed: Date.now(),
    favorite: prev?.favorite,
    recipe: { servings: Math.max(1, d.servings), ingredients: d.ingredients, url: d.url, importedFrom: d.importedFrom },
  }
  await db.foods.put(food)
  return food
}

export function draftFromFood(f: Food): RecipeDraft {
  return { id: f.id, title: f.name, servings: f.recipe!.servings, ingredients: f.recipe!.ingredients, url: f.recipe!.url, importedFrom: f.recipe!.importedFrom }
}

export async function deleteRecipe(id: string) {
  await db.foods.delete(id)
}

interface LinkResult {
  title?: string
  servings?: number
  ingredients: string[]
  text?: string
  error?: string
}

/** Loads a recipe page via the app's own small server (browsers can't read other sites directly). */
export async function fetchRecipeLink(url: string): Promise<LinkResult> {
  let res: Response
  try {
    res = await fetch(`${PUSH_SERVER}/recipe`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) })
  } catch {
    throw new Error('Keine Verbindung – bist du online?')
  }
  const data = (await res.json().catch(() => ({}))) as LinkResult
  if (!res.ok) throw new Error(data.error === 'invalid url' ? 'Das ist kein gültiger Link.' : 'Die Seite konnte nicht geladen werden.')
  return data
}

/** "Lasagne Rezept - wie beim Italiener | Chefkoch" → "Lasagne - wie beim Italiener" */
export function cleanTitle(t: string): string {
  return t
    .replace(/\s*[|–-]\s*(chefkoch|lecker|eatsmarter|kitchen stories|essen und trinken|einfach backen|rezept(e)?\.?\w*)\s*$/i, '')
    .replace(/\bRezepte?\b\s*(?=[-–:|]|$)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([-–:|])/g, ' $1')
    .replace(/^[\s\-–:|]+|[\s\-–:|]+$/g, '')
    .trim()
}

/** Pulls the first link out of shared text like "Schau mal: https://… via Chefkoch". */
export function extractUrl(s: string): string | undefined {
  return s.match(/https?:\/\/[^\s<>"']+/i)?.[0]
}

export function draftFromLink(url: string, r: LinkResult, mine: Food[]): RecipeDraft {
  if (r.ingredients.length) {
    const ingredients = r.ingredients.map((l) => parseIngredient(l, mine)).filter((x): x is RecipeIngredient => !!x)
    return { title: cleanTitle(r.title ?? '') || 'Rezept', servings: r.servings ?? 2, ingredients, url, importedFrom: 'link' }
  }
  const d = parseRecipeText(r.text ?? '', mine)
  return { ...d, title: cleanTitle(r.title ?? '') || d.title, url, importedFrom: 'link' }
}

/** AI result (screenshot or page text) → draft */
export function draftFromAi(a: { title: string; servings: number; ingredients: { text: string; name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number }[]; note: string }, from: RecipeInfo['importedFrom'], url?: string): RecipeDraft {
  return {
    title: a.title || 'Rezept',
    servings: Math.max(1, Math.round(a.servings) || 2),
    url,
    importedFrom: from,
    note: a.note || undefined,
    ingredients: a.ingredients.map((i) => {
      const g = Math.max(0, Math.round(i.grams))
      if (g === 0 || i.kcal <= 0) return { text: i.text, name: i.name, grams: g, kind: 'spice' as const, on: true }
      return {
        text: i.text,
        name: i.name,
        grams: g,
        kind: 'food' as const,
        on: true,
        per100: { kcal: (i.kcal / g) * 100, protein: (i.protein / g) * 100, carbs: (i.carbs / g) * 100, fat: (i.fat / g) * 100 },
      }
    }),
  }
}
