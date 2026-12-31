import React, { useEffect, useState } from 'react';
import type { HoursAnswer } from '../../lib/ai';
import { errorText, useApi } from '../../lib/api';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import { SectionHeader } from '../ui/SectionHeader';
import { HoursAnswerView } from './HoursCard';

interface Answer {
  wait: HoursAnswer;
  stay: HoursAnswer;
  long_wait_percent: number;
}

const Slider: React.FC<{ id: string; label: string; text: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void }> = ({
  id,
  label,
  text,
  onChange,
  ...range
}) => (
  <div>
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <label htmlFor={id}>{label}</label>
      <span className="num font-semibold">{text}</span>
    </div>
    <input id={id} type="range" {...range} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 h-6 w-full cursor-pointer accent-accent" />
  </div>
);

/** A made-up ship with sliders, so anyone can see what the models react to. */
export const TryShip: React.FC = () => {
  const send = useApi();
  const [ship, setShip] = useState({ containers: 1500, berths: 3, busy: 2, waiting: 1, recent_wait: 12 });
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (change: Partial<typeof ship>) =>
    setShip((s) => {
      const next = { ...s, ...change };
      return { ...next, busy: Math.min(next.busy, next.berths) };
    });

  useEffect(() => {
    let current = true;
    // Waits until the slider rests, so a drag does not send a request for every step
    const timer = setTimeout(() => {
      send<Answer>('post', '/api/ml/try', ship)
        .then((a) => {
          if (!current) return;
          setAnswer(a);
          setError(null);
        })
        .catch((err) => current && setError(errorText(err, 'The prediction could not be made.')));
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [ship, send]);

  const scale = Math.max(72, answer?.wait.high ?? 0, answer?.stay.high ?? 0);
  return (
    <Card>
      <SectionHeader title="Try a ship" subtitle="Move the sliders and watch the AI change its mind. This ship is made up and is not saved." />
      <div className="grid gap-x-10 gap-y-7 xl:grid-cols-[minmax(240px,1fr)_2fr]">
        <div className="space-y-4">
          <Slider id="try-containers" label="Containers to handle" text={`${ship.containers.toLocaleString()} TEU`} value={ship.containers} min={100} max={8000} step={100} onChange={(containers) => set({ containers })} />
          <Slider id="try-berths" label="Berths at the port" text={String(ship.berths)} value={ship.berths} min={1} max={6} onChange={(berths) => set({ berths })} />
          <Slider id="try-busy" label="Berths in use" text={`${ship.busy} of ${ship.berths}`} value={ship.busy} min={0} max={ship.berths} onChange={(busy) => set({ busy })} />
          <Slider id="try-waiting" label="Ships already waiting" text={String(ship.waiting)} value={ship.waiting} min={0} max={12} onChange={(waiting) => set({ waiting })} />
          <Slider id="try-recent" label="Average wait lately" text={`${ship.recent_wait} h`} value={ship.recent_wait} min={0} max={72} onChange={(recent_wait) => set({ recent_wait })} />
        </div>
        <div>
          {error && <Notice tone="bad">{error}</Notice>}
          {answer && (
            <>
              <p className="mb-5 text-ink-2" aria-live="polite">
                Chance of waiting over a day: <span className="num font-semibold text-ink">{answer.long_wait_percent}%</span>
              </p>
              <div className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
                <HoursAnswerView title="Wait for a berth" answer={answer.wait} scale={scale} />
                <HoursAnswerView title="Time at the berth" answer={answer.stay} scale={scale} />
              </div>
            </>
          )}
        </div>
      </div>
    </Card>
  );
};
