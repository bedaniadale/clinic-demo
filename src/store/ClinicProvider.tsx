import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react'
import type {
  Appointment,
  AppointmentStatus,
  ClinicState,
  Doctor,
  Invoice,
  Medicine,
  Patient,
  Prescription,
  ReminderSettings,
  SoapNote,
  VisitType,
  VisitTypeSetting,
} from '@/types'
import { buildSeedState, STATE_VERSION } from '@/data/seed'
import { clinicReducer, type Action } from './reducer'
import { uid } from '@/lib/utils'
import { combine, now as clock, todayISO } from '@/lib/dates'
import { canMarkNoShow, nextQueueToken } from '@/lib/scheduling'
import {
  buildBookingMessages,
  buildCancellationMessages,
  buildQueueCalledMessage,
  buildRescheduleMessages,
  dispatchDueMessages,
  scanForDueReminders,
} from '@/lib/notifications'
import { useToast } from '@/components/ui/ToastProvider'

const STORAGE_KEY = 'demo-clinic-state'

function loadState(): ClinicState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return buildSeedState()
    const parsed = JSON.parse(raw) as ClinicState
    // A demo opened again on another day, or left until evening, starts fresh.
    if (parsed.version !== STATE_VERSION || parsed.seededOn !== todayISO() || clock().getHours() >= 16)
      return buildSeedState()
    return parsed
  } catch {
    return buildSeedState()
  }
}

export interface NewAppointmentInput {
  patientId: string
  doctorId: string
  clinicId: string
  date: string
  start: string
  end: string
  visitType: Appointment['visitType']
  reason: string
  channel: Appointment['channel']
  status?: 'Scheduled' | 'Confirmed'
}

interface ClinicContextValue {
  state: ClinicState
  dispatch: React.Dispatch<Action>
  bookAppointment: (input: NewAppointmentInput) => Appointment
  rescheduleAppointment: (id: string, patch: Partial<Appointment>) => void
  patchAppointment: (id: string, patch: Partial<Appointment>) => void
  saveInvoice: (invoice: Invoice) => void
  updateVisitType: (type: VisitType, patch: Partial<VisitTypeSetting>) => void
  /** 'off' when reminders or both channels are turned off, 'failed' when there is nowhere to send it. */
  sendReminder: (id: string) => 'sent' | 'off' | 'failed'
  setAppointmentStatus: (id: string, status: AppointmentStatus, reason?: string) => void
  checkIn: (id: string) => string | undefined
  addPatient: (patient: Omit<Patient, 'id' | 'mrn' | 'registeredAt'>) => Patient
  updatePatient: (id: string, patch: Partial<Patient>) => void
  addDoctor: (doctor: Omit<Doctor, 'id'>) => Doctor
  updateDoctor: (id: string, patch: Partial<Doctor>) => void
  toggleTimeOff: (doctorId: string, dateISO: string) => void
  saveNote: (note: SoapNote) => void
  savePrescription: (prescription: Prescription) => void
  addMedicine: (medicine: Omit<Medicine, 'id'>) => Medicine
  updateSettings: (patch: Partial<ReminderSettings>) => void
  runReminderScan: (options?: { silent?: boolean }) => { queued: number; sent: number; failed: number }
  retryNotification: (id: string) => void
  resetDemoData: () => void
}

const ClinicContext = createContext<ClinicContextValue | null>(null)

