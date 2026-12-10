import {
  ANCIENT_BLESSINGS,
  CARDS,
  ENCHANTMENTS,
  ENEMIES,
  ENCOUNTERS,
  EVENTS,
  RELICS,
  STARTER_DECK,
} from '../src/config/balance.js';
import { compileCard, createCardInstance, describeCard } from '../src/engine/cardMath.js';
import { generateSpireMap } from '../src/engine/mapGen.js';
import { RunState } from '../src/engine/runState.js';

const log = typeof console !== 'undefined' && console.log ? (...a) => console.log(...a) : (...a) => print(a.join(' '));

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

log('=== Tier 1: Embercycle Functional Verification ===');

// 1. Database counts & integrity
const cardList = Object.values(CARDS);
assert(cardList.length === 28, `Expected 28 cards, got ${cardList.length}`);
assert(Object.keys(ENCHANTMENTS).length === 5, 'Expected 5 enchantments');
assert(Object.keys(RELICS).length === 12, 'Expected 12 relics');
assert(ANCIENT_BLESSINGS.length === 3, 'Expected 3 blessings');
assert(EVENTS.length === 6, 'Expected 6 events');
assert(STARTER_DECK.length === 8, 'Expected 8 starter cards');

const uniqueCardArts = new Set();
for (const c of cardList) {
  assert(c.name && c.archetype && c.rarity && typeof c.cost === 'number', `Invalid card ${c.id}`);
  assert(c.upgraded && typeof c.upgraded === 'object', `Missing upgraded stats on ${c.id}`);
  const inst = createCardInstance(c.id, `t_${c.id}`, { upgraded: true, enchantment: 'blazing' });
  const comp = compileCard(inst, { strength: 2, weak: 0, relics: ['pyre_heart'] });
  uniqueCardArts.add(comp.art);
  const desc = describeCard(comp);
  assert(desc.includes('Blazing:'), `Description missing enchantment text for ${c.id}`);
  assert(!Number.isNaN(comp.damage) && !Number.isNaN(comp.block), `NaN stats on ${c.id}`);
}
assert(uniqueCardArts.size === 28, `Expected 28 unique card artworks, got ${uniqueCardArts.size}`);

for (const enemy of Object.values(ENEMIES)) {
  assert(enemy.maxHp > 0 && enemy.intents.length >= 3, `Invalid enemy ${enemy.id}`);
}

for (const [key, pool] of Object.entries(ENCOUNTERS)) {
  assert(pool.length >= 1, `Empty encounter pool ${key}`);
  for (const group of pool) {
    for (const eid of group) {
      assert(Boolean(ENEMIES[eid]), `Unknown enemy ${eid} in ${key}`);
    }
  }
}
log('[PASS] Database integrity (28 cards, 5 enchantments, 12 relics, enemies, encounters, 6 events)');

// 2. Order-independent card math & Swift zero-cost rule
const pulseSwift = compileCard(createCardInstance('chrono_pulse', 'p1', { upgraded: true, enchantment: 'swift' }));
assert(pulseSwift.cost === 0 && pulseSwift.draw === 2, 'Swift on 0-cost card should grant +1 Draw');

const strikeTempered = compileCard(createCardInstance('ember_strike', 's1', { upgraded: true, enchantment: 'tempered' }));
assert(strikeTempered.damage === 13, `Expected Ember Strike+ Tempered = 13 dmg, got ${strikeTempered.damage}`);
log('[PASS] Order-independent compileCard math');

