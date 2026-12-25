import type { Appointment, Clinic, Doctor } from '@/types'
import { addDays, combine, fromISODate, minutesToTime, now as clock, timeToMinutes, toISODate } from './dates'

export interface Slot {
  start: string // HH:mm
  end: string // HH:mm
  clinicId: string
  available: boolean
  /** Why the slot cannot be booked — surfaced as a tooltip in the UI. */
  reason?: 'booked' | 'past' | 'blocked'
}

/** Statuses that still occupy the doctor's chair. */
const BLOCKING_STATUSES = new Set(['Scheduled', 'Confirmed', 'Waiting', 'In Consultation', 'Completed'])

export function isBlocking(appointment: Appointment): boolean {
  return BLOCKING_STATUSES.has(appointment.status)
}

/** A no show can only be recorded once the visit should have started and nobody has arrived. */
export function canMarkNoShow(appointment: Appointment, now: Date = clock()): boolean {
  return (appointment.status === 'Scheduled' || appointment.status === 'Confirmed') && combine(appointment.date, appointment.start) <= now
}

export function doctorWorksOn(doctor: Doctor, dateISO: string): boolean {
  if (doctor.timeOff.includes(dateISO)) return false
  const weekday = fromISODate(dateISO).getDay()
  return (doctor.schedule[weekday]?.length ?? 0) > 0
}

/**
 * Expands a doctor's weekly template into concrete slots for one date, marking
 * each as available / booked / past. `clinicId` optionally narrows to a single
 * location when the doctor runs parallel sessions on the same weekday.
 */
export function generateSlots(
  doctor: Doctor,
  dateISO: string,
  appointments: Appointment[],
  options: { clinicId?: string; now?: Date; excludeAppointmentId?: string; minutes?: number; patientId?: string } = {},
): Slot[] {
  const { clinicId, now = clock(), excludeAppointmentId, minutes = doctor.slotMinutes, patientId } = options
  if (doctor.timeOff.includes(dateISO)) return []

  const weekday = fromISODate(dateISO).getDay()
  const windows = (doctor.schedule[weekday] ?? []).filter(
    (window) => !clinicId || window.clinicId === clinicId,
  )
  if (windows.length === 0) return []

  const busy = appointments
    .filter(
      (appointment) =>
        (appointment.doctorId === doctor.id || appointment.patientId === patientId) &&
        appointment.date === dateISO &&
        appointment.id !== excludeAppointmentId &&
        isBlocking(appointment),
    )
    .map((appointment) => [timeToMinutes(appointment.start), timeToMinutes(appointment.end)])

  const slots: Slot[] = []
  for (const window of windows) {
    const startMin = timeToMinutes(window.start)
    const endMin = timeToMinutes(window.end)
    for (let cursor = startMin; cursor + minutes <= endMin; cursor += doctor.slotMinutes) {
      const start = minutesToTime(cursor)
      const end = minutesToTime(cursor + minutes)
      const isPast = combine(dateISO, start).getTime() <= now.getTime()
      const isTaken = busy.some(([from, to]) => cursor < to && from < cursor + minutes)
      slots.push({
        start,
        end,
        clinicId: window.clinicId,
        available: !isPast && !isTaken,
        reason: isTaken ? 'booked' : isPast ? 'past' : undefined,
      })
    }
  }

  return slots.sort((a, b) => a.start.localeCompare(b.start))
}

/** First bookable time from today onwards, looking up to three weeks ahead. */
export function nextOpening(
  doctor: Doctor,
  appointments: Appointment[],
  minutes: number,
  clinicId?: string,
): (Slot & { date: string }) | undefined {
  for (let day = 0; day < 21; day += 1) {
    const date = toISODate(addDays(clock(), day))
    const slot = generateSlots(doctor, date, appointments, { minutes, clinicId }).find((s) => s.available)
    if (slot) return { ...slot, date }
  }
  return undefined
}

/** The doctor's window covering this exact time range, if there is one. */
export function windowFor(doctor: Doctor, dateISO: string, start: string, end: string) {
  if (doctor.timeOff.includes(dateISO)) return undefined
  return (doctor.schedule[fromISODate(dateISO).getDay()] ?? []).find(
    (window) =>
      timeToMinutes(window.start) <= timeToMinutes(start) && timeToMinutes(end) <= timeToMinutes(window.end),
  )
}

/** True when the doctor, or the patient if given, already has an appointment then. */
export function hasConflict(
  appointments: Appointment[],
  candidate: { doctorId: string; date: string; start: string; end: string; id?: string; patientId?: string },
): boolean {
  const startMin = timeToMinutes(candidate.start)
  const endMin = timeToMinutes(candidate.end)
  return appointments.some((appointment) => {
    if (appointment.id === candidate.id) return false
    if (appointment.doctorId !== candidate.doctorId && appointment.patientId !== candidate.patientId) return false
    if (appointment.date !== candidate.date) return false
    if (!isBlocking(appointment)) return false
    const otherStart = timeToMinutes(appointment.start)
    const otherEnd = timeToMinutes(appointment.end)
    return startMin < otherEnd && otherStart < endMin
  })
}

/** Sequential per-clinic, per-day token such as `A-004`. */
export function nextQueueToken(
  appointments: Appointment[],
  clinic: Clinic | undefined,
  dateISO: string,
): string {
  const prefix = clinic?.code ?? 'QQ'
  const used = appointments
    .filter((appointment) => appointment.date === dateISO && appointment.clinicId === clinic?.id)
    .map((appointment) => appointment.queueToken)
    .filter((token): token is string => Boolean(token))
    .map((token) => Number(token.split('-')[1]))
    .filter((value) => Number.isFinite(value))

  const next = (used.length ? Math.max(...used) : 0) + 1
  return `${prefix}-${String(next).padStart(3, '0')}`
}

/**
 * Rough wait estimate for a waiting patient: how many people are ahead of them
 * multiplied by the doctor's slot length, plus any consultation in progress.
 */
export function estimatedWaitMinutes(
  appointment: Appointment,
  doctor: Doctor | undefined,
  sameDayAppointments: Appointment[],
): number {
  if (!doctor) return 0
  const queue = sameDayAppointments
    .filter((item) => item.doctorId === appointment.doctorId)
    .filter((item) => item.status === 'Waiting')
    .sort((a, b) => (a.queueToken ?? '').localeCompare(b.queueToken ?? ''))

  const position = queue.findIndex((item) => item.id === appointment.id)
  const ahead = position < 0 ? queue.length : position
  const inConsultation = sameDayAppointments.some(
    (item) => item.doctorId === appointment.doctorId && item.status === 'In Consultation',
  )
  return ahead * doctor.slotMinutes + (inConsultation ? Math.round(doctor.slotMinutes / 2) : 0)
}

