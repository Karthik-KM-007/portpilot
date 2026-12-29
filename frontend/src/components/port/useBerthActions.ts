import { useState } from 'react';
import { usePort } from '../../context/PortContext';
import { errorText, useApi } from '../../lib/api';
import { berthOf, isCraneReady, type Berth } from '../../lib/port';
import type { Report } from '../report/ReportSections';

/** Every berth change goes through here and is saved by the API before the screen updates. */
export const useBerthActions = () => {
  const send = useApi();
  const { berths, cranes, reports, reload } = usePort();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (err) {
      setError(errorText(err, 'The change could not be saved.'));
      return false;
    } finally {
      // Reload after a failure too: the first of two steps may have been saved
      await reload();
      setBusy(false);
    }
  };

  const patchBerth = (b: Berth, change: object) => send('patch', `/api/resources/berths/${b.id}`, change);
  const setReport = (r: Report, status: string, notes: string) =>
    send('patch', `/api/reports/${r.id}/status`, { status, notes });
  const clear = (b: Berth) => patchBerth(b, { status: 'AVAILABLE', current_vessel_name: '' });

  const assign = async (report: Report, berth: Berth) => {
    const old = berthOf(report, berths);
    const ready = cranes.filter((c) => c.assigned_berth_code === berth.berth_code && isCraneReady(c)).length;
    await send('post', `/api/reports/${report.id}/assign-berth`, {
      berth_code: berth.berth_code,
      cranes_allocated: ready || null,
    });
    if (old && old.id !== berth.id) await clear(old);
  };

  return {
    busy,
    error,
    allocate: (pairs: { report: Report; berth: Berth }[]) =>
      run(async () => {
        for (const { report, berth } of pairs) await assign(report, berth);
      }),
    markAlongside: (berth: Berth) =>
      run(async () => {
        const report = reports.find((r) => berthOf(r, [berth]));
        await patchBerth(berth, { status: 'IN_USE' });
        if (report) await setReport(report, 'BERTHED', `Alongside at ${berth.berth_code}`);
      }),
    /** Vessel has sailed, or its allocation is withdrawn */
    release: (berth: Berth) =>
      run(async () => {
        const report = reports.find((r) => berthOf(r, [berth]));
        if (report?.status === 'BERTHED') await setReport(report, 'COMPLETED', `Departed ${berth.berth_code}`);
        await clear(berth);
      }),
    setClosed: (berth: Berth, closed: boolean) =>
      run(async () => {
        await patchBerth(berth, { status: closed ? 'MAINTENANCE' : 'AVAILABLE' });
      }),
  };
};
