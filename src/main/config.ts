import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { GameModule, ServerInstance } from '@shared/types'
import { safeJoin } from './paths'
import { logger } from './logger'

/**
 * Declarative config rendering. Modules describe which setting lives in which
 * file; HostHive applies values without clobbering comments or unknown keys.
 */

export function sanitizeFileToken(value: string): string {
  return value
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64) || 'server'
}

export function templateValues(server: ServerInstance): Record<string, string> {
  const values: Record<string, string> = {}
  for (const [key, value] of Object.entries(server.settings ?? {})) {
    values[key] = String(value)
  }
  values.serverName = server.name
  values.serverNameSafe = sanitizeFileToken(server.name)
  values.port = String(server.port)
  values.maxPlayers = String(server.maxPlayers)
  values.memoryMB = String(server.memoryMB)
  values.version = server.version
  values.installPath = server.installPath
  return values
}

export function render(text: string, values: Record<string, string>, forPath = false): string {
  return text.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (match, key: string) => {
    if (key === 'serverName' && forPath) return sanitizeFileToken(values.serverName ?? 'server')
    return values[key] ?? match
  })
}

/** Args are filtered: unresolved placeholders become empty and are dropped. */
export function renderArgs(args: string[], server: ServerInstance): string[] {
  const values = templateValues(server)
  return args
    .map((arg) => {
      const boolKey = /^\{([a-zA-Z0-9_.-]+)\}$/.exec(arg)?.[1]
      if (boolKey && typeof server.settings[boolKey] === 'boolean') {
        return server.settings[boolKey] ? '1' : '0'
      }
      return render(arg, values)
    })
    .filter((arg) => arg !== '' && !/\{[a-zA-Z0-9_.-]+\}/.test(arg))
}

export function defaultSettings(module: GameModule): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  for (const field of module.settings) out[field.key] = field.default
  return out
}

export function writeInitialFiles(module: GameModule, server: ServerInstance): void {
  const values = templateValues(server)
  for (const template of module.files) {
    const relative = render(template.path, values, true)
    const target = safeJoin(server.installPath, relative)
    if (existsSync(target) && template.preserve !== false) continue
    try {
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, render(template.content, values, false), 'utf8')
    } catch (err) {
      logger.warn(`Could not write template ${relative}`, err)
    }
  }
}

