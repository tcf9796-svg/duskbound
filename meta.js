'use strict';
// Meta progression: campaign length, difficulties, party scaling, chapter rewards and saved player profiles.
// Everything tunable lives in the CONFIG blocks at the top. Pure functions (no DOM) so tests can run it in Node.

// ---------- CONFIG ----------
const CHAPTERS = 5;

// Difficulty order. hp/dmg multiply enemy health and damage; ambush multiplies how often night ambushes come.
const DIFFICULTIES = [
  { id: 'normal', name: 'Normal', hp: 1, dmg: 1, ambush: 1 },
  { id: 'nightmare', name: 'Nightmare', hp: 1.6, dmg: 1.35, ambush: 1.2 },
  { id: 'hell', name: 'Hell', hp: 2.4, dmg: 1.75, ambush: 1.4 },
  { id: 'inferno', name: 'Inferno', hp: 3.5, dmg: 2.2, ambush: 1.6 }
];

// Player-count scaling, applied to an enemy once, when it spawns (existing enemies are never re-scaled).
// n = players in the session, counting disconnected players whose slot is still held (see graceSeconds).
//   enemy health x (1 + hpPerExtra    * (n - 1))
//   enemy damage x (1 + dmgPerExtra   * (n - 1))
//   ambush rate  x (1 + ambushPerExtra * (n - 1))
// Defaults reproduce the game's original balance (it already scaled health and ambushes this way).
const PARTY_SCALE = { hpPerExtra: 0.6, dmgPerExtra: 0, ambushPerExtra: 0.35, graceSeconds: 120 };

// Chapter reward odds in basis points (1/100 of a percent): one roll per player per chapter, mutually exclusive.
// Whatever is left over up to 10000 is "no reward" (currently 0: every chapter completion gives one reward).
// Orange (added 2026-12-01) is the rarest tier, after red.
const REWARD_ODDS = [['green', 4500], ['blue', 3000], ['purple', 1500], ['yellow', 700], ['red', 200], ['orange', 100]];
const RARITIES = ['green', 'blue', 'purple', 'yellow', 'red', 'orange'];
const RARITY_NAMES = { green: 'Green', blue: 'Blue', purple: 'Purple', yellow: 'Yellow', red: 'Red', orange: 'Orange' };
const RARITY_COLORS = { green: '#7bd96f', blue: '#6fb6ff', purple: '#c27bff', yellow: '#f3d048', red: '#ff5a5a', orange: '#ff9a3d' };

// Chapter rewards: rolling a reward after each chapter is switched off (decided 2026-11-23: a chapter talent pick
// replaces it). With `roll: false` no reward is rolled or granted; the claim is still recorded, so the campaign clear
// after the final chapter (difficulty unlocks) still works. Set `roll: true` to bring the rolls back.
const CHAPTER_REWARDS = { roll: false };

// Chapter talents (HERO_TALENTS in data.js): when does a player earn a pick? (decided 2026-11-23: after every chapter)
//   'every' (current) - a pick after every completed chapter: `cards` random talents of the hero, not yet picked.
//   'reward'          - only when that chapter's reward roll lands on a talent reward ('t:...'); needs rolls on.
//   'off'             - no chapter talents.
// Never after the final chapter (the run ends there, and chapter talents only last for the run).
const CHAPTER_TALENT = { policy: 'every', cards: 3 };
function earnsChapterTalent(item, chapter, policy = CHAPTER_TALENT.policy) {
  if (policy === 'off' || !(chapter >= 1 && chapter < CHAPTERS)) return false;
  if (policy === 'every') return true;
  return typeof item === 'string' && item.startsWith('t:');
}

