import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CloudOff,
  Copy,
  Link2,
  MessageCircle,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BLUEPRINT_CONSTRAINTS,
  buildDestinationUrlWithUtm,
  buildWhatsappUrl,
  formatShortUrl,
  generateRandomSlug,
  LinkType,
  normalizeCustomDomain,
  normalizeShortCode,
  parseAliasesInput,
  sanitizeWhatsappPhone,
  validateCreateLinkInput,
} from '../types/link';
import { checkShortCodeAvailability, createShortLink } from '../firebase/linkService';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import {
  BUTTON_SPRING,
  buttonMotion,
  PANEL_SPRING,
  subtleButtonMotion,
  TAB_SPRING,
} from '../motion/presets';
import { enqueueLink } from '../offline/linkQueue';

interface CreateLinkFormProps {
  userId: string;
  defaultCustomDomain?: string;
  onCreated?: (shortCode: string) => void;
  compact?: boolean;
}

export const CreateLinkForm: React.FC<CreateLinkFormProps> = ({
  userId,
  defaultCustomDomain = '',
  onCreated,
  compact = false,
}) => {
  const [linkType, setLinkType] = useState<LinkType>('standard');
  const [originalUrl, setOriginalUrl] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [whatsappMessage, setWhatsappMessage] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [title, setTitle] = useState('');

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [utmSource, setUtmSource] = useState('');
  const [utmMedium, setUtmMedium] = useState('');
  const [utmCampaign, setUtmCampaign] = useState('');
  const [expiresAtInput, setExpiresAtInput] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [customDomain, setCustomDomain] = useState(defaultCustomDomain);
  const [aliasesInput, setAliasesInput] = useState('');

  const isOnline = useOnlineStatus();
  const [availability, setAvailability] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'offline'
  >('idle');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdShortUrl, setCreatedShortUrl] = useState<string | null>(null);
  const [queuedSlug, setQueuedSlug] = useState<string | null>(null);
  const [copiedCreated, setCopiedCreated] = useState(false);

  useEffect(() => {
    setCustomDomain((prev) => (prev ? prev : defaultCustomDomain));
  }, [defaultCustomDomain]);

  useEffect(() => {
    const trimmed = shortCode.trim();
    if (
      trimmed.length < BLUEPRINT_CONSTRAINTS.SHORT_CODE_MIN ||
      !BLUEPRINT_CONSTRAINTS.SHORT_CODE_REGEX.test(trimmed)
    ) {
      setAvailability('idle');
      return;
    }

    if (!isOnline) {
      setAvailability('offline');
      return;
    }

    let cancelled = false;
    setAvailability('checking');
    const timer = window.setTimeout(async () => {
      try {
        const available = await checkShortCodeAvailability(trimmed);
        if (!cancelled) {
          setAvailability(available ? 'available' : 'taken');
        }
      } catch {
        if (!cancelled) setAvailability('idle');
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [shortCode, isOnline]);

  const handleGenerateSlug = () => {
    setShortCode(generateRandomSlug(6));
    setError(null);
  };

  const handleSlugChange = (value: string) => {
    setShortCode(normalizeShortCode(value));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedShortUrl(null);
    setQueuedSlug(null);

    const slug = shortCode.trim() || generateRandomSlug(6);
    const expiresAtMs = expiresAtInput ? new Date(expiresAtInput).getTime() : 0;
    if (expiresAtInput && (Number.isNaN(expiresAtMs) || expiresAtMs <= Date.now())) {
      setError('Expiration date must be in the future.');
      return;
    }

    const aliases = parseAliasesInput(aliasesInput, slug);
    const sanitizedPhone = sanitizeWhatsappPhone(whatsappPhone);
    const computedOriginalUrl =
      linkType === 'whatsapp'
        ? buildWhatsappUrl(sanitizedPhone, whatsappMessage)
        : originalUrl.trim();

    const input = {
      originalUrl: computedOriginalUrl,
      shortCode: slug,
      title: title.trim(),
      linkType,
      whatsappPhone: sanitizedPhone,
      whatsappMessage: whatsappMessage.trim(),
      utmSource: linkType === 'standard' ? utmSource.trim() : '',
      utmMedium: linkType === 'standard' ? utmMedium.trim() : '',
      utmCampaign: linkType === 'standard' ? utmCampaign.trim() : '',
      expiresAtMs,
      pinCode: pinCode.trim(),
      customDomain: normalizeCustomDomain(customDomain),
      aliases,
    };

    const validationErr = validateCreateLinkInput(input);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const resetForm = () => {
      setOriginalUrl('');
      setWhatsappPhone('');
      setWhatsappMessage('');
      setShortCode('');
      setTitle('');
      setUtmSource('');
      setUtmMedium('');
      setUtmCampaign('');
      setExpiresAtInput('');
      setPinCode('');
      setAliasesInput('');
      setAvailability('idle');
    };

    setSubmitting(true);
    try {
      if (!navigator.onLine) {
        await enqueueLink(userId, input);
        setQueuedSlug(slug);
        resetForm();
        return;
      }

      await createShortLink(userId, input);
      setCreatedShortUrl(formatShortUrl(slug, input.customDomain));
      resetForm();
      onCreated?.(slug);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create short link.';
      const isNetworkIssue =
        !navigator.onLine ||
        msg.toLowerCase().includes('client is offline') ||
        msg.toLowerCase().includes('unavailable') ||
        msg.toLowerCase().includes('network');

      if (isNetworkIssue) {
        try {
          await enqueueLink(userId, input);
          setQueuedSlug(slug);
          resetForm();
          return;
        } catch (queueErr) {
          setError(
            queueErr instanceof Error
              ? queueErr.message
              : 'Unable to queue link offline.'
          );
          return;
        }
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCreated = async () => {
    if (!createdShortUrl) return;
    await navigator.clipboard.writeText(createdShortUrl);
    setCopiedCreated(true);
    window.setTimeout(() => setCopiedCreated(false), 1800);
  };

  const previewTargetUrl =
    linkType === 'whatsapp'
      ? buildWhatsappUrl(whatsappPhone, whatsappMessage)
      : originalUrl.trim()
        ? buildDestinationUrlWithUtm(originalUrl, utmSource, utmMedium, utmCampaign)
        : '';

  const previewShortUrl = formatShortUrl(shortCode.trim() || 'your-slug', customDomain);
  const parsedAliases = parseAliasesInput(aliasesInput, shortCode.trim() || undefined);
  const activeOptionCount =
    (expiresAtInput ? 1 : 0) +
    (pinCode ? 1 : 0) +
    (customDomain.trim() ? 1 : 0) +
    (parsedAliases.length > 0 ? 1 : 0) +
    (linkType === 'standard' && (utmSource || utmMedium || utmCampaign) ? 1 : 0);

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden"
    >
      <div className="px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Create Short Link
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Build branded redirects or WhatsApp direct chat links with optional PIN locks, expiration, and aliases.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl border border-slate-200/60">
            <button
              type="button"
              onClick={() => {
                setLinkType('standard');
                setError(null);
              }}
              className={`relative px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                linkType === 'standard'
                  ? 'text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {linkType === 'standard' && (
                <motion.span
                  layoutId="create-type-tab"
                  transition={TAB_SPRING}
                  className="absolute inset-0 bg-white rounded-lg shadow-xs"
                />
              )}
              <span className="relative z-10">Standard URL</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLinkType('whatsapp');
                setError(null);
              }}
              className={`relative inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                linkType === 'whatsapp'
                  ? 'text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {linkType === 'whatsapp' && (
                <motion.span
                  layoutId="create-type-tab"
                  transition={TAB_SPRING}
                  className="absolute inset-0 bg-white rounded-lg shadow-xs"
                />
              )}
              <MessageCircle className="relative z-10 w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="relative z-10">WhatsApp Direct</span>
            </button>
          </div>

          <motion.button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            {...subtleButtonMotion}
            className={`h-9 inline-flex items-center gap-1.5 text-xs font-medium px-3.5 rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
              showAdvanced || activeOptionCount > 0
                ? 'text-slate-900 bg-slate-50 border-slate-300'
                : 'text-slate-600 hover:text-slate-900 bg-white border-slate-200 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            <span>Options{activeOptionCount > 0 ? ` (${activeOptionCount})` : ''}</span>
            {showAdvanced ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </motion.button>
        </div>
      </div>

      <div className="p-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={linkType}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className={`grid gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}
          >
            {linkType === 'standard' ? (
              <div className={compact ? '' : 'lg:col-span-5'}>
                <label
                  htmlFor="originalUrlInput"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Destination URL
                </label>
                <input
                  id="originalUrlInput"
                  type="url"
                  required
                  maxLength={BLUEPRINT_CONSTRAINTS.URL_MAX}
                  value={originalUrl}
                  onChange={(e) => {
                    setOriginalUrl(e.target.value);
                    setError(null);
                  }}
                  placeholder="https://example.com/launch-page"
                  className="w-full h-11 px-3.5 text-sm text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 transition-all placeholder:text-slate-400"
                />
              </div>
            ) : (
              <>
                <div className={compact ? '' : 'lg:col-span-2'}>
                  <label
                    htmlFor="whatsappPhoneInput"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    WhatsApp Phone
                  </label>
                  <input
                    id="whatsappPhoneInput"
                    type="tel"
                    required
                    maxLength={BLUEPRINT_CONSTRAINTS.WHATSAPP_PHONE_MAX}
                    value={whatsappPhone}
                    onChange={(e) => {
                      setWhatsappPhone(e.target.value);
                      setError(null);
                    }}
                    placeholder="+91 9876543210"
                    className="w-full h-11 px-3.5 font-mono text-sm text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:border-emerald-600 transition-all placeholder:text-slate-400"
                  />
                </div>

                <div className={compact ? '' : 'lg:col-span-3'}>
                  <label
                    htmlFor="whatsappMsgInput"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Pre-filled Message
                  </label>
                  <input
                    id="whatsappMsgInput"
                    type="text"
                    maxLength={BLUEPRINT_CONSTRAINTS.WHATSAPP_MSG_MAX}
                    value={whatsappMessage}
                    onChange={(e) => {
                      setWhatsappMessage(e.target.value);
                      setError(null);
                    }}
                    placeholder="Hi, I'm interested in your offer!"
                    className="w-full h-11 px-3.5 text-sm text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:border-emerald-600 transition-all placeholder:text-slate-400"
                  />
                </div>
              </>
            )}

            <div className={compact ? '' : 'lg:col-span-4'}>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="shortCodeInput" className="block text-xs font-medium text-slate-700">
                  Custom Short Code
                </label>
                {availability === 'checking' && (
                  <span className="text-[11px] text-slate-400">Checking...</span>
                )}
                {availability === 'available' && (
                  <span className="text-[11px] font-medium text-emerald-700">Available</span>
                )}
                {availability === 'taken' && (
                  <span className="text-[11px] font-medium text-red-600">Already taken</span>
                )}
                {availability === 'offline' && (
                  <span className="text-[11px] font-medium text-amber-700">
                    Offline · verified on sync
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-400">
                    /r/
                  </span>
                  <input
                    id="shortCodeInput"
                    type="text"
                    maxLength={BLUEPRINT_CONSTRAINTS.SHORT_CODE_MAX}
                    value={shortCode}
                    onChange={(e) => handleSlugChange(e.target.value)}
                    placeholder={linkType === 'whatsapp' ? 'chat-support' : 'offer2026'}
                    className="w-full h-11 pl-9 pr-3 font-mono text-sm text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 transition-all placeholder:text-slate-400"
                  />
                </div>
                <motion.button
                  type="button"
                  onClick={handleGenerateSlug}
                  title="Generate random slug"
                  {...subtleButtonMotion}
                  className="h-11 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                  Random
                </motion.button>
              </div>
            </div>

            <div className={compact ? '' : 'lg:col-span-3'}>
              <label htmlFor="linkTitleInput" className="block text-xs font-medium text-slate-700 mb-1.5">
                Campaign Label (Optional)
              </label>
              <input
                id="linkTitleInput"
                type="text"
                maxLength={BLUEPRINT_CONSTRAINTS.TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={linkType === 'whatsapp' ? 'Sales Desk WhatsApp' : 'Spring Release'}
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 transition-all placeholder:text-slate-400"
              />
            </div>
          </motion.div>
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {showAdvanced && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={PANEL_SPRING}
              className="mt-5 pt-5 border-t border-slate-100 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label htmlFor="expiresAtInput" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Expiration Date
                  </label>
                  <input
                    id="expiresAtInput"
                    type="datetime-local"
                    value={expiresAtInput}
                    onChange={(e) => {
                      setExpiresAtInput(e.target.value);
                      setError(null);
                    }}
                    className="w-full h-10 px-3 text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="pinCodeInput" className="block text-xs font-medium text-slate-700 mb-1.5">
                    4-Digit PIN Lock
                  </label>
                  <input
                    id="pinCodeInput"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinCode}
                    onChange={(e) => {
                      setPinCode(e.target.value.replace(/[^\d]/g, '').slice(0, 4));
                      setError(null);
                    }}
                    placeholder="e.g. 4820"
                    className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="customDomainInput" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Custom Domain
                  </label>
                  <input
                    id="customDomainInput"
                    type="text"
                    maxLength={BLUEPRINT_CONSTRAINTS.CUSTOM_DOMAIN_MAX}
                    value={customDomain}
                    onChange={(e) => {
                      setCustomDomain(e.target.value);
                      setError(null);
                    }}
                    placeholder="go.yourbrand.com"
                    className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="aliasesInput" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Custom Aliases (Up to 5)
                  </label>
                  <input
                    id="aliasesInput"
                    type="text"
                    value={aliasesInput}
                    onChange={(e) => {
                      setAliasesInput(e.target.value);
                      setError(null);
                    }}
                    placeholder="promo, vip-deal"
                    className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                  />
                </div>
              </div>

              {linkType === 'standard' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  <div>
                    <label htmlFor="utmSource" className="block text-xs font-medium text-slate-700 mb-1.5">
                      utm_source
                    </label>
                    <input
                      id="utmSource"
                      type="text"
                      maxLength={BLUEPRINT_CONSTRAINTS.UTM_MAX}
                      value={utmSource}
                      onChange={(e) => setUtmSource(e.target.value)}
                      placeholder="newsletter"
                      className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="utmMedium" className="block text-xs font-medium text-slate-700 mb-1.5">
                      utm_medium
                    </label>
                    <input
                      id="utmMedium"
                      type="text"
                      maxLength={BLUEPRINT_CONSTRAINTS.UTM_MAX}
                      value={utmMedium}
                      onChange={(e) => setUtmMedium(e.target.value)}
                      placeholder="email"
                      className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="utmCampaign" className="block text-xs font-medium text-slate-700 mb-1.5">
                      utm_campaign
                    </label>
                    <input
                      id="utmCampaign"
                      type="text"
                      maxLength={BLUEPRINT_CONSTRAINTS.UTM_MAX}
                      value={utmCampaign}
                      onChange={(e) => setUtmCampaign(e.target.value)}
                      placeholder="q4_launch"
                      className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                    />
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-5 pt-5 border-t border-slate-100">
          <div className="min-w-0 text-xs text-slate-500">
            <div className="flex items-center gap-2 truncate">
              <Link2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="font-mono font-medium text-slate-800 truncate">
                {previewShortUrl}
              </span>
              {pinCode && (
                <>
                  <span className="text-slate-300 shrink-0" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-600 shrink-0">PIN protected</span>
                </>
              )}
              {parsedAliases.length > 0 && (
                <>
                  <span className="text-slate-300 shrink-0" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-slate-500 shrink-0">
                    +{parsedAliases.length}{' '}
                    {parsedAliases.length === 1 ? 'alias' : 'aliases'}
                  </span>
                </>
              )}
            </div>
            {previewTargetUrl && (
              <p className="font-mono text-[11px] text-slate-400 truncate mt-1">
                Destination: {previewTargetUrl}
              </p>
            )}
          </div>

          <motion.button
            type="submit"
            disabled={submitting || availability === 'taken'}
            {...buttonMotion}
            className={`h-11 px-6 inline-flex items-center justify-center gap-2 text-sm font-medium text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
              linkType === 'whatsapp'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {submitting
              ? 'Saving...'
              : isOnline
                ? linkType === 'whatsapp'
                  ? 'Create WhatsApp Link'
                  : 'Create Short Link'
                : 'Queue Offline Link'}
          </motion.button>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div
              key="form-error"
              role="alert"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={BUTTON_SPRING}
              className="mt-4 px-4 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl"
            >
              {error}
            </motion.div>
          )}

          {queuedSlug && (
            <motion.div
              key="form-queued"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={BUTTON_SPRING}
              className="mt-4 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3"
            >
              <CloudOff className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <span className="text-xs font-semibold text-amber-900">
                  Saved offline in IndexedDB
                </span>
                <p className="text-xs text-amber-800 mt-0.5">
                  <span className="font-mono font-medium">/r/{queuedSlug}</span> will sync automatically to Firestore when your connection is restored.
                </p>
              </div>
            </motion.div>
          )}

          {createdShortUrl && (
            <motion.div
              key="form-created"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={BUTTON_SPRING}
              className="mt-4 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <span className="text-xs font-semibold text-emerald-900">Short link ready</span>
                <p className="font-mono text-xs text-emerald-800 truncate mt-0.5">
                  {createdShortUrl}
                </p>
              </div>
              <motion.button
                type="button"
                onClick={handleCopyCreated}
                {...subtleButtonMotion}
                className="h-8 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-emerald-950 bg-white border border-emerald-200 hover:bg-emerald-100/60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {copiedCreated ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCreated ? 'Copied' : 'Copy Link'}
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </form>
  );
};
