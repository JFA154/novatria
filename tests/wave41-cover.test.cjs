'use strict';
/* Wave 41, the title picture (the owner: "I want to try to use gemini for
   graphics", "so we can put in the project now"). A story pack can carry
   one picture, meta.cover: an image embedded in the pack as a data: URI
   and a line saying what it shows. The title screen shows it in a frame 13
   wide by 6 high, laid on the page's own paper: a band over the story's
   name on a phone (gone on a short screen, so the buttons stay above the
   fold), beside the buttons on a wide screen. Lockett's Ferry has the old
   bridge, drawn in ink and wash; a pack without one shows none. The picture
   is in meta, which a save in the browser does not carry (an exported file
   carries its whole story, as it did), and Pack.validate checks it is an
   embedded image and nothing else. tests/pack-cover.cjs puts a picture in.
   Run with: node tests/run.cjs wave41 */
const assert = require('assert/strict');
const { suite, quickStart, LAPTOP, PHONE } = require('./helpers.cjs');

const s = suite('wave41-cover');

/* The picture is the frame's own background (the page has no img element: tests/constraints.test.cjs), so what
   is measured is the frame, and the picture's own size is read by loading the same data: URI. */
const measure = page => page.evaluate(async () => {
  const frame = document.getElementById('title-art');
  const url = (frame.style.backgroundImage.match(/^url\("(.*)"\)$/) || [])[1] || '';
  const img = new Image();
  if (url) { img.src = url; await img.decode(); }
  const box = id => { const r = document.getElementById(id).getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; };
  const seen = id => { const e = document.getElementById(id); const r = e.getBoundingClientRect(); return !e.closest('[hidden]') && r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight; };
  const art = document.getElementById('title-art');
  return {
    hidden: art.hidden, shown: getComputedStyle(art).display !== 'none', src: url.slice(0, 23), alt: art.getAttribute('aria-label') || '', role: art.getAttribute('role'),
    natural: [img.naturalWidth, img.naturalHeight], blend: getComputedStyle(art).backgroundBlendMode, paper: getComputedStyle(art).backgroundColor,
    imgs: document.querySelectorAll('img').length,
    art: box('title-art'), name: box('title-name'), menu: box('menu-list'), chip: box('title-mode'),
    controls: ['btn-new', 'btn-continue', 'btn-load', 'btn-settings', 'title-mode'].filter(id => !seen(id)),
    wide: document.documentElement.scrollWidth > window.innerWidth, hasArt: art.parentNode.classList.contains('has-art')
  };
});

s.test('the title shows the pack\'s picture: Lockett\'s Ferry has the bridge, embedded in the pack, 1300 by 600, with a line saying what it shows', async h => {
  const page = await h.open({ viewport: LAPTOP });
  const pack = await page.evaluate(() => {
    const c = Game.Pack.builtIn().meta.cover;
    return { keys: Object.keys(c), head: c.image.slice(0, 23), chars: c.image.length, max: Game.Pack.COVER_MAX, alt: c.alt, read: !!Game.Pack.cover(Game.Pack.builtIn()) };
  });
  assert.deepEqual(pack.keys, ['image', 'alt']);
  assert.equal(pack.head, 'data:image/webp;base64,');
  assert.ok(pack.chars < 220000, `the picture is ${pack.chars} characters: keep it under about 160 KB`);
  assert.equal(pack.max, 300000);
  assert.match(pack.alt, /bridge/);
  assert.equal(pack.read, true);
  const t = await measure(page);
  assert.equal(t.hidden, false);
  assert.equal(t.src, 'data:image/webp;base64,');
  assert.equal(t.alt, pack.alt);
  assert.equal(t.role, 'img', 'said as a picture, with what it shows');
  assert.deepEqual(t.natural, [1300, 600]);
  assert.equal(t.blend, 'multiply', 'it is laid on the paper under it');
  assert.equal(t.imgs, 0, 'the page still has no img element');
});

