import { Play } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { startRoutine } from '../db/routines'
import { discardWorkout, getActiveWorkout, startWorkout } from '../db/workouts'
import { useRestTimer } from './RestTimer'
import { Sheet } from './ui'

/**
 * Starting is always possible. If a workout is still running, ask whether to
 * continue it or discard it and start the new one.
 */
export function useStartWorkout() {
  const navigate = useNavigate()
  const rest = useRestTimer()
  const [conflict, setConflict] = useState<{ runningName: string; runningId: string; routineId?: string } | null>(null)

  const begin = async (routineId?: string) => {
    if (routineId) await startRoutine(routineId)
    else await startWorkout()
    navigate('/workout')
  }

  const start = async (routineId?: string) => {
    const active = await getActiveWorkout()
    if (active) setConflict({ runningName: active.name, runningId: active.id, routineId })
    else await begin(routineId)
  }

  const element = (
    <Sheet open={!!conflict} onClose={() => setConflict(null)}>
      {conflict && (
        <div className="stack" style={{ paddingTop: 8 }}>
          <div style={{ textAlign: 'center', padding: '4px 8px 8px' }}>
            <div style={{ fontWeight: 600, fontSize: 17 }}>„{conflict.runningName}“ läuft noch</div>
            <div className="hint" style={{ marginTop: 6, fontSize: 14 }}>
              Möchtest du es fortsetzen oder verwerfen und neu starten?
            </div>
          </div>
          <button
            className="btn btn--primary btn--block"
            onClick={() => {
              setConflict(null)
              navigate('/workout')
            }}
          >
            <Play size={18} fill="currentColor" /> Fortsetzen
          </button>
          <button
            className="btn btn--block btn--danger"
            onClick={async () => {
              const c = conflict
              setConflict(null)
              rest.stop()
              await discardWorkout(c.runningId)
              await begin(c.routineId)
            }}
          >
            Verwerfen & neu starten
          </button>
          <button className="btn btn--block" onClick={() => setConflict(null)}>
            Abbrechen
          </button>
        </div>
      )}
    </Sheet>
  )

  return { start, element }
}
