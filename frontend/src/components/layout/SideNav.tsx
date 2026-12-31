import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Anchor, Boxes, CalendarRange, ChartColumn, ChevronDown, Clock3, Database, FilePlus2, FileText, LogOut, Menu, Ship, Sparkles, UserRound, Waves, X, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useConditions } from '../../lib/harbour';
import { AlertsBell } from './AlertsBell';
import { Crane } from './CraneIcon';
import { Logo } from './Logo';
import { activeIndex, AGENT_NAV, AUTHORITY_NAV, type NavItem } from './navigation';

const ICONS: Record<string, LucideIcon | typeof Crane> = {
  Harbour: Waves,
  Arrivals: Ship,
  Berths: Anchor,
  Cranes: Crane,
  Yard: Boxes,
  Predictions: Sparkles,
  History: Clock3,
  Planner: CalendarRange,
  Results: ChartColumn,
  'Port records': Database,
  Overview: Waves,
  'My reports': FileText,
  'New report': FilePlus2,
  Profile: UserRound,
};

const round = 'grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-land-2';

const Clock: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <time dateTime={now.toISOString()}>{now.toISOString().substring(11, 19)} UTC</time>;
};

/** The main menu: a column on wide screens, a bar with a drop-down list on phones. */
export const SideNav: React.FC = () => {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const { conditions, failed } = useConditions();
  const [open, setOpen] = useState(false);
  const authority = user?.role === 'PORT_AUTHORITY';
  const items = authority ? AUTHORITY_NAV : AGENT_NAV;
  const active = activeIndex(items, pathname);

  const inMore = Boolean(items[active]?.more);
  const [more, setMore] = useState<boolean | null>(null);
  const showMore = more ?? inMore;

  useEffect(() => {
    setOpen(false);
    setMore(null);
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const link = (item: NavItem) => {
    const Icon = ICONS[item.label];
    const current = item === items[active];
    return (
      <li key={item.to}>
        <Link
          to={item.to}
          aria-current={current ? 'page' : undefined}
          onClick={() => setOpen(false)}
          className={`flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-[15px] -outline-offset-2 transition-colors ${
            current ? 'bg-ink font-semibold text-land' : 'text-ink-2 hover:bg-land-2 hover:text-ink'
          }`}
        >
          <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.7} /> {item.label}
        </Link>
      </li>
    );
  };

  return (
    <aside className="no-print sticky top-0 z-30 bg-land lg:flex lg:h-dvh lg:w-[232px] lg:shrink-0 lg:flex-col lg:px-4 lg:py-6">
      <div className="flex h-16 items-center justify-between pr-2 pl-4 lg:h-auto lg:px-0 lg:pl-2">
        <Link to={authority ? '/authority' : '/agent'} aria-label="PortPilot, first page" className="rounded-badge">
          <Logo />
        </Link>
        <div className="flex items-center gap-1">
          <div className="lg:hidden">
            <AlertsBell authority={authority} />
          </div>
          <div className="hidden lg:block">
            <AlertsBell authority={authority} side="left" />
          </div>
          <button type="button" className={`${round} lg:hidden`} aria-expanded={open} aria-controls="menu" aria-label="Menu" onClick={() => setOpen(!open)}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <div
        id="menu"
        className={`${open ? 'flex' : 'hidden'} absolute inset-x-0 top-16 max-h-[calc(100dvh-64px)] flex-col overflow-y-auto bg-land px-3 pb-4 shadow-pop lg:static lg:mt-8 lg:flex lg:max-h-none lg:min-h-0 lg:flex-1 lg:px-0 lg:pb-0 lg:shadow-none`}
      >
        <nav aria-label="Main" className="lg:min-h-0 lg:overflow-y-auto">
          <ul className="space-y-1">
            {items.filter((item) => !item.more).map(link)}
            {items.some((item) => item.more) && (
              <li>
                <button
                  type="button"
                  aria-expanded={showMore}
                  aria-controls="more"
                  onClick={() => setMore(!showMore)}
                  className="flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-[15px] text-ink-2 -outline-offset-2 transition-colors hover:bg-land-2 hover:text-ink"
                >
                  <ChevronDown className={`h-[18px] w-[18px] shrink-0 transition-transform ${showMore ? 'rotate-180' : ''}`} strokeWidth={1.7} /> More
                </button>
                <ul id="more" hidden={!showMore} className="mt-1 space-y-1">
                  {items.filter((item) => item.more).map(link)}
                </ul>
              </li>
            )}
          </ul>
        </nav>

        <div className="mt-auto pt-6">
          <dl className="num mb-4 grid grid-cols-[1fr_auto] gap-y-1 px-2 text-[13px] text-ink-2" title="Maasvlakte, from Open-Meteo">
            <dt>Time</dt>
            <dd className="text-ink">
              <Clock />
            </dd>
            {conditions ? (
              <>
                <dt>Wind</dt>
                <dd className="text-right text-ink">
                  {conditions.windFrom} {Math.round(conditions.wind)} kn
                </dd>
                <dt>Waves</dt>
                <dd className="text-right text-ink">{conditions.waves.toFixed(1)} m</dd>
              </>
            ) : (
              failed && <dt className="col-span-2">Weather unavailable</dt>
            )}
          </dl>
          <div className="flex items-center justify-between gap-2 border-t border-white/12 pt-4 pl-2">
            <Link to={authority ? '/authority/profile' : '/agent/profile'} title="Your account" className="min-w-0 rounded-badge hover:underline">
              <span className="block text-sm">{authority ? 'Port authority' : 'Shipping agent'}</span>
              <span className="block truncate text-[13px] text-ink-2">{user?.email}</span>
            </Link>
            <button type="button" onClick={logout} aria-label="Sign out" title="Sign out" className={round}>
              <LogOut className="h-[17px] w-[17px]" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
