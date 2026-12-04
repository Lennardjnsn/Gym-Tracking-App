import {
  ClipboardList, Dumbbell, Flame, Footprints, Moon, Scale, Sunrise, Target, Trophy, Weight,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { formatNumber } from '../lib/format'
import { type Achievement, type BadgeIcon, type GameStats } from '../lib/gamification'

const ICONS: Record<BadgeIcon, (size: number) => ReactNode> = {
  start: (s) => <Footprints size={s} />,
  dumbbell: (s) => <Dumbbell size={s} />,
  flame: (s) => <Flame size={s} />,
  trophy: (s) => <Trophy size={s} />,
  weight: (s) => <Weight size={s} />,
  sunrise: (s) => <Sunrise size={s} />,
  moon: (s) => <Moon size={s} />,
  target: (s) => <Target size={s} />,
  clipboard: (s) => <ClipboardList size={s} />,
  scale: (s) => <Scale size={s} />,
}

export const badgeIcon = (icon: BadgeIcon, size = 22) => ICONS[icon](size)

const DAYS = ['M', 'D', 'M', 'D', 'F', 'S', 'S']

/** Ring for "x of goal workouts this week". */
export function WeekRing({ done, goal, size = 76 }: { done: number; goal: number; size?: number }) {
  const r = size / 2 - 6
  const c = 2 * Math.PI * r
  const frac = Math.min(1, done / goal)
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${done} von ${goal} Trainings diese Woche`}>
      <circle cx={size / 2} cy={size / 2} r={r} className="ring__track" />
      {frac > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className="ring__fill"
          strokeDasharray={`${c * frac} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="ring__text">
        {done}/{goal}
      </text>
    </svg>
  )
}

export function WeekDots({ days }: { days: boolean[] }) {
  const today = (new Date().getDay() + 6) % 7
  return (
    <div className="week-dots">
      {DAYS.map((l, i) => (
        <div key={i} className="week-dots__day">
          <div className={`week-dots__dot${days[i] ? ' done' : ''}${i === today ? ' today' : ''}`} />
          <span>{l}</span>
        </div>
      ))}
    </div>
  )
}

export function XpBar({ g }: { g: GameStats }) {
  const frac = (g.xp - g.levelFloor) / (g.levelCeil - g.levelFloor)
  return (
    <div>
      <div className="xp__head">
        <span>
          <b>Level {g.level}</b> · {g.levelTitle}
        </span>
        <span className="xp__num">
          {formatNumber(g.xp - g.levelFloor)} / {formatNumber(g.levelCeil - g.levelFloor)} XP
        </span>
      </div>
      <div className="xp__track">
        <div className="xp__fill" style={{ width: `${Math.max(2, frac * 100)}%` }} />
      </div>
    </div>
  )
}

/** Compact card for the Training tab. */
export function GameCard({ g, onClick }: { g: GameStats; onClick: () => void }) {
  const left = Math.max(0, g.weeklyGoal - g.thisWeek)
  return (
    <button className="game-card" onClick={onClick}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <WeekRing done={g.thisWeek} goal={g.weeklyGoal} />
        <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <div className="hint" style={{ fontSize: 13 }}>Wochenziel</div>
          <div style={{ fontWeight: 700, fontSize: 17, margin: '1px 0 8px' }}>
            {left === 0 ? 'Geschafft!' : `Noch ${left} ${left === 1 ? 'Training' : 'Trainings'}`}
          </div>
          <WeekDots days={g.weekDays} />
        </div>
        {g.streak > 0 && (
          <div className="streak" aria-label={`${g.streak} Wochen in Folge`}>
            <Flame size={18} />
            <b>{g.streak}</b>
            <span>{g.streak === 1 ? 'Woche' : 'Wochen'}</span>
          </div>
        )}
      </div>
      <div style={{ marginTop: 14 }}>
        <XpBar g={g} />
      </div>
    </button>
  )
}

export function BadgeGrid({ g, items }: { g: GameStats; items: Achievement[] }) {
  return (
    <div className="badges">
      {items.map((a) => {
        const v = a.value(g)
        const got = v >= a.target
        return (
          <div key={a.id} className={`badge-tile${got ? ' got' : ''}`}>
            <div className="badge-tile__icon">{badgeIcon(a.icon)}</div>
            <div className="badge-tile__title">{a.title}</div>
            <div className="badge-tile__text">{a.text}</div>
            {!got && a.target > 1 && (
              <div className="badge-tile__bar">
                <div style={{ width: `${Math.min(100, (v / a.target) * 100)}%` }} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

