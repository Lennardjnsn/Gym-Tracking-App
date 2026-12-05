import type { Food, MealType, Nutrients } from '../db/types'
import { BUILTIN_FOODS, foodScore, normalize, stem } from './foods'
import { scale } from './nutrition'

/**
 * Turns a free-text meal description into foods with amounts – locally, without AI.
 * "2 Eier, 150 g Hähnchenbrust und eine Banane" → [Ei × 120 g, Hähnchenbrust 150 g, Banane 120 g]
 */

export interface ParsedItem {
  text: string
  food: Food
  grams: number
  nutrients: Nutrients
  /** how the amount was derived, e.g. "2 × 1 Ei" */
  amount: string
}

export interface ParsedMeal {
  items: ParsedItem[]
  unknown: string[]
  meal?: MealType
  /** -1 = yesterday */
  dayOffset: number
}

const NUMBER_WORDS: Record<string, number> = {
  ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
  halb: 0.5, halbe: 0.5, halben: 0.5, halber: 0.5, paar: 2, 'ein paar': 2, viertel: 0.25, dreiviertel: 0.75,
}

/** unit word → grams (null = use the food's portion) */
const UNITS: [RegExp, number | null | 'kg' | 'l'][] = [
  [/^(g|gr|gramm)$/, 1],
  [/^(kg|kilo)$/, 'kg'],
  [/^(ml|milliliter)$/, 1],
  [/^(cl)$/, 10],
  [/^(l|liter)$/, 'l'],
  [/^(el|essloeffel|essloffel|loeffel|loffel)$/, 15],
  [/^(tl|teeloeffel|teeloffel)$/, 5],
  [/^(glas|glaeser|glaser)$/, 250],
  [/^(tasse|tassen)$/, 200],
  [/^(becher)$/, null],
  [/^(dose|dosen)$/, null],
  [/^(flasche|flaschen)$/, null],
  [/^(handvoll)$/, 30],
  [/^(scheibe|scheiben)$/, null],
  [/^(stueck|stuck|stk|st)$/, null],
  [/^(portion|portionen|teller|schale|schuessel|schussel|bowl)$/, null],
  [/^(messloeffel|messloffel|scoop|scoops)$/, null],
  [/^(riegel|kugel|kugeln|filet|filets)$/, null],
  [/^(prise|prisen|msp|messerspitze|zweig|zweige|blatt|blaetter|blatter)$/, 1],
  [/^(schuss)$/, 10],
  [/^(spritzer)$/, 5],
  [/^(zehe|zehen|bund|stange|stangen|stiel|stiele|knolle|knollen|kopf|wuerfel|wurfel)$/, null],
  [/^(pck|pkg|pack|packung|packungen|packchen|paeckchen|tuete|tute)$/, null],
]

const STOP = new Set(['und', 'mit', 'dazu', 'etwas', 'bisschen', 'ca', 'circa', 'etwa', 'so', 'noch', 'von', 'vom', 'der', 'die', 'das', 'den', 'dem', 'zum', 'zur', 'als', 'auf', 'aus', 'in', 'im', 'ich', 'hatte', 'habe', 'hab', 'gegessen', 'getrunken', 'heute', 'gestern', 'morgens', 'mittags', 'abends', 'fruehstueck', 'fruhstuck', 'mittagessen', 'abendessen', 'snack', 'zwischendurch', 'morgen', 'mittag', 'abend', 'am', 'zu', 'fuer', 'fur', 'nach', 'vor', 'training'])

function detectMeal(t: string): MealType | undefined {
  if (/\b(fruehstueck|fruhstuck|morgens|heute morgen|am morgen)\b/.test(t)) return 'breakfast'
  if (/\b(mittag|mittags|mittagessen|lunch)\b/.test(t)) return 'lunch'
  if (/\b(abend|abends|abendessen|dinner|abendbrot)\b/.test(t)) return 'dinner'
  if (/\b(snack|zwischendurch|nachmittags)\b/.test(t)) return 'snack'
  return undefined
}

