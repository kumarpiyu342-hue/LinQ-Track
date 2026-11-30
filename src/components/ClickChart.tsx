import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BUTTON_SPRING, TAB_SPRING } from '../motion/presets';
import { ClickEventRecord } from '../types/link';

interface ClickChartProps {
  events: ClickEventRecord[];
  rangeDays: 7 | 14 | 30;
  onRangeChange: (days: 7 | 14 | 30) => void;
}

interface DayBucket {
  key: string;
  label: string;
  fullDate: string;
  count: number;
}

export const ClickChart: React.FC<ClickChartProps> = ({
  events,
  rangeDays,
  onRangeChange,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const buckets = useMemo<DayBucket[]>(() => {
    const now = new Date();
    const map = new Map<string, number>();
    const list: DayBucket[] = [];

    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      map.set(key, 0);
      list.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        fullDate: d.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }),
        count: 0,
      });
    }

    for (const evt of events) {
      if (!evt.clickedAt) continue;
      const d = evt.clickedAt;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      if (map.has(key)) {
        map.set(key, (map.get(key) ?? 0) + 1);
      }
    }

    return list.map((b) => ({ ...b, count: map.get(b.key) ?? 0 }));
  }, [events, rangeDays]);

  const totalInWindow = useMemo(
    () => buckets.reduce((acc, b) => acc + b.count, 0),
    [buckets]
  );

  const maxCount = useMemo(
    () => Math.max(4, ...buckets.map((b) => b.count)),
    [buckets]
  );

  const deviceBreakdown = useMemo(() => {
    const counts = { Desktop: 0, Mobile: 0, Tablet: 0 };
    for (const e of events) {
      counts[e.device] = (counts[e.device] ?? 0) + 1;
    }
    const total = events.length || 1;
    return [
      { label: 'Desktop', count: counts.Desktop, pct: Math.round((counts.Desktop / total) * 100) },
      { label: 'Mobile', count: counts.Mobile, pct: Math.round((counts.Mobile / total) * 100) },
      { label: 'Tablet', count: counts.Tablet, pct: Math.round((counts.Tablet / total) * 100) },
    ];
  }, [events]);

  const topReferrers = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of events) {
      const ref = e.referrer || 'Direct';
      map.set(ref, (map.get(ref) ?? 0) + 1);
    }
    const total = events.length || 1;
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, count]) => ({
        name,
        count,
        pct: Math.round((count / total) * 100),
      }));
  }, [events]);

  const chartWidth = 680;
  const chartHeight = 208;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 28;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;

  const points = buckets.map((b, idx) => {
    const x =
      buckets.length > 1
        ? padLeft + (idx / (buckets.length - 1)) * innerW
        : padLeft + innerW / 2;
    const y = padTop + innerH - (b.count / maxCount) * innerH;
    return { x, y, ...b };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(
          1
        )} L ${points[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const hoveredPoint = hoveredIndex !== null ? points[hoveredIndex] : null;
  const yTicks = [0, Math.round(maxCount / 2), maxCount];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <div className="xl:col-span-8 bg-white border border-slate-200/90 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="text-base font-semibold tracking-tight text-slate-900">
              Click Velocity
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {totalInWindow.toLocaleString()} verified clicks in the last {rangeDays} days
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/60 rounded-xl">
            {([7, 14, 30] as const).map((days) => {
              const active = rangeDays === days;
              return (
                <button
                  key={days}
                  type="button"
                  onClick={() => onRangeChange(days)}
                  className={`relative px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="chart-range-tab"
                      transition={TAB_SPRING}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{days}D</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-54 overflow-visible"
            role="img"
            aria-label={`Click velocity over the last ${rangeDays} days`}
          >
            <defs>
              <linearGradient id="linqChartFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {yTicks.map((tick) => {
              const y = padTop + innerH - (tick / maxCount) * innerH;
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={chartWidth - padRight}
                    y2={y}
                    stroke="#EEF2F6"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono tabular-nums"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {areaPath && <path d={areaPath} fill="url(#linqChartFill)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#2563EB"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {points.map((pt, idx) => {
              const showXLabel =
                idx === 0 ||
                idx === points.length - 1 ||
                (rangeDays === 7 && idx % 2 === 0) ||
                (rangeDays === 14 && idx % 3 === 0) ||
                (rangeDays === 30 && idx % 6 === 0);

              return (
                <g key={pt.key}>
                  {showXLabel && (
                    <text
                      x={pt.x}
                      y={chartHeight - 6}
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {pt.label}
                    </text>
                  )}

                  {hoveredIndex === idx && (
                    <>
                      <line
                        x1={pt.x}
                        y1={padTop}
                        x2={pt.x}
                        y2={padTop + innerH}
                        stroke="#94A3B8"
                        strokeDasharray="2 2"
                      />
                      <circle cx={pt.x} cy={pt.y} r={9} fill="#2563EB" fillOpacity="0.14" />
                    </>
                  )}

                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredIndex === idx ? 4.5 : pt.count > 0 ? 3 : 0}
                    fill="#2563EB"
                    stroke="#FFFFFF"
                    strokeWidth="1.75"
                  />

                  <rect
                    x={pt.x - innerW / buckets.length / 2}
                    y={padTop}
                    width={Math.max(12, innerW / buckets.length)}
                    height={innerH + 10}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoveredIndex(idx)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  />
                </g>
              );
            })}
          </svg>

          <AnimatePresence>
            {hoveredPoint && (
              <motion.div
                key={hoveredPoint.key}
                initial={{ opacity: 0, y: 4, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 2, scale: 0.97 }}
                transition={BUTTON_SPRING}
                className="pointer-events-none absolute top-1 right-2 bg-slate-950 text-white px-3 py-1.5 rounded-xl text-xs flex items-center gap-3 shadow-lg"
              >
                <span className="text-slate-300">{hoveredPoint.fullDate}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {hoveredPoint.count} {hoveredPoint.count === 1 ? 'click' : 'clicks'}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="xl:col-span-4 bg-white border border-slate-200/90 rounded-2xl p-6 flex flex-col justify-between gap-6">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-slate-900">
            Device &amp; Referrer Split
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {events.length > 0
              ? `Computed from ${events.length.toLocaleString()} logged clicks`
              : 'Telemetry populates once links are clicked'}
          </p>

          <div className="mt-5 space-y-3.5">
            {deviceBreakdown.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-700">{item.label}</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {item.count} · {item.pct}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-slate-900 rounded-full transition-all duration-200"
                    style={{
                      width: `${events.length > 0 ? Math.max(item.pct, item.count > 0 ? 4 : 0) : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <h4 className="text-xs font-semibold text-slate-800 mb-3">Top Referrers</h4>
          {topReferrers.length === 0 ? (
            <p className="text-xs text-slate-400">No referrer traffic recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {topReferrers.map((ref) => (
                <div key={ref.name} className="flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-700 truncate max-w-[180px]">
                    {ref.name}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    {ref.count} ({ref.pct}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
