import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, CloudOff, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { QueuedLinkItem } from '../offline/linkQueue';
import { ROW_SPRING, subtleButtonMotion } from '../motion/presets';

interface OfflineQueueBannerProps {
  isOnline: boolean;
  queuedLinks: QueuedLinkItem[];
  syncing: boolean;
  lastSyncedCount: number;
  onSyncNow: () => Promise<void>;
  onRetryItem: (id: string) => Promise<void>;
  onDiscardItem: (id: string) => Promise<void>;
}

export const OfflineQueueBanner: React.FC<OfflineQueueBannerProps> = ({
  isOnline,
  queuedLinks,
  syncing,
  lastSyncedCount,
  onSyncNow,
  onRetryItem,
  onDiscardItem,
}) => {
  if (isOnline && queuedLinks.length === 0 && lastSyncedCount === 0) {
    return null;
  }

  return (
    <section aria-label="Offline and sync queue status" className="space-y-3">
      <AnimatePresence>
        {lastSyncedCount > 0 && queuedLinks.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={ROW_SPRING}
            className="bg-emerald-50/90 border border-emerald-200 rounded-2xl px-5 py-3.5 flex items-center gap-3"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <p className="text-xs font-medium text-emerald-950">
              Connection restored — synced{' '}
              <span className="font-mono font-semibold tabular-nums">{lastSyncedCount}</span>{' '}
              queued {lastSyncedCount === 1 ? 'link' : 'links'} to Firestore.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {(!isOnline || queuedLinks.length > 0) && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={ROW_SPRING}
          className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden"
        >
          <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  !isOnline
                    ? 'bg-amber-50 border border-amber-200 text-amber-700'
                    : 'bg-blue-50 border border-blue-200 text-blue-600'
                }`}
              >
                {!isOnline ? (
                  <CloudOff className="w-4 h-4" />
                ) : (
                  <UploadCloud className="w-4 h-4" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {!isOnline ? 'Offline Workspace Active' : 'Offline Queue Pending Sync'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {!isOnline
                    ? 'Cached links remain viewable. New short links are saved in IndexedDB and sync automatically when you reconnect.'
                    : `${queuedLinks.length} ${
                        queuedLinks.length === 1 ? 'link' : 'links'
                      } waiting in IndexedDB to sync to Firestore.`}
                </p>
              </div>
            </div>

            {isOnline && queuedLinks.length > 0 && (
              <motion.button
                type="button"
                disabled={syncing}
                onClick={() => void onSyncNow()}
                {...subtleButtonMotion}
                className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync Now'}
              </motion.button>
            )}
          </div>

          {queuedLinks.length > 0 && (
            <div className="divide-y divide-slate-100">
              <AnimatePresence initial={false}>
                {queuedLinks.map((item) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={ROW_SPRING}
                    whileHover={{ backgroundColor: 'rgba(248, 250, 252, 0.85)' }}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-semibold text-slate-900">
                          /r/{item.input.shortCode}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-600 truncate">
                          {item.input.originalUrl ||
                            (item.input.whatsappPhone
                              ? `WhatsApp +${item.input.whatsappPhone}`
                              : 'Pending target')}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px]">
                        {item.status === 'failed' ? (
                          <span className="font-medium text-red-600">
                            Sync failed: {item.errorMessage || 'Unknown error'}
                          </span>
                        ) : item.status === 'syncing' ? (
                          <span className="font-medium text-blue-600">
                            Syncing to Firestore...
                          </span>
                        ) : (
                          <span className="font-medium text-amber-700">
                            Queued in IndexedDB ·{' '}
                            {new Date(item.queuedAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isOnline && item.status === 'failed' && (
                        <motion.button
                          type="button"
                          onClick={() => void onRetryItem(item.id)}
                          {...subtleButtonMotion}
                          className="h-8 px-3 inline-flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry
                        </motion.button>
                      )}
                      <motion.button
                        type="button"
                        disabled={item.status === 'syncing'}
                        onClick={() => void onDiscardItem(item.id)}
                        title="Remove from offline queue"
                        {...subtleButtonMotion}
                        className="h-8 px-3 inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </motion.button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </motion.div>
      )}
    </section>
  );
};
