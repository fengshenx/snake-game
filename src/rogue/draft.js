import Phaser from 'phaser';
import { displayText } from '../ui/hud.js';

// 三选一抽卡：暗场 + 三张贴纸卡，点击或按 1/2/3 选择
export function createDraft(scene, { options, onPick }) {
  const { width: W, height: H } = scene.scale;
  const c = scene.add.container(0, 0).setDepth(50);
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x10233a, 0.72);
  c.add(dim);
  c.add(displayText(scene, W / 2, H * 0.17, '选择一张强化', 84).setOrigin(0.5));
  c.add(displayText(scene, W / 2, H * 0.26, '点击卡片或按 1 / 2 / 3', 34).setOrigin(0.5));

  let done = false;
  const pick = (b) => {
    if (done) return;
    done = true;
    scene.input.keyboard.off('keydown', onKey);
    c.destroy(true);
    onPick(b);
  };
  const onKey = (e) => {
    const i = { Digit1: 0, Digit2: 1, Digit3: 2 }[e.code];
    if (i !== undefined && options[i]) pick(options[i]);
  };
  scene.input.keyboard.on('keydown', onKey);

  options.forEach((b, i) => {
    const x = W / 2 + (i - 1) * 460;
    const y = H * 0.58;
    const card = scene.add.container(x, y);
    const g = scene.add.graphics();
    g.fillStyle(0x9c7a48, 1);
    g.fillRoundedRect(-190 + 8, -250 + 10, 380, 500, 32);
    g.fillStyle(0xfff8e8, 1);
    g.fillRoundedRect(-190, -250, 380, 500, 32);
    g.lineStyle(6, 0x5a3210, 1);
    g.strokeRoundedRect(-190, -250, 380, 500, 32);
    g.fillStyle(Phaser.Display.Color.HexStringToColor(b.color).color, 1);
    g.fillRoundedRect(-166, -226, 332, 130, 22);
    card.add(g);
    card.add(displayText(scene, 0, -162, b.name, 54).setOrigin(0.5));
    card.add(scene.add.text(0, 40, b.desc, {
      fontFamily: 'sans-serif', fontSize: '34px', color: '#5a3210',
      align: 'center', wordWrap: { width: 320 }, lineSpacing: 12,
    }).setOrigin(0.5));
    card.add(displayText(scene, 0, 200, `${i + 1}`, 44).setOrigin(0.5));
    card.setScale(0.7);
    card.setAlpha(0);
    scene.tweens.add({
      targets: card, scale: 1, alpha: 1, y: y - 14,
      duration: 300, delay: i * 110, ease: 'back.out',
    });
    g.setInteractive(new Phaser.Geom.Rectangle(-190, -250, 380, 500), Phaser.Geom.Rectangle.Contains);
    g.on('pointerover', () => scene.tweens.add({ targets: card, y: y - 34, duration: 100 }));
    g.on('pointerout', () => scene.tweens.add({ targets: card, y: y - 14, duration: 100 }));
    g.on('pointerup', () => pick(b));
    c.add(card);
  });
  return {
    destroy() {
      scene.input.keyboard.off('keydown', onKey);
      if (!done) { done = true; c.destroy(true); }
    },
  };
}
