import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ExerciseList } from '../components/ExerciseList'
import { LargeTitle, Row, Section, TopBar } from '../components/ui'
import { db } from '../db/db'

export function ExercisesPage() {
  const navigate = useNavigate()
  const archivedCount = useLiveQuery(() => db.exercises.filter((e) => e.archived).count(), [])

  return (
    <main className="screen">
      <TopBar back="Training" backTo="/training" />
      <LargeTitle
        title="Übungen"
        action={
          <button className="icon-btn icon-btn--filled" aria-label="Neue Übung" onClick={() => navigate('/exercises/new')}>
            <Plus size={22} strokeWidth={2.4} />
          </button>
        }
      />
      <ExerciseList onSelect={(ex) => navigate(`/exercises/${ex.id}`)} />

      {!!archivedCount && (
        <Section>
          <div className="list">
            <Row
              leading={<Archive size={20} style={{ color: 'var(--text-2)' }} />}
              title="Archivierte Übungen"
              value={archivedCount}
              chevron
              onClick={() => navigate('/exercises/archived')}
            />
          </div>
        </Section>
      )}
    </main>
  )
}

export function ArchivedExercisesPage() {
  const navigate = useNavigate()
  return (
    <main className="screen screen--no-tabbar">
      <TopBar back="Übungen" title="Archiviert" />
      <p className="hint" style={{ margin: '0 4px 16px' }}>
        Archivierte Übungen tauchen bei der Auswahl nicht mehr auf. Ihr Verlauf bleibt vollständig erhalten.
      </p>
      <ExerciseList showArchived onSelect={(ex) => navigate(`/exercises/${ex.id}`)} />
    </main>
  )
}
