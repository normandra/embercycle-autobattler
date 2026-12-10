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

export function renderCardHtml(cardInstance, options = {}) {
  const {
    heroState = null,
    status = null,
    isCasting = false,
    footerHtml = '',
    extraClass = '',
    attrs = '',
    fanStyle = '',
  } = options;
  const compiled = compileCard(cardInstance, heroState);
  const desc = describeCard(compiled);

  const stateClass = status === 'played' || status === 'sly_played'
    ? 'is-played'
    : status === 'skipped'
      ? 'is-skipped'
      : '';
  const castClass = isCasting ? 'is-casting' : '';

  const enchantTag = compiled.enchantObj
    ? `<span class="card-enchant-tag">${iconSvg(ENCHANT_ICON[compiled.enchantObj.id] || 'echo', 12)} ${escapeHtml(compiled.enchantObj.name)}</span>`
    : '';

  const statusText = status === 'sly_played'
    ? 'Sly Cast'
    : status === 'played'
      ? 'Cast'
      : status === 'skipped'
        ? (compiled.sly ? 'Sly Queued' : 'Skipped')
        : '';

  return `
    <div class="game-card arch-${compiled.archetype} rarity-${compiled.rarity} ${stateClass} ${castClass} ${extraClass}" ${fanStyle ? `style="${fanStyle}"` : ''} ${attrs}>
      <div class="card-frame-inner">
        <div class="card-header-bar">
          <span class="card-cost" title="Energy Cost">${compiled.cost}</span>
          <span class="card-name ${compiled.upgraded ? 'upgraded' : ''}">${escapeHtml(compiled.name)}</span>
          <span class="card-type-gem">${escapeHtml(compiled.type)}</span>
        </div>
        <div class="card-art-wrap">
          <img class="card-art" src="${compiled.art}" alt="${escapeHtml(compiled.baseName)}" loading="lazy" />
          <span class="card-rarity-ribbon ${compiled.rarity}">${compiled.rarity}</span>
        </div>
        <div class="card-body">
          ${enchantTag}
          <div class="card-desc">${escapeHtml(desc)}</div>
          ${statusText ? `<div class="card-status-chip">${statusText}</div>` : ''}
          ${footerHtml}
        </div>
      </div>
    </div>
  `;
}
