import * as C from '../../core/constants.js';
import { beep } from '../../core/audio.js';
import { EnemySnake } from './base.js';

// 红色抢食蛇：不直接杀人，抢你的果子——吃一个长一节、击杀分 +50（上限 12 节）
// 每 4s 蓄力（1s 红闪预警）冲刺 4 格扑向最近果子（偏爱金苹果）；碰撞同黑/金：撞头比长度、撞身自杀给分
// 斧头两斧死：削 3 节+打断冲刺+眩晕，≤3 节则杀（削节会扣回击杀分）
export class RedSnake extends EnemySnake {
  constructor(scene) {
    super(scene, {
      name: '红色抢食蛇', len: C.RED_LEN, score: C.RED_SCORE,
      respawnMin: C.RED_RESPAWN_MIN, respawnMax: C.RED_RESPAWN_MAX, retryDelay: 5,
      minDist: C.RED_MIN_DIST, priority: 2,
      spawnText: '红色抢食蛇出现！', spawnColor: '#e63b2e',
      killText: '击杀红蛇', retreatText: '红蛇溜走了！', scoreColor: '#e63b2e',
      textures: ['snake_head_red', 'snake_body_red', 'snake_tail_red'],
      depthHead: 2.9, depthBody: 2.3,
      burstColors: [0xe63b2e, 0xff7a5c, 0xffffff],
    });
  }

  onSpawn() {
    this.stun = 0;
    this.dashCooldown = C.RED_DASH_INTERVAL_S;
    this.dashWarn = 0;
    this.dashDir = null;
    this.dashLeft = 0;
    this.scoreValue = C.RED_SCORE;
    super.onSpawn();
  }

  syncScore() {
    this.scoreValue = C.RED_SCORE + Math.max(0, this.cells.length - C.RED_LEN) * 50;
  }

  // 抢食目标：最近果子，金苹果加权优先
  foodTarget() {
    const s = this.scene;
    const h = this.cells[0];
    let best = null;
    let bestD = Infinity;
    for (const f of s.foods) {
      const d = s.wrapDist(h.x, h.y, f.x, f.y);
      if (d < bestD) { bestD = d; best = f; }
    }
    if (s.gold) {
      const d = s.wrapDist(h.x, h.y, s.gold.x, s.gold.y) * 0.5;
      if (d < bestD) { bestD = d; best = s.gold; }
    }
    return best;
  }

  stepMs() {
    return this.dashLeft > 0 ? C.RED_DASH_STEP_MS : C.BASE_STEP_MS;
  }

  tick(sec) {
    if (this.stun > 0) this.stun = Math.max(0, this.stun - sec);
    if (this.dashLeft > 0) return; // 冲刺中，冷却在冲刺结束时重置
    if (this.dashWarn > 0) {
      this.dashWarn -= sec;
      if (this.dashWarn <= 0) {
        this.dashWarn = 0;
        this.dashLeft = C.RED_DASH_CELLS;
      }
      return;
    }
    if (this.stun > 0) return;
    this.dashCooldown -= sec;
    if (this.dashCooldown > 0) return;
    // 蓄力：锁定最近果子方向主轴（环面最近方向）
    const s = this.scene;
    const target = this.foodTarget();
    if (!target) return;
    this.dashWarn = C.RED_DASH_WARN_S;
    let dx = target.x - this.cells[0].x;
    let dy = target.y - this.cells[0].y;
    if (dx > C.COLS / 2) dx -= C.COLS;
    else if (dx < -C.COLS / 2) dx += C.COLS;
    if (dy > C.COLS / 2) dy -= C.COLS;
    else if (dy < -C.COLS / 2) dy += C.COLS;
    this.dashDir = Math.abs(dx) >= Math.abs(dy)
      ? { x: Math.sign(dx) || 1, y: 0 }
      : { x: 0, y: Math.sign(dy) || 1 };
    s.fx.floatText(this.cells[0].x, this.cells[0].y - 0.6, '红蛇抢食！', '#e63b2e', true);
  }

  move() {
    if (this.stun > 0) return;
    super.move();
  }

