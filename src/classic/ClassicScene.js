import Phaser from 'phaser';
import * as C from '../core/constants.js';
import { beep, ensureAudio } from '../core/audio.js';
import { EffectManager } from '../fx/effects.js';
import { Hud, displayText } from '../ui/hud.js';

// 经典模式：规则与 legacy/classic-v1.html 一一对应（常量见 core/constants.js）
export class ClassicScene extends Phaser.Scene {
  constructor() {
    super('Classic');
  }

  create() {
    const { width, height } = this.scale;
    this.cell = 44;
    this.boardPx = C.COLS * this.cell;
    this.ox = (width - this.boardPx) / 2;
    this.oy = (height - this.boardPx) / 2 + 20;

    this.drawBackdrop();
    this.drawBoard();
    // 穿墙裁剪：蛇滑出棋盘的部分被裁掉，只留墙缘两半（修"从墙外钻进来"）
    const maskG = this.make.graphics();
    maskG.fillRect(this.ox, this.oy, this.boardPx, this.boardPx);
    this.boardMask = maskG.createGeometryMask();
    this.fx = new EffectManager(this, this.cell, this.ox, this.oy);
    this.hud = new Hud(this, 40, 150);
    this.makeSidePanel(width);
    this.makeTopButtons();
    this.makeSnakeVisuals();
    this.makeEnemyVisuals();
    this.makeGoldVisuals();
    this.makeRedVisuals();
    this.makeOverlay();

    this.best = Number(localStorage.getItem(C.BEST_KEY)) || 0;
    this.state = 'start';
    this.bindInput();
    this.reset();
    this.showOverlay('start');
  }

  // ---- 视觉搭建 ----
  // 分层背景：天空渐变 + 云 + 海平线 + 沙滩 + 底部前景草丛剪影（design.md §7）
  drawBackdrop() {
    const { width, height } = this.scale;
    this.add.image(width / 2, height / 2, 'sky').setDisplaySize(width, height).setDepth(-5);

    const horizon = height * 0.66;
    const g = this.add.graphics().setDepth(-4);
    // 海带 + 顶部亮边 + 两排错开的浪花
    g.fillStyle(0x3cc8c8, 1);
    g.fillRect(0, horizon, width, height * 0.13);
    g.fillStyle(0x8fe8e8, 1);
    g.fillRect(0, horizon, width, 6);
    g.fillStyle(0xffffff, 0.75);
    for (let x = 0; x < width + 200; x += 210) {
      g.fillRoundedRect(x + 30, horizon + 22, 60, 11, 5);
      g.fillRoundedRect(x + 135, horizon + 62, 44, 9, 4);
    }
    // 沙滩
    g.fillStyle(0xf5d98c, 1);
    g.fillRect(0, horizon + height * 0.13, width, height);
    g.fillStyle(0xe8c068, 1);
    g.fillRect(0, horizon + height * 0.13, width, 8);

    const clouds = [
      [width * 0.15, height * 0.08, 420],
      [width * 0.82, height * 0.13, 340],
      [width * 0.5, height * 0.045, 300],
    ];
    for (const [cx, cy, s] of clouds) {
      const img = this.add.image(cx, cy, 'cloud').setDisplaySize(s, s / 2).setAlpha(0.92).setDepth(-3);
      this.tweens.add({
        targets: img, x: cx + 60,
        duration: 9000 + s * 8, yoyo: true, repeat: -1, ease: 'sine.inOut',
      });
    }

    // 沙滩上零散的贝壳石子（左右边距点缀）
    const dots = this.add.graphics().setDepth(-3);
    for (const [fx, fy, r, c] of [[0.06, 0.88, 10, 0xffffff], [0.12, 0.94, 8, 0xe8a45c], [0.88, 0.9, 9, 0xffffff], [0.94, 0.85, 7, 0xe8a45c], [0.3, 0.96, 8, 0xffffff], [0.7, 0.955, 9, 0xe8a45c]]) {
      dots.fillStyle(c, 0.9);
      dots.fillCircle(width * fx, height * fy, r);
    }

    // 前景草丛剪影（底部出血，大色块；压低到棋盘框之下）
    const fg = this.add.graphics().setDepth(8);
    fg.fillStyle(0x2f7a20, 1);
    for (let i = 0; i < 18; i++) {
      const x = i * 120 + (i % 2) * 40;
      const hgt = 90 + ((i * 137) % 70);
      fg.fillEllipse(x, height + 92, 170, hgt * 2);
    }
    fg.fillStyle(0x3a8c28, 1);
    for (let i = 0; i < 14; i++) {
      const x = i * 160 + 60;
      const hgt = 60 + ((i * 97) % 50);
      fg.fillEllipse(x, height + 92, 150, hgt * 2);
    }
  }

  drawBoard() {
    const g = this.add.graphics().setDepth(0);
    // 右下实心投影（贴纸感，design.md §3）
    g.fillStyle(0x9c7a48, 1);
    g.fillRoundedRect(this.ox - 20 + 10, this.oy - 20 + 14, this.boardPx + 40, this.boardPx + 40, 40);
    g.fillStyle(C.PALETTE.boardBg, 1);
    g.fillRoundedRect(this.ox - 20, this.oy - 20, this.boardPx + 40, this.boardPx + 40, 36);
    g.lineStyle(10, 0x5a3210, 1);
    g.strokeRoundedRect(this.ox - 20, this.oy - 20, this.boardPx + 40, this.boardPx + 40, 36);
    // 框内侧白色高光（贴纸感）
    g.lineStyle(3, 0xffffff, 0.65);
    g.strokeRoundedRect(this.ox - 13, this.oy - 13, this.boardPx + 26, this.boardPx + 26, 30);
    // 棋盘内沿凹陷阴影（嵌入感）
    g.lineStyle(6, 0x8a5a20, 0.25);
    g.strokeRect(this.ox + 3, this.oy + 3, this.boardPx - 6, this.boardPx - 6);
    for (let y = 0; y < C.COLS; y++) {
      for (let x = 0; x < C.COLS; x++) {
        g.fillStyle((x + y) % 2 ? C.PALETTE.boardA : C.PALETTE.boardB, 1);
        g.fillRect(this.ox + x * this.cell, this.oy + y * this.cell, this.cell, this.cell);
      }
    }
  }

  // 右侧操作说明：装进贴纸卡片（design.md §5.2）
  makeSidePanel(width) {
    const x = width - 420;
    const g = this.add.graphics().setDepth(4);
    g.fillStyle(0x9c7a48, 1);
    g.fillRoundedRect(x - 28 + 8, 104 + 10, 408, 840, 26);
    g.fillGradientStyle(0xffffff, 0xffffff, 0xffeed6, 0xffeed6, 1);
    g.fillRoundedRect(x - 28, 104, 408, 840, 26);
    g.lineStyle(5, 0x5a3210, 1);
    g.strokeRoundedRect(x - 28, 104, 408, 840, 26);
    g.fillStyle(0xffffff, 0.75);
    g.fillRoundedRect(x - 28 + 18, 104 + 10, 408 - 36, 16, 8);
    this.add.text(x, 130, '操作', {
      fontFamily: 'sans-serif', fontSize: '34px', color: '#5a3210', fontStyle: 'bold',
    }).setDepth(5);
    const lines = [
      '方向键 / WASD 移动',
      '空格 开始 / 暂停',
      'R 重新开始',
      'ESC 返回菜单',
      '',
      '撞到自己或石头才结束',
      '可以穿墙，从另一侧出来',
      '',
      '吃果子涨分、连击有加成',
      '金苹果 +50，限时消失',
      '磁铁：面前三格拾取',
      '斧头：撞石头直接劈碎',
      '护盾：挡一次致命伤害',
      '',
      '小黑蛇：会躲你，撞它身体会死',
      '头碰头谁短谁死，斧头可劈它',
      '击杀小黑蛇 +200',
      '金色小蛇 +800，斧头削两节',
      '红色猎蛇 +500，两斧劈死',
      '红蛇冲刺咬 3 节，诱它撞石',
    ];
    this.add.text(x, 190, lines.join('\n'), {
      fontFamily: 'sans-serif',
      fontSize: '27px',
      color: '#5a3210',
      lineSpacing: 12,
    }).setDepth(5);
  }

