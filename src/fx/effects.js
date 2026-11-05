import Phaser from 'phaser';

// 经典模式特效池：爆裂粒子、漂浮文字、磁吸弧线、冲击波
export class EffectManager {
  constructor(scene, cell, originX, originY) {
    this.scene = scene;
    this.cell = cell;
    this.ox = originX;
    this.oy = originY;

    if (!scene.textures.exists('fx_dot')) {
      const g = scene.make.graphics({ add: false });
      g.fillStyle(0xffffff, 1);
      g.fillCircle(16, 16, 16);
      g.generateTexture('fx_dot', 32, 32);
      g.destroy();
    }

    this.particles = [];
    this.texts = [];
    this.pulls = [];
    this.waves = [];
  }

  px(gx, gy) {
    return { x: this.ox + (gx + 0.5) * this.cell, y: this.oy + (gy + 0.5) * this.cell };
  }

  burst(gx, gy, colors = [0xff6b9d, 0xffb020, 0x7ee787, 0x4fc3f7, 0xffffff]) {
    const { x, y } = this.px(gx, gy);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (1.5 + Math.random() * 3) * (this.cell / 26);
      const img = this.scene.add.image(x, y, 'fx_dot')
        .setTint(Phaser.Utils.Array.GetRandom(colors))
        .setDisplaySize(this.cell * 0.24, this.cell * 0.24);
      this.particles.push({
        img,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.2,
        life: 1,
      });
    }
  }

  floatText(gx, gy, text, color, big = false) {
    const { x, y } = this.px(gx, gy + 0.2);
    const img = this.scene.add.text(x, y, text, {
      fontFamily: 'sans-serif',
      fontSize: `${big ? 64 : 44}px`,
      color,
      fontStyle: 'bold',
      stroke: '#3a2160',
      strokeThickness: big ? 10 : 7,
    }).setOrigin(0.5);
    if (big) {
      img.setScale(0.4);
      this.scene.tweens.add({ targets: img, scale: 1, duration: 160, ease: 'back.out' });
    }
    this.texts.push({ img, life: 1 });
  }

  pull(fx, fy, tx, ty, color) {
    const from = this.px(fx, fy);
    const to = this.px(tx, ty);
    const img = this.scene.add.image(from.x, from.y, 'fx_dot')
      .setTint(Phaser.Display.Color.HexStringToColor(color).color)
      .setDisplaySize(this.cell * 0.5, this.cell * 0.5);
    this.pulls.push({
      img,
      fx, fy, tx, ty,
      t: 0,
      curve: (Math.random() - 0.5) * 0.8,
      color: Phaser.Display.Color.HexStringToColor(color).color,
    });
  }

  shockwave(gx, gy, color = '#7ec8ff') {
    const { x, y } = this.px(gx, gy);
    const tint = Phaser.Display.Color.HexStringToColor(color).color;
    const rings = [];
    for (let i = 0; i < 2; i++) {
      const g = this.scene.add.circle(x, y, this.cell * (i ? 0.4 : 0.7), 0x000000, 0)
        .setStrokeStyle(i ? 8 : 16, tint, 1);
      rings.push(g);
    }
    this.waves.push({ rings, x, y, t: 0 });
  }

  update(dt) {
    const sec = dt / 1000;

    for (const p of this.particles) {
      p.img.x += p.vx * dt * 0.06 * (this.cell / 26);
      p.img.y += p.vy * dt * 0.06 * (this.cell / 26);
      p.vy += 0.012 * dt * 0.06;
      p.life -= dt * 0.0016;
      p.img.setAlpha(Math.max(0, p.life));
    }
    this.particles = this.particles.filter((p) => {
      if (p.life > 0) return true;
      p.img.destroy();
      return false;
    });

    for (const t of this.texts) {
      t.img.y -= dt * 0.05 * (this.cell / 26) * 2;
      t.life -= dt * 0.0012;
      t.img.setAlpha(Math.min(1, t.life * 1.6));
    }
    this.texts = this.texts.filter((t) => {
      if (t.life > 0) return true;
      t.img.destroy();
      return false;
    });

    for (const p of this.pulls) {
      p.t += dt / 240;
      const ease = p.t * p.t;
      const nx = -(p.ty - p.fy);
      const ny = (p.tx - p.fx);
      const len = Math.hypot(nx, ny) || 1;
      const bend = Math.sin(p.t * Math.PI) * p.curve;
      const gx = p.fx + (p.tx - p.fx) * ease + (nx / len) * bend;
      const gy = p.fy + (p.ty - p.fy) * ease + (ny / len) * bend;
      const pos = this.px(gx, gy);
      p.img.setPosition(pos.x, pos.y);
      p.img.setAlpha(1 - p.t * 0.3);
      p.img.setDisplaySize(this.cell * 0.5 * (1 - p.t * 0.4), this.cell * 0.5 * (1 - p.t * 0.4));
      if (p.t < 1 && Math.random() < 0.3) {
        const sp = this.scene.add.image(pos.x, pos.y, 'fx_dot')
          .setTint(p.color)
          .setDisplaySize(this.cell * 0.16, this.cell * 0.16);
        this.particles.push({ img: sp, vx: (Math.random() - 0.5) * 1.2, vy: (Math.random() - 0.5) * 1.2, life: 0.5 });
      }
    }
    this.pulls = this.pulls.filter((p) => {
      if (p.t < 1) return true;
      p.img.destroy();
      return false;
    });

    for (const w of this.waves) {
      w.t += dt / 520;
      const grow = 1 + w.t * 3.4;
      w.rings.forEach((ring, i) => {
        ring.setScale(grow * (i ? 0.55 : 1));
        ring.setAlpha(1 - w.t);
      });
    }
    this.waves = this.waves.filter((w) => {
      if (w.t < 1) return true;
      w.rings.forEach(r => r.destroy());
      return false;
    });

    this.sec = sec;
  }

  clear() {
    for (const p of this.particles) p.img.destroy();
    for (const t of this.texts) t.img.destroy();
    for (const p of this.pulls) p.img.destroy();
    for (const w of this.waves) w.rings.forEach(r => r.destroy());
    this.particles = [];
    this.texts = [];
    this.pulls = [];
    this.waves = [];
  }
}
