import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { createShortLink } from '../firebase/linkService';
import {
  getQueuedLinks,
  QueuedLinkItem,
  removeQueuedLink,
  subscribeToQueueChanges,
  updateQueuedLinkStatus,
} from '../offline/linkQueue';
import { useOnlineStatus } from './usePWAInstall';

export function useOfflineLinkSync(user: User | null) {
  const isOnline = useOnlineStatus();
  const [queuedLinks, setQueuedLinks] = useState<QueuedLinkItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedCount, setLastSyncedCount] = useState(0);
  const syncLockRef = useRef(false);

  const refreshQueue = useCallback(async () => {
    if (!user) {
      setQueuedLinks([]);
      return;
    }
    try {
      const items = await getQueuedLinks(user.uid);
      setQueuedLinks(items);
    } catch {
      // Ignore if IndexedDB is blocked in private context
    }
  }, [user]);

  useEffect(() => {
    void refreshQueue();
    return subscribeToQueueChanges(() => {
      void refreshQueue();
    });
  }, [refreshQueue]);

  const syncPendingLinks = useCallback(
    async (includeFailed = false) => {
      if (!user || !navigator.onLine || syncLockRef.current) return;

      syncLockRef.current = true;
      setSyncing(true);

      let synced = 0;
      try {
        const items = await getQueuedLinks(user.uid);
        const candidates = items.filter((item) =>
          includeFailed ? item.status !== 'syncing' : item.status === 'pending'
        );

        for (const item of candidates) {
          if (!navigator.onLine) break;
          await updateQueuedLinkStatus(item.id, 'syncing');

          try {
            const raw = item.input;
            await createShortLink(user.uid, {
              shortCode: raw.shortCode ?? '',
              originalUrl: raw.originalUrl ?? '',
              title: raw.title ?? '',
              linkType: raw.linkType === 'whatsapp' ? 'whatsapp' : 'standard',
              whatsappPhone: raw.whatsappPhone ?? '',
              whatsappMessage: raw.whatsappMessage ?? '',
              utmSource: raw.utmSource ?? '',
              utmMedium: raw.utmMedium ?? '',
              utmCampaign: raw.utmCampaign ?? '',
              expiresAtMs: typeof raw.expiresAtMs === 'number' ? raw.expiresAtMs : 0,
              pinCode: raw.pinCode ?? '',
              customDomain: raw.customDomain ?? '',
              aliases: Array.isArray(raw.aliases) ? raw.aliases : [],
            });
            await removeQueuedLink(item.id);
            synced += 1;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Sync failed.';
            const isNetworkDrop =
              !navigator.onLine ||
              msg.toLowerCase().includes('offline') ||
              msg.toLowerCase().includes('network');

            if (isNetworkDrop) {
              await updateQueuedLinkStatus(item.id, 'pending');
              break;
            }
            await updateQueuedLinkStatus(item.id, 'failed', msg);
          }
        }

        if (synced > 0) {
          setLastSyncedCount(synced);
        }
      } finally {
        syncLockRef.current = false;
        setSyncing(false);
        await refreshQueue();
      }
    },
    [user, refreshQueue]
  );

  useEffect(() => {
    if (isOnline && user) {
      void syncPendingLinks(false);
    }
  }, [isOnline, user, syncPendingLinks]);

  useEffect(() => {
    if (lastSyncedCount === 0) return;
    const timer = window.setTimeout(() => setLastSyncedCount(0), 5000);
    return () => window.clearTimeout(timer);
  }, [lastSyncedCount]);

  const retryItem = useCallback(
    async (id: string) => {
      await updateQueuedLinkStatus(id, 'pending');
      if (navigator.onLine) {
        await syncPendingLinks(false);
      }
    },
    [syncPendingLinks]
  );

  const discardItem = useCallback(async (id: string) => {
    await removeQueuedLink(id);
  }, []);

  return {
    isOnline,
    queuedLinks,
    syncing,
    lastSyncedCount,
    syncNow: () => syncPendingLinks(true),
    retryItem,
    discardItem,
  };
}
