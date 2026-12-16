import test from 'node:test';
import assert from 'node:assert/strict';
import { withRules } from '../classic/rules.js';
import { withEndless } from './game.js';
import { enclosed, key } from './combat.js';
import { cards, slots, offers, fusions } from './cards.js';
import { clockText } from './clock.js';
import { inZone, trialRules } from './trial.js';
import { plan } from '../../tools/planner.mjs';
import { events } from './events.js';

const at = (x, y = 12) => ({ x, y });
const noop = () => {};
function game(...ids) {
  const Game = withEndless(withRules(class {}));
  const g = Object.assign(new Game(), {
    hud: { setStats: noop, setEffects: noop, setEquips: noop, setCombo: noop, bump: noop },
    fx: { cue: noop, pickups: noop, burst: noop, floatText: noop, smash: noop, shockwave: noop },
    syncItemVisuals: noop,
    renderWorld: noop,
    time: { delayedCall: noop },
    cameras: { main: { shake: noop } },
    gameOver() {
      this.state = 'over';
    },
    state: 'playing',
    accum: 0,
    best: 0,
  });
  g.resetRound();
  for (const e of g.enemies.list) e.reset(999);
  g.foods = [];
  g.stones = [];
  for (const id of ids) g.learn(id);
  return g;
}

test('开局四系、每系五张技能、全部六种双系融合均可抽取', () => {
  assert.equal(Object.keys(cards).length, 50);
  assert.equal(new Set(fusions.map((f) => f.pair.slice().sort().join('/'))).size, 6);
  for (const c of fusions) {
    const ranks = Object.fromEntries(c.pair.map((id) => [id, 1]));
    assert.ok(!offers(ranks, 3).some((c) => c.pair));
    assert.equal(offers(ranks, 4)[0].id, c.id);
    assert.equal(slots({ ...ranks, [c.id]: 1 }).length, 2);
    for (const id of c.pair)
      assert.equal(Object.values(cards).filter((c) => !c.pair && c.school === id).length, 5);
  }
});
test('技能槽封顶后持续强化，卡不重复，通用卡可以出现', () => {
  assert.equal(offers({ volt: 1 }, 2, () => 0.999)[1].school, null);
  const g = game('fire', 'volt', 'pull', 'crush', 'guard', 'mint');
  for (let i = 0; i < 100; i++) {
    const options = offers(g.ranks, 4 + i);
    assert.equal(new Set(options.map((c) => c.id)).size, 3);
    g.learn(options[0].id);
    assert.equal(slots(g.ranks).length, 6);
  }
  assert.equal(g.mastery, 94);
});
test('经验独立于苹果和长度，选卡时冻结，后续升级至少间隔六秒', () => {
  const g = game('pull');
  g.foods = Array.from({ length: 5 }, (_, i) => at(13, 10 + i));
  g.step();
  assert.deepEqual([g.level, g.xp, g.snake.length], [1, 10, 8]);
  g.updateTimers(15100);
  assert.equal(g.state, 'draft');
  g.update(0, 100);
  assert.equal(g.elapsed, 15.1);
  g.learn(g.options[0].id);
  g.state = 'playing';
  g.xp = 100;
  g.updateTimers(5000);
  assert.equal(g.level, 2);
  g.updateTimers(1050);
  assert.equal(g.level, 3);
});
test('电磁风暴从跨墙吸入的道具位置释放额外闪电', () => {
  const g = game('volt', 'pull', 'storm');
  g.snake = [at(22), at(21), at(20)];
  g.powerup = { ...at(1), type: 'double' };
  g.stones = [at(2)];
  g.step();
  assert.equal(g.stones.length, 0);
  assert.equal(g.combat.bolts, 1);
  assert.equal(g.score, 30);
});
test('开山战斧消耗与恢复，雷神之锤连锁，熔岩碎片留下火焰', () => {
  const g = game('crush', 'volt', 'fire', 'hammer', 'lava');
  g.stones = [at(13), at(16)];
  g.step();
  assert.deepEqual([g.stones.length, g.charges, g.combat.bolts], [0, 5, 1]);
  assert.ok(g.combat.trail.has(key(at(13, 13))));
  g.updateTimers(5000);
  assert.equal(g.charges, 6);
});
test('等离子风暴留下火环，烈焰漩涡能引爆火径', () => {
  const g = game('fire', 'volt', 'pull', 'plasma', 'vortex');
  g.foods = [at(13)];
  g.stones = [at(15), at(16)];
  g.step();
  assert.equal(g.combat.broken, 2);
  assert.ok(g.combat.trail.has(key(at(16))));
  g.stones = [at(16, 13)];
  g.combat.pickups([{ x: 12, y: 11, type: 'shield' }], g.snake[0]);
  assert.equal(g.stones.length, 0);
});
test('磁力粉碎机掉果，下一步吸取，不耗斧子', () => {
  const g = game('pull', 'crush', 'mill');
  g.stones = [at(15)];
  g.step();
  assert.deepEqual(g.foods, [at(15)]);
  g.step();
  assert.equal(g.eaten, 1);
  assert.equal(g.charges, 6);
});
test('火焰牢笼识别跨边界围合，火径到期清除', () => {
  const g = game('fire', 'cage');
  for (const x of [23, 0, 1]) for (const y of [11, 12, 13]) if (x || y !== 12) g.combat.burn(at(x, y));
  assert.deepEqual(enclosed(g.combat.trail), [at(0)]);
  g.combat.tick(3.1);
  assert.equal(g.combat.trail.size, 0);
});
test('碎片和雷暴递归触发的每步破坏量有上限', () => {
  const g = game('volt', 'overload', 'crush', 'shard', 'quake', 'fire', 'lava');
  g.stones = Array.from({ length: 80 }, (_, i) => at(i % 10, Math.floor(i / 10)));
  g.combat.area(at(1, 1), 0, 'volt');
  g.combat.finish();
  assert.equal(g.combat.hits, 16);
  assert.equal(g.score, 160);
  assert.ok(g.combat.effects.length <= 64);
});
test('狂热必须手动触发，按首选流派生效，期间不选卡且结束结算', () => {
  for (const id of ['volt', 'fire', 'crush', 'pull']) {
    const g = game(id);
    g.director.rocks = 10;
    g.xp = 60;
    g.energy = 100;
    assert.equal(g.frenzy, null);
    g.unleash();
    assert.ok(g.raging(id));
    assert.equal(g.energy, 0);
    g.stones = [at(14)];
    g.step();
    g.step();
    g.step();
    assert.equal(g.score, 20);
    g.updateTimers(5100);
    assert.equal(g.frenzy, null);
    assert.match(g.notice, /狂热 \+20/);
    assert.equal(g.state, 'playing');
  }
});
test('六种地图事件可结束，落石避开蛇头，宝巢可直接撞碎', () => {
  for (const id of Object.keys(events)) {
    const g = game('volt');
    g.director.start(id);
    if (id === 'swarm') assert.equal(g.enemies.list.filter((e) => e.alive).length, 3);
    if (id === 'harvest') assert.equal(g.foods.length, 14);
    if (id === 'treasure') assert.equal(g.scoreMultiplier(), 2);
    if (id === 'nest') {
      Object.assign(g.stones[0], at(13));
      g.step();
      assert.equal(g.score, 300);
      assert.ok(g.golden);
    }
    if (g.director.warnings.length) {
      g.director.warnings = [at(13), at(16)];
      g.director.tick(2.1);
      assert.deepEqual(
        g.stones.map((s) => s.x),
        [16],
      );
    }
    g.director.tick(13);
    assert.equal(g.director.id, null);
    assert.equal(g.enemies.list.filter((e) => e.alive).length, 0);
  }
});

