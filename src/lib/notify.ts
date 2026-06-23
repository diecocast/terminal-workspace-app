import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";

/**
 * Desktop notifications for "Claude Code finished". Each notification carries a
 * numeric id we map back to its workspace, so a click can navigate there (see
 * the `onAction` listener in `App.tsx`).
 */

let permissionReady: Promise<boolean> | null = null;

/** Ask for notification permission once; cached for the session. */
export function initNotifications(): Promise<boolean> {
  if (!permissionReady) {
    permissionReady = (async () => {
      try {
        let granted = await isPermissionGranted();
        if (!granted) granted = (await requestPermission()) === "granted";
        return granted;
      } catch {
        return false;
      }
    })();
  }
  return permissionReady;
}

let nextId = 1;
const idToWorkspace = new Map<number, string>();

/** Map a notification id (from an `onAction` click) back to its workspace. */
export function workspaceForNotification(id: number): string | undefined {
  return idToWorkspace.get(id);
}

/** Fire a "Claude finished" notification for a workspace. */
export async function notifyClaudeDone(
  workspaceId: string,
  workspaceName: string
): Promise<void> {
  try {
    if (!(await initNotifications())) return;
    const id = nextId++;
    idToWorkspace.set(id, workspaceId);
    // Keep the lookup map bounded.
    if (idToWorkspace.size > 50) {
      const oldest = idToWorkspace.keys().next().value;
      if (oldest !== undefined) idToWorkspace.delete(oldest);
    }
    sendNotification({
      id,
      title: "Claude Code terminó",
      body: workspaceName,
    });
  } catch {
    /* notifications unavailable — the in-app "unseen" group still flags it */
  }
}
