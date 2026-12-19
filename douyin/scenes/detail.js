import * as T from 'three';
import { loadImage } from '../src/assets.js';
import { createBoard } from '../src/classic/board.js';
import { withRules } from '../src/classic/rules.js';
import { EnemyManager } from '../src/classic/enemies/index.js';
import { fx } from '../src/classic/effects.js';
import { resetSound, cue } from '../src/classic/sound.js';
import { makeHud } from '../src/classic/feedback.js';
import { clockText } from '../src/endless/clock.js';
import { withEndless } from '../src/endless/game.js';
import { cards, describe, fusions, schools, slots, starters } from '../src/endless/cards.js';
import { relics } from '../src/endless/survival.js';
import { events } from '../src/endless/events.js';
import { overlay } from '../src/endless/overlay.js';
import { loadUiSkin, designMap, dialogMap, drawFull, drawClip } from '../src/ui/skin.js';
import { beep, isMuted, mute, play } from '../src/core/audio.js';
import { COLS, SPEEDUP_EVERY } from '../src/core/constants.js';
import {
  addScore,
  bestOf,
  getFeedTaps,
  getScores,
  getLastNameSync,
  lastNickname,
  qualifies,
  renameScore,
  scoresFor,
  setBest,
  setLastName,
  setSoundEnabled,
} from '../src/core/leaderboard.js';

