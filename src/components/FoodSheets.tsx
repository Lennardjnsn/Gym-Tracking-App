import { Check, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Food, FoodLogEntry, MealType, Nutrients } from '../db/types'
import { formatNumber } from '../lib/format'
import { MEALS, scale } from '../lib/nutrition'
import type { MealAnalysis } from '../lib/ai'
import { NumberPad, type NumberPadTarget } from './NumberPad'
import { Segmented, Sheet } from './ui'

const short = (m: MealType) => MEALS.find((x) => x.id === m)!.label.replace('essen', '').replace('Frühstück', 'Früh')

export function NutrientLine({ n, grams }: { n: Nutrients; grams?: number }) {
  return (
    <span className="nutr-line">
      {grams ? `${formatNumber(grams)} g · ` : ''}
      <b>{formatNumber(Math.round(n.kcal))} kcal</b> · E {formatNumber(Math.round(n.protein))} · K {formatNumber(Math.round(n.carbs))} · F{' '}
      {formatNumber(Math.round(n.fat))}
    </span>
  )
}

export function MacroTiles({ n }: { n: Nutrients }) {
  return (
    <div className="macro-tiles">
      <div>
        <b>{formatNumber(Math.round(n.kcal))}</b>
        <span>kcal</span>
      </div>
      <div>
        <b>{formatNumber(Math.round(n.protein))} g</b>
        <span>Eiweiß</span>
      </div>
      <div>
        <b>{formatNumber(Math.round(n.carbs))} g</b>
        <span>Kohlenh.</span>
      </div>
      <div>
        <b>{formatNumber(Math.round(n.fat))} g</b>
        <span>Fett</span>
      </div>
    </div>
  )
}

