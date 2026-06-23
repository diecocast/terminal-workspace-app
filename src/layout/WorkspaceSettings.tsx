import { useState, type CSSProperties } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useStore } from "../store/workspaceStore";
import { Icon, type IconName } from "../lib/icons";
import type { ClaudeAccount } from "../store/types";

/**
 * Modal to edit a workspace: rename it and pick the folder its terminals open
 * in. The chosen folder becomes the default `cwd` for every new terminal in the
 * workspace (Claude Code included) — see `lib/launch.ts`.
 */
export function WorkspaceSettings() {
  const id = useStore((s) => s.editingWorkspaceId);
  const ws = useStore((s) => (id ? s.workspaces[id] : undefined));
  const renameWorkspace = useStore((s) => s.renameWorkspace);
  const setWorkspaceCwd = useStore((s) => s.setWorkspaceCwd);
  const setClaudeAccount = useStore((s) => s.setWorkspaceClaudeAccount);
  const close = useStore((s) => s.closeWorkspaceSettings);
  const hasWork = useStore((s) => s.shells.some((x) => x.id === "claude-work"));

  const [name, setName] = useState(ws?.name ?? "");
  const [cwd, setCwd] = useState(ws?.cwd ?? "");
  const [account, setAccount] = useState<ClaudeAccount>(
    ws?.claudeAccount ?? "personal"
  );

  if (!id || !ws) return null;

  const save = () => {
    renameWorkspace(id, name);
    setWorkspaceCwd(id, cwd);
    setClaudeAccount(id, account);
    close();
  };

  const browse = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        defaultPath: cwd || undefined,
        title: "Select workspace folder",
      });
      if (typeof selected === "string") setCwd(selected);
    } catch {
      /* user cancelled or dialog unavailable — keep current value */
    }
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") save();
    if (e.key === "Escape") close();
  };

  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div className="modal-card" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="ws-chip sm" style={{ ["--c"]: ws.color } as CSSProperties}>
            <Icon name={(ws.icon as IconName) || "layers"} size={14} />
          </span>
          <span className="modal-title">Workspace settings</span>
          <button className="icon-btn" onClick={close} title="Close">
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="field">
          <label className="field-label">Name</label>
          <input
            className="field-input"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={onKey}
            placeholder="Workspace name"
          />
        </div>

        <div className="field">
          <label className="field-label">Folder</label>
          <p className="field-hint">
            New terminals — including Claude Code — open here. Leave empty to use
            your home folder.
          </p>
          <div className="path-row">
            <input
              className="field-input mono"
              value={cwd}
              onChange={(e) => setCwd(e.target.value)}
              onKeyDown={onKey}
              placeholder="No folder set"
              spellCheck={false}
            />
            <button className="btn btn-ghost" onClick={browse}>
              <Icon name="folder" size={15} />
              Browse…
            </button>
            {cwd && (
              <button
                className="btn btn-ghost icon-only"
                onClick={() => setCwd("")}
                title="Clear folder"
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
        </div>

        {hasWork && (
          <div className="field">
            <label className="field-label">Claude account</label>
            <p className="field-hint">
              Which Claude this workspace starts. Personal runs <code>claude</code>;
              Work runs <code>claude-work</code>.
            </p>
            <div className="seg">
              <button
                className={`seg-btn${account === "personal" ? " active" : ""}`}
                onClick={() => setAccount("personal")}
              >
                <Icon name="user" size={15} />
                Personal
              </button>
              <button
                className={`seg-btn${account === "work" ? " active" : ""}`}
                onClick={() => setAccount("work")}
              >
                <Icon name="briefcase" size={15} />
                Work
              </button>
            </div>
          </div>
        )}

        <div className="form-actions">
          <button className="btn btn-ghost" onClick={close}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
