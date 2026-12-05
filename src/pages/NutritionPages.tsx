import { useLiveQuery } from 'dexie-react-hooks'
import { CoachBox, useCoach } from '../components/Coach'
import {
  Mic, Undo2, X,
  Barcode, Camera, ChefHat, ChevronLeft, ChevronRight, Copy, Flame, Lightbulb, Loader2, Plus, Search, Settings2, Sparkles, Zap,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BarcodeScanner } from '../components/BarcodeScanner'
import { NutrientForm, NutrientLine, PortionSheet, ReviewSheet, type ReviewItem, itemNutrients, toReviewItems } from '../components/FoodSheets'
import { RecipeSheet } from '../components/RecipeSheet'
import { SwipeToDelete } from '../components/SwipeToDelete'
import { useToast } from '../components/toast'
import { LargeTitle, Row, Section, Segmented, Sheet, Toggle, TopBar } from '../components/ui'
import { dateToTime, localDate, setWeight, useWeightEntries } from '../db/body'
import { db } from '../db/db'
import {
  copyMeal, deleteEntries, deleteEntry, logFood, suggestMeal, usualGrams, type MealSuggestion, logItems, quickAdd, saveCustomFood, updateEntry, useDayLog, useMyFoods, useRecentFoods,
} from '../db/food'
import { updateSettings, useSettings } from '../db/settings'
import type { ActivityLevel, Food, FoodLogEntry, Goal, MealType, Nutrients, Sex, TrainingProfile } from '../db/types'
import { useActiveWorkout } from '../db/workouts'
import { BUILTIN_FOODS, FOOD_CATEGORIES, searchFoods } from '../lib/foods'
import { openGrams, parseMealText, resolveOpen, type OpenPart, type ParsedItem, type ParsedMeal } from '../lib/describe'
import { useSpeech } from '../lib/speech'
import { formatNumber } from '../lib/format'
import { adviseMeal, usualTrainingHour } from '../lib/mealAdvice'
import {
  ACTIVITY_LABELS, bmr, byMeal, dayTargets, GOAL_KCAL, GOAL_PROTEIN, MEALS, mealForTime, missingForTargets, sumNutrients, workoutKcal,
} from '../lib/nutrition'
import { lookupBarcode, searchProducts } from '../lib/openFoodFacts'
import { GOAL_LABELS } from '../lib/planGenerator'

const dayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

function shiftDate(date: string, days: number) {
  const d = new Date(dateToTime(date))
  d.setDate(d.getDate() + days)
  return localDate(d)
}

function dayLabel(date: string) {
  const today = localDate()
  if (date === today) return 'Heute'
  if (date === shiftDate(today, -1)) return 'Gestern'
  return dayFmt.format(dateToTime(date))
}

/** Everything needed for a day's targets: weight, training calories, workouts. */
export function useDayContext(date: string) {
  const settings = useSettings()
  const weights = useWeightEntries()
  const weightKg = weights?.find((w) => w.date <= date)?.weightKg ?? weights?.[weights.length - 1]?.weightKg ?? settings.profile?.bodyWeightKg
  const data = useLiveQuery(async () => {
    const start = dateToTime(date) - 12 * 3600000
    const end = start + 24 * 3600000
    const [day, recent, exList] = await Promise.all([
      db.workouts.where('startedAt').between(start, end).toArray(),
      db.workouts.orderBy('startedAt').reverse().limit(30).toArray(),
      db.exercises.toArray(),
    ])
    return { day, recent: recent.reverse(), exercises: new Map(exList.map((e) => [e.id, e])) }
  }, [date])
  const trainingKcal = data && weightKg ? data.day.reduce((s, w) => s + workoutKcal(w, data.exercises, weightKg), 0) : 0
  const targets = weightKg ? dayTargets(settings, weightKg, trainingKcal) : null
  return { settings, weightKg, targets, trainingKcal, data }
}

// ───────────────────────── Day view ─────────────────────────

