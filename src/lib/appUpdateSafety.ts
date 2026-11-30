// Only these read-only landing pages may offer an in-session restart. New routes
// are protected by default, including login, account settings and report editors.
const restartRoutes = new Set([
  "/dashboard", "/home", "/reports", "/cantieri", "/magazzino", "/operai",
  "/monthly-hours", "/activity", "/accounts",
]);

export function isUpdateSafeRoute(path: string): boolean {
  return restartRoutes.has(path.replace(/\/$/, ""));
}

// Tabs can keep editors mounted after navigation: route checks alone cannot
// protect an unfinished report, attachments, or a modal on a previous tab.
const blockers = new Set<symbol>();
const listeners = new Set<() => void>();
export function setUpdateBlocker(id: symbol, blocked: boolean) {
  const previous = blockers.has(id);
  if (blocked) blockers.add(id); else blockers.delete(id);
  if (previous !== blocked) for (const listener of listeners) listener();
}
export function hasUpdateBlockers() { return blockers.size > 0; }
export function subscribeUpdateBlockers(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const WEB_UPDATE_IDLE_MS = 60_000;
export function canReloadWeb(input: {
  path: string; blocked: boolean; visible: boolean; online: boolean;
  inputFocused: boolean; lastInteraction: number; now: number;
  manual?: boolean;
}): boolean {
  return isUpdateSafeRoute(input.path) && !input.blocked && input.visible &&
    input.online && !input.inputFocused &&
    (input.manual === true || input.now - input.lastInteraction >= WEB_UPDATE_IDLE_MS);
}

export type WebRelease = { schemaVersion: 1; releaseId: string };
export function parseWebRelease(value: unknown): WebRelease | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.schemaVersion !== 1 || typeof record.releaseId !== "string" ||
      !/^[a-zA-Z0-9_-]{8,100}$/.test(record.releaseId)) return null;
  return {schemaVersion: 1, releaseId: record.releaseId};
}

export type AppUpdateState = { pending: boolean; applying: boolean; apply: () => void };
