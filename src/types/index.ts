/**
 * Domain model for the Multi-Doctor Outpatient EHR & Clinic Appointment System.
 *
 * Dates are stored as ISO date strings (`yyyy-MM-dd`) and times as 24h `HH:mm`
 * strings so that everything stays JSON-serialisable for localStorage.
 */

export type ID = string

/* ------------------------------------------------------------------ */
/* Clinics & doctors                                                    */
/* ------------------------------------------------------------------ */

export interface Clinic {
  id: ID
  name: string
  address: string
  phone: string
  /** Short code used as a prefix in queue tokens, e.g. "MC" -> MC-014 */
  code: string
}

/** A contiguous working window inside a single weekday. */
export interface WorkingWindow {
  start: string // 'HH:mm'
  end: string // 'HH:mm'
  clinicId: ID
}

/** Weekday index (0 = Sunday … 6 = Saturday) mapped to working windows. */
export type WeeklySchedule = Record<number, WorkingWindow[]>

export interface Doctor {
  id: ID
  name: string
  specialty: string
  qualifications: string
  registrationNo: string
  email: string
  phone: string
  /** Consultation length in minutes — drives slot generation. */
  slotMinutes: number
  consultationFee: number
  /** Edge colour; the calendar tints are looked up from it in lib/palette. */
  color: string
  photo?: string
  room: string
  schedule: WeeklySchedule
  /** Full days off, as `yyyy-MM-dd`. */
  timeOff: string[]
  active: boolean
}

/* ------------------------------------------------------------------ */
/* Patients                                                             */
/* ------------------------------------------------------------------ */

export type Gender = 'Male' | 'Female' | 'Other'

export interface Patient {
  id: ID
  mrn: string // medical record number
  firstName: string
  lastName: string
  dob: string // yyyy-MM-dd
  gender: Gender
  phone: string
  email: string
  address: string
  bloodGroup: string
  allergies: string[]
  chronicConditions: string[]
  emergencyContact: string
  registeredAt: string // ISO timestamp
}

/* ------------------------------------------------------------------ */
/* Appointments & queue                                                 */
/* ------------------------------------------------------------------ */

export const APPOINTMENT_STATUSES = [
  'Scheduled',
  'Confirmed',
  'Waiting',
  'In Consultation',
  'Completed',
  'Cancelled',
  'No Show',
] as const

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number]

export type BookingChannel = 'Booking page' | 'Front desk' | 'Phone'

export type VisitType = 'New Consultation' | 'Follow-up' | 'Procedure' | 'Teleconsult'

export interface Appointment {
  id: ID
  patientId: ID
  doctorId: ID
  clinicId: ID
  date: string // yyyy-MM-dd
  start: string // HH:mm
  end: string // HH:mm
  visitType: VisitType
  reason: string
  status: AppointmentStatus
  channel: BookingChannel
  /** Assigned when the patient checks in; unique per doctor per day. */
  queueToken?: string
  checkedInAt?: string
  consultStartedAt?: string
  completedAt?: string
  createdAt: string
  cancelledReason?: string
}

/* ------------------------------------------------------------------ */
/* Electronic health records — SOAP                                     */
/* ------------------------------------------------------------------ */

export interface Vitals {
  bpSystolic: string
  bpDiastolic: string
  pulse: string
  temperature: string
  spo2: string
  respiratoryRate: string
  weightKg: string
  heightCm: string
}

export interface SoapNote {
  id: ID
  patientId: ID
  doctorId: ID
  appointmentId?: ID
  date: string // yyyy-MM-dd
  vitals: Vitals
  /** S — what the patient reports. */
  subjective: {
    chiefComplaint: string
    historyOfPresentIllness: string
    reviewOfSystems: string
  }
  /** O — measurable findings. */
  objective: {
    generalExam: string
    systemicExam: string
    investigations: string
  }
  /** A — clinical judgement. */
  assessment: {
    diagnoses: string[]
    differentials: string
    clinicalImpression: string
  }
  /** P — what happens next. */
  plan: {
    treatment: string
    investigationsOrdered: string
    advice: string
    referral: string
    followUpDate?: string
  }
  signedBy?: string
  createdAt: string
  updatedAt: string
}

