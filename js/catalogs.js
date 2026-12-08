export const STAGE_W = 1440;
export const STAGE_H = 810;
export const GRAVITY = 560;
export const V_MAX = 890;

export const STORAGE_KEY = 'tanks_classic_accounts_v8';
export const SESSION_KEY = 'tanks_active_session_v8';
export const DEFAULT_COLORS = ['#16a34a', '#2563eb', '#dc2626', '#eab308', '#9333ea'];
export const SWATCH_COLORS = ['#16a34a', '#2563eb', '#dc2626', '#eab308', '#9333ea', '#f97316', '#06b6d4', '#ec4899', '#e5e7eb', '#4b5563'];

export const CHASSIS_CATALOG = [
  { id: 'm26', name: 'M-26 Standard', scale: 1.0, hp: 100, fuel: 250, pwrMult: 1.00, blastMult: 1.00, climb: 1.4, cost: 0, odName: 'Double Salvo', desc: 'Balanced classic main battle tank. Overdrive: Fires twin shells.' },
  { id: 'viper', name: 'Viper Scout', scale: 0.84, hp: 85, fuel: 340, pwrMult: 0.98, blastMult: 0.95, climb: 2.2, cost: 4000, odName: 'Smoke & Turbo', desc: 'Compact low-profile hull, +35% fuel. Overdrive: +150 Fuel & Shield.' },
  { id: 'longbow', name: 'Longbow Artillery', scale: 1.04, hp: 95, fuel: 220, pwrMult: 1.12, blastMult: 1.05, climb: 1.25, cost: 7500, odName: 'Eagle Sight', desc: 'Extended barrel (+12% velocity). Overdrive: Full-arc laser sight.' },
  { id: 'crusher', name: 'Twin-Barrel Crusher', scale: 1.14, hp: 115, fuel: 210, pwrMult: 1.02, blastMult: 1.16, climb: 1.2, cost: 11000, odName: 'Twin Barrage', desc: 'Wide dual-cannon hull (+16% blast). Overdrive: Twin heavy shells.' },
  { id: 'goliath', name: 'Goliath Fortress', scale: 1.24, hp: 140, fuel: 190, pwrMult: 1.06, blastMult: 1.12, climb: 1.1, cost: 15000, odName: 'Aegis Dome', desc: 'Heavy armored juggernaut (140 HP). Overdrive: +75 Shield & +25 HP.' },
  { id: 'mammoth', name: 'Mammoth Siegemaster', scale: 1.30, hp: 165, fuel: 175, pwrMult: 1.08, blastMult: 1.22, climb: 1.05, cost: 22000, odName: 'Mega Warhead', desc: 'Colossal siege hull (+22% blast). Overdrive: +45% next blast size.' },
  { id: 'spectre', name: 'Spectre Rail-Tank', scale: 0.96, hp: 105, fuel: 290, pwrMult: 1.20, blastMult: 1.05, climb: 1.75, cost: 28000, odName: 'Hyper Rail', desc: 'High-velocity rail cannon (+20% range). Overdrive: Zero-wind laser shot.' },
  { id: 'inferno', name: 'Inferno Siege Tank', scale: 1.26, hp: 150, fuel: 210, pwrMult: 1.10, blastMult: 1.25, climb: 1.25, cost: 0, medalReq: 'demo_expert', odName: 'Magma Core', desc: 'UNLOCKED BY MEDAL: +25% blast radius. Overdrive: +45% blast & +25 HP.' },
  { id: 'valkyrie', name: 'Valkyrie Hover-Tank', scale: 0.94, hp: 115, fuel: 380, pwrMult: 1.16, blastMult: 1.08, climb: 3.5, cost: 0, medalReq: 'long_shot', odName: 'Phase Blink', desc: 'UNLOCKED BY MEDAL: Anti-gravity thrusters. Overdrive: Free Teleport + Shield.' }
];

export const TROPHY_ROAD = [
  { trophies: 30, league: '🥉 Bronze II', rewardCash: 4000, desc: 'First promotion bonus' },
  { trophies: 90, league: '🥈 Silver I', rewardCash: 7500, desc: 'Silver Division war chest' },
  { trophies: 180, league: '🥇 Gold I', rewardCash: 12000, desc: 'Gold Division heavy stipend' },
  { trophies: 300, league: '💎 Diamond', rewardCash: 20000, desc: 'Diamond Ace treasury' },
  { trophies: 500, league: '👑 Legend', rewardCash: 35000, desc: 'Supreme Artillery Legend' }
];

