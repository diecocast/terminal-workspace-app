//! Real PTY management backed by `portable-pty` (ConPTY on Windows).
//!
//! Each terminal owns a PTY master (for writing + resizing), the child process
//! (for killing), and a dedicated OS thread that reads the master's output and
//! streams it to the frontend over a per-terminal Tauri `Channel`. Output is
//! base64-encoded so arbitrary bytes survive the JSON IPC boundary intact
//! (a fixed-size read can split a UTF-8 codepoint — base64 keeps it lossless).

use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};

use base64::Engine;
use dashmap::DashMap;
use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use serde::{Deserialize, Serialize};
use tauri::ipc::Channel;

/// Event streamed to the frontend over a per-terminal `Channel`.
///
/// Wire shape (Rust is the source of truth):
/// `{ "type": "output", "data": "<base64>" }` or `{ "type": "exit", "code": 0 }`.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum PtyEvent {
    /// Raw PTY output, base64-encoded.
    Output { data: String },
    /// The child process exited (code may be unknown).
    Exit { code: Option<i32> },
}

/// Options sent from the frontend when creating a terminal.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateOptions {
    /// Program to run (name on PATH or absolute path). If empty/None, the
    /// platform default shell is used.
    pub shell: Option<String>,
    pub args: Option<Vec<String>>,
    pub cwd: Option<String>,
    pub env: Option<HashMap<String, String>>,
    pub cols: u16,
    pub rows: u16,
}

/// A shell/program the app discovered on this machine, offered as a preset.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellInfo {
    pub id: String,
    pub label: String,
    pub path: String,
    pub args: Vec<String>,
    /// "claude" for Claude Code, "shell" for everything else.
    pub kind: String,
}

/// Everything we keep alive for one running terminal.
///
/// `writer` and `master` come out of `portable-pty` as `Send` but not `Sync`,
/// so they live behind `Mutex` to make `TerminalHandle` (and therefore the
/// `DashMap` / `Arc<PtyManager>` Tauri manages) `Send + Sync`.
struct TerminalHandle {
    writer: Mutex<Box<dyn Write + Send>>,
    master: Mutex<Box<dyn MasterPty + Send>>,
    child: Box<dyn portable_pty::Child + Send + Sync>,
}

/// Concurrent registry of `terminal_id -> handle`.
pub struct PtyManager {
    terminals: DashMap<String, TerminalHandle>,
}

impl PtyManager {
    pub fn new() -> Self {
        Self {
            terminals: DashMap::new(),
        }
    }

    /// Open a PTY, spawn the requested program, and start streaming its output.
    /// Returns the generated terminal id.
    pub fn create(
        self: &Arc<Self>,
        opts: CreateOptions,
        on_event: Channel<PtyEvent>,
    ) -> Result<String, String> {
        let pty_system = native_pty_system();
        let size = PtySize {
            rows: opts.rows.max(1),
            cols: opts.cols.max(1),
            pixel_width: 0,
            pixel_height: 0,
        };
        let pair = pty_system.openpty(size).map_err(|e| e.to_string())?;

        // Resolve the program to launch.
        let program = match opts.shell.as_deref() {
            Some(s) if !s.is_empty() => resolve_program(s),
            _ => default_shell(),
        };

        // Windows batch files (.bat/.cmd) can't be launched directly via
        // CreateProcess — they must run through `cmd.exe /c`. (e.g. the user's
        // `claude-work.bat`, which sets CLAUDE_CONFIG_DIR then calls claude.exe.)
        let lower = program.to_lowercase();
        let is_batch = lower.ends_with(".bat") || lower.ends_with(".cmd");
        let mut cmd = if is_batch {
            let mut c = CommandBuilder::new("cmd.exe");
            c.arg("/c");
            c.arg(&program);
            c
        } else {
            CommandBuilder::new(&program)
        };
        if let Some(args) = &opts.args {
            for a in args {
                cmd.arg(a);
            }
        }

        // Working directory: requested -> else user home (only if it exists).
        let cwd = opts
            .cwd
            .clone()
            .filter(|c| !c.is_empty())
            .unwrap_or_else(home_dir);
        if std::path::Path::new(&cwd).is_dir() {
            cmd.cwd(&cwd);
        }

        // Make TUIs (incl. Claude Code) render with full color.
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        if let Some(env) = &opts.env {
            for (k, v) in env {
                cmd.env(k, v);
            }
        }

        let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
        // Drop the slave so the master read returns EOF when the child exits.
        drop(pair.slave);

        let reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
        let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

        let id = uuid::Uuid::new_v4().to_string();
        self.terminals.insert(
            id.clone(),
            TerminalHandle {
                writer: Mutex::new(writer),
                master: Mutex::new(pair.master),
                child,
            },
        );

        // Reader thread: stream output, then reap the child and emit `exit`.
        let manager = Arc::clone(self);
        let id_for_thread = id.clone();
        std::thread::Builder::new()
            .name(format!("pty-reader-{id}"))
            .spawn(move || {
                let mut reader = reader;
                // 64 KiB: `read` still returns as soon as any bytes are ready
                // (no added latency for interactive echo), but bursts of output
                // need far fewer reads / base64 encodes / IPC messages.
                let mut buf = [0u8; 65536];
                loop {
                    match reader.read(&mut buf) {
                        Ok(0) => break, // EOF: child closed its output
                        Ok(n) => {
                            let data =
                                base64::engine::general_purpose::STANDARD.encode(&buf[..n]);
                            if on_event.send(PtyEvent::Output { data }).is_err() {
                                break; // frontend channel gone
                            }
                        }
                        Err(_) => break,
                    }
                }

                // Remove first (releasing the map entry) then wait — never hold
                // the entry lock across a blocking wait().
                let code = manager
                    .terminals
                    .remove(&id_for_thread)
                    .and_then(|(_, mut handle)| handle.child.wait().ok())
                    .map(|status| status.exit_code() as i32);
                let _ = on_event.send(PtyEvent::Exit { code });
            })
            .map_err(|e| e.to_string())?;

        Ok(id)
    }