const PRESETS = ['未命名', '丛林探险家', '神庙守卫', '贪吃蛇大师'];
const EFFECT_TYPES = [
  ['slow', '减速', true],
  ['magnet', '磁铁', false],
  ['shield', '护盾', false],
  ['axe', '斧头', false],
  ['double', '三倍', true],
];
const SCHOOL_CHAR = { volt: '雷', fire: '火', pull: '磁', crush: '破' };

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    if (!para) {
      lines.push('');
      continue;
    }
    const closed = '，。！？；：、）】》」』.,!?;:%)]}';
    let line = '';
    for (const char of para) {
      const next = line + char;
      if (line && ctx.measureText(next).width > maxWidth && !closed.includes(char)) {
        lines.push(line);
        line = char;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function wrapBalanced(ctx, text, maxWidth) {
  const lines = wrapText(ctx, text, maxWidth);
  if (lines.length <= 1) return lines;
  let lo = maxWidth / lines.length;
  let hi = maxWidth;
  let best = lines;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const attempt = wrapText(ctx, text, mid);
    if (attempt.length <= lines.length) {
      best = attempt;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-US');
}

function imageTexture(image, srgb = false) {
  const texture = new T.Texture(image);
  if (srgb) texture.colorSpace = T.SRGBColorSpace;
  texture.minFilter = T.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function cardColor(card) {
  if (card.gift) return '#ffd759';
  if (card.life) return '#ff99ac';
  return schools[card.school]?.color || '#a1f074';
}

function cardBadge(card) {
  if (card.gift) return '祝';
  if (card.life) return '心';
  if (card.pair) return '融';
  return SCHOOL_CHAR[card.school] || '技';
}

export async function createDetail(state, refreshHud, view) {
  const [tiles, propsImage, headImage, viperImage, heroImage, skin] = await Promise.all([
    loadImage('./assets/tiles.jpg'),
    loadImage('./assets/props.png'),
    loadImage('./assets/head.png'),
    loadImage('./assets/viper.png'),
    loadImage('./assets/slick.png'),
    loadUiSkin(),
  ]);
  const propsTexture = imageTexture(propsImage, true);
  const assets = {
    tiles,
    props: propsTexture,
    heads: [imageTexture(headImage), imageTexture(viperImage)],
  };
  const board = createBoard(assets);
  const spellCanvas = document.createElement('canvas');
  spellCanvas.width = spellCanvas.height = 480;
  const spellContext = spellCanvas.getContext('2d');
  const paintSpells = overlay(spellContext, spellCanvas);
  const spellTexture = new T.CanvasTexture(spellCanvas);
  spellTexture.colorSpace = T.SRGBColorSpace;
  spellTexture.minFilter = T.LinearFilter;
  spellTexture.generateMipmaps = false;
  board.attachOverlay(spellTexture);
  view.setBoard(board);

  let FONT = 'sans-serif';
  const ctrl = { board, assets, heroImage, skin, time: 0 };

  class Classic extends withRules(class {}) {
    constructor() {
      super();
      this.ctrl = ctrl;
      this.cell = 1;
      this.time = {
        delayedCall: (ms, action) =>
          setTimeout(() => {
            if (ctrl.game === this) action();
          }, ms),
      };
      this.cameras = {
        main: {
          shake: (ms) => ctrl.shake(ms),
        },
      };
      this.fx = fx;
      this.enemies = new EnemyManager(this);
      this.hud = makeHud(this);
      this.best = 0;
      this.initialBest = 0;
      this.accum = 0;
      this.state = 'playing';
      this.resetRound();
    }
    updateTimers(dt) {
      const wasSlow = this.effects.slow > 0;
      super.updateTimers(dt);
      if (wasSlow && !this.effects.slow) this.accum /= 1.75;
    }
    syncItemVisuals() {}
    renderWorld() {}
    gameOver() {
      if (this.state !== 'playing') return;
      this.state = 'over';
      const mode = this.mode === 'rogue' ? 'rogue' : 'classic';
      if (this.score > this.best) this.best = this.score;
      const broken = this.score > this.initialBest;
      if (broken) this.initialBest = this.score;
      setBest(mode, this.best);
      cue('over');
      const entry = {
        score: this.score,
        level: this.level,
        maxCombo: this.maxCombo,
        mode,
        date: Date.now(),
        name: '未命名',
      };
      const g = this;
      const result = ctrl.record(entry);
      setTimeout(() => {
        if (ctrl.game === g) ctrl.showOver(entry, result, broken);
      }, 250);
    }
  }
  const Endless = withEndless(Classic);

  Object.assign(ctrl, {
    screen: 'home',
    mode: 'classic',
    game: null,
    hits: [],
    pressed: null,
    swipe: null,
    lastPointerAction: -Infinity,
    hudSeen: 0,
    hudWasLive: false,
    boardRect: null,
    shakeRect: null,
    shakeShift: { x: 0, y: 0 },
    innerRect: null,
    fxLayerVisible: false,
    fxLayerDirty: true,
    topLayerVisible: false,
    topScoreKey: '',
    topLayoutKey: '',
    topWasAnimating: false,
    bottomLayerVisible: false,
    bottomKey: '',
    bottomLayoutKey: '',
    bottomWasAnimating: false,
    swipeRect: null,
    over: null,
    rankingMode: 'classic',
    rankingFrom: 'home',
    helpReturn: 'home',
    helpPages: [],
    helpPage: 0,
    draftPaused: false,

    shake(ms) {
      fx.shake(ms);
    },

    record(entry) {
      return (async () => {
        try {
          if (!(await qualifies(entry.score, entry.mode))) return 0;
          entry.name = (await lastNickname()) || '未命名';
          return await addScore(entry);
        } catch {
          return -1;
        }
      })();
    },

    showOver(entry, resultPromise, recordBroken) {
      this.over = {
        entry,
        recordBroken,
        rank: null,
        message: '',
        savedName: entry.name,
        game: this.game,
      };
      this.screen = 'over';
      this.pressed = null;
      this.swipe = null;
      refreshHud(true);
      resultPromise.then((rank) => {
        if (!this.over || this.over.entry !== entry) return;
        this.over.rank = rank;
        if (rank > 0 && rank <= 3) cue('record');
        refreshHud(true);
      });
    },

    startGame(core) {
      resetSound();
      fx.clear();
      fx.pause(false);
      const g = core ? new Endless() : new Classic();
      g.best = Math.max(g.best, bestOf(core ? 'rogue' : 'classic'));
      g.initialBest = g.best;
      g.hud.setStats(g.score, g.best, g.level);
      this.game = g;
      this.mode = core ? 'rogue' : 'classic';
      if (core) g.learn(core);
      this.over = null;
      this.boardRect = null;
      this.innerRect = null;
      this.swipeRect = null;
      this.screen = 'playing';
      cue('start');
      refreshHud(true);
    },

    home() {
      fx.clear();
      fx.pause(false);
      resetSound();
      this.game = null;
      this.over = null;
      this.screen = 'home';
      this.pressed = null;
      this.swipe = null;
      refreshHud(true);
    },

    selectCore() {
      fx.clear();
      resetSound();
      this.game = null;
      this.over = null;
      this.screen = 'core';
      refreshHud(true);
    },

    resume() {
      if (!this.game) return;
      this.screen = 'playing';
      this.game.state = 'playing';
      fx.pause(false);
      this.pressed = null;
      this.swipe = null;
      refreshHud(true);
    },

    pause() {
      if (!this.game || this.screen !== 'playing' || this.game.state !== 'playing') return;
      this.game.state = 'paused';
      fx.pause(true);
      this.screen = 'paused';
      this.pressed = null;
      this.swipe = null;
      refreshHud(true);
    },

    restart() {
      if (this.game?.mode === 'rogue') this.selectCore();
      else this.startGame(null);
    },

    openHelp(from) {
      if (from === 'playing' && this.game) {
        this.game.state = 'paused';
        fx.pause(true);
        this.helpReturn = 'playing';
      } else {
        this.helpReturn = from || 'home';
      }
      this.helpPages = this.buildHelpPages();
      this.helpPage = 0;
      this.screen = 'help';
      this.pressed = null;
      this.swipe = null;
      refreshHud(true);
    },

    closeHelp() {
      if (this.helpReturn === 'playing' && this.game) {
        this.resume();
        return;
      }
      this.screen = this.helpReturn === 'home' ? 'home' : this.helpReturn || 'home';
      refreshHud(true);
    },

    buildHelpPages() {
      if (this.game?.mode === 'rogue') {
        const g = this.game;
        const owned = Object.keys(g.ranks).map((id) => {
          const c = cards[id];
          return `${c.name}${c.pair ? '（融合）' : ' Lv.' + g.ranks[id]}：${c.desc}`;
        });
        const bag = g.life.bag.map((id, i) => (id ? `${i ? 'E' : 'Q'} ${relics[id][0]}：${relics[id][1]}` : ''));
        const fusionText = fusions.map(
          (c) => `${c.pair.map((id) => schools[id].name).join(' × ')} · ${c.name}：${c.desc}`,
        );
        return [
          [
            '滑动棋盘或方向键转向。生存、吃果、碎石和击败敌蛇都会积累经验；升级时选择强化，第四级起两系核心可以融合。',
            '狂热蓄满后点狂热按钮，获得无敌、双倍得分与流派能力。狂热期间完成击败目标，结束时可回一颗心。',
            '点右上角暂停按钮可暂停游戏；暂停菜单可重新开始或返回首页。',
          ],
          [
            `从 01:15 起，神庙审判会连续标出安全区。倒计时归零时蛇头必须在蓝区或金区。金区额外得分，非狂热时再充能 15 点。错过会受伤；越往后安全区越小、预警越短。`,
            '斧头数字是剩余次数。警示格会落石，金巢可以直接撞碎。蛇长最多 60 节，每 45 秒蜕掉 2 节。',
            `当前生命回血冷却 ${g.life.recoveryDelay} 秒；生命之泉可手动回两颗心，复活不受冷却影响。`,
          ],
          [
            '三颗心，护盾先挡一次。撞石、撞身、被猎蛇截住或踩中爆炸区会受伤。剩一心时注意心跳，受伤后可短暂穿行。',
            '用蛇头开金宝箱，点底部的 Q/E 神器按钮或对应 relic 槽使用。凤凰之羽自动救命，骰子在选卡时重抽。',
            '疾行蛇追头，铁甲蛇和金冠精英要打多次；精英可能掉宝箱。分裂蛇死后变两条，红圈爆裂蛇死后延时爆炸，幻影蛇虚化时可以穿过。',
          ],
          [
            `本局技能（强化加分 +${g.mastery * 5}%）：\n` + (owned.length ? owned.join('\n') : '尚未获得技能。'),
            bag.some(Boolean) ? '神器：\n' + bag.filter(Boolean).join('\n') : '神器：尚未获得，金宝箱会掉落神器。',
            '融合配方：\n' + fusionText.join('\n'),
          ],
        ];
      }
      return [
        [
          '用方向键、WASD 或在棋盘上滑动转向。可以穿墙，撞到自己或石头会结束游戏。',
          '红苹果加 10 分起，每吃 5 个升一级。金苹果加 50 分起，8 秒内连吃有额外加分。',
        ],
        [
          '道具拾取后自动生效，底栏会亮起：沙漏减速，磁铁扩大拾取范围，护盾保护一次，斧头劈石头和敌蛇，金星让得分翻三倍。',
          '黑蛇躲你，金蛇跑得快，红蛇抢苹果。避开蛇身，迎头相撞只有更长的一方存活。',
        ],
        [
          '无尽模式可在首页选择四系初始流派，积累经验后强化或融合。狂热蓄满后点狂热按钮释放。',
          '点右上角暂停按钮可暂停或继续；暂停菜单可重新开始或返回首页。',
        ],
      ];
    },

    openRanking(from) {
      this.rankingMode = this.game?.mode === 'rogue' ? 'rogue' : this.rankingMode || 'classic';
      this.rankingFrom = from || 'home';
      this.screen = 'ranking';
      refreshHud(true);
    },

    backFromRanking() {
      if (this.rankingFrom === 'over' && this.over) {
        this.screen = 'over';
      } else {
        this.home();
        return;
      }
      refreshHud(true);
    },

    enterDraft() {
      fx.pause(true);
      this.screen = 'draft';
      this.pressed = null;
      this.swipe = null;
      refreshHud(true);
    },

    pickCard(id) {
      if (!this.game || this.game.state !== 'draft') return;
      this.game.learn(id);
      this.game.options = null;
      this.screen = 'playing';
      this.game.state = 'playing';
      fx.pause(false);
      refreshHud(true);
    },

    openDraftPause() {
      if (!this.game || this.game.state !== 'draft') return;
      this.screen = 'draftPause';
      refreshHud(true);
    },

    resumeDraft() {
      this.screen = 'draft';
      refreshHud(true);
    },

    useRelic(i) {
      if (!this.game?.life) return;
      if (this.game.life.use(i)) {
        if (this.game.state === 'draft') this.screen = 'draft';
        refreshHud(true);
      }
    },

    toggleSound() {
      const next = !isMuted();
      mute(next);
      setSoundEnabled(!next);
      if (!next) {
        beep(600, 0.1, 'triangle');
        play('beep_tri_low');
      }
      refreshHud(true);
    },

    onArchiveLoaded() {
      state.feedTaps = getFeedTaps();
      const g = this.game;
      if (g) {
        const best = bestOf(g.mode === 'rogue' ? 'rogue' : 'classic');
        if (best > g.best) {
          g.best = best;
          g.initialBest = Math.max(g.initialBest || 0, best);
          g.hud.setStats(g.score, g.best, g.level);
        }
      }
      refreshHud(true);
    },

    background() {
      if (this.screen === 'home' || this.screen === 'core' || this.screen === 'ranking') return 'temple';
      if (this.screen === 'help' && !this.game) return 'temple';
      return 'jungle';
    },

    boardVisible() {
      if (!this.game) return false;
      return ['playing', 'paused', 'draft', 'draftPause', 'help', 'over'].includes(this.screen);
    },

    boardLive() {
      return this.screen === 'playing' && this.game?.state === 'playing';
    },

    hudLive() {
      if (this.screen === 'home') return true;
      if (this.screen !== 'playing' || !this.game) return false;
      return this.game.mode === 'rogue';
    },

    drawHud(ctx, layout) {
      FONT = layout.fontFamily || 'sans-serif';
      this.layout = layout;
      this.hits = [];
      ctx.save();
      ctx.textBaseline = 'middle';
      if (this.screen === 'home') this.drawHome(ctx, layout);
      else if (this.screen === 'core') this.drawCore(ctx, layout);
      else if (this.screen === 'playing') this.drawPlaying(ctx, layout);
      else if (this.screen === 'paused') this.drawPaused(ctx, layout);
      else if (this.screen === 'draft') this.drawDraft(ctx, layout);
      else if (this.screen === 'draftPause') this.drawDraftPause(ctx, layout);
      else if (this.screen === 'help') this.drawHelp(ctx, layout);
      else if (this.screen === 'ranking') this.drawRanking(ctx, layout);
      else if (this.screen === 'over') this.drawOver(ctx, layout);
      ctx.restore();
    },

    update(_time, elapsed) {
      this.time = _time || 0;
      const g = this.game;
      if (this.screen === 'playing' && g) {
        if (g.state === 'playing') {
          g.update(performance.now(), Math.max(0, elapsed) * 1000);
          if (g.state === 'draft') this.enterDraft();
        }
        if (g.hudTick !== this.hudSeen) {
          this.hudSeen = g.hudTick;
          refreshHud(true);
        }
        const live = this.hudLive();
        if (this.hudWasLive && !live) refreshHud(true);
        this.hudWasLive = live;
        board.update(g, performance.now());
        const shake = fx.shakeOffset();
        this.shakeShift = shake;
        this.shakeRect = this.boardRect && (shake.x || shake.y)
          ? { ...this.boardRect, x: this.boardRect.x + shake.x, y: this.boardRect.y + shake.y }
          : null;
        if (g.mode === 'rogue') {
          if (paintSpells(g)) spellTexture.needsUpdate = true;
        }
      } else {
        this.hudWasLive = false;
        this.shakeRect = null;
        this.shakeShift = { x: 0, y: 0 };
      }
      fx.tick(Math.max(0, elapsed) * 1000);
    },

    invalidateLayers() {
      this.fxLayerVisible = false;
      this.fxLayerDirty = true;
      this.topLayerVisible = false;
      this.topScoreKey = '';
      this.topLayoutKey = '';
      this.topWasAnimating = false;
      this.bottomLayerVisible = false;
      this.bottomKey = '';
      this.bottomLayoutKey = '';
      this.bottomWasAnimating = false;
    },

    paintLayers(view) {
      if (!view || !view.paintLayer) return false;
      let changed = false;
      const screen = this.screen;
      const g = this.game;
      const layout = this.layout;
      if (layout) FONT = layout.fontFamily || FONT;
      const boardScreens =
        screen === 'playing' ||
        screen === 'paused' ||
        screen === 'draft' ||
        screen === 'draftPause' ||
        screen === 'help' ||
        screen === 'over';
      const now = performance.now();
      const rect = this.innerRect;
      if (boardScreens && rect && fx.particles.length > 0) {
        if (screen === 'playing' || screen === 'over' || !this.fxLayerVisible || this.fxLayerDirty) {
          const sx = this.shakeShift?.x || 0;
          const sy = this.shakeShift?.y || 0;
          const fr = { x: rect.x + sx, y: rect.y + sy, w: rect.w, h: rect.h };
          if (view.paintLayer('fx', fr, (ctx, r) => drawFx(ctx, r), 0)) changed = true;
          this.fxLayerVisible = true;
          this.fxLayerDirty = false;
        }
      } else if (this.fxLayerVisible || this.fxLayerDirty) {
        if (view.hideLayer('fx')) changed = true;
        this.fxLayerVisible = false;
        this.fxLayerDirty = false;
      }
      if (screen !== 'playing' || !g || !layout) {
        if (this.topLayerVisible && view.hideLayer('fastTop')) changed = true;
        this.topLayerVisible = false;
        this.topScoreKey = '';
        this.topLayoutKey = '';
        this.topWasAnimating = false;
        if (this.bottomLayerVisible && view.hideLayer('fastBottom')) changed = true;
        this.bottomLayerVisible = false;
        this.bottomKey = '';
        this.bottomLayoutKey = '';
        this.bottomWasAnimating = false;
        return changed;
      }
      const map = designMap(layout);
      const layoutKey = `${layout.width}:${layout.height}:${layout.box.left}:${layout.box.top}:${layout.box.right}:${layout.box.bottom}`;
      const rogue = g.mode === 'rogue';
      const growth = M[rogue ? 'endless:#growth' : 'classic:#growth'];
      const topRect = {
        x: map.x(growth.x - 6),
        y: map.y(growth.y),
        w: map.w(growth.w + 12),
        h: map.h(growth.h + 8),
      };
      const bumpAt = g.hudBumps?.score || 0;
      const scoreAnimating = !!bumpAt && now - bumpAt < 230;
      const scoreKey = String(g.score);
      if (
        scoreAnimating ||
        this.topWasAnimating ||
        scoreKey !== this.topScoreKey ||
        layoutKey !== this.topLayoutKey ||
        !this.topLayerVisible
      ) {
        if (view.paintLayer('fastTop', topRect, (ctx) => drawHeaderScore(ctx, map, g, rogue), 2)) changed = true;
        this.topLayerVisible = true;
        this.topScoreKey = scoreKey;
        this.topLayoutKey = layoutKey;
      }
      this.topWasAnimating = scoreAnimating;

      const slotsList = M[rogue ? 'endless:slots' : 'classic:slots'];
      const activeKey = slotsList
        .filter((slot) => effectActive(g, slot.type))
        .map((slot) => slot.type)
        .join(',');
      let hasBump = false;
      if (fx.slotBumps) {
        for (const key of Object.keys(fx.slotBumps)) {
          const bump = fx.slotBumps[key];
          if (bump && now >= bump.at && now < bump.at + bump.duration) {
            hasBump = true;
            break;
          }
        }
      }
      let hasSlotAnim = false;
      if (g._slotSeen) {
        for (const key of Object.keys(g._slotSeen)) {
          const age = now - g._slotSeen[key];
          if (age >= 0 && age < 380) {
            hasSlotAnim = true;
            break;
          }
        }
      }
      const comboAnim = (g.combo || 0) > 0 && (g.comboTimer || 0) > 0.0001;
      const bottomAnimating = hasBump || hasSlotAnim || comboAnim;
      const badgeKey = `${g.effects?.slow ? Math.ceil(g.effects.slow) : 0}|${
        g.effects?.double ? Math.ceil(g.effects.double) : 0
      }|${rogue ? g.charges ?? '' : ''}`;
      const bottomKey = `${activeKey}|${g.combo || 0}|${badgeKey}`;
      if (
        bottomAnimating ||
        this.bottomWasAnimating ||
        bottomKey !== this.bottomKey ||
        layoutKey !== this.bottomLayoutKey ||
        !this.bottomLayerVisible
      ) {
        const bottomRect = {
          x: map.x(18),
          y: map.y(690),
          w: map.w(354),
          h: map.h(148),
        };
        if (view.paintLayer('fastBottom', bottomRect, (ctx) => drawSlotsAndChain(ctx, map, g), 3)) changed = true;
        this.bottomLayerVisible = true;
        this.bottomKey = bottomKey;
        this.bottomLayoutKey = layoutKey;
      }
      this.bottomWasAnimating = bottomAnimating;
      return changed;
    },

    hitAt(point) {
      for (let i = this.hits.length - 1; i >= 0; i--) {
        const h = this.hits[i];
        if (point.x >= h.x && point.x <= h.x + h.w && point.y >= h.y && point.y <= h.y + h.h) return h;
      }
      return null;
    },

    handleAction(id) {
      if (id === 'sound') return this.toggleSound();
      if (id === 'help') return this.openHelp(this.game ? (this.screen === 'home' ? 'home' : 'playing') : 'home');
      if (id === 'pause') return this.pause();
      if (id === 'home-classic') return this.startGame(null);
      if (id === 'home-endless') return this.selectCore();
      if (id === 'home-rank') return this.openRanking('home');
      if (id === 'core-back') return this.home();
      if (id.startsWith('core:')) return this.startGame(id.slice(5));
      if (id === 'paused-resume') return this.resume();
      if (id === 'paused-restart') return this.restart();
      if (id === 'paused-home') return this.home();
      if (id === 'skills') return this.openHelp('playing');
      if (id === 'rage') {
        if (this.game?.unleash) this.game.unleash();
        refreshHud(true);
        return;
      }
      if (id === 'relic0') return this.useRelic(0);
      if (id === 'relic1') return this.useRelic(1);
      if (id === 'draft-pause') return this.openDraftPause();
      if (id === 'draftPause-resume') return this.resumeDraft();
      if (id === 'draftPause-home') return this.home();
      if (id === 'draft-reroll') {
        const dice = this.game?.life.bag.indexOf('dice') ?? -1;
        if (dice >= 0) this.useRelic(dice);
        return;
      }
      if (id.startsWith('card:')) return this.pickCard(id.slice(5));
      if (id === 'help-prev') {
        if (this.helpPage > 0) {
          this.helpPage--;
          refreshHud(true);
        }
        return;
      }
      if (id === 'help-next') {
        if (this.helpPage < this.helpPages.length - 1) {
          this.helpPage++;
          refreshHud(true);
        }
        return;
      }
      if (id === 'help-back') return this.closeHelp();
      if (id === 'rank-toggle') {
        this.rankingMode = this.rankingMode === 'classic' ? 'rogue' : 'classic';
        refreshHud(true);
        return;
      }
      if (id === 'rank-back') return this.backFromRanking();
      if (id === 'over-again') return this.restart();
      if (id === 'over-rank') return this.openRanking('over');
      if (id === 'over-home') return this.home();
      if (id.startsWith('name:')) {
        if (!this.over) return;
        const name = id.slice(5);
        this.over.savedName = name;
        this.over.entry.name = name;
        setLastName(name);
        if (this.over.entry.id) {
          renameScore(this.over.entry.id, name).then(() => {
            if (this.over) {
              this.over.message = '昵称已保存';
              refreshHud(true);
            }
          });
        } else {
          this.over.message = '昵称已记录';
        }
        refreshHud(true);
      }
    },

    input(type, point, event) {
      if (!point) return;
      if (type === 'pointerdown') {
        if (event && event.isPrimary === false) return;
        if (!point.inside) {
          this.swipe = null;
          return;
        }
        const hit = this.hitAt(point);
        if (hit) {
          this.pressed = { id: hit.id, pointerId: event.pointerId, rect: hit };
          this.swipe = null;
          refreshHud(true);
          return;
        }
        this.pressed = null;
        if (
          this.screen === 'playing' &&
          this.game &&
          this.game.state === 'playing' &&
          this.swipeRect &&
          point.x >= this.swipeRect.x &&
          point.x <= this.swipeRect.x + this.swipeRect.w &&
          point.y >= this.swipeRect.y &&
          point.y <= this.swipeRect.y + this.swipeRect.h
        ) {
          this.swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
        }
        return;
      }
      if (type === 'pointermove') {
        if (!this.swipe || event.pointerId !== this.swipe.id) return;
        if (!point.inside) return;
        if (this.screen !== 'playing' || !this.game || this.game.state !== 'playing') {
          this.swipe = null;
          return;
        }
        const x = event.clientX - this.swipe.x;
        const y = event.clientY - this.swipe.y;
        const threshold = 10 * this.scale;
        if (Math.max(Math.abs(x), Math.abs(y)) < threshold) return;
        if (Math.abs(x) > Math.abs(y)) this.game.queueTurn(Math.sign(x), 0);
        else this.game.queueTurn(0, Math.sign(y));
        this.swipe.x = event.clientX;
        this.swipe.y = event.clientY;
        return;
      }
      if (type === 'pointerup' || type === 'pointercancel') {
        if (this.pressed && event.pointerId === this.pressed.pointerId) {
          const id = this.pressed.id;
          const rect = this.pressed.rect;
          this.pressed = null;
          const stillInside =
            type === 'pointerup' &&
            point.inside &&
            point.x >= rect.x &&
            point.x <= rect.x + rect.w &&
            point.y >= rect.y &&
            point.y <= rect.y + rect.h;
          if (stillInside) {
            this.lastPointerAction = event.timeStamp;
            this.handleAction(id);
          } else {
            refreshHud(true);
          }
        }
        if (this.swipe && event.pointerId === this.swipe.id) this.swipe = null;
        return;
      }
      if (type === 'click') {
        if (event.timeStamp - this.lastPointerAction < 320) return;
        if (!point.inside) return;
        const hit = this.hitAt(point);
        if (hit) {
          this.lastPointerAction = event.timeStamp;
          this.handleAction(hit.id);
        }
      }
    },

    cancel() {
      this.pressed = null;
      this.swipe = null;
    },

    dispose() {
      board.dispose();
    },
  });

  // ---- 原版移动端 UI 皮肤渲染 ----
  const { images: UI, icons: ICON, meta: M } = skin;
  const fontOf = (size, weight = 600) => `${weight} ${size}px ${FONT}`;
  const headerFont = (size) => `900 ${size}px "Arial Black", "PingFang SC", ${FONT}`;
  const bodyFont = (size, weight = 900) => `${weight} ${size}px "PingFang SC", "Microsoft YaHei", ${FONT}`;

  function hitDesign(id, map, r, minCss = 48) {
    let x = map.x(r.x);
    let y = map.y(r.y);
    let w = map.w(r.w);
    let h = map.h(r.h);
    if (w < minCss) {
      x -= (minCss - w) / 2;
      w = minCss;
    }
    if (h < minCss) {
      y -= (minCss - h) / 2;
      h = minCss;
    }
    ctrl.hits.push({ id, x, y, w, h });
  }

  function drawStyled(ctx, map, text, r, opts = {}) {
    const size = (opts.size || 16) * map.k;
    const family = opts.family === 'header' ? headerFont(size) : bodyFont(size, opts.weight || 900);
    ctx.font = family;
    ctx.textAlign = opts.align || 'left';
    ctx.textBaseline = 'middle';
    const maxW = opts.maxWidth ? opts.maxWidth * map.k : undefined;
    const cy = map.y(r.y + r.h / 2);
    const anchorX =
      opts.align === 'center'
        ? map.x(r.x + r.w / 2)
        : opts.align === 'right'
          ? map.x(r.x + r.w)
          : map.x(r.x);
    ctx.save();
    ctx.translate(anchorX, cy);
    if (opts.scaleX) ctx.scale(opts.scaleX, 1);
    if (opts.letterSpacing) ctx.letterSpacing = opts.letterSpacing * map.k + 'px';
    if (opts.shadow) {
      ctx.fillStyle = opts.shadow;
      ctx.fillText(text, 0, (opts.shadowY || 1.5) * map.k, maxW);
    }
    if (opts.stroke) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = (opts.strokeWidth || size * 0.15) * (map.k > 0 ? 1 : 1);
      if (opts.strokeWidth) ctx.lineWidth = opts.strokeWidth * map.k;
      ctx.strokeStyle = opts.stroke;
      ctx.strokeText(text, 0, 0, maxW);
    }
    ctx.fillStyle = opts.color || '#fff';
    ctx.fillText(text, 0, 0, maxW);
    ctx.restore();
  }

  function measureTextDesign(ctx, text, size, font = 'header', weight = 900) {
    ctx.save();
    ctx.font = font === 'header' ? headerFont(size) : bodyFont(size, weight);
    const w = ctx.measureText(text).width / 390 * (390 / 390);
    ctx.restore();
    return w;
  }

  function measureDesign(ctx, map, text, size, font = 'header', weight = 900) {
    ctx.save();
    ctx.font = font === 'header' ? headerFont(size * map.k) : bodyFont(size * map.k, weight);
    const w = ctx.measureText(text).width / map.k;
    ctx.restore();
    return w;
  }

  function drawOverlay(ctx, layout, alpha = 0.7) {
    ctx.fillStyle = `rgba(7, 45, 50, ${alpha})`;
    ctx.fillRect(0, 0, layout.width, layout.height);
  }

  function drawMotes(ctx, map, t) {
    for (let i = 0; i < 36; i++) {
      const bx = (((i * 47) % 100) / 100) * 390;
      const by = (((i * 31) % 100) / 100) * 844;
      const phase = (t * 0.14 + i * 0.09) % 1;
      const x = bx + Math.sin(t * 0.6 + i) * 7 - phase * 4;
      const y = by - phase * 74;
      const alpha = 0.08 + 0.58 * Math.max(0, Math.sin(phase * Math.PI));
      ctx.fillStyle = `rgba(255, 245, 101, ${alpha * 0.28})`;
      ctx.beginPath();
      ctx.arc(map.x(x), map.y(y), Math.max(1.5, map.len(4.4)), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 250, 176, ${alpha})`;
      ctx.beginPath();
      ctx.arc(map.x(x), map.y(y), Math.max(1, map.len(1.8)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function pressTint(ctx, map, r) {
    roundRect(ctx, map.x(r.x), map.y(r.y), map.w(r.w), map.h(r.h), map.len(10));
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();
  }

  function drawRound(ctx, map, id, r, image) {
    ctx.drawImage(image, map.x(r.x), map.y(r.y), map.w(r.w), map.h(r.h));
    if (ctrl.pressed?.id === id) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(map.x(r.x + r.w / 2), map.y(r.y + r.h / 2), map.len(r.w * 0.46), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    hitDesign(id, map, r);
  }

  function drawNine(ctx, img, dx, dy, dw, dh, srcInset, dstInset) {
    const sw = img.width;
    const sh = img.height;
    const inset = Math.min(srcInset, sw / 3, sh / 3);
    const di = Math.min(dstInset, dw / 3, dh / 3);
    const sx = [0, inset, sw - inset];
    const sws = [inset, sw - 2 * inset, inset];
    const sy = [0, inset, sh - inset];
    const shs = [inset, sh - 2 * inset, inset];
    const dxs = [dx, dx + di, dx + dw - di];
    const dws = [di, dw - 2 * di, di];
    const dys = [dy, dy + di, dy + dh - di];
    const dhs = [di, dh - 2 * di, di];
    for (let iy = 0; iy < 3; iy++) {
      for (let ix = 0; ix < 3; ix++) {
        if (sws[ix] <= 0 || shs[iy] <= 0 || dws[ix] <= 0 || dhs[iy] <= 0) continue;
        ctx.drawImage(img, sx[ix], sy[iy], sws[ix], shs[iy], dxs[ix], dys[iy], dws[ix], dhs[iy]);
      }
    }
  }

  function drawButtonSkin(ctx, map, id, r, label, opts = {}) {
    const green = opts.variant === 'green';
    const img = green ? UI.btnGreen : UI.btnBlue;
    const pad = 12;
    const pressed = !!id && ctrl.pressed?.id === id;
    const dx = map.x(r.x - pad);
    const dy = map.y(r.y - pad);
    const dw = map.w(r.w + pad * 2);
    const dh = map.h(r.h + pad * 2);
    ctx.save();
    if (opts.disabled) ctx.globalAlpha = 0.45;
    if (pressed) {
      ctx.globalAlpha = 0.86;
      ctx.translate(0, map.len(1.4));
    }
    drawNine(ctx, img, dx, dy, dw, dh, 52, 25 * map.k);
    ctx.restore();
    const fs = opts.size || 20;
    drawStyled(
      ctx,
      map,
      label,
      r,
      {
        size: fs,
        align: 'center',
        family: 'body',
        weight: 900,
        color: '#fffbeb',
        stroke: green ? '#123b1b' : '#0e2331',
        strokeWidth: fs * 0.105,
        shadow: green ? '#194d18' : '#0e2331',
        shadowY: fs * 0.09,
        maxWidth: r.w - 18,
      },
    );
    if (id && !opts.disabled) hitDesign(id, map, r);
  }

  function drawDialogPanel(ctx, map, kind) {
    const image = kind === 'short' ? UI.dialogShort : kind === 'mid' ? UI.dialogMid : UI.dialogShell;
    const clipKey = kind === 'short' ? 'dialog_short_clip' : kind === 'mid' ? 'dialog_mid_clip' : 'dialog_shell_clip';
    const rectKey = kind === 'short' ? 'dialog_short' : kind === 'mid' ? 'dialog_mid' : 'dialog_shell';
    drawClip(ctx, map, image, M[clipKey]);
    return M[rectKey];
  }

  function drawDialogClose(ctx, map, panel, actionId) {
    const r = { x: panel.x + 296.33, y: panel.y + 19, w: 40.67, h: 40.67 };
    const clip = { x: r.x - 4, y: r.y - 4, w: 48.67, h: 48.67 };
    ctx.drawImage(UI.dialogClose, map.x(clip.x), map.y(clip.y), map.w(clip.w), map.h(clip.h));
    hitDesign(actionId, map, r);
  }

  function drawDialogTitle(ctx, map, panel, text, opts = {}) {
    const y = panel.y + (opts.top ?? 29) + 18;
    drawStyled(
      ctx,
      map,
      text,
      { x: panel.x + 20, y: y - 18, w: panel.w - 40, h: 36 },
      {
        size: opts.size || 30,
        align: 'center',
        family: 'body',
        weight: 900,
        color: '#ffd65b',
        stroke: '#151f20',
        strokeWidth: 4,
        shadow: '#131c21',
        shadowY: 3,
        maxWidth: panel.w - 100,
      },
    );
    return y;
  }

  function emblemImage(key) {
    if (key === 'pull') return ICON.magnet;
    if (key === 'crush') return ICON.axe;
    return ICON[key] || ICON.golden;
  }

  function tintName(card) {
    if (card.gift) return 'gift';
    if (card.life) return 'life';
    if (card.school && schools[card.school]) return card.school;
    return 'neutral';
  }

  function tintColor(card) {
    if (card.gift) return '#ffd759';
    if (card.life) return '#ff99ac';
    return schools[card.school]?.color || '#a1f074';
  }

  function vitalStatus(g) {
    const l = g.life;
    return l.soul
      ? '蛇魂 · 还差 ' + l.goal + ' 杀 / ' + l.soul.toFixed(1) + 's'
      : l.frozen
        ? '冻结 ' + Math.ceil(l.frozen) + 's'
        : l.ghost
          ? '幽灵 ' + Math.ceil(l.ghost) + 's'
          : g.selfInvuln || g.frenzy
            ? '无敌 ' + Math.ceil(Math.max(g.selfInvuln, g.frenzy?.left || 0)) + 's'
            : l.insurance
              ? '免死就绪'
              : l.lucky
                ? '幸运 ×' + l.lucky
                : l.recoveryLeft && l.hp < l.max
                  ? '回血冷却 ' + Math.ceil(l.recoveryLeft) + 's'
                  : '生命 ' + l.hp + '/' + l.max;
  }

  function bumpScale(g, id) {
    const at = g?.hudBumps?.[id];
    if (!at) return 1;
    const age = performance.now() - at;
    if (age < 0 || age > 230) return 1;
    const t = age / 230;
    return t < 0.5 ? 1 + 0.34 * (t / 0.5) : 1.34 - 0.34 * ((t - 0.5) / 0.5);
  }

  function scaledAt(ctx, map, cx, cy, scale, fn) {
    if (scale === 1) {
      fn();
      return;
    }
    ctx.save();
    ctx.translate(map.x(cx), map.y(cy));
    ctx.scale(scale, scale);
    ctx.translate(-map.x(cx), -map.y(cy));
    fn();
    ctx.restore();
  }

  function effectActive(g, type) {
    const fx = g.effects || {};
    if (type === 'magnet' || type === 'axe') {
      return (g.equips || []).includes(type) || (fx[type] || 0) > 0;
    }
    return (fx[type] || 0) > 0;
  }

  function drawHeaderScore(ctx, map, g, rogue) {
    const growth = M[rogue ? 'endless:#growth' : 'classic:#growth'];
    const pointsRect = M[rogue ? 'endless:#points' : 'classic:#points'];
    const padX = growth.w * (8 / 79);
    const scoreText = formatNumber(g.score);
    const scoreMeasure = measureDesign(ctx, map, scoreText, 22.23, 'header') * 0.86;
    const pointsW = Math.max(14.06, scoreMeasure);
    const scoreY = pointsRect.y + pointsRect.h / 2;
    scaledAt(ctx, map, growth.x + padX + pointsW / 2, scoreY, bumpScale(g, 'score'), () => {
      drawStyled(ctx, map, scoreText, { x: growth.x + padX, y: pointsRect.y, w: pointsW, h: pointsRect.h }, {
        size: 22.23,
        align: 'left',
        family: 'header',
        color: '#ffca4a',
        stroke: '#0c110f',
        strokeWidth: 3.401,
        shadow: '#0c110f',
        shadowY: 1.778,
        scaleX: 0.86,
      });
    });
  }

  function drawHeaderHud(ctx, map, g, rogue) {
    const growth = M[rogue ? 'endless:#growth' : 'classic:#growth'];
    const pointsRect = M[rogue ? 'endless:#points' : 'classic:#points'];
    const padX = growth.w * (8 / 79);
    const gap = growth.w * (6 / 79);
    const scoreText = formatNumber(g.score);
    const scoreMeasure = measureDesign(ctx, map, scoreText, 22.23, 'header') * 0.86;
    const pointsW = Math.max(14.06, scoreMeasure);
    const trackX = growth.x + padX + pointsW + gap;
    const trackW = growth.w - padX * 2 - pointsW - gap;
    const trackRect = M[rogue ? 'endless:#track' : 'classic:#track'];
    const trackY = trackRect.y;
    const trackH = trackRect.h;
    const clip = { x: trackX - 4, y: trackY - 4, w: trackW + 8, h: trackH + 8 };
    ctx.drawImage(UI.track, map.x(clip.x), map.y(clip.y), map.w(clip.w), map.h(clip.h));
    const progress = rogue
      ? Math.min(g.need, Math.floor(g.xp)) / g.need
      : (g.eaten % SPEEDUP_EVERY) / SPEEDUP_EVERY;
    const p = Math.max(0, Math.min(1, progress));
    if (p > 0.001) {
      const img = UI.trackFill;
      const cropW = Math.max(1, Math.round(8 + (img.width - 16) * p));
      const destW = 4 + trackW * p;
      ctx.drawImage(img, 0, 0, cropW, img.height, map.x(clip.x), map.y(clip.y), map.w(destW), map.h(clip.h));
    }
    const star = M[rogue ? 'endless:#track .star' : 'classic:#track .star'];
    const starSize = star.w;
    const starCx = trackX + trackW * p;
    const starCy = pointsRect.y + pointsRect.h / 2;
    ctx.drawImage(
      ICON.double,
      map.x(starCx - starSize / 2),
      map.y(starCy - starSize / 2),
      map.w(starSize),
      map.h(starSize),
    );
    const levelRect = M[rogue ? 'endless:#level' : 'classic:#level'];
    drawStyled(ctx, map, 'Lv.' + String(g.level).padStart(2, '0'), levelRect, {
      size: 20.229,
      align: 'left',
      family: 'header',
      color: '#fffefa',
      stroke: '#0c110f',
      strokeWidth: 3.401,
      shadow: '#0c110f',
      shadowY: 1.778,
    });
    if (rogue) {
      const rc = M['endless:#runClock strong'];
      drawStyled(ctx, map, clockText(g.elapsed), rc, {
        size: 19.5195,
        align: 'left',
        family: 'header',
        color: '#ffdb66',
        stroke: '#0b1b28',
        strokeWidth: 2.252,
        shadow: '#071624',
        shadowY: 1.502,
      });
    }
    const bestRect = M[rogue ? 'endless:#best' : 'classic:#best'];
    const applesRect = M[rogue ? 'endless:#apples' : 'classic:#apples'];
    const recordRight = bestRect.x + bestRect.w;
    const rowCy = bestRect.y + bestRect.h / 2;
    const highText = formatNumber(g.best);
    const highW = Math.max(14.06, measureDesign(ctx, map, highText, 22.23, 'header') * 0.86);
    const cupSize = applesRect.h;
    const cupX = recordRight - highW - cupSize;
    drawStyled(ctx, map, highText, { x: recordRight - highW, y: bestRect.y, w: highW, h: bestRect.h }, {
      size: 22.23,
      align: 'left',
      family: 'header',
      color: '#fffefa',
      stroke: '#0c110f',
      strokeWidth: 3.401,
      shadow: '#0c110f',
      shadowY: 1.778,
      scaleX: 0.86,
    });
    ctx.drawImage(ICON.cup, map.x(cupX), map.y(bestRect.y), map.w(cupSize), map.h(cupSize));
    const countText = rogue
      ? Math.min(g.need, Math.floor(g.xp)) + '/' + g.need
      : (g.eaten % SPEEDUP_EVERY) + '/' + SPEEDUP_EVERY;
    const countW = Math.max(14, measureDesign(ctx, map, countText, 22.23, 'header') * 0.86);
    const applesRight = cupX - 16.67;
    const countX = applesRight - 2.34 - countW;
    drawStyled(ctx, map, countText, { x: countX, y: applesRect.y, w: countW, h: applesRect.h }, {
      size: 22.23,
      align: 'left',
      family: 'header',
      color: '#fffefa',
      stroke: '#0c110f',
      strokeWidth: 3.401,
      shadow: '#0c110f',
      shadowY: 1.778,
      scaleX: 0.86,
    });
    const fruitIcon = rogue ? ICON.double : ICON.fruit;
    ctx.drawImage(
      fruitIcon,
      map.x(countX - 2.34 - cupSize),
      map.y(applesRect.y),
      map.w(cupSize),
      map.h(cupSize),
    );
  }

  function drawSlotsAndChain(ctx, map, g) {
    const slotsList = M[g.mode === 'rogue' ? 'endless:slots' : 'classic:slots'];
    const now = performance.now();
    for (const slot of slotsList) {
      if (!effectActive(g, slot.type)) {
        if (g._slotSeen) delete g._slotSeen[slot.type];
        continue;
      }
      const img = UI['slot' + slot.type.charAt(0).toUpperCase() + slot.type.slice(1)];
      if (!img) continue;
      const activePad = 16;
      let bump = 1;
      let lift = 0;
      const bumpInfo = fx.slotBumps?.[slot.type];
      if (bumpInfo !== undefined) {
        const age = now - bumpInfo.at;
        if (age >= bumpInfo.duration) delete fx.slotBumps[slot.type];
        else if (age >= 0) {
          const p = age / bumpInfo.duration;
          const amount = bumpInfo.peak - 1;
          bump = p < 0.4 ? 1 + amount * (p / 0.4) : bumpInfo.peak - amount * ((p - 0.4) / 0.6);
        }
      }
      g._slotSeen ||= {};
      if (!g._slotSeen[slot.type]) g._slotSeen[slot.type] = now;
      const actAge = now - g._slotSeen[slot.type];
      if (actAge < 380) {
        const raw = actAge / 380;
        const p = 1 - Math.pow(1 - raw, 3);
        const peak = p < 0.5 ? p / 0.5 : 1 - (p - 0.5) / 0.5;
        bump *= 1 + 0.22 * peak;
        lift = -5 * peak;
      }
      const dx = map.x(slot.x - activePad);
      const dy = map.y(slot.y - activePad);
      const dw = map.w(slot.w + activePad * 2);
      const dh = map.h(slot.h + activePad * 2);
      if (bump !== 1 || lift !== 0) {
        ctx.save();
        ctx.translate(dx + dw / 2, dy + dh / 2 + lift);
        ctx.scale(bump, bump);
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(img, dx, dy, dw, dh);
      }
      let badge = '';
      if (slot.type === 'slow' || slot.type === 'double') {
        const amt = g.effects?.[slot.type] || 0;
        if (amt > 0) badge = Math.ceil(amt) + 's';
      } else if (slot.type === 'axe' && g.mode === 'rogue' && (g.equips || []).includes('axe')) {
        badge = String(g.charges ?? '');
      }
      if (badge) {
        drawStyled(ctx, map, badge, {
          x: slot.x + slot.w * 0.58,
          y: slot.y + slot.h * 0.68,
          w: slot.w * 0.38,
          h: slot.h * 0.28,
        }, {
          size: 13.5,
          align: 'center',
          family: 'header',
          color: '#ffffff',
          stroke: '#0c110f',
          strokeWidth: 2.2,
        });
      }
    }
    const chainRect = M[g.mode === 'rogue' ? 'endless:#chain' : 'classic:#chain'];
    const remain = g.combo ? Math.max(0, Math.min(1, g.comboTimer / g.comboWindow())) : 0;
    const chainInset = chainRect.h * 0.08;
    if (remain > 0.001) {
      const innerH = chainRect.h - chainInset * 2;
      const innerW = (chainRect.w - chainInset * 2) * remain;
      const x = map.x(chainRect.x + chainInset);
      const y = map.y(chainRect.y + chainInset);
      const w = map.w(innerW);
      const h = map.h(innerH);
      roundRect(ctx, x, y, w, h, map.len(innerH / 2));
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, '#b0ee64');
      grad.addColorStop(1, '#40a62c');
      ctx.fillStyle = grad;
      ctx.fill();
    }
    {
      const fontEm = 22.23;
      const border = 0.105 * fontEm;
      const knobW = 1.77 * fontEm;
      const knobH = 1.65 * fontEm;
      const kx = chainRect.x + border - 0.86 * fontEm;
      const ky = chainRect.y + border - 0.36 * fontEm;
      ctx.drawImage(
        ICON.chainKnob,
        map.x(kx - 6),
        map.y(ky - 6),
        map.w(knobW + 12),
        map.h(knobH + 12),
      );
    }
    const combo = M[g.mode === 'rogue' ? 'endless:#combo' : 'classic:#combo'];
    scaledAt(ctx, map, combo.x + combo.w / 2, combo.y + combo.h / 2, bumpScale(g, 'combo'), () => {
      drawStyled(ctx, map, '连击 ×' + (g.combo || 0), {
        x: combo.x - 10,
        y: combo.y,
        w: combo.w + 20,
        h: combo.h,
      }, {
        size: 13,
        align: 'center',
        family: 'header',
        color: '#fffefa',
        stroke: '#0c110f',
        strokeWidth: 2.4,
      });
    });
  }

  function drawRoundButtons(ctx, map, g, rogue) {
    const metaPrefix = rogue ? 'endless:' : 'classic:';
    const sound = M[metaPrefix + '#sound'];
    const help = M[metaPrefix + '#help'];
    const pause = M[metaPrefix + '#pause'];
    drawRound(ctx, map, 'sound', sound, isMuted() ? UI.roundOff : UI.roundAudio);
    drawRound(ctx, map, 'help', help, UI.roundHelp);
    drawRound(ctx, map, 'pause', pause, UI.roundPause);
  }

  function drawEndlessPanels(ctx, map, g) {
    // 技能条
    const owned = slots(g.ranks);
    const skillRects = M['endless:skill_slots'];
    for (let i = 0; i < skillRects.length; i++) {
      const sr = skillRects[i];
      const id = owned[i];
      if (!id) continue;
      const card = cards[id];
      const key = card.gift ? 'crown' : card.life ? 'heart' : card.school;
      const icon = emblemImage(key);
      const size = Math.min(sr.w, sr.h) * 0.86;
      ctx.drawImage(icon, map.x(sr.x + (sr.w - size) / 2), map.y(sr.y + (sr.h - size) / 2), map.w(size), map.h(size));
    }
    const fusionCount = Object.keys(g.ranks).filter((id) => cards[id]?.pair).length;
    const bRect = M['endless:#skills b'];
    drawStyled(ctx, map, '融合 ×' + fusionCount, bRect, {
      size: 13.65,
      align: 'center',
      family: 'body',
      color: '#ffd75a',
      stroke: '#0e2331',
      strokeWidth: 1.43,
      shadow: '#0e2331',
      shadowY: 1.23,
      maxWidth: bRect.w,
    });
    hitDesign('skills', map, M['endless:#skills']);
    // 生命
    const vr = M['endless:#vitals'];
    if (g.life.soul || g.life.critical) {
      roundRect(ctx, map.x(vr.x), map.y(vr.y), map.w(vr.w), map.h(vr.h), map.len(12));
      ctx.fillStyle = 'rgba(128,41,70,0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,137,144,0.9)';
      ctx.lineWidth = map.len(1.8);
      ctx.stroke();
    } else if (g.life.hurt) {
      roundRect(ctx, map.x(vr.x), map.y(vr.y), map.w(vr.w), map.h(vr.h), map.len(12));
      ctx.fillStyle = 'rgba(165,30,50,0.72)';
      ctx.fill();
    }
    const div = M['endless:#vitals div'];
    const cell = 27.3;
    const maxHp = g.life.max;
    const total = maxHp * cell;
    const startX = div.x + (div.w - total) / 2;
    const heartPhase = (performance.now() % 1050) / 1050;
    const pulseKeys = [
      [0, 1], [0.11, 1.22], [0.26, 1], [0.35, 1.22], [0.47, 1], [1, 1],
    ];
    let heartScale = 1;
    if (g.life.critical) {
      for (let k = 1; k < pulseKeys.length; k++) {
        if (heartPhase <= pulseKeys[k][0]) {
          const [t0, v0] = pulseKeys[k - 1];
          const [t1, v1] = pulseKeys[k];
          heartScale = v0 + ((heartPhase - t0) / Math.max(0.0001, t1 - t0)) * (v1 - v0);
          break;
        }
      }
    }
    for (let i = 0; i < maxHp; i++) {
      const alive = i < g.life.hp;
      const img = alive ? ICON.heart : ICON.heartSpent;
      const sc = alive ? heartScale : 1;
      const hw = map.w(cell);
      const hh = map.h(cell);
      const hx = map.x(startX + i * cell) + hw / 2;
      const hy = map.y(div.y + div.h / 2);
      if (sc !== 1) {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.scale(sc, sc);
        ctx.drawImage(img, -hw / 2, -hh / 2, hw, hh);
        ctx.restore();
      } else {
        ctx.drawImage(img, hx - hw / 2, hy - hh / 2, hw, hh);
      }
    }
    const vs = M['endless:#vitals span'];
    drawStyled(ctx, map, vitalStatus(g), { x: vr.x + 4, y: vs.y, w: vr.w - 8, h: vs.h }, {
      size: 9.83,
      align: 'center',
      family: 'body',
      color: '#fff5d5',
      shadow: '#082011',
      shadowY: 1.5,
      maxWidth: vr.w - 12,
    });
    // 神器
    const bagButtons = M['endless:bag_buttons'];
    const bagClip = M['endless:bag_button_clip'];
    for (let i = 0; i < bagButtons.length; i++) {
      const id = g.life.bag[i];
      const br = bagButtons[i];
      if (!id) continue;
      const target = {
        x: br.x - (bagButtons[0].x - bagClip.x),
        y: br.y - (bagButtons[0].y - bagClip.y),
        w: bagClip.width,
        h: bagClip.height,
      };
      ctx.drawImage(UI.bagEnabled, map.x(target.x), map.y(target.y), map.w(target.w), map.h(target.h));
      const icon = emblemImage(id);
      const isize = 23.2;
      drawStyled(ctx, map, relics[id][0], { x: br.x + br.w * 0.34, y: br.y, w: br.w * 0.62, h: br.h }, {
        size: 10.6,
        align: 'left',
        family: 'body',
        weight: 900,
        color: '#ffe086',
        maxWidth: br.w * 0.55,
      });
      ctx.drawImage(icon, map.x(br.x + br.w * 0.12), map.y(br.y + (br.h - isize) / 2), map.w(isize), map.h(isize));
      hitDesign('relic' + i, map, br);
    }
    // 狂热
    const rr = M['endless:rage_rect'];
    const rageClip = M['endless:rage_clip'];
    const school = schools[g.core] || { color: '#62eaff', fury: '狂热' };
    const percent = Math.floor(g.frenzy ? (g.frenzy.left / g.frenzy.duration) * 100 : g.energy);
    const ready = g.energy >= 100 || !!g.frenzy;
    drawClip(ctx, map, ready ? UI.rageReady : UI.rageBase, rageClip);
    const rageText = g.frenzy
      ? school.fury + ' ' + g.frenzy.left.toFixed(1) + 's'
      : g.energy >= 100
        ? '释放狂热'
        : '狂热 ' + percent + '%';
    const textW = measureDesign(ctx, map, rageText, 13.65, 'body', 900);
    const iconSize = 34.125;
    const gap = 5.8;
    const totalW = iconSize + gap + textW;
    const rageStart = rr.x + (rr.w - totalW) / 2;
    const cy = rr.y + rr.h / 2;
    const r = iconSize / 2;
    ctx.beginPath();
    ctx.arc(map.x(rageStart + r), map.y(cy), map.len(r), 0, Math.PI * 2);
    ctx.fillStyle = '#0b2133';
    ctx.fill();
    const arcR = r - 2.3;
    ctx.beginPath();
    ctx.arc(map.x(rageStart + r), map.y(cy), map.len(arcR), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2);
    ctx.strokeStyle = '#091d31';
    ctx.lineWidth = map.len(3.2);
    ctx.stroke();
    if (percent > 0) {
      ctx.beginPath();
      ctx.arc(map.x(rageStart + r), map.y(cy), map.len(arcR), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (percent / 100));
      ctx.strokeStyle = school.color;
      ctx.lineWidth = map.len(3.2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(map.x(rageStart + r), map.y(cy), map.len(r - 4.2), 0, Math.PI * 2);
    ctx.fillStyle = '#133452';
    ctx.fill();
    const rIcon = emblemImage(g.core);
    const rIconSize = iconSize * 0.68;
    ctx.drawImage(rIcon, map.x(rageStart + r - rIconSize / 2), map.y(cy - rIconSize / 2), map.w(rIconSize), map.h(rIconSize));
    drawStyled(ctx, map, rageText, { x: rageStart + iconSize + gap, y: cy - 9.5, w: textW + 4, h: 19 }, {
      size: 13.65,
      align: 'left',
      family: 'body',
      color: school.color,
      stroke: '#0e2331',
      strokeWidth: 1.43,
      shadow: '#0e2331',
      shadowY: 1.23,
      maxWidth: rr.w - (rageStart - rr.x) - iconSize - gap - 4,
    });
    if (g.frenzy) {
      ctx.save();
      roundRect(ctx, map.x(rr.x - 3), map.y(rr.y - 3), map.w(rr.w + 6), map.h(rr.h + 6), map.len(16));
      ctx.strokeStyle = school.color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = map.len(2.5);
      ctx.shadowColor = school.color;
      ctx.shadowBlur = map.len(16);
      ctx.stroke();
      ctx.restore();
    }
    hitDesign('rage', map, rr);
    // 遭遇 / 提示
    if (g.noticeT > 0 && g.notice) {
      const nr = M['endless:#notice'];
      drawClip(ctx, map, UI.noticeBase, M['endless:notice_clip']);
      drawStyled(ctx, map, g.notice, { x: nr.x + 6, y: nr.y + 3, w: nr.w - 16, h: nr.h - 6 }, {
        size: 10.51,
        align: 'center',
        family: 'body',
        color: '#ffdb57',
        shadow: '#082011',
        shadowY: 1.2,
        maxWidth: nr.w - 14,
      });
    } else {
      const er = M['endless:#encounter'];
      const trial = g.trial;
      const cls = trial.active
        ? trial.headZone
          ? 'inZone'
          : trial.left <= 0.5
            ? 'imminent'
            : 'judgment'
        : '';
      const img = cls === 'judgment' ? UI.encounterJudgment : cls === 'inZone' ? UI.encounterInZone : cls === 'imminent' ? UI.encounterImminent : UI.encounterBase;
      drawClip(ctx, map, img, M['endless:encounter_clip']);
      const lines = ctrl.encounterLines(g);
      const color = cls === 'judgment' ? '#a4ffff' : cls === 'inZone' ? '#d4ffca' : cls === 'imminent' ? '#fff0b8' : '#fff5d5';
      const lineH = 15.79;
      const top = er.y + (er.h - lineH * 2) / 2;
      lines.slice(0, 2).forEach((line, i) => {
        if (!line) return;
        drawStyled(ctx, map, line, { x: er.x + 4, y: top + i * lineH, w: er.w - 8, h: lineH }, {
          size: 12.15,
          align: 'center',
          family: 'body',
          color,
          shadow: '#082011',
          shadowY: 1.4,
          maxWidth: er.w - 12,
        });
      });
    }
    drawRoundButtons(ctx, map, g, true);
  }

  function drawFx(ctx, rect) {
    if (!rect) return;
    ctx.save();
    const cell = rect.w / COLS;
    const px = (x) => rect.x + (x + 0.5) * cell;
    const py = (y) => rect.y + (y + 0.5) * cell;
    for (const p of fx.particles) {
      if (p.delay > 0) continue;
      const t = Math.min(1, p.age / p.life);
      if (p.kind === 'ring') {
        let scale, alpha;
        if (t < 0.13) {
          const f = t / 0.13;
          scale = 0.45 + 0.55 * f;
          alpha = f;
        } else {
          const f = (t - 0.13) / 0.87;
          scale = 1 + (p.size - 1) * f;
          alpha = 1 - f;
        }
        const radius = cell * 0.6 * scale;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.beginPath();
        ctx.arc(px(p.x), py(p.y), radius, 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.1, cell * 0.08);
        ctx.stroke();
        ctx.globalAlpha = Math.max(0, alpha) * 0.28;
        ctx.lineWidth = Math.max(2, cell * 0.22);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'burst') {
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 + 0.12;
          const r = cell * (1.2 + ((i * 37) % 7) * 0.105);
          const x = px(p.x) + Math.cos(a) * r * (0.15 + t * 0.9);
          const y = py(p.y) + Math.sin(a) * r * (0.15 + t * 0.9) + t * t * cell * 0.62;
          const scale = t < 0.22 ? 0.2 + (t / 0.22) * 0.95 : t < 0.55 ? 1.15 : 1.15 - 0.85 * ((t - 0.55) / 0.45);
          ctx.save();
          ctx.globalAlpha = t < 0.22 ? t / 0.22 : t > 0.78 ? Math.max(0, 1 - (t - 0.78) / 0.22) : 1;
          ctx.translate(x, y);
          ctx.rotate(t * ((i % 2 ? 1 : -1) * 1.6));
          ctx.scale(scale, scale);
          ctx.fillStyle = p.colors[i % p.colors.length];
          if (i % 3 === 1) {
            const r2 = cell * 0.3;
            ctx.beginPath();
            for (let k = 0; k < 8; k++) {
              const ang = (k * Math.PI) / 4;
              const rr = k % 2 ? r2 * 0.36 : r2;
              if (!k) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
              else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
            }
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.ellipse(0, 0, cell * 0.126, cell * 0.1775, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      } else if (p.kind === 'slash') {
        const f = t;
        const rot = f < 0.38 ? -85 + 95 * (f / 0.38) : 10 + 52 * ((f - 0.38) / 0.62);
        const scale = f < 0.38 ? 0.4 + 0.6 * (f / 0.38) : 1 + 0.2 * ((f - 0.38) / 0.62);
        ctx.save();
        ctx.translate(px(p.x), py(p.y));
        ctx.rotate((rot * Math.PI) / 180);
        ctx.scale(scale, scale);
        ctx.globalAlpha = f < 0.38 ? f / 0.38 : Math.max(0, 1 - (f - 0.38) / 0.62);
        ctx.beginPath();
        ctx.arc(0, 0, cell * 1.42, -0.98, 0.62);
        ctx.strokeStyle = '#fff9c2';
        ctx.lineWidth = cell * 0.336;
        ctx.lineCap = 'butt';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, cell * (1.42 - 0.15), -0.86, 0.5);
        ctx.strokeStyle = '#ffb619';
        ctx.lineWidth = cell * 0.156;
        ctx.shadowBlur = 0;
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'axe') {
        let ox, oy, rot, scale, alpha;
        if (t < 0.307) {
          const f = t / 0.307;
          ox = -0.96 + 0.36 * f;
          oy = -1.68 + 1.272 * f;
          rot = -106 + 154 * f;
          scale = 1;
          alpha = 0.35 + 0.65 * f;
        } else if (t < 0.59) {
          const f = (t - 0.307) / 0.283;
          ox = -0.6 - 0.12 * f;
          oy = -0.408 - 0.168 * f;
          rot = 48 - 22 * f;
          scale = 1;
          alpha = 1;
        } else {
          const f = (t - 0.59) / 0.41;
          ox = -0.72 - 0.24 * f;
          oy = -0.576 - 0.216 * f;
          rot = 26 - 16 * f;
          scale = 1 - 0.35 * f;
          alpha = 1 - f;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(px(p.x) + ox * cell, py(p.y) + oy * cell);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.scale(scale, scale);
        const size = cell * 2.4;
        ctx.drawImage(ICON.axe, -size / 2, -size / 2, size, size);
        ctx.restore();
      } else if (p.kind === 'chip') {
        const side = p.side || 1;
        let ox, oy, rot, scale, alpha;
        if (t < 0.36) {
          const f = t / 0.36;
          ox = side * 1.128 * f;
          oy = -0.348 * f;
          rot = side * 37 * f;
          scale = 1 + 0.45 * f;
          alpha = 1;
        } else {
          const f = (t - 0.36) / 0.64;
          ox = side * (1.128 + 0.912 * f);
          oy = -0.348 + 1.548 * f;
          rot = side * (37 + 73 * f);
          scale = 1.45 - f;
          alpha = 1 - f;
        }
        const icon = side < 0 ? ICON.stoneLeft : ICON.stoneRight;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(px(p.x) + ox * cell, py(p.y) + oy * cell);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.scale(scale, scale);
        const size = cell * 1.33;
        ctx.drawImage(icon, -size / 2, -size / 2, size, size);
        ctx.restore();
      } else if (p.kind === 'impact') {
        const grow = t < 0.18 ? t / 0.18 : 1 - 0.7 * ((t - 0.18) / 0.82);
        const fade = t < 0.18 ? 1 : Math.max(0, 1 - (t - 0.18) / 0.82);
        const size = cell * 2.88 * grow;
        const cx = px(p.x) - size / 2;
        const cy = py(p.y) - size / 2;
        const star = [
          [0, 48], [32, 41], [16, 9], [43, 35], [55, 0], [60, 32], [98, 12],
          [70, 44], [100, 59], [65, 60], [78, 98], [50, 70], [20, 100], [34, 64],
        ];
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.beginPath();
        star.forEach(([sx, sy], k) => {
          const x = cx + (sx / 100) * size;
          const y = cy + (sy / 100) * size;
          if (!k) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
        const grad = ctx.createRadialGradient(cx + size / 2, cy + size / 2, 0, cx + size / 2, cy + size / 2, Math.max(1, size / 2));
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.15, '#ffffff');
        grad.addColorStop(0.32, '#fff8a0');
        grad.addColorStop(0.58, '#ffac0d');
        grad.addColorStop(1, '#ffac0d');
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'smash') {
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = '#fff2b0';
        ctx.lineWidth = Math.max(2, cell * 0.2);
        ctx.beginPath();
        ctx.moveTo(px(p.x) - cell * 0.5, py(p.y) + cell * 0.3);
        ctx.lineTo(px(p.x) + cell * 0.5, py(p.y) - cell * 0.5);
        ctx.stroke();
      } else if (p.kind === 'attract') {
        const wrap = (v) => v - Math.round(v / COLS) * COLS;
        const dx = wrap(p.tx - p.x);
        const dy = wrap(p.ty - p.y);
        const total = Math.max(0.001, p.life - 0.055);
        const u = Math.min(1, p.age / total);
        let tt, bend, rot, scale, alpha;
        if (u < 0.34) {
          const f = u / 0.34;
          tt = -0.32 * f;
          bend = 0.32 * f;
          rot = ((-16 * f) * Math.PI) / 180;
          scale = 1 + 0.3 * f;
          alpha = 1;
        } else if (u < 0.74) {
          const f = (u - 0.34) / 0.4;
          tt = -0.32 + 0.88 * f;
          bend = 0.32 - 0.04 * f;
          rot = ((-16 + 34 * f) * Math.PI) / 180;
          scale = 1.3 - 0.34 * f;
          alpha = 1;
        } else {
          const f = (u - 0.74) / 0.26;
          tt = 0.56 + 0.44 * f;
          bend = 0.28 * (1 - f);
          rot = ((18 + 27 * f) * Math.PI) / 180;
          scale = 0.96 - 0.84 * f;
          alpha = 1 - f;
        }
        const sx = px(p.x);
        const sy = py(p.y);
        const ix = sx + (dx * tt - dy * bend) * cell;
        const iy = sy + (dy * tt + dx * bend) * cell;
        const hx = sx + dx * cell;
        const hy = sy + dy * cell;
        // 磁力轨迹：青色光带、箭头和吸附光环
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - u) * 0.9;
        ctx.strokeStyle = '#e3ffff';
        ctx.lineWidth = cell * 0.552;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        const mx = sx + (dx * 0.5 - dy * 0.22) * cell;
        const my = sy + (dy * 0.5 + dx * 0.22) * cell;
        ctx.quadraticCurveTo(mx, my, ix, iy);
        ctx.stroke();
        const fluxR = cell * (0.55 + 0.1 * Math.sin(t * 16));
        ctx.beginPath();
        ctx.arc(sx, sy, fluxR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(25,223,255,0.42)';
        ctx.fill();
        ctx.strokeStyle = '#67fbff';
        ctx.lineWidth = Math.max(2, cell * 0.16);
        ctx.stroke();
        ctx.setLineDash([cell * 0.22, cell * 0.16]);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, cell * 0.09);
        ctx.beginPath();
        ctx.arc(sx, sy, fluxR + cell * 0.28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        const icon = ICON[p.type] || ICON.fruit;
        for (const ox of [-COLS * cell, 0, COLS * cell]) {
          for (const oy of [-COLS * cell, 0, COLS * cell]) {
            if (ix + ox < rect.x - cell || ix + ox > rect.x + rect.w + cell || iy + oy < rect.y - cell || iy + oy > rect.y + rect.h + cell) continue;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(ix + ox, iy + oy);
            ctx.rotate(rot);
            ctx.scale(scale, scale);
            const size = cell * 1.33;
            ctx.drawImage(icon, -size / 2, -size / 2, size, size);
            ctx.restore();
          }
        }
      } else if (p.kind === 'bite') {
        const icon = ICON[p.type] || ICON.fruit;
        const scale = t < 0.45 ? 1 + 0.2 * (t / 0.45) : 1.2 - 1.1 * ((t - 0.45) / 0.55);
        ctx.globalAlpha = Math.max(0, 1 - t);
        const size = cell * 1.33 * scale;
        ctx.drawImage(icon, px(p.x) - size / 2, py(p.y) - size / 2, size, size);
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalAlpha = 1;
    for (const p of fx.particles) {
      if (p.kind !== 'text' || p.delay > 0) continue;
      const t = Math.min(1, p.age / p.life);
      const size = Math.max(10, cell * (p.score ? 1.284 : 0.912));
      ctx.globalAlpha = (t < 0.14 ? t / 0.14 : 1) * (t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1);
      const riseCqw =
        t < 0.14
          ? 2 + 4.4 * (t / 0.14)
          : t < 0.27
            ? 6.4 + 1.6 * ((t - 0.14) / 0.13)
            : t < 0.72
              ? 8 + 3 * ((t - 0.27) / 0.45)
              : 11 + 4 * ((t - 0.72) / 0.28);
      const rise = (p.y < 5 ? 1 : -1) * riseCqw * 0.24 * cell;
      const x = px(p.x);
      const y = py(p.y) + rise;
      const pop =
        t < 0.14
          ? 0.3 + 0.87 * (t / 0.14)
          : t < 0.27
            ? 1.17 - 0.17 * ((t - 0.14) / 0.13)
            : t < 0.72
              ? 1
              : 1 - 0.1 * ((t - 0.72) / 0.28);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(pop, pop);
      ctx.font = fontOf(size, 900);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2, size * (p.score ? 0.15 : 0.18));
      ctx.strokeStyle = '#351906';
      ctx.fillStyle = '#713c1c';
      ctx.strokeText(p.text, 0, size * 0.12, rect.w * 0.8);
      ctx.fillText(p.text, 0, size * 0.12, rect.w * 0.8);
      ctx.strokeText(p.text, 0, 0, rect.w * 0.8);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0, rect.w * 0.8);
      if (p.detail) {
        ctx.font = fontOf(size * 0.58, 700);
        ctx.lineWidth = Math.max(2, size * 0.21 * 0.58);
        ctx.strokeStyle = '#351906';
        ctx.fillStyle = '#713c1c';
        ctx.strokeText(p.detail, 0, size * 0.85 + size * 0.58 * 0.12, rect.w * 0.8);
        ctx.fillText(p.detail, 0, size * 0.85 + size * 0.58 * 0.12, rect.w * 0.8);
        ctx.strokeText(p.detail, 0, size * 0.85, rect.w * 0.8);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(p.detail, 0, size * 0.85, rect.w * 0.8);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  ctrl.encounterLines = function encounterLines(g) {
    const trial = g.trial;
    if (trial.active) {
      const time = (Math.ceil(trial.left * 10) / 10).toFixed(1);
      const zone = trial.headZone;
      const hint =
        zone === 'gold'
          ? g.frenzy
            ? '金区 · 额外得分'
            : '金区 · 充能 +15'
          : zone === 'blue'
            ? '已进蓝区 · 保持'
            : trial.gold
              ? g.frenzy
                ? '蓝区避险 · 金区加分'
                : '蓝区避险 · 金区充能'
              : '蛇头进入蓝区';
      return ['审判 ' + trial.wave + '/' + trial.rules.waves + ' · ' + time + 's', hint];
    }
    const soon = trial.countdown <= 12;
    if (soon) return ['神庙审判 · ' + Math.ceil(trial.countdown) + 's', '归零时蛇头留在区内'];
    if (g.frenzy) {
      return [
        '击败 ' + g.frenzy.kills + ' · +' + (g.score - g.frenzy.start) + ' 分',
        g.life.recoveryLeft > g.frenzy.left
          ? '回血冷却 ' + Math.ceil(g.life.recoveryLeft) + 's'
          : g.frenzy.kills >= g.frenzy.goal
            ? '回血就绪'
            : '击败 ' + g.frenzy.goal + ' 条回血',
      ];
    }
    const d = g.director;
    if (d.id) return [events[d.id][0] + ' · ' + Math.ceil(d.timer) + 's', events[d.id][1]];
    if (trial.countdown < d.next) return ['神庙审判 · ' + Math.ceil(trial.countdown) + 's', '归零时蛇头留在安全区'];
    return ['下一事件 · ' + Math.ceil(d.next) + 's', '生存、吃果、碎石和击败敌蛇积累经验'];
  };

  // ---- 各页面 ----
  ctrl.scale = 1;

  ctrl.drawHome = function drawHome(ctx, layout) {
    const map = designMap(layout);
    ctrl.scale = map.k;
    drawMotes(ctx, map, ctrl.time || 0);
    drawFull(ctx, map, UI.home);
    const sound = M['#sound'];
    const help = M['#help'];
    drawRound(ctx, map, 'sound', sound, isMuted() ? UI.roundOff : UI.roundAudio);
    drawRound(ctx, map, 'help', help, UI.roundHelp);
    const buttons = [
      ['home-classic', M['#play']],
      ['home-endless', M['#endless']],
      ['home-rank', M['#rank']],
    ];
    for (const [id, r] of buttons) {
      if (ctrl.pressed?.id === id) pressTint(ctx, map, r);
      hitDesign(id, map, r);
    }
  };

  ctrl.drawCore = function drawCore(ctx, layout) {
    const map = dialogMap(layout);
    ctrl.scale = map.k;
    drawOverlay(ctx, layout, 0.68);
    drawClip(ctx, map, UI.core, M.core_clip);
    for (const choice of M.core_choices) {
      if (ctrl.pressed?.id === 'core:' + choice.id) pressTint(ctx, map, choice);
      hitDesign('core:' + choice.id, map, choice);
    }
    const close = M.core_close;
    if (ctrl.pressed?.id === 'core-back') pressTint(ctx, map, close);
    hitDesign('core-back', map, close);
  };

  ctrl.drawPlaying = function drawPlaying(ctx, layout) {
    const g = ctrl.game;
    if (!g) return;
    const map = designMap(layout);
    ctrl.scale = map.k;
    const rogue = g.mode === 'rogue';
    const hudImage = rogue ? UI.endlessHud : UI.classicHud;
    drawFull(ctx, map, hudImage);
    if (rogue && g.life && (g.life.soul || g.life.hurt || g.life.critical)) {
      const W = layout.width;
      const H = layout.height;
      const vmin = Math.min(W, H) / 100;
      const strong = g.life.soul
        ? { color: '110,61,239', alpha: 0.81, blur: 17, spread: 3 }
        : g.life.hurt
          ? { color: '255,48,74', alpha: 0.73, blur: 14, spread: 2 }
          : { color: '229,39,69', alpha: 0.79, blur: 8, spread: 1 };
      const reach = (strong.blur + strong.spread) * vmin;
      const edges = [
        { x: 0, y: 0, w: W, h: reach, gx0: 0, gy0: 0, gx1: 0, gy1: reach },
        { x: 0, y: H - reach, w: W, h: reach, gx0: 0, gy0: H, gx1: 0, gy1: H - reach },
        { x: 0, y: 0, w: reach, h: H, gx0: 0, gy0: 0, gx1: reach, gy1: 0 },
        { x: W - reach, y: 0, w: reach, h: H, gx0: W, gy0: 0, gx1: W - reach, gy1: 0 },
      ];
      for (const e of edges) {
        const grad = ctx.createLinearGradient(e.gx0, e.gy0, e.gx1, e.gy1);
        grad.addColorStop(0, `rgba(${strong.color},${strong.alpha})`);
        grad.addColorStop(0.55, `rgba(${strong.color},${strong.alpha * 0.42})`);
        grad.addColorStop(1, `rgba(${strong.color},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(e.x, e.y, e.w, e.h);
      }
    }
    const boardBase = map.rect(M[rogue ? 'endless:#board' : 'classic:#board']);
    const cx = boardBase.x + boardBase.w / 2;
    const topBound = map.y(
      rogue
        ? M['endless:#vitals'].y + M['endless:#vitals'].h
        : M['classic:header'].y + M['classic:header'].h,
    );
    const bottomBound = map.y(rogue ? M['endless:#encounter'].y : M['classic:#items'].y);
    let cy = boardBase.y + boardBase.h / 2;
    if (rogue) cy = (topBound + bottomBound) / 2;
    const boardFrameRatio = rogue ? 363.328125 / 390 : 380.234375 / 390;
    const gap = Math.max(1, bottomBound - topBound);
    const frameSide = Math.max(
      1,
      Math.min(layout.width * boardFrameRatio, gap * 0.84),
    );
    const side = frameSide * (351 / 380.234375);
    ctrl.innerRect = { x: cx - side / 2, y: cy - side / 2, w: side, h: side };
    ctrl.boardRect = { x: cx - frameSide / 2, y: cy - frameSide / 2, w: frameSide, h: frameSide };
    if (rogue && g.frenzy) {
      ctx.save();
      roundRect(ctx, ctrl.innerRect.x, ctrl.innerRect.y, ctrl.innerRect.w, ctrl.innerRect.h, map.len(8));
      ctx.strokeStyle = 'rgba(255,188,54,0.55)';
      ctx.lineWidth = map.len(6);
      ctx.shadowColor = '#ffbc36';
      ctx.shadowBlur = map.len(42);
      ctx.stroke();
      ctx.shadowBlur = map.len(24);
      ctx.strokeStyle = '#ffbc36';
      ctx.lineWidth = map.len(2);
      ctx.stroke();
      ctx.restore();
    }
    ctrl.swipeRect = {
      x: Math.max(ctrl.innerRect.x, layout.box.left),
      y: Math.max(ctrl.innerRect.y, layout.box.top),
      w: 0,
      h: 0,
    };
    ctrl.swipeRect.w = Math.min(ctrl.innerRect.x + ctrl.innerRect.w, layout.box.right) - ctrl.swipeRect.x;
    ctrl.swipeRect.h = Math.min(ctrl.innerRect.y + ctrl.innerRect.h, layout.box.bottom) - ctrl.swipeRect.y;
    drawHeaderHud(ctx, map, g, rogue);
    if (rogue) drawEndlessPanels(ctx, map, g);
    else drawRoundButtons(ctx, map, g, false);
  };

  ctrl.drawPaused = function drawPaused(ctx, layout) {
    const map = dialogMap(layout);
    ctrl.scale = map.k;
    drawOverlay(ctx, layout, 0.68);
    const panel = drawDialogPanel(ctx, map, 'short');
    const title = ctrl.game?.life ? '游戏暂停 · ' + clockText(ctrl.game.elapsed) : '游戏暂停';
    drawDialogTitle(ctx, map, panel, title, { size: 28 });
    const bw = 240;
    const bh = 52;
    const bx = panel.x + (panel.w - bw) / 2;
    let by = panel.y + 120;
    drawButtonSkin(ctx, map, 'paused-resume', { x: bx, y: by, w: bw, h: bh }, '继续游戏', { variant: 'green', size: 21 });
    by += bh + 14;
    drawButtonSkin(ctx, map, 'paused-restart', { x: bx, y: by, w: bw, h: bh }, '重新开始', { size: 20 });
    by += bh + 14;
    drawButtonSkin(ctx, map, 'paused-home', { x: bx, y: by, w: bw, h: bh }, '返回首页', { size: 20 });
  };

  ctrl.drawDraftPause = function drawDraftPause(ctx, layout) {
    const map = dialogMap(layout);
    ctrl.scale = map.k;
    drawOverlay(ctx, layout, 0.68);
    const panel = drawDialogPanel(ctx, map, 'short');
    drawDialogTitle(ctx, map, panel, '游戏暂停 · ' + clockText(ctrl.game?.elapsed || 0), { size: 26 });
    const bw = 240;
    const bh = 52;
    const bx = panel.x + (panel.w - bw) / 2;
    let by = panel.y + 145;
    drawButtonSkin(ctx, map, 'draftPause-resume', { x: bx, y: by, w: bw, h: bh }, '继续选卡', { variant: 'green', size: 21 });
    by += bh + 14;
    drawButtonSkin(ctx, map, 'draftPause-home', { x: bx, y: by, w: bw, h: bh }, '返回首页', { size: 20 });
  };

  function mixHex(a, b, ratio) {
    const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const A = parse(a);
    const B = parse(b);
    return A.map((v, i) => Math.round(v * ratio + B[i] * (1 - ratio)));
  }

  function drawDraftShell(ctx, map, panel) {
    const clip = M.draft_shell_clip;
    const img = UI.draftShell;
    const sxScale = img.width / clip.width;
    const syScale = img.height / clip.height;
    // 原版弹窗壳按 352×700 捕获；用 9-slice 纵向伸缩，圆角、描边和关闭按钮保持原比例。
    const srcX = 19 * sxScale;
    const srcY = (72 - clip.y) * syScale;
    const srcW = 352 * sxScale;
    const srcH = 700 * syScale;
    const L = 40 * sxScale;
    const T = 72 * syScale;
    const R = 60 * sxScale;
    const B = 40 * syScale;
    const dx = map.x(panel.x);
    const dy = map.y(panel.y);
    const dw = map.w(panel.w);
    const dh = map.h(panel.h);
    const Ld = map.w(40);
    const Td = map.h(72);
    const Rd = map.w(60);
    const Bd = map.h(40);
    const srcCols = [
      [srcX, L],
      [srcX + L, srcW - L - R],
      [srcX + srcW - R, R],
    ];
    const srcRows = [
      [srcY, T],
      [srcY + T, srcH - T - B],
      [srcY + srcH - B, B],
    ];
    const dstCols = [
      [dx, Ld],
      [dx + Ld, dw - Ld - Rd],
      [dx + dw - Rd, Rd],
    ];
    const dstRows = [
      [dy, Td],
      [dy + Td, dh - Td - Bd],
      [dy + dh - Bd, Bd],
    ];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.drawImage(
          img,
          srcCols[c][0], srcRows[r][0], srcCols[c][1], srcRows[r][1],
          dstCols[c][0], dstRows[r][0], dstCols[c][1], dstRows[r][1],
        );
      }
    }
    return { x: panel.x, y: panel.y, w: panel.w, h: panel.h };
  }

  function drawDraftCardBg(ctx, map, rect, tint, pressed) {
    const x = map.x(rect.x);
    const y = map.y(rect.y);
    const w = map.w(rect.w);
    const h = map.h(rect.h);
    const r = map.len(16.25);
    const border = map.len(3);
    const rgb = mixHex(tint, '#0c1b31', 0.3);
    const deep = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    ctx.save();
    ctx.shadowColor = '#070f1b';
    ctx.shadowOffsetY = map.len(4.42);
    ctx.shadowBlur = 0;
    roundRect(ctx, x, y, w, h, r);
    ctx.fillStyle = deep;
    ctx.fill();
    ctx.restore();

    const bg = ctx.createLinearGradient(0, y, 0, y + h * 0.74);
    bg.addColorStop(0, deep);
    bg.addColorStop(1, '#101e32');
    ctx.save();
    roundRect(ctx, x, y, w, h, r);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();
    // CSS radial-gradient(ellipse at 50% 29%, tint 55%, transparent 42%)
    const tintRgb = mixHex(tint, '#000000', 1);
    const cx = x + w / 2;
    const cy = y + h * 0.29;
    const radius = Math.max(w, h) * 0.62;
    ctx.save();
    roundRect(ctx, x, y, w, h, r);
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    glow.addColorStop(0, `rgba(${tintRgb[0]},${tintRgb[1]},${tintRgb[2]},0.55)`);
    glow.addColorStop(0.42, `rgba(${tintRgb[0]},${tintRgb[1]},${tintRgb[2]},0)`);
    ctx.fillStyle = glow;
    ctx.fill();
    ctx.restore();
    if (pressed) {
      ctx.save();
      roundRect(ctx, x, y, w, h, r);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fill();
      ctx.restore();
    }
    // inset 0 0 0 .32em #fff4 / inset 0 0 0 .22em #0a1d30
    const ring = (inset, thick, color) => {
      ctx.save();
      roundRect(ctx, x + inset + thick / 2, y + inset + thick / 2, w - 2 * inset - thick, h - 2 * inset - thick, Math.max(0, r - inset - thick / 2));
      ctx.lineWidth = thick;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.restore();
    };
    ring(border, map.len(4.16), 'rgba(255,255,255,0.267)');
    ring(border, map.len(2.86), '#0a1d30');
    ctx.restore();

    ctx.save();
    roundRect(ctx, x + border / 2, y + border / 2, w - border, h - border, Math.max(0, r - border / 2));
    ctx.lineWidth = border;
    ctx.strokeStyle = tint;
    ctx.stroke();
    ctx.restore();
  }

  function wrapDraftDesc(ctx, map, text, colW) {
    ctx.save();
    ctx.font = bodyFont(13 * map.k, 650);
    const lines = wrapBalanced(ctx, text, colW * map.k);
    ctx.restore();
    return lines;
  }

  ctrl.drawDraft = function drawDraft(ctx, layout) {
    const g = ctrl.game;
    if (!g) return;
    const map = dialogMap(layout);
    ctrl.scale = map.k;
    drawOverlay(ctx, layout, 0.68);

    const entries = (g.options || []).slice(0, 3);
    const dialogX = 19;
    const dialogW = 352;
    const contentX = dialogX + 19;
    const contentW = 314;
    const colX = contentX + 12.09 + 63.76 + 4;
    const colW = 222.06;
    const titleH = 37;
    const hintH = 18;
    const categoryH = 16;
    const strongH = 22.14;
    const lineH = 19.5;
    const rewardH = 26.16;
    const cardPad = 16;
    const cardGap = 11;
    const cards = entries.map((card) => {
      const lines = wrapDraftDesc(ctx, map, describe(card, g.ranks), colW);
      const descH = Math.max(1, lines.length) * lineH;
      return {
        card,
        lines,
        descH,
        h: cardPad + categoryH + 4 + strongH + 4 + descH + 4 + rewardH + cardPad,
      };
    });
    const choicesH = cards.reduce((n, item) => n + item.h, 0) + Math.max(0, cards.length - 1) * cardGap;
    const dice = g.life?.bag?.indexOf('dice') ?? -1;
    const reroll = dice >= 0 && !g.gift;
    const rerollH = reroll ? 14 + 38 : 0;
    // border 5 + padding 14 = 19; h2 37 + 6; hint 18; choices margin-top 12 + cards + margin-bottom 6
    const dialogH = 19 + titleH + 6 + hintH + 12 + choicesH + 6 + rerollH + 19;
    const panel = { x: dialogX, y: (844 - dialogH) / 2, w: dialogW, h: dialogH };

    drawDraftShell(ctx, map, panel);
    const title = g.gift ? '蛇神的祝福' : '选择强化';
    drawDialogTitle(ctx, map, panel, title, { top: 19, size: 26 });
    const hintText = g.gift
      ? '任选一项，本局永久生效'
      : 'Lv.' + g.level + '　技能槽 ' + slots(g.ranks).length + '/6　融合不占槽位';
    drawStyled(ctx, map, hintText, { x: contentX, y: panel.y + 62, w: contentW, h: hintH }, {
      size: 13,
      align: 'center',
      family: 'body',
      weight: 900,
      color: '#c9f3fc',
      maxWidth: contentW,
    });

    let cardY = panel.y + 92;
    for (const item of cards) {
      const { card, lines, descH, h } = item;
      const rect = { x: contentX, y: cardY, w: contentW, h };
      const id = 'card:' + card.id;
      const tint = tintColor(card);
      drawDraftCardBg(ctx, map, rect, tint, ctrl.pressed?.id === id);
      const medalSize = 54.19;
      const medal = {
        x: rect.x + 12.09,
        y: rect.y + (rect.h - medalSize) / 2,
        w: medalSize,
        h: medalSize,
      };
      const tintKey = tintName(card);
      const medalImg = UI['medal' + tintKey.charAt(0).toUpperCase() + tintKey.slice(1)];
      if (medalImg) {
        ctx.drawImage(
          medalImg,
          map.x(medal.x - 10),
          map.y(medal.y - 10),
          map.w(74.19),
          map.h(74.19),
        );
      }
      const mainKey = card.gift ? 'crown' : card.life ? 'heart' : card.school;
      const mainIcon = emblemImage(mainKey);
      const iconSize = 52.02;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = map.len(0.9);
      ctx.shadowOffsetY = map.len(2.4);
      ctx.drawImage(
        mainIcon,
        map.x(medal.x + (medal.w - iconSize) / 2),
        map.y(medal.y + (medal.h - iconSize) / 2),
        map.w(iconSize),
        map.h(iconSize),
      );
      ctx.restore();
      if (card.pair) {
        const second = emblemImage(card.pair[1]);
        const s2 = medal.w * 0.65 * 0.96;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.4)';
        ctx.shadowBlur = map.len(0.8);
        ctx.shadowOffsetY = map.len(2);
        ctx.drawImage(
          second,
          map.x(medal.x + medal.w * (1 - 0.65) + medal.w * 0.19),
          map.y(medal.y + medal.h * 1.1 - s2),
          map.w(s2),
          map.h(s2),
        );
        ctx.restore();
      }
      const sub = card.pair
        ? card.pair.map((sid) => schools[sid].name).join(' × ')
        : (card.gift ? '祝福' : card.life ? '生存' : schools[card.school]?.name || '通用') + ' · ' + ['普通', '稀有', '史诗', '传说'][card.tier];
      drawStyled(ctx, map, sub, { x: colX, y: rect.y + 16, w: colW, h: categoryH }, {
        size: 11.7,
        align: 'center',
        family: 'body',
        color: tint,
        shadow: '#0e2331',
        shadowY: 1.17,
        letterSpacing: 1.404,
        maxWidth: colW,
      });
      drawStyled(ctx, map, card.name, { x: colX, y: rect.y + 36, w: colW, h: strongH }, {
        size: 18.46,
        align: 'center',
        family: 'body',
        color: '#fff4cd',
        stroke: '#14152b',
        strokeWidth: 2.77,
        shadow: '#0e2331',
        shadowY: 1.17,
        maxWidth: colW,
      });
      lines.forEach((line, li) => {
        drawStyled(ctx, map, line, { x: colX, y: rect.y + 62.14 + li * lineH, w: colW, h: lineH }, {
          size: 13,
          align: 'center',
          family: 'body',
          weight: 650,
          color: '#ffffff',
          shadow: '#0e2331',
          shadowY: 1.17,
          maxWidth: colW,
        });
      });
      const n = g.ranks[card.id] || 0;
      const partner = card.id && g.core ? fusions.find((f) => f.pair.includes(card.id) && f.pair.includes(g.core)) : null;
      const extra = card.gift
        ? '传说祝福 · 不占槽位'
        : card.pair
          ? '融合 · 不占槽位'
          : n
            ? '升级至 Lv.' + (n + 1)
            : partner
              ? '可融合 · ' + partner.name
              : '新技能';
      const rewardY = rect.y + 62.14 + descH + 4;
      const rx = map.x(colX);
      const ry = map.y(rewardY);
      const rw = map.w(colW);
      const rh = map.h(rewardH);
      roundRect(
        ctx,
        rx,
        ry,
        rw,
        rh,
        map.len(Math.min(22.1, rewardH / 2)),
      );
      ctx.fillStyle = 'rgba(8,19,31,0.61)';
      ctx.fill();
      drawStyled(ctx, map, extra, { x: colX, y: rewardY, w: colW, h: rewardH }, {
        size: 11.05,
        align: 'center',
        family: 'body',
        color: tint,
        shadow: '#0e2331',
        shadowY: 1.17,
        maxWidth: colW - 14.36,
      });
      hitDesign(id, map, rect);
      cardY += h + cardGap;
    }
    drawDialogClose(ctx, map, panel, 'draft-pause');
    if (reroll) {
      const bw = 196;
      const bh = 38;
      drawButtonSkin(
        ctx,
        map,
        'draft-reroll',
        { x: panel.x + (panel.w - bw) / 2, y: panel.y + panel.h - 19 - bh, w: bw, h: bh },
        '命运骰子 · 重抽一次',
        { size: 14 },
      );
    }
  };

  ctrl.drawHelp = function drawHelp(ctx, layout) {
    const map = dialogMap(layout);
    ctrl.scale = map.k;
    drawOverlay(ctx, layout, 0.68);
    const panel = drawDialogPanel(ctx, map, 'long');
    const title = ctrl.helpReturn === 'playing' && ctrl.game?.mode === 'rogue' ? '无尽模式' : '玩法说明';
    drawDialogTitle(ctx, map, panel, title, { size: 27 });
    drawDialogClose(ctx, map, panel, 'help-back');
    const pageText = ctrl.helpPage + 1 + ' / ' + ctrl.helpPages.length;
    drawStyled(ctx, map, pageText, { x: panel.x + 44, y: panel.y + 35, w: panel.w - 116, h: 20 }, {
      size: 12.5,
      align: 'right',
      family: 'body',
      weight: 800,
      color: '#c9f3fc',
    });
    const left = panel.x + 5 + 24;
    const width = panel.w - 10 - 48;
    const top = panel.y + 5 + 24 + 52;
    const bottom = panel.y + panel.h - 5 - 24 - 62;
    const paragraphs = ctrl.helpPages[ctrl.helpPage] || [];
    ctx.save();
    ctx.font = bodyFont(16 * map.k, 600);
    const lineH = 23;
    let y = top + 8;
    for (const paragraph of paragraphs) {
      const lines = wrapText(ctx, paragraph, (width - 6) * map.k);
      for (const line of lines) {
        if (y > bottom) break;
        if (line) {
          drawStyled(ctx, map, line, { x: left, y: y - lineH / 2, w: width, h: lineH }, {
            size: 16,
            align: 'left',
            family: 'body',
            weight: 600,
            color: '#fff4d7',
            maxWidth: width - 4,
          });
        }
        y += lineH;
      }
      y += 10;
      if (y > bottom) break;
    }
    ctx.restore();
    const gap = 8;
    const bw = (width - gap * 2) / 3;
    const bh = 44;
    const by = panel.y + panel.h - 5 - 24 - bh;
    drawButtonSkin(ctx, map, 'help-prev', { x: left, y: by, w: bw, h: bh }, '上一页', {
      size: 15,
      disabled: ctrl.helpPage <= 0,
    });
    drawButtonSkin(ctx, map, 'help-next', { x: left + bw + gap, y: by, w: bw, h: bh }, '下一页', {
      size: 15,
      disabled: ctrl.helpPage >= ctrl.helpPages.length - 1,
    });
    drawButtonSkin(ctx, map, 'help-back', { x: left + (bw + gap) * 2, y: by, w: bw, h: bh }, '返回', {
      variant: 'green',
      size: 15,
    });
  };

  ctrl.drawRanking = function drawRanking(ctx, layout) {
    const map = dialogMap(layout);
    ctrl.scale = map.k;
    drawOverlay(ctx, layout, 0.68);
    const panel = drawDialogPanel(ctx, map, 'mid');
    const mode = ctrl.rankingMode;
    const title = (mode === 'classic' ? '经典' : '无尽') + '排行榜';
    drawDialogTitle(ctx, map, panel, title, { size: 28 });
    drawDialogClose(ctx, map, panel, 'rank-back');
    const left = panel.x + 5 + 24 + 6;
    const width = panel.w - 10 - 48 - 12;
    const top = panel.y + 5 + 24 + 54;
    const gap = 8;
    const btnH = 44;
    const btnY = panel.y + panel.h - 5 - 24 - btnH;
    const listBottom = btnY - 12;
    const entries = scoresFor(mode).slice(0, 9);
    if (!entries.length) {
      drawStyled(ctx, map, '还没有成绩，来当第一名吧！', { x: left, y: top + 46, w: width, h: 28 }, {
        size: 15,
        align: 'center',
        family: 'body',
        weight: 800,
        color: '#fff4d7',
        maxWidth: width,
      });
    } else {
      const rowH = Math.min(42, (listBottom - top) / Math.max(1, entries.length));
      entries.forEach((entry, i) => {
        const y = top + i * rowH;
        roundRect(ctx, map.x(left), map.y(y), map.w(width), map.h(rowH - 6), map.len(11));
        ctx.fillStyle = '#132f43';
        ctx.fill();
        drawStyled(ctx, map, String(i + 1), { x: left + 8, y: y, w: 22, h: rowH - 6 }, {
          size: 13,
          align: 'center',
          family: 'body',
          color: i < 3 ? '#ffd65b' : '#fff4d7',
          maxWidth: 24,
        });
        drawStyled(ctx, map, entry.name, { x: left + 34, y: y, w: width - 150, h: rowH - 6 }, {
          size: 13,
          align: 'left',
          family: 'body',
          weight: 700,
          color: '#fff4d7',
          maxWidth: width - 154,
        });
        drawStyled(ctx, map, 'Lv.' + entry.level + '　' + formatNumber(entry.score) + ' 分', {
          x: left + 34,
          y: y,
          w: width - 42,
          h: rowH - 6,
        }, {
          size: 13,
          align: 'right',
          family: 'body',
          weight: 800,
          color: '#fff4d7',
          maxWidth: width - 42,
        });
      });
    }
    const half = (width - gap) / 2;
    drawButtonSkin(ctx, map, 'rank-toggle', { x: left, y: btnY, w: half, h: btnH }, mode === 'classic' ? '看无尽排行榜' : '看经典排行榜', { size: 14 });
    drawButtonSkin(ctx, map, 'rank-back', { x: left + half + gap, y: btnY, w: half, h: btnH }, '返回', { variant: 'green', size: 15 });
  };

  ctrl.drawOver = function drawOver(ctx, layout) {
    const over = ctrl.over;
    if (!over) return;
    const map = dialogMap(layout);
    ctrl.scale = map.k;
    drawOverlay(ctx, layout, 0.68);
    const panel = drawDialogPanel(ctx, map, 'mid');
    drawDialogTitle(ctx, map, panel, over.recordBroken ? '新纪录！' : '游戏结束', { size: 28 });
    drawStyled(ctx, map, formatNumber(over.entry.score) + ' 分', { x: panel.x + 30, y: panel.y + 68, w: panel.w - 60, h: 38 }, {
      size: 32,
      align: 'center',
      family: 'body',
      color: '#ffd65b',
      stroke: '#151f20',
      strokeWidth: 4,
      shadow: '#131c21',
      shadowY: 3,
      maxWidth: panel.w - 80,
    });
    drawStyled(ctx, map, '第 ' + over.entry.level + ' 级　最高连击 ×' + over.entry.maxCombo, {
      x: panel.x + 24,
      y: panel.y + 118,
      w: panel.w - 48,
      h: 22,
    }, {
      size: 14,
      align: 'center',
      family: 'body',
      weight: 700,
      color: '#fff4d7',
      maxWidth: panel.w - 60,
    });
    let y = panel.y + 148;
    if (over.entry.mode === 'rogue' && over.game) {
      const g = over.game;
      const rows = [
        '生存 ' + clockText(g.elapsed || 0) + ' · 碎石 ' + (g.combat?.broken || 0) + ' 块 · 击败 ' + (g.kills || 0) + ' 条',
        (g.life?.reason || '生命耗尽') + ' · 获救 ' + (g.life?.saves || 0) + ' 次',
        '审判躲过 ' + ((g.trial?.escaped || 0) + (g.trial?.goldWins || 0)) + ' / ' + (g.trial?.pulses || 0) + ' 波 · 金区 ' + (g.trial?.goldWins || 0) + ' 次',
      ];
      rows.forEach((row, i) => {
        drawStyled(ctx, map, row, { x: panel.x + 24, y: y + i * 20, w: panel.w - 48, h: 20 }, {
          size: 12,
          align: 'center',
          family: 'body',
          weight: 600,
          color: '#fff4d7',
          maxWidth: panel.w - 60,
        });
      });
      y += 66;
    }
    const rank = over.rank;
    let rankText = '正在结算…';
    if (rank === -1) rankText = '无法保存云存档';
    else if (rank === 0) rankText = '未上榜';
    else if (rank > 0) rankText = '云存档第 ' + rank + ' 名';
    drawStyled(ctx, map, rankText, { x: panel.x + 24, y, w: panel.w - 48, h: 22 }, {
      size: 13,
      align: 'center',
      family: 'body',
      weight: 800,
      color: rank > 0 ? '#9ff07d' : '#fff4d7',
      maxWidth: panel.w - 60,
    });
    y += 26;
    if (rank > 0) {
      drawStyled(ctx, map, '选择署名', { x: panel.x + 40, y, w: panel.w - 80, h: 18 }, {
        size: 12,
        align: 'left',
        family: 'body',
        weight: 700,
        color: '#c9f3fc',
      });
      y += 22;
      const chipGap = 8;
      const chipW = (panel.w - 48 - chipGap) / 2;
      const chipH = 38;
      PRESETS.forEach((name, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const rect = { x: panel.x + 24 + col * (chipW + chipGap), y: y + row * (chipH + 8), w: chipW, h: chipH };
        drawButtonSkin(ctx, map, 'name:' + name, rect, name, {
          variant: over.entry.name === name ? 'green' : 'blue',
          size: 13.5,
        });
      });
      y += chipH * 2 + 8 + 10;
      if (over.message) {
        drawStyled(ctx, map, over.message, { x: panel.x + 24, y: y, w: panel.w - 48, h: 20 }, {
          size: 12,
          align: 'center',
          family: 'body',
          weight: 700,
          color: '#9ff07d',
          maxWidth: panel.w - 60,
        });
      }
    }
    const btnW = 240;
    const btnH = 46;
    const bx = panel.x + (panel.w - btnW) / 2;
    const row2Y = panel.y + panel.h - 5 - 24 - btnH;
    const row1Y = row2Y - btnH - 10;
    drawButtonSkin(ctx, map, 'over-again', { x: bx, y: row1Y, w: btnW, h: btnH }, '再玩一次', { variant: 'green', size: 19 });
    const half = (panel.w - 48 - 8) / 2;
    drawButtonSkin(ctx, map, 'over-rank', { x: panel.x + 24, y: row2Y, w: half, h: btnH }, '排行榜', { size: 17 });
    drawButtonSkin(ctx, map, 'over-home', { x: panel.x + 24 + half + 8, y: row2Y, w: half, h: btnH }, '返回首页', { size: 17 });
  };

  return ctrl;
}
