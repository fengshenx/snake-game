import { BEST_KEY, COLS } from '../core/constants.js';
import { cards, limits, offers, schools } from './cards.js';
import { Combat, distance } from './combat.js';
import { Trial } from './trial.js';
import { Director } from './events.js';
import { Horde } from './horde.js';
import { Survival } from './survival.js';

export const withEndless = (Base) =>
  class extends Base {
    bestKey() {
      return BEST_KEY + '_rogue';
    }
    resetRound() {
      this.mode = 'rogue';
      this.core = null;
      this.buildVersion = 0;
      this.nextDraft = 0;
      this.lastBurst = -1;
      this.ranks = {};
      this.kills = this.xp = this.energy = this.elapsed = this.mastery = 0;
      this.frenzy = null;
      this.chargeBudget = 40;
      this.hunt = this.charges = this.recharge = 0;
      this.guard = 50;
      this.molt = 45;
      this.life = new Survival(this);
      this.gift = false;
      this.enemies = new Horde(this);
      this.director = new Director(this);
      this.trial = new Trial(this);
      this.combat = new Combat(this);
      super.resetRound();
      this.effects.shield = 1;
      this.hud.setEffects(this.effects);
      // Leave a safe opening lane and a guaranteed early chance to see the core power.
      this.foods = this.foods.filter(
        (p) => (p.y !== 12 || p.x < 13 || p.x > 18) && !(p.x === 17 && p.y === 11),
      );
      this.foods.push({ x: 15, y: 12 });
      this.stones.push({ x: 17, y: 11, ttl: 45 });
      for (let i = 0; i < 15 && this.stones.length < 12; i++) {
        const p = this.pickFreeSpot();
        if (p && distance(p, this.snake[0]) > 4 && p.y !== 12) this.stones.push({ ...p, ttl: 45 });
      }
    }
    rank(id) {
      return Math.min(this.ranks[id] || 0, limits[id] || 1);
    }
    get need() {
      return Math.min(260, 25 + (this.level - 1) * 14);
    }
    learn(id) {
      const card = cards[id];
      this.buildVersion++;
      if (!this.core) {
        this.core = id;
        this.furyColor = parseInt(schools[id].color.slice(1), 16);
      }
      if (this.ranks[id]) this.mastery++;
      this.ranks[id] = (this.ranks[id] || 0) + 1;
      if ((id === 'crush' || id === 'pull') && this.ranks[id] <= limits[id]) {
        const type = id === 'pull' ? 'magnet' : 'axe';
        if (!this.equips.includes(type)) this.equips.push(type);
        if (this.gear?.type === type) this.gear = null;
        if (id === 'crush') this.charges = this.ranks[id] === 1 ? 6 : Math.min(6, this.charges + 3);
      }
      this.gift = false;
      if (id === 'armor' && this.ranks[id] <= limits.armor) {
        this.life.max++;
        this.life.heal(1);
      }
      if (id === 'regen') this.life.healIn = Math.min(this.life.healIn, 68 - 8 * this.rank('regen'));
      if (id === 'sanctuary') this.life.heal(1);
      if (id === 'guard' && this.ranks[id] <= limits.guard) {
        this.effects.shield = 1;
        this.guard = 53 - 3 * this.rank('guard');
      }
      if (id === 'orchard') this.scatter(this.ranks[id] === 1 ? 3 : 2);
      if (id === 'vein') this.director.rocks = 0;
      this.hud.setEffects(this.effects);
      this.notice = card.name + ' · Lv.' + this.ranks[id];
      this.noticeT = 1.7;
      if (this.buildVersion > 1) this.fx.cue(card.pair ? 'record' : 'event');
    }
    stats() {
      this.best = Math.max(this.best, this.score);
      this.hud.setStats(this.score, this.best, this.level);
    }
    charge(xp, energy) {
      this.xp += xp;
      if (this.frenzy) return;
      // A burst can fill part of the meter. Sustained combos still need time
      // outside frenzy, even when a single cascade clears most of the board.
      const accepted = Math.min(energy, this.chargeBudget);
      this.chargeBudget -= accepted;
      this.energy = Math.min(100, this.energy + accepted * (this.rank('fever') ? 1.2 : 1));
    }
    raging(id) {
      return !!this.frenzy && this.core === id;
    }
    unleash() {
      if (this.state !== 'playing' || this.energy < 100 || this.frenzy) return;
      const duration = 5 + 0.5 * this.rank('fever');
      this.energy = 0;
      this.chargeBudget = 0;
      // Survival.protected follows frenzy.left, including time spent absorbing a trial.
      this.hitStop = Math.max(this.hitStop, 95);
      this.frenzy = {
        goal: this.furyTarget,
        beat: 0.35,
        duration,
        left: duration,
        start: this.score,
        kills: 0,
        rocks: 0,
        fruit: 0,
      };
      this.fx.cue('rage');
      this.fx.cue(this.core);
      this.combat.effect(this.core, this.snake[0], null, 6);
      const head = this.snake[0];
      this.fx.shockwave(head.x, head.y, schools[this.core].color);
      this.noticeT = 0;
    }
    scoreMultiplier() {
      return (
        (1 + this.mastery * 0.05) *
        (this.frenzy ? 2 : 1) *
        (this.hunt > 0 ? 2 : 1) *
        (this.director.id === 'treasure' ? 2 : 1)
      );
    }
    onFoodEaten() {
      this.charge(2, 13);
    }
    enemyContact(e, head) {
      if (e.phased || this.life.ghost) return;
      if (this.frenzy || this.life.soul || this.life.frozen) return e.kill(true);
      if (this.useAxe()) return e.hit ? e.hit() : e.onAxe(this.snake[0]);
      if (head && !e.kind && this.snake.length > e.cells.length) return e.kill(true);
      if (!this.life.protected) {
        this.life.hit('撞上' + e.cfg.name);
        if (this.state === 'playing' && e.alive) e.reset(3);
      }
    }
    onEnemyKill(p = this.snake[0]) {
      this.life.killed(p);
      this.kills++;
      this.charge(2, 7);
      if (this.frenzy) this.frenzy.kills++;
      if (this.rank('hunt')) this.hunt = 4 + this.rank('hunt') * 2;
    }
    onShieldSave() {
      this.selfInvuln = 1;
    }
    maxLength() {
      return 60;
    }
    extraFoods() {
      return 3 + (this.rank('orchard') ? 1 + this.rank('orchard') * 2 : 0);
    }
    enemySpawnScale() {
      return Math.max(0.4, 0.85 - this.elapsed / 650);
    }
    stoneTtl() {
      return 45;
    }
    pickFreeSpot() {
      // Sparse boards normally need just one random probe, even with 24 rivals.
      for (let i = 0; i < 12; i++) {
        const x = Math.floor(Math.random() * COLS),
          y = Math.floor(Math.random() * COLS);
        if (!this.isOccupied(x, y)) return { x, y };
      }
      return super.pickFreeSpot();
    }
    get chargeRate() {
      // Quick opening, then leave time to steer between clears.
      return Math.max(4, 8 - Math.max(0, this.elapsed - 60) / 60);
    }
    get furyTarget() {
      const kills = 8 + Math.min(32, Math.floor(this.elapsed / 60) * 3);
      return this.rank('sanctuary') ? Math.ceil(kills * 0.7) : kills;
    }
    scatter(n) {
      for (let i = 0; i < n && this.foods.length < 36; i++) {
        const p = this.pickFreeSpot();
        if (!p) break;
        this.foods.push(p);
      }
    }
    // In endless, time sets speed, experience sets level and fruit sets length.
    growLevel() {}
    stoneScale() {
      return 0;
    }
    useAxe(st) {
      if (st?.nest || this.frenzy) return true;
      if (this.life.ghost || this.life.soul) return false;
      if (!this.charges) return false;
      this.charges--;
      if (!this.charges && !this.rank('crush')) {
        this.equips = this.equips.filter((t) => t !== 'axe');
        this.hud.setEffects(this.effects);
      }
      return true;
    }
    extendPickup(cells, head) {
      this.combat.extend(cells, head);
    }
    onStoneBroken(st) {
      this.combat.break(st, 'axe');
    }
    rewardFx(items, head, interval) {
      const compact = items.length > 4 || this.elapsed - this.lastBurst < 0.45;
      if (compact) {
        // Batch dense pickup trails in the board layer instead of creating a
        // new set of animated DOM particles for each item in the chain.
        for (const item of items) if (distance(item, head)) this.combat.effect('pull', item, head);
        this.combat.effect('dust', head);
      } else this.lastBurst = this.elapsed;
      this.fx.pickups(items, head, this.combo, interval, compact);
      if (this.frenzy) this.frenzy.fruit += items.filter((i) => i.gain).length;
      this.combat.pickups(items, head);
    }
    step() {
      this.life.remember();
      this.combat.begin();
      const before = this.snake[0];
      super.step();
      if (this.state === 'playing' && before !== this.snake[0]) {
        this.life.collect();
        this.combat.move();
      }
    }
    updateTimers(dt) {
      super.updateTimers(dt);
      const sec = dt / 1000;
      if (this.state !== 'playing') return;
      this.elapsed += sec;
      this.life.tick(sec);
      if (this.state !== 'playing') return;
      if (!this.frenzy) this.chargeBudget = Math.min(40, this.chargeBudget + this.chargeRate * sec);
      this.xp += sec;
      this.hunt = Math.max(0, this.hunt - sec);
      this.noticeT = Math.max(0, (this.noticeT || 0) - sec);
      this.stepMs = Math.max(96, 230 - Math.floor(this.elapsed / 12) * 5);
      this.combat.tick(sec);
      this.trial.tick(sec);
      if (this.state !== 'playing') return;
      this.director.tick(sec);
      if (this.rank('guard') && !this.effects.shield && (this.guard -= sec) <= 0) {
        this.effects.shield = 1;
        this.guard = 53 - 3 * this.rank('guard');
      }
      if (this.rank('crush') && this.charges < 6 && (this.recharge += sec) >= 6 - this.rank('crush')) {
        this.recharge = 0;
        this.charges++;
      }
      if ((this.molt -= sec) <= 0) {
        this.molt = 45;
        if (this.snake.length > 5) this.snake.splice(-2);
      }
      if (this.frenzy) {
        const f = this.frenzy;

        f.left -= sec;
        if (f.left > 0 && (f.beat -= sec) <= 0) {
          f.beat = 0.85;
          this.enemies.reinforce(2, 'tiny', null, true);
          this.fx.cue(this.core);
        }
        if (f.left <= 0) {
          this.combat.begin();
          this.combat.area(this.snake[0], 5, this.core);
          this.combat.effect(this.core, this.snake[0], null, 8);
          this.combat.finish();
          for (const e of this.enemies.pack) if (e.alive && e.temporary) e.reset(0);
          const healed = f.kills >= f.goal && this.life.recover(1);
          this.fx.shockwave(this.snake[0].x, this.snake[0].y, schools[this.core].color);
          this.notice =
            '狂热 +' +
            (this.score - f.start) +
            '　果 ' +
            f.fruit +
            ' · 碎石 ' +
            f.rocks +
            ' · 击败 ' +
            f.kills +
            (healed ? ' · 回血 +1' : '');
          this.noticeT = 3;
          this.nextDraft = Math.max(this.nextDraft, this.elapsed + 2.5);
          this.frenzy = null;
          this.fx.cue('record');
        }
      }
      if (
        this.elapsed >= this.nextDraft &&
        this.xp >= this.need &&
        !this.frenzy &&
        !this.life.soul &&
        !this.trial.active &&
        this.state === 'playing'
      ) {
        this.xp -= this.need;
        this.level++;
        this.nextDraft = this.elapsed + Math.min(18, 6 + Math.floor(this.elapsed / 45));
        this.stats();
        this.state = 'draft';
        this.options = offers(this.ranks, this.level);
      }
    }
  };
