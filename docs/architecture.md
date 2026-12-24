# Architecture

HostHive is a local desktop application. There is no backend service, no database and no remote control plane.

## Process model

```
┌─────────────────────────────────────────────────────────────────────┐
│ Electron main process (Node.js)                                     │
│                                                                     │
│  index.ts          window, tray, menu, CSP, single instance          │
│  ipc.ts            one validated IPC channel + file confinement      │
│  server-manager.ts process lifecycle, console, metrics, players      │
│  installer.ts      SteamCMD / Mojang / manual install strategies     │
│  java.ts           per-major Temurin JRE downloads                   │
│  backups.ts        archiver + extract-zip                            │
│  scheduler.ts      node-cron jobs                                    │
│  lan.ts            UDP broadcast discovery                           │
│  network.ts        port checks, interfaces, UPnP, firewall guidance  │
│  updater.ts        electron-updater                                  │
└───────────────▲─────────────────────────────────────────────────────┘
                │ contextBridge (typed, allow-listed methods)
┌───────────────┴─────────────────────────────────────────────────────┐
│ Renderer (sandboxed Chromium)                                        │
│  React 19 + TypeScript + Zustand + custom CSS design system          │
│  HashRouter pages, live console, charts, onboarding, command palette │
└─────────────────────────────────────────────────────────────────────┘
```

The renderer can also run in a regular browser (`npm run dev:web`). In that mode `window.hosthive` is absent and a
demo backend implements the same `HostHiveApi` with seeded data. This is used for UI development, screenshots and
design review; it never touches the host.

## IPC

- A single channel: `hosthive:invoke`, with a method string and payload.
- The main process checks the sender's `webContents.id`, then routes through a `switch`.
- Every payload is parsed with zod. Unknown methods throw.
- Results are serialisable JSON. Long-running operations (install, start, stop) are awaited; progress is pushed
  asynchronously through `hosthive:event`.
- Errors are re-thrown with clean messages; the preload strips Electron's wrapper text.

Events:

| Type | Purpose |
| --- | --- |
| `server:updated` | Full server record after a state/metrics change |
| `server:removed` | Deleted server id |
| `server:log` | Batched console lines (≈60 ms flush) |
| `install:progress` | Phase, percent and message |
| `app:metrics` | Host CPU/RAM/disk/uptime |
| `app:activity` | Activity feed item |
| `lan:peers` | Discovered HostHive servers |
| `update:status` | Updater state |
| `toast` | Server-initiated notification |

## Server lifecycle

```
create ──► offline ──► installing ──► offline ──► starting ──► online
                                     │             │            │
                                     └── error     └── crash ◄──┘
                                                     │
                                              auto-restart (5 attempts)
```

- **create** writes the server folder, file templates, config and a `HOSTHIVE.md`.
- **install** selects a strategy:
  - SteamCMD bootstraps into `tools/steamcmd`, runs anonymous `app_update` and streams progress.
  - Mojang resolves the version manifest, downloads the official server jar and installs a private JRE whose major
    version comes from the version metadata (`javaVersion.majorVersion`).
  - Manual creates the folder and asks the user for files.
- **start** runs `postInstall` once, applies config, resolves the executable (including a bundled JRE), spawns the
  process with the server folder as cwd, and streams stdout/stderr. A ready pattern flips the status; a 75-second
  fallback covers servers without one.
- **stop** writes the stop command (or sends SIGINT), waits 25 seconds and force-kills the process tree if needed.
- **crash** triggers auto-restart with 5s → 30s backoff, up to five attempts.

Processes are launched without a shell unless a module asks for one, with a sanitised working directory, a scrubbed
environment marker and `windowsHide`. On POSIX they are detached into a process group so the whole tree can be
killed; Windows uses `taskkill /T`.

## Data layout

```
<userData>/
├── hosthive.json          settings, servers, bans, mappings, activity
├── servers/<id>/          world, config, binaries, start scripts, HOSTHIVE.md
├── backups/<id>/          zip archives (outside the server folder)
├── modules/<id>/          community game modules
├── tools/
│   ├── steamcmd/          self-updating SteamCMD
│   └── java/jre-25/       private Temurin runtime per major version
└── logs/
    ├── app.log            rotating diagnostics
    └── <id>.jsonl         per-server console history
```

Writes go to `hosthive.json.tmp` then rename, so a crash cannot leave a half-written store. A corrupt store is
preserved as `hosthive.json.corrupt-<timestamp>` and the app starts with a clean state.

## Security boundaries

- Renderer: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, no remote modules.
- CSP: no remote scripts; inline styles only (emitted by Vite/React).
- File API: every path resolves inside the server folder, rejects symlinks and refuses to delete the root.
- Modules: data-only. Regexes compile at load; invalid modules are skipped with a log entry.
- External links: `setWindowOpenHandler` denies in-app windows and opens http(s) in the system browser.
- Updates: electron-updater only runs in packaged builds and installs after explicit user action.

## Performance choices

- No chart library: sparklines and area charts are small SVG components, avoiding a large dependency and keeping
  ten servers’ charts cheap.
- Console lines are batched every 60 ms, capped at 4,000 in memory and mirrored to a JSONL file.
- Metrics use `pidusage` every 3 seconds per running server; history is capped at 90 points.
- The browser demo uses the same components, so performance problems show up in development.

## Known trade-offs

- HostHive does not use a database. That is deliberate: one user, one machine, easy backups, no migrations.
- Servers are isolated by folder and process, not by OS user or container. Running untrusted server binaries is
  outside the threat model.
- UPnP is best-effort because consumer routers are inconsistent.
- Windows cannot deliver a real Ctrl+C to a console process; signal-based modules use `taskkill` and may not save
  gracefully. Backups are the mitigation.
