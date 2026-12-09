// js/renderer.js — Step 1A: PixiJS v8 all-biome backdrop, erupting volcano lava, layered clouds & full renderer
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
  click() {
    this.tone(540, 'triangle', 0.05, 0.06, 760);
  },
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

/* ==================== PIXIJS v8 ALL-BIOME BACKDROP LAYER ==================== */
const pixiBackdrop = {
  app: null,
  ready: false,
  initializing: false,
  gfx: null
};

async function ensurePixiBackdrop(wrapEl) {
  if (pixiBackdrop.ready && pixiBackdrop.app) return pixiBackdrop.app;
  if (pixiBackdrop.initializing || !window.PIXI || !wrapEl) return null;

  pixiBackdrop.initializing = true;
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

    const gfx = new window.PIXI.Graphics();
    app.stage.addChild(gfx);

    pixiBackdrop.app = app;
    pixiBackdrop.gfx = gfx;
    pixiBackdrop.ready = true;
    return app;
  } catch (err) {
    console.warn('PixiJS backdrop fallback to 2D canvas:', err);
    return null;
  } finally {
    pixiBackdrop.initializing = false;
  }
}

function drawLayeredCloudPixi(gfx, c, t, biome, weather) {
  const sc = c.scale || 1;
  const cx = c.x;
  const cy = c.y + Math.sin(t * 1.1 + cx * 0.01) * 2.5;
  const isStormy = weather === 'rain';
  const isVolcano = biome === 'volcano';
  const isArctic = biome === 'arctic';
  const isWarm = biome === 'desert' || biome === 'canyon';

  const shadowCol = isStormy ? 0x1e293b : isVolcano ? 0x291514 : isArctic ? 0x1e3a5f : isWarm ? 0x78350f : 0x475569;
  const bodyCol = isStormy ? 0x475569 : isVolcano ? 0x78554b : isArctic ? 0xdbeafe : isWarm ? 0xfde68a : 0xe2e8f0;
  const crownCol = isStormy ? 0x94a3b8 : isVolcano ? 0xfdba74 : isArctic ? 0xffffff : isWarm ? 0xfffbeb : 0xffffff;

  gfx.circle(cx - 25 * sc, cy + 5 * sc, 18 * sc);
  gfx.circle(cx - 5 * sc, cy + 3 * sc, 24 * sc);
  gfx.circle(cx + 17 * sc, cy + 4 * sc, 21 * sc);
  gfx.circle(cx + 33 * sc, cy + 6 * sc, 14 * sc);
  gfx.fill({ color: shadowCol, alpha: isStormy ? 0.58 : 0.36 });

  gfx.circle(cx - 26 * sc, cy, 17 * sc);
  gfx.circle(cx - 5 * sc, cy - 6 * sc, 23 * sc);
  gfx.circle(cx + 16 * sc, cy - 3 * sc, 20 * sc);
  gfx.circle(cx + 32 * sc, cy + 1 * sc, 13.5 * sc);
  gfx.fill({ color: bodyCol, alpha: isStormy ? 0.62 : 0.54 });

  gfx.circle(cx - 18 * sc, cy - 5 * sc, 12 * sc);
  gfx.circle(cx - 2 * sc, cy - 11 * sc, 16 * sc);
  gfx.circle(cx + 14 * sc, cy - 8 * sc, 13 * sc);
  gfx.fill({ color: crownCol, alpha: isStormy ? 0.18 : 0.4 });
}

function renderVolcanoEruptionPixi(gfx, t, wind) {
  const vx = STAGE_W * 0.68;
  const baseY = 540;
  const peakY = 232;

  gfx.moveTo(vx - 410, baseY);
  gfx.lineTo(vx - 190, 395);
  gfx.lineTo(vx - 66, peakY);
  gfx.lineTo(vx - 24, peakY + 14);
  gfx.lineTo(vx + 24, peakY + 14);
  gfx.lineTo(vx + 66, peakY);
  gfx.lineTo(vx + 210, 405);
  gfx.lineTo(vx + 430, baseY);
  gfx.closePath();
  gfx.fill({ color: 0x1c0d0c, alpha: 0.96 });

  gfx.moveTo(vx - 395, baseY);
  gfx.lineTo(vx - 66, peakY);
  gfx.stroke({ color: 0xf97316, width: 2.5, alpha: 0.42 });

  const pulse = 0.85 + 0.15 * Math.sin(t * 6.5);
  gfx.ellipse(vx, peakY + 6, 46 * pulse, 12, 0, 0, Math.PI * 2);
  gfx.fill({ color: 0xdc2626, alpha: 0.9 });
  gfx.ellipse(vx, peakY + 5, 30 * pulse, 7.5, 0, 0, Math.PI * 2);
  gfx.fill({ color: 0xf97316, alpha: 0.95 });
  gfx.ellipse(vx, peakY + 4, 15 * pulse, 4, 0, 0, Math.PI * 2);
  gfx.fill({ color: 0xfef08a, alpha: 0.95 });

  const leftFlow = (t * 28) % 24;
  gfx.moveTo(vx - 18, peakY + 8);
  gfx.bezierCurveTo(
    vx - 58, peakY + 68 + leftFlow * 0.4,
    vx - 95, peakY + 132,
    vx - 148, peakY + 215
  );
  gfx.stroke({ color: 0xea580c, width: 7, alpha: 0.82 });

  gfx.moveTo(vx - 18, peakY + 8);
  gfx.bezierCurveTo(
    vx - 58, peakY + 68 + leftFlow * 0.4,
    vx - 95, peakY + 132,
    vx - 148, peakY + 215
  );
  gfx.stroke({ color: 0xfde047, width: 2.5, alpha: 0.88 });

  const rightFlow = (t * 24) % 24;
  gfx.moveTo(vx + 20, peakY + 8);
  gfx.bezierCurveTo(
    vx + 62, peakY + 75 + rightFlow * 0.4,
    vx + 105, peakY + 145,
    vx + 168, peakY + 235
  );
  gfx.stroke({ color: 0xea580c, width: 6.5, alpha: 0.78 });

  gfx.moveTo(vx + 20, peakY + 8);
  gfx.bezierCurveTo(
    vx + 62, peakY + 75 + rightFlow * 0.4,
    vx + 105, peakY + 145,
    vx + 168, peakY + 235
  );
  gfx.stroke({ color: 0xfef08a, width: 2.2, alpha: 0.85 });

  for (let b = 0; b < 9; b++) {
    const phase = ((t * 0.65 + b * 0.13) % 1);
    const spread = ((b - 4) * 34) + Math.sin(b * 2.1) * 16;
    const arcX = vx + spread * phase + wind * phase * 0.8;
    const arcY = (peakY + 2) - Math.sin(phase * Math.PI) * (95 + (b % 3) * 34) + phase * 55;
    const r = Math.max(2, (5.5 - phase * 2.5) * (b % 2 === 0 ? 1.15 : 0.85));

    gfx.circle(arcX, arcY, r + 4);
    gfx.fill({ color: 0xf97316, alpha: 0.35 * (1 - phase * 0.7) });
    gfx.circle(arcX, arcY, r);
    gfx.fill({ color: phase < 0.45 ? 0xfef08a : 0xfb923c, alpha: 1 - phase * 0.5 });
  }

  for (let i = 0; i < 8; i++) {
    const p = ((t * 0.2 + i / 8) % 1);
    const px = vx + Math.sin(t * 1.5 + i * 1.3) * 22 + p * wind * 2.2;
    const py = peakY - 12 - p * 180;
    const rad = 18 + p * 44;
    gfx.circle(px, py, rad);
    gfx.fill({ color: i % 2 === 0 ? 0x292524 : 0x44403c, alpha: 0.38 * (1 - p) });
  }
}

