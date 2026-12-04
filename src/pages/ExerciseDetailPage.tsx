import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, ChartColumn, Merge, Star, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ProgressChart } from '../components/ProgressChart'
import { buildSeries, type Metric, METRICS, metricsFor } from '../lib/progress'
import { Segmented } from '../components/ui'
import { useNavigate, useParams } from 'react-router-dom'
import { ExerciseList } from '../components/ExerciseList'
import { type ConfirmOptions, ConfirmSheet, EmptyState, Row, Section, Sheet, TopBar } from '../components/ui'
import { useToast } from '../components/toast'
import { db } from '../db/db'
import { deleteExercise, getUsage, mergeExercises, toggleFavorite, updateExercise } from '../db/exercises'
import { useSettings } from '../db/settings'
import type { Exercise } from '../db/types'
import { formatDuration, formatKg, formatNumber, formatRest } from '../lib/format'
import { getExerciseHistory } from '../db/workouts'
import { bestOf } from '../lib/calc'
import { formatSet } from '../lib/fields'
import { EQUIPMENT_LABELS, MUSCLE_LABELS, TYPE_LABELS } from '../lib/labels'

type Pending = { options: ConfirmOptions; run: () => Promise<void> }

export function ExerciseDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const settings = useSettings()
  // `null` = loaded but not found, `undefined` = still loading
  const exercise = useLiveQuery(async () => (await db.exercises.get(id)) ?? null, [id])
  const usage = useLiveQuery(() => getUsage(id), [id])
  const [pending, setPending] = useState<Pending | null>(null)
  const [mergeOpen, setMergeOpen] = useState(false)

  if (exercise === undefined) return null
  if (exercise === null) {
    return (
      <main className="screen screen--no-tabbar">
        <TopBar back="Übungen" backTo="/exercises" />
        <EmptyState icon={<Trash2 />} title="Übung nicht gefunden" text="Sie wurde gelöscht oder zusammengeführt." />
      </main>
    )
  }

  const used = !!usage && (usage.workouts > 0 || usage.routines > 0)

  const askArchive = () =>
    setPending({
      options: exercise.archived
        ? { title: 'Übung wiederherstellen?', confirmLabel: 'Wiederherstellen' }
        : {
            title: `„${exercise.name}“ archivieren?`,
            message: 'Die Übung wird bei der Auswahl ausgeblendet. Dein Verlauf bleibt erhalten.',
            confirmLabel: 'Archivieren',
          },
      run: async () => {
        await updateExercise(exercise.id, { archived: !exercise.archived })
        toast(exercise.archived ? 'Wiederhergestellt' : 'Archiviert')
      },
    })

  const askDelete = () =>
    setPending({
      options: {
        title: `„${exercise.name}“ löschen?`,
        message: 'Das kann nicht rückgängig gemacht werden.',
        confirmLabel: 'Löschen',
        destructive: true,
      },
      run: async () => {
        await deleteExercise(exercise.id)
        toast('Gelöscht')
        navigate('/exercises', { replace: true })
      },
    })

  const askMerge = (target: Exercise) => {
    setMergeOpen(false)
    setPending({
      options: {
        title: `In „${target.name}“ zusammenführen?`,
        message: `Alle Trainings und Pläne mit „${exercise.name}“ werden „${target.name}“ zugeordnet. „${exercise.name}“ wird danach entfernt.`,
        confirmLabel: 'Zusammenführen',
        destructive: true,
      },
      run: async () => {
        await mergeExercises(exercise.id, target.id)
        toast('Zusammengeführt')
        navigate(`/exercises/${target.id}`, { replace: true })
      },
    })
  }

  const weightBased = exercise.type !== 'duration' && exercise.type !== 'distance_duration' && exercise.type !== 'activity'

  return (
    <main className="screen screen--no-tabbar">
      <TopBar
        back="Übungen"
        right={
          <button className="topbar__btn" onClick={() => navigate(`/exercises/${exercise.id}/edit`)}>
            Bearbeiten
          </button>
        }
      />

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, margin: '4px 0 20px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15 }}>
            {exercise.name}
          </h1>
          <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="badge badge--accent">{MUSCLE_LABELS[exercise.primaryMuscle]}</span>
            <span className="badge">{EQUIPMENT_LABELS[exercise.equipment]}</span>
            {exercise.archived && <span className="badge">Archiviert</span>}
          </div>
        </div>
        <button
          className="icon-btn icon-btn--filled"
          aria-label={exercise.favorite ? 'Aus Favoriten entfernen' : 'Zu Favoriten'}
          aria-pressed={exercise.favorite}
          onClick={() => toggleFavorite(exercise)}
        >
          <Star size={20} fill={exercise.favorite ? 'currentColor' : 'none'} />
        </button>
      </div>

      <ExerciseHistory exercise={exercise} />

      <Section title="Details">
        <div className="list">
          <Row title="Erfassung" value={TYPE_LABELS[exercise.type]} />
          {exercise.secondaryMuscles.length > 0 && (
            <Row title="Weitere Muskeln" sub={exercise.secondaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', ')} />
          )}
          {weightBased && (
            <Row
              title="Gewichtsschritte"
              value={formatKg(exercise.weightIncrementKg ?? settings.defaultWeightIncrementKg)}
            />
          )}
          <Row title="Pause" value={formatRest(exercise.restSec ?? settings.defaultRestSec)} />
          {exercise.notes && <Row title="Notizen" sub={<span style={{ whiteSpace: 'pre-wrap' }}>{exercise.notes}</span>} />}
        </div>
      </Section>

      <Section
        title="Verwalten"
        footer={
          used
            ? `${usageText(usage!.workouts, usage!.routines)} – darum nur archivierbar, nicht löschbar.`
            : undefined
        }
      >
        <div className="list">
          <Row
            leading={<Merge size={20} />}
            title="Mit anderer Übung zusammenführen"
            variant="accent"
            onClick={() => setMergeOpen(true)}
          />
          <Row
            leading={exercise.archived ? <ArchiveRestore size={20} /> : <Archive size={20} />}
            title={exercise.archived ? 'Wiederherstellen' : 'Archivieren'}
            variant="accent"
            onClick={askArchive}
          />
          {!used && <Row leading={<Trash2 size={20} />} title="Löschen" variant="danger" onClick={askDelete} />}
        </div>
      </Section>

      <Sheet open={mergeOpen} onClose={() => setMergeOpen(false)} title="Zusammenführen mit …">
        <p className="hint" style={{ margin: '0 4px 12px' }}>
          Wähle die Übung, die bleiben soll. „{exercise.name}“ geht darin auf.
        </p>
        <ExerciseList excludeIds={[exercise.id]} onSelect={askMerge} />
      </Sheet>

      <ConfirmSheet
        options={pending?.options ?? null}
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          const p = pending
          setPending(null)
          try {
            await p?.run()
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Fehler')
          }
        }}
      />
    </main>
  )
}

