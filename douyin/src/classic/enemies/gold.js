import * as C from '../../core/constants.js';
import { beep } from '../../core/audio.js';
import { EnemySnake } from './base.js';

// 金色小蛇（精英）：8 节、1.2 倍速、限时 18s 逃走；斧头削 2 节不致死（≤3 节则杀）
export class GoldSnake extends EnemySnake {
  constructor(scene) {
    super(scene, {
      name: '金色小蛇', len: C.GOLD_LEN, score: C.GOLD_SCORE,
      respawnMin: C.GOLD_RESPAWN_MIN, respawnMax: C.GOLD_RESPAWN_MAX, retryDelay: 5,
      minDist: C.GOLD_MIN_DIST, priority: 1,
      spawnText: '金色小蛇出现！', spawnColor: '#e89b00',
      killText: '击杀金蛇', retreatText: '金蛇溜走了！', scoreColor: '#e89b00',
      textures: ['snake_head_gold', 'snake_body_gold', 'snake_tail_gold'],
      depthHead: 2.9, depthBody: 2.3,
      burstColors: [0xffd94a, 0xffb020, 0xffffff],
    });
    this.stay = 0;
  }

  stepMs() { return C.BASE_STEP_MS / C.GOLD_SPEED_FACTOR; }

  onSpawn() {
    this.stay = C.GOLD_STAY_S;
    super.onSpawn();
  }

  tick(sec) {
    this.stay -= sec;
    if (this.stay <= 0) this.retreat('金色小蛇逃走了！');
  }

  // 选向同黑蛇（互斥下同场只有一条敌蛇，无需躲其他敌蛇）
  chooseDir() {
    const s = this.scene;
    const head = this.cells[0];
    const cur = this.dir;
    const ph = s.snake[0];
    const pNext = {
      x: (ph.x + s.dir.x + C.COLS) % C.COLS,
      y: (ph.y + s.dir.y + C.COLS) % C.COLS,
    };
    const itemAt = (x, y) => s.foods.some(f => f.x === x && f.y === y)
      || (s.powerup && s.powerup.x === x && s.powerup.y === y)
      || (s.golden && s.golden.x === x && s.golden.y === y)
      || (s.gear && s.gear.x === x && s.gear.y === y);
    let best = cur;
    let bestScore = -Infinity;
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      if (d.x === -cur.x && d.y === -cur.y) continue;
      const nx = (head.x + d.x + C.COLS) % C.COLS;
      const ny = (head.y + d.y + C.COLS) % C.COLS;
      let sc = Math.random() * 2;
      if (d.x === cur.x && d.y === cur.y) sc += 2;
      if (s.stones.some(t => t.x === nx && t.y === ny)) sc -= 1000;
      if (s.snake.some(c => c.x === nx && c.y === ny)) sc -= 1000;
      if (this.cells.some(c => c.x === nx && c.y === ny)) sc -= 1000;
      if (nx === pNext.x && ny === pNext.y) sc -= 500;
      if (itemAt(nx, ny)) sc -= 50;
      sc += s.wrapDist(nx, ny, ph.x, ph.y) * 3;
      if (sc > bestScore) {
        bestScore = sc;
        best = d;
      }
    }
    return best;
  }

  onAxe(ph) {
    if (this.cells.length > 3) {
      const trim = this.scene.axeTrim(2);
      this.cells.splice(this.cells.length - trim, trim);
      this.prevCells = this.cells.map(c => ({ x: c.x, y: c.y }));
      this.scene.fx.burst(ph.x, ph.y, [0xffd94a, 0xffffff, 0xe89b00]);
      this.scene.fx.floatText(ph.x, ph.y - 0.6, '斧头削掉 2 节！', '#e2477f', true);
    } else {
      this.scene.fx.floatText(ph.x, ph.y - 0.6, '劈碎金蛇！', '#e2477f', true);
      this.kill(true);
    }
  }

  playKillSound() {
    beep(520, 0.12, 'triangle', 0.14, 880);
    this.scene.time.delayedCall(90, () => beep(780, 0.16, 'triangle', 0.12, 1100));
  }
}
