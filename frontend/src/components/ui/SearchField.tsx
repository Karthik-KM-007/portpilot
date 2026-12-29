import React from 'react';
import { Search } from 'lucide-react';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}

export const SearchField: React.FC<SearchFieldProps> = ({ value, onChange, placeholder, className = '' }) => (
  <div className={`field !h-9 ${className}`}>
    <Search className="ml-3 h-4 w-4 shrink-0 text-ink-3" />
    <input
      type="text"
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="!pl-2.5 !text-sm"
    />
  </div>
);