    pub fn write(&self, id: &str, data: &[u8]) -> Result<(), String> {
        if let Some(handle) = self.terminals.get(id) {
            let mut writer = handle.writer.lock().map_err(|e| e.to_string())?;
            writer.write_all(data).map_err(|e| e.to_string())?;
            writer.flush().map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) -> Result<(), String> {
        if let Some(handle) = self.terminals.get(id) {
            let master = handle.master.lock().map_err(|e| e.to_string())?;
            master
                .resize(PtySize {
                    rows: rows.max(1),
                    cols: cols.max(1),
                    pixel_width: 0,
                    pixel_height: 0,
                })
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn kill(&self, id: &str) -> Result<(), String> {
        if let Some(mut handle) = self.terminals.get_mut(id) {
            kill_child_tree(&mut handle.child);
        }
        Ok(())
    }

    /// Kill every running terminal (used on app shutdown).
    pub fn kill_all(&self) {
        for mut entry in self.terminals.iter_mut() {
            kill_child_tree(&mut entry.child);
        }
    }
}

/// Kill a child *and its descendants*. On Windows a terminal can wrap a process
/// tree (e.g. `cmd.exe /c claude-work.bat` → `claude.exe`); a plain kill of the
/// top process would orphan the rest, so we use `taskkill /T`. Falls back to a
/// direct kill if the PID is unknown or on other platforms.
fn kill_child_tree(child: &mut Box<dyn portable_pty::Child + Send + Sync>) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        if let Some(pid) = child.process_id() {
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            let _ = std::process::Command::new("taskkill")
                .args(["/PID", &pid.to_string(), "/T", "/F"])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
        }
    }
    let _ = child.kill();
}

impl Default for PtyManager {
    fn default() -> Self {
        Self::new()
    }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/// Resolve a program name to an absolute path via PATH/PATHEXT when possible.
/// Absolute paths are returned untouched.
fn resolve_program(prog: &str) -> String {
    let p = std::path::Path::new(prog);
    if p.is_absolute() {
        return prog.to_string();
    }
    which::which(prog)
        .map(|pb| pb.to_string_lossy().into_owned())
        .unwrap_or_else(|_| prog.to_string())
}

fn home_dir() -> String {
    #[cfg(windows)]
    {
        std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into())
    }
    #[cfg(not(windows))]
    {
        std::env::var("HOME").unwrap_or_else(|_| ".".into())
    }
}

#[cfg(windows)]
fn default_shell() -> String {
    which::which("pwsh")
        .or_else(|_| which::which("powershell"))
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|_| "cmd.exe".into())
}

#[cfg(not(windows))]
fn default_shell() -> String {
    std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".into())
}

