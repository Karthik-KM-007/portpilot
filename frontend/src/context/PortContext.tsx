import React, { createContext, useCallback, useContext, useMemo } from 'react';
import type { Report } from '../components/report/ReportSections';
import { useLive } from '../lib/api';
import type { Berth, CraneRecord, YardBlock } from '../lib/port';
import { useAuth } from './AuthContext';

interface Port {
  reports: Report[];
  berths: Berth[];
  cranes: CraneRecord[];
  yard: YardBlock[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const PortContext = createContext<Port | null>(null);

/** One live copy of the port's records, so every page and the alerts always agree. */
export const PortProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const authority = user?.role === 'PORT_AUTHORITY';
  const reports = useLive<Report[]>(authority ? '/api/reports/incoming' : '/api/reports/sent');
  const berths = useLive<Berth[]>(authority ? '/api/resources/berths' : null);
  const cranes = useLive<CraneRecord[]>(authority ? '/api/resources/cranes' : null);
  const yard = useLive<YardBlock[]>(authority ? '/api/resources/yard' : null);

  const [r, b, c, y] = [reports.reload, berths.reload, cranes.reload, yard.reload];
  const reload = useCallback(async () => {
    await Promise.all([r(), b(), c(), y()]);
  }, [r, b, c, y]);

  const value = useMemo(
    () => ({
      reports: reports.data ?? [],
      berths: berths.data ?? [],
      cranes: cranes.data ?? [],
      yard: yard.data ?? [],
      loading: reports.loading || berths.loading || cranes.loading || yard.loading,
      error: reports.error ?? berths.error ?? cranes.error ?? yard.error,
      reload,
    }),
    [reports, berths, cranes, yard, reload],
  );

  return <PortContext.Provider value={value}>{children}</PortContext.Provider>;
};

export const usePort = () => {
  const context = useContext(PortContext);
  if (!context) throw new Error('usePort must be used within a PortProvider');
  return context;
};