// Permanent stat upgrades, bought with profile-level points (decided 2026-12-03): each point adds `per`, at most `max`
// points per attribute (cap = per x max). Applied when a run starts (the profile's `upgrades` holds the amounts).
const UPGRADES = {
  hp: { name: 'Max health', unit: '', per: 4, max: 15, cap: 60, f: (p, v) => { p.maxHp += v; p.hp += v; } },
  dmg: { name: 'Damage', unit: '%', per: 2, max: 15, cap: 30, f: (p, v) => { p.dmgMul += v / 100; } },
  spd: { name: 'Move speed', unit: '%', per: 1, max: 15, cap: 15, f: (p, v) => { p.spdMul += v / 100; } },
  crit: { name: 'Critical chance', unit: '%', per: 1, max: 10, cap: 10, f: (p, v) => { p.crit += v / 100; } },
  gold: { name: 'Starting gold', unit: '', per: 10, max: 10, cap: 100, f: (p, v) => { p.gold += v; } }
};
// Profile level (decided 2026-12-03): levels 1..50 from experience; every level is one point to put into UPGRADES
// (level N = N points; 50 points in all, fewer than the 65 the attributes could take, so choices matter).
// Experience comes from completed chapters (once per chapter claim): chapterXp x difficulty, x hiddenXp for Chapter 6.
// Going from level L to L+1 takes xpBase + xpStep x (L - 1).
const PROFILE_LEVEL = { max: 50, xpBase: 60, xpStep: 10, chapterXp: 100, diffXp: { normal: 1, nightmare: 1.5, hell: 2.5, inferno: 4 }, hiddenXp: 3, rewardXp: 60 };
const xpToNext = L => PROFILE_LEVEL.xpBase + PROFILE_LEVEL.xpStep * (L - 1);
const xpForLevel = L => { let t = 0; for (let i = 1; i < Math.min(L, PROFILE_LEVEL.max); i++) t += xpToNext(i); return t; }; // total xp to reach level L
function levelOf(xp) {
  let L = 1, x = Math.max(0, xp || 0);
  while (L < PROFILE_LEVEL.max && x >= xpToNext(L)) { x -= xpToNext(L); L++; }
  return { level: L, into: L < PROFILE_LEVEL.max ? x : 0, need: L < PROFILE_LEVEL.max ? xpToNext(L) : 0 };
}
const chapterXp = (chapter, diff) => chapter > 0 ? Math.round(PROFILE_LEVEL.chapterXp * (PROFILE_LEVEL.diffXp[diff] || 1) * (chapter > CHAPTERS ? PROFILE_LEVEL.hiddenXp : 1)) : 0;
const pointsOf = prof => levelOf(prof.xp).level;
const spentOf = prof => Object.values(prof.pts || {}).reduce((a, v) => a + v, 0);
const freePoints = prof => Math.max(0, pointsOf(prof) - spentOf(prof));
// The amounts the game applies, from the points.
function syncUpgrades(prof) { prof.upgrades = {}; for (const k of Object.keys(UPGRADES)) if (prof.pts[k] > 0) prof.upgrades[k] = prof.pts[k] * UPGRADES[k].per; return prof; }
// Never more points spent than the level gives (e.g. after merging two devices): take back from the last attributes.
function fitPoints(prof) { const ks = Object.keys(UPGRADES).reverse(); while (spentOf(prof) > pointsOf(prof)) { const k = ks.find(k => prof.pts[k] > 0); if (!k) break; prof.pts[k]--; } return syncUpgrades(prof); }
function spendPoint(prof, k) { if (!UPGRADES[k] || (prof.pts[k] || 0) >= UPGRADES[k].max || freePoints(prof) <= 0) return false; prof.pts[k] = (prof.pts[k] || 0) + 1; syncUpgrades(prof); return true; }
function resetPoints(prof) { prof.pts = {}; syncUpgrades(prof); }
// Hero weapons: one equipped per hero. Effects use the same player fields as boons.
const WEAPONS = {
  thornmaul: { hero: 'bramble', rarity: 'purple', name: 'Thornmaul', desc: '+15% damage, -8% attack speed', f: p => { p.dmgMul += 0.15; p.asMul -= 0.08; } },
  elderbough: { hero: 'bramble', rarity: 'yellow', name: 'Elder Bough', desc: 'Sweep reach +30%, +10% damage', f: p => { p.h.wide = (p.h.wide || 0) + 1; p.dmgMul += 0.1; } },
  gloamantler: { hero: 'bramble', rarity: 'red', name: 'Gloam Antler', desc: '+25% damage, +10% critical chance', f: p => { p.dmgMul += 0.25; p.crit += 0.1; } },
  cinderglass: { hero: 'wick', rarity: 'purple', name: 'Cinderglass Lantern', desc: 'Bolts pierce +1 enemy', f: p => { p.h.pierce = (p.h.pierce || 0) + 1; } },
  sunlantern: { hero: 'wick', rarity: 'yellow', name: 'Sun Lantern', desc: '+1 cinder bolt per cast', f: p => { p.h.fork = (p.h.fork || 0) + 1; } },
  starwick: { hero: 'wick', rarity: 'red', name: 'Starwick', desc: '+20% damage, cooldowns 15% faster', f: p => { p.dmgMul += 0.2; p.cdr *= 0.85; } },
  mothfang: { hero: 'vesper', rarity: 'purple', name: 'Mothfang Blades', desc: '+8% critical chance', f: p => { p.crit += 0.08; } },
  duskneedles: { hero: 'vesper', rarity: 'yellow', name: 'Dusk Needles', desc: '+1 dash charge, +10% move speed', f: p => { p.dashMax++; p.dashes++; p.spdMul += 0.1; } },
  eclipseedge: { hero: 'vesper', rarity: 'red', name: 'Eclipse Edge', desc: '+20% damage, +40% critical damage', f: p => { p.dmgMul += 0.2; p.critMul += 0.4; } },
  // orange: the top tier (added 2026-12-01)
  worldroot: { hero: 'bramble', rarity: 'orange', name: 'Worldroot Maul', desc: '+35% damage, +12% critical chance, sweep reach +30%', f: p => { p.dmgMul += 0.35; p.crit += 0.12; p.h.wide = (p.h.wide || 0) + 1; } },
  dawnbrand: { hero: 'wick', rarity: 'orange', name: 'Dawnbrand Lantern', desc: '+30% damage, +1 cinder bolt, bolts pierce +1 enemy', f: p => { p.dmgMul += 0.3; p.h.fork = (p.h.fork || 0) + 1; p.h.pierce = (p.h.pierce || 0) + 1; } },
  nightsilk: { hero: 'vesper', rarity: 'orange', name: 'Nightsilk Twinblades', desc: '+25% damage, +12% critical chance, +50% critical damage', f: p => { p.dmgMul += 0.25; p.crit += 0.12; p.critMul += 0.5; } },
  // unlockable heroes (added 2026-12-01): purple, yellow, red, orange
  barkhide: { hero: 'rowan', rarity: 'purple', name: 'Barkhide Shield', desc: '+25 maximum health, 6% less damage taken', f: p => { p.maxHp += 25; p.hp += 25; p.armor += 0.06; } },
  thornguard: { hero: 'rowan', rarity: 'yellow', name: 'Thornguard', desc: '+10% damage; Root Snare roots 0.5s longer and deals +40% damage', f: p => { p.dmgMul += 0.1; p.h.taproot = (p.h.taproot || 0) + 1; } },
  heartwood: { hero: 'rowan', rarity: 'red', name: 'Heartwood Bulwark', desc: '+20% damage, +40 maximum health, 8% less damage taken', f: p => { p.dmgMul += 0.2; p.maxHp += 40; p.hp += 40; p.armor += 0.08; } },
  ancientoak: { hero: 'rowan', rarity: 'orange', name: 'Ancient Oak Aegis', desc: '+30% damage, +60 maximum health, 12% less damage taken, Shelterwood +25% radius', f: p => { p.dmgMul += 0.3; p.maxHp += 60; p.hp += 60; p.armor += 0.12; p.h.thicket = (p.h.thicket || 0) + 1; } },
  shardknives: { hero: 'mira', rarity: 'purple', name: 'Shard Knives', desc: '+8% critical chance', f: p => { p.crit += 0.08; } },
  prismblade: { hero: 'mira', rarity: 'yellow', name: 'Prism Blade', desc: '+10% move speed; decoys last +2s and shatter for +40% damage', f: p => { p.spdMul += 0.1; p.h.facets = (p.h.facets || 0) + 1; } },
  mirrorfang: { hero: 'mira', rarity: 'red', name: 'Mirrorfang', desc: '+20% damage, Blind Spot bonus +20%', f: p => { p.dmgMul += 0.2; p.h.glint = (p.h.glint || 0) + 1; } },
  kaleidoscope: { hero: 'mira', rarity: 'orange', name: 'Kaleidoscope Edge', desc: '+30% damage, +12% critical chance, +40% critical damage, Blind Spot bonus +20%', f: p => { p.dmgMul += 0.3; p.crit += 0.12; p.critMul += 0.4; p.h.glint = (p.h.glint || 0) + 1; } },
  emberglass: { hero: 'lumen', rarity: 'purple', name: 'Emberglass Lamp', desc: '+25 maximum lantern energy, +1 energy per second', f: p => { p.h.deepwick = (p.h.deepwick || 0) + 1; p.lanMax += 25; } },
  kinlight: { hero: 'lumen', rarity: 'yellow', name: 'Kinlight Censer', desc: '+10% damage, Guiding Wisp shields 50% stronger', f: p => { p.dmgMul += 0.1; p.h.kindred = (p.h.kindred || 0) + 1; } },
  starbound: { hero: 'lumen', rarity: 'red', name: 'Star-Bound Lantern', desc: '+20% damage, cooldowns 15% faster', f: p => { p.dmgMul += 0.2; p.cdr *= 0.85; } },
  aurora: { hero: 'lumen', rarity: 'orange', name: 'Aurora Lantern', desc: '+30% damage, cooldowns 20% faster, +25 lantern energy', f: p => { p.dmgMul += 0.3; p.cdr *= 0.8; p.h.deepwick = (p.h.deepwick || 0) + 1; p.lanMax += 25; } }
};
// Weapon tiers, lowest to highest: each hero has one weapon per tier.
const WEAPON_TIERS = ['purple', 'yellow', 'red', 'orange'];
// Boss weapon drops (decided 2026-12-01; chapter reward rolls are off): when a chapter boss falls, each player may get
// the NEXT weapon tier for the hero they played (purple -> yellow -> red -> orange), up to the difficulty's cap.
// chance[chapter - 1] per player (Chapter 6 = Meow Meow: a sure drop). Claimed with the chapter claim, never rerolled.
const WEAPON_DROP = { chance: [0.3, 0.35, 0.4, 0.45, 0.5, 1], maxTier: { normal: 'purple', nightmare: 'yellow', hell: 'red', inferno: 'orange' } };
const weaponFor = (hero, tier) => Object.keys(WEAPONS).find(w => WEAPONS[w].hero === hero && WEAPONS[w].rarity === tier) || null;
const weaponTier = w => WEAPONS[w] ? WEAPON_TIERS.indexOf(WEAPONS[w].rarity) : -1;
// The weapon a drop would give: the next tier above the best this hero owns, if the difficulty allows it.
function nextWeapon(hero, owned, diff) {
  const best = Math.max(-1, ...(owned || []).filter(w => WEAPONS[w] && WEAPONS[w].hero === hero).map(weaponTier));
  const cap = WEAPON_TIERS.indexOf(WEAPON_DROP.maxTier[diff] || 'purple');
  for (let t = best + 1; t <= cap; t++) { const w = weaponFor(hero, WEAPON_TIERS[t]); if (w) return w; }
  return null;
}
function rollWeaponDrop(hero, owned, diff, chapter, rng = Math.random) {
  const w = nextWeapon(hero, owned, diff); if (!w) return null;
  const c = WEAPON_DROP.chance[Math.max(1, Math.min(chapter | 0, WEAPON_DROP.chance.length)) - 1];
  return rng() < c ? w : null;
}
// Starting talents: begin every run with 1 rank of this boon (ids from TALENTS in data.js).
const START_TALENT_CAP = 1;
// Reward pools per rarity. Item ids: 'u:<upgrade>:<amount>', 'w:<weapon>', 't:<talent>', 'c:<character>'.
// Characters ('c:<hero>'): the unlockable heroes from data.js, in the tier their `rarity` names, winnable from the
// chapter RARITY[...].chapter on.
const REWARD_POOLS = {
  green: ['u:hp:4', 'u:dmg:2', 'u:spd:2', 'u:gold:10', 'c:rowan'],
  blue: ['u:hp:8', 'u:dmg:4', 'u:crit:2', 't:keen', 't:quick', 't:fleet', 't:hearty', 'c:mira'],
  purple: ['w:thornmaul', 'w:cinderglass', 'w:mothfang', 'w:barkhide', 'w:shardknives', 'w:emberglass', 't:eye', 't:leech', 't:tinker', 't:chain', 't:ember', 'c:lumen'],
  yellow: ['w:elderbough', 'w:sunlantern', 'w:duskneedles', 'w:thornguard', 'w:prismblade', 'w:kinlight', 't:step', 't:exec'],
  red: ['w:gloamantler', 'w:starwick', 'w:eclipseedge', 'w:heartwood', 'w:mirrorfang', 'w:starbound', 'u:dmg:10', 'u:hp:20'],
  orange: ['w:worldroot', 'w:dawnbrand', 'w:nightsilk', 'w:ancientoak', 'w:kaleidoscope', 'w:aurora', 'u:dmg:12', 'u:hp:25']
};
// If everything in a rarity's pool is already owned or capped, the player gets this upgrade instead (still one reward).
const REWARD_FALLBACK = { green: ['u:hp:4', 'u:gold:10'], blue: ['u:dmg:4', 'u:hp:8'], purple: ['u:dmg:5', 'u:hp:12'], yellow: ['u:dmg:6', 'u:hp:15'], red: ['u:dmg:10', 'u:hp:20'], orange: ['u:dmg:12', 'u:hp:25'] };

