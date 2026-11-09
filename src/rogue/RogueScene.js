import Phaser from 'phaser';
import * as C from '../core/constants.js';
import { beep } from '../core/audio.js';
import { displayText } from '../ui/hud.js';
import { ClassicScene } from '../classic/ClassicScene.js';
import { DRAFT_LEVELS, rollOptions } from './buffs.js';
import { createDraft } from './draft.js';

// 无尽模式：经典规则底座 + 三选一构筑（5/10/.../40 级共 8 张）+ 狂热条 + 空格时停
// 差异：斧头 3 耐久用完消失；护盾只免死不截尾（1 秒无敌）；独立排行榜（mode=rogue）
export class RogueScene extends ClassicScene {
  constructor() {
    super('Rogue');
    this.mode = 'rogue';
  }

  reset() {
    this.draft?.destroy();
    this.draft = null;
    this.mods = {};
    this.ownedBuffs = [];
    this.frenzy = 0;
    this.frenzyT = 0;
    this.huntT = 0;
    this.echoT = 0;
    this.stopT = 0;
    this.skillCd = 0;
    this.axeCharges = 0;
    this.moltT = 45;
    this.shieldT = 90;
    this.goldRainCount = 0;
    this.draftedLevels = new Set();
    super.reset();
    this.effects.shield = 1;
    this.hud.setEffects(this.effects);
    this.refreshBuildBar();
  }

  create() {
    super.create();
    this.makeRogueHud();
  }

  showOverlay(name) {
    super.showOverlay(name);
    if (name === 'start') {
      this.overlayTitle.setText('贪吃蛇 · 无尽模式');
      this.overlayInfo.setText('每 5 级三选一强化，构筑你的流派\n5 级可解锁空格时停 · 连吃攒狂热条 · P 暂停');
    }
  }

  helpSections() {
    return [
      { heading: '无尽模式', color: '#b054c9', lines: [
        '每 5 级三选一强化，40 级后共 8 张成型',
        '连吃攒狂热条：满条 5 秒无双 = 双倍分 + 加速 + 无限盾斧',
        '时空掌控卡解锁空格时停（3 秒 / 20 秒 CD）',
        '开局 1 护盾 · 每 45 秒自动蛇蜕掉 2 节',
        '蛇身 40 节封顶，到顶吃果不再变长',
        '石头 45 秒自动碎裂 · 斧头 6 耐久 · 护盾免死不截尾',
      ] },
      ...super.helpSections(),
    ];
  }

  m(id) { return this.mods[id] || 0; }
  bestKey() { return `${C.BEST_KEY}_rogue`; }

  // ---- 构筑钩子 ----
  extraFoods() { return this.m('harvest'); }
  stepScale() {
    // 狂热不改动速度：保持手感一致
    return Math.pow(0.95, this.m('harvest')) * Math.pow(1.08, this.m('timeSlow'));
  }
  stoneScale() { return 0.7 * Math.pow(0.7, this.m('mason')) * Math.pow(2, this.m('gamble')); }
  stoneTtl() { return 45; }
  maxLength() { return 40; }
  scoreMultiplier() {
    return Math.pow(1.4, this.m('gamble')) * Math.pow(0.9, this.m('timeSlow'))
      * (this.frenzyT > 0 ? 2 : 1) * (this.huntT > 0 ? 2 : 1) * (this.echoT > 0 ? 1.3 : 1);
  }
  comboBonusExtra() {
    return (this.combo - 1) * this.m('comboAmp')
      + (this.combo >= 5 ? 30 * this.m('feast') : 0);
  }
  comboWindow() { return C.COMBO_WINDOW + 2 * this.m('comboMaster'); }
  goldenBase() { return C.GOLDEN_SCORE * Math.pow(2, this.m('goldRush')); }
  ttlScale() { return Math.pow(1.5, this.m('itemMaster')); }
  killMultiplier() { return Math.pow(2, this.m('hunter')); }
  enemySpawnScale() { return Math.pow(0.8, this.m('hunter')); }
  axeTrim(n) { return n + this.m('axeBoost'); }
  onEnemyKill() { if (this.m('huntRhythm')) this.huntT = 5; }
  onShieldSave() { this.selfInvuln = 1.0; }
  timeScale() { return this.stopT > 0 ? 0.5 : 1; }

