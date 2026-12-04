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
import { BodyWeightPage, StatsPage } from './pages/StatsPage'
import { ProgramDetailPage, ProgramsPage } from './pages/ProgramPages'
import { AddFoodPage, NutritionPage, NutritionSetupPage } from './pages/NutritionPages'
import { AiSettingsPage, RemindersPage } from './pages/ProfilePage'
import { HistoryPage, WorkoutDetailPage } from './pages/HistoryPages'
import { ActiveWorkoutBanner, TrainingPage } from './pages/TrainingPage'
import { WorkoutEditPage, WorkoutPage } from './pages/WorkoutPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { RoutineEditorPage } from './pages/RoutinePages'
import { RestTimerProvider } from './components/RestTimer'
import { ProfilePage } from './pages/ProfilePage'

import { lastPathByTab, tabFor } from './lib/nav'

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
  const { pathname, search } = useLocation()
  const showTabs = pathname !== '/onboarding'
  const showBanner = showTabs && pathname !== '/training' && pathname !== '/workout' && !pathname.endsWith('/edit') && pathname !== '/nutrition/add'

  useEffect(() => {
    window.scrollTo(0, 0)
    // forms are not worth returning to – remember the screen behind them instead
    if (!/\/(new|edit|add|setup)$/.test(pathname)) lastPathByTab.set(tabFor(pathname), pathname + search)
  }, [pathname, search])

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
        <Route path="/history/:id/edit" element={<WorkoutEditPage />} />
        <Route path="/exercises" element={<ExercisesPage />} />
        <Route path="/exercises/new" element={<ExerciseFormPage />} />
        <Route path="/exercises/archived" element={<ArchivedExercisesPage />} />
        <Route path="/exercises/:id" element={<ExerciseDetailPage />} />
        <Route path="/exercises/:id/edit" element={<ExerciseFormPage />} />
        <Route path="/nutrition" element={<NutritionPage />} />
        <Route path="/nutrition/add" element={<AddFoodPage />} />
        <Route path="/nutrition/setup" element={<NutritionSetupPage />} />
        <Route path="/profile/ai" element={<AiSettingsPage />} />
        <Route path="/profile/reminders" element={<RemindersPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/stats/body" element={<BodyWeightPage />} />
        <Route path="/programs" element={<ProgramsPage />} />
        <Route path="/programs/:id" element={<ProgramDetailPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/training" replace />} />
      </Routes>
      {showBanner && <ActiveWorkoutBanner />}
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
