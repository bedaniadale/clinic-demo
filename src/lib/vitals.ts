import type { Vitals } from '@/types'

export type VitalGroup = 'bp' | 'temperature' | 'pulse' | 'spo2' | 'weightKg'
export interface VitalProblem {
  message: string
  /** Unusual readings can be signed once the doctor says they are right. */
  canConfirm: boolean
}

type Range = [number, number]
interface Limit {
  name: string
  unit: string
  /** Outside this, the reading is a typing mistake. */
  possible: Range
  /** Outside this, ask. */
  usual: Range
}

function limits(years: number): Record<'bpSystolic' | 'bpDiastolic' | Exclude<VitalGroup, 'bp'>, Limit> {
  const child = years < 13
  const typical = 9 + years * 2.6
  return {
    bpSystolic: { name: 'upper number', unit: '', possible: [50, 280], usual: child ? [75, 130] : [90, 180] },
    bpDiastolic: { name: 'lower number', unit: '', possible: [20, 180], usual: child ? [40, 85] : [50, 110] },
    temperature: { name: 'temperature', unit: ' °C', possible: [30, 43], usual: [35.5, 39.5] },
    pulse: { name: 'pulse', unit: '', possible: [20, 250], usual: child ? [60, 160] : [50, 120] },
    spo2: { name: 'oxygen level', unit: '%', possible: [50, 100], usual: [92, 100] },
    weightKg: child
      ? { name: 'weight', unit: ' kg', possible: [1, 120], usual: [Math.round(typical * 0.5), Math.round(typical * 1.8)] }
      : { name: 'weight', unit: ' kg', possible: [15, 350], usual: [years < 18 ? 30 : 35, 160] },
  }
}

function check(text: string, { name, unit, possible, usual }: Limit): VitalProblem | undefined {
  if (!text) return undefined
  const value = Number(text)
  if (!Number.isFinite(value) || value < possible[0] || value > possible[1])
    return { message: `${text}${unit} is not a possible ${name}. Enter ${possible[0]} to ${possible[1]}.`, canConfirm: false }
  if (value < usual[0] || value > usual[1])
    return { message: `${text}${unit} is an unusually ${value < usual[0] ? 'low' : 'high'} ${name}. Please check it.`, canConfirm: true }
}

export function vitalProblem(group: VitalGroup, vitals: Vitals, years: number): VitalProblem | undefined {
  const limit = limits(years)
  if (group !== 'bp') return check(vitals[group], limit[group])
  const { bpSystolic: upper, bpDiastolic: lower } = vitals
  if (!upper && !lower) return undefined
  const found = [check(upper, limit.bpSystolic), check(lower, limit.bpDiastolic)]
  const impossible = found.find((p) => p && !p.canConfirm)
  if (impossible) return impossible
  if (!upper || !lower) return { message: 'Enter both numbers.', canConfirm: false }
  if (Number(upper) <= Number(lower)) return { message: 'The upper number must be higher than the lower one.', canConfirm: false }
  return found.find(Boolean)
}

/** What a confirmation covers: change the reading and it has to be confirmed again. */
export const vitalStamp = (group: VitalGroup, v: Vitals) => (group === 'bp' ? `${v.bpSystolic}/${v.bpDiastolic}` : v[group])

/** "098" and "38." become "98" and "38" before the note is signed. */
export const tidyVitals = (vitals: Vitals) =>
  Object.fromEntries(Object.entries(vitals).map(([key, value]) => [key, value ? String(Number(value)) : ''])) as unknown as Vitals
