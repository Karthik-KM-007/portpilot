import axios from 'axios';
import { API } from './api';

export interface ModelMetrics {
  dataset_info: { provenance: string; total_records: number; test_samples: number };
  selected_model: { name: string; metrics: { mae_hours: number; r2_score: number } };
}

let ready: Promise<ModelMetrics> | null = null;

const attempt = async (triesLeft: number): Promise<ModelMetrics> => {
  try {
    return (await axios.get<ModelMetrics>(`${API}/api/ml/metrics`)).data;
  } catch (err) {
    // The server answers 500 while the model is still loading for someone else
    if (triesLeft === 0 || !axios.isAxiosError(err) || err.response?.status !== 500) throw err;
    await new Promise((done) => setTimeout(done, 1500));
    return attempt(triesLeft - 1);
  }
};

/**
 * The server loads the model on first use and fails any prediction that arrives meanwhile.
 * Waiting on this first means a prediction is never lost to a cold start.
 */
export const modelReady = () => {
  if (!ready) {
    ready = attempt(10);
    ready.catch(() => (ready = null));
  }
  return ready;
};
