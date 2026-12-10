import { sfx } from './audio/sfx.js';
import { RunState } from './engine/runState.js';
import { BurnFxOverlay } from './ui/burnFxCanvas.js';
import { AmbientEmberCanvas, CombatCanvas } from './ui/combatCanvas.js';
import { renderAppHtml, renderCombatTrayInner } from './ui/renderer.js';

const root = document.getElementById('app');
const burnFx = new BurnFxOverlay(document.getElementById('burn-fx-canvas'));
const run = new RunState();

const isReviewMode = new URLSearchParams(window.location.search).get('review') === '1';

const ui = {
  deckModalOpen: false,
  muted: sfx.muted,
  canInstall: false,
  paused: false,
  speed: 1,
  autoOverclock: false,
  castingUid: null,
  combatLog: [],
  shopPickerMode: null,
  campfireMode: null,
  mapViewAct: 1,
  toast: null,
};

let deferredInstallPrompt = null;
let combatTimer = null;
let toastTimer = null;
let dragFromIdx = null;
let combatCanvas = null;
let ambientCanvas = null;

function destroyCanvases() {
  if (combatCanvas) {
    combatCanvas.destroy();
    combatCanvas = null;
  }
  if (ambientCanvas) {
    ambientCanvas.destroy();
    ambientCanvas = null;
  }
}

function showToast(msg) {
  ui.toast = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    ui.toast = null;
    render({ preserveCombatCanvas: run.phase === 'combat' });
  }, 1800);
  render({ preserveCombatCanvas: run.phase === 'combat' });
}

function render(options = {}) {
  const { preserveCombatCanvas = false } = options;

  // Keep the 60fps combat canvas alive across ticks & modal/tray updates!
  if (preserveCombatCanvas && run.phase === 'combat' && combatCanvas && document.getElementById('combat-canvas')) {
    const trayRoot = document.getElementById('combat-tray-root');
    if (trayRoot) {
      trayRoot.innerHTML = renderCombatTrayInner(run, ui);
    }
    if (run.combat) {
      const hpEl = document.getElementById('hud-hp');
      if (hpEl) {
        hpEl.lastChild.textContent = ` ${run.combat.hero.hp}/${run.combat.hero.maxHp}`;
      }
    }
    combatCanvas.sync(run.combat);
    burnFx.refresh();
    const castingCard = root.querySelector('.game-card.is-casting');
    if (castingCard) burnFx.burstAround(castingCard, 8);
    return;
  }

  destroyCanvases();
  root.innerHTML = renderAppHtml({ run, ui });
  wireDragAndDrop();
  burnFx.refresh();

  if (run.phase === 'combat' && run.combat) {
    const canvasEl = document.getElementById('combat-canvas');
    if (canvasEl) {
      combatCanvas = new CombatCanvas(canvasEl, {
        onSelectEnemy: (uid) => {
          if (run.combat && run.combat.setFocusTarget(uid)) {
            sfx.playClick();
            combatCanvas.sync(run.combat);
          }
        },
      });
      combatCanvas.sync(run.combat);
    }
  } else {
    const ambEl = document.getElementById('ambient-bg-canvas');
    if (ambEl) {
      ambientCanvas = new AmbientEmberCanvas(ambEl, {
        campfire: ambEl.dataset.campfire === '1',
      });
    }
  }
}

function clearCombatLoop() {
  if (combatTimer) {
    clearTimeout(combatTimer);
    combatTimer = null;
  }
}

function getStepDelay() {
  if (ui.speed === 3) return 180;
  if (ui.speed === 2) return 360;
  return 650;
}

function attachCombatEventListener() {
  if (!run.combat) return;
  run.combat.autoOverclock = ui.autoOverclock;
  ui.combatLog = [];
  ui.castingUid = null;

  run.combat.onEvent = (evt) => {
    if (combatCanvas) {
      combatCanvas.playEffect(evt);
    }
    if (evt.type === 'card_cast') {
      ui.castingUid = evt.uid;
      if (evt.archetype === 'fury') sfx.playSlash();
      else if (evt.archetype === 'pyre') sfx.playFire();
      else if (evt.archetype === 'aegis') sfx.playShield();
      else sfx.playBuff();
      ui.combatLog.push(`${evt.name}${evt.echoed ? ' (Echoed!)' : ''}${evt.slyFree ? ' [Sly]' : ''}`);
    } else if (evt.type === 'hero_damaged') {
      sfx.playEnemyHit();
    } else if (evt.type === 'cycle_surge') {
      sfx.playBuff();
      ui.combatLog.push(`Cycle Surge! +${evt.energyGain} Energy${evt.relicText ? ` · ${evt.relicText}` : ''}`);
    } else if (evt.type === 'overclock') {
      sfx.playOverclock();
      ui.combatLog.push('OVERCLOCK Unleashed! +1 Energy & Next Card Echoes!');
    } else if (evt.type === 'enemy_intent') {
      ui.combatLog.push(`${evt.name}: ${evt.label}`);
    } else if (evt.type === 'phase_shift') {
      sfx.playOverclock();
      ui.combatLog.push(`${evt.name} enters Phase II!`);
    } else if (evt.type === 'victory') {
      sfx.playVictory();
    } else if (evt.type === 'defeat') {
      sfx.playDefeat();
    }
  };
}

