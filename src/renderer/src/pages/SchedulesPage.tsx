import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, Clock, Play, Plus, Power, RotateCw, Server, Trash2 } from 'lucide-react'
import type { ScheduleKind } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'
import { describeCron, nextCronHint, shortRelative } from '../lib/format'
import { Button, EmptyState, Field, Modal, Switch } from '../components/ui'

const PRESETS = [
  ['Daily 04:00', '0 4 * * *'],
  ['Daily 05:00', '0 5 * * *'],
  ['Every 6 hours', '0 */6 * * *'],
  ['Sundays 04:00', '0 4 * * 0']
]

const KIND_LABELS: Record<ScheduleKind, string> = {
  restart: 'Restart',
  backup: 'Backup',
  command: 'Command',
  start: 'Start',
  stop: 'Stop'
}

export function SchedulesPage() {
  const servers = useAppStore((state) => state.servers)
  const refreshServers = useAppStore((state) => state.refreshServers)
  const pushToast = useAppStore((state) => state.pushToast)
  const [busy, setBusy] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [serverId, setServerId] = useState(servers[0]?.id ?? '')
  const [kind, setKind] = useState<ScheduleKind>('backup')
  const [cron, setCron] = useState('0 4 * * *')

  const all = useMemo(
    () =>
      servers.flatMap((server) =>
        server.schedules.map((schedule) => ({ server, schedule }))
      ),
    [servers]
  )

  const enabled = all.filter((entry) => entry.schedule.enabled).length
  const backups = all.filter((entry) => entry.schedule.kind === 'backup').length

  const toggle = async (entry: (typeof all)[number]): Promise<void> => {
    setBusy(entry.schedule.id)
    try {
      await api.schedules.upsert(entry.server.id, { ...entry.schedule, enabled: !entry.schedule.enabled })
      await refreshServers()
    } catch (err) {
      pushToast('error', 'Could not update schedule', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const run = async (entry: (typeof all)[number]): Promise<void> => {
    setBusy(entry.schedule.id)
    try {
      await api.schedules.runNow(entry.server.id, entry.schedule.id)
      pushToast('success', 'Job ran', `${entry.server.name} · ${KIND_LABELS[entry.schedule.kind]}`)
      await refreshServers()
    } catch (err) {
      pushToast('error', 'Job failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (entry: (typeof all)[number]): Promise<void> => {
    setBusy(entry.schedule.id)
    try {
      await api.schedules.remove(entry.server.id, entry.schedule.id)
      await refreshServers()
      pushToast('success', 'Schedule removed')
    } catch (err) {
      pushToast('error', 'Could not remove schedule', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const add = async (): Promise<void> => {
    if (!serverId) return
    setBusy('new')
    try {
      await api.schedules.upsert(serverId, {
        id: `sch_${Date.now().toString(36)}`,
        kind,
        cron,
        enabled: true
      })
      await refreshServers()
      setAddOpen(false)
      pushToast('success', 'Schedule added', describeCron(cron))
    } catch (err) {
      pushToast('error', 'Could not add schedule', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="page">
      <div className="metric-mini-grid">
        <div className="metric-mini">
          <div className="metric-mini-label"><CalendarClock /> Jobs</div>
          <div className="metric-mini-value">{all.length}</div>
          <div className="metric-mini-sub">Across every server</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label"><Power /> Active</div>
          <div className="metric-mini-value">{enabled}</div>
          <div className="metric-mini-sub">{all.length - enabled} paused</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label"><RotateCw /> Backups</div>
          <div className="metric-mini-value">{backups}</div>
          <div className="metric-mini-sub">Scheduled snapshots</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label"><Server /> Covered</div>
          <div className="metric-mini-value">{new Set(all.map((entry) => entry.server.id)).size}</div>
          <div className="metric-mini-sub">Servers with automation</div>
        </div>
      </div>

      <div className="page-head" style={{ marginTop: 20 }}>
        <div>
          <h2>Automation</h2>
          <p>HostHive keeps running them while it sits in the tray.</p>
        </div>
        <Button variant="primary" onClick={() => setAddOpen(true)} disabled={!servers.length}>
          <Plus /> New schedule
        </Button>
      </div>

      <div className="card">
        {all.length === 0 ? (
          <EmptyState
            icon={<CalendarClock size={30} />}
            title="Nothing on a timer yet"
            description="Schedule a nightly backup, a 5 AM restart or a command that announces maintenance. Cron syntax is optional — presets cover the usual routines."
            actions={
              servers.length ? (
                <Button variant="primary" onClick={() => setAddOpen(true)}>
                  <Plus /> Add a daily backup
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="list-stack">
            {all.map((entry) => (
              <div className="list-row" key={`${entry.server.id}-${entry.schedule.id}`}>
                <div className="activity-icon" data-kind={entry.schedule.kind === 'backup' ? 'backup' : 'schedule'}>
                  <CalendarClock />
                </div>
                <div className="list-row-main">
                  <div className="list-row-title">
                    {KIND_LABELS[entry.schedule.kind]} · {entry.server.name}
                    {!entry.schedule.enabled && <span className="badge">Paused</span>}
                  </div>
                  <div className="list-row-sub">
                    <Clock size={10} /> {describeCron(entry.schedule.cron)}
                    <span className="dot-sep" />
                    {nextCronHint(entry.schedule.cron)}
                    {entry.schedule.lastRunAt && (
                      <>
                        <span className="dot-sep" />
                        Last run {shortRelative(entry.schedule.lastRunAt)}
                      </>
                    )}
                  </div>
                </div>
                <div className="list-row-actions">
                  <Link to={`/servers/${entry.server.id}?tab=schedule`} className="btn btn-xs btn-ghost">Edit</Link>
                  <Button size="xs" variant="ghost" onClick={() => void run(entry)} loading={busy === entry.schedule.id}>
                    <Play /> Run
                  </Button>
                  <Switch checked={entry.schedule.enabled} onChange={() => void toggle(entry)} />
                  <button className="icon-btn sm" onClick={() => void remove(entry)} aria-label="Delete schedule">
                    <Trash2 />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="callout info" style={{ marginTop: 14 }}>
        <CalendarClock />
        <div>
          Schedules run in your local timezone. The app needs to be running — closing the window keeps it in the tray,
          choosing Quit stops all servers and jobs.
        </div>
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="New schedule"
        description="Pick a server and a routine. Fine-tune it on the server's Schedule tab."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => void add()} loading={busy === 'new'} disabled={!serverId}>
              Add schedule
            </Button>
          </>
        }
      >
        <div className="col" style={{ gap: 15 }}>
          <Field label="Server">
            <select className="select" value={serverId} onChange={(event) => setServerId(event.target.value)}>
              {servers.map((server) => (
                <option key={server.id} value={server.id}>{server.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Action">
            <select className="select" value={kind} onChange={(event) => setKind(event.target.value as ScheduleKind)}>
              <option value="backup">Create a backup</option>
              <option value="restart">Restart server</option>
              <option value="start">Start server</option>
              <option value="stop">Stop server</option>
            </select>
          </Field>
          <Field label="When" hint="Cron expression">
            <input className="input input-mono" value={cron} onChange={(event) => setCron(event.target.value)} />
          </Field>
          <div className="cron-presets">
            {PRESETS.map(([label, value]) => (
              <button key={value} onClick={() => setCron(value)}>{label}</button>
            ))}
          </div>
          <div className="callout">
            <Clock />
            <div><strong>{describeCron(cron)}</strong><div>{nextCronHint(cron)}</div></div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
