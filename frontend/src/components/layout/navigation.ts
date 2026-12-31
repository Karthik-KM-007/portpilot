export interface NavItem {
  to: string;
  label: string;
  exact?: boolean;
  aliases?: string[];
  /** Kept under More, so the main menu stays short */
  more?: boolean;
}

export const AUTHORITY_NAV: NavItem[] = [
  { to: '/authority', label: 'Harbour', exact: true },
  { to: '/authority/predictions', label: 'Predictions' },
  { to: '/authority/planner', label: 'Planner' },
  { to: '/authority/results', label: 'Results' },
  { to: '/authority/vessels', label: 'Arrivals', more: true },
  { to: '/authority/berths', label: 'Berths', more: true },
  { to: '/authority/cranes', label: 'Cranes', more: true },
  { to: '/authority/yard', label: 'Yard', more: true },
  { to: '/authority/history', label: 'History', more: true },
  { to: '/authority/records', label: 'Port records', more: true },
];

export const AGENT_NAV: NavItem[] = [
  { to: '/agent', label: 'Overview', exact: true },
  { to: '/agent/my-reports', label: 'My reports', aliases: ['/agent/my-vessels', '/agent/reports'] },
  { to: '/agent/create-report', label: 'New report', aliases: ['/agent/submit'] },
  { to: '/agent/profile', label: 'Profile' },
];

export const activeIndex = (items: NavItem[], pathname: string) =>
  items.findIndex((item) =>
    item.exact
      ? pathname === item.to
      : [item.to, ...(item.aliases ?? [])].some((path) => pathname.startsWith(path)),
  );
