# Duskbound — notes for Claude

An original top-down action roguelike (canvas, plain JavaScript, no engine, no server) for phones and desktop,
solo or co-op for up to 4 players. English and Traditional Chinese. Full design notes: `DESIGN.md`.

## Where it runs

- **Main version:** GitHub Pages, https://tcf9796-svg.github.io/duskbound/ (served from the `gh-pages` branch).
  Co-op over PeerJS (WebRTC), voice chat, installable as a Home Screen app (`manifest.webmanifest`, `icons/`).
  `?a` opens the "Install app" screen (used by `duskbound-app-qr-card.png`).
- **claude.ai page:** https://claude.ai/artifact/Kyf6zZAZfJ5Ria7tmwfTUc, published from `dist/artifact.html`.
  Co-op over claude.ai's live `room` capability (WebRTC is blocked there), so no voice chat. Players on the
  two versions cannot play together.

## Files

`data.js` content · `i18n.js` translations (`T()` translates English strings at draw time, `L(en, zh)` for whole
sentences; game logic and network messages stay English) · `meta.js` tunables + profiles, rewards, difficulties
(pure functions, tested in Node) · `cloud.js` online profiles (Supabase; off when `CLOUD_CONFIG` is empty and on
the claude.ai page; setup in DESIGN.md, schema in `server/supabase.sql`) · `art.js` · `audio.js` · `voice.js` · `bosses.js` · `talents.js` chapter talent effects · `homeart.js` home-screen artwork (embedded JPEG) ·
`game.js` simulation, networking, UI ·
`index.html` loads them in that order with a `?v=N` cache-busting number.

## Build, test, publish

```sh
# PeerJS isn't fetchable from every sandbox; dist/duskbound.html contains a copy, extract it with:
awk '/^<script>$/{f=1;buf="";next} f&&/^<\/script>$/{f=0; if(buf ~ /chunkedMTU/){printf "%s",buf; exit}; next} f{buf=buf $0 "\n"}' dist/duskbound.html > /tmp/peerjs.min.js
sh build.sh /tmp/peerjs.min.js          # writes dist/duskbound.html and dist/artifact.html

node tests/meta.test.js                 # rules (odds, claims, unlocks, profiles)
node tests/talents.test.js             # chapter talents, all 30 effects (Node, tests/sim-harness.js; no browser)
node tests/talents-coop.test.js        # host + guest picking a talent
node tests/talents-soak.test.js        # every hero with all five talents, long run
node tests/e2e/progression.test.js      # Playwright; needs dist/ built
node tests/e2e/voice.test.js
node tests/e2e/peer.test.js
node tests/e2e/mic.test.js
node tests/e2e/fullscreen.test.js
node tests/e2e/heroes.test.js
node tests/e2e/auto.test.js
node tests/e2e/unseal.test.js
node tests/e2e/downed.test.js
node tests/e2e/touchmode.test.js
node tests/e2e/bosses.test.js
node tests/e2e/bosses-coop.test.js
node tests/e2e/stats.test.js
node tests/e2e/lang.test.js
node tests/e2e/fillers.test.js
node tests/e2e/pause-coop.test.js
node tests/e2e/touchlayout.test.js
node tests/e2e/meow.test.js
node tests/e2e/home.test.js
node tests/e2e/voicehud.test.js
node tests/e2e/weapons.test.js
node tests/e2e/damage.test.js
node tests/e2e/levels.test.js
node tests/e2e/camps.test.js
node tests/e2e/biomes.test.js
node tests/e2e/update.test.js          # auto-update of a cached index.html (no build needed)
```

When changing any `.js` file: bump `?v=N` on every script tag in `index.html`, rebuild `dist/`, run the tests.
Publish the website by pushing the same commit to `gh-pages` (`git push origin HEAD:gh-pages`); update the claude.ai
page by republishing `dist/artifact.html` to the URL above.

## Rules that were decided (keep them)

