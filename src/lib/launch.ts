import { useStore } from "../store/workspaceStore";
import type { ClaudeAccount, ShellPreset, TerminalKind } from "../store/types";

/** Launch a terminal from a detected shell preset into the active workspace. */
export function launchPreset(preset: ShellPreset): string {
  const s = useStore.getState();
  const wsId = s.activeWorkspaceId;
  const ws = s.workspaces[wsId];
  const kind: TerminalKind = preset.kind === "claude" ? "claude" : "shell";
  return s.createTerminal(wsId, {
    title: preset.label,
    kind,
    spec: {
      shell: preset.path || preset.id,
      args: preset.args.length ? preset.args : undefined,
      cwd: ws?.cwd,
    },
  });
}

/**
 * Launch Claude Code using the right account. Defaults to the active
 * workspace's `claudeAccount`; pass `account` to override. Picks the `claude`
 * (personal) or `claude-work` preset, falling back to whichever Claude is
 * available, then to the default shell if Claude isn't installed.
 */
export function launchClaude(account?: ClaudeAccount): string | null {
  const s = useStore.getState();
  const wsId = s.activeWorkspaceId;
  const ws = s.workspaces[wsId];
  const acct: ClaudeAccount = account ?? ws?.claudeAccount ?? "personal";
  const wantId = acct === "work" ? "claude-work" : "claude";

  const preset =
    s.shells.find((x) => x.id === wantId) ??
    s.shells.find((x) => x.kind === "claude");
  if (!preset) return launchDefaultShell();

  const isWork = preset.id === "claude-work";
  return s.createTerminal(wsId, {
    title: isWork ? "Claude Code · Work" : "Claude Code",
    kind: "claude",
    spec: {
      shell: preset.path || preset.id,
      args: preset.args.length ? preset.args : undefined,
      cwd: ws?.cwd,
    },
  });
}

/** Launch the platform default shell. */
export function launchDefaultShell(): string {
  const s = useStore.getState();
  const wsId = s.activeWorkspaceId;
  const ws = s.workspaces[wsId];
  return s.createTerminal(wsId, {
    title: "Shell",
    kind: "shell",
    spec: { cwd: ws?.cwd },
  });
}

/** Launch a custom command. */
export function launchCustom(command: string, argsStr: string, cwd: string): string | null {
  const cmd = command.trim();
  if (!cmd) return null;
  const s = useStore.getState();
  const wsId = s.activeWorkspaceId;
  const ws = s.workspaces[wsId];
  const args = argsStr.trim() ? argsStr.trim().split(/\s+/) : undefined;
  return s.createTerminal(wsId, {
    title: cmd.split(/[\\/]/).pop() || cmd,
    kind: "custom",
    spec: { shell: cmd, args, cwd: cwd.trim() || ws?.cwd },
  });
}
