import { useState } from 'react'
import { CalendarClock, Clock, Play, Plus, Power, RotateCw, Trash2 } from 'lucide-react'
import type { ServerInstance, ServerSchedule, ScheduleKind } from '@shared/types'
import { useAppStore } from '../../store/useAppStore'
import { api } from '../../lib/bridge'
import { describeCron, nextCronHint, shortRelative } from '../../lib/format'
import { Button, Field, Modal, Switch } from '../ui'

const PRESETS = [
  { label: 'Daily 04:00', cron: '0 4 * * *' },
  { label: 'Daily 05:00', cron: '0 5 * * *' },
  { label: 'Every 6 hours', cron: '0 */6 * * *' },
  { label: 'Every 30 min', cron: '*/30 * * * *' },
  { label: 'Sundays 04:00', cron: '0 4 * * 0' }
]

const KIND_LABELS: Record<ScheduleKind, string> = {
  restart: 'Restart server',
  backup: 'Create a backup',
  command: 'Run a console command',
  start: 'Start server',
  stop: 'Stop server'
}

const KIND_ICONS: Record<ScheduleKind, typeof RotateCw> = {
  restart: RotateCw,
  backup: CalendarClock,
  command: Play,
  start: Power,
  stop: Power
}

export function ScheduleTab({ server }: { server: ServerInstance }) {
  const refreshServers = useAppStore((state) => state.refreshServers)
  const updateServer = useAppStore((state) => state.updateServer)
  const pushToast = useAppStore((state) => state.pushToast)
  const [editor, setEditor] = useState<ServerSchedule | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const openNew = (kind: ScheduleKind = 'restart'): void => {
    setEditor({
      id: `sch_${Date.now().toString(36)}`,
      kind,
      cron: kind === 'backup' ? '0 4 * * *' : '0 5 * * *',
      enabled: true
    })
    setIsNew(true)
    setError(null)
  }

  const save = async (): Promise<void> => {
    if (!editor) return
    setError(null)
    if (editor.kind === 'command' && !editor.command?.trim()) {
      setError('Enter the console command to run.')
      return
    }
    setBusy('save')
    try {
      await api.schedules.upsert(server.id, editor)
      await refreshServers()
      setEditor(null)
      pushToast('success', isNew ? 'Schedule added' : 'Schedule updated', describeCron(editor.cron))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const toggle = async (schedule: ServerSchedule): Promise<void> => {
    setBusy(schedule.id)
    try {
      await api.schedules.upsert(server.id, { ...schedule, enabled: !schedule.enabled })
      await refreshServers()
    } catch (err) {
      pushToast('error', 'Could not update schedule', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (schedule: ServerSchedule): Promise<void> => {
    setBusy(schedule.id)
    try {
      await api.schedules.remove(server.id, schedule.id)
      await refreshServers()
      pushToast('success', 'Schedule removed')
    } catch (err) {
      pushToast('error', 'Could not remove schedule', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const runNow = async (schedule: ServerSchedule): Promise<void> => {
    setBusy(schedule.id)
    try {
      await api.schedules.runNow(server.id, schedule.id)
      pushToast('success', 'Schedule ran now', describeCron(schedule.cron))
      await refreshServers()
    } catch (err) {
      pushToast('error', 'Schedule failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 15 }}>Automation</h2>
          <p className="text-xs muted" style={{ marginTop: 2 }}>
            Restarts, backups and commands on a cron schedule — even while HostHive is in the background.
          </p>
        </div>
        <div className="row">
          <Button variant="soft" onClick={() => openNew('backup')}>
            <CalendarClock /> Add backup job
          </Button>
          <Button variant="primary" onClick={() => openNew('restart')}>
            <Plus /> New schedule
          </Button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="settings-row" style={{ padding: '14px 18px' }}>
          <div className="settings-row-text">
            <div className="settings-row-title">Auto-restart on crash</div>
            <div className="settings-row-desc">
              If the process exits unexpectedly, HostHive retries up to five times with a short backoff.
            </div>
          </div>
          <Switch
            checked={server.autoRestart}
            onChange={(next) => void updateServer(server.id, { autoRestart: next })}
          />
        </div>
      </div>

      <div className="card">
        {server.schedules.length === 0 ? (
          <div className="empty">
            <div className="empty-visual">
              <CalendarClock size={28} />
            </div>
            <h3>Nothing scheduled yet</h3>
            <p>Most people start with a daily 04:00 backup and a 05:00 restart. Both take seconds to set up.</p>
            <div className="empty-actions">
              <Button variant="primary" onClick={() => openNew('backup')}>
                <Plus /> Add a daily backup
              </Button>
              <Button variant="ghost" onClick={() => openNew('restart')}>
                <RotateCw /> Add a restart
              </Button>
            </div>
          </div>
        ) : (
          <div className="list-stack">
            {server.schedules.map((schedule) => {
              const Icon = KIND_ICONS[schedule.kind]
              return (
                <div className="list-row" key={schedule.id}>
                  <div className="activity-icon" data-kind={schedule.kind === 'backup' ? 'backup' : 'schedule'}>
                    <Icon />
                  </div>
                  <div className="list-row-main">
                    <div className="list-row-title">
                      {KIND_LABELS[schedule.kind]}
                      {!schedule.enabled && <span className="badge">Paused</span>}
                    </div>
                    <div className="list-row-sub">
                      <Clock size={10} /> {describeCron(schedule.cron)}
                      <span className="dot-sep" />
                      {schedule.enabled ? nextCronHint(schedule.cron) : 'Paused'}
                      {schedule.lastRunAt && (
                        <>
                          <span className="dot-sep" />
                          Last run {shortRelative(schedule.lastRunAt)}
                        </>
                      )}
                      {schedule.command && (
                        <>
                          <span className="dot-sep" />
                          <span className="mono">{schedule.command}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="list-row-actions">
                    <Button size="xs" variant="ghost" onClick={() => void runNow(schedule)} loading={busy === schedule.id}>
                      <Play /> Run now
                    </Button>
                    <Switch checked={schedule.enabled} onChange={() => void toggle(schedule)} />
                    <button
                      className="icon-btn sm"
                      onClick={() => {
                        setEditor({ ...schedule })
                        setIsNew(false)
                        setError(null)
                      }}
                      aria-label="Edit schedule"
                    >
                      <CalendarClock />
                    </button>
                    <button className="icon-btn sm" onClick={() => void remove(schedule)} aria-label="Delete schedule">
                      <Trash2 />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="callout info" style={{ marginTop: 14 }}>
        <CalendarClock />
        <div>
          Schedules use the computer's local timezone. If HostHive is closed entirely, jobs do not run — keep it in the
          tray if you want 24/7 automation.
        </div>
      </div>

      <Modal
        open={Boolean(editor)}
        onClose={() => setEditor(null)}
        title={isNew ? 'New schedule' : 'Edit schedule'}
        description={`Automate ${server.name}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditor(null)}>Cancel</Button>
            <Button variant="primary" onClick={() => void save()} loading={busy === 'save'}>
              {isNew ? 'Add schedule' : 'Save schedule'}
            </Button>
          </>
        }
      >
        {editor && (
          <div className="col" style={{ gap: 16 }}>
            <Field label="What should happen?">
              <select
                className="select"
                value={editor.kind}
                onChange={(event) => setEditor({ ...editor, kind: event.target.value as ScheduleKind })}
              >
                {(Object.keys(KIND_LABELS) as ScheduleKind[]).map((kind) => (
                  <option key={kind} value={kind}>
                    {KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
            </Field>

            {editor.kind === 'command' && (
              <Field label="Console command" help="Sent exactly as typed. Do not include a leading slash.">
                <input
                  className="input input-mono"
                  value={editor.command ?? ''}
                  placeholder="say Server restarting in 5 minutes"
                  onChange={(event) => setEditor({ ...editor, command: event.target.value })}
                />
              </Field>
            )}

            <Field label="Schedule" hint="Cron expression">
              <input
                className="input input-mono"
                value={editor.cron}
                onChange={(event) => setEditor({ ...editor, cron: event.target.value })}
                placeholder="0 4 * * *"
              />
            </Field>

            <div className="cron-presets">
              {PRESETS.map((preset) => (
                <button key={preset.cron} onClick={() => setEditor({ ...editor, cron: preset.cron })}>
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="callout">
              <CalendarClock />
              <div>
                <strong>{describeCron(editor.cron)}</strong>
                <div style={{ marginTop: 2 }}>{nextCronHint(editor.cron)}</div>
              </div>
            </div>

            <div className="row-between">
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 550 }}>Enabled</div>
                <div className="text-xs dim">Pause it any time without deleting it.</div>
              </div>
              <Switch checked={editor.enabled} onChange={(next) => setEditor({ ...editor, enabled: next })} />
            </div>

            {error && <div className="callout danger">{error}</div>}
          </div>
        )}
      </Modal>
    </>
  )
}
