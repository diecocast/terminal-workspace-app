import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Icon } from "../lib/icons";

export function Titlebar() {
  const [maximized, setMaximized] = useState(false);
  const win = getCurrentWindow();

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    win.isMaximized().then(setMaximized).catch(() => {});
    win
      .onResized(() => {
        win.isMaximized().then(setMaximized).catch(() => {});
      })
      .then((u) => {
        unlisten = u;
      })
      .catch(() => {});
    return () => unlisten?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="titlebar" data-tauri-drag-region>
      <div className="titlebar-left" data-tauri-drag-region>
        <span className="app-mark">
          <Icon name="terminal" size={15} />
        </span>
        <span className="app-name">Terminal Workspace</span>
      </div>

      <div className="titlebar-controls">
        <button className="win-btn" title="Minimize" onClick={() => win.minimize()}>
          <Icon name="minimize" size={15} />
        </button>
        <button
          className="win-btn"
          title={maximized ? "Restore" : "Maximize"}
          onClick={() => win.toggleMaximize()}
        >
          <Icon name={maximized ? "restore" : "maximize"} size={13} />
        </button>
        <button className="win-btn close" title="Close" onClick={() => win.close()}>
          <Icon name="close" size={15} />
        </button>
      </div>
    </div>
  );
}
