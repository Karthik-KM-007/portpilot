import { useEffect, useRef, useState } from 'react';
import { useConditions } from '../lib/harbour';
import { Harbour, type View } from './engine';
import type { SceneTheme } from './themes';

/** Runs the 3D harbour on a canvas: frames, pausing when out of sight, and the live wind and waves. */
export const useHarbour = (theme: SceneTheme, view: View) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Harbour | null>(null);
  const [failed, setFailed] = useState(false);
  const { conditions } = useConditions();

  useEffect(() => {
    if (!canvas.current) return;
    let harbour: Harbour;
    try {
      harbour = new Harbour(canvas.current, theme, view);
    } catch (e) {
      console.warn(e);
      setFailed(true);
      return;
    }
    engine.current = harbour;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = true;
    let frame = 0;
    let last = 0;
    const seen = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    seen.observe(canvas.current);
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const gap = now - last;
      // 40 frames a second is smooth enough for water, and kinder to a laptop
      if (!visible || document.hidden || gap < (calm.matches ? 400 : 24)) return;
      last = now;
      harbour.render(calm.matches ? 8 : now / 1000, calm.matches ? 1 : 1 - Math.exp(-Math.min(gap, 100) / 520));
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      harbour.dispose();
      engine.current = null;
    };
  }, [theme]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (engine.current && conditions)
      engine.current.wind = { from: conditions.windDegrees, speed: conditions.wind, waves: conditions.waves };
  }, [conditions, theme]);

  return { canvas, engine, failed };
};
