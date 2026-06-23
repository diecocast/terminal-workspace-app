import { useEffect } from "react";
import { useStore } from "../store/workspaceStore";
import { launchClaude } from "../lib/launch";

/**
 * Global keyboard shortcuts. App actions use Ctrl/Cmd+Shift (or Ctrl/Cmd+digit)
 * so they never steal control characters from a focused terminal (Ctrl+C,
 * Ctrl+W word-delete, Ctrl+K kill-line, …). Listener runs in the capture phase
 * so it fires before xterm sees the event.
 */
export function useShortcuts() {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const s = useStore.getState();
      const ws = s.workspaces[s.activeWorkspaceId];

      if (e.shiftKey) {
        const k = e.key.toLowerCase();
        const stop = () => {
          e.preventDefault();
          e.stopPropagation();
        };
        switch (k) {
          case "p":
            stop();
            s.togglePalette();
            return;
          case "t": {
            stop();
            launchClaude();
            return;
          }
          case "enter": {
            stop();
            launchClaude();
            return;
          }
          case "w":
            if (ws?.activeTerminalId) {
              stop();
              s.closeTerminal(ws.activeTerminalId);
            }
            return;
          case "l":
            if (ws) {
              stop();
              s.toggleLayout(ws.id);
            }
            return;
          case "n":
            stop();
            s.createWorkspace();
            return;
          case "]":
          case "}":
            stop();
            s.cycleTerminal(1);
            return;
          case "[":
          case "{":
            stop();
            s.cycleTerminal(-1);
            return;
          default:
            return;
        }
      } else if (e.key >= "1" && e.key <= "9") {
        const idx = parseInt(e.key, 10) - 1;
        if (s.workspaceOrder[idx]) {
          e.preventDefault();
          e.stopPropagation();
          s.setActiveWorkspace(s.workspaceOrder[idx]);
        }
      }
    };

    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, []);
}
