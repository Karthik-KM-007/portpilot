import React from 'react';

interface NoticeProps {
  tone: 'info' | 'good' | 'warn' | 'bad';
  title?: string;
  children: React.ReactNode;
  className?: string;
}

const TONES = {
  info: 'bg-land-soft border-land-2',
  good: 'bg-good-soft border-good-line',
  warn: 'bg-warn-soft border-warn-line',
  bad: 'bg-bad-soft border-bad-line',
};

export const Notice: React.FC<NoticeProps> = ({ tone, title, children, className = '' }) => (
  <div role={tone === 'bad' ? 'alert' : 'status'} className={`rounded-card border px-4 py-3 text-sm ${TONES[tone]} ${className}`}>
    {title && <p className="font-semibold">{title}</p>}
    <div>{children}</div>
  </div>
);
