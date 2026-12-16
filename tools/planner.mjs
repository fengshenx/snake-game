// Only visible board state and telegraphed deadlines. No control over spawns,
// no peeking at random numbers and no trial moves on a copy of the game.
import { COLS as N } from '../src/core/constants.js';
import { key } from '../src/endless/combat.js';
const dirs = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];
const heading = (d) => (d.x === 1 ? 0 : d.y === 1 ? 1 : d.x === -1 ? 2 : 3);
const cells = Array.from({ length: N * N }, (_, i) => ({ x: i % N, y: Math.floor(i / N) }));
const neighbors = cells.map((p) => dirs.map((d) => ((p.y + d.y + N) % N) * N + ((p.x + d.x + N) % N)));
const width = 8;
const body = new Uint16Array(N * N),
  risk = new Float32Array(N * N),
  value = new Float32Array(N * N);
const rock = new Uint8Array(N * N),
  blast = new Float32Array(N * N);
const safe = new Uint8Array(N * N),
  goal = new Float32Array(N * N);
function markZone(z, type) {
  if (!z) return;
  for (let y = 0; y < z.size; y++)
    for (let x = 0; x < z.size; x++) safe[((z.y + y) % N) * N + ((z.x + x) % N)] = type;
}
function toZone(p, z) {
  const axis = (x, start) =>
    Math.max(0, Math.abs(((x - start - (z.size - 1) / 2 + N * 2.5) % N) - N / 2) - (z.size - 1) / 2);
  return axis(p.x, z.x) + axis(p.y, z.y);
}
function field(g, trial) {
  const life = g.life;
  body.fill(0);
  risk.fill(0);
  rock.fill(0);
  value.fill(0);
  blast.fill(0);
  safe.fill(0);
  for (let i = g.snake.length - 1; i >= 0; i--) body[key(g.snake[i])] = g.snake.length - i;
  for (const p of g.stones) if (!p.nest) rock[key(p)] = 1;
  for (const e of g.enemies.list) {
    if (!e.alive || e.phased || life.frozen) continue;
    for (const p of e.cells) risk[key(p)] = 100;
    const id = key(e.cells[0]);
    for (const j of neighbors[id]) risk[j] = Math.max(risk[j], 6);
    const forward = neighbors[id][heading(e.dir)];
    risk[forward] = Math.max(risk[forward], 26);
    for (const j of neighbors[forward]) risk[j] = Math.max(risk[j], 2);
  }
  for (const p of g.director.warnings) risk[key(p)] += 12;
  for (const b of g.enemies.blasts) {
    if (b.ttl > 1.2) continue;
    for (let y = -b.radius; y <= b.radius; y++)
      for (let x = -b.radius; x <= b.radius; x++) {
        const j = ((b.y + y + N) % N) * N + ((b.x + x + N) % N);
        if (!blast[j] || blast[j] > b.ttl) blast[j] = b.ttl;
      }
  }
  for (const p of g.foods) value[key(p)] = 3;
  if (g.gear) value[key(g.gear)] = 12;
  if (g.powerup) value[key(g.powerup)] = g.powerup.type === 'shield' ? 24 : 6;
  if (g.golden) value[key(g.golden)] = g.rank('aid') && life.hp < life.max ? 28 : 9;
  for (const p of life.drops) {
    if (p.type === 'heart' && !life.recoveryLeft && life.hp < life.max) value[key(p)] = 32;
    if (p.type === 'chest' && life.bag.includes(null)) value[key(p)] = 19;
  }
  if (trial) {
    markZone(trial.blue, 1);
    markZone(trial.gold, 2);
  }
  // Favor reachable pickups even when just beyond the search horizon.
  let best = Infinity,
    target;
  for (let i = 0; i < value.length; i++)
    if (value[i]) {
      const p = cells[i],
        h = g.snake[0],
        cost = g.wrapDist(p.x, p.y, h.x, h.y) - value[i] * 0.46;
      if (cost < best) {
        best = cost;
        target = p;
      }
    }
  for (const p of cells) {
    const i = key(p);
    goal[i] = target ? g.wrapDist(p.x, p.y, target.x, target.y) : 0;
  }
}

export function plan(g, avoidTrials = true) {
  const trial = avoidTrials && g.trial?.active ? g.trial : null;
  field(g, trial);
  const until = trial?.left ?? Infinity;
  const guard = Math.max(g.selfInvuln, g.life.soul, g.frenzy?.left || 0);
  const horizon = trial ? 10 : 6;
  let beam = [{ at: key(g.snake[0]), dir: heading(g.dir), k: 0, t: 0, cost: 0, charges: g.charges }];
  for (let k = 1; k <= horizon; k++) {
    const candidates = [];
    for (const prev of beam) {
      for (const bend of [0, 1, 3]) {
        const dir = (prev.dir + bend) % 4,
          at = neighbors[prev.at][dir],
          p = cells[at];
        const remaining = g.interval - (k === 1 ? g.accum : 0);
        const t = prev.t + (bend ? Math.min(85, remaining) : remaining) / 1000;
        let blocked = body[at] > k;
        for (let a = prev; a && t - a.t < 1.5; a = a.prev)
          if (at === a.at && k - a.k < g.snake.length) blocked = true;
        const charges = prev.charges - (rock[at] && prev.charges ? 1 : 0);
        const exposed = guard < t;
        const hazard = blocked || (!prev.charges && rock[at]) || (!prev.charges && risk[at] >= 100);
        const blastSoon = blast[at] && blast[at] >= t - 0.04 && blast[at] < t + 0.22;
        let cost = prev.cost;
        if (exposed) {
          if (hazard) cost += 120 / k;
          if (blastSoon) cost += 145;
          cost += Math.min(15, risk[at]) / (k + 1);
          if (neighbors[at].every((n) => body[n] > k + 1 || rock[n] || risk[n] >= 100)) cost += 50;
        }
        if (!blocked && value[at]) {
          let collected = false;
          for (let a = prev; a; a = a.prev) if (at === a.at) collected = true;
          if (!collected) cost -= value[at] / (1 + 0.25 * k);
        }
        let estimate = cost + goal[at] * 0.85;
        if (trial && prev.t <= until) {
          const dist = toZone(p, trial.blue);
          const gold = trial.gold ? toZone(p, trial.gold) : Infinity;
          const steps = ((until - t) * 1000) / g.interval;
          if (t > until) {
            const outcome = safe[prev.at];
            cost += outcome === 2 ? -16 : outcome === 1 ? 0 : guard >= until ? (g.frenzy ? 50 : 0) : 220;
            estimate = cost;
          } else if (guard < until || g.frenzy) {
            estimate += Math.min(
              Math.max(0, dist - steps * 0.55) * 24 + dist * 2,
              Math.max(0, gold - steps * 0.55) * 24 + gold * 2 - 5,
            );
          }
        }
        candidates.push({
          at,
          dir,
          t,
          cost,
          estimate,
          prev,
          k,
          charges,
          first: prev.first ?? dir,
          urgent: prev.urgent || (k <= 2 && exposed && (hazard || blastSoon)),
        });
      }
    }
    candidates.sort((a, b) => a.estimate - b.estimate);
    beam = candidates.slice(0, width);
  }
  const best = beam[0];
  let atDeadline = best;
  while (atDeadline.t > until) atDeadline = atDeadline.prev;
  const danger = guard < until && until < 0.22 && !safe[atDeadline.at];
  return { direction: dirs[best.first], danger: danger || best.urgent };
}