export function getLeagueLabel(trophies = 0) {
  if (trophies >= 500) return '👑 Legend';
  if (trophies >= 300) return '💎 Diamond';
  if (trophies >= 180) return '🥇 Gold';
  if (trophies >= 90) return '🥈 Silver';
  return '🥉 Bronze';
}

export const ARMOR_SKINS = [
  { id: 'standard', name: 'Factory Paint', medalReq: null },
  { id: 'camo', name: 'Woodland Camo', medalReq: 'first_blood' },
  { id: 'gold', name: '24K Gold Plate', medalReq: 'champion_5' },
  { id: 'neon', name: 'Cyber Trim', medalReq: 'crate_hunter' }
];

export const CAREER_MEDALS = [
  { id: 'first_blood', name: 'First Blood', desc: 'Destroy 1 enemy tank', rewardText: 'Unlocks Woodland Camo finish', check: p => (p.kills || 0) >= 1 },
  { id: 'demo_expert', name: 'Demolitionist', desc: 'Deal 600+ career damage', rewardText: 'Unlocks Inferno Siege Tank', check: p => (p.totalDamage || 0) >= 600 },
  { id: 'long_shot', name: 'Long-Range Ace', desc: 'Land 3 hits from >750m away', rewardText: 'Unlocks Valkyrie Hover-Tank', check: p => (p.longHits || 0) >= 3 },
  { id: 'crate_hunter', name: 'Supply Runner', desc: 'Collect 3 Air-Drop Crates', rewardText: 'Unlocks Cyber Neon Trim', check: p => (p.cratesCollected || 0) >= 3 },
  { id: 'champion_5', name: 'Armored Champion', desc: 'Win 3 full matches', rewardText: 'Unlocks 24K Gold Plate finish', check: p => (p.wins || 0) >= 3 }
];

export const BOUNTY_TEMPLATES = [
  { id: 'b_dmg', title: 'Heavy Bombardment', desc: 'Deal 150 damage to enemy tanks', target: 150, reward: 6000 },
  { id: 'b_kills', title: 'Tank Hunter', desc: 'Destroy 2 enemy tanks', target: 2, reward: 7500 },
  { id: 'b_crates', title: 'Supply Runner', desc: 'Pick up 1 Parachute Supply Crate', target: 1, reward: 5000 },
  { id: 'b_wins', title: 'Battlefield Victor', desc: 'Win 1 match', target: 1, reward: 9000 }
];

export const PERM_UPGRADES = [
  { id: 'hull', name: 'Reinforced Armor', baseCost: 3000, desc: '+15 Max HP per level' },
  { id: 'engine', name: 'Turbo Diesel Engine', baseCost: 2500, desc: '+45 Fuel & climbing per level' },
  { id: 'breech', name: 'High-Velocity Breech', baseCost: 3500, desc: '+4% Muzzle Power per level' },
  { id: 'sight', name: 'Ballistic Sight', baseCost: 3000, desc: 'Longer aiming dots per level' },
  { id: 'salvage', name: 'Salvage Scavenger', baseCost: 4000, desc: '+15% Bonus Cash from hits & wins' }
];

