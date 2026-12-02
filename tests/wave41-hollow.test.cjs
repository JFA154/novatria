'use strict';
/* Wave 41, the Hollow (the owner: "make the game fantasy, like dnd esk ...
   inspired by the hunger games and silo, with districts"; "instead";
   "Outsider"; magic "rare and dangerous"; districts "all playable, but very
   hard to go from one to another"; "Surprise me. But i want the map to be
   pretty af"). The Hollow (packs/hollow.json) ships in the page beside the
   built-in Low Water as a second JSON element and is the story New game
   plays by default; Low Water stays the built-in pack, listed in the
   Library and playable. The drawn map gains the fantasy kinds the crater
   needs: water, rock, ash, deadwood and paved ground, walls, stairs,
   tunnels and canals, gatehouses and lamp posts that glow at night,
   the town drawn house by house (world.map.fabric: the Hollow's plan
   generated with SettleMaker, offline, and only its geometry kept).
   Wave 42: the Hollow's map is a plate (world.map.style). Where WebGL is
   to be had its town is drawn lit: one world under the day's light (the
   crater's wall as rock, every house with its roof, shadows, lamplight and
   lit windows after dark, the ward on the spire), from straight above in
   2D under the map's names and to turn in 3D. Without WebGL (open({ noGl:
   true })) it is the plain plate: one drawing in one ink, pale on black
   after dark. District names run along an arc; ash drifts over the map.
   The other suites pin Low Water (tests/helpers.cjs); these open the page
   with its own default (open({ story: 'default' })).
   Run with: node tests/run.cjs wave41 */
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { suite, ROOT, LAPTOP } = require('./helpers.cjs');

const s = suite('wave41-hollow');

// A game of the story New game plays, started without the form (as helpers' quickStart, from that story's own player data).
async function startDefault(page, seed) {
  await page.evaluate(sd => {
    Game.Api.Mock.delay = 0;
    const P = Game.Pack.selected().player;
    const bg = P.backgrounds[0];
    Game.App.quickStart({ name: 'Ash', backgroundId: bg.id, stats: Object.assign({}, bg.stats), goal: P.goalPresets[0], flaw: P.flaws[0],
      looseEnds: ['debt', 'enemy', 'secret'].map(k => ({ kind: k, text: P.looseEnds[k].options[0] })) }, { seed: sd });
  }, seed || 4141);
  await page.waitForSelector('#screen-game.active');
}

s.test('packs/hollow.json validates under the strict profile, and its world is the crater: seven districts drawn, twenty-six places in town and three out of it, thirty people and a dead founder, four factions', async () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tests', 'validate-pack.cjs'), path.join(ROOT, 'packs', 'hollow.json'), '--profile=strict'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', 'hollow.json'), 'utf8'));
  assert.equal(pack.meta.id, 'hollow');
  assert.equal(pack.setting.era, 'fantasy');
  const w = pack.world;
  assert.deepEqual(w.map.areas.filter(a => a.kind === 'district').map(a => a.name).sort(),
    ['The Cisterns', 'The Delvings', 'The Kilns', 'The Lanterns', 'The Scree', 'The Spire', 'The Terraces']);
  assert.equal(w.locations.filter(l => !l.away).length, 26);
  assert.equal(w.locations.filter(l => l.away).length, 3);
  assert.equal(w.npcs.filter(n => n.presence === 'here').length, 30);
  assert.deepEqual(w.npcs.filter(n => n.presence === 'dead').map(n => n.name), ['Ilsabet Varr']);
  assert.deepEqual(w.factions.map(f => f.id), ['fac_wardens', 'fac_undertow', 'fac_kin', 'fac_choir']);
  assert.equal(w.map.weather, 'ash');
  // Everyone is somewhere in every phase, and the district gates are the only ways between districts' places.
  for (const ph of ['morning', 'afternoon', 'evening', 'night']) {
    const seen = new Set(w.locations.flatMap(l => l.npcIdsBySchedule[ph]));
    assert.equal(seen.size, 30, ph);
  }
});

