// js/renderer.js — PixiJS Migration Step 1: PixiJS v8 setup + sky, parallax & Volcano backdrop layer
import { STAGE_W, STAGE_H } from './catalogs.js';

export const sfx = {
  enabled: true,
  ctx: null,
  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },
  tone(freq, type = 'sine', dur = 0.12, gainVal = 0.08, slideTo = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  },
  noise(dur = 0.25, gainVal = 0.14, cutoff = 900) {
    const ctx = this.ensure();
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, ctx.currentTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  },
  click() { this.tone(540, 'triangle', 0.05, 0.06, 760); },
  fire(heavy = false) {
    this.noise(heavy ? 0.28 : 0.16, heavy ? 0.18 : 0.12, heavy ? 650 : 1100);
    this.tone(heavy ? 140 : 210, 'sawtooth', heavy ? 0.22 : 0.12, 0.09, 48);
  },
  boom(heavy = false) {
    const s = heavy ? 1.55 : 1.0;
    this.noise(0.32 * s, Math.min(0.26, 0.14 * s), 520 / Math.sqrt(s));
    this.tone(95 / Math.sqrt(s), 'sine', 0.28 * s, Math.min(0.18, 0.1 * s), 32);
  },
  big() {
    this.boom(true);
    setTimeout(() => this.noise(0.45, 0.16, 360), 60);
  },
  clang() {
    this.tone(920, 'square', 0.09, 0.07, 480);
    this.tone(1380, 'triangle', 0.12, 0.06, 740);
  },
  fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, 'triangle', 0.18, 0.08), idx * 95);
    });
  }
};

/* ==================== PIXIJS v8 BACKGROUND LAYER SETUP ==================== */
const pixiState = {
  app: null,
  ready: false,
  initializing: false,
  bgLayer: null,
  sunGlow: null
};

async function ensurePixiBackground(wrapEl) {
  if (pixiState.ready && pixiState.app) return pixiState.app;
  if (pixiState.initializing || !window.PIXI || !wrapEl) return null;

  pixiState.initializing = true;
  try {
    const app = new window.PIXI.Application();
    await app.init({
      width: STAGE_W,
      height: STAGE_H,
      antialias: true,
      backgroundAlpha: 1
    });

    const view = app.canvas;
    view.id = 'pixi-bg-canvas';
    view.style.position = 'absolute';
    view.style.inset = '0';
    view.style.width = '100%';
    view.style.height = '100%';
    view.style.pointerEvents = 'none';
    view.style.zIndex = '0';

    const battleCanvas = wrapEl.querySelector('#battle-canvas');
    if (battleCanvas) {
      battleCanvas.style.position = 'relative';
      battleCanvas.style.zIndex = '1';
      wrapEl.insertBefore(view, battleCanvas);
    } else {
      wrapEl.prepend(view);
    }

    const bgLayer = new window.PIXI.Graphics();
    const sunGlow = new window.PIXI.Graphics();
    app.stage.addChild(bgLayer);
    app.stage.addChild(sunGlow);

    pixiState.app = app;
    pixiState.bgLayer = bgLayer;
    pixiState.sunGlow = sunGlow;
    pixiState.ready = true;
    return app;
  } catch (err) {
    console.warn('PixiJS init fallback to 2D canvas:', err);
    return null;
  } finally {
    pixiState.initializing = false;
  }
}

function getBiomeSkyHex(biome) {
  if (biome === 'volcano') return 0x2a0808;
  if (biome === 'arctic') return 0x06294a;
  if (biome === 'desert' || biome === 'canyon') return 0x4c1d3d;
  return 0x0f2d5c;
}

