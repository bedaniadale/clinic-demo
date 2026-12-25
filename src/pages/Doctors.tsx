import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { Doctor, WeeklySchedule } from '@/types'
import { addDays, format, formatDateLong, formatTime, fromISODate, now, toISODate, todayISO, weekDates } from '@/lib/dates'
import { isBlocking } from '@/lib/scheduling'
import { comingDateProblem } from '@/lib/fields'
import { TINTS, tint } from '@/lib/palette'
import { cn, formatCurrency } from '@/lib/utils'
import { findClinic } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, DoctorPhoto, Field, Modal, PageTitle } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'

export default function Doctors() {
  const { state } = useClinic()
  const { role } = useSession()
  const [week, setWeek] = useState(0)
  const [editing, setEditing] = useState<string | null>(null)
  const days = weekDates(addDays(now(), week * 7))
  const doctor = state.doctors.find((d) => d.id === editing)
  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-6 lg:px-6">
      <PageTitle title="Doctors’ schedules" note="Hours here decide which times can be booked, on the calendar and online.">
        <Button disabled={week === 0} onClick={() => setWeek(0)}>This week</Button>
        <Button onClick={() => setWeek((w) => w + 1)}>Next week</Button>
      </PageTitle>
      <ul className="space-y-3">
        {state.doctors.map((d) => {
          const t = tint(d.color)
          return (
            <li key={d.id} className="card grid items-center gap-4 p-4 xl:grid-cols-[250px_minmax(0,1fr)_auto]">
              <div className="flex items-center gap-4"><DoctorPhoto doctor={d} size={54} /><div><h2 className="font-bold leading-tight">{d.name}</h2><p className="text-sm text-muted">{d.specialty}, {d.room}</p><p className="text-sm text-muted">{formatCurrency(d.consultationFee)} a visit</p></div></div>
              <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-7">
                {days.map((day) => {
                  const off = d.timeOff.includes(day)
                  const windows = off ? [] : (d.schedule[fromISODate(day).getDay()] ?? [])
                  return (
                    <li key={day} className="rounded-xl px-2.5 py-2 text-sm leading-snug" style={windows.length ? { background: t.fill, color: t.ink } : { background: '#eef2f1' }}>
                      <p className={cn('font-bold', day === todayISO() && 'underline decoration-2 underline-offset-4')}>{format(fromISODate(day), 'EEE d')}</p>
                      {windows.length ? <>{windows.map((w) => <p key={w.start} className="whitespace-nowrap">{short(w.start)} to {short(w.end)}</p>)}<p>{findClinic(state, windows[0].clinicId)?.name.replace(' clinic', '')}</p></> : <p className="text-muted">{off ? 'Day off' : 'Not in'}</p>}
                    </li>
                  )
                })}
              </ol>
              {role === 'desk' || role === d.id ? <Button className="justify-self-start" onClick={() => setEditing(d.id)}>Edit hours</Button> : <span />}
            </li>
          )
        })}
      </ul>
      {doctor && <HoursDialog doctor={doctor} onClose={() => setEditing(null)} />}
    </div>
  )
}

