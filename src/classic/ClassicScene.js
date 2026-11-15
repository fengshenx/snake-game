import Phaser from 'phaser';
import * as C from '../core/constants.js';
import { beep, ensureAudio } from '../core/audio.js';
import { EffectManager } from '../fx/effects.js';
import { Hud, displayText } from '../ui/hud.js';
import { EnemyManager } from './enemies/index.js';
import { qualifies, addScore } from '../core/leaderboard.js';
import { Ceremony } from './ceremony.js';
import { createHelpDialog } from '../ui/helpDialog.js';

// 经典模式：规则与 legacy/classic-v1.html 一一对应（常量见 core/constants.js）
export class ClassicScene extends Phaser.Scene {
  constructor(key = 'Classic') {
    super(key);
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
    this.enemies = new EnemyManager(this);
    this.enemies.makeVisuals();
    this.makeOverlay();

    this.best = Number(localStorage.getItem(this.bestKey())) || 0;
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
    this.add.text(x + 24, 130, '本局构筑', {
      fontFamily: 'sans-serif', fontSize: '34px', color: '#5a3210', fontStyle: 'bold',
    }).setDepth(5);
    this.sideHint = this.add.text(x + 24, 210, '经典模式 · 纯粹街机\n\n无强化、无技能\n刷新你的最高分\n\n点左上角 ? 查看玩法', {
      fontFamily: 'sans-serif', fontSize: '28px', color: '#8a6a40', lineSpacing: 12,
    }).setDepth(5);
  }

  // 帮助内容（帮助按钮 Dialog 展示；无尽模式覆盖追加）
  helpSections() {
    return [
      { heading: '操作', color: '#2b8fd6', lines: [
        '方向键 / WASD 移动 · 空格 开始',
        'P 暂停 · R 重新开始 · ESC 返回菜单',
      ] },
      { heading: '规则', color: '#3f9a34', lines: [
        '撞到自己或石头才结束，可以穿墙',
        '吃果子涨分，8 秒内连吃有连击加成',
        '金苹果 +50，限时消失',
      ] },
      { heading: '道具与装备', color: '#e89b00', lines: [
        '磁铁：面前三格拾取',
        '斧头：撞石头直接劈碎',
        '护盾：挡一次致命伤害',
      ] },
      { heading: '敌蛇（同场至多一条）', color: '#e63b2e', lines: [
        '小黑蛇 +200：会躲你，撞它身体会死',
        '金色小蛇 +800：更快，18 秒逃走，斧头削两节',
        '红色抢食蛇 +500：抢你的果子长大，两斧劈死',
        '头碰头谁短谁死，斧头可劈它们',
      ] },
    ];
  }

