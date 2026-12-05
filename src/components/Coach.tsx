import { AlertTriangle, ChevronRight, Lightbulb, Sparkles, Trophy } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dateToTime } from '../db/body'
import { useLiveQuery } from 'dexie-react-hooks'
import { computeCoach, loadCoachInput, type CoachReport, type Insight, type WeekStats } from '../lib/coach'
import { formatNumber } from '../lib/format'

const TONE_ICON = {
  win: <Trophy size={18} />,
  tip: <Lightbulb size={18} />,
  warn: <AlertTriangle size={18} />,
}
const TONE_LABEL = { win: 'Erfolg', tip: 'Tipp', warn: 'Achtung' }

export function InsightCard({ insight, compact }: { insight: Insight; compact?: boolean }) {
  const navigate = useNavigate()
  const go = insight.action ? () => navigate(insight.action!.path) : undefined
  return (
    <div className={`insight insight--${insight.tone}${compact ? ' insight--compact' : ''}`}>
      <span className="insight__icon" aria-label={TONE_LABEL[insight.tone]}>{TONE_ICON[insight.tone]}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <b className="insight__title">{insight.title}</b>
        <p className="insight__text">{insight.text}</p>
        {insight.action && (
          <button className="insight__action" onClick={go}>
            {insight.action.label} <ChevronRight size={14} />
          </button>
        )}
      </div>
    </div>
  )
}

/** Compact coach box for the Training / Nutrition pages. */
export function CoachBox({ insights, more = '/stats' }: { insights: Insight[]; more?: string }) {
  const navigate = useNavigate()
  if (!insights.length) return null
  return (
    <div className="coach-box">
      <div className="coach-box__head">
        <span><Sparkles size={15} /> Dein Coach</span>
        <button className="section__action" onClick={() => navigate(more)}>Alle Tipps</button>
      </div>
      {insights.map((i) => (
        <InsightCard key={i.id} insight={i} compact />
      ))}
    </div>
  )
}

// ───────────────────────── weekly comparison ─────────────────────────

const fmtVol = (v: number) => (v >= 10000 ? `${formatNumber(Math.round(v / 100) / 10)} t` : `${formatNumber(Math.round(v))} kg`)

function Delta({ now, prev, invert, unit = '' }: { now?: number; prev?: number; invert?: boolean; unit?: string }) {
  if (now == null || prev == null || prev === 0) return null
  const d = now - prev
  if (Math.abs(d) < 1e-9) return <span className="delta">±0</span>
  const good = invert ? d < 0 : d > 0
  const pct = Math.abs(d / prev)
  const txt = unit ? `${d > 0 ? '+' : '−'}${formatNumber(Math.round(Math.abs(d) * 10) / 10)}${unit}` : `${d > 0 ? '+' : '−'}${Math.round(pct * 100)} %`
  return <span className={`delta ${good ? 'up' : 'down'}`}>{txt}</span>
}

