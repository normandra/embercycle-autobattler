import { ENEMIES, ENCOUNTERS, GUARDRAILS, RELICS } from '../config/balance.js';
import { compileCard } from './cardMath.js';
import { createRng } from './rng.js';

export class CombatEngine {
  constructor({ hero, deck, encounterIds, seed = 1, onEvent = null }) {
    this.rng = createRng(seed);
    this.onEvent = onEvent;

    this.hero = {
      name: hero.name,
      hp: hero.hp,
      maxHp: hero.maxHp,
      block: 0,
      energy: hero.baseEnergy + (hero.relics.includes('chrono_crown') ? 1 : 0),
      baseEnergy: hero.baseEnergy + (hero.relics.includes('chrono_crown') ? 1 : 0),
      baseDraw: hero.baseDraw,
      strength: 0,
      thorns: 0,
      weak: 0,
      vulnerable: 0,
      overclock: 0,
      echoNext: 0,
      retainBlock: false,
      cardsPlayedCombat: 0,
      cycleSurgesThisTurn: 0,
      vampiricHealThisTurn: 0,
      combatHealTotal: 0,
      relics: hero.relics.slice(),
    };

    // Ordered cycle deck
    this.cycleDeck = deck.map((c) => ({ ...c, echoedUsed: false, exhausted: false }));
    this.drawIndex = 0;
    this.hand = [];
    this.handCursor = 0;
    this.turn = 0;
    this.phase = 'init'; // init -> draw -> play_cards -> end_turn -> enemy_turn -> victory | defeat
    this.enemyCursor = 0;
    this.autoOverclock = false;
    this.events = [];

    this.enemies = encounterIds.map((enemyId, idx) => {
      const tpl = ENEMIES[enemyId];
      if (!tpl) throw new Error(`Unknown enemy id: ${enemyId}`);
      return {
        uid: `${enemyId}_${idx}`,
        id: tpl.id,
        name: tpl.name,
        img: tpl.img,
        hp: tpl.maxHp,
        maxHp: tpl.maxHp,
        block: 0,
        burn: 0,
        strength: 0,
        thorns: 0,
        weak: 0,
        vulnerable: 0,
        isBoss: Boolean(tpl.isBoss),
        isElite: Boolean(tpl.isElite),
        hasPhase2: Boolean(tpl.hasPhase2),
        inPhase2: false,
        intentIdx: 0,
        intents: tpl.intents,
        phase2Intents: tpl.phase2Intents || null,
      };
    });

    this.focusUid = this.enemies[0]?.uid || null;
    this._applyStartOfCombatRelics();
  }

  emit(type, payload = {}) {
    const evt = { type, turn: this.turn, ...payload };
    this.events.push(evt);
    if (this.onEvent) this.onEvent(evt);
    return evt;
  }

  getLivingEnemies() {
    return this.enemies.filter((e) => e.hp > 0);
  }

  getFocusEnemy() {
    const living = this.getLivingEnemies();
    if (living.length === 0) return null;
    const found = living.find((e) => e.uid === this.focusUid);
    if (found) return found;
    this.focusUid = living[0].uid;
    return living[0];
  }

  setFocusTarget(uid) {
    const target = this.enemies.find((e) => e.uid === uid && e.hp > 0);
    if (target) {
      this.focusUid = target.uid;
      this.emit('focus_changed', { uid: target.uid });
      return true;
    }
    return false;
  }

  getCurrentIntent(enemy) {
    const list = enemy.inPhase2 && enemy.phase2Intents ? enemy.phase2Intents : enemy.intents;
    return list[enemy.intentIdx % list.length];
  }

  _applyStartOfCombatRelics() {
    const relics = this.hero.relics;
    if (relics.includes('whetstone')) {
      this.hero.strength += 2;
      this.emit('relic_trigger', { relicId: 'whetstone', text: '+2 Strength' });
    }
    if (relics.includes('cinder_flask')) {
      const burnAmt = 4 + (relics.includes('pyre_heart') ? 2 : 0);
      for (const e of this.enemies) {
        e.burn += burnAmt;
      }
      this.emit('relic_trigger', { relicId: 'cinder_flask', text: `Apply ${burnAmt} Burn to all` });
    }
    if (relics.includes('aegis_plate')) {
      this.hero.block += 6;
      this.emit('relic_trigger', { relicId: 'aegis_plate', text: '+6 Block' });
    }
    this.phase = 'start_turn';
  }

  _addOverclock(amount) {
    this.hero.overclock = Math.min(GUARDRAILS.OVERCLOCK_MAX, this.hero.overclock + amount);
    if (this.autoOverclock && this.hero.overclock >= GUARDRAILS.OVERCLOCK_MAX) {
      this.triggerOverclock();
    }
  }

