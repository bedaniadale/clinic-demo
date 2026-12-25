import type {
  Appointment,
  Clinic,
  Doctor,
  NotificationChannel,
  NotificationKind,
  NotificationMessage,
  Patient,
  Prescription,
  ReminderSettings,
  SoapNote,
} from '@/types'
import { addDays, combine, formatDateLong, formatTime, now as clock, toISODate, todayISO } from './dates'
import { uid } from './utils'

export interface MessageContext {
  appointment?: Appointment
  patient: Patient
  doctor?: Doctor
  clinic?: Clinic
  settings: ReminderSettings
  extra?: Record<string, string>
}

/* ------------------------------------------------------------------ */
/* Templates                                                            */
/* ------------------------------------------------------------------ */

function shortClinic(clinic?: Clinic) {
  return clinic?.name ?? 'the clinic'
}

/**
 * The 24-hour rule fires as soon as an appointment enters the window, which
 * includes same-day bookings — so the wording has to follow the calendar
 * rather than assume "tomorrow".
 */
function dayLabel(appointment?: Appointment): string {
  if (!appointment) return ''
  if (appointment.date === todayISO()) return 'later today'
  if (appointment.date === toISODate(addDays(clock(), 1))) return 'tomorrow'
  return `on ${formatDateLong(appointment.date)}`
}

export function renderMessage(
  kind: NotificationKind,
  channel: NotificationChannel,
  ctx: MessageContext,
): { subject: string; body: string } {
  const { appointment, patient, doctor, clinic, settings } = ctx
  const when = appointment
    ? `${formatDateLong(appointment.date)} at ${formatTime(appointment.start)}`
    : ''
  const who = doctor?.name ?? 'your doctor'
  const where = shortClinic(clinic)
  const sender = settings.clinicSenderName

  switch (kind) {
    case 'Booking Confirmation':
      return {
        subject: `Appointment confirmed with ${who}`,
        body:
          channel === 'SMS'
            ? `${sender}: Hi ${patient.firstName}, your appointment with ${who} is confirmed for ${when} at ${where}. Reply CANCEL if you can't come.`
            : `Dear ${patient.firstName} ${patient.lastName},\n\nYour appointment has been confirmed.\n\nDoctor: ${who} (${doctor?.specialty ?? ''})\nDate & time: ${when}\nLocation: ${clinic?.name ?? ''}\n${clinic?.address ?? ''}\nReason: ${appointment?.reason ?? ''}\n\nPlease arrive 10 minutes early and bring any previous reports and your current medication list.\n\nWarm regards,\n${sender} Appointments Desk`,
      }

    case 'Reminder - 24h': {
      const day = dayLabel(appointment)
      return {
        subject: `Reminder: appointment ${day} with ${who}`,
        body:
          channel === 'SMS'
            ? `${sender}: Reminder: you have an appointment with ${who} ${day}, ${when}, at ${where}. Please arrive 10 min early.`
            : `Dear ${patient.firstName},\n\nThis is a reminder of your appointment ${day}.\n\nDoctor: ${who}\nDate & time: ${when}\nLocation: ${clinic?.name ?? ''}\n\nIf you can no longer attend, please let us know so another patient can take the time.\n\n${sender}`,
      }
    }

    case 'Reminder - 2h': {
      const at = appointment ? formatTime(appointment.start) : ''
      const day = dayLabel(appointment) === 'later today' ? 'today' : dayLabel(appointment)
      return {
        subject: 'Your appointment is in about 2 hours',
        body:
          channel === 'SMS'
            ? `${sender}: Your appointment with ${who} is at ${at} ${day} at ${where}. Please check in at reception on arrival.`
            : `Dear ${patient.firstName},\n\nYour appointment with ${who} is coming up at ${at} ${day} at ${where}.\n\nPlease check in at reception when you arrive.\n\n${sender}`,
      }
    }

    case 'Follow-up Due':
      return {
        subject: `Follow-up due with ${who}`,
        body:
          channel === 'SMS'
            ? `${sender}: Hi ${patient.firstName}, your follow-up with ${who} is due on ${ctx.extra?.followUpDate ?? ''}. Book at example.com/book.`
            : `Dear ${patient.firstName},\n\n${who} asked to see you again on ${ctx.extra?.followUpDate ?? ''}.\n\nPlease book a convenient slot on our booking page, or call ${clinic?.phone ?? 'the clinic'}.\n\n${sender}`,
      }

    case 'Cancellation':
      return {
        subject: `Appointment cancelled`,
        body:
          channel === 'SMS'
            ? `${sender}: Your appointment with ${who} on ${when} has been cancelled. Book again anytime at example.com/book.`
            : `Dear ${patient.firstName},\n\nYour appointment with ${who} scheduled for ${when} has been cancelled.\n${ctx.extra?.reason ? `Reason: ${ctx.extra.reason}\n` : ''}\nYou can rebook at any time on our booking page.\n\n${sender}`,
      }

    case 'Reschedule':
      return {
        subject: `Your appointment has moved`,
        body:
          channel === 'SMS'
            ? `${sender}: Hi ${patient.firstName}, your appointment with ${who} has moved to ${when} at ${where}.`
            : `Dear ${patient.firstName},\n\nYour appointment with ${who} has moved.\n\nNew time: ${when}\nLocation: ${clinic?.name ?? ''}\n\n${sender}`,
      }

    case 'Queue Called':
      return {
        subject: `You're being called in`,
        body:
          channel === 'SMS'
            ? `${sender}: Token ${appointment?.queueToken ?? ''}, please go to ${who}'s room at ${where}.`
            : `Token ${appointment?.queueToken ?? ''}, please go to ${who}'s room at ${where}.`,
      }

    default:
      return { subject: 'Notification', body: '' }
  }
}

