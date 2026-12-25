import type { Appointment, ClinicState, Patient } from '@/types'
import { combine, now as clock } from '@/lib/dates'

export function patientName(patient: Patient | undefined): string {
  if (!patient) return 'Unknown patient'
  return `${patient.firstName} ${patient.lastName}`
}

export function findPatient(state: ClinicState, id: string | undefined) {
  return state.patients.find((patient) => patient.id === id)
}

export function findDoctor(state: ClinicState, id: string | undefined) {
  return state.doctors.find((doctor) => doctor.id === id)
}

export function findClinic(state: ClinicState, id: string | undefined) {
  return state.clinics.find((clinic) => clinic.id === id)
}

export function findAppointment(state: ClinicState, id: string | undefined) {
  return state.appointments.find((appointment) => appointment.id === id)
}

export function appointmentsOn(state: ClinicState, dateISO: string) {
  return state.appointments
    .filter((appointment) => appointment.date === dateISO)
    .sort((a, b) => a.start.localeCompare(b.start))
}

export function appointmentsForPatient(state: ClinicState, patientId: string) {
  return state.appointments
    .filter((appointment) => appointment.patientId === patientId)
    .sort((a, b) => `${b.date} ${b.start}`.localeCompare(`${a.date} ${a.start}`))
}

export function notesForPatient(state: ClinicState, patientId: string) {
  return state.soapNotes
    .filter((note) => note.patientId === patientId)
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function prescriptionsForPatient(state: ClinicState, patientId: string) {
  return state.prescriptions
    .filter((prescription) => prescription.patientId === patientId)
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function upcomingFor(state: ClinicState, patientId: string, now = clock()) {
  return state.appointments
    .filter((appointment) => appointment.patientId === patientId)
    .filter((appointment) => appointment.status === 'Scheduled' || appointment.status === 'Confirmed')
    .filter((appointment) => combine(appointment.date, appointment.start).getTime() >= now.getTime())
    .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))
}

/** Ordered waiting list for the flow board — earliest token first. */
export function queueFor(appointments: Appointment[], doctorId?: string) {
  return appointments
    .filter((appointment) => !doctorId || appointment.doctorId === doctorId)
    .filter(
      (appointment) =>
        appointment.status === 'Waiting' ||
        appointment.status === 'In Consultation' ||
        appointment.status === 'Completed',
    )
    .sort((a, b) => (a.queueToken ?? 'zzz').localeCompare(b.queueToken ?? 'zzz'))
}
