import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const GAMES = join(ROOT, 'games')
const REQUIRED = ['id', 'name', 'tagline', 'description', 'developer', 'genres', 'version', 'moduleVersion', 'accent', 'art', 'defaultPort', 'protocol', 'maxPlayers', 'install', 'start', 'stopCommand', 'settings', 'files', 'consoleRules', 'supports']
const EVENTS = new Set(['join', 'leave', 'chat', 'ready', 'error', 'info', 'playerlist'])
const ART = new Set(['blocks', 'forest', 'dust', 'factory', 'space', 'city', 'swamp', 'snow', 'island', 'arena', 'crimson', 'ocean'])

const moduleDirs = readdirSync(GAMES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.'))
  .map((entry) => entry.name)

const modules = moduleDirs.map((dir) => {
  const file = join(GAMES, dir, 'manifest.json')
  assert.ok(existsSync(file), `${dir} has no manifest.json`)
  return { dir, manifest: JSON.parse(readFileSync(file, 'utf8')), file }
})

test('every game module has the required fields', () => {
  for (const { dir, manifest } of modules) {
    for (const key of REQUIRED) {
      assert.ok(manifest[key] !== undefined, `${dir} is missing "${key}"`)
    }
    assert.equal(manifest.id, dir, `${dir}: manifest id must match its folder`)
    assert.match(manifest.id, /^[a-z0-9][a-z0-9-]{1,48}$/, `${dir}: id must be kebab-case`)
    assert.ok(ART.has(manifest.art), `${dir}: unknown art style "${manifest.art}"`)
    assert.ok(manifest.defaultPort > 0 && manifest.defaultPort < 65536, `${dir}: invalid port`)
    assert.ok(['tcp', 'udp', 'both'].includes(manifest.protocol), `${dir}: invalid protocol`)
    assert.ok(manifest.maxPlayers > 0 && manifest.maxPlayers <= 1000, `${dir}: invalid maxPlayers`)
    assert.ok(Array.isArray(manifest.settings), `${dir}: settings must be an array`)
    assert.ok(Array.isArray(manifest.files), `${dir}: files must be an array`)
    assert.ok(Array.isArray(manifest.consoleRules), `${dir}: consoleRules must be an array`)
  }
})

test('module ids are unique', () => {
  const ids = modules.map(({ manifest }) => manifest.id)
  assert.equal(new Set(ids).size, ids.length, 'duplicate module ids')
})

test('SteamCMD modules have numeric app ids', () => {
  for (const { dir, manifest } of modules) {
    if (manifest.install.type === 'steamcmd') {
      assert.match(String(manifest.install.steamAppId ?? ''), /^\d{1,10}$/, `${dir}: invalid Steam App ID`)
    }
  }
})

test('all console patterns compile and events are valid', () => {
  for (const { dir, manifest } of modules) {
    for (const rule of manifest.consoleRules) {
      assert.ok(EVENTS.has(rule.event), `${dir}: unknown console event "${rule.event}"`)
      assert.doesNotThrow(() => new RegExp(rule.pattern), `${dir}: invalid regex ${rule.pattern}`)
    }
    if (manifest.readyPattern) assert.doesNotThrow(() => new RegExp(manifest.readyPattern), `${dir}: invalid readyPattern`)
    for (const pattern of manifest.crashPatterns ?? []) {
      assert.doesNotThrow(() => new RegExp(pattern), `${dir}: invalid crashPattern`)
    }
    if (manifest.playerQuery) {
      assert.doesNotThrow(() => new RegExp(manifest.playerQuery.pattern), `${dir}: invalid playerQuery regex`)
      assert.ok(manifest.playerQuery.command, `${dir}: playerQuery needs a command`)
    }
  }
})

test('file templates cannot escape the server folder', () => {
  for (const { dir, manifest } of modules) {
    for (const template of manifest.files) {
      assert.ok(template.path.length > 0, `${dir}: empty file path`)
      assert.equal(template.path.includes('..'), false, `${dir}: unsafe file path ${template.path}`)
      assert.equal(template.path.startsWith('/'), false, `${dir}: absolute file path ${template.path}`)
    }
    for (const setting of manifest.settings) {
      if (setting.file) assert.equal(setting.file.includes('..'), false, `${dir}: unsafe settings file ${setting.file}`)
    }
  }
})

test('backup paths stay inside the server folder', () => {
  for (const { dir, manifest } of modules) {
    for (const path of manifest.backupPaths ?? []) {
      assert.equal(path.includes('..'), false, `${dir}: unsafe backup path ${path}`)
      assert.equal(path.startsWith('/'), false, `${dir}: absolute backup path ${path}`)
    }
  }
})

test('start specs are usable', () => {
  for (const { dir, manifest } of modules) {
    const commands = [manifest.start.command, ...Object.values(manifest.start.commands ?? {})]
    assert.ok(commands.some(Boolean), `${dir}: no start command`)
    assert.ok(Array.isArray(manifest.start.args), `${dir}: start.args must be an array`)
    const hasStop = manifest.stopCommand || manifest.stopMethod === 'signal'
    assert.ok(hasStop, `${dir}: needs a stop command or signal method`)
    for (const platform of Object.keys(manifest.start.commands ?? {})) {
      assert.ok(['win32', 'darwin', 'linux'].includes(platform), `${dir}: unknown platform "${platform}"`)
    }
  }
})

test('the four reference modules are present', () => {
  const ids = new Set(modules.map(({ manifest }) => manifest.id))
  for (const id of ['minecraft', 'valheim', 'cs2', 'factorio']) {
    assert.ok(ids.has(id), `missing reference module: ${id}`)
  }
})

test('settings use supported types and sane defaults', () => {
  const types = new Set(['string', 'number', 'boolean', 'select', 'password', 'textarea'])
  for (const { dir, manifest } of modules) {
    const keys = new Set()
    for (const setting of manifest.settings) {
      assert.ok(types.has(setting.type), `${dir}: unsupported setting type ${setting.type}`)
      assert.ok(!keys.has(setting.key), `${dir}: duplicate setting key ${setting.key}`)
      keys.add(setting.key)
      if (setting.type === 'select') {
        assert.ok(Array.isArray(setting.options) && setting.options.length > 0, `${dir}: select ${setting.key} has no options`)
      }
      if (setting.type === 'number') {
        assert.equal(typeof setting.default, 'number', `${dir}: numeric setting ${setting.key} needs a numeric default`)
      }
    }
  }
})

test('module count is what the docs claim', () => {
  assert.ok(modules.length >= 14, `expected at least 14 modules, found ${modules.length}`)
})
