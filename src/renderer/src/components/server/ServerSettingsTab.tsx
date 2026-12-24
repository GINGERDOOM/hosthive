import { useEffect, useState } from 'react'
import { FolderOpen, HardDrive, RefreshCw, Save, Server, Trash2, TriangleAlert } from 'lucide-react'
import type { ServerInstance } from '@shared/types'
import { useAppStore } from '../../store/useAppStore'
import { api } from '../../lib/bridge'
import { formatDate, formatMB } from '../../lib/format'
import { Button, ConfirmDialog, Field, Switch } from '../ui'
import { DeleteServerModal } from '../DeleteServerModal'

export function ServerSettingsTab({ server, onDeleted }: { server: ServerInstance; onDeleted: () => void }) {
  const updateServer = useAppStore((state) => state.updateServer)
  const installServer = useAppStore((state) => state.installServer)
  const pushToast = useAppStore((state) => state.pushToast)
  const [name, setName] = useState(server.name)
  const [port, setPort] = useState(String(server.port))
  const [queryPort, setQueryPort] = useState(server.queryPort ? String(server.queryPort) : '')
  const [maxPlayers, setMaxPlayers] = useState(String(server.maxPlayers))
  const [memoryMB, setMemoryMB] = useState(server.memoryMB)
  const [autoStart, setAutoStart] = useState(server.autoStart)
  const [autoRestart, setAutoRestart] = useState(server.autoRestart)
  const [extraArgs, setExtraArgs] = useState(server.extraArgs ?? '')
  const [notes, setNotes] = useState(server.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reinstall, setReinstall] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  useEffect(() => {
    setName(server.name)
    setPort(String(server.port))
    setQueryPort(server.queryPort ? String(server.queryPort) : '')
    setMaxPlayers(String(server.maxPlayers))
    setMemoryMB(server.memoryMB)
    setAutoStart(server.autoStart)
    setAutoRestart(server.autoRestart)
    setExtraArgs(server.extraArgs ?? '')
    setNotes(server.notes ?? '')
  }, [server.id, server.updatedAt])

  const save = async (): Promise<void> => {
    setError(null)
    const portNumber = Number(port)
    if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
      setError('Port must be between 1 and 65535.')
      return
    }
    if (name.trim().length < 2) {
      setError('Server name must be at least 2 characters.')
      return
    }
    setSaving(true)
    try {
      const portChanged = portNumber !== server.port
      const wasRunning = server.status === 'online' || server.status === 'starting'
      await updateServer(server.id, {
        name: name.trim(),
        port: portNumber,
        queryPort: queryPort ? Number(queryPort) : undefined,
        maxPlayers: Number(maxPlayers),
        memoryMB,
        autoStart,
        autoRestart,
        extraArgs,
        notes
      })
      pushToast(
        'success',
        'Server settings saved',
        portChanged && wasRunning ? 'Restart the server to bind to the new port.' : 'Changes are applied on next start.'
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 15 }}>Server settings</h2>
          <p className="text-xs muted" style={{ marginTop: 2 }}>Identity, ports, resources and the danger zone.</p>
        </div>
        <Button variant="primary" onClick={() => void save()} loading={saving}>
          <Save /> Save changes
        </Button>
      </div>

      {error && <div className="callout danger" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <section className="card">
          <div className="card-head">
            <div><h3>Identity</h3><p>How the server appears in HostHive</p></div>
            <Server size={15} className="muted" />
          </div>
          <div className="card-body col" style={{ gap: 14 }}>
            <Field label="Server name">
              <input className="input" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
            </Field>
            <div className="grid grid-2">
              <Field label="Game port" help="UDP/TCP depending on the game.">
                <input className="input input-mono" value={port} onChange={(event) => setPort(event.target.value.replace(/[^0-9]/g, ''))} />
              </Field>
              <Field label="Query port" hint="optional">
                <input className="input input-mono" value={queryPort} onChange={(event) => setQueryPort(event.target.value.replace(/[^0-9]/g, ''))} placeholder="Auto" />
              </Field>
            </div>
            <Field label="Notes" help="Only visible to you — useful for remembering mod packs or admin details.">
              <textarea className="textarea" style={{ minHeight: 80 }} value={notes} onChange={(event) => setNotes(event.target.value)} />
            </Field>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div><h3>Resources & behaviour</h3><p>Restart required for most changes</p></div>
            <HardDrive size={15} className="muted" />
          </div>
          <div className="card-body">
            <div className="grid grid-2" style={{ marginBottom: 12 }}>
              <Field label="Player slots">
                <input className="input" value={maxPlayers} onChange={(event) => setMaxPlayers(event.target.value.replace(/[^0-9]/g, ''))} />
              </Field>
              <Field label="Memory" hint={formatMB(memoryMB)}>
                <input
                  className="slider"
                  type="range"
                  min={1024}
                  max={32768}
                  step={512}
                  value={memoryMB}
                  style={{ ['--fill' as string]: `${((memoryMB - 1024) / (32768 - 1024)) * 100}%` }}
                  onChange={(event) => setMemoryMB(Number(event.target.value))}
                />
              </Field>
            </div>
            <div className="switch-row">
              <div className="switch-row-text">
                <span className="switch-row-title">Start on launch</span>
                <span className="switch-row-desc">Bring this server up when HostHive opens.</span>
              </div>
              <Switch checked={autoStart} onChange={setAutoStart} />
            </div>
            <div className="switch-row">
              <div className="switch-row-text">
                <span className="switch-row-title">Auto-restart</span>
                <span className="switch-row-desc">Retry up to five times if the process crashes.</span>
              </div>
              <Switch checked={autoRestart} onChange={setAutoRestart} />
            </div>
            <Field label="Extra launch arguments" help="Appended to the start command. Use with care.">
              <input
                className="input input-mono"
                value={extraArgs}
                onChange={(event) => setExtraArgs(event.target.value)}
                placeholder="--example flag"
              />
            </Field>
          </div>
        </section>
      </div>

      <section className="card" style={{ marginTop: 14 }}>
        <div className="card-head">
          <div><h3>Installation</h3><p>Files, updates and disk usage</p></div>
          <span className="badge">{formatMB(server.diskMB)}</span>
        </div>
        <div className="card-body">
          <dl className="info-list" style={{ marginBottom: 12 }}>
            <div className="info-row"><dt>Install folder</dt><dd className="mono text-xs" title={server.installPath}>{server.installPath}</dd></div>
            <div className="info-row"><dt>Installed</dt><dd>{server.installed ? 'Yes' : 'Not yet'}</dd></div>
            <div className="info-row"><dt>Created</dt><dd>{formatDate(server.createdAt)}</dd></div>
            <div className="info-row"><dt>Version</dt><dd className="mono">{server.version}</dd></div>
          </dl>
          <div className="row">
            <Button size="sm" onClick={() => void api.system.showItemInFolder(server.installPath)}>
              <FolderOpen /> Open folder
            </Button>
            <Button size="sm" variant="soft" onClick={() => setReinstall(true)}>
              <RefreshCw /> {server.installed ? 'Update server files' : 'Install files'}
            </Button>
          </div>
        </div>
      </section>

      <section className="card" style={{ marginTop: 14, borderColor: 'rgba(255,107,107,.24)' }}>
        <div className="card-head">
          <div><h3 style={{ color: 'var(--red)' }}>Danger zone</h3><p>Irreversible actions live here</p></div>
          <TriangleAlert size={16} style={{ color: 'var(--red)' }} />
        </div>
        <div className="card-body">
          <div className="row-between" style={{ gap: 20 }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 550 }}>Delete this server</div>
              <div className="text-xs dim" style={{ marginTop: 2, maxWidth: 520, lineHeight: 1.5 }}>
                Removes it from HostHive. You can choose whether the world and backups are deleted too.
              </div>
            </div>
            <Button variant="danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 /> Delete server
            </Button>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={reinstall}
        onClose={() => setReinstall(false)}
        onConfirm={async () => {
          setReinstall(false)
          try {
            await installServer(server.id)
            pushToast('success', 'Server files updated', 'Start the server when you are ready.')
          } catch {
            /* store toasts the error */
          }
        }}
        title={server.installed ? 'Update server files?' : 'Install server files?'}
        message={
          <>
            HostHive will download or verify the server files for <strong>{server.name}</strong>. Your world and configs
            are kept. If the server is running it will be stopped first.
          </>
        }
        confirmLabel={server.installed ? 'Update files' : 'Install files'}
      />

      <DeleteServerModal
        server={deleteOpen ? server : null}
        onClose={() => setDeleteOpen(false)}
        onDeleted={onDeleted}
      />
    </>
  )
}
