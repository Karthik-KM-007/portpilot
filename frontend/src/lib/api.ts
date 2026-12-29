import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

/** Set VITE_API_URL when the backend runs on another port, for example beside another app on 8000. */
export const API: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

/** The API's own explanation of a failure, or a plain fallback. */
export const errorText = (err: unknown, fallback: string) => {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (!err.response) return 'The PortPilot server did not answer. Check that the backend is running.';
  }
  return fallback;
};

/** Signed-in requests. */
export const useApi = () => {
  const { token } = useAuth();
  const send = useCallback(
    async <T,>(method: 'get' | 'post' | 'put' | 'patch', path: string, data?: unknown): Promise<T> => {
      const res = await axios.request<T>({
        method,
        url: `${API}${path}`,
        data,
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
    [token],
  );
  return send;
};

export interface Live<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => Promise<void>;
}

/** Loads records from the API and refreshes them every 30 seconds while the tab is visible. */
export const useLive = <T,>(path: string | null): Live<T> => {
  const send = useApi();
  const { logout } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(path !== null);

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      setData(await send<T>('get', path));
      setError(null);
    } catch (err) {
      // An expired sign-in can never recover by retrying
      if (axios.isAxiosError(err) && err.response?.status === 401) logout();
      setError(errorText(err, 'These records could not be loaded.'));
    } finally {
      setLoading(false);
    }
    // logout is recreated on every render of the provider, but always does the same thing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, send]);

  useEffect(() => {
    reload();
    const timer = setInterval(() => document.visibilityState === 'visible' && reload(), 30_000);
    return () => clearInterval(timer);
  }, [reload]);

  return { data, error, loading, reload };
};