  // 左上圆形功能钮：返回菜单 / 暂停（design.md §5.1 圆形功能钮、§5.3 HUD 左上）
  makeTopButtons() {
    const mk = (x, icon, onClick) => {
      const btn = this.add.image(x, 72, 'btn_round').setDisplaySize(108, 108).setDepth(6);
      const ic = this.add.image(x, 72, icon).setDisplaySize(50, 50).setDepth(7);
      const baseBtn = btn.scaleX;
      const baseIc = ic.scaleX;
      btn.setInteractive({ useHandCursor: true });
      btn.on('pointerover', () => {
        btn.setScale(baseBtn * 1.06);
        ic.setScale(baseIc * 1.06);
      });
      btn.on('pointerout', () => {
        btn.setScale(baseBtn);
        ic.setScale(baseIc);
        btn.y = 72;
        ic.y = 72;
      });
      btn.on('pointerdown', () => {
        btn.y = 76;
        ic.y = 76;
      });
      btn.on('pointerup', () => {
        btn.y = 72;
        ic.y = 72;
        onClick();
      });
    };
    mk(86, 'icon_back', () => this.scene.start('Menu'));
    mk(206, 'icon_pause', () => {
      if (this.state === 'playing' || this.state === 'paused') this.togglePause();
    });
  }

  makeSnakeVisuals() {
    this.headPair = [this.makeHead(), this.makeHead()];
    this.headPair[1].setVisible(false);
    this.bodyPool = [];
  }

  makeHead() {
    // 帧自带五官、朝下；转向靠旋转
    return this.add.image(0, 0, 'snake_head')
      .setDisplaySize(this.cell * 1.12, this.cell * 1.12).setDepth(3).setMask(this.boardMask);
  }

  // 头部位置 + 朝向（帧基准朝下）
  updateHeadFace(head, gx, gy) {
    const { x, y } = this.fx.px(gx, gy);
    head.setPosition(x, y);
    head.setAngle(Math.atan2(this.dir.y, this.dir.x) * 180 / Math.PI - 90);
  }

  bodyPairAt(i) {
    while (this.bodyPool.length < i) {
      const main = this.add.image(0, 0, 'snake_body')
        .setDisplaySize(this.cell * 1.1, this.cell * 1.1).setDepth(2).setMask(this.boardMask);
      const copy = this.add.image(0, 0, 'snake_body')
        .setDisplaySize(this.cell * 1.1, this.cell * 1.1).setDepth(2).setVisible(false).setMask(this.boardMask);
      this.bodyPool.push({ main, copy });
    }
    return this.bodyPool[i - 1];
  }

