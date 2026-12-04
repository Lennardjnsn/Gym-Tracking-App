import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Ellipsis,
  Link2,
  Minus,
  Plus,
  Replace,
  StickyNote,
  Trash2,
  Unlink,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ExerciseList } from '../components/ExerciseList'
import { NumberPad, type NumberPadTarget } from '../components/NumberPad'
import { RestTimerBar, useNow, useRestTimer } from '../components/RestTimer'
import { ConfirmSheet, type ConfirmOptions, Row, Section, Sheet } from '../components/ui'
import { db } from '../db/db'
import { useSettings } from '../db/settings'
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
import { formatDuration, formatRest } from '../lib/format'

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
  return <ActiveWorkout workout={workout} />
}

function ActiveWorkout({ workout }: { workout: Workout }) {
  const navigate = useNavigate()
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

  const [pad, setPad] = useState<PadState | null>(null)
  const [setMenu, setSetMenu] = useState<SetMenu | null>(null)
  const [exMenu, setExMenu] = useState<WorkoutExercise | null>(null)
  const [picker, setPicker] = useState<Picker | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [renaming, setRenaming] = useState<string | null>(null)
  const [noteFor, setNoteFor] = useState<{ weId: string; text: string } | null>(null)
  const [confirm, setConfirm] = useState<{ options: ConfirmOptions; run: () => Promise<void> } | null>(null)

  if (!exerciseList || !previous) return null

  const restFor = (we: WorkoutExercise, ex: Exercise) => we.restSec ?? ex.restSec ?? settings.defaultRestSec

  // ───── Set actions ─────
  const placeholderFor = (we: WorkoutExercise, setIndex: number, key: keyof WorkoutSet) => {
    const prev = previous.get(we.exerciseId)?.[setIndex]
    return prev?.[key] as number | undefined
  }

  const openPad = (we: WorkoutExercise, ex: Exercise, set: WorkoutSet, fieldIndex: number) => {
    const fields = FIELDS[ex.type]
    const f = fields[fieldIndex]
    const setIndex = we.sets.indexOf(set)
    const isLast = fieldIndex === fields.length - 1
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

    // Rest: in a superset only after the last exercise of the round.
    const i = workout.exercises.indexOf(we)
    const next = workout.exercises[i + 1]
    const inSupersetMiddle = !!we.supersetId && next?.supersetId === we.supersetId
    if (!inSupersetMiddle) rest.start(restFor(we, ex), ex.name)
  }

  // ───── Finish / discard ─────
  const doneSets = workout.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)
  const openSets = workout.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0)

  const askFinish = () => {
    if (doneSets === 0) {
      askDiscard('Noch kein Satz abgehakt. Möchtest du das Training verwerfen?')
      return
    }
    setConfirm({
      options: {
        title: 'Training beenden?',
        message: openSets > 0 ? `${openSets} nicht abgehakte Sätze werden nicht gespeichert.` : undefined,
        confirmLabel: 'Beenden & speichern',
      },
      run: async () => {
        leaving = true
        rest.stop()
        const records = await finishWorkout(workout.id)
        navigate(`/history/${workout.id}`, { replace: true, state: { justFinished: true, records } })
      },
    })
  }

  const askDiscard = (message = 'Alle Sätze dieses Trainings gehen verloren.') =>
    setConfirm({
      options: { title: 'Training verwerfen?', message, confirmLabel: 'Verwerfen', destructive: true },
      run: async () => {
        leaving = true
        rest.stop()
        await discardWorkout(workout.id)
        navigate('/training', { replace: true })
      },
    })

  // ───── Render ─────
  return (
    <main className="screen screen--no-tabbar workout">
      <header className="topbar">
        <div className="topbar__left">
          <button className="topbar__btn" aria-label="Minimieren" onClick={() => navigate('/training')}>
            <ChevronDown size={26} />
          </button>
        </div>
        <div className="topbar__title">
          <Elapsed since={workout.startedAt} />
        </div>
        <div className="topbar__right">
          <button className="btn btn--primary btn--sm" onClick={askFinish}>
            Beenden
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
              previous={previous.get(we.exerciseId) ?? []}
              showRpe={settings.showRpe}
              supersetPos={ssPos}
              restSec={restFor(we, ex)}
              onOpenExercise={() => navigate(`/exercises/${ex.id}`)}
              onMenu={() => setExMenu(we)}
              onCell={(set, fi) => openPad(we, ex, set, fi)}
              onToggle={(set, idx) => toggleDone(we, ex, set, idx)}
              onSetMenu={(set) => setSetMenu({ weId: we.id, set })}
              onAddSet={() => addSet(workout.id, we.id)}
            />
          )
        })}
      </div>

      <div className="stack" style={{ marginTop: 20 }}>
        <button
          className="btn btn--block"
          style={{ color: 'var(--accent)' }}
          onClick={() => {
            setSelected([])
            setPicker({ mode: 'add' })
          }}
        >
          <Plus size={20} /> Übung hinzufügen
        </button>
        <button className="btn btn--block btn--danger" style={{ background: 'none' }} onClick={() => askDiscard()}>
          Training verwerfen
        </button>
      </div>

      <RestTimerBar />

      {/* Number pad */}
      <NumberPad target={pad} onClose={() => setPad(null)} onCommit={commitPad} />

      {/* Exercise picker */}
      <Sheet
        open={!!picker}
        onClose={() => setPicker(null)}
        title={picker?.mode === 'replace' ? 'Übung ersetzen' : 'Übungen hinzufügen'}
        right={
          picker?.mode === 'add' && (
            <button
              className="topbar__btn topbar__btn--strong"
              style={{ height: 'auto', padding: 0 }}
              disabled={selected.length === 0}
              onClick={async () => {
                await addExercises(workout.id, selected)
                setPicker(null)
              }}
            >
              {selected.length > 0 ? `Hinzufügen (${selected.length})` : 'Hinzufügen'}
            </button>
          )
        }
      >
        <ExerciseList
          selectedIds={picker?.mode === 'add' ? selected : undefined}
          onSelect={async (ex) => {
            if (picker?.mode === 'replace') {
              await replaceExercise(workout.id, picker.weId, ex.id)
              setPicker(null)
            } else {
              setSelected((s) => (s.includes(ex.id) ? s.filter((x) => x !== ex.id) : [...s, ex.id]))
            }
          }}
        />
      </Sheet>

      {/* Set menu */}
      <Sheet open={!!setMenu} onClose={() => setSetMenu(null)} title="Satz">
        {setMenu && (
          <>
            <Section title="Art">
              <div className="list">
                {(Object.keys(KIND_LABEL) as SetKind[]).map((k) => (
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
        <div className="list">
          <label className="field field--stacked">
            <input value={renaming ?? ''} autoFocus onChange={(e) => setRenaming(e.target.value)} />
          </label>
        </div>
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

function Elapsed({ since }: { since: number }) {
  const now = useNow(true, 1000)
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDuration((now - since) / 1000)}</span>
}

// ───────────── Exercise card ─────────────

interface CardProps {
  we: WorkoutExercise
  ex: Exercise
  previous: WorkoutSet[]
  showRpe: boolean
  supersetPos: 'first' | 'middle' | 'last' | null
  restSec: number
  onOpenExercise: () => void
  onMenu: () => void
  onCell: (set: WorkoutSet, fieldIndex: number) => void
  onToggle: (set: WorkoutSet, index: number) => void
  onSetMenu: (set: WorkoutSet) => void
  onAddSet: () => void
}

function ExerciseCard({
  we,
  ex,
  previous,
  showRpe,
  supersetPos,
  restSec,
  onOpenExercise,
  onMenu,
  onCell,
  onToggle,
  onSetMenu,
  onAddSet,
}: CardProps) {
  const fields = FIELDS[ex.type]
  const cols = `36px minmax(0,1fr) ${fields.map(() => '72px').join(' ')} 44px`
  let workingIndex = 0

  return (
    <section className={`ex-card${supersetPos ? ` ex-card--ss ex-card--ss-${supersetPos}` : ''}`}>
      <div className="ex-card__head">
        <button className="ex-card__title" onClick={onOpenExercise}>
          {ex.name}
        </button>
        <button className="icon-btn" aria-label="Optionen" onClick={onMenu}>
          <Ellipsis size={22} />
        </button>
      </div>
      <div className="ex-card__meta">
        {supersetPos && <span className="badge badge--accent">Supersatz</span>}
        <span>Pause {formatRest(restSec)}</span>
      </div>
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
          <div
            key={set.id}
            className={`set-grid set-row${set.done ? ' set-row--done' : ''}`}
            style={{ gridTemplateColumns: cols }}
          >
            <button className={`set-badge set-badge--${set.kind}`} onClick={() => onSetMenu(set)}>
              {label}
              {showRpe && set.rpe !== undefined && <sup>{String(set.rpe).replace('.', ',')}</sup>}
            </button>
            <span className="set-prev">{prev ? formatSet(ex.type, prev) : '–'}</span>
            {fields.map((f, fi) => {
              const own = set[f.key]
              const ph = prev?.[f.key] ?? (i > 0 ? lastValue(we.sets, i, f) : undefined)
              return (
                <button key={f.key} className="set-cell" onClick={() => onCell(set, fi)}>
                  {own !== undefined ? (
                    formatField(f.key, own)
                  ) : (
                    <span className="set-cell__ph">{ph !== undefined ? formatField(f.key, ph) : '–'}</span>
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
