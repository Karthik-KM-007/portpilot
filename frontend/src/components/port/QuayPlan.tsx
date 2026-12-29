import React from 'react';
import { usePort } from '../../context/PortContext';
import { isCraneReady, vesselAt, type Berth } from '../../lib/port';
import { Ship } from './Ship';
import { Water } from './Water';

const DEPTH = 112; // metres of water shown in front of the quay

/** Depth as charts print it: whole metres, with the decimal set low. */
const Sounding: React.FC<{ metres: number }> = ({ metres }) => {
  const [whole, tenth] = metres.toFixed(1).split('.');
  return (
    <span className="num" title={`${metres} m deep`} aria-label={`${metres} metres deep`}>
      {whole}
      <sub className="text-[0.7em]">{tenth}</sub>
    </span>
  );
};

interface QuayPlanProps {
  selected: string | null;
  onSelect: (berth: Berth) => void;
}

/** The quay from above, to scale: berth and ship lengths, bollards and cranes all come from the records. */
export const QuayPlan: React.FC<QuayPlanProps> = ({ selected, onSelect }) => {
  const { berths, cranes, reports } = usePort();
  return (
    <div className="relative overflow-x-auto bg-shallow">
      <div className="relative flex min-w-[920px]">
        <Water />
        {berths.map((b) => {
          const vessel = vesselAt(b);
          const length = reports.find((r) => r.vessel_name === vessel)?.vessel_length ?? b.length_meters * 0.85;
          const here = cranes.filter((c) => c.assigned_berth_code === b.berth_code);
          const active = b.berth_code === selected;
          return (
            <button
              key={b.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(b)}
              className={`relative flex flex-col text-left -outline-offset-4 transition-colors ${active ? 'bg-white/45' : 'hover:bg-white/20'}`}
              style={{ flex: `${b.length_meters} 0 0` }}
            >
              <svg viewBox={`0 0 ${b.length_meters} ${DEPTH}`} className="block w-full" aria-hidden="true">
                <line
                  x1={b.length_meters}
                  x2={b.length_meters}
                  y1="0"
                  y2={DEPTH}
                  stroke="var(--color-ink-3)"
                  strokeDasharray="1 6"
                  strokeOpacity="0.7"
                />
                {Array.from({ length: b.bollards }, (_, i) => (
                  <rect
                    key={i}
                    x={((i + 0.5) * b.length_meters) / b.bollards - 1.5}
                    y="0"
                    width="3"
                    height="4"
                    fill="var(--color-ink)"
                  />
                ))}
                {vessel && (
                  <Ship
                    length={Math.min(length, b.length_meters)}
                    x={(b.length_meters - Math.min(length, b.length_meters)) / 2}
                    y={b.status === 'IN_USE' ? 9 : 34}
                    expected={b.status !== 'IN_USE'}
                  />
                )}
                {/* Crane booms reach out over the ship */}
                {here.map((c, i) => {
                  const x = (b.length_meters * (i + 1)) / (here.length + 1);
                  const ready = isCraneReady(c);
                  return (
                    <g key={c.id} stroke={ready ? 'var(--color-accent)' : 'var(--color-ink-3)'} strokeWidth="1.3" fill="none">
                      <path
                        d={
                          ready
                            ? `M${x - 4} 0V66M${x + 4} 0V66M${x - 4} 66H${x + 4}M${x - 4} 0L${x + 4} 11L${x - 4} 22L${x + 4} 33L${x - 4} 44L${x + 4} 55L${x - 4} 66`
                            : `M${x - 9} 5H${x + 9}M${x - 9} 9H${x + 9}`
                        }
                      />
                    </g>
                  );
                })}
              </svg>
              <span className="flex flex-1 items-start justify-between gap-3 px-5 pb-5">
                <span className="min-w-0">
                  <span className="hull block text-xl leading-7">{b.berth_code}</span>
                  <span className="block truncate text-sm">
                    {vessel
                      ? `${vessel}, ${b.status === 'IN_USE' ? 'alongside' : 'expected'}`
                      : b.status === 'MAINTENANCE'
                        ? 'Closed for maintenance'
                        : 'Free'}
                  </span>
                </span>
                <span className="hull text-xl leading-7 text-ink-2">
                  <Sounding metres={b.depth_meters} />
                </span>
              </span>
              {active && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-accent" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
