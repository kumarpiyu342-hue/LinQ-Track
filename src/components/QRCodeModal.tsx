import React, { useRef, useState } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import { formatShortUrl, TrackedLink } from '../types/link';

interface QRCodeModalProps {
  link: TrackedLink | null;
  onClose: () => void;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({ link, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [includeLabel, setIncludeLabel] = useState(true);
  const [useCustomDomain, setUseCustomDomain] = useState(true);
  const svgWrapperRef = useRef<HTMLDivElement | null>(null);
  const hiddenCanvasRef = useRef<HTMLDivElement | null>(null);

  if (!link) return null;

  const hasCustomDomain = Boolean(link.customDomain);
  const shortUrl =
    hasCustomDomain && useCustomDomain
      ? formatShortUrl(link.shortCode, link.customDomain)
      : `${window.location.origin}/r/${link.shortCode}`;

  const handleCopyUrl = async () => {
    await navigator.clipboard.writeText(shortUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPNG = () => {
    const sourceCanvas = hiddenCanvasRef.current?.querySelector('canvas');
    if (!sourceCanvas) return;

    const qrSize = 768;
    const padding = 96;
    const footerHeight = includeLabel ? 120 : 0;
    const outWidth = qrSize + padding * 2;
    const outHeight = qrSize + padding * 2 + footerHeight;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outWidth;
    outCanvas.height = outHeight;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outWidth, outHeight);
    ctx.drawImage(sourceCanvas, padding, padding, qrSize, qrSize);

    if (includeLabel) {
      ctx.fillStyle = '#0F172A';
      ctx.font = '600 30px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      const displayLabel =
        hasCustomDomain && useCustomDomain
          ? `${link.customDomain}/r/${link.shortCode}`
          : `/r/${link.shortCode}`;
      ctx.fillText(displayLabel, outWidth / 2, qrSize + padding + 44);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 22px system-ui, -apple-system, sans-serif';
      const truncatedTitle =
        link.title.length > 38 ? `${link.title.slice(0, 35)}...` : link.title;
      ctx.fillText(truncatedTitle, outWidth / 2, qrSize + padding + 88);
    }

    const dataUrl = outCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `linqtrack-${link.shortCode}-qr.png`;
    a.click();
  };

  const handleDownloadSVG = () => {
    const svgEl = svgWrapperRef.current?.querySelector('svg');
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `linqtrack-${link.shortCode}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-modal-title"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4 text-blue-600" />
            </div>
            <h2
              id="qr-modal-title"
              className="text-base font-semibold text-slate-900 truncate"
            >
              QR Code · /r/{link.shortCode}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR code modal"
            className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center">
          <div
            ref={svgWrapperRef}
            className="p-5 bg-slate-50 border border-slate-200/80 rounded-2xl"
          >
            <div className="p-3 bg-white rounded-xl border border-slate-200/60">
              <QRCodeSVG
                value={shortUrl}
                size={196}
                bgColor="#FFFFFF"
                fgColor="#0B1120"
                level="H"
                marginSize={1}
              />
            </div>
          </div>

          <div ref={hiddenCanvasRef} className="hidden" aria-hidden="true">
            <QRCodeCanvas
              value={shortUrl}
              size={768}
              bgColor="#FFFFFF"
              fgColor="#0B1120"
              level="H"
              marginSize={1}
            />
          </div>

          <div className="w-full mt-5 text-center">
            <p className="text-sm font-semibold text-slate-900 truncate">{link.title}</p>
            <p className="font-mono text-xs text-slate-500 truncate mt-0.5">{shortUrl}</p>
          </div>

          {hasCustomDomain && (
            <div className="mt-4 flex items-center gap-1 p-1 bg-slate-100 border border-slate-200/60 rounded-xl">
              <button
                type="button"
                onClick={() => setUseCustomDomain(true)}
                className={`px-3 py-1 text-xs font-medium rounded-lg transition-all ${
                  useCustomDomain
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {link.customDomain}
              </button>
              <button
                type="button"
                onClick={() => setUseCustomDomain(false)}
                className={`px-3 py-1 text-xs font-medium rounded-lg transition-all ${
                  !useCustomDomain
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                App Route
              </button>
            </div>
          )}

          <label className="mt-4 inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeLabel}
              onChange={(e) => setIncludeLabel(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Include slug caption on downloaded PNG
          </label>

          <div className="w-full grid grid-cols-3 gap-2.5 mt-5 pt-5 border-t border-slate-100">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? 'Copied' : 'Copy URL'}
            </button>

            <button
              type="button"
              onClick={handleDownloadSVG}
              className="h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Save SVG
            </button>

            <button
              type="button"
              onClick={handleDownloadPNG}
              className="h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Save PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
