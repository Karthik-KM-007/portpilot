import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAlerts } from './useAlerts';

/** What needs attention now, on every page */
export const AlertsBell: React.FC<{ authority: boolean; side?: 'left' | 'right' }> = ({ authority, side = 'right' }) => {
  const alerts = useAlerts(authority);
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !host.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="relative" ref={host}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`Alerts, ${alerts.length}`}
        className={`relative grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-land-2`}
      >
        <Bell className="h-[18px] w-[18px]" />
        {alerts.length > 0 && (
          <span className="num absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] leading-none font-semibold text-on-accent">
            {alerts.length}
          </span>
        )}
      </button>
      <div data-open={open} className={`popover absolute z-50 mt-2 w-80 max-w-[calc(100vw-32px)] rounded-card bg-surface shadow-pop ring-1 ring-line ${side === 'left' ? 'left-0 origin-top-left' : 'right-0 origin-top-right max-sm:-right-11'}`}>
        <p className="border-b border-line px-5 py-3 font-semibold">Needs attention</p>
        <ul className="divide-y divide-line">
          {alerts.map((a) => (
            <li key={a.text}>
              <Link to={a.to} onClick={() => setOpen(false)} className="block px-5 py-3 text-sm transition-colors hover:bg-sunken">
                {a.text}
              </Link>
            </li>
          ))}
          {alerts.length === 0 && <li className="px-5 py-4 text-sm text-ink-2">Nothing right now.</li>}
        </ul>
      </div>
    </div>
  );
};
