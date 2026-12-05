import { Apple, ChartColumn, CircleUser, Dumbbell, History } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { lastPathByTab, type TabRoot, tabFor } from '../lib/nav'

const TABS: { to: TabRoot; label: string; Icon: typeof Dumbbell }[] = [
  { to: '/training', label: 'Training', Icon: Dumbbell },
  { to: '/nutrition', label: 'Ernährung', Icon: Apple },
  { to: '/history', label: 'Verlauf', Icon: History },
  { to: '/stats', label: 'Fortschritt', Icon: ChartColumn },
  { to: '/profile', label: 'Profil', Icon: CircleUser },
]

/**
 * Same bottom bar on every screen. Like iOS: tapping another tab returns to where you
 * were in that tab; tapping the current tab again goes to its start page.
 */
export function TabBar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const current = tabFor(pathname)

  return (
    <nav className="tabbar" aria-label="Hauptnavigation">
      {TABS.map(({ to, label, Icon }) => {
        const active = current === to
        return (
          <button
            key={to}
            className={`tabbar__item${active ? ' active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              if (active) {
                if (pathname !== to) navigate(to)
                else window.scrollTo({ top: 0, behavior: 'smooth' })
              } else {
                navigate(lastPathByTab.get(to) ?? to)
              }
            }}
          >
            <Icon size={24} strokeWidth={1.9} />
            {label}
          </button>
        )
      })}
    </nav>
  )
}