  openHelp() {
    if (this.helpOpen) return;
    this.helpOpen = true;
    this.prevState = this.state;
    if (this.state === 'playing') this.state = 'help';
    this.helpDialog = createHelpDialog(this, {
      sections: this.helpSections(),
      onClose: () => {
        this.helpOpen = false;
        this.helpDialog = null;
        if (this.state === 'help') this.state = this.prevState;
      },
    });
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
    // 帮助按钮：btn_round + 问号
    const hb = this.add.image(326, 72, 'btn_round').setDisplaySize(108, 108).setDepth(6);
    const q = displayText(this, 326, 68, '?', 62).setOrigin(0.5).setDepth(7);
    hb.setInteractive({ useHandCursor: true });
    hb.on('pointerover', () => { hb.setScale(hb.scaleX * 1.06); q.setScale(q.scaleX * 1.06); });
    hb.on('pointerout', () => { hb.setScale(108 / hb.width); q.setScale(1); });
    hb.on('pointerup', () => this.openHelp());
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
    // 收窄的贴纸卡片（明显窄于棋盘），投影 + 渐变 + 描边 + 顶部高光
    const pw = 760;
    const ph = 560;
    const px = width / 2 - pw / 2;
    const py = height * 0.22;
    const panelG = this.add.graphics();
    panelG.fillStyle(0x9c7a48, 1);
    panelG.fillRoundedRect(px + 10, py + 12, pw, ph, 44);
    panelG.fillGradientStyle(0xffffff, 0xffffff, 0xffeed6, 0xffeed6, 1);
    panelG.fillRoundedRect(px, py, pw, ph, 44);
    panelG.lineStyle(8, 0x5a3210, 1);
    panelG.strokeRoundedRect(px, py, pw, ph, 44);
    panelG.fillStyle(0xffffff, 0.75);
    panelG.fillRoundedRect(px + 22, py + 14, pw - 44, 16, 8);
    this.overlayTitle = displayText(this, width / 2, height * 0.32, '', 76).setOrigin(0.5);
    // 超大分数（仅结算态显示，计数滚动）
    this.overlayScore = displayText(this, width / 2, height * 0.47, '', 150).setOrigin(0.5);
    this.overlayInfo = this.add.text(width / 2, height * 0.60, '', {
      fontFamily: 'sans-serif', fontSize: '40px', color: '#5a3210', align: 'center',
      lineSpacing: 14,
    }).setOrigin(0.5);
    this.overlayHint = this.add.text(width / 2, height * 0.85, '', {
      fontFamily: 'sans-serif', fontSize: '32px', color: '#ffffff',
      stroke: '#2a4a70', strokeThickness: 8,
    }).setOrigin(0.5);
    this.overlay.add([dim, panelG, this.overlayTitle, this.overlayScore, this.overlayInfo, this.overlayHint]);
  }