s.test('on a laptop the picture sits beside the buttons, no taller than they are, and nothing is pushed below the fold; in the dark it lies on a sheet of paper, on parchment on the page itself', async h => {
  const page = await h.open({ viewport: LAPTOP });
  const t = await measure(page);
  assert.equal(t.hasArt, true);
  assert.ok(t.art.left >= t.menu.right + 20, JSON.stringify([t.art, t.menu]));
  assert.equal(t.art.top, t.menu.top, 'level with New game');
  assert.ok(t.art.bottom <= t.menu.bottom + 1, 'no taller than the buttons');
  assert.ok(t.art.width >= 500 && Math.abs(t.art.width / t.art.height - 13 / 6) < 0.02, JSON.stringify(t.art));
  assert.ok(t.art.right <= 1280 - 16 && !t.wide, 'inside the window, and the page does not scroll sideways');
  assert.equal(t.name.left, t.menu.left, 'the name stays in its column');
  assert.ok(t.chip.width < 400, 'the chip is as wide as its words');
  assert.deepEqual(t.controls, [], 'every button and the chip show without scrolling');
  assert.equal(t.paper, 'rgb(205, 187, 148)', 'dark: a lamp-lit sheet');
  await page.click('#btn-theme');
  const p = await page.evaluate(() => ({ paper: getComputedStyle(document.getElementById('title-art')).backgroundColor, page: getComputedStyle(document.body).backgroundColor, theme: document.documentElement.getAttribute('data-theme') }));
  assert.equal(p.theme, 'parchment');
  assert.equal(p.paper, p.page, 'parchment: the page is the paper');
  // A window just wide enough for the two columns.
  const narrow = await h.open({ viewport: { width: 900, height: 700 } });
  const n = await measure(narrow);
  assert.ok(n.art.left >= n.menu.right + 20 && n.art.right <= 900 - 16 && !n.wide, JSON.stringify(n.art));
  assert.deepEqual(n.controls, []);
});

s.test('on a phone the picture is a band over the name with the buttons still above the fold; on a short phone it gives way to them', async h => {
  const page = await h.open({ viewport: PHONE });
  const t = await measure(page);
  assert.equal(t.shown, true);
  assert.ok(t.art.bottom <= t.name.top, 'over the name');
  assert.equal(t.art.width, 375 - 32, 'as wide as the column');
  assert.ok(Math.abs(t.art.width / t.art.height - 13 / 6) < 0.03, JSON.stringify(t.art));
  assert.deepEqual(t.controls, [], 'every button and the chip show without scrolling at 375x740');
  assert.equal(t.wide, false);
  const short = await h.open({ viewport: { width: 375, height: 667 } });
  const u = await measure(short);
  assert.equal(u.shown, false, 'no picture at 375x667');
  assert.deepEqual(u.controls, [], 'and the buttons show as they did');
  // A tablet held upright: the band, as wide as the column.
  const tablet = await h.open({ viewport: { width: 820, height: 1180 } });
  const v = await measure(tablet);
  assert.ok(v.shown && v.art.bottom <= v.name.top && v.art.width === 680, JSON.stringify(v.art));
});

s.test('a pack with no picture, or one that is not an embedded image, shows none, and the title is laid out as it was', async h => {
  const page = await h.open({ viewport: LAPTOP });
  const before = await measure(page);
  const r = await page.evaluate(async () => {
    const P = Game.Pack;
    const out = {};
    const show = async (name, edit) => {
      const c = P.copy(P.builtIn());
      edit(c.meta);
      P.setPreview(c);
      Game.UI.renderTitle();
      const art = document.getElementById('title-art');
      out[name] = { hidden: art.hidden, src: art.style.backgroundImage, alt: art.getAttribute('aria-label') || '', hasArt: art.parentNode.classList.contains('has-art'), read: P.cover(c) };
    };
    await show('none', m => { delete m.cover; });
    await show('remote', m => { m.cover.image = 'https://example.com/bridge.webp'; });
    await show('svg', m => { m.cover.image = 'data:image/svg+xml;base64,PHN2Zy8+'; });
    await show('script', m => { m.cover.image = 'javascript:alert(1)'; });
    await show('number', m => { m.cover.image = 7; });
    await show('notObject', m => { m.cover = 'data:image/png;base64,AAAA'; });
    await show('noAlt', m => { delete m.cover.alt; });
    P.setPreview(null);
    Game.UI.renderTitle();
    return out;
  });
  for (const k of ['none', 'remote', 'svg', 'script', 'number', 'notObject']) assert.deepEqual(r[k], { hidden: true, src: '', alt: '', hasArt: false, read: null }, k);
  assert.equal(r.noAlt.hidden, false);
  assert.equal(r.noAlt.alt, '', 'a picture with no line about it is shown and passed over by a screen reader');
  const after = await measure(page);
  assert.equal(after.hidden, false, 'the built-in pack\'s picture is back');
  assert.deepEqual(after.art, before.art);
  // With no picture the buttons are where they were before there were pictures: a column, the chip under it.
  await page.evaluate(() => { const c = Game.Pack.copy(Game.Pack.builtIn()); delete c.meta.cover; Game.Pack.setPreview(c); Game.UI.renderTitle(); });
  const bare = await measure(page);
  assert.equal(bare.shown, false);
  assert.equal(bare.menu.top, before.menu.top);
  assert.equal(bare.chip.top, before.chip.top);
  assert.deepEqual(bare.controls, []);
});