const short = (time: string) => formatTime(time).replace(':00', '').replace(/ [AP]M/, '')
const DAYS = [1, 2, 3, 4, 5, 6, 0]
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function HoursDialog({ doctor, onClose }: { doctor: Doctor; onClose: () => void }) {
  const { state, updateDoctor } = useClinic()
  const toast = useToast()
  const [schedule, setSchedule] = useState<WeeklySchedule>(() => structuredClone(doctor.schedule))
  const [timeOff, setTimeOff] = useState(doctor.timeOff)
  const [fee, setFee] = useState(String(doctor.consultationFee))
  const [color, setColor] = useState(doctor.color)
  const [day, setDay] = useState('')
  const bad = DAYS.find((d) => { const w = schedule[d] ?? []; return w.some((x) => !x.start || !x.end || x.start >= x.end) || w.some((x, i) => i > 0 && x.start < w[i - 1].end) })
  const affected = state.appointments.filter((a) => a.doctorId === doctor.id && isBlocking(a) && a.status !== 'Completed' && a.date >= todayISO() && (timeOff.includes(a.date) || !(schedule[fromISODate(a.date).getDay()] ?? []).some((w) => w.start <= a.start && w.end >= a.end)))
  const set = (d: number, windows: WeeklySchedule[number]) => setSchedule((s) => ({ ...s, [d]: windows }))
  return (
    <Modal wide title={`${doctor.name}’s hours`} onClose={onClose}
      footer={<><Button onClick={onClose}>Close</Button><Button kind="primary" disabled={bad !== undefined} onClick={() => { updateDoctor(doctor.id, { schedule, timeOff, color, consultationFee: Math.min(100000, Math.max(0, Math.round(Number(fee) || 0))) }); toast.push({ title: 'Hours saved', description: affected.length ? `${affected.length} booked ${affected.length === 1 ? 'visit needs' : 'visits need'} a new time.` : 'The calendar and online booking are up to date.' }); onClose() }}>Save hours</Button></>}>
      <ul className="divide-y divide-line">
        {DAYS.map((d) => {
          const windows = schedule[d] ?? []
          return (
            <li key={d} className="grid gap-2 py-3 sm:grid-cols-[130px_1fr]">
              <label className="flex min-h-[44px] items-center gap-3 font-semibold"><input type="checkbox" className="h-5 w-5 accent-[#145a5f]" checked={windows.length > 0} onChange={(e) => set(d, e.target.checked ? [{ start: '09:00', end: '12:00', clinicId: state.clinics[0].id }, { start: '13:00', end: '17:00', clinicId: state.clinics[0].id }] : [])} />{NAMES[d]}</label>
              <div className="space-y-2">
                {windows.length === 0 && <p className="flex min-h-[44px] items-center text-muted">Not in</p>}
                {windows.map((w, i) => {
                  const patch = (next: Partial<typeof w>) => set(d, windows.map((x, n) => (n === i ? { ...x, ...next } : x)))
                  return (
                    <div key={i} className="flex flex-wrap items-center gap-2">
                      <input type="time" step={900} aria-label={`${NAMES[d]} from`} className="field !w-[130px]" value={w.start} onChange={(e) => patch({ start: e.target.value })} /> to
                      <input type="time" step={900} aria-label={`${NAMES[d]} until`} className="field !w-[130px]" value={w.end} onChange={(e) => patch({ end: e.target.value })} />
                      <select aria-label={`${NAMES[d]} clinic`} className="field !w-auto" value={w.clinicId} onChange={(e) => patch({ clinicId: e.target.value })}>{state.clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                      <button type="button" aria-label="Remove these hours" onClick={() => set(d, windows.filter((_, n) => n !== i))} className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-alert-soft hover:text-alert"><Trash2 className="h-4 w-4" aria-hidden /></button>
                    </div>
                  )
                })}
                {windows.length === 1 && <Button kind="quiet" onClick={() => set(d, [...windows, { start: '13:00', end: '17:00', clinicId: windows[0].clinicId }])}><Plus className="h-4 w-4" aria-hidden /> Add more hours</Button>}
                {bad === d && <p className="text-sm font-semibold text-alert">Check these times. Each start must come before its end, with no overlap.</p>}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="mt-3 border-t border-line pt-4">
        <Field label="Add a day off" error={comingDateProblem(day)}>{(id, by) => <div className="flex flex-wrap gap-2"><input id={id} aria-describedby={by} type="date" min={todayISO()} className="field !w-[190px]" value={day} onChange={(e) => setDay(e.target.value)} /><Button disabled={!day || timeOff.includes(day) || Boolean(comingDateProblem(day))} onClick={() => { setTimeOff([...timeOff, day].sort()); setDay('') }}>Add</Button><Button kind="quiet" onClick={() => setDay(toISODate(addDays(now(), 1)))}>Tomorrow</Button></div>}</Field>
        <ul className="mt-2 flex flex-wrap gap-2">{timeOff.map((d) => <li key={d}><Button aria-label={`Remove day off ${formatDateLong(d)}`} onClick={() => setTimeOff(timeOff.filter((x) => x !== d))}>{formatDateLong(d)} <Trash2 className="h-4 w-4" aria-hidden /></Button></li>)}</ul>
        {affected.length > 0 && <p className="mt-3 rounded-xl bg-warm-soft p-3 font-semibold text-warm">{affected.length} booked {affected.length === 1 ? 'visit falls' : 'visits fall'} outside these hours. They stay on the calendar until you move them.</p>}
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Fee for a visit, in pesos">{(id) => <input id={id} type="number" min={0} max={100000} className="field" value={fee} onChange={(e) => setFee(e.target.value)} />}</Field>
        <fieldset><legend className="mb-1 text-sm font-semibold">Colour on the calendar</legend><div className="flex flex-wrap gap-1">{TINTS.map((t) => <button key={t.edge} type="button" aria-label={t.name} aria-pressed={color === t.edge} onClick={() => setColor(t.edge)} className={cn('grid h-10 w-10 place-items-center rounded-full border-2', color === t.edge ? 'border-ink' : 'border-transparent')}><span className="h-7 w-7 rounded-full" style={{ background: t.edge }} /></button>)}</div></fieldset>
      </div>
    </Modal>
  )
}
