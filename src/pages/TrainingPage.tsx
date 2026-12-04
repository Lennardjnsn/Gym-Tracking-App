import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, ClipboardList, Play, Plus, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { EmptyState, LargeTitle, Section } from '../components/ui'
import { db } from '../db/db'
import { createRoutine, getNextRoutine, startRoutine, useRoutines } from '../db/routines'
import { useSettings } from '../db/settings'
import type { Routine } from '../db/types'
import { startWorkout, useActiveWorkout } from '../db/workouts'

const lastDateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' })

export function TrainingPage() {
  const navigate = useNavigate()
  const settings = useSettings()
  const active = useActiveWorkout()
  const routines = useRoutines()
  const next = useLiveQuery(getNextRoutine, [routines?.length])
  const exList = useLiveQuery(() => db.exercises.toArray(), [])
  const names = useMemo(() => new Map((exList ?? []).map((e) => [e.id, e.name])), [exList])
  const lastByRoutine = useLiveQuery(async () => {
    const map = new Map<string, number>()
    const ws = await db.workouts.orderBy('startedAt').toArray()
    for (const w of ws) if (w.routineId && w.endedAt) map.set(w.routineId, w.startedAt)
    return map
  }, [])
  const settingsLoaded = useLiveQuery(() => db.settings.get('app'), [])

  const startEmpty = async () => {
    await startWorkout()
    navigate('/workout')
  }
  const start = async (r: Routine) => {
    await startRoutine(r.id)
    navigate('/workout')
  }
  const newPlan = async () => {
    const id = await createRoutine('Neuer Plan')
    navigate(`/routines/${id}`)
  }

  const summary = (r: Routine) =>
    r.exercises
      .map((e) => names.get(e.exerciseId))
      .filter(Boolean)
      .join(', ')

  return (
    <main className="screen">
      <LargeTitle title="Training" />

      {settingsLoaded && !settings.onboarded && (
        <button className="card onb-card" onClick={() => navigate('/onboarding')}>
          <Sparkles size={24} />
          <div style={{ flex: 1, textAlign: 'left' }}>
            <div style={{ fontWeight: 700 }}>Setlist auf dich einstellen</div>
            <div className="hint" style={{ fontSize: 14 }}>
              6 Fragen → passende Vorgaben und ein Trainingsplan für dich
            </div>
          </div>
          <ChevronRight size={20} />
        </button>
      )}

      {active ? (
        <Section>
          <button className="btn btn--primary btn--block" onClick={() => navigate('/workout')}>
            <Play size={20} fill="currentColor" />
            {active.name} fortsetzen
          </button>
        </Section>
      ) : (
        <>
          {next && next.exercises.length > 0 && (
            <Section title="Als Nächstes">
              <div className="next-card">
                <div className="next-card__name">{next.name}</div>
                <div className="next-card__sub">{summary(next)}</div>
                <button className="btn btn--primary btn--block" onClick={() => start(next)}>
                  <Play size={20} fill="currentColor" /> {next.name} starten
                </button>
              </div>
            </Section>
          )}
          <Section>
            <button className={`btn btn--block${next ? '' : ' btn--primary'}`} onClick={startEmpty} disabled={active === undefined}>
              <Play size={18} fill="currentColor" /> Freies Training starten
            </button>
          </Section>
        </>
      )}

      <Section
        title="Meine Pläne"
        aside={
          <button className="section__action" onClick={newPlan}>
            <Plus size={16} /> Neu
          </button>
        }
      >
        {routines && routines.length === 0 ? (
          <div className="card">
            <EmptyState icon={<ClipboardList />} title="Noch keine Pläne" text="Lege Pläne wie Push, Pull oder Beine an und starte sie mit einem Tipp.">
              <button className="btn btn--primary" onClick={newPlan}>
                <Plus size={18} /> Plan anlegen
              </button>
            </EmptyState>
          </div>
        ) : (
          <div className="list">
            {routines?.map((r) => {
              const last = lastByRoutine?.get(r.id)
              return (
                <div key={r.id} className="row">
                  <button className="row__main" style={{ textAlign: 'left' }} onClick={() => navigate(`/routines/${r.id}`)}>
                    <div className="row__title" style={{ fontWeight: 600 }}>
                      {r.name}
                      {next?.id === r.id && !active && <span className="badge badge--accent" style={{ marginLeft: 8 }}>Als Nächstes</span>}
                    </div>
                    <div className="row__sub">
                      {r.exercises.length} Übungen{last ? ` · zuletzt ${lastDateFmt.format(last)}` : ''}
                      {r.exercises.length ? ` · ${summary(r)}` : ''}
                    </div>
                  </button>
                  {!active && r.exercises.length > 0 && (
                    <button className="icon-btn icon-btn--filled" aria-label={`${r.name} starten`} onClick={() => start(r)}>
                      <Play size={18} fill="currentColor" />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Section>
    </main>
  )
}

/** Small "workout running" banner above the tab bar. */
export function ActiveWorkoutBanner() {
  const navigate = useNavigate()
  const active = useActiveWorkout()
  if (!active) return null
  return (
    <button className="active-banner" onClick={() => navigate('/workout')}>
      <Play size={18} fill="currentColor" />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{active.name} läuft</span>
      <span className="active-banner__time">Fortsetzen ›</span>
    </button>
  )
}
