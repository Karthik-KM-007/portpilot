import type { V3 } from './mesh';

export interface SceneTheme {
  crane: string; craneIdle: string; steel: string; house: string; window: string; windowGlow: number;
  boxes: string[]; hulls: string[]; boot: string; deck: string; superstructure: string; funnel: string;
  concrete: string; asphalt: string; marking: string; wall: string; fender: string;
  lamp: string; lampGlow: number; shed: string; tank: string;
  /** Towards the sun or moon */
  sun: V3;
  sunLight: V3;
  skyTop: V3; skyLow: V3; ground: V3; water: V3;
  lampLight: V3;
  fog: number;
  glow: number;
  exposure: number;
  fov: number;
  /** Where ships wait at anchor: x along the quay, z out from it */
  anchorage: [number, number][];
  /** How quickly the sky darkens above the horizon */
  skyFall: number;
}

/** After sunset, with the floodlights on */
export const AFTER_DARK: SceneTheme = {
  crane: '#e8a33a', craneIdle: '#6d6a60', steel: '#3b4240', house: '#cfd2c6', window: '#ffd595', windowGlow: 2.2,
  boxes: ['#1c5f5e', '#1c5f5e', '#a8492a', '#7a2c28', '#cdbf9f', '#2d4a50', '#a8492a', '#7f8a86', '#c0852d'],
  hulls: ['#1d2a2b', '#20403c', '#3a1f1e'], boot: '#7a2a20', deck: '#5b3a30', superstructure: '#e6e4d8', funnel: '#c8792a',
  concrete: '#77756b', asphalt: '#4a4d49', marking: '#c9bf9d', wall: '#4d5450', fender: '#15191a',
  lamp: '#ffe2ae', lampGlow: 5, shed: '#59625f', tank: '#8b918b',
  sun: [-0.55, 0.42, 0.5], sunLight: [0.3, 0.42, 0.46],
  skyTop: [0.005, 0.034, 0.038], skyLow: [0.115, 0.07, 0.048], ground: [0.045, 0.055, 0.05], water: [0.002, 0.018, 0.019],
  lampLight: [5.4, 3.1, 1.35],
  fog: 0.00036, glow: 1, exposure: 1.25, fov: 30,
  anchorage: [[-655, 190], [700, 300], [-1150, 560], [1150, 620]], skyFall: 15,
};