  triggerOverclock() {
    if (this.hero.overclock < GUARDRAILS.OVERCLOCK_MAX) return false;
    if (this.phase === 'victory' || this.phase === 'defeat') return false;
    this.hero.overclock = 0;
    this.hero.energy += 1;
    this.hero.echoNext = Math.min(GUARDRAILS.MAX_ECHO_DEPTH, this.hero.echoNext + 1);
    this.emit('overclock', { energy: this.hero.energy, echoNext: this.hero.echoNext });
    return true;
  }

  _drawHand() {
    this.turn += 1;
    this.hero.vampiricHealThisTurn = 0;
    this.hero.cycleSurgesThisTurn = 0;

    // Retain block check
    if (this.turn > 1) {
      if (this.hero.retainBlock) {
        // Keep full block
      } else if (this.hero.relics.includes('aegis_plate')) {
        this.hero.block = Math.min(this.hero.block, 5);
      } else {
        this.hero.block = 0;
      }
    }
    this.hero.retainBlock = false;

    this.hero.energy = this.hero.baseEnergy;
    let drawCount = this.hero.baseDraw;

    if (this.turn === 1 && this.hero.relics.includes('clockwork_gear')) {
      this.hero.energy += 1;
      drawCount += 1;
      this.emit('relic_trigger', { relicId: 'clockwork_gear', text: '+1 Energy, +1 Draw' });
    }

    this.hand = [];
    this.handCursor = 0;
    this._drawCards(drawCount);
    this.emit('turn_start', { turn: this.turn, energy: this.hero.energy, handSize: this.hand.length });
  }

  _drawCards(count) {
    const active = this.cycleDeck.filter((c) => !c.exhausted);
    if (active.length === 0) return;

    for (let i = 0; i < count; i += 1) {
      // Find next non-exhausted card starting from drawIndex
      let attempts = 0;
      let wrapped = false;
      while (attempts < this.cycleDeck.length) {
        if (this.drawIndex >= this.cycleDeck.length) {
          this.drawIndex = 0;
          wrapped = true;
        }
        const candidate = this.cycleDeck[this.drawIndex];
        this.drawIndex += 1;
        if (!candidate.exhausted) {
          this.hand.push({
            instance: candidate,
            status: 'queued', // queued | played | skipped | sly_played
          });
          break;
        }
        attempts += 1;
      }

      if (wrapped) {
        this._triggerCycleSurge();
      }
    }
  }

  _triggerCycleSurge() {
    if (this.hero.cycleSurgesThisTurn >= GUARDRAILS.MAX_CYCLE_SURGES_PER_TURN) {
      return;
    }
    this.hero.cycleSurgesThisTurn += 1;
    this.hero.energy += GUARDRAILS.CYCLE_SURGE_ENERGY;
    this._addOverclock(GUARDRAILS.CYCLE_SURGE_OVERCLOCK);
    const living = this.getLivingEnemies();
    let relicText = '';
    if (this.hero.relics.includes('ember_core') && living.length > 0) {
      const burnAmt = 2 + (this.hero.relics.includes('pyre_heart') ? 2 : 0);
      for (const e of living) {
        this._dealDamageToEnemy(e, 5, { ignoreModifiers: true });
        if (e.hp > 0) e.burn += burnAmt;
      }
      relicText = `Ember Core: 5 AoE + ${burnAmt} Burn`;
    }
    this.emit('cycle_surge', { energyGain: GUARDRAILS.CYCLE_SURGE_ENERGY, relicText });
    this._checkCombatEnd();
  }

  _healHero(amount, isVampiric = false) {
    if (amount <= 0 || this.hero.hp <= 0) return 0;
    let allowed = amount;
    if (isVampiric) {
      const remTurn = Math.max(0, GUARDRAILS.MAX_VAMPIRIC_HEAL_PER_TURN - this.hero.vampiricHealThisTurn);
      allowed = Math.min(allowed, remTurn);
    }
    const remCombat = Math.max(0, GUARDRAILS.MAX_COMBAT_HEAL - this.hero.combatHealTotal);
    allowed = Math.min(allowed, remCombat, this.hero.maxHp - this.hero.hp);
    if (allowed <= 0) return 0;

    this.hero.hp += allowed;
    this.hero.combatHealTotal += allowed;
    if (isVampiric) this.hero.vampiricHealThisTurn += allowed;
    this.emit('heal', { amount: allowed, hp: this.hero.hp });
    return allowed;
  }

