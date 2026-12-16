import { COLS } from '../core/constants.js';

export const wrapDelta = (d) => d - Math.round(d / COLS) * COLS;

// Interpolate the heading through a turn. The head starts tangent to the old
// neck, even if the tick changed direction at the exact moment it began.
export function headPose(cells, prev, dir, mix, out, lean = 0, entryLean = 0) {
  const a = prev[0],
    b = cells[0],
    neck = prev[1] || a;
  const dx = wrapDelta(b.x - a.x),
    dy = wrapDelta(b.y - a.y);
  const ox = wrapDelta(a.x - neck.x),
    oy = wrapDelta(a.y - neck.y);
  const turn = (dx || dy) && (ox || oy) && ox * dx + oy * dy === 0;
  const u = Math.min(1, mix * 1.8);
  const blend = turn ? u * u * (3 - 2 * u) : 1;
  const lead = turn ? 0.13 * Math.sin(Math.PI * u) : 0;
  out.angle = Math.atan2(oy * (1 - blend) + dir.y * blend, ox * (1 - blend) + dir.x * blend);
  // Keep the pending turn visible on the very next frame. Carry that angle
  // across the cell boundary and blend it out as the neck follows.
  out.angle += lean + entryLean * (1 - blend);
  out.x = a.x + dx * mix + ox * lead;
  out.y = a.y + dy * mix + oy * lead;
  return out;
}

// Cell zero is the destination. Include the departing tail only while it
// moves. Repeated cells after a multi-apple pickup do not add visual length.
export function spine(cells, prev, path) {
  let count = 0;
  const moving = cells[0].x !== prev[0].x || cells[0].y !== prev[0].y;
  for (let i = 0; i < cells.length + (moving ? 1 : 0); i++) {
    const p = cells[i] || prev.at(-1);
    const a = path[count - 1],
      b = path[count];
    const dx = a ? wrapDelta(p.x - a.x) : p.x,
      dy = a ? wrapDelta(p.y - a.y) : p.y;
    if (a && ((!dx && !dy) || Math.abs(dx) + Math.abs(dy) > 1)) continue;
    b.x = (a?.x || 0) + dx;
    b.y = (a?.y || 0) + dy;
    count++;
  }
  return count;
}
