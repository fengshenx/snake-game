import { loadImage } from '../assets.js';
import { UI_META } from './meta.js';

const IMAGE_FILES = {
  home: 'ui/home.png',
  feedHero: 'ui/feed-hero.png',
  core: 'ui/core-panel.png',
  classicHud: 'ui/classic-hud.png',
  endlessHud: 'ui/endless-hud.png',
  dialogShort: 'ui/dialog-short.png',
  dialogMid: 'ui/dialog-mid.png',
  dialogShell: 'ui/dialog-shell.png',
  draftShell: 'ui/draft-shell.png',
  dialogClose: 'ui/dialog-close.png',
  cardVolt: 'ui/card-volt.png',
  cardFire: 'ui/card-fire.png',
  cardPull: 'ui/card-pull.png',
  cardCrush: 'ui/card-crush.png',
  cardLife: 'ui/card-life.png',
  cardGift: 'ui/card-gift.png',
  cardNeutral: 'ui/card-neutral.png',
  btnBlue: 'ui/btn-blue.png',
  btnGreen: 'ui/btn-green.png',
  medalVolt: 'ui/medal-volt.png',
  medalFire: 'ui/medal-fire.png',
  medalPull: 'ui/medal-pull.png',
  medalCrush: 'ui/medal-crush.png',
  medalLife: 'ui/medal-life.png',
  medalGift: 'ui/medal-gift.png',
  medalNeutral: 'ui/medal-neutral.png',
  slotSlow: 'ui/slot-active-slow.png',
  slotMagnet: 'ui/slot-active-magnet.png',
  slotShield: 'ui/slot-active-shield.png',
  slotAxe: 'ui/slot-active-axe.png',
  slotDouble: 'ui/slot-active-double.png',
  roundAudio: 'ui/round-audio.png',
  roundOff: 'ui/round-off.png',
  roundHelp: 'ui/round-help.png',
  roundPause: 'ui/round-pause.png',
  encounterBase: 'ui/encounter-base.png',
  encounterJudgment: 'ui/encounter-judgment.png',
  encounterInZone: 'ui/encounter-inZone.png',
  encounterImminent: 'ui/encounter-imminent.png',
  noticeBase: 'ui/notice-base.png',
  rageBase: 'ui/rage-base.png',
  rageReady: 'ui/rage-ready.png',
  bagEnabled: 'ui/bag-button-enabled.png',
  track: 'ui/track.png',
  trackFill: 'ui/track-fill.png',
};

const ICON_FILES = {
  heart: 'ui/icons/heart.png',
  heartSpent: 'ui/icons/heart-spent.png',
  feather: 'ui/icons/feather.png',
  glass: 'ui/icons/glass.png',
  gem: 'ui/icons/gem.png',
  void: 'ui/icons/void.png',
  clover: 'ui/icons/clover.png',
  crown: 'ui/icons/crown.png',
  spring: 'ui/icons/spring.png',
  dice: 'ui/icons/dice.png',
  volt: 'ui/icons/volt.png',
  fire: 'ui/icons/fire.png',
  magnet: 'ui/icons/magnet.png',
  shield: 'ui/icons/shield.png',
  axe: 'ui/icons/axe.png',
  slow: 'ui/icons/slow.png',
  double: 'ui/icons/double.png',
  fruit: 'ui/icons/fruit.png',
  golden: 'ui/icons/golden.png',
  cup: 'ui/icons/cup.png',
  stone: 'ui/icons/stone.png',
  stoneLeft: 'ui/icons/stone-left.png',
  stoneRight: 'ui/icons/stone-right.png',
  chainKnob: 'ui/icons/chain-knob.png',
};

export async function loadUiSkin() {
  const images = {};
  const icons = {};
  await Promise.all([
    ...Object.entries(IMAGE_FILES).map(async ([key, path]) => {
      images[key] = await loadImage('./assets/' + path);
    }),
    ...Object.entries(ICON_FILES).map(async ([key, path]) => {
      icons[key] = await loadImage('./assets/' + path);
    }),
  ]);
  return { images, icons, meta: UI_META };
}

export function designMap(layout) {
  const { box } = layout;
  // 原版 390×844 画布的可交互内容位于 x=15.6..374.4；按屏幕中心等比缩放，避免图片与按钮被拉伸。
  const cx = layout.width / 2;
  const bh = Math.max(1, box.bottom - box.top);
  const half = Math.max(1, Math.min(cx - box.left, box.right - cx));
  const k = Math.max(
    0.1,
    Math.min((half * 2) / 358.8125, bh / 844, layout.width / 390),
  );
  const ox = cx - 195 * k;
  const oy = box.top + (bh - 844 * k) / 2;
  return {
    k,
    kx: k,
    ky: k,
    ox,
    oy,
    x: (value) => ox + value * k,
    y: (value) => oy + value * k,
    w: (value) => value * k,
    h: (value) => value * k,
    len: (value) => value * k,
    rect: (r) => ({ x: ox + r.x * k, y: oy + r.y * k, w: r.w * k, h: r.h * k }),
    clip: (r) => ({ x: ox + r.x * k, y: oy + r.y * k, w: r.width * k, h: r.height * k }),
  };
}

export function dialogMap(layout) {
  const { box } = layout;
  const k = Math.min(layout.width / 390, layout.height / 844);
  const ox = (layout.width - 390 * k) / 2;
  const oy = (box.top + box.bottom) / 2 - 422 * k;
  return {
    k,
    kx: k,
    ky: k,
    ox,
    oy,
    x: (value) => ox + value * k,
    y: (value) => oy + value * k,
    w: (value) => value * k,
    h: (value) => value * k,
    len: (value) => value * k,
    rect: (r) => ({ x: ox + r.x * k, y: oy + r.y * k, w: r.w * k, h: r.h * k }),
    clip: (r) => ({ x: ox + r.x * k, y: oy + r.y * k, w: r.width * k, h: r.height * k }),
  };
}

export function drawFull(ctx, map, image) {
  ctx.drawImage(image, map.x(0), map.y(0), map.w(390), map.h(844));
}

export function drawClip(ctx, map, image, clip) {
  ctx.drawImage(image, map.x(clip.x), map.y(clip.y), map.w(clip.width), map.h(clip.height));
}

export function drawDesignRect(ctx, map, image, r) {
  ctx.drawImage(image, map.x(r.x), map.y(r.y), map.w(r.w), map.h(r.h));
}

export function drawDesignClip(ctx, map, image, clip) {
  ctx.drawImage(image, map.x(clip.x), map.y(clip.y), map.w(clip.width), map.h(clip.height));
}
