// js/renderer.js — Web Audio synthesizer, live title diorama, and 2.5D tank/battlefield rendering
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
  big(scale = 1.6) {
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

function applySkinStyle(ctx, color, skinId = 'standard') {
  if (skinId === 'gold') {
    const g = ctx.createLinearGradient(-16, -22, 16, 6);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.5, '#eab308');
    g.addColorStop(1, '#854d0e');
    ctx.fillStyle = g;
  } else if (skinId === 'neon') {
    ctx.fillStyle = '#0f172a';
  } else {
    ctx.fillStyle = color || '#16a34a';
  }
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

  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 22, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Barrel
  ctx.save();
  ctx.translate(0, -12);
  ctx.rotate((-angleDeg * Math.PI) / 180);
  const bOff = -recoil * 5;
  const barrelLen = (chassisId === 'longbow' || chassisId === 'spectre') ? 27 : 21;
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.fillRect(bOff, -3, barrelLen, 6);
  ctx.strokeRect(bOff, -3, barrelLen, 6);
  ctx.restore();

  // Turret & Hull
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  applySkinStyle(ctx, color, skinId);
  ctx.beginPath();
  ctx.roundRect(-9, -19, 18, 9, 4);
  ctx.fill();
  ctx.stroke();

  applySkinStyle(ctx, color, skinId);
  ctx.beginPath();
  ctx.roundRect(-18, -11, 36, 8, 3);
  ctx.fill();
  ctx.stroke();

  if (skinId === 'camo') {
    ctx.fillStyle = 'rgba(20, 40, 15, 0.35)';
    ctx.fillRect(-12, -10, 9, 5);
    ctx.fillRect(3, -17, 7, 4);
  } else if (skinId === 'neon') {
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-16, -9, 32, 4);
  }

  // Treads
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(-20, -4, 40, 8, 4);
  ctx.fill();
  ctx.stroke();

  const shift = ((treadPhase % 1 + 1) % 1) * 7;
  ctx.fillStyle = '#64748b';
  for (let rx = -14 + shift; rx <= 14; rx += 7) {
    ctx.beginPath();
    ctx.arc(rx, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, h) * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.rotate(-0.45);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-7, -3, 14, 6, 3);
    ctx.fill();
    ctx.stroke();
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
  sky.addColorStop(0, '#0f1f38');
  sky.addColorStop(0.55, '#335c85');
  sky.addColorStop(0.84, '#d98a4e');
  sky.addColorStop(1, '#25331f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const sunX = w * 0.72;
  const sunY = h * 0.56;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, Math.max(w, h) * 0.35);
  sunGlow.addColorStop(0, 'rgba(255, 232, 175, 0.85)');
  sunGlow.addColorStop(0.35, 'rgba(255, 168, 88, 0.25)');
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

  ctx.fillStyle = '#2a3a4d';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 40; x += 40) {
    const y = h * 0.64 + Math.sin(x * 0.0045 + 0.8) * 34 + Math.cos(x * 0.011) * 14;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#364731';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 32; x += 32) {
    const y = h * 0.75 + Math.sin(x * 0.0065 + 2.1) * 26 + Math.sin(x * 0.017) * 9;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#192618';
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
  ctx.fillStyle = 'rgba(255, 195, 95, 0.75)';
  ctx.beginPath();
  ctx.arc(arcX, arcY, 3, 0, Math.PI * 2);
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

  ctx.save();
  ctx.scale(scaleX, scaleY);

  // Camera zoom & follow
  const zoom = state.camZoom || 1;
  if (zoom !== 1.001) {
    ctx.translate(STAGE_W / 2, STAGE_H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-(state.camX || STAGE_W / 2), -(state.camY || STAGE_H / 2));
  }

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  if (state.biome === 'volcano') {
    sky.addColorStop(0, '#271117');
    sky.addColorStop(0.55, '#7c2d12');
    sky.addColorStop(1, '#fdba74');
  } else if (state.biome === 'arctic') {
    sky.addColorStop(0, '#0f2942');
    sky.addColorStop(0.55, '#38bdf8');
    sky.addColorStop(1, '#e0f2fe');
  } else {
    sky.addColorStop(0, '#1d4ed8');
    sky.addColorStop(0.58, '#60a5fa');
    sky.addColorStop(1, '#bae6fd');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Sun
  if (typeof state.sunX === 'number') {
    ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
    ctx.beginPath();
    ctx.arc(state.sunX, 115, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  // Clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  (state.clouds || []).forEach(c => {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 56 * (c.scale || 1), 15 * (c.scale || 1), 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Birds
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1.8;
  (state.birds || []).forEach(b => {
    const wy = Math.sin(b.wing || 0) * 5;
    ctx.beginPath();
    ctx.moveTo(b.x - 6, b.y + wy);
    ctx.quadraticCurveTo(b.x - 2, b.y - 4, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 2, b.y - 4, b.x + 6, b.y + wy);
    ctx.stroke();
  });

  // Terrain
  const terrain = state.terrain;
  if (terrain && terrain.length > 0) {
    const tGrad = ctx.createLinearGradient(0, STAGE_H * 0.4, 0, STAGE_H);
    if (state.biome === 'desert' || state.biome === 'canyon') {
      tGrad.addColorStop(0, '#eab308');
      tGrad.addColorStop(0.2, '#ca8a04');
      tGrad.addColorStop(1, '#713f12');
    } else if (state.biome === 'volcano') {
      tGrad.addColorStop(0, '#44403c');
      tGrad.addColorStop(0.25, '#292524');
      tGrad.addColorStop(1, '#1c1917');
    } else if (state.biome === 'arctic') {
      tGrad.addColorStop(0, '#f8fafc');
      tGrad.addColorStop(0.2, '#94a3b8');
      tGrad.addColorStop(1, '#334155');
    } else {
      tGrad.addColorStop(0, '#65a30d');
      tGrad.addColorStop(0.16, '#785233');
      tGrad.addColorStop(1, '#3b2516');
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

    ctx.strokeStyle = state.biome === 'arctic' ? '#ffffff' : state.biome === 'desert' ? '#fde047' : '#84cc16';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let x = 0; x < terrain.length; x += 2) {
      if (x === 0) ctx.moveTo(x, terrain[x]);
      else ctx.lineTo(x, terrain[x]);
    }
    ctx.stroke();
  }

  // Portals & Bumpers
  (state.portals || []).forEach(pt => {
    ctx.save();
    ctx.strokeStyle = pt.color || '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r || 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });
  (state.bumpers || []).forEach(bm => {
    ctx.save();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bm.x, bm.y, bm.r || 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });

  // Supply crates
  (state.crates || []).forEach(cr => {
    ctx.save();
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.fillRect(cr.x - 10, cr.y - 18, 20, 18);
    ctx.strokeRect(cr.x - 10, cr.y - 18, 20, 18);
    ctx.restore();
  });

  // Aiming trajectory dots for current active tank
  const active = state.players && state.players[state.turnIdx];
  if (active && active.hp > 0 && active.type === 'human' && (!state.projectiles || state.projectiles.length === 0)) {
    const rad = (active.angle * Math.PI) / 180;
    const speed = (active.power / 100) * 890 * (active.pwrMult || 1);
    const bLen = (active.chassis === 'longbow' || active.chassis === 'spectre' ? 28 : 21) * (active.scale || 1);
    let px = active.x + Math.cos(rad) * bLen;
    let py = active.y - 10 * (active.scale || 1) - Math.sin(rad) * bLen;
    let vx = Math.cos(rad) * speed;
    let vy = -Math.sin(rad) * speed;
    const dots = 16 + (active.sightBonus || 0) * 5;
    for (let i = 0; i < dots; i++) {
      vx += (state.wind || 0) * 0.45 * 0.04;
      vy += 560 * 0.04;
      px += vx * 0.04;
      py += vy * 0.04;
      if (i % 2 === 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0.15, 0.85 - i / (dots * 1.2))})`;
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Tanks
  (state.players || []).forEach(p => {
    if (p.hp <= 0) return;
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
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 8, 26 * (p.scale || 1), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // HP & Name tag
    ctx.save();
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${p.name} (${Math.round(p.hp)})`, p.x, p.y - 34 * (p.scale || 1));
    ctx.restore();
  });

  // Projectiles & trails
  (state.projectiles || []).forEach(proj => {
    if (Array.isArray(proj.trail) && proj.trail.length > 1) {
      ctx.strokeStyle = proj.weap?.color || '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      proj.trail.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }
    ctx.fillStyle = proj.weap?.color || '#ef4444';
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Explosions & Shockwaves
  (state.shockwaves || []).forEach(sw => {
    const alpha = Math.max(0, sw.life / (sw.maxLife || 0.42));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5;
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
    ctx.fillStyle = ex.isDirt ? '#65a30d' : '#f97316';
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

  // Floating texts & Emotes
  (state.floatingTexts || []).forEach(ft => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.life / (ft.maxLife || 1.25));
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = ft.color || '#ffffff';
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  });

  (state.emotes || []).forEach(em => {
    const p = state.players?.[em.idx];
    if (!p) return;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(p.x - 42, p.y - 62, 84, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(em.text, p.x, p.y - 48);
    ctx.restore();
  });

  // Sudden death hazard
  if (typeof state.hazardY === 'number' && state.hazardY < STAGE_H) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.fillRect(0, state.hazardY, STAGE_W, STAGE_H - state.hazardY);
  }

  ctx.restore();
}
