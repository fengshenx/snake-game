import Phaser from 'phaser';
import { displayText } from '../ui/hud.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    const { width, height } = this.scale;

    // 放射光芒背景（design.md §7 菜单背景）
    this.add.image(width / 2, height * 0.62, 'sunburst')
      .setDisplaySize(Math.max(width, height) * 1.6, Math.max(width, height) * 1.6);

    // 底部草地丘陵（装饰物落地，不再漂浮；暗绿描边坡沿）
    const hill = this.add.graphics();
    hill.fillStyle(0x3a8c28, 1);
    hill.fillEllipse(width / 2, height * 1.11, width * 1.5, height * 0.56);
    hill.fillStyle(0x8ed84a, 1);
    hill.fillEllipse(width / 2, height * 1.125, width * 1.5, height * 0.56);

    // 白云带（顶部两朵 + 右上角一朵小的）
    for (const [cx, cy, s] of [[width * 0.16, height * 0.13, 560], [width * 0.84, height * 0.09, 460], [width * 0.55, height * 0.05, 300]]) {
      const img = this.add.image(cx, cy, 'cloud').setDisplaySize(s, s / 2).setAlpha(0.95);
      this.tweens.add({
        targets: img, x: cx + 40,
        duration: 7000 + s * 6, yoyo: true, repeat: -1, ease: 'sine.inOut',
      });
    }

    // 标题：超大卡通字 + 微倾 + 呼吸浮动
    const title = displayText(this, width / 2, height * 0.21, '贪吃蛇 · 街机版', 168)
      .setOrigin(0.5).setAngle(-3);
    this.tweens.add({
      targets: title, y: height * 0.21 - 12,
      duration: 1400, yoyo: true, repeat: -1, ease: 'sine.inOut',
    });
    displayText(this, width / 2, height * 0.345, '可爱卡通 · 明亮街机风', 46).setOrigin(0.5);

    this.makeButton(width / 2, height * 0.51, '经典模式', () => this.scene.start('Classic'));
    this.makeButton(width / 2, height * 0.645, '无尽模式', () => this.scene.start('Rogue'));
    this.makeButton(width / 2, height * 0.78, '排行榜', () => this.scene.start('Leaderboard'));

    displayText(this, width / 2, height * 0.9, '方向键 / WASD 移动 · 空格开始 · P 暂停 · R 重开', 34).setOrigin(0.5);

    // 地面装饰：全饱和 + 脚下软阴影（蛇 mascot 在右下角探头）
    const props = [
      ['deco_lollipop', 0.09, 0.86, 210, -10],
      ['fruit', 0.21, 0.925, 150, 6],
      ['fruit_gold', 0.77, 0.93, 140, -5],
      ['snake_head', 0.9, 0.87, 290, -8],
    ];
    for (const [key, fx, fy, size, angle] of props) {
      const x = width * fx;
      const y = height * fy;
      this.add.image(x, y + size * 0.42, 'shadow')
        .setDisplaySize(size * 0.9, size * 0.3).setAlpha(0.9);
      const img = this.add.image(x, y, key).setDisplaySize(size, size).setAngle(angle);
      this.tweens.add({
        targets: img, y: y - size * 0.05, angle: angle + 3,
        duration: 1600 + fx * 900, yoyo: true, repeat: -1, ease: 'sine.inOut',
      });
    }

    // 空中漂浮装饰（全饱和，少量）
    for (const [key, fx, fy, size] of [['power_x3', 0.07, 0.38, 170], ['gear_axe', 0.9, 0.36, 180]]) {
      const img = this.add.image(width * fx, height * fy, key).setDisplaySize(size, size);
      this.tweens.add({
        targets: img, y: img.y + 34, angle: 10,
        duration: 1900, yoyo: true, repeat: -1, ease: 'sine.inOut',
      });
    }

    this.input.keyboard.on('keydown-ENTER', () => this.scene.start('Classic'));
    this.input.keyboard.on('keydown-SPACE', () => this.scene.start('Classic'));
  }

  makeButton(x, y, label, onClick) {
    const c = this.add.container(0, 0);
    const bg = this.add.image(x, y, 'btn_wide');
    bg.setDisplaySize(720, 144);
    const txt = displayText(this, x, y - 8, label, 54).setOrigin(0.5);
    c.add([bg, txt]);

    if (!onClick) {
      // 禁用态：降饱和压暗（design.md §5.1）
      bg.setTint(0x9aa3a7);
      txt.setAlpha(0.55);
      return;
    }

    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => {
      this.tweens.add({ targets: c, y: -10, duration: 90, ease: 'back.out' });
    });
    bg.on('pointerout', () => {
      this.tweens.add({ targets: c, y: 0, duration: 90 });
    });
    bg.on('pointerdown', () => {
      this.tweens.add({ targets: c, y: 5, duration: 60 });
    });
    bg.on('pointerup', () => {
      this.tweens.add({ targets: c, y: 0, duration: 110, ease: 'back.out' });
      onClick();
    });
  }
}