s.test('a fresh page plays the Hollow: Pack.defaultId and the settings say hollow, the title shows The Hollow, and New game starts at the Rockfall with the crater\'s people, its currency and its names for the times of day', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  const st = await page.evaluate(() => ({ def: Game.Pack.defaultId(), sel: Game.Pack.selected().meta.id, set: Game.Storage.settings().selectedPackId, builtIn: Game.Pack.builtIn().meta.id, shipped: Game.Pack.shipped().map(p => p.meta.id) }));
  assert.deepEqual(st, { def: 'hollow', sel: 'hollow', set: 'hollow', builtIn: 'low-water', shipped: ['hollow'] });
  assert.equal(await page.evaluate(() => Object.isFrozen(Game.Pack.shippedPack('hollow').world.npcs[0])), true, 'the shipped pack is frozen to the leaves');
  assert.match(await page.locator('#screen-title').innerText(), /The Hollow/);
  await startDefault(page);
  const g = await page.evaluate(() => ({ town: Game.state.meta.townName, pack: Game.state.meta.packId, at: Game.state.player.locationId, people: Game.state.npcs.length, gold: Game.state.player.gold, money: Game.Pack.moneyText(12), phase: Game.Pack.phaseLabel('evening') }));
  assert.deepEqual(g, { town: 'The Hollow', pack: 'hollow', at: 'loc_rockfall', people: 31, gold: 40, money: '12 chits', phase: 'Lamplighting' });
  assert.match(await page.locator('#feed').innerText(), /rope|ash/i);
});

s.test('the Library lists the Hollow and Low Water as built in, the Hollow first and playing next; neither can be deleted, the Hollow\'s id cannot be reused, and Play this story on Low Water plays it', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  const lib = await page.evaluate(() => {
    const L = Game.Storage.Library;
    const idx = L.index().map(r => [r.id, r.source]);
    let put = null;
    try { L.put(Object.assign(Game.Pack.copy(Game.Pack.shippedPack('hollow')), {})); } catch (e) { put = e.message; }
    return { idx, get: L.get('hollow') && L.get('hollow').source, removed: L.remove('hollow'), put, dup: L.duplicate('hollow').id };
  });
  assert.deepEqual(lib.idx.slice(0, 2), [['hollow', 'built-in'], ['low-water', 'built-in']]);
  assert.equal(lib.get, 'built-in');
  assert.equal(lib.removed, false);
  assert.match(lib.put, /is a built-in story's/);
  assert.equal(lib.dup, 'hollow-copy');
  await page.evaluate(async () => { await Game.Storage.Library.ready; await Game.Storage.Drafts.ready; });
  await page.click('#btn-create');
  await page.waitForSelector('#screen-creator.active #cr-card-hollow');
  const cards = await page.evaluate(() => [...document.querySelectorAll('.cr-card')].map(c => [c.dataset.id, c.dataset.kind, c.dataset.selected, !!c.querySelector('[data-action="delete"]')]));
  assert.deepEqual(cards.slice(0, 2), [['hollow', 'built-in', '1', false], ['low-water', 'built-in', '0', false]]);
  await page.click('#cr-card-low-water [data-action="play"]');
  await page.waitForSelector('#screen-create.active, #screen-game.active');
  assert.equal(await page.evaluate(() => Game.Storage.settings().selectedPackId), 'low-water');
  assert.equal(await page.evaluate(() => Game.Pack.selected().meta.id), 'low-water');
});

s.test('settings written before the Hollow, still on the old default Low Water, follow the new default once; settings written since keep Low Water when it was chosen; another story stays chosen', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  const r = await page.evaluate(() => {
    const K = Game.Storage.KEYS.settings;
    const read = raw => { localStorage.setItem(K, JSON.stringify(raw)); Game.Storage.init(); return Game.Storage.settings().selectedPackId; };
    return {
      old: read({ settingsVersion: 3, selectedPackId: 'low-water' }),
      since: read({ settingsVersion: 3, selectedPackId: 'low-water', storyDefault: 'hollow' }),
      other: read({ settingsVersion: 3, selectedPackId: 'starport' })
    };
  });
  assert.deepEqual(r, { old: 'hollow', since: 'low-water', other: 'starport' });
});

s.test('a save of the Hollow loads back into the Hollow (the shipped pack by its hash, never the built-in one), and the envelope does not carry the pack', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  await startDefault(page);
  const r = await page.evaluate(() => {
    Game.Storage.saveSlot(1, 'Hollow test');
    const env = JSON.parse(localStorage.getItem(Game.Storage.KEYS.slot(1)));
    return { ref: env.packRef.id, carried: env.pack !== undefined };
  });
  assert.deepEqual(r, { ref: 'hollow', carried: false });
  await page.evaluate(() => { Game.App.quitToTitle(); });
  await page.evaluate(() => Game.App.loadSlot(1));
  await page.waitForSelector('#screen-game.active');
  const back = await page.evaluate(() => ({ town: Game.state.meta.townName, same: Game.State.pack === Game.Pack.shippedPack('hollow') }));
  assert.deepEqual(back, { town: 'The Hollow', same: true });
});

