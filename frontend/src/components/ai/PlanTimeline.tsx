import React from 'react';
import { formatDateTime } from '../../lib/format';
import type { Plan, PlanSlot } from '../../lib/ai';

/** Every berth as a row, with each ship's time there as a block. */
export const PlanTimeline: React.FC<{ plan: Plan; slots: PlanSlot[] }> = ({ plan, slots }) => {
  const ships = new Map(plan.ships.map((s) => [s.id, s]));
  const end = Math.max(24, plan.storm?.end_in ?? 0, ...slots.map((s) => s.end_in), ...plan.berths.map((b) => b.free_in));
  const step = [6, 12, 24, 48, 96].find((s) => end / s <= 9) ?? 168;
  const total = Math.ceil(end / step) * step;
  const ticks = Array.from({ length: total / step }, (_, i) => i * step);
  const at = (hours: number) => `${(hours / total) * 100}%`;
  const label = (h: number) => (h === 0 ? 'Now' : `+${h} h`);

  return (
    <div className="overflow-x-auto overflow-y-hidden pb-1" tabIndex={0} role="region" aria-label="Berth timeline, scrollable">
      <div className="min-w-[720px]">
        <div className="ml-16 flex text-xs text-ink-3" aria-hidden="true">
          {ticks.map((h) => (
            <span key={h} className="num" style={{ width: at(step) }}>
              {label(h)}
            </span>
          ))}
        </div>
        <div className="relative mt-2 space-y-2">
          {plan.berths.map((b, row) => (
            <div key={b.id} className="flex items-center">
              <span className="num w-16 shrink-0 text-sm font-semibold">{b.code}</span>
              <div className="relative h-14 flex-1 rounded-[10px] bg-sunken">
                {ticks.slice(1).map((h) => (
                  <span key={h} className="absolute inset-y-0 border-l border-line" style={{ left: at(h) }} aria-hidden="true" />
                ))}
                {plan.storm && (
                  <span
                    className="absolute inset-y-0 bg-warn-soft"
                    style={{ left: at(plan.storm.start_in), width: at(plan.storm.end_in - plan.storm.start_in) }}
                    aria-hidden="true"
                  />
                )}
                {b.closed && <span className="absolute inset-0 grid place-items-center text-sm text-ink-2">Closed</span>}
                {b.taken_by && (
                  <span className="absolute inset-y-1 left-0 flex items-center truncate rounded-[8px] border border-line-strong bg-raised px-2.5 text-[13px] text-ink-2" style={{ width: at(b.free_in) }}>
                    <span className="truncate">{b.taken_by}</span>
                  </span>
                )}
                {slots
                  .filter((s) => s.berth === b.id)
                  .map((s) => {
                    const ship = ships.get(s.ship);
                    const late = s.start_in > total * 0.55;
                    return (
                      <div key={s.ship} className="absolute inset-y-1 px-px" style={{ left: at(s.start_in), width: at(s.end_in - s.start_in) }}>
                        <div
                          tabIndex={0}
                          aria-label={`${ship?.name}, ${b.code}, from ${formatDateTime(s.start_at, false)} to ${formatDateTime(s.end_at, false)} UTC, waits ${s.wait} hours`}
                          className={`tip-host relative flex h-full flex-col justify-center rounded-[8px] px-2.5 text-[13px] leading-tight text-ink ${s.moved ? 'bg-[#7d4517]' : 'bg-[#146b5a]'}`}
                        >
                          <span className="truncate font-semibold">{ship?.name}</span>
                          <span className="num truncate text-[12px]">{s.wait >= 0.1 ? `waits ${s.wait.toFixed(0)} h` : 'no wait'}</span>
                          <div className={`tip ${row < plan.berths.length / 2 ? 'top-full mt-1' : 'bottom-full mb-1'} ${late ? 'right-0' : 'left-0'}`}>
                            <div className="font-semibold">{ship?.name}</div>
                            <div className="num">
                              {formatDateTime(s.start_at, false)} to {formatDateTime(s.end_at, false)}
                            </div>
                            <div className="num">
                              {ship?.containers.toLocaleString()} TEU, {ship?.length} m long
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
        {(plan.storm || slots.some((s) => s.moved)) && (
          <p className="mt-3 ml-16 flex flex-wrap gap-x-5 text-sm text-ink-2">
            {plan.storm && (
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-[3px] bg-warn-soft ring-1 ring-warn-line" /> Storm, no work
              </span>
            )}
            {slots.some((s) => s.moved) && (
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-[3px] bg-[#7d4517]" /> Moved to another berth
              </span>
            )}
          </p>
        )}
      </div>
    </div>
  );
};
