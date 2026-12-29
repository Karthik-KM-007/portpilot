/** Triangles for the 3D harbour. Metres, y up. Each vertex: position, normal, colour, glow. */
export type V3 = [number, number, number];
export const STRIDE = 10;

export const rgb = (hex: string): V3 => {
  const n = parseInt(hex.slice(1), 16);
  // Lighting happens in linear light
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => (c / 255) ** 2.2) as V3;
};

/** Repeatable noise, so that the scene looks the same on every visit. */
export const noise = (a: number, b = 0, c = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export class Mesh {
  data = new Float32Array(1 << 16);
  size = 0;

  get count() {
    return this.size / STRIDE;
  }

  private vertex(p: V3, n: V3, c: V3, glow: number) {
    if (this.size + STRIDE > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data.set([...p, ...n, ...c, glow], this.size);
    this.size += STRIDE;
  }

  /** Corners in order round the face, normal given */
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, col: V3, glow = 0) {
    for (const p of [a, b, c, a, c, d]) this.vertex(p, n, col, glow);
  }

  /** From the low corner, with width, height and depth */
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: V3, glow = 0, faces = 63) {
    const X = x + w;
    const Y = y + h;
    const Z = z + d;
    if (faces & 1) this.quad([x, Y, z], [x, Y, Z], [X, Y, Z], [X, Y, z], [0, 1, 0], col, glow);
    if (faces & 2) this.quad([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z], [0, 0, 1], col, glow);
    if (faces & 4) this.quad([X, y, z], [x, y, z], [x, Y, z], [X, Y, z], [0, 0, -1], col, glow);
    if (faces & 8) this.quad([X, y, Z], [X, y, z], [X, Y, z], [X, Y, Z], [1, 0, 0], col, glow);
    if (faces & 16) this.quad([x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z], [-1, 0, 0], col, glow);
    if (faces & 32) this.quad([x, y, z], [X, y, z], [X, y, Z], [x, y, Z], [0, -1, 0], col, glow);
  }

  /** A square beam between any two points */
  beam(p: V3, q: V3, t: number, col: V3, glow = 0) {
    const dir = unit(sub(q, p));
    const side = unit(cross(dir, Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
    const up = cross(side, dir);
    const at = (o: V3, s: number, u: number): V3 => [
      o[0] + (side[0] * s + up[0] * u) * t * 0.5,
      o[1] + (side[1] * s + up[1] * u) * t * 0.5,
      o[2] + (side[2] * s + up[2] * u) * t * 0.5,
    ];
    const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
    this.quad(at(p, -1, 1), at(p, 1, 1), at(q, 1, 1), at(q, -1, 1), up, col, glow);
    this.quad(at(p, -1, -1), at(p, 1, -1), at(q, 1, -1), at(q, -1, -1), neg(up), col, glow);
    this.quad(at(p, 1, -1), at(p, 1, 1), at(q, 1, 1), at(q, 1, -1), side, col, glow);
    this.quad(at(p, -1, -1), at(p, -1, 1), at(q, -1, 1), at(q, -1, -1), neg(side), col, glow);
  }

  /** Walls between two outlines of the same number of [x, z] points, and a flat top */
  loft(low: [number, number][], high: [number, number][], y0: number, y1: number, wall: V3, top?: V3) {
    const n = low.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a: V3 = [low[i][0], y0, low[i][1]];
      const b: V3 = [low[j][0], y0, low[j][1]];
      const c: V3 = [high[j][0], y1, high[j][1]];
      const d: V3 = [high[i][0], y1, high[i][1]];
      this.quad(a, b, c, d, unit(cross(sub(d, a), sub(b, a))), wall);
    }
    if (top)
      for (let i = 1; i < n - 1; i++)
        for (const p of [high[0], high[i], high[i + 1]]) this.vertex([p[0], y1, p[1]], [0, 1, 0], top, 0);
  }

  cylinder(x: number, z: number, r: number, y0: number, y1: number, wall: V3, top: V3) {
    const ring = Array.from({ length: 28 }, (_, i): [number, number] => {
      const a = (i / 28) * Math.PI * 2;
      return [x + Math.cos(a) * r, z + Math.sin(a) * r];
    });
    this.loft(ring, ring, y0, y1, wall, top);
  }

  /**
   * Stacked containers. Only faces that can be seen are built, so a full yard stays light.
   * @param height containers in the stack at bay i, row j
   */
  stacks(
    x: number, y: number, z: number, bays: number, rows: number,
    size: V3, gap: number, colours: V3[], height: (i: number, j: number) => number, seed: number,
  ) {
    const [L, H, W] = size;
    const h = (i: number, j: number) => (i < 0 || j < 0 || i >= bays || j >= rows ? 0 : height(i, j));
    for (let i = 0; i < bays; i++)
      for (let j = 0; j < rows; j++) {
        const own = h(i, j);
        for (let k = 0; k < own; k++) {
          const faces =
            (k === own - 1 ? 1 : 0) |
            (h(i, j + 1) <= k ? 2 : 0) |
            (h(i, j - 1) <= k ? 4 : 0) |
            (gap > 1 || h(i + 1, j) <= k ? 8 : 0) |
            (gap > 1 || h(i - 1, j) <= k ? 16 : 0);
          if (!faces) continue;
          const c = colours[Math.floor(noise(i + seed, j * 3 + 1, k * 7 + seed) ** 1.25 * colours.length)];
          const shade = 0.82 + noise(j + seed, i, k) * 0.3;
          this.box(x + i * (L + gap), y + k * H, z + j * W, L, H - 0.12, W - 0.12, [c[0] * shade, c[1] * shade, c[2] * shade], 0, faces);
        }
      }
  }
}
