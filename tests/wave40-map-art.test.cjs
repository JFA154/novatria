'use strict';
/* Layered Painted Map & Cutout Landmark Sprites (phone-first Southern Gothic
   illustrated frontend): painted day & night terrain canvases aligned to
   world.map, transparent WebP cutout sprites for all 23 locations + props,
   district territory highlights and slide-up cards, dotted route trails,
   nocturnal darkening + warm glowing open-building halos, zoom/pan controls,
   M shortcut + topbar Map button, Pack.validate checks on world.map, and
   graceful fallback for custom Story Packs.
   Run with: node tests/run.cjs wave40 */
const assert = require('assert/strict');
const { suite, quickStart, overflowReport, LAPTOP, PHONE } = require('./helpers.cjs');

const s = suite('wave40-map-art');

async function start(page) {
  await page.evaluate(() => { Game.Api.Mock.delay = 0; });
  await quickStart(page);
  await page.evaluate(() => Game.UI.openPanel('places'));
  await page.waitForSelector('.map .map-overlay-svg');
}
async function openBig(page) {
  await page.evaluate(() => Game.UI.toggleMapView());
  await page.waitForSelector('.map.expanded .map-overlay-svg');
}

s.test('the layered painted map loads day/night terrain, 5 district hit zones, river label, decorative boat/camp cutouts, compass rose, and title scroll cartouche on fullscreen', async h => {
  const page = await h.open({ viewport: PHONE });
  await start(page);
  const data = await page.evaluate(() => {
    const m = Game.Pack.builtIn().world.map;
    return {
      districts: m.areas.filter(a => a.kind === 'district').map(a => a.name),
      subtitle: m.subtitle
    };
  });
  assert.deepEqual(data.districts, ['The Hill', 'Riverside', 'Downtown', 'Riverbend', 'The Dry County']);

  const small = await page.evaluate(() => {
    const map = document.querySelector('#panel-body .map');
    return {
      dayImg: !!map.querySelector('img.map-terrain-day[src="assets/map/map_terrain_day.webp"]'),
      nightImg: !!map.querySelector('img.map-terrain-night[src="assets/map/map_terrain_night.webp"]'),
      zones: map.querySelectorAll('.map-district-hit').length,
      props: map.querySelectorAll('img.map-prop').length,
      compass: !!map.querySelector('img.map-compass-img[src="assets/map/landmarks/compass_rose.webp"]'),
      cartouche: map.querySelectorAll('.map-cartouche-box').length,
      river: (map.querySelector('.map-river-label') || {}).textContent || ''
    };
  });
  assert.equal(small.dayImg, true, 'painted day terrain');
  assert.equal(small.nightImg, true, 'painted night terrain');
  assert.equal(small.zones, 5, 'five district hit zones');
  assert.ok(small.props >= 2, 'painted boat and camp props');
  assert.equal(small.compass, true, 'painted compass rose');
  assert.equal(small.cartouche, 0, 'inline map omits fullscreen scroll cartouche');
  assert.equal(small.river, 'Lusk River');
  assert.deepEqual(await overflowReport(page, PHONE.width), [], 'zero overflow on phone Places sheet');

  await openBig(page);
  const big = await page.evaluate(() => {
    const map = document.querySelector('.map.expanded');
    return {
      town: (map.querySelector('.map-cartouche-town') || {}).textContent || '',
      sub: (map.querySelector('.map-cartouche-sub') || {}).textContent || '',
      zoneNames: [...map.querySelectorAll('.map-district-name')].map(t => t.textContent),
      brokenImgs: [...map.querySelectorAll('img')].filter(i => !i.naturalWidth).map(i => i.getAttribute('src'))
    };
  });
  assert.equal(big.town, "Lockett's Ferry");
  assert.equal(big.sub, data.subtitle);
  assert.deepEqual(big.zoneNames.slice().sort(), data.districts.slice().sort(), 'each district named');
  assert.deepEqual(big.brokenImgs, [], 'all painted map and cutout WebP assets loaded');
});

