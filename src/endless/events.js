import { COLS } from '../core/constants.js';
import { distance } from './combat.js';
export const events = {
  harvest: ['苹果丰收', '苹果大量出现'],
  shower: ['落石危机', '避开预警位置'],
  swarm: ['蛇群入侵', '击退三条敌蛇'],
  nest: ['黄金宝巢', '撞碎金巢获得奖励'],
  fault: ['神庙震荡', '碎岩即将封路'],
  treasure: ['宝藏时间', '全场得分翻倍'],
};
export class Director {
  constructor(game) {
    this.g = game;
    this.next = 23;
    this.bag = [];
    this.timer = 0;
    this.warnings = [];
    this.rocks = 4;
  }
  start(id) {
    const g = this.g;
    this.id = id;
    this.timer = 12;
    this.dropIn = 2;
    g.fx.cue('event');
    if (id === 'harvest') g.scatter(14);
    if (id === 'swarm') for (const e of g.enemies.extras) if (g.enemies.count < 24) e.spawn();
    if (id === 'treasure' && !g.golden) g.spawnGolden();
    if (id === 'nest') {
      const p = g.pickFreeSpot();
      if (p) g.stones.push({ ...p, nest: true, ttl: this.timer });
    }
    if (id === 'fault' || id === 'shower') {
      const start = g.pickFreeSpot();
      if (!start) return;
      for (let i = 0; i < 10; i++) {
        const p = id === 'fault' ? { x: (start.x + i) % COLS, y: start.y } : g.pickFreeSpot();
        if (p && !g.isOccupied(p.x, p.y) && !this.warnings.some((w) => distance(p, w) === 0))
          this.warnings.push(p);
      }
    }
  }
  tick(sec) {
    const g = this.g;
    // Keep the announced escape route clear of new rock spawns.
    if (g.trial.active) return;
    this.rocks -= sec;
    if (this.rocks <= 0) {
      this.rocks = Math.max(1.5, 4 - g.elapsed / 120);
      const target = Math.min(29, 12 + Math.floor(g.elapsed / 25) + (g.rank('vein') ? 7 : 0));
      for (let i = 0; i < 3 && g.stones.length < target; i++) {
        const p = g.pickFreeSpot();
        if (p && distance(p, g.snake[0]) > 4) g.stones.push({ ...p, ttl: 45 });
      }
    }
    if (!this.id) {
      this.next -= sec;
      if (this.next <= 0 && g.trial.countdown > 12) {
        if (!this.bag.length) this.bag = Object.keys(events);
        this.start(this.bag.splice(Math.floor(Math.random() * this.bag.length), 1)[0]);
      }
      return;
    }
    this.timer -= sec;
    if (this.warnings.length && (this.dropIn -= sec) <= 0) {
      for (const p of this.warnings)
        if (!g.isOccupied(p.x, p.y) && distance(p, g.snake[0]) > 1)
          g.stones.push({ ...p, ttl: this.id === 'fault' ? this.timer : 35 });
      this.warnings = [];
      g.fx.cue('rumble');
    }
    if (this.timer <= 0 || (this.id === 'nest' && !g.stones.some((p) => p.nest))) {
      if (this.id === 'swarm') for (const e of g.enemies.extras) e.reset(0);
      this.id = null;
      this.next = Math.max(12, 25 - g.elapsed / 50);
    }
  }
}
