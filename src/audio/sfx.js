// Zero-asset procedural WebAudio synthesizer for crisp tactile combat & UI SFX.

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      if (typeof globalThis.localStorage !== 'undefined') {
        this.muted = globalThis.localStorage.getItem('embercycle_muted') === '1';
      }
    } catch {
      // ignore
    }
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
    } catch {
      return null;
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      if (typeof globalThis.localStorage !== 'undefined') {
        globalThis.localStorage.setItem('embercycle_muted', this.muted ? '1' : '0');
      }
    } catch {
      // ignore
    }
    return this.muted;
  }

  _tone({ freq = 440, endFreq = null, type = 'triangle', dur = 0.12, gain = 0.08, delay = 0 }) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    }
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  playClick() {
    this._tone({ freq: 520, endFreq: 680, type: 'sine', dur: 0.05, gain: 0.04 });
  }

  playSlash() {
    this._tone({ freq: 420, endFreq: 130, type: 'sawtooth', dur: 0.11, gain: 0.07 });
  }

  playFire() {
    this._tone({ freq: 260, endFreq: 95, type: 'sawtooth', dur: 0.16, gain: 0.06 });
    this._tone({ freq: 620, endFreq: 310, type: 'triangle', dur: 0.14, gain: 0.04, delay: 0.02 });
  }

  playShield() {
    this._tone({ freq: 290, endFreq: 440, type: 'triangle', dur: 0.13, gain: 0.07 });
  }

  playBuff() {
    this._tone({ freq: 440, endFreq: 660, type: 'sine', dur: 0.12, gain: 0.06 });
    this._tone({ freq: 660, endFreq: 880, type: 'sine', dur: 0.14, gain: 0.05, delay: 0.06 });
  }

  playOverclock() {
    this._tone({ freq: 330, endFreq: 990, type: 'sawtooth', dur: 0.22, gain: 0.08 });
    this._tone({ freq: 523, endFreq: 1046, type: 'triangle', dur: 0.24, gain: 0.07, delay: 0.07 });
  }

  playEnchant() {
    this._tone({ freq: 523, endFreq: 784, type: 'sine', dur: 0.14, gain: 0.07 });
    this._tone({ freq: 784, endFreq: 1046, type: 'triangle', dur: 0.2, gain: 0.06, delay: 0.09 });
  }

  playEnemyHit() {
    this._tone({ freq: 140, endFreq: 55, type: 'square', dur: 0.14, gain: 0.07 });
  }

  playVictory() {
    [440, 554, 659, 880].forEach((f, idx) => {
      this._tone({ freq: f, endFreq: f * 1.02, type: 'triangle', dur: 0.2, gain: 0.07, delay: idx * 0.09 });
    });
  }

  playDefeat() {
    [330, 277, 220, 146].forEach((f, idx) => {
      this._tone({ freq: f, endFreq: f * 0.92, type: 'sawtooth', dur: 0.22, gain: 0.06, delay: idx * 0.11 });
    });
  }
}

export const sfx = new SoundEngine();