  showOverlay(name) {
    if (!name) {
      this.overlay.setVisible(false);
      return;
    }
    this.overlay.setVisible(true);
    this.overlayScore.setVisible(name === 'over');
    // 入场：卡片淡入 + 标题弹入
    this.overlay.setAlpha(0);
    this.tweens.add({ targets: this.overlay, alpha: 1, duration: 220 });
    this.overlayTitle.setScale(1.6);
    this.tweens.add({ targets: this.overlayTitle, scale: 1, duration: 320, ease: 'back.out' });
    if (name === 'start') {
      this.overlayTitle.setText('贪吃蛇 · 经典模式');
      this.overlayInfo.setText('撞到自己或石头才结束 · 可以穿墙\n别碰小黑蛇的身体，击杀 +200');
      this.overlayHint.setText('按 空格 / 方向键 开始');
    } else if (name === 'paused') {
      this.overlayTitle.setText('暂停');
      this.overlayInfo.setText('');
      this.overlayHint.setText('按 P 继续');
    } else if (name === 'over') {
      this.overlayTitle.setText(this.isNewBest ? '新纪录！' : '游戏结束');
      this.overlayInfo.setText(`最高分 ${this.best}`);
      this.overlayHint.setText('按 R 重新开始 · ESC 返回菜单');
      // 分数从 0 滚动到终值
      const counter = { v: 0 };
      this.tweens.add({
        targets: counter, v: this.score, duration: 650, ease: 'cubic.out',
        onUpdate: () => this.overlayScore.setText(`${Math.round(counter.v)}`),
      });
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
    this.maxCombo = 0;
    this.foods = [];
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
    this.fx.clear();
    if (this.ceremony) {
      this.ceremony.destroy();
      this.ceremony = null;
    }
    this.renderWorld();
  }

  startGame() {
    ensureAudio();
    this.reset();
    this.state = 'playing';
    this.showOverlay(null);
    this.accum = 0;
  }

  gameOver() {
    this.state = 'over';
    if (this.score > this.best) {
      this.best = this.score;
      this.isNewBest = true;
      localStorage.setItem(this.bestKey(), String(this.best));
    }
    this.hud.setStats(this.score, this.best, this.level);
    this.showOverlay('over');
    beep(300, 0.15, 'square', 0.1, 120);
    this.time.delayedCall(150, () => beep(200, 0.35, 'square', 0.1, 70));
    this.maybeLeaderboard();
  }

  // 进榜流程：先入榜（显示"未命名"），仪式页从第 1 名滚到名次，常驻按钮随时改名
  async maybeLeaderboard() {
    const score = this.score;
    const mode = this.mode || 'classic';
    if (this.state !== 'over' || !(await qualifies(score, mode))) return;
    if (this.state !== 'over') return;
    const entry = {
      name: '未命名', score, level: this.level, maxCombo: this.maxCombo, date: Date.now(), mode,
    };
    const rank = await addScore(entry);
    if (this.state !== 'over') return;
    this.ceremony = new Ceremony(this, rank, entry);
  }

  // 空格技能：经典无技能，无尽模式覆盖为时停
  onSkill() {}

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
    return Phaser.Utils.Array.GetRandom(free);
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
      type: Phaser.Utils.Array.GetRandom(C.POWERUP_TYPES),
      ttl: C.POWERUP_TTL * this.ttlScale(),
    };
  }

  spawnGear() {
    const missing = C.EQUIP_TYPES.filter(t => !this.isEquipped(t));
    if (!missing.length) return;
    const spot = this.pickFreeSpot();
    if (!spot) return;
    this.gear = { x: spot.x, y: spot.y, type: Phaser.Utils.Array.GetRandom(missing), ttl: C.GEAR_LIFETIME * this.ttlScale() };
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
    this.onFoodEaten();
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
    beep(340, 0.12, 'sawtooth', 0.08, 620);
  }

  pickPowerup() {
    const { type, x, y } = this.powerup;
    this.applyPowerup(type);
    const colors = type === 'slow' ? [0x7ec8ff, 0xffffff]
      : type === 'double' ? [0xffc220, 0xffffff]
        : [0xff9fc0, 0xffffff];
    this.fx.burst(x, y, colors);
    this.powerup = null;
    beep(440, 0.08, 'triangle', 0.1);
    this.time.delayedCall(90, () => beep(660, 0.12, 'triangle', 0.1));
    this.combo++;
    this.comboTimer = this.comboWindow();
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
    this.extendPickup(pickupCells, head);

    const eatenFoods = this.foods.filter(inPickup);
    if (eatenFoods.length) this.foods = this.foods.filter(f => !inPickup(f));
    const grow = eatenFoods.length;

    // 石头障碍：斧头可劈碎，护盾可破石保命，否则撞上就死
    const stoneHit = this.stones.findIndex(s => s.x === head.x && s.y === head.y);
    if (stoneHit >= 0) {
      const st = this.stones[stoneHit];
      if (this.useAxe()) {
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

    if (hitIndex >= 0 && !(this.selfInvuln > 0)) {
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
    // 长度上限：经典无上限，无尽 40 节封顶（到顶吃果照得分不再变长）
    const cap = this.maxLength();
    if (this.snake.length > cap) this.snake.length = cap;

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
      this.stepMs = Math.max(C.MIN_STEP_MS,
        Math.round((C.BASE_STEP_MS - (this.level - 1) * C.STEP_SPEEDUP) * this.stepScale()));
      this.onLevelUp(this.level);
      if (this.level >= C.STONE_START_LEVEL && this.stones.length < C.STONE_MAX && Math.random() < C.STONE_CHANCE * this.stoneScale()) {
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
      const gain = this.comboScore(this.goldenBase());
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
      this.hud.setCombo(this.combo, this.comboTimer / this.comboWindow());
      this.hud.bump('combo');
    }

    if (this.gear && inPickup(this.gear)) this.pickGear();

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

    this.enemies.render(this.state === 'playing');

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
        this.enemies.move(dt);
      }
    } else {
      this.accum = 0;
      this.enemies.clearAccum();
    }
    // 计时只在对局中推进；开始/暂停/结算冻结，食物脉动照常呼吸
    if (this.state === 'playing') this.updateTimers(dt);
    else if (this.state !== 'draft' && this.state !== 'help') this.foodPulse += dt * 0.004;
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
      if (this.nameEntryOpen || this.helpOpen) return;
      if (e.code === 'Space') {
        if (this.state === 'start') this.startGame();
        else if (this.state === 'playing') this.onSkill();
        return;
      }
      if (e.code === 'KeyP') {
        if (this.state === 'playing' || this.state === 'paused') this.togglePause();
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
