import { useState } from 'react'
import type { Patient } from '@/types'
import { todayISO } from '@/lib/dates'
import { clean, dobProblem, emailProblem, MAX, nameProblem, OLDEST_DOB, phoneProblem } from '@/lib/fields'
import { useClinic } from '@/store/ClinicProvider'
import { Button, Field, Modal } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'

const list = (text: string) => [...new Set(text.split(',').map(clean).filter(Boolean))]

export function PatientDialog({ patient, onClose, onSaved }: { patient?: Patient; onClose: () => void; onSaved?: (patient: Patient) => void }) {
  const { addPatient, updatePatient } = useClinic()
  const toast = useToast()
  const [form, setForm] = useState({
    firstName: patient?.firstName ?? '', lastName: patient?.lastName ?? '', dob: patient?.dob ?? '',
    gender: patient?.gender ?? ('Female' as Patient['gender']), phone: patient?.phone ?? '', email: patient?.email ?? '',
    address: patient?.address ?? '', bloodGroup: patient?.bloodGroup ?? '', emergencyContact: patient?.emergencyContact ?? '',
    allergies: patient?.allergies.join(', ') ?? '', chronicConditions: patient?.chronicConditions.join(', ') ?? '',
  })
  const [tried, setTried] = useState(false)
  const problems = {
    firstName: nameProblem(form.firstName, 'Add a first name.'), lastName: nameProblem(form.lastName, 'Add a last name.'),
    dob: dobProblem(form.dob), phone: phoneProblem(form.phone), email: emailProblem(form.email),
  }
  const shown = tried ? problems : ({} as Partial<typeof problems>)
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const save = () => {
    setTried(true)
    if (Object.values(problems).some(Boolean)) return
    const data = { ...form, firstName: clean(form.firstName), lastName: clean(form.lastName), phone: clean(form.phone), email: clean(form.email), address: clean(form.address), emergencyContact: clean(form.emergencyContact), allergies: list(form.allergies), chronicConditions: list(form.chronicConditions) }
    if (patient) {
      updatePatient(patient.id, data)
      toast.push({ title: 'Patient details saved' })
    } else {
      const added = addPatient(data)
      toast.push({ title: `${added.firstName} ${added.lastName} added`, description: `Patient number ${added.mrn}.` })
      onSaved?.(added)
    }
    onClose()
  }
  const text = (key: 'firstName' | 'lastName' | 'phone' | 'email' | 'address' | 'emergencyContact' | 'allergies' | 'chronicConditions', label: string, max: number, options: { type?: string; error?: string; hint?: string; wide?: boolean } = {}) => (
    <Field label={label} error={options.error} hint={options.hint} className={options.wide ? 'sm:col-span-2' : undefined}>
      {(id, by) => <input id={id} aria-describedby={by} type={options.type ?? 'text'} maxLength={max} className="field" value={form[key]} onChange={set(key)} />}
    </Field>
  )
  return (
    <Modal wide title={patient ? 'Edit patient details' : 'Add a patient'} onClose={onClose}
      footer={<><Button onClick={onClose}>Close</Button><Button kind="primary" onClick={save}>{patient ? 'Save details' : 'Add patient'}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {text('firstName', 'First name', MAX.name, { error: shown.firstName })}
        {text('lastName', 'Last name', MAX.name, { error: shown.lastName })}
        <Field label="Date of birth" error={shown.dob}>
          {(id, by) => <input id={id} aria-describedby={by} type="date" min={OLDEST_DOB()} max={todayISO()} className="field" value={form.dob} onChange={set('dob')} />}
        </Field>
        <Field label="Sex">
          {(id) => <select id={id} className="field" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as Patient['gender'] })}><option>Female</option><option>Male</option><option>Other</option></select>}
        </Field>
        {text('phone', 'Mobile number', MAX.phone, { type: 'tel', error: shown.phone })}
        {text('email', 'Email', MAX.email, { type: 'email', error: shown.email })}
        {text('allergies', 'Allergies', MAX.list, { hint: 'Separate with commas. Prescriptions are checked against these.', wide: true })}
        {text('chronicConditions', 'Conditions', MAX.list, { hint: 'Separate with commas.', wide: true })}
        <Field label="Blood type">
          {(id) => <select id={id} className="field" value={form.bloodGroup} onChange={set('bloodGroup')}><option value="">Not known</option>{['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((b) => <option key={b}>{b}</option>)}</select>}
        </Field>
        {text('address', 'Address', MAX.line)}
        {text('emergencyContact', 'Emergency contact', MAX.email, { wide: true })}
      </div>
    </Modal>
  )
}
