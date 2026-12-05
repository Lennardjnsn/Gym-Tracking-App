import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronRight, Clock, Flame } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ConfirmSheet, EmptyState, Section, Sheet, TopBar } from '../components/ui'
import { useToast } from '../components/toast'
import { db } from '../db/db'
import { createRoutine } from '../db/routines'
import { useSettings } from '../db/settings'
import type { Goal } from '../db/types'
import { formatRest } from '../lib/format'
import { GOAL_LABELS } from '../lib/planGenerator'
import { buildProgram, LEVEL_SHORT, type Program, PROGRAMS, scoreProgram } from '../lib/programs'

type Filter = 'all' | Goal | `d${number}`

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'hypertrophy', label: 'Muskelaufbau' },
  { id: 'strength', label: 'Kraft' },
  { id: 'fat_loss', label: 'Definition' },
  { id: 'fitness', label: 'Fitness' },
  { id: 'd2', label: '2 Tage' },
  { id: 'd3', label: '3 Tage' },
  { id: 'd4', label: '4 Tage' },
  { id: 'd5', label: '5+ Tage' },
]

function matches(p: Program, f: Filter) {
  if (f === 'all') return true
  if (f.startsWith('d')) {
    const d = Number(f.slice(1))
    return d === 5 ? p.days >= 5 : p.days === d
  }
  return p.goals.includes(f as Goal)
}