test('整屏连锁无法瞬间充满狂热，持续拾取可充满并保留到手动释放', () => {
  const g = game('volt');
  g.charge(0, 200);
  assert.equal(g.energy, 40);
  for (let i = 0; i < 8; i++) {
    g.updateTimers(1000);
    g.charge(0, 13);
  }
  assert.equal(g.energy, 100);
  assert.equal(g.frenzy, null);
  g.unleash();
  g.charge(0, 300);
  assert.equal(g.energy, 0);
});

test('护盾优先，石头、猎蛇和自身碰撞共用保护时间，第三次有效伤害才结算', () => {
  const g = game('volt');
  g.stones = [at(13), at(14), at(15)];
  g.step();
  assert.equal(g.effects.shield, 0);
  assert.equal(g.life.hp, 3);
  g.step();
  assert.equal(g.life.hp, 3);
  g.selfInvuln = 0;
  g.step();
  assert.equal(g.life.hp, 2);
  g.life.hit('重复');
  assert.equal(g.life.hp, 2);
  g.selfInvuln = 0;
  g.snake = [at(15), at(15, 11), at(16, 11), at(16), at(16, 13)];
  g.step();
  assert.equal(g.life.hp, 1);
  g.selfInvuln = 0;
  const e = g.enemies.pack[0];
  e.spawn('tiny');
  e.cells = [at(17), at(18)];
  g.step();
  assert.equal(g.state, 'over');
  assert.match(g.life.reason, /疾行蛇/);
});