// ---------- reward rolls ----------
const ODDS_TOTAL = 10000;
function checkOdds() {
  const sum = REWARD_ODDS.reduce((s, [, bp]) => s + bp, 0);
  if (REWARD_ODDS.some(([, bp]) => !(Number.isInteger(bp) && bp >= 0)) || sum > ODDS_TOTAL) throw new Error('REWARD_ODDS must be whole basis points totalling at most 10000');
  return { sum, none: ODDS_TOTAL - sum };
}
// n: integer 0..9999. Returns a rarity or null (no reward). Boundaries: [0,3000) green, [3000,4000) blue, ...
function rarityFor(n) {
  let edge = 0;
  for (const [rarity, bp] of REWARD_ODDS) { edge += bp; if (n < edge) return rarity; }
  return null;
}
const rollRarity = (rng = Math.random) => rarityFor(Math.min(ODDS_TOTAL - 1, Math.floor(rng() * ODDS_TOTAL)));

// Can this player still use the item? (Weapons not owned, talents below cap, upgrades below cap, characters not owned.)
function itemAvailable(id, inv) {
  const [k, a, b] = id.split(':');
  if (k === 'w') return !!WEAPONS[a] && !(inv.weapons || []).includes(a);
  if (k === 't') return (inv.talents && inv.talents[a] || 0) < START_TALENT_CAP;
  if (k === 'u') return !!UPGRADES[a] && (inv.upgrades && inv.upgrades[a] || 0) + Number(b) <= UPGRADES[a].cap;
  if (k === 'c') { const H = typeof HEROES !== 'undefined' && HEROES[a], R = H && typeof RARITY !== 'undefined' && RARITY[H.rarity];
    return !!H && !(inv.characters || []).includes(a) && (!R || (inv.chapter || 0) >= R.chapter); }
  return false;
}
// The single reward for one player: a rarity from one roll, then one item from that rarity's pool.
function rollReward(inv, rng = Math.random) {
  const rarity = rollRarity(rng);
  if (!rarity) return { rarity: null, item: null };
  let pool = REWARD_POOLS[rarity].filter(id => itemAvailable(id, inv));
  if (!pool.length) pool = REWARD_FALLBACK[rarity].filter(id => itemAvailable(id, inv));
  return { rarity, item: pool.length ? pool[Math.floor(rng() * pool.length)] : 'keepsake' };
}

