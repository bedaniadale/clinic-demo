import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { todayISO } from '@/lib/dates'
import type { ID } from '@/types'
import { useClinic } from './ClinicProvider'

/** Who is using the app: the front desk, or one of the doctors. */
export type Role = 'desk' | ID

export interface BookingSeed {
  doctorId?: ID
  date?: string
  start?: string
  patientId?: ID
}

interface SessionValue {
  role: Role
  setRole: (role: Role) => void
  date: string
  setDate: (date: string) => void
  selectedId: ID | null
  select: (id: ID | null) => void
  booking: BookingSeed | null
  openBooking: (seed: BookingSeed | null) => void
  billing: ID | null
  openBill: (appointmentId: ID | null) => void
  guideOpen: boolean
  setGuideOpen: (open: boolean) => void
  resetAll: () => void
}

const SessionContext = createContext<SessionValue | null>(null)
const ROLE_KEY = 'demo-clinic-role'
const GUIDE_KEY = 'demo-clinic-guide-closed'
export const DRAFT_PREFIX = 'demo-clinic-draft-'

const read = (key: string) => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string | null) => {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const { state, resetDemoData } = useClinic()
  const [role, setRoleState] = useState<Role>(() => read(ROLE_KEY) ?? 'desk')
  const [date, setDate] = useState(todayISO)
  const [selectedId, select] = useState<ID | null>(() =>
    window.innerWidth >= 1280 ? state.guideAppointmentId : null,
  )
  const [booking, openBooking] = useState<BookingSeed | null>(null)
  const [billing, openBill] = useState<ID | null>(null)
  const [guideOpen, setGuide] = useState(() => read(GUIDE_KEY) !== 'yes')

  const setRole = useCallback((next: Role) => {
    setRoleState(next)
    write(ROLE_KEY, next)
  }, [])
  const setGuideOpen = useCallback((open: boolean) => {
    setGuide(open)
    write(GUIDE_KEY, open ? null : 'yes')
  }, [])

  const resetAll = useCallback(() => {
    try {
      Object.keys(window.localStorage)
        .filter((key) => key.startsWith(DRAFT_PREFIX))
        .forEach((key) => window.localStorage.removeItem(key))
    } catch {
      // Nothing was stored.
    }
    resetDemoData()
    setRole('desk')
    setGuideOpen(true)
    setDate(todayISO())
    select(window.innerWidth >= 1280 ? state.guideAppointmentId : null)
    openBooking(null)
    openBill(null)
  }, [resetDemoData, setGuideOpen, setRole, state.guideAppointmentId])

  const value = useMemo(
    () => ({
      role, setRole, date, setDate, selectedId, select, booking, openBooking, billing, openBill, guideOpen, setGuideOpen, resetAll,
    }),
    [role, setRole, date, selectedId, booking, billing, guideOpen, setGuideOpen, resetAll],
  )
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside SessionProvider')
  return value
}
