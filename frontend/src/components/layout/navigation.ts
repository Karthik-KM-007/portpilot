export interface NavItem {
  to: string;
  label: string;
  exact?: boolean;
  aliases?: string[];
}

export const AUTHORITY_NAV: NavItem[] = [
  { to: '/authority', label: 'Harbour', exact: true },
  { to: '/authority/vessels', label: 'Arrivals' },
  { to: '/authority/berths', label: 'Berths' },
  { to: '/authority/cranes', label: 'Cranes' },
  { to: '/authority/yard', label: 'Yard' },
  { to: '/authority/predictions', label: 'Predictions' },
  { to: '/authority/history', label: 'History' },
  { to: '/authority/records', label: 'Port records' },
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
