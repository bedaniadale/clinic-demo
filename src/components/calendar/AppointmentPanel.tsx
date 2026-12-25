import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Phone, TriangleAlert, X } from 'lucide-react'
import type { Appointment } from '@/types'
import { ageFromDob, differenceInMinutes, format, formatDateLong, formatDateShort, formatTime, parseISO } from '@/lib/dates'
import { invoiceFor, totalDue } from '@/lib/billing'
import { VISIT_TYPE_LABEL } from '@/lib/labels'
import { canMarkNoShow } from '@/lib/scheduling'
import { cn, focusSoon, formatCurrency } from '@/lib/utils'
import { findClinic, findDoctor, findPatient, notesForPatient, patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, buttonClass, DoctorPhoto, Modal, StatusTag, useNow } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'
import { RescheduleDialog } from '@/components/booking/RescheduleDialog'

/** Starting or reopening a visit always happens as the appointment's doctor. */
export function useStartVisit() {
  const { state, setAppointmentStatus } = useClinic()
  const { role, setRole } = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  return (appointment: Appointment) => {
    const doctor = findDoctor(state, appointment.doctorId)
    if (appointment.status !== 'In Consultation') setAppointmentStatus(appointment.id, 'In Consultation')
    if (role !== appointment.doctorId) {
      setRole(appointment.doctorId)
      toast.push({ title: `You are now working as ${doctor?.name}`, description: 'Notes and prescriptions are written by the doctor.' })
    }
    navigate(`/visit/${appointment.id}`, { state: { fromDesk: role === 'desk' } })
  }
}

