import { COLS } from '../core/constants.js';
import tiles from '../tiles.webp';

const atlas = new Image();
atlas.src = tiles;
await atlas.decode();

// Bake aligned, non-repeating masonry into one texture. The wall is one tile
// outside the playable 24 x 24 cells, so it can never hide an edge pickup.
export function masonry(frame = false) {
  const canvas = document.createElement('canvas');
  const n = COLS + (frame ? 2 : 0);
  canvas.width = canvas.height = n * 64;
  const c = canvas.getContext('2d');
  let seed = frame ? 142 : 741;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const size = atlas.naturalWidth / 4;
  c.imageSmoothingQuality = 'high';
  c.fillStyle = '#605339';
  c.fillRect(0, 0, canvas.width, canvas.height);
  const plain = [1, 1, 4, 4, 6, 9, 9, 9, 11, 2, 7, 8, 3, 5, 10, 0];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const edge = Math.min(x, y, n - 1 - x, n - 1 - y);
      if (frame && edge) continue;
      const carved = frame ? (x + y) % 5 === 0 : rand() < (edge < 2 ? 0.24 : 0.075);
      const tile = carved ? 12 + Math.floor(rand() * 4) : plain[Math.floor(rand() * plain.length)];
      c.save();
      c.translate(x * 64 + 32, y * 64 + 32);
      if (rand() < 0.5) c.scale(-1, 1);
      c.drawImage(atlas, (tile % 4) * size, Math.floor(tile / 4) * size, size, size, -32, -32, 64, 64);
      c.fillStyle = frame ? '#3e432b56' : rand() < 0.5 ? '#e6e3bd1c' : '#4b461f09';
      c.fillRect(-32, -32, 64, 64);
      c.restore();
    }
  function path(points, ink) {
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.fillStyle = ink;
    c.fill();
  }
  if (frame) {
    // Recess the joints and grow climbing vines around the outer coping.
    c.fillStyle = '#332a165c';
    c.fillRect(0, 0, n * 64, n * 64);
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < n; i++) {
        c.save();
        c.translate(i * 64, 0);
        path(
          [
            [1, 2],
            [63, 2],
            [55, 10],
            [11, 10],
          ],
          '#ffedaa59',
        );
        path(
          [
            [1, 62],
            [63, 62],
            [55, 54],
            [11, 54],
          ],
          '#291a0f85',
        );
        path(
          [
            [1, 2],
            [9, 11],
            [9, 53],
            [1, 62],
          ],
          '#fffad729',
        );
        path(
          [
            [62, 2],
            [56, 10],
            [56, 54],
            [62, 62],
          ],
          '#2f221f55',
        );
        c.restore();
      }
      for (const start of [58, 410, 1190]) {
        c.save();
        c.translate(start + rand() * 87, 2);
        const stem = new Path2D('M0 0 C56 5 50 52 111 48 S163 4 198 1');
        c.lineWidth = 13;
        c.strokeStyle = '#322915';
        c.stroke(stem);
        c.lineWidth = 8;
        c.strokeStyle = '#65762c';
        c.stroke(stem);
        c.lineWidth = 3;
        c.strokeStyle = '#b4b34b';
        c.stroke(stem);
        for (const [x, y, angle] of [
          [29, 9, 1.2],
          [44, 17, -0.4],
          [61, 33, 2.9],
          [132, 44, -2.2],
          [159, 24, 0.75],
          [176, 9, 0.01],
        ]) {
          c.save();
          c.translate(x, y);
          c.rotate(angle);
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(14, -19, 34, 0);
          c.quadraticCurveTo(14, 18, 0, 0);
          c.lineWidth = 4;
          c.strokeStyle = '#2b3616';
          c.stroke();
          c.fillStyle = '#78912d';
          c.fill();
          path(
            [
              [0, 0],
              [16, -7],
              [32, 0],
            ],
            '#b3c950',
          );
          c.restore();
        }
        c.restore();
      }
      c.translate(n * 64, 0);
      c.rotate(Math.PI / 2);
    }
  }
  if (frame) {
    // Composite the static playfield once below the transparent WebGL layer.
    c.save();
    c.filter = 'saturate(.76)';
    c.drawImage(masonry(), 64, 64);
    c.restore();
    const width = (n - 2) * 64;
    for (let i = 0; i < 4; i++) {
      const edge = c.createLinearGradient(64, 0, 114, 0);
      edge.addColorStop(0, '#1e140c56');
      edge.addColorStop(1, '#1e140c00');
      c.fillStyle = edge;
      c.fillRect(64, 64, 50, width);
      c.translate(n * 64, 0);
      c.rotate(Math.PI / 2);
    }
  }
  return canvas;
}
