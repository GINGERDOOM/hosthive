# Game modules

A HostHive game module is a folder containing a single `manifest.json`. The main process reads it, validates it and
uses it to install, configure, launch and understand a dedicated server. **Modules never execute code.** Everything
is declarative, which keeps community modules safe to share.

```
games/my-game/
└── manifest.json
```

Bundled modules live in this repository under [`games/`](../games). Community modules are copied into
`<userData>/modules/<id>/` by **Game Library → Add module** or by hand.

Start with [`games/_template`](../games/_template). Run `npm test` while authoring — it validates every manifest in
the repository.

## Minimal manifest

```json
{
  "id": "my-game",
  "name": "My Game",
  "tagline": "One line about the game",
  "description": "A paragraph for the library and create flow.",
  "developer": "Studio",
  "genres": ["Survival"],
  "version": "public",
  "moduleVersion": "1.0.0",
  "accent": { "from": "#F6A623", "to": "#8A5310" },
  "art": "forest",
  "defaultPort": 27015,
  "protocol": "udp",
  "maxPlayers": 16,
  "install": { "type": "steamcmd", "steamAppId": "123456" },
  "start": {
    "command": "server.exe",
    "commands": { "linux": "./server" },
    "args": ["-port", "{port}", "-maxplayers", "{maxPlayers}"]
  },
  "stopCommand": "quit",
  "stopMethod": "stdin",
  "settings": [],
  "files": [],
  "consoleRules": [],
  "supports": {}
}
```

## Top-level fields

| Field | Required | Notes |
| --- | --- | --- |
| `id` | yes | kebab-case, 2–49 chars, globally unique. Community modules may override a bundled id. |
| `name`, `tagline`, `description` | yes | User-facing copy. |
| `developer`, `genres` | yes | Shown in the library and server details. |
| `version` | yes | Default server version. `latest`/`public`/`stable` display as “Latest release”. |
| `versions` | no | Curated versions for the create form's version picker. |
| `branches` | no | Steam branches. With more than one, the create form shows a branch picker. |
| `moduleVersion` | yes | Your module's own version (not the game's). |
| `accent` | yes | `{ "from": "#hex", "to": "#hex" }` used for glow accents. |
| `art` | yes | One of `blocks`, `forest`, `dust`, `factory`, `space`, `city`, `swamp`, `snow`, `island`, `arena`, `crimson`, `ocean`. Procedural art, no image files. |
| `defaultPort`, `defaultQueryPort` | yes / no | Integers 1–65535. |
| `protocol` | yes | `tcp`, `udp` or `both`. |
| `maxPlayers` | yes | Default slot count. |
| `featured`, `official` | no | Library presentation. |
| `website`, `docsUrl` | no | Opened in the system browser. |

## `install`

```json
{
  "type": "steamcmd",
  "steamAppId": "896660",
  "steamBranch": "public",
  "estimatedSizeMB": 2600,
  "note": "Installed anonymously through SteamCMD."
}
```

| `type` | Behaviour |
| --- | --- |
| `steamcmd` | Downloads SteamCMD once, then runs `+force_install_dir <server> +login anonymous +app_update <appId> validate +quit`. Requires a numeric `steamAppId`. |
| `minecraft` | Resolves the official Mojang version manifest, downloads `server.jar`, installs a matching private Java runtime and accepts the EULA. `javaVersion` is a fallback; the version metadata wins. |
| `manual` | Creates the folder, config and scripts, but leaves server files to the user. Use for games whose files require an account. |
| `none` | No download step. Useful for a module that expects files to be copied in by another process. |

Optional `token` metadata (`label`, `helpUrl`, `settingKey`, `placeholder`) is reserved for account-token downloads.
`note` is shown in the create flow and Game Library.

> Never point `steamcmd` at an app that requires an owned account; anonymous login will fail. Use `manual` and a
> clear note instead.

## `start`, `stop` and `postInstall`

```json
"start": {
  "command": "server.exe",
  "commands": { "win32": "server.exe", "linux": "./server" },
  "args": ["-port", "{port}"],
  "useShell": false
},
"stopCommand": "quit",
"stopMethod": "stdin",
"postInstall": {
  "command": "server.exe",
  "args": ["--create-world", "{dir}/world"]
}
```

- **`start.commands`** overrides `start.command` per platform (`win32`, `darwin`, `linux`).
- **`start.useShell`** runs the command through the platform shell. Use it for `.bat`/`.sh` launchers.
- **`start.args`** supports placeholders (see below). Unresolved placeholders are dropped instead of passed
  literally.
