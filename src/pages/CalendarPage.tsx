import { useEffect, useMemo, useState } from 'react'
import { Armchair, Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { Appointment } from '@/types'
import { addDays, format, formatDateLong, formatTime, fromISODate, toISODate, todayISO, weekDates } from '@/lib/dates'
import { doctorWorksOn, isBlocking } from '@/lib/scheduling'
import { cn, focusSoon } from '@/lib/utils'
import { findClinic, findDoctor, findPatient, patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, DoctorPhoto, Modal, Segmented } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'
import { DayGrid, type GridColumn } from '@/components/calendar/DayGrid'
import { AppointmentPanel } from '@/components/calendar/AppointmentPanel'

const KEY = [
  { label: 'Not confirmed', className: 'border-dashed border-[#1d8a85] bg-white', icon: null },
  { label: 'Confirmed', className: 'border-[#d9f0ee] bg-[#d9f0ee]', icon: null },
  { label: 'Arrived', className: 'border-[#1d8a85] bg-[#d9f0ee] text-[#0b4744]', icon: Armchair },
  { label: 'In visit', className: 'border-[#0b4744] bg-[#0b4744]', icon: null },
  { label: 'Finished', className: 'border-[#d9f0ee] bg-[#d9f0ee] text-[#0b4744]', icon: Check },
]

function useWide(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const change = () => setMatch(list.matches)
    change()
    list.addEventListener('change', change)
    return () => list.removeEventListener('change', change)
  }, [query])
  return match
}

