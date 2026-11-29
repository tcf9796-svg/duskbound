// Co-op pause: any player pauses the whole party (P / Esc / II), the host stops the world, everyone sees who paused,
// nobody can move meanwhile, and anyone resumes. Run: sh build.sh <peerjs.min.js> && node tests/e2e/pause-coop.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch(), wait = ms => new Promise(r => setTimeout(r, ms));
  const Ho = await H.player('Hal'), G = await H.player('Gus', { contextOptions: { locale: 'zh-TW' } });
  await H.hostAndJoin(Ho, G); await Ho.click('#start'); await G.waitForFunction(() => game.state === 'play' && me, null, { timeout: 15000 });
  await Ho.evaluate(() => { players.forEach(p => { p.hp = p.maxHp = 1e6; }); window.__e = spawnEnemy('ram', me.x + 400, me.y); });
  await wait(500);
  // guest pauses
  await G.keyboard.press('p'); await wait(600);
  ok(await Ho.evaluate(() => game.paused && game.pausedBy === 'Gus'), 'guest P pauses the host’s game');
  ok(await Ho.evaluate(() => !!$('res') && /Gus paused the game/.test(overlay.textContent)), 'host sees “Gus paused the game”');
  ok(await G.evaluate(() => game.paused && !!$('res') && /你為所有人暫停了遊戲/.test(overlay.textContent)), 'guest sees its own pause screen (Chinese)');
  const t0 = await Ho.evaluate(() => [game.time, __e.x, __e.y]), g0 = await G.evaluate(() => [game.time, me.x, me.y]);
  await G.keyboard.down('d'); await wait(1200); await G.keyboard.up('d');
  const t1 = await Ho.evaluate(() => [game.time, __e.x, __e.y]), g1 = await G.evaluate(() => [game.time, me.x, me.y]);
  ok(t1.join() === t0.join(), 'host world frozen (time, enemies) ' + JSON.stringify([t0, t1]));
  ok(g1[1] === g0[1] && g1[2] === g0[2] && g1[0] === g0[0], 'guest cannot move and its clock stops');
  // Voice & sound from the pause screen, and back
  await G.click('#pvoice'); await wait(200); ok(await G.evaluate(() => !!$('vback')), 'Voice & sound opens from the pause screen');
  await G.click('#vback'); await wait(200); ok(await G.evaluate(() => !!$('res')), 'and comes back to the pause screen');
  // host resumes (anyone can)
  await Ho.click('#res'); await wait(600);
  ok(await Ho.evaluate(() => !game.paused && overlay.className === 'hidden') && await G.evaluate(() => !game.paused && overlay.className === 'hidden'), 'host resumes: both screens close');
  const t2 = await Ho.evaluate(() => game.time); await wait(600);
  ok(await Ho.evaluate(t => game.time > t, t2), 'world runs again');
  await G.keyboard.down('d'); await wait(600); await G.keyboard.up('d');
  ok(await G.evaluate(x => me.x > x + 20, g1[1]), 'guest moves again');
  // host pauses, guest resumes with P
  await Ho.keyboard.press('Escape'); await wait(600);
  ok(await G.evaluate(() => game.paused && /Hal/.test(overlay.textContent)), 'host Esc pauses everyone; guest sees “Hal”');
  await G.keyboard.press('p'); await wait(600);
  ok(!(await Ho.evaluate(() => game.paused)) && !(await G.evaluate(() => game.paused)), 'guest P resumes for everyone');
  // touch II / ▶ button (same handler the button calls)
  await G.evaluate(() => touchMenu()); await wait(600);
  ok(await Ho.evaluate(() => game.paused), 'touch II pauses in co-op');
  await G.evaluate(() => touchMenu()); await wait(600);
  ok(!(await Ho.evaluate(() => game.paused)), 'touch ▶ resumes');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
