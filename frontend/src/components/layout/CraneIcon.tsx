import React from 'react';

/** Ship-to-shore crane, drawn on the same 24px grid and stroke as the Lucide set. */
export const Crane: React.FC<{ className?: string; strokeWidth?: number | string }> = ({ className, strokeWidth = 2 }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M2 8h20M5 8v13M12 8v13M5 14.5h7M8.5 3 2 8M8.5 3 22 8M8.5 3v5M18 8v5M16 13h4v3h-4z" />
  </svg>
);
