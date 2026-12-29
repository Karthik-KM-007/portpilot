import { useState } from 'react';
import type { Report } from '../components/report/ReportSections';
import { usePort } from '../context/PortContext';
import { errorText, useApi } from './api';
import { useConditions } from './harbour';
import { modelReady } from './model';
import { isCraneReady, isFree, yardTotals } from './port';

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Runs the waiting-time model on real reports, using the port's present state and the live wind. */
export const usePredict = () => {
  const send = useApi();
  const { berths, cranes, yard, reload } = usePort();
  const { conditions } = useConditions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputs = {
    occupancy: berths.length ? berths.filter((b) => !isFree(b)).length / berths.length : 0,
    cranes: cranes.filter(isCraneReady).length,
    yard: yardTotals(yard).percent,
    wind: conditions?.wind ?? null,
  };

  const predict = async (reports: Report[]) => {
    setBusy(true);
    setError(null);
    try {
      await modelReady();
      for (const r of reports) {
        await send('post', '/api/ml/predict', {
          report_id: r.id,
          vessel_name: r.vessel_name,
          imo_number: r.imo_number,
          vessel_type: r.vessel_type,
          vessel_length_m: r.vessel_length ? within(r.vessel_length, 50, 450) : undefined,
          vessel_draft_m: r.vessel_draft ? within(r.vessel_draft, 4, 22) : undefined,
          total_teu: within(r.total_containers ?? 0, 0, 30000),
          berth_occupancy_ratio: inputs.occupancy,
          available_cranes: within(inputs.cranes, 1, 12),
          yard_density_percent: within(inputs.yard, 10, 100),
          wind_speed_knots: inputs.wind === null ? undefined : within(inputs.wind, 0, 65),
          eta: r.eta,
        });
      }
    } catch (err) {
      setError(errorText(err, 'The prediction could not be made.'));
    } finally {
      await reload();
      setBusy(false);
    }
  };

  return { predict, busy, error, inputs };
};
