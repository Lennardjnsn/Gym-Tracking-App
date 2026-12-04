import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, Trash2, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ConfirmSheet, EmptyState, LargeTitle, Row, Section, TopBar } from '../components/ui'
import { useToast } from '../components/toast'
import { db } from '../db/db'
import type { Exercise } from '../db/types'
import { deleteWorkout, getCompletedWorkouts, type PersonalRecord } from '../db/workouts'
import { describeRoutineDiff, updateRoutineFromWorkout } from '../db/routines'
import { workoutTotals } from '../lib/calc'
import { formatSet } from '../lib/fields'
import { formatDuration, formatNumber } from '../lib/format'
import { useWorkoutReward } from '../lib/gamification'
import { badgeIcon } from '../components/Game'

function useExerciseMap() {
  const list = useLiveQuery(() => db.exercises.toArray(), [])
  return useMemo(() => new Map((list ?? []).map((e) => [e.id, e])), [list])
}

const dateFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
const longDateFmt = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const monthFmt = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' })

function formatVolume(kg: number) {
  return kg >= 1000 ? `${formatNumber(Math.round(kg / 100) / 10)} t` : `${formatNumber(Math.round(kg))} kg`
}

export function HistoryPage() {
  const navigate = useNavigate()
  const workouts = useLiveQuery(getCompletedWorkouts, [])
  const exercises = useExerciseMap()

  if (!workouts) return null

  const months = new Map<string, typeof workouts>()
  for (const w of workouts) {
    const key = monthFmt.format(w.startedAt)
    months.set(key, [...(months.get(key) ?? []), w])
  }

  return (
    <main className="screen">
      <LargeTitle title="Verlauf" />
      {workouts.length === 0 && (
        <EmptyState
          icon={<CalendarDays />}
          title="Noch keine Trainings"
          text="Jedes abgeschlossene Training landet hier mit allen Sätzen. Kalender und Auswertungen folgen."
        />
      )}
      {[...months].map(([month, list]) => (
        <Section key={month} title={month} aside={<span>{list.length}</span>}>
          <div className="list">
            {list.map((w) => {
              const t = workoutTotals(w, exercises)
              const names = w.exercises
                .map((e) => exercises.get(e.exerciseId)?.name)
                .filter(Boolean)
                .join(', ')
              return (
                <Row
                  key={w.id}
                  title={
                    <>
                      {w.name} <span className="hint">· {dateFmt.format(w.startedAt)}</span>
                    </>
                  }
                  sub={`${formatDuration(t.durationSec)} · ${t.sets} Sätze${t.volumeKg ? ` · ${formatVolume(t.volumeKg)}` : ''} · ${names}`}
                  chevron
                  onClick={() => navigate(`/history/${w.id}`)}
                />
              )
            })}
          </div>
        </Section>
      ))}
    </main>
  )
}

const RECORD_TEXT: Record<PersonalRecord['kind'], (r: PersonalRecord) => string> = {
  weight: (r) => `Schwerstes Gewicht: ${formatNumber(r.value)} kg (vorher ${formatNumber(r.previous)} kg)`,
  '1rm': (r) => `Geschätztes 1RM: ${formatNumber(Math.round(r.value * 10) / 10)} kg (vorher ${formatNumber(Math.round(r.previous * 10) / 10)} kg)`,
  reps: (r) => `Meiste Wiederholungen: ${r.value} (vorher ${r.previous})`,
  duration: (r) => `Längste Zeit: ${formatDuration(r.value)} (vorher ${formatDuration(r.previous)})`,
}