// ---------- profiles ----------
const PROFILE_KEY = 'duskbound-profile', PROFILE_VERSION = 1;
const randId = n => { let s = ''; const A = 'abcdefghijklmnopqrstuvwxyz0123456789'; const c = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(n)) : null; for (let i = 0; i < n; i++) s += A[(c ? c[i] : Math.floor(Math.random() * 256)) % 36]; return s; };
// Heroes whose id changed: old saves (this device, online copies, old unlock lists) are moved to the new id.
const RENAMED_HEROES = { vespera: 'lumen' };
const heroId = h => RENAMED_HEROES[h] || h;
const itemId = it => typeof it === 'string' && it.startsWith('c:') ? 'c:' + heroId(it.slice(2)) : it;
function newProfile() {
  return { v: PROFILE_VERSION, id: 'p_' + randId(20), created: Date.now(), unlocked: ['normal'], cleared: {}, characters: ['bramble', 'wick', 'vesper'],
    weapons: [], equipped: {}, upgrades: {}, talents: {}, rewards: [], claims: {}, meow: 0, xp: 0, pts: {}, pv: 2 };
}
// Repairs anything missing or invalid, so an old or hand-edited save can't break the game.
function sanitizeProfile(p) {
  const d = newProfile();
  if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !/^p_[a-z0-9]{8,40}$/.test(p.id)) return d;
  const out = { ...d, id: p.id, created: Number(p.created) || d.created };
  const ids = DIFFICULTIES.map(x => x.id);
  out.unlocked = ids.filter((id, i) => i === 0 || (Array.isArray(p.unlocked) && p.unlocked.includes(id)));
  for (const id of ids) if (p.cleared && Number.isInteger(p.cleared[id])) out.cleared[id] = Math.max(0, Math.min(99999, p.cleared[id]));
  out.characters = [...new Set(d.characters.concat(Array.isArray(p.characters) ? p.characters.map(heroId).filter(c => typeof HEROES === 'undefined' || HEROES[c]) : []))];
  out.weapons = [...new Set((Array.isArray(p.weapons) ? p.weapons : []).filter(w => WEAPONS[w]))];
  for (const [h0, w] of Object.entries(p.equipped || {})) { const h = heroId(h0); if (WEAPONS[w] && WEAPONS[w].hero === h && out.weapons.includes(w)) out.equipped[h] = w; }
  out.xp = Math.max(0, Math.min(1e7, Math.floor(Number(p.xp) || 0)));
  if (p.pv === 2) { for (const [k, v] of Object.entries(p.pts || {})) if (UPGRADES[k]) out.pts[k] = Math.max(0, Math.min(UPGRADES[k].max, v | 0)); }
  else { // older profiles: upgrade amounts become points; past campaign clears and those points become experience
    for (const [k, v] of Object.entries(p.upgrades || {})) if (UPGRADES[k]) out.pts[k] = Math.max(0, Math.min(UPGRADES[k].max, Math.ceil((Number(v) || 0) / UPGRADES[k].per)));
    const clears = ids.reduce((a, d) => a + (out.cleared[d] || 0) * CHAPTERS * chapterXp(1, d), 0);
    out.xp = Math.max(out.xp, clears, xpForLevel(spentOf(out)));
  }
  for (const [k, v] of Object.entries(p.talents || {})) if (typeof TALENTS === 'undefined' || TALENTS.some(t => t.id === k)) out.talents[k] = Math.max(0, Math.min(START_TALENT_CAP, v | 0));
  out.meow = Math.max(0, Math.min(99999, Number(p.meow) | 0)); // hidden boss defeats
  out.rewards = (Array.isArray(p.rewards) ? p.rewards : []).slice(-60).map(r => r && r.item && RENAMED_HEROES[String(r.item).slice(2)] ? { ...r, item: itemId(r.item) } : r);
  if (p.claims && typeof p.claims === 'object') for (const k of Object.keys(p.claims).slice(-500)) out.claims[k] = 1;
  clearHeroes(out); fitPoints(out);
  return out;
}
function loadProfile(store) {
  let p = null; try { p = JSON.parse(store.getItem(PROFILE_KEY) || 'null'); } catch (e) { }
  const out = sanitizeProfile(p); saveProfile(store, out); return out;
}
function saveProfile(store, p) { try { store.setItem(PROFILE_KEY, JSON.stringify(p)); return true; } catch (e) { return false; } }
// Online profiles: combines this device's profile with the saved online copy without ever losing progress.
// The online copy is the base (its id is kept); rewards this device earned that the online copy hasn't seen are
// replayed onto it by claim id, so nothing is counted twice and upgrades earned on two devices both count.
// Everything else only grows: unlocked difficulties, characters and weapons are merged, clear counts take the higher.
function mergeProfiles(local, remote) {
  const a = sanitizeProfile(local); if (!remote) return a;
  const out = sanitizeProfile(remote); if (out.id !== remote.id) return a; // unreadable online copy: keep ours
  for (const r of a.rewards) if (r && typeof r.claim === 'string' && !out.claims[r.claim]) {
    grantReward(out, r.claim, r.rarity, r.item, { chapter: r.chapter, diff: r.diff });
    out.rewards[out.rewards.length - 1] = r; // keep the original record (and its time)
  }
  for (const k of Object.keys(a.claims)) out.claims[k] = 1;
  out.rewards.sort((x, y) => (x.t || 0) - (y.t || 0)); out.rewards = out.rewards.slice(-60);
  out.unlocked = DIFFICULTIES.map(d => d.id).filter(id => out.unlocked.includes(id) || a.unlocked.includes(id));
  for (const [k, v] of Object.entries(a.cleared)) out.cleared[k] = Math.max(out.cleared[k] || 0, v);
  out.characters = [...new Set(out.characters.concat(a.characters))];
  out.weapons = [...new Set(out.weapons.concat(a.weapons))];
  for (const [k, v] of Object.entries(a.talents)) out.talents[k] = Math.max(out.talents[k] || 0, v);
  // the reward history only keeps 60 entries, so never end below what this device already had
  out.xp = Math.max(out.xp || 0, a.xp || 0); for (const [k, v] of Object.entries(a.pts || {})) out.pts[k] = Math.max(out.pts[k] || 0, v); fitPoints(out);
  for (const [h, w] of Object.entries(a.equipped)) if (!out.equipped[h]) out.equipped[h] = w;
  out.created = Math.min(out.created, a.created); out.meow = Math.max(out.meow || 0, a.meow || 0);
  return sanitizeProfile(out);
}

