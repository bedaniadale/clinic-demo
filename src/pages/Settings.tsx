import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { VisitType } from '@/types'
import { clean, MAX, phoneProblem } from '@/lib/fields'
import { formatCurrency } from '@/lib/utils'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { VISIT_TYPE_LABEL } from '@/lib/labels'
import { Button, Field, PageTitle } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'

export default function Settings() {
  const { state, dispatch, updateSettings, updateVisitType } = useClinic()
  const { resetAll, setGuideOpen } = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  const [clinics, setClinics] = useState(state.clinics)
  const [tried, setTried] = useState(false)
  const [sender, setSender] = useState(state.reminderSettings.clinicSenderName)
  return (
    <div className="mx-auto w-full max-w-[920px] space-y-5 px-4 py-6 lg:px-6">
      <PageTitle title="Settings" />
      <section className="card p-5">
        <h2 className="text-lg font-bold">Visit types</h2>
        <p className="mb-3 text-muted">Changes save right away and apply to new bookings.</p>
        <ul className="divide-y divide-line">
          {(Object.keys(VISIT_TYPE_LABEL) as VisitType[]).map((t) => (
            <li key={t} className="grid items-end gap-3 py-3 sm:grid-cols-[1fr_170px_230px]">
              <div className="self-center"><p className="font-bold">{VISIT_TYPE_LABEL[t]}</p><p className="text-sm text-muted">{formatCurrency(state.doctors[0].consultationFee + state.visitTypes[t].feeDelta)} with {state.doctors[0].name}</p></div>
              <Field label="Length">{(id) => <select id={id} aria-label={`${VISIT_TYPE_LABEL[t]} length`} className="field" value={state.visitTypes[t].minutes} onChange={(e) => updateVisitType(t, { minutes: Number(e.target.value) })}>{[15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select>}</Field>
              <Field label="Added to the doctor’s fee">{(id) => <input id={id} aria-label={`${VISIT_TYPE_LABEL[t]} extra fee`} type="number" step={50} min={-1000} max={20000} className="field" value={state.visitTypes[t].feeDelta} onChange={(e) => updateVisitType(t, { feeDelta: Math.min(20000, Math.max(-1000, Number(e.target.value) || 0)) })} />}</Field>
            </li>
          ))}
        </ul>
      </section>
      <form className="card p-5" onSubmit={(e) => { e.preventDefault(); setTried(true); if (clinics.some((c) => !clean(c.name) || !clean(c.address) || phoneProblem(c.phone))) return; const tidy = clinics.map((c) => ({ ...c, name: clean(c.name), phone: clean(c.phone), address: clean(c.address) })); setClinics(tidy); setSender(clean(sender) || 'ClinicCare'); tidy.forEach((clinic) => dispatch({ type: 'clinic/save', clinic })); updateSettings({ clinicSenderName: clean(sender) || 'ClinicCare' }); toast.push({ title: 'Clinic details saved' }) }}>
        <h2 className="mb-3 text-lg font-bold">Clinics</h2>
        <div className="space-y-5">
          {clinics.map((c, i) => {
            const patch = (next: Partial<typeof c>) => setClinics(clinics.map((x, n) => (n === i ? { ...x, ...next } : x)))
            return (
              <div key={c.id} className="grid gap-3 sm:grid-cols-[1fr_180px]">
                <Field label="Name" error={tried && !clean(c.name) ? 'Add a name.' : undefined}>{(id, by) => <input id={id} aria-describedby={by} maxLength={MAX.clinic} className="field" value={c.name} onChange={(e) => patch({ name: e.target.value })} />}</Field>
                <Field label="Phone" error={tried ? phoneProblem(c.phone)?.replace('mobile ', '') : undefined}>{(id, by) => <input id={id} aria-describedby={by} type="tel" maxLength={MAX.phone} className="field" value={c.phone} onChange={(e) => patch({ phone: e.target.value })} />}</Field>
                <Field label="Address, as printed on prescriptions" className="sm:col-span-2" error={tried && !clean(c.address) ? 'Add the address.' : undefined}>{(id, by) => <input id={id} aria-describedby={by} maxLength={MAX.line} className="field" value={c.address} onChange={(e) => patch({ address: e.target.value })} />}</Field>
              </div>
            )
          })}
          <Field label="Name patients see on texts" className="max-w-[320px]">{(id) => <input id={id} maxLength={20} className="field" value={sender} onChange={(e) => setSender(e.target.value)} />}</Field>
        </div>
        <Button type="submit" kind="primary" className="mt-5">Save clinic details</Button>
      </form>
      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div><h2 className="text-lg font-bold">This demo</h2><p className="text-muted">Everything stays in this browser. All people and records are made up.</p></div>
        <div className="flex gap-2"><Button onClick={() => { setGuideOpen(true); navigate('/') }}>Show the guide</Button><Button kind="danger" onClick={() => { resetAll(); navigate('/') }}>Reset demo</Button></div>
      </section>
    </div>
  )
}
