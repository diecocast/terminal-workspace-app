import { memo, useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { SearchAddon } from "@xterm/addon-search";
import { ClipboardAddon } from "@xterm/addon-clipboard";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebglAddon } from "@xterm/addon-webgl";
import { openUrl } from "@tauri-apps/plugin-opener";

import {
  createTerminal,
  killTerminal,
  readClipboardFiles,
  resizeTerminal,
  writeTerminal,
  type PtyEvent,
} from "../ipc/pty";
import { useStore } from "../store/workspaceStore";
import { getXtermTheme } from "../theme/xterm-theme";
import { registerTerminal } from "./registry";
import { quotePaths } from "../lib/paths";
import { notifyClaudeDone } from "../lib/notify";
import { remoteForwardOutput, remoteForwardExit } from "../remote/bridge";
import type { TerminalKind } from "../store/types";

interface Props {
  terminalId: string;
  kind?: TerminalKind;
  shell?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  visible: boolean;
}

/** How long Claude output must stay quiet before we treat the turn as done. */
const CLAUDE_QUIET_MS = 1200;

/** Decode standard base64 to bytes (preserves UTF-8 across read boundaries). */
function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function TerminalViewImpl({ terminalId, kind, shell, args, cwd, env, visible }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const ptyIdRef = useRef<string | null>(null);
  const disposedRef = useRef(false);

  const theme = useStore((s) => s.theme);

  // Create the terminal + PTY exactly once.
  useEffect(() => {
    const setStatus = useStore.getState().setTerminalStatus;
    const container = containerRef.current;
    if (!container) return;
    disposedRef.current = false;

    const term = new Terminal({
      fontFamily:
        "'JetBrains Mono','Cascadia Code','SF Mono',ui-monospace,Consolas,monospace",
      fontSize: 13,
      lineHeight: 1.25,
      cursorBlink: true,
      cursorStyle: "bar",
      cursorWidth: 2,
      scrollback: 10000,
      allowProposedApi: true,
      macOptionIsMeta: true,
      theme: getXtermTheme(useStore.getState().theme),
    });

    const fit = new FitAddon();
    term.loadAddon(fit);
    term.loadAddon(new SearchAddon());
    term.loadAddon(new ClipboardAddon());
    const unicode = new Unicode11Addon();
    term.loadAddon(unicode);
    term.unicode.activeVersion = "11";
    term.loadAddon(
      new WebLinksAddon((_event, uri) => {
        openUrl(uri).catch(() => {});
      })
    );

    term.open(container);

    // GPU renderer — fall back silently to the DOM renderer if unavailable
    // (e.g. too many live WebGL contexts).
    try {
      const webgl = new WebglAddon();
      webgl.onContextLoss(() => webgl.dispose());
      term.loadAddon(webgl);
    } catch {
      /* DOM renderer */
    }

    termRef.current = term;
    fitRef.current = fit;

    try {
      fit.fit();
    } catch {
      /* container may be hidden */
    }
    const cols = term.cols || 80;
    const rows = term.rows || 24;

    // --- Claude "processing → done" detection (claude terminals only) ---
    // Submitting a prompt (Enter) marks the workspace busy; the turn ends on the
    // terminal bell Claude rings, or when output stays quiet for CLAUDE_QUIET_MS.
    const isClaude = kind === "claude";
    let claudeBusy = false;
    let quietTimer: ReturnType<typeof setTimeout> | undefined;

    const endClaudeTurn = (notify: boolean) => {
      if (!claudeBusy) return;
      claudeBusy = false;
      if (quietTimer) clearTimeout(quietTimer);
      const st = useStore.getState();
      st.setTerminalBusy(terminalId, false);
      if (!notify) return;
      const wsId = st.terminals[terminalId]?.workspaceId;
      if (!wsId) return;
      const name = st.workspaces[wsId]?.name ?? "Workspace";
      void notifyClaudeDone(wsId, name);
      // Flag "unseen" unless the user is already looking at this workspace.
      if (wsId !== st.activeWorkspaceId || !st.windowFocused) st.markUnseen(wsId);
    };
    const bumpQuiet = () => {
      if (!claudeBusy) return;
      if (quietTimer) clearTimeout(quietTimer);
      quietTimer = setTimeout(() => endClaudeTurn(true), CLAUDE_QUIET_MS);
    };
    const startClaudeTurn = () => {
      if (!isClaude || claudeBusy) return;
      claudeBusy = true;
      useStore.getState().setTerminalBusy(terminalId, true);
      bumpQuiet();
    };
    if (isClaude) term.onBell(() => endClaudeTurn(true));

    const onEvent = (event: PtyEvent) => {
      if (disposedRef.current) return;
      if (event.type === "output") {
        term.write(decodeBase64(event.data));
        remoteForwardOutput(terminalId, event.data); // mirror to remote clients
        bumpQuiet();
      } else {
        endClaudeTurn(false);
        remoteForwardExit(terminalId, event.code);
        setStatus(terminalId, "exited", event.code);
        const codeText = event.code != null ? ` with code ${event.code}` : "";
        term.write(`\r\n\x1b[38;5;244m── process exited${codeText} ──\x1b[0m\r\n`);
      }
    };

    createTerminal({ shell, args, cwd, env, cols, rows }, onEvent)
      .then((id) => {
        if (disposedRef.current) {
          void killTerminal(id);
          return;
        }
        ptyIdRef.current = id;
        setStatus(terminalId, "running");
        term.onData((data) => {
          if (ptyIdRef.current) void writeTerminal(ptyIdRef.current, data);
          // Pressing Enter submits a prompt → workspace starts "processing".
          if (isClaude && data.includes("\r")) startClaudeTurn();
        });
        if (visible) term.focus();
      })
      .catch((err) => {
        term.write(`\r\n\x1b[31mFailed to start: ${String(err)}\x1b[0m\r\n`);
        setStatus(terminalId, "exited", null);
      });

    // Keep the PTY's view size in lockstep with the rendered area.
    let raf = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!termRef.current || !fitRef.current) return;
        try {
          fitRef.current.fit();
        } catch {
          return;
        }
        if (ptyIdRef.current) {
          void resizeTerminal(ptyIdRef.current, term.cols, term.rows);
        }
      });
    });
    observer.observe(container);

    return () => {
      disposedRef.current = true;
      cancelAnimationFrame(raf);
      endClaudeTurn(false);
      observer.disconnect();
      if (ptyIdRef.current) void killTerminal(ptyIdRef.current);
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      ptyIdRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live theme switching.
  useEffect(() => {
    if (termRef.current) termRef.current.options.theme = getXtermTheme(theme);
  }, [theme]);

  // Re-fit + focus when this terminal becomes visible again.
  useEffect(() => {
    if (!visible) return;
    const id = requestAnimationFrame(() => {
      const term = termRef.current;
      const fit = fitRef.current;
      if (!term || !fit) return;
      try {
        fit.fit();
      } catch {
        return;
      }
      if (ptyIdRef.current) void resizeTerminal(ptyIdRef.current, term.cols, term.rows);
      term.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [visible]);

  // Expose an imperative write/focus handle so global drag-and-drop and file
  // paste can inject paths into this terminal's PTY. Reads refs at call time,
  // so it works regardless of when the PTY finishes starting.
  useEffect(() => {
    return registerTerminal(terminalId, {
      write: (data) => {
        if (ptyIdRef.current) void writeTerminal(ptyIdRef.current, data);
      },
      focus: () => termRef.current?.focus(),
      resize: (cols, rows) => {
        // Remote viewer (phone) fits the PTY to its screen so TUIs like Claude
        // Code redraw for the narrow width instead of wrapping.
        if (ptyIdRef.current) void resizeTerminal(ptyIdRef.current, cols, rows);
      },
    });
  }, [terminalId]);

  // Paste files: when the clipboard holds files (copied in Explorer), insert
  // their real paths instead of letting xterm paste empty text. A bitmap/text
  // clipboard has no file list, so we leave normal paste untouched.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onPaste = (e: ClipboardEvent) => {
      const dt = e.clipboardData;
      const hasFiles =
        !!dt && (dt.files.length > 0 || Array.from(dt.types).includes("Files"));
      if (!hasFiles) return; // plain text — let xterm handle it
      e.preventDefault();
      e.stopPropagation();
      void readClipboardFiles().then((paths) => {
        if (paths.length && ptyIdRef.current) {
          void writeTerminal(ptyIdRef.current, quotePaths(paths) + " ");
        }
      });
    };
    el.addEventListener("paste", onPaste, true);
    return () => el.removeEventListener("paste", onPaste, true);
  }, []);

  return (
    <div className="terminal-surface" ref={containerRef} data-terminal-id={terminalId} />
  );
}

export const TerminalView = memo(
  TerminalViewImpl,
  (a, b) => a.terminalId === b.terminalId && a.visible === b.visible
);
