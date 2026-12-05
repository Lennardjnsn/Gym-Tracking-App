import { useLiveQuery } from 'dexie-react-hooks'
import { Apple, Bell, BellRing, CalendarPlus, Camera, Download, Library, Minus, Plus, Sparkles, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { EQUIPMENT_ACCESS_LABELS, EXPERIENCE_LABELS, GOAL_LABELS } from '../lib/planGenerator'
import { useRef, useState } from 'react'
import { ConfirmSheet, LargeTitle, Row, Section, Segmented, Toggle, TopBar } from '../components/ui'
import { useToast } from '../components/toast'
import { type BackupSummary, exportBackup, parseBackup, restoreBackup } from '../db/backup'
import { db } from '../db/db'
import { updateSettings, useSettings } from '../db/settings'
import type { ReminderSettings, ThemeSetting } from '../db/types'
import { formatNumber, formatRest } from '../lib/format'
import { weeklyGoalOf } from '../lib/gamification'
import { disablePush, enablePush, pushSupport, syncPush, testPush } from '../lib/push'

const INCREMENTS = [0.5, 1, 1.25, 2, 2.5, 5]

export function ProfilePage() {
  const settings = useSettings()
  const navigate = useNavigate()
  const toast = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const [restore, setRestore] = useState<{ run: () => Promise<void>; summary: BackupSummary } | null>(null)
  const counts = useLiveQuery(
    async () => ({ exercises: await db.exercises.count(), workouts: await db.workouts.count() }),
    [],
  )

  const onExport = async () => {
    const result = await exportBackup()
    if (result === 'downloaded') toast('Backup heruntergeladen')
    if (result === 'shared') toast('Backup gesichert')
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const { backup, summary } = parseBackup(await file.text())
      setRestore({ summary, run: () => restoreBackup(backup) })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Backup konnte nicht gelesen werden')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const incIndex = INCREMENTS.indexOf(settings.defaultWeightIncrementKg)
  const hasKey = !!localStorage.getItem('setlist-ai-key')

  return (
    <main className="screen screen--form">
      <LargeTitle title="Profil" />

      <Section title="Mein Training">
        <div className="list">
          {settings.profile ? (
            <Row
              title={GOAL_LABELS[settings.profile.goal].title}
              sub={`${EXPERIENCE_LABELS[settings.profile.experience].title} · ${settings.profile.daysPerWeek}× pro Woche · ${settings.profile.sessionMinutes} Min. · ${EQUIPMENT_ACCESS_LABELS[settings.profile.equipment].title}`}
            />
          ) : (
            <Row title="Noch nicht eingerichtet" sub="Beantworte 6 Fragen für passende Vorgaben und einen Plan." />
          )}
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>
              Wochenziel
            </span>
            <span className="stepper">
              <button aria-label="Weniger" onClick={() => updateSettings({ weeklyGoal: Math.max(1, weeklyGoalOf(settings) - 1) })}>
                <Minus size={16} />
              </button>
              <span className="stepper__value">{weeklyGoalOf(settings)}× / Woche</span>
              <button aria-label="Mehr" onClick={() => updateSettings({ weeklyGoal: Math.min(7, weeklyGoalOf(settings) + 1) })}>
                <Plus size={16} />
              </button>
            </span>
          </div>
          <Row
            leading={<Sparkles size={20} />}
            title={settings.profile ? 'Einführung erneut durchlaufen' : 'Einführung starten'}
            variant="accent"
            onClick={() => navigate('/onboarding')}
          />
        </div>
      </Section>

      <Section title="Darstellung">
        <div className="list">
          <div className="field" style={{ padding: '8px 14px' }}>
            <div style={{ flex: 1 }}>
              <Segmented<ThemeSetting>
                value={settings.theme}
                onChange={(theme) => updateSettings({ theme })}
                options={[
                  { value: 'dark', label: 'Dunkel' },
                  { value: 'light', label: 'Hell' },
                  { value: 'system', label: 'System' },
                ]}
              />
            </div>
          </div>
        </div>
      </Section>

      <Section title="Training" footer="Gilt für alle Übungen, bei denen du nichts Eigenes eingestellt hast.">
        <div className="list">
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>
              Einheit
            </span>
            <span className="row__value">kg</span>
          </div>
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>
              Gewichtsschritte
            </span>
            <span className="stepper">
              <button
                aria-label="Weniger"
                onClick={() =>
                  updateSettings({ defaultWeightIncrementKg: INCREMENTS[Math.max(0, (incIndex === -1 ? 4 : incIndex) - 1)] })
                }
              >
                <Minus size={16} />
              </button>
              <span className="stepper__value">{formatNumber(settings.defaultWeightIncrementKg)} kg</span>
              <button
                aria-label="Mehr"
                onClick={() =>
                  updateSettings({
                    defaultWeightIncrementKg: INCREMENTS[Math.min(INCREMENTS.length - 1, (incIndex === -1 ? 4 : incIndex) + 1)],
                  })
                }
              >
                <Plus size={16} />
              </button>
            </span>
          </div>
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>
              Standard-Pause
            </span>
            <span className="stepper">
              <button
                aria-label="Kürzer"
                onClick={() => updateSettings({ defaultRestSec: Math.max(15, settings.defaultRestSec - 15) })}
              >
                <Minus size={16} />
              </button>
              <span className="stepper__value">{formatRest(settings.defaultRestSec)}</span>
              <button
                aria-label="Länger"
                onClick={() => updateSettings({ defaultRestSec: Math.min(600, settings.defaultRestSec + 15) })}
              >
                <Plus size={16} />
              </button>
            </span>
          </div>
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>
              Pausentimer automatisch
            </span>
            <Toggle label="Pausentimer automatisch" on={settings.autoRest} onChange={(autoRest) => updateSettings({ autoRest })} />
          </div>
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>
              RPE / RIR erfassen
            </span>
            <Toggle label="RPE / RIR erfassen" on={settings.showRpe} onChange={(showRpe) => updateSettings({ showRpe })} />
          </div>
        </div>
      </Section>

      <Section title="Ernährung & Alltag">
        <div className="list">
          <Row leading={<Apple size={20} />} title="Bedarf & Ziele" sub="Grundumsatz, Kalorien, Makros" chevron onClick={() => navigate('/nutrition/setup')} />
          <Row leading={<Camera size={20} />} title="KI-Erkennung (Foto)" value={hasKey ? 'Aktiv' : 'Einrichten'} chevron onClick={() => navigate('/profile/ai')} />
          <Row leading={<Bell size={20} />} title="Erinnerungen" value={settings.reminders?.push ? 'Push an' : undefined} chevron onClick={() => navigate('/profile/reminders')} />
          <Row leading={<Library size={20} />} title="Übungen verwalten" chevron onClick={() => navigate('/exercises')} />
        </div>
      </Section>

      <Section
        title="Daten & Backup"
        footer="Deine Daten liegen nur auf diesem iPhone. Sichere regelmäßig ein Backup, z. B. in iCloud Drive."
      >
        <div className="list">
          <Row leading={<Upload size={20} />} title="Backup exportieren" variant="accent" onClick={onExport} />
          <Row
            leading={<Download size={20} />}
            title="Backup wiederherstellen"
            variant="accent"
            onClick={() => fileInput.current?.click()}
          />
          <Row title="Übungen" value={counts?.exercises ?? '–'} />
          <Row title="Trainings" value={counts?.workouts ?? '–'} />
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </Section>

      <Section>
        <p className="hint" style={{ textAlign: 'center' }}>
          Plates · Version {__APP_VERSION__}
        </p>
      </Section>

      <ConfirmSheet
        options={
          restore && {
            title: 'Backup wiederherstellen?',
            message: `Backup vom ${new Date(restore.summary.exportedAt).toLocaleString('de-DE')} mit ${restore.summary.counts.exercises} Übungen und ${restore.summary.counts.workouts} Trainings. Alle aktuellen Daten auf diesem Gerät werden ersetzt.`,
            confirmLabel: 'Ersetzen & wiederherstellen',
            destructive: true,
          }
        }
        onCancel={() => setRestore(null)}
        onConfirm={async () => {
          const r = restore
          setRestore(null)
          try {
            await r?.run()
            toast('Backup wiederhergestellt')
          } catch {
            toast('Wiederherstellen fehlgeschlagen – nichts wurde verändert')
          }
        }}
      />
    </main>
  )
}

// ───────────── KI-Erkennung ─────────────

export function AiSettingsPage() {
  const toast = useToast()
  const [key, setKey] = useState(() => localStorage.getItem('setlist-ai-key') ?? '')
  const [state, setState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle')
  const [err, setErr] = useState('')

  const save = async () => {
    const { setApiKey, testApiKey } = await import('../lib/ai')
    setApiKey(key)
    if (!key.trim()) {
      setState('idle')
      return toast('Schlüssel entfernt')
    }
    setState('testing')
    try {
      await testApiKey()
      setState('ok')
      toast('Schlüssel funktioniert')
    } catch (e) {
      setState('error')
      setErr(e instanceof Error ? e.message : 'Fehler')
    }
  }

  return (
    <main className="screen screen--form">
      <TopBar back="Profil" backTo="/profile" title="KI-Erkennung" />
      <p className="hint" style={{ margin: '0 4px 16px', fontSize: 15, lineHeight: 1.5 }}>
        Mit einem eigenen Claude-Schlüssel erkennt Plates Mahlzeiten auf Fotos oder aus einer kurzen Beschreibung – inklusive Zutaten, Mengen und Nährwerten.
        Kosten: ca. 1–2 Cent pro Mahlzeit, direkt über dein Anthropic-Konto.
      </p>
      <Section title="So geht’s">
        <div className="card stack" style={{ fontSize: 15, gap: 8 }}>
          <div>1. Auf <b>console.anthropic.com</b> ein Konto anlegen.</div>
          <div>2. Unter „Billing“ Guthaben aufladen (5 € reichen für Hunderte Fotos).</div>
          <div>3. Unter „API Keys“ einen Schlüssel erstellen und hier einfügen.</div>
        </div>
      </Section>
      <Section title="Schlüssel" footer="Der Schlüssel bleibt nur auf diesem iPhone und wird nicht ins Backup übernommen. Fotos gehen direkt an Anthropic.">
        <div className="list">
          <label className="field">
            <input
              type="password"
              autoComplete="off"
              placeholder="sk-ant-…"
              value={key}
              onChange={(e) => {
                setKey(e.target.value)
                setState('idle')
              }}
              style={{ textAlign: 'left', color: 'var(--text)' }}
            />
          </label>
        </div>
      </Section>
      <button className="btn btn--primary btn--block" disabled={state === 'testing'} onClick={save}>
        {state === 'testing' ? 'Wird geprüft …' : 'Speichern & testen'}
      </button>
      {state === 'ok' && <p style={{ color: 'var(--accent)', textAlign: 'center' }}>✓ Verbunden – du kannst jetzt Fotos analysieren.</p>}
      {state === 'error' && <p style={{ color: 'var(--danger)', textAlign: 'center' }}>{err}</p>}
    </main>
  )
}

// ───────────── Erinnerungen ─────────────

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const DEFAULT_REMINDERS: ReminderSettings = { trainingDays: [0, 2, 4], trainingTime: '18:00', meals: {} }

export function RemindersPage() {
  const settings = useSettings()
  const toast = useToast()
  const r = settings.reminders ?? DEFAULT_REMINDERS
  const syncTimer = useRef<number | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const support = pushSupport()
  const set = (patch: Partial<ReminderSettings>) => {
    const next = { ...r, ...patch }
    updateSettings({ reminders: next })
    if (next.push) {
      clearTimeout(syncTimer.current)
      syncTimer.current = window.setTimeout(() => syncPush(next).catch(() => toast('Push-Server nicht erreichbar – Änderung wird beim nächsten Mal übertragen')), 800)
    }
  }
  const togglePush = async (on: boolean) => {
    setBusy(true)
    try {
      if (on) {
        const next = { ...r, push: true, postWorkoutMin: r.postWorkoutMin ?? 30, proteinCheck: r.proteinCheck ?? '20:30' }
        await enablePush(next)
        await updateSettings({ reminders: next })
        toast('Push-Mitteilungen aktiv')
      } else {
        await disablePush()
        await updateSettings({ reminders: { ...r, push: false } })
        toast('Push-Mitteilungen aus')
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Hat nicht geklappt')
    } finally {
      setBusy(false)
    }
  }
  const mealRow = (k: 'breakfast' | 'lunch' | 'dinner', label: string, def: string) => (
    <div className="field">
      <span className="field__label" style={{ flex: 1 }}>{label}</span>
      {r.meals[k] && <input type="time" className="date-input" style={{ flex: 'none' }} value={r.meals[k]} onChange={(e) => set({ meals: { ...r.meals, [k]: e.target.value } })} />}
      <Toggle label={label} on={!!r.meals[k]} onChange={(on) => set({ meals: { ...r.meals, [k]: on ? def : undefined } })} />
    </div>
  )

  return (
    <main className="screen screen--form">
      <TopBar back="Profil" backTo="/profile" title="Erinnerungen" />
      <Section
        title="Push-Mitteilungen"
        footer={
          support === 'install'
            ? 'Auf dem iPhone gehen Mitteilungen nur, wenn Plates auf dem Home-Bildschirm liegt: in Safari Teilen → „Zum Home-Bildschirm“, dann Plates von dort öffnen.'
            : support === 'denied'
              ? 'Mitteilungen sind blockiert. Erlaube sie in den iPhone-Einstellungen → Mitteilungen → Plates.'
              : 'Der Text entsteht auf deinem iPhone aus deinen Daten (z. B. „Noch 40 g Eiweiß offen“). Der Push-Server kennt nur die Uhrzeiten – kein Essen, kein Training.'
        }
      >
        <div className="list">
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>Push-Mitteilungen</span>
            <Toggle label="Push-Mitteilungen" on={!!r.push} onChange={(on) => !busy && support !== 'unsupported' && support !== 'install' && togglePush(on)} />
          </div>
          {r.push && (
            <>
              <div className="field">
                <span className="field__label" style={{ flex: 1 }}>Eiweiß-Check am Abend</span>
                {r.proteinCheck && <input type="time" className="date-input" style={{ flex: 'none' }} value={r.proteinCheck} onChange={(e) => set({ proteinCheck: e.target.value })} />}
                <Toggle label="Eiweiß-Check am Abend" on={!!r.proteinCheck} onChange={(on) => set({ proteinCheck: on ? '20:30' : undefined })} />
              </div>
              <div className="field">
                <span className="field__label" style={{ flex: 1 }}>Nach dem Training ans Essen erinnern</span>
                <Toggle label="Nach dem Training ans Essen erinnern" on={!!r.postWorkoutMin} onChange={(on) => set({ postWorkoutMin: on ? 30 : undefined })} />
              </div>
              <Row
                leading={<BellRing size={20} />}
                title="Test-Mitteilung senden"
                variant="accent"
                onClick={async () => {
                  try {
                    await testPush()
                    toast('Gesendet – kommt in ein paar Sekunden')
                  } catch (e) {
                    toast(e instanceof Error ? e.message : 'Fehler')
                  }
                }}
              />
            </>
          )}
        </div>
      </Section>
      <Section title="Trainingstage">
        <div className="weekday-pick">
          {WEEKDAYS.map((d, i) => (
            <button
              key={d}
              className={r.trainingDays.includes(i) ? 'active' : ''}
              aria-pressed={r.trainingDays.includes(i)}
              onClick={() => set({ trainingDays: r.trainingDays.includes(i) ? r.trainingDays.filter((x) => x !== i) : [...r.trainingDays, i].sort() })}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="list" style={{ marginTop: 8 }}>
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>Uhrzeit</span>
            <input type="time" className="date-input" style={{ flex: 'none' }} value={r.trainingTime} onChange={(e) => set({ trainingTime: e.target.value })} />
          </div>
        </div>
      </Section>
      <Section title="Mahlzeiten & Gewicht">
        <div className="list">
          {mealRow('breakfast', 'Frühstück eintragen', '08:00')}
          {mealRow('lunch', 'Mittagessen eintragen', '12:30')}
          {mealRow('dinner', 'Abendessen eintragen', '19:00')}
          <div className="field">
            <span className="field__label" style={{ flex: 1 }}>Morgens wiegen</span>
            {r.weighIn && <input type="time" className="date-input" style={{ flex: 'none' }} value={r.weighIn} onChange={(e) => set({ weighIn: e.target.value })} />}
            <Toggle label="Morgens wiegen" on={!!r.weighIn} onChange={(on) => set({ weighIn: on ? '07:00' : undefined })} />
          </div>
        </div>
      </Section>
      <Section title="Alternative: Kalender" footer="Plates legt wiederkehrende Termine mit Hinweis in deinem iPhone-Kalender an. Antippen öffnet direkt die App. Bei Änderungen einfach erneut hinzufügen und die alten Termine löschen.">
        <button
          className="btn btn--primary btn--block"
          onClick={async () => {
            const { downloadReminderCalendar } = await import('../lib/reminders')
            const n = await downloadReminderCalendar(r)
            toast(n ? 'Kalenderdatei erstellt – „Alle hinzufügen“ tippen' : 'Keine Erinnerung ausgewählt')
          }}
        >
          <CalendarPlus size={20} /> Zum Kalender hinzufügen
        </button>
      </Section>

    </main>
  )
}
