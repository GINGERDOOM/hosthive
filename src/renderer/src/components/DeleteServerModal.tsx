import { useEffect, useState } from 'react'
import { AlertTriangle, Trash2 } from 'lucide-react'
import type { ServerInstance } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { Button, Modal, Switch } from './ui'

export function DeleteServerModal({
  server,
  onClose,
  onDeleted
}: {
  server: ServerInstance | null
  onClose: () => void
  onDeleted: () => void
}) {
  const removeServer = useAppStore((state) => state.removeServer)
  const pushToast = useAppStore((state) => state.pushToast)
  const [deleteFiles, setDeleteFiles] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (server) setDeleteFiles(false)
  }, [server])

  const confirm = async (): Promise<void> => {
    if (!server) return
    setBusy(true)
    try {
      await removeServer(server.id, deleteFiles)
      pushToast('success', 'Server removed', deleteFiles ? 'Files and backups were deleted.' : 'Files were kept on disk.')
      onClose()
      onDeleted()
    } catch (err) {
      pushToast('error', 'Could not delete server', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={Boolean(server)}
      onClose={onClose}
      title={`Delete ${server?.name ?? 'server'}?`}
      description="This removes the server from HostHive. You can keep the files on disk if you want to come back later."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" onClick={() => void confirm()} loading={busy}>
            <Trash2 /> Delete server
          </Button>
        </>
      }
    >
      <div className="callout danger" style={{ marginBottom: 16 }}>
        <AlertTriangle />
        <div>
          The server will be stopped first. This action cannot be undone from inside HostHive.
        </div>
      </div>
      <div className="row-between">
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 550 }}>Also delete server files & backups</div>
          <div className="text-xs dim" style={{ marginTop: 2, maxWidth: 400, lineHeight: 1.5 }}>
            Permanently removes the world, configuration and backup archives. Leave this off to keep them in the
            HostHive data folder.
          </div>
        </div>
        <Switch checked={deleteFiles} onChange={setDeleteFiles} />
      </div>
    </Modal>
  )
}
