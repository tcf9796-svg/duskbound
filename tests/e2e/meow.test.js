// Hidden boss Meow Meow: only after Chapter 5 on Inferno ("Follow the pawprints"), hidden Chapter 6 (The Moonlit Den),
// nine lives in three phases, the PURR ending, and the defeat saved to each player's profile (solo and co-op).
// Run: sh build.sh <peerjs.min.js> && node tests/e2e/meow.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch(), wait = ms => new Promise(r => setTimeout(r, ms));
  const A = await H.player('Ann', { build: 'duskbound.html', real: true });
  await A.click('#solo'); await A.waitForTimeout(300);
  const finish5 = (P, diff) => P.evaluate(diff => { game.diff = diff; game.chapter = 5; game.boss = null; game.over = null; game.winT = 0.01; me.hp = me.maxHp = 1e9; }, diff);
  await finish5(A, 'normal'); await A.waitForFunction(() => game.over === 'final', null, { timeout: 5000 }); await A.waitForTimeout(200);
  ok(await A.evaluate(() => !$('paws') && !/pawprints/.test(overlay.textContent)), 'Normal: the ending has no pawprints (Meow Meow stays hidden)');
  await A.evaluate(() => { PROFILE.unlocked = ['normal', 'nightmare', 'hell', 'inferno']; game.runId = 'meow-run'; });
  await finish5(A, 'inferno'); await A.waitForFunction(() => game.over === 'final', null, { timeout: 5000 }); await A.waitForTimeout(200);
  ok(await A.evaluate(() => !!$('paws') && PROFILE.cleared.inferno >= 1), 'Inferno cleared: “Follow the pawprints” appears');
  await A.click('#paws'); await A.waitForTimeout(300);
  ok(await A.evaluate(() => game.chapter === 6 && !game.over && world.pal.name === 'The Moonlit Den' && bossCfg(6).id === 'meowmeow'), 'hidden Chapter 6: The Moonlit Den');
  await A.evaluate(() => { me.hp = me.maxHp = 1e9; spawnBoss(); }); await A.waitForTimeout(400);
  ok(await A.evaluate(() => game.boss.lives === 9 && game.boss.phase === 1), 'Meow Meow appears with nine lives');
  await A.evaluate(() => { const b = game.boss; me.x = b.x + 300; me.y = b.y; });
  await A.waitForTimeout(400); await A.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => { });
  const kill = (P, n) => P.evaluate(n => { const b = game.boss; for (let i = 0; i < n; i++) { b.invuln = false; b.hp = 0; killEnemy(b, me); hazards = []; } return [b.lives, b.phase, b.dead]; }, n);
  ok((await kill(A, 3)).join() === '6,2,false', 'three lives gone: phase 2 (Night Prowler)');
  ok((await kill(A, 3)).join() === '3,3,false', 'six lives gone: phase 3 (The Ninth Life)');
  await A.waitForTimeout(300); await A.screenshot({ path: process.env.SHOT2 || '/dev/null' }).catch(() => { });
  ok((await kill(A, 3)).join() === '1,3,true', 'ninth life: she is defeated');
  await A.waitForFunction(() => game.over === 'meow', null, { timeout: 5000 }); await A.waitForTimeout(1600);
  ok(await A.evaluate(() => /PURR/.test(overlay.textContent) && PROFILE.meow === 1), 'PURR ending; the defeat is saved to the profile');
  ok(await A.evaluate(() => { chapterComplete(); return PROFILE.meow === 1; }), 'counted once per run');
  await A.evaluate(() => showProfile()); ok(await A.evaluate(() => /Meow Meow defeated ×1/.test(overlay.textContent)), 'profile shows “Meow Meow defeated ×1”');
  // co-op: guest follows, sees the lives, gets the defeat in their own profile
  const Ho = await H.player('Hal'), G = await H.player('Gus', { contextOptions: { locale: 'zh-TW' } });
  for (const P of [Ho, G]) await P.evaluate(() => { PROFILE.unlocked = ['normal', 'nightmare', 'hell', 'inferno']; saveMe(); });
  await H.hostAndJoin(Ho, G); await Ho.evaluate(() => setDiff('inferno')); await Ho.click('#start'); await G.waitForFunction(() => game.state === 'play' && me, null, { timeout: 15000 });
  await Ho.evaluate(() => { players.forEach(p => { p.hp = p.maxHp = 1e9; }); game.chapter = 5; game.winT = 0.01; });
  await G.waitForFunction(() => game.over === 'final', null, { timeout: 8000 }); await wait(400);
  ok(await G.evaluate(() => !$('paws') && /貓掌印/.test(overlay.textContent)), 'guest sees the pawprints (in Chinese); only the host chooses');
  await Ho.click('#paws'); await G.waitForFunction(() => game.chapter === 6 && !game.over, null, { timeout: 8000 });
  await Ho.evaluate(() => { players.forEach(p => { p.hp = p.maxHp = 1e9; }); spawnBoss(); const b = game.boss; for (let i = 0; i < 4; i++) { b.invuln = false; b.hp = 0; killEnemy(b, me); } });
  await G.waitForFunction(() => game.boss && game.boss.lives === 5, null, { timeout: 5000 }).catch(() => { });
  ok(await G.evaluate(() => game.boss && game.boss.lives === 5 && game.boss.phase === 2), 'guest sees lives and phase from the host');
  await Ho.evaluate(() => { const b = game.boss; for (let i = 0; i < 5; i++) { b.invuln = false; b.hp = 0; killEnemy(b, me); } });
  await G.waitForFunction(() => game.over === 'meow', null, { timeout: 8000 }).catch(() => { }); await wait(1800);
  ok(await G.evaluate(() => /呼嚕/.test(overlay.textContent) && PROFILE.meow === 1) && await Ho.evaluate(() => PROFILE.meow === 1), 'co-op: both profiles record the defeat; guest ending in Chinese');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
