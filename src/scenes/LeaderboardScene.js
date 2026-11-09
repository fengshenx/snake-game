import Phaser from 'phaser';
import { displayText } from '../ui/hud.js';
import { getScores } from '../core/leaderboard.js';
import { createScoreBoard } from '../ui/scoreBoard.js';

// 本地排行榜 Top100：滚动榜单（滚轮/拖动）+ 菜单同族背景
export class LeaderboardScene extends Phaser.Scene {
  constructor() {
    super('Leaderboard');
  }

  create() {
    const { width: W, height: H } = this.scale;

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

    const title = displayText(this, W / 2, 108, '排行榜', 108).setOrigin(0.5);
    this.tweens.add({ targets: title, y: 100, duration: 1500, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    displayText(this, W / 2, 196, '本地 Top 100 · 滚轮或拖动查看', 36).setOrigin(0.5);

    this.mode = 'classic';
    this.modeTabs = [];
    for (const [mode, label, dx] of [['classic', '经典模式', -240], ['rogue', '无尽模式', 240]]) {
      const bg = this.add.image(W / 2 + dx, 300, 'btn_wide').setDisplaySize(400, 96);
      const txt = displayText(this, W / 2 + dx, 294, label, 44).setOrigin(0.5);
      this.modeTabs.push({ mode, bg, txt });
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerup', () => this.setMode(mode));
    }
    this.setMode('classic');

    this.makeBackButton(W / 2, H - 100);
    this.input.keyboard.on('keydown-ESC', () => this.scene.start('Menu'));
  }

  setMode(mode) {
    this.mode = mode;
    for (const t of this.modeTabs) {
      t.bg.setTint(t.mode === mode ? 0xffffff : 0x9aa3a7);
      t.txt.setAlpha(t.mode === mode ? 1 : 0.6);
    }
    this.board?.destroy();
    this.board = null;
    if (this.emptyHint) { this.emptyHint.destroy(); this.emptyHint = null; }
    const { width: W, height: H } = this.scale;
    getScores(mode).then(list => {
      if (this.mode !== mode) return;
      if (!list.length) {
        this.emptyHint = displayText(this, W / 2, H * 0.55, '这个模式还没有记录，去玩一局吧！', 48).setOrigin(0.5);
        return;
      }
      this.board = createScoreBoard(this, {
        x: W / 2 - 580, y: 380, entries: list, visibleRows: 9,
      });
    });
    this.events.once('shutdown', () => this.board?.destroy());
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
