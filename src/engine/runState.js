import {
  ANCIENT_BLESSINGS,
  CARDS,
  ECONOMY,
  ENCHANTMENTS,
  EVENTS,
  GUARDRAILS,
  HERO_DEFAULTS,
  RELICS,
  STARTER_DECK,
} from '../config/balance.js';
import { createCardInstance } from './cardMath.js';
import { CombatEngine, buildEncounterIds } from './combat.js';
import { generateSpireMap, getReachableNodeIds } from './mapGen.js';
import { createRng } from './rng.js';

const SAVE_KEY = 'embercycle_run_v1';
const META_KEY = 'embercycle_meta_v1';

function safeStorageGet(key) {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage.getItem(key);
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function safeStorageSet(key, value) {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.setItem(key, value);
    }
  } catch {
    // ignore storage errors
  }
}

function safeStorageRemove(key) {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export class RunState {
  constructor() {
    this.phase = 'title'; // title | blessing | map | combat | reward | shop | campfire | event | victory | defeat
    this.seed = 1;
    this.rng = createRng(1);
    this.nextUid = 1;
    this.hero = null;
    this.deck = [];
    this.map = [];
    this.currentNodeId = null;
    this.floor = 0;
    this.act = 1;
    this.combat = null;
    this.reward = null;
    this.shop = null;
    this.event = null;
    this.campfireDone = false;
    this.removeCount = 0;
    this.blessingDraft = null;
    this.lastSummary = null;
  }

  _allocUid(prefix = 'c') {
    const id = `${prefix}${this.nextUid}`;
    this.nextUid += 1;
    return id;
  }

  getMeta() {
    const raw = safeStorageGet(META_KEY);
    if (!raw) return { runs: 0, wins: 0, bestFloor: 0 };
    try {
      return { runs: 0, wins: 0, bestFloor: 0, ...JSON.parse(raw) };
    } catch {
      return { runs: 0, wins: 0, bestFloor: 0 };
    }
  }

  _recordMeta(won) {
    const meta = this.getMeta();
    meta.runs += 1;
    if (won) meta.wins += 1;
    if (this.floor > meta.bestFloor) meta.bestFloor = this.floor;
    safeStorageSet(META_KEY, JSON.stringify(meta));
  }

  hasSavedRun() {
    return Boolean(safeStorageGet(SAVE_KEY));
  }

  save() {
    if (this.phase === 'title' || this.phase === 'victory' || this.phase === 'defeat') {
      return;
    }
    const snapshot = {
      phase: this.phase === 'combat' ? 'map' : this.phase, // safe resume point before node or active modal
      seed: this.seed,
      nextUid: this.nextUid,
      hero: this.hero,
      deck: this.deck,
      map: this.map,
      currentNodeId: this.currentNodeId,
      floor: this.floor,
      act: this.act,
      reward: this.reward,
      shop: this.shop,
      event: this.event,
      campfireDone: this.campfireDone,
      removeCount: this.removeCount,
      blessingDraft: this.blessingDraft,
    };
    safeStorageSet(SAVE_KEY, JSON.stringify(snapshot));
  }

  loadSavedRun() {
    const raw = safeStorageGet(SAVE_KEY);
    if (!raw) return false;
    try {
      const data = JSON.parse(raw);
      Object.assign(this, data);
      this.rng = createRng(this.seed + this.floor * 97);
      this.combat = null;
      return true;
    } catch {
      return false;
    }
  }

  clearSave() {
    safeStorageRemove(SAVE_KEY);
  }

  startNewRun(seed = Date.now()) {
    this.seed = (Number(seed) >>> 0) || 1;
    this.rng = createRng(this.seed);
    this.nextUid = 1;
    this.hero = {
      name: HERO_DEFAULTS.name,
      hp: HERO_DEFAULTS.maxHp,
      maxHp: HERO_DEFAULTS.maxHp,
      gold: HERO_DEFAULTS.startingGold,
      baseEnergy: HERO_DEFAULTS.baseEnergy,
      baseDraw: HERO_DEFAULTS.baseDraw,
      relics: [HERO_DEFAULTS.starterRelic],
    };
    this.deck = STARTER_DECK.map((cardId) => createCardInstance(cardId, this._allocUid()));
    this.map = generateSpireMap(this.seed);
    this.currentNodeId = null;
    this.floor = 0;
    this.act = 1;
    this.combat = null;
    this.reward = null;
    this.shop = null;
    this.event = null;
    this.campfireDone = false;
    this.removeCount = 0;
    this.blessingDraft = null;
    this.phase = 'blessing';
    this.save();
    return this;
  }

  getAvailableBlessings() {
    return ANCIENT_BLESSINGS;
  }

  pickBlessing(blessingId) {
    if (this.phase !== 'blessing') return false;
    if (blessingId === 'forge_spark') {
      const target = this.deck.find((c) => c.id === 'ember_strike') || this.deck[0];
      if (target) target.enchantment = 'blazing';
      this.hero.gold += 25;
      this.phase = 'map';
      this.save();
      return { type: 'applied', text: 'Imbued Ember Strike with Blazing and gained +25G.' };
    }
    if (blessingId === 'chronicle_draft') {
      const rares = Object.values(CARDS).filter((c) => c.rarity === 'rare');
      const choices = this.rng.shuffle(rares).slice(0, 3).map((c) => c.id);
      this.reward = {
        gold: 0,
        cardChoices: choices,
        relicId: null,
        fromBlessing: true,
      };
      this.phase = 'reward';
      this.save();
      return { type: 'draft', choices };
    }
    if (blessingId === 'merchant_favor') {
      this.hero.gold += 85;
      const pool = Object.values(RELICS).filter(
        (r) => r.rarity === 'common' && !this.hero.relics.includes(r.id)
      );
      const relic = this.rng.pick(pool);
      if (relic) this.hero.relics.push(relic.id);
      this.phase = 'map';
      this.save();
      return { type: 'applied', text: `Gained +85G${relic ? ` and ${relic.name}` : ''}.` };
    }
    return false;
  }

  getReachableNodeIds() {
    return getReachableNodeIds(this.map, this.currentNodeId);
  }

  selectMapNode(nodeId) {
    if (this.phase !== 'map') return false;
    const reachable = this.getReachableNodeIds();
    if (!reachable.includes(nodeId)) return false;

    let selected = null;
    for (const row of this.map) {
      const hit = row.find((n) => n.id === nodeId);
      if (hit) {
        selected = hit;
        break;
      }
    }
    if (!selected) return false;

    selected.visited = true;
    this.currentNodeId = selected.id;
    this.floor = selected.floor;
    this.act = selected.act;

    if (selected.type === 'normal' || selected.type === 'elite' || selected.type === 'boss') {
      this._startCombat(selected.type);
    } else if (selected.type === 'shop') {
      this._openShop();
    } else if (selected.type === 'campfire') {
      this.campfireDone = false;
      this.phase = 'campfire';
    } else if (selected.type === 'event') {
      this._openEvent();
    }
    this.save();
    return selected;
  }

  _startCombat(nodeType, customEncounterIds = null) {
    const encounterIds = customEncounterIds || buildEncounterIds(this.act, nodeType, this.rng);
    this.combatNodeType = nodeType;
    this.combat = new CombatEngine({
      hero: this.hero,
      deck: this.deck,
      encounterIds,
      seed: this.seed + this.floor * 131,
    });
    this.phase = 'combat';
  }

  finishCombat() {
    if (!this.combat) return null;
    this.hero.hp = Math.max(0, Math.min(this.hero.maxHp, this.combat.hero.hp));

    if (this.combat.phase === 'defeat' || this.hero.hp <= 0) {
      this.phase = 'defeat';
      this.lastSummary = { won: false, floor: this.floor, act: this.act };
      this._recordMeta(false);
      this.clearSave();
      this.combat = null;
      return this.lastSummary;
    }

    if (this.combat.phase === 'victory') {
      const isFinalBoss = this.floor >= 15 && this.combatNodeType === 'boss';
      this.combat = null;
      if (isFinalBoss) {
        this.phase = 'victory';
        this.lastSummary = { won: true, floor: this.floor, act: this.act };
        this._recordMeta(true);
        this.clearSave();
        return this.lastSummary;
      }

      // Compute combat rewards
      let gold = ECONOMY.combatGold[this.act] || 24;
      if (this.combatNodeType === 'elite') gold += ECONOMY.eliteBonus;
      if (this.combatNodeType === 'boss') {
        gold += ECONOMY.bossBonus;
        // Inter-act respite heal
        const healAmt = Math.min(this.hero.maxHp - this.hero.hp, Math.round(this.hero.maxHp * 0.35));
        this.hero.hp += healAmt;
      }
      this.hero.gold += gold;

      const cardChoices = this._rollCardDraft(this.combatNodeType === 'boss');
      let relicId = null;
      if (this.combatNodeType === 'elite' || this.combatNodeType === 'boss') {
        relicId = this._rollRelic();
        if (relicId) this.hero.relics.push(relicId);
      }

      this.reward = {
        gold,
        cardChoices,
        relicId,
        fromBlessing: false,
      };
      this.phase = 'reward';
      this.save();
      return this.reward;
    }
    return null;
  }

  _rollCardDraft(guaranteeRare = false) {
    const all = Object.values(CARDS).filter((c) => c.rarity !== 'starter');
    const commons = all.filter((c) => c.rarity === 'common');
    const uncommons = all.filter((c) => c.rarity === 'uncommon');
    const rares = all.filter((c) => c.rarity === 'rare');
    const picked = new Set();

    while (picked.size < 3) {
      let pool = commons;
      if (guaranteeRare) {
        pool = rares;
      } else {
        const roll = this.rng.next();
        const rareChance = this.act === 1 ? 0.08 : this.act === 2 ? 0.16 : 0.25;
        const uncommonChance = this.act === 1 ? 0.35 : 0.48;
        if (roll < rareChance) pool = rares;
        else if (roll < rareChance + uncommonChance) pool = uncommons;
      }
      const card = this.rng.pick(pool);
      if (card) picked.add(card.id);
    }
    return Array.from(picked);
  }

  _rollRelic(maxRarity = null) {
    const pool = Object.values(RELICS).filter((r) => {
      if (r.rarity === 'starter' || this.hero.relics.includes(r.id)) return false;
      if (maxRarity && r.rarity !== maxRarity) return false;
      return true;
    });
    const picked = this.rng.pick(pool);
    return picked ? picked.id : null;
  }

  pickRewardCard(cardId) {
    if (this.phase !== 'reward' || !this.reward) return false;
    if (!this.reward.cardChoices.includes(cardId)) return false;
    this.deck.push(createCardInstance(cardId, this._allocUid()));
    this.reward = null;
    this.phase = 'map';
    this.save();
    return true;
  }

  skipReward() {
    if (this.phase !== 'reward') return false;
    if (this.reward && !this.reward.fromBlessing) {
      this.hero.gold += GUARDRAILS.SKIP_REWARD_GOLD;
    }
    this.reward = null;
    this.phase = 'map';
    this.save();
    return true;
  }

  _priceWithDiscount(basePrice) {
    if (this.hero.relics.includes('merchant_crest')) {
      return Math.round(basePrice * 0.8);
    }
    return basePrice;
  }

  _openShop() {
    const nonStarters = Object.values(CARDS).filter((c) => c.rarity !== 'starter');
    const pickedCards = this.rng.shuffle(nonStarters).slice(0, 3).map((c) => ({
      uid: this._allocUid('s'),
      kind: 'card',
      cardId: c.id,
      price: this._priceWithDiscount(ECONOMY.shopPrices[c.rarity] || 60),
      sold: false,
    }));

    const relicId = this._rollRelic();
    const relicItem = relicId
      ? {
          uid: this._allocUid('s'),
          kind: 'relic',
          relicId,
          price: this._priceWithDiscount(ECONOMY.shopPrices.relic),
          sold: false,
        }
      : null;

    const enchantKeys = Object.keys(ENCHANTMENTS);
    const enchantId = this.rng.pick(enchantKeys);

    this.shop = {
      items: pickedCards,
      relicItem,
      enchantOffer: {
        enchantId,
        price: this._priceWithDiscount(ECONOMY.shopPrices.enchant),
        sold: false,
      },
      removePrice: this._priceWithDiscount(ECONOMY.shopPrices.remove + this.removeCount * ECONOMY.shopPrices.removeStep),
      removeUsed: false,
      healPrice: this._priceWithDiscount(ECONOMY.shopPrices.heal),
      healUsed: false,
    };
    this.phase = 'shop';
  }

  buyShopItem(itemUid) {
    if (this.phase !== 'shop' || !this.shop) return false;
    const item = this.shop.items.find((i) => i.uid === itemUid);
    if (item && !item.sold && this.hero.gold >= item.price) {
      this.hero.gold -= item.price;
      item.sold = true;
      this.deck.push(createCardInstance(item.cardId, this._allocUid()));
      this.save();
      return true;
    }
    if (this.shop.relicItem && this.shop.relicItem.uid === itemUid && !this.shop.relicItem.sold) {
      if (this.hero.gold >= this.shop.relicItem.price) {
        this.hero.gold -= this.shop.relicItem.price;
        this.shop.relicItem.sold = true;
        this.hero.relics.push(this.shop.relicItem.relicId);
        this.save();
        return true;
      }
    }
    return false;
  }

  buyShopHeal() {
    if (this.phase !== 'shop' || !this.shop || this.shop.healUsed) return false;
    if (this.hero.gold < this.shop.healPrice || this.hero.hp >= this.hero.maxHp) return false;
    this.hero.gold -= this.shop.healPrice;
    this.shop.healUsed = true;
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 22);
    this.save();
    return true;
  }

  buyShopEnchant(cardUid) {
    if (this.phase !== 'shop' || !this.shop || this.shop.enchantOffer.sold) return false;
    if (this.hero.gold < this.shop.enchantOffer.price) return false;
    const ok = this.enchantCard(cardUid, this.shop.enchantOffer.enchantId);
    if (!ok) return false;
    this.hero.gold -= this.shop.enchantOffer.price;
    this.shop.enchantOffer.sold = true;
    this.save();
    return true;
  }

  buyShopRemove(cardUid) {
    if (this.phase !== 'shop' || !this.shop || this.shop.removeUsed) return false;
    if (this.deck.length <= 4) return false;
    if (this.hero.gold < this.shop.removePrice) return false;
    const ok = this.removeCard(cardUid);
    if (!ok) return false;
    this.hero.gold -= this.shop.removePrice;
    this.shop.removeUsed = true;
    this.removeCount += 1;
    this.save();
    return true;
  }

  leaveShop() {
    if (this.phase !== 'shop') return false;
    this.shop = null;
    this.phase = 'map';
    this.save();
    return true;
  }

  resolveCampfire(action, cardUid = null, enchantId = null) {
    if (this.phase !== 'campfire') return false;
    if (action === 'rest') {
      const healAmt = Math.max(10, Math.round(this.hero.maxHp * GUARDRAILS.CAMPFIRE_REST_RATIO));
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt);
      this.phase = 'map';
      this.save();
      return { action: 'rest', healAmt };
    }
    if (action === 'upgrade' && cardUid) {
      const ok = this.upgradeCard(cardUid);
      if (!ok) return false;
      this.phase = 'map';
      this.save();
      return { action: 'upgrade', cardUid };
    }
    if (action === 'enchant' && cardUid) {
      const chosen = enchantId || this.rng.pick(Object.keys(ENCHANTMENTS));
      const ok = this.enchantCard(cardUid, chosen);
      if (!ok) return false;
      this.phase = 'map';
      this.save();
      return { action: 'enchant', cardUid, enchantId: chosen };
    }
    return false;
  }

  _openEvent() {
    const evt = this.rng.pick(EVENTS);
    this.event = {
      ...evt,
      resolvedText: null,
      pendingCardAction: null, // 'upgrade' | 'enchant:blazing' | 'enchant:swift' | 'enchant:vampiric' | 'enchant:echoing' | 'remove'
    };
    this.phase = 'event';
  }

  resolveEventChoice(choiceId, targetCardUid = null) {
    if (this.phase !== 'event' || !this.event) return false;
    const evt = this.event;
    const choice = evt.choices.find((c) => c.id === choiceId);
    if (!choice) return false;

    if (choice.costGold && this.hero.gold < choice.costGold) return false;
    if (choice.costHp && this.hero.hp <= choice.costHp) return false;

    // Choices needing a deck card pick
    if ((choiceId === 'upgrade' || choiceId === 'enchant' || choiceId === 'swift' || choiceId === 'prune' || choiceId === 'vamp' || choiceId === 'echo' || choiceId === 'remove') && !targetCardUid) {
      if (choiceId === 'prune' || choiceId === 'remove') {
        if (this.deck.length <= 4) return false;
        evt.pendingCardAction = 'remove';
      } else if (choiceId === 'upgrade') {
        evt.pendingCardAction = 'upgrade';
      } else if (choiceId === 'enchant') {
        evt.pendingCardAction = 'enchant:blazing';
      } else if (choiceId === 'swift') {
        evt.pendingCardAction = 'enchant:swift';
      } else if (choiceId === 'vamp') {
        evt.pendingCardAction = 'enchant:vampiric';
      } else if (choiceId === 'echo') {
        evt.pendingCardAction = 'enchant:echoing';
      }
      evt.pendingChoiceId = choiceId;
      return { needsCard: true, action: evt.pendingCardAction };
    }

    if (choice.costGold) this.hero.gold -= choice.costGold;
    if (choice.costHp) this.hero.hp = Math.max(1, this.hero.hp - choice.costHp);

    let msg = 'You continue deeper into the spire.';
    if (targetCardUid && evt.pendingCardAction) {
      if (evt.pendingCardAction === 'upgrade') {
        if (!this.upgradeCard(targetCardUid)) return false;
        msg = 'Card upgraded (+)!';
      } else if (evt.pendingCardAction === 'remove') {
        if (!this.removeCard(targetCardUid)) return false;
        msg = 'Removed card from your cycle.';
      } else if (evt.pendingCardAction.startsWith('enchant:')) {
        const eid = evt.pendingCardAction.split(':')[1];
        if (!this.enchantCard(targetCardUid, eid)) return false;
        msg = `Imbued card with ${ENCHANTMENTS[eid].name}!`;
      }
    } else if (choiceId === 'leave') {
      this.hero.gold += 25;
      msg = 'Salvaged +25 Gold.';
    } else if (choiceId === 'heal') {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 20);
      msg = 'Healed 20 HP.';
    } else if (choiceId === 'relic') {
      const r = this._rollRelic();
      if (r) {
        this.hero.relics.push(r);
        msg = `Claimed ${RELICS[r].name}!`;
      }
    } else if (choiceId === 'gold') {
      this.hero.gold += 40;
      msg = 'Gained +40 Gold.';
    } else if (choiceId === 'rare') {
      const rares = Object.values(CARDS).filter((c) => c.rarity === 'rare');
      const card = this.rng.pick(rares);
      if (card) {
        this.deck.push(createCardInstance(card.id, this._allocUid()));
        msg = `Added ${card.name} to your cycle!`;
      }
    } else if (choiceId === 'maxhp') {
      this.hero.maxHp += 6;
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 6);
      msg = 'Gained +6 Max HP!';
    }

    evt.pendingCardAction = null;
    evt.resolvedText = msg;
    this.save();
    return { resolved: true, text: msg };
  }

  leaveEvent() {
    if (this.phase !== 'event') return false;
    this.event = null;
    this.phase = 'map';
    this.save();
    return true;
  }

  reorderDeck(fromIdx, toIdx) {
    if (this.phase === 'combat') return false;
    if (fromIdx < 0 || fromIdx >= this.deck.length || toIdx < 0 || toIdx >= this.deck.length) {
      return false;
    }
    if (fromIdx === toIdx) return true;
    const [moved] = this.deck.splice(fromIdx, 1);
    this.deck.splice(toIdx, 0, moved);
    this.save();
    return true;
  }

  upgradeCard(uid) {
    const card = this.deck.find((c) => c.uid === uid);
    if (!card || card.upgraded) return false;
    card.upgraded = true;
    this.save();
    return true;
  }

  enchantCard(uid, enchantId) {
    if (!ENCHANTMENTS[enchantId]) return false;
    const card = this.deck.find((c) => c.uid === uid);
    if (!card) return false;
    card.enchantment = enchantId;
    this.save();
    return true;
  }

  removeCard(uid) {
    if (this.deck.length <= 4) return false;
    const idx = this.deck.findIndex((c) => c.uid === uid);
    if (idx === -1) return false;
    this.deck.splice(idx, 1);
    this.save();
    return true;
  }

  // Dev helper for ?review=1 live playtesting
  devOpenShop() {
    this._openShop();
  }

  devSeedGoldAndHeal() {
    if (!this.hero) return;
    this.hero.gold += 200;
    this.hero.hp = this.hero.maxHp;
    this.save();
  }

  devJumpFinalBoss() {
    if (!this.hero) return;
    this.floor = 15;
    this.act = 3;
    this._startCombat('boss', ['chronos_sovereign']);
  }
}
