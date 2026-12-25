import { useState } from 'react'
import type { Appointment } from '@/types'
import { formatDateLong, formatTime, timeToMinutes, todayISO } from '@/lib/dates'
import { nextOpening } from '@/lib/scheduling'
import { findDoctor, findPatient, patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, Field, Modal } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'
import { TimePicker } from './TimePicker'

/** Moves an upcoming visit, or books again after a no show or cancellation. */
export function RescheduleDialog({ appointment: a, onClose }: { appointment: Appointment; onClose: () => void }) {
  const { state, rescheduleAppointment, bookAppointment } = useClinic()
  const { setDate: showDate, select } = useSession()
  const toast = useToast()
  const minutes = timeToMinutes(a.end) - timeToMinutes(a.start)
  const again = a.status === 'No Show' || a.status === 'Cancelled'
  const [doctorId, setDoctorId] = useState(a.doctorId)
  const doctor = findDoctor(state, doctorId)!
  const [date, setDate] = useState(() =>
    again || a.date < todayISO() ? (nextOpening(doctor, state.appointments, minutes)?.date ?? todayISO()) : a.date,
  )
  const [slot, setSlot] = useState<{ start: string; end: string; clinicId: string } | null>(null)
  const patient = findPatient(state, a.patientId)

  const save = () => {
    if (!slot) return
    const to = { doctorId, date, start: slot.start, end: slot.end, clinicId: slot.clinicId }
    if (again) {
      const fresh = bookAppointment({ ...to, patientId: a.patientId, visitType: a.visitType, reason: a.reason, channel: 'Front desk' })
      select(fresh.id)
    } else {
      rescheduleAppointment(a.id, to)
      select(a.id)
    }
    showDate(date)
    onClose()
    toast.push({
      title: `${again ? 'Booked for' : 'Moved to'} ${formatTime(slot.start)}, ${formatDateLong(date)}`,
      description: `${patient?.firstName} has been sent the ${again ? 'details' : 'new time'}.`,
    })
  }

  return (
    <Modal
      title={again ? 'Book a new time' : 'Reschedule'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Button kind="primary" disabled={!slot} onClick={save}>
            {slot ? `${again ? 'Book' : 'Move to'} ${formatTime(slot.start)}` : 'Pick a time'}
          </Button>
        </>
      }
    >
      <p className="mb-4 text-muted">
        {patientName(patient)}, {minutes} minutes. {again ? 'Was' : 'Now'} {formatTime(a.start)} on {formatDateLong(a.date)}.
      </p>
      <Field label="Doctor" className="mb-4">
        {(id) => (
          <select id={id} className="field" value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setSlot(null) }}>
            {state.doctors.map((d) => (
              <option key={d.id} value={d.id}>{`${d.name}, ${d.specialty}`}</option>
            ))}
          </select>
        )}
      </Field>
      <TimePicker
        doctor={doctor}
        minutes={minutes}
        date={date}
        start={slot?.start ?? ''}
        excludeAppointmentId={a.id}
        patientId={a.patientId}
        onDate={(d) => { setDate(d); setSlot(null) }}
        onSlot={setSlot}
      />
    </Modal>
  )
}