// Applies one awarded reward. Idempotent: a claim id that was already applied is ignored (returns false).
function grantReward(prof, claim, rarity, item, meta = {}) {
  if (!claim || prof.claims[claim]) return false;
  prof.claims[claim] = 1;
  if (rarity && item) {
    const [k, a, b] = item.split(':');
    if (k === 'w' && WEAPONS[a] && !prof.weapons.includes(a)) { prof.weapons.push(a); const h = WEAPONS[a].hero, cur = prof.equipped[h]; if (!cur || weaponTier(a) > weaponTier(cur)) prof.equipped[h] = a; } // an upgrade is equipped
    else if (k === 't') prof.talents[a] = Math.min(START_TALENT_CAP, (prof.talents[a] || 0) + 1);
    else if (k === 'u' && UPGRADES[a]) prof.xp = (prof.xp || 0) + PROFILE_LEVEL.rewardXp; // upgrades are bought with level points now
    else if (k === 'c' && !prof.characters.includes(a)) prof.characters.push(a);
  }
  prof.xp = (prof.xp || 0) + chapterXp(meta.chapter || 0, meta.diff || 'normal'); // experience for the completed chapter
  prof.rewards.push({ claim, rarity: rarity || null, item: item || null, chapter: meta.chapter || 0, diff: meta.diff || 'normal', t: Date.now() });
  if (prof.rewards.length > 60) prof.rewards.shift();
  return true;
}
// Records a full five-chapter clear on a difficulty. Unlocks only the next difficulty. Idempotent per run id.
// Unlockable heroes come from campaign clears: finishing all five chapters on a difficulty unlocks its hero for good.
// Also applied whenever a profile is read, so profiles that cleared a difficulty earlier get the hero too.
const CLEAR_HEROES = { nightmare: 'rowan', hell: 'mira', inferno: 'lumen' };
const clearHeroOf = hero => Object.keys(CLEAR_HEROES).find(d => CLEAR_HEROES[d] === hero) || null;
function clearHeroes(prof) {
  const got = [];
  for (const d in CLEAR_HEROES) if ((prof.cleared[d] || 0) > 0 && !prof.characters.includes(CLEAR_HEROES[d])) { prof.characters.push(CLEAR_HEROES[d]); got.push(CLEAR_HEROES[d]); }
  return got;
}
function recordCampaignClear(prof, diff, runId) {
  const claim = 'clear:' + runId;
  if (!runId || prof.claims[claim]) return null;
  const i = DIFFICULTIES.findIndex(d => d.id === diff); if (i < 0 || !prof.unlocked.includes(diff)) return null;
  prof.claims[claim] = 1; prof.cleared[diff] = (prof.cleared[diff] || 0) + 1; clearHeroes(prof);
  const next = DIFFICULTIES[i + 1];
  if (next && !prof.unlocked.includes(next.id)) { prof.unlocked.push(next.id); return next.id; }
  return null;
}
// Hidden boss: Meow Meow defeated (hidden Chapter 6 of an Inferno run). Once per run.
function recordMeow(prof, runId) {
  const claim = 'meow:' + runId; if (!runId || prof.claims[claim]) return false;
  prof.claims[claim] = 1; prof.meow = (prof.meow || 0) + 1; return true;
}
const highestUnlocked = prof => DIFFICULTIES.filter(d => prof.unlocked.includes(d.id)).pop().id;