function renderBiomeBackdropDetailsPixi(gfx, biome, t, wind) {
  if (biome === 'volcano') {
    renderVolcanoEruptionPixi(gfx, t, wind);
    return;
  }

  if (biome === 'mountains') {
    // Snow-capped alpine peaks in background
    const peaks = [
      { cx: STAGE_W * 0.24, base: 520, top: 245, halfW: 230, col: 0x1e3a5f },
      { cx: STAGE_W * 0.62, base: 520, top: 215, halfW: 270, col: 0x172554 }
    ];
    peaks.forEach(pk => {
      gfx.moveTo(pk.cx - pk.halfW, pk.base);
      gfx.lineTo(pk.cx, pk.top);
      gfx.lineTo(pk.cx + pk.halfW, pk.base);
      gfx.closePath();
      gfx.fill({ color: pk.col, alpha: 0.48 });

      const capH = 54;
      const capW = pk.halfW * (capH / (pk.base - pk.top));
      gfx.moveTo(pk.cx - capW, pk.top + capH);
      gfx.lineTo(pk.cx, pk.top);
      gfx.lineTo(pk.cx + capW, pk.top + capH);
      gfx.lineTo(pk.cx + capW * 0.45, pk.top + capH - 8);
      gfx.lineTo(pk.cx, pk.top + capH + 5);
      gfx.lineTo(pk.cx - capW * 0.45, pk.top + capH - 8);
      gfx.closePath();
      gfx.fill({ color: 0xf8fafc, alpha: 0.52 });
    });
  } else if (biome === 'desert') {
    // Distant mesas & sun-baked dunes
    gfx.moveTo(0, STAGE_H);
    for (let x = 0; x <= STAGE_W; x += 40) {
      const dy = 435 + Math.sin(x * 0.0032 + 0.7) * 34;
      gfx.lineTo(x, dy);
    }
    gfx.lineTo(STAGE_W, STAGE_H);
    gfx.closePath();
    gfx.fill({ color: 0xb45309, alpha: 0.34 });

    gfx.roundRect(STAGE_W * 0.66, 330, 175, 110, 8);
    gfx.fill({ color: 0x92400e, alpha: 0.42 });
  } else if (biome === 'canyon') {
    // Stepped canyon cliffs & arches
    for (let s = 0; s < 4; s++) {
      const sx = STAGE_W * (0.16 + s * 0.22);
      const sy = 310 + (s % 2) * 35;
      gfx.roundRect(sx, sy, 145, 210, 6);
      gfx.fill({ color: s % 2 === 0 ? 0x9a3412 : 0x7c2d12, alpha: 0.36 });
    }
  } else if (biome === 'arctic') {
    // Glacial spires & ice ridges
    const iceSpikes = [
      { cx: STAGE_W * 0.22, top: 270, w: 120 },
      { cx: STAGE_W * 0.48, top: 245, w: 150 },
      { cx: STAGE_W * 0.78, top: 280, w: 135 }
    ];
    iceSpikes.forEach(sp => {
      gfx.moveTo(sp.cx - sp.w, 510);
      gfx.lineTo(sp.cx - sp.w * 0.25, sp.top + 28);
      gfx.lineTo(sp.cx + sp.w * 0.12, sp.top);
      gfx.lineTo(sp.cx + sp.w, 510);
      gfx.closePath();
      gfx.fill({ color: 0xbae6fd, alpha: 0.28 });
    });
  } else if (biome === 'forest') {
    // Layered evergreen ridge silhouette
    gfx.moveTo(0, STAGE_H);
    for (let x = 0; x <= STAGE_W; x += 28) {
      const fy = 425 + Math.sin(x * 0.0055 + 1.1) * 36 + Math.sin(x * 0.035 + t * 0.4) * 5;
      gfx.lineTo(x, fy);
    }
    gfx.lineTo(STAGE_W, STAGE_H);
    gfx.closePath();
    gfx.fill({ color: 0x14532d, alpha: 0.34 });
  }
}

function renderPixiBackdropLayer(canvas, state, t, wind) {
  const wrap = canvas?.parentElement;
  if (!window.PIXI || !wrap) return false;
  if (!pixiBackdrop.ready) {
    ensurePixiBackdrop(wrap);
    return false;
  }

  const { app, gfx } = pixiBackdrop;
  if (!app || !gfx) return false;

  gfx.clear();

  const biome = state.biome || 'forest';
  const weather = state.weather || 'sun';

  const skyHex = biome === 'volcano'
    ? 0x3b090b
    : biome === 'arctic'
      ? 0x07294d
      : (biome === 'desert' || biome === 'canyon')
        ? 0x5c1d3d
        : weather === 'rain'
          ? 0x0f2544
          : 0x102f63;
  gfx.rect(0, 0, STAGE_W, STAGE_H);
  gfx.fill({ color: skyHex });

  if (typeof state.sunX === 'number') {
    const sunCol = biome === 'volcano' ? 0xfb923c : (biome === 'desert' || biome === 'canyon') ? 0xfbbf24 : 0xfde047;
    const dim = weather === 'rain' ? 0.5 : 1.0;
    gfx.circle(state.sunX, 115, 175);
    gfx.fill({ color: sunCol, alpha: 0.06 * dim });
    gfx.circle(state.sunX, 115, 115);
    gfx.fill({ color: sunCol, alpha: 0.11 * dim });
    gfx.circle(state.sunX, 115, 62);
    gfx.fill({ color: sunCol, alpha: 0.2 * dim });
    gfx.circle(state.sunX, 115, 28);
    gfx.fill({ color: 0xfffbeb, alpha: 0.55 * dim });
  }

  gfx.moveTo(0, STAGE_H);
  for (let x = 0; x <= STAGE_W; x += 48) {
    const ry = 365 + Math.sin(x * 0.0028 + 1.4) * 58 + Math.cos(x * 0.007) * 24;
    gfx.lineTo(x, ry);
  }
  gfx.lineTo(STAGE_W, STAGE_H);
  gfx.closePath();
  gfx.fill({ color: biome === 'volcano' ? 0x5c1c16 : 0x1e3a5f, alpha: 0.34 });

  renderBiomeBackdropDetailsPixi(gfx, biome, t, wind);

  gfx.moveTo(0, STAGE_H);
  for (let x = 0; x <= STAGE_W; x += 32) {
    const ry = 485 + Math.sin(x * 0.006 + 2.2) * 55 + Math.sin(x * 0.016) * 22;
    gfx.lineTo(x, ry);
  }
  gfx.lineTo(STAGE_W, STAGE_H);
  gfx.closePath();
  gfx.fill({ color: biome === 'volcano' ? 0x29100e : 0x0f2240, alpha: 0.5 });

  (state.clouds || []).forEach(c => {
    drawLayeredCloudPixi(gfx, c, t, biome, weather);
  });

  app.render();
  return true;
}

let grainPattern = null;
function getGrainPattern(ctx) {
  if (grainPattern) return grainPattern;
  try {
    const off = document.createElement('canvas');
    off.width = 64;
    off.height = 64;
    const octx = off.getContext('2d');
    const img = octx.createImageData(64, 64);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() > 0.5 ? 255 : 0;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 16;
    }
    octx.putImageData(img, 0, 0);
    grainPattern = ctx.createPattern(off, 'repeat');
  } catch {}
  return grainPattern;
}

let bloomCanvas = null;
function getBloomCanvas() {
  if (bloomCanvas) return bloomCanvas;
  try {
    bloomCanvas = document.createElement('canvas');
    bloomCanvas.width = 240;
    bloomCanvas.height = 135;
  } catch {}
  return bloomCanvas;
}

