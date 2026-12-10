import { CARDS, ECONOMY, GUARDRAILS, HERO_DEFAULTS } from '../src/config/balance.js';
import { compileCard, createCardInstance } from '../src/engine/cardMath.js';
import { CombatEngine, buildEncounterIds } from '../src/engine/combat.js';
import { createRng } from '../src/engine/rng.js';

const log = typeof console !== 'undefined' && console.log ? (...a) => console.log(...a) : (...a) => print(a.join(' '));

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`BALANCE AUDIT FAILED: ${msg}`);
  }
}

log('=== Tier 2: Embercycle Quantitative Balance Audit ===');

// 1. Starter / T0 Baseline DPS Corridor (base damage per energy for 1+ cost attacks)
for (const c of Object.values(CARDS)) {
  if (c.type === 'attack' && c.cost >= 1) {
    const totalDmg = (c.damage || 0) * (c.hits || 1) + (c.burn || 0) * 1.25;
    const dpe = totalDmg / c.cost;
    assert(dpe >= 4.0 && dpe <= 16.0, `Attack ${c.id} DPE ${dpe.toFixed(2)} outside [4.0, 16.0]`);
  }
}
log('[PASS] Card DPE baseline corridor [4.0, 16.0]');

// 2. Starter Deck Act 1 Survival (20 seeds across Act 1 normal encounters)
let act1Wins = 0;
let minTurnWin = 99;
for (let s = 1; s <= 20; s += 1) {
  const rng = createRng(s * 17);
  const deck = [
    createCardInstance('ember_strike', 'c1'),
    createCardInstance('ember_strike', 'c2'),
    createCardInstance('ember_strike', 'c3'),
    createCardInstance('cinder_spark', 'c4'),
    createCardInstance('aegis_ward', 'c5'),
    createCardInstance('aegis_ward', 'c6'),
    createCardInstance('aegis_ward', 'c7'),
    createCardInstance('chrono_pulse', 'c8'),
  ];
  const hero = { ...HERO_DEFAULTS, hp: HERO_DEFAULTS.maxHp, relics: [HERO_DEFAULTS.starterRelic] };
  const enc = buildEncounterIds(1, 'normal', rng);
  const sim = new CombatEngine({ hero, deck, encounterIds: enc, seed: s });
  const res = sim.runToCompletion(30);
  if (res.result === 'victory') {
    act1Wins += 1;
    if (res.turns < minTurnWin) minTurnWin = res.turns;
  }
}
const act1WinRate = act1Wins / 20;
log(`Act 1 Starter Win Rate: ${(act1WinRate * 100).toFixed(0)}% (fastest clear ${minTurnWin}t)`);
assert(act1WinRate >= 0.85, `Act 1 starter win rate ${act1WinRate} too low (< 0.85)`);
assert(minTurnWin >= 2, 'Act 1 fights should not end on Turn 1 trivially');

// 3. Lean Upgraded/Enchanted Cycle vs. Bloated Un-upgraded Spam vs. Act 2 Boss (Pyre Weaver Sovereign)
const leanDeck = [
  createCardInstance('blood_forge', 'l1', { upgraded: true, enchantment: 'swift' }),
  createCardInstance('reckless_lunge', 'l2', { upgraded: true, enchantment: 'tempered' }),
  createCardInstance('twin_slash', 'l3', { upgraded: true, enchantment: 'blazing' }),
  createCardInstance('iron_bash', 'l4', { upgraded: true, enchantment: 'tempered' }),
  createCardInstance('fortify_wall', 'l5', { upgraded: true }),
  createCardInstance('ignite_core', 'l6', { upgraded: true, enchantment: 'blazing' }),
  createCardInstance('chrono_pulse', 'l7', { upgraded: true, enchantment: 'swift' }),
  createCardInstance('gear_shift', 'l8', { upgraded: true }),
];

const bloatedDeck = [];
for (let i = 0; i < 6; i += 1) bloatedDeck.push(createCardInstance('ember_strike', `b${i * 3}`));
for (let i = 0; i < 6; i += 1) bloatedDeck.push(createCardInstance('aegis_ward', `b${i * 3 + 1}`));
for (let i = 0; i < 6; i += 1) bloatedDeck.push(createCardInstance('cinder_spark', `b${i * 3 + 2}`));

const leanSim = new CombatEngine({
  hero: { ...HERO_DEFAULTS, hp: HERO_DEFAULTS.maxHp, relics: ['ember_core', 'whetstone'] },
  deck: leanDeck,
  encounterIds: ['pyre_sovereign'],
  seed: 101,
}).runToCompletion(40);