function fatal(g) {
  g.effects.shield = g.selfInvuln = 0;
  g.life.hp = 1;
  g.life.hit('测试');
}
test('致命伤逐层消耗免死、幽灵、能量、凤凰和羽毛，同一伤害不串烧', () => {
  const g = game('fire', 'ghost', 'insurance', 'convert', 'phoenix');
  const l = g.life;
  g.combo = 30;
  l.tick(0.1);
  l.bag[0] = 'feather';
  g.energy = 100;
  fatal(g);
  assert.equal(l.insurance, false);
  assert.equal(l.cool.ghost, 0);
  fatal(g);
  assert.equal(l.cool.ghost, 60);
  assert.equal(g.energy, 100);
  fatal(g);
  assert.equal(g.energy, 20);
  assert.equal(l.usedPhoenix, false);
  fatal(g);
  assert.equal(l.hp, 3);
  assert.equal(l.bag[0], 'feather');
  fatal(g);
  assert.equal(l.bag[0], null);
  assert.equal(l.saves, 5);
  fatal(g);
  assert.equal(g.state, 'over');
});

test('蛇魂期间压住升级，8 秒内完成击败复活，否则用羽毛兜底或结算', () => {
  for (const ending of ['kill', 'feather', 'over']) {
    const g = game('volt', 'soul');
    g.xp = 80;
    if (ending === 'feather') g.life.bag[1] = 'feather';
    fatal(g);
    g.updateTimers(500);
    assert.equal(g.state, 'playing');
    assert.equal(g.life.goal, 5);
    if (ending === 'kill') {
      for (const e of g.enemies.pack.slice(0, 5)) e.kill(true);
      assert.equal(g.life.hp, 2);
      assert.equal(g.life.soul, 0);
      assert.equal(g.life.saves, 1);
    } else {
      g.life.tick(7.6);
      assert.equal(g.state, ending === 'over' ? 'over' : 'playing');
      assert.equal(g.life.bag[1], null);
    }
  }
});

test('时间回溯只回到安全位置，分数与已用道具不回滚', () => {
  const g = game('fire', 'rewind');
  g.life.remember();
  g.elapsed = 5;
  g.snake = [at(18), at(17), at(16)];
  g.score = 45;
  fatal(g);
  g.life.tick(0.01);
  assert.deepEqual(g.snake[0], at(12));
  assert.equal(g.score, 45);
  assert.ok(g.life.cool.rewind > 89);

  assert.deepEqual(g.prevSnake, g.snake);
});

test('血量上限、金苹果急救、濒死充能与回血冷却', () => {
  const g = game('volt', 'armor', 'armor', 'armor', 'armor', 'aid', 'surge', 'drain');
  assert.equal(g.life.max, 6);
  g.effects.shield = 0;
  g.life.hp = 2;
  g.life.hit('撞石');
  assert.equal(g.energy, 100);
  g.golden = { ...at(13), ttl: 6 };
  g.step();
  assert.equal(g.life.hp, 2);
  for (let i = 0; i < 32; i++) g.onEnemyKill();
  assert.equal(g.life.hp, 2);
  assert.equal(g.life.recoveryLeft, 12);
  g.elapsed = 12;
  for (let i = 0; i < 16; i++) g.onEnemyKill();
  assert.equal(g.life.hp, 3);
  g.elapsed = 25;
  for (let i = 0; i < 16; i++) g.onEnemyKill();
  assert.equal(g.life.hp, 3);
  g.elapsed = 31;
  for (let i = 0; i < 16; i++) g.onEnemyKill();
  assert.equal(g.life.hp, 4);
});

