import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, TriangleAlert } from 'lucide-react'
import type { Prescription, PrescriptionItem, SoapNote } from '@/types'
import { ageFromDob, formatDateLong, formatDateShort, formatTime, now, todayISO } from '@/lib/dates'
import { totalDue } from '@/lib/billing'
import { formatCurrency, uid } from '@/lib/utils'
import { appointmentsForPatient, findDoctor, findPatient, notesForPatient, patientName, prescriptionsForPatient, upcomingFor } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, buttonClass, DoctorPhoto, Empty, Modal, PatientBadge, Segmented, StatusTag } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'
import { PatientDialog } from '@/components/chart/PatientDialog'
import { VitalsChart } from '@/components/chart/VitalsChart'
import { openConflicts, RxEditor } from '@/components/visit/RxEditor'
import { RxDialog } from '@/components/visit/RxPaper'

type Tab = 'summary' | 'visits' | 'prescriptions' | 'appointments' | 'bills'

export default function Chart() {
  const { id = '' } = useParams()
  const { state } = useClinic()
  const { role, openBooking, openBill, select, setDate } = useSession()
  const [tab, setTab] = useState<Tab>('summary')
  const [editing, setEditing] = useState(false)
  const [rx, setRx] = useState<Prescription | null>(null)
  const [renew, setRenew] = useState<Prescription | null>(null)
  const patient = findPatient(state, id)
  if (!patient)
    return <Empty title="That patient was not found" action={<Link to="/patients" className={buttonClass('primary')}>See all patients</Link>}>They may have been cleared when the demo was reset.</Empty>

  const notes = notesForPatient(state, id)
  const scripts = prescriptionsForPatient(state, id)
  const visits = appointmentsForPatient(state, id)
  const bills = state.invoices.filter((i) => i.patientId === id).sort((a, b) => b.date.localeCompare(a.date))
  const next = upcomingFor(state, id)[0]
  const years = ageFromDob(patient.dob)
  const active = scripts.flatMap((s) =>
    s.items
      .filter((i) => new Date(s.date).getTime() + i.durationDays * 86400000 > now().getTime())
      .map((item) => ({ item, script: s })),
  ).filter((entry, i, all) => all.findIndex((e) => e.item.genericName === entry.item.genericName) === i)

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-5 lg:px-6">
      <div className="flex flex-wrap items-center gap-4">
        <Link to="/patients" aria-label="All patients" className="grid h-11 w-11 place-items-center rounded-full hover:bg-white"><ArrowLeft className="h-5 w-5" aria-hidden /></Link>
        <PatientBadge patient={patient} size={60} />
        <div className="min-w-[200px] flex-1">
          <h1 className="text-[28px] font-extrabold leading-tight">{patientName(patient)}</h1>
          <p className="text-muted">{years} years old, {patient.gender.toLowerCase()}, {patient.mrn}</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setEditing(true)}>Edit details</Button>
          <Button kind="primary" onClick={() => openBooking({ patientId: id })}>Book a visit</Button>
        </div>
      </div>
      {patient.allergies.length > 0 && (
        <p className="mt-4 flex items-center gap-2.5 rounded-2xl bg-alert-soft px-4 py-3 text-[17px] font-bold text-alert">
          <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden /> Allergic to {patient.allergies.join(', ').toLowerCase()}
        </p>
      )}

      <Segmented label="Chart section" className="my-5" value={tab} onChange={setTab}
        options={[{ value: 'summary', label: 'Summary' }, { value: 'visits', label: 'Visit notes' }, { value: 'prescriptions', label: 'Prescriptions' }, { value: 'appointments', label: 'Appointments' }, { value: 'bills', label: 'Bills' }]} />

      {tab === 'summary' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-5">
            <section className="card p-5"><h2 className="mb-3 text-lg font-bold">Vitals over time</h2><VitalsChart notes={notes} child={years < 13} /></section>
            <section className="card p-5">
              <h2 className="mb-1 text-lg font-bold">Latest visit</h2>
              {notes[0] ? <NoteView note={notes[0]} /> : <p className="text-muted">No visits yet.</p>}
            </section>
          </div>
          <aside className="space-y-5 self-start">
            {next && (
              <section className="rounded-2xl bg-brand-soft p-5">
                <h2 className="font-bold">Next appointment</h2>
                <p className="mt-1 text-lg font-bold leading-snug">{formatDateLong(next.date)}, {formatTime(next.start)}</p>
                <p>{findDoctor(state, next.doctorId)?.name}</p>
                <Link to="/" onClick={() => { setDate(next.date); select(next.id) }} className={buttonClass('plain', 'mt-3')}>See it on the calendar</Link>
              </section>
            )}
            <section className="card p-5">
              <h2 className="font-bold">Taking now</h2>
              {active.length === 0 && <p className="text-muted">No current medicines.</p>}
              <ul className="mt-2 space-y-3">
                {active.map(({ item }) => (
                  <li key={item.id}><p className="font-semibold leading-tight">{item.genericName} {item.strength}</p><p className="text-sm text-muted">{item.dosage}, {item.frequency.toLowerCase()}</p></li>
                ))}
              </ul>
              <h2 className="mt-5 font-bold">Conditions</h2>
              <p className="text-muted">{patient.chronicConditions.join(', ') || 'None recorded'}</p>
            </section>
            <section className="card p-5">
              <h2 className="mb-2 font-bold">Contact</h2>
              <dl className="space-y-2">
                {[['Phone', patient.phone], ['Email', patient.email || 'Not given'], ['Address', patient.address || 'Not given'], ['Born', formatDateShort(patient.dob)], ['Blood type', patient.bloodGroup || 'Not known'], ['Emergency', patient.emergencyContact || 'Not given']].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[92px_1fr] gap-2"><dt className="text-muted">{k}</dt><dd className="min-w-0 font-semibold [overflow-wrap:anywhere]">{k === 'Email' && v.includes('@') ? <>{v.split('@')[0]}<wbr />@{v.split('@')[1]}</> : v}</dd></div>
                ))}
              </dl>
            </section>
          </aside>
        </div>
      )}

      {tab === 'visits' && (notes.length ? <div className="space-y-4">{notes.map((n) => <section key={n.id} className="card p-5"><NoteView note={n} /></section>)}</div>
        : <div className="card"><Empty title="No visit notes yet">Notes appear here when a doctor finishes a visit.</Empty></div>)}

      {tab === 'prescriptions' && (scripts.length ? (
        <ul className="card divide-y divide-line">
          {scripts.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
              <div className="min-w-[220px] flex-1"><p className="font-bold">{s.items.map((i) => `${i.genericName} ${i.strength}`).join(', ')}</p><p className="text-sm text-muted">{formatDateShort(s.date)}, {findDoctor(state, s.doctorId)?.name}, {s.rxNumber}</p></div>
              <Button onClick={() => setRx(s)}>Open</Button>
            </li>
          ))}
        </ul>
      ) : <div className="card"><Empty title="No prescriptions yet">Doctors add them while writing a visit note.</Empty></div>)}

      {tab === 'appointments' && (visits.length ? (
        <ul className="card divide-y divide-line">
          {visits.map((a) => (
            <li key={a.id}>
              <Link to="/" onClick={() => { setDate(a.date); select(a.id) }} className="flex min-h-[64px] flex-wrap items-center gap-x-5 gap-y-1 p-4 hover:bg-paper">
                <span className="w-[190px] font-bold">{formatDateShort(a.date)}, {formatTime(a.start)}</span>
                <span className="min-w-[180px] flex-1">{a.reason}<span className="block text-sm text-muted">{findDoctor(state, a.doctorId)?.name}</span></span>
                <StatusTag status={a.status} />
              </Link>
            </li>
          ))}
        </ul>
      ) : <div className="card"><Empty title="No appointments yet" action={<Button kind="primary" onClick={() => openBooking({ patientId: id })}>Book a visit</Button>} /></div>)}

      {tab === 'bills' && (bills.length ? (
        <ul className="card divide-y divide-line">
          {bills.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
              <div className="min-w-[200px] flex-1"><p className="font-bold">{b.items.map((i) => i.label).join(', ')}</p><p className="text-sm text-muted">{formatDateShort(b.date)}, {b.number}</p></div>
              <span className="text-lg font-bold">{formatCurrency(totalDue(b))}</span>
              {b.appointmentId && <Button kind={b.status === 'Unpaid' && role === 'desk' ? 'primary' : 'plain'} onClick={() => openBill(b.appointmentId!)}>{b.status === 'Paid' ? 'Receipt' : role === 'desk' ? 'Take payment' : 'View bill'}</Button>}
            </li>
          ))}
        </ul>
      ) : <div className="card"><Empty title="No bills yet">A bill is made when a visit finishes.</Empty></div>)}

      {editing && <PatientDialog patient={patient} onClose={() => setEditing(false)} />}
      {rx && <RxDialog prescription={rx} onClose={() => setRx(null)} onRenew={role !== 'desk' ? () => { setRenew(rx); setRx(null) } : undefined} />}
      {renew && <RenewDialog source={renew} onClose={() => setRenew(null)} onSaved={(p) => { setRenew(null); setRx(p) }} />}
    </div>
  )
}

