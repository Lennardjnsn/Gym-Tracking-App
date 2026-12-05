import { Check, ChevronLeft, ClipboardPaste, ExternalLink, ImageIcon, Link2, Loader2, Minus, Plus, Search, Trash2, Type } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Food, RecipeIngredient } from '../db/types'
import { formatNumber } from '../lib/format'
import { searchFoods } from '../lib/foods'
import {
  deleteRecipe,
  draftFromAi,
  draftFromFood,
  draftFromLink,
  extractUrl,
  fetchRecipeLink,
  ingredientNutrients,
  parseRecipeText,
  recipeTotals,
  saveRecipe,
  type RecipeDraft,
} from '../lib/recipes'
import { MacroTiles } from './FoodSheets'
import { useToast } from './toast'
import { Sheet } from './ui'

type View = 'start' | 'text' | 'review' | 'ingredient'

const hasKey = () => !!localStorage.getItem('setlist-ai-key')

/**
 * Bring a recipe into the app: paste a link, a screenshot or the text.
 * The user checks the ingredients once – afterwards a portion is one tap.
 */
export function RecipeSheet({
  open,
  edit,
  mine,
  onClose,
  onSaved,
  onNeedKey,
}: {
  open: boolean
  /** an existing recipe to view / change */
  edit?: Food | null
  mine: Food[]
  onClose: () => void
  onSaved: (food: Food, logNow: boolean) => void
  onNeedKey: () => void
}) {
  const toast = useToast()
  const [view, setView] = useState<View>('start')
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [draft, setDraft] = useState<RecipeDraft | null>(null)
  const [ing, setIng] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [gramsText, setGramsText] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const photos = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setBusy(null)
    setIng(null)
    setConfirmDelete(false)
    if (edit?.recipe) {
      setDraft(draftFromFood(edit))
      setView('review')
    } else {
      setDraft(null)
      setUrl('')
      setText('')
      setView('start')
    }
  }, [open, edit])

  const run = async (label: string, fn: () => Promise<RecipeDraft | null>) => {
    setBusy(label)
    try {
      const d = await fn()
      if (!d) return
      if (!d.ingredients.length) {
        toast(d.note || 'Keine Zutaten gefunden – versuch es mit einem Screenshot oder dem Text.')
        return
      }
      setDraft(d)
      setView('review')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Das hat nicht geklappt')
    } finally {
      setBusy(null)
    }
  }

  const loadLink = () => {
    const u = extractUrl(url) ?? (/^[\w-]+(\.[\w-]+)+\//.test(url.trim()) ? `https://${url.trim()}` : undefined)
    if (!u) return toast('Das sieht nicht nach einem Link aus')
    run('Rezept wird geladen …', async () => {
      const r = await fetchRecipeLink(u)
      if (r.ingredients.length) return draftFromLink(u, r, mine)
      if (r.text && hasKey()) {
        const { analyzeRecipe } = await import('../lib/ai')
        return draftFromAi(await analyzeRecipe({ text: r.text }), 'link', u)
      }
      const d = draftFromLink(u, r, mine)
      if (d.ingredients.length >= 2) return d
      toast(/instagram|tiktok|facebook|pinterest|youtube/.test(u) ? 'Diese Seite gibt das Rezept nicht frei – mach einfach einen Screenshot davon.' : 'Auf der Seite wurde kein Rezept gefunden – probier einen Screenshot.')
      return null
    })
  }

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText()
      if (!t.trim()) return toast('Die Zwischenablage ist leer')
      setUrl(extractUrl(t) ?? t.trim())
    } catch {
      toast('Halte das Feld gedrückt und wähle „Einsetzen“')
    }
  }

  const fromPhotos = (files: File[]) => {
    if (!hasKey()) {
      toast('Für Screenshots braucht es deinen KI-Schlüssel – oder kopiere den Text aus dem Bild')
      return onNeedKey()
    }
    run(files.length > 1 ? `${files.length} Bilder werden gelesen …` : 'Rezept wird gelesen …', async () => {
      const { analyzeRecipe } = await import('../lib/ai')
      return draftFromAi(await analyzeRecipe({ photos: files.slice(0, 4) }), 'photo')
    })
  }

  const fromText = (ai: boolean) => {
    if (!text.trim()) return
    if (ai)
      return run('Rezept wird gelesen …', async () => {
        const { analyzeRecipe } = await import('../lib/ai')
        return draftFromAi(await analyzeRecipe({ text }), 'text')
      })
    run('Zutaten werden erkannt …', async () => parseRecipeText(text, mine))
  }

  const totals = useMemo(() => (draft ? recipeTotals(draft) : null), [draft])
  const update = (i: number, patch: Partial<RecipeIngredient>) =>
    setDraft((d) => (d ? { ...d, ingredients: d.ingredients.map((x, j) => (j === i ? { ...x, ...patch } : x)) } : d))

  const openIngredient = (i: number) => {
    const it = draft!.ingredients[i]
    setIng(i)
    setQuery(it.kind === 'food' ? it.name.replace(/\s*\(.*$/, '') : it.name)
    setGramsText(it.grams ? String(it.grams) : '')
    setView('ingredient')
  }

  const save = async (logNow: boolean) => {
    if (!draft) return
    const food = await saveRecipe(draft)
    onSaved(food, logNow)
  }

  const back = () => {
    if (view === 'ingredient') setView('review')
    else if (view === 'text') setView('start')
    else if (view === 'review' && !edit) setView('start')
  }
  const canBack = view === 'ingredient' || view === 'text' || (view === 'review' && !edit)
  const backBtn = canBack ? (
    <button className="sheet__close" aria-label="Zurück" onClick={back}>
      <ChevronLeft size={20} />
    </button>
  ) : undefined

  const title = view === 'ingredient' ? 'Zutat' : view === 'review' ? (edit ? 'Rezept' : 'Rezept prüfen') : 'Rezept hinzufügen'

  return (
    <Sheet open={open} onClose={onClose} title={title} left={backBtn}>
      {busy ? (
        <div className="recipe-busy">
          <Loader2 size={28} className="spin" />
          <div>{busy}</div>
        </div>
      ) : view === 'start' ? (
        <div className="stack">
          <p className="hint" style={{ margin: '0 4px', fontSize: 14 }}>
            Einmal reinholen und prüfen – danach trägst du eine Portion mit einem Tipp ein.
          </p>
          <div className="list recipe-link">
            <div className="recipe-link__head">
              <Link2 size={20} />
              <div>
                <b>Link einfügen</b>
                <span>Chefkoch, Lecker, Blogs und die meisten Rezeptseiten</span>
              </div>
            </div>
            <div className="recipe-link__row">
              <input
                type="url"
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                placeholder="https://…"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadLink()}
                enterKeyHint="go"
                aria-label="Link zum Rezept"
              />
              <button className="btn btn--sm" onClick={paste}>
                <ClipboardPaste size={16} /> Einfügen
              </button>
            </div>
            <div style={{ padding: '0 14px 14px' }}>
              <button className="btn btn--primary btn--block" disabled={!url.trim()} onClick={loadLink}>
                Rezept laden
              </button>
            </div>
          </div>
          <div className="list">
            <button className="row row--tappable" onClick={() => photos.current?.click()}>
              <ImageIcon size={20} className="row__icon" />
              <div className="row__main">
                <div className="row__title">Screenshot oder Foto</div>
                <div className="row__sub">{hasKey() ? 'Instagram, TikTok, Kochbuch – auch mehrere Bilder' : 'Mit deinem KI-Schlüssel (Profil → KI-Erkennung)'}</div>
              </div>
            </button>
            <button className="row row--tappable" onClick={() => setView('text')}>
              <Type size={20} className="row__icon" />
              <div className="row__main">
                <div className="row__title">Text einfügen</div>
                <div className="row__sub">Aus WhatsApp, Notizen oder einer Webseite kopiert</div>
              </div>
            </button>
          </div>
          <p className="hint" style={{ margin: '0 4px', fontSize: 13 }}>
            Tipp: Auf dem iPhone kannst du Text direkt in Screenshots markieren und kopieren. Dann „Text einfügen“ – das klappt auch ohne KI.
          </p>
          <input
            ref={photos}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length) fromPhotos(files)
            }}
          />
        </div>
      ) : view === 'text' ? (
        <div className="stack">
          <label className="field field--stacked list">
            <textarea
              rows={9}
              autoFocus
              placeholder={'Zum Beispiel:\nFür 4 Portionen\n400 g Spaghetti\n200 g Speck\n3 Eier\n75 g Parmesan'}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Rezept-Text"
            />
          </label>
          <p className="hint" style={{ margin: '0 4px', fontSize: 13 }}>Füge ruhig das ganze Rezept ein – die Zubereitung wird ignoriert.</p>
          <button className="btn btn--primary btn--block" disabled={!text.trim()} onClick={() => fromText(false)}>
            Zutaten erkennen
          </button>
          {hasKey() && (
            <button className="btn btn--block" disabled={!text.trim()} onClick={() => fromText(true)}>
              Mit KI auslesen
            </button>
          )}
        </div>
      ) : view === 'review' && draft && totals ? (
        <div className="stack">
          <div className="list">
            <label className="field">
              <span className="field__label">Name</span>
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-label="Name des Rezepts" />
            </label>
            <div className="field">
              <span className="field__label" style={{ flex: 1 }}>Portionen</span>
              <span className="stepper">
                <button aria-label="Eine Portion weniger" disabled={draft.servings <= 1} onClick={() => setDraft({ ...draft, servings: Math.max(1, draft.servings - 1) })}>
                  <Minus size={16} />
                </button>
                <span className="stepper__value">{draft.servings}</span>
                <button aria-label="Eine Portion mehr" onClick={() => setDraft({ ...draft, servings: Math.min(50, draft.servings + 1) })}>
                  <Plus size={16} />
                </button>
              </span>
            </div>
          </div>

          <div>
            <MacroTiles n={totals.perPortion} />
            <p className="hint" style={{ margin: '6px 4px 0', fontSize: 13, textAlign: 'center' }}>
              pro Portion{totals.portionG ? ` · ca. ${formatNumber(totals.portionG)} g` : ''} · ganzes Rezept {formatNumber(Math.round(totals.total.kcal))} kcal
            </p>
          </div>

          {draft.ingredients.some((i) => i.on && i.kind === 'unknown') && (
            <div className="recipe-warn">
              {draft.ingredients.filter((i) => i.on && i.kind === 'unknown').length} Zutat(en) nicht erkannt – antippen und zuordnen, sonst fehlen sie in den Kalorien.
            </div>
          )}

          <div className="list">
            {draft.ingredients.map((it, i) => {
              const n = ingredientNutrients(it)
              return (
                <div key={i} className="row" style={{ opacity: it.on ? 1 : 0.45 }}>
                  <button className={`check-btn${it.on ? ' on' : ''}`} aria-label={it.on ? `${it.name} weglassen` : `${it.name} mitrechnen`} onClick={() => update(i, { on: !it.on })}>
                    <Check size={16} />
                  </button>
                  <button className="row__main" style={{ textAlign: 'left' }} onClick={() => openIngredient(i)}>
                    <div className="row__title">{it.name}</div>
                    <div className={`row__sub${it.kind === 'unknown' && it.on ? ' recipe-unknown' : ''}`}>
                      {it.kind === 'spice'
                        ? 'Gewürz · ohne Kalorien'
                        : it.kind === 'unknown'
                          ? `„${it.text}“ – antippen zum Zuordnen`
                          : `${formatNumber(it.grams)} g · ${formatNumber(Math.round(n.kcal))} kcal · E ${formatNumber(Math.round(n.protein))} g`}
                    </div>
                  </button>
                </div>
              )
            })}
            <button
              className="row row--tappable row--accent"
              onClick={() => {
                const i = draft.ingredients.length
                setDraft({ ...draft, ingredients: [...draft.ingredients, { text: '', name: '', grams: 0, kind: 'unknown', on: true }] })
                setIng(i)
                setQuery('')
                setGramsText('')
                setView('ingredient')
              }}
            >
              <Plus size={20} />
              <div className="row__main">
                <div className="row__title">Zutat hinzufügen</div>
              </div>
            </button>
          </div>
          {draft.note && <p className="hint" style={{ margin: '0 4px', fontSize: 13 }}>{draft.note}</p>}

          <button className="btn btn--primary btn--block" onClick={() => save(true)}>
            <Check size={20} /> Speichern & Portion eintragen
          </button>
          <button className="btn btn--block" onClick={() => save(false)}>
            {edit ? 'Änderungen speichern' : 'Nur speichern'}
          </button>
          {draft.url && (
            <a className="recipe-src" href={draft.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={14} /> Original-Rezept öffnen
            </a>
          )}
          {edit &&
            (confirmDelete ? (
              <button
                className="btn btn--block"
                style={{ color: 'var(--danger)' }}
                onClick={async () => {
                  await deleteRecipe(edit.id)
                  toast('Rezept gelöscht')
                  onClose()
                }}
              >
                <Trash2 size={18} /> Wirklich löschen?
              </button>
            ) : (
              <button className="btn btn--block btn--ghost" style={{ color: 'var(--danger)' }} onClick={() => setConfirmDelete(true)}>
                <Trash2 size={18} /> Rezept löschen
              </button>
            ))}
        </div>
      ) : view === 'ingredient' && draft && ing !== null && draft.ingredients[ing] ? (
        <IngredientEditor
          it={draft.ingredients[ing]}
          mine={mine}
          query={query}
          onQuery={setQuery}
          gramsText={gramsText}
          onGrams={setGramsText}
          onChange={(patch) => update(ing, patch)}
          onDone={() => {
            const g = Math.round(Number(gramsText.replace(',', '.')) || 0)
            const cur = draft.ingredients[ing]
            if (!cur.name && !cur.per100) {
              // empty new line that was never filled in
              setDraft({ ...draft, ingredients: draft.ingredients.filter((_, j) => j !== ing) })
            } else update(ing, { grams: cur.kind === 'spice' ? 0 : g })
            setView('review')
          }}
          onRemove={() => {
            setDraft({ ...draft, ingredients: draft.ingredients.filter((_, j) => j !== ing) })
            setView('review')
          }}
        />
      ) : null}
    </Sheet>
  )
}

