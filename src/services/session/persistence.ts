/** Unscoped keys used before accounts existed. Migrated once into the first uid on this device. */
export const UNSCOPED = {
  workspace: 'plugdin_workspace_v3',
  actionLog: 'plugdin_action_log_v1',
  adapter: 'plugdin_wasm_adapter_v1',
  knowledge: 'plugdin-knowledge',
} as const;

export const MIGRATION_FLAG = 'plugdin_unscoped_migrated_to';

let activeUid = '';

export function setActiveAccountUid(uid: string): void {
  activeUid = uid;
}

export function getActiveAccountUid(): string {
  return activeUid;
}

export function workspaceStorageKey(uid = activeUid): string {
  return uid ? `${UNSCOPED.workspace}:${uid}` : UNSCOPED.workspace;
}

export function actionLogStorageKey(uid = activeUid): string {
  return uid ? `${UNSCOPED.actionLog}:${uid}` : UNSCOPED.actionLog;
}

export function adapterStorageKey(uid = activeUid): string {
  return uid ? `${UNSCOPED.adapter}:${uid}` : UNSCOPED.adapter;
}

export function knowledgeDatabaseName(uid = activeUid): string {
  return uid ? `${UNSCOPED.knowledge}:${uid}` : UNSCOPED.knowledge;
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string): void {
  window.localStorage.setItem(key, value);
}

function removeRaw(key: string): void {
  window.localStorage.removeItem(key);
}

export function unscopedDataPresent(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(readRaw(UNSCOPED.workspace) || readRaw(UNSCOPED.actionLog) || readRaw(UNSCOPED.adapter));
}

/**
 * Copy pre-account localStorage into this uid's keys, once per device.
 * The first account to sign in on this browser inherits the old shared workspace;
 * later accounts start empty. Unscoped keys are removed so they cannot leak.
 */
export function migrateUnscopedLocalStorage(uid: string): { migrated: boolean; skipped: boolean } {
  if (!uid || typeof window === 'undefined') return { migrated: false, skipped: true };
  const already = readRaw(MIGRATION_FLAG);
  if (already) return { migrated: false, skipped: true };

  const hasUnscoped = unscopedDataPresent();
  if (!hasUnscoped) {
    writeRaw(MIGRATION_FLAG, uid);
    return { migrated: false, skipped: false };
  }

  const copies: [string, string][] = [
    [UNSCOPED.workspace, workspaceStorageKey(uid)],
    [UNSCOPED.actionLog, actionLogStorageKey(uid)],
    [UNSCOPED.adapter, adapterStorageKey(uid)],
  ];
  for (const [from, to] of copies) {
    const value = readRaw(from);
    if (!value) continue;
    if (!readRaw(to)) writeRaw(to, value);
    removeRaw(from);
  }
  writeRaw(MIGRATION_FLAG, uid);
  return { migrated: true, skipped: false };
}

export function readLocal(key: string): string | null {
  return readRaw(key);
}

export function writeLocal(key: string, value: string): void {
  writeRaw(key, value);
}

export function removeLocal(key: string): void {
  removeRaw(key);
}
