# HostHive

<p align="center">
  <img src="docs/screenshots/banner.svg" alt="HostHive — HOST. PLAY. SCALE." width="100%" />
</p>

<p align="center">
  <strong>A beautiful, free, open-source desktop app for hosting game servers on your own machine.</strong><br/>
  Minecraft, Valheim, Counter-Strike 2, Palworld, Rust, Project Zomboid and more — no subscriptions, no accounts, no cloud.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#supported-games">Games</a> ·
  <a href="#game-modules">Modules</a> ·
  <a href="#development">Development</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

![HostHive dashboard](docs/screenshots/dashboard.png)

## Watch the 30-second showcase

<p align="center">
  <a href="marketing/hosthive-tiktok.mp4">
    <img src="marketing/hosthive-tiktok-cover.png" alt="HostHive 30-second TikTok showcase" width="320" />
  </a>
</p>

A vertical 1080×1920 tour of the dashboard, live console, 14-game library, one-click install flow, backups,
player moderation and light theme. The [MP4](marketing/hosthive-tiktok.mp4) and
[caption copy](marketing/hosthive-tiktok-caption.txt) live in `marketing/`.

## Why HostHive?

Game server panels are either locked behind a monthly fee, buried in YAML, or assume you already know what
`+sv_setsteamaccount` means. HostHive is the missing middle: **a local-first desktop app** that downloads the
dedicated server, writes a sensible config, starts it in an isolated folder, and gives you a beautiful console,
player list, backups and network tools.

- **Free forever.** MIT licensed. No account, no tiers, no “upgrade to add a third server”.
- **Private by default.** Worlds, configs and player data never leave your machine. Telemetry is off.
- **One-click hosting.** Pick a game, pick a name, press create. SteamCMD, Mojang downloads and Java runtimes are
  handled for you.
- **Powered by modules.** Each game is a data-only JSON manifest. Add a community module by dropping in a folder.
- **Actually pleasant.** Real-time console with search, live CPU/RAM charts, scheduled backups, LAN discovery,
  UPnP port mapping and a genuinely nice dark (and light) theme.

## Screenshots

| Dashboard | Server overview |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Server](docs/screenshots/server.png) |

| Live console | Game library |
| --- | --- |
| ![Console](docs/screenshots/console.png) | ![Game library](docs/screenshots/library.png) |

| Onboarding | Light theme |
| --- | --- |
| ![Onboarding](docs/screenshots/onboarding.png) | ![Light theme](docs/screenshots/dashboard-light.png) |

## Features

### Hosting

- Multiple servers side by side, each in its own folder and process.
- SteamCMD installs for Valheim, CS2, Palworld, Rust, ARK, 7 Days to Die, Project Zomboid, TF2, Satisfactory,
  Enshrouded, Garry's Mod and V Rising.
- Official Mojang downloads for Minecraft, including a private Java runtime (Java 21/25, matched to the
  Minecraft version).
- Automatic EULA acceptance for Minecraft, generated start scripts, and `HOSTHIVE.md` with manual launch notes.
- Auto-restart with backoff, crash detection, graceful stop commands and force-kill fallback.
- Per-server CPU/RAM sampling, uptime, disk usage and 15-minute history charts.

### Playing

- Copy a ready-to-share `IP:port` with one click.
- Live player list with join/leave detection, kick, ban and whitelist helpers.
- LAN discovery: other HostHive installs on your network appear automatically.
- Connect commands for Source games and Minecraft-friendly addresses for everything else.

### Keeping it safe

- Scheduled backups with retention (the last 10 automatic snapshots per server).
- Restore a snapshot while the server is stopped, with a confirmation and a backup of your backup.
- Config editor with schema-driven fields, plus a full file browser with an inline text editor.
- Cron schedules for restarts, backups, starts, stops and console commands.
- UPnP port mapping (optional) and a platform-aware firewall guide.
- Electron isolation: `contextIsolation`, `sandbox`, no Node in the renderer, validated IPC, path-confined file
  access, and a strict Content-Security-Policy.

## Supported games

