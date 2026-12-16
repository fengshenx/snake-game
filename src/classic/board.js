import * as T from 'three';
import { COLS as N } from '../core/constants.js';
import { masonry } from './temple.js';
import { serpent } from './serpent.js';
import { items } from './props.js';

export function createBoard(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: false });
  const camera = new T.OrthographicCamera(-0.5, N - 0.5, 0.5, 0.5 - N, 0.1, 30);
  camera.position.z = 12;
  const scene = new T.Scene();
  const border = masonry(true);
  border.className = 'masonry';
  canvas.after(border);
  const shadows = new T.InstancedMesh(
    new T.CircleGeometry(1, 12),
    new T.MeshBasicMaterial({ color: 0x81704a }),
    128,
  );
  shadows.frustumCulled = false;
  scene.add(shadows);
  const transform = new T.Matrix4();
  function shadow(x, y, r) {
    transform.makeScale(r, r * 0.87, 1).setPosition(x + 0.04, -y - 0.15, -0.9);
    shadows.setMatrixAt(shadows.count++, transform);
  }
  const drawItems = items(scene);
  const player = serpent(scene, true),
    rivals = [serpent(scene, false)];
  let slowFrames = 0,
    lastFrame = 0,
    compact = false;
  let resized = true,
    mode;
  const resize = new ResizeObserver(() => (resized = true));
  resize.observe(canvas);
  function draw(g) {
    const now = performance.now();
    if (mode !== g.mode) {
      slowFrames = 0;
      compact = false;
    }
    // A sustained drop below 40 fps lowers pixel cost once, never physics frequency.
    if (g.mode === 'rogue' && !compact) {
      const dt = now - lastFrame;
      slowFrames = dt > 25 && dt < 125 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames >= 12) {
        compact = true;
        resized = true;
      }
    }
    lastFrame = now;
    if (resized || mode !== g.mode) {
      mode = g.mode;
      const width = canvas.clientWidth;
      const ratio = compact ? 1 : mode === 'rogue' && width > 480 ? 1.35 : 2;
      const size = Math.min(compact ? 600 : 1104, Math.round(width * Math.min(ratio, devicePixelRatio)));
      if (size && size !== canvas.width) renderer.setSize(size, size, false);
      resized = !width;
    }
    const t = now / 1000;
    shadows.count = 0;
    drawItems(g, t, shadow);
    shadows.instanceMatrix.needsUpdate = true;
    let count = 0;
    for (const e of g.enemies.list) {
      if (!e.alive) continue;
      const rival = (rivals[count++] ??= serpent(scene, false));
      const variant = e.kind ? 3 : e === g.enemies.gold ? 1 : e === g.enemies.red ? 2 : 0;
      const paint = g.life?.frozen
        ? 0x9be5ff
        : e.phased
          ? 0xd2beff
          : e.immune
            ? 0xffedc3
            : (e.paint ??
              (variant === 0
                ? 0x8131ba
                : variant === 1
                  ? 0xffab0a
                  : e.dashWarn > 0 && Math.sin(20 * t) > 0
                    ? 0xffbba0
                    : 0xff3124));
      rival(e.cells, e.prevCells, e.dir, Math.min(1, e.accum / e.stepMs()), paint, t, variant, false);
    }
    for (; count < rivals.length; count++) rivals[count](null);
    player(
      g.snake,
      g.prevSnake,
      g.dir,
      Math.min(1, g.accum / g.interval),
      g.life?.hurt
        ? 0xff5151
        : g.life?.soul
          ? 0xbe8fff
          : g.life?.ghost
            ? 0xb4f7ff
            : g.frenzy
              ? g.furyColor
              : 0x75b62c,
      t,
      0,
      g.effects.shield || g.life?.protected,
      g.frenzy ? 1 : g.life?.protected ? 0.45 : 0,
      g.lean,
      g.entryLean,
    );
    renderer.render(scene, camera);
  }
  return draw;
}