  _dealDamageToEnemy(enemy, rawAmount, options = {}) {
    if (enemy.hp <= 0 || rawAmount <= 0) return 0;
    let dmg = rawAmount;
    if (!options.ignoreModifiers && enemy.vulnerable > 0) {
      dmg = Math.floor(dmg * GUARDRAILS.VULNERABLE_MULT);
    }
    const blocked = Math.min(enemy.block, dmg);
    enemy.block -= blocked;
    const hpDmg = Math.max(0, dmg - blocked);
    enemy.hp = Math.max(0, enemy.hp - hpDmg);

    this.emit('enemy_damaged', {
      enemyUid: enemy.uid,
      hpDmg,
      blocked,
      hp: enemy.hp,
      maxHp: enemy.maxHp,
    });

    // Thorns reflection on direct attack hits
    if (!options.ignoreModifiers && enemy.thorns > 0 && hpDmg >= 0) {
      this._dealDamageToHero(enemy.thorns, { isThorns: true });
    }

    // Check Boss Phase 2 transition
    if (enemy.hasPhase2 && !enemy.inPhase2 && enemy.hp > 0 && enemy.hp <= Math.floor(enemy.maxHp * 0.5)) {
      enemy.inPhase2 = true;
      enemy.intentIdx = 0;
      enemy.strength += 2;
      this.emit('phase_shift', { enemyUid: enemy.uid, name: enemy.name });
    }

    if (enemy.hp <= 0) {
      this.emit('enemy_died', { enemyUid: enemy.uid, name: enemy.name });
    }
    return hpDmg;
  }

  _dealDamageToHero(rawAmount, options = {}) {
    if (this.hero.hp <= 0 || rawAmount <= 0) return 0;
    let dmg = rawAmount;
    if (!options.isThorns && !options.isBurn) {
      if (this.hero.vulnerable > 0) {
        dmg = Math.floor(dmg * GUARDRAILS.VULNERABLE_MULT);
      }
      if (this.hero.relics.includes('glass_prism')) {
        dmg = Math.ceil(dmg * GUARDRAILS.GLASS_TAKEN_CAP);
      }
    }
    const blocked = Math.min(this.hero.block, dmg);
    this.hero.block -= blocked;
    const hpDmg = Math.max(0, dmg - blocked);
    this.hero.hp = Math.max(0, this.hero.hp - hpDmg);

    this.emit('hero_damaged', {
      hpDmg,
      blocked,
      hp: this.hero.hp,
      maxHp: this.hero.maxHp,
      source: options.sourceUid || null,
    });
    return hpDmg;
  }