export function WeekReview({ r }: { r: CoachReport }) {
  const a: WeekStats = r.lastWeek
  const b: WeekStats = r.thisWeek
  const so = r.lastWeekSoFar
  const rows: { label: string; prev?: string; now?: string; delta?: React.ReactNode }[] = [
    { label: 'Trainings', prev: `${a.workouts}`, now: `${b.workouts} / ${r.weeklyGoal}` },
    { label: 'Sätze', prev: formatNumber(a.sets), now: formatNumber(b.sets), delta: <Delta now={b.sets} prev={so.sets} /> },
    { label: 'Volumen', prev: fmtVol(a.volumeKg), now: fmtVol(b.volumeKg), delta: <Delta now={b.volumeKg} prev={so.volumeKg} /> },
    { label: 'Rekorde', prev: `${a.prs}`, now: `${b.prs}` },
  ]
  if (a.daysLogged || b.daysLogged) {
    rows.push(
      { label: 'Ø kcal', prev: a.kcalAvg != null ? formatNumber(Math.round(a.kcalAvg)) : '–', now: b.kcalAvg != null ? formatNumber(Math.round(b.kcalAvg)) : '–' },
      { label: 'Ø Eiweiß', prev: a.proteinAvg != null ? `${formatNumber(Math.round(a.proteinAvg))} g` : '–', now: b.proteinAvg != null ? `${formatNumber(Math.round(b.proteinAvg))} g` : '–' },
      { label: 'Eiweißziel erreicht', prev: `${a.proteinOnTarget}/${a.daysLogged} Tage`, now: `${b.proteinOnTarget}/${b.daysLogged} Tage` },
    )
  }
  if (a.weightAvg != null || b.weightAvg != null) {
    rows.push({
      label: 'Ø Gewicht',
      prev: a.weightAvg != null ? `${formatNumber(Math.round(a.weightAvg * 10) / 10)} kg` : '–',
      now: b.weightAvg != null ? `${formatNumber(Math.round(b.weightAvg * 10) / 10)} kg` : '–',
      delta: <Delta now={b.weightAvg} prev={a.weightAvg} unit=" kg" invert={r.goal === 'fat_loss'} />,
    })
  }
  return (
    <div className="card review">
      <div className="review__row review__head">
        <span />
        <span>Vorwoche</span>
        <span>Diese Woche</span>
      </div>
      {rows.map((row) => (
        <div key={row.label} className="review__row">
          <span className="review__label">{row.label}</span>
          <span className="review__prev">{row.prev}</span>
          <span className="review__now">
            {row.now} {row.delta}
          </span>
        </div>
      ))}
      <p className="hint" style={{ margin: '8px 0 0' }}>Pfeile vergleichen mit der Vorwoche bis zum gleichen Wochentag. Ernährung ohne den heutigen Tag.</p>
    </div>
  )
}

// ───────────────────────── charts ─────────────────────────

const shortDate = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric' })
const weekdayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short' })
const longDay = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

/** Workouts per week for the last 8 weeks, with the weekly goal as a line. */
export function WeeksChart({ r }: { r: CoachReport }) {
  const [sel, setSel] = useState(r.weeks.length - 1)
  const max = Math.max(r.weeklyGoal + 1, ...r.weeks.map((w) => w.workouts))
  const H = 96
  const w = r.weeks[sel]
  const avg = r.weeks.slice(0, -1).reduce((s, x) => s + x.workouts, 0) / Math.max(1, r.weeks.length - 1)
  return (
    <div className="card chart">
      <div className="chart__readout">
        <b>{w.workouts} {w.workouts === 1 ? 'Training' : 'Trainings'}</b>
        <span>{sel === r.weeks.length - 1 ? 'diese Woche' : `Woche ab ${shortDate.format(w.start)}`} · {fmtVol(w.volumeKg)} Volumen</span>
      </div>
      <div className="bars" style={{ height: H }} role="img" aria-label={`Trainings pro Woche, Durchschnitt ${formatNumber(Math.round(avg * 10) / 10)}`}>
        <div className="bars__goal" style={{ bottom: (r.weeklyGoal / max) * H }}>
          <span>Ziel {r.weeklyGoal}</span>
        </div>
        {r.weeks.map((wk, i) => (
          <button key={wk.start} className={`bars__col${i === sel ? ' sel' : ''}`} onClick={() => setSel(i)} aria-label={`Woche ab ${shortDate.format(wk.start)}: ${wk.workouts}`}>
            <i className={wk.workouts >= r.weeklyGoal ? 'met' : ''} style={{ height: Math.max(wk.workouts ? 4 : 2, (wk.workouts / max) * H) }} />
          </button>
        ))}
      </div>
      <div className="bars__labels">
        {r.weeks.map((wk, i) => (
          <span key={wk.start} className={i === sel ? 'sel' : ''}>{i === r.weeks.length - 1 ? 'jetzt' : shortDate.format(wk.start)}</span>
        ))}
      </div>
      <p className="hint" style={{ margin: '8px 0 0' }}>Ø {formatNumber(Math.round(avg * 10) / 10)} Trainings pro Woche · Tippe auf eine Woche für Details.</p>
    </div>
  )
}

