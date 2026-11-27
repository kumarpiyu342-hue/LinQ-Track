import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Link2,
  Lock,
  PauseCircle,
  RefreshCw,
  SearchX,
  WifiOff,
} from 'lucide-react';
import { recordVerifiedClick, resolveAndTrackRedirect } from '../firebase/linkService';
import { hashLinkPin, PublicRedirect } from '../types/link';

interface RedirectHandlerProps {
  shortCode: string;
  currentUser: User | null;
  authReady: boolean;
  onReturnDashboard: () => void;
}

export const RedirectHandler: React.FC<RedirectHandlerProps> = ({
  shortCode,
  currentUser,
  authReady,
  onReturnDashboard,
}) => {
  const [status, setStatus] = useState<
    | 'loading'
    | 'redirecting'
    | 'paused'
    | 'expired'
    | 'pin_required'
    | 'not_found'
    | 'offline'
    | 'error'
  >('loading');
  const [redirectData, setRedirectData] = useState<PublicRedirect | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingPin, setVerifyingPin] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    let navTimer: number | undefined;

    (async () => {
      setStatus('loading');
      try {
        const result = await resolveAndTrackRedirect(shortCode, currentUser);
        if (cancelled) return;

        if (result.state === 'not_found') {
          setStatus(navigator.onLine ? 'not_found' : 'offline');
          return;
        }
        if (result.state === 'paused') {
          setRedirectData(result.redirect);
          setStatus('paused');
          return;
        }
        if (result.state === 'expired') {
          setRedirectData(result.redirect);
          setStatus('expired');
          return;
        }
        if (result.state === 'pin_required') {
          setRedirectData(result.redirect);
          setStatus('pin_required');
          return;
        }

        setRedirectData(result.redirect);
        setStatus('redirecting');

        navTimer = window.setTimeout(() => {
          window.location.replace(result.redirect.originalUrl);
        }, 650);
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Unable to resolve short link.';
          const isOffline =
            !navigator.onLine ||
            msg.toLowerCase().includes('client is offline') ||
            msg.toLowerCase().includes('unavailable');
          if (isOffline) {
            setStatus('offline');
          } else {
            setErrorMsg(msg);
            setStatus('error');
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      if (navTimer) window.clearTimeout(navTimer);
    };
  }, [shortCode, currentUser, authReady, retryTick]);

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redirectData) return;
    const cleanPin = enteredPin.trim();
    if (!/^[0-9]{4}$/.test(cleanPin)) {
      setPinError('Enter the 4-digit numeric PIN.');
      return;
    }

    setVerifyingPin(true);
    setPinError(null);
    try {
      const digest = await hashLinkPin(redirectData.targetLinkId, cleanPin);
      if (digest !== redirectData.pinHash) {
        setPinError('Incorrect PIN code. Please try again.');
        setVerifyingPin(false);
        return;
      }

      if (currentUser && currentUser.emailVerified && redirectData.ownerId) {
        try {
          await recordVerifiedClick(redirectData.targetLinkId, redirectData.ownerId);
        } catch {
          // Do not block unlocked redirect if click telemetry fails
        }
      }

      setStatus('redirecting');
      window.setTimeout(() => {
        window.location.replace(redirectData.originalUrl);
      }, 450);
    } finally {
      setVerifyingPin(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] bg-editorial-grid flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-7 py-4 bg-[#0B1120] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-blue-400" />
            <span className="text-sm font-semibold tracking-tight">LinqTrack</span>
          </div>
          <span className="font-mono text-xs text-slate-400">/r/{shortCode}</span>
        </div>

        <div className="p-7">
          {status === 'loading' && (
            <div>
              <h1 className="text-lg font-semibold text-slate-900">Resolving Destination</h1>
              <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
                Verifying destination target and link security for{' '}
                <span className="font-mono text-slate-700">/r/{shortCode}</span>...
              </p>
            </div>
          )}

          {status === 'pin_required' && redirectData && (
            <div>
              <div className="flex items-center gap-2.5 text-slate-900 mb-2">
                <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <h1 className="text-lg font-semibold text-slate-900 leading-tight">
                    PIN Protected Link
                  </h1>
                  <p className="text-xs text-slate-500">{redirectData.title}</p>
                </div>
              </div>
              <p className="text-sm text-slate-600 mt-3">
                Enter the 4-digit PIN code to unlock this destination.
              </p>

              <form onSubmit={handleUnlockPin} className="mt-5 space-y-3">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  value={enteredPin}
                  onChange={(e) => {
                    setEnteredPin(e.target.value.replace(/[^\d]/g, '').slice(0, 4));
                    setPinError(null);
                  }}
                  placeholder="••••"
                  aria-label="4-digit PIN code"
                  className="w-full h-12 px-4 text-center font-mono text-xl tracking-[0.6em] text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />

                {pinError && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {pinError}
                  </p>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={verifyingPin}
                    className="h-10 px-5 inline-flex items-center gap-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    {verifyingPin ? 'Verifying...' : 'Unlock Destination'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onReturnDashboard}
                    className="h-10 px-3 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    Dashboard
                  </button>
                </div>
              </form>
            </div>
          )}

          {status === 'redirecting' && redirectData && (
            <div>
              <h1 className="text-lg font-semibold text-slate-900">Redirecting you now</h1>
              <p className="text-sm text-slate-600 mt-1">{redirectData.title}</p>
              <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl font-mono text-xs text-slate-700 break-all">
                {redirectData.originalUrl}
              </div>
              <div className="mt-5 flex items-center gap-3">
                <a
                  href={redirectData.originalUrl}
                  rel="noopener noreferrer"
                  className="h-10 inline-flex items-center gap-2 px-5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Continue Now
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={onReturnDashboard}
                  className="h-10 inline-flex items-center gap-1.5 px-3 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Dashboard
                </button>
              </div>
            </div>
          )}

          {status === 'expired' && redirectData && (
            <div>
              <div className="flex items-center gap-2.5 text-red-600 mb-3">
                <div className="w-9 h-9 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-red-600" />
                </div>
                <h1 className="text-lg font-semibold text-slate-900">Link Expired</h1>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                The short link <span className="font-mono font-medium">/r/{shortCode}</span> expired on{' '}
                <span className="font-mono text-slate-800">
                  {new Date(redirectData.expiresAtMs).toLocaleString()}
                </span>{' '}
                and is no longer accepting traffic.
              </p>
              <button
                type="button"
                onClick={onReturnDashboard}
                className="mt-6 h-10 px-5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Return to LinqTrack
              </button>
            </div>
          )}

          {status === 'paused' && redirectData && (
            <div>
              <div className="flex items-center gap-2.5 text-amber-700 mb-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
                  <PauseCircle className="w-4 h-4 text-amber-700" />
                </div>
                <h1 className="text-lg font-semibold text-slate-900">Link Paused</h1>
              </div>
              <p className="text-sm text-slate-600">
                The short link <span className="font-mono font-medium">/r/{shortCode}</span> is currently paused by its owner.
              </p>
              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={onReturnDashboard}
                  className="h-10 px-5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Return to LinqTrack
                </button>
                <a
                  href={redirectData.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 inline-flex items-center gap-1.5 px-3 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  View Destination
                </a>
              </div>
            </div>
          )}

          {status === 'offline' && (
            <div>
              <div className="flex items-center gap-2.5 text-amber-700 mb-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
                  <WifiOff className="w-4 h-4 text-amber-700" />
                </div>
                <h1 className="text-lg font-semibold text-slate-900">You are offline</h1>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Unable to resolve <span className="font-mono font-medium">/r/{shortCode}</span> without an internet connection. Open your cached workspace or retry once reconnected.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRetryTick((n) => n + 1)}
                  className="h-10 inline-flex items-center gap-1.5 px-5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={onReturnDashboard}
                  className="h-10 px-4 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Open Cached Workspace
                </button>
              </div>
            </div>
          )}

          {(status === 'not_found' || status === 'error') && (
            <div>
              <div className="flex items-center gap-2.5 text-slate-700 mb-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                  <SearchX className="w-4 h-4 text-slate-700" />
                </div>
                <h1 className="text-lg font-semibold text-slate-900">
                  {status === 'error' ? 'Redirect Error' : 'Short Link Not Found'}
                </h1>
              </div>
              <p className="text-sm text-slate-600">
                {errorMsg || `No destination record exists for /r/${shortCode}.`}
              </p>
              <button
                type="button"
                onClick={onReturnDashboard}
                className="mt-6 h-10 px-5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Go to LinqTrack
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
