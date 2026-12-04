import { ClipboardList, Play } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useNow } from '../components/RestTimer'
import { EmptyState, LargeTitle, Section } from '../components/ui'
import { startWorkout, useActiveWorkout } from '../db/workouts'
import { formatDuration } from '../lib/format'

export function TrainingPage() {
  const navigate = useNavigate()
  const active = useActiveWorkout()
  const now = useNow(!!active, 1000)

  const start = async () => {
    await startWorkout()
    navigate('/workout')
  }

  return (
    <main className="screen">
      <LargeTitle title="Training" />
      <Section>
        {active ? (
          <button className="btn btn--primary btn--block" onClick={() => navigate('/workout')}>
            <Play size={20} fill="currentColor" />
            {active.name} fortsetzen · {formatDuration((now - active.startedAt) / 1000)}
          </button>
        ) : (
          <button className="btn btn--primary btn--block" onClick={start} disabled={active === undefined}>
            <Play size={20} fill="currentColor" />
            Leeres Training starten
          </button>
        )}
      </Section>
      <Section title="Meine Pläne">
        <div className="card">
          <EmptyState
            icon={<ClipboardList />}
            title="Pläne kommen in Phase 3"
            text="Dann legst du Pläne wie Push, Pull oder Beine an und startest sie mit einem Tipp."
          />
        </div>
      </Section>
    </main>
  )
}

/** Small "workout running" banner above the tab bar. */
export function ActiveWorkoutBanner() {
  const navigate = useNavigate()
  const active = useActiveWorkout()
  const now = useNow(!!active, 1000)
  if (!active) return null
  return (
    <button className="active-banner" onClick={() => navigate('/workout')}>
      <Play size={18} fill="currentColor" />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{active.name} läuft</span>
      <span className="active-banner__time">{formatDuration((now - active.startedAt) / 1000)}</span>
    </button>
  )
}
