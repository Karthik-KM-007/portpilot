import { useState } from 'react';
import type { Report } from '../components/report/ReportSections';
import { usePort } from '../context/PortContext';
import { errorText, useApi } from './api';

/** Runs both models on real reports, from the port as it is now. */
export const usePredict = () => {
  const send = useApi();
  const { reload } = usePort();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const predict = async (reports: Report[]) => {
    setBusy(true);
    setError(null);
    try {
      for (const r of reports) await send('post', `/api/ml/predict/${r.id}`);
    } catch (err) {
      setError(errorText(err, 'The prediction could not be made.'));
    } finally {
      await reload();
      setBusy(false);
    }
  };

  return { predict, busy, error };
};