export function WorkoutDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const location = useLocation()
  const state = location.state as { justFinished?: boolean; records?: PersonalRecord[]; askUpdatePlan?: boolean } | null
  const [planAnswered, setPlanAnswered] = useState(false)
  const planDiff = useLiveQuery(() => (state?.askUpdatePlan ? describeRoutineDiff(id) : Promise.resolve([])), [id, state?.askUpdatePlan])
  const workout = useLiveQuery(async () => (await db.workouts.get(id)) ?? null, [id])
  const exercises = useExerciseMap()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const reward = useWorkoutReward(state?.justFinished ? id : undefined)

  if (workout === undefined) return null
  if (workout === null)
    return (
      <main className="screen screen--no-tabbar">
        <TopBar back="Verlauf" backTo="/history" />
        <EmptyState icon={<Trash2 />} title="Training nicht gefunden" text="Es wurde gelöscht." />
      </main>
    )

  const t = workoutTotals(workout, exercises)
  const records = state?.records ?? []

  return (
    <main className="screen screen--no-tabbar">
      <TopBar
        back={state?.justFinished ? undefined : 'Verlauf'}
        left={
          state?.justFinished ? (
            <button className="topbar__btn" onClick={() => navigate('/training', { replace: true })}>
              Schließen
            </button>
          ) : undefined
        }
        right={
          <button className="topbar__btn" onClick={() => navigate(`/history/${workout.id}/edit`)}>
            Bearbeiten
          </button>
        }
      />

      {state?.justFinished && (
        <div style={{ textAlign: 'center', margin: '8px 0 20px' }}>
          <div style={{ fontSize: 44 }}>💪</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>Starkes Training!</div>
          <div className="hint" style={{ fontSize: 15 }}>
            Gespeichert. Dein {countOrdinal(workout.startedAt)}
          </div>
          {reward && reward.xp > 0 && (
            <div className="reward">
              <div className="reward__xp">+{formatNumber(reward.xp)} XP</div>
              {reward.weekGoalReached && <div className="reward__line">Wochenziel erreicht!</div>}
              {reward.levelUp && (
                <div className="reward__line">
                  Level {reward.after.level} erreicht · {reward.after.levelTitle}
                </div>
              )}
              {reward.newBadges.map((b) => (
                <div key={b.id} className="reward__badge">
                  <span className="badge-tile__icon">{badgeIcon(b.icon, 18)}</span>
                  <span>
                    <b>{b.title}</b> · {b.text}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <h1 style={{ margin: '0 0 2px', fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>{workout.name}</h1>
      <p className="hint" style={{ margin: '0 0 16px', fontSize: 14 }}>
        {longDateFmt.format(workout.startedAt)} Uhr
      </p>

      <div className="tiles">
        <Tile value={formatDuration(t.durationSec)} label="Dauer" />
        <Tile value={String(t.sets)} label="Sätze" />
        <Tile value={t.volumeKg ? formatVolume(t.volumeKg) : '–'} label="Volumen" />
      </div>

      {state?.askUpdatePlan && !planAnswered && !!planDiff?.length && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div style={{ fontWeight: 700 }}>Plan „{workout.name}“ aktualisieren?</div>
          <div className="hint" style={{ fontSize: 14, margin: '4px 0 12px' }}>
            Du bist vom Plan abgewichen. Sollen diese Änderungen für die nächsten Male übernommen werden?
          </div>
          <ul className="diff-list">
            {planDiff.slice(0, 8).map((d) => (
              <li key={d}>{d}</li>
            ))}
            {planDiff.length > 8 && <li>… und {planDiff.length - 8} weitere</li>}
          </ul>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn--sm" style={{ flex: 1 }} onClick={() => setPlanAnswered(true)}>
              Nein
            </button>
            <button
              className="btn btn--primary btn--sm"
              style={{ flex: 1 }}
              onClick={async () => {
                await updateRoutineFromWorkout(workout.id)
                setPlanAnswered(true)
                toast('Plan aktualisiert')
              }}
            >
              Plan aktualisieren
            </button>
          </div>
        </div>
      )}

      {records.length > 0 && (
        <div className="records">
          <div className="records__title">
            <Trophy size={20} /> {records.length === 1 ? 'Neuer Rekord!' : `${records.length} neue Rekorde!`}
          </div>
          <ul>
            {records.map((r, i) => (
              <li key={i}>
                <strong>{exercises.get(r.exerciseId)?.name}</strong>
                <br />
                <span className="hint" style={{ fontSize: 14 }}>
                  {RECORD_TEXT[r.kind](r)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {workout.exercises.map((we) => {
        const ex: Exercise | undefined = exercises.get(we.exerciseId)
        if (!ex) return null
        let n = 0
        return (
          <Section
            key={we.id}
            title={
              <button style={{ textTransform: 'none', letterSpacing: 0, fontSize: 16, color: 'var(--accent)', fontWeight: 700 }} onClick={() => navigate(`/exercises/${ex.id}`)}>
                {ex.name}
              </button>
            }
            footer={we.notes}
          >
            <div className="list">
              {we.sets.map((s) => (
                <Row
                  key={s.id}
                  leading={
                    <span className={`set-badge set-badge--${s.kind}`}>
                      {s.kind === 'warmup' ? 'W' : s.kind === 'drop' ? 'D' : s.kind === 'failure' ? 'F' : ++n}
                    </span>
                  }
                  title={formatSet(ex.type, s)}
                  value={s.rpe !== undefined ? `RPE ${String(s.rpe).replace('.', ',')}` : undefined}
                />
              ))}
            </div>
          </Section>
        )
      })}

      {workout.notes && (
        <Section title="Notiz">
          <div className="card" style={{ whiteSpace: 'pre-wrap' }}>
            {workout.notes}
          </div>
        </Section>
      )}

      <Section>
        <div className="list">
          <Row leading={<Trash2 size={20} />} title="Training löschen" variant="danger" onClick={() => setConfirmDelete(true)} />
        </div>
      </Section>

      <ConfirmSheet
        options={
          confirmDelete
            ? { title: 'Training löschen?', message: 'Das kann nicht rückgängig gemacht werden.', confirmLabel: 'Löschen', destructive: true }
            : null
        }
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false)
          await deleteWorkout(workout.id)
          toast('Training gelöscht')
          navigate('/history', { replace: true })
        }}
      />
    </main>
  )
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="tile">
      <div className="tile__value">{value}</div>
      <div className="tile__label">{label}</div>
    </div>
  )
}

function countOrdinal(startedAt: number) {
  return <WorkoutNumber startedAt={startedAt} />
}

function WorkoutNumber({ startedAt }: { startedAt: number }) {
  const n = useLiveQuery(
    () => db.workouts.where('startedAt').belowOrEqual(startedAt).filter((w) => !!w.endedAt).count(),
    [startedAt],
  )
  return <>{n ? `${n}. Training.` : ''}</>
}
