// Proper Phaser 3 WebGL 2D Game Engine host driving Boot, World, and Combat scenes.

const SPRITE_ASSETS = Object.freeze([
  { key: 'hero', src: './assets/img/hero.jpg' },
  { key: 'enemy-brute', src: './assets/img/enemy-brute.jpg' },
  { key: 'enemy-pyromancer', src: './assets/img/enemy-pyromancer.jpg' },
  { key: 'enemy-sentinel', src: './assets/img/enemy-sentinel.jpg' },
  { key: 'boss-chronos', src: './assets/img/boss-chronos.jpg' },
]);

const IMG_TO_KEY = Object.freeze({
  './assets/img/hero.jpg': 'cutout_hero',
  './assets/img/enemy-brute.jpg': 'cutout_enemy-brute',
  './assets/img/enemy-pyromancer.jpg': 'cutout_enemy-pyromancer',
  './assets/img/enemy-sentinel.jpg': 'cutout_enemy-sentinel',
  './assets/img/boss-chronos.jpg': 'cutout_boss-chronos',
});

function buildCutoutCanvas(img) {
  const size = 280;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  octx.drawImage(img, 0, 0, size, size);

  const imgData = octx.getImageData(0, 0, size, size);
  const d = imgData.data;
  const cx = size * 0.5;
  const cy = size * 0.48;
  const maxR = size * 0.48;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      const dx = (x - cx) / maxR;
      const dy = (y - cy) / (maxR * 1.04);
      const dist = Math.sqrt(dx * dx + dy * dy);

      let edgeAlpha = 1;
      if (dist > 0.7) {
        edgeAlpha = Math.max(0, 1 - (dist - 0.7) / 0.3);
      }
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      let bgAlpha = 1;
      if (dist > 0.42 && lum < 30) {
        bgAlpha = Math.max(0, (lum - 10) / 20);
      }
      d[idx + 3] = Math.round(255 * Math.min(edgeAlpha, bgAlpha));
    }
  }
  octx.putImageData(imgData, 0, 0);
  return off;
}

function fitCoverImage(imgObj, w, h) {
  if (!imgObj || !imgObj.texture) return;
  const src = imgObj.texture.getSourceImage();
  if (!src || !src.width) return;
  const scale = Math.max(w / src.width, h / src.height);
  imgObj.setPosition(w * 0.5, h * 0.5);
  imgObj.setDisplaySize(src.width * scale, src.height * scale);
}

