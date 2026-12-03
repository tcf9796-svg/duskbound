// Chapter biomes follow the boss's element: Forest, Water, Earth, Lightning, Fire, Moon (Chapter 6). Each chapter has its
// own theme (ground, trees / rocks, weather), and every chapter renders without errors, also on a co-op guest.
// Run: sh build.sh <peerjs.min.js> && node tests/e2e/biomes.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch();
  const A = await H.player('Ann', { build: 'duskbound.html', real: true });
  await A.click('#solo'); await A.waitForTimeout(300);
  const r = await A.evaluate(() => [1, 2, 3, 4, 5, 6].map(ch => ({ ch, el: PAL[ch - 1].element, boss: bossCfg(ch).element, theme: PAL[ch - 1].theme })));
  ok(r.every(x => x.el === x.boss), 'each chapter’s biome matches its boss’s element: ' + r.map(x => x.ch + ' ' + x.boss).join(', '));
  ok(new Set(r.map(x => x.theme)).size === 6 && r.map(x => x.theme).join() === 'forest,water,earth,storm,fire,moon', 'six different themes');
  ok(await A.evaluate(() => PAL.every(p => !p.placeholder)), 'no placeholder biomes left');
  for (let ch = 1; ch <= 6; ch++) {
    const e = await A.evaluate(ch => { try { game.chapter = ch; genWorld(); for (let i = 0; i < 20; i++) { game.t += 0.4; render(); } return world.pal.theme; } catch (err) { return 'ERR ' + err.message; } }, ch);
    ok(!/^ERR/.test(e), 'Chapter ' + ch + ' (' + e + ') renders');
  }
  await A.evaluate(() => setLang('zh')); ok(await A.evaluate(() => PAL.every(p => T(p.name) !== p.name)), 'biome names in Chinese'); await A.evaluate(() => setLang('en'));
  // co-op guest builds the same theme from the world message
  const Ho = await H.player('Hal'), G = await H.player('Gus');
  await H.hostAndJoin(Ho, G); await Ho.click('#start'); await G.waitForFunction(() => game.state === 'play' && me, null, { timeout: 15000 });
  await Ho.evaluate(() => { players.forEach(p => { p.hp = p.maxHp = 1e9; }); game.winT = 0.01; }); await G.waitForFunction(() => game.over === 'win', null, { timeout: 8000 });
  await Ho.evaluate(() => nextChapter()); await G.waitForFunction(() => game.chapter === 2 && !game.over, null, { timeout: 8000 }); await G.waitForTimeout(400);
  ok(await G.evaluate(() => world.pal.theme === 'water' && world.pal.name === 'The Drowned Mire'), 'co-op guest: Chapter 2 is the water biome');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
