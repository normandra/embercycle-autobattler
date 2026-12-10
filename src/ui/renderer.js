import { CARDS, ENCHANTMENTS, GUARDRAILS, RELICS } from '../config/balance.js';
import { compileCard, describeCard } from '../engine/cardMath.js';
import { escapeHtml, renderCardHtml } from './cardView.js';
import { iconSvg } from './icons.js';

const NODE_META = Object.freeze({
  normal: { icon: 'sword', label: 'Battle' },
  elite: { icon: 'skull', label: 'Elite' },
  shop: { icon: 'shop', label: 'Merchant' },
  campfire: { icon: 'forge', label: 'Forge' },
  event: { icon: 'event', label: 'Shrine' },
  boss: { icon: 'boss', label: 'Boss' },
});

const BLESSING_ART = Object.freeze({
  forge_spark: './assets/img/opt-forge-spark.jpg',
  chronicle_draft: './assets/img/opt-chronicle.jpg',
  merchant_favor: './assets/img/opt-merchant-favor.jpg',
});

const EVENT_CHOICE_ART = Object.freeze({
  upgrade: './assets/img/opt-forge-spark.jpg',
  enchant: './assets/img/opt-enchant.jpg',
  leave: './assets/img/opt-merchant-favor.jpg',
  heal: './assets/img/opt-rest.jpg',
  relic: './assets/img/opt-merchant-favor.jpg',
  swift: './assets/img/opt-enchant.jpg',
  prune: './assets/img/opt-purge.jpg',
  decline: './assets/img/opt-rest.jpg',
  vamp: './assets/img/opt-potion.jpg',
  gold: './assets/img/opt-merchant-favor.jpg',
  echo: './assets/img/opt-enchant.jpg',
  remove: './assets/img/opt-purge.jpg',
  rare: './assets/img/opt-chronicle.jpg',
  maxhp: './assets/img/opt-potion.jpg',
});

const ACT_BOSS_PORTRAIT = Object.freeze({
  1: './assets/img/enemy-sentinel.jpg',
  2: './assets/img/enemy-pyromancer.jpg',
  3: './assets/img/boss-chronos.jpg',
});

export function renderAppHtml(state) {
  const { run, ui } = state;
  const showHud = run.phase !== 'title' && run.hero;

  return `
    ${run.phase !== 'combat' ? '<canvas id="ambient-bg-canvas" class="ambient-bg-canvas"></canvas>' : ''}
    ${showHud ? renderHud(run, ui) : ''}
    <main class="stage ${run.phase === 'title' ? 'stage-full' : ''}">
      ${renderPhase(run, ui)}
    </main>
    ${ui.deckModalOpen ? renderDeckModal(run) : ''}
    ${ui.toast ? `<div class="toast-banner">${escapeHtml(ui.toast)}</div>` : ''}
  `;
}

