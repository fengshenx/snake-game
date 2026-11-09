import Phaser from 'phaser';

// 可滚动榜单组件：贴纸主卡 + 前三奖牌行 + 名次徽章；滚轮/拖动滚动，右侧滚动条
// 首页与颁奖仪式共用
export function createScoreBoard(scene, { x, y, width = 1160, rowH = 74, visibleRows = 10, entries, highlightDate, parent }) {
  const viewRows = Math.max(1, Math.min(entries.length || 1, visibleRows));
  const cardH = viewRows * rowH + 110;
  const viewH = viewRows * rowH;
  const listY = y + 92;

  const card = scene.add.graphics();
  card.fillStyle(0x9c7a48, 1);
  card.fillRoundedRect(x + 10, y + 12, width, cardH, 34);
  card.fillGradientStyle(0xffffff, 0xffffff, 0xffeed6, 0xffeed6, 1);
  card.fillRoundedRect(x, y, width, cardH, 34);
  card.lineStyle(7, 0x5a3210, 1);
  card.strokeRoundedRect(x, y, width, cardH, 34);
  card.fillStyle(0xffffff, 0.75);
  card.fillRoundedRect(x + 24, y + 14, width - 48, 18, 9);

  const headStyle = { fontFamily: 'sans-serif', fontSize: '30px', color: '#9c7a48', fontStyle: 'bold' };
  const heads = [
    scene.add.text(x + 128, y + 46, '名字', headStyle),
    scene.add.text(x + 560, y + 46, '分数', headStyle),
    scene.add.text(x + 810, y + 46, '等级', headStyle),
    scene.add.text(x + 972, y + 46, '连击', headStyle),
  ];

  const listC = scene.add.container(x, listY);

  const nameTexts = new Map();
  const rows = [];
  entries.forEach((e, i) => {
    const row = scene.add.container(0, i * rowH);
    rows.push(row);
    const top3 = i < 3;
    const bgColors = [0xffe9a8, 0xe8eef4, 0xf0c8a0];
    const g = scene.add.graphics();
    g.fillStyle(top3 ? bgColors[i] : 0xffffff, 1);
    g.fillRoundedRect(20, 0, width - 40, rowH - 10, 20);
    if (top3) {
      g.lineStyle(4, 0x5a3210, 0.9);
      g.strokeRoundedRect(20, 0, width - 40, rowH - 10, 20);
    } else {
      g.lineStyle(2, 0xe8d4ae, 1);
      g.strokeRoundedRect(20, 0, width - 40, rowH - 10, 20);
    }
    if (e.date === highlightDate) {
      g.fillStyle(0xffd94a, 1);
      g.fillRoundedRect(20, 0, width - 40, rowH - 10, 20);
      g.lineStyle(4, 0xe89b00, 1);
      g.strokeRoundedRect(20, 0, width - 40, rowH - 10, 20);
    }
    row.add(g);

    const style = {
      fontFamily: 'sans-serif', fontSize: top3 ? '36px' : '32px',
      color: '#5a3210', fontStyle: top3 ? 'bold' : 'normal',
    };
    if (top3) {
      const key = ['medal_gold', 'medal_silver', 'medal_bronze'][i];
      row.add(scene.add.image(66, rowH / 2 - 6, key).setDisplaySize(56, 76));
    } else {
      const badge = scene.add.graphics();
      badge.fillStyle(0xc9a06a, 1);
      badge.fillCircle(66, rowH / 2 - 5, 24);
      row.add(badge);
      row.add(scene.add.text(66, rowH / 2 - 5, `${i + 1}`, {
        fontFamily: 'sans-serif', fontSize: '28px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5));
    }
    const name = e.name.length > 10 ? `${e.name.slice(0, 10)}…` : e.name;
    const nameText = scene.add.text(128, 12, name, style);
    nameTexts.set(e.id, nameText);
    row.add(nameText);
    row.add(scene.add.text(560, 12, `${e.score}`, style));
    row.add(scene.add.text(810, 14, `Lv.${e.level}`, { ...style, fontSize: '30px' }));
    row.add(scene.add.text(972, 14, `x${e.maxCombo}`, { ...style, fontSize: '30px' }));
    listC.add(row);
  });

  // 滚动条
  const maxOffset = Math.max(0, entries.length - viewRows);
  const track = scene.add.rectangle(x + width - 26, listY + viewH / 2, 8, viewH, 0xc9b18a, 0.4);
  const handleH = maxOffset > 0 ? Math.max(50, viewH * viewRows / entries.length) : 0;
  const handle = scene.add.rectangle(x + width - 26, listY, 12, handleH || 0.001, 0x9c7a48, 0.95).setVisible(maxOffset > 0);
  track.setVisible(maxOffset > 0);

  let offset = 0;
  const setOffset = (v) => {
    offset = Phaser.Math.Clamp(v, 0, maxOffset);
    listC.y = listY - offset * rowH;
    // 行可见性过滤：只显示完整落在窗口内的行，保证内容绝不跑出框体
    rows.forEach((row, i) => {
      const top = i * rowH - offset * rowH;
      row.setVisible(top >= -1 && top + rowH <= viewH + 1);
    });
    if (maxOffset > 0) {
      handle.y = listY + (offset / maxOffset) * (viewH - handleH) + handleH / 2;
    }
  };
  setOffset(0);

  const onWheel = (p, over, dx, dy) => setOffset(offset + dy / rowH * 2);
  scene.input.on('wheel', onWheel);

  // 拖动滚动
  let dragStart = null;
  const zone = scene.add.zone(x + width / 2, listY + viewH / 2, width - 40, viewH).setInteractive();
  zone.on('pointerdown', (p) => { dragStart = { y: p.y, offset }; });
  zone.on('pointermove', (p) => {
    if (dragStart && p.isDown) setOffset(dragStart.offset - (p.y - dragStart.y) / rowH);
  });
  zone.on('pointerup', () => { dragStart = null; });
  zone.on('pointerout', () => { dragStart = null; });

  const all = [card, listC, track, handle, zone, ...heads];
  if (parent) parent.add(all);

  return {
    scrollToIndex(i, animate = false) {
      const target = Phaser.Math.Clamp(i - viewRows / 2 + 0.5, 0, maxOffset);
      if (!animate) {
        setOffset(target);
        return;
      }
      const st = { v: offset };
      scene.tweens.add({
        targets: st, v: target,
        duration: Math.min(2600, 500 + Math.abs(target - offset) * 150),
        ease: 'cubic.out',
        onUpdate: () => setOffset(st.v),
      });
    },
    updateName(id, name) {
      const t = nameTexts.get(id);
      if (t) t.setText(name.length > 10 ? `${name.slice(0, 10)}…` : name);
    },
    destroy() {
      scene.input.off('wheel', onWheel);
      // 挂 parent 时由容器统一销毁，避免重复 destroy
      if (!parent) all.forEach(o => o.destroy());
    },
  };
}
