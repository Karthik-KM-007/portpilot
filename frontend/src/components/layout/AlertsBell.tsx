import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useApi, useLive } from '../../lib/api';
import { relativeTime } from '../../lib/format';
import { useAlerts } from './useAlerts';

interface Message {
  id: number;
  report_id: number;
  message: string;
  created_at: string;
  read_at: string | null;
}

/** What needs attention now, on every page */
export const AlertsBell: React.FC<{ authority: boolean; side?: 'left' | 'right' }> = ({ authority, side = 'right' }) => {
  const alerts = useAlerts(authority);
  const send = useApi();
  const messages = useLive<Message[]>('/api/notifications?limit=10');
  const unread = messages.data?.filter((m) => !m.read_at).length ?? 0;
  const count = alerts.length + unread;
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
  const toggle = async () => {
    setOpen(!open);
    const newest = messages.data?.[0];
    // Closing the list, not opening it, clears the marks, so new messages still stand out while it is read
    if (open && unread && newest) {
      await send('post', `/api/notifications/read?up_to=${newest.id}`).catch(() => undefined);
      await messages.reload();
    }
  };
  return (
    <div className="relative" ref={host}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={`Alerts and messages, ${count}`}
        className={`relative grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-land-2`}
      >
        <Bell className="h-[18px] w-[18px]" />
        {count > 0 && (
          <span className="num absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] leading-none font-semibold text-on-accent">
            {count}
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
        <p className="border-y border-line px-5 py-3 font-semibold">Messages</p>
        <ul className="max-h-72 divide-y divide-line overflow-y-auto">
          {(messages.data ?? []).map((m) => (
            <li key={m.id}>
              <Link
                to={authority ? `/authority/vessels/${m.report_id}` : `/agent/reports/${m.report_id}`}
                onClick={toggle}
                className="block px-5 py-3 text-sm transition-colors hover:bg-sunken"
              >
                <span className={m.read_at ? '' : 'font-semibold'}>{m.message}</span>
                <span className="num block text-[13px] text-ink-2">
                  {relativeTime(m.created_at)}
                  {!m.read_at && ', new'}
                </span>
              </Link>
            </li>
          ))}
          {!messages.data?.length && <li className="px-5 py-4 text-sm text-ink-2">No messages yet.</li>}
        </ul>
      </div>
    </div>
  );
};