function renderPixiBackdrop(canvas, state, t) {
  const wrap = canvas?.parentElement;
  if (!window.PIXI || !wrap) return false;

  if (!pixiState.ready) {
    ensurePixiBackground(wrap);
    return false;
  }

  const { app, bgLayer, sunGlow } = pixiState;
  if (!app || !bgLayer || !sunGlow) return false;

  const wind = state.wind || 0;
  bgLayer.clear();
  sunGlow.clear();

  bgLayer.rect(0, 0, STAGE_W, STAGE_H);
  bgLayer.fill({ color: getBiomeSkyHex(state.biome) });

  if (typeof state.sunX === 'number') {
    sunGlow.circle(state.sunX, 115, 130);
    sunGlow.fill({ color: state.biome === 'volcano' ? 0xfb923c : 0xfde047, alpha: 0.18 });
    sunGlow.circle(state.sunX, 115, 42);
    sunGlow.fill({ color: 0xfffbeb, alpha: 0.45 });
  }

  bgLayer.moveTo(0, STAGE_H);
  for (let x = 0; x <= STAGE_W; x += 48) {
    const ry = 365 + Math.sin(x * 0.0028 + 1.4) * 58 + Math.cos(x * 0.007) * 24;
    bgLayer.lineTo(x, ry);
  }
  bgLayer.lineTo(STAGE_W, STAGE_H);
  bgLayer.closePath();
  bgLayer.fill({ color: state.biome === 'volcano' ? 0x5c1c16 : 0x1e3a5f, alpha: 0.35 });

  if (state.biome === 'volcano') {
    const vx = STAGE_W * 0.68;
    const baseY = 540;
    const peakY = 235;

    bgLayer.moveTo(vx - 390, baseY);
    bgLayer.lineTo(vx - 62, peakY);
    bgLayer.lineTo(vx - 18, peakY + 14);
    bgLayer.lineTo(vx + 22, peakY + 12);
    bgLayer.lineTo(vx + 64, peakY);
    bgLayer.lineTo(vx + 410, baseY);
    bgLayer.closePath();
    bgLayer.fill({ color: 0x24110f, alpha: 0.95 });

    bgLayer.circle(vx, peakY - 6, 46);
    bgLayer.fill({ color: 0xf97316, alpha: 0.38 });

    for (let i = 0; i < 7; i++) {
      const p = ((t * 0.22 + i / 7) % 1);
      const px = vx + Math.sin(t * 1.4 + i) * 18 + p * wind * 2.0;
      const py = peakY - 10 - p * 175;
      bgLayer.circle(px, py, 16 + p * 36);
      bgLayer.fill({ color: 0x292524, alpha: 0.35 * (1 - p) });
    }
  }

  bgLayer.moveTo(0, STAGE_H);
  for (let x = 0; x <= STAGE_W; x += 32) {
    const ry = 485 + Math.sin(x * 0.006 + 2.2) * 55 + Math.sin(x * 0.016) * 22;
    bgLayer.lineTo(x, ry);
  }
  bgLayer.lineTo(STAGE_W, STAGE_H);
  bgLayer.closePath();
  bgLayer.fill({ color: state.biome === 'volcano' ? 0x29100e : 0x0f2240, alpha: 0.52 });

  (state.clouds || []).forEach(c => {
    const sc = c.scale || 1;
    bgLayer.circle(c.x - 22 * sc, c.y, 17 * sc);
    bgLayer.circle(c.x - 4 * sc, c.y - 6 * sc, 22 * sc);
    bgLayer.circle(c.x + 16 * sc, c.y - 3 * sc, 19 * sc);
    bgLayer.circle(c.x + 30 * sc, c.y + 1 * sc, 14 * sc);
    bgLayer.fill({
      color: state.biome === 'volcano' ? 0x78716c : 0xf8fafc,
      alpha: 0.36
    });
  });

  app.render();
  return true;
}

