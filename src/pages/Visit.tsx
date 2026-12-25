import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Activity, ArrowLeft, TriangleAlert } from 'lucide-react'
import type { Prescription, PrescriptionItem, SoapNote, Vitals } from '@/types'
import { itemsFromTemplate } from '@/data/seed'
import { TEMPLATES, type VisitTemplate } from '@/data/templates'
import { addDays, ageFromDob, formatDateLong, formatDateShort, formatTime, now, toISODate, todayISO } from '@/lib/dates'
import { draftInvoice, invoiceFor } from '@/lib/billing'
import { VISIT_TYPE_LABEL } from '@/lib/labels'
import { clean, comingDateProblem, MAX } from '@/lib/fields'
import { linesFor, planProblem } from '@/lib/plan'
import { cn, focusSoon, uid } from '@/lib/utils'
import { tidyVitals, vitalProblem, vitalStamp, type VitalGroup } from '@/lib/vitals'
import { findAppointment, findDoctor, findPatient, notesForPatient, patientName, prescriptionsForPatient } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { DRAFT_PREFIX, useSession } from '@/store/SessionProvider'
import { Button, buttonClass, DoctorPhoto, Empty, Field } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'
import { allergyFor } from '@/lib/allergies'
import { openConflicts, RxEditor } from '@/components/visit/RxEditor'

interface Draft {
  vitals: Vitals
  complaint: string
  history: string
  exam: string
  diagnosis: string
  plan: string
  advice: string
  followUpDate: string
  items: PrescriptionItem[]
  accepted: Record<string, string>
  /** Readings and wording the doctor was asked about and said are right. */
  confirmed: Partial<Record<VitalGroup | 'plan' | 'advice', string>>
  /** The template in use, with the text it last filled in. Edited text is left alone. */
  template?: { id: string; plan: string; advice: string }
}

const NO_VITALS: Vitals = { bpSystolic: '', bpDiastolic: '', pulse: '', temperature: '', spo2: '', respiratoryRate: '', weightKg: '', heightCm: '' }

const VITAL_FIELDS: { key: Exclude<VitalGroup, 'bp'>; label: string; unit: string }[] = [
  { key: 'temperature', label: 'Temperature', unit: '°C' },
  { key: 'pulse', label: 'Pulse', unit: 'per min' },
  { key: 'spo2', label: 'Oxygen', unit: '%' },
  { key: 'weightKg', label: 'Weight', unit: 'kg' },
]

function loadDraft(id: string): Draft | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(DRAFT_PREFIX + id) ?? 'null') as Draft | null
    return saved && { ...saved, confirmed: saved.confirmed ?? {} }
  } catch {
    return null
  }
}

export default function VisitPage() {
  const { id = '' } = useParams()
  const { state } = useClinic()
  const appointment = findAppointment(state, id)
  if (!appointment || appointment.status !== 'In Consultation')
    return (
      <Empty
        title={appointment ? 'This visit is not open' : 'That visit was not found'}
        action={<Link to={appointment ? `/patients/${appointment.patientId}` : '/'} className={buttonClass('primary')}>{appointment ? 'Open the chart' : 'Go to the calendar'}</Link>}
      >
        {appointment ? 'It has either finished or has not started yet.' : 'It may have been cleared when the demo was reset.'}
      </Empty>
    )
  return <VisitForm key={id} id={id} />
}

