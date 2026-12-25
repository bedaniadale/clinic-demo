import { useNavigate } from 'react-router-dom'
import { Check, X } from 'lucide-react'
import { cn, focusSoon } from '@/lib/utils'
import { invoiceFor } from '@/lib/billing'
import { patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'

/** Three steps through the best part of the demo, ticked off as they happen. */
export function Guide() {
  const { state } = useClinic()
  const { guideOpen, setGuideOpen, select, setDate, setRole, role } = useSession()
  const navigate = useNavigate()
  const appointment = state.appointments.find((a) => a.id === state.guideAppointmentId)
  const patient = state.patients.find((p) => p.id === appointment?.patientId)
  if (!guideOpen || !appointment || !patient) return null

  const done = [
    ['Waiting', 'In Consultation', 'Completed'].includes(appointment.status),
    appointment.status === 'Completed',
    invoiceFor(state, appointment.id)?.status === 'Paid',
  ]
  const current = done.indexOf(false)
  const steps = [`Check in ${patientName(patient)}`, 'Start the visit, write the note and prescription', 'Take the payment']

  const go = (step: number) => {
    if (step === 1 && appointment.status === 'In Consultation') {
      setRole(appointment.doctorId)
      navigate(`/visit/${appointment.id}`)
      return
    }
    if (role !== 'desk') setRole('desk')
    setDate(appointment.date)
    select(appointment.id)
    navigate('/')
    focusSoon('#appointment-name')
  }

  return (
    <section aria-label="Try this first" className="border-b border-[#efdcae] bg-warm-soft px-4 lg:px-6">
      <div className="flex min-h-[48px] items-center gap-x-5">
        <p className="hidden shrink-0 font-bold text-warm sm:block">{current < 0 ? 'That is a whole visit' : 'Try this first'}</p>
        <ol className="flex min-w-0 flex-1 gap-x-2">
          {steps.map((step, i) => (
            <li key={step} className={cn('min-w-0', i !== (current < 0 ? 2 : current) && 'hidden lg:block')}>
              <button
                type="button"
                onClick={() => go(i)}
                className="flex min-h-[44px] items-center gap-2 rounded-full px-2 text-left font-semibold leading-tight text-warm hover:bg-white/70"
              >
                <span
                  className={cn(
                    'grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm font-bold',
                    done[i] ? 'bg-good text-white' : i === current ? 'bg-warm text-white' : 'border border-warm',
                  )}
                >
                  {done[i] ? <Check className="h-4 w-4" aria-label="Done" /> : i + 1}
                </span>
                <span className={cn(i === current && 'text-ink underline decoration-[#d8a63a] decoration-2 underline-offset-4')}>{step}</span>
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => setGuideOpen(false)}
          aria-label="Close the guide"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-warm hover:bg-white/70"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </section>
  )
}