/* ------------------------------------------------------------------ */
/* Prescriptions                                                        */
/* ------------------------------------------------------------------ */

export type MedicineForm =
  | 'Tablet'
  | 'Capsule'
  | 'Syrup'
  | 'Injection'
  | 'Ointment'
  | 'Drops'
  | 'Inhaler'

export interface Medicine {
  id: ID
  genericName: string
  form: MedicineForm
  strengths: string[]
  category: string
  /** Free-text safety note surfaced when the drug is selected. */
  caution?: string
}

export interface PrescriptionItem {
  id: ID
  medicineId?: ID
  name: string
  genericName: string
  form: MedicineForm | string
  strength: string
  /** Amount per dose, e.g. "1 tablet". */
  dosage: string
  frequency: string
  durationDays: number
  route: string
  instructions: string
}

export interface Prescription {
  id: ID
  rxNumber: string
  patientId: ID
  doctorId: ID
  clinicId: ID
  appointmentId?: ID
  soapNoteId?: ID
  date: string // yyyy-MM-dd
  diagnosis: string
  items: PrescriptionItem[]
  generalAdvice: string
  followUpDate?: string
  createdAt: string
}

/* ------------------------------------------------------------------ */
/* Notifications & reminders                                            */
/* ------------------------------------------------------------------ */

export type NotificationChannel = 'SMS' | 'Email'

export type NotificationKind =
  | 'Booking Confirmation'
  | 'Reminder - 24h'
  | 'Reminder - 2h'
  | 'Follow-up Due'
  | 'Cancellation'
  | 'Queue Called'
  | 'Reschedule'

export type NotificationStatus = 'Queued' | 'Sent' | 'Failed'

export interface NotificationMessage {
  id: ID
  kind: NotificationKind
  channel: NotificationChannel
  patientId: ID
  appointmentId?: ID
  to: string
  subject: string
  body: string
  status: NotificationStatus
  /** When the dispatcher is allowed to send it (ISO timestamp). */
  scheduledFor: string
  sentAt?: string
  failureReason?: string
  createdAt: string
  /** Stable key that prevents the scheduler emitting duplicates. */
  dedupeKey: string
}

export interface ReminderSettings {
  enabled: boolean
  smsEnabled: boolean
  emailEnabled: boolean
  confirmOnBooking: boolean
  remind24h: boolean
  remind2h: boolean
  followUpReminders: boolean
  /** How often the in-app dispatcher ticks, in seconds. */
  tickSeconds: number
  clinicSenderName: string
}

/* ------------------------------------------------------------------ */
/* Billing                                                              */
/* ------------------------------------------------------------------ */

export interface InvoiceItem {
  label: string
  amount: number
}

export type PaymentMethod = 'Cash' | 'GCash' | 'Card'

export interface Invoice {
  id: ID
  number: string
  patientId: ID
  doctorId: ID
  appointmentId?: ID
  date: string
  items: InvoiceItem[]
  /** Senior citizens and persons with disability get 20% off by law. */
  discounted: boolean
  /** Amount covered by the patient's health plan. */
  hmo: number
  status: 'Unpaid' | 'Paid'
  method?: PaymentMethod
  paidAt?: string
}

export interface VisitTypeSetting {
  minutes: number
  /** Added to (or taken off) the doctor's standard fee. */
  feeDelta: number
}

/* ------------------------------------------------------------------ */
/* Root state                                                           */
/* ------------------------------------------------------------------ */

export interface ClinicState {
  version: number
  clinics: Clinic[]
  doctors: Doctor[]
  patients: Patient[]
  appointments: Appointment[]
  soapNotes: SoapNote[]
  medicines: Medicine[]
  prescriptions: Prescription[]
  notifications: NotificationMessage[]
  reminderSettings: ReminderSettings
  invoices: Invoice[]
  visitTypes: Record<VisitType, VisitTypeSetting>
  /** Calendar date the demo data was generated for. */
  seededOn: string
  /** The appointment the "Try this first" guide walks through. */
  guideAppointmentId: ID
}