/* ------------------------------------------------------------------ */
/* Queue construction                                                   */
/* ------------------------------------------------------------------ */

function buildMessage(
  kind: NotificationKind,
  channel: NotificationChannel,
  ctx: MessageContext,
  scheduledFor: Date,
  dedupeKey: string,
): NotificationMessage {
  const { subject, body } = renderMessage(kind, channel, ctx)
  return {
    id: uid('ntf'),
    kind,
    channel,
    patientId: ctx.patient.id,
    appointmentId: ctx.appointment?.id,
    to: channel === 'SMS' ? ctx.patient.phone : ctx.patient.email,
    subject,
    body,
    status: 'Queued',
    scheduledFor: scheduledFor.toISOString(),
    createdAt: clock().toISOString(),
    dedupeKey,
  }
}

function activeChannels(settings: ReminderSettings): NotificationChannel[] {
  const channels: NotificationChannel[] = []
  if (settings.smsEnabled) channels.push('SMS')
  if (settings.emailEnabled) channels.push('Email')
  return channels
}

/** Messages emitted the moment an appointment is created. */
export function buildBookingMessages(ctx: MessageContext): NotificationMessage[] {
  const { settings, appointment } = ctx
  if (!settings.enabled || !settings.confirmOnBooking || !appointment) return []
  return activeChannels(settings).map((channel) =>
    buildMessage(
      'Booking Confirmation',
      channel,
      ctx,
      clock(),
      `${appointment.id}:Booking Confirmation:${channel}`,
    ),
  )
}

export function buildCancellationMessages(ctx: MessageContext): NotificationMessage[] {
  const { settings, appointment } = ctx
  if (!settings.enabled || !appointment) return []
  return activeChannels(settings).map((channel) =>
    buildMessage('Cancellation', channel, ctx, clock(), `${appointment.id}:Cancellation:${channel}`),
  )
}

export function buildRescheduleMessages(ctx: MessageContext): NotificationMessage[] {
  const { settings, appointment } = ctx
  if (!settings.enabled || !appointment) return []
  return activeChannels(settings).map((channel) =>
    buildMessage(
      'Reschedule',
      channel,
      ctx,
      clock(),
      `${appointment.id}:Reschedule:${appointment.date}${appointment.start}:${channel}`,
    ),
  )
}

export function buildQueueCalledMessage(ctx: MessageContext): NotificationMessage[] {
  const { settings, appointment } = ctx
  if (!settings.enabled || !settings.smsEnabled || !appointment) return []
  return [
    buildMessage(
      'Queue Called',
      'SMS',
      ctx,
      clock(),
      `${appointment.id}:Queue Called:SMS`,
    ),
  ]
}

export interface ScanInput {
  appointments: Appointment[]
  patients: Patient[]
  doctors: Doctor[]
  clinics: Clinic[]
  soapNotes: SoapNote[]
  prescriptions: Prescription[]
  existing: NotificationMessage[]
  settings: ReminderSettings
  now?: Date
}

const HOUR = 60 * 60 * 1000

/**
 * The scheduler proper. Walks upcoming appointments and due follow-ups and
 * returns any reminder that is not already in the outbox. Pure and idempotent —
 * running it twice never produces duplicates, thanks to `dedupeKey`.
 */
