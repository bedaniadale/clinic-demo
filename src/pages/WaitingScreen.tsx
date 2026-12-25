import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { format, fromISODate, todayISO } from '@/lib/dates'
import { appointmentsOn } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { DoctorPhoto, Segmented, useNow } from '@/components/ui'
import { Logo } from '@/components/layout/AppShell'

/** What patients see on the wall: queue numbers only, never names. */
export default function WaitingScreen() {
  const { state } = useClinic()
  const now = useNow(5000)
  const [place, setPlace] = useState(state.clinics[0].id)
  const today = appointmentsOn(state, todayISO()).filter((a) => a.clinicId === place)
  // Someone still being seen or waiting stays on the wall even if the doctor's hours were changed.
  const here = state.doctors.filter(
    (d) =>
      today.some((a) => a.doctorId === d.id && (a.status === 'In Consultation' || a.status === 'Waiting')) ||
      (!d.timeOff.includes(todayISO()) && (d.schedule[fromISODate(todayISO()).getDay()] ?? []).some((w) => w.clinicId === place)),
  )
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="flex flex-wrap items-center gap-4 border-b border-line px-5 py-4 lg:px-10">
        <Logo />
        <Link to="/waiting-room" className="inline-flex min-h-[42px] items-center gap-2 rounded-full px-3 font-semibold text-muted hover:bg-paper"><ArrowLeft className="h-4 w-4" aria-hidden /> Back to staff view</Link>
        <Segmented label="Clinic" value={place} onChange={setPlace} options={state.clinics.map((c) => ({ value: c.id, label: c.name }))} />
        <time className="ml-auto text-3xl font-extrabold">{format(now, 'h:mm a')}</time>
      </header>
      <main className="grid flex-1 content-start gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3 lg:p-10">
        <h1 className="sr-only">Now seeing</h1>
        {here.length === 0 && <p className="text-lg text-muted">No doctors at this clinic today.</p>}
        {here.map((d) => {
          const current = today.find((a) => a.doctorId === d.id && a.status === 'In Consultation')
          const next = today.filter((a) => a.doctorId === d.id && a.status === 'Waiting').sort((a, b) => (a.queueToken ?? '').localeCompare(b.queueToken ?? ''))
          return (
            <section key={d.id} className="rounded-3xl bg-paper p-6">
              <div className="flex items-center gap-4"><DoctorPhoto doctor={d} size={56} /><div><h2 className="text-xl font-extrabold leading-tight">{d.name}</h2><p className="text-lg text-muted">{d.room}</p></div></div>
              <p className="mt-5 text-lg text-muted">Now seeing</p>
              <p className="text-5xl font-extrabold leading-tight xl:text-6xl" aria-live="polite">{current?.queueToken ?? 'No one yet'}</p>
              <p className="mt-2 text-lg">{next.length ? <>Next: <strong>{next.map((a) => a.queueToken).join(', ')}</strong></> : 'No one waiting'}</p>
            </section>
          )
        })}
      </main>
    </div>
  )
}
