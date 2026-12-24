# Module template

This folder is a working starting point for a new HostHive game module. It is intentionally skipped by the loader
because its name begins with `_`.

1. Copy the folder to `games/<your-game-id>`.
2. Rename the `id` in `manifest.json` to the same kebab-case value.
3. Fill in the download, start, stop and console details.
4. Run `npm test` from the repository root.
5. Test a real install, start, join, backup and stop.
6. Add a line to the Supported Games table in the README.

Full reference: [`docs/game-modules.md`](../../docs/game-modules.md).

## Useful details

- `{port}`, `{maxPlayers}`, `{memoryMB}`, `{serverName}` and any setting key are replaced in args and file paths.
- A setting with a `file` is written into that file; a setting without one can still be used in `start.args`.
- `stopMethod: "signal"` sends SIGINT instead of writing to stdin.
- `backupPaths` should list only the world/config paths, never the whole server install.
- Console regexes are JavaScript patterns (no flags) and are validated at load time.

## Manifest checklist

- [ ] Unique kebab-case `id`
- [ ] `defaultPort`, `protocol`, `maxPlayers`
- [ ] `install.type` and a truthful `note`
- [ ] Platform-aware `start.commands`
- [ ] Working `stopCommand`
- [ ] `consoleRules` for ready, join and leave
- [ ] `settings` that map to real files
- [ ] `backupPaths` scoped to the world
- [ ] `supports` flags that match reality
