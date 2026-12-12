#!/usr/bin/env node
'use strict';
/* A story pack's title picture (meta.cover): this puts a picture file into
   a pack as the embedded image the title screen shows over the story's name
   (the owner: "I want to try to use gemini for graphics"). Not part of the
   tests and not a build step: the picture is committed inside the pack, and
   this is how it got there.
   The picture is cut to the title's frame, 13 wide by 6 high (the part kept
   is the middle unless --keep says top, bottom, left or right), drawn 1300
   by 600 by Playwright's Chromium and written as a WebP data: URI. The page
   lays it on its own paper (it is multiplied onto the parchment), so a
   drawing wants white paper under it: white in the picture is the page.
   For packs/low-water.json the copy inlined in index.html is rewritten too
   (tests/pack-inline.cjs).
   Usage: node tests/pack-cover.cjs <picture> [--pack packs/low-water.json]
            [--keep middle|top|bottom|left|right] [--alt "What it shows"] [--quality 0.8]
          node tests/pack-cover.cjs --remove [--pack ...] */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { format, parse } = require('./pack-format.cjs');

const ROOT = path.resolve(__dirname, '..');
const W = 1300, H = 600;
const MAX_CHARS = 300000; // Pack.COVER_MAX, the schema's cap on meta.cover.image
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

function fail(msg) { console.error('pack-cover: ' + msg); process.exit(1); }

const args = process.argv.slice(2);
const opt = { pack: path.join(ROOT, 'packs', 'low-water.json'), keep: 'middle', quality: 0.8, alt: null, remove: false, file: null };
for (let k = 0; k < args.length; k++) {
  const a = args[k];
  if (a === '--remove') opt.remove = true;
  else if (a === '--pack') opt.pack = path.resolve(args[++k] || '');
  else if (a === '--keep') opt.keep = args[++k];
  else if (a === '--alt') opt.alt = args[++k];
  else if (a === '--quality') opt.quality = Number(args[++k]);
  else if (a.startsWith('--')) fail('unknown option ' + a);
  else opt.file = path.resolve(a);
}
if (!['middle', 'top', 'bottom', 'left', 'right'].includes(opt.keep)) fail('--keep is middle, top, bottom, left or right');
if (!(opt.quality > 0 && opt.quality <= 1)) fail('--quality is a number over 0 and up to 1');
if (!opt.remove && !opt.file) fail('name a picture file (png, jpg or webp), or --remove');

function write(pack) {
  fs.writeFileSync(opt.pack, format(pack));
  if (path.resolve(opt.pack) === path.join(ROOT, 'packs', 'low-water.json')) {
    execFileSync(process.execPath, [path.join(__dirname, 'pack-inline.cjs')], { stdio: 'inherit' });
  }
}

(async () => {
  let pack;
  try { pack = parse(fs.readFileSync(opt.pack, 'utf8')); } catch (e) { fail(path.relative(ROOT, opt.pack) + ' could not be read: ' + e.message); }
  if (!pack || typeof pack.meta !== 'object' || !pack.meta) fail('that file is not a story pack (no meta)');
  if (opt.remove) {
    delete pack.meta.cover;
    write(pack);
    console.log('removed the title picture from ' + path.relative(ROOT, opt.pack));
    return;
  }
  const type = TYPES[path.extname(opt.file).toLowerCase()];
  if (!type) fail('the picture must be a .png, .jpg or .webp file');
  const source = 'data:' + type + ';base64,' + fs.readFileSync(opt.file).toString('base64');
  const browser = await chromium.launch();
  let made;
  try {
    const page = await browser.newPage();
    made = await page.evaluate(async ({ source, W, H, keep, quality }) => {
      const img = new Image();
      await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('the picture could not be read')); img.src = source; });
      const iw = img.naturalWidth, ih = img.naturalHeight;
      // The largest 13:6 piece of the picture, placed by `keep`.
      let sw = iw, sh = Math.round(iw * H / W);
      if (sh > ih) { sh = ih; sw = Math.round(ih * W / H); }
      const sx = keep === 'left' ? 0 : keep === 'right' ? iw - sw : Math.round((iw - sw) / 2);
      const sy = keep === 'top' ? 0 : keep === 'bottom' ? ih - sh : Math.round((ih - sh) / 2);
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
      return { image: c.toDataURL('image/webp', quality), from: [iw, ih], cut: [sx, sy, sw, sh] };
    }, { source, W, H, keep: opt.keep, quality: opt.quality });
  } finally {
    await browser.close();
  }
  if (!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(made.image)) fail('the browser did not write a WebP picture');
  if (made.image.length > MAX_CHARS) fail(`the picture came to ${made.image.length} characters; the most is ${MAX_CHARS}. Lower --quality.`);
  const alt = typeof opt.alt === 'string' ? opt.alt : pack.meta.cover && typeof pack.meta.cover.alt === 'string' ? pack.meta.cover.alt : '';
  pack.meta.cover = Object.assign({ image: made.image }, alt ? { alt } : {});
  write(pack);
  const kb = Math.round(made.image.length * 3 / 4 / 1024);
  console.log(`${path.basename(opt.file)} (${made.from.join('x')}), the ${made.cut[2]}x${made.cut[3]} piece at ${made.cut[0]},${made.cut[1]} -> ${W}x${H} WebP, ${kb} KB, in ${path.relative(ROOT, opt.pack)}${alt ? '' : ' (no --alt: say what it shows)'}`);
})().catch(e => fail(e.message));
