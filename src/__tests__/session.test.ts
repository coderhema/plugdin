import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  actionLogStorageKey,
  adapterStorageKey,
  knowledgeDatabaseName,
  migrateUnscopedLocalStorage,
  MIGRATION_FLAG,
  setActiveAccountUid,
  UNSCOPED,
  workspaceStorageKey,
} from '../services/session/persistence';
import { accountFromUser, explainAccountError } from '../services/session/account';
import { migrateUnscopedKnowledge, saveDocument, loadAll } from '../services/knowledge/db';
import { knowledgeBase } from '../services/knowledge/knowledgeBase';
import type { KnowledgeDocument } from '../types';
import type { User } from 'firebase/auth';


class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(key: string) { return this.data.has(key) ? this.data.get(key)! : null; }
  key(index: number) { return Array.from(this.data.keys())[index] ?? null; }
  removeItem(key: string) { this.data.delete(key); }
  setItem(key: string, value: string) { this.data.set(key, String(value)); }
}

beforeAll(() => {
  const mem = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true });
  if (typeof window === 'undefined') {
    Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true });
  } else if (!('localStorage' in window)) {
    Object.defineProperty(window, 'localStorage', { value: mem, configurable: true });
  }
});

function clearStorage() {
  if (typeof localStorage === 'undefined') return;
  localStorage.clear();
  setActiveAccountUid('');
}

afterEach(() => {
  clearStorage();
  knowledgeBase.useAccount(null);
});

describe('persistence keys', () => {
  it('namespaces workspace, action log, adapter, and knowledge by uid', () => {
    expect(workspaceStorageKey('abc')).toBe('plugdin_workspace_v3:abc');
    expect(actionLogStorageKey('abc')).toBe('plugdin_action_log_v1:abc');
    expect(adapterStorageKey('abc')).toBe('plugdin_wasm_adapter_v1:abc');
    expect(knowledgeDatabaseName('abc')).toBe('plugdin-knowledge:abc');
  });

  it('falls back to unscoped keys when no uid is active', () => {
    setActiveAccountUid('');
    expect(workspaceStorageKey()).toBe(UNSCOPED.workspace);
    expect(knowledgeDatabaseName()).toBe(UNSCOPED.knowledge);
  });
});

describe('migrateUnscopedLocalStorage', () => {
  it('copies unscoped keys into the first uid and does not leak them to a later uid', () => {
    localStorage.setItem(UNSCOPED.workspace, JSON.stringify({ scenario: 'business' }));
    localStorage.setItem(UNSCOPED.actionLog, JSON.stringify([{ id: 'a' }]));
    const first = migrateUnscopedLocalStorage('user-a');
    expect(first.migrated).toBe(true);
    expect(localStorage.getItem(workspaceStorageKey('user-a'))).toContain('business');
    expect(localStorage.getItem(actionLogStorageKey('user-a'))).toContain('"id":"a"');
    expect(localStorage.getItem(UNSCOPED.workspace)).toBeNull();
    expect(localStorage.getItem(MIGRATION_FLAG)).toBe('user-a');

    const second = migrateUnscopedLocalStorage('user-b');
    expect(second.skipped).toBe(true);
    expect(localStorage.getItem(workspaceStorageKey('user-b'))).toBeNull();
  });

  it('records a migration flag even when there is no unscoped data', () => {
    const result = migrateUnscopedLocalStorage('fresh');
    expect(result.migrated).toBe(false);
    expect(result.skipped).toBe(false);
    expect(localStorage.getItem(MIGRATION_FLAG)).toBe('fresh');
    const again = migrateUnscopedLocalStorage('other');
    expect(again.skipped).toBe(true);
  });
});

describe('knowledge isolation', () => {
  const doc = (id: string): KnowledgeDocument => ({
    id,
    name: `${id}.txt`,
    type: 'Doc',
    sizeBytes: 12,
    pages: 1,
    status: 'indexed',
    sensitivity: 'internal',
    hasText: true,
    keywords: [],
    summary: id,
    lastIndexedAt: '2026-11-29T12:00:00+01:00',
  });

  it('keeps documents in separate IndexedDB databases per uid', async () => {
    setActiveAccountUid('alice');
    knowledgeBase.useAccount('alice');
    await saveDocument(doc('doc-alice'), [
      { id: 'doc-alice:0', docId: 'doc-alice', docName: 'doc-alice.txt', locator: 'part 1', text: 'alice only' },
    ]);

    setActiveAccountUid('bob');
    knowledgeBase.useAccount('bob');
    const bob = await loadAll();
    expect(bob.docs.map((d) => d.id)).toEqual([]);

    setActiveAccountUid('alice');
    knowledgeBase.useAccount('alice');
    const alice = await loadAll();
    expect(alice.docs.map((d) => d.id)).toEqual(['doc-alice']);
    expect(alice.chunks[0].text).toBe('alice only');
  });

  it('migrates the unscoped knowledge database into the first uid only', async () => {
    setActiveAccountUid('');
    knowledgeBase.useAccount(null);
    await saveDocument(doc('doc-old'), [
      { id: 'doc-old:0', docId: 'doc-old', docName: 'doc-old.txt', locator: 'part 1', text: 'legacy text' },
    ]);

    const moved = await migrateUnscopedKnowledge('user-a');
    expect(moved).toBe(true);

    setActiveAccountUid('user-a');
    knowledgeBase.useAccount('user-a');
    const inherited = await loadAll();
    expect(inherited.docs.map((d) => d.id)).toEqual(['doc-old']);

    setActiveAccountUid('user-b');
    knowledgeBase.useAccount('user-b');
    const other = await loadAll();
    expect(other.docs).toEqual([]);
  });
});

describe('account helpers', () => {
  it('labels an anonymous user as Guest', () => {
    const account = accountFromUser({
      uid: 'anon-1',
      isAnonymous: true,
      displayName: null,
      email: null,
      photoURL: null,
      providerData: [],
    } as unknown as User);
    expect(account.isAnonymous).toBe(true);
    expect(account.displayName).toBe('Guest');
    expect(account.uid).toBe('anon-1');
  });

  it('uses the Google profile when the account is linked', () => {
    const account = accountFromUser({
      uid: 'g-1',
      isAnonymous: false,
      displayName: 'Tolu',
      email: 'tolu@example.com',
      photoURL: 'https://example.com/p.png',
      providerData: [{ providerId: 'google.com', displayName: 'Tolu', email: 'tolu@example.com', photoURL: 'https://example.com/p.png' }],
    } as unknown as User);
    expect(account.isAnonymous).toBe(false);
    expect(account.displayName).toBe('Tolu');
    expect(account.email).toBe('tolu@example.com');
  });

  it('explains a disabled anonymous provider', () => {
    expect(explainAccountError({ code: 'auth/operation-not-allowed', message: 'anonymous-provider-disabled' })).toMatch(
      /Guest accounts are not enabled/i
    );
  });
});
