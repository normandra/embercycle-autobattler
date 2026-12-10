import { CARDS, ENCHANTMENTS, GUARDRAILS, RELICS } from '../config/balance.js';
import { compileCard, describeCard } from '../engine/cardMath.js';
import { escapeHtml, renderCardHtml } from './cardView.js';

const NODE_META = Object.freeze({
  normal: { icon: '⚔', label: 'Battle' },
  elite: { icon: '☠', label: 'Elite' },
  shop: { icon: '🛒', label: 'Shop' },
  campfire: { icon: '🔥', label: 'Forge' },
  event: { icon: '?', label: 'Event' },
  boss: { icon: '👑', label: 'Boss' },
});

export function renderAppHtml(state) {
  const { run, ui } = state;
  const showHud = run.phase !== 'title' && run.hero;

  return `
    ${showHud ? renderHud(run, ui) : ''}
    <main class="stage">
      ${renderPhase(run, ui)}
    </main>
    ${ui.deckModalOpen ? renderDeckModal(run, ui) : ''}
    ${ui.toast ? `<div class="toast-banner">${escapeHtml(ui.toast)}</div>` : ''}
  `;
}

function renderHud(run, ui) {
  const h = run.hero;
  const relicChips = h.relics
    .map((id) => {
      const r = RELICS[id];
      if (!r) return '';
      return `<span class="relic-chip" tabindex="0" data-tip="${escapeHtml(`${r.name}: ${r.desc}`)}">${r.badge} ${escapeHtml(r.name)}</span>`;
    })
    .join('');

  return `
    <header class="hud-bar">
      <div class="hud-group">
        <span class="hud-pill floor">Act ${run.act} · Floor ${run.floor}/15</span>
        <span class="hud-pill hp">♥ ${h.hp}/${h.maxHp}</span>
        <span class="hud-pill gold">🪙 ${h.gold}G</span>
        <div class="relic-strip">${relicChips}</div>
      </div>
      <div class="hud-group">
        <button class="btn-secondary" data-action="open-deck">Cycle Deck (${run.deck.length})</button>
        <button class="btn-secondary" data-action="toggle-mute">${ui.muted ? '🔇 Muted' : '🔊 SFX'}</button>
        ${ui.canInstall ? `<button class="btn-primary" data-action="install-pwa">Install App</button>` : ''}
        <button class="btn-secondary" data-action="back-title" title="Return to Title">Title</button>
      </div>
    </header>
  `;
}

function renderPhase(run, ui) {
  switch (run.phase) {
    case 'title':
      return renderTitle(run, ui);
    case 'blessing':
      return renderBlessing(run);
    case 'map':
      return renderMap(run);
    case 'combat':
      return renderCombat(run, ui);
    case 'reward':
      return renderReward(run);
    case 'shop':
      return renderShop(run, ui);
    case 'campfire':
      return renderCampfire(run, ui);
    case 'event':
      return renderEvent(run);
    case 'victory':
    case 'defeat':
      return renderEndScreen(run);
    default:
      return '';
  }
}