function VisitForm({ id }: { id: string }) {
  const { state, saveNote, savePrescription, saveInvoice, setAppointmentStatus, patchAppointment } = useClinic()
  const { setRole, select, setDate } = useSession()
  const toast = useToast()
  const navigate = useNavigate()
  const fromDesk = Boolean((useLocation().state as { fromDesk?: boolean } | null)?.fromDesk)
  const appointment = findAppointment(state, id)!
  const patient = findPatient(state, appointment.patientId)!
  const doctor = findDoctor(state, appointment.doctorId)!
  const history = notesForPatient(state, patient.id)
  const child = ageFromDob(patient.dob) < 13
  const [draft, setDraft] = useState<Draft>(
    () =>
      loadDraft(id) ?? {
        vitals: { ...NO_VITALS, heightCm: history[0]?.vitals.heightCm ?? '' },
        complaint: appointment.reason,
        history: '', exam: '', diagnosis: '', plan: '', advice: '', followUpDate: '', items: [], accepted: {}, confirmed: {},
      },
  )
  const [tried, setTried] = useState(false)
  const [reading, setReading] = useState(false)
  const form = useRef<HTMLDivElement>(null)
  const finished = useRef(false)
  useEffect(() => focusSoon('#visit-patient'), [])
  const [typing, setTyping] = useState<VitalGroup | null>(null)
  const patch = (next: Partial<Draft>) => setDraft((d) => ({ ...d, ...next }))
  const confirm = (key: keyof Draft['confirmed'], value: string) => setDraft((d) => ({ ...d, confirmed: { ...d.confirmed, [key]: value } }))

  /** The plan and advice follow the prescription until the doctor edits them. */
  const changeItems = (items: PrescriptionItem[]) =>
    setDraft((d) => {
      const source = d.template && TEMPLATES.find((t) => t.id === d.template!.id)
      if (!source || !d.template) return { ...d, items }
      const plan = linesFor(source.plan, items, state.medicines)
      const advice = linesFor(source.advice, items, state.medicines)
      return {
        ...d,
        items,
        plan: d.plan === d.template.plan ? plan : d.plan,
        advice: d.advice === d.template.advice ? advice : d.advice,
        template: { id: source.id, plan, advice },
      }
    })

  // Unfinished notes survive a reload or a look at another screen.
  useEffect(() => {
    if (finished.current) return
    try {
      window.localStorage.setItem(DRAFT_PREFIX + id, JSON.stringify(draft))
    } catch {
      // Private mode: the draft lasts until the page closes.
    }
  }, [draft, id])

  const templates = useMemo(() => {
    const own = TEMPLATES.filter((t) => t.specialty === doctor.specialty)
    return [...own].sort((a, b) => Number(b.complaint === appointment.reason) - Number(a.complaint === appointment.reason))
  }, [doctor.specialty, appointment.reason])
  const suggested = templates.find((t) => t.complaint === appointment.reason)

  const applyTemplate = (t: VisitTemplate) => {
    const before = draft
    const items = itemsFromTemplate(t, uid('rxi'))
    const plan = linesFor(t.plan, items, state.medicines)
    const advice = linesFor(t.advice, items, state.medicines)
    patch({
      complaint: t.complaint, history: t.history, exam: t.exam, diagnosis: t.diagnosis, plan, advice,
      followUpDate: t.followUpDays ? toISODate(addDays(now(), t.followUpDays)) : '',
      items, accepted: {}, template: { id: t.id, plan, advice },
    })
    toast.push({ title: `${t.label} template added`, description: 'Check every line before you finish.', action: { label: 'Undo', run: () => setDraft(before) } })
  }

  const takeReadings = () => {
    setReading(true)
    window.setTimeout(() => {
      const last = history.find((n) => n.vitals.weightKg)?.vitals
      patch({
        vitals: {
          bpSystolic: child ? '98' : last?.bpSystolic ? String(Math.max(108, Number(last.bpSystolic) - 4)) : '118',
          bpDiastolic: child ? '62' : last?.bpDiastolic ? String(Math.max(68, Number(last.bpDiastolic) - 2)) : '76',
          pulse: suggested?.vitals?.pulse ?? (child ? '92' : '74'),
          temperature: suggested?.vitals?.temperature ?? '36.6',
          spo2: '98',
          respiratoryRate: child ? '22' : '16',
          weightKg: last?.weightKg || (child ? String(Math.round(9 + years * 2.6)) : '64'),
          heightCm: last?.heightCm || (child ? String(Math.round(78 + years * 6.2)) : '162'),
        },
      })
      setReading(false)
      focusSoon('#read-monitor', true)
    }, 900)
  }

  const conflicts = openConflicts(patient, draft.items, draft.accepted)
  const badLine = draft.items.find((i) => !i.durationDays)
  const years = ageFromDob(patient.dob)
  const vitalIssue = (group: VitalGroup) => {
    const problem = vitalProblem(group, draft.vitals, years)
    return problem?.canConfirm && draft.confirmed[group] === vitalStamp(group, draft.vitals) ? undefined : problem
  }
  const vitalsOpen = (['bp', 'temperature', 'pulse', 'spo2', 'weightKg'] as const).some(vitalIssue)
  /** Shown once the doctor leaves the field, so a half-typed number is not called wrong. */
  const vitalNote = (group: VitalGroup) => {
    const problem = vitalIssue(group)
    if (!problem) return draft.confirmed[group] && vitalProblem(group, draft.vitals, years) ? <span className="font-normal text-muted">Unusual, confirmed.</span> : undefined
    if (typing === group) return undefined
    return (
      <>
        {problem.message}
        {problem.canConfirm && (
          <button type="button" onClick={() => { confirm(group, vitalStamp(group, draft.vitals)); focusSoon('#read-monitor', true) }} className="mt-1 block min-h-[40px] rounded-full border border-[#dfaaa5] px-3 hover:bg-alert-soft">
            It is correct
          </button>
        )}
      </>
    )
  }
  const watch = (group: VitalGroup) => ({ onFocus: () => setTyping(group), onBlur: () => setTyping(null) })
  const wording = (key: 'plan' | 'advice') => {
    const problem = planProblem(draft[key], draft.items, state.medicines, {
      before: prescriptionsForPatient(state, patient.id).flatMap((p) => p.items.map((i) => i.genericName)),
      allergyTo: (medicine) => allergyFor(patient, medicine),
    })
    return problem && draft.confirmed[key] !== problem + draft[key] ? problem : undefined
  }
  const mismatch = wording('plan') ?? wording('advice')
  const lateDate = comingDateProblem(draft.followUpDate)
  const missing = {
    complaint: !draft.complaint.trim(),
    diagnosis: !draft.diagnosis.trim(),
  }

  const finish = () => {
    setTried(true)
    if (missing.complaint || missing.diagnosis || conflicts.length || badLine || vitalsOpen || mismatch || lateDate) {
      window.setTimeout(() => form.current?.querySelector('[data-problem="yes"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 0)
      return
    }
    const stamp = now().toISOString()
    const noteId = uid('note')
    const reasons = Object.entries(draft.accepted).filter(([itemId]) => draft.items.some((i) => i.id === itemId)).map(([, why]) => `Allergy override: ${why}`)
    const note: SoapNote = {
      id: noteId, patientId: patient.id, doctorId: doctor.id, appointmentId: id, date: todayISO(), vitals: tidyVitals(draft.vitals),
      subjective: { chiefComplaint: clean(draft.complaint), historyOfPresentIllness: draft.history.trim(), reviewOfSystems: '' },
      objective: { generalExam: '', systemicExam: draft.exam.trim(), investigations: '' },
      assessment: { diagnoses: [clean(draft.diagnosis)], differentials: '', clinicalImpression: '' },
      plan: { treatment: [draft.plan.trim(), ...reasons].filter(Boolean).join('\n'), investigationsOrdered: '', advice: draft.advice.trim(), referral: '', followUpDate: draft.followUpDate || undefined },
      signedBy: doctor.name, createdAt: stamp, updatedAt: stamp,
    }
    saveNote(note)
    if (draft.items.length) {
      const highest = Math.max(3100, ...state.prescriptions.map((p) => Number(p.rxNumber.slice(3)) || 0))
      const rx: Prescription = {
        id: uid('rx'), rxNumber: `RX-${highest + 1}`, patientId: patient.id, doctorId: doctor.id, clinicId: appointment.clinicId,
        appointmentId: id, soapNoteId: noteId, date: todayISO(), diagnosis: clean(draft.diagnosis), items: draft.items,
        generalAdvice: draft.advice.trim(), followUpDate: draft.followUpDate || undefined, createdAt: stamp,
      }
      savePrescription(rx)
    }
    if (!invoiceFor(state, id)) saveInvoice(draftInvoice(state, appointment))
    setAppointmentStatus(id, 'Completed')
    finished.current = true
    try {
      window.localStorage.removeItem(DRAFT_PREFIX + id)
    } catch {
      // Nothing was stored.
    }
    if (fromDesk) setRole('desk')
    setDate(appointment.date)
    select(id)
    navigate('/')
    focusSoon('#appointment-name')
    toast.push({
      title: `${patient.firstName}'s visit is finished`,
      description: fromDesk ? 'You are back at the front desk. The bill is ready.' : 'The note is signed and the bill is with the front desk.',
    })
  }

  const area = (key: 'history' | 'exam' | 'plan' | 'advice', label: string, rows: number, placeholder: string) => (
    <Field
      label={label}
      error={(key === 'plan' || key === 'advice') && wording(key) ? (
        <>
          {wording(key)}{' '}
          <button type="button" onClick={() => { confirm(key, wording(key) + draft[key]); focusSoon('#finish-visit', true) }} className="mt-1 block min-h-[40px] rounded-full border border-[#dfaaa5] px-3 hover:bg-alert-soft">
            Keep it as written
          </button>
        </>
      ) : undefined}
    >
      {(fid, by) => <textarea id={fid} aria-describedby={by} maxLength={MAX.note} rows={rows} className="field" placeholder={placeholder} value={draft[key]} onChange={(e) => patch({ [key]: e.target.value })} />}
    </Field>
  )

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 pb-28 pt-4 lg:px-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to="/" aria-label="Back to the calendar" className="grid h-11 w-11 place-items-center rounded-full hover:bg-white">
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 id="visit-patient" tabIndex={-1} className="rounded-lg text-[26px] font-extrabold leading-tight">{patientName(patient)}</h1>
          <p className="text-muted">
            {ageFromDob(patient.dob)} years old, {patient.gender.toLowerCase()}. {formatTime(appointment.start)} {VISIT_TYPE_LABEL[appointment.visitType].toLowerCase()}
          </p>
        </div>
        <div className="hidden items-center gap-3 rounded-full bg-white py-1.5 sm:flex pl-2 pr-4">
          <DoctorPhoto doctor={doctor} size={34} />
          <span className="text-sm"><span className="text-muted">Writing as</span><br /><strong>{doctor.name}</strong></span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside aria-label="About the patient" className="space-y-4 self-start lg:sticky lg:top-4">
          <div className={cn('rounded-2xl p-4', patient.allergies.length ? 'bg-alert-soft text-alert' : 'bg-white')}>
            <h2 className="flex items-center gap-2 font-bold">{patient.allergies.length > 0 && <TriangleAlert className="h-5 w-5" aria-hidden />} Allergies</h2>
            <p className={patient.allergies.length ? 'text-lg font-extrabold' : 'text-muted'}>{patient.allergies.join(', ') || 'None recorded'}</p>
          </div>
          <Link to={`/patients/${patient.id}`} className={buttonClass('plain', 'w-full lg:hidden')}>Open full chart</Link>
          <div className="card hidden p-4 lg:block">
            <h2 className="font-bold">Conditions</h2>
            <p className="text-muted">{patient.chronicConditions.join(', ') || 'None recorded'}</p>
            <h2 className="mt-4 font-bold">Recent visits</h2>
            {history.length === 0 && <p className="text-muted">First visit here.</p>}
            <ul className="mt-1 space-y-2.5">
              {history.slice(0, 3).map((n) => (
                <li key={n.id}>
                  <p className="font-semibold leading-tight">{n.assessment.diagnoses[0]}</p>
                  <p className="text-sm text-muted">{formatDateShort(n.date)}, {findDoctor(state, n.doctorId)?.name}</p>
                </li>
              ))}
            </ul>
            <h2 className="mt-4 font-bold">Last prescribed</h2>
            <p className="text-muted">{prescriptionsForPatient(state, patient.id)[0]?.items.map((i) => `${i.genericName} ${i.strength}`).join(', ') || 'Nothing yet'}</p>
            <Link to={`/patients/${patient.id}`} className={buttonClass('plain', 'mt-4 w-full')}>Open full chart</Link>
          </div>
        </aside>

        <div ref={form} className="min-w-0 space-y-5">
          <section className="card p-5">
            <h2 className="font-bold">Start from a template</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {templates.map((t) => (
                <Button key={t.id} kind={t === suggested && !draft.diagnosis ? 'primary' : 'plain'} onClick={() => applyTemplate(t)}>{t.label}</Button>
              ))}
            </div>
          </section>

          <section className="card p-5" data-problem={tried && vitalsOpen ? 'yes' : undefined}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Vitals</h2>
              <Button id="read-monitor" onClick={takeReadings} disabled={reading}>
                <Activity className="h-4 w-4" aria-hidden /> {reading ? 'Reading…' : 'Read from the monitor'}
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              <fieldset className="col-span-2 sm:col-span-1">
                <legend className="mb-1 text-sm font-semibold">Blood pressure</legend>
                <div className="flex items-center gap-1.5">
                  <input aria-label="Upper number" {...watch('bp')} aria-describedby="bp-note" maxLength={3} inputMode="numeric" className="field text-center" value={draft.vitals.bpSystolic} onChange={(e) => patch({ vitals: { ...draft.vitals, bpSystolic: e.target.value.replace(/[^\d]/g, '') } })} />
                  <span aria-hidden>/</span>
                  <input aria-label="Lower number" {...watch('bp')} aria-describedby="bp-note" maxLength={3} inputMode="numeric" className="field text-center" value={draft.vitals.bpDiastolic} onChange={(e) => patch({ vitals: { ...draft.vitals, bpDiastolic: e.target.value.replace(/[^\d]/g, '') } })} />
                </div>
                <div id="bp-note" className="mt-1 text-sm font-semibold text-alert">{vitalNote('bp')}</div>
              </fieldset>
              {VITAL_FIELDS.map((f) => (
                <Field key={f.key} label={`${f.label}, ${f.unit}`} error={vitalNote(f.key)}>
                  {(fid, by) => <input id={fid} aria-describedby={by} {...watch(f.key)} maxLength={5} inputMode="decimal" className="field" value={draft.vitals[f.key]} onChange={(e) => patch({ vitals: { ...draft.vitals, [f.key]: e.target.value.replace(/[^\d.]/g, '') } })} />}
                </Field>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">The monitor is simulated. You can also type the numbers in.</p>
          </section>

          <section className="card space-y-4 p-5">
            <h2 className="text-lg font-bold">Visit note</h2>
            <div data-problem={tried && missing.complaint ? 'yes' : undefined}>
              <Field label="Why they came in" error={tried && missing.complaint ? 'Add the reason for the visit.' : undefined}>
                {(fid, by) => <input id={fid} aria-describedby={by} maxLength={MAX.line} className="field" value={draft.complaint} onChange={(e) => patch({ complaint: e.target.value })} />}
              </Field>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              {area('history', 'What the patient says', 5, 'When it started, what makes it better or worse')}
              {area('exam', 'What you found', 5, 'Examination and test results')}
            </div>
            <div data-problem={tried && missing.diagnosis ? 'yes' : undefined}>
              <Field label="Diagnosis" error={tried && missing.diagnosis ? 'Add a diagnosis before finishing.' : undefined}>
                {(fid, by) => <input id={fid} aria-describedby={by} maxLength={MAX.line} className="field font-semibold" value={draft.diagnosis} onChange={(e) => patch({ diagnosis: e.target.value })} />}
              </Field>
            </div>
            <div className="grid gap-4 xl:grid-cols-2" data-problem={tried && mismatch ? 'yes' : undefined}>
              {area('plan', 'Plan', 3, 'Treatment, tests and referrals')}
              {area('advice', 'Advice for the patient', 3, 'Printed on the prescription')}
            </div>
            <div data-problem={tried && lateDate ? 'yes' : undefined}>
            <Field label="Come back on" className="max-w-[260px]" error={lateDate} hint={draft.followUpDate && !lateDate ? formatDateLong(draft.followUpDate) : 'Leave empty if not needed'}>
              {(fid, by) => <input id={fid} aria-describedby={by} type="date" min={todayISO()} className="field" value={draft.followUpDate} onChange={(e) => patch({ followUpDate: e.target.value })} />}
            </Field>
            </div>
          </section>

          <section className="card p-5" data-problem={tried && (conflicts.length || badLine) ? 'yes' : undefined}>
            <h2 className="mb-3 text-lg font-bold">Prescription</h2>
            <RxEditor patient={patient} items={draft.items} accepted={draft.accepted} onItems={changeItems} onAccept={(accepted) => patch({ accepted })} />
          </section>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-[65px] z-20 border-t border-line bg-white md:bottom-0">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-3 px-4 py-3 lg:px-6">
          <p role="status" className={cn('hidden min-w-0 flex-1 sm:block', tried && (conflicts.length || badLine || missing.complaint || missing.diagnosis || vitalsOpen || mismatch || lateDate) ? 'font-semibold text-alert' : 'text-muted')}>
            {conflicts.length ? 'Sort out the allergy warning before finishing.'
              : tried && badLine ? `Add how many days for ${badLine.genericName.toLowerCase()}.`
              : tried && vitalsOpen ? 'Check the marked vitals first.'
              : tried && mismatch ? 'The note and the prescription do not agree yet.'
              : tried && (missing.complaint || missing.diagnosis || lateDate) ? 'Fill in the marked fields first.'
              : 'Your note is saved as you type.'}
          </p>
          <Button
            onClick={() => {
              patchAppointment(id, { status: 'Waiting', consultStartedAt: undefined })
              if (fromDesk) setRole('desk')
              select(id)
              navigate('/')
              focusSoon('#appointment-name')
              toast.push({ title: 'Visit paused', description: `${patient.firstName} is back in the waiting room. Your draft is kept.` })
            }}
          >
            Pause visit
          </Button>
          <Button id="finish-visit" kind="primary" className="flex-1 sm:flex-none sm:px-7" onClick={finish}>Finish and sign</Button>
        </div>
      </div>
    </div>
  )
}
