import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  flush?: boolean;
}

export const Card: React.FC<CardProps> = ({ flush = false, className = '', children, ...props }) => (
  <div className={`card ${flush ? 'overflow-hidden' : 'p-5 sm:p-6'} ${className}`} {...props}>
    {children}
  </div>
);
