export const schools = {
  volt: { name: '雷电', color: '#62eaff', fury: '雷霆万钧', power: '持续释放连锁闪电' },
  fire: { name: '火焰', color: '#ff8443', fury: '烈焰奔袭', power: '每走一格引爆周围' },
  pull: { name: '磁力', color: '#d2a1ff', fury: '引力黑洞', power: '大范围吸取并连续震荡' },
  crush: { name: '破坏', color: '#ffce59', fury: '开山裂地', power: '无限斧刃，连续粉碎附近岩石' },
};

const core = (id, name, desc, upgrade) => ({ id, name, desc, upgrade, school: id, tier: 1 });
export const starters = [
  core('volt', '雷霆之牙', '每次吃果，闪电击碎附近的岩石或敌蛇。', '放电距离 +1 格，最高 12 格'),
  core('fire', '熔岩尾迹', '留下 3 秒火径，灼烧擦过的岩石和敌蛇。', '火径延长 1 秒，最高 8 秒'),
  core('pull', '强力磁场', '自动吸取头部两格内的苹果和道具。', '磁场扩大 1 格，最高 5 格'),
  core(
    'crush',
    '开山战斧',
    '获得 6 次斩击，迎面劈石破敌，每 5 秒恢复 1 次。',
    '回复加快，立即补充 3 次',
  ),
];
const perks = [
  ['chain', 'volt', '连锁闪电', '闪电额外跳跃 2 次。', '额外跳跃 1 次', 1],
  ['conductor', 'volt', '导电鳞片', '整条蛇都可以作为放电起点。', '每次放电追加一次近身打击', 2],
  ['overload', 'volt', '雷暴核心', '闪电击碎岩石时向周围放电。', '爆炸半径 +1 格', 2],
  ['battery', 'volt', '蓄电器', '每走 10 格自动释放闪电。', '充电步数减少 2 格', 1],
  ['spread', 'fire', '火种蔓延', '烧碎的岩石在四周留下火种。', '火种半径 +1 格', 1],
  ['ignite', 'fire', '回火', '重踏自己的火径引发大爆炸。', '爆炸半径 +1 格', 1],
  ['cage', 'fire', '火焰牢笼', '沿火径绕成闭环，焚毁圈内目标。', '额外延长火径 2 秒', 2],
  ['sun', 'fire', '烈阳果', '吃下苹果时向四面铺开火径。', '每条火径延长 1 格', 1],
  ['coil', 'pull', '全身磁化', '蛇身各节都能吸取相邻物品。', '蛇身磁场半径 +1 格', 2],
  ['pulse', 'pull', '磁力脉冲', '每拾取 5 件物品释放冲击波。', '冲击波半径 +1 格', 1],
  ['gravity', 'pull', '引力坍缩', '每 15 步扩大磁场 3 格并震碎近处岩石。', '周期缩短 2 步', 2],
  ['gold', 'pull', '黄金引力', '每吃 7 颗果子召来一颗金苹果。', '所需果子减少 1 颗', 1],
  ['shard', 'crush', '碎石飞溅', '破碎岩石发射十字碎片，击穿沿途目标。', '射程 +1 格', 1],
  ['mint', 'crush', '点石成金', '每击碎 2 块岩石，掉落一颗苹果。', '每块岩石都掉落苹果', 2],
  ['quake', 'crush', '大地震颤', '每破坏 3 块岩石，震碎周围目标。', '地震半径 +1 格', 2],
  ['vein', 'crush', '富矿', '岩石数量增加，碎石分数翻倍。', '每块岩石额外 +10 分', 1],
  ['guard', null, '守护之心', '获得护盾，之后每 50 秒补盾。', '立即补盾，周期缩短 3 秒', 0],
  ['orchard', null, '果园', '棋盘多生长 3 颗苹果。', '额外增加 2 颗苹果', 0],
  ['fever', null, '狂热之心', '狂热充能提升 20%，持续时间延长 0.5 秒。', '狂热再延长 0.5 秒', 0],
  ['hunt', null, '猎手节奏', '击败敌蛇后 6 秒内得分翻倍。', '奖励时间延长 2 秒', 0],
].map(([id, school, name, desc, upgrade, tier]) => ({ id, school, name, desc, upgrade, tier }));
export const fusions = [
  ['storm', 'volt', 'pull', '电磁风暴', '每件被吸入的物品都额外释放一道闪电。'],
  ['plasma', 'volt', 'fire', '等离子风暴', '闪电击中目标时引爆火环，留下一片火海。'],
  ['hammer', 'volt', 'crush', '雷神之锤', '每次挥斧劈石，从落点向外释放连锁闪电。'],
  ['vortex', 'fire', 'pull', '烈焰漩涡', '吸入物品时引爆周围的火径。'],
  ['lava', 'fire', 'crush', '熔岩碎片', '每块岩石碎裂时沿四个方向喷出火焰。'],
  ['mill', 'pull', 'crush', '磁力粉碎机', '自动吸碎磁场内的岩石，掉落苹果，不消耗斧刃。'],
].map(([id, a, b, name, desc]) => ({ id, school: a, pair: [a, b], name, desc, tier: 3 }));
export const survival = [
  ['regen', '再生鳞片', '每 60 秒恢复一颗心。', 0, 4, '回复间隔缩短 8 秒'],
  ['armor', '厚实鳞甲', '最大生命加一，立即恢复一颗心。', 0, 3, '生命上限再加一，恢复一颗心'],
  ['aid', '急救', '金苹果额外恢复一颗心。', 0, 2, '金苹果再多恢复一颗心'],
  ['nimble', '灵巧身姿', '受伤后额外无敌 1 秒。', 0, 3, '无敌时间再增加 0.5 秒'],
  ['shed', '紧急蜕皮', '受伤时立即脱落 6 节尾巴。', 0, 3, '额外蜕掉 3 节'],
  ['luck', '幸运星', '提高稀有神器和精英宝箱掉率。', 0, 3, '进一步提高稀有掉率'],
  ['ghost', '幽灵之躯', '致命伤时穿透一切 5 秒，冷却 60 秒。', 1, 3, '幽灵形态延长 1 秒'],
  ['rewind', '时间回溯', '致命伤时回到约 5 秒前的安全位置，冷却 90 秒。', 1, 3, '冷却缩短 10 秒'],
  ['surge', '绝境爆发', '降到一颗心时立刻充满狂热，冷却 50 秒。', 1, 1],
  ['drain', '生命汲取', '击败 16 条敌蛇回一颗心，回血后冷却 18 秒。', 1, 3, '所需击杀减少 3 条'],
  ['frost', '紧急冻结', '受伤时冻结所有敌蛇 4 秒。', 1, 3, '冻结延长 1 秒'],
  ['dodge', '幸运闪避', '致命伤时有 20% 概率闪避。', 1, 3, '闪避率提高 5%'],
  ['phoenix', '凤凰涅槃', '本局一次，死亡时满血复活并驱散身边的敌人。', 2, 1],
  [
    'soul',
    '不灭蛇魂',
    '生命耗尽后，8 秒内击败 5 条敌蛇复活。冷却 90 秒。',
    2,
    3,
    '复活所需击杀减少一条',
  ],
  ['convert', '生命转化', '受到致命伤时自动消耗 80% 狂热能量保命，冷却 60 秒。', 2, 3, '消耗减少 10%'],
  ['insurance', '死亡保险', '每 30 连击存一次免死，最多一次。生效后冷却 75 秒。', 2, 1],
  ['counter', '绝地反击', '仅剩一心时每步追加主系攻击，击杀有概率掉落红心。', 2, 3, '红心掉落率提高 2%'],
].map(([id, name, desc, tier, limit, upgrade]) => ({
  id,
  name,
  desc,
  tier,
  limit,
  upgrade,
  school: null,
  life: true,
}));
export const blessings = [
  ['sanctuary', '圣域', '立即回一颗心，狂热回血所需击败数减少 30%。'],
  ['resonance', '雷鸣回响', '每次受伤触发全身连锁闪电。'],
  ['renew', '永生花', '每次开启宝箱，额外恢复一颗心。'],
].map(([id, name, desc]) => ({ id, name, desc, tier: 3, gift: true }));
export const cards = Object.fromEntries(
  [...starters, ...perks, ...fusions, ...survival, ...blessings].map((c) => [c.id, c]),
);
export const slots = (ranks) => Object.keys(ranks).filter((id) => !cards[id].pair && !cards[id].gift);
export const limits = {
  ...Object.fromEntries(survival.map((c) => [c.id, c.limit])),
  volt: 6,
  fire: 6,
  pull: 4,
  crush: 5,
  chain: 5,
  conductor: 3,
  overload: 3,
  battery: 4,
  spread: 3,
  ignite: 4,
  cage: 4,
  sun: 4,
  coil: 3,
  pulse: 4,
  gravity: 6,
  gold: 4,
  shard: 5,
  mint: 2,
  quake: 4,
  vein: 5,
  guard: 6,
  orchard: 5,
  fever: 4,
  hunt: 4,
};
export function describe(card, ranks) {
  const rank = ranks[card.id] || 0;
  if (!rank) return card.desc;
  return (rank < limits[card.id] ? card.upgrade + '，' : '精通强化，') + '总得分 +5%';
}

