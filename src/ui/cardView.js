import { compileCard, describeCard } from '../engine/cardMath.js';
import { iconSvg } from './icons.js';

export function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const ENCHANT_ICON = Object.freeze({
  blazing: 'burn',
  tempered: 'strength',
  swift: 'energy',
  echoing: 'echo',
  vampiric: 'heart',
});

function formatCardRulesHtml(rawText) {
  return escapeHtml(rawText)
    .replace(/\b(\d+\s+Burn|\d+×\d+|\d+\s+damage|Burn)\b/gi, '<span class="kw-fire">$1</span>')
    .replace(/\b(\d+\s+Block|Block)\b/gi, '<span class="kw-block">$1</span>')
    .replace(/\b(\d+\s+Vulnerable|\d+\s+Weak|Vulnerable|Weak)\b/gi, '<span class="kw-debuff">$1</span>')
    .replace(/\b(\+?\d+\s+Strength|\+?\d+\s+Energy|\+?\d+%\s+Overclock|\d+\s+Thorns|Sly|Exhaust|Echo|echoes)\b/gi, '<span class="kw-gold">$1</span>');
}

export function renderCardHtml(cardInstance, options = {}) {
  const {
    heroState = null,
    status = null,
    isCasting = false,
    footerHtml = '',
    extraClass = '',
    attrs = '',
    fanStyle = '',
    clickableAction = '',
    clickableId = '',
    disabled = false,
  } = options;
  const compiled = compileCard(cardInstance, heroState);
  const desc = describeCard(compiled);

  const stateClass = status === 'played' || status === 'sly_played'
    ? 'is-played'
    : status === 'skipped'
      ? 'is-skipped'
      : '';
  const castClass = isCasting ? 'is-casting' : '';
  const clickClass = clickableAction ? 'is-clickable-card' : '';
  const disClass = disabled ? 'is-disabled-card' : '';

  const enchantTag = compiled.enchantObj
    ? `<span class="card-enchant-tag">${iconSvg(ENCHANT_ICON[compiled.enchantObj.id] || 'echo', 11)} ${escapeHtml(compiled.enchantObj.name)}</span>`
    : '';

  const statusText = status === 'sly_played'
    ? 'Sly Cast'
    : status === 'played'
      ? 'Cast'
      : status === 'skipped'
        ? (compiled.sly ? 'Sly Queued' : 'Skipped')
        : '';

  const tag = clickableAction ? 'button' : 'div';
  const actionAttrs = clickableAction
    ? `type="button" data-action="${clickableAction}" data-id="${escapeHtml(clickableId)}" ${disabled ? 'disabled' : ''}`
    : '';

  return `
    <${tag} class="game-card arch-${compiled.archetype} rarity-${compiled.rarity} ${stateClass} ${castClass} ${clickClass} ${disClass} ${extraClass}" ${fanStyle ? `style="${fanStyle}"` : ''} ${actionAttrs} ${attrs}>
      <span class="card-cost-gem" title="Energy Cost">${compiled.cost}</span>
      <div class="card-title-ribbon">
        <span class="card-name ${compiled.upgraded ? 'upgraded' : ''}">${escapeHtml(compiled.name)}</span>
      </div>
      <div class="card-frame-inner">
        <div class="card-art-wrap">
          <img class="card-art" src="${compiled.art}" alt="${escapeHtml(compiled.baseName)}" loading="lazy" />
          <span class="card-type-jewel">${escapeHtml(compiled.type)}</span>
        </div>
        <div class="card-body">
          ${enchantTag}
          <div class="card-desc">${formatCardRulesHtml(desc)}</div>
          ${statusText ? `<div class="card-status-chip">${statusText}</div>` : ''}
          ${footerHtml}
        </div>
      </div>
    </${tag}>
  `;
}
