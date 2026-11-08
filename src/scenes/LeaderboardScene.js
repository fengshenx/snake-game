import Phaser from 'phaser';
import { displayText } from '../ui/hud.js';
import { getScores } from '../core/leaderboard.js';

// 本地排行榜 Top20：名次 / 名字 / 分数 / 等级 / 最大连击
export class LeaderboardScene extends Phaser.Scene {
  constructor() {
    super('Leaderboard');
  }

  create() {
    const { width, height } = this.scale;
    this.add.image(width / 2, height / 2, 'sky').setDisplaySize(width, height);

    displayText(this, width / 2, 110, '排行榜 · 本地 Top 20', 84).setOrigin(0.5);

    const cx = width / 2;
    const cols = [
      { label: '名次', x: cx - 560 },
      { label: '名字', x: cx - 380 },
      { label: '分数', x: cx - 60 },
      { label: '等级', x: cx + 200 },
      { label: '最大连击', x: cx + 420 },
    ];
    const textStyle = { fontFamily: 'sans-serif', fontSize: '34px', color: '#5a3210' };
    for (const c of cols) {
      this.add.text(c.x, 220, c.label, { ...textStyle, fontStyle: 'bold' });
    }

    getScores().then(list => {
      if (!list.length) {
        displayText(this, cx, height * 0.55, '还没有记录，去玩一局吧！', 48).setOrigin(0.5);
        return;
      }
      list.forEach((e, i) => {
        const y = 290 + i * 42;
        const color = i === 0 ? '#e89b00' : '#5a3210';
        const style = { ...textStyle, fontSize: '30px', color, fontStyle: i < 3 ? 'bold' : 'normal' };
        this.add.text(cols[0].x, y, `${i + 1}`, style);
        this.add.text(cols[1].x, y, e.name, style);
        this.add.text(cols[2].x, y, `${e.score}`, style);
        this.add.text(cols[3].x, y, `Lv.${e.level}`, style);
        this.add.text(cols[4].x, y, `x${e.maxCombo}`, style);
      });
    });

    const bg = this.add.image(cx, height - 110, 'btn_wide').setDisplaySize(480, 112);
    displayText(this, cx, height - 118, '返回', 46).setOrigin(0.5);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerup', () => this.scene.start('Menu'));
    this.input.keyboard.on('keydown-ESC', () => this.scene.start('Menu'));
  }
}
