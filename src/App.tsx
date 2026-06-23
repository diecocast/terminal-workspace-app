import { useEffect } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { onAction } from "@tauri-apps/plugin-notification";
import { useStore } from "./store/workspaceStore";
import { detectShells } from "./ipc/pty";
import { injectIntoTerminal } from "./terminal/registry";
import { quotePaths } from "./lib/paths";
import { initNotifications, workspaceForNotification } from "./lib/notify";
import { startRemoteBridge } from "./remote/bridge";
import { Titlebar } from "./layout/Titlebar";
import { Sidebar } from "./layout/Sidebar";
import { TopBar } from "./layout/TopBar";
import { Footer } from "./layout/Footer";
import { WorkspaceView } from "./layout/WorkspaceView";
import { CommandPalette } from "./layout/CommandPalette";
import { WorkspaceSettings } from "./layout/WorkspaceSettings";
import { WorkspacePicker } from "./layout/WorkspacePicker";
import { useShortcuts } from "./hooks/useShortcuts";

export default function App() {
  const theme = useStore((s) => s.theme);
  const setShells = useStore((s) => s.setShells);
  const order = useStore((s) => s.workspaceOrder);
  const activeId = useStore((s) => s.activeWorkspaceId);
  const paletteOpen = useStore((s) => s.paletteOpen);
  const editingWorkspaceId = useStore((s) => s.editingWorkspaceId);
  const directoryPickerOpen = useStore((s) => s.directoryPickerOpen);

  useShortcuts();

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    detectShells()
      .then(setShells)
      .catch(() => {});
  }, [setShells]);

  // Remote bridge: connect outbound to the VPS relay as the authoritative agent.
  useEffect(() => {
    startRemoteBridge();
  }, []);

  // Track window focus (used to decide whether a finished workspace is "unseen").
  useEffect(() => {
    const win = getCurrentWindow();
    win.isFocused().then((f) => useStore.getState().setWindowFocused(f)).catch(() => {});
    let un: (() => void) | undefined;
    let disposed = false;
    win
      .onFocusChanged(({ payload }) => useStore.getState().setWindowFocused(payload))
      .then((fn) => {
        if (disposed) fn();
        else un = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (un) un();
    };
  }, []);

  // Desktop notifications: request permission once, and on a notification click
  // jump to the workspace that finished (and focus the window).
  useEffect(() => {
    void initNotifications();
    let cleanup: (() => void) | undefined;
    let disposed = false;
    onAction((notification: { id?: number }) => {
      const wsId =
        notification.id != null ? workspaceForNotification(notification.id) : undefined;
      if (wsId) useStore.getState().setActiveWorkspace(wsId);
      getCurrentWindow().setFocus().catch(() => {});
    })
      .then((listener: unknown) => {
        const stop = () => {
          try {
            (listener as { unregister?: () => void })?.unregister?.();
          } catch {
            /* ignore */
          }
        };
        if (disposed) stop();
        else cleanup = stop;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (cleanup) cleanup();
    };
  }, []);

  // Drag a file onto a terminal → insert its path (like a normal terminal).
  // Tauri intercepts OS file drops (dragDropEnabled), so we hit-test the drop
  // point to the terminal under it, falling back to the active terminal.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type !== "drop") return;
        const paths = event.payload.paths;
        if (!paths || paths.length === 0) return;

        const dpr = window.devicePixelRatio || 1;
        const x = event.payload.position.x / dpr;
        const y = event.payload.position.y / dpr;
        const el = document.elementFromPoint(x, y);
        const host = el?.closest("[data-terminal-id]") as HTMLElement | null;

        let id = host?.getAttribute("data-terminal-id") ?? undefined;
        if (!id) {
          const s = useStore.getState();
          id = s.workspaces[s.activeWorkspaceId]?.activeTerminalId;
        }
        if (id) injectIntoTerminal(id, quotePaths(paths) + " ");
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <div className="app">
      <Titlebar />
      <div className="body">
        <Sidebar />
        <main className="main">
          <TopBar />
          <div className="canvas">
            {/* Every workspace stays mounted so its terminals/PTYs survive
                switching. Only the active one is shown. */}
            {order.map((id) => (
              <WorkspaceView key={id} workspaceId={id} active={id === activeId} />
            ))}
          </div>
          <Footer />
        </main>
      </div>
      {paletteOpen && <CommandPalette />}
      {editingWorkspaceId && <WorkspaceSettings key={editingWorkspaceId} />}
      {directoryPickerOpen && <WorkspacePicker />}
    </div>
  );
}
