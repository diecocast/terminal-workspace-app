import { useState } from "react";
import { useStore } from "../store/workspaceStore";
import { Icon } from "../lib/icons";
import { launchCustom, launchDefaultShell, launchPreset } from "../lib/launch";

interface Props {
  onClose: () => void;
}

export function NewTerminalMenu({ onClose }: Props) {
  const shells = useStore((s) => s.shells);
  const [custom, setCustom] = useState(false);
  const [cmd, setCmd] = useState("");
  const [args, setArgs] = useState("");
  const [cwd, setCwd] = useState("");

  const claude = shells.filter((s) => s.kind === "claude");
  const rest = shells.filter((s) => s.kind !== "claude");

  const pick = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <>
      <div className="popover-backdrop" onMouseDown={onClose} />
      <div className="popover newterm" onMouseDown={(e) => e.stopPropagation()}>
        {!custom ? (
          <>
            <div className="popover-label">Claude Code</div>
            {claude.length > 0 ? (
              claude.map((p) => (
                <button
                  key={p.id}
                  className="menu-item claude"
                  onClick={() => pick(() => launchPreset(p))}
                >
                  <span className="kind-icon kind-claude">
                    <Icon name="claude" size={15} />
                  </span>
                  <span className="menu-label">{p.label}</span>
                  <kbd>Ctrl ⇧ T</kbd>
                </button>
              ))
            ) : (
              <div className="menu-empty">claude CLI not found on PATH</div>
            )}

            <div className="popover-label">Shells</div>
            {rest.map((p) => (
              <button
                key={p.id}
                className="menu-item"
                onClick={() => pick(() => launchPreset(p))}
              >
                <span className="kind-icon">
                  <Icon name="terminal" size={15} />
                </span>
                <span className="menu-label">{p.label}</span>
              </button>
            ))}
            <button className="menu-item" onClick={() => pick(() => launchDefaultShell())}>
              <span className="kind-icon">
                <Icon name="terminal" size={15} />
              </span>
              <span className="menu-label">Default shell</span>
            </button>

            <div className="popover-sep" />
            <button className="menu-item" onClick={() => setCustom(true)}>
              <span className="kind-icon">
                <Icon name="command" size={15} />
              </span>
              <span className="menu-label">Custom command…</span>
              <Icon name="chevron" size={14} style={{ transform: "rotate(-90deg)", opacity: 0.5 }} />
            </button>
          </>
        ) : (
          <div className="custom-form">
            <div className="popover-label">Custom command</div>
            <input
              autoFocus
              placeholder="Command — e.g. node, python, htop"
              value={cmd}
              onChange={(e) => setCmd(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && cmd.trim()) pick(() => launchCustom(cmd, args, cwd));
              }}
            />
            <input
              placeholder="Arguments (optional)"
              value={args}
              onChange={(e) => setArgs(e.target.value)}
            />
            <input
              placeholder="Working directory (optional)"
              value={cwd}
              onChange={(e) => setCwd(e.target.value)}
            />
            <div className="form-actions">
              <button className="btn btn-ghost" onClick={() => setCustom(false)}>
                Back
              </button>
              <button
                className="btn btn-primary"
                disabled={!cmd.trim()}
                onClick={() => pick(() => launchCustom(cmd, args, cwd))}
              >
                Launch
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
