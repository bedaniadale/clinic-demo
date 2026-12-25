import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Armchair, Check, Stethoscope } from 'lucide-react'
import type { Appointment, Clinic, Doctor, Patient } from '@/types'
import { formatTime, fromISODate, minutesToTime, timeToMinutes, todayISO, combine } from '@/lib/dates'
import { hasConflict, isBlocking, windowFor } from '@/lib/scheduling'
import { VISIT_TYPE_LABEL } from '@/lib/labels'
import { tint } from '@/lib/palette'
import { cn, focusSoon } from '@/lib/utils'
import { STATUS_LABEL, useNow } from '@/components/ui'

/** Pixels per minute: a 15-minute visit is tall enough for one line of text. */
const SCALE = 1.8
const STEP = 15
const GUTTER = 58

export interface GridColumn {
  key: string
  doctor: Doctor
  date: string
  header: React.ReactNode
}

interface Drop {
  column: GridColumn
  start: string
  end: string
  ok: boolean
}

interface Props {
  columns: GridColumn[]
  appointments: Appointment[]
  patients: Patient[]
  clinics: Clinic[]
  selectedId: string | null
  onSelect: (id: string) => void
  onBook: (doctorId: string, date: string, start: string) => void
  onMove: (appointment: Appointment, doctorId: string, date: string, start: string, end: string) => void
  minWidth: number
}

