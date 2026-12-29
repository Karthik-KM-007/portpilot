import { isCraneReady, vesselAt, berthOf, isOpen, type Berth, type CraneRecord, type YardBlock } from '../lib/port';
import type { Report } from '../components/report/ReportSections';
import { Mesh, noise, rgb, type V3 } from './mesh';
import type { SceneTheme } from './themes';

const QUAY = 7; // height of the quay above the water
const BOX: V3 = [12.2, 2.7, 2.6];

export interface Spot {
  code: string;
  x0: number;
  x1: number;
}

export interface ShipModel {
  name: string;
  reportId: number | null;
  state: 'alongside' | 'expected' | 'waiting';
  mesh: Mesh;
  x: number;
  z: number;
  /** Turned from the quay line, radians */
  yaw: number;
  /** At anchor a ship swings into the wind, so its heading follows the weather */
  anchored: boolean;
  length: number;
  height: number;
  glows: V3[];
}

export interface World {
  land: Mesh;
  spots: Spot[];
  ships: ShipModel[];
  lamps: V3[];
  glows: V3[];
  beacons: V3[];
  span: number;
}

export const spotsOf = (berths: Berth[]): Spot[] => {
  const span = berths.reduce((s, b) => s + b.length_meters, 0);
  let x = -span / 2;
  return berths.map((b) => ({ code: b.berth_code, x0: x, x1: (x += b.length_meters) }));
};

const crane = (m: Mesh, x: number, up: boolean, t: SceneTheme, ready: boolean) => {
  const c = rgb(ready ? t.crane : t.craneIdle);
  const dark = rgb(t.steel);
  const y = QUAY;
  const [front, back, half, deck] = [-7, -37, 11, 46];
  for (const sx of [-half, half]) {
    for (const z of [front, back]) {
      m.beam([x + sx, y, z], [x + sx, y + deck, z], 2.1, c);
      m.box(x + sx - 4.5, y, z - 1.2, 9, 2.4, 2.4, dark);
    }
    m.beam([x + sx, y + 15, front], [x + sx, y + 15, back], 1.7, c);
    m.beam([x + sx, y + deck, front], [x + sx, y + deck, back], 1.7, c);
    m.beam([x + sx, y + 15, back], [x + sx, y + deck, front], 1.1, c);
    m.beam([x + sx, y + deck, front], [x + sx * 0.3, y + 76, front - 5], 1.6, c);
    m.beam([x + sx * 0.3, y + 76, front - 5], [x + sx, y + deck, back], 1.1, c);
  }
  for (const z of [front, back]) {
    m.beam([x - half, y + 4, z], [x + half, y + 4, z], 1.8, c);
    m.beam([x - half, y + deck, z], [x + half, y + deck, z], 1.9, c);
  }
  m.beam([x - half * 0.3, y + 76, front - 5], [x + half * 0.3, y + 76, front - 5], 1.6, c);
  // Backreach and machinery house
  for (const sx of [-2.6, 2.6]) m.beam([x + sx, y + deck + 2, front], [x + sx, y + deck + 2, back - 22], 1.9, c);
  m.box(x - 6, y + deck + 3, back - 12, 12, 7, 17, rgb(t.house));
  m.box(x - 6.1, y + deck + 5.5, back - 11, 12.2, 1.4, 15, rgb(t.window), t.windowGlow);
  // Boom: lowered over a ship, raised when there is none
  const tip: V3 = up ? [0, y + deck + 64, front + 15] : [0, y + deck + 2, front + 66];
  for (const sx of [-2.6, 2.6]) m.beam([x + sx, y + deck + 2, front], [x + sx, tip[1], tip[2]], 1.9, c);
  for (let i = 1; i <= 7; i++) {
    const f = i / 7;
    const at = (sx: number): V3 => [x + sx, y + deck + 2 + (tip[1] - y - deck - 2) * f, front + (tip[2] - front) * f];
    m.beam(at(-2.6), at(2.6), 0.9, c);
  }
  if (!up) {
    m.beam([x, y + 76, front - 5], [x, y + deck + 3, front + 34], 0.7, c);
    m.beam([x, y + 76, front - 5], [x, y + deck + 3, front + 62], 0.7, c);
    m.box(x - 2.4, y + deck - 4, front + 22, 4.8, 4.4, 5, rgb(t.house));
    m.box(x - 2.5, y + deck - 3.4, front + 22.6, 5, 1.8, 4.6, rgb(t.window), t.windowGlow);
    m.beam([x, y + deck - 1, front + 31], [x, y + deck - 17, front + 31], 0.35, dark);
    m.box(x - 6.1, y + deck - 20, front + 29.6, 12.2, 2.7, 2.6, rgb(t.boxes[1]));
  } else m.beam([x, y + 76, front - 5], [x, y + deck + 42, front + 9], 0.7, c);
};