export function scanForDueReminders(input: ScanInput): NotificationMessage[] {
  const { appointments, patients, doctors, clinics, soapNotes, existing, settings } = input
  if (!settings.enabled) return []

  const now = input.now ?? clock()
  const seen = new Set(existing.map((message) => message.dedupeKey))
  const patientById = new Map(patients.map((patient) => [patient.id, patient]))
  const doctorById = new Map(doctors.map((doctor) => [doctor.id, doctor]))
  const clinicById = new Map(clinics.map((clinic) => [clinic.id, clinic]))
  const channels = activeChannels(settings)
  const produced: NotificationMessage[] = []

  const push = (
    kind: NotificationKind,
    ctx: MessageContext,
    scheduledFor: Date,
    keyBase: string,
  ) => {
    for (const channel of channels) {
      const dedupeKey = `${keyBase}:${kind}:${channel}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      produced.push(buildMessage(kind, channel, ctx, scheduledFor, dedupeKey))
    }
  }

  /* --- appointment reminders --- */
  for (const appointment of appointments) {
    if (appointment.status === 'Cancelled' || appointment.status === 'Completed') continue
    if (appointment.status === 'No Show') continue

    const patient = patientById.get(appointment.patientId)
    if (!patient) continue

    const startsAt = combine(appointment.date, appointment.start)
    const msUntil = startsAt.getTime() - now.getTime()
    if (msUntil <= 0) continue

    const ctx: MessageContext = {
      appointment,
      patient,
      doctor: doctorById.get(appointment.doctorId),
      clinic: clinicById.get(appointment.clinicId),
      settings,
    }

    // Fire once the appointment enters the window, not at an exact instant —
    // a browser tab that was closed at T-24h must still catch up on reopen.
    if (settings.remind24h && msUntil <= 24 * HOUR) {
      push('Reminder - 24h', ctx, new Date(startsAt.getTime() - 24 * HOUR), appointment.id)
    }
    if (settings.remind2h && msUntil <= 2 * HOUR) {
      push('Reminder - 2h', ctx, new Date(startsAt.getTime() - 2 * HOUR), appointment.id)
    }
  }

  /* --- follow-up nudges from SOAP notes --- */
  if (settings.followUpReminders) {
    for (const note of soapNotes) {
      const followUp = note.plan.followUpDate
      if (!followUp) continue

      const dueAt = combine(followUp, '09:00')
      const msUntil = dueAt.getTime() - now.getTime()
      // Nudge from three days out until three days past the due date.
      if (msUntil > 72 * HOUR || msUntil < -72 * HOUR) continue

      const patient = patientById.get(note.patientId)
      if (!patient) continue

      // Skip if the patient already has a future appointment with that doctor.
      const alreadyBooked = appointments.some(
        (appointment) =>
          appointment.patientId === note.patientId &&
          appointment.doctorId === note.doctorId &&
          appointment.status !== 'Cancelled' &&
          combine(appointment.date, appointment.start).getTime() > now.getTime(),
      )
      if (alreadyBooked) continue

      push(
        'Follow-up Due',
        {
          patient,
          doctor: doctorById.get(note.doctorId),
          clinic: clinicById.get(clinics[0]?.id ?? ''),
          settings,
          extra: { followUpDate: formatDateLong(followUp) },
        },
        dueAt > now ? dueAt : now,
        `note:${note.id}`,
      )
    }
  }

  return produced
}

/**
 * "Sends" every queued message whose scheduled time has arrived. A real system
 * would hand these to Twilio / SES here; the simulated gateway fails any
 * message whose patient has no number or address on file.
 */
export function dispatchDueMessages(
  messages: NotificationMessage[],
  now = clock(),
): { messages: NotificationMessage[]; sentCount: number; failedCount: number } {
  let sentCount = 0
  let failedCount = 0

  const next = messages.map((message) => {
    if (message.status !== 'Queued') return message
    if (new Date(message.scheduledFor).getTime() > now.getTime()) return message

    // Deterministic pseudo-failure: no recipient address on file.
    if (!message.to || !message.to.trim()) {
      failedCount += 1
      return {
        ...message,
        status: 'Failed' as const,
        failureReason: `No ${message.channel === 'SMS' ? 'mobile number' : 'email address'} on file`,
      }
    }

    sentCount += 1
    return { ...message, status: 'Sent' as const, sentAt: now.toISOString() }
  })

  return { messages: next, sentCount, failedCount }
}
