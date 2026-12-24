#!/usr/bin/env node
/* Friendly post-install helper. HostHive ships no native modules, so there is
 * nothing to rebuild — we just make sure the games folder is present and print
 * a short getting-started note. */
import { existsSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

mkdirSync('games', { recursive: true })

// npm 11+ can block install scripts by default. Fetch Electron if that happened.
if (existsSync('node_modules/electron/package.json') && !existsSync('node_modules/electron/dist')) {
  console.log('  Downloading the Electron runtime (one-time)…')
  spawnSync(process.execPath, ['node_modules/electron/install.js'], { stdio: 'inherit' })
}

const cyan = (s) => `\x1b[36m${s}\x1b[0m`
const dim = (s) => `\x1b[2m${s}\x1b[0m`

if (!process.env.CI) {
  console.log('')
  console.log(`  ${cyan('HostHive')} ${dim('dependencies installed')}`)
  console.log(`  ${dim('Desktop app:')}  npm run dev`)
  console.log(`  ${dim('Browser UI:')}   npm run dev:web`)
  console.log('')
}

if (!existsSync('games')) {
  console.log('Note: the games/ module folder is missing.')
}
