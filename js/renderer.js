// js/renderer.js — Web Audio synthesizer, live title diorama, and 2.5D tank/battlefield rendering

export const sfx = {
  enabled: true,
  ctx: null,
  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },
  tone(freq, type = "sine", dur = 0.12, gainVal = 0.08, slideTo = null) {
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
    filter.type = "lowpass";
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
    this.tone(540, "triangle", 0.05, 0.06, 760);
  },
  fire(heavy = false) {
    this.noise(heavy ? 0.28 : 0.16, heavy ? 0.18 : 0.12, heavy ? 650 : 1100);
    this.tone(heavy ? 140 : 210, "sawtooth", heavy ? 0.22 : 0.12, 0.09, 48);
  },
  boom(scale = 1) {
    const s = Math.max(0.5, Math.min(2.2, scale));
    this.noise(0.32 * s, Math.min(0.26, 0.14 * s), 520 / Math.sqrt(s));
    this.tone(95 / Math.sqrt(s), "sine", 0.28 * s, Math.min(0.18, 0.1 * s), 32);
  },
  big(scale = 1.6) {
    this.boom(Math.max(1.4, scale));
    setTimeout(() => this.noise(0.45, 0.16, 360), 60);
  },
  clang() {
    this.tone(920, "square", 0.09, 0.07, 480);
    this.tone(1380, "triangle", 0.12, 0.06, 740);
  },
  fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, "triangle", 0.18, 0.08), idx * 95);
    });
  }
};

export function renderTitleBackground(ctx, w, h, now = performance.now()) {
  const t = now * 0.001;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#10203a");
  sky.addColorStop(0.52, "#355c82");
  sky.addColorStop(0.82, "#d98a4e");
  sky.addColorStop(1, "#273624");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sun glow
  const sunX = w * 0.72;
  const sunY = h * 0.56;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, Math.max(w, h) * 0.35);
  sunGlow.addColorStop(0, "rgba(255, 232, 175, 0.85)");
  sunGlow.addColorStop(0.35, "rgba(255, 168, 88, 0.28)");
  sunGlow.addColorStop(1, "rgba(255, 168, 88, 0)");
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // Drifting clouds
  ctx.fillStyle = "rgba(255, 245, 230, 0.14)";
  for (let i = 0; i < 6; i++) {
    const cx = (((i * 310 + t * (10 + i * 2.5)) % (w + 260)) - 130);
    const cy = h * (0.12 + (i % 3) * 0.09);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 85 + (i % 2) * 30, 18 + (i % 3) * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far ridge
  ctx.fillStyle = "#2b3b4e";
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 40; x += 40) {
    const y = h * 0.63 + Math.sin(x * 0.0045 + 0.8) * 36 + Math.cos(x * 0.011) * 16;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Mid ridge
  ctx.fillStyle = "#394834";
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 32; x += 32) {
    const y = h * 0.73 + Math.sin(x * 0.0065 + 2.1) * 28 + Math.sin(x * 0.017) * 10;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Foreground hill
  ctx.fillStyle = "#1c2a1b";
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 24; x += 24) {
    const y = h * 0.84 + Math.cos(x * 0.005) * 18;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Distant artillery tracer arcs
  const cycle = (t * 0.35) % 1;
  const arcX = w * (0.14 + cycle * 0.24);
  const arcY = h * 0.72 - Math.sin(cycle * Math.PI) * 75;
  ctx.fillStyle = "rgba(255, 195, 95, 0.75)";
  ctx.beginPath();
  ctx.arc(arcX, arcY, 3, 0, Math.PI * 2);
  ctx.fill();
}

