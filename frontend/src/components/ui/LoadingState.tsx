import React from 'react';

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <div role="status" aria-live="polite">
    <span className="sr-only">{label}</span>
    <div aria-hidden="true">
      <div className="skeleton h-9 w-72 max-w-full" />
      <div className="skeleton mt-3 h-4 w-96 max-w-full" />
      <div className="card mt-7 space-y-4 p-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton h-5" style={{ width: `${96 - i * 9}%` }} />
        ))}
      </div>
    </div>
  </div>
);
