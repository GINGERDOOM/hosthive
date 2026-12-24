import type { ServerStatus } from '@shared/types'

export function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value))
}

export function pct(value: number, total: number): number {
  if (!total) return 0
  return clamp(Math.round((value / total) * 100))
}

export function formatMB(mb: number): string {
  if (!mb || mb < 0) return '0 MB'
  if (mb >= 1024) return `${(mb / 1024).toFixed(mb >= 10240 ? 0 : 1)} GB`
  return `${Math.round(mb)} MB`
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds < 0) return '—'
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  if (m) return `${m}m`
  return `${Math.floor(seconds)}s`
}

export function relativeTime(timestamp: number): string {
  if (!timestamp) return 'never'
  const diff = Date.now() - timestamp
  const future = diff < 0
  const abs = Math.abs(diff)
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60_000, 'second'],
    [3_600_000, 'minute'],
    [86_400_000, 'hour'],
    [604_800_000, 'day'],
    [2_592_000_000, 'week'],
    [31_536_000_000, 'month'],
    [Infinity, 'year']
  ]
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  let divisor = 1000
  for (const [limit, unit] of units) {
    if (abs < limit) {
      return formatter.format((future ? 1 : -1) * Math.round(abs / divisor), unit)
    }
    divisor = limit
  }
  return 'a while ago'
}

export function shortRelative(timestamp: number): string {
  const diff = Math.max(0, Date.now() - timestamp)
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(timestamp).toLocaleDateString()
}

export function formatClock(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  })
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function statusLabel(status: ServerStatus): string {
  switch (status) {
    case 'online':
      return 'Online'
    case 'starting':
      return 'Starting'
    case 'stopping':
      return 'Stopping'
    case 'offline':
      return 'Offline'
    case 'crashed':
      return 'Crashed'
    case 'installing':
      return 'Installing'
    case 'updating':
      return 'Updating'
    default:
      return status
  }
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

export function titleCase(value: string): string {
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

const CRON_LABELS: Record<string, string> = {
  '0 * * * *': 'Every hour',
  '0 */6 * * *': 'Every 6 hours',
  '0 4 * * *': 'Daily at 04:00',
  '0 5 * * *': 'Daily at 05:00',
  '0 3 * * *': 'Daily at 03:00',
  '0 0 * * *': 'Daily at midnight',
  '*/30 * * * *': 'Every 30 minutes',
  '0 */2 * * *': 'Every 2 hours',
  '0 4 * * 0': 'Sundays at 04:00',
  '0 4 * * 1': 'Mondays at 04:00'
}

export function describeCron(expression: string): string {
  return CRON_LABELS[expression] ?? expression
}

export function nextCronHint(expression: string): string {
  const daily = /^(\d+)\s+(\d+)\s+\*\s+\*\s+\*$/.exec(expression)
  if (daily) {
    const date = new Date()
    date.setHours(Number(daily[2]), Number(daily[1]), 0, 0)
    if (date.getTime() < Date.now()) date.setDate(date.getDate() + 1)
    return `Next run ${relativeTime(date.getTime())}`
  }
  return 'Runs on schedule'
}

export function connectionString(host: string, port: number): string {
  return `${host}:${port}`
}

export function displayVersion(version: string): string {
  if (!version || version === 'public' || version === 'latest' || version === 'stable') return 'Latest release'
  return version
}

export function bytesFromMB(mb: number): string {
  return formatMB(mb)
}
