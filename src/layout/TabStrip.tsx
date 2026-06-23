import { useStore } from "../store/workspaceStore";
import { Icon } from "../lib/icons";

interface Props {
  workspaceId: string;
}

export function TabStrip({ workspaceId }: Props) {
  const ws = useStore((s) => s.workspaces[workspaceId]);
  const terminals = useStore((s) => s.terminals);
  const setActiveTerminal = useStore((s) => s.setActiveTerminal);
  const closeTerminal = useStore((s) => s.closeTerminal);
  if (!ws) return null;

  return (
    <div className="tabstrip">
      {ws.terminalIds.map((tid) => {
        const t = terminals[tid];
        if (!t) return null;
        const isActive = ws.activeTerminalId === tid;
        return (
          <button
            key={tid}
            className={`tab${isActive ? " active" : ""}${
              t.kind === "claude" ? " tab-claude" : ""
            }`}
            onClick={() => setActiveTerminal(ws.id, tid)}
          >
            <span className={`kind-icon kind-${t.kind}`}>
              <Icon name={t.kind === "claude" ? "claude" : "terminal"} size={12} />
            </span>
            <span className="tab-title">{t.title}</span>
            <span className={`status-dot status-${t.status}`} />
            <span
              className="tab-close"
              role="button"
              tabIndex={-1}
              title="Close"
              onClick={(e) => {
                e.stopPropagation();
                closeTerminal(tid);
              }}
            >
              <Icon name="close" size={11} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
