import { plan } from './planner.mjs';
import { withEndless } from '../src/endless/game.js';
import { withRules } from '../src/classic/rules.js';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const limit = Number(args[0] || 1200);
const seeds = Number(args[1] || 3);
if (!Number.isInteger(seeds) || seeds < 1) throw new Error('Provide a positive seed count');
const median = (times) => (times[times.length / 2 - 1] + times[times.length / 2]) / 2;
if (!Number.isInteger(limit) || limit < 1)
  throw new Error('Provide a positive integer duration in seconds');
const avoidTrials = !process.argv.includes('--ignore-trials');
const noop = () => {};
const Game = withEndless(withRules(class {}));
const priority = [
  'pull',
  'drain',
  'insurance',
  'surge',
  'ghost',
  'phoenix',
  'convert',
  'rewind',
  'nimble',
  'guard',
  'regen',
  'armor',
  'soul',
];
function useBag(g, danger) {
  const life = g.life;
  for (const [slot, id] of life.bag.entries()) {
    if (!id || id === 'feather') continue;
    if (
      id === 'dice' &&
      (g.state !== 'draft' ||
        g.gift ||
        g.options.some((c) => c.pair || (priority.includes(c.id) && !g.rank(c.id))))
    )
      continue;
    if (id === 'spring' && (life.hp > 1 || life.soul)) continue;
    if (
      (id === 'gem' || id === 'void') &&
      (!danger || life.protected || g.energy >= 100 || g.effects.shield)
    )
      continue;
    if (id === 'glass' && !Object.values(life.cool).some((t) => t > 30)) continue;
    if (life.use(slot)) return 1;
  }
  return 0;
}
function draft(g, strategy, core) {
  const options = g.options;
  if (g.gift) return options.find((c) => c.id === 'sanctuary') || options[0];
  if (strategy === 'single')
    return (
      options.find((c) => c.school === core && !g.rank(c.id)) ||
      options.find((c) => c.school === core) ||
      options[1]
    );
  const pair = options.find((c) => c.pair);
  if (pair) return pair;
  if (strategy === 'mixed') {
    const picks = ['pull', 'volt', 'coil', 'chain', 'guard', 'fever', 'battery', 'crush', 'fire'];
    for (const id of picks) {
      const card = options.find((c) => c.id === id && !g.rank(c.id));
      if (card) return card;
    }
  }
  if (strategy === 'survival') {
    for (const id of priority) {
      const card = options.find((c) => c.id === id && !g.rank(c.id));
      if (card) return card;
    }
  }
  return options[0];
}
function round(strategy, core, game) {
  let seed = 42 + game;
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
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
  g.learn(core);
  let uses = 0,
    protectedFrames = 0,
    heals = 0;
  const heal = g.life.heal.bind(g.life);
  g.life.heal = (n) => {
    const hp = heal(n);
    heals += hp || 0;
    return hp;
  };
  let lastHead,
    plans = 0,
    casts = 0;
  let frames = 0;
  while (frames < limit * 20) {
    if (g.state === 'over') break;
    if (g.life.protected) protectedFrames++;
    if (g.state === 'draft') {
      uses += useBag(g, false);
      g.learn(draft(g, strategy, core).id);
      g.state = 'playing';
    }
    if (g.snake[0] !== lastHead && !g.hitStop) {
      lastHead = g.snake[0];
      const { direction, danger } = plan(g, avoidTrials);
      plans++;
      const burst =
        danger ||
        g.life.soul ||
        (g.life.hp > 1 &&
          g.enemies.count >= 8 &&
          (!avoidTrials || (g.trial?.countdown ?? Infinity) > 22));
      if (g.energy >= 100 && burst && !g.frenzy) {
        g.unleash();
        casts++;
      }
      uses += useBag(g, danger);
      if (g.state === 'draft') {
        lastHead = null;
        continue;
      }
      if (
        lastHead === g.snake[0] &&
        !g.dirQueue.length &&
        (direction.x !== g.dir.x || direction.y !== g.dir.y)
      )
        g.queueTurn(direction.x, direction.y);
    }
    g.update(frames * 50, 50);
    frames++;
    if (!Number.isFinite(g.score) || g.snake.length > 60) throw Error(core);
  }

  return {
    uses,
    plans,
    casts,
    pulses: g.trial?.pulses || 0,
    missed: g.trial?.misses || 0,
    reason: g.life.reason,
    heals,
    protectedSeconds: protectedFrames * 0.05,
    seconds: Math.round(g.elapsed),
    saves: g.life.saves,
    alive: g.state !== 'over',
  };
}
const random = Math.random;
try {
  const all = [];
  for (const strategy of ['fused', 'survival', 'mixed', 'single']) {
    const runs = [];
    for (let game = 0; game < seeds; game++)
      for (const core of ['volt', 'fire', 'pull', 'crush']) runs.push(round(strategy, core, game));
    all.push(...runs);
    const times = runs.map((r) => r.seconds).sort((a, b) => a - b);
    console.log(strategy, {
      times,
      plans: runs.reduce((n, r) => n + r.plans, 0),
      casts: runs.reduce((n, r) => n + r.casts, 0),
      pulses: runs.reduce((n, r) => n + r.pulses, 0),
      missed: runs.reduce((n, r) => n + r.missed, 0),
      trialDeaths: runs.filter((r) => !r.alive && r.reason === '未躲过神庙审判').length,
      uses: runs.reduce((n, r) => n + r.uses, 0),
      healed: runs.reduce((n, r) => n + r.heals, 0),
      saves: runs.reduce((n, r) => n + r.saves, 0),
      protectedPct: Math.round(
        (100 * runs.reduce((n, r) => n + r.protectedSeconds, 0)) /
          runs.reduce((n, r) => n + r.seconds, 0),
      ),
      median: median(times),
      reached660: runs.filter((r) => r.seconds >= 660).length,
      aliveAtLimit: runs.filter((r) => r.alive).length,
    });
  }
  const sorted = all.map((r) => r.seconds).sort((a, b) => a - b);
  console.log('summary', {
    limit,
    avoidTrials,
    rounds: sorted.length,
    median: median(sorted),
    min: sorted[0],
    max: sorted.at(-1),
    deathsByTrial: all.filter((r) => !r.alive && r.reason === '未躲过神庙审判').length,
    reached: [180, 300, 420, 600, 660, 900, 1200]
      .filter((t) => t <= limit)
      .map((t) => [t, sorted.filter((s) => s >= t).length]),
    alive: all.filter((r) => r.alive).length,
  });
} finally {
  Math.random = random;
}