const buildShip = (L: number, teu: number, t: SceneTheme, seed: number): { mesh: Mesh; height: number; glows: V3[] } => {
  const m = new Mesh();
  const B = Math.min(L * 0.152, 61.5);
  const deck = 7 + L * 0.026;
  const outline = (bow: number, wide: number, stern: number): [number, number][] => {
    const side: [number, number][] = [[-L / 2 + stern, 0.8 * wide], [-L / 2 + stern + L * 0.05, wide]];
    for (let i = 0; i <= 9; i++) {
      const f = i / 9;
      side.push([L * 0.27 + (bow - L * 0.27) * f, wide * (1 - f ** 2.3)]);
    }
    return [...side.map(([x, z]): [number, number] => [x, -z]), ...side.slice(0, -1).reverse()];
  };
  const keel = outline(L * 0.475, B / 2 - 1, 5);
  const line = outline(L * 0.482, B / 2 - 0.4, 3);
  const rail = outline(L / 2, B / 2, 0);
  m.loft(keel, line, -4, 2.6, rgb(t.boot));
  m.loft(line, rail, 2.6, deck, rgb(t.hulls[seed % t.hulls.length]), rgb(t.deck));

  // Cargo rides higher the more TEU the report declares for a ship of this size
  const capacity = (L / 400) ** 3 * 24000;
  const load = Math.max(0.35, Math.min(1, teu / capacity));
  const bay = BOX[0] + 1.7;
  const bridge = L * 0.13;
  const funnel = -L * 0.27;
  const sections: [number, number][] = [
    [-L * 0.47, funnel - 8],
    [funnel + 10, bridge - 8],
    [bridge + 10, L * 0.37],
  ];
  const tall = Math.round(4 + (L / 400) * 5);
  let top = 0;
  sections.forEach(([from, to], s) => {
    const bays = Math.floor((to - from) / bay);
    const start = from + (to - from - bays * bay) / 2;
    for (let i = 0; i < bays; i++) {
      const x = start + i * bay;
      const f = Math.max(0, (x + bay - L * 0.24) / (L * 0.26));
      const width = B * 0.95 * (1 - f ** 2.3 * 0.95);
      const rows = Math.max(2, Math.floor(width / BOX[2]));
      const level = tall * (0.55 + 0.45 * load) * (s === 2 ? 0.86 - f * 0.25 : 1);
      const h = Math.max(1, Math.round(level - noise(i, seed, s) * 2.2));
      top = Math.max(top, h);
      m.stacks(x, deck + 0.8, (-rows * BOX[2]) / 2, 1, rows, BOX, 1.7, t.boxes.map(rgb),
        (_, j) => Math.max(0, h - (noise(j, i, seed) > 0.86 ? 1 : 0) - (noise(Math.floor(j / 4), i + 9, seed + s) > 0.9 ? 2 : 0)), seed * 31 + i + s * 50);
      // Lashing bridges between the bays
      m.box(x + BOX[0] + 0.4, deck, (-rows * BOX[2]) / 2, 0.8, Math.max(3, h * 1.1), rows * BOX[2], rgb(t.steel));
    }
  });
  const house = deck + (tall + 3.5) * BOX[1];
  const white = rgb(t.superstructure);
  m.box(bridge - 6, deck, -B * 0.36, 12, house - deck, B * 0.72, white);
  for (let y = deck + 5; y < house - 5; y += 3.4)
    for (const x of [bridge - 6.15, bridge + 5.85])
      m.box(x, y, -B * 0.33, 0.3, 1.1, B * 0.66, rgb(t.window), t.windowGlow * (noise(y, x, seed) > 0.3 ? 0.8 : 0.1));
  m.box(bridge - 5, house, -B / 2, 11, 3.4, B, white);
  m.box(bridge - 5.2, house + 1.2, -B / 2 + 0.4, 11.4, 1.5, B - 0.8, rgb(t.window), t.windowGlow);
  m.beam([bridge, house + 3, 0], [bridge, house + 17, 0], 1, white);
  m.beam([bridge, house + 11, -5], [bridge, house + 11, 5], 0.6, white);
  m.box(funnel - 6, deck, -B * 0.22, 14, house - deck - 8, B * 0.44, white);
  m.box(funnel - 4, house - 8, -7, 10, 11, 14, rgb(t.funnel));
  m.beam([L * 0.455, deck, 0], [L * 0.455, deck + 17, 0], 0.9, white);
  const glows: V3[] = [[bridge, house + 18, 0], [L * 0.455, deck + 18, 0], [-L * 0.485, deck + 6, 0]];
  for (let x = -L * 0.44; x < L * 0.4; x += L * 0.12) glows.push([x, deck + 2.5, B / 2 + 0.6], [x, deck + 2.5, -B / 2 - 0.6]);
  return { mesh: m, height: house + 6, glows };
};

