# Contributing to HostHive

First: thank you. HostHive exists because people want to play with their friends without renting a panel or
fighting a stack of YAML.

## Ways to contribute

- **Add a game module.** The easiest and most valuable contribution. Copy [`games/_template`](../games/_template),
  fill in the manifest, test a real server, and open a PR.
- **Fix a bug.** Include the game, OS, server version, console output and reproduction steps.
- **Improve the UI.** Screenshots or a short screen recording help enormously.
- **Write docs.** If you got stuck, the next person will too.
- **Test on your platform.** Windows, macOS (Intel/ARM) and Linux all need real-world coverage.

## Development setup

```bash
git clone https://github.com/GINGERDOOM/hosthive.git
cd hosthive
npm install
npm run dev
```

Useful commands:

| Command | What it does |
| --- | --- |
| `npm run dev` | Electron app with hot reload |
| `npm run dev:web` | Browser demo with seeded data, no Electron needed |
| `npm run typecheck` | TypeScript only |
| `npm test` | Validates every game manifest |
| `npm run build` | Production build into `out/` |
| `npm run dist` | Installer for the current OS |

## Project rules

1. **No new runtime services.** HostHive is local-first. Do not add accounts, telemetry, a cloud API or a web
   panel without a very good reason and a design discussion first.
2. **The renderer has no Node.** Keep `nodeIntegration: false`, `sandbox: true` and go through the typed preload
   bridge. Never expose `ipcRenderer` or `require` to the page.
3. **Validate IPC input.** Every new method needs a zod schema in `src/main/ipc.ts` and a matching type in
   `shared/types.ts`. Paths must stay inside a server folder.
4. **Modules are data, not code.** A community manifest must never be able to execute arbitrary JavaScript in the
   main process. If a feature cannot be expressed declaratively, discuss the design first.
5. **Design tokens over one-offs.** Use the CSS variables in `src/renderer/src/styles/tokens.css`; no hard-coded
   hex values in components (unless it is generated art).
6. **Keep the demo honest.** If you change the API, update the browser demo in `src/renderer/src/lib/demo.ts` so
   the preview keeps working.

## Adding a game module

1. Copy `games/_template` to `games/<kebab-case-id>`.
2. Fill in `manifest.json`. Every regex must compile. Every file path must be relative.
3. Run `npm test` — it validates ids, required fields, regexes and file paths.
4. Launch the desktop app, create a server, install it, start it, join it.
5. Confirm the console parses joins/leaves, the config fields land in the right files, and stop works gracefully.
6. Open a PR containing:
   - the module folder,
   - the tested game/server version,
   - a screenshot of the server running in HostHive,
   - notes on any manual steps or limitations.

Use `steamcmd` only for apps that allow anonymous downloads. If a game requires an owned account, use `manual`
and document it clearly.

## Pull request checklist

- [ ] `npm run typecheck` passes
- [ ] `npm test` passes
- [ ] `npm run build` succeeds
- [ ] New UI works at 1280×800 and 1440×900
- [ ] New IPC methods are validated and typed
- [ ] No secrets, tokens or absolute local paths committed
- [ ] Docs updated if behaviour or the module contract changed

## Commit style

Short, imperative subject lines: `Add Palworld module`, `Fix console auto-scroll`, `Validate file paths`.
Reference issues with `Fixes #123` in the body.

## Code of conduct

Be decent. Harassment, discrimination and gatekeeping are not welcome. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## License

By contributing you agree that your work is licensed under the MIT license in [LICENSE](LICENSE).
