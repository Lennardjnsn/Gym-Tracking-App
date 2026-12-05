import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, ArrowDown, ArrowUp, Copy, Ellipsis, Link2, Minus, Play, Plus, Replace, Trash2, Unlink } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ExercisePicker } from '../components/ExercisePicker'
import { ConfirmSheet, EmptyState, Row, Section, Sheet, TopBar } from '../components/ui'
import { useToast } from '../components/toast'
import { db } from '../db/db'
import { deleteRoutine, duplicateRoutine, mutateRoutine, newRoutineExercise } from '../db/routines'
import { useSettings } from '../db/settings'
import type { Exercise, MuscleGroup, Routine, RoutineExercise } from '../db/types'
import { useStartWorkout } from '../components/StartWorkout'
import { formatRest } from '../lib/format'
import { MUSCLE_LABELS } from '../lib/labels'
import { PREFERRED_NAMES } from '../lib/planGenerator'

export function RoutineEditorPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const settings = useSettings()
  const starter = useStartWorkout()
  const routine = useLiveQuery(async () => (await db.routines.get(id)) ?? null, [id])
  const exList = useLiveQuery(() => db.exercises.toArray(), [])
  const exercises = useMemo(() => new Map((exList ?? []).map((e) => [e.id, e])), [exList])

  const [name, setName] = useState<string | null>(null)
  const [picker, setPicker] = useState<null | { mode: 'add' } | { mode: 'replace'; reId: string }>(null)
  const [menu, setMenu] = useState<RoutineExercise | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (routine && name === null) setName(routine.name)
  }, [routine, name])

  if (routine === undefined || !exList) return null
  if (routine === null)
    return (
      <main className="screen screen--form screen--no-tabbar">
        <TopBar back="Training" backTo="/training" />
        <EmptyState icon={<Trash2 />} title="Plan nicht gefunden" text="Er wurde gelöscht." />
      </main>
    )

  const mutate = (fn: (r: Routine) => void) => mutateRoutine(routine.id, fn)
  const patchEx = (reId: string, patch: Partial<RoutineExercise>) =>
    mutate((r) => {
      const re = r.exercises.find((e) => e.id === reId)
      if (re) Object.assign(re, patch)
    })

  const saveName = () => {
    const n = (name ?? '').trim()
    if (n && n !== routine.name) mutate((r) => void (r.name = n))
    else setName(routine.name)
  }

  const totalSets = routine.exercises.reduce((n, e) => n + e.sets, 0)

  return (
    <main className="screen screen--form screen--no-tabbar">
      <TopBar
        back="Training"
        right={
          <button
            className="btn btn--primary btn--sm"
            disabled={routine.exercises.length === 0}
            onClick={() => starter.start(routine.id)}
          >
            <Play size={16} fill="currentColor" /> Starten
          </button>
        }
      />

      <input
        className="title-input"
        value={name ?? ''}
        onChange={(e) => setName(e.target.value)}
        onBlur={saveName}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        placeholder="Name des Plans"
        aria-label="Name des Plans"
        enterKeyHint="done"
      />
      <p className="hint" style={{ margin: '0 4px 16px', fontSize: 14 }}>
        {routine.exercises.length} Übungen · {totalSets} Arbeitssätze
      </p>

      {routine.exercises.length === 0 && (
        <EmptyState icon={<Plus />} title="Noch leer" text="Füge die Übungen hinzu, die du in diesem Plan machst." />
      )}

      <div className="stack" style={{ gap: 12 }}>
        {routine.exercises.map((re, i) => {
          const ex = exercises.get(re.exerciseId)
          if (!ex) return null
          const prevSs = routine.exercises[i - 1]?.supersetId
          const nextSs = routine.exercises[i + 1]?.supersetId
          const ssPos = !re.supersetId ? null : prevSs !== re.supersetId ? 'first' : nextSs !== re.supersetId ? 'last' : 'middle'
          const usesReps = ex.type !== 'duration' && ex.type !== 'distance_duration' && ex.type !== 'activity' && ex.type !== 'weight_duration'
          const rest = re.restSec ?? ex.restSec ?? settings.defaultRestSec
          const repMin = re.repMin ?? settings.defaultRepMin
          const repMax = re.repMax ?? settings.defaultRepMax
          return (
            <section key={re.id} className={`ex-card${ssPos ? ` ex-card--ss ex-card--ss-${ssPos}` : ''}`}>
              <div className="ex-card__head">
                <div className="ex-card__title" style={{ color: 'var(--text)' }}>
                  {ex.name}
                </div>
                <button className="icon-btn" aria-label="Optionen" onClick={() => setMenu(re)}>
                  <Ellipsis size={22} />
                </button>
              </div>
              <div className="ex-card__meta">
                {ssPos && <span className="badge badge--accent">Supersatz</span>}
                <span>{MUSCLE_LABELS[ex.primaryMuscle]}</span>
              </div>
              {usesReps && (
                <div className="plan-stepper plan-stepper--wide" style={{ margin: '0 4px 8px' }}>
                  <span className="plan-stepper__label">Wiederholungen</span>
                  <div className="rep-range">
                    <span className="stepper">
                      <button aria-label="Minimum weniger" onClick={() => patchEx(re.id, { repMin: Math.max(1, repMin - 1), repMax })}>
                        <Minus size={16} />
                      </button>
                      <span className="stepper__value" style={{ minWidth: 32 }}>{repMin}</span>
                      <button aria-label="Minimum mehr" onClick={() => patchEx(re.id, { repMin: repMin + 1, repMax: Math.max(repMin + 1, repMax) })}>
                        <Plus size={16} />
                      </button>
                    </span>
                    <span className="rep-range__dash">bis</span>
                    <span className="stepper">
                      <button aria-label="Maximum weniger" onClick={() => patchEx(re.id, { repMax: Math.max(1, repMax - 1), repMin: Math.min(Math.max(1, repMax - 1), repMin) })}>
                        <Minus size={16} />
                      </button>
                      <span className="stepper__value" style={{ minWidth: 32 }}>{repMax}</span>
                      <button aria-label="Maximum mehr" onClick={() => patchEx(re.id, { repMax: Math.min(50, repMax + 1), repMin })}>
                        <Plus size={16} />
                      </button>
                    </span>
                  </div>
                </div>
              )}
              <div className="plan-grid">
                <PlanStepper label="Sätze" value={String(re.sets)} onMinus={() => patchEx(re.id, { sets: Math.max(1, re.sets - 1) })} onPlus={() => patchEx(re.id, { sets: Math.min(10, re.sets + 1) })} />
                <PlanStepper label="Pause" value={formatRest(rest)} onMinus={() => patchEx(re.id, { restSec: Math.max(0, rest - 15) })} onPlus={() => patchEx(re.id, { restSec: Math.min(600, rest + 15) })} />
              </div>
            </section>
          )
        })}
      </div>

      <div className="stack" style={{ marginTop: 16 }}>
        <button className="btn btn--block" style={{ color: 'var(--accent)' }} onClick={() => setPicker({ mode: 'add' })}>
          <Plus size={20} /> Übungen hinzufügen
        </button>
      </div>

      {routine.exercises.length > 0 ? (
        <Suggestions
          routine={routine}
          library={exList ?? []}
          onAdd={(exId) =>
            mutate((r) => r.exercises.push(newRoutineExercise(exId, { repMin: settings.defaultRepMin, repMax: settings.defaultRepMax })))
          }
        />
      ) : (
        <button className="card onb-card" style={{ marginTop: 16 }} onClick={() => navigate('/programs')}>
          <BookOpen size={22} />
          <div style={{ flex: 1, textAlign: 'left' }}>
            <div style={{ fontWeight: 700 }}>Lieber einen fertigen Plan?</div>
            <div className="hint" style={{ fontSize: 14 }}>Bewährte Pläne aus der Bibliothek übernehmen</div>
          </div>
        </button>
      )}

      <Section>
        <div className="list" style={{ marginTop: 24 }}>
          <Row
            leading={<Copy size={20} />}
            title="Plan duplizieren"
            variant="accent"
            onClick={async () => {
              const newId = await duplicateRoutine(routine.id)
              toast('Plan dupliziert')
              if (newId) navigate(`/routines/${newId}`, { replace: true })
            }}
          />
          <Row leading={<Trash2 size={20} />} title="Plan löschen" variant="danger" onClick={() => setConfirmDelete(true)} />
        </div>
      </Section>

      <ExercisePicker
        open={!!picker}
        onClose={() => setPicker(null)}
        title={picker?.mode === 'replace' ? 'Übung ersetzen' : 'Übungen hinzufügen'}
        mode={picker?.mode === 'replace' ? 'single' : 'multi'}
        addTo={picker?.mode === 'add' ? `routine:${routine.id}` : undefined}
        onPick={async (ids) => {
          const p = picker
          setPicker(null)
          if (p?.mode === 'replace') await patchEx(p.reId, { exerciseId: ids[0] })
          else
            await mutate((r) =>
              r.exercises.push(...ids.map((exId) => newRoutineExercise(exId, { repMin: settings.defaultRepMin, repMax: settings.defaultRepMax }))),
            )
        }}
      />

      <RoutineExerciseMenu
        re={menu}
        routine={routine}
        title={menu ? (exercises.get(menu.exerciseId)?.name ?? '') : ''}
        onClose={() => setMenu(null)}
        onReplace={(reId) => {
          setMenu(null)
          setPicker({ mode: 'replace', reId })
        }}
      />

      <ConfirmSheet
        options={confirmDelete ? { title: `„${routine.name}“ löschen?`, message: 'Deine bisherigen Trainings bleiben im Verlauf erhalten.', confirmLabel: 'Löschen', destructive: true } : null}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false)
          await deleteRoutine(routine.id)
          toast('Plan gelöscht')
          navigate('/training', { replace: true })
        }}
      />
      {starter.element}
    </main>
  )
}

function PlanStepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="plan-stepper">
      <span className="plan-stepper__label">{label}</span>
      <span className="stepper">
        <button aria-label={`${label} weniger`} onClick={onMinus}>
          <Minus size={16} />
        </button>
        <span className="stepper__value" style={{ minWidth: 48 }}>
          {value}
        </span>
        <button aria-label={`${label} mehr`} onClick={onPlus}>
          <Plus size={16} />
        </button>
      </span>
    </div>
  )
}

function RoutineExerciseMenu({
  re,
  routine,
  title,
  onClose,
  onReplace,
}: {
  re: RoutineExercise | null
  routine: Routine
  title: string
  onClose: () => void
  onReplace: (reId: string) => void
}) {
  if (!re) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const i = routine.exercises.findIndex((e) => e.id === re.id)
  const current = routine.exercises[i] ?? re
  const isLast = i === routine.exercises.length - 1
  const run = (fn: (r: Routine) => void) => async () => {
    await mutateRoutine(routine.id, (r) => {
      fn(r)
      // superset groups must be contiguous with ≥ 2 members
      r.exercises.forEach((e, k) => {
        if (e.supersetId && r.exercises[k - 1]?.supersetId !== e.supersetId && r.exercises[k + 1]?.supersetId !== e.supersetId) e.supersetId = undefined
      })
    })
    onClose()
  }
  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="list">
        {current.supersetId ? (
          <Row leading={<Unlink size={20} />} title="Aus Supersatz lösen" onClick={run((r) => void (r.exercises[i].supersetId = undefined))} />
        ) : (
          !isLast && (
            <Row
              leading={<Link2 size={20} />}
              title="Supersatz mit nächster Übung"
              onClick={run((r) => {
                const group = r.exercises[i + 1].supersetId ?? crypto.randomUUID()
                r.exercises[i].supersetId = group
                r.exercises[i + 1].supersetId = group
              })}
            />
          )
        )}
        <Row leading={<Replace size={20} />} title="Übung ersetzen" onClick={() => onReplace(re.id)} />
        {i > 0 && (
          <Row
            leading={<ArrowUp size={20} />}
            title="Nach oben"
            onClick={run((r) => void ([r.exercises[i - 1], r.exercises[i]] = [r.exercises[i], r.exercises[i - 1]]))}
          />
        )}
        {!isLast && (
          <Row
            leading={<ArrowDown size={20} />}
            title="Nach unten"
            onClick={run((r) => void ([r.exercises[i + 1], r.exercises[i]] = [r.exercises[i], r.exercises[i + 1]]))}
          />
        )}
        <Row leading={<Trash2 size={20} />} title="Entfernen" variant="danger" onClick={run((r) => void r.exercises.splice(i, 1))} />
      </div>
    </Sheet>
  )
}

