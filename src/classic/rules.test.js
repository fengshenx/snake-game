import test from 'node:test';
import assert from 'node:assert/strict';
import { withRules } from './rules.js';
import { EnemyManager } from './enemies/index.js';

const noop = () => {};
function round() {
  const game = new (withRules(class {}))();
  Object.assign(game, {
    hud: { setStats: noop, setEffects: noop, setEquips: noop, setCombo: noop, bump: noop },
    fx: { burst: noop, floatText: noop, pull: noop, shockwave: noop },
    time: { delayedCall: noop },
    cameras: { main: { shake: noop } },
    state: 'playing',
    accum: 0,
    best: 0,
    syncItemVisuals: noop,
    renderWorld: noop,
    gameOver() {
      this.state = 'over';
    },
  });
  game.enemies = new EnemyManager(game);
  game.resetRound();
  game.enemies.black.reset(100);
  game.foods = [];
  return game;
}
const at = (x, y = 12) => ({ x, y });
test('连吃五个苹果后升级，连击八秒后清零', () => {
  const g = round();
  g.foods = [13, 14, 15, 16, 17].map((x) => at(x));
  for (let i = 0; i < 5; i++) g.step();
  assert.deepEqual([g.score, g.combo, g.level, g.snake.length, g.stepMs], [70, 5, 2, 8, 216]);
  g.updateTimers(8010);
  assert.equal(g.combo, 0);
});
test('穿墙在两侧平滑插值，反向输入无效', () => {
  const g = round();
  g.snake = [at(23), at(22), at(21)];
  g.dirQueue.push(at(-1, 0));
  g.step();
  assert.deepEqual(g.snake[0], at(0));
  const halves = [];
  g.eachWrap(g.lerpCell(g.prevSnake[0], g.snake[0], 0.5), (x) => halves.push(x));
  assert.deepEqual(halves, [23.5, -0.5]);
});
test('磁铁同时吸取三格，斧头破石，护盾只挡一次', () => {
  const g = round();
  g.equips = ['magnet', 'axe'];
  g.foods = [at(13, 11), at(13, 12), at(13, 13)];
  g.stones = [at(14), at(15), at(16)];
  g.step();
  assert.equal(g.snake.length, 6);
  g.step();
  assert.equal(g.stones.length, 2);
  g.equips = [];
  g.effects.shield = 1;
  g.step();
  assert.equal(g.effects.shield, 0);
  assert.equal(g.state, 'playing');
  g.step();
  assert.equal(g.state, 'over');
});
test('三种敌蛇都能生成，短蛇撞头死亡', () => {
  for (const name of ['black', 'gold', 'red']) {
    const g = round(),
      enemy = g.enemies[name];
    assert.ok(enemy.spawn());
    enemy.cells[0] = at(13);
    g.step();
    assert.equal(g.state, 'over');
  }
});
test('撞到身体结算，暂停不推进', () => {
  const g = round();
  g.snake = [at(12), at(12, 11), at(13, 11), at(13), at(14)];
  g.state = 'paused';
  g.update(0, 80);
  assert.equal(g.accum, 0);
  g.state = 'playing';
  g.step();
  assert.equal(g.state, 'over');
});

test('同一步磁铁吸到普通苹果、三倍星和金苹果，反馈包含真实逐笔分值', () => {
  const g = round();
  const events = [];
  g.fx.pickups = (...args) => events.push(args);
  g.equips = ['magnet'];
  g.foods = [at(13)];
  g.powerup = { ...at(13, 11), type: 'double' };
  g.golden = at(13, 13);
  g.step();
  assert.deepEqual(events, [
    [
      [
        { ...at(13), type: 'fruit', gain: 10 },
        { ...at(13, 11), type: 'double' },
        { ...at(13, 13), type: 'golden', gain: 162 },
      ],
      at(13),
      3,
      230,
    ],
  ]);
  assert.equal(g.score, 172);
  g.foods = [];
  g.step();
  assert.equal(events.length, 1);
});

test('跨边界转弯吸到斧头，只有斧头破石才触发挥砍', () => {
  const g = round();
  const pickups = [],
    hits = [];
  g.fx.pickups = (items, head) => pickups.push({ items, head });
  g.fx.smash = (x, y) => hits.push({ x, y });
  g.equips = ['magnet'];
  g.snake = [at(23), at(22), at(21)];
  g.gear = { ...at(0, 13), type: 'axe' };
  g.dirQueue.push(at(0, -1));
  g.stones = [at(23, 10), at(23, 9)];
  g.effects.shield = 1;
  g.step();
  assert.deepEqual(pickups, [{ items: [{ ...at(0, 13), type: 'axe' }], head: at(23, 11) }]);
  g.step();
  assert.equal(g.effects.shield, 1);
  g.equips = [];
  g.step();
  assert.equal(g.effects.shield, 0);
  assert.deepEqual(hits, [at(23, 10)]);
});

test('快速掉头逐格走完两次转向，保留余帧且直行恢复原速', () => {
  const g = round();
  g.queueTurn(-1, 0);
  assert.equal(g.dirQueue.length, 0);
  g.queueTurn(0, -1);
  g.queueTurn(-1, 0);
  g.queueTurn(0, 1);
  assert.equal(g.dirQueue.length, 2);
  g.update(0, 16);
  assert.ok(g.lean < 0);
  assert.deepEqual(g.snake[0], at(12));
  g.update(0, 70);
  assert.deepEqual(g.snake[0], at(12, 11));
  g.update(0, 91);
  assert.deepEqual(g.snake[0], at(11, 11));
  assert.ok(Math.abs(g.accum - 7) < 1e-6);
  g.update(0, 100);
  g.update(0, 100);
  assert.deepEqual(g.snake[0], at(11, 11));
  g.update(0, 24);
  assert.deepEqual(g.snake[0], at(10, 11));
});

test('破盾完整停顿 420ms，期间缓存转向，慢速下也不跳过转角碰撞', () => {
  const g = round();
  g.effects.shield = 1;
  g.effects.slow = 3;
  g.stones = [at(13), at(13, 11)];
  g.step();
  assert.equal(g.hitStop, 420);
  g.queueTurn(0, -1);
  g.queueTurn(-1, 0);
  for (let i = 0; i < 4; i++) g.update(0, 100);
  g.update(0, 20);
  assert.deepEqual(g.snake[0], at(13));
  assert.equal(g.accum, 0);
  assert.equal(g.dirQueue.length, 2);
  g.update(0, 86);
  assert.equal(g.state, 'over');
  assert.equal(g.dirQueue.length, 1);
});

test('接近格子边界才按键不额外等一格，穿墙后连续转向', () => {
  const g = round();
  g.snake = [at(23, 0), at(22, 0), at(21, 0)];
  g.accum = 224;
  g.queueTurn(0, -1);
  g.queueTurn(1, 0);
  g.update(0, 16);
  assert.deepEqual(g.snake[0], at(23, 23));
  g.update(0, 76);
  assert.deepEqual(g.snake[0], at(0, 23));
});
