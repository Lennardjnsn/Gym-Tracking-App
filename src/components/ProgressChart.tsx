import { useMemo, useRef, useState } from 'react'
import { type MetricDef, niceTicks, type Point } from '../lib/progress'

const W = 340
const H = 180
const PAD = { top: 16, right: 14, bottom: 26, left: 44 }

const dayFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' })
const longFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/**
 * Single-series progress line: 2px line, 10% area wash, end dot with surface ring,
 * crosshair + tooltip on touch/hover (snaps to the nearest session).
 */
export function ProgressChart({
  points,
  metric,
  neutral,
  unitLabel = 'Einheiten',
  hint = 'Tippe oder wische über die Grafik, um einzelne Einheiten zu sehen.',
}: {
  points: Point[]
  metric: MetricDef
  /** Up isn't automatically good (e.g. body weight) – no accent on the delta */
  neutral?: boolean
  unitLabel?: string
  hint?: string
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number | null>(null)

  const geo = useMemo(() => {
    const vs = points.map((p) => p.v)
    const ticks = niceTicks(Math.min(...vs), Math.max(...vs))
    const yMin = ticks[0]
    const yMax = ticks[ticks.length - 1]
    const t0 = points[0].t
    const t1 = points[points.length - 1].t
    const innerW = W - PAD.left - PAD.right
    const innerH = H - PAD.top - PAD.bottom
    const x = (t: number) => (t1 === t0 ? PAD.left + innerW / 2 : PAD.left + ((t - t0) / (t1 - t0)) * innerW)
    const y = (v: number) => PAD.top + innerH - ((v - yMin) / (yMax - yMin || 1)) * innerH
    const xy = points.map((p) => [x(p.t), y(p.v)] as const)
    const line = xy.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('')
    const area = `${line}L${xy[xy.length - 1][0].toFixed(1)},${PAD.top + innerH}L${xy[0][0].toFixed(1)},${PAD.top + innerH}Z`
    // ~3 date labels: first, middle, last (skip duplicates)
    const idx = Array.from(new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]))
    return { ticks, y, xy, line, area, idx, baseY: PAD.top + innerH }
  }, [points])

  const locate = (clientX: number) => {
    const svg = svgRef.current
    if (!svg) return
    const r = svg.getBoundingClientRect()
    const vx = ((clientX - r.left) / r.width) * W
    let best = 0
    geo.xy.forEach(([px], i) => {
      if (Math.abs(px - vx) < Math.abs(geo.xy[best][0] - vx)) best = i
    })
    setHover(best)
  }

  const active = hover ?? points.length - 1
  const ap = points[active]
  const [ax, ay] = geo.xy[active]
  const first = points[0]
  const delta = ap.v - first.v

  return (
    <div className="chart">
      <div className="chart__readout">
        <div className="chart__value">{metric.format(ap.v)}</div>
        <div className="chart__meta">
          {longFmt.format(ap.t)}
          {ap.detail && ` · ${ap.detail}`}
        </div>
        {hover === null && points.length > 1 && (
          <div className={`chart__delta${neutral ? '' : delta > 0 ? ' up' : delta < 0 ? ' down' : ''}`}>
            {delta > 0 ? '▲' : delta < 0 ? '▼' : '■'} {delta === 0 ? '±0' : `${delta > 0 ? '+' : '−'}${metric.format(Math.abs(delta))}`} seit {dayFmt.format(first.t)}
          </div>
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="chart__svg"
        role="img"
        aria-label={`${metric.label}: ${points.length} ${unitLabel}, zuletzt ${metric.format(points[points.length - 1].v)}`}
        onPointerDown={(e) => locate(e.clientX)}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && locate(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && setTimeout(() => setHover(null), 2500)}
      >
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={geo.y(t)} y2={geo.y(t)} className="chart__grid" />
            <text x={PAD.left - 6} y={geo.y(t)} className="chart__tick" textAnchor="end" dominantBaseline="middle">
              {metric.format(t).replace(/ (kg|Wdh\.|km|t)$/, '')}
            </text>
          </g>
        ))}
        {geo.idx.map((i) => (
          <text
            key={i}
            x={geo.xy[i][0]}
            y={H - 6}
            className="chart__tick"
            textAnchor={points.length === 1 ? 'middle' : i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
          >
            {dayFmt.format(points[i].t)}
          </text>
        ))}

        {points.length > 1 && (
          <>
            <path d={geo.area} className="chart__area" />
            <path d={geo.line} className="chart__line" />
          </>
        )}
        {points.length <= 12 &&
          geo.xy.map(([px, py], i) => <circle key={i} cx={px} cy={py} r={3} className="chart__point" />)}

        {hover !== null && <line x1={ax} x2={ax} y1={PAD.top} y2={geo.baseY} className="chart__crosshair" />}
        <circle cx={ax} cy={ay} r={5.5} className="chart__dot" />
      </svg>
      <div className="chart__hint">{hint}</div>
    </div>
  )
}

/** Tiny trend line for list rows / workout cards. */
export function Sparkline({ values, width = 64, height = 22 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pts = values.map((v, i) => {
    const x = 2 + (i / (values.length - 1)) * (width - 4)
    const y = height - 3 - ((v - min) / (max - min || 1)) * (height - 6)
    return [x, y] as const
  })
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('')
  const [lx, ly] = pts[pts.length - 1]
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="sparkline" aria-hidden>
      <path d={d} />
      <circle cx={lx} cy={ly} r={2.5} />
    </svg>
  )
}