  spawnGolden() {
    super.spawnGolden();
    if (this.golden) this.golden.ttl *= Math.pow(0.7, this.m('goldRush'));
  }

  useAxe() {
    // 狂热无双：无限斧子，无需装备、不扣耐久
    if (this.frenzyT > 0) return true;
    if (!this.isEquipped('axe') || this.axeCharges <= 0) return false;
    this.axeCharges--;
    if (this.m('axeRecycle') && Math.random() < 0.5) this.axeCharges++;
    if (this.axeCharges <= 0) {
      this.equips = this.equips.filter(t => t !== 'axe');
      this.hud.setEquips(this.equips);
      this.fx.floatText(this.snake[0].x, this.snake[0].y - 1, '斧头耗尽！', '#e2477f', true);
    }
    this.refreshBuildBar();
    return true;
  }

  applyPowerup(type) {
    if (type === 'shield') {
      this.effects.shield = (this.effects.shield || 0) + 1;
      return;
    }
    super.applyPowerup(type);
  }

  // 无尽装备可重复拾取：已装备斧头后再吃补耐久；满装后只刷斧头
  spawnGear() {
    if (C.EQUIP_TYPES.every(t => this.isEquipped(t))) {
      const spot = this.pickFreeSpot();
      if (!spot) return;
      this.gear = { x: spot.x, y: spot.y, type: 'axe', ttl: C.GEAR_LIFETIME * this.ttlScale() };
      this.fx.floatText(spot.x, spot.y - 0.6, '斧头补给！', '#2b8fd6');
      return;
    }
    super.spawnGear();
  }

  pickGear() {
    const type = this.gear?.type;
    if (type === 'axe' && this.isEquipped('axe')) {
      this.axeCharges += 6 + 4 * this.m('axeBoost');
      const { x, y } = this.gear;
      this.gear = null;
      this.fx.burst(x, y, [0x7ec8ff, 0xff6b9d, 0xffffff]);
      this.fx.floatText(x, y - 0.6, `耐久 +${6 + 4 * this.m('axeBoost')}`, '#e2477f', true);
      this.refreshBuildBar();
      return;
    }
    super.pickGear();
    if (type === 'axe') {
      this.axeCharges = 6 + 4 * this.m('axeBoost');
      this.refreshBuildBar();
    }
  }