export function DayGrid({ columns, appointments, patients, clinics, selectedId, onSelect, onBook, onMove, minWidth }: Props) {
  const now = useNow()
  const scroller = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ key: string; start: number } | null>(null)
  const [drag, setDrag] = useState<{ appointment: Appointment; drop: Drop | null } | null>(null)
  const justDragged = useRef(false)
  const columnWidth = useColumnWidth(body, columns.length)

  const [from, to] = useMemo(() => {
    const windows = columns.flatMap((c) => c.doctor.schedule[fromISODate(c.date).getDay()] ?? [])
    const starts = windows.map((w) => timeToMinutes(w.start))
    const ends = windows.map((w) => timeToMinutes(w.end))
    const booked = columns.flatMap((c) => appointments.filter((a) => a.doctorId === c.doctor.id && a.date === c.date))
    return [
      Math.floor(Math.min(480, ...starts, ...booked.map((a) => timeToMinutes(a.start))) / 60) * 60,
      Math.ceil(Math.max(1020, ...ends, ...booked.map((a) => timeToMinutes(a.end))) / 60) * 60,
    ]
  }, [columns, appointments])
  const y = (minutes: number) => (minutes - from) * SCALE
  const height = (to - from) * SCALE
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const today = todayISO()
  const showsToday = columns.some((c) => c.date === today)
  const hours = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60)

  // Open with the present near the top third, as if someone had been working.
  const anchor = columns.map((c) => c.date).join()
  useLayoutEffect(() => {
    if (!scroller.current) return
    scroller.current.scrollTop = showsToday ? Math.max(0, (nowMinutes - from - 105) * SCALE) : 0
    // Only when the days on show change, never on a clock tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor])

  const minuteAt = (clientY: number) => {
    const top = body.current?.getBoundingClientRect().top ?? 0
    return from + (clientY - top) / SCALE
  }
  const bookable = (column: GridColumn, start: number) => {
    const s = minutesToTime(start)
    const e = minutesToTime(start + STEP)
    return (
      Boolean(windowFor(column.doctor, column.date, s, e)) &&
      combine(column.date, s) > now &&
      !hasConflict(appointments, { doctorId: column.doctor.id, date: column.date, start: s, end: e })
    )
  }

  const startDrag = (event: React.PointerEvent, appointment: Appointment) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    if (appointment.status !== 'Scheduled' && appointment.status !== 'Confirmed') return
    const origin = { x: event.clientX, y: event.clientY }
    const length = timeToMinutes(appointment.end) - timeToMinutes(appointment.start)
    const grab = minuteAt(event.clientY) - timeToMinutes(appointment.start)
    let drop: Drop | null = null
    let moving = false

    const move = (e: PointerEvent) => {
      if (!moving && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 6) return
      moving = true
      const cell = document
        .elementsFromPoint(e.clientX, e.clientY)
        .map((el) => (el as HTMLElement).closest<HTMLElement>('[data-column]'))
        .find(Boolean)
      const column = columns.find((c) => c.key === cell?.dataset.column)
      if (!column) drop = null
      else {
        const begin = Math.round((minuteAt(e.clientY) - grab) / STEP) * STEP
        const s = minutesToTime(Math.max(from, Math.min(to - length, begin)))
        const f = minutesToTime(timeToMinutes(s) + length)
        drop = {
          column,
          start: s,
          end: f,
          ok:
            Boolean(windowFor(column.doctor, column.date, s, f)) &&
            combine(column.date, s) > now &&
            !hasConflict(appointments, { doctorId: column.doctor.id, date: column.date, start: s, end: f, id: appointment.id, patientId: appointment.patientId }),
        }
      }
      setDrag({ appointment, drop })
    }
    const finish = (commit: boolean) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('keydown', key)
      setDrag(null)
      if (!moving) return
      justDragged.current = true
      window.setTimeout(() => (justDragged.current = false), 0)
      if (commit && drop?.ok && !(drop.start === appointment.start && drop.column.doctor.id === appointment.doctorId && drop.column.date === appointment.date))
        onMove(appointment, drop.column.doctor.id, drop.column.date, drop.start, drop.end)
    }
    const up = () => finish(true)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && finish(false)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('keydown', key)
  }

  useEffect(() => {
    document.body.style.userSelect = drag ? 'none' : ''
    return () => {
      document.body.style.userSelect = ''
    }
  }, [drag])

  return (
    <div ref={scroller} className="card relative min-h-0 flex-1 overflow-auto" tabIndex={0} role="region" aria-label="Appointments">
      <div style={{ minWidth: GUTTER + columns.length * minWidth }}>
        <div className="sticky top-0 z-20 flex border-b border-line bg-white">
          <div className="sticky left-0 z-10 shrink-0 bg-white" style={{ width: GUTTER }} />
          {columns.map((c) => (
            <div key={c.key} className="min-w-0 flex-1 border-l border-line px-2 py-2.5">
              {c.header}
            </div>
          ))}
        </div>

        <div ref={body} className="relative flex" style={{ height: height + 12 }}>
          <div className="sticky left-0 z-10 shrink-0 bg-white" style={{ width: GUTTER }}>
            {hours.map((h) => (
              <span
                key={h}
                className={cn('absolute right-2 whitespace-nowrap text-sm text-muted', showsToday && Math.abs(h - nowMinutes) < 14 && 'invisible')}
                style={{ top: y(h) - (h === from ? 0 : 10) }}
              >
                {formatTime(minutesToTime(h)).replace(':00', '')}
              </span>
            ))}
            {showsToday && nowMinutes >= from && nowMinutes <= to && (
              <span className="absolute right-0 z-10 rounded-full bg-[#b3261e] px-1.5 text-sm font-bold text-white" style={{ top: y(nowMinutes) - 11 }}>
                {format12(nowMinutes)}
              </span>
            )}
          </div>

          {columns.map((c) => {
            const windows = c.doctor.timeOff.includes(c.date) ? [] : (c.doctor.schedule[fromISODate(c.date).getDay()] ?? [])
            const mine = appointments.filter((a) => a.doctorId === c.doctor.id && a.date === c.date && a.status !== 'Cancelled')
            const shown = mine.filter(
              (a) => isBlocking(a) || !mine.some((b) => b !== a && isBlocking(b) && b.start < a.end && a.start < b.end),
            )
            const t = tint(c.doctor.color)
            const away = clinics.find((clinic) => clinic.id === windows[0]?.clinicId)
            return (
              <div
                key={c.key}
                data-column={c.key}
                className="relative min-w-0 flex-1 border-l border-line bg-shut"
                onMouseMove={(e) => {
                  if (drag) return
                  const start = Math.floor(minuteAt(e.clientY) / STEP) * STEP
                  const free = e.target === e.currentTarget || (e.target as HTMLElement).dataset.open === 'yes'
                  const next = free && bookable(c, start) ? { key: c.key, start } : null
                  if (next?.key !== hover?.key || next?.start !== hover?.start) setHover(next)
                }}
                onMouseLeave={() => setHover(null)}
                onClick={(e) => {
                  if (justDragged.current || (e.target as HTMLElement).closest('[data-appointment]')) return
                  const start = Math.floor(minuteAt(e.clientY) / STEP) * STEP
                  if (bookable(c, start)) onBook(c.doctor.id, c.date, minutesToTime(start))
                }}
              >
                {windows.map((w) => (
                  <div
                    key={w.start}
                    data-open="yes"
                    className="absolute inset-x-0 bg-white"
                    style={{ top: y(timeToMinutes(w.start)), height: (timeToMinutes(w.end) - timeToMinutes(w.start)) * SCALE }}
                  />
                ))}
                {hours.slice(0, -1).flatMap((h) => [
                  <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-line" style={{ top: y(h) }} />,
                  <div key={h + 30} className="pointer-events-none absolute inset-x-0 border-t border-[#edf2f1]" style={{ top: y(h + 30) }} />,
                ])}
                {windows.length === 0 && <p className="absolute inset-x-2 top-6 text-center text-sm text-muted">Not in on this day</p>}
                {windows.length > 1 && timeToMinutes(windows[1].start) - timeToMinutes(windows[0].end) >= 30 && (
                  <p
                    className="pointer-events-none absolute inset-x-0 text-center text-sm text-muted"
                    style={{ top: (y(timeToMinutes(windows[0].end)) + y(timeToMinutes(windows[1].start))) / 2 - 10 }}
                  >
                    Lunch
                  </p>
                )}
                <span className="sr-only">{away?.name}</span>

                {hover?.key === c.key && (
                  <div
                    className="pointer-events-none absolute inset-x-1 rounded-lg border-2 border-dashed px-2 text-sm font-semibold leading-[22px]"
                    style={{ top: y(hover.start), height: STEP * SCALE, borderColor: t.edge, color: t.ink, background: '#fff' }}
                  >
                    Book {formatTime(minutesToTime(hover.start))}
                  </div>
                )}

                {shown.map((a) => (
                  <Block
                    key={a.id}
                    appointment={a}
                    patient={patients.find((p) => p.id === a.patientId)}
                    top={y(timeToMinutes(a.start))}
                    height={(timeToMinutes(a.end) - timeToMinutes(a.start)) * SCALE}
                    width={columnWidth}
                    doctor={c.doctor}
                    selected={a.id === selectedId}
                    faded={drag?.appointment.id === a.id}
                    onPointerDown={(e) => startDrag(e, a)}
                    onClick={(e) => {
                      if (justDragged.current) return
                      onSelect(a.id)
                      if (e.detail === 0) focusSoon('#appointment-name') // opened with the keyboard
                    }}
                  />
                ))}

                {drag?.drop?.column.key === c.key && (
                  <div
                    className="pointer-events-none absolute inset-x-1 z-10 overflow-hidden rounded-lg border-2 px-2 text-sm font-bold shadow-pop"
                    style={{
                      top: y(timeToMinutes(drag.drop.start)),
                      height: Math.max(26, (timeToMinutes(drag.drop.end) - timeToMinutes(drag.drop.start)) * SCALE),
                      background: drag.drop.ok ? t.fill : '#fdecea',
                      borderColor: drag.drop.ok ? t.edge : '#b3261e',
                      color: drag.drop.ok ? t.ink : '#7c1711',
                    }}
                  >
                    {drag.drop.ok ? formatTime(drag.drop.start) : 'Not free'}
                  </div>
                )}
              </div>
            )
          })}

          {showsToday && nowMinutes >= from && nowMinutes <= to && (
            <div aria-hidden className="pointer-events-none absolute right-0 z-[2] h-0.5 bg-[#b3261e]" style={{ top: y(nowMinutes) - 1, left: GUTTER }} />
          )}
        </div>
      </div>
    </div>
  )
}

