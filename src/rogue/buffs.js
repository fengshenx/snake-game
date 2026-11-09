// 无尽模式卡池：三选一，8 张封顶，同卡不重复
// 全部为 flag/计数驱动，RogueScene 的钩子读取 mods 计算实际效果
export const BUFFS = [
  { id: 'comboMaster', name: '连击大师', desc: '连击窗口 +2 秒', color: '#e8721c' },
  { id: 'comboAmp', name: '连击增幅', desc: '连击每级额外 +1 分', color: '#e8721c' },
  { id: 'feast', name: '饱腹狂欢', desc: '连击 x5 以上，每个果子 +30', color: '#e8721c' },
  { id: 'goldRush', name: '金苹果狂热', desc: '金苹果分数 x2，停留 -30%', color: '#e89b00' },
  { id: 'goldRain', name: '金雨', desc: '每吃 8 个果子，刷一个金苹果', color: '#e89b00' },
  { id: 'mason', name: '石匠', desc: '石头生成率 -30%', color: '#7a8a99' },
  { id: 'shieldSupply', name: '护盾补给', desc: '立即 +1 护盾，之后每 90 秒补 1 层', color: '#2b8fd6' },
  { id: 'axeBoost', name: '斧刃强化', desc: '斧头耐久 +2，削节 +1', color: '#e2477f' },
  { id: 'axeRecycle', name: '以战养战', desc: '斧头劈中 30% 概率回 1 耐久', color: '#e2477f' },
  { id: 'itemMaster', name: '道具大师', desc: '道具 / 装备停留 +50%', color: '#2b8fd6' },
  { id: 'harvest', name: '丰收', desc: '果子并存 +1，移动速度 +5%', color: '#3f9a34' },
  { id: 'molt', name: '蛇蜕', desc: '每 60 秒掉 2 节，+50 分', color: '#3f9a34' },
  { id: 'magnetField', name: '磁铁领域', desc: '磁吸扩到头部周围一圈', color: '#2b8fd6' },
  { id: 'hunter', name: '猎蛇大师', desc: '击杀分 x2，敌蛇刷新 -20%', color: '#e63b2e' },
  { id: 'huntRhythm', name: '猎手节奏', desc: '击杀敌蛇后 5 秒内得分 x2', color: '#e63b2e' },
  { id: 'timeSlow', name: '时间凝滞', desc: '移动速度 -8%，所有得分 -10%', color: '#7a8a99' },
  { id: 'gamble', name: '豪赌', desc: '所有得分 +40%，石头生成 x2', color: '#e63b2e' },
  { id: 'frenzyCore', name: '狂热核心', desc: '狂热条积攒 +50%', color: '#b054c9' },
  { id: 'frenzyPlus', name: '狂热延长', desc: '狂热持续 +2 秒', color: '#b054c9' },
  { id: 'stopPlus', name: '时停延长', desc: '空格时停持续 +1 秒', color: '#b054c9', requires: 'timeStop' },
  { id: 'stopCd', name: '冷却缩减', desc: '时停冷却 -25%', color: '#b054c9', requires: 'timeStop' },
  { id: 'stopEcho', name: '时空回响', desc: '时停结束后 3 秒得分 +30%', color: '#b054c9', requires: 'timeStop' },
  { id: 'timeStop', name: '时空掌控', desc: '解锁空格技能：时停 3 秒，冷却 20 秒', color: '#b054c9' },
];

export const DRAFT_LEVELS = [5, 10, 15, 20, 25, 30, 35, 40];

export function rollOptions(ownedIds, n = 3) {
  const pool = BUFFS.filter(b => !ownedIds.includes(b.id)
    && (!b.requires || ownedIds.includes(b.requires)));
  const out = [];
  // 首次三选一必含"时空掌控"，保证时停技能可解锁
  if (!ownedIds.includes('timeStop')) {
    const i = pool.findIndex(b => b.id === 'timeStop');
    if (i >= 0) out.push(pool.splice(i, 1)[0]);
  }
  while (out.length < n && pool.length) {
    const i = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
