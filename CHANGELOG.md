# Changelog

All notable changes are documented here. HostHive follows [Semantic Versioning](https://semver.org/).

## [1.2.0] — 2026-12-24

### Added

- Full Light theme alongside the default dark theme.
- Command palette (`Ctrl/⌘ + K`) for pages, servers and actions.
- Server-scoped Files tab with an inline editor, rename/delete, breadcrumbs and keyboard save.
- Scheduled commands, starts and stops in addition to restarts and backups.
- Tooltips, notification drawer, activity feed and animated onboarding.
- Private Java runtimes per major version; Minecraft’s required Java is read from the Mojang version metadata.
- Backup retention (10 automatic snapshots per server) and world-path scoping per module.
- LAN discovery with UDP broadcast and a device list on the Network page.
- UPnP port mapping with actionable failure messages.
- Community module import (validated, data-only manifests).
- In-app updater status and changelog plumbing (electron-updater).
- Browser demo backend with a seeded dashboard for design work and screenshots.
- Node test suite validating every manifest; GitHub Actions CI and release workflows.

### Changed

- Redesigned dashboard, server cards and server detail around the Hive visual language.
- Metrics are sampled every 3 seconds and persisted as a 90-point history.
- Console output is batched, capped and mirrored to JSONL.
- Stop flow now escalates from graceful command → timeout → process-tree kill.
- Minecraft downloads are version-aware and no longer assume Java 21.

### Fixed

- Primary buttons losing their amber fill on hover.
- Footer hidden when page content overflowed the viewport.
- Server list pushing the profile card off-screen.
- Console input being clipped below the fold.
- File browser overlapping the status bar.
- Backup paths including giant server binaries.
- Store corruption now preserved rather than silently lost.

## [1.1.0] — 2026-10-21

- Initial public preview.
- Dashboard, server create flow, console, config editor, players, backups, network tools.
- SteamCMD and Minecraft installers.
- Modules for Minecraft, Valheim, CS2, Factorio, Palworld, Project Zomboid, 7 Days to Die, Rust, ARK, TF2,
  Satisfactory and Enshrouded.

## [1.0.0] — 2026-09-01

- First internal build. Local server process manager, typed IPC bridge and design system.
