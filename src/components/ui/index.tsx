import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { X } from 'lucide-react'
import type { AppointmentStatus, Doctor, Patient } from '@/types'
import { now } from '@/lib/clock'
import { tint } from '@/lib/palette'
import { cn, initials } from '@/lib/utils'

/** Re-renders on a timer so clocks, waits and the now line keep moving. */
export function useNow(everyMs = 15000) {
  const [value, setValue] = useState(now)
  useEffect(() => {
    const timer = window.setInterval(() => setValue(now()), everyMs)
    return () => window.clearInterval(timer)
  }, [everyMs])
  return value
}

type ButtonKind = 'primary' | 'plain' | 'quiet' | 'danger'
const BUTTON: Record<ButtonKind, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  plain: 'border border-[#a9bbbb] bg-white text-ink hover:border-brand hover:bg-brand-soft',
  quiet: 'text-brand hover:bg-brand-soft',
  danger: 'border border-[#dfaaa5] bg-white text-alert hover:bg-alert-soft',
}
export const buttonClass = (kind: ButtonKind = 'plain', extra?: string) =>
  cn(
    'inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full px-4 py-1.5 text-center font-semibold leading-tight',
    'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-shut disabled:text-muted',
    BUTTON[kind],
    extra,
  )

export function Button({
  kind = 'plain',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind }) {
  return <button type="button" className={buttonClass(kind, className)} {...rest} />
}

export function DoctorPhoto({ doctor, size = 40 }: { doctor: Doctor | undefined; size?: number }) {
  const t = tint(doctor?.color)
  const style = { width: size, height: size, boxShadow: `0 0 0 2px #fff, 0 0 0 4px ${t.edge}` }
  if (!doctor?.photo)
    return (
      <span
        className="grid shrink-0 place-items-center rounded-full font-bold"
        style={{ ...style, background: t.fill, color: t.ink }}
        aria-hidden
      >
        {initials(doctor?.name ?? '?')}
      </span>
    )
  return <img src={doctor.photo} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={style} />
}

export function PatientBadge({ patient, size = 40 }: { patient: Patient | undefined; size?: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand"
      style={{ width: size, height: size, fontSize: Math.max(14, size * 0.36) }}
    >
      {patient ? initials(`${patient.firstName} ${patient.lastName}`) : '?'}
    </span>
  )
}

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  Scheduled: 'Not confirmed',
  Confirmed: 'Confirmed',
  Waiting: 'Arrived',
  'In Consultation': 'In visit',
  Completed: 'Finished',
  Cancelled: 'Cancelled',
  'No Show': 'No show',
}
const STATUS_TONE: Record<AppointmentStatus, string> = {
  Scheduled: 'border border-dashed border-[#8a9ea1] text-ink',
  Confirmed: 'bg-brand-soft text-brand-dark',
  Waiting: 'bg-warm-soft text-warm',
  'In Consultation': 'bg-brand text-white',
  Completed: 'bg-good-soft text-good',
  Cancelled: 'bg-shut text-muted',
  'No Show': 'bg-alert-soft text-alert',
}
export function StatusTag({ status }: { status: AppointmentStatus }) {
  return (
    <span className={cn('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold', STATUS_TONE[status])}>
      {STATUS_LABEL[status]}
    </span>
  )
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string
  hint?: string
  error?: ReactNode
  children: (id: string, describedBy: string | undefined) => ReactNode
  className?: string
}) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {children(id, note ? `${id}-note` : undefined)}
      {note && (
        <p id={`${id}-note`} className={cn('mt-1 text-sm', error ? 'font-semibold text-alert' : 'text-muted')}>
          {note}
        </p>
      )}
    </div>
  )
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-[48px] w-full items-center justify-between gap-4 rounded-xl py-2 text-left"
    >
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <span className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-brand' : 'bg-[#8a9ea1]')}>
        <span className={cn('absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform', checked && 'translate-x-5')} />
      </span>
    </button>
  )
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex max-w-full overflow-x-auto rounded-full bg-[#e2ebea] p-1', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-[40px] whitespace-nowrap rounded-full px-4 text-sm font-semibold',
            option.value === value ? 'bg-white text-ink shadow-lift' : 'text-muted hover:text-ink',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="text-lg font-bold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement as HTMLElement | null
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      dialog?.close()
      opener?.focus?.()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => event.target === ref.current && onClose()}
      className={cn(
        'pop-in m-auto max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] overflow-hidden rounded-3xl bg-white p-0 text-ink shadow-pop',
        wide ? 'max-w-3xl' : 'max-w-lg',
      )}
    >
      <div className="flex max-h-[calc(100dvh-24px)] flex-col">
        <header className="flex items-center justify-between gap-4 px-6 pb-3 pt-5">
          <h2 id={titleId} className="text-xl font-bold">
            {title}
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 grid h-10 w-10 place-items-center rounded-full hover:bg-paper">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</footer>}
      </div>
    </dialog>
  )
}

export function PageTitle({ title, children, note }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-[26px] font-extrabold leading-tight">{title}</h1>
        {note && <p className="mt-1 max-w-2xl text-muted">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
