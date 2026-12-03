// Enemy camps: each camp is a breakable campfire (health bar, no attacks, never moves, ignored by auto attack and touch
// lock-on); breaking it calls out a big wave (8 + 2 x chapter, one elite, all charging) and drops loot; the camp turns
// to ashes on the map. Guests see the campfire and the wave. Run: sh build.sh <peerjs.min.js> && node tests/e2e/camps.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch(), wait = ms => new Promise(r => setTimeout(r, ms));
  const A = await H.player('Ann', { build: 'duskbound.html', real: true });
  await A.click('#solo'); await A.waitForTimeout(300);
  const r0 = await A.evaluate(() => { const camps = world.pois.filter(o => o.kind === 'camp'), fires = enemies.filter(e => e.type === 'campfire');
    return { camps: camps.length, fires: fires.length, at: fires.every(f => camps.some(o => o.x === f.x && o.y === f.y)), elites: enemies.filter(e => e.elite && camps.some(o => Math.hypot(o.x - e.x, o.y - e.y) < 120)).length }; });
  ok(r0.camps === 6 && r0.fires === 6 && r0.at, 'six camps, each a campfire on its camp');
  ok(r0.elites === 0, 'no guards waiting at the camps any more');
  const r1 = await A.evaluate(() => { const f = enemies.find(e => e.type === 'campfire'); enemies.forEach(e => { if (e !== f) e.dead = true; }); enemies = enemies.filter(e => !e.dead);
    me.x = me.tx = f.x + 40; me.y = me.ty = f.y; me.hp = me.maxHp; const x0 = f.x, h0 = me.hp; for (let i = 0; i < 120; i++) update(1 / 60);
    return { still: f.x === x0, hp: me.hp === h0, auto: autoTarget(me) === null, bar: f.maxHp > 0 }; });
  ok(r1.still && r1.hp, 'the campfire never moves or hurts anyone');
  ok(r1.auto, 'auto attack does not pick the campfire');
  const r2 = await A.evaluate(() => { const f = enemies.find(e => e.type === 'campfire'), k0 = pickups.length; me.crit = 0; let n = 0; while (!f.dead && n++ < 500) hitEnemy(me, f, 60, { noCrit: true });
    const wave = enemies.filter(e => !e.dead && e.type !== 'campfire'); return { dead: f.dead, poi: f.poi.used, n: wave.length, want: 8 + 2 * game.chapter, aggro: wave.every(e => e.aggro), elite: wave.filter(e => e.elite).length, loot: pickups.length - k0, near: wave.every(e => Math.hypot(e.x - f.x, e.y - f.y) < 220) }; });
  ok(r2.dead && r2.poi, 'hitting it enough breaks it; the camp is marked used (ashes)');
  ok(r2.n === r2.want && r2.near && r2.aggro && r2.elite === 1, 'breaking it calls out ' + r2.want + ' monsters around it, one elite, all charging (' + r2.n + ')');
  ok(r2.loot >= 14, 'and drops loot (' + r2.loot + ' pickups)');
  await A.evaluate(() => setLang('zh')); ok(await A.evaluate(() => T('The camp erupts!') === '營地爆發了！'), 'Chinese'); await A.evaluate(() => setLang('en'));
  await A.waitForTimeout(150); await A.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => { });
  // co-op: the guest sees campfires and the wave
  const Ho = await H.player('Hal'), G = await H.player('Gus');
  await H.hostAndJoin(Ho, G); await Ho.click('#start'); await G.waitForFunction(() => game.state === 'play' && me, null, { timeout: 15000 });
  await Ho.evaluate(() => { players.forEach(p => { p.hp = p.maxHp = 1e9; }); const g = players.find(p => p.remote), f = enemies.find(e => e.type === 'campfire'); g.x = g.tx = f.x + 60; g.y = g.ty = f.y; g.tp++; window.__f = f; });
  await wait(800);
  ok(await G.evaluate(() => enemies.some(e => e.type === 'campfire')), 'guest sees the campfire');
  await Ho.evaluate(() => { while (!__f.dead) hitEnemy(me, __f, 80, { noCrit: true }); });
  await wait(800);
  ok(await G.evaluate(() => !enemies.some(e => e.type === 'campfire' && Math.hypot(e.x - me.x, e.y - me.y) < 200) && enemies.filter(e => e.type !== 'campfire').length >= 10), 'guest sees it break and the wave arrive');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
