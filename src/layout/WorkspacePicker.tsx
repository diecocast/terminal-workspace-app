import { type CSSProperties } from "react";
import { useStore } from "../store/workspaceStore";
import { Icon, type IconName } from "../lib/icons";

/**
 * "Today's directories" picker: choose which workspaces show in the sidebar.
 * Hidden ones stay here (and keep running in the background) so they can be
 * brought back any time. See `Workspace.hidden` + `setWorkspaceHidden`.
 */
export function WorkspacePicker() {
  const order = useStore((s) => s.workspaceOrder);
  const workspaces = useStore((s) => s.workspaces);
  const activeId = useStore((s) => s.activeWorkspaceId);
  const setHidden = useStore((s) => s.setWorkspaceHidden);
  const close = useStore((s) => s.toggleDirectoryPicker);

  const visibleCount = order.filter((id) => !workspaces[id]?.hidden).length;

  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div className="modal-card wide" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-title">Directorios de hoy</span>
          <button className="icon-btn" onClick={close} title="Cerrar">
            <Icon name="close" size={16} />
          </button>
        </div>
        <p className="field-hint" style={{ margin: 0 }}>
          Elige qué workspaces ver hoy en la barra lateral. Los ocultos siguen
          aquí y sus terminales/Claude siguen vivos en segundo plano.
        </p>

        <div className="picker-toolbar">
          <span className="picker-counter">
            {visibleCount} / {order.length} visibles
          </span>
          <div className="pane-spacer" />
          <button
            className="btn btn-ghost"
            onClick={() => order.forEach((id) => setHidden(id, false))}
          >
            Mostrar todos
          </button>
          <button
            className="btn btn-ghost"
            onClick={() =>
              order.forEach((id) => id !== activeId && setHidden(id, true))
            }
          >
            Ocultar todos
          </button>
        </div>

        <div className="picker-list">
          {order.map((id) => {
            const ws = workspaces[id];
            if (!ws) return null;
            const hidden = !!ws.hidden;
            return (
              <div key={id} className={`picker-row${hidden ? " is-hidden" : ""}`}>
                <span
                  className="ws-chip sm"
                  style={{ ["--c"]: ws.color } as CSSProperties}
                >
                  <Icon name={(ws.icon as IconName) || "layers"} size={14} />
                </span>
                <div className="picker-meta">
                  <span className="picker-name">{ws.name}</span>
                  <span className="picker-path">{ws.cwd || "Sin carpeta"}</span>
                </div>
                <button
                  className={`btn ${hidden ? "btn-ghost" : "btn-primary"} icon-only`}
                  title={hidden ? "Mostrar hoy" : "Ocultar"}
                  onClick={() => setHidden(id, !hidden)}
                >
                  <Icon name={hidden ? "eyeOff" : "eye"} size={15} />
                </button>
              </div>
            );
          })}
        </div>

        <div className="form-actions">
          <button className="btn btn-primary" onClick={close}>
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
