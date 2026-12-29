import React from 'react';

interface EmptyStateProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title = 'No records found',
  description = 'Nothing matches these criteria.',
  action,
}) => (
  <div className="px-5 py-10">
    <h3 className="text-base font-semibold">{title}</h3>
    <p className="mt-1 max-w-[60ch] text-ink-2">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
