import { schools, cards, starters, slots, describe, fusions } from './cards.js';
import { events } from './events.js';
import { overlay } from './overlay.js';
import './ui.css';
import { clockText } from './clock.js';
import { relics } from './survival.js';

const $ = (id) => document.getElementById(id);
const paint = overlay($('spells'));
const symbol = {
  heart:
    '<path d="M32 57C-16 28 11 -5 32 14C53 -5 80 28 32 57Z" stroke="#531728" stroke-width="5" fill="#ff4251"/><path d="M12 25Q14 13 23 17" stroke="white" stroke-linecap="round" fill="none" stroke-width="6"/><path d="M32 49Q53 32 54 23Q58 37 32 53Z" fill="#a00837"/>',
  feather:
    '<path d="M9 57Q22 3 54 6L52 25L41 29L50 30Q45 46 20 45Z" fill="#ff6a30" stroke="#732205" stroke-width="4"/><path d="M8 57L45 15" stroke="#fff78f" stroke-width="6"/>',
  glass:
    '<path d="M14 9H50Q49 25 35 32Q49 39 50 55H14Q15 39 29 32Q15 25 14 9Z" fill="#bcfaff" stroke="#754716" stroke-width="5"/><path fill="#ff9514" d="M20 18H44L32 31ZM18 52L32 37L46 52Z"/><path d="M10 7H54M10 57H54" stroke="#ffd358" stroke-width="7"/>',
  gem: '<path d="M4 24L17 8H47L60 24L32 56Z" stroke="#072c67" stroke-width="4" fill="#34adff"/><path d="M6 23L31 9L22 23L32 53L12 24L58 24L32 53L42 23L32 9Z" fill="#aeffff"/>',
  void: '<circle cx="32" cy="32" r="25" fill="#27084c" stroke="#cb89ff" stroke-width="6"/><ellipse cx="32" cy="32" rx="30" ry="9" fill="none" stroke="#fff1ff" stroke-width="4" transform="rotate(-32 32 32)"/>',
  clover:
    '<path d="M32 32L44 58" stroke="#93ed46" stroke-width="6"/>' +
    [0, 90, 180, 270]
      .map(
        (a) =>
          '<path d="M32 33Q4 4 32 7Q60 4 32 33Z" transform="rotate(' +
          a +
          ' 32 32)" fill="#7eed37" stroke="#186c32" stroke-width="3"/>',
      )
      .join(''),
  crown:
    '<path d="M5 14L21 28L32 6L43 28L59 14L51 52H13Z" fill="#ffbe1e" stroke="#8e4005" stroke-width="4"/><path d="M14 43H50" stroke="#fff971" stroke-width="5"/><circle cx="32" cy="32" r="6" fill="#ff376a"/>',
  spring:
    '<path d="M32 4Q78 58 32 59Q-14 58 32 4Z" fill="#27dcff" stroke="#155580" stroke-width="4"/><path d="M32 24V49M20 36H44" stroke="#fff" stroke-width="7"/>',
  dice:
    '<rect x="6" y="6" width="52" height="52" rx="11" fill="#fff3ce" stroke="#683222" stroke-width="5"/>' +
    [18, 46]
      .flatMap((x) =>
        [18, 46].map((y) => '<circle cx="' + x + '" cy="' + y + '" r="5" fill="#931839"/>'),
      )
      .join('') +
    '<circle cx="32" cy="32" r="6" fill="#ff3926"/>',

  volt: '<path d="M40 3 10 37h17l-4 24 31-37H36Z" fill="#ffe028" stroke="#422113" stroke-width="4"/><path d="M36 10 16 34h15L26 48l15-20H31Z" fill="#fffcd4"/>',
  fire: '<path d="M32 3Q35 15 21 24L18 16Q-9 57 31 60Q68 61 52 21L47 29Q44 11 32 3Z" stroke="#5b190b" stroke-width="4" fill="#ff5724"/><path d="M34 20Q34 28 25 34L22 30Q10 52 32 57Q52 54 44 33L40 38Z" fill="#ffcd34"/><path d="M33 36Q17 55 32 56Q44 53 33 36Z" fill="#fffec3"/>',
};
function emblem(school) {
  if (symbol[school]) return '<svg viewBox="0 0 64 64" aria-hidden="true">' + symbol[school] + '</svg>';
  return (
    '<i class="pickup ' +
    (school === 'pull' ? 'magnet' : school === 'crush' ? 'axe' : 'golden') +
    '"></i>'
  );
}
const tint = (id) => schools[id]?.color || '#a1f074';
const badge = (c) => (c.gift ? 'crown' : c.life ? 'heart' : c.school);
const cardColor = (c) => (c.gift ? '#ffd759' : c.life ? '#ff99ac' : tint(c.school));
const tiers = ['普通', '稀有', '史诗', '传说'];
function cardView(c, i, g) {
  const n = g?.ranks[c.id] || 0;
  const sub = c.pair
    ? c.pair.map((a) => schools[a].name).join(' × ')
    : g
      ? (c.gift ? '祝福' : c.life ? '生存' : schools[c.school]?.name || '通用') + ' · ' + tiers[c.tier]
      : schools[c.id].name + '系';
  const partner =
    g && !n && schools[c.id] && fusions.find((f) => f.pair.includes(c.id) && f.pair.includes(g.core));
  const extra = !g
    ? schools[c.id].power
    : c.gift
      ? '传说祝福 · 不占槽位'
      : c.pair
        ? '融合 · 不占槽位'
        : n
          ? '升级至 Lv.' + (n + 1)
          : partner
            ? '可融合 · ' + partner.name
            : '新技能';
  return `<button class="choice" style="--tint:${cardColor(c)}" data-id="${c.id}">
  <span class="category">${sub}</span>
  <span class="medal">${emblem(badge(c))}${c.pair ? '<b>' + emblem(c.pair[1]) + '</b>' : ''}</span>
  <strong>${c.name}</strong>
  <span class="desc">${describe(c, g?.ranks || {})}</span>
  <span class="reward">${g ? '' : '狂热 · '}${extra}</span>
  <kbd>${i + 1}</kbd></button>`;
}
export function choose(panel, g, pick, back, use) {
  const entries = g?.options || starters;
  const dice = g?.life.bag.indexOf('dice') ?? -1;
  const reroll = dice >= 0 && !g.gift;
  panel(
    g?.gift ? '蛇神的祝福' : g ? '选择强化' : '选择初始流派',
    `<div class="hint">${g?.gift ? '任选一项，本局永久生效' : g ? 'Lv.' + g.level + '　技能槽 ' + slots(g.ranks).length + '/6　融合不占槽位' : '首选流派决定狂热技能，升级后可以融合其他流派'}</div>
    <div class="choices">${entries.map((c, i) => cardView(c, i, g)).join('')}</div>${reroll ? '<button id="reroll">命运骰子 · 重抽一次</button>' : ''}`,
    back,
  );
  if (reroll) $('reroll').onclick = () => use(dice);
  document.activeElement?.blur();
  for (const btn of document.querySelectorAll('.choice')) btn.onclick = () => pick(btn.dataset.id);
}
export function lineup(g) {
  const guide = fusions
    .map(
      (c) =>
        `<div class="known" style="--tint:${cardColor(c)}">${emblem(badge(c))}<span><b>${c.pair.map((id) => schools[id].name).join(' × ')} · ${c.name}</b><br>${c.desc}</span></div>`,
    )
    .join('');
  const owned = Object.keys(g.ranks)
    .map((id) => {
      const c = cards[id];
      return `<div class="known" style="--tint:${cardColor(c)}">${emblem(badge(c))}<span><b>${c.name} ${c.pair ? '· 融合' : 'Lv.' + g.ranks[id]}</b><br>${c.desc}</span></div>`;
    })
    .join('');
  const bag = g.life.bag
    .map((id) =>
      id
        ? `<div class="known">${emblem(id)}<span><b>${relics[id][0]}</b><br>${relics[id][1]}</span></div>`
        : '',
    )
    .join('');
  const timers = Object.entries(g.life.cool)
    .filter(([id]) => g.rank(id))
    .map(([id, t]) => cards[id].name + ' ' + (t ? Math.ceil(t) + 's' : '就绪'));
  for (const [id, readyAt] of [
    ['surge', g.life.nextSurge],
    ['insurance', g.life.nextInsurance],
    ['convert', g.life.nextConvert],
    ['drain', g.life.nextDrain],
  ]) {
    if (g.rank(id) && readyAt > g.elapsed)
      timers.push(cards[id].name + ' ' + Math.ceil(readyAt - g.elapsed) + 's');
  }
  return `${bag}<p>${timers.join(' · ')}</p><details><summary>查看六种融合配方</summary>${guide}</details>
    <h3>本局技能 · 强化加分 +${g.mastery * 5}%</h3>${owned}`;
}
function write(el, text) {
  if (el.textContent !== text) el.textContent = text;
}
function survivalHud(g, root) {
  const l = g.life;
  root.classList.toggle('danger', l.critical);
  root.classList.toggle('hurt', !!l.hurt);
  root.classList.toggle('soul', !!l.soul);
  const status = l.soul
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
  if (g.clockSecond !== Math.floor(g.elapsed)) {
    g.clockSecond = Math.floor(g.elapsed);
    write($('runClock').lastElementChild, clockText(g.elapsed));
  }
  const vitals = l.hp + '/' + l.max;
  if (g.vitals !== vitals) {
    g.vitals = vitals;
    $('vitals').innerHTML =
      '<div>' +
      Array.from(
        { length: l.max },
        (_, i) => '<i class="' + (i < l.hp ? '' : 'spent') + '">' + emblem('heart') + '</i>',
      ).join('') +
      '</div><span></span>';
  }
  write($('vitals').lastElementChild, status);
  const bag = l.bag.join('/');
  if (g.bag !== bag) {
    g.bag = bag;
    $('bag').innerHTML = l.bag
      .map(
        (id, i) =>
          `<button data-slot="${i}" title="${id ? relics[id][1] : '拾取金宝箱获得神器'}" ${id ? '' : 'disabled'}><kbd>${i ? 'E' : 'Q'}</kbd>${id ? emblem(id) : '<b>＋</b>'}<span>${id ? relics[id][0] : '神器'}</span></button>`,
      )
      .join('');
  }
}
function trialLabel(trial, frenzy) {
  const time = (Math.ceil(trial.left * 10) / 10).toFixed(1);
  const zone = trial.headZone;
  const hint =
    zone === 'gold'
      ? frenzy
        ? '金区 · 额外得分'
        : '金区 · 充能 +15'
      : zone === 'blue'
        ? '已进蓝区 · 保持'
        : trial.gold
          ? frenzy
            ? '蓝区避险 · 金区加分'
            : '蓝区避险 · 金区充能'
          : '蛇头进入蓝区';
  return '审判 ' + trial.wave + '/' + trial.rules.waves + ' · ' + time + 's\n' + hint;
}
export function drawEndless(g) {
  paint(g);
  const { ranks, frenzy, director: d } = g;
  const root = $('rogue');
  const school = schools[g.core];
  survivalHud(g, root);
  if (g.uiBuild !== g.buildVersion) {
    g.uiBuild = g.buildVersion;
    root.style.setProperty('--tint', school.color);
    const owned = slots(ranks);
    const fusion = Object.keys(ranks).filter((id) => cards[id].pair);
    $('skills').innerHTML =
      '<strong>我的技能</strong>' +
      Array.from({ length: 6 }, (_, i) => {
        const id = owned[i];
        return id
          ? `<span style="--tint:${cardColor(cards[id])}">${emblem(badge(cards[id]))}${cards[id].name}<small>${ranks[id]}</small></span>`
          : '<span class="empty">＋</span>';
      }).join('') +
      '<b>融合 ×' +
      fusion.length +
      '</b>';
    $('rage').querySelector('i').innerHTML = emblem(g.core);
  }
  const progress = Math.min(g.need, Math.floor(g.xp));
  if (g.uiProgress !== progress) {
    g.uiProgress = progress;
    g.hud.setStats(g.score, g.best, g.level);
  }
  const rage = $('rage');
  const percent = Math.floor(frenzy ? (frenzy.left / frenzy.duration) * 100 : g.energy);
  if (g.uiEnergy !== percent) {
    g.uiEnergy = percent;
    rage.style.setProperty('--energy', percent + '%');
  }
  root.classList.toggle('active', !!frenzy);
  rage.classList.toggle('ready', g.energy >= 100);
  write(
    rage.querySelector('span'),
    frenzy
      ? school.fury + ' ' + frenzy.left.toFixed(1) + 's'
      : g.energy >= 100
        ? '释放狂热'
        : '狂热 ' + percent + '%',
  );
  const trial = g.trial;
  const soon = !trial.active && trial.countdown <= 12;
  root.classList.toggle('judgment', trial.active);
  root.classList.toggle('imminent', trial.active && !trial.headZone && trial.left <= 0.5);
  root.classList.toggle('inZone', trial.active && !!trial.headZone);
  write(
    $('encounter'),
    trial.active
      ? trialLabel(trial, frenzy)
      : soon
        ? '神庙审判 · ' + Math.ceil(trial.countdown) + 's\n归零时蛇头留在区内'
        : frenzy
          ? '击败 ' +
            frenzy.kills +
            ' · +' +
            (g.score - frenzy.start) +
            ' 分\n' +
            (g.life.recoveryLeft > frenzy.left
              ? '回血冷却 ' + Math.ceil(g.life.recoveryLeft) + 's'
              : frenzy.kills >= frenzy.goal
                ? '回血就绪'
                : '击败 ' + frenzy.goal + ' 条回血')
          : d.id
            ? events[d.id][0] + ' · ' + Math.ceil(d.timer) + 's\n' + events[d.id][1]
            : trial.countdown < d.next
              ? '神庙审判 · ' + Math.ceil(trial.countdown) + 's'
              : '下一事件 · ' + Math.ceil(d.next) + 's',
  );
  const notice = $('notice');
  if (notice.hidden !== !g.noticeT) notice.hidden = !g.noticeT;
  if (g.noticeT) write(notice, g.notice);
  write(
    document.querySelector('.slot[data-type=axe] small'),
    g.equips.includes('axe') ? String(g.charges) : '',
  );
}
