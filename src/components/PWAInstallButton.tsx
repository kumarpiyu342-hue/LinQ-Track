import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'inline';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'inline'
      ? 'h-11 px-5 inline-flex items-center justify-center gap-2 text-sm font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl transition-all duration-150 whitespace-nowrap shrink-0'
      : 'w-full h-9 px-3 inline-flex items-center justify-center gap-2 text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/25 rounded-lg transition-colors whitespace-nowrap';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClasses}>
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-blue-600" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  {isIOS ? 'Install on iPhone / iPad' : 'Install LinqTrack App'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-5 space-y-3 text-sm text-slate-600">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-slate-900 mt-0.5">
                    01.
                  </span>
                  <span>
                    Tap the <Share className="w-3.5 h-3.5 inline mx-0.5 text-blue-600" />{' '}
                    <strong>Share</strong> button in Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-slate-900 mt-0.5">
                    02.
                  </span>
                  <span>
                    Scroll down and select <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-slate-900 mt-0.5">
                    03.
                  </span>
                  <span>
                    Tap <strong>Add</strong> to launch LinqTrack as a standalone app.
                  </span>
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-2.5 text-sm text-slate-600 leading-relaxed">
                <p>
                  LinqTrack is configured as an installable PWA. If you are viewing inside an embedded preview frame, open the app directly in its own browser tab first.
                </p>
                <p>
                  Then click the install icon in your browser&apos;s address bar (Chrome / Edge) or tap <strong>Add to Home Screen</strong> from the browser menu.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full h-10 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-slate-950 border border-amber-500/40 px-4 py-2.5 text-xs font-medium text-amber-200 shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Offline Mode · Showing cached workspace</span>
    </div>
  );
};
