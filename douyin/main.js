/// <reference path="./.dy/dy.d.ts" />

import { createView } from './view.js';
import { createFeed } from './scenes/feed.js';
import { mute } from './src/core/audio.js';
import {
  archiveLoaded,
  flushArchive,
  getFeedTaps,
  initArchive,
  soundEnabled,
} from './src/core/leaderboard.js';

const ready = dy.deferFeedReady();
if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);

const canvas = document.getElementById('game');
const view = createView(canvas);
const state = { feedTaps: 0 };
const feed = createFeed(state, { refreshHud });

let snapshot = typeof dy.getSafeArea === 'function' ? dy.getSafeArea() : null;
let wanted = 'feed';
let activeName = '';
let active = null;
let detail = null;
let detailRequest = null;
let detailPreloaded = false;
let loadFailed = false;
let loadProgress = 0;
let readySent = false;
let paused = true;
let last = performance.now();
let animationTime = last / 1000;
let frameId = null;
let lastFrameAt = 0;
let hudDirty = true;
let hudImmediate = true;
let lastHudPaint = 0;
let disposed = false;
let safeSubscription = null;

function refreshHud(immediate = false) {
  hudDirty = true;
  if (immediate) hudImmediate = true;
}

function paintLoading() {
  view.paintHud((ctx, layout) => {
    const { box, width, height, fontFamily } = layout;
    const s = Math.max(0.55, Math.min(width / 390, height / 844));
    const cx = (box.left + box.right) / 2;
    const cy = (box.top + box.bottom) / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(7, 18, 11, 0.58)';
    const w = Math.min(box.right - box.left - 24 * s, 280 * s);
    const h = 140 * s;
    const x = cx - w / 2;
    const y = cy - h / 2;
    ctx.beginPath();
    const r = 18 * s;
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 224, 160, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffe58a';
    ctx.font = `900 ${24 * s}px ${fontFamily}`;
    ctx.fillText('贪吃蛇 · 丛林神庙', cx, y + 38 * s, w - 20 * s);
    ctx.fillStyle = '#f0e7cf';
    ctx.font = `600 ${13 * s}px ${fontFamily}`;
    ctx.fillText(
      loadFailed ? '详情加载失败 · 轻点重试' : `正在加载详情 · ${Math.round(loadProgress * 100)}%`,
      cx,
      y + 76 * s,
      w - 20 * s,
    );
    if (!loadFailed) {
      const bw = w - 40 * s;
      const bx = cx - bw / 2;
      const by = y + 98 * s;
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(bx, by, bw, 8 * s);
      ctx.fillStyle = '#ffd24a';
      ctx.fillRect(bx, by, Math.max(6, bw * Math.max(0.05, Math.min(1, loadProgress))), 8 * s);
    }
    ctx.restore();
  });
}

function paintHud(now) {
  if (active && activeName === wanted) {
    view.paintHud((ctx, layout) => active.drawHud(ctx, layout));
  } else {
    paintLoading();
  }
  hudDirty = false;
  hudImmediate = false;
  lastHudPaint = now;
}

function layout() {
  active?.cancel?.();
  view.layout(snapshot, wanted);
  refreshHud(true);
}

function mount(scene) {
  if (active === scene) return;
  const prev = active;
  if (prev) {
    prev.cancel?.();
    prev.unmount?.();
    if (prev === detail && typeof dy !== 'undefined') {
      dy.disposePlatform?.({ sceneOnly: true });
    }
  }
  active = scene;
  activeName = wanted;
  if (scene !== detail) view.hideLayers?.();
  detail?.invalidateLayers?.();
  active.mount?.();
  refreshHud(true);
}

function loadDetailModule() {
  return import('./scenes/detail.js');
}

function syncScene() {
  if (wanted === 'feed') {
    mount(feed);
    return;
  }
  if (detail) {
    mount(detail);
    return;
  }
  loadProgress = Math.max(loadProgress, 0.15);
  refreshHud(true);
  if (detail || detailRequest || loadFailed) return;
  detailRequest = loadDetailModule()
    .then((module) => {
      loadProgress = 0.65;
      refreshHud(true);
      return module.createDetail(state, refreshHud, view);
    })
    .then((scene) => {
      loadProgress = 1;
      detail = scene;
    })
    .catch((error) => {
      console.warn('[贪吃蛇] 详情加载失败', error);
      loadFailed = wanted === 'detail';
    })
    .finally(() => {
      detailRequest = null;
      if (wanted === 'detail' || (wanted === 'feed' && detail)) syncScene();
      else refreshHud(true);
    });
}

function prefetchDetailIfFeed() {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch((error) => {
    detailPreloaded = false;
    console.warn('[贪吃蛇] 详情分包预加载失败', error);
  });
}

