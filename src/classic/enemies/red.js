import * as C from '../../core/constants.js';
import { beep } from '../../core/audio.js';
import { EnemySnake } from './base.js';

// 红色猎蛇：主动追头；每 4s 蓄力（1s 红闪预警）冲刺 4 格，咬 3 节（归零才致命，护盾只救命）
// 诱导撞石 / 普通撞玩家身体自杀也给分；斧头两斧死：削 3 节+打断冲刺+眩晕，≤3 节则杀
export class RedSnake extends EnemySnake {
  constructor(scene) {
    super(scene, {
      name: '红色猎蛇', len: C.RED_LEN, score: C.RED_SCORE,
      respawnMin: C.RED_RESPAWN_MIN, respawnMax: C.RED_RESPAWN_MAX, retryDelay: 5,
      minDist: C.RED_MIN_DIST, priority: 2,
      spawnText: '红色猎蛇出现！', spawnColor: '#e63b2e',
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
    super.onSpawn();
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
    // 蓄力：锁定玩家方向主轴（环面最近方向）
    const s = this.scene;
    this.dashWarn = C.RED_DASH_WARN_S;
    let dx = s.snake[0].x - this.cells[0].x;
    let dy = s.snake[0].y - this.cells[0].y;
    if (dx > C.COLS / 2) dx -= C.COLS;
    else if (dx < -C.COLS / 2) dx += C.COLS;
    if (dy > C.COLS / 2) dy -= C.COLS;
    else if (dy < -C.COLS / 2) dy += C.COLS;
    this.dashDir = Math.abs(dx) >= Math.abs(dy)
      ? { x: Math.sign(dx) || 1, y: 0 }
      : { x: 0, y: Math.sign(dy) || 1 };
    s.fx.floatText(this.cells[0].x, this.cells[0].y - 0.6, '红蛇蓄力！', '#e63b2e', true);
  }

  move() {
    if (this.stun > 0) return;
    super.move();
  }

  // 猎手选向：离玩家头越近越好；普通移动撞玩家身体是自杀，避开（头除外）
  chooseDir() {
    const s = this.scene;
    const head = this.cells[0];
    const cur = this.dir;
    const ph = s.snake[0];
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
      sc -= s.wrapDist(nx, ny, ph.x, ph.y) * 3;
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

  onAxe(ph) {
    if (this.cells.length > 3) {
      this.cells.splice(this.cells.length - 3, 3);
      this.prevCells = this.cells.map(c => ({ x: c.x, y: c.y }));
      this.stun = C.RED_STUN_S;
      this.dashWarn = 0;
      this.dashLeft = 0;
      this.dashCooldown = C.RED_DASH_INTERVAL_S;
      this.scene.fx.burst(ph.x, ph.y, [0xe63b2e, 0xffffff, 0xff7a5c]);
      this.scene.fx.floatText(ph.x, ph.y - 0.6, '斧头削掉 3 节！', '#e2477f', true);
    } else {
      this.scene.fx.floatText(ph.x, ph.y - 0.6, '劈碎红蛇！', '#e2477f', true);
      this.kill(true);
    }
  }

  // 撞石（含冲刺）：诱杀也给分
  onStone() {
    this.kill(true, '诱杀红蛇');
  }

  onPlayerBody(dashing, nh) {
    if (!dashing) {
      this.kill(true);
      return;
    }
    const s = this.scene;
    // 冲刺咬 3 节（非致命不耗护盾）；咬到归零才致命，护盾只在救命时消耗
    this.dashLeft = 0;
    this.dashCooldown = C.RED_DASH_INTERVAL_S;
    // biteCooldown 仅防连咬，不免撞自己/撞石头等其他伤害
    if (s.biteCooldown > 0) return;
    if (s.snake.length - C.RED_BITE_LEN <= 0) {
      if (s.effects.shield) {
        s.effects.shield = 0;
        s.hud.setEffects(s.effects);
        s.shieldBreakFx(nh.x, nh.y);
        s.biteCooldown = C.RED_BITE_INVULN_S;
      } else {
        s.gameOver();
      }
      return;
    }
    s.snake.splice(s.snake.length - C.RED_BITE_LEN, C.RED_BITE_LEN);
    s.prevSnake = s.snake.map(c => ({ x: c.x, y: c.y }));
    s.biteCooldown = C.RED_BITE_INVULN_S;
    s.fx.burst(nh.x, nh.y, [0xe63b2e, 0xff7a5c, 0xffffff]);
    s.fx.floatText(nh.x, nh.y - 0.6, `被咬掉 ${C.RED_BITE_LEN} 节！`, '#e63b2e', true);
    s.cameras.main.shake(120, 0.006);
    beep(200, 0.15, 'sawtooth', 0.12, 90);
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
