# Roadmap

This is a living list, not a promise. Vote by opening an issue or a PR.

## Next

- [ ] **One-click Steam Workshop / CurseForge / Thunderstore downloads** for modules that declare a provider.
- [ ] **RCON client** for games that expose it (CS2, Rust, Palworld), including player counts without console scraping.
- [ ] **Import from an existing install** — point HostHive at a folder and detect the game, version and world.
- [ ] **Automatic crash reports** (opt-in) with console tail and module id, never world data.
- [ ] **Windows graceful Ctrl+C helper** for signal-based servers (Valheim, Factorio).
- [ ] **Server export/import** as a portable zip including module, config and world.
- [ ] **Query-based player lists** for Source/Steam games instead of console scraping.

## Later

- [ ] Multi-user remote management over an authenticated local network (explicitly opt-in).
- [ ] Docker/Podman backend as an alternative isolation strategy.
- [ ] Mod dependency resolution and conflict warnings.
- [ ] Per-server network graphs from OS counters.
- [ ] Localisation (i18n) — the UI is English-only today.
- [ ] Plugin marketplace signing and review badges for community modules.

## Non-goals

- Paid tiers, hosted servers, accounts or telemetry-on-by-default.
- A public web panel exposed by default.
- Running untrusted game binaries in a security sandbox (use a VM/container if that is your threat model).
- Reimplementing every game's admin protocol. Modules and RCON cover what matters.
