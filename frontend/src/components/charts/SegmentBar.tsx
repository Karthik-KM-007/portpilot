import React from 'react';

export interface Segment {
  label: string;
  value: number;
  color: string;
}

interface SegmentBarProps {
  segments: Segment[];
  ariaLabel: string;
  unit?: string;
}

/** One whole split into parts, with a legend that carries every value. */
export const SegmentBar: React.FC<SegmentBarProps> = ({ segments, ariaLabel, unit = '' }) => {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const shown = segments.filter((s) => s.value > 0);
  const suffix = unit ? ` ${unit}` : '';
  return (
    <div role="group" aria-label={ariaLabel}>
      <div className="reveal-x flex h-4 gap-[2px] overflow-hidden rounded-[5px] bg-chart-track">
        {shown.map((s) => (
          <div
            key={s.label}
            title={`${s.label}: ${s.value.toLocaleString()}${suffix} (${Math.round((s.value / total) * 100)}%)`}
            className="h-full transition-[flex-grow] duration-[340ms]"
            style={{ flex: `${s.value} 0 0`, backgroundColor: s.color }}
          />
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
        {segments.map((s) => (
          <li key={s.label}>
            <span className="flex items-center gap-1.5 text-sm text-ink-2">
              <span className="h-2.5 w-2.5 rounded-[1px]" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
            <span className="num text-sm font-semibold text-ink">
              {s.value.toLocaleString()}
              {suffix}
              {total > 0 && (
                <span className="ml-1.5 font-normal text-ink-3">{Math.round((s.value / total) * 100)}%</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