const bloatSim = new CombatEngine({
  hero: { ...HERO_DEFAULTS, hp: HERO_DEFAULTS.maxHp, relics: ['ember_core', 'whetstone'] },
  deck: bloatedDeck,
  encounterIds: ['pyre_sovereign'],
  seed: 101,
}).runToCompletion(40);

log(`Act 2 Boss — Lean Deck: ${leanSim.result} in ${leanSim.turns}t (${leanSim.heroHp} HP left)`);
log(`Act 2 Boss — Bloated Deck: ${bloatSim.result} in ${bloatSim.turns}t (${bloatSim.heroHp} HP left)`);
assert(leanSim.result === 'victory', 'Lean upgraded cycle must defeat Act 2 Boss');
assert(
  bloatSim.result === 'defeat' || leanSim.turns < bloatSim.turns,
  'Lean cycle must strictly outperform 18-card bloated spam'
);

// 4. Endgame Synergized Deck vs Final Boss (Chronos Sovereign) TTK Corridor [4, 16] turns
const endgameDeck = [
  createCardInstance('overdrive_matrix', 'e1', { upgraded: true }),
  createCardInstance('blood_forge', 'e2', { upgraded: true, enchantment: 'swift' }),
  createCardInstance('obsidian_citadel', 'e3', { upgraded: true, enchantment: 'tempered' }),
  createCardInstance('time_loop', 'e4', { upgraded: true }),
  createCardInstance('crimson_tempest', 'e5', { upgraded: true, enchantment: 'echoing' }),
  createCardInstance('phoenix_nova', 'e6', { upgraded: true, enchantment: 'blazing' }),
  createCardInstance('ignite_core', 'e7', { upgraded: true, enchantment: 'blazing' }),
  createCardInstance('spark_step', 'e8', { upgraded: true, enchantment: 'swift' }),
  createCardInstance('executioner_edge', 'e9', { upgraded: true, enchantment: 'vampiric' }),
];

const finalSim = new CombatEngine({
  hero: {
    ...HERO_DEFAULTS,
    hp: HERO_DEFAULTS.maxHp,
    relics: ['ember_core', 'whetstone', 'pyre_heart', 'chrono_crown', 'aegis_plate'],
  },
  deck: endgameDeck,
  encounterIds: ['chronos_sovereign'],
  seed: 777,
}).runToCompletion(40);

log(`Final Boss (Chronos Sovereign): ${finalSim.result} in ${finalSim.turns}t (${finalSim.heroHp} HP left)`);
assert(finalSim.result === 'victory', 'Endgame synergized deck must defeat Chronos Sovereign');
assert(finalSim.turns >= 4 && finalSim.turns <= 16, `Final Boss TTK ${finalSim.turns} outside [4, 16] turns`);

// 5. Sustain Ceiling Check (Vampiric spam cannot exceed MAX_COMBAT_HEAL)
const vampSpamDeck = Array.from({ length: 8 }, (_, i) =>
  createCardInstance('chrono_pulse', `v${i}`, { upgraded: true, enchantment: 'vampiric' })
);
const vampEngine = new CombatEngine({
  hero: { ...HERO_DEFAULTS, hp: 20, relics: ['ember_core', 'chrono_crown'] },
  deck: vampSpamDeck,
  encounterIds: ['iron_warden'],
  seed: 333,
});
const vampRes = vampEngine.runToCompletion(20);
log(`Sustain Guard — Combat Heal Total: ${vampRes.combatHealTotal} (cap ${GUARDRAILS.MAX_COMBAT_HEAL})`);
assert(
  vampRes.combatHealTotal <= GUARDRAILS.MAX_COMBAT_HEAL,
  `Combat heal ${vampRes.combatHealTotal} exceeded cap ${GUARDRAILS.MAX_COMBAT_HEAL}`
);

// 6. Dual-Window Economy Check
const shop1Budget = HERO_DEFAULTS.startingGold + ECONOMY.combatGold[1] * 2;
assert(
  shop1Budget >= ECONOMY.shopPrices.common && shop1Budget >= ECONOMY.shopPrices.enchant,
  `Shop #1 budget ${shop1Budget}G cannot afford common card or enchant`
);
const fullRunGoldEst =
  HERO_DEFAULTS.startingGold +
  ECONOMY.combatGold[1] * 3 +
  ECONOMY.combatGold[2] * 3 +
  ECONOMY.combatGold[3] * 3 +
  ECONOMY.bossBonus * 2 +
  ECONOMY.eliteBonus * 2;
log(`Economy — Shop #1 est budget: ${shop1Budget}G | Full-run est gold: ${fullRunGoldEst}G`);
assert(fullRunGoldEst >= 360 && fullRunGoldEst <= 750, `Full-run gold ${fullRunGoldEst} outside [360, 750]`);

log('ALL TIER 2 BALANCE AUDITS PASSED');
