import React from 'react';

/** A cardinal buoy's topmark: two cones, the chart sign for "safe water this side". */
export const Logo: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <svg viewBox="0 0 20 28" className="h-7 w-5 shrink-0" aria-hidden="true">
      <path d="M10 0 19 12H1ZM10 28 1 16h18Z" fill="var(--color-ink)" />
      <rect x="1" y="12.6" width="18" height="2.8" fill="var(--color-accent)" />
    </svg>
    <span className="hull text-[21px] leading-none">PortPilot</span>
  </span>
);
