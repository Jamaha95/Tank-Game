// js/renderer.js — Web Audio synthesizer, live title diorama, and phone-grade 2.5D tank/battlefield rendering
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
    g.addColorStop(0.36, '#facc15');
    g.addColorStop(0.75, '#ca8a04');
    g.addColorStop(1, '#713f12');
  } else if (skinId === 'neon') {
    g.addColorStop(0, '#334155');
    g.addColorStop(0.5, '#0f172a');
    g.addColorStop(1, '#020617');
  } else {
    g.addColorStop(0, shadeHex(color, 65));
    g.addColorStop(0.42, color);
    g.addColorStop(1, shadeHex(color, -68));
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
  treadPhase = 0
) {
  if (!ctx) return;
  ctx.save();
  ctx.translate(x, y - bounceY);
  ctx.scale(scale, scale);

  const isHover = chassisId === 'valkyrie';
  const isHeavy = chassisId === 'goliath' || chassisId === 'mammoth' || chassisId === 'inferno';
  const isScout = chassisId === 'viper';
  const isDual = chassisId === 'crusher';
  const isSniper = chassisId === 'longbow' || chassisId === 'spectre';

  // Soft 2.5D Contact Shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 4.5, isHeavy ? 28 : 24, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Turret Barrel(s)
  ctx.save();
  ctx.translate(0, isHeavy ? -15 : -13);
  ctx.rotate((-angleDeg * Math.PI) / 180);
  const bOff = -recoil * 5.5;
  const barrelLen = isSniper ? 30 : isHeavy ? 25 : 22;
  const barrelH = isHeavy ? 7.2 : 5.6;

  const drawBarrel = (yShift) => {
    const bGrad = ctx.createLinearGradient(0, yShift - barrelH / 2, 0, yShift + barrelH / 2);
    bGrad.addColorStop(0, '#94a3b8');
    bGrad.addColorStop(0.42, '#1e293b');
    bGrad.addColorStop(1, '#020617');
    ctx.fillStyle = bGrad;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bOff, yShift - barrelH / 2, barrelLen, barrelH, 2);
    ctx.fill();
    ctx.stroke();

    // Barrel Mantlet Collar
    ctx.fillStyle = shadeHex(color, -25);
    ctx.fillRect(bOff, yShift - barrelH / 2 - 1.2, 5.5, barrelH + 2.4);

    // Muzzle Brake
    ctx.fillStyle = skinId === 'neon' ? '#22d3ee' : skinId === 'gold' ? '#fef08a' : shadeHex(color, 25);
    ctx.fillRect(bOff + barrelLen - 5.5, yShift - barrelH / 2 - 1.2, 5.5, barrelH + 2.4);
    ctx.strokeRect(bOff + barrelLen - 5.5, yShift - barrelH / 2 - 1.2, 5.5, barrelH + 2.4);
  };

  if (isDual) {
    drawBarrel(-2.7);
    drawBarrel(2.7);
  } else {
    drawBarrel(0);
  }
  ctx.restore();

  // Sloped 2.5D Turret Cupola
  const turW = isHeavy ? 22 : isScout ? 16 : 19;
  const turH = isHeavy ? 11.5 : 9.5;
  const turY = isHeavy ? -22.5 : -20;
  ctx.fillStyle = makeArmorGradient(ctx, color, skinId, turY, turY + turH);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-turW * 0.5, turY + turH);
  ctx.lineTo(-turW * 0.36, turY);
  ctx.lineTo(turW * 0.36, turY);
  ctx.lineTo(turW * 0.5, turY + turH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Commander Hatch & Specular Rim
  ctx.fillStyle = shadeHex(color, 80);
  ctx.fillRect(-4.5, turY - 2.2, 9, 2.5);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-turW * 0.32, turY + 1.5);
  ctx.lineTo(turW * 0.32, turY + 1.5);
  ctx.stroke();

  // Beveled 2.5D Hull Body
  const hullW = isHeavy ? 43 : isScout ? 35 : 39;
  const hullY = isHeavy ? -12.5 : -11.5;
  const hullH = isHeavy ? 9.5 : 8.5;
  ctx.fillStyle = makeArmorGradient(ctx, color, skinId, hullY, hullY + hullH);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-hullW * 0.5, hullY + hullH);
  ctx.lineTo(-hullW * 0.42, hullY);
  ctx.lineTo(hullW * 0.42, hullY);
  ctx.lineTo(hullW * 0.5, hullY + hullH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Side Armor Panels / Camo / Neon Trim
  if (skinId === 'camo') {
    ctx.fillStyle = 'rgba(18, 38, 12, 0.52)';
    ctx.beginPath();
    ctx.ellipse(-7, hullY + 4, 5.5, 2.5, 0.2, 0, Math.PI * 2);
    ctx.ellipse(6, hullY + 4.5, 6.5, 2.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (skinId === 'neon') {
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-hullW * 0.4, hullY + 4);
    ctx.lineTo(hullW * 0.4, hullY + 4);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-hullW * 0.38, hullY + 1.6);
    ctx.lineTo(hullW * 0.38, hullY + 1.6);
    ctx.stroke();
  }

  // Treads or Anti-Gravity Thrusters
  if (isHover) {
    const glow = ctx.createLinearGradient(0, -4, 0, 6);
    glow.addColorStop(0, '#38bdf8');
    glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.55)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-18, -2, 36, 8);

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-20, -4.5, 40, 5, 3);
    ctx.fill();
    ctx.stroke();
  } else {
    const trW = isHeavy ? 45 : isScout ? 37 : 41;
    const trGrad = ctx.createLinearGradient(0, -4, 0, 4.5);
    trGrad.addColorStop(0, '#475569');
    trGrad.addColorStop(0.5, '#1e293b');
    trGrad.addColorStop(1, '#020617');
    ctx.fillStyle = trGrad;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-trW / 2, -4, trW, 8.5, 4.2);
    ctx.fill();
    ctx.stroke();

    const wheelCount = isHeavy ? 6 : 5;
    const span = trW - 12;
    for (let i = 0; i < wheelCount; i++) {
      const wx = -span / 2 + (span / (wheelCount - 1)) * i;
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(wx, 0.2, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(wx, 0.2, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    const shift = ((treadPhase % 1 + 1) % 1) * 6;
    ctx.fillStyle = '#cbd5e1';
    for (let cx = -trW / 2 + 4 + shift; cx <= trW / 2 - 4; cx += 6) {
      ctx.fillRect(cx - 1, -4.6, 2.2, 1.5);
    }
  }

  ctx.restore();
}

export function drawMiniIcon(canvas, color = '#ef4444', type = 'shell') {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width || 20;
  const h = canvas.height || 16;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);

  if (type === 'shield') {
    ctx.strokeStyle = color;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, h) * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.rotate(-0.45);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-7, -3, 14, 6, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(-5, -2, 9, 1.5);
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

function drawBiomeFoliage(ctx, biome, x, y, sc) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);

  if (biome === 'desert' || biome === 'canyon') {
    // Saguaro Cactus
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
    // Jagged Obsidian Spire
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(-2, -22);
    ctx.lineTo(5, 0);
    ctx.closePath();
    ctx.fill();
  } else {
    // Layered 2.5D Pine / Snow Spruce
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-2.5, -8, 5, 8);
    const leafCol = biome === 'arctic' ? '#0f766e' : '#166534';
    const rimCol = biome === 'arctic' ? '#f8fafc' : '#22c55e';
    for (let tier = 0; tier < 3; tier++) {
      const ty = -8 - tier * 8;
      const w = 14 - tier * 3;
      ctx.fillStyle = leafCol;
      ctx.beginPath();
      ctx.moveTo(-w, ty);
      ctx.lineTo(0, ty - 12);
      ctx.lineTo(w, ty);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = rimCol;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-w + 2, ty - 1);
      ctx.lineTo(0, ty - 12);
      ctx.lineTo(w - 2, ty - 1);
      ctx.stroke();
    }
  }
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
  const now = performance.now();

  ctx.save();
  ctx.scale(scaleX, scaleY);

  const zoom = state.camZoom || 1;
  if (Math.abs(zoom - 1) > 0.002) {
    ctx.translate(STAGE_W / 2, STAGE_H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-(state.camX || STAGE_W / 2), -(state.camY || STAGE_H / 2));
  }

  // 1. Rich Multi-Stop Atmospheric Sky
  const sky = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  if (state.biome === 'volcano') {
    sky.addColorStop(0, '#18080c');
    sky.addColorStop(0.48, '#7c2d12');
    sky.addColorStop(0.85, '#ea580c');
    sky.addColorStop(1, '#fed7aa');
  } else if (state.biome === 'arctic') {
    sky.addColorStop(0, '#06152d');
    sky.addColorStop(0.5, '#0369a1');
    sky.addColorStop(0.85, '#38bdf8');
    sky.addColorStop(1, '#e0f2fe');
  } else if (state.biome === 'desert' || state.biome === 'canyon') {
    sky.addColorStop(0, '#172554');
    sky.addColorStop(0.5, '#0284c7');
    sky.addColorStop(0.84, '#fbbf24');
    sky.addColorStop(1, '#fef9c3');
  } else {
    sky.addColorStop(0, '#0f2952');
    sky.addColorStop(0.52, '#2563eb');
    sky.addColorStop(0.85, '#60a5fa');
    sky.addColorStop(1, '#dbeafe');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Arctic Aurora Borealis Ribbons
  if (state.biome === 'arctic') {
    ctx.save();
    const aur = ctx.createLinearGradient(0, 40, STAGE_W, 220);
    aur.addColorStop(0, 'rgba(52, 211, 153, 0)');
    aur.addColorStop(0.35, 'rgba(52, 211, 153, 0.22)');
    aur.addColorStop(0.7, 'rgba(168, 85, 247, 0.2)');
    aur.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = aur;
    ctx.beginPath();
    ctx.moveTo(0, 140);
    for (let x = 0; x <= STAGE_W; x += 60) {
      ctx.lineTo(x, 125 + Math.sin(x * 0.005 + now * 0.0012) * 35);
    }
    ctx.lineTo(STAGE_W, 240);
    ctx.lineTo(0, 240);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Volumetric Sun Disc & Halo
  if (typeof state.sunX === 'number') {
    const sg = ctx.createRadialGradient(state.sunX, 115, 12, state.sunX, 115, 165);
    sg.addColorStop(0, 'rgba(255, 251, 214, 0.98)');
    sg.addColorStop(0.25, 'rgba(253, 224, 71, 0.42)');
    sg.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(state.sunX, 115, 165, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Three-Layer Parallax Mountain Ridges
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

  // Multi-Puff Shaded Clouds
  (state.clouds || []).forEach(c => {
    const sc = c.scale || 1;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.46)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 60 * sc, 16 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 26 * sc, c.y + 4 * sc, 36 * sc, 12 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 28 * sc, c.y + 3 * sc, 38 * sc, 13 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Birds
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

  // 3. Stratified 2.5D Destructible Terrain + Foliage
  const terrain = state.terrain;
  if (terrain && terrain.length > 0) {
    // Background trees / cacti / spires rooted on terrain
    (state.trees || []).forEach(tr => {
      const tx = Math.max(10, Math.min(STAGE_W - 10, Math.floor(tr.x)));
      const ty = terrain[tx];
      if (typeof ty === 'number') drawBiomeFoliage(ctx, state.biome, tx, ty + 2, tr.scale || 1);
    });

    const tGrad = ctx.createLinearGradient(0, STAGE_H * 0.35, 0, STAGE_H);
    if (state.biome === 'desert' || state.biome === 'canyon') {
      tGrad.addColorStop(0, '#f59e0b');
      tGrad.addColorStop(0.24, '#b45309');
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
    for (let x = 0; x < terrain.length; x += 2) {
      ctx.lineTo(x, terrain[x]);
    }
    ctx.lineTo(STAGE_W, terrain[STAGE_W - 1] ?? STAGE_H);
    ctx.lineTo(STAGE_W, STAGE_H);
    ctx.closePath();
    ctx.fill();

    // Deep Rock Strata Layer
    ctx.fillStyle = 'rgba(2, 6, 23, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, STAGE_H);
    for (let x = 0; x < terrain.length; x += 4) {
      ctx.lineTo(x, terrain[x] + 28);
    }
    ctx.lineTo(STAGE_W, STAGE_H);
    ctx.closePath();
    ctx.fill();

    // Subsurface Boulders / Fossils
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    (state.fossils || []).forEach(fs => {
      const gy = terrain[Math.min(STAGE_W - 1, Math.max(0, fs.x))] || STAGE_H;
      if (fs.y > gy + 16) {
        ctx.beginPath();
        ctx.arc(fs.x, fs.y, fs.r || 6, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Glowing Top Surface Rim
    ctx.strokeStyle = state.biome === 'arctic' ? '#ffffff' : state.biome === 'desert' ? '#fef08a' : state.biome === 'volcano' ? '#fb923c' : '#a3e635';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 0; x < terrain.length; x += 2) {
      if (x === 0) ctx.moveTo(x, terrain[x]);
      else ctx.lineTo(x, terrain[x]);
    }
    ctx.stroke();
  }

  // Swirling Wormhole Portals & Energy Bumpers
  const pulse = Math.sin(now * 0.006) * 3;
  (state.portals || []).forEach(pt => {
    ctx.save();
    const r = (pt.r || 24) + pulse * 0.5;
    const pg = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, r);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.45, pt.color || '#38bdf8');
    pg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = pt.color || '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  (state.bumpers || []).forEach(bm => {
    ctx.save();
    const r = (bm.r || 22) - pulse * 0.4;
    const bg = ctx.createRadialGradient(bm.x, bm.y, 2, bm.x, bm.y, r);
    bg.addColorStop(0, '#fef9c3');
    bg.addColorStop(0.55, 'rgba(250, 204, 21, 0.45)');
    bg.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bm.x, bm.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bm.x, bm.y, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  // Parachute Supply Crates
  (state.crates || []).forEach(cr => {
    ctx.save();
    if (!cr.landed) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cr.x - 14, cr.y - 34);
      ctx.lineTo(cr.x - 6, cr.y - 18);
      ctx.moveTo(cr.x + 14, cr.y - 34);
      ctx.lineTo(cr.x + 6, cr.y - 18);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(cr.x, cr.y - 34, 15, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.fillRect(cr.x - 10, cr.y - 18, 20, 18);
    ctx.strokeRect(cr.x - 10, cr.y - 18, 20, 18);
    ctx.restore();
  });

  // Ballistic Aiming Arc
  const active = state.players && state.players[state.turnIdx];
  if (active && active.hp > 0 && active.type === 'human' && (!state.projectiles || state.projectiles.length === 0)) {
    const rad = (active.angle * Math.PI) / 180;
    const speed = (active.power / 100) * 890 * (active.pwrMult || 1);
    const bLen = (active.chassis === 'longbow' || active.chassis === 'spectre' ? 30 : 22) * (active.scale || 1);
    let px = active.x + Math.cos(rad) * bLen;
    let py = active.y - 13 * (active.scale || 1) - Math.sin(rad) * bLen;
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

  // 2.5D Tanks + Active Spotlight Ring + Crisp Name/HP Pill
  (state.players || []).forEach(p => {
    if (p.hp <= 0) return;
    if (active && active.idx === p.idx) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 3.5, 29 * (p.scale || 1), 7.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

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
      p.treadPhase || 0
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
    const hpRatio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp || 100)));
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

  // Projectiles & Glowing Trails
  (state.projectiles || []).forEach(proj => {
    if (Array.isArray(proj.trail) && proj.trail.length > 1) {
      ctx.strokeStyle = proj.weap?.color || '#fef08a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      proj.trail.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }
    ctx.fillStyle = proj.weap?.color || '#ef4444';
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, 2, 0, Math.PI * 2);
    ctx.fill();
  });

  // Shockwaves & Multi-Stage Fireball Explosions
  (state.shockwaves || []).forEach(sw => {
    const alpha = Math.max(0, sw.life / (sw.maxLife || 0.42));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  (state.explosions || []).forEach(ex => {
    const p = Math.min(1, ex.t / (ex.dur || 0.4));
    const r = Math.max(4, ex.maxR * Math.sin(p * Math.PI));
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - p);
    const eg = ctx.createRadialGradient(ex.x, ex.y, 2, ex.x, ex.y, r);
    eg.addColorStop(0, '#ffffff');
    eg.addColorStop(0.38, ex.isDirt ? '#a3e635' : '#fde047');
    eg.addColorStop(0.75, ex.isDirt ? '#4d7c0f' : '#f97316');
    eg.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(ex.x, ex.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Particles
  (state.particles || []).forEach(pt => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / (pt.maxLife || 1));
    ctx.fillStyle = pt.color || '#f97316';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size || 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Floating Texts & Emotes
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

  // Rising Sudden Death Lava / Tide
  if (typeof state.hazardY === 'number' && state.hazardY < STAGE_H) {
    const hg = ctx.createLinearGradient(0, state.hazardY, 0, STAGE_H);
    hg.addColorStop(0, 'rgba(249, 115, 22, 0.78)');
    hg.addColorStop(1, 'rgba(153, 27, 27, 0.92)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, state.hazardY, STAGE_W, STAGE_H - state.hazardY);
  }

  ctx.restore();
}
