import { compileCard, describeCard } from '../engine/cardMath.js';

export function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderCardHtml(cardInstance, options = {}) {
  const { heroState = null, status = null, isCasting = false, footerHtml = '', extraClass = '', attrs = '' } = options;
  const compiled = compileCard(cardInstance, heroState);
  const desc = describeCard(compiled);

  const stateClass = status === 'played' || status === 'sly_played'
    ? 'is-played'
    : status === 'skipped'
      ? 'is-skipped'
      : '';
  const castClass = isCasting ? 'is-casting' : '';

  const enchantTag = compiled.enchantObj
    ? `<span class="card-enchant-tag">${compiled.enchantObj.badge} ${escapeHtml(compiled.enchantObj.name)}</span>`
    : '';

  const statusText = status === 'sly_played'
    ? 'Sly Cast!'
    : status === 'played'
      ? 'Cast'
      : status === 'skipped'
        ? (compiled.sly ? 'Queued Sly' : 'Skipped')
        : '';

  return `
    <div class="game-card arch-${compiled.archetype} ${stateClass} ${castClass} ${extraClass}" ${attrs}>
      <div class="card-art-wrap">
        <img class="card-art" src="${compiled.art}" alt="${escapeHtml(compiled.baseName)}" loading="lazy" />
        <span class="card-cost" title="Energy Cost">${compiled.cost}</span>
        <span class="card-rarity ${compiled.rarity}">${compiled.rarity}</span>
      </div>
      <div class="card-body">
        <div class="card-name ${compiled.upgraded ? 'upgraded' : ''}">${escapeHtml(compiled.name)}</div>
        ${enchantTag}
        <div class="card-desc">${escapeHtml(desc)}</div>
        ${statusText ? `<div class="card-status-chip">${statusText}</div>` : ''}
        ${footerHtml}
      </div>
    </div>
  `;
}
