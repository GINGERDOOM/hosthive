import { useState } from 'react'
import { Archive, Clock, DatabaseBackup, HardDrive, RotateCcw, Trash2 } from 'lucide-react'
import type { ServerBackup, ServerInstance } from '@shared/types'
import { useAppStore } from '../../store/useAppStore'
import { api } from '../../lib/bridge'
import { formatDateTime, formatMB, shortRelative } from '../../lib/format'
import { Button, ConfirmDialog, EmptyState } from '../ui'

export function BackupsTab({ server }: { server: ServerInstance }) {
  const pushToast = useAppStore((state) => state.pushToast)
  const refreshServers = useAppStore((state) => state.refreshServers)
  const [busy, setBusy] = useState(false)
  const [restore, setRestore] = useState<ServerBackup | null>(null)
  const [remove, setRemove] = useState<ServerBackup | null>(null)
  const total = server.backups.reduce((sum, backup) => sum + backup.sizeMB, 0)

  const create = async (): Promise<void> => {
    setBusy(true)
    try {
      await api.backups.create(server.id, { name: 'Manual backup' })
      pushToast('success', 'Backup created', `${server.name} is safely snapshotted.`)
      await refreshServers()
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
      await api.backups.restore(server.id, restore.id)
      pushToast('success', 'Backup restored', 'Start the server to use the restored world.')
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
      await api.backups.remove(server.id, remove.id)
      pushToast('success', 'Backup deleted')
      await refreshServers()
    } catch (err) {
      pushToast('error', 'Could not delete backup', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      setRemove(null)
    }
  }

  return (
    <>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 15 }}>World backups</h2>
          <p className="text-xs muted" style={{ marginTop: 2 }}>
            {server.backups.length} snapshots · {formatMB(total)} · last 10 automatic backups are kept
          </p>
        </div>
        <Button variant="primary" onClick={() => void create()} loading={busy}>
          <Archive /> Back up now
        </Button>
      </div>

      <div className="card">
        {server.backups.length === 0 ? (
          <EmptyState
            icon={<DatabaseBackup size={30} />}
            title="No backups yet"
            description="Take a snapshot before installing mods, updating the game or letting friends loose. Restores take one click."
            actions={
              <Button variant="primary" onClick={() => void create()} loading={busy}>
                <Archive /> Create the first backup
              </Button>
            }
          />
        ) : (
          <div className="list-stack">
            {[...server.backups]
              .sort((a, b) => b.createdAt - a.createdAt)
              .map((backup) => (
                <div className="list-row" key={backup.id}>
                  <div className="activity-icon" data-kind="backup">
                    <Archive />
                  </div>
                  <div className="list-row-main">
                    <div className="list-row-title">
                      {backup.name}
                      {backup.automatic && <span className="badge badge-purple">Automatic</span>}
                    </div>
                    <div className="list-row-sub">
                      <Clock size={10} /> {formatDateTime(backup.createdAt)}
                      <span className="dot-sep" />
                      {formatMB(backup.sizeMB)}
                      <span className="dot-sep" />
                      {shortRelative(backup.createdAt)}
                    </div>
                  </div>
                  <div className="list-row-actions">
                    <Button size="xs" variant="soft" onClick={() => setRestore(backup)}>
                      <RotateCcw /> Restore
                    </Button>
                    <button className="icon-btn sm" onClick={() => setRemove(backup)} aria-label="Delete backup">
                      <Trash2 />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      <div className="grid grid-2" style={{ marginTop: 14 }}>
        <div className="callout info">
          <HardDrive />
          <div>
            <strong>What gets backed up?</strong> HostHive archives the world and config paths for this game module,
            not the server binaries. That keeps backups small and fast.
          </div>
        </div>
        <div className="callout">
          <DatabaseBackup />
          <div>
            <strong>Automatic backups</strong> run from the Schedule tab. You can change the time or add hourly
            snapshots there.
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(restore)}
        onClose={() => setRestore(null)}
        onConfirm={() => void doRestore()}
        title="Restore this backup?"
        message={
          <>
            The current world files will be overwritten with <strong>{restore?.name}</strong> from{' '}
            {restore ? formatDateTime(restore.createdAt) : ''}. The server will be stopped first.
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
        message={<>The zip file for “{remove?.name}” will be removed from disk. This cannot be undone.</>}
        confirmLabel="Delete backup"
        danger
        busy={busy}
      />
    </>
  )
}
