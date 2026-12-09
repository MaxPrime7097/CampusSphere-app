/**
 * Persistent offline study cache backed by IndexedDB (with graceful fallback).
 *
 * Keeps recently opened Sphera sessions, annales, session lists, and planner
 * snapshots readable when the student loses connectivity (bus, lecture hall,
 * flaky campus Wi-Fi) without relying on ephemeral sessionStorage.
 */

const DB_NAME = 'sphera_offline_v1';
const STORE_NAME = 'records';
const DB_VERSION = 1;
const DEFAULT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_ENTRIES = 80;

interface StoredRecord<T = unknown> {
  key: string;
  data: T;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => resolve(null);
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

export async function getOfflineRecord<T>(
  key: string,
  maxAgeMs = DEFAULT_MAX_AGE_MS,
): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;

  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const record = req.result as StoredRecord<T> | undefined;
        if (!record) {
          resolve(null);
          return;
        }
        if (Date.now() - record.updatedAt > maxAgeMs) {
          resolve(null);
          return;
        }
        resolve(record.data);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setOfflineRecord<T>(key: string, data: T): Promise<void> {
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredRecord<T> = { key, data, updatedAt: Date.now() };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  // Best-effort LRU pruning so we never bloat student storage
  void pruneOldRecords(db);
}

async function pruneOldRecords(db: IDBDatabase): Promise<void> {
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const countReq = store.count();
    countReq.onsuccess = () => {
      const excess = countReq.result - MAX_ENTRIES;
      if (excess <= 0) return;

      const index = store.index('updatedAt');
      let deleted = 0;
      const cursorReq = index.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor || deleted >= excess) return;
        cursor.delete();
        deleted += 1;
        cursor.continue();
      };
    };
  } catch {
    // Best effort only
  }
}

export async function clearOfflineRecords(prefix?: string): Promise<void> {
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (!prefix) {
        store.clear();
      } else {
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) return;
          if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
            cursor.delete();
          }
          cursor.continue();
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Best-effort warm-up of an audio MP3 URL into the Cache API so the student
 * can replay generated podcast courses offline in transit.
 */
export async function cacheAudioForOffline(audioUrl?: string): Promise<void> {
  if (!audioUrl || typeof window === 'undefined' || !('caches' in window)) return;
  if (!/^https?:\/\//i.test(audioUrl)) return;
  try {
    const cache = await caches.open('sphera-audio-v1');
    const existing = await cache.match(audioUrl);
    if (existing) return;
    const response = await fetch(audioUrl, { mode: 'cors', credentials: 'omit' });
    if (response.ok) {
      await cache.put(audioUrl, response.clone());
    }
  } catch {
    // Ignore CORS / offline errors
  }
}
