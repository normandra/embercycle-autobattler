// Full-viewport 60fps HTML5 Canvas combat renderer, STS-style intent icons, targeting arcs & live campfire embers.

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
    this.targetArcs = [];
    this.floatingTexts = [];
    this.banner = null;
    this.shake = 0;
    this.heroAnim = { lunge: 0, recoil: 0, flash: 0, shieldGlow: 0 };
    this.enemyAnims = new Map();
    this.rafId = null;
    this.lastTime = performance.now();

    for (let i = 0; i < 36; i += 1) {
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
    const h = Math.max(320, Math.round(rect.height));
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
      y: randomY ? Math.random() : 1.04,
      vx: (Math.random() - 0.5) * 0.025,
      vy: -(0.03 + Math.random() * 0.06),
      size: 1.4 + Math.random() * 2.6,
      life: 1,
      maxLife: 1,
      color: Math.random() < 0.68 ? '#ff8838' : '#ffd56a',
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
    return { x: (this.viewW || 960) * 0.74, y: (this.viewH || 600) * 0.45 };
  }

  _getHeroPos() {
    const w = this.viewW || 960;
    const h = this.viewH || 600;
    return { x: w * 0.24, y: h * 0.47 };
  }

  playEffect(evt) {
    if (!evt) return;
    const w = this.viewW || 960;
    const h = this.viewH || 600;
    const heroPos = this._getHeroPos();

    if (evt.type === 'card_cast') {
      this.heroAnim.lunge = 1;
      const focus = this.combat ? this.combat.getFocusEnemy() : null;
      const targetPos = focus ? this._getEnemyPos(focus.uid) : { x: heroPos.x + 300, y: heroPos.y };
      const arcColor =
        evt.archetype === 'fury'
          ? '#ff4e62'
          : evt.archetype === 'pyre'
            ? '#ff8533'
            : evt.archetype === 'aegis'
              ? '#5ec4ff'
              : '#3ee2c8';

      // Curved STS targeting arc from bottom-center hand up to the target or hero
      const dest = evt.archetype === 'aegis' ? heroPos : targetPos;
      this.targetArcs.push({
        sx: w * 0.5,
        sy: h * 0.8,
        ex: dest.x,
        ey: dest.y,
        color: arcColor,
        life: 0.38,
        maxLife: 0.38,
      });

      if (evt.archetype === 'fury') {
        this.slashes.push({ x: targetPos.x, y: targetPos.y, color: '#ff4f5e', life: 0.38, maxLife: 0.38, angle: -0.62 });
        this.slashes.push({ x: targetPos.x, y: targetPos.y, color: '#ffc04d', life: 0.34, maxLife: 0.34, angle: 0.55 });
        this._burst(targetPos.x, targetPos.y, '#ff6542', 16);
      } else if (evt.archetype === 'pyre') {
        this.slashes.push({ x: targetPos.x, y: targetPos.y, color: '#ff7a2f', life: 0.46, maxLife: 0.46, ring: true });
        this._burst(targetPos.x, targetPos.y, '#ff9838', 24);
      } else if (evt.archetype === 'aegis') {
        this.heroAnim.shieldGlow = 1;
        this.slashes.push({ x: heroPos.x, y: heroPos.y, color: '#5ec4ff', life: 0.46, maxLife: 0.46, ring: true });
        this._burst(heroPos.x, heroPos.y, '#7bd4ff', 14);
      } else {
        this.slashes.push({ x: heroPos.x, y: heroPos.y, color: '#3ee2c8', life: 0.42, maxLife: 0.42, ring: true });
        this.slashes.push({ x: targetPos.x, y: targetPos.y, color: '#ffd966', life: 0.36, maxLife: 0.36, ring: true });
        this._burst(heroPos.x, heroPos.y, '#3ee2c8', 14);
      }
    } else if (evt.type === 'enemy_damaged') {
      const anim = this.enemyAnims.get(evt.enemyUid);
      if (anim) {
        anim.recoil = 1;
        anim.flash = 1;
      }
      this.shake = Math.max(this.shake, 5.5);
      const pos = this._getEnemyPos(evt.enemyUid);
      this._burst(pos.x, pos.y, '#ffaa44', 11);
      if (evt.hpDmg > 0) {
        this._floatText(pos.x + (Math.random() - 0.5) * 24, pos.y - 44, `-${evt.hpDmg}`, '#ff7070', 25);
      } else if (evt.blocked > 0) {
        this._floatText(pos.x, pos.y - 44, `Blocked`, '#8bd0ff', 17);
      }
    } else if (evt.type === 'burn_tick') {
      const pos = this._getEnemyPos(evt.enemyUid);
      this._burst(pos.x, pos.y - 12, '#ff6d2b', 18);
      this._floatText(pos.x, pos.y - 50, `${evt.damage} Burn`, '#ff9c47', 19);
    } else if (evt.type === 'hero_block') {
      this.heroAnim.shieldGlow = 1;
      this._floatText(heroPos.x, heroPos.y - 50, `+${evt.amount} Block`, '#77ccff', 19);
    } else if (evt.type === 'heal') {
      this._burst(heroPos.x, heroPos.y, '#56e095', 14);
      this._floatText(heroPos.x, heroPos.y - 52, `+${evt.amount} HP`, '#61f2a1', 20);
    } else if (evt.type === 'hero_damaged') {
      this.heroAnim.recoil = 1;
      this.heroAnim.flash = 1;
      this.shake = Math.max(this.shake, 7.5);
      this._burst(heroPos.x, heroPos.y, '#ff4757', 14);
      if (evt.hpDmg > 0) {
        this._floatText(heroPos.x, heroPos.y - 46, `-${evt.hpDmg}`, '#ff5c6c', 25);
      } else {
        this._floatText(heroPos.x, heroPos.y - 46, `Blocked!`, '#8bd0ff', 18);
      }
    } else if (evt.type === 'enemy_intent') {
      const anim = this.enemyAnims.get(evt.enemyUid);
      if (anim) anim.lunge = 1;
      if (evt.intent === 'attack' || evt.intent === 'multiAttack' || evt.intent === 'burn') {
        this.slashes.push({ x: heroPos.x, y: heroPos.y, color: '#ff4252', life: 0.36, maxLife: 0.36, angle: 0.5 });
      }
    } else if (evt.type === 'cycle_surge') {
      this.banner = { text: 'CYCLE SURGE  ·  +1 ENERGY', color: '#3ee2c8', life: 1.25, maxLife: 1.25 };
      this._burst(heroPos.x, heroPos.y, '#3ee2c8', 24);
    } else if (evt.type === 'overclock') {
      this.banner = { text: 'OVERCLOCK UNLEASHED  ·  ECHO', color: '#ffd452', life: 1.35, maxLife: 1.35 };
      this.shake = 8;
      this._burst(heroPos.x, heroPos.y, '#ffd452', 34);
    } else if (evt.type === 'phase_shift') {
      this.banner = { text: `${evt.name.toUpperCase()} — PHASE II`, color: '#ff5268', life: 1.5, maxLife: 1.5 };
      this.shake = 10;
    } else if (evt.type === 'enemy_died') {
      const pos = this._getEnemyPos(evt.enemyUid);
      this._burst(pos.x, pos.y, '#ff9f43', 36);
    }
  }

  _burst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      this.particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 2.2 + Math.random() * 3.6,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.72,
        color,
      });
    }
  }

  _floatText(x, y, text, color, size = 20) {
    this.floatingTexts.push({
      x,
      y,
      vy: -58,
      text,
      color,
      size,
      life: 0.98,
      maxLife: 0.98,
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
    this.heroAnim.lunge = Math.max(0, this.heroAnim.lunge - dt * 4.2);
    this.heroAnim.recoil = Math.max(0, this.heroAnim.recoil - dt * 4.2);
    this.heroAnim.flash = Math.max(0, this.heroAnim.flash - dt * 5.2);
    this.heroAnim.shieldGlow = Math.max(0, this.heroAnim.shieldGlow - dt * 2.5);

    for (const anim of this.enemyAnims.values()) {
      anim.lunge = Math.max(0, anim.lunge - dt * 4.2);
      anim.recoil = Math.max(0, anim.recoil - dt * 4.2);
      anim.flash = Math.max(0, anim.flash - dt * 5.2);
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

    for (let i = this.targetArcs.length - 1; i >= 0; i -= 1) {
      this.targetArcs[i].life -= dt;
      if (this.targetArcs[i].life <= 0) this.targetArcs.splice(i, 1);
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
    const w = this.viewW || 960;
    const h = this.viewH || 600;
    const dpr = this.dpr || 1;

    ctx.save();
    ctx.scale(dpr, dpr);

    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    // Edge-to-edge Spire arena chamber
    ctx.fillStyle = '#09070f';
    ctx.fillRect(0, 0, w, h);
    if (this.bg.ready) {
      const img = this.bg.img;
      const scale = Math.max(w / img.width, h / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.globalAlpha = 0.92;
      ctx.drawImage(img, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
      ctx.globalAlpha = 1;
    }

    // Atmospheric torch vignette + dark lower shelf behind floating cards
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(9, 7, 15, 0.58)');
    grad.addColorStop(0.28, 'rgba(9, 7, 15, 0.14)');
    grad.addColorStop(0.68, 'rgba(9, 7, 15, 0.25)');
    grad.addColorStop(1, 'rgba(7, 5, 12, 0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Ambient embers
    for (const p of this.particles) {
      if (p.kind !== 'ember') continue;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.42 + 0.25 * Math.sin(timeSec * 3 + p.x * 20);
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (this.combat) {
      this._drawCombatants(ctx, w, h, timeSec);
    }

    // Curved targeting arcs from hand to target
    for (const arc of this.targetArcs) {
      const alpha = Math.max(0, arc.life / arc.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      const midX = (arc.sx + arc.ex) * 0.5;
      const midY = Math.min(arc.sy, arc.ey) - 85;
      ctx.moveTo(arc.sx, arc.sy);
      ctx.quadraticCurveTo(midX, midY, arc.ex, arc.ey);
      ctx.stroke();
      ctx.restore();
    }

    // Slashes & shockwave rings
    for (const s of this.slashes) {
      const pct = 1 - s.life / s.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pct);
      if (s.ring) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 5 * (1 - pct) + 1.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 22 + pct * 96, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle || 0);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 6 * (1 - pct) + 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-78, -22);
        ctx.quadraticCurveTo(0, 32, 78, -16);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Sparks
    for (const p of this.particles) {
      if (p.kind !== 'spark') continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating numbers
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life / (ft.maxLife * 0.45));
      ctx.font = `900 ${ft.size}px Cinzel, "Palatino Linotype", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(8, 6, 14, 0.94)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Phase / Surge / Overclock Banner
    if (this.banner) {
      const alpha = Math.min(1, (this.banner.life / this.banner.maxLife) * 2.2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(10, 7, 18, 0.78)';
      ctx.fillRect(0, h * 0.16 - 24, w, 48);
      ctx.strokeStyle = this.banner.color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.2, h * 0.16 - 24);
      ctx.lineTo(w * 0.8, h * 0.16 - 24);
      ctx.moveTo(w * 0.2, h * 0.16 + 24);
      ctx.lineTo(w * 0.8, h * 0.16 + 24);
      ctx.stroke();
      ctx.font = `900 ${Math.max(16, Math.round(w * 0.022))}px Cinzel, "Palatino Linotype", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = this.banner.color;
      ctx.fillText(this.banner.text, w * 0.5, h * 0.16);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawCombatants(ctx, w, h, timeSec) {
    const hero = this.combat.hero;
    const isNarrow = w < 700;
    const spriteSize = isNarrow ? Math.min(104, w * 0.25) : Math.min(230, h * 0.36);

    // Hero stands left-center above the floating card fan
    const hx = w * (isNarrow ? 0.2 : 0.25) + this.heroAnim.lunge * 44 - this.heroAnim.recoil * 20;
    const hy = h * (isNarrow ? 0.28 : 0.46) + Math.sin(timeSec * 2.3) * 4;

    this._drawShadow(ctx, hx, hy + spriteSize * 0.44, spriteSize * 0.4);
    if (hero.block > 0 || this.heroAnim.shieldGlow > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(94, 196, 255, ${0.38 + this.heroAnim.shieldGlow * 0.5})`;
      ctx.lineWidth = 3.5;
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

    this._drawUnitBar(ctx, hx, hy + spriteSize * 0.49, Math.max(isNarrow ? 88 : 124, spriteSize * 0.85), {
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

    // Enemies stand right-center
    const living = this.combat.enemies;
    const count = living.length;
    const zoneLeft = w * (isNarrow ? 0.42 : 0.56);
    const zoneRight = w * (isNarrow ? 0.96 : 0.93);
    const zoneW = zoneRight - zoneLeft;
    this.enemyHitBoxes = [];

    living.forEach((e, idx) => {
      const dead = e.hp <= 0;
      const anim = this.enemyAnims.get(e.uid) || { lunge: 0, recoil: 0, flash: 0 };
      const spacing = zoneW / Math.max(1, count);
      const baseEx = zoneLeft + spacing * (idx + 0.5);
      const eSize = (e.isBoss ? 1.18 : count > 1 ? (isNarrow ? 0.78 : 0.84) : 1.02) * spriteSize;
      const ex = baseEx - anim.lunge * 44 + anim.recoil * 20;
      const ey = h * (isNarrow ? 0.27 : 0.45) + Math.sin(timeSec * 2.1 + idx * 1.4) * 4;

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
      this._drawShadow(ctx, ex, ey + eSize * 0.44, eSize * 0.4, focused);

      if (focused) {
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 6);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 110, 58, ${pulse})`;
        ctx.lineWidth = 2.8;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.ellipse(ex, ey + eSize * 0.44, eSize * 0.46, eSize * 0.14, 0, 0, Math.PI * 2);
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

      const intent = this.combat.getCurrentIntent(e);
      const bob = Math.sin(timeSec * 3.2 + idx) * 3;
      this._drawStsIntent(ctx, ex, ey - eSize * 0.55 + bob, intent);

      this._drawUnitBar(ctx, ex, ey + eSize * 0.49, Math.max(isNarrow ? 86 : 124, eSize * 0.85), {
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
  }

  _drawShadow(ctx, x, y, rx, focused = false) {
    ctx.save();
    ctx.fillStyle = focused ? 'rgba(255, 84, 42, 0.32)' : 'rgba(0, 0, 0, 0.62)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Authentic Slay the Spire style floating intent icon + bold number above enemy head
  _drawStsIntent(ctx, x, y, intent) {
    const isDef = intent.type === 'block' || intent.type === 'buff';
    const isBurn = intent.type === 'burn';
    const cleanText = intent.label.replace(/[^\x20-\x7E×]/g, '').trim() || intent.label;

    ctx.save();
    // Soft dark glow behind intent icon
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 26);
    glow.addColorStop(0, isDef ? 'rgba(65, 160, 235, 0.38)' : isBurn ? 'rgba(255, 120, 40, 0.42)' : 'rgba(220, 50, 68, 0.42)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();

    // Draw custom icon
    ctx.save();
    ctx.translate(x - 14, y);
    if (isDef) {
      // Azure Shield Icon
      ctx.fillStyle = '#4fa8e8';
      ctx.strokeStyle = '#d6f0ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(9, -6);
      ctx.lineTo(7, 5);
      ctx.lineTo(0, 11);
      ctx.lineTo(-7, 5);
      ctx.lineTo(-9, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (isBurn) {
      // Flame Icon
      ctx.fillStyle = '#ff7b2e';
      ctx.strokeStyle = '#ffe099';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.quadraticCurveTo(9, -2, 6, 8);
      ctx.quadraticCurveTo(0, 12, -6, 8);
      ctx.quadraticCurveTo(-9, -2, 0, -11);
      ctx.fill();
      ctx.stroke();
    } else {
      // Crimson Sword Icon
      ctx.strokeStyle = '#ffd6dc';
      ctx.fillStyle = '#e84358';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-8, 8);
      ctx.lineTo(7, -10);
      ctx.lineTo(10, -7);
      ctx.lineTo(-5, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-9, 3);
      ctx.lineTo(-2, 10);
      ctx.stroke();
    }
    ctx.restore();

    // Bold numeral beside icon
    ctx.font = '900 17px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#09070f';
    ctx.strokeText(cleanText, x - 1, y + 1);
    ctx.fillStyle = isDef ? '#9ad7ff' : isBurn ? '#ffba73' : '#ff9ca6';
    ctx.fillText(cleanText, x - 1, y + 1);
    ctx.restore();
  }

  _drawUnitBar(ctx, cx, topY, barW, info) {
    const barH = 15;
    const x = cx - barW * 0.5;
    const pct = Math.max(0, Math.min(1, info.hp / Math.max(1, info.maxHp)));

    ctx.save();
    ctx.font = '700 13px Cinzel, "Palatino Linotype", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = info.focused ? '#ffbd8a' : '#f4ede2';
    ctx.strokeStyle = '#08060e';
    ctx.lineWidth = 3.5;
    ctx.strokeText(info.name, cx, topY - 7);
    ctx.fillText(info.name, cx, topY - 7);

    // Sculpted wrought-iron track
    ctx.fillStyle = 'rgba(10, 7, 16, 0.94)';
    ctx.strokeStyle = info.block > 0 ? '#69c2ff' : 'rgba(218, 172, 86, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(x, topY, barW, barH, 4);
    ctx.fill();
    ctx.stroke();

    // Glossy crimson/emerald HP fill with top specular sheen
    if (pct > 0) {
      const fillW = Math.max(4, (barW - 3) * pct);
      const grad = ctx.createLinearGradient(0, topY, 0, topY + barH);
      if (info.isHero) {
        grad.addColorStop(0, '#55e099');
        grad.addColorStop(0.5, '#2b9c63');
        grad.addColorStop(1, '#1a6b42');
      } else {
        grad.addColorStop(0, '#f25c6e');
        grad.addColorStop(0.5, '#c42b3f');
        grad.addColorStop(1, '#7a1524');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x + 1.5, topY + 1.5, fillW, barH - 3, 3);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(x + 2, topY + 2, fillW - 1, 3);
    }

    // Protruding Blue-Steel Shield Crest on left when Block > 0
    if (info.block > 0) {
      const sx = x - 3;
      const sy = topY + barH * 0.5;
      ctx.save();
      ctx.fillStyle = '#3896e0';
      ctx.strokeStyle = '#d4f0ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 11);
      ctx.lineTo(sx + 10, sy - 7);
      ctx.lineTo(sx + 8, sy + 5);
      ctx.lineTo(sx, sy + 11);
      ctx.lineTo(sx - 8, sy + 5);
      ctx.lineTo(sx - 10, sy - 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 10px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(info.block), sx, sy + 0.5);
      ctx.restore();
    }

    ctx.font = '800 10.5px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${info.hp}/${info.maxHp}`, cx, topY + barH * 0.5 + 0.5);

    // Distinct colored status medallions below bar
    if (info.statuses && info.statuses.length > 0) {
      const colors = {
        burn: { bg: 'rgba(120, 42, 12, 0.9)', bd: '#ff8a3d', tx: '#ffd2a6', tag: 'BRN' },
        str: { bg: 'rgba(104, 72, 14, 0.9)', bd: '#f5ba45', tx: '#ffe9a6', tag: 'STR' },
        thorn: { bg: 'rgba(24, 82, 54, 0.9)', bd: '#4fd18b', tx: '#c2f7da', tag: 'THN' },
        vuln: { bg: 'rgba(116, 20, 42, 0.9)', bd: '#ff667e', tx: '#ffc4ce', tag: 'VLN' },
        weak: { bg: 'rgba(92, 68, 22, 0.9)', bd: '#e8b34a', tx: '#ffebc2', tag: 'WEK' },
        echo: { bg: 'rgba(20, 78, 86, 0.9)', bd: '#3ee2c8', tx: '#c2fff5', tag: 'ECH' },
      };
      const items = info.statuses.slice(0, 4);
      const pillW = 36;
      const gap = 4;
      const totalW = items.length * pillW + (items.length - 1) * gap;
      let px = cx - totalW * 0.5;
      const py = topY + barH + 5;
      for (const st of items) {
        const pal = colors[st.kind] || colors.str;
        ctx.fillStyle = pal.bg;
        ctx.strokeStyle = pal.bd;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(px, py, pillW, 14, 4);
        ctx.fill();
        ctx.stroke();

        ctx.font = '800 8.5px system-ui, sans-serif';
        ctx.fillStyle = pal.tx;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${pal.tag} ${st.label}`, px + pillW * 0.5, py + 7.5);
        px += pillW + gap;
      }
    }
    ctx.restore();
  }
}

export class AmbientEmberCanvas {
  constructor(canvas, { campfire = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.campfire = campfire;
    this.sparks = Array.from({ length: campfire ? 55 : 34 }, () => ({
      x: campfire ? 0.5 + (Math.random() - 0.5) * 0.22 : Math.random(),
      y: Math.random(),
      vy: -(campfire ? 0.06 + Math.random() * 0.14 : 0.02 + Math.random() * 0.045),
      vx: (Math.random() - 0.5) * (campfire ? 0.04 : 0.015),
      r: 1.4 + Math.random() * (campfire ? 3.2 : 2.3),
      c: Math.random() < 0.65 ? '#ff7c38' : '#ffd166',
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

    if (this.campfire) {
      const pulse = 0.5 + 0.15 * Math.sin(now * 0.009) + 0.08 * Math.sin(now * 0.023);
      const cx = w * 0.5;
      const cy = h * 0.72;
      const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(w, h) * 0.42);
      glow.addColorStop(0, `rgba(255, 145, 45, ${0.32 * pulse})`);
      glow.addColorStop(0.45, `rgba(235, 78, 28, ${0.15 * pulse})`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }

    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y < -0.02) {
        s.y = this.campfire ? 0.88 : 1.02;
        s.x = this.campfire ? 0.5 + (Math.random() - 0.5) * 0.18 : Math.random();
      }
      ctx.globalAlpha = 0.42 + 0.25 * Math.sin(now * 0.004 + s.x * 18);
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