export function NutritionPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const date = params.get('date') ?? localDate()
  const today = localDate()
  const isToday = date === today
  const setDate = (d: string) => setParams(d === today ? {} : { date: d }, { replace: true })
  const log = useDayLog(date)
  const myFoods = useMyFoods()
  const coach = useCoach()
  const foodTips = (coach?.insights ?? []).filter((i) => i.area !== 'training' && i.id !== 'setup-food' && i.id !== 'weigh').slice(0, 1)
  const active = useActiveWorkout()
  const { settings, weightKg, targets, trainingKcal, data } = useDayContext(date)
  // voice logging right on the day view – no page change, so the mic/keyboard opens instantly
  const [voice, setVoice] = useState(false)
  const [voiceText, setVoiceText] = useState('')
  const speech = useSpeech(setVoiceText)
  const openVoice = () => {
    setVoice(true)
    if (speech.supported) speech.start(voiceText)
  }
  const [editing, setEditing] = useState<FoodLogEntry | null>(null)
  // one-tap suggestions for empty meals ("wie üblich" / "wie gestern")
  const suggestions = useLiveQuery(async () => {
    const out: Partial<Record<MealType, MealSuggestion>> = {}
    for (const m of MEALS) {
      const sug = await suggestMeal(m.id, date, shiftDate(date, -1))
      if (sug) out[m.id] = sug
    }
    return out
  }, [date, log?.length])

  const eaten = useMemo(() => sumNutrients(log ?? []), [log])
  const meals = useMemo(() => byMeal(log ?? []), [log])
  const remaining: Nutrients | null = targets
    ? { kcal: targets.kcal - eaten.kcal, protein: targets.protein - eaten.protein, carbs: targets.carbs - eaten.carbs, fat: targets.fat - eaten.fat }
    : null

  const advice = useMemo(() => {
    if (!isToday || !targets || !remaining || !weightKg || !data || settings.nutrition?.tips === false) return null
    const finished = data.day.filter((w) => w.endedAt)
    return adviseMeal({
      now: new Date(),
      goal: settings.profile!.goal,
      weightKg,
      remaining,
      target: targets,
      eatenToday: eaten,
      lastWorkout: finished[finished.length - 1],
      activeWorkout: !!active,
      usualHour: usualTrainingHour(data.recent),
      trainedToday: data.day.length > 0,
      myFoods: myFoods ?? [],
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isToday, targets?.kcal, eaten.kcal, eaten.protein, data, active?.id, myFoods?.length])

  const add = (meal: MealType) => navigate(`/nutrition/add?meal=${meal}&date=${date}`)

  return (
    <main className="screen">
      <LargeTitle
        title="Ernährung"
        action={
          <button className="icon-btn" aria-label="Bedarf & Ziele" onClick={() => navigate('/nutrition/setup')}>
            <Settings2 size={22} />
          </button>
        }
      />
      <div className="day-switch">
        <button className="icon-btn" aria-label="Vorheriger Tag" onClick={() => setDate(shiftDate(date, -1))}>
          <ChevronLeft size={22} />
        </button>
        <button className="day-switch__label" onClick={() => setDate(today)}>
          {dayLabel(date)}
        </button>
        <button className="icon-btn" aria-label="Nächster Tag" disabled={isToday} onClick={() => setDate(shiftDate(date, 1))}>
          <ChevronRight size={22} />
        </button>
      </div>

      {targets && remaining ? (
        <DaySummary eaten={eaten} targets={targets} remaining={remaining} trainingKcal={trainingKcal} />
      ) : (
        <button className="card onb-card" onClick={() => navigate('/nutrition/setup')}>
          <Flame size={24} />
          <div style={{ flex: 1, textAlign: 'left' }}>
            <div style={{ fontWeight: 700 }}>Kalorienbedarf berechnen</div>
            <div className="hint" style={{ fontSize: 14 }}>
              Mit {missingForTargets({ ...settings.profile!, bodyWeightKg: weightKg }).join(', ') || 'deinen Daten'} berechnet Plates deinen Grundumsatz und deine Ziele.
            </div>
          </div>
          <ChevronRight size={20} />
        </button>
      )}

      <button className="voice-hero" onClick={openVoice}>
        <span className="voice-hero__mic"><Mic size={26} /></span>
        <span className="voice-hero__text">
          <b>Essen sagen</b>
          <small>Sprich einfach, was du gegessen hast – Plates trägt es ein</small>
        </span>
      </button>
      <button className="btn btn--block" style={{ marginBottom: 20 }} onClick={() => add(mealForTime())}>
        <Search size={18} /> Suchen, Foto oder Barcode
      </button>

      {isToday && foodTips.length > 0 && (
        <Section>
          <CoachBox insights={foodTips} />
        </Section>
      )}

      {advice && (
        <Section>
          <div className="advice">
            <div className="advice__head">
              <Lightbulb size={18} />
              <b>{advice.title}</b>
            </div>
            <p>{advice.text}</p>
            {advice.suggestions.map((s, i) => (
              <button
                key={i}
                className="advice__sugg"
                onClick={async () => {
                  const meal = mealForTime()
                  for (const p of s.parts) await logFood(p.food, p.grams, meal, date)
                  toast('Eingetragen')
                }}
              >
                <span style={{ flex: 1, textAlign: 'left' }}>
                  {s.parts.map((p) => `${formatNumber(p.grams)} g ${p.food.name}`).join(' + ')}
                  <small>
                    {formatNumber(Math.round(s.total.kcal))} kcal · {formatNumber(Math.round(s.total.protein))} g Eiweiß
                  </small>
                </span>
                <Plus size={18} />
              </button>
            ))}
          </div>
        </Section>
      )}

      {MEALS.map((m) => {
        const items = meals[m.id]
        const sum = sumNutrients(items)
        return (
          <Section
            key={m.id}
            title={
              <>
                {m.label}
                {items.length > 0 && <span className="section__meta"> · {formatNumber(Math.round(sum.kcal))} kcal</span>}
              </>
            }
          >
            <div className="list">
              {items.map((e) => (
                <SwipeToDelete key={e.id} onDelete={() => deleteEntry(e.id)}>
                  <Row title={e.name} sub={<NutrientLine n={e} grams={e.grams || undefined} />} onClick={() => setEditing(e)} />
                </SwipeToDelete>
              ))}
              {items.length === 0 && suggestions?.[m.id] && (
                <Row
                  leading={<Copy size={20} />}
                  title={suggestions[m.id]!.kind === 'usual' ? 'Wie üblich' : 'Wie gestern'}
                  sub={`${suggestions[m.id]!.names.slice(0, 3).join(', ')}${suggestions[m.id]!.names.length > 3 ? ' …' : ''} · ${formatNumber(Math.round(suggestions[m.id]!.kcal))} kcal`}
                  variant="accent"
                  onClick={async () => {
                    const ids = await copyMeal(suggestions[m.id]!.fromDate, m.id, date)
                    toast(`${m.label} eingetragen`, { undo: () => deleteEntries(ids) })
                  }}
                />
              )}
              <Row leading={<Plus size={20} />} title="Hinzufügen" variant="accent" onClick={() => add(m.id)} />
            </div>
          </Section>
        )
      })}

      {targets && (
        <p className="hint" style={{ fontSize: 13, textAlign: 'center', margin: '8px 16px 0' }}>
          Grundumsatz {formatNumber(targets.bmr)} + Alltag {formatNumber(targets.everyday)}
          {trainingKcal > 0 ? ` + Training ${formatNumber(trainingKcal)}` : ''}
          {targets.fixed ? ' · festes Ziel' : targets.goalDelta ? ` ${targets.goalDelta > 0 ? '+' : '−'} ${formatNumber(Math.abs(targets.goalDelta))} Ziel` : ''} kcal
        </p>
      )}

      <DescribeSheet
        open={voice}
        text={voiceText}
        onText={setVoiceText}
        meal={mealForTime()}
        mine={myFoods ?? []}
        analyzing={false}
        speech={speech}
        onClose={() => {
          speech.stop()
          setVoice(false)
        }}
        onSave={async (parsed, m) => {
          speech.stop()
          const day = parsed.dayOffset ? shiftDate(date, parsed.dayOffset) : date
          const ids: string[] = []
          for (const it of parsed.items) ids.push(await logFood(it.food, it.grams, m, day))
          setVoice(false)
          setVoiceText('')
          toast(`${parsed.items.length} ${parsed.items.length === 1 ? 'Eintrag' : 'Einträge'} gespeichert${parsed.dayOffset ? ' (gestern)' : ''}`, { undo: () => deleteEntries(ids) })
        }}
        onAi={() => {
          speech.stop()
          setVoice(false)
          navigate(`/nutrition/add?meal=${mealForTime()}&date=${date}&ai=${encodeURIComponent(voiceText)}`)
          setVoiceText('')
        }}
      />
      <PortionSheet
        entry={editing}
        meal={editing?.meal ?? 'snack'}
        onClose={() => setEditing(null)}
        onSave={async (grams, meal) => {
          if (editing) await updateEntry(editing, { grams: editing.grams > 0 ? grams : undefined, meal })
          setEditing(null)
        }}
        onDelete={async () => {
          if (editing) await deleteEntry(editing.id)
          setEditing(null)
        }}
      />
    </main>
  )
}

function MacroBar({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  const frac = target > 0 ? value / target : 0
  return (
    <div className="mbar">
      <div className="mbar__head">
        <span>{label}</span>
        <span>
          <b>{formatNumber(Math.round(value))}</b> / {formatNumber(target)} g
        </span>
      </div>
      <div className="mbar__track">
        <div style={{ width: `${Math.min(100, frac * 100)}%`, background: color }} />
      </div>
    </div>
  )
}

function DaySummary({ eaten, targets, remaining, trainingKcal }: { eaten: Nutrients; targets: Nutrients; remaining: Nutrients; trainingKcal: number }) {
  const size = 132
  const r = size / 2 - 9
  const c = 2 * Math.PI * r
  const frac = Math.min(1, eaten.kcal / Math.max(1, targets.kcal))
  const over = remaining.kcal < 0
  return (
    <div className="card day-summary">
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${Math.round(eaten.kcal)} von ${targets.kcal} kcal`}>
          <circle cx={size / 2} cy={size / 2} r={r} className="ring__track" style={{ strokeWidth: 11 }} />
          {frac > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              className="ring__fill"
              style={{ strokeWidth: 11, stroke: over ? 'var(--warning)' : undefined }}
              strokeDasharray={`${c * frac} ${c}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          )}
          <text x="50%" y="46%" textAnchor="middle" className="ring__text" style={{ fontSize: 26 }}>
            {formatNumber(Math.abs(Math.round(remaining.kcal)))}
          </text>
          <text x="50%" y="64%" textAnchor="middle" className="ring__sub">
            {over ? 'kcal drüber' : 'kcal übrig'}
          </text>
        </svg>
        <div style={{ flex: 1, minWidth: 0 }} className="stack">
          <div className="kcal-row">
            <span>Ziel</span>
            <b>{formatNumber(targets.kcal)}</b>
          </div>
          <div className="kcal-row">
            <span>Gegessen</span>
            <b>{formatNumber(Math.round(eaten.kcal))}</b>
          </div>
          {trainingKcal > 0 && (
            <div className="kcal-row kcal-row--accent">
              <span>
                <Flame size={14} /> Training
              </span>
              <b>+{formatNumber(trainingKcal)}</b>
            </div>
          )}
        </div>
      </div>
      <div className="stack" style={{ marginTop: 14, gap: 10 }}>
        <MacroBar label="Eiweiß" value={eaten.protein} target={targets.protein} color="var(--accent)" />
        <MacroBar label="Kohlenhydrate" value={eaten.carbs} target={targets.carbs} color="var(--macro-carbs)" />
        <MacroBar label="Fett" value={eaten.fat} target={targets.fat} color="var(--macro-fat)" />
      </div>
    </div>
  )
}

