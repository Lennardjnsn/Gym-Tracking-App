import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  Ellipsis,
  Link2,
  Minus,
  Plus,
  Replace,
  StickyNote,
  Timer,
  Trash2,
  Unlink,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { SwipeToDelete } from '../components/SwipeToDelete'
import { useToast } from '../components/toast'
import { ExercisePicker } from '../components/ExercisePicker'
import { Stopwatch, type StopwatchTarget } from '../components/Stopwatch'
import { NumberPad, type NumberPadTarget } from '../components/NumberPad'
import { RestTimerBar, useRestTimer } from '../components/RestTimer'
import { ConfirmSheet, type ConfirmOptions, Row, Section, Sheet } from '../components/ui'
import { db } from '../db/db'
import { useSettings } from '../db/settings'
import { loadSessions, smartTarget, type NextTarget } from '../lib/progression'

const TARGET_LABEL = { plain: 'Heute', deload: 'Heute leichter', comeback: 'Wiedereinstieg', reset: 'Heute', back: 'Zurück auf' } as const
import { scheduleAfterWorkout } from '../lib/push'
import type { Exercise, SetKind, Settings, Workout, WorkoutExercise, WorkoutSet } from '../db/types'
import {
  addExercises,
  addSet,
  discardWorkout,
  finishWorkout,
  getPreviousSets,
  linkSupersetWithNext,
  moveWorkoutExercise,
  removeSet,
  removeWorkoutExercise,
  renameWorkout,
  replaceExercise,
  unlinkSuperset,
  updateSet,
  updateWorkoutExercise,
  useActiveWorkout,
} from '../db/workouts'
import { FIELDS, type FieldDef, formatField, formatSet, isComplete } from '../lib/fields'
import { getExerciseHistory, mutateWorkout } from '../db/workouts'
import { Sparkline } from '../components/ProgressChart'
import { buildSeries, metricsFor } from '../lib/progress'
import { formatRest } from '../lib/format'
import { workoutDiffersFromRoutine } from '../db/routines'

const KIND_LABEL: Record<SetKind, string> = {
  warmup: 'Aufwärmsatz',
  normal: 'Arbeitssatz',
  drop: 'Dropsatz',
  failure: 'Bis zum Versagen',
}
const KIND_SHORT: Partial<Record<SetKind, string>> = { warmup: 'W', drop: 'D', failure: 'F' }

type PadState = NumberPadTarget & { weId: string; setId: string; fieldIndex: number }
type SetMenu = { weId: string; set: WorkoutSet }
type Picker = { mode: 'add' } | { mode: 'replace'; weId: string }

// Set while finishing/discarding so the live query turning `null` doesn't race our own navigation.
let leaving = false

export function WorkoutPage() {
  const workout = useActiveWorkout()
  if (workout === undefined) return null
  if (workout === null) return leaving ? null : <Navigate to="/training" replace />
  leaving = false
  return <WorkoutEditor workout={workout} mode="live" />
}

/** Edit a finished workout from the history with the same screen. */
export function WorkoutEditPage() {
  const { id = '' } = useParams()
  const workout = useLiveQuery(async () => (await db.workouts.get(id)) ?? null, [id])
  if (workout === undefined) return null
  if (workout === null) return leaving ? null : <Navigate to="/history" replace />
  leaving = false
  return <WorkoutEditor workout={workout} mode="edit" />
}

