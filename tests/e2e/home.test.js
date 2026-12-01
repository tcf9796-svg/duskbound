// Home screen (首頁): shown first; guest play opens the main menu; Home button comes back; tabs, password eye,
// validation; sign in / create account go through Cloud and then to the menu; signed in shows the account and Play;
// the claude.ai build (no online profiles) shows Play only; English and Chinese.
// Run: sh build.sh <peerjs.min.js> && node tests/e2e/home.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch();
  const A = await H.player('Ann', { build: 'duskbound.html', real: true, home: true, name: false, contextOptions: { locale: 'zh-TW' } });
  ok(await A.evaluate(() => !!$('hguest') && !$('solo') && /訪客快速遊玩/.test($('hguest').textContent) && !!$('htin') && !!$('htup') && !!$('hem') && !!$('hpw')), 'home first: guest play, sign in / create account tabs, email, password (Chinese)');
  ok(await A.evaluate(() => getComputedStyle(document.querySelector('.homeart')).backgroundImage.startsWith('url("data:image/jpeg')), 'artwork shown');
  await A.click('#heye'); ok(await A.evaluate(() => $('hpw').type === 'text'), 'eye shows the password'); await A.click('#heye');
  await A.click('#hgo'); ok(await A.evaluate(() => /請輸入電子郵件地址/.test($('hmsg').textContent)), 'empty email: asks for it');
  await A.fill('#hem', 'cat@example.com'); await A.fill('#hpw', '123'); await A.click('#hgo');
  ok(await A.evaluate(() => /至少需要 6 個字元/.test($('hmsg').textContent)), 'short password: says 6 characters');
  await A.click('#htup'); ok(await A.evaluate(() => $('htup').classList.contains('on') && /建立帳號/.test($('hgo').textContent) && $('hem').value === 'cat@example.com'), 'Create account tab keeps the email');
  await A.click('#lang'); ok(await A.evaluate(() => LANG === 'en' && /Play as guest/.test($('hguest').textContent) && /Create account/.test($('hgo').textContent)), 'language switch on the home screen');
  // create account (Cloud stubbed: no network in tests)
  await A.evaluate(() => { window.__calls = []; Cloud.signUp = async (e, p) => { __calls.push(['up', e, p]); Cloud.session = { uid: 'u1', email: e, access: 'a', refresh: 'r', exp: Date.now() + 1e6 }; }; cloudSync = async () => { __calls.push(['sync']); }; });
  await A.fill('#hpw', 'meowmeow'); await A.click('#hgo'); await A.waitForTimeout(200);
  ok(await A.evaluate(() => JSON.stringify(__calls) === '[["up","cat@example.com","meowmeow"],["sync"]]' && !!$('solo')), 'create account: signs up, syncs, opens the main menu');
  await A.click('#homeb'); await A.waitForTimeout(100);
  ok(await A.evaluate(() => /cat@example.com/.test(overlay.textContent) && /^✦ Play ✦$/.test($('hguest').textContent) && !$('hem')), 'Home button: signed in shows the account and Play');
  await A.click('#hout'); ok(await A.evaluate(() => !Cloud.signedIn() && !!$('hem')), 'sign out from home');
  // sign in failing, then guest play
  await A.evaluate(() => { Cloud.signIn = async () => { throw new Error('Invalid login credentials'); }; });
  await A.click('#htin'); await A.fill('#hem', 'cat@example.com'); await A.fill('#hpw', 'wrongpass'); await A.press('#hpw', 'Enter'); await A.waitForTimeout(150);
  ok(await A.evaluate(() => /Wrong email or password/.test($('hmsg').textContent) && !$('solo')), 'wrong password: message, stays on home');
  await A.click('#hguest'); ok(await A.evaluate(() => !!$('solo') && game.state === 'menu'), 'guest play opens the main menu');
  await A.click('#solo'); await A.waitForTimeout(300); ok(await A.evaluate(() => game.state === 'play'), 'and a solo game starts from there');
  // restyled menu and profile (優化介面)
  await A.evaluate(() => showMenu()); await A.waitForTimeout(100);
  ok(await A.evaluate(() => !!document.querySelector('#overlay.scene .ttl') && !!document.querySelector('.bar #nm') && !!document.querySelector('.bar #diffsel') && document.querySelectorAll('.card.hc').length === 6), 'menu: title, hero cards, one bar with name / difficulty / buttons');
  await A.click('.card.hc[data-hero="rowan"]'); ok(await A.evaluate(() => net.hero !== 'rowan' && /🔒/.test($('hdet').textContent)), 'tapping a locked hero explains how to unlock it');
  await A.click('.card.hc[data-hero="wick"]'); ok(await A.evaluate(() => net.hero === 'wick' && document.querySelector('.card.hc.sel').dataset.hero === 'wick' && /Lantern Witch|Lantern/.test($('hdet').textContent)), 'tapping a hero selects it and shows its kit');
  await A.click('#profb'); ok(await A.evaluate(() => !!document.querySelector('.pgrid') && document.querySelectorAll('.pgrid .tile').length === DIFFICULTIES.length + Object.keys(UPGRADES).length && document.querySelectorAll('.wrow').length === 6 && !!$('pexp') && !!$('pimp')), 'profile: difficulty and upgrade tiles, weapon rows, backup / restore');
  await A.click('#pback'); ok(await A.evaluate(() => !!$('solo')), 'Back returns to the menu');
  await A.click('#homeb'); ok(await A.evaluate(() => !!$('hguest')), 'the DUSKBOUND logo goes to the home screen');
  await A.click('#hguest');
  // claude.ai build: no accounts
  const B = await H.player('Bo', { home: true, name: false });
  ok(await B.evaluate(() => !!$('hguest') && /Play/.test($('hguest').textContent) && !$('hem') && !$('htin')), 'claude.ai page: Play only (no online profiles there)');
  await B.click('#hguest'); ok(await B.evaluate(() => !!$('solo')), 'Play opens the menu');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