// ───────────────────────── Add food ─────────────────────────

/** Food row: tap opens the portion sheet, the pill logs the usual amount in one tap. */
function FoodPickRow({ food, onOpen, onQuick }: { food: Food; onOpen: () => void; onQuick: () => void }) {
  const g = usualGrams(food)
  return (
    <div className="row">
      <button className="row__main" style={{ textAlign: 'left' }} onClick={onOpen}>
        <div className="row__title">{food.name}</div>
        <div className="row__sub">{foodSub(food)}</div>
      </button>
      <button className="quick-pill" aria-label={`${food.name}: ${formatNumber(g)} g eintragen`} onClick={onQuick}>
        <Plus size={15} strokeWidth={2.6} /> {formatNumber(g)} g
      </button>
    </div>
  )
}

export function AddFoodPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [params] = useSearchParams()
  const date = params.get('date') ?? localDate()
  const [meal, setMeal] = useState<MealType>((params.get('meal') as MealType) ?? mealForTime())
  const [query, setQuery] = useState('')
  const [online, setOnline] = useState<{ q: string; foods: Food[]; loading: boolean; error?: string }>({ q: '', foods: [], loading: false })
  const recent = useRecentFoods(40)
  const mine = useMyFoods()
  const [portion, setPortion] = useState<Food | null>(null)
  const [scan, setScan] = useState(false)
  const [form, setForm] = useState<null | { kind: 'custom' | 'quick'; barcode?: string }>(null)
  const [recipe, setRecipe] = useState<{ open: boolean; edit: Food | null }>({ open: false, edit: null })
  const [describe, setDescribe] = useState(false)
  const [describeText, setDescribeText] = useState('')
  const speech = useSpeech(setDescribeText)
  const openVoice = () => {
    setDescribe(true)
    if (speech.supported) speech.start(describeText)
  }
  // deep link from the day view: open straight into dictation
  const voiceParam = params.get('voice') === '1'
  useEffect(() => {
    if (!voiceParam) return
    setDescribe(true)
    if (speech.supported) speech.start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceParam])
  // AI estimate handed over from the day view's voice sheet
  const aiParam = params.get('ai')
  useEffect(() => {
    if (!aiParam) return
    setDescribeText(aiParam)
    void runAnalysis({ text: aiParam })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiParam])
  const [analyzing, setAnalyzing] = useState(false)
  const [review, setReview] = useState<{ items: ReviewItem[]; note?: string; photoUrl?: string } | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const mealLabel = MEALS.find((m) => m.id === meal)!.label

  // local results: own/recent foods first, then built-in
  const local = useMemo(() => (query.trim() ? searchFoods(query, mine ?? []) : []), [query, mine])
  const [cat, setCat] = useState<string | null>(null)
  const recipes = useMemo(() => (mine ?? []).filter((f) => f.source === 'recipe').sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0)), [mine])
  const catFoods = useMemo(() => (cat === 'rezepte' ? recipes : cat ? BUILTIN_FOODS.filter((f) => f.category === cat) : []), [cat, recipes])

  // online search (debounced)
  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) return setOnline({ q: '', foods: [], loading: false })
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      setOnline({ q, foods: [], loading: true })
      try {
        setOnline({ q, foods: await searchProducts(q, ctrl.signal), loading: false })
      } catch (e) {
        if (!ctrl.signal.aborted) setOnline({ q, foods: [], loading: false, error: e instanceof Error ? e.message : 'Fehler' })
      }
    }, 450)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [query])

  const onCode = useCallback(
    async (code: string) => {
      setScan(false)
      const known = await db.foods.where('barcode').equals(code).first()
      if (known) return setPortion(known)
      toast('Produkt wird gesucht …')
      try {
        const f = await lookupBarcode(code)
        if (f) setPortion(f)
        else {
          toast('Produkt nicht gefunden – lege es einmal selbst an')
          setForm({ kind: 'custom', barcode: code })
        }
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Fehler bei der Suche')
      }
    },
    [toast],
  )

  const runAnalysis = async (input: { photo?: File; text?: string }) => {
    setAnalyzing(true)
    try {
      const { analyzeMeal, getApiKey } = await import('../lib/ai')
      if (!getApiKey()) {
        toast('Für die KI-Erkennung bitte erst den Schlüssel im Profil eintragen')
        navigate('/profile/ai')
        return
      }
      const res = await analyzeMeal(input)
      setReview({ items: toReviewItems(res), note: res.note, photoUrl: input.photo ? URL.createObjectURL(input.photo) : undefined })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Analyse fehlgeschlagen')
    } finally {
      setAnalyzing(false)
    }
  }

  /** "+" on a row: log the usual portion right away, stay here for the next item. */
  const quickLog = async (f: Food) => {
    const g = usualGrams(f)
    const id = await logFood(f, g, meal, date)
    toast(`${f.name} · ${formatNumber(g)} g eingetragen`, { undo: () => deleteEntry(id) })
  }

  const done = (text = 'Eingetragen') => {
    toast(text)
    // opened via deep link (e.g. a notification) → there is no page to go back to
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate(`/nutrition${date !== localDate() ? `?date=${date}` : ''}`, { replace: true })
  }


  return (
    <main className="screen">
      <TopBar back="Ernährung" backTo="/nutrition" title={mealLabel} />
      <div style={{ marginBottom: 12 }}>
        <Segmented value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m.id, label: m.label.replace('essen', '').replace('Frühstück', 'Früh') }))} />
      </div>

      <div className="add-actions">
        <button onClick={() => photoInput.current?.click()} disabled={analyzing}>
          <Camera size={24} />
          Foto
        </button>
        <button onClick={() => setScan(true)}>
          <Barcode size={24} />
          Barcode
        </button>
        <button className="add-actions__voice" onClick={openVoice} disabled={analyzing}>
          <Mic size={24} />
          Sprechen
        </button>
        <button onClick={() => setRecipe({ open: true, edit: null })}>
          <ChefHat size={24} />
          Rezept
        </button>
        <button onClick={() => setForm({ kind: 'quick' })}>
          <Zap size={24} />
          Schnell
        </button>
      </div>

      {analyzing && (
        <div className="card analyzing">
          <Loader2 size={22} className="spin" /> Mahlzeit wird analysiert …
        </div>
      )}

      <label className="search" style={{ marginTop: 16 }}>
        <Search size={18} />
        <input type="search" placeholder="Lebensmittel oder Produkt suchen" value={query} onChange={(e) => setQuery(e.target.value)} enterKeyHint="search" />
      </label>

      {!query.trim() && (
        <div className="cat-chips" role="tablist" aria-label="Kategorien">
          <button className={`chip${cat === null ? ' active' : ''}`} onClick={() => setCat(null)}>
            🕘 Zuletzt
          </button>
          <button className={`chip${cat === 'rezepte' ? ' active' : ''}`} onClick={() => setCat('rezepte')}>
            📖 Rezepte
          </button>
          {FOOD_CATEGORIES.map((c) => (
            <button key={c.id} className={`chip${cat === c.id ? ' active' : ''}`} onClick={() => setCat(c.id)}>
              {c.emoji} {c.label}
            </button>
          ))}
        </div>
      )}

      <Section title={query.trim() ? 'Treffer' : cat === 'rezepte' ? 'Meine Rezepte' : cat ? FOOD_CATEGORIES.find((c) => c.id === cat)!.label : 'Zuletzt gegessen'}>
        {(query.trim() ? local : cat ? catFoods : (recent ?? [])).length > 0 ? (
          <div className="list">
            {(query.trim() ? local : cat ? catFoods : (recent ?? [])).map((f) => (
              <FoodPickRow key={f.id} food={f} onOpen={() => setPortion(f)} onQuick={() => quickLog(f)} />
            ))}
          </div>
        ) : (
          <p className="hint" style={{ margin: '0 4px', fontSize: 14 }}>
            {query.trim()
              ? 'Nichts in der Datenbank gefunden – schau bei den Produkten unten oder lege es selbst an.'
              : cat === 'rezepte'
                ? 'Noch keine Rezepte. Füge einen Link, einen Screenshot oder den Text eines Rezepts ein – danach trägst du eine Portion mit einem Tipp ein.'
                : 'Hier erscheinen die Lebensmittel, die du zuletzt eingetragen hast. Oder stöbere oben in den Kategorien.'}
          </p>
        )}
      </Section>

      {query.trim().length >= 3 && (
        <Section title="Produkte (Open Food Facts)">
          {online.loading ? (
            <p className="hint" style={{ margin: '0 4px' }}>
              <Loader2 size={14} className="spin" /> Suche …
            </p>
          ) : online.error ? (
            <p className="hint" style={{ margin: '0 4px' }}>{online.error}</p>
          ) : online.foods.length ? (
            <div className="list">
              {online.foods.map((f) => (
                <Row key={f.id} title={f.name} sub={foodSub(f)} chevron onClick={() => setPortion(f)} />
              ))}
            </div>
          ) : (
            <p className="hint" style={{ margin: '0 4px' }}>Keine Produkte gefunden.</p>
          )}
        </Section>
      )}

      <Section>
        <div className="list">
          {cat === 'rezepte' && !query.trim() && <Row leading={<ChefHat size={20} />} title="Rezept hinzufügen" sub="Link, Screenshot oder Text" variant="accent" onClick={() => setRecipe({ open: true, edit: null })} />}
          <Row leading={<Plus size={20} />} title="Eigenes Lebensmittel anlegen" variant="accent" onClick={() => setForm({ kind: 'custom' })} />
        </div>
      </Section>

      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) runAnalysis({ photo: f })
        }}
      />

      <PortionSheet
        food={portion}
        meal={meal}
        onClose={() => setPortion(null)}
        onOpenRecipe={() => {
          setRecipe({ open: true, edit: portion })
          setPortion(null)
        }}
        onSave={async (grams, m) => {
          if (portion) await logFood(portion, grams, m, date)
          setPortion(null)
          done()
        }}
      />
      <RecipeSheet
        open={recipe.open}
        edit={recipe.edit}
        mine={mine ?? []}
        onClose={() => setRecipe({ open: false, edit: null })}
        onNeedKey={() => navigate('/profile/ai')}
        onSaved={(f, logNow) => {
          setRecipe({ open: false, edit: null })
          if (logNow) setPortion(f)
          else {
            toast('Rezept gespeichert')
            setCat('rezepte')
          }
        }}
      />
      <BarcodeScanner open={scan} onClose={() => setScan(false)} onCode={onCode} />
      <NutrientForm
        open={!!form}
        title={form?.kind === 'quick' ? 'Schnell erfassen' : 'Eigenes Lebensmittel'}
        perHundred={form?.kind === 'custom'}
        onClose={() => setForm(null)}
        onSave={async (name, n, servingG) => {
          if (form?.kind === 'quick') {
            await quickAdd(name, n, meal, date)
            setForm(null)
            return done()
          }
          const f = await saveCustomFood({ name, per100: n, servingG, barcode: form?.barcode })
          setForm(null)
          setPortion(f)
        }}
      />
      <DescribeSheet
        open={describe}
        text={describeText}
        onText={setDescribeText}
        meal={meal}
        mine={mine ?? []}
        analyzing={analyzing}
        speech={speech}
        onClose={() => {
          speech.stop()
          setDescribe(false)
        }}
        onSave={async (parsed, m) => {
          speech.stop()
          const day = parsed.dayOffset ? shiftDate(date, parsed.dayOffset) : date
          for (const it of parsed.items) await logFood(it.food, it.grams, m, day)
          setDescribe(false)
          setDescribeText('')
          done(`${parsed.items.length} ${parsed.items.length === 1 ? 'Eintrag' : 'Einträge'} gespeichert${parsed.dayOffset ? ' (gestern)' : ''}`)
        }}
        onAi={() => {
          speech.stop()
          setDescribe(false)
          runAnalysis({ text: describeText })
        }}
      />
      <ReviewSheet
        items={review?.items ?? null}
        note={review?.note}
        photoUrl={review?.photoUrl}
        meal={meal}
        onChange={(items) => setReview((r) => (r ? { ...r, items } : r))}
        onClose={() => setReview(null)}
        onSave={async (m) => {
          const items = review!.items.filter((i) => i.on).map((i) => ({ name: i.name, grams: i.grams, nutrients: itemNutrients(i) }))
          await logItems(items, m, date)
          setReview(null)
          setDescribeText('')
          done(`${items.length} ${items.length === 1 ? 'Eintrag' : 'Einträge'} gespeichert`)
        }}
      />
    </main>
  )
}

