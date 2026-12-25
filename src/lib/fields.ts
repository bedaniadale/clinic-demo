import { addDays, ageFromDob, fromISODate, now, toISODate, todayISO } from './dates'

/** Longest text each kind of field takes. */
export const MAX = { name: 40, phone: 20, email: 80, line: 120, list: 200, note: 2000, search: 60, clinic: 40 } as const

/** Trims the ends and squeezes runs of spaces inside. */
export const clean = (text: string) => text.trim().replace(/\s+/g, ' ')

export const nameProblem = (text: string, empty: string) =>
  !clean(text) ? empty : !/\p{L}/u.test(text) ? 'Use letters for the name.' : undefined

export function phoneProblem(text: string) {
  const digits = text.replace(/\D/g, '').length
  if (!clean(text)) return 'Add a mobile number.'
  if (/[^\d\s()+.-]/.test(text) || digits < 10 || digits > 13) return 'Add a full mobile number, such as 0900 000 0123.'
}

export const emailProblem = (text: string) =>
  clean(text) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean(text)) ? 'Check the email address, such as name@example.com.' : undefined

export const OLDEST_DOB = () => toISODate(addDays(now(), -Math.floor(120 * 365.25)))

export function dobProblem(dob: string) {
  if (!dob) return 'Add the date of birth.'
  if (Number.isNaN(fromISODate(dob).getTime())) return 'Check the date of birth.'
  if (dob > todayISO()) return 'A date of birth cannot be in the future.'
  if (ageFromDob(dob) > 120) return 'Check the year. This would make the patient over 120.'
}

/** For days that lie ahead, such as a follow-up or a day off. */
export function comingDateProblem(date: string) {
  if (!date) return undefined
  if (Number.isNaN(fromISODate(date).getTime())) return 'Check the date.'
  if (date < todayISO()) return 'Pick today or a later day.'
  if (date > toISODate(addDays(now(), 731))) return 'Pick a day within the next two years.'
}