- **`stopMethod`** is `stdin` (default, writes `stopCommand` to stdin) or `signal` (sends `SIGINT`).
- **`stopCommand`** is ignored for `signal` modules, but keep it for documentation.
- **`postInstall`** runs once before the first start, guarded by a marker in `.hosthive/`. Use it to create a world
  (Factorio) or run a first-time initialiser.

### Placeholders

| Token | Value |
| --- | --- |
| `{port}`, `{maxPlayers}`, `{memoryMB}`, `{version}` | Server fields |
| `{serverName}`, `{serverNameSafe}` | Display name / filesystem-safe name |
| `{installPath}` | Absolute server folder |
| `{anySettingKey}` | The server's current value for that setting |
| `{booleanSetting}` used as a whole argument | Resolves to `1` or `0` |

File paths additionally sanitise `{serverName}` and reject `..`.

## `configFormat` and `settings`

```json
"configFormat": "properties",
"settings": [
  {
    "key": "motd",
    "label": "Message of the day",
    "description": "Shown in the server list.",
    "type": "string",
    "default": "Welcome",
    "file": "server.properties"
  }
]
```

Supported formats:

- `properties` — `key=value`, comments preserved.
- `ini` — `key=value`, optional `section`.
- `cfg` — `key "value"` (Source engine), booleans become `1`/`0`.
- `json` — flat top-level keys written into a JSON object.

A setting without `file` is only used through command-line placeholders (common for Valheim).
`advanced: true` hides it behind **Show advanced**.

Supported `type`s: `string`, `number`, `boolean`, `select`, `password`, `textarea`.
Number fields accept `min`, `max`, `step` and display `unit`.

HostHive only rewrites keys it manages; comments and unknown keys survive. For Minecraft, `server-port` and
`max-players` are always kept in sync with the server record.

## `files`

```json
"files": [
  { "path": "server.properties", "content": "motd=Welcome\n" },
  { "path": "Server/{serverName}.ini", "content": "PublicName={serverName}\n" }
]
```

Files are written when the server is created/installed, but never overwrite an existing file unless
`"preserve": false`. Use them for configs, allow-lists, and folder placeholders (e.g. `saves/.keep`).

## `consoleRules` and `playerQuery`

```json
"consoleRules": [
  { "pattern": "\\]:\\s*([A-Za-z0-9_]{3,16}) joined the game", "event": "join", "nameGroup": 1 },
  { "pattern": "\\]:\\s*<([^>]+)>\\s*(.*)", "event": "chat", "nameGroup": 1, "messageGroup": 2 },
  { "pattern": "Done \\([0-9.]+s\\)! For help", "event": "ready" }
],
"playerQuery": {
  "command": "list",
  "pattern": "players online:\\s*(.+)",
  "nameGroup": 1
}
```

`event` is one of `join`, `leave`, `chat`, `ready`, `error`, `info`, `playerlist`. Rules are tested in order, once
per line. `ready` flips the server to **Online**; `error` paints the line red. A 75-second fallback marks a running
process online if no ready pattern matches.

`playerQuery` runs on ready and when the Players tab is refreshed. The captured `nameGroup` is split on commas and
used as the authoritative online list. Name groups must be 2–32 characters.

`readyPattern` / `crashPatterns` at the top level are optional booleans used for quick classification.

## Backups and moderation

```json
"backupPaths": ["world", "server.properties", "whitelist.json"],
"adminCommands": {
  "kick": "kick {player}",
  "ban": "ban {player}",
  "unban": "pardon {player}",
  "whitelist": "whitelist add {player}"
},
"supports": { "whitelist": true, "bans": true, "rcon": false, "workshop": "Steam Workshop" }
```

- `backupPaths` are relative to the server folder. Empty means the whole folder (excluding HostHive scripts/logs).
  Keep these narrow — never include a 30 GB game install if only the world changes.
- `adminCommands` are sent to the console. `{player}` is required.
- `supports` only drives UI affordances; it does not change server behaviour.

## Testing checklist

1. `npm test` (schema, regex and path validation).
2. Create a server with the module in the desktop app.
3. Install and start it. Confirm the console reaches **Online**.
4. Join from a real client; confirm the player list populates.
5. Change a setting, restart, and confirm the value reaches the right file.
6. Take a backup, delete the world, restore it.
7. Stop the server and confirm the process exits cleanly.
8. Test on a second OS if you can.

## Security expectations

- No absolute paths, no `..` in file templates or settings files.
- No secrets in default values. Passwords should default to empty or a clearly documented placeholder.
- Only download from official/first-party endpoints.
- Do not ask users to disable antivirus or run as administrator.
- Community modules must not claim to be official.
