import { ENCHANTMENTS, GUARDRAILS, RELICS } from '../config/balance.js';
import { compileCard } from '../engine/cardMath.js';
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
      return `<span class="relic-medallion" tabindex="0" data-tip="${escapeHtml(`${r.name}: ${r.desc}`)}">${iconSvg('relic', 15)}</span>`;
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
        <span class="hud-stat gold" id="hud-gold">${iconSvg('gold', 14)} ${h.gold}</span>
        <span class="hud-stat floor">Act ${run.act} · Fl ${run.floor}/15</span>
      </div>
      <div class="topbar-right">
        <button class="topbar-btn" data-action="open-deck">${iconSvg('deck', 14)} Cycle (${run.deck.length})</button>
        <button class="topbar-btn icon-only" data-action="toggle-mute" title="${ui.muted ? 'Unmute' : 'Mute'}">${iconSvg(ui.muted ? 'soundOff' : 'soundOn', 15)}</button>
        ${ui.canInstall ? `<button class="topbar-btn gold-btn" data-action="install-pwa">Install</button>` : ''}
        <button class="topbar-btn" data-action="back-title">Menu</button>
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
          <div class="rpg-speech-bubble">
            <em>"Another spark wakes in the ash. Tell me, blade-bearer—how shall your Cycle ignite?"</em>
          </div>
          <img src="./assets/img/ancient-npc.jpg" alt="The Ember Ancient" class="vignette-character ancient-npc" />
        </div>
      </div>

      <div class="neow-choices-bar">
        ${blessings
          .map(
            (b) => `
          <button class="neow-plaque" data-action="pick-blessing" data-id="${b.id}">
            <img src="${BLESSING_ART[b.id] || './assets/img/opt-forge-spark.jpg'}" alt="" class="neow-plaque-art" />
            <div class="neow-plaque-text">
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
  const actLocalFloor = ((node.floor - 1) % 5) + 1; // 1 (bottom) .. 5 (top boss)
  const yPct = 86 - (actLocalFloor - 1) * 18; // 86, 68, 50, 32, 14
  const xPct = node.type === 'boss' ? 50 : 22 + node.lane * 28; // 22, 50, 78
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
        </div>
        <div class="parchment-sheet">
          <svg class="map-paths-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            ${lines.join('')}
          </svg>
          ${nodesHtml.join('')}
        </div>
        <div class="scroll-roller bottom">
          <span>Choose your ascent path</span>
          <button class="btn-gold" data-action="open-deck">${iconSvg('deck', 15)} Arrange Cycle (${run.deck.length})</button>
        </div>
      </div>
    </section>
  `;
}

// Combat occupies 100vw x 100dvh with floating Energy/Overclock orbs & fanned cards!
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
      <div class="sts-energy-orb" title="Energy Remaining">
        <strong>${h.energy}/${h.baseEnergy}</strong>
        <span>ENERGY</span>
      </div>
      <div class="sts-pile-badge" title="Active Cycle Pointer">
        ${iconSvg('deck', 14)} <span>Turn ${c.turn}</span>
      </div>
    </div>

    <div class="floating-hand-fan">
      ${cardsHtml}
    </div>

    <div class="floating-right-orbs">
      <button class="sts-overclock-orb ${ocReady ? 'ready' : ''}" ${ocReady ? '' : 'disabled'} data-action="trigger-overclock" title="Spacebar to Unleash Overclock">
        ${iconSvg('overclock', 18)}
        <strong>${h.overclock}%</strong>
        <span>OVERCLOCK</span>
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
      <div class="loot-banner">
        <span class="scene-tag">${rw.fromBlessing ? 'Chronicle Draft' : 'Victory!'}</span>
        <h2>${rw.fromBlessing ? 'Choose a Card to Anchor Your Cycle' : 'Spoils of Battle'}</h2>
        <p>
          ${rw.gold > 0 ? `+${rw.gold} Gold plundered. ` : ''}
          ${relic ? `Relic Found: ${relic.name} — ${relic.desc}` : 'Select a card to add to your Ordered Cycle:'}
        </p>
      </div>

      <div class="loot-cards-fan">
        ${rw.cardChoices
          .map((cid) =>
            renderCardHtml(
              { uid: `draft_${cid}`, id: cid, upgraded: false, enchantment: null },
              {
                extraClass: 'draft-card-lift',
                footerHtml: `<button class="btn-gold" style="margin-top:8px;width:100%" data-action="pick-reward" data-id="${cid}">Take Card</button>`,
              }
            )
          )
          .join('')}
      </div>

      <div class="loot-actions">
        <button class="btn-ornate" data-action="open-deck">${iconSvg('deck', 15)} Reorder Cycle</button>
        <button class="btn-ornate" data-action="skip-reward">Skip ${rw.fromBlessing ? '' : `(+${GUARDRAILS.SKIP_REWARD_GOLD}G)`}</button>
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
          <div class="rpg-speech-bubble merchant-bubble">
            <em>"Sharp steel, hotter sigils... coin talks in the Spire.${escapeHtml(discountNote)}"</em>
          </div>
        </div>
        <div class="merchant-actions-top">
          <button class="btn-ornate" data-action="open-deck">${iconSvg('deck', 15)} Edit Cycle</button>
          <button class="btn-gold" data-action="leave-shop">Proceed →</button>
        </div>
      </div>

      <div class="merchant-rug-board">
        <div class="rug-cards-row">
          ${s.items
            .map((item) =>
              `
              <div class="rug-slot">
                ${renderCardHtml(
                  { uid: item.uid, id: item.cardId, upgraded: false, enchantment: null },
                  {
                    footerHtml: `<button class="brass-price-tag ${item.sold ? 'sold' : ''}" ${item.sold || run.hero.gold < item.price ? 'disabled' : ''} data-action="buy-shop-item" data-id="${item.uid}">${item.sold ? 'SOLD' : `${iconSvg('gold', 13)} ${item.price}`}</button>`,
                  }
                )}
              </div>
            `
            )
            .join('')}
        </div>

        <div class="rug-services-row">
          ${
            s.relicItem
              ? (() => {
                  const rel = RELICS[s.relicItem.relicId];
                  return `
                    <button class="rug-pedestal" ${s.relicItem.sold || run.hero.gold < s.relicItem.price ? 'disabled' : ''} data-action="buy-shop-item" data-id="${s.relicItem.uid}">
                      <img src="./assets/img/opt-merchant-favor.jpg" alt="" class="rug-service-img" />
                      <div class="rug-service-info">
                        <strong>${escapeHtml(rel.name)}</strong>
                        <span>${escapeHtml(rel.desc)}</span>
                      </div>
                      <span class="brass-price-tag">${s.relicItem.sold ? 'SOLD' : `${iconSvg('gold', 13)} ${s.relicItem.price}`}</span>
                    </button>
                  `;
                })()
              : ''
          }
          <button class="rug-pedestal" ${s.enchantOffer.sold || run.hero.gold < s.enchantOffer.price ? 'disabled' : ''} data-action="open-shop-enchant">
            <img src="./assets/img/opt-enchant.jpg" alt="" class="rug-service-img" />
            <div class="rug-service-info">
              <strong>Imbue ${escapeHtml(enc.name)}</strong>
              <span>${escapeHtml(enc.shortDesc)}</span>
            </div>
            <span class="brass-price-tag">${s.enchantOffer.sold ? 'USED' : `${iconSvg('gold', 13)} ${s.enchantOffer.price}`}</span>
          </button>
          <button class="rug-pedestal" ${s.removeUsed || run.deck.length <= 4 || run.hero.gold < s.removePrice ? 'disabled' : ''} data-action="open-shop-remove">
            <img src="./assets/img/opt-purge.jpg" alt="" class="rug-service-img" />
            <div class="rug-service-info">
              <strong>Purge Card</strong>
              <span>Remove 1 card from your cycle.</span>
            </div>
            <span class="brass-price-tag">${s.removeUsed ? 'USED' : `${iconSvg('gold', 13)} ${s.removePrice}`}</span>
          </button>
          <button class="rug-pedestal" ${s.healUsed || run.hero.hp >= run.hero.maxHp || run.hero.gold < s.healPrice ? 'disabled' : ''} data-action="buy-shop-heal">
            <img src="./assets/img/opt-potion.jpg" alt="" class="rug-service-img" />
            <div class="rug-service-info">
              <strong>Ember Elixir</strong>
              <span>Restore 22 HP.</span>
            </div>
            <span class="brass-price-tag">${s.healUsed ? 'DRUNK' : `${iconSvg('gold', 13)} ${s.healPrice}`}</span>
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

      <div class="campfire-medallions">
        <button class="campfire-orb-choice" data-action="campfire-rest">
          <div class="campfire-orb-art" style="background-image:url('./assets/img/opt-rest.jpg')"></div>
          <strong>Rest</strong>
          <span>Heal ${healAmt} HP (30%)</span>
        </button>
        <button class="campfire-orb-choice" data-action="campfire-upgrade">
          <div class="campfire-orb-art" style="background-image:url('./assets/img/opt-forge-spark.jpg')"></div>
          <strong>Smith (+)</strong>
          <span>Upgrade 1 card permanently</span>
        </button>
        <button class="campfire-orb-choice" data-action="campfire-enchant">
          <div class="campfire-orb-art" style="background-image:url('./assets/img/opt-enchant.jpg')"></div>
          <strong>Imbue</strong>
          <span>Grant a random Sigil</span>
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
                <button class="btn-gold" data-action="leave-event">Continue Ascent →</button>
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
      <div class="loot-banner">
        <h2>${escapeHtml(title)}</h2>
        ${cancelAction ? `<button class="btn-ornate" style="margin-top:8px" data-action="${cancelAction}">Cancel</button>` : ''}
      </div>
      <div class="picker-card-grid">
        ${run.deck
          .map((c) => {
            const disabled = skipAlreadyUpgraded && c.upgraded;
            return renderCardHtml(c, {
              footerHtml: `<button class="btn-gold" style="margin-top:8px;width:100%" ${disabled ? 'disabled' : ''} data-action="${confirmAction}" data-id="${c.uid}">${disabled ? 'Maxed +' : 'Select'}</button>`,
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
          <button class="btn-gold" data-action="close-deck">Done</button>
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
                          <button class="topbar-btn" ${idx === 0 ? 'disabled' : ''} data-action="move-card-up" data-idx="${idx}" title="Earlier">←</button>
                          <button class="topbar-btn" ${idx === run.deck.length - 1 ? 'disabled' : ''} data-action="move-card-down" data-idx="${idx}" title="Later">→</button>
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