  extendPickup(cells, head) {
    const ring = (r) => {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          cells.push({ x: (head.x + dx + C.COLS) % C.COLS, y: (head.y + dy + C.COLS) % C.COLS });
        }
      }
    };
    if (this.m('magnetField') && this.isEquipped('magnet')) ring(1);
    if (this.frenzyT > 0) ring(2);
  }

  onFoodEaten() {
    if (this.frenzyT <= 0) {
      this.frenzy += 8 * (this.m('frenzyCore') ? 1.5 : 1);
      if (this.frenzy >= 100) {
        this.frenzy = 0;
        this.frenzyT = 5 + 2 * this.m('frenzyPlus');
        this.fx.shockwave(this.snake[0].x, this.snake[0].y, '#b054c9');
        this.fx.floatText(this.snake[0].x, this.snake[0].y - 1, '狂热无双！', '#b054c9', true);
        beep(660, 0.12, 'triangle', 0.12, 1320);
      }
    }
    if (this.m('goldRain')) {
      this.goldRainCount++;
      if (this.goldRainCount >= 8) {
        this.goldRainCount = 0;
        if (!this.golden) this.spawnGolden();
      }
    }
  }

  onLevelUp(level) {
    if (this.state !== 'playing' || this.draftedLevels.has(level)) return;
    if (!DRAFT_LEVELS.includes(level) || this.ownedBuffs.length >= 8) return;
    const options = rollOptions(this.ownedBuffs.map(b => b.id));
    if (!options.length) return;
    this.draftedLevels.add(level);
    this.state = 'draft';
    this.draft = createDraft(this, {
      options,
      onPick: (b) => {
        this.draft = null;
        this.ownedBuffs.push(b);
        this.mods[b.id] = 1;
        if (b.id === 'shieldSupply') {
          this.effects.shield = 1;
          this.shieldT = 90;
        }
        if (b.id === 'axeBoost' && this.isEquipped('axe')) this.axeCharges += 4;
        this.state = 'playing';
        this.refreshBuildBar();
        this.fx.floatText(this.snake[0].x, this.snake[0].y - 1, `${b.name}！`, b.color, true);
      },
    });
  }

  onSkill() {
    if (!this.m('timeStop') || this.skillCd > 0) return;
    this.stopT = 3 + this.m('stopPlus');
    this.skillCd = 20 * Math.pow(0.75, this.m('stopCd'));
    this.fx.shockwave(this.snake[0].x, this.snake[0].y, '#7ec8ff');
    this.fx.floatText(this.snake[0].x, this.snake[0].y - 1, '时停！', '#2b8fd6', true);
    beep(880, 0.2, 'sine', 0.12, 220);
  }

  updateTimers(dt) {
    const hadStop = this.stopT > 0;
    super.updateTimers(dt);
    const sec = dt / 1000;
    if (this.combo === 0) this.frenzy = 0;
    if (this.skillCd > 0) this.skillCd = Math.max(0, this.skillCd - sec);
    if (this.stopT > 0) this.stopT = Math.max(0, this.stopT - sec);
    if (hadStop && this.stopT <= 0 && this.m('stopEcho')) this.echoT = 3;
    if (this.frenzyT > 0) {
      this.frenzyT = Math.max(0, this.frenzyT - sec);
      // 狂热无双：无限护盾
      this.effects.shield = 1;
    }
    if (this.huntT > 0) this.huntT = Math.max(0, this.huntT - sec);
    if (this.echoT > 0) this.echoT = Math.max(0, this.echoT - sec);
    // 无尽基础蛇蜕：每 45 秒掉 2 节；蛇蜕卡强化为多掉 2 节且 +50 分
    this.moltT -= sec;
    if (this.moltT <= 0) {
      this.moltT = 45;
      const trim = 2 + 2 * this.m('molt');
      if (this.snake.length > 2 + trim) {
        this.snake.splice(this.snake.length - trim, trim);
        this.prevSnake = this.snake.map(c => ({ x: c.x, y: c.y }));
        if (this.m('molt')) {
          this.score += 50;
          this.hud.setStats(this.score, this.best, this.level);
        }
        this.fx.floatText(this.snake[0].x, this.snake[0].y - 1,
          `蛇蜕 -${trim} 节${this.m('molt') ? ' +50' : ''}`, '#3f9a34');
      }
    }
    if (this.m('shieldSupply') && !this.effects.shield) {
      this.shieldT -= sec;
      if (this.shieldT <= 0) {
        this.effects.shield = 1;
        this.shieldT = 90;
      }
    }
    this.refreshFrenzyBar();
  }

  // ---- 构筑栏（右侧）/ 技能卡 + 狂热条（左侧贴纸，depth 20 压过装饰）----
  makeRogueHud() {
    const { width: W } = this.scale;
    this.sideHint?.destroy();
    this.buildTexts = [];

    // 左侧"无尽状态卡"：与 HUD 同宽（420），位于状态卡之下，整合时停 + 狂热
    const g = this.add.graphics().setDepth(4);
    g.fillStyle(0x9c7a48, 1);
    g.fillRoundedRect(48, 886, 420, 190, 24);
    g.fillGradientStyle(0xffffff, 0xffffff, 0xffeed6, 0xffeed6, 1);
    g.fillRoundedRect(40, 876, 420, 190, 24);
    g.lineStyle(5, 0x5a3210, 1);
    g.strokeRoundedRect(40, 876, 420, 190, 24);
    g.fillStyle(0xffffff, 0.75);
    g.fillRoundedRect(58, 885, 384, 14, 7);

    this.add.text(64, 898, '时停 [空格]', {
      fontFamily: 'sans-serif', fontSize: '28px', color: '#8a6a48', fontStyle: 'bold',
    }).setDepth(5);
    this.skillStateTxt = this.add.text(436, 894, '', {
      fontFamily: 'sans-serif', fontSize: '34px', color: '#2b8fd6', fontStyle: 'bold',
    }).setOrigin(1, 0).setDepth(5);

    this.add.text(64, 956, '狂热', {
      fontFamily: 'sans-serif', fontSize: '26px', color: '#8a6a48', fontStyle: 'bold',
    }).setDepth(5);
    this.frenzyTxt = this.add.text(436, 958, '', {
      fontFamily: 'sans-serif', fontSize: '26px', color: '#5a3210', fontStyle: 'bold',
    }).setOrigin(1, 0).setDepth(5);
    this.frenzyBg = this.add.graphics().setDepth(5);
    // 狂热全屏金色脉冲边框
    this.frenzyGlow = this.add.graphics().setDepth(9);
    this.frenzyGlow.lineStyle(26, 0xffc933, 1);
    this.frenzyGlow.strokeRect(13, 13, this.scale.width - 26, this.scale.height - 26);
    this.frenzyGlow.setAlpha(0);
    this.refreshBuildBar();
    this.refreshFrenzyBar();
  }

  refreshBuildBar() {
    if (!this.buildTexts) return;
    for (const t of this.buildTexts) t.destroy();
    this.buildTexts = [];
    const { width: W } = this.scale;
    const x = W - 420;
    let y = 196;
    for (const b of this.ownedBuffs) {
      const dot = this.add.graphics().setDepth(5);
      dot.fillStyle(Phaser.Display.Color.HexStringToColor(b.color).color, 1);
      dot.fillRoundedRect(x + 24, y + 8, 14, 34, 7);
      this.buildTexts.push(dot);
      this.buildTexts.push(this.add.text(x + 52, y, b.name, {
        fontFamily: 'sans-serif', fontSize: '30px', color: '#5a3210', fontStyle: 'bold',
      }).setDepth(5));
      this.buildTexts.push(this.add.text(x + 52, y + 40, b.desc, {
        fontFamily: 'sans-serif', fontSize: '22px', color: '#8a6a40',
        wordWrap: { width: 300 },
      }).setDepth(5));
      y += 92;
    }
    if (!this.ownedBuffs.length) {
      this.buildTexts.push(this.add.text(x + 24, y + 20, '5 级第一次三选一\n构筑你的流派', {
        fontFamily: 'sans-serif', fontSize: '28px', color: '#8a6a40', lineSpacing: 10,
      }).setDepth(5));
    }
    if (this.isEquipped?.('axe')) {
      this.buildTexts.push(this.add.text(x + 24, 920, `斧头耐久 ${this.axeCharges}`, {
        fontFamily: 'sans-serif', fontSize: '30px', color: '#e2477f', fontStyle: 'bold',
      }).setDepth(5));
    }
  }

  refreshFrenzyBar() {
    if (!this.frenzyBg) return;
    const x = 64;
    const y = 1000;
    const w = 372;
    this.frenzyBg.clear();
    this.frenzyBg.fillStyle(0xe8d8b8, 1);
    this.frenzyBg.fillRoundedRect(x, y, w, 30, 12);
    this.frenzyBg.lineStyle(3, 0x5a3210, 0.7);
    this.frenzyBg.strokeRoundedRect(x, y, w, 30, 12);
    const ratio = this.frenzyT > 0 ? this.frenzyT / (5 + 2 * this.m('frenzyPlus')) : this.frenzy / 100;
    if (ratio > 0) {
      this.frenzyBg.fillStyle(this.frenzyT > 0 ? 0xb054c9 : 0xffc933, 1);
      this.frenzyBg.fillRoundedRect(x + 3, y + 3, Math.max(14, (w - 6) * Math.min(1, ratio)), 24, 10);
    }
    this.frenzyTxt.setText(this.frenzyT > 0
      ? `${this.frenzyT.toFixed(1)}s ×2`
      : `${Math.floor(this.frenzy)}/100`);
    this.frenzyGlow?.setAlpha(this.frenzyT > 0 ? 0.55 + Math.sin(this.foodPulse * 6) * 0.35 : 0);
    if (this.skillStateTxt) {
      if (!this.m('timeStop')) {
        this.skillStateTxt.setText('未解锁');
        this.skillStateTxt.setColor('#7a8a99');
      } else if (this.stopT > 0) {
        this.skillStateTxt.setText(`时停 ${this.stopT.toFixed(1)}s`);
        this.skillStateTxt.setColor('#b054c9');
      } else if (this.skillCd > 0) {
        this.skillStateTxt.setText(`${Math.ceil(this.skillCd)}s`);
        this.skillStateTxt.setColor('#e8721c');
      } else {
        this.skillStateTxt.setText('就绪！');
        this.skillStateTxt.setColor('#2b8fd6');
      }
    }
  }
}
