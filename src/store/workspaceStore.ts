import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  ClaudeAccount,
  LayoutMode,
  ShellPreset,
  TerminalKind,
  TerminalModel,
  TerminalSpec,
  TerminalStatus,
  Workspace,
} from "./types";

export const WORKSPACE_COLORS = [
  "#7c5cff",
  "#3ecf8e",
  "#4aa8ff",
  "#f5b343",
  "#ff6b8b",
  "#d97757",
  "#c08cff",
  "#56d4dd",
];

const WORKSPACE_ICONS = [
  "layers",
  "rocket",
  "folder",
  "bolt",
  "beaker",
  "globe",
  "cube",
  "spark",
];

function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function makeWorkspace(name: string, index: number): Workspace {
  return {
    id: uid(),
    name,
    color: WORKSPACE_COLORS[index % WORKSPACE_COLORS.length],
    icon: WORKSPACE_ICONS[index % WORKSPACE_ICONS.length],
    claudeAccount: "personal",
    layout: "grid",
    terminalIds: [],
    activeTerminalId: undefined,
    maximizedTerminalId: undefined,
  };
}

interface State {
  workspaces: Record<string, Workspace>;
  workspaceOrder: string[];
  activeWorkspaceId: string;
  terminals: Record<string, TerminalModel>;
  shells: ShellPreset[];
  theme: "dark" | "light";
  paletteOpen: boolean;
  sidebarCollapsed: boolean;
  /** Workspace whose settings modal is open (name + folder). Ephemeral UI. */
  editingWorkspaceId: string | null;
  /** Directory picker modal (choose which workspaces to show today). Ephemeral. */
  directoryPickerOpen: boolean;
  /** Claude terminals currently processing a prompt (terminalId → true). Ephemeral. */
  busyTerminals: Record<string, boolean>;
  /** Workspaces that finished a Claude turn the user hasn't opened yet. Ephemeral. */
  unseenWorkspaces: Record<string, boolean>;
  /** Whether the app window currently has OS focus. Ephemeral. */
  windowFocused: boolean;

  setShells: (list: ShellPreset[]) => void;
  setTheme: (t: "dark" | "light") => void;
  toggleTheme: () => void;
  setPalette: (open: boolean) => void;
  togglePalette: () => void;
  toggleSidebar: () => void;
  toggleDirectoryPicker: () => void;
  setTerminalBusy: (terminalId: string, busy: boolean) => void;
  markUnseen: (workspaceId: string) => void;
  setWindowFocused: (focused: boolean) => void;
  setWorkspaceHidden: (id: string, hidden: boolean) => void;

  createWorkspace: (name?: string) => string;
  removeWorkspace: (id: string) => void;
  renameWorkspace: (id: string, name: string) => void;
  setWorkspaceCwd: (id: string, cwd?: string) => void;
  setWorkspaceClaudeAccount: (id: string, account: ClaudeAccount) => void;
  openWorkspaceSettings: (id: string) => void;
  closeWorkspaceSettings: () => void;
  setActiveWorkspace: (id: string) => void;
  setLayout: (id: string, mode: LayoutMode) => void;
  toggleLayout: (id: string) => void;
  cycleWorkspace: (dir: 1 | -1) => void;

  createTerminal: (
    workspaceId: string,
    opts: { title: string; kind: TerminalKind; spec: TerminalSpec }
  ) => string;
  closeTerminal: (id: string) => void;
  setActiveTerminal: (workspaceId: string, terminalId: string) => void;
  cycleTerminal: (dir: 1 | -1) => void;
  renameTerminal: (id: string, title: string) => void;
  setTerminalStatus: (
    id: string,
    status: TerminalStatus,
    exitCode?: number | null
  ) => void;
  toggleMaximize: (workspaceId: string, terminalId: string) => void;
}

