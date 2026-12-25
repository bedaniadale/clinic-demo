import { now } from './clock'
import {
  addDays,
  addMinutes,
  differenceInMinutes,
  differenceInYears,
  format,
  isSameDay,
  parse,
  parseISO,
  startOfWeek,
} from 'date-fns'

export const DATE_FMT = 'yyyy-MM-dd'
export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function todayISO(): string {
  return format(now(), DATE_FMT)
}

export function toISODate(date: Date): string {
  return format(date, DATE_FMT)
}

export function fromISODate(value: string): Date {
  return parse(value, DATE_FMT, new Date())
}

/** Combines a `yyyy-MM-dd` date and an `HH:mm` time into a local Date. */
export function combine(dateISO: string, time: string): Date {
  return parse(`${dateISO} ${time}`, `${DATE_FMT} HH:mm`, new Date())
}

export function formatDateLong(value: string): string {
  return format(fromISODate(value), 'EEEE, d MMMM yyyy')
}

export function formatDateShort(value: string): string {
  return format(fromISODate(value), 'd MMM yyyy')
}

/** '14:30' -> '2:30 PM' */
export function formatTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  const suffix = hours >= 12 ? 'PM' : 'AM'
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return `${hour12}:${String(minutes).padStart(2, '0')} ${suffix}`
}

export function formatDateTime(iso: string): string {
  return format(parseISO(iso), 'd MMM yyyy, h:mm a')
}

export function relativeFromNow(iso: string): string {
  const target = parseISO(iso)
  const mins = differenceInMinutes(target, now())
  const abs = Math.abs(mins)
  const label =
    abs < 60
      ? `${abs} min`
      : abs < 1440
        ? `${Math.round(abs / 60)} hr`
        : `${Math.round(abs / 1440)} day${Math.round(abs / 1440) === 1 ? '' : 's'}`
  return mins >= 0 ? `in ${label}` : `${label} ago`
}

export function minutesToHM(total: number): string {
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  if (hours <= 0) return `${minutes}m`
  return `${hours}h ${minutes}m`
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function minutesToTime(total: number): string {
  const hours = Math.floor(total / 60) % 24
  const minutes = total % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function ageFromDob(dob: string): number {
  return differenceInYears(now(), fromISODate(dob))
}

/** Seven ISO dates starting from the Monday of `anchor`'s week. */
export function weekDates(anchor: Date, weekStartsOn: 0 | 1 = 1): string[] {
  const start = startOfWeek(anchor, { weekStartsOn })
  return Array.from({ length: 7 }, (_, index) => toISODate(addDays(start, index)))
}

/** N consecutive ISO dates starting at `start`. */
export function dateRange(start: Date, days: number): string[] {
  return Array.from({ length: days }, (_, index) => toISODate(addDays(start, index)))
}

export { now }
export { addDays, addMinutes, differenceInMinutes, format, isSameDay, parseISO }
