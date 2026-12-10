import { CARDS, ENCHANTMENTS, GUARDRAILS } from '../config/balance.js';

const ARCHETYPE_ART = Object.freeze({
  fury: './assets/img/card-fury.jpg',
  pyre: './assets/img/card-pyre.jpg',
  aegis: './assets/img/card-aegis.jpg',
  chrono: './assets/img/card-chrono.jpg',
});

const CARD_ART_MAP = Object.freeze({
  ember_strike: './assets/img/card-fury.jpg',
  cinder_spark: './assets/img/card-pyre.jpg',
  aegis_ward: './assets/img/card-aegis.jpg',
  chrono_pulse: './assets/img/card-chrono.jpg',
  twin_slash: './assets/img/card-twin_slash.jpg',
  cleave_arc: './assets/img/card-cleave_arc.jpg',
  iron_bash: './assets/img/card-iron_bash.jpg',
  flame_bolt: './assets/img/card-flame_bolt.jpg',
  spark_step: './assets/img/card-spark_step.jpg',
  reckless_lunge: './assets/img/card-reckless_lunge.jpg',
  ember_cloak: './assets/img/card-ember_cloak.jpg',
  gear_shift: './assets/img/card-gear_shift.jpg',
  bastion_stance: './assets/img/card-bastion_stance.jpg',
  cinder_lash: './assets/img/card-cinder_lash.jpg',
  whirl_blade: './assets/img/card-whirl_blade.jpg',
  sly_feint: './assets/img/card-sly_feint.jpg',
  pyre_eruption: './assets/img/card-pyre_eruption.jpg',
  fortify_wall: './assets/img/card-fortify_wall.jpg',
  blood_forge: './assets/img/card-blood_forge.jpg',
  chronal_surge: './assets/img/card-chronal_surge.jpg',
  ignite_core: './assets/img/card-ignite_core.jpg',
  spiked_bulwark: './assets/img/card-spiked_bulwark.jpg',
  crimson_tempest: './assets/img/card-crimson_tempest.jpg',
  phoenix_nova: './assets/img/card-pyre-nova.jpg',
  obsidian_citadel: './assets/img/card-aegis-thorns.jpg',
  time_loop: './assets/img/card-chrono-overdrive.jpg',
  executioner_edge: './assets/img/card-fury-heavy.jpg',
  overdrive_matrix: './assets/img/card-overdrive_matrix.jpg',
});

export function getCardArt(archetype, cardId = null) {
  if (cardId && CARD_ART_MAP[cardId]) return CARD_ART_MAP[cardId];
  return ARCHETYPE_ART[archetype] || ARCHETYPE_ART.fury;
}

export function createCardInstance(cardId, uid, options = {}) {
  return {
    uid,
    id: cardId,
    upgraded: Boolean(options.upgraded),
    enchantment: options.enchantment || null,
  };
}

/**
 * Order-independent compiler: combines base template, upgrade overrides,
 * permanent enchantment sigil, and live hero combat modifiers (strength, weak, relics).
 */
