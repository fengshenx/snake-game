import { withRules } from './rules.js';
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
export class ClassicScene extends withRules(Phaser.Scene) {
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
    this.resetRound();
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

  // ---- 输入 ----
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
