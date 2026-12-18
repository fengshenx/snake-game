import * as C from '../core/constants.js';
import { beep } from '../core/audio.js';

const pick = items => items[Math.floor(Math.random() * items.length)];

// Phaser 无尽模式与独立经典模式共用规则和步进时钟。
export const withRules = Base => class extends Base {
  resetRound() {
    const mid = Math.floor(C.COLS / 2);
    this.snake = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
    ];
    this.prevSnake = this.snake.slice();
    this.dir = { x: 1, y: 0 };
    this.clearTurns();
    this.score = 0;
    this.eaten = 0;
    this.level = 1;
    this.stepMs = C.BASE_STEP_MS;
    this.stones = [];
    this.powerup = null;
    this.powerupTimer = 15 + Math.random() * 7;
    this.golden = null;
    this.goldenTimer = 20 + Math.random() * 8;
    this.gear = null;
    this.gearTimer = 25 + Math.random() * 10;
    this.equips = [];
    this.effects = { slow: 0, double: 0, shield: 0 };
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.foods = [];
    this.pickedFoods = [];
    this.hitStop = 0;
    this.foodPulse = 0;
    this.isNewBest = false;
    this.refillFoods();
    this.enemies.reset();
    this.selfInvuln = 0;
    this.syncItemVisuals();
    this.hud.setStats(this.score, this.best, this.level);
    this.hud.setEffects(this.effects);
    this.hud.setEquips(this.equips);
    this.hud.setCombo(0, 0);
  }

  isEquipped(t) {
    return this.equips.includes(t);
  }

  // ---- 生成与拾取 ----
  isOccupied(x, y) {
    return this.snake.some(s => s.x === x && s.y === y)
      || this.foods.some(f => f.x === x && f.y === y)
      || this.stones.some(s => s.x === x && s.y === y)
      || (this.powerup && this.powerup.x === x && this.powerup.y === y)
      || (this.golden && this.golden.x === x && this.golden.y === y)
      || (this.gear && this.gear.x === x && this.gear.y === y)
      || this.life?.drops.some(d=>d.x===x && d.y===y)
      || this.enemies.isOccupiedAt(x, y);
  }

  pickFreeSpot() {
    const free = [];
    for (let x = 0; x < C.COLS; x++) {
      for (let y = 0; y < C.COLS; y++) {
        if (!this.isOccupied(x, y)) free.push({ x, y });
      }
    }
    if (!free.length) return null;
    return pick(free);
  }

  refillFoods() {
    const maxCount = Math.min(5, 2 + Math.ceil(this.level / 2));
    const target = 1 + Math.floor(Math.random() * maxCount) + this.extraFoods();
    while (this.foods.length < target) {
      const spot = this.pickFreeSpot();
      if (spot) this.foods.push({ x: spot.x, y: spot.y });
      else break;
    }
    this.syncItemVisuals();
  }

  // ---- 无尽模式钩子（经典默认不变）----
  extraFoods() { return 0; }
  stepScale() { return 1; }
  stoneScale() { return 1; }
  scoreMultiplier() { return 1; }
  comboBonusExtra() { return 0; }
  comboWindow() { return C.COMBO_WINDOW; }
  bestKey() { return C.BEST_KEY; }
  goldenBase() { return C.GOLDEN_SCORE; }
  ttlScale() { return 1; }
  killMultiplier() { return 1; }
  enemySpawnScale() { return 1; }
  axeTrim(n) { return n; }
  onEnemyKill() {}
  onFoodEaten() {}
  extendPickup() {}
  onShieldSave(head, hitIndex) {
    this.snake = [head, ...this.snake.slice(0, hitIndex)];
  }
  useAxe() { return this.isEquipped('axe'); }
  onLevelUp() {}
  growLevel() {
    this.level = 1 + Math.floor(this.eaten / C.SPEEDUP_EVERY);
    this.stepMs = Math.max(C.MIN_STEP_MS,
      Math.round((C.BASE_STEP_MS - (this.level - 1) * C.STEP_SPEEDUP) * this.stepScale()));
    this.onLevelUp(this.level);
  }
  timeScale() { return 1; }

  spawnOne(n) {
    for (let i = 0; i < n; i++) {
      const spot = this.pickFreeSpot();
      if (spot) this.stones.push({ x: spot.x, y: spot.y, ttl: this.stoneTtl() });
    }
    this.syncItemVisuals();
  }

  // 石头存活时间：经典永久，无尽 45 秒自动碎裂
  stoneTtl() { return Infinity; }
  maxLength() { return Infinity; }

  spawnGolden() {
    const spot = this.pickFreeSpot();
    if (spot) this.golden = { x: spot.x, y: spot.y, ttl: C.GOLDEN_TTL * this.ttlScale() };
  }

  spawnPowerup() {
    const spot = this.pickFreeSpot();
    if (!spot) return;
    this.powerup = {
      x: spot.x,
      y: spot.y,
      type: pick(C.POWERUP_TYPES),
      ttl: C.POWERUP_TTL * this.ttlScale(),
    };
  }

  spawnGear() {
    const missing = C.EQUIP_TYPES.filter(t => !this.isEquipped(t));
    if (!missing.length) return;
    const spot = this.pickFreeSpot();
    if (!spot) return;
    this.gear = { x: spot.x, y: spot.y, type: pick(missing), ttl: C.GEAR_LIFETIME * this.ttlScale() };
    this.fx.floatText(spot.x, spot.y - 0.6, '装备出现！', '#2b8fd6');
  }

  comboScore(base) {
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.comboTimer = this.comboWindow();
    const bonus = (this.combo > 1 ? (this.combo - 1) * C.COMBO_BONUS_STEP : 0) + this.comboBonusExtra();
    const gain = Math.round((base + (this.level - 1) * C.LEVEL_SCORE_STEP + bonus)
      * (this.effects.double > 0 ? C.DOUBLE_MULTI : 1) * this.scoreMultiplier());
    this.score += gain;
    return gain;
  }

  // 道具效果：经典护盾只有 1 层，无尽可叠加
  applyPowerup(type) {
    if (type === 'slow') this.effects.slow = C.SLOW_DURATION;
    if (type === 'double') this.effects.double = C.DOUBLE_DURATION;
    if (type === 'shield') this.effects.shield = 1;
  }

  shieldBreakFx(x, y) {
    this.hitStop = C.HITSTOP_SHIELD;
    this.fx.shockwave(x, y, '#7ec8ff');
    this.fx.burst(x, y, [0x7ec8ff, 0xb3e5ff, 0xffffff]);
    this.fx.floatText(x, y - 0.6, '护盾破碎！', '#2b8fd6', true);
    this.cameras.main.shake(180, 0.008);
    if (this.fx.cue) this.fx.cue('shield');
    else beep(340, 0.12, 'sawtooth', 0.08, 620);
  }

  pickPowerup(rewards) {
    const { type, x, y } = this.powerup;
    this.applyPowerup(type);
    if (rewards) rewards.push({ x, y, type });
    else {
      const colors = type === 'slow' ? [0x7ec8ff, 0xffffff]
        : type === 'double' ? [0xffc220, 0xffffff]
          : [0xff9fc0, 0xffffff];
      this.fx.burst(x, y, colors);
      beep(440, 0.08, 'triangle', 0.1);
      this.time.delayedCall(90, () => beep(660, 0.12, 'triangle', 0.1));
    }
    this.powerup = null;
    this.combo++;
    this.comboTimer = this.comboWindow();
    if (!rewards) this.fx.floatText(x, y - 0.6, `连击 x${this.combo}`, '#e8721c', this.combo > 2);
    this.hud.setEffects(this.effects);
    this.hud.setCombo(this.combo, 1);
    this.hud.bump('combo');
  }

  pickGear(rewards) {
    if (this.isEquipped(this.gear.type)) return;
    const { x, y, type } = this.gear;
    this.equips.push(type);
    this.gear = null;
    if (rewards) rewards.push({ x, y, type });
    else {
      this.fx.burst(x, y, [0x7ec8ff, 0xff6b9d, 0xffffff]);
      this.fx.floatText(x, y - 0.6, `${C.EQUIP_NAMES[type]}装备！`, '#2b8fd6', true);
      beep(520, 0.09, 'triangle', 0.1);
      this.time.delayedCall(90, () => beep(780, 0.14, 'triangle', 0.1));
    }
    this.hud.setEquips(this.equips);
    this.hud.bump('equip');
  }

  rewardFx(rewards, head, interval) {
    this.fx.pickups(rewards, head, this.combo, interval);
  }

  clearTurns() {
    this.dirQueue = [];
    this.turnRate = 1;
    this.lean = this.entryLean = 0;
  }

  queueTurn(x, y) {
    if (this.state !== 'playing' || this.dirQueue.length >= 2) return;
    const last = this.dirQueue.at(-1) || this.dir;
    if (x * last.x + y * last.y !== 0) return;
    this.dirQueue.push({ x, y });
    if (this.dirQueue.length === 1) this.prepareTurn();
  }

  get interval() {
    return this.stepMs * (this.effects.slow > 0 ? C.SLOW_FACTOR : 1);
  }

  prepareTurn() {
    // Finish the current segment in at most 85 ms, without jumping the head
    // or spending the speed-up on the straight segment after the bend.
    this.turnRate = Math.max(1, (this.interval - this.accum) / 85);
  }

  advanceSnake(ms) {
    while (ms > 0 && this.state === 'playing') {
      const remaining = (this.interval - this.accum) / this.turnRate;
      const dt = Math.min(ms, Math.max(0, remaining));
      const next = this.dirQueue[0];
      if (next) {
        const sign = this.dir.x * next.y - this.dir.y * next.x;
        this.lean = sign * Math.min(0.38, Math.abs(this.lean) + dt * 0.009);
      }
      if (ms < remaining) {
        this.accum += dt * this.turnRate;
        break;
      }
      ms -= dt;
      this.accum = 0;
      this.step();
      this.turnRate = 1;
      if (this.dirQueue.length) this.prepareTurn();
      if (this.hitStop > 0) break;
    }
  }

  // ---- 核心步进 ----
  step() {
    this.entryLean = this.lean;
    this.lean = 0;
    const oldDir = this.dir;
    if (this.dirQueue.length) {
      const next = this.dirQueue.shift();
      if (next.x !== -this.dir.x || next.y !== -this.dir.y) this.dir = next;
    }

    this.prevSnake = this.snake.slice();

    const head = {
      x: (this.snake[0].x + this.dir.x + C.COLS) % C.COLS,
      y: (this.snake[0].y + this.dir.y + C.COLS) % C.COLS,
    };

    const pickupCells = [{ x: head.x, y: head.y }];
    if (this.isEquipped('magnet')) {
      const sx = -this.dir.y;
      const sy = this.dir.x;
      pickupCells.push(
        { x: (head.x + sx + C.COLS) % C.COLS, y: (head.y + sy + C.COLS) % C.COLS },
        { x: (head.x - sx + C.COLS) % C.COLS, y: (head.y - sy + C.COLS) % C.COLS },
      );
      // 转弯瞬间：旧方向的前排三格（角上的果子）也纳入拾取
      if (oldDir.x !== this.dir.x || oldDir.y !== this.dir.y) {
        const cx = (this.snake[0].x + oldDir.x + C.COLS) % C.COLS;
        const cy = (this.snake[0].y + oldDir.y + C.COLS) % C.COLS;
        const osx = -oldDir.y;
        const osy = oldDir.x;
        pickupCells.push(
          { x: cx, y: cy },
          { x: (cx + osx + C.COLS) % C.COLS, y: (cy + osy + C.COLS) % C.COLS },
          { x: (cx - osx + C.COLS) % C.COLS, y: (cy - osy + C.COLS) % C.COLS },
        );
      }
    }
    const inPickup = o => pickupCells.some(c => c.x === o.x && c.y === o.y);
    this.extendPickup(pickupCells, head);

    const eatenFoods = this.foods.filter(inPickup);
    if (eatenFoods.length) this.foods = this.foods.filter(f => !inPickup(f));
    // The head renders one step behind the rules; keep a fruit on the head cell visible until it arrives.
    this.pickedFoods = eatenFoods.filter(f => f.x === head.x && f.y === head.y);
    const grow = eatenFoods.length;

    // 石头障碍：斧头可劈碎，护盾可破石保命，否则撞上就死
    const stoneHit = this.stones.findIndex(s => s.x === head.x && s.y === head.y);
    if (stoneHit >= 0) {
      const st = this.stones[stoneHit];
      if (this.useAxe(st)) {
        this.stones.splice(stoneHit, 1);
        this.onStoneBroken?.(st);
        if (this.fx.smash) this.fx.smash(st.x, st.y);
        else {
          this.fx.burst(st.x, st.y, [0xc9c2d8, 0xffffff, 0x8d84ad]);
          this.fx.floatText(st.x, st.y - 0.6, '劈碎！', '#e2477f', true);
          beep(220, 0.1, 'sawtooth', 0.1, 440);
        }
      } else if (this.life) {
        if (!this.life.ghost) {
          this.stones.splice(stoneHit, 1);
          this.life.hit('撞上岩石');
          if (this.state !== 'playing') return;
        }
      } else if (this.effects.shield) {
        this.effects.shield = 0;
        this.stones.splice(stoneHit, 1);
        this.shieldBreakFx(head.x, head.y);
        this.hud.setEffects(this.effects);
      } else {
        this.gameOver();
        return;
      }
    }

    const bodyToCheck = grow > 0 ? this.snake : this.snake.slice(0, -1);
    const hitIndex = bodyToCheck.findIndex(s => s.x === head.x && s.y === head.y);

    if (hitIndex >= 0 && this.life) {
      this.life.hit('撞到自己');
      if (this.state !== 'playing') return;
    } else if (hitIndex >= 0 && !(this.selfInvuln > 0)) {
      if (!this.effects.shield) {
        this.gameOver();
        return;
      }
      this.effects.shield = 0;
      this.onShieldSave(head, hitIndex);
      this.shieldBreakFx(head.x, head.y);
      this.hud.setEffects(this.effects);
      return;
    }

    this.snake.unshift(head);

    if (grow === 0) {
      this.snake.pop();
    } else if (grow > 1) {
      const tail = this.snake[this.snake.length - 1];
      for (let g = 1; g < grow; g++) this.snake.push({ x: tail.x, y: tail.y });
    }
    // 长度上限：经典无上限，无尽 60 节封顶（到顶吃果照得分不再变长）
    const cap = this.maxLength();
    if (this.snake.length > cap) this.snake.length = cap;

    // 经典模式按步收集反馈，磁铁同时吸到多件物品时只弹一次总分。
    const rewards = this.fx.pickups ? [] : null;
    if (grow > 0) {
      this.eaten += grow;
      for (const f of eatenFoods) {
        const gain = this.comboScore(C.FOOD_SCORE);
        this.onFoodEaten();
        if (rewards) rewards.push({ x: f.x, y: f.y, type: 'fruit', gain });
        else {
          this.fx.burst(f.x, f.y);
          this.fx.floatText(f.x, f.y, `+${gain}`, '#f0577f');
          if (this.combo > 1) this.fx.floatText(f.x, f.y - 0.8, `连击 x${this.combo}`, '#e8721c', this.combo > 2);
          if (f.x !== head.x || f.y !== head.y) {
            this.fx.pull(f.x, f.y, head.x, head.y, '#ff5b5b');
          }
        }
      }
      this.growLevel();
      if (this.level >= C.STONE_START_LEVEL && this.stones.length < C.STONE_MAX && Math.random() < C.STONE_CHANCE * this.stoneScale()) {
        this.spawnOne(1);
      }
      if (this.score > this.best) this.best = this.score;
      this.hud.setStats(this.score, this.best, this.level);
      this.hud.bump('score');
      this.refillFoods();
      if (!rewards) beep(520 + this.level * 40 + this.combo * 15, 0.09, 'square', 0.09);
      this.foodPulse = 0;
    }

    if (this.powerup && inPickup(this.powerup)) this.pickPowerup(rewards);

    if (this.golden && inPickup(this.golden)) {
      const gx = this.golden.x;
      const gy = this.golden.y;
      const gain = this.comboScore(this.goldenBase());
      this.onFoodEaten();
      if (this.score > this.best) this.best = this.score;
      this.hud.setStats(this.score, this.best, this.level);
      this.hud.bump('score');
      if (rewards) rewards.push({ x: gx, y: gy, type: 'golden', gain });
      else {
        this.fx.burst(gx, gy, [0xffd76a, 0xffffff, 0xffb020]);
        this.fx.floatText(gx, gy, `+${gain}`, '#e89b00', true);
        if (this.combo > 1) this.fx.floatText(gx, gy - 0.8, `连击 x${this.combo}`, '#e8721c', true);
        if (gx !== head.x || gy !== head.y) {
          this.fx.pull(gx, gy, head.x, head.y, '#ffc220');
        }
        beep(660, 0.1, 'triangle', 0.12);
        this.time.delayedCall(100, () => beep(880, 0.14, 'triangle', 0.12));
      }
      this.golden = null;
      this.goldenTimer = 25 + Math.random() * 15;
      this.hud.setCombo(this.combo, this.comboTimer / this.comboWindow());
      this.hud.bump('combo');
    }

    if (this.gear && inPickup(this.gear)) this.pickGear(rewards);

    if (rewards?.length) {
      const interval = this.stepMs * (this.effects.slow ? C.SLOW_FACTOR : 1);
      this.rewardFx(rewards, head, interval);
    }
    this.enemies.step();
    this.syncItemVisuals();
  }

  // ---- 小黑蛇（AI 敌蛇）----
  // 环面曼哈顿距离
  wrapDist(ax, ay, bx, by) {
    let dx = Math.abs(ax - bx);
    dx = Math.min(dx, C.COLS - dx);
    let dy = Math.abs(ay - by);
    dy = Math.min(dy, C.COLS - dy);
    return dx + dy;
  }
  lerpCell(a, b, t) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    if (dx > 1) dx -= C.COLS;
    if (dx < -1) dx += C.COLS;
    if (dy > 1) dy -= C.COLS;
    if (dy < -1) dy += C.COLS;
    return { x: a.x + dx * t, y: a.y + dy * t };
  }

  // 插值位置越出棋盘边缘时，在另一侧补画副本
  eachWrap(p, fn) {
    const spots = [{ x: p.x, y: p.y }];
    if (p.x < 0) spots.push({ x: p.x + C.COLS, y: p.y });
    else if (p.x > C.COLS - 1) spots.push({ x: p.x - C.COLS, y: p.y });
    if (p.y < 0) spots.push({ x: p.x, y: p.y + C.COLS });
    else if (p.y > C.COLS - 1) spots.push({ x: p.x, y: p.y - C.COLS });
    spots.forEach((s, i) => fn(s.x, s.y, i));
  }

  magnetPullOffset(fx, fy) {
    if (!this.isEquipped('magnet')) return null;
    const head = this.snake[0];
    let dx = head.x - fx;
    let dy = head.y - fy;
    if (dx > 1) dx -= C.COLS;
    if (dx < -1) dx += C.COLS;
    if (dy > 1) dy -= C.COLS;
    if (dy < -1) dy += C.COLS;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return null;
    const k = 0.3 + Math.sin(this.foodPulse * 2.2) * 0.07;
    return { ox: dx * this.cell * k, oy: dy * this.cell * k };
  }

  updateTimers(dt) {
    const sec = dt / 1000;
    if (this.selfInvuln > 0) this.selfInvuln = Math.max(0, this.selfInvuln - sec);
    let stoneChanged = false;
    for (const st of this.stones) {
      if (st.ttl === undefined || st.ttl === Infinity) continue;
      st.ttl -= sec;
      if (st.ttl <= 0) stoneChanged = true;
    }
    if (stoneChanged) this.stones = this.stones.filter(st => st.ttl > 0);
    if (this.effects.slow > 0) this.effects.slow = Math.max(0, this.effects.slow - sec);
    if (this.effects.double > 0) this.effects.double = Math.max(0, this.effects.double - sec);
    if (this.comboTimer > 0) {
      this.comboTimer -= sec;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }
    this.foodPulse += dt * 0.004;

    this.enemies.tick(sec);

    if (this.powerup) {
      this.powerup.ttl -= sec;
      if (this.powerup.ttl <= 0) this.powerup = null;
    } else {
      this.powerupTimer -= sec;
      if (this.powerupTimer <= 0) {
        this.spawnPowerup();
        this.powerupTimer = 22 + Math.random() * 10;
      }
    }
    if (this.golden) {
      this.golden.ttl -= sec;
      if (this.golden.ttl <= 0) this.golden = null;
    } else {
      this.goldenTimer -= sec;
      if (this.goldenTimer <= 0) {
        this.spawnGolden();
        this.goldenTimer = 25 + Math.random() * 15;
      }
    }
    if (this.gear) {
      this.gear.ttl -= sec;
      if (this.gear.ttl <= 0) this.gear = null;
    } else {
      this.gearTimer -= sec;
      if (this.gearTimer <= 0) {
        this.spawnGear();
        this.gearTimer = 45 + Math.random() * 15;
      }
    }

    this.hud.setEffects(this.effects);
    this.hud.setCombo(this.combo, this.comboTimer / this.comboWindow());
    this.syncItemVisuals();
  }

  // ---- 主循环 ----
  update(time, delta) {
    const dt = Math.min(100, delta) * this.timeScale();
    if (this.state === 'playing') {
      // Buffer steering during hit stop, then spend only the remaining frame time.
      const stopped = Math.min(dt, this.hitStop);
      this.hitStop -= stopped;
      if (dt > stopped) {
        this.advanceSnake(dt - stopped);
        if (this.state === 'playing') this.enemies.move(dt - stopped);
      }
    } else {
      this.accum = 0;
      this.enemies.clearAccum();
    }
    // 计时只在对局中推进；开始/暂停/结算冻结，食物脉动照常呼吸
    if (this.state === 'playing') this.updateTimers(dt);
    else if (this.state !== 'draft' && this.state !== 'help') this.foodPulse += dt * 0.004;
    this.fx.update?.(dt);
    this.renderWorld();
  }

};
