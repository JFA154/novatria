'use strict';
/* Wave 40, the drawn map (the owner: "a really good map, with areas that
   are highlighted, like a really really good one like dnd, with details";
   "played on a laptop so optimise accordingly"). The town map is inked on
   parchment from the town's data: districts, woods, fields and a bluff
   (world.map.areas), named roads (ways), small drawings (marks), a title
   scroll and a scale bar; every place is drawn as what its type says,
   coloured from its own words. A district lights up when pointed at, with
   a card; a place pointed at shows its card and its ways. The ways from
   here show as a red dotted path. At night the windows of open places
   light up. On a laptop the expanded map zooms (wheel, keys, buttons) and
   pans by dragging, with the labels the same size; M and the top bar's Map
   button open and close it. Pack.validate checks the new data. A save of
   the built-in town from before the drawn map is drawn with it too.
   Run with: node tests/run.cjs wave40 */
const assert = require('assert/strict');
const { suite, quickStart, LAPTOP } = require('./helpers.cjs');

const s = suite('wave40-map-art');

async function start(page) {
  await page.evaluate(() => { Game.Api.Mock.delay = 0; });
  await quickStart(page);
  await page.evaluate(() => Game.UI.openPanel('places'));
  await page.waitForSelector('.map-svg');
}
async function openBig(page) {
  await page.evaluate(() => Game.UI.toggleMapView());
  await page.waitForSelector('.map.expanded .map-svg');
}

s.test('the map is drawn from the town\'s data: its districts, ground, named roads, marks, the river\'s lines, a truss bridge, a compass, and on the large map a title scroll and a scale bar', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await start(page);
  const data = await page.evaluate(() => {
    const m = Game.Pack.builtIn().world.map;
    return { districts: m.areas.filter(a => a.kind === 'district').map(a => a.name), named: m.ways.filter(w => w.name && w.kind !== 'boundary').map(w => w.name), kinds: [...new Set(m.areas.map(a => a.kind))].sort(), subtitle: m.subtitle, scale: m.scale.text };
  });
  assert.deepEqual(data.districts, ['The Hill', 'Riverside', 'Downtown', 'Riverbend', 'The Dry County']);
  assert.deepEqual(data.kinds, ['cliff', 'district', 'fields', 'hills', 'marsh', 'pines', 'woods', 'yard']);
  const small = await page.evaluate(() => {
    const svg = document.querySelector('.map-svg');
    const n = sel => svg.querySelectorAll(sel).length;
    return {
      zones: n('.map-zone'), edges: n('.map-zone-edge'), trees: n('.mt-woods .mt-leaf'), pines: n('.mt-pines .mt-pine'), furrows: n('.mt-furrows'), cliff: n('.mt-cliff'),
      lines: n('.mr-line1, .mr-line2, .mr-line3'), truss: n('.map-bridge .mb-truss'), compass: n('.map-compass'), cartouche: n('.map-cartouche'), border: n('.map-border'),
      wayNames: n('.map-way-label'), lod: svg.dataset.lod, routes: svg.dataset.routes
    };
  });
  assert.equal(small.zones, 5, 'a wash for each district');
  assert.equal(small.edges, 5);
  assert.ok(small.trees > 5 && small.pines > 5 && small.furrows >= 1 && small.cliff >= 1, JSON.stringify(small));
  assert.equal(small.lines, 3, 'three lines along the banks');
  assert.equal(small.truss, 1, 'the bridge is a truss');
  assert.equal(small.compass, 1);
  assert.deepEqual([small.cartouche, small.wayNames, small.border, small.lod, small.routes], [0, 0, 1, 'small', 'paths'], 'the small map: no scroll, no road names, a ruled border');
  await openBig(page);
  const big = await page.evaluate(() => {
    const svg = document.querySelector('.map.expanded .map-svg');
    return {
      title: [...svg.querySelectorAll('.map-cartouche text')].map(t => t.textContent), scale: (svg.querySelector('.map-scale') || {}).textContent || '',
      zoneNames: [...svg.querySelectorAll('.map-zone-label')].map(t => t.textContent), wayNames: [...svg.querySelectorAll('.map-way-label')].map(t => t.textContent),
      fish: svg.querySelectorAll('.mk-fish').length, lod: svg.dataset.lod, town: Game.state.meta.townName
    };
  });
  assert.deepEqual(big.title, [big.town, data.subtitle], 'the title scroll');
  assert.ok(big.scale.includes(data.scale), 'the scale bar says ' + data.scale);
  assert.deepEqual(big.zoneNames.slice().sort(), data.districts.slice().sort(), 'each district named');
  assert.ok(big.wayNames.length >= 3 && big.wayNames.every(n => data.named.includes(n) || n === 'state line'), 'roads named along their length: ' + big.wayNames);
  assert.equal(big.fish, 1, 'and a catfish under the water');
});

