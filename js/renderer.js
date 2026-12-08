import { STAGE_W, STAGE_H, GRAVITY, V_MAX } from './catalogs.js';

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
  click() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
      g.gain.setValueAtTime(big ? 0.42 : 0.26, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(flt).connect(g).connect(ctx.destination);
    src.start();
  },
  clang() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1320].forEach(freq => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.16);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    });
  },
  fanfare() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.14, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  }
};

export function shadeColor(hex, pct) {
  try {
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const n = parseInt(c, 16);
    const r = Math.min(255, Math.max(0, ((n >> 16) & 255) + pct));
    const g = Math.min(255, Math.max(0, ((n >> 8) & 255) + pct));
    const b = Math.min(255, Math.max(0, (n & 255) + pct));
    return `rgb(${r},${g},${b})`;
  } catch { return hex; }
}

export function drawTankPreview(ctx, x, y, color, chassisId = 'm26', angleDeg = 42, scale = 1.0, skin = 'standard', slopeRad = 0, bounceY = 0, treadPhase = 0) {
  ctx.save();
  ctx.translate(x, y + bounceY);
  if (slopeRad) ctx.rotate(slopeRad);
  const s = scale;
  const rad = (angleDeg * Math.PI) / 180;
  const hw = (chassisId === 'viper' ? 14 : chassisId === 'goliath' ? 20 : chassisId === 'mammoth' || chassisId === 'inferno' ? 22 : chassisId === 'crusher' ? 19 : 16) * s;
  const hh = (chassisId === 'viper' ? 6.5 : chassisId === 'mammoth' || chassisId === 'inferno' ? 10 : 8) * s;
  const barrelLen = (chassisId === 'longbow' ? 28 : chassisId === 'spectre' ? 27 : chassisId === 'mammoth' ? 24 : 21) * s;
  const baseCol = skin === 'gold' ? '#eab308' : color;

  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 4.5 * s, hw * 1.1, 4 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.45, -hh);
  ctx.quadraticCurveTo(-hw * 0.55, -hh - 13 * s, -hw * 0.35, -hh - 20 * s);
  ctx.stroke();

  ctx.save();
  ctx.translate(0, -(hh + 2 * s));
  ctx.rotate(-rad);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = (chassisId === 'mammoth' || chassisId === 'inferno' ? 5 : chassisId === 'spectre' ? 3.5 : 4.2) * s;
  ctx.lineCap = 'round';
  if (chassisId === 'crusher') {
    ctx.beginPath(); ctx.moveTo(0, -2.3 * s); ctx.lineTo(barrelLen, -2.3 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 2.3 * s); ctx.lineTo(barrelLen, 2.3 * s); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(barrelLen, 0); ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillRect(barrelLen - 3 * s, -2.8 * s, 4 * s, 5.6 * s);
    if (chassisId === 'spectre' || chassisId === 'valkyrie' || skin === 'neon') {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath(); ctx.moveTo(6 * s, 0); ctx.lineTo(barrelLen - 3 * s, 0); ctx.stroke();
    }
  }
  ctx.restore();

  const turGrad = ctx.createLinearGradient(0, -(hh + 10 * s), 0, -hh + 2 * s);
  turGrad.addColorStop(0, shadeColor(baseCol, 65));
  turGrad.addColorStop(1, shadeColor(baseCol, -35));
  ctx.fillStyle = turGrad;
  ctx.strokeStyle = skin === 'neon' ? '#22d3ee' : '#111827';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const turR = (chassisId === 'mammoth' || chassisId === 'inferno' ? 10 : chassisId === 'viper' ? 7 : 8.5) * s;
  ctx.arc(0, -hh, turR, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = shadeColor(baseCol, 35);
  ctx.fillRect(-3.5 * s, -hh - turR - 2 * s, 7 * s, 2.5 * s);

  const hullGrad = ctx.createLinearGradient(0, -hh, 0, 2 * s);
  hullGrad.addColorStop(0, shadeColor(baseCol, 35));
  hullGrad.addColorStop(0.55, baseCol);
  hullGrad.addColorStop(1, shadeColor(baseCol, -55));
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.moveTo(-hw + 3 * s, -hh);
  ctx.lineTo(hw - 3 * s, -hh);
  ctx.lineTo(hw, -1 * s);
  ctx.lineTo(-hw, -1 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(-hw + 4 * s, -hh + 1 * s, (hw - 4 * s) * 2, 1.8 * s);

  if (skin === 'camo') {
    ctx.fillStyle = 'rgba(20, 35, 12, 0.52)';
    ctx.beginPath(); ctx.arc(-hw * 0.35, -hh * 0.45, 4 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(hw * 0.32, -hh * 0.55, 3.5 * s, 0, Math.PI * 2); ctx.fill();
  } else if (skin === 'gold') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.fillRect(-hw * 0.4, -hh + 1, hw * 0.3, hh - 2);
  }

  if (chassisId === 'goliath' || chassisId === 'mammoth' || chassisId === 'inferno') {
    ctx.fillStyle = 'rgba(15,23,42,0.45)';
    ctx.fillRect(-hw + 1, -3 * s, (hw - 1) * 2, 3.8 * s);
  }

  if (chassisId === 'valkyrie') {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(0, 3 * s, hw * 0.95, 3.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-hw + 1, -2 * s, (hw - 1) * 2, 6.8 * s, 3.2 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    const teeth = 6;
    for (let t = 0; t < teeth; t++) {
      const off = (((t / teeth) + treadPhase) % 1) * ((hw - 2) * 2);
      ctx.fillRect(-hw + 2 + off, -2 * s, 2 * s, 1.5 * s);
    }

    ctx.fillStyle = '#94a3b8';
    const wheels = chassisId === 'viper' ? 3 : (chassisId === 'mammoth' || chassisId === 'inferno') ? 5 : 4;
    for (let w = 0; w < wheels; w++) {
      const wx = -hw + 5 * s + ((hw * 2 - 10 * s) * w) / Math.max(1, wheels - 1);
      ctx.beginPath();
      ctx.arc(wx, 1.4 * s, 1.9 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawMiniIcon(canvas, color, type) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  if (type === 'nuke') {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, -2, 6, Math.PI, 0); ctx.fill();
    ctx.fillRect(-2.5, -2, 5, 7);
  } else if (type === 'volcano' || type === 'shower' || type === 'napalm') {
    ctx.fillStyle = color;
    [[-4, -3], [4, -3], [0, 0], [-4, 4], [4, 4]].forEach(([px, py]) => {
      ctx.beginPath(); ctx.arc(px, py, 2.1, 0, Math.PI * 2); ctx.fill();
    });
  } else if (type === 'dirt' || type === 'bounce') {
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'shield') {
    ctx.strokeStyle = color; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(-6, -2.5, 12, 5);
    ctx.beginPath(); ctx.moveTo(6, -2.5); ctx.lineTo(9, 0); ctx.lineTo(6, 2.5); ctx.fill();
  }
  ctx.restore();
}

const dioramaState = {
  initialized: false,
  clouds: [],
  birds: [],
  shells: [],
  bursts: [],
  lastShot: 0
};

export function renderTitleBackground(now = performance.now()) {
  const c = document.getElementById('title-bg-canvas');
  if (!c) return;
  if (c.width !== window.innerWidth || c.height !== window.innerHeight) {
    c.width = window.innerWidth;
    c.height = window.innerHeight;
  }
  const w = c.width;
  const h = c.height;
  const ctx = c.getContext('2d');

  if (!dioramaState.initialized) {
    dioramaState.initialized = true;
    dioramaState.clouds = Array.from({ length: 5 }, (_, i) => ({
      x: (w / 4) * i,
      y: h * (0.12 + (i % 3) * 0.06),
      s: 0.7 + (i % 3) * 0.25,
      v: 14 + i * 3
    }));
    dioramaState.birds = Array.from({ length: 4 }, (_, i) => ({
      x: w * 0.15 + i * 160,
      y: h * (0.18 + (i % 2) * 0.07),
      v: 28 + i * 5
    }));
  }

  // 1. Rich Sunset / Twilight Battle Sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.32, '#1e3a8a');
  sky.addColorStop(0.62, '#d97706');
  sky.addColorStop(0.82, '#fde047');
  sky.addColorStop(1, '#14532d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // 2. Setting Sun & Volumetric Rays
  const sunX = w * 0.5;
  const sunY = h * 0.58;
  const sunG = ctx.createRadialGradient(sunX, sunY, 15, sunX, sunY, Math.max(w, h) * 0.45);
  sunG.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
  sunG.addColorStop(0.28, 'rgba(251, 191, 36, 0.45)');
  sunG.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sunG;
  ctx.beginPath();
  ctx.arc(sunX, sunY, Math.max(w, h) * 0.45, 0, Math.PI * 2);
  ctx.fill();

  // 3. Parallax Mountain Ridges
  ctx.fillStyle = 'rgba(30, 41, 59, 0.52)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 80; x += 80) {
    ctx.lineTo(x, h * 0.56 - Math.sin(x * 0.004) * 75 - Math.cos(x * 0.009) * 35);
  }
  ctx.lineTo(w, h);
  ctx.fill();

  // 4. Drifting Clouds & Flying Birds
  ctx.fillStyle = 'rgba(255, 247, 237, 0.34)';
  dioramaState.clouds.forEach(cl => {
    cl.x = (cl.x + cl.v * 0.016) % (w + 180);
    const cx = cl.x - 90;
    ctx.beginPath();
    ctx.arc(cx, cl.y, 24 * cl.s, 0, Math.PI * 2);
    ctx.arc(cx + 26 * cl.s, cl.y - 7 * cl.s, 28 * cl.s, 0, Math.PI * 2);
    ctx.arc(cx + 52 * cl.s, cl.y, 22 * cl.s, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 2;
  dioramaState.birds.forEach((b, idx) => {
    b.x = (b.x + b.v * 0.016) % (w + 80);
    const flap = Math.sin(now * 0.009 + idx) * 4.5;
    ctx.beginPath();
    ctx.moveTo(b.x - 7, b.y + flap);
    ctx.quadraticCurveTo(b.x - 2, b.y - 4, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 2, b.y - 4, b.x + 7, b.y + flap);
    ctx.stroke();
  });

  // 5. Distant Background Artillery Skirmish
  if (now - dioramaState.lastShot > 2600 && dioramaState.shells.length < 2) {
    dioramaState.lastShot = now;
    const fromLeft = Math.random() < 0.5;
    dioramaState.shells.push({
      x: fromLeft ? w * 0.14 : w * 0.86,
      y: h * 0.67,
      vx: fromLeft ? w * 0.24 : -w * 0.24,
      vy: -h * 0.42,
      trail: []
    });
  }

  dioramaState.shells = dioramaState.shells.filter(sh => {
    sh.vy += h * 0.34 * 0.016;
    sh.x += sh.vx * 0.016;
    sh.y += sh.vy * 0.016;
    sh.trail.push({ x: sh.x, y: sh.y });
    if (sh.trail.length > 18) sh.trail.shift();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    sh.trail.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sh.x, sh.y, 3.2, 0, Math.PI * 2);
    ctx.fill();

    if (sh.y >= h * 0.69) {
      dioramaState.bursts.push({ x: sh.x, y: h * 0.69, t: 0 });
      return false;
    }
    return true;
  });

  dioramaState.bursts = dioramaState.bursts.filter(b => {
    b.t += 0.028;
    const r = Math.sin(Math.min(1, b.t) * Math.PI) * 32;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - b.t);
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(b.x, b.y, Math.max(2, r), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return b.t < 1;
  });

  // 6. Foreground Rolling Hills & Spotlight Beam
  ctx.fillStyle = '#1a2e05';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 40; x += 40) {
    ctx.lineTo(x, h * 0.72 - Math.sin(x * 0.005 + 1.1) * 38);
  }
  ctx.lineTo(w, h);
  ctx.fill();

  ctx.strokeStyle = '#65a30d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = 0; x <= w + 40; x += 40) {
    const gy = h * 0.72 - Math.sin(x * 0.005 + 1.1) * 38;
    if (x === 0) ctx.moveTo(x, gy);
    else ctx.lineTo(x, gy);
  }
  ctx.stroke();

  // Center Spotlight Cone behind Hero Tank Card
  const spotG = ctx.createLinearGradient(sunX, h * 0.25, sunX, h * 0.72);
  spotG.addColorStop(0, 'rgba(254, 249, 195, 0)');
  spotG.addColorStop(0.5, 'rgba(254, 249, 195, 0.14)');
  spotG.addColorStop(1, 'rgba(190, 242, 100, 0.24)');
  ctx.fillStyle = spotG;
  ctx.beginPath();
  ctx.moveTo(sunX - 70, h * 0.25);
  ctx.lineTo(sunX + 70, h * 0.25);
  ctx.lineTo(sunX + 185, h * 0.72);
  ctx.lineTo(sunX - 185, h * 0.72);
  ctx.closePath();
  ctx.fill();
}

export function renderBattlefieldScene(canvas, game) {
  if (!canvas || !game || game.phase !== 'battle') return;
  const ctx = canvas.getContext('2d');
  const sx = canvas.width / STAGE_W;
  const sy = canvas.height / STAGE_H;

  ctx.save();
  ctx.scale(sx, sy);

  if (game.camZoom && game.camZoom !== 1) {
    ctx.translate(STAGE_W / 2, STAGE_H / 2);
    ctx.scale(game.camZoom, game.camZoom);
    ctx.translate(-game.camX, -game.camY);
  }

  // 1. Sky Gradient
  const sky = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  if (game.biome === 'desert') {
    sky.addColorStop(0, '#60a5fa'); sky.addColorStop(0.65, '#bae6fd'); sky.addColorStop(1, '#fef3c7');
  } else if (game.biome === 'mountains') {
    sky.addColorStop(0, '#3b82f6'); sky.addColorStop(0.7, '#bfdbfe'); sky.addColorStop(1, '#eff6ff');
  } else if (game.biome === 'volcano') {
    sky.addColorStop(0, '#1c1917'); sky.addColorStop(0.55, '#7c2d12'); sky.addColorStop(1, '#ea580c');
  } else if (game.biome === 'arctic') {
    sky.addColorStop(0, '#0f172a'); sky.addColorStop(0.6, '#1e3a8a'); sky.addColorStop(1, '#bae6fd');
  } else if (game.biome === 'canyon') {
    sky.addColorStop(0, '#f97316'); sky.addColorStop(0.55, '#fed7aa'); sky.addColorStop(1, '#fef3c7');
  } else {
    sky.addColorStop(0, '#60a5fa'); sky.addColorStop(0.68, '#bae6fd'); sky.addColorStop(1, '#e0f2fe');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Arctic Aurora
  if (game.biome === 'arctic') {
    const aur = ctx.createLinearGradient(0, 40, STAGE_W, 240);
    aur.addColorStop(0, 'rgba(52, 211, 153, 0.05)');
    aur.addColorStop(0.35, 'rgba(52, 211, 153, 0.28)');
    aur.addColorStop(0.7, 'rgba(56, 189, 248, 0.25)');
    aur.addColorStop(1, 'rgba(168, 85, 247, 0.05)');
    ctx.fillStyle = aur;
    ctx.beginPath();
    ctx.moveTo(0, 190);
    for (let x = 0; x <= STAGE_W; x += 60) {
      ctx.lineTo(x, 120 + Math.sin(x * 0.006 + performance.now() * 0.0008) * 44);
    }
    ctx.lineTo(STAGE_W, 260);
    ctx.lineTo(0, 260);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Moving Sun & Volumetric Glow
  const sunY = 128;
  const sunGrad = ctx.createRadialGradient(game.sunX, sunY, 12, game.sunX, sunY, 165);
  if (game.biome === 'volcano') {
    sunGrad.addColorStop(0, 'rgba(254, 215, 170, 0.96)');
    sunGrad.addColorStop(0.35, 'rgba(249, 115, 22, 0.45)');
    sunGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
  } else {
    sunGrad.addColorStop(0, 'rgba(254, 249, 195, 0.98)');
    sunGrad.addColorStop(0.32, 'rgba(253, 224, 71, 0.45)');
    sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  }
  ctx.fillStyle = sunGrad;
  ctx.beginPath(); ctx.arc(game.sunX, sunY, 165, 0, Math.PI * 2); ctx.fill();

  if (game.quality === 'high') {
    ctx.save();
    ctx.fillStyle = 'rgba(254, 249, 195, 0.09)';
    for (let r = 0; r < 5; r++) {
      const ang = 0.35 + r * 0.38;
      ctx.beginPath();
      ctx.moveTo(game.sunX, sunY);
      ctx.lineTo(game.sunX + Math.cos(ang - 0.08) * 900, sunY + Math.sin(ang - 0.08) * 900);
      ctx.lineTo(game.sunX + Math.cos(ang + 0.08) * 900, sunY + Math.sin(ang + 0.08) * 900);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Distant Parallax Landmarks
  if (game.biome === 'desert') {
    ctx.fillStyle = 'rgba(180, 130, 55, 0.58)';
    ctx.beginPath(); ctx.moveTo(110, 620); ctx.lineTo(360, 290); ctx.lineTo(610, 620); ctx.fill();
    ctx.fillStyle = 'rgba(161, 110, 42, 0.52)';
    ctx.beginPath(); ctx.moveTo(780, 620); ctx.lineTo(990, 355); ctx.lineTo(1210, 620); ctx.fill();
  } else if (game.biome === 'mountains' || game.biome === 'arctic') {
    ctx.fillStyle = 'rgba(147, 197, 253, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, 680); ctx.lineTo(300, 210); ctx.lineTo(620, 620);
    ctx.lineTo(980, 230); ctx.lineTo(1380, 650); ctx.lineTo(STAGE_W, 680);
    ctx.fill();
  } else {
    ctx.fillStyle = game.biome === 'volcano' ? 'rgba(68, 30, 18, 0.65)' : game.biome === 'canyon' ? 'rgba(194, 65, 12, 0.45)' : 'rgba(101, 163, 13, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, 680);
    for (let x = 0; x <= STAGE_W; x += 120) {
      ctx.lineTo(x, 420 - Math.sin(x * 0.005) * 115);
    }
    ctx.lineTo(STAGE_W, 680);
    ctx.fill();
  }

  // 4. Clouds & Birds
  ctx.fillStyle = game.biome === 'volcano' ? 'rgba(68, 64, 60, 0.55)' : 'rgba(255, 255, 255, 0.78)';
  game.clouds.forEach(c => {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 26 * c.scale, 0, Math.PI * 2);
    ctx.arc(c.x + 28 * c.scale, c.y - 8 * c.scale, 30 * c.scale, 0, Math.PI * 2);
    ctx.arc(c.x + 56 * c.scale, c.y, 24 * c.scale, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 2;
  game.birds.forEach(b => {
    const flap = Math.sin(b.wing) * 5;
    ctx.beginPath();
    ctx.moveTo(b.x - 8, b.y + flap);
    ctx.quadraticCurveTo(b.x - 3, b.y - 4, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 3, b.y - 4, b.x + 8, b.y + flap);
    ctx.stroke();
  });

  // 5. Pine Trees
  game.trees.forEach(t => {
    const gy = game.terrain[Math.floor(t.x)];
    const sc = t.scale;
    ctx.fillStyle = (game.biome === 'mountains' || game.biome === 'arctic') ? '#e2e8f0' : '#365314';
    ctx.beginPath();
    ctx.moveTo(t.x, gy - 34 * sc);
    ctx.lineTo(t.x - 12 * sc, gy + 2);
    ctx.lineTo(t.x + 12 * sc, gy + 2);
    ctx.closePath();
    ctx.fill();
  });

  // 6. Destructible 2.5D Terrain
  ctx.beginPath();
  ctx.moveTo(0, STAGE_H);
  for (let x = 0; x < STAGE_W; x += 2) {
    ctx.lineTo(x, game.terrain[x]);
  }
  ctx.lineTo(STAGE_W, STAGE_H);
  ctx.closePath();

  const terrGrad = ctx.createLinearGradient(0, 220, 0, STAGE_H);
  if (game.biome === 'mountains' || game.biome === 'arctic') {
    terrGrad.addColorStop(0, '#ffffff'); terrGrad.addColorStop(0.55, '#e2e8f0'); terrGrad.addColorStop(1, '#94a3b8');
  } else if (game.biome === 'desert') {
    terrGrad.addColorStop(0, '#eab308'); terrGrad.addColorStop(0.5, '#ca8a04'); terrGrad.addColorStop(1, '#854d0e');
  } else if (game.biome === 'volcano') {
    terrGrad.addColorStop(0, '#44403c'); terrGrad.addColorStop(0.55, '#292524'); terrGrad.addColorStop(1, '#9a3412');
  } else if (game.biome === 'canyon') {
    terrGrad.addColorStop(0, '#ea580c'); terrGrad.addColorStop(0.5, '#c2410c'); terrGrad.addColorStop(1, '#7c2d12');
  } else {
    terrGrad.addColorStop(0, '#65a30d'); terrGrad.addColorStop(0.45, '#4d7c0f'); terrGrad.addColorStop(1, '#365314');
  }
  ctx.fillStyle = terrGrad;
  ctx.fill();

  if (game.quality !== 'low') {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    for (let sy = 360; sy < STAGE_H; sy += 72) {
      ctx.fillRect(0, sy, STAGE_W, 24);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    (game.fossils || []).forEach(fs => {
      ctx.beginPath();
      ctx.arc(fs.x, fs.y, fs.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  ctx.strokeStyle = (game.biome === 'mountains' || game.biome === 'arctic') ? '#cbd5e1'
    : game.biome === 'desert' ? '#fef08a'
    : game.biome === 'volcano' ? '#f97316'
    : game.biome === 'canyon' ? '#fdba74'
    : '#84cc16';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = 0; x < STAGE_W; x += 2) {
    if (x === 0) ctx.moveTo(x, game.terrain[x]);
    else ctx.lineTo(x, game.terrain[x]);
  }
  ctx.stroke();

  if (game.quality !== 'low' && game.craters.length > 0) {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 4.5;
    game.craters.forEach(cr => {
      const x0 = Math.max(0, cr.x - cr.r);
      const x1 = Math.min(STAGE_W - 1, cr.x + cr.r);
      ctx.beginPath();
      for (let x = x0; x <= x1; x += 2) {
        if (x === x0) ctx.moveTo(x, game.terrain[x]);
        else ctx.lineTo(x, game.terrain[x]);
      }
      ctx.stroke();
    });
  }

  // 6.5 Mid-Air Portals, Bumpers & Supply Crates
  (game.portals || []).forEach((pt, idx) => {
    ctx.save();
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r + Math.sin(performance.now() * 0.006 + idx) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = pt.color + '28';
    ctx.fill();
    ctx.restore();
  });

  (game.bumpers || []).forEach(bmp => {
    ctx.save();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bmp.x, bmp.y, bmp.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = "900 11px 'Arial Black', sans-serif";
    ctx.textAlign = 'center';
    ctx.fillText('1.5×', bmp.x, bmp.y + 4);
    ctx.restore();
  });

  game.crates.forEach(cr => {
    ctx.save();
    if (!cr.landed) {
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y - 26, 14, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cr.x - 13, cr.y - 26); ctx.lineTo(cr.x - 7, cr.y - 14);
      ctx.moveTo(cr.x + 13, cr.y - 26); ctx.lineTo(cr.x + 7, cr.y - 14);
      ctx.stroke();
    }
    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.fillRect(cr.x - 10, cr.y - 16, 20, 16);
    ctx.strokeRect(cr.x - 10, cr.y - 16, 20, 16);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 11px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('+', cr.x, cr.y - 4);
    ctx.restore();
  });

  // 7. Dotted Ballistic Aiming Guide + Sling-Pull Callout
  const activeP = game.players[game.turnIdx];
  if (activeP && activeP.hp > 0 && game.projectiles.length === 0) {
    const bLen = (activeP.chassis === 'longbow' || activeP.chassis === 'spectre' ? 28 : 21) * activeP.scale;
    if (activeP.lastAim && (activeP.lastAim.angle !== activeP.angle || activeP.lastAim.power !== activeP.power)) {
      const gRad = (activeP.lastAim.angle * Math.PI) / 180;
      const gSpd = (activeP.lastAim.power / 100) * V_MAX * activeP.pwrMult;
      let gx = activeP.x + Math.cos(gRad) * bLen;
      let gy = activeP.y - 10 * activeP.scale - Math.sin(gRad) * bLen;
      let gvx = Math.cos(gRad) * gSpd;
      let gvy = -Math.sin(gRad) * gSpd;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let d = 0; d < 14; d++) {
        gvx += game.wind * 0.45 * 0.045;
        gvy += GRAVITY * 0.045;
        gx += gvx * 0.045;
        gy += gvy * 0.045;
        ctx.beginPath(); ctx.arc(gx, gy, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    const rad = (activeP.angle * Math.PI) / 180;
    const spd = (activeP.power / 100) * V_MAX * activeP.pwrMult;
    let ax = activeP.x + Math.cos(rad) * bLen;
    let ay = activeP.y - 10 * activeP.scale - Math.sin(rad) * bLen;
    let avx = Math.cos(rad) * spd;
    let avy = -Math.sin(rad) * spd;
    const eagleSight = activeP.overdriveActive && activeP.chassis === 'longbow';
    const dots = eagleSight ? 38 : (16 + (activeP.sightBonus || 0) * 6);
    ctx.fillStyle = eagleSight ? '#38bdf8' : 'rgba(255,255,255,0.88)';
    for (let d = 0; d < dots; d++) {
      avx += game.wind * 0.45 * 0.045;
      avy += GRAVITY * 0.045;
      ax += avx * 0.045;
      ay += avy * 0.045;
      ctx.beginPath(); ctx.arc(ax, ay, eagleSight ? 2.8 : 2.3, 0, Math.PI * 2); ctx.fill();
    }

    if (game.aimDrag) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(activeP.x, activeP.y - 10 * activeP.scale);
      ctx.lineTo(game.aimDrag.x, game.aimDrag.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const bx = Math.max(70, Math.min(STAGE_W - 70, game.aimDrag.x));
      const by = Math.max(50, game.aimDrag.y - 26);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(bx - 56, by - 14, 112, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = "900 12px 'Segoe UI', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(activeP.angle)}° · ${Math.round(activeP.power)}%`, bx, by + 2);
      ctx.restore();
    }
  }

  // 8. Tanks, Shields, Emotes & HP Bars
  game.players.forEach(p => {
    if (p.hp <= 0) return;
    const recoilShift = (p.recoil || 0) * 3.5;
    const rad = (p.angle * Math.PI) / 180;
    drawTankPreview(
      ctx,
      p.x - Math.cos(rad) * recoilShift,
      p.y,
      p.color,
      p.chassis,
      p.angle,
      p.scale,
      p.skin || 'standard',
      p.slopeRad || 0,
      p.bounceY || 0,
      p.treadPhase || 0
    );

    if (p.shieldHp > 0) {
      ctx.save();
      ctx.strokeStyle = p.shieldColor;
      ctx.fillStyle = p.shieldColor + '28';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 6 * p.scale, 26 * p.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (p.idx === game.turnIdx) {
      const bob = Math.sin(performance.now() * 0.008) * 4;
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 34 * p.scale + bob);
      ctx.lineTo(p.x - 6, p.y - 44 * p.scale + bob);
      ctx.lineTo(p.x + 6, p.y - 44 * p.scale + bob);
      ctx.closePath();
      ctx.fill();
    }

    const em = game.emotes.find(e => e.idx === p.idx);
    if (em) {
      ctx.save();
      ctx.font = 'bold 12px Segoe UI, sans-serif';
      const tw = ctx.measureText(em.text).width + 16;
      const bx = p.x - tw / 2;
      const by = p.y - 66 * p.scale;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.textAlign = 'center';
      ctx.fillText(em.text, p.x, by + 15);
      ctx.restore();
    }

    const bw = 34;
    const pct = Math.max(0, p.hp / p.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(p.x - bw / 2, p.y + 9, bw, 4.5);
    ctx.fillStyle = pct > 0.5 ? '#22c55e' : pct > 0.25 ? '#eab308' : '#ef4444';
    ctx.fillRect(p.x - bw / 2 + 0.5, p.y + 9.5, (bw - 1) * pct, 3.5);
  });

  // 9. Projectiles & Trails
  game.projectiles.forEach(proj => {
    if (proj.trail.length > 1) {
      ctx.strokeStyle = proj.weap.type === 'laser' ? '#22d3ee' : 'rgba(255,255,255,0.6)';
      ctx.lineWidth = proj.weap.type === 'laser' ? 3.5 : 2;
      ctx.beginPath();
      proj.trail.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }
    ctx.fillStyle = proj.weap.color || '#111827';
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.weap.type === 'nuke' ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // 10. Shockwaves & Explosions
  (game.shockwaves || []).forEach(sw => {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${(sw.life / sw.maxLife) * 0.65})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  game.explosions.forEach(ex => {
    const p = ex.t / ex.dur;
    const r = ex.maxR * Math.sin(p * Math.PI);
    ctx.save();
    ctx.globalAlpha = 1 - p;
    const g = ctx.createRadialGradient(ex.x, ex.y, 2, ex.x, ex.y, Math.max(4, r));
    if (ex.isDirt) {
      g.addColorStop(0, '#bef264'); g.addColorStop(1, '#365314');
    } else {
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#fde047'); g.addColorStop(0.7, '#f97316'); g.addColorStop(1, '#dc2626');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(ex.x, ex.y, Math.max(4, r), 0, Math.PI * 2); ctx.fill();
    if (ex.isNuke) {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.55)';
      ctx.fillRect(ex.x - r * 0.25, ex.y - r * 1.4, r * 0.5, r * 1.4);
      ctx.beginPath(); ctx.arc(ex.x, ex.y - r * 1.45, r * 0.65, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  });

  // 11. Particles & Floating Popups
  game.particles.forEach(pt => {
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  });
  ctx.globalAlpha = 1;

  ctx.font = "900 17px 'Arial Black', Arial, sans-serif";
  ctx.textAlign = 'center';
  game.floatingTexts.forEach(ft => {
    ctx.save();
    ctx.globalAlpha = Math.min(1, ft.life / 0.4);
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 3.5;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  });

  // 12. Sudden Death Hazard + Rain & Snowfall
  if (game.hazardY < STAGE_H) {
    ctx.save();
    ctx.fillStyle = (game.biome === 'volcano' || game.biome === 'desert') ? 'rgba(234, 88, 12, 0.55)' : 'rgba(14, 165, 233, 0.5)';
    ctx.fillRect(0, game.hazardY, STAGE_W, STAGE_H - game.hazardY);
    ctx.strokeStyle = (game.biome === 'volcano' || game.biome === 'desert') ? '#fde047' : '#bae6fd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, game.hazardY);
    ctx.lineTo(STAGE_W, game.hazardY);
    ctx.stroke();
    ctx.restore();
  }

  if (game.weather === 'rain') {
    ctx.strokeStyle = 'rgba(219, 234, 254, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    game.weatherParticles.forEach(wp => {
      ctx.moveTo(wp.x, wp.y);
      ctx.lineTo(wp.x + game.wind * 0.08, wp.y + 13);
    });
    ctx.stroke();

    ctx.strokeStyle = 'rgba(219, 234, 254, 0.55)';
    game.splashRings.forEach(sr => {
      ctx.beginPath(); ctx.ellipse(sr.x, sr.y, sr.r, sr.r * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
    });
  } else if (game.weather === 'snow') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    game.weatherParticles.forEach(wp => {
      ctx.beginPath(); ctx.arc(wp.x, wp.y, 2.5, 0, Math.PI * 2); ctx.fill();
    });
  }

  ctx.restore();
}