/**
 * Lightweight registry mapping a store terminal id → an imperative handle for
 * injecting text into that terminal's PTY. The backend PTY id lives inside
 * `TerminalView` (a ref), so this lets outside code (global drag-and-drop,
 * file paste) write to a specific terminal without threading refs through props.
 */

export interface TerminalHandle {
  /** Write raw text to the PTY, exactly as if typed. */
  write: (data: string) => void;
  /** Focus the terminal so the inserted text is visible/editable. */
  focus: () => void;
  /** Resize the underlying PTY (used by remote viewers to fit their screen). */
  resize: (cols: number, rows: number) => void;
}

const handles = new Map<string, TerminalHandle>();

/** Register a terminal; returns an unregister fn for effect cleanup. */
export function registerTerminal(id: string, handle: TerminalHandle): () => void {
  handles.set(id, handle);
  return () => {
    if (handles.get(id) === handle) handles.delete(id);
  };
}

/** Inject text into a terminal (and focus it). Returns false if id is unknown. */
export function injectIntoTerminal(id: string, text: string): boolean {
  const h = handles.get(id);
  if (!h) return false;
  h.write(text);
  h.focus();
  return true;
}

/** Write raw bytes/text to a terminal's PTY without focusing (remote input). */
export function writeToTerminal(id: string, data: string): boolean {
  const h = handles.get(id);
  if (!h) return false;
  h.write(data);
  return true;
}

/** Resize a terminal's PTY by store id (remote viewer fitting its screen). */
export function resizeRegisteredTerminal(id: string, cols: number, rows: number): boolean {
  const h = handles.get(id);
  if (!h) return false;
  h.resize(cols, rows);
  return true;
}
