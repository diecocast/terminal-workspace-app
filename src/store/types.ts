export type TerminalKind = "claude" | "shell" | "custom";

export type TerminalStatus = "starting" | "running" | "exited";

export interface TerminalSpec {
  /** Program name on PATH or absolute path. Undefined => platform default shell. */
  shell?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}

export interface TerminalModel {
  id: string;
  workspaceId: string;
  title: string;
  kind: TerminalKind;
  spec: TerminalSpec;
  status: TerminalStatus;
  exitCode?: number | null;
  createdAt: number;
}

export type LayoutMode = "grid" | "tabs";

export type ClaudeAccount = "personal" | "work";

export interface Workspace {
  id: string;
  name: string;
  color: string;
  icon: string;
  /** Default working directory for new terminals in this workspace. */
  cwd?: string;
  /** Which Claude command this workspace launches: `claude` vs `claude-work`. */
  claudeAccount?: ClaudeAccount;
  /** Hidden from the sidebar "today" list (still mounted; reachable via the
   * directory picker). */
  hidden?: boolean;
  layout: LayoutMode;
  terminalIds: string[];
  activeTerminalId?: string;
  /** When set, only this terminal is shown (focus mode), regardless of layout. */
  maximizedTerminalId?: string;
}

export interface ShellPreset {
  id: string;
  label: string;
  path: string;
  args: string[];
  kind: string; // "claude" | "shell"
}