s.test('Pack.validate checks the picture: an embedded WebP, JPEG or PNG under the size cap, and the built-in pack is clean', async h => {
  const page = await h.open({ viewport: LAPTOP });
  const r = await page.evaluate(() => {
    const P = Game.Pack;
    const run = edit => { const c = P.copy(P.builtIn()); edit(c.meta); return P.validate(c, { profile: 'strict' }).filter(p => p.path.startsWith('meta.cover')).map(p => `${p.path}: ${p.rule}: ${p.severity}: ${p.message.length}`); };
    return {
      ok: run(() => {}),
      all: P.validate(P.builtIn(), { profile: 'strict' }).filter(p => p.severity === 'error').length,
      remote: run(m => { m.cover.image = 'https://example.com/bridge.webp'; }),
      svg: run(m => { m.cover.image = 'data:image/svg+xml;base64,PHN2Zy8+'; }),
      long: run(m => { m.cover.image = 'data:image/png;base64,' + 'A'.repeat(P.COVER_MAX); }),
      bad: run(m => { m.cover.image = 'data:image/png;base64,' + 'A'.repeat(5000) + '!'; }),
      jpeg: run(m => { m.cover.image = 'data:image/jpeg;base64,/9j/4AAQ'; }),
      png: run(m => { m.cover.image = 'data:image/png;base64,iVBORw0KGgo='; }),
      extra: run(m => { m.cover.caption = 'x'; }),
      label: [P.SCHEMA.fields.meta.fields.cover.label, P.SCHEMA.fields.meta.fields.cover.hidden, P.SCHEMA.fields.meta.fields.cover.fields.image.label, P.SCHEMA.fields.meta.fields.cover.fields.alt.label]
    };
  });
  assert.deepEqual(r.ok, [], 'the built-in picture is clean');
  assert.equal(r.all, 0, 'and so is the pack');
  assert.equal(r.remote.length, 1);
  assert.match(r.remote[0], /^meta\.cover\.image: engine\.shape\.pattern: error: /);
  assert.match(r.svg[0], /^meta\.cover\.image: engine\.shape\.pattern: error: /);
  assert.ok(r.long.some(x => x.startsWith('meta.cover.image: engine.string.length: error')), JSON.stringify(r.long));
  assert.equal(r.bad.length, 1);
  assert.ok(Number(r.bad[0].split(': ').pop()) < 140, 'the message quotes the start of the picture, not all of it: ' + r.bad[0]);
  assert.deepEqual(r.jpeg, []);
  assert.deepEqual(r.png, []);
  assert.deepEqual(r.extra, ['meta.cover.caption: lint.unknownField: warning: ' + 'is not a field this pack format knows; it is kept, and the game ignores it.'.length]);
  assert.deepEqual(r.label, ['Title picture', true, 'Picture', 'What it shows']);
});

s.test('a save in the browser does not carry the picture: not the game\'s state, the town or the autosave; an exported file carries its whole story, picture and all', async h => {
  const page = await h.open({ viewport: LAPTOP });
  await page.evaluate(() => { Game.Api.Mock.delay = 0; });
  await quickStart(page);
  const r = await page.evaluate(() => {
    const has = v => String(v || '').includes('data:image/');
    const stored = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (has(localStorage.getItem(k))) stored.push(k); }
    return { state: has(JSON.stringify(Game.State.current)), town: has(JSON.stringify(Game.State.town)), stored, exported: has(Game.Storage.exportJson()), pack: !!Game.State.pack.meta.cover };
  });
  assert.deepEqual(r, { state: false, town: false, stored: [], exported: true, pack: true });
});

s.run();
