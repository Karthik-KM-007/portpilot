import React from 'react';
import { useConditions } from '../../lib/harbour';

const TILE = { w: 260, h: 88 };

/** Water whose ripples drift the way the real wind blows, faster in a stronger wind. */
export const Water: React.FC = () => {
  const { conditions } = useConditions();
  const towards = (((conditions?.windDegrees ?? 270) + 180) * Math.PI) / 180;
  const speed = Math.max(3, Math.min(conditions?.wind ?? 8, 45));
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <span
        className="ripples absolute block"
        style={
          {
            inset: `-${TILE.h}px -${TILE.w}px`,
            backgroundSize: `${TILE.w}px ${TILE.h}px`,
            animationDuration: `${Math.round(TILE.w / speed)}s`,
            // Whole tiles only, so that the loop has no seam
            '--drift-x': `${Math.round(Math.sin(towards)) * TILE.w}px`,
            '--drift-y': `${Math.round(-Math.cos(towards)) * TILE.h}px`,
          } as React.CSSProperties
        }
      />
    </span>
  );
};
