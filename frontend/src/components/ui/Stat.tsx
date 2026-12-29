import React from 'react';

/** Label and value pair, used in detail lists and on resource cards. */
export const Stat: React.FC<{ label: string; value?: React.ReactNode }> = ({ label, value }) => (
  <div className="min-w-0">
    <dt className="text-sm text-ink-2">{label}</dt>
    <dd className="num mt-0.5 text-base break-words text-ink">{value ?? '—'}</dd>
  </div>
);