  // ---- HUD / overlay ----
  makeOverlay() {
    const { width, height } = this.scale;
    this.overlay = this.add.container(0, 0).setDepth(20);
    const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x1a3a5a, 0.55);
    const panelG = this.add.graphics();
    panelG.fillStyle(0xfff8e8, 1);
    panelG.fillRoundedRect(width / 2 - 540, height * 0.28, 1080, 520, 48);
    panelG.lineStyle(8, 0x5a3210, 1);
    panelG.strokeRoundedRect(width / 2 - 540, height * 0.28, 1080, 520, 48);
    this.overlayTitle = displayText(this, width / 2, height * 0.38, '', 96).setOrigin(0.5);
    this.overlayInfo = this.add.text(width / 2, height * 0.55, '', {
      fontFamily: 'sans-serif', fontSize: '42px', color: '#5a3210', align: 'center',
      lineSpacing: 16,
    }).setOrigin(0.5);
    this.overlayHint = this.add.text(width / 2, height * 0.85, '', {
      fontFamily: 'sans-serif', fontSize: '32px', color: '#ffffff',
      stroke: '#2a4a70', strokeThickness: 8,
    }).setOrigin(0.5);
    this.overlay.add([dim, panelG, this.overlayTitle, this.overlayInfo, this.overlayHint]);
  }

  showOverlay(name) {
    if (!name) {
      this.overlay.setVisible(false);
      return;
    }
    this.overlay.setVisible(true);
    if (name === 'start') {
      this.overlayTitle.setText('贪吃蛇 · 经典模式');
      this.overlayInfo.setText('撞到自己或石头才结束 · 可以穿墙\n别碰小黑蛇的身体，击杀 +200');
      this.overlayHint.setText('按 空格 / 方向键 开始');
    } else if (name === 'paused') {
      this.overlayTitle.setText('暂停');
      this.overlayInfo.setText('');
      this.overlayHint.setText('按 空格 继续');
    } else if (name === 'over') {
      this.overlayTitle.setText('游戏结束');
      this.overlayInfo.setText(this.isNewBest
        ? `得分 ${this.score}\n新纪录！`
        : `得分 ${this.score}\n最高分 ${this.best}`);
      this.overlayHint.setText('按 R 重新开始 · ESC 返回菜单');
    }
  }

  // ---- 状态机 ----
  reset() {
    const mid = Math.floor(C.COLS / 2);
    this.snake = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
    ];
    this.prevSnake = this.snake.map(s => ({ x: s.x, y: s.y }));
    this.dir = { x: 1, y: 0 };
    this.dirQueue = [];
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
    this.foods = [];
    this.hitStop = 0;
    this.foodPulse = 0;
    this.isNewBest = false;
    this.refillFoods();
    this.enemy = null;
    this.enemyTimer = 0;
    this.enemyAccum = 0;
    this.spawnEnemy();
    this.goldEnemy = null;
    this.goldTimer = 25 + Math.random() * 15;
    this.goldAccum = 0;
    this.redEnemy = null;
    this.redTimer = 45 + Math.random() * 20;
    this.redAccum = 0;
    this.playerInvuln = 0;
    this.syncItemVisuals();
    this.hud.setStats(this.score, this.best, this.level);
    this.hud.setEffects(this.effects);
    this.hud.setEquips(this.equips);
    this.hud.setCombo(0, 0);
    this.fx.clear();
    this.renderWorld();
  }

  startGame() {
    ensureAudio();
    this.reset();
    this.state = 'playing';
    this.showOverlay(null);
    this.accum = 0;
    this.enemyAccum = 0;
  }

  gameOver() {
    this.state = 'over';
    if (this.score > this.best) {
      this.best = this.score;
      this.isNewBest = true;
      localStorage.setItem(C.BEST_KEY, String(this.best));
    }
    this.hud.setStats(this.score, this.best, this.level);
    this.showOverlay('over');
    beep(300, 0.15, 'square', 0.1, 120);
    this.time.delayedCall(150, () => beep(200, 0.35, 'square', 0.1, 70));
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.showOverlay('paused');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.showOverlay(null);
    }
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
      || (this.enemy && this.enemy.cells.some(c => c.x === x && c.y === y))
      || (this.goldEnemy && this.goldEnemy.cells.some(c => c.x === x && c.y === y))
      || (this.redEnemy && this.redEnemy.cells.some(c => c.x === x && c.y === y));
  }

  pickFreeSpot() {
    const free = [];
    for (let x = 0; x < C.COLS; x++) {
      for (let y = 0; y < C.COLS; y++) {
        if (!this.isOccupied(x, y)) free.push({ x, y });
      }
    }
    if (!free.length) return null;
    return Phaser.Utils.Array.GetRandom(free);
  }

  refillFoods() {
    const maxCount = Math.min(5, 2 + Math.ceil(this.level / 2));
    const target = 1 + Math.floor(Math.random() * maxCount);
    while (this.foods.length < target) {
      const spot = this.pickFreeSpot();
      if (spot) this.foods.push({ x: spot.x, y: spot.y });
      else break;
    }
    this.syncItemVisuals();
  }

  spawnOne(n) {
    for (let i = 0; i < n; i++) {
      const spot = this.pickFreeSpot();
      if (spot) this.stones.push({ x: spot.x, y: spot.y });
    }
    this.syncItemVisuals();
  }

  spawnGolden() {
    const spot = this.pickFreeSpot();
    if (spot) this.golden = { x: spot.x, y: spot.y, ttl: C.GOLDEN_TTL };
  }

  spawnPowerup() {
    const spot = this.pickFreeSpot();
    if (!spot) return;
    this.powerup = {
      x: spot.x,
      y: spot.y,
      type: Phaser.Utils.Array.GetRandom(C.POWERUP_TYPES),
      ttl: C.POWERUP_TTL,
    };
  }

  spawnGear() {
    const missing = C.EQUIP_TYPES.filter(t => !this.isEquipped(t));
    if (!missing.length) return;
    const spot = this.pickFreeSpot();
    if (!spot) return;
    this.gear = { x: spot.x, y: spot.y, type: Phaser.Utils.Array.GetRandom(missing), ttl: C.GEAR_LIFETIME };
    this.fx.floatText(spot.x, spot.y - 0.6, '装备出现！', '#2b8fd6');
  }

  comboScore(base) {
    this.combo++;
    this.comboTimer = C.COMBO_WINDOW;
    const bonus = this.combo > 1 ? (this.combo - 1) * C.COMBO_BONUS_STEP : 0;
    const gain = (base + (this.level - 1) * C.LEVEL_SCORE_STEP + bonus)
      * (this.effects.double > 0 ? C.DOUBLE_MULTI : 1);
    this.score += gain;
    return gain;
  }

  shieldBreakFx(x, y) {
    this.hitStop = C.HITSTOP_SHIELD;
    this.fx.shockwave(x, y, '#7ec8ff');
    this.fx.burst(x, y, [0x7ec8ff, 0xb3e5ff, 0xffffff]);
    this.fx.floatText(x, y - 0.6, '护盾破碎！', '#2b8fd6', true);
    this.cameras.main.shake(180, 0.008);
    beep(340, 0.12, 'sawtooth', 0.08, 620);
  }

  pickPowerup() {
    const { type, x, y } = this.powerup;
    if (type === 'slow') this.effects.slow = C.SLOW_DURATION;
    if (type === 'double') this.effects.double = C.DOUBLE_DURATION;
    if (type === 'shield') this.effects.shield = 1;
    const colors = type === 'slow' ? [0x7ec8ff, 0xffffff]
      : type === 'double' ? [0xffc220, 0xffffff]
        : [0xff9fc0, 0xffffff];
    this.fx.burst(x, y, colors);
    this.powerup = null;
    beep(440, 0.08, 'triangle', 0.1);
    this.time.delayedCall(90, () => beep(660, 0.12, 'triangle', 0.1));
    this.combo++;
    this.comboTimer = C.COMBO_WINDOW;
    this.fx.floatText(x, y - 0.6, `连击 x${this.combo}`, '#e8721c', this.combo > 2);
    this.hud.setEffects(this.effects);
    this.hud.setCombo(this.combo, 1);
    this.hud.bump('combo');
  }

  pickGear() {
    if (this.isEquipped(this.gear.type)) return;
    const { x, y, type } = this.gear;
    this.equips.push(type);
    this.gear = null;
    this.fx.burst(x, y, [0x7ec8ff, 0xff6b9d, 0xffffff]);
    this.fx.floatText(x, y - 0.6, `${C.EQUIP_NAMES[type]}装备！`, '#2b8fd6', true);
    beep(520, 0.09, 'triangle', 0.1);
    this.time.delayedCall(90, () => beep(780, 0.14, 'triangle', 0.1));
    this.hud.setEquips(this.equips);
    this.hud.bump('equip');
  }

  // ---- 核心步进（对齐 legacy step）----
  step() {
    const oldDir = this.dir;
    if (this.dirQueue.length) {
      const next = this.dirQueue.shift();
      if (next.x !== -this.dir.x || next.y !== -this.dir.y) this.dir = next;
    }

    this.prevSnake = this.snake.map(s => ({ x: s.x, y: s.y }));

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

    const eatenFoods = this.foods.filter(inPickup);
    if (eatenFoods.length) this.foods = this.foods.filter(f => !inPickup(f));
    const grow = eatenFoods.length;

    // 石头障碍：斧头可劈碎，护盾可破石保命，否则撞上就死
    const stoneHit = this.stones.findIndex(s => s.x === head.x && s.y === head.y);
    if (stoneHit >= 0) {
      const st = this.stones[stoneHit];
      if (this.isEquipped('axe')) {
        this.stones.splice(stoneHit, 1);
        this.fx.burst(st.x, st.y, [0xc9c2d8, 0xffffff, 0x8d84ad]);
        this.fx.floatText(st.x, st.y - 0.6, '劈碎！', '#e2477f', true);
        beep(220, 0.1, 'sawtooth', 0.1, 440);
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

    if (hitIndex >= 0) {
      if (!this.effects.shield) {
        this.gameOver();
        return;
      }
      this.effects.shield = 0;
      this.snake = [head, ...this.snake.slice(0, hitIndex)];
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

    if (grow > 0) {
      this.eaten += grow;
      for (const f of eatenFoods) {
        const gain = this.comboScore(C.FOOD_SCORE);
        this.fx.burst(f.x, f.y);
        this.fx.floatText(f.x, f.y, `+${gain}`, '#f0577f');
        if (this.combo > 1) this.fx.floatText(f.x, f.y - 0.8, `连击 x${this.combo}`, '#e8721c', this.combo > 2);
        if (f.x !== head.x || f.y !== head.y) {
          this.fx.pull(f.x, f.y, head.x, head.y, '#ff5b5b');
        }
      }
      this.level = 1 + Math.floor(this.eaten / C.SPEEDUP_EVERY);
      this.stepMs = Math.max(C.MIN_STEP_MS, C.BASE_STEP_MS - (this.level - 1) * C.STEP_SPEEDUP);
      if (this.level >= C.STONE_START_LEVEL && this.stones.length < C.STONE_MAX && Math.random() < C.STONE_CHANCE) {
        this.spawnOne(1);
      }
      if (this.score > this.best) this.best = this.score;
      this.hud.setStats(this.score, this.best, this.level);
      this.hud.bump('score');
      this.refillFoods();
      beep(520 + this.level * 40 + this.combo * 15, 0.09, 'square', 0.09);
      this.foodPulse = 0;
    }

    if (this.powerup && inPickup(this.powerup)) this.pickPowerup();

    if (this.golden && inPickup(this.golden)) {
      const gx = this.golden.x;
      const gy = this.golden.y;
      const gain = this.comboScore(C.GOLDEN_SCORE);
      if (this.score > this.best) this.best = this.score;
      this.hud.setStats(this.score, this.best, this.level);
      this.hud.bump('score');
      this.fx.burst(gx, gy, [0xffd76a, 0xffffff, 0xffb020]);
      this.fx.floatText(gx, gy, `+${gain}`, '#e89b00', true);
      if (this.combo > 1) this.fx.floatText(gx, gy - 0.8, `连击 x${this.combo}`, '#e8721c', true);
      if (gx !== head.x || gy !== head.y) {
        this.fx.pull(gx, gy, head.x, head.y, '#ffc220');
      }
      this.golden = null;
      this.goldenTimer = 25 + Math.random() * 15;
      beep(660, 0.1, 'triangle', 0.12);
      this.time.delayedCall(100, () => beep(880, 0.14, 'triangle', 0.12));
      this.hud.setCombo(this.combo, this.comboTimer / C.COMBO_WINDOW);
      this.hud.bump('combo');
    }

    if (this.gear && inPickup(this.gear)) this.pickGear();

    this.stepEnemy();
    this.stepGoldEnemy();
    this.stepRedEnemy();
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

  spawnEnemy() {
    // 互斥：金蛇或红蛇在场时黑蛇不出
    if (this.goldEnemy || this.redEnemy) {
      this.enemyTimer = 5;
      return;
    }
    const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    for (let t = 0; t < 60; t++) {
      const dir = Phaser.Utils.Array.GetRandom(DIRS);
      const hx = Phaser.Math.Between(0, C.COLS - 1);
      const hy = Phaser.Math.Between(0, C.COLS - 1);
      const cells = [];
      for (let i = 0; i < C.ENEMY_LEN; i++) {
        cells.push({
          x: (hx - dir.x * i + C.COLS * C.ENEMY_LEN) % C.COLS,
          y: (hy - dir.y * i + C.COLS * C.ENEMY_LEN) % C.COLS,
        });
      }
      const ok = cells.every(c => !this.isOccupied(c.x, c.y))
        && this.wrapDist(hx, hy, this.snake[0].x, this.snake[0].y) >= C.ENEMY_MIN_DIST;
      if (ok) {
        this.enemy = { cells, dir, prevCells: cells.map(c => ({ x: c.x, y: c.y })) };
        this.fx.floatText(hx, hy - 0.6, '小黑蛇出现！', '#55556a');
        return;
      }
    }
    this.enemyTimer = 3;
  }

  // 选向：不回头；石头/玩家/自身/道具格扣分，离玩家头越远越好
  enemyChooseDir() {
    const head = this.enemy.cells[0];
    const cur = this.enemy.dir;
    const ph = this.snake[0];
    const pNext = {
      x: (ph.x + this.dir.x + C.COLS) % C.COLS,
      y: (ph.y + this.dir.y + C.COLS) % C.COLS,
    };
    const itemAt = (x, y) => this.foods.some(f => f.x === x && f.y === y)
      || (this.powerup && this.powerup.x === x && this.powerup.y === y)
      || (this.golden && this.golden.x === x && this.golden.y === y)
      || (this.gear && this.gear.x === x && this.gear.y === y);
    let best = cur;
    let bestScore = -Infinity;
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      if (d.x === -cur.x && d.y === -cur.y) continue;
      const nx = (head.x + d.x + C.COLS) % C.COLS;
      const ny = (head.y + d.y + C.COLS) % C.COLS;
      let s = Math.random() * 2;
      if (d.x === cur.x && d.y === cur.y) s += 2;
      if (this.stones.some(t => t.x === nx && t.y === ny)) s -= 1000;
      if (this.snake.some(c => c.x === nx && c.y === ny)) s -= 1000;
      if (this.enemy.cells.some(c => c.x === nx && c.y === ny)) s -= 1000;
      if (nx === pNext.x && ny === pNext.y) s -= 500;
      if (itemAt(nx, ny)) s -= 50;
      s += this.wrapDist(nx, ny, ph.x, ph.y) * 3;
      if (s > bestScore) {
        bestScore = s;
        best = d;
      }
    }
    return best;
  }

  stepEnemy() {
    if (!this.enemy) return;
    const e = this.enemy;
    const ph = this.snake[0];

    // 玩家头已移动完：对头同格 → 比长度；撞身体 → 斧头劈 / 护盾挡 / 玩家死
    if (ph.x === e.cells[0].x && ph.y === e.cells[0].y) {
      this.resolveHeadOn();
      return;
    }
    if (e.cells.some((c, i) => i > 0 && c.x === ph.x && c.y === ph.y)) {
      if (this.isEquipped('axe')) {
        this.fx.floatText(ph.x, ph.y - 0.6, '劈碎黑蛇！', '#e2477f', true);
        this.killEnemy(true);
      } else if (this.effects.shield) {
        this.effects.shield = 0;
        this.hud.setEffects(this.effects);
        this.shieldBreakFx(ph.x, ph.y);
        this.killEnemy(true);
      } else {
        this.gameOver();
      }
      return;
    }
  }

  // 黑蛇按自己的节奏移动（初始速度，不随 level 加速）
  moveEnemy() {
    if (!this.enemy) return;
    const e = this.enemy;
    const ph = this.snake[0];

    e.prevCells = e.cells.map(c => ({ x: c.x, y: c.y }));
    e.dir = this.enemyChooseDir();
    const nh = {
      x: (e.cells[0].x + e.dir.x + C.COLS) % C.COLS,
      y: (e.cells[0].y + e.dir.y + C.COLS) % C.COLS,
    };
    e.cells.unshift(nh);
    e.cells.pop();

    // 对头穿过（双方互换位置）
    if (nh.x === this.prevSnake[0].x && nh.y === this.prevSnake[0].y
      && ph.x === e.prevCells[0].x && ph.y === e.prevCells[0].y) {
      this.resolveHeadOn();
      return;
    }
    // 撞石头 → 死（无分）
    if (this.stones.some(s => s.x === nh.x && s.y === nh.y)) {
      this.killEnemy(false);
      return;
    }
    // 撞玩家：头 → 比长度；身体 → 黑蛇死
    const pi = this.snake.findIndex(s => s.x === nh.x && s.y === nh.y);
    if (pi === 0) this.resolveHeadOn();
    else if (pi > 0) this.killEnemy(true);
  }

  // 头碰头：谁短谁死；等长同归于尽
  resolveHeadOn() {
    const pLen = this.snake.length;
    const eLen = this.enemy.cells.length;
    if (pLen >= eLen) this.killEnemy(true);
    if (pLen <= eLen) this.gameOver();
  }

  killEnemy(byPlayer) {
    const head = this.enemy.cells[0];
    this.fx.burst(head.x, head.y, [0x55556a, 0x9999aa, 0xffffff]);
    if (byPlayer) {
      const gain = this.comboScore(C.ENEMY_SCORE);
      if (this.score > this.best) this.best = this.score;
      this.hud.setStats(this.score, this.best, this.level);
      this.hud.bump('score');
      this.fx.floatText(head.x, head.y - 0.6, `击杀 +${gain}`, '#e89b00', true);
      if (this.combo > 1) {
        this.fx.floatText(head.x, head.y - 1.4, `连击 x${this.combo}`, '#e8721c', this.combo > 2);
        this.hud.setCombo(this.combo, 1);
        this.hud.bump('combo');
      }
      beep(180, 0.15, 'sawtooth', 0.12, 60);
      this.time.delayedCall(100, () => beep(90, 0.2, 'square', 0.1, 45));
    } else {
      this.fx.floatText(head.x, head.y - 0.6, '小黑蛇撞死了', '#8a8a99');
    }
    this.enemy = null;
    this.enemyTimer = C.ENEMY_RESPAWN_MIN + Math.random() * (C.ENEMY_RESPAWN_MAX - C.ENEMY_RESPAWN_MIN);
  }

  // ---- 金色小蛇（精英敌蛇）：8 节、1.2 倍速、限时停留；斧头削 2 节不致死 ----
  spawnGoldEnemy() {
    // 互斥：红蛇在场时金蛇不出
    if (this.redEnemy) {
      this.goldTimer = 5;
      return;
    }
    const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    for (let t = 0; t < 60; t++) {
      const dir = Phaser.Utils.Array.GetRandom(DIRS);
      const hx = Phaser.Math.Between(0, C.COLS - 1);
      const hy = Phaser.Math.Between(0, C.COLS - 1);
      const cells = [];
      for (let i = 0; i < C.GOLD_LEN; i++) {
        cells.push({
          x: (hx - dir.x * i + C.COLS * C.GOLD_LEN) % C.COLS,
          y: (hy - dir.y * i + C.COLS * C.GOLD_LEN) % C.COLS,
        });
      }
      const ok = cells.every(c => !this.isOccupied(c.x, c.y))
        && this.wrapDist(hx, hy, this.snake[0].x, this.snake[0].y) >= C.GOLD_MIN_DIST;
      if (ok) {
        this.goldEnemy = { cells, dir, prevCells: cells.map(c => ({ x: c.x, y: c.y })), stay: C.GOLD_STAY_S };
        this.fx.floatText(hx, hy - 0.6, '金色小蛇出现！', '#e89b00', true);
        // 互斥：金蛇出场，黑蛇撤退
        if (this.enemy) {
          this.fx.floatText(this.enemy.cells[0].x, this.enemy.cells[0].y - 0.6, '黑蛇溜走了！', '#7a8699');
          this.enemy = null;
          this.enemyTimer = C.ENEMY_RESPAWN_MIN + Math.random() * (C.ENEMY_RESPAWN_MAX - C.ENEMY_RESPAWN_MIN);
        }
        return;
      }
    }
    this.goldTimer = 5;
  }

  // 选向同黑蛇，额外躲开黑蛇身体
  goldChooseDir() {
    const g = this.goldEnemy;
    const head = g.cells[0];
    const cur = g.dir;
    const ph = this.snake[0];
    const pNext = {
      x: (ph.x + this.dir.x + C.COLS) % C.COLS,
      y: (ph.y + this.dir.y + C.COLS) % C.COLS,
    };
    const itemAt = (x, y) => this.foods.some(f => f.x === x && f.y === y)
      || (this.powerup && this.powerup.x === x && this.powerup.y === y)
      || (this.golden && this.golden.x === x && this.golden.y === y)
      || (this.gear && this.gear.x === x && this.gear.y === y);
    let best = cur;
    let bestScore = -Infinity;
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      if (d.x === -cur.x && d.y === -cur.y) continue;
      const nx = (head.x + d.x + C.COLS) % C.COLS;
      const ny = (head.y + d.y + C.COLS) % C.COLS;
      let s = Math.random() * 2;
      if (d.x === cur.x && d.y === cur.y) s += 2;
      if (this.stones.some(t => t.x === nx && t.y === ny)) s -= 1000;
      if (this.snake.some(c => c.x === nx && c.y === ny)) s -= 1000;
      if (g.cells.some(c => c.x === nx && c.y === ny)) s -= 1000;
      if (this.enemy && this.enemy.cells.some(c => c.x === nx && c.y === ny)) s -= 1000;
      if (nx === pNext.x && ny === pNext.y) s -= 500;
      if (itemAt(nx, ny)) s -= 50;
      s += this.wrapDist(nx, ny, ph.x, ph.y) * 3;
      if (s > bestScore) {
        bestScore = s;
        best = d;
      }
    }
    return best;
  }

  // 玩家撞金蛇身：斧头削 2 节（≤3 节则杀）/ 护盾挡一次杀蛇 / 否则死
  stepGoldEnemy() {
    if (!this.goldEnemy) return;
    const g = this.goldEnemy;
    const ph = this.snake[0];
    if (ph.x === g.cells[0].x && ph.y === g.cells[0].y) {
      this.resolveGoldHeadOn();
      return;
    }
    const hit = g.cells.some((c, i) => i > 0 && c.x === ph.x && c.y === ph.y);
    if (!hit) return;
    if (this.isEquipped('axe')) {
      if (g.cells.length > 3) {
        g.cells.splice(g.cells.length - 2, 2);
        g.prevCells = g.cells.map(c => ({ x: c.x, y: c.y }));
        this.fx.burst(ph.x, ph.y, [0xffd94a, 0xffffff, 0xe89b00]);
        this.fx.floatText(ph.x, ph.y - 0.6, '斧头削掉 2 节！', '#e2477f', true);
      } else {
        this.fx.floatText(ph.x, ph.y - 0.6, '劈碎金蛇！', '#e2477f', true);
        this.killGoldEnemy(true);
      }
    } else if (this.effects.shield) {
      this.effects.shield = 0;
      this.hud.setEffects(this.effects);
      this.shieldBreakFx(ph.x, ph.y);
      this.killGoldEnemy(true);
    } else {
      this.gameOver();
    }
  }

  moveGoldEnemy() {
    if (!this.goldEnemy) return;
    const g = this.goldEnemy;
    const ph = this.snake[0];

    g.prevCells = g.cells.map(c => ({ x: c.x, y: c.y }));
    g.dir = this.goldChooseDir();
    const nh = {
      x: (g.cells[0].x + g.dir.x + C.COLS) % C.COLS,
      y: (g.cells[0].y + g.dir.y + C.COLS) % C.COLS,
    };
    g.cells.unshift(nh);
    g.cells.pop();

    if (nh.x === this.prevSnake[0].x && nh.y === this.prevSnake[0].y
      && ph.x === g.prevCells[0].x && ph.y === g.prevCells[0].y) {
      this.resolveGoldHeadOn();
      return;
    }
    if (this.stones.some(s => s.x === nh.x && s.y === nh.y)) {
      this.killGoldEnemy(false, '金色小蛇撞石死了');
      return;
    }
    if (this.enemy && this.enemy.cells.some(c => c.x === nh.x && c.y === nh.y)) {
      this.killGoldEnemy(false, '金色小蛇撞上黑蛇');
      return;
    }
    const pi = this.snake.findIndex(s => s.x === nh.x && s.y === nh.y);
    if (pi === 0) this.resolveGoldHeadOn();
    else if (pi > 0) this.killGoldEnemy(true);
  }

  // 头碰头比长度：金蛇 8 节起步，没吃够长别硬碰
  resolveGoldHeadOn() {
    const pLen = this.snake.length;
    const eLen = this.goldEnemy.cells.length;
    if (pLen >= eLen) this.killGoldEnemy(true);
    if (pLen <= eLen) this.gameOver();
  }

  killGoldEnemy(byPlayer, deadText) {
    const head = this.goldEnemy.cells[0];
    this.fx.burst(head.x, head.y, [0xffd94a, 0xffb020, 0xffffff]);
    if (byPlayer) {
      const gain = this.comboScore(C.GOLD_SCORE);
      if (this.score > this.best) this.best = this.score;
      this.hud.setStats(this.score, this.best, this.level);
      this.hud.bump('score');
      this.fx.floatText(head.x, head.y - 0.6, `击杀金蛇 +${gain}`, '#e89b00', true);
      if (this.combo > 1) {
        this.fx.floatText(head.x, head.y - 1.4, `连击 x${this.combo}`, '#e8721c', this.combo > 2);
        this.hud.setCombo(this.combo, 1);
        this.hud.bump('combo');
      }
      beep(520, 0.12, 'triangle', 0.14, 880);
      this.time.delayedCall(90, () => beep(780, 0.16, 'triangle', 0.12, 1100));
    } else {
      this.fx.floatText(head.x, head.y - 0.6, deadText || '金色小蛇死了', '#b8860b');
    }
    this.goldEnemy = null;
    this.goldTimer = C.GOLD_RESPAWN_MIN + Math.random() * (C.GOLD_RESPAWN_MAX - C.GOLD_RESPAWN_MIN);
  }

  goldEscape() {
    const head = this.goldEnemy.cells[0];
    this.fx.floatText(head.x, head.y - 0.6, '金色小蛇逃走了！', '#e89b00', true);
    this.goldEnemy = null;
    this.goldTimer = C.GOLD_RESPAWN_MIN + Math.random() * (C.GOLD_RESPAWN_MAX - C.GOLD_RESPAWN_MIN);
  }

  // ---- 红色猎蛇：主动追头；冲刺咬 3 节（归零才致命，护盾只救命）；诱导撞石/普通撞身自杀也给分 ----
  spawnRedEnemy() {
    const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    for (let t = 0; t < 60; t++) {
      const dir = Phaser.Utils.Array.GetRandom(DIRS);
      const hx = Phaser.Math.Between(0, C.COLS - 1);
      const hy = Phaser.Math.Between(0, C.COLS - 1);
      const cells = [];
      for (let i = 0; i < C.RED_LEN; i++) {
        cells.push({
          x: (hx - dir.x * i + C.COLS * C.RED_LEN) % C.COLS,
          y: (hy - dir.y * i + C.COLS * C.RED_LEN) % C.COLS,
        });
      }
      const ok = cells.every(c => !this.isOccupied(c.x, c.y))
        && this.wrapDist(hx, hy, this.snake[0].x, this.snake[0].y) >= C.RED_MIN_DIST;
      if (ok) {
        this.redEnemy = {
          cells, dir, prevCells: cells.map(c => ({ x: c.x, y: c.y })),
          stun: 0, dashCooldown: C.RED_DASH_INTERVAL_S, dashWarn: 0, dashDir: null, dashLeft: 0,
        };
        this.fx.floatText(hx, hy - 0.6, '红色猎蛇出现！', '#e63b2e', true);
        // 互斥：红蛇出场，黑/金撤退
        if (this.enemy) {
          this.fx.floatText(this.enemy.cells[0].x, this.enemy.cells[0].y - 0.6, '黑蛇溜走了！', '#7a8699');
          this.enemy = null;
          this.enemyTimer = C.ENEMY_RESPAWN_MIN + Math.random() * (C.ENEMY_RESPAWN_MAX - C.ENEMY_RESPAWN_MIN);
        }
        if (this.goldEnemy) {
          this.fx.floatText(this.goldEnemy.cells[0].x, this.goldEnemy.cells[0].y - 0.6, '金蛇溜走了！', '#b8860b');
          this.goldEnemy = null;
          this.goldTimer = C.GOLD_RESPAWN_MIN + Math.random() * (C.GOLD_RESPAWN_MAX - C.GOLD_RESPAWN_MIN);
        }
        return;
      }
    }
    this.redTimer = 5;
  }

  // 猎手选向：离玩家头越近越好；普通移动撞玩家身体是自杀，避开（头除外）
  redChooseDir() {
    const r = this.redEnemy;
    const head = r.cells[0];
    const cur = r.dir;
    const ph = this.snake[0];
    let best = cur;
    let bestScore = -Infinity;
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      if (d.x === -cur.x && d.y === -cur.y) continue;
      const nx = (head.x + d.x + C.COLS) % C.COLS;
      const ny = (head.y + d.y + C.COLS) % C.COLS;
      let s = Math.random() * 2;
      if (d.x === cur.x && d.y === cur.y) s += 1;
      if (this.stones.some(t => t.x === nx && t.y === ny)) s -= 1000;
      if (r.cells.some(c => c.x === nx && c.y === ny)) s -= 1000;
      if (this.snake.some((c, i) => i > 0 && c.x === nx && c.y === ny)) s -= 1000;
      s -= this.wrapDist(nx, ny, ph.x, ph.y) * 3;
      if (s > bestScore) {
        bestScore = s;
        best = d;
      }
    }
    return best;
  }

  // 玩家撞红蛇身：斧头削 3 节+打断冲刺+眩晕（≤3 节则杀）/ 护盾杀蛇 / 否则死
  stepRedEnemy() {
    if (!this.redEnemy) return;
    const r = this.redEnemy;
    const ph = this.snake[0];
    if (ph.x === r.cells[0].x && ph.y === r.cells[0].y) {
      this.resolveRedHeadOn();
      return;
    }
    const hit = r.cells.some((c, i) => i > 0 && c.x === ph.x && c.y === ph.y);
    if (!hit) return;
    if (this.isEquipped('axe')) {
      if (r.cells.length > 3) {
        r.cells.splice(r.cells.length - 3, 3);
        r.prevCells = r.cells.map(c => ({ x: c.x, y: c.y }));
        r.stun = C.RED_STUN_S;
        r.dashWarn = 0;
        r.dashLeft = 0;
        r.dashCooldown = C.RED_DASH_INTERVAL_S;
        this.fx.burst(ph.x, ph.y, [0xe63b2e, 0xffffff, 0xff7a5c]);
        this.fx.floatText(ph.x, ph.y - 0.6, '斧头削掉 3 节！', '#e2477f', true);
      } else {
        this.fx.floatText(ph.x, ph.y - 0.6, '劈碎红蛇！', '#e2477f', true);
        this.killRedEnemy();
      }
    } else if (this.effects.shield) {
      this.effects.shield = 0;
      this.hud.setEffects(this.effects);
      this.shieldBreakFx(ph.x, ph.y);
      this.killRedEnemy();
    } else {
      this.gameOver();
    }
  }

  moveRedEnemy() {
    if (!this.redEnemy) return;
    const r = this.redEnemy;
    if (r.stun > 0) return;
    const ph = this.snake[0];

    r.prevCells = r.cells.map(c => ({ x: c.x, y: c.y }));
    const dashing = r.dashLeft > 0;
    if (dashing) {
      r.dir = r.dashDir;
      r.dashLeft--;
      if (r.dashLeft === 0) r.dashCooldown = C.RED_DASH_INTERVAL_S;
    } else {
      r.dir = this.redChooseDir();
    }
    const nh = {
      x: (r.cells[0].x + r.dir.x + C.COLS) % C.COLS,
      y: (r.cells[0].y + r.dir.y + C.COLS) % C.COLS,
    };
    r.cells.unshift(nh);
    r.cells.pop();

    if (nh.x === this.prevSnake[0].x && nh.y === this.prevSnake[0].y
      && ph.x === r.prevCells[0].x && ph.y === r.prevCells[0].y) {
      this.resolveRedHeadOn();
      return;
    }
    // 撞石（含冲刺）：诱杀也给分
    if (this.stones.some(s => s.x === nh.x && s.y === nh.y)) {
      this.killRedEnemy('诱杀红蛇');
      return;
    }
    const pi = this.snake.findIndex(s => s.x === nh.x && s.y === nh.y);
    if (pi === 0) {
      this.resolveRedHeadOn();
    } else if (pi > 0) {
      if (dashing) {
        // 冲刺咬 3 节（非致命不耗护盾）；咬到归零才致命，护盾只在救命时消耗
        r.dashLeft = 0;
        r.dashCooldown = C.RED_DASH_INTERVAL_S;
        if (this.playerInvuln > 0) return;
        if (this.snake.length - C.RED_BITE_LEN <= 0) {
          if (this.effects.shield) {
            this.effects.shield = 0;
            this.hud.setEffects(this.effects);
            this.shieldBreakFx(nh.x, nh.y);
            this.playerInvuln = C.RED_BITE_INVULN_S;
          } else {
            this.gameOver();
          }
        } else {
          this.snake.splice(this.snake.length - C.RED_BITE_LEN, C.RED_BITE_LEN);
          this.prevSnake = this.snake.map(s => ({ x: s.x, y: s.y }));
          this.playerInvuln = C.RED_BITE_INVULN_S;
          this.fx.burst(nh.x, nh.y, [0xe63b2e, 0xff7a5c, 0xffffff]);
          this.fx.floatText(nh.x, nh.y - 0.6, `被咬掉 ${C.RED_BITE_LEN} 节！`, '#e63b2e', true);
          this.cameras.main.shake(120, 0.006);
          beep(200, 0.15, 'sawtooth', 0.12, 90);
        }
      } else {
        this.killRedEnemy();
      }
    }
  }

  resolveRedHeadOn() {
    const pLen = this.snake.length;
    const eLen = this.redEnemy.cells.length;
    if (pLen >= eLen) this.killRedEnemy();
    if (pLen <= eLen) this.gameOver();
  }

  // 红蛇任何死法都给分（含诱导撞石/普通撞身/护盾反杀）
  killRedEnemy(deadText) {
    const head = this.redEnemy.cells[0];
    this.fx.burst(head.x, head.y, [0xe63b2e, 0xff7a5c, 0xffffff]);
    const gain = this.comboScore(C.RED_SCORE);
    if (this.score > this.best) this.best = this.score;
    this.hud.setStats(this.score, this.best, this.level);
    this.hud.bump('score');
    this.fx.floatText(head.x, head.y - 0.6, `${deadText || '击杀红蛇'} +${gain}`, '#e63b2e', true);
    if (this.combo > 1) {
      this.fx.floatText(head.x, head.y - 1.4, `连击 x${this.combo}`, '#e8721c', this.combo > 2);
      this.hud.setCombo(this.combo, 1);
      this.hud.bump('combo');
    }
    beep(400, 0.12, 'sawtooth', 0.12, 160);
    this.time.delayedCall(90, () => beep(240, 0.16, 'square', 0.1, 90));
    this.redEnemy = null;
    this.redTimer = C.RED_RESPAWN_MIN + Math.random() * (C.RED_RESPAWN_MAX - C.RED_RESPAWN_MIN);
  }

  makeEnemyVisuals() {
    this.enemyVis = [];
    for (let i = 0; i < C.ENEMY_LEN; i++) {
      const key = i === 0 ? 'snake_head' : i === C.ENEMY_LEN - 1 ? 'snake_tail' : 'snake_body';
      const size = this.cell * (i === 0 ? 1.12 : 1.1);
      const depth = i === 0 ? 2.8 : 2.2;
      const main = this.add.image(0, 0, key)
        .setDisplaySize(size, size).setDepth(depth).setTint(0x55556a).setVisible(false).setMask(this.boardMask);
      const copy = this.add.image(0, 0, key)
        .setDisplaySize(size, size).setDepth(depth).setTint(0x55556a).setVisible(false).setMask(this.boardMask);
      this.enemyVis.push({ main, copy });
    }
  }

  makeGoldVisuals() {
    this.goldVis = [];
    for (let i = 0; i < C.GOLD_LEN; i++) {
      const key = i === 0 ? 'snake_head_gold' : i === C.GOLD_LEN - 1 ? 'snake_tail_gold' : 'snake_body_gold';
      const size = this.cell * (i === 0 ? 1.12 : 1.1);
      const depth = i === 0 ? 2.9 : 2.3;
      const main = this.add.image(0, 0, key)
        .setDisplaySize(size, size).setDepth(depth).setVisible(false).setMask(this.boardMask);
      const copy = this.add.image(0, 0, key)
        .setDisplaySize(size, size).setDepth(depth).setVisible(false).setMask(this.boardMask);
      this.goldVis.push({ main, copy });
    }
  }

  makeRedVisuals() {
    this.redVis = [];
    for (let i = 0; i < C.RED_LEN; i++) {
      const key = i === 0 ? 'snake_head_red' : i === C.RED_LEN - 1 ? 'snake_tail_red' : 'snake_body_red';
      const size = this.cell * (i === 0 ? 1.12 : 1.1);
      const depth = i === 0 ? 2.9 : 2.3;
      const main = this.add.image(0, 0, key)
        .setDisplaySize(size, size).setDepth(depth).setVisible(false).setMask(this.boardMask);
      const copy = this.add.image(0, 0, key)
        .setDisplaySize(size, size).setDepth(depth).setVisible(false).setMask(this.boardMask);
      this.redVis.push({ main, copy });
    }
  }

  renderEnemy(mix) {
    if (!this.enemy) {
      for (const pair of this.enemyVis) {
        pair.main.setVisible(false);
        pair.copy.setVisible(false);
      }
      return;
    }
    let prevP = null;
    for (let i = 0; i < this.enemy.cells.length; i++) {
      const pair = this.enemyVis[i];
      const p = this.lerpCell(this.enemy.prevCells[i] || this.enemy.cells[i], this.enemy.cells[i], mix);
      pair.copy.setVisible(false);
      if (i === 0) {
        const ang = Math.atan2(this.enemy.dir.y, this.enemy.dir.x) * 180 / Math.PI - 90;
        pair.main.setAngle(ang);
        pair.copy.setAngle(ang);
      } else if (i === this.enemy.cells.length - 1 && prevP) {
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
      this.eachWrap(p, (gx, gy, k) => {
        const img = k === 0 ? pair.main : pair.copy;
        const pos = this.fx.px(gx, gy);
        img.setPosition(pos.x, pos.y).setVisible(true);
      });
      prevP = p;
    }
  }

  // 金蛇长度可变（斧头削节），尾帧按当前长度动态取
  renderGoldEnemy(mix) {
    if (!this.goldEnemy) {
      for (const pair of this.goldVis) {
        pair.main.setVisible(false);
        pair.copy.setVisible(false);
      }
      return;
    }
    const g = this.goldEnemy;
    let prevP = null;
    for (let i = 0; i < g.cells.length; i++) {
      const pair = this.goldVis[i];
      const tex = i === 0 ? 'snake_head_gold' : i === g.cells.length - 1 ? 'snake_tail_gold' : 'snake_body_gold';
      pair.main.setTexture(tex);
      pair.copy.setTexture(tex);
      const p = this.lerpCell(g.prevCells[i] || g.cells[i], g.cells[i], mix);
      pair.copy.setVisible(false);
      if (i === 0) {
        const ang = Math.atan2(g.dir.y, g.dir.x) * 180 / Math.PI - 90;
        pair.main.setAngle(ang);
        pair.copy.setAngle(ang);
      } else if (i === g.cells.length - 1 && prevP) {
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
      this.eachWrap(p, (gx, gy, k) => {
        const img = k === 0 ? pair.main : pair.copy;
        const pos = this.fx.px(gx, gy);
        img.setPosition(pos.x, pos.y).setVisible(true);
      });
      prevP = p;
    }
    for (let j = g.cells.length; j < this.goldVis.length; j++) {
      this.goldVis[j].main.setVisible(false);
      this.goldVis[j].copy.setVisible(false);
    }
  }

  // 红蛇长度可变（斧头削节）；蓄力预警时头部红闪
  renderRedEnemy(mix) {
    if (!this.redEnemy) {
      for (const pair of this.redVis) {
        pair.main.setVisible(false);
        pair.copy.setVisible(false);
      }
      return;
    }
    const r = this.redEnemy;
    let prevP = null;
    for (let i = 0; i < r.cells.length; i++) {
      const pair = this.redVis[i];
      const tex = i === 0 ? 'snake_head_red' : i === r.cells.length - 1 ? 'snake_tail_red' : 'snake_body_red';
      pair.main.setTexture(tex);
      pair.copy.setTexture(tex);
      const p = this.lerpCell(r.prevCells[i] || r.cells[i], r.cells[i], mix);
      pair.copy.setVisible(false);
      if (i === 0) {
        const ang = Math.atan2(r.dir.y, r.dir.x) * 180 / Math.PI - 90;
        pair.main.setAngle(ang);
        pair.copy.setAngle(ang);
        if (r.dashWarn > 0) {
          const on = Math.sin(this.foodPulse * 30) > 0;
          pair.main.setAlpha(on ? 1 : 0.3);
          pair.copy.setAlpha(on ? 1 : 0.3);
        } else {
          pair.main.setAlpha(1);
          pair.copy.setAlpha(1);
        }
      } else if (i === r.cells.length - 1 && prevP) {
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
      this.eachWrap(p, (gx, gy, k) => {
        const img = k === 0 ? pair.main : pair.copy;
        const pos = this.fx.px(gx, gy);
        img.setPosition(pos.x, pos.y).setVisible(true);
      });
      prevP = p;
    }
    for (let j = r.cells.length; j < this.redVis.length; j++) {
      this.redVis[j].main.setVisible(false);
      this.redVis[j].copy.setVisible(false);
    }
  }

  // ---- 物品图片同步 ----
  createItemImg(item) {
    // 道具类型 → 贴图键（规则名 double 对应素材 power_x3）
    const POWERUP_KEYS = { slow: 'power_slow', double: 'power_x3', shield: 'power_shield' };
    let key = 'fruit';
    if (this.stones.includes(item)) key = 'stone';
    else if (item === this.powerup) key = POWERUP_KEYS[item.type];
    else if (item === this.golden) key = 'fruit_gold';
    else if (this.gear === item) key = `gear_${item.type}`;
    const shadow = this.add.image(0, 0, 'shadow')
      .setDisplaySize(this.cell * 0.9, this.cell * 0.38)
      .setDepth(0.5);
    const img = this.add.image(0, 0, key)
      .setDisplaySize(this.cell * 0.88, this.cell * 0.88)
      .setDepth(1);
    img.shadow = shadow;
    return img;
  }

  syncItemVisuals() {
    if (!this.itemImgs) this.itemImgs = new Map();
    const items = [...this.foods, ...this.stones];
    if (this.powerup) items.push(this.powerup);
    if (this.golden) items.push(this.golden);
    if (this.gear) items.push(this.gear);
    for (const [item, img] of this.itemImgs) {
      if (!items.includes(item)) {
        img.shadow?.destroy();
        img.destroy();
        this.itemImgs.delete(item);
      }
    }
    for (const item of items) {
      if (!this.itemImgs.has(item)) this.itemImgs.set(item, this.createItemImg(item));
    }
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

  renderWorld() {
    const effStep = this.stepMs * (this.effects.slow > 0 ? C.SLOW_FACTOR : 1);
    const mix = this.state === 'playing' ? Math.min(1, this.accum / effStep) : 1;

    let prevP = null;
    for (let i = 0; i < this.snake.length; i++) {
      const p = this.lerpCell(this.prevSnake[i] || this.snake[i], this.snake[i], mix);
      if (i === 0) {
        this.headPair[1].setVisible(false);
        this.eachWrap(p, (gx, gy, k) => {
          if (this.headPair[k]) {
            this.headPair[k].setVisible(true);
            this.updateHeadFace(this.headPair[k], gx, gy);
          }
        });
      } else {
        const pair = this.bodyPairAt(i);
        const isTail = i === this.snake.length - 1;
        const tex = isTail ? 'snake_tail' : 'snake_body';
        pair.main.setTexture(tex);
        pair.copy.setTexture(tex);
        pair.copy.setVisible(false);
        // 尾巴尖端朝行进反方向：取与前一节的连线方向（帧基准朝下，同蛇头约定）
        if (isTail && prevP) {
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
        this.eachWrap(p, (gx, gy, k) => {
          const img = k === 0 ? pair.main : pair.copy;
          const pos = this.fx.px(gx, gy);
          img.setPosition(pos.x, pos.y).setVisible(true);
        });
      }
      prevP = p;
    }

    // 隐藏超出当前蛇长的对象池段（重开 / 护盾截尾后的尸体残留）
    for (let j = this.snake.length - 1; j < this.bodyPool.length; j++) {
      this.bodyPool[j].main.setVisible(false);
      this.bodyPool[j].copy.setVisible(false);
    }

    // 被红蛇咬后的无敌期：玩家全身闪烁
    const invAlpha = this.playerInvuln > 0 ? (Math.sin(this.foodPulse * 30) > 0 ? 1 : 0.35) : 1;
    for (const h of this.headPair) h.setAlpha(invAlpha);
    for (const b of this.bodyPool) {
      b.main.setAlpha(invAlpha);
      b.copy.setAlpha(invAlpha);
    }

    this.renderEnemy(this.state === 'playing' ? Math.min(1, this.enemyAccum / C.BASE_STEP_MS) : 1);
    this.renderGoldEnemy(this.state === 'playing'
      ? Math.min(1, this.goldAccum / (C.BASE_STEP_MS / C.GOLD_SPEED_FACTOR)) : 1);
    this.renderRedEnemy(this.state === 'playing' && this.redEnemy
      ? Math.min(1, this.redAccum / (this.redEnemy.dashLeft > 0 ? C.RED_DASH_STEP_MS : C.BASE_STEP_MS)) : 1);

    for (const [item, img] of this.itemImgs) {
      let dx = 0;
      let dy = 0;
      if (this.foods.includes(item) || item === this.golden) {
        const pull = this.magnetPullOffset(item.x, item.y);
        if (pull) {
          dx = pull.ox;
          dy = pull.oy;
        }
      }
      const pos = this.fx.px(item.x, item.y);
      img.setPosition(pos.x + dx, pos.y + dy);
      img.shadow.setPosition(pos.x + dx, pos.y + dy + this.cell * 0.3);
      if (item === this.golden && item.ttl < 3) {
        img.setAlpha(Math.sin(this.foodPulse * 9) > -0.2 ? 1 : 0.3);
      } else if ((item === this.powerup || item === this.gear) && item.ttl < 2.5) {
        img.setAlpha(Math.sin(item.ttl * 14) > -0.2 ? 1 : 0.3);
      } else {
        img.setAlpha(1);
      }
      if (item === this.golden) {
        const s = this.cell * 0.88 * (1 + Math.sin(this.foodPulse * 2.4) * 0.06);
        img.setDisplaySize(s, s);
      }
    }
  }

  // ---- 计时：效果 / 连击 / 各类 TTL（对齐 legacy updateEffects）----
  updateTimers(dt) {
    const sec = dt / 1000;
    if (this.effects.slow > 0) this.effects.slow = Math.max(0, this.effects.slow - sec);
    if (this.effects.double > 0) this.effects.double = Math.max(0, this.effects.double - sec);
    if (this.comboTimer > 0) {
      this.comboTimer -= sec;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }
    if (this.playerInvuln > 0) this.playerInvuln = Math.max(0, this.playerInvuln - sec);
    this.foodPulse += dt * 0.004;

    if (!this.enemy) {
      this.enemyTimer -= sec;
      if (this.enemyTimer <= 0) this.spawnEnemy();
    }

    if (this.goldEnemy) {
      this.goldEnemy.stay -= sec;
      if (this.goldEnemy.stay <= 0) this.goldEscape();
    } else if (!this.redEnemy) {
      this.goldTimer -= sec;
      if (this.goldTimer <= 0) this.spawnGoldEnemy();
    }

    // 红蛇：眩晕 / 蓄力预警 / 冲刺冷却
    if (this.redEnemy) {
      const r = this.redEnemy;
      if (r.stun > 0) r.stun = Math.max(0, r.stun - sec);
      if (r.dashLeft > 0) {
        // 冲刺中，冷却在冲刺结束时重置
      } else if (r.dashWarn > 0) {
        r.dashWarn -= sec;
        if (r.dashWarn <= 0) {
          r.dashWarn = 0;
          r.dashLeft = C.RED_DASH_CELLS;
        }
      } else if (r.stun <= 0) {
        r.dashCooldown -= sec;
        if (r.dashCooldown <= 0) {
          r.dashWarn = C.RED_DASH_WARN_S;
          // 锁定玩家方向主轴（环面最近方向）
          let dx = this.snake[0].x - r.cells[0].x;
          let dy = this.snake[0].y - r.cells[0].y;
          if (dx > C.COLS / 2) dx -= C.COLS;
          else if (dx < -C.COLS / 2) dx += C.COLS;
          if (dy > C.COLS / 2) dy -= C.COLS;
          else if (dy < -C.COLS / 2) dy += C.COLS;
          r.dashDir = Math.abs(dx) >= Math.abs(dy)
            ? { x: Math.sign(dx) || 1, y: 0 }
            : { x: 0, y: Math.sign(dy) || 1 };
          this.fx.floatText(r.cells[0].x, r.cells[0].y - 0.6, '红蛇蓄力！', '#e63b2e', true);
        }
      }
    } else {
      this.redTimer -= sec;
      if (this.redTimer <= 0) this.spawnRedEnemy();
    }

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
    this.hud.setCombo(this.combo, this.comboTimer / C.COMBO_WINDOW);
    this.syncItemVisuals();
  }

  // ---- 主循环 ----
  update(time, delta) {
    const dt = Math.min(100, delta);
    if (this.state === 'playing') {
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - dt);
      } else {
        this.accum += dt;
        const effStep = this.stepMs * (this.effects.slow > 0 ? C.SLOW_FACTOR : 1);
        while (this.accum >= effStep) {
          this.accum -= effStep;
          this.step();
          if (this.state !== 'playing') break;
        }
        // 小黑蛇固定初始速度，不随 level 加速
        if (this.enemy) {
          this.enemyAccum += dt;
          while (this.enemyAccum >= C.BASE_STEP_MS) {
            this.enemyAccum -= C.BASE_STEP_MS;
            this.moveEnemy();
            if (this.state !== 'playing' || !this.enemy) break;
          }
        } else {
          this.enemyAccum = 0;
        }
        // 金色小蛇 1.2 倍速
        const goldStep = C.BASE_STEP_MS / C.GOLD_SPEED_FACTOR;
        if (this.goldEnemy) {
          this.goldAccum += dt;
          while (this.goldAccum >= goldStep) {
            this.goldAccum -= goldStep;
            this.moveGoldEnemy();
            if (this.state !== 'playing' || !this.goldEnemy) break;
          }
        } else {
          this.goldAccum = 0;
        }
        // 红色猎蛇：常速同黑蛇，冲刺时每格 70ms
        if (this.redEnemy) {
          this.redAccum += dt;
          while (this.redEnemy) {
            const rs = this.redEnemy.dashLeft > 0 ? C.RED_DASH_STEP_MS : C.BASE_STEP_MS;
            if (this.redAccum < rs) break;
            this.redAccum -= rs;
            this.moveRedEnemy();
            if (this.state !== 'playing') break;
          }
        } else {
          this.redAccum = 0;
        }
      }
    } else {
      this.accum = 0;
      this.enemyAccum = 0;
      this.goldAccum = 0;
      this.redAccum = 0;
    }
    this.updateTimers(dt);
    this.fx.update(dt);
    this.renderWorld();
  }

  bindInput() {
    const DIRS = {
      ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
    };
    this.input.keyboard.on('keydown', (e) => {
      if (e.code === 'Space') {
        if (this.state === 'start') this.startGame();
        else if (this.state !== 'over') this.togglePause();
        return;
      }
      if (e.code === 'KeyR') {
        this.startGame();
        return;
      }
      if (e.code === 'Escape') {
        this.scene.start('Menu');
        return;
      }
      const d = DIRS[e.code];
      if (!d) return;
      ensureAudio();
      if (this.state === 'start') {
        this.startGame();
      } else if (this.state === 'playing') {
        const last = this.dirQueue.length ? this.dirQueue[this.dirQueue.length - 1] : this.dir;
        if ((d.x !== last.x || d.y !== last.y) && this.dirQueue.length < 2) {
          this.dirQueue.push(d);
        }
      }
    });
  }
}
