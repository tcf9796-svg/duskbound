// Run: node tests/meta.test.js   (no dependencies)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), escape, unescape, crypto: require('crypto').webcrypto, heal: () => { } };
vm.createContext(ctx);
for (const f of ['data.js', 'meta.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace("if (typeof module !== 'undefined')", 'if (false)'), ctx, { filename: f });
const M = new Proxy({}, { get: (_, k) => vm.runInContext(k, ctx) });
let fails = 0, n = 0;
const ok = (cond, msg) => { n++; if (!cond) { fails++; console.log('FAIL', msg); } };
const store = () => { const d = {}; return { getItem: k => k in d ? d[k] : null, setItem: (k, v) => { d[k] = String(v); }, raw: d }; };

// --- odds: total 100% (45/30/15/7/2/1, orange added after red), no 'no reward' share
const { sum, none } = M.checkOdds();
ok(sum === 10000 && none === 0, 'odds total exactly 10000 bp (100%), no "no reward" share');
const pct = Object.fromEntries(M.REWARD_ODDS.map(([r, bp]) => [r, bp / 100]));
ok(pct.green === 45 && pct.blue === 30 && pct.purple === 15 && pct.yellow === 7 && pct.red === 2 && pct.orange === 1, 'exact table 45/30/15/7/2/1');
// --- roll boundaries (one draw 0..9999)
const B = [[0, 'green'], [4499, 'green'], [4500, 'blue'], [7499, 'blue'], [7500, 'purple'], [8999, 'purple'], [9000, 'yellow'], [9699, 'yellow'], [9700, 'red'], [9899, 'red'], [9900, 'orange'], [9999, 'orange']];
for (const [x, want] of B) ok(M.rarityFor(x) === want, 'boundary ' + x + ' -> ' + want);
// exhaustive count over every draw
const count = {}; for (let x = 0; x < 10000; x++) { const r = M.rarityFor(x) || 'none'; count[r] = (count[r] || 0) + 1; }
ok(count.green === 4500 && count.blue === 3000 && count.purple === 1500 && count.yellow === 700 && count.red === 200 && count.orange === 100 && !count.none, 'exhaustive draw counts ' + JSON.stringify(count));
// rng edge: 0 and just under 1
ok(M.rollRarity(() => 0) === 'green' && M.rollRarity(() => 0.9999999) === 'orange', 'rng edges');
// --- one roll -> at most one item, from that rarity's pool
const inv = { weapons: [], talents: {}, upgrades: {}, characters: [] };
for (let i = 0; i < 2000; i++) {
  let calls = 0; const rng = () => { calls++; return Math.random(); };
  const r = M.rollReward(inv, rng);
  ok(r.rarity === null ? r.item === null && calls === 1 : (typeof r.item === 'string' && calls === 2), 'single roll, single item');
  if (r.rarity && r.item !== 'keepsake') ok(M.REWARD_POOLS[r.rarity].concat(M.REWARD_FALLBACK[r.rarity]).includes(r.item), 'item from its rarity pool ' + r.rarity + ' ' + r.item);
}
// owned items are skipped; fully owned pool falls back to an upgrade of the same rarity
const own = { weapons: Object.keys(M.WEAPONS), talents: { step: 1, exec: 1 }, upgrades: {}, characters: [] };
const y = M.rollReward(own, (() => { const s = [0.95, 0.5]; return () => s.shift(); })());
ok(y.rarity === 'yellow' && M.REWARD_FALLBACK.yellow.includes(y.item), 'yellow with everything owned -> fallback upgrade, got ' + JSON.stringify(y));
// --- profiles survive restart; ids are stable
const st = store(); const p1 = M.loadProfile(st); const p2 = M.loadProfile(st);
ok(/^p_[a-z0-9]{20}$/.test(p1.id) && p1.id === p2.id, 'profile id persists across loads');
ok(JSON.stringify(p1.unlocked) === '["normal"]', 'new profile starts with Normal only');
// --- reward grants are idempotent per claim
ok(M.grantReward(p1, 'run1:1:' + p1.id, 'purple', 'w:thornmaul', { chapter: 1 }) === true, 'first grant applies');
ok(M.grantReward(p1, 'run1:1:' + p1.id, 'purple', 'w:mothfang', { chapter: 1 }) === false, 'duplicate claim ignored');
ok(p1.weapons.length === 1 && p1.weapons[0] === 'thornmaul' && p1.equipped.bramble === 'thornmaul' && p1.rewards.length === 1, 'exactly one reward stored');
M.grantReward(p1, 'run1:2:' + p1.id, null, null, { chapter: 2 });
ok(p1.rewards.length === 2 && p1.rewards[1].item === null, 'no-reward result recorded (so it is not rerolled)');
M.saveProfile(st, p1); const p3 = M.loadProfile(st);
ok(p3.weapons[0] === 'thornmaul' && p3.claims['run1:1:' + p1.id] && p3.rewards.length === 2, 'rewards and claims survive restart');
// --- difficulty unlocks: each full clear unlocks only the next one
const q = M.newProfile();
ok(M.recordCampaignClear(q, 'nightmare', 'r0') === null && q.unlocked.length === 1, 'cannot clear a locked difficulty');
ok(M.recordCampaignClear(q, 'normal', 'r1') === 'nightmare' && JSON.stringify(q.unlocked) === '["normal","nightmare"]', 'Normal clear unlocks Nightmare only');
ok(M.recordCampaignClear(q, 'normal', 'r1') === null && q.cleared.normal === 1, 'same run cannot count twice');
ok(M.recordCampaignClear(q, 'normal', 'r2') === null && q.unlocked.length === 2, 'Normal again unlocks nothing new');
const extra = pr => JSON.stringify(pr.characters.filter(c => !['bramble', 'wick', 'vesper'].includes(c)));
ok(extra(q) === '[]', 'a Normal clear unlocks no hero');
ok(M.recordCampaignClear(q, 'nightmare', 'r3') === 'hell' && extra(q) === '["rowan"]', 'Nightmare clear unlocks Rowan');
ok(M.recordCampaignClear(q, 'hell', 'r4') === 'inferno' && extra(q) === '["rowan","mira"]', 'Hell clear unlocks Mira');
ok(M.recordCampaignClear(q, 'inferno', 'r5') === null && extra(q) === '["rowan","mira","lumen"]', 'Inferno clear unlocks Lumen, nothing after');
ok(M.recordCampaignClear(q, 'nightmare', 'r6') === null && extra(q).split(',').length === 3, 'clearing again adds no duplicate');
{ const old = M.newProfile(); old.unlocked = ['normal', 'nightmare', 'hell']; old.cleared = { normal: 1, nightmare: 2 }; const st3 = store(); M.saveProfile(st3, old); const re = M.loadProfile(st3);
  ok(extra(re) === '["rowan"]', 'a profile that cleared Nightmare before this change gets Rowan when loaded'); }
ok(M.clearHeroOf('mira') === 'hell' && M.clearHeroOf('bramble') === null, 'each unlockable hero names its difficulty');
const st2 = store(); M.saveProfile(st2, q); ok(JSON.stringify(M.loadProfile(st2).unlocked) === '["normal","nightmare","hell","inferno"]', 'unlocks survive restart');
// --- tampered saves and loadouts are repaired / capped
const bad = M.sanitizeProfile({ id: 'p_abcdefgh12', unlocked: ['inferno'], upgrades: { dmg: 9999, hp: -5, bogus: 3 }, weapons: ['nope', 'mothfang'], equipped: { bramble: 'mothfang' }, talents: { keen: 7, fake: 1 } });
ok(JSON.stringify(bad.unlocked) === '["normal","inferno"]', 'unlock list keeps only known ids, Normal always first');
ok(bad.upgrades.dmg === 30 && !bad.upgrades.hp && !('bogus' in bad.upgrades) && bad.weapons.join() === 'mothfang' && !bad.equipped.bramble && bad.talents.keen === 1 && !('fake' in bad.talents), 'caps and validation ' + JSON.stringify(bad));
const lo = M.sanitizeLoadout({ pid: 'p_abcdefgh12', weapon: 'thornmaul', weapons: [], upgrades: { dmg: 500 } }, 'bramble');
ok(lo.weapon === null && lo.upgrades.dmg === 30, 'loadout: unowned weapon dropped, upgrades capped');
// --- backup codes round-trip
const code = M.exportProfile(p3), back = M.importProfile(code);
ok(back && back.id === p3.id && back.weapons[0] === 'thornmaul', 'backup code round trip');
ok(M.importProfile('garbage') === null, 'bad backup code rejected');
// --- unlockable heroes are character rewards inside the single roll, gated by their first chapter
ok(M.REWARD_POOLS.green.includes('c:rowan') && M.REWARD_POOLS.blue.includes('c:mira') && M.REWARD_POOLS.purple.includes('c:lumen'), 'heroes sit in the Green/Blue/Purple pools');
const ci = ch => ({ weapons: [], talents: {}, upgrades: {}, characters: [], chapter: ch });
ok(M.itemAvailable('c:rowan', ci(1)) && !M.itemAvailable('c:mira', ci(1)) && M.itemAvailable('c:mira', ci(2)) && !M.itemAvailable('c:lumen', ci(2)) && M.itemAvailable('c:lumen', ci(3)), 'each hero only from its first chapter (Rowan 1, Mira 2, Lumen 3)');
ok(!M.itemAvailable('c:rowan', { ...ci(5), characters: ['rowan'] }) && !M.itemAvailable('c:nobody', ci(5)), 'owned or unknown heroes are never offered');
{ let got = null; for (let i = 0; i < 400 && got !== 'c:rowan'; i++) got = M.rollReward(ci(1), (() => { const s = [0.1, Math.random()]; return () => s.shift(); })()).item; ok(got === 'c:rowan', 'a Green roll can award Rowan'); }
const hp = M.newProfile(); M.grantReward(hp, 'r:1:' + hp.id, 'green', 'c:rowan', { chapter: 1 });
ok(hp.characters.includes('rowan') && M.itemLabel('c:rowan') === 'Character: Rowan', 'hero reward unlocks the character for the profile');
ok(M.sanitizeProfile({ ...hp }).characters.includes('rowan'), 'unlocked hero survives a reload');
// --- online profiles: merging this device's profile with the online copy never loses progress
{
  const A = M.newProfile(), B = M.newProfile();
  M.grantReward(A, 'ra:1:' + A.id, 'green', 'u:hp:4', { chapter: 1 }); M.grantReward(A, 'ra:2:' + A.id, 'green', 'c:rowan', { chapter: 2 });
  M.grantReward(B, 'rb:1:' + B.id, 'green', 'u:hp:4', { chapter: 1 }); M.grantReward(B, 'rb:2:' + B.id, 'purple', 'w:thornmaul', { chapter: 2 });
  M.recordCampaignClear(B, 'normal', 'runB');
  const m = M.mergeProfiles(A, B);
  ok(m.id === B.id, 'merge keeps the id of the online copy');
  ok(m.xp === 520, 'experience earned on two devices both counts (' + m.xp + ')'); // 2 x (100 chapter + 60 old upgrade reward) each
  ok(m.characters.includes('rowan') && m.weapons.includes('thornmaul') && m.unlocked.includes('nightmare') && m.cleared.normal === 1, 'characters, weapons, difficulties and clears combine');
  ok(m.rewards.length === 4 && ['ra:1:' + A.id, 'ra:2:' + A.id, 'rb:1:' + B.id, 'rb:2:' + B.id].every(c => m.claims[c]), 'reward history and claims combine');
  const again = M.mergeProfiles(m, m);
  ok(again.xp === 520 && again.rewards.length === 4, 'merging an already merged profile changes nothing (no double counting)');
  const m2 = M.mergeProfiles(A, m);
  ok(m2.xp === 520 && m2.characters.includes('rowan'), 'syncing the first device again adds nothing twice');
  ok(M.mergeProfiles(A, null).id === A.id && M.mergeProfiles(A, { junk: 1 }).id === A.id, 'no or unreadable online copy: keep the profile on this device');
  const p1 = M.newProfile(), p2 = { ...M.newProfile(), id: p1.id }; p1.xp = p2.xp = M.xpForLevel(5); p1.pts = { hp: 5 }; p2.pts = { dmg: 5 };
  const mp = M.mergeProfiles(p1, p2); ok(M.spentOf(mp) <= M.pointsOf(mp) && mp.upgrades.hp === mp.pts.hp * 4, 'points spent differently on two devices: never more than the level gives (' + JSON.stringify(mp.pts) + ')');
  const old = M.newProfile(); old.xp = M.xpForLevel(12); old.pts = { dmg: 5 }; // earned long ago, no longer in the 60-entry history
  ok(M.mergeProfiles(old, M.newProfile()).pts.dmg === 5 && M.mergeProfiles(old, M.newProfile()).xp === old.xp, 'points and experience older than the reward history are not lost');
}
// --- chapter talents: when a pick is earned (policy is an unresolved design decision; default must not add a reward)
ok(M.CHAPTER_TALENT.policy === 'every' && M.CHAPTER_TALENT.cards === 3, 'a pick of 3 cards after every chapter');
ok(M.CHAPTER_REWARDS.roll === false, 'chapter reward rolls are switched off');
ok(M.earnsChapterTalent('t:keen', 1, 'reward') && M.earnsChapterTalent('t:exec', 4, 'reward'), '(reward policy) a roll landing on a talent reward earns a pick');
ok(!M.earnsChapterTalent('u:hp:4', 1, 'reward') && !M.earnsChapterTalent('w:thornmaul', 2, 'reward') && !M.earnsChapterTalent('c:rowan', 1, 'reward') && !M.earnsChapterTalent(null, 1, 'reward') && M.earnsChapterTalent(null, 1), '(reward policy) other rewards (or none) earn no pick');
ok(!M.earnsChapterTalent('t:keen', M.CHAPTERS) && !M.earnsChapterTalent('t:keen', 0), 'never after the final chapter');
ok(M.earnsChapterTalent('u:hp:4', 3, 'every') && !M.earnsChapterTalent('t:keen', 3, 'off'), 'the "every" and "off" settings');
{ const inv = { weapons: [], talents: {}, upgrades: {}, characters: [], chapter: 2 }; let picks = 0, rolls = 0; for (let i = 0; i < 4000; i++) { const r = M.rollReward(inv); rolls++; if (M.earnsChapterTalent(r.item, 2, 'reward')) picks++; } ok(rolls === 4000 && picks > 0 && picks < rolls, 'picks ride on the existing single roll (one reward per roll, ' + (100 * picks / rolls).toFixed(1) + '% of rolls)'); }
// --- hero renamed vespera -> lumen: old saves (local, online, merged) keep the hero
{ const old = { id: 'p_abcdefgh12', characters: ['bramble', 'vespera'], rewards: [{ claim: 'r1:3:p_abcdefgh12', rarity: 'purple', item: 'c:vespera', chapter: 3, t: 1 }], claims: { 'r1:3:p_abcdefgh12': 1 } };
  const s = M.sanitizeProfile(old); ok(s.characters.includes('lumen') && !s.characters.includes('vespera'), 'old save: Vespera becomes Lumen');
  ok(s.rewards[0].item === 'c:lumen', 'old reward history points at Lumen');
  const m = M.mergeProfiles(M.newProfile(), old); ok(m.characters.includes('lumen') && !m.characters.includes('vespera'), 'online copy with the old id merges into Lumen');
  const m2 = M.mergeProfiles(old, { ...M.newProfile(), id: 'p_zzzzzzzz99' }); ok(m2.characters.includes('lumen'), 'device save with the old id merges into Lumen'); }
// --- hidden boss: Meow Meow defeats are counted once per run, kept by sanitize and merged (higher wins)
{ const q = M.newProfile(); ok(M.recordMeow(q, 'r1') && !M.recordMeow(q, 'r1') && q.meow === 1, 'Meow Meow: one count per run');
  ok(M.sanitizeProfile(q).meow === 1 && M.sanitizeProfile({ ...q, meow: 'x' }).meow === 0, 'sanitize keeps a valid count');
  const other = { ...M.newProfile(), id: q.id, meow: 3 }; ok(M.mergeProfiles(q, other).meow === 3 && M.mergeProfiles(other, q).meow === 3, 'merging keeps the higher count'); }
// --- weapons: every hero has one per tier (purple, yellow, red, orange); bosses drop the next tier up to the difficulty's cap
{ const heroes = ['bramble', 'wick', 'vesper', 'rowan', 'mira', 'lumen'];
  ok(heroes.every(h => M.WEAPON_TIERS.every(t => M.weaponFor(h, t))) && Object.keys(M.WEAPONS).length === 24, 'six heroes x four weapon tiers (24 weapons)');
  ok(M.RARITIES.indexOf('orange') === M.RARITIES.length - 1 && M.REWARD_POOLS.orange.every(id => M.itemAvailable(id, inv) || /^u:/.test(id)), 'orange is the top tier and has a pool');
  ok(M.nextWeapon('rowan', [], 'normal') === 'barkhide' && M.nextWeapon('rowan', ['barkhide'], 'normal') === null, 'Normal: up to purple');
  ok(M.nextWeapon('mira', ['shardknives'], 'nightmare') === 'prismblade' && M.nextWeapon('mira', ['shardknives', 'prismblade'], 'nightmare') === null, 'Nightmare: up to yellow');
  ok(M.nextWeapon('lumen', ['emberglass', 'kinlight'], 'hell') === 'starbound' && M.nextWeapon('bramble', ['gloamantler'], 'inferno') === 'worldroot', 'Hell: red; Inferno: orange (from the best owned)');
  ok(M.nextWeapon('wick', ['dawnbrand'], 'inferno') === null && M.nextWeapon('vesper', ['thornmaul'], 'normal') === 'mothfang', 'nothing above orange; other heroes\' weapons do not count');
  ok(M.rollWeaponDrop('rowan', [], 'normal', 1, () => 0.29) === 'barkhide' && M.rollWeaponDrop('rowan', [], 'normal', 1, () => 0.31) === null && M.rollWeaponDrop('lumen', ['starbound'], 'inferno', 6, () => 0.999) === 'aurora', 'drop chance by chapter (30% in Chapter 1, sure in Chapter 6)');
  const q = M.newProfile(); M.grantReward(q, 'r:1:' + q.id, 'purple', 'w:barkhide', { chapter: 1 }); M.grantReward(q, 'r:2:' + q.id, 'orange', 'w:ancientoak', { chapter: 2 }); M.grantReward(q, 'r:3:' + q.id, 'yellow', 'w:thornguard', { chapter: 3 });
  ok(q.equipped.rowan === 'ancientoak' && q.weapons.length === 3, 'a higher-tier weapon is equipped automatically, a lower one is not');
  const before = M.sanitizeProfile({ ...q }); ok(before.equipped.rowan === 'ancientoak' && before.weapons.includes('kaleidoscope') === false, 'saved weapons survive sanitize'); }
// --- profile level: 1..50 from experience, one point per level, points buy upgrades within each attribute's max
{ ok(M.levelOf(0).level === 1 && M.levelOf(59).level === 1 && M.levelOf(60).level === 2 && M.levelOf(M.xpForLevel(50)).level === 50 && M.levelOf(1e9).level === 50 && M.levelOf(1e9).need === 0, 'levels 1-50 (60 xp to level 2, +10 per level after, capped at 50)');
  ok(M.xpForLevel(50) === 14700, 'level 50 takes 14,700 experience');
  ok(M.chapterXp(1, 'normal') === 100 && M.chapterXp(3, 'inferno') === 400 && M.chapterXp(6, 'inferno') === 1200 && M.chapterXp(0, 'normal') === 0, 'experience per chapter: 100 x difficulty (Inferno 4x), Chapter 6 x3');
  const q = M.newProfile(); ok(M.pointsOf(q) === 1 && M.freePoints(q) === 1, 'a new profile is level 1 with 1 point');
  ok(M.spendPoint(q, 'crit') && q.upgrades.crit === 1 && !M.spendPoint(q, 'hp'), 'spending a point adds the attribute; no points left, no spending');
  q.xp = M.xpForLevel(50); for (let i = 0; i < 30; i++) M.spendPoint(q, 'hp'); ok(q.pts.hp === 15 && q.upgrades.hp === 60, 'each attribute has its own maximum (Max health 15 points = +60)');
  for (const k of ['dmg', 'spd', 'crit', 'gold']) for (let i = 0; i < 30; i++) M.spendPoint(q, k);
  ok(M.spentOf(q) === 50 && M.freePoints(q) === 0, 'level 50: 50 points in all, fewer than the attributes could take (' + JSON.stringify(q.pts) + ')');
  M.resetPoints(q); ok(M.spentOf(q) === 0 && M.freePoints(q) === 50 && Object.keys(q.upgrades).length === 0, 'reset gives every point back');
  const g = M.newProfile(), n = M.spentOf(g); M.grantReward(g, 'r1:2:' + g.id, null, null, { chapter: 2, diff: 'hell' }); ok(g.xp === 250 && n === 0, 'a completed chapter gives experience once per claim');
  ok(!M.grantReward(g, 'r1:2:' + g.id, null, null, { chapter: 2, diff: 'hell' }) && g.xp === 250, 'the same claim never gives experience twice');
  const legacy = M.sanitizeProfile({ id: 'p_legacy12345', upgrades: { hp: 20, dmg: 10, crit: 3 }, cleared: { normal: 1 }, unlocked: ['normal', 'nightmare'] });
  ok(legacy.pts.hp === 5 && legacy.pts.dmg === 5 && legacy.pts.crit === 3 && legacy.upgrades.hp === 20 && legacy.upgrades.dmg === 10 && M.spentOf(legacy) <= M.pointsOf(legacy), 'older profiles: upgrades become points and keep their value');
  ok(legacy.xp >= 500 && M.pointsOf(legacy) >= 13, 'older profiles: past clears and upgrades count as experience (level ' + M.pointsOf(legacy) + ')'); }
console.log((fails ? 'FAILED ' + fails : 'all passed') + ' (' + n + ' checks)'); process.exit(fails ? 1 : 0);
