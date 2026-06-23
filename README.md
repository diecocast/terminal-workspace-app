# Terminal Workspace

A beautiful cross-platform desktop app to manage many real terminals organized
into **workspaces**. Create a workspace per project; inside each, open as many
PTY-backed terminals as you want (Claude Code, PowerShell, cmd, Git Bash, or any
custom command), arranged in an auto-tiling grid or as tabs.

Optionally, run a small **relay** on your own server and use the whole thing
**remotely from your phone** through an installable web app (PWA) — fully
synchronized with your desktop.

**Stack:** Tauri 2 (Rust) · React 19 + TypeScript · xterm.js · `portable-pty`
(ConPTY on Windows). Output streams from Rust to the UI over a Tauri IPC channel.

---

## Highlights

- **Workspaces** with a name, color, icon and a default **folder** — new
  terminals (Claude Code included) open there.
- **Auto-tiling grid** or **tabs**, plus a focus/maximize mode.
- **Claude Code presets** with optional separate **personal / work** accounts
  (`claude` vs a `claude-work` command).
- **Processing indicator + desktop notifications**: see when a workspace's Claude
  is working and get pinged when it finishes; an "unseen" group flags workspaces
  that answered while you were away.
- **Drag & drop / paste files** into a terminal (inserts the path).
- **"Today's directories"** picker to show only the workspaces you're using today.
- **Remote portal (optional, self-hosted):** use everything from a browser/phone
  over your own relay server, installable as a PWA.

---

## Run it with Claude Code (easiest)

Open this folder in [Claude Code](https://claude.com/claude-code) and paste:

> Set up and run this project. Install the prerequisites if needed (Node 18+ and
> the Rust stable MSVC toolchain on Windows, plus the platform build deps), run
> `npm install`, then `npm run tauri dev`, and open the app window. If anything
> fails, read the error and fix it.

Claude Code will install dependencies, build the Rust backend, and launch the app.

---

## Quick start (manual)

### Prerequisites (per machine)

- **Node 18+** and **Rust stable** (via [rustup](https://rustup.rs)).
- **Windows:** Microsoft C++ Build Tools (the MSVC linker) and the MSVC toolchain:
  `rustup default stable-x86_64-pc-windows-msvc`. WebView2 ships with Win 10/11.
- **macOS:** Xcode Command Line Tools. **Linux:** the standard Tauri
  `webkit2gtk`/build deps (see the [Tauri prerequisites](https://tauri.app/start/prerequisites/)).

### Develop

```bash
npm install          # frontend deps (also resolves @tauri-apps/*)
npm run tauri dev    # build the Rust backend + open the app with hot reload
```

### Build an installer / standalone binary

```bash
npm run tauri build  # output in src-tauri/target/release (and bundle/)
```

Other useful scripts: `npm run build` (frontend typecheck + Vite build),
`cargo check --manifest-path src-tauri/Cargo.toml` (Rust typecheck only).

---

## Remote portal (optional — use it from your phone)

The terminals always run on **your machine** (that's where your shells, repos and
Claude Code live). A tiny **relay** on a public server just forwards traffic so a
browser can reach your machine — your machine dials **out** to the relay, so you
don't open any ports at home.

```
[Your PC: desktop app]                 [Your server: relay]            [Phone browser / PWA]
 PTYs + state (authority)  ── WSS ──►   Node relay (TLS, auth)  ◄── WSS ──  same React UI (xterm)
 src/remote/bridge.ts                   server/  (this repo)               portal/  (this repo)
```

> ⚠️ **Security:** the portal exposes shell access to your machine over the
> internet. Protect it with a strong password + the agent token + TLS (all
> included), and ideally put it behind a VPN such as Tailscale/WireGuard. Never
> commit your real token/password — they live only in your `.env` files (which
> are git-ignored).

### 1) Deploy the relay (`server/`) on your server

```bash
# on the server (Node 18+):
cd server
npm install
cp .env.example .env

# generate strong secrets:
node -e "console.log('PC_AGENT_TOKEN=' + require('crypto').randomBytes(24).toString('hex'))"
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
# choose a portal password and hash it (bcryptjs is installed by `npm install`):
node -e "console.log('ADMIN_PASSWORD_HASH=' + require('bcryptjs').hashSync(process.argv[1],10))" 'your-strong-password'

# put PORT + the three values above into .env, then run it (pm2 recommended):
node server.js          # or: pm2 start server.js --name tw-relay
```

Put it behind a reverse proxy with TLS (Let's Encrypt). Example nginx config:
[`server/nginx.example.conf`](server/nginx.example.conf). The relay serves the web
portal from `server/public/`.

### 2) Build the web portal and serve it from the relay

```bash
npm run build:portal              # outputs dist-portal/
# copy the build into the relay's public dir (adjust host/path):
#   scp -r dist-portal/* user@your-server:/path/to/server/public/
```

### 3) Point the desktop app at your relay

Create a `.env` in the project root (see [`.env.example`](.env.example)):

```
VITE_RELAY_URL=wss://your-domain.example.com/agent
VITE_AGENT_TOKEN=<the PC_AGENT_TOKEN you generated>
```

Rebuild the desktop app (`npm run tauri build`). It now connects to your relay as
the "agent". Open `https://your-domain.example.com` on your phone, log in with the
portal password, and you'll see your workspaces. On iOS: **Share → Add to Home
Screen** to install it as an app.

Without a `.env`, the remote bridge stays **disabled** — the app is purely local.

---

## Project structure

```
src/                  React + TypeScript frontend (shared by desktop + portal)
  terminal/           xterm <-> PTY bridge, terminal registry
  layout/             sidebar, workspace view, panes, modals
  store/              zustand store (workspaces, terminals, theme) — the authority
  remote/bridge.ts    desktop-only: connects to the relay as the agent (env-gated)
  ipc/                typed Tauri command wrappers
src-tauri/            Rust backend (Tauri 2): src/pty.rs is the PTY manager
portal/               standalone mobile web portal (xterm over WebSocket)
server/               the relay you self-host (Node: Express + ws)
```

See [`CLAUDE.md`](CLAUDE.md) for deeper architecture notes and invariants.

---

## License

[MIT](LICENSE).
