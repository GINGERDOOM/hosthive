import { useMemo, useState } from 'react'
import { Archive, DatabaseBackup, HardDrive, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { ServerBackup } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'
import { formatDateTime, formatMB, shortRelative } from '../lib/format'
import { Button, ConfirmDialog, EmptyState } from '../components/ui'

interface Row {
  serverId: string
  serverName: string
  backup: ServerBackup
}

export function BackupsPage() {
  const servers = useAppStore((state) => state.servers)
  const refreshServers = useAppStore((state) => state.refreshServers)
  const pushToast = useAppStore((state) => state.pushToast)
  const [serverId, setServerId] = useState(servers[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [restore, setRestore] = useState<Row | null>(null)
  const [remove, setRemove] = useState<Row | null>(null)

  const rows = useMemo(
    () =>
      servers
        .flatMap((server) =>
          server.backups.map((backup) => ({ serverId: server.id, serverName: server.name, backup }))
        )
        .sort((a, b) => b.backup.createdAt - a.backup.createdAt),
    [servers]
  )

  const totalMB = rows.reduce((sum, row) => sum + row.backup.sizeMB, 0)
  const latest = rows[0]
  const automatic = rows.filter((row) => row.backup.automatic).length

  const create = async (): Promise<void> => {
    if (!serverId) return
    setBusy(true)
    try {
      await api.backups.create(serverId, { name: 'Manual backup' })
      await refreshServers()
      pushToast('success', 'Backup created', 'Your world is safely snapshotted.')
    } catch (err) {
      pushToast('error', 'Backup failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const doRestore = async (): Promise<void> => {
    if (!restore) return
    setBusy(true)
    try {
      await api.backups.restore(restore.serverId, restore.backup.id)
      pushToast('success', 'Backup restored', 'Start the server to use it.')
      await refreshServers()
    } catch (err) {
      pushToast('error', 'Restore failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      setRestore(null)
    }
  }

  const doRemove = async (): Promise<void> => {
    if (!remove) return
    setBusy(true)
    try {
      await api.backups.remove(remove.serverId, remove.backup.id)
      await refreshServers()
      pushToast('success', 'Backup deleted')
    } catch (err) {
      pushToast('error', 'Could not delete backup', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      setRemove(null)
    }
  }

  return (
    <div className="page">
      <div className="metric-mini-grid">
        <div className="metric-mini">
          <div className="metric-mini-label"><Archive /> Snapshots</div>
          <div className="metric-mini-value">{rows.length}</div>
          <div className="metric-mini-sub">{automatic} automatic</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label"><HardDrive /> Storage</div>
          <div className="metric-mini-value">{formatMB(totalMB)}</div>
          <div className="metric-mini-sub">Across all servers</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label"><DatabaseBackup /> Latest</div>
          <div className="metric-mini-value" style={{ fontSize: 15 }}>{latest ? shortRelative(latest.backup.createdAt) : '—'}</div>
          <div className="metric-mini-sub">{latest?.serverName ?? 'No backups yet'}</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label"><RotateCcw /> Automatic</div>
          <div className="metric-mini-value">{automatic}</div>
          <div className="metric-mini-sub">Nightly snapshots</div>
        </div>
      </div>

      <div className="page-head" style={{ marginTop: 20 }}>
        <div>
          <h2>Backups</h2>
          <p>Every world, safe and one click from restored.</p>
        </div>
        <div className="row">
          <select className="toolbar-select" value={serverId} onChange={(event) => setServerId(event.target.value)}>
            {servers.map((server) => (
              <option key={server.id} value={server.id}>{server.name}</option>
            ))}
          </select>
          <Button variant="primary" onClick={() => void create()} loading={busy} disabled={!servers.length}>
            <Plus /> Back up now
          </Button>
        </div>
      </div>

      <div className="card">
        {rows.length === 0 ? (
          <EmptyState
            icon={<Archive size={30} />}
            title="No snapshots yet"
            description="Backups capture the world and configs, not the game binaries. They are the fastest way back after a bad mod or a creeper in the storage room."
            actions={
              servers.length ? (
                <Button variant="primary" onClick={() => void create()} loading={busy}>
                  <Archive /> Create a backup
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Backup</th>
                  <th>Server</th>
                  <th>Created</th>
                  <th>Size</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.serverId}-${row.backup.id}`}>
                    <td>
                      <div className="row" style={{ gap: 9 }}>
                        <div className="activity-icon" data-kind="backup" style={{ width: 26, height: 26 }}>
                          <Archive size={12} />
                        </div>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 550 }}>{row.backup.name}</div>
                          <div className="text-xs dim">
                            {row.backup.automatic ? 'Automatic' : 'Manual'} · {formatDateTime(row.backup.createdAt)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{row.serverName}</td>
                    <td className="text-sm muted">{shortRelative(row.backup.createdAt)}</td>
                    <td className="mono text-sm">{formatMB(row.backup.sizeMB)}</td>
                    <td className="actions">
                      <Button size="xs" variant="soft" onClick={() => setRestore(row)}>
                        <RotateCcw /> Restore
                      </Button>
                      <button className="icon-btn sm" style={{ marginLeft: 4 }} onClick={() => setRemove(row)} aria-label="Delete backup">
                        <Trash2 />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-2" style={{ marginTop: 14 }}>
        <div className="callout info">
          <DatabaseBackup />
          <div><strong>Ten automatic backups</strong> are kept per server. Manual backups stay until you delete them.</div>
        </div>
        <div className="callout">
          <HardDrive />
          <div><strong>Backups live outside the server folder</strong>, so reinstalling or updating server files never touches them.</div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(restore)}
        onClose={() => setRestore(null)}
        onConfirm={() => void doRestore()}
        title="Restore this snapshot?"
        message={
          <>
            <strong>{restore?.backup.name}</strong> from {restore ? formatDateTime(restore.backup.createdAt) : ''} will
            overwrite the current world files on {restore?.serverName}. The server will be stopped first.
          </>
        }
        confirmLabel="Restore backup"
        busy={busy}
      />
      <ConfirmDialog
        open={Boolean(remove)}
        onClose={() => setRemove(null)}
        onConfirm={() => void doRemove()}
        title="Delete this backup?"
        message={<>The archive “{remove?.backup.name}” will be deleted from disk. This cannot be undone.</>}
        confirmLabel="Delete backup"
        danger
        busy={busy}
      />
    </div>
  )
}