export const buildWorld = (berths: Berth[], cranes: CraneRecord[], yard: YardBlock[], reports: Report[], t: SceneTheme): World => {
  const land = new Mesh();
  const spots = spotsOf(berths);
  const span = berths.reduce((s, b) => s + b.length_meters, 0);
  const lamps: V3[] = [];
  const glows: V3[] = [];
  const beacons: V3[] = [];
  const far = 3200;
  const concrete = rgb(t.concrete);
  const asphalt = rgb(t.asphalt);
  const mark = rgb(t.marking);

  // Quay wall, apron and hinterland
  land.box(-far, -6, -1.2, far * 2, QUAY + 6, 1.2, rgb(t.wall), 0, 2 | 1);
  land.box(-far, QUAY - 1, -64, far * 2, 1, 63, concrete, 0, 1);
  land.box(-far, QUAY - 1, -2600, far * 2, 1, 2536, asphalt, 0, 1);
  land.box(-far, QUAY - 0.4, -1.6, far * 2, 0.9, 1.4, mark, 0, 3);
  for (let x = -span / 2 - 300; x < span / 2 + 300; x += 21) land.box(x, 0.5, 0, 2.6, QUAY - 1.4, 1.5, rgb(t.fender), 0, 31);
  for (const z of [-7, -37]) land.box(-span / 2 - 60, QUAY, z - 0.4, span + 120, 0.12, 0.8, rgb(t.steel), 0, 1);
  for (const z of [-46, -53, -60, -70, -78]) for (let x = -far / 2; x < far / 2; x += 26) land.box(x, QUAY + 0.02, z, 13, 0.06, 0.5, mark, 0, 1);

  berths.forEach((b, i) => {
    const { x0, x1 } = spots[i];
    for (let n = 0; n < b.bollards; n++) land.box(x0 + ((n + 0.5) * (x1 - x0)) / b.bollards - 0.9, QUAY, -3.6, 1.8, 1.9, 1.8, mark);
    land.box(x0 - 0.5, QUAY + 0.03, -62, 1, 0.06, 60, mark, 0, 1);
    const busy = b.status === 'IN_USE' && !!vesselAt(b);
    const here = cranes.filter((c) => c.assigned_berth_code === b.berth_code);
    here.forEach((c, k) => {
      const x = x0 + ((x1 - x0) * (k + 1)) / (here.length + 1);
      crane(land, x, !busy, t, isCraneReady(c));
      beacons.push([x, QUAY + 78, -12]);
      if (!busy) beacons.push([x, QUAY + 111, 8]);
      if (isCraneReady(c)) glows.push([x - 9, QUAY + 44, -6], [x + 9, QUAY + 44, -6]);
    });
  });
  // Cranes no berth is using stand at the end of the quay
  cranes
    .filter((c) => !spots.some((s) => s.code === c.assigned_berth_code))
    .forEach((c, k) => {
      const x = span / 2 + 55 + k * 48;
      crane(land, x, true, t, isCraneReady(c));
      beacons.push([x, QUAY + 78, -12]);
    });

  // Yard: one field of stacks for each block, as full as its record says
  const boxes = t.boxes.map(rgb);
  const wide = span / Math.max(1, yard.length);
  yard.forEach((b, i) => {
    const x = -span / 2 + i * wide + 12;
    const bays = Math.floor((wide - 24) / (BOX[0] + 0.5));
    for (let lane = 0; lane < 6; lane++) {
      const z = -118 - lane * 37;
      land.stacks(x, QUAY, z, bays, 9, BOX, 0.5, boxes, (p, q) => {
        const wave = noise(Math.floor(p / 3), Math.floor(q / 2) + lane * 9, i + 1);
        return Math.max(0, Math.min(5, Math.round((b.density_percent / 100) * 5 + (wave - 0.5) * 2.4)));
      }, i * 97 + lane * 13);
      if ((lane + i) % 2 === 0) {
        const c = rgb(t.crane);
        const cx = x + (wide - 24) * (0.2 + 0.6 * noise(i, lane));
        for (const zz of [z - 2.5, z + 27]) for (const xx of [cx - 5, cx + 5]) land.beam([xx, QUAY, zz], [xx, QUAY + 21, zz], 1.1, c);
        for (const xx of [cx - 5, cx + 5]) land.beam([xx, QUAY + 21, z - 2.5], [xx, QUAY + 21, z + 27], 1.5, c);
        land.box(cx - 4, QUAY + 19.5, z + 8, 8, 3, 6, rgb(t.house));
      }
    }
  });

  // Light masts, trucks, sheds and tanks give the port its scale
  for (let i = 0; i < 12; i++) {
    const x = -span / 2 - 40 + (i * (span + 80)) / 11;
    const z = i % 2 ? -88 : -225;
    land.beam([x, QUAY, z], [x, QUAY + 40, z], 0.9, rgb(t.steel));
    land.box(x - 4, QUAY + 39, z - 1.2, 8, 1.6, 2.4, rgb(t.lamp), t.lampGlow);
    lamps.push([x, QUAY + 38, z]);
    glows.push([x, QUAY + 40, z + 1]);
  }
  for (let i = 0; i < 26; i++) {
    const x = -span / 2 + noise(i, 4) * span;
    const z = [-49.5, -57, -74][i % 3];
    land.box(x, QUAY + 1.1, z - 1.3, 12.2, 2.7, 2.6, boxes[i % boxes.length]);
    land.box(x + 13, QUAY + 0.6, z - 1.3, 3.2, 3.2, 2.6, rgb(t.house));
    land.box(x, QUAY + 0.3, z - 1.1, 16, 0.8, 2.2, rgb(t.steel));
  }
  for (let i = 0; i < 22; i++) {
    const x = -1500 + i * 142 + noise(i) * 30;
    const h = 14 + noise(i, 2) * 14;
    const z = -480 - noise(i, 5) * 240;
    land.box(x, QUAY, z, 100, h, 70 + noise(i, 7) * 50, rgb(i % 3 ? t.shed : t.house));
    land.box(x, QUAY + h, z, 100, 1.2, 4, rgb(t.steel));
    if (t.windowGlow > 0) land.box(x + 8, QUAY + h * 0.45, z + 122, 84, 0, 0, rgb(t.window), 1);
  }
  for (let i = 0; i < 18; i++) land.cylinder(620 + (i % 6) * 88, -900 - Math.floor(i / 6) * 95, 34, QUAY, QUAY + 24, rgb(t.tank), rgb(t.tank));
  for (let i = 0; i < 90; i++) {
    const x = -2600 + noise(i, 1) * 5200;
    const z = -420 - noise(i, 2) * 1500;
    glows.push([x, QUAY + 14 + noise(i, 3) * 22, z]);
  }

  // Ships: at the berth when alongside, offshore while expected, further out while they wait for a berth
  const ships: ShipModel[] = [];
  const add = (name: string, report: Report | undefined, L: number, state: ShipModel['state'], x: number, z: number) =>
    ships.push({
      ...buildShip(L, report?.total_containers ?? 0, t, ships.length + 1),
      name, reportId: report?.id ?? null, state, x, z, length: L,
      yaw: state === 'expected' ? 0.1 : 0,
      anchored: state === 'waiting',
    });
  berths.forEach((b, i) => {
    const name = vesselAt(b);
    if (!name) return;
    const report = reports.find((r) => berthOf(r, [b]));
    const L = Math.min(report?.vessel_length ?? b.length_meters * 0.85, b.length_meters);
    const mid = (spots[i].x0 + spots[i].x1) / 2;
    const beam = Math.min(L * 0.152, 61.5);
    if (b.status === 'IN_USE') add(name, report, L, 'alongside', mid, beam / 2 + 3);
    else add(name, report, L, 'expected', mid + 20, 105);
  });
  reports
    .filter((r) => isOpen(r) && !berthOf(r, berths))
    .sort((a, b) => a.eta.localeCompare(b.eta))
    .slice(0, 4)
    .forEach((r, k) => add(r.vessel_name, r, r.vessel_length ?? 250, 'waiting', t.anchorage[k][0], t.anchorage[k][1]));

  return { land, spots, ships, lamps, glows, beacons, span };
};