function renderBloomPass(targetCtx, state, t) {
  const bc = getBloomCanvas();
  if (!bc || !targetCtx || state.quality === 'low') return;
  const bctx = bc.getContext('2d');
  if (!bctx) return;

  const bw = bc.width;
  const bh = bc.height;
  const sx = bw / STAGE_W;
  const sy = bh / STAGE_H;

  bctx.save();
  bctx.clearRect(0, 0, bw, bh);
  bctx.scale(sx, sy);
  bctx.globalCompositeOperation = 'lighter';

  (state.projectiles || []).forEach(proj => {
    const g = bctx.createRadialGradient(proj.x, proj.y, 1, proj.x, proj.y, 34);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(0.45, proj.weap?.color || '#f97316');
    g.addColorStop(1, 'rgba(249, 115, 22, 0)');
    bctx.fillStyle = g;
    bctx.beginPath();
    bctx.arc(proj.x, proj.y, 34, 0, Math.PI * 2);
    bctx.fill();
  });

  (state.explosions || []).forEach(ex => {
    const p = Math.min(1, ex.t / (ex.dur || 0.4));
    const r = Math.max(8, ex.maxR * Math.sin(p * Math.PI) * 1.55);
    const g = bctx.createRadialGradient(ex.x, ex.y, 2, ex.x, ex.y, r);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
    g.addColorStop(0.45, ex.isDirt ? '#a3e635' : ex.isLaser ? '#22d3ee' : '#fde047');
    g.addColorStop(1, 'rgba(249, 115, 22, 0)');
    bctx.fillStyle = g;
    bctx.beginPath();
    bctx.arc(ex.x, ex.y, r, 0, Math.PI * 2);
    bctx.fill();
  });

  if (typeof state.hazardY === 'number' && state.hazardY < STAGE_H) {
    const lg = bctx.createLinearGradient(0, state.hazardY - 22, 0, state.hazardY + 30);
    lg.addColorStop(0, 'rgba(254, 240, 138, 0)');
    lg.addColorStop(0.5, 'rgba(251, 146, 60, 0.65)');
    lg.addColorStop(1, 'rgba(239, 68, 68, 0)');
    bctx.fillStyle = lg;
    bctx.fillRect(0, state.hazardY - 22, STAGE_W, 52);
  }

  bctx.restore();

  targetCtx.save();
  targetCtx.globalCompositeOperation = 'lighter';
  targetCtx.globalAlpha = 0.42 + Math.sin(t * 4) * 0.03;
  targetCtx.drawImage(bc, 0, 0, STAGE_W, STAGE_H);
  targetCtx.restore();
}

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

