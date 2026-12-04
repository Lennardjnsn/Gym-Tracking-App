import { ChartColumn } from 'lucide-react'
import { EmptyState, LargeTitle } from '../components/ui'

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
