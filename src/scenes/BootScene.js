import Phaser from 'phaser';
import { ASSETS } from '../assets.js';
import { bakeAll } from '../fx/art.js';
import { displayText } from '../ui/hud.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    const { width, height } = this.scale;

    // 天空渐变底（素材未加载，用 graphics 直接画）
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x2fa8e0, 0x2fa8e0, 0x8fe0f5, 0x8fe0f5, 1);
    bg.fillRect(0, 0, width, height);

    displayText(this, width / 2, height / 2 - 96, '加载中…', 60).setOrigin(0.5);

    // 进度条：圆角槽 + 描边 + 草地绿渐变填充 + 高光（design.md §5.2）
    const bx = width / 2 - 380;
    const by = height / 2 - 24;
    const slot = this.add.graphics();
    slot.fillStyle(0xe8d8b8, 1);
    slot.fillRoundedRect(bx, by, 760, 48, 24);
    slot.lineStyle(6, 0x5a3210, 1);
    slot.strokeRoundedRect(bx, by, 760, 48, 24);
    const fill = this.add.graphics();
    const drawFill = (v) => {
      fill.clear();
      if (v <= 0) return;
      const w = Math.max(32, 744 * v);
      fill.fillGradientStyle(0x8ed84a, 0x8ed84a, 0x4aa832, 0x4aa832, 1);
      fill.fillRoundedRect(bx + 8, by + 8, w, 32, 16);
      fill.fillStyle(0xffffff, 0.45);
      fill.fillRoundedRect(bx + 18, by + 13, Math.max(10, w - 20), 9, 4);
    };

    this.load.on('progress', drawFill);

    for (const a of ASSETS) {
      this.load.image(a.key, a.path);
    }
  }

  create() {
    bakeAll(this);
    this.scene.start('Menu');
  }
}
