import React from 'react';
import { formatDateTime } from '../../lib/format';
import { useConditions, type Conditions } from '../../lib/harbour';
import { Stat } from '../ui/Stat';

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)} m`;

/** Sea level over a day: six hours back, eighteen ahead. */
const SeaLevelChart: React.FC<{ conditions: Conditions }> = ({ conditions: { seaLevels, observedAt } }) => {
  const values = seaLevels.map((s) => s.value);
  const top = Math.ceil(Math.max(...values, 0.5) * 2) / 2;
  const bottom = Math.floor(Math.min(...values, -0.5) * 2) / 2;
  const x = (i: number) => (i / (seaLevels.length - 1)) * 100;
  const y = (v: number) => ((top - v) / (top - bottom)) * 100;
  const line = seaLevels.map((s, i) => `${i ? 'L' : 'M'}${x(i)} ${y(s.value)}`).join('');
  const hours = (Date.parse(`${observedAt}Z`) - Date.parse(`${seaLevels[0].time}Z`)) / 3_600_000;
  const now = (hours / (seaLevels.length - 1)) * 100;
  const hour = (t: string) => t.substring(11, 16);

  return (
    <figure>
      <figcaption className="mb-6 text-sm font-semibold">Sea level, metres from mean</figcaption>
      <div className="relative ml-10 h-28">
        {[top, 0, bottom].map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-line" style={{ top: `${y(t)}%` }}>
            <span className="num absolute -top-2.5 -left-10 w-8 text-right text-xs leading-5 text-ink-2">{t.toFixed(1)}</span>
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <path d={`${line}L100 ${y(bottom)}L0 ${y(bottom)}Z`} fill="var(--color-chart-1)" fillOpacity="0.12" />
          <path d={line} fill="none" stroke="var(--color-chart-1)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="absolute inset-y-0 w-px bg-accent" style={{ left: `${now}%` }}>
          <span className="absolute -top-5 -translate-x-1/2 text-xs font-semibold text-accent">Now</span>
        </div>
        {seaLevels.map((s, i) => (
          <div
            key={s.time}
            className="tip-host absolute inset-y-0"
            style={{ left: `${x(i - 0.5)}%`, width: `${100 / (seaLevels.length - 1)}%` }}
          >
            <span
              aria-hidden="true"
              className="absolute left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart-1 opacity-0 ring-2 ring-surface [.tip-host:hover>&]:opacity-100"
              style={{ top: `${y(s.value)}%` }}
            />
            <span className={`tip num bottom-full mb-1 ${i > seaLevels.length / 2 ? 'right-0' : 'left-0'}`}>
              {hour(s.time)} UTC, {signed(s.value)}
            </span>
          </div>
        ))}
      </div>
      <div className="num mt-1 ml-10 flex justify-between text-xs text-ink-2">
        {[0, 6, 12, 18, 24].map((i) => (
          <span key={i}>{hour(seaLevels[Math.min(i, seaLevels.length - 1)].time)}</span>
        ))}
      </div>
    </figure>
  );
};

export const HarbourConditions: React.FC = () => {
  const { conditions, failed } = useConditions();
  if (!conditions)
    return failed ? (
      <p className="text-ink-2">Live conditions are not available. Check the internet connection.</p>
    ) : (
      <div className="skeleton h-56" role="status" aria-label="Loading live conditions" />
    );

  return (
    <div>
      <dl className="mb-7 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        <Stat label="Wind" value={`${conditions.windFrom} ${Math.round(conditions.wind)} kn`} />
        <Stat label="Gusts" value={`${Math.round(conditions.gusts)} kn`} />
        <Stat label="Waves" value={`${conditions.waves.toFixed(1)} m`} />
        <Stat label="Sea level" value={signed(conditions.seaLevel)} />
        <Stat label="Visibility" value={`${Math.round(conditions.visibilityKm)} km`} />
        <Stat label="Air" value={`${Math.round(conditions.temperature)} °C`} />
      </dl>
      <SeaLevelChart conditions={conditions} />
      <p className="num mt-4 text-sm text-ink-2">
        Maasvlakte, {formatDateTime(conditions.observedAt, false)} UTC. Modelled by{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
          Open-Meteo
        </a>
        , not for navigation.
      </p>
    </div>
  );
};
