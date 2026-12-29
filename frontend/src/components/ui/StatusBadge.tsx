import React from 'react';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

/** Shapes follow harbour buoys (green cone, red can), so status never depends on colour alone. */
const TONES = {
  info: { ink: 'text-info', mark: <circle cx="6" cy="6" r="4.5" /> },
  good: { ink: 'text-good', mark: <path d="M6 1 11.5 11H.5Z" /> },
  warn: { ink: 'text-warn', mark: <path d="M6 .5 11.5 6 6 11.5.5 6Z" /> },
  bad: { ink: 'text-bad', mark: <rect x="1.5" y="1.5" width="9" height="9" /> },
  neutral: { ink: 'text-ink-3', mark: <circle cx="6" cy="6" r="3.75" fill="none" stroke="currentColor" strokeWidth="1.5" /> },
};

const STATUS_TONE: Record<string, keyof typeof TONES> = {
  INCOMING: 'info',
  NEW: 'info',
  SENT: 'info',
  UNDER_REVIEW: 'info',
  AT_BERTH: 'good',
  BERTHED: 'good',
  IN_USE: 'good',
  AVAILABLE: 'good',
  OPTIMAL: 'good',
  LOW: 'good',
  ACCEPTED: 'good',
  WARNING: 'warn',
  MAINTENANCE: 'warn',
  CHANGES_REQUESTED: 'warn',
  HIGH: 'warn',
  REJECTED: 'bad',
  CRITICAL: 'bad',
  SEVERE: 'bad',
};

/** Statuses that read better in the quay's own words */
const WORDS: Record<string, string> = { BERTHED: 'alongside', COMPLETED: 'departed' };

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const key = status.toUpperCase().replace(/\s+/g, '_');
  const words = WORDS[key] ?? key.replace(/_/g, ' ').toLowerCase();
  const { ink, mark } = TONES[STATUS_TONE[key] ?? 'neutral'];

  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${ink} ${size === 'sm' ? 'text-sm' : 'text-base'}`}>
      <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" fill="currentColor" aria-hidden="true">
        {mark}
      </svg>
      {words.charAt(0).toUpperCase() + words.slice(1)}
    </span>
  );
};
