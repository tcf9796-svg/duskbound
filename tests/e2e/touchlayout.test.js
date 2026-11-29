// Touch layout: action buttons on an arc around the aim stick (no overlaps on common phones), an idle Use button or a
// locked ultimate lets the touch through to the aim stick, a usable Use button still works, and both sticks are
// fixed (rings never move). Run: sh build.sh <peerjs.min.js> && node tests/e2e/touchlayout.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch();
  for (const dev of ['iPhone SE landscape', 'iPhone 13 landscape', 'Pixel 7 landscape', 'iPad (gen 7) landscape']) {
    const P = await H.player('L' + dev.length, { build: 'duskbound.html', real: true, device: dev, contextOptions: { deviceScaleFactor: 1 } });
    await P.tap('#solo'); await P.waitForTimeout(400);
    const bad = await P.evaluate(() => { const bs = touchButtons(), ah = aimHome(), R = STICK_R * touchU(), bad = [];
      bs.forEach((a, i) => { if (a.x - a.r < 0 || a.y - a.r < 0 || a.x + a.r > W || a.y + a.r > H) bad.push('off-screen ' + a.id);
        if (Math.hypot(a.x - ah.x, a.y - ah.y) < a.r + R + 4) bad.push(a.id + ' under the aim ring');
        bs.slice(i + 1).forEach(o => { if (Math.hypot(a.x - o.x, a.y - o.y) < a.r + o.r + 4) bad.push(a.id + '/' + o.id); }); }); return bad; });
    ok(bad.length === 0, dev + ': buttons clear of each other and of the aim stick ' + JSON.stringify(bad));
    await P.close();
  }
  const P = await H.player('Pia', { build: 'duskbound.html', real: true, device: 'iPhone 13 landscape', contextOptions: { deviceScaleFactor: 1 } });
  await P.tap('#solo'); await P.waitForTimeout(400);
  await P.evaluate(() => { me.hp = me.maxHp = 1e6; enemies.forEach(e => e.dead = true); world.pois.forEach(o => { o.x += 5000; }); autoAtk = false; });
  const cdp = await P.ctx.newCDPSession(P), tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const btn = id => P.evaluate(id => touchButtons().find(b => b.id === id), id);
  // idle Use + locked ultimate: a thumb there aims/attacks instead
  for (const id of ['f', 'ult']) {
    const b = await btn(id); await tp('touchStart', [{ x: b.x, y: b.y, id: 1 }]); await P.waitForTimeout(80);
    ok(await P.evaluate(() => !!touch.aim && !pressed.f && !pressed.q), (id === 'f' ? 'idle Use' : 'locked ultimate') + ': the touch goes to the aim stick');
    await tp('touchEnd', []); await P.waitForTimeout(50);
  }
  // Use with a chest next to us: pressed
  await P.evaluate(() => { world.pois.push({ kind: 'chest', x: me.x + 20, y: me.y, r: 30, used: false, uses: 0, seen: true }); });
  const f = await btn('f'); await P.evaluate(() => { window.__f = 0; const o = interact; interact = p => { if (p === me) __f++; o(p); }; });
  await tp('touchStart', [{ x: f.x, y: f.y, id: 2 }]); await P.waitForTimeout(80); await tp('touchEnd', []); await P.waitForTimeout(100);
  ok(await P.evaluate(() => __f === 1 && !touch.aim), 'Use next to a chest: the button works');
  // ultimate unlocked: the button takes the touch
  await P.evaluate(() => { me.level = 3; me.tUlt = 99; }); const u = await btn('ult');
  await tp('touchStart', [{ x: u.x, y: u.y, id: 3 }]); await P.waitForTimeout(60);
  ok(await P.evaluate(() => !touch.aim), 'ultimate unlocked: the button takes the touch'); await tp('touchEnd', []);
  // fixed aim stick: the ring stays at aimHome, the knob points toward the thumb
  const ah = await P.evaluate(() => aimHome());
  await tp('touchStart', [{ x: ah.x + 30, y: ah.y + 4, id: 4 }]); await tp('touchMove', [{ x: ah.x - 150, y: ah.y, id: 4 }]); await P.waitForTimeout(50);
  ok(await P.evaluate(h => { const s = touch.aim; return s && s.x0 === h.x && s.y0 === h.y && Math.abs(Math.abs(touch.aimA) - Math.PI) < 0.3; }, ah), 'aim stick is fixed: ring stays put, dragging left aims left');
  await tp('touchMove', [{ x: ah.x - 80, y: ah.y, id: 4 }]); await P.waitForTimeout(50);
  ok(await P.evaluate(h => touch.aim.x0 === h.x && Math.abs(Math.abs(touch.aimA) - Math.PI) < 0.3, ah), 'pulling back toward the centre still aims left (no drifting ring)');
  await tp('touchEnd', []); await P.waitForTimeout(50);
  // a touch on the right side far from the aim stick does nothing
  await tp('touchStart', [{ x: ah.x - 300, y: 60 + ah.y / 4, id: 6 }]); await P.waitForTimeout(50);
  ok(await P.evaluate(() => !touch.aim), 'a stray touch far from the aim stick does not attack'); await tp('touchEnd', []);
  // fixed move stick: wherever the left thumb lands, the ring is at moveHome and the hero walks toward the thumb
  const mh = await P.evaluate(() => moveHome()), x0 = await P.evaluate(() => me.x);
  await tp('touchStart', [{ x: mh.x + 60, y: mh.y, id: 5 }]); await P.waitForTimeout(400);
  ok(await P.evaluate(h => { const s = touch.move; return s && s.x0 === h.x && s.y0 === h.y; }, mh) && await P.evaluate(x => me.x > x + 20, x0), 'move stick is fixed: thumb right of the ring walks right');
  await tp('touchEnd', []);
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