function foodSub(f: Food) {
  const per = f.servingG ? `${f.servingName ?? 'Portion'} ${formatNumber(f.servingG)} g` : '100 g'
  const factor = (f.servingG ?? 100) / 100
  return `${f.brand ? `${f.brand} · ` : ''}${per} · ${formatNumber(Math.round(f.per100.kcal * factor))} kcal · E ${formatNumber(Math.round(f.per100.protein * factor))} g`
}

// ───────────────────────── Describe (local, instant) ─────────────────────────

type Resolution = { kind: 'food'; item: ParsedItem; suggested: boolean } | { kind: 'skip' }

const cap = (t: string) => t.replace(/(^|\s)(\p{L})/gu, (_, s: string, c: string) => s + c.toUpperCase())

/** Best product for a spoken phrase: Open Food Facts first, the built-in list when offline. */
async function findForPhrase(q: string, mine: Food[], signal: AbortSignal): Promise<Food | undefined> {
  const words = q.toLowerCase().split(/\s+/)
  try {
    const res = await searchProducts(q, signal)
    const hit = res.find((f) => words.every((w) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(w.slice(0, Math.max(4, w.length - 2)))))
    if (hit ?? res[0]) return hit ?? res[0]
  } catch (e) {
    if (signal.aborted) throw e
  }
  return searchFoods(q, mine, 1)[0]
}