export class PhaserGameHost {
  constructor(parentEl) {
    this.parentEl = parentEl;
    this.ready = false;
    this.activeMode = 'world'; // 'world' | 'combat'
    this.worldPhase = 'title';
    this.pendingCombat = null;
    this.onSelectEnemy = null;

    const host = this;
    const PhaserLib = window.Phaser;
    if (!PhaserLib) {
      throw new Error('Phaser 3 runtime not loaded');
    }

    class BootScene extends PhaserLib.Scene {
      constructor() {
        super('BootScene');
      }

      preload() {
        this.load.image('bg_arena', './assets/img/arena-bg.jpg');
        this.load.image('bg_title', './assets/img/title-bg.jpg');
        this.load.image('bg_campfire', './assets/img/scene-campfire.jpg');
        this.load.image('bg_shop', './assets/img/scene-shop.jpg');
        for (const s of SPRITE_ASSETS) {
          this.load.image(`raw_${s.key}`, s.src);
        }
      }

      create() {
        for (const s of SPRITE_ASSETS) {
          const srcImg = this.textures.get(`raw_${s.key}`).getSourceImage();
          const cutCanvas = buildCutoutCanvas(srcImg);
          this.textures.addCanvas(`cutout_${s.key}`, cutCanvas);
        }

        // Procedural soft glowing spark texture for GPU ParticleEmitters
        const g = this.make.graphics({ x: 0, y: 0, add: false });
        g.fillStyle(0xffffff, 0.28);
        g.fillCircle(12, 12, 11);
        g.fillStyle(0xffffff, 0.72);
        g.fillCircle(12, 12, 6);
        g.fillStyle(0xffffff, 1);
        g.fillCircle(12, 12, 3);
        g.generateTexture('fx_spark', 24, 24);
        g.destroy();

        host.ready = true;
        if (host.activeMode === 'combat' && host.pendingCombat) {
          this.scene.start('CombatScene', { combat: host.pendingCombat });
        } else {
          this.scene.start('WorldScene', { phase: host.worldPhase });
        }
      }
    }

    class WorldScene extends PhaserLib.Scene {
      constructor() {
        super('WorldScene');
      }

      init(data) {
        this.phase = (data && data.phase) || host.worldPhase || 'title';
      }

      create() {
        const w = this.scale.width;
        const h = this.scale.height;
        this.bg = this.add.image(w * 0.5, h * 0.5, this._bgKeyForPhase(this.phase)).setAlpha(0.86);
        fitCoverImage(this.bg, w, h);

        this.vignette = this.add.graphics();
        this._drawVignette(w, h);

        this.fireLight = this.add.circle(w * 0.5, h * 0.72, Math.max(w, h) * 0.28, 0xff7c28, 0);

        this.emberEmitter = this.add.particles(0, 0, 'fx_spark', {
          x: { min: 0, max: w },
          y: h + 12,
          lifespan: { min: 2600, max: 4800 },
          speedY: { min: -75, max: -28 },
          speedX: { min: -16, max: 16 },
          scale: { start: 0.48, end: 0.08 },
          alpha: { start: 0.72, end: 0 },
          tint: [0xff7c38, 0xffd166, 0xff5226],
          blendMode: 'ADD',
          frequency: 95,
        });

        this._applyPhaseStyle(this.phase);
        this.cameras.main.fadeIn(180, 9, 7, 15);

        this.scale.on('resize', (gameSize) => {
          if (!this.scene.isActive()) return;
          const nw = gameSize.width;
          const nh = gameSize.height;
          fitCoverImage(this.bg, nw, nh);
          this._drawVignette(nw, nh);
          this.fireLight.setPosition(nw * 0.5, nh * 0.72);
        });
      }

      _bgKeyForPhase(phase) {
        if (phase === 'title' || phase === 'victory' || phase === 'map') return 'bg_title';
        if (phase === 'campfire') return 'bg_campfire';
        if (phase === 'shop') return 'bg_shop';
        return 'bg_arena';
      }

      _drawVignette(w, h) {
        this.vignette.clear();
        this.vignette.fillStyle(0x08060e, this.phase === 'title' ? 0.34 : 0.52);
        this.vignette.fillRect(0, 0, w, h);
      }

      _applyPhaseStyle(phase) {
        this.phase = phase;
        if (!this.bg) return;
        this.bg.setTexture(this._bgKeyForPhase(phase));
        fitCoverImage(this.bg, this.scale.width, this.scale.height);
        this._drawVignette(this.scale.width, this.scale.height);
        this.fireLight.setAlpha(phase === 'campfire' ? 0.18 : 0);
      }

      update(time) {
        if (this.phase === 'campfire' && this.fireLight) {
          this.fireLight.setAlpha(0.14 + 0.08 * Math.sin(time * 0.008) + 0.04 * Math.sin(time * 0.021));
        }
      }
    }

    class CombatScene extends PhaserLib.Scene {
      constructor() {
        super('CombatScene');
      }

      init(data) {
        this.combat = (data && data.combat) || host.pendingCombat;
      }

      create() {
        const w = this.scale.width;
        const h = this.scale.height;

        this.bg = this.add.image(w * 0.5, h * 0.5, 'bg_arena').setAlpha(0.92);
        fitCoverImage(this.bg, w, h);

        this.vignette = this.add.graphics();
        this._drawArenaVignette(w, h);

        // Ambient dungeon embers
        this.ambientParticles = this.add.particles(0, 0, 'fx_spark', {
          x: { min: 0, max: w },
          y: h + 10,
          lifespan: { min: 2800, max: 5200 },
          speedY: { min: -70, max: -24 },
          speedX: { min: -14, max: 14 },
          scale: { start: 0.42, end: 0.08 },
          alpha: { start: 0.58, end: 0 },
          tint: [0xff8838, 0xffd56a],
          blendMode: 'ADD',
          frequency: 110,
        });

        // Burst emitter for combat impacts (exploded on demand)
        this.burstParticles = this.add.particles(0, 0, 'fx_spark', {
          speed: { min: 65, max: 230 },
          angle: { min: 0, max: 360 },
          scale: { start: 0.72, end: 0 },
          alpha: { start: 0.95, end: 0 },
          lifespan: { min: 320, max: 640 },
          gravityY: 240,
          blendMode: 'ADD',
          emitting: false,
        });

        this.shadowGfx = this.add.graphics();
        this.unitContainer = this.add.container(0, 0);
        this.vfxGfx = this.add.graphics();
        this.hudGfx = this.add.graphics();
        this.hudTexts = [];

        this.heroSprite = null;
        this.enemySprites = new Map();
        this.heroBasePos = { x: w * 0.25, y: h * 0.46 };
        this.enemyPositions = new Map();
        this.vfxList = [];

        this._buildCombatants();
        this.cameras.main.fadeIn(180, 9, 7, 15);

        this.scale.on('resize', () => {
          if (!this.scene.isActive()) return;
          const nw = this.scale.width;
          const nh = this.scale.height;
          fitCoverImage(this.bg, nw, nh);
          this._drawArenaVignette(nw, nh);
          this._layoutCombatants();
        });
      }

      _drawArenaVignette(w, h) {
        this.vignette.clear();
        this.vignette.fillGradientStyle(0x09070f, 0x09070f, 0x07050c, 0x07050c, 0.42, 0.42, 0.88, 0.88);
        this.vignette.fillRect(0, 0, w, h);
      }

      _buildCombatants() {
        if (!this.combat) return;
        this.unitContainer.removeAll(true);
        this.enemySprites.clear();

        // Hero Sprite
        this.heroSprite = this.add.image(0, 0, 'cutout_hero');
        this.unitContainer.add(this.heroSprite);

        // Enemy Sprites with direct Phaser pointer hit-testing
        for (const e of this.combat.enemies) {
          const texKey = IMG_TO_KEY[e.img] || 'cutout_enemy-brute';
          const sp = this.add.image(0, 0, texKey);
          sp.setInteractive({ useHandCursor: true });
          sp.on('pointerdown', () => {
            if (host.onSelectEnemy) {
              host.onSelectEnemy(e.uid);
            }
          });
          this.unitContainer.add(sp);
          this.enemySprites.set(e.uid, sp);
        }

        this._layoutCombatants(true);
      }

      _layoutCombatants(animateEntry = false) {
        if (!this.combat || !this.heroSprite) return;
        const w = this.scale.width;
        const h = this.scale.height;
        const isNarrow = w < 700;
        const spriteSize = isNarrow ? Math.min(96, w * 0.24) : Math.min(230, h * 0.36);

        const hx = w * (isNarrow ? 0.2 : 0.25);
        const hy = h * (isNarrow ? 0.25 : 0.46);
        this.heroBasePos = { x: hx, y: hy, size: spriteSize };

        this.tweens.killTweensOf(this.heroSprite);
        this.heroSprite.setDisplaySize(spriteSize, spriteSize);
        this.heroSprite.setPosition(animateEntry ? hx - 48 : hx, hy);
        if (animateEntry) {
          this.tweens.add({
            targets: this.heroSprite,
            x: hx,
            duration: 280,
            ease: 'Cubic.easeOut',
          });
        }
        this.tweens.add({
          targets: this.heroSprite,
          y: hy - 5,
          duration: 1500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });

        const enemies = this.combat.enemies;
        const count = enemies.length;
        const zoneLeft = w * (isNarrow ? 0.42 : 0.56);
        const zoneRight = w * (isNarrow ? 0.96 : 0.93);
        const zoneW = zoneRight - zoneLeft;

        enemies.forEach((e, idx) => {
          const sp = this.enemySprites.get(e.uid);
          if (!sp) return;
          const spacing = zoneW / Math.max(1, count);
          const ex = zoneLeft + spacing * (idx + 0.5);
          const ey = h * (isNarrow ? 0.24 : 0.45);
          const eSize = (e.isBoss ? 1.18 : count > 1 ? (isNarrow ? 0.78 : 0.84) : 1.02) * spriteSize;

          this.enemyPositions.set(e.uid, { x: ex, y: ey, size: eSize });
          this.tweens.killTweensOf(sp);
          sp.setDisplaySize(eSize, eSize);
          sp.setPosition(animateEntry ? ex + 48 : ex, ey);
          sp.setVisible(e.hp > 0);
          if (e.hp > 0) {
            if (animateEntry) {
              this.tweens.add({
                targets: sp,
                x: ex,
                duration: 280,
                ease: 'Cubic.easeOut',
              });
            }
            this.tweens.add({
              targets: sp,
              y: ey - 5,
              duration: 1650 + idx * 180,
              yoyo: true,
              repeat: -1,
              ease: 'Sine.easeInOut',
            });
          }
        });
      }

      syncCombat(combat) {
        this.combat = combat;
        if (!combat || !this.scene.isActive()) return;
        for (const e of combat.enemies) {
          const sp = this.enemySprites.get(e.uid);
          if (sp) {
            sp.setVisible(e.hp > 0);
            if (e.hp <= 0) sp.disableInteractive();
          }
        }
      }

      playEvent(evt) {
        if (!evt || !this.scene.isActive() || !this.combat) return;
        const w = this.scale.width;
        const h = this.scale.height;
        const hpPos = this.heroBasePos;

        if (evt.type === 'card_cast') {
          if (this.heroSprite) {
            this.tweens.add({
              targets: this.heroSprite,
              x: hpPos.x + 38,
              duration: 110,
              yoyo: true,
              ease: 'Quad.easeOut',
            });
          }
          const focus = this.combat.getFocusEnemy();
          const tPos = (focus && this.enemyPositions.get(focus.uid)) || { x: hpPos.x + 280, y: hpPos.y };
          const dest = evt.archetype === 'aegis' ? hpPos : tPos;
          const color =
            evt.archetype === 'fury'
              ? 0xff4e62
              : evt.archetype === 'pyre'
                ? 0xff8533
                : evt.archetype === 'aegis'
                  ? 0x5ec4ff
                  : 0x3ee2c8;

          this.vfxList.push({
            kind: 'arc',
            sx: w * 0.5,
            sy: h * 0.78,
            ex: dest.x,
            ey: dest.y,
            color,
            life: 0.36,
            maxLife: 0.36,
          });

          if (evt.archetype === 'fury') {
            this.vfxList.push({ kind: 'slash', x: tPos.x, y: tPos.y, angle: -0.6, color: 0xff4f5e, life: 0.34, maxLife: 0.34 });
            this.vfxList.push({ kind: 'slash', x: tPos.x, y: tPos.y, angle: 0.55, color: 0xffc04d, life: 0.3, maxLife: 0.3 });
            this._burst(tPos.x, tPos.y, 0xff7043, 16);
          } else if (evt.archetype === 'pyre') {
            this.vfxList.push({ kind: 'ring', x: tPos.x, y: tPos.y, color: 0xff7a2f, life: 0.42, maxLife: 0.42 });
            this._burst(tPos.x, tPos.y, 0xff9838, 22);
          } else if (evt.archetype === 'aegis') {
            this.vfxList.push({ kind: 'ring', x: hpPos.x, y: hpPos.y, color: 0x5ec4ff, life: 0.42, maxLife: 0.42 });
            this._burst(hpPos.x, hpPos.y, 0x7bd4ff, 14);
          } else {
            this.vfxList.push({ kind: 'ring', x: hpPos.x, y: hpPos.y, color: 0x3ee2c8, life: 0.38, maxLife: 0.38 });
            this.vfxList.push({ kind: 'ring', x: tPos.x, y: tPos.y, color: 0xffd966, life: 0.34, maxLife: 0.34 });
            this._burst(hpPos.x, hpPos.y, 0x3ee2c8, 12);
          }
        } else if (evt.type === 'enemy_damaged') {
          const sp = this.enemySprites.get(evt.enemyUid);
          const pos = this.enemyPositions.get(evt.enemyUid) || { x: w * 0.72, y: h * 0.42 };
          if (sp && sp.visible) {
            sp.setTintFill(0xffffff);
            this.time.delayedCall(90, () => {
              if (sp && sp.active) sp.clearTint();
            });
            this.tweens.add({
              targets: sp,
              x: pos.x + 18,
              duration: 95,
              yoyo: true,
              ease: 'Quad.easeOut',
            });
          }
          this.cameras.main.shake(100, 0.004);
          this._burst(pos.x, pos.y, 0xffaa44, 12);
          if (evt.hpDmg > 0) {
            this._floatText(pos.x + (Math.random() - 0.5) * 20, pos.y - 36, `-${evt.hpDmg}`, '#ff7070', 24);
          } else if (evt.blocked > 0) {
            this._floatText(pos.x, pos.y - 36, 'Blocked', '#8bd0ff', 16);
          }
        } else if (evt.type === 'burn_tick') {
          const pos = this.enemyPositions.get(evt.enemyUid) || { x: w * 0.72, y: h * 0.42 };
          this._burst(pos.x, pos.y - 10, 0xff6d2b, 16);
          this._floatText(pos.x, pos.y - 44, `${evt.damage} Burn`, '#ff9c47', 19);
        } else if (evt.type === 'hero_block') {
          this.vfxList.push({ kind: 'ring', x: hpPos.x, y: hpPos.y, color: 0x69c2ff, life: 0.38, maxLife: 0.38 });
          this._floatText(hpPos.x, hpPos.y - 44, `+${evt.amount} Block`, '#77ccff', 18);
        } else if (evt.type === 'heal') {
          this._burst(hpPos.x, hpPos.y, 0x56e095, 14);
          this._floatText(hpPos.x, hpPos.y - 46, `+${evt.amount} HP`, '#61f2a1', 19);
        } else if (evt.type === 'hero_damaged') {
          if (this.heroSprite) {
            this.heroSprite.setTintFill(0xff6b7a);
            this.time.delayedCall(100, () => {
              if (this.heroSprite && this.heroSprite.active) this.heroSprite.clearTint();
            });
            this.tweens.add({
              targets: this.heroSprite,
              x: hpPos.x - 18,
              duration: 95,
              yoyo: true,
              ease: 'Quad.easeOut',
            });
          }
          this.cameras.main.shake(140, 0.007);
          this._burst(hpPos.x, hpPos.y, 0xff4757, 14);
          if (evt.hpDmg > 0) {
            this._floatText(hpPos.x, hpPos.y - 42, `-${evt.hpDmg}`, '#ff5c6c', 24);
          } else {
            this._floatText(hpPos.x, hpPos.y - 42, 'Blocked!', '#8bd0ff', 17);
          }
        } else if (evt.type === 'enemy_intent') {
          const sp = this.enemySprites.get(evt.enemyUid);
          const pos = this.enemyPositions.get(evt.enemyUid);
          if (sp && pos && sp.visible) {
            this.tweens.add({
              targets: sp,
              x: pos.x - 36,
              duration: 110,
              yoyo: true,
              ease: 'Quad.easeOut',
            });
          }
          if (evt.intent === 'attack' || evt.intent === 'multiAttack' || evt.intent === 'burn') {
            this.vfxList.push({ kind: 'slash', x: hpPos.x, y: hpPos.y, angle: 0.5, color: 0xff4252, life: 0.34, maxLife: 0.34 });
          }
        } else if (evt.type === 'cycle_surge') {
          this.cameras.main.flash(180, 62, 226, 200, false);
          this._burst(hpPos.x, hpPos.y, 0x3ee2c8, 24);
          this._showBanner('CYCLE SURGE  ·  +1 ENERGY', '#3ee2c8');
        } else if (evt.type === 'overclock') {
          this.cameras.main.flash(220, 255, 212, 82, false);
          this.cameras.main.zoomTo(1.04, 120, 'Quad.easeOut', false, (_, prog) => {
            if (prog === 1) this.cameras.main.zoomTo(1, 240, 'Quad.easeInOut');
          });
          this._burst(hpPos.x, hpPos.y, 0xffd452, 32);
          this._showBanner('OVERCLOCK UNLEASHED  ·  ECHO', '#ffd452');
        } else if (evt.type === 'phase_shift') {
          this.cameras.main.shake(220, 0.009);
          this._showBanner(`${evt.name.toUpperCase()} — PHASE II`, '#ff5268');
        } else if (evt.type === 'enemy_died') {
          const pos = this.enemyPositions.get(evt.enemyUid) || { x: w * 0.72, y: h * 0.42 };
          this._burst(pos.x, pos.y, 0xff9f43, 34);
          const sp = this.enemySprites.get(evt.enemyUid);
          if (sp) sp.setVisible(false);
        }
      }

      _burst(x, y, tint, count) {
        if (!this.burstParticles) return;
        this.burstParticles.setParticleTint(tint);
        this.burstParticles.explode(count, x, y);
      }

      _floatText(x, y, str, color, size = 20) {
        const txt = this.add.text(x, y, str, {
          fontFamily: 'Cinzel, Georgia, serif',
          fontSize: `${size}px`,
          fontStyle: 'bold',
          color,
          stroke: '#09070f',
          strokeThickness: 5,
        }).setOrigin(0.5);

        this.tweens.add({
          targets: txt,
          y: y - 54,
          alpha: 0,
          duration: 920,
          ease: 'Cubic.easeOut',
          onComplete: () => txt.destroy(),
        });
      }

      _showBanner(text, color) {
        const w = this.scale.width;
        const h = this.scale.height;
        const banner = this.add.text(w * 0.5, h * 0.14, text, {
          fontFamily: 'Cinzel, Georgia, serif',
          fontSize: `${Math.max(16, Math.round(w * 0.022))}px`,
          fontStyle: 'bold',
          color,
          backgroundColor: 'rgba(12, 9, 20, 0.8)',
          padding: { x: 18, y: 8 },
          stroke: '#09070f',
          strokeThickness: 4,
        }).setOrigin(0.5);

        this.tweens.add({
          targets: banner,
          alpha: 0,
          y: h * 0.11,
          duration: 1200,
          delay: 350,
          ease: 'Quad.easeIn',
          onComplete: () => banner.destroy(),
        });
      }

      update(time, delta) {
        const dt = Math.min(0.05, delta / 1000);
        this.shadowGfx.clear();
        this.vfxGfx.clear();
        this.hudGfx.clear();
        for (const t of this.hudTexts) t.destroy();
        this.hudTexts.length = 0;

        if (!this.combat) return;
        const isNarrow = this.scale.width < 700;
        const hpPos = this.heroBasePos;

        // Hero floor shadow + shield halo + sculpted bar
        this.shadowGfx.fillStyle(0x000000, 0.56);
        this.shadowGfx.fillEllipse(hpPos.x, hpPos.y + hpPos.size * 0.44, hpPos.size * 0.78, hpPos.size * 0.2);

        const hero = this.combat.hero;
        if (hero.block > 0) {
          this.shadowGfx.lineStyle(3, 0x5ec4ff, 0.45);
          this.shadowGfx.strokeEllipse(hpPos.x, hpPos.y, hpPos.size * 1.02, hpPos.size * 1.05);
        }

        this._drawBarAndStatuses(hpPos.x, hpPos.y + hpPos.size * 0.49, Math.max(isNarrow ? 88 : 124, hpPos.size * 0.85), {
          name: hero.name,
          hp: hero.hp,
          maxHp: hero.maxHp,
          block: hero.block,
          isHero: true,
          statuses: [
            hero.strength > 0 ? { kind: 'str', label: `+${hero.strength}` } : null,
            hero.thorns > 0 ? { kind: 'thorn', label: `${hero.thorns}` } : null,
            hero.echoNext > 0 ? { kind: 'echo', label: `×${hero.echoNext}` } : null,
            hero.weak > 0 ? { kind: 'weak', label: `${hero.weak}` } : null,
            hero.vulnerable > 0 ? { kind: 'vuln', label: `${hero.vulnerable}` } : null,
          ].filter(Boolean),
        });

        // Enemies floor shadow + Focus ring + Intent + Bar
        this.combat.enemies.forEach((e, idx) => {
          if (e.hp <= 0) return;
          const pos = this.enemyPositions.get(e.uid);
          if (!pos) return;
          const focused = this.combat.focusUid === e.uid;

          this.shadowGfx.fillStyle(focused ? 0xff542a : 0x000000, focused ? 0.34 : 0.58);
          this.shadowGfx.fillEllipse(pos.x, pos.y + pos.size * 0.44, pos.size * 0.78, pos.size * 0.2);

          if (focused) {
            const pulse = 0.65 + 0.35 * Math.sin(time * 0.006);
            this.shadowGfx.lineStyle(2.5, 0xff6e3a, pulse);
            this.shadowGfx.strokeEllipse(pos.x, pos.y + pos.size * 0.44, pos.size * 0.9, pos.size * 0.25);
          }

          const intent = this.combat.getCurrentIntent(e);
          const bob = Math.sin(time * 0.0032 + idx) * 3;
          this._drawIntent(pos.x, pos.y - pos.size * 0.55 + bob, intent);

          this._drawBarAndStatuses(pos.x, pos.y + pos.size * 0.49, Math.max(isNarrow ? 86 : 124, pos.size * 0.85), {
            name: e.name,
            hp: e.hp,
            maxHp: e.maxHp,
            block: e.block,
            isHero: false,
            focused,
            statuses: [
              e.burn > 0 ? { kind: 'burn', label: `${e.burn}` } : null,
              e.strength > 0 ? { kind: 'str', label: `+${e.strength}` } : null,
              e.thorns > 0 ? { kind: 'thorn', label: `${e.thorns}` } : null,
              e.vulnerable > 0 ? { kind: 'vuln', label: `${e.vulnerable}` } : null,
              e.weak > 0 ? { kind: 'weak', label: `${e.weak}` } : null,
            ].filter(Boolean),
          });
        });

        // Update transient vector VFX (arcs, slashes, shockwaves)
        for (let i = this.vfxList.length - 1; i >= 0; i -= 1) {
          const v = this.vfxList[i];
          v.life -= dt;
          if (v.life <= 0) {
            this.vfxList.splice(i, 1);
            continue;
          }
          const pct = 1 - v.life / v.maxLife;
          const alpha = Math.max(0, 1 - pct);

          if (v.kind === 'arc') {
            this.vfxGfx.lineStyle(4, v.color, alpha * 0.85);
            const curve = new PhaserLib.Curves.QuadraticBezier(
              new PhaserLib.Math.Vector2(v.sx, v.sy),
              new PhaserLib.Math.Vector2((v.sx + v.ex) * 0.5, Math.min(v.sy, v.ey) - 85),
              new PhaserLib.Math.Vector2(v.ex, v.ey)
            );
            curve.draw(this.vfxGfx, 18);
          } else if (v.kind === 'ring') {
            this.vfxGfx.lineStyle(5 * alpha + 1.5, v.color, alpha);
            this.vfxGfx.strokeCircle(v.x, v.y, 22 + pct * 94);
          } else if (v.kind === 'slash') {
            this.vfxGfx.lineStyle(6 * alpha + 1.5, v.color, alpha);
            const cos = Math.cos(v.angle);
            const sin = Math.sin(v.angle);
            this.vfxGfx.lineBetween(v.x - cos * 68, v.y - sin * 68, v.x + cos * 68, v.y + sin * 68);
          }
        }
      }

      _drawIntent(x, y, intent) {
        const isDef = intent.type === 'block' || intent.type === 'buff';
        const isBurn = intent.type === 'burn';
        const cleanText = intent.label.replace(/[^\x20-\x7E×]/g, '').trim() || intent.label;
        const g = this.hudGfx;

        g.fillStyle(isDef ? 0x2a699e : isBurn ? 0x994218 : 0x8f1f30, 0.45);
        g.fillCircle(x - 14, y, 16);

        const ix = x - 14;
        if (isDef) {
          g.fillStyle(0x4fa8e8, 1);
          g.lineStyle(1.5, 0xd6f0ff, 1);
          g.beginPath();
          g.moveTo(ix, y - 10);
          g.lineTo(ix + 9, y - 6);
          g.lineTo(ix + 7, y + 5);
          g.lineTo(ix, y + 11);
          g.lineTo(ix - 7, y + 5);
          g.lineTo(ix - 9, y - 6);
          g.closePath();
          g.fillPath();
          g.strokePath();
        } else if (isBurn) {
          g.fillStyle(0xff7b2e, 1);
          g.lineStyle(1.4, 0xffe099, 1);
          g.fillCircle(ix, y + 2, 7);
          g.fillTriangle(ix - 6, y + 1, ix, y - 11, ix + 6, y + 1);
        } else {
          g.lineStyle(3, 0xffd6dc, 1);
          g.lineBetween(ix - 7, y + 7, ix + 8, y - 9);
          g.lineStyle(2, 0xe84358, 1);
          g.lineBetween(ix - 8, y + 2, ix - 2, y + 8);
        }

        const txt = this.add.text(x - 1, y + 1, cleanText, {
          fontFamily: 'Cinzel, Georgia, serif',
          fontSize: '16px',
          fontStyle: 'bold',
          color: isDef ? '#9ad7ff' : isBurn ? '#ffba73' : '#ff9ca6',
          stroke: '#09070f',
          strokeThickness: 4,
        }).setOrigin(0, 0.5);
        this.hudTexts.push(txt);
      }

      _drawBarAndStatuses(cx, topY, barW, info) {
        const barH = 15;
        const x = cx - barW * 0.5;
        const pct = Math.max(0, Math.min(1, info.hp / Math.max(1, info.maxHp)));
        const g = this.hudGfx;

        const nameTxt = this.add.text(cx, topY - 12, info.name, {
          fontFamily: 'Cinzel, Georgia, serif',
          fontSize: '12.5px',
          fontStyle: 'bold',
          color: info.focused ? '#ffbd8a' : '#f4ede2',
          stroke: '#08060e',
          strokeThickness: 4,
        }).setOrigin(0.5, 0.5);
        this.hudTexts.push(nameTxt);

        // Beveled wrought-iron bar track
        g.fillStyle(0x0a0710, 0.94);
        g.lineStyle(1.6, info.block > 0 ? 0x69c2ff : 0xdaac56, 0.75);
        g.fillRoundedRect(x, topY, barW, barH, 4);
        g.strokeRoundedRect(x, topY, barW, barH, 4);

        if (pct > 0) {
          const fillW = Math.max(4, (barW - 3) * pct);
          g.fillStyle(info.isHero ? 0x2b9c63 : 0xc42b3f, 1);
          g.fillRoundedRect(x + 1.5, topY + 1.5, fillW, barH - 3, 3);
          g.fillStyle(0xffffff, 0.22);
          g.fillRect(x + 2, topY + 2, fillW - 1, 3);
        }

        if (info.block > 0) {
          const sx = x - 3;
          const sy = topY + barH * 0.5;
          g.fillStyle(0x3896e0, 1);
          g.lineStyle(1.5, 0xd4f0ff, 1);
          g.beginPath();
          g.moveTo(sx, sy - 11);
          g.lineTo(sx + 10, sy - 7);
          g.lineTo(sx + 8, sy + 5);
          g.lineTo(sx, sy + 11);
          g.lineTo(sx - 8, sy + 5);
          g.lineTo(sx - 10, sy - 7);
          g.closePath();
          g.fillPath();
          g.strokePath();

          const blkTxt = this.add.text(sx, sy + 0.5, String(info.block), {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '10px',
            fontStyle: 'bold',
            color: '#ffffff',
          }).setOrigin(0.5);
          this.hudTexts.push(blkTxt);
        }

        const hpTxt = this.add.text(cx, topY + barH * 0.5, `${info.hp}/${info.maxHp}`, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '10.5px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#08060e',
          strokeThickness: 2,
        }).setOrigin(0.5);
        this.hudTexts.push(hpTxt);

        if (info.statuses && info.statuses.length > 0) {
          const palette = {
            burn: { bg: 0x782a0c, bd: 0xff8a3d, tx: '#ffd2a6', tag: 'BRN' },
            str: { bg: 0x68480e, bd: 0xf5ba45, tx: '#ffe9a6', tag: 'STR' },
            thorn: { bg: 0x185236, bd: 0x4fd18b, tx: '#c2f7da', tag: 'THN' },
            vuln: { bg: 0x74142a, bd: 0xff667e, tx: '#ffc4ce', tag: 'VLN' },
            weak: { bg: 0x5c4416, bd: 0xe8b34a, tx: '#ffebc2', tag: 'WEK' },
            echo: { bg: 0x144e56, bd: 0x3ee2c8, tx: '#c2fff5', tag: 'ECH' },
          };
          const items = info.statuses.slice(0, 4);
          const pillW = 36;
          const gap = 4;
          const totalW = items.length * pillW + (items.length - 1) * gap;
          let px = cx - totalW * 0.5;
          const py = topY + barH + 5;
          for (const st of items) {
            const pal = palette[st.kind] || palette.str;
            g.fillStyle(pal.bg, 0.92);
            g.lineStyle(1, pal.bd, 1);
            g.fillRoundedRect(px, py, pillW, 14, 4);
            g.strokeRoundedRect(px, py, pillW, 14, 4);

            const stTxt = this.add.text(px + pillW * 0.5, py + 7, `${pal.tag} ${st.label}`, {
              fontFamily: 'system-ui, sans-serif',
              fontSize: '8.5px',
              fontStyle: 'bold',
              color: pal.tx,
            }).setOrigin(0.5);
            this.hudTexts.push(stTxt);
            px += pillW + gap;
          }
        }
      }
    }