test('金箱必须迎头拾取，磁场可吸红心，神器满时保留宝箱，重抽不重复', () => {
  const g = game('pull');
  const l = g.life;
  l.hp = 1;
  l.drop(at(14));
  l.drop(at(15), 'heart');
  g.step();
  assert.equal(l.hp, 2);
  assert.equal(l.drops.length, 1);
  l.bag = ['spring', 'dice'];
  g.step();
  assert.equal(l.drops.length, 1);
  assert.ok(l.use(0));
  assert.equal(l.hp, 3);
  l.collect();
  assert.ok(l.bag[0]);
  assert.equal(l.drops.length, 0);
  assert.equal(l.use(1), false);
  g.state = 'draft';
  const before = (g.options = offers(g.ranks, 2));
  assert.equal(l.use(1), true);
  assert.equal(g.options.length, 3);
  assert.ok(g.options.every((c) => !before.includes(c)));
  assert.equal(l.bag[1], null);
});

test('水晶、四叶草、沙漏、王冠与虚空宝石只在有效时消耗', () => {
  const g = game('volt', 'dodge', 'ghost');
  const l = g.life;
  l.bag = ['glass', 'clover'];
  assert.equal(l.use(0), false);
  l.cool.ghost = 30;
  assert.ok(l.use(0));
  assert.equal(l.cool.ghost, 0);
  l.use(1);
  fatal(g);
  assert.equal(l.lucky, 0);
  l.bag = ['gem', 'void'];
  assert.ok(l.use(0));
  assert.ok(l.use(1));
  assert.notDeepEqual(g.snake[0], at(12));
  assert.equal(g.selfInvuln, 5);
  l.bag[1] = 'crown';
  assert.ok(l.use(1));
  assert.equal(g.state, 'draft');
  assert.equal(g.options.length, 3);
  const goal = g.furyTarget;
  g.learn('sanctuary');
  assert.equal(l.hp, 2);
  assert.equal(g.furyTarget, Math.ceil(goal * 0.7));
  assert.equal(slots(g.ranks).length, 3);
});

test('铁甲抵抗同帧连锁，幻影有实体窗口，分裂延后，爆炸跨边界并可躲避', () => {
  const g = game('volt');
  const h = g.enemies,
    e = h.pack[0];
  e.spawn('plated');
  e.hit();
  e.hit();
  assert.equal(e.health, 2);
  e.tick(0.4);
  e.hit();
  e.tick(0.4);
  e.hit();
  assert.equal(e.alive, false);
  e.spawn('wisp');
  e.hit();
  assert.ok(e.alive);
  e.tick(2);
  e.hit();
  assert.equal(e.alive, false);
  e.spawn('split');
  e.hit();
  assert.equal(h.count, 0);
  h.tick(0.01);
  assert.equal(h.count, 2);
  e.spawn('bomb');
  e.cells = [at(23)];
  e.hit();
  g.snake = [at(0), at(1), at(2)];
  g.effects.shield = 0;
  h.tick(1.4);
  assert.equal(g.life.hp, 3);
  h.tick(0.11);
  assert.equal(g.life.hp, 2);
  g.selfInvuln = 0;
  h.blasts = [{ ...at(5), radius: 2, ttl: 1 }];
  h.tick(1.1);
  assert.equal(g.life.hp, 2);
});

test('四系狂热空场有特效与临时增援，达标回血，结束后增援离场', () => {
  for (const id of ['volt', 'fire', 'pull', 'crush']) {
    const g = game(id);
    g.energy = 100;
    g.life.hp = 1;
    g.unleash();
    g.life.hit('爆炸');
    assert.equal(g.life.hp, 1);
    assert.ok(g.combat.effects.some((e) => e.type === id));
    g.updateTimers(400);
    assert.equal(g.enemies.count, 2);
    for (let i = 0; i < g.frenzy.goal; i++) g.onEnemyKill();
    g.updateTimers(4700);
    assert.equal(g.life.hp, 2);
    assert.equal(g.enemies.count, 0);
  }
});
test('敌群密度随时间提高，增援不超过 24 条，开局留安全距离', async () => {
  const { population } = await import('./horde.js');
  assert.deepEqual([0, 60, 120, 180, 300, 420, 600, 3600].map(population), [1, 3, 5, 8, 12, 16, 24, 24]);
  const g = game('volt');
  g.enemies.reinforce(40);
  g.enemies.reinforce(40);
  assert.equal(g.enemies.count, 24);
  for (const e of g.enemies.pack) assert.ok(e.cells.every((p) => g.wrapDist(p.x, p.y, 12, 12) >= 5));
});

