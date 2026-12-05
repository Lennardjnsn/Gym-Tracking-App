import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Minus, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { mutateRoutine, newRoutineExercise } from '../db/routines'
import { addExercises, getActiveWorkout } from '../db/workouts'
import { Section, Sheet, TopBar } from '../components/ui'
import { useToast } from '../components/toast'
import { db } from '../db/db'
import { createExercise, findDuplicateName, updateExercise } from '../db/exercises'
import { useSettings } from '../db/settings'
import type { Equipment, ExerciseType, MuscleGroup } from '../db/types'
import { formatNumber, formatRest } from '../lib/format'
import {
  EQUIPMENT_LABELS,
  EQUIPMENT_ORDER,
  MUSCLE_LABELS,
  MUSCLE_ORDER,
  TYPE_HINTS,
  TYPE_LABELS,
  TYPE_ORDER,
} from '../lib/labels'

const INCREMENTS = [0.5, 1, 1.25, 2, 2.5, 5, 10]
const REST_STEP = 15

interface FormState {
  name: string
  type: ExerciseType
  primaryMuscle: MuscleGroup
  secondaryMuscles: MuscleGroup[]
  equipment: Equipment
  weightIncrementKg?: number
  restSec?: number
  notes: string
}

const EMPTY: FormState = {
  name: '',
  type: 'weight_reps',
  primaryMuscle: 'chest',
  secondaryMuscles: [],
  equipment: 'barbell',
  notes: '',
}

const usesWeight = (t: ExerciseType) =>
  t === 'weight_reps' || t === 'bodyweight_reps' || t === 'assisted_bodyweight' || t === 'weight_duration'