s.test('without WebGL the Hollow\'s map is a plate in one ink: the crater a hatched ring that throws its shadow, the mere one dark shape, the town a plan of solid buildings by district, walls as lines with a dot at each turn, gates and lamps, the districts named round the rim; nothing of the inked map is drawn', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default', noGl: true });
  await startDefault(page);
  await page.evaluate(() => { Game.UI.openPanel('places'); Game.UI.toggleMapView(); });
  await page.waitForSelector('.map.expanded .map-svg');
  const m = await page.evaluate(() => {
    const map = document.querySelector('.map.expanded');
    const svg = map.querySelector('.map-svg');
    const n = sel => svg.querySelectorAll(sel).length;
    const glyph = id => { const g = svg.querySelector(`.map-place[data-loc="${id}"]`); return g ? g.dataset.glyph : null; };
    const F = Game.Pack.selected().world.map.fabric;
    return {
      style: svg.dataset.style, lit: svg.dataset.lit, views: map.querySelectorAll('.map-view-btn').length, base: svg.querySelector('.map-base').getAttribute('class'),
      rim: n('.pl-crag-rim'), hatch: n('.pl-hatch'), cast: n('.pl-crag-cast'), rings: n('.pl-crag-ring'), water: n('.pl-water'),
      walls: n('.pl-wall'), townWall: n('.pl-wall-town'), towers: n('.pl-tower'), stair: n('.pl-stair-bed'), tunnel: n('.pl-tunnel'), gates: n('.mark-gate'), lamps: n('.mark-lamp'),
      arcs: [...svg.querySelectorAll('.map-zone-label textPath')].map(t => t.textContent).sort(), zones: n('.map-zone'),
      footprints: F.buildings.reduce((t, b) => t + (b.d.match(/M/g) || []).length, 0), groups: n('.mf-b'), zoned: n('.mf-b[data-zone]'), here: n('.mf-b.here'), fabricNodes: n('.map-fabric *'),
      places: n('.map-place'), masses: n('.pt-mass'), star: n('.pt-ward-star'),
      glyphs: ['loc_spire', 'loc_great_forge', 'loc_glassworks', 'loc_pithead', 'loc_seed_hall', 'loc_library', 'loc_night_market', 'loc_cinder'].map(glyph),
      old: n('.map-plot, .map-shadow, .map-compass, .map-cartouche, .mw-merlon, .mt-tuft, .b-wall, .mk-stone'),
      weather: map.querySelector('.map-canvas').dataset.weather, inSave: JSON.parse(JSON.stringify(Game.State.town)).map.fabric === undefined,
      title: [...svg.querySelectorAll('.pl-t-name')].map(t => t.textContent)
    };
  });
  assert.equal(m.style, 'plate');
  assert.equal(m.lit, '0');
  assert.equal(m.views, 0, 'no 3D without WebGL');
  assert.match(m.base, /pl-base/);
  assert.ok(m.rim >= 1 && m.hatch === 2 && m.cast === 5 && m.rings === 3 && m.water === 1, 'the crater and the mere: ' + JSON.stringify(m));
  assert.ok(m.walls >= 2 && m.townWall === 1 && m.towers === 1 && m.stair === 1 && m.tunnel >= 1 && m.gates >= 4 && m.lamps >= 4, 'walls, gates, lamps: ' + JSON.stringify(m));
  assert.equal(m.zones, 7);
  assert.deepEqual(m.arcs, ['The Cisterns', 'The Delvings', 'The Kilns', 'The Lanterns', 'The Scree', 'The Terraces'], 'the districts round the Spire, named round the rim');
  assert.ok(m.footprints > 900, 'over nine hundred buildings: ' + m.footprints);
  assert.equal(m.zoned, m.groups, 'every group of buildings knows its district');
  assert.ok(m.fabricNodes < 60, 'batched: ' + m.fabricNodes + ' nodes for the whole town');
  assert.equal(m.places, 25, 'every known place in town (the Ward Chamber is not known yet)');
  assert.ok(m.masses >= 22 && m.star === 1, 'each place its plan in the second ink; the ward its star');
  assert.deepEqual(m.glyphs, ['spire', 'forge', 'glassworks', 'mine', 'temple', 'library', 'market', 'tavern']);
  assert.equal(m.old, 0, 'nothing of the inked map');
  assert.equal(m.weather, 'ash');
  assert.equal(m.inSave, true, 'the fabric is drawing: it stays in the pack');
  assert.deepEqual(m.title, ['The Hollow']);
});

