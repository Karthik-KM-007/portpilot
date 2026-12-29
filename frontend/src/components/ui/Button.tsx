import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'caution' | 'ghost' | 'operational';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  loading?: boolean;
}

const SIZES = {
  sm: 'h-8 px-3.5 text-sm gap-1.5',
  md: 'h-10 px-5 text-[15px] gap-2',
  lg: 'h-12 px-5 text-base gap-2',
};

const PRIMARY = 'bg-accent text-on-accent border-accent hover:bg-accent-strong hover:border-accent-strong';

const VARIANTS = {
  primary: PRIMARY,
  operational: PRIMARY,
  secondary: 'bg-surface text-ink border-line-strong hover:border-ink',
  caution: 'bg-surface text-warn border-warn-line hover:border-warn hover:bg-warn-soft',
  danger: 'bg-surface text-bad border-bad-line hover:border-bad hover:bg-bad-soft',
  ghost: 'bg-transparent text-accent border-transparent underline-offset-4 hover:underline',
};

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  className = '',
  disabled,
  type = 'button',
  ...props
}) => (
  <button
    type={type}
    className={`relative inline-flex items-center justify-center whitespace-nowrap rounded-control border font-semibold select-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${SIZES[size]} ${VARIANTS[variant]} ${className}`}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    {...props}
  >
    {/* The label keeps its space while loading, so the button never changes width */}
    <span className={`inline-flex items-center gap-[inherit] ${loading ? 'opacity-0' : ''}`}>
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
    {loading && (
      <span className="absolute inset-0 grid place-items-center" aria-hidden="true">
        <span className="spinner h-4 w-4 rounded-full border-2 border-current border-t-transparent" />
      </span>
    )}
  </button>
);
