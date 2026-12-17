import { loadImage } from '../src/assets.js';
import { play } from '../src/core/audio.js';
import { addFeedTap } from '../src/core/leaderboard.js';

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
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

export function createFeed(state, { refreshHud }) {
  const images = {};
  const wanted = {
    hero: './assets/ui/feed-hero.png',
    orb: './assets/ui/feed-orb.png',
    orbActive: './assets/ui/feed-orb-active.png',
    fruit: './assets/ui/icons/fruit.png',
  };
  for (const [key, src] of Object.entries(wanted)) {
    loadImage(src)
      .then((image) => {
        images[key] = image;
        refreshHud(true);
      })
      .catch(() => {});
  }

  let time = 0;
  let pulse = 0;
  let gainAge = 0;
  let lastGain = 0;
  let appleRect = { x: 0, y: 0, w: 0, h: 0 };
  let press = null;
  let lastTapAt = -Infinity;
  let backdrop = 1;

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

  function drawMotes(ctx, box, u) {
    for (let i = 0; i < 24; i++) {
      const bx = box.left + ((((i * 53) % 100) / 100) * (box.right - box.left));
      const by = box.top + ((((i * 31) % 100) / 100) * (box.bottom - box.top));
      const phase = (time * 0.14 + i * 0.11) % 1;
      const x = bx + Math.sin(time * 0.6 + i) * 6 * u;
      const y = by - phase * 46 * u;
      const alpha = 0.08 + 0.5 * Math.max(0, Math.sin(phase * Math.PI));
      ctx.fillStyle = `rgba(255,245,101,${alpha * 0.25})`;
      ctx.beginPath();
      ctx.arc(x, y, 4.2 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,250,176,${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.7 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(ctx, layout) {
    const { box, width } = layout;
    const font = layout.fontFamily || 'sans-serif';
    const bw = box.right - box.left;
    const bh = box.bottom - box.top;
    const u = Math.min(bw / 292, bh / 506);
    backdrop = Math.max(0.7, u);
    const cx = width / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    drawMotes(ctx, box, Math.max(0.7, u));
    const hero = images.hero;
    const orb = pulse > 0.35 && images.orbActive ? images.orbActive : images.orb;
    if (!hero || !orb || !images.fruit) {
      ctx.fillStyle = '#fff4cf';
      ctx.font = `900 ${15 * u}px "PingFang SC", ${font}`;
      ctx.fillText('丛林神庙加载中…', cx, box.top + bh * 0.5);
      appleRect = { x: 0, y: 0, w: 0, h: 0 };
      ctx.restore();
      return;
    }

    const heroH = Math.min(bh * 0.6, bw * 1.2, 310 * u);
    const heroW = heroH * (343.1875 / 494.484375);
    const heroTop = box.top + 2 * u;
    ctx.drawImage(hero, cx - heroW / 2, heroTop, heroW, heroH);

    const slotSize = Math.min(bw * 0.36, 112 * u, bh * 0.24);
    const appleScale = 144.828125 / 112.828125;
    const drawSize = slotSize * appleScale;
    const appleCenterY = heroTop + heroH + 14 * u + drawSize / 2;
    const hitSize = Math.max(110 * u, slotSize * 1.04);
    appleRect = {
      x: cx - hitSize / 2,
      y: appleCenterY - hitSize / 2,
      w: hitSize,
      h: hitSize,
    };
    const pulseScale = pulse > 0 ? 1 + Math.sin((1 - pulse) * Math.PI) * 0.08 : 1;
    ctx.save();
    ctx.translate(cx, appleCenterY);
    ctx.scale(pulseScale, pulseScale);
    if (pulse > 0) {
      const t = 1 - pulse;
      ctx.globalAlpha = Math.max(0, 0.6 * (1 - t));
      ctx.strokeStyle = '#ffe37a';
      ctx.lineWidth = Math.max(2, 3 * u);
      ctx.beginPath();
      ctx.arc(0, 0, (slotSize * 0.56 + t * slotSize * 0.18), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(orb, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    const iconSize = slotSize * 0.98;
    ctx.drawImage(images.fruit, -iconSize / 2 + iconSize * 0.014, -iconSize / 2, iconSize, iconSize);
    ctx.restore();

    if (gainAge > 0 && gainAge < 0.8) {
      const p = gainAge / 0.8;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.font = `900 ${24 * u}px "Arial Black", "PingFang SC", ${font}`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5 * u;
      ctx.strokeStyle = '#351906';
      const gx = cx + slotSize * 0.52;
      const gy = appleCenterY - slotSize * 0.35 - p * 28 * u;
      ctx.strokeText('+' + lastGain, gx, gy);
      ctx.fillStyle = '#ffde48';
      ctx.fillText('+' + lastGain, gx, gy);
      ctx.globalAlpha = 1;
    }

    const plateW = Math.min(bw - 14 * u, 252 * u);
    const plateH = 38 * u;
    const plateY = box.bottom - plateH - 3 * u;
    roundRect(ctx, cx - plateW / 2, plateY, plateW, plateH, 12 * u);
    ctx.fillStyle = 'rgba(11, 31, 47, 0.9)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, 2 * u);
    ctx.strokeStyle = '#6fa3b9';
    ctx.stroke();
    const count = state.feedTaps || 0;
    const label = count ? `已喂食 ${count} 口 · 轻点苹果` : '轻点苹果喂蛇';
    ctx.font = `900 ${14 * u}px "PingFang SC", Microsoft YaHei, ${font}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.2 * u;
    ctx.strokeStyle = '#0e2331';
    ctx.strokeText(label, cx, plateY + plateH / 2 + 1, plateW - 20 * u);
    ctx.fillStyle = '#fff4cf';
    ctx.fillText(label, cx, plateY + plateH / 2 + 1, plateW - 20 * u);
    ctx.restore();
  }

  return {
    background() {
      return 'temple';
    },
    update(_time, elapsed) {
      time = _time || 0;
      const was = pulse;
      if (pulse > 0) pulse = Math.max(0, pulse - elapsed * 2.6);
      if (gainAge >= 0 && gainAge < 0.8) gainAge += elapsed;
      else if (was > 0 && pulse === 0) refreshHud(true);
      if (gainAge >= 0.8 && gainAge < 1 && pulse === 0) {
        gainAge = 1;
        refreshHud(true);
      }
    },
    hudLive() {
      return true;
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