function scheduleNextCombatTick() {
  clearCombatLoop();
  if (run.phase !== 'combat' || !run.combat || ui.paused) return;

  combatTimer = setTimeout(() => {
    if (run.phase !== 'combat' || !run.combat || ui.paused) return;
    const res = run.combat.step();
    render({ preserveCombatCanvas: true });

    if (res.done) {
      clearCombatLoop();
      setTimeout(() => {
        run.finishCombat();
        ui.castingUid = null;
        ui.mapViewAct = run.act;
        render();
      }, 650);
      return;
    }
    scheduleNextCombatTick();
  }, getStepDelay());
}

function startCombatUi() {
  ui.paused = false;
  attachCombatEventListener();
  render();
  scheduleNextCombatTick();
}

function wireDragAndDrop() {
  if (!ui.deckModalOpen || run.phase === 'combat') return;
  const rows = root.querySelectorAll('.master-deck-slot[draggable="true"]');
  rows.forEach((row) => {
    row.addEventListener('dragstart', () => {
      dragFromIdx = Number(row.dataset.deckIdx);
      row.classList.add('dragging');
    });
    row.addEventListener('dragend', () => {
      dragFromIdx = null;
      row.classList.remove('dragging');
    });
    row.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      const targetIdx = Number(row.dataset.deckIdx);
      if (dragFromIdx !== null && dragFromIdx !== targetIdx) {
        run.reorderDeck(dragFromIdx, targetIdx);
        sfx.playClick();
        render();
      }
    });
  });
}