export function drawTankPreview(
  ctx,
  x,
  y,
  color = '#16a34a',
  chassisId = 'm26',
  angleDeg = 45,
  scale = 1,
  skinId = 'standard',
  recoil = 0,
  bounceY = 0,
  treadPhase = 0,
  env = {}
) {
  if (!ctx) return;
  ctx.save();
  ctx.translate(x, y - bounceY);
  ctx.scale(scale, scale);

  const snowLevel = Math.max(0, Math.min(1, env.snow || 0));
  const sandLevel = Math.max(0, Math.min(1, env.sand || 0));
  const hpRatio = typeof env.hpRatio === 'number' ? Math.max(0, Math.min(1, env.hpRatio)) : 1;
  const armorLevel = env.armorLevel || 0;
  const hasEngineUpgrade = Boolean(env.hasEngineUpgrade);
  const isActiveTurn = Boolean(env.isActive);
  const now = performance.now();
  const t = now * 0.001;

  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 4.5, 27, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (hasEngineUpgrade || chassisId === 'viper' || chassisId === 'valkyrie') {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-24, -12, 5, 7, 1.5);
    ctx.fill();
    ctx.stroke();
    const flamePulse = isActiveTurn ? (0.75 + 0.25 * Math.sin(t * 24)) : 0.45;
    ctx.fillStyle = `rgba(56, 189, 248, ${flamePulse})`;
    ctx.fillRect(-26 - (isActiveTurn ? 2 : 0), -10.5, isActiveTurn ? 3.5 : 1.8, 4);
  }

  const idleSway = isActiveTurn && recoil === 0 ? Math.sin(t * 3.2) * 0.8 : 0;
  const effectiveAngle = angleDeg + idleSway;

  ctx.save();
  const pivotY = (chassisId === 'goliath' || chassisId === 'mammoth' || chassisId === 'inferno') ? -16.5 : -14;
  ctx.translate(0, pivotY);
  ctx.rotate((-effectiveAngle * Math.PI) / 180);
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
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(bOff + 4, -1, 25, 2);
  } else if (chassisId === 'longbow') {
    drawGun(0, 33, 5.4, '#facc15');
  } else if (chassisId === 'mammoth' || chassisId === 'inferno') {
    drawGun(0, 26, 8.2, '#f97316');
  } else if (chassisId === 'viper') {
    drawGun(0, 20, 4.8, '#4ade80');
  } else {
    drawGun(0, 24, 6, shadeHex(color, 30));
  }

  if (recoil > 0.72) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fLen = chassisId === 'spectre' ? 32 : 24;
    const fg = ctx.createRadialGradient(fLen, 0, 2, fLen + 10, 0, 22);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.4, chassisId === 'spectre' ? '#38bdf8' : '#fde047');
    fg.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fLen + 6, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.7;

  if (chassisId === 'spectre') {
    ctx.fillStyle = makeArmorGradient(ctx, color, skinId, -22, -4);
    ctx.beginPath();
    ctx.moveTo(-22, -4);
    ctx.lineTo(-10, -16);
    ctx.lineTo(12, -16);
    ctx.lineTo(23, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-11, -15);
    ctx.lineTo(-5, -23);
    ctx.lineTo(8, -23);
    ctx.lineTo(12, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-1, -10, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (chassisId === 'inferno') {
    ctx.fillStyle = makeArmorGradient(ctx, color, skinId, -23, -4);
    ctx.beginPath();
    ctx.moveTo(-22, -4);
    ctx.lineTo(-19, -14);
    ctx.lineTo(18, -14);
    ctx.lineTo(24, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(-12, -23, 23, 10, [5, 5, 2, 2]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(22, -11); ctx.lineTo(28, -13); ctx.lineTo(23, -7);
    ctx.moveTo(23, -6); ctx.lineTo(29, -6); ctx.lineTo(23, -3);
    ctx.moveTo(-8, -23); ctx.lineTo(-6, -28); ctx.lineTo(-3, -23);
    ctx.moveTo(0, -23); ctx.lineTo(2, -28); ctx.lineTo(5, -23);
    ctx.fill();
  } else if (chassisId === 'mammoth') {
    ctx.fillStyle = makeArmorGradient(ctx, color, skinId, -25, -4);
    ctx.beginPath();
    ctx.roundRect(-22, -13, 44, 9.5, 3);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(-14, -25, 26, 12.5, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-10, -22, 8, 6);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-6, -19, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (chassisId === 'goliath') {
    ctx.fillStyle = makeArmorGradient(ctx, color, skinId, -23, -4);
    ctx.beginPath();
    ctx.roundRect(-23, -13.5, 45, 10, [3, 6, 2, 2]);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(-13, -23, 25, 10, [6, 6, 2, 2]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(21, -12);
    ctx.quadraticCurveTo(27, -7, 22, -2);
    ctx.lineTo(19, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (chassisId === 'viper') {
    ctx.fillStyle = makeArmorGradient(ctx, color, skinId, -18, -4);
    ctx.beginPath();
    ctx.moveTo(-20, -4);
    ctx.lineTo(-16, -11);
    ctx.lineTo(17, -11);
    ctx.lineTo(21, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, -13, 9, 5, 0, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = shadeHex(color, 55);
    ctx.beginPath();
    ctx.moveTo(-18, -11);
    ctx.lineTo(-23, -17);
    ctx.lineTo(-15, -17);
    ctx.lineTo(-13, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    const hullW = chassisId === 'crusher' ? 43 : 39;
    ctx.fillStyle = makeArmorGradient(ctx, color, skinId, -21, -4);
    ctx.beginPath();
    ctx.moveTo(-hullW * 0.5, -4);
    ctx.lineTo(-hullW * 0.42, -12);
    ctx.lineTo(hullW * 0.42, -12);
    ctx.lineTo(hullW * 0.5, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-11, -12);
    ctx.quadraticCurveTo(-9, -21, 0, -21);
    ctx.quadraticCurveTo(9, -21, 11, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = shadeHex(color, 75);
    ctx.beginPath();
    ctx.roundRect(-4.5, -23.2, 9, 2.8, 1.4);
    ctx.fill();
  }

  if (armorLevel > 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-14, -10.5, 28, 4.5, 1.5);
    ctx.fill();
    ctx.stroke();
    if (armorLevel >= 2) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-10, -9.5, 4, 2.5);
      ctx.fillRect(6, -9.5, 4, 2.5);
    }
  }

  if (hpRatio < 0.65) {
    const dmgIntensity = Math.min(1, (0.65 - hpRatio) / 0.55);
    ctx.save();
    ctx.strokeStyle = `rgba(15, 23, 42, ${0.5 + dmgIntensity * 0.48})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-11, -11.5);
    ctx.lineTo(-6, -7.5);
    ctx.lineTo(-9, -4.5);
    if (hpRatio < 0.35) {
      ctx.moveTo(8, -11.5);
      ctx.lineTo(5, -7.5);
      ctx.lineTo(10, -5);
    }
    ctx.stroke();

    if (hpRatio < 0.22) {
      ctx.globalCompositeOperation = 'lighter';
      const flick = 0.7 + 0.3 * Math.sin(t * 19);
      ctx.fillStyle = `rgba(249, 115, 22, ${flick})`;
      ctx.beginPath();
      ctx.moveTo(-6, -11);
      ctx.lineTo(-2, -19 - Math.sin(t * 15) * 3);
      ctx.lineTo(3, -11);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  if (skinId === 'camo') {
    ctx.fillStyle = 'rgba(18, 38, 12, 0.52)';
    ctx.beginPath();
    ctx.ellipse(-7, -8, 5.5, 2.5, 0.2, 0, Math.PI * 2);
    ctx.ellipse(6, -7.5, 6.5, 2.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (skinId === 'neon') {
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-15, -8);
    ctx.lineTo(15, -8);
    ctx.stroke();
  }

  if (snowLevel > 0.05) {
    ctx.fillStyle = `rgba(248, 250, 252, ${0.45 + snowLevel * 0.5})`;
    ctx.fillRect(-16, -12.5, 32, 2.3);
  } else if (sandLevel > 0.05) {
    ctx.fillStyle = `rgba(253, 224, 71, ${0.25 + sandLevel * 0.35})`;
    ctx.fillRect(-16, -6.4, 32, 2.2);
  }

  if (chassisId === 'valkyrie') {
    const hoverPulse = 0.7 + 0.3 * Math.sin(now * 0.01);
    const glow = ctx.createLinearGradient(0, -4, 0, 8);
    glow.addColorStop(0, `rgba(56, 189, 248, ${hoverPulse})`);
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-19, -2, 38, 10);

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-21, -4.5, 42, 5.5, 3);
    ctx.fill();
    ctx.stroke();
  } else {
    const isHeavy = chassisId === 'goliath' || chassisId === 'mammoth' || chassisId === 'inferno' || chassisId === 'crusher';
    const trW = isHeavy ? 46 : chassisId === 'viper' ? 38 : 42;
    const trGrad = ctx.createLinearGradient(0, -4.5, 0, 4.5);
    trGrad.addColorStop(0, '#475569');
    trGrad.addColorStop(0.5, '#1e293b');
    trGrad.addColorStop(1, '#020617');
    ctx.fillStyle = trGrad;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.roundRect(-trW / 2, -4.2, trW, 8.8, 4.4);
    ctx.fill();
    ctx.stroke();

    const wheelCount = isHeavy ? 6 : 5;
    const span = trW - 12;
    const wheelSpin = treadPhase * Math.PI * 2;
    for (let i = 0; i < wheelCount; i++) {
      const wx = -span / 2 + (span / (wheelCount - 1)) * i;
      ctx.fillStyle = chassisId === 'spectre' ? '#38bdf8' : '#94a3b8';
      ctx.beginPath();
      ctx.arc(wx, 0.2, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(wx - Math.cos(wheelSpin) * 1.8, 0.2 - Math.sin(wheelSpin) * 1.8);
      ctx.lineTo(wx + Math.cos(wheelSpin) * 1.8, 0.2 + Math.sin(wheelSpin) * 1.8);
      ctx.stroke();
    }

    const shift = ((treadPhase % 1 + 1) % 1) * 6;
    ctx.fillStyle = '#cbd5e1';
    for (let cx = -trW / 2 + 4 + shift; cx <= trW / 2 - 4; cx += 6) {
      ctx.fillRect(cx - 1, -4.8, 2.2, 1.5);
    }
  }

  ctx.restore();
}

function drawTankWreck(ctx, p, t) {
  if (!ctx || !p) return;
  const sc = p.scale || 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.slopeRad || 0);
  ctx.scale(sc, sc);

  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-19, -10, 38, 7.5, [3, 3, 1, 1]);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.roundRect(-20, -3.5, 40, 6.5, 3);
  ctx.fill();

  ctx.save();
  ctx.translate(-8, -11);
  ctx.rotate(-0.35);
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(-8, -5, 16, 6, 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const glow = 0.4 + 0.35 * Math.sin(t * 8 + p.idx);
  ctx.fillStyle = `rgba(249, 115, 22, ${glow})`;
  ctx.beginPath();
  ctx.arc(3, -10, 3.2, 0, Math.PI * 2);
  ctx.fill();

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

  if (type === 'shield' || itemId.startsWith('shield')) {
    const sg = ctx.createRadialGradient(-2, -2, 1, 0, 0, 7.5);
    sg.addColorStop(0, '#ffffff');
    sg.addColorStop(0.5, color);
    sg.addColorStop(1, 'rgba(15, 23, 42, 0.85)');
    ctx.fillStyle = sg;
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (itemId === 'parachute') {
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, -1.5, 6.8, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-6, -1.5); ctx.lineTo(0, 5.5);
    ctx.moveTo(6, -1.5); ctx.lineTo(0, 5.5);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-2.2, 4.5, 4.4, 3.2);
  } else if (itemId === 'repair') {
    ctx.rotate(-0.6);
    ctx.fillStyle = '#34d399';
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 1;
    ctx.fillRect(-5.5, -1.8, 11, 3.6);
    ctx.beginPath();
    ctx.arc(-6, 0, 3.3, 0, Math.PI * 2);
    ctx.arc(6, 0, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-8.5, -1.2, 3, 2.4);
  } else if (itemId === 'fuel') {
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#ecfdf5';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-5.2, -6.2, 10.4, 12.4, 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.8, -2.5); ctx.lineTo(2.8, 3);
    ctx.moveTo(2.8, -2.5); ctx.lineTo(-2.8, 3);
    ctx.stroke();
  } else if (itemId === 'teleport') {
    ctx.strokeStyle = '#d8b4fe';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 1.65);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, Math.PI * 0.4, Math.PI * 2);
    ctx.stroke();
  } else if (itemId.startsWith('upg_')) {
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(6.2, -0.5);
    ctx.lineTo(2.6, -0.5);
    ctx.lineTo(2.6, 6.8);
    ctx.lineTo(-2.6, 6.8);
    ctx.lineTo(-2.6, -0.5);
    ctx.lineTo(-6.2, -0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (type === 'nuke') {
    ctx.rotate(-0.5);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.6, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(2.8, 0, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'laser') {
    ctx.rotate(-0.45);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-7.5, 0); ctx.lineTo(7.5, 0);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-7.5, 0); ctx.lineTo(7.5, 0);
    ctx.stroke();
  } else if (type === 'bunker') {
    ctx.rotate(-0.45);
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-7, -3.2, 10, 6.4);
    ctx.strokeRect(-7, -3.2, 10, 6.4);
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(3, -3.6);
    ctx.lineTo(8.5, 0);
    ctx.lineTo(3, 3.6);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'shower' || type === 'napalm' || type === 'volcano') {
    const coords = [[-4, -2.5], [0, -4.5], [4, -2], [-2, 3], [2.5, 3.5]];
    coords.forEach(([ox, oy], idx) => {
      ctx.fillStyle = idx === 1 ? '#fef08a' : (type === 'shower' ? '#38bdf8' : '#fb923c');
      ctx.beginPath();
      ctx.arc(ox, oy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (type === 'dirt' || type === 'bounce') {
    const bg = ctx.createRadialGradient(-2, -2, 1, 0, 0, 6.8);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.45, type === 'dirt' ? '#a3e635' : '#c084fc');
    bg.addColorStop(1, '#090d16');
    ctx.fillStyle = bg;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (type === 'airstrike') {
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(7.5, 0);
    ctx.lineTo(-4.5, -5.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4.5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.rotate(-0.45);
    ctx.fillStyle = color === '#334155' ? '#94a3b8' : color;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-6.5, -2.8, 12.5, 5.6, [2, 4, 4, 2]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-6.5, -2.5); ctx.lineTo(-8.5, -5); ctx.lineTo(-4.5, -2.5);
    ctx.moveTo(-6.5, 2.5); ctx.lineTo(-8.5, 5); ctx.lineTo(-4.5, 2.5);
    ctx.fill();
  }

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

  const sunX = w * 0.72;
  const sunY = h * 0.56;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, Math.max(w, h) * 0.36);
  sunGlow.addColorStop(0, 'rgba(255, 236, 179, 0.9)');
  sunGlow.addColorStop(0.35, 'rgba(255, 168, 88, 0.28)');
  sunGlow.addColorStop(1, 'rgba(255, 168, 88, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255, 245, 230, 0.14)';
  for (let i = 0; i < 6; i++) {
    const cx = (((i * 310 + t * (10 + i * 2.5)) % (w + 260)) - 130);
    const cy = h * (0.12 + (i % 3) * 0.09);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 85 + (i % 2) * 30, 18 + (i % 3) * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#253549';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 40; x += 40) {
    const y = h * 0.64 + Math.sin(x * 0.0045 + 0.8) * 34 + Math.cos(x * 0.011) * 14;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#2e402a';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 32; x += 32) {
    const y = h * 0.75 + Math.sin(x * 0.0065 + 2.1) * 26 + Math.sin(x * 0.017) * 9;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#152214';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 24; x += 24) {
    const y = h * 0.85 + Math.cos(x * 0.005) * 16;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  const cycle = (t * 0.35) % 1;
  const arcX = w * (0.14 + cycle * 0.24);
  const arcY = h * 0.72 - Math.sin(cycle * Math.PI) * 75;
  ctx.fillStyle = 'rgba(255, 205, 105, 0.85)';
  ctx.beginPath();
  ctx.arc(arcX, arcY, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBiomeFoliage(ctx, biome, x, y, sc, wind = 0, t = 0) {
  const sway = Math.sin(t * 2.4 + x * 0.03) * Math.max(-6, Math.min(6, wind * 0.14));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);

  if (biome === 'desert' || biome === 'canyon') {
    ctx.fillStyle = '#15803d';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-3.5, -24, 7, 24, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-10, -17, 7, 3.5, 2);
    ctx.roundRect(-10, -22, 3.5, 8, 2);
    ctx.roundRect(3.5, -14, 7, 3.5, 2);
    ctx.roundRect(6.5, -19, 3.5, 8, 2);
    ctx.fill();
  } else if (biome === 'volcano') {
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(-2 + sway * 0.2, -22);
    ctx.lineTo(5, 0);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-2.5, -8, 5, 8);
    const leafCol = biome === 'arctic' ? '#0f766e' : '#166534';
    const rimCol = biome === 'arctic' ? '#f8fafc' : '#22c55e';
    for (let tier = 0; tier < 3; tier++) {
      const ty = -8 - tier * 8;
      const w = 14 - tier * 3;
      const tipX = sway * (0.4 + tier * 0.25);
      ctx.fillStyle = leafCol;
      ctx.beginPath();
      ctx.moveTo(-w, ty);
      ctx.lineTo(tipX, ty - 12);
      ctx.lineTo(w, ty);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = rimCol;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-w + 2, ty - 1);
      ctx.lineTo(tipX, ty - 12);
      ctx.lineTo(w - 2, ty - 1);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function renderBiomeAtmosphere(ctx, state, t, wind) {
  if (!ctx || !state || state.quality === 'low') return;

  if (state.biome === 'forest' || state.biome === 'mountains') {
    const fog = ctx.createLinearGradient(0, STAGE_H * 0.52, 0, STAGE_H);
    fog.addColorStop(0, 'rgba(187, 247, 208, 0)');
    fog.addColorStop(1, 'rgba(187, 247, 208, 0.14)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, STAGE_H * 0.52, STAGE_W, STAGE_H * 0.48);

    ctx.save();
    for (let i = 0; i < 16; i++) {
      const lx = (((i * 197 + t * (16 + wind * 0.7) + Math.sin(t * 2 + i) * 24) % STAGE_W) + STAGE_W) % STAGE_W;
      const ly = (i * 89 + t * 34) % (STAGE_H * 0.85);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(Math.sin(t * 3 + i) * 0.8);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(132, 204, 22, 0.65)' : 'rgba(234, 179, 8, 0.65)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if (state.biome === 'volcano') {
    ctx.save();
    const heat = ctx.createLinearGradient(0, STAGE_H * 0.55, 0, STAGE_H);
    heat.addColorStop(0, 'rgba(249, 115, 22, 0)');
    heat.addColorStop(1, 'rgba(249, 115, 22, 0.18)');
    ctx.fillStyle = heat;
    ctx.fillRect(0, STAGE_H * 0.55, STAGE_W, STAGE_H * 0.45);

    for (let i = 0; i < 20; i++) {
      const ex = (((i * 151 + Math.sin(t * 1.8 + i) * 32 + wind * 0.4) % STAGE_W) + STAGE_W) % STAGE_W;
      const ey = STAGE_H - ((t * 48 + i * 41) % (STAGE_H * 0.85));
      const isAsh = i % 3 === 0;
      ctx.fillStyle = isAsh ? 'rgba(68, 64, 60, 0.65)' : 'rgba(251, 146, 60, 0.85)';
      ctx.beginPath();
      ctx.arc(ex, ey, isAsh ? 2.8 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (state.biome === 'arctic') {
    const frost = ctx.createLinearGradient(0, STAGE_H * 0.55, 0, STAGE_H);
    frost.addColorStop(0, 'rgba(224, 242, 254, 0)');
    frost.addColorStop(1, 'rgba(224, 242, 254, 0.18)');
    ctx.fillStyle = frost;
    ctx.fillRect(0, STAGE_H * 0.55, STAGE_W, STAGE_H * 0.45);
  } else if (state.biome === 'desert' || state.biome === 'canyon') {
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const dx = (((i * 179 + t * (45 + wind * 1.6)) % STAGE_W) + STAGE_W) % STAGE_W;
      const dy = 240 + ((i * 73 + Math.cos(t * 2 + i) * 18) % (STAGE_H - 260));
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.beginPath();
      ctx.ellipse(dx, dy, 6, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function renderBattlefieldScene(canvas, state) {
  if (!canvas || !state) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cw = canvas.width || STAGE_W;
  const ch = canvas.height || STAGE_H;
  const scaleX = cw / STAGE_W;
  const scaleY = ch / STAGE_H;
  const now = performance.now();
  const t = now * 0.001;
  const wind = state.wind || 0;

  const pixiDrawn = renderPixiBackdropLayer(canvas, state, t, wind);

  ctx.save();
  if (pixiDrawn) {
    ctx.clearRect(0, 0, cw, ch);
  }
  ctx.scale(scaleX, scaleY);

  const zoom = state.camZoom || 1;
  if (Math.abs(zoom - 1) > 0.002) {
    ctx.translate(STAGE_W / 2, STAGE_H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-(state.camX || STAGE_W / 2), -(state.camY || STAGE_H / 2));
  }

  if (!pixiDrawn) {
    const sky = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    if (state.biome === 'volcano') {
      sky.addColorStop(0, '#140508');
      sky.addColorStop(0.45, '#7f1d1d');
      sky.addColorStop(0.84, '#ea580c');
      sky.addColorStop(1, '#fed7aa');
    } else if (state.biome === 'arctic') {
      sky.addColorStop(0, '#041024');
      sky.addColorStop(0.48, '#0369a1');
      sky.addColorStop(0.84, '#38bdf8');
      sky.addColorStop(1, '#e0f2fe');
    } else if (state.biome === 'desert' || state.biome === 'canyon') {
      sky.addColorStop(0, '#1e1b4b');
      sky.addColorStop(0.45, '#be185d');
      sky.addColorStop(0.78, '#f59e0b');
      sky.addColorStop(1, '#fef08a');
    } else {
      sky.addColorStop(0, '#0c244a');
      sky.addColorStop(0.5, '#1d4ed8');
      sky.addColorStop(0.84, '#60a5fa');
      sky.addColorStop(1, '#dbeafe');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }

  if (state.weather === 'rain' && state.quality !== 'low') {
    const boltCycle = t % 5.2;
    if (boltCycle < 0.22) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(186, 230, 253, ${0.26 * (1 - boltCycle / 0.22)})`;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      const bx = 280 + ((Math.floor(t / 5.2) * 430) % (STAGE_W - 560));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(bx, 20);
      ctx.lineTo(bx - 28, 125);
      ctx.lineTo(bx + 18, 195);
      ctx.lineTo(bx - 36, 310);
      ctx.lineTo(bx + 12, 390);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (state.biome === 'arctic') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const aur = ctx.createLinearGradient(0, 40, STAGE_W, 220);
    aur.addColorStop(0, 'rgba(52, 211, 153, 0)');
    aur.addColorStop(0.35, 'rgba(52, 211, 153, 0.24)');
    aur.addColorStop(0.7, 'rgba(168, 85, 247, 0.22)');
    aur.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = aur;
    ctx.beginPath();
    ctx.moveTo(0, 140);
    for (let x = 0; x <= STAGE_W; x += 60) {
      ctx.lineTo(x, 125 + Math.sin(x * 0.005 + t * 1.2) * 35);
    }
    ctx.lineTo(STAGE_W, 240);
    ctx.lineTo(0, 240);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (!pixiDrawn && typeof state.sunX === 'number') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sg = ctx.createRadialGradient(state.sunX, 115, 12, state.sunX, 115, 185);
    sg.addColorStop(0, 'rgba(255, 251, 214, 0.95)');
    sg.addColorStop(0.28, 'rgba(253, 224, 71, 0.35)');
    sg.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(state.sunX, 115, 185, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (!pixiDrawn) {
    ctx.fillStyle = state.biome === 'volcano' ? 'rgba(92, 28, 22, 0.26)' : 'rgba(255, 255, 255, 0.10)';
    ctx.beginPath();
    ctx.moveTo(0, STAGE_H);
    for (let x = 0; x <= STAGE_W; x += 48) {
      const ry = 365 + Math.sin(x * 0.0028 + 1.4) * 58 + Math.cos(x * 0.007) * 24;
      ctx.lineTo(x, ry);
    }
    ctx.lineTo(STAGE_W, STAGE_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = state.biome === 'volcano' ? 'rgba(68, 22, 18, 0.48)' : 'rgba(15, 38, 72, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, STAGE_H);
    for (let x = 0; x <= STAGE_W; x += 40) {
      const ry = 415 + Math.sin(x * 0.004 + 0.5) * 70 + Math.cos(x * 0.011) * 30;
      ctx.lineTo(x, ry);
    }
    ctx.lineTo(STAGE_W, STAGE_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = state.biome === 'volcano' ? 'rgba(41, 16, 14, 0.58)' : 'rgba(15, 34, 64, 0.48)';
    ctx.beginPath();
    ctx.moveTo(0, STAGE_H);
    for (let x = 0; x <= STAGE_W; x += 32) {
      const ry = 485 + Math.sin(x * 0.006 + 2.2) * 55 + Math.sin(x * 0.016) * 22;
      ctx.lineTo(x, ry);
    }
    ctx.lineTo(STAGE_W, STAGE_H);
    ctx.closePath();
    ctx.fill();
  }

  const depthMist = ctx.createLinearGradient(0, 390, 0, 560);
  depthMist.addColorStop(0, 'rgba(226, 232, 240, 0)');
  depthMist.addColorStop(1, state.biome === 'volcano' ? 'rgba(234, 88, 12, 0.14)' : 'rgba(186, 230, 253, 0.14)');
  ctx.fillStyle = depthMist;
  ctx.fillRect(0, 390, STAGE_W, 170);

  if (!pixiDrawn) {
    (state.clouds || []).forEach(c => {
      const sc = c.scale || 1;
      ctx.save();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.beginPath();
      ctx.arc(c.x - 24 * sc, c.y + 4 * sc, 20 * sc, 0, Math.PI * 2);
      ctx.arc(c.x, c.y + 2 * sc, 26 * sc, 0, Math.PI * 2);
      ctx.arc(c.x + 25 * sc, c.y + 4 * sc, 21 * sc, 0, Math.PI * 2);
      ctx.fill();

      const cg = ctx.createLinearGradient(0, c.y - 26 * sc, 0, c.y + 12 * sc);
      cg.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      cg.addColorStop(1, 'rgba(226, 232, 240, 0.25)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(c.x - 26 * sc, c.y, 18 * sc, 0, Math.PI * 2);
      ctx.arc(c.x - 6 * sc, c.y - 7 * sc, 24 * sc, 0, Math.PI * 2);
      ctx.arc(c.x + 16 * sc, c.y - 4 * sc, 21 * sc, 0, Math.PI * 2);
      ctx.arc(c.x + 32 * sc, c.y + 1 * sc, 15 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  if (Math.abs(wind) >= 4 && state.quality !== 'low') {
    ctx.save();
    const wDir = wind > 0 ? 1 : -1;
    const isDesert = state.biome === 'desert' || state.biome === 'canyon';
    ctx.strokeStyle = isDesert ? 'rgba(253, 224, 71, 0.28)' : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = isDesert ? 2.2 : 1.4;
    const streakCount = isDesert ? 16 : 9;
    for (let i = 0; i < streakCount; i++) {
      const sx = (((i * 230 + t * wind * 8.5) % (STAGE_W + 180)) + (STAGE_W + 180)) % (STAGE_W + 180) - 90;
      const sy = 150 + ((i * 97) % 420);
      const len = 35 + Math.abs(wind) * 0.9;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + len * 0.5 * wDir, sy - 4, sx + len * wDir, sy + 1);
      ctx.stroke();
    }
    if (isDesert && Math.abs(wind) >= 18) {
      const haze = ctx.createLinearGradient(0, STAGE_H * 0.45, 0, STAGE_H);
      haze.addColorStop(0, 'rgba(245, 158, 11, 0)');
      haze.addColorStop(1, 'rgba(217, 119, 6, 0.24)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, STAGE_H * 0.45, STAGE_W, STAGE_H * 0.55);
    }
    ctx.restore();
  }

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)';
  ctx.lineWidth = 1.8;
  (state.birds || []).forEach(b => {
    const wy = Math.sin(b.wing || 0) * 5;
    ctx.beginPath();
    ctx.moveTo(b.x - 6, b.y + wy);
    ctx.quadraticCurveTo(b.x - 2, b.y - 4, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 2, b.y - 4, b.x + 6, b.y + wy);
    ctx.stroke();
  });

  const terrain = state.terrain;
  const maxTx = terrain ? terrain.length - 1 : -1;
  if (terrain && maxTx > 0) {
    (state.trees || []).forEach(tr => {
      const tx = Math.max(0, Math.min(maxTx, Math.floor(tr.x)));
      const ty = terrain[tx];
      if (typeof ty === 'number') drawBiomeFoliage(ctx, state.biome, tx, ty + 2, tr.scale || 1, wind, t);
    });

    const tGrad = ctx.createLinearGradient(0, STAGE_H * 0.35, 0, STAGE_H);
    if (state.biome === 'desert' || state.biome === 'canyon') {
      tGrad.addColorStop(0, '#d97706');
      tGrad.addColorStop(0.24, '#92400e');
      tGrad.addColorStop(1, '#451a03');
    } else if (state.biome === 'volcano') {
      tGrad.addColorStop(0, '#57534e');
      tGrad.addColorStop(0.24, '#292524');
      tGrad.addColorStop(1, '#09090b');
    } else if (state.biome === 'arctic') {
      tGrad.addColorStop(0, '#f1f5f9');
      tGrad.addColorStop(0.22, '#64748b');
      tGrad.addColorStop(1, '#0f172a');
    } else {
      tGrad.addColorStop(0, '#4d7c0f');
      tGrad.addColorStop(0.18, '#6b4423');
      tGrad.addColorStop(1, '#261409');
    }

    ctx.fillStyle = tGrad;
    ctx.beginPath();
    ctx.moveTo(0, STAGE_H);
    for (let x = 0; x <= maxTx; x += 2) {
      ctx.lineTo(x, terrain[x]);
    }
    ctx.lineTo(STAGE_W, terrain[maxTx] ?? STAGE_H);
    ctx.lineTo(STAGE_W, STAGE_H);
    ctx.closePath();
    ctx.fill();

    const pat = getGrainPattern(ctx);
    if (pat) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, STAGE_H);
      for (let x = 0; x <= maxTx; x += 4) ctx.lineTo(x, terrain[x]);
      ctx.lineTo(STAGE_W, STAGE_H);
      ctx.closePath();
      ctx.fillStyle = pat;
      ctx.fill();
      ctx.restore();
    }

    [24, 58].forEach((offsetY, idx) => {
      ctx.fillStyle = idx === 0 ? 'rgba(2, 6, 23, 0.22)' : 'rgba(2, 6, 23, 0.32)';
      ctx.beginPath();
      ctx.moveTo(0, STAGE_H);
      for (let x = 0; x <= maxTx; x += 6) {
        ctx.lineTo(x, terrain[x] + offsetY);
      }
      ctx.lineTo(STAGE_W, STAGE_H);
      ctx.closePath();
      ctx.fill();
    });

    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    (state.fossils || []).forEach(fs => {
      const fxIdx = Math.min(maxTx, Math.max(0, Math.floor(fs.x)));
      const gy = terrain[fxIdx] || STAGE_H;
      if (fs.y > gy + 14) {
        ctx.beginPath();
        ctx.roundRect(fs.x - (fs.r || 6), fs.y - (fs.r || 6) * 0.7, (fs.r || 6) * 2, (fs.r || 6) * 1.4, 3);
        ctx.fill();
      }
    });

    if (state.weather === 'snow') {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.beginPath();
      for (let x = 0; x <= maxTx; x += 4) {
        const drift = 4.5 + Math.sin(x * 0.03 + t) * 1.5;
        if (x === 0) ctx.moveTo(x, terrain[x] - drift);
        else ctx.lineTo(x, terrain[x] - drift);
      }
      for (let x = maxTx; x >= 0; x -= 4) {
        ctx.lineTo(x, terrain[x] + 2);
      }
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = state.weather === 'snow' || state.biome === 'arctic'
      ? '#ffffff'
      : state.biome === 'desert' || state.biome === 'canyon'
        ? '#fde047'
        : state.biome === 'volcano'
          ? '#fb923c'
          : '#a3e635';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 0; x <= maxTx; x += 2) {
      if (x === 0) ctx.moveTo(x, terrain[x]);
      else ctx.lineTo(x, terrain[x]);
    }
    ctx.stroke();

    if ((state.biome === 'forest' || state.biome === 'mountains') && state.weather !== 'snow' && state.quality !== 'low') {
      ctx.save();
      ctx.strokeStyle = 'rgba(190, 242, 100, 0.55)';
      ctx.lineWidth = 1.3;
      const bladeSway = Math.sin(t * 3) * Math.max(-4, Math.min(4, wind * 0.09));
      for (let gx = 24; gx < maxTx - 24; gx += 36) {
        const gy = terrain[gx];
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - 2 + bladeSway, gy - 6);
        ctx.moveTo(gx + 4, gy);
        ctx.lineTo(gx + 6 + bladeSway, gy - 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    (state.craters || []).forEach(cr => {
      const start = Math.max(0, cr.x - cr.r);
      const end = Math.min(maxTx, cr.x + cr.r);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      for (let x = start; x <= end; x += 2) {
        if (x === start) ctx.moveTo(x, terrain[x] + 1);
        else ctx.lineTo(x, terrain[x] + 1);
      }
      ctx.stroke();

      const cIdx = Math.min(maxTx, Math.max(0, Math.floor(cr.x)));
      const cy = terrain[cIdx] || STAGE_H;
      if (cy < STAGE_H - 25) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cr.x - cr.r * 0.3, cy + 2);
        ctx.lineTo(cr.x - cr.r * 0.55, cy + 22);
        ctx.lineTo(cr.x - cr.r * 0.4, cy + 40);
        ctx.moveTo(cr.x + cr.r * 0.25, cy + 2);
        ctx.lineTo(cr.x + cr.r * 0.5, cy + 26);
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  renderBiomeAtmosphere(ctx, state, t, wind);

  const pulse = Math.sin(now * 0.006) * 3;
  (state.portals || []).forEach(pt => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = (pt.r || 24) + pulse * 0.5;
    const pg = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, r);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.45, pt.color || '#38bdf8');
    pg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  (state.bumpers || []).forEach(bm => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = (bm.r || 22) - pulse * 0.4;
    const bg = ctx.createRadialGradient(bm.x, bm.y, 2, bm.x, bm.y, r);
    bg.addColorStop(0, '#fef9c3');
    bg.addColorStop(0.55, 'rgba(250, 204, 21, 0.5)');
    bg.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bm.x, bm.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  (state.crates || []).forEach(cr => {
    ctx.save();
    if (!cr.landed) {
      const sway = Math.sin(t * 3 + cr.x) * 4;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cr.x - 15 + sway, cr.y - 36);
      ctx.lineTo(cr.x - 7, cr.y - 19);
      ctx.moveTo(cr.x + 15 + sway, cr.y - 36);
      ctx.lineTo(cr.x + 7, cr.y - 19);
      ctx.stroke();

      const cg = ctx.createLinearGradient(0, cr.y - 52, 0, cr.y - 36);
      cg.addColorStop(0, '#ffffff');
      cg.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cr.x + sway, cr.y - 36, 16, Math.PI, 0);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(cr.x, cr.y + 2, 13, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const boxGrad = ctx.createLinearGradient(0, cr.y - 20, 0, cr.y);
    boxGrad.addColorStop(0, '#f59e0b');
    boxGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = boxGrad;
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cr.x - 11, cr.y - 20, 22, 20, 3);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cr.x - 9, cr.y - 18);
    ctx.lineTo(cr.x + 9, cr.y - 2);
    ctx.stroke();

    const blink = 0.5 + 0.5 * Math.sin(t * 7);
    ctx.fillStyle = `rgba(74, 222, 128, ${blink})`;
    ctx.beginPath();
    ctx.arc(cr.x, cr.y - 22, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const active = state.players && state.players[state.turnIdx];
  if (active && active.hp > 0 && active.type === 'human' && (!state.projectiles || state.projectiles.length === 0)) {
    const rad = (active.angle * Math.PI) / 180;
    const sc = active.scale || 1;
    const pivotY = active.y - 14 * sc;

    ctx.save();
    const arcR = 46 * sc;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(active.x, pivotY, arcR, Math.PI, 0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(active.x, pivotY, arcR, -rad - 0.14, -rad + 0.14);
    ctx.stroke();

    const pwrR = (18 + (active.power / 100) * 28) * sc;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.10)';
    ctx.beginPath();
    ctx.moveTo(active.x, pivotY);
    ctx.arc(active.x, pivotY, pwrR, -rad - 0.22, -rad + 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const speed = (active.power / 100) * 890 * (active.pwrMult || 1);
    const bLen = (active.chassis === 'longbow' || active.chassis === 'spectre' ? 32 : 24) * sc;
    let px = active.x + Math.cos(rad) * bLen;
    let py = pivotY - Math.sin(rad) * bLen;
    let vx = Math.cos(rad) * speed;
    let vy = -Math.sin(rad) * speed;
    const dots = 18 + (active.sightBonus || 0) * 6;
    for (let i = 0; i < dots; i++) {
      vx += (state.wind || 0) * 0.45 * 0.04;
      vy += 560 * 0.04;
      px += vx * 0.04;
      py += vy * 0.04;
      if (i % 2 === 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0.2, 0.92 - i / (dots * 1.15))})`;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  (state.players || []).forEach(p => {
    if (p.hp <= 0) {
      if (!p.disconnected && typeof p.x === 'number' && typeof p.y === 'number') {
        drawTankWreck(ctx, p, t);
      }
      return;
    }
    const isThisTurn = Boolean(active && active.idx === p.idx);
    if (isThisTurn) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 3.5, 29 * (p.scale || 1), 7.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const hpRatio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp || 100)));
    const tankEnv = {
      snow: state.weather === 'snow' || state.biome === 'arctic' ? 0.9 : 0,
      sand: state.biome === 'desert' || state.biome === 'canyon' ? 0.85 : 0,
      hpRatio,
      armorLevel: p.armorLevel || 0,
      hasEngineUpgrade: (p.maxFuel || 250) > 290 || (p.climb || 1.4) > 2.2,
      isActive: isThisTurn
    };

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.slopeRad || 0);
    drawTankPreview(
      ctx,
      0,
      0,
      p.color,
      p.chassis,
      p.angle,
      p.scale || 1,
      p.skin || 'standard',
      p.recoil || 0,
      p.bounceY || 0,
      p.treadPhase || 0,
      tankEnv
    );
    ctx.restore();

    if (p.shieldHp > 0) {
      ctx.save();
      ctx.strokeStyle = p.shieldColor || '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 10, 27 * (p.scale || 1), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const barW = 50;
    ctx.save();
    ctx.translate(p.x, p.y - 38 * (p.scale || 1));
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 4;
    ctx.fillText(`${p.name} (${Math.round(p.hp)})`, 0, -7);
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
    ctx.beginPath();
    ctx.roundRect(-barW / 2 - 1, -3, barW + 2, 7, 3.5);
    ctx.fill();

    ctx.fillStyle = hpRatio > 0.45 ? '#22c55e' : hpRatio > 0.2 ? '#eab308' : '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-barW / 2, -2, Math.max(2, barW * hpRatio), 5, 2.5);
    ctx.fill();
    ctx.restore();
  });

  if (state.weather === 'rain') {
    const rainDrops = Array.isArray(state.weatherParticles) && state.weatherParticles.length > 0
      ? state.weatherParticles
      : Array.from({ length: 85 }, (_, i) => ({
          x: ((i * 173 + t * 90) % STAGE_W),
          y: ((i * 67 + t * 520) % STAGE_H)
        }));
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    rainDrops.forEach(wp => {
      ctx.moveTo(wp.x, wp.y);
      ctx.lineTo(wp.x + wind * 0.08, wp.y + 13);
    });
    ctx.stroke();
    ctx.restore();

    (state.splashRings || []).forEach(sr => {
      ctx.save();
      ctx.strokeStyle = `rgba(224, 242, 254, ${Math.max(0, sr.life * 2.5)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(sr.x, sr.y, sr.r, sr.r * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  } else if (state.weather === 'snow') {
    const flakes = Array.isArray(state.weatherParticles) && state.weatherParticles.length > 0
      ? state.weatherParticles
      : Array.from({ length: 95 }, (_, i) => ({
          x: ((i * 139 + t * (25 + wind * 0.6) + STAGE_W) % STAGE_W),
          y: ((i * 53 + t * 65) % STAGE_H)
        }));
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    flakes.forEach((wp, idx) => {
      const sway = Math.sin(t * 2.6 + idx * 0.7) * 4.5;
      const fx = (((wp.x + sway) % STAGE_W) + STAGE_W) % STAGE_W;
      ctx.beginPath();
      ctx.arc(fx, wp.y, 2.5 + (idx % 2) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  (state.projectiles || []).forEach(proj => {
    const wType = proj.weap?.type || 'shell';
    if (Array.isArray(proj.trail) && proj.trail.length > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < proj.trail.length; i++) {
        const ratio = i / proj.trail.length;
        ctx.globalAlpha = ratio * 0.9;
        if (wType === 'laser') {
          ctx.strokeStyle = i > proj.trail.length - 4 ? '#ffffff' : '#22d3ee';
          ctx.lineWidth = 2 + ratio * 4;
        } else if (wType === 'nuke') {
          ctx.strokeStyle = i > proj.trail.length - 8 ? '#fef08a' : '#f97316';
          ctx.lineWidth = 3 + ratio * 7;
        } else if (wType === 'volcano' || wType === 'napalm') {
          ctx.strokeStyle = i % 2 === 0 ? '#fb923c' : '#fde047';
          ctx.lineWidth = 2 + ratio * 5;
        } else {
          ctx.strokeStyle = i > proj.trail.length - 6 ? '#fef08a' : (proj.weap?.color || '#f97316');
          ctx.lineWidth = 1.5 + ratio * 4.5;
        }
        ctx.beginPath();
        ctx.moveTo(proj.trail[i - 1].x, proj.trail[i - 1].y);
        ctx.lineTo(proj.trail[i].x, proj.trail[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pg = ctx.createRadialGradient(proj.x, proj.y, 1, proj.x, proj.y, wType === 'nuke' ? 20 : 14);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.45, wType === 'laser' ? '#22d3ee' : (proj.weap?.color || '#f97316'));
    pg.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, wType === 'nuke' ? 20 : 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  (state.shockwaves || []).forEach(sw => {
    const alpha = Math.max(0, sw.life / (sw.maxLife || 0.42));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  (state.explosions || []).forEach(ex => {
    const p = Math.min(1, ex.t / (ex.dur || 0.4));
    const r = Math.max(4, ex.maxR * Math.sin(p * Math.PI));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, 1 - p * 0.85);
    const eg = ctx.createRadialGradient(ex.x, ex.y, 2, ex.x, ex.y, r * 1.45);
    eg.addColorStop(0, '#ffffff');
    eg.addColorStop(0.32, ex.isDirt ? '#a3e635' : ex.isLaser ? '#67e8f9' : '#fef08a');
    eg.addColorStop(0.68, ex.isDirt ? '#4d7c0f' : ex.isLaser ? '#06b6d4' : '#f97316');
    eg.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(ex.x, ex.y, r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    if (ex.isNuke && p > 0.15) {
      const rise = p * 85;
      const capR = Math.max(10, ex.maxR * 0.65 * Math.sin(p * Math.PI));
      ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
      ctx.beginPath();
      ctx.arc(ex.x, ex.y - rise, capR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(ex.x - capR * 0.28, ex.y - rise, capR * 0.56, rise);
    }
    ctx.restore();
  });

  (state.particles || []).forEach(pt => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / (pt.maxLife || 1));
    ctx.fillStyle = pt.color || '#f97316';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size || 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  (state.floatingTexts || []).forEach(ft => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.life / (ft.maxLife || 1.25));
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = ft.color || '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 4;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  });

  (state.emotes || []).forEach(em => {
    const p = state.players?.[em.idx];
    if (!p) return;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(p.x - 44, p.y - 64, 88, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(em.text, p.x, p.y - 49);
    ctx.restore();
  });

  if (typeof state.hazardY === 'number' && state.hazardY < STAGE_H) {
    ctx.save();
    const hy = state.hazardY;
    const hg = ctx.createLinearGradient(0, hy - 8, 0, STAGE_H);
    hg.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    hg.addColorStop(0.14, 'rgba(249, 115, 22, 0.85)');
    hg.addColorStop(0.55, 'rgba(220, 38, 38, 0.88)');
    hg.addColorStop(1, 'rgba(127, 29, 29, 0.95)');

    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(0, STAGE_H);
    for (let x = 0; x <= STAGE_W; x += 20) {
      const wave = Math.sin(x * 0.02 + t * 3.5) * 4 + Math.cos(x * 0.045 - t * 2.2) * 2.5;
      ctx.lineTo(x, hy + wave);
    }
    ctx.lineTo(STAGE_W, STAGE_H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(254, 249, 195, 0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= STAGE_W; x += 20) {
      const wave = Math.sin(x * 0.02 + t * 3.5) * 4 + Math.cos(x * 0.045 - t * 2.2) * 2.5;
      if (x === 0) ctx.moveTo(x, hy + wave);
      else ctx.lineTo(x, hy + wave);
    }
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 14; i++) {
      const ex = (i * 113 + Math.sin(t + i) * 30) % STAGE_W;
      const ey = hy - ((t * 28 + i * 19) % 42);
      const alpha = Math.max(0, 1 - (hy - ey) / 42);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderBloomPass(ctx, state, t);

  ctx.restore();
}
