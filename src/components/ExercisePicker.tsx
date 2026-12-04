import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Exercise } from '../db/types'
import { ExerciseList } from './ExerciseList'
import { Sheet } from './ui'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  /** multi: pick several and confirm; single: pick one immediately */
  mode: 'multi' | 'single'
  onPick: (ids: string[]) => void | Promise<void>
  /** Where a newly created exercise should be added, e.g. "workout" or "routine:<id>" */
  addTo?: string
}

export function ExercisePicker({ open, onClose, title, mode, onPick, addTo }: Props) {
  const navigate = useNavigate()
  const [selected, setSelected] = useState<string[]>([])

  useEffect(() => {
    if (open) setSelected([])
  }, [open])

  const onSelect = async (ex: Exercise) => {
    if (mode === 'single') {
      await onPick([ex.id])
      return
    }
    setSelected((s) => (s.includes(ex.id) ? s.filter((x) => x !== ex.id) : [...s, ex.id]))
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      right={
        mode === 'multi' && (
          <button
            className="topbar__btn topbar__btn--strong"
            style={{ height: 'auto', padding: 0 }}
            disabled={selected.length === 0}
            onClick={() => onPick(selected)}
          >
            {selected.length > 0 ? `Hinzufügen (${selected.length})` : 'Hinzufügen'}
          </button>
        )
      }
    >
      {addTo && (
        <button
          className="btn btn--block btn--sm"
          style={{ color: 'var(--accent)', marginBottom: 12, height: 44 }}
          onClick={() => {
            onClose()
            navigate(`/exercises/new?addTo=${encodeURIComponent(addTo)}`)
          }}
        >
          <Plus size={18} /> Neue Übung anlegen
        </button>
      )}
      <ExerciseList selectedIds={mode === 'multi' ? selected : undefined} onSelect={onSelect} />
    </Sheet>
  )
}
