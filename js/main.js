import {
  STAGE_W, STAGE_H, GRAVITY, V_MAX,
  DEFAULT_COLORS, SWATCH_COLORS, CHASSIS_CATALOG, TROPHY_ROAD,
  getLeagueLabel, ARMOR_SKINS, CAREER_MEDALS, BOUNTY_TEMPLATES,
  PERM_UPGRADES, WEAPONS, SHOP_ITEMS,
  hashPassword, getRankTitle, loadAllProfiles,
  getActiveSessionUser, setActiveSessionUser,
  ensureProfileDefaults, getOrCreateProfile, persistProfile
} from './catalogs.js';
import { NetBus } from './network.js';
import {
  sfx, drawTankPreview, drawMiniIcon,
  renderTitleBackground, renderBattlefieldScene
} from './renderer.js';

/* ==================== SAFE DOM HELPERS ==================== */
const $ = id => document.getElementById(id);
const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
const setText = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
const setHidden = (id, hide) => { const el = $(id); if (el) el.classList.toggle('hidden', Boolean(hide)); };

let toastTimer = null;
function showToast(msg) {
  const el = $('toast-banner');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

function copyTextSafe(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return true;
  } catch {
    return false;
  }
}

function vibrateSafe(pattern) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch {}
}

/* ==================== STATE ==================== */
const PUBLIC_TOPIC = 'tanks2026/public-lobbies-v8';
let roster = [];
let game = null;
let hangarTargetIdx = -1;
let authMode = 'login';
let roundSyncRetryTimer = null;
let turnSyncFallbackTimer = null;

const savedSessionKey = getActiveSessionUser();
let primaryProfile = savedSessionKey ? getOrCreateProfile(savedSessionKey, 0) : getOrCreateProfile('Player 1', 0);

const net = {
  active: false,
  status: 'offline',
  isHost: false,
  hasSyncedLobby: false,
  roomCode: '',
  roomTopic: '',
  roomHandler: null,
  myPlayerIdx: 0,
  remoteGuests: new Map(),
  seenIds: [],
  seq: 0,
  connectTimer: null,
  announceTimer: null,
  heartbeatTimer: null,
  watchdogTimer: null,
  lastHostPing: 0,
  publicHandler: null,
  publicRooms: new Map()
};

function showScreen(id) {
  ['title-screen', 'browser-screen', 'lobby-screen', 'local-screen', 'loading-screen', 'shop-screen', 'battle-screen'].forEach(s => {
    setHidden(s, s !== id);
  });
}

function recordCareerStat(playerName, playerIdx, statType, amount) {
  const prof = getOrCreateProfile(playerName, playerIdx);
  if (statType === 'dmg') {
    prof.totalDamage = (prof.totalDamage || 0) + amount;
    const b = prof.daily.items.find(x => x.id === 'b_dmg');
    if (b) b.prog += amount;
  } else if (statType === 'kills') {
    prof.kills = (prof.kills || 0) + amount;
    const b = prof.daily.items.find(x => x.id === 'b_kills');
    if (b) b.prog += amount;
  } else if (statType === 'wins') {
    prof.wins = (prof.wins || 0) + amount;
    const b = prof.daily.items.find(x => x.id === 'b_wins');
    if (b) b.prog += amount;
  } else if (statType === 'longHits') {
    prof.longHits = (prof.longHits || 0) + amount;
  } else if (statType === 'crates') {
    prof.cratesCollected = (prof.cratesCollected || 0) + amount;
    const b = prof.daily.items.find(x => x.id === 'b_crates');
    if (b) b.prog += amount;
  }

  CAREER_MEDALS.forEach(m => {
    if (!prof.unlockedMedals.includes(m.id) && m.check(prof)) {
      prof.unlockedMedals.push(m.id);
      CHASSIS_CATALOG.forEach(c => {
        if (c.medalReq === m.id && !prof.unlockedChassis.includes(c.id)) {
          prof.unlockedChassis.push(c.id);
        }
      });
      showToast(`🏅 Medal Unlocked: ${m.name}! (${m.rewardText})`);
    }
  });

  persistProfile(prof);
  if (prof.name.toLowerCase() === primaryProfile.name.toLowerCase()) {
    primaryProfile = prof;
  }
}

/* ==================== ACCOUNT UI, TROPHY ROAD, BOUNTIES & AUTH ==================== */
function refreshTitleProfileCard() {
  ensureProfileDefaults(primaryProfile, 0);
  const isLoggedIn = Boolean(primaryProfile && primaryProfile.passwordHash && getActiveSessionUser() === primaryProfile.name.trim().toLowerCase());
  setText('cmd-display-name', primaryProfile.name);
  setText('cmd-auth-badge', isLoggedIn ? '🔒 SIGNED IN' : '🔓 GUEST');
  setText('cmd-rank-badge', getRankTitle(primaryProfile.wins || 0, primaryProfile.kills || 0));
  setText('cmd-league-badge', `${getLeagueLabel(primaryProfile.trophies || 0)} · ${primaryProfile.trophies || 0} 🏆`);
  setText('cmd-career-line', `$${(primaryProfile.cash || 20000).toLocaleString()} · ${primaryProfile.wins || 0} Wins · ${primaryProfile.kills || 0} Kills`);
  setHidden('btn-logout-account', !isLoggedIn);

  const dot = $('cmd-color-dot');
  if (dot) dot.style.background = primaryProfile.color;
  const ch = CHASSIS_CATALOG.find(c => c.id === (primaryProfile.chassis || 'm26')) || CHASSIS_CATALOG[0];
  setText('cmd-chassis-label', ch.name);
  setText('cmd-cash-label', isLoggedIn ? 'Account Protected' : 'Log in to protect');

  renderSavedProfilePills();
}

function renderSavedProfilePills() {
  const bar = $('saved-profiles-bar');
  if (!bar) return;
  const all = Object.values(loadAllProfiles());
  bar.innerHTML = '';
  all.slice(0, 6).forEach(prof => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900/85 hover:bg-slate-800 border border-slate-600/70 text-[10px] font-black text-slate-100 cursor-pointer';
    const lock = prof.passwordHash ? '🔒' : '';
    btn.innerHTML = `<span class="w-2.5 h-2.5 rounded-full inline-block" style="background:${prof.color}"></span><span>${lock}${prof.name}</span>`;
    btn.addEventListener('click', () => {
      sfx.click();
      if (prof.passwordHash && getActiveSessionUser() !== prof.name.trim().toLowerCase()) {
        openAuthModal('login', prof.name);
        return;
      }
      primaryProfile = getOrCreateProfile(prof.name, 0);
      refreshTitleProfileCard();
    });
    bar.appendChild(btn);
  });
}

function openTrophyRoadModal() {
  ensureProfileDefaults(primaryProfile, 0);
  const t = primaryProfile.trophies || 0;
  setText('trophy-road-sub', `Current League: ${getLeagueLabel(t)} (${t} Trophies) · Win matches (+30 🏆) to unlock rewards!`);
  const list = $('trophy-road-list');
  if (list) {
    list.innerHTML = '';
    TROPHY_ROAD.forEach(step => {
      const reached = t >= step.trophies;
      const claimed = (primaryProfile.claimedTrophies || []).includes(step.trophies);
      const row = document.createElement('div');
      row.className = `flex items-center justify-between gap-2 rounded-xl p-3 border text-xs ${reached ? 'bg-amber-500/15 border-amber-400/60' : 'bg-slate-900/80 border-slate-700/60 opacity-80'}`;
      row.innerHTML = `
        <div>
          <div class="font-black text-white">${step.league} <span class="text-amber-300">(${step.trophies} 🏆)</span></div>
          <div class="text-[11px] font-semibold text-slate-300">${step.desc} · Reward: +$${step.rewardCash.toLocaleString()}</div>
        </div>
        <button type="button" class="px-3 py-1.5 rounded-lg font-black text-[11px] cursor-pointer ${claimed ? 'bg-slate-700 text-slate-400' : reached ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-slate-800 text-slate-400'}">
          ${claimed ? 'CLAIMED ✓' : reached ? `CLAIM $${step.rewardCash.toLocaleString()}` : `🔒 ${step.trophies} 🏆`}
        </button>
      `;
      row.querySelector('button').addEventListener('click', () => {
        if (!reached || claimed) return;
        sfx.click();
        primaryProfile.claimedTrophies.push(step.trophies);
        primaryProfile.cash = (primaryProfile.cash || 20000) + step.rewardCash;
        persistProfile(primaryProfile);
        refreshTitleProfileCard();
        openTrophyRoadModal();
        showToast(`${step.league} Reward Claimed! +$${step.rewardCash.toLocaleString()}`);
      });
      list.appendChild(row);
    });
  }
  setHidden('trophy-modal', false);
}

function openBountiesModal() {
  ensureProfileDefaults(primaryProfile, 0);
  renderBountiesModal();
  setHidden('bounties-modal', false);
}

function renderBountiesModal() {
  const bList = $('daily-bounties-list');
  if (bList) {
    bList.innerHTML = '';
    primaryProfile.daily.items.forEach(item => {
      const tpl = BOUNTY_TEMPLATES.find(t => t.id === item.id) || BOUNTY_TEMPLATES[0];
      const pct = Math.min(100, Math.round((item.prog / tpl.target) * 100));
      const done = item.prog >= tpl.target;
      const row = document.createElement('div');
      row.className = 'bg-slate-900/90 border border-slate-700/70 rounded-xl p-2.5 text-[11px] space-y-1.5';
      row.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="font-black text-white">${tpl.title}</div>
            <div class="text-[10px] font-semibold text-slate-300">${tpl.desc} (${Math.min(tpl.target, item.prog)}/${tpl.target})</div>
          </div>
          <button type="button" class="px-2.5 py-1 rounded-lg font-black text-[10.5px] cursor-pointer ${item.claimed ? 'bg-slate-700 text-slate-400' : done ? 'bg-emerald-600 text-white animate-pulse' : 'bg-slate-800 text-amber-300'}">
            ${item.claimed ? 'CLAIMED ✓' : done ? `CLAIM $${tpl.reward.toLocaleString()}` : `$${tpl.reward.toLocaleString()}`}
          </button>
        </div>
        <div class="w-full h-2 bg-slate-950 rounded-full overflow-hidden">
          <div class="h-full bg-lime-500" style="width:${pct}%"></div>
        </div>
      `;
      row.querySelector('button').addEventListener('click', () => {
        if (!done || item.claimed) return;
        sfx.click();
        item.claimed = true;
        primaryProfile.cash = (primaryProfile.cash || 20000) + tpl.reward;
        persistProfile(primaryProfile);
        refreshTitleProfileCard();
        renderBountiesModal();
        showToast(`Bounty Claimed! +$${tpl.reward.toLocaleString()}`);
      });
      bList.appendChild(row);
    });
  }

  const mList = $('career-medals-list');
  if (mList) {
    mList.innerHTML = '';
    CAREER_MEDALS.forEach(m => {
      const unlocked = (primaryProfile.unlockedMedals || []).includes(m.id) || m.check(primaryProfile);
      const row = document.createElement('div');
      row.className = `flex items-center justify-between gap-2 rounded-xl p-2.5 border text-[11px] ${unlocked ? 'bg-amber-500/15 border-amber-400/60' : 'bg-slate-900/75 border-slate-700/60 opacity-80'}`;
      row.innerHTML = `
        <div>
          <div class="font-black text-white">${unlocked ? '🏅' : '🔒'} ${m.name}</div>
          <div class="text-[10px] font-semibold text-slate-300">${m.desc} · <span class="text-emerald-400">${m.rewardText}</span></div>
        </div>
        <span class="px-2 py-0.5 rounded font-black text-[10px] ${unlocked ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'}">${unlocked ? 'UNLOCKED' : 'LOCKED'}</span>
      `;
      mList.appendChild(row);
    });
  }
}

function openAuthModal(mode = 'login', prefill = '') {
  authMode = mode;
  setHidden('auth-error-msg', true);
  const u = $('auth-username');
  const p = $('auth-password');
  if (u) u.value = prefill || (primaryProfile?.passwordHash ? primaryProfile.name : '');
  if (p) p.value = '';
  updateAuthTabs();
  setHidden('auth-modal', false);
}

function updateAuthTabs() {
  const isReg = authMode === 'register';
  const tl = $('tab-auth-login');
  const tr = $('tab-auth-register');
  if (tl) tl.className = isReg ? 'py-1.5 rounded-lg text-slate-300 cursor-pointer' : 'py-1.5 rounded-lg bg-emerald-600 text-white cursor-pointer';
  if (tr) tr.className = isReg ? 'py-1.5 rounded-lg bg-emerald-600 text-white cursor-pointer' : 'py-1.5 rounded-lg text-slate-300 cursor-pointer';
  setText('auth-pass-label', isReg ? 'CREATE PASSWORD (MIN 4 CHARS)' : 'PASSWORD');
  setHidden('auth-register-color-wrap', !isReg);
  setText('btn-auth-submit', isReg ? 'CREATE ACCOUNT & LOG IN' : 'LOG IN');
}

function showAuthError(msg) {
  const el = $('auth-error-msg');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function submitAuthForm() {
  const username = ($('auth-username')?.value || '').trim();
  const password = $('auth-password')?.value || '';
  if (username.length < 2) { showAuthError('Username must be at least 2 characters.'); return; }
  if (password.length < 4) { showAuthError('Password must be at least 4 characters.'); return; }

  const all = loadAllProfiles();
  const key = username.toLowerCase();
  const hash = await hashPassword(username, password);

  if (authMode === 'register') {
    if (all[key] && all[key].passwordHash) {
      showAuthError('That username is already registered! Switch to Log In.');
      return;
    }
    const col = $('auth-reg-color')?.value || DEFAULT_COLORS[0];
    const prof = ensureProfileDefaults(all[key] ? { ...all[key], name: username, passwordHash: hash } : {
      name: username,
      passwordHash: hash,
      color: col,
      cash: 20000,
      wins: 0,
      kills: 0
    }, 0);
    persistProfile(prof);
    setActiveSessionUser(username);
    primaryProfile = prof;
    setHidden('auth-modal', true);
    refreshTitleProfileCard();
    showToast(`Account created! Welcome, Commander ${prof.name}!`);
  } else {
    const existing = all[key];
    if (!existing) {
      showAuthError('Account not found. Switch to "Create Account" to register it.');
      return;
    }
    if (!existing.passwordHash) {
      existing.passwordHash = hash;
      persistProfile(existing);
    } else if (existing.passwordHash !== hash) {
      showAuthError(`Incorrect password for ${existing.name}.`);
      return;
    }
    ensureProfileDefaults(existing, 0);
    setActiveSessionUser(existing.name);
    primaryProfile = existing;
    setHidden('auth-modal', true);
    refreshTitleProfileCard();
    showToast(`Logged in as Commander ${existing.name}!`);
  }
}

/* ==================== TANK HANGAR MODAL (LIVE 9-CHASSIS SILHOUETTES & COLOR PICKER) ==================== */
function getHangarProfile() {
  if (hangarTargetIdx >= 0 && roster[hangarTargetIdx]) {
    return roster[hangarTargetIdx].profile;
  }
  return primaryProfile;
}

function openHangar(rosterIdx = -1) {
  hangarTargetIdx = rosterIdx;
  renderHangar();
  setHidden('hangar-modal', false);
}

function renderHangar() {
  const prof = getHangarProfile();
  if (!prof) return;
  ensureProfileDefaults(prof, 0);
  setText('hangar-cmd-name', prof.name);
  setText('hangar-cash-val', `$${(prof.cash || 0).toLocaleString()}`);

  const picker = $('hangar-color-picker');
  if (picker) picker.value = prof.color || '#16a34a';

  const swWrap = $('hangar-swatches');
  if (swWrap) {
    swWrap.innerHTML = '';
    SWATCH_COLORS.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `w-7 h-7 rounded-full border-2 cursor-pointer ${prof.color === c ? 'border-white scale-110 shadow' : 'border-slate-900'}`;
      b.style.background = c;
      b.addEventListener('click', () => {
        sfx.click();
        prof.color = c;
        saveHangarChange(prof);
      });
      swWrap.appendChild(b);
    });
  }

  const skWrap = $('hangar-skins-bar');
  if (skWrap) {
    skWrap.innerHTML = '';
    ARMOR_SKINS.forEach(sk => {
      const unlocked = !sk.medalReq || (prof.unlockedMedals || []).includes(sk.medalReq);
      const active = (prof.skin || 'standard') === sk.id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${active ? 'bg-amber-400 text-slate-950 border-amber-200' : unlocked ? 'bg-slate-900 text-slate-100 border-slate-600' : 'bg-slate-950/60 text-slate-500 border-slate-800'}`;
      b.textContent = unlocked ? sk.name : `🔒 ${sk.name}`;
      b.addEventListener('click', () => {
        if (!unlocked) { showToast('Earn the required Career Medal in Bounties & Unlocks!'); return; }
        sfx.click();
        prof.skin = sk.id;
        saveHangarChange(prof);
      });
      skWrap.appendChild(b);
    });
  }

  const ch = CHASSIS_CATALOG.find(x => x.id === (prof.chassis || 'm26')) || CHASSIS_CATALOG[0];
  const upg = prof.permUpgrades || { hull: 0, engine: 0, breech: 0, sight: 0, salvage: 0 };
  setText('hangar-chassis-stats', `${ch.name} · HP ${ch.hp + upg.hull * 15} · Fuel ${ch.fuel + upg.engine * 45} · ⚡ ${ch.odName}`);

  const pCan = $('hangar-preview-canvas');
  if (pCan) {
    const ctx = pCan.getContext('2d');
    ctx.clearRect(0, 0, pCan.width, pCan.height);
    ctx.fillStyle = '#365314';
    ctx.fillRect(0, 128, pCan.width, 42);
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(0, 124, pCan.width, 5);
    drawTankPreview(ctx, pCan.width / 2, 124, prof.color, prof.chassis, 32, ch.scale * 2.1, prof.skin || 'standard');
  }

  const upgList = $('hangar-upgrades-list');
  if (upgList) {
    upgList.innerHTML = '';
    PERM_UPGRADES.forEach(u => {
      const lvl = upg[u.id] || 0;
      const cost = Math.round(u.baseCost * (lvl + 1));
      const maxed = lvl >= 6;
      const isOverclock = lvl === 5;
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-700/70 rounded-xl px-2.5 py-1.5 text-[11px]';
      row.innerHTML = `
        <div class="min-w-0">
          <div class="font-black text-white">${u.name} <span class="${lvl === 6 ? 'text-amber-300' : 'text-emerald-400'}">${lvl === 6 ? 'MK-II MAX' : `Lv ${lvl}/5`}</span></div>
          <div class="text-[10px] font-semibold text-slate-300 truncate">${u.desc}</div>
        </div>
        <button type="button" class="px-2.5 py-1 rounded-lg font-black text-[10.5px] shrink-0 cursor-pointer ${maxed ? 'bg-slate-700 text-slate-400' : isOverclock ? 'bg-amber-500 text-slate-950' : (prof.cash >= cost ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-slate-800 text-slate-500')}">
          ${maxed ? 'MAX' : isOverclock ? `⚡ OVERCLOCK $${cost.toLocaleString()}` : `$${cost.toLocaleString()}`}
        </button>
      `;
      row.querySelector('button').addEventListener('click', () => {
        if (maxed) return;
        if (prof.cash < cost) { showToast('Not enough cash for this upgrade!'); return; }
        sfx.click();
        prof.cash -= cost;
        prof.permUpgrades[u.id] = lvl + 1;
        saveHangarChange(prof);
        showToast(lvl + 1 === 6 ? `⚡ ${u.name} MK-II Overclocked!` : `${u.name} upgraded to Lv ${lvl + 1}!`);
      });
      upgList.appendChild(row);
    });
  }

  const chList = $('hangar-chassis-list');
  if (chList) {
    chList.innerHTML = '';
    CHASSIS_CATALOG.forEach(c => {
      const medalUnlocked = !c.medalReq || (prof.unlockedMedals || []).includes(c.medalReq);
      const owned = (prof.unlockedChassis || ['m26']).includes(c.id) || (c.medalReq && medalUnlocked);
      const equipped = prof.chassis === c.id;
      const card = document.createElement('div');
      card.className = `flex items-center justify-between gap-2.5 rounded-xl p-2 border text-[11px] ${equipped ? 'bg-emerald-950/75 border-emerald-400/75' : 'bg-slate-900/90 border-slate-700/70'}`;
      card.innerHTML = `
        <canvas width="76" height="44" class="shrink-0 rounded-lg bg-slate-950/85 border border-slate-800"></canvas>
        <div class="min-w-0 flex-1">
          <div class="font-black text-white truncate">${c.name} <span class="text-[10px] font-bold text-amber-300">(HP ${c.hp} · ⚡ ${c.odName})</span></div>
          <div class="text-[10px] font-semibold text-slate-300 leading-snug">${c.desc}</div>
        </div>
        <button type="button" class="px-3 py-1.5 rounded-lg font-black text-[11px] shrink-0 cursor-pointer ${equipped ? 'bg-emerald-600 text-white' : owned ? 'bg-slate-700 hover:bg-slate-600 text-white' : c.medalReq ? 'bg-slate-800 text-slate-400' : (prof.cash >= c.cost ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-500')}">
          ${equipped ? 'EQUIPPED' : owned ? 'EQUIP' : c.medalReq ? '🔒 MEDAL' : `BUY $${c.cost.toLocaleString()}`}
        </button>
      `;
      const miniCan = card.querySelector('canvas');
      if (miniCan) {
        const mctx = miniCan.getContext('2d');
        drawTankPreview(mctx, 36, 35, prof.color, c.id, 28, 1.05, prof.skin || 'standard');
      }
      card.querySelector('button').addEventListener('click', () => {
        if (equipped) return;
        if (!owned) {
          if (c.medalReq) { showToast('Earn the required Career Medal to unlock this tank!'); return; }
          if (prof.cash < c.cost) { showToast(`Need $${c.cost.toLocaleString()} to unlock ${c.name}!`); return; }
          prof.cash -= c.cost;
          prof.unlockedChassis.push(c.id);
        }
        sfx.click();
        prof.chassis = c.id;
        saveHangarChange(prof);
      });
      chList.appendChild(card);
    });
  }
}