export default function CalendarPage() {
  const { state, rescheduleAppointment } = useClinic()
  const { role, date, setDate, selectedId, select, openBooking } = useSession()
  const toast = useToast()
  const phone = !useWide('(min-width: 768px)')
  const docked = useWide('(min-width: 1280px)')
  const [view, setView] = useState<'day' | 'week'>(role === 'desk' ? 'day' : 'week')
  const [place, setPlace] = useState('all')
  const [focusDoctor, setFocusDoctor] = useState(role === 'desk' ? state.doctors[0].id : role)
  const [move, setMove] = useState<{ appointment: Appointment; doctorId: string; date: string; start: string; end: string } | null>(null)

  useEffect(() => {
    setView(role === 'desk' ? 'day' : 'week')
    if (role !== 'desk') setFocusDoctor(role)
  }, [role])

  const selected = state.appointments.find((a) => a.id === selectedId)
  const today = todayISO()
  const week = weekDates(fromISODate(date))
  const weekly = view === 'week' && !phone

  const doctors = useMemo(
    () =>
      state.doctors.filter((d) => {
        if (!d.active) return false
        if (place === 'all') return true
        return (d.schedule[fromISODate(date).getDay()] ?? []).some((w) => w.clinicId === place)
      }),
    [state.doctors, place, date],
  )
  const weekDoctor = findDoctor(state, focusDoctor) ?? state.doctors[0]
  const phoneDoctor = doctors.find((d) => d.id === focusDoctor) ?? doctors[0]

  // On a phone, picking someone elsewhere (the guide, a search) brings up their doctor.
  useEffect(() => {
    if (phone && selected) setFocusDoctor(selected.doctorId)
  }, [phone, selected])

  const columns: GridColumn[] = weekly
    ? week.map((day) => ({
        key: day,
        doctor: weekDoctor,
        date: day,
        header: (
          <button
            type="button"
            onClick={() => { setDate(day); setView('day') }}
            aria-label={`Show everyone on ${formatDateLong(day)}`}
            className="flex min-h-[44px] w-full flex-col items-start rounded-lg px-1 text-left hover:bg-paper"
          >
            <span className={cn('font-bold leading-tight', day === today && 'text-brand')}>
              {format(fromISODate(day), 'EEE d')}
              {day === today && ', today'}
            </span>
            <span className="text-sm text-muted">{doctorWorksOn(weekDoctor, day) ? count(weekDoctor.id, day) : 'Not in'}</span>
          </button>
        ),
      }))
    : (phone ? (phoneDoctor ? [phoneDoctor] : []) : doctors).map((d) => ({
        key: d.id,
        doctor: d,
        date,
        header: (
          <div className="flex items-center gap-2">
            <DoctorPhoto doctor={d} size={36} />
            <div className="min-w-0 leading-tight">
              <p className="line-clamp-2 font-bold leading-[1.15]">{d.name}</p>
              <p className="truncate text-sm text-muted">{doctorWorksOn(d, date) ? d.specialty : 'Not in'}</p>
            </div>
          </div>
        ),
      }))

  function count(doctorId: string, day: string) {
    const n = state.appointments.filter((a) => a.doctorId === doctorId && a.date === day && isBlocking(a)).length
    return n === 1 ? '1 patient' : `${n} patients`
  }
  const step = (n: number) => setDate(toISODate(addDays(fromISODate(date), n * (weekly ? 7 : 1))))

  const grid = columns.length ? (
    <DayGrid
      key={weekly ? 'week' : phone ? phoneDoctor?.id : 'day'}
      columns={columns}
      appointments={state.appointments}
      patients={state.patients}
      clinics={state.clinics}
      selectedId={selectedId}
      onSelect={select}
      onBook={(doctorId, day, start) => openBooking({ doctorId, date: day, start })}
      onMove={(appointment, doctorId, day, start, end) => setMove({ appointment, doctorId, date: day, start, end })}
      minWidth={phone ? 240 : weekly ? 130 : 152}
    />
  ) : (
    <div className="card grid flex-1 place-items-center p-10 text-center">
      <div>
        <p className="text-lg font-bold">No doctors here on this day</p>
        <p className="mt-1 text-muted">Pick another day or show both clinics.</p>
        <Button className="mt-4" onClick={() => setPlace('all')}>Show both clinics</Button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-[460px] flex-1 flex-col px-3 pb-3 pt-3 md:px-4 md:pb-4 lg:px-6">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => step(-1)} aria-label={weekly ? 'Previous week' : 'Previous day'} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white">
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <button type="button" onClick={() => step(1)} aria-label={weekly ? 'Next week' : 'Next day'} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white">
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
          <h1 className="ml-1 text-xl font-extrabold leading-tight md:text-2xl">
            {weekly
              ? `${format(fromISODate(week[0]), 'd MMM')} to ${format(fromISODate(week[6]), 'd MMM')}`
              : format(fromISODate(date), phone ? 'EEE d MMM' : 'EEEE, d MMMM')}
          </h1>
          {date !== today && (
            <Button className="ml-2" onClick={() => setDate(today)}>
              Today
            </Button>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {!phone && (
            <Segmented
              label="View"
              value={view}
              onChange={setView}
              options={[
                { value: 'day', label: 'All doctors' },
                { value: 'week', label: role === 'desk' ? 'Doctor’s week' : 'My week' },
              ]}
            />
          )}
          {weekly && role === 'desk' && (
            <select aria-label="Doctor" className="field !w-auto" value={weekDoctor.id} onChange={(e) => setFocusDoctor(e.target.value)}>
              {state.doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          )}
          {!weekly && !phone && (
            <select aria-label="Clinic" className="field !w-auto" value={place} onChange={(e) => setPlace(e.target.value)}>
              <option value="all">Both clinics</option>
              {state.clinics.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
          <Button kind="primary" onClick={() => openBooking({ date, doctorId: weekly ? weekDoctor.id : phone ? phoneDoctor?.id : undefined })}>
            <Plus className="h-5 w-5" aria-hidden /> {phone ? 'Book' : 'Book appointment'}
          </Button>
        </div>
      </div>

      {phone && (
        <div role="group" aria-label="Doctor" className="-mx-3 mb-3 flex gap-1 overflow-x-auto px-3 pb-1">
          {doctors.map((d) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={d.id === phoneDoctor?.id}
              aria-label={d.name}
              onClick={() => { select(null); setFocusDoctor(d.id) }}
              className={cn('flex w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-2xl px-1 pb-1.5 pt-2 text-sm font-semibold', d.id === phoneDoctor?.id ? 'bg-white shadow-lift' : 'text-muted')}
            >
              <DoctorPhoto doctor={d} size={40} />
              <span className="max-w-full truncate">{d.name.replace(/^Dr\. \S+ /, '')}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-4">
        {grid}
        {selected && docked && (
          <aside aria-label="Selected appointment" className="card w-[336px] shrink-0 overflow-hidden">
            <AppointmentPanel key={selected.id} appointment={selected} onClose={() => select(null)} />
          </aside>
        )}
      </div>
      {!phone && (
        <ul aria-label="Key" className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          {KEY.map(({ label, className, icon: Icon }) => (
            <li key={label} className="flex items-center gap-2">
              <span aria-hidden className={cn('grid h-5 w-6 place-items-center rounded-md border-2', className)}>{Icon && <Icon className="h-3 w-3" strokeWidth={3} />}</span>
              {label}
            </li>
          ))}
          <li className="ml-auto hidden lg:block">Click a free time to book. Drag a visit to move it.</li>
        </ul>
      )}
      {selected && !docked && <Drawer onClose={() => { select(null); focusSoon(`[data-appointment="${selected.id}"]`) }}><AppointmentPanel key={selected.id} appointment={selected} onClose={() => select(null)} /></Drawer>}

      {move && (
        <Modal
          title="Move this appointment?"
          onClose={() => setMove(null)}
          footer={
            <>
              <Button onClick={() => setMove(null)}>Leave it</Button>
              <Button
                kind="primary"
                onClick={() => {
                  const { appointment, ...to } = move
                  const target = findDoctor(state, to.doctorId)
                  const clinicId =
                    target?.schedule[fromISODate(to.date).getDay()]?.find((w) => w.start <= to.start && w.end >= to.end)?.clinicId ?? appointment.clinicId
                  rescheduleAppointment(appointment.id, { ...to, clinicId })
                  select(appointment.id)
                  setMove(null)
                  toast.push({
                    title: `Moved to ${formatTime(to.start)}`,
                    description: 'The patient has been sent the new time.',
                    action: {
                      label: 'Undo',
                      run: () => {
                        const { doctorId, date: day, start, end, clinicId: previous } = appointment
                        rescheduleAppointment(appointment.id, { doctorId, date: day, start, end, clinicId: previous })
                      },
                    },
                  })
                }}
              >
                Move appointment
              </Button>
            </>
          }
        >
          <p className="text-lg">
            <strong>{patientName(findPatient(state, move.appointment.patientId))}</strong> goes from {formatTime(move.appointment.start)} to{' '}
            <strong>{formatTime(move.start)}</strong> on {formatDateLong(move.date)} with {findDoctor(state, move.doctorId)?.name}.
          </p>
          <p className="mt-2 text-muted">
            {findClinic(state, move.appointment.clinicId)?.name}. The patient gets a text with the new time.
          </p>
        </Modal>
      )}
    </div>
  )
}

/** Slides over the calendar where there is no room to dock the panel. */
function Drawer({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('dialog[open]') && onClose()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div data-layer="panel" className="fixed inset-0 z-40 flex items-end justify-end bg-ink/35 md:items-stretch" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside aria-label="Selected appointment" className="pop-in max-h-[92dvh] w-full overflow-hidden rounded-t-3xl bg-white shadow-pop md:max-h-none md:w-[400px] md:rounded-none md:rounded-l-3xl [&>div]:max-h-[92dvh] md:[&>div]:max-h-none">
        {children}
      </aside>
    </div>
  )
}
