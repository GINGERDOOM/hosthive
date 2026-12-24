# Security policy

HostHive runs game server binaries on the user's machine. We take that seriously.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem. Email the maintainers at `security@hosthive.dev`
(or use GitHub's private security advisory feature) with:

- a description and impact
- reproduction steps or a proof of concept
- the HostHive version, OS and, if relevant, the game module

We aim to acknowledge within 72 hours and to ship a fix within 14 days for high-impact issues.

## Threat model

HostHive assumes:

- the local user is trusted;
- the local machine may run untrusted **game servers** and **community modules**;
- downloaded server files are untrusted input;
- the renderer is sandboxed and must not be able to execute arbitrary main-process code.

### Boundaries

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- A single validated IPC channel; every payload is parsed with zod.
- File APIs resolve paths inside the server folder, reject symlinks and refuse to delete the server root.
- Game modules are data-only JSON. No `require`, `eval` or script hooks from a manifest.
- External links are opened in the system browser; in-app navigation is denied.
- A Content-Security-Policy forbids remote scripts and inline scripts in production.
- The app never asks for administrator/root privileges.
- Server processes inherit the user's environment; they are not containerised. HostHive isolates them by folder,
  working directory and process tree, not by OS user.

### What is intentionally not protected

- A malicious game server binary has the same permissions as your user account. Only install server files from
  official/first-party sources.
- A malicious community module can still cause harm through the commands and URLs it declares. Review modules
  before adding them.
- Local malware with your user privileges can read HostHive's data. HostHive does not encrypt worlds or tokens.

## Supported versions

Security fixes land on the latest minor release. There are no LTS branches.
