import { app } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'

/**
 * All persistent state lives under Electron's userData folder:
 *
 *   servers/        one folder per server (world, configs, binaries)
 *   backups/        one folder per server, zip archives
 *   modules/        community game modules (drop-in)
 *   tools/          steamcmd, bundled Java runtime
 *   logs/           app.log + per-server console logs
 *
 * HOSTHIVE_DATA_DIR lets developers and tests redirect everything.
 */
const dataRoot = process.env.HOSTHIVE_DATA_DIR
  ? resolve(process.env.HOSTHIVE_DATA_DIR)
  : join(app.getPath('userData'))

export const paths = {
  data: dataRoot,
  servers: join(dataRoot, 'servers'),
  backups: join(dataRoot, 'backups'),
  modules: join(dataRoot, 'modules'),
  tools: join(dataRoot, 'tools'),
  logs: join(dataRoot, 'logs'),
  java: join(dataRoot, 'tools', 'java'),
  steamcmd: join(dataRoot, 'tools', 'steamcmd'),
  storeFile: join(dataRoot, 'hosthive.json'),
  cacheFile: join(dataRoot, 'cache.json')
}

export function ensurePaths(): void {
  for (const dir of [paths.data, paths.servers, paths.backups, paths.modules, paths.tools, paths.logs]) {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  }
}

/** Bundled game modules live next to the app (dev: ./games, prod: resources/games). */
export function bundledModulesDir(): string {
  if (app.isPackaged) return join(process.resourcesPath, 'games')
  return resolve(app.getAppPath(), 'games')
}

export function isInside(parent: string, child: string): boolean {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** Resolve a user supplied relative path inside a server folder. */
export function safeJoin(root: string, relative: string): string {
  const target = resolve(root, relative)
  if (!isInside(root, target)) {
    throw new Error('That path is outside the server folder.')
  }
  return target
}

export function serverDir(id: string): string {
  if (!/^[a-z0-9_-]{3,64}$/i.test(id)) throw new Error('Invalid server id')
  return join(paths.servers, id)
}
