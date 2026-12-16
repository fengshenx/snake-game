import { COLS as N } from '../core/constants.js';

export const key = (p) => p.y * N + p.x;
const wrap = (n) => (n + N) % N;
const at = (p, x, y) => ({ x: wrap(p.x + x), y: wrap(p.y + y) });
const directions = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const delta = (a, b) => Math.min(Math.abs(a - b), N - Math.abs(a - b));
export const distance = (a, b) => Math.max(delta(a.x, b.x), delta(a.y, b.y));

// The largest connected open region on the torus is outside the loop.
export function enclosed(trail) {
  const seen = new Set(trail.keys()),
    regions = [];
  for (let i = 0; i < N * N; i++) {
    if (seen.has(i)) continue;
    const region = [{ x: i % N, y: Math.floor(i / N) }];
    seen.add(i);
    for (const p of region)
      for (const [x, y] of directions) {
        const next = at(p, x, y);
        if (seen.has(key(next))) continue;
        seen.add(key(next));
        region.push(next);
      }
    regions.push(region);
  }
  return regions
    .sort((a, b) => b.length - a.length)
    .slice(1)
    .flat();
}

export class Combat {
  constructor(game) {
    this.g = game;
    this.trail = new Map();
    this.effects = [];
    this.steps = 0;
    this.collected = 0;
    this.fruit = 0;
    this.broken = 0;
    this.quakeCount = 0;
    this.begin();
  }
  begin() {
    // All children of a hit share a finite per-step budget, including fusions.
    this.hits = 0;
    this.bolts = 0;
    this.earned = 0;
    this.pending = [];
  }
  effect(type, from, to, r = 1) {
    if (this.effects.length < 64) this.effects.push({ type, from, to, r, age: 0 });
  }
  burn(p) {
    const g = this.g;
    this.trail.set(key(p), { ...p, ttl: 2 + g.rank('fire') + 2 * Math.max(0, g.rank('cage') - 1) });
  }
  cross(p, len, fire) {
    for (const [dx, dy] of directions) {
      this.effect(fire ? 'flame' : 'shard', p, at(p, len * dx, len * dy));
      for (let i = 1; i <= len; i++) {
        const q = at(p, i * dx, i * dy);
        if (fire) this.burn(q);
        this.area(q, 0, fire ? 'fire' : 'crush');
      }
    }
  }
  targets() {
    const g = this.g;
    return [...g.stones, ...g.enemies.list.filter((e) => e.alive && !e.phased).map((e) => e.cells[0])];
  }
  strike(origin, jumps = 1, fromBody = false) {
    const g = this.g;
    let sources = fromBody ? g.snake : [origin];
    for (let i = 0; i < jumps && this.bolts < 12; i++) {
      let to,
        from,
        min = i ? 5 : 6 + g.rank('volt');
      const targets = this.targets();
      for (const start of sources)
        for (const target of targets) {
          const d = distance(start, target);
          if (d <= min) {
            min = d;
            to = target;
            from = start;
          }
        }
      if (!to) break;
      this.bolts++;
      this.effect('bolt', from, to);
      this.area(to, 0, 'volt');
      if (g.rank('plasma')) {
        this.area(to, 1, 'fire');
        for (const [x, y] of directions) this.burn(at(to, x, y));
      }
      sources = [to];
    }
  }
  discharge(p) {
    const g = this.g;
    this.strike(p, 1 + (g.rank('chain') ? 1 + g.rank('chain') : 0), !!g.rank('conductor'));
    for (let i = 1; i < g.rank('conductor'); i++) this.strike(p, 1, true);
  }
  area(p, r, type) {
    const g = this.g;
    if (this.hits >= 16) return;
    if (r) this.effect(type, p, null, r);
    for (let i = g.stones.length - 1; i >= 0 && this.hits < 16; i--) {
      const st = g.stones[i];
      if (distance(st, p) > r) continue;
      g.stones.splice(i, 1);
      this.break(st, type);
    }
    for (const e of g.enemies.list) {
      if (e.alive && !e.phased && e.cells.some((c) => distance(c, p) <= r) && this.hits < 16) {
        this.hits++;
        if (e.hit) e.hit();
        else e.kill(true);
      }
    }
  }
  break(st, type) {
    const g = this.g;
    this.hits++;
    this.broken++;
    this.pending.push({ st, type });
    this.effect('dust', st);
    const bonus = st.nest ? 300 : 10 + 10 * g.rank('vein');
    this.earned += Math.round(bonus * g.scoreMultiplier() * (g.effects.double ? 3 : 1));
    g.charge(0.5, 6);
    if (g.frenzy) g.frenzy.rocks++;
    if (st.nest) {
      g.scatter(8);
      if (!g.golden) g.spawnGolden();
    }
    if (
      (type === 'mill' || (g.rank('mint') && this.broken % (3 - g.rank('mint')) === 0)) &&
      g.foods.length < 36
    ) {
      const drop =
        type === 'axe'
          ? directions.map(([x, y]) => at(st, x, y)).find((p) => !g.isOccupied(p.x, p.y))
          : st;
      if (drop && !g.isOccupied(drop.x, drop.y)) g.foods.push({ x: drop.x, y: drop.y });
    }
  }
  finish() {
    const g = this.g;
    // Iterative queue prevents recursive thunder / stone / fire chains.
    for (const { st, type } of this.pending) {
      if (this.hits >= 16) break;
      if (type === 'volt' && g.rank('overload')) this.area(st, g.rank('overload'), 'volt');
      if (type === 'axe' && g.rank('hammer')) this.strike(st, 3);
      if (type === 'fire' && g.rank('spread')) this.cross(st, g.rank('spread'), true);
      if (g.rank('lava')) this.cross(st, 2, true);
      if (g.rank('shard')) this.cross(st, 1 + g.rank('shard'), false);
      if (g.rank('quake') && ++this.quakeCount % 3 === 0) this.area(st, 2 + g.rank('quake'), 'crush');
    }
    if (this.earned) {
      g.score += this.earned;
      g.stats();
      const { st } = this.pending[0];
      g.fx.floatText(st.x, st.y, '碎石 ×' + this.pending.length + ' +' + this.earned);
    }
    if (this.bolts) g.fx.cue('bolt');
    else if (this.earned && this.pending[0].type !== 'axe') g.fx.cue('rumble');
  }

