// Filler boons: once a hero's boons are fully upgraded, level-ups and the Peddler offer +5 max health / heal 50 /
// a 30 shield (lasts until broken) instead of nothing; with fewer than three boons left they fill the empty cards.
// Works for a co-op guest too (the host rolls and applies the pick). Run: sh build.sh <peerjs.min.js> && node tests/e2e/fillers.test.js
const { launch, checker } = require('./harness');
(async () => {
  const ok = checker(), H = await launch();
  const A = await H.player('Ann', { build: 'duskbound.html', real: true, contextOptions: { locale: 'zh-TW' } });
  await A.click('#solo'); await A.waitForTimeout(400);
  await A.evaluate(() => { enemies.forEach(e => e.dead = true); me.iT = 1e9; });
  const maxAll = (P, keep) => P.evaluate(keep => { for (const t of TALENTS) if (!t.filler && (!t.hero || t.hero === me.hero) && t.id !== keep) me.talents[t.id] = t.max; }, keep);
  const roll = P => P.evaluate(() => { me.choice = null; me.pending = 1; rollChoice(me); return me.choice.map(t => t.id); });
  await maxAll(A, 'keen'); await A.evaluate(() => { me.talents.keen = 4; });
  let ids = await roll(A); ok(ids.length === 3 && ids[0] === 'keen' && ids.slice(1).join() === 'vigor,mend', 'one boon left: it plus two filler cards (' + ids + ')');
  await A.evaluate(() => { me.talents.keen = 5; });
  ids = await roll(A); ok(ids.join() === 'vigor,mend,ward', 'all boons maxed: +5 max health / heal 50 / shield 30 (' + ids + ')');
  ok(await A.evaluate(() => TALENTS.filter(t => t.filler).every(t => T(t.name) !== t.name && T(t.desc) !== t.desc)), 'cards have Chinese text');
  await A.waitForTimeout(200); await A.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => { });
  const r = await A.evaluate(() => { const o = {}; me.hp = 50; const m0 = me.maxHp; chooseTalent(0); o.vigor = [me.maxHp - m0, me.hp];
    me.pending = 1; rollChoice(me); me.hp = 20; chooseTalent(1); o.mend = me.hp;
    me.pending = 1; rollChoice(me); me.barrier = 0; chooseTalent(2); o.ward = me.barrier; me.iT = 0; hurtPlayer(me, 10); o.after = [me.barrier, me.hp]; return o; });
  ok(r.vigor[0] === 5 && r.vigor[1] === 55, '+5 max health (and the 5 is filled) ' + JSON.stringify(r.vigor));
  ok(r.mend === 70, 'heal 50 ' + r.mend);
  ok(r.ward === 30 && r.after[0] === 20 && r.after[1] === 70, '30 shield soaks a hit before health ' + JSON.stringify(r.after));
  await A.evaluate(() => { me.shieldT = 0; }); await A.waitForTimeout(3000);
  ok(await A.evaluate(() => me.barrier === 20), 'the shield does not wear off with time');
  // Peddler, everything maxed: a card, not wasted gold
  ok(await A.evaluate(() => { me.pending = 0; me.choice = null; const o = { kind: 'merchant', x: me.x, y: me.y, r: 30, uses: 0 }; world.pois.push(o); me.gold = 999; interact(me); rollChoice(me); return !!me.choice && me.choice.every(t => t.filler); }), 'the Peddler sells filler cards once boons are maxed');
  // co-op guest
  const G = await H.player('Gus'), Ho = await H.player('Hal');
  await H.hostAndJoin(Ho, G); await Ho.click('#start'); await G.waitForFunction(() => game.state === 'play' && me, null, { timeout: 15000 });
  await Ho.evaluate(() => { const g = players.find(p => p.remote); g.iT = 1e9; for (const t of TALENTS) if (!t.filler && (!t.hero || t.hero === g.hero)) g.talents[t.id] = t.max; g.pending = 1; g.choice = null; rollChoice(g); g.hp = 10; });
  await G.waitForFunction(() => me.choice && me.choice.length === 3, null, { timeout: 5000 }).catch(() => { });
  ok(await G.evaluate(() => me.choice && me.choice.map(t => t.id).join() === 'vigor,mend,ward'), 'co-op guest gets the filler cards');
  await G.evaluate(() => chooseTalent(1)); await G.waitForTimeout(600);
  ok(await Ho.evaluate(() => players.find(p => p.remote).hp >= 60), 'guest picks Heal 50 and the host applies it');
  const errs = H.pages.flatMap(p => p.errors || []); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await H.close(); process.exit(ok.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
