import { useState, type CSSProperties } from "react";
import { useStore } from "../store/workspaceStore";
import { Icon, type IconName } from "../lib/icons";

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

export function Sidebar() {
  const order = useStore((s) => s.workspaceOrder);
  const workspaces = useStore((s) => s.workspaces);
  const activeId = useStore((s) => s.activeWorkspaceId);
  const collapsed = useStore((s) => s.sidebarCollapsed);
  const theme = useStore((s) => s.theme);
  const busyTerminals = useStore((s) => s.busyTerminals);
  const unseen = useStore((s) => s.unseenWorkspaces);
  const setActive = useStore((s) => s.setActiveWorkspace);
  const createWorkspace = useStore((s) => s.createWorkspace);
  const removeWorkspace = useStore((s) => s.removeWorkspace);
  const renameWorkspace = useStore((s) => s.renameWorkspace);
  const openSettings = useStore((s) => s.openWorkspaceSettings);
  const toggleTheme = useStore((s) => s.toggleTheme);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const openPicker = useStore((s) => s.toggleDirectoryPicker);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const commit = (id: string) => {
    if (draft.trim()) renameWorkspace(id, draft.trim());
    setEditingId(null);
  };

  // Partition: unseen (finished, not opened) float to a top group; the rest of
  // the visible (non-hidden) workspaces form today's list. Hidden + non-unseen
  // live only in the directory picker.
  const unseenIds = order.filter((id) => unseen[id] && workspaces[id]);
  const visibleIds = order.filter(
    (id) => workspaces[id] && !unseen[id] && !workspaces[id]?.hidden
  );
  const hiddenCount = order.filter(
    (id) => workspaces[id]?.hidden && !unseen[id]
  ).length;

  const renderItem = (id: string) => {
    const ws = workspaces[id];
    if (!ws) return null;
    const count = ws.terminalIds.length;
    const isActive = id === activeId;
    const processing = ws.terminalIds.some((tid) => busyTerminals[tid]);
    const isUnseen = !!unseen[id];
    return (
      <div
        key={id}
        className={`ws-item${isActive ? " active" : ""}${isUnseen ? " unseen" : ""}`}
        onClick={() => setActive(id)}
        title={ws.name}
      >
        <span
          className="ws-chip"
          style={{ ["--c"]: ws.color } as unknown as CSSProperties}
        >
          <Icon name={WS_ICON[ws.icon] || "layers"} size={15} />
        </span>
        {!collapsed &&
          (editingId === id ? (
            <input
              className="ws-name-input"
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onBlur={() => commit(id)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit(id);
                if (e.key === "Escape") setEditingId(null);
              }}
            />
          ) : (
            <span
              className="ws-name"
              onDoubleClick={(e) => {
                e.stopPropagation();
                setDraft(ws.name);
                setEditingId(id);
              }}
            >
              {ws.name}
            </span>
          ))}
        {processing && <span className="ws-spin" title="Claude está procesando…" />}
        {!collapsed && !processing && count > 0 && (
          <span className="ws-count">{count}</span>
        )}
        {!collapsed && (
          <div className="ws-actions">
            <button
              className="ws-act"
              title="Workspace settings (rename + folder)"
              onClick={(e) => {
                e.stopPropagation();
                openSettings(id);
              }}
            >
              <Icon name="settings" size={13} />
            </button>
            {order.length > 1 && (
              <button
                className="ws-act ws-del"
                title="Remove workspace"
                onClick={(e) => {
                  e.stopPropagation();
                  removeWorkspace(id);
                }}
              >
                <Icon name="close" size={12} />
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className={`sidebar${collapsed ? " collapsed" : ""}`}>
      <div className="sidebar-head">
        {!collapsed && <span className="sidebar-title">Workspaces</span>}
        <button
          className="icon-btn"
          onClick={openPicker}
          title="Directorios de hoy (mostrar/ocultar)"
        >
          <Icon name="eye" size={16} />
          {hiddenCount > 0 && <span className="hidden-badge">{hiddenCount}</span>}
        </button>
        <button className="icon-btn" onClick={toggleSidebar} title="Collapse sidebar">
          <Icon name="sidebar" size={16} />
        </button>
      </div>

      {unseenIds.length > 0 && (
        <div className="ws-group">
          {!collapsed && <div className="ws-group-label">Sin ver</div>}
          {unseenIds.map(renderItem)}
        </div>
      )}

      <div className="ws-list">
        {visibleIds.map(renderItem)}

        <button className="ws-add" onClick={() => createWorkspace()} title="New workspace">
          <span className="ws-chip ghost">
            <Icon name="plus" size={15} />
          </span>
          {!collapsed && <span>New workspace</span>}
        </button>
      </div>

      <div className="sidebar-foot">
        <button className="icon-btn" onClick={toggleTheme} title="Toggle theme">
          <Icon name={theme === "dark" ? "sun" : "moon"} size={16} />
        </button>
        {!collapsed && <span className="brand-mini">Terminal Workspace</span>}
      </div>
    </aside>
  );
}
