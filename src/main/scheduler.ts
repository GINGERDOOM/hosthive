import cron from 'node-cron'
import type { ServerSchedule } from '@shared/types'
import { allSchedules, getStore, saveSoon } from './store'
import { manager } from './server-manager'
import { logger } from './logger'

/**
 * Cron-backed automation. Schedules live on the server record, so they travel
 * with backups/exports and are visible in the UI.
 */

const jobs = new Map<string, ReturnType<typeof cron.schedule>>()

export function syncSchedules(): void {
  for (const job of jobs.values()) {
    try {
      job.stop()
    } catch {
      /* ignore */
    }
  }
  jobs.clear()

  for (const { serverId, schedule } of allSchedules()) {
    if (!schedule.enabled) continue
    if (!cron.validate(schedule.cron)) {
      logger.warn(`Invalid cron expression for ${serverId}: ${schedule.cron}`)
      continue
    }
    const job = cron.schedule(schedule.cron, () => {
      void runSchedule(serverId, schedule)
    })
    jobs.set(`${serverId}:${schedule.id}`, job)
  }
  logger.info(`Scheduler armed with ${jobs.size} job(s)`)
}

export async function runSchedule(serverId: string, schedule: ServerSchedule): Promise<void> {
  const server = getStore().servers.find((entry) => entry.id === serverId)
  if (!server) return
  try {
    if (schedule.kind === 'restart') await manager.restart(serverId)
    else if (schedule.kind === 'backup') await manager.createBackup(serverId, undefined, true)
    else if (schedule.kind === 'start') await manager.start(serverId)
    else if (schedule.kind === 'stop') await manager.stop(serverId)
    else if (schedule.kind === 'command' && schedule.command) await manager.command(serverId, schedule.command)
    schedule.lastRunAt = Date.now()
    saveSoon()
    logger.info(`Ran ${schedule.kind} schedule for ${server.name}`)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    logger.error(`Scheduled ${schedule.kind} failed for ${server.name}`, err)
    manager.notify('error', `Scheduled ${schedule.kind} failed`, `${server.name}: ${message}`)
  }
}

export function stopScheduler(): void {
  for (const job of jobs.values()) {
    try {
      job.stop()
    } catch {
      /* ignore */
    }
  }
  jobs.clear()
}