function renderHud(run, ui) {
  const h = run.hero;
  const relicChips = h.relics
    .map((id) => {
      const r = RELICS[id];
      if (!r) return '';
      return `<span class="relic-chip" tabindex="0" data-tip="${escapeHtml(`${r.name}: ${r.desc}`)}">${iconSvg('relic', 14)} <span>${escapeHtml(r.name)}</span></span>`;
    })
    .join('');

  return `
    <header class="hud-bar">
      <div class="hud-group">
        <span class="hud-crest">
          <img src="./assets/icons/icon-192.png" alt="" class="hud-emblem" />
          <strong>Act ${run.act} · Floor ${run.floor}/15</strong>
        </span>
        <span class="hud-pill hp">${iconSvg('heart', 15)} ${h.hp}/${h.maxHp}</span>
        <span class="hud-pill gold">${iconSvg('gold', 15)} ${h.gold}G</span>
        <div class="relic-strip">${relicChips}</div>
      </div>
      <div class="hud-group">
        <button class="btn-ornate" data-action="open-deck">${iconSvg('deck', 15)} Cycle (${run.deck.length})</button>
        <button class="btn-ornate icon-only" data-action="toggle-mute" title="${ui.muted ? 'Unmute' : 'Mute'}">${iconSvg(ui.muted ? 'soundOff' : 'soundOn', 16)}</button>
        ${ui.canInstall ? `<button class="btn-gold" data-action="install-pwa">Install App</button>` : ''}
        <button class="btn-ornate" data-action="back-title">Title</button>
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
      return renderMap(run, ui);
    case 'combat':
      return renderCombatShell(run, ui);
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
    <section class="title-screen">
      <div class="title-backdrop"></div>
      <div class="title-content">
        <div class="title-crest-wrap">
          <img src="./assets/icons/icon-192.png" alt="Embercycle Crest" class="title-crest-icon" />
          <img src="./assets/img/hero.jpg" alt="The Emberblade" class="title-hero-medallion" />
        </div>
        <span class="title-kicker">Roguelike Auto-Deckbuilder</span>
        <h1 class="title-h1">EMBERCYCLE</h1>
        <p class="title-sub">
          Forge a living card cycle. Every turn your deck casts itself in sequence—weave Synergies, imbue Sigils, focus targets, and unleash Overclock atop the Spire.
        </p>
        <div class="title-actions">
          <button class="btn-gold btn-xl" data-action="new-run">${iconSvg('sword', 18)} Enter the Spire</button>
          ${hasSave ? `<button class="btn-ornate btn-xl" data-action="continue-run">${iconSvg('play', 18)} Continue Run</button>` : ''}
          ${ui.canInstall ? `<button class="btn-ornate btn-xl" data-action="install-pwa">Install PWA</button>` : ''}
        </div>
        <div class="title-meta-bar">
          <span>Runs: <strong>${meta.runs}</strong></span>
          <span>Victories: <strong>${meta.wins}</strong></span>
          <span>Best Floor: <strong>${meta.bestFloor}/15</strong></span>
        </div>
      </div>
    </section>
  `;
}

function renderBlessing(run) {
  const blessings = run.getAvailableBlessings();
  return `
    <section class="scene-shell">
      <div class="scene-banner" style="background-image:url('./assets/img/scene-event.jpg')">
        <div class="scene-banner-overlay">
          <span class="scene-tag">Floor 0 · The Threshold</span>
          <h2 class="scene-title">The Ancient's Blessing</h2>
          <p class="scene-sub">Choose your starting boon before stepping into the Ember Halls.</p>
        </div>
      </div>
      <div class="graphic-grid-3">
        ${blessings
          .map(
            (b) => `
          <button class="graphic-choice-card" data-action="pick-blessing" data-id="${b.id}">
            <div class="graphic-choice-art" style="background-image:url('${BLESSING_ART[b.id] || './assets/img/opt-forge-spark.jpg'}')">
              <span class="choice-sheen"></span>
            </div>
            <div class="graphic-choice-body">
              <strong class="choice-title">${escapeHtml(b.name)}</strong>
              <span class="choice-desc">${escapeHtml(b.desc)}</span>
              <span class="choice-cta">Claim Blessing →</span>
            </div>
          </button>
        `
          )
          .join('')}
      </div>
    </section>
  `;
}

function getNodePosPct(node) {
  const actLocalFloor = ((node.floor - 1) % 5) + 1; // 1 (bottom) .. 5 (top boss)
  const yPct = 88 - (actLocalFloor - 1) * 19; // 88, 69, 50, 31, 12
  const xPct = node.type === 'boss' ? 50 : 20 + node.lane * 30; // 20, 50, 80
  return { x: xPct, y: yPct };
}

