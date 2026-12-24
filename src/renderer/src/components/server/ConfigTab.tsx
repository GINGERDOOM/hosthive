import { useEffect, useMemo, useState } from 'react'
import { Check, FolderOpen, RotateCw, Save, Settings2 } from 'lucide-react'
import type { ServerInstance, SettingField } from '@shared/types'
import { useAppStore } from '../../store/useAppStore'
import { Button, Field, Switch } from '../ui'

export function ConfigTab({ server, onOpenFiles }: { server: ServerInstance; onOpenFiles: (path?: string) => void }) {
  const modules = useAppStore((state) => state.modules)
  const settings = useAppStore((state) => state.settings)
  const updateServer = useAppStore((state) => state.updateServer)
  const pushToast = useAppStore((state) => state.pushToast)
  const [values, setValues] = useState<Record<string, string | number | boolean>>({ ...server.settings })
  const [advanced, setAdvanced] = useState(settings.showAdvanced)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const module = modules.find((entry) => entry.id === server.gameId)

  useEffect(() => {
    setValues({ ...server.settings })
  }, [server.id])

  const grouped = useMemo(() => {
    const groups = new Map<string, SettingField[]>()
    for (const field of module?.settings ?? []) {
      const key = field.file ? field.file.replace(/\{serverName\}/g, server.name) : 'Command line'
      const list = groups.get(key) ?? []
      list.push(field)
      groups.set(key, list)
    }
    return [...groups.entries()]
  }, [module, server.name])

  const dirty = JSON.stringify(values) !== JSON.stringify(server.settings)

  const setValue = (key: string, value: string | number | boolean): void => {
    setValues((current) => ({ ...current, [key]: value }))
  }

  const save = async (): Promise<void> => {
    setError(null)
    for (const field of module?.settings ?? []) {
      const value = values[field.key]
      if (field.type === 'number') {
        const numeric = Number(value)
        if (!Number.isFinite(numeric)) {
          setError(`“${field.label}” needs a number.`)
          return
        }
        if (field.min !== undefined && numeric < field.min) {
          setError(`“${field.label}” must be at least ${field.min}.`)
          return
        }
        if (field.max !== undefined && numeric > field.max) {
          setError(`“${field.label}” must be at most ${field.max}.`)
          return
        }
      }
    }
    setSaving(true)
    try {
      const payload: Record<string, string | number | boolean> = {}
      for (const field of module?.settings ?? []) {
        const value = values[field.key]
        payload[field.key] = field.type === 'number' ? Number(value) : value
      }
      await updateServer(server.id, { settings: payload })
      const running = server.status === 'online' || server.status === 'starting'
      pushToast(
        'success',
        'Configuration saved',
        running ? 'Restart the server to apply the changes.' : 'The server will use these values next time it starts.'
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  if (!module) {
    return <div className="callout danger">The game module for this server is missing.</div>
  }

  if (!module.settings.length) {
    return (
      <div className="card">
        <div className="empty">
          <div className="empty-visual"><Settings2 size={28} /></div>
          <h3>No managed settings</h3>
          <p>
            {module.name} stores its configuration in game-specific files. HostHive leaves them untouched so mods and
            future updates keep working.
          </p>
          <div className="empty-actions">
            <Button variant="soft" onClick={() => onOpenFiles()}>
              <FolderOpen /> Browse files
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 15 }}>Server configuration</h2>
          <p className="text-xs muted" style={{ marginTop: 2 }}>
            Values are written to the files {module.name} reads on startup.
          </p>
        </div>
        <div className="row">
          <label className="check-line">
            <input type="checkbox" hidden checked={advanced} onChange={(event) => setAdvanced(event.target.checked)} />
            <span className="checkbox" data-checked={advanced}>{advanced && <Check size={11} />}</span>
            Show advanced
          </label>
          <Button variant="primary" onClick={() => void save()} loading={saving} disabled={!dirty}>
            <Save /> Save changes
          </Button>
        </div>
      </div>

      {error && (
        <div className="callout danger" style={{ marginBottom: 14 }}>
          <Settings2 />
          <div>{error}</div>
        </div>
      )}

      {dirty && (
        <div className="callout warn" style={{ marginBottom: 14 }}>
          <RotateCw />
          <div>You have unsaved changes. Saving while the server is running requires a restart to take effect.</div>
        </div>
      )}

      {grouped.map(([file, fields]) => {
        const visible = fields.filter((field) => advanced || !field.advanced)
        if (!visible.length) return null
        return (
          <section className="card" key={file} style={{ marginBottom: 14 }}>
            <div className="card-head">
              <div>
                <h3>{file === 'Command line' ? 'Launch arguments' : file}</h3>
                <p>{file === 'Command line' ? 'Applied through the start command' : 'Managed by HostHive'}</p>
              </div>
              {file !== 'Command line' && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => onOpenFiles(file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '')}
                >
                  <FolderOpen /> Browse
                </Button>
              )}
            </div>
            <div className="card-body">
              <div className="grid grid-2">
                {visible.map((field) => (
                  <SettingControl
                    key={field.key}
                    field={field}
                    value={values[field.key] ?? field.default}
                    onChange={(value) => setValue(field.key, value)}
                  />
                ))}
              </div>
            </div>
          </section>
        )
      })}

      <div className="callout info">
        <Settings2 />
        <div>
          <strong>Keep a copy.</strong> HostHive writes values into existing files and preserves comments and keys it
          doesn't manage. Daily backups are the easiest undo button.
        </div>
      </div>
    </>
  )
}

function SettingControl({
  field,
  value,
  onChange
}: {
  field: SettingField
  value: string | number | boolean
  onChange: (value: string | number | boolean) => void
}) {
  if (field.type === 'boolean') {
    return (
      <div className="field">
        <div className="switch-row" style={{ padding: '8px 0', borderBottom: 0 }}>
          <div className="switch-row-text">
            <span className="switch-row-title">{field.label}</span>
            {field.description && <span className="switch-row-desc">{field.description}</span>}
          </div>
          <Switch checked={Boolean(value)} onChange={onChange} />
        </div>
      </div>
    )
  }

  return (
    <Field label={field.label} help={field.description} hint={field.unit}>
      {field.type === 'select' ? (
        <select className="select" value={String(value)} onChange={(event) => onChange(event.target.value)}>
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : field.type === 'textarea' ? (
        <textarea className="textarea" value={String(value)} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input
          className="input"
          type={field.type === 'password' ? 'password' : field.type === 'number' ? 'number' : 'text'}
          value={String(value)}
          min={field.min}
          max={field.max}
          step={field.step}
          placeholder={field.placeholder}
          onChange={(event) =>
            onChange(field.type === 'number' ? Number(event.target.value) : event.target.value)
          }
        />
      )}
    </Field>
  )
}
