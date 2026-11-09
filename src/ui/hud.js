import Phaser from 'phaser';
import { COMBO_WINDOW, EQUIP_NAMES } from '../core/constants.js';

// 三层数值字：白填充 + 深蓝粗描边 + 右下投影（design.md §6）
export function displayText(scene, x, y, text, size, color = '#ffffff') {
  const t = scene.add.text(x, y, text, {
    fontFamily: 'sans-serif',
    fontSize: `${size}px`,
    color,
    fontStyle: 'bold',
    stroke: '#2a4a70',
    strokeThickness: Math.max(6, size * 0.14),
  });
  t.setShadow(4, 4, 'rgba(26,42,64,0.6)', 0, true, true);
  return t;
}

const CARD_BORDER = 0x5a3210;
const CARD_SHADOW = 0x9c7a48;
const CARD_RADIUS = 24;

// 贴纸卡片：实心右下投影 + 圆角白卡 + 深棕描边 + 顶部高光（design.md §5.2）
function stickerCard(g, x, y, w, h, r, faceTop = 0xffffff, faceBottom = 0xffeed6) {
  g.fillStyle(CARD_SHADOW, 1);
  g.fillRoundedRect(x + 8, y + 10, w, h, r);
  g.fillGradientStyle(faceTop, faceTop, faceBottom, faceBottom, 1);
  g.fillRoundedRect(x, y, w, h, r);
  g.lineStyle(5, CARD_BORDER, 1);
  g.strokeRoundedRect(x, y, w, h, r);
  g.fillStyle(0xffffff, 0.75);
  g.fillRoundedRect(x + 18, y + 9, w - 36, Math.min(16, h * 0.18), 8);
}

// 左侧 HUD：分数卡、连击徽章、效果栏、装备栏（贴纸卡片风）
export class Hud {
  constructor(scene, x, y) {
    this.scene = scene;
    this.build(x, y);
  }

  card(x, y, w, h, label, valueColor, valSize = 76, labSize = 26) {
    stickerCard(this.scene.add.graphics(), x, y, w, h, CARD_RADIUS);
    const lab = this.scene.add.text(x + 28, y + 16, label, {
      fontFamily: 'sans-serif', fontSize: `${labSize}px`, color: '#8a6a48', fontStyle: 'bold',
    });
    const val = displayText(this.scene, x + w / 2, y + h / 2 + 14, '0', valSize, valueColor)
      .setOrigin(0.5);
    return { lab, val };
  }

  build(x, y) {
    const s = this.scene;
    // IA：主分数（视觉主角）→ BEST/LEVEL 并排次级卡 → 连击徽章 → 状态卡（效果+装备）
    this.scoreCard = this.card(x, y, 420, 150, 'SCORE', '#f0577f', 96);
    this.bestCard = this.card(x, y + 170, 202, 110, 'BEST', '#e89b00', 54, 22);
    this.levelCard = this.card(x + 218, y + 170, 202, 110, 'LEVEL', '#1c8ad6', 54, 22);

    // 连击徽章：金橙胶囊 + 绿色圆角进度条（design.md §5.2 进度条规范）
    const cy = y + 300;
    const bw = 420;
    const bh = 96;
    const badge = s.add.graphics();
    badge.fillStyle(CARD_SHADOW, 1);
    badge.fillRoundedRect(x + 8, cy + 10, bw, bh, bh / 2);
    badge.fillGradientStyle(0xffe066, 0xffe066, 0xe89b00, 0xe89b00, 1);
    badge.fillRoundedRect(x, cy, bw, bh, bh / 2);
    badge.lineStyle(5, 0x9c5a00, 1);
    badge.strokeRoundedRect(x, cy, bw, bh, bh / 2);
    badge.fillStyle(0xffffff, 0.5);
    badge.fillRoundedRect(x + 30, cy + 12, bw - 60, 14, 7);
    this.comboBg = badge;
    this.comboLabel = s.add.text(x + bw / 2, cy + 36, '连击 x1', {
      fontFamily: 'sans-serif', fontSize: '42px', color: '#7a4000', fontStyle: 'bold',
    }).setOrigin(0.5);
    const barY = cy + bh - 26;
    const slot = s.add.graphics();
    slot.fillStyle(0xe8d8b8, 1);
    slot.fillRoundedRect(x + 30, barY, bw - 60, 14, 7);
    slot.lineStyle(3, 0x9c5a00, 0.7);
    slot.strokeRoundedRect(x + 30, barY, bw - 60, 14, 7);
    this.comboFillBg = slot;
    // 填充条画在自身原点，scaleX 以左缘为锚
    this.comboFill = s.add.graphics({ x: x + 30, y: barY });
    this.comboFill.fillGradientStyle(0x8ed84a, 0x8ed84a, 0x4aa832, 0x4aa832, 1);
    this.comboFill.fillRoundedRect(0, 0, bw - 60, 14, 7);
    this.comboGroup = [this.comboBg, this.comboLabel, this.comboFillBg, this.comboFill];
    this.comboGroup.forEach(o => o.setVisible(false));

    // 状态卡：效果栏 + 装备栏合为一张贴纸卡
    stickerCard(s.add.graphics(), x, y + 416, 420, 290, CARD_RADIUS);
    const ey = y + 436;
    s.add.text(x + 28, ey, 'EFFECTS', {
      fontFamily: 'sans-serif', fontSize: '26px', color: '#8a6a48', fontStyle: 'bold',
    });
    this.effectText = s.add.text(x + 28, ey + 38, '吃到道具获得增益', {
      fontFamily: 'sans-serif', fontSize: '32px', color: '#5a3210',
    });

    // 装备栏
    const qy = y + 540;
    s.add.text(x + 28, qy, 'EQUIP', {
      fontFamily: 'sans-serif', fontSize: '26px', color: '#8a6a48', fontStyle: 'bold',
    });
    this.slotsX = x + 20;
    this.slotsY = qy + 34;
    this.slotBgs = [];
    this.slotTexts = [];
    for (let i = 0; i < 2; i++) {
      const sx = this.slotsX + i * 200;
      this.slotBgs.push(s.add.graphics());
      this.drawSlot(i, false);
      const txt = s.add.text(sx + 90, this.slotsY + 46, '—', {
        fontFamily: 'sans-serif', fontSize: '38px', color: '#8a6a48', fontStyle: 'bold',
      }).setOrigin(0.5);
      this.slotTexts.push(txt);
    }
  }

