// Profile level and upgrade points: completing chapters gives experience; each level (1-50) gives a point; points are
// spent on the Profile screen (+ per attribute, own maximum each, Reset gives them back) and apply in the next run;
// the menu's Profile button shows the level and unspent points; a guest's experience goes to their own profile.
// Run: sh build.sh <peerjs.min.js> && node tests/e2e/levels.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch(), wait = ms => new Promise(r => setTimeout(r, ms));
  const A = await H.player('Ann', { build: 'duskbound.html', real: true });
  ok(await A.evaluate(() => /Lv 1/.test($('profb').textContent) && /1/.test($('profb').querySelector('.dot').textContent)), 'menu: Profile shows Lv 1 and 1 unspent point');
  await A.click('#profb');
  ok(await A.evaluate(() => /Lv 1 \/ 50/.test(overlay.textContent) && /Points: 1/.test(overlay.textContent) && overlay.querySelectorAll('.plus').length === 5), 'profile: level, points, a + on each attribute');
  await A.click('.plus[data-up="hp"]');
  ok(await A.evaluate(() => PROFILE.pts.hp === 1 && PROFILE.upgrades.hp === 4 && /Points: 0/.test(overlay.textContent) && !overlay.querySelector('.plus')), 'spending: Max health +4, no points left, no + buttons');
  // a chapter on Hell: 250 experience -> level 4 (60 + 70 + 80 = 210), banner, 3 more points
  await A.click('#pback'); await A.click('#solo'); await A.waitForTimeout(300);
  await A.evaluate(() => { me.hp = me.maxHp + 0; PROFILE.unlocked.push('nightmare', 'hell'); game.diff = 'hell'; game.chapter = 2; game.winT = 0.01; });
  await A.waitForFunction(() => game.over === 'win', null, { timeout: 5000 }); await A.waitForTimeout(900);
  ok(await A.evaluate(() => PROFILE.xp === 250 && pointsOf(PROFILE) === 4 && freePoints(PROFILE) === 3), 'chapter on Hell: +250 experience, level 4, 3 points to spend');
  ok(await A.evaluate(() => game.banner && /Level up! Lv 4/.test(game.banner.text) && /3 points/.test(game.banner.sub)), 'level-up banner');
  ok(await A.evaluate(() => me.maxHp === HEROES[me.hero].hp + 4), 'this run started with the +4 Max health');
  await A.evaluate(() => { showMenu(); showProfile(); });
  await A.click('.plus[data-up="dmg"]'); await A.click('.plus[data-up="dmg"]');
  ok(await A.evaluate(() => PROFILE.upgrades.dmg === 4 && freePoints(PROFILE) === 1), 'two points into Damage: +4%');
  await A.click('#preset'); ok(await A.evaluate(() => freePoints(PROFILE) === 4 && !PROFILE.upgrades.hp && !PROFILE.upgrades.dmg), 'Reset gives all 4 points back');
  await A.evaluate(() => { setLang('zh'); showProfile(); }); ok(await A.evaluate(() => /等級 4 \/ 50/.test(overlay.textContent) && /可用點數：4/.test(overlay.textContent)), 'Chinese'); await A.evaluate(() => setLang('en'));
  await A.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => { });
  // co-op: the guest's experience goes to the guest's own profile
  const Ho = await H.player('Hal'), G = await H.player('Gus');
  await H.hostAndJoin(Ho, G); await Ho.click('#start'); await G.waitForFunction(() => game.state === 'play' && me, null, { timeout: 15000 });
  await Ho.evaluate(() => { players.forEach(p => { p.hp = p.maxHp = 1e9; }); game.winT = 0.01; });
  await G.waitForFunction(() => PROFILE.xp === 100, null, { timeout: 8000 }).catch(() => { });
  ok(await G.evaluate(() => PROFILE.xp === 100 && pointsOf(PROFILE) === 2) && await Ho.evaluate(() => PROFILE.xp === 100), 'co-op: host and guest each get 100 experience (Normal) in their own profile');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