function usageText(workouts: number, routines: number): string {
  const parts: string[] = []
  if (workouts) parts.push(`${workouts} ${workouts === 1 ? 'Training' : 'Trainings'}`)
  if (routines) parts.push(`${routines} ${routines === 1 ? 'Plan' : 'Plänen'}`)
  return `Verwendet in ${parts.join(' und ')}`
}

const histDate = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: '2-digit' })

function ExerciseHistory({ exercise }: { exercise: Exercise }) {
  const navigate = useNavigate()
  const history = useLiveQuery(() => getExerciseHistory(exercise.id), [exercise.id])
  if (!history) return null
  if (history.length === 0) {
    return (
      <Section title="Verlauf">
        <div className="card">
          <EmptyState
            icon={<ChartColumn />}
            title="Noch keine Daten"
            text="Sobald du diese Übung trainierst, siehst du hier Rekorde und deine letzten Einheiten."
          />
        </div>
      </Section>
    )
  }
  const best = bestOf(history.flatMap((h) => h.sets))
  const tiles: { value: string; label: string }[] = []
  if (exercise.type === 'weight_reps' || exercise.type === 'weight_duration') tiles.push({ value: formatKg(best.maxWeight), label: 'Max. Gewicht' })
  if (exercise.type === 'weight_reps') tiles.push({ value: formatKg(Math.round(best.best1RM * 10) / 10), label: 'Geschätztes 1RM' })
  if (exercise.type === 'bodyweight_reps' || exercise.type === 'assisted_bodyweight') tiles.push({ value: String(best.maxReps), label: 'Max. Wdh.' })
  if (best.maxDuration > 0) tiles.push({ value: formatDuration(best.maxDuration), label: 'Längste Zeit' })
  tiles.push({ value: formatNumber(history.length), label: history.length === 1 ? 'Einheit' : 'Einheiten' })

  return (
    <>
      <ProgressSection exercise={exercise} history={history} />
      <div className="tiles">
        {tiles.slice(0, 3).map((t) => (
          <div key={t.label} className="tile">
            <div className="tile__value">{t.value}</div>
            <div className="tile__label">{t.label}</div>
          </div>
        ))}
      </div>
      <Section title="Letzte Einheiten">
        <div className="list">
          {history.slice(0, 8).map((h) => (
            <Row
              key={h.workout.id}
              title={histDate.format(h.workout.startedAt)}
              sub={h.sets.filter((s) => s.kind !== 'warmup').map((s) => formatSet(exercise.type, s)).join('  ·  ')}
              chevron
              onClick={() => navigate(`/history/${h.workout.id}`)}
            />
          ))}
        </div>
      </Section>
    </>
  )
}

const RANGES = [
  { id: '3m', label: '3 M', days: 92 },
  { id: '6m', label: '6 M', days: 183 },
  { id: '1y', label: '1 J', days: 366 },
  { id: 'all', label: 'Alle', days: Infinity },
] as const
type RangeId = (typeof RANGES)[number]['id']

function ProgressSection({
  exercise,
  history,
}: {
  exercise: Exercise
  history: Awaited<ReturnType<typeof getExerciseHistory>>
}) {
  const options = metricsFor(exercise.type)
  const [metric, setMetric] = useState<Metric>(options[0])
  const [range, setRange] = useState<RangeId>('all')
  const m = options.includes(metric) ? metric : options[0]
  const all = useMemo(() => buildSeries(exercise, history, m), [exercise, history, m])
  const days = RANGES.find((r) => r.id === range)!.days
  const points = all.filter((p) => p.t >= Date.now() - days * 86400000)

  return (
    <Section title="Fortschritt">
      <div className="card" style={{ padding: 12 }}>
        {options.length > 1 && (
          <div style={{ marginBottom: 12 }}>
            <Segmented value={m} onChange={setMetric} options={options.map((o) => ({ value: o, label: METRICS[o].label.replace(' (geschätzt)', '') }))} />
          </div>
        )}
        {points.length > 0 ? (
          <ProgressChart points={points} metric={METRICS[m]} />
        ) : (
          <p className="hint" style={{ textAlign: 'center', padding: '40px 0' }}>
            Keine Einheiten in diesem Zeitraum.
          </p>
        )}
        {all.length > 1 && (
          <div className="chips" style={{ margin: '10px 0 0', padding: 0, justifyContent: 'center' }}>
            {RANGES.map((r) => (
              <button key={r.id} className={`chip${range === r.id ? ' active' : ''}`} style={{ height: 28 }} onClick={() => setRange(r.id)}>
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </Section>
  )
}