  drawSlot(i, active) {
    const g = this.slotBgs[i];
    const sx = this.slotsX + i * 200;
    const sy = this.slotsY;
    g.clear();
    g.fillStyle(CARD_SHADOW, 1);
    g.fillRoundedRect(sx + 6, sy + 8, 180, 92, 20);
    g.fillGradientStyle(0xffffff, 0xffffff, 0xffeed6, 0xffeed6, 1);
    g.fillRoundedRect(sx, sy, 180, 92, 20);
    g.lineStyle(5, active ? 0x1c8ad6 : CARD_BORDER, 1);
    g.strokeRoundedRect(sx, sy, 180, 92, 20);
    g.fillStyle(0xffffff, 0.75);
    g.fillRoundedRect(sx + 14, sy + 8, 180 - 28, 13, 6);
  }

  setStats(score, best, level) {
    this.scoreCard.val.setText(String(score));
    this.bestCard.val.setText(String(best));
    this.levelCard.val.setText(String(level));
  }

  bump(which) {
    const map = { score: this.scoreCard.val, combo: this.comboLabel, equip: this.slotTexts };
    const target = map[which];
    const objs = Array.isArray(target) ? target : [target];
    for (const o of objs) {
      this.scene.tweens.add({
        targets: o,
        scale: { from: 1.25, to: 1 },
        duration: 180,
        ease: 'back.out',
      });
    }
  }

  setCombo(combo, ratio) {
    if (combo > 1 && ratio > 0) {
      this.comboGroup.forEach(o => o.setVisible(true));
      this.comboLabel.setText(`连击 x${combo}`);
      this.comboFill.scaleX = Math.max(0.001, ratio);
    } else {
      this.comboGroup.forEach(o => o.setVisible(false));
    }
  }

  setEffects(effects) {
    const parts = [];
    if (effects.slow > 0) parts.push(`减速 ${Math.ceil(effects.slow)}s`);
    if (effects.double > 0) parts.push(`三倍 ${Math.ceil(effects.double)}s`);
    if (effects.shield > 0) parts.push(effects.shield > 1 ? `护盾 x${effects.shield}` : '护盾');
    this.effectText.setText(parts.length ? parts.join('  ·  ') : '吃到道具获得增益');
    this.effectText.setColor(parts.length ? '#1c8ad6' : '#5a3210');
  }

  setEquips(equips) {
    this.slotTexts.forEach((txt, i) => {
      const type = equips[i];
      txt.setText(type ? EQUIP_NAMES[type] : '—');
      txt.setColor(type ? '#1c8ad6' : '#8a6a48');
      this.drawSlot(i, !!type);
    });
  }
}
