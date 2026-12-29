import { Mesh, rgb, STRIDE, type V3 } from './mesh';
import { lookAt, MIRROR, multiply, ortho, perspective, place, project, type M4 } from './matrix';
import type { World } from './build';
import type { SceneTheme } from './themes';
import { DEPTH_FS, DEPTH_VS, GLOW_FS, GLOW_VS, SKY_FS, SKY_VS, SOLID_FS, SOLID_VS, WATER_FS, WATER_VS } from './shaders';

export interface View {
  /** Look-at point on the quay */
  x: number;
  y: number;
  z: number;
  distance: number;
  /** Degrees from square-on to the quay */
  turn: number;
  /** Degrees above the water */
  rise: number;
}

interface Part {
  vao: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
  count: number;
}
type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Program {
  program: WebGLProgram;
  u: Uniforms;
}

const SHADOW = 4096;
const still = place(0, 0, 0, 0);

/** Draws the harbour with WebGL 2. Knows nothing about React or the records. */
export class Harbour {
  wind: { from: number; speed: number; waves: number } = { from: 225, speed: 12, waves: 1 };
  view: View;
  goal: View;
  onFrame: ((toScreen: (p: V3) => { x: number; y: number; ahead: boolean }) => void) | null = null;

  private canvas: HTMLCanvasElement;
  private theme: SceneTheme;
  private gl: WebGL2RenderingContext;
  private p: Record<'solid' | 'depth' | 'sky' | 'water' | 'glow', Program>;
  private shadowTex: WebGLTexture;
  private shadowFb: WebGLFramebuffer;
  private mirrorTex: WebGLTexture;
  private mirrorFb: WebGLFramebuffer;
  private mirrorDepth: WebGLRenderbuffer;
  private water: Part;
  private empty: WebGLVertexArrayObject;
  private land: Part | null = null;
  private pick: Part | null = null;
  private ships: { part: Part; glow: Part; x: number; z: number; yaw: number; anchored: boolean; phase: number }[] = [];
  private glow: Part | null = null;
  private lamps = new Float32Array(36);
  private shadowMat: M4 = still;
  private shadowStale = true;
  private heading = -1;
  private last: M4 = still;
  private pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  private float: boolean;

  constructor(canvas: HTMLCanvasElement, theme: SceneTheme, view: View) {
    this.canvas = canvas;
    this.theme = theme;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.view = { ...view };
    this.goal = { ...view };
    this.float = !!gl.getExtension('EXT_color_buffer_float') && !!gl.getExtension('OES_texture_float_linear');
    this.p = {
      solid: this.link(SOLID_VS, SOLID_FS),
      depth: this.link(DEPTH_VS, DEPTH_FS),
      sky: this.link(SKY_VS, SKY_FS),
      water: this.link(WATER_VS, WATER_FS),
      glow: this.link(GLOW_VS, GLOW_FS),
    };
    this.empty = gl.createVertexArray()!;

    this.shadowTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowFb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);

    this.mirrorTex = gl.createTexture()!;
    this.mirrorFb = gl.createFramebuffer()!;
    this.mirrorDepth = gl.createRenderbuffer()!;

