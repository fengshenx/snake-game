import * as C from '../../core/constants.js';
import { beep } from '../../core/audio.js';
import { EnemySnake } from './base.js';

// 小黑蛇：躲避玩家、绕开道具与石头，斧头一劈即死，撞石死无分
export class BlackSnake extends EnemySnake {
  constructor(scene) {
    super(scene, {
      name: '小黑蛇', len: C.ENEMY_LEN, score: C.ENEMY_SCORE,
      respawnMin: C.ENEMY_RESPAWN_MIN, respawnMax: C.ENEMY_RESPAWN_MAX, retryDelay: 3,
      minDist: C.ENEMY_MIN_DIST, priority: 0,
      spawnText: '小黑蛇出现！', spawnColor: '#55556a',
      killText: '击杀', retreatText: '黑蛇溜走了！', scoreColor: '#e89b00',
      textures: ['snake_head', 'snake_body', 'snake_tail'], tint: 0x55556a,
      depthHead: 2.8, depthBody: 2.2,
      burstColors: [0x55556a, 0x9999aa, 0xffffff],
    });
  }

  // 选向：不回头；石头/玩家/自身/道具格扣分，离玩家头越远越好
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

  onStone() {
    this.kill(false, '小黑蛇撞死了');
  }

  playKillSound() {
    beep(180, 0.15, 'sawtooth', 0.12, 60);
    this.scene.time.delayedCall(100, () => beep(90, 0.2, 'square', 0.1, 45));
  }
}
