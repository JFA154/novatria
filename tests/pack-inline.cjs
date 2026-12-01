#!/usr/bin/env node
'use strict';
/* Wave 37, Creator Mode: copies packs/low-water.json, the source of truth
   for the built-in story (the owner: "convert Low Water to a JSON so it can
   be used as a story pack. No hard coded story allowed."), into index.html
   as the inert <script type="application/json" id="pack-low-water"> element
   between the BEGIN and END PACK markers, so the game still runs from
   file:// with no build (plan decision A). The file is first re-formatted
   with tests/pack-format.cjs; when that changes it, the file is rewritten
   and the run says so. Idempotent.
   Wave 41: the Hollow (packs/hollow.json), the story New game plays by
   default, is inlined the same way as id pack-hollow between its own
   BEGIN PACK hollow and END PACK hollow markers, just after Low Water's
   block (the first run adds the block there).
   Usage: node tests/pack-inline.cjs          (rewrites the blocks)
          node tests/pack-inline.cjs --check  (exits 1 when a block and its file differ)
   The tests/cast-doc.cjs --check precedent: CI runs the check. */
const fs = require('fs');
const path = require('path');
const { format, parse } = require('./pack-format.cjs');

const ROOT = path.resolve(__dirname, '..');
const FILE = process.env.VALIDATE_FILE ? path.resolve(process.env.VALIDATE_FILE) : path.join(ROOT, 'index.html');
const PACKS = [
  { id: 'low-water', begin: '<!-- ===== BEGIN PACK low-water ===== -->', end: '<!-- ===== END PACK ===== -->' },
  { id: 'hollow', begin: '<!-- ===== BEGIN PACK hollow ===== -->', end: '<!-- ===== END PACK hollow ===== -->', after: 'low-water' }
];
const CLOSE = '</script>';
const check = process.argv.includes('--check');

function fail(msg) { console.error('pack-inline: ' + msg); process.exit(1); }

let html = fs.readFileSync(FILE, 'utf8');
let changed = false;
for (const P of PACKS) {
  const file = path.join(ROOT, 'packs', P.id + '.json');
  const OPEN = '<script type="application/json" id="pack-' + P.id + '">\n';
  const raw = fs.readFileSync(file, 'utf8');
  let pack;
  try { pack = parse(raw); } catch (e) { fail(path.relative(ROOT, file) + ' is not valid JSON: ' + e.message); }
  const text = format(pack);
  if (text !== raw) {
    if (check) fail(path.relative(ROOT, file) + ' is not in canonical format; run node tests/pack-inline.cjs');
    fs.writeFileSync(file, text);
    console.log('re-formatted ' + path.relative(ROOT, file) + ' (it differed from format())');
  }
  // format() writes every "</" as "<\/"; a pack that still holds one cannot be inlined.
  if (/<\/script/i.test(text)) fail(P.id + ': the pack text contains "</script"');
  const want = P.begin + '\n' + OPEN + text + CLOSE + '\n' + P.end;
  let a = html.indexOf(P.begin);
  let b = html.indexOf(P.end, a);
  if (a < 0 && P.after && !check) {
    // The first run: the block goes just after the block it follows.
    const prev = PACKS.find(x => x.id === P.after);
    const pa = html.indexOf(prev.begin);
    const pe = html.indexOf(prev.end, pa);
    if (pa < 0 || pe < 0) fail(path.basename(FILE) + ' has no ' + prev.id + ' block to put the ' + P.id + ' block after');
    const at = pe + prev.end.length;
    html = html.slice(0, at) + '\n' + want + html.slice(at);
    changed = true;
    console.log('pack ' + P.id + ': added and inlined ' + Buffer.byteLength(text) + ' bytes');
    continue;
  }
  if (a < 0 || b < a) fail(path.basename(FILE) + ' has no "' + P.begin + '" ... "' + P.end + '" block');
  if (html.indexOf(P.begin, a + 1) >= 0 || html.indexOf(P.end, b + 1) >= 0) fail('the ' + P.id + ' pack markers must appear exactly once');
  const have = html.slice(a, b + P.end.length);
  if (check) {
    const inner = have.slice(have.indexOf('>', P.begin.length) + 1, have.lastIndexOf(CLOSE));
    if (/<\/script/i.test(inner)) fail('the inlined ' + P.id + ' block contains "</script" inside the JSON');
    if (have !== want) fail('the inlined pack in ' + path.basename(FILE) + ' differs from ' + path.relative(ROOT, file) + '; run node tests/pack-inline.cjs');
    console.log('OK pack ' + P.id + ': ' + Buffer.byteLength(text) + ' bytes inlined');
    continue;
  }
  if (have === want) console.log('pack ' + P.id + ': already inlined, ' + Buffer.byteLength(text) + ' bytes');
  else {
    html = html.slice(0, a) + want + html.slice(b + P.end.length);
    changed = true;
    console.log('pack ' + P.id + ': inlined ' + Buffer.byteLength(text) + ' bytes into ' + path.basename(FILE));
  }
}
if (changed) fs.writeFileSync(FILE, html);