function formatValue(value: string | number | boolean, format: GameModule['configFormat']): string {
  if (format === 'cfg') {
    if (typeof value === 'boolean') return value ? '1' : '0'
    if (typeof value === 'number') return String(value)
    return `"${String(value).replace(/"/g, '\\"')}"`
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}

function updateProperties(content: string, entries: [string, string][]): string {
  const lines = content.split(/\r?\n/)
  const seen = new Set<string>()
  const out = lines.map((line) => {
    const match = /^(\s*)([^#!\s][^=:]*?)\s*[=:]\s*(.*)$/.exec(line)
    if (!match) return line
    const key = match[2].trim()
    const entry = entries.find(([k]) => k === key)
    if (!entry) return line
    seen.add(key)
    return `${match[1]}${key}=${entry[1]}`
  })
  for (const [key, value] of entries) {
    if (!seen.has(key)) out.push(`${key}=${value}`)
  }
  return out.join('\n')
}

function updateIni(content: string, entries: [string, string][], section?: string): string {
  const lines = content.split(/\r?\n/)
  let current = ''
  let insertAt = lines.length
  let inTarget = !section
  const seen = new Set<string>()

  const out = lines.map((line, index) => {
    const sectionMatch = /^\s*\[([^\]]+)\]\s*$/.exec(line)
    if (sectionMatch) {
      current = sectionMatch[1]
      if (section && current === section) {
        inTarget = true
        insertAt = lines.length
      } else if (section) {
        inTarget = false
      }
      return line
    }
    if (!inTarget) return line
    const match = /^(\s*)([^=#;]+?)\s*=\s*(.*)$/.exec(line)
    if (!match) return line
    const key = match[2].trim()
    const entry = entries.find(([k]) => k === key)
    if (!entry) return line
    seen.add(key)
    insertAt = index + 1
    return `${match[1]}${key}=${entry[1]}`
  })

  const missing = entries.filter(([key]) => !seen.has(key)).map(([key, value]) => `${key}=${value}`)
  if (missing.length) {
    out.splice(insertAt, 0, ...missing)
  }
  return out.join('\n')
}

function updateCfg(content: string, entries: [string, string][]): string {
  const lines = content.split(/\r?\n/)
  const seen = new Set<string>()
  const out = lines.map((line) => {
    const match = /^(\s*)([A-Za-z0-9_.-]+)\s+(.+)$/.exec(line)
    if (!match || /^\/\//.test(line.trim())) return line
    const key = match[2]
    const entry = entries.find(([k]) => k.toLowerCase() === key.toLowerCase())
    if (!entry) return line
    seen.add(key.toLowerCase())
    return `${match[1]}${key} ${entry[1]}`
  })
  for (const [key, value] of entries) {
    if (!seen.has(key.toLowerCase())) out.push(`${key} ${value}`)
  }
  return out.join('\n')
}

/**
 * Apply module settings + core values (port, max players) to the files the
 * module points at. Called on create and whenever settings change.
 */
export function applyConfig(module: GameModule, server: ServerInstance): void {
  const groups = new Map<string, { section?: string; entries: [string, string][] }>()
  for (const field of module.settings) {
    if (!field.file) continue
    const value = server.settings[field.key] ?? field.default
    const file = render(field.file, templateValues(server), true)
    const group = groups.get(file) ?? { section: field.section, entries: [] }
    group.entries.push([field.key, formatValue(value, module.configFormat)])
    groups.set(file, group)
  }

  // Core values that must always match the server record.
  const portFile = module.settings.find((s) => s.file?.endsWith('server.properties'))?.file
  if (portFile) {
    const file = render(portFile, templateValues(server), true)
    const group = groups.get(file) ?? { entries: [] }
    group.entries.push(['server-port', String(server.port)])
    group.entries.push(['max-players', String(server.maxPlayers)])
    if (!group.entries.some(([k]) => k === 'motd') && server.motd) group.entries.push(['motd', server.motd])
    groups.set(file, group)
  }

  for (const [file, group] of groups) {
    try {
      const target = safeJoin(server.installPath, file)
      if (!existsSync(target)) {
        const template = module.files.find((f) => render(f.path, templateValues(server), true) === file)
        if (!template) {
          mkdirSync(dirname(target), { recursive: true })
          writeFileSync(target, '', 'utf8')
        }
      }
      const current = existsSync(target) ? readFileSync(target, 'utf8') : ''
      let next = current
      if (module.configFormat === 'cfg') next = updateCfg(current, group.entries)
      else if (module.configFormat === 'ini') next = updateIni(current, group.entries, group.section)
      else if (module.configFormat === 'json') {
        try {
          const parsed = current.trim() ? JSON.parse(current) : {}
          for (const [key, raw] of group.entries) {
            const field = module.settings.find((s) => s.key === key)
            if (!field) continue
            const value = server.settings[field.key] ?? field.default
            parsed[key] = value
          }
          next = JSON.stringify(parsed, null, 2) + '\n'
        } catch (err) {
          logger.warn(`Could not parse JSON config ${file}`, err)
          continue
        }
      } else next = updateProperties(current, group.entries)
      writeFileSync(target, next.endsWith('\n') ? next : next + '\n', 'utf8')
    } catch (err) {
      logger.warn(`Could not apply config to ${file}`, err)
    }
  }
}

/** A human-readable summary used by the Files tab and diagnostics. */
export function generateReadme(module: GameModule, server: ServerInstance): string {
  return `# ${server.name}

Hosted with HostHive — HOST. PLAY. SCALE.

- Game: ${module.name}
- Port: ${server.port}/${module.protocol}
- Slots: ${server.maxPlayers}
- Version: ${server.version}

## Start manually
\`\`\`
${module.start.command} ${module.start.args.join(' ')}
\`\`\`

## Notes
${module.install.note ?? 'No additional notes.'}

Keep this folder intact — HostHive manages it automatically.
`
}

export function serverReadmePath(server: ServerInstance): string {
  return join(server.installPath, 'HOSTHIVE.md')
}
