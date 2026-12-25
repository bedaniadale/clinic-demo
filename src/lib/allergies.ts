import type { Medicine, Patient, PrescriptionItem } from '@/types'
import { MEDICINES } from '@/data/medicines'

const FAMILIES: { match: RegExp; drugs: RegExp; label: string; instead?: string }[] = [
  { match: /penicillin|amoxicillin/i, drugs: /amoxicillin|ampicillin|cloxacillin|penicillin/i, label: 'a penicillin', instead: 'med_azithromycin' },
  { match: /aspirin|ibuprofen|nsaid/i, drugs: /aspirin|ibuprofen|diclofenac|mefenamic/i, label: 'an anti-inflammatory in the same family', instead: 'med_paracetamol' },
  { match: /sulfa/i, drugs: /sulfa(?!te)|trimoxazole/i, label: 'a sulfa drug' },
]

export interface AllergyConflict {
  itemId: string
  drug: string
  allergy: string
  label: string
  insteadId?: string
}

/** Aspirin here is for the heart, so a painkiller cannot stand in for it. */
const INSTEAD: Record<string, string> = { med_aspirin: 'med_clopidogrel' }

/** Only offers a like-for-like tablet that the patient is not allergic to as well. */
function insteadFor(patient: Patient, item: PrescriptionItem, suggested?: string) {
  const id = INSTEAD[item.medicineId ?? ''] ?? suggested
  const medicine = MEDICINES.find((m) => m.id === id)
  if (!medicine || item.form === 'Syrup' || item.form === 'Injection') return undefined
  const clash = patient.allergies.some((allergy) => {
    const family = FAMILIES.find((f) => f.match.test(allergy))
    return family?.drugs.test(medicine.genericName) || medicine.genericName.toLowerCase().includes(allergy.toLowerCase())
  })
  return clash ? undefined : medicine.id
}

/** The allergy that rules this medicine out for the patient, if any. */
export const allergyFor = (patient: Patient, medicine: Medicine) =>
  allergyConflicts(patient, [{ id: 'x', ...defaultLine(medicine) }])[0]?.allergy.toLowerCase()

/** Checks each medicine against the drug families the patient reacts to. */
export function allergyConflicts(patient: Patient | undefined, items: PrescriptionItem[]): AllergyConflict[] {
  if (!patient) return []
  const found: AllergyConflict[] = []
  for (const item of items) {
    for (const allergy of patient.allergies) {
      const family = FAMILIES.find((f) => f.match.test(allergy) && f.drugs.test(item.genericName))
      if (family) {
        found.push({ itemId: item.id, drug: item.genericName, allergy, label: family.label, insteadId: insteadFor(patient, item, family.instead) })
      } else if (item.genericName.toLowerCase().includes(allergy.toLowerCase())) {
        found.push({ itemId: item.id, drug: item.genericName, allergy, label: 'on the allergy list' })
      }
    }
  }
  return found
}

/** A sensible starting line when a medicine is swapped in or added. */
export function defaultLine(medicine: Medicine): Omit<PrescriptionItem, 'id'> {
  const base = { medicineId: medicine.id, name: medicine.genericName, genericName: medicine.genericName, form: medicine.form, route: '' }
  if (medicine.id === 'med_azithromycin')
    return { ...base, strength: '500 mg', dosage: '1 tablet', frequency: 'Once a day', durationDays: 3, instructions: 'After food' }
  if (medicine.id === 'med_paracetamol')
    return { ...base, strength: '500 mg', dosage: '1 tablet', frequency: 'Every 6 hours', durationDays: 5, instructions: 'For fever or pain' }
  if (medicine.id === 'med_clopidogrel')
    return { ...base, strength: '75 mg', dosage: '1 tablet', frequency: 'Once a day', durationDays: 30, instructions: 'After food' }
  const dosage = { Tablet: '1 tablet', Capsule: '1 capsule', Syrup: '5 mL', Injection: '1 dose', Ointment: 'Thin layer', Drops: '1 drop', Inhaler: '2 puffs' }[medicine.form]
  return { ...base, strength: medicine.strengths[0] ?? '', dosage, frequency: 'Twice a day', durationDays: 7, instructions: 'After food' }
}