function saveHangarChange(prof) {
  persistProfile(prof);
  if (prof.name.toLowerCase() === primaryProfile.name.toLowerCase()) {
    primaryProfile = prof;
  }
  renderHangar();
  refreshTitleProfileCard();
  renderLocalRoster();
  renderLobbyRoster();
  if (net.active) {
    if (net.isHost) broadcastLobbySync();
    else if (roster[net.myPlayerIdx]) {
      netSend({ type: 'GUEST_UPDATE', idx: net.myPlayerIdx, name: roster[net.myPlayerIdx].name, profile: prof });
    }
  }
}

/* ==================== HIGH-CONTRAST DARK-GLASS ROSTER RENDERERS ==================== */
function makeCpuEntry(num, diff = 'cpu_med') {
  const name = `CPU ${num}`;
  return {
    name,
    type: diff,
    profile: ensureProfileDefaults({
      name,
      color: DEFAULT_COLORS[num % DEFAULT_COLORS.length],
      cash: 20000
    }, num)
  };
}

function renderLocalRoster() {
  const list = $('local-roster-list');
  if (!list) return;
  setText('local-count-badge', String(roster.length));
  list.innerHTML = '';
  roster.forEach((slot, idx) => {
    const ch = CHASSIS_CATALOG.find(c => c.id === (slot.profile?.chassis || 'm26')) || CHASSIS_CATALOG[0];
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-2 bg-slate-900/95 border border-slate-700/80 rounded-xl px-3 py-2 text-white';
    row.innerHTML = `
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <span class="w-4 h-4 rounded-full border border-white/60 shrink-0" style="background:${slot.profile.color}"></span>
        <input data-lidx="${idx}" type="text" maxlength="14" value="${slot.name}" class="font-black text-xs text-white bg-transparent outline-none flex-1 min-w-[60px]" />
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button data-lhangar="${idx}" type="button" class="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black cursor-pointer">🎨 ${ch.id.toUpperCase()}</button>
        <select data-lrole="${idx}" class="bg-slate-800 border border-slate-600 text-white text-[10px] font-black rounded-lg px-1.5 py-0.5 cursor-pointer">
          <option value="human" ${slot.type === 'human' ? 'selected' : ''}>Human</option>
          <option value="cpu_easy" ${slot.type === 'cpu_easy' ? 'selected' : ''}>CPU Easy</option>
          <option value="cpu_med" ${slot.type === 'cpu_med' ? 'selected' : ''}>CPU Med</option>
          <option value="cpu_hard" ${slot.type === 'cpu_hard' ? 'selected' : ''}>CPU Hard</option>
        </select>
        ${roster.length > 2 && idx > 0 ? `<button data-lrem="${idx}" type="button" class="px-1.5 py-0.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-black cursor-pointer">✕</button>` : ''}
      </div>
    `;
    list.appendChild(row);
  });

  list.querySelectorAll('[data-lidx]').forEach(inp => {
    inp.addEventListener('change', () => {
      const i = Number(inp.dataset.lidx);
      const val = inp.value.trim() || `Player ${i + 1}`;
      const existing = loadAllProfiles()[val.toLowerCase()];
      if (existing && existing.passwordHash && getActiveSessionUser() !== val.toLowerCase()) {
        showToast(`"${existing.name}" is password-protected! Log in on the Title Screen first.`);
        inp.value = roster[i].name;
        return;
      }
      roster[i].name = val;
      if (roster[i].type === 'human') {
        roster[i].profile = getOrCreateProfile(val, i);
      } else {
        roster[i].profile.name = val;
      }
      renderLocalRoster();
    });
  });

  list.querySelectorAll('[data-lhangar]').forEach(btn => {
    btn.addEventListener('click', () => {
      sfx.click();
      openHangar(Number(btn.dataset.lhangar));
    });
  });

  list.querySelectorAll('[data-lrole]').forEach(sel => {
    sel.addEventListener('change', () => {
      const i = Number(sel.dataset.lrole);
      roster[i].type = sel.value;
      if (sel.value === 'human') {
        roster[i].profile = getOrCreateProfile(roster[i].name, i);
      }
      renderLocalRoster();
    });
  });

  list.querySelectorAll('[data-lrem]').forEach(btn => {
    btn.addEventListener('click', () => {
      sfx.click();
      roster.splice(Number(btn.dataset.lrem), 1);
      renderLocalRoster();
    });
  });
}

/* ==================== ONLINE MULTIPLAYER LOBBY & DISCOVERY ==================== */
function genRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function netSend(payload, targetClientId = null) {
  if (!net.active || !net.roomTopic) return;
  const msg = {
    ...payload,
    _id: `${NetBus.clientId}_${++net.seq}_${Date.now()}`,
    _senderId: NetBus.clientId,
    _target: targetClientId || null
  };
  net.seenIds.push(msg._id);
  if (net.seenIds.length > 250) net.seenIds.shift();
  NetBus.publish(net.roomTopic, msg);
}

function getLobbySettings() {
  return {
    terrain: document.querySelector('input[name="lobby-terrain"]:checked')?.value || 'random',
    rounds: Number($('lobby-rounds')?.value || 3),
    weather: $('lobby-weather')?.value || 'auto',
    turnLimit: Number($('lobby-timer')?.value || 0)
  };
}

function applyLobbySettings(s) {
  if (!s) return;
  const rad = document.querySelector(`input[name="lobby-terrain"][value="${s.terrain}"]`);
  if (rad) rad.checked = true;
  if ($('lobby-rounds')) $('lobby-rounds').value = String(s.rounds || 3);
  if ($('lobby-weather')) $('lobby-weather').value = s.weather || 'auto';
  if ($('lobby-timer')) $('lobby-timer').value = String(s.turnLimit || 0);
}

function updateLobbyUI() {
  setText('lobby-code-display', net.roomCode || '-----');
  const humans = roster.filter(r => r.type === 'human').length;
  const isHost = net.isHost;

  setHidden('btn-lobby-add-cpu', !isHost || roster.length >= 5);
  setHidden('lobby-public-row', !isHost);
  setHidden('lobby-guest-note', isHost || !net.hasSyncedLobby);

  document.querySelectorAll('input[name="lobby-terrain"], #lobby-rounds, #lobby-weather, #lobby-timer').forEach(el => {
    el.disabled = !isHost;
  });

  const startBtn = $('btn-lobby-start');
  if (isHost) {
    setText('lobby-status-pill', humans >= 2 ? `🟢 ${humans} Humans Connected` : '🟡 Waiting for players...');
    if (startBtn) {
      startBtn.disabled = false;
      startBtn.textContent = 'START MATCH';
    }
  } else if (net.status === 'connected') {
    setText('lobby-status-pill', `🟢 Connected (${humans} Humans)`);
    if (startBtn) {
      startBtn.disabled = true;
      startBtn.textContent = 'WAITING FOR HOST...';
    }
  } else {
    setText('lobby-status-pill', `⏳ Connecting to ${net.roomCode}...`);
    if (startBtn) {
      startBtn.disabled = true;
      startBtn.textContent = '⏳ CONNECTING...';
    }
  }
}

function renderLobbyRoster() {
  const list = $('lobby-roster-list');
  if (!list) return;
  setText('lobby-count-badge', String(roster.length));
  list.innerHTML = '';

  if (!net.isHost && !net.hasSyncedLobby) {
    list.innerHTML = `<div class="bg-slate-900/90 border border-slate-700/70 rounded-xl p-4 text-center text-xs font-black text-amber-200">⏳ Connecting to Host's lobby (${net.roomCode})...</div>`;
    return;
  }

  roster.forEach((slot, idx) => {
    const ch = CHASSIS_CATALOG.find(c => c.id === (slot.profile?.chassis || 'm26')) || CHASSIS_CATALOG[0];
    const isMe = idx === net.myPlayerIdx;
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-2 bg-slate-900/95 border border-slate-700/80 rounded-xl px-3 py-2 text-white';
    const badge = idx === 0
      ? '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[9.5px] font-black">HOST</span>'
      : slot.type === 'human'
        ? `<span class="px-1.5 py-0.5 rounded bg-sky-500/25 border border-sky-400/50 text-sky-200 text-[9.5px] font-black">${isMe ? 'YOU' : 'PLAYER'}</span>`
        : '<span class="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-300 text-[9.5px] font-black">BOT</span>';

    row.innerHTML = `
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <span class="w-4 h-4 rounded-full border border-white/60 shrink-0" style="background:${slot.profile.color}"></span>
        <span class="font-black text-xs text-white truncate">${slot.name}</span>
        ${badge}
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <span class="px-2 py-0.5 rounded-lg bg-emerald-600/30 border border-emerald-400/40 text-emerald-200 text-[10px] font-black">${ch.id.toUpperCase()}</span>
        ${net.isHost && slot.type !== 'human' ? `
          <select data-cpudiff="${idx}" class="bg-slate-800 border border-slate-600 text-white text-[10px] font-black rounded-lg px-1.5 py-0.5 cursor-pointer">
            <option value="cpu_easy" ${slot.type === 'cpu_easy' ? 'selected' : ''}>CPU Easy</option>
            <option value="cpu_med" ${slot.type === 'cpu_med' ? 'selected' : ''}>CPU Med</option>
            <option value="cpu_hard" ${slot.type === 'cpu_hard' ? 'selected' : ''}>CPU Hard</option>
          </select>
          <button data-cpurem="${idx}" type="button" class="px-1.5 py-0.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-black cursor-pointer">✕</button>
        ` : ''}
      </div>
    `;
    list.appendChild(row);
  });

  list.querySelectorAll('[data-cpudiff]').forEach(sel => {
    sel.addEventListener('change', () => {
      const i = Number(sel.dataset.cpudiff);
      if (roster[i]) roster[i].type = sel.value;
      broadcastLobbySync();
    });
  });
  list.querySelectorAll('[data-cpurem]').forEach(btn => {
    btn.addEventListener('click', () => {
      sfx.click();
      roster.splice(Number(btn.dataset.cpurem), 1);
      renderLobbyRoster();
      updateLobbyUI();
      broadcastLobbySync();
    });
  });
}

function broadcastLobbySync() {
  if (!net.active || !net.isHost) return;
  netSend({ type: 'LOBBY_SYNC', roster, settings: getLobbySettings() });
  announcePublicLobby();
}

function announcePublicLobby() {
  if (!net.active || !net.isHost) return;
  const isPublic = $('lobby-public-toggle')?.checked !== false;
  if (!isPublic || (game && game.phase !== 'title')) return;
  const s = getLobbySettings();
  NetBus.publish(PUBLIC_TOPIC, {
    type: 'LOBBY_ANNOUNCE',
    code: net.roomCode,
    hostName: roster[0]?.name || 'Host',
    terrain: s.terrain,
    rounds: s.rounds,
    players: roster.length,
    maxPlayers: 5,
    ts: Date.now()
  });
}

function startPublicLobbyBeacon() {
  stopPublicLobbyBeacon(false);
  net.publicHandler = msg => {
    if (msg?.type === 'LOBBY_QUERY' && net.active && net.isHost && !game) {
      announcePublicLobby();
    }
  };
  NetBus.subscribe(PUBLIC_TOPIC, net.publicHandler);
  announcePublicLobby();
  net.announceTimer = setInterval(announcePublicLobby, 3000);
  setText('lobby-beacon-label', 'Listed in Public Lobbies ✓');
}

function stopPublicLobbyBeacon(sendClose = true) {
  clearInterval(net.announceTimer);
  net.announceTimer = null;
  if (sendClose && net.roomCode) {
    NetBus.publish(PUBLIC_TOPIC, { type: 'LOBBY_CLOSE', code: net.roomCode });
  }
  if (net.publicHandler) {
    NetBus.unsubscribe(PUBLIC_TOPIC, net.publicHandler);
    net.publicHandler = null;
  }
}

