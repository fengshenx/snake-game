import { play, stopAll } from '../core/audio.js';

export function resetSound() {
  stopAll();
}

export function pickupSound(items, combo, pulled, delay) {
  const wait = Math.max(0, delay || 0);
  if (pulled) play('pickup_pull', wait);
  const has = (type) => items.some((item) => item.type === type);
  if (has('golden')) play('pickup_golden', wait);
  else if (has('fruit')) {
    const index = Math.min(Math.max(combo || 1, 1), 8);
    play('pickup_fruit_' + index, wait);
  }
  if (has('shield')) play('pickup_shield', wait);
  if (has('double')) play('pickup_double', wait);
  if (has('slow')) play('pickup_slow', wait);
  if (has('axe')) play('pickup_axe', wait);
  if (has('magnet')) play('pickup_magnet', wait);
}

export const IMPACT_MS = 92;

export function smashSound() {
  play('smash');
}

export function cue(name) {
  if (!name) return;
  play('cue_' + name);
}