  // 抢食选向：朝最近果子靠近；普通移动撞玩家身体是自杀，避开（头除外）
  chooseDir() {
    const s = this.scene;
    const head = this.cells[0];
    const cur = this.dir;
    const target = this.foodTarget();
    let best = cur;
    let bestScore = -Infinity;
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      if (d.x === -cur.x && d.y === -cur.y) continue;
      const nx = (head.x + d.x + C.COLS) % C.COLS;
      const ny = (head.y + d.y + C.COLS) % C.COLS;
      let sc = Math.random() * 2;
      if (d.x === cur.x && d.y === cur.y) sc += 1;
      if (s.stones.some(t => t.x === nx && t.y === ny)) sc -= 1000;
      if (this.cells.some(c => c.x === nx && c.y === ny)) sc -= 1000;
      if (s.snake.some((c, i) => i > 0 && c.x === nx && c.y === ny)) sc -= 1000;
      if (target) sc -= s.wrapDist(nx, ny, target.x, target.y) * 3;
      if (sc > bestScore) {
        bestScore = sc;
        best = d;
      }
    }
    return best;
  }

  prepareDir() {
    if (this.dashLeft > 0) {
      this.dir = this.dashDir;
      this.dashLeft--;
      if (this.dashLeft === 0) this.dashCooldown = C.RED_DASH_INTERVAL_S;
      return true;
    }
    return super.prepareDir();
  }

  // 吃到果子：移除果子、长一节（封顶 12 节）、击杀分 +50
  onEatFood(nh) {
    const s = this.scene;
    const fi = s.foods.findIndex(f => f.x === nh.x && f.y === nh.y);
    if (fi >= 0) {
      s.foods.splice(fi, 1);
      s.syncItemVisuals();
      s.refillFoods();
      this.grow(nh, false);
      return;
    }
    if (s.gold && s.gold.x === nh.x && s.gold.y === nh.y) {
      s.gold = null;
      s.goldTimer = 0;
      s.syncItemVisuals();
      this.grow(nh, true);
    }
  }

  grow(nh, gold) {
    const s = this.scene;
    if (this.cells.length < C.RED_MAX_LEN) {
      this.cells.push({ ...this.cells[this.cells.length - 1] });
      this.prevCells = this.cells.map(c => ({ x: c.x, y: c.y }));
    }
    this.syncScore();
    s.fx.burst(nh.x, nh.y, gold ? [0xffc933, 0xfff1a8, 0xffffff] : [0xe63b2e, 0xff7a5c]);
    s.fx.floatText(nh.x, nh.y - 0.6,
      gold ? '金苹果被抢！' : '红蛇 +1 节', gold ? '#c78a00' : '#e63b2e', gold);
    beep(gold ? 300 : 240, 0.1, 'square', 0.08, 160);
  }

  onAxe(ph) {
    if (this.cells.length > 3) {
      const trim = this.scene.axeTrim(3);
      this.cells.splice(this.cells.length - trim, trim);
      this.prevCells = this.cells.map(c => ({ x: c.x, y: c.y }));
      this.stun = C.RED_STUN_S;
      this.dashWarn = 0;
      this.dashLeft = 0;
      this.dashCooldown = C.RED_DASH_INTERVAL_S;
      this.syncScore();
      this.scene.fx.burst(ph.x, ph.y, [0xe63b2e, 0xffffff, 0xff7a5c]);
      this.scene.fx.floatText(ph.x, ph.y - 0.6, '斧头削掉 3 节！', '#e2477f', true);
    } else {
      this.scene.fx.floatText(ph.x, ph.y - 0.6, '劈碎红蛇！', '#e2477f', true);
      this.kill(true);
    }
  }

  // 蓄力预警：头部红闪
  decorateHead(pair) {
    const on = this.dashWarn > 0 ? Math.sin(this.scene.foodPulse * 30) > 0 : true;
    pair.main.setAlpha(on ? 1 : 0.3);
    pair.copy.setAlpha(on ? 1 : 0.3);
  }

  playKillSound() {
    beep(400, 0.12, 'sawtooth', 0.12, 160);
    this.scene.time.delayedCall(90, () => beep(240, 0.16, 'square', 0.1, 90));
  }
}