let browserSub = null;
function scanPublicLobbies() {
  net.publicRooms.clear();
  renderPublicLobbiesList();
  setText('browser-scan-status', 'Scanning live lobbies...');

  if (browserSub) NetBus.unsubscribe(PUBLIC_TOPIC, browserSub);
  browserSub = msg => {
    if (!msg || !msg.code) return;
    if (msg.type === 'LOBBY_ANNOUNCE') {
      net.publicRooms.set(msg.code, { ...msg, lastSeen: Date.now() });
      renderPublicLobbiesList();
    } else if (msg.type === 'LOBBY_CLOSE') {
      net.publicRooms.delete(msg.code);
      renderPublicLobbiesList();
    }
  };
  NetBus.subscribe(PUBLIC_TOPIC, browserSub);
  NetBus.publish(PUBLIC_TOPIC, { type: 'LOBBY_QUERY', ts: Date.now() });
  setTimeout(() => {
    NetBus.publish(PUBLIC_TOPIC, { type: 'LOBBY_QUERY', ts: Date.now() });
    renderPublicLobbiesList();
  }, 1200);
}

function stopScanningPublicLobbies() {
  if (browserSub) {
    NetBus.unsubscribe(PUBLIC_TOPIC, browserSub);
    browserSub = null;
  }
}

function renderPublicLobbiesList() {
  const list = $('public-lobbies-list');
  if (!list) return;
  const now = Date.now();
  net.publicRooms.forEach((r, code) => {
    if (now - r.lastSeen > 10000) net.publicRooms.delete(code);
  });
  const rooms = Array.from(net.publicRooms.values());
  setText('browser-scan-status', `Found ${rooms.length} active public room(s)`);

  if (rooms.length === 0) {
    list.innerHTML = `
      <div class="bg-slate-900/80 border border-slate-700/70 rounded-xl p-6 text-center space-y-1">
        <div class="font-black text-sm text-white">No public lobbies found right now</div>
        <div class="text-xs font-semibold text-slate-300">Click Refresh to scan again, enter a 5-letter code above, or create your own lobby!</div>
      </div>
    `;
    return;
  }

  list.innerHTML = '';
  rooms.forEach(r => {
    const card = document.createElement('div');
    card.className = 'flex flex-wrap items-center justify-between gap-2 bg-slate-900/95 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white';
    card.innerHTML = `
      <div>
        <div class="flex items-center gap-2">
          <span class="font-black text-sm text-white">${r.hostName}'s Lobby</span>
          <span class="px-2 py-0.5 rounded bg-slate-950 border border-amber-400/40 text-amber-300 font-mono font-black text-[11px]">${r.code}</span>
        </div>
        <div class="text-[11px] font-semibold text-slate-300 mt-0.5">
          Map: <span class="uppercase text-sky-300">${r.terrain}</span> · ${r.rounds} Rounds · Players: ${r.players}/${r.maxPlayers}
        </div>
      </div>
      <button type="button" class="ui-cta-btn px-4 py-1.5 text-base tracking-wide cursor-pointer">JOIN LOBBY</button>
    `;
    card.querySelector('button').addEventListener('click', () => {
      sfx.click();
      stopScanningPublicLobbies();
      joinOnlineRoom(r.code);
    });
    list.appendChild(card);
  });
}

function startPresenceTimers() {
  stopPresenceTimers();
  net.lastHostPing = Date.now();
  net.heartbeatTimer = setInterval(() => {
    if (!net.active) return;
    netSend({ type: 'HEARTBEAT', ts: Date.now() });
  }, 2500);

  net.watchdogTimer = setInterval(() => {
    if (!net.active) return;
    const now = Date.now();
    if (net.isHost) {
      const stale = [];
      net.remoteGuests.forEach((info, sid) => {
        if (now - (info.lastSeen || now) > 8500) stale.push(sid);
      });
      stale.forEach(sid => removeRemoteGuest(sid, 'lost connection'));
    } else if (net.status === 'connected' && now - net.lastHostPing > 9500) {
      abortOnlineMatchAndLeave('Host disconnected or closed the game.');
    }
  }, 2000);
}

function stopPresenceTimers() {
  clearInterval(net.heartbeatTimer);
  clearInterval(net.watchdogTimer);
  net.heartbeatTimer = null;
  net.watchdogTimer = null;
}

function abortOnlineMatchAndLeave(reason) {
  const wasInMatch = Boolean(game && game.phase !== 'title');
  leaveOnlineRoom(true);
  if (wasInMatch) {
    setText('match-aborted-reason', reason || 'An opponent disconnected. Online matches require at least 2 players.');
    setHidden('match-aborted-modal', false);
  } else {
    showToast(reason || 'Disconnected from lobby.');
  }
}

function checkOnlineMatchPlayerGuard() {
  if (!game || !net.active) return;
  const activeHumans = game.players.filter(p => p.type === 'human' && !p.disconnected);
  if (activeHumans.length < 2) {
    if (net.isHost) {
      netSend({ type: 'MATCH_ABORTED', reason: 'Less than 2 players remain in the online match.' });
    }
    abortOnlineMatchAndLeave('Match ended because fewer than 2 players remained in the game.');
  }
}

function subscribeToRoomTopic(code) {
  if (net.roomTopic && net.roomHandler) {
    NetBus.unsubscribe(net.roomTopic, net.roomHandler);
  }
  net.roomCode = code;
  net.roomTopic = `tanks2026/room/${code}`;
  net.roomHandler = msg => {
    if (!msg || !msg.type) return;
    if (msg._senderId === NetBus.clientId) return;
    if (msg._target && msg._target !== NetBus.clientId) return;
    if (msg._id && net.seenIds.includes(msg._id)) return;
    if (msg._id) {
      net.seenIds.push(msg._id);
      if (net.seenIds.length > 250) net.seenIds.shift();
    }
    handleNetMessage(msg);
  };
  NetBus.subscribe(net.roomTopic, net.roomHandler);
}

function hostOnlineRoom() {
  clearTimeout(net.connectTimer);
  const code = genRoomCode();
  net.active = true;
  net.status = 'hosting';
  net.isHost = true;
  net.hasSyncedLobby = true;
  net.myPlayerIdx = 0;
  net.remoteGuests.clear();
  net.seenIds = [];

  primaryProfile = getOrCreateProfile(primaryProfile?.name || 'Player 1', 0);
  roster = [{ name: primaryProfile.name, type: 'human', profile: primaryProfile }];

  subscribeToRoomTopic(code);
  showScreen('lobby-screen');
  renderLobbyRoster();
  updateLobbyUI();
  startPublicLobbyBeacon();
  startPresenceTimers();
  showToast(`Lobby ${code} created! Share the code or link.`);
}

function joinOnlineRoom(rawCode) {
  const code = (rawCode || '').trim().toUpperCase();
  if (code.length !== 5) {
    showToast('Enter a valid 5-letter room code.');
    return;
  }
  clearTimeout(net.connectTimer);
  net.active = true;
  net.status = 'connecting';
  net.isHost = false;
  net.hasSyncedLobby = false;
  net.seenIds = [];

  primaryProfile = getOrCreateProfile(primaryProfile?.name || 'Player 1', 1);
  roster = [{ name: primaryProfile.name, type: 'human', profile: primaryProfile }];

  subscribeToRoomTopic(code);
  showScreen('lobby-screen');
  renderLobbyRoster();
  updateLobbyUI();
  startPresenceTimers();

  let attempts = 0;
  const sendHello = () => {
    if (!net.active || net.status === 'connected') return;
    attempts++;
    netSend({ type: 'HELLO', name: primaryProfile.name, profile: primaryProfile });
    if (attempts < 7) {
      net.connectTimer = setTimeout(sendHello, 1400);
    } else {
      showToast(`Could not find room ${code}. Make sure the Host is open.`);
      leaveOnlineRoom(true);
    }
  };
  sendHello();
}

function removeRemoteGuest(senderId, reason = 'left the game') {
  const info = net.remoteGuests.get(senderId);
  if (!info) return;
  const idx = info.idx;
  const leftName = info.name || roster[idx]?.name || 'Player';
  net.remoteGuests.delete(senderId);

  if (game && game.phase !== 'title') {
    if (game.players[idx]) {
      game.players[idx].disconnected = true;
      game.players[idx].hp = 0;
    }
    showToast(`${leftName} ${reason}.`);
    checkOnlineMatchPlayerGuard();
    return;
  }

  if (roster[idx]) {
    roster.splice(idx, 1);
    net.remoteGuests.forEach(g => { if (g.idx > idx) g.idx -= 1; });
    renderLobbyRoster();
    updateLobbyUI();
    broadcastLobbySync();
    showToast(`${leftName} ${reason}.`);
  }
}

function leaveOnlineRoom(returnToTitle = true) {
  clearTimeout(net.connectTimer);
  clearInterval(roundSyncRetryTimer);
  clearTimeout(turnSyncFallbackTimer);
  stopPresenceTimers();
  if (net.active) {
    if (net.isHost) {
      netSend({ type: 'HOST_LEFT' });
      stopPublicLobbyBeacon(true);
    } else {
      netSend({ type: 'GUEST_LEFT' });
    }
  }
  if (net.roomTopic && net.roomHandler) {
    NetBus.unsubscribe(net.roomTopic, net.roomHandler);
    net.roomTopic = '';
    net.roomHandler = null;
  }
  net.active = false;
  net.status = 'offline';
  net.isHost = false;
  net.hasSyncedLobby = false;
  net.roomCode = '';
  net.myPlayerIdx = 0;
  net.remoteGuests.clear();
  game = null;
  if (returnToTitle) {
    showScreen('title-screen');
    renderTitleBackground();
    refreshTitleProfileCard();
  }
}

function handleNetMessage(msg) {
  if (msg.type === 'HEARTBEAT') {
    if (net.isHost && net.remoteGuests.has(msg._senderId)) {
      net.remoteGuests.get(msg._senderId).lastSeen = Date.now();
    } else if (!net.isHost) {
      net.lastHostPing = Date.now();
    }
    return;
  }

  if (net.isHost && msg.type === 'HELLO') {
    const sid = msg._senderId;
    const existing = net.remoteGuests.get(sid);
    if (existing) {
      existing.lastSeen = Date.now();
      netSend({ type: 'WELCOME', idx: existing.idx, roster, settings: getLobbySettings() }, sid);
      return;
    }

    let gName = (msg.name || '').trim() || 'Player 2';
    const used = roster.map(r => r.name.trim().toLowerCase());
    if (used.includes(gName.toLowerCase())) {
      let n = 2;
      while (used.includes(`player ${n}`)) n++;
      gName = `Player ${n}`;
    }

    const cpuIdx = roster.findIndex(r => r.type !== 'human');
    const idx = cpuIdx !== -1 ? cpuIdx : roster.length;
    if (idx >= 5) return;

    const gProf = msg.profile ? { ...msg.profile, name: gName } : getOrCreateProfile(gName, idx);
    if (!gProf.color || gProf.color === roster[0]?.profile?.color) {
      gProf.color = DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
    }

    roster[idx] = { name: gName, type: 'human', isRemote: true, profile: gProf };
    net.remoteGuests.set(sid, { idx, name: gName, lastSeen: Date.now(), ackedRound: 0 });
    renderLobbyRoster();
    updateLobbyUI();
    showToast(`${gName} joined Lobby ${net.roomCode}!`);
    netSend({ type: 'WELCOME', idx, roster, settings: getLobbySettings() }, sid);
    broadcastLobbySync();
  } else if (net.isHost && msg.type === 'GUEST_LEFT') {
    removeRemoteGuest(msg._senderId, 'left the game');
  } else if (!net.isHost && msg.type === 'HOST_LEFT') {
    clearTimeout(net.connectTimer);
    abortOnlineMatchAndLeave('Host closed the lobby or left the game.');
  } else if (msg.type === 'MATCH_ABORTED') {
    abortOnlineMatchAndLeave(msg.reason || 'Online match ended because fewer than 2 players remained.');
  } else if (msg.type === 'WELCOME') {
    clearTimeout(net.connectTimer);
    net.status = 'connected';
    net.hasSyncedLobby = true;
    net.lastHostPing = Date.now();
    net.myPlayerIdx = msg.idx;
    roster = msg.roster;
    applyLobbySettings(msg.settings);
    renderLobbyRoster();
    updateLobbyUI();
    showToast(`Joined Lobby ${net.roomCode}!`);
  } else if (msg.type === 'LOBBY_SYNC') {
    if (!net.isHost) {
      net.hasSyncedLobby = true;
      net.lastHostPing = Date.now();
      roster = msg.roster;
      applyLobbySettings(msg.settings);
      renderLobbyRoster();
      updateLobbyUI();
    }
  } else if (msg.type === 'GUEST_UPDATE') {
    if (roster[msg.idx]) {
      roster[msg.idx].name = msg.name;
      roster[msg.idx].profile = msg.profile;
      renderLobbyRoster();
      if (net.isHost) broadcastLobbySync();
    }
  } else if (msg.type === 'START_MATCH') {
    roster = msg.roster;
    startMatchFlow(msg.terrain, msg.rounds, msg.weather, msg.turnLimit, msg.seed, false);
  } else if (msg.type === 'SHOP_READY') {
    const p = game?.players[msg.idx];
    if (p) {
      Object.assign(p, msg.snapshot);
      p.shopDone = true;
      if (net.isHost) {
        netSend({ type: 'SHOP_READY_SYNC', idx: msg.idx, snapshot: msg.snapshot });
        checkAllOnlineShopReady();
      }
    }
  } else if (msg.type === 'SHOP_READY_SYNC') {
    const p = game?.players[msg.idx];
    if (p) {
      Object.assign(p, msg.snapshot);
      p.shopDone = true;
      renderShopReadyStrip();
    }
  } else if (msg.type === 'ROUND_START') {
    if (!net.isHost) {
      applyAuthoritativeRoundState(msg);
      netSend({ type: 'ROUND_ACK', round: msg.round });
    }
  } else if (msg.type === 'ROUND_ACK') {
    if (net.isHost && net.remoteGuests.has(msg._senderId)) {
      net.remoteGuests.get(msg._senderId).ackedRound = msg.round;
    }
  } else if (msg.type === 'REQ_ROUND_START') {
    if (net.isHost && game && game.phase === 'battle') {
      broadcastAuthoritativeRoundStart(msg._senderId);
    }
  } else if (msg.type === 'BATTLE_CMD') {
    applyRemoteBattleCmd(msg);
    if (net.isHost) netSend(msg);
  } else if (msg.type === 'TURN_RESULT') {
    if (!net.isHost) applyAuthoritativeTurnResult(msg);
  } else if (msg.type === 'ROUND_NEXT') {
    advanceAfterRoundModal(false);
  }
}

