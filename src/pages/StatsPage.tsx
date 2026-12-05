import { Plus, Scale, Target } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BadgeGrid, WeekDots, WeekRing, XpBar } from '../components/Game'
import { NumberPad, type NumberPadTarget } from '../components/NumberPad'
import { ProgressChart } from '../components/ProgressChart'
import { SwipeToDelete } from '../components/SwipeToDelete'
import { LargeTitle, Row, Section, TopBar } from '../components/ui'
import { useToast } from '../components/toast'
import { dateToTime, deleteBodyEntry, localDate, setWeight, useWeightEntries } from '../db/body'
import { updateSettings, useSettings } from '../db/settings'
import type { BodyEntry } from '../db/types'
import { formatKg, formatNumber } from '../lib/format'
import { ACHIEVEMENTS, earned, useGame, XP } from '../lib/gamification'
import { METRICS, type Point } from '../lib/progress'
import { InsightCard, MuscleBars, NutritionWeek, WeekReview, WeeksChart, useCoach } from '../components/Coach'

const dateFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const shortFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' })

type PadState = { kind: 'weight'; date: string } | { kind: 'goal' }

/** Number pad for body weight / goal weight. */
export function useWeightPad() {
  const entries = useWeightEntries()
  const settings = useSettings()
  const toast = useToast()
  const [pad, setPad] = useState<PadState | null>(null)
  const latest = entries?.[0]?.weightKg ?? settings.profile?.bodyWeightKg

  let target: NumberPadTarget | null = null
  if (pad?.kind === 'weight') {
    const existing = entries?.find((e) => e.date === pad.date)
    target = {
      field: 'weightKg',
      title: 'Körpergewicht',
      subtitle: pad.date === localDate() ? 'Heute' : dateFmt.format(dateToTime(pad.date)),
      value: existing?.weightKg,
      placeholder: latest,
      step: 0.1,
      nextLabel: 'Speichern',
    }
  } else if (pad?.kind === 'goal') {
    target = {
      field: 'weightKg',
      title: 'Zielgewicht',
      subtitle: 'Leer lassen, um das Ziel zu entfernen',
      value: settings.bodyGoalKg,
      placeholder: latest,
      step: 0.5,
      nextLabel: 'Speichern',
    }
  }

  const element = (
    <NumberPad
      target={target}
      onClose={() => setPad(null)}
      onCommit={async (v) => {
        const p = pad
        setPad(null)
        if (p?.kind === 'weight') {
          if (v == null) return
          await setWeight(p.date, v)
          toast(`${formatKg(v)} gespeichert`)
        } else if (p?.kind === 'goal') {
          await updateSettings({ bodyGoalKg: v && v > 0 ? v : undefined })
        }
      }}
    />
  )
  return { open: setPad, element }
}

function toPoints(entries: BodyEntry[]): Point[] {
  return [...entries]
    .reverse()
    .map((e) => ({ t: dateToTime(e.date), v: e.weightKg!, detail: '', workoutId: '' }))
}

const RANGES = [
  { id: '1m', label: '1 M', days: 31 },
  { id: '3m', label: '3 M', days: 92 },
  { id: '1y', label: '1 J', days: 366 },
  { id: 'all', label: 'Alle', days: Infinity },
] as const

