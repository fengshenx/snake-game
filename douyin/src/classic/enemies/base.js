
import * as C from '../../core/constants.js';

const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

// 敌蛇基类：生成 / 移动 / 碰撞 / 插值渲染。各蛇差异（AI、斧头规则、特技）由子类钩子实现
export class EnemySnake {
  constructor(scene, cfg) {
    this.scene = scene;
    this.cfg = cfg;
    this.cells = null;
    this.accum = 0;
    this.timer = 0;
  }

  get alive() { return !!this.cells; }

  reset(delay) {
    this.cells = null;
    this.accum = 0;
    this.timer = delay;
  }

  scheduleRespawn() {
    this.timer = (this.cfg.respawnMin + Math.random() * (this.cfg.respawnMax - this.cfg.respawnMin))
      * (this.scene.enemySpawnScale?.() || 1);
  }

  spawn() {
    const s = this.scene;
    const { len, minDist } = this.cfg;
    for (let t = 0; t < 60; t++) {
      const dir = DIRS[Math.floor(Math.random() * DIRS.length)];
      const hx = Math.floor(Math.random() * C.COLS);
      const hy = Math.floor(Math.random() * C.COLS);
      const cells = [];
      for (let i = 0; i < len; i++) {
        cells.push({
          x: (hx - dir.x * i + C.COLS * len) % C.COLS,
          y: (hy - dir.y * i + C.COLS * len) % C.COLS,
        });
      }
      const ok = cells.every(c => !s.isOccupied(c.x, c.y))
        && s.wrapDist(hx, hy, s.snake[0].x, s.snake[0].y) >= minDist;
      if (ok) {
        this.cells = cells;
        this.dir = dir;
        this.prevCells = cells.map(c => ({ x: c.x, y: c.y }));
        this.onSpawn();
        return true;
      }
    }
    this.timer = this.cfg.retryDelay;
    return false;
  }

  onSpawn() {
    this.scene.fx.floatText(this.cells[0].x, this.cells[0].y - 0.6, this.cfg.spawnText, this.cfg.spawnColor, true);
  }

  stepMs() { return C.BASE_STEP_MS; }

  tickMove(dt) {
    if (!this.alive) {
      this.accum = 0;
      return;
    }
    this.accum += dt;
    while (this.alive) {
      const ms = this.stepMs();
      if (this.accum < ms) break;
      this.accum -= ms;
      this.move();
      if (this.scene.state !== 'playing') break;
    }
  }

  tick(sec) {} // 子类用：金蛇限时 / 红蛇冲刺计时

  // 玩家步进后：对头比长度；撞身体 → 斧头 / 护盾杀蛇 / 玩家死
  stepPlayerContact() {
    if (!this.alive) return;
    const s = this.scene;
    const ph = s.snake[0];
    if (ph.x === this.cells[0].x && ph.y === this.cells[0].y) {
      this.headOn();
      return;
    }
    if (!this.cells.some((c, i) => i > 0 && c.x === ph.x && c.y === ph.y)) return;
    if (s.enemyContact) return s.enemyContact(this, false);
    if (s.useAxe()) {
      this.onAxe(ph);
    } else if (s.effects.shield) {
      s.effects.shield = 0;
      s.hud.setEffects(s.effects);
      s.shieldBreakFx(ph.x, ph.y);
      this.kill(true);
    } else {
      s.gameOver();
    }
  }

  onAxe(ph) {
    this.scene.fx.floatText(ph.x, ph.y - 0.6, `劈碎${this.cfg.name}！`, '#e2477f', true);
    this.kill(true);
  }

  move() {
    if (!this.alive) return;
    const s = this.scene;
    const ph = s.snake[0];
    this.prevCells = this.cells.map(c => ({ x: c.x, y: c.y }));
    const dashing = this.prepareDir();
    const nh = {
      x: (this.cells[0].x + this.dir.x + C.COLS) % C.COLS,
      y: (this.cells[0].y + this.dir.y + C.COLS) % C.COLS,
    };
    this.cells.unshift(nh);
    this.cells.pop();

    // 对头穿过（双方互换位置）
    if (nh.x === s.prevSnake[0].x && nh.y === s.prevSnake[0].y
      && ph.x === this.prevCells[0].x && ph.y === this.prevCells[0].y) {
      this.onPlayerHead(dashing);
      return;
    }
    if (s.stones.some(t => t.x === nh.x && t.y === nh.y)) {
      this.onStone();
      return;
    }
    const pi = s.snake.findIndex(c => c.x === nh.x && c.y === nh.y);
    if (pi === 0) this.onPlayerHead(dashing);
    else if (pi > 0) this.onPlayerBody(dashing, nh);
    if (s.state === 'playing' && this.alive) this.onEatFood(nh);
  }

  onEatFood() {}

  onPlayerHead() {
    this.headOn();
  }

  prepareDir() {
    this.dir = this.chooseDir();
    return false;
  }

  onStone() {
    this.kill(false, `${this.cfg.name}撞石死了`);
  }

  onPlayerBody() {
    this.kill(true);
  }