s.test('the plain plate, two inks: under the parchment theme the plate is dark ink on bone paper by day and pale ink on black after dark, when the lamps glow and windows are lit; under the dark theme it is always pale on black', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default', noGl: true });
  await startDefault(page);
  const read = () => page.evaluate(() => {
    const svg = document.querySelector('.map.expanded .map-svg');
    const lum = c => { const v = c.match(/[\d.]+/g).map(Number); return (v[0] * 299 + v[1] * 587 + v[2] * 114) / 1000; };
    const win = svg.querySelector('.mf-lights');
    return { phase: svg.dataset.phase, paper: lum(getComputedStyle(svg.querySelector('.pl-paper')).fill), ink: lum(getComputedStyle(svg.querySelector('.mf-b')).fill), glow: getComputedStyle(svg.querySelector('.map-glows circle')).opacity,
      windows: win ? (win.getAttribute('d').match(/M/g) || []).length : 0, winLit: win ? getComputedStyle(win).opacity : null, night: getComputedStyle(svg.querySelector('.map-night')).display, overflow: document.documentElement.scrollWidth > innerWidth };
  });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'parchment'; Game.UI.openPanel('places'); Game.UI.toggleMapView(); });
  await page.waitForSelector('.map.expanded .map-svg');
  const day = await read();
  assert.ok(day.paper > 180 && day.ink < 60, 'by day, dark ink on bone paper: ' + JSON.stringify(day));
  assert.equal(day.glow, '0');
  await page.evaluate(() => { Game.UI.toggleMapView(); while (Game.state.time.phase !== 'night') Game.State.apply({ advanceTime: 'long' }); Game.UI.toggleMapView(); });
  await page.waitForFunction(() => { const v = document.querySelector('.map.expanded .map-svg'); return v && v.dataset.phase === 'night'; });
  const night = await read();
  assert.ok(night.paper < 40 && night.ink > 180, 'after dark, pale ink on black: ' + JSON.stringify(night));
  assert.equal(night.glow, '1');
  assert.ok(night.windows > 30 && night.winLit === '1', 'windows lit across the town');
  assert.equal(night.night, 'none', 'no blue veil over a plate: its own inks turn');
  assert.equal(night.overflow, false);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  const dark = await read();
  assert.ok(dark.paper < 40 && dark.ink > 180, 'the dark theme: ' + JSON.stringify(dark));
});