// Reserve one offer for a new school or an unlocked fusion. Fusions use no slot.
export function offers(ranks, level, random = Math.random, previous = []) {
  const owned = slots(ranks);
  const room = owned.length < 6;
  const available = fusions.filter((c) => level >= 4 && !ranks[c.id] && c.pair.every((id) => ranks[id]));
  const unlocked = starters.filter((c) => !ranks[c.id] && room);
  const upgrades = owned.map((id) => cards[id]);
  const talents = perks.filter((c) => room && !ranks[c.id] && (!c.school || ranks[c.school]));
  const out = [];
  function draw(pool) {
    const options = pool.filter((c) => !out.includes(c) && !previous.includes(c));
    if (options.length) out.push(options[Math.floor(random() * options.length)]);
  }
  draw(available.length ? available : unlocked);
  const support = survival.filter((c) => room && !ranks[c.id]);
  if (room && (level === 2 || level % 3 === 0 || random() < 0.45)) {
    const rarity = random();
    const tier = rarity < 0.52 ? 0 : rarity < 0.86 ? 1 : 2;
    draw(support.filter((c) => c.tier === tier));
  } else draw(talents);
  if (out.length < 3) draw(room && random() < 0.35 ? talents : upgrades);
  const pool = [...support, ...talents, ...unlocked, ...upgrades, ...available];
  for (let i = 0; i < 3 && out.length < 3; i++) draw(pool);
  for (const c of previous) if (out.length < 3 && pool.includes(c) && !out.includes(c)) out.push(c);
  return out;
}
