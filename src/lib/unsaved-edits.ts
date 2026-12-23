// Edits kept in this browser until the server has them.
//
// An autosave can fail: no connection, or tripOS was deployed while the page
// was open (its calls then reach a server that no longer knows them, and only
// a reload helps). Editors keep their latest unsaved state here, tagged with
// the server version it was made on, and bring it back after a reload, but
// only when the server still has that same version. If the server moved on
// (another tab or teammate saved), the kept copy is dropped, never forced over
// newer work.

export type KeptEdits<T> = { at: number; base: string; value: T };

const PREFIX = "tripos:unsaved:";
/** Older than this, a kept copy is stale and dropped instead of restored. */
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // blocked (private mode, policies)
  }
}

/** Keep `value`, made on server version `base`, until the server has it. */
export function keepEdits<T>(key: string, value: T, base: string): void {
  try {
    storage()?.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), base, value }));
  } catch {
    // Storage full or blocked: the autosave still runs, there's just no copy.
  }
}

/** The kept copy for `key`, if there is a usable one. */
export function keptEdits<T>(key: string, now = Date.now()): KeptEdits<T> | null {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(PREFIX + key);
    if (!raw) return null;
    const kept = JSON.parse(raw) as Partial<KeptEdits<T>>;
    if (typeof kept?.at !== "number" || typeof kept.base !== "string" || kept.value === undefined || now - kept.at > MAX_AGE_MS) {
      s.removeItem(PREFIX + key);
      return null;
    }
    return kept as KeptEdits<T>;
  } catch {
    return null;
  }
}

export function dropEdits(key: string): void {
  try {
    storage()?.removeItem(PREFIX + key);
  } catch {
    // nothing kept, or storage blocked
  }
}

/**
 * The kept edits to put back over what the server sent, or null: only when
 * they were made on the version the server still has, and differ from it.
 */
export function editsToRestore<T>(kept: KeptEdits<T> | null, serverVersion: string, serverValue: T): T | null {
  if (!kept || kept.base !== serverVersion) return null;
  return JSON.stringify(kept.value) === JSON.stringify(serverValue) ? null : kept.value;
}

/**
 * After a save landed (the server now has `saved` as version `base`): forget
 * the kept copy if it is what was saved, otherwise it holds newer edits, so
 * move it onto the new version.
 */
export function settleEdits<T>(key: string, saved: T, base: string): void {
  const kept = keptEdits<T>(key);
  if (!kept) return;
  if (JSON.stringify(kept.value) === JSON.stringify(saved)) dropEdits(key);
  else keepEdits(key, kept.value, base);
}
