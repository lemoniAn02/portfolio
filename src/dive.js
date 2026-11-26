import { ss } from './math.js';
import { stationById } from './stations.js';

export const SEA_LEVEL = 1.4;
export const IMMERSION_DEPTH = 3.4;
export const RAFT_EYE_HEIGHT = 3.1;
export const RAFT_DEPARTURE = 0.793;
export const RAFT_LANDING = 0.838;
const diveStop = stationById.immersed.t;

export function oceanProfile(progress) {
  return ss(0.699, 0.731, progress) * (1 - ss(0.823, 0.85, progress));
}

export function landingProfile(progress) {
  return ss(0.808, 0.824, progress) * (1 - ss(0.848, 0.87, progress));
}

export function diveProfile(progress) {
  const distance = Math.abs(progress - diveStop);
  return 1 - ss(0.006, 0.023, distance);
}
