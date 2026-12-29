import React from 'react';
import { ChevronDown } from 'lucide-react';

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: SelectOption[];
  helperText?: string;
}

export const Select: React.FC<SelectProps> = ({
  label,
  error,
  options,
  helperText,
  className = '',
  id,
  required,
  ...props
}) => {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={selectId} className="mb-1 block text-sm font-semibold text-ink">
          {label} {required && <span className="text-bad">*</span>}
        </label>
      )}

      <div className="field relative" data-invalid={error ? 'true' : undefined}>
        <select id={selectId} required={required} className={`appearance-none !pr-9 ${className}`} {...props}>
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-ink-3" />
      </div>

      {error && <p className="mt-1.5 text-sm text-bad">{error}</p>}
      {helperText && !error && <p className="mt-1.5 text-sm text-ink-2">{helperText}</p>}
    </div>
  );
};
