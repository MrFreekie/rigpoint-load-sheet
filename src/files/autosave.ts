// Autosave (layer 3): a safety net in this browser only. The saved file is the record.
// Each open window (tab) keeps one record of its show while it has unsaved changes, under a key
// of its own, and removes it once saved. Two windows never share a record, so one cannot
// overwrite or clear another's.

import { createStore, del, get, keys, set, type UseStore } from 'idb-keyval';
import { ShowFileSchema, type ShowFile } from '../schema/show-file';

export interface AutosaveRecord {
  version: 1;
  /** When the record was written (ms since epoch). */
  writtenAt: number;
  fileName: string | null;
  savedFingerprint: string;
  locked: boolean;
  show: ShowFile;
  /** The file to save back to (Chrome and Edge desktop). File handles can be stored in IndexedDB. */
  handle?: FileSystemFileHandle | null;
  /** When that file was last modified, as of the last time the app read or wrote it; null if unknown. */
  diskStamp?: number | null;
  /**
   * Set when the show was saved by download (layer 1) and not edited since: the browser cannot say
   * whether the file arrived, so this copy is kept as a safety net, but it is probably also in a file.
   * Any later autosave of an edited show is written without it.
   */
  savedByDownload?: boolean;
}

/** The storage the autosave needs; IndexedDB in the app, a Map in tests. */
export interface KeyValueStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

/** The single live key used before each window had its own. Still collected at start. */
const LEGACY_KEY = 'current-show';
const LIVE_PREFIX = 'current-show:';
const TAB_LOCK_PREFIX = 'rigpoint-load-sheet-window:';

/** The live autosave key of one window. */
export function liveKey(windowId: string): string {
  return `${LIVE_PREFIX}${windowId}`;
}

function windowIdOf(key: string): string | null {
  return key.startsWith(LIVE_PREFIX) ? key.slice(LIVE_PREFIX.length) : null;
}

function lockManager(): LockManager | undefined {
  return (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks;
}

/**
 * Hold a Web Lock named after this window for as long as the page is open, so other windows can
 * tell that its live autosave belongs to a window that is still open. Resolves once the lock is
 * held (at once where the browser has no Web Locks).
 */
export function holdWindowLock(windowId: string): Promise<void> {
  const locks = lockManager();
  if (!locks) return Promise.resolve();
  return new Promise((resolve) => {
    locks
      .request(`${TAB_LOCK_PREFIX}${windowId}`, () => {
        resolve();
        return new Promise<void>(() => undefined); // released when the page goes away
      })
      .catch(() => resolve());
  });
}

/** Ids of the windows open now, or null where the browser cannot say (no Web Locks). */
export async function openWindowIds(): Promise<Set<string> | null> {
  const locks = lockManager();
  if (!locks?.query) return null;
  const { held = [] } = await locks.query();
  return new Set(
    held.flatMap((l) => (l.name?.startsWith(TAB_LOCK_PREFIX) ? [l.name.slice(TAB_LOCK_PREFIX.length)] : [])),
  );
}

export function indexedDbStore(): KeyValueStore {
  let store: UseStore | null = null;
  const s = () => (store ??= createStore('rigpoint-load-sheet', 'autosave'));
  return {
    get: (k) => get(k, s()),
    set: (k, v) => set(k, v, s()),
    del: (k) => del(k, s()),
    keys: async () => (await keys(s())).map(String),
  };
}

export function memoryStore(): KeyValueStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (k) => structuredClone(data.get(k)),
    set: async (k, v) => void data.set(k, structuredClone(v)),
    del: async (k) => void data.delete(k),
    keys: async () => [...data.keys()],
  };
}

/** A stored record, treated as untrusted: the record if it is well formed, otherwise null. */
function validRecord(value: unknown): AutosaveRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Partial<AutosaveRecord>;
  const show = ShowFileSchema.safeParse(raw.show);
  const valid =
    raw.version === 1 &&
    typeof raw.writtenAt === 'number' &&
    (raw.fileName === null || typeof raw.fileName === 'string') &&
    typeof raw.savedFingerprint === 'string' &&
    typeof raw.locked === 'boolean' &&
    (raw.handle === undefined || raw.handle === null || typeof raw.handle === 'object') &&
    (raw.diskStamp === undefined || raw.diskStamp === null || typeof raw.diskStamp === 'number') &&
    (raw.savedByDownload === undefined || typeof raw.savedByDownload === 'boolean') &&
    show.success;
  return valid && show.success ? { ...(raw as AutosaveRecord), show: show.data } : null;
}

/** Read a live autosave, treating it as untrusted. An unreadable record is removed. */
export async function readAutosave(store: KeyValueStore, key: string = LEGACY_KEY): Promise<AutosaveRecord | null> {
  const raw = await store.get(key);
  if (raw === undefined || raw === null) return null;
  const record = validRecord(raw);
  if (!record) await store.del(key);
  return record;
}

/** Write this window's live autosave (`key` from liveKey). */
export async function writeAutosave(
  store: KeyValueStore,
  record: Omit<AutosaveRecord, 'version'>,
  key: string = LEGACY_KEY,
): Promise<void> {
  await store.set(key, { version: 1, ...record });
}

export async function clearAutosave(store: KeyValueStore, key: string = LEGACY_KEY): Promise<void> {
  await store.del(key);
}

