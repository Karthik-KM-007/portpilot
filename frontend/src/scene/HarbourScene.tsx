import React, { useEffect, useMemo, useRef } from 'react';
import { usePort } from '../context/PortContext';
import { vesselAt, type Berth, type CraneRecord, type YardBlock } from '../lib/port';
import { buildWorld, spotsOf } from './build';
import type { View } from './engine';
import type { V3 } from './mesh';
import type { SceneTheme } from './themes';
import { useHarbour } from './useHarbour';

interface HarbourSceneProps {
  theme: SceneTheme;
  accent: string;
  /** Camera for the whole port */
  view: View;
  selected: string | null;
  onSelect: (code: string) => void;
  onShip?: (reportId: number) => void;
  className?: string;
  labelClass: string;
  shipClass: string;
  /** Shown where 3D is not available */
  fallback: React.ReactNode;
}

const STATE = { alongside: 'Alongside', expected: 'Expected', waiting: 'Waiting for a berth' };

/** The port in 3D, drawn from the live records: berth, ship and quay lengths, cranes, yard fill, wind and waves. */
export const HarbourScene: React.FC<HarbourSceneProps> = ({
  theme, accent, view, selected, onSelect, onShip, className = '', labelClass, shipClass, fallback,
}) => {
  const { berths, cranes, yard, reports } = usePort();
  const { canvas, engine, failed } = useHarbour(theme, view);
  const labels = useRef(new Map<string, HTMLElement>());

  // Polling returns equal records in new objects. Rebuild only when something drawn has changed.
  const key = JSON.stringify([
    berths.map((b) => [b.berth_code, b.status, b.current_vessel_name, b.length_meters, b.bollards]),
    cranes.map((c) => [c.crane_code, c.status, c.assigned_berth_code]),
    yard.map((y) => [y.block_code, Math.round(y.density_percent)]),
    reports.map((r) => [r.id, r.status, r.vessel_name, r.vessel_length, r.total_containers]),
  ]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const world = useMemo(() => buildWorld(berths, cranes, yard, reports, theme), [key, theme]);
  const spots = useMemo(() => spotsOf(berths), [berths]);

  useEffect(() => {
    const harbour = engine.current;
    if (!harbour) return;
    harbour.setWorld(world);
    const points: [string, V3][] = [
      ...world.spots.map((s): [string, V3] => [s.code, [(s.x0 + s.x1) / 2, 7, -52]]),
      ...world.ships.map((s): [string, V3] => [`ship-${s.name}`, [s.x, s.height + 14, s.z]]),
    ];
    harbour.onFrame = (toScreen) =>
      points.forEach(([id, p]) => {
        const el = labels.current.get(id);
        if (!el) return;
        const { x, y, ahead } = toScreen(p);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        el.style.visibility = ahead ? 'visible' : 'hidden';
      });
  }, [world, theme, engine]);

  useEffect(() => {
    const spot = spots.find((s) => s.code === selected);
    if (!engine.current || !spot) return;
    engine.current.setSelected(spot.x0, spot.x1, accent);
    engine.current.goal = { ...view, x: view.x + ((spot.x0 + spot.x1) / 2) * 0.32 };
  }, [selected, spots, accent, view, theme, engine]);

  if (failed) return <>{fallback}</>;

  const hold = (id: string) => (el: HTMLElement | null) => {
    if (el) labels.current.set(id, el);
    else labels.current.delete(id);
  };

  return (
    <div
      className={`overflow-hidden ${className}`}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        engine.current?.setPointer(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1);
      }}
      onPointerLeave={() => engine.current?.setPointer(0, 0)}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" />
      {world.ships.map((s) => (
        <div key={s.name} ref={hold(`ship-${s.name}`)} className="absolute top-0 left-0 h-0 w-0">
          <button type="button" className={shipClass} disabled={!s.reportId || !onShip} onClick={() => s.reportId && onShip?.(s.reportId)}>
            <span className="block font-semibold">{s.name}</span>
            <span className="block text-[12px] opacity-75">{STATE[s.state]}</span>
          </button>
        </div>
      ))}
      {berths.map((b) => (
        <div key={b.id} ref={hold(b.berth_code)} className="absolute top-0 left-0 h-0 w-0">
          <button
            type="button"
            aria-pressed={b.berth_code === selected}
            onClick={() => onSelect(b.berth_code)}
            className={labelClass}
            title={`${b.name}, ${vesselAt(b) ?? 'no vessel'}`}
          >
            {b.berth_code}
          </button>
        </div>
      ))}
    </div>
  );
};

/** A made-up quay, for the sign-in page: the real records are only read after signing in. */
const berth = (id: number, length: number, vessel: string | null): Berth => ({
  id, berth_code: `${id}`, name: '', status: vessel ? 'IN_USE' : 'AVAILABLE', depth_meters: 16, length_meters: length,
  bollards: 18, cranes_allocated: 2, current_vessel_name: vessel, updated_at: '',
});
const crane = (id: number, at: number): CraneRecord => ({
  id, crane_code: `${id}`, name: '', crane_type: '', status: 'OPERATIONAL', moves_per_hour: 30, max_reach_rows: '',
  safe_working_load_tons: '', assigned_berth_code: `${at}`, updated_at: '',
});
const block = (id: number, density: number): YardBlock => ({
  id, block_code: `${id}`, cargo_type: '', capacity_teu: 1, current_occupancy_teu: 1, density_percent: density, status: '', updated_at: '',
});

export const HarbourBackdrop: React.FC<{ theme: SceneTheme; view: View; className?: string }> = ({ theme, view, className = '' }) => {
  const { canvas, engine, failed } = useHarbour(theme, view);
  useEffect(() => {
    engine.current?.setWorld(
      buildWorld(
        [berth(1, 420, 'A'), berth(2, 360, null), berth(3, 330, 'B'), berth(4, 420, 'C')],
        [1, 1, 1, 2, 3, 3, 4, 4].map((at, i) => crane(i + 1, at)),
        [72, 85, 60, 78, 90, 55].map((d, i) => block(i + 1, d)),
        [],
        theme,
      ),
    );
  }, [engine, theme]);
  return failed ? null : <canvas ref={canvas} className={className} aria-hidden="true" />;
};
