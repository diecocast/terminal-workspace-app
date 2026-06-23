/**
 * Remote bridge — runs ONLY in the desktop (Tauri) build. The desktop app's
 * store is the authority; this connects outbound to the VPS relay as the single
 * "agent", streams terminal output + a state snapshot to browser clients (phone),
 * and applies the intents they send back. The web portal never imports this file
 * (so the agent token never ships in the public bundle).
 *
 * Protocol over the relay (it forwards verbatim agent<->clients):
 *   agent  -> clients: {t:"snapshot",state} | {t:"out",id,b64} | {t:"replay",id,b64} | {t:"exit",id,code}
 *   client -> agent:   {t:"hello"} | {t:"sub",id} | {t:"input",id,data}
 *                      | {t:"launch",kind,account?,presetId?,workspaceId?}
 *                      | {t:"act",action,args}
 */
import { useStore } from "../store/workspaceStore";
import { writeToTerminal, resizeRegisteredTerminal } from "../terminal/registry";
import { launchClaude, launchDefaultShell, launchPreset } from "../lib/launch";
import type { ClaudeAccount } from "../store/types";

// Remote relay config comes from build-time env (Vite). Leave unset to disable
// the remote bridge entirely. See `.env.example` and the README "Remote portal".
//   VITE_RELAY_URL=wss://your-domain.example.com/agent
//   VITE_AGENT_TOKEN=<long-random-secret-shared-with-your-relay>
const env: Record<string, string | undefined> = (import.meta as any).env || {};
const RELAY_URL = env.VITE_RELAY_URL || "";
const AGENT_TOKEN = env.VITE_AGENT_TOKEN || "";

const MAX_BUFFER_BYTES = 160_000; // ~160 KB of raw scrollback per terminal

let ws: WebSocket | null = null;
let reconnectMs = 1000;
let snapshotTimer: ReturnType<typeof setTimeout> | undefined;
let started = false;
// Raw output bytes per terminal, so replay is ONE valid base64 (concatenating
// independently-encoded base64 chunks is not valid base64).
const buffers = new Map<string, Uint8Array>();

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
function bytesToB64(bytes: Uint8Array): string {
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    s += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CH)));
  }
  return btoa(s);
}

const ALLOWED_ACTIONS = new Set([
  "setActiveWorkspace",
  "setActiveTerminal",
  "closeTerminal",
  "createWorkspace",
  "removeWorkspace",
  "setWorkspaceHidden",
  "renameWorkspace",
  "toggleMaximize",
  "setLayout",
  "toggleLayout",
]);

function buildSnapshot() {
  const s = useStore.getState();
  const workspaces: Record<string, unknown> = {};
  for (const [id, w] of Object.entries(s.workspaces)) {
    workspaces[id] = {
      id: w.id,
      name: w.name,
      color: w.color,
      icon: w.icon,
      cwd: w.cwd,
      claudeAccount: w.claudeAccount,
      hidden: w.hidden,
      layout: w.layout,
      terminalIds: w.terminalIds,
      activeTerminalId: w.activeTerminalId,
    };
  }
  const terminals: Record<string, unknown> = {};
  for (const [id, t] of Object.entries(s.terminals)) {
    terminals[id] = {
      id: t.id,
      workspaceId: t.workspaceId,
      title: t.title,
      kind: t.kind,
      status: t.status,
    };
  }
  return {
    workspaceOrder: s.workspaceOrder,
    activeWorkspaceId: s.activeWorkspaceId,
    workspaces,
    terminals,
    busyTerminals: s.busyTerminals,
    unseenWorkspaces: s.unseenWorkspaces,
    shells: s.shells,
  };
}

function send(obj: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(obj));
    } catch {
      /* ignore */
    }
  }
}

function sendSnapshot() {
  send({ t: "snapshot", state: buildSnapshot() });
}

function scheduleSnapshot() {
  if (snapshotTimer) return;
  snapshotTimer = setTimeout(() => {
    snapshotTimer = undefined;
    sendSnapshot();
  }, 150);
}

