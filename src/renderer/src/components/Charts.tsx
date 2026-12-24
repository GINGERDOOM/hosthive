import { useId, useMemo, useRef, useState, type MouseEvent } from 'react'

/** ---------- Sparkline ---------- */

interface SparklineProps {
  data: number[]
  color?: string
  height?: number
  className?: string
  filled?: boolean
  fallbackSeed?: number
}

function smooth(points: { x: number; y: number }[]): string {
  if (!points.length) return ''
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]
    const current = points[i]
    const mid = (prev.x + current.x) / 2
    d += ` C ${mid.toFixed(2)} ${prev.y.toFixed(2)}, ${mid.toFixed(2)} ${current.y.toFixed(2)}, ${current.x.toFixed(2)} ${current.y.toFixed(2)}`
  }
  return d
}

function fallbackSeries(seed: number, count = 14): number[] {
  const base = 22 + (Math.abs(seed) % 34)
  return Array.from({ length: count }, (_, index) => {
    const wave = Math.sin((index + seed) * 0.75) * 9 + Math.cos((index * 1.7 + seed) * 0.4) * 5
    return Math.max(2, Math.min(92, base + wave + (index % 3) * 2))
  })
}

export function Sparkline({
  data,
  color = 'var(--amber)',
  height = 28,
  className,
  filled = true,
  fallbackSeed = 7
}: SparklineProps) {
  const raw = useId()
  const id = raw.replace(/[:]/g, '')
  const values = data && data.length >= 2 ? data : fallbackSeries(fallbackSeed)
  const width = 100
  const innerHeight = 36
  const min = Math.min(...values)
  const max = Math.max(...values)
  const spread = max - min || 1
  const points = values.map((value, index) => ({
    x: (index / (values.length - 1)) * width,
    y: innerHeight - 4 - ((value - min) / spread) * (innerHeight - 8)
  }))
  const line = smooth(points)
  const area = `${line} L ${width} ${innerHeight} L 0 ${innerHeight} Z`

  return (
    <svg
      className={`sparkline ${className ?? ''}`}
      viewBox={`0 0 ${width} ${innerHeight}`}
      preserveAspectRatio="none"
      style={{ width: '100%', height }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {filled && <path d={area} fill={`url(#spark-${id})`} />}
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** ---------- Area chart ---------- */

export interface ChartPoint {
  t: number
  value: number
}

interface AreaChartProps {
  data: ChartPoint[]
  height?: number
  color?: string
  unit?: string
  max?: number
  showAxis?: boolean
  emptyText?: string
}

export function AreaChart({
  data,
  height = 210,
  color = 'var(--amber)',
  unit = '%',
  max = 100,
  showAxis = true,
  emptyText = 'Collecting metrics — this fills in once the server is running.'
}: AreaChartProps) {
  const raw = useId()
  const id = raw.replace(/[:]/g, '')
  const containerRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null)

  const viewWidth = 720
  const padLeft = showAxis ? 30 : 6
  const padRight = 8
  const padTop = 12
  const padBottom = showAxis ? 22 : 6
  const innerW = viewWidth - padLeft - padRight
  const innerH = height - padTop - padBottom

  const points = useMemo(() => {
    if (!data.length) return []
    return data.map((point, index) => ({
      x: padLeft + (index / Math.max(1, data.length - 1)) * innerW,
      y: padTop + innerH - (Math.max(0, Math.min(max, point.value)) / max) * innerH,
      ...point
    }))
  }, [data, innerH, innerW, max, padLeft, padTop])

  if (!data.length) {
    return <div className="chart-empty" style={{ height }}>{emptyText}</div>
  }

  const line = smooth(points)
  const area = `${line} L ${points[points.length - 1].x} ${padTop + innerH} L ${points[0].x} ${padTop + innerH} Z`
  const last = points[points.length - 1]
  const grid = [0, 0.25, 0.5, 0.75, 1]

  const handleMove = (event: MouseEvent<HTMLDivElement>): void => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
    const index = Math.round(ratio * (data.length - 1))
    const point = points[index]
    if (!point) return
    setHover({
      index,
      x: (point.x / viewWidth) * 100,
      y: (point.y / height) * 100
    })
  }

  const active = hover ? data[hover.index] : null

  return (
    <div
      className="area-chart"
      ref={containerRef}
      onMouseMove={handleMove}
      onMouseLeave={() => setHover(null)}
      style={{ height }}
    >
      <svg viewBox={`0 0 ${viewWidth} ${height}`} preserveAspectRatio="none" style={{ height }}>
        <defs>
          <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.3" />
            <stop offset="0.7" stopColor={color} stopOpacity="0.06" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {showAxis && (
          <g className="chart-grid">
            {grid.map((step) => {
              const y = padTop + innerH * step
              return <line key={step} x1={padLeft} y1={y} x2={viewWidth - padRight} y2={y} />
            })}
          </g>
        )}
        {showAxis && (
          <g className="chart-axis">
            {[100, 50, 0].map((label, index) => (
              <text key={label} x={padLeft - 8} y={padTop + (innerH * index) / 2 + 3} textAnchor="end">
                {label}
              </text>
            ))}
          </g>
        )}

        <path d={area} fill={`url(#area-${id})`} />
        <path
          d={line}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={last.x} cy={last.y} r="3" fill={color} />
        <circle cx={last.x} cy={last.y} r="6" fill={color} opacity="0.18" />

        {hover && active && (
          <g>
            <line
              x1={(hover.x / 100) * viewWidth}
              y1={padTop}
              x2={(hover.x / 100) * viewWidth}
              y2={padTop + innerH}
              stroke="rgba(255,255,255,0.18)"
              strokeDasharray="3 3"
            />
            <circle cx={(hover.x / 100) * viewWidth} cy={(hover.y / 100) * height} r="4" fill={color} stroke="#08090d" strokeWidth="2" />
          </g>
        )}
      </svg>

      {hover && active && (
        <div className="chart-tooltip" style={{ left: `${hover.x}%`, top: `${hover.y}%` }}>
          <strong>{Math.round(active.value)}{unit}</strong>
          <span className="dim"> · {new Date(active.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      )}
    </div>
  )
}

/** ---------- Progress ring ---------- */

export function ProgressRing({
  progress,
  size = 116,
  stroke = 7,
  color = 'var(--amber)'
}: {
  progress: number
  size?: number
  stroke?: number
  color?: string
}) {
  const radius = (size - stroke) / 2
  const circumference = radius * 2 * Math.PI
  const offset = circumference - (Math.max(0, Math.min(100, progress)) / 100) * circumference
  return (
    <div className="install-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.5s cubic-bezier(0.22,1,0.36,1)' }}
        />
      </svg>
      <div className="value">
        {Math.round(progress)}%
        <span>complete</span>
      </div>
    </div>
  )
}
