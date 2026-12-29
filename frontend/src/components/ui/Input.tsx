import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  prefixElement?: React.ReactNode;
  suffixElement?: React.ReactNode;
  mono?: boolean;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  helperText,
  prefixElement,
  suffixElement,
  mono = false,
  className = '',
  id,
  required,
  ...props
}) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1 block text-sm font-semibold text-ink">
          {label} {required && <span className="text-bad">*</span>}
        </label>
      )}

      <div className="field" data-invalid={error ? 'true' : undefined}>
        {prefixElement && <div className="shrink-0 pl-3 text-ink-3 select-none">{prefixElement}</div>}
        <input
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          className={`min-w-0 disabled:text-ink-3 ${mono ? 'num' : ''} ${className}`}
          {...props}
        />
        {suffixElement && <div className="shrink-0 pr-3 text-sm text-ink-3 select-none">{suffixElement}</div>}
      </div>

      {error && <p className="mt-1.5 text-sm text-bad">{error}</p>}
      {helperText && !error && <p className="mt-1.5 text-sm text-ink-2">{helperText}</p>}
    </div>
  );
};
