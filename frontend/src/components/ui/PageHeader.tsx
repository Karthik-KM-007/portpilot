import React from 'react';
import { Link } from 'react-router-dom';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  actions?: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, badge, actions, breadcrumbs }) => (
  <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
    <div className="min-w-0">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-1.5 flex items-center gap-2 text-sm text-ink-2">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span aria-hidden="true">/</span>}
              {crumb.href ? (
                <Link to={crumb.href} className="text-accent underline-offset-4 hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span>{crumb.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}
      <h1 className="hull text-[30px] leading-[1.15] sm:text-[36px]">{title}</h1>
      {(subtitle || badge) && (
        <p className="mt-2 max-w-[72ch] text-ink-2">
          {subtitle} {badge && <span className="num font-semibold text-ink">{badge}</span>}
        </p>
      )}
    </div>
    {actions && <div className="no-print flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);