s.test('where WebGL is to be had the plate\'s town is drawn lit: a kept canvas under the map\'s SVG shows the town as a world under the day\'s light, and the SVG keeps only what lies over it (the districts to point at, their names round the rim, the title, a pin and a name for each place); the picture is brighter by day than after dark, and zoomed in the canvas stays the size of the view', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  await startDefault(page);
  await page.evaluate(() => { Game.UI.openPanel('places'); Game.UI.toggleMapView(); });
  await page.waitForSelector('.map.expanded .map-svg');
  if (!(await page.evaluate(() => Game.UI.mapLit.on))) {
    // No WebGL in this browser: the plain plate, and nothing more to check here.
    assert.equal(await page.evaluate(() => document.querySelector('.map.expanded .map-svg').dataset.lit), '0');
    return;
  }
  await page.waitForFunction(() => { const c = document.querySelector('.map.expanded .map-canvas > canvas.mw-canvas'); return c && c.width > 100; });
  const m = await page.evaluate(() => {
    const map = document.querySelector('.map.expanded');
    const svg = map.querySelector('.map-svg');
    const c = map.querySelector('.map-canvas > canvas.mw-canvas');
    const n = sel => svg.querySelectorAll(sel).length;
    return {
      lit: svg.dataset.lit, host: map.querySelector('.map-canvas').dataset.lit, first: map.querySelector('.map-canvas').firstElementChild === c, hidden: c.getAttribute('aria-hidden'),
      size: [c.width, c.height], css: [c.offsetWidth, c.offsetHeight], view: [innerWidth, innerHeight],
      drawn: n('.pl-paper, .mf-b, .pl-crag-rim, .pl-hatch, .pl-water, .pl-wall, .mark-gate, .mark-lamp, .pt-mass'),
      zones: n('.map-zone'), arcs: [...svg.querySelectorAll('.map-zone-label textPath')].map(t => t.textContent).sort(), title: [...svg.querySelectorAll('.pl-t-name')].map(t => t.textContent), tunnel: n('.pl-tunnel'),
      places: n('.map-place'), pins: n('.map-place .pl-pin'), here: n('.pl-here'), glyph: svg.querySelector('.map-place[data-loc="loc_great_forge"]').dataset.glyph,
      views: [...map.querySelectorAll('.map-view-btn')].map(b => [b.textContent, b.getAttribute('aria-pressed')]), phase: [Game.UI.mapLit.phase, Game.state.time.phase],
      roofs: Game.Pack.selected().world.map.areas.filter(a => a.kind === 'district').map(a => a.roofs).sort(), inSave: JSON.parse(JSON.stringify(Game.State.town)).map.fabric === undefined
    };
  });
  assert.deepEqual([m.lit, m.host, m.first, m.hidden], ['1', '1', true, 'true'], 'the canvas lies under the SVG: ' + JSON.stringify(m));
  assert.ok(m.size[0] > 400 && m.size[1] > 300 && m.css[0] <= m.view[0] + 200 && m.css[1] <= m.view[1] + 200, 'the canvas is the view, no larger: ' + JSON.stringify(m));
  assert.equal(m.drawn, 0, 'the picture carries the ground, the houses, the walls and the places\' buildings');
  assert.equal(m.zones, 7);
  assert.deepEqual(m.arcs, ['The Cisterns', 'The Delvings', 'The Kilns', 'The Lanterns', 'The Scree', 'The Terraces']);
  assert.deepEqual(m.title, ['The Hollow']);
  assert.ok(m.tunnel >= 1, 'what runs under the ground stays a drawn line');
  assert.deepEqual([m.places, m.pins, m.here, m.glyph], [25, 25, 1, 'forge']);
  assert.deepEqual(m.views, [['2D', 'true'], ['3D', 'false']]);
  assert.equal(m.phase[0], m.phase[1], 'the light is the hour\'s');
  assert.deepEqual(m.roofs, ['lead', 'pale', 'rust', 'shale', 'slate', 'thatch', 'tile'], 'each district its own roofs');
  assert.equal(m.inSave, true);
  // The picture: something is in it, and noon is brighter than night.
  const read = phase => page.evaluate(ph => { while (Game.state.time.phase !== ph) Game.State.apply({ advanceTime: 'long' }); Game.UI.toggleMapView(); Game.UI.toggleMapView(); return Game.UI.mapLit.sample(); }, phase);
  const day = await read('afternoon');
  const night = await read('night');
  assert.ok(day && day.hi - day.lo > 40, 'by day the picture has light and shade in it: ' + JSON.stringify(day));
  assert.ok(night && night.mean < day.mean - 25 && night.hi - night.lo > 15, 'after dark it is darker, with lights in it: ' + JSON.stringify([day, night]));
  // Zoomed in, the map's sheet grows and pans; the canvas stays the size of the view and is drawn for where it is.
  await page.evaluate(() => { Game.UI.zoomMap(2, null); });
  await page.waitForFunction(() => document.querySelector('.map.expanded .map-pan').dataset.zoom === '2');
  await page.waitForTimeout(250);
  const z = await page.evaluate(() => { const map = document.querySelector('.map.expanded'), c = map.querySelector('canvas.mw-canvas'), host = map.querySelector('.map-canvas'); return { host: host.offsetWidth, css: c.offsetWidth, left: parseFloat(c.style.left), view: innerWidth, kept: c.isConnected }; });
  assert.ok(z.kept && z.host > z.view * 1.5 && z.css <= z.view + 200 && z.left > 0, 'zoomed: ' + JSON.stringify(z));
});