export function AppointmentPanel({ appointment: a, onClose }: { appointment: Appointment; onClose: () => void }) {
  const { state, checkIn, setAppointmentStatus, patchAppointment, sendReminder } = useClinic()
  const { role, openBill } = useSession()
  const [dialog, setDialog] = useState<'move' | 'cancel' | null>(null)
  const startVisit = useStartVisit()
  const toast = useToast()
  const now = useNow()
  const footer = useRef<HTMLDivElement>(null)
  // Each step swaps the main button. Keep keyboard focus on it when that happens.
  const lastStatus = useRef(a.status)
  useEffect(() => {
    if (lastStatus.current === a.status) return
    lastStatus.current = a.status
    if (document.activeElement === document.body) focusSoon(() => footer.current?.querySelector('button'), true)
  }, [a.status])
  const patient = findPatient(state, a.patientId)
  const doctor = findDoctor(state, a.doctorId)
  const clinic = findClinic(state, a.clinicId)
  const invoice = invoiceFor(state, a.id)
  const lastNote = patient && notesForPatient(state, patient.id).find((n) => n.appointmentId !== a.id)
  if (!patient || !doctor) return null

  const upcoming = a.status === 'Scheduled' || a.status === 'Confirmed'
  const isToday = a.date === format(now, 'yyyy-MM-dd')
  const paid = invoice?.status === 'Paid'
  const elsewhere = state.appointments.find((x) => x.doctorId === a.doctorId && x.status === 'In Consultation' && x.id !== a.id)
  const clock = (iso?: string) => (iso ? format(parseISO(iso), 'h:mm a') : '')

  const arrive = () => {
    const token = checkIn(a.id)
    toast.push({
      title: `${patient.firstName} is checked in`,
      description: `Queue number ${token}, ${doctor.room}.`,
      action: {
        label: 'Undo',
        run: () => patchAppointment(a.id, { status: a.status, queueToken: undefined, checkedInAt: undefined }),
      },
    })
  }

  const steps = [
    { label: 'Arrived', at: clock(a.checkedInAt), done: Boolean(a.checkedInAt) },
    { label: 'In visit', at: clock(a.consultStartedAt), done: Boolean(a.consultStartedAt) },
    { label: 'Finished', at: clock(a.completedAt), done: a.status === 'Completed' },
    { label: 'Paid', at: clock(invoice?.paidAt), done: Boolean(paid) },
  ]

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="appointment-name" tabIndex={-1} className="rounded-lg text-[22px] font-extrabold leading-tight">{patientName(patient)}</h2>
            <p className="mt-0.5 text-muted">
              {ageFromDob(patient.dob)} years old, {patient.gender.toLowerCase()}, {patient.mrn}
            </p>
          </div>
          <button type="button" aria-label="Close appointment" onClick={() => { onClose(); focusSoon(`[data-appointment="${a.id}"]`) }} className="-mr-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-paper">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Link to={`/patients/${patient.id}`} className={buttonClass('plain')}>
            Open chart
          </Link>
          <Button
            kind="quiet"
            className="px-2"
            aria-label={`Call ${patient.firstName}, ${patient.phone}`}
            onClick={() => toast.push({ title: `Calling ${patient.firstName} on ${patient.phone}`, description: 'Simulated in this demo. No call is placed.' })}
          >
            <Phone className="h-4 w-4" aria-hidden /> {patient.phone}
          </Button>
        </div>

        {patient.allergies.length > 0 && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-alert-soft px-3 py-2.5 font-semibold text-alert">
            <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden /> Allergic to {patient.allergies.join(', ').toLowerCase()}
          </p>
        )}

        <div className="mt-4 rounded-2xl bg-paper p-4">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="whitespace-nowrap text-lg font-bold leading-snug">
              {formatTime(a.start).slice(-2) === formatTime(a.end).slice(-2) ? formatTime(a.start).slice(0, -3) : formatTime(a.start)} to {formatTime(a.end)}
            </p>
            <StatusTag status={a.status} />
          </div>
          <p className="text-muted">{formatDateLong(a.date)}</p>
          <div className="mt-3 flex items-center gap-3">
            <DoctorPhoto doctor={doctor} size={38} />
            <div>
              <p className="font-semibold leading-tight">{doctor.name}</p>
              <p className="text-sm text-muted">
                {doctor.room}, {clinic?.name}
              </p>
            </div>
          </div>
          <p className="mt-3">
            <span className="font-semibold">{VISIT_TYPE_LABEL[a.visitType]}.</span> {a.reason}
          </p>
          <p className="mt-1 text-sm text-muted">
            Booked {a.channel === 'Booking page' ? 'online' : a.channel === 'Phone' ? 'by phone' : 'at the front desk'}
            {a.queueToken ? `. Queue number ${a.queueToken}` : ''}
          </p>
          {a.status === 'Cancelled' && <p className="mt-2 font-semibold">Reason: {a.cancelledReason}</p>}
        </div>

        {a.status !== 'Cancelled' && a.status !== 'No Show' && (
          <ol className="mt-4 grid grid-cols-4" aria-label="Progress">
            {steps.map((step, i) => (
              <li key={step.label} className="relative text-center">
                {i > 0 && <span aria-hidden className={cn('absolute right-1/2 top-3 h-0.5 w-full', step.done ? 'bg-brand' : 'bg-[#c6d3d2]')} />}
                <span
                  className={cn(
                    'relative z-[1] mx-auto grid h-6 w-6 place-items-center rounded-full border-2',
                    step.done ? 'border-brand bg-brand text-white' : 'border-[#c6d3d2] bg-white',
                  )}
                >
                  {step.done && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
                </span>
                <span className={cn('mt-1 block text-sm font-semibold', !step.done && 'text-muted')}>{step.label}</span>
                <span className="block min-h-[1.3rem] text-sm text-muted">{step.at}</span>
              </li>
            ))}
          </ol>
        )}

        {lastNote && (
          <div className="mt-3 border-t border-line pt-3">
            <p className="text-sm text-muted">Last visit, {formatDateShort(lastNote.date)}</p>
            <p className="font-semibold">{lastNote.assessment.diagnoses[0]}</p>
          </div>
        )}
        {upcoming && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-4">
            <Button onClick={() => setDialog('move')}>Reschedule</Button>
            <Button
              onClick={() => {
                const result = sendReminder(a.id)
                toast.push(
                  result === 'sent'
                    ? { title: 'Reminder sent', description: `To ${patient.firstName}. Simulated in this demo.` }
                    : result === 'failed'
                      ? { title: 'Reminder not sent', description: `${patient.firstName} has no contact details for it.`, variant: 'error' }
                      : { title: 'Reminders are turned off', description: 'Turn them on in Reminders.', variant: 'error' },
                )
              }}
            >
              Send reminder
            </Button>
            {(isToday || canMarkNoShow(a, now)) && (
              <Button
                disabled={!canMarkNoShow(a, now)}
                aria-describedby={canMarkNoShow(a, now) ? undefined : 'no-show-note'}
                onClick={() => {
                  setAppointmentStatus(a.id, 'No Show')
                  toast.push({ title: `${patient.firstName} marked as a no show`, action: { label: 'Undo', run: () => patchAppointment(a.id, { status: a.status }) } })
                }}
              >
                No show
              </Button>
            )}
            <Button kind="danger" onClick={() => setDialog('cancel')}>
              Cancel
            </Button>
            {isToday && !canMarkNoShow(a, now) && (
              <p id="no-show-note" className="w-full text-sm text-muted">No show opens at {formatTime(a.start)}.</p>
            )}
          </div>
        )}
      </div>

      <div ref={footer} className="border-t border-line p-4">
        {upcoming && isToday && (
          <Button kind="primary" className="min-h-[50px] w-full text-base" onClick={arrive}>
            Mark as arrived
          </Button>
        )}
        {upcoming && !isToday && a.status === 'Scheduled' && (
          <Button
            kind="primary"
            className="min-h-[50px] w-full text-base"
            onClick={() => {
              setAppointmentStatus(a.id, 'Confirmed')
              toast.push({ title: 'Appointment confirmed' })
            }}
          >
            Confirm appointment
          </Button>
        )}
        {upcoming && !isToday && a.status === 'Confirmed' && (
          <p className="text-center text-muted">Check-in opens on the day of the visit.</p>
        )}
        {a.status === 'Waiting' && (
          <>
            <Button kind="primary" className="min-h-[50px] w-full text-base" onClick={() => startVisit(a)}>
              Start visit{role === a.doctorId ? '' : ` as ${doctor.name}`}
            </Button>
            <p className="mt-2 text-center text-sm text-muted">
              Waiting {a.checkedInAt ? Math.max(0, differenceInMinutes(now, parseISO(a.checkedInAt))) : 0} min.
              {elsewhere && ` ${doctor.name} is with another patient.`}
            </p>
          </>
        )}
        {a.status === 'In Consultation' && (
          <Button kind="primary" className="min-h-[50px] w-full text-base" onClick={() => startVisit(a)}>
            Continue the visit note
          </Button>
        )}
        {a.status === 'Completed' && invoice && (
          <>
            <Button kind={paid || role !== 'desk' ? 'plain' : 'primary'} className="min-h-[50px] w-full text-base" onClick={() => openBill(a.id)}>
              {paid ? 'View receipt' : role === 'desk' ? `Take payment, ${formatCurrency(totalDue(invoice))}` : 'View bill'}
            </Button>
            {!paid && role !== 'desk' && <p className="mt-2 text-center text-sm text-muted">The front desk takes the payment.</p>}
          </>
        )}
        {(a.status === 'No Show' || a.status === 'Cancelled') && (
          <Button kind="primary" className="min-h-[50px] w-full text-base" onClick={() => setDialog('move')}>
            Book a new time
          </Button>
        )}
      </div>

      {dialog === 'move' && <RescheduleDialog appointment={a} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && (
        <CancelDialog
          name={patient.firstName}
          onClose={() => setDialog(null)}
          onConfirm={(reason) => {
            setAppointmentStatus(a.id, 'Cancelled', reason)
            setDialog(null)
            toast.push({ title: 'Appointment cancelled', description: `${patient.firstName} has been told and the time is free again.` })
          }}
        />
      )}
    </div>
  )
}

const REASONS = ['Patient asked to cancel', 'Doctor is unavailable', 'Booked by mistake', 'Patient is unwell']

function CancelDialog({ name, onClose, onConfirm }: { name: string; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState(REASONS[0])
  return (
    <Modal
      title="Cancel this appointment?"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Keep it</Button>
          <Button kind="danger" onClick={() => onConfirm(reason)}>
            Cancel appointment
          </Button>
        </>
      }
    >
      <p className="mb-3 text-muted">{name} will get a text and email. The time opens up for someone else.</p>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Reason</legend>
        {REASONS.map((r) => (
          <label key={r} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-paper">
            <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="h-5 w-5 accent-[#145a5f]" />
            {r}
          </label>
        ))}
      </fieldset>
    </Modal>
  )
}
