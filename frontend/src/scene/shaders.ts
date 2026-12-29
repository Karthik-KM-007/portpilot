const HEAD = `#version 300 es
precision highp float;
uniform vec3 uSun, uSunLight, uSkyTop, uSkyLow, uGround, uLampLight, uEye;
uniform float uFog, uExposure, uSkyFall;
vec3 sky(vec3 d) {
  float h = clamp(d.y, 0., 1.);
  vec3 c = mix(uSkyLow, uSkyTop, 1. - exp(-h * uSkyFall));
  float s = max(dot(d, uSun), 0.);
  return c + uSunLight * (pow(s, 900.) * 5. + pow(s, 24.) * .16 + pow(s, 5.) * .05);
}
vec3 haze(vec3 c, vec3 p) {
  vec3 v = p - uEye;
  float d = length(v);
  return mix(c, sky(normalize(vec3(v.x, max(v.y, 0.) + d * .015, v.z))), 1. - exp(-pow(d * uFog, 1.7)));
}
vec3 film(vec3 x) {
  x *= uExposure;
  x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14);
  return pow(clamp(x, 0., 1.), vec3(1. / 2.2));
}`;

export const SOLID_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in float aGlow;
uniform mat4 uViewProj, uModel, uShadowMat;
out vec3 vPos, vNormal, vColor;
out vec4 vShadow;
out float vGlow;
void main() {
  vec4 p = uModel * vec4(aPos, 1.);
  vPos = p.xyz;
  vNormal = mat3(uModel) * aNormal;
  vColor = aColor;
  vGlow = aGlow;
  vShadow = uShadowMat * vec4(p.xyz + vNormal * .9, 1.);
  gl_Position = uViewProj * p;
}`;

export const SOLID_FS = `${HEAD}
precision highp sampler2DShadow;
in vec3 vPos, vNormal, vColor;
in vec4 vShadow;
in float vGlow;
uniform sampler2DShadow uShadow;
uniform vec3 uLamps[12];
uniform float uClip, uLinear;
out vec4 frag;
float shade() {
  vec3 s = vShadow.xyz * .5 + .5;
  if (any(lessThan(s, vec3(0.))) || any(greaterThan(s, vec3(1.)))) return 1.;
  float t = 0.;
  vec2 px = 1.3 / vec2(textureSize(uShadow, 0));
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) t += texture(uShadow, vec3(s.xy + vec2(x, y) * px, s.z - .0006));
  return t / 9.;
}
void main() {
  if (vPos.y < uClip) discard;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uEye - vPos);
  float direct = max(dot(n, uSun), 0.);
  if (direct > 0.) direct *= shade();
  vec3 light = uSunLight * direct + mix(uGround, mix(uSkyTop, uSkyLow, .35), n.y * .5 + .5);
  if (uLampLight.x > 0.) for (int i = 0; i < 12; i++) {
    vec3 l = uLamps[i] - vPos;
    float d2 = dot(l, l);
    light += uLampLight * (max(dot(n, l) / sqrt(d2), 0.) * .85 + .15) / (1. + d2 / 1500.);
  }
  vec3 h = normalize(uSun + v);
  vec3 c = vColor * light + uSunLight * pow(max(dot(n, h), 0.), 40.) * direct * .05 + vColor * vGlow;
  c = haze(c, vPos);
  frag = vec4(uLinear > .5 ? c : film(c), 1.);
}`;

export const DEPTH_VS = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uViewProj, uModel;
void main() { gl_Position = uViewProj * uModel * vec4(aPos, 1.); }`;
export const DEPTH_FS = `#version 300 es
precision mediump float;
void main() {}`;

export const SKY_VS = `#version 300 es
uniform vec3 uRight, uUp, uForward;
uniform vec2 uTan;
out vec3 vDir;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  vDir = uForward + uRight * p.x * uTan.x + uUp * p.y * uTan.y;
  gl_Position = vec4(p, .9999, 1.);
}`;
export const SKY_FS = `${HEAD}
in vec3 vDir;
uniform float uMirror, uLinear;
out vec4 frag;
void main() {
  vec3 d = normalize(vDir);
  if (uMirror > .5) d.y = -d.y;
  vec3 c = sky(d);
  float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  frag = vec4(uLinear > .5 ? c : film(c) + g / 180., 1.);
}`;

export const WATER_VS = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uViewProj;
out vec3 vPos;
void main() { vPos = aPos; gl_Position = uViewProj * vec4(aPos, 1.); }`;

/** Waves run with the live wind and stand taller with the live wave height */
export const WATER_FS = `${HEAD}
in vec3 vPos;
uniform sampler2D uReflection;
uniform vec2 uSize, uWind;
uniform vec3 uWater;
uniform float uTime, uChop;
out vec4 frag;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float field(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float swell(vec2 p) {
  vec2 across = vec2(-uWind.y, uWind.x);
  vec2 q = vec2(dot(p, uWind), dot(p, across) * .45);
  float h = 0., a = 1., s = .028;
  for (int i = 0; i < 5; i++) {
    h += a * field(q * s - vec2(uTime * (.35 + .22 * float(i)), float(i) * 7.3));
    q = mat2(.88, .47, -.47, .88) * q;
    a *= .52; s *= 2.15;
  }
  return h;
}
void main() {
  vec3 v = uEye - vPos;
  float d = length(v);
  v /= d;
  float e = 1.2 + d * .002;
  float h = swell(vPos.xz);
  vec2 slope = vec2(swell(vPos.xz + vec2(e, 0.)) - h, swell(vPos.xz + vec2(0., e)) - h) / e;
  float calm = 1. / (1. + d * .0007);
  vec3 n = normalize(vec3(-slope.x * uChop, 1., -slope.y * uChop));
  float facing = max(dot(v, normalize(mix(vec3(0, 1, 0), n, .8))), 0.);
  float fresnel = .03 + .97 * pow(1. - facing, 4.2);
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 off = vec2(n.x, n.z) * vec2(.045, .11) * calm;
  vec3 mirror = texture(uReflection, clamp(uv + off, .002, .998)).rgb * .5
    + texture(uReflection, clamp(uv + off * 2.1 + vec2(0., .004), .002, .998)).rgb * .3
    + texture(uReflection, clamp(uv + off * 3.4 - vec2(0., .006), .002, .998)).rgb * .2;
  vec3 half_ = normalize(uSun + v);
  float glint = pow(max(dot(n, half_), 0.), 260.) * 3.;
  vec3 body = uWater * (1. + max(slope.x + slope.y, 0.) * 2.) + uWater * uSunLight * .35;
  vec3 c = mix(body, mirror, fresnel) + uSunLight * glint;
  c = haze(c, vPos);
  float g = hash(gl_FragCoord.xy) - .5;
  frag = vec4(film(c) + g / 200., 1.);
}`;

export const GLOW_VS = `#version 300 es
layout(location=0) in vec4 aPos;
layout(location=1) in vec3 aColor;
uniform mat4 uViewProj, uModel;
uniform float uScale;
out vec3 vColor;
void main() {
  gl_Position = uViewProj * uModel * vec4(aPos.xyz, 1.);
  gl_PointSize = clamp(aPos.w * uScale / gl_Position.w, 1., 220.);
  vColor = aColor;
}`;
export const GLOW_FS = `#version 300 es
precision highp float;
in vec3 vColor;
uniform float uStrength;
out vec4 frag;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float f = max(1. - r, 0.);
  frag = vec4(vColor * uStrength * (pow(f, 3.) * .5 + pow(f, 14.) * 1.6), 0.);
}`;
