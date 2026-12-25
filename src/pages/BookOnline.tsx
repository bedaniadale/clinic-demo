import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, CalendarCheck2, Check } from 'lucide-react'
import type { Appointment, VisitType } from '@/types'
import { formatDateLong, formatTime, todayISO } from '@/lib/dates'
import { clean, dobProblem, MAX, nameProblem, OLDEST_DOB, phoneProblem } from '@/lib/fields'
import { hasConflict, nextOpening } from '@/lib/scheduling'
import { cn, formatCurrency } from '@/lib/utils'
import { findClinic } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, buttonClass, DoctorPhoto, Field } from '@/components/ui'
import { TimePicker } from '@/components/booking/TimePicker'
import { Logo } from '@/components/layout/AppShell'

const TYPES: { value: VisitType; label: string; note: string }[] = [
  { value: 'New Consultation', label: 'Something new', note: 'First visit for this problem' },
  { value: 'Follow-up', label: 'Follow-up', note: 'The doctor asked me to come back' },
  { value: 'Teleconsult', label: 'Video call', note: 'Talk to the doctor from home' },
]

/** The page patients use. Bookings land on the clinic calendar straight away. */
export default function BookOnline() {
  const { state, bookAppointment, addPatient } = useClinic()
  const { setDate: showDate, select, setRole } = useSession()
  const navigate = useNavigate()
  const [type, setType] = useState<VisitType>('New Consultation')
  const [doctorId, setDoctorId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [slot, setSlot] = useState<{ start: string; end: string; clinicId: string } | null>(null)
  const [form, setForm] = useState({ first: '', last: '', phone: '', dob: '', reason: '' })
  const [tried, setTried] = useState(false)
  const [taken, setTaken] = useState(false)
  const [booked, setBooked] = useState<Appointment | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const times = useRef<HTMLElement>(null)
  const minutes = state.visitTypes[type].minutes
  const doctor = state.doctors.find((d) => d.id === doctorId)
  const clinic = findClinic(state, booked?.clinicId ?? slot?.clinicId)
  useEffect(() => { if (booked) { window.scrollTo(0, 0); heading.current?.focus() } }, [booked])

  const choose = (id: string) => {
    setDoctorId(id)
    setSlot(null)
    const next = nextOpening(state.doctors.find((d) => d.id === id)!, state.appointments, minutes)
    if (next) setDate(next.date)
    window.setTimeout(() => times.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const problems = {
    first: nameProblem(form.first, 'Add your first name.'),
    last: nameProblem(form.last, 'Add your last name.'),
    phone: phoneProblem(form.phone),
    dob: dobProblem(form.dob)?.replace('would make the patient', 'would make you'),
    reason: clean(form.reason) ? undefined : 'A few words help the doctor prepare.',
  }
  const shown = tried ? problems : ({} as Partial<typeof problems>)

  const submit = () => {
    setTried(true)
    if (!doctor || !slot || Object.values(problems).some(Boolean)) return
    const digits = form.phone.replace(/\D/g, '').slice(-10)
    // Same phone and surname means a returning patient, so keep one chart.
    const known = state.patients.find((p) => p.phone.replace(/\D/g, '').slice(-10) === digits && p.lastName.toLowerCase() === clean(form.last).toLowerCase() && p.firstName.toLowerCase() === clean(form.first).toLowerCase())
    if (hasConflict(state.appointments, { doctorId, date, start: slot.start, end: slot.end, patientId: known?.id })) { setTaken(true); setSlot(null); return }
    const patient = known ?? addPatient({ firstName: clean(form.first), lastName: clean(form.last), phone: clean(form.phone), dob: form.dob, gender: 'Other', email: '', address: '', bloodGroup: '', allergies: [], chronicConditions: [], emergencyContact: '' })
    setBooked(bookAppointment({ patientId: patient.id, doctorId, clinicId: slot.clinicId, date, start: slot.start, end: slot.end, visitType: type, reason: clean(form.reason), channel: 'Booking page' }))
  }

  return (
    <div className="min-h-dvh bg-white">
      <div className="flex min-h-[48px] flex-wrap items-center justify-between gap-x-4 bg-ink px-4 text-sm text-white lg:px-8">
        <span>This is the page your patients see.</span>
        <Link to="/" className="inline-flex min-h-[44px] items-center gap-2 font-semibold underline underline-offset-4"><ArrowLeft className="h-4 w-4" aria-hidden /> Back to the clinic</Link>
      </div>
      <header className="mx-auto flex max-w-[1120px] items-center justify-between px-4 py-4 lg:px-8"><Logo /><span className="min-h-[44px] content-center font-semibold">{state.clinics[0].phone}</span></header>

      {booked && doctor ? (
        <main className="mx-auto max-w-[620px] px-4 py-10 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-good-soft text-good"><CalendarCheck2 className="h-8 w-8" aria-hidden /></span>
          <h1 ref={heading} tabIndex={-1} className="mt-4 text-3xl font-extrabold outline-none">You are booked, {clean(form.first)}</h1>
          <p className="mt-2 text-lg">{formatDateLong(booked.date)} at {formatTime(booked.start)} with {doctor.name}</p>
          <p className="text-muted">{booked.visitType === 'Teleconsult' ? 'We will text you the video link.' : clinic?.address}</p>
          <p className="mt-4 text-muted">A confirmation text goes to {clean(form.phone)}. Simulated in this demo.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            <Button kind="primary" onClick={() => { setRole('desk'); showDate(booked.date); select(booked.id); navigate('/') }}>See it on the clinic calendar</Button>
            <Button onClick={() => { setBooked(null); setSlot(null); setDoctorId(''); setTried(false); setForm({ first: '', last: '', phone: '', dob: '', reason: '' }) }}>Book another</Button>
          </div>
        </main>
      ) : (
        <main className="mx-auto max-w-[1120px] px-4 pb-16 lg:px-8">
          <div className="grid overflow-hidden rounded-3xl bg-brand-soft md:grid-cols-[1.05fr_1fr]">
            <div className="self-center p-6 md:p-10"><h1 className="text-[32px] font-extrabold leading-[1.1] md:text-[42px]">Book a doctor in Angeles or Mabalacat</h1><p className="mt-3 max-w-md text-lg">Pick a doctor and a time. It takes about a minute and you pay at the clinic.</p></div>
            <img src="people/clinic.webp" alt="A bright waiting corner with two armchairs and plants" className="h-44 w-full object-cover md:h-[320px]" />
          </div>

          <section className="mt-9">
            <h2 className="mb-3 text-xl font-extrabold">What do you need?</h2>
            <div className="grid gap-2 sm:grid-cols-3">
              {TYPES.map((t) => <button key={t.value} type="button" aria-pressed={type === t.value} onClick={() => { setType(t.value); setSlot(null) }} className={cn('min-h-[70px] rounded-2xl border-2 px-4 text-left', type === t.value ? 'border-brand bg-brand-soft' : 'border-line hover:border-brand')}><span className="block text-[17px] font-bold">{t.label}</span><span className="text-sm text-muted">{t.note}</span></button>)}
            </div>
          </section>

          <section className="mt-9">
            <h2 className="mb-3 text-xl font-extrabold">Choose a doctor</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {state.doctors.filter((d) => d.active).map((d) => {
                const next = nextOpening(d, state.appointments, minutes)
                return (
                  <button key={d.id} type="button" aria-pressed={doctorId === d.id} onClick={() => choose(d.id)} className={cn('flex items-center gap-4 rounded-2xl border-2 p-4 text-left', doctorId === d.id ? 'border-brand bg-brand-soft' : 'border-line hover:border-brand')}>
                    <DoctorPhoto doctor={d} size={68} />
                    <span className="min-w-0"><span className="block text-[17px] font-bold leading-tight">{d.name}</span><span className="block">{d.specialty}, {formatCurrency(d.consultationFee + state.visitTypes[type].feeDelta)}</span><span className="block text-sm text-muted">{next ? `Next: ${next.date === todayISO() ? 'today' : formatDateLong(next.date).split(',')[0]}, ${formatTime(next.start)}` : 'Fully booked for now'}</span></span>
                  </button>
                )
              })}
            </div>
            {tried && !doctor && <p className="mt-2 font-semibold text-alert">Choose a doctor first.</p>}
          </section>

          {doctor && (
            <section ref={times} className="mt-9 scroll-mt-4">
              <h2 className="mb-2 text-xl font-extrabold">When suits you?</h2>
              {taken && <p className="mb-2 font-semibold text-alert">That time is no longer free, or you already have a visit then. Please pick another.</p>}
              <TimePicker doctor={doctor} minutes={minutes} date={date} start={slot?.start ?? ''} onDate={(d) => { setDate(d); setSlot(null) }} onSlot={(s) => { setSlot(s); setTaken(false) }} />
              {tried && !slot && <p className="mt-2 font-semibold text-alert">Pick a time.</p>}
            </section>
          )}

          {doctor && slot && (
            <section className="mt-9">
              <h2 className="mb-3 text-xl font-extrabold">Your details</h2>
              <div className="grid max-w-[760px] gap-4 sm:grid-cols-2">
                <Field label="First name" error={shown.first}>{(id, by) => <input id={id} aria-describedby={by} autoComplete="off" maxLength={MAX.name} className="field" value={form.first} onChange={set('first')} />}</Field>
                <Field label="Last name" error={shown.last}>{(id, by) => <input id={id} aria-describedby={by} autoComplete="off" maxLength={MAX.name} className="field" value={form.last} onChange={set('last')} />}</Field>
                <Field label="Mobile number" error={shown.phone}>{(id, by) => <input id={id} aria-describedby={by} type="tel" autoComplete="off" maxLength={MAX.phone} className="field" value={form.phone} onChange={set('phone')} />}</Field>
                <Field label="Date of birth" error={shown.dob}>{(id, by) => <input id={id} aria-describedby={by} type="date" min={OLDEST_DOB()} max={todayISO()} className="field" value={form.dob} onChange={set('dob')} />}</Field>
                <Field label="What is it about?" className="sm:col-span-2" error={shown.reason}>{(id, by) => <input id={id} aria-describedby={by} maxLength={MAX.line} className="field" value={form.reason} onChange={set('reason')} />}</Field>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-4 rounded-2xl bg-paper p-5">
                <p className="min-w-[220px] flex-1"><strong>{formatDateLong(date)}, {formatTime(slot.start)}</strong><br />{doctor.name}, {clinic?.name}</p>
                <button type="button" onClick={submit} className={buttonClass('primary', 'min-h-[50px] px-7 text-base')}><Check className="h-5 w-5" aria-hidden /> Confirm booking</button>
              </div>
              <p className="mt-3 text-sm text-muted">This is a demo. Please use made-up details. They stay in this browser.</p>
            </section>
          )}
        </main>
      )}
    </div>
  )
}
