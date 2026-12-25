import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/components/ui/ToastProvider'
import { ClinicProvider } from '@/store/ClinicProvider'
import { SessionProvider } from '@/store/SessionProvider'
import { AppShell } from '@/components/layout/AppShell'
import CalendarPage from '@/pages/CalendarPage'

const WaitingRoom = lazy(() => import('@/pages/WaitingRoom'))
const Patients = lazy(() => import('@/pages/Patients'))
const Chart = lazy(() => import('@/pages/Chart'))
const Visit = lazy(() => import('@/pages/Visit'))
const Prescriptions = lazy(() => import('@/pages/Prescriptions'))
const Doctors = lazy(() => import('@/pages/Doctors'))
const Reminders = lazy(() => import('@/pages/Reminders'))
const Settings = lazy(() => import('@/pages/Settings'))
const BookOnline = lazy(() => import('@/pages/BookOnline'))
const WaitingScreen = lazy(() => import('@/pages/WaitingScreen'))

export default function App() {
  return (
    <ToastProvider>
      <ClinicProvider>
        <SessionProvider>
          <Suspense fallback={<p className="p-8 text-muted">Opening…</p>}>
            <Routes>
              <Route path="book" element={<BookOnline />} />
              <Route path="screen" element={<WaitingScreen />} />
              <Route element={<AppShell />}>
                <Route index element={<CalendarPage />} />
                <Route path="waiting-room" element={<WaitingRoom />} />
                <Route path="patients" element={<Patients />} />
                <Route path="patients/:id" element={<Chart />} />
                <Route path="visit/:id" element={<Visit />} />
                <Route path="prescriptions" element={<Prescriptions />} />
                <Route path="doctors" element={<Doctors />} />
                <Route path="reminders" element={<Reminders />} />
                <Route path="settings" element={<Settings />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </SessionProvider>
      </ClinicProvider>
    </ToastProvider>
  )
}
