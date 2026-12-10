import { ENCHANTMENTS, GUARDRAILS, RELICS } from '../config/balance.js';
import { escapeHtml, renderCardHtml } from './cardView.js';
import { iconSvg } from './icons.js';

const NODE_META = Object.freeze({
  normal: { icon: 'sword', label: 'Battle' },
  elite: { icon: 'skull', label: 'Elite' },
  shop: { icon: 'shop', label: 'Merchant' },
  campfire: { icon: 'forge', label: 'Rest' },
  event: { icon: 'event', label: 'Unknown' },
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
  prune: './assets/img/prop-purge-ticket.jpg',
  decline: './assets/img/opt-rest.jpg',
  vamp: './assets/img/opt-potion.jpg',
  gold: './assets/img/prop-gold-pouch.jpg',
  echo: './assets/img/opt-enchant.jpg',
  remove: './assets/img/prop-purge-ticket.jpg',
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
  const isCampfire = run.phase === 'campfire';

  return `
    ${run.phase !== 'combat' ? `<canvas id="ambient-bg-canvas" class="ambient-bg-canvas" ${isCampfire ? 'data-campfire="1"' : ''}></canvas>` : ''}
    ${showHud ? renderHud(run, ui) : ''}
    <main class="world-stage">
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
      return `<span class="relic-medallion" tabindex="0" data-tip="${escapeHtml(`${r.name} — ${r.desc}`)}">${iconSvg('relic', 15)}</span>`;
    })
    .join('');

  return `
    <header class="sts-topbar">
      <div class="topbar-left">
        <span class="topbar-hero">
          <img src="./assets/icons/icon-192.png" alt="" class="hud-emblem" />
          <strong>The Emberblade</strong>
        </span>
        <span class="hud-stat hp" id="hud-hp">${iconSvg('heart', 14)} ${h.hp}/${h.maxHp}</span>
        <span class="hud-stat gold" id="hud-gold">
          <img src="./assets/img/prop-gold-pouch.jpg" alt="" class="hud-pouch-icon" />
          ${h.gold}
        </span>
        <span class="hud-stat floor">Act ${run.act} · Fl ${run.floor}/15</span>
      </div>
      <div class="topbar-right">
        <button class="forge-icon-btn" data-action="open-deck" title="Cycle Deck">
          ${iconSvg('deck', 16)}
          <span class="deck-count-pip">${run.deck.length}</span>
        </button>
        <button class="forge-icon-btn" data-action="toggle-mute" title="${ui.muted ? 'Unmute' : 'Mute'}">${iconSvg(ui.muted ? 'soundOff' : 'soundOn', 16)}</button>
        ${ui.canInstall ? `<button class="forge-banner-btn mini" data-action="install-pwa">Install</button>` : ''}
        <button class="forge-icon-btn" data-action="back-title" title="Main Menu">${iconSvg('boss', 15)}</button>
      </div>
    </header>
    <div class="relic-shelf">${relicChips}</div>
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
    <section class="sts-title-world">
      <div class="sts-title-bg"></div>
      <div class="sts-title-sky">
        <img src="./assets/icons/icon-192.png" alt="" class="title-crest-seal" />
        <h1 class="sts-logo">EMBERCYCLE</h1>
        <p class="sts-tagline">An Ordered-Cycle Roguelike Auto-Deckbuilder</p>
      </div>

      <nav class="sts-title-menu" aria-label="Main Menu">
        <button class="sts-menu-item primary" data-action="new-run">
          <span class="menu-arrow">▸</span> Enter the Spire
        </button>
        ${
          hasSave
            ? `<button class="sts-menu-item" data-action="continue-run">
                <span class="menu-arrow">▸</span> Continue Run
              </button>`
            : ''
        }
        ${
          ui.canInstall
            ? `<button class="sts-menu-item" data-action="install-pwa">
                <span class="menu-arrow">▸</span> Install App
              </button>`
            : ''
        }
      </nav>

      <div class="sts-title-stats">
        <span>Runs <strong>${meta.runs}</strong></span>
        <span>Wins <strong>${meta.wins}</strong></span>
        <span>Best Floor <strong>${meta.bestFloor}/15</strong></span>
      </div>
    </section>
  `;
}

function renderBlessing(run) {
  const blessings = run.getAvailableBlessings();
  return `
    <section class="neow-world">
      <div class="neow-backdrop"></div>
      <div class="neow-stage">
        <div class="neow-hero-side">
          <img src="./assets/img/hero.jpg" alt="The Emberblade" class="vignette-character" />
        </div>
        <div class="neow-npc-side">
          <div class="rpg-speech-bubble tail-right">
            <em>"Another spark wakes in the ash. Tell me, blade-bearer—how shall your Cycle ignite?"</em>
          </div>
          <img src="./assets/img/ancient-npc.jpg" alt="The Ember Ancient" class="vignette-character ancient-npc" />
        </div>
      </div>

      <div class="neow-choices-bar">
        ${blessings
          .map(
            (b) => `
          <button class="iron-choice-slab" data-action="pick-blessing" data-id="${b.id}">
            <img src="${BLESSING_ART[b.id] || './assets/img/opt-forge-spark.jpg'}" alt="" class="slab-art" />
            <div class="slab-text">
              <strong>${escapeHtml(b.name)}</strong>
              <span>${escapeHtml(b.desc)}</span>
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
  const actLocalFloor = ((node.floor - 1) % 5) + 1;
  const yPct = 86 - (actLocalFloor - 1) * 18;
  const xPct = node.type === 'boss' ? 50 : 22 + node.lane * 28;
  return { x: xPct, y: yPct };
}

function renderMap(run, ui) {
  const reachable = new Set(run.getReachableNodeIds());
  const viewAct = ui.mapViewAct || run.act || 1;
  const actTitles = ['Act I · Ember Halls', 'Act II · Pyre Forge', 'Act III · Chronos Apex'];
  const actRows = run.map.filter((row) => row[0].act === viewAct);
  const byId = new Map();
  for (const row of actRows) for (const n of row) byId.set(n.id, n);

  const lines = [];
  for (const row of actRows) {
    for (const node of row) {
      const p1 = getNodePosPct(node);
      for (const nxtId of node.next) {
        const nxt = byId.get(nxtId);
        if (!nxt) continue;
        const p2 = getNodePosPct(nxt);
        const isActiveTrail = run.currentNodeId === node.id && reachable.has(nxt.id);
        const isVisitedTrail = node.visited && nxt.visited;
        const cx = (p1.x + p2.x) * 0.5 + (p1.x === p2.x ? 0 : (p2.x - p1.x) * 0.14);
        const cy = (p1.y + p2.y) * 0.5;
        lines.push(`
          <path
            d="M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}"
            class="parchment-trail ${isActiveTrail ? 'active' : ''} ${isVisitedTrail ? 'visited' : ''}"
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
        'parchment-node',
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
              ? `<img src="${ACT_BOSS_PORTRAIT[viewAct]}" alt="Act Boss" class="parchment-boss-seal" />`
              : `<span class="parchment-icon">${iconSvg(meta.icon, 21)}</span>`
          }
          <span class="parchment-node-tag">${meta.label}</span>
        </button>
      `);
    }
  }

  return `
    <section class="map-world">
      <div class="parchment-scroll">
        <div class="scroll-roller top">
          <span class="scroll-finial left"></span>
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
          <span class="scroll-finial right"></span>
        </div>
        <div class="parchment-sheet">
          <svg class="map-paths-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            ${lines.join('')}
          </svg>
          ${nodesHtml.join('')}
          <div class="parchment-legend">
            <span>${iconSvg('sword', 12)} Battle</span>
            <span>${iconSvg('skull', 12)} Elite</span>
            <span>${iconSvg('shop', 12)} Shop</span>
            <span>${iconSvg('forge', 12)} Rest</span>
            <span>${iconSvg('event', 12)} Unknown</span>
          </div>
        </div>
        <div class="scroll-roller bottom">
          <span class="scroll-finial left"></span>
          <span class="scroll-caption">Select a crimson-ringed encounter to ascend</span>
          <button class="forge-banner-btn" data-action="open-deck">${iconSvg('deck', 15)} Arrange Cycle (${run.deck.length})</button>
          <span class="scroll-finial right"></span>
        </div>
      </div>
    </section>
  `;
}

export function renderCombatShell(run, ui) {
  return `
    <section class="combat-world">
      <canvas id="combat-canvas" class="combat-canvas-full"></canvas>
      <div id="combat-tray-root" class="combat-floating-hud">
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
      const rot = offset * 2.2;
      const liftY = Math.abs(offset) * 3.8;
      return renderCardHtml(slot.instance, {
        heroState: h,
        status: slot.status,
        isCasting: ui.castingUid === slot.instance.uid,
        fanStyle: `--fan-rot:${rot.toFixed(1)}deg;--fan-y:${liftY.toFixed(1)}px`,
      });
    })
    .join('');

  return `
    <div class="floating-left-orbs">
      <div class="painted-orb energy-orb-painted" title="Energy Remaining">
        <span class="orb-rune-ring"></span>
        <div class="orb-readout">
          <strong>${h.energy}/${h.baseEnergy}</strong>
          <span>ENERGY</span>
        </div>
      </div>
      <div class="sts-pile-badge" title="Active Turn">
        ${iconSvg('deck', 14)} <span>Turn ${c.turn}</span>
      </div>
    </div>

    <div class="floating-hand-fan">
      ${cardsHtml}
    </div>

    <div class="floating-right-orbs">
      <button class="painted-orb overclock-orb-painted ${ocReady ? 'ready' : ''}" ${ocReady ? '' : 'disabled'} data-action="trigger-overclock" title="Spacebar to Unleash Overclock">
        <span class="orb-rune-ring"></span>
        <div class="orb-readout">
          <strong>${h.overclock}%</strong>
          <span>OVERCLOCK</span>
        </div>
      </button>
      <div class="floating-speed-strip">
        <button class="mini-ctrl" data-action="toggle-pause" title="Pause / Resume (P)">${iconSvg(ui.paused ? 'play' : 'pause', 13)}</button>
        ${[1, 2, 3]
          .map(
            (spd) => `<button class="mini-ctrl ${ui.speed === spd ? 'active' : ''}" data-action="set-speed" data-speed="${spd}">${spd}×</button>`
          )
          .join('')}
        <label class="mini-auto-oc" title="Auto-Overclock at 100%">
          <input type="checkbox" data-action="toggle-auto-oc" ${ui.autoOverclock ? 'checked' : ''} />
          <span>Auto</span>
        </label>
      </div>
    </div>
  `;
}