export const WEAPONS = [
  { id: 'small_missile', name: 'Small missile', cost: 0, bundle: 99, dmg: 26, radius: 28, type: 'shell', color: '#334155', desc: 'Unlimited standard artillery shell.' },
  { id: 'missile', name: 'Missile', cost: 2000, bundle: 10, dmg: 44, radius: 42, type: 'shell', color: '#dc2626', desc: 'High-explosive warhead with wider crater.' },
  { id: 'bunker_buster', name: 'Bunker buster', cost: 4500, bundle: 3, dmg: 58, radius: 34, type: 'bunker', color: '#0f172a', desc: 'Drills deeply into hills before detonating.' },
  { id: 'laser_beam', name: 'Laser strike', cost: 7000, bundle: 2, dmg: 64, radius: 30, type: 'laser', color: '#06b6d4', desc: 'High-speed plasma bolt with pinpoint accuracy.' },
  { id: 'small_atom', name: 'Small atom bomb', cost: 5000, bundle: 2, dmg: 68, radius: 68, type: 'nuke', color: '#f97316', desc: 'Tactical nuclear blast with mushroom cloud.' },
  { id: 'atom_bomb', name: 'Atom bomb', cost: 13000, bundle: 1, dmg: 105, radius: 108, type: 'nuke', color: '#ef4444', desc: 'Massive thermonuclear devastation.' },
  { id: 'volcano', name: 'Volcano bomb', cost: 8000, bundle: 2, dmg: 32, radius: 34, type: 'volcano', color: '#ea580c', desc: 'Erupts 8 molten lava rocks out of the crater.' },
  { id: 'shower', name: 'Shower', cost: 9000, bundle: 2, dmg: 22, radius: 24, type: 'shower', color: '#0284c7', desc: 'Splits at apex into 6 raining warheads.' },
  { id: 'hot_shower', name: 'Hot shower', cost: 30000, bundle: 1, dmg: 28, radius: 28, type: 'napalm', color: '#dc2626', desc: 'Rains 7 burning napalm bombs that scorch hills.' },
  { id: 'small_ball', name: 'Small ball', cost: 5000, bundle: 5, dmg: 10, radius: 36, type: 'dirt', color: '#65a30d', desc: 'Piles a mound of earth to bury enemy tanks.' },
  { id: 'ball', name: 'Ball', cost: 6000, bundle: 2, dmg: 14, radius: 56, type: 'dirt', color: '#4d7c0f', desc: 'Builds a large hill of dirt on impact.' },
  { id: 'large_ball', name: 'Large ball', cost: 15000, bundle: 1, dmg: 20, radius: 84, type: 'dirt', color: '#365314', desc: 'Creates a giant mountain of earth.' },
  { id: 'small_ball_v2', name: 'Small ball V2', cost: 6500, bundle: 5, dmg: 30, radius: 30, type: 'bounce', color: '#7c3aed', desc: 'Bouncing plasma sphere (3 bounces).' },
  { id: 'ball_v2', name: 'Ball V2', cost: 7500, bundle: 2, dmg: 45, radius: 44, type: 'bounce', color: '#6d28d9', desc: 'Heavy bouncing warhead (3 bounces).' },
  { id: 'large_ball_v2', name: 'Large ball V2', cost: 18000, bundle: 1, dmg: 65, radius: 64, type: 'bounce', color: '#4c1d95', desc: 'Giant bouncing demolition sphere.' },
  { id: 'air_strike', name: 'Air strike', cost: 25000, bundle: 1, dmg: 34, radius: 34, type: 'airstrike', color: '#1e293b', desc: 'Calls a bomber jet to carpet-bomb the target.' }
];

export const SHOP_ITEMS = [
  { id: 'parachute', name: 'Parachutes', cost: 5000, bundle: 5, kind: 'item', color: '#fb923c', desc: 'Auto-deploys to prevent fall damage.' },
  { id: 'repair', name: 'Repair kit', cost: 4000, bundle: 5, kind: 'item', color: '#10b981', desc: 'Restores +40 HP during your turn.' },
  { id: 'fuel', name: 'Fuel', cost: 3000, bundle: 50, kind: 'fuel', color: '#22c55e', desc: 'Adds +50 driving fuel immediately.' },
  { id: 'shield_weak', name: 'Weak shield', cost: 5000, bundle: 1, kind: 'shield', hp: 35, color: '#fde047', desc: 'Light energy barrier (35 Shield HP).' },
  { id: 'shield_std', name: 'Shield', cost: 10000, bundle: 1, kind: 'shield', hp: 65, color: '#38bdf8', desc: 'Standard defensive dome (65 Shield HP).' },
  { id: 'shield_strong', name: 'Strong shield', cost: 15000, bundle: 1, kind: 'shield', hp: 100, color: '#2563eb', desc: 'Heavy defensive dome (100 Shield HP).' },
  { id: 'shield_super', name: 'Super shield', cost: 20000, bundle: 1, kind: 'shield', hp: 145, color: '#9333ea', desc: 'Maximum absorption dome (145 Shield HP).' },
  { id: 'teleport', name: 'Teleport', cost: 15000, bundle: 1, kind: 'item', color: '#a855f7', desc: 'Click anywhere on the map to warp your tank.' },
  { id: 'upg_energy', name: 'Upgrade energy', cost: 5000, bundle: 1, kind: 'upg', stat: 'hp', color: '#16a34a', desc: '+20 Max HP & instant heal for this match.' },
  { id: 'upg_armor', name: 'Upgrade armor', cost: 10000, bundle: 1, kind: 'upg', stat: 'armor', color: '#dc2626', desc: '-12% incoming damage reduction.' },
  { id: 'upg_engine', name: 'Upgrade engine', cost: 7000, bundle: 1, kind: 'upg', stat: 'engine', color: '#65a30d', desc: '+60 Max Fuel & refills tank.' },
  { id: 'upg_hill', name: 'Upgrade hill mov', cost: 5000, bundle: 1, kind: 'upg', stat: 'climb', color: '#0d9488', desc: 'Climb steeper mountain slopes effortlessly.' }
];