  _castCard(cardInstance, isSlyFree = false) {
    const compiled = compileCard(cardInstance, this.hero);
    if (!isSlyFree) {
      this.hero.energy -= compiled.cost;
    }

    this.hero.cardsPlayedCombat += 1;
    if (this.hero.relics.includes('war_drum') && this.hero.cardsPlayedCombat % 4 === 0) {
      this.hero.strength += 1;
      this.emit('relic_trigger', { relicId: 'war_drum', text: '+1 Strength' });
    }

    let repeatCount = 1;
    // Echoing enchantment first play
    if (compiled.echoFirstPlay && !cardInstance.echoedUsed) {
      cardInstance.echoedUsed = true;
      repeatCount += 1;
    }
    // Mirror Shard first card played in combat
    if (this.hero.cardsPlayedCombat === 1 && this.hero.relics.includes('mirror_shard')) {
      repeatCount += 1;
      this.emit('relic_trigger', { relicId: 'mirror_shard', text: 'First Card Echoed!' });
    }
    // Overclock / Time Loop echoNext
    if (this.hero.echoNext > 0) {
      repeatCount += 1;
      this.hero.echoNext -= 1;
    }
    repeatCount = Math.min(1 + GUARDRAILS.MAX_ECHO_DEPTH, repeatCount);

    this.emit('card_cast', {
      uid: cardInstance.uid,
      cardId: compiled.id,
      name: compiled.name,
      archetype: compiled.archetype,
      cost: isSlyFree ? 0 : compiled.cost,
      echoed: repeatCount > 1,
      slyFree: isSlyFree,
    });

    for (let r = 0; r < repeatCount; r += 1) {
      if (this.getLivingEnemies().length === 0) break;
      const compiledRepeat = compileCard(cardInstance, this.hero);

      if (compiledRepeat.block > 0) {
        this.hero.block += compiledRepeat.block;
        this.emit('hero_block', { amount: compiledRepeat.block, total: this.hero.block });
      }
      if (compiledRepeat.retainsBlock) {
        this.hero.retainBlock = true;
      }
      if (compiledRepeat.strengthGain > 0) {
        this.hero.strength += compiledRepeat.strengthGain;
      }
      if (compiledRepeat.thorns > 0) {
        this.hero.thorns += compiledRepeat.thorns;
      }
      if (compiledRepeat.energyGain > 0) {
        this.hero.energy += compiledRepeat.energyGain;
      }
      if (compiledRepeat.overclockGain > 0) {
        this._addOverclock(compiledRepeat.overclockGain);
      }
      if (compiledRepeat.echoNext > 0) {
        this.hero.echoNext = Math.min(GUARDRAILS.MAX_ECHO_DEPTH, this.hero.echoNext + compiledRepeat.echoNext);
      }
      if (compiledRepeat.heal > 0) {
        this._healHero(compiledRepeat.heal, compiledRepeat.enchantment === 'vampiric');
      }

      if (compiledRepeat.damage > 0) {
        const hits = compiledRepeat.hits || 1;
        for (let h = 0; h < hits; h += 1) {
          const targets = compiledRepeat.aoe ? this.getLivingEnemies() : [this.getFocusEnemy()].filter(Boolean);
          for (const target of targets) {
            this._dealDamageToEnemy(target, compiledRepeat.damage);
          }
        }
      }

      if (compiledRepeat.burn > 0) {
        const targets = compiledRepeat.aoe ? this.getLivingEnemies() : [this.getFocusEnemy()].filter(Boolean);
        for (const target of targets) {
          if (target.hp > 0) target.burn += compiledRepeat.burn;
        }
      }

      if (compiledRepeat.detonateBurn) {
        const target = this.getFocusEnemy();
        if (target && target.hp > 0 && target.burn > 0) {
          this._dealDamageToEnemy(target, target.burn, { ignoreModifiers: true });
        }
      }

      if (compiledRepeat.vulnerable > 0) {
        const targets = compiledRepeat.aoe ? this.getLivingEnemies() : [this.getFocusEnemy()].filter(Boolean);
        for (const target of targets) {
          if (target.hp > 0) target.vulnerable += compiledRepeat.vulnerable;
        }
      }

      if (compiledRepeat.weak > 0) {
        const targets = compiledRepeat.aoe ? this.getLivingEnemies() : [this.getFocusEnemy()].filter(Boolean);
        for (const target of targets) {
          if (target.hp > 0) target.weak += compiledRepeat.weak;
        }
      }

      if (compiledRepeat.draw > 0) {
        this._drawCards(compiledRepeat.draw);
      }
    }

    if (compiled.exhaust) {
      cardInstance.exhausted = true;
    }

    this._addOverclock(GUARDRAILS.OVERCLOCK_PER_CARD);
    this._checkCombatEnd();
  }

  _checkCombatEnd() {
    if (this.hero.hp <= 0) {
      this.phase = 'defeat';
      this.emit('defeat', {});
      return true;
    }
    if (this.getLivingEnemies().length === 0) {
      if (this.hero.relics.includes('vampiric_fang')) {
        const healAmt = Math.min(4, this.hero.maxHp - this.hero.hp);
        if (healAmt > 0) {
          this.hero.hp += healAmt;
          this.emit('relic_trigger', { relicId: 'vampiric_fang', text: `Healed ${healAmt} HP` });
        }
      }
      this.phase = 'victory';
      this.emit('victory', { turns: this.turn, hp: this.hero.hp });
      return true;
    }
    return false;
  }