/** Called by TerminalView for every PTY output chunk (base64). */
export function remoteForwardOutput(id: string, b64: string) {
  // Append to the raw ring buffer (for scrollback replay).
  const incoming = b64ToBytes(b64);
  const prev = buffers.get(id);
  let merged: Uint8Array;
  if (prev) {
    merged = new Uint8Array(prev.length + incoming.length);
    merged.set(prev);
    merged.set(incoming, prev.length);
  } else {
    merged = incoming;
  }
  if (merged.length > MAX_BUFFER_BYTES) merged = merged.slice(merged.length - MAX_BUFFER_BYTES);
  buffers.set(id, merged);
  // Live forward keeps the original (valid) base64 chunk.
  send({ t: "out", id, b64 });
}

/** Called by TerminalView when a terminal exits. */
export function remoteForwardExit(id: string, code: number | null) {
  send({ t: "exit", id, code });
  buffers.delete(id);
}

function handleClientMessage(raw: string) {
  let msg: any;
  try {
    msg = JSON.parse(raw);
  } catch {
    return;
  }
  const s = useStore.getState();
  switch (msg.t) {
    case "hello":
      sendSnapshot();
      break;
    case "sub": {
      const buf = buffers.get(msg.id);
      if (buf && buf.length) send({ t: "replay", id: msg.id, b64: bytesToB64(buf) });
      break;
    }
    case "input":
      if (typeof msg.id === "string" && typeof msg.data === "string") {
        writeToTerminal(msg.id, msg.data);
      }
      break;
    case "resize":
      if (typeof msg.id === "string" && Number.isFinite(msg.cols) && Number.isFinite(msg.rows)) {
        resizeRegisteredTerminal(msg.id, Math.max(1, msg.cols | 0), Math.max(1, msg.rows | 0));
      }
      break;
    case "launch": {
      if (typeof msg.workspaceId === "string" && s.workspaces[msg.workspaceId]) {
        s.setActiveWorkspace(msg.workspaceId);
      }
      if (msg.kind === "claude") launchClaude(msg.account as ClaudeAccount | undefined);
      else if (msg.kind === "preset" && typeof msg.presetId === "string") {
        const p = s.shells.find((x) => x.id === msg.presetId);
        if (p) launchPreset(p);
        else launchDefaultShell();
      } else launchDefaultShell();
      break;
    }
    case "create": {
      // Create a workspace from a remote client, with optional folder + account.
      const id = s.createWorkspace(typeof msg.name === "string" ? msg.name : undefined);
      if (typeof msg.cwd === "string" && msg.cwd.trim()) s.setWorkspaceCwd(id, msg.cwd.trim());
      if (msg.account === "work" || msg.account === "personal") s.setWorkspaceClaudeAccount(id, msg.account);
      s.setActiveWorkspace(id);
      break;
    }
    case "act": {
      if (ALLOWED_ACTIONS.has(msg.action)) {
        const fn = (s as unknown as Record<string, unknown>)[msg.action];
        if (typeof fn === "function") {
          try {
            (fn as (...a: unknown[]) => void)(...(Array.isArray(msg.args) ? msg.args : []));
          } catch {
            /* ignore */
          }
        }
      }
      break;
    }
  }
}

function connect() {
  try {
    ws = new WebSocket(`${RELAY_URL}?token=${encodeURIComponent(AGENT_TOKEN)}`);
  } catch {
    scheduleReconnect();
    return;
  }
  ws.onopen = () => {
    reconnectMs = 1000;
    sendSnapshot();
  };
  ws.onmessage = (e) => {
    if (typeof e.data === "string") handleClientMessage(e.data);
  };
  ws.onclose = () => {
    ws = null;
    scheduleReconnect();
  };
  ws.onerror = () => {
    try {
      ws?.close();
    } catch {
      /* ignore */
    }
  };
}

function scheduleReconnect() {
  setTimeout(connect, reconnectMs);
  reconnectMs = Math.min(reconnectMs * 2, 15000);
}

/** Start the remote bridge once (desktop app only). Disabled unless a relay
 *  URL + agent token are configured via env (VITE_RELAY_URL / VITE_AGENT_TOKEN). */
export function startRemoteBridge() {
  if (started) return;
  if (!RELAY_URL || !AGENT_TOKEN) return; // remote portal not configured
  started = true;
  // Push a snapshot whenever the authoritative store changes (throttled).
  useStore.subscribe(scheduleSnapshot);
  connect();
}
