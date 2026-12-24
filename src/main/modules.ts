import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import type { GameModule } from '@shared/types'
import { bundledModulesDir, paths } from './paths'
import { logger } from './logger'

/**
 * Game modules are intentionally data-only: a manifest describes how to
 * download, configure and launch a server, plus how to read its console. No
 * arbitrary code from the community is executed, which keeps a dropped-in
 * module from becoming a remote code execution hole.
 */

const settingSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional(),
  type: z.enum(['string', 'number', 'boolean', 'select', 'password', 'textarea']),
  default: z.union([z.string(), z.number(), z.boolean()]),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
  unit: z.string().optional(),
  placeholder: z.string().optional(),
  advanced: z.boolean().optional(),
  file: z.string().optional(),
  section: z.string().optional()
})

const ruleSchema = z.object({
  pattern: z.string(),
  event: z.enum(['join', 'leave', 'chat', 'ready', 'error', 'info', 'playerlist']),
  nameGroup: z.number().optional(),
  messageGroup: z.number().optional(),
  label: z.string().optional()
})

const moduleSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,48}$/, 'id must be kebab-case'),
  name: z.string().min(1),
  shortName: z.string().optional(),
  tagline: z.string().min(1),
  description: z.string().min(1),
  developer: z.string().min(1),
  genres: z.array(z.string()).default([]),
  version: z.string().default('latest'),
  versions: z.array(z.string()).optional(),
  branches: z.array(z.string()).optional(),
  moduleVersion: z.string().default('1.0.0'),
  accent: z.object({ from: z.string(), to: z.string() }),
  art: z.enum(['blocks', 'forest', 'dust', 'factory', 'space', 'city', 'swamp', 'snow', 'island', 'arena', 'crimson', 'ocean']),
  defaultPort: z.number().int().min(1).max(65535),
  defaultQueryPort: z.number().int().min(1).max(65535).optional(),
  protocol: z.enum(['tcp', 'udp', 'both']),
  maxPlayers: z.number().int().min(1).max(1000),
  website: z.string().optional(),
  docsUrl: z.string().optional(),
  featured: z.boolean().optional(),
  official: z.boolean().optional(),
  install: z.object({
    type: z.enum(['steamcmd', 'minecraft', 'manual', 'none']),
    steamAppId: z.string().optional(),
    steamBranch: z.string().optional(),
    javaVersion: z.string().optional(),
    url: z.string().optional(),
    note: z.string().optional(),
    estimatedSizeMB: z.number().optional(),
    token: z.object({
      label: z.string(),
      helpUrl: z.string(),
      settingKey: z.string(),
      placeholder: z.string().optional()
    }).optional()
  }),
  start: z.object({
    command: z.string().optional().default(''),
    commands: z.record(z.string()).optional(),
    args: z.array(z.string()).default([]),
    useShell: z.boolean().optional()
  }),
  postInstall: z
    .object({
      command: z.string().optional().default(''),
      commands: z.record(z.string()).optional(),
      args: z.array(z.string()).default([]),
      timeoutMs: z.number().optional()
    })
    .optional(),
  stopCommand: z.string().default(''),
  stopMethod: z.enum(['stdin', 'signal']).optional(),
  configFormat: z.enum(['properties', 'ini', 'cfg', 'json']).optional(),
  readyPattern: z.string().optional(),
  crashPatterns: z.array(z.string()).optional(),
  settings: z.array(settingSchema).default([]),
  files: z.array(z.object({ path: z.string(), content: z.string(), preserve: z.boolean().optional() })).default([]),
  consoleRules: z.array(ruleSchema).default([]),
  playerQuery: z
    .object({
      command: z.string(),
      pattern: z.string(),
      nameGroup: z.number().optional(),
      countGroup: z.number().optional()
    })
    .optional(),
  supports: z
    .object({
      whitelist: z.boolean().optional(),
      bans: z.boolean().optional(),
      rcon: z.boolean().optional(),
      workshop: z.string().optional(),
      worldUpload: z.boolean().optional()
    })
    .default({})
})

let cache: GameModule[] | null = null
let loadErrors: { file: string; message: string }[] = []

function readModuleDir(dir: string, source: 'bundled' | 'community'): GameModule[] {
  if (!existsSync(dir)) return []
  const out: GameModule[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue
    const file = join(dir, entry.name, 'manifest.json')
    if (!existsSync(file)) continue
    try {
      const parsed = moduleSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
      // Validate regexes eagerly so a bad module cannot break the console at runtime.
      for (const rule of parsed.consoleRules) new RegExp(rule.pattern)
      if (parsed.readyPattern) new RegExp(parsed.readyPattern)
      for (const pattern of parsed.crashPatterns ?? []) new RegExp(pattern)
      if (parsed.playerQuery) new RegExp(parsed.playerQuery.pattern)
      if (parsed.install.type === 'steamcmd' && !/^\d{1,10}$/.test(parsed.install.steamAppId ?? '')) {
        throw new Error('steamcmd modules need a numeric install.steamAppId')
      }
      for (const template of parsed.files) {
        if (template.path.includes('..')) throw new Error(`unsafe file path: ${template.path}`)
      }
      out.push({ ...(parsed as unknown as GameModule), source } as GameModule)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      loadErrors.push({ file, message })
      logger.warn(`Skipping game module ${entry.name}: ${message}`)
    }
  }
  return out
}

export function loadModules(force = false): GameModule[] {
  if (cache && !force) return cache
  loadErrors = []
  const bundled = readModuleDir(bundledModulesDir(), 'bundled')
  const community = readModuleDir(paths.modules, 'community')

  // Community modules can override a bundled module by id (great for testing),
  // but only if they are valid.
  const byId = new Map<string, GameModule>()
  for (const mod of bundled) byId.set(mod.id, mod)
  for (const mod of community) byId.set(mod.id, mod)

  cache = [...byId.values()].sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1
    return a.name.localeCompare(b.name)
  })
  logger.info(`Loaded ${cache.length} game modules (${community.length} community)`)
  return cache
}

export function getModule(id: string): GameModule | undefined {
  return loadModules().find((mod) => mod.id === id)
}

export function moduleErrors(): { file: string; message: string }[] {
  loadModules()
  return loadErrors
}

export function resolveCommand(spec: { command: string; commands?: Record<string, string> }): string {
  const platform = process.platform
  return spec.commands?.[platform] ?? spec.command
}
