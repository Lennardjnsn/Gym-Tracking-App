import { CalendarDays, ChartColumn, ClipboardList, Play } from 'lucide-react'
import { EmptyState, LargeTitle, Section } from '../components/ui'

export function TrainingPage() {
  return (
    <main className="screen">
      <LargeTitle title="Training" />
      <Section>
        <button className="btn btn--primary btn--block" disabled>
          <Play size={20} fill="currentColor" />
          Leeres Training starten
        </button>
        <p className="hint" style={{ textAlign: 'center', marginTop: 8 }}>
          Das Live-Training kommt in Phase 2.
        </p>
      </Section>
      <Section title="Meine Pläne">
        <div className="card">
          <EmptyState
            icon={<ClipboardList />}
            title="Noch keine Pläne"
            text="Hier legst du bald Pläne wie Push, Pull oder Beine an und startest sie mit einem Tipp."
          />
        </div>
      </Section>
    </main>
  )
}

export function HistoryPage() {
  return (
    <main className="screen">
      <LargeTitle title="Verlauf" />
      <EmptyState
        icon={<CalendarDays />}
        title="Noch keine Trainings"
        text="Jedes abgeschlossene Training landet hier, mit Kalender und allen Details."
      />
    </main>
  )
}

export function StatsPage() {
  return (
    <main className="screen">
      <LargeTitle title="Statistik" />
      <EmptyState
        icon={<ChartColumn />}
        title="Bald verfügbar"
        text="Rekorde, Kraftentwicklung, Sätze pro Muskel und Woche, und Hinweise, wenn du stagnierst."
      />
    </main>
  )
}
