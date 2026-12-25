import { useMemo, useState } from 'react'
import { Search, Trash2, TriangleAlert } from 'lucide-react'
import type { Patient, PrescriptionItem } from '@/types'
import { DOSAGE_PRESETS, FREQUENCY_PRESETS, INSTRUCTION_PRESETS } from '@/data/medicines'
import { allergyConflicts, defaultLine } from '@/lib/allergies'
import { MAX } from '@/lib/fields'
import { focusSoon, uid } from '@/lib/utils'
import { useClinic } from '@/store/ClinicProvider'
import { Button, Field } from '@/components/ui'

/** Conflicts still needing a decision: swap, remove, or a written reason. */
export const openConflicts = (patient: Patient | undefined, items: PrescriptionItem[], accepted: Record<string, string>) =>
  allergyConflicts(patient, items).filter((c) => !accepted[c.itemId]?.trim())

export function RxEditor({
  patient,
  items,
  accepted,
  onItems,
  onAccept,
}: {
  patient: Patient
  items: PrescriptionItem[]
  accepted: Record<string, string>
  onItems: (items: PrescriptionItem[]) => void
  onAccept: (accepted: Record<string, string>) => void
}) {
  const { state } = useClinic()
  const [query, setQuery] = useState('')
  const [explaining, setExplaining] = useState<string | null>(null)
  const [why, setWhy] = useState('')
  const conflicts = allergyConflicts(patient, items)
  const found = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return state.medicines.filter((m) => `${m.genericName} ${m.category}`.toLowerCase().includes(q)).slice(0, 6)
  }, [query, state.medicines])
  const patch = (id: string, next: Partial<PrescriptionItem>) => onItems(items.map((i) => (i.id === id ? { ...i, ...next } : i)))
  const risky = (id: string) => allergyConflicts(patient, [{ id: 'x', ...defaultLine(state.medicines.find((m) => m.id === id)!) }]).length > 0

  return (
    <div>
      {items.length === 0 && <p className="mb-3 text-muted">No medicines yet. Search below, or start from a template and its usual medicines come with it.</p>}
      <ul className="space-y-3">
        {items.map((item) => {
          const conflict = conflicts.find((c) => c.itemId === item.id)
          const cleared = accepted[item.id]
          const instead = state.medicines.find((m) => m.id === conflict?.insteadId)
          const medicine = state.medicines.find((m) => m.id === item.medicineId)
          const listed = instead && items.find((i) => i.medicineId === instead.id)
          return (
            <li key={item.id} data-line={item.id} className={conflict && !cleared ? 'rounded-2xl border-2 border-alert p-4' : 'rounded-2xl border border-line p-4'}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[17px] font-bold leading-tight">{item.genericName}</p>
                  {medicine?.caution && <p className="mt-0.5 text-sm text-muted">{medicine.caution}</p>}
                </div>
                <button type="button" aria-label={`Remove ${item.genericName}`} onClick={() => onItems(items.filter((i) => i.id !== item.id))} className="-mr-2 -mt-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-alert-soft hover:text-alert">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
              {conflict && !cleared && (
                <div role="alert" className="my-3 rounded-xl bg-alert-soft p-3">
                  <p className="flex gap-2 font-semibold text-alert">
                    <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                    {patient.firstName} is allergic to {conflict.allergy.toLowerCase()}. {conflict.drug} is {conflict.label}.
                  </p>
                  {explaining === item.id ? (
                    <div className="mt-2">
                      <Field label="Why is it safe for this patient?">
                        {(id) => <input id={id} autoFocus maxLength={MAX.line} className="field" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="This is saved in the note" />}
                      </Field>
                      <div className="mt-2 flex gap-2">
                        <Button disabled={!why.trim()} onClick={() => { onAccept({ ...accepted, [item.id]: why.trim() }); setExplaining(null); setWhy(''); focusSoon(`[data-line="${item.id}"] select`) }}>Save reason</Button>
                        <Button kind="quiet" onClick={() => setExplaining(null)}>Back</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {instead && (
                        <Button kind="primary" onClick={() => {
                          // Already on the list: drop the risky one and do not prescribe the other twice.
                          const id = listed?.id ?? uid('rxi')
                          onItems(listed ? items.filter((i) => i.id !== item.id) : items.map((i) => (i.id === item.id ? { id, ...defaultLine(instead) } : i)))
                          focusSoon(`[data-line="${id}"] select`)
                        }}>
                          {listed ? `Remove it and keep the ${instead.genericName.toLowerCase()}` : `Use ${instead.genericName.toLowerCase()} instead`}
                        </Button>
                      )}
                      <Button onClick={() => setExplaining(item.id)}>Keep it and give a reason</Button>
                    </div>
                  )}
                </div>
              )}
              {conflict && cleared && <p className="my-2 text-sm"><strong className="text-alert">Allergy noted.</strong> Kept because: {cleared}</p>}
              <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-[1fr_1fr_1.1fr_84px]">
                <Pick label="Strength" value={item.strength} options={medicine?.strengths ?? []} onChange={(strength) => patch(item.id, { strength })} />
                <Pick label="Dose" value={item.dosage} options={DOSAGE_PRESETS} onChange={(dosage) => patch(item.id, { dosage })} />
                <Pick label="How often" value={item.frequency} options={FREQUENCY_PRESETS} onChange={(frequency) => patch(item.id, { frequency })} />
                <Field label="Days">
                  {(id) => <input id={id} type="number" min={1} max={365} className="field" value={item.durationDays || ''} onChange={(e) => patch(item.id, { durationDays: Math.min(365, Math.max(0, Math.round(Number(e.target.value)))) })} />}
                </Field>
                <div className="col-span-2 md:col-span-4">
                  <Pick label="Instructions" value={item.instructions} options={INSTRUCTION_PRESETS} onChange={(instructions) => patch(item.id, { instructions })} />
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="mt-3">
        <Field label="Add a medicine">
          {(id) => (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted" aria-hidden />
              <input id={id} maxLength={MAX.search} className="field !pl-10" value={query} placeholder="Search by name or use, such as antihistamine" onChange={(e) => setQuery(e.target.value)} />
            </div>
          )}
        </Field>
        {query.trim() && (
          <ul className="mt-1 overflow-hidden rounded-2xl border border-line bg-white">
            {found.map((m) => (
              <li key={m.id} className="border-b border-line last:border-0">
                <button type="button" onClick={() => { onItems([...items, { id: uid('rxi'), ...defaultLine(m) }]); setQuery('') }} className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3 text-left hover:bg-brand-soft">
                  <span className="font-semibold">{m.genericName}</span>
                  <span className={risky(m.id) ? 'text-sm font-semibold text-alert' : 'text-sm text-muted'}>{risky(m.id) ? 'Allergy' : `${m.form}, ${m.category.toLowerCase()}`}</span>
                </button>
              </li>
            ))}
            {!found.length && <li className="p-3 text-muted">Not on the clinic’s medicine list. Try the generic name.</li>}
          </ul>
        )}
      </div>
    </div>
  )
}

function Pick({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  const all = value && !options.includes(value) ? [value, ...options] : options
  return (
    <Field label={label}>
      {(id) => (
        <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
          {!value && <option value="">Choose</option>}
          {all.map((o) => <option key={o}>{o}</option>)}
        </select>
      )}
    </Field>
  )
}