// 3. Map connectivity & Act 1 Shop guarantee
for (let seed = 1; seed <= 10; seed += 1) {
  const map = generateSpireMap(seed);
  assert(map.length === 15, 'Map must have 15 floors');
  assert(map[4][0].type === 'boss' && map[9][0].type === 'boss' && map[14][0].type === 'boss', 'Boss floors check');
  const act1HasShop = map.slice(0, 5).some((row) => row.some((n) => n.type === 'shop'));
  assert(act1HasShop, `Seed ${seed}: Act 1 must contain a Shop`);

  // BFS reachability from Floor 1 to Floor 15 Boss
  const visited = new Set(map[0].map((n) => n.id));
  const byId = new Map();
  for (const row of map) for (const n of row) byId.set(n.id, n);
  const queue = [...visited];
  while (queue.length > 0) {
    const id = queue.shift();
    for (const nxt of byId.get(id).next) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  assert(visited.has('f15_boss'), `Seed ${seed}: Floor 15 boss unreachable`);
}
log('[PASS] 15-floor Spire map generation & connectivity (10 seeds)');

// 4. Full RunState lifecycle: Blessing -> Combat -> Reward -> Reorder -> Shop -> Campfire -> Event -> Final Boss Victory
const run = new RunState();
run.startNewRun(42);
assert(run.phase === 'blessing', 'Starts in blessing phase');
run.pickBlessing('forge_spark');
assert(run.phase === 'map', 'Moves to map after Forge Spark');
assert(run.hero.gold === 75, 'Forge Spark grants +25G');
assert(run.deck[0].enchantment === 'blazing', 'Forge Spark imbues Blazing');

const f1Id = run.getReachableNodeIds()[0];
run.selectMapNode(f1Id);
assert(run.phase === 'combat' && run.combat !== null, 'Floor 1 starts combat');
const sim1 = run.combat.runToCompletion(30);
assert(sim1.result === 'victory', 'Starter deck clears Floor 1');
run.finishCombat();
assert(run.phase === 'reward' && run.reward.cardChoices.length === 3, 'Enters reward draft');
run.pickRewardCard(run.reward.cardChoices[0]);
assert(run.deck.length === 9 && run.phase === 'map', 'Reward card added to cycle');

// Reorder check
const firstUid = run.deck[0].uid;
assert(run.reorderDeck(0, 2) && run.deck[2].uid === firstUid, 'Deck reorder works');

// Shop check
run.devSeedGoldAndHeal();
run.devOpenShop();
assert(run.phase === 'shop' && run.shop.items.length === 3, 'Shop opens with 3 cards');
const shopCardUid = run.shop.items[0].uid;
assert(run.buyShopItem(shopCardUid), 'Can buy shop card');
assert(run.buyShopRemove(run.deck[run.deck.length - 1].uid), 'Can remove card in shop');
run.leaveShop();
assert(run.phase === 'map', 'Leaves shop cleanly');

// Campfire check
run.phase = 'campfire';
const targetUpgradeUid = run.deck.find((c) => !c.upgraded).uid;
assert(run.resolveCampfire('upgrade', targetUpgradeUid), 'Campfire upgrade works');
assert(run.phase === 'map', 'Campfire returns to map');

// Event check
run._openEvent();
assert(run.phase === 'event' && run.event !== null, 'Event opens');
const simpleChoice = run.event.choices.find((c) => ['leave', 'heal', 'gold', 'rare', 'maxhp', 'decline'].includes(c.id));
if (simpleChoice) {
  run.resolveEventChoice(simpleChoice.id);
  run.leaveEvent();
  assert(run.phase === 'map', 'Event resolves cleanly');
}

// Final Boss Victory check with strong deck
run.hero.hp = run.hero.maxHp;
run.hero.relics.push('whetstone', 'chrono_crown', 'pyre_heart');
run.deck.forEach((c) => {
  c.upgraded = true;
});
run.devJumpFinalBoss();
const bossRes = run.combat.runToCompletion(35);
assert(bossRes.result === 'victory', `Expected tuned deck to beat Chronos Sovereign, got ${bossRes.result}`);
const summary = run.finishCombat();
assert(run.phase === 'victory' && summary.won === true, 'Transitions to victory screen');

log('[PASS] Full RunState lifecycle & Chronos Sovereign victory');
log('ALL TIER 1 CHECKS PASSED');
