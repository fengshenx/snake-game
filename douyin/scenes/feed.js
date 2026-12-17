import { loadImage } from '../src/assets.js';
import { play } from '../src/core/audio.js';
import { addFeedTap } from '../src/core/leaderboard.js';

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawApple(ctx, cx, cy, r, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(10, 18, 8, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.94, r * 0.72, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c62220';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.62);
  ctx.bezierCurveTo(r * 0.95, -r * 1.04, r * 1.2, r * 0.18, r * 0.4, r * 0.72);
  ctx.bezierCurveTo(r * 0.16, r * 0.95, -r * 0.16, r * 0.95, -r * 0.4, r * 0.72);
  ctx.bezierCurveTo(-r * 1.2, r * 0.18, -r * 0.95, -r * 1.04, 0, -r * 0.62);
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.055);
  ctx.strokeStyle = '#5b0d12';
  ctx.stroke();
  ctx.fillStyle = '#6b3d16';
  roundRect(ctx, -r * 0.07, -r * 1.02, r * 0.14, r * 0.42, r * 0.07);
  ctx.fill();
  ctx.fillStyle = '#4f9d2e';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.86);
  ctx.quadraticCurveTo(r * 0.46, -r * 1.34, r * 0.72, -r * 0.86);
  ctx.quadraticCurveTo(r * 0.36, -r * 0.62, 0, -r * 0.86);
  ctx.fill();
  ctx.strokeStyle = '#2f6e1c';
  ctx.lineWidth = Math.max(1.5, r * 0.035);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, -r * 0.28, r * 0.14, r * 0.26, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function createFeed(state, { refreshHud }) {
  let hero = null;
  loadImage('./assets/slick.png')
    .then((image) => {
      hero = image;
      refreshHud(true);
    })
    .catch(() => {});

  let time = 0;
  let pulse = 0;
  let gainAge = 0;
  let lastGain = 0;
  let appleRect = { x: 0, y: 0, w: 0, h: 0 };
  let press = null;
  let lastTapAt = -Infinity;
  let backdrop = 0;

  function triggerTap() {
    const total = addFeedTap();
    state.feedTaps = total;
    lastGain = 10;
    gainAge = 0;
    pulse = 1;
    play('pickup_fruit_' + (((total - 1) % 8) + 1));
    try {
      if (typeof dy !== 'undefined' && typeof dy.vibrateShort === 'function') dy.vibrateShort({});
    } catch {}
    refreshHud(true);
  }

  function drawHud(ctx, layout) {
    const { box, width, height } = layout;
    const font = layout.fontFamily;
    const s = Math.max(0.78, Math.min(width / 390, height / 844));
    backdrop = s;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 画布背景由 WebGL 场景绘制，这里只画 Feed 安全区内的即时互动内容。
    const panelX = box.left + 4 * s;
    const panelW = Math.max(80, box.right - box.left - 8 * s);
    const panelY = box.top + 4 * s;
    const panelH = Math.max(120, box.bottom - box.top - 8 * s);
    ctx.fillStyle = 'rgba(9, 25, 15, 0.30)';
    roundRect(ctx, panelX, panelY, panelW, panelH, 22 * s);
    ctx.fill();

    let y = box.top + 24 * s;
    ctx.font = `900 ${40 * s}px ${font}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7 * s;
    ctx.strokeStyle = '#32160a';
    ctx.strokeText('贪吃蛇', (box.left + box.right) / 2, y);
    ctx.fillStyle = '#ffd54a';
    ctx.fillText('贪吃蛇', (box.left + box.right) / 2, y);

    y += 34 * s;
    const ribbonW = 132 * s;
    const ribbonH = 26 * s;
    ctx.fillStyle = '#7c4a22';
    roundRect(ctx, (box.left + box.right) / 2 - ribbonW / 2, y - ribbonH / 2, ribbonW, ribbonH, 8 * s);
    ctx.fill();
    ctx.strokeStyle = '#f2d082';
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    ctx.fillStyle = '#fff3c9';
    ctx.font = `700 ${16 * s}px ${font}`;
    ctx.fillText('丛 林 神 庙', (box.left + box.right) / 2, y + 1 * s);

    // 主视觉：使用原版红领巾绿蛇。
    const heroTop = y + 20 * s;
    const heroSize = Math.min(panelW * 0.72, panelH * 0.40, 230 * s);
    const heroX = (box.left + box.right) / 2 - heroSize / 2;
    if (hero) {
      const sc = pulse > 0 ? 1 + Math.sin((1 - pulse) * Math.PI) * 0.035 : 1;
      ctx.save();
      ctx.translate((box.left + box.right) / 2, heroTop + heroSize / 2);
      ctx.scale(sc, sc);
      ctx.drawImage(hero, -heroSize / 2, -heroSize / 2, heroSize, heroSize);
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundRect(ctx, heroX, heroTop, heroSize, heroSize, 24 * s);
      ctx.fill();
    }

    // 可点击的苹果：目标区至少 88×88（按 720 设计宽约 48pt）。
    const appleY = heroTop + heroSize + 54 * s;
    const appleR = 42 * s;
    const hit = Math.max(92 * s, 88);
    appleRect = {
      x: (box.left + box.right) / 2 - hit / 2,
      y: appleY - hit / 2,
      w: hit,
      h: hit,
    };
    const scale = pulse > 0 ? 0.78 + Math.sin((1 - pulse) * Math.PI) * 0.34 : 1;
    drawApple(ctx, (box.left + box.right) / 2, appleY, appleR, scale);

    if (gainAge > 0 && gainAge < 0.8) {
      const p = gainAge / 0.8;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fillStyle = '#ffe36a';
      ctx.strokeStyle = '#4a2308';
      ctx.lineWidth = 4 * s;
      ctx.font = `900 ${24 * s}px ${font}`;
      const gy = appleY - 58 * s - p * 24 * s;
      ctx.strokeText('+' + lastGain, (box.left + box.right) / 2 + 44 * s, gy);
      ctx.fillText('+' + lastGain, (box.left + box.right) / 2 + 44 * s, gy);
      ctx.globalAlpha = 1;
    }

    const infoY = appleY + 56 * s;
    ctx.fillStyle = '#fff8dc';
    ctx.font = `700 ${15 * s}px ${font}`;
    ctx.fillText('轻点苹果喂蛇', (box.left + box.right) / 2, infoY, panelW - 20 * s);
    ctx.fillStyle = '#d8f2a8';
    ctx.font = `600 ${13 * s}px ${font}`;
    const count = state.feedTaps || 0;
    ctx.fillText(count ? `已喂食 ${count} 口` : '蛇蛇正在等你投喂', (box.left + box.right) / 2, infoY + 20 * s, panelW - 20 * s);

    // 底部提示留在 Feed 安全区内，不遮挡平台主按钮。
    ctx.fillStyle = 'rgba(6, 18, 10, 0.58)';
    roundRect(ctx, box.left + 10 * s, box.bottom - 46 * s, panelW - 12 * s, 38 * s, 12 * s);
    ctx.fill();
    ctx.fillStyle = '#f6f3dc';
    ctx.font = `600 ${12 * s}px ${font}`;
    ctx.fillText('进入详情挑战完整玩法', (box.left + box.right) / 2, box.bottom - 26 * s, panelW - 28 * s);
    ctx.restore();
  }

  return {
    background() {
      return 'temple';
    },
    update(_time, elapsed) {
      time = _time;
      const was = pulse;
      if (pulse > 0) pulse = Math.max(0, pulse - elapsed * 2.6);
      if (gainAge >= 0 && gainAge < 0.8) gainAge += elapsed;
      else if (was > 0 && pulse === 0) {
        refreshHud(true);
      }
      if (gainAge >= 0.8 && gainAge < 1 && pulse === 0) {
        gainAge = 1;
        refreshHud(true);
      }
    },
    hudLive() {
      return pulse > 0;
    },
    drawHud,
    input(type, point, event) {
      if (type === 'pointerdown') {
        if (!point.inside) return;
        const hit =
          point.x >= appleRect.x &&
          point.x <= appleRect.x + appleRect.w &&
          point.y >= appleRect.y &&
          point.y <= appleRect.y + appleRect.h;
        if (!press || event.timeStamp - press.time > 750) {
          press = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            time: event.timeStamp,
            moved: false,
            hit,
          };
        }
        return;
      }
      if (type === 'pointermove' || type === 'pointerup' || type === 'pointercancel') {
        if (!press || event.pointerId !== press.id) return;
        if (!press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 22 * backdrop)
          press.moved = true;
        if (type === 'pointerup' && !press.moved && event.timeStamp - press.time <= 750) {
          const inApple =
            point.inside &&
            point.x >= appleRect.x &&
            point.x <= appleRect.x + appleRect.w &&
            point.y >= appleRect.y &&
            point.y <= appleRect.y + appleRect.h;
          if (press.hit || inApple) {
            lastTapAt = event.timeStamp;
            triggerTap();
          }
        }
        if (type === 'pointerup' || type === 'pointercancel') press = null;
        return;
      }
      if (type === 'click' && point.inside && event.timeStamp - lastTapAt > 120) {
        const inApple =
          point.x >= appleRect.x &&
          point.x <= appleRect.x + appleRect.w &&
          point.y >= appleRect.y &&
          point.y <= appleRect.y + appleRect.h;
        if (inApple) {
          lastTapAt = event.timeStamp;
          triggerTap();
        }
      }
    },
    cancel() {
      press = null;
    },
    dispose() {},
  };
}
