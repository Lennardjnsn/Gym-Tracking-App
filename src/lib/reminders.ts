import type { ReminderSettings } from '../db/types'

const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const pad = (n: number) => String(n).padStart(2, '0')

function nextDateFor(time: string): string {
  const d = new Date()
  const [h, m] = time.split(':').map(Number)
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(h)}${pad(m)}00`
}

const esc = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')

function event(uid: string, title: string, text: string, time: string, url: string, byDay?: number[], minutes = 15) {
  const rrule = byDay?.length ? `RRULE:FREQ=WEEKLY;BYDAY=${byDay.map((d) => DAYS[d]).join(',')}` : 'RRULE:FREQ=DAILY'
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  return [
    'BEGIN:VEVENT',
    `UID:${uid}@setlist`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${nextDateFor(time)}`,
    `DURATION:PT${minutes}M`,
    rrule,
    `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(`${text}\n${url}`)}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
  ].join('\r\n')
}

/** Recurring calendar events with alarms – the iPhone reminds you even when the app is closed. */
export async function downloadReminderCalendar(r: ReminderSettings): Promise<number> {
  const base = `${location.origin}${location.pathname}`
  const events: string[] = []
  if (r.trainingDays.length)
    events.push(event('training', '🏋️ Training (Plateau)', 'Heute ist Trainingstag – dein nächster Plan wartet.', r.trainingTime, `${base}#/training`, r.trainingDays, 60))
  const meals = { breakfast: 'Frühstück', lunch: 'Mittagessen', dinner: 'Abendessen' } as const
  for (const [k, label] of Object.entries(meals) as [keyof typeof meals, string][]) {
    const t = r.meals[k]
    if (t) events.push(event(`meal-${k}`, `🍽️ ${label} eintragen`, 'Kurz in Plateau eintragen – per Foto geht’s am schnellsten.', t, `${base}#/nutrition/add?meal=${k}`))
  }
  if (r.weighIn) events.push(event('weigh', '⚖️ Wiegen (Plateau)', 'Morgens, nüchtern, nach dem Toilettengang.', r.weighIn, `${base}#/stats/body`, undefined, 5))
  if (!events.length) return 0

  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Plateau//DE', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n')
  const blob = new Blob([ics], { type: 'text/calendar' })
  const file = new File([blob], 'plateau-erinnerungen.ics', { type: 'text/calendar' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Plateau Erinnerungen' })
      return events.length
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return events.length
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'plateau-erinnerungen.ics'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return events.length
}
