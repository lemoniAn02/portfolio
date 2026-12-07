import { clamp, ss } from '../lib/math.js';
import { stationById } from '../data/stations.js';

export const SEA_LEVEL = 1.4;
export const IMMERSION_DEPTH = 18;
export const RAFT_EYE_HEIGHT = 3.1;
export const RAFT_DEPARTURE = 0.793;
export const RAFT_LANDING = 0.838;
const APPROACH_EXTENSION = 240;
const SAILING_EXTENSION = 280;
export const OCEAN_EXTENSION = APPROACH_EXTENSION + SAILING_EXTENSION;
const OCEAN_START = 0.699;
const OCEAN_END = 0.85;
const diveStop = stationById.immersed.t;
const stop = (id) => stationById[id].t;
// Scroll input spent on each leg of the journey: [progress the leg ends at, input it costs].
// Legs are tuned to feel alike, so short stretches slow down and the open sea speeds up.
const LEGS = [
  [stop('about'), 0.12],
  [stop('awards'), 0.11],
  [stop('skills'), 0.11],
  [stop('roady'), 0.15],
  [stop('kings'), 0.17],
  [OCEAN_START, 0.06],
  [stop('immersed'), 0.14],
  [OCEAN_END, 0.15],
  [stop('noddsay'), 0.02],
  [stop('home'), 0.11],
  [1, 0.045],
];
const legProgress = [0];
const legInput = [0];
for (const [progress, cost] of LEGS) {
  legProgress.push(progress);
  legInput.push(legInput.at(-1) + cost);
}

function remap(value, from, to) {
  let i = 1;
  while (i < from.length - 1 && value > from[i]) i++;
  const span = from[i] - from[i - 1];
  return to[i - 1] + (span > 0 ? (value - from[i - 1]) / span : 0) * (to[i] - to[i - 1]);
}

export function oceanDistance(progress) {
  return (
    APPROACH_EXTENSION * ss(OCEAN_START, 0.786, progress) + SAILING_EXTENSION * ss(0.787, 0.845, progress)
  );
}

export function oceanProfile(progress) {
  return ss(OCEAN_START, 0.731, progress) * (1 - ss(0.823, OCEAN_END, progress));
}

export function landingProfile(progress) {
  return ss(0.808, 0.824, progress) * (1 - ss(0.848, 0.87, progress));
}

// The way down is drawn out; the way back up stays short so the camera surfaces before the raft leaves.
export function diveProfile(progress) {
  const distance = progress - diveStop;
  return 1 - (distance < 0 ? ss(0.006, 0.034, -distance) : ss(0.006, 0.023, distance));
}

// Peaks halfway down the plunge; zero at the bottom and on the way back up.
export function descentProfile(progress) {
  if (progress >= diveStop) return 0;
  const dive = diveProfile(progress);
  return 4 * dive * (1 - dive);
}

export function moveAlongJourney(progress, delta) {
  const input = remap(clamp(progress, 0, 1), legProgress, legInput) + delta;
  return remap(clamp(input, 0, legInput.at(-1)), legInput, legProgress);
}
