# Embercycle — Roguelike Auto-Deckbuilder PWA

A fast-loading, installable PWA roguelike auto-deckbuilder inspired by *Slay the Spire 2*.

## Gameplay
- **Ordered Cycle Auto-Play:** Your deck draws and casts left-to-right every turn. Wrapping past the end of your deck triggers **Cycle Surge** (`+1` Energy, `+15%` Overclock, and `Ember Core` AoE Burn).
- **Tactical Agency:** Set **Focus Target** on enemies, reorder your **Cycle Deck** anytime outside combat, toggle `1×`/`2×`/`3×` or Pause (`P`), and fire **Overclock** (`Space` or Auto-OC) at `100%`.
- **Upgrades & Sigil Enchantments:** Stack permanent `+` Upgrades with 5 Sigil Enchantments (`Blazing`, `Tempered`, `Swift`, `Echoing`, `Vampiric`) across Shops, Forges, and Spire Events.

## Local Verification
Run the two-tier verification suites (Node.js 20+ or macOS `jsc`):
```sh
node tests/verify_game.mjs
node tests/balance_audit.mjs
```
