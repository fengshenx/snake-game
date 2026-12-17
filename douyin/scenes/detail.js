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
    let line = '';
    for (const char of para) {
      const next = line + char;
      if (line && ctx.measureText(next).width > maxWidth) {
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
  const [tiles, propsImage, headImage, viperImage, heroImage] = await Promise.all([
    loadImage('./assets/tiles.jpg'),
    loadImage('./assets/props.png'),
    loadImage('./assets/head.png'),
    loadImage('./assets/viper.png'),
    loadImage('./assets/slick.png'),
  ]);
  const propsTexture = imageTexture(propsImage, true);
  const assets = {
    tiles,
    props: propsTexture,
    heads: [imageTexture(headImage), imageTexture(viperImage)],
  };
  const board = createBoard(assets);
  const spellCanvas = document.createElement('canvas');
  spellCanvas.width = spellCanvas.height = 512;
  const spellContext = spellCanvas.getContext('2d');
  const paintSpells = overlay(spellContext, spellCanvas);
  const spellTexture = new T.CanvasTexture(spellCanvas);
  spellTexture.minFilter = T.LinearFilter;
  spellTexture.generateMipmaps = false;
  board.attachOverlay(spellTexture);
  view.setBoard(board);

  let FONT = 'sans-serif';
  const ctrl = { board, assets, heroImage };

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
    boardRect: null,
    innerRect: null,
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

    hudLive() {
      return this.screen === 'playing';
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
      const g = this.game;
      if (this.screen === 'playing' && g) {
        if (g.state === 'playing') {
          g.update(performance.now(), Math.max(0, elapsed) * 1000);
          if (g.state === 'draft') this.enterDraft();
        }
        board.update(g, performance.now());
        if (g.mode === 'rogue') {
          if (paintSpells(g)) spellTexture.needsUpdate = true;
        }
      }
      fx.update(Math.max(0, elapsed) * 1000);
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
          this.innerRect &&
          point.x >= this.innerRect.x &&
          point.x <= this.innerRect.x + this.innerRect.w &&
          point.y >= this.innerRect.y &&
          point.y <= this.innerRect.y + this.innerRect.h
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

  // ---- 绘图基础 ----
  const fontOf = (size, weight = 600) => `${weight} ${size}px ${FONT}`;

  function hit(id, x, y, w, h) {
    ctrl.hits.push({ id, x, y, w, h });
  }

  function drawText(ctx, text, x, y, size, color, opts = {}) {
    ctx.font = fontOf(size, opts.weight || 600);
    ctx.textAlign = opts.align || 'left';
    ctx.textBaseline = 'middle';
    if (opts.stroke) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = opts.strokeWidth || Math.max(2, size * 0.16);
      ctx.strokeStyle = opts.stroke;
      ctx.strokeText(text, x, y, opts.maxWidth || 10000);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, opts.maxWidth || 10000);
  }

  function panel(ctx, x, y, w, h, fill = 'rgba(10, 24, 14, 0.64)', stroke = 'rgba(246, 224, 160, 0.32)', r = 12) {
    roundRect(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawButton(ctx, id, x, y, w, h, label, opts = {}) {
    const pressed = ctrl.pressed?.id === id;
    const r = opts.radius ?? Math.min(14, h * 0.3);
    const primary = opts.primary;
    const danger = opts.danger;
    roundRect(ctx, x, y, w, h, r);
    if (primary) {
      ctx.fillStyle = pressed ? '#c98b1c' : '#f0b52d';
    } else if (danger) {
      ctx.fillStyle = pressed ? '#7f231b' : '#a63227';
    } else {
      ctx.fillStyle = pressed ? 'rgba(92, 60, 26, 0.95)' : 'rgba(62, 39, 18, 0.9)';
    }
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = primary ? '#5d370b' : danger ? '#3f110e' : 'rgba(255, 224, 160, 0.58)';
    ctx.stroke();
    const color = primary ? '#3a2006' : '#fff4d2';
    if (opts.sub) {
      drawText(ctx, label, x + w / 2, y + h * 0.38, Math.min(opts.size || 16, h * 0.36), color, {
        align: 'center',
        weight: 800,
        maxWidth: w - 16,
      });
      drawText(ctx, opts.sub, x + w / 2, y + h * 0.7, Math.max(9, Math.min(11.5, h * 0.24)), primary ? '#5d3a10' : '#d9c9a6', {
        align: 'center',
        weight: 500,
        maxWidth: w - 16,
      });
    } else {
      drawText(ctx, label, x + w / 2, y + h / 2 + 1, Math.min(opts.size || 16, h * 0.42), color, {
        align: 'center',
        weight: 700,
        maxWidth: w - 14,
      });
    }
    if (!opts.disabled) hit(id, x, y, w, h);
  }

  function drawIconButton(ctx, id, x, y, size, kind) {
    const pressed = ctrl.pressed?.id === id;
    roundRect(ctx, x, y, size, size, size * 0.28);
    ctx.fillStyle = pressed ? 'rgba(106, 70, 30, 0.96)' : 'rgba(42, 26, 12, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 226, 157, 0.62)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    const cx = x + size / 2;
    const cy = y + size / 2;
    const r = size * 0.25;
    ctx.save();
    ctx.strokeStyle = '#fff2c8';
    ctx.fillStyle = '#fff2c8';
    ctx.lineWidth = Math.max(2, size * 0.07);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (kind === 'pause') {
      roundRect(ctx, cx - r * 0.62, cy - r, r * 0.48, r * 2, r * 0.16);
      ctx.fill();
      roundRect(ctx, cx + r * 0.14, cy - r, r * 0.48, r * 2, r * 0.16);
      ctx.fill();
    } else if (kind === 'sound' || kind === 'mute') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 1.05, cy - r * 0.38);
      ctx.lineTo(cx - r * 0.48, cy - r * 0.38);
      ctx.lineTo(cx + r * 0.05, cy - r * 0.9);
      ctx.lineTo(cx + r * 0.05, cy + r * 0.9);
      ctx.lineTo(cx - r * 0.48, cy + r * 0.38);
      ctx.lineTo(cx - r * 1.05, cy + r * 0.38);
      ctx.closePath();
      ctx.fill();
      if (kind === 'mute') {
        ctx.beginPath();
        ctx.moveTo(cx + r * 0.38, cy - r * 0.45);
        ctx.lineTo(cx + r * 1.15, cy + r * 0.45);
        ctx.moveTo(cx + r * 1.15, cy - r * 0.45);
        ctx.lineTo(cx + r * 0.38, cy + r * 0.45);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx + r * 0.18, cy, r * 0.62, -0.9, 0.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + r * 0.18, cy, r * 1.12, -0.82, 0.82);
        ctx.stroke();
      }
    } else if (kind === 'help') {
      drawText(ctx, '?', cx, cy + 1, size * 0.56, '#fff2c8', { align: 'center', weight: 900 });
    }
    ctx.restore();
    hit(id, x, y, size, size);
  }

  function drawHeart(ctx, cx, cy, r, color, filled) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy + r * 0.82);
    ctx.bezierCurveTo(cx - r * 1.45, cy - r * 0.05, cx - r * 0.74, cy - r * 1.05, cx, cy - r * 0.3);
    ctx.bezierCurveTo(cx + r * 0.74, cy - r * 1.05, cx + r * 1.45, cy - r * 0.05, cx, cy + r * 0.82);
    ctx.closePath();
    if (filled) {
      ctx.fillStyle = color || '#ff4457';
      ctx.fill();
      ctx.strokeStyle = '#5c1220';
      ctx.lineWidth = Math.max(1, r * 0.18);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255, 208, 208, 0.45)';
      ctx.lineWidth = Math.max(1.2, r * 0.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function medal(ctx, cx, cy, r, color, glyph) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20, 14, 8, 0.82)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.stroke();
    drawText(ctx, glyph, cx, cy + 1, r * 1.05, color, { align: 'center', weight: 900 });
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
        const radius = cell * (0.6 + t * p.size * 1.5);
        ctx.beginPath();
        ctx.arc(px(p.x), py(p.y), radius, 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.lineWidth = Math.max(2, cell * 0.18);
        ctx.stroke();
      } else if (p.kind === 'burst') {
        ctx.globalAlpha = Math.max(0, 1 - t);
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 + 0.12;
          const r = cell * (0.5 + t * (1.3 + (i % 3) * 0.35));
          ctx.beginPath();
          ctx.arc(px(p.x) + Math.cos(a) * r, py(p.y) + Math.sin(a) * r + t * t * cell * 0.8, Math.max(1.5, cell * 0.13 * (1 - t)), 0, Math.PI * 2);
          ctx.fillStyle = p.colors[i % p.colors.length];
          ctx.fill();
        }
      } else if (p.kind === 'smash') {
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = '#fff2b0';
        ctx.lineWidth = Math.max(2, cell * 0.2);
        ctx.beginPath();
        ctx.moveTo(px(p.x) - cell * 0.5, py(p.y) + cell * 0.3);
        ctx.lineTo(px(p.x) + cell * 0.5, py(p.y) - cell * 0.5);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    for (const p of fx.particles) {
      if (p.kind !== 'text' || p.delay > 0) continue;
      const t = Math.min(1, p.age / p.life);
      const size = Math.max(10, cell * (p.score ? 1.15 : 0.86));
      ctx.globalAlpha = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;
      const rise = (p.y < 5 ? 1 : -1) * t * cell * 1.75;
      const x = px(p.x);
      const y = py(p.y) + rise;
      ctx.font = fontOf(size, 900);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2, size * 0.2);
      ctx.strokeStyle = '#351906';
      ctx.strokeText(p.text, x, y, rect.w * 0.8);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, x, y, rect.w * 0.8);
      if (p.detail) {
        ctx.font = fontOf(size * 0.58, 700);
        ctx.lineWidth = Math.max(2, size * 0.14);
        ctx.strokeText(p.detail, x, y + size * 0.85, rect.w * 0.8);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(p.detail, x, y + size * 0.85, rect.w * 0.8);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawEffects(ctx, x, y, w, h, g) {
    const gap = Math.max(4, w * 0.012);
    const slotW = (w - gap * 4) / 5;
    EFFECT_TYPES.forEach(([type, label, seconds], i) => {
      const sx = x + i * (slotW + gap);
      const equipped = type === 'magnet' || type === 'axe' ? g.equips.includes(type) : false;
      const amount = g.effects[type] ?? (equipped ? 1 : 0);
      let status = '未获得';
      if (type === 'slow' || type === 'double') {
        status = amount > 0 ? Math.ceil(amount) + 's' : '未获得';
      } else if (type === 'axe') {
        if (equipped) status = g.mode === 'rogue' && g.charges != null ? '剩 ' + g.charges : '已装备';
      } else if (type === 'magnet') {
        status = equipped ? '已装备' : '未获得';
      } else if (type === 'shield') {
        status = amount > 0 ? (amount > 1 ? '×' + amount : '已装备') : '未获得';
      }
      const active = type === 'axe' ? equipped : amount > 0;
      panel(ctx, sx, y, slotW, h, active ? 'rgba(42, 84, 40, 0.86)' : 'rgba(24, 21, 14, 0.62)', active ? 'rgba(255, 226, 126, 0.82)' : 'rgba(226, 211, 172, 0.24)', 9);
      drawText(ctx, label, sx + slotW / 2, y + h * 0.36, Math.max(9.5, Math.min(12.5, slotW * 0.22)), active ? '#fff5c8' : '#c4bca4', {
        align: 'center',
        weight: 700,
        maxWidth: slotW - 4,
      });
      drawText(ctx, status, sx + slotW / 2, y + h * 0.72, Math.max(8.5, Math.min(10, slotW * 0.18)), active ? '#ffe27a' : '#8d8671', {
        align: 'center',
        weight: 600,
        maxWidth: slotW - 4,
      });
    });
  }

  // ---- 各页面 ----
  ctrl.scale = 1;

  ctrl.drawHome = function drawHome(ctx, layout) {
    const { box, width, height } = layout;
    const s = (ctrl.scale = Math.max(0.78, Math.min(width / 390, height / 844)));
    const cx = (box.left + box.right) / 2;
    const innerW = box.right - box.left - 12 * s;
    let y = box.top + 6 * s;

    // 顶部功能按钮
    const iconSize = Math.max(46, 44 * s);
    drawIconButton(ctx, 'sound', box.right - iconSize, y, iconSize, isMuted() ? 'mute' : 'sound');
    drawIconButton(ctx, 'help', box.right - iconSize * 2 - 8 * s, y, iconSize, 'help');

    y += iconSize + 12 * s;
    drawText(ctx, '贪吃蛇', cx, y + 26 * s, 46 * s, '#ffd94e', {
      align: 'center',
      weight: 900,
      stroke: '#32160a',
      strokeWidth: 8 * s,
    });
    y += 60 * s;
    const ribbonW = 148 * s;
    roundRect(ctx, cx - ribbonW / 2, y, ribbonW, 28 * s, 8 * s);
    ctx.fillStyle = '#7c4a22';
    ctx.fill();
    ctx.strokeStyle = '#f2d082';
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    drawText(ctx, '丛 林 神 庙', cx, y + 14 * s, 17 * s, '#fff3c9', { align: 'center', weight: 700 });
    y += 42 * s;

    const heroSize = Math.min(innerW * 0.72, (box.bottom - box.top) * 0.28, 220 * s);
    if (ctrl.heroImage) {
      ctx.drawImage(ctrl.heroImage, cx - heroSize / 2, y, heroSize, heroSize);
    } else {
      panel(ctx, cx - heroSize / 2, y, heroSize, heroSize, 'rgba(255,255,255,0.1)');
    }
    y += heroSize + 12 * s;

    const bestClassic = bestOf('classic');
    const bestRogue = bestOf('rogue');
    panel(ctx, box.left + 6 * s, y, innerW, 40 * s, 'rgba(12, 24, 14, 0.62)');
    drawText(ctx, `经典最高 ${formatNumber(bestClassic)}　无尽最高 ${formatNumber(bestRogue)}`, cx, y + 20 * s, 12.5 * s, '#f6e6b8', {
      align: 'center',
      weight: 600,
      maxWidth: innerW - 14 * s,
    });
    y += 52 * s;

    const btnW = Math.min(innerW, 300 * s);
    const btnX = cx - btnW / 2;
    const btnH = 62 * s;
    drawButton(ctx, 'home-classic', btnX, y, btnW, btnH, '经典模式', {
      primary: true,
      size: 21 * s,
      sub: '街机规则 · 穿墙 · 挑战最高分',
      radius: 15 * s,
    });
    y += btnH + 12 * s;
    drawButton(ctx, 'home-endless', btnX, y, btnW, btnH, '无尽模式', {
      size: 21 * s,
      sub: '四系流派 · 强化融合 · 神庙审判',
      radius: 15 * s,
    });
    y += btnH + 12 * s;
    const smallH = 48 * s;
    const gap = 10 * s;
    const halfW = (btnW - gap) / 2;
    drawButton(ctx, 'home-rank', btnX, y, halfW, smallH, '排行榜', { size: 15 * s, radius: 12 * s });
    drawButton(ctx, 'home-help', btnX + halfW + gap, y, halfW, smallH, '玩法说明', { size: 15 * s, radius: 12 * s });

    const bottomY = Math.min(y + smallH + 10 * s, box.bottom - 16 * s);
    drawText(ctx, state.feedTaps ? `已喂食 ${state.feedTaps} 口` : '滑动棋盘转向 · 拾取道具 · 挑战最高分', cx, bottomY, 11.5 * s, 'rgba(245, 238, 206, 0.8)', {
      align: 'center',
      maxWidth: innerW,
    });
  };

  ctrl.drawCore = function drawCore(ctx, layout) {
    const { box, width, height } = layout;
    const s = (ctrl.scale = Math.max(0.78, Math.min(width / 390, height / 844)));
    const cx = (box.left + box.right) / 2;
    const innerW = box.right - box.left - 12 * s;
    const backSize = Math.max(46, 44 * s);
    drawButton(ctx, 'core-back', box.left + 6 * s, box.top + 6 * s, 86 * s, backSize, '返回', { size: 14 * s, radius: 12 * s });
    drawText(ctx, '选择初始流派', cx, box.top + 34 * s, 25 * s, '#ffe58a', {
      align: 'center',
      weight: 900,
      stroke: '#2f1a0b',
      strokeWidth: 5 * s,
    });
    drawText(ctx, '首选流派决定狂热技能，升级后可以融合其他流派', cx, box.top + 62 * s, 11.5 * s, '#e7dab7', {
      align: 'center',
      maxWidth: innerW,
    });
    const startY = box.top + 82 * s;
    const gap = 8 * s;
    const cardH = Math.max(88 * s, (box.bottom - startY - gap * 3 - 8 * s) / 4);
    starters.forEach((c, i) => {
      const y = startY + i * (cardH + gap);
      const color = schools[c.id].color;
      const pressed = ctrl.pressed?.id === 'core:' + c.id;
      roundRect(ctx, box.left + 8 * s, y, innerW, cardH, 14 * s);
      ctx.fillStyle = pressed ? 'rgba(56, 48, 26, 0.95)' : 'rgba(15, 29, 19, 0.82)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2 * s;
      ctx.stroke();
      const mr = Math.min(26 * s, cardH * 0.28);
      medal(ctx, box.left + 8 * s + 34 * s, y + cardH * 0.46, mr, color, SCHOOL_CHAR[c.id]);
      const tx = box.left + 8 * s + 72 * s;
      drawText(ctx, `${schools[c.id].name}系 · ${c.name}`, tx, y + 20 * s, 16 * s, color, {
        weight: 800,
        maxWidth: innerW - 86 * s,
      });
      ctx.font = fontOf(11.5 * s, 500);
      const lines = wrapText(ctx, c.desc, innerW - 80 * s).slice(0, 2);
      lines.forEach((line, li) => drawText(ctx, line, tx, y + 40 * s + li * 15 * s, 11.5 * s, '#f0e8cc', { weight: 500, maxWidth: innerW - 80 * s }));
      const footer = `狂热：${schools[c.id].fury} · ${c.upgrade}`;
      drawText(ctx, footer, tx, y + cardH - 14 * s, 10 * s, 'rgba(255, 242, 200, 0.72)', {
        weight: 500,
        maxWidth: innerW - 86 * s,
      });
      hit('core:' + c.id, box.left + 8 * s, y, innerW, cardH);
    });
  };

  ctrl.drawPlaying = function drawPlaying(ctx, layout) {
    const g = ctrl.game;
    if (!g) return;
    const { box, width, height } = layout;
    const s = (ctrl.scale = Math.max(0.78, Math.min(width / 390, height / 844)));
    const rogue = g.mode === 'rogue';
    const pad = 5 * s;
    const innerW = box.right - box.left - pad * 2;
    const topH = 48 * s;
    const statsH = rogue ? 46 * s : 52 * s;
    const skillsH = rogue ? 46 * s : 0;
    const bottomH = rogue ? 156 * s : 68 * s;
    const gap = 6 * s;
    const gapCount = rogue ? 4 : 3;
    const totalFixed = topH + statsH + skillsH + bottomH + gap * gapCount;
    const avail = box.bottom - box.top - totalFixed - 4 * s;
    const boardSize = Math.max(120 * s, Math.min(innerW, avail));
    const totalH = totalFixed + boardSize;
    let y = box.top + Math.max(0, (box.bottom - box.top - totalH) / 2);

    // 顶部栏：场景名、时间与功能按钮
    panel(ctx, box.left + pad, y, innerW, topH, 'rgba(9, 23, 14, 0.66)', 'rgba(246, 224, 160, 0.25)', 12 * s);
    const title = rogue ? '无尽神庙' : '丛林神庙';
    drawText(ctx, title, box.left + pad + 12 * s, y + topH / 2, 16 * s, '#ffdf7e', { weight: 900 });
    if (rogue) {
      drawText(ctx, '时间 ' + clockText(g.elapsed), box.left + pad + 92 * s, y + topH / 2, 12 * s, '#f1e5c2', { weight: 600 });
    } else {
      drawText(ctx, '滑动棋盘转向', box.left + pad + 86 * s, y + topH / 2, 10.5 * s, 'rgba(241, 229, 194, 0.72)', { weight: 500 });
    }
    const iconSize = Math.max(42, Math.min(topH - 4 * s, 44 * s));
    const iconY = y + (topH - iconSize) / 2;
    const iconGap = 5 * s;
    drawIconButton(ctx, 'help', box.right - pad - iconSize, iconY, iconSize, 'help');
    drawIconButton(ctx, 'pause', box.right - pad - iconSize * 2 - iconGap, iconY, iconSize, 'pause');
    drawIconButton(ctx, 'sound', box.right - pad - iconSize * 3 - iconGap * 2, iconY, iconSize, isMuted() ? 'mute' : 'sound');
    y += topH + gap;

    // 数据栏
    panel(ctx, box.left + pad, y, innerW, statsH, 'rgba(9, 23, 14, 0.66)', 'rgba(246, 224, 160, 0.25)', 12 * s);
    if (rogue) {
      const scoreX = box.left + pad + 12 * s;
      drawText(ctx, formatNumber(g.score), scoreX, y + statsH * 0.38, 23 * s, '#ffe27a', { weight: 900 });
      const scoreW = ctx.measureText(formatNumber(g.score)).width;
      drawText(ctx, '分', scoreX + scoreW + 4 * s, y + statsH * 0.44, 10 * s, '#e8d9ae', { weight: 600 });
      const lvX = scoreX + scoreW + 22 * s;
      drawText(ctx, 'Lv.' + String(g.level).padStart(2, '0'), lvX, y + statsH * 0.38, 13 * s, '#b7f08b', { weight: 800 });
      const progress = Math.min(g.need, Math.floor(g.xp));
      const barX = lvX + 44 * s;
      const barW = Math.max(44 * s, innerW - (barX - (box.left + pad)) - 92 * s);
      const barY = y + statsH * 0.38 - 5 * s;
      roundRect(ctx, barX, barY, barW, 10 * s, 5 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
      roundRect(ctx, barX, barY, Math.max(4, barW * (progress / g.need)), 10 * s, 5 * s);
      ctx.fillStyle = '#8ee05b';
      ctx.fill();
      drawText(ctx, progress + '/' + g.need, barX + barW / 2, y + statsH * 0.72, 9.5 * s, '#e9deb9', { align: 'center', weight: 600 });
      const maxHearts = g.life.max;
      const heartR = 7 * s;
      const heartsRight = box.right - pad - 12 * s;
      for (let i = 0; i < maxHearts; i++) {
        const hx = heartsRight - (maxHearts - 1 - i) * (heartR * 2.5);
        drawHeart(ctx, hx, y + statsH * 0.38, heartR, '#ff4758', i < g.life.hp);
      }
      const l = g.life;
      const status = l.soul
        ? '蛇魂 ' + l.goal + '杀/' + l.soul.toFixed(1) + 's'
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
                    ? '回血 ' + Math.ceil(l.recoveryLeft) + 's'
                    : '生命 ' + l.hp + '/' + l.max;
      drawText(ctx, status, heartsRight, y + statsH * 0.72, 8.8 * s, '#f1e6c4', { align: 'right', weight: 600, maxWidth: 110 * s });
    } else {
      const scoreX = box.left + pad + 12 * s;
      drawText(ctx, formatNumber(g.score), scoreX, y + statsH * 0.36, 26 * s, '#ffe27a', { weight: 900 });
      const scoreW = ctx.measureText(formatNumber(g.score)).width;
      drawText(ctx, '分', scoreX + scoreW + 4 * s, y + statsH * 0.45, 11 * s, '#e8d9ae', { weight: 600 });
      const lvX = scoreX + scoreW + 22 * s;
      drawText(ctx, 'Lv.' + String(g.level).padStart(2, '0'), lvX, y + statsH * 0.36, 14 * s, '#b7f08b', { weight: 800 });
      drawText(ctx, '最高 ' + formatNumber(g.best), box.right - pad - 12 * s, y + statsH * 0.36, 11.5 * s, '#f1e5c2', { align: 'right', weight: 600 });
      const progress = g.eaten % SPEEDUP_EVERY;
      const barX = box.left + pad + 12 * s;
      const barW = innerW * 0.48;
      const barY = y + statsH * 0.72;
      roundRect(ctx, barX, barY - 4 * s, barW, 8 * s, 4 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
      roundRect(ctx, barX, barY - 4 * s, Math.max(3, barW * (progress / SPEEDUP_EVERY)), 8 * s, 4 * s);
      ctx.fillStyle = '#ffca4c';
      ctx.fill();
      drawText(ctx, progress + '/' + SPEEDUP_EVERY, barX + barW + 6 * s, barY, 9.5 * s, '#e8d9ae', { weight: 600 });
      if (g.combo > 1) {
        drawText(ctx, '连击 ×' + g.combo, box.right - pad - 12 * s, y + statsH * 0.72, 12 * s, '#ffb84a', { align: 'right', weight: 800 });
      }
    }
    y += statsH + gap;

    if (rogue) {
      panel(ctx, box.left + pad, y, innerW, skillsH, 'rgba(9, 23, 14, 0.62)', 'rgba(246, 224, 160, 0.22)', 11 * s);
      const owned = slots(g.ranks);
      const fusionCount = Object.keys(g.ranks).filter((id) => cards[id].pair).length;
      const labelW = 34 * s;
      const fusionW = 42 * s;
      const slotW = (innerW - labelW - fusionW - 12 * s - 5 * 4 * s) / 6;
      drawText(ctx, '技能', box.left + pad + 8 * s, y + skillsH / 2, 10.5 * s, '#f2dfa8', { weight: 800 });
      for (let i = 0; i < 6; i++) {
        const id = owned[i];
        const sx = box.left + pad + labelW + 4 * s + i * (slotW + 4 * s);
        const sy = y + 7 * s;
        const sh = skillsH - 14 * s;
        roundRect(ctx, sx, sy, slotW, sh, 7 * s);
        ctx.fillStyle = id ? 'rgba(38, 58, 28, 0.86)' : 'rgba(240, 232, 200, 0.1)';
        ctx.fill();
        ctx.strokeStyle = id ? cardColor(cards[id]) : 'rgba(240, 228, 190, 0.28)';
        ctx.lineWidth = 1.4 * s;
        ctx.stroke();
        if (id) {
          const c = cards[id];
          const name = c.name.slice(0, 4);
          drawText(ctx, name, sx + slotW / 2, sy + sh * 0.38, Math.min(10, slotW * 0.2), cardColor(c), {
            align: 'center',
            weight: 700,
            maxWidth: slotW - 3,
          });
          drawText(ctx, 'Lv' + g.ranks[id], sx + slotW / 2, sy + sh * 0.76, Math.min(8.5, slotW * 0.17), '#f4e7bf', {
            align: 'center',
            weight: 600,
          });
        } else {
          drawText(ctx, '＋', sx + slotW / 2, sy + sh / 2, 13 * s, 'rgba(240, 228, 190, 0.5)', { align: 'center', weight: 600 });
        }
      }
      drawText(ctx, '融合×' + fusionCount, box.right - pad - 6 * s, y + skillsH / 2, 9.5 * s, '#f4df9d', { align: 'right', weight: 700 });
      hit('skills', box.left + pad, y, innerW, skillsH);
      // 技能条右下角的辅助提示不单独占用触摸热区。
      y += skillsH + gap;
    }

    // 棋盘区域
    const boardX = (box.left + box.right) / 2 - boardSize / 2;
    ctrl.boardRect = { x: boardX, y, w: boardSize, h: boardSize };
    const inset = boardSize / (COLS + 2);
    ctrl.innerRect = {
      x: boardX + inset,
      y: y + inset,
      w: boardSize - inset * 2,
      h: boardSize - inset * 2,
    };
    y += boardSize + gap;

    if (rogue) {
      const rowGap = 6 * s;
      const row1H = 48 * s;
      const row2H = 44 * s;
      const row3H = 52 * s;

      // 遭遇/审判提示 + 狂热按钮
      const encW = innerW * 0.62;
      panel(ctx, box.left + pad, y, encW, row1H, 'rgba(9, 23, 14, 0.72)', 'rgba(246, 224, 160, 0.28)', 10 * s);
      const lines = ctrl.encounterLines(g);
      drawText(ctx, lines[0], box.left + pad + 9 * s, y + row1H * 0.34, Math.min(11.5, row1H * 0.25), '#ffe8a4', {
        weight: 800,
        maxWidth: encW - 16 * s,
      });
      drawText(ctx, lines[1], box.left + pad + 9 * s, y + row1H * 0.72, Math.min(10, row1H * 0.21), '#ede2bd', {
        weight: 500,
        maxWidth: encW - 16 * s,
      });
      const rageX = box.left + pad + encW + 6 * s;
      const rageW = innerW - encW - 6 * s;
      const school = schools[g.core] || { color: '#8ee05b', fury: '狂热' };
      const percent = Math.floor(g.frenzy ? (g.frenzy.left / g.frenzy.duration) * 100 : g.energy);
      const pressed = ctrl.pressed?.id === 'rage';
      roundRect(ctx, rageX, y, rageW, row1H, 10 * s);
      ctx.fillStyle = pressed ? 'rgba(52, 40, 22, 0.96)' : 'rgba(38, 35, 22, 0.92)';
      ctx.fill();
      ctx.strokeStyle = g.energy >= 100 || g.frenzy ? school.color : 'rgba(255, 224, 160, 0.46)';
      ctx.lineWidth = 2 * s;
      ctx.stroke();
      const barW = rageW - 16 * s;
      roundRect(ctx, rageX + 8 * s, y + row1H - 11 * s, barW, 5 * s, 2.5 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
      roundRect(ctx, rageX + 8 * s, y + row1H - 11 * s, Math.max(2, barW * (percent / 100)), 5 * s, 2.5 * s);
      ctx.fillStyle = school.color;
      ctx.fill();
      drawText(
        ctx,
        g.frenzy ? school.fury + ' ' + g.frenzy.left.toFixed(1) + 's' : g.energy >= 100 ? '释放狂热' : '狂热 ' + percent + '%',
        rageX + rageW / 2,
        y + row1H * 0.42,
        Math.min(11.5, rageW * 0.18),
        '#fff4ce',
        { align: 'center', weight: 800, maxWidth: rageW - 10 * s },
      );
      hit('rage', rageX, y, rageW, row1H);
      y += row1H + rowGap;

      // 神器槽 Q / E
      const slotGap = 6 * s;
      const slotW = (innerW - slotGap) / 2;
      for (let i = 0; i < 2; i++) {
        const id = g.life.bag[i];
        const sx = box.left + pad + i * (slotW + slotGap);
        const pressedSlot = ctrl.pressed?.id === 'relic' + i;
        panel(ctx, sx, y, slotW, row2H, pressedSlot ? 'rgba(70, 56, 28, 0.92)' : 'rgba(9, 23, 14, 0.72)', id ? '#ffd66a' : 'rgba(246, 224, 160, 0.22)', 10 * s);
        drawText(ctx, i ? 'E' : 'Q', sx + 14 * s, y + row2H / 2, 11 * s, '#ffd66a', { weight: 800 });
        drawText(ctx, id ? relics[id][0] : '神器', sx + 32 * s, y + row2H / 2, Math.min(11.5, row2H * 0.3), id ? '#fff0c2' : '#8d8671', {
          weight: 700,
          maxWidth: slotW - 40 * s,
        });
        if (id) hit('relic' + i, sx, y, slotW, row2H);
      }
      y += row2H + rowGap;

      drawEffects(ctx, box.left + pad, y, innerW, row3H, g);
    } else {
      drawEffects(ctx, box.left + pad, y, innerW, bottomH, g);
    }

    // 无尽模式其余特效与提示
    drawFx(ctx, ctrl.innerRect);
    if (g.noticeT > 0 && g.notice) {
      const bw = Math.min(innerW - 18 * s, 280 * s);
      const bx = (box.left + box.right) / 2 - bw / 2;
      const by = ctrl.boardRect.y + 12 * s;
      ctx.font = fontOf(11.5 * s, 600);
      const noticeLines = wrapText(ctx, g.notice, bw - 18 * s).slice(0, 2);
      const bh = 12 * s + noticeLines.length * 16 * s;
      panel(ctx, bx, by, bw, bh, 'rgba(10, 18, 8, 0.84)', 'rgba(255, 221, 128, 0.65)', 10 * s);
      noticeLines.forEach((line, i) => {
        drawText(ctx, line, bx + bw / 2, by + 14 * s + i * 16 * s, 11.5 * s, '#fff1bd', { align: 'center', weight: 600, maxWidth: bw - 16 * s });
      });
    }
  };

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

  function darkScreen(ctx, width, height) {
    ctx.fillStyle = 'rgba(6, 14, 9, 0.82)';
    ctx.fillRect(0, 0, width, height);
  }

  ctrl.drawPaused = function drawPaused(ctx, layout) {
    const { box, width, height } = layout;
    const s = (ctrl.scale = Math.max(0.78, Math.min(width / 390, height / 844)));
    darkScreen(ctx, width, height);
    const cx = (box.left + box.right) / 2;
    const title = ctrl.game?.life ? '游戏暂停 · ' + clockText(ctrl.game.elapsed) : '游戏暂停';
    drawText(ctx, title, cx, box.top + 54 * s, 26 * s, '#ffe58a', { align: 'center', weight: 900, stroke: '#2f1a0b', strokeWidth: 5 * s });
    drawText(ctx, ctrl.game?.mode === 'rogue' ? '无尽神庙' : '丛林神庙', cx, box.top + 88 * s, 13 * s, '#e4d7b5', { align: 'center', weight: 600 });
    const btnW = Math.min(box.right - box.left - 32 * s, 260 * s);
    const btnX = cx - btnW / 2;
    const btnH = 54 * s;
    const gap = 12 * s;
    let y = box.top + Math.max(140 * s, (box.bottom - box.top) * 0.34);
    drawButton(ctx, 'paused-resume', btnX, y, btnW, btnH, '继续游戏', { primary: true, size: 19 * s });
    y += btnH + gap;
    drawButton(ctx, 'paused-restart', btnX, y, btnW, btnH, '重新开始', { size: 17 * s });
    y += btnH + gap;
    drawButton(ctx, 'paused-home', btnX, y, btnW, btnH, '返回首页', { size: 17 * s });
  };

  ctrl.drawDraftPause = function drawDraftPause(ctx, layout) {
    const { box, width, height } = layout;
    const s = (ctrl.scale = Math.max(0.78, Math.min(width / 390, height / 844)));
    darkScreen(ctx, width, height);
    const cx = (box.left + box.right) / 2;
    drawText(ctx, '游戏暂停 · ' + clockText(ctrl.game?.elapsed || 0), cx, box.top + 54 * s, 23 * s, '#ffe58a', { align: 'center', weight: 900, stroke: '#2f1a0b', strokeWidth: 5 * s });
    const btnW = Math.min(box.right - box.left - 32 * s, 260 * s);
    const btnX = cx - btnW / 2;
    const btnH = 54 * s;
    let y = box.top + Math.max(140 * s, (box.bottom - box.top) * 0.36);
    drawButton(ctx, 'draftPause-resume', btnX, y, btnW, btnH, '继续选卡', { primary: true, size: 19 * s });
    y += btnH + 12 * s;
    drawButton(ctx, 'draftPause-home', btnX, y, btnW, btnH, '返回首页', { size: 17 * s });
  };

  ctrl.drawDraft = function drawDraft(ctx, layout) {
    const g = ctrl.game;
    if (!g) return;
    const { box, width, height } = layout;
    const s = (ctrl.scale = Math.max(0.78, Math.min(width / 390, height / 844)));
    darkScreen(ctx, width, height);
    const cx = (box.left + box.right) / 2;
    const pad = 8 * s;
    const innerW = box.right - box.left - pad * 2;
    let y = box.top + 4 * s;
    const title = g.gift ? '蛇神的祝福' : '选择强化';
    drawText(ctx, title, box.left + pad, y + 20 * s, 25 * s, '#ffe58a', { weight: 900, stroke: '#2f1a0b', strokeWidth: 5 * s });
    const pauseSize = Math.max(46, 44 * s);
    drawIconButton(ctx, 'draft-pause', box.right - pad - pauseSize, y, pauseSize, 'pause');
    drawText(
      ctx,
      g.gift ? '任选一项，本局永久生效' : `Lv.${g.level}　技能槽 ${slots(g.ranks).length}/6　融合不占槽位`,
      box.left + pad,
      y + 47 * s,
      11.5 * s,
      '#e8dcb9',
      { weight: 500, maxWidth: innerW - pauseSize - 6 * s },
    );
    y += 62 * s;

    const dice = g.life.bag.indexOf('dice');
    const reroll = dice >= 0 && !g.gift;
    const bottomH = reroll ? 46 * s + 8 * s : 0;
    const gap = 8 * s;
    const entries = (g.options || []).slice(0, 3);
    const avail = box.bottom - y - bottomH - 4 * s;
    const cardH = Math.max(96 * s, (avail - gap * Math.max(0, entries.length - 1)) / Math.max(1, entries.length));
    entries.forEach((card, i) => {
      const cy = y + i * (cardH + gap);
      const color = cardColor(card);
      const pressed = ctrl.pressed?.id === 'card:' + card.id;
      roundRect(ctx, box.left + pad, cy, innerW, cardH, 14 * s);
      ctx.fillStyle = pressed ? 'rgba(60, 48, 24, 0.96)' : 'rgba(15, 29, 19, 0.88)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2 * s;
      ctx.stroke();
      const mr = Math.min(25 * s, cardH * 0.23);
      medal(ctx, box.left + pad + 30 * s, cy + cardH * 0.34, mr, color, cardBadge(card));
      const tx = box.left + pad + 64 * s;
      const n = g.ranks[card.id] || 0;
      const sub = card.pair
        ? card.pair.map((id) => schools[id].name).join(' × ')
        : card.gift
          ? '祝福'
          : card.life
            ? '生存'
            : (schools[card.school]?.name || '通用') + ' · ' + ['普通', '稀有', '史诗', '传说'][card.tier];
      drawText(ctx, sub, tx, cy + 17 * s, 10 * s, color, { weight: 700, maxWidth: innerW - 78 * s });
      drawText(ctx, card.name, tx, cy + 37 * s, 17 * s, '#fff4cf', { weight: 800, maxWidth: innerW - 78 * s });
      ctx.font = fontOf(11.5 * s, 500);
      const descLines = wrapText(ctx, describe(card, g.ranks), innerW - 78 * s).slice(0, 2);
      descLines.forEach((line, li) => {
        drawText(ctx, line, tx, cy + 58 * s + li * 15 * s, 11.5 * s, '#efe6c9', { weight: 500, maxWidth: innerW - 78 * s });
      });
      const extra = card.gift
        ? '传说祝福 · 不占槽位'
        : card.pair
          ? '融合 · 不占槽位'
          : n
            ? '升级至 Lv.' + (n + 1)
            : '新技能';
      drawText(ctx, extra, box.left + pad + 18 * s, cy + cardH - 15 * s, 10.5 * s, '#ffe493', { weight: 700, maxWidth: innerW - 34 * s });
      hit('card:' + card.id, box.left + pad, cy, innerW, cardH);
    });
    if (reroll) {
      const by = box.bottom - 46 * s - 4 * s;
      drawButton(ctx, 'draft-reroll', box.left + pad, by, innerW, 44 * s, '命运骰子 · 重抽一次', { size: 14 * s, radius: 11 * s });
    }
  };

  ctrl.drawHelp = function drawHelp(ctx, layout) {
    const { box, width, height } = layout;
    const s = (ctrl.scale = Math.max(0.78, Math.min(width / 390, height / 844)));
    darkScreen(ctx, width, height);
    const pad = 8 * s;
    const innerW = box.right - box.left - pad * 2;
    const title = ctrl.helpReturn === 'playing' && ctrl.game?.mode === 'rogue' ? '无尽模式' : '玩法说明';
    drawText(ctx, title, box.left + pad, box.top + 26 * s, 24 * s, '#ffe58a', { weight: 900, stroke: '#2f1a0b', strokeWidth: 5 * s });
    drawText(ctx, `${ctrl.helpPage + 1} / ${ctrl.helpPages.length}`, box.right - pad, box.top + 26 * s, 12 * s, '#e8dcb9', { align: 'right', weight: 600 });
    const top = box.top + 52 * s;
    const bottom = box.bottom - 58 * s;
    const bodyW = innerW;
    const paragraphs = ctrl.helpPages[ctrl.helpPage] || [];
    ctx.font = fontOf(12.5 * s, 600);
    let y = top + 4 * s;
    const lineH = 19 * s;
    for (const paragraph of paragraphs) {
      const lines = wrapText(ctx, paragraph, bodyW - 10 * s);
      for (const line of lines) {
        if (y > bottom) break;
        if (line) drawText(ctx, line, box.left + pad + 4 * s, y, 12.5 * s, '#f3ecd5', { weight: 500, maxWidth: bodyW - 8 * s });
        y += lineH;
      }
      y += 8 * s;
      if (y > bottom) break;
    }
    const btnH = 46 * s;
    const gap = 8 * s;
    const btnY = box.bottom - btnH - 5 * s;
    const navW = (innerW - gap * 2) / 3;
    drawButton(ctx, 'help-prev', box.left + pad, btnY, navW, btnH, '上一页', { size: 14 * s, disabled: ctrl.helpPage <= 0 });
    drawButton(ctx, 'help-next', box.left + pad + navW + gap, btnY, navW, btnH, '下一页', { size: 14 * s, disabled: ctrl.helpPage >= ctrl.helpPages.length - 1 });
    drawButton(ctx, 'help-back', box.left + pad + (navW + gap) * 2, btnY, navW, btnH, '返回', { primary: true, size: 14 * s });
  };

  ctrl.drawRanking = function drawRanking(ctx, layout) {
    const { box, width, height } = layout;
    const s = (ctrl.scale = Math.max(0.78, Math.min(width / 390, height / 844)));
    darkScreen(ctx, width, height);
    const pad = 8 * s;
    const innerW = box.right - box.left - pad * 2;
    const mode = ctrl.rankingMode;
    const title = (mode === 'classic' ? '经典' : '无尽') + '排行榜';
    drawText(ctx, title, box.left + pad, box.top + 26 * s, 24 * s, '#ffe58a', { weight: 900, stroke: '#2f1a0b', strokeWidth: 5 * s });
    const entries = scoresFor(mode).slice(0, 9);
    const top = box.top + 58 * s;
    const listBottom = box.bottom - 112 * s;
    if (!entries.length) {
      drawText(ctx, '还没有成绩，来当第一名吧！', (box.left + box.right) / 2, box.top + 180 * s, 15 * s, '#f0e5c5', { align: 'center', weight: 600 });
    } else {
      const rowH = Math.min(48 * s, (listBottom - top) / Math.max(1, entries.length));
      entries.forEach((entry, i) => {
        const y = top + i * rowH;
        panel(ctx, box.left + pad, y, innerW, rowH - 6 * s, i < 3 ? 'rgba(67, 55, 24, 0.72)' : 'rgba(15, 29, 19, 0.62)', i < 3 ? 'rgba(255, 214, 106, 0.5)' : 'rgba(255, 224, 160, 0.16)', 9 * s);
        drawText(ctx, String(i + 1), box.left + pad + 22 * s, y + (rowH - 6 * s) / 2, 14 * s, i < 3 ? '#ffd66a' : '#d8ccc0', { align: 'center', weight: 800 });
        drawText(ctx, entry.name, box.left + pad + 44 * s, y + (rowH - 6 * s) / 2, Math.min(13 * s, rowH * 0.34), '#fff4d2', { weight: 600, maxWidth: innerW - 180 * s });
        drawText(ctx, 'Lv.' + entry.level, box.right - pad - 84 * s, y + (rowH - 6 * s) / 2, 10.5 * s, '#d7e7b0', { align: 'right', weight: 600 });
        drawText(ctx, formatNumber(entry.score) + ' 分', box.right - pad - 12 * s, y + (rowH - 6 * s) / 2, 13 * s, '#ffe27a', { align: 'right', weight: 800 });
      });
    }
    const btnH = 46 * s;
    const gap = 8 * s;
    const btnY = box.bottom - btnH - 5 * s;
    const half = (innerW - gap) / 2;
    drawButton(ctx, 'rank-toggle', box.left + pad, btnY, half, btnH, mode === 'classic' ? '看无尽排行榜' : '看经典排行榜', { size: 13.5 * s });
    drawButton(ctx, 'rank-back', box.left + pad + half + gap, btnY, half, btnH, '返回', { primary: true, size: 14 * s });
  };

  ctrl.drawOver = function drawOver(ctx, layout) {
    const over = ctrl.over;
    if (!over) return;
    const { box, width, height } = layout;
    const s = (ctrl.scale = Math.max(0.78, Math.min(width / 390, height / 844)));
    darkScreen(ctx, width, height);
    const cx = (box.left + box.right) / 2;
    const pad = 8 * s;
    const innerW = box.right - box.left - pad * 2;
    let y = box.top + 8 * s;
    drawText(ctx, over.recordBroken ? '新纪录！' : '游戏结束', cx, y + 20 * s, 26 * s, over.recordBroken ? '#ffe36a' : '#f3e2b5', { align: 'center', weight: 900, stroke: '#2f1a0b', strokeWidth: 5 * s });
    y += 46 * s;
    drawText(ctx, formatNumber(over.entry.score) + ' 分', cx, y + 20 * s, 34 * s, '#ffe27a', { align: 'center', weight: 900, stroke: '#2f1a0b', strokeWidth: 5 * s });
    y += 44 * s;
    drawText(ctx, `第 ${over.entry.level} 级　最高连击 ×${over.entry.maxCombo}`, cx, y + 8 * s, 12.5 * s, '#efe5c8', { align: 'center', weight: 600 });
    y += 26 * s;
    if (over.entry.mode === 'rogue' && over.game) {
      const g = over.game;
      drawText(ctx, `生存 ${clockText(g.elapsed || 0)} · 碎石 ${g.combat?.broken || 0} 块 · 击败 ${g.kills || 0} 条`, cx, y + 8 * s, 11 * s, '#e2d7b8', { align: 'center', weight: 500, maxWidth: innerW });
      y += 18 * s;
      drawText(ctx, `${g.life?.reason || '生命耗尽'} · 获救 ${g.life?.saves || 0} 次`, cx, y + 8 * s, 11 * s, '#e2d7b8', { align: 'center', weight: 500, maxWidth: innerW });
      y += 18 * s;
      drawText(ctx, `审判躲过 ${(g.trial?.escaped || 0) + (g.trial?.goldWins || 0)} / ${g.trial?.pulses || 0} 波 · 金区 ${g.trial?.goldWins || 0} 次`, cx, y + 8 * s, 11 * s, '#e2d7b8', { align: 'center', weight: 500, maxWidth: innerW });
      y += 20 * s;
    } else {
      y += 2 * s;
    }
    const rank = over.rank;
    let rankText = '正在结算…';
    if (rank === -1) rankText = '无法保存云存档';
    else if (rank === 0) rankText = '未上榜';
    else if (rank > 0) rankText = '云存档第 ' + rank + ' 名';
    drawText(ctx, rankText, cx, y + 8 * s, 12.5 * s, rank > 0 ? '#9ff07d' : '#d7cbb0', { align: 'center', weight: 700 });
    y += 24 * s;
    if (rank > 0) {
      drawText(ctx, '选择署名', box.left + pad + 4 * s, y + 6 * s, 11 * s, '#e6d8b6', { weight: 600 });
      y += 18 * s;
      const chipGap = 6 * s;
      const chipW = (innerW - chipGap) / 2;
      const chipH = 34 * s;
      PRESETS.forEach((name, i) => {
        const r = Math.floor(i / 2);
        const c = i % 2;
        const x = box.left + pad + c * (chipW + chipGap);
        const yy = y + r * (chipH + chipGap);
        const selected = over.entry.name === name;
        drawButton(ctx, 'name:' + name, x, yy, chipW, chipH, name, {
          primary: selected,
          size: 12.5 * s,
          radius: 9 * s,
        });
      });
      y += chipH * 2 + chipGap + 6 * s;
      if (over.message) {
        drawText(ctx, over.message, cx, y + 6 * s, 11 * s, '#a9ec8b', { align: 'center', weight: 600 });
        y += 14 * s;
      }
    }
    const btnH = 44 * s;
    const gap = 8 * s;
    const btnY = Math.min(box.bottom - btnH * 3 - gap * 2 - 4 * s, Math.max(y + 4 * s, box.top + 300 * s));
    drawButton(ctx, 'over-again', cx - Math.min(innerW, 240 * s) / 2, btnY, Math.min(innerW, 240 * s), btnH, '再玩一次', { primary: true, size: 16 * s });
    const rowY = btnY + btnH + gap;
    const half = (innerW - gap) / 2;
    drawButton(ctx, 'over-rank', box.left + pad, rowY, half, btnH, '排行榜', { size: 14 * s });
    drawButton(ctx, 'over-home', box.left + pad + half + gap, rowY, half, btnH, '返回首页', { size: 14 * s });
  };

  return ctrl;
}
