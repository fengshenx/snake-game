import { COLS } from '../core/constants.js';
import { cue, pickupSound, smashSound, IMPACT_MS } from './sound.js';

const layer = document.getElementById('fx');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const cell = 100 / COLS;
const clamp = (v, pad) => Math.max(pad, Math.min(COLS - 1 - pad, v));
const offset = (x, y) => `translate(${x}cqw,${y}cqw)`;

function sprite(x, y, name, frames, duration, delay = 0) {
  const el = document.createElement('i');
  el.className = name;
  el.style.left = (x + 0.5) * cell + '%';
  el.style.top = (y + 0.5) * cell + '%';
  layer.append(el);
  const animation = el.animate(frames, { duration, delay, fill: 'both', easing: 'linear' });
  animation.onfinish = animation.oncancel = () => el.remove();
  return el;
}

function ring(x, y, color, delay, size) {
  if (reduced.matches) return;
  const el = sprite(
    x,
    y,
    'pulse',
    [
      { scale: 0.45, opacity: 0 },
      { scale: 1, opacity: 1, offset: 0.13 },
      { scale: size, opacity: 0 },
    ],
    330,
    delay,
  );
  el.style.color = color;
}

function burst(x, y, colors = [0xff5734, 0xffdc45, 0xfffaca], delay = 0) {
  if (reduced.matches) return;
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + 0.12;
    const r = 5 + Math.random() * 3;
    const dx = r * Math.cos(a),
      dy = r * Math.sin(a);
    const el = sprite(
      x,
      y,
      i % 3 === 1 ? 'twinkle' : 'drop',
      [
        { transform: 'scale(0)', opacity: 0 },
        { transform: offset(dx * 0.55, dy * 0.55 - 0.6) + ' scale(1.15)', opacity: 1, offset: 0.22 },
        { transform: offset(dx, dy) + ' rotate(70deg)', opacity: 1, offset: 0.55 },
        { transform: offset(dx * 1.25, dy + 2.5) + ' rotate(135deg) scale(.15)', opacity: 0 },
      ],
      430 + i * 12,
      delay,
    );
    el.style.backgroundColor = '#' + colors[i % colors.length].toString(16).padStart(6, '0');
  }
}

// Alternate nearby numbers across lanes so a rapid chain stays readable.
function label(x, y, text, detail, delay, score) {
  const pad = Math.max(2.4, text.length * 0.56, detail.length * 0.39);
  const center = clamp(x, pad);
  const nearby = Array.from(layer.querySelectorAll('.callout'))
    .filter((el) => Math.abs(y - Number(el.dataset.y)) < 4)
    .map((el) => Number(el.dataset.x));
  const lanes = [center, ...nearby.flatMap((v) => [v - 3.9, v + 3.9])];
  const lane =
    lanes
      .sort((a, b) => Math.abs(a - center) - Math.abs(b - center))
      .find(
        (v) => v >= pad && v <= COLS - 1 - pad && nearby.every((other) => Math.abs(v - other) >= 3.8),
      ) ?? center;
  // Near the top boundary, pop down into the board.
  const dir = y < 5 ? 1 : -1;
  const move = (d, scale) => offset(0, d * dir) + ' scale(' + scale + ')';
  const frames = reduced.matches
    ? [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.76 }, { opacity: 0 }]
    : [
        { transform: move(2, 0.3), opacity: 0 },
        { transform: move(6.4, 1.17), opacity: 1, offset: 0.14 },
        { transform: move(8, 1), opacity: 1, offset: 0.27 },
        { transform: move(11, 1), opacity: 1, offset: 0.72 },
        { transform: move(15, 0.9), opacity: 0 },
      ];
  const tag = sprite(
    lane,
    reduced.matches ? y + dir * 2 : y,
    score ? 'callout gain' : 'callout',
    frames,
    score ? 1040 : 880,
    delay,
  );
  tag.dataset.x = lane;
  tag.dataset.y = y;
  tag.textContent = text;
  if (detail) {
    const caption = document.createElement('small');
    caption.textContent = detail;
    tag.append(caption);
  }
}

function attract({ x, y, type }, head, duration) {
  // Draw the wrapped copy at the other edge without flying through the board.
  const wrap = (n) => n - Math.round(n / COLS) * COLS;
  const dx = wrap(head.x - x),
    dy = wrap(head.y - y);
  const arc = (t, bend) => offset((dx * t - dy * bend) * cell, (dy * t + dx * bend) * cell);
  const frames = [
    { transform: 'scale(1)' },
    { transform: arc(-0.32, 0.32) + ' rotate(-16deg) scale(1.3)', offset: 0.34 },
    { transform: arc(0.56, 0.28) + ' rotate(18deg) scale(.96)', opacity: 1, offset: 0.74 },
    { transform: arc(1, 0) + ' rotate(45deg) scale(.12)', opacity: 0 },
  ];
  const draw = (u, v) => {
    sprite(
      u,
      v,
      'flux',
      [
        { transform: 'scale(.75)', opacity: 0 },
        { transform: arc(-0.24, 0.26) + ' scale(1.35)', opacity: 1, offset: 0.32 },
        { transform: arc(1, 0) + ' scale(.4)', opacity: 0.2 },
      ],
      duration + 55,
    );
    const angle = Math.atan2(dy, dx);
    const bolt = sprite(
      u,
      v,
      'arc',
      [
        { transform: 'scaleX(0)', opacity: 0 },
        { transform: 'scaleX(1)', opacity: 1, offset: 0.3 },
        { transform: 'scaleX(.25)', opacity: 0 },
      ],
      duration + 55,
    );
    bolt.style.width = Math.hypot(dx, dy) * cell + 'cqw';
    bolt.style.rotate = angle + 'rad';
    sprite(u, v, 'pickup flying ' + type, frames, duration);
  };
  draw(x, y);
  if (x + dx !== head.x || y + dy !== head.y) draw(head.x - dx, head.y - dy);
}