// What a player brings into a session: sent to the host, which validates it and applies it to their hero.
// (There is no server, so this is self-reported; the host caps and validates every value.)
function loadoutOf(prof, hero) {
  const w = prof.equipped[hero];
  return { pid: prof.id, unlocked: prof.unlocked.slice(), weapon: w && WEAPONS[w] && WEAPONS[w].hero === hero ? w : null,
    weapons: prof.weapons.slice(), upgrades: { ...prof.upgrades }, talents: { ...prof.talents }, characters: prof.characters.slice() };
}
function sanitizeLoadout(l, hero) {
  const p = sanitizeProfile({ id: l && typeof l.pid === 'string' ? l.pid : '', unlocked: l && l.unlocked, weapons: l && l.weapons, upgrades: l && l.upgrades, talents: l && l.talents, characters: l && l.characters,
    equipped: l && l.weapon ? { [hero]: l.weapon } : {} });
  return { pid: p.id, unlocked: p.unlocked, weapon: p.equipped[hero] || null, weapons: p.weapons, upgrades: p.upgrades, talents: p.talents, characters: p.characters, valid: !!(l && typeof l.pid === 'string' && p.id === l.pid) };
}
// Host side: applies a validated loadout to a freshly created hero.
function applyLoadout(p, lo) {
  if (!lo) return;
  for (const [k, v] of Object.entries(lo.upgrades || {})) if (UPGRADES[k] && v > 0) UPGRADES[k].f(p, v);
  if (typeof TALENTS !== 'undefined') for (const [id, r] of Object.entries(lo.talents || {})) {
    const t = TALENTS.find(t => t.id === id); if (!t || (t.hero && t.hero !== p.hero)) continue;
    for (let i = 0; i < r && (p.talents[id] || 0) < t.max; i++) { p.talents[id] = (p.talents[id] || 0) + 1; t.f(p); }
  }
  const w = lo.weapon && WEAPONS[lo.weapon]; if (w && w.hero === p.hero) { w.f(p); p.weapon = lo.weapon; }
}
// Backup codes move a profile between browsers or devices.
const exportProfile = prof => 'DB1.' + btoa(unescape(encodeURIComponent(JSON.stringify(prof))));
function importProfile(code) {
  const m = /^DB1\.([A-Za-z0-9+/=]+)$/.exec(String(code || '').trim()); if (!m) return null;
  try { const p = JSON.parse(decodeURIComponent(escape(atob(m[1])))); return p && p.id ? sanitizeProfile(p) : null; } catch (e) { return null; }
}
// Display label for a reward item.
function itemLabel(item) {
  if (!item) return 'No reward';
  if (item === 'keepsake') return 'Keepsake (everything already owned)';
  const [k, a, b] = item.split(':');
  if (k === 'w') return 'Weapon: ' + WEAPONS[a].name;
  if (k === 't') { const t = typeof TALENTS !== 'undefined' && TALENTS.find(t => t.id === a); return 'Starting talent: ' + (t ? t.name : a); }
  if (k === 'u') return 'Upgrade: ' + UPGRADES[a].name + ' +' + b + UPGRADES[a].unit;
  if (k === 'c') return 'Character: ' + (typeof HEROES !== 'undefined' && HEROES[a] ? HEROES[a].name : a);
  return item;
}
if (typeof module !== 'undefined') module.exports = { PROFILE_LEVEL, xpToNext, xpForLevel, levelOf, chapterXp, pointsOf, spentOf, freePoints, spendPoint, resetPoints, fitPoints, WEAPON_TIERS, WEAPON_DROP, nextWeapon, rollWeaponDrop, weaponFor, recordMeow, mergeProfiles, CHAPTER_TALENT, CHAPTER_REWARDS, CLEAR_HEROES, clearHeroOf, clearHeroes, earnsChapterTalent, CHAPTERS, DIFFICULTIES, PARTY_SCALE, REWARD_ODDS, REWARD_POOLS, REWARD_FALLBACK, RARITIES, UPGRADES, WEAPONS, START_TALENT_CAP,
  checkOdds, rarityFor, rollRarity, rollReward, itemAvailable, newProfile, sanitizeProfile, loadProfile, saveProfile, grantReward, recordCampaignClear, highestUnlocked,
  loadoutOf, sanitizeLoadout, applyLoadout, exportProfile, importProfile, itemLabel, ODDS_TOTAL };