function renderReward(run) {
  const rw = run.reward;
  if (!rw) return '';
  const relic = rw.relicId ? RELICS[rw.relicId] : null;
  return `
    <section class="loot-world">
      <div class="victory-ribbon">
        <span>${rw.fromBlessing ? 'CHRONICLE DRAFT' : 'VICTORY!'}</span>
      </div>

      <div class="loot-spoils-strip">
        ${
          rw.gold > 0
            ? `<div class="spoil-token">
                <img src="./assets/img/prop-gold-pouch.jpg" alt="" class="spoil-token-img" />
                <span>+${rw.gold} Gold</span>
              </div>`
            : ''
        }
        ${
          relic
            ? `<div class="spoil-token">
                <span class="relic-medallion big">${iconSvg('relic', 22)}</span>
                <span><strong>${escapeHtml(relic.name)}</strong> — ${escapeHtml(relic.desc)}</span>
              </div>`
            : ''
        }
      </div>

      <p class="loot-prompt">Click a card to weave it into your Ordered Cycle</p>

      <div class="loot-cards-fan">
        ${rw.cardChoices
          .map((cid) =>
            renderCardHtml(
              { uid: `draft_${cid}`, id: cid, upgraded: false, enchantment: null },
              {
                extraClass: 'draft-card-lift',
                clickableAction: 'pick-reward',
                clickableId: cid,
              }
            )
          )
          .join('')}
      </div>

      <div class="loot-actions">
        <button class="forge-banner-btn" data-action="open-deck">${iconSvg('deck', 15)} Reorder Cycle</button>
        <button class="forge-banner-btn proceed" data-action="skip-reward">Skip ${rw.fromBlessing ? '→' : `(+${GUARDRAILS.SKIP_REWARD_GOLD}G) →`}</button>
      </div>
    </section>
  `;
}

