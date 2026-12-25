import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Armchair, CalendarDays, Check, ChevronDown, Ellipsis, RotateCcw, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { format, todayISO } from '@/lib/dates'
import { appointmentsOn } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession, type Role } from '@/store/SessionProvider'
import { DoctorPhoto, Modal, useNow } from '@/components/ui'
import { StaffNotices } from '@/components/ui/ToastProvider'
import { BookingDialog } from '@/components/booking/BookingDialog'
import { BillDialog } from '@/components/billing/BillDialog'
import { Guide } from './Guide'

interface Tab {
  to: string
  label: string
  deskOnly?: boolean
}
const TABS: Tab[] = [
  { to: '/', label: 'Calendar' },
  { to: '/waiting-room', label: 'Waiting room' },
  { to: '/patients', label: 'Patients' },
  { to: '/prescriptions', label: 'Prescriptions' },
  { to: '/doctors', label: 'Doctors' },
  { to: '/reminders', label: 'Reminders', deskOnly: true },
  { to: '/settings', label: 'Settings', deskOnly: true },
  { to: '/book', label: 'Online booking', deskOnly: true },
]
const PHONE_TABS = [
  { to: '/', label: 'Calendar', icon: CalendarDays },
  { to: '/waiting-room', label: 'Waiting', icon: Armchair },
  { to: '/patients', label: 'Patients', icon: Users },
]

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <img src="favicon.svg" alt="" width={34} height={34} />
      <span className="text-[19px] font-extrabold tracking-[-0.01em]">ClinicCare</span>
    </span>
  )
}

export function AppShell() {
  const { role, setRole, resetAll, booking, billing, openBooking, openBill, select, setDate } = useSession()
  const { state } = useClinic()
  const [more, setMore] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const tabs = TABS.filter((tab) => role === 'desk' || !tab.deskOnly)

  useEffect(() => {
    setMore(false)
    window.scrollTo(0, 0)
  }, [location.pathname])

  const reset = () => {
    setMore(false)
    resetAll()
    navigate('/')
  }

  return (
    <div className={cn('flex flex-col pb-[66px] md:pb-0', location.pathname === '/' ? 'h-dvh' : 'min-h-dvh')}>
      <button
        type="button"
        onClick={() => document.getElementById('main')?.focus()}
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-3"
      >
        Skip to content
      </button>
      <header className="border-b border-line bg-white">
        <div className="flex items-center gap-3 px-4 py-2 lg:px-6">
          <Link to="/" className="flex min-h-[44px] items-center rounded-lg xl:mr-3" aria-label="ClinicCare calendar">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden min-w-0 flex-1 xl:block">
            <Tabs tabs={tabs} />
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Clock />
            <button
              type="button"
              onClick={reset}
              className="hidden min-h-[42px] items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-semibold text-muted hover:bg-paper hover:text-ink md:inline-flex"
            >
              <RotateCcw className="h-4 w-4" aria-hidden /> Reset demo
            </button>
            <RoleMenu
              role={role}
              onPick={(next) => {
                setRole(next)
                // Bring up the person this doctor is seeing, or will see next.
                const mine = appointmentsOn(state, todayISO()).filter((a) => a.doctorId === next)
                const current = mine.find((a) => a.status === 'In Consultation') ?? mine.find((a) => a.status === 'Waiting') ?? mine.find((a) => a.status === 'Confirmed')
                if (next !== 'desk') select(window.innerWidth >= 1280 ? (current?.id ?? null) : null)
                setDate(todayISO())
                if (location.pathname !== '/') navigate('/')
              }}
            />
          </div>
        </div>
        <nav aria-label="Main" className="hidden border-t border-line px-3 py-1 md:block xl:hidden">
          <Tabs tabs={tabs} />
        </nav>
      </header>
      <Guide />
      <main id="main" tabIndex={-1} className={cn('flex min-h-0 flex-1 flex-col outline-none', location.pathname === '/' && 'overflow-y-auto')}>
        <Suspense fallback={<p className="p-8 text-muted">Opening…</p>}>
          <Outlet />
        </Suspense>
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-white md:hidden">
        {PHONE_TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn('flex min-h-[64px] flex-col items-center justify-center gap-0.5 text-sm font-semibold', isActive ? 'text-brand' : 'text-muted')
            }
          >
            <Icon className="h-6 w-6" aria-hidden />
            {label}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMore(true)}
          className="flex min-h-[64px] flex-col items-center justify-center gap-0.5 text-sm font-semibold text-muted"
        >
          <Ellipsis className="h-6 w-6" aria-hidden />
          More
        </button>
      </nav>

      {more && (
        <Modal title="More" onClose={() => setMore(false)}>
          <ul>
            {tabs.slice(3).map((tab) => (
              <li key={tab.to}>
                <Link to={tab.to} className="flex min-h-[48px] items-center rounded-xl px-3 font-semibold hover:bg-paper">
                  {tab.label}
                </Link>
              </li>
            ))}
            <li className="mt-2 border-t border-line pt-2">
              <button type="button" onClick={reset} className="flex min-h-[48px] w-full items-center gap-2 rounded-xl px-3 font-semibold hover:bg-paper">
                <RotateCcw className="h-4 w-4" aria-hidden /> Reset demo
              </button>
            </li>
          </ul>
        </Modal>
      )}
      {booking && <BookingDialog seed={booking} onClose={() => openBooking(null)} />}
      {billing && state.appointments.some((a) => a.id === billing) && (
        <BillDialog key={billing} appointmentId={billing} onClose={() => openBill(null)} />
      )}
      <StaffNotices />
    </div>
  )
}

