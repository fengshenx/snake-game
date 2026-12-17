import { COLS as N } from '../core/constants.js';
import { EnemyManager } from '../classic/enemies/index.js';
import { BlackSnake } from '../classic/enemies/black.js';
import { distance } from './combat.js';

// Target population between clears. Event scouts and frenzy reinforcements share the hard cap.
export function population(t) {
  const curve = [
    [0, 1],
    [60, 3],
    [120, 5],
    [180, 8],
    [300, 12],
    [420, 16],
    [600, 24],
  ];
  for (let i = 1; i < curve.length; i++) {
    const [a, m] = curve[i - 1],
      [b, n] = curve[i];
    if (t < b) return m + Math.floor(((t - a) * (n - m)) / (b - a));
  }
  return 24;
}
const types = {
  tiny: ['疾行蛇', 2, 1, 0x9c4fab],
  plated: ['铁甲蛇', 4, 3, 0x507da5],
  split: ['分裂蛇', 3, 1, 0x39b18d],
  bomb: ['爆裂蛇', 3, 1, 0xf74c1e],
  wisp: ['幻影蛇', 3, 1, 0x7350df],
  elite: ['精英蛇', 5, 4, 0xffaa16],
};
const directions = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
class Hunter extends BlackSnake {
  spawn(kind = 'tiny', source) {
    const g = this.scene;
    const [name, len, health, paint] = types[kind];
    for (let i = 0; i < 36; i++) {
      const dir = pick(directions);
      const along = Math.floor(Math.random() * N);
      const hx = source
        ? source.x + Math.floor(Math.random() * 7) - 3
        : dir.x
          ? dir.x === 1
            ? 0
            : N - 1
          : along;
      const hy = source
        ? source.y + Math.floor(Math.random() * 7) - 3
        : dir.y
          ? dir.y === 1
            ? 0
            : N - 1
          : along;
      const cells = Array.from({ length: len }, (_, j) => ({
        x: (hx - j * dir.x + N) % N,
        y: (hy - j * dir.y + N) % N,
      }));
      if (cells.some((p) => distance(p, g.snake[0]) < (source ? 3 : 5) || g.isOccupied(p.x, p.y)))
        continue;
      Object.assign(this.cfg, { name, len });
      Object.assign(this, {
        kind,
        paint,
        health,
        cells,
        dir,
        prevCells: cells.slice(),
        accum: 0,
        age: 0,
        immune: 0,
      });
      return true;
    }
    return false;
  }
  get phased() {
    return this.kind === 'wisp' && this.age % 3.6 < 1.7;
  }
  tick(sec) {
    this.age += sec;
    this.immune = Math.max(0, this.immune - sec);
  }
  stepMs() {
    return Math.max(135, 285 - this.scene.elapsed * 0.23) - (this.kind === 'tiny' ? 28 : 0);
  }
  chooseDir() {
    const g = this.scene,
      p = this.cells[0],
      h = g.snake[0];
    let best = -Infinity,
      dir = this.dir;
    for (const d of directions) {
      if (d.x === -this.dir.x && d.y === -this.dir.y) continue;
      const x = (p.x + d.x + N) % N,
        y = (p.y + d.y + N) % N;
      let v = Math.random() * 3 - g.wrapDist(x, y, h.x, h.y);
      if (!this.phased) {
        if (g.stones.some((c) => c.x === x && c.y === y)) v -= 100;
        if (g.snake.some((c, i) => i && c.x === x && c.y === y)) v -= 8;
      }
      if (g.enemies.isOccupiedAt(x, y)) v -= 5;
      if (v > best) {
        best = v;
        dir = d;
      }
    }
    return dir;
  }
  onPlayerBody() {
    if (!this.phased) this.hit();
  }
  onStone() {
    if (!this.phased) this.reset(0);
  }
  hit() {
    if (this.immune > 0 || this.phased) return;
    if (--this.health <= 0) return this.kill(true);
    this.immune = 0.32;
    this.scene.combat.effect('crush', this.cells[0], null, 1.1);
  }
  kill(score) {
    const g = this.scene,
      p = this.cells[0],
      h = g.enemies;
    this.reset(0);
    if (!score) return;
    const gain = g.comboScore(this.kind === 'elite' ? 180 : 35);
    g.onEnemyKill(p);
    g.stats();
    g.combat.effect('dust', p);
    if (g.elapsed >= h.textAt) {
      g.fx.floatText(p.x, p.y, this.cfg.name + ' +' + gain, '#ffe365');
      h.textAt = g.elapsed + 0.18;
      g.fx.cue('pop');
    }
    if (
      this.kind === 'elite' &&
      g.elapsed >= g.life.nextEliteChest &&
      g.life.roll(0.22 + 0.06 * g.rank('luck'))
    ) {
      g.life.drop(p);
      g.life.nextEliteChest = g.elapsed + 28;
    }
    if (this.kind === 'bomb') h.blasts.push({ ...p, ttl: 1.5, radius: g.elapsed >= 330 ? 3 : 2 });
    if (this.kind === 'split') h.children.push(p);
  }
}
export class Horde extends EnemyManager {
  constructor(g) {
    super(g);
    this.extras = Array.from({ length: 3 }, () => new Hunter(g));
    this.pack = Array.from({ length: 24 }, () => new Hunter(g));
    this.list.push(...this.extras, ...this.pack);
    this.blasts = [];
    this.children = [];
    this.next = 12;
    this.textAt = 0;
  }
  get count() {
    return this.list.reduce((n, e) => n + Number(e.alive), 0);
  }
  canSpawn(e) {
    return !(e instanceof Hunter) && this.count < population(this.scene.elapsed);
  }
  retreatOthers() {}
  reinforce(n, kind, source, temporary = false) {
    const t = this.scene.elapsed;
    const choices = ['tiny'];
    if (t >= 42) choices.push('plated');
    if (t >= 72) choices.push('split');
    if (t >= 95) choices.push('bomb');
    if (t >= 120) choices.push('wisp');
    if (t >= 150) choices.push('elite');
    if (t >= 240) choices.push('bomb', 'plated', 'wisp');
    if (t >= 420) choices.push('bomb', 'elite');
    let left = Math.min(n, 24 - this.count);
    for (const e of this.pack) {
      if (left <= 0) break;
      if (!e.alive && e.spawn(kind || pick(choices), source)) {
        e.temporary = temporary;
        left--;
      }
    }
  }
  tick(sec) {
    const g = this.scene;
    if (g.life.frozen) return;
    super.tick(sec);
    for (const p of this.children) this.reinforce(2, 'tiny', p);
    this.children.length = 0;
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      if ((b.ttl -= sec) > 0) continue;
      this.blasts.splice(i, 1);
      g.combat.effect('fire', b, null, b.radius + 0.5);
      g.fx.cue('rumble');
      if (distance(b, g.snake[0]) <= b.radius) g.life.hit('卷入爆裂蛇的爆炸');
      if (g.state !== 'playing') return;
    }
    if ((this.next -= sec) <= 0) {
      const n = population(g.elapsed);
      this.next = Math.max(0.95, 3.6 - g.elapsed / 160);
      this.reinforce(Math.min(Math.ceil(n / 4), n - this.count));
    }
  }
  move(dt) {
    if (this.scene.life.frozen) return;
    for (const e of this.list) {
      if (this.scene.state !== 'playing') break;
      if (e.alive) e.tickMove(dt);
    }
  }
  step() {
    for (const e of this.list) {
      if (this.scene.state !== 'playing') break;
      e.stepPlayerContact();
    }
  }
}
