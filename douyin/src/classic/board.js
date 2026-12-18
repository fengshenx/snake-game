import * as T from 'three';
import { COLS as N } from '../core/constants.js';
import { masonry } from './temple.js';
import { serpent } from './serpent.js';
import { items } from './props.js';

export function createBoard(assets) {
  const camera = new T.OrthographicCamera(-1.5, N + 0.5, 1.5, 0.5 - N - 1, 0.1, 30);
  camera.position.z = 12;
  const scene = new T.Scene();

  const frameCanvas = masonry(assets.tiles, true);
  const frameTexture = new T.CanvasTexture(frameCanvas);
  frameTexture.colorSpace = T.SRGBColorSpace;
  frameTexture.minFilter = T.LinearFilter;
  frameTexture.generateMipmaps = false;
  const frameMaterial = new T.MeshBasicMaterial({ map: frameTexture });
  const frame = new T.Mesh(new T.PlaneGeometry(N + 2, N + 2), frameMaterial);
  frame.position.set((N - 1) / 2, -(N - 1) / 2, -2);
  scene.add(frame);

  const shadows = new T.InstancedMesh(
    new T.CircleGeometry(1, 12),
    new T.MeshBasicMaterial({ color: 0x81704a }),
    128,
  );
  shadows.frustumCulled = false;
  scene.add(shadows);
  const transform = new T.Matrix4();
  function shadow(x, y, r) {
    if (shadows.count >= 128) return;
    transform.makeScale(r, r * 0.87, 1).setPosition(x + 0.04, -y - 0.15, -0.9);
    shadows.setMatrixAt(shadows.count++, transform);
  }

  const drawItems = items(scene, assets.props);
  const player = serpent(scene, true, assets.heads);
  const rivals = [serpent(scene, false, assets.heads)];
  let mode;
  let overlayMesh = null;
  let overlayTexture = null;

  function attachOverlay(texture) {
    overlayTexture = texture;
    const material = new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    overlayMesh = new T.Mesh(new T.PlaneGeometry(N, N), material);
    overlayMesh.position.set((N - 1) / 2, -(N - 1) / 2, -1.5);
    overlayMesh.renderOrder = -1;
    scene.add(overlayMesh);
  }

  function update(g, now) {
    const currentMode = g.mode || 'classic';
    mode = currentMode;
    const t = now / 1000;
    shadows.count = 0;
    drawItems(g, t, shadow);
    if (shadows.count > 0) {
      shadows.instanceMatrix.clearUpdateRanges?.();
      shadows.instanceMatrix.addUpdateRange?.(0, shadows.count * 16);
    }
    shadows.instanceMatrix.needsUpdate = true;

    let count = 0;
    for (const e of g.enemies.list) {
      if (!e.alive) continue;
      const rival = (rivals[count++] ??= serpent(scene, false, assets.heads));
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
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.traverse((obj) => {
      obj.geometry?.dispose?.();
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of list) {
        if (!mat) continue;
        mat.map?.dispose?.();
        mat.dispose?.();
      }
    });
    frameTexture.dispose();
    overlayTexture?.dispose?.();
  }

  return { scene, camera, update, attachOverlay, dispose };
}