/* ==================== SEEDED RNG & MATCH LIFECYCLE ==================== */
function seededRandom(seed) {
  let s = (seed >>> 0) || 123456;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createGameState(terrainChoice, rounds, weatherChoice, turnLimit, seed) {
  const players = roster.map((slot, idx) => {
    const prof = slot.profile || getOrCreateProfile(slot.name, idx);
    const ch = CHASSIS_CATALOG.find(c => c.id === (prof.chassis || 'm26')) || CHASSIS_CATALOG[0];
    const upg = prof.permUpgrades || { hull: 0, engine: 0, breech: 0, sight: 0, salvage: 0 };
    const maxHp = ch.hp + (upg.hull || 0) * 15;
    const maxFuel = ch.fuel + (upg.engine || 0) * 45;
    const ammo = {};
    WEAPONS.forEach(w => { ammo[w.id] = w.id === 'small_missile' ? 99 : 0; });
    const items = { parachute: 2, repair: 1, teleport: 0 };

    return {
      idx,
      name: slot.name,
      type: slot.type,
      disconnected: false,
      color: prof.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
      skin: prof.skin || 'standard',
      chassis: ch.id,
      scale: ch.scale,
      pwrMult: ch.pwrMult + (upg.breech || 0) * 0.04,
      blastMult: ch.blastMult,
      climb: (ch.climb || 1.4) + 0.65 + (upg.engine || 0) * 0.2,
      sightBonus: upg.sight || 0,
      salvageMult: 1 + (upg.salvage || 0) * 0.15,
      cash: prof.cash || 20000,
      score: 0,
      maxHp,
      hp: maxHp,
      maxFuel,
      fuel: maxFuel,
      armorLevel: 0,
      shieldHp: 0,
      shieldColor: '#38bdf8',
      x: 0,
      y: 0,
      slopeRad: 0,
      bounceY: 0,
      treadPhase: 0,
      angle: idx < roster.length / 2 ? 58 : 122,
      power: 62,
      lastAim: null,
      recoil: 0,
      selectedWeapon: 'small_missile',
      ammo,
      items,
      shopDone: false,
      overdrive: 0,
      overdriveActive: false,
      matchDmg: 0,
      matchKills: 0
    };
  });

  game = {
    phase: 'shop',
    round: 1,
    totalRounds: rounds,
    terrainChoice,
    weatherChoice,
    turnLimit,
    seed,
    rng: seededRandom(seed),
    quality: document.querySelector('input[name="gfx-quality"]:checked')?.value || 'high',
    followCam: true,
    camX: STAGE_W / 2,
    camY: STAGE_H / 2,
    camZoom: 1,
    hitStopTimer: 0,
    turnCounter: 0,
    hazardY: STAGE_H + 60,
    portals: [],
    bumpers: [],
    aimDrag: null,
    biome: 'forest',
    weather: 'sun',
    wind: 12,
    sunX: 280,
    clouds: [],
    birds: [],
    trees: [],
    fossils: [],
    craters: [],
    crates: [],
    shockwaves: [],
    emotes: [],
    killFeed: [],
    floatingTexts: [],
    weatherParticles: [],
    splashRings: [],
    terrain: new Float32Array(STAGE_W),
    players,
    shopIdx: 0,
    turnIdx: 0,
    turnTimeLeft: turnLimit,
    teleportMode: false,
    projectiles: [],
    particles: [],
    explosions: []
  };
}

function startMatchFlow(terrainChoice, rounds, weatherChoice, turnLimit, seed, broadcast = true) {
  if (broadcast && net.active && net.isHost) {
    stopPublicLobbyBeacon(true);
    netSend({ type: 'START_MATCH', roster, terrain: terrainChoice, rounds, weather: weatherChoice, turnLimit, seed });
  }
  createGameState(terrainChoice, rounds, weatherChoice, turnLimit, seed);

  showScreen('loading-screen');
  setText('loading-label', 'PREPARING ARMOURY....');
  const fill = $('loading-bar-fill');
  if (fill) fill.style.width = '20%';
  setTimeout(() => { if (fill) fill.style.width = '70%'; }, 160);
  setTimeout(() => { if (fill) fill.style.width = '100%'; }, 340);
  setTimeout(() => {
    openShopPhase();
  }, 480);
}

/* ==================== TWO-COLUMN ARMORY SHOP ==================== */
function autoBuyForCpu(p) {
  const pool = ['missile', 'volcano', 'shower', 'bunker_buster', 'small_atom', 'small_ball_v2'];
  let tries = 0;
  while (p.cash >= 4000 && tries < 4) {
    const w = WEAPONS.find(x => x.id === pool[Math.floor(Math.random() * pool.length)]);
    if (w && p.cash >= w.cost) {
      p.cash -= w.cost;
      p.ammo[w.id] = (p.ammo[w.id] || 0) + w.bundle;
    }
    tries++;
  }
  if (p.cash >= 5000 && p.shieldHp === 0) {
    p.cash -= 5000;
    p.shieldHp = 35;
    p.shieldColor = '#fde047';
  }
  p.shopDone = true;
}

function openShopPhase() {
  game.phase = 'shop';
  game.players.forEach(p => {
    p.shopDone = false;
    if (p.type !== 'human') autoBuyForCpu(p);
  });

  if (net.active) {
    game.shopIdx = net.myPlayerIdx;
  } else {
    const firstHuman = game.players.findIndex(p => p.type === 'human');
    game.shopIdx = firstHuman >= 0 ? firstHuman : 0;
  }
  showScreen('shop-screen');
  renderShopUI();
}

function renderShopReadyStrip() {
  const strip = $('shop-ready-strip');
  if (!strip || !game) return;
  strip.innerHTML = game.players.map(p => `
    <span class="px-2 py-0.5 rounded-full bg-slate-900/90 border border-slate-700 flex items-center gap-1.5 text-white">
      <span class="w-2.5 h-2.5 rounded-full inline-block" style="background:${p.color}"></span>
      <span>${p.name}</span>
      <span class="${p.shopDone ? 'text-lime-400' : 'text-amber-300'}">${p.shopDone ? '✓' : '…'}</span>
    </span>
  `).join('');
}

function renderShopUI() {
  if (!game) return;
  const p = game.players[game.shopIdx];
  if (!p) return;

  setText('shop-cash-val', `$ ${p.cash}`);
  setText('shop-player-name', p.name);
  setText('shop-round-badge', `Round ${game.round}/${game.totalRounds}`);
  const dot = $('shop-player-dot');
  if (dot) dot.style.background = p.color;

  const wList = $('shop-weapons-list');
  if (wList) {
    wList.innerHTML = '';
    WEAPONS.forEach(w => {
      const canAfford = w.cost === 0 || p.cash >= w.cost;
      const row = document.createElement('div');
      row.className = `shop-row ${!canAfford ? 'unaffordable' : ''}`;
      row.innerHTML = `
        <div class="shop-cell justify-center"><canvas width="22" height="18"></canvas></div>
        <div class="shop-cell">${w.name}</div>
        <div class="shop-cell justify-end">${w.cost}</div>
        <div class="shop-cell justify-center">${w.bundle}</div>
        <div class="shop-cell">${w.id === 'small_missile' ? '99' : (p.ammo[w.id] || 0)}</div>
      `;
      drawMiniIcon(row.querySelector('canvas'), w.color, w.type, w.id);
      row.addEventListener('mouseenter', () => setText('shop-desc-bar', `${w.name}: ${w.desc} (DMG ${w.dmg} · Blast ${w.radius})`));
      row.addEventListener('click', () => {
        if (p.shopDone) return;
        if (w.cost === 0) { showToast('Small missile is unlimited!'); return; }
        if (p.cash < w.cost) { showToast('Not enough cash!'); return; }
        sfx.click();
        p.cash -= w.cost;
        p.ammo[w.id] = (p.ammo[w.id] || 0) + w.bundle;
        p.selectedWeapon = w.id;
        renderShopUI();
      });
      wList.appendChild(row);
    });
  }

  const iList = $('shop-items-list');
  if (iList) {
    iList.innerHTML = '';
    SHOP_ITEMS.forEach(it => {
      const canAfford = p.cash >= it.cost;
      let own = 0;
      if (it.kind === 'item') own = p.items[it.id] || 0;
      else if (it.kind === 'fuel') own = p.fuel;
      else if (it.kind === 'shield') own = p.shieldHp;
      else if (it.stat === 'hp') own = p.maxHp;
      else if (it.stat === 'armor') own = p.armorLevel;
      else if (it.stat === 'engine') own = p.maxFuel;
      else if (it.stat === 'climb') own = Math.round(p.climb * 10);

      const row = document.createElement('div');
      row.className = `shop-row ${!canAfford ? 'unaffordable' : ''}`;
      row.innerHTML = `
        <div class="shop-cell justify-center"><canvas width="22" height="18"></canvas></div>
        <div class="shop-cell">${it.name}</div>
        <div class="shop-cell justify-end">${it.cost}</div>
        <div class="shop-cell justify-center">${it.bundle}</div>
        <div class="shop-cell">${own}</div>
      `;
      drawMiniIcon(row.querySelector('canvas'), it.color, it.kind === 'shield' ? 'shield' : 'shell', it.id);
      row.addEventListener('mouseenter', () => setText('shop-desc-bar', `${it.name}: ${it.desc}`));
      row.addEventListener('click', () => {
        if (p.shopDone) return;
        if (p.cash < it.cost) { showToast('Not enough cash!'); return; }
        sfx.click();
        p.cash -= it.cost;
        if (it.kind === 'item') p.items[it.id] = (p.items[it.id] || 0) + it.bundle;
        else if (it.kind === 'fuel') { p.fuel += it.bundle; p.maxFuel = Math.max(p.maxFuel, p.fuel); }
        else if (it.kind === 'shield') { p.shieldHp = Math.max(p.shieldHp, it.hp); p.shieldColor = it.color; }
        else if (it.stat === 'hp') { p.maxHp += 20; p.hp = p.maxHp; }
        else if (it.stat === 'armor') { p.armorLevel += 1; }
        else if (it.stat === 'engine') { p.maxFuel += 60; p.fuel = p.maxFuel; }
        else if (it.stat === 'climb') { p.climb += 0.45; }
        renderShopUI();
      });
      iList.appendChild(row);
    });
  }

  const startBtn = $('btn-shop-start');
  if (startBtn) {
    startBtn.disabled = p.shopDone;
    startBtn.textContent = p.shopDone ? 'WAITING...' : (net.active ? 'READY!' : 'START!');
  }
  renderShopReadyStrip();
}

function serializePlayerShopSnapshot(p) {
  return {
    cash: p.cash,
    maxHp: p.maxHp,
    hp: p.hp,
    maxFuel: p.maxFuel,
    fuel: p.fuel,
    armorLevel: p.armorLevel,
    climb: p.climb,
    shieldHp: p.shieldHp,
    shieldColor: p.shieldColor,
    selectedWeapon: p.selectedWeapon,
    ammo: { ...p.ammo },
    items: { ...p.items }
  };
}

function checkAllOnlineShopReady() {
  if (!game || !net.active || !net.isHost) return;
  const pending = game.players.some(p => p.type === 'human' && !p.disconnected && !p.shopDone);
  if (!pending) {
    beginBattleRound();
  } else {
    renderShopReadyStrip();
  }
}

function handleShopReadyClick() {
  if (!game) return;
  const p = game.players[game.shopIdx];
  if (!p || p.shopDone) return;
  sfx.click();
  p.shopDone = true;

  if (net.active) {
    const snap = serializePlayerShopSnapshot(p);
    if (net.isHost) {
      netSend({ type: 'SHOP_READY_SYNC', idx: p.idx, snapshot: snap });
      renderShopUI();
      checkAllOnlineShopReady();
    } else {
      netSend({ type: 'SHOP_READY', idx: p.idx, snapshot: snap });
      renderShopUI();
      showToast('Ready! Waiting for other players...');
    }
  } else {
    const nextIdx = game.players.findIndex((pl, idx) => idx > game.shopIdx && pl.type === 'human' && !pl.shopDone);
    if (nextIdx !== -1) {
      game.shopIdx = nextIdx;
      renderShopUI();
    } else {
      beginBattleRound();
    }
  }
}

/* ==================== AUTHORITATIVE BATTLEFIELD SYNC ==================== */
function serializePlayersSnapshot() {
  return game.players.map(p => ({
    idx: p.idx,
    x: Math.round(p.x),
    y: Math.round(p.y),
    hp: p.hp,
    maxHp: p.maxHp,
    fuel: p.fuel,
    shieldHp: p.shieldHp,
    shieldColor: p.shieldColor,
    score: p.score,
    cash: p.cash,
    angle: p.angle,
    power: p.power,
    overdrive: p.overdrive || 0,
    disconnected: Boolean(p.disconnected),
    items: { ...p.items },
    ammo: { ...p.ammo }
  }));
}

function applyPlayersSnapshot(list) {
  if (!game || !Array.isArray(list)) return;
  list.forEach(s => {
    const p = game.players[s.idx];
    if (!p) return;
    p.x = s.x; p.y = s.y; p.hp = s.hp; p.maxHp = s.maxHp;
    p.fuel = s.fuel; p.shieldHp = s.shieldHp; p.shieldColor = s.shieldColor;
    p.score = s.score; p.cash = s.cash; p.angle = s.angle; p.power = s.power;
    if (typeof s.overdrive === 'number') p.overdrive = s.overdrive;
    p.disconnected = Boolean(s.disconnected);
    if (s.items) p.items = { ...s.items };
    if (s.ammo) p.ammo = { ...s.ammo };
    updateTankSlope(p);
  });
}

function updateTankSlope(p) {
  if (!game || !p) return;
  const ix = Math.max(8, Math.min(STAGE_W - 9, Math.floor(p.x)));
  const dy = game.terrain[ix + 6] - game.terrain[ix - 6];
  p.slopeRad = Math.max(-0.55, Math.min(0.55, Math.atan2(dy, 12)));
}

function buildRoundBattlefield() {
  if (net.active && !net.isHost) return;

  const biomes = ['forest', 'mountains', 'desert', 'volcano', 'arctic', 'canyon'];
  if (game.terrainChoice === 'random') {
    const pickIdx = Math.abs((game.seed * 31 + game.round * 17 + Math.floor(game.rng() * 100))) % biomes.length;
    game.biome = biomes[pickIdx];
  } else {
    game.biome = game.terrainChoice;
  }

  const weathers = ['sun', 'rain', 'snow'];
  game.weather = game.weatherChoice === 'auto'
    ? (game.biome === 'mountains' || game.biome === 'arctic' ? 'snow'
      : game.biome === 'desert' || game.biome === 'volcano' || game.biome === 'canyon' ? 'sun'
      : weathers[Math.floor(game.rng() * 2)])
    : game.weatherChoice;

  game.wind = Math.round((game.rng() - 0.5) * 86);
  game.sunX = 240 + game.rng() * 440;
  game.turnCounter = 0;
  game.hazardY = STAGE_H + 60;
  game.craters = [];
  game.crates = [];
  game.shockwaves = [];
  game.emotes = [];
  game.killFeed = [];
  game.floatingTexts = [];
  game.clouds = Array.from({ length: 5 }, (_, i) => ({
    x: i * 310 + game.rng() * 120,
    y: 72 + game.rng() * 108,
    scale: 0.75 + game.rng() * 0.6
  }));
  game.birds = Array.from({ length: 4 }, (_, i) => ({
    x: 180 + i * 320,
    y: 120 + (i % 2) * 45,
    vx: 26 + game.rng() * 18,
    wing: i * 1.4
  }));
  game.portals = [
    { x: Math.round(420 + game.rng() * 180), y: Math.round(175 + game.rng() * 95), r: 24, color: '#38bdf8' },
    { x: Math.round(840 + game.rng() * 180), y: Math.round(175 + game.rng() * 95), r: 24, color: '#f97316' }
  ];
  game.bumpers = [
    { x: Math.round(640 + game.rng() * 160), y: Math.round(145 + game.rng() * 80), r: 22 }
  ];

  const f1 = 0.0042 + game.rng() * 0.0022;
  const f2 = 0.0095 + game.rng() * 0.004;
  const p1 = game.rng() * Math.PI * 2;
  const p2 = game.rng() * Math.PI * 2;
  const amp1 = (game.biome === 'mountains' || game.biome === 'volcano') ? 165 : game.biome === 'desert' ? 90 : 128;
  const amp2 = (game.biome === 'mountains' || game.biome === 'canyon') ? 68 : 38;
  const baseH = game.biome === 'desert' ? 565 : 535;

  for (let x = 0; x < STAGE_W; x++) {
    let y = baseH - Math.sin(x * f1 + p1) * amp1 - Math.cos(x * f2 + p2) * amp2;
    if (game.biome === 'canyon') {
      y += Math.sin(x * 0.018) > 0.35 ? 54 : -28;
    }
    game.terrain[x] = Math.max(245, Math.min(STAGE_H - 75, y));
  }

  game.fossils = Array.from({ length: 18 }, () => ({
    x: Math.round(60 + game.rng() * (STAGE_W - 120)),
    y: Math.round(520 + game.rng() * 250),
    r: Math.round(4 + game.rng() * 7)
  }));

  game.trees = [];
  if (game.biome === 'forest' || game.biome === 'mountains' || game.biome === 'arctic' || game.biome === 'desert') {
    for (let x = 60; x < STAGE_W - 60; x += 52) {
      if (game.rng() < 0.5) {
        game.trees.push({ x, scale: 0.7 + game.rng() * 0.65 });
      }
    }
  }

  const count = game.players.length;
  const margin = 120;
  const span = (STAGE_W - margin * 2) / Math.max(1, count - 1);
  game.players.forEach((p, idx) => {
    const tx = Math.round(margin + span * idx + (game.rng() - 0.5) * 65);
    p.x = Math.max(85, Math.min(STAGE_W - 85, tx));
    const gy = game.terrain[Math.floor(p.x)];
    for (let dx = -22; dx <= 22; dx++) {
      const sx = Math.floor(p.x) + dx;
      if (sx >= 0 && sx < STAGE_W) game.terrain[sx] = gy;
    }
    p.y = gy;
    p.slopeRad = 0;
    p.hp = p.disconnected ? 0 : p.maxHp;
    p.fuel = p.maxFuel;
    p.angle = p.x < STAGE_W / 2 ? 58 : 122;
    p.lastAim = null;
  });
}

function broadcastAuthoritativeRoundStart(targetClientId = null) {
  if (!game || !net.active || !net.isHost) return;
  netSend({
    type: 'ROUND_START',
    round: game.round,
    totalRounds: game.totalRounds,
    biome: game.biome,
    weather: game.weather,
    wind: game.wind,
    sunX: game.sunX,
    clouds: game.clouds,
    trees: game.trees,
    crates: game.crates,
    portals: game.portals,
    bumpers: game.bumpers,
    terrain: Array.from(game.terrain, v => Math.round(v)),
    players: serializePlayersSnapshot(),
    turnIdx: game.turnIdx,
    turnLimit: game.turnLimit
  }, targetClientId);
}

function ensureAllGuestsAckRound() {
  if (!game || !net.active || !net.isHost) return;
  clearInterval(roundSyncRetryTimer);
  roundSyncRetryTimer = setInterval(() => {
    if (!game || game.phase !== 'battle' || !net.active || !net.isHost) {
      clearInterval(roundSyncRetryTimer);
      return;
    }
    let allAcked = true;
    net.remoteGuests.forEach((info, sid) => {
      if (info.ackedRound !== game.round) {
        allAcked = false;
        broadcastAuthoritativeRoundStart(sid);
      }
    });
    if (allAcked) clearInterval(roundSyncRetryTimer);
  }, 900);
}

function applyAuthoritativeRoundState(msg) {
  if (!game) return;
  game.round = msg.round;
  game.biome = msg.biome;
  game.weather = msg.weather;
  game.wind = msg.wind;
  game.sunX = msg.sunX;
  game.clouds = msg.clouds || [];
  game.trees = msg.trees || [];
  game.crates = msg.crates || [];
  game.portals = msg.portals || [];
  game.bumpers = msg.bumpers || [];
  game.turnCounter = 0;
  game.hazardY = STAGE_H + 60;
  game.craters = [];
  game.shockwaves = [];
  game.emotes = [];
  game.killFeed = [];
  game.floatingTexts = [];
  game.projectiles = [];
  game.particles = [];
  game.explosions = [];
  if (Array.isArray(msg.terrain)) {
    for (let i = 0; i < Math.min(STAGE_W, msg.terrain.length); i++) {
      game.terrain[i] = msg.terrain[i];
    }
  }
  applyPlayersSnapshot(msg.players);
  game.turnIdx = msg.turnIdx;
  game.turnTimeLeft = msg.turnLimit || game.turnLimit;
  game.phase = 'battle';
  showScreen('battle-screen');
  resizeBattleCanvas();
  syncClassicHUD();
}

function beginBattleRound() {
  if (net.active && !net.isHost) {
    showScreen('loading-screen');
    setText('loading-label', 'SYNCING BATTLEFIELD FROM HOST....');
    netSend({ type: 'REQ_ROUND_START' });
    return;
  }

  buildRoundBattlefield();
  game.phase = 'battle';
  game.turnIdx = (game.round - 1) % game.players.length;
  if (game.players[game.turnIdx]?.hp <= 0) {
    const aliveIdx = game.players.findIndex(p => p.hp > 0);
    if (aliveIdx >= 0) game.turnIdx = aliveIdx;
  }
  game.turnTimeLeft = game.turnLimit;
  game.teleportMode = false;
  game.projectiles = [];
  game.particles = [];
  game.explosions = [];

  if (net.active && net.isHost) {
    net.remoteGuests.forEach(g => { g.ackedRound = 0; });
    broadcastAuthoritativeRoundStart();
    ensureAllGuestsAckRound();
  }

  showScreen('battle-screen');
  resizeBattleCanvas();
  syncClassicHUD();
  maybeTriggerCpuTurn();
}

/* ==================== BATTLE HUD, CRATES, LAVA & PHYSICS ==================== */
function addKillFeed(text) {
  if (!game) return;
  game.killFeed.unshift({ text, life: 5.5 });
  if (game.killFeed.length > 3) game.killFeed.pop();
  const el = $('battle-kill-feed');
  if (el) {
    el.innerHTML = game.killFeed.map(k => `
      <div class="px-2.5 py-0.5 rounded bg-slate-950/75 backdrop-blur-xs border border-white/15 truncate">${k.text}</div>
    `).join('');
  }
}

function triggerEmote(playerIdx, text, broadcast = true) {
  if (!game || !game.players[playerIdx]) return;
  game.emotes = game.emotes.filter(e => e.idx !== playerIdx);
  game.emotes.push({ idx: playerIdx, text, life: 3.2 });
  if (broadcast && net.active) {
    netSend({ type: 'BATTLE_CMD', kind: 'emote', idx: playerIdx, text });
  }
}

function applyLavaCheck(p, dmgAmount = 14, label = '🔥 LAVA') {
  if (!game || !p || p.hp <= 0 || p.disconnected) return false;
  if (typeof game.hazardY !== 'number' || game.hazardY >= STAGE_H) return false;
  if (p.y < game.hazardY - 2) return false;

  const depth = p.y - game.hazardY;
  const actualDmg = depth > 28 ? p.hp : dmgAmount;
  p.hp = Math.max(0, p.hp - actualDmg);
  sfx.clang();
  addFloatingText(p.x, p.y - 34, `${label} -${Math.round(actualDmg)}`, '#fb923c');

  if (game.quality !== 'low') {
    for (let i = 0; i < 6; i++) {
      game.particles.push({
        x: p.x + (Math.random() - 0.5) * 24,
        y: p.y - 2,
        vx: (Math.random() - 0.5) * 45,
        vy: -45 - Math.random() * 55,
        life: 0.45,
        maxLife: 0.45,
        color: i % 2 === 0 ? '#fde047' : '#f97316',
        size: 3.5
      });
    }
  }

  if (p.hp <= 0) {
    addKillFeed(`🌋 ${p.name} melted into the lava!`);
    return true;
  }
  return false;
}

function maybeSpawnSupplyCrate() {
  if (!game || (net.active && !net.isHost)) return;
  if (game.crates.length >= 2 || game.rng() > 0.45) return;
  const types = [
    { kind: 'cash', label: '+$6,000', color: '#facc15' },
    { kind: 'repair', label: '+2 Repair', color: '#4ade80' },
    { kind: 'nuke', label: '+1 Small Atom', color: '#f97316' }
  ];
  const pick = types[Math.floor(game.rng() * types.length)];
  const cx = Math.round(160 + game.rng() * (STAGE_W - 320));
  game.crates.push({ x: cx, y: 40, landed: false, ...pick });
  addKillFeed(`🪂 Supply Crate incoming at ${cx}m!`);
}

function grantCrateReward(p, cr) {
  sfx.click();
  if (cr.kind === 'cash') p.cash += 6000;
  else if (cr.kind === 'repair') p.items.repair = (p.items.repair || 0) + 2;
  else if (cr.kind === 'nuke') p.ammo.small_atom = (p.ammo.small_atom || 0) + 1;
  addFloatingText(p.x, p.y - 38, `🎁 ${cr.label}!`, cr.color);
  addKillFeed(`🎁 ${p.name} collected ${cr.label}!`);
  if (p.type === 'human') recordCareerStat(p.name, p.idx, 'crates', 1);
  syncClassicHUD();
}

function checkCratePickups(p) {
  if (!game || !p || p.hp <= 0) return;
  game.crates = game.crates.filter(cr => {
    if (Math.abs(cr.x - p.x) < 42 && Math.abs(cr.y - p.y) < 44) {
      grantCrateReward(p, cr);
      return false;
    }
    return true;
  });
}

function isLocalTurn() {
  if (!game || game.phase !== 'battle' || game.projectiles.length > 0) return false;
  const p = game.players[game.turnIdx];
  if (!p || p.hp <= 0 || p.type !== 'human') return false;
  if (net.active) return p.idx === net.myPlayerIdx;
  return true;
}

function syncClassicHUD() {
  if (!game) return;
  const p = game.players[game.turnIdx];
  if (!p) return;

  setText('hud-player-name', p.name);
  const dot = $('hud-player-dot');
  if (dot) dot.style.background = p.color;

  setText('hud-fuel-val', String(Math.round(p.fuel)));
  setText('hud-hp-val', String(Math.round(p.hp)));
  setText('hud-repair-cnt', String(p.items.repair || 0));
  setText('hud-chute-cnt', String(p.items.parachute || 0));
  setText('hud-tp-cnt', String(p.items.teleport || 0));

  const sh = $('hud-shield-ring');
  if (sh) {
    sh.textContent = String(Math.round(p.shieldHp));
    sh.style.borderColor = p.shieldHp > 0 ? p.shieldColor : '#94a3b8';
  }

  setText('hud-power-val', String(Math.round(p.power)));
  const pLine = $('power-tri-line');
  if (pLine) pLine.style.top = `${100 - p.power}%`;

  setText('hud-angle-val', `${Math.round(p.angle)}°`);
  setText('mob-aim-readout', `${Math.round(p.angle)}° · ${Math.round(p.power)}%`);
  const aMark = $('angle-bar-marker');
  if (aMark) aMark.style.left = `${(p.angle / 180) * 100}%`;

  const weap = WEAPONS.find(w => w.id === p.selectedWeapon) || WEAPONS[0];
  setText('hud-weap-name', weap.name);
  setText('hud-weap-qty', weap.id === 'small_missile' ? '99' : String(p.ammo[weap.id] || 0));
  drawMiniIcon($('hud-weap-icon'), weap.color, weap.type, weap.id);

  setText('hud-cash-val', `$ ${p.cash}`);
  const wDir = game.wind >= 0 ? '→' : '←';
  setText('hud-wind-display', `☁️ ${wDir} ${Math.abs(game.wind)}`);

  const odPct = Math.min(100, Math.round(p.overdrive || 0));
  setText('hud-od-val', p.overdriveActive ? 'ACTIVE!' : `${odPct}%`);
  setText('mob-od-val', p.overdriveActive ? 'ON' : `${odPct}%`);
  const odBtn = $('btn-overdrive');
  const mobOdBtn = $('touch-overdrive');
  if (odBtn) odBtn.classList.toggle('overdrive-ready', odPct >= 100 && !p.overdriveActive);
  if (mobOdBtn) mobOdBtn.classList.toggle('overdrive-ready', odPct >= 100 && !p.overdriveActive);

  const bLabels = {
    forest: '🌲 Forest', mountains: '🏔️ Mountains', desert: '🏜️ Desert',
    volcano: '🌋 Volcano', arctic: '🌌 Arctic', canyon: '🏜️ Canyon'
  };
  const wLabel = game.weather === 'rain' ? '🌧️ Rain' : game.weather === 'snow' ? '❄️ Snow' : '☀️ Sun';
  setText('battle-round-pill', `Round ${game.round}/${game.totalRounds} • ${bLabels[game.biome] || '🌲 Forest'} • ${wLabel}`);

  if (game.turnLimit > 0) {
    setHidden('hud-timer-badge', false);
    setText('hud-timer-badge', `${Math.ceil(game.turnTimeLeft)}s`);
  } else {
    setHidden('hud-timer-badge', true);
  }

  const sb = $('battle-scoreboard');
  if (sb) {
    const sorted = [...game.players].sort((a, b) => b.score - a.score);
    sb.innerHTML = sorted.map(pl => `
      <div class="sky-score-text flex items-center gap-3 text-sm sm:text-base tracking-wide ${pl.hp <= 0 ? 'opacity-50 line-through' : ''}" style="color:${pl.color}">
        <span>${pl.name.toUpperCase()}</span>
        <span class="min-w-[46px] text-right">${pl.score}</span>
      </div>
    `).join('');
  }

  const banner = $('battle-status-banner');
  if (banner) {
    if (game.teleportMode) {
      banner.textContent = '🌀 Click anywhere on the battlefield to Teleport!';
      banner.classList.remove('hidden');
    } else if (net.active && p.idx !== net.myPlayerIdx && p.type === 'human') {
      banner.textContent = `Waiting for ${p.name}'s turn...`;
      banner.classList.remove('hidden');
    } else if (p.type !== 'human' && p.hp > 0) {
      banner.textContent = `🤖 ${p.name} is aiming...`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }
}

function driveActiveTank(dir, broadcast = true) {
  if (!game) return;
  const p = game.players[game.turnIdx];
  if (!p || p.fuel <= 0 || p.hp <= 0) return;

  const stepPx = 5.5;
  const nx = Math.max(36, Math.min(STAGE_W - 36, p.x + dir * stepPx));
  const curY = game.terrain[Math.floor(p.x)];
  const nxtY = game.terrain[Math.floor(nx)];
  const weatherDrag = game.weather === 'snow' ? 1.25 : game.weather === 'rain' ? 1.15 : 1.0;
  const climbSlope = ((curY - nxtY) / stepPx) * weatherDrag;
  const maxClimb = Math.max(2.35, (p.climb || 1.4) * 1.35);
  if (climbSlope > maxClimb) return;

  p.x = nx;
  p.y = nxtY;
  p.fuel = Math.max(0, p.fuel - 1.5 * weatherDrag);
  p.treadPhase = ((p.treadPhase || 0) + dir * 0.28 + 1) % 1;
  p.bounceY = Math.sin(performance.now() * 0.04) * 1.1;
  updateTankSlope(p);

  const diedInLava = applyLavaCheck(p, 6, '🔥 SCORCH');
  if (diedInLava && (!net.active || net.isHost)) {
    syncClassicHUD();
    settleTanksAndAdvanceTurn();
    return;
  }

  if (game.quality !== 'low') {
    game.particles.push({
      x: p.x - dir * 12 * p.scale,
      y: p.y,
      vx: -dir * (18 + Math.random() * 14),
      vy: -14 - Math.random() * 12,
      life: 0.35, maxLife: 0.35,
      color: game.weather === 'snow' ? '#f8fafc' : (game.biome === 'desert' ? '#fef08a' : '#a8a29e'),
      size: 3.5
    });
  }
  checkCratePickups(p);
  syncClassicHUD();
  if (broadcast && net.active) {
    netSend({ type: 'BATTLE_CMD', kind: 'move', idx: p.idx, x: p.x, y: p.y, fuel: p.fuel });
  }
}

function cycleWeapon(dir) {
  if (!game) return;
  const p = game.players[game.turnIdx];
  const owned = WEAPONS.filter(w => w.id === 'small_missile' || (p.ammo[w.id] || 0) > 0);
  const ci = owned.findIndex(w => w.id === p.selectedWeapon);
  const ni = (ci + dir + owned.length) % owned.length;
  p.selectedWeapon = owned[ni].id;
  syncClassicHUD();
}

function useRepairKit(broadcast = true) {
  if (!game) return;
  const p = game.players[game.turnIdx];
  if (!p || (p.items.repair || 0) <= 0 || p.hp >= p.maxHp) return;
  sfx.click();
  p.items.repair -= 1;
  const healed = Math.min(40, p.maxHp - p.hp);
  p.hp += healed;
  addFloatingText(p.x, p.y - 34, `+${healed} HP`, '#4ade80');
  syncClassicHUD();
  if (broadcast && net.active) {
    netSend({ type: 'BATTLE_CMD', kind: 'repair', idx: p.idx });
  }
}

function activateOverdrive(broadcast = true) {
  if (!game) return;
  const p = game.players[game.turnIdx];
  if (!p || p.hp <= 0 || (p.overdrive || 0) < 100 || p.overdriveActive) {
    showToast('Deal damage to charge Overdrive to 100%!');
    return;
  }
  sfx.click();
  vibrateSafe([30, 40, 60]);
  p.overdrive = 0;
  p.overdriveActive = true;
  const ch = CHASSIS_CATALOG.find(c => c.id === p.chassis) || CHASSIS_CATALOG[0];
  addFloatingText(p.x, p.y - 44, `⚡ ${ch.odName.toUpperCase()}!`, '#facc15');
  addKillFeed(`⚡ ${p.name} activated ${ch.odName}!`);

  if (p.chassis === 'viper') {
    p.fuel += 150;
    p.shieldHp = Math.max(p.shieldHp, 45);
    p.shieldColor = '#38bdf8';
    p.overdriveActive = false;
  } else if (p.chassis === 'goliath') {
    p.shieldHp = Math.max(p.shieldHp, 75);
    p.shieldColor = '#38bdf8';
    p.hp = Math.min(p.maxHp, p.hp + 25);
    p.overdriveActive = false;
  } else if (p.chassis === 'valkyrie') {
    p.items.teleport = (p.items.teleport || 0) + 1;
    p.shieldHp = Math.max(p.shieldHp, 45);
    p.overdriveActive = false;
    showToast('Valkyrie Phase Blink: +1 Teleport & Shield!');
  } else if (p.chassis === 'inferno') {
    p.hp = Math.min(p.maxHp, p.hp + 25);
  }

  syncClassicHUD();
  if (broadcast && net.active) {
    netSend({ type: 'BATTLE_CMD', kind: 'overdrive', idx: p.idx });
  }
}

function fireCurrentWeapon(broadcast = true) {
  if (!game || game.projectiles.length > 0) return;
  const p = game.players[game.turnIdx];
  if (!p || p.hp <= 0) return;
  const weap = WEAPONS.find(w => w.id === p.selectedWeapon) || WEAPONS[0];
  if (weap.id !== 'small_missile') {
    if ((p.ammo[weap.id] || 0) <= 0) {
      p.selectedWeapon = 'small_missile';
      syncClassicHUD();
      return;
    }
    p.ammo[weap.id] -= 1;
  }

  if (broadcast && net.active) {
    netSend({
      type: 'BATTLE_CMD',
      kind: 'fire',
      idx: p.idx,
      x: p.x,
      y: p.y,
      angle: p.angle,
      power: p.power,
      weaponId: weap.id,
      wind: game.wind
    });
  }

  p.lastAim = { angle: p.angle, power: p.power };
  p.recoil = 1.0;
  p.bounceY = 2.4;
  vibrateSafe(35);

  const odActive = Boolean(p.overdriveActive);
  p.overdriveActive = false;
  const effectiveWeap = (odActive && (p.chassis === 'mammoth' || p.chassis === 'inferno'))
    ? { ...weap, radius: Math.round(weap.radius * 1.45), dmg: Math.round(weap.dmg * 1.25) }
    : (odActive && p.chassis === 'spectre')
      ? { ...weap, type: 'laser', dmg: Math.round(weap.dmg * 1.3) }
      : weap;

  sfx.fire(effectiveWeap.type === 'laser');
  const rad = (p.angle * Math.PI) / 180;
  const speed = (p.power / 100) * V_MAX * p.pwrMult;
  const bLen = (p.chassis === 'longbow' || p.chassis === 'spectre' ? 32 : 24) * p.scale;
  const sx = p.x + Math.cos(rad) * bLen;
  const sy = p.y - 14 * p.scale - Math.sin(rad) * bLen;

  for (let m = 0; m < 8; m++) {
    game.particles.push({
      x: sx, y: sy,
      vx: Math.cos(rad + (Math.random() - 0.5) * 0.6) * (95 + Math.random() * 85),
      vy: -Math.sin(rad + (Math.random() - 0.5) * 0.6) * (95 + Math.random() * 85),
      life: 0.24, maxLife: 0.24,
      color: '#fef08a', size: 4.2
    });
  }
  game.particles.push({
    x: p.x, y: p.y - 12 * p.scale,
    vx: -Math.cos(rad) * 35, vy: -95,
    life: 0.55, maxLife: 0.55,
    color: '#eab308', size: 3
  });

  if (effectiveWeap.type === 'airstrike') {
    const targetX = Math.max(90, Math.min(STAGE_W - 90, p.x + Math.cos(rad) * (p.power * 10.5)));
    for (let k = -2; k <= 2; k++) {
      game.projectiles.push({
        ownerIdx: p.idx,
        weap: effectiveWeap,
        x: targetX + k * 42,
        y: 25 + Math.abs(k) * 18,
        vx: game.wind * 0.25,
        vy: 150,
        bounces: 0,
        splitDone: true,
        portalCooldown: 0,
        bumperBoosted: false,
        trail: []
      });
    }
  } else {
    const speedMult = effectiveWeap.type === 'laser' ? 1.45 : 1.0;
    const salvoCount = (odActive && (p.chassis === 'm26' || p.chassis === 'crusher')) ? 2 : 1;
    for (let sIdx = 0; sIdx < salvoCount; sIdx++) {
      const spreadRad = sIdx === 0 ? rad : rad + 0.055;
      game.projectiles.push({
        ownerIdx: p.idx,
        weap: effectiveWeap,
        x: sx,
        y: sy,
        vx: Math.cos(spreadRad) * speed * speedMult,
        vy: -Math.sin(spreadRad) * speed * speedMult,
        bounces: effectiveWeap.type === 'bounce' ? 3 : 0,
        splitDone: false,
        portalCooldown: 0,
        bumperBoosted: false,
        trail: []
      });
    }
  }

  if (weap.id !== 'small_missile' && (p.ammo[weap.id] || 0) <= 0) {
    p.selectedWeapon = 'small_missile';
  }
  syncClassicHUD();
}

function applyRemoteBattleCmd(msg) {
  if (!game || game.phase !== 'battle') return;
  const p = game.players[msg.idx];
  if (!p) return;
  if (msg.kind === 'move') {
    p.x = msg.x; p.y = msg.y; p.fuel = msg.fuel;
    updateTankSlope(p);
    applyLavaCheck(p, 6, '🔥 SCORCH');
    checkCratePickups(p);
    syncClassicHUD();
  } else if (msg.kind === 'repair') {
    useRepairKit(false);
  } else if (msg.kind === 'overdrive') {
    activateOverdrive(false);
  } else if (msg.kind === 'emote') {
    triggerEmote(msg.idx, msg.text, false);
  } else if (msg.kind === 'teleport') {
    p.items.teleport = Math.max(0, (p.items.teleport || 0) - 1);
    p.x = msg.x; p.y = game.terrain[Math.floor(msg.x)];
    updateTankSlope(p);
    addFloatingText(p.x, p.y - 34, '🌀 WARP!', '#c084fc');
    checkCratePickups(p);
    syncClassicHUD();
  } else if (msg.kind === 'pass') {
    showToast(`${p.name} passed their turn.`);
    if (!net.active || net.isHost) settleTanksAndAdvanceTurn();
  } else if (msg.kind === 'fire') {
    if (typeof msg.x === 'number') p.x = msg.x;
    if (typeof msg.y === 'number') p.y = msg.y;
    if (typeof msg.wind === 'number') game.wind = msg.wind;
    p.angle = msg.angle;
    p.power = msg.power;
    p.selectedWeapon = msg.weaponId;
    fireCurrentWeapon(false);
  }
}

function addFloatingText(x, y, text, color = '#ffffff') {
  if (!game) return;
  game.floatingTexts.push({ x, y, text, color, life: 1.25, maxLife: 1.25 });
}

function triggerCameraShake() {
  const wrap = $('canvas-wrap');
  if (!wrap) return;
  wrap.classList.remove('shake-active');
  void wrap.offsetWidth;
  wrap.classList.add('shake-active');
}

function detonateProjectile(proj) {
  const { x, y, weap, ownerIdx } = proj;
  const owner = game.players[ownerIdx];
  const radius = weap.radius * (owner ? owner.blastMult : 1);
  const isBig = weap.type === 'nuke' || weap.type === 'volcano' || radius >= 55;
  sfx.boom(isBig);
  vibrateSafe(isBig ? [60, 30, 80] : 40);
  if (isBig) {
    triggerCameraShake();
    game.hitStopTimer = 0.045;
  }

  game.shockwaves.push({ x, y, r: 8, maxR: radius * 2.2, life: 0.44, maxLife: 0.44 });

  game.explosions.push({
    x, y, maxR: radius * 1.3, t: 0, dur: isBig ? 0.68 : 0.38,
    isNuke: weap.type === 'nuke', isDirt: weap.type === 'dirt', isLaser: weap.type === 'laser'
  });

  const pCount = game.quality === 'low' ? 12 : isBig ? 42 : 22;
  for (let i = 0; i < pCount; i++) {
    const a = -Math.PI * Math.random();
    const spd = 70 + Math.random() * (isBig ? 260 : 165);
    const isDebris = i % 3 === 0;
    game.particles.push({
      x, y,
      vx: Math.cos(a) * spd + (Math.random() - 0.5) * 60,
      vy: Math.sin(a) * spd - 45,
      life: isDebris ? (0.75 + Math.random() * 0.4) : (0.45 + Math.random() * 0.4),
      maxLife: 1.15,
      color: isDebris ? '#44403c' : (weap.type === 'dirt' ? '#84cc16' : (i % 2 === 0 ? '#f97316' : '#fef08a')),
      size: isDebris ? (isBig ? 5.5 : 4) : (isBig ? 5 : 3.5)
    });
  }

  if (owner && owner.hp > 0 && Array.isArray(game.crates)) {
    game.crates = game.crates.filter(cr => {
      if (Math.hypot(cr.x - x, (cr.y - 10) - y) <= radius + 24) {
        grantCrateReward(owner, cr);
        return false;
      }
      return true;
    });
  }

  const ix = Math.round(x);
  const rInt = Math.ceil(radius);
  if (weap.type !== 'dirt') {
    game.craters.push({ x: ix, r: rInt });
    if (game.craters.length > 45) game.craters.shift();
  }
  for (let dx = -rInt; dx <= rInt; dx++) {
    const tx = ix + dx;
    if (tx < 0 || tx >= STAGE_W) continue;
    const chord = Math.sqrt(Math.max(0, radius * radius - dx * dx));
    if (weap.type === 'dirt') {
      game.terrain[tx] = Math.max(140, game.terrain[tx] - chord * 0.85);
    } else if (weap.type === 'bunker') {
      const pit = y + chord * 1.75;
      if (pit > game.terrain[tx]) game.terrain[tx] = Math.min(STAGE_H - 18, pit);
    } else {
      const pit = y + chord * 0.85;
      if (pit > game.terrain[tx]) game.terrain[tx] = Math.min(STAGE_H - 18, pit);
    }
  }

  if (weap.type === 'volcano') {
    const lavaWeap = { id: 'lava', name: 'Lava', dmg: 18, radius: 22, type: 'shell', color: '#f97316' };
    for (let i = 0; i < 8; i++) {
      const a = (-140 + (i / 7) * 100) * (Math.PI / 180);
      const spd = 230 + (i % 3) * 55;
      game.projectiles.push({
        ownerIdx, weap: lavaWeap, x, y: y - 10,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        bounces: 0, splitDone: true, portalCooldown: 0, bumperBoosted: false, trail: []
      });
    }
  }

  game.players.forEach(target => {
    if (target.hp <= 0) return;
    const dist = Math.hypot(target.x - x, (target.y - 10) - y);
    if (dist <= radius + 18 * target.scale) {
      const falloff = Math.max(0.22, 1 - dist / (radius + 22));
      let dmg = Math.round(weap.dmg * falloff * (1 - Math.min(0.45, target.armorLevel * 0.12)));
      let absorbed = 0;
      if (target.shieldHp > 0) {
        absorbed = Math.min(target.shieldHp, dmg);
        target.shieldHp -= absorbed;
        dmg -= absorbed;
      }
      if (absorbed > 0) {
        sfx.clang();
        addFloatingText(target.x, target.y - 42, `SHIELD -${absorbed}`, '#38bdf8');
      }
      if (dmg > 0) {
        target.hp = Math.max(0, target.hp - dmg);
        addFloatingText(target.x, target.y - 26, `-${dmg}`, '#ef4444');
        if (owner && owner.idx !== target.idx) {
          const sMult = owner.salvageMult || 1;
          const shotDist = Math.abs(owner.x - target.x);
          owner.score += dmg * 100 + (target.hp === 0 ? 1500 : 0);
          owner.cash += Math.round((dmg * 68 + (target.hp === 0 ? 2250 : 0)) * sMult * 1.5);
          owner.matchDmg = (owner.matchDmg || 0) + dmg;
          owner.overdrive = Math.min(100, (owner.overdrive || 0) + Math.round(dmg * 1.45));
          if (target.hp === 0) owner.matchKills = (owner.matchKills || 0) + 1;
          addKillFeed(`💥 ${owner.name} hit ${target.name} (-${dmg} HP)${target.hp === 0 ? ' ☠️' : ''}`);
          if (owner.type === 'human') {
            recordCareerStat(owner.name, owner.idx, 'dmg', dmg);
            if (shotDist >= 750) recordCareerStat(owner.name, owner.idx, 'longHits', 1);
            if (target.hp === 0) recordCareerStat(owner.name, owner.idx, 'kills', 1);
          }
        }
      }
    }
  });
}

function settleTanksAndAdvanceTurn() {
  if (!game || game.phase !== 'battle') return;

  if (net.active && !net.isHost) {
    clearTimeout(turnSyncFallbackTimer);
    turnSyncFallbackTimer = setTimeout(() => {
      if (game && game.phase === 'battle') syncClassicHUD();
    }, 1600);
    return;
  }

  game.players.forEach(p => {
    if (p.hp <= 0) return;
    const gy = game.terrain[Math.floor(p.x)];
    const drop = gy - p.y;
    if (drop > 28) {
      if ((p.items.parachute || 0) > 0) {
        p.items.parachute -= 1;
        addFloatingText(p.x, gy - 32, '🪂 SAFE!', '#bef264');
      } else {
        const fd = Math.round((drop - 28) * 0.35);
        p.hp = Math.max(0, p.hp - fd);
        if (fd > 0) addFloatingText(p.x, gy - 32, `FALL -${fd}`, '#fb923c');
      }
    }
    p.y = gy;
    p.bounceY = 1.8;
    updateTankSlope(p);
    checkCratePickups(p);
  });

  game.turnCounter = (game.turnCounter || 0) + 1;
  if (game.turnCounter >= 16) {
    game.hazardY = Math.max(STAGE_H - 240, game.hazardY - 12);
    if (game.turnCounter === 16) {
      addKillFeed('🌋 SUDDEN DEATH! Molten lava rising slowly!');
    }
    game.players.forEach(pl => {
      if (pl.hp > 0 && !pl.disconnected) {
        applyLavaCheck(pl, 18, '🔥 LAVA');
      }
    });
  }

  const alive = game.players.filter(p => p.hp > 0 && !p.disconnected);
  if (alive.length <= 1) {
    if (net.active && net.isHost) {
      netSend({
        type: 'TURN_RESULT',
        roundOver: true,
        terrain: Array.from(game.terrain, v => Math.round(v)),
        players: serializePlayersSnapshot(),
        crates: game.crates,
        hazardY: game.hazardY,
        turnIdx: game.turnIdx,
        wind: game.wind
      });
    }
    finishRound(alive[0] || null);
    return;
  }

  let next = game.turnIdx;
  for (let i = 0; i < game.players.length; i++) {
    next = (next + 1) % game.players.length;
    if (game.players[next].hp > 0 && !game.players[next].disconnected) break;
  }
  game.turnIdx = next;
  game.turnTimeLeft = game.turnLimit;
  game.wind = Math.max(-65, Math.min(65, game.wind + Math.round((game.rng() - 0.5) * 18)));
  maybeSpawnSupplyCrate();

  if (net.active && net.isHost) {
    netSend({
      type: 'TURN_RESULT',
      roundOver: false,
      terrain: Array.from(game.terrain, v => Math.round(v)),
      players: serializePlayersSnapshot(),
      crates: game.crates,
      hazardY: game.hazardY,
      turnIdx: game.turnIdx,
      wind: game.wind
    });
  }
  syncClassicHUD();
  maybeTriggerCpuTurn();
}

function applyAuthoritativeTurnResult(msg) {
  clearTimeout(turnSyncFallbackTimer);
  if (!game) return;
  game.projectiles = [];
  if (Array.isArray(msg.terrain)) {
    for (let i = 0; i < Math.min(STAGE_W, msg.terrain.length); i++) {
      game.terrain[i] = msg.terrain[i];
    }
  }
  if (Array.isArray(msg.crates)) game.crates = msg.crates;
  if (typeof msg.hazardY === 'number') game.hazardY = msg.hazardY;
  applyPlayersSnapshot(msg.players);
  game.wind = msg.wind;
  game.turnIdx = msg.turnIdx;
  game.turnTimeLeft = game.turnLimit;
  syncClassicHUD();
  const alive = game.players.filter(p => p.hp > 0 && !p.disconnected);
  if (msg.roundOver || alive.length <= 1) {
    finishRound(alive[0] || null);
  }
}

function maybeTriggerCpuTurn() {
  if (!game || game.phase !== 'battle') return;
  if (net.active && !net.isHost) return;
  const p = game.players[game.turnIdx];
  if (!p || p.type === 'human') return;
  if (p.hp <= 0 || p.disconnected) {
    settleTanksAndAdvanceTurn();
    return;
  }

  setTimeout(() => {
    if (!game || game.phase !== 'battle' || game.turnIdx !== p.idx) return;
    if (p.hp <= 0 || p.disconnected) {
      settleTanksAndAdvanceTurn();
      return;
    }
    const targets = game.players.filter(t => t.idx !== p.idx && t.hp > 0 && !t.disconnected);
    if (targets.length === 0) {
      settleTanksAndAdvanceTurn();
      return;
    }
    const tgt = targets[Math.floor(Math.random() * targets.length)];
    const dx = tgt.x - p.x;
    const dirRight = dx >= 0;

    let bestAngle = dirRight ? 52 : 128;
    let bestPower = 60;
    let bestErr = 99999;
    const angStart = dirRight ? 25 : 105;
    const angEnd = dirRight ? 75 : 155;
    const windMult = (game.weather === 'rain' || game.biome === 'desert') ? 1.18 : 1.0;

    for (let a = angStart; a <= angEnd; a += 6) {
      for (let pwr = 28; pwr <= 96; pwr += 6) {
        const rad = (a * Math.PI) / 180;
        const spd = (pwr / 100) * V_MAX * p.pwrMult;
        let sx = p.x, sy = p.y - 12;
        let vx = Math.cos(rad) * spd, vy = -Math.sin(rad) * spd;
        for (let step = 0; step < 180; step++) {
          const dt = 0.03;
          vx += game.wind * windMult * 0.45 * dt;
          vy += GRAVITY * dt;
          sx += vx * dt;
          sy += vy * dt;
          if (sx < 0 || sx >= STAGE_W || sy > STAGE_H) break;
          if (sy >= game.terrain[Math.floor(sx)]) {
            const err = Math.hypot(sx - tgt.x, sy - tgt.y);
            if (err < bestErr) { bestErr = err; bestAngle = a; bestPower = pwr; }
            break;
          }
        }
      }
    }

    const spread = p.type === 'cpu_easy' ? 14 : p.type === 'cpu_med' ? 6 : 1.8;
    p.angle = Math.max(5, Math.min(175, bestAngle + (Math.random() - 0.5) * spread));
    p.power = Math.max(15, Math.min(100, bestPower + (Math.random() - 0.5) * spread));

    const ownedSpecial = WEAPONS.filter(w => w.id !== 'small_missile' && (p.ammo[w.id] || 0) > 0);
    p.selectedWeapon = ownedSpecial.length > 0 && Math.random() < 0.65
      ? ownedSpecial[Math.floor(Math.random() * ownedSpecial.length)].id
      : 'small_missile';

    syncClassicHUD();
    fireCurrentWeapon(true);
  }, 850);
}

function finishRound(winner) {
  if (!game || game.phase === 'round_end') return;
  game.phase = 'round_end';
  if (winner) {
    const sMult = winner.salvageMult || 1;
    winner.score += 3000;
    winner.cash += Math.round(7500 * sMult * 1.5);
  }

  const isMatchOver = game.round >= game.totalRounds;
  if (isMatchOver && winner) sfx.fanfare();
  const sorted = [...game.players].sort((a, b) => b.score - a.score);
  let earnedChest = false;

  game.players.forEach(p => {
    if (p.type === 'human') {
      const prof = getOrCreateProfile(p.name, p.idx);
      prof.cash = p.cash;
      if (isMatchOver) {
        const isChamp = sorted[0]?.idx === p.idx;
        prof.trophies = Math.max(0, (prof.trophies || 0) + (isChamp ? 30 : -12));
        if (isChamp && (!net.active || p.idx === net.myPlayerIdx)) earnedChest = true;
      }
      persistProfile(prof);
      if (isMatchOver && sorted[0]?.idx === p.idx) {
        recordCareerStat(p.name, p.idx, 'wins', 1);
      }
      if (prof.name.toLowerCase() === primaryProfile.name.toLowerCase()) {
        primaryProfile = getOrCreateProfile(p.name, p.idx);
      }
    }
  });

  setText('round-modal-icon', isMatchOver ? '👑' : '🏆');
  setText('round-modal-title', isMatchOver ? 'VICTORY PODIUM!' : `ROUND ${game.round} COMPLETE`);
  setText('round-modal-sub', winner ? `${winner.name} wins the round! (+$11,250 bonus${isMatchOver ? ' · +30 🏆' : ''})` : 'Draw — mutual destruction!');

  const pod = $('round-podium-visual');
  const mvpEl = $('round-mvp-strip');
  if (pod && mvpEl) {
    if (isMatchOver) {
      pod.classList.remove('hidden');
      mvpEl.classList.remove('hidden');
      const order = [sorted[1], sorted[0], sorted[2]];
      const heights = ['h-12', 'h-20', 'h-9'];
      const medals = ['🥈 #2', '🥇 #1', '🥉 #3'];
      pod.innerHTML = order.map((pl, idx) => {
        if (!pl) return '<div></div>';
        return `
          <div class="flex flex-col items-center">
            <span class="text-[10px] font-black text-white truncate max-w-full mb-1">${pl.name}</span>
            <div class="w-full ${heights[idx]} rounded-t-lg bg-emerald-700 border border-emerald-400/50 flex items-center justify-center text-white font-black text-xs shadow">
              ${medals[idx]}
            </div>
          </div>
        `;
      }).join('');

      const topDmg = [...game.players].sort((a, b) => (b.matchDmg || 0) - (a.matchDmg || 0))[0];
      const topKills = [...game.players].sort((a, b) => (b.matchKills || 0) - (a.matchKills || 0))[0];
      mvpEl.innerHTML = `
        ${topDmg && topDmg.matchDmg > 0 ? `<span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200">💥 Demolitionist: ${topDmg.name} (${topDmg.matchDmg} DMG)</span>` : ''}
        ${topKills && topKills.matchKills > 0 ? `<span class="px-2.5 py-0.5 rounded-full bg-red-500/20 border border-red-400/50 text-red-200">☠️ Executioner: ${topKills.name} (${topKills.matchKills} KOs)</span>` : ''}
      `;
    } else {
      pod.classList.add('hidden');
      mvpEl.classList.add('hidden');
    }
  }

  setHidden('victory-chest-box', !earnedChest);
  const chestBtn = $('btn-open-chest');
  if (chestBtn) { chestBtn.disabled = false; chestBtn.textContent = 'OPEN CHEST'; }

  const rematchBtn = $('btn-round-rematch');
  if (rematchBtn) {
    setHidden('btn-round-rematch', !isMatchOver || (net.active && !net.isHost));
  }

  const st = $('round-modal-standings');
  if (st) {
    st.innerHTML = sorted.map((p, i) => `
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="text-amber-300">#${i + 1}</span>
          <span class="w-3 h-3 rounded-full inline-block" style="background:${p.color}"></span>
          <span>${p.name}</span>
        </div>
        <span class="text-emerald-400">${p.score} pts · $${p.cash.toLocaleString()}</span>
      </div>
    `).join('');
  }

  const btn = $('btn-round-next');
  if (btn) {
    if (net.active && !net.isHost) {
      btn.disabled = true;
      btn.textContent = 'WAITING FOR HOST...';
    } else {
      btn.disabled = false;
      btn.textContent = isMatchOver ? 'RETURN TO MENU' : `SHOP FOR ROUND ${game.round + 1}`;
    }
  }
  setHidden('round-modal', false);
}

function advanceAfterRoundModal(broadcast = true) {
  if (!game) return;
  setHidden('round-modal', true);
  if (broadcast && net.active && net.isHost) {
    netSend({ type: 'ROUND_NEXT' });
  }
  if (game.round >= game.totalRounds) {
    if (net.active) {
      game = null;
      showScreen('lobby-screen');
      renderLobbyRoster();
      updateLobbyUI();
      if (net.isHost) startPublicLobbyBeacon();
    } else {
      game = null;
      showScreen('title-screen');
      renderTitleBackground();
      refreshTitleProfileCard();
    }
  } else {
    game.round += 1;
    openShopPhase();
  }
}

/* ==================== FIXED-TIMESTEP SIMULATION ==================== */
let physAccum = 0;
const FIXED_DT = 1 / 60;

function stepSimulation(dt) {
  if (!game || game.phase !== 'battle') return;

  const activePl = game.players[game.turnIdx];
  if ((!activePl || activePl.hp <= 0 || activePl.disconnected) && game.projectiles.length === 0) {
    settleTanksAndAdvanceTurn();
    return;
  }

  if (game.hitStopTimer > 0) {
    game.hitStopTimer = Math.max(0, game.hitStopTimer - dt);
    return;
  }

  let targetZoom = 1.0;
  let targetX = STAGE_W / 2;
  let targetY = STAGE_H / 2;
  if (game.followCam && game.projectiles.length > 0) {
    const lead = game.projectiles[0];
    targetZoom = 1.16;
    targetX = Math.max(STAGE_W / (2 * targetZoom), Math.min(STAGE_W - STAGE_W / (2 * targetZoom), lead.x));
    targetY = Math.max(STAGE_H / (2 * targetZoom), Math.min(STAGE_H - STAGE_H / (2 * targetZoom), lead.y));
  }
  game.camZoom += (targetZoom - game.camZoom) * Math.min(1, dt * 5);
  game.camX += (targetX - game.camX) * Math.min(1, dt * 5);
  game.camY += (targetY - game.camY) * Math.min(1, dt * 5);

  if (game.turnLimit > 0 && game.projectiles.length === 0) {
    const prevSec = Math.ceil(game.turnTimeLeft);
    game.turnTimeLeft = Math.max(0, game.turnTimeLeft - dt);
    if (Math.ceil(game.turnTimeLeft) !== prevSec) {
      setText('hud-timer-badge', `${Math.ceil(game.turnTimeLeft)}s`);
    }
    if (game.turnTimeLeft <= 0 && (!net.active || net.isHost)) {
      showToast('Time expired! Turn skipped.');
      settleTanksAndAdvanceTurn();
      return;
    }
  }

  game.sunX += 7 * dt;
  if (game.sunX > STAGE_W + 90) game.sunX = -90;
  game.clouds.forEach(c => {
    c.x += (12 + game.wind * 0.4) * dt;
    if (c.x > STAGE_W + 120) c.x = -120;
    if (c.x < -120) c.x = STAGE_W + 120;
  });
  game.birds.forEach(b => {
    b.x += (b.vx + game.wind * 0.25) * dt;
    b.wing += dt * 9;
    if (b.x > STAGE_W + 60) b.x = -60;
    if (b.x < -60) b.x = STAGE_W + 60;
  });

  game.crates.forEach(cr => {
    const gy = game.terrain[Math.floor(cr.x)] || (STAGE_H - 80);
    if (cr.y < gy) {
      cr.y = Math.min(gy, cr.y + 72 * dt);
      cr.landed = cr.y >= gy;
    } else {
      cr.y = gy;
      cr.landed = true;
    }
  });

  // Low-HP smoke & sparks (automatically stops once repaired above threshold)
  game.players.forEach(p => {
    if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 4.5);
    if (p.bounceY > 0) p.bounceY = Math.max(0, p.bounceY - dt * 8);
    if (p.hp > 0 && p.hp < p.maxHp * 0.65) {
      const ratio = p.hp / Math.max(1, p.maxHp);
      if (Math.random() < dt * (ratio < 0.3 ? 13 : 7)) {
        game.particles.push({
          x: p.x + (Math.random() - 0.5) * 14,
          y: p.y - 12 * p.scale,
          vx: game.wind * 0.3 + (Math.random() - 0.5) * 18,
          vy: -42 - Math.random() * 28,
          life: 0.75, maxLife: 0.75,
          color: ratio < 0.25 && Math.random() < 0.35 ? '#facc15' : 'rgba(51, 65, 85, 0.75)',
          size: ratio < 0.25 ? 4.5 : 3.8
        });
      }
    }
  });

  if (game.weather === 'rain' || game.weather === 'snow') {
    const cap = game.quality === 'low' ? 35 : 95;
    while (game.weatherParticles.length < cap) {
      game.weatherParticles.push({
        x: Math.random() * STAGE_W,
        y: Math.random() * STAGE_H,
        spd: game.weather === 'rain' ? (440 + Math.random() * 140) : (55 + Math.random() * 45)
      });
    }
    game.weatherParticles.forEach(wp => {
      wp.y += wp.spd * dt;
      wp.x += (game.wind * (game.weather === 'rain' ? 1.8 : 0.9)) * dt;
      if (wp.x < 0) wp.x += STAGE_W;
      if (wp.x >= STAGE_W) wp.x -= STAGE_W;
      const gy = game.terrain[Math.floor(wp.x)] || STAGE_H;
      if (wp.y >= gy) {
        if (game.weather === 'rain' && game.quality !== 'low' && Math.random() < 0.35) {
          game.splashRings.push({ x: wp.x, y: gy, r: 2, life: 0.25 });
        }
        wp.y = -10;
        wp.x = Math.random() * STAGE_W;
      }
    });
  }
  game.splashRings = game.splashRings.filter(sr => { sr.r += 24 * dt; sr.life -= dt; return sr.life > 0; });

  game.floatingTexts = game.floatingTexts.filter(ft => { ft.y -= 28 * dt; ft.life -= dt; return ft.life > 0; });
  game.emotes = game.emotes.filter(em => { em.life -= dt; return em.life > 0; });
  game.shockwaves = game.shockwaves.filter(sw => {
    sw.life -= dt;
    sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
    return sw.life > 0;
  });
  game.particles = game.particles.filter(pt => {
    pt.vy += 260 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    return pt.life > 0;
  });
  game.explosions = game.explosions.filter(ex => { ex.t += dt; return ex.t < ex.dur; });

  if (game.projectiles.length > 0) {
    physAccum += dt;
    const windMult = (game.weather === 'rain' || game.biome === 'desert') ? 1.18 : 1.0;
    while (physAccum >= FIXED_DT) {
      physAccum -= FIXED_DT;
      const survivors = [];
      let anyEnded = false;

      for (const proj of game.projectiles) {
        const prevVy = proj.vy;
        if (proj.portalCooldown > 0) proj.portalCooldown -= FIXED_DT;
        if (proj.weap.type !== 'laser') {
          proj.vx += game.wind * windMult * 0.45 * FIXED_DT;
          proj.vy += GRAVITY * FIXED_DT;
        }
        proj.x += proj.vx * FIXED_DT;
        proj.y += proj.vy * FIXED_DT;
        proj.trail.push({ x: proj.x, y: proj.y });
        if (proj.trail.length > 26) proj.trail.shift();

        if (game.portals && game.portals.length === 2 && proj.portalCooldown <= 0) {
          for (let pi = 0; pi < 2; pi++) {
            const pIn = game.portals[pi];
            if (Math.hypot(proj.x - pIn.x, proj.y - pIn.y) <= pIn.r) {
              const pOut = game.portals[1 - pi];
              proj.x = pOut.x;
              proj.y = pOut.y;
              proj.portalCooldown = 0.45;
              proj.trail = [];
              sfx.click();
              addFloatingText(pOut.x, pOut.y - 24, '🌀 PORTAL!', '#38bdf8');
              break;
            }
          }
        }

        if (game.bumpers && !proj.bumperBoosted) {
          for (const bmp of game.bumpers) {
            if (Math.hypot(proj.x - bmp.x, proj.y - bmp.y) <= bmp.r) {
              proj.bumperBoosted = true;
              proj.weap = { ...proj.weap, dmg: Math.round(proj.weap.dmg * 1.5), radius: Math.round(proj.weap.radius * 1.2) };
              sfx.click();
              addFloatingText(bmp.x, bmp.y - 24, '⭐ 1.5× BOOST!', '#facc15');
              break;
            }
          }
        }

        if ((proj.weap.type === 'shower' || proj.weap.type === 'napalm') && !proj.splitDone && prevVy <= 0 && proj.vy > 0) {
          proj.splitDone = true;
          const count = proj.weap.type === 'napalm' ? 7 : 6;
          const subWeap = { ...proj.weap, type: 'shell', dmg: proj.weap.dmg, radius: proj.weap.radius };
          for (let k = 0; k < count; k++) {
            const spread = ((k - (count - 1) / 2) * 38);
            survivors.push({
              ownerIdx: proj.ownerIdx, weap: subWeap, x: proj.x, y: proj.y,
              vx: proj.vx + spread, vy: proj.vy + 20, bounces: 0, splitDone: true,
              portalCooldown: 0, bumperBoosted: proj.bumperBoosted, trail: []
            });
          }
          continue;
        }

        if (proj.x < -40 || proj.x > STAGE_W + 40 || proj.y > STAGE_H + 40) {
          anyEnded = true;
          continue;
        }

        let directHit = false;
        for (const t of game.players) {
          if (t.hp <= 0) continue;
          if (Math.hypot(t.x - proj.x, (t.y - 10) - proj.y) < 16 * t.scale) {
            directHit = true;
            break;
          }
        }

        const gy = proj.x >= 0 && proj.x < STAGE_W ? game.terrain[Math.floor(proj.x)] : STAGE_H;
        if (directHit || proj.y >= gy) {
          if (proj.bounces > 0 && !directHit) {
            proj.bounces -= 1;
            proj.y = gy - 3;
            proj.vy = -Math.abs(proj.vy) * 0.62;
            proj.vx *= 0.85;
            sfx.click();
            survivors.push(proj);
          } else {
            detonateProjectile(proj);
            anyEnded = true;
          }
        } else {
          survivors.push(proj);
        }
      }

      game.projectiles = survivors;
      if (anyEnded && game.projectiles.length === 0) {
        physAccum = 0;
        settleTanksAndAdvanceTurn();
        break;
      }
    }
  }
}

function resizeBattleCanvas() {
  const canvas = $('battle-canvas');
  const wrap = $('canvas-wrap');
  if (!canvas || !wrap) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(300, wrap.clientWidth);
  const h = Math.max(200, wrap.clientHeight);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
}

/* ==================== MAIN ANIMATION LOOP ==================== */
let lastFrame = performance.now();
function gameLoop(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (game && game.phase === 'battle') {
    stepSimulation(dt);
    renderBattlefieldScene($('battle-canvas'), game);
  } else {
    if (!$('title-screen')?.classList.contains('hidden')) {
      renderTitleBackground(now);
    }
    const mini = $('title-mini-tank');
    if (mini && primaryProfile) {
      const mctx = mini.getContext('2d');
      mctx.clearRect(0, 0, mini.width, mini.height);
      const skyG = mctx.createLinearGradient(0, 0, 0, mini.height);
      skyG.addColorStop(0, '#0284c7');
      skyG.addColorStop(0.72, '#7dd3fc');
      skyG.addColorStop(1, '#365314');
      mctx.fillStyle = skyG;
      mctx.fillRect(0, 0, mini.width, mini.height);

      mctx.fillStyle = '#3f6212';
      mctx.beginPath();
      mctx.ellipse(mini.width / 2, mini.height + 16, 125, 44, 0, Math.PI, 0);
      mctx.fill();
      mctx.strokeStyle = '#a3e635';
      mctx.lineWidth = 3;
      mctx.beginPath();
      mctx.ellipse(mini.width / 2, mini.height + 16, 125, 44, 0, Math.PI * 1.15, Math.PI * 1.85);
      mctx.stroke();

      const sweepAng = 34 + Math.sin(now * 0.0022) * 14;
      const idleBounce = Math.abs(Math.sin(now * 0.0045)) * 0.8;
      drawTankPreview(mctx, mini.width / 2, 66, primaryProfile.color, primaryProfile.chassis, sweepAng, 1.45, primaryProfile.skin || 'standard', 0, idleBounce, (now * 0.0004) % 1);
    }
  }
  requestAnimationFrame(gameLoop);
}

function bindHoldRepeat(id, actionFn) {
  const el = $(id);
  if (!el) return;
  let holdTimer = null;
  let repeatTimer = null;
  const stop = () => {
    clearTimeout(holdTimer);
    clearInterval(repeatTimer);
    holdTimer = null;
    repeatTimer = null;
  };
  el.addEventListener('pointerdown', e => {
    e.preventDefault();
    actionFn();
    stop();
    holdTimer = setTimeout(() => {
      repeatTimer = setInterval(actionFn, 75);
    }, 240);
  });
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointerleave', stop);
  el.addEventListener('pointercancel', stop);
}

/* ==================== EVENT LISTENERS & INITIALIZATION ==================== */
function bindEvents() {
  on('btn-sound', 'click', () => {
    sfx.enabled = !sfx.enabled;
    setText('btn-sound', sfx.enabled ? '🔊 Sound' : '🔇 Muted');
    if (sfx.enabled) sfx.click();
  });
  on('btn-fullscreen', 'click', () => {
    sfx.click();
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });
  on('btn-help', 'click', () => { sfx.click(); setHidden('help-modal', false); });
  on('btn-close-help', 'click', () => { sfx.click(); setHidden('help-modal', true); });

  on('btn-open-bounties', 'click', () => { sfx.click(); openBountiesModal(); });
  on('btn-close-bounties', 'click', () => { sfx.click(); setHidden('bounties-modal', true); });
  on('btn-open-trophy', 'click', () => { sfx.click(); openTrophyRoadModal(); });
  on('btn-close-trophy', 'click', () => { sfx.click(); setHidden('trophy-modal', true); });

  on('btn-open-auth', 'click', () => { sfx.click(); openAuthModal('login'); });
  on('btn-close-auth', 'click', () => { sfx.click(); setHidden('auth-modal', true); });
  on('tab-auth-login', 'click', () => { sfx.click(); authMode = 'login'; updateAuthTabs(); });
  on('tab-auth-register', 'click', () => { sfx.click(); authMode = 'register'; updateAuthTabs(); });
  on('btn-toggle-pass', 'click', () => {
    const inp = $('auth-password');
    const btn = $('btn-toggle-pass');
    if (!inp || !btn) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
  });
  on('btn-auth-submit', 'click', () => { sfx.click(); submitAuthForm(); });
  on('auth-password', 'keydown', e => { if (e.key === 'Enter') submitAuthForm(); });
  on('btn-logout-account', 'click', () => {
    sfx.click();
    setActiveSessionUser('');
    primaryProfile = getOrCreateProfile('Player 1', 0);
    refreshTitleProfileCard();
    showToast('Logged out.');
  });
  on('btn-aborted-ok', 'click', () => { sfx.click(); setHidden('match-aborted-modal', true); });

  on('btn-open-hangar', 'click', () => { sfx.click(); openHangar(-1); });
  on('btn-lobby-hangar', 'click', () => { sfx.click(); openHangar(net.myPlayerIdx); });
  on('btn-close-hangar', 'click', () => { sfx.click(); setHidden('hangar-modal', true); });
  on('hangar-color-picker', 'input', e => {
    const prof = getHangarProfile();
    if (prof) { prof.color = e.target.value; saveHangarChange(prof); }
  });

  on('btn-mode-create-online', 'click', () => { sfx.click(); hostOnlineRoom(); });
  on('btn-mode-browse-online', 'click', () => {
    sfx.click();
    showScreen('browser-screen');
    scanPublicLobbies();
  });
  on('btn-mode-local', 'click', () => {
    sfx.click();
    leaveOnlineRoom(false);
    primaryProfile = getOrCreateProfile(primaryProfile?.name || 'Player 1', 0);
    roster = [
      { name: primaryProfile.name, type: 'human', profile: primaryProfile },
      makeCpuEntry(1, 'cpu_med')
    ];
    showScreen('local-screen');
    renderLocalRoster();
  });

  on('btn-browser-back', 'click', () => {
    sfx.click();
    stopScanningPublicLobbies();
    showScreen('title-screen');
    renderTitleBackground();
  });
  on('btn-browser-refresh', 'click', () => { sfx.click(); scanPublicLobbies(); });
  on('btn-browser-join-code', 'click', () => {
    sfx.click();
    stopScanningPublicLobbies();
    joinOnlineRoom($('browser-code-input')?.value);
  });

  on('btn-lobby-leave', 'click', () => { sfx.click(); leaveOnlineRoom(true); });
  on('btn-lobby-copy', 'click', () => {
    sfx.click();
    const url = `${window.location.origin}${window.location.pathname}?room=${net.roomCode}`;
    copyTextSafe(url);
    showToast(`Invite link copied! Room Code: ${net.roomCode}`);
  });
  on('btn-lobby-add-cpu', 'click', () => {
    if (!net.isHost || roster.length >= 5) return;
    sfx.click();
    roster.push(makeCpuEntry(roster.length, 'cpu_med'));
    renderLobbyRoster();
    updateLobbyUI();
    broadcastLobbySync();
  });
  document.querySelectorAll('input[name="lobby-terrain"], #lobby-rounds, #lobby-weather, #lobby-timer').forEach(el => {
    el.addEventListener('change', () => { if (net.isHost) broadcastLobbySync(); });
  });
  on('lobby-public-toggle', 'change', e => {
    if (!net.isHost) return;
    if (e.target.checked) startPublicLobbyBeacon();
    else { stopPublicLobbyBeacon(true); setText('lobby-beacon-label', 'Private (code only)'); }
  });
  on('btn-lobby-start', 'click', () => {
    if (!net.isHost) return;
    if (roster.length < 2) {
      showToast('Wait for a friend to join or click "+ Add CPU" so at least 2 commanders play!');
      return;
    }
    sfx.click();
    const s = getLobbySettings();
    startMatchFlow(s.terrain, s.rounds, s.weather, s.turnLimit, Math.floor(Math.random() * 999999), true);
  });

  on('btn-local-back', 'click', () => { sfx.click(); showScreen('title-screen'); renderTitleBackground(); });
  on('btn-local-add-cpu', 'click', () => {
    if (roster.length >= 5) return;
    sfx.click();
    roster.push(makeCpuEntry(roster.length, 'cpu_med'));
    renderLocalRoster();
  });
  on('btn-local-dec', 'click', () => {
    if (roster.length <= 2) return;
    sfx.click();
    roster.pop();
    renderLocalRoster();
  });
  on('btn-local-inc', 'click', () => {
    if (roster.length >= 5) return;
    sfx.click();
    roster.push(makeCpuEntry(roster.length, 'cpu_med'));
    renderLocalRoster();
  });
  on('btn-local-start', 'click', () => {
    sfx.click();
    const terrain = document.querySelector('input[name="local-terrain"]:checked')?.value || 'random';
    const rounds = Number($('local-rounds')?.value || 3);
    const weather = $('local-weather')?.value || 'auto';
    const turnLimit = Number($('local-timer')?.value || 0);
    startMatchFlow(terrain, rounds, weather, turnLimit, Math.floor(Math.random() * 999999), false);
  });

  on('btn-shop-start', 'click', () => handleShopReadyClick());
  on('btn-open-chest', 'click', () => {
    const btn = $('btn-open-chest');
    if (!btn || btn.disabled) return;
    sfx.click();
    vibrateSafe([40, 30, 70]);
    btn.disabled = true;
    btn.textContent = 'OPENED ✓';
    const bonus = 5000 + Math.floor(Math.random() * 5000);
    primaryProfile.cash = (primaryProfile.cash || 20000) + bonus;
    persistProfile(primaryProfile);
    refreshTitleProfileCard();
    setText('victory-chest-desc', `🎉 Cracked open +$${bonus.toLocaleString()} Commander Cash!`);
    showToast(`Victory Chest: +$${bonus.toLocaleString()}!`);
  });
  on('btn-round-rematch', 'click', () => {
    if (!game || (net.active && !net.isHost)) return;
    sfx.click();
    setHidden('round-modal', true);
    startMatchFlow(game.terrainChoice, game.totalRounds, game.weatherChoice, game.turnLimit, Math.floor(Math.random() * 999999), true);
  });
  on('btn-round-next', 'click', () => {
    if (net.active && !net.isHost) return;
    sfx.click();
    advanceAfterRoundModal(true);
  });

  bindHoldRepeat('btn-drive-left', () => { if (isLocalTurn()) driveActiveTank(-1, true); });
  bindHoldRepeat('btn-drive-right', () => { if (isLocalTurn()) driveActiveTank(1, true); });
  on('btn-use-repair', 'click', () => { if (isLocalTurn()) useRepairKit(true); });
  on('btn-overdrive', 'click', () => { if (isLocalTurn()) activateOverdrive(true); });
  on('touch-overdrive', 'click', () => { if (isLocalTurn()) activateOverdrive(true); });
  on('btn-use-teleport', 'click', () => {
    if (!isLocalTurn()) return;
    const p = game.players[game.turnIdx];
    if ((p.items.teleport || 0) <= 0) { showToast('No Teleport charges left!'); return; }
    sfx.click();
    game.teleportMode = !game.teleportMode;
    syncClassicHUD();
  });

  on('btn-cam-follow', 'click', () => {
    if (!game) return;
    sfx.click();
    game.followCam = !game.followCam;
    setText('btn-cam-follow', game.followCam ? '🎥 Follow' : '🎥 Wide');
  });

  document.querySelectorAll('[data-emote]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!game || game.phase !== 'battle') return;
      sfx.click();
      const myIdx = net.active ? net.myPlayerIdx : game.turnIdx;
      triggerEmote(myIdx, btn.dataset.emote, true);
    });
  });

  on('btn-pwr-down', 'click', () => {
    if (!isLocalTurn()) return;
    const p = game.players[game.turnIdx];
    p.power = Math.max(5, p.power - 2);
    syncClassicHUD();
  });
  on('btn-pwr-up', 'click', () => {
    if (!isLocalTurn()) return;
    const p = game.players[game.turnIdx];
    p.power = Math.min(100, p.power + 2);
    syncClassicHUD();
  });
  on('btn-ang-left', 'click', () => {
    if (!isLocalTurn()) return;
    const p = game.players[game.turnIdx];
    p.angle = Math.min(180, p.angle + 2);
    syncClassicHUD();
  });
  on('btn-ang-right', 'click', () => {
    if (!isLocalTurn()) return;
    const p = game.players[game.turnIdx];
    p.angle = Math.max(0, p.angle - 2);
    syncClassicHUD();
  });

  const pTri = $('power-tri-wrap');
  if (pTri) {
    let dragP = false;
    const setP = e => {
      if (!isLocalTurn()) return;
      const rect = pTri.getBoundingClientRect();
      const cy = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
      const pct = Math.round(Math.max(5, Math.min(100, (1 - cy / rect.height) * 100)));
      game.players[game.turnIdx].power = pct;
      syncClassicHUD();
    };
    pTri.addEventListener('pointerdown', e => { dragP = true; pTri.setPointerCapture?.(e.pointerId); setP(e); });
    pTri.addEventListener('pointermove', e => { if (dragP) setP(e); });
    window.addEventListener('pointerup', () => { dragP = false; });
  }

  const aBar = $('angle-bar-wrap');
  if (aBar) {
    let dragA = false;
    const setA = e => {
      if (!isLocalTurn()) return;
      const rect = aBar.getBoundingClientRect();
      const cx = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
      const deg = Math.round(Math.max(0, Math.min(180, (cx / rect.width) * 180)));
      game.players[game.turnIdx].angle = deg;
      syncClassicHUD();
    };
    aBar.addEventListener('pointerdown', e => { dragA = true; aBar.setPointerCapture?.(e.pointerId); setA(e); });
    aBar.addEventListener('pointermove', e => { if (dragA) setA(e); });
    window.addEventListener('pointerup', () => { dragA = false; });
  }

  on('btn-weap-prev', 'click', () => { if (isLocalTurn()) { sfx.click(); cycleWeapon(-1); } });
  on('btn-weap-next', 'click', () => { if (isLocalTurn()) { sfx.click(); cycleWeapon(1); } });
  on('btn-fire', 'click', () => { if (isLocalTurn()) fireCurrentWeapon(true); });

  const passTurnHandler = () => {
    if (!isLocalTurn()) return;
    sfx.click();
    showToast('Turn passed!');
    if (net.active && !net.isHost) {
      netSend({ type: 'BATTLE_CMD', kind: 'pass', idx: game.turnIdx });
    } else {
      settleTanksAndAdvanceTurn();
    }
  };
  on('btn-pass-turn', 'click', passTurnHandler);
  on('touch-pass', 'click', passTurnHandler);

  document.querySelectorAll('input[name="gfx-quality"]').forEach(r => {
    r.addEventListener('change', e => { if (game) game.quality = e.target.value; });
  });
  on('btn-battle-menu', 'click', () => {
    sfx.click();
    if (net.active) {
      leaveOnlineRoom(true);
      showToast('You left the online match.');
    } else {
      game = null;
      showScreen('title-screen');
      renderTitleBackground();
      refreshTitleProfileCard();
    }
  });

  bindHoldRepeat('touch-left', () => { if (isLocalTurn()) driveActiveTank(-1, true); });
  bindHoldRepeat('touch-right', () => { if (isLocalTurn()) driveActiveTank(1, true); });
  bindHoldRepeat('touch-ang-l', () => { if (isLocalTurn()) { game.players[game.turnIdx].angle = Math.min(180, game.players[game.turnIdx].angle + 2); syncClassicHUD(); } });
  bindHoldRepeat('touch-ang-r', () => { if (isLocalTurn()) { game.players[game.turnIdx].angle = Math.max(0, game.players[game.turnIdx].angle - 2); syncClassicHUD(); } });
  bindHoldRepeat('touch-pwr-d', () => { if (isLocalTurn()) { game.players[game.turnIdx].power = Math.max(5, game.players[game.turnIdx].power - 2); syncClassicHUD(); } });
  bindHoldRepeat('touch-pwr-u', () => { if (isLocalTurn()) { game.players[game.turnIdx].power = Math.min(100, game.players[game.turnIdx].power + 2); syncClassicHUD(); } });
  on('touch-fire', 'click', () => { if (isLocalTurn()) fireCurrentWeapon(true); });

  const bCan = $('battle-canvas');
  if (bCan) {
    let aiming = false;
    const updateAimFromPointer = e => {
      if (!isLocalTurn()) return;
      const rect = bCan.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * STAGE_W;
      const sy = ((e.clientY - rect.top) / rect.height) * STAGE_H;
      const p = game.players[game.turnIdx];
      const dx = sx - p.x;
      const dy = (p.y - 10 * p.scale) - sy;
      const deg = Math.round(Math.max(0, Math.min(180, (Math.atan2(dy, dx) * 180) / Math.PI)));
      const dist = Math.hypot(dx, dy);
      const pwr = Math.round(Math.max(10, Math.min(100, (dist / 260) * 100)));
      p.angle = deg;
      p.power = pwr;
      game.aimDrag = { x: sx, y: sy };
      syncClassicHUD();
    };

    bCan.addEventListener('pointerdown', e => {
      if (!isLocalTurn()) return;
      const rect = bCan.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * STAGE_W;
      if (game.teleportMode) {
        const tx = Math.max(45, Math.min(STAGE_W - 45, Math.round(sx)));
        const p = game.players[game.turnIdx];
        p.items.teleport = Math.max(0, (p.items.teleport || 0) - 1);
        p.x = tx;
        p.y = game.terrain[tx];
        updateTankSlope(p);
        game.teleportMode = false;
        addFloatingText(p.x, p.y - 34, '🌀 WARP!', '#c084fc');
        checkCratePickups(p);
        syncClassicHUD();
        if (net.active) netSend({ type: 'BATTLE_CMD', kind: 'teleport', idx: p.idx, x: tx });
        return;
      }
      aiming = true;
      bCan.setPointerCapture?.(e.pointerId);
      updateAimFromPointer(e);
    });
    bCan.addEventListener('pointermove', e => { if (aiming) updateAimFromPointer(e); });
    window.addEventListener('pointerup', () => {
      aiming = false;
      if (game) game.aimDrag = null;
    });
  }

  window.addEventListener('keydown', e => {
    if (!isLocalTurn()) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    const p = game.players[game.turnIdx];
    if (e.key === 'ArrowLeft') { e.preventDefault(); driveActiveTank(-1, true); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); driveActiveTank(1, true); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); p.angle = Math.min(180, p.angle + 1); syncClassicHUD(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); p.angle = Math.max(0, p.angle - 1); syncClassicHUD(); }
    else if (e.key === 'PageUp' || e.key === 'e' || e.key === 'E') { e.preventDefault(); p.power = Math.min(100, p.power + 2); syncClassicHUD(); }
    else if (e.key === 'PageDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); p.power = Math.max(5, p.power - 2); syncClassicHUD(); }
    else if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); cycleWeapon(-1); }
    else if (e.key === 'w' || e.key === 'W') { e.preventDefault(); cycleWeapon(1); }
    else if (e.key === ' ') { e.preventDefault(); fireCurrentWeapon(true); }
  });

  window.addEventListener('pagehide', () => { if (net.active) leaveOnlineRoom(false); });
  window.addEventListener('beforeunload', () => { if (net.active) leaveOnlineRoom(false); });

  window.addEventListener('resize', () => {
    renderTitleBackground();
    if (game && game.phase === 'battle') resizeBattleCanvas();
  });
}

function initApp() {
  NetBus.init();
  bindEvents();
  renderTitleBackground();
  refreshTitleProfileCard();
  requestAnimationFrame(gameLoop);

  const params = new URLSearchParams(window.location.search);
  const roomParam = (params.get('room') || '').trim().toUpperCase();
  if (roomParam.length === 5) {
    setTimeout(() => joinOnlineRoom(roomParam), 350);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