test('凤凰涅槃撞石复活只清除附近岩石，远处岩石保留', () => {
  const g = game('volt', 'phoenix');
  g.effects.shield = 0;
  g.life.hp = 1;
  g.stones = [at(13), at(18)];
  g.step();
  assert.equal(g.life.hp, 3);
  assert.deepEqual(g.stones, [at(18)]);
});

test('敌蛇只结算击杀充能与经验，苹果仍然独立结算', () => {
  const g = game('volt');
  const h = g.enemies.pack[0];
  h.spawn('tiny');
  h.kill(true);
  assert.deepEqual([g.energy, g.xp], [7, 2]);
  g.enemies.black.spawn();
  g.enemies.black.kill(true);
  assert.deepEqual([g.energy, g.xp], [14, 4]);
  g.foods = [at(13)];
  g.step();
  assert.deepEqual([g.energy, g.xp], [27, 6]);
});

test('晚局被动回血有共享上限，生命之泉和复活仍可救急', () => {
  const g = game('volt', 'armor', 'armor', 'armor', 'phoenix');
  const l = g.life;
  g.elapsed = 500;
  l.hp = 1;
  l.recover(1);
  assert.equal(l.recoveryLeft, 45);
  l.recover(2);
  assert.equal(l.hp, 2);
  l.bag[0] = 'spring';
  l.use(0);
  assert.equal(l.hp, 4);
  g.energy = 100;
  g.unleash();
  g.frenzy.kills = g.frenzy.goal;
  g.updateTimers(5100);
  assert.equal(l.hp, 4);
  fatal(g);
  assert.equal(l.hp, l.max);
});

test('生命转化消耗能量后有独立冷却，精通强化不能反复补盾', () => {
  const g = game('volt', 'convert', 'guard');
  g.energy = 100;
  fatal(g);
  assert.equal(g.energy, 20);
  g.ranks.guard = 6;
  g.learn('guard');
  assert.equal(g.effects.shield, 0);
  g.energy = 100;
  fatal(g);
  assert.equal(g.state, 'over');
});

test('破盾期间开启狂热也不会把停顿缩短，两个转向都保留', () => {
  const g = game('volt');
  g.stones = [at(13)];
  g.step();
  g.queueTurn(0, -1);
  g.queueTurn(-1, 0);
  g.energy = 100;
  g.unleash();
  assert.equal(g.hitStop, 420);
  for (let i = 0; i < 4; i++) g.update(0, 100);
  assert.equal(g.hitStop, 20);
  assert.equal(g.dirQueue.length, 2);
  assert.deepEqual(g.snake[0], at(13));
});

test('狂热之心最高延长到 7 秒，晚局限制连锁充能', () => {
  const g = game('fire', 'fever', 'fever', 'fever', 'fever');
  g.elapsed = 400;
  assert.equal(g.chargeRate, 4);
  g.chargeBudget = 0;
  g.updateTimers(1000);
  g.charge(0, 100);
  assert.equal(g.energy, 4.8);
  g.energy = 100;
  g.unleash();
  assert.equal(g.frenzy.duration, 7);
});

test('本局钟按游戏时间计，暂停和选卡同时冻结审判，重开清零', () => {
  assert.deepEqual([0, 59.99, 60, 600, 6001].map(clockText), [
    '00:00',
    '00:59',
    '01:00',
    '10:00',
    '100:01',
  ]);
  const g = game('volt');
  g.elapsed = 74.875;
  g.update(0, 75);
  assert.equal(g.trial.active, false);
  g.update(0, 50);
  assert.equal(g.trial.wave, 1);
  const remaining = g.trial.left;
  for (const state of ['draft', 'paused']) {
    g.state = state;
    g.update(0, 100);
    assert.deepEqual([g.elapsed, g.trial.left], [75, remaining]);
  }
  g.state = 'playing';
  g.update(0, 50);
  assert.deepEqual([g.elapsed, g.trial.left], [75.05, remaining - 0.05]);
  g.resetRound();
  assert.deepEqual([g.elapsed, g.trial.next, g.trial.pulses], [0, 75, 0]);
});

