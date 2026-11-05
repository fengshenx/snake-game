// 辅助纹理工坊：天空/云/放射光/阴影/粒子/按钮（design.md §3/§5 光影与组件规范）
// 游戏物件纹理来自 AI 生成 sprite sheet，这里只烘焙程序化辅助元素

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function tex(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h);
  draw(t.context, w, h);
  t.refresh();
}

function vGrad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [pos, color] of stops) g.addColorStop(pos, color);
  return g;
}

function rGrad(ctx, cx, cy, r0, r1, stops) {
  const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
  for (const [pos, color] of stops) g.addColorStop(pos, color);
  return g;
}

export function bakeAll(scene) {
  // 天空渐变（拉伸铺满）
  tex(scene, 'sky', 64, 512, (ctx, w, h) => {
    ctx.fillStyle = vGrad(ctx, 0, 0, 0, h, [
      [0, '#2fa8e0'],
      [0.7, '#8fe0f5'],
      [1, '#b8ecff'],
    ]);
    ctx.fillRect(0, 0, w, h);
  });

  // 卡通云朵（白 + 底部暗边）
  tex(scene, 'cloud', 256, 128, (ctx, w, h) => {
    const puffs = [[60, 80, 42], [110, 62, 52], [170, 78, 44], [215, 92, 32], [30, 96, 30]];
    ctx.fillStyle = '#d8e8f0';
    for (const [x, y, r] of puffs) {
      ctx.beginPath();
      ctx.arc(x, y + 8, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    for (const [x, y, r] of puffs) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 放射光芒（菜单背景）：亮暗绿强对比，光芒从底部中央放射
  tex(scene, 'sunburst', 1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#3a8c28';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#6cc242';
    const cx = w / 2;
    const cy = h * 1.18;
    for (let i = 0; i < 16; i++) {
      const a0 = (Math.PI * 2 / 16) * i;
      const a1 = a0 + Math.PI / 16;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a0) * h * 1.4, cy + Math.sin(a0) * h * 1.4);
      ctx.lineTo(cx + Math.cos(a1) * h * 1.4, cy + Math.sin(a1) * h * 1.4);
      ctx.closePath();
      ctx.fill();
    }
    // 底部太阳弧光
    ctx.fillStyle = rGrad(ctx, cx, cy, 10, h * 0.75, [
      [0, 'rgba(255,224,102,0.95)'],
      [0.55, 'rgba(255,224,102,0.25)'],
      [1, 'rgba(255,224,102,0)'],
    ]);
    ctx.fillRect(0, 0, w, h);
  });

  // 软阴影（物品/按钮底部投影）
  tex(scene, 'shadow', 96, 40, (ctx, w, h) => {
    ctx.fillStyle = rGrad(ctx, w / 2, h / 2, 2, w / 2, [
      [0, 'rgba(74,50,16,0.32)'],
      [1, 'rgba(74,50,16,0)'],
    ]);
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 白色圆点（粒子）
  tex(scene, 'fx_dot', 32, 32, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(16, 16, 16, 0, Math.PI * 2);
    ctx.fill();
  });

  // 主按钮：金橙胶囊（贴纸投影 + 描边 + 底部厚度 + 高光带，design.md §5.1）
  tex(scene, 'btn_wide', 360, 72, (ctx, w, h) => {
    // 右下实心投影
    ctx.fillStyle = 'rgba(74,50,16,0.4)';
    rr(ctx, 8, 10, w - 12, h - 14, 28);
    ctx.fill();
    // 底部厚度条
    ctx.fillStyle = '#7a4000';
    rr(ctx, 2, 4, w - 8, h - 10, 26);
    ctx.fill();
    // 金橙渐变面
    ctx.fillStyle = vGrad(ctx, 0, 2, 0, h - 12, [
      [0, '#ffe066'],
      [0.55, '#ffd94a'],
      [1, '#e89b00'],
    ]);
    rr(ctx, 2, 2, w - 8, h - 12, 24);
    ctx.fill();
    ctx.strokeStyle = '#9c5a00';
    ctx.lineWidth = 4;
    rr(ctx, 4, 4, w - 12, h - 16, 22);
    ctx.stroke();
    // 顶部高光带
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    rr(ctx, 26, 9, w - 60, 13, 6);
    ctx.fill();
  });

  // 圆形功能钮：绿玻璃（径向渐变 + 弧形高光 + 描边）
  tex(scene, 'btn_round', 128, 128, (ctx, w) => {
    const c = w / 2;
    ctx.fillStyle = '#2a7018';
    ctx.beginPath();
    ctx.arc(c, c + 6, c - 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rGrad(ctx, c - 18, c - 22, 8, w * 0.62, [
      [0, '#8ee85a'],
      [0.6, '#4aa832'],
      [1, '#2a7018'],
    ]);
    ctx.beginPath();
    ctx.arc(c, c, c - 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e5a12';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(c, c, c - 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(c, c, c - 32, Math.PI * 1.12, Math.PI * 1.5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(c - 24, c - 28, 18, 12, -0.7, 0, Math.PI * 2);
    ctx.fill();
  });

  // 白色图标（圆形功能钮用）：暂停 / 返回，白填充 + 深绿描边（design.md §5.1）
  tex(scene, 'icon_pause', 64, 64, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e5a12';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    rr(ctx, 14, 12, 13, 40, 6);
    ctx.fill();
    ctx.stroke();
    rr(ctx, 37, 12, 13, 40, 6);
    ctx.fill();
    ctx.stroke();
  });

  tex(scene, 'icon_back', 64, 64, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e5a12';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(44, 10);
    ctx.lineTo(16, 32);
    ctx.lineTo(44, 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
}
