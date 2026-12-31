import React from 'react';
import { reasonValue, type HoursAnswer } from '../../lib/ai';

const hours = (value: number) => `${value < 10 ? value.toFixed(1) : Math.round(value)} h`;

/** One predicted number of hours, the range it will likely fall in, and what pushed it up or down. */
export const HoursAnswerView: React.FC<{ title: string; answer: HoursAnswer; scale: number }> = ({ title, answer, scale }) => {
  const at = (value: number) => `${Math.min(100, (value / scale) * 100)}%`;
  return (
    <section>
      <h3 className="text-sm text-ink-2">{title}</h3>
      <p className="hull num mt-1 text-[34px] leading-10">{hours(answer.hours)}</p>
      <div className="relative mt-2 h-2 rounded-full bg-chart-track" aria-hidden="true">
        <span className="absolute inset-y-0 rounded-full bg-chart-1" style={{ left: at(answer.low), right: `calc(100% - ${at(answer.high)})` }} />
        <span className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-full bg-ink ring-2 ring-surface" style={{ left: at(answer.hours) }} />
      </div>
      <p className="num mt-2 text-sm text-ink-2">
        Likely between {hours(answer.low)} and {hours(answer.high)}
      </p>
      <h4 className="mt-4 text-sm font-semibold">Why</h4>
      <ul className="mt-1 space-y-1 text-sm">
        {answer.reasons
          .filter((r) => Math.abs(r.hours) >= 0.1)
          .map((r) => (
            <li key={r.feature} className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 text-ink-2">
                {r.label}: <span className="num">{reasonValue(r)}</span>
              </span>
              <span className="num whitespace-nowrap">
                {r.hours > 0 ? '+' : '−'}
                {hours(Math.abs(r.hours))}
              </span>
            </li>
          ))}
        <li className="flex items-baseline justify-between gap-4 text-ink-2">
          <span>Average ship</span>
          <span className="num">{hours(answer.average_ship)}</span>
        </li>
      </ul>
    </section>
  );
};