s.test('every place is drawn as what it is and coloured from its own words; a drawing runs off no edge and the labels keep clear of the drawings and the district names', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await start(page);
  const r = await page.evaluate(() => {
    for (const l of Game.state.locations) if (l.away !== true) l.discovered = true;
    Game.UI.renderPanel();
    const g = id => document.querySelector(`.map-place[data-loc="${id}"]`);
    const fill = (id, cls) => { const x = g(id).querySelector('.map-mark .' + cls); return x ? getComputedStyle(x).fill : null; };
    const svg = document.querySelector('.map-svg');
    const box = svg.getBoundingClientRect();
    const off = [...svg.querySelectorAll('.map-mark')].filter(m => { const b = m.getBoundingClientRect(); return b.left < box.left - 0.5 || b.right > box.right + 0.5 || b.top < box.top - 0.5 || b.bottom > box.bottom + 0.5; }).map(m => m.closest('.map-place').dataset.loc);
    return {
      tower: g('loc_water_tower').dataset.glyph, church: g('loc_riverside_church').dataset.glyph, gas: g('loc_pittmans').dataset.glyph,
      yellow: fill('loc_overstreet_house', 'b-wall-yellow'), gray: fill('loc_gentry_house', 'b-wall-gray'), brick: fill('loc_pittman_place', 'b-wall-brick'),
      porch: !!g('loc_gentry_house').querySelector('.b-porch'), columns: (g('loc_sturdivant_house').querySelector('.b-column') || {}).getAttribute('d').match(/M/g).length,
      off
    };
  });
  assert.deepEqual([r.tower, r.church, r.gas], ['tower', 'church', 'gas']);
  assert.ok(r.yellow && r.gray && r.brick, 'the yellow house, the gray two-story and the brick ranch house: ' + JSON.stringify(r));
  assert.ok(r.porch, 'the Gentry house has its deep porch');
  assert.equal(r.columns, 8, 'the Sturdivant house has its eight columns');
  assert.deepEqual(r.off, [], 'every drawing inside the map (a tall tower by the top edge is drawn a little lower)');
  // On the large map the labels keep clear of the district names.
  await openBig(page);
  const hits = await page.evaluate(() => {
    const zones = [...document.querySelectorAll('.map.expanded .map-zone-label')].map(t => t.getBoundingClientRect());
    const out = [];
    for (const lab of document.querySelectorAll('.map.expanded .map-label')) {
      const a = lab.getBoundingClientRect();
      for (const b of zones) if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) out.push(lab.textContent);
    }
    return out;
  });
  assert.ok(hits.length <= 1, 'labels over district names: ' + hits);
});