function IngredientEditor({
  it,
  mine,
  query,
  onQuery,
  gramsText,
  onGrams,
  onChange,
  onDone,
  onRemove,
}: {
  it: RecipeIngredient
  mine: Food[]
  query: string
  onQuery: (q: string) => void
  gramsText: string
  onGrams: (g: string) => void
  onChange: (patch: Partial<RecipeIngredient>) => void
  onDone: () => void
  onRemove: () => void
}) {
  const results = useMemo(() => (query.trim() ? searchFoods(query, mine, 8).filter((f) => !f.recipe) : []), [query, mine])
  return (
    <div className="stack">
      {it.text && (
        <p className="hint" style={{ margin: '0 4px', fontSize: 14 }}>
          Im Rezept: „{it.text}“
        </p>
      )}
      <div className="list">
        <label className="field">
          <span className="field__label">Menge</span>
          <input inputMode="decimal" placeholder="0" value={it.kind === 'spice' ? '' : gramsText} disabled={it.kind === 'spice'} onChange={(e) => onGrams(e.target.value.replace(/[^\d,.]/g, ''))} />
          <span className="field__suffix">g</span>
        </label>
      </div>
      <div>
        <div className="section__header">Lebensmittel</div>
        <label className="search">
          <Search size={18} />
          <input type="search" placeholder="Zutat suchen" value={query} onChange={(e) => onQuery(e.target.value)} enterKeyHint="search" aria-label="Zutat suchen" />
        </label>
      </div>
      <div className="list">
        {results.map((f) => {
          const active = it.kind === 'food' && it.foodId === f.id
          return (
            <button
              key={f.id}
              className="row row--tappable"
              onClick={() => {
                const g = Math.round(Number(gramsText.replace(',', '.')) || 0) || f.servingG || 100
                onGrams(String(g))
                onChange({ kind: 'food', name: f.name, foodId: f.id, per100: f.per100, on: true, grams: g })
              }}
            >
              <div className="row__main">
                <div className="row__title">{f.name}</div>
                <div className="row__sub">
                  {formatNumber(f.per100.kcal)} kcal · E {formatNumber(f.per100.protein)} g pro 100 g
                </div>
              </div>
              {active && <Check size={18} color="var(--accent)" />}
            </button>
          )
        })}
        <button className="row row--tappable" onClick={() => onChange({ kind: 'spice', per100: undefined, foodId: undefined, name: it.name || query || 'Gewürz', grams: 0, on: true })}>
          <div className="row__main">
            <div className="row__title">Ohne Kalorien</div>
            <div className="row__sub">Salz, Gewürze, Kräuter, Wasser</div>
          </div>
          {it.kind === 'spice' && <Check size={18} color="var(--accent)" />}
        </button>
      </div>
      <button className="btn btn--primary btn--block" onClick={onDone}>
        <Check size={20} /> Fertig
      </button>
      <button className="btn btn--block btn--ghost" style={{ color: 'var(--danger)' }} onClick={onRemove}>
        <Trash2 size={18} /> Zutat entfernen
      </button>
    </div>
  )
}
