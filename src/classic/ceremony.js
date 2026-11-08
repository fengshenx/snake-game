import Phaser from 'phaser';
import { displayText } from '../ui/hud.js';
import { beep } from '../core/audio.js';
import { getScores } from '../core/leaderboard.js';

// 进榜颁奖仪式：暗场聚光 → 奖牌落下(Top3) → 名次大字弹入 → 彩带雨(Top3) → Top5 榜单刻名
export class Ceremony {
  constructor(scene, rank, entry) {
    this.scene = scene;
    const { width: W, height: H } = scene.scale;
    this.container = scene.add.container(0, 0).setDepth(30);
    scene.overlay.setVisible(false);

    // 暗场
    const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x10233a, 0);
    this.container.add(dim);
    scene.tweens.add({ targets: dim, fillAlpha: 0.74, duration: 350 });

    // 聚光光晕（同心圆递减透明度，无需新纹理）
    const glow = scene.add.graphics();
    for (let i = 12; i >= 1; i--) {
      glow.fillStyle(0xfff3c0, 0.025 + (12 - i) * 0.004);
      glow.fillCircle(W / 2, H * 0.34, 120 + i * 36);
    }
    glow.setAlpha(0);
    this.container.add(glow);
    scene.tweens.add({ targets: glow, alpha: 1, duration: 500 });

    // 奖牌落下弹跳（Top3）
    if (rank <= 3) {
      const key = ['medal_gold', 'medal_silver', 'medal_bronze'][rank - 1];
      const medal = scene.add.image(W / 2, -300, key).setDisplaySize(300, 410);
      this.container.add(medal);
      scene.tweens.add({ targets: medal, y: H * 0.28, duration: 700, ease: 'bounce.out', delay: 250 });
      this.time(280, () => beep(180, 0.2, 'sine', 0.16, 70));
    }

    // 名次大字弹入 + 副标题
    const rankY = rank <= 3 ? H * 0.52 : H * 0.30;
    const rankText = displayText(scene, W / 2, rankY, `第 ${rank} 名`, 128).setOrigin(0.5);
    rankText.setScale(2.2).setAlpha(0);
    this.container.add(rankText);
    scene.tweens.add({ targets: rankText, scale: 1, alpha: 1, duration: 380, ease: 'back.out', delay: 400 });
    this.time(420, () => beep(140, 0.25, 'sine', 0.18, 60));

    const subtitle = rank === 1 ? '荣登榜首！' : rank <= 3 ? '杀入前三！' : rank <= 10 ? '跻身前十' : '新纪录入榜';
    const sub = displayText(scene, W / 2, rankY + 100, subtitle, 56).setOrigin(0.5).setAlpha(0);
    this.container.add(sub);
    scene.tweens.add({ targets: sub, alpha: 1, duration: 300, delay: 750 });

    if (rank <= 3) {
      this.confetti();
      // fanfare 三音上行
      beep(523, 0.16, 'triangle', 0.12);
      this.time(160, () => beep(659, 0.16, 'triangle', 0.12));
      this.time(320, () => beep(784, 0.3, 'triangle', 0.12));
    } else {
      beep(660, 0.16, 'triangle', 0.1, 880);
    }

    // Top5 榜单刻名（新纪录行高亮滑入）
    this.time(900, () => {
      getScores().then(list => this.showBoard(list.slice(0, 5), entry, rank <= 3 ? H * 0.66 : H * 0.46));
    });

    // 收尾提示
    const hint = scene.add.text(W / 2, H - 80, '按 R 重新开始 · ESC 返回菜单', {
      fontFamily: 'sans-serif', fontSize: '36px', color: '#ffffff',
      stroke: '#2a4a70', strokeThickness: 8,
    }).setOrigin(0.5).setAlpha(0);
    this.container.add(hint);
    scene.tweens.add({ targets: hint, alpha: 1, duration: 400, delay: 1600 });
  }

  time(delay, fn) {
    this.scene.time.delayedCall(delay, fn);
  }

  // 彩带雨：持续 2 秒生成旋转纸屑，重力下落
  confetti() {
    const s = this.scene;
    const { width: W, height: H } = s.scale;
    const colors = [0xffd94a, 0xff6b9d, 0x7ee787, 0x4fc3f7, 0xff9d2e, 0xffffff];
    s.time.addEvent({
      delay: 45, repeat: 44,
      callback: () => {
        for (let i = 0; i < 4; i++) {
          const r = s.add.rectangle(Phaser.Math.Between(0, W), -30, 12, 22,
            Phaser.Utils.Array.GetRandom(colors));
          r.setRotation(Math.random() * 3);
          this.container.add(r);
          s.tweens.add({
            targets: r, y: H + 60,
            x: r.x + Phaser.Math.Between(-140, 140),
            rotation: r.rotation + Phaser.Math.Between(3, 8),
            duration: Phaser.Math.Between(2200, 3600),
            ease: 'sine.in',
            onComplete: () => r.destroy(),
          });
        }
      },
    });
  }

  showBoard(top5, entry, by) {
    const s = this.scene;
    const { width: W } = s.scale;
    const bw = 860;
    const card = s.add.graphics();
    card.fillStyle(0xfff8e8, 0.97);
    card.fillRoundedRect(W / 2 - bw / 2 - 26, by - 22, bw + 52, top5.length * 74 + 44, 26);
    card.lineStyle(5, 0x5a3210, 1);
    card.strokeRoundedRect(W / 2 - bw / 2 - 26, by - 22, bw + 52, top5.length * 74 + 44, 26);
    card.setAlpha(0);
    this.container.add(card);
    s.tweens.add({ targets: card, alpha: 1, duration: 300 });

    top5.forEach((e, i) => {
      const isMe = e.date === entry.date && e.score === entry.score;
      const row = s.add.container(W / 2 + 600, by + i * 74);
      if (isMe) row.add(s.add.rectangle(0, 26, bw, 66, 0xffd94a, 0.9));
      const style = {
        fontFamily: 'sans-serif', fontSize: '32px',
        color: isMe ? '#9c5a00' : '#5a3210', fontStyle: isMe ? 'bold' : 'normal',
      };
      // 名次：前三奖牌，其余数字徽章；各列固定槽位、连击右对齐，长名字截断
      if (i < 3) {
        const key = ['medal_gold', 'medal_silver', 'medal_bronze'][i];
        row.add(s.add.image(-386, 26, key).setDisplaySize(44, 60));
      } else {
        row.add(s.add.text(-400, 4, `${i + 1}`, style));
      }
      const name = e.name.length > 8 ? `${e.name.slice(0, 8)}…` : e.name;
      row.add(s.add.text(-330, 4, name, style));
      row.add(s.add.text(10, 4, `${e.score}`, style));
      row.add(s.add.text(200, 4, `Lv.${e.level}`, style));
      row.add(s.add.text(400, 4, `x${e.maxCombo}`, style).setOrigin(1, 0));
      this.container.add(row);
      s.tweens.add({ targets: row, x: W / 2, duration: 350, ease: 'back.out', delay: i * 90 });
    });
  }

  destroy() {
    this.container.destroy(true);
  }
}