/** Best matching food for a phrase like "gebratene hähnchenbrust". */
export function bestFood(phrase: string, mine: Food[]): Food | undefined {
  const own = new Set(mine.map((f) => f.id))
  let best: { f: Food; s: number } | undefined
  for (const f of [...mine, ...BUILTIN_FOODS.filter((b) => !own.has(b.id))]) {
    const s = foodScore(f, phrase, false) + Math.min(1, f.useCount * 0.2)
    if (s > 2.4 && (!best || s > best.s)) best = { f, s }
  }
  return best?.f
}

export function parsePart(raw: string, mine: Food[]): ParsedItem | string | null {
  let t = normalize(raw).replace(/(\d),(\d)/g, '$1.$2').replace(/½/g, '0.5').replace(/¼/g, '0.25')
  // "150g" → "150 g"
  t = t.replace(/(\d)([a-z])/g, '$1 $2')
  const words = t.split(/\s+/).filter(Boolean)
  let count: number | undefined
  let unit: number | null | 'kg' | 'l' | undefined
  let unitWord = ''
  const rest: string[] = []
  for (const w of words) {
    const n = Number(w)
    if (count === undefined && Number.isFinite(n) && n > 0 && !rest.length) {
      count = n
      continue
    }
    if (count === undefined && !rest.length && NUMBER_WORDS[w] !== undefined) {
      count = NUMBER_WORDS[w]
      continue
    }
    if (unit === undefined && !rest.length) {
      const u = UNITS.find(([re]) => re.test(w))
      if (u) {
        unit = u[1]
        unitWord = w
        continue
      }
    }
    if (!STOP.has(w)) rest.push(w)
  }
  const phrase = rest.join(' ')
  if (!phrase) return null
  const food = bestFood(phrase, mine)
  if (!food) return raw.trim()

  const portion = food.servingG ?? 100
  let grams: number
  let amount: string
  // "Spiegeleier", "Kartoffeln" without a number → 2 pieces
  const plural = count === undefined && unit === undefined && food.servingG !== undefined && food.servingG <= 100 && rest.some((w) => stem(w) !== w && /(er|en|n)$/.test(w))
  const n = count ?? (plural ? 2 : 1)
  if (unit === 'kg') [grams, amount] = [n * 1000, `${n} kg`]
  else if (unit === 'l') [grams, amount] = [n * 1000, `${n} l`]
  else if (typeof unit === 'number') {
    const g = unitWord === 'el' && food.per100.fat > 90 ? 10 : unit // 1 EL Öl ≈ 10 g
    grams = n * g
    const label: Record<number, string> = { 15: 'EL', 5: 'TL', 250: 'Glas', 200: 'Tasse', 30: 'Handvoll' }
    amount = unit === 1 && /^(g|gr|gramm|ml|milliliter)$/.test(unitWord) ? `${grams} ${unitWord === 'ml' ? 'ml' : 'g'}` : `${n.toLocaleString('de-DE')} ${label[unit] ?? unitWord}`
  } else {
    grams = n * portion
    const name = food.servingName ?? `Portion (${portion} g)`
    amount = n === 1 ? name : `${n.toLocaleString('de-DE')} × ${name.replace(/^1 /, '')}`
  }
  grams = Math.max(1, Math.round(grams))
  return { text: raw.trim(), food, grams, nutrients: scale(food.per100, grams), amount }
}


// ───────────── spoken input ("zwei Eier 150 Gramm Hähnchen eine Banane") ─────────────

const UNIT_N: Record<string, number> = { ein: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 }
const TEEN_N: Record<string, number> = {
  zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19,
}
const TEN_N: Record<string, number> = { zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 }

function below100(w: string): number | undefined {
  if (!w) return 0
  if (w in UNIT_N) return UNIT_N[w]
  if (w in TEEN_N) return TEEN_N[w]
  if (w in TEN_N) return TEN_N[w]
  const m = /^(ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)und(\p{L}+)$/u.exec(w)
  if (m && m[2] in TEN_N) return UNIT_N[m[1]] + TEN_N[m[2]]
  return undefined
}

