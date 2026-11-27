import { clamp, ss } from './math.js';
import { stationById } from './stations.js';

export const SEA_LEVEL = 1.4;
export const IMMERSION_DEPTH = 3.4;
export const RAFT_EYE_HEIGHT = 3.1;
export const RAFT_DEPARTURE = 0.793;
export const RAFT_LANDING = 0.838;
const APPROACH_EXTENSION = 95;
const SAILING_EXTENSION = 425;
export const OCEAN_EXTENSION = APPROACH_EXTENSION + SAILING_EXTENSION;
const OCEAN_START = 0.699;
const OCEAN_END = 0.85;
const OCEAN_SCROLL_RATE = 0.36;
const diveStop = stationById.immersed.t;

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

export function diveProfile(progress) {
  const distance = Math.abs(progress - diveStop);
  return 1 - ss(0.006, 0.023, distance);
}

export function moveAlongJourney(progress, delta) {
  const oceanInputLength = (OCEAN_END - OCEAN_START) / OCEAN_SCROLL_RATE;
  const oceanInputEnd = OCEAN_START + oceanInputLength;
  const oceanExtraInput = oceanInputEnd - OCEAN_END;
  let input = progress;
  if (progress >= OCEAN_END) input += oceanExtraInput;
  else if (progress > OCEAN_START) input = OCEAN_START + (progress - OCEAN_START) / OCEAN_SCROLL_RATE;
  input += delta;
  if (input >= oceanInputEnd) return clamp(input - oceanExtraInput, 0, 1);
  if (input > OCEAN_START) return OCEAN_START + (input - OCEAN_START) * OCEAN_SCROLL_RATE;
  return clamp(input, 0, 1);
}