/* ==================== SHARED HELPERS & 2D FOREGROUND ==================== */
function shadeHex(hex, amt) {
  let c = (hex || '#16a34a').replace('#', '');
  if (c.length === 3) c = c.split('').map(x => x + x).join('');
  const num = parseInt(c, 16);
  if (Number.isNaN(num)) return hex;
  const r = Math.max(0, Math.min(255, (num >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (num & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}

function makeArmorGradient(ctx, color, skinId, topY, botY) {
  const g = ctx.createLinearGradient(0, topY, 0, botY);
  if (skinId === 'gold') {
    g.addColorStop(0, '#fef9c3');
    g.addColorStop(0.35, '#facc15');
    g.addColorStop(0.75, '#ca8a04');
    g.addColorStop(1, '#713f12');
  } else if (skinId === 'neon') {
    g.addColorStop(0, '#334155');
    g.addColorStop(0.5, '#0f172a');
    g.addColorStop(1, '#020617');
  } else {
    g.addColorStop(0, shadeHex(color, 72));
    g.addColorStop(0.4, color);
    g.addColorStop(1, shadeHex(color, -75));
  }
  return g;
}

export function drawTankPreview(ctx, x, y, color = '#16a34a', chassisId = 'm26', angleDeg = 45, scale = 1, skinId = 'standard', recoil = 0, bounceY = 0, treadPhase = 0) {
  if (!ctx) return;
  ctx.save();
  ctx.translate(x, y - bounceY);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 4.5, 27, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  const pivotY = (chassisId === 'goliath' || chassisId === 'mammoth' || chassisId === 'inferno') ? -16.5 : -14;
  ctx.translate(0, pivotY);
  ctx.rotate((-angleDeg * Math.PI) / 180);
  const bOff = -recoil * 6;

  const drawGun = (yShift, len, thick, tipCol) => {
    const bg = ctx.createLinearGradient(0, yShift - thick / 2, 0, yShift + thick / 2);
    bg.addColorStop(0, '#e2e8f0');
    bg.addColorStop(0.4, '#334155');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bOff, yShift - thick / 2, len, thick, 2.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = shadeHex(color, -25);
    ctx.fillRect(bOff, yShift - thick / 2 - 1.3, 6.5, thick + 2.6);

    ctx.fillStyle = skinId === 'neon' ? '#22d3ee' : skinId === 'gold' ? '#fef08a' : tipCol;
    ctx.beginPath();
    ctx.roundRect(bOff + len - 6, yShift - thick / 2 - 1.4, 6.5, thick + 2.8, 1.8);
    ctx.fill();
    ctx.stroke();
  };

  if (chassisId === 'crusher') {
    drawGun(-3.2, 24, 5.2, shadeHex(color, 35));
    drawGun(3.2, 24, 5.2, shadeHex(color, 35));
  } else if (chassisId === 'spectre') {
    drawGun(-2.6, 32, 3.6, '#38bdf8');
    drawGun(2.6, 32, 3.6, '#38bdf8');
  } else if (chassisId === 'longbow') {
    drawGun(0, 33, 5.4, '#facc15');
  } else if (chassisId === 'mammoth' || chassisId === 'inferno') {
    drawGun(0, 26, 8.2, '#f97316');
  } else if (chassisId === 'viper') {
    drawGun(0, 20, 4.8, '#4ade80');
  } else {
    drawGun(0, 24, 6, shadeHex(color, 30));
  }
  ctx.restore();

  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.7;
  ctx.fillStyle = makeArmorGradient(ctx, color, skinId, -21, -4);
  ctx.beginPath();
  ctx.moveTo(-20, -4);
  ctx.lineTo(-16, -12);
  ctx.lineTo(16, -12);
  ctx.lineTo(20, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, -14, 10, 6, 0, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  const trGrad = ctx.createLinearGradient(0, -4.5, 0, 4.5);
  trGrad.addColorStop(0, '#475569');
  trGrad.addColorStop(0.5, '#1e293b');
  trGrad.addColorStop(1, '#020617');
  ctx.fillStyle = trGrad;
  ctx.beginPath();
  ctx.roundRect(-21, -4.2, 42, 8.8, 4.4);
  ctx.fill();
  ctx.stroke();

  const shift = ((treadPhase % 1 + 1) % 1) * 6;
  ctx.fillStyle = '#cbd5e1';
  for (let cx = -17 + shift; cx <= 17; cx += 6) {
    ctx.fillRect(cx - 1, -4.8, 2.2, 1.5);
  }

  ctx.restore();
}

export function drawMiniIcon(canvas, color = '#ef4444', type = 'shell', itemId = '') {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width || 22;
  const h = canvas.height || 18;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function renderTitleBackground(now = performance.now()) {
  const canvas = document.getElementById('title-bg-canvas');
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(300, canvas.clientWidth || window.innerWidth);
  const h = Math.max(200, canvas.clientHeight || window.innerHeight);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.scale(dpr, dpr);
  const t = now * 0.001;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b1830');
  sky.addColorStop(0.52, '#2d5682');
  sky.addColorStop(0.82, '#d98a4e');
  sky.addColorStop(1, '#1d2b1a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#152214';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 24; x += 24) {
    ctx.lineTo(x, h * 0.85 + Math.cos(x * 0.005 + t * 0.2) * 16);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function renderBattlefieldScene(canvas, state) {
  if (!canvas || !state) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cw = canvas.width || STAGE_W;
  const ch = canvas.height || STAGE_H;
  const scaleX = cw / STAGE_W;
  const scaleY = ch / STAGE_H;
  const t = performance.now() * 0.001;

  const pixiDrawn = renderPixiBackdrop(canvas, state, t);

  ctx.save();
  if (pixiDrawn) {
    ctx.clearRect(0, 0, cw, ch);
  }
  ctx.scale(scaleX, scaleY);

  if (!pixiDrawn) {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }

  const terrain = state.terrain;
  const maxTx = terrain ? terrain.length - 1 : -1;
  if (terrain && maxTx > 0) {
    ctx.fillStyle = state.biome === 'volcano' ? '#292524' : '#365314';
    ctx.beginPath();
    ctx.moveTo(0, STAGE_H);
    for (let x = 0; x <= maxTx; x += 2) ctx.lineTo(x, terrain[x]);
    ctx.lineTo(STAGE_W, STAGE_H);
    ctx.closePath();
    ctx.fill();
  }

  (state.players || []).forEach(p => {
    if (p.hp <= 0) return;
    drawTankPreview(ctx, p.x, p.y, p.color, p.chassis, p.angle, p.scale || 1, p.skin || 'standard', p.recoil || 0, p.bounceY || 0, p.treadPhase || 0);
  });

  (state.projectiles || []).forEach(proj => {
    ctx.fillStyle = proj.weap?.color || '#f97316';
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  (state.explosions || []).forEach(ex => {
    const p = Math.min(1, ex.t / (ex.dur || 0.4));
    const r = Math.max(4, ex.maxR * Math.sin(p * Math.PI));
    ctx.fillStyle = 'rgba(251, 146, 60, 0.7)';
    ctx.beginPath();
    ctx.arc(ex.x, ex.y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}
```[cite: 1, 2, 3]

Save both files, hard-refresh (`Ctrl + Shift + R` or `Cmd + Shift + R`), and test a Volcano match—let me know when you're ready for PixiJS Step 2!
