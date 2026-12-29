import React from 'react';

interface MeterProps {
  value: number;
  label: string;
  tone?: 'accent' | 'warn';
}

export const Meter: React.FC<MeterProps> = ({ value, label, tone = 'accent' }) => {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 w-full overflow-hidden rounded-full bg-chart-track"
    >
      <div
        className={`h-full origin-left rounded-full transition-transform duration-[340ms] ${tone === 'warn' ? 'bg-chart-warn' : 'bg-chart-1'}`}
        style={{ transform: `scaleX(${clamped / 100})` }}
      />
    </div>
  );
};