  _resolveEnemyAction(enemy) {
    if (enemy.hp <= 0) return;
    const intent = this.getCurrentIntent(enemy);
    const dmgPerHit = (base) => {
      let val = base + enemy.strength;
      if (enemy.weak > 0) val = Math.max(1, Math.floor(val * GUARDRAILS.WEAK_MULT));
      return val;
    };

    if (intent.block) {
      enemy.block += intent.block;
    }
    if (intent.strength) {
      enemy.strength += intent.strength;
    }
    if (intent.thorns) {
      enemy.thorns += intent.thorns;
    }
    if (intent.damage) {
      const hits = intent.hits || 1;
      for (let i = 0; i < hits; i += 1) {
        if (this.hero.hp <= 0) break;
        const dmg = dmgPerHit(intent.damage);
        this._dealDamageToHero(dmg, { sourceUid: enemy.uid });
        if (this.hero.thorns > 0 && enemy.hp > 0) {
          this._dealDamageToEnemy(enemy, this.hero.thorns, { ignoreModifiers: true });
        }
      }
    }
    if (intent.burn && this.hero.hp > 0) {
      // Enemy burn singes hero directly if unblocked
      this._dealDamageToHero(intent.burn, { isBurn: true, sourceUid: enemy.uid });
    }
    if (intent.weak && this.hero.hp > 0) {
      this.hero.weak += intent.weak;
    }
    if (intent.vulnerable && this.hero.hp > 0) {
      this.hero.vulnerable += intent.vulnerable;
    }

    this.emit('enemy_intent', {
      enemyUid: enemy.uid,
      name: enemy.name,
      intent: intent.type,
      label: intent.label,
    });

    enemy.intentIdx += 1;

    // Burn tick at end of enemy action
    if (enemy.hp > 0 && enemy.burn > 0) {
      const burnDmg = enemy.burn;
      this._dealDamageToEnemy(enemy, burnDmg, { ignoreModifiers: true });
      enemy.burn = Math.max(0, enemy.burn - 1);
      this.emit('burn_tick', { enemyUid: enemy.uid, damage: burnDmg, remaining: enemy.burn });
    }

    // Decay status effects
    if (enemy.weak > 0) enemy.weak -= 1;
    if (enemy.vulnerable > 0) enemy.vulnerable -= 1;
    this._checkCombatEnd();
  }

  /**
   * Advances combat by one atomic visual step.
   */
  step() {
    if (this.phase === 'victory' || this.phase === 'defeat') {
      return { done: true, phase: this.phase };
    }

    if (this.phase === 'start_turn') {
      this._drawHand();
      this.phase = 'play_cards';
      return { done: false, phase: this.phase };
    }

    if (this.phase === 'play_cards') {
      // Find next queued card in hand
      while (this.handCursor < this.hand.length) {
        const slot = this.hand[this.handCursor];
        this.handCursor += 1;
        if (slot.status !== 'queued') continue;

        const compiled = compileCard(slot.instance, this.hero);
        if (this.hero.energy >= compiled.cost) {
          slot.status = 'played';
          this._castCard(slot.instance, false);
          return { done: this.phase === 'victory' || this.phase === 'defeat', phase: this.phase };
        } else {
          slot.status = 'skipped';
          this.emit('card_skipped', { uid: slot.instance.uid, name: compiled.name, sly: compiled.sly });
          return { done: false, phase: this.phase };
        }
      }

      // Check for skipped Sly cards at end of hero turn
      const slySlot = this.hand.find((s) => s.status === 'skipped' && compileCard(s.instance, this.hero).sly);
      if (slySlot) {
        slySlot.status = 'sly_played';
        this._castCard(slySlot.instance, true);
        return { done: this.phase === 'victory' || this.phase === 'defeat', phase: this.phase };
      }

      // Hero turn ends
      if (this.hero.weak > 0) this.hero.weak -= 1;
      if (this.hero.vulnerable > 0) this.hero.vulnerable -= 1;
      this.enemyCursor = 0;
      for (const e of this.getLivingEnemies()) {
        e.block = 0;
      }
      this.phase = 'enemy_turn';
      this.emit('end_hero_turn', { turn: this.turn });
      return { done: false, phase: this.phase };
    }

    if (this.phase === 'enemy_turn') {
      const living = this.getLivingEnemies();
      while (this.enemyCursor < this.enemies.length) {
        const enemy = this.enemies[this.enemyCursor];
        this.enemyCursor += 1;
        if (enemy.hp > 0) {
          this._resolveEnemyAction(enemy);
          return { done: this.phase === 'victory' || this.phase === 'defeat', phase: this.phase };
        }
      }

      if (living.length > 0 && this.hero.hp > 0) {
        this.phase = 'start_turn';
      }
      return { done: this.phase === 'victory' || this.phase === 'defeat', phase: this.phase };
    }

    return { done: false, phase: this.phase };
  }

  runToCompletion(maxTurns = 40) {
    this.autoOverclock = true;
    let safety = 0;
    while (this.phase !== 'victory' && this.phase !== 'defeat' && this.turn <= maxTurns && safety < 2000) {
      this.step();
      safety += 1;
    }
    return {
      result: this.phase === 'victory' ? 'victory' : 'defeat',
      turns: this.turn,
      heroHp: this.hero.hp,
      heroMaxHp: this.hero.maxHp,
      combatHealTotal: this.hero.combatHealTotal,
    };
  }
}

export function buildEncounterIds(act, nodeType, rng) {
  const key = `act${act}_${nodeType}`;
  const pool = ENCOUNTERS[key] || ENCOUNTERS.act1_normal;
  return rng.pick(pool).slice();
}
