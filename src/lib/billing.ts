import type { Appointment, ClinicState, Invoice } from '@/types'
import { ageFromDob, todayISO } from './dates'
import { VISIT_TYPE_LABEL } from './labels'
import { uid } from './utils'

export const subtotal = (invoice: Invoice) => invoice.items.reduce((sum, item) => sum + item.amount, 0)
export const discountOf = (invoice: Invoice) => (invoice.discounted ? Math.round(subtotal(invoice) * 0.2 * 100) / 100 : 0)
export const totalDue = (invoice: Invoice) => Math.max(0, subtotal(invoice) - discountOf(invoice) - invoice.hmo)

export const invoiceFor = (state: ClinicState, appointmentId: string) =>
  state.invoices.find((invoice) => invoice.appointmentId === appointmentId)

export function draftInvoice(state: ClinicState, appointment: Appointment): Invoice {
  const doctor = state.doctors.find((d) => d.id === appointment.doctorId)
  const patient = state.patients.find((p) => p.id === appointment.patientId)
  const highest = Math.max(5199, ...state.invoices.map((i) => Number(i.number.slice(4)) || 0))
  return {
    id: uid('inv'),
    number: `INV-${highest + 1}`,
    patientId: appointment.patientId,
    doctorId: appointment.doctorId,
    appointmentId: appointment.id,
    date: todayISO(),
    items: [
      {
        label: [VISIT_TYPE_LABEL[appointment.visitType], doctor?.specialty.toLowerCase()].filter(Boolean).join(', '),
        amount: Math.max(0, (doctor?.consultationFee ?? 0) + state.visitTypes[appointment.visitType].feeDelta),
      },
    ],
    discounted: patient ? ageFromDob(patient.dob) >= 60 : false,
    hmo: 0,
    status: 'Unpaid',
  }
}
