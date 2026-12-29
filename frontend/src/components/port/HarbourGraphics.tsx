import React from 'react';
import type { YardBlock } from '../../lib/port';
import { YARD_LIMIT } from '../../lib/port';

/** A ship from the side, drawn to scale: length across, and as many boxes high as its declared cargo suggests. */
export const ShipProfile: React.FC<{ length: number; teu: number; longest?: number; className?: string }> = ({ length, teu, longest = 400, className = '' }) => {
  const L = Math.min(length, longest);
  const capacity = (L / 400) ** 3 * 24000;
  const tall = Math.round(3 + (L / 400) * 4);
  const high = Math.max(2, Math.round(tall * Math.max(0.35, Math.min(1, teu / capacity))));
  const bays = Math.floor((L * 0.86) / 15);
  const bridge = Math.round(bays * 0.68);
  const tones = ['var(--p1)', 'var(--p2)', 'var(--p1)', 'var(--p3)', 'var(--p2)', 'var(--p4)'];
  return (
    <svg viewBox={`0 0 ${longest} 58`} className={className} aria-hidden="true">
      {Array.from({ length: bays }, (_, i) => {
        const x = L * 0.04 + i * 15;
        if (i === bridge) return <path key={i} d={`M${x + 1} 42V6H${x + 11}V42Z M${x - 3} 6H${x + 14}V10H${x - 3}Z`} fill="var(--house)" />;
        const h = Math.max(1, high - ((i * 7) % 3 === 0 ? 1 : 0) - (i > bays - 4 ? 1 : 0));
        return Array.from({ length: h }, (_, k) => (
          <rect key={`${i}-${k}`} x={x} y={42 - (k + 1) * 4.6} width="13.4" height="4" fill={tones[(i * 5 + k * 3 + ((i * k) % 4)) % tones.length]} />
        ));
      })}
      <path d={`M0 42H${L}L${L - 12} 54Q${L - 14} 56 ${L - 18} 56H8Q4 56 3 53Z`} fill="var(--hull)" />
      <path d={`M2.6 51.5H${L - 10}L${L - 12} 54Q${L - 14} 56 ${L - 18} 56H8Q4 56 3 53Z`} fill="var(--p2)" />
    </svg>
  );
};

/** Where the wind comes from, on a compass */
export const WindDial: React.FC<{ from: number; name: string; knots: number; size?: number }> = ({ from, name, knots, size = 132 }) => (
  <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Wind from ${name}, ${Math.round(knots)} knots`}>
    <svg viewBox="-66 -66 132 132" className="h-full w-full">
      {Array.from({ length: 72 }, (_, i) => (
        <line key={i} y1={i % 18 === 0 ? -50 : i % 6 === 0 ? -53 : -56} y2="-61" transform={`rotate(${i * 5})`} stroke="currentColor" strokeOpacity={i % 18 === 0 ? 0.9 : 0.35} strokeWidth={i % 18 === 0 ? 1.8 : 1} />
      ))}
      <g transform={`rotate(${from})`}>
        <path d="M0 -40L7 -57H-7Z" fill="var(--color-accent)" />
      </g>
    </svg>
    <div className="absolute inset-0 grid place-content-center text-center">
      <div className="hull num text-[30px] leading-none">{Math.round(knots)}</div>
      <div className="mt-1 text-[12px] text-ink-2">kn {name}</div>
    </div>
  </div>
);

/** Each block as a stack of ten tiers: the filled ones are how full it is */
export const YardStacks: React.FC<{ blocks: YardBlock[] }> = ({ blocks }) => (
  <div className="flex gap-3 sm:gap-4">
    {blocks.map((b, i) => {
      const over = b.density_percent >= YARD_LIMIT;
      return (
        <div key={b.id} className="tip-host relative min-w-0 flex-1" tabIndex={0}>
          <div className={`num mb-2 text-center text-[15px] font-semibold ${over ? 'text-warn' : ''}`}>{Math.round(b.density_percent)}%</div>
          <div className="flex flex-col-reverse gap-[3px]">
            {Array.from({ length: 10 }, (_, tier) => {
              const fill = Math.max(0, Math.min(1, b.density_percent / 10 - tier));
              return (
                <div key={tier} className="h-[11px] overflow-hidden rounded-[2px] bg-chart-track">
                  <div className={`h-full ${over ? 'bg-chart-warn' : 'bg-chart-1'}`} style={{ width: `${fill * 100}%` }} />
                </div>
              );
            })}
          </div>
          <div className="mt-2 truncate text-center text-[13px] text-ink-2">{b.block_code}</div>
          <div className={`tip num bottom-full mb-1 ${i < blocks.length / 2 ? 'left-0' : 'right-0'}`}>
            {b.cargo_type}
            <br />
            {b.current_occupancy_teu.toLocaleString()} of {b.capacity_teu.toLocaleString()} TEU
          </div>
        </div>
      );
    })}
  </div>
);

export const Ring: React.FC<{ percent: number; size?: number; children: React.ReactNode }> = ({ percent, size = 168, children }) => {
  const c = 2 * Math.PI * 52;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--color-chart-track)" strokeWidth="11" />
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--color-chart-1)" strokeWidth="11" strokeLinecap="round" strokeDasharray={`${(c * percent) / 100} ${c}`} />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">{children}</div>
    </div>
  );
};
