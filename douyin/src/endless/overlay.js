import { COLS as N } from '../core/constants.js';
import { schools } from './cards.js';

const palette = {
  heal: '#6bff9c',
  bolt: '#6cfcff',
  volt: '#6cfcff',
  pull: '#df91ff',
  shard: '#ffd76b',
  crush: '#ffbf33',
  fire: '#ff6420',
  flame: '#ff6928',
};
const reduced = false;
const shorten = (v) => v - N * Math.round(v / N);
function roundRect(ctx, x, y, w, h, r) {
  const radii = Array.isArray(r) ? r : [r, r, r, r];
  const [tl, tr, br, bl] = radii;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

export function overlay(ctx, surface) {
  const circle = (x, y, r, color, width) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  };
  function ray(p, q, type, a) {
    const dx = shorten(q.x - p.x),
      dy = shorten(q.y - p.y);
    // Duplicate only at crossed seams, never draw a beam across the whole board.
    const xs = dx === q.x - p.x ? [0] : [0, q.x - p.x - dx];
    const ys = dy === q.y - p.y ? [0] : [0, q.y - p.y - dy];
    for (const x of xs)
      for (const y of ys) {
        ctx.beginPath();
        ctx.moveTo(p.x + x, p.y + y);
        const n = type === 'bolt' ? Math.ceil(Math.hypot(dx, dy) * 3) : 1;
        for (let i = 1; i <= n; i++) {
          const bend = i === n ? 0 : 0.28 * Math.sin(i * 2.5 + Math.floor(a * 6));
          ctx.lineTo(p.x + x + (dx * i) / n + bend, p.y + y + (dy * i) / n - bend);
        }
        ctx.strokeStyle = palette[type];
        ctx.lineWidth = 0.25 * (1 - a * 0.75);
        ctx.stroke();
        ctx.strokeStyle = '#fffde4';
        ctx.lineWidth = 0.085;
        ctx.stroke();
      }
  }
  function fire(p, t) {
    const { x, y } = p;
    const h = 0.68 + 0.115 * Math.sin(t * 14 + x * 2 + y);
    ctx.globalAlpha = Math.min(1, p.ttl * 1.5);
    circle(x, y, 0.64, '#ff5e1152');
    ctx.beginPath();
    ctx.moveTo(x + 0.05, y - h);
    ctx.bezierCurveTo(x + 0.29, y - 0.36, x + 0.19, y - 0.19, x + 0.37, y - 0.33);
    ctx.bezierCurveTo(x + 0.88, y + 0.62, x - 0.77, y + 0.74, x - 0.37, y - 0.37);
    ctx.quadraticCurveTo(x - 0.29, y - 0.18, x - 0.18, y - 0.18);
    ctx.quadraticCurveTo(x - 0.2, y - 0.36, x + 0.05, y - h);
    ctx.fillStyle = '#ff5e14';
    ctx.fill();
    ctx.lineWidth = 0.055;
    ctx.strokeStyle = '#8e300e';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 0.06, y - h * 0.69);
    ctx.quadraticCurveTo(x - 0.04, y - 0.15, x + 0.22, y - 0.12);
    ctx.bezierCurveTo(x + 0.33, y + 0.52, x - 0.6, y + 0.37, x + 0.06, y - h * 0.69);
    ctx.fillStyle = '#ffd232';
    ctx.fill();
    circle(x, y + 0.125, 0.115, '#fffbd5');
  }
  function loot(p, t) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = p.ttl < 3 ? 0.75 + 0.25 * Math.cos(t * 13) : 1;
    circle(0, 0, 0.76 + 0.06 * Math.cos(6 * t), '#fff83566');
    circle(0, 0, 0.7, '#ffea85', 0.047);
    ctx.translate(0, 0.055 * Math.sin(5 * t));
    ctx.lineWidth = 0.075;
    if (p.type === 'heart') {
      ctx.beginPath();
      ctx.moveTo(0, 0.48);
      ctx.bezierCurveTo(-1, -0.15, -0.36, -0.71, 0, -0.28);
      ctx.bezierCurveTo(0.36, -0.71, 1, -0.15, 0, 0.48);
      ctx.fillStyle = '#ff2d50';
      ctx.fill();
      ctx.strokeStyle = '#841137';
      ctx.stroke();
      circle(-0.24, -0.19, 0.09, 'white');
    } else {
      ctx.beginPath();
      roundRect(ctx, -0.51, -0.42, 1.02, 0.85, [0.21, 0.21, 0.07, 0.07]);
      ctx.fillStyle = '#b65313';
      ctx.fill();
      ctx.strokeStyle = '#5e2809';
      ctx.stroke();
      ctx.fillStyle = '#ffb91a';
      for (const x of [-0.46, 0.3]) ctx.fillRect(x, -0.34, 0.16, 0.71);
      ctx.fillRect(-0.52, -0.12, 1.04, 0.15);
      ctx.fillStyle = '#fff78d';
      ctx.fillRect(-0.43, -0.36, 0.86, 0.072);
      ctx.fillRect(-0.5, -0.12, 1, 0.045);
      ctx.fillRect(-0.135, -0.095, 0.27, 0.29);
      circle(0, 0.02, 0.074, '#631e05');
      ctx.translate(0.45, -0.43);
      ctx.rotate(0.2 * t);
      ctx.fillStyle = '#fff';
      const l = 0.2 + 0.09 * Math.sin(t * 8);
      ctx.fillRect(-l, -0.04, 2 * l, 0.08);
      ctx.fillRect(-0.04, -l, 0.08, 2 * l);
    }
    ctx.restore();
  }

  function threats(g, t) {
    if (g.life.soul || g.frenzy || g.life.frozen) {
      ctx.fillStyle = g.life.soul ? '#260b58a6' : g.life.frozen ? '#1e8bd360' : '#0a0c3094';
      ctx.fillRect(-0.5, -0.5, N, N);
    }
    if (g.frenzy) fury(g, t);
    for (const b of g.enemies.blasts) {
      const r = b.radius + 0.5;
      for (const dx of [0, b.x < N / 2 ? N : -N])
        for (const dy of [0, b.y < N / 2 ? N : -N]) {
          const x = b.x + dx,
            y = b.y + dy;
          if (x + r < -0.5 || x - r > N - 0.5 || y + r < -0.5 || y - r > N - 0.5) continue;
          ctx.fillStyle = '#ff241744';
          ctx.fillRect(x - r, y - r, r * 2, r * 2);
          ctx.strokeStyle = '#ff3623';
          ctx.lineWidth = 0.12;
          ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
          circle(x, y, 0.56, '#bf1425');
          circle(x, y, 0.6, '#fff8aa', 0.07);
          circle(x, y, 0.68 + b.ttl, '#ffa139', 0.09);
          ctx.font = 'bold .93px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'white';
          ctx.fillText('!', x, y + 0.33);
        }
    }
    for (const e of g.enemies.list) {
      if (!e.alive) continue;
      const { x, y } = g.lerpCell(e.prevCells[0], e.cells[0], Math.min(1, e.accum / e.stepMs()));
      if (g.life.frozen) circle(x, y, 0.78, '#a4f9ff', 0.11);
      if (e.kind === 'bomb') circle(x, y, 0.79 + 0.08 * Math.cos(t * 9), '#ff3c1f', 0.12);
      if (e.phased) {
        ctx.setLineDash([0.21, 0.13]);
        circle(x, y, 0.86, '#e9c2ff', 0.09);
        ctx.setLineDash([]);
      }
      if (e.kind === 'plated' || e.kind === 'elite') {
        const a = e.kind === 'elite' ? '#ffcb25' : '#b4e3ff';
        for (let j = 0; j < e.health; j++) {
          const px = x + 0.31 * (j - (e.health - 1) / 2);
          circle(px, y - 0.82, 0.17, '#3e2f21');
          circle(px, y - 0.82, 0.12, a);
        }
        if (e.kind === 'elite') {
          ctx.beginPath();
          ctx.moveTo(x - 0.4, y - 1.07);
          ctx.lineTo(x - 0.52, y - 1.58);
          ctx.lineTo(x - 0.21, y - 1.35);
          ctx.lineTo(x, y - 1.72);
          ctx.lineTo(x + 0.21, y - 1.35);
          ctx.lineTo(x + 0.52, y - 1.58);
          ctx.lineTo(x + 0.4, y - 1.07);
          ctx.closePath();
          ctx.strokeStyle = '#7c3509';
          ctx.lineWidth = 0.14;
          ctx.stroke();
          ctx.fillStyle = a;
          ctx.fill();
        }
      }
    }
    for (const p of g.life.drops) loot(p, t);
  }

  function fury(g, t) {
    const color = schools[g.core].color;
    const h = g.snake[0];
    const glow = ctx.createRadialGradient(h.x, h.y, 0.3, h.x, h.y, 5);
    glow.addColorStop(0, color + 'cc');
    glow.addColorStop(1, color + '00');
    circle(h.x, h.y, 5, glow);
    for (const p of g.snake) circle(p.x, p.y, 0.61, color + '64');
    if (g.core === 'volt') {
      for (let i = 0; i < 6; i++) {
        const start = i < 3 ? h : g.snake[Math.floor((i - 3) * 0.43 * g.snake.length)];
        const angle = i * 2.39 + Math.floor(t * 8) * 0.36;
        const r = 3.3 + 1.5 * Math.cos(t * 12 + i);
        const end = { x: start.x + r * Math.cos(angle), y: start.y + r * Math.sin(angle) };
        ray(start, end, 'bolt', (t * 4 + i * 0.12) % 1);
        circle(end.x, end.y, 0.18, '#ecffff');
        ray(
          end,
          { x: end.x + 1.24 * Math.cos(angle + 0.8), y: end.y + 1.24 * Math.sin(angle + 0.8) },
          'bolt',
          0.92,
        );
      }
    } else if (g.core === 'fire') {
      for (let i = 0; i < 13; i++) {
        const angle = i * 2.4 + t * 3,
          r = 1.3 + (1.8 * (i % 4)) / 3;
        fire({ x: h.x + Math.cos(angle) * r, y: h.y + Math.sin(angle) * r, ttl: 1 }, t + i);
      }
    } else if (g.core === 'pull') {
      circle(h.x, h.y, 1.29, '#1a022f');
      for (let i = 0; i < 8; i++) {
        const a = t * 3 + i * 0.7854;
        ctx.beginPath();
        for (let j = 0; j < 22; j++) {
          const r = 1.1 + 0.26 * j;
          ctx.lineTo(h.x + r * Math.cos(a + 0.062 * j), h.y + r * Math.sin(a + 0.062 * j));
        }
        ctx.strokeStyle = i % 2 ? '#ffc9ffcc' : '#9341ffa3';
        ctx.lineWidth = 0.12;
        ctx.stroke();
      }
    } else {
      for (let i = 0; i < 10; i++) {
        const a = i * 0.628,
          f = (t * 1.55 + i * 0.29) % 1;
        const end = { x: h.x + (1 + f * 3.7) * Math.cos(a), y: h.y + (1 + f * 3.7) * Math.sin(a) };
        ray(h, end, 'shard', f);
        ctx.save();
        ctx.translate(end.x, end.y);
        ctx.rotate(f * 6.28);
        ctx.fillStyle = '#653410';
        ctx.fillRect(-0.26, -0.26, 0.52, 0.52);
        ctx.fillStyle = '#ffc235';
        ctx.fillRect(-0.22, -0.22, 0.37, 0.34);
        ctx.restore();
      }
    }
    circle(h.x, h.y, 1.35 + 0.15 * Math.sin(t * 9), color, 0.15);
  }
  function seal(z, gold, ratio, inside) {
    const color = gold ? '#ffcb32' : '#48f9ff';
    const n = z.size;
    const x = z.x - 0.5,
      y = z.y - 0.5;
    for (const ox of z.x + n > N ? [0, -N] : [0])
      for (const oy of z.y + n > N ? [0, -N] : [0]) {
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.fillStyle = gold ? '#ffac158c' : '#00d4f568';
        ctx.fillRect(0, 0, n, n);
        ctx.lineWidth = 0.24;
        ctx.strokeStyle = gold ? '#753206' : '#074776';
        ctx.strokeRect(0, 0, n, n);
        ctx.lineWidth = inside ? 0.16 : 0.11;
        ctx.strokeStyle = inside ? '#faffd3' : color;
        ctx.strokeRect(0, 0, n, n);
        ctx.translate(n / 2, n / 2);
        for (let j = 0; j < 4; j++) {
          ctx.rotate(Math.PI / 2);
          const l = n / 2 - 0.14;
          ctx.beginPath();
          ctx.moveTo(-l, l - 0.36);
          ctx.lineTo(-l, l);
          ctx.lineTo(0.36 - l, l);
          ctx.lineWidth = 0.105;
          ctx.strokeStyle = '#fffbd4';
          ctx.stroke();
        }
        const r = Math.min(1.03, n * 0.35);
        circle(0, 0, r, gold ? '#692a09b8' : '#073454b8');
        ctx.beginPath();
        ctx.arc(0, 0, r, -Math.PI / 2, Math.PI * (2 * ratio - 0.5));
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.16;
        ctx.stroke();
        ctx.scale(r, r);
        ctx.beginPath();
        if (gold) {
          ctx.moveTo(0.16, -0.77);
          ctx.lineTo(-0.54, 0.14);
          ctx.lineTo(-0.09, 0.14);
          ctx.lineTo(-0.2, 0.77);
          ctx.lineTo(0.52, -0.16);
          ctx.lineTo(0.09, -0.16);
        } else {
          ctx.moveTo(0, -0.66);
          ctx.lineTo(0.56, -0.44);
          ctx.quadraticCurveTo(0.59, 0.39, 0, 0.69);
          ctx.quadraticCurveTo(-0.59, 0.39, -0.56, -0.44);
        }
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 0.055;
        ctx.strokeStyle = '#ffffd8';
        ctx.stroke();
        ctx.restore();
      }
  }

  function judgment(trial) {
    const ratio = trial.left / trial.duration;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = ratio < 0.22 ? '#92132062' : '#89112636';
    ctx.fillRect(-0.5, -0.5, N, N);
    ctx.lineWidth = 0.14;
    ctx.strokeStyle = '#ff6448';
    ctx.strokeRect(-0.43, -0.43, N - 0.14, N - 0.14);
    seal(trial.blue, false, ratio, trial.headZone === 'blue');
    if (trial.gold) seal(trial.gold, true, ratio, trial.headZone === 'gold');
    ctx.restore();
  }

  let lastPaint = -1,
    lastRound;
  return (g) => {
    const t = g.elapsed;
    const size = 480;
    if (g === lastRound && surface.width === size && g.elapsed - lastPaint < 0.032) return false;
    lastRound = g;
    lastPaint = g.elapsed;
    if (surface.width !== size) surface.width = surface.height = size;
    const unit = size / N;
    ctx.setTransform(unit, 0, 0, unit, unit / 2, unit / 2);
    ctx.clearRect(-0.5, -0.5, N, N);
    ctx.lineJoin = 'round';
    for (const p of g.combat.trail.values()) fire(p, t);
    ctx.globalAlpha = 1;
    for (const p of g.director.warnings) {
      ctx.fillStyle = 'rgba(207,33,8,' + (0.45 + 0.19 * Math.sin(t * 15)) + ')';
      ctx.fillRect(p.x - 0.46, p.y - 0.46, 0.92, 0.92);
      ctx.fillStyle = 'white';
      ctx.font = 'bold .9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', p.x, p.y + 0.32);
    }
    for (const p of g.stones)
      if (p.nest) {
        circle(p.x, p.y, 0.59 + 0.06 * Math.sin(t * 6), '#ffe35d', 0.11);
        circle(p.x, p.y, 0.43, '#874208');
        for (const dx of [-0.2, 0, 0.2]) {
          circle(p.x + dx, p.y + (dx ? 0.05 : -0.12), 0.18, '#ffbc19');
          circle(p.x + dx - 0.04, p.y + (dx ? 0 : -0.17), 0.073, '#fff7b0');
        }
      }
    threats(g, t);
    for (const e of g.combat.effects) {
      const a = e.age / 0.38;
      const { from: p, to, type } = e;
      ctx.globalAlpha = 1 - a;
      if (to) ray(p, to, type, a);
      else if (type === 'dust') {
        for (let i = 0; i < 6; i++)
          circle(
            p.x + Math.cos(i * 3.9) * a * 1.75,
            p.y + Math.sin(i * 3.9) * a * 1.75 + a * a,
            0.18 * (1 - a),
            i % 2 ? '#773e17' : '#fff69b',
          );
      } else {
        const r = (0.35 + 0.65 * Math.sqrt(a)) * e.r;
        circle(p.x, p.y, r, palette[type] + '43');
        circle(p.x, p.y, r, palette[type], 0.19);
        circle(p.x, p.y, r - 0.12, '#fffacd', 0.058);
      }
    }
    ctx.globalAlpha = 1;
    if (g.trial.active) judgment(g.trial);
    return true;
  };
}
