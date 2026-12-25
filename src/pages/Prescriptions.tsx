import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import type { Prescription } from '@/types'
import { formatDateLong, todayISO } from '@/lib/dates'
import { findDoctor, findPatient, patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, Empty, PageTitle } from '@/components/ui'
import { RxDialog } from '@/components/visit/RxPaper'

export default function Prescriptions() {
  const { state } = useClinic()
  const { role } = useSession()
  const [query, setQuery] = useState('')
  const [doctorId, setDoctorId] = useState(role === 'desk' ? 'all' : role)
  const [limit, setLimit] = useState(20)
  const [open, setOpen] = useState<Prescription | null>(null)
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return state.prescriptions
      .filter((p) => doctorId === 'all' || p.doctorId === doctorId)
      .filter((p) => !q || [patientName(findPatient(state, p.patientId)), p.rxNumber, p.diagnosis, ...p.items.map((i) => i.genericName)].join(' ').toLowerCase().includes(q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [state, query, doctorId])
  const shown = rows.slice(0, limit)

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 lg:px-6">
      <PageTitle title="Prescriptions" note="Find one to print again or send as a PDF. New ones are written during a visit." />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-4 top-3 h-5 w-5 text-muted" aria-hidden />
          <input type="search" aria-label="Search prescriptions" maxLength={60} className="field !rounded-full !pl-11" placeholder="Patient, medicine or number" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select aria-label="Doctor" className="field !w-auto" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
          <option value="all">All doctors</option>
          {state.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      {rows.length === 0 && <div className="card"><Empty title="Nothing matches" action={<Button onClick={() => { setQuery(''); setDoctorId('all') }}>Clear search</Button>}>Try the patient’s last name or a medicine.</Empty></div>}
      {[...new Set(shown.map((p) => p.date))].map((date) => (
        <section key={date} className="mb-5">
          <h2 className="mb-2 font-bold">{date === todayISO() ? 'Today' : formatDateLong(date)}</h2>
          <ul className="card divide-y divide-line">
            {shown.filter((p) => p.date === date).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
                <div className="min-w-[180px] flex-1"><p className="font-bold leading-tight">{patientName(findPatient(state, p.patientId))}</p><p className="text-sm text-muted">{findDoctor(state, p.doctorId)?.name}, {p.rxNumber}</p></div>
                <p className="min-w-[220px] flex-[2]">{p.items.map((i) => `${i.genericName} ${i.strength}`).join(', ')}</p>
                <Button aria-label={`Open ${p.rxNumber}`} onClick={() => setOpen(p)}>Open</Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {rows.length > limit && <div className="text-center"><Button onClick={() => setLimit((l) => l + 30)}>Show older prescriptions</Button></div>}
      {open && <RxDialog prescription={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