// ---- Offers: records from an earlier session that the user has not yet answered.
//
// At start, whatever the live autosave holds (the previous session's last state) is moved to the
// offers, so the live autosave is free to keep the current show safe while the offers wait.
// Offers are kept under their own key until the user chooses Restore or Discard for each.
//
// Every change to the list is a read-modify-write on what is stored (never a write-back of a
// copy held in memory), one at a time in this tab and, where the browser has Web Locks, across
// tabs, so a record another tab added is never overwritten. A record is identified by its
// writtenAt (ms), which is also how a copy left by an interrupted move is recognised.
//
// Order: shows with unsaved work first, newest first; then shows that were saved by download
// and not edited since (the download may not have arrived, but they are probably in a file),
// newest first. At most MAX_OFFERS are kept; when there are more the last in that order go
// first, and the number removed is reported so the banner can say so.

const OFFERS_KEY = 'offered-shows';
export const MAX_OFFERS = 20;
const LOCK_NAME = 'rigpoint-load-sheet-offers';

export interface OfferList {
  offers: AutosaveRecord[];
  /** How many records the cap removed in this change. */
  removed: number;
}

/** For the banner: said when the cap removed older autosaved copies. */
export function removedOffersMessage(removed: number): string {
  return `${removed} older autosaved ${removed === 1 ? 'copy was' : 'copies were'} removed to make room.`;
}

const queues = new WeakMap<KeyValueStore, Promise<unknown>>();
function exclusive<T>(store: KeyValueStore, task: () => Promise<T>): Promise<T> {
  const guarded = () => {
    const locks = (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks;
    return locks ? locks.request(LOCK_NAME, task) : task();
  };
  const run = (queues.get(store) ?? Promise.resolve()).then(guarded, guarded);
  queues.set(store, run.catch(() => undefined));
  return run;
}

function order(records: readonly AutosaveRecord[]): AutosaveRecord[] {
  const flag = (r: AutosaveRecord) => (r.savedByDownload ? 1 : 0);
  return [...records].sort((a, b) => flag(a) - flag(b) || b.writtenAt - a.writtenAt);
}

/** One record per writtenAt, in offer order, within the cap. */
function tidy(records: readonly AutosaveRecord[]): OfferList {
  const unique = [...new Map(records.map((r) => [r.writtenAt, r])).values()];
  const ordered = order(unique);
  return { offers: ordered.slice(0, MAX_OFFERS), removed: Math.max(0, ordered.length - MAX_OFFERS) };
}

/** The offers waiting to be answered. Unreadable entries are ignored. */
export async function readOffers(store: KeyValueStore): Promise<AutosaveRecord[]> {
  const raw = await store.get(OFFERS_KEY);
  if (!Array.isArray(raw)) return [];
  return order(raw.flatMap((r) => validRecord(r) ?? []));
}

async function storeOffers(store: KeyValueStore, offers: readonly AutosaveRecord[]): Promise<void> {
  if (offers.length === 0) await store.del(OFFERS_KEY);
  else await store.set(OFFERS_KEY, offers);
}

/** Replace the list of offers (tests and set-up; the app changes the list with updateOffers). */
export const writeOffers = storeOffers;

/** Change the stored list: `change` receives what is stored now and returns the new list. */
export function updateOffers(store: KeyValueStore, change: (stored: AutosaveRecord[]) => AutosaveRecord[]): Promise<OfferList> {
  return exclusive(store, async () => {
    const result = tidy(change(await readOffers(store)));
    await storeOffers(store, result.offers);
    return result;
  });
}

/** The user answered this offer (Restore or Discard): take it off the stored list. */
export function removeOffer(store: KeyValueStore, writtenAt: number): Promise<OfferList> {
  return updateOffers(store, (stored) => stored.filter((o) => o.writtenAt !== writtenAt));
}

export interface CollectOptions {
  /** This window's own live key, never collected. */
  ownKey?: string;
  /** Ids of windows still open; their live autosaves are left alone. Defaults to openWindowIds. */
  openWindows?: () => Promise<Set<string> | null>;
}

/**
 * Once at start: the offers to show. Live autosaves left by windows that are no longer open (and
 * the single live record an older version of the app used) are added to the stored offers, saved
 * under the offers key first and only then removed from their live keys, so a crash in between
 * loses nothing and, being the same record (same writtenAt), is not offered twice. A window that
 * is still open keeps its live autosave: its show is on screen there, not abandoned.
 */
export function collectOffers(store: KeyValueStore, options: CollectOptions = {}): Promise<OfferList> {
  const { ownKey, openWindows = openWindowIds } = options;
  return exclusive(store, async () => {
    const stored = await readOffers(store);
    const open = await openWindows();
    const leftBehind = (await store.keys()).filter((k) => {
      if (k === ownKey) return false;
      if (k === LEGACY_KEY) return true;
      const id = windowIdOf(k);
      return id !== null && !(open?.has(id) ?? false);
    });
    const live: AutosaveRecord[] = [];
    for (const k of leftBehind) {
      const record = await readAutosave(store, k);
      if (record) live.push(record);
    }
    if (live.length === 0) return tidy(stored);
    const result = tidy([...live, ...stored]);
    await storeOffers(store, result.offers);
    for (const k of leftBehind) await store.del(k);
    return result;
  });
}