export function ClinicProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(clinicReducer, undefined, loadState)
  const toast = useToast()

  /* Persist on every change. */
  useEffect(() => {
    const save = () => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
      } catch {
        // Quota exceeded or private mode: the app still works in memory.
      }
    }
    const timer = window.setTimeout(save, 250)
    window.addEventListener('pagehide', save)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', save)
    }
  }, [state])

  /* Another tab, such as the waiting room screen on a second display, follows along. */
  useEffect(() => {
    const follow = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return
      try {
        const next = JSON.parse(event.newValue) as ClinicState
        if (next.version === STATE_VERSION) dispatch({ type: 'hydrate', state: next })
      } catch {
        // Not ours to read: keep what this tab has.
      }
    }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [])

  /* ------------------------------------------------------------------ */
  /* Appointments                                                        */
  /* ------------------------------------------------------------------ */

  const bookAppointment = useCallback(
    (input: NewAppointmentInput) => {
      const appointment: Appointment = {
        ...input,
        id: uid('apt'),
        createdAt: clock().toISOString(),
        status: input.status ?? 'Confirmed',
      }
      dispatch({ type: 'appointment/add', appointment })

      const patient = state.patients.find((item) => item.id === input.patientId)
      if (patient) {
        const messages = buildBookingMessages({
          appointment,
          patient,
          doctor: state.doctors.find((item) => item.id === input.doctorId),
          clinic: state.clinics.find((item) => item.id === input.clinicId),
          settings: state.reminderSettings,
        })
        if (messages.length) dispatch({ type: 'notifications/add', messages })
      }
      return appointment
    },
    [state.clinics, state.doctors, state.patients, state.reminderSettings],
  )

  const contextFor = useCallback(
    (appointment: Appointment) => {
      const patient = state.patients.find((item) => item.id === appointment.patientId)
      if (!patient) return undefined
      return {
        appointment,
        patient,
        doctor: state.doctors.find((item) => item.id === appointment.doctorId),
        clinic: state.clinics.find((item) => item.id === appointment.clinicId),
        settings: state.reminderSettings,
      }
    },
    [state.clinics, state.doctors, state.patients, state.reminderSettings],
  )

  const patchAppointment = useCallback((id: string, patch: Partial<Appointment>) => {
    dispatch({ type: 'appointment/patch', id, patch })
  }, [])

  /** Moves the appointment and tells the patient about the new time. */
  const rescheduleAppointment = useCallback(
    (id: string, patch: Partial<Appointment>) => {
      const appointment = state.appointments.find((item) => item.id === id)
      if (!appointment) return
      dispatch({ type: 'appointment/patch', id, patch })
      const ctx = contextFor({ ...appointment, ...patch })
      const messages = ctx ? buildRescheduleMessages(ctx) : []
      if (messages.length) dispatch({ type: 'notifications/add', messages })
    },
    [contextFor, state.appointments],
  )

  const sendReminder = useCallback(
    (id: string) => {
      const appointment = state.appointments.find((item) => item.id === id)
      const ctx = appointment && contextFor(appointment)
      if (!ctx || !ctx.settings.enabled) return 'off'
      const due = scanForDueReminders({
        appointments: [appointment],
        patients: [ctx.patient],
        doctors: state.doctors,
        clinics: state.clinics,
        soapNotes: [],
        prescriptions: [],
        existing: [],
        settings: { ...ctx.settings, remind24h: true, remind2h: false },
        now: new Date(combine(appointment.date, appointment.start).getTime() - 3_600_000),
      }).map((message) => ({
        ...message,
        scheduledFor: clock().toISOString(),
        createdAt: clock().toISOString(),
        dedupeKey: `${message.dedupeKey}:manual:${uid('m')}`,
      }))
      if (!due.length) return 'off'
      // Sent by hand, so it goes out now and does not wait for the next check.
      const { messages, sentCount } = dispatchDueMessages(due)
      dispatch({ type: 'notifications/add', messages })
      return sentCount ? 'sent' : 'failed'
    },
    [contextFor, state.appointments, state.clinics, state.doctors],
  )

  const saveInvoice = useCallback((invoice: Invoice) => {
    dispatch({ type: 'invoice/save', invoice })
  }, [])

  const updateVisitType = useCallback((visitType: VisitType, patch: Partial<VisitTypeSetting>) => {
    dispatch({ type: 'visitType/patch', visitType, patch })
  }, [])

  const checkIn = useCallback(
    (id: string) => {
      const appointment = state.appointments.find((item) => item.id === id)
      if (!appointment) return undefined
      const clinic = state.clinics.find((item) => item.id === appointment.clinicId)
      const token = appointment.queueToken ?? nextQueueToken(state.appointments, clinic, appointment.date)
      dispatch({
        type: 'appointment/patch',
        id,
        patch: { status: 'Waiting', queueToken: token, checkedInAt: clock().toISOString() },
      })
      return token
    },
    [state.appointments, state.clinics],
  )

  const setAppointmentStatus = useCallback(
    (id: string, status: AppointmentStatus, reason?: string) => {
      const appointment = state.appointments.find((item) => item.id === id)
      if (!appointment || (status === 'No Show' && !canMarkNoShow(appointment))) return

      const patch: Partial<Appointment> = { status }
      const nowISO = clock().toISOString()

      if (status === 'Waiting' && !appointment.queueToken) {
        const clinic = state.clinics.find((item) => item.id === appointment.clinicId)
        patch.queueToken = nextQueueToken(state.appointments, clinic, appointment.date)
        patch.checkedInAt = nowISO
      }
      if (status === 'In Consultation') patch.consultStartedAt = nowISO
      if (status === 'Completed') patch.completedAt = nowISO
      if (status === 'Cancelled') patch.cancelledReason = reason ?? 'Cancelled by the clinic'

      dispatch({ type: 'appointment/patch', id, patch })

      const patient = state.patients.find((item) => item.id === appointment.patientId)
      if (!patient) return
      const ctx = {
        appointment: { ...appointment, ...patch },
        patient,
        doctor: state.doctors.find((item) => item.id === appointment.doctorId),
        clinic: state.clinics.find((item) => item.id === appointment.clinicId),
        settings: state.reminderSettings,
        extra: reason ? { reason } : undefined,
      }

      const messages =
        status === 'Cancelled'
          ? buildCancellationMessages(ctx)
          : status === 'In Consultation'
            ? buildQueueCalledMessage(ctx)
            : []
      if (messages.length) dispatch({ type: 'notifications/add', messages })
    },
    [state.appointments, state.clinics, state.doctors, state.patients, state.reminderSettings],
  )

  /* ------------------------------------------------------------------ */
  /* Patients, doctors, clinical records                                 */
  /* ------------------------------------------------------------------ */

  const addPatient = useCallback(
    (input: Omit<Patient, 'id' | 'mrn' | 'registeredAt'>) => {
      const highest = state.patients
        .map((patient) => Number(patient.mrn.replace('P-', '')))
        .filter((value) => Number.isFinite(value))
      const nextNumber = (highest.length ? Math.max(...highest) : 20000) + 1
      const patient: Patient = {
        ...input,
        id: uid('pat'),
        mrn: `P-${nextNumber}`,
        registeredAt: clock().toISOString(),
      }
      dispatch({ type: 'patient/add', patient })
      return patient
    },
    [state.patients],
  )

  const updatePatient = useCallback((id: string, patch: Partial<Patient>) => {
    dispatch({ type: 'patient/patch', id, patch })
  }, [])

  const addDoctor = useCallback((input: Omit<Doctor, 'id'>) => {
    const doctor: Doctor = { ...input, id: uid('doc') }
    dispatch({ type: 'doctor/add', doctor })
    return doctor
  }, [])

  const updateDoctor = useCallback((id: string, patch: Partial<Doctor>) => {
    dispatch({ type: 'doctor/patch', id, patch })
  }, [])

  const toggleTimeOff = useCallback(
    (doctorId: string, dateISO: string) => {
      const doctor = state.doctors.find((item) => item.id === doctorId)
      if (!doctor) return
      const timeOff = doctor.timeOff.includes(dateISO)
        ? doctor.timeOff.filter((value) => value !== dateISO)
        : [...doctor.timeOff, dateISO].sort()
      dispatch({ type: 'doctor/patch', id: doctorId, patch: { timeOff } })
    },
    [state.doctors],
  )

  const saveNote = useCallback((note: SoapNote) => {
    dispatch({ type: 'note/save', note })
  }, [])

  const savePrescription = useCallback((prescription: Prescription) => {
    dispatch({ type: 'prescription/save', prescription })
  }, [])

  const addMedicine = useCallback((input: Omit<Medicine, 'id'>) => {
    const medicine: Medicine = { ...input, id: uid('med') }
    dispatch({ type: 'medicine/add', medicine })
    return medicine
  }, [])

  const updateSettings = useCallback((patch: Partial<ReminderSettings>) => {
    dispatch({ type: 'settings/patch', patch })
  }, [])

  /* ------------------------------------------------------------------ */
  /* Reminder engine                                                     */
  /* ------------------------------------------------------------------ */

  // The scan reads a lot of state; keep a ref so the interval closure never
  // goes stale without re-registering the timer on every keystroke elsewhere.
  const stateRef = useRef(state)
  stateRef.current = state

  const runReminderScan = useCallback(
    (options: { silent?: boolean } = {}) => {
      const current = stateRef.current
      const now = clock()

      const queued = scanForDueReminders({
        appointments: current.appointments,
        patients: current.patients,
        doctors: current.doctors,
        clinics: current.clinics,
        soapNotes: current.soapNotes,
        prescriptions: current.prescriptions,
        existing: current.notifications,
        settings: current.reminderSettings,
        now,
      })

      const pool = queued.length ? [...current.notifications, ...queued] : current.notifications
      const { messages, sentCount, failedCount } = dispatchDueMessages(pool, now)

      const changed =
        queued.length > 0 ||
        messages.some((message, index) => message !== current.notifications[index]) ||
        messages.length !== current.notifications.length

      if (changed) dispatch({ type: 'notifications/replace', messages })

      if (!options.silent && sentCount > 0) {
        toast.push({
          title: `${sentCount} message${sentCount === 1 ? '' : 's'} sent`,
          variant: 'success',
        })
      }

      return { queued: queued.length, sent: sentCount, failed: failedCount }
    },
    [toast],
  )

  const retryNotification = useCallback((id: string) => {
    dispatch({
      type: 'notifications/patch',
      id,
      patch: { status: 'Queued', failureReason: undefined, scheduledFor: clock().toISOString() },
    })
  }, [])

  /* Background dispatcher. */
  const tickSeconds = state.reminderSettings.tickSeconds
  const remindersEnabled = state.reminderSettings.enabled
  useEffect(() => {
    if (!remindersEnabled) return
    // Run once on mount so a freshly opened tab catches up immediately.
    runReminderScan({ silent: true })
    const interval = window.setInterval(
      () => runReminderScan({ silent: true }),
      Math.max(5, tickSeconds) * 1000,
    )
    return () => window.clearInterval(interval)
  }, [remindersEnabled, tickSeconds, runReminderScan])

  const resetDemoData = useCallback(() => {
    const fresh = buildSeedState()
    window.localStorage.removeItem(STORAGE_KEY)
    dispatch({ type: 'reset', state: fresh })
    toast.push({
      title: 'Demo reset',
      description: 'It is 10:40 again and everything is back where it started.',
      variant: 'success',
    })
  }, [toast])

  const value = useMemo<ClinicContextValue>(
    () => ({
      state,
      dispatch,
      bookAppointment,
      rescheduleAppointment,
      setAppointmentStatus,
      checkIn,
      addPatient,
      updatePatient,
      addDoctor,
      updateDoctor,
      toggleTimeOff,
      saveNote,
      savePrescription,
      addMedicine,
      updateSettings,
      patchAppointment,
      saveInvoice,
      updateVisitType,
      sendReminder,
      runReminderScan,
      retryNotification,
      resetDemoData,
    }),
    [
      state,
      bookAppointment,
      rescheduleAppointment,
      setAppointmentStatus,
      checkIn,
      addPatient,
      updatePatient,
      addDoctor,
      updateDoctor,
      toggleTimeOff,
      saveNote,
      savePrescription,
      addMedicine,
      updateSettings,
      patchAppointment,
      saveInvoice,
      updateVisitType,
      sendReminder,
      runReminderScan,
      retryNotification,
      resetDemoData,
    ],
  )

  return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>
}

export function useClinic() {
  const context = useContext(ClinicContext)
  if (!context) throw new Error('useClinic must be used inside <ClinicProvider>')
  return context
}
