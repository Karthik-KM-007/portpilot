import React from 'react';

interface Figure {
  label: string;
  value: React.ReactNode;
  note?: string;
}

/** A row of headline numbers, one to a card. */
export const Figures: React.FC<{ items: Figure[] }> = ({ items }) => (
  <dl className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
    {items.map((f) => (
      <div key={f.label} className="card flex flex-col px-5 py-4 sm:px-6 sm:py-5">
        <dt className="text-sm text-ink-2">{f.label}</dt>
        <dd className="num hull mt-1.5 text-[40px] leading-[1.1]">{f.value}</dd>
        {f.note && <dd className="num mt-1 text-sm text-ink-2">{f.note}</dd>}
      </div>
    ))}
  </dl>
);