function renderTitle(run, ui) {
  const meta = run.getMeta();
  const hasSave = run.hasSavedRun();
  return `
    <section class="title-hero">
      <div>
        <span class="title-kicker">Roguelike Auto-Deckbuilder</span>
        <h1 class="title-h1">EMBERCYCLE</h1>
        <p class="title-sub">
          Arrange your cards into a living combat loop. Your deck casts itself in order every turn—upgrade, imbue permanent sigils, prune bloat, and trigger Overclock to shatter the Chronos Sovereign.
        </p>
        <div class="title-actions">
          <button class="btn-primary" data-action="new-run">Start New Run</button>
          ${hasSave ? `<button class="btn-secondary" data-action="continue-run">Continue Saved Run</button>` : ''}
          ${ui.canInstall ? `<button class="btn-secondary" data-action="install-pwa">Install PWA</button>` : ''}
        </div>
        <div class="how-strip">
          <div class="how-card">
            <strong>1. Ordered Cycle</strong>
            Cards draw and auto-cast left-to-right. Wrapping your deck triggers <em>Cycle Surge</em> (+1 Energy).
          </div>
          <div class="how-card">
            <strong>2. Tactical Agency</strong>
            Click enemies to Focus Target, reorder your Deck Sequence between fights, and fire <em>Overclock</em> at 100%.
          </div>
          <div class="how-card">
            <strong>3. Forge &amp; Imbue</strong>
            Stack Upgrades (+) with permanent Sigil Enchantments at Shops, Forges, and Spire Events.
          </div>
        </div>
      </div>
      <div class="title-portrait-wrap">
        <img class="title-portrait" src="./assets/img/hero.jpg" alt="The Emberblade" />
        <div class="meta-stats">
          <span>Runs: ${meta.runs}</span>
          <span>Wins: ${meta.wins}</span>
          <span>Best Floor: ${meta.bestFloor}/15</span>
        </div>
      </div>
    </section>
  `;
}

