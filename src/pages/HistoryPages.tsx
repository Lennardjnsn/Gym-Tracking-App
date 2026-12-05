import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, Target, Trash2, TrendingUp, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ConfirmSheet, EmptyState, LargeTitle, Row, Section, TopBar } from '../components/ui'
import { useToast } from '../components/toast'
import { db } from '../db/db'
import type { Exercise, Workout } from '../db/types'
import type { Comparison } from '../lib/progression'
import { deleteWorkout, getCompletedWorkouts, type PersonalRecord } from '../db/workouts'
import { describeRoutineDiff, updateRoutineFromWorkout } from '../db/routines'
import { workoutTotals } from '../lib/calc'
import { formatSet } from '../lib/fields'
import { formatDuration, formatNumber } from '../lib/format'
import { useWorkoutReward } from '../lib/gamification'
import { workoutKcal } from '../lib/nutrition'
import { compareWithPrevious, loadSessions, nextTarget, smartTarget } from '../lib/progression'
import { useSettings } from '../db/settings'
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
  const settings = useSettings()
  const comparison = useLiveQuery(
    async () => (workout && exercises.size ? compareWithPrevious(workout, exercises) : []),
    [workout, exercises],
  )

  if (workout === undefined) return null
  if (workout === null)
    return (
      <main className="screen screen--no-tabbar">
        <TopBar back="Verlauf" backTo="/history" />
        <EmptyState icon={<Trash2 />} title="Training nicht gefunden" text="Es wurde gelöscht." />
      </main>
    )

  const t = workoutTotals(workout, exercises)
  const kcal = workoutKcal(workout, exercises, settings.profile?.bodyWeightKg ?? 75)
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

      <div className="tiles tiles--2">
        <Tile value={formatDuration(t.durationSec)} label="Dauer" />
        <Tile value={String(t.sets)} label="Sätze" />
        <Tile value={t.volumeKg ? formatVolume(t.volumeKg) : '–'} label="Volumen" />
        <Tile value={kcal >= 5 ? `≈ ${formatNumber(kcal)}` : "–"} label="kcal verbrannt" />
      </div>

      <SessionComparison comparison={comparison ?? []} names={exercises} />
      <NextGoals workout={workout} exercises={exercises} increment={settings.defaultWeightIncrementKg} />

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

function SessionComparison({ comparison, names }: { comparison: Comparison[]; names: Map<string, Exercise> }) {
  const withPrev = comparison.filter((c) => c.prev !== undefined)
  if (!withPrev.length) return null
  const better = withPrev.filter((c) => (c.delta ?? 0) > 0.005).length
  return (
    <Section title="Vergleich zum letzten Mal">
      <div className="card cmp">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="nudge__icon">
            <TrendingUp size={18} />
          </span>
          <div>
            <b style={{ fontSize: 16 }}>
              {better === 0 ? 'Solide gehalten' : `Besser in ${better} von ${withPrev.length} ${withPrev.length === 1 ? 'Übung' : 'Übungen'}`}
            </b>
            <div className="hint" style={{ fontSize: 13 }}>
              {better === withPrev.length ? 'Jede Übung gesteigert – stark!' : 'Grau = letztes Mal, grün = heute'}
            </div>
          </div>
        </div>
        {withPrev.map((c) => {
          const max = Math.max(c.now, c.prev ?? 0) || 1
          const d = c.delta ?? 0
          return (
            <div key={c.exerciseId} className="cmp__ex">
              <div className="cmp__title">
                <span>{names.get(c.exerciseId)?.name}</span>
                <span className={`cmp__delta${d > 0.005 ? ' up' : d < -0.005 ? ' down' : ''}`}>
                  {d > 0.005 ? '▲' : d < -0.005 ? '▼' : '='} {formatNumber(Math.round(Math.abs(d) * 1000) / 10)} %
                </span>
              </div>
              <div className="cmp__bar">
                <span>Zuletzt</span>
                <div>
                  <i style={{ width: `${((c.prev ?? 0) / max) * 100}%` }} />
                </div>
                <b>{c.format(c.prev ?? 0)}</b>
              </div>
              <div className="cmp__bar now">
                <span>Heute</span>
                <div>
                  <i style={{ width: `${(c.now / max) * 100}%` }} />
                </div>
                <b>{c.format(c.now)}</b>
              </div>
              <div className="hint" style={{ fontSize: 12 }}>
                {c.label} · Bester Satz {c.bestNow}
                {c.bestPrev ? ` (zuletzt ${c.bestPrev})` : ''}
              </div>
            </div>
          )
        })}
      </div>
    </Section>
  )
}

function NextGoals({ workout, exercises, increment }: { workout: Workout; exercises: Map<string, Exercise>; increment: number }) {
  const sessions = useLiveQuery(() => loadSessions(workout.exerciseIds, { before: workout.startedAt }), [workout.id, workout.exerciseIds.join(',')])
  const goals = workout.exercises
    .map((we) => {
      const ex = exercises.get(we.exerciseId)
      if (!ex) return null
      const hist = sessions?.get(we.exerciseId)
      // the coach looks at the whole history; plain double progression as fallback
      const t = hist?.length && hist[0].t === workout.startedAt ? smartTarget(ex.type, hist, we.repMin, we.repMax, increment, workout.startedAt + 2 * 86400000) : nextTarget(ex.type, we.sets, we.repMin, we.repMax, increment)
      return t ? { id: we.id, name: ex.name, t } : null
    })
    .filter((g) => g !== null)
  if (!goals.length) return null
  return (
    <Section title="Ziele fürs nächste Mal" footer="Doppelte Progression: erst Wiederholungen bis zum oberen Ziel steigern, dann Gewicht erhöhen. Im nächsten Training siehst du das Ziel direkt bei der Übung.">
      <div className="card">
        {goals.map((g) => (
          <div key={g.id} className="next-goal">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {g.t.heavier ? <TrendingUp size={15} color="var(--accent)" /> : <Target size={15} color="var(--text-3)" />}
              {g.name}
            </span>
            <b>{g.t.text}</b>
          </div>
        ))}
        {goals.filter((g) => g.t.reason).map((g) => (
          <p key={`why-${g.id}`} className="hint" style={{ margin: '6px 0 0', fontSize: 13 }}>
            💡 {g.name}: {g.t.reason}
          </p>
        ))}
      </div>
    </Section>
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