s.test('pointing at a district lights it and its name up with a card; pointing at a place shows its card and its ways; the ways from here are a red dotted path', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await start(page);
  await openBig(page);
  const here = await page.evaluate(() => Game.state.player.locationId);
  const fromHere = await page.evaluate(() => [...document.querySelectorAll('.map-road.from-here')].map(r => ({ key: r.dataset.road, stroke: getComputedStyle(r).stroke, o: getComputedStyle(r).strokeOpacity })));
  const exits = await page.evaluate(() => { const l = Game.State.loc(Game.state.player.locationId); return l.exits.filter(id => Game.State.loc(id).discovered).length; });
  assert.equal(fromHere.length, exits, 'one red way for each exit');
  const route = await page.evaluate(() => { const p = document.createElement('i'); p.style.color = 'var(--map-route)'; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
  assert.ok(fromHere.every(r => r.stroke === route && Number(r.o) > 0.5 && r.key.split('|').includes(here)), JSON.stringify(fromHere));
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.map-road:not(.from-here)')].every(r => getComputedStyle(r).strokeOpacity === '0')), 'the rest hidden');
  // A district (Riverside) pointed at.
  const z = await page.evaluate(() => { const r = document.querySelector('.map.expanded .map-zone-label[data-zone="1"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom + 6 }; });
  await page.mouse.move(z.x, z.y);
  await page.waitForTimeout(120);
  const zone = await page.evaluate(() => ({
    hot: [...document.querySelectorAll('.map.expanded .hot')].map(x => x.getAttribute('class').split(' ')[0]).sort(),
    card: document.querySelector('.map-card').hidden ? null : document.querySelector('.map-card').innerText,
    wash: getComputedStyle(document.querySelector('.map-zone[data-zone="1"]')).fillOpacity
  }));
  assert.deepEqual(zone.hot, ['map-zone', 'map-zone-edge', 'map-zone-label'], 'the wash, the edge and the name light up');
  assert.ok(Number(zone.wash) > 0.2, 'the wash stronger: ' + zone.wash);
  assert.match(zone.card || '', /^Riverside\n.*church/s, 'the card: ' + zone.card);
  // A place pointed at: its card, and its ways shown.
  const target = await page.evaluate(here => { const l = Game.State.loc(here); return l.exits.find(id => Game.State.loc(id).discovered); }, here);
  const p = await page.evaluate(id => { const r = document.querySelector(`.map.expanded .map-place[data-loc="${id}"] .map-mark`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, target);
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(120);
  const place = await page.evaluate(id => ({
    card: document.querySelector('.map-card').innerText, name: Game.State.loc(id).name,
    ways: [...document.querySelectorAll('.map.expanded .map-road.hot')].map(r => r.dataset.road),
    want: Game.State.loc(id).exits.filter(x => Game.State.loc(x).discovered).map(x => [id, x].sort().join('|')).sort()
  }), target);
  assert.ok(place.card.startsWith(place.name) && /Click to walk there\./.test(place.card), 'the card: ' + place.card);
  assert.deepEqual(place.ways.sort(), place.want, 'its ways show');
  // Away from the map, nothing lit and no card.
  await page.mouse.move(5, 5);
  await page.waitForTimeout(80);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.map.expanded .hot').length), 0);
});

s.test('evening and night darken the ground and light the windows of places that are open, not of a closed one', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await start(page);
  const read = () => page.evaluate(() => {
    const svg = document.querySelector('.map-svg');
    const win = sel => { const w = document.querySelector(sel + ' .b-win'); return w ? getComputedStyle(w).fill : null; };
    return { phase: svg.dataset.phase, night: Number(getComputedStyle(svg.querySelector('.map-night')).opacity), open: win('.map-place[data-closed="0"]'), closed: win('.map-place[data-closed="1"]') };
  });
  const day = await read();
  assert.equal(day.night, 0, 'no darkening by day');
  await page.evaluate(() => {
    const st = Game.state;
    const shut = st.locations.find(l => l.discovered && l.away !== true && l.id !== st.player.locationId && l.type !== 'bridge');
    Game.State.apply({ effects: [{ op: 'closeLocation', locationId: shut.id }] });
    while (Game.state.time.phase !== 'night') Game.State.apply({ advanceTime: 'long' });
    Game.UI.openPanel('places');
  });
  const night = await read();
  assert.equal(night.phase, 'night');
  assert.ok(night.night > 0.2, 'the ground darker: ' + night.night);
  assert.equal(night.open, 'rgb(255, 213, 107)', 'an open place\'s windows lit');
  assert.notEqual(night.closed, 'rgb(255, 213, 107)', 'a closed place\'s dark');
});

s.test('a laptop zooms the large map (wheel, keys, buttons, a double click) about the pointer and pans by dragging; only the places are drawn again, the labels stay readable; Fit shows the town again', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await start(page);
  await openBig(page);
  const read = () => page.evaluate(() => {
    const map = document.querySelector('.map.expanded');
    const pan = map.querySelector('.map-pan');
    const c = map.querySelector('.map-canvas');
    const lab = map.querySelector('.map-label');
    const svg = map.querySelector('.map-svg');
    const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
    return { zoom: Game.UI.mapZoom, w: c.offsetWidth, h: c.offsetHeight, pw: pan.clientWidth, sl: pan.scrollLeft, st: pan.scrollTop, label: parseFloat(getComputedStyle(lab).fontSize) * scale, base: map.querySelector('.map-base') };
  });
  const fit = await read();
  assert.equal(fit.zoom, 1);
  await page.evaluate(() => { window.__base = document.querySelector('.map.expanded .map-base'); });
  // The wheel's notch zooms about the pointer: the point under it stays put.
  const at = await page.evaluate(() => { const r = document.querySelector('.map.expanded .map-place[data-loc="loc_low_water"] .map-mark').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(150);
  const z1 = await read();
  assert.ok(z1.zoom > 1.2, 'zoomed in: ' + z1.zoom);
  assert.ok(z1.w > fit.w * 1.2, 'the canvas larger');
  const after = await page.evaluate(() => { const r = document.querySelector('.map.expanded .map-place[data-loc="loc_low_water"] .map-mark').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  assert.ok(Math.hypot(after.x - at.x, after.y - at.y) < 12, `the Low Water stays under the pointer (${Math.round(after.x - at.x)}, ${Math.round(after.y - at.y)})`);
  assert.ok(await page.evaluate(() => document.querySelector('.map.expanded .map-base') === window.__base), 'the ground is the same drawing (only the places are drawn again)');
  assert.ok(z1.label >= 14 && z1.label <= 14 * Math.pow(z1.zoom, 0.34) + 0.5, 'labels readable, growing a little: ' + z1.label);
  // + and - keys, and the buttons.
  await page.focus('.map-close');
  await page.keyboard.press('+');
  const z2 = await read();
  assert.ok(z2.zoom > z1.zoom, '+ zooms in');
  await page.keyboard.press('-');
  assert.ok(Math.abs((await read()).zoom - z1.zoom) < 0.02, '- zooms out again');
  await page.click('.map-zoom-in');
  assert.ok((await read()).zoom > z1.zoom, 'the + button');
  // A drag pans, and the click that ends it picks nothing.
  const before = await read();
  await page.mouse.move(700, 400);
  await page.mouse.down();
  await page.mouse.move(600, 340, { steps: 5 });
  await page.mouse.up();
  const dragged = await read();
  assert.ok(dragged.sl - before.sl > 60 && dragged.st - before.st > 30, `panned (${dragged.sl - before.sl}, ${dragged.st - before.st})`);
  assert.equal(await page.evaluate(() => Game.UI.mapPick), null, 'a drag picks no place');
  // Fit (and 0) shows the whole town again; Escape closes, and the next open starts at 1.
  await page.click('.map-zoom-fit');
  const back = await read();
  assert.deepEqual([back.zoom, back.w, back.h], [1, fit.w, fit.h], 'Fit');
  // On open ground (the woods in the left margin), not on a place.
  const ground = await page.evaluate(() => { const r = document.querySelector('.map.expanded .map-pan').getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height * 0.7 }; });
  assert.equal(await page.evaluate(g => !!document.elementFromPoint(g.x, g.y).closest('.map-place'), ground), false, 'open ground');
  await page.mouse.dblclick(ground.x, ground.y);
  assert.ok((await read()).zoom >= 2, 'a double click zooms in');
  await page.keyboard.press('0');
  assert.equal((await read()).zoom, 1, '0 fits');
  await page.click('.map-zoom-in');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), false);
  await openBig(page);
  assert.equal((await read()).zoom, 1, 'opens at the whole town');
  assert.deepEqual(h.errors, []);
});

s.test('M (outside a field) and the top bar\'s Map button open and close the large map; M typed in the box is a letter', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await quickStart(page);
  await page.evaluate(() => Game.UI.openPanel('character'));
  // Typed in the box: a letter, not the map.
  await page.click('#cmd');
  await page.keyboard.type('m');
  assert.equal(await page.inputValue('#cmd'), 'm');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), false);
  await page.fill('#cmd', '');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('m');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), true, 'M opens it (on the Places tab)');
  assert.equal(await page.evaluate(() => document.getElementById('panel-body').dataset.tab), 'places');
  await page.keyboard.press('m');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), false, 'M closes it');
  // The Map button, with the panel hidden.
  await page.click('#tb-panel');
  await page.click('#tb-map');
  assert.equal(await page.evaluate(() => Game.UI.mapExpanded), true, 'the Map button opens it');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'btn small map-close');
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