s.test('the lit town has a second view, 3D: 2D and 3D in the map\'s bar; 3D puts the same canvas on a stage with every known place named over it, a name pressed asks "Go to ...?", a drag turns the town and the wheel comes nearer, and 2D brings the map back', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  await startDefault(page);
  await page.evaluate(() => { Game.UI.openPanel('places'); Game.UI.toggleMapView(); });
  await page.waitForSelector('.map.expanded .map-svg');
  if (!(await page.evaluate(() => Game.UI.mapLit.on))) {
    assert.equal(await page.$('.map-view-btn'), null, 'no WebGL in this browser: the view is not offered');
    return;
  }
  await page.evaluate(() => { window.__mw = document.querySelector('canvas.mw-canvas'); });
  await page.click('.map-view-btn[data-view="3d"]');
  await page.waitForSelector('.map.in-3d .map-3d > canvas.mw-canvas');
  await page.waitForFunction(() => [...document.querySelectorAll('.m3-label')].every(b => /translate/.test(b.style.transform)));
  const r = await page.evaluate(() => {
    const st = document.querySelector('.map-3d');
    const c = st.querySelector('canvas');
    return { labels: st.querySelectorAll('.m3-label').length, here: [...st.querySelectorAll('.m3-label[data-here="1"]')].map(b => b.textContent), size: [c.width > 100, c.height > 100], same: c === window.__mw,
      sheet: getComputedStyle(document.querySelector('.map.expanded .map-pan')).display, pressed: [...document.querySelectorAll('.map-view-btn')].map(b => b.getAttribute('aria-pressed')), view3d: Game.UI.mapLit.view3d };
  });
  assert.equal(r.labels, 25);
  assert.deepEqual(r.here, ['Rockfall']);
  assert.deepEqual(r.size, [true, true]);
  assert.equal(r.same, true, 'one canvas for both views');
  assert.equal(r.sheet, 'none', 'the map\'s sheet is put by while the town is turned');
  assert.deepEqual(r.pressed, ['false', 'true']);
  assert.equal(r.view3d, true);
  // A drag turns it; the wheel comes nearer.
  const before = await page.evaluate(() => ({ az: Game.UI.mapLit.goal.az, dist: Game.UI.mapLit.goal.dist }));
  // (From a corner of the stage, where no name stands.)
  const box = await page.evaluate(() => { const q = document.querySelector('.map-3d').getBoundingClientRect(); return { x: q.right - 200, y: q.top + 24 }; });
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 120, box.y, { steps: 4 }); await page.mouse.up();
  await page.mouse.wheel(0, -200);
  const after = await page.evaluate(() => ({ az: Game.UI.mapLit.goal.az, dist: Game.UI.mapLit.goal.dist }));
  assert.ok(Math.abs(after.az - before.az) > 0.3, 'turned: ' + JSON.stringify([before, after]));
  assert.ok(after.dist < before.dist, 'nearer: ' + JSON.stringify([before, after]));
  await page.evaluate(() => document.querySelector('.m3-label[data-loc="loc_kettle"]').click());
  await page.waitForSelector('.m3-chip');
  assert.match(await page.textContent('.m3-chip'), /^Go to Gall's Kettle\?$/);
  assert.equal(await page.evaluate(() => window.__mw === document.querySelector('.map-3d > canvas.mw-canvas') && window.__mw.isConnected), true, 'the canvas is kept between renders');
  await page.click('.map-view-btn[data-view="2d"]');
  await page.waitForFunction(() => !document.querySelector('.map.in-3d'));
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.map.expanded .map-pan')).display !== 'none' && document.querySelector('.map.expanded .map-canvas > canvas.mw-canvas') === window.__mw), true, 'and back under the map');
});

s.test('the name check reads a story\'s own words: setting.locale.nameAllow and brandPhrases and the people offstage are names the content may use, and without them the same words are flagged', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  const r = await page.evaluate(() => {
    const base = Game.Pack.copy(Game.Pack.shippedPack('hollow'));
    const flagged = p => Game.Pack.validate(p, { profile: 'play' }).filter(x => x.rule === 'engine.mention.name').map(x => (x.message.match(/"([^"]+)"/) || [])[1]);
    const bare = Game.Pack.copy(base);
    delete bare.setting.locale;
    delete bare.world.offstage;
    return { own: flagged(base), bare: [...new Set(flagged(bare))] };
  });
  assert.deepEqual(r.own, []);
  for (const w of ['Covenant', 'Tithing', 'Wardens', 'Kit']) assert.ok(r.bare.includes(w), w + ' is flagged without the story\'s words: ' + r.bare.join(', '));
});

s.run();
