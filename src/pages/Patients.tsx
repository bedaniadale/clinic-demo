import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { ageFromDob, formatDateShort, formatTime, todayISO } from '@/lib/dates'
import { notesForPatient, patientName, upcomingFor } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, Empty, PageTitle, PatientBadge, Segmented } from '@/components/ui'
import { matchPatients } from '@/components/booking/BookingDialog'
import { PatientDialog } from '@/components/chart/PatientDialog'

export default function Patients() {
  const { state } = useClinic()
  const { role } = useSession()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<'all' | 'mine' | 'today'>(role === 'desk' ? 'all' : 'mine')
  const [adding, setAdding] = useState(false)
  const [limit, setLimit] = useState(40)

  const rows = useMemo(() => {
    const today = todayISO()
    const base = query.trim() ? matchPatients(state.patients, query) : state.patients
    return base
      .filter((p) =>
        show === 'all' ? true
          : show === 'today' ? state.appointments.some((a) => a.patientId === p.id && a.date === today && a.status !== 'Cancelled')
            : state.appointments.some((a) => a.patientId === p.id && a.doctorId === role) || state.soapNotes.some((n) => n.patientId === p.id && n.doctorId === role))
      .sort((a, b) => a.lastName.localeCompare(b.lastName))
      .map((p) => ({ p, last: notesForPatient(state, p.id)[0], next: upcomingFor(state, p.id)[0] }))
  }, [state, query, show, role])

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-6 lg:px-6">
      <PageTitle title="Patients">
        <Button kind="primary" onClick={() => setAdding(true)}><Plus className="h-5 w-5" aria-hidden /> Add patient</Button>
      </PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-4 top-3 h-5 w-5 text-muted" aria-hidden />
          <input type="search" aria-label="Search patients" maxLength={60} className="field !rounded-full !pl-11" placeholder="Name, phone or patient number" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Segmented label="Show" value={show} onChange={setShow}
          options={[...(role === 'desk' ? [] : [{ value: 'mine' as const, label: 'My patients' }]), { value: 'all', label: 'Everyone' }, { value: 'today', label: 'In today' }]} />
      </div>
      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <Empty title="No patients match" action={<Button onClick={() => { setQuery(''); setShow('all') }}>Show everyone</Button>}>Try part of the name or the last digits of the phone number.</Empty>
        ) : (
          <table className="w-full table-fixed text-left">
            <thead className="border-b border-line text-sm text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold md:w-[30%]">Patient</th>
                <th className="hidden px-4 py-3 font-semibold md:table-cell">Allergies</th>
                <th className="hidden px-4 py-3 font-semibold md:table-cell md:w-[26%]">Last visit</th>
                <th className="hidden px-4 py-3 font-semibold lg:table-cell">Next visit</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map(({ p, last, next }) => (
                <tr key={p.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-paper" onClick={() => navigate(`/patients/${p.id}`)}>
                  <td className="px-4 py-3">
                    <Link to={`/patients/${p.id}`} onClick={(e) => e.stopPropagation()} className="flex min-h-[44px] items-center gap-3 rounded-lg">
                      <PatientBadge patient={p} />
                      <span className="min-w-0">
                        <span className="block truncate font-bold leading-tight">{patientName(p)}</span>
                        <span className="block text-sm text-muted">{ageFromDob(p.dob)} years old, {p.phone}</span>
                        {p.allergies.length > 0 && <span className="block text-sm font-semibold text-alert md:hidden">Allergic to {p.allergies.join(', ').toLowerCase()}</span>}
                      </span>
                    </Link>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">{p.allergies.length ? <span className="font-semibold text-alert">{p.allergies.join(', ')}</span> : <span className="text-muted">None</span>}</td>
                  <td className="hidden px-4 py-3 md:table-cell">{last ? <><span className="line-clamp-2">{last.assessment.diagnoses[0]}</span><span className="text-sm text-muted">{formatDateShort(last.date)}</span></> : <span className="text-muted">Not seen yet</span>}</td>
                  <td className="hidden px-4 py-3 lg:table-cell">{next ? `${next.date === todayISO() ? 'Today' : formatDateShort(next.date)}, ${formatTime(next.start)}` : <span className="text-muted">None booked</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {rows.length > limit && (
        <div className="mt-4 text-center">
          <Button onClick={() => setLimit((l) => l + 60)}>Show more of {rows.length} patients</Button>
        </div>
      )}
      {adding && <PatientDialog onClose={() => setAdding(false)} onSaved={(p) => navigate(`/patients/${p.id}`)} />}
    </div>
  )
}