/** Choose the amount of a food (or change a logged entry). */
export function PortionSheet({
  food,
  entry,
  meal: initialMeal,
  onClose,
  onSave,
  onDelete,
  onOpenRecipe,
}: {
  onOpenRecipe?: () => void
  food?: Food | null
  entry?: FoodLogEntry | null
  meal: MealType
  onClose: () => void
  onSave: (grams: number, meal: MealType) => void
  onDelete?: () => void
}) {
  const open = !!(food || entry)
  const [grams, setGrams] = useState(100)
  const [meal, setMeal] = useState<MealType>(initialMeal)
  const [pad, setPad] = useState(false)

  useEffect(() => {
    if (food) setGrams(food.lastGrams ?? food.servingG ?? 100)
    if (entry) setGrams(entry.grams)
    setMeal(entry?.meal ?? initialMeal)
  }, [food, entry, initialMeal])

  const n: Nutrients | null = food
    ? scale(food.per100, grams)
    : entry
      ? entry.grams > 0
        ? { kcal: (entry.kcal / entry.grams) * grams, protein: (entry.protein / entry.grams) * grams, carbs: (entry.carbs / entry.grams) * grams, fat: (entry.fat / entry.grams) * grams }
        : entry
      : null

  const chips = useMemo(() => {
    const base = food?.servingG
    const list: { label: string; g: number }[] = []
    if (base) {
      if (food?.recipe) list.push({ label: '½ Portion', g: Math.round(base / 2) })
      list.push({ label: food?.servingName ?? '1 Portion', g: base })
      list.push({ label: `2× (${formatNumber(base * 2)} g)`, g: base * 2 })
    }
    for (const g of [50, 100, 150, 200, 250]) if (!list.some((c) => c.g === g)) list.push({ label: `${g} g`, g })
    return list
  }, [food])

  const target: NumberPadTarget | null = pad
    ? { field: 'weightKg', title: 'Menge in Gramm', value: grams, placeholder: grams, step: 10, nextLabel: 'Übernehmen' }
    : null
  const editableGrams = !entry || entry.grams > 0

  return (
    <>
      <Sheet open={open && !pad} onClose={onClose} title={entry ? 'Eintrag bearbeiten' : 'Hinzufügen'}>
        {n && (
          <div className="stack">
            <div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{food?.name ?? entry?.name}</div>
              {food?.brand && <div className="hint">{food.brand}</div>}
            </div>
            {editableGrams && (
              <>
                <button className="portion-display" onClick={() => setPad(true)}>
                  <b>{formatNumber(grams)}</b> g
                  <span>{food?.recipe && food.servingG ? `${formatNumber(Math.round((grams / food.servingG) * 100) / 100)} ${grams === food.servingG ? 'Portion' : 'Portionen'} · tippen zum Ändern` : 'Tippen zum Ändern'}</span>
                </button>
                {food && (
                  <div className="chips" style={{ margin: 0, padding: 0, flexWrap: 'wrap' }}>
                    {chips.map((c) => (
                      <button key={c.label} className={`chip${grams === c.g ? ' active' : ''}`} onClick={() => setGrams(c.g)}>
                        {c.label}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            <MacroTiles n={n} />
            <Segmented value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m.id, label: short(m.id) }))} />
            <button className="btn btn--primary btn--block" disabled={editableGrams && grams <= 0} onClick={() => onSave(grams, meal)}>
              <Check size={20} /> {entry ? 'Speichern' : 'Hinzufügen'}
            </button>
            {food?.recipe && onOpenRecipe && (
              <button className="btn btn--block btn--ghost" onClick={onOpenRecipe}>
                Zutaten ansehen & bearbeiten
              </button>
            )}
            {onDelete && (
              <button className="btn btn--block" style={{ color: 'var(--danger)' }} onClick={onDelete}>
                <Trash2 size={18} /> Löschen
              </button>
            )}
          </div>
        )}
      </Sheet>
      <NumberPad
        target={target}
        onClose={() => setPad(false)}
        onCommit={(v) => {
          if (v !== undefined && v > 0) setGrams(Math.round(v))
          setPad(false)
        }}
      />
    </>
  )
}

export interface ReviewItem {
  name: string
  grams: number
  base: Nutrients & { grams: number }
  on: boolean
  confidence: 'hoch' | 'mittel' | 'niedrig'
}

export function toReviewItems(a: MealAnalysis): ReviewItem[] {
  return a.items.map((i) => ({
    name: i.name,
    grams: Math.round(i.grams),
    base: { grams: i.grams, kcal: i.kcal, protein: i.protein, carbs: i.carbs, fat: i.fat },
    on: true,
    confidence: i.confidence,
  }))
}

export const itemNutrients = (it: ReviewItem): Nutrients => {
  const f = it.base.grams > 0 ? it.grams / it.base.grams : 1
  return {
    kcal: Math.round(it.base.kcal * f),
    protein: Math.round(it.base.protein * f * 10) / 10,
    carbs: Math.round(it.base.carbs * f * 10) / 10,
    fat: Math.round(it.base.fat * f * 10) / 10,
  }
}

/** Check and adjust what the AI recognized before it is logged. */
export function ReviewSheet({
  items,
  note,
  photoUrl,
  meal: initialMeal,
  onChange,
  onClose,
  onSave,
}: {
  items: ReviewItem[] | null
  note?: string
  photoUrl?: string
  meal: MealType
  onChange: (items: ReviewItem[]) => void
  onClose: () => void
  onSave: (meal: MealType) => void
}) {
  const [meal, setMeal] = useState(initialMeal)
  const [edit, setEdit] = useState<number | null>(null)
  useEffect(() => setMeal(initialMeal), [initialMeal])
  if (!items) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const active = items.filter((i) => i.on)
  const total = active.map(itemNutrients).reduce((a, n) => ({ kcal: a.kcal + n.kcal, protein: a.protein + n.protein, carbs: a.carbs + n.carbs, fat: a.fat + n.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 })
  const update = (i: number, patch: Partial<ReviewItem>) => onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it)))

  return (
    <>
      <Sheet open={edit === null} onClose={onClose} title="Erkannt">
        <div className="stack">
          {photoUrl && <img src={photoUrl} alt="Deine Mahlzeit" className="review__photo" />}
          {items.length === 0 ? (
            <p className="hint" style={{ textAlign: 'center' }}>{note || 'Kein Essen erkannt.'}</p>
          ) : (
            <div className="list">
              {items.map((it, i) => {
                const n = itemNutrients(it)
                return (
                  <div key={i} className="row" style={{ opacity: it.on ? 1 : 0.45 }}>
                    <button
                      className={`check-btn${it.on ? ' on' : ''}`}
                      aria-label={it.on ? `${it.name} abwählen` : `${it.name} auswählen`}
                      onClick={() => update(i, { on: !it.on })}
                    >
                      <Check size={16} />
                    </button>
                    <div className="row__main">
                      <div className="row__title">
                        {it.name}
                        {it.confidence === 'niedrig' && <span className="badge" style={{ marginLeft: 6 }}>unsicher</span>}
                      </div>
                      <div className="row__sub">
                        {formatNumber(Math.round(n.kcal))} kcal · E {formatNumber(Math.round(n.protein))} g
                      </div>
                    </div>
                    <button className="gram-btn" onClick={() => setEdit(i)}>
                      {formatNumber(it.grams)} g
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          {note && items.length > 0 && <p className="hint" style={{ fontSize: 13, margin: '0 4px' }}>{note}</p>}
          {items.length > 0 && (
            <>
              <MacroTiles n={total} />
              <Segmented value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m.id, label: short(m.id) }))} />
              <button className="btn btn--primary btn--block" disabled={!active.length} onClick={() => onSave(meal)}>
                <Check size={20} /> {active.length} {active.length === 1 ? 'Eintrag' : 'Einträge'} speichern
              </button>
              <p className="hint" style={{ fontSize: 12, textAlign: 'center', margin: 0 }}>
                Mengen sind KI-Schätzungen – tippe auf die Grammzahl, um sie zu korrigieren.
              </p>
            </>
          )}
        </div>
      </Sheet>
      <NumberPad
        target={
          edit !== null
            ? { field: 'weightKg', title: items[edit]?.name ?? 'Menge', subtitle: 'Menge in Gramm', value: items[edit]?.grams, placeholder: items[edit]?.grams, step: 10, nextLabel: 'Übernehmen' }
            : null
        }
        onClose={() => setEdit(null)}
        onCommit={(v) => {
          if (edit !== null && v !== undefined && v > 0) update(edit, { grams: Math.round(v) })
          setEdit(null)
        }}
      />
    </>
  )
}

/** Simple form: custom food per 100 g, or quick add of calories. */
export function NutrientForm({
  open,
  title,
  perHundred,
  initialName = '',
  onClose,
  onSave,
}: {
  open: boolean
  title: string
  perHundred: boolean
  initialName?: string
  onClose: () => void
  onSave: (name: string, n: Nutrients, servingG?: number) => void
}) {
  const [name, setName] = useState(initialName)
  const [vals, setVals] = useState({ kcal: '', protein: '', carbs: '', fat: '', serving: '' })
  useEffect(() => {
    if (open) {
      setName(initialName)
      setVals({ kcal: '', protein: '', carbs: '', fat: '', serving: '' })
    }
  }, [open, initialName])
  const num = (s: string) => Number(s.replace(',', '.')) || 0
  const fields: { k: keyof typeof vals; label: string; unit: string }[] = [
    { k: 'kcal', label: 'Kalorien', unit: 'kcal' },
    { k: 'protein', label: 'Eiweiß', unit: 'g' },
    { k: 'carbs', label: 'Kohlenhydrate', unit: 'g' },
    { k: 'fat', label: 'Fett', unit: 'g' },
  ]
  if (perHundred) fields.push({ k: 'serving', label: 'Portion (optional)', unit: 'g' })
  const valid = (perHundred ? !!name.trim() : true) && num(vals.kcal) > 0

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="stack">
        <div className="list">
          <label className="field">
            <span className="field__label">Name</span>
            <input value={name} placeholder={perHundred ? 'z. B. Omas Lasagne' : 'optional'} onChange={(e) => setName(e.target.value)} />
          </label>
          {fields.map((f) => (
            <label key={f.k} className="field">
              <span className="field__label">{f.label}</span>
              <input inputMode="decimal" placeholder="0" value={vals[f.k]} onChange={(e) => setVals({ ...vals, [f.k]: e.target.value.replace(/[^\d,.]/g, '') })} />
              <span className="field__suffix">{f.unit}</span>
            </label>
          ))}
        </div>
        {perHundred && <p className="hint" style={{ fontSize: 13, margin: '0 4px' }}>Nährwerte pro 100 g – stehen auf der Verpackung.</p>}
        <button
          className="btn btn--primary btn--block"
          disabled={!valid}
          onClick={() =>
            onSave(name.trim(), { kcal: num(vals.kcal), protein: num(vals.protein), carbs: num(vals.carbs), fat: num(vals.fat) }, num(vals.serving) || undefined)
          }
        >
          <Check size={20} /> Speichern
        </button>
      </div>
    </Sheet>
  )
}
