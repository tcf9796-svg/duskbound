// Boss weapon drops (chapter reward rolls are off): when the chapter ends, each player may get the next weapon tier for
// their hero (purple -> yellow -> red -> orange) up to the difficulty's cap; it is saved, equipped and announced, once
// per claim; guests get drops for their own hero; the new weapons apply in the next run. Orange is the new top tier.
// Run: sh build.sh <peerjs.min.js> && node tests/e2e/weapons.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch(), wait = ms => new Promise(r => setTimeout(r, ms));
  const A = await H.player('Ann', { build: 'duskbound.html', real: true });
  await A.evaluate(() => { PROFILE.unlocked = ['normal', 'nightmare', 'hell', 'inferno']; PROFILE.characters.push('rowan', 'mira', 'lumen'); PROFILE.weapons = ['barkhide', 'thornguard']; PROFILE.equipped = { rowan: 'thornguard' }; saveMe(); setDiff('hell'); selectHero('rowan'); });
  await A.click('#solo'); await A.waitForTimeout(300);
  const end = (P, ch, r) => P.evaluate(([ch, r]) => { const o = Math.random; Math.random = () => r; try { game.chapter = ch; game.runId = 'wt' + ch + r; net.rolled = new Set(); net.claims = new Map(); chapterComplete(); } finally { Math.random = o; } return { w: PROFILE.weapons.slice(), eq: PROFILE.equipped.rowan }; }, [ch, r]);
  let r = await end(A, 1, 0.31);
  ok(r.w.length === 2, 'no drop when the roll misses (30% in Chapter 1)');
  r = await end(A, 2, 0.1);
  ok(r.w.includes('heartwood') && r.eq === 'heartwood', 'Hell: Rowan’s next tier (red Heartwood Bulwark) drops and is equipped');
  ok(await A.evaluate(() => game.banner && /Weapon upgrade/.test(game.banner.text) && /Red/.test(game.banner.sub)), 'announced as a weapon upgrade');
  r = await end(A, 3, 0.1);
  ok(r.w.length === 3, 'Hell caps at red: no orange drop');
  await A.evaluate(() => { game.diff = 'inferno'; }); r = await end(A, 4, 0.1);
  ok(r.w.includes('ancientoak') && r.eq === 'ancientoak', 'Inferno: the orange Ancient Oak Aegis');
  ok(await A.evaluate(() => { const n = PROFILE.weapons.length; game.runId = 'wt40.1'; game.chapter = 4; chapterComplete(); return PROFILE.weapons.length === n; }), 'the same chapter claim never rolls again');
  await A.evaluate(() => { game.over = 'win'; game.rewards = [{ id: 1, name: 'Ann', rarity: 'orange', item: 'w:ancientoak', ct: 1 }]; showEnd(); });
  ok(await A.evaluate(() => /Ancient Oak Aegis/.test(overlay.querySelector('.rtab').textContent) && overlay.querySelector('.rtab .rw').style.color !== ''), 'end screen lists the drop');
  await A.evaluate(() => { showMenu(); selectHero('rowan'); startSolo(); });
  ok(await A.evaluate(() => me.weapon === 'ancientoak' && me.maxHp >= HEROES.rowan.hp + 60 && me.armor >= 0.12), 'next run: the orange weapon’s effects apply');
  await A.evaluate(() => { setLang('zh'); showProfile(); });
  ok(await A.evaluate(() => /古橡神盾/.test(overlay.textContent)), 'profile lists it (Chinese)');
  await A.evaluate(() => setLang('en'));
  // co-op: a guest playing Lumen gets Lumen's next tier
  const Ho = await H.player('Hal'), G = await H.player('Gus');
  for (const P of [Ho, G]) await P.evaluate(() => { PROFILE.unlocked = ['normal', 'nightmare', 'hell', 'inferno']; PROFILE.characters.push('rowan', 'mira', 'lumen'); saveMe(); });
  await G.evaluate(() => { PROFILE.weapons = ['emberglass']; PROFILE.equipped = { lumen: 'emberglass' }; saveMe(); });
  await H.hostAndJoin(Ho, G); await G.evaluate(() => selectHero('lumen')); await Ho.evaluate(() => setDiff('nightmare')); await wait(500);
  await Ho.click('#start'); await G.waitForFunction(() => game.state === 'play' && me, null, { timeout: 15000 });
  await Ho.evaluate(() => { const o = Math.random; Math.random = () => 0.05; try { players.forEach(p => { p.hp = p.maxHp = 1e9; }); game.chapter = 1; chapterComplete(); } finally { Math.random = o; } });
  await G.waitForFunction(() => PROFILE.weapons.includes('kinlight'), null, { timeout: 8000 }).catch(() => { });
  ok(await G.evaluate(() => PROFILE.weapons.includes('kinlight') && PROFILE.equipped.lumen === 'kinlight'), 'co-op: guest (Lumen) gets the yellow Kinlight Censer on Nightmare, saved in their own profile');
  ok(await Ho.evaluate(() => PROFILE.weapons.length === 1 && PROFILE.weapons[0] === 'thornmaul'), 'host (Bramble, no weapons) gets the purple Thornmaul');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
