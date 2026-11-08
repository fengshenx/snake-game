import Phaser from 'phaser';
import { displayText } from '../ui/hud.js';
import { getScores } from '../core/leaderboard.js';

// 本地排行榜：贴纸主卡 + 前三金银铜奖牌行 + 名次徽章 + 逐行滑入（design.md 贴纸体系）
export class LeaderboardScene extends Phaser.Scene {
  constructor() {
    super('Leaderboard');
  }

  create() {
    const { width: W, height: H } = this.scale;

    // 背景与首页同族：天空 + 云 + 底部草地丘陵
    this.add.image(W / 2, H / 2, 'sky').setDisplaySize(W, H).setDepth(-5);
    for (const [cx, cy, s] of [[W * 0.14, H * 0.10, 480], [W * 0.86, H * 0.07, 420]]) {
      const img = this.add.image(cx, cy, 'cloud').setDisplaySize(s, s / 2).setAlpha(0.95).setDepth(-4);
      this.tweens.add({ targets: img, x: cx + 40, duration: 8000, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    }
    const hill = this.add.graphics().setDepth(-3);
    hill.fillStyle(0x3a8c28, 1);
    hill.fillEllipse(W / 2, H * 1.16, W * 1.5, H * 0.5);
    hill.fillStyle(0x8ed84a, 1);
    hill.fillEllipse(W / 2, H * 1.175, W * 1.5, H * 0.5);

    // 标题组：三层大字 + 副标
    const title = displayText(this, W / 2, 108, '排行榜', 108).setOrigin(0.5);
    this.tweens.add({ targets: title, y: 100, duration: 1500, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    displayText(this, W / 2, 196, '本地 Top 20', 40).setOrigin(0.5);

    const cardX = W / 2 - 580;
    const cardY = 250;
    const cardW = 1160;
    const rowH = 74;

    getScores().then(list => {
      const cardH = Math.max(1, list.length) * rowH + 110;
      // 贴纸主卡：右下投影 + 白渐变 + 深棕描边 + 顶部高光
      const card = this.add.graphics();
      card.fillStyle(0x9c7a48, 1);
      card.fillRoundedRect(cardX + 10, cardY + 12, cardW, cardH, 34);
      card.fillGradientStyle(0xffffff, 0xffffff, 0xffeed6, 0xffeed6, 1);
      card.fillRoundedRect(cardX, cardY, cardW, cardH, 34);
      card.lineStyle(7, 0x5a3210, 1);
      card.strokeRoundedRect(cardX, cardY, cardW, cardH, 34);
      card.fillStyle(0xffffff, 0.75);
      card.fillRoundedRect(cardX + 24, cardY + 14, cardW - 48, 18, 9);

      if (!list.length) {
        displayText(this, W / 2, cardY + 130, '还没有记录，去玩一局吧！', 52).setOrigin(0.5);
        this.add.image(W / 2 + 400, cardY + 120, 'snake_head').setDisplaySize(130, 130).setAngle(12);
        return;
      }

      // 表头
      const headStyle = { fontFamily: 'sans-serif', fontSize: '30px', color: '#9c7a48', fontStyle: 'bold' };
      this.add.text(cardX + 128, cardY + 46, '名字', headStyle);
      this.add.text(cardX + 560, cardY + 46, '分数', headStyle);
      this.add.text(cardX + 810, cardY + 46, '等级', headStyle);
      this.add.text(cardX + 972, cardY + 46, '连击', headStyle);

      list.forEach((e, i) => this.makeRow(e, i, cardX, cardY + 92 + i * rowH, cardW, rowH));
    });

    this.makeBackButton(W / 2, H - 100);
    this.input.keyboard.on('keydown-ESC', () => this.scene.start('Menu'));
  }

  makeRow(e, i, cardX, y, cardW, rowH) {
    const row = this.add.container(cardX + cardW + 160, y);
    const top3 = i < 3;
    // 前三行卡底色：金 / 银 / 铜；其余白行
    const bgColors = [0xffe9a8, 0xe8eef4, 0xf0c8a0];
    const g = this.add.graphics();
    g.fillStyle(top3 ? bgColors[i] : 0xffffff, top3 ? 1 : 0.65);
    g.fillRoundedRect(20, 0, cardW - 40, rowH - 10, 20);
    if (top3) {
      g.lineStyle(4, 0x5a3210, 0.9);
      g.strokeRoundedRect(20, 0, cardW - 40, rowH - 10, 20);
    }
    row.add(g);

    const color = top3 ? '#5a3210' : '#7a5a30';
    const style = {
      fontFamily: 'sans-serif', fontSize: top3 ? '36px' : '32px',
      color, fontStyle: top3 ? 'bold' : 'normal',
    };

    // 名次：前三奖牌，其余棕色圆徽章
    if (top3) {
      const key = ['medal_gold', 'medal_silver', 'medal_bronze'][i];
      row.add(this.add.image(66, rowH / 2 - 6, key).setDisplaySize(56, 76));
    } else {
      const badge = this.add.graphics();
      badge.fillStyle(0xc9a06a, 1);
      badge.fillCircle(66, rowH / 2 - 5, 24);
      row.add(badge);
      row.add(this.add.text(66, rowH / 2 - 5, `${i + 1}`, {
        fontFamily: 'sans-serif', fontSize: '28px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5));
    }

    row.add(this.add.text(128, 12, e.name, style));
    row.add(this.add.text(560, 12, `${e.score}`, style));
    row.add(this.add.text(810, 14, `Lv.${e.level}`, { ...style, fontSize: '30px' }));
    row.add(this.add.text(972, 14, `x${e.maxCombo}`, { ...style, fontSize: '30px' }));

    this.tweens.add({
      targets: row, x: cardX, duration: 320, ease: 'back.out', delay: 150 + i * 55,
    });
  }

  makeBackButton(x, y) {
    const c = this.add.container(0, 0);
    const bg = this.add.image(x, y, 'btn_wide');
    bg.setDisplaySize(520, 120);
    const txt = displayText(this, x, y - 6, '返回', 50).setOrigin(0.5);
    c.add([bg, txt]);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => this.tweens.add({ targets: c, y: -8, duration: 90, ease: 'back.out' }));
    bg.on('pointerout', () => this.tweens.add({ targets: c, y: 0, duration: 90 }));
    bg.on('pointerup', () => this.scene.start('Menu'));
  }
}
