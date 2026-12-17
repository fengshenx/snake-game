import { COLS } from '../core/constants.js';
import { distance } from './combat.js';
import { blessings, offers } from './cards.js';

export const relics = {
  feather: ['凤凰之羽', '致命伤自动复活，回复全部生命。'],
  glass: ['永恒沙漏', '重置幽灵、回溯和蛇魂的冷却。'],
  gem: ['神圣水晶', '获得 5 秒无敌。'],
  clover: ['四叶草', '下一次概率判定必定成功。'],
  crown: ['蛇神王冠', '额外选择一种传说祝福，不占技能槽。'],
  spring: ['生命之泉', '立即恢复两颗心，不受回血冷却影响。'],
  void: ['虚空宝石', '传送到开阔处，短暂无敌。'],
  dice: ['命运骰子', '在升级选卡时重新抽取三个选项。'],
};
const common = ['spring', 'void', 'dice', 'glass'];
const rare = ['feather', 'gem', 'clover', 'crown'];
const choose = (pool) => pool[Math.floor(Math.random() * pool.length)];

export class Survival {
  constructor(g) {
    this.g = g;
    this.hp = this.max = 3;
    this.bag = [null, null];
    this.awaitChest = 14;
    this.nextRecovery = this.nextConvert = this.nextEliteChest = 0;
    this.drops = [];
    this.history = [];
    this.cool = { ghost: 0, rewind: 0, soul: 0 };
    this.healIn = 60;
    this.saves = this.lucky = this.drain = this.heartbeat = 0;
    this.frozen = this.hurt = this.ghost = this.soul = 0;
    this.insurance = false;
    this.insuredAt = 0;
    this.nextDrain = this.nextInsurance = this.nextSurge = 0;
    this.usedPhoenix = false;
    this.rewindPending = null;
  }
  notify(text, duration = 2) {
    this.g.notice = text;
    this.g.noticeT = duration;
  }
  get critical() {
    return this.hp === 1 && !this.soul;
  }
  get protected() {
    return this.g.selfInvuln > 0 || this.soul > 0 || !!this.g.frenzy;
  }
  get counter() {
    return this.critical && this.g.rank('counter');
  }
  protect(sec) {
    this.g.selfInvuln = Math.max(this.g.selfInvuln, sec);
  }
  roll(chance) {
    if (this.lucky > 0) {
      this.lucky--;
      return true;
    }
    return Math.random() < chance;
  }
  get recoveryDelay() {
    return Math.min(45, 12 + Math.floor(this.g.elapsed / 60) * 5);
  }
  get recoveryLeft() {
    return Math.max(0, this.nextRecovery - this.g.elapsed);
  }
  // Passive sources share a recovery window. A saved potion still works in an emergency.
  recover(n) {
    if (!n || this.recoveryLeft) return 0;
    const gain = this.heal(n);
    if (gain) this.nextRecovery = this.g.elapsed + this.recoveryDelay;
    return gain || 0;
  }
  heal(n) {
    if (!n || this.soul || this.hp >= this.max) return;
    const g = this.g,
      p = g.snake[0];
    const gain = Math.min(n, this.max - this.hp);
    this.hp += gain;
    g.combat.effect('heal', p, null, 2.4);
    g.fx.floatText(p.x, p.y, '回复 ' + gain + ' 颗心');
    g.fx.cue('heal');
    return gain;
  }
  // Snapshot positions only. Rewinding never restores spent items, score or cooldowns.
  remember() {
    const g = this.g;
    if (!g.rank('rewind') || this.soul) return;
    while (this.history.length && this.history[0].time < g.elapsed - 5.5) this.history.shift();
    if (this.history.length && g.elapsed - this.history.at(-1).time < 0.22) return;
    this.history.push({ time: g.elapsed, snake: g.snake.slice(), dir: g.dir });
  }
  safe(p) {
    const g = this.g;
    return (
      !g.stones.some((s) => distance(p, s) <= 1) &&
      !g.enemies.list.some((e) => e.cells?.some((c) => distance(c, p) <= 1)) &&
      !g.enemies.blasts.some((b) => distance(b, p) <= b.radius)
    );
  }
  relocate() {
    const g = this.g,
      s = this.rewindPending;
    if (!s) return;
    this.rewindPending = null;
    g.combat.effect('pull', g.snake[0], s.snake[0]);
    g.snake = s.snake;
    g.prevSnake = s.snake.slice();
    g.dir = s.dir;
    g.clearTurns();
    this.history = [];
  }
  rescue(label, sec = 2) {
    this.saves++;
    this.hp = Math.max(1, this.hp);
    this.protect(sec);
    this.notify(label);
    this.g.fx.cue('revive');
    this.g.combat.effect('heal', this.g.snake[0], null, 4);
  }
  revive() {
    const g = this.g;
    const feather = this.bag.indexOf('feather');
    const phoenix = g.rank('phoenix') && !this.usedPhoenix;
    if (!phoenix && feather < 0) return false;
    if (phoenix) this.usedPhoenix = true;
    else this.bag[feather] = null;
    this.hp = this.max;
    for (const e of g.enemies.list)
      if (e.alive && e.cells.some((p) => distance(p, g.snake[0]) <= 3)) e.reset(3);
    g.stones = g.stones.filter((p) => p.nest || distance(p, g.snake[0]) > 3);
    this.rescue(phoenix ? '凤凰涅槃 · 满血复活' : '凤凰之羽 · 满血复活', 3);
    return true;
  }
  lethal() {
    const g = this.g;
    if (g.rank('dodge') && this.roll(0.15 + 0.05 * g.rank('dodge'))) return this.rescue('幸运闪避');
    if (this.insurance) {
      this.insurance = false;
      this.nextInsurance = g.elapsed + 75;
      return this.rescue('死亡保险 · 抵挡致命伤');
    }
    if (g.rank('ghost') && !this.cool.ghost) {
      this.cool.ghost = 60;
      this.ghost = 4 + g.rank('ghost');
      return this.rescue('幽灵之躯 · 自由穿行', this.ghost);
    }
    if (g.rank('rewind') && !this.cool.rewind) {
      const snap = this.history.find((h) => this.safe(h.snake[0]));
      if (snap) {
        this.cool.rewind = 100 - 10 * g.rank('rewind');
        this.rewindPending = snap;
        return this.rescue('时间回溯');
      }
    }
    const cost = 90 - 10 * g.rank('convert');
    if (g.rank('convert') && g.energy >= cost && g.elapsed >= this.nextConvert) {
      g.energy -= cost;
      this.nextConvert = g.elapsed + 60;
      return this.rescue('生命转化 · 消耗 ' + cost + '% 狂热');
    }
    if (g.rank('soul') && !this.cool.soul) {
      this.soul = 8;
      this.goal = 6 - g.rank('soul');
      this.cool.soul = 90;
      g.enemies.reinforce(7, 'tiny');
      g.fx.cue('soul');
      this.notify('不灭蛇魂 · 击败敌蛇复活');
      return;
    }
    if (!this.revive()) g.gameOver();
  }
  hit(reason) {
    const g = this.g;
    if (g.state !== 'playing' || this.protected) return;
    if (g.effects.shield) {
      g.effects.shield = 0;
      this.protect(1);
      g.shieldBreakFx(g.snake[0].x, g.snake[0].y);
      g.hud.setEffects(g.effects);
      return;
    }
    this.reason = reason;
    this.hp--;
    this.hurt = 0.45;
    this.protect(1.35 + (g.rank('nimble') ? 0.5 + 0.5 * g.rank('nimble') : 0));
    g.hitStop = 105;
    g.fx.cue('hurt');
    if (g.rank('shed')) g.snake.length = Math.max(3, g.snake.length - 3 - 3 * g.rank('shed'));
    if (g.rank('frost')) this.frozen = 3 + g.rank('frost');
    if (g.rank('resonance')) this.retaliate = true;
    if (!this.hp) return this.lethal();
    const surge = this.critical && g.rank('surge') && g.elapsed >= this.nextSurge;
    if (surge) {
      g.energy = 100;
      this.nextSurge = g.elapsed + 50;
    }
    this.notify(
      this.critical ? (surge ? '绝境爆发 · 狂热就绪' : '最后一颗心！') : reason + ' · 失去一颗心',
      1.35,
    );
  }
  killed(p) {
    const g = this.g;
    if (this.soul) {
      if (--this.goal === 0) {
        this.soul = 0;
        this.hp = Math.min(2, this.max);
        this.rescue('蛇魂重生！', 3);
      }
      return;
    }
    if (
      g.rank('drain') &&
      !this.recoveryLeft &&
      g.elapsed >= this.nextDrain &&
      ++this.drain >= 19 - 3 * g.rank('drain')
    ) {
      this.drain = 0;
      if (this.recover(1)) this.nextDrain = g.elapsed + 18;
    }
    if (this.counter && !this.recoveryLeft && this.roll(0.04 + 0.02 * this.counter))
      this.drop(p, 'heart');
  }
  drop(p, type = 'chest') {
    if (this.drops.length >= 5 || this.drops.some((d) => distance(d, p) === 0)) return;
    this.drops.push({ x: p.x, y: p.y, type, ttl: type === 'heart' ? 9 : 15 });
    if (type === 'chest') this.g.fx.cue('chest');
  }
  collect() {
    const g = this.g,
      head = g.snake[0];
    for (const d of this.drops) {
      const r = distance(head, d);
      if (d.type === 'heart') {
        if (!this.soul && this.hp < this.max && r <= g.combat.radius) {
          if (this.recover(1)) d.ttl = 0;
        }
      } else if (!r) {
        const slot = this.bag.indexOf(null);
        if (slot < 0) {
          this.notify('神器已满 · 使用后再来');
          continue;
        }
        d.ttl = 0;
        const pool = this.roll(0.22 + 0.08 * g.rank('luck')) ? rare : common;
        const id = choose(
          pool.filter((id) =>
            id === 'crown'
              ? !this.bag.includes('crown') && blessings.some((c) => !g.rank(c.id))
              : id !== 'glass' || Object.keys(this.cool).some((k) => g.rank(k)),
          ),
        );
        this.bag[slot] = id;
        if (g.rank('renew')) this.recover(1);
        this.notify(
          '获得 ' +
            relics[id][0] +
            ' · ' +
            (id === 'feather' ? '自动' : id === 'dice' ? '选卡时使用' : slot ? 'E' : 'Q'),
        );
        g.fx.cue('record');
        g.combat.effect('crush', head, null, 3);
      }
    }
    this.drops = this.drops.filter((d) => d.ttl > 0);
  }
  use(slot) {
    const g = this.g,
      id = this.bag[slot];
    if (!id) return false;
    if (id === 'dice' && g.state === 'draft' && !g.gift) {
      g.options = offers(g.ranks, g.level, Math.random, g.options);
    } else {
      if (g.state !== 'playing') return false;
      if (id === 'feather' || id === 'dice') {
        this.notify(relics[id][1]);
        return false;
      }
      if (id === 'spring') {
        if (this.soul || this.hp >= this.max) {
          this.notify('当前无法回血');
          return false;
        }
        this.heal(2);
      }
      if (id === 'glass') {
        if (!Object.values(this.cool).some(Boolean)) {
          this.notify('救命技能均已就绪');
          return false;
        }
        for (const key of Object.keys(this.cool)) this.cool[key] = 0;
      }
      if (id === 'gem') this.protect(5);
      if (id === 'clover') this.lucky += 1;
      if (id === 'void') {
        const safe = [];
        for (let x = 0; x < COLS; x++)
          for (let y = 0; y < COLS; y++)
            if (!g.isOccupied(x, y) && this.safe({ x, y })) safe.push({ x, y });
        const to = safe.length ? choose(safe) : g.pickFreeSpot();
        if (!to) return false;
        const from = g.snake[0];
        this.rewindPending = {
          snake: g.snake.map((c) => ({
            x: (c.x + to.x - from.x + COLS) % COLS,
            y: (c.y + to.y - from.y + COLS) % COLS,
          })),
          dir: g.dir,
        };
        this.relocate();
        this.protect(2.5);
      }
      if (id === 'crown') {
        if (this.soul) {
          this.notify('先完成蛇魂挑战');
          return false;
        }
        g.gift = true;
        g.options = blessings.filter((c) => !g.rank(c.id));
        g.state = 'draft';
      }
    }
    this.bag[slot] = null;
    this.notify('使用 ' + relics[id][0]);
    g.fx.cue('event');
    return true;
  }
  tick(sec) {
    const g = this.g;
    this.relocate();
    for (const k in this.cool) this.cool[k] = Math.max(0, this.cool[k] - sec);
    for (const k of ['hurt', 'ghost', 'frozen']) this[k] = Math.max(0, this[k] - sec);
    if (this.soul) {
      if ((this.soul -= sec) <= 0) {
        this.soul = 0;
        this.reason = '蛇魂挑战超时';
        if (!this.revive()) return g.gameOver();
      } else if (g.enemies.count < this.goal) g.enemies.reinforce(this.goal - g.enemies.count, 'tiny');
    }
    if (this.critical && (this.heartbeat -= sec) <= 0) {
      this.heartbeat = 1.05;
      g.fx.cue('heartbeat');
    }
    if (g.rank('regen') && !this.recoveryLeft && (this.healIn -= sec) <= 0) {
      this.healIn = 68 - 8 * g.rank('regen');
      this.recover(1);
    }
    if (g.combo === 0) this.insuredAt = 0;
    if (g.rank('insurance') && g.elapsed >= this.nextInsurance && g.combo >= this.insuredAt + 30) {
      this.insuredAt = g.combo;
      this.insurance = true;
    }
    this.drops = this.drops.filter((d) => (d.ttl -= sec) > 0);
    if ((this.awaitChest -= sec) <= 0) {
      const p = g.pickFreeSpot();
      if (p) this.drop(p);
      this.awaitChest = 43 + Math.random() * 14;
    }
  }
}
