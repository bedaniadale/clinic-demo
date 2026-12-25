import { useState } from 'react'
import { Banknote, CreditCard, Plus, Printer, QrCode, Trash2 } from 'lucide-react'
import type { Invoice, PaymentMethod } from '@/types'
import { discountOf, draftInvoice, invoiceFor, subtotal, totalDue } from '@/lib/billing'
import { formatDateTime, now } from '@/lib/dates'
import { cn, focusSoon, formatCurrency } from '@/lib/utils'
import { findAppointment, findClinic, findDoctor, findPatient, patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { useSession } from '@/store/SessionProvider'
import { Button, Field, Modal, Toggle } from '@/components/ui'

const EXTRAS = [
  { label: 'Medical certificate', amount: 150 },
  { label: 'ECG', amount: 550 },
  { label: 'Rapid strep test', amount: 480 },
  { label: 'Blood sugar test', amount: 120 },
  { label: 'Nebulizer treatment', amount: 250 },
  { label: 'Wound dressing', amount: 300 },
]
const METHODS: { value: PaymentMethod; icon: typeof Banknote }[] = [
  { value: 'Cash', icon: Banknote },
  { value: 'GCash', icon: QrCode },
  { value: 'Card', icon: CreditCard },
]

export function BillDialog({ appointmentId, onClose }: { appointmentId: string; onClose: () => void }) {
  const { state, saveInvoice } = useClinic()
  const { role } = useSession()
  const appointment = findAppointment(state, appointmentId)!
  const [fallback] = useState(() => draftInvoice(state, appointment))
  const invoice = invoiceFor(state, appointmentId) ?? fallback
  const [method, setMethod] = useState<PaymentMethod>('Cash')
  const [cash, setCash] = useState('')
  const [busy, setBusy] = useState(false)
  const patient = findPatient(state, invoice.patientId)
  const doctor = findDoctor(state, invoice.doctorId)
  const clinic = findClinic(state, appointment.clinicId)
  const total = totalDue(invoice)
  const received = Number(cash) || 0
  const change = received - total
  const patch = (next: Partial<Invoice>) => saveInvoice({ ...invoice, ...next })
  const canEdit = role === 'desk' && invoice.status === 'Unpaid' && !busy

  const pay = () => {
    setBusy(true)
    window.setTimeout(
      () => {
        saveInvoice({ ...invoice, status: 'Paid', method, paidAt: now().toISOString() })
        setBusy(false)
        focusSoon('#receipt-done')
      },
      method === 'Cash' ? 250 : 1400,
    )
  }

  if (invoice.status === 'Paid')
    return (
      <Modal
        title="Receipt"
        onClose={onClose}
        footer={
          <>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden /> Print
            </Button>
            <Button id="receipt-done" kind="primary" onClick={onClose}>Done</Button>
          </>
        }
      >
        <div className="print-area rounded-2xl border border-line p-5">
          <p className="text-lg font-extrabold">ClinicCare</p>
          <p className="text-sm text-muted">{clinic?.address}</p>
          <dl className="my-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
            <dt className="text-muted">Receipt</dt><dd className="font-semibold">{invoice.number}</dd>
            <dt className="text-muted">Patient</dt><dd className="font-semibold">{patientName(patient)}</dd>
            <dt className="text-muted">Doctor</dt><dd className="font-semibold">{doctor?.name}</dd>
            <dt className="text-muted">Paid</dt><dd className="font-semibold">{invoice.paidAt && formatDateTime(invoice.paidAt)}, {invoice.method?.replace('Cash', 'cash').replace('Gcash', 'GCash').replace('Card', 'card')}</dd>
          </dl>
          <Lines invoice={invoice} />
          <p className="mt-4 text-sm text-muted">Demo receipt. No real payment was taken.</p>
        </div>
      </Modal>
    )

  return (
    <Modal
      title={`Bill for ${patientName(patient)}`}
      onClose={onClose}
      footer={
        role === 'desk' ? (
          <Button kind="primary" className="min-h-[50px] w-full text-base" disabled={busy || (method === 'Cash' && change < 0)} onClick={pay}>
            {busy ? (method === 'GCash' ? 'Waiting for GCash…' : method === 'Card' ? 'Waiting for the card…' : 'Saving…')
              : method === 'Cash' && change < 0 ? 'Enter the cash received' : `Take ${formatCurrency(total)} by ${method === 'GCash' ? 'GCash' : method.toLowerCase()}`}
          </Button>
        ) : (
          <Button onClick={onClose}>Close</Button>
        )
      }
    >
      <p className="mb-3 text-muted">{invoice.number}, {doctor?.name}</p>
      <Lines invoice={invoice} onRemove={canEdit ? (i) => patch({ items: invoice.items.filter((_, n) => n !== i) }) : undefined} />
      {canEdit && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Add a charge">
              {(id) => (
                <div className="relative">
                  <Plus className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted" aria-hidden />
                  <select id={id} className="field !pl-10" value="" onChange={(e) => {
                    const extra = EXTRAS.find((x) => x.label === e.target.value)
                    if (extra) patch({ items: [...invoice.items, extra] })
                  }}>
                    <option value="">Choose</option>
                    {EXTRAS.map((x) => <option key={x.label} value={x.label}>{`${x.label}, ${formatCurrency(x.amount)}`}</option>)}
                  </select>
                </div>
              )}
            </Field>
            <Field label="Covered by health plan">
              {(id) => (
                <input id={id} type="number" min={0} inputMode="decimal" className="field" placeholder="0" value={invoice.hmo || ''}
                  onChange={(e) => patch({ hmo: Math.min(Math.max(0, Number(e.target.value) || 0), subtotal(invoice) - discountOf(invoice)) })} />
              )}
            </Field>
          </div>
          <Toggle label="Senior citizen or PWD discount" hint="20% off the bill" checked={invoice.discounted}
            onChange={(on) => patch({ discounted: on, hmo: on ? Math.min(invoice.hmo, subtotal(invoice) * 0.8) : invoice.hmo })} />
          <fieldset className="mt-2">
            <legend className="mb-1 text-sm font-semibold">How are they paying?</legend>
            <div className="grid grid-cols-3 gap-2">
              {METHODS.map(({ value, icon: Icon }) => (
                <button key={value} type="button" aria-pressed={method === value} onClick={() => setMethod(value)}
                  className={cn('flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl border font-semibold', method === value ? 'border-brand bg-brand-soft' : 'border-line hover:border-brand')}>
                  <Icon className="h-5 w-5" aria-hidden /> {value}
                </button>
              ))}
            </div>
          </fieldset>
          {method === 'Cash' ? (
            <div className="mt-4">
              <Field label="Cash received">
                {(id) => <input id={id} type="number" min={0} inputMode="decimal" className="field text-lg font-bold" value={cash} onChange={(e) => setCash(e.target.value)} />}
              </Field>
              <div className="mt-2 flex flex-wrap gap-2">
                {[...new Set([total, Math.ceil(total / 100) * 100, Math.ceil(total / 500) * 500, Math.ceil(total / 1000) * 1000])].map((n) => (
                  <Button key={n} onClick={() => setCash(String(n))}>{n === total ? 'Exact amount' : formatCurrency(n)}</Button>
                ))}
              </div>
              {received > 0 && change >= 0 && <p className="mt-3 text-lg">Change <strong>{formatCurrency(change)}</strong></p>}
            </div>
          ) : (
            <p className="mt-4 rounded-2xl bg-paper p-4 text-muted">
              {method === 'GCash' ? 'The patient approves the amount on their phone.' : 'The patient taps or inserts their card on the terminal.'} Simulated in this demo, so no real payment is taken.
            </p>
          )}
        </>
      )}
      {role !== 'desk' && <p className="mt-4 text-muted">The front desk takes the payment.</p>}
    </Modal>
  )
}

function Lines({ invoice, onRemove }: { invoice: Invoice; onRemove?: (index: number) => void }) {
  const row = 'flex min-h-[36px] items-center justify-between gap-3'
  return (
    <div>
      {invoice.items.map((item, i) => (
        <div key={i} className={row}>
          <span>{item.label}</span>
          <span className="flex items-center gap-1">
            <span className="font-semibold">{formatCurrency(item.amount)}</span>
            {onRemove && i > 0 && (
              <button type="button" aria-label={`Remove ${item.label}`} onClick={() => onRemove(i)} className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-alert-soft hover:text-alert">
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            )}
          </span>
        </div>
      ))}
      {invoice.discounted && <div className={row}><span>Senior or PWD discount, 20%</span><span className="font-semibold">−{formatCurrency(discountOf(invoice))}</span></div>}
      {invoice.hmo > 0 && <div className={row}><span>Paid by health plan</span><span className="font-semibold">−{formatCurrency(invoice.hmo)}</span></div>}
      <div className={cn(row, 'mt-1 border-t border-line pt-2 text-xl font-extrabold')}><span>{invoice.status === 'Paid' ? 'Total paid' : 'To pay'}</span><span>{formatCurrency(totalDue(invoice))}</span></div>
    </div>
  )
}
