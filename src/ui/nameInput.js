import Phaser from 'phaser';
import { displayText } from './hud.js';

// 游戏内名字输入卡：贴纸输入框 + 闪烁光标 + 确定钮；隐藏 input 代理支持中文 IME
// 调用方负责场景切换时 destroy()；输入期间通过 scene.nameEntryOpen 屏蔽游戏快捷键
export function createNameInput(scene, { x, y, initial = '', onSubmit }) {
  scene.nameEntryOpen = true;
  const ui = scene.add.container(x, y).setDepth(40);

  const card = scene.add.graphics();
  card.fillStyle(0x9c7a48, 1);
  card.fillRoundedRect(-330, -140, 660, 340, 34);
  card.fillGradientStyle(0xffffff, 0xffffff, 0xffeed6, 0xffeed6, 1);
  card.fillRoundedRect(-340, -150, 660, 340, 34);
  card.lineStyle(6, 0x5a3210, 1);
  card.strokeRoundedRect(-340, -150, 660, 340, 34);
  ui.add(card);

  ui.add(displayText(scene, 0, -106, '设置名字', 48).setOrigin(0.5));

  const box = scene.add.graphics();
  box.fillStyle(0xffffff, 1);
  box.fillRoundedRect(-240, -60, 480, 88, 22);
  box.lineStyle(5, 0xe89b00, 1);
  box.strokeRoundedRect(-240, -60, 480, 88, 22);
  ui.add(box);

  const nameText = scene.add.text(0, -16, '', {
    fontFamily: 'sans-serif', fontSize: '44px', color: '#5a3210', fontStyle: 'bold',
  }).setOrigin(0.5);
  ui.add(nameText);
  const cursor = scene.add.rectangle(0, -16, 4, 48, 0xe89b00);
  ui.add(cursor);
  scene.tweens.add({ targets: cursor, alpha: 0, duration: 420, yoyo: true, repeat: -1 });

  const refresh = (val) => {
    nameText.setText(val || '玩家');
    nameText.setColor(val ? '#5a3210' : '#c9b18a');
    cursor.x = nameText.width / 2 + 10;
  };
  refresh(initial);

  const btnBg = scene.add.image(0, 116, 'btn_wide').setDisplaySize(320, 92);
  const btnTxt = displayText(scene, 0, 110, '确定', 42).setOrigin(0.5);
  ui.add([btnBg, btnTxt]);

  const input = document.createElement('input');
  input.maxLength = 12;
  input.value = initial;
  input.style.cssText = 'position:fixed;left:50%;top:62%;transform:translateX(-50%);'
    + 'opacity:0.01;width:260px;font-size:30px;z-index:-1;border:none;outline:none;background:transparent';
  document.body.appendChild(input);
  input.focus();
  input.select();

  const submit = () => {
    const name = input.value.trim() || '玩家';
    input.remove();
    ui.destroy(true);
    scene.nameEntryOpen = false;
    onSubmit(name);
  };
  input.addEventListener('input', () => refresh(input.value));
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') submit();
  });
  btnBg.setInteractive({ useHandCursor: true });
  btnBg.on('pointerup', submit);
  box.setInteractive(new Phaser.Geom.Rectangle(-240, -60, 480, 88), Phaser.Geom.Rectangle.Contains);
  box.on('pointerup', () => input.focus());

  return ui;
}
