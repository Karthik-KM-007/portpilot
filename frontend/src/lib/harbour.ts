import { useEffect, useState } from 'react';
import axios from 'axios';

/**
 * Live conditions at the Maasvlakte, the seaward end of the Port of Rotterdam.
 * Source: Open-Meteo (open-meteo.com, CC BY 4.0). No key, no user data sent.
 * Waves and sea level are model output for the approach, not a tide gauge.
 */
const WEATHER =
  'https://api.open-meteo.com/v1/forecast?latitude=51.95&longitude=4.05&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility&wind_speed_unit=kn';
const MARINE =
  'https://marine-api.open-meteo.com/v1/marine?latitude=51.98&longitude=3.9&current=wave_height,sea_level_height_msl&hourly=sea_level_height_msl&past_hours=6&forecast_hours=19';

export interface Conditions {
  observedAt: string;
  temperature: number;
  wind: number;
  gusts: number;
  windFrom: string;
  /** Direction the wind comes from, clockwise from north */
  windDegrees: number;
  visibilityKm: number;
  waves: number;
  seaLevel: number;
  seaLevels: { time: string; value: number }[];
}

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const TEN_MINUTES = 600_000;

let cached: { at: number; request: Promise<Conditions> } | null = null;

const load = () => {
  if (cached && Date.now() - cached.at < TEN_MINUTES) return cached.request;
  const request = Promise.all([axios.get(WEATHER), axios.get(MARINE)]).then(([w, m]) => {
    const now = w.data.current;
    const hourly = m.data.hourly;
    return {
      observedAt: now.time,
      temperature: now.temperature_2m,
      wind: now.wind_speed_10m,
      gusts: now.wind_gusts_10m,
      windDegrees: now.wind_direction_10m,
      windFrom: POINTS[Math.round(now.wind_direction_10m / 45) % 8],
      visibilityKm: now.visibility / 1000,
      waves: m.data.current.wave_height,
      seaLevel: m.data.current.sea_level_height_msl,
      seaLevels: hourly.time.map((time: string, i: number) => ({ time, value: hourly.sea_level_height_msl[i] })),
    };
  });
  cached = { at: Date.now(), request };
  request.catch(() => (cached = null));
  return request;
};

export const useConditions = () => {
  const [conditions, setConditions] = useState<Conditions | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const update = () =>
      load()
        .then((c) => active && (setConditions(c), setFailed(false)))
        .catch(() => active && setFailed(true));
    update();
    const timer = setInterval(update, TEN_MINUTES);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return { conditions, failed };
};
