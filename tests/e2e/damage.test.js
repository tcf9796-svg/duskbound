// Damage summary after each chapter: every player's damage this chapter (overkill not counted, poison credited to who
// applied it) and this run, the share and the party total in co-op; the chapter count restarts each chapter.
// Run: sh build.sh <peerjs.min.js> && node tests/e2e/damage.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch(), wait = ms => new Promise(r => setTimeout(r, ms));
  const A = await H.player('Ann', { build: 'duskbound.html', real: true });
  await A.click('#solo'); await A.waitForTimeout(300);
  const r = await A.evaluate(() => { enemies.forEach(e => e.dead = true); me.hp = me.maxHp = 1e9; me.crit = 0; me.dmgMul = 1;
    const e = spawnEnemy('ram', me.x + 900, me.y + 900); e.hp = e.maxHp = 100; hitEnemy(me, e, 30, { noCrit: true }); const a = me.dmgCh;
    hitEnemy(me, e, 500, { noCrit: true }); const b = me.dmgCh; // only the 70 left counts
    const f = spawnEnemy('ram', me.x + 900, me.y + 960); f.hp = f.maxHp = 1000; f.poisT = 3; f.poisD = 20; f.poisBy = me; f.poisTick = 0; const c0 = me.dmgCh; update(1 / 60); const c = me.dmgCh - c0;
    return { a, b, c, run: me.dmgRun }; });
  ok(r.a === 30 && r.b === 100, 'hits count, overkill does not (' + r.a + ', ' + r.b + ')');
  ok(r.c === 10, 'poison damage is credited to who applied it (' + r.c + ')');
  await A.evaluate(() => { me.dmgCh = 123456; me.dmgRun = 234567; game.winT = 0.01; });
  await A.waitForFunction(() => game.over === 'win', null, { timeout: 5000 }); await A.waitForTimeout(200);
  ok(await A.evaluate(() => (t => /123,456/.test(t.querySelector('.rd .dmg').textContent) && t.querySelector('.rn').textContent === '234,567')(overlay.querySelector('.rtab tbody tr'))), 'end screen: damage this chapter and this run');
  await A.evaluate(() => nextChapter()); ok(await A.evaluate(() => me.dmgCh === 0 && me.dmgRun === 234567), 'next chapter: the chapter count restarts, the run total stays');
  await A.evaluate(() => { setLang('zh'); me.dmgCh = 50; game.over = 'win'; showEnd(); });
  ok(await A.evaluate(() => /章節報告/.test(overlay.textContent) && /本章傷害/.test(overlay.textContent) && /本局/.test(overlay.textContent)), 'Chinese');
  await A.evaluate(() => setLang('en'));
  // co-op: the guest's screen shows both players, shares and the party total (numbers come from the host)
  const Ho = await H.player('Hal'), G = await H.player('Gus');
  await H.hostAndJoin(Ho, G); await Ho.click('#start'); await G.waitForFunction(() => game.state === 'play' && me, null, { timeout: 15000 });
  await Ho.evaluate(() => { players.forEach(p => { p.hp = p.maxHp = 1e9; }); players[0].dmgCh = 3000; players[0].dmgRun = 3000; players[1].dmgCh = 1000; players[1].dmgRun = 1000; game.winT = 0.01; });
  await G.waitForFunction(() => game.over === 'win', null, { timeout: 8000 }); await wait(400);
  const t = await G.evaluate(() => [...overlay.querySelectorAll('.rtab tbody tr')].map(r => [...r.cells].map(c => c.textContent.trim()).join(' ')).join(' | '));
  ok(/3,000 75%/.test(t) && /1,000 25%/.test(t) && /Party total  0 4,000 4,000/.test(t), 'co-op guest: each player’s damage, share and the party total');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
