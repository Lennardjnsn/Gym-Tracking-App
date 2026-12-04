import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronLeft, Dumbbell } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Section } from '../components/ui'
import { useToast } from '../components/toast'
import { db } from '../db/db'
import { createRoutine } from '../db/routines'
import { updateSettings } from '../db/settings'
import type { EquipmentAccess, Experience, Goal, MuscleGroup, TrainingProfile } from '../db/types'
import { formatRest } from '../lib/format'
import {
  EQUIPMENT_ACCESS_LABELS,
  EXPERIENCE_LABELS,
  GOAL_LABELS,
  generatePlan,
  settingsFromProfile,
} from '../lib/planGenerator'

const FOCUS_OPTIONS: { label: string; muscles: MuscleGroup[] }[] = [
  { label: 'Brust', muscles: ['chest'] },
  { label: 'Rücken', muscles: ['back', 'lats'] },
  { label: 'Schultern', muscles: ['shoulders', 'rear_delts'] },
  { label: 'Arme', muscles: ['biceps', 'triceps'] },
  { label: 'Beine', muscles: ['quads', 'hamstrings'] },
  { label: 'Po', muscles: ['glutes'] },
  { label: 'Bauch', muscles: ['abs', 'obliques'] },
]

const STEPS = ['intro', 'goal', 'experience', 'days', 'duration', 'equipment', 'focus', 'result'] as const
type Step = (typeof STEPS)[number]