  pickups(items, head) {
    const g = this.g;
    const fruits = items.filter((item) => item.gain);
    for (let i = 0; i < fruits.length; i++) {
      if (g.rank('volt')) this.discharge(head);
      if (g.rank('sun')) this.cross(head, 1 + g.rank('sun'), true);
      if (g.rank('gold') && ++this.fruit >= 8 - g.rank('gold') && !g.golden) {
        g.spawnGolden();
        this.fruit = 0;
      }
    }
    for (const item of items) {
      if (item.type === 'golden') g.life.recover(g.rank('aid'));
      if (item.type === 'axe') g.charges = 6;
      if (g.rank('pulse') && ++this.collected % 5 === 0) this.area(head, 2 + g.rank('pulse'), 'pull');
      if (distance(item, head) === 0) continue;
      if (g.rank('storm')) this.strike(item);
      if (g.rank('vortex')) {
        for (const p of this.trail.values()) if (distance(p, head) <= 3) this.area(p, 1, 'fire');
      }
    }
  }
  get collapsing() {
    const n = this.g.rank('gravity');
    return n && (this.steps + 1) % (17 - 2 * n) === 0;
  }
  get radius() {
    const g = this.g;
    if (!g.rank('pull')) return 0;
    return g.raging('pull') ? 7 : 1 + g.rank('pull') + (this.collapsing ? 3 : 0);
  }
  extend(cells, head) {
    const g = this.g,
      r = this.radius;
    if (!r) return;
    // Inspect only live items rather than expanding one square per body segment.
    for (const item of [...g.foods, g.powerup, g.gear, g.golden]) {
      if (
        item &&
        (distance(item, head) <= r ||
          (g.rank('coil') && g.snake.some((p) => distance(p, item) <= g.rank('coil'))))
      )
        cells.push(item);
    }
  }
  move() {
    const g = this.g,
      head = g.snake[0];
    if (g.life.retaliate) {
      g.life.retaliate = false;
      this.strike(head, 6, true);
    }
    if (g.life.counter) {
      if (g.core === 'volt') this.discharge(head);
      else this.area(head, g.core === 'pull' ? 3 : 2, g.core);
    }
    if (g.rank('fire')) {
      const crossed = this.trail.has(key(head));
      this.burn(g.prevSnake[0]);
      if (crossed && g.rank('ignite')) this.area(head, 2 + g.rank('ignite'), 'fire');
      if (
        g.rank('cage') &&
        this.trail.size >= 7 &&
        directions.some(([x, y]) => {
          const p = at(head, x, y);
          return key(p) !== key(g.prevSnake[0]) && this.trail.has(key(p));
        })
      ) {
        this.burn(head);
        for (const p of enclosed(this.trail)) {
          this.burn(p);
          this.area(p, 0, 'fire');
        }
      }
      for (const target of this.targets())
        if (
          directions.some(([x, y]) => this.trail.has(key(at(target, x, y)))) ||
          this.trail.has(key(target))
        )
          this.area(target, 0, 'fire');
    }
    if (g.rank('mill')) {
      const st = g.stones.find((s) => distance(s, head) <= this.radius);
      if (st) {
        this.effect('pull', st, head);
        this.area(st, 0, 'mill');
      }
    }
    if (this.collapsing) this.area(head, 3, 'pull');
    this.steps++;
    if (g.rank('battery') && this.steps % (12 - 2 * g.rank('battery')) === 0) this.discharge(head);
    if (g.raging('volt') && this.steps % 2 === 0) this.strike(head, 4, true);
    if (g.raging('fire')) this.area(head, 2, 'fire');
    if (g.raging('crush')) this.area(head, 3, 'crush');
    if (g.raging('pull') && this.steps % 3 === 0) this.area(head, 4, 'pull');
    this.finish();
  }
  tick(sec) {
    for (const [k, p] of this.trail) if ((p.ttl -= sec) <= 0) this.trail.delete(k);
    for (let i = this.effects.length - 1; i >= 0; i--)
      if ((this.effects[i].age += sec) > 0.38) this.effects.splice(i, 1);
  }
}