test('审判打断普通事件排期，最后一波后才进入升级选择', () => {
  const g = game('fire');
  g.elapsed = 73;
  g.director.next = 0;
  g.director.tick(0.1);
  assert.ok(!g.director.id);
  g.elapsed = 75;
  g.xp = g.need;
  g.updateTimers(50);
  assert.equal(g.state, 'playing');
  const t = g.trial;
  const rocks = g.director.rocks;
  t.blue = { x: 12, y: 12, size: 1 };
  t.gold = null;
  t.left = 0.08;
  g.updateTimers(50);
  assert.equal(t.pulses, 0);
  g.updateTimers(50);
  assert.deepEqual([t.wave, t.escaped, g.state, g.director.rocks], [2, 1, 'playing', rocks]);
  t.gold = { x: 12, y: 12, size: 1 };
  t.left = 0.01;
  g.updateTimers(20);
  assert.deepEqual([t.active, t.goldWins, g.energy, g.score, g.state], [false, 1, 15, 400, 'draft']);
});

test('跨边界的安全区包含两端，后期缩区、加波、缩短反应和休整时间', () => {
  const z = { x: 23, y: 23, size: 2 };
  for (const p of [at(23, 23), at(0, 23), at(23, 0), at(0, 0)]) assert.ok(inZone(p, z));
  for (const p of [at(22, 0), at(0, 1)]) assert.ok(!inZone(p, z));
  const a = trialRules(75),
    b = trialRules(300),
    c = trialRules(600);
  assert.ok(a.waves < b.waves && b.waves < c.waves);
  for (const k of ['width', 'warning', 'rest']) assert.ok(a[k] > b[k] && b[k] > c[k]);
  assert.ok(c.warning > 0 && c.width >= 2);
});

function miss(g) {
  const t = g.trial;
  if (!t.active) t.begin();
  t.blue = { x: 2, y: 0, size: 2 };
  t.gold = null;
  t.left = 0.01;
  g.updateTimers(20);
}

test('审判按蛇头结算，保留 420ms 破盾停顿和救援，耗尽才死亡', () => {
  const g = game('volt', 'phoenix');
  g.snake.push(at(2, 0));
  g.elapsed = 600;
  miss(g);
  assert.deepEqual([g.effects.shield, g.life.hp, g.hitStop], [0, 3, 420]);
  assert.equal(g.trial.left, g.trial.rules.warning + 0.42);
  g.life.hp = 1;
  g.selfInvuln = 0;
  miss(g);
  assert.deepEqual([g.life.saves, g.life.hp, g.state], [1, 3, 'playing']);
  g.life.hp = 1;
  g.selfInvuln = 0;
  miss(g);
  assert.deepEqual([g.state, g.life.reason, g.trial.active], ['over', '未躲过神庙审判', false]);
});

test('狂热抵挡审判会提前结束保护，独立的神器无敌仍然有效', () => {
  const g = game('volt');
  g.elapsed = 500;
  g.energy = 100;
  g.unleash();
  miss(g);
  assert.equal(g.frenzy.left, 2.98);
  g.life.protect(5);
  miss(g);
  assert.equal(g.frenzy.left, 2.96);
  g.selfInvuln = 0;
  miss(g);
  miss(g);
  assert.equal(g.frenzy, null);
  assert.equal(g.life.protected, false);
  assert.equal(g.effects.shield, 1);
});

test('路线推演会穿墙赶到安全区，也会避开即将爆炸的直线路径', () => {
  const g = game('volt');
  g.snake = [at(23), at(22), at(21)];
  g.trial.begin();
  g.trial.blue = { x: 0, y: 12, size: 1 };
  g.trial.gold = null;
  g.trial.left = 0.24;
  g.foods = [at(23, 11)];
  assert.deepEqual(plan(g).direction, { x: 1, y: 0 });
  g.trial.left = 0;
  g.foods = [at(0)];
  g.enemies.blasts = [{ ...at(2), radius: 2, ttl: 0.25 }];
  assert.equal(plan(g).direction.x, 0);
});

test('标记会沿已缓存的两次转弯找通路，公布后不跟着玩家移动', () => {
  const g = game('volt');
  g.elapsed = 600;
  g.stepMs = 96;
  g.queueTurn(0, -1);
  g.queueTurn(-1, 0);
  // The only exit follows the queued U-turn, then runs along the row above the body.
  for (let x = 4; x < 12; x++) {
    g.stones.push(at(x, 10), at(x, 12));
  }
  g.trial.begin();
  const mark = { ...g.trial.blue };
  assert.ok(inZone(at(8, 11), mark));
  g.step();
  g.step();
  g.updateTimers(20);
  assert.deepEqual(g.snake[0], at(11, 11));
  assert.deepEqual(g.trial.blue, mark);
});
