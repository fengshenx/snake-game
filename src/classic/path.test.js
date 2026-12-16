import test from 'node:test';
import assert from 'node:assert/strict';
import { headPose, spine } from './path.js';

const east = { x: 1, y: 0 };
const west = { x: -1, y: 0 };
const north = { x: 0, y: -1 };
const at = (x, y = 10) => ({ x, y });
const path = () => Array.from({ length: 8 }, () => ({}));

test('turn starts at the old angle and smoothly reaches the new heading', () => {
  const prev = [at(8), at(7), at(6)];
  const next = [at(8, 9), at(8), at(7)];
  const pose = (mix) => headPose(next, prev, north, mix, {});
  assert.deepEqual(pose(0), { x: 8, y: 10, angle: 0 });
  assert.ok(pose(0.25).angle < 0 && pose(0.25).angle > -Math.PI / 2);
  assert.deepEqual(pose(1), { x: 8, y: 9, angle: -Math.PI / 2 });
});
test('head and neck take the short route across each seam', () => {
  const knots = path();
  for (const [dir, from, to] of [
    [east, 23, 0],
    [west, 0, 23],
  ]) {
    const prev = [at(from), at(from - dir.x), at(from - 2 * dir.x)];
    const next = [at(to), ...prev.slice(0, 2)];
    const p = headPose(next, prev, dir, 0.5, {});
    assert.equal(p.x, from + 0.5 * dir.x);
    assert.equal(spine(next, prev, knots), 4);
    assert.equal(knots[3].x, to - dir.x * 3);
  }
  assert.equal(headPose([at(3, 23)], [at(3, 0), at(3, 1)], north, 0.5, {}).y, -0.5);
});
test('growth keeps one tail tip and shield truncation never joins distant cells', () => {
  const prev = [at(7), at(6), at(5), at(4)];
  const knots = path();
  assert.equal(spine([at(8), ...prev, at(4), at(4)], prev, knots), 5);
  assert.equal(spine([at(8), at(7)], prev, knots), 2);
  assert.equal(spine(prev, prev, knots), 4);
});

test('queued heading is continuous across the turn boundary', () => {
  const prev = [at(8), at(7), at(6)];
  const before = headPose(prev, [at(7), at(6), at(5)], east, 1, {}, -0.38);
  const after = headPose([at(8, 9), at(8), at(7)], prev, north, 0, {}, 0, -0.38);
  assert.deepEqual(before, after);
});
