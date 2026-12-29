import { useEffect, useState } from 'react';
import { usePort } from '../context/PortContext';
import { useConditions } from './harbour';
import { isCraneReady, isFree, isOpen, yardTotals } from './port';

/** Everything the main page shows, worked out once */
export const useHarbourPage = () => {
  const port = usePort();
  const { reports, berths, cranes, yard } = port;
  const { conditions } = useConditions();
  const [picked, setPicked] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const first = berths.find((b) => b.current_vessel_name) ?? berths[0];
  useEffect(() => {
    if (first) setPicked((p) => p ?? first.berth_code);
  }, [first]);
  const open = reports.filter(isOpen).sort((a, b) => a.eta.localeCompare(b.eta));
  const query = search.trim().toLowerCase();
  const ready = cranes.filter(isCraneReady);
  return {
    ...port,
    conditions,
    berth: berths.find((b) => b.berth_code === picked) ?? first,
    setPicked,
    search,
    setSearch,
    open,
    shown: open.filter((r) => [r.vessel_name, r.imo_number, r.origin_port, r.report_number].some((t) => t.toLowerCase().includes(query))),
    teu: open.reduce((sum, r) => sum + (r.total_containers ?? 0), 0),
    free: berths.filter(isFree),
    ready,
    moves: ready.reduce((sum, c) => sum + c.moves_per_hour, 0),
    totals: yardTotals(yard),
  };
};