    this.game = new PhaserLib.Game({
      type: PhaserLib.AUTO,
      parent: this.parentEl,
      backgroundColor: '#09070f',
      scale: {
        mode: PhaserLib.Scale.RESIZE,
        width: window.innerWidth,
        height: window.innerHeight,
      },
      scene: [BootScene, WorldScene, CombatScene],
      banner: false,
      audio: { noAudio: true },
    });
  }

  setWorldPhase(phase) {
    this.activeMode = 'world';
    this.worldPhase = phase;
    this.pendingCombat = null;
    if (!this.ready || !this.game) return;

    const cs = this.game.scene.getScene('CombatScene');
    if (cs && this.game.scene.isActive('CombatScene')) {
      this.game.scene.stop('CombatScene');
    }
    const ws = this.game.scene.getScene('WorldScene');
    if (ws && this.game.scene.isActive('WorldScene')) {
      ws._applyPhaseStyle(phase);
    } else {
      this.game.scene.start('WorldScene', { phase });
    }
  }

  enterCombat(combat, { onSelectEnemy = null } = {}) {
    this.activeMode = 'combat';
    this.pendingCombat = combat;
    this.onSelectEnemy = onSelectEnemy;
    if (!this.ready || !this.game) return;

    const ws = this.game.scene.getScene('WorldScene');
    if (ws && this.game.scene.isActive('WorldScene')) {
      this.game.scene.stop('WorldScene');
    }
    this.game.scene.start('CombatScene', { combat });
  }

  syncCombat(combat) {
    this.pendingCombat = combat;
    if (!this.ready || !this.game) return;
    const cs = this.game.scene.getScene('CombatScene');
    if (cs && this.game.scene.isActive('CombatScene')) {
      cs.syncCombat(combat);
    }
  }

  playCombatEvent(evt) {
    if (!this.ready || !this.game) return;
    const cs = this.game.scene.getScene('CombatScene');
    if (cs && this.game.scene.isActive('CombatScene')) {
      cs.playEvent(evt);
    }
  }

  destroy() {
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
  }
}