for (const type of ['click', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  canvas.addEventListener(type, (event) => {
    const point = view.input(event);
    if (wanted === 'detail' && loadFailed && (type === 'click' || type === 'pointerup') && point.inside) {
      loadFailed = false;
      syncScene();
      return;
    }
    if (!active || activeName !== wanted) return;
    if (type === 'click' && !point.inside) return;
    active.input(type, point, event);
  });
}

function onLifecycle(next) {
  const wasPaused = paused;
  paused = !next.visible;
  const scene = next.scene ?? 'feed';
  const sceneChanged = scene !== wanted;
  if (sceneChanged) {
    wanted = scene;
    loadFailed = false;
    loadProgress = 0;
  }
  if (paused) {
    active?.cancel?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  if (wasPaused) {
    last = performance.now();
    lastFrameAt = 0;
  }
  if (sceneChanged || activeName !== wanted) {
    layout();
    syncScene();
  } else if (wasPaused) {
    refreshHud(true);
  }
  if (readySent && next.type === 'show') {
    setTimeout(prefetchDetailIfFeed, 0);
    if (archiveLoaded()) flushArchive();
  }
  scheduleFrame();
}

dy.onLifecycleChange(onLifecycle);

if (typeof dy.watchSafeArea === 'function') {
  safeSubscription = dy.watchSafeArea((value) => {
    snapshot = value || (typeof dy.getSafeArea === 'function' ? dy.getSafeArea() : null);
    if (!paused) layout();
    else refreshHud(true);
  });
} else if (typeof dy.onSafeAreaChange === 'function') {
  dy.onSafeAreaChange((next) => {
    snapshot = next || (typeof dy.getSafeArea === 'function' ? dy.getSafeArea() : null);
    if (!paused) layout();
    else refreshHud(true);
  });
}

window.addEventListener('resize', () => {
  snapshot = typeof dy.getSafeArea === 'function' ? dy.getSafeArea() : snapshot;
  if (!paused) layout();
});

async function loadFont() {
  const path = 'fonts/NotoSansSC-Subset.ttf';
  let family = typeof dy.loadFont === 'function' ? dy.loadFont(path) : null;
  if (!family && typeof FontFace === 'function' && document.fonts) {
    const face = await new FontFace('TelovSnakeUI', 'url(' + path + ')').load();
    document.fonts.add(face);
    family = face.family;
  }
  if (family) {
    view.setFont(JSON.stringify(family) + ', "PingFang SC", "Microsoft YaHei", sans-serif');
    refreshHud(true);
  }
}

function scheduleFrame() {
  if (!paused && frameId === null) frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (paused) return;
  if (now - lastFrameAt < 12) {
    scheduleFrame();
    return;
  }
  lastFrameAt = now;
  const elapsed = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  animationTime += elapsed;
  if (active && activeName === wanted) active.update?.(animationTime, elapsed);
  const backgroundChanged = view.setBackground(
    active && activeName === wanted && active.background ? active.background() : 'temple',
  );
  const live = !!(active && activeName === wanted && active.hudLive?.());
  let painted = false;
  if (hudDirty && (hudImmediate || !live || now - lastHudPaint >= 66 || !active)) {
    paintHud(now);
    painted = true;
  } else if (live && now - lastHudPaint >= 66) {
    paintHud(now);
    painted = true;
  }
  const layersChanged = !!(
    active &&
    activeName === wanted &&
    active.paintLayers &&
    active.paintLayers(view)
  );
  const boardVisible = !!(active && activeName === wanted && active.boardVisible?.());
  const boardLive = !!(active && activeName === wanted && active.boardLive?.());
  if (painted || backgroundChanged || boardLive || layersChanged) {
    view.render({
      boardRect: active?.shakeRect || active?.boardRect || null,
      boardVisible,
    });
  }
  if (!readySent && active && activeName === wanted) {
    readySent = true;
    ready();
    setTimeout(() => {
      loadFont().catch((error) => console.warn('[字体] 中文字体加载失败', error));
      prefetchDetailIfFeed();
    }, 0);
  }
  scheduleFrame();
}

initArchive().then(() => {
  state.feedTaps = getFeedTaps();
  if (!soundEnabled()) mute(true);
  if (detail) detail.onArchiveLoaded?.();
  refreshHud(true);
});

function dispose() {
  if (disposed) return;
  disposed = true;
  if (frameId !== null) {
    cancelAnimationFrame(frameId);
    frameId = null;
  }
  paused = true;
  dy.offLifecycleChange?.(onLifecycle);
  safeSubscription?.unsubscribe?.();
  active?.cancel?.();
  active?.unmount?.();
  detail?.dispose?.();
  detail = null;
  feed.dispose?.();
  view.dispose();
  if (typeof dy !== 'undefined') dy.disposePlatform?.({ sceneOnly: false });
}

window.addEventListener('pagehide', (event) => {
  if (event && event.persisted) return;
  dispose();
});
window.addEventListener('pageshow', () => {
  if (disposed) return;
  paused = false;
  last = performance.now();
  lastFrameAt = 0;
  refreshHud(true);
  scheduleFrame();
});
