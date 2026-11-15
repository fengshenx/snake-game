> 项目: snake-game
> 类型: 工程
> 状态: active
> 最后活动: 2026-11-09
> 摘要: Phaser 4 贪吃蛇网页游戏，经典模式可玩（黑/金/红三敌蛇+排行榜+颁奖仪式），肉鸽模式开发中（决策 0003）

# 贪吃蛇网页游戏

Phaser 4 工程（Vite 构建，单 HTML 产物）。2026-10-09 由 `game/` 移入本项目层。

## 当前状态

- 经典模式可玩；美术 Angry Birds 风两轮回合成型（AI sprite sheet + defringe 管线，目标样式见 `docs/design.md`）
- 小黑蛇（AI 敌蛇）：4 节、躲避玩家、绕开道具与石头；撞玩家身体即死，头碰头比长度，斧头可劈；击杀 +200（数值见 `src/core/constants.js` ENEMY_*）
- 已修：尸体残留 / 尾巴异常 / 三倍图标

## 下一步

- 肉鸽模式 MVP：首页双入口（经典/肉鸽）、升级三选一 Buff、约 13 个 Buff、本局构筑栏；闯关路线已废弃（决策 0003）

## 待办

- 粗描边版 sprite sheet 生成两次超时未完成，暂用第一版帧；生成服务恢复后重跑 `tools/slice_sheet.py`（目标样式见 `docs/design.md` §10）
- 皮肤解锁：按历史最高分解锁小蛇配色（候选功能，2026-11-12 自种子库迁入）

## 目录

| 目录/文件 | 作用 |
|---|---|
| `src/` | 游戏源码 |
| `public/`、`asset-sources/` | 运行资源与素材源（sprite sheet 原图） |
| `tools/` | 切图与去边管线（`slice_sheet.py` 等） |
| `docs/design.md` | 美术与 UI 设计系统（真源） |
| `legacy/` | 旧版实现 |
| `dist/` | 构建产物 |
