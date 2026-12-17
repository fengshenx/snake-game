// HUD 状态由画布层直接读取 game 的实时字段，这里只负责标记刷新。
export function makeHud(g) {
  return {
    setStats() {
      g.hudTick = (g.hudTick || 0) + 1;
    },
    setCombo() {
      g.hudTick = (g.hudTick || 0) + 1;
    },
    setEffects() {
      g.hudTick = (g.hudTick || 0) + 1;
    },
    setEquips() {
      g.hudTick = (g.hudTick || 0) + 1;
    },
    bump(id) {
      g.hudBump = id;
      g.hudBumpAt = performance.now();
    },
  };
}