function renderBlessing(run) {
  const blessings = run.getAvailableBlessings();
  return `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2 class="panel-title">Floor 0 · The Ancient's Blessing</h2>
          <p style="margin:4px 0 0;color:var(--text-muted)">Choose how your Emberblade enters the Spire.</p>
        </div>
      </div>
      <div class="choice-grid-3">
        ${blessings
          .map(
            (b) => `
          <button class="blessing-card" data-action="pick-blessing" data-id="${b.id}">
            <span class="blessing-badge">${b.badge}</span>
            <strong style="font-size:1.08rem;color:var(--gold)">${escapeHtml(b.name)}</strong>
            <span style="color:#d6cee3;font-size:0.9rem">${escapeHtml(b.desc)}</span>
          </button>
        `
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderMap(run) {
  const reachable = new Set(run.getReachableNodeIds());
  const actNames = ['Act I · Ember Halls', 'Act II · Pyre Forge', 'Act III · Chronos Apex'];

  const cols = [1, 2, 3].map((actNum) => {
    const actFloors = run.map.filter((row) => row[0].act === actNum).slice().reverse();
    return `
      <div class="act-column">
        <div class="act-header">${actNames[actNum - 1]}</div>
        ${actFloors
          .map((row) => {
            const isBoss = row.length === 1;
            return `
              <div class="map-floor-row">
                <span class="floor-num">F${row[0].floor}</span>
                <div class="floor-nodes ${isBoss ? 'boss-row' : ''}">
                  ${row
                    .map((n) => {
                      const meta = NODE_META[n.type] || NODE_META.normal;
                      const isReach = reachable.has(n.id);
                      const isCur = run.currentNodeId === n.id;
                      const cls = [
                        'map-node',
                        isReach ? 'reachable' : '',
                        n.visited ? 'visited' : '',
                        isCur ? 'current' : '',
                      ]
                        .filter(Boolean)
                        .join(' ');
                      return `
                        <button class="${cls}" ${isReach ? '' : 'disabled'} data-action="pick-node" data-id="${n.id}">
                          <span class="node-icon">${meta.icon}</span>
                          <span>${meta.label}</span>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  });

  return `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2 class="panel-title">Spire Ascent Map</h2>
          <p style="margin:4px 0 0;color:var(--text-muted)">Select a highlighted node to advance. Edit your Cycle Sequence anytime before entering combat.</p>
        </div>
        <button class="btn-primary" data-action="open-deck">Reorder Cycle (${run.deck.length})</button>
      </div>
      <div class="map-acts">${cols.join('')}</div>
    </section>
  `;
}

function renderCombat(run, ui) {
  const c = run.combat;
  if (!c) return '';
  const h = c.hero;
  const heroPct = Math.max(0, Math.round((h.hp / h.maxHp) * 100));
  const ocReady = h.overclock >= GUARDRAILS.OVERCLOCK_MAX;

  const enemyCards = c.enemies
    .map((e) => {
      const dead = e.hp <= 0;
      const focused = c.focusUid === e.uid && !dead;
      const pct = Math.max(0, Math.round((e.hp / e.maxHp) * 100));
      const intent = c.getCurrentIntent(e);
      const isDef = intent.type === 'block' || intent.type === 'buff';
      const intentIcon = isDef ? '🛡' : '⚔';
      return `
        <div class="combatant-box enemy-card ${focused ? 'focused' : ''} ${dead ? 'dead' : ''} ${ui.hitEnemyUid === e.uid ? 'hit-flash' : ''}" data-action="focus-enemy" data-id="${e.uid}">
          <div class="portrait-row">
            <img class="unit-img" src="${e.img}" alt="${escapeHtml(e.name)}" />
            <div class="unit-meta">
              <div class="unit-name">
                <span>${escapeHtml(e.name)}</span>
                ${focused ? '<span class="focus-tag">TARGET</span>' : ''}
              </div>
              ${!dead ? `<span class="intent-badge ${isDef ? 'defend' : ''}">${intentIcon} ${escapeHtml(intent.label)}</span>` : '<span class="status-pill">Defeated</span>'}
              ${e.inPhase2 ? '<span class="status-pill vuln">Phase II</span>' : ''}
            </div>
          </div>
          <div class="hp-bar-track">
            <div class="hp-bar-fill" style="width:${pct}%"></div>
            <div class="hp-bar-text">${e.hp} / ${e.maxHp}</div>
          </div>
          <div class="status-row">
            ${e.block > 0 ? `<span class="status-pill block">🛡 ${e.block}</span>` : ''}
            ${e.burn > 0 ? `<span class="status-pill burn">🔥 ${e.burn} Burn</span>` : ''}
            ${e.strength > 0 ? `<span class="status-pill str">⚔ +${e.strength}</span>` : ''}
            ${e.thorns > 0 ? `<span class="status-pill str">🌵 ${e.thorns}</span>` : ''}
            ${e.vulnerable > 0 ? `<span class="status-pill vuln">Vuln ${e.vulnerable}</span>` : ''}
            ${e.weak > 0 ? `<span class="status-pill vuln">Weak ${e.weak}</span>` : ''}
          </div>
        </div>
      `;
    })
    .join('');

  // Next in cycle preview
  const nextPreview = [];
  for (let offset = 0; offset < Math.min(3, c.cycleDeck.length); offset += 1) {
    const idx = (c.drawIndex + offset) % c.cycleDeck.length;
    const inst = c.cycleDeck[idx];
    if (inst && !inst.exhausted) {
      const tpl = CARDS[inst.id];
      nextPreview.push(`${inst.upgraded ? `${tpl.name}+` : tpl.name}`);
    }
  }

  return `
    <section class="arena-stage">
      <div class="combatant-box ${ui.heroHit ? 'hit-flash' : ''}">
        <div class="portrait-row">
          <img class="unit-img" src="./assets/img/hero.jpg" alt="${escapeHtml(h.name)}" />
          <div class="unit-meta">
            <div class="unit-name">
              <span>${escapeHtml(h.name)}</span>
              <span class="status-pill energy">⚡ ${h.energy}/${h.baseEnergy}</span>
            </div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-top:4px">
              Turn ${c.turn} · Overclock ${h.overclock}%
            </div>
          </div>
        </div>
        <div class="hp-bar-track">
          <div class="hp-bar-fill hero-fill" style="width:${heroPct}%"></div>
          <div class="hp-bar-text">${h.hp} / ${h.maxHp}</div>
        </div>
        <div class="status-row">
          ${h.block > 0 ? `<span class="status-pill block">🛡 ${h.block}</span>` : ''}
          ${h.strength > 0 ? `<span class="status-pill str">⚔ +${h.strength}</span>` : ''}
          ${h.thorns > 0 ? `<span class="status-pill str">🌵 ${h.thorns}</span>` : ''}
          ${h.echoNext > 0 ? `<span class="status-pill energy">✦ Echo ×${h.echoNext}</span>` : ''}
          ${h.weak > 0 ? `<span class="status-pill vuln">Weak ${h.weak}</span>` : ''}
          ${h.vulnerable > 0 ? `<span class="status-pill vuln">Vuln ${h.vulnerable}</span>` : ''}
        </div>
      </div>

      <div class="enemies-row">${enemyCards}</div>
    </section>

    <section class="controls-strip">
      <div class="controls-left">
        <button class="btn-secondary" data-action="toggle-pause">${ui.paused ? '▶ Resume (P)' : '⏸ Pause (P)'}</button>
        ${[1, 2, 3]
          .map(
            (spd) => `<button class="speed-btn ${ui.speed === spd ? 'active' : ''}" data-action="set-speed" data-speed="${spd}">${spd}×</button>`
          )
          .join('')}
      </div>
      <div class="controls-right">
        <label class="toggle-label">
          <input type="checkbox" data-action="toggle-auto-oc" ${ui.autoOverclock ? 'checked' : ''} />
          Auto-Overclock
        </label>
        <button class="overclock-btn ${ocReady ? 'ready' : ''}" ${ocReady ? '' : 'disabled'} data-action="trigger-overclock">
          ⚡ OVERCLOCK (${h.overclock}%)
        </button>
      </div>
    </section>

    <section class="hand-section">
      <div class="hand-header">
        <strong>Active Turn Hand (Auto-Casts Left → Right)</strong>
        <span>Next in Cycle: ${nextPreview.length ? escapeHtml(nextPreview.join(' → ')) : 'Wrapping...'}</span>
      </div>
      <div class="hand-grid">
        ${c.hand
          .map((slot) =>
            renderCardHtml(slot.instance, {
              heroState: h,
              status: slot.status,
              isCasting: ui.castingUid === slot.instance.uid,
            })
          )
          .join('')}
      </div>
      <div class="combat-log">
        ${ui.combatLog
          .slice(-4)
          .reverse()
          .map((line) => `<div>• ${escapeHtml(line)}</div>`)
          .join('')}
      </div>
    </section>
  `;
}

function renderReward(run) {
  const rw = run.reward;
  if (!rw) return '';
  const relic = rw.relicId ? RELICS[rw.relicId] : null;
  return `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2 class="panel-title">${rw.fromBlessing ? 'Chronicle Draft' : 'Victory Spoils'}</h2>
          <p style="margin:4px 0 0;color:var(--text-muted)">
            ${rw.gold > 0 ? `Gained +${rw.gold} Gold. ` : ''}
            ${relic ? `Relic claimed: ${relic.badge} ${relic.name} (${relic.desc})` : ''}
          </p>
        </div>
        <button class="btn-secondary" data-action="open-deck">Inspect / Reorder Deck</button>
      </div>
      <p style="margin:0 0 12px;color:#d6cee3">Draft 1 card into your Ordered Cycle, or skip to keep your deck lean:</p>
      <div class="choice-grid-3">
        ${rw.cardChoices
          .map((cid) =>
            renderCardHtml(
              { uid: `draft_${cid}`, id: cid, upgraded: false, enchantment: null },
              {
                footerHtml: `<button class="btn-primary" style="margin-top:8px;width:100%" data-action="pick-reward" data-id="${cid}">Add to Cycle</button>`,
              }
            )
          )
          .join('')}
      </div>
      <div style="margin-top:14px;display:flex;justify-content:flex-end">
        <button class="btn-secondary" data-action="skip-reward">Skip Card ${rw.fromBlessing ? '' : `(+${GUARDRAILS.SKIP_REWARD_GOLD}G)`}</button>
      </div>
    </section>
  `;
}

function renderShop(run, ui) {
  const s = run.shop;
  if (!s) return '';
  const enc = ENCHANTMENTS[s.enchantOffer.enchantId];
  const discountNote = run.hero.relics.includes('merchant_crest') ? ' (Merchant Crest -20% active!)' : '';

  if (ui.shopPickerMode) {
    const isEnchant = ui.shopPickerMode === 'enchant';
    const title = isEnchant ? `Imbue ${enc.name} (${enc.shortDesc})` : 'Remove 1 Card from Cycle';
    return `
      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">${escapeHtml(title)}</h2>
          <button class="btn-secondary" data-action="cancel-shop-picker">Cancel</button>
        </div>
        <div class="deck-list">
          ${run.deck
            .map((c, i) => {
              const comp = compileCard(c);
              return `
                <div class="deck-row">
                  <span class="deck-idx">${i + 1}</span>
                  <div class="deck-row-info">
                    <strong>${escapeHtml(comp.name)}</strong> ${comp.enchantObj ? `<span class="card-enchant-tag">${comp.enchantObj.badge} ${escapeHtml(comp.enchantObj.name)}</span>` : ''}
                    <div style="font-size:0.8rem;color:var(--text-muted)">${escapeHtml(describeCard(comp))}</div>
                  </div>
                  <button class="btn-primary" data-action="${isEnchant ? 'confirm-shop-enchant' : 'confirm-shop-remove'}" data-id="${c.uid}">Select</button>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  return `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2 class="panel-title">Spire Merchant${discountNote}</h2>
          <p style="margin:4px 0 0;color:var(--text-muted)">Your Gold: <strong style="color:var(--gold)">${run.hero.gold}G</strong></p>
        </div>
        <div class="hud-group">
          <button class="btn-secondary" data-action="open-deck">Edit Cycle</button>
          <button class="btn-primary" data-action="leave-shop">Leave Shop →</button>
        </div>
      </div>

      <div class="shop-grid">
        ${s.items
          .map((item) =>
            renderCardHtml(
              { uid: item.uid, id: item.cardId, upgraded: false, enchantment: null },
              {
                footerHtml: `<button class="btn-primary" style="margin-top:8px;width:100%" ${item.sold || run.hero.gold < item.price ? 'disabled' : ''} data-action="buy-shop-item" data-id="${item.uid}">${item.sold ? 'Sold' : `Buy (${item.price}G)`}</button>`,
              }
            )
          )
          .join('')}

        ${
          s.relicItem
            ? (() => {
                const rel = RELICS[s.relicItem.relicId];
                return `
                  <div class="game-card" style="padding:14px;justify-content:space-between">
                    <div>
                      <div style="font-size:1.5rem">${rel.badge}</div>
                      <div class="card-name" style="margin:6px 0">${escapeHtml(rel.name)}</div>
                      <div class="card-desc">${escapeHtml(rel.desc)}</div>
                    </div>
                    <button class="btn-primary" style="margin-top:10px" ${s.relicItem.sold || run.hero.gold < s.relicItem.price ? 'disabled' : ''} data-action="buy-shop-item" data-id="${s.relicItem.uid}">${s.relicItem.sold ? 'Sold' : `Buy Relic (${s.relicItem.price}G)`}</button>
                  </div>
                `;
              })()
            : ''
        }
      </div>

      <div class="choice-grid-3" style="margin-top:14px">
        <div class="blessing-card">
          <strong>${enc.badge} Imbue ${escapeHtml(enc.name)} Sigil</strong>
          <span style="font-size:0.84rem;color:var(--text-muted)">${escapeHtml(enc.shortDesc)} on any card in your deck.</span>
          <button class="btn-secondary" ${s.enchantOffer.sold || run.hero.gold < s.enchantOffer.price ? 'disabled' : ''} data-action="open-shop-enchant">${s.enchantOffer.sold ? 'Used' : `Imbue (${s.enchantOffer.price}G)`}</button>
        </div>
        <div class="blessing-card">
          <strong>✂ Purge Card</strong>
          <span style="font-size:0.84rem;color:var(--text-muted)">Remove 1 weak card to speed up Cycle Surges.</span>
          <button class="btn-secondary" ${s.removeUsed || run.deck.length <= 4 || run.hero.gold < s.removePrice ? 'disabled' : ''} data-action="open-shop-remove">${s.removeUsed ? 'Used' : `Remove (${s.removePrice}G)`}</button>
        </div>
        <div class="blessing-card">
          <strong>♥ Ember Draught</strong>
          <span style="font-size:0.84rem;color:var(--text-muted)">Restore 22 HP immediately.</span>
          <button class="btn-secondary" ${s.healUsed || run.hero.hp >= run.hero.maxHp || run.hero.gold < s.healPrice ? 'disabled' : ''} data-action="buy-shop-heal">${s.healUsed ? 'Drunk' : `Heal 22 HP (${s.healPrice}G)`}</button>
        </div>
      </div>
    </section>
  `;
}

function renderCampfire(run, ui) {
  const healAmt = Math.max(10, Math.round(run.hero.maxHp * GUARDRAILS.CAMPFIRE_REST_RATIO));

  if (ui.campfireMode === 'upgrade' || ui.campfireMode === 'enchant') {
    const isUpg = ui.campfireMode === 'upgrade';
    return `
      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">${isUpg ? 'Select Card to Upgrade (+)' : 'Select Card to Imbue with Random Sigil'}</h2>
          <button class="btn-secondary" data-action="cancel-campfire-picker">Back</button>
        </div>
        <div class="deck-list">
          ${run.deck
            .map((c, i) => {
              const comp = compileCard(c);
              const disabled = isUpg && c.upgraded;
              return `
                <div class="deck-row">
                  <span class="deck-idx">${i + 1}</span>
                  <div class="deck-row-info">
                    <strong class="${comp.upgraded ? 'upgraded' : ''}">${escapeHtml(comp.name)}</strong>
                    <div style="font-size:0.8rem;color:var(--text-muted)">${escapeHtml(describeCard(comp))}</div>
                  </div>
                  <button class="btn-primary" ${disabled ? 'disabled' : ''} data-action="confirm-campfire-card" data-id="${c.uid}">${disabled ? 'Maxed' : isUpg ? 'Upgrade +' : 'Imbue Sigil'}</button>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  return `
    <section class="panel">
      <div class="panel-header">
        <h2 class="panel-title">Spire Forge Campfire</h2>
      </div>
      <div class="choice-grid-3">
        <button class="blessing-card" data-action="campfire-rest">
          <span class="blessing-badge">🔥</span>
          <strong style="color:var(--heal)">Rest by the Embers</strong>
          <span style="font-size:0.88rem;color:var(--text-muted)">Heal ${healAmt} HP (30% Max HP).</span>
        </button>
        <button class="blessing-card" data-action="campfire-upgrade">
          <span class="blessing-badge">⚒</span>
          <strong style="color:var(--gold)">Forge Upgrade (+)</strong>
          <span style="font-size:0.88rem;color:var(--text-muted)">Permanently upgrade 1 card's stats or cost.</span>
        </button>
        <button class="blessing-card" data-action="campfire-enchant">
          <span class="blessing-badge">✦</span>
          <strong style="color:var(--chrono)">Runic Imbue</strong>
          <span style="font-size:0.88rem;color:var(--text-muted)">Imbue any card with a random permanent Sigil.</span>
        </button>
      </div>
    </section>
  `;
}

function renderEvent(run) {
  const evt = run.event;
  if (!evt) return '';

  if (evt.pendingCardAction) {
    return `
      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">${escapeHtml(evt.title)} — Choose a Card</h2>
        </div>
        <div class="deck-list">
          ${run.deck
            .map((c, i) => {
              const comp = compileCard(c);
              const disabled = evt.pendingCardAction === 'upgrade' && c.upgraded;
              return `
                <div class="deck-row">
                  <span class="deck-idx">${i + 1}</span>
                  <div class="deck-row-info">
                    <strong>${escapeHtml(comp.name)}</strong>
                    <div style="font-size:0.8rem;color:var(--text-muted)">${escapeHtml(describeCard(comp))}</div>
                  </div>
                  <button class="btn-primary" ${disabled ? 'disabled' : ''} data-action="event-card" data-id="${c.uid}">Select</button>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  return `
    <section class="panel">
      <div class="panel-header">
        <h2 class="panel-title">? ${escapeHtml(evt.title)}</h2>
      </div>
      <p style="font-size:1rem;color:#dfd7eb;max-width:64ch">${escapeHtml(evt.desc)}</p>
      ${
        evt.resolvedText
          ? `<div style="padding:14px;border-radius:12px;background:#211b34;border:1px solid var(--gold);margin:14px 0">${escapeHtml(evt.resolvedText)}</div>
             <button class="btn-primary" data-action="leave-event">Continue Ascent →</button>`
          : `<div style="display:flex;flex-direction:column;gap:10px;margin-top:16px">
              ${evt.choices
                .map((ch) => {
                  const noGold = ch.costGold && run.hero.gold < ch.costGold;
                  const noHp = ch.costHp && run.hero.hp <= ch.costHp;
                  return `
                    <button class="blessing-card" ${noGold || noHp ? 'disabled' : ''} data-action="event-choice" data-id="${ch.id}">
                      <strong style="color:var(--gold)">${escapeHtml(ch.label)}</strong>
                      <span style="font-size:0.88rem;color:var(--text-muted)">${escapeHtml(ch.detail)}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>`
      }
    </section>
  `;
}

function renderEndScreen(run) {
  const won = run.phase === 'victory';
  return `
    <section class="panel" style="text-align:center;padding:34px 20px">
      <h2 class="title-h1" style="font-size:2.4rem">${won ? 'SPIRE CONQUERED' : 'EXTINGUISHED'}</h2>
      <p style="color:#d6cee3;font-size:1.05rem;max-width:52ch;margin:8px auto 20px">
        ${
          won
            ? 'The Chronos Sovereign shatters into golden ash. Your ordered cycle endures atop the Spire.'
            : `Fallen on Act ${run.act}, Floor ${run.floor}. Reorder, prune, and forge a tighter cycle on your next climb.`
        }
      </p>
      <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap">
        <button class="btn-primary" data-action="new-run">Play Again</button>
        <button class="btn-secondary" data-action="back-title">Main Title</button>
      </div>
    </section>
  `;
}

function renderDeckModal(run) {
  const locked = run.phase === 'combat';
  return `
    <div class="modal-backdrop" data-action="close-deck-backdrop">
      <div class="modal-sheet">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Ordered Cycle Deck (${run.deck.length} Cards)</h2>
            <p style="margin:4px 0 0;color:var(--text-muted);font-size:0.86rem">
              ${locked ? 'Inspection only during combat.' : 'Cards cast top-to-bottom. Drag rows or use ↑ / ↓ to craft exact combos.'}
            </p>
          </div>
          <button class="btn-primary" data-action="close-deck">Done</button>
        </div>

        <div class="deck-list">
          ${run.deck
            .map((card, idx) => {
              const comp = compileCard(card);
              return `
                <div class="deck-row" draggable="${!locked}" data-deck-idx="${idx}">
                  <span class="deck-idx">${idx + 1}</span>
                  <div class="deck-row-info">
                    <div>
                      <strong class="${comp.upgraded ? 'upgraded' : ''}">[${comp.cost}⚡] ${escapeHtml(comp.name)}</strong>
                      ${comp.enchantObj ? `<span class="card-enchant-tag">${comp.enchantObj.badge} ${escapeHtml(comp.enchantObj.name)}</span>` : ''}
                    </div>
                    <div style="font-size:0.8rem;color:var(--text-muted)">${escapeHtml(describeCard(comp))}</div>
                  </div>
                  ${
                    !locked
                      ? `<div class="deck-row-actions">
                          <button ${idx === 0 ? 'disabled' : ''} data-action="move-card-up" data-idx="${idx}" title="Move Earlier">↑</button>
                          <button ${idx === run.deck.length - 1 ? 'disabled' : ''} data-action="move-card-down" data-idx="${idx}" title="Move Later">↓</button>
                        </div>`
                      : ''
                  }
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;
}
