import { useLiveQuery } from 'dexie-react-hooks'
import { Apple, BookOpen, Scale, CalendarCheck, ChevronRight, Library, ClipboardList, Play, Plus, Sparkles } from 'lucide-react'
import { localDate, useWeightEntries } from '../db/body'
import { useWeightPad } from './StatsPage'
import { formatKg } from '../lib/format'
import { useDayLog } from '../db/food'
import { sumNutrients } from '../lib/nutrition'
import { formatNumber } from '../lib/format'
import { useDayContext } from './NutritionPages'
import { GameCard } from '../components/Game'
import { useGame } from '../lib/gamification'
import { CoachBox, useCoach } from '../components/Coach'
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
  const coach = useCoach()
  // nudges below already cover "today is training day" and food left – avoid saying it twice
  const coachTips = (coach?.insights ?? []).filter((i) => i.id !== 'first' && !i.id.startsWith('goal-') && i.area !== 'ernaehrung').slice(0, 2)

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
      <LargeTitle
        title="Training"
        action={
          <button className="title-chip" onClick={() => navigate('/exercises')}>
            <Library size={18} /> Übungen
          </button>
        }
      />

      {settingsLoaded && !settings.onboarded && (
        <button className="card onb-card" onClick={() => navigate('/onboarding')}>
          <Sparkles size={24} />
          <div style={{ flex: 1, textAlign: 'left' }}>
            <div style={{ fontWeight: 700 }}>Plates auf dich einstellen</div>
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

      {coachTips.length > 0 && !active && (
        <Section>
          <CoachBox insights={coachTips} />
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
        <Section title={settings.reminders?.trainingDays.includes((new Date().getDay() + 6) % 7) ? `Heute dran · ${settings.reminders.trainingTime} Uhr` : 'Als Nächstes'}>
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

      {settings.onboarded && !active && <TodayNudges next={next ?? undefined} hideTraining={!!next?.exercises.length} onStart={(r) => (r ? start(r) : startEmpty())} />}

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

/** Small, actionable reminders for today: training day + what's left to eat. */
function TodayNudges({ next, hideTraining, onStart }: { next?: Routine; hideTraining?: boolean; onStart: (r?: Routine) => void }) {
  const navigate = useNavigate()
  const today = localDate()
  const { settings, targets, data } = useDayContext(today)
  const log = useDayLog(today)
  const weights = useWeightEntries()
  const pad = useWeightPad()
  if (!data || !log) return null
  const weekday = (new Date().getDay() + 6) % 7
  const r = settings.reminders
  const trainedToday = data.day.some((w) => w.endedAt)
  const lastEnd = Math.max(0, ...data.day.map((w) => w.endedAt ?? 0))
  const justTrained = lastEnd > 0 && Date.now() - lastEnd < 2 * 3600000
  const eaten = sumNutrients(log)
  const items: React.ReactNode[] = []

  // morning weigh-in right here (only for people who track their weight)
  const lastWeight = weights?.[0]
  if (lastWeight && lastWeight.date !== today && (new Date().getHours() < 12 || !!r?.weighIn)) {
    items.push(
      <button key="weigh" className="nudge" onClick={() => pad.open({ kind: 'weight', date: today })}>
        <span className="nudge__icon"><Scale size={18} /></span>
        <span style={{ flex: 1 }}>
          <b>Gewicht eintragen</b>
          <small>Zuletzt {formatKg(lastWeight.weightKg)} · dauert 3 Sekunden</small>
        </span>
        <Plus size={18} color="var(--accent)" />
      </button>,
    )
  }

  if (!hideTraining && r?.trainingDays.includes(weekday) && !trainedToday) {
    items.push(
      <button key="train" className="nudge" onClick={() => onStart(next)}>
        <span className="nudge__icon"><CalendarCheck size={18} /></span>
        <span style={{ flex: 1 }}>
          <b>Heute ist Trainingstag</b>
          <small>{next ? `${next.name} · geplant ${r.trainingTime} Uhr` : `Geplant ${r.trainingTime} Uhr`}</small>
        </span>
        <Play size={18} color="var(--accent)" />
      </button>,
    )
  }
  if (targets) {
    const kcalLeft = Math.round(targets.kcal - eaten.kcal)
    const protLeft = Math.round(targets.protein - eaten.protein)
    items.push(
      <button key="food" className="nudge" onClick={() => navigate('/nutrition')}>
        <span className="nudge__icon"><Apple size={18} /></span>
        <span style={{ flex: 1 }}>
          <b>
            {justTrained && protLeft > 15
              ? 'Jetzt Eiweiß nach dem Training'
              : kcalLeft >= 0
                ? `Noch ${formatNumber(kcalLeft)} kcal heute`
                : `${formatNumber(-kcalLeft)} kcal über dem Ziel`}
          </b>
          <small>
            {protLeft > 0 ? `${formatNumber(protLeft)} g Eiweiß offen` : 'Eiweißziel erreicht ✓'} · {formatNumber(Math.round(eaten.kcal))} / {formatNumber(targets.kcal)} kcal
          </small>
        </span>
        <ChevronRight size={18} color="var(--text-3)" />
      </button>,
    )
  } else {
    items.push(
      <button key="setup" className="nudge" onClick={() => navigate('/nutrition/setup')}>
        <span className="nudge__icon"><Apple size={18} /></span>
        <span style={{ flex: 1 }}>
          <b>Kalorienbedarf berechnen</b>
          <small>Größe, Alter & Aktivität – dann passt Plates Essen und Training aneinander an</small>
        </span>
        <ChevronRight size={18} color="var(--text-3)" />
      </button>,
    )
  }
  return (
    <Section>
      {items}
      {pad.element}
    </Section>
  )
}