export async function hashPassword(username, password) {
  const raw = `tanks2026:${username.trim().toLowerCase()}:${password}`;
  try {
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {}
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 'fnv-' + (h >>> 0).toString(16);
}

export function getRankTitle(wins = 0, kills = 0) {
  const pts = wins * 3 + kills;
  if (pts >= 60) return 'General';
  if (pts >= 35) return 'Major';
  if (pts >= 20) return 'Captain';
  if (pts >= 10) return 'Lieutenant';
  if (pts >= 4) return 'Sergeant';
  if (pts >= 1) return 'Corporal';
  return 'Private';
}

export function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function loadAllProfiles() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
}

export function saveAllProfiles(map) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(map)); } catch {}
}

export function getActiveSessionUser() {
  try { return localStorage.getItem(SESSION_KEY) || ''; } catch { return ''; }
}

export function setActiveSessionUser(username) {
  try {
    if (username) localStorage.setItem(SESSION_KEY, username.trim().toLowerCase());
    else localStorage.removeItem(SESSION_KEY);
  } catch {}
}

export function ensureProfileDefaults(prof, colorIdx = 0) {
  if (!prof.color) prof.color = DEFAULT_COLORS[colorIdx % DEFAULT_COLORS.length];
  if (!prof.skin) prof.skin = 'standard';
  if (!prof.chassis) prof.chassis = 'm26';
  if (!Array.isArray(prof.unlockedChassis)) prof.unlockedChassis = ['m26'];
  if (!prof.permUpgrades) prof.permUpgrades = { hull: 0, engine: 0, breech: 0, sight: 0, salvage: 0 };
  if (typeof prof.trophies !== 'number') prof.trophies = 0;
  if (!Array.isArray(prof.claimedTrophies)) prof.claimedTrophies = [];
  if (typeof prof.totalDamage !== 'number') prof.totalDamage = 0;
  if (typeof prof.longHits !== 'number') prof.longHits = 0;
  if (typeof prof.cratesCollected !== 'number') prof.cratesCollected = 0;
  if (!Array.isArray(prof.unlockedMedals)) prof.unlockedMedals = [];

  const today = getTodayKey();
  if (!prof.daily || prof.daily.date !== today) {
    prof.daily = {
      date: today,
      items: [
        { id: 'b_dmg', prog: 0, claimed: false },
        { id: 'b_kills', prog: 0, claimed: false },
        { id: 'b_wins', prog: 0, claimed: false }
      ]
    };
  }
  return prof;
}

export function getOrCreateProfile(name, colorIdx = 0) {
  const clean = (name || 'Player 1').trim() || 'Player 1';
  const key = clean.toLowerCase();
  const all = loadAllProfiles();
  if (!all[key]) {
    all[key] = ensureProfileDefaults({
      name: clean,
      passwordHash: '',
      cash: 20000,
      wins: 0,
      kills: 0
    }, colorIdx);
    saveAllProfiles(all);
  } else {
    ensureProfileDefaults(all[key], colorIdx);
  }
  return all[key];
}

export function persistProfile(prof) {
  if (!prof || !prof.name) return;
  const all = loadAllProfiles();
  all[prof.name.trim().toLowerCase()] = prof;
  saveAllProfiles(all);
}
