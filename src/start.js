import { SLOW_FACTOR } from './core/constants.js';
import { withRules } from './classic/rules.js';
import { EnemyManager } from './classic/enemies/index.js';
import { fx } from './classic/effects.js';
import { resetSound, cue } from './classic/sound.js';
import { makeHud } from './classic/feedback.js';
import { createBoard } from './classic/board.js';
import { beep, ensureAudio, mute } from './core/audio.js';
import { clockText } from './endless/clock.js';
import { lastNickname, qualifies, addScore, renameScore, getScores } from './core/leaderboard.js';
import { withEndless } from './endless/game.js';
import { choose, drawEndless, lineup } from './endless/ui.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const modal = document.querySelector('dialog');
let game,
  draw,
  muted = false;
for (const [id, child] of [
  ['points', 'score'],
  ['best', 'high'],
]) {
  $(id).insertAdjacentHTML('beforeend', '<span id="' + child + '"></span>');
}

class Classic extends withRules(class {}) {
  constructor() {
    super();
    this.cell = 1;
    this.time = {
      delayedCall: (ms, action) =>
        setTimeout(() => {
          if (game === this) action();
        }, ms),
    };
    this.cameras = {
      main: {
        shake: (ms) =>
          $('board').animate(
            [{ translate: '-5px' }, { translate: '6px' }, { translate: '-4px' }, { translate: '0px' }],
            ms,
          ),
      },
    };
    this.fx = fx;
    this.enemies = new EnemyManager(this);
    this.hud = makeHud(this);
    this.best = 0;
    try {
      this.best = Number(localStorage.getItem(this.bestKey())) || 0;
    } catch {}
    this.initialBest = this.best;
    this.accum = 0;
    this.state = 'playing';
    this.resetRound();
  }
  updateTimers(dt) {
    const wasSlow = this.effects.slow > 0;
    super.updateTimers(dt);
    // Retain the fractional cell when the slow timer expires mid-step.
    if (wasSlow && !this.effects.slow) this.accum /= SLOW_FACTOR;
  }
  syncItemVisuals() {} // All items are drawn from live state each frame.
  renderWorld() {
    draw(this);
    if (this.mode === 'rogue') drawEndless(this);
  }
  gameOver() {
    if (this.state !== 'playing') return;
    this.state = 'over';
    if (this.score > this.initialBest) {
      try {
        localStorage.setItem(this.bestKey(), String(this.score));
      } catch {}
    }
    cue('over');
    const entry = {
      score: this.score,
      level: this.level,
      maxCombo: this.maxCombo,
      mode: this.mode || 'classic',
      date: Date.now(),
      name: '未命名',
    };
    const result = record(entry);
    setTimeout(() => {
      if (game === this) finish(entry, result, this.score > this.initialBest);
    }, 250);
  }
}
const Endless = withEndless(Classic);
async function record(entry) {
  try {
    if (!(await qualifies(entry.score, entry.mode))) return 0;
    entry.name = (await lastNickname()) || '未命名';
    return await addScore(entry);
  } catch {
    return -1;
  }
}
function panel(title, body, close) {
  modal.innerHTML = `<h2>${title}</h2>${body}`;
  if (close) {
    modal.insertAdjacentHTML('beforeend', '<button class="close" aria-label="关闭">×</button>');
    modal.querySelector('.close').onclick = close;
  }
  modal.showModal();
}
function selectCore() {
  ensureAudio();
  home();
  choose(panel, null, (id) => start(id), home);
}
function restart() {
  if (game?.mode === 'rogue') selectCore();
  else start();
}
function draft() {
  fx.pause(true);
  choose(
    panel,
    game,
    (id) => {
      game.learn(id);
      game.options = null;
      resume();
    },
    pauseDraft,
    useRelic,
  );
}
function useRelic(i) {
  if (!game?.life) return;
  document.activeElement?.blur();
  if (game.life.use(i) && game.state === 'draft') draft();
}
$('bag').onclick = (e) => {
  const button = e.target.closest('[data-slot]');
  if (button) useRelic(Number(button.dataset.slot));
};
function start(core) {
  modal.close();
  ensureAudio();
  fx.clear();
  resetSound();
  try {
    draw ??= createBoard(document.querySelector('canvas'));
  } catch (error) {
    console.error(error);
    panel('无法创建画面', '请启用浏览器硬件加速，或使用支持 WebGL 2 的浏览器。', home);
    return;
  }
  $('home').hidden = true;
  $('pause').hidden = $('arena').hidden = false;
  document.activeElement?.blur();
  $('rogue').hidden = $('spells').hidden = !core;
  $('stage').textContent = core ? '无尽神庙' : '丛林神庙';
  $('apples').ariaLabel = core ? '强化经验' : '升级进度';
  game = core ? new Endless() : new Classic();
  if (core) game.learn(core);
  game.renderWorld();
  cue('start');
}
function home() {
  fx.clear();
  resetSound();
  game = null;
  modal.close();
  document.activeElement?.blur();
  $('home').hidden = false;
  $('pause').hidden = $('arena').hidden = true;
}
function resume() {
  modal.close();
  fx.pause(false);
  last = performance.now();
  game.state = 'playing';
  document.activeElement?.blur();
}
function pauseTitle() {
  return game?.life ? '游戏暂停 · ' + clockText(game.elapsed) : '游戏暂停';
}
function pauseDraft() {
  panel(
    pauseTitle(),
    '<button id="resume" class="primary">继续选卡</button><button id="exit">返回首页</button>',
  );
  $('resume').onclick = draft;
  $('exit').onclick = home;
}
function pause() {
  if (game?.state !== 'playing') return;
  fx.pause(true);
  game.state = 'paused';
  panel(
    pauseTitle(),
    '<button id="resume" class="primary">继续游戏</button><button id="retry">重新开始</button><button id="exit">返回首页</button>',
  );
  $('resume').onclick = resume;
  $('retry').onclick = restart;
  $('exit').onclick = home;
}
function help() {
  if (game?.state === 'over') return;
  if (game) {
    fx.pause(true);
    game.state = 'paused';
  }
  if (game?.mode === 'rogue') {
    panel(
      '无尽模式',
      `<p>滑动或方向键转向。生存、吃果、碎石和击败敌蛇都能积累经验。升一级选一次强化，第四级起两系核心可融合。</p>
      <p>狂热蓄满后，按空格或点狂热按钮，获得无敌、双倍分与初始流派能力。狂热期间完成击败目标，结束时可回一颗心。本轮目标 ${game.frenzy?.goal ?? game.furyTarget} 条，随时间提高。Esc / P 暂停或继续，R 重开。</p>
      <p>从 01:15 起，神庙审判会连续标出安全区。每次倒计时归零时，蛇头必须在蓝区或金区。金区额外得分，非狂热时再充能 15 点。错过会受伤，护盾和无敌有效。用狂热抵挡会额外消耗最多 2 秒狂热时间。越往后安全区越小，预警也越短。</p>
      <p>斧头数字表示剩余次数。警示格会落石，金巢可以直接撞碎。蛇长最多 60 节，每 45 秒蜕掉 2 节。</p>
      <p>被动技能、红心、宝箱祝福和狂热共享回血冷却，当前每次回血后需等 ${game.life.recoveryDelay} 秒。生命之泉可手动回两颗心，复活也不受冷却影响。</p>
      <p>三颗心，护盾先挡一次。撞石、撞身、被猎蛇截住或踩中爆炸区会受伤。剩一心时注意心跳，受伤后可短暂穿行。</p>
      <p>用蛇头开金宝箱，按 Q / E 或点击神器使用。凤凰之羽自动救命，骰子在选卡时重抽。</p>
      <p>疾行蛇追头，铁甲蛇和金冠精英要打多次。精英可能掉宝箱。分裂蛇死后变两条，红圈爆裂蛇死后延时爆炸，幻影蛇虚化时可穿过。</p>
      ${lineup(game)}`,
      resume,
    );
    return;
  }
  panel(
    '玩法说明',
    `
  <p>用方向键、WASD 或在棋盘上滑动转向。可以穿墙，撞到自己或石头会结束游戏。</p>
  <p>红苹果加 10 分起，每吃 5 个升一级。金苹果加 50 分起，8 秒内连吃有额外加分。</p>
  <p>道具拾取后自动生效，底栏亮起。沙漏减速，磁铁扩大拾取范围，护盾保护一次，斧头劈石头和敌蛇，金星让得分翻三倍。</p>
  <p>黑蛇躲你，金蛇跑得快，红蛇抢苹果。避开蛇身，迎头相撞只有更长的一方存活。</p>
  <p>无尽模式可选择四系能力，积累经验后强化或融合。狂热蓄满按空格释放。</p>
  <p>空格开始 · Esc / P 暂停或继续 · R 重开 · 暂停菜单可返回首页</p>`,
    game ? resume : home,
  );
}
async function ranking(mode = game?.mode || 'classic') {
  const other = mode === 'classic' ? '无尽' : '经典';
  panel(
    (mode === 'classic' ? '经典' : '无尽') + '排行榜',
    '<ol id="list">读取中…</ol><button id="other">' + other + '排行榜</button>',
    home,
  );
  $('other').onclick = () => ranking(mode === 'classic' ? 'rogue' : 'classic');
  const list = $('list'),
    entries = await getScores(mode);
  list.textContent = entries.length ? '' : '还没有成绩，来当第一名吧！';
  entries.forEach(({ name, score, level }, i) => {
    const row = document.createElement('li');
    row.textContent = i + 1 + '　' + name;
    const value = document.createElement('strong');
    value.textContent = 'Lv.' + level + '　' + score + ' 分';
    row.append(value);
    list.append(row);
  });
}
async function finish(entry, result, recordBroken) {
  panel(
    recordBroken ? '新纪录！' : '游戏结束',
    `
    <h2>${entry.score} 分</h2>
    第 ${entry.level} 级　最高连击 ×${entry.maxCombo}
    ${entry.mode === 'rogue' ? `<p>生存 ${clockText(game.elapsed)} · 碎石 ${game.combat.broken} 块 · 击败 ${game.kills} 条</p><p>${game.life.reason || '生命耗尽'} · 获救 ${game.life.saves} 次</p><p>审判躲过 ${game.trial.escaped + game.trial.goldWins} / ${game.trial.pulses} 波 · 金区 ${game.trial.goldWins} 次</p>` : ''}
    <div id="award"></div>
    <button class="primary" id="again">再玩一次</button>
    <button id="scores">排行榜</button><button id="exit">返回首页</button>`,
  );
  $('again').onclick = restart;
  $('scores').onclick = () => ranking(entry.mode);
  $('exit').onclick = home;
  const award = $('award');
  const rank = await result;
  if (!award.isConnected || !rank) return;
  if (rank < 0) {
    award.textContent = '无法保存本地成绩';
    return;
  }
  award.innerHTML = `<h3>本地第 ${rank} 名</h3><form><input maxlength="10" aria-label="昵称" placeholder="未命名"><button>保存</button></form>`;
  const input = award.querySelector('input');
  input.value = entry.name === '未命名' ? '' : entry.name;
  input.oninput = () => {
    award.querySelector('button').textContent = '保存';
  };
  award.animate([{ scale: 0.4 }, { scale: 1.15 }, { scale: 1 }], 420);
  if (rank <= 3) cue('record');
  award.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const name = input.value.trim();
    try {
      await renameScore(entry.id, name);
      award.querySelector('button').textContent = '已保存';
    } catch {
      award.querySelector('button').textContent = '重试';
    }
  };
}
$('help').onclick = help;
$('rank').onclick = () => ranking();
$('pause').onclick = pause;
$('play').onclick = () => start();
$('endless').onclick = selectCore;
$('skills').onclick = help;
$('rage').onclick = () => {
  game?.unleash?.();
  $('rage').blur();
};
$('sound').onclick = () => {
  $('sound').blur();
  muted = !muted;
  mute(muted);
  $('sound').innerHTML = icon(muted ? 'off' : 'audio');
  $('sound').ariaLabel = muted ? '开启声音' : '静音';
  ensureAudio();
  beep(600, 0.1, 'triangle');
};
function turn(x, y) {
  game?.queueTurn(x, y);
}
const dirs = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
};
modal.oncancel = (e) => {
  e.preventDefault();
  if (game?.state === 'draft') return $('resume') ? draft() : pauseDraft();
  if (game?.state === 'paused') resume();
  else home();
};
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape') {
    // Suppress the browser's default dialog cancel on the key that opens pause.
    if (e.repeat || !modal.open) {
      e.preventDefault();
      if (!e.repeat) pause();
    }
    return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyP' && $('resume')) return $('resume').click();
  if (e.code === 'KeyR' && game) return restart();
  if (modal.open && /^Digit[1-4]$/.test(e.code)) {
    modal.querySelectorAll('.choice')[Number(e.code.at(-1)) - 1]?.click();
    return;
  }
  if ((e.code === 'KeyQ' || e.code === 'KeyE') && (!modal.open || $('reroll')))
    return useRelic(e.code === 'KeyE' ? 1 : 0);
  if (modal.open) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    if (!game) start();
    else game.unleash?.();
  }
  if (e.code === 'KeyP') pause();
  if (dirs[e.code] && game?.state === 'playing') {
    e.preventDefault();
    turn(...dirs[e.code]);
  }
});
window.addEventListener('blur', pause);
let origin;
$('board').onpointerdown = (e) => {
  $('board').setPointerCapture(e.pointerId);
  origin = e;
};
$('board').onpointermove = (e) => {
  if (!origin || origin.pointerId !== e.pointerId) return;
  const x = e.clientX - origin.clientX,
    y = e.clientY - origin.clientY;
  if (Math.max(Math.abs(x), Math.abs(y)) < 10) return;
  if (Math.abs(x) > Math.abs(y)) turn(Math.sign(x), 0);
  else turn(0, Math.sign(y));
  origin = e;
};
$('board').onlostpointercapture = () => {
  origin = null;
};
let last = performance.now();
function frame(now) {
  if (game?.state === 'playing') {
    game.update(now, Math.max(0, now - last));
    if (game.state === 'draft') draft();
  }
  last = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
