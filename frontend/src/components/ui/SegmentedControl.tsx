import React from 'react';

interface SegmentedControlProps<T extends string> {
  options: { value: T; label: string; icon?: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  fill?: boolean;
}

/** Joined buttons, one of which is on. */
export const SegmentedControl = <T extends string>({
  options,
  value,
  onChange,
  label,
  fill = false,
}: SegmentedControlProps<T>) => (
  <div
    role="group"
    aria-label={label}
    className={`flex max-w-full gap-0.5 overflow-x-auto rounded-control bg-shallow p-[3px] [scrollbar-width:none] ${fill ? 'w-full' : 'w-fit'}`}
  >
    {options.map((o) => (
      <button
        key={o.value}
        type="button"
        aria-pressed={value === o.value}
        onClick={() => onChange(o.value)}
        className={`inline-flex h-[34px] rounded-badge items-center justify-center gap-2 px-3.5 text-sm whitespace-nowrap -outline-offset-4 transition-colors ${fill ? 'flex-1' : ''} ${
          value === o.value ? 'bg-raised font-semibold' : 'text-ink-2 hover:text-ink'
        }`}
      >
        {o.icon}
        {o.label}
      </button>
    ))}
  </div>
);
