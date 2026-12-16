import { COLS as N } from '../core/constants.js';
import { key } from './combat.js';

const dirs = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
const wrap = (v) => (v + N) % N;
export function trialRules(seconds) {
  return {
    waves: Math.min(14, 2 + Math.floor(Math.max(0, seconds - 75) / 61)),
    warning: Math.max(0.9, 2.95 - seconds * 0.0044),
    width: seconds < 170 ? 7 : seconds < 260 ? 5 : seconds < 330 ? 4 : seconds < 440 ? 3 : 2,
    rest: Math.max(6, 42 - seconds * 0.078),
  };
}

export function inZone(p, z) {
  return !!z && wrap(p.x - z.x) < z.size && wrap(p.y - z.y) < z.size;
}

function zone(p, size) {
  return { x: wrap(p.x - Math.floor(size / 2)), y: wrap(p.y - Math.floor(size / 2)), size };
}

// Pick marked cells with an open route at announcement, then leave the marks
// fixed. Movement by enemies or the player can still close the chosen route.
function routes(g, warning) {
  const blocked = new Set([...g.snake, ...g.stones].map(key));
  for (const e of g.enemies.list) if (e.alive && !e.phased) for (const c of e.cells) blocked.add(key(c));
  const start = g.snake[0],
    queue = [{ ...start, depth: 0 }];
  const budget = Math.max(3, Math.min(13, Math.floor((warning * 1000 - 230) / g.interval)));
  for (const p of queue) {
    if (p.depth >= budget) break;
    for (const [dx, dy] of dirs) {
      const forced = g.dirQueue[p.depth];
      if (forced && (forced.x !== dx || forced.y !== dy)) continue;
      const q = { x: wrap(p.x + dx), y: wrap(p.y + dy), depth: p.depth + 1 };
      if (blocked.has(key(q))) continue;
      blocked.add(key(q));
      queue.push(q);
    }
  }
  return queue;
}
const pick = (pool) => pool[Math.floor(Math.random() * pool.length)];

export class Trial {
  constructor(game) {
    this.g = game;
    this.next = 75;
    this.left = 0;
    this.pulses = this.escaped = this.goldWins = this.misses = 0;
  }
  get active() {
    return this.left > 0;
  }
  get countdown() {
    return Math.max(0, this.next - this.g.elapsed);
  }
  get headZone() {
    const h = this.g.snake[0];
    if (inZone(h, this.gold)) return 'gold';
    if (inZone(h, this.blue)) return 'blue';
    return null;
  }
  begin() {
    this.rules = trialRules(this.g.elapsed);
    this.wave = 0;
    this.mark();
  }
  mark() {
    const g = this.g,
      { warning, width } = this.rules;
    this.wave++;
    this.left = this.duration = warning + g.hitStop / 1000;
    const paths = routes(g, warning);
    const far = paths.at(-1).depth;
    const fraction = g.elapsed < 300 ? 0.72 : 0.88;
    const d = Math.max(1, Math.floor(far * fraction));
    const center = pick(paths.filter((p) => p.depth === d)) || paths.at(-1);
    this.blue = zone(center, width);
    const size = width >= 4 ? 3 : width - 1;
    const choices = paths.filter(
      (p) =>
        p.depth >= far - 1 &&
        g.wrapDist(p.x, p.y, center.x, center.y) > width + size &&
        !inZone(p, this.blue),
    );
    this.gold = choices.length ? zone(pick(choices), size) : null;
    this.alerted = false;
    g.fx.cue('trial');
  }
  resolve() {
    const g = this.g,
      h = g.snake[0];
    this.pulses++;
    if (this.headZone === 'gold') {
      this.goldWins++;
      const score = Math.round(200 * this.wave * g.scoreMultiplier());
      g.score += score;
      g.stats();
      if (!g.frenzy) g.energy = Math.min(100, g.energy + 15);
      g.fx.floatText(h.x, h.y, '金印 +' + score);
      g.fx.cue('chest');
      g.combat.effect('crush', h, null, 2);
    } else if (this.headZone === 'blue') {
      this.escaped++;
      g.fx.cue('safe');
      g.combat.effect('heal', h, null, 2);
    } else {
      this.misses++;
      g.fx.cue('rumble');
      g.combat.effect('fire', h, null, 3);
      if (g.frenzy && !g.selfInvuln && !g.life.soul) {
        const spent = Math.min(2, g.frenzy.left);
        g.frenzy.left -= spent;
        g.fx.floatText(h.x, h.y, '狂热 −' + spent.toFixed(1) + 's');
      } else g.life.hit('未躲过神庙审判');
    }
    this.left = 0;
    if (this.wave < this.rules.waves && g.state === 'playing') this.mark();
    else this.next = g.elapsed + this.rules.rest;
  }
  tick(sec) {
    if (!this.active) {
      if (this.countdown === 0) this.begin();
      return;
    }
    this.left -= sec;
    if (this.left <= 0) this.resolve();
    else if (!this.alerted && this.left < 0.5) {
      this.alerted = true;
      this.g.fx.cue('warning');
    }
  }
}
