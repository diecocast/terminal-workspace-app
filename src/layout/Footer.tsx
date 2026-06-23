import { useStore } from "../store/workspaceStore";

export function Footer() {
  const activeWsId = useStore((s) => s.activeWorkspaceId);
  const ws = useStore((s) => s.workspaces[activeWsId]);
  const terminals = useStore((s) => s.terminals);

  const active = ws?.activeTerminalId ? terminals[ws.activeTerminalId] : undefined;
  const all = Object.values(terminals);
  const running = all.filter((t) => t.status === "running").length;

  return (
    <footer className="footer">
      <div className="footer-left">
        {active ? (
          <>
            <span className={`status-dot status-${active.status}`} />
            <span className="footer-name">{active.title}</span>
            <span className="footer-dim">{active.kind}</span>
          </>
        ) : (
          <span className="footer-dim">No active terminal</span>
        )}
      </div>
      <div className="footer-right">
        <span className="footer-dim">
          {all.length} {all.length === 1 ? "terminal" : "terminals"} · {running} running
        </span>
        <span className="footer-sep" />
        <span className="footer-dim">Terminal Workspace v0.1.0</span>
      </div>
    </footer>
  );
}