const gold = [0xffb000, 0xfffbd2, 0xffdf40];
const blue = [0x65eaff, 0xffffff, 0x43acff];
const names = { shield: '护盾', magnet: '磁铁', axe: '斧头', slow: '减速', double: '三倍得分' };
function pickups(items, head, combo, interval, compact = false) {
  const { x, y } = head;
  const pulled = items.filter((item) => item.x !== x || item.y !== y);
  const pullMs = pulled.length ? Math.min(interval, 215) : 0;
  const delay = pullMs || Math.min(75, interval / 2);
  const gain = items.reduce((n, item) => n + (item.gain || 0), 0);
  const golden = items.some((item) => item.type === 'golden');
  const buffs = items.filter((item) => names[item.type]);
  pickupSound(items, combo, pulled.length > 0, delay);
  if (!reduced.matches && !compact) {
    for (const item of items) {
      if (item.x !== x || item.y !== y) attract(item, head, pullMs);
      else
        sprite(
          x,
          y,
          'pickup bite ' + item.type,
          [{ scale: 1 }, { scale: 1.2, opacity: 1, offset: 0.45 }, { scale: 0.1, opacity: 0 }],
          Math.min(100, delay + 25),
        );
    }
    if (pulled.length) {
      ring(x, y, '#6cffff', delay, 2.4);
      document
        .querySelector('.slot[data-type=magnet]')
        .animate([{ scale: 1 }, { scale: 1.27 }, { scale: 1 }], 320);
    }
    for (const { type } of buffs) {
      document
        .querySelector(`.slot[data-type="${type}"]`)
        .animate([{ scale: 1 }, { scale: 1.4 }, { scale: 1 }], { duration: 380, delay });
    }
  }
  if (!compact) burst(x, y, golden ? gold : gain ? undefined : blue, delay);
  if (!compact && (!pulled.length || golden))
    ring(x, y, golden ? '#ffe439' : '#fffbc0', delay, golden ? 3.3 : 2.1);
  const title = buffs.map((item) => names[item.type]).join(' · ');
  const incrementsCombo = gain || buffs.some((item) => item.type !== 'axe' && item.type !== 'magnet');
  const detail = incrementsCombo && combo > 1 ? '连击 ×' + combo : '';
  label(x, y, gain ? '+' + gain : title, gain && title ? title : detail, delay, gain);
}

function smash(x, y) {
  smashSound();
  const hit = IMPACT_MS;
  if (!reduced.matches) {
    for (const side of [-1, 1]) {
      const half = sprite(
        x,
        y,
        'chip',
        [
          { transform: 'none' },
          {
            transform: offset(side * 4.7, -1.45) + ' rotate(' + side * 37 + 'deg) scale(1.45)',
            opacity: 1,
            offset: 0.36,
          },
          { transform: offset(side * 8.5, 5) + ' rotate(' + side * 110 + 'deg) scale(.45)', opacity: 0 },
        ],
        520,
        hit,
      );
      const rock = document.createElement('span');
      rock.className = 'pickup stone';
      half.append(rock);
      rock.style.clipPath =
        side < 0
          ? 'polygon(0 0,60% 0,44% 44%,53% 60%,30% 100%,0 100%)'
          : 'polygon(60% 0,100% 0,100% 100%,30% 100%,53% 60%,44% 44%)';
    }
    sprite(
      x,
      y,
      'slash',
      [
        { transform: 'rotate(-85deg) scale(.4)', opacity: 0 },
        { transform: 'rotate(10deg)', opacity: 1, offset: 0.38 },
        { transform: 'rotate(62deg) scale(1.2)', opacity: 0 },
      ],
      245,
    );
    sprite(
      x,
      y,
      'pickup axe swing',
      [
        { transform: offset(-4, -7) + ' rotate(-106deg)', opacity: 0.35 },
        { transform: offset(-2.5, -1.7) + ' rotate(48deg)', offset: hit / 300, opacity: 1 },
        { transform: offset(-3, -2.4) + ' rotate(26deg)', offset: 0.59, opacity: 1 },
        { transform: offset(-4, -3.3) + ' rotate(10deg) scale(.65)', opacity: 0 },
      ],
      300,
    );
    sprite(
      x,
      y,
      'impact',
      [{ scale: 0 }, { scale: 1, offset: 0.18 }, { scale: 0.3, opacity: 0 }],
      205,
      hit,
    );
    ring(x, y, '#ffda7c', hit, 3.1);
    burst(x, y, [0xc4966a, 0xfff6ac, 0xff991e, 0x836753], hit);
  }
  label(x, y, '劈碎！', '', hit + 55, false);
}

export const fx = {
  pickups,
  smash,
  burst,
  cue,
  shockwave(x, y, color) {
    ring(x, y, color, 0, 5);
  },
  floatText(x, y, text) {
    if (text.startsWith('连击')) return; // Enemy combos already appear on the HUD.
    const gain = text.match(/\+\d+$/);
    if (gain) label(x, y, gain[0], text.slice(0, gain.index).trim(), 0, true);
    else label(x, y, text, '', 0, false);
  },
  pause(paused) {
    for (const animation of layer.getAnimations({ subtree: true })) {
      if (paused) animation.pause();
      else animation.play();
    }
  },
  clear() {
    for (const animation of layer.getAnimations({ subtree: true })) animation.cancel();
    layer.replaceChildren();
  },
};