/** Room a block leaves for its name: side gaps, border and padding, then the icon. */
const BLOCK_INSET = 26
const ICON_ROOM = 21

/**
 * "Corazon Villanueva", then "C. Villanueva", then "Villanueva": the longest form
 * that fits on one line. The full name is always in the block's label and panel.
 */
function fitName(patient: Patient, room: number) {
  const { firstName, lastName } = patient
  const forms = [`${firstName} ${lastName}`, `${firstName[0]}. ${lastName}`, lastName]
  return forms.find((form) => nameWidth(form) <= room) ?? lastName
}

let ruler: CanvasRenderingContext2D | null = null
function nameWidth(text: string) {
  ruler ??= document.createElement('canvas').getContext('2d')
  if (!ruler) return text.length * 8
  ruler.font = `700 14px ${getComputedStyle(document.body).fontFamily}`
  return ruler.measureText(text).width
}

/** Width of one column, kept current as the window, panel or fonts change. */
function useColumnWidth(body: React.RefObject<HTMLDivElement>, columns: number) {
  const [width, setWidth] = useState(0)
  const [, fontsReady] = useState(false)
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const measure = () => setWidth((el.clientWidth - GUTTER) / columns)
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [body, columns])
  useEffect(() => {
    let live = true
    document.fonts?.ready.then(() => live && fontsReady(true))
    return () => {
      live = false
    }
  }, [])
  return width
}