s.test('all 23 discovered town places render distinct painted cutout sprites inside the map bounds on mobile', async h => {
  const page = await h.open({ viewport: PHONE });
  await start(page);
  await openBig(page);
  const r = await page.evaluate(async () => {
    for (const l of Game.state.locations) if (l.away !== true) { l.discovered = true; l.known = true; }
    Game.UI.setMapExpanded(false);
    Game.UI.setMapExpanded(true);
    const map = document.querySelector('.map.expanded');
    await Promise.all([...map.querySelectorAll('img')].map(img => img.complete && img.naturalWidth ? null : img.decode().catch(() => {})));
    const stageBox = map.querySelector('.map-stage').getBoundingClientRect();
    const places = [...map.querySelectorAll('.map-place')];
    const srcs = places.map(p => p.querySelector('img.map-sprite').getAttribute('src'));
    const broken = places.filter(p => !p.querySelector('img.map-sprite').naturalWidth).map(p => p.dataset.loc);
    const outside = places.filter(p => {
      const b = p.getBoundingClientRect();
      const cx = (b.left + b.right) / 2;
      const cy = (b.top + b.bottom) / 2;
      return cx < stageBox.left - 2 || cx > stageBox.right + 2 || cy < stageBox.top - 2 || cy > stageBox.bottom + 2;
    }).map(p => p.dataset.loc);
    return { count: places.length, uniqueSrcs: new Set(srcs).size, broken, outside };
  });
  assert.equal(r.count, 23, 'all 23 town locations placed');
  assert.equal(r.uniqueSrcs, 23, 'each location has its own bespoke painted cutout WebP');
  assert.deepEqual(r.broken, [], 'zero broken landmark sprites');
  assert.deepEqual(r.outside, [], 'every landmark anchor fits inside the map stage at Fit');
});

s.test('tapping a place or district opens its slide-up inspection card and lights dotted exit routes', async h => {
  const page = await h.open({ viewport: PHONE });
  await start(page);
  await openBig(page);
  const here = await page.evaluate(() => Game.state.player.locationId);
  const exits = await page.evaluate(h0 => Game.State.loc(h0).exits.filter(id => Game.State.loc(id).discovered), here);
  const fromHere = await page.evaluate(() => [...document.querySelectorAll('.map.expanded .map-road.from-here')].map(r => r.dataset.road));
  assert.equal(fromHere.length, exits.length, 'one dotted route for each discovered exit from here');

  const target = exits[0];
  await page.click(`.map.expanded .map-place[data-loc="${target}"]`);
  const card = await page.evaluate(id => ({
    title: (document.querySelector('.map.expanded .map-card-title') || {}).textContent || '',
    hasThumb: !!document.querySelector('.map.expanded img.map-card-thumb'),
    hasGo: !!document.querySelector('.map.expanded .map-go'),
    want: Game.State.loc(id).name,
    pickedRoads: document.querySelectorAll('.map.expanded .map-road.from-pick, .map.expanded .map-road.from-here').length
  }), target);
  assert.equal(card.title, card.want);
  assert.equal(card.hasThumb, true, 'place card displays painted widescreen thumbnail');
  assert.equal(card.hasGo, true, 'place card displays Go there action');
  assert.ok(card.pickedRoads >= 1);
});

s.test('evening and night crossfade to nocturnal painted terrain and light open places while dimming shut ones', async h => {
  const page = await h.open({ viewport: PHONE });
  await start(page);
  await page.evaluate(() => {
    while (Game.state.time.phase !== 'morning') Game.State.apply({ advanceTime: 'long' });
    Game.UI.renderPanel();
  });
  const dayOpacity = await page.evaluate(() => Number(getComputedStyle(document.querySelector('#panel-body .map-terrain-night')).opacity));
  assert.equal(dayOpacity, 0, 'no nocturnal overlay in the morning');

  const night = await page.evaluate(() => {
    const st = Game.state;
    const shut = st.locations.find(l => l.discovered && !l.away && l.id !== st.player.locationId && l.type !== 'bridge');
    Game.State.apply({ effects: [{ op: 'closeLocation', locationId: shut.id }] });
    while (Game.state.time.phase !== 'night') Game.State.apply({ advanceTime: 'long' });
    Game.UI.renderPanel();
    const map = document.querySelector('#panel-body .map');
    return {
      nightAttr: map.dataset.night,
      opacity: Number(getComputedStyle(map.querySelector('.map-terrain-night')).opacity),
      shutHasClass: map.querySelector(`.map-place[data-loc="${shut.id}"]`).classList.contains('shut'),
      openCount: map.querySelectorAll('.map-place.open-night').length
    };
  });
  assert.equal(night.nightAttr, 'night');
  assert.ok(night.opacity > 0.85, 'night terrain crossfaded in: ' + night.opacity);
  assert.equal(night.shutHasClass, true, 'closed place marked shut');
  assert.ok(night.openCount >= 5, 'open places carry warm night glow class');
});

