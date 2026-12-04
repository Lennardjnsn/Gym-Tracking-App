import { ChartColumn, CircleUser, Dumbbell, History, Library } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const TABS = [
  { to: '/training', label: 'Training', Icon: Dumbbell },
  { to: '/history', label: 'Verlauf', Icon: History },
  { to: '/exercises', label: 'Übungen', Icon: Library },
  { to: '/stats', label: 'Statistik', Icon: ChartColumn },
  { to: '/profile', label: 'Profil', Icon: CircleUser },
]

export function TabBar() {
  return (
    <nav className="tabbar" aria-label="Hauptnavigation">
      {TABS.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} className={({ isActive }) => `tabbar__item${isActive ? ' active' : ''}`}>
          <Icon size={24} strokeWidth={1.9} />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
