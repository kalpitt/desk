// Hands the files chosen on the home page to the tool page the user opens next.
//
// Opening a tool is a full page load, which drops every File in memory. So when a tool card is clicked with files
// chosen, the home page puts them in IndexedDB on this device (nothing is sent anywhere) and opens the tool with
// HANDOFF_HASH in the address. The tool page sees the hash, takes the files and deletes them in the same
// transaction. Files are only stored on that click, and anything not taken within HANDOFF_TTL_MS is deleted by the
// next Desk page that looks (the home page on load, or any hand-off). Pages without the hash never open the database.

/** Marks a tool page opened from the home page with files waiting for it. */
export const HANDOFF_HASH = '#from-home';
/** Files not picked up within this long are deleted unused. */
export const HANDOFF_TTL_MS = 2 * 60_000;
/** Give up on a database that does not open (blocked storage, a stuck browser). */
const OPEN_TIMEOUT_MS = 5_000;

const DB_NAME = 'desk-handoff';
const STORE = 'pending';
/** One hand-off at a time: a new one replaces the last. */
const KEY = 'files';

/**
 * Files are stored as they are where the browser allows it, which costs no memory on the page. WebKit refuses files
 * in IndexedDB in private windows, so there they are stored as their bytes, up to BYTES_MAX in all.
 */
export interface StoredBytes {
  name: string;
  type: string;
  lastModified: number;
  bytes: ArrayBuffer;
}
/** Most bytes read into memory to store files the browser will not store as files. */
export const BYTES_MAX = 256 * 1024 * 1024;

export interface HandoffRecord {
  slug: string;
  /** When it was stored (Date.now()). */
  at: number;
  files: (File | StoredBytes)[];
}

/**
 * What a page does with a stored record: 'take' it (the tool it was meant for, in time), 'drop' it (too old, or
 * malformed), or 'keep' it (another tool's, still fresh: it may be loading in another tab).
 */
export function decide(record: unknown, slug: string | null, now: number): 'take' | 'drop' | 'keep' {
  if (!isRecord(record)) return 'drop';
  const age = now - record.at;
  if (age < 0 || age > HANDOFF_TTL_MS) return 'drop';
  return slug !== null && record.slug === slug ? 'take' : 'keep';
}

function isRecord(r: unknown): r is HandoffRecord {
  if (typeof r !== 'object' || r === null) return false;
  const v = r as Partial<HandoffRecord>;
  return typeof v.slug === 'string' && typeof v.at === 'number' && Array.isArray(v.files) && v.files.length > 0 && v.files.every(isEntry);
}

function isEntry(f: unknown): f is File | StoredBytes {
  if (f instanceof File) return true;
  if (typeof f !== 'object' || f === null) return false;
  const b = f as Partial<StoredBytes>;
  return typeof b.name === 'string' && typeof b.type === 'string' && typeof b.lastModified === 'number' && b.bytes instanceof ArrayBuffer;
}

/** A stored entry as a File again. */
export function toFile(f: File | StoredBytes): File {
  return f instanceof File ? f : new File([f.bytes], f.name, { type: f.type, lastModified: f.lastModified });
}

async function put(record: HandoffRecord): Promise<void> {
  const db = await open();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record, KEY);
    await done(tx);
  } finally {
    db.close();
  }
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('No IndexedDB'));
      return;
    }
    const timer = setTimeout(() => reject(new Error('IndexedDB did not open')), OPEN_TIMEOUT_MS);
    let r: IDBOpenDBRequest;
    try {
      r = indexedDB.open(DB_NAME, 1);
    } catch (err) {
      clearTimeout(timer);
      reject(err instanceof Error ? err : new Error('IndexedDB did not open'));
      return;
    }
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => {
      clearTimeout(timer);
      resolve(r.result);
    };
    r.onerror = () => {
      clearTimeout(timer);
      reject(r.error ?? new Error('IndexedDB did not open'));
    };
  });
}

/** Store the files for the tool `slug`. False when this browser would not store them (no storage, full disk). */
export async function leaveFiles(slug: string, files: readonly File[]): Promise<boolean> {
  const at = Date.now();
  try {
    await put({ slug, at, files: [...files] });
    return true;
  } catch {
    // Files refused (WebKit private windows): store their bytes instead, if that fits in memory.
  }
  try {
    if (files.reduce((sum, f) => sum + f.size, 0) > BYTES_MAX) return false;
    const entries = await Promise.all(
      files.map(async (f): Promise<StoredBytes> => ({ name: f.name, type: f.type, lastModified: f.lastModified, bytes: await f.arrayBuffer() })),
    );
    await put({ slug, at, files: entries });
    return true;
  } catch {
    return false;
  }
}

/**
 * Take the files left for the tool `slug` and delete them. An empty list when there are none, they were for another
 * tool, or storage failed. With `slug` null nothing is taken: stale files are only cleared away.
 */
export async function takeFiles(slug: string | null): Promise<File[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await open();
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const record: unknown = await req(store.get(KEY));
    const action = decide(record, slug, Date.now());
    if (action !== 'keep') store.delete(KEY);
    await done(tx);
    return action === 'take' ? (record as HandoffRecord).files.map(toFile) : [];
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

/**
 * Clear away files nobody picked up. Opens the database only if it already exists, so a visitor who never used a
 * hand-off gets no storage at all. Browsers without indexedDB.databases() are cleaned on their next hand-off.
 */
export async function sweepFiles(): Promise<void> {
  try {
    if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return;
    const list = await indexedDB.databases();
    if (list.some((d) => d.name === DB_NAME)) await takeFiles(null);
  } catch {
    // Nothing to clear, or storage is blocked: either way nothing is kept.
  }
}