/** Hard sets per muscle region in the last 7 days, with the 10–20 sweet spot. */
export function MuscleBars({ r }: { r: CoachReport }) {
  const max = Math.max(22, ...r.muscles.map((m) => m.sets))
  const pct = (v: number) => `${(v / max) * 100}%`
  return (
    <div className="card">
      {r.muscles.map((m) => (
        <div key={m.id} className="mbar">
          <span className="mbar__label">{m.label}</span>
          <div className="mbar__track">
            <div className="mbar__band" style={{ left: pct(10), width: pct(10) }} />
            {m.sets > 0 && <i style={{ width: pct(m.sets) }} />}
          </div>
          <b className="mbar__val">{formatNumber(m.sets)}</b>
        </div>
      ))}
      <p className="hint" style={{ margin: '10px 0 0' }}>
        Sätze der letzten 7 Tage (Hilfsmuskeln zählen halb). Der helle Bereich zeigt 10–20 Sätze – ideal für Muskelaufbau.
      </p>
    </div>
  )
}

/** Calories per day for the last 7 days vs. target, protein goal as dots. */
export function NutritionWeek({ r }: { r: CoachReport }) {
  const [sel, setSel] = useState(r.nutrition.length - 1)
  const H = 96
  const max = Math.max(1, ...r.nutrition.map((d) => Math.max(d.kcal, d.targetKcal ?? 0))) * 1.08
  const d = r.nutrition[sel]
  const hitP = (x: (typeof r.nutrition)[number]) => x.targetProtein != null && x.protein >= x.targetProtein * 0.9
  return (
    <div className="card chart">
      <div className="chart__readout">
        <b>{d.logged ? `${formatNumber(Math.round(d.kcal))} kcal` : 'Nichts eingetragen'}</b>
        <span>
          {longDay.format(dateToTime(d.date))}
          {d.targetKcal ? ` · Ziel ${formatNumber(d.targetKcal)}` : ''}
          {d.logged ? ` · ${formatNumber(Math.round(d.protein))}${d.targetProtein ? `/${formatNumber(d.targetProtein)}` : ''} g Eiweiß` : ''}
        </span>
      </div>
      <div className="bars" style={{ height: H }}>
        {r.nutrition.map((x, i) => (
          <button key={x.date} className={`bars__col${i === sel ? ' sel' : ''}`} onClick={() => setSel(i)} aria-label={`${x.date}: ${Math.round(x.kcal)} kcal`}>
            {x.targetKcal != null && <em className="bars__target" style={{ bottom: (x.targetKcal / max) * H }} />}
            <i className={x.logged ? 'met' : 'empty'} style={{ height: x.logged ? Math.max(4, (x.kcal / max) * H) : 2 }} />
          </button>
        ))}
      </div>
      <div className="bars__labels">
        {r.nutrition.map((x, i) => (
          <span key={x.date} className={i === sel ? 'sel' : ''}>{i === r.nutrition.length - 1 ? 'heute' : weekdayFmt.format(dateToTime(x.date)).slice(0, 2)}</span>
        ))}
      </div>
      <div className="bars__labels protein-dots" aria-label="Eiweißziel erreicht">
        {r.nutrition.map((x) => (
          <span key={x.date}><i className={hitP(x) ? 'hit' : x.logged ? 'miss' : ''} /></span>
        ))}
      </div>
      <p className="hint" style={{ margin: '8px 0 0' }}>Balken = gegessen, Strich = Kalorienziel, gefüllter Punkt = Eiweißziel erreicht.</p>
    </div>
  )
}

export function useCoach(): CoachReport | undefined {
  return useLiveQuery(async () => computeCoach(await loadCoachInput()), [])
}
