import { SPEEDUP_EVERY } from '../core/constants.js';
const $ = (id) => document.getElementById(id);
function write(id, value) {
  const el = $(id);
  if (el.textContent !== value) el.textContent = value;
}
const effects = { slow: '减速', magnet: '磁铁', shield: '护盾', axe: '斧头', double: '三倍得分' };
const digits = new Intl.NumberFormat('en-US');
export function makeHud(g) {
  const slots = Object.entries(effects).map(([type, label]) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.dataset.type = type;
    slot.innerHTML = '<i class="pickup ' + type + '"></i><small></small>';
    return { type, label, slot, badge: slot.lastElementChild };
  });
  $('items').replaceChildren(...slots.map((o) => o.slot));
  return {
    setStats(score, best, level) {
      write('score', digits.format(score));
      write('high', digits.format(best));
      write('level', 'Lv.' + String(level).padStart(2, '0'));
      const progress = g.mode === 'rogue' ? Math.min(g.need, Math.floor(g.xp)) : g.eaten % SPEEDUP_EVERY;
      const target = g.need || SPEEDUP_EVERY;
      write('count', progress + '/' + target);
      $('track').style.setProperty('--fill', (progress * 100) / target + '%');
    },
    setCombo(n, remaining) {
      if (!n && $('combo').textContent === '连击 ×0') return;
      write('combo', '连击 ×' + n);
      $('chain').style.setProperty('--remain', remaining.toFixed(3));
    },
    setEffects(active) {
      for (const { slot, type, label, badge } of slots) {
        const seconds = type === 'slow' || type === 'double';
        const amount = active[type] ?? g.equips.includes(type);
        const status = !amount ? '未获得' : seconds ? Math.ceil(amount) + 's' : '已装备';
        if (slot.dataset.status === status) continue;
        slot.dataset.status = status;
        slot.title = label + ' · ' + status;
        slot.setAttribute('aria-label', slot.title);
        slot.classList.toggle('active', !!amount);
        badge.textContent = seconds && amount ? status : '';
      }
    },
    setEquips() {
      this.setEffects(g.effects);
    },
    bump(id) {
      if (id === 'equip' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      $(id).animate([{ scale: 1 }, { scale: 1.34 }, { scale: 1 }], 230);
    },
  };
}
