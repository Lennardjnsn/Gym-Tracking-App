import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { TabBar } from './components/TabBar'
import { ToastProvider } from './components/toast'
import { db } from './db/db'
import { DEFAULT_SETTINGS } from './db/types'
import { ExerciseDetailPage } from './pages/ExerciseDetailPage'
import { ExerciseFormPage } from './pages/ExerciseFormPage'
import { ArchivedExercisesPage, ExercisesPage } from './pages/ExercisesPage'
import { StatsPage } from './pages/PlaceholderPages'
import { HistoryPage, WorkoutDetailPage } from './pages/HistoryPages'
import { ActiveWorkoutBanner, TrainingPage } from './pages/TrainingPage'
import { WorkoutPage } from './pages/WorkoutPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { RoutineEditorPage } from './pages/RoutinePages'
import { RestTimerProvider } from './components/RestTimer'
import { ProfilePage } from './pages/ProfilePage'

const TAB_ROOTS = ['/training', '/history', '/exercises', '/stats', '/profile']

function useApplyTheme() {
  // Read the stored value directly: while it is loading we keep whatever index.html applied,
  // instead of briefly forcing the default theme.
  const theme = useLiveQuery(async () => (await db.settings.get('app'))?.theme ?? DEFAULT_SETTINGS.theme, [])
  useEffect(() => {
    if (!theme) return
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'light' : 'dark') : theme
      document.documentElement.dataset.theme = resolved
      // Mirrored to localStorage so index.html can apply it before React loads (no flash).
      localStorage.setItem('setlist-theme', theme)
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', resolved === 'light' ? '#f2f2f7' : '#0b0b0c')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

function Shell() {
  useApplyTheme()
  const { pathname } = useLocation()
  const showTabs = TAB_ROOTS.includes(pathname)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Navigate to="/training" replace />} />
        <Route path="/training" element={<TrainingPage />} />
        <Route path="/workout" element={<WorkoutPage />} />
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/routines/:id" element={<RoutineEditorPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/history/:id" element={<WorkoutDetailPage />} />
        <Route path="/exercises" element={<ExercisesPage />} />
        <Route path="/exercises/new" element={<ExerciseFormPage />} />
        <Route path="/exercises/archived" element={<ArchivedExercisesPage />} />
        <Route path="/exercises/:id" element={<ExerciseDetailPage />} />
        <Route path="/exercises/:id/edit" element={<ExerciseFormPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/training" replace />} />
      </Routes>
      {showTabs && pathname !== '/training' && <ActiveWorkoutBanner />}
      {showTabs && <TabBar />}
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <ToastProvider>
        <RestTimerProvider>
          <Shell />
        </RestTimerProvider>
      </ToastProvider>
    </HashRouter>
  )
}