- Phones first: landscape layout, safe areas (notch), touch controls, iPhone Safari quirks (audio session switches
  to `play-and-record` only while the mic is on; menus are sticky so a swipe hides Safari's bars).
- Host is authoritative. Chapter reward rolls are OFF (decided 2026-11-23, `CHAPTER_REWARDS.roll = false` in
  `meta.js`): finishing a chapter grants a chapter talent pick instead. With rolls on: one roll per player per chapter
  (green 45 / blue 30 / purple 15 / yellow 7 / red 2 / orange 1 %, no "no reward"; orange added 2026-12-01). Claims stay keyed `run:chapter:profile` and
  are still recorded (the campaign clear after Chapter 5 rides on them), never rerolled; boss phases and summons never roll.
- Difficulty: Normal → Nightmare → Hell → Inferno; a five-chapter clear unlocks only the next; a party may only
  play a difficulty every member has unlocked.
- Profiles use a random installation id (no device id exists on the web); rejoin needs the host's per-session
  secret plus the same profile; no host migration.
- Chapter bosses (`bosses.js`, balance in `BOSSES`): Elderoot (original tree guardian, not Marvel's Groot), Poseidon,
  Gorath, Raivolt, Nezha, getting harder in that order. Telegraph every damaging attack (>= 0.4 s), keep safe gaps,
  apply difficulty and party scaling once and no chapter multiplier, keep every boss beatable solo with the starting
  heroes. Host runs the boss; guests apply pull/cage/slow locally. See DESIGN.md "Chapter bosses".
- Hidden boss Meow Meow (the user's tuxedo kitten, original art in `bosses.js`): hidden Chapter 6 "The Moonlit Den",
  reached only after Chapter 5 on Inferno ("Follow the pawprints" on the DAWN screen; host chooses). The hardest boss:
  9 lives (`hp` is per life; losing one is a telegraphed gap shockwave), 3 phases by lives left (`phaseAt`). Defeat ends
  the run with the PURR screen and counts `PROFILE.meow` once per run (`recordMeow`, merged by max).
- Chapter biomes follow the boss's element (decided 2026-12-03; `PAL` in `data.js`: `element` = `BOSSES[i].element`,
  `theme` drives `groundTheme` / `drawObs` / `drawAmbient` in `art.js`): 1 Forest (Thornwood: leafy trees, fireflies),
  2 Water (Drowned Mire: puddles, willows, rain), 3 Earth (Shifting Sands: cacti, mesas, dust), 4 Lightning (Storm Heights:
  slate, crystals, rain + lightning flashes), 5 Fire (Ember Court: lava cracks, charred trees, embers), 6 Moon (Moonlit
  Den: silver trees, moonflowers, sparkles). Visual only: obstacles keep the same collision.
- Six heroes: Bramble, Wick, Vesper (everyone has them) and the unlockable Rowan, Mira and Lumen, unlocked for good
  by a campaign clear (all five chapters): Nightmare → Rowan, Hell → Mira, Inferno → Lumen (`CLEAR_HEROES` in
  `meta.js`, decided 2026-11-23; also granted on load to profiles that cleared earlier). The `c:<id>` items in
  `REWARD_POOLS` only matter if chapter rolls are turned back on. Unlocks live in the profile (`PROFILE.characters`); the
  host only lets a guest play a hero their profile owns. Rowan and Lumen cast a second skill from the dash slot.
- The boss is unsealed early by standing in the altar ring for `UNSEAL_TIME` (5 s, `data.js`), not by pressing F;
  any living player counts, the host keeps the time, progress drains when the ring is empty.
- Network messages changed: `PEER_PREFIX` is `duskbound-v15-`. Bump it whenever messages change.
- Work happens on a branch, then a pull request into `main`. Pull before starting, so PC and phone sessions don't
  drift apart again.
- Online profiles merge, never overwrite (`mergeProfiles`); sign-in is email + password with no email
  confirmation (works in the Home Screen app; reset by emailed link); the profile id never changes mid-run; only the
  publishable key may appear in the game. Supabase project `ojsjccqugdnuhhmewtqy` (free plan, pauses after a week idle).
- Chapter talents: five per hero (`HERO_TALENTS`), kept for the run only (like boons). Decided 2026-11-23: after
  every chapter except the last, each player picks one of 3 random cards from their hero's talents not yet picked
  (`CHAPTER_TALENT = { policy: 'every', cards: 3 }`). See DESIGN.md.
- Touch layout: skill / dash / ultimate / use sit on an arc around the aim stick's home (`aimHome()`), never under its
  ring; an idle Use or a locked ultimate doesn't take a touch (it goes to the aim stick). Both sticks are FIXED (decided
  2026-11-29): rings stay at `moveHome()` / `aimHome()`, the knob points toward the thumb; the aim stick only takes
  touches within 2.8 × its radius of its centre.
- Home screen (首頁, `showHome`, decided 2026-12-01): the first screen — the user's artwork (`homeart.js`) on the left, a
  panel with guest play, Sign in / Create account tabs (Cloud email + password), password eye, Forgot password. Signed
  in: account + Play. claude.ai page: Play only. The main menu has a Home button; tests step past it in the harness.
- Menu look (decided 2026-12-01): hero select, lobby (room-code + players card, gold bar) and profile use the `scene` overlay (home artwork darkened behind),
  `sceneTop()` (DUSKBOUND logo = Home, language + full screen), gold-framed panels; hero cards show portrait + name only,
  details for the tapped hero in `#hdet`; profile is two columns of cards (online, difficulties, upgrades, chapter log |
  weapons, backup / restore).
- In-game voice (co-op on the website, decided 2026-12-01): a row under the health panel on touch (🎙 mic on/off, 🔊 hear
  teammates on/off = `Voice.deaf`, remembered; TALK appears there once the mic is on in push-to-talk); desktop HUD boxes
  after Stats plus N (mic) / H (hear) keys, V to talk. Also a Hear teammates switch in Voice & sound.
- Weapons (decided 2026-12-01): every hero, unlockables included, has one weapon per tier purple → yellow → red → orange
  (orange = new top rarity, after red; 24 weapons in `WEAPONS`). With chapter rolls off they come from BOSS DROPS
  (`WEAPON_DROP`, `rollWeaponDrop`): when the chapter ends each player may get the next tier for the hero they played,
  capped by difficulty (Normal purple, Nightmare yellow, Hell red, Inferno orange), chance by chapter (30–50 %, Chapter 6
  sure). It rides on the chapter claim (rarity + `w:` item: saved, merged, never rerolled); a higher tier auto-equips.
- The lobby has no Voice button (removed 2026-12-01); voice settings are in game (🎙 / 🔊 row, pause screen).
- Damage summary / chapter report (decided 2026-12-03): the end screen is one gold card table (`chapterReport()`): per
  player portrait, hero, level, slain, damage this chapter (share bar + % in co-op), this run, drop / talent pick; party
  total row in co-op; chapter talents as the card footer; host counts it (`dealt()`: hits without overkill, poison to whoever applied it), sends it in
  snapshots (`dmc` / `dmr`); `nextChapter` resets the chapter count.
- Permanent upgrades = profile level (decided 2026-12-03, `PROFILE_LEVEL` in `meta.js`): level 1–50 from experience
  (completed chapters, once per chapter claim: 100 × difficulty Normal 1 / Nightmare 1.5 / Hell 2.5 / Inferno 4, Chapter 6
  ×3; level L→L+1 costs 60 + 10(L−1), 14,700 to 50). Level N = N points, spent on the Profile screen (+ per attribute,
  `UPGRADES[k].per` each, at most `max` points; Reset is free). `prof.pts` is the truth, `prof.upgrades` the derived
  amounts (loadouts unchanged). Older profiles: upgrade amounts became points, past clears became experience. Merge:
  experience replays with rewards (higher kept), points take the higher per attribute, then `fitPoints`.
- Enemy camps (decided 2026-12-03, `CAMP` in `game.js`): each camp is a breakable `campfire` enemy (no attacks, never moves,
  skipped by auto attack and touch lock-on, no guards waiting). Breaking it spawns 8 + 2 × chapter monsters around it
  (one elite, all charging) and drops gold / XP / maybe a heart; the camp POI shows ashes.
- Co-op pause: any player pauses the whole party (P / Esc / II) and anyone resumes; the host stops simulating and
  sends who paused (`pz` in snapshots); guests freeze. Solo pause is unchanged.
- Every user-facing string needs a Traditional Chinese version.