function renderMap(run, ui) {
  const reachable = new Set(run.getReachableNodeIds());
  const viewAct = ui.mapViewAct || run.act || 1;
  const actTitles = ['Act I · Ember Halls', 'Act II · Pyre Forge', 'Act III · Chronos Apex'];
  const actRows = run.map.filter((row) => row[0].act === viewAct);
  const byId = new Map();
  for (const row of actRows) for (const n of row) byId.set(n.id, n);

  // Build SVG connecting trails within the active Act
  const lines = [];
  for (const row of actRows) {
    for (const node of row) {
      const p1 = getNodePosPct(node);
      for (const nxtId of node.next) {
        const nxt = byId.get(nxtId);
        if (!nxt) continue;
        const p2 = getNodePosPct(nxt);
        const isActiveTrail = (run.currentNodeId === node.id || (!run.currentNodeId && false)) && reachable.has(nxt.id);
        const isVisitedTrail = node.visited && nxt.visited;
        const cx = (p1.x + p2.x) * 0.5 + (p1.x === p2.x ? 0 : (p2.x - p1.x) * 0.15);
        const cy = (p1.y + p2.y) * 0.5;
        lines.push(`
          <path
            d="M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}"
            class="map-trail ${isActiveTrail ? 'active' : ''} ${isVisitedTrail ? 'visited' : ''}"
          />
        `);
      }
    }
  }

  const nodesHtml = [];
  for (const row of actRows) {
    for (const n of row) {
      const pos = getNodePosPct(n);
      const meta = NODE_META[n.type] || NODE_META.normal;
      const isReach = reachable.has(n.id);
      const isCur = run.currentNodeId === n.id;
      const isBoss = n.type === 'boss';
      const cls = [
        'trail-node',
        isBoss ? 'is-boss' : '',
        isReach ? 'reachable' : '',
        n.visited ? 'visited' : '',
        isCur ? 'current' : '',
      ]
        .filter(Boolean)
        .join(' ');

      nodesHtml.push(`
        <button
          class="${cls}"
          style="left:${pos.x}%;top:${pos.y}%"
          ${isReach ? '' : 'disabled'}
          data-action="pick-node"
          data-id="${n.id}"
          title="Floor ${n.floor}: ${meta.label}"
        >
          ${
            isBoss
              ? `<img src="${ACT_BOSS_PORTRAIT[viewAct]}" alt="Act Boss" class="boss-medallion-img" />`
              : `<span class="trail-node-icon">${iconSvg(meta.icon, 20)}</span>`
          }
          <span class="trail-node-label">F${n.floor} · ${meta.label}</span>
        </button>
      `);
    }
  }

  return `
    <section class="scene-shell">
      <div class="map-top-bar">
        <div class="act-tabs">
          ${[1, 2, 3]
            .map(
              (a) => `
            <button class="act-tab ${viewAct === a ? 'active' : ''}" data-action="view-act" data-act="${a}">
              ${actTitles[a - 1]}
            </button>
          `
            )
            .join('')}
        </div>
        <button class="btn-gold" data-action="open-deck">${iconSvg('deck', 16)} Arrange Cycle (${run.deck.length})</button>
      </div>

      <div class="spire-map-board">
        <svg class="map-paths-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          ${lines.join('')}
        </svg>
        ${nodesHtml.join('')}
      </div>
    </section>
  `;
}

// Combat screen keeps <canvas id="combat-canvas"> intact and updates only HUD + Deck Tray!
export function renderCombatShell(run, ui) {
  return `
    <section class="combat-viewport">
      <div class="arena-canvas-frame">
        <canvas id="combat-canvas" class="combat-canvas"></canvas>
      </div>
      <div id="combat-tray-root" class="combat-tray-wrap">
        ${renderCombatTrayInner(run, ui)}
      </div>
    </section>
  `;
}