function Tabs({ tabs }: { tabs: Tab[] }) {
  return (
    <ul className="flex flex-wrap gap-0.5">
      {tabs.map((tab) => (
        <li key={tab.to}>
          <NavLink
            to={tab.to}
            end={tab.to === '/'}
            className={({ isActive }) =>
              cn(
                'flex min-h-[42px] items-center whitespace-nowrap rounded-full px-3 text-[15px] font-semibold',
                isActive ? 'bg-brand-soft text-brand-dark' : 'text-muted hover:text-ink',
              )
            }
          >
            {tab.label}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

function Clock() {
  const now = useNow(5000)
  return <time className="hidden whitespace-nowrap px-2 text-sm font-semibold sm:block">{format(now, 'h:mm a')}</time>
}

function DeskBadge({ size }: { size: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white"
      style={{ width: size, height: size }}
    >
      FD
    </span>
  )
}

function RoleMenu({ role, onPick }: { role: Role; onPick: (role: Role) => void }) {
  const { state } = useClinic()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const doctor = state.doctors.find((d) => d.id === role)

  useEffect(() => {
    if (!open) return
    const away = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    const esc = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      box.current?.querySelector('button')?.focus()
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const option = (id: Role, name: string, note: string, picture: ReactNode) => (
    <li key={id}>
      <button
        type="button"
        aria-pressed={role === id}
        onClick={() => {
          setOpen(false)
          onPick(id)
        }}
        className="flex min-h-[54px] w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-paper"
      >
        {picture}
        <span className="flex-1">
          <span className="block font-semibold leading-tight">{name}</span>
          <span className="block text-sm text-muted">{note}</span>
        </span>
        {role === id && <Check className="h-5 w-5 text-brand" aria-hidden />}
      </button>
    </li>
  )

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Working as ${doctor?.name ?? 'Front desk'}. Switch person`}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[46px] items-center gap-2.5 rounded-full border border-line bg-white py-1 pl-1.5 pr-3 hover:border-brand"
      >
        {doctor ? <DoctorPhoto doctor={doctor} size={30} /> : <DeskBadge size={34} />}
        <span className="whitespace-nowrap text-sm font-semibold">{doctor?.name ?? 'Front desk'}</span>
        <ChevronDown className="h-4 w-4 text-muted" aria-hidden />
      </button>
      {open && (
        <div className="pop-in absolute right-0 z-40 mt-2 w-[300px] rounded-2xl border border-line bg-white p-2 shadow-pop">
          <p className="px-3 pb-1 pt-2 text-sm text-muted">Work as someone else</p>
          <ul>
            {option('desk', 'Front desk', 'Bookings, arrivals and payments', <DeskBadge size={36} />)}
            {state.doctors.map((d) => option(d.id, d.name, d.specialty, <DoctorPhoto doctor={d} size={34} />))}
          </ul>
        </div>
      )}
    </div>
  )
}
