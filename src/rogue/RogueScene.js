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
    this.moltT = 60;
    this.shieldT = 90;
    this.goldRainCount = 0;
    super.reset();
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
      this.overlayInfo.setText('每 5 级三选一强化，构筑你的流派\n空格 时停 · 连吃攒狂热条 · P 暂停');
    }
  }

  m(id) { return this.mods[id] || 0; }
  bestKey() { return `${C.BEST_KEY}_rogue`; }

  // ---- 构筑钩子 ----
  extraFoods() { return this.m('harvest'); }
  stepScale() {
    return Math.pow(0.95, this.m('harvest')) * Math.pow(1.08, this.m('timeSlow'))
      * (this.frenzyT > 0 ? 1.5 : 1);
  }
  stoneScale() { return Math.pow(0.7, this.m('mason')) * Math.pow(2, this.m('gamble')); }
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
    if (!this.isEquipped('axe') || this.axeCharges <= 0) return false;
    this.axeCharges--;
    if (this.m('axeRecycle') && Math.random() < 0.3) this.axeCharges++;
    if (this.axeCharges <= 0) {
      this.equips = this.equips.filter(t => t !== 'axe');
      this.hud.setEquips(this.equips);
      this.fx.floatText(this.snake[0].x, this.snake[0].y - 1, '斧头耗尽！', '#e2477f', true);
    }
    this.refreshBuildBar();
    return true;
  }

  pickGear() {
    const type = this.gear?.type;
    super.pickGear();
    if (type === 'axe') {
      this.axeCharges = 3 + 2 * this.m('axeBoost');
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
        this.fx.floatText(this.snake[0].x, this.snake[0].y - 1, '狂热！双倍分 + 磁吸', '#b054c9', true);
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
    if (!DRAFT_LEVELS.includes(level) || this.ownedBuffs.length >= 8) return;
    const options = rollOptions(this.ownedBuffs.map(b => b.id));
    if (!options.length) return;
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
        if (b.id === 'axeBoost' && this.isEquipped('axe')) this.axeCharges += 2;
        this.state = 'playing';
        this.refreshBuildBar();
        this.fx.floatText(this.snake[0].x, this.snake[0].y - 1, `${b.name}！`, b.color, true);
      },
    });
  }

  onSkill() {
    if (this.skillCd > 0) return;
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
    if (this.frenzyT > 0) this.frenzyT = Math.max(0, this.frenzyT - sec);
    if (this.huntT > 0) this.huntT = Math.max(0, this.huntT - sec);
    if (this.echoT > 0) this.echoT = Math.max(0, this.echoT - sec);
    if (this.m('molt')) {
      this.moltT -= sec;
      if (this.moltT <= 0) {
        this.moltT = 60;
        if (this.snake.length > 4) {
          this.snake.splice(this.snake.length - 2, 2);
          this.prevSnake = this.snake.map(c => ({ x: c.x, y: c.y }));
          this.score += 50;
          this.hud.setStats(this.score, this.best, this.level);
          this.fx.floatText(this.snake[0].x, this.snake[0].y - 1, '蛇蜕 -2 节 +50', '#3f9a34');
        }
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

  // ---- 构筑栏 / 狂热条 / 时停 CD ----
  makeRogueHud() {
    const { width: W } = this.scale;
    this.buildTexts = [];
    this.buildTitle = displayText(this, W - 420 + 156, 640, '本局构筑', 36).setOrigin(0.5).setDepth(4);
    this.frenzyBg = this.add.graphics().setDepth(4);
    this.frenzyTxt = displayText(this, W / 2, this.oy + this.boardPx + 52, '', 32).setOrigin(0.5).setDepth(4);
    this.skillTxt = displayText(this, W - 420 + 156, 600, '', 32).setOrigin(0.5).setDepth(4);
    this.refreshBuildBar();
  }

  refreshBuildBar() {
    if (!this.buildTexts) return;
    for (const t of this.buildTexts) t.destroy();
    this.buildTexts = [];
    const { width: W } = this.scale;
    const lines = this.ownedBuffs.map(b => `${b.name}`);
    if (this.isEquipped?.('axe')) lines.push(`斧头耐久 ${this.axeCharges}`);
    lines.slice(0, 10).forEach((s, i) => {
      const t = this.add.text(W - 420 + 40, 700 + i * 40, s, {
        fontFamily: 'sans-serif', fontSize: '28px', color: '#5a3210',
      }).setDepth(4);
      this.buildTexts.push(t);
    });
  }

  refreshFrenzyBar() {
    if (!this.frenzyBg) return;
    const { width: W } = this.scale;
    const x = this.ox;
    const y = this.oy + this.boardPx + 30;
    const w = this.boardPx;
    this.frenzyBg.clear();
    this.frenzyBg.fillStyle(0x5a3210, 0.85);
    this.frenzyBg.fillRoundedRect(x - 4, y - 4, w + 8, 24, 12);
    const ratio = this.frenzyT > 0 ? this.frenzyT / (5 + 2 * this.m('frenzyPlus')) : this.frenzy / 100;
    if (ratio > 0) {
      this.frenzyBg.fillStyle(this.frenzyT > 0 ? 0xb054c9 : 0xffc933, 1);
      this.frenzyBg.fillRoundedRect(x, y, Math.max(12, w * Math.min(1, ratio)), 16, 8);
    }
    this.frenzyTxt.setText(this.frenzyT > 0 ? `狂热中 ${this.frenzyT.toFixed(1)}s · 双倍分` : '狂热条');
    this.skillTxt?.setText(this.stopT > 0 ? '时停中！' : this.skillCd > 0 ? `时停 ${Math.ceil(this.skillCd)}s` : '空格 时停就绪');
  }
}
