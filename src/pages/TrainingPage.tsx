import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, ChevronRight, ClipboardList, Play, Plus, Sparkles } from 'lucide-react'
import { GameCard } from '../components/Game'
import { useGame } from '../lib/gamification'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { EmptyState, LargeTitle, Section } from '../components/ui'
import { db } from '../db/db'
import { createRoutine, getNextRoutine, useRoutines } from '../db/routines'
import { useStartWorkout } from '../components/StartWorkout'
import { useSettings } from '../db/settings'
import type { Routine } from '../db/types'
import { useActiveWorkout } from '../db/workouts'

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
  const game = useGame()

  const starter = useStartWorkout()
  const startEmpty = () => starter.start()
  const start = (r: Routine) => starter.start(r.id)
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

      {game && game.workouts > 0 && (
        <Section>
          <GameCard g={game} onClick={() => navigate('/stats')} />
        </Section>
      )}

      {active && (
        <Section>
          <button className="btn btn--primary btn--block" onClick={() => navigate('/workout')}>
            <Play size={20} fill="currentColor" />
            {active.name} fortsetzen
          </button>
        </Section>
      )}
      {next && next.exercises.length > 0 && (
        <Section title="Als Nächstes">
          <div className="next-card">
            <div className="next-card__name">{next.name}</div>
            <div className="next-card__sub">{summary(next)}</div>
            <button className={`btn btn--block${active ? '' : ' btn--primary'}`} onClick={() => start(next)}>
              <Play size={20} fill="currentColor" /> {next.name} starten
            </button>
          </div>
        </Section>
      )}
      <Section>
        <button className={`btn btn--block${next || active ? '' : ' btn--primary'}`} onClick={startEmpty}>
          <Play size={18} fill="currentColor" /> Freies Training starten
        </button>
      </Section>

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
            <EmptyState icon={<ClipboardList />} title="Noch keine Pläne" text="Wähle einen bewährten Plan aus der Bibliothek oder stell dir deinen eigenen zusammen.">
              <div className="stack">
                <button className="btn btn--primary" onClick={() => navigate('/programs')}>
                  <BookOpen size={18} /> Planbibliothek öffnen
                </button>
                <button className="btn" onClick={newPlan}>
                  <Plus size={18} /> Eigenen Plan anlegen
                </button>
              </div>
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
                      {next?.id === r.id && <span className="badge badge--accent" style={{ marginLeft: 8 }}>Als Nächstes</span>}
                    </div>
                    <div className="row__sub">
                      {r.exercises.length} Übungen{last ? ` · zuletzt ${lastDateFmt.format(last)}` : ''}
                      {r.exercises.length ? ` · ${summary(r)}` : ''}
                    </div>
                  </button>
                  {r.exercises.length > 0 && (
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

      {routines && routines.length > 0 && (
        <button className="card onb-card" onClick={() => navigate('/programs')}>
          <BookOpen size={22} />
          <div style={{ flex: 1, textAlign: 'left' }}>
            <div style={{ fontWeight: 700 }}>Planbibliothek</div>
            <div className="hint" style={{ fontSize: 14 }}>Bewährte Pläne wie 5×5, Push/Pull/Beine oder Ganzkörper</div>
          </div>
          <ChevronRight size={20} />
        </button>
      )}
      {starter.element}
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
