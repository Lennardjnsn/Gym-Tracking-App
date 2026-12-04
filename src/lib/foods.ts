import type { Food } from '../db/types'

/**
 * Basic foods (per 100 g, rounded averages from common nutrition tables).
 * Branded products come from Open Food Facts via search / barcode.
 */
type Row = [name: string, kcal: number, protein: number, carbs: number, fat: number, servingG?: number, servingName?: string]

const ROWS: Row[] = [
  // Eiweiß
  ['Hähnchenbrust (roh)', 110, 23, 0, 1.5, 150, '1 Filet'],
  ['Hähnchenbrust (gebraten)', 160, 31, 0, 3.5, 130, '1 Filet'],
  ['Putenbrust (roh)', 105, 24, 0, 1, 150, '1 Filet'],
  ['Rinderhackfleisch (mager, 5 %)', 125, 21, 0, 5, 125],
  ['Rinderhackfleisch (20 %)', 250, 17, 0, 20, 125],
  ['Rindersteak (roh)', 130, 22, 0, 4.5, 200, '1 Steak'],
  ['Lachs (roh)', 200, 20, 0, 13, 125, '1 Filet'],
  ['Thunfisch (Dose, im eigenen Saft)', 110, 25, 0, 1, 130, '1 Dose'],
  ['Garnelen', 85, 19, 0, 1, 100],
  ['Ei (Größe M)', 145, 12.5, 0.7, 10, 60, '1 Ei'],
  ['Eiklar', 50, 11, 0.7, 0.2, 33, '1 Eiklar'],
  ['Magerquark', 67, 12, 4, 0.3, 250, '1 Becher'],
  ['Skyr natur', 63, 11, 4, 0.2, 150, '1 Portion'],
  ['Griechischer Joghurt (10 %)', 120, 4, 4, 10, 150],
  ['Naturjoghurt (1,5 %)', 47, 3.5, 4.5, 1.5, 150],
  ['Hüttenkäse', 98, 12.5, 3, 4, 200, '1 Becher'],
  ['Whey Protein (Pulver)', 380, 78, 6, 5, 30, '1 Messlöffel'],
  ['Tofu natur', 120, 13, 1.5, 7, 100],
  ['Linsen (gekocht)', 115, 9, 17, 0.5, 150],
  ['Kichererbsen (Dose, abgetropft)', 120, 7, 16, 2.5, 120],
  ['Kidneybohnen (Dose, abgetropft)', 105, 7.5, 15, 0.5, 120],
  ['Gouda (45 %)', 365, 25, 0, 29, 30, '1 Scheibe'],
  ['Mozzarella', 250, 18, 1, 19, 125, '1 Kugel'],
  ['Feta', 265, 17, 0.5, 21, 50],
  ['Kochschinken', 110, 19, 1, 3.5, 20, '1 Scheibe'],
  ['Salami', 380, 22, 1, 32, 10, '1 Scheibe'],
  // Kohlenhydrate
  ['Haferflocken', 370, 13.5, 59, 7, 60, '1 Portion'],
  ['Reis (gekocht)', 130, 2.7, 28, 0.3, 200],
  ['Reis (roh)', 350, 7, 78, 0.6, 75, '1 Portion'],
  ['Nudeln (gekocht)', 150, 5.5, 30, 1, 250],
  ['Nudeln (roh)', 355, 12.5, 71, 1.5, 100, '1 Portion'],
  ['Kartoffeln (gekocht)', 75, 2, 16, 0.1, 250],
  ['Süßkartoffel (gekocht)', 85, 1.6, 19, 0.1, 200],
  ['Pommes frites', 290, 3.5, 36, 14, 150],
  ['Vollkornbrot', 220, 7.5, 40, 1.5, 50, '1 Scheibe'],
  ['Weißbrot / Toast', 260, 8, 48, 3.5, 30, '1 Scheibe'],
  ['Brötchen', 265, 8.5, 52, 1.5, 55, '1 Brötchen'],
  ['Wrap (Weizen)', 300, 8, 50, 7, 60, '1 Wrap'],
  ['Reiswaffel', 385, 8, 80, 3, 8, '1 Waffel'],
  ['Cornflakes', 375, 7.5, 84, 1, 40],
  ['Müsli (ohne Zucker)', 360, 10, 60, 7, 60],
  ['Couscous (gekocht)', 115, 4, 23, 0.2, 200],
  ['Quinoa (gekocht)', 120, 4.4, 21, 1.9, 185],
  // Obst & Gemüse
  ['Banane', 95, 1.1, 21, 0.2, 120, '1 Banane'],
  ['Apfel', 55, 0.3, 12.5, 0.2, 180, '1 Apfel'],
  ['Beeren (gemischt, TK)', 45, 1, 8, 0.4, 125],
  ['Orange', 47, 1, 9, 0.2, 180, '1 Orange'],
  ['Weintrauben', 70, 0.7, 16, 0.2, 125],
  ['Datteln (getrocknet)', 285, 2, 66, 0.5, 8, '1 Dattel'],
  ['Brokkoli', 35, 3, 3, 0.4, 200],
  ['Paprika', 30, 1, 5, 0.3, 150, '1 Paprika'],
  ['Tomate', 18, 0.9, 3, 0.2, 80, '1 Tomate'],
  ['Gurke', 12, 0.6, 2, 0.1, 100],
  ['Salat (gemischt)', 15, 1.3, 1.5, 0.2, 80],
  ['Möhre', 35, 0.8, 7, 0.2, 80, '1 Möhre'],
  ['Avocado', 160, 2, 2, 15, 70, '½ Avocado'],
  // Fette, Nüsse
  ['Olivenöl', 884, 0, 0, 100, 10, '1 EL'],
  ['Butter', 740, 0.7, 0.6, 82, 10, '1 Portion'],
  ['Erdnussbutter', 600, 25, 14, 50, 15, '1 EL'],
  ['Mandeln', 600, 21, 6, 53, 25, '1 Handvoll'],
  ['Walnüsse', 680, 15, 7, 65, 25, '1 Handvoll'],
  ['Nussmischung', 610, 18, 12, 53, 30, '1 Handvoll'],
  // Getränke
  ['Milch (1,5 %)', 47, 3.4, 4.9, 1.5, 250, '1 Glas'],
  ['Milch (3,5 %)', 64, 3.3, 4.8, 3.5, 250, '1 Glas'],
  ['Haferdrink', 45, 0.5, 7, 1.5, 250, '1 Glas'],
  ['Orangensaft', 45, 0.7, 9, 0.2, 250, '1 Glas'],
  ['Cola', 42, 0, 10.6, 0, 330, '1 Dose'],
  ['Bier', 43, 0.5, 3, 0, 500, '1 Flasche'],
  ['Kaffee mit Milch', 15, 1, 1.5, 0.5, 200, '1 Tasse'],
  // Snacks & Gerichte
  ['Proteinriegel', 360, 32, 30, 12, 60, '1 Riegel'],
  ['Zartbitterschokolade (70 %)', 580, 8, 33, 43, 20, '2 Stück'],
  ['Pizza Margherita', 250, 10, 30, 9, 350, '1 Pizza'],
  ['Döner Kebab', 215, 12, 20, 9, 400, '1 Döner'],
  ['Burger (Fast Food)', 255, 13, 25, 11, 220, '1 Burger'],
  ['Spaghetti Bolognese', 135, 7, 17, 4, 400, '1 Teller'],
  ['Honig', 305, 0.4, 76, 0, 20, '1 TL'],
]

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c]!)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const BUILTIN_FOODS: Food[] = ROWS.map(([name, kcal, protein, carbs, fat, servingG, servingName]) => ({
  id: `b:${slug(name)}`,
  name,
  per100: { kcal, protein, carbs, fat },
  servingG,
  servingName,
  source: 'builtin',
  useCount: 0,
}))

export const normalize = (s: string) =>
  s
    .toLocaleLowerCase('de')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()

/** Every word of the query must appear in name or brand. */
export function matchFood(f: Pick<Food, 'name' | 'brand'>, query: string): boolean {
  const hay = normalize(`${f.name} ${f.brand ?? ''}`)
  return normalize(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w))
}
