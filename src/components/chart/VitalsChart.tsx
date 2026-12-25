import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { SoapNote, Vitals } from '@/types'
import { format, formatDateShort, fromISODate } from '@/lib/dates'
import { Segmented } from '@/components/ui'

interface Series {
  key: keyof Vitals
  label: string
  color: string
}
interface Measure {
  id: string
  label: string
  unit: string
  series: Series[]
}
// Pair checked for colour-blind separation and contrast on white.
const BLUE = '#1373b8'
const ORANGE = '#d2602a'
const MEASURES: Measure[] = [
  { id: 'bp', label: 'Blood pressure', unit: 'mmHg', series: [{ key: 'bpSystolic', label: 'Upper', color: BLUE }, { key: 'bpDiastolic', label: 'Lower', color: ORANGE }] },
  { id: 'weight', label: 'Weight', unit: 'kg', series: [{ key: 'weightKg', label: 'Weight', color: BLUE }] },
  { id: 'height', label: 'Height', unit: 'cm', series: [{ key: 'heightCm', label: 'Height', color: BLUE }] },
  { id: 'pulse', label: 'Pulse', unit: 'per minute', series: [{ key: 'pulse', label: 'Pulse', color: BLUE }] },
]
const H = 250
const PAD = { top: 16, right: 92, bottom: 30, left: 40 }

export function VitalsChart({ notes, child }: { notes: SoapNote[]; child: boolean }) {
  const measures = MEASURES.filter((m) => (child ? m.id !== 'bp' && m.id !== 'pulse' : m.id !== 'height'))
  const [id, setId] = useState(measures[0].id)
  const [asTable, setAsTable] = useState(false)
  const measure = measures.find((m) => m.id === id) ?? measures[0]
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [hover, setHover] = useState<number | null>(null)
  const titleId = useId()

  useEffect(() => {
    if (!box.current) return
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)))
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [])

  const points = useMemo(
    () =>
      notes
        .filter((n) => measure.series.every((s) => Number(n.vitals[s.key]) > 0))
        .map((n) => ({ date: n.date, time: fromISODate(n.date).getTime(), values: measure.series.map((s) => Number(n.vitals[s.key])) }))
        .sort((a, b) => a.time - b.time),
    [notes, measure],
  )

  const all = points.flatMap((p) => p.values)
  const low = Math.min(...all)
  const high = Math.max(...all)
  const step = [1, 2, 5, 10, 20, 50].find((s) => (high - low + s) / s <= 5) ?? 50
  const min = Math.floor((low - step * 0.4) / step) * step
  const max = Math.ceil((high + step * 0.4) / step) * step
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step)
  const t0 = points[0]?.time ?? 0
  const span = (points[points.length - 1]?.time ?? 1) - t0 || 1
  const x = (time: number) => PAD.left + 6 + ((time - t0) / span) * (width - PAD.left - PAD.right - 6)
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom)
  const last = points[points.length - 1]
  const active = hover === null ? null : points[hover]
  // Only label dates that have room to breathe.
  const labels = points.reduce<number[]>((kept, p, i) => {
    const prev = kept[kept.length - 1]
    if (prev === undefined || x(p.time) - x(points[prev].time) > 74) kept.push(i)
    return kept
  }, [])

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented label="Measurement" value={measure.id} onChange={(v) => { setId(v); setHover(null) }} options={measures.map((m) => ({ value: m.id, label: m.label }))} />
        <button type="button" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)} className="min-h-[40px] rounded-full px-3 text-sm font-semibold text-brand hover:bg-brand-soft">
          {asTable ? 'Show as chart' : 'Show as table'}
        </button>
      </div>
      <div ref={box}>
        {points.length === 0 ? (
          <p className="py-10 text-center text-muted">No {measure.label.toLowerCase()} readings yet. They appear here once a visit is finished.</p>
        ) : asTable ? (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th className="py-2 font-semibold">Date</th>
                {measure.series.map((s) => <th key={s.key} className="py-2 font-semibold">{s.label} ({measure.unit})</th>)}
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <td className="py-2">{formatDateShort(p.date)}</td>
                  {p.values.map((v, k) => <td key={k} className="py-2 font-semibold">{v}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="relative">
            <p id={titleId} className="text-sm text-muted">{measure.label}, {measure.unit}</p>
            <svg
              width={width}
              height={H}
              role="img"
              aria-labelledby={titleId}
              tabIndex={0}
              className="block touch-pan-y rounded-lg"
              onPointerMove={(e) => {
                const at = e.clientX - e.currentTarget.getBoundingClientRect().left
                setHover(points.reduce((best, p, i) => (Math.abs(x(p.time) - at) < Math.abs(x(points[best].time) - at) ? i : best), 0))
              }}
              onPointerLeave={() => setHover(null)}
              onBlur={() => setHover(null)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
                e.preventDefault()
                setHover((h) => Math.min(points.length - 1, Math.max(0, (h ?? points.length) + (e.key === 'ArrowLeft' ? -1 : 1))))
              }}
            >
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={PAD.left} x2={width - PAD.right + 8} y1={y(t)} y2={y(t)} stroke="#e3ebea" />
                  <text x={PAD.left - 8} y={y(t) + 5} textAnchor="end" fontSize={14} fill="#51656b">{t}</text>
                </g>
              ))}
              {labels.map((i) => (
                <text key={i} x={x(points[i].time)} y={H - 8} textAnchor={i === 0 ? 'start' : 'middle'} fontSize={14} fill="#51656b">
                  {format(fromISODate(points[i].date), 'd MMM')}
                </text>
              ))}
              {active && <line x1={x(active.time)} x2={x(active.time)} y1={PAD.top} y2={H - PAD.bottom} stroke="#8a9ea1" />}
              {measure.series.map((s, k) => (
                <g key={s.key}>
                  <polyline fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" points={points.map((p) => `${x(p.time)},${y(p.values[k])}`).join(' ')} />
                  {points.map((p, i) => (
                    <circle key={i} cx={x(p.time)} cy={y(p.values[k])} r={hover === i ? 6 : 4.5} fill={s.color} stroke="#fff" strokeWidth={2} />
                  ))}
                  <text x={x(last.time) + 12} y={y(last.values[k]) + 5} fontSize={14} fill="#17323a">
                    {measure.series.length > 1 ? `${s.label} ` : ''}
                    <tspan fontWeight={700}>{last.values[k]}</tspan>
                  </text>
                </g>
              ))}
            </svg>
            {active && (
              <div
                className="pointer-events-none absolute top-8 z-10 whitespace-nowrap rounded-xl bg-ink px-3 py-2 text-sm text-white shadow-pop"
                style={x(active.time) > width / 2 ? { right: width - x(active.time) + 12 } : { left: x(active.time) + 12 }}
              >
                <p className="font-semibold">{formatDateShort(active.date)}</p>
                {measure.series.map((s, k) => (
                  <p key={s.key} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full border border-white" style={{ background: s.color }} aria-hidden />
                    {s.label} <strong>{active.values[k]}</strong>
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
