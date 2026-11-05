// 全部数值常量（与 legacy classic-v1 规则一一对应，改动需两边对账）
export const COLS = 24;
export const BASE_STEP_MS = 230;
export const MIN_STEP_MS = 70;
export const SPEEDUP_EVERY = 5;
export const STEP_SPEEDUP = 14;
export const SLOW_FACTOR = 1.75;
export const SLOW_DURATION = 9;
export const DOUBLE_DURATION = 12;
export const DOUBLE_MULTI = 3;
export const COMBO_WINDOW = 8;
export const COMBO_BONUS_STEP = 2;
export const LEVEL_SCORE_STEP = 5;
export const FOOD_SCORE = 10;
export const GOLDEN_SCORE = 50;
export const GOLDEN_TTL = 10;
export const POWERUP_TTL = 10;
export const POWERUP_TYPES = ['slow', 'double', 'shield'];
export const GEAR_LIFETIME = 14;
export const EQUIP_TYPES = ['magnet', 'axe'];
export const EQUIP_NAMES = { magnet: '磁铁', axe: '斧头' };
export const HITSTOP_SHIELD = 420;
export const STONE_START_LEVEL = 3;
export const STONE_CHANCE = 0.12;
export const STONE_MAX = 14;
export const BEST_KEY = 'cartoon-snake-best';

// 小黑蛇（AI 敌蛇）：头+2身+尾共 4 节，躲避玩家、绕开道具与石头
export const ENEMY_LEN = 4;
export const ENEMY_SCORE = 200;
export const ENEMY_RESPAWN_MIN = 10;
export const ENEMY_RESPAWN_MAX = 20;
export const ENEMY_MIN_DIST = 8;

// 金色小蛇（精英敌蛇）：8 节、1.2 倍速、穿墙、限时停留 18s；斧头削 2 节不致死
export const GOLD_LEN = 8;
export const GOLD_SCORE = 800;
export const GOLD_RESPAWN_MIN = 35;
export const GOLD_RESPAWN_MAX = 60;
export const GOLD_MIN_DIST = 10;
export const GOLD_STAY_S = 18;
export const GOLD_SPEED_FACTOR = 1.2;

// 红色猎蛇（主动追击）：6 节、蓄力冲刺、冲刺撞玩家身体致命；诱导撞石/撞身也给分
export const RED_LEN = 6;
export const RED_SCORE = 500;
export const RED_RESPAWN_MIN = 60;
export const RED_RESPAWN_MAX = 90;
export const RED_MIN_DIST = 10;
export const RED_DASH_INTERVAL_S = 4;
export const RED_DASH_WARN_S = 1.0;
export const RED_DASH_CELLS = 4;
export const RED_DASH_STEP_MS = 70;
export const RED_STUN_S = 1.0;
export const RED_BITE_LEN = 3;
export const RED_BITE_INVULN_S = 1.2;

export const PALETTE = {
  boardA: 0xfff3d6,
  boardB: 0xffdf9e,
  boardBg: 0xfff8e8,
  panel: 0xffffff,
  panelStroke: 0xcfe6f8,
  pink: '#f0577f',
  combo: '#f08c1c',
  gold: '#ffb020',
  blue: '#1c8ad6',
};
