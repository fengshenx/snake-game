import { COLS } from '../core/constants.js';
import { cue, pickupSound, smashSound } from './sound.js';

const particles = [];
let paused = false;
let shakeUntil = 0;
let shakeEnabled = true;

const clamp = (v, pad) => Math.max(pad, Math.min(COLS - 1 - pad, v));
const colorOf = (value) =>
  typeof value === 'number' ? '#' + value.toString(16).padStart(6, '0') : value || '#fff5c2';
const names = { shield: '护盾', magnet: '磁铁', axe: '斧头', slow: '减速', double: '三倍得分' };
const gold = [0xffb000, 0xfffbd2, 0xffdf40];
const blue = [0x65eaff, 0xffffff, 0x43acff];

function push(item) {
  if (particles.length > 80) particles.shift();
  particles.push({ age: 0, delay: 0, ...item });
}

function ring(x, y, color, delay, size) {
  push({ kind: 'ring', x, y, color: colorOf(color), delay: delay || 0, life: 0.36, size: size || 2 });
}

function burst(x, y, colors = [0xff5734, 0xffdc45, 0xfffaca], delay = 0) {
  push({ kind: 'burst', x, y, colors: colors.map(colorOf), delay: delay || 0, life: 0.46 });
}

function label(x, y, text, detail, delay, score) {
  const pad = Math.max(2.4, text.length * 0.56, (detail || '').length * 0.39);
  const center = clamp(x, pad);
  const dir = y < 5 ? 1 : -1;
  push({
    kind: 'text',
    x: center,
    y,
    text: String(text),
    detail: detail ? String(detail) : '',
    color: score ? '#ffde48' : '#fff5c2',
    score: !!score,
    delay: delay || 0,
    life: score ? 1.05 : 0.9,
    dir,
  });
}

export const fx = {
  particles,
  slotBumps: {},
  pulseSlot(type, delay = 0) {
    this.slotBumps[type] = performance.now() + delay;
  },
  setRendererHooks(hooks) {
    if (hooks && typeof hooks.shake === 'function') shakeEnabled = true;
  },
  shake(ms) {
    if (shakeEnabled) shakeUntil = performance.now() + ms;
  },
  get shaking() {
    return performance.now() < shakeUntil;
  },
  pickups(items, head, combo, interval, compact = false) {
    const { x, y } = head;
    const pulled = items.filter((item) => item.x !== x || item.y !== y);
    const pullMs = pulled.length ? Math.min(interval, 215) : 0;
    const delay = pullMs || Math.min(75, interval / 2);
    const gain = items.reduce((n, item) => n + (item.gain || 0), 0);
    const golden = items.some((item) => item.type === 'golden');
    const buffs = items.filter((item) => names[item.type]);
    pickupSound(items, combo, pulled.length > 0, delay);
    if (!compact) {
      for (const item of items) {
        if (item.x !== x || item.y !== y) {
          push({
            kind: 'attract',
            x: item.x,
            y: item.y,
            tx: x,
            ty: y,
            type: item.type || 'fruit',
            life: (pullMs + 55) / 1000,
          });
        } else {
          push({
            kind: 'bite',
            x,
            y,
            type: item.type || 'fruit',
            life: Math.min(100, delay + 25) / 1000,
          });
        }
      }
      if (pulled.length) this.pulseSlot('magnet');
      for (const { type } of buffs) this.pulseSlot(type, delay);
    }
    if (pulled.length && !compact) ring(x, y, '#6cffff', delay, 2.4);
    if (!compact) burst(x, y, golden ? gold : gain ? undefined : blue, delay);
    if (!compact && (!pulled.length || golden))
      ring(x, y, golden ? '#ffe439' : '#fffbc0', delay, golden ? 3.3 : 2.1);
    const title = buffs.map((item) => names[item.type]).join(' · ');
    const incrementsCombo = gain || buffs.some((item) => item.type !== 'axe' && item.type !== 'magnet');
    const detail = incrementsCombo && combo > 1 ? '连击 ×' + combo : '';
    label(x, y, gain ? '+' + gain : title, gain && title ? title : detail, delay, gain);
  },
  smash(x, y) {
    smashSound();
    const hit = 0.092;
    push({ kind: 'smash', x, y, delay: hit, life: 0.52 });
    ring(x, y, '#ffda7c', hit, 3.1);
    burst(x, y, [0xc4966a, 0xfff6ac, 0xff991e, 0x836753], hit);
    label(x, y, '劈碎！', '', hit + 55, false);
  },
  burst,
  cue(name) {
    cue(name);
  },
  shockwave(x, y, color) {
    ring(x, y, color, 0, 5);
  },
  floatText(x, y, text, color, big) {
    if (text.startsWith('连击')) return;
    const gain = String(text).match(/\+\d+$/);
    if (gain) label(x, y, gain[0], String(text).slice(0, gain.index).trim(), 0, true);
    else label(x, y, text, '', 0, false);
  },
  pause(value) {
    paused = !!value;
  },
  clear() {
    particles.length = 0;
    paused = false;
  },
  update(dt) {
    if (paused) return;
    const sec = Math.min(0.1, dt / 1000);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      if (p.delay > 0) {
        p.delay -= sec;
        continue;
      }
      p.age += sec;
      if (p.age >= p.life) particles.splice(i, 1);
    }
  },
};
