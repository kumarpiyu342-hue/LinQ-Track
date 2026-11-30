import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  MapPin,
  MousePointerClick,
  Save,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_CONSTRAINTS,
  buildWhatsappUrl,
  ClickEventRecord,
  formatShortUrl,
  LinkStatus,
  LinkType,
  normalizeCustomDomain,
  parseAliasesInput,
  sanitizeWhatsappPhone,
  TrackedLink,
} from '../types/link';
import { recordVerifiedClick, updateShortLink } from '../firebase/linkService';
import {
  BUTTON_SPRING,
  buttonMotion,
  iconButtonMotion,
  PANEL_SPRING,
  subtleButtonMotion,
  TAB_SPRING,
} from '../motion/presets';

interface LinkInspectorDrawerProps {
  link: TrackedLink | null;
  events: ClickEventRecord[];
  onClose: () => void;
}

function toLocalDateTimeValue(ms: number): string {
  if (!ms || ms <= 0) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const LinkInspectorDrawer: React.FC<LinkInspectorDrawerProps> = ({
  link,
  events,
  onClose,
}) => {
  const [linkType, setLinkType] = useState<LinkType>('standard');
  const [title, setTitle] = useState('');
  const [originalUrl, setOriginalUrl] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [whatsappMessage, setWhatsappMessage] = useState('');
  const [utmSource, setUtmSource] = useState('');
  const [utmMedium, setUtmMedium] = useState('');
  const [utmCampaign, setUtmCampaign] = useState('');
  const [expiresAtInput, setExpiresAtInput] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [aliasesInput, setAliasesInput] = useState('');
  const [status, setStatus] = useState<LinkStatus>('active');

  const [saving, setSaving] = useState(false);
  const [testingClick, setTestingClick] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!link) return;
    setLinkType(link.linkType);
    setTitle(link.title);
    setOriginalUrl(link.originalUrl);
    setWhatsappPhone(link.whatsappPhone);
    setWhatsappMessage(link.whatsappMessage);
    setUtmSource(link.utmSource);
    setUtmMedium(link.utmMedium);
    setUtmCampaign(link.utmCampaign);
    setExpiresAtInput(toLocalDateTimeValue(link.expiresAtMs));
    setPinCode(link.pinCode);
    setCustomDomain(link.customDomain);
    setAliasesInput(link.aliases.join(', '));
    setStatus(link.status);
    setFeedback(null);
  }, [link]);

  const linkEvents = useMemo(() => {
    if (!link) return [];
    return events.filter((e) => e.linkId === link.shortCode);
  }, [events, link]);

  const geoBreakdown = useMemo(() => {
    const cityMap = new Map<string, number>();
    const countryMap = new Map<string, number>();

    for (const evt of linkEvents) {
      const cityLabel =
        evt.city && evt.country
          ? `${evt.city}, ${evt.country}`
          : evt.city || 'Unknown City';
      cityMap.set(cityLabel, (cityMap.get(cityLabel) ?? 0) + 1);

      const countryLabel = evt.country || 'Unknown Region';
      countryMap.set(countryLabel, (countryMap.get(countryLabel) ?? 0) + 1);
    }

    const total = linkEvents.length || 1;
    const topCities = Array.from(cityMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({
        name,
        count,
        pct: Math.round((count / total) * 100),
      }));

    const topCountries = Array.from(countryMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({
        name,
        count,
        pct: Math.round((count / total) * 100),
      }));

    return { topCities, topCountries };
  }, [linkEvents]);

  const displayShortUrl = link ? formatShortUrl(link.shortCode, link.customDomain) : '';
  const localTestUrl = link ? `${window.location.origin}/r/${link.shortCode}` : '';

  const handleCopy = async () => {
    if (!displayShortUrl) return;
    await navigator.clipboard.writeText(displayShortUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!link) return;
    setSaving(true);
    setFeedback(null);
    try {
      const expiresAtMs = expiresAtInput ? new Date(expiresAtInput).getTime() : 0;
      if (expiresAtInput && Number.isNaN(expiresAtMs)) {
        throw new Error('Enter a valid expiration date and time.');
      }

      const sanitizedPhone = sanitizeWhatsappPhone(whatsappPhone);
      const nextUrl =
        linkType === 'whatsapp'
          ? buildWhatsappUrl(sanitizedPhone, whatsappMessage)
          : originalUrl;

      await updateShortLink(
        link.id,
        link.ownerId,
        {
          linkType,
          title,
          originalUrl: nextUrl,
          whatsappPhone: sanitizedPhone,
          whatsappMessage,
          utmSource: linkType === 'standard' ? utmSource : '',
          utmMedium: linkType === 'standard' ? utmMedium : '',
          utmCampaign: linkType === 'standard' ? utmCampaign : '',
          expiresAtMs,
          pinCode,
          customDomain: normalizeCustomDomain(customDomain),
          aliases: parseAliasesInput(aliasesInput, link.shortCode),
          status,
        },
        link.aliases
      );
      setFeedback({ type: 'ok', text: 'Changes saved to Firestore.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save changes.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestClick = async () => {
    if (!link) return;
    if (link.status !== 'active') {
      setFeedback({
        type: 'err',
        text: 'Resume this link to Active before recording a click.',
      });
      return;
    }
    if (link.expiresAtMs > 0 && Date.now() > link.expiresAtMs) {
      setFeedback({
        type: 'err',
        text: 'This link has expired. Clear or extend the expiration date first.',
      });
      return;
    }
    setTestingClick(true);
    setFeedback(null);
    try {
      await recordVerifiedClick(link.shortCode, link.ownerId);
      setFeedback({ type: 'ok', text: 'Recorded verified click event (+1).' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to record click.',
      });
    } finally {
      setTestingClick(false);
    }
  };

  return (
    <AnimatePresence>
      {link && (
        <motion.div
          key="inspector-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.aside
            key={link.id}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={PANEL_SPRING}
            className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            aria-label="Inspect tracked link"
          >
            <div className="px-6 py-4 bg-[#0B1120] text-white flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-400">
                  Link Inspector · {link.linkType === 'whatsapp' ? 'WhatsApp Direct' : 'Standard URL'}
                </p>
                <h2 className="text-base font-semibold text-white font-mono truncate mt-0.5">
                  {link.customDomain
                    ? `${link.customDomain}/r/${link.shortCode}`
                    : `/r/${link.shortCode}`}
                </h2>
              </div>
              <motion.button
                type="button"
                onClick={onClose}
                aria-label="Close inspector"
                {...iconButtonMotion}
                className="h-9 w-9 inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </motion.button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-600">Shareable Short URL</span>
                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {link.clicks.toLocaleString()} total clicks
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={displayShortUrl}
                    className="flex-1 h-9 px-3 font-mono text-xs text-slate-800 bg-white border border-slate-200 rounded-xl select-all"
                  />
                  <motion.button
                    type="button"
                    onClick={handleCopy}
                    {...subtleButtonMotion}
                    className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </motion.button>
                </div>

                {link.aliases.length > 0 && (
                  <p className="text-[11px] text-slate-500 font-mono">
                    Aliases: {link.aliases.map((a) => `/r/${a}`).join(' · ')}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <motion.a
                    href={localTestUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    {...subtleButtonMotion}
                    className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Redirect
                  </motion.a>
                  <motion.button
                    type="button"
                    disabled={testingClick || link.status !== 'active'}
                    onClick={handleTestClick}
                    {...subtleButtonMotion}
                    className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <MousePointerClick className="w-3.5 h-3.5" />
                    {testingClick ? 'Recording...' : 'Record Test Click'}
                  </motion.button>
                </div>
              </div>

              <section className="border border-slate-200/90 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-blue-600" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      Geo-Location Insights
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Timezone &amp; locale
                  </span>
                </div>

                {linkEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    City and country breakdown will appear after the first tracked click.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <h4 className="text-xs font-medium text-slate-600 mb-2.5 flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        Top Cities
                      </h4>
                      <div className="space-y-2.5">
                        {geoBreakdown.topCities.map((item) => (
                          <div key={item.name}>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="text-slate-800 truncate max-w-[140px]">
                                {item.name}
                              </span>
                              <span className="font-mono text-slate-500 tabular-nums shrink-0">
                                {item.count} · {item.pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-blue-600 rounded-full"
                                style={{ width: `${Math.max(item.pct, 6)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-medium text-slate-600 mb-2.5 flex items-center gap-1.5">
                        <Globe className="w-3 h-3 text-slate-400" />
                        Top Countries
                      </h4>
                      <div className="space-y-2.5">
                        {geoBreakdown.topCountries.map((item) => (
                          <div key={item.name}>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="text-slate-800 truncate max-w-[140px]">
                                {item.name}
                              </span>
                              <span className="font-mono text-slate-500 tabular-nums shrink-0">
                                {item.count} · {item.pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-slate-900 rounded-full"
                                style={{ width: `${Math.max(item.pct, 6)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              <form onSubmit={handleSave} className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Link Configuration</h3>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Campaign Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_CONSTRAINTS.TITLE_MAX}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full h-10 px-3 text-sm text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                  />
                </div>

                {linkType === 'whatsapp' ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        WhatsApp Phone Number
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={BLUEPRINT_CONSTRAINTS.WHATSAPP_PHONE_MAX}
                        value={whatsappPhone}
                        onChange={(e) => setWhatsappPhone(e.target.value)}
                        className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Pre-filled Message
                      </label>
                      <textarea
                        rows={2}
                        maxLength={BLUEPRINT_CONSTRAINTS.WHATSAPP_MSG_MAX}
                        value={whatsappMessage}
                        onChange={(e) => setWhatsappMessage(e.target.value)}
                        className="w-full p-3 text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Destination URL
                    </label>
                    <input
                      type="url"
                      required
                      maxLength={BLUEPRINT_CONSTRAINTS.URL_MAX}
                      value={originalUrl}
                      onChange={(e) => setOriginalUrl(e.target.value)}
                      className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-slate-700">
                        Expiration Date
                      </label>
                      {expiresAtInput && (
                        <button
                          type="button"
                          onClick={() => setExpiresAtInput('')}
                          className="text-[11px] text-blue-600 hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <input
                      type="datetime-local"
                      value={expiresAtInput}
                      onChange={(e) => setExpiresAtInput(e.target.value)}
                      className="w-full h-10 px-2.5 text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-slate-700">
                        4-Digit PIN
                      </label>
                      {pinCode && (
                        <button
                          type="button"
                          onClick={() => setPinCode('')}
                          className="text-[11px] text-blue-600 hover:underline"
                        >
                          Remove PIN
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                      placeholder="No PIN set"
                      className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Custom Domain
                    </label>
                    <input
                      type="text"
                      maxLength={BLUEPRINT_CONSTRAINTS.CUSTOM_DOMAIN_MAX}
                      value={customDomain}
                      onChange={(e) => setCustomDomain(e.target.value)}
                      placeholder="go.yourbrand.com"
                      className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Aliases (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={aliasesInput}
                      onChange={(e) => setAliasesInput(e.target.value)}
                      placeholder="promo, vip"
                      className="w-full h-10 px-3 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                    />
                  </div>
                </div>

                {linkType === 'standard' && (
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Source</label>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_CONSTRAINTS.UTM_MAX}
                        value={utmSource}
                        onChange={(e) => setUtmSource(e.target.value)}
                        placeholder="utm_source"
                        className="w-full h-10 px-2.5 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Medium</label>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_CONSTRAINTS.UTM_MAX}
                        value={utmMedium}
                        onChange={(e) => setUtmMedium(e.target.value)}
                        placeholder="utm_medium"
                        className="w-full h-10 px-2.5 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Campaign</label>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_CONSTRAINTS.UTM_MAX}
                        value={utmCampaign}
                        onChange={(e) => setUtmCampaign(e.target.value)}
                        placeholder="utm_campaign"
                        className="w-full h-10 px-2.5 font-mono text-xs text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200/60 rounded-xl">
                    {(['active', 'paused'] as const).map((st) => {
                      const active = status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatus(st)}
                          className={`relative px-3 py-1 text-xs font-medium rounded-lg capitalize transition-colors ${
                            active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="inspector-status-tab"
                              transition={TAB_SPRING}
                              className="absolute inset-0 bg-white rounded-lg shadow-xs"
                            />
                          )}
                          <span className="relative z-10">{st}</span>
                        </button>
                      );
                    })}
                  </div>

                  <motion.button
                    type="submit"
                    disabled={saving}
                    {...buttonMotion}
                    className="h-10 px-5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Saving...' : 'Save Changes'}
                  </motion.button>
                </div>

                <AnimatePresence>
                  {feedback && (
                    <motion.p
                      key={feedback.text}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={BUTTON_SPRING}
                      className={`text-xs font-medium ${
                        feedback.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {feedback.text}
                    </motion.p>
                  )}
                </AnimatePresence>
              </form>

              <div className="pt-5 border-t border-slate-100">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">Recent Click Events</h3>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {linkEvents.length} logged
                  </span>
                </div>

                {linkEvents.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No individual click events logged for this slug yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-xl overflow-hidden">
                    {linkEvents.slice(0, 12).map((evt) => (
                      <motion.div
                        key={evt.id}
                        whileHover={{ backgroundColor: 'rgba(248, 250, 252, 0.9)', x: 2 }}
                        transition={BUTTON_SPRING}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 text-slate-700 truncate">
                          <span className="font-medium text-slate-900">
                            {evt.city}, {evt.country}
                          </span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>{evt.device}</span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>{evt.browser}</span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-500">{evt.referrer}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                          {evt.clickedAt
                            ? evt.clickedAt.toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Just now'}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
