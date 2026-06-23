import { Channel, invoke } from "@tauri-apps/api/core";

/** Mirrors the Rust `PtyEvent` enum (`#[serde(tag = "type")]`). */
export type PtyEvent =
  | { type: "output"; data: string } // base64
  | { type: "exit"; code: number | null };

export interface CreateOptions {
  shell?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  cols: number;
  rows: number;
}

export interface ShellPreset {
  id: string;
  label: string;
  path: string;
  args: string[];
  kind: string;
}

/**
 * Create a PTY-backed terminal. Output streams back through a Tauri `Channel`
 * to `onEvent`. Returns the backend terminal id used for write/resize/kill.
 */
export async function createTerminal(
  options: CreateOptions,
  onEvent: (event: PtyEvent) => void
): Promise<string> {
  const channel = new Channel<PtyEvent>();
  channel.onmessage = onEvent;
  return invoke<string>("terminal_create", { options, onEvent: channel });
}

export function writeTerminal(id: string, data: string): Promise<void> {
  return invoke("terminal_write", { id, data });
}

export function resizeTerminal(id: string, cols: number, rows: number): Promise<void> {
  return invoke("terminal_resize", { id, cols, rows });
}

export function killTerminal(id: string): Promise<void> {
  return invoke("terminal_kill", { id });
}

export function detectShells(): Promise<ShellPreset[]> {
  return invoke<ShellPreset[]>("detect_shells");
}

/**
 * File paths currently on the OS clipboard (e.g. files copied in Explorer).
 * Empty when the clipboard holds no file list. The browser hides absolute
 * paths from paste events, so we read them natively in Rust.
 */
export function readClipboardFiles(): Promise<string[]> {
  return invoke<string[]>("read_clipboard_files");
}
