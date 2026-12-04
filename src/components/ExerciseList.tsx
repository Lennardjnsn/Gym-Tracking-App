import { useLiveQuery } from 'dexie-react-hooks'
import { CircleCheck, Circle, Search, Star, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { db } from '../db/db'
import type { Exercise } from '../db/types'
import { EQUIPMENT_LABELS, MUSCLE_LABELS, MUSCLE_ORDER, MUSCLE_REGIONS } from '../lib/labels'
import { Row, Section } from './ui'

const NO_IDS: string[] = []

function matches(ex: Exercise, query: string): boolean {
  if (!query) return true
  const hay = `${ex.name} ${MUSCLE_LABELS[ex.primaryMuscle]} ${EQUIPMENT_LABELS[ex.equipment]}`.toLocaleLowerCase('de')
  return query
    .toLocaleLowerCase('de')
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word))
}

interface ExerciseListProps {
  onSelect: (ex: Exercise) => void
  /** Hide these ids (e.g. the exercise being merged). */
  excludeIds?: string[]
  showArchived?: boolean
  autoFocus?: boolean
  /** Multi-select mode: shows a check circle per row. */
  selectedIds?: string[]
}

/** Searchable, filterable exercise list – shared by the library tab and pickers. */
export function ExerciseList({ onSelect, excludeIds = NO_IDS, showArchived = false, autoFocus, selectedIds }: ExerciseListProps) {
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState<string | null>(null)
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])

  const filtered = useMemo(() => {
    if (!exercises) return []
    const regionMuscles = region ? MUSCLE_REGIONS.find((r) => r.id === region)?.muscles : undefined
    return exercises
      .filter((e) => e.archived === showArchived)
      .filter((e) => !excludeIds.includes(e.id))
      .filter((e) => !regionMuscles || regionMuscles.includes(e.primaryMuscle))
      .filter((e) => matches(e, query.trim()))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  }, [exercises, query, region, showArchived, excludeIds])

  const favorites = filtered.filter((e) => e.favorite)
  const groups = MUSCLE_ORDER.map((m) => ({ muscle: m, items: filtered.filter((e) => e.primaryMuscle === m) })).filter(
    (g) => g.items.length > 0,
  )

  // Inside a muscle group the muscle is already in the header, so only show it where it adds info.
  const renderRow = (ex: Exercise, withMuscle = false) => (
    <Row
      key={ex.id}
      title={ex.name}
      sub={withMuscle ? `${MUSCLE_LABELS[ex.primaryMuscle]} · ${EQUIPMENT_LABELS[ex.equipment]}` : EQUIPMENT_LABELS[ex.equipment]}
      trailing={
        selectedIds ? (
          selectedIds.includes(ex.id) ? (
            <CircleCheck size={24} style={{ color: 'var(--accent)' }} />
          ) : (
            <Circle size={24} style={{ color: 'var(--text-3)' }} />
          )
        ) : ex.favorite ? (
          <Star size={16} fill="currentColor" style={{ color: 'var(--accent)' }} />
        ) : undefined
      }
      onClick={() => onSelect(ex)}
    />
  )

  return (
    <>
      <label className="search">
        <Search size={18} />
        <input
          type="search"
          placeholder="Übung suchen"
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => setQuery(e.target.value)}
          enterKeyHint="search"
        />
        {query && (
          <button type="button" aria-label="Suche leeren" onClick={() => setQuery('')}>
            <X size={18} />
          </button>
        )}
      </label>

      {!showArchived && (
        <div className="chips">
          <button className={`chip${region === null ? ' active' : ''}`} onClick={() => setRegion(null)}>
            Alle
          </button>
          {MUSCLE_REGIONS.map((r) => (
            <button
              key={r.id}
              className={`chip${region === r.id ? ' active' : ''}`}
              onClick={() => setRegion(region === r.id ? null : r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}

      {exercises && filtered.length === 0 && (
        <p className="hint" style={{ textAlign: 'center', padding: '32px 0' }}>
          {showArchived ? 'Keine archivierten Übungen.' : 'Keine Übung gefunden.'}
        </p>
      )}

      {favorites.length > 0 && !query && (
        <Section title="Favoriten">
          <div className="list">{favorites.map((ex) => renderRow(ex, true))}</div>
        </Section>
      )}

      {groups.map((g) => (
        <Section key={g.muscle} title={MUSCLE_LABELS[g.muscle]} aside={<span>{g.items.length}</span>}>
          <div className="list">{g.items.map((ex) => renderRow(ex))}</div>
        </Section>
      ))}
    </>
  )
}
