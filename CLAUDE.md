# CLAUDE.md

Context for Claude Code (and humans) working on this repository.

## What this is

**Terminal Workspace** — a beautiful cross-platform desktop app to manage many
real terminals organized into workspaces. Create workspaces; inside each, open as
many PTY-backed terminals as you want (Claude Code, PowerShell, cmd, Git Bash, or
any custom command), arranged in an auto-tiling grid or as tabs.

**Stack:** Tauri 2 (Rust backend) + React 19 + TypeScript + xterm.js (frontend) +
`portable-pty` for real PTYs (ConPTY on Windows). Output streams from Rust to the
UI over a Tauri IPC `Channel`.

## Commands

```bash
npm install            # install frontend deps (also resolves @tauri-apps/*)
npm run tauri dev      # run the app with hot reload (builds Rust + opens window)
npm run tauri build    # produce an installer / .exe (src-tauri/target/release)

npm run build          # frontend-only: tsc typecheck + vite build
cargo check --manifest-path src-tauri/Cargo.toml   # Rust typecheck only
```

## Prerequisites (per machine)

- **Node 18+** and **Rust stable** (via rustup).
- **Windows:** install **Microsoft C++ Build Tools** (the MSVC linker) and use the
  **MSVC** Rust toolchain — this is the officially supported Tauri setup:
  ```
  rustup default stable-x86_64-pc-windows-msvc
  ```
  WebView2 ships with Windows 10/11. See the troubleshooting note below if you are
  stuck on the `windows-gnu` toolchain.
- **macOS:** Xcode Command Line Tools. **Linux:** the standard Tauri webkit2gtk deps.

## Architecture

```
src-tauri/                         Rust backend (Tauri 2)
  src/pty.rs                       PTY manager — the core:
                                     • PtyManager { DashMap<id, TerminalHandle> }
                                     • create(): open PTY, spawn program, start a
                                       reader thread that streams output over a
                                       per-terminal Channel<PtyEvent>
                                     • write / resize / kill / kill_all
                                     • detect_shells(): discover Claude/PowerShell/…
                                     • #[tauri::command] wrappers
  src/lib.rs                       Builder wiring, manages Arc<PtyManager>,
                                     kills terminals on app exit
  src/main.rs                      entry point
  tauri.conf.json                  frameless window (decorations:false), label "main"
  capabilities/default.json        core + window-control permissions

src/                               React + TypeScript frontend
  main.tsx                         mounts <App/> (NO StrictMode — would double-spawn PTYs),
                                     imports xterm.css + tokens.css + components.css
  App.tsx                          app shell; renders ALL workspaces (keep-alive),
                                     shows only the active one
  terminal/TerminalView.tsx        one xterm instance <-> one Rust PTY:
                                     Channel output -> term.write, term.onData ->
                                     terminal_write, ResizeObserver+FitAddon -> resize,
                                     WebGL renderer (DOM fallback), keep-alive on hide
  layout/                          Titlebar (custom window controls), Sidebar
                                     (workspaces), TopBar (layout toggle + New terminal),
                                     Footer, WorkspaceView (grid/tabs/maximize), PaneFrame,
                                     TabStrip, NewTerminalMenu, CommandPalette
  store/workspaceStore.ts          zustand store (workspaces, terminals, theme);
                                     persists workspace metadata + theme (never live PTYs)
  ipc/pty.ts                       typed invoke wrappers + Channel
  styles/, theme/                  design tokens (CSS vars) + xterm color theme
  lib/icons.tsx, lib/launch.ts     inline SVG icons; helpers to launch terminals
  hooks/useShortcuts.ts            global keyboard shortcuts
```

## Conventions / invariants (don't break these)

- **PTY event wire shape (Rust is source of truth):** `PtyEvent` is
  `#[serde(tag = "type")]` → `{ "type": "output", "data": "<base64>" }` or
  `{ "type": "exit", "code": <int|null> }`. Frontend checks `event.type`.
- **Output is base64** over the Channel (a fixed-size read can split a UTF-8
  codepoint; base64 keeps bytes lossless). Decode to `Uint8Array` before
  `term.write`. Input is sent as a plain string via `terminal_write`.
- **Command arg names:** `terminal_create({ options, onEvent })`,
  `terminal_write({ id, data })`, `terminal_resize({ id, cols, rows })`,
  `terminal_kill({ id })`. Tauri maps camelCase `onEvent` → snake `on_event`.
- **Keep-alive:** every workspace and every terminal stays mounted; visibility is
  toggled with CSS `display`. Never conditionally unmount a `TerminalView` to hide
  it — that kills its PTY. Closing a terminal (store removal) is what unmounts+kills.
- **No React StrictMode** (it double-invokes effects → duplicate PTYs).
- **Shortcuts use `Ctrl/Cmd + Shift`** (or `Ctrl/Cmd + digit`) so they never steal
  terminal control keys (Ctrl+C, Ctrl+W, Ctrl+K). The listener is capture-phase.

## Troubleshooting: Windows `windows-gnu` toolchain

If `rustc -vV` shows `host: x86_64-pc-windows-gnu` and builds fail with
`error calling dlltool 'dlltool.exe': program not found` or `dlltool: CreateProcess`,
the gnu toolchain lacks a working dlltool/assembler. **Recommended:** install the
MSVC C++ Build Tools and `rustup default stable-x86_64-pc-windows-msvc`.

A stopgap that lets dependencies compile under gnu (use LLVM's self-contained
dlltool) — note this alone may still leave gnu linking unstable, MSVC is preferred:
```bash
rustup component add llvm-tools
cp "$(rustc --print sysroot)/lib/rustlib/x86_64-pc-windows-gnu/bin/llvm-ar.exe" \
   ~/.cargo/bin/dlltool.exe        # llvm-ar acts as llvm-dlltool when named "dlltool"
```
