import React from 'react';

const BOXES = ['#2b7f9e', '#e9d7a0', '#b98235', '#8fa9ae', '#d9e4e6', '#3d6f7d', '#a5476f'];

interface ShipProps {
  /** Metres */
  length: number;
  x: number;
  y: number;
  /** Not here yet: drawn as an outline */
  expected?: boolean;
}

/** A container ship from above, in metres: hull, bridge and stacked boxes. */
export const Ship: React.FC<ShipProps> = ({ length, x, y, expected = false }) => {
  const beam = length * 0.15;
  const bow = length * 0.15;
  const right = x + length;
  const hull = `M${x + 5} ${y} H${right - bow} C${right - bow * 0.45} ${y} ${right - bow * 0.12} ${y + beam * 0.3} ${right} ${y + beam / 2} C${right - bow * 0.12} ${y + beam * 0.7} ${right - bow * 0.45} ${y + beam} ${right - bow} ${y + beam} H${x + 5} Q${x} ${y + beam} ${x} ${y + beam - 5} V${y + 5} Q${x} ${y} ${x + 5} ${y}Z`;

  if (expected)
    return (
      <g className="moor">
        <path d={hull} fill="#fff" fillOpacity="0.5" stroke="var(--color-ink)" strokeWidth="1" strokeDasharray="5 4" />
      </g>
    );

  const rows = Math.max(3, Math.round(beam / 9));
  const bays = Math.round(length / 21);
  const from = x + length * 0.035;
  const pitch = (length - bow - length * 0.05) / bays;
  const row = (beam * 0.84) / rows;
  const bridge = Math.round(bays * 0.3);

  return (
    <g className="moor">
      <g className="afloat">
        <path d={hull} transform="translate(3 6)" fill="var(--color-ink)" fillOpacity="0.14" />
        <path d={hull} fill="var(--color-ink)" />
        {Array.from({ length: bays }, (_, b) =>
          b === bridge ? (
            <rect key={b} x={from + b * pitch + pitch * 0.2} y={y + beam * 0.04} width={pitch * 0.55} height={beam * 0.92} rx="1" fill="#fff" />
          ) : (
            Array.from({ length: rows }, (_, r) => (
              <rect
                key={`${b}-${r}`}
                x={from + b * pitch}
                y={y + beam * 0.08 + r * row}
                width={pitch - 2.6}
                height={row - 1}
                fill={BOXES[(b * 5 + r * 3 + ((b * r) % 4)) % BOXES.length]}
              />
            ))
          ),
        )}
      </g>
    </g>
  );
};
