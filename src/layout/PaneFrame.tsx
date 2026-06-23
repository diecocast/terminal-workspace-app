import { useState } from "react";
import { useStore } from "../store/workspaceStore";
import { TerminalView } from "../terminal/TerminalView";
import { Icon } from "../lib/icons";

interface Props {
  terminalId: string;
  visible: boolean;
}

const STATUS_LABEL: Record<string, string> = {
  starting: "Starting",
  running: "Running",
  exited: "Exited",
};

export function PaneFrame({ terminalId, visible }: Props) {
  const term = useStore((s) => s.terminals[terminalId]);
  const ws = useStore((s) => (term ? s.workspaces[term.workspaceId] : undefined));
  const setActiveTerminal = useStore((s) => s.setActiveTerminal);
  const closeTerminal = useStore((s) => s.closeTerminal);
  const toggleMaximize = useStore((s) => s.toggleMaximize);
  const renameTerminal = useStore((s) => s.renameTerminal);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  if (!term || !ws) return null;
  const focused = ws.activeTerminalId === terminalId;
  const maximized = ws.maximizedTerminalId === terminalId;

  const commitRename = () => {
    if (draft.trim()) renameTerminal(terminalId, draft.trim());
    setEditing(false);
  };

  return (
    <div
      className={`pane${focused ? " focused" : ""}${
        term.kind === "claude" ? " pane-claude" : ""
      }`}
      onMouseDown={() => setActiveTerminal(ws.id, terminalId)}
    >
      <div className="pane-header">
        <span className={`kind-icon kind-${term.kind}`}>
          <Icon name={term.kind === "claude" ? "claude" : "terminal"} size={13} />
        </span>
        {editing ? (
          <input
            className="pane-title-input"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") setEditing(false);
            }}
            onMouseDown={(e) => e.stopPropagation()}
          />
        ) : (
          <span
            className="pane-title"
            title="Double-click to rename"
            onDoubleClick={() => {
              setDraft(term.title);
              setEditing(true);
            }}
          >
            {term.title}
          </span>
        )}
        <span
          className={`status-dot status-${term.status}`}
          title={STATUS_LABEL[term.status]}
        />
        <div className="pane-spacer" />
        <div className="pane-actions">
          <button
            className="pane-btn"
            title={maximized ? "Restore" : "Focus / maximize"}
            onClick={(e) => {
              e.stopPropagation();
              toggleMaximize(ws.id, terminalId);
            }}
          >
            <Icon name={maximized ? "collapse" : "expand"} size={13} />
          </button>
          <button
            className="pane-btn danger"
            title="Close terminal"
            onClick={(e) => {
              e.stopPropagation();
              closeTerminal(terminalId);
            }}
          >
            <Icon name="close" size={13} />
          </button>
        </div>
      </div>
      <div className="pane-body">
        <TerminalView
          terminalId={terminalId}
          kind={term.kind}
          shell={term.spec.shell}
          args={term.spec.args}
          cwd={term.spec.cwd}
          env={term.spec.env}
          visible={visible}
        />
      </div>
    </div>
  );
}