    const sea = new Mesh();
    sea.quad([-9000, 0, -0.5], [-9000, 0, 9000], [9000, 0, 9000], [9000, 0, -0.5], [0, 1, 0], [0, 0, 0]);
    this.water = this.upload(sea.data.subarray(0, sea.size));
  }

  private link(vs: string, fs: string): Program {
    const gl = this.gl;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader failed');
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Link failed');
    const u: Uniforms = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(program, i)!.name;
      u[name.replace('[0]', '')] = gl.getUniformLocation(program, name);
    }
    return { program, u };
  }

  private upload(data: Float32Array, layout: number[] = [3, 3, 3, 1]): Part {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    const buffer = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = layout.reduce((a, b) => a + b, 0);
    let offset = 0;
    layout.forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, offset * 4);
      offset += size;
    });
    gl.bindVertexArray(null);
    return { vao, buffer, count: data.length / stride };
  }

  private free(part: Part | null) {
    if (!part) return;
    this.gl.deleteVertexArray(part.vao);
    this.gl.deleteBuffer(part.buffer);
  }

  private sprites(points: V3[], size: number, colour: V3) {
    return points.flatMap((p) => [...p, size, ...colour]);
  }

  setWorld(world: World) {
    const mesh = (m: Mesh) => this.upload(m.data.subarray(0, m.count * STRIDE));
    this.free(this.land);
    this.free(this.glow);
    this.ships.forEach((s) => (this.free(s.part), this.free(s.glow)));
    this.land = mesh(world.land);
    world.lamps.slice(0, 12).forEach((l, i) => this.lamps.set(l, i * 3));
    const warm: V3 = [1, 0.62, 0.28];
    const red: V3 = [1, 0.12, 0.06];
    this.glow = this.upload(new Float32Array([...this.sprites(world.glows, 26, warm), ...this.sprites(world.beacons, 16, red)]), [4, 3]);
    this.ships = world.ships.map((s, i) => ({
      part: mesh(s.mesh),
      glow: this.upload(new Float32Array([...this.sprites(s.glows.slice(0, 3), 24, [1, 0.9, 0.75]), ...this.sprites(s.glows.slice(3), 11, warm)]), [4, 3]),
      x: s.x, z: s.z, yaw: s.yaw, anchored: s.anchored, phase: i * 1.9,
    }));
    this.shadowStale = true;
  }

  /** Marks the chosen berth with a line of light on the quay edge */
  setSelected(x0: number, x1: number, colour: string) {
    const m = new Mesh();
    const c = rgb(colour);
    m.box(x0 + 3, 7.1, -64, x1 - x0 - 6, 0.25, 1.4, c, 2.6, 31);
    m.box(x0 + 3, 7.1, -2.4, x1 - x0 - 6, 0.8, 2.2, c, 2.6, 31);
    for (const x of [x0 + 3, x1 - 4.4]) m.box(x, 7.1, -64, 1.4, 0.25, 62, c, 2.6, 31);
    m.box(x0 + 3, 1.2, 1.6, x1 - x0 - 6, 1.2, 0.5, c, 2.6, 31);
    this.free(this.pick);
    this.pick = this.upload(m.data.subarray(0, m.size));
  }

  setPointer(x: number, y: number) {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  private common(p: Program, eye: V3) {
    const gl = this.gl;
    const t = this.theme;
    gl.useProgram(p.program);
    const l = Math.hypot(...t.sun);
    gl.uniform3f(p.u.uSun, t.sun[0] / l, t.sun[1] / l, t.sun[2] / l);
    gl.uniform3fv(p.u.uSunLight, t.sunLight);
    gl.uniform3fv(p.u.uSkyTop, t.skyTop);
    gl.uniform3fv(p.u.uSkyLow, t.skyLow);
    gl.uniform3fv(p.u.uGround, t.ground);
    gl.uniform3fv(p.u.uLampLight, t.lampLight);
    gl.uniform3fv(p.u.uEye, eye);
    gl.uniform1f(p.u.uFog, t.fog);
    gl.uniform1f(p.u.uSkyFall, t.skyFall);
    gl.uniform1f(p.u.uExposure, t.exposure);
  }

  /** A ship at anchor lies with its bow to the wind. North is inland, up the page. */
  private yawOf(s: { yaw: number; anchored: boolean }) {
    return s.anchored ? Math.PI / 2 - (this.wind.from * Math.PI) / 180 : s.yaw;
  }

  private solids(p: Program, time: number) {
    const gl = this.gl;
    const draw = (part: Part, model: M4) => {
      gl.uniformMatrix4fv(p.u.uModel, false, model);
      gl.bindVertexArray(part.vao);
      gl.drawArrays(gl.TRIANGLES, 0, part.count);
    };
    if (this.land) draw(this.land, still);
    if (this.pick) draw(this.pick, still);
    for (const s of this.ships) draw(s.part, place(s.x, Math.sin(time * 0.5 + s.phase) * 0.35 * Math.min(2, this.wind.waves), s.z, this.yawOf(s)));
  }

  private shadows() {
    const gl = this.gl;
    const l = Math.hypot(...this.theme.sun);
    const s = this.theme.sun.map((v) => (v / l) * 1500) as V3;
    const { view } = lookAt([s[0], s[1], s[2] - 20], [0, 0, -20]);
    this.shadowMat = multiply(ortho(1150, 620, 100, 3200), view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.p.depth.program);
    gl.uniformMatrix4fv(this.p.depth.u.uViewProj, false, this.shadowMat);
    this.solids(this.p.depth, 0);
    this.shadowStale = false;
  }

  private resize() {
    const gl = this.gl;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * ratio));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * ratio));
    if (this.canvas.width === w && this.canvas.height === h && this.last !== still) return;
    this.canvas.width = w;
    this.canvas.height = h;
    const [mw, mh] = [w >> 1, h >> 1];
    gl.bindTexture(gl.TEXTURE_2D, this.mirrorTex);
    if (this.float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, mw, mh, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.mirrorDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, mw, mh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirrorFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.mirrorTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.mirrorDepth);
  }

  /** @param ease 0 to 1: how far the camera moves towards its goal in this frame */
  render(time: number, ease: number) {
    const gl = this.gl;
    const t = this.theme;
    this.resize();
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    if (this.heading !== this.wind.from) {
      this.heading = this.wind.from;
      this.shadowStale = true;
    }
    if (this.shadowStale) this.shadows();

    for (const k of Object.keys(this.view) as (keyof View)[]) this.view[k] += (this.goal[k] - this.view[k]) * ease;
    this.pointer.sx += (this.pointer.x - this.pointer.sx) * Math.min(1, ease * 1.5);
    this.pointer.sy += (this.pointer.y - this.pointer.sy) * Math.min(1, ease * 1.5);
    const v = this.view;
    const { width, height } = this.canvas;
    const aspect = width / height;
    const turn = ((v.turn + this.pointer.sx * 3 + Math.sin(time * 0.07) * 1.4) * Math.PI) / 180;
    const rise = ((v.rise - this.pointer.sy * 1.6) * Math.PI) / 180;
    // Narrow screens stand further back
    const distance = v.distance * Math.max(1, 1.5 / Math.max(aspect, 0.75));
    const target: V3 = [v.x, v.y, v.z];
    const eye: V3 = [
      v.x + Math.sin(turn) * Math.cos(rise) * distance,
      v.y + Math.sin(rise) * distance,
      v.z + Math.cos(turn) * Math.cos(rise) * distance,
    ];
    const { view, r, u, f } = lookAt(eye, target);
    const camera = multiply(perspective(t.fov, aspect, 20, 9000), view);
    const mirrored = multiply(camera, MIRROR);
    const tan = Math.tan((t.fov * Math.PI) / 360);
    this.last = camera;

    const pass = (mirror: boolean) => {
      const vp = mirror ? mirrored : camera;
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      const linear = mirror && this.float ? 1 : 0;
      const { sky, solid, glow } = this.p;
      this.common(sky, eye);
      gl.depthMask(false);
      gl.uniform3fv(sky.u.uRight, r);
      gl.uniform3fv(sky.u.uUp, u);
      gl.uniform3fv(sky.u.uForward, f);
      gl.uniform2f(sky.u.uTan, tan * aspect, tan);
      gl.uniform1f(sky.u.uMirror, mirror ? 1 : 0);
      gl.uniform1f(sky.u.uLinear, linear);
      gl.bindVertexArray(this.empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true);

      this.common(solid, eye);
      gl.uniformMatrix4fv(solid.u.uViewProj, false, vp);
      gl.uniformMatrix4fv(solid.u.uShadowMat, false, this.shadowMat);
      gl.uniform3fv(solid.u.uLamps, this.lamps);
      gl.uniform1f(solid.u.uClip, mirror ? 0 : -100);
      gl.uniform1f(solid.u.uLinear, linear);
      gl.uniform1i(solid.u.uShadow, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      this.solids(solid, time);

      if (!mirror) {
        const { water } = this.p;
        this.common(water, eye);
        gl.uniformMatrix4fv(water.u.uViewProj, false, vp);
        gl.uniform1i(water.u.uReflection, 0);
        gl.bindTexture(gl.TEXTURE_2D, this.mirrorTex);
        gl.uniform2f(water.u.uSize, width, height);
        const towards = ((this.wind.from + 180) * Math.PI) / 180;
        gl.uniform2f(water.u.uWind, Math.sin(towards), -Math.cos(towards));
        gl.uniform3fv(water.u.uWater, t.water);
        gl.uniform1f(water.u.uTime, time * (0.5 + Math.min(this.wind.speed, 40) / 30));
        gl.uniform1f(water.u.uChop, 1.1 + Math.min(this.wind.waves, 4) * 0.55);
        gl.bindVertexArray(this.water.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.water.count);
      }

      if (t.glow > 0 && this.glow) {
        gl.useProgram(glow.program);
        gl.uniformMatrix4fv(glow.u.uViewProj, false, vp);
        gl.uniform1f(glow.u.uScale, (mirror ? height / 2 : height) / (2 * tan));
        gl.uniform1f(glow.u.uStrength, t.glow * (mirror ? 2.4 : 1));
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        const draw = (part: Part, model: M4) => {
          gl.uniformMatrix4fv(glow.u.uModel, false, model);
          gl.bindVertexArray(part.vao);
          gl.drawArrays(gl.POINTS, 0, part.count);
        };
        draw(this.glow, still);
        for (const s of this.ships) draw(s.glow, place(s.x, 0, s.z, this.yawOf(s)));
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    };

    // The reflection must not be bound for reading while it is drawn
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirrorFb);
    gl.viewport(0, 0, width >> 1, height >> 1);
    pass(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    pass(false);

    const [cw, ch] = [this.canvas.clientWidth, this.canvas.clientHeight];
    this.onFrame?.((p) => {
      const s = project(this.last, p);
      return { x: (s.x * 0.5 + 0.5) * cw, y: (0.5 - s.y * 0.5) * ch, ahead: s.w > 0 };
    });
  }

  dispose() {
    [this.land, this.pick, this.glow, this.water].forEach((p) => this.free(p));
    this.ships.forEach((s) => (this.free(s.part), this.free(s.glow)));
  }
}
