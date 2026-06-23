import type { CSSProperties } from "react";
import { useStore } from "../store/workspaceStore";
import { PaneFrame } from "./PaneFrame";
import { TabStrip } from "./TabStrip";
import { Icon } from "../lib/icons";
import { launchClaude, launchDefaultShell, launchPreset } from "../lib/launch";

interface Props {
  workspaceId: string;
  active: boolean;
}

export function WorkspaceView({ workspaceId, active }: Props) {
  const ws = useStore((s) => s.workspaces[workspaceId]);
  if (!ws) return null;

  const ids = ws.terminalIds;
  const maximized =
    ws.maximizedTerminalId && ids.includes(ws.maximizedTerminalId)
      ? ws.maximizedTerminalId
      : undefined;
  const activeId =
    ws.activeTerminalId && ids.includes(ws.activeTerminalId)
      ? ws.activeTerminalId
      : ids[0];
  const single = !!maximized || ws.layout === "tabs";
  const shownId = maximized ?? (ws.layout === "tabs" ? activeId : undefined);
  const cols = Math.max(1, Math.ceil(Math.sqrt(ids.length || 1)));

  return (
    <div className="workspace-pane" style={{ display: active ? undefined : "none" }}>
      {ws.layout === "tabs" && !maximized && ids.length > 0 && (
        <TabStrip workspaceId={workspaceId} />
      )}

      {ids.length === 0 ? (
        <EmptyState />
      ) : (
        <div
          className={`deck ${single ? "single" : "grid"}`}
          style={
            single
              ? undefined
              : ({ "--cols": cols } as unknown as CSSProperties)
          }
        >
          {ids.map((tid) => (
            <div
              key={tid}
              className="pane-slot"
              style={{ display: shownId && shownId !== tid ? "none" : undefined }}
            >
              <PaneFrame
                terminalId={tid}
                visible={active && (!shownId || shownId === tid)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyState() {
  const shells = useStore((s) => s.shells);
  const claude = shells.find((s) => s.kind === "claude");
  const others = shells.filter((s) => s.kind !== "claude").slice(0, 4);

  return (
    <div className="empty-state">
      <div className="empty-glow" />
      <div className="empty-card">
        <div className="empty-icon">
          <Icon name="terminal" size={30} />
        </div>
        <h2>No terminals yet</h2>
        <p>Spin up a console to get going. Open as many as you like — they tile automatically.</p>

        <div className="empty-actions">
          {claude && (
            <button className="btn btn-primary btn-lg" onClick={() => launchClaude()}>
              <Icon name="claude" size={16} />
              New Claude Code
            </button>
          )}
          <button className="btn btn-ghost btn-lg" onClick={() => launchDefaultShell()}>
            <Icon name="terminal" size={16} />
            New Shell
          </button>
        </div>

        {others.length > 0 && (
          <div className="empty-presets">
            {others.map((p) => (
              <button key={p.id} className="chip" onClick={() => launchPreset(p)}>
                <Icon name="terminal" size={13} />
                {p.label}
              </button>
            ))}
          </div>
        )}

        <div className="empty-hint">
          Press <kbd>Ctrl</kbd>
          <kbd>Shift</kbd>
          <kbd>P</kbd> for the command palette
        </div>
      </div>
    </div>
  );
}
