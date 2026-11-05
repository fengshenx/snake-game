import { BlackSnake } from './black.js';
import { GoldSnake } from './gold.js';
import { RedSnake } from './red.js';

// 敌蛇调度：三蛇互斥（同场至多一条），优先级 红 > 金 > 黑——高级蛇可顶掉低级蛇，
// 低级蛇在高级蛇在场时暂停刷新计时
export class EnemyManager {
  constructor(scene) {
    this.scene = scene;
    this.black = new BlackSnake(scene);
    this.gold = new GoldSnake(scene);
    this.red = new RedSnake(scene);
    this.list = [this.black, this.gold, this.red];
  }

  makeVisuals() {
    for (const s of this.list) s.makeVisuals();
  }

  reset() {
    this.black.reset(0);
    this.gold.reset(25 + Math.random() * 15);
    this.red.reset(45 + Math.random() * 20);
    this.black.spawn();
  }

  isOccupiedAt(x, y) {
    return this.list.some(s => s.alive && s.cells.some(c => c.x === x && c.y === y));
  }

  // 玩家步进后的接触判定
  step() {
    for (const s of this.list) s.stepPlayerContact();
  }

  tick(sec) {
    for (const s of this.list) {
      if (s.alive) {
        s.tick(sec);
        continue;
      }
      if (!this.canSpawn(s)) continue;
      s.timer -= sec;
      if (s.timer <= 0 && s.spawn()) this.retreatOthers(s);
    }
  }

  canSpawn(snake) {
    return !this.list.some(o => o !== snake && o.alive && o.cfg.priority > snake.cfg.priority);
  }

  retreatOthers(spawned) {
    for (const s of this.list) {
      if (s !== spawned && s.alive) s.retreat();
    }
  }

  move(dt) {
    for (const s of this.list) s.tickMove(dt);
  }

  clearAccum() {
    for (const s of this.list) s.accum = 0;
  }

  render(playing) {
    for (const s of this.list) s.render(playing);
  }
}
