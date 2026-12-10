# Embercycle — Game Design Document (Living GDD)

> **Status:** Shipped v1.0 Implementation Reference. All numbers below match `src/config/balance.js` and are verified automatically by `tests/verify_game.mjs` and `tests/balance_audit.mjs`.

---

## 1. High Concept & Core Loop

**Embercycle** is a fast-loading, installable PWA roguelike auto-deckbuilder inspired by *Slay the Spire 2*. Instead of manually dragging cards to targets every turn, players build and order a deterministic **Cycle Deck** that auto-casts left-to-right each turn, while retaining real-time tactical agency through **Focus Targeting**, **Deck Sequence Ordering**, **Sly / Echo / Burn synergies**, and **Overclock** bursts.

### Core Run Loop
1. **Floor 0 — Ancient's Blessing:** Immediate 0:00 strategic choice (*Forge's Spark*, *Chronicle Draft*, or *Merchant's Favor*).
2. **Spire Ascent (15 Floors, 3 Acts):** Navigate branching 3-lane nodes (`Battle`, `Elite`, `Shop`, `Forge`, `Event`, `Boss`).
3. **Auto-Combat & Tactical Agency:**
   - Each turn draws `baseDraw` (`5`) cards from the front of the Ordered Cycle.
   - Cards cast sequentially left-to-right while Energy (`3` base) allows. Unaffordable `Sly` cards cast free at turn end.
   - Wrapping past the end of the cycle triggers **Cycle Surge**: `+1 Energy`, `+15% Overclock`, and `Ember Core` (`5` AoE damage + `2` Burn).
   - **Manual Agency:** Click/tap enemies to set Focus Target, toggle `1×`/`2×`/`3×` or Pause (`P`), and unleash **Overclock** (`Space` or Auto-OC) at `100%` for `+1 Energy` + Echo on the next card.
4. **Buildcraft Between Fights:** Draft 1 of 3 cards (or skip for `+10G`), reorder your Cycle Sequence freely, upgrade (`+`), imbue permanent **Sigil Enchantments**, and purge weak cards to accelerate Cycle Surges.

---

## 2. Hero, Stats & Combat Guardrails

| Parameter | Shipped Value | Source |
|---|---|---|
| Hero | The Emberblade (`72` Max HP, `50G`, `3` Energy, `5` Draw) | `HERO_DEFAULTS` |
| Starter Relic | Ember Core (`5` AoE + `2` Burn on Cycle Surge) | `RELICS.ember_core` |
| Starter Cycle (8 cards) | `Ember Strike ×3`, `Cinder Spark ×1`, `Aegis Ward ×3`, `Chrono Pulse ×1` | `STARTER_DECK` |
| Cycle Surge Cap | Max `1` Cycle Surge (`+1` Energy, `+15%` Overclock) per turn | `GUARDRAILS.MAX_CYCLE_SURGES_PER_TURN` |
| Vampiric Sustain Cap | Max `6 HP / turn`, `18 HP / combat` | `GUARDRAILS` |
| Echo Depth Cap | Max `1` extra cast per card (`2×` total) | `GUARDRAILS.MAX_ECHO_DEPTH` |
| Glass Prism Taken Cap | `+25%` incoming hit damage (`1.25×`) | `GUARDRAILS.GLASS_TAKEN_CAP` |
| Status Modifiers | Vulnerable (`1.5×` taken), Weak (`0.75×` dealt), Burn (end-of-enemy-action DoT, `-1` decay) | `GUARDRAILS` |

---

## 3. Itemization: Enchantments, Archetypes & Relics

### Permanent Sigil Enchantments (`ENCHANTMENTS`)
- **Blazing (`🔥`):** `+3` Burn on play.
- **Tempered (`⚒`):** `+4` Damage or `+4` Block.
- **Swift (`⚡`):** `-1` Energy cost (min `0`), or `+1` Draw if already `0`-cost.
- **Echoing (`✦`):** First play each combat casts twice.
- **Vampiric (`🩸`):** Heal `2` HP when played (bounded by sustain caps).

### Card Pool (`28` Cards across 4 Archetypes)
- **Fury (Crimson):** Direct strikes, multi-hits, AoE cleave, Vulnerable, Strength scaling (`Blood Forge`, `Crimson Tempest`, `Executioner Edge`).
- **Pyre (Ember):** Burn stacking, AoE ember waves, Burn detonation (`Ignite Core`, `Pyre Eruption`, `Phoenix Nova`).
- **Aegis (Azure):** Block walls, Thorns reflection, Block retention (`Fortify Wall`, `Spiked Bulwark`, `Obsidian Citadel`).
- **Chrono (Cyan):** `0`-cost tempo, Draw, Energy acceleration, `Sly` triggers, Overclock & Echo (`Gear Shift`, `Chronal Surge`, `Time Loop`, `Overdrive Matrix`).

### Relics (`12` Total)
`Ember Core` (starter), `Cinder Flask`, `Clockwork Gear`, `Vampiric Fang`, `Obsidian Whetstone`, `Merchant Crest` (`-20%` Shop prices), `War Drum`, `Aegis Plate`, `Pyre Heart`, `Mirror Shard`, `Glass Prism`, `Chrono Crown`.

---

## 4. Enemies, Acts & Economy

- **Act I (Floors 1–5):** `Ash Hound` (`30` HP), `Ember Acolyte` (`28` HP), `Forge Stalker` (`42` HP), Elite `Cinder Golem` (`64` HP), Boss **Iron Warden** (`96` HP). Combat gold: `24G` (`+18G` Elite, `+45G` Boss).
- **Act II (Floors 6–10):** `Obsidian Mauler` (`62` HP), `Pyre Cultist` (`54` HP), Elite `Clockwork Knight` (`92` HP), Boss **Pyre Weaver Sovereign** (`260` HP). Combat gold: `32G`.
- **Act III (Floors 11–15):** `Abyssal Stalker` (`88` HP), Elite `Spire Sentinel` (`118` HP), Final Boss **Chronos Sovereign** (`680` HP, enters Phase II at `<= 50%` HP with `+2` Strength and escalated multi-hit/burn patterns). Combat gold: `42G`.
- **Shop Economy (`ECONOMY.shopPrices`):** Common `50G`, Uncommon `75G`, Rare `110G`, Relic `115G`, Enchant `65G`, Remove `55G` (`+20G` per use), Heal `35G`.

---

## 5. Technical, PWA & Automated Verification Architecture

- **Zero-Build Vanilla ES2022 Modules:** Direct browser-native loading with precached `sw.js` (`embercycle-v1`) and `manifest.webmanifest` for offline standalone installation.
- **Asset Budget:** 10 Nano Banana Web-optimized `.jpg` sprites/cards/arena + 2 indexed `.png` PWA icons totaling `< 360 KB`.
- **CI Verification Gates (`.github/workflows/deploy-pages.yml`):**
  1. `tests/verify_game.mjs`: Structural database integrity, order-independent `compileCard`, map reachability, and end-to-end `RunState` state machine checks.
  2. `tests/balance_audit.mjs`: Quantitative DPS corridor, Act 1 starter survival, Lean vs. Bloated deck win/TTK comparison, Final Boss TTK corridor, Vampiric sustain cap check, and dual-window economy bounds.
- **Dev Playtest Mode (`?review=1`):** `F7` opens Shop, `F8` grants `+200G` & full heal, `F9` launches Final Boss encounter.