/// Discover shells/programs available on this machine, in presentation order.
pub fn detect_available_shells() -> Vec<ShellInfo> {
    let mut out: Vec<ShellInfo> = Vec::new();

    // Claude Code is the headliner preset. Detect both the personal `claude`
    // and the work `claude-work` commands when present — a workspace picks
    // which one to launch via its account type (see `lib/launch.ts`).
    let has_work = which::which("claude-work").is_ok();
    if let Ok(p) = which::which("claude") {
        out.push(ShellInfo {
            id: "claude".into(),
            label: if has_work { "Claude Code · Personal".into() } else { "Claude Code".into() },
            path: p.to_string_lossy().into_owned(),
            args: vec![],
            kind: "claude".into(),
        });
    }
    if let Ok(p) = which::which("claude-work") {
        out.push(ShellInfo {
            id: "claude-work".into(),
            label: "Claude Code · Work".into(),
            path: p.to_string_lossy().into_owned(),
            args: vec![],
            kind: "claude".into(),
        });
    }

    #[cfg(windows)]
    {
        if let Ok(p) = which::which("pwsh") {
            out.push(ShellInfo {
                id: "pwsh".into(),
                label: "PowerShell 7".into(),
                path: p.to_string_lossy().into_owned(),
                args: vec![],
                kind: "shell".into(),
            });
        }
        if let Ok(p) = which::which("powershell") {
            out.push(ShellInfo {
                id: "powershell".into(),
                label: "Windows PowerShell".into(),
                path: p.to_string_lossy().into_owned(),
                args: vec![],
                kind: "shell".into(),
            });
        }
        if let Ok(p) = which::which("cmd") {
            out.push(ShellInfo {
                id: "cmd".into(),
                label: "Command Prompt".into(),
                path: p.to_string_lossy().into_owned(),
                args: vec![],
                kind: "shell".into(),
            });
        }
        for cand in [
            "C:\\Program Files\\Git\\bin\\bash.exe",
            "C:\\Program Files\\Git\\usr\\bin\\bash.exe",
        ] {
            if std::path::Path::new(cand).exists() {
                out.push(ShellInfo {
                    id: "git-bash".into(),
                    label: "Git Bash".into(),
                    path: cand.into(),
                    args: vec!["--login".into(), "-i".into()],
                    kind: "shell".into(),
                });
                break;
            }
        }
    }

    #[cfg(not(windows))]
    {
        for (id, label, bin) in [
            ("zsh", "Zsh", "zsh"),
            ("bash", "Bash", "bash"),
            ("fish", "Fish", "fish"),
        ] {
            if let Ok(p) = which::which(bin) {
                out.push(ShellInfo {
                    id: id.into(),
                    label: label.into(),
                    path: p.to_string_lossy().into_owned(),
                    args: vec![],
                    kind: "shell".into(),
                });
            }
        }
    }

    out
}

// ---------------------------------------------------------------------------
// Tauri commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn terminal_create(
    options: CreateOptions,
    on_event: Channel<PtyEvent>,
    manager: tauri::State<'_, Arc<PtyManager>>,
) -> Result<String, String> {
    manager.inner().create(options, on_event)
}

#[tauri::command]
pub fn terminal_write(
    id: String,
    data: String,
    manager: tauri::State<'_, Arc<PtyManager>>,
) -> Result<(), String> {
    manager.write(&id, data.as_bytes())
}

#[tauri::command]
pub fn terminal_resize(
    id: String,
    cols: u16,
    rows: u16,
    manager: tauri::State<'_, Arc<PtyManager>>,
) -> Result<(), String> {
    manager.resize(&id, cols, rows)
}

#[tauri::command]
pub fn terminal_kill(
    id: String,
    manager: tauri::State<'_, Arc<PtyManager>>,
) -> Result<(), String> {
    manager.kill(&id)
}

#[tauri::command]
pub fn detect_shells() -> Vec<ShellInfo> {
    detect_available_shells()
}

/// Read file paths currently on the clipboard (Windows `CF_HDROP`), e.g. after
/// copying files in Explorer. Returns an empty list when the clipboard holds no
/// file list (plain text, an image, …). Used to paste real paths into a
/// terminal — the browser hides absolute paths from `ClipboardEvent`.
#[tauri::command]
pub fn read_clipboard_files() -> Vec<String> {
    #[cfg(windows)]
    {
        use clipboard_win::{formats, get_clipboard};
        get_clipboard(formats::FileList).unwrap_or_default()
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}
