import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowDown,
  Download,
  Eraser,
  Search,
  Send,
  Terminal
} from 'lucide-react'
import clsx from 'clsx'
import type { LogLine, ServerInstance } from '@shared/types'
import { api } from '../lib/bridge'
import { useAppStore } from '../store/useAppStore'
import { formatClock } from '../lib/format'
import { StatusDot } from './ui'

const FILTERS = [
  { id: 'all', label: 'All output' },
  { id: 'errors', label: 'Errors' },
  { id: 'chat', label: 'Chat' },
  { id: 'system', label: 'System' }
] as const

type FilterId = (typeof FILTERS)[number]['id']

interface Props {
  server: ServerInstance
  lines: LogLine[]
  height?: number | string
  className?: string
  compact?: boolean
  onClear?: () => void
}

export function ConsoleView({ server, lines, height, className, compact, onClear }: Props) {
  const [filter, setFilter] = useState<FilterId>('all')
  const [query, setQuery] = useState('')
  const [autoScroll, setAutoScroll] = useState(true)
  const [input, setInput] = useState('')
  const [historyIndex, setHistoryIndex] = useState(-1)
  const bodyRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const commandHistory = useRef<string[]>([])
  const pushToast = useAppStore((state) => state.pushToast)
  const navigate = useNavigate()

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return lines.filter((line) => {
      if (filter === 'errors' && line.stream !== 'stderr' && !/error|exception|warn/i.test(line.text)) return false
      if (filter === 'chat' && line.stream !== 'chat') return false
      if (filter === 'system' && line.stream !== 'system' && line.stream !== 'command') return false
      if (needle && !line.text.toLowerCase().includes(needle)) return false
      return true
    })
  }, [lines, filter, query])

  useEffect(() => {
    if (!autoScroll) return
    const body = bodyRef.current
    if (body) body.scrollTop = body.scrollHeight
  }, [filtered, autoScroll])

  const send = async (): Promise<void> => {
    const command = input.trim()
    if (!command) return
    try {
      await api.servers.command(server.id, command)
      commandHistory.current = [command, ...commandHistory.current].slice(0, 50)
      setHistoryIndex(-1)
      setInput('')
      setAutoScroll(true)
    } catch (err) {
      pushToast('error', 'Command failed', err instanceof Error ? err.message : String(err))
    }
  }

  const exportLogs = (): void => {
    const content = lines
      .map((line) => `[${new Date(line.t).toISOString()}] [${line.stream}] ${line.text}`)
      .join('\n')
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${server.name.replace(/\s+/g, '-').toLowerCase()}-console.log`
    anchor.click()
    URL.revokeObjectURL(url)
    pushToast('success', 'Console exported', `${lines.length} lines written to a log file.`)
  }

  const clear = async (): Promise<void> => {
    try {
      await api.servers.clearLogs(server.id)
      onClear?.()
      pushToast('info', 'Console cleared')
    } catch (err) {
      pushToast('error', 'Could not clear console', err instanceof Error ? err.message : String(err))
    }
  }

  const online = server.status === 'online' || server.status === 'starting'

  return (
    <div
      className={clsx('console-shell', className)}
      style={height ? { height } : undefined}
      onClick={() => inputRef.current?.focus()}
    >
      <div className="console-bar">
        <div className="console-dots">
          <i />
          <i />
          <i />
        </div>
        <div className="console-title">
          <Terminal size={11} />
          <strong>{server.name.toLowerCase().replace(/\s+/g, '-')}</strong>
          <span>— live output</span>
          <StatusDot status={server.status} />
        </div>
        <div className="console-bar-actions">
          <div className="console-search" onClick={(event) => event.stopPropagation()}>
            <Search />
            <input
              placeholder="Filter output…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {!compact && (
            <select
              className="toolbar-select"
              style={{ height: 26, fontSize: 10, padding: '0 24px 0 7px', background: 'transparent', border: 0 }}
              value={filter}
              onChange={(event) => setFilter(event.target.value as FilterId)}
              onClick={(event) => event.stopPropagation()}
            >
              {FILTERS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          )}
          <button
            className={clsx('icon-btn', autoScroll && 'active')}
            title={autoScroll ? 'Auto-scroll on' : 'Auto-scroll off'}
            onClick={(event) => {
              event.stopPropagation()
              setAutoScroll((value) => !value)
            }}
          >
            <ArrowDown />
          </button>
          <button
            className="icon-btn"
            title="Export console"
            onClick={(event) => {
              event.stopPropagation()
              exportLogs()
            }}
          >
            <Download />
          </button>
          <button
            className="icon-btn"
            title="Clear console"
            onClick={(event) => {
              event.stopPropagation()
              void clear()
            }}
          >
            <Eraser />
          </button>
        </div>
      </div>

      <div
        className="console-body"
        ref={bodyRef}
        onScroll={(event) => {
          const element = event.currentTarget
          const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 30
          if (atBottom !== autoScroll) setAutoScroll(atBottom)
        }}
      >
        {filtered.length === 0 ? (
          <div className="console-empty">
            {lines.length === 0
              ? server.status === 'offline'
                ? 'Server is offline. Start it to see live output.'
                : 'Waiting for the first line of output…'
              : 'No lines match that filter.'}
          </div>
        ) : (
          filtered.map((line) => (
            <div className="log-line" key={line.id} data-stream={line.stream}>
              <span className="log-time">{formatClock(line.t)}</span>
              <span className="log-text">
                <Highlight text={line.text} query={query} />
              </span>
            </div>
          ))
        )}
      </div>

      {!autoScroll && (
        <button
          className="console-jump"
          onClick={(event) => {
            event.stopPropagation()
            setAutoScroll(true)
            const body = bodyRef.current
            if (body) body.scrollTop = body.scrollHeight
          }}
        >
          <ArrowDown size={11} /> Jump to latest
        </button>
      )}

      <div className="console-input-row" onClick={(event) => event.stopPropagation()}>
        <span className="console-prompt">›</span>
        <input
          ref={inputRef}
          className="console-input"
          placeholder={online ? `Type a command for ${server.name}…` : 'Start the server to send commands'}
          value={input}
          disabled={!online}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void send()
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              const next = Math.min(commandHistory.current.length - 1, historyIndex + 1)
              if (next >= 0) {
                setHistoryIndex(next)
                setInput(commandHistory.current[next])
              }
            }
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              const next = historyIndex - 1
              if (next < 0) {
                setHistoryIndex(-1)
                setInput('')
              } else {
                setHistoryIndex(next)
                setInput(commandHistory.current[next])
              }
            }
          }}
        />
        {server.status === 'online' ? (
          <button className="icon-btn sm" onClick={() => void send()} aria-label="Send command" title="Send command">
            <Send />
          </button>
        ) : (
          <button
            className="btn btn-xs btn-soft"
            onClick={() => navigate(`/servers/${server.id}`)}
            title="Open server"
          >
            Manage
          </button>
        )}
      </div>
    </div>
  )
}

function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim()
  if (!needle) return <>{text}</>
  const lower = text.toLowerCase()
  const target = needle.toLowerCase()
  const parts: ReactNode[] = []
  let cursor = 0
  let index = lower.indexOf(target)
  let key = 0
  while (index !== -1) {
    if (index > cursor) parts.push(text.slice(cursor, index))
    parts.push(<mark key={key++}>{text.slice(index, index + needle.length)}</mark>)
    cursor = index + needle.length
    index = lower.indexOf(target, cursor)
  }
  parts.push(text.slice(cursor))
  return <>{parts}</>
}