function BodyWeightCard() {
  const navigate = useNavigate()
  const entries = useWeightEntries()
  const settings = useSettings()
  const pad = useWeightPad()
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('3m')
  const all = useMemo(() => toPoints(entries ?? []), [entries])
  const days = RANGES.find((r) => r.id === range)!.days
  const points = all.filter((p) => p.t >= Date.now() - days * 86400000)
  const latest = entries?.[0]
  const goal = settings.bodyGoalKg
  const today = localDate()

  if (!entries) return null
  return (
    <Section
      title="Körpergewicht"
      aside={
        entries.length > 0 ? (
          <button className="section__action" onClick={() => navigate('/stats/body')}>
            Alle Einträge
          </button>
        ) : undefined
      }
    >
      <div className="card" style={{ padding: 12 }}>
        {entries.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px 8px' }}>
            <Scale size={28} style={{ color: 'var(--text-3)' }} />
            <div style={{ fontWeight: 700, marginTop: 8 }}>Verfolge dein Gewicht</div>
            <p className="hint" style={{ fontSize: 14, margin: '4px 0 0' }}>
              Am besten morgens, nüchtern, gleiche Waage. Die Grafik zeigt dir den Verlauf.
            </p>
          </div>
        ) : points.length > 0 ? (
          <ProgressChart
            points={points}
            metric={{ ...METRICS.weight, label: 'Körpergewicht' }}
            neutral
            unitLabel="Einträge"
            hint="Tippe auf die Grafik, um einzelne Tage zu sehen."
          />
        ) : (
          <p className="hint" style={{ textAlign: 'center', padding: '32px 0' }}>Keine Einträge in diesem Zeitraum.</p>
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
        <button className="btn btn--primary btn--block" style={{ marginTop: 12 }} onClick={() => pad.open({ kind: 'weight', date: today })}>
          <Plus size={18} /> {latest?.date === today ? 'Heutiges Gewicht ändern' : 'Gewicht eintragen'}
        </button>
      </div>
      <div className="list" style={{ marginTop: 8 }}>
        <Row
          leading={<Target size={20} />}
          title="Zielgewicht"
          value={goal ? formatKg(goal) : 'Festlegen'}
          sub={goal && latest?.weightKg ? goalText(latest.weightKg, goal) : undefined}
          chevron
          onClick={() => pad.open({ kind: 'goal' })}
        />
      </div>
      {pad.element}
    </Section>
  )
}

function goalText(current: number, goal: number): string {
  const diff = Math.round((goal - current) * 10) / 10
  if (Math.abs(diff) < 0.05) return 'Ziel erreicht!'
  return `Noch ${diff > 0 ? '+' : '−'}${formatNumber(Math.abs(diff))} kg bis zum Ziel`
}

export function StatsPage() {
  const g = useGame()
  const coach = useCoach()
  const [allBadges, setAllBadges] = useState(false)
  const [allTips, setAllTips] = useState(false)
  if (!g || !coach) return null
  const got = earned(g)
  const left = Math.max(0, g.weeklyGoal - g.thisWeek)
  const shown = allBadges ? ACHIEVEMENTS : [...got, ...ACHIEVEMENTS.filter((a) => !got.includes(a))].slice(0, 6)
  const tips = allTips ? coach.insights : coach.insights.slice(0, 4)
  const hasNutrition = coach.nutrition.some((d) => d.logged || d.targetKcal)

  return (
    <main className="screen">
      <LargeTitle title="Fortschritt" />

      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <WeekRing done={g.thisWeek} goal={g.weeklyGoal} size={84} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="hint" style={{ fontSize: 13 }}>Diese Woche</div>
            <div style={{ fontWeight: 700, fontSize: 17, margin: '1px 0 8px' }}>
              {left === 0 ? `Wochenziel geschafft! +${XP.weekGoal} XP` : `Noch ${left} bis zum Wochenziel`}
            </div>
            <WeekDots days={g.weekDays} />
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <XpBar g={g} />
        </div>
      </div>

      {coach.insights.length > 0 && (
        <Section
          title="Dein Coach"
          aside={
            coach.insights.length > 4 ? (
              <button className="section__action" onClick={() => setAllTips((v) => !v)}>
                {allTips ? 'Weniger' : `Alle ${coach.insights.length}`}
              </button>
            ) : undefined
          }
          footer="Plates wertet dein Training, dein Essen und dein Gewicht aus – alles bleibt auf deinem Gerät."
        >
          {tips.map((i) => (
            <InsightCard key={i.id} insight={i} />
          ))}
        </Section>
      )}

      {coach.hasTraining && (
        <Section title="Wochenvergleich">
          <WeekReview r={coach} />
        </Section>
      )}

      {coach.hasTraining && (
        <Section title="Trainings pro Woche">
          <WeeksChart r={coach} />
        </Section>
      )}

      {coach.hasTraining && (
        <Section title="Muskeln · letzte 7 Tage">
          <MuscleBars r={coach} />
        </Section>
      )}

      {hasNutrition && (
        <Section title="Ernährung · letzte 7 Tage">
          <NutritionWeek r={coach} />
        </Section>
      )}

      <BodyWeightCard />

      <div className="tiles">
        <div className="tile">
          <div className="tile__value">{g.streak}</div>
          <div className="tile__label">{g.streak === 1 ? 'Woche' : 'Wochen'} in Folge</div>
        </div>
        <div className="tile">
          <div className="tile__value">{formatNumber(g.records)}</div>
          <div className="tile__label">Rekorde</div>
        </div>
        <div className="tile">
          <div className="tile__value">{formatNumber(g.workouts)}</div>
          <div className="tile__label">Trainings</div>
        </div>
      </div>

      <Section
        title={`Abzeichen · ${got.length}/${ACHIEVEMENTS.length}`}
        aside={
          <button className="section__action" onClick={() => setAllBadges((v) => !v)}>
            {allBadges ? 'Weniger' : 'Alle'}
          </button>
        }
      >
        <BadgeGrid g={g} items={shown} />
      </Section>

      <Section title="So sammelst du XP" footer={`Wochenziel: ${g.weeklyGoal} Trainings. Änderbar unter Profil.`}>
        <div className="list">
          <Row title="Training abgeschlossen" value={`+${XP.workout}`} />
          <Row title="Pro erledigtem Satz" value={`+${XP.set}`} />
          <Row title="Persönlicher Rekord" value={`+${XP.record}`} />
          <Row title="Wochenziel erreicht" value={`+${XP.weekGoal}`} />
          <Row title="Gewicht eingetragen" value={`+${XP.bodyEntry}`} />
        </div>
      </Section>
    </main>
  )
}

export function BodyWeightPage() {
  const entries = useWeightEntries()
  const pad = useWeightPad()
  const [date, setDate] = useState(localDate())
  if (!entries) return null
  return (
    <main className="screen screen--form">
      <TopBar back="Fortschritt" backTo="/stats" title="Körpergewicht" />
      <Section title="Eintrag hinzufügen">
        <div className="list">
          <div className="row">
            <label className="row__main" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="row__title" style={{ flex: 1 }}>Datum</span>
              <input
                type="date"
                className="date-input"
                value={date}
                max={localDate()}
                onChange={(e) => e.target.value && setDate(e.target.value)}
              />
            </label>
          </div>
          <Row leading={<Plus size={20} />} title="Gewicht eintragen" variant="accent" onClick={() => pad.open({ kind: 'weight', date })} />
        </div>
      </Section>
      <Section title={`${entries.length} ${entries.length === 1 ? 'Eintrag' : 'Einträge'}`} footer="Nach links wischen zum Löschen.">
        <div className="list">
          {entries.map((e, i) => {
            const prev = entries[i + 1]?.weightKg
            const d = prev != null ? Math.round((e.weightKg! - prev) * 10) / 10 : null
            return (
              <SwipeToDelete key={e.id} onDelete={() => deleteBodyEntry(e.id)}>
                <Row
                  title={formatKg(e.weightKg!)}
                  sub={shortFmt.format(dateToTime(e.date))}
                  value={d == null || d === 0 ? undefined : `${d > 0 ? '+' : '−'}${formatNumber(Math.abs(d))}`}
                  onClick={() => pad.open({ kind: 'weight', date: e.date })}
                />
              </SwipeToDelete>
            )
          })}
        </div>
        {entries.length === 0 && <p className="hint" style={{ textAlign: 'center' }}>Noch keine Einträge.</p>}
      </Section>
      {pad.element}
    </main>
  )
}