export function renderCombatTrayInner(run, ui) {
  const c = run.combat;
  if (!c) return '';
  const h = c.hero;
  const ocReady = h.overclock >= GUARDRAILS.OVERCLOCK_MAX;
  const total = c.hand.length;

  const cardsHtml = c.hand
    .map((slot, idx) => {
      const mid = (total - 1) * 0.5;
      const offset = idx - mid;
      const rot = offset * 1.8;
      const liftY = Math.abs(offset) * 3;
      return renderCardHtml(slot.instance, {
        heroState: h,
        status: slot.status,
        isCasting: ui.castingUid === slot.instance.uid,
        fanStyle: `--fan-rot:${rot.toFixed(1)}deg;--fan-y:${liftY.toFixed(1)}px`,
      });
    })
    .join('');

  return `
    <div class="combat-deck-tray">
      <div class="tray-orb-col">
        <div class="energy-orb" title="Current Energy">
          ${iconSvg('energy', 16)}
          <strong>${h.energy}/${h.baseEnergy}</strong>
          <span>ENERGY</span>
        </div>
        <button class="overclock-orb ${ocReady ? 'ready' : ''}" ${ocReady ? '' : 'disabled'} data-action="trigger-overclock" title="Spacebar to Overclock">
          ${iconSvg('overclock', 18)}
          <strong>${h.overclock}%</strong>
          <span>OVERCLOCK</span>
        </button>
      </div>

      <div class="tray-cards-fan">
        ${cardsHtml}
      </div>

      <div class="tray-controls-col">
        <div class="tray-ctrl-row">
          <button class="btn-ornate" data-action="toggle-pause">${iconSvg(ui.paused ? 'play' : 'pause', 15)} ${ui.paused ? 'Resume' : 'Pause'}</button>
          <div class="speed-pills">
            ${[1, 2, 3]
              .map(
                (spd) => `<button class="speed-btn ${ui.speed === spd ? 'active' : ''}" data-action="set-speed" data-speed="${spd}">${spd}×</button>`
              )
              .join('')}
          </div>
        </div>
        <label class="toggle-label">
          <input type="checkbox" data-action="toggle-auto-oc" ${ui.autoOverclock ? 'checked' : ''} />
          Auto-Overclock (Space)
        </label>
        <div class="tray-log-line">
          Turn ${c.turn} · ${escapeHtml(ui.combatLog[ui.combatLog.length - 1] || 'Click enemy to Focus Target')}
        </div>
      </div>
    </div>
  `;
}

function renderReward(run) {
  const rw = run.reward;
  if (!rw) return '';
  const relic = rw.relicId ? RELICS[rw.relicId] : null;
  return `
    <section class="scene-shell">
      <div class="scene-banner compact" style="background-image:url('./assets/img/arena-bg.jpg')">
        <div class="scene-banner-overlay">
          <span class="scene-tag">${rw.fromBlessing ? 'Chronicle Draft' : 'Encounter Cleared'}</span>
          <h2 class="scene-title">${rw.fromBlessing ? 'Anchor Your Cycle' : 'Victory Spoils'}</h2>
          <p class="scene-sub">
            ${rw.gold > 0 ? `+${rw.gold} Gold plundered. ` : ''}
            ${relic ? `Relic claimed: ${relic.name} (${relic.desc})` : 'Select 1 card to weave into your Ordered Cycle.'}
          </p>
        </div>
      </div>

      <div class="reward-cards-row">
        ${rw.cardChoices
          .map((cid) =>
            renderCardHtml(
              { uid: `draft_${cid}`, id: cid, upgraded: false, enchantment: null },
              {
                extraClass: 'draft-card-lift',
                footerHtml: `<button class="btn-gold" style="margin-top:8px;width:100%" data-action="pick-reward" data-id="${cid}">Add to Cycle</button>`,
              }
            )
          )
          .join('')}
      </div>

      <div class="reward-footer">
        <button class="btn-ornate" data-action="open-deck">${iconSvg('deck', 15)} Reorder Cycle</button>
        <button class="btn-ornate" data-action="skip-reward">Skip Card ${rw.fromBlessing ? '' : `(+${GUARDRAILS.SKIP_REWARD_GOLD}G)`}</button>
      </div>
    </section>
  `;
}