root.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  burnFx.burstAround(btn, 10);
  const action = btn.dataset.action;
  const id = btn.dataset.id;

  switch (action) {
    case 'new-run':
      sfx.playClick();
      clearCombatLoop();
      run.startNewRun();
      ui.shopPickerMode = null;
      ui.campfireMode = null;
      ui.mapViewAct = 1;
      render();
      break;

    case 'continue-run':
      sfx.playClick();
      if (run.loadSavedRun()) {
        ui.mapViewAct = run.act;
        render();
      }
      break;

    case 'back-title':
      sfx.playClick();
      clearCombatLoop();
      run.phase = 'title';
      render();
      break;

    case 'pick-blessing': {
      sfx.playEnchant();
      const res = run.pickBlessing(id);
      ui.mapViewAct = run.act;
      if (res && res.text) showToast(res.text);
      render();
      break;
    }

    case 'view-act':
      ui.mapViewAct = Number(btn.dataset.act) || 1;
      sfx.playClick();
      render();
      break;

    case 'pick-node': {
      sfx.playClick();
      const node = run.selectMapNode(id);
      ui.shopPickerMode = null;
      ui.campfireMode = null;
      if (node && run.phase === 'combat') {
        startCombatUi();
      } else {
        render();
      }
      break;
    }

    case 'toggle-pause':
      ui.paused = !ui.paused;
      sfx.playClick();
      render({ preserveCombatCanvas: true });
      if (!ui.paused) scheduleNextCombatTick();
      break;

    case 'set-speed':
      ui.speed = Number(btn.dataset.speed) || 1;
      sfx.playClick();
      render({ preserveCombatCanvas: true });
      break;

    case 'trigger-overclock':
      if (run.combat && run.combat.triggerOverclock()) {
        render({ preserveCombatCanvas: true });
      }
      break;

    case 'pick-reward':
      sfx.playClick();
      run.pickRewardCard(id);
      ui.mapViewAct = run.act;
      render();
      break;

    case 'skip-reward':
      sfx.playClick();
      run.skipReward();
      ui.mapViewAct = run.act;
      render();
      break;

    case 'buy-shop-item':
      if (run.buyShopItem(id)) {
        sfx.playClick();
        render();
      }
      break;

    case 'buy-shop-heal':
      if (run.buyShopHeal()) {
        sfx.playBuff();
        render();
      }
      break;

    case 'open-shop-enchant':
      ui.shopPickerMode = 'enchant';
      render();
      break;

    case 'open-shop-remove':
      ui.shopPickerMode = 'remove';
      render();
      break;

    case 'cancel-shop-picker':
      ui.shopPickerMode = null;
      render();
      break;

    case 'confirm-shop-enchant':
      if (run.buyShopEnchant(id)) {
        sfx.playEnchant();
        ui.shopPickerMode = null;
        showToast('Card imbued with Sigil!');
        render();
      }
      break;

    case 'confirm-shop-remove':
      if (run.buyShopRemove(id)) {
        sfx.playSlash();
        ui.shopPickerMode = null;
        showToast('Card purged from Cycle.');
        render();
      }
      break;

    case 'leave-shop':
      sfx.playClick();
      ui.shopPickerMode = null;
      run.leaveShop();
      ui.mapViewAct = run.act;
      render();
      break;

    case 'campfire-rest': {
      const res = run.resolveCampfire('rest');
      if (res) {
        sfx.playBuff();
        ui.mapViewAct = run.act;
        showToast(`Rested and healed ${res.healAmt} HP.`);
      }
      render();
      break;
    }

    case 'campfire-upgrade':
      ui.campfireMode = 'upgrade';
      render();
      break;

    case 'campfire-enchant':
      ui.campfireMode = 'enchant';
      render();
      break;

    case 'cancel-campfire-picker':
      ui.campfireMode = null;
      render();
      break;

    case 'confirm-campfire-card': {
      const mode = ui.campfireMode;
      const res = run.resolveCampfire(mode, id);
      if (res) {
        sfx.playEnchant();
        ui.campfireMode = null;
        ui.mapViewAct = run.act;
        showToast(mode === 'upgrade' ? 'Card Upgraded (+)!' : 'Card Imbued with Sigil!');
      }
      render();
      break;
    }

    case 'event-choice':
      sfx.playClick();
      run.resolveEventChoice(id);
      render();
      break;

    case 'event-card':
      if (run.event && run.event.pendingChoiceId) {
        sfx.playEnchant();
        run.resolveEventChoice(run.event.pendingChoiceId, id);
        render();
      }
      break;

    case 'leave-event':
      sfx.playClick();
      run.leaveEvent();
      ui.mapViewAct = run.act;
      render();
      break;

    case 'open-deck':
      sfx.playClick();
      ui.deckModalOpen = true;
      render();
      break;

    case 'close-deck-backdrop':
      if (e.target !== btn) break;
      sfx.playClick();
      ui.deckModalOpen = false;
      render();
      break;

    case 'close-deck':
      sfx.playClick();
      ui.deckModalOpen = false;
      render();
      break;

    case 'move-card-up': {
      const idx = Number(btn.dataset.idx);
      if (run.reorderDeck(idx, idx - 1)) {
        sfx.playClick();
        render();
      }
      break;
    }

    case 'move-card-down': {
      const idx = Number(btn.dataset.idx);
      if (run.reorderDeck(idx, idx + 1)) {
        sfx.playClick();
        render();
      }
      break;
    }

    case 'toggle-mute':
      ui.muted = sfx.toggleMute();
      render();
      break;

    case 'install-pwa':
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.finally(() => {
          deferredInstallPrompt = null;
          ui.canInstall = false;
          render();
        });
      }
      break;

    default:
      break;
  }
});

root.addEventListener('change', (e) => {
  const input = e.target.closest('[data-action="toggle-auto-oc"]');
  if (!input) return;
  ui.autoOverclock = Boolean(input.checked);
  if (run.combat) {
    run.combat.autoOverclock = ui.autoOverclock;
  }
});

window.addEventListener('keydown', (e) => {
  if (run.phase === 'combat') {
    if (e.code === 'Space') {
      e.preventDefault();
      if (run.combat && run.combat.triggerOverclock()) {
        render({ preserveCombatCanvas: true });
      }
    } else if (e.key === 'p' || e.key === 'P') {
      ui.paused = !ui.paused;
      render({ preserveCombatCanvas: true });
      if (!ui.paused) scheduleNextCombatTick();
    }
  }

  if (isReviewMode && run.hero) {
    if (e.key === 'F7') {
      e.preventDefault();
      clearCombatLoop();
      run.devOpenShop();
      render();
      showToast('Dev F7: Opened Shop');
    } else if (e.key === 'F8') {
      e.preventDefault();
      run.devSeedGoldAndHeal();
      render();
      showToast('Dev F8: +200G & Full HP');
    } else if (e.key === 'F9') {
      e.preventDefault();
      clearCombatLoop();
      run.devJumpFinalBoss();
      startCombatUi();
      showToast('Dev F9: Chronos Sovereign');
    }
  }
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  ui.canInstall = true;
  render();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

render();
