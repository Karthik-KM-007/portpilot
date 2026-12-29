import React from 'react';

interface MonthChartProps {
  months: { month: number; value: number | null; details: string[] }[];
  ariaLabel: string;
  unit: string;
}

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Axis steps that land on round numbers */
const scale = (max: number) => {
  const step = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => s * 4 >= max) ?? Math.ceil(max / 4);
  return [4, 3, 2, 1, 0].map((i) => i * step);
};

/** One column for each month of a year. */
export const MonthChart: React.FC<MonthChartProps> = ({ months, ariaLabel, unit }) => {
  const ticks = scale(Math.max(...months.map((m) => m.value ?? 0), 1));
  const top = ticks[0];
  return (
    <div role="group" aria-label={ariaLabel}>
      <div className="relative ml-12 h-48 xl:h-72">
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="num absolute -top-2 -left-12 w-10 text-right text-xs leading-4 text-ink-3">
              {t} {unit}
            </span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {months.map((m, i) => {
            const height = ((m.value ?? 0) / top) * 100;
            return (
              <div
                key={m.month}
                tabIndex={0}
                aria-label={`${NAMES[i]}: ${m.value === null ? 'no calls' : `${m.value} ${unit}`}`}
                className="tip-host group relative flex flex-1 items-end justify-center rounded-badge"
              >
                <div
                  className="reveal-y w-3/5 max-w-6 rounded-t-[4px] bg-chart-1 transition-[height,filter] duration-[340ms] group-hover:brightness-90"
                  style={{ height: `${height}%` }}
                />
                <div className={`tip ${i < 6 ? 'left-0' : 'right-0'}`} style={{ bottom: `calc(${Math.min(height, 65)}% + 6px)` }}>
                  <div className="font-semibold">
                    {NAMES[i]}: {m.value === null ? 'no calls' : `${m.value} ${unit}`}
                  </div>
                  {m.details.map((d) => (
                    <div key={d} className="num opacity-75">
                      {d}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 ml-12 flex" aria-hidden="true">
        {months.map((m, i) => (
          <span key={m.month} className="flex-1 text-center text-xs text-ink-2 sm:text-sm">
            <span className="sm:hidden">{NAMES[i][0]}</span>
            <span className="max-sm:hidden">{NAMES[i]}</span>
          </span>
        ))}
      </div>
    </div>
  );
};
