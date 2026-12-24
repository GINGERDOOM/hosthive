import { createWriteStream, existsSync, mkdirSync, rmSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import archiver from 'archiver'
import extract from 'extract-zip'
import type { GameModule, ServerBackup, ServerInstance } from '@shared/types'
import { paths } from './paths'
import { logger } from './logger'

export function backupFolder(serverId: string): string {
  return join(paths.backups, serverId)
}

function slug(value: string): string {
  return value.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40) || 'server'
}

export function backupFileName(server: ServerInstance, date = new Date()): string {
  const stamp = date.toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19)
  return `${slug(server.name)}_${stamp}.zip`
}

/** Build a zip of the world (or the whole folder when the module has no map). */
export async function createArchive(
  server: ServerInstance,
  module: GameModule | undefined,
  name: string
): Promise<ServerBackup> {
  const folder = backupFolder(server.id)
  mkdirSync(folder, { recursive: true })
  const fileName = backupFileName(server)
  const target = join(folder, fileName)

  await new Promise<void>((resolve, reject) => {
    const output = createWriteStream(target)
    const archive = archiver('zip', { zlib: { level: 6 } })
    output.on('close', () => resolve())
    output.on('error', reject)
    archive.on('error', reject)
    archive.on('warning', (err) => {
      // Missing files during a live save are normal; don't fail the backup.
      logger.warn('Backup warning', err)
    })
    archive.pipe(output)

    const included: string[] = []
    for (const relative of module?.backupPaths?.length ? module.backupPaths : []) {
      const absolute = join(server.installPath, relative)
      if (!existsSync(absolute)) continue
      included.push(relative)
      try {
        if (statSync(absolute).isDirectory()) archive.directory(absolute, relative)
        else archive.file(absolute, { name: relative })
      } catch (err) {
        logger.warn(`Skipping ${relative} in backup`, err)
      }
    }

    if (!included.length) {
      archive.glob('**/*', {
        cwd: server.installPath,
        dot: true,
        ignore: ['.hosthive/**', 'start.bat', 'start.sh', 'HOSTHIVE.md', '*.log', 'logs/**']
      })
    }

    archive.finalize().catch(reject)
  })

  const sizeMB = Math.round((statSync(target).size / 1024 / 1024) * 10) / 10
  const backup: ServerBackup = {
    id: `bkp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name,
    createdAt: Date.now(),
    sizeMB,
    fileName,
    automatic: name.toLowerCase().includes('automatic')
  }
  logger.info(`Backup created for ${server.name}: ${fileName} (${sizeMB} MB)`)
  return backup
}

export async function restoreArchive(server: ServerInstance, backup: ServerBackup): Promise<void> {
  const file = join(backupFolder(server.id), backup.fileName)
  if (!existsSync(file)) throw new Error('That backup file is no longer on disk.')
  mkdirSync(server.installPath, { recursive: true })
  await extract(file, { dir: server.installPath })
  logger.info(`Restored ${server.name} from ${backup.fileName}`)
}

export function deleteArchive(serverId: string, backup: ServerBackup): void {
  const file = join(backupFolder(serverId), backup.fileName)
  try {
    if (existsSync(file)) unlinkSync(file)
  } catch (err) {
    logger.warn('Could not delete backup file', err)
  }
}

export function pruneBackups(server: ServerInstance, keep = 10): ServerBackup[] {
  const automatic = server.backups.filter((backup) => backup.automatic).sort((a, b) => b.createdAt - a.createdAt)
  const remove = automatic.slice(keep)
  for (const backup of remove) deleteArchive(server.id, backup)
  return server.backups.filter((backup) => !remove.some((item) => item.id === backup.id))
}

export function listArchivesOnDisk(serverId: string): string[] {
  const folder = backupFolder(serverId)
  if (!existsSync(folder)) return []
  try {
    return require('node:fs').readdirSync(folder).filter((file: string) => file.endsWith('.zip'))
  } catch {
    return []
  }
}

export function removeBackupFolder(serverId: string): void {
  const folder = backupFolder(serverId)
  if (existsSync(folder)) rmSync(folder, { recursive: true, force: true })
}
