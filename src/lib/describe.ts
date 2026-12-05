import type { Food, MealType, Nutrients } from '../db/types'
import { BUILTIN_FOODS, foodScore, normalize, stem, tokens, wordScore } from './foods'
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

/** A part nothing local matched – kept with its amount so it can still be resolved (product search, kcal guess). */
export interface OpenPart {
  text: string
  amount: Amount
  words: string[]
  /** a local food that covers part of it ("Rapunzel Nussmus" → Nussmus): the first suggestion */
  fallback?: Food
}

export interface ParsedMeal {
  items: ParsedItem[]
  unknown: string[]
  open: OpenPart[]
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
  [/^(tafel|tafeln)$/, 100],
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

const STOP = new Set(['basilikum', 'petersilie', 'schnittlauch', 'dill', 'koriander', 'salz', 'pfeffer', 'kraeuter', 'krauter', 'gewuerze', 'gewurze', 'gewuerz', 'gewurz', 'oregano', 'zimt', 'chili', 'flocken', 'stueckchen', 'stuckchen', 'bisschen', 'wenig', 'paar', 'grosse', 'grosser', 'grosses', 'grossen', 'kleine', 'kleiner', 'kleines', 'kleinen', 'leckere', 'leckeren', 'selbstgemachte', 'selbstgemachten', 'frische', 'frischen', 'frisches', 'und', 'mit', 'dazu', 'etwas', 'bisschen', 'ca', 'circa', 'etwa', 'so', 'noch', 'von', 'vom', 'der', 'die', 'das', 'den', 'dem', 'zum', 'zur', 'als', 'auf', 'aus', 'in', 'im', 'ich', 'hatte', 'habe', 'hab', 'gegessen', 'getrunken', 'heute', 'gestern', 'morgens', 'mittags', 'abends', 'fruehstueck', 'fruhstuck', 'mittagessen', 'abendessen', 'snack', 'zwischendurch', 'morgen', 'mittag', 'abend', 'am', 'zu', 'fuer', 'fur', 'nach', 'vor', 'training'])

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

const FLAVOURS = new Set(['vanille', 'schoko', 'schokolade', 'erdbeer', 'erdbeere', 'himbeer', 'kirsch', 'pfirsich', 'mango', 'natur', 'light', 'zero', 'classic', 'original', 'protein', 'monster', 'red', 'bull', 'redbull', 'activia', 'ehrmann', 'mueller', 'muller', 'alpro', 'arla', 'lidl', 'aldi', 'rewe', 'edeka', 'bio']) 

/** Best food that matches *every* word of the phrase (or undefined). */
function strictFood(phrase: string, mine: Food[]): Food | undefined {
  const own = new Set(mine.map((f) => f.id))
  let best: { f: Food; s: number } | undefined
  for (const f of [...mine, ...BUILTIN_FOODS.filter((b) => !own.has(b.id))]) {
    const sc = foodScore(f, phrase, true)
    if (sc <= 0) continue
    // spoken words must name the food, not just hide inside a longer word ("Mate" ≠ "Tomate")
    const hay = tokens(`${f.name} ${f.brand ?? ''} ${f.synonyms ?? ''}`)
    if (!tokens(phrase).every((w) => w.length >= 6 || wordScore(w, hay) >= 2)) continue
    const s = sc + Math.min(1, f.useCount * 0.2)
    if (!best || s > best.s) best = { f, s }
  }
  return best?.f
}

export type Amount = { count?: number; unit?: number | null | 'kg' | 'l'; unitWord: string }

function itemFor(raw: string, food: Food, a: Amount, rest: string[]): ParsedItem {
  const { count, unit, unitWord } = a
  const portion = food.servingG ?? 100
  let grams: number
  let amount: string
  // "Spiegeleier", "Kartoffeln" without a number → 2 pieces
  const plural = count === undefined && unit === undefined && food.servingG !== undefined && food.servingG <= 100 && rest.some((w) => stem(w) !== w && /(er|en|n)$/.test(w))
  const n = count ?? (plural ? 2 : 1)
  if (unit === 'kg') [grams, amount] = [n * 1000, `${n.toLocaleString('de-DE')} kg`]
  else if (unit === 'l') [grams, amount] = [n * 1000, `${n.toLocaleString('de-DE')} l`]
  else if (typeof unit === 'number') {
    const g = unitWord === 'el' && food.per100.fat > 90 ? 10 : unit // 1 EL Öl ≈ 10 g
    grams = n * g
    const label: Record<number, string> = { 15: 'EL', 5: 'TL', 250: 'Glas', 200: 'Tasse', 30: 'Handvoll' }
    amount = unit === 1 && /^(g|gr|gramm|ml|milliliter)$/.test(unitWord) ? `${grams} ${unitWord === 'ml' ? 'ml' : 'g'}` : `${n.toLocaleString('de-DE')} ${label[unit] ?? unitWord}`
  } else if (/^(scheibe|scheiben|stueck|stuck)$/.test(unitWord) && /pizza/i.test(food.name)) {
    grams = n * Math.round(portion / 6)
    amount = `${n.toLocaleString('de-DE')} ${n === 1 ? 'Stück' : 'Stücke'} (≈ ${Math.round(portion / 6)} g)`
  } else {
    grams = n * portion
    const name = food.servingName ?? `Portion (${portion} g)`
    amount = n === 1 ? name : `${n.toLocaleString('de-DE')} × ${name.replace(/^1 /, '')}`
  }
  grams = Math.max(1, Math.round(grams))
  return { text: raw.trim(), food, grams, nutrients: scale(food.per100, grams), amount }
}

/**
 * One chunk of a description → one or more items. Dictation has no commas, so
 * "Thunfisch Salat" or "Currywurst Pommes" are split into foods when no single food
 * covers all words. Words nothing matches are returned as text, never dropped.
 */
function splitAmount(raw: string): { a: Amount; rest: string[] } {
  let t = normalize(raw).replace(/(\d),(\d)/g, '$1.$2').replace(/½/g, '0.5').replace(/¼/g, '0.25')
  // "150g" → "150 g"
  t = t.replace(/(\d)([a-z])/g, '$1 $2')
  const words = t.split(/\s+/).filter(Boolean)
  const a: Amount = { unitWord: '' }
  const rest: string[] = []
  for (const w of words) {
    const n = Number(w)
    if (a.count === undefined && Number.isFinite(n) && n > 0 && !rest.length) {
      a.count = n
      continue
    }
    if (a.count === undefined && !rest.length && NUMBER_WORDS[w] !== undefined) {
      a.count = NUMBER_WORDS[w]
      continue
    }
    // "einen halben Liter", "ein viertel Kilo"
    if (a.count !== undefined && a.unit === undefined && !rest.length && NUMBER_WORDS[w] !== undefined && NUMBER_WORDS[w] < 1) {
      a.count *= NUMBER_WORDS[w]
      continue
    }
    if (a.unit === undefined && !rest.length) {
      const u = UNITS.find(([re]) => re.test(w))
      if (u) {
        a.unit = u[1]
        a.unitWord = w
        continue
      }
    }
    if (!STOP.has(w)) rest.push(w)
  }
  return { a, rest }
}

/** Amount of an open part applied to the food the user picked for it. */
export function resolveOpen(part: OpenPart, food: Food): ParsedItem {
  return itemFor(part.text, food, part.amount, part.words.length ? part.words : [part.text])
}

/** Amount of an open part without a food: an explicit weight in g, if one was said. */
export function openGrams(part: OpenPart): number | undefined {
  const { count, unit, unitWord } = part.amount
  if (unit === 'kg') return (count ?? 1) * 1000
  if (unit === 'l') return (count ?? 1) * 1000
  if (unit === 1 && /^(g|gr|gramm|ml|milliliter)$/.test(unitWord)) return count
  if (typeof unit === 'number' && unit > 1) return (count ?? 1) * unit
  return undefined
}

export function parseChunk(raw: string, mine: Food[]): (ParsedItem | string)[] {
  return parseChunkFull(raw, mine).map((x) => ('words' in x ? x.text : x))
}

function parseChunkFull(raw: string, mine: Food[]): (ParsedItem | OpenPart)[] {
  const mid = /^(.*?\p{L}.*?)\s+(\d+(?:[.,]\d+)?\s*(?:g|gr|gramm|ml|kg|l|liter|milliliter)?\s+\p{L}.*)$/iu.exec(raw.trim())
  if (mid) return [...parseChunkFull(mid[1], mine), ...parseChunkFull(mid[2], mine)]
  const { a, rest } = splitAmount(raw)
  if (!rest.length) return []
  const whole = strictFood(rest.join(' '), mine)
  if (whole) return [itemFor(raw, whole, a, rest)]
  // "Skyr Vanille", "Schoko Croissant", "Monster Energy": drop flavour/brand words and try again
  const plain = rest.filter((w) => !FLAVOURS.has(w))
  if (plain.length && plain.length < rest.length) {
    const f = strictFood(plain.join(' '), mine)
    if (f) return [itemFor(raw, f, a, plain)]
  }

  // split into the longest runs of words that each name a food
  const out: (ParsedItem | OpenPart)[] = []
  let i = 0
  let first = true
  while (i < rest.length) {
    let found: { food: Food; end: number } | undefined
    for (let end = rest.length; end > i; end--) {
      const f = strictFood(rest.slice(i, end).join(' '), mine)
      if (f) {
        found = { food: f, end }
        break
      }
    }
    if (found) {
      const seg = rest.slice(i, found.end)
      out.push(itemFor(seg.join(' '), found.food, first ? a : { unitWord: '' }, seg))
      i = found.end
    } else {
      // last resort: fuzzy match of the single word, otherwise keep it as "unknown"
      const f = rest[i].length >= 5 ? bestFood(rest[i], mine) : undefined
      out.push(f ? itemFor(rest[i], f, first ? a : { unitWord: '' }, [rest[i]]) : { text: rest[i], amount: first ? a : { unitWord: '' }, words: [rest[i]] })
      i++
    }
    first = false
  }
  // merge neighbouring unknown words back into one phrase ("Omas Spezialauflauf")
  const merged: (ParsedItem | OpenPart)[] = []
  for (const x of out) {
    const last = merged[merged.length - 1]
    if ('words' in x && last && 'words' in last) merged[merged.length - 1] = { text: `${last.text} ${x.text}`, amount: last.amount, words: [...last.words, ...x.words] }
    else merged.push(x)
  }
  // one unknown word next to a food is mostly a brand or a variety ("Rapunzel Nussmus", "Omas Lasagne"):
  // keep it as one open part that starts out as that food, so the user can still pick the exact product
  if (merged.length === 2) {
    const [x, y] = merged
    const open = 'words' in x ? x : 'words' in y ? y : undefined
    const item = open === x ? y : x
    if (open && open.words.length === 1 && !('words' in item)) {
      return [{ text: rest.join(' '), amount: a, words: rest, fallback: item.food }]
    }
  }
  return merged
}

/** Kept for callers that expect a single result. */
export function parsePart(raw: string, mine: Food[]): ParsedItem | string | null {
  const r = parseChunk(raw, mine)
  return r.length ? r[0] : null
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
    const prevIsWord = prev != null && /\p{L}$/u.test(prev) && !QTY_START.test(prev) && !/^(und|mit|dazu|plus|sowie|ca|circa|etwa|so|noch|hatte|habe|hab|ich|zum|zur|zu|am|aus|von|vom|gestern|heute|morgens|mittags|abends|einen?|einer|einem)$/i.test(prev)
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
    .split(/(?<!\d),|,(?!\d)|;|\n|\+|\bund\b|\bsowie\b|\bplus\b|\bdazu\b|\bim\b|\bdanach\b|\baußerdem\b|\bausserdem\b|\bzusätzlich\b|\bdann\b/i)
    .flatMap((chunk) => {
      if (!/\bmit\b/i.test(chunk)) return [chunk]
      if (/\bmit\s+\d/i.test(chunk)) return chunk.split(/\bmit\b/i)
      const words = normalize(chunk.replace(/[\d.,]+\s*(g|ml|kg|l)?\b/gi, ' '))
        .split(/\s+/)
        .filter((w) => w === 'mit' || (!STOP.has(w) && NUMBER_WORDS[w] === undefined && !UNITS.some(([re]) => re.test(w))))
        .join(' ')
      const whole = BUILTIN_FOODS.concat(mine).some((f) => foodScore(f, words, true) > 0 && /\bmit\b/i.test(f.name))
      return whole ? [chunk] : chunk.split(/\bmit\b/i)
    })
    .map((p) => p.trim())
    .filter(Boolean)
  const items: ParsedItem[] = []
  const open: OpenPart[] = []
  for (const p of parts) {
    // "Rührei aus drei Eiern" → one Rührei with the weight of three eggs
    const aus = /^(.*\S)\s+aus\s+(.+)$/i.exec(p)
    if (aus) {
      const [left] = parseChunk(aus[1], mine)
      const [right] = parseChunk(aus[2], mine)
      if (left && typeof left !== 'string' && right && typeof right !== 'string') {
        items.push({ ...left, grams: right.grams, nutrients: scale(left.food.per100, right.grams), amount: `aus ${right.amount}` })
        continue
      }
    }
    const amt = splitAmount(p)
    const prev = items[items.length - 1]
    if (!amt.rest.length && amt.a.count !== undefined && prev && !prev.amount.startsWith('aus')) {
      items[items.length - 1] = itemFor(prev.text, prev.food, amt.a, prev.text.split(/\s+/))
      continue
    }
    for (const r of parseChunkFull(p, mine)) {
      if ('words' in r) {
        // ignore leftovers that are only meal/time words
        if (r.words.every((w) => STOP.has(w))) continue
        open.push(r)
      } else items.push(r)
    }
  }
  return { items, unknown: open.map((o) => o.text), open, meal, dayOffset }
}