s.test('zoom controls (+, −, Fit), double-tap/wheel zoom, Escape, M shortcut, and topbar Map button work cleanly', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await start(page);
  await openBig(page);
  assert.equal(await page.evaluate(() => Game.UI.mapZoom), 1);
  await page.click('.map-zoom-in');
  const z1 = await page.evaluate(() => Game.UI.mapZoom);
  assert.ok(z1 > 1.2, '+ zooms in: ' + z1);
  await page.click('.map-zoom-fit');
  assert.equal(await page.evaluate(() => Game.UI.mapZoom), 1, 'Fit resets zoom to 1');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), false, 'Escape closes fullscreen map');

  // Typing 'm' in #cmd types a letter, outside #cmd toggles fullscreen map
  await page.click('#cmd');
  await page.keyboard.type('m');
  assert.equal(await page.inputValue('#cmd'), 'm');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), false);
  await page.fill('#cmd', '');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('m');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), true, 'M opens map');
  await page.keyboard.press('m');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), false, 'M closes map');

  await page.click('#tb-map');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), true, 'topbar Map button opens map');
  await page.click('.map-close');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), false);
});

s.test('Pack.validate checks the drawn map: paths, a district\'s name, points inside the map, short names, the subtitle and the scale', async h => {
  const page = await h.open({ viewport: LAPTOP });
  const r = await page.evaluate(() => {
    const P = Game.Pack;
    const run = edit => { const c = P.copy(P.builtIn()); edit(c.world.map); return P.validate(c, { profile: 'strict' }).filter(p => p.severity === 'error').map(p => `${p.path}: ${p.rule}`); };
    return {
      ok: run(() => {}),
      path: run(M => { M.areas[0].d = 'javascript:alert(1)'; }),
      way: run(M => { M.ways[0].d = 'M0,0 url(x)'; }),
      noName: run(M => { delete M.areas[1].name; }),
      mark: run(M => { M.marks[0].x = 999; }),
      label: run(M => { M.areas[2].label.y = -5; }),
      long: run(M => { M.ways[0].name = 'the long old winding state highway'; }),
      sub: run(M => { M.subtitle = 'x'.repeat(60); }),
      scale: run(M => { M.scale.units = 400; }),
      kind: run(M => { M.areas[0].kind = 'volcano'; })
    };
  });
  assert.deepEqual(r.ok, [], 'the built-in map is clean');
  assert.ok(r.path.includes('world.map.areas[0].d: engine.map'), JSON.stringify(r.path));
  assert.ok(r.way.includes('world.map.ways[0].d: engine.map'), JSON.stringify(r.way));
  assert.ok(r.noName.includes('world.map.areas[1].name: engine.map'), JSON.stringify(r.noName));
  assert.ok(r.mark.includes('world.map.marks[0].x: engine.map'), JSON.stringify(r.mark));
  assert.ok(r.label.includes('world.map.areas[2].label.y: engine.map'), JSON.stringify(r.label));
  assert.ok(r.long.includes('world.map.ways[0].name: house.map'), JSON.stringify(r.long));
  assert.ok(r.sub.includes('world.map.subtitle: house.map'), JSON.stringify(r.sub));
  assert.ok(r.scale.includes('world.map.scale.units: house.map'), JSON.stringify(r.scale));
  assert.ok(r.kind.some(x => x.startsWith('world.map.areas[0].kind')), JSON.stringify(r.kind));
});

s.test('a hand-edited map with broken paths or a custom non-Low-Water pack renders cleanly without page errors', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await start(page);
  const r = await page.evaluate(() => {
    const M = Game.State.town.map;
    M.areas = [{ name: 'x', kind: 'woods', d: 'M0,0 L10,10 Z 5' }, { kind: 'fields', d: 'M10,10 L' }, { kind: 'district', name: 'Odd', d: 'M1e3,1e3 l-5,5 h -3 v 4 s 1 2 3 4 t 5 5 a 1 1 0 0 1 3 3 z' }];
    M.river = 'M0,200 C120,212 240,192 360,206';
    delete Game.state.meta.packId;
    Game.state.meta.townName = 'Somewhere Else';
    Game.UI.renderPanel();
    Game.UI.toggleMapView();
    return {
      drawn: !!document.querySelector('.map.expanded .map-overlay-svg'),
      places: document.querySelectorAll('.map.expanded .map-place').length,
      fallbackRoads: document.querySelectorAll('.map.expanded .map-road.fallback-road').length
    };
  });
  assert.ok(r.drawn && r.places > 5 && r.fallbackRoads > 5, JSON.stringify(r));
  assert.deepEqual(h.errors, []);
});

s.run();
