import { CreateLinkInput } from '../types/link';

const DB_NAME = 'linqtrack_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_links';

export type QueuedLinkStatus = 'pending' | 'syncing' | 'failed';

export interface QueuedLinkItem {
  id: string;
  userId: string;
  input: CreateLinkInput;
  queuedAt: number;
  status: QueuedLinkStatus;
  errorMessage?: string;
}

const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((cb) => cb());
}

export function subscribeToQueueChanges(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function openQueueDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_user', 'userId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open offline queue database.'));
  });
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `q_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function enqueueLink(
  userId: string,
  input: CreateLinkInput
): Promise<QueuedLinkItem> {
  const db = await openQueueDB();
  const item: QueuedLinkItem = {
    id: createId(),
    userId,
    input: {
      originalUrl: input.originalUrl.trim(),
      shortCode: input.shortCode.trim(),
      title: input.title.trim(),
      linkType: input.linkType === 'whatsapp' ? 'whatsapp' : 'standard',
      whatsappPhone: (input.whatsappPhone ?? '').trim(),
      whatsappMessage: (input.whatsappMessage ?? '').trim(),
      utmSource: input.utmSource.trim(),
      utmMedium: input.utmMedium.trim(),
      utmCampaign: input.utmCampaign.trim(),
      expiresAtMs: typeof input.expiresAtMs === 'number' && input.expiresAtMs > 0 ? input.expiresAtMs : 0,
      pinCode: (input.pinCode ?? '').trim(),
      customDomain: (input.customDomain ?? '').trim(),
      aliases: Array.isArray(input.aliases) ? input.aliases.slice(0, 5) : [],
    },
    queuedAt: Date.now(),
    status: 'pending',
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('Unable to queue short link offline.'));
  });

  db.close();
  notifyListeners();
  return item;
}

export async function getQueuedLinks(userId: string): Promise<QueuedLinkItem[]> {
  const db = await openQueueDB();
  const items = await new Promise<QueuedLinkItem[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('by_user');
    const request = index.getAll(userId);
    request.onsuccess = () => resolve((request.result as QueuedLinkItem[]) ?? []);
    request.onerror = () =>
      reject(request.error ?? new Error('Unable to read offline link queue.'));
  });

  db.close();
  items.sort((a, b) => a.queuedAt - b.queuedAt);
  return items;
}

export async function updateQueuedLinkStatus(
  id: string,
  status: QueuedLinkStatus,
  errorMessage?: string
): Promise<void> {
  const db = await openQueueDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as QueuedLinkItem | undefined;
      if (!existing) {
        resolve();
        return;
      }
      const updated: QueuedLinkItem = {
        ...existing,
        status,
        errorMessage,
      };
      store.put(updated);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('Unable to update queued link status.'));
  });

  db.close();
  notifyListeners();
}

export async function removeQueuedLink(id: string): Promise<void> {
  const db = await openQueueDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('Unable to remove queued link.'));
  });

  db.close();
  notifyListeners();
}