function renderShop(run, ui) {
  const s = run.shop;
  if (!s) return '';
  const enc = ENCHANTMENTS[s.enchantOffer.enchantId];
  const discountNote = run.hero.relics.includes('merchant_crest') ? ' · Merchant Crest -20% Active' : '';

  if (ui.shopPickerMode) {
    const isEnchant = ui.shopPickerMode === 'enchant';
    return renderCardPickerPanel(
      run,
      isEnchant ? `Imbue ${enc.name} (${enc.shortDesc})` : 'Purge 1 Card from Cycle',
      isEnchant ? 'confirm-shop-enchant' : 'confirm-shop-remove',
      'cancel-shop-picker'
    );
  }

  return `
    <section class="scene-shell">
      <div class="scene-banner" style="background-image:url('./assets/img/scene-shop.jpg')">
        <div class="scene-banner-overlay">
          <span class="scene-tag">Spire Merchant${discountNote}</span>
          <h2 class="scene-title">Vault of Ember &amp; Brass</h2>
          <p class="scene-sub">Available Coin: <strong style="color:var(--gold)">${run.hero.gold}G</strong></p>
        </div>
        <div class="scene-banner-actions">
          <button class="btn-ornate" data-action="open-deck">${iconSvg('deck', 15)} Edit Cycle</button>
          <button class="btn-gold" data-action="leave-shop">Leave Merchant →</button>
        </div>
      </div>

      <div class="shop-cards-row">
        ${s.items
          .map((item) =>
            renderCardHtml(
              { uid: item.uid, id: item.cardId, upgraded: false, enchantment: null },
              {
                footerHtml: `<button class="btn-gold" style="margin-top:8px;width:100%" ${item.sold || run.hero.gold < item.price ? 'disabled' : ''} data-action="buy-shop-item" data-id="${item.uid}">${item.sold ? 'Sold' : `Buy · ${item.price}G`}</button>`,
              }
            )
          )
          .join('')}

        ${
          s.relicItem
            ? (() => {
                const rel = RELICS[s.relicItem.relicId];
                return `
                  <div class="graphic-choice-card relic-shop-card">
                    <div class="graphic-choice-art" style="background-image:url('./assets/img/opt-merchant-favor.jpg')">
                      <span class="relic-float-badge">${iconSvg('relic', 22)}</span>
                    </div>
                    <div class="graphic-choice-body">
                      <strong class="choice-title">${escapeHtml(rel.name)}</strong>
                      <span class="choice-desc">${escapeHtml(rel.desc)}</span>
                      <button class="btn-gold" style="margin-top:auto" ${s.relicItem.sold || run.hero.gold < s.relicItem.price ? 'disabled' : ''} data-action="buy-shop-item" data-id="${s.relicItem.uid}">${s.relicItem.sold ? 'Claimed' : `Buy Relic · ${s.relicItem.price}G`}</button>
                    </div>
                  </div>
                `;
              })()
            : ''
        }
      </div>

      <div class="graphic-grid-3">
        <div class="graphic-choice-card">
          <div class="graphic-choice-art" style="background-image:url('./assets/img/opt-enchant.jpg')"></div>
          <div class="graphic-choice-body">
            <strong class="choice-title">Imbue ${escapeHtml(enc.name)} Sigil</strong>
            <span class="choice-desc">${escapeHtml(enc.shortDesc)} permanently on any card.</span>
            <button class="btn-ornate" style="margin-top:auto" ${s.enchantOffer.sold || run.hero.gold < s.enchantOffer.price ? 'disabled' : ''} data-action="open-shop-enchant">${s.enchantOffer.sold ? 'Used' : `Imbue · ${s.enchantOffer.price}G`}</button>
          </div>
        </div>
        <div class="graphic-choice-card">
          <div class="graphic-choice-art" style="background-image:url('./assets/img/opt-purge.jpg')"></div>
          <div class="graphic-choice-body">
            <strong class="choice-title">Purge Weak Card</strong>
            <span class="choice-desc">Remove 1 card to reach Cycle Surges faster.</span>
            <button class="btn-ornate" style="margin-top:auto" ${s.removeUsed || run.deck.length <= 4 || run.hero.gold < s.removePrice ? 'disabled' : ''} data-action="open-shop-remove">${s.removeUsed ? 'Used' : `Purge · ${s.removePrice}G`}</button>
          </div>
        </div>
        <div class="graphic-choice-card">
          <div class="graphic-choice-art" style="background-image:url('./assets/img/opt-potion.jpg')"></div>
          <div class="graphic-choice-body">
            <strong class="choice-title">Ember Draught</strong>
            <span class="choice-desc">Restore 22 HP immediately.</span>
            <button class="btn-ornate" style="margin-top:auto" ${s.healUsed || run.hero.hp >= run.hero.maxHp || run.hero.gold < s.healPrice ? 'disabled' : ''} data-action="buy-shop-heal">${s.healUsed ? 'Drunk' : `Heal 22 HP · ${s.healPrice}G`}</button>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderCampfire(run, ui) {
  const healAmt = Math.max(10, Math.round(run.hero.maxHp * GUARDRAILS.CAMPFIRE_REST_RATIO));

  if (ui.campfireMode === 'upgrade' || ui.campfireMode === 'enchant') {
    const isUpg = ui.campfireMode === 'upgrade';
    return renderCardPickerPanel(
      run,
      isUpg ? 'Temper a Card (+)' : 'Imbue a Card with a Random Sigil',
      'confirm-campfire-card',
      'cancel-campfire-picker',
      isUpg
    );
  }

  return `
    <section class="scene-shell">
      <div class="scene-banner" style="background-image:url('./assets/img/scene-campfire.jpg')">
        <div class="scene-banner-overlay">
          <span class="scene-tag">Sanctuary Forge</span>
          <h2 class="scene-title">Ember Anvil &amp; Hearth</h2>
          <p class="scene-sub">Tend your wounds or permanently refine your Cycle.</p>
        </div>
      </div>

      <div class="graphic-grid-3">
        <button class="graphic-choice-card" data-action="campfire-rest">
          <div class="graphic-choice-art" style="background-image:url('./assets/img/opt-rest.jpg')"></div>
          <div class="graphic-choice-body">
            <strong class="choice-title">Rest by the Embers</strong>
            <span class="choice-desc">Heal ${healAmt} HP (30% Max HP).</span>
            <span class="choice-cta">Recover Vitality →</span>
          </div>
        </button>
        <button class="graphic-choice-card" data-action="campfire-upgrade">
          <div class="graphic-choice-art" style="background-image:url('./assets/img/opt-forge-spark.jpg')"></div>
          <div class="graphic-choice-body">
            <strong class="choice-title">Forge Upgrade (+)</strong>
            <span class="choice-desc">Permanently temper 1 card's damage, block, or cost.</span>
            <span class="choice-cta">Temper Card →</span>
          </div>
        </button>
        <button class="graphic-choice-card" data-action="campfire-enchant">
          <div class="graphic-choice-art" style="background-image:url('./assets/img/opt-enchant.jpg')"></div>
          <div class="graphic-choice-body">
            <strong class="choice-title">Runic Sigil Imbue</strong>
            <span class="choice-desc">Channel a random permanent Sigil onto any card.</span>
            <span class="choice-cta">Imbue Sigil →</span>
          </div>
        </button>
      </div>
    </section>
  `;
}

function renderEvent(run) {
  const evt = run.event;
  if (!evt) return '';

  if (evt.pendingCardAction) {
    return renderCardPickerPanel(
      run,
      `${evt.title} — Choose a Card`,
      'event-card',
      null,
      evt.pendingCardAction === 'upgrade'
    );
  }

  return `
    <section class="scene-shell">
      <div class="scene-banner" style="background-image:url('./assets/img/scene-event.jpg')">
        <div class="scene-banner-overlay">
          <span class="scene-tag">Spire Mystery</span>
          <h2 class="scene-title">${escapeHtml(evt.title)}</h2>
          <p class="scene-sub">${escapeHtml(evt.desc)}</p>
        </div>
      </div>

      ${
        evt.resolvedText
          ? `
          <div class="ornate-callout">
            <p>${escapeHtml(evt.resolvedText)}</p>
            <button class="btn-gold" data-action="leave-event">Continue Ascent →</button>
          </div>
          `
          : `
          <div class="graphic-grid-${evt.choices.length >= 3 ? '3' : '2'}">
            ${evt.choices
              .map((ch) => {
                const noGold = ch.costGold && run.hero.gold < ch.costGold;
                const noHp = ch.costHp && run.hero.hp <= ch.costHp;
                const img = EVENT_CHOICE_ART[ch.id] || './assets/img/opt-chronicle.jpg';
                return `
                  <button class="graphic-choice-card" ${noGold || noHp ? 'disabled' : ''} data-action="event-choice" data-id="${ch.id}">
                    <div class="graphic-choice-art" style="background-image:url('${img}')"></div>
                    <div class="graphic-choice-body">
                      <strong class="choice-title">${escapeHtml(ch.label)}</strong>
                      <span class="choice-desc">${escapeHtml(ch.detail)}</span>
                      <span class="choice-cta">${noGold ? 'Not enough Gold' : noHp ? 'HP too low' : 'Choose →'}</span>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
          `
      }
    </section>
  `;
}

function renderCardPickerPanel(run, title, confirmAction, cancelAction, skipAlreadyUpgraded = false) {
  return `
    <section class="scene-shell">
      <div class="map-top-bar">
        <h2 class="scene-title" style="margin:0">${escapeHtml(title)}</h2>
        ${cancelAction ? `<button class="btn-ornate" data-action="${cancelAction}">Back</button>` : ''}
      </div>
      <div class="picker-card-grid">
        ${run.deck
          .map((c) => {
            const disabled = skipAlreadyUpgraded && c.upgraded;
            return renderCardHtml(c, {
              footerHtml: `<button class="btn-gold" style="margin-top:8px;width:100%" ${disabled ? 'disabled' : ''} data-action="${confirmAction}" data-id="${c.uid}">${disabled ? 'Maxed +' : 'Select Card'}</button>`,
            });
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderEndScreen(run) {
  const won = run.phase === 'victory';
  const bg = won ? './assets/img/title-bg.jpg' : './assets/img/arena-bg.jpg';
  return `
    <section class="title-screen end-screen">
      <div class="title-backdrop" style="background-image:url('${bg}')"></div>
      <div class="title-content">
        <span class="title-kicker">${won ? 'Chronos Shattered' : `Act ${run.act} · Floor ${run.floor}`}</span>
        <h2 class="title-h1">${won ? 'SPIRE CONQUERED' : 'FLAME EXTINGUISHED'}</h2>
        <p class="title-sub">
          ${
            won
              ? 'The Chronos Sovereign fractures into golden embers. Your ordered cycle stands unbroken atop the Spire.'
              : 'The Spire claims another spark. Refine your sequence, purge dead weight, and ascend again.'
          }
        </p>
        <div class="title-actions">
          <button class="btn-gold btn-xl" data-action="new-run">${iconSvg('sword', 18)} Ascend Again</button>
          <button class="btn-ornate btn-xl" data-action="back-title">Main Title</button>
        </div>
      </div>
    </section>
  `;
}

function renderDeckModal(run) {
  const locked = run.phase === 'combat';
  return `
    <div class="modal-backdrop" data-action="close-deck-backdrop">
      <div class="modal-sheet">
        <div class="map-top-bar" style="margin-bottom:12px">
          <div>
            <h2 class="scene-title" style="margin:0">Ordered Cycle Sequence (${run.deck.length} Cards)</h2>
            <p style="margin:4px 0 0;color:var(--text-muted);font-size:0.86rem">
              ${locked ? 'Inspection only during combat.' : 'Cards cast top-to-bottom. Drag rows or use ↑ / ↓ to craft exact combos.'}
            </p>
          </div>
          <button class="btn-gold" data-action="close-deck">Done</button>
        </div>

        <div class="deck-list">
          ${run.deck
            .map((card, idx) => {
              const comp = compileCard(card);
              return `
                <div class="deck-row" draggable="${!locked}" data-deck-idx="${idx}">
                  <span class="deck-idx">${idx + 1}</span>
                  <img src="${comp.art}" alt="" class="deck-thumb" />
                  <div class="deck-row-info">
                    <div class="deck-row-title">
                      <span class="deck-cost-pill">${comp.cost}</span>
                      <strong class="${comp.upgraded ? 'upgraded' : ''}">${escapeHtml(comp.name)}</strong>
                      ${comp.enchantObj ? `<span class="card-enchant-tag">${escapeHtml(comp.enchantObj.name)}</span>` : ''}
                    </div>
                    <div class="deck-row-desc">${escapeHtml(describeCard(comp))}</div>
                  </div>
                  ${
                    !locked
                      ? `<div class="deck-row-actions">
                          <button class="btn-ornate" ${idx === 0 ? 'disabled' : ''} data-action="move-card-up" data-idx="${idx}" title="Move Earlier">↑</button>
                          <button class="btn-ornate" ${idx === run.deck.length - 1 ? 'disabled' : ''} data-action="move-card-down" data-idx="${idx}" title="Move Later">↓</button>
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