export function ExerciseFormPage() {
  const { id } = useParams()
  const isEdit = !!id
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const addTo = params.get('addTo')
  const toast = useToast()
  const settings = useSettings()
  // `null` = not found, `undefined` = still loading
  const existing = useLiveQuery(async () => (id ? ((await db.exercises.get(id)) ?? null) : null), [id])

  const [form, setForm] = useState<FormState>(EMPTY)
  const [loaded, setLoaded] = useState(!isEdit)
  const [duplicate, setDuplicate] = useState<string | null>(null)
  const [sheet, setSheet] = useState<null | 'type' | 'muscle' | 'equipment'>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (existing && !loaded) {
      setForm({
        name: existing.name,
        type: existing.type,
        primaryMuscle: existing.primaryMuscle,
        secondaryMuscles: existing.secondaryMuscles,
        equipment: existing.equipment,
        weightIncrementKg: existing.weightIncrementKg,
        restSec: existing.restSec,
        notes: existing.notes ?? '',
      })
      setLoaded(true)
    }
  }, [existing, loaded])

  // Live duplicate-name check
  useEffect(() => {
    const name = form.name.trim()
    if (!name) return setDuplicate(null)
    let cancelled = false
    findDuplicateName(name, id).then((d) => !cancelled && setDuplicate(d ? d.name : null))
    return () => {
      cancelled = true
    }
  }, [form.name, id])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }))

  const canSave = form.name.trim().length > 0 && !duplicate && !saving

  const save = async () => {
    if (!canSave) return
    setSaving(true)
    const payload = {
      name: form.name,
      type: form.type,
      primaryMuscle: form.primaryMuscle,
      secondaryMuscles: form.secondaryMuscles.filter((m) => m !== form.primaryMuscle),
      equipment: form.equipment,
      weightIncrementKg: usesWeight(form.type) ? form.weightIncrementKg : undefined,
      restSec: form.restSec,
      notes: form.notes.trim() || undefined,
    }
    if (isEdit && id) {
      await updateExercise(id, payload)
      toast('Gespeichert')
      navigate(-1)
    } else {
      const newId = await createExercise(payload)
      // Created from a picker: add it right away and go back to where we came from.
      if (addTo === 'workout' || addTo?.startsWith('workout:')) {
        const targetId = addTo === 'workout' ? (await getActiveWorkout())?.id : addTo.slice(8)
        if (targetId) await addExercises(targetId, [newId])
        toast('Übung angelegt und hinzugefügt')
        navigate(-1)
      } else if (addTo?.startsWith('routine:')) {
        await mutateRoutine(addTo.slice(8), (r) =>
          r.exercises.push(newRoutineExercise(newId, { repMin: settings.defaultRepMin, repMax: settings.defaultRepMax })),
        )
        toast('Übung angelegt und hinzugefügt')
        navigate(-1)
      } else {
        toast('Übung angelegt')
        navigate(`/exercises/${newId}`, { replace: true })
      }
    }
  }

  if (isEdit && existing === null) {
    return (
      <main className="screen screen--form screen--no-tabbar">
        <TopBar back="Zurück" backTo="/exercises" />
        <p className="hint" style={{ textAlign: 'center', marginTop: 48 }}>
          Übung nicht gefunden.
        </p>
      </main>
    )
  }
  if (!loaded) return null

  const increment = form.weightIncrementKg ?? settings.defaultWeightIncrementKg
  const rest = form.restSec ?? settings.defaultRestSec

  return (
    <main className="screen screen--form screen--no-tabbar">
      <TopBar
        left={
          <button className="topbar__btn" onClick={() => navigate(-1)}>
            Abbrechen
          </button>
        }
        title={isEdit ? 'Übung bearbeiten' : 'Neue Übung'}
        right={
          <button className="topbar__btn topbar__btn--strong" disabled={!canSave} onClick={save}>
            Sichern
          </button>
        }
      />

      <Section
        footer={
          duplicate ? (
            <span style={{ color: 'var(--danger)' }}>„{duplicate}“ gibt es schon.</span>
          ) : isEdit ? (
            'Umbenennen ist jederzeit möglich – dein Verlauf bleibt erhalten.'
          ) : undefined
        }
      >
        <div className="list">
          <label className="field field--stacked">
            <span className="hint">Name</span>
            <input
              value={form.name}
              placeholder="z. B. Bankdrücken (Langhantel)"
              autoFocus={!isEdit}
              onChange={(e) => set('name', e.target.value)}
              enterKeyHint="done"
              autoCapitalize="sentences"
            />
          </label>
        </div>
      </Section>

      <Section title="Einordnung">
        <div className="list">
          <button className="row row--tappable" onClick={() => setSheet('muscle')}>
            <div className="row__main">Hauptmuskel</div>
            <span className="row__value">{MUSCLE_LABELS[form.primaryMuscle]}</span>
          </button>
          <button className="row row--tappable" onClick={() => setSheet('equipment')}>
            <div className="row__main">Equipment</div>
            <span className="row__value">{EQUIPMENT_LABELS[form.equipment]}</span>
          </button>
          <button className="row row--tappable" onClick={() => setSheet('type')}>
            <div className="row__main">Erfassung</div>
            <span className="row__value">{TYPE_LABELS[form.type]}</span>
          </button>
        </div>
      </Section>

      <Section title="Weitere Muskeln" footer="Zählen in der Statistik als halbe Sätze.">
        <div className="list">
          <div className="pill-grid">
            {MUSCLE_ORDER.filter((m) => m !== form.primaryMuscle && m !== 'cardio' && m !== 'other').map((m) => {
              const active = form.secondaryMuscles.includes(m)
              return (
                <button
                  key={m}
                  type="button"
                  className={`pill${active ? ' active' : ''}`}
                  onClick={() =>
                    set(
                      'secondaryMuscles',
                      active ? form.secondaryMuscles.filter((x) => x !== m) : [...form.secondaryMuscles, m],
                    )
                  }
                >
                  {MUSCLE_LABELS[m]}
                </button>
              )
            })}
          </div>
        </div>
      </Section>

      <Section title="Training" footer="Leer lassen = Standard aus deinen Einstellungen.">
        <div className="list">
          {usesWeight(form.type) && (
            <div className="field">
              <span className="field__label" style={{ flex: 1 }}>
                Gewichtsschritte
                {form.weightIncrementKg === undefined && <span className="hint"> · Standard</span>}
              </span>
              <Stepper
                value={`${formatNumber(increment)} kg`}
                onMinus={() => {
                  const i = INCREMENTS.indexOf(increment)
                  set('weightIncrementKg', INCREMENTS[Math.max(0, (i === -1 ? 4 : i) - 1)])
                }}
                onPlus={() => {
                  const i = INCREMENTS.indexOf(increment)
                  set('weightIncrementKg', INCREMENTS[Math.min(INCREMENTS.length - 1, (i === -1 ? 4 : i) + 1)])
                }}
              />
            </div>
          )}
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>
              Pause
              {form.restSec === undefined && <span className="hint"> · Standard</span>}
            </span>
            <Stepper
              value={formatRest(rest)}
              onMinus={() => set('restSec', Math.max(0, rest - REST_STEP))}
              onPlus={() => set('restSec', Math.min(600, rest + REST_STEP))}
            />
          </div>
          {(form.weightIncrementKg !== undefined || form.restSec !== undefined) && (
            <button
              className="row row--tappable row--accent"
              onClick={() => setForm((f) => ({ ...f, weightIncrementKg: undefined, restSec: undefined }))}
            >
              Auf Standard zurücksetzen
            </button>
          )}
        </div>
      </Section>

      <Section title="Notizen">
        <div className="list">
          <label className="field field--stacked">
            <textarea
              value={form.notes}
              placeholder="z. B. Sitzhöhe 4, Griff schulterbreit"
              onChange={(e) => set('notes', e.target.value)}
            />
          </label>
        </div>
      </Section>

      <OptionSheet
        open={sheet === 'muscle'}
        title="Hauptmuskel"
        options={MUSCLE_ORDER.map((m) => ({ value: m, label: MUSCLE_LABELS[m] }))}
        value={form.primaryMuscle}
        onSelect={(v) => {
          set('primaryMuscle', v)
          setSheet(null)
        }}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        open={sheet === 'equipment'}
        title="Equipment"
        options={EQUIPMENT_ORDER.map((e) => ({ value: e, label: EQUIPMENT_LABELS[e] }))}
        value={form.equipment}
        onSelect={(v) => {
          set('equipment', v)
          setSheet(null)
        }}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        open={sheet === 'type'}
        title="Erfassung"
        options={TYPE_ORDER.map((t) => ({ value: t, label: TYPE_LABELS[t], hint: TYPE_HINTS[t] }))}
        value={form.type}
        onSelect={(v) => {
          set('type', v)
          setSheet(null)
        }}
        onClose={() => setSheet(null)}
      />
    </main>
  )
}

function Stepper({ value, onMinus, onPlus }: { value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <span className="stepper">
      <button type="button" aria-label="Weniger" onClick={onMinus}>
        <Minus size={16} />
      </button>
      <span className="stepper__value">{value}</span>
      <button type="button" aria-label="Mehr" onClick={onPlus}>
        <Plus size={16} />
      </button>
    </span>
  )
}

function OptionSheet<T extends string>({
  open,
  title,
  options,
  value,
  onSelect,
  onClose,
}: {
  open: boolean
  title: string
  options: { value: T; label: string; hint?: string }[]
  value: T
  onSelect: (v: T) => void
  onClose: () => void
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="list">
        {options.map((o) => (
          <button key={o.value} className="row row--tappable" onClick={() => onSelect(o.value)}>
            <div className="row__main">
              <div className="row__title">{o.label}</div>
              {o.hint && <div className="row__sub">{o.hint}</div>}
            </div>
            {o.value === value && <Check size={20} style={{ color: 'var(--accent)' }} />}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
