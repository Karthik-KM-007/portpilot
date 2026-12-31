import React from 'react';

export interface BarListItem {
  id: string | number;
  label: string;
  sublabel?: string;
  value: number;
  display: string;
  details?: string[];
}

interface BarListProps {
  items: BarListItem[];
  ariaLabel: string;
}

/** Horizontal bars for comparing named things. The value sits at the bar's tip. */
export const BarList: React.FC<BarListProps> = ({ items, ariaLabel }) => {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul aria-label={ariaLabel} className="space-y-3.5">
      {items.map((item) => {
        const share = item.value / max;
        return (
          <li
            key={item.id}
            tabIndex={0}
            className="tip-host group relative grid grid-cols-[minmax(96px,min(34%,176px))_1fr] items-center gap-4 rounded-badge"
          >
            <div className="min-w-0">
              <div className="text-sm leading-5 font-semibold text-ink">{item.label}</div>
              {item.sublabel && <div className="truncate text-sm text-ink-2">{item.sublabel}</div>}
            </div>
            <div className="flex items-center gap-2.5">
              <div
                className="reveal-x h-5 rounded-r-[4px] bg-chart-1 transition-[width,background-color] duration-[340ms] group-hover:brightness-90"
                style={{ width: `calc((100% - 84px) * ${share})` }}
              />
              <span className="num text-sm font-semibold text-ink">{item.display}</span>
            </div>
            {item.details && (
              <div className="tip bottom-full left-[min(34%,176px)] mb-1">
                <div className="font-semibold">{item.label}</div>
                {item.details.map((d) => (
                  <div key={d} className="opacity-75">
                    {d}
                  </div>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
};
