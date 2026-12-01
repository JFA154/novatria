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
   generated with SettleMaker, offline, and only its geometry kept),
   district names along an arc, and ash drifting over the whole map.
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

s.test('the Hollow\'s map is the crater: the ring of districts named along arcs, the Black Mere, rock, ash, deadwood and paved squares, walls, the Old Stair, tunnels, gatehouses and lamp posts, each place drawn as what it is, and ash drifting over it all', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  await startDefault(page);
  await page.evaluate(() => { Game.UI.openPanel('places'); Game.UI.toggleMapView(); });
  await page.waitForSelector('.map.expanded .map-svg');
  const m = await page.evaluate(() => {
    const map = document.querySelector('.map.expanded');
    const svg = map.querySelector('.map-svg');
    const n = sel => svg.querySelectorAll(sel).length;
    const glyph = id => { const g = svg.querySelector(`.map-place[data-loc="${id}"]`); return g ? g.dataset.glyph : null; };
    return {
      zones: n('.map-zone'), arcs: [...svg.querySelectorAll('.map-zone-label textPath')].map(t => t.textContent).sort(),
      water: n('.ml-water'), flags: n('.mt-flags'), dead: n('.mt-dead'), cliffShade: n('.mt-cliff-shadow'),
      wall: n('.mw-wall'), merlons: n('.mw-merlon'), stair: n('.mw-stair'), treads: n('.mw-tread'), tunnel: n('.mw-tunnel'),
      gates: n('.mark-gate'), lamps: n('.mark-lamp'), places: n('.map-place'),
      glyphs: ['loc_spire', 'loc_great_forge', 'loc_glassworks', 'loc_pithead', 'loc_seed_hall', 'loc_library', 'loc_night_market', 'loc_cinder'].map(glyph),
      weather: map.querySelector('.map-canvas').dataset.weather, drift: !!map.querySelector('.map-weather'),
      title: map.querySelector('#map-title').textContent
    };
  });
  assert.equal(m.zones, 7);
  assert.deepEqual(m.arcs, ['The Cisterns', 'The Delvings', 'The Kilns', 'The Lanterns', 'The Scree', 'The Terraces'], 'every district round the Spire named along its arc (the Spire\'s own name sits in its middle)');
  assert.ok(m.water >= 1 && m.flags >= 1 && m.dead >= 1 && m.cliffShade >= 1, 'water, flagstones, deadwood, the cliff\'s shadow: ' + JSON.stringify(m));
  assert.ok(m.wall >= 1 && m.merlons >= 1 && m.stair >= 1 && m.treads >= 1 && m.tunnel >= 1, 'walls, the stair and tunnels: ' + JSON.stringify(m));
  assert.ok(m.gates >= 4 && m.lamps >= 4, 'gatehouses and lamps: ' + JSON.stringify(m));
  assert.equal(m.places, 25, 'every known place in town (the Ward Chamber is not known yet)');
  assert.deepEqual(m.glyphs, ['spire', 'forge', 'glassworks', 'mine', 'temple', 'library', 'market', 'tavern']);
  assert.deepEqual([m.weather, m.drift], ['ash', true]);
  assert.equal(m.title, 'Map of The Hollow');
});

s.test('the Hollow is drawn house by house: the built ground, yards, a park with trees, the streets, a thousand footprints by kind with their shadows and roof ridges, all batched into a few paths, and the district washes laid over them faint; the fabric stays in the pack, never in a save', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  await startDefault(page);
  await page.evaluate(() => { Game.UI.openPanel('places'); Game.UI.toggleMapView(); });
  await page.waitForSelector('.map.expanded .map-svg');
  const r = await page.evaluate(() => {
    const svg = document.querySelector('.map.expanded .map-svg');
    const n = sel => svg.querySelectorAll(sel).length;
    const F = Game.Pack.selected().world.map.fabric;
    const footprints = F.buildings.reduce((t, b) => t + (b.d.match(/M/g) || []).length, 0);
    const kinds = [...svg.querySelectorAll('.mf-b')].map(p => p.getAttribute('class').replace('mf-b mf-b-', '')).sort();
    const base = svg.querySelector('.map-base');
    const order = [...base.children].map(c => c.getAttribute('class')).filter(c => ['map-fabric', 'map-zones'].includes(c));
    const zone = svg.querySelector('.map-zone');
    return {
      footprints, kinds, blocks: n('.mf-block'), yards: n('.mf-yard'), parks: n('.mf-park'), streets: n('.mf-street'), shadow: n('.mf-shadow'), ridges: n('.mf-ridge'), trees: n('.mf-tree'),
      fabricNodes: n('.map-fabric *'), hasFabric: base.classList.contains('has-fabric'), order, wash: +getComputedStyle(zone).fillOpacity,
      inSave: JSON.parse(JSON.stringify(Game.State.town)).map.fabric === undefined
    };
  });
  assert.ok(r.footprints > 900, 'over nine hundred buildings: ' + r.footprints);
  assert.deepEqual(r.kinds, ['civic', 'house', 'poor', 'rich', 'stall', 'temple', 'work']);
  assert.deepEqual([r.blocks, r.yards, r.parks, r.shadow, r.ridges, r.trees], [1, 1, 1, 1, 1, 1]);
  assert.ok(r.streets >= 2, 'streets by width');
  assert.ok(r.fabricNodes < 30, 'batched: ' + r.fabricNodes + ' nodes for the whole town');
  assert.equal(r.hasFabric, true);
  assert.deepEqual(r.order, ['map-fabric', 'map-zones'], 'the district washes over the houses');
  assert.ok(r.wash <= 0.06, 'and faint: ' + r.wash);
  assert.equal(r.inSave, true, 'the fabric is drawing: it stays in the pack');
});

s.test('at night the Hollow\'s lamp posts glow, and a district\'s place lights its windows; nothing on the large map runs off the page at laptop size', async h => {
  const page = await h.open({ viewport: LAPTOP, story: 'default' });
  await startDefault(page);
  await page.evaluate(() => { while (Game.state.time.phase !== 'night') Game.State.apply({ advanceTime: 'long' }); Game.UI.openPanel('places'); Game.UI.toggleMapView(); });
  await page.waitForSelector('.map.expanded .map-svg');
  const r = await page.evaluate(() => {
    const svg = document.querySelector('.map.expanded .map-svg');
    const glows = [...svg.querySelectorAll('.map-glows circle')];
    const win = svg.querySelector('.mf-lights');
    return { phase: svg.dataset.phase, glows: glows.length, lit: getComputedStyle(glows[0]).opacity, windows: win ? (win.getAttribute('d').match(/M/g) || []).length : 0, winLit: win ? getComputedStyle(win).opacity : null,
      overNight: win ? win.compareDocumentPosition(svg.querySelector('.map-night')) === Node.DOCUMENT_POSITION_PRECEDING : false, overflow: document.documentElement.scrollWidth > innerWidth };
  });
  assert.equal(r.phase, 'night');
  assert.ok(r.windows > 30, 'windows lit across the town: ' + r.windows);
  assert.equal(r.winLit, '1');
  assert.equal(r.overNight, true, 'the lit windows are drawn over the night\'s shade');
  assert.ok(r.glows >= 4, 'a glow for each lamp post');
  assert.equal(r.lit, '1');
  assert.equal(r.overflow, false);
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
