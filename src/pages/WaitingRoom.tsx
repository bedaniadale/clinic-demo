import { Link, useNavigate } from 'react-router-dom'
import { MonitorPlay } from 'lucide-react'
import type { Appointment } from '@/types'
import { differenceInMinutes, formatTime, parseISO, timeToMinutes, todayISO } from '@/lib/dates'
import { estimatedWaitMinutes } from '@/lib/scheduling'
import { invoiceFor, totalDue } from '@/lib/billing'
import { cn, formatCurrency } from '@/lib/utils'
import { appointmentsOn, findDoctor, findPatient, patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, buttonClass, DoctorPhoto, PageTitle, PatientBadge, useNow } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'
import { useStartVisit } from '@/components/calendar/AppointmentPanel'

export default function WaitingRoom() {
  const { state, checkIn, patchAppointment } = useClinic()
  const { role, openBill, select, setDate } = useSession()
  const toast = useToast()
  const navigate = useNavigate()
  const startVisit = useStartVisit()
  const now = useNow()
  const all = appointmentsOn(state, todayISO())
  const mine = (a: Appointment) => role === 'desk' || a.doctorId === role
  const waiting = all.filter((a) => a.status === 'Waiting' && mine(a)).sort((a, b) => (a.checkedInAt ?? '').localeCompare(b.checkedInAt ?? ''))
  const minutes = now.getHours() * 60 + now.getMinutes()
  const due = all.filter((a) => (a.status === 'Confirmed' || a.status === 'Scheduled') && mine(a) && timeToMinutes(a.start) <= minutes + 90)
  const unpaid = role === 'desk' ? all.filter((a) => a.status === 'Completed' && invoiceFor(state, a.id)?.status === 'Unpaid') : []
  const rooms = state.doctors.filter((d) => role === 'desk' || d.id === role).map((doctor) => ({ doctor, visit: all.find((a) => a.doctorId === doctor.id && a.status === 'In Consultation') }))
  const show = (a: Appointment) => { setDate(a.date); select(a.id); navigate('/') }

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-6 lg:px-6">
      <PageTitle title={waiting.length === 0 ? 'Nobody is waiting' : `${waiting.length} ${waiting.length === 1 ? 'person' : 'people'} waiting`}>
        <Link to="/screen" className={buttonClass('plain')}><MonitorPlay className="h-4 w-4" aria-hidden /> Open waiting room screen</Link>
      </PageTitle>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section aria-label="Waiting">
            {waiting.length === 0 ? <p className="card p-6 text-muted">Patients show up here once they are marked as arrived.</p> : (
              <ul className="space-y-3">
                {waiting.map((a) => {
                  const patient = findPatient(state, a.patientId)
                  const doctor = findDoctor(state, a.doctorId)
                  const waited = a.checkedInAt ? Math.max(0, differenceInMinutes(now, parseISO(a.checkedInAt))) : 0
                  const left = estimatedWaitMinutes(a, doctor, all)
                  return (
                    <li key={a.id} className="card flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
                      <p className="w-[74px] text-xl font-extrabold">{a.queueToken}</p>
                      <div className="min-w-[180px] flex-1">
                        <button type="button" onClick={() => show(a)} className="min-h-[40px] max-w-full text-left text-lg font-bold leading-tight underline-offset-4 hover:underline">{patientName(patient)}</button>
                        <p className="text-sm text-muted">{formatTime(a.start)} with {doctor?.name}</p>
                      </div>
                      <div className="min-w-[120px]">
                        <p className={cn('font-bold', waited >= 20 && 'text-alert')}>Waited {waited} min</p>
                        <p className="text-sm text-muted">{left ? `About ${left} min to go` : 'Can go in now'}</p>
                      </div>
                      <Button kind="primary" onClick={() => startVisit(a)}>Start visit</Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
          <section>
            <h2 className="mb-2 text-lg font-bold">Expected in the next 90 minutes</h2>
            {due.length === 0 ? <p className="card p-6 text-muted">No more arrivals in the next 90 minutes.</p> : (
              <ul className="card divide-y divide-line">
                {due.map((a) => {
                  const patient = findPatient(state, a.patientId)
                  const late = minutes - timeToMinutes(a.start)
                  return (
                    <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 pl-4">
                      <PatientBadge patient={patient} size={36} />
                      <div className="min-w-[170px] flex-1"><p className="font-bold leading-tight">{patientName(patient)}</p><p className="text-sm text-muted">{formatTime(a.start)} with {findDoctor(state, a.doctorId)?.name}{late > 0 && <strong className="text-alert">, {late} min late</strong>}</p></div>
                      <Button onClick={() => {
                        const token = checkIn(a.id)
                        toast.push({ title: `${patient?.firstName} is checked in`, description: `Queue number ${token}.`, action: { label: 'Undo', run: () => patchAppointment(a.id, { status: a.status, queueToken: undefined, checkedInAt: undefined }) } })
                      }}>Mark as arrived</Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
        <div className="space-y-6">
          <section>
            <h2 className="mb-2 text-lg font-bold">In the rooms</h2>
            <ul className="card divide-y divide-line">
              {rooms.map(({ doctor, visit }) => (
                <li key={doctor.id} className="flex min-h-[72px] items-center gap-4 px-4 py-3">
                  <DoctorPhoto doctor={doctor} size={40} />
                  <div className="min-w-0 flex-1"><p className="font-bold leading-tight">{visit ? patientName(findPatient(state, visit.patientId)) : 'Room is free'}</p><p className="text-sm text-muted">{doctor.name}, {doctor.room}</p></div>
                  {visit?.consultStartedAt && <span className="whitespace-nowrap text-sm font-semibold">{Math.max(0, differenceInMinutes(now, parseISO(visit.consultStartedAt)))} min</span>}
                </li>
              ))}
            </ul>
          </section>
          {unpaid.length > 0 && (
            <section>
              <h2 className="mb-2 text-lg font-bold">Finished, still to pay</h2>
              <ul className="card divide-y divide-line">
                {unpaid.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 p-3 pl-4"><p className="min-w-0 flex-1 font-bold">{patientName(findPatient(state, a.patientId))}</p><Button onClick={() => openBill(a.id)}>Take {formatCurrency(totalDue(invoiceFor(state, a.id)!))}</Button></li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