function WorkoutEditor({ workout, mode }: { workout: Workout; mode: 'live' | 'edit' }) {
  const live = mode === 'live'
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const settings = useSettings()
  const rest = useRestTimer()

  const exerciseList = useLiveQuery(() => db.exercises.toArray(), [])
  const exercises = useMemo(() => new Map((exerciseList ?? []).map((e) => [e.id, e])), [exerciseList])

  const idsKey = workout.exerciseIds.join(',')
  const previous = useLiveQuery(
    async () => {
      const entries = await Promise.all(
        workout.exerciseIds.map(async (id) => [id, await getPreviousSets(id, workout.id)] as const),
      )
      return new Map(entries)
    },
    [idsKey, workout.id],
  )

  // Full history per exercise → smart target (plateau, deload, comeback …)
  const sessions = useLiveQuery(() => loadSessions(workout.exerciseIds, { excludeWorkoutId: workout.id }), [idsKey, workout.id])

  // Small trend per exercise (last 8 sessions, default metric) for the card header
  const trends = useLiveQuery(
    async () => {
      const ex = await db.exercises.bulkGet(workout.exerciseIds)
      const entries = await Promise.all(
        ex.filter((e): e is Exercise => !!e).map(async (e) => {
          const hist = (await getExerciseHistory(e.id)).filter((h) => h.workout.id !== workout.id)
          return [e.id, buildSeries(e, hist, metricsFor(e.type)[0]).slice(-8).map((p) => p.v)] as const
        }),
      )
      return new Map(entries)
    },
    [idsKey, workout.id],
  )

  const [pad, setPad] = useState<PadState | null>(null)
  const [setMenu, setSetMenu] = useState<SetMenu | null>(null)
  const [exMenu, setExMenu] = useState<WorkoutExercise | null>(null)
  const [picker, setPicker] = useState<Picker | null>(null)
  const [stopwatch, setStopwatch] = useState<(StopwatchTarget & { weId: string; setId: string; fieldIndex: number }) | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [noteFor, setNoteFor] = useState<{ weId: string; text: string } | null>(null)
  const [confirm, setConfirm] = useState<{ options: ConfirmOptions; run: () => Promise<void> } | null>(null)

  if (!exerciseList || !previous) return null

  const restFor = (we: WorkoutExercise, ex: Exercise) => we.restSec ?? ex.restSec ?? settings.defaultRestSec

  // ───── Set actions ─────
  const placeholderFor = (we: WorkoutExercise, setIndex: number, key: keyof WorkoutSet) => {
    const prev = alignPrevious(we.sets, previous.get(we.exerciseId) ?? [])[setIndex]
    // coach adjusted the target (deload, comeback …) → pre-fill working sets with it
    const ex = exercises.get(we.exerciseId)
    const t = ex && we.sets[setIndex]?.kind !== 'warmup' ? smartTarget(ex.type, sessions?.get(we.exerciseId) ?? [], we.repMin, we.repMax, settings.defaultWeightIncrementKg) : undefined
    if (t?.kind && key === 'weightKg' && t.weightKg != null) return t.weightKg
    if (t?.kind && key === 'reps' && t.reps != null) return t.reps
    const v = prev?.[key] as number | undefined
    // first time: suggest the plan's lower rep target
    if (v === undefined && key === 'reps' && we.repMin !== undefined && we.sets[setIndex]?.kind !== 'warmup') return we.repMin
    return v
  }

  const openPad = (we: WorkoutExercise, ex: Exercise, set: WorkoutSet, fieldIndex: number, manual = false) => {
    const fields = FIELDS[ex.type]
    const f = fields[fieldIndex]
    const setIndex = Math.max(0, we.sets.findIndex((s) => s.id === set.id))
    const isLast = fieldIndex === fields.length - 1
    if (f.key === 'durationSec' && !set.done && set.durationSec === undefined && !manual) {
      setStopwatch({
        weId: we.id,
        setId: set.id,
        fieldIndex,
        title: ex.name,
        subtitle: `Satz ${setIndex + 1}`,
        target: placeholderFor(we, setIndex, 'durationSec'),
      })
      return
    }
    setPad({
      weId: we.id,
      setId: set.id,
      fieldIndex,
      field: f.key,
      title: f.longLabel,
      subtitle: `${ex.name} · Satz ${setIndex + 1}`,
      value: set[f.key],
      placeholder: set[f.key] === undefined ? (placeholderFor(we, setIndex, f.key) ?? prevInWorkout(we, setIndex, f)) : undefined,
      step: stepFor(f, ex, settings),
      nextLabel: isLast ? 'Fertig' : 'Weiter',
    })
  }

  const commitPad = async (value: number | undefined) => {
    if (!pad) return
    const p = pad
    await updateSet(workout.id, p.weId, p.setId, { [p.field]: value })
    const we = workout.exercises.find((e) => e.id === p.weId)
    const ex = we && exercises.get(we.exerciseId)
    const set = we?.sets.find((s) => s.id === p.setId)
    if (we && ex && set && p.fieldIndex < FIELDS[ex.type].length - 1) {
      openPad(we, ex, { ...set, [p.field]: value }, p.fieldIndex + 1)
    } else {
      setPad(null)
    }
  }

  const toggleDone = async (we: WorkoutExercise, ex: Exercise, set: WorkoutSet, index: number) => {
    if (set.done) {
      await updateSet(workout.id, we.id, set.id, { done: false, doneAt: undefined })
      return
    }
    // Fill empty fields with last time's values (or the set above).
    const filled: Partial<WorkoutSet> = {}
    for (const f of FIELDS[ex.type]) {
      if (set[f.key] === undefined) {
        const v = placeholderFor(we, index, f.key) ?? prevInWorkout(we, index, f)
        if (v !== undefined) filled[f.key] = v
      }
    }
    const candidate = { ...set, ...filled }
    if (!isComplete(ex.type, candidate)) {
      const missing = FIELDS[ex.type].findIndex((f) => !f.optional && !(candidate[f.key]! > 0))
      openPad(we, ex, set, Math.max(0, missing))
      return
    }
    await updateSet(workout.id, we.id, set.id, { ...filled, done: true, doneAt: Date.now() })

    // exercise finished → bring the next unfinished one into view
    if (live && we.sets.every((x) => x.id === set.id || x.done)) {
      const nextOpen = workout.exercises.slice(workout.exercises.indexOf(we) + 1).find((e) => e.sets.some((x) => !x.done))
      if (nextOpen) window.setTimeout(() => document.getElementById(`we-${nextOpen.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350)
    }

    // Rest: in a superset only after the last exercise of the round.
    const i = workout.exercises.indexOf(we)
    const next = workout.exercises[i + 1]
    const inSupersetMiddle = !!we.supersetId && next?.supersetId === we.supersetId
    if (live && !inSupersetMiddle && settings.autoRest) rest.start(set.restSec ?? restFor(we, ex), ex.name)
  }

  // ───── Finish / discard ─────
  const doneSets = workout.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)
  const openSets = workout.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0)

  const finishNow = async () => {
    leaving = true
    rest.stop()
    const records = await finishWorkout(workout.id)
    if (settings.reminders?.push && settings.reminders.postWorkoutMin) scheduleAfterWorkout(settings.reminders.postWorkoutMin)
    const askUpdatePlan = await workoutDiffersFromRoutine(workout.id)
    navigate(`/history/${workout.id}`, { replace: true, state: { justFinished: true, records, askUpdatePlan } })
  }

  const askFinish = () => {
    if (doneSets === 0) {
      askDiscard('Noch kein Satz abgehakt. Möchtest du das Training verwerfen?')
      return
    }
    // everything ticked off → no need to ask
    if (openSets === 0) return void finishNow()
    setConfirm({
      options: {
        title: 'Training beenden?',
        message: openSets > 0 ? `${openSets} nicht abgehakte Sätze werden nicht gespeichert.` : undefined,
        confirmLabel: 'Beenden & speichern',
      },
      run: finishNow,
    })
  }

  const askDiscard = (message = 'Alle Sätze dieses Trainings gehen verloren.') =>
    setConfirm({
      options: live
        ? { title: 'Training verwerfen?', message, confirmLabel: 'Verwerfen', destructive: true }
        : { title: 'Training löschen?', message: 'Das kann nicht rückgängig gemacht werden.', confirmLabel: 'Löschen', destructive: true },
      run: async () => {
        leaving = true
        if (live) rest.stop()
        await discardWorkout(workout.id)
        navigate(live ? '/training' : '/history', { replace: true })
      },
    })

  /** Edit mode: sets with complete values count as done, empty ones are dropped. */
  const finishEditing = async () => {
    await mutateWorkout(workout.id, (w) => {
      w.exercises = w.exercises
        .map((we) => {
          const type = exercises.get(we.exerciseId)?.type
          return {
            ...we,
            sets: we.sets
              .map((s) => (!s.done && type && isComplete(type, s) ? { ...s, done: true, doneAt: s.doneAt ?? Date.now() } : s))
              .filter((s) => s.done),
          }
        })
        .filter((we) => we.sets.length > 0)
    })
    toast('Änderungen gespeichert')
    if (location.key !== 'default') navigate(-1)
    else navigate(`/history/${workout.id}`, { replace: true })
  }

  // ───── Render ─────
  return (
    <main className="screen screen--no-tabbar workout">
      <header className="topbar">
        <div className="topbar__left">
          {live ? (
            <button className="topbar__btn" aria-label="Minimieren" onClick={() => navigate('/training')}>
              <ChevronDown size={26} />
            </button>
          ) : (
            <button className="topbar__btn" onClick={finishEditing}>
              <ChevronLeft size={26} style={{ marginLeft: -6 }} />
              Zurück
            </button>
          )}
        </div>
        <div className="topbar__title">{live ? '' : 'Training bearbeiten'}</div>
        <div className="topbar__right">
          <button className="btn btn--primary btn--sm" onClick={live ? askFinish : finishEditing}>
            {live ? 'Beenden' : 'Fertig'}
          </button>
        </div>
      </header>

      <button className="workout__name" onClick={() => setRenaming(workout.name)}>
        {workout.name}
      </button>

      {workout.exercises.length === 0 && (
        <p className="hint" style={{ textAlign: 'center', margin: '32px 0 16px' }}>
          Füge deine erste Übung hinzu.
        </p>
      )}

      <div className="stack" style={{ gap: 16 }}>
        {workout.exercises.map((we, i) => {
          const ex = exercises.get(we.exerciseId)
          if (!ex) return null
          const prevSame = workout.exercises[i - 1]?.supersetId
          const nextSame = workout.exercises[i + 1]?.supersetId
          const ss = we.supersetId
          const ssPos = !ss ? null : prevSame !== ss ? 'first' : nextSame !== ss ? 'last' : 'middle'
          return (
            <ExerciseCard
              key={we.id}
              we={we}
              ex={ex}
              trend={trends?.get(we.exerciseId) ?? []}
              previous={alignPrevious(we.sets, previous.get(we.exerciseId) ?? [])}
              target={smartTarget(ex.type, sessions?.get(we.exerciseId) ?? [], we.repMin, we.repMax, settings.defaultWeightIncrementKg)}
              onStartRest={() => rest.start(restFor(we, ex), ex.name)}
              showRpe={settings.showRpe}
              supersetPos={ssPos}
              restSec={restFor(we, ex)}
              onOpenExercise={() => navigate(`/exercises/${ex.id}`)}
              onMenu={() => setExMenu(we)}
              onCell={(set, fi) => openPad(we, ex, set, fi)}
              onToggle={(set, idx) => toggleDone(we, ex, set, idx)}
              onSetMenu={(set) => setSetMenu({ weId: we.id, set })}
              onAddSet={() => addSet(workout.id, we.id)}
              onDeleteSet={(set) => removeSet(workout.id, we.id, set.id)}
            />
          )
        })}
      </div>

      <div className="stack" style={{ marginTop: 20 }}>
        {live && doneSets > 0 && openSets === 0 && (
          <button className="btn btn--primary btn--block btn--lg" onClick={() => void finishNow()}>
            <Check size={20} strokeWidth={3} /> Alles geschafft – Training beenden
          </button>
        )}
        <button
          className="btn btn--block"
          style={{ color: 'var(--accent)' }}
          onClick={() => setPicker({ mode: 'add' })}
        >
          <Plus size={20} /> Übung hinzufügen
        </button>
        <button className="btn btn--block btn--danger" style={{ background: 'none' }} onClick={() => askDiscard()}>
          {live ? 'Training verwerfen' : 'Training löschen'}
        </button>
      </div>

      {live && <RestTimerBar />}

      {/* Number pad */}
      <NumberPad target={pad} onClose={() => setPad(null)} onCommit={commitPad} />

      {/* Exercise picker */}
      <ExercisePicker
        open={!!picker}
        onClose={() => setPicker(null)}
        title={picker?.mode === 'replace' ? 'Übung ersetzen' : 'Übungen hinzufügen'}
        mode={picker?.mode === 'replace' ? 'single' : 'multi'}
        addTo={picker?.mode === 'add' ? (live ? 'workout' : `workout:${workout.id}`) : undefined}
        onPick={async (ids) => {
          const p = picker
          setPicker(null)
          if (p?.mode === 'replace') await replaceExercise(workout.id, p.weId, ids[0])
          else await addExercises(workout.id, ids)
        }}
      />

      {/* Stopwatch for timed sets */}
      <Stopwatch
        target={stopwatch}
        onClose={() => setStopwatch(null)}
        onManual={() => {
          const sw = stopwatch
          setStopwatch(null)
          const we = sw && workout.exercises.find((e) => e.id === sw.weId)
          const ex = we && exercises.get(we.exerciseId)
          const set = we?.sets.find((x) => x.id === sw!.setId)
          if (we && ex && set) openPad(we, ex, set, sw!.fieldIndex, true)
        }}
        onDone={async (sec) => {
          const sw = stopwatch
          setStopwatch(null)
          if (!sw) return
          await updateSet(workout.id, sw.weId, sw.setId, { durationSec: sec })
        }}
      />

      {/* Set menu */}
      <Sheet open={!!setMenu} onClose={() => setSetMenu(null)} title="Satz">
        {setMenu && (
          <>
            <Section title="Art">
              <div className="list">
                {(Object.keys(KIND_LABEL) as SetKind[]).filter((k) => k !== 'warmup' || setMenu.set.kind === 'warmup').map((k) => (
                  <Row
                    key={k}
                    leading={<span className={`set-badge set-badge--${k}`}>{KIND_SHORT[k] ?? '1'}</span>}
                    title={KIND_LABEL[k]}
                    trailing={setMenu.set.kind === k ? <Check size={20} style={{ color: 'var(--accent)' }} /> : undefined}
                    onClick={async () => {
                      await updateSet(workout.id, setMenu.weId, setMenu.set.id, { kind: k })
                      setSetMenu(null)
                    }}
                  />
                ))}
              </div>
            </Section>
            {settings.showRpe && (
              <Section title="Anstrengung (RPE)" footer="10 = nichts mehr drin · 8 = noch 2 Wdh. möglich">
                <div className="rpe-grid">
                  {[6, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((r) => (
                    <button
                      key={r}
                      className={`pill${setMenu.set.rpe === r ? ' active' : ''}`}
                      onClick={async () => {
                        const rpe = setMenu.set.rpe === r ? undefined : r
                        await updateSet(workout.id, setMenu.weId, setMenu.set.id, { rpe })
                        setSetMenu(null)
                      }}
                    >
                      {String(r).replace('.', ',')}
                    </button>
                  ))}
                </div>
              </Section>
            )}
            <SetRestControl
              value={currentSet(workout, setMenu)?.restSec}
              fallback={(() => {
                const we = workout.exercises.find((e) => e.id === setMenu.weId)
                const ex = we && exercises.get(we.exerciseId)
                return we && ex ? restFor(we, ex) : settings.defaultRestSec
              })()}
              onChange={(restSec) => updateSet(workout.id, setMenu.weId, setMenu.set.id, { restSec })}
            />
            <div className="list">
              <Row
                leading={<Trash2 size={20} />}
                title="Satz löschen"
                variant="danger"
                onClick={async () => {
                  await removeSet(workout.id, setMenu.weId, setMenu.set.id)
                  setSetMenu(null)
                }}
              />
            </div>
          </>
        )}
      </Sheet>

      {/* Exercise menu */}
      <ExerciseMenu
        we={exMenu}
        workout={workout}
        exercise={exMenu ? exercises.get(exMenu.exerciseId) : undefined}
        restSec={exMenu ? restFor(exMenu, exercises.get(exMenu.exerciseId)!) : 0}
        onClose={() => setExMenu(null)}
        onNote={(we) => {
          setExMenu(null)
          setNoteFor({ weId: we.id, text: we.notes ?? '' })
        }}
        onReplace={(we) => {
          setExMenu(null)
          setPicker({ mode: 'replace', weId: we.id })
        }}
      />

      {/* Rename */}
      <Sheet
        open={renaming !== null}
        onClose={() => setRenaming(null)}
        title="Training benennen"
        right={
          <button
            className="topbar__btn topbar__btn--strong"
            style={{ height: 'auto', padding: 0 }}
            onClick={async () => {
              await renameWorkout(workout.id, renaming ?? '')
              setRenaming(null)
            }}
          >
            Fertig
          </button>
        }
      >
        <form
          className="list"
          onSubmit={async (e) => {
            e.preventDefault()
            await renameWorkout(workout.id, renaming ?? '')
            setRenaming(null)
          }}
        >
          <label className="field field--stacked">
            <input value={renaming ?? ''} autoFocus enterKeyHint="done" onChange={(e) => setRenaming(e.target.value)} />
          </label>
        </form>
      </Sheet>

      {/* Exercise note */}
      <Sheet
        open={!!noteFor}
        onClose={() => setNoteFor(null)}
        title="Notiz"
        right={
          <button
            className="topbar__btn topbar__btn--strong"
            style={{ height: 'auto', padding: 0 }}
            onClick={async () => {
              if (noteFor) await updateWorkoutExercise(workout.id, noteFor.weId, { notes: noteFor.text.trim() || undefined })
              setNoteFor(null)
            }}
          >
            Fertig
          </button>
        }
      >
        <div className="list">
          <label className="field field--stacked">
            <textarea
              value={noteFor?.text ?? ''}
              autoFocus
              placeholder="z. B. Schulter zwickt, Griff enger"
              onChange={(e) => setNoteFor((n) => n && { ...n, text: e.target.value })}
            />
          </label>
        </div>
      </Sheet>

      <ConfirmSheet
        options={confirm?.options ?? null}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const c = confirm
          setConfirm(null)
          await c?.run()
        }}
      />
    </main>
  )
}

/** Value of the set above in this workout – used when there's no history yet. */
function prevInWorkout(we: WorkoutExercise, index: number, f: FieldDef): number | undefined {
  for (let i = index - 1; i >= 0; i--) {
    const v = we.sets[i][f.key]
    if (v !== undefined) return v
  }
  return undefined
}

function stepFor(f: FieldDef, ex: Exercise, settings: Settings): number {
  switch (f.key) {
    case 'weightKg':
      return ex.weightIncrementKg ?? settings.defaultWeightIncrementKg
    case 'reps':
      return 1
    case 'durationSec':
      return ex.type === 'activity' ? 300 : 15
    case 'distanceM':
      return 0.1
  }
}

// ───────────── Exercise card ─────────────

interface CardProps {
  we: WorkoutExercise
  ex: Exercise
  previous: (WorkoutSet | undefined)[]
  /** Double-progression goal derived from last session */
  target?: NextTarget
  trend: number[]
  showRpe: boolean
  supersetPos: 'first' | 'middle' | 'last' | null
  restSec: number
  onStartRest: () => void
  onOpenExercise: () => void
  onMenu: () => void
  onCell: (set: WorkoutSet, fieldIndex: number) => void
  onToggle: (set: WorkoutSet, index: number) => void
  onSetMenu: (set: WorkoutSet) => void
  onAddSet: () => void
  onDeleteSet: (set: WorkoutSet) => void
}

function ExerciseCard({
  we,
  ex,
  previous,
  target,
  trend,
  showRpe,
  supersetPos,
  restSec,
  onStartRest,
  onOpenExercise,
  onMenu,
  onCell,
  onToggle,
  onSetMenu,
  onAddSet,
  onDeleteSet,
}: CardProps) {
  const fields = FIELDS[ex.type]
  const cols = `36px minmax(0,1fr) ${fields.map(() => '72px').join(' ')} 44px`
  let workingIndex = 0

  return (
    <section id={`we-${we.id}`} className={`ex-card${supersetPos ? ` ex-card--ss ex-card--ss-${supersetPos}` : ''}`}>
      <div className="ex-card__head">
        <button className="ex-card__title" onClick={onOpenExercise}>
          {ex.name}
        </button>
        {trend.length > 1 && (
          <button className="ex-card__trend" onClick={onOpenExercise} aria-label="Fortschritt ansehen">
            <Sparkline values={trend} />
          </button>
        )}
        <button className="icon-btn" aria-label="Optionen" onClick={onMenu}>
          <Ellipsis size={22} />
        </button>
      </div>
      <div className="ex-card__meta">
        {supersetPos && <span className="badge badge--accent">Supersatz</span>}
        {target && <span className="today-target">{TARGET_LABEL[target.kind ?? 'plain']}: {target.text}</span>}
        {we.repMin !== undefined && (
          <span>
            Ziel {we.repMin}
            {we.repMax !== we.repMin ? `–${we.repMax}` : ''} Wdh.
          </span>
        )}
        <button className="rest-chip" onClick={onStartRest} aria-label="Pause jetzt starten">
          <Timer size={14} /> {formatRest(restSec)}
        </button>
      </div>
      {target?.reason && <div className="ex-card__note target-why">💡 {target.reason}</div>}
      {we.notes && <div className="ex-card__note">{we.notes}</div>}

      <div className="set-grid set-grid--head" style={{ gridTemplateColumns: cols }}>
        <span>Satz</span>
        <span>Zuletzt</span>
        {fields.map((f) => (
          <span key={f.key} className="center">
            {f.label}
          </span>
        ))}
        <span className="center">✓</span>
      </div>

      {we.sets.map((set, i) => {
        const prev = previous[i]
        const label = KIND_SHORT[set.kind] ?? String(++workingIndex)
        return (
          <SwipeToDelete key={set.id} onDelete={() => onDeleteSet(set)}>
          <div
            className={`set-grid set-row${set.done ? ' set-row--done' : ''}`}
            style={{ gridTemplateColumns: cols }}
          >
            <button className={`set-badge set-badge--${set.kind}`} onClick={() => onSetMenu(set)}>
              {label}
              {showRpe && set.rpe !== undefined && <sup>{String(set.rpe).replace('.', ',')}</sup>}
              {set.restSec !== undefined && <span className="set-badge__rest" title="Eigene Pause" />}
            </button>
            <span className="set-prev">{prev ? formatSet(ex.type, prev) : '–'}</span>
            {fields.map((f, fi) => {
              const own = set[f.key]
              const coached = target?.kind && set.kind !== 'warmup' ? (f.key === 'weightKg' ? target.weightKg : f.key === 'reps' ? target.reps : undefined) : undefined
              const ph = coached ?? prev?.[f.key] ?? (i > 0 ? lastValue(we.sets, i, f) : undefined) ?? (f.key === 'reps' && set.kind !== 'warmup' ? we.repMin : undefined)
              return (
                <button key={f.key} className="set-cell" onClick={() => onCell(set, fi)}>
                  {own !== undefined ? (
                    formatField(f.key, own)
                  ) : (
                    <span className="set-cell__ph">
                      {f.key === 'durationSec' && !set.done && <Timer size={13} style={{ marginRight: 3, verticalAlign: -1 }} />}
                      {ph !== undefined ? formatField(f.key, ph) : f.key === 'durationSec' ? '' : '–'}
                    </span>
                  )}
                </button>
              )
            })}
            <button
              className={`set-check${set.done ? ' set-check--done' : ''}`}
              aria-label={set.done ? 'Satz zurücksetzen' : 'Satz abhaken'}
              onClick={() => onToggle(set, i)}
            >
              <Check size={20} strokeWidth={3} />
            </button>
          </div>
          </SwipeToDelete>
        )
      })}

      <button className="ex-card__add" onClick={onAddSet}>
        <Plus size={16} /> Satz
      </button>
    </section>
  )
}

function lastValue(sets: WorkoutSet[], index: number, f: FieldDef) {
  for (let i = index - 1; i >= 0; i--) if (sets[i][f.key] !== undefined) return sets[i][f.key]
  return undefined
}

// ───────────── Exercise menu ─────────────

function ExerciseMenu({
  we,
  workout,
  exercise,
  restSec,
  onClose,
  onNote,
  onReplace,
}: {
  we: WorkoutExercise | null
  workout: Workout
  exercise: Exercise | undefined
  restSec: number
  onClose: () => void
  onNote: (we: WorkoutExercise) => void
  onReplace: (we: WorkoutExercise) => void
}) {
  if (!we || !exercise) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const index = workout.exercises.findIndex((e) => e.id === we.id)
  const current = workout.exercises[index] ?? we
  const isLast = index === workout.exercises.length - 1
  const run = (fn: () => Promise<void>) => async () => {
    await fn()
    onClose()
  }
  const effectiveRest = current.restSec ?? restSec
  const setRest = (sec: number) => updateWorkoutExercise(workout.id, we.id, { restSec: Math.max(0, Math.min(600, sec)) })

  return (
    <Sheet open onClose={onClose} title={exercise.name}>
      <Section>
        <div className="list">
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>
              Pause
            </span>
            <span className="stepper">
              <button aria-label="Kürzer" onClick={() => setRest(effectiveRest - 15)}>
                <Minus size={16} />
              </button>
              <span className="stepper__value">{formatRest(effectiveRest)}</span>
              <button aria-label="Länger" onClick={() => setRest(effectiveRest + 15)}>
                <Plus size={16} />
              </button>
            </span>
          </div>
        </div>
      </Section>
      <div className="list">
        <Row leading={<StickyNote size={20} />} title={current.notes ? 'Notiz bearbeiten' : 'Notiz hinzufügen'} onClick={() => onNote(current)} />
        {current.supersetId ? (
          <Row leading={<Unlink size={20} />} title="Aus Supersatz lösen" onClick={run(() => unlinkSuperset(workout.id, we.id))} />
        ) : (
          !isLast && (
            <Row
              leading={<Link2 size={20} />}
              title="Supersatz mit nächster Übung"
              onClick={run(() => linkSupersetWithNext(workout.id, we.id))}
            />
          )
        )}
        {current.supersetId && !isLast && workout.exercises[index + 1]?.supersetId !== current.supersetId && (
          <Row
            leading={<Link2 size={20} />}
            title="Nächste Übung zum Supersatz"
            onClick={run(() => linkSupersetWithNext(workout.id, we.id))}
          />
        )}
        <Row leading={<Replace size={20} />} title="Übung ersetzen" onClick={() => onReplace(we)} />
        {index > 0 && (
          <Row leading={<ArrowUp size={20} />} title="Nach oben" onClick={run(() => moveWorkoutExercise(workout.id, we.id, -1))} />
        )}
        {!isLast && (
          <Row leading={<ArrowDown size={20} />} title="Nach unten" onClick={run(() => moveWorkoutExercise(workout.id, we.id, 1))} />
        )}
        <Row
          leading={<Trash2 size={20} />}
          title="Übung entfernen"
          variant="danger"
          onClick={run(() => removeWorkoutExercise(workout.id, we.id))}
        />
      </div>
    </Sheet>
  )
}

/** Pair this workout's sets with last time's: warm-ups with warm-ups, working sets with working sets. */
function alignPrevious(sets: WorkoutSet[], prev: WorkoutSet[]): (WorkoutSet | undefined)[] {
  const prevWarm = prev.filter((p) => p.kind === 'warmup')
  const prevWork = prev.filter((p) => p.kind !== 'warmup')
  let w = 0
  let k = 0
  return sets.map((s) => (s.kind === 'warmup' ? prevWarm[w++] : prevWork[k++]))
}

function currentSet(workout: Workout, m: SetMenu): WorkoutSet | undefined {
  return workout.exercises.find((e) => e.id === m.weId)?.sets.find((s) => s.id === m.set.id)
}

function SetRestControl({ value, fallback, onChange }: { value?: number; fallback: number; onChange: (v: number | undefined) => void }) {
  const effective = value ?? fallback
  return (
    <Section
      title="Pause nach diesem Satz"
      footer={value === undefined ? 'Standard der Übung' : undefined}
      aside={
        value !== undefined ? (
          <button className="section__action" onClick={() => onChange(undefined)}>
            Zurücksetzen
          </button>
        ) : undefined
      }
    >
      <div className="list">
        <div className="field">
          <span className="field__label" style={{ flex: 1 }}>
            Pause
          </span>
          <span className="stepper">
            <button aria-label="Kürzer" onClick={() => onChange(Math.max(0, effective - 15))}>
              <Minus size={16} />
            </button>
            <span className="stepper__value">{formatRest(effective)}</span>
            <button aria-label="Länger" onClick={() => onChange(Math.min(600, effective + 15))}>
              <Plus size={16} />
            </button>
          </span>
        </div>
      </div>
    </Section>
  )
}
