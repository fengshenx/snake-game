// 素材注册表：逻辑名 → 资源。换整套素材只动这个文件
// 来源：AI 生成 sprite sheet（docs/design.md 记录管线），tools/slice_sheet.py 裁切
import snakeHead from './assets/sprites/snake_head.png';
import snakeBody from './assets/sprites/snake_body.png';
import snakeTail from './assets/sprites/snake_tail.png';
import snakeHeadGold from './assets/sprites/snake_head_gold.png';
import snakeBodyGold from './assets/sprites/snake_body_gold.png';
import snakeTailGold from './assets/sprites/snake_tail_gold.png';
import snakeHeadRed from './assets/sprites/snake_head_red.png';
import snakeBodyRed from './assets/sprites/snake_body_red.png';
import snakeTailRed from './assets/sprites/snake_tail_red.png';
import fruit from './assets/sprites/fruit.png';
import fruitGold from './assets/sprites/fruit_gold.png';
import powerSlow from './assets/sprites/power_slow.png';
import powerX3 from './assets/sprites/power_x3.png';
import powerShield from './assets/sprites/power_shield.png';
import stone from './assets/sprites/stone.png';
import gearMagnet from './assets/sprites/gear_magnet.png';
import gearAxe from './assets/sprites/gear_axe.png';
import decoLollipop from './assets/sprites/deco_lollipop.png';
import medalGold from './assets/sprites/medal_gold.png';
import medalSilver from './assets/sprites/medal_silver.png';
import medalBronze from './assets/sprites/medal_bronze.png';

export const ASSETS = [
  { key: 'snake_head', path: snakeHead },
  { key: 'snake_body', path: snakeBody },
  { key: 'snake_tail', path: snakeTail },
  { key: 'snake_head_gold', path: snakeHeadGold },
  { key: 'snake_body_gold', path: snakeBodyGold },
  { key: 'snake_tail_gold', path: snakeTailGold },
  { key: 'snake_head_red', path: snakeHeadRed },
  { key: 'snake_body_red', path: snakeBodyRed },
  { key: 'snake_tail_red', path: snakeTailRed },
  { key: 'fruit', path: fruit },
  { key: 'fruit_gold', path: fruitGold },
  { key: 'power_slow', path: powerSlow },
  { key: 'power_x3', path: powerX3 },
  { key: 'power_shield', path: powerShield },
  { key: 'stone', path: stone },
  { key: 'gear_magnet', path: gearMagnet },
  { key: 'gear_axe', path: gearAxe },
  { key: 'deco_lollipop', path: decoLollipop },
  { key: 'medal_gold', path: medalGold },
  { key: 'medal_silver', path: medalSilver },
  { key: 'medal_bronze', path: medalBronze },
];