export function drawTank(ctx, tank, opts = {}) {
  if (!tank || !tank.alive) return;
  const {
    x = tank.x,
    y = tank.y,
    tilt = tank.tilt || 0,
    angle = tank.angle || 45,
    facing = tank.facing || 1,
    scale = 1,
    now = performance.now()
  } = opts;

  const primary = tank.color || "#3d7a37";
  const bounce = Math.sin(now * 0.006 + (tank.id || 0)) * 1.4;

  ctx.save();
  ctx.translate(x, y + bounce);
  ctx.scale(scale, scale);

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(0, 4, 24, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(tilt);

  // Turret barrel
  ctx.save();
  ctx.translate(0, -13);
  const rad = (-angle * Math.PI) / 180;
  ctx.rotate(rad);
  ctx.fillStyle = "#2b3036";
  ctx.strokeStyle = "#111518";
  ctx.lineWidth = 2;
  ctx.fillRect(0, -3.5, 25, 7);
  ctx.strokeRect(0, -3.5, 25, 7);
  ctx.fillStyle = primary;
  ctx.fillRect(18, -4.5, 7, 9);
  ctx.strokeRect(18, -4.5, 7, 9);
  ctx.restore();

  // Turret dome
  ctx.fillStyle = primary;
  ctx.strokeStyle = "#111612";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-10, -20, 20, 10, 4);
  ctx.fill();
  ctx.stroke();

  // Hull
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(-19, -11, 38, 9, 3);
  ctx.fill();
  ctx.stroke();

  // Treads
  ctx.fillStyle = "#1d2227";
  ctx.beginPath();
  ctx.roundRect(-21, -4, 42, 8, 4);
  ctx.fill();
  ctx.stroke();

  // Animated tread rollers
  const offset = ((now * 0.02 * (tank.moveDir || 0)) % 7 + 7) % 7;
  ctx.fillStyle = "#56606b";
  for (let rx = -15 + offset; rx <= 15; rx += 7) {
    ctx.beginPath();
    ctx.arc(rx, 0, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Shield bubble if active
  if ((tank.shield || 0) > 0) {
    ctx.save();
    ctx.translate(x, y - 6);
    ctx.strokeStyle = "rgba(96, 205, 255, 0.75)";
    ctx.fillStyle = "rgba(96, 205, 255, 0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 28 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Name & HP bar above tank
  if (opts.showHud !== false) {
    const barW = 44;
    const hpRatio = Math.max(0, Math.min(1, (tank.hp || 0) / Math.max(1, tank.maxHp || 100)));
    ctx.save();
    ctx.translate(x, y - 34);
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`${tank.name || "Tank"} (${Math.max(0, Math.round(tank.hp || 0))})`, 0, -6);

    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fillRect(-barW / 2, -2, barW, 5);
    ctx.fillStyle = hpRatio > 0.45 ? "#38d96b" : hpRatio > 0.2 ? "#f5b82e" : "#ef4444";
    ctx.fillRect(-barW / 2, -2, barW * hpRatio, 5);
    ctx.restore();
  }
}

export function drawBattlefield(ctx, state, now = performance.now()) {
  if (!state) return;
  const W = state.W || 1440;
  const H = state.H || 810;

  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#192d4a");
  sky.addColorStop(0.55, "#46759e");
  sky.addColorStop(1, "#9cc2d9");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Wind indicator ribbon
  const wind = state.wind || 0;
  ctx.save();
  ctx.fillStyle = "rgba(12, 20, 30, 0.55)";
  ctx.beginPath();
  ctx.roundRect(W / 2 - 84, 14, 168, 26, 13);
  ctx.fill();
  ctx.fillStyle = "#f4f7fb";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  const windArrow = Math.abs(wind) < 0.2 ? "CALM" : wind > 0 ? `WIND → ${wind.toFixed(1)}` : `← WIND ${Math.abs(wind).toFixed(1)}`;
  ctx.fillText(windArrow, W / 2, 31);
  ctx.restore();

  // Destructible terrain
  const terrain = state.terrain;
  if (Array.isArray(terrain) && terrain.length > 0) {
    const grad = ctx.createLinearGradient(0, H * 0.45, 0, H);
    grad.addColorStop(0, "#4c7a34");
    grad.addColorStop(0.12, "#6d4c2f");
    grad.addColorStop(1, "#2c1e14");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x < terrain.length; x++) {
      ctx.lineTo(x, terrain[x]);
    }
    ctx.lineTo(terrain.length - 1, H);
    ctx.closePath();
    ctx.fill();

    // Top grass/crust edge
    ctx.strokeStyle = "#76b843";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x < terrain.length; x++) {
      if (x === 0) ctx.moveTo(x, terrain[x]);
      else ctx.lineTo(x, terrain[x]);
    }
    ctx.stroke();
  }

  // Sudden death lava / rising water
  if (state.suddenDeath && typeof state.waterLevel === "number") {
    ctx.fillStyle = "rgba(255, 78, 25, 0.68)";
    ctx.fillRect(0, state.waterLevel, W, Math.max(0, H - state.waterLevel));
  }

  // Mid-air modifiers (portals / bumpers)
  if (Array.isArray(state.modifiers)) {
    for (const m of state.modifiers) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.strokeStyle = m.type === "portal" ? "#a855f7" : "#facc15";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, m.r || 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Aiming trajectory preview for active tank
  const active = state.tanks && state.tanks[state.activeIdx];
  if (active && active.alive && active.isLocal && !state.busy) {
    const rad = (-active.angle * Math.PI) / 180;
    const speed = ((active.power || 50) / 100) * (state.vMax || 890);
    let px = active.x + Math.cos(rad) * 24;
    let py = active.y - 13 + Math.sin(rad) * 24;
    let vx = Math.cos(rad) * speed;
    let vy = Math.sin(rad) * speed;
    const g = state.gravity || 420;
    const wAcc = (state.wind || 0) * 14;

    for (let i = 0; i < 18; i++) {
      vx += wAcc * 0.04;
      vy += g * 0.04;
      px += vx * 0.04;
      py += vy * 0.04;
      if (i % 2 === 0) {
        ctx.fillStyle = `rgba(255, 240, 150, ${Math.max(0.15, 0.85 - i * 0.04)})`;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Tanks
  if (Array.isArray(state.tanks)) {
    for (const t of state.tanks) {
      drawTank(ctx, t, { now });
    }
  }

  // Projectiles
  if (Array.isArray(state.projectiles)) {
    for (const p of state.projectiles) {
      ctx.save();
      ctx.fillStyle = p.color || "#ffcf48";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius || 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Particles / explosions
  if (Array.isArray(state.particles)) {
    for (const pt of state.particles) {
      const alpha = Math.max(0, Math.min(1, pt.life / (pt.maxLife || 1)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color || "#ff922b";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size || 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
