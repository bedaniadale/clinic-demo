import type {
  Appointment,
  Clinic,
  ClinicState,
  Doctor,
  Invoice,
  Medicine,
  NotificationMessage,
  Patient,
  Prescription,
  ReminderSettings,
  SoapNote,
  VisitType,
  VisitTypeSetting,
} from '@/types'
import { canMarkNoShow } from '@/lib/scheduling'

export type Action =
  | { type: 'hydrate'; state: ClinicState }
  | { type: 'reset'; state: ClinicState }
  | { type: 'appointment/add'; appointment: Appointment }
  | { type: 'appointment/patch'; id: string; patch: Partial<Appointment> }
  | { type: 'appointment/remove'; id: string }
  | { type: 'patient/add'; patient: Patient }
  | { type: 'patient/patch'; id: string; patch: Partial<Patient> }
  | { type: 'doctor/add'; doctor: Doctor }
  | { type: 'doctor/patch'; id: string; patch: Partial<Doctor> }
  | { type: 'note/save'; note: SoapNote }
  | { type: 'note/remove'; id: string }
  | { type: 'prescription/save'; prescription: Prescription }
  | { type: 'prescription/remove'; id: string }
  | { type: 'medicine/add'; medicine: Medicine }
  | { type: 'notifications/add'; messages: NotificationMessage[] }
  | { type: 'notifications/replace'; messages: NotificationMessage[] }
  | { type: 'notifications/patch'; id: string; patch: Partial<NotificationMessage> }
  | { type: 'notifications/clear' }
  | { type: 'settings/patch'; patch: Partial<ReminderSettings> }
  | { type: 'clinic/save'; clinic: Clinic }
  | { type: 'invoice/save'; invoice: Invoice }
  | { type: 'visitType/patch'; visitType: VisitType; patch: Partial<VisitTypeSetting> }

function upsert<T extends { id: string }>(items: T[], item: T): T[] {
  const index = items.findIndex((existing) => existing.id === item.id)
  if (index === -1) return [...items, item]
  const next = items.slice()
  next[index] = item
  return next
}

function patchById<T extends { id: string }>(items: T[], id: string, patch: Partial<T>): T[] {
  return items.map((item) => (item.id === id ? { ...item, ...patch } : item))
}

export function clinicReducer(state: ClinicState, action: Action): ClinicState {
  switch (action.type) {
    case 'hydrate':
    case 'reset':
      return action.state

    case 'appointment/add':
      return { ...state, appointments: [...state.appointments, action.appointment] }

    case 'appointment/patch': {
      const current = state.appointments.find((item) => item.id === action.id)
      // Whoever asks, a visit that has not started yet is never a no show.
      if (action.patch.status === 'No Show' && !(current && canMarkNoShow({ ...current, ...action.patch, status: current.status }))) return state
      return {
        ...state,
        appointments: patchById(state.appointments, action.id, action.patch),
      }
    }

    case 'appointment/remove':
      return {
        ...state,
        appointments: state.appointments.filter((item) => item.id !== action.id),
      }

    case 'patient/add':
      return { ...state, patients: [...state.patients, action.patient] }

    case 'patient/patch':
      return { ...state, patients: patchById(state.patients, action.id, action.patch) }

    case 'doctor/add':
      return { ...state, doctors: [...state.doctors, action.doctor] }

    case 'doctor/patch':
      return { ...state, doctors: patchById(state.doctors, action.id, action.patch) }

    case 'note/save':
      return { ...state, soapNotes: upsert(state.soapNotes, action.note) }

    case 'note/remove':
      return { ...state, soapNotes: state.soapNotes.filter((item) => item.id !== action.id) }

    case 'prescription/save':
      return { ...state, prescriptions: upsert(state.prescriptions, action.prescription) }

    case 'prescription/remove':
      return {
        ...state,
        prescriptions: state.prescriptions.filter((item) => item.id !== action.id),
      }

    case 'medicine/add':
      return { ...state, medicines: [...state.medicines, action.medicine] }

    case 'notifications/add':
      if (action.messages.length === 0) return state
      return { ...state, notifications: [...state.notifications, ...action.messages] }

    case 'notifications/replace':
      return { ...state, notifications: action.messages }

    case 'notifications/patch':
      return {
        ...state,
        notifications: patchById(state.notifications, action.id, action.patch),
      }

    case 'notifications/clear':
      return { ...state, notifications: [] }

    case 'settings/patch':
      return { ...state, reminderSettings: { ...state.reminderSettings, ...action.patch } }

    case 'clinic/save':
      return { ...state, clinics: upsert(state.clinics, action.clinic) }

    case 'invoice/save':
      return { ...state, invoices: upsert(state.invoices, action.invoice) }

    case 'visitType/patch':
      return {
        ...state,
        visitTypes: {
          ...state.visitTypes,
          [action.visitType]: { ...state.visitTypes[action.visitType], ...action.patch },
        },
      }

    default:
      return state
  }
}
