import Phaser from 'phaser';
import { displayText } from '../ui/hud.js';
import { beep } from '../core/audio.js';
import { getScores, renameScore } from '../core/leaderboard.js';
import { createScoreBoard } from '../ui/scoreBoard.js';
import { createNameInput } from '../ui/nameInput.js';

// 进榜颁奖仪式：暗场聚光 → 奖牌落下(Top3) → 名次弹入 → 彩带雨(Top3)
// → Top100 滚动榜单（自动滚到我的名次）→ 常驻"设置名字"按钮
export class Ceremony {
  constructor(scene, rank, entry) {
    this.scene = scene;
    this.rank = rank;
    this.entry = entry;
    const { width: W, height: H } = scene.scale;
    this.container = scene.add.container(0, 0).setDepth(30);
    scene.overlay.setVisible(false);

    const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x10233a, 0);
    this.container.add(dim);
    scene.tweens.add({ targets: dim, fillAlpha: 0.74, duration: 350 });

    const glow = scene.add.graphics();
    for (let i = 12; i >= 1; i--) {
      glow.fillStyle(0xfff3c0, 0.025 + (12 - i) * 0.004);
      glow.fillCircle(W / 2, H * 0.30, 120 + i * 36);
    }
    glow.setAlpha(0);
    this.container.add(glow);
    scene.tweens.add({ targets: glow, alpha: 1, duration: 500 });

    if (rank <= 3) {
      const key = ['medal_gold', 'medal_silver', 'medal_bronze'][rank - 1];
      const medal = scene.add.image(W / 2, -300, key).setDisplaySize(200, 273);
      this.container.add(medal);
      scene.tweens.add({ targets: medal, y: H * 0.20, duration: 700, ease: 'bounce.out', delay: 250 });
      this.time(280, () => beep(180, 0.2, 'sine', 0.16, 70));
    }

    const rankY = rank <= 3 ? H * 0.38 : H * 0.22;
    const rankText = displayText(scene, W / 2, rankY, `第 ${rank} 名`, 108).setOrigin(0.5);
    rankText.setScale(2.2).setAlpha(0);
    this.container.add(rankText);
    scene.tweens.add({ targets: rankText, scale: 1, alpha: 1, duration: 380, ease: 'back.out', delay: 400 });
    this.time(420, () => beep(140, 0.25, 'sine', 0.18, 60));

    const subtitle = rank === 1 ? '荣登榜首！' : rank <= 3 ? '杀入前三！' : rank <= 10 ? '跻身前十' : '新纪录入榜';
    const sub = displayText(scene, W / 2, rankY + 84, subtitle, 52).setOrigin(0.5).setAlpha(0);
    this.container.add(sub);
    scene.tweens.add({ targets: sub, alpha: 1, duration: 300, delay: 750 });

    if (rank <= 3) {
      this.confetti();
      beep(523, 0.16, 'triangle', 0.12);
      this.time(160, () => beep(659, 0.16, 'triangle', 0.12));
      this.time(320, () => beep(784, 0.3, 'triangle', 0.12));
    } else {
      beep(660, 0.16, 'triangle', 0.1, 880);
    }

    // 完整榜单：自动滚到我的名次，可滚轮/拖动查看 Top100
    this.time(800, () => {
      getScores(scene.mode || 'classic').then(list => {
        this.board = createScoreBoard(scene, {
          x: W / 2 - 580, y: rank <= 3 ? H * 0.52 : H * 0.36,
          entries: list, visibleRows: 5, highlightDate: entry.date,
          parent: this.container,
        });
        this.board.scrollToIndex(rank - 1, true);
      });
    });

    // 常驻按钮：设置名字
    const btnBg = scene.add.image(W / 2 - 240, H - 96, 'btn_wide').setDisplaySize(400, 100);
    const btnTxt = displayText(scene, W / 2 - 240, H - 102, '设置名字', 42).setOrigin(0.5);
    this.container.add([btnBg, btnTxt]);
    btnBg.setInteractive({ useHandCursor: true });
    btnBg.on('pointerup', () => this.openNameInput());

    const hint = scene.add.text(W / 2 + 250, H - 96, '按 R 重新开始\nESC 返回菜单', {
      fontFamily: 'sans-serif', fontSize: '30px', color: '#ffffff', align: 'center',
      stroke: '#2a4a70', strokeThickness: 7,
    }).setOrigin(0.5).setAlpha(0);
    this.container.add(hint);
    scene.tweens.add({ targets: hint, alpha: 1, duration: 400, delay: 1400 });
  }

  openNameInput() {
    if (this.scene.nameEntryOpen) return;
    const { width: W, height: H } = this.scene.scale;
    createNameInput(this.scene, {
      x: W / 2, y: H / 2, initial: this.entry.name === '未命名' ? '' : this.entry.name,
      onSubmit: (name) => {
        this.entry.name = name;
        renameScore(this.entry.id, name);
        this.board?.updateName(this.entry.id, name);
      },
    });
  }

  time(delay, fn) {
    this.scene.time.delayedCall(delay, fn);
  }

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

  destroy() {
    this.board?.destroy();
    this.container.destroy(true);
  }
}
