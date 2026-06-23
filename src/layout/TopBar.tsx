import { useRef, useState, type CSSProperties } from "react";
import { useStore } from "../store/workspaceStore";
import { Icon, type IconName } from "../lib/icons";
import { NewTerminalMenu } from "./NewTerminalMenu";

const WS_ICON: Record<string, IconName> = {
  layers: "layers",
  rocket: "rocket",
  folder: "folder",
  bolt: "bolt",
  beaker: "beaker",
  globe: "globe",
  cube: "cube",
  spark: "spark",
};

export function TopBar() {
  const activeId = useStore((s) => s.activeWorkspaceId);
  const ws = useStore((s) => s.workspaces[activeId]);
  const setLayout = useStore((s) => s.setLayout);
  const togglePalette = useStore((s) => s.togglePalette);
  const [menuOpen, setMenuOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);

  if (!ws) return null;
  const count = ws.terminalIds.length;

  return (
    <header className="topbar">
      <div className="topbar-left">
        <span
          className="ws-chip sm"
          style={{ ["--c"]: ws.color } as unknown as CSSProperties}
        >
          <Icon name={WS_ICON[ws.icon] || "layers"} size={14} />
        </span>
        <span className="topbar-title">{ws.name}</span>
        <span className="topbar-sub">
          {count} {count === 1 ? "terminal" : "terminals"}
        </span>
      </div>

      <div className="topbar-right">
        <div className="segmented">
          <button
            className={ws.layout === "grid" ? "active" : ""}
            onClick={() => setLayout(ws.id, "grid")}
            title="Tiled grid"
          >
            <Icon name="grid" size={15} />
            <span>Grid</span>
          </button>
          <button
            className={ws.layout === "tabs" ? "active" : ""}
            onClick={() => setLayout(ws.id, "tabs")}
            title="Tabs"
          >
            <Icon name="tabs" size={15} />
            <span>Tabs</span>
          </button>
        </div>

        <button className="pill" onClick={() => togglePalette()} title="Command palette">
          <Icon name="command" size={14} />
          <kbd>Ctrl Shift P</kbd>
        </button>

        <div className="newterm-anchor" ref={anchorRef}>
          <button
            className="btn btn-primary"
            onClick={() => setMenuOpen((v) => !v)}
            title="New terminal"
          >
            <Icon name="plus" size={16} />
            <span>New terminal</span>
          </button>
          {menuOpen && <NewTerminalMenu onClose={() => setMenuOpen(false)} />}
        </div>
      </div>
    </header>
  );
}