export function ProgramsPage() {
  const navigate = useNavigate()
  const settings = useSettings()
  const [filter, setFilter] = useState<Filter>('all')
  const profile = settings.profile

  const ranked = useMemo(
    () => [...PROGRAMS].sort((a, b) => scoreProgram(b, profile) - scoreProgram(a, profile)),
    [profile],
  )
  const best = profile ? ranked[0] : undefined
  const list = ranked.filter((p) => matches(p, filter) && p !== best)

  return (
    <main className="screen">
      <TopBar back="Training" backTo="/training" title="Planbibliothek" />
      <p className="hint" style={{ margin: '0 4px 16px', fontSize: 15 }}>
        Bewährte Trainingspläne zum Übernehmen. Die Übungen werden aus deiner Bibliothek gewählt und lassen sich danach frei anpassen.
      </p>

      {best && filter === 'all' && (
        <Section title="Passt am besten zu dir">
          <ProgramCard p={best} highlight onClick={() => navigate(`/programs/${best.id}`)} />
          <p className="hint" style={{ margin: '8px 4px 0', fontSize: 13 }}>
            Basierend auf deinem Ziel ({GOAL_LABELS[profile!.goal].title}), {profile!.daysPerWeek} Tagen pro Woche und deiner Erfahrung.
          </p>
        </Section>
      )}

      <div className="chips" style={{ marginBottom: 12 }}>
        {FILTERS.map((f) => (
          <button key={f.id} className={`chip${filter === f.id ? ' active' : ''}`} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="stack">
        {list.map((p) => (
          <ProgramCard key={p.id} p={p} onClick={() => navigate(`/programs/${p.id}`)} />
        ))}
        {list.length === 0 && <p className="hint" style={{ textAlign: 'center', padding: 24 }}>Kein Plan für diesen Filter.</p>}
      </div>

      {!profile && (
        <button className="card onb-card" style={{ marginTop: 20 }} onClick={() => navigate('/onboarding')}>
          <Flame size={22} />
          <div style={{ flex: 1, textAlign: 'left' }}>
            <div style={{ fontWeight: 700 }}>Persönliche Empfehlung</div>
            <div className="hint" style={{ fontSize: 14 }}>Beantworte 6 Fragen, dann zeigt Plateau dir den passenden Plan.</div>
          </div>
          <ChevronRight size={20} />
        </button>
      )}
    </main>
  )
}

function ProgramCard({ p, onClick, highlight }: { p: Program; onClick: () => void; highlight?: boolean }) {
  return (
    <button className={`program-card${highlight ? ' program-card--hl' : ''}`} onClick={onClick}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="program-card__name">{p.name}</div>
          <div className="program-card__tag">{p.tagline}</div>
        </div>
        <ChevronRight size={20} style={{ color: 'var(--text-3)', flexShrink: 0, marginTop: 2 }} />
      </div>
      <div className="program-card__meta">
        <span className="badge badge--accent">{p.days}× / Woche</span>
        <span className="badge">
          <Clock size={12} /> ~{p.minutes} Min.
        </span>
        <span className="badge">{LEVEL_SHORT[p.levels[0]]}</span>
        {p.popular && <span className="badge">Beliebt</span>}
      </div>
    </button>
  )
}

export function ProgramDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const settings = useSettings()
  const program = PROGRAMS.find((p) => p.id === id)
  const library = useLiveQuery(() => db.exercises.toArray(), [])
  const existing = useLiveQuery(() => db.routines.count(), [])
  const [ask, setAsk] = useState(false)
  const [confirmReplace, setConfirmReplace] = useState(false)
  const [saving, setSaving] = useState(false)

  const routines = useMemo(
    () => (program && library ? buildProgram(program, library, settings.profile) : []),
    [program, library, settings.profile],
  )
  const names = useMemo(() => new Map((library ?? []).map((e) => [e.id, e.name])), [library])

  if (!program)
    return (
      <main className="screen">
        <TopBar back="Bibliothek" backTo="/programs" />
        <EmptyState icon={<Flame />} title="Plan nicht gefunden" text="Dieser Plan existiert nicht mehr." />
      </main>
    )

  const apply = async (replace: boolean) => {
    if (saving) return
    setSaving(true)
    setAsk(false)
    setConfirmReplace(false)
    if (replace) await db.routines.clear()
    for (const r of routines) {
      await createRoutine(r.name, r.exercises.map((e) => ({ ...e, id: crypto.randomUUID() })))
    }
    toast(`${program.name}: ${routines.length} ${routines.length === 1 ? 'Plan' : 'Pläne'} angelegt`)
    navigate('/training')
  }

  const onApply = () => (existing ? setAsk(true) : apply(false))

  return (
    <main className="screen">
      <TopBar back="Bibliothek" backTo="/programs" />
      <h1 style={{ margin: '4px 0 4px', fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>{program.name}</h1>
      <div className="program-card__meta" style={{ marginBottom: 12 }}>
        <span className="badge badge--accent">{program.days}× / Woche</span>
        <span className="badge">~{program.minutes} Min.</span>
        {program.levels.map((l) => (
          <span key={l} className="badge">{LEVEL_SHORT[l]}</span>
        ))}
      </div>
      <p style={{ margin: '0 0 16px', fontSize: 15, lineHeight: 1.5, color: 'var(--text-2)' }}>{program.description}</p>

      {program.tips && (
        <div className="card" style={{ marginBottom: 20 }}>
          {program.tips.map((t) => (
            <div key={t} style={{ display: 'flex', gap: 8, fontSize: 14, padding: '3px 0' }}>
              <Check size={16} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
              {t}
            </div>
          ))}
        </div>
      )}

      {routines.map((r) => (
        <Section key={r.name} title={`${r.name} · ${r.exercises.length} Übungen`}>
          <div className="list">
            {r.exercises.map((e) => (
              <div key={e.exerciseId} className="row">
                <div className="row__main">
                  <div className="row__title">{names.get(e.exerciseId)}</div>
                  <div className="row__sub">
                    {e.sets} {e.sets === 1 ? 'Satz' : 'Sätze'}
                    {e.repMin ? ` × ${e.repMin === e.repMax ? e.repMin : `${e.repMin}–${e.repMax}`} Wdh.` : ''} · Pause {formatRest(e.restSec ?? 90)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Section>
      ))}

      <div className="sticky-cta">
        <button className="btn btn--primary btn--block" disabled={saving || !routines.length} onClick={onApply}>
          <Check size={20} /> Plan übernehmen
        </button>
      </div>

      <Sheet open={ask} onClose={() => setAsk(false)}>
        <div className="stack" style={{ paddingTop: 8 }}>
          <div style={{ textAlign: 'center', padding: '4px 8px 8px' }}>
            <div style={{ fontWeight: 600, fontSize: 17 }}>Du hast schon {existing} {existing === 1 ? 'Plan' : 'Pläne'}</div>
            <div className="hint" style={{ marginTop: 6, fontSize: 14 }}>
              Sollen die neuen Pläne dazukommen oder die alten ersetzen? Dein Trainingsverlauf bleibt in jedem Fall erhalten.
            </div>
          </div>
          <button className="btn btn--primary btn--block" onClick={() => apply(false)}>Zu meinen Plänen hinzufügen</button>
          <button className="btn btn--block" onClick={() => (setAsk(false), setConfirmReplace(true))}>Bestehende Pläne ersetzen</button>
          <button className="btn btn--block" onClick={() => setAsk(false)}>Abbrechen</button>
        </div>
      </Sheet>
      <ConfirmSheet
        options={confirmReplace ? { title: 'Alle bisherigen Pläne löschen?', message: 'Deine Trainings im Verlauf bleiben erhalten.', confirmLabel: 'Ersetzen', destructive: true } : null}
        onCancel={() => setConfirmReplace(false)}
        onConfirm={() => apply(true)}
      />
    </main>
  )
}
