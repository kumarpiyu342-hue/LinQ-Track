import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  ArrowUpRight,
  BarChart3,
  Clock,
  Globe,
  LayoutDashboard,
  Link as LinkIcon,
  Link2,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  WifiOff,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './firebase/config';
import {
  deleteShortLink,
  ensureUserProfile,
  saveUserDefaultDomain,
  subscribeToUserClickEvents,
  subscribeToUserLinks,
  updateShortLink,
} from './firebase/linkService';
import { ClickEventRecord, TrackedLink } from './types/link';
import { CreateLinkForm } from './components/CreateLinkForm';
import { ClickChart } from './components/ClickChart';
import { LinksTable } from './components/LinksTable';
import { LinkInspectorDrawer } from './components/LinkInspectorDrawer';
import { OfflineQueueBanner } from './components/OfflineQueueBanner';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RedirectHandler } from './components/RedirectHandler';
import { useOfflineLinkSync } from './hooks/useOfflineLinkSync';
import {
  BUTTON_SPRING,
  buttonMotion,
  iconButtonMotion,
  PANEL_SPRING,
  ROW_SPRING,
  subtleButtonMotion,
  TAB_SPRING,
} from './motion/presets';

type NavTab = 'overview' | 'links' | 'analytics';

function parseRedirectSlug(pathname: string): string | null {
  const match = pathname.match(/^\/r\/([a-zA-Z0-9_-]+)\/?$/);
  return match ? match[1] : null;
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [links, setLinks] = useState<TrackedLink[]>([]);
  const [events, setEvents] = useState<ClickEventRecord[]>([]);
  const [linksLoading, setLinksLoading] = useState(true);
  const [dataError, setDataError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [defaultCustomDomain, setDefaultCustomDomain] = useState('');
  const [domainModalOpen, setDomainModalOpen] = useState(false);
  const [domainInput, setDomainInput] = useState('');
  const [domainSaving, setDomainSaving] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);

  const createSectionRef = useRef<HTMLDivElement | null>(null);
  const {
    isOnline,
    queuedLinks,
    syncing,
    lastSyncedCount,
    syncNow,
    retryItem,
    discardItem,
  } = useOfflineLinkSync(user);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const domain = await ensureUserProfile(nextUser);
          setDefaultCustomDomain(domain);
        } catch (err) {
          setDataError(err instanceof Error ? err : new Error(String(err)));
        }
      } else {
        setDefaultCustomDomain('');
        setLinks([]);
        setEvents([]);
        setLinksLoading(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    setLinksLoading(true);
    setDataError(null);

    const unsubLinks = subscribeToUserLinks(
      user.uid,
      (nextLinks) => {
        setLinks(nextLinks);
        setLinksLoading(false);
      },
      (err) => {
        setDataError(err);
        setLinksLoading(false);
      }
    );

    const unsubEvents = subscribeToUserClickEvents(
      user.uid,
      (nextEvents) => {
        setEvents(nextEvents);
      },
      (err) => {
        setDataError(err);
      }
    );

    return () => {
      unsubLinks();
      unsubEvents();
    };
  }, [authReady, user]);

  const selectedLink = useMemo(
    () => links.find((l) => l.id === selectedLinkId) ?? null,
    [links, selectedLinkId]
  );

  const kpis = useMemo(() => {
    const totalLinks = links.length;
    const activeLinks = links.filter((l) => l.status === 'active').length;
    const totalClicks = links.reduce((sum, l) => sum + l.clicks, 0);
    const topLink = links.reduce<TrackedLink | null>(
      (best, cur) => (!best || cur.clicks > best.clicks ? cur : best),
      null
    );
    return { totalLinks, activeLinks, totalClicks, topLink };
  }, [links]);

  if (dataError) {
    throw dataError;
  }

  const redirectSlug = parseRedirectSlug(pathname);

  const handleReturnDashboard = () => {
    window.history.pushState({}, '', '/');
    setPathname('/');
  };

  if (redirectSlug) {
    return (
      <MotionConfig reducedMotion="user">
        <RedirectHandler
          shortCode={redirectSlug}
          currentUser={user}
          authReady={authReady}
          onReturnDashboard={handleReturnDashboard}
        />
      </MotionConfig>
    );
  }

  if (pathname === '/offline') {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#F7F8FA] bg-editorial-grid flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={PANEL_SPRING}
            className="max-w-md w-full bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-sm"
          >
            <div className="px-7 py-4 bg-[#0B1120] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-blue-400" />
                <span className="text-sm font-semibold tracking-tight">LinqTrack</span>
              </div>
              <span className="text-xs text-slate-400">Offline State</span>
            </div>
            <div className="p-7">
              <div className="flex items-center gap-2.5 text-amber-700 mb-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
                  <WifiOff className="w-4 h-4 text-amber-700" />
                </div>
                <h1 className="text-lg font-semibold text-slate-900">
                  {isOnline ? 'Back Online' : 'You are currently offline'}
                </h1>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isOnline
                  ? 'Your internet connection is restored. Return to the workspace to sync any queued short links.'
                  : 'LinqTrack cached your workspace for offline access. Any short links you create while offline are saved in IndexedDB and sync automatically when connectivity returns.'}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <motion.button
                  type="button"
                  onClick={handleReturnDashboard}
                  {...buttonMotion}
                  className="h-10 px-5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Open Workspace
                </motion.button>
                <motion.button
                  type="button"
                  onClick={() => window.location.reload()}
                  {...subtleButtonMotion}
                  className="h-10 px-4 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Retry Connection
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      </MotionConfig>
    );
  }

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError(message);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleToggleStatus = async (link: TrackedLink) => {
    const nextStatus = link.status === 'active' ? 'paused' : 'active';
    await updateShortLink(
      link.id,
      link.ownerId,
      {
        originalUrl: link.originalUrl,
        title: link.title,
        linkType: link.linkType,
        whatsappPhone: link.whatsappPhone,
        whatsappMessage: link.whatsappMessage,
        utmSource: link.utmSource,
        utmMedium: link.utmMedium,
        utmCampaign: link.utmCampaign,
        expiresAtMs: link.expiresAtMs,
        pinCode: link.pinCode,
        customDomain: link.customDomain,
        aliases: link.aliases,
        status: nextStatus,
      },
      link.aliases
    );
  };

  const handleDeleteLink = async (link: TrackedLink) => {
    const relatedIds = events
      .filter((e) => e.linkId === link.shortCode)
      .map((e) => e.id);
    await deleteShortLink(link.id, link.aliases, relatedIds);
    if (selectedLinkId === link.id) {
      setSelectedLinkId(null);
    }
  };

  const handleOpenDomainModal = () => {
    setDomainInput(defaultCustomDomain);
    setDomainError(null);
    setDomainModalOpen(true);
    setMobileMenuOpen(false);
  };

  const handleSaveDefaultDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setDomainSaving(true);
    setDomainError(null);
    try {
      const saved = await saveUserDefaultDomain(user.uid, domainInput);
      setDefaultCustomDomain(saved);
      setDomainModalOpen(false);
    } catch (err) {
      setDomainError(err instanceof Error ? err.message : 'Unable to save custom domain.');
    } finally {
      setDomainSaving(false);
    }
  };

  const handleFocusCreate = () => {
    if (activeTab === 'analytics') {
      setActiveTab('overview');
    }
    window.setTimeout(() => {
      createSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const input =
        (document.getElementById('originalUrlInput') as HTMLInputElement | null) ||
        (document.getElementById('whatsappPhoneInput') as HTMLInputElement | null);
      input?.focus();
    }, 60);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <div className="w-2 h-2 rounded-full bg-blue-600" />
          <span>Initializing LinqTrack workspace...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#F7F8FA] bg-editorial-grid flex flex-col">
          <header className="bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-6 lg:px-10 h-16 flex items-center justify-between gap-8 sticky top-0 z-30">
            <a
              href="/"
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              LinqTrack
            </a>

            <nav
              aria-label="Product sections"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
            >
              <a
                href="#routing"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Routing
              </a>
              <a
                href="#whatsapp"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                WhatsApp Direct
              </a>
              <a
                href="#security"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                PIN &amp; Expiry
              </a>
              <a
                href="#analytics"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Geo Insights
              </a>
            </nav>

            <motion.button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              {...buttonMotion}
              className="h-9 px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {signingIn ? 'Signing in...' : 'Sign in'}
            </motion.button>
          </header>

          <main className="flex-1 flex flex-col justify-center max-w-6xl w-full mx-auto px-6 lg:px-10 py-14 lg:py-20">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={PANEL_SPRING}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch"
            >
              <div className="lg:col-span-7 flex flex-col justify-center">
                <p className="text-xs font-semibold text-blue-600 mb-3">
                  Smart Link Tracker &amp; Attribution Console
                </p>
                <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.03em] text-slate-900 leading-[1.08] [text-wrap:balance]">
                  Branded short links with real-time click velocity.
                </h1>
                <p className="text-base text-slate-600 mt-5 max-w-xl leading-relaxed">
                  Launch custom domain redirects, direct WhatsApp chat links, 4-digit PIN gates, and expiration schedules with city-level click telemetry stored directly in Firestore.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <motion.button
                    type="button"
                    disabled={signingIn}
                    onClick={handleGoogleSignIn}
                    {...buttonMotion}
                    className="h-11 px-6 inline-flex items-center justify-center gap-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{signingIn ? 'Connecting Google Account...' : 'Continue with Google'}</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </motion.button>
                  <PWAInstallButton variant="inline" />
                </div>

                {!isOnline && (
                  <div className="mt-6 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
                    <WifiOff className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                    <span>
                      You are currently offline. Google Sign-In requires an active internet connection; once signed in, your cached workspace and IndexedDB link queue work offline.
                    </span>
                  </div>
                )}

                {authError && (
                  <div
                    role="alert"
                    className="mt-5 px-4 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl"
                  >
                    {authError}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 flex flex-col">
                <motion.div
                  whileHover={{ y: -2 }}
                  transition={PANEL_SPRING}
                  className="h-full bg-[#0B1120] text-white rounded-2xl border border-slate-800 p-6 flex flex-col justify-between shadow-xl"
                >
                  <div>
                    <div className="flex items-center justify-between pb-4 border-b border-slate-800/90">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-400">Custom Domain Route</p>
                        <p className="font-mono text-sm font-semibold text-blue-400 truncate mt-0.5">
                          go.brand.co/r/launch-vip
                        </p>
                      </div>
                      <span className="font-mono text-xs text-emerald-400 shrink-0">Active</span>
                    </div>

                    <div className="mt-5 space-y-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400 flex items-center gap-2">
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                          WhatsApp Direct Target
                        </span>
                        <span className="font-mono text-slate-200">wa.me/9198•••</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400 flex items-center gap-2">
                          <Lock className="w-3.5 h-3.5 text-blue-400" />
                          Access Gate
                        </span>
                        <span className="font-mono text-slate-200">4-Digit PIN Hash</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400 flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-amber-400" />
                          Secondary Aliases
                        </span>
                        <span className="font-mono text-slate-200">/r/vip · /r/early</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 pt-5 border-t border-slate-800/90">
                    <div className="flex items-baseline justify-between mb-3">
                      <span className="text-xs text-slate-400">14-Day Velocity Curve</span>
                      <span className="font-mono text-xs text-slate-200 tabular-nums">
                        Mumbai · London · New York
                      </span>
                    </div>
                    <svg
                      viewBox="0 0 320 68"
                      className="w-full h-16 overflow-visible"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="landingSpark" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.35" />
                          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M 0 58 L 36 48 L 72 52 L 108 35 L 144 39 L 180 22 L 216 26 L 252 14 L 288 18 L 320 8 L 320 68 L 0 68 Z"
                        fill="url(#landingSpark)"
                      />
                      <path
                        d="M 0 58 L 36 48 L 72 52 L 108 35 L 144 39 L 180 22 L 216 26 L 252 14 L 288 18 L 320 8"
                        fill="none"
                        stroke="#60A5FA"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="320" cy="8" r="3.5" fill="#60A5FA" />
                    </svg>
                  </div>
                </motion.div>
              </div>
            </motion.div>

            <div
              id="routing"
              className="grid grid-cols-1 md:grid-cols-4 gap-6 mt-14 pt-10 border-t border-slate-200/80"
            >
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  01. Custom Domains &amp; Aliases
                </h2>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Assign branded hostnames and up to 5 secondary alias slugs routed to one campaign counter.
                </p>
              </div>
              <div id="whatsapp">
                <h2 className="text-sm font-semibold text-slate-900">
                  02. WhatsApp Direct Builder
                </h2>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Turn any phone number and pre-filled message into a tracked short redirect link.
                </p>
              </div>
              <div id="security">
                <h2 className="text-sm font-semibold text-slate-900">
                  03. PIN Gates &amp; Expiry
                </h2>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Enforce 4-digit hashed PIN verification and scheduled expiration cutoffs before redirecting.
                </p>
              </div>
              <div id="analytics">
                <h2 className="text-sm font-semibold text-slate-900">
                  04. City &amp; Offline Sync
                </h2>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Inspect visitor city, country, device, and referrer splits while queueing offline links in IndexedDB.
                </p>
              </div>
            </div>
          </main>
        </div>
      </MotionConfig>
    );
  }

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'links', label: 'Tracked Links', icon: <LinkIcon className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  const tabTitles: Record<NavTab, string> = {
    overview: 'Overview',
    links: 'Tracked Links',
    analytics: 'Analytics',
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8FA] flex">
        {/* Desktop Obsidian Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between bg-[#0B1120] text-slate-100 border-r border-slate-800/80">
          <div>
            <div className="h-16 px-6 flex items-center gap-2.5 border-b border-slate-800/80">
              <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
                <Link2 className="w-4 h-4 text-white" />
              </div>
              <span className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
                LinqTrack
              </span>
            </div>

            <nav className="p-4 space-y-1" aria-label="Workspace navigation">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    whileHover={isActive ? undefined : { x: 2 }}
                    whileTap={{ scale: 0.985 }}
                    transition={BUTTON_SPRING}
                    className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap ${
                      isActive ? 'text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sidebar-nav-tab"
                        transition={TAB_SPRING}
                        className="absolute inset-0 bg-blue-600 rounded-xl shadow-xs"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-3">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                  </motion.button>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-slate-800/80">
            <div className="flex items-center gap-3 mb-4 px-1">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-semibold text-white shrink-0">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  {user.displayName || 'Workspace User'}
                </p>
                <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
              </div>
            </div>

            <div className="space-y-2">
              <motion.button
                type="button"
                onClick={handleOpenDomainModal}
                {...subtleButtonMotion}
                className="w-full h-9 px-3 inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-lg transition-colors whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="truncate">
                  {defaultCustomDomain || 'Custom Domain'}
                </span>
              </motion.button>
              <PWAInstallButton variant="sidebar" />
              <motion.button
                type="button"
                onClick={handleSignOut}
                {...subtleButtonMotion}
                className="w-full h-9 px-3 inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-300 hover:text-white bg-transparent hover:bg-slate-800/70 border border-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </motion.button>
            </div>
          </div>
        </aside>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              key="mobile-nav-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 lg:hidden bg-slate-950/50 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            >
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={PANEL_SPRING}
                className="w-68 bg-[#0B1120] text-slate-100 h-full border-r border-slate-800 flex flex-col justify-between p-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div>
                  <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
                        <Link2 className="w-4 h-4 text-white" />
                      </div>
                      <span className="text-base font-bold tracking-tight text-white">
                        LinqTrack
                      </span>
                    </div>
                    <motion.button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-label="Close navigation"
                      {...iconButtonMotion}
                      className="h-9 w-9 inline-flex items-center justify-center text-slate-400 hover:text-white rounded-lg"
                    >
                      <X className="w-4 h-4" />
                    </motion.button>
                  </div>
                  <nav className="mt-4 space-y-1">
                    {navItems.map((item) => (
                      <motion.button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        whileTap={{ scale: 0.98 }}
                        transition={BUTTON_SPRING}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors ${
                          activeTab === item.id
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                        }`}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </motion.button>
                    ))}
                  </nav>
                </div>

                <div className="space-y-2">
                  <motion.button
                    type="button"
                    onClick={handleOpenDomainModal}
                    {...subtleButtonMotion}
                    className="w-full h-10 px-3 inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Globe className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span className="truncate">
                      {defaultCustomDomain || 'Custom Domain'}
                    </span>
                  </motion.button>
                  <PWAInstallButton variant="sidebar" />
                  <motion.button
                    type="button"
                    onClick={handleSignOut}
                    {...subtleButtonMotion}
                    className="w-full h-10 px-3 inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-300 hover:text-white border border-slate-800 rounded-lg"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </motion.button>
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-6 lg:px-8 flex items-center justify-between gap-8 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <motion.button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation"
                {...iconButtonMotion}
                className="lg:hidden h-9 w-9 inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-lg shrink-0"
              >
                <Menu className="w-5 h-5" />
              </motion.button>
              <div className="flex items-center gap-2 text-sm truncate">
                <span className="text-slate-400 hidden sm:inline">Workspace</span>
                <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="font-semibold text-slate-900 truncate">
                  {tabTitles[activeTab]}
                </span>
              </div>
            </div>

            <motion.button
              type="button"
              onClick={handleFocusCreate}
              {...buttonMotion}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Short Link
            </motion.button>
          </header>

          <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
            <OfflineQueueBanner
              isOnline={isOnline}
              queuedLinks={queuedLinks}
              syncing={syncing}
              lastSyncedCount={lastSyncedCount}
              onSyncNow={syncNow}
              onRetryItem={retryItem}
              onDiscardItem={discardItem}
            />

            {/* 4-Column Full-Width KPI Strip */}
            {activeTab !== 'links' && (
              <section
                aria-label="Key link metrics"
                className="bg-white border border-slate-200/90 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80"
              >
                <div className="p-6">
                  <p className="text-xs font-medium text-slate-500">Total Short Links</p>
                  <p className="text-3xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums mt-2">
                    {kpis.totalLinks.toLocaleString()}
                  </p>
                </div>
                <div className="p-6">
                  <p className="text-xs font-medium text-slate-500">Active Redirects</p>
                  <p className="text-3xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums mt-2">
                    {kpis.activeLinks.toLocaleString()}
                  </p>
                </div>
                <div className="p-6">
                  <p className="text-xs font-medium text-slate-500">Total Verified Clicks</p>
                  <p className="text-3xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums mt-2">
                    {kpis.totalClicks.toLocaleString()}
                  </p>
                </div>
                <div className="p-6 min-w-0">
                  <p className="text-xs font-medium text-slate-500">Top Performing Slug</p>
                  {kpis.topLink ? (
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <motion.button
                        type="button"
                        onClick={() => setSelectedLinkId(kpis.topLink!.id)}
                        whileHover={{ x: 2 }}
                        whileTap={{ scale: 0.98 }}
                        transition={BUTTON_SPRING}
                        className="font-mono text-lg font-semibold text-blue-600 hover:underline truncate"
                      >
                        /r/{kpis.topLink.shortCode}
                      </motion.button>
                      <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                        {kpis.topLink.clicks.toLocaleString()} clicks
                      </span>
                    </div>
                  ) : (
                    <p className="text-3xl font-semibold text-slate-300 font-mono mt-2">—</p>
                  )}
                </div>
              </section>
            )}

            {/* Create Short Link Form */}
            {(activeTab === 'overview' || activeTab === 'links') && (
              <motion.div
                ref={createSectionRef}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={PANEL_SPRING}
              >
                <CreateLinkForm userId={user.uid} defaultCustomDomain={defaultCustomDomain} />
              </motion.div>
            )}

            {/* Click Analytics */}
            {(activeTab === 'overview' || activeTab === 'analytics') && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={PANEL_SPRING}
              >
                <ClickChart
                  events={events}
                  rangeDays={rangeDays}
                  onRangeChange={setRangeDays}
                />
              </motion.div>
            )}

            {/* Recent Click Stream (Analytics Tab) */}
            {activeTab === 'analytics' && (
              <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
                <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-semibold tracking-tight text-slate-900">
                      Recent Click Stream
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Latest {Math.min(events.length, 25)} logged redirect events
                    </p>
                  </div>
                </div>

                {events.length === 0 ? (
                  <div className="px-6 py-12 text-center text-xs text-slate-500">
                    No click telemetry recorded yet. Open any active short link or use Record Test Click in the inspector.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {events.slice(0, 25).map((evt, idx) => (
                      <motion.div
                        key={evt.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          ...ROW_SPRING,
                          delay: Math.min(idx * 0.015, 0.12),
                        }}
                        whileHover={{
                          backgroundColor: 'rgba(248, 250, 252, 0.9)',
                          x: 2,
                        }}
                        className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs transition-colors"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-mono font-semibold text-blue-600">
                            /r/{evt.linkId}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-900 font-medium">
                            {evt.city}, {evt.country}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-600">{evt.device}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-600">{evt.browser}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-500 truncate">{evt.referrer}</span>
                        </div>

                        <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                          {evt.clickedAt
                            ? evt.clickedAt.toLocaleString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Just now'}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Tracked Links Data Grid */}
            {(activeTab === 'overview' || activeTab === 'links') && (
              <LinksTable
                links={links}
                loading={linksLoading}
                onSelectLink={(link) => setSelectedLinkId(link.id)}
                onToggleStatus={handleToggleStatus}
                onDeleteLink={handleDeleteLink}
                onFocusCreate={handleFocusCreate}
              />
            )}
          </main>
        </div>

        <LinkInspectorDrawer
          link={selectedLink}
          events={events}
          onClose={() => setSelectedLinkId(null)}
        />

        <AnimatePresence>
          {domainModalOpen && (
            <motion.div
              key="domain-modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
              onClick={() => setDomainModalOpen(false)}
            >
              <motion.div
                key="domain-modal-dialog"
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={PANEL_SPRING}
                role="dialog"
                aria-modal="true"
                aria-labelledby="custom-domain-title"
                className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 id="custom-domain-title" className="text-base font-semibold text-slate-900">
                      Workspace Custom Domain
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Set a default branded hostname to pre-fill new short links and QR codes.
                    </p>
                  </div>
                  <motion.button
                    type="button"
                    onClick={() => setDomainModalOpen(false)}
                    aria-label="Close custom domain dialog"
                    {...iconButtonMotion}
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </motion.button>
                </div>

                <form onSubmit={handleSaveDefaultDomain} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="workspaceDomainInput"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Custom Hostname
                    </label>
                    <input
                      id="workspaceDomainInput"
                      type="text"
                      value={domainInput}
                      onChange={(e) => setDomainInput(e.target.value)}
                      placeholder="go.yourbrand.com"
                      className="w-full h-11 px-3.5 text-sm font-mono bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600"
                    />
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Leave blank to use your workspace origin URL by default.
                    </p>
                  </div>

                  {domainError && (
                    <div
                      role="alert"
                      className="px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl"
                    >
                      {domainError}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <motion.button
                      type="button"
                      onClick={() => setDomainModalOpen(false)}
                      {...subtleButtonMotion}
                      className="h-9 px-4 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
                    >
                      Cancel
                    </motion.button>
                    <motion.button
                      type="submit"
                      disabled={domainSaving}
                      {...buttonMotion}
                      className="h-9 px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                    >
                      {domainSaving ? 'Saving...' : 'Save Domain'}
                    </motion.button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
