import { useMemo } from 'react'
import type { Doctor } from '@/types'
import { addDays, format, formatDateLong, formatTime, fromISODate, now, toISODate, todayISO } from '@/lib/dates'
import { generateSlots, type Slot } from '@/lib/scheduling'
import { useClinic } from '@/store/ClinicProvider'
import { findClinic } from '@/store/selectors'
import { cn } from '@/lib/utils'

const DAYS = 14

/** Two weeks of days with their free times, for one doctor and visit length. */
export function TimePicker({
  doctor,
  minutes,
  date,
  start,
  excludeAppointmentId,
  patientId,
  onDate,
  onSlot,
}: {
  doctor: Doctor
  minutes: number
  date: string
  start: string
  excludeAppointmentId?: string
  /** Hides times when this patient is already booked with someone else. */
  patientId?: string
  onDate: (date: string) => void
  onSlot: (slot: Slot) => void
}) {
  const { state } = useClinic()
  const options = useMemo(() => {
    const days = Array.from({ length: DAYS }, (_, i) => toISODate(addDays(now(), i)))
    if (!days.includes(date)) days.push(date)
    return days.map((day) => ({
      day,
      slots: generateSlots(doctor, day, state.appointments, { minutes, excludeAppointmentId, patientId }).filter((s) => s.available),
    }))
  }, [doctor, minutes, excludeAppointmentId, patientId, state.appointments, date])
  const slots = options.find((o) => o.day === date)?.slots ?? []
  const morning = slots.filter((s) => s.start < '12:00')
  const afternoon = slots.filter((s) => s.start >= '12:00')
  const next = options.find((o) => o.day > date && o.slots.length)
  const clinic = slots[0] && findClinic(state, slots[0].clinicId)

  return (
    <div>
      <div role="group" aria-label="Day" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2 pt-1">
        {options.map(({ day, slots: open }) => (
          <button
            key={day}
            type="button"
            aria-pressed={day === date}
            aria-label={`${formatDateLong(day)}, ${open.length ? `${open.length} times free` : 'no times free'}`}
            onClick={() => onDate(day)}
            className={cn(
              'flex w-[68px] shrink-0 flex-col items-center rounded-2xl border px-1 py-2 leading-tight',
              day === date ? 'border-brand bg-brand text-white' : 'border-line bg-white hover:border-brand',
              !open.length && day !== date && 'bg-shut text-muted',
            )}
          >
            <span className="text-sm">{day === todayISO() ? 'Today' : format(fromISODate(day), 'EEE')}</span>
            <span className="text-lg font-bold">{format(fromISODate(day), 'd')}</span>
            <span className="text-sm">{open.length ? `${open.length} free` : 'Full'}</span>
          </button>
        ))}
      </div>
      {slots.length === 0 ? (
        <div className="mt-2 rounded-2xl bg-paper p-4 text-center">
          <p className="font-semibold">Nothing free on this day</p>
          {next && (
            <button type="button" onClick={() => onDate(next.day)} className="mt-1 min-h-[40px] font-semibold text-brand underline underline-offset-4">
              Go to {formatDateLong(next.day)}
            </button>
          )}
        </div>
      ) : (
        <>
          {clinic && <p className="mt-1 text-sm text-muted">At the {clinic.name} on this day</p>}
          {[
            ['Morning', morning],
            ['Afternoon', afternoon],
          ].map(([label, list]) =>
            (list as Slot[]).length ? (
              <div key={label as string} role="group" aria-label={label as string} className="mt-2">
                <p className="mb-1 text-sm font-semibold">{label as string}</p>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-1.5">
                  {(list as Slot[]).map((slot) => (
                    <button
                      key={slot.start}
                      type="button"
                      aria-pressed={slot.start === start}
                      onClick={() => onSlot(slot)}
                      className={cn(
                        'min-h-[42px] rounded-xl border text-[15px] font-semibold',
                        slot.start === start ? 'border-brand bg-brand text-white' : 'border-line bg-white hover:border-brand',
                      )}
                    >
                      {formatTime(slot.start)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null,
          )}
        </>
      )}
    </div>
  )
}
