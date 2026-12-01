// In-game voice controls (co-op, website version): 🎙 microphone on/off and 🔊 hear teammates on/off, as touch buttons
// (under 📊) and desktop HUD boxes / N and H keys; TALK appears once the mic is on (push to talk) and really transmits;
// hearing off silences teammates and is remembered. Not shown in solo or on the claude.ai page.
// Run: sh build.sh <peerjs.min.js> && node tests/e2e/voicehud.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker();
  const H = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const opt = { build: 'duskbound.html', fake: 'fake-peer.js', contextOptions: { permissions: ['microphone'] } };
  const A = await H.player('Ann', opt), B = await H.player('Ben', { ...opt, device: 'iPhone 13 landscape', contextOptions: { permissions: ['microphone'], deviceScaleFactor: 1, locale: 'zh-TW' } });
  await H.hostAndJoin(A, B); await A.click('#start'); await B.waitForFunction(() => game.state === 'play' && me, null, { timeout: 15000 });
  await A.evaluate(() => { players.forEach(p => { p.hp = p.maxHp = 1e9; }); });
  await B.waitForFunction(() => Voice.calls.size === 1 && [...Voice.calls.values()].every(v => v.stream && v.gain), null, { timeout: 20000 }).catch(() => { });
  await B.evaluate(() => { touch.on = true; resize(); });
  const ids = P => P.evaluate(() => touchButtons().map(b => b.id));
  ok((await ids(B)).includes('mic') && (await ids(B)).includes('hear') && !(await ids(B)).includes('talk'), 'touch: 🎙 and 🔊 buttons in co-op; no TALK while the mic is off');
  ok(await B.evaluate(() => { const bs = touchButtons(); return bs.every((a, i) => bs.every((o, j) => i === j || Math.hypot(a.x - o.x, a.y - o.y) > a.r + o.r)); }), 'touch buttons do not overlap');
  const tap = async (P, id) => { const b = await P.evaluate(id => touchButtons().find(b => b.id === id), id); const cdp = await P.ctx.newCDPSession(P);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x, y: b.y, id: 7 }] }); return async () => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }; };
  let up = await tap(B, 'mic'); await up(); await B.waitForFunction(() => !!Voice.micStream, null, { timeout: 8000 }).catch(() => { });
  ok(await B.evaluate(() => !!Voice.micStream && Voice.mode === 'ptt' && touchButtons().some(b => b.id === 'talk')), 'tap 🎙: microphone on, TALK button appears (push to talk)');
  const peak = (P, pid, ms = 2200) => P.evaluate(async ([pid, ms]) => { let m = 0; const t0 = performance.now(); while (performance.now() - t0 < ms) { m = Math.max(m, Voice.level(pid)); await new Promise(r => setTimeout(r, 30)); } return m; }, [pid, ms]);
  ok(await peak(A, 2) < 0.005, 'not holding TALK: silent');
  up = await tap(B, 'talk'); const lv = await peak(A, 2); await up();
  ok(lv > 0.02, 'holding TALK: the host hears the guest (' + lv.toFixed(3) + ')');
  // host (desktop): H key mutes teammates, N turns the mic on; HUD boxes exist
  ok(await A.evaluate(() => !!hudMic && !!hudHear), 'desktop: microphone and hearing boxes on the HUD');
  await B.evaluate(() => Voice.setMode('open'));
  ok(await peak(A, 2) > 0.02, 'host hears the guest (open mic)');
  await A.keyboard.press('h'); ok(await A.evaluate(() => Voice.deaf && JSON.parse(localStorage.getItem('duskbound-voice')).deaf === true), 'H: teammates muted (remembered)');
  ok(await peak(A, 2) < 0.005, 'muted: silence');
  const box = await A.evaluate(() => hudHear); await A.mouse.click(box.x + box.w / 2, box.y + box.h / 2);
  ok(await A.evaluate(() => !Voice.deaf) && await peak(A, 2) > 0.02, 'clicking 🔊 turns hearing back on');
  await A.keyboard.press('n'); await A.waitForFunction(() => !!Voice.micStream, null, { timeout: 8000 }).catch(() => { });
  ok(await A.evaluate(() => !!Voice.micStream), 'N: host microphone on');
  up = await tap(B, 'mic'); await up(); await B.waitForTimeout(400);
  ok(await B.evaluate(() => !Voice.micStream && !touchButtons().some(b => b.id === 'talk')), 'tap 🎙 again: microphone off, TALK gone');
  // solo: no voice buttons
  const S = await H.player('Sol', { build: 'duskbound.html', real: true, device: 'iPhone 13 landscape', contextOptions: { deviceScaleFactor: 1 } });
  await S.tap('#solo'); await S.waitForTimeout(300);
  ok(!(await ids(S)).includes('mic') && !(await ids(S)).includes('hear'), 'solo: no voice buttons');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
