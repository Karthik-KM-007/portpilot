import React from 'react';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string | number;
  actions?: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, subtitle, badge, actions }) => (
  <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
    <div className="min-w-0">
      <h2 className="text-lg leading-6 font-bold">
        {title} {badge !== undefined && <span className="num font-normal text-ink-3">{badge}</span>}
      </h2>
      {subtitle && <p className="text-sm text-ink-2">{subtitle}</p>}
    </div>
    {actions && <div className="flex items-center gap-2">{actions}</div>}
  </div>
);