function renderShop(run, ui) {
  const s = run.shop;
  if (!s) return '';
  const enc = ENCHANTMENTS[s.enchantOffer.enchantId];
  const discountNote = run.hero.relics.includes('merchant_crest') ? ' (20% Crest Discount!)' : '';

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
    <section class="merchant-world">
      <div class="merchant-top-row">
        <div class="merchant-npc-box">
          <img src="./assets/img/merchant-npc.jpg" alt="Spire Merchant" class="vignette-character merchant-avatar" />
          <div class="rpg-speech-bubble tail-left">
            <em>"Sharp steel, hotter sigils... click anything on my rug to buy.${escapeHtml(discountNote)}"</em>
          </div>
        </div>
        <div class="merchant-actions-top">
          <button class="forge-banner-btn" data-action="open-deck">${iconSvg('deck', 15)} Edit Cycle</button>
          <button class="forge-banner-btn proceed" data-action="leave-shop">Proceed →</button>
        </div>
      </div>

      <div class="merchant-rug-floor">
        <div class="rug-cards-row">
          ${s.items
            .map((item) => {
              const cantAfford = run.hero.gold < item.price;
              return `
                <div class="rug-card-pile ${item.sold ? 'is-sold' : ''}">
                  ${renderCardHtml(
                    { uid: item.uid, id: item.cardId, upgraded: false, enchantment: null },
                    {
                      clickableAction: 'buy-shop-item',
                      clickableId: item.uid,
                      disabled: item.sold || cantAfford,
                    }
                  )}
                  <div class="rug-floating-price ${cantAfford && !item.sold ? 'unaffordable' : ''}">
                    ${item.sold ? '<span>SOLD</span>' : `${iconSvg('gold', 15)} <strong>${item.price}</strong>`}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="rug-tokens-row">
          ${
            s.relicItem
              ? (() => {
                  const rel = RELICS[s.relicItem.relicId];
                  const cantAfford = run.hero.gold < s.relicItem.price;
                  return `
                    <button class="rug-token-item ${s.relicItem.sold ? 'is-sold' : ''}" ${s.relicItem.sold || cantAfford ? 'disabled' : ''} data-action="buy-shop-item" data-id="${s.relicItem.uid}" title="${escapeHtml(rel.desc)}">
                      <span class="rug-token-medallion" style="background-image:url('./assets/img/opt-merchant-favor.jpg')"></span>
                      <span class="rug-token-name">${escapeHtml(rel.name)}</span>
                      <span class="rug-token-sub">${escapeHtml(rel.desc)}</span>
                      <span class="rug-floating-price ${cantAfford && !s.relicItem.sold ? 'unaffordable' : ''}">
                        ${s.relicItem.sold ? 'SOLD' : `${iconSvg('gold', 14)} <strong>${s.relicItem.price}</strong>`}
                      </span>
                    </button>
                  `;
                })()
              : ''
          }
          <button class="rug-token-item ${s.enchantOffer.sold ? 'is-sold' : ''}" ${s.enchantOffer.sold || run.hero.gold < s.enchantOffer.price ? 'disabled' : ''} data-action="open-shop-enchant">
            <span class="rug-token-medallion" style="background-image:url('./assets/img/opt-enchant.jpg')"></span>
            <span class="rug-token-name">Imbue ${escapeHtml(enc.name)}</span>
            <span class="rug-token-sub">${escapeHtml(enc.shortDesc)}</span>
            <span class="rug-floating-price ${run.hero.gold < s.enchantOffer.price && !s.enchantOffer.sold ? 'unaffordable' : ''}">
              ${s.enchantOffer.sold ? 'USED' : `${iconSvg('gold', 14)} <strong>${s.enchantOffer.price}</strong>`}
            </span>
          </button>

          <button class="rug-token-item ${s.removeUsed ? 'is-sold' : ''}" ${s.removeUsed || run.deck.length <= 4 || run.hero.gold < s.removePrice ? 'disabled' : ''} data-action="open-shop-remove">
            <span class="rug-token-ticket" style="background-image:url('./assets/img/prop-purge-ticket.jpg')"></span>
            <span class="rug-token-name">Purge Card</span>
            <span class="rug-token-sub">Remove 1 card from cycle</span>
            <span class="rug-floating-price ${run.hero.gold < s.removePrice && !s.removeUsed ? 'unaffordable' : ''}">
              ${s.removeUsed ? 'USED' : `${iconSvg('gold', 14)} <strong>${s.removePrice}</strong>`}
            </span>
          </button>

          <button class="rug-token-item ${s.healUsed ? 'is-sold' : ''}" ${s.healUsed || run.hero.hp >= run.hero.maxHp || run.hero.gold < s.healPrice ? 'disabled' : ''} data-action="buy-shop-heal">
            <span class="rug-token-medallion" style="background-image:url('./assets/img/opt-potion.jpg')"></span>
            <span class="rug-token-name">Ember Elixir</span>
            <span class="rug-token-sub">Restore 22 HP</span>
            <span class="rug-floating-price ${run.hero.gold < s.healPrice && !s.healUsed ? 'unaffordable' : ''}">
              ${s.healUsed ? 'DRUNK' : `${iconSvg('gold', 14)} <strong>${s.healPrice}</strong>`}
            </span>
          </button>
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
      isUpg ? 'Smith: Select a Card to Upgrade (+)' : 'Imbue: Select a Card for a Random Sigil',
      'confirm-campfire-card',
      'cancel-campfire-picker',
      isUpg
    );
  }

  return `
    <section class="campfire-world">
      <div class="campfire-header">
        <span class="scene-tag">Sanctuary Hearth</span>
        <h2>Rest Beside the Embers</h2>
      </div>

      <div class="campfire-floating-orbs">
        <button class="campfire-pure-medallion" data-action="campfire-rest">
          <span class="campfire-orb-ring" style="background-image:url('./assets/img/opt-rest.jpg')"></span>
          <span class="campfire-ribbon-label">
            <strong>Rest</strong>
            <span>Heal ${healAmt} HP</span>
          </span>
        </button>
        <button class="campfire-pure-medallion" data-action="campfire-upgrade">
          <span class="campfire-orb-ring" style="background-image:url('./assets/img/opt-forge-spark.jpg')"></span>
          <span class="campfire-ribbon-label">
            <strong>Smith (+)</strong>
            <span>Upgrade 1 Card</span>
          </span>
        </button>
        <button class="campfire-pure-medallion" data-action="campfire-enchant">
          <span class="campfire-orb-ring" style="background-image:url('./assets/img/opt-enchant.jpg')"></span>
          <span class="campfire-ribbon-label">
            <strong>Imbue</strong>
            <span>Grant Sigil</span>
          </span>
        </button>
      </div>

      <div class="campfire-hero-sit">
        <img src="./assets/img/hero.jpg" alt="The Emberblade" class="vignette-character" />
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
    <section class="event-world">
      <div class="event-folio">
        <div class="event-folio-art" style="background-image:url('./assets/img/scene-event.jpg')">
          <span class="event-folio-tag">Spire Mystery</span>
        </div>
        <div class="event-folio-body">
          <h2>${escapeHtml(evt.title)}</h2>
          <p class="event-folio-desc">${escapeHtml(evt.desc)}</p>

          ${
            evt.resolvedText
              ? `
              <div class="event-resolved-box">
                <p>${escapeHtml(evt.resolvedText)}</p>
                <button class="forge-banner-btn proceed" data-action="leave-event">Continue Ascent →</button>
              </div>
              `
              : `
              <div class="event-choices-list">
                ${evt.choices
                  .map((ch) => {
                    const noGold = ch.costGold && run.hero.gold < ch.costGold;
                    const noHp = ch.costHp && run.hero.hp <= ch.costHp;
                    const img = EVENT_CHOICE_ART[ch.id] || './assets/img/opt-chronicle.jpg';
                    return `
                      <button class="event-strip-btn" ${noGold || noHp ? 'disabled' : ''} data-action="event-choice" data-id="${ch.id}">
                        <img src="${img}" alt="" class="event-strip-thumb" />
                        <div class="event-strip-text">
                          <strong>${escapeHtml(ch.label)}</strong>
                          <span>${escapeHtml(ch.detail)}</span>
                        </div>
                        <span class="event-strip-arrow">${noGold ? 'No Gold' : noHp ? 'Low HP' : '▸'}</span>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
              `
          }
        </div>
      </div>
    </section>
  `;
}

function renderCardPickerPanel(run, title, confirmAction, cancelAction, skipAlreadyUpgraded = false) {
  return `
    <section class="loot-world">
      <div class="victory-ribbon"><span>${escapeHtml(title)}</span></div>
      ${cancelAction ? `<button class="forge-banner-btn" data-action="${cancelAction}">Cancel</button>` : ''}
      <div class="picker-card-grid">
        ${run.deck
          .map((c) => {
            const disabled = skipAlreadyUpgraded && c.upgraded;
            return renderCardHtml(c, {
              clickableAction: confirmAction,
              clickableId: c.uid,
              disabled,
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
    <section class="sts-title-world">
      <div class="sts-title-bg" style="background-image:radial-gradient(circle at center, rgba(16,12,24,0.35), rgba(8,6,14,0.88)), url('${bg}')"></div>
      <div class="sts-title-sky">
        <span class="scene-tag">${won ? 'Chronos Sovereign Shattered' : `Fallen · Act ${run.act} Floor ${run.floor}`}</span>
        <h1 class="sts-logo">${won ? 'VICTORY' : 'EXTINGUISHED'}</h1>
        <p class="sts-tagline">
          ${won ? 'Your Ordered Cycle stands unbroken atop the Spire.' : 'Reforge your sequence and climb anew.'}
        </p>
      </div>
      <nav class="sts-title-menu">
        <button class="sts-menu-item primary" data-action="new-run"><span class="menu-arrow">▸</span> Ascend Again</button>
        <button class="sts-menu-item" data-action="back-title"><span class="menu-arrow">▸</span> Main Menu</button>
      </nav>
    </section>
  `;
}

function renderDeckModal(run) {
  const locked = run.phase === 'combat';
  return `
    <div class="modal-backdrop" data-action="close-deck-backdrop">
      <div class="modal-sheet">
        <div class="deck-modal-head">
          <div>
            <h2>Master Cycle Sequence (${run.deck.length} Cards)</h2>
            <p>${locked ? 'Inspection only during combat.' : 'Cards auto-cast from #1 onward. Drag cards or use ← / → to tune combos.'}</p>
          </div>
          <button class="forge-banner-btn proceed" data-action="close-deck">Done</button>
        </div>

        <div class="master-deck-grid">
          ${run.deck
            .map((card, idx) => {
              return `
                <div class="master-deck-slot" draggable="${!locked}" data-deck-idx="${idx}">
                  <span class="seq-badge">#${idx + 1}</span>
                  ${renderCardHtml(card, {
                    footerHtml: !locked
                      ? `<div class="deck-slot-arrows">
                          <button class="forge-icon-btn" ${idx === 0 ? 'disabled' : ''} data-action="move-card-up" data-idx="${idx}" title="Earlier">←</button>
                          <button class="forge-icon-btn" ${idx === run.deck.length - 1 ? 'disabled' : ''} data-action="move-card-down" data-idx="${idx}" title="Later">→</button>
                        </div>`
                      : '',
                  })}
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;
}
