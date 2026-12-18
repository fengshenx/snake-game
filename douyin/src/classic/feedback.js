// HUD 状态由画布层直接读取 game 的实时字段，这里只负责标记刷新。
export function makeHud(g) {
  let stats = '';
  let combo = null;
  let effects = '';
  let equips = '';
  return {
    setStats(score, best, level) {
      const next = score + '|' + best + '|' + level;
      if (next === stats) return;
      stats = next;
      g.hudTick = (g.hudTick || 0) + 1;
    },
    setCombo(n) {
      if (n === combo) return;
      combo = n;
      g.hudTick = (g.hudTick || 0) + 1;
    },
    setEffects(active) {
      const next = Object.keys(active)
        .sort()
        .map((key) => {
          const value = active[key];
          return key + ':' + (typeof value === 'number' && value ? Math.ceil(value) : value ? 1 : 0);
        })
        .join('|');
      if (next === effects) return;
      effects = next;
      g.hudTick = (g.hudTick || 0) + 1;
    },
    setEquips() {
      const next = (g.equips || []).join(',');
      if (next === equips) return;
      equips = next;
      g.hudTick = (g.hudTick || 0) + 1;
    },
    bump(id) {
      if (id === 'equip') return;
      g.hudBumps ||= {};
      g.hudBumps[id] = performance.now();
    },
  };
}