function NoteView({ note }: { note: SoapNote }) {
  const { state } = useClinic()
  const doctor = findDoctor(state, note.doctorId)
  const v = note.vitals
  const prescribed = state.prescriptions.find((p) => p.soapNoteId === note.id)?.items.map((i) => `${i.genericName} ${i.strength}, ${i.frequency.toLowerCase()} for ${i.durationDays} ${i.durationDays === 1 ? 'day' : 'days'}`).join('\n')
  const readings = [
    v.bpSystolic && `Blood pressure ${v.bpSystolic}/${v.bpDiastolic}`, v.pulse && `Pulse ${v.pulse}`, v.temperature && `${v.temperature} °C`, v.spo2 && `Oxygen ${v.spo2}%`, v.weightKg && `${v.weightKg} kg`,
  ].filter(Boolean) as string[]
  const rows = [['Came in for', note.subjective.chiefComplaint], ['Patient says', note.subjective.historyOfPresentIllness], ['Found', note.objective.systemicExam], ['Plan', note.plan.treatment], ['Prescribed', prescribed ?? ''], ['Advice', note.plan.advice]].filter(([, t]) => t)
  return (
    <article>
      <header className="flex items-center gap-3">
        <DoctorPhoto doctor={doctor} size={38} />
        <div><h3 className="text-[17px] font-bold leading-tight">{note.assessment.diagnoses[0]}</h3><p className="text-sm text-muted">{formatDateLong(note.date)}, signed by {note.signedBy}</p></div>
      </header>
      {readings.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{readings.map((r) => <li key={r} className="rounded-full bg-paper px-3 py-1 text-sm font-semibold">{r}</li>)}</ul>}
      <dl className="mt-3 space-y-2">
        {rows.map(([k, t]) => <div key={k} className="grid gap-x-4 sm:grid-cols-[120px_1fr]"><dt className="text-muted">{k}</dt><dd className="max-w-[68ch] whitespace-pre-line">{t}</dd></div>)}
        {note.plan.followUpDate && <div className="grid gap-x-4 sm:grid-cols-[120px_1fr]"><dt className="text-muted">Come back</dt><dd>{formatDateLong(note.plan.followUpDate)}</dd></div>}
      </dl>
    </article>
  )
}

