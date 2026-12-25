import { useMemo, useState } from 'react'
import { Search, TriangleAlert } from 'lucide-react'
import type { Patient, VisitType } from '@/types'
import { ageFromDob, formatDateLong, formatTime, minutesToTime, timeToMinutes, todayISO } from '@/lib/dates'
import { clean, dobProblem, MAX, nameProblem, OLDEST_DOB, phoneProblem } from '@/lib/fields'
import { VISIT_TYPE_LABEL } from '@/lib/labels'
import { hasConflict, nextOpening, windowFor } from '@/lib/scheduling'
import { cn, formatCurrency } from '@/lib/utils'
import { patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession, type BookingSeed } from '@/store/SessionProvider'
import { Button, Field, Modal, PatientBadge } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'
import { TimePicker } from './TimePicker'

export const matchPatients = (patients: Patient[], query: string) => {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const digits = q.replace(/\D/g, '')
  return patients.filter(
    (p) =>
      patientName(p).toLowerCase().includes(q) ||
      p.mrn.toLowerCase().includes(q) ||
      (digits.length >= 3 && p.phone.replace(/\D/g, '').includes(digits)),
  )
}

export function BookingDialog({ seed, onClose }: { seed: BookingSeed; onClose: () => void }) {
  const { state, bookAppointment, addPatient } = useClinic()
  const { select, setDate: showDate } = useSession()
  const toast = useToast()
  const [patientId, setPatientId] = useState(seed.patientId ?? '')
  const [query, setQuery] = useState('')
  const [fresh, setFresh] = useState<{ first: string; last: string; phone: string; dob: string; gender: Patient['gender'] } | null>(null)
  const [type, setType] = useState<VisitType>('New Consultation')
  const [doctorId, setDoctorId] = useState(seed.doctorId ?? state.doctors[0].id)
  const [reason, setReason] = useState('')
  const doctor = state.doctors.find((d) => d.id === doctorId)!
  const minutes = state.visitTypes[type].minutes
  const [date, setDate] = useState(() => {
    const wanted = seed.date && seed.date >= todayISO() ? seed.date : undefined
    return wanted ?? nextOpening(doctor, state.appointments, minutes)?.date ?? todayISO()
  })
  const [start, setStart] = useState(seed.start ?? '')
  const [tried, setTried] = useState(false)

  const patient = state.patients.find((p) => p.id === patientId)
  const found = useMemo(() => matchPatients(state.patients, query).slice(0, 5), [state.patients, query])
  const end = start ? minutesToTime(timeToMinutes(start) + minutes) : ''
  const window_ = start ? windowFor(doctor, date, start, end) : undefined
  const fits = Boolean(window_) && !hasConflict(state.appointments, { doctorId, date, start, end, patientId: patient?.id })
  const freshProblems = {
    first: nameProblem(fresh?.first ?? '', 'Add a first name.'),
    last: nameProblem(fresh?.last ?? '', 'Add a last name.'),
    phone: phoneProblem(fresh?.phone ?? ''),
    dob: dobProblem(fresh?.dob ?? ''),
  }
  const errors = {
    patient: patient || (fresh && !Object.values(freshProblems).some(Boolean)) ? '' : fresh ? 'Check the marked details.' : 'Choose a patient or add a new one.',
    time: !start ? 'Pick a time.' : !fits ? `${minutes} minutes do not fit at ${formatTime(start)}. Pick another time.` : '',
    reason: reason.trim() ? '' : 'Say briefly what the visit is for.',
  }

  const save = () => {
    setTried(true)
    if (errors.patient || errors.time || errors.reason || !window_) return
    const who =
      patient ??
      addPatient({
        firstName: clean(fresh!.first),
        lastName: clean(fresh!.last),
        phone: clean(fresh!.phone),
        dob: fresh!.dob,
        gender: fresh!.gender,
        email: '',
        address: '',
        bloodGroup: '',
        allergies: [],
        chronicConditions: [],
        emergencyContact: '',
      })
    const appointment = bookAppointment({
      patientId: who.id, doctorId, clinicId: window_.clinicId, date, start, end, visitType: type, reason: clean(reason), channel: 'Front desk',
    })
    showDate(date)
    select(appointment.id)
    onClose()
    toast.push({ title: `${who.firstName} is booked for ${formatTime(start)}`, description: `${formatDateLong(date)} with ${doctor.name}. A confirmation text is on its way.` })
  }

  return (
    <Modal
      wide
      title="Book an appointment"
      onClose={onClose}
      footer={
        <>
          <p className="mr-auto self-center text-muted">
            {start && fits ? `${formatTime(start)} to ${formatTime(end)}, ${formatCurrency(doctor.consultationFee + state.visitTypes[type].feeDelta)}` : 'No time picked yet'}
          </p>
          <Button onClick={onClose}>Close</Button>
          <Button kind="primary" onClick={save}>Book appointment</Button>
        </>
      }
    >
      <section aria-label="Patient" className="mb-5">
        {patient ? (
          <div className="flex items-center gap-3 rounded-2xl bg-paper p-3">
            <PatientBadge patient={patient} />
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">{patientName(patient)}</p>
              <p className="text-sm text-muted">{ageFromDob(patient.dob)} years old, {patient.phone}</p>
              {patient.allergies.length > 0 && (
                <p className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-alert">
                  <TriangleAlert className="h-4 w-4" aria-hidden /> Allergic to {patient.allergies.join(', ').toLowerCase()}
                </p>
              )}
            </div>
            <Button onClick={() => { setPatientId(''); setQuery('') }}>Change</Button>
          </div>
        ) : fresh ? (
          <div className="rounded-2xl bg-paper p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold">New patient</p>
              <button type="button" onClick={() => setFresh(null)} className="min-h-[40px] font-semibold text-brand underline underline-offset-4">Search instead</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="First name" error={tried ? freshProblems.first : undefined}>{(id, by) => <input id={id} aria-describedby={by} maxLength={MAX.name} className="field" value={fresh.first} onChange={(e) => setFresh({ ...fresh, first: e.target.value })} />}</Field>
              <Field label="Last name" error={tried ? freshProblems.last : undefined}>{(id, by) => <input id={id} aria-describedby={by} maxLength={MAX.name} className="field" value={fresh.last} onChange={(e) => setFresh({ ...fresh, last: e.target.value })} />}</Field>
              <Field label="Mobile number" error={tried ? freshProblems.phone : undefined}>{(id, by) => <input id={id} aria-describedby={by} type="tel" maxLength={MAX.phone} className="field" value={fresh.phone} onChange={(e) => setFresh({ ...fresh, phone: e.target.value })} />}</Field>
              <Field label="Date of birth" error={tried ? freshProblems.dob : undefined}>{(id, by) => <input id={id} aria-describedby={by} type="date" min={OLDEST_DOB()} max={todayISO()} className="field" value={fresh.dob} onChange={(e) => setFresh({ ...fresh, dob: e.target.value })} />}</Field>
              <Field label="Sex">
                {(id) => (
                  <select id={id} className="field" value={fresh.gender} onChange={(e) => setFresh({ ...fresh, gender: e.target.value as Patient['gender'] })}>
                    <option>Female</option>
                    <option>Male</option>
                    <option>Other</option>
                  </select>
                )}
              </Field>
            </div>
          </div>
        ) : (
          <Field label="Patient">
            {(id) => (
              <div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted" aria-hidden />
                  <input id={id} autoFocus maxLength={MAX.search} className="field !pl-10" placeholder="Name, phone or patient number" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                {query.trim() && (
                  <ul className="mt-1 overflow-hidden rounded-2xl border border-line">
                    {found.map((p) => (
                      <li key={p.id} className="border-b border-line last:border-0">
                        <button type="button" onClick={() => setPatientId(p.id)} className="flex min-h-[52px] w-full items-center gap-3 px-3 text-left hover:bg-brand-soft">
                          <PatientBadge patient={p} size={34} />
                          <span className="font-semibold">{patientName(p)}</span>
                          <span className="ml-auto text-sm text-muted">{p.phone}</span>
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          const [first = '', ...rest] = query.trim().split(/\s+/)
                          setFresh({ first: /\d/.test(first) ? '' : first.slice(0, MAX.name), last: /\d/.test(first) ? '' : rest.join(' ').slice(0, MAX.name), phone: /^\d/.test(query.trim()) ? query.trim().slice(0, MAX.phone) : '', dob: '', gender: 'Female' })
                        }}
                        className="min-h-[48px] w-full px-3 text-left font-semibold text-brand hover:bg-brand-soft"
                      >
                        Add “{query.trim()}” as a new patient
                      </button>
                    </li>
                  </ul>
                )}
              </div>
            )}
          </Field>
        )}
        {tried && errors.patient && <p className="mt-1 text-sm font-semibold text-alert">{errors.patient}</p>}
      </section>

      <fieldset className="mb-5">
        <legend className="mb-1 text-sm font-semibold">Type of visit</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(VISIT_TYPE_LABEL) as VisitType[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={t === type}
              onClick={() => setType(t)}
              className={cn('min-h-[58px] rounded-2xl border px-3 text-left leading-tight', t === type ? 'border-brand bg-brand-soft' : 'border-line hover:border-brand')}
            >
              <span className="block font-semibold">{VISIT_TYPE_LABEL[t]}</span>
              <span className="text-sm text-muted">{state.visitTypes[t].minutes} minutes</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <Field label="Doctor">
          {(id) => (
            <select id={id} className="field" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              {state.doctors.filter((d) => d.active).map((d) => (
                <option key={d.id} value={d.id}>{`${d.name}, ${d.specialty}`}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Reason for the visit" error={tried && errors.reason ? errors.reason : undefined}>
          {(id, by) => <input id={id} aria-describedby={by} maxLength={MAX.line} className="field" placeholder="For example, sore throat since Monday" value={reason} onChange={(e) => setReason(e.target.value)} />}
        </Field>
      </div>

      <section aria-label="Time">
        <TimePicker doctor={doctor} minutes={minutes} patientId={patient?.id} date={date} start={fits ? start : ''} onDate={(d) => { setDate(d); setStart('') }} onSlot={(s) => setStart(s.start)} />
        {(tried || start) && errors.time && <p className="mt-2 text-sm font-semibold text-alert">{errors.time}</p>}
      </section>
    </Modal>
  )
}