| Game | Install | Port | Notes |
| --- | --- | --- | --- |
| Minecraft (Java) | Official Mojang | 25565/TCP | Java runtime installed automatically |
| Valheim | SteamCMD | 2456/UDP | Password protected by default |
| Counter-Strike 2 | SteamCMD | 27015 | GSLT needed for public listing |
| Factorio | Manual | 34197/UDP | Point HostHive at extracted headless files |
| Palworld | SteamCMD | 8211/UDP | ~8 GB download |
| Project Zomboid | SteamCMD | 16261/UDP | Uses `StartServer64.bat` / `start-server.sh` |
| 7 Days to Die | SteamCMD | 26900 | Uses the official start scripts |
| Rust | SteamCMD | 28015 | ~16 GB download |
| ARK: Survival Evolved | SteamCMD | 7777/UDP | ~22 GB download |
| Team Fortress 2 | SteamCMD | 27015 | Source dedicated server |
| Satisfactory | SteamCMD | 7777 | Official dedicated server |
| Enshrouded | SteamCMD | 15636/UDP | ~12 GB download |
| Garry's Mod | SteamCMD | 27015 | Source dedicated server |
| V Rising | SteamCMD | 9876/UDP | Official dedicated server |

Some titles require an owned Steam account for their files and cannot be downloaded anonymously; HostHive will
surface that error rather than silently failing. Factorio is intentionally manual because its headless download is
tied to a factorio.com account.

## Quick start

### Install a release