const RELATED: Partial<Record<MuscleGroup, MuscleGroup[]>> = {
  chest: ['chest', 'shoulders', 'triceps'],
  shoulders: ['shoulders', 'rear_delts', 'triceps'],
  triceps: ['triceps', 'chest'],
  back: ['back', 'lats', 'rear_delts', 'biceps'],
  lats: ['lats', 'back', 'biceps', 'rear_delts'],
  biceps: ['biceps', 'forearms', 'triceps'],
  quads: ['quads', 'hamstrings', 'glutes', 'calves'],
  hamstrings: ['hamstrings', 'glutes', 'quads', 'calves'],
  glutes: ['glutes', 'hamstrings', 'abductors', 'quads'],
}

/** "Fits this plan": exercises for related muscles that the plan trains least. */
function Suggestions({ routine, library, onAdd }: { routine: Routine; library: Exercise[]; onAdd: (id: string) => void }) {
  const usage = useLiveQuery(async () => {
    const m = new Map<string, number>()
    await db.workouts.each((w) => w.exerciseIds.forEach((id) => m.set(id, (m.get(id) ?? 0) + 1)))
    return m
  }, [])
  const byId = new Map(library.map((e) => [e.id, e]))
  const sets = new Map<MuscleGroup, number>()
  for (const re of routine.exercises) {
    const m = byId.get(re.exerciseId)?.primaryMuscle
    if (m) sets.set(m, (sets.get(m) ?? 0) + re.sets)
  }
  const related = new Set<MuscleGroup>()
  for (const m of sets.keys()) (RELATED[m] ?? [m]).forEach((x) => related.add(x))
  if (related.size >= 6) related.add('abs')
  const inPlan = new Set(routine.exercises.map((e) => e.exerciseId))
  const rank = (e: Exercise) => { const i = PREFERRED_NAMES.indexOf(e.name); return i < 0 ? 999 : i }
  const picks: Exercise[] = []
  const muscles = [...related].sort((a, b) => (sets.get(a) ?? 0) - (sets.get(b) ?? 0))
  for (const m of muscles) {
    const best = library
      .filter((e) => e.primaryMuscle === m && !e.archived && !inPlan.has(e.id) && !picks.includes(e))
      .sort((a, b) => (usage?.get(b.id) ?? 0) - (usage?.get(a.id) ?? 0) || Number(b.favorite) - Number(a.favorite) || rank(a) - rank(b))[0]
    if (best) picks.push(best)
    if (picks.length >= 4) break
  }
  if (!picks.length) return null
  return (
    <div style={{ marginTop: 24 }}>
    <Section title="Passt dazu" footer="Vorschläge für Muskeln, die in diesem Plan noch wenig vorkommen.">
      <div className="suggest">
        {picks.map((e) => (
          <button key={e.id} className="suggest__item" onClick={() => onAdd(e.id)}>
            <Plus size={16} />
            <span>
              {e.name}
              <small>{MUSCLE_LABELS[e.primaryMuscle]}</small>
            </span>
          </button>
        ))}
      </div>
    </Section>
    </div>
  )
}
