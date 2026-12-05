/**
 * Fetches a recipe page and extracts the schema.org "Recipe" data most recipe sites embed
 * (Chefkoch, Lecker, EatSmarter, most blogs). Falls back to the page's plain text.
 * Nothing is stored.
 */

export interface RecipeData {
  title?: string
  servings?: number
  ingredients: string[]
  image?: string
  /** plain page text when no structured data was found */
  text?: string
}

const MAX_HTML = 3 * 1024 * 1024

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))

const clean = (s: unknown) => (typeof s === 'string' ? decode(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '')

function findRecipe(node: unknown, depth = 0): Record<string, unknown> | undefined {
  if (!node || typeof node !== 'object' || depth > 6) return undefined
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipe(n, depth + 1)
      if (r) return r
    }
    return undefined
  }
  const o = node as Record<string, unknown>
  const t = o['@type']
  if (t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))) return o
  for (const k of ['@graph', 'mainEntity', 'itemListElement', 'item']) {
    const r = findRecipe(o[k], depth + 1)
    if (r) return r
  }
  return undefined
}

export function parseServings(y: unknown): number | undefined {
  const list = Array.isArray(y) ? y : [y]
  for (const v of list) {
    const n = typeof v === 'number' ? v : Number(String(v ?? '').match(/\d+/)?.[0])
    if (Number.isFinite(n) && n > 0 && n <= 100) return n
  }
  return undefined
}

function imageOf(img: unknown): string | undefined {
  if (typeof img === 'string') return img
  if (Array.isArray(img)) return imageOf(img[0])
  if (img && typeof img === 'object') return imageOf((img as { url?: unknown }).url)
  return undefined
}

export function extractRecipe(html: string): RecipeData {
  const scripts = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  for (const m of scripts) {
    let data: unknown
    try {
      data = JSON.parse(m[1].trim())
    } catch {
      continue
    }
    const r = findRecipe(data)
    if (!r) continue
    const ingredients = (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : Array.isArray(r.ingredients) ? r.ingredients : [])
      .map(clean)
      .filter(Boolean)
      .slice(0, 80)
    if (!ingredients.length) continue
    const img = imageOf(r.image)
    return { title: clean(r.name).slice(0, 120) || undefined, servings: parseServings(r.recipeYield), ingredients, image: img?.startsWith('https://') ? img : undefined }
  }
  const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]).slice(0, 120) || undefined
  const text = decode(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
    .slice(0, 20000)
  return { title, ingredients: [], text }
}

export async function fetchRecipe(raw: string): Promise<RecipeData> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('invalid url')
  }
  if (!/^https?:$/.test(url.protocol) || url.port || url.username) throw new Error('invalid url')
  const res = await fetch(url.toString(), {
    redirect: 'follow',
    signal: AbortSignal.timeout(10000),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RecipeImport/1.0)', Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.5' },
  })
  if (!res.ok) throw new Error(`status ${res.status}`)
  if (!(res.headers.get('Content-Type') ?? '').includes('html')) throw new Error('not html')
  const reader = res.body!.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (size < MAX_HTML) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    size += value.length
  }
  reader.cancel().catch(() => {})
  const html = new TextDecoder().decode(chunks.length === 1 ? chunks[0] : new Uint8Array(await new Blob(chunks).arrayBuffer()))
  return extractRecipe(html)
}