Download the latest installer from [Releases](https://github.com/GINGERDOOM/hosthive/releases). Builds are
currently unsigned, so Windows SmartScreen and macOS Gatekeeper will ask for confirmation.

- **Windows** — `HostHive-1.2.0-x64.exe` (installer)
- **macOS** — `.dmg` (Intel and Apple Silicon)
- **Linux** — `.AppImage` or `.deb`

### From source

Requirements: **Node.js 22+**, npm 10+, and about 2 GB of free disk for dependencies.

```bash
git clone https://github.com/GINGERDOOM/hosthive.git
cd hosthive
npm install
npm run dev
```

If npm 11+ blocks install scripts and Electron did not download, run `node node_modules/electron/install.js` once.
The included postinstall script also tries this automatically.

The first launch opens the welcome tour. Pick a game, press **Create server**, and HostHive handles the rest.

> **Windows note:** the first SteamCMD install may take a few minutes while it bootstraps and updates itself.
> If Windows Firewall prompts, allow the server executable on private networks.

### Browser preview

The entire interface also runs in a browser with a seeded demo backend — useful for design work, screenshots and
contributing without downloading server binaries:

```bash
npm run dev:web
```

Open the printed URL. Nothing in the demo touches your computer.

## Game modules

A module is a folder with a `manifest.json` describing:

- how to download the server (`steamcmd`, `minecraft`, `manual`, `none`)
- the launch command, stop method and readiness pattern
- config fields, file templates and console parsers
- player queries, admin commands and backup paths

Bundled modules live in [`games/`](games). Community modules can be added from **Game Library → Add module**;
they are copied into your HostHive data folder and validated before use. No code from a module is executed.

Start from [`games/_template`](games/_template) and read the full reference in
[docs/game-modules.md](docs/game-modules.md).

Example (abridged):

```json
{
  "id": "my-game",
  "name": "My Game",
  "defaultPort": 27015,
  "protocol": "udp",
  "install": { "type": "steamcmd", "steamAppId": "123456" },
  "start": { "command": "server.exe", "args": ["-port", "{port}"] },
  "stopCommand": "quit",
  "settings": [{ "key": "motd", "label": "MOTD", "type": "string", "default": "Hello" }],
  "consoleRules": [{ "pattern": "(\\w+) joined", "event": "join", "nameGroup": 1 }]
}
```

## Architecture

```
Electron main process                    React renderer
┌──────────────────────────┐   IPC      ┌──────────────────────────┐
│ ServerManager            │◄──────────►│ Zustand store            │
│  · installers (SteamCMD) │  validated │  · pages & components    │
│  · process lifecycle     │  methods   │  · design system         │
│  · console parsers       │            │  · live charts           │
│  · backups & schedules   │            └──────────────────────────┘
│  · LAN discovery / UPnP  │
│  · metrics               │            Browser demo backend
│  · electron-updater      │            (same API, in-memory)
└───────────┬──────────────┘
            │
   per-server folders + JSON store + zip backups
```

- **No database.** A single atomically-written `hosthive.json` plus per-server folders.
- **No privileged helper.** Servers run as your user; the app never asks for admin rights.
- **No remote control.** The UI talks to local IPC only. There is no web panel and no open HTTP port.

Read [docs/architecture.md](docs/architecture.md) for the full process model, security boundaries and data layout.

## Data & privacy

HostHive stores everything in the Electron user-data folder:

| Platform | Location |
| --- | --- |
| Windows | `%APPDATA%\HostHive` |
| macOS | `~/Library/Application Support/HostHive` |
| Linux | `~/.config/HostHive` |

Inside you will find `servers/`, `backups/`, `modules/`, `tools/` (SteamCMD & Java) and `logs/`. Delete the folder
and HostHive starts fresh; nothing is stored anywhere else.

- Telemetry and crash reporting are **off by default**.
- LAN discovery is a local UDP broadcast on port `41420`; it never leaves your network.
- Updates are checked against GitHub Releases and installed only after you click.

## Development

```bash
npm run dev          # Electron + HMR
npm run dev:web      # Browser demo with seeded data
npm run typecheck    # TypeScript, no emit
npm run build        # Production bundles
npm run build:web    # Static browser build (dist-web/)
npm test             # Manifest & template tests
npm run dist         # Installer for the current platform
```

Project layout:

```
electron.vite.config.ts    Main/preload/renderer build config
shared/types.ts            IPC contract shared by every process
src/main/                  Electron main process (runtime, IPC, updates)
src/preload/               Context bridge
src/renderer/              React UI, design tokens, demo backend
games/                     Bundled game modules + template
docs/                      Architecture and module authoring guides
tests/                     Node test suite for module manifests
```

### Adding a game

1. Copy `games/_template` to `games/my-game`.
2. Fill in the manifest. Validate regexes and file paths with `npm test`.
3. Restart the app (or press **Refresh modules** in the command palette).
4. Open a PR with a screenshot and the tested server version.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the code style, commit conventions and review checklist.

## Public access

HostHive never exposes a server automatically. For friends outside your network you have three options:

1. **Forward the port** on your router. The Network page generates the firewall command and links to platform-specific
   guidance.
2. **UPnP**, if your router supports it. One click from the Network page; disable it when you don't need it.
3. **An outbound tunnel** such as Cloudflare Tunnel or playit.gg. No inbound port is opened and your home IP stays
   hidden. HostHive links to the official guides but does not bundle a tunnel client.

Whichever you choose: use strong RCON/admin passwords, keep the server updated, and only share the address with
people you trust.

## Known limitations

- SteamCMD games that require an owned account cannot be installed anonymously.
- Windows cannot deliver a true `Ctrl+C` to a console process; signal-based servers (Valheim, Factorio) rely on
  `taskkill` and may need a backup-first workflow. Linux/macOS get a real `SIGINT`.
- UPnP support depends on your router. When it is disabled, use the built-in firewall guide and a manual port
  forward.
- Scheduled jobs run only while HostHive is running. Keep it in the tray for 24/7 automation.

## License

MIT — see [LICENSE](LICENSE).

HostHive is not affiliated with Mojang, Valve, Iron Gate, Facepunch or any other game developer. Game names and
trademarks belong to their respective owners. Server software is downloaded from official or first-party sources and
remains under its own license.

## Credits

- Typeface: [Inter](https://rsms.me/inter/) by Rasmus Andersson and [JetBrains Mono](https://www.jetbrains.com/lp/mono/), both under the SIL Open Font License 1.1.
- Icons: [Lucide](https://lucide.dev) (ISC).
- Full dependency and font license details: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Desktop shell: [Electron](https://www.electronjs.org) and [electron-vite](https://electron-vite.org).
- Game art is generated procedurally in `src/renderer/src/components/GameArt.tsx`; no game screenshots or copyrighted assets are bundled.
- SteamCMD is downloaded from Valve's CDN. Minecraft server jars come from Mojang's official version manifest. Java runtimes come from Eclipse Adoptium.
