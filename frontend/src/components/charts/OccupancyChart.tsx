import React from 'react';
import { TriangleAlert } from 'lucide-react';

interface OccupancyChartProps {
  blocks: { code: string; type: string; density: number; current: number; capacity: number }[];
  threshold: number;
  ariaLabel: string;
}

const TICKS = [100, 75, 50, 25, 0];

/** Columns of percent occupancy, with the attention threshold drawn across them. */
export const OccupancyChart: React.FC<OccupancyChartProps> = ({ blocks, threshold, ariaLabel }) => (
  <div role="group" aria-label={ariaLabel}>
    <div className="relative ml-9 h-44">
      {TICKS.map((t) => (
        <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${t}%` }}>
          <span className="num absolute -top-2 -left-9 w-7 text-right text-xs leading-4 text-ink-3">{t}%</span>
        </div>
      ))}
      <div className="absolute inset-0 flex">
        {blocks.map((b, i) => {
          const high = b.density >= threshold;
          return (
            <div
              key={b.code}
              tabIndex={0}
              aria-label={`${b.code}, ${b.type}: ${b.density}% full`}
              className="tip-host group relative flex flex-1 items-end justify-center rounded-badge"
            >
              <div
                className={`reveal-y relative w-6 rounded-t-[4px] transition-[height,filter] duration-[340ms] group-hover:brightness-90 ${high ? 'bg-chart-warn' : 'bg-chart-1'}`}
                style={{ height: `${b.density}%` }}
              />
              <div
                className={`tip ${i === 0 ? 'left-0' : i === blocks.length - 1 ? 'right-0' : i > blocks.length / 2 ? 'right-1/4' : 'left-1/4'}`}
                style={{ bottom: `calc(${b.density}% + 6px)` }}
              >
                <div className="font-semibold">
                  {b.code}: {b.density}%
                </div>
                <div className="opacity-75">{b.type}</div>
                <div className="num opacity-75">
                  {b.current.toLocaleString()} of {b.capacity.toLocaleString()} TEU
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div
        className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-ink-2"
        style={{ bottom: `${threshold}%` }}
      />
    </div>
    <div className="mt-2 ml-9 flex">
      {blocks.map((b) => (
        <span key={b.code} className="flex flex-1 items-center justify-center text-center text-sm text-ink-2">
          {b.code.replace(/^(Block |BLK-)/, '')}
        </span>
      ))}
    </div>
    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-[1px] bg-chart-1" /> Within range
      </span>
      <span className="flex items-center gap-1.5">
        <TriangleAlert className="h-3.5 w-3.5 text-chart-warn" /> At or above {threshold}%
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-4 border-t-[1.5px] border-dashed border-ink-2" /> {threshold}% threshold
      </span>
    </div>
  </div>
);