const firstWorkspace = makeWorkspace("General", 0);

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      workspaces: { [firstWorkspace.id]: firstWorkspace },
      workspaceOrder: [firstWorkspace.id],
      activeWorkspaceId: firstWorkspace.id,
      terminals: {},
      shells: [],
      theme: "dark",
      paletteOpen: false,
      sidebarCollapsed: false,
      editingWorkspaceId: null,
      directoryPickerOpen: false,
      busyTerminals: {},
      unseenWorkspaces: {},
      windowFocused: true,

      setShells: (list) => set({ shells: list }),
      setTheme: (t) => set({ theme: t }),
      toggleTheme: () => set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
      setPalette: (open) => set({ paletteOpen: open }),
      togglePalette: () => set((s) => ({ paletteOpen: !s.paletteOpen })),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleDirectoryPicker: () =>
        set((s) => ({ directoryPickerOpen: !s.directoryPickerOpen })),

      setTerminalBusy: (terminalId, busy) =>
        set((s) => {
          if (!!s.busyTerminals[terminalId] === busy) return s;
          const busyTerminals = { ...s.busyTerminals };
          if (busy) busyTerminals[terminalId] = true;
          else delete busyTerminals[terminalId];
          return { busyTerminals };
        }),

      markUnseen: (workspaceId) =>
        set((s) =>
          s.unseenWorkspaces[workspaceId]
            ? s
            : { unseenWorkspaces: { ...s.unseenWorkspaces, [workspaceId]: true } }
        ),

      setWindowFocused: (focused) => set({ windowFocused: focused }),

      setWorkspaceHidden: (id, hidden) =>
        set((s) => {
          const ws = s.workspaces[id];
          if (!ws || !!ws.hidden === hidden) return s;
          const workspaces = { ...s.workspaces, [id]: { ...ws, hidden } };
          // If hiding the active workspace, jump to the first still-visible one.
          let activeWorkspaceId = s.activeWorkspaceId;
          if (hidden && activeWorkspaceId === id) {
            const next = s.workspaceOrder.find(
              (w) => w !== id && !workspaces[w]?.hidden
            );
            if (next) activeWorkspaceId = next;
          }
          return { workspaces, activeWorkspaceId };
        }),

      createWorkspace: (name) => {
        const index = get().workspaceOrder.length;
        const ws = makeWorkspace(name?.trim() || `Workspace ${index + 1}`, index);
        set((s) => ({
          workspaces: { ...s.workspaces, [ws.id]: ws },
          workspaceOrder: [...s.workspaceOrder, ws.id],
          activeWorkspaceId: ws.id,
          // Prompt for name + folder right away on every new workspace.
          editingWorkspaceId: ws.id,
        }));
        return ws.id;
      },

      removeWorkspace: (id) => {
        set((s) => {
          const order = s.workspaceOrder.filter((w) => w !== id);
          const workspaces = { ...s.workspaces };
          const removed = workspaces[id];
          delete workspaces[id];
          const terminals = { ...s.terminals };
          removed?.terminalIds.forEach((tid) => delete terminals[tid]);
          const editingWorkspaceId =
            s.editingWorkspaceId === id ? null : s.editingWorkspaceId;

          // Never leave the app with zero workspaces.
          if (order.length === 0) {
            const fresh = makeWorkspace("General", 0);
            return {
              workspaces: { [fresh.id]: fresh },
              workspaceOrder: [fresh.id],
              activeWorkspaceId: fresh.id,
              terminals,
              editingWorkspaceId,
            };
          }

          const activeWorkspaceId =
            s.activeWorkspaceId === id ? order[0] : s.activeWorkspaceId;
          return {
            workspaces,
            workspaceOrder: order,
            activeWorkspaceId,
            terminals,
            editingWorkspaceId,
          };
        });
      },

      renameWorkspace: (id, name) =>
        set((s) => {
          const ws = s.workspaces[id];
          if (!ws) return s;
          return {
            workspaces: { ...s.workspaces, [id]: { ...ws, name: name.trim() || ws.name } },
          };
        }),

      setWorkspaceCwd: (id, cwd) =>
        set((s) => {
          const ws = s.workspaces[id];
          if (!ws) return s;
          const trimmed = cwd?.trim();
          return {
            workspaces: { ...s.workspaces, [id]: { ...ws, cwd: trimmed || undefined } },
          };
        }),

      setWorkspaceClaudeAccount: (id, account) =>
        set((s) => {
          const ws = s.workspaces[id];
          if (!ws) return s;
          return {
            workspaces: { ...s.workspaces, [id]: { ...ws, claudeAccount: account } },
          };
        }),

      openWorkspaceSettings: (id) => set({ editingWorkspaceId: id }),
      closeWorkspaceSettings: () => set({ editingWorkspaceId: null }),

      setActiveWorkspace: (id) =>
        set((s) => {
          // Opening a workspace clears its "unseen" (finished-but-not-opened) mark.
          if (!s.unseenWorkspaces[id]) return { activeWorkspaceId: id };
          const unseenWorkspaces = { ...s.unseenWorkspaces };
          delete unseenWorkspaces[id];
          return { activeWorkspaceId: id, unseenWorkspaces };
        }),

      setLayout: (id, mode) =>
        set((s) => {
          const ws = s.workspaces[id];
          if (!ws) return s;
          return { workspaces: { ...s.workspaces, [id]: { ...ws, layout: mode } } };
        }),

      toggleLayout: (id) =>
        set((s) => {
          const ws = s.workspaces[id];
          if (!ws) return s;
          const layout: LayoutMode = ws.layout === "grid" ? "tabs" : "grid";
          return { workspaces: { ...s.workspaces, [id]: { ...ws, layout } } };
        }),

      cycleWorkspace: (dir) =>
        set((s) => {
          const order = s.workspaceOrder;
          if (order.length < 2) return s;
          const i = order.indexOf(s.activeWorkspaceId);
          const next = order[(i + dir + order.length) % order.length];
          return { activeWorkspaceId: next };
        }),

      createTerminal: (workspaceId, opts) => {
        const id = uid();
        const model: TerminalModel = {
          id,
          workspaceId,
          title: opts.title,
          kind: opts.kind,
          spec: opts.spec,
          status: "starting",
          createdAt: Date.now(),
        };
        set((s) => {
          const ws = s.workspaces[workspaceId];
          if (!ws) return s;
          return {
            terminals: { ...s.terminals, [id]: model },
            workspaces: {
              ...s.workspaces,
              [workspaceId]: {
                ...ws,
                terminalIds: [...ws.terminalIds, id],
                activeTerminalId: id,
                maximizedTerminalId: undefined,
              },
            },
          };
        });
        return id;
      },

      closeTerminal: (id) =>
        set((s) => {
          const term = s.terminals[id];
          if (!term) return s;
          const ws = s.workspaces[term.workspaceId];
          const terminals = { ...s.terminals };
          delete terminals[id];
          if (!ws) return { terminals };
          const terminalIds = ws.terminalIds.filter((t) => t !== id);
          const activeTerminalId =
            ws.activeTerminalId === id
              ? terminalIds[terminalIds.length - 1]
              : ws.activeTerminalId;
          const maximizedTerminalId =
            ws.maximizedTerminalId === id ? undefined : ws.maximizedTerminalId;
          return {
            terminals,
            workspaces: {
              ...s.workspaces,
              [ws.id]: { ...ws, terminalIds, activeTerminalId, maximizedTerminalId },
            },
          };
        }),

      setActiveTerminal: (workspaceId, terminalId) =>
        set((s) => {
          const ws = s.workspaces[workspaceId];
          if (!ws || ws.activeTerminalId === terminalId) return s;
          return {
            workspaces: {
              ...s.workspaces,
              [workspaceId]: { ...ws, activeTerminalId: terminalId },
            },
          };
        }),

      cycleTerminal: (dir) =>
        set((s) => {
          const ws = s.workspaces[s.activeWorkspaceId];
          if (!ws || ws.terminalIds.length < 2) return s;
          const i = ws.activeTerminalId
            ? ws.terminalIds.indexOf(ws.activeTerminalId)
            : 0;
          const next =
            ws.terminalIds[(i + dir + ws.terminalIds.length) % ws.terminalIds.length];
          return {
            workspaces: {
              ...s.workspaces,
              [ws.id]: { ...ws, activeTerminalId: next },
            },
          };
        }),

      renameTerminal: (id, title) =>
        set((s) => {
          const term = s.terminals[id];
          if (!term) return s;
          return { terminals: { ...s.terminals, [id]: { ...term, title } } };
        }),

      setTerminalStatus: (id, status, exitCode) =>
        set((s) => {
          const term = s.terminals[id];
          if (!term) return s;
          return {
            terminals: {
              ...s.terminals,
              [id]: { ...term, status, exitCode: exitCode ?? term.exitCode },
            },
          };
        }),

      toggleMaximize: (workspaceId, terminalId) =>
        set((s) => {
          const ws = s.workspaces[workspaceId];
          if (!ws) return s;
          const maximizedTerminalId =
            ws.maximizedTerminalId === terminalId ? undefined : terminalId;
          return {
            workspaces: {
              ...s.workspaces,
              [workspaceId]: {
                ...ws,
                maximizedTerminalId,
                activeTerminalId: terminalId,
              },
            },
          };
        }),
    }),
    {
      name: "terminal-workspace",
      version: 1,
      // Persist only metadata — never live terminal/PTY state.
      partialize: (s) => ({
        theme: s.theme,
        sidebarCollapsed: s.sidebarCollapsed,
        activeWorkspaceId: s.activeWorkspaceId,
        workspaceOrder: s.workspaceOrder,
        workspaces: Object.fromEntries(
          Object.entries(s.workspaces).map(([id, w]) => [
            id,
            {
              id: w.id,
              name: w.name,
              color: w.color,
              icon: w.icon,
              cwd: w.cwd,
              claudeAccount: w.claudeAccount,
              hidden: w.hidden,
              layout: w.layout,
              terminalIds: [],
            },
          ])
        ),
      }),
      merge: (persisted, current) => {
        const p = persisted as Partial<State> | undefined;
        if (!p || !p.workspaceOrder || p.workspaceOrder.length === 0) return current;
        const workspaces: Record<string, Workspace> = {};
        for (const id of p.workspaceOrder) {
          const w = p.workspaces?.[id];
          if (w) {
            workspaces[id] = {
              ...w,
              terminalIds: [],
              activeTerminalId: undefined,
              maximizedTerminalId: undefined,
            };
          }
        }
        const order = p.workspaceOrder.filter((id) => workspaces[id]);
        if (order.length === 0) return current;
        const activeWorkspaceId =
          p.activeWorkspaceId && workspaces[p.activeWorkspaceId]
            ? p.activeWorkspaceId
            : order[0];
        return {
          ...current,
          theme: p.theme ?? current.theme,
          sidebarCollapsed: p.sidebarCollapsed ?? current.sidebarCollapsed,
          workspaces,
          workspaceOrder: order,
          activeWorkspaceId,
          terminals: {},
        };
      },
    }
  )
);
