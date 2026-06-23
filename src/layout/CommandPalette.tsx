import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useStore } from "../store/workspaceStore";
import { Icon, type IconName } from "../lib/icons";
import { launchDefaultShell, launchPreset } from "../lib/launch";

interface Action {
  id: string;
  label: string;
  group: string;
  icon: IconName;
  run: () => void;
}

export function CommandPalette() {
  const setPalette = useStore((s) => s.setPalette);
  const shells = useStore((s) => s.shells);
  const order = useStore((s) => s.workspaceOrder);
  const workspaces = useStore((s) => s.workspaces);

  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const actions = useMemo<Action[]>(() => {
    const list: Action[] = [];
    shells.forEach((p) =>
      list.push({
        id: "new-" + p.id,
        label: `New terminal — ${p.label}`,
        group: "Create",
        icon: p.kind === "claude" ? "claude" : "terminal",
        run: () => launchPreset(p),
      })
    );
    list.push({
      id: "new-shell",
      label: "New terminal — Default shell",
      group: "Create",
      icon: "terminal",
      run: () => launchDefaultShell(),
    });
    list.push({
      id: "new-ws",
      label: "Create new workspace",
      group: "Workspace",
      icon: "plus",
      run: () => useStore.getState().createWorkspace(),
    });
    list.push({
      id: "toggle-layout",
      label: "Toggle layout — grid / tabs",
      group: "View",
      icon: "grid",
      run: () => {
        const st = useStore.getState();
        const ws = st.workspaces[st.activeWorkspaceId];
        if (ws) st.toggleLayout(ws.id);
      },
    });
    list.push({
      id: "toggle-theme",
      label: "Toggle theme — dark / light",
      group: "View",
      icon: "moon",
      run: () => useStore.getState().toggleTheme(),
    });
    const ws = workspaces[useStore.getState().activeWorkspaceId];
    if (ws?.activeTerminalId) {
      const tid = ws.activeTerminalId;
      list.push({
        id: "close-term",
        label: "Close active terminal",
        group: "Terminal",
        icon: "close",
        run: () => useStore.getState().closeTerminal(tid),
      });
    }
    order.forEach((id) => {
      const w = workspaces[id];
      if (w) {
        list.push({
          id: "go-" + id,
          label: `Switch to workspace — ${w.name}`,
          group: "Workspace",
          icon: "layers",
          run: () => useStore.getState().setActiveWorkspace(id),
        });
      }
    });
    return list;
  }, [shells, order, workspaces]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(term) || a.group.toLowerCase().includes(term)
    );
  }, [q, actions]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => inputRef.current?.focus(), []);

  const run = (a?: Action) => {
    if (!a) return;
    a.run();
    setPalette(false);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(filtered[sel]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setPalette(false);
    }
  };

  return (
    <div className="palette-backdrop" onMouseDown={() => setPalette(false)}>
      <div className="palette" onMouseDown={(e) => e.stopPropagation()}>
        <div className="palette-input">
          <Icon name="search" size={17} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Type a command or search…"
          />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-list">
          {filtered.length === 0 && (
            <div className="palette-empty">No matching commands</div>
          )}
          {filtered.map((a, i) => (
            <button
              key={a.id}
              className={`palette-item${i === sel ? " active" : ""}`}
              onMouseEnter={() => setSel(i)}
              onClick={() => run(a)}
            >
              <span className="palette-ic">
                <Icon name={a.icon} size={16} />
              </span>
              <span className="palette-label">{a.label}</span>
              <span className="palette-group">{a.group}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
