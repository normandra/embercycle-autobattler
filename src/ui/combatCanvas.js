// 60fps HTML5 Canvas combat renderer + VFX particles + ambient ember background.

const spriteCache = new Map();

function loadCutoutSprite(src) {
  if (spriteCache.has(src)) return spriteCache.get(src);
  const entry = { ready: false, canvas: null };
  spriteCache.set(src, entry);

  const img = new Image();
  img.onload = () => {
    const size = 280;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    octx.drawImage(img, 0, 0, size, size);

    // Smooth radial + dark-background vignette alpha blend so characters sit naturally in the arena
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

        // Edge radial fade
        let edgeAlpha = 1;
        if (dist > 0.72) {
          edgeAlpha = Math.max(0, 1 - (dist - 0.72) / 0.28);
        }
        // Dark obsidian chroma fade near outer perimeter
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        let bgAlpha = 1;
        if (dist > 0.46 && lum < 28) {
          bgAlpha = Math.max(0, (lum - 10) / 18);
        }
        d[idx + 3] = Math.round(255 * Math.min(edgeAlpha, bgAlpha));
      }
    }
    octx.putImageData(imgData, 0, 0);
    entry.canvas = off;
    entry.ready = true;
  };
  img.src = src;
  return entry;
}

function loadBgImage(src) {
  if (spriteCache.has(`bg:${src}`)) return spriteCache.get(`bg:${src}`);
  const entry = { ready: false, img: null };
  spriteCache.set(`bg:${src}`, entry);
  const img = new Image();
  img.onload = () => {
    entry.img = img;
    entry.ready = true;
  };
  img.src = src;
  return entry;
}

export class CombatCanvas {
  constructor(canvas, { onSelectEnemy = null } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelectEnemy = onSelectEnemy;
    this.combat = null;
    this.bg = loadBgImage('./assets/img/arena-bg.jpg');
    this.heroSprite = loadCutoutSprite('./assets/img/hero.jpg');
    this.enemyHitBoxes = [];
    this.particles = [];
    this.slashes = [];
    this.floatingTexts = [];
    this.banner = null;
    this.shake = 0;
    this.heroAnim = { lunge: 0, recoil: 0, flash: 0, shieldGlow: 0 };
    this.enemyAnims = new Map();
    this.rafId = null;
    this.lastTime = performance.now();

    // Seed ambient embers
    for (let i = 0; i < 28; i += 1) {
      this.particles.push(this._makeEmber(true));
    }

    this._handleClick = this._handleClick.bind(this);
    this._handleResize = this._handleResize.bind(this);
    this.canvas.addEventListener('click', this._handleClick);
    window.addEventListener('resize', this._handleResize);
    this._handleResize();
    this._tick(this.lastTime);
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('click', this._handleClick);
    window.removeEventListener('resize', this._handleResize);
  }

