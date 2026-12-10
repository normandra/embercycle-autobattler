// 60fps overlay emitting glowing ember coals, sparks, and wisps along charred UI scroll borders.

const TRACKED_SELECTOR = [
  '.game-card',
  '.forge-banner-btn',
  '.rpg-speech-bubble',
  '.parchment-sheet',
  '.iron-choice-slab',
  '.event-folio',
  '.event-strip-btn',
  '.modal-sheet',
  '.victory-ribbon',
  '.sts-menu-item',
  '.sts-pile-badge',
  '.floating-speed-strip',
  '.campfire-ribbon-label',
  '.toast-banner',
].join(', ');

const MAX_PARTICLES = 90;

export class BurnFxOverlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.rects = [];
    this.particles = [];
    this.lastScan = 0;
    this.lastTime = performance.now();
    this.rafId = null;
    this.spawnAcc = 0;

    if (!this.canvas || !this.ctx || this.reducedMotion) return;

    this._onResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.viewW = w;
      this.viewH = h;
      this.dpr = dpr;
      this.refresh();
    };
    window.addEventListener('resize', this._onResize);
    this._onResize();
    this._tick(this.lastTime);
  }

  refresh() {
    if (!this.canvas || this.reducedMotion) return;
    const els = document.querySelectorAll(TRACKED_SELECTOR);
    const next = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    for (let i = 0; i < els.length; i += 1) {
      const r = els[i].getBoundingClientRect();
      if (r.width < 16 || r.height < 12) continue;
      if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
      next.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
    }
    this.rects = next;
    this.lastScan = performance.now();
  }

  _pickPerimeterPoint(rect) {
    const edge = Math.random();
    let x;
    let y;
    if (edge < 0.34) {
      // Top edge
      x = rect.left + Math.random() * rect.width;
      y = rect.top + (Math.random() - 0.5) * 3;
    } else if (edge < 0.68) {
      // Bottom edge
      x = rect.left + Math.random() * rect.width;
      y = rect.bottom + (Math.random() - 0.5) * 3;
    } else if (edge < 0.84) {
      // Left edge
      x = rect.left + (Math.random() - 0.5) * 3;
      y = rect.top + Math.random() * rect.height;
    } else {
      // Right edge
      x = rect.right + (Math.random() - 0.5) * 3;
      y = rect.top + Math.random() * rect.height;
    }
    return { x, y };
  }

  _spawnPerimeterParticle(rect, burst = false) {
    if (this.particles.length >= MAX_PARTICLES) return;
    const { x, y } = this._pickPerimeterPoint(rect);
    const roll = Math.random();

    if (roll < 0.24 && !burst) {
      // Faint rising ash/smoke wisp
      this.particles.push({
        kind: 'wisp',
        x,
        y,
        vx: (Math.random() - 0.5) * 10,
        vy: -(12 + Math.random() * 16),
        r: 2.8 + Math.random() * 3.8,
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.1,
      });
    } else if (roll < 0.5 && !burst) {
      // Flickering ember coal pinned on charred rim
      this.particles.push({
        kind: 'coal',
        x,
        y,
        vx: 0,
        vy: 0,
        r: 1.4 + Math.random() * 1.8,
        life: 0.4 + Math.random() * 0.45,
        maxLife: 0.8,
      });
    } else {
      // Rising glowing ember spark
      this.particles.push({
        kind: 'spark',
        x,
        y,
        vx: (Math.random() - 0.5) * (burst ? 48 : 18),
        vy: -(18 + Math.random() * (burst ? 42 : 26)),
        r: 1.1 + Math.random() * 1.7,
        life: 0.55 + Math.random() * 0.55,
        maxLife: 1.0,
        hue: Math.random() < 0.55 ? '#ff7d2e' : '#ffd262',
      });
    }
  }

  burstAround(el, count = 10) {
    if (!el || this.reducedMotion || !this.ctx) return;
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    for (let i = 0; i < count; i += 1) {
      this._spawnPerimeterParticle(r, true);
    }
  }

  _tick(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (now - this.lastScan > 360) {
      this.refresh();
    }

    if (this.rects.length > 0) {
      this.spawnAcc += dt * Math.min(48, 18 + this.rects.length * 1.6);
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1;
        const rect = this.rects[Math.floor(Math.random() * this.rects.length)];
        this._spawnPerimeterParticle(rect, false);
      }
    }

    const ctx = this.ctx;
    const w = this.viewW || window.innerWidth;
    const h = this.viewH || window.innerHeight;
    const dpr = this.dpr || 1;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt + Math.sin(now * 0.004 + i) * 6 * dt;
      p.y += p.vy * dt;
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));

      if (p.kind === 'wisp') {
        ctx.globalAlpha = alpha * 0.16;
        ctx.fillStyle = '#3b2e28';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1.4 - alpha * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'coal') {
        const flicker = 0.55 + 0.45 * Math.sin(now * 0.025 + i);
        ctx.globalAlpha = alpha * flicker * 0.85;
        ctx.fillStyle = '#ff5418';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = p.hue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    this.rafId = requestAnimationFrame((t) => this._tick(t));
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this._onResize) window.removeEventListener('resize', this._onResize);
  }
}
