import Phaser from 'phaser';
import { displayText } from './hud.js';

// 帮助弹窗：暗场 + 贴纸大卡 + 分节内容 + 关闭按钮（ESC/空格/点击暗场同效）
// sections: [{ heading, color, lines: string[] }]
export function createHelpDialog(scene, { sections, onClose }) {
  const { width: W, height: H } = scene.scale;
  const c = scene.add.container(0, 0).setDepth(60);
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x10233a, 0.7).setInteractive();
  c.add(dim);

  const cw = 860;
  const ch = 980;
  const cx = W / 2 - cw / 2;
  const cy = H / 2 - ch / 2;
  const card = scene.add.container(0, 0);
  const g = scene.add.graphics();
  g.fillStyle(0x9c7a48, 1);
  g.fillRoundedRect(cx + 10, cy + 12, cw, ch, 36);
  g.fillGradientStyle(0xffffff, 0xffffff, 0xffeed6, 0xffeed6, 1);
  g.fillRoundedRect(cx, cy, cw, ch, 36);
  g.lineStyle(6, 0x5a3210, 1);
  g.strokeRoundedRect(cx, cy, cw, ch, 36);
  g.fillStyle(0xffffff, 0.75);
  g.fillRoundedRect(cx + 22, cy + 12, cw - 44, 18, 9);
  card.add(g);
  card.add(displayText(scene, W / 2, cy + 72, '怎么玩', 64).setOrigin(0.5));

  let y = cy + 150;
  for (const sec of sections) {
    const bar = scene.add.graphics();
    bar.fillStyle(Phaser.Display.Color.HexStringToColor(sec.color || '#e8721c').color, 1);
    bar.fillRoundedRect(cx + 48, y + 6, 14, 34, 7);
    card.add(bar);
    card.add(scene.add.text(cx + 80, y, sec.heading, {
      fontFamily: 'sans-serif', fontSize: '34px', color: '#5a3210', fontStyle: 'bold',
    }));
    y += 54;
    card.add(scene.add.text(cx + 80, y, sec.lines.join('\n'), {
      fontFamily: 'sans-serif', fontSize: '27px', color: '#6a4a26', lineSpacing: 10,
    }));
    y += sec.lines.length * 42 + 26;
  }

  const bw = 340;
  const bh = 96;
  const by = cy + ch - 90;
  const btnBg = scene.add.image(W / 2, by, 'btn_wide').setDisplaySize(bw, bh);
  const btnTxt = displayText(scene, W / 2, by - 6, '知道了', 42).setOrigin(0.5);
  card.add([btnBg, btnTxt]);
  card.add(scene.add.text(W / 2, by + 62, 'ESC / 空格 关闭', {
    fontFamily: 'sans-serif', fontSize: '24px', color: '#8a6a40',
  }).setOrigin(0.5));
  btnBg.setInteractive({ useHandCursor: true });
  btnBg.on('pointerup', () => close());
  dim.on('pointerup', () => close());

  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    scene.input.keyboard.off('keydown', onKey);
    c.destroy(true);
    onClose();
  }
  function onKey(e) {
    if (['Escape', 'Space', 'KeyP', 'Enter'].includes(e.code)) close();
  }
  scene.input.keyboard.on('keydown', onKey);

  card.setScale(0.92);
  card.setAlpha(0);
  scene.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 220, ease: 'back.out' });
  c.add(card);
  return { close };
}