export function OnboardingPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const existingRoutines = useLiveQuery(() => db.routines.count(), [])
  const savedProfile = useLiveQuery(async () => (await db.settings.get('app'))?.profile ?? null, [])

  const [step, setStep] = useState<Step>('intro')
  const [draft, setDraft] = useState<Partial<TrainingProfile>>({ focus: [] })
  const [initialized, setInitialized] = useState(false)
  const [saving, setSaving] = useState(false)

  if (savedProfile && !initialized) {
    setDraft(savedProfile)
    setInitialized(true)
  }

  const profile = draft as TrainingProfile
  const complete = !!(draft.goal && draft.experience && draft.daysPerWeek && draft.sessionMinutes && draft.equipment)
  const plan = useMemo(
    () => (complete && exercises ? generatePlan(profile, exercises) : null),
    [complete, exercises, profile],
  )

  const index = STEPS.indexOf(step)
  const next = () => setStep(STEPS[Math.min(STEPS.length - 1, index + 1)])
  const back = () => (index === 0 ? navigate(-1) : setStep(STEPS[index - 1]))
  const pick = <K extends keyof TrainingProfile>(key: K, value: TrainingProfile[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setTimeout(next, 180)
  }

  const finish = async (withPlan: boolean) => {
    if (!complete || saving) return
    setSaving(true)
    await updateSettings(settingsFromProfile(profile))
    if (withPlan && plan) {
      for (const r of plan.routines) {
        await createRoutine(
          r.name,
          r.exercises.map((e) => ({ ...e, id: crypto.randomUUID() })),
        )
      }
      toast(`${plan.routines.length} Pläne angelegt`)
    } else {
      toast('Vorgaben gespeichert')
    }
    navigate('/training', { replace: true })
  }

  const skip = async () => {
    await updateSettings({ onboarded: true })
    navigate('/training', { replace: true })
  }

  const exName = (id: string) => exercises?.find((e) => e.id === id)?.name ?? '?'

  return (
    <main className="screen screen--no-tabbar onboarding">
      <header className="topbar">
        <div className="topbar__left">
          {step !== 'intro' && (
            <button className="topbar__btn" onClick={back}>
              <ChevronLeft size={26} style={{ marginLeft: -6 }} />
              Zurück
            </button>
          )}
        </div>
        <div className="topbar__title">
          {step !== 'intro' && (
            <div className="progress-dots">
              {STEPS.slice(1).map((s, i) => (
                <span key={s} className={i < index ? 'on' : ''} />
              ))}
            </div>
          )}
        </div>
        <div className="topbar__right">
          {step !== 'result' && (
            <button className="topbar__btn" onClick={skip}>
              Überspringen
            </button>
          )}
        </div>
      </header>

      {step === 'intro' && (
        <div className="onb-intro">
          <div className="empty__icon" style={{ width: 80, height: 80, borderRadius: 24 }}>
            <Dumbbell size={40} />
          </div>
          <h1>Lass uns Setlist auf dich einstellen</h1>
          <p>
            6 kurze Fragen, etwa eine Minute. Danach bekommst du passende Wiederholungsbereiche, Pausenzeiten und einen
            Trainingsplan, den du jederzeit anpassen kannst.
          </p>
          <button className="btn btn--primary btn--block" onClick={next}>
            Los geht’s
          </button>
        </div>
      )}

      {step === 'goal' && (
        <Question title="Was ist dein Hauptziel?">
          {(Object.keys(GOAL_LABELS) as Goal[]).map((g) => (
            <Choice key={g} active={draft.goal === g} {...GOAL_LABELS[g]} onClick={() => pick('goal', g)} />
          ))}
        </Question>
      )}

      {step === 'experience' && (
        <Question title="Wie lange trainierst du schon?">
          {(Object.keys(EXPERIENCE_LABELS) as Experience[]).map((x) => (
            <Choice key={x} active={draft.experience === x} {...EXPERIENCE_LABELS[x]} onClick={() => pick('experience', x)} />
          ))}
        </Question>
      )}

      {step === 'days' && (
        <Question title="Wie oft pro Woche willst du trainieren?" hint="Lieber realistisch als ambitioniert – Regelmäßigkeit schlägt alles.">
          <div className="big-options">
            {[2, 3, 4, 5, 6].map((d) => (
              <button
                key={d}
                className={`big-option${draft.daysPerWeek === d ? ' active' : ''}`}
                onClick={() => pick('daysPerWeek', d)}
              >
                <strong>{d}×</strong>
              </button>
            ))}
          </div>
        </Question>
      )}

      {step === 'duration' && (
        <Question title="Wie viel Zeit hast du pro Training?">
          <div className="big-options">
            {[45, 60, 75, 90].map((m) => (
              <button
                key={m}
                className={`big-option${draft.sessionMinutes === m ? ' active' : ''}`}
                onClick={() => pick('sessionMinutes', m)}
              >
                <strong>{m}</strong>
                <span>Min.</span>
              </button>
            ))}
          </div>
        </Question>
      )}

      {step === 'equipment' && (
        <Question title="Wo trainierst du?">
          {(Object.keys(EQUIPMENT_ACCESS_LABELS) as EquipmentAccess[]).map((x) => (
            <Choice
              key={x}
              active={draft.equipment === x}
              {...EQUIPMENT_ACCESS_LABELS[x]}
              onClick={() => pick('equipment', x)}
            />
          ))}
        </Question>
      )}

      {step === 'focus' && (
        <Question title="Willst du etwas besonders betonen?" hint="Optional. Diese Muskeln bekommen einen Satz mehr.">
          <div className="pill-grid" style={{ padding: 0, marginBottom: 24 }}>
            {FOCUS_OPTIONS.map((o) => {
              const active = o.muscles.every((m) => draft.focus?.includes(m))
              return (
                <button
                  key={o.label}
                  className={`pill${active ? ' active' : ''}`}
                  style={{ height: 40, padding: '0 16px', fontSize: 16 }}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      focus: active
                        ? (d.focus ?? []).filter((m) => !o.muscles.includes(m))
                        : [...(d.focus ?? []), ...o.muscles],
                    }))
                  }
                >
                  {o.label}
                </button>
              )
            })}
          </div>
          <button className="btn btn--primary btn--block" onClick={next} disabled={!complete}>
            {draft.focus?.length ? 'Weiter' : 'Kein Fokus – weiter'}
          </button>
        </Question>
      )}

      {step === 'result' && plan && (
        <>
          <h1 className="onb-title">Dein Vorschlag</h1>
          <div className="card" style={{ marginBottom: 20 }}>
            <div style={{ fontWeight: 700, fontSize: 18 }}>{plan.split.name}</div>
            <div className="hint" style={{ fontSize: 15, marginTop: 4 }}>
              {plan.split.description}
            </div>
          </div>

          {plan.routines.map((r) => (
            <Section key={r.name} title={r.name}>
              <div className="list">
                {r.exercises.map((e) => (
                  <div key={e.exerciseId} className="row">
                    <div className="row__main">
                      <div className="row__title">{exName(e.exerciseId)}</div>
                      <div className="row__sub">
                        {e.sets} Sätze{e.repMin ? ` × ${e.repMin}–${e.repMax} Wdh.` : ''} · Pause {formatRest(e.restSec ?? 90)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          ))}

          <p className="hint" style={{ margin: '0 4px 16px' }}>
            Gewichte wählst du beim ersten Training selbst. Danach schlägt Setlist dir vor, wann du steigern solltest.
            {existingRoutines ? ' Deine bestehenden Pläne bleiben erhalten.' : ''}
          </p>
          <div className="stack">
            <button className="btn btn--primary btn--block" disabled={saving} onClick={() => finish(true)}>
              <Check size={20} /> Pläne übernehmen
            </button>
            <button className="btn btn--block" disabled={saving} onClick={() => finish(false)}>
              Nur Vorgaben übernehmen
            </button>
            <button
              className="btn btn--block btn--ghost"
              disabled={saving}
              onClick={async () => {
                if (!complete) return
                await updateSettings(settingsFromProfile(profile))
                navigate('/programs', { replace: true })
              }}
            >
              Anderen Plan aus der Bibliothek wählen
            </button>
          </div>
        </>
      )}
    </main>
  )
}

function Question({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <>
      <h1 className="onb-title">{title}</h1>
      {hint && <p className="hint" style={{ margin: '-8px 4px 20px', fontSize: 15 }}>{hint}</p>}
      <div className="stack">{children}</div>
    </>
  )
}

function Choice({ title, text, active, onClick }: { title: string; text: string; active: boolean; onClick: () => void }) {
  return (
    <button className={`choice${active ? ' active' : ''}`} onClick={onClick}>
      <div style={{ flex: 1 }}>
        <div className="choice__title">{title}</div>
        <div className="choice__text">{text}</div>
      </div>
      {active && <Check size={22} />}
    </button>
  )
}