  _handleResize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(240, Math.round(rect.height));
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.viewW = w;
    this.viewH = h;
    this.dpr = dpr;
  }

  _makeEmber(randomY = false) {
    return {
      kind: 'ember',
      x: Math.random(),
      y: randomY ? Math.random() : 1.05,
      vx: (Math.random() - 0.5) * 0.03,
      vy: -(0.04 + Math.random() * 0.07),
      size: 1.5 + Math.random() * 2.8,
      life: 1,
      maxLife: 1,
      color: Math.random() < 0.7 ? '#ff8b3d' : '#ffd269',
    };
  }

  sync(combat) {
    this.combat = combat;
    if (!combat) return;
    for (const e of combat.enemies) {
      loadCutoutSprite(e.img);
      if (!this.enemyAnims.has(e.uid)) {
        this.enemyAnims.set(e.uid, { lunge: 0, recoil: 0, flash: 0 });
      }
    }
  }

  _getEnemyPos(uid) {
    const box = this.enemyHitBoxes.find((b) => b.uid === uid);
    if (box) return { x: box.cx, y: box.cy };
    return { x: (this.viewW || 800) * 0.72, y: (this.viewH || 340) * 0.52 };
  }

  _getHeroPos() {
    const w = this.viewW || 800;
    const h = this.viewH || 340;
    return { x: w * 0.22, y: h * 0.56 };
  }

  playEffect(evt) {
    if (!evt) return;
    const heroPos = this._getHeroPos();

    if (evt.type === 'card_cast') {
      this.heroAnim.lunge = 1;
      const focus = this.combat ? this.combat.getFocusEnemy() : null;
      const targetPos = focus ? this._getEnemyPos(focus.uid) : { x: heroPos.x + 280, y: heroPos.y };

      if (evt.archetype === 'fury') {
        this.slashes.push({ x: targetPos.x, y: targetPos.y, color: '#ff4f5e', life: 0.36, maxLife: 0.36, angle: -0.6 });
        this.slashes.push({ x: targetPos.x, y: targetPos.y, color: '#ffb84d', life: 0.32, maxLife: 0.32, angle: 0.55 });
        this._burst(targetPos.x, targetPos.y, '#ff6542', 14);
      } else if (evt.archetype === 'pyre') {
        this.slashes.push({ x: targetPos.x, y: targetPos.y, color: '#ff7a2f', life: 0.44, maxLife: 0.44, ring: true });
        this._burst(targetPos.x, targetPos.y, '#ff9838', 22);
      } else if (evt.archetype === 'aegis') {
        this.heroAnim.shieldGlow = 1;
        this.slashes.push({ x: heroPos.x, y: heroPos.y, color: '#5ec4ff', life: 0.45, maxLife: 0.45, ring: true });
        this._burst(heroPos.x, heroPos.y, '#7bd4ff', 12);
      } else {
        this.slashes.push({ x: heroPos.x, y: heroPos.y, color: '#3ee2c8', life: 0.42, maxLife: 0.42, ring: true });
        this.slashes.push({ x: targetPos.x, y: targetPos.y, color: '#ffd966', life: 0.35, maxLife: 0.35, ring: true });
        this._burst(heroPos.x, heroPos.y, '#3ee2c8', 12);
      }
    } else if (evt.type === 'enemy_damaged') {
      const anim = this.enemyAnims.get(evt.enemyUid);
      if (anim) {
        anim.recoil = 1;
        anim.flash = 1;
      }
      this.shake = Math.max(this.shake, 5);
      const pos = this._getEnemyPos(evt.enemyUid);
      this._burst(pos.x, pos.y, '#ffaa44', 10);
      if (evt.hpDmg > 0) {
        this._floatText(pos.x + (Math.random() - 0.5) * 24, pos.y - 36, `-${evt.hpDmg}`, '#ff7070', 22);
      } else if (evt.blocked > 0) {
        this._floatText(pos.x, pos.y - 36, `Blocked`, '#8bd0ff', 16);
      }
    } else if (evt.type === 'burn_tick') {
      const pos = this._getEnemyPos(evt.enemyUid);
      this._burst(pos.x, pos.y - 10, '#ff6d2b', 16);
      this._floatText(pos.x, pos.y - 44, `${evt.damage} Burn`, '#ff9c47', 18);
    } else if (evt.type === 'hero_block') {
      this.heroAnim.shieldGlow = 1;
      this._floatText(heroPos.x, heroPos.y - 44, `+${evt.amount} Block`, '#77ccff', 18);
    } else if (evt.type === 'heal') {
      this._burst(heroPos.x, heroPos.y, '#56e095', 14);
      this._floatText(heroPos.x, heroPos.y - 48, `+${evt.amount} HP`, '#61f2a1', 19);
    } else if (evt.type === 'hero_damaged') {
      this.heroAnim.recoil = 1;
      this.heroAnim.flash = 1;
      this.shake = Math.max(this.shake, 7);
      this._burst(heroPos.x, heroPos.y, '#ff4757', 12);
      if (evt.hpDmg > 0) {
        this._floatText(heroPos.x, heroPos.y - 40, `-${evt.hpDmg}`, '#ff5c6c', 22);
      } else {
        this._floatText(heroPos.x, heroPos.y - 40, `Blocked!`, '#8bd0ff', 17);
      }
    } else if (evt.type === 'enemy_intent') {
      const anim = this.enemyAnims.get(evt.enemyUid);
      if (anim) anim.lunge = 1;
      if (evt.intent === 'attack' || evt.intent === 'multiAttack' || evt.intent === 'burn') {
        this.slashes.push({ x: heroPos.x, y: heroPos.y, color: '#ff4252', life: 0.34, maxLife: 0.34, angle: 0.5 });
      }
    } else if (evt.type === 'cycle_surge') {
      this.banner = { text: 'CYCLE SURGE! +1 ENERGY', color: '#3ee2c8', life: 1.25, maxLife: 1.25 };
      this._burst(heroPos.x, heroPos.y, '#3ee2c8', 24);
    } else if (evt.type === 'overclock') {
      this.banner = { text: 'OVERCLOCK! NEXT CARD ECHOES', color: '#ffd452', life: 1.35, maxLife: 1.35 };
      this.shake = 8;
      this._burst(heroPos.x, heroPos.y, '#ffd452', 32);
    } else if (evt.type === 'phase_shift') {
      this.banner = { text: `${evt.name.toUpperCase()} — PHASE II!`, color: '#ff5268', life: 1.5, maxLife: 1.5 };
      this.shake = 10;
    } else if (evt.type === 'enemy_died') {
      const pos = this._getEnemyPos(evt.enemyUid);
      this._burst(pos.x, pos.y, '#ff9f43', 34);
    }
  }

  _burst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 190;
      this.particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 2.2 + Math.random() * 3.5,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.7,
        color,
      });
    }
  }

  _floatText(x, y, text, color, size = 18) {
    this.floatingTexts.push({
      x,
      y,
      vy: -54,
      text,
      color,
      size,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  _handleClick(e) {
    if (!this.onSelectEnemy || !this.combat) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    for (const box of this.enemyHitBoxes) {
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
        this.onSelectEnemy(box.uid);
        return;
      }
    }
  }

  _tick(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this._update(dt);
    this._draw(now / 1000);
    this.rafId = requestAnimationFrame((t) => this._tick(t));
  }

  _update(dt) {
    this.shake = Math.max(0, this.shake - dt * 28);
    this.heroAnim.lunge = Math.max(0, this.heroAnim.lunge - dt * 4.5);
    this.heroAnim.recoil = Math.max(0, this.heroAnim.recoil - dt * 4.5);
    this.heroAnim.flash = Math.max(0, this.heroAnim.flash - dt * 5.5);
    this.heroAnim.shieldGlow = Math.max(0, this.heroAnim.shieldGlow - dt * 2.5);

    for (const anim of this.enemyAnims.values()) {
      anim.lunge = Math.max(0, anim.lunge - dt * 4.5);
      anim.recoil = Math.max(0, anim.recoil - dt * 4.5);
      anim.flash = Math.max(0, anim.flash - dt * 5.5);
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      if (p.kind === 'ember') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -0.05) {
          this.particles[i] = this._makeEmber(false);
        }
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 280 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
    }

    for (let i = this.slashes.length - 1; i >= 0; i -= 1) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
  }

  _draw(timeSec) {
    const ctx = this.ctx;
    const w = this.viewW || 800;
    const h = this.viewH || 340;
    const dpr = this.dpr || 1;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Camera shake
    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    // Arena background
    ctx.fillStyle = '#0b0912';
    ctx.fillRect(0, 0, w, h);
    if (this.bg.ready) {
      const img = this.bg.img;
      const scale = Math.max(w / img.width, h / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.globalAlpha = 0.86;
      ctx.drawImage(img, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
      ctx.globalAlpha = 1;
    }

    // Subtle dark floor gradient for crisp silhouette contrast
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(10, 8, 16, 0.36)');
    grad.addColorStop(0.6, 'rgba(10, 8, 16, 0.14)');
    grad.addColorStop(1, 'rgba(9, 7, 15, 0.88)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Ambient floating embers behind units
    for (const p of this.particles) {
      if (p.kind !== 'ember') continue;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.45 + 0.25 * Math.sin(timeSec * 3 + p.x * 20);
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (this.combat) {
      this._drawCombatants(ctx, w, h, timeSec);
    }

    // Combat slashes & shockwave rings
    for (const s of this.slashes) {
      const pct = 1 - s.life / s.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pct);
      if (s.ring) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 4 * (1 - pct) + 1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 18 + pct * 78, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle || 0);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 5 * (1 - pct) + 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-64, -18);
        ctx.quadraticCurveTo(0, 26, 64, -14);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Combat spark bursts
    for (const p of this.particles) {
      if (p.kind !== 'spark') continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating damage/block numbers
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life / (ft.maxLife * 0.45));
      ctx.font = `900 ${ft.size}px "Palatino Linotype", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10, 8, 16, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Epic phase/surge/overclock banner
    if (this.banner) {
      const alpha = Math.min(1, (this.banner.life / this.banner.maxLife) * 2.2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(12, 9, 20, 0.72)';
      ctx.fillRect(0, h * 0.14 - 22, w, 44);
      ctx.font = `900 ${Math.max(16, Math.round(w * 0.026))}px "Palatino Linotype", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = this.banner.color;
      ctx.fillText(this.banner.text, w * 0.5, h * 0.14);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawCombatants(ctx, w, h, timeSec) {
    const hero = this.combat.hero;
    const isNarrow = w < 640;
    const spriteSize = isNarrow ? Math.min(116, w * 0.28) : Math.min(168, h * 0.52);

    // Hero
    const hx = w * (isNarrow ? 0.22 : 0.23) + this.heroAnim.lunge * 36 - this.heroAnim.recoil * 18;
    const hy = h * 0.54 + Math.sin(timeSec * 2.4) * 3.5;

    this._drawShadow(ctx, hx, hy + spriteSize * 0.44, spriteSize * 0.38);
    if (hero.block > 0 || this.heroAnim.shieldGlow > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(94, 196, 255, ${0.35 + this.heroAnim.shieldGlow * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(hx, hy, spriteSize * 0.52, spriteSize * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.heroSprite.ready) {
      ctx.save();
      if (this.heroAnim.flash > 0.2) ctx.filter = 'brightness(1.85)';
      ctx.drawImage(this.heroSprite.canvas, hx - spriteSize * 0.5, hy - spriteSize * 0.5, spriteSize, spriteSize);
      ctx.restore();
    }

    this._drawUnitBar(ctx, hx, hy + spriteSize * 0.5, Math.max(106, spriteSize * 0.86), {
      name: hero.name,
      hp: hero.hp,
      maxHp: hero.maxHp,
      block: hero.block,
      isHero: true,
      statuses: [
        hero.strength > 0 ? `+${hero.strength} STR` : null,
        hero.thorns > 0 ? `${hero.thorns} THORN` : null,
        hero.echoNext > 0 ? `ECHO x${hero.echoNext}` : null,
        hero.weak > 0 ? `WEAK ${hero.weak}` : null,
        hero.vulnerable > 0 ? `VULN ${hero.vulnerable}` : null,
      ].filter(Boolean),
    });

    // Enemies
    const living = this.combat.enemies;
    const count = living.length;
    const zoneLeft = w * (isNarrow ? 0.48 : 0.54);
    const zoneRight = w * 0.94;
    const zoneW = zoneRight - zoneLeft;
    this.enemyHitBoxes = [];

    living.forEach((e, idx) => {
      const dead = e.hp <= 0;
      const anim = this.enemyAnims.get(e.uid) || { lunge: 0, recoil: 0, flash: 0 };
      const spacing = zoneW / Math.max(1, count);
      const baseEx = zoneLeft + spacing * (idx + 0.5);
      const eSize = (e.isBoss ? 1.14 : count > 1 ? 0.86 : 1) * spriteSize;
      const ex = baseEx - anim.lunge * 36 + anim.recoil * 18;
      const ey = h * 0.52 + Math.sin(timeSec * 2.1 + idx * 1.4) * 3.5;

      this.enemyHitBoxes.push({
        uid: e.uid,
        cx: ex,
        cy: ey,
        x: ex - eSize * 0.52,
        y: ey - eSize * 0.65,
        w: eSize * 1.04,
        h: eSize * 1.25,
      });

      if (dead) return;

      const focused = this.combat.focusUid === e.uid;
      this._drawShadow(ctx, ex, ey + eSize * 0.44, eSize * 0.38, focused);

      if (focused) {
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 6);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 110, 58, ${pulse})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.ellipse(ex, ey + eSize * 0.44, eSize * 0.45, eSize * 0.13, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const sp = loadCutoutSprite(e.img);
      if (sp.ready) {
        ctx.save();
        if (anim.flash > 0.2) ctx.filter = 'brightness(1.9)';
        ctx.drawImage(sp.canvas, ex - eSize * 0.5, ey - eSize * 0.5, eSize, eSize);
        ctx.restore();
      }

      // Intent Pill above enemy head
      const intent = this.combat.getCurrentIntent(e);
      this._drawIntentBadge(ctx, ex, ey - eSize * 0.54, intent);

      this._drawUnitBar(ctx, ex, ey + eSize * 0.5, Math.max(106, eSize * 0.86), {
        name: e.name,
        hp: e.hp,
        maxHp: e.maxHp,
        block: e.block,
        isHero: false,
        focused,
        statuses: [
          e.burn > 0 ? `${e.burn} BURN` : null,
          e.strength > 0 ? `+${e.strength} STR` : null,
          e.thorns > 0 ? `${e.thorns} THORN` : null,
          e.vulnerable > 0 ? `VULN ${e.vulnerable}` : null,
          e.weak > 0 ? `WEAK ${e.weak}` : null,
        ].filter(Boolean),
      });
    });
  }

  _drawShadow(ctx, x, y, rx, focused = false) {
    ctx.save();
    ctx.fillStyle = focused ? 'rgba(255, 80, 40, 0.28)' : 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawIntentBadge(ctx, x, y, intent) {
    const isDef = intent.type === 'block' || intent.type === 'buff';
    const label = `${isDef ? 'SHIELD' : 'ATK'} ${intent.label.replace(/[^\x20-\x7E×]/g, '').trim() || intent.label}`;
    ctx.save();
    ctx.font = '800 11px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 18;
    const bx = x - tw * 0.5;
    const by = y - 12;
    ctx.fillStyle = isDef ? 'rgba(24, 58, 92, 0.92)' : 'rgba(92, 20, 34, 0.92)';
    ctx.strokeStyle = isDef ? '#67beff' : '#ff6b7d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5ea';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y - 1);
    ctx.restore();
  }

  _drawUnitBar(ctx, cx, topY, barW, info) {
    const barH = 14;
    const x = cx - barW * 0.5;
    const pct = Math.max(0, Math.min(1, info.hp / Math.max(1, info.maxHp)));

    ctx.save();
    // Name
    ctx.font = '800 12px "Palatino Linotype", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = info.focused ? '#ffb888' : '#f4ede2';
    ctx.strokeStyle = '#09070f';
    ctx.lineWidth = 3;
    ctx.strokeText(info.name, cx, topY - 6);
    ctx.fillText(info.name, cx, topY - 6);

    // Track
    ctx.fillStyle = 'rgba(14, 10, 22, 0.92)';
    ctx.strokeStyle = info.block > 0 ? '#67beff' : 'rgba(245, 185, 66, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, topY, barW, barH, 7);
    ctx.fill();
    ctx.stroke();

    // Fill
    if (pct > 0) {
      ctx.fillStyle = info.isHero ? '#38b878' : '#d63e52';
      ctx.beginPath();
      ctx.roundRect(x + 1.5, topY + 1.5, Math.max(4, (barW - 3) * pct), barH - 3, 5.5);
      ctx.fill();
    }

    // HP Text + Block badge
    const hpStr = info.block > 0 ? `${info.hp}/${info.maxHp}  [${info.block}]` : `${info.hp}/${info.maxHp}`;
    ctx.font = '800 10.5px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(hpStr, cx, topY + barH * 0.5 + 0.5);

    // Status tags below
    if (info.statuses && info.statuses.length > 0) {
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillStyle = '#ffd58a';
      ctx.fillText(info.statuses.slice(0, 3).join(' · '), cx, topY + barH + 11);
    }
    ctx.restore();
  }
}

export class AmbientEmberCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sparks = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vy: -(0.02 + Math.random() * 0.045),
      vx: (Math.random() - 0.5) * 0.015,
      r: 1.2 + Math.random() * 2.4,
      c: Math.random() < 0.65 ? '#ff7c38' : '#f7c55f',
    }));
    this.last = performance.now();
    this._onResize = () => {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', this._onResize);
    this._onResize();
    this._loop(this.last);
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const { width: w, height: h } = this.canvas;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y < -0.02) {
        s.y = 1.02;
        s.x = Math.random();
      }
      ctx.globalAlpha = 0.38 + 0.25 * Math.sin(now * 0.003 + s.x * 15);
      ctx.fillStyle = s.c;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.raf = requestAnimationFrame((t) => this._loop(t));
  }

  destroy() {
    if (this.raf) cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this._onResize);
  }
}
