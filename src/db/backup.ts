import { ALL_TABLES, db } from './db'

const FORMAT = 'setlist-backup'
const FORMAT_VERSION = 1

interface BackupFile {
  format: typeof FORMAT
  version: number
  exportedAt: string
  data: Record<(typeof ALL_TABLES)[number], unknown[]>
}

export async function createBackup(): Promise<BackupFile> {
  const entries = await Promise.all(ALL_TABLES.map(async (t) => [t, await db.table(t).toArray()] as const))
  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    data: Object.fromEntries(entries) as BackupFile['data'],
  }
}

/** Opens the iOS share sheet (→ "In Dateien sichern" / iCloud Drive) or falls back to a download. */
export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const backup = await createBackup()
  const date = new Date().toISOString().slice(0, 10)
  const fileName = `setlist-backup-${date}.json`
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' })
  const file = new File([blob], fileName, { type: 'application/json' })

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Setlist Backup' })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
      // fall through to download
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}

export interface BackupSummary {
  exportedAt: string
  counts: Record<string, number>
}

export function parseBackup(text: string): { backup: BackupFile; summary: BackupSummary } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Die Datei ist kein gültiges Backup (kein JSON).')
  }
  const b = parsed as Partial<BackupFile>
  if (b?.format !== FORMAT || typeof b.data !== 'object' || b.data === null) {
    throw new Error('Die Datei ist kein Setlist-Backup.')
  }
  if ((b.version ?? 0) > FORMAT_VERSION) {
    throw new Error('Das Backup stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren.')
  }
  const counts: Record<string, number> = {}
  for (const t of ALL_TABLES) {
    const rows = (b.data as Record<string, unknown>)[t]
    if (rows !== undefined && !Array.isArray(rows)) throw new Error(`Ungültige Daten in „${t}“.`)
    counts[t] = Array.isArray(rows) ? rows.length : 0
  }
  return { backup: b as BackupFile, summary: { exportedAt: b.exportedAt ?? '', counts } }
}

/** Replaces ALL local data with the backup's content. */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ALL_TABLES) {
      await db.table(t).clear()
      const rows = backup.data[t]
      if (Array.isArray(rows) && rows.length) await db.table(t).bulkAdd(rows)
    }
  })
}
