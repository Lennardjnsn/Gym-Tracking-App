import { useLiveQuery } from 'dexie-react-hooks'
import { Download, Minus, Plus, Sparkles, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { EQUIPMENT_ACCESS_LABELS, EXPERIENCE_LABELS, GOAL_LABELS } from '../lib/planGenerator'
import { useRef, useState } from 'react'
import { ConfirmSheet, LargeTitle, Row, Section, Segmented, Toggle } from '../components/ui'
import { useToast } from '../components/toast'
import { type BackupSummary, exportBackup, parseBackup, restoreBackup } from '../db/backup'
import { db } from '../db/db'
import { updateSettings, useSettings } from '../db/settings'
import type { ThemeSetting } from '../db/types'
import { formatNumber, formatRest } from '../lib/format'
import { weeklyGoalOf } from '../lib/gamification'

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

  return (
    <main className="screen">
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
          Setlist · Version {__APP_VERSION__}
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