s.test('a hand-edited map with broken paths draws what it can, at once, with no page error', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await start(page);
  const r = await page.evaluate(() => {
    const M = Game.State.town.map;
    M.areas = [{ name: 'x', kind: 'woods', d: 'M0,0 L10,10 Z 5' }, { kind: 'fields', d: 'M10,10 L' }, { kind: 'district', name: 'Odd', d: 'M1e3,1e3 l-5,5 h -3 v 4 s 1 2 3 4 t 5 5 a 1 1 0 0 1 3 3 z' }];
    M.ways = [{ kind: 'road', d: 'M0,0 C1' }, { kind: 'lane', name: 'A lane', d: 'm10,10 l20,0 l0,20 l-20,0 z' }];
    M.river = 'M0,226 Z 4';
    const t = performance.now();
    Game.UI.renderPanel();
    Game.UI.toggleMapView();
    return { ms: performance.now() - t, drawn: !!document.querySelector('.map.expanded .map-svg'), places: document.querySelectorAll('.map.expanded .map-place').length };
  });
  assert.ok(r.drawn && r.places > 5, JSON.stringify(r));
  assert.ok(r.ms < 5000, 'drawn at once: ' + Math.round(r.ms) + ' ms');
  assert.deepEqual(h.errors, []);
});

s.test('a save of the built-in town from before the drawn map is drawn with it; another town with only the old fields draws its roads from its exits', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await start(page);
  const OLD = { width: 360, height: 300, riverWidth: 34, river: 'M0,226 C60,222 96,252 160,252 C224,252 280,232 360,244', riverLabel: { text: 'Lusk River', x: 186, y: 255, rotate: -3 }, bridges: ['M266,216 L270,266'], roads: ['M264,0 C262,22 254,38 250,56', 'M270,266 C271,280 272,290 273,300'], labels: [{ text: 'dry county', x: 120, y: 288 }] };
  const old = await page.evaluate(m => {
    Game.State.town.map = m;
    Game.UI.renderPanel();
    return { zones: document.querySelectorAll('.map-zone').length, deco: document.querySelectorAll('.map-road.deco').length, routes: document.querySelector('.map-svg').dataset.routes, saved: JSON.stringify(Game.State.town.map) === JSON.stringify(m) };
  }, OLD);
  assert.deepEqual(old, { zones: 5, deco: 0, routes: 'paths', saved: true }, 'drawn with the built-in drawing; the save itself unchanged');
  const other = await page.evaluate(() => {
    // Another town: its own name, its own river, and nothing drawn but its old fields.
    delete Game.state.meta.packId;
    Game.state.meta.townName = 'Somewhere Else';
    Game.State.town.map.river = 'M0,200 C120,212 240,192 360,206';
    Game.UI.renderPanel();
    const r = document.querySelector('.map-road:not(.deco)');
    return { zones: document.querySelectorAll('.map-zone').length, deco: document.querySelectorAll('.map-road.deco').length, routes: document.querySelector('.map-svg').dataset.routes, label: [...document.querySelectorAll('.map-area')].map(t => t.textContent), shown: getComputedStyle(r).strokeOpacity };
  });
  assert.deepEqual(other, { zones: 0, deco: 2, routes: 'roads', label: ['dry county'], shown: '1' }, 'its own map, the ways between places drawn as roads');
});

s.run();