  // 头碰头：持斧先劈敌蛇；否则比长度，护盾可挡一次致命伤
  headOn() {
    const s = this.scene;
    if (s.enemyContact) return s.enemyContact(this, true);
    const ph = s.snake[0];
    if (s.useAxe()) {
      this.onAxe(ph);
      return;
    }
    const pLen = s.snake.length;
    const eLen = this.cells.length;
    if (pLen >= eLen) this.kill(true);
    if (pLen <= eLen) {
      if (s.effects.shield) {
        s.effects.shield = Math.max(0, s.effects.shield - 1);
        s.hud.setEffects(s.effects);
        s.shieldBreakFx(ph.x, ph.y);
      } else {
        s.gameOver();
      }
    }
  }

  kill(giveScore, deadText) {
    const s = this.scene;
    const head = this.cells[0];
    s.fx.burst(head.x, head.y, this.cfg.burstColors);
    if (giveScore) {
      const gain = s.comboScore(Math.round((this.scoreValue ?? this.cfg.score) * s.killMultiplier()));
      s.onEnemyKill(head);
      if (s.score > s.best) s.best = s.score;
      s.hud.setStats(s.score, s.best, s.level);
      s.hud.bump('score');
      s.fx.floatText(head.x, head.y - 0.6, `${deadText || this.cfg.killText} +${gain}`, this.cfg.scoreColor, true);
      if (s.combo > 1) {
        s.fx.floatText(head.x, head.y - 1.4, `连击 x${s.combo}`, '#e8721c', s.combo > 2);
        s.hud.setCombo(s.combo, 1);
        s.hud.bump('combo');
      }
      this.playKillSound();
    } else {
      s.fx.floatText(head.x, head.y - 0.6, deadText || `${this.cfg.name}死了`, this.cfg.scoreColor);
    }
    this.cells = null;
    this.scheduleRespawn();
  }

  retreat(text) {
    const head = this.cells[0];
    this.scene.fx.floatText(head.x, head.y - 0.6, text || this.cfg.retreatText, this.cfg.scoreColor);
    this.cells = null;
    this.scheduleRespawn();
  }

  makeVisuals() {
    this.vis = [];
    this.ensureVis(this.cfg.len);
  }

  // 视觉池按需扩容：红蛇吃果子长节会超过初始长度，不扩容渲染会读 undefined 卡死
  ensureVis(n) {
    const s = this.scene;
    const [head, body] = this.cfg.textures;
    while (this.vis.length < n) {
      const i = this.vis.length;
      const size = s.cell * (i === 0 ? 1.12 : 1.1);
      const depth = i === 0 ? this.cfg.depthHead : this.cfg.depthBody;
      const main = s.add.image(0, 0, i === 0 ? head : body)
        .setDisplaySize(size, size).setDepth(depth).setVisible(false).setMask(s.boardMask);
      const copy = s.add.image(0, 0, i === 0 ? head : body)
        .setDisplaySize(size, size).setDepth(depth).setVisible(false).setMask(s.boardMask);
      if (this.cfg.tint) {
        main.setTint(this.cfg.tint);
        copy.setTint(this.cfg.tint);
      }
      this.vis.push({ main, copy });
    }
  }

  render(playing) {
    if (!this.alive) {
      for (const pair of this.vis) {
        pair.main.setVisible(false);
        pair.copy.setVisible(false);
      }
      return;
    }
    this.ensureVis(this.cells.length);
    const s = this.scene;
    const mix = playing ? Math.min(1, this.accum / this.stepMs()) : 1;
    const [headTex, bodyTex, tailTex] = this.cfg.textures;
    let prevP = null;
    for (let i = 0; i < this.cells.length; i++) {
      const pair = this.vis[i];
      // 长度可变（斧头削节），尾帧按当前长度动态取
      const tex = i === 0 ? headTex : i === this.cells.length - 1 ? tailTex : bodyTex;
      pair.main.setTexture(tex);
      pair.copy.setTexture(tex);
      const p = s.lerpCell(this.prevCells[i] || this.cells[i], this.cells[i], mix);
      pair.copy.setVisible(false);
      if (i === 0) {
        const ang = Math.atan2(this.dir.y, this.dir.x) * 180 / Math.PI - 90;
        pair.main.setAngle(ang);
        pair.copy.setAngle(ang);
        this.decorateHead(pair);
      } else if (i === this.cells.length - 1 && prevP) {
        let dx = p.x - prevP.x;
        let dy = p.y - prevP.y;
        if (dx > C.COLS / 2) dx -= C.COLS;
        else if (dx < -C.COLS / 2) dx += C.COLS;
        if (dy > C.COLS / 2) dy -= C.COLS;
        else if (dy < -C.COLS / 2) dy += C.COLS;
        if (dx !== 0 || dy !== 0) {
          const ang = Math.atan2(dy, dx) * 180 / Math.PI - 90;
          pair.main.setAngle(ang);
          pair.copy.setAngle(ang);
        }
      }
      s.eachWrap(p, (gx, gy, k) => {
        const img = k === 0 ? pair.main : pair.copy;
        const pos = s.fx.px(gx, gy);
        img.setPosition(pos.x, pos.y).setVisible(true);
      });
      prevP = p;
    }
    for (let j = this.cells.length; j < this.vis.length; j++) {
      this.vis[j].main.setVisible(false);
      this.vis[j].copy.setVisible(false);
    }
  }

  decorateHead() {}
}