/** German number word → number ("zweihundertfünfzig" → 250, "anderthalb" → 1.5); undefined if not a number. */
export function germanNumber(word: string): number | undefined {
  const w = word.toLowerCase()
  if (w === 'anderthalb' || w === 'eineinhalb') return 1.5
  const half = /^(zwei|drei|vier|fünf)einhalb$/.exec(w)
  if (half) return UNIT_N[half[1]] + 0.5
  const th = w.split('tausend')
  if (th.length === 2) {
    const a = th[0] ? germanNumber(th[0]) : 1
    const b = th[1] ? germanNumber(th[1]) : 0
    return a != null && b != null ? a * 1000 + b : undefined
  }
  const hu = w.split('hundert')
  if (hu.length === 2) {
    const a = hu[0] ? UNIT_N[hu[0]] : 1
    const b = below100(hu[1].replace(/^und/, ''))
    return a != null && b != null ? a * 100 + b : undefined
  }
  return below100(w)
}

const QTY_START = /^(\d+(?:[.,]\d+)?|ein|eine|einen|einem|einer|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|halbe?[nr]?|paar)$/i

/**
 * Dictation has no commas: convert number words to digits and start a new item
 * whenever a new amount follows a food ("Eier 150 Gramm Hähnchen" → "Eier, 150 Gramm Hähnchen").
 */
export function normalizeSpoken(text: string): string {
  const words = text
    .replace(/(\d)\s*(gramm|g)\b/gi, '$1 g')
    .split(/(\s+)/)
    .map((tok) => {
      if (!/^\p{L}+$/u.test(tok)) return tok
      const lower = tok.toLowerCase()
      // small words stay words ("ein Apfel") – the parser knows them; convert the rest
      if (lower in UNIT_N || lower === 'zehn') return tok
      const n = germanNumber(lower)
      return n != null ? String(n).replace('.', ',') : tok
    })
    .join('')
  const toks = words.split(/\s+/).filter(Boolean)
  const out: string[] = []
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    const prev = toks[i - 1]
    const next = toks[i + 1] ?? ''
    const isQty = QTY_START.test(t.replace(/[.,]$/, '')) && !/^(%|prozent)$/i.test(next)
    const prevIsWord = prev != null && /\p{L}$/u.test(prev) && !QTY_START.test(prev) && !/^(und|mit|dazu|plus|sowie|ca|circa|etwa|so|noch|hatte|habe|hab|ich|zum|zur|zu|am|gestern|heute|morgens|mittags|abends|einen?|einer|einem)$/i.test(prev)
    if (isQty && prevIsWord && !/[,;]$/.test(prev)) out[out.length - 1] = prev + ','
    out.push(t)
  }
  return out.join(' ')
}

export function parseMealText(input: string, mine: Food[]): ParsedMeal {
  const text = normalizeSpoken(input)
  const t = normalize(text)
  const meal = detectMeal(t)
  const dayOffset = /\bgestern\b/.test(t) ? -1 : 0
  // "1,5 Brötchen" keeps its decimal comma; "mit" only splits when the whole phrase isn't a food ("Kaffee mit Milch")
  const parts = text
    .split(/(?<!\d),|,(?!\d)|;|\n|\+|\bund\b|\bsowie\b|\bplus\b|\bdazu\b/i)
    .flatMap((chunk) => {
      if (!/\bmit\b/i.test(chunk)) return [chunk]
      const words = chunk.replace(/[\d.,]+\s*(g|ml|kg|l)?\b/gi, ' ')
      const whole = BUILTIN_FOODS.concat(mine).some((f) => foodScore(f, words, true) > 0 && /\bmit\b/i.test(f.name))
      return whole ? [chunk] : chunk.split(/\bmit\b/i)
    })
    .map((p) => p.trim())
    .filter(Boolean)
  const items: ParsedItem[] = []
  const unknown: string[] = []
  for (const p of parts) {
    const r = parsePart(p, mine)
    if (r === null) continue
    if (typeof r === 'string') {
      // ignore leftovers that are only meal/time words
      if (normalize(r).split(/\s+/).every((w) => STOP.has(w))) continue
      unknown.push(r)
    } else items.push(r)
  }
  return { items, unknown, meal, dayOffset }
}