export function compileCard(cardInstance, heroState = null) {
  const tpl = CARDS[cardInstance.id];
  if (!tpl) {
    throw new Error(`Unknown card id: ${cardInstance.id}`);
  }

  const upg = cardInstance.upgraded && tpl.upgraded ? tpl.upgraded : {};
  const merged = { ...tpl, ...upg };

  let cost = merged.cost ?? 1;
  let damage = merged.damage ?? 0;
  const hits = merged.hits ?? (damage > 0 ? 1 : 0);
  let block = merged.block ?? 0;
  let burn = merged.burn ?? 0;
  let draw = merged.draw ?? 0;
  const energyGain = merged.energyGain ?? 0;
  const thorns = merged.thorns ?? 0;
  const strengthGain = merged.strengthGain ?? 0;
  const weak = merged.weak ?? 0;
  const vulnerable = merged.vulnerable ?? 0;
  let heal = merged.heal ?? 0;
  const overclockGain = merged.overclockGain ?? 0;
  const echoNext = merged.echoNext ?? 0;
  const aoe = Boolean(merged.aoe);
  const sly = Boolean(merged.sly);
  const exhaust = Boolean(merged.exhaust);
  const retainsBlock = Boolean(merged.retainsBlock);
  const detonateBurn = Boolean(merged.detonateBurn);

  const enchant = cardInstance.enchantment ? ENCHANTMENTS[cardInstance.enchantment] : null;
  if (enchant) {
    if (enchant.burnBonus) {
      burn += enchant.burnBonus;
    }
    if (enchant.statBonus) {
      if (damage > 0) damage += enchant.statBonus;
      if (block > 0) block += enchant.statBonus;
      if (damage === 0 && block === 0) damage += enchant.statBonus;
    }
    if (enchant.costDelta) {
      if (cost > 0) {
        cost = Math.max(0, cost + enchant.costDelta);
      } else if (enchant.zeroCostDrawBonus) {
        draw += enchant.zeroCostDrawBonus;
      }
    }
    if (enchant.healOnPlay) {
      heal += enchant.healOnPlay;
    }
  }

  // Apply live hero combat state
  if (heroState) {
    if (damage > 0) {
      damage += heroState.strength || 0;
      if (heroState.relics && heroState.relics.includes('glass_prism')) {
        damage = Math.round(damage * 1.35);
      }
      if ((heroState.weak || 0) > 0) {
        damage = Math.max(1, Math.floor(damage * GUARDRAILS.WEAK_MULT));
      }
    }
    if (burn > 0 && heroState.relics && heroState.relics.includes('pyre_heart')) {
      burn += 2;
    }
  }

  return {
    uid: cardInstance.uid,
    id: tpl.id,
    name: cardInstance.upgraded ? `${tpl.name}+` : tpl.name,
    baseName: tpl.name,
    archetype: tpl.archetype,
    rarity: tpl.rarity,
    type: tpl.type,
    upgraded: Boolean(cardInstance.upgraded),
    enchantment: enchant ? enchant.id : null,
    enchantObj: enchant,
    art: getCardArt(tpl.archetype, tpl.id),
    cost,
    damage,
    hits,
    block,
    burn,
    draw,
    energyGain,
    thorns,
    strengthGain,
    weak,
    vulnerable,
    heal,
    overclockGain,
    echoNext,
    echoFirstPlay: Boolean(enchant && enchant.echoFirstPlay),
    aoe,
    sly,
    exhaust,
    retainsBlock,
    detonateBurn,
  };
}

/**
 * Generates clean, self-explaining plain-language rules directly from compiled numbers.
 */
export function describeCard(compiled) {
  const parts = [];
  if (compiled.damage > 0) {
    const scope = compiled.aoe ? 'all enemies' : 'target';
    const mult = compiled.hits > 1 ? ` ×${compiled.hits}` : '';
    parts.push(`Deal ${compiled.damage}${mult} damage to ${scope}.`);
  }
  if (compiled.block > 0) {
    parts.push(`Gain ${compiled.block} Block.`);
  }
  if (compiled.burn > 0) {
    const scope = compiled.aoe ? 'all enemies' : 'target';
    parts.push(`Apply ${compiled.burn} Burn to ${scope}.`);
  }
  if (compiled.detonateBurn) {
    parts.push('Trigger target Burn immediately.');
  }
  if (compiled.vulnerable > 0) {
    parts.push(`Apply ${compiled.vulnerable} Vulnerable.`);
  }
  if (compiled.weak > 0) {
    parts.push(`Apply ${compiled.weak} Weak.`);
  }
  if (compiled.strengthGain > 0) {
    parts.push(`Gain +${compiled.strengthGain} Strength.`);
  }
  if (compiled.thorns > 0) {
    parts.push(`Gain ${compiled.thorns} Thorns.`);
  }
  if (compiled.energyGain > 0) {
    parts.push(`Gain +${compiled.energyGain} Energy.`);
  }
  if (compiled.draw > 0) {
    parts.push(`Draw ${compiled.draw} card${compiled.draw > 1 ? 's' : ''}.`);
  }
  if (compiled.overclockGain > 0) {
    parts.push(`Gain +${compiled.overclockGain}% Overclock.`);
  }
  if (compiled.echoNext > 0) {
    parts.push('Your next card this turn echoes twice.');
  }
  if (compiled.retainsBlock) {
    parts.push('Retain your Block next turn.');
  }
  if (compiled.heal > 0) {
    parts.push(`Heal ${compiled.heal} HP.`);
  }
  if (compiled.sly) {
    parts.push('Sly: casts free at turn end if skipped.');
  }
  if (compiled.exhaust) {
    parts.push('Exhaust.');
  }
  if (compiled.enchantObj) {
    parts.push(`[${compiled.enchantObj.name}: ${compiled.enchantObj.shortDesc}]`);
  }
  return parts.join(' ');
}
