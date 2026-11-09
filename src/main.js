import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { ClassicScene } from './classic/ClassicScene.js';
import { RogueScene } from './rogue/RogueScene.js';
import { LeaderboardScene } from './scenes/LeaderboardScene.js';

// 渲染基准 2048×1280（Retina 下按 1024×640 CSS 显示，保证清晰度），FIT 自适应窗口
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 2048,
  height: 1280,
  backgroundColor: '#2fa8e0',
  render: {
    antialias: true,
    // sprite 从 ~370px 缩到 ~50px 显示，mipmap 消除大幅缩放的采样毛刺
    mipmapFilter: 'LINEAR_MIPMAP_LINEAR',
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, MenuScene, ClassicScene, RogueScene, LeaderboardScene],
});