const format12 = (minutes: number) => formatTime(minutesToTime(minutes)).replace(/ [AP]M/, '')

function Block({
  appointment: a, patient, doctor, top, height, width, selected, faded, onClick, onPointerDown,
}: {
  appointment: Appointment
  patient: Patient | undefined
  doctor: Doctor
  top: number
  height: number
  width: number
  selected: boolean
  faded: boolean
  onClick: (event: React.MouseEvent) => void
  onPointerDown: (event: React.PointerEvent) => void
}) {
  const t = tint(doctor.color)
  const live = a.status === 'In Consultation'
  const noShow = a.status === 'No Show'
  const done = a.status === 'Completed'
  const short = height < 40
  const style = live
    ? { background: t.ink, color: '#fff', borderColor: t.ink }
    : noShow
      ? { background: '#fff', color: '#51656b', borderColor: '#a9bbbb' }
      : a.status === 'Scheduled'
        ? { background: '#fff', color: t.ink, borderColor: t.edge }
        : { background: t.fill, color: t.ink, borderColor: a.status === 'Waiting' ? t.edge : t.fill }
  const Icon = live && !short ? Stethoscope : a.status === 'Waiting' ? Armchair : done ? Check : null
  const name = patient ? `${patient.firstName} ${patient.lastName}` : 'Unknown'
  // Tall blocks have room to wrap the full name; the rest get the longest form that fits.
  const wraps = height > 70
  const shownName = !patient || wraps || !width ? name : fitName(patient, width - BLOCK_INSET - (Icon ? ICON_ROOM : 0))
  return (
    <button
      type="button"
      data-appointment={a.id}
      onClick={onClick}
      onPointerDown={onPointerDown}
      aria-pressed={selected}
      aria-label={`${formatTime(a.start)} ${name}, ${VISIT_TYPE_LABEL[a.visitType]}, ${STATUS_LABEL[a.status]}, ${doctor.name}`}
      className={cn(
        'absolute left-1 right-1 z-[3] flex items-start gap-1 overflow-hidden rounded-lg border-2 px-1.5 text-left text-sm',
        a.status === 'Scheduled' && 'border-dashed',
        short ? 'items-center py-0' : 'py-1.5',
        faded && 'opacity-40',
        selected && 'z-[6] ring-[3px] ring-ink ring-offset-1',
      )}
      style={{ ...style, top: top + 1, height: height - 2 }}
    >
      <span className="min-w-0 flex-1">
        <span className={cn('block font-bold leading-[1.25]', wraps ? 'line-clamp-2' : 'truncate', noShow && 'line-through')}>{shownName}</span>
        {!short && (
          <span className="block truncate leading-[1.3]">
            {noShow ? 'No show' : height > 70 ? `${formatTime(a.start)}, ${VISIT_TYPE_LABEL[a.visitType].toLowerCase()}` : a.reason}
          </span>
        )}
        {height > 70 && <span className="block truncate leading-[1.3]">{a.reason}</span>}
      </span>
      {Icon && <Icon className={cn('h-[15px] w-[15px] shrink-0', !short && 'mt-0.5')} strokeWidth={2.4} aria-hidden />}
    </button>
  )
}