/**
 * A part of the description nothing local matched. Never dropped: Plates looks it up,
 * and the user can accept, pick something else, type a calorie guess or leave it out.
 */
function OpenRow({ part, mine, paused, res, onRes, nudge }: {
  part: OpenPart
  mine: Food[]
  paused: boolean
  res?: Resolution
  onRes: (r: Resolution | undefined) => void
  nudge: boolean
}) {
  const [state, setState] = useState<'idle' | 'searching' | 'none'>('idle')
  const [edit, setEdit] = useState(false)
  const [q, setQ] = useState(part.words.join(' '))
  const [results, setResults] = useState<Food[]>([])
  const [kcal, setKcal] = useState('')
  const said = cap(part.text)
  const query = part.words.join(' ')

  // look the phrase up once the user stopped talking
  useEffect(() => {
    if (paused || res) return
    if (part.fallback) {
      onRes({ kind: 'food', item: resolveOpen(part, part.fallback), suggested: true })
      return
    }
    const ctl = new AbortController()
    const t = window.setTimeout(async () => {
      setState('searching')
      try {
        const f = await findForPhrase(query, mine, ctl.signal)
        if (ctl.signal.aborted) return
        if (f) onRes({ kind: 'food', item: resolveOpen(part, f), suggested: true })
        else setState('none')
      } catch {
        if (!ctl.signal.aborted) setState('none')
      }
    }, 500)
    return () => {
      ctl.abort()
      window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, paused, !!res])

  // own search when "Ändern" is open
  useEffect(() => {
    if (!edit) return
    const local = searchFoods(q, mine, 4)
    setResults(local)
    if (q.trim().length < 3) return
    const ctl = new AbortController()
    const t = window.setTimeout(() => {
      searchProducts(q, ctl.signal)
        .then((r) => !ctl.signal.aborted && setResults([...local, ...r.slice(0, 5)]))
        .catch(() => {})
    }, 450)
    return () => {
      ctl.abort()
      window.clearTimeout(t)
    }
  }, [edit, q, mine])

  const pick = (f: Food) => {
    onRes({ kind: 'food', item: resolveOpen(part, f), suggested: false })
    setEdit(false)
  }
  const useKcal = () => {
    const k = Number(kcal.replace(',', '.'))
    if (!(k > 0)) return
    const grams = openGrams(part) ?? 100
    const f: Food = {
      id: `custom:${crypto.randomUUID()}`,
      name: said,
      per100: { kcal: Math.round((k / grams) * 1000) / 10, protein: 0, carbs: 0, fat: 0 },
      servingG: grams,
      source: 'custom',
      useCount: 0,
    }
    onRes({ kind: 'food', item: { text: part.text, food: f, grams, nutrients: { kcal: k, protein: 0, carbs: 0, fat: 0 }, amount: 'geschätzt' }, suggested: false })
    setKcal('')
  }

  if (res?.kind === 'skip')
    return (
      <div className="row open-row open-row--skip">
        <div className="row__main">
          <div className="row__title">„{said}“</div>
          <div className="row__sub">wird nicht gespeichert</div>
        </div>
        <button className="open-row__btn" onClick={() => onRes(undefined)}><Undo2 size={15} /> Doch</button>
      </div>
    )

  const item = res?.kind === 'food' ? res.item : undefined
  return (
    <div className={`open-row${!item ? ' open-row--todo' : ''}${nudge && !item ? ' open-row--nudge' : ''}`}>
      <div className="row">
        <div className="row__main">
          {item ? (
            <>
              <div className="row__title">{item.food.name}{item.food.brand ? ` · ${item.food.brand}` : ''}</div>
              <div className="row__sub">
                {res?.kind === 'food' && res.suggested ? <span className="open-row__tag">Vorschlag für „{said}“</span> : <>für „{said}“</>} · {item.amount === 'geschätzt' ? 'geschätzt' : `${formatNumber(item.grams)} g`}
              </div>
            </>
          ) : (
            <>
              <div className="row__title">„{said}“</div>
              <div className="row__sub">{state === 'none' ? 'Nicht gefunden – such selbst oder schätz die Kalorien' : <><Loader2 size={12} className="spin" /> Suche passendes Produkt …</>}</div>
            </>
          )}
        </div>
        {item && <span className="row__value">{formatNumber(Math.round(item.nutrients.kcal))} kcal</span>}
      </div>
      <div className="open-row__actions">
        <button className="open-row__btn" onClick={() => setEdit((e) => !e)}><Search size={14} /> {item ? 'Ändern' : 'Suchen'}</button>
        {!item && (
          <span className="open-row__kcal">
            <input inputMode="numeric" placeholder="kcal" aria-label={`Kalorien für ${said}`} value={kcal} onChange={(e) => setKcal(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && useKcal()} />
            <button className="open-row__btn" disabled={!(Number(kcal.replace(',', '.')) > 0)} onClick={useKcal}>OK</button>
          </span>
        )}
        <button className="open-row__btn open-row__btn--quiet" onClick={() => onRes({ kind: 'skip' })} aria-label={`${said} weglassen`}><X size={14} /> Weglassen</button>
      </div>
      {edit && (
        <div className="open-row__search">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lebensmittel suchen" />
          {results.map((f) => (
            <button key={f.id} className="open-row__result" onClick={() => pick(f)}>
              <span>{f.name}{f.brand ? <small> · {f.brand}</small> : null}</span>
              <small>{formatNumber(f.per100.kcal)} kcal/100 g</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function DescribeSheet({
  open, text, onText, meal: initialMeal, mine, analyzing, speech, onClose, onSave, onAi,
}: {
  speech: ReturnType<typeof useSpeech>
  open: boolean
  text: string
  onText: (t: string) => void
  meal: MealType
  mine: Food[]
  analyzing: boolean
  onClose: () => void
  onSave: (parsed: ParsedMeal, meal: MealType) => void
  onAi: () => void
}) {
  const [meal, setMeal] = useState(initialMeal)
  const [mealTouched, setMealTouched] = useState(false)
  const parsed = useMemo(() => parseMealText(text, mine), [text, mine])
  useEffect(() => {
    if (!open) setMealTouched(false)
  }, [open])
  useEffect(() => {
    if (!mealTouched) setMeal(parsed.meal ?? initialMeal)
  }, [parsed.meal, initialMeal, mealTouched])
  const [res, setRes] = useState<Record<string, Resolution>>({})
  const [nudge, setNudge] = useState(false)
  useEffect(() => {
    if (!open) {
      setRes({})
      setNudge(false)
    }
  }, [open])
  const openKey = (o: OpenPart, i: number) => `${i}:${o.text}`
  const extra = parsed.open.flatMap((o, i) => {
    const r = res[openKey(o, i)]
    return r?.kind === 'food' ? [r.item] : []
  })
  const pending = parsed.open.filter((o, i) => !res[openKey(o, i)]).length
  const all = [...parsed.items, ...extra]
  const total = sumNutrients(all.map((i) => i.nutrients))
  const hasKey = !!localStorage.getItem('setlist-ai-key')
  const area = useRef<HTMLTextAreaElement>(null)
  const save = () => {
    if (pending) {
      setNudge(true)
      return
    }
    onSave({ ...parsed, items: all }, meal)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Sag, was du gegessen hast">
      <div className="stack">
        <button
          className={`voice-btn${speech.listening ? ' voice-btn--on' : ''}`}
          onClick={() => (speech.supported ? (speech.listening ? speech.stop() : speech.start(text)) : area.current?.focus())}
          aria-label={speech.listening ? 'Zuhören beenden' : 'Sprechen'}
        >
          <span className="voice-btn__mic"><Mic size={28} /></span>
          <span className="voice-btn__label">
            <b>{speech.listening ? 'Ich höre zu …' : !speech.supported ? 'Tippe 🎤 auf der Tastatur' : text.trim() ? 'Weiter sprechen' : 'Tippen & sprechen'}</b>
            <small>
              {speech.listening
                ? 'Sprich einfach – stoppt bei einer Pause von selbst'
                : !speech.supported
                  ? 'Das Mikrofon unten rechts auf der iPhone-Tastatur – dann einfach lossprechen'
                  : '„Zwei Eier, 150 Gramm Hähnchen und eine Banane“'}
            </small>
          </span>
        </button>
        {speech.error && <p className="error-text" style={{ margin: '-4px 4px 0' }}>{speech.error}</p>}
        <div className="list">
          <div className="field field--stacked">
            <textarea
              ref={area}
              autoFocus={!speech.supported}
              rows={2}
              placeholder={speech.supported ? 'Oder hier tippen …' : 'z. B. 2 Eier, 150 g Hähnchen und eine Banane'}
              value={text}
              onChange={(e) => onText(e.target.value)}
              onFocus={() => speech.listening && speech.stop()}
            />
          </div>
        </div>

        {(parsed.items.length > 0 || parsed.open.length > 0) && (
          <>
            <div className="list">
              {parsed.items.map((it, i) => (
                <div key={i} className="row">
                  <div className="row__main">
                    <div className="row__title">{it.food.name}</div>
                    <div className="row__sub">
                      {it.amount}
                      {!/^\d+ (g|ml)$/.test(it.amount) ? ` · ${formatNumber(it.grams)} g` : ''} · E {formatNumber(Math.round(it.nutrients.protein))} g
                    </div>
                  </div>
                  <span className="row__value">{formatNumber(it.nutrients.kcal)} kcal</span>
                </div>
              ))}
              {parsed.open.map((o, i) => (
                <OpenRow
                  key={openKey(o, i)}
                  part={o}
                  mine={mine}
                  paused={speech.listening}
                  res={res[openKey(o, i)]}
                  nudge={nudge}
                  onRes={(r) => setRes((m) => {
                    const n = { ...m }
                    if (r) n[openKey(o, i)] = r
                    else delete n[openKey(o, i)]
                    return n
                  })}
                />
              ))}
            </div>
            <div className="macro-tiles">
              <div><b>{formatNumber(Math.round(total.kcal))}</b><span>kcal</span></div>
              <div><b>{formatNumber(Math.round(total.protein))} g</b><span>Eiweiß</span></div>
              <div><b>{formatNumber(Math.round(total.carbs))} g</b><span>Kohlenh.</span></div>
              <div><b>{formatNumber(Math.round(total.fat))} g</b><span>Fett</span></div>
            </div>
          </>
        )}
        {pending > 0 && nudge && (
          <p className="error-text" style={{ margin: '0 4px' }}>
            {pending === 1 ? 'Ein Teil ist' : `${pending} Teile sind`} noch offen – wähle ein Produkt, trag Kalorien ein oder lass {pending === 1 ? 'ihn' : 'sie'} weg.
          </p>
        )}
        {!text.trim() && (
          <p className="hint" style={{ fontSize: 13, margin: '0 4px', lineHeight: 1.5 }}>
            {speech.supported ? 'Sag oder schreib' : 'Schreib'} einfach, was du gegessen hast – mit Mengen wie „150 Gramm“, „2 Scheiben“, „1 Glas“ oder ohne (dann nimmt Plates eine übliche Portion).
            Wörter wie „mittags“ oder „gestern“ werden erkannt.
          </p>
        )}

        {(parsed.items.length > 0 || parsed.open.length > 0) && (
          <>
            <Segmented value={meal} onChange={(m) => { setMeal(m); setMealTouched(true) }} options={MEALS.map((m) => ({ value: m.id, label: m.label.replace('essen', '').replace('Frühstück', 'Früh') }))} />
            <button className={`btn btn--primary btn--block${pending ? ' btn--waiting' : ''}`} onClick={save}>
              <Plus size={20} /> {all.length} {all.length === 1 ? 'Eintrag' : 'Einträge'} speichern{parsed.dayOffset ? ' (gestern)' : ''}
              {pending > 0 && <small className="btn__note"> · {pending} offen</small>}
            </button>
          </>
        )}
        {hasKey && text.trim() && (
          <button className="btn btn--block" disabled={analyzing} onClick={onAi}>
            <Sparkles size={18} /> {pending ? 'Alles mit KI schätzen' : 'Lieber mit KI schätzen'}
          </button>
        )}
      </div>
    </Sheet>
  )
}

// ───────────────────────── Setup (BMR & targets) ─────────────────────────

const DEFAULT_PROFILE: TrainingProfile = { goal: 'fitness', experience: 'beginner', daysPerWeek: 3, sessionMinutes: 60, equipment: 'gym', focus: [] }

export function NutritionSetupPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const settings = useSettings()
  const weights = useWeightEntries()
  const latestWeight = weights?.[0]?.weightKg ?? settings.profile?.bodyWeightKg
  const [p, setP] = useState<TrainingProfile | null>(null)
  const [weight, setWeightStr] = useState('')
  const [proteinPerKg, setProteinPerKg] = useState<number | undefined>(undefined)
  const [kcalOverride, setKcalOverride] = useState('')
  const [tips, setTips] = useState(true)

  useEffect(() => {
    if (p || weights === undefined) return
    setP({ ...DEFAULT_PROFILE, activity: 'light', ...settings.profile })
    setWeightStr(latestWeight ? formatNumber(latestWeight) : '')
    setProteinPerKg(settings.nutrition?.proteinPerKg)
    setKcalOverride(settings.nutrition?.kcalOverride ? String(settings.nutrition.kcalOverride) : '')
    setTips(settings.nutrition?.tips !== false)
  }, [settings, weights, latestWeight, p])

  if (!p) return null
  const w = Number(weight.replace(',', '.')) || 0
  const set = (patch: Partial<TrainingProfile>) => setP({ ...p, ...patch })
  const complete = !missingForTargets({ ...p, bodyWeightKg: w || undefined }).length
  const preview = complete
    ? dayTargets({ ...settings, profile: { ...p, bodyWeightKg: w }, nutrition: { tips, proteinPerKg, kcalOverride: Number(kcalOverride) || undefined } }, w, 0)
    : null
  const proteinFactor = proteinPerKg ?? GOAL_PROTEIN[p.goal]

  const save = async () => {
    await updateSettings({ profile: { ...p, bodyWeightKg: w || p.bodyWeightKg }, nutrition: { tips, proteinPerKg, kcalOverride: Number(kcalOverride) || undefined } })
    if (w && w !== latestWeight) await setWeight(localDate(), w)
    toast('Gespeichert')
    navigate(-1)
  }

  const year = new Date().getFullYear()
  return (
    <main className="screen screen--form">
      <TopBar back="Ernährung" backTo="/nutrition" title="Bedarf & Ziele" right={<button className="topbar__btn" onClick={save}>Sichern</button>} />

      <Section title="Über dich" footer="Bleibt nur auf deinem iPhone. Wird für den Grundumsatz (Mifflin-St Jeor) gebraucht.">
        <div className="list">
          <div className="field" style={{ padding: '8px 14px' }}>
            <div style={{ flex: 1 }}>
              <Segmented<Sex> value={p.sex ?? ('' as Sex)} onChange={(sex) => set({ sex })} options={[{ value: 'male', label: 'Männlich' }, { value: 'female', label: 'Weiblich' }]} />
            </div>
          </div>
          <label className="field">
            <span className="field__label">Geburtsjahr</span>
            <input inputMode="numeric" placeholder="z. B. 1998" value={p.birthYear ?? ''} onChange={(e) => { const v = Number(e.target.value.replace(/\D/g, '').slice(0, 4)); set({ birthYear: v >= 1920 && v <= year - 10 ? v : (v || undefined) }) }} />
          </label>
          <label className="field">
            <span className="field__label">Größe</span>
            <input inputMode="numeric" placeholder="180" value={p.heightCm ?? ''} onChange={(e) => set({ heightCm: Number(e.target.value.replace(/\D/g, '').slice(0, 3)) || undefined })} />
            <span className="field__suffix">cm</span>
          </label>
          <label className="field">
            <span className="field__label">Gewicht</span>
            <input inputMode="decimal" placeholder="80" value={weight} onChange={(e) => setWeightStr(e.target.value.replace(/[^\d,.]/g, ''))} />
            <span className="field__suffix">kg</span>
          </label>
        </div>
      </Section>

      <Section title="Alltag (ohne Training)" footer="Dein Training rechnet Plates an Trainingstagen automatisch dazu.">
        <div className="stack">
          {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((a) => (
            <button key={a} className={`choice${(p.activity ?? 'light') === a ? ' active' : ''}`} onClick={() => set({ activity: a })}>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontWeight: 600 }}>{ACTIVITY_LABELS[a].title}</div>
                <div className="hint" style={{ fontSize: 14 }}>{ACTIVITY_LABELS[a].text}</div>
              </div>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Ziel">
        <div className="stack">
          {(Object.keys(GOAL_KCAL) as Goal[]).map((goal) => (
            <button key={goal} className={`choice${p.goal === goal ? ' active' : ''}`} onClick={() => set({ goal })}>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontWeight: 600 }}>{GOAL_LABELS[goal].title}</div>
                <div className="hint" style={{ fontSize: 14 }}>{GOAL_KCAL[goal].text}</div>
              </div>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Feinjustierung">
        <div className="list">
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>Eiweiß pro kg</span>
            <span className="stepper">
              <button aria-label="Weniger" onClick={() => setProteinPerKg(Math.max(1.2, Math.round((proteinFactor - 0.1) * 10) / 10))}>−</button>
              <span className="stepper__value">{formatNumber(proteinFactor)} g</span>
              <button aria-label="Mehr" onClick={() => setProteinPerKg(Math.min(3, Math.round((proteinFactor + 0.1) * 10) / 10))}>+</button>
            </span>
          </div>
          <label className="field">
            <span className="field__label">Festes Kalorienziel</span>
            <input inputMode="numeric" placeholder="automatisch" value={kcalOverride} onChange={(e) => setKcalOverride(e.target.value.replace(/\D/g, '').slice(0, 4))} />
            <span className="field__suffix">kcal</span>
          </label>
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>Essens-Tipps anzeigen</span>
            <Toggle on={tips} onChange={setTips} label="Essens-Tipps anzeigen" />
          </div>
        </div>
      </Section>

      {preview ? (
        <Section title="Dein Bedarf">
          <div className="card">
            <div className="kcal-row"><span>Grundumsatz</span><b>{formatNumber(bmr(p, w))} kcal</b></div>
            <div className="kcal-row"><span>+ Alltag</span><b>{formatNumber(preview.everyday)} kcal</b></div>
            {!preview.fixed && <div className="kcal-row"><span>{preview.goalDelta >= 0 ? '+' : '−'} Ziel</span><b>{formatNumber(Math.abs(preview.goalDelta))} kcal</b></div>}
            <div className="kcal-row kcal-row--total"><span>Tagesziel (ohne Training)</span><b>{formatNumber(preview.kcal)} kcal</b></div>
            <div className="hint" style={{ fontSize: 14, marginTop: 8 }}>
              Eiweiß {preview.protein} g · Kohlenhydrate {preview.carbs} g · Fett {preview.fat} g
            </div>
            {preview.belowBmr && (
              <div style={{ color: 'var(--warning)', fontSize: 14, marginTop: 8 }}>Das Ziel liegt unter deinem Grundumsatz – das ist auf Dauer zu wenig.</div>
            )}
          </div>
        </Section>
      ) : (
        <p className="hint" style={{ textAlign: 'center' }}>Fülle Geschlecht, Geburtsjahr, Größe und Gewicht aus.</p>
      )}

      <button className="btn btn--primary btn--block" onClick={save} style={{ marginTop: 8 }}>Speichern</button>
    </main>
  )
}