/** Doctors can repeat an earlier prescription without a full visit. */
function RenewDialog({ source, onClose, onSaved }: { source: Prescription; onClose: () => void; onSaved: (p: Prescription) => void }) {
  const { state, savePrescription } = useClinic()
  const { role } = useSession()
  const toast = useToast()
  const patient = findPatient(state, source.patientId)!
  const [items, setItems] = useState<PrescriptionItem[]>(() => source.items.map((i) => ({ ...i, id: uid('rxi') })))
  const [accepted, setAccepted] = useState<Record<string, string>>({})
  const blocked = openConflicts(patient, items, accepted).length > 0 || !items.length || items.some((i) => !i.durationDays)
  return (
    <Modal wide title="Renew prescription" onClose={onClose}
      footer={<><Button onClick={onClose}>Close</Button><Button kind="primary" disabled={blocked} onClick={() => {
        const highest = Math.max(...state.prescriptions.map((p) => Number(p.rxNumber.slice(3)) || 0))
        const fresh: Prescription = { ...source, id: uid('rx'), rxNumber: `RX-${highest + 1}`, doctorId: role, date: todayISO(), items, appointmentId: undefined, soapNoteId: undefined, followUpDate: undefined, createdAt: now().toISOString() }
        savePrescription(fresh)
        toast.push({ title: `${fresh.rxNumber} is ready` })
        onSaved(fresh)
      }}>Sign and save</Button></>}>
      <RxEditor patient={patient} items={items} accepted={accepted} onItems={setItems} onAccept={setAccepted} />
    </Modal>
  )
}
