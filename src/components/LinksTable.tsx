import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Lock,
  MessageCircle,
  PauseCircle,
  Play,
  QrCode,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { formatShortUrl, TrackedLink } from '../types/link';
import {
  BUTTON_SPRING,
  buttonMotion,
  iconButtonMotion,
  ROW_SPRING,
  subtleButtonMotion,
  TAB_SPRING,
} from '../motion/presets';
import { QRCodeModal } from './QRCodeModal';

interface LinksTableProps {
  links: TrackedLink[];
  loading: boolean;
  onSelectLink: (link: TrackedLink) => void;
  onToggleStatus: (link: TrackedLink) => Promise<void>;
  onDeleteLink: (link: TrackedLink) => Promise<void>;
  onFocusCreate?: () => void;
}

export const LinksTable: React.FC<LinksTableProps> = ({
  links,
  loading,
  onSelectLink,
  onToggleStatus,
  onDeleteLink,
  onFocusCreate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'clicks' | 'recent_click'>('newest');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [qrLink, setQrLink] = useState<TrackedLink | null>(null);

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = links.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.shortCode.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.originalUrl.toLowerCase().includes(q) ||
        item.utmCampaign.toLowerCase().includes(q) ||
        item.customDomain.toLowerCase().includes(q) ||
        item.aliases.some((alias) => alias.toLowerCase().includes(q))
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'clicks') {
        return b.clicks - a.clicks;
      }
      if (sortBy === 'recent_click') {
        const at = a.lastClickedAt ? a.lastClickedAt.getTime() : 0;
        const bt = b.lastClickedAt ? b.lastClickedAt.getTime() : 0;
        return bt - at;
      }
      const at = a.createdAt ? a.createdAt.getTime() : 0;
      const bt = b.createdAt ? b.createdAt.getTime() : 0;
      return bt - at;
    });
    return sorted;
  }, [links, searchQuery, statusFilter, sortBy]);

  const handleCopy = async (link: TrackedLink) => {
    const url = formatShortUrl(link.shortCode, link.customDomain);
    await navigator.clipboard.writeText(url);
    setCopiedId(link.shortCode);
    window.setTimeout(() => {
      setCopiedId((current) => (current === link.shortCode ? null : current));
    }, 1800);
  };

  const handleToggle = async (link: TrackedLink) => {
    setBusyId(link.id);
    try {
      await onToggleStatus(link);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (link: TrackedLink) => {
    setBusyId(link.id);
    try {
      await onDeleteLink(link);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  const nowMs = Date.now();

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-slate-900">
            Tracked Links
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {filteredLinks.length} of {links.length} links shown
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter slug, alias, domain, URL..."
              aria-label="Search tracked links"
              className="h-9 pl-8 pr-3 w-full sm:w-64 text-xs text-slate-900 bg-slate-50/80 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 transition-all"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/60 rounded-xl">
            {(['all', 'active', 'paused'] as const).map((status) => {
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`relative px-3 py-1 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="links-status-tab"
                      transition={TAB_SPRING}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{status}</span>
                </button>
              );
            })}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'clicks' | 'recent_click')}
            aria-label="Sort tracked links"
            className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
          >
            <option value="newest">Sort: Newest</option>
            <option value="clicks">Sort: Most Clicks</option>
            <option value="recent_click">Sort: Recent Click</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="divide-y divide-slate-100">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="px-6 py-4 flex items-center justify-between gap-4 animate-pulse">
              <div className="space-y-2 flex-1">
                <div className="h-4 w-44 bg-slate-100 rounded" />
                <div className="h-3 w-72 bg-slate-100 rounded" />
              </div>
              <div className="h-4 w-16 bg-slate-100 rounded" />
              <div className="h-8 w-24 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : links.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-900">No tracked links yet</p>
          <p className="text-xs text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">
            Create your first short link above to generate a custom redirect URL and start recording click telemetry.
          </p>
          {onFocusCreate && (
            <motion.button
              type="button"
              onClick={onFocusCreate}
              {...buttonMotion}
              className="mt-5 h-9 px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Create First Link
            </motion.button>
          )}
        </div>
      ) : filteredLinks.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-900">No links match your filter</p>
          <p className="text-xs text-slate-500 mt-1">
            Adjust your search query or status filter to view other links.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-3 px-6 font-medium">Short Link &amp; Destination</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Clicks</th>
                <th className="py-3 px-4 font-medium hidden md:table-cell">Created</th>
                <th className="py-3 px-6 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              <AnimatePresence initial={false}>
                {filteredLinks.map((link, idx) => {
                  const localShortUrl = `${window.location.origin}/r/${link.shortCode}`;
                  const isCopied = copiedId === link.shortCode;
                  const isConfirmingDelete = confirmDeleteId === link.id;
                  const isBusy = busyId === link.id;
                  const isExpired = link.expiresAtMs > 0 && nowMs > link.expiresAtMs;
                  const utmSummary = [link.utmSource, link.utmMedium, link.utmCampaign]
                    .filter(Boolean)
                    .join(' / ');

                  return (
                    <motion.tr
                      key={link.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{
                        ...ROW_SPRING,
                        delay: Math.min(idx * 0.018, 0.12),
                      }}
                      whileHover={{
                        backgroundColor: 'rgba(248, 250, 252, 0.92)',
                      }}
                      className="transition-colors group"
                    >
                      <td className="py-4 px-6 max-w-md">
                        <div className="flex items-center gap-2 min-w-0">
                          <motion.button
                            type="button"
                            onClick={() => onSelectLink(link)}
                            whileHover={{ x: 2 }}
                            whileTap={{ scale: 0.98 }}
                            transition={BUTTON_SPRING}
                            className="font-mono text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline truncate"
                          >
                            {link.customDomain
                              ? `${link.customDomain}/r/${link.shortCode}`
                              : `/r/${link.shortCode}`}
                          </motion.button>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {link.title}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-slate-500 min-w-0">
                          {link.linkType === 'whatsapp' && (
                            <>
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium shrink-0">
                                <MessageCircle className="w-3 h-3" />
                                WhatsApp
                              </span>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                            </>
                          )}
                          <a
                            href={link.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="truncate max-w-[260px] hover:text-slate-800 hover:underline"
                          >
                            {link.originalUrl}
                          </a>
                          {link.pinHash && (
                            <>
                              <span className="text-slate-300 shrink-0" aria-hidden="true">
                                ·
                              </span>
                              <span className="inline-flex items-center gap-1 text-slate-600 shrink-0">
                                <Lock className="w-3 h-3" />
                                PIN
                              </span>
                            </>
                          )}
                          {link.expiresAtMs > 0 && (
                            <>
                              <span className="text-slate-300 shrink-0" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 shrink-0 ${
                                  isExpired ? 'text-red-600 font-medium' : 'text-slate-500'
                                }`}
                              >
                                <Clock className="w-3 h-3" />
                                {isExpired
                                  ? 'Expired'
                                  : `Exp ${new Date(link.expiresAtMs).toLocaleDateString('en-US', {
                                      month: 'short',
                                      day: 'numeric',
                                    })}`}
                              </span>
                            </>
                          )}
                          {link.aliases.length > 0 && (
                            <>
                              <span className="text-slate-300 shrink-0" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono text-[11px] text-slate-400 shrink-0">
                                +{link.aliases.length}{' '}
                                {link.aliases.length === 1 ? 'alias' : 'aliases'}
                              </span>
                            </>
                          )}
                          {utmSummary && (
                            <>
                              <span className="text-slate-300 shrink-0" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono text-[11px] text-slate-400 shrink-0">
                                {utmSummary}
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        {isExpired ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            Expired
                          </span>
                        ) : link.status === 'active' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                            <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                            Paused
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {link.clicks.toLocaleString()}
                      </td>

                      <td className="py-4 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap hidden md:table-cell">
                        {link.createdAt
                          ? link.createdAt.toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })
                          : 'Just now'}
                      </td>

                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <AnimatePresence mode="wait" initial={false}>
                          {isConfirmingDelete ? (
                            <motion.div
                              key="confirm"
                              initial={{ opacity: 0, scale: 0.96 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.96 }}
                              transition={BUTTON_SPRING}
                              className="inline-flex items-center gap-2"
                            >
                              <motion.button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDelete(link)}
                                {...subtleButtonMotion}
                                className="h-8 px-3 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                              >
                                Confirm
                              </motion.button>
                              <motion.button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(null)}
                                {...subtleButtonMotion}
                                className="h-8 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                              >
                                Cancel
                              </motion.button>
                            </motion.div>
                          ) : (
                            <motion.div
                              key="actions"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.12 }}
                              className="inline-flex items-center gap-1"
                            >
                              <motion.button
                                type="button"
                                onClick={() => handleCopy(link)}
                                title="Copy short URL"
                                {...subtleButtonMotion}
                                className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                {isCopied ? 'Copied' : 'Copy'}
                              </motion.button>

                              <motion.button
                                type="button"
                                onClick={() => setQrLink(link)}
                                title="Generate QR code"
                                aria-label={`Generate QR code for ${link.shortCode}`}
                                {...iconButtonMotion}
                                className="h-8 w-8 inline-flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                              </motion.button>

                              <motion.a
                                href={localShortUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Test tracked short link"
                                {...iconButtonMotion}
                                className="h-8 w-8 inline-flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </motion.a>

                              <motion.button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggle(link)}
                                title={link.status === 'active' ? 'Pause link' : 'Resume link'}
                                {...iconButtonMotion}
                                className="h-8 w-8 inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                              >
                                {link.status === 'active' ? (
                                  <PauseCircle className="w-3.5 h-3.5" />
                                ) : (
                                  <Play className="w-3.5 h-3.5" />
                                )}
                              </motion.button>

                              <motion.button
                                type="button"
                                onClick={() => onSelectLink(link)}
                                title="Inspect analytics & edit"
                                {...iconButtonMotion}
                                className="h-8 w-8 inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </motion.button>

                              <motion.button
                                type="button"
                                onClick={() => setConfirmDeleteId(link.id)}
                                title="Delete link"
                                {...iconButtonMotion}
                                className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </motion.button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}

      <QRCodeModal link={qrLink} onClose={() => setQrLink(null)} />
    </div>
  );
};
