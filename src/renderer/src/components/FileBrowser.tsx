import { useEffect, useMemo, useState } from 'react'
import {
  ChevronRight,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X
} from 'lucide-react'
import type { ServerInstance } from '@shared/types'
import { api } from '../lib/bridge'
import { useAppStore } from '../store/useAppStore'
import { formatBytes, shortRelative } from '../lib/format'
import { Button, ConfirmDialog, Modal, StatusDot } from './ui'

interface Entry {
  name: string
  path: string
  dir: boolean
  size: number
  modified: number
}

export function FileBrowser({
  server,
  initialPath = '',
  height
}: {
  server: ServerInstance
  initialPath?: string
  height?: string
}) {
  const pushToast = useAppStore((state) => state.pushToast)
  const [path, setPath] = useState(initialPath)
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [content, setContent] = useState('')
  const [original, setOriginal] = useState('')
  const [fileError, setFileError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'file' | 'folder' | 'rename' | null>(null)
  const [dialogValue, setDialogValue] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const dirty = selected !== null && content !== original

  const refresh = async (target = path): Promise<void> => {
    setLoading(true)
    try {
      const list = await api.files.list(server.id, target)
      setEntries(list)
    } catch (err) {
      pushToast('error', 'Could not read folder', err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setPath(initialPath)
    setSelected(null)
    setContent('')
    setOriginal('')
    setFileError(null)
    void refresh(initialPath)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server.id, initialPath])

  useEffect(() => {
    if (!dirty) return
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, content, selected])

  const openDir = (next: string): void => {
    setPath(next)
    setSelected(null)
    setContent('')
    setOriginal('')
    setFileError(null)
    setSearch('')
    void refresh(next)
  }

  const openFile = async (entry: Entry): Promise<void> => {
    if (entry.dir) {
      openDir(entry.path)
      return
    }
    setSelected(entry.path)
    setFileError(null)
    try {
      const text = await api.files.read(server.id, entry.path)
      setContent(text)
      setOriginal(text)
    } catch (err) {
      setContent('')
      setOriginal('')
      setFileError(err instanceof Error ? err.message : String(err))
    }
  }

  const save = async (): Promise<void> => {
    if (!selected) return
    setSaving(true)
    try {
      await api.files.write(server.id, selected, content)
      setOriginal(content)
      pushToast('success', 'File saved', selected)
      await refresh()
    } catch (err) {
      pushToast('error', 'Could not save file', err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const create = async (): Promise<void> => {
    const name = dialogValue.trim()
    if (!name || !dialog) return
    const target = path ? `${path}/${name}` : name
    try {
      if (dialog === 'folder') await api.files.mkdir(server.id, target)
      else if (dialog === 'file') await api.files.write(server.id, target, '')
      else if (dialog === 'rename' && selected) {
        await api.files.rename(server.id, selected, target)
        setSelected(target)
      }
      setDialog(null)
      setDialogValue('')
      await refresh()
      pushToast('success', dialog === 'rename' ? 'Renamed' : 'Created', target)
    } catch (err) {
      pushToast('error', 'Could not create item', err instanceof Error ? err.message : String(err))
    }
  }

  const remove = async (): Promise<void> => {
    if (!deleteTarget) return
    try {
      await api.files.remove(server.id, deleteTarget)
      if (selected === deleteTarget) {
        setSelected(null)
        setContent('')
        setOriginal('')
      }
      setDeleteTarget(null)
      await refresh()
      pushToast('success', 'Deleted', deleteTarget)
    } catch (err) {
      pushToast('error', 'Could not delete', err instanceof Error ? err.message : String(err))
    }
  }

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return entries
    return entries.filter((entry) => entry.name.toLowerCase().includes(needle))
  }, [entries, search])

  const crumbs = path ? path.split('/').filter(Boolean) : []

  return (
    <div className="files-layout" style={height ? { height } : undefined}>
      <div className="file-sidebar">
        <div className="file-sidebar-head">
          <div className="input-wrap">
            <Search />
            <input className="input" placeholder="Find a file…" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <button className="icon-btn sm" onClick={() => void refresh()} title="Refresh" aria-label="Refresh">
            <RefreshCw />
          </button>
          <button
            className="icon-btn sm"
            onClick={() => {
              setDialog('file')
              setDialogValue('')
            }}
            title="New file"
            aria-label="New file"
          >
            <FilePlus />
          </button>
          <button
            className="icon-btn sm"
            onClick={() => {
              setDialog('folder')
              setDialogValue('')
            }}
            title="New folder"
            aria-label="New folder"
          >
            <FolderPlus />
          </button>
        </div>

        <div className="file-breadcrumb">
          <button onClick={() => openDir('')}>Server</button>
          {crumbs.map((crumb, index) => {
            const next = crumbs.slice(0, index + 1).join('/')
            return (
              <span key={next} className="row" style={{ gap: 4 }}>
                <ChevronRight size={10} />
                <button onClick={() => openDir(next)}>{crumb}</button>
              </span>
            )
          })}
        </div>

        <div className="file-list">
          {loading && <div className="file-empty"><RefreshCw className="spin" size={18} /> Loading…</div>}
          {!loading && filtered.length === 0 && (
            <div className="file-empty">
              <FolderOpen />
              {search ? 'No files match.' : 'This folder is empty.'}
            </div>
          )}
          {!loading && filtered.map((entry) => (
            <button
              key={entry.path}
              className={`file-row ${selected === entry.path ? 'active' : ''}`}
              onClick={() => void openFile(entry)}
              title={entry.name}
            >
              {entry.dir ? <Folder /> : <FileText />}
              <span className="truncate">{entry.name}</span>
              {!entry.dir && <span className="size">{formatBytes(entry.size)}</span>}
            </button>
          ))}
        </div>

        <div className="file-status">
          <StatusDot status={server.status} />
          <span>{server.name}</span>
          <span style={{ marginLeft: 'auto' }}>{entries.length} items</span>
        </div>
      </div>

      <div className="file-main">
        {selected ? (
          <>
            <div className="file-editor-head">
              <div className="file-editor-name">
                <FileText />
                <span className="truncate">{selected}</span>
                {dirty && <span className="badge badge-amber" style={{ height: 17, padding: '0 5px' }}>unsaved</span>}
              </div>
              <div className="spacer" />
              <Button size="xs" variant="primary" onClick={() => void save()} loading={saving} disabled={!dirty}>
                <Save /> Save
              </Button>
              <button
                className="icon-btn sm"
                title="Rename"
                onClick={() => {
                  setDialog('rename')
                  setDialogValue(selected.split('/').pop() ?? '')
                }}
              >
                <Pencil />
              </button>
              <button className="icon-btn sm" title="Delete" onClick={() => setDeleteTarget(selected)}>
                <Trash2 />
              </button>
              <button
                className="icon-btn sm"
                title="Close file"
                onClick={() => {
                  setSelected(null)
                  setContent('')
                  setOriginal('')
                }}
              >
                <X />
              </button>
            </div>

            {fileError ? (
              <div className="file-empty">
                <FileText />
                <div>{fileError}</div>
                <Button size="sm" onClick={() => setFileError(null)}>Close</Button>
              </div>
            ) : (
              <div className="file-editor-area">
                <textarea
                  spellCheck={false}
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  aria-label={`Editing ${selected}`}
                />
              </div>
            )}

            <div className="file-status">
              <span>{content.split('\n').length} lines</span>
              <span className="dot-sep" />
              <span>{formatBytes(new Blob([content]).size)}</span>
              <span style={{ marginLeft: 'auto' }}>Ctrl/⌘ + S to save</span>
            </div>
          </>
        ) : (
          <div className="file-empty">
            <div className="empty-visual" style={{ width: 62, height: 62, marginBottom: 4 }}>
              <FileText size={22} />
            </div>
            <h3 style={{ fontSize: 14, color: 'var(--text)' }}>Pick a file to edit</h3>
            <p style={{ maxWidth: 300, color: 'var(--muted-2)', fontSize: 11.5, lineHeight: 1.55 }}>
              HostHive edits text files up to 2 MB. You can also open the folder in your file manager and use your own editor.
            </p>
            <Button size="sm" variant="ghost" onClick={() => void api.system.showItemInFolder(server.installPath)}>
              <FolderOpen /> Open server folder
            </Button>
          </div>
        )}
      </div>

      <Modal
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog === 'folder' ? 'New folder' : dialog === 'rename' ? 'Rename file' : 'New file'}
        description={path ? `Inside /${path}` : 'At the server root'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
            <Button variant="primary" onClick={() => void create()} disabled={!dialogValue.trim()}>
              {dialog === 'rename' ? 'Rename' : 'Create'}
            </Button>
          </>
        }
      >
        <input
          className="input"
          autoFocus
          placeholder={dialog === 'folder' ? 'plugins' : 'server.properties'}
          value={dialogValue}
          onChange={(event) => setDialogValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void create()
          }}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
        title="Delete this item?"
        message={
          <>
            <strong>{deleteTarget}</strong> will be permanently deleted from the server folder. This cannot be undone.
          </>
        }
        confirmLabel="Delete"
        danger
      />
    </div>
  )
}
