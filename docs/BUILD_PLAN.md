# Build plan: One-Town Text RPG

Read SPEC.md first (the game design, authoritative), then docs/API_NOTES.md
(authoritative for every Claude API call), then this file (how the build is
organised and the shared data contract).

## Deliverable and hard constraints

- One file: `index.html` at the repo root. Inline CSS and vanilla JavaScript.
  No build step, no framework, no bundler, no backend. Opening the file from
  disk must work (`file://`), so no module scripts and no fetches of local files.
- Script organised into clearly delimited sections, one per module. Since
  wave 37 (Creator Mode) the story is not script at all: the built-in story
  pack is an inert `<script type="application/json" id="pack-low-water">`
  element (`packs/low-water.json`, inlined by `tests/pack-inline.cjs`), then
  the style guides and example turns (the engine's narration defaults), then
  modules `Pack`, `PackRules` (with `PackConsent`, `PackBudget`,
  `PackImport`, `PackConvert` after it), `Rng`, `Dice`, `Cards`, `Tables`,
  `State`, `Rel`, `Town`, `World`, `Style`, `Api`, `Upgrade`, `Pipeline`,
  `Storage`, `UI`, `Creator`, `Commands`, `App`. Before wave 37 the order
  began with the content constants `TOWN_DATA`, `TABLES`, `BACKGROUNDS`,
  `FLAWS`, `LOOSE_ENDS`, `GRUDGE_TEMPLATES`, `FAVOUR_TEMPLATES` (historical
  names; now the pack's `world` and `player`). Each module starts with a
  banner comment: `// ===== Module: State =====`.
- Expose every module on `window.Game` (`Game.State`, `Game.Dice`, ...) so
  Playwright tests can drive the engine with `page.evaluate`. Also expose
  `Game.state` (the live state object, read-only by convention) and
  `Game.town` (the running game's town: a working copy of its pack's
  `world`; before wave 37, the loaded `TOWN_DATA`).
- Only one Google Font (Literata), loaded with a `<link>`; fall back to
  Georgia. Nothing else external. The font will not load in this sandbox and
  that is fine.
- Strict mode, no globals besides `Game`. No `innerHTML` with
  unescaped model output or player input: build DOM nodes or escape text.

## Repository layout

```
index.html          the game
SPEC.md             the design spec (do not edit)
docs/API_NOTES.md   Claude API wire format (do not edit)
docs/BUILD_PLAN.md  this file
docs/CAST.md        the cast roster, written by tests/cast-doc.cjs (never by hand)
docs/CREATOR_GUIDE.md  how to write a story pack; its field list written by tests/guide-doc.cjs
packs/              story packs: low-water.json (the built-in story, inlined into index.html) and starport.json (a sample to import)
docs/notes/         one file per area of the 30 Oct 2026 review fixes (direction change 10)
content/            staging area for authored data; deleted once inlined
tests/              Playwright scripts, CommonJS (.cjs), run with plain node
tests/run.cjs       runs every tests/*.test.cjs file, exits non-zero on failure
.github/workflows/  tests.yml: tests/run.cjs on every push and pull request
README.md           how to play, how to put in the key, how to run tests
```

Tests use the Playwright that is preinstalled in this sandbox:
`const { chromium } = require('playwright'); const browser = await chromium.launch();`
Do not run `npx playwright install` and do not add a `package.json`
dependency on Playwright. Open the game with
`page.goto('file://' + path.resolve('index.html'))`. Test on two viewports:
1280x800 and 375x740. Fail a test on any uncaught page error (`page.on('pageerror')`).

## Shared data contract

**Since wave 37 (Creator Mode) the contract's home is the story pack format.**
A pack's `world` is what this section calls `TOWN_DATA`, `world.tables` is
`TABLES`, and `player` holds the character creation data; the format's
definition is `Pack.SCHEMA` in `index.html` (which the editor's forms and
the validator both read), and every field, with an example, is listed in
`docs/CREATOR_GUIDE.md` ("Every field", generated from it by
`tests/guide-doc.cjs`). The subsections below are kept as the contract's
history and for the effect-ops table, which is still the reference for each
op's fields; where they and `Pack.SCHEMA` differ, the schema is right.

All ids are lowercase slugs with a type prefix: `loc_`, `npc_`, `fac_`,
`thr_`, `seed_`, `rum_`, `item_`, `cond_`, `bg_`. Ids never change.

### TOWN_DATA (historical name; now the pack's `world`)

```js
const TOWN_DATA = {
  name: "...",                      // the town's name
  setting: "...",                   // one paragraph, shown on the title screen
  startLocationIds: { gate: "loc_...", docks: "loc_..." },
  calendar: { season: "autumn", startDate: "2026-10-08" },  // day 1; weekdays and dates follow (direction change 10)
  locations: [{
    id, name, type,                 // type: tavern | market | docks | temple | manor | smithy | watch | slum | road | ...
    description,                    // two sentences
    exits: ["loc_..."],             // symmetric: if A lists B, B lists A
    npcIdsBySchedule: { morning: [], afternoon: [], evening: [], night: [] },
    discovered: true,               // town places true; a cast member's home (house, trailer,
                                    // apartment, farm) false until someone tells the player
    closed: false,                  // set true by a clock effect; still exists
    closedOn: ["Sunday"]            // optional: weekday names it is shut (State.isClosed)
  }],
  npcs: [{                          // the whole cast, written by hand (direction change 8): 41 here,
                                    // plus the away and the dead (presence, direction change 9)
    id, name, pronouns, role, factionId,  // factionId may be null; role never just "man" / "woman"
    tags: ["lender", ...],          // free-form, used to link loose ends (see LOOSE_ENDS)
    look, voice,                    // one line each
    personality: ["trait", "trait"],
    goal, secret,
    attitude: 0,                    // -100..100; in a game the stored alias of liking (rel.w), rewritten
                                    // after every change; a direct write to it holds (wave 26)
    relations: [{ npcId, relation }],  // "npcId is this person's relation", written on both sides
    home: "loc_...",                // where they live; they are there in at least one phase
    memories: [],                   // { turn, text, weight: 1|2|3 }; in a game an event's memory also keeps
                                    // event, d (what it did to each track), decay, settled (wave 26)
    alive: true, knownToPlayer: false,
    status: "free",                 // free | arrested | gone | dead
    awayOn: { days: ["Monday", ...], phases: ["morning", "afternoon"], where: "at the county school in Clayburn" }
                                    // optional: nowhere in town on those days and phases (State.npcsAt)
    // start: { trust?, fear? }     // optional (read since wave 26, written from wave 28): overrides the start
    // secretWeight: 2              // optional (wave 29): 1..3, how heavy their secret is to hold over them
    // leverageKeys: ["cash book", "pawn sales"]  // optional (wave 29): a narration shows the secret with 2 of them
    // mattersTo: ["npc_..."]       // optional (wave 29): whom the telling would hurt them with
    // whenTold: { memory?, crime?, inquiry?, news? }  // optional (wave 29): what telling the police does
    // canRaise: 100                // optional (wave 29): what they can pay for silence (0..1000; three above 100
                                    // at most; 0 for anyone under 18)
    // mercenary: true              // optional (wave 29): money counts double on liking, blackmail half; names prices
    // rel                          // never written by hand: in a game, how they feel about the player
                                    // (Town.instantiate, Rel; wave 26): { v, start, everyday, fix, today,
                                    // days, recent, asks, owed, w, t, f, k, s, net, levFear, bands }; tracks
                                    // liking w, trust t, fear f, knows-you k, spark s, plus owed favours
  }],                               // everyone is in npcIdsBySchedule in every phase
  offstage: [{ name, about }],      // optional: people the story names who never appear
  factions: [{
    id, name, goal, methods,
    clocks: [{                      // 2 or 3, run in sequence
      label, segments: 6, filled: 0,  // segments 4 to 10 (police 5, Sturdivant 6, Night Run 8)
      odds,                         // optional, here or on the faction: lowest d6 that fills (default 5)
      onComplete: { text: "...", effects: [ /* effect ops, below */ ],
                    requires, alt } // optional; see "requires and alt" below
    }],
    activeClock: 0,                 // index into clocks; -1 when all done
    relations: { "fac_x": -50 }
  }],
  threads: [{ id, title, summary, status: "open", knownToPlayer: false, linkedIds: [],
              reward: "charm" }],   // optional: the stat its first resolution raises
  seeds: [{
    id, cause, effect,
    trigger: { type: "day" | "location" | "npc" | "clock", value },
    //  day → integer day; location → "loc_..." or a list of them (any);
    //  npc → "npc_..." or a list; clock → "fac_x:3"
    notBeforeDay,                   // optional
    effects: [],                    // optional: effect ops applied when it fires
    requires, alt,                  // optional; see below
    fired: false, hidden: true
  }],
  rumours: [{ id, text, true: true, sourceNpcId, heard: false,
              tellerIds: ["npc_..."],  // at least two people besides the source who can tell it
              threadId, factionId,     // optional: the thread it reveals when heard; whose people know it
              leverageOver }],         // optional (wave 29): a true rumour that is leverage over that person
  romance: [{ npcId, open: true, sparkRate: 1.0, opensAt: { knows: 10 }, faithful: false }],
                                    // wave 29: who can be interested in the player (adults only; anyone
                                    // not listed never has spark above 0); the twelve of design Appendix E
  ties: [{ from, to, kind?, w, t, hidden?, revealedBy?: { rumours?, flags? }, why? }],
                                    // wave 31: how people feel about each other beyond their relations
                                    // (every relation is a tie both ways already); an entry sets one side's
                                    // liking and trust, or adds a tie (lover, enemy, payer, other); hidden
                                    // needs revealedBy; one entry a direction (design Appendix B)
  secretTies: [{ secretOf, learnedBy, ties: [{ from, to, w?, t? }], why, seed?: { effect, dayOffset } }],
                                    // wave 32: what telling learnedBy secretOf's secret does between people
                                    // (design Appendix C); one entry a secret and a listener
  events: [{                        // town events (World.fireEvents): the council meeting
    id: "evt_...", day, phase, locationId, title,
    attendees: ["npc_..."],         // optional: free people there for that phase
    branches: [{ when: { flagsSet?, flagsUnset?, clockAtLeast?: { fac_x: n }, npcFree?,
                         attitudeAtLeast?: { npc_x: n }, obligationStatus?: { obl_id: "met"|"missed" },
                         relAtLeast?: { npc_x: { liking?, trust?, fear?, knows? } },  // wave 30: every track named
                         relBelow?: { npc_x: { liking?, trust?, fear?, knows? } } },  // holds (spark not readable)
                 text, effects }],  // the first branch whose when all holds
    default: { text, effects }
  }],
  epilogue: { onDay: 21, orFlagsSet: [], branches, default }  // the same branch shape, no place
};
```

`requires` and `alt` (on a seed or a clock's `onComplete`): `requires: {
npcFree?: [npcIds], npcAt?: { npcId: locationId }, flagsSet?: [keys],
flagsUnset?: [keys], obligationOpen?: [ids] }` (World also reads
`obligationStatus`, `clockAtLeast`, `attitudeAtLeast`, since wave 5
`attitudeBelow` and `threadOpen`, and since wave 30 `relAtLeast` and
`relBelow` there), `alt: {
text, effects? }`. When it fires and `requires` does not hold, the `alt`
text and effects are used instead; with no `alt` it fires as a logged no-op.
`clockAtLeast` counts every segment the faction has filled across its
clocks. Every completion and every event branch is town news.

Effect ops (applied by `World.applyEffects` through `State.apply`):

| op | fields | result |
|---|---|---|
| `closeLocation` | `locationId` | `closed = true`; narrator told it is shut |
| `openLocation` | `locationId` | `closed = false` |
| `npcStatus` | `npcId`, `status` (`arrested` / `gone` / `dead` / `free`), `by?` (wave 31: the officer, tagged police) | sets status; `dead` also sets `alive = false`; `arrested` moves them to the watch house in every phase, and (wave 31) turns their family in town against the officer (`by`, else the police head: a tie-log line of liking and trust -20); `gone` removes them from all schedules |
| `npcMove` | `npcId`, `locationId`, `phases` (array or `"all"`) | rewrites that NPC's schedule |
| `attitudeDelta` | `npcId`, `delta` | clamped to -100..100 |
| `priceMultiplier` | `factor` | `state.flags.priceMultiplier *= factor` |
| `openThread` | `thread` (full thread object) | adds it |
| `threadStatus` | `threadId`, `status` | open / resolved / failed |
| `addRumour` | `rumour` (full rumour object) | adds it |
| `plantSeed` | `seed` (full seed object) | adds it |
| `factionRelation` | `a`, `b`, `delta` | symmetric |
| `setFlag` | `key`, `value` | `state.flags[key] = value` |
| `reputationDelta` | `key` (`town` or a faction id), `delta` | clamped -100..100 |
| `playerGold` | `delta` | gold clamped at 0 (a loss beyond cash takes what there is) |
| `playerHp` | `delta` (-3..+3), `allowDefeat?` | never below 1 unless `allowDefeat: true` |
| `giveItem` | `name`, `notes?`, `qty?` | stacks on a carried thing of that name |
| `takeItem` | `name` (or `id`), `qty?` | by name, any case; a no-op when not carried |
| `addCondition` | `name`, `effect` (`"-1 might"`), `days` (0..30) | `untilDay = day + days` |
| `banFrom` | `locationId`, `days` (0..60), `byNpcId?` | `state.bans` gets `{ locationId, untilDay, byNpcId? }`; `State.isBanned` |
| `playerPrice` | `factor`, `days` (0..60) | `flags.playerPriceMultiplier` (0.25..4) until `flags.playerPriceUntilDay`; `Tables.price` multiplies by it |
| `addMemory` | `npcId`, `text`, `weight` (1..3), `act?` (`"own"`) | the memory path; a no-op for the dead; someone living elsewhere still remembers; `act: "own"` (wave 6): what they did to the player, which starts no grudge |
| `clockAdjust` | `factionId`, `delta` (-2, -1, 1, 2) | the running clock, clamped, no completion check; a no-op with no running clock |
| `threadUpdate` | `threadId`, `summary?`, `status?`, `knownToPlayer?` | status through `setThreadStatus`; a resolved thread never moves |
| `addObligation` | `kind`, `npcId`, `text`, `amount?`, `dueDay?` or `dueOffset?`, `itemName?`, `onMiss?`, `onMet?`, `id?`, `leverageId?`, `missText?` | see Game state; one open per (kind, npcId); a blackmail with `leverageId` (wave 29) is that record's demand: met, the record paid in the same step and `paid_silence` for `paid_back`; missed, spent and told; lapsed in a standoff |
| `settleObligation` | `id`, `status` (`met` / `missed`), `how?` | runs `onMet` / `onMiss` once; a no-op if already settled |
| `obligationPaid` | `id`, `amount`, `take?` | credits money toward a debt or blackmail (at most what is still owed); `take: true` takes it from the player's cash first and credits what it took; paid in full it is met (wave 5), except inside that obligation's own `onMiss`, where it only credits (wave 6) |
| `addNews` | `text`, `factionId?`, `public?` (default true), `epilogue?` | pushes `{ day, phase, text, factionId, public, seen: false, epilogue? }`; keeps the newest 60 |
| `socialEvent` | `npcId`, `event` (one of `Rel.EVENTS`, the engine's rows too), `text` (what they would remember), `weight?`, `act?`, `aboutId?`, `private?`, `leverageId?`, `d?` (a part of the row, whole numbers within ±50), `decay?`, `secondhand?`, `scale?` (0.1..2) | wave 26: planned by `Rel.applyEvent` (traits, repeats, bounds), written by State: a typed memory or an everyday change, what it settles, owed favours; spark above 0 refused for anyone it cannot move for; a no-op for the dead |
| `owedSettle` | `npcId`, `dir?` (1: they owed the player; -1: the player owed them; omitted: both) | wave 29: the favours owed that way cleared ("<Name> is square with you.") |
| `leverageSet` | `id` (a `lev_` record, or `"{leverageId}"` in a template), `status?` (along `Rel.LEV_NEXT`), `aware?`, `playerKnows?`, `demand?`, `use?`, `knownBy?` (ids or `"mattersTo"`), `tell?`, `hidden?` | wave 29: a leverage record's change; `tell` with a spent record over the player gives each new knower `told_anyway`; a change the record cannot make is a no-op |
| `tieDelta` | `fromId`, `toId`, `w?`, `t?` (whole numbers within ±100), `known?`, `why` (80 at most) | wave 32: a turn-stamped line on `fromId`'s tie to `toId` (made if the game lacks it); `known: true` makes a hidden tie known; a clock's completion may carry one besides its five ops |
| `propagate` | `npcId` (or `"{npcId}"` in a template), `event` (one that travels: not `Rel.STAYS`), `factor?` (0.1..2), `via?` (`now`, `overnight`, `morning`, `meet`), `text?` | wave 32: `Rel.propagate` from that person along their ties as if the event had been done to them, one hop: queued as hearsay by each tie (or `via`), or `now` heard at once; the grudge templates' gossip ([7], [8], [11]) |

`State.EFFECT_OPS` is the list (33 with `placeItem`, `obligationPaid`, `socialEvent`, since wave 29 `owedSettle` and `leverageSet`, and since wave 32 `tieDelta` and `propagate`),
and the pack validator reads it directly (before wave 37,
`tests/validate-town.cjs` kept a copy in `OPS`). Wave 27's
`relSettle`, `relTurn`, `relAsk` and `relStart` are engine-only keys of
`State.apply` (like `relSet` and `relDay`), not effect ops: content never
writes them. `socialEvent` also takes `public?` from content (it made news:
the town's reputation moves by the event's row) and, from the engine,
`fight?`, `witnesses?` and `rep?`. Placeholders
`{npcId}`, `{npc}`, `{playerName}` (also `{player}`, `{witnessId}`,
`{witness}`, `{place}`, and an obligation's own `{obligationId}` in its
`onMiss` and `onMet`) are filled by
`World.fillEffects` before `State.apply`, which refuses an id that still
starts with `{`. In content they appear only in loose ends and templates.

### TABLES (historical name; now the pack's `world.tables`)

```js
const TABLES = {
  npc: { firstNames: [30], occupations: [30] },   // read by the person matcher only; nothing makes a person
  location: { types: [15], details: [20], problems: [15] },
  items: { goods: [40 of { name, price, kind }], trinkets: [20] },
                                    // kind: good | service | drink | food; only goods are carried;
                                    // a service named "Night at ..." is a paid night (State.restQuality)
  complications: [20 of { text, tiers, kinds, needsPerson?, notDay1?, effects? }],
                                    // tiers: partial | failure | both; kinds: social | physical | stealth | any;
                                    // needsPerson: only with someone present, who is {witness}
  weather: { spring: [6], summer: [6], autumn: [6], winter: [6] }
};
```

### Character creation data

```js
const BACKGROUNDS = [{            // exactly 6
  id: "bg_...", name, blurb,       // blurb: one sentence
  stats: { might, wits, charm, stealth },   // each -1..3, total 3
  gold, items: [{ id, name, qty, notes }],  // 3 items, one of them a "Prepaid phone"
  arrival: "gate" | "docks",
  hook: { npcId, text: "...{player}...", dayOffset: 0 | 1,
          trigger: { type: "npc" | "day" | "location", value } }
                                    // planted at creation as seed_bg_<id>: the person brings
                                    // the background a first job or question
}];
const FLAWS = [ "...", ... ];      // 8 one-line flaws
const LOOSE_ENDS = {               // keys: debt, enemy, secret, lost, promise
  debt: {
    label: "A debt",
    options: ["I owe someone money", ...],     // 3 presets, editable
    link: { tag: "lender", optionTags: ["lender", "collector", "bookie"] },
                                               // bind to a free cast member with the option's tag,
                                               // else the tag, else anyone free; never a new NPC
    seed: { dayOffset: [3, 4], effect: "...{npc}..." , trigger: "day" },
    obligation: { kind, amount?, dueOffset, text, itemName?, onStart?, onMiss: [], onMet: [] },
                                               // the kind's default (also for words the player typed)
    obligations: [ /* one per option, lined up with options, same shape */ ]
                                               // copied onto the seed as an addObligation effect,
                                               // dueDay = the day it fires + dueOffset; onStart is
                                               // applied when the loose end is tied (the letter)
  }, ...
};
const GRUDGE_TEMPLATES = [{        // 14
  effect: "...{npc}...", dayOffset: [2, 5],
  effects: [ /* effect ops, applied when it fires */ ],
  public: false,                   // true: town news
  forTags: [], notForTags: [],     // optional: who can hold it (tags, plus elderly/teen/police from age and role)
  about: ["theft"]                 // optional (wave 6): the offences it answers (violence, theft, insult)
}, ...];
const FAVOUR_TEMPLATES = [ /* 12, the same shape */ ];
const GOAL_PRESETS = [ "...", ... ];  // 6 goal suggestions, 140 characters at most; on Game.data
```

Obligation ids are `obl_<kind>_<npc id>` with the full id (`obl_debt_npc_curtis`),
`_2`, `_3` for later ones; the council meeting and the epilogue read them.

### Game state

Exactly SPEC.md section 3, plus:

```js
state.flags = { priceMultiplier: 1, weather: "..." };   // also season, playerPriceMultiplier,
                                    // playerPriceUntilDay, lodgingPaidUntilDay, epilogueShown
state.time = { day: 1, phase: "morning", shorts: 0 };   // 3 shorts = one phase; late, noSleep and
                                    // instants (6 instants = a short) are kept only while set
state.meta = { seed, turn, createdAt, townName, townVersion: 1, lastRollKey: null };
                                    // lastRollKey: the retry locks, keys joined by ";"
state.player.storyPoints // 0..3
state.player.obligations = [{ id, kind: "debt"|"blackmail"|"promise"|"errand"|"lodging",
  npcId, text, amount, dueDay, itemName, status: "open"|"met"|"missed"|"lapsed",   // lapsed (wave 29): can no longer be
  onMiss: [], onMet: [], createdTurn, createdDay }];
state.player.progression = [{ turn, day, threadId, gain }];   // a thread's first resolution
state.news = [{ day, phase, text, factionId, public, seen, epilogue? }];   // newest 60
state.bans = [{ locationId, untilDay, byNpcId? }];
state.eventsFired = ["evt_..."];
state.fight = { npcId, hits, day, phase, locationId };   // the Pipeline's, inside the turn
npc.hurtUntilDay                    // knocked down: at home every phase until then
state.leverage = [{                 // wave 26 (empty), filled since wave 29: who has something on whom
  id: "lev_hollis_1", holder: "player" | "npc_...", over: "npc_..." | "player",
  about: { kind: "secret" | "seen" | "loose_end" }, text,   // text: 120 at most, never the secret field
  weight: 1..3, since: { day, turn, via }, aware, playerKnows,
  status: "held" | "used" | "paid" | "spent" | "void",      // only along Rel.LEV_NEXT; paid is final for demands
  log: [{ turn, day, status }], demand?: { amount, dueDay, turn, obligationId?, paid?, paidDay? },
  uses: [{ turn, day, event }], knownBy: [{ npcId, turn }], mattersTo: ["npc_..."], key? }];
state.known = { secrets: {} };      // wave 26 (empty), filled since wave 29: each secret the narrator was given,
                                    // { npcId: { turn, day, how: roll | trust | fear | rumour } }
state.meta.rulesVersion             // 10 since wave 31 (Upgrade.MIGRATIONS); npc.rel.migrated: 9 once a person
                                    // has been through version 9 (every memory typed: event and d)
state.ties = { "npc_mavis>npc_dewayne": {   // wave 31: one person's tie to another (what B is to A)
  kind,                             // spouse, child, parent, sibling, friend, boss, employee, lover, enemy, fellow, ...
  base: { w, t }, log: [{ turn, day, w, t, why, seen? }],   // liking and trust: base + the log (8 at most)
  w, t,                             // the cache of base + log
  hidden, known, knownTurn?, revealedBy?, why? } };
state.hearsay = [{                  // wave 31: the news of the player on its way along a tie (60 at most)
  id, npcId, aboutId, src, event, d, factor, via: "overnight" | "morning" | "meet",
  dueDay, duePhase, expires, turn, hidden, deliveredTurn?, untold?, settle?, own?, ev? }];
npc.memories[i].seen                // wave 30: false for a line planted where the player has not seen them
                                    // since; the card keeps it back until state.seen[id].turn passes its turn
```

### Map

Optional. `world.map` (`TOWN_DATA.map` before wave 37) and each location's `map` draw the town map at the
top of the Places tab (`UI.renderMap`, an inline SVG; numbers are viewBox
units):

```js
TOWN_DATA.map = {
  width: 360, height: 300,             // the viewBox
  river: "M0,226 C...",                // optional: SVG path of the river's centre line
  riverWidth: 34,                      // optional (default 34)
  riverLabel: { text, x, y, rotate },  // optional; rotate in degrees
  bridges: ["M266,216 L270,266"],      // optional: crossings drawn over the river (a truss from above)
  roads: ["M264,0 C..."],              // decorative only: plain paths drawn as roads
  labels: [{ text, x, y, anchor }],    // free labels; anchor start | middle | end
  subtitle: "on the Lusk River, pop. 812",  // optional: under the town's name in the title scroll
  scale: { units: 50, text: "half a mile" }, // optional: the scale bar
  areas: [{ name, kind, d, note, height, roofs, label: { x, y, rotate, path } }], // ground: district | woods | pines | fields | hills | cliff | marsh | yard | rock | water | ash | deadwood | paved; label.path: an SVG path the name follows (wave 41); height: a plate's cliff, how far its face runs in (wave 42); roofs: a district's stuff on the lit map, slate | tile | lead | shale | rust | thatch | pale (wave 42)
  ways: [{ kind, d, name }],           // roads: highway | road | street | lane | track | boundary | wall | stair | tunnel | canal; the name is written along it
  marks: [{ kind, x, y, rotate, label }], // small drawings: tree | pine | trees | boat | camp | rock | sign | mailboxes | dock | fish | gate | lamp
  weather,                             // wave 41: ash | snow | rain, drifting over the whole map
  style,                               // wave 42: ink (the default) | plate
  fabric: { buildings: [{ kind, zone, d }], // waves 41, 42: the town house by house: footprints (one SVG path of closed shapes) by kind (house | rich | poor | work | civic | temple | stall) and district (zone: its name)
            trees: [x, y, x, y, ...] }
};
location.map = { x, y, label, anchor }; // label 1-3 words; anchor n | s | e | w: the label's side
```

Wave 40 (the drawn map; the owner: "a really good map, with areas that are highlighted, like a really really good one like dnd, with details", "played on a laptop so optimise accordingly"): the map is inked on parchment, in both themes
(lamp-lit, darker parchment under the dark theme). The ground layer (the
paper, district washes, woods and pines drawn tree by tree in rows, fields
of furrows, hills, a cliff's hachures, the river with its banks lined,
cased roads named along their length, the bridge's truss, the marks, the
compass rose, and on the large map the title scroll and the scale bar) is
built once per town and view and copied after; the places are drawn on
every render, each as a small drawing picked by its `type` (`ART_TYPES`)
and coloured from its own description. A district lights up when pointed
at (a laptop), with a card giving its name, its note and the places known
in it; a place pointed at shows its card and the ways to the places it
connects to. At evening and night the ground darkens and the windows of
open places light up. The expanded map on a laptop zooms (the wheel's
notches or a pinch, + and -, 0, a double click, the zoom buttons) and pans
by dragging; only the places are drawn again for a zoom. M (outside a
field) and the top bar's Map button open and close it. A save of the
built-in town from before the drawn map borrows the built-in pack's
drawing (it is drawing only; the story never reads it).

The ways between places come from `exits` (one per connected pair, a gentle
curve toward open space, never into the river): drawn as roads in a town
without `ways`, else as a red dotted path from where the player is (and an
ink one from a place pointed at), hidden otherwise. Once `world.map` exists,
the pack validator (`tests/validate-pack.cjs`; `validate-town.cjs` before wave 37) wants `map` on every location, inside the bounds,
places at least 28 apart. A place without `map` (made in play, or a town
without map data) goes beside its first mapped exit, else on a grid. People
the player has met show by where they were last seen (`state.seen`). A tap on
another place asks "Go to ...?"; only that chip sends the Do turn "I head to
<place>." through `Pipeline.submit`.

Wave 41 (the Hollow; the owner: "make the game fantasy, like dnd esk ...
inspired by the hunger games and silo, with districts", "instead", the
player an "Outsider", magic "rare and dangerous", districts "all playable,
but very hard to go from one to another", "Surprise me. But i want the map
to be pretty af"): a second story ships in the page, `packs/hollow.json`,
inlined as the element `pack-hollow` (`tests/pack-inline.cjs` handles both
blocks), and is the story New game plays by default (`Pack.defaultId()`,
`settings.selectedPackId`). `Pack.shipped()` and `Pack.shippedPack(id)` read
it (parsed once, frozen); `Pack.selected()` and `Storage.Library` treat it as
built in (listed with Low Water at the top of the Library, the default story first; never put over, removed or reused as an id), and a
save of it resolves to it by hash and never carries it. Low Water stays
`Pack.builtIn()`. Settings from before (no `storyDefault`) still on
`low-water` move to the Hollow once. The suites pin Low Water through
`window.NOVATRIA_DEFAULT_STORY`, set by `tests/helpers.cjs` before the
page's scripts run; `tests/wave41-hollow.test.cjs` opens pages with the
page's own default. The map gains the crater's kinds (above), drawn in the
same ink: a lake with its shore lined and ripples, scree and boulders, grey
ash drifts, bare dead trees, flagstones, crenellated walls, a stair with its
treads, dashed tunnels, canals, gatehouses, lamp posts whose glow
(radial gradients in `.map-glows`) comes up at evening and night, a shadow
under a cliff, district names along an arc (`label.path`), drifting ash in
two depths (`.map-weather`, no motion under reduced motion), and twenty-odd
new buildings in `placeArt` (spire, court, fort, chamber, tavern, mine,
rockfall, shanty, drain, pumphouse, weir, bathhouse, cistern, forge,
glassworks, lamphall, ashhall, library, market, granary, field, temple). The
pack validator's name check reads a story's own words too
(`setting.locale.nameAllow` and `brandPhrases`, and `world.offstage`), so a
story can say "the Covenant" and "the Tithing" in its prose.

The Hollow's map is then drawn house by house (the owner, of the first
crater: "Map is still not to my liking, that's why i wanted you to use dnd
api or something. It doesn't hit"). `world.map.fabric` holds a town's
fabric as a few long SVG paths: the built ground (`blocks`), `yards`,
`parks`, `streets` by width, `buildings` by kind and `trees` as x, y pairs.
`UI.drawFabric` draws it batched (a path to a part and a kind: the whole
town in under thirty nodes) between the ground and the district washes,
which then lie over the houses faint (`.map-base.has-fabric`; the dashed
district edges show only when pointed at): the blocks, the yards, the
parks, the streets as lanes (the wide ones cased), every footprint's shadow
in one path, the roofs by kind, the ridge of each four-sided roof, the trees
with their shadows, and a few windows (`.mf-lights`, returned beside the
lamp glows and drawn over `.map-night`) lit at evening and night. It is in
`STATIC_MAP_KEYS` (never in a save), the mention pass skips it, and
`engine.map` checks its paths and its trees' pairs. The Hollow's fabric is
a SettleMaker 4.0.0 city (GPL-3.0, a TypeScript port of watabou's
TownGeneratorOS): `generateSettlement({ name: 'The Hollow', population:
6000, engine: 'city', biome: 'tundra', citadel: false, walls, plaza,
temple, shanty, capital, trade: true, port: false, roadBearings: [],
coastlineGeometry: [the Black Mere] }, { seed: 21 })`, run offline outside
the repository; a converter scaled it into the crater (the floor's edge at
186 m), grouped its wards into the seven districts by angle round the
central square (the Spire within 47 m), merged their outlines, put walls
where two districts meet inside the city wall and a gatehouse on one main
street for each pair, kept every building, street, yard and park inside the
crater (classed by district and use), seated each place near its old spot on
a cleared plot, and named the districts round the rim. Only the geometry
ships; the generator's code and artwork do not.

Wave 42 (the owner, of that map: "i like the layout but graphics is bad",
"do not keep anything from the old drawing, do it from scratch", "there is
a lot of stuff going on and it doesn't make it look good", "make it have 2d
and 3d, 3d will look beautiful, not basic and not too much", "More
impressive!"): the Hollow's map keeps its plan and nothing of its drawing.
`world.map.style: "plate"` hands the whole base to `UI.plateBase`, and a
plate with a town on it (`fabric`) is drawn **lit** where WebGL is to be had
(`UI.litMap`: `MW.can()`, once; `window.NOVATRIA_NO_GL` or a lost context
gives the plain plate).

- **The lit town (`MW`, in the UI module; WebGL 1 by hand, no libraries).**
  `MW.load(key, make)` builds one world from the map's own data and keeps it
  until the key changes (the story, the town, its size, its counts):
  one mesh (15 floats a point: place, normal, colour, a wall's window grid
  or a roof's courses, and a material with a random, a district and a
  "how lit"); the ground and the crater in one skin from a height function
  (`ground(x, z)`: the floor, a sheer face, two broken benches, gullies, the
  ash lands beyond, and the breach where a `rockfall` place stands; the wall
  stands `height` times three); every `fabric.buildings` footprint as walls
  and a roof (pitched on four sides, hipped otherwise; height by kind, stuff
  by the district's `roofs`: `TONES`); the trees; `wall` ways with merlons
  and a tower at each turn; `gate`, `lamp` and `boat` marks; a `stair` laid
  on the rock; `water` areas triangulated; and for each place a building of
  its own kind (`LM`: the plate's glyph keys, `PT_KEYS`), stone with a red
  roof. Two maps are painted on 2D canvases and sampled by where a point
  stands: the ground's colours (district tints, worn ground round every
  house, paved squares, tracks, the dark every building sits in, the mere's
  bed) and the lamplight (every lamp, door light, forge and the ward, added
  up). The lamps themselves are point sprites; ash is 900 falling points.
- **The light.** `SKY[phase]` (morning, afternoon, evening, night) gives the
  sun's bearing and height, its colour, the sky's and the ground's, the
  haze, how many windows are lit, how strong the lamps and the ward. The sun
  keeps to the north of the sky so that from above the light falls from the
  top and the crater reads as a hollow. A 2048 shadow map (depth packed into
  RGBA, nine taps) is drawn once for each part of the day. The main shader:
  hemisphere light, the sun with its shadow, lamplight from the painted map
  (falling off with height), the ward as a point light, windows counted out
  on each wall and lit by a hash against the hour, strata and fluting on the
  rock with ash on its ledges, water with a rippled normal that mirrors the
  sun, the ward and the lamps. Then the print: what glows is spread (two
  blurs), the tones are set (a filmic curve, a cool shade, a vignette, a
  little grain), and in 3D the far and the near go soft.
- **2D.** The kept canvas (`canvas.mw-canvas`, `aria-hidden`) is the first
  child of `.map-canvas`, under the SVG, which keeps only what lies over the
  picture (`plateBase(..., lit)`: the districts to point at, their names
  round the rim, the title, north and the scale, the tunnels; `litArt` gives
  each place a pin the same size at every zoom, and its building's box for
  the name). `UI.litTick` (one `requestAnimationFrame` loop, begun by
  `litKick` from `renderMap`, ended when the canvas leaves the page) sets
  the canvas over the part of the sheet the view shows (80px more each way,
  never more than four million points), works out that part in map units
  from the SVG's viewBox, and draws: at once when anything changed, and
  every third frame otherwise for the lamps' flicker and the water. A
  district pointed at lights its roofs (`MW.S.hot`).
- **3D** (`UI.model3d`, the expanded map's second view; `.map-view-btn`):
  the same canvas on a stage (`.map-3d`), a camera that comes down from
  straight above and then turns slowly until touched (`LIT.goal`, eased), a
  drag to turn, the wheel, a pinch, + and - to come nearer, Fit to begin
  again. The near wall sinks out of the eye's way (in the vertex shader),
  the ward has a beam, where the player stands a thin gold light. The
  places' names are buttons set over their buildings each frame
  (`litLabels`; the nearer hides the further where they would cross; a name
  pressed is `mapTap`, and the chip is the map's).
- **Slow machines.** Frames that come late make the picture smaller
  (`LIT.q`), then still (`LIT.still`: drawn only when something changes);
  reduced motion is still from the start, and 3D then neither swoops nor
  turns by itself.
- **The plain plate** (no WebGL): `plateBase` draws the same plan in one ink
  (`plateCrag` the crater as a hatched ring with its shadow, `drawFabric`
  the buildings as solid shapes by kind and district, `plateWays`,
  `plateMark`, `plateArt` each place's plan in the second ink), dark on bone
  paper by day under the parchment theme and pale on black after dark and
  under the dark theme. `fabric` lost its `blocks`, `yards`, `parks` and
  `streets` (the buildings alone draw the town; the streets are the ground
  between them) and its buildings gained `zone`.
- `Game.UI.mapLit` (tests): whether the lit map is on, its view, its camera
  and `sample()`, the brightness of the picture drawn now.

`State.apply(diff)` is the only writer. It accepts the bookkeeper's
`record_changes` shape (SPEC.md section 10) plus an `effects` array of the
ops above. It returns `{ applied: [...], rejected: [{ path, reason }] }` and
pushes rejections to the debug console. Every number is clamped, every id
checked, per SPEC.md section 10 "Validation in State.apply()". The
bookkeeper's diff comes with `{ source: 'model', present: [npcIds],
rollSuccess, attacked }` and is held to one turn: `goldDelta` +500 (a spend held only by the cash carried, wave 24), `hpDelta`
±3 and never from above 0 to 0 unless `attacked` and the roll failed, two
things carried, one seed, conditions of three days at most, and items refused
when their payment was. `record_changes` gains `npcFates: [{ npcId, status:
'arrested'|'gone'|'dead'|'hurt' }]` (someone present, one a turn, all but
`hurt` only after a roll that succeeded; `hurt` sets `hurtUntilDay = day +
2`), `memoriesSettled: [{ npcId, text }]` and `obligationsSettled: [id]`. A
debt or blackmail is also met by a `goldDelta` that hands over the amount
with the person present, an errand by an `itemsLost` of its `itemName`. The
result adds `progressed` and `settled`. Since wave 28 the bookkeeper's
people are `socialEvents: ["npc_id event[ npc_about][ private]: the
memory"]` (`Api.socialFromWire` makes `{ npcId, event, aboutId, private,
text }`) in place of `attitudeChanges`, `newMemories` and
`memoriesSettled` (still read when sent): 22 events it may name, checked
for presence and their preconditions (`Rel.wireEvent`), at most two a
person and four a turn, the heaviest kept, the engine's own events this
turn first; the model opts add `engineEvents`, `diminish`, `giftTo`,
`speechTo` and `romance`, and the result `minors` (romance for someone
under 18, set aside for the minor rule).

## Module responsibilities

| Module | Owns |
|---|---|
| `Rng` | mulberry32 seeded by `meta.seed`; `Rng.int(a,b)`, `Rng.pick(arr)`, `Rng.d(n)`; advances a counter stored in `meta.rngCalls` so a loaded save continues deterministically |
| `Dice` | d20 + stat + modifiers vs difficulty, outcome tiers, complications that fit the action (`complication(ctx)`), the retry locks (`lockKey`, `isLocked`, `lockFor`, `lock`, `clearLocks`; a set in `meta.lastRollKey`), `threat(npc)` and `fightDamage(tier)` |
| `Tables` | minor location / item / complication / weather from `TABLES` via `Rng`; `price` (with the player's own factor). No person maker |
| `State` | `newGame(town, character)`, `apply(diff)`, `snapshot()`, `restore()`, the undo and redo stacks (`undoSteps`, `redoSteps`, `undoRecord`, `resumeUndo`), helpers like `npcsAt(locId, phase)`, `entityById(id)`, `reputationTier()`; the calendar (`season`, `weekday`, `dateLine`, `isClosed`, `isBanned`), `restQuality`, `obligations`, `tickObligations`, `expireDaily`, `news` |
| `Rel` | how people feel about the player (liking, trust, fear, knows-you, spark, owed), leverage, the event table, trait axes, decay, stance, cue and reasons, the minor rule; tier B ties and hearsay plans. Pure: State's ops write what it returns (wave 26: `recompute`, `applyEvent`, `landTo`, `stance`, `isMinor`, `eligible`, `rng`, the frozen tables; wave 31: `tiesPlan`, `propagate`, `carry`, `settleSpread`, `household`, `deliveryOf`, `tieFactor`, `arrestTies`, `TIE_KINDS`, `RELATION_KINDS`, `FACTORS`, `DELIVERY`) |
| `Pack` | the story pack: `builtIn`, `current`, `lookup`/`get` over the engine default, the pack and the player's per-story layer, `SCHEMA`, `validate`, `hash`, `format`, `townOf`, `idFor`, `renameId`, `freedom`, `moneyRe`; with `PackRules` (the validator's rules, by id and class), `PackConsent` (the 18+ gate), `PackBudget` (the cached-prompt estimate), `PackImport` (`importText`, `cleanStrings`) and `PackConvert` (the converter's schemas) after it (wave 37) |
| `Town` | loads the pack's `world` (`TOWN_DATA` before wave 37) into state at new game; plausibility check for `new:` targets by location type; who people mean (`matchExisting`: names, roles, tags, kin words, titles); `resolveLooseEnd` (the obligation onto the seed) |
| `World` | world tick (clocks with `requires`/`alt` and news, missed obligations, schedules, grudges and favours, town events and the epilogue, a new morning's weather, conditions and drift), seed firing, `applyEffects`, `fillEffects`, `knockDown`, `arrestPlayer` |
| `Style` | banned-phrase and length checks, hard and soft problems, invented names |
| `Api` | real provider and mock provider behind one interface: `parse(packet)`, `narrate(packet, onDelta)`, `bookkeep(packet)`, `chronicle(entries)`; usage accounting (1-hour cache writes); timeouts, `abort()`, retries, `checkKey()`, `prewarm()` |
| `Pipeline` | the 13 steps of SPEC.md section 6; the status listener, `abort()`, the one-deep queue, the card game, `/recap`, the epilogue turn |
| `Storage` | autosave (and the previous autosave), slots, export, import, settings and presets (key storage per SPEC.md section 13), the second-tab guard, the undo stack kept in IndexedDB |
| `UI` | rendering, feed, panels, sheet, screens, autocomplete, the ⋯ actions, the status line |
| `Creator` | Creator Mode (wave 37): the Library of story cards, the editor (forms from `Pack.SCHEMA`, drafts, Undo/Redo, Save as pack), the World and Player lists, the dial tabs, the JSON tab, Prompt view, Test, the Dev overlay and the Story to Pack converter |
| `Commands` | the `/` commands |
| `App` | boot, screen routing |

## Milestones and who builds them

(The original build of 27 Oct 2026. The content names here are the
constants of then, `TOWN_DATA` and the rest; since wave 37 they are the
built-in story pack.)

Agents do not commit. The coordinator reviews and commits after each
milestone so every milestone is a checkout-able state.

1. **Shell** (agent A, parallel with content): layout, themes, feed, input,
   side panel and mobile sheet, title / settings / load-save screens,
   `Storage` with export and import, `State` with full validation, `Rng`,
   `Dice`, `Tables`, character creation. Uses a small placeholder
   `TOWN_DATA` and `TABLES` that follow the contract exactly.
2. **Content** (agent B, parallel with shell): `content/town-data.js`
   defining `TOWN_DATA`, `TABLES`, `BACKGROUNDS`, `FLAWS`, `LOOSE_ENDS`,
   `GRUDGE_TEMPLATES`, `FAVOUR_TEMPLATES` per SPEC.md section 4 and 5 and
   the contract above, plus `content/validate.cjs` that checks every
   cross-reference.
3. **Pipeline + mock API + real API** (agent C): inline the content, build
   `Api` (mock and real), `Pipeline`, `Style`, `Commands`.
4. **Living world** (agent D): `World`, seeds and due events, grudges and
   favours, rumours, chronicle compression, debug view.
5. **Polish** (agent E): acceptance tests from SPEC.md section 14 as
   Playwright tests in mock mode, 30-turn scripted playtest, mobile checks,
   README.

## Deviations from SPEC.md (deliberate)

- API version header is `2026-10-21`, not `2023-06-01` (docs/API_NOTES.md).
- JSON comes from structured outputs, not forced tool use, because forced
  `tool_choice` is rejected on Sonnet 5.5 and Opus 5.5 and the models are
  user-editable.
- `max_tokens` are larger than the spec's because thinking tokens count
  toward them; narration length is enforced by prompt and style check.
- All milestones are built in one session with a commit per milestone,
  instead of pausing for manual testing between them, because the session
  runs unattended. Each milestone is verified by Playwright tests instead.

## Content notes the engine must honour (from the content author)

The real town is Ommelveer (`content/town-data.js`, validated by
`content/validate.cjs`). Decisions taken there that bind later milestones:

1. Seeds planted by clock effects use `npc` or `location` triggers, never a
   fixed day, because the day a clock completes is unknown.
2. Every clock completion adds its own rumour through `addRumour`. The world
   tick must not add a second one for the same completion.
3. No clock resolves a thread (that would hand out story points for things
   the world did). One clock sets `thr_bridge_charter` to `failed`.
4. Loose-end seeds use `trigger: "day"`; `dayOffset` counts from day 1 of
   the game. The `enemy` loose end has `link: null` and always creates a new
   NPC. `newNpc` fields contain no placeholders. (Superseded by direction
   change 8: every loose end links to the cast and `newNpc` is retired.)
5. Location types are open-ended (the Old Piers are `"riverbank"`). The
   plausibility check must accept unknown types and fall back to a generic
   judgement.
6. Clocks from different factions can contradict (arrest an NPC another
   clock already sent away). `npcStatus` must be a no-op for NPCs whose
   status is already `gone` or `dead`.
7. Flags used by content: `bridgeCharterSigned`, `riverUnwatched`.
   `setFlag` may never overwrite `priceMultiplier` or `weather`.
8. The style-guide example turns in SPEC.md section 9 mention Mara and the
   Crooked Lantern, which do not exist in Ommelveer. Keep the examples word
   for word but introduce them in the system prompt with: "EXAMPLES (from a
   different town; none of these people or places exist in this game):".
9. The dead tally clerk Jouke Feikema is referenced in text only and is not
   an NPC record.
10. Lockett's Ferry (30 Oct 2026, direction change 10). Flags set by
    content: `royceBought`, `royceTurned`, `riverUnwatched`, `coltArrested`,
    `bridgeReportVoid`, `oldBridgeClosed`, `secondInspectionOrdered`,
    `engineerNoShow`, `vadaNewWill`, and from the council meeting
    `councilVoted`, `councilBackedDownstream`, `councilBackedInTown`,
    `bridgeVoteTabled`, `policeDissolutionPassed`, `policeKept`; every flag a
    condition reads is set somewhere (the validator checks). The council has
    five seats: Jolene Overstreet (mayor), Royce Pittman (the swing vote),
    Lamar Haskins, Hollis Byrd and Elbert Gentry. The factions run 5
    (police), 6 (Sturdivant) and 8 (Night Run) segments a clock, and a
    completion never adjusts its own faction's clock. Seeds may carry
    `effects`, `requires`, `alt` and `notBeforeDay`, and a location trigger
    may name several places (the tackle box). Tags read by rules: `elderly`,
    `teen`, `tough`, `police` and `gossip` (`armed` and `frail` too, though
    nobody carries them yet); `council` marks the five seats for people only.

## Setting change: modern day (owner direction, 27 Oct)

(History, here and in the direction changes below: these entries name the
content as it was then, the `TOWN_DATA` constant and its neighbours,
checked by `tests/validate-town.cjs` and `tests/mentions.cjs`. Since wave
37 the content is `packs/low-water.json`, checked by `tests/validate-pack.cjs`
with the page's own validator, whose `engine.mention.*` rules replaced
`mentions.cjs`.)

The owner wants the game set in the present day, not a fantasy era: modern
but not futuristic. This supersedes the "grounded low fantasy" line in
SPEC.md section 4. Everything else in the spec stands. Ommelveer is being
replaced by a modern town written to the same data contract.

What "modern" means here:

- A real-feeling small town of roughly 800 people today: phones, pickup
  trucks, a gas station, a bar, a motel, a church, a police station, a
  trailer park, a marina or boat ramp, a highway out. The river crossing
  stays as the town's reason to exist (an ageing bridge, a ferry, a boat
  ramp, whatever the author chooses).
- No supernatural. People tell stories about the river; nobody credible
  has seen anything. That replaces "magic is rare and rumoured".
- Cell signal is patchy in the valley, so business is done face to face.
  That keeps the game's present-NPC model honest without hand-waving.
- Money is cash in dollars. The state field stays `player.gold` and the
  bookkeeper field stays `goldDelta` (no engine churn), but every label the
  player or the model sees says cash / dollars. `TOWN_DATA.currency =
  { symbol: "$", name: "dollars" }` drives the UI label.
- Mature themes, violence and crime are fine (SPEC rule 7). Smuggling,
  debts, affairs, small-town corruption are the stuff of it. Nothing
  glamorising; keep it grounded and consequence-driven.

Engine adjustments to make when the modern town is swapped in:

1. Location types are modern (`bar`, `diner`, `gas`, `motel`, `church`,
   `bighouse`, `garage`, `police`, `trailerpark`, `highway`, `marina`,
   `pawn`, `hall`, ...). The `arrested` status moves NPCs to the location
   of type `police` (accept `watch` as an alias). `Town.plausible` needs
   modern vocabulary (bartender, mechanic, deputy, clerk, trucker ...).
2. The mock parser's keyword rules use modern nouns too (`bartender`,
   `waitress`, `clerk`); "dragon" stays as the implausible test case.
3. The three example turns in the narrator prompt are rewritten as modern
   scenes with the same shape and length (a creditor in a bar; a failed
   lock pick on an office door seen by a kid; a mechanic who won't talk).
   The style guide itself stays word for word.
4. UI: top bar and Character tab show cash with the currency symbol.
5. Tests read ids and names from `Game.data`, never hardcoded town names.

## Direction changes (owner, 28 Oct)

The owner: "I want it more casual, like the writing is too 'novely' for me in
a bad way. Also, it would be good to have a separate action or talking thing.
Because if I type 'run away' I can mean I run away or I tell them to? And when
talking, I can direct it to one person or all."

1. **Casual narration by default; literary kept as an option.** Settings
   gains Narration style (`settings.narrationStyle`: `casual` default, or
   `literary`; no settings version bump). `STYLE_GUIDE` becomes
   `STYLE_GUIDE_LITERARY` (SPEC.md section 9, word for word) and
   `STYLE_GUIDE_CASUAL` (same sections, NEVER rules and banned list; a plain
   table-talk VOICE; similes, stacked adjectives and poetic fragments added to
   "Also avoid"). `EXAMPLE_TURNS` becomes `EXAMPLE_TURNS_LITERARY` and
   `EXAMPLE_TURNS_CASUAL` (same three scenes, plain register; both checked by
   `tests/validate-town.cjs`). `Style.systemPrompt()` picks by the setting
   and is byte-identical per style. `Style.check` adds a casual-only check for
   "like a" / "as if" outside dialogue, under the same regenerate-once rule.
2. **Do / Say input modes with an addressee.** A Do | Say toggle sits left of
   the input (remembered per browser as `settings.inputMode`). Say mode shows
   chips above the input: Everyone plus each NPC present, one pressed (the
   only person present, else Everyone; a pick lasts only while the player
   stays put and is never saved). A Do line that is only a quote is sent as
   Say (`Pipeline.spokenWords`). The parse and bookkeeper packets carry
   `MODE: do` or `MODE: say, to npc_x (Name)` / `to everyone present`; the
   parser's system prompt gains two sentences (MODE, and running off with no
   place named is a move). The engine keeps Say social, aimed at the
   addressee and in place (`Pipeline.sayAction`; a bookkeeper move is
   ignored); a Do move that says running with no place goes out the first
   open exit. The narrator gets `PLAYER SAYS (to Name): "words"` and a rule
   line instead of ACTION; in Do mode ACTION is followed by "The player did
   not say anything beyond what the ACTION line states." Log entries keep
   `mode`, `to` and `toName` (through /undo, saves and the chronicle; entries
   without them read as Do), and the feed shows `“words” — to Name`.
3. **Places people tell you about become real places** (owner: "After he says
   that, white house (or Dewayne) should unlock on the map"). The bookkeeper's
   `record_changes` gains `placesRevealed` ({ name, type, description, nearId,
   ownerNpcId, kind }); `State.apply` validates it (no duplicate by name, a
   known `nearId`, one a turn from the model, 12 a game) and makes a
   discovered location with exits both ways, `map` coordinates chosen once
   beside `nearId`, and a `revealed` record; a home holds its owner in the
   phases no schedule does. The map draws it dashed ("Heard of") until the
   first visit. Rules version 3 adds the same to older saves from their log.
4. **The clock follows the story** (owner, 29 Oct: "The day night cycle thing
   isn't context aware. Change that and update it so it's not morning yet.").
   Night holds until the player sleeps: a short never crosses from night into
   morning. When the shorts would roll over at night the clock stays at night
   with shorts 2 and `time.late = true` (cleared on any phase change), and
   nothing ticks. Morning comes with `/rest`, a long action (`/wait` and
   `/skip` pass longs) or a defeat; a new day starts at shorts 0 and, reached
   without a rest, sets `time.noSleep` (a rest clears it). The narrator and
   bookkeeper packets say where in the phase it is
   (`DAY 1, NIGHT (late; the player has not slept)`: early / mid / late from
   shorts 0 / 1 / 2, "no sleep last night" on such a morning); the parser's
   TIME line adds the part and `parse_action.timeCost` describes the costs.
   `/cheat time <phase> [day]` sets the clock through the engine-only
   `setTime` (no tick, one `/undo` step). Rules version 4, "Clock follows the
   story" (rerun), asks the parser model whether an older game's last six
   turns are still earlier than its clock and sets it back, never forward. A
   `/skip` that names the current phase now arrives in it with no time passing.
5. **People match the story** (owner, 29 Oct: "Dewayne referred to Mavis as
   'she' but I corrected him to 'he' because it says it is a man. But he said
   he has a wife. And now Mavis says that they are his wife. But the people
   sheet says man."). Root causes: NPC records had no pronouns; people the
   narration named entered state only when the player targeted them; and the
   tables made them with no regard for the story. Now every NPC record has
   `pronouns: "he" | "she" | "they"` (all 15 in `TOWN_DATA`, checked against
   each look by `tests/validate-town.cjs`; the tables, loose ends and
   `addNpcs` set it from the role, the look, then the first name; a save
   without it is filled once at load, `State.fillPronouns`). The narrator's
   person line carries it right after the name (`Mavis Toler (she/her;
   ...)`), as do the parser and bookkeeper packets and the People card.
   Engine-made people carry `created: { turn, day, by, relationToNpcId,
   relation }` (`by`: story, tables, context, loose_end, fact).
   `record_changes` gains `peopleRevealed`. The bookkeeper sends the compact
   entry { name, pronouns, relationToNpcId, who } (the API compiles each
   structured-output schema to a grammar with a size limit, and
   `record_changes` sits right at it: 46 properties pass, 47 are refused as
   "compiled grammar too large", so a field added anywhere in it needs a
   live probe first); `State.apply` reads it into the long form { name,
   unnamed, pronouns, role, look, relationToNpcId, relation, locationId,
   kind } (`State.splitWho`: the relation word first, the rest becomes the
   role; a name with no proper name in it is unnamed), which the engine and
   the tests may send as is, with the discipline
   of `placesRevealed`: `State.apply` validates it (name 2-40, pronouns, a
   known relation target and place; no duplicate by name, `State.samePerson`,
   or by the same relation to the same person), one a turn from the model,
   12 a game; an unnamed one ("Dewayne's wife") is renamed in place when a
   later entry names her with the same relation; a household relation shares
   the relation's home (a revealed home taken later moves them in), anyone
   else is off-screen until met and comes to the door when asked for where
   they live or work. The feed says "Added to People: Mavis Toler
   (Dewayne's wife)." only once they have a name; People lists them under
   Heard of. A `new:` person the player targets is made, with the real
   provider, by one `create_person` structured call on the parser model (the
   description, the last three turns, everyone, a shortlist rolled from the
   tables; `existingNpcId` reuses someone), checked like the tables' person,
   with the tables as the fallback; the tables path (and mock mode) takes
   pronouns from the description's words, rolls an occupation for a bare
   "man" or "woman" (kept as a tag), keeps a name the description gives and
   reads "X's wife" as a relation to X. Rules version 5, "People match the
   story" (rerun), sends every person made during play whom the story
   mentions, with those mentions, to the parser model (`fix_people`) and
   applies the corrected record through the engine-only `fixPeople`. The
   mentions include up to four lines from before the person was named that
   speak of someone's kin (how they came into the story: "his wife's gonna
   be thrilled"), marked as possibly about someone else; the rule says a
   stated relation outranks the pronouns the narration used afterwards and
   the player's words, because the narration followed the record being
   checked. The player can set anyone's pronouns directly (chips on the
   People card, `/pronouns <name> <pronoun>`, `App.setPronouns`): the
   engine turns a gendered relation, role and tag with them (husband ->
   wife; `genderPhrase`), unless the same fix states those itself.
6. **Edit anyone, fully** (owner, 29 Oct: "Let me edit characters fully",
   after a wife recorded as a man). The engine-only `editPerson` op
   (`ENGINE_KEYS`; `State.apply(diff, { source: 'player' })`, so the debug
   log names the player) takes `{ npcId, name?, pronouns?, role?, look?,
   voice?, personality?, goal?, secret?, attitude?, relationToNpcId?,
   relation?, homeLocationId?, status?, alive?, memories? }` (or a list),
   checks all of it before changing anything (name 2-40 and not someone
   else's by `samePerson`; pronouns; role 1-60; look, voice and goal 200;
   secret 300; 0-3 traits of 30; attitude a whole number clamped to
   -100..100 with no per-turn ledger; a living other person or null for the
   relation, the word cleaned by `cleanRelation`; a known place or null for
   the home; `NPC_STATUSES`; memories as `setMemories`, text refused over
   400) and changes only what differs, reporting `result.edited = [{ id,
   fields }]`. It shares its helpers with `fixPeople` (`personName`,
   `checkMemories`, `turnRelation`, `turnLines`, `setHome`). A null home
   takes them off the home's phases; a place moves them in where nothing
   else holds them. Dead or gone takes them off every schedule (dead: alive
   false); arrested puts them in the cells; free brings them back alive to
   the town's schedule and their home. A relation on someone without
   `created` (a town person) gives them `created { turn: null, day: null,
   by: 'edit', relationToNpcId, relation }` ('edit' is in `CREATED_BY` and
   Upgrade's `MADE_BY`; a town person is never `madeUp`), removed again when
   the relation is cleared. New pronouns, through `editPerson` or
   `fixPeople` (the chips), now also turn the look and voice lines
   (`turnLook`, shared with the mock's people check: person words such as
   man/woman via `genderPhrase` with `LOOK_WORDS`, never kin words; he, him,
   his, himself and the she forms, and the they forms only from they; the
   verb after a subject that changes number; quoted words untouched),
   unless the same change states them. The narrator's person line adds who
   someone is to whom when the role does not already say it
   (`State.relationNote`), as does the card's role line. UI: every People
   card has **Edit** beside the pronoun chips (off, with a title, while a
   turn runs); it swaps the card body for a form (name, pronouns, role,
   look, voice, three trait fields, an attitude slider with
   `State.attitudeWord`, related-to select and relation, home select,
   status, memory lines with weight and Remove plus "Add a memory", and a
   `<details>` "Hidden from you: goal and secret"). Save sends only what
   differs from the values the form opened with to `App.editPerson`: one
   snapshot, one `editPerson`, the snapshot dropped when nothing changed,
   restored on a refusal (the reason in the feed and above the buttons, the
   form kept as typed); a quiet line "Edited Mavis Toler: pronouns, role,
   home." Escape cancels; Enter in a one-line field does nothing. The draft
   survives re-renders. `/edit <who>` (after `/pronouns` in the list) opens
   it.
7. **What people know, and unreadable replies** (29 Oct 2026). On day 1
   an NPC told the player "I've known a while" and "he called me last
   night": the narrator was never told how long the player had been in
   town or what anyone could know. Every narrator packet now carries a
   `WHAT PEOPLE KNOW` line (`Pipeline.knowledgeLine`): the player came to
   town on day 1 (today, yesterday, N days ago) and was a stranger before;
   each person knows only their own memories and what happened in front of
   them. On day 1, `Style.check` (given `day`) flags a quoted line to the
   player that claims a past (`Style.inventedPast`: last night, known you,
   a while now, since you came) and the rewrite note says why. A reply the
   game cannot read (a narrator body that is not JSON, a structured reply
   that does not parse, a non-JSON body) is asked for once more before the
   turn fails with "The API sent a reply the game could not read".
8. **A full cast, written by hand** (owner, 29 Oct 2026: "So since this has
   characters, I want you to create all of them and proper. Don't let the
   AI in game make them cz it is messy."). The game had made people up on
   demand (the tables when the player asked for someone, the
   `create_person` call, the bookkeeper's `peopleRevealed`), and it went
   wrong: a wife built as a man, put at the gas station, with no voice.
   Now every person who can appear is in `TOWN_DATA.npcs`: 41 people (the
   15 of the town plus their households, the staff and regulars of each
   place, a dispatcher and a third officer, a teacher, a farmer and his
   family, an old-timer, three teenagers, the people the loose ends need),
   each with `relations` ([{ npcId, relation }]: "npcId is this person's
   relation", written on both sides, words from the engine's relation
   lists) and a `home` (a location id; in state `{ locationId, phases }`,
   the phases the schedule has them there), and a place in every phase.
   The 8 homes the town lacked are locations of a dwelling type with
   `discovered: false`; `TOWN_DATA.offstage` ([{ name, about }]) names the
   people the story may mention who never appear (Amber Lott, the bridge
   engineer). `tests/validate-town.cjs` checks the cast (40 to 45 people,
   symmetric relations whose words answer each other and match the
   pronouns of the person they describe, everyone somewhere every phase,
   unique names, no role that is only "man" or "woman", homes that exist
   and that they are at, undiscovered homes reached from a discovered
   place, loose-end tags carried by two people or more); `docs/CAST.md` is
   the roster, written by `tests/cast-doc.cjs` and checked by
   `tests/content.test.cjs`.
   - **Nobody is made in play.** A new game has `meta.castFixed: true`.
     Step 4 resolves a `new:` person through `Town.matchExisting` (a name,
     a role, a one-word job, "Dewayne's wife" read through the cast's
     relations) and otherwise marks them NOT PRESENT, `does_not_exist`
     ("nobody like that lives in this town"); that holds for every game,
     one not yet updated too (`createPerson`, `tablesPerson`,
     `contextPerson`, the `create_person` schema and `SYSTEM.person` are
     gone). A `/fact` cannot add a person either. Loose ends bind to the
     cast: `LOOSE_ENDS[kind].link = { tag, optionTags? }` (`newNpc` is
     retired); the option the player kept picks the tag (a note sold to
     someone here is the repo man, a lost bet is the man who runs the card
     game), then the kind's tag, then anyone free. `peopleRevealed` is out
     of `record_changes` (41 properties now, under the grammar limit of
     46) and of the bookkeeper's prompt and the mock; `State.apply` keeps
     the op for the engine and refuses the model's with "the cast is
     fixed". The parser is told that everyone who exists is listed (its
     packet gains `EVERYONE ELSE IN TOWN`) and never to use `new:` for a
     person.
   - **The narrator gets the cast.** `Api.narrate` sends two cached system
     blocks: `Style.systemPrompt()` (unchanged, byte-identical per style)
     and `Pipeline.castBlock()`: "CAST (everyone who exists in this town;
     never invent anyone else):", one line per person (`id — Name
     (pronouns; role; wife of X, employee of Y; usually at Z (phases);
     home: W)`), the rule that anyone mentioned is one of them or does not
     exist, and the offstage names. It is built from the records only, so
     it changes only when the cast does (an edit, a merge, an arrest) and
     the cache holds. A person line in the packet shows their people
     ("wife: Mavis Mangum"); the People card adds a Ties note.
   - **Homes to find.** A `placesRevealed` entry that names a home the cast
     has written (by name or map label, as the owner's home, or as the
     home of the person whose name it carries: "Dewayne's house") discovers
     that location, with the same `revealed` record and dashed "heard of"
     marker, instead of making a second one; a home for a town person who
     already lives somewhere known is refused. The parser's exits, the
     flee exit and the bookkeeper's and re-read's place lists leave
     undiscovered places out.
   - **Rules version 6, "A full cast"** (rerun). `Upgrade.fullCast`, with
     no model call: `addCast` (every person and place missing by id, homes
     undiscovered; the game's town copy takes them in), `recastPeople`
     (someone made up under an id the cast now has keeps their history and
     takes the cast's record), `mergePlaces` (a told home folded into the
     cast's: "Dewayne's house is the Mangum House"), `mergePeople` (a
     made-up person onto the cast member they were, by relation, by name,
     or by first name and role: knownToPlayer, attitude, memories and every
     reference move over, the made-up record goes), `castSchedules` (the
     cast's schedule wherever someone is nowhere) and `castFixed`. Anyone
     nobody matches is kept and named in the summary. `Upgrade.madeUp`
     treats cast members as town people.
9. **A lived-in town** (owner, 29 Oct 2026: "Add everything in the
   database like locations, all the characters, even if only mentioned by
   name. Make the character sheet better too, like some have an age some
   don't. Have the age next to the name for example, and make the world
   lived in.").
   - **Everything mentioned exists.** `TOWN_DATA.npcs` is 66 people: the
     41 who appear (`presence: "here"`), 17 who live elsewhere
     (`presence: "away"`, `alive: true`, `status: "gone"`, `where`,
     `reach`, `home` an out-of-town place or null) and 8 dead
     (`presence: "dead"`, `alive: false`, `status: "dead"`, `died`,
     optional `buried`, `home: null`). `offstage` is gone from the data (a
     save's copy is still read: its names stay in the cast block). The
     dead and the away are never in a schedule, never PRESENT, never
     brought by a visit, and a `new:` person or a name that is one of them
     resolves to them as NOT PRESENT with why (`absentNote`). Named in the
     narration (full or first name), they become known to the player and
     the People tab lists them under Elsewhere or Gone. `TOWN_DATA.locations`
     is 38 places: 15 public town places on the map (Front Street, Riverside
     Cemetery, the Water Tower, the Bluff and the River Road are new), 8
     homes to find, and 15 out of town (`away: true`, `distance`, no map,
     `exits: []`, `discovered: false`, empty schedules). An out-of-town
     place is never a destination, never `playerLocationId`, never visited
     and never a home the bookkeeper finds: a move there is refused before
     anything is spent, with a plain line ("Clayburn is out of town
     (...). The story stays in Lockett's Ferry: you can talk about it, but
     you can't go there."). `tests/mentions.cjs` scans every content string
     for capitalised names and "the <kind of place>" phrases with no
     record (a short ALLOW list: titles, the calendar, Bible, Army, Civil
     War, Christmas, Room); `tests/validate-town.cjs` runs it.
   - **Ages.** Every person has `age` (0 to 120; the cast's fit their look
     and their family: parent 16 to 60 years older, grandparent 32 or more,
     spouses within 20, siblings within 25) and `history` (two or three
     sentences, 400 characters at most). `BACKGROUNDS[].age` is the
     default player age (veteran 34, dropout 19, fired bookkeeper 38, river
     deckhand 36, group home kid 18, poker hustler 31); creation asks for an
     age on the background step (`State.playerAge`, 16 to 90) and stores
     `player.age`. The age shows beside the name on the Character tab and the
     summary ("Tomas Reed · 34", with the background's blurb), on People
     cards ("Mavis Mangum · 41" then pronouns), in the cast block and every
     person line ("Mavis Mangum (41, she/her; ...)"), on the narrator's and
     parser's PLAYER lines and in `docs/CAST.md`. The People editor gains Age
     and History (`editPerson` refuses an age outside 0 to 120 or not whole;
     blank clears it). A save with a bad age or history loads without it.
   - **A lived-in town.** `TOWN_DATA` gains `year` (2026), `history` and
     `recent` ([{ when, what }], eleven events from January 2024 to September
     2026); every place gains `details`, `hours` and `history` (and optional
     `aka`, its other names). The narrator now sends three cached system
     blocks: the style guide, `Pipeline.townBlock()` (THE TOWN: HISTORY,
     RECENT, PLACES with history and hours, OUT OF TOWN) and
     `Pipeline.castBlock()` (everyone here with age, pronouns, role, ties,
     usual places and history; then NOT IN TOWN, the dead and the people
     elsewhere one a line). About 11,500 tokens cached in all (words x 1.4;
     the api suite fails over 12,000). The packet gains a PLACE line (what
     you notice, when it is open). The People card's open section shows
     Age, Home (or Lives, Reach, Buried), Ties and History; the Places tab
     lists the places you know and the places out of town, each opening to
     a sheet (how far, inside, hours, history, who lives, works, drinks or is
     buried there, who is here now).
   - **Rules version 7, "A lived-in town"** (rerun, no model call).
     `Upgrade.livedInTown`: `addCast` for every person and place missing by
     id, the cast's schedules for the people added, then the engine-only
     `livedIn` op, which fills ages, histories and the presence fields of
     people from the town data, places' details, hours, history and aka,
     ties written on both sides, and the player's age from their
     background, never overwriting what the game already has. It says what
     it did ("Added 25 people the story names (8 dead, 17 living
     elsewhere) and 20 places (5 in town, 15 out of town). Filled in ...")
     or "The town is already lived in."; `/undo` takes it back.
   - **Only what you carry** (owner, 29 Oct 2026: "I stabbed someone
     successfully but I didn't have a knife in my inventory."). The
     narrator packet carries `CARRYING: <items with qty>; <money> (nothing
     else: no weapon, tool, phone, keys, car or money beyond this).` right
     after PLAYER, every turn. `parse_action` gains `missingItem`
     (nullable string: a thing the action needs that is not in INVENTORY
     and not lying here; `usesItemId` stays for a listed item), and
     `SYSTEM.parser` one sentence about it; the bookkeeper's schema is
     unchanged. When the parser names one and nothing carried or lying here
     answers to it by name (`Pipeline.carriedAs`: a folding knife is a
     knife, car keys a car), the narrator packet gets `NOT CARRIED: a knife.
     The player has no knife and nothing like one; they cannot stab or cut
     anyone. Narrate what they can do without it (bare hands, bluff, or
     realising they have nothing), and nothing happens that needs it.` and
     the bookkeeper packet the same fact (record no use of it). The turn is
     not refused and no call is added; the roll stands with no item bonus
     (an attack is bare-handed), and the debug log records the missing item
     (`path: "missingItem"`). When something carried does answer to it, it
     becomes `usesItemId`. The mock parser sets `missingItem` for stab,
     knife, shoot, gun and drive with no matching item.
10. **The approved review** (owner, 30 Oct 2026). Six reviews of the code at
    8c11bad were consolidated into one the owner approved: the narrator did
    not know the story (goals, loose ends, threads, what the clocks did), the
    living world talked to itself, actions did not bite, the first five
    minutes misled (the demo was the default), and robustness had holes (no
    timeouts, truncated turns saved, autosaves overwritten). Six agents fixed
    it in parallel, one area each, to written contracts between the areas,
    and an integration pass joined the seams. Each area's full notes are in
    `docs/notes/` (`content`, `engine-world`, `engine-state`, `prompts`,
    `transport`, `ui`), each ending with what changed at integration. The
    shapes are in "Shared data contract" above. Rules version 8.
   - **Content.** The calendar (`TOWN_DATA.calendar`; day 1 is Thursday 8
     October 2026), `closedOn: ["Sunday"]` on the Low Water and Byrd's Pawn,
     school days (`awayOn`) for the teacher and the three teenagers, and
     people put where their own text says they are. Facts that agree (prices,
     dates, the river road, a five-seat council). Nobody made up in any
     string (`tests/mentions.cjs` gains a `NOBODY` list of made-up crowds).
     Every loose-end option binds by its own tag to the person it means and
     carries an obligation (`obligation`, `obligations[i]`, `onStart` for the
     letter). Every background has a prepaid phone and a `hook`. 13 grudges
     and 12 favours with `effects`, `public`, `forTags` / `notForTags` (new
     tags `elderly`, `teen`, `tough`, `gossip`). Clocks of 5, 6 and 8
     segments with `requires` / `alt` and `clockAdjust` reactions; seeds with
     `effects`, `requires`, `alt`, `notBeforeDay` and a list trigger. The
     council meeting (`TOWN_DATA.events`: day 6, evening, Town Hall, six
     attendees, seven branches and a default, the police dissolution as item
     four in every branch) and the epilogue (day 21 or `oldBridgeClosed` /
     `secondInspectionOrdered`, five branches and a default). 20 rumours with
     `tellerIds`, `threadId`, `factionId`; thread `reward`s; goods `kind`s;
     `GOAL_PRESETS`. `TABLES.npc` keeps `firstNames` and `occupations` only.
   - **Engine state.** The 13 new effect ops. `State.season`, `weekday`,
     `dateLine`, `isClosed`, `isBanned`, `priceFactor`, `restQuality`,
     `obligations`, `tickObligations`, `expireDaily`, `news`, `absentNote`,
     `awayNow`, `laidUp`. The ledger in `player.obligations` (ids
     `obl_<kind>_<npc id>`; settled by an engine op, by the bookkeeper's
     `obligationsSettled` with the person present, or by paying or handing
     over in play). Time: `advanceTime` takes `{ cost, toPhaseStart?, cause?
     }`; `/wait` and `/skip` land at shorts 0; six instants make a short
     except when the cause is `rest`, `wait`, `skip`, `arrival`, `defeat`,
     `arrest` or `epilogue`; a sleepless morning adds Tired (`-1 all`,
     until a rest); a rest heals 3 in a bed, 1 rough with Stiff (`-1 might`)
     for the day; a defeat is not a sleepless night. The bookkeeper's diff is
     capped (see above) and gains `npcFates`, `memoriesSettled`,
     `obligationsSettled`. A story point only on a thread's first resolution
     (`resolvedOnce`), with progression: +1 to `thread.reward` (at most +3),
     else +2 max HP (at most 16), in `player.progression`. The dead leave
     every schedule. `validateShape` is deep with string caps and checks the
     town too; snapshots hold `State.town`; `load` returns `{ state,
     rulesVersion, newer }`. Engine keys `expireDaily`, `newsSeen` (`true`,
     or `'public'` for what "Overnight in town" told) and `eventsFired`.
     `RULES_VERSION` is 8.
   - **Engine world.** Conditions count sign and size (`"+2 might"` is +2;
     words with no number count nothing). The retry lock is a set of keys:
     the action's family (talk and persuade `ask`; buy, sell, give `deal`;
     deceive `lie`; intimidate `threaten`; attack `fight`; sneak, steal
     `sneak`; search, look `search`; `take`; the rest `handle`), its targets
     and item, at that place, day and phase; an attack on someone still
     present has no key. `Dice.threat`, `Dice.fightDamage` (partial 1,
     failure 1 to 3, fumble 3), `Dice.complication` (20 object entries that
     fit the action's kind, the tier and who is present; five carry
     effects). `Dice.successes` and `Dice.diminishing` (1, ½, ¼, then 0) are
     there for repeated asks, but nothing calls them yet (see the
     transport bullet). Who people mean: `Town.matchExisting` reads tags, kin
     words ("Colt's dad"), titles ("Mrs. Pittman") and words like cop,
     preacher, kid, old man; `guessKind` and plausibility read the head
     noun; a 13th made place is refused. World honours `requires` / `alt` on
     seeds and completions, applies seed and template effects through
     `fillEffects`, makes every completion news, fires town events (the
     attendees come for that phase; a scene when the player is there) and
     the epilogue once (`flags.epilogueShown`), ticks obligations each
     morning (a missed one is private news and a due event that brings the
     person), plants a grudge or favour from the templates whose filters fit
     (one per memory, none for 7 days after one fires, +10 when a grudge
     fires), drifts attitudes 2 a day toward the town's starting attitude
     without a fresh weight-3 memory, reads `State.season()` for the weather,
     and has `knockDown` and `arrestPlayer`. `Tables.npc()` is gone;
     `ACTION_TYPES` has `gamble`.
   - **Prompts.** The narrator packet runs oldest to newest: STORY SO FAR
     (the chronicle, up to 400 words of whole day-stamped entries), EARLIER
     (the last ten journal lines), LAST 3 TURNS, the clock line with the
     date (`DAY 2 (Friday 9 October), EVENING (late)`), PLACE, PLAYER with
     goal and flaw, a CARRYING line derived from what is carried, PRESENT
     with traits, `wants` and loose-end ties, WHAT PEOPLE KNOW (its rules
     moved into the cached style block), LOOSE ENDS, OPEN (threads and
     obligations), TOWN NEWS (the last five public items; the cached town
     block says TOWN NEWS wins), DESTINATION saying why a place is shut,
     THEN for a walk after the action, TIME THIS TAKES, PLAYER TYPED, and
     `MODE: epilogue`. Secrets only for `ctx.revealSecretFor`. `Style.check`
     marks each problem hard or soft and catches names the town does not
     have; the rewrite note leads with the hard ones. Eight casual example
     turns written in the packet's field format. The parser gets LAST TURN,
     a difficulty and stat rubric, `moveWhen`, `aboutIds` and `gamble`; the
     bookkeeper a field rubric, each present person's last three memories,
     the running clocks, thread clauses, open obligations and news.
     `record_changes` has 45 properties: the three new fields add seven, so
     `attitudeChanges[].reason`, `newSeeds[].cause` and the nested
     `newSeeds[].trigger` (now flat `triggerType` / `triggerValue`) were
     dropped. A live grammar probe is still owed. Rumours spread through
     `tellerIds`, the `gossip` tag and households. The mock plays like a
     demo.
   - **Transport.** Every call runs under an `AbortController`: 45 s idle on
     streams, 120 s on JSON calls, and `Api.abort()` behind Stop. One retry
     on 429, 500, 502, 503, 504, 529, a network error, a timeout, a broken
     stream or a mid-stream overload, after `retry-after` (at most 10 s) or
     1.5 s. A `max_tokens` stop retries once at twice the limit and is never
     committed; the narrator's `max_tokens` follows its effort (2000, 3000,
     6000). `cache_control: { type: 'ephemeral', ttl: '1h' }` on the
     narrator's three blocks, writes priced at 2x from
     `usage.cache_creation.ephemeral_1h_input_tokens`, `prewarm` after 50
     minutes; `checkKey` (`GET /v1/models`) and `validKey`. A narration is
     rewritten only for a hard problem, as an edit of the draft, which stays
     on screen. A bookkeeper failure keeps the narration (`changes: 'not
     recorded'`, one retry in the background). The chronicle runs after the
     turn is saved, once the log has 16 entries, keeping 6.
     `setStatusListener`, `abort`, `acceptsQueue` and a one-deep `submit`
     queue. A `new:` item an action rolls for is made only when the roll
     succeeds (a failed search finds nothing); narrated due
     events are bookkept on `/look`, `/rest`, `/wait`, `/skip`; scene
     changes are shown the turn after they happen; a defeat is not charged
     its action's time. Shut doors (`closedOn`, bans) wherever a walk
     happens; `/skip to X at <phase>` walks first. The card game, fights
     (`state.fight`, written directly inside the turn's snapshot; the third
     hit knocks down; police present arrests), `revealSecretFor`, `/recap`,
     "Overnight in town", the epilogue turn, "Cheat: success". The Pipeline
     stores the retry lock through `Dice.lock`, which locks a social roll
     that succeeded as well as one that failed; `Dice.diminishing` is not
     applied. Upgrade stamps each step as it completes and keeps the ones
     that worked, never cuts memories within `MEMORY_MAX`, refuses a newer
     save, and adds version 8, "An arc". The CI workflow.
   - **UI.** The demo is no longer the default (`settings.playChoice`; the
     choice view; the demo bar; a chip on the title; entering a key turns
     the demo off). The title puts the buttons first. Creation is five
     steps on a phone with Random character, stat steppers, goal suggestions
     and loose-end chips; a first-turn tip. The status line, Stop and
     Queued; Enter on an empty box does nothing; the phone Say row with its
     "To:" picker; the ⋯ actions; quiet lines kept on their log entry
     (`notes`); attitude band lines. The Journal's five sections; People
     search, sort and folded groups; map labels that avoid each other, Go
     there and Expand map; closed and banned places; Character standings,
     Spend and Grown; Debug's news, obligations, bans and events. Settings
     presets (Thrifty, Standard, Best; the rest under Advanced), Check key,
     the session line and the warning beside Remember. Saves: the previous
     autosave, asking before replacing an unslotted one, drawing a loaded
     game before saving it, the second-tab guard, the newer-save banner, the
     5 MB import cap, the damaged autosave's download. A content security
     policy (`connect-src https://api.anthropic.com`). Focus moves to each
     screen's heading, the phone sheet is modal, the tablist takes arrow
     keys, streaming stays out of the live region, and `--faint` meets
     4.5:1.
   - **Left open** (from the first integration pass; wave 2 closed all but
     the last two): a due event can be narrated
     many turns late after a string of `/rest` (two a narration); a town
     event the clock jumps over (`/cheat time`) fires late with its "on
     Tuesday" text; `state.fight` has no op; `State.obligationEffect`, which
     Upgrade asks for, does not exist (its fallback builds the same effect);
     the live grammar probe for `record_changes`; no recorded live opening
     scene for the demo.
   - **Wave 2** (30 Oct 2026). A QA playtest of the merged wave (20 bugs),
     a second code review (10 bugs, state written outside `State.apply`,
     risks) and a visual, mobile and accessibility QA (15 defects) were
     fixed by three agents in parallel (engine, UI, content with the mock),
     then joined by a second integration pass. Notes: each `docs/notes/*`
     file's "Wave 2" section; tests: `tests/wave2-fixes.test.cjs`, the area
     suites and `tests/integration.test.cjs`.
     - Rolls and asks: a success locks nothing (`Dice.lockFor` stored
       through `State.apply({ lastRollKey })`); the same ask that already
       worked this phase earns half, a quarter, then nothing
       (`Dice.diminishing` scales the bookkeeper's positive attitude
       change); a second gift to someone in a day earns none (`meta.gifts`);
       complication effects are applied; an attack or plea at someone not
       here rolls nothing; the witness complication reads "will know your
       face from now on".
     - Fights: one fight is the same person and place, attack after
       attack, across a phase change (`state.fight` through `State.apply`);
       the third hit's knockdown and an arrest are told in that turn's
       narration (OUTCOME, ARREST; TIME THIS TAKES says the night in the
       cell) and never again the next turn.
     - Things: a take of anything not lying here makes nothing; guns and
       ammunition, boats and vehicles only where they fit, explosives
       nowhere; "X and a Y" is two things; `/reroll` and `/cheat` replay
       the action as parsed.
     - Time and the town: three due events a turn and all of them on
       `/rest`, `/wait` and `/skip`, told where the player now is (the
       person comes there); DESTINATION shows the phase a walk lands in;
       one news item per town event, not retold overnight once watched; an
       event the clock jumped over is news only, and one slept through is
       dated when it happened; a place shut today holds only its residents,
       has no card game and is a rough night; `/skip` refuses a place shut
       on the day of arrival.
     - Obligations: paid over several turns (`paid`; a payment to the
       person may pass the $500 cap up to what is still owed); a missed one
       stays owed and is met late with its `onMet`; content's `missText` is
       the miss's due event and `owedTo` the person owed (`askerId` read as
       the same), who comes looking only when free and in town; an errand
       already done is met as it is made; the Journal keeps a missed one
       still owed with the open ones.
     - Content: the council counts who is free (each voting branch names
       its voters in `npcFree` and has a twin for Hollis Byrd's empty
       chair), leans toward the player's levers (Royce at 30, Curtis paid,
       a bought Royce at 20) and has an attendance branch (`playerAt:
       "loc_town_hall"` with Royce at 15; World's conditions and both
       validators read `playerAt`, true at the tick that fires the event,
       after any walk or `/skip` into it, false for a phase slept through);
       the ending settles the bridge and police threads and plants two or
       three aftermath seeds (days 21 to 30); the big run waits on the
       boats; loose ends are told to "you", hooks name the player.
     - Turn lifecycle: a late bookkeeper retry applies only while its turn
       is the newest and never moves the player; Stop while the town is
       updated keeps the narration (not recorded, no retry) and puts a
       queued line back in the box; the ending is seen only once its own
       turn commits; `Pipeline.canStop`, `cancelQueued` and read-only
       guards on every entry point (one toast, the UI's or the Pipeline's);
       new engine keys `fight`, `logUpdate`, `giftGiven`, `arcFill`;
       `validateShape` type-checks every field the engine reads, the town
       copy too, and numbers written as text load as numbers.
     - Style and the mock: brands and regional words are on the allow
       list, a lone unknown capitalised word is soft and a marked one hard;
       the mock walks to places by name, tells due events to "you", keeps a
       Say reply when people come and go, deals Curtis's Friday game, and
       its memory rewrite keeps `State.MEMORY_MAX`.
     - UI: one guard (`UI.canAct`) for everything that plays; **Play here
       instead** loads the newer game before this tab writes; the phone
       composer keeps its width and the command list spans the row; the
       expanded map is a modal dialog on a laptop too and scrolls a place
       reached with Tab into view; focus is never dropped; parchment text
       at 4.5:1 and control edges at 3:1; the recap is one notice under
       "Where things stand"; "Next: …" with ×; Stop during the town update.
     - Left open: the live grammar probe for `record_changes` and a
       recorded live opening scene (both need a real API call); a rough
       night in a public place costs nothing beyond the HP.
   - **Wave 3** (30 Oct 2026). The second code review (10 bugs, its risks
     and dead code), the second playtest (N1 to N16, D1 to D5) and the
     second visual, mobile and accessibility QA (11 defects) were fixed by
     two agents in parallel (engine with content and the mock; UI), then a
     third integration pass. Notes: each `docs/notes/*` file's "Wave 3"
     section; tests: `tests/wave3-fixes.test.cjs` and the "wave 3" tests
     in `tests/ui-fixes.test.cjs`. A purchase is never a payment, a late
     payment is remembered late, and a loose end's obligation met closes
     its thread; "until Day N" is the day a ban or a hurt ends (welcome or
     about again) in State, the absent note, the People card, the Places
     sheet and the narrator, so an accusation at cards is tonight only;
     narrator-only commands fire what is due first (the morning's visitor
     is in that `/rest`), a long wait is one scene change, and a walk's end
     brings, names and introduces the destination's people; an arrest
     tells nothing else and takes the player's weapons (a grease gun is
     none); searches always roll, fights take the target's threat, one
     "Resolved" line per thread, `/help`; names at a sentence start and
     soft brands, possessive places, the recap's reasons. The UI holds the
     focus on the control that started a turn, puts the banner under
     modals and Undo outside the live region, names place types, lists
     only known exits and fills the view with the expanded map. Left open:
     as in wave 2.
   - **Wave 4** (30 Oct 2026). The third code review (8 bugs, its risks
     and dead code), the third playtest (R1 to R11, D1 to D5 and its
     design notes) and the third visual, mobile and accessibility QA
     (defects A to H) were fixed by two agents in parallel (engine with
     content and the mock; UI), then a fourth integration pass. Notes:
     each `docs/notes/*` file's "Wave 4" section; tests:
     `tests/wave4-fixes.test.cjs`, the "wave 4" tests in
     `tests/ui-fixes.test.cjs` and `tests/integration.test.cjs`. A
     purchase in Say mode is no payment and no gift; a failed ask settles
     nothing with that person; a loose end's thread gives the story point
     only, and the Character tab's Grown line shows each entry's own gain;
     names: an adverb before a known name or what a sign "says" is no name,
     two unknown words the story points at are; a walk that lands in the
     next phase or at the council meeting tells it there, once; thrown out
     of cards onto Front Street; a due event that names a home reveals it;
     memories carry their day, so attitudes drift; grudges answer by their
     template's kind; arrests and what the player carries read a weapon by
     the head of its name; two rough nights in public and Chief Bell moves
     the player on (closing wave 2's "rough night costs nothing");
     `/cheat time` past a town event fires it; an updated game takes the
     town's plans as now written. The UI keeps the focus through layout
     changes, gives a phone on its side room to type, and styles `/help`'s
     "Commands" heading. Integration removed every guard on a function the
     file always has, merged the composer's two focus helpers, and made a
     failed queued line go back through the UI (it was dropped when
     something new was typed). Left open: the live grammar probe and a
     recorded live opening scene.
   - **Wave 5** (30 Oct 2026). The fourth code review (8 bugs, its risks
     and dead code), the fourth playtest (Q1 to Q13, D6 to D9, its prose
     items and design notes) and the fourth visual, mobile and
     accessibility QA (defects 1 to 9) were fixed by two agents in parallel
     (engine with content and the mock; UI), then a fifth integration pass.
     Notes: each `docs/notes/*` file's "Wave 5" section; tests:
     `tests/wave5-fixes.test.cjs`, the "wave 5" tests in
     `tests/ui-fixes.test.cjs` and `tests/integration.test.cjs`. In Say
     mode money to the one spoken to is a payment or a gift unless the line
     buys; a failed ask blocks a settlement only with the one asked; a
     name a person says ("Royce finally says Darnell") is an invented name,
     past adverbs and a placed speaker, and titles, street abbreviations
     and brands at a sentence start are not; memories carry the kind of turn, so a grudge answers by it;
     weapons by maker and head; the sixth instant lands where its short
     does; arrival events run that phase's clocks first; `/cheat time`
     fires what it passed in order, each dated, and `/undo` forgets a
     noted ending; a turn and the ending it brought are one `/undo`, told
     as narration, Resolved lines, recap, "This is one ending."; the
     divider before "Overnight in town"; a plan done while the player
     sleeps is narrated; plans stop after the ending; an enemy loose end
     comes back three to five days on; the repo man's seizure counts
     toward the note (`obligationPaid`); the council's keeping the police
     resolves that thread; Royce is bought or turned, never both; rough
     nights count at the same public place, a third night running (or a
     second time) costs a $25 fine, and the cell starts the count again;
     a friend's couch only when they are there now or tonight. The UI hands the
     focus on as the phone sheet slides shut, closes the phone Menu on
     widening, keeps the typing layout for the Say picker, says "One line
     is already waiting", gives a phone on its side more story, wraps
     long person-card flags, shows a hurt person one flag, and follows the
     two-column ⋯ list with the arrow keys. Integration let the rough-night
     count run on past the chief (a third night was free), told the
     narrator when someone present is hurt ("hurt: laid up until Day N",
     as the People card and the absent note say it), and renamed "the
     Saves screen" to Save / Load in the README. Left open: the live
     grammar probe and a recorded live opening scene.
   - **Wave 6** (30 Oct 2026). The fifth code review (6 bugs, its risks
     and dead code), the fifth playtest (R1 to R9, D10 to D14 and its
     design notes) and the fifth visual, mobile and accessibility QA (8
     items) were fixed by two agents in parallel (engine with content and
     the mock; UI), then a sixth integration pass. Notes: each
     `docs/notes/*` file's "Wave 6" section; tests:
     `tests/wave6-fixes.test.cjs`, the "wave 6" tests in
     `tests/ui-fixes.test.cjs` and `tests/integration.test.cjs`. In Say
     mode money to the one spoken to pays what is owed them, else is a
     gift, unless the parser read a buy, what is gained is a good
     (`State.goodNamed`) or the line orders one ("I'll take a beer");
     paying words (the rest, what's left, owe) always pay; a seizure in its
     own `onMiss` credits the debt without meeting it, and the Missed line
     says what was taken; a thread a town event resolves holds its reward
     (`thread.rewardHeld`, saved) until its news is told, and the ending's
     until its narration; what someone did to the player (`act: "own"`)
     starts no grudge, and a grudge template answers only its `about`;
     an invented person who plays pool or stands by someone is a hard
     name, a sign's back that says something is not; Colt 45 in a can is
     malt liquor, .38 rounds and buckshot are ammunition; only a pickpocket
     of someone away rolls nothing; `/cheat time` goes forward only, with a
     "Meanwhile in town, Day N" line a day and each morning's missed
     obligations; a week clear and the chief warns again; a log entry
     keeps the time its input was given (`from`) and its quiet lines their
     time and place in the turn. The UI lets the Say picker bring the
     typing layout on, wraps the `/` list's description to two lines,
     names a blank save "…, Day 1", sizes the box after Send's label,
     fills the two-column ⋯ list down the columns, puts the Say picker in
     the focus order where it is drawn, sizes the `/` list on keyboard
     changes and wraps the phone's top bar at 320. Integration drew the
     feed after a reload or `/undo` in the order it was shown (the UI side
     of R7: each quiet line kept with its time and whether the turn's roll
     and narration had been shown, `at: 'start' | 'before' | 'after'`),
     printed a `/cheat time` jump's Resolved lines under the "Meanwhile in
     town" line that told them (held for the ending, an `/undo` of the turn
     that told it lost them), and gave "Meanwhile in town, Day N" the
     news style. Left open: the live grammar probe and a recorded live
     opening scene.
   - **Wave 7** (30 Oct 2026). The one engine item the fifth QA left (the
     Journal showed a thread settled by a town event the player had not
     seen) was fixed by one agent, beside wave 8. Notes: the "Wave 7"
     section of `docs/notes/engine-state.md`; tests:
     `tests/wave7-fixes.test.cjs`. A change to a thread the player knows,
     made while applying an unseen town event or the ending, no longer
     touches its shown `status`, `summary` or `knownToPlayer`: the new
     values wait in `thread.pending` (an ordered list, one entry per news,
     saved and undone with the state) next to `rewardHeld`, and
     `releaseRewards` shows them when `newsSeen` tells that news and pays
     the held reward only once nothing is still held, so the Journal row,
     the recap's Open line, the narrator's OPEN line and the Resolved line
     change in the same step. A meeting the player walks into settles its
     thread in that turn. Engine decisions (a resolved thread never moves,
     `looseEndThreads`, World's `threadOpen`, the drift's `tied`) read the
     real value through `State.threadNow`; everything shown reads the
     shown fields. A bookkeeper change that is not held is compared with
     what the player is shown, so repeating "open" moves nothing held and
     a different status wins. Left open: a wave-6 save whose thread already
     shows an unseen result keeps showing it, having nothing to migrate
     from.
   - **Wave 8** (30 Oct 2026). The last items of the final verification
     pass (six in the code, two in the README) were fixed by one agent,
     beside the Journal hold fixed in parallel. Notes: the "Wave 8" sections
     of `docs/notes/engine-world.md` and `docs/notes/prompts.md`; tests:
     `tests/wave8-fixes.test.cjs`. `/pronouns` turns a person's ties with
     them wherever they are read (the cast block, PRESENT, the People card:
     "husband of Dewayne Mangum, son of the late Inez Crocker"; spouse,
     child, parent, sibling for they), the records left as written; a first
     name and a surname the town does not have, before what a person is or
     does or after "watch", "see", "meet" or "hear", is a hard invented
     name ("Earl Hux is cheap, Royce says.", "You watch Earl Hux playing
     pool."), while brands, the radio and what a sign says stay soft;
     `/cheat time` prints each day's Resolved lines under that day's lines;
     a missed obligation's news that its missText tells is seen once that
     is told, not repeated in "Overnight in town"; a plan's price changes
     and the people its thread links to no longer make it seen wherever the
     player is, only at its own place; the mock gives with "hand", searches
     for "anything" without making it an item, names a skip's crowd once
     and tells the due events briefly, one it has no room for waiting for
     the next narration instead of being marked done. The README says
     `/undo` is for the current sitting and lists what a live session
     should still check (the newer packets, Say-mode money, how often the
     name check rewrites, the cost of a turn). Left open: those live
     checks.
   - **Wave 9** (31 Oct 2026). The first live turns of the round (the owner
     playing the Say-mode money rule) found what the mock could not: told
     the player's cash on CARRYING, the narrator had Jodie say "You've got
     five bucks left to your name" after a $20 tip from $25. Notes: the
     "Wave 9" section of `docs/notes/prompts.md`; tests:
     `tests/wave9-fixes.test.cjs`. The packet marks the cash as the
     player's alone, WHAT PEOPLE KNOW and both style guides say nobody in
     the scene sees it, and `Style.check` makes a spoken line that knows
     the total (digits or words, before or after what the input hands over)
     a hard problem, rewritten once; the player's own figure, a price and
     narration outside quotes pass. Left open: the rest of the live list.
   - **Wave 10** (31 Oct 2026). The owner asked for a card game they can
     see ("Poker is so confusing with texts. When playing poker, there
     should be a proper ui to see everything and a cheat to win"), built by
     one agent. Notes: the "Wave 10" sections of
     `docs/notes/engine-world.md` and `docs/notes/ui.md`; tests:
     `tests/wave10-cards.test.cjs`. The card game is five-card draw against
     the dealer at a table in the feed: a `Cards` module (the deck, hand
     ranking with its tie-breaks, the dealer's draw) deals from a generator
     seeded by the game's seed and the turn, so `/undo` deals the same hand;
     the player holds cards and draws, or folds; the better hand wins (the
     stake either way, a split pot moves nothing, a fold costs half) and the
     money moves through `State.apply` as before. Wits is a read of the
     dealer (right 55% + 12% a point, 50 to 95%), not the result. A marked
     deck turns the dealer's cards up and is the only roll, its fumble
     caught with every old consequence; the accusation without one is gone.
     `/cheat cards` stacks the next hand so the player wins it, with no roll
     and nothing on record. The table is built from nodes, kept on the log
     entry and drawn again in place after a reload or `/undo`; Stop with a
     hand open calls the turn off. OUTCOME names both hands, the
     bookkeeper's CARD GAME line and its ignored goldDelta are as before,
     and the demo tells the hands. Left open: a live narrator's telling of a
     hand.
   - **Wave 11** (31 Oct 2026). QA played the wave 10 table on phones and
     laptops and found two high, seven medium and twelve low items, fixed
     by one agent with four of its suggestions. Notes: the "Wave 11"
     sections of `docs/notes/engine-world.md` and `docs/notes/ui.md`;
     tests: `tests/wave11-cards.test.cjs`. A dealt hand is final: Stop
     with it open folds it (the fold price, now half rounded up, and the
     marked deck's catch roll), a narrator that fails, is stopped or
     declines after the showdown leaves the hand told in one plain engine
     line, and a page closed on a hand finds it on the next load (folded,
     or as played); `/reroll` replays a hand from its record and rolls only
     the catch. The title screen waits for an open hand. A bet said in Say
     mode deals when said to the dealer or to everyone. Stakes come from
     figures or words, all in is all the cash, a capped or defaulted stake
     is said. The read is 60% + 12% a point and reads on the man; it is
     hidden over a marked deck and says afterwards whether it was right.
     Caught, the ban names the first day the bar is open, the dealer will
     not deal for a week (or while colder than -10) and his due events
     wait; nobody dealing says when he deals. `/cheat cards` lives in the
     game (survives a reload and `/undo`). The table's head takes the
     focus and names the group, a card says whether it is held, the
     keyboard ring is not the Hold edge, Draw and Fold say what they do,
     drawn cards are marked, the catch roll is labelled, the cash follows
     the hand at once, a short phone opens the table at its head, and suit
     signs ask for text presentation. Left open: a live narrator's telling
     of a hand, as before.
   - **Wave 12** (31 Oct 2026). A second QA pass over the wave 11 table
     found three medium and ten low items, fixed by one agent. Notes: the
     "Wave 12" sections of `docs/notes/engine-world.md` and
     `docs/notes/ui.md`; tests: `tests/wave12-cards.test.cjs`. Once a hand
     is played the story is followed again on a phone (the narration was
     left below the fold under the "New" pill), and the title screen's
     refusal shows above the table with the focus on its head. A hand left
     on the table is bound to the game, the turn and the story it was
     dealt in, and to its tab: any load that does not match (an older save
     of the same game, another game, New game) drops it; another tab that
     takes the game over folds it there, and the first tab's table is void.
     The dealer's invitation waits while he will not deal for any reason.
     A `/cheat cards` hand resumed after a reload spends the cheat. The
     catch roll reads "Keeping the marks from Curtis", a closed page's fold
     "You left the table, so you fold", and a narrator that fails after the
     showdown says so and how the hand stands, with no "try again". "I bet
     he is lying" is talk, not a bet; "a fiver", "half my money" and "$0.50
     is no stake" are stakes as said; every line about a ban names the
     first day the place is open; the demo names someone not met as the Say
     picker does. Left open: a live narrator's telling of a hand, as
     before.
   - **Wave 13** (31 Oct 2026). The owner asked for Texas hold'em beside
     five-card draw ("Keep both and build holdem too"), for tables with
     "more than the 2 of us", and for a cheat that "narrates my win without
     playing" and a way at the start of a hand to "skip the whole game and
     win"; built by one agent. Notes: the "Wave 13" sections of
     `docs/notes/engine-world.md`, `docs/notes/ui.md` and
     `docs/notes/content.md`; tests: `tests/wave13-holdem.test.cjs`. The
     game is named in the words or remembered (`flags.cardGame`, an
     engine-only State op); the first time the table opens with a chooser
     (Stop there costs nothing). Five of the Low Water's regulars are card
     players (`cardplayer`): per hand none, one or two of those present sit
     in ("deal everyone in", "heads up" steer it). The stake is the most
     anyone can lose, so there are no side pots; hold'em antes and bets a
     fifth of it, four streets, no raises, best five of seven; the seats
     play by hand strength and nature, deterministically from the hand's
     seed, and draw seats draw by the dealer's rule. The table shows a row
     a seat with a status cell, the board, a pot line and the street's
     buttons; reads name a seat when it bets. `/cheat cards` works at
     hold'em; `/cheat win` (armed in the game) and a Win (cheat) button on
     every open table end the hand the player's, told as a plain win. A
     card player who loses big to the player, or takes a pot off them,
     remembers it. Everything waves 11 and 12 built for a hand (Stop, a
     closed page, another tab, the redraw, `/reroll`) works for both games
     and any street. Left open: a live narrator's telling of a hand, as
     before.
   - **Wave 14** (31 Oct 2026). A QA player played about 300 hands of the
     wave 13 table and found 4 bugs, 11 rough edges and 9 nits, fixed by
     one agent as decided (all but `/undo` dealing the same hand again,
     kept by design). Notes: the "Wave 14" sections of
     `docs/notes/engine-world.md` and `docs/notes/ui.md`; tests:
     `tests/wave14-holdem-fixes.test.cjs`. The Win (cheat) never changes a
     card the player has seen (their own, the board so far, every seat's
     with a marked deck): only what is unseen is dealt so their hand is
     the best, and when nothing can do that the others fold to them and
     they take the pot as it stands, so no tie and no weaker hand ever
     takes it. The player folding with a bet unanswered no longer ends the
     hand for the others: whoever owes the bet calls or folds it, the rest
     is checked down, and a seat that never matched a bet cannot win it
     (Stop, a closed page and another tab the same). A card player is
     marked by a hand only for $10 or more (a loss of the most it could, or
     its share of the player's money), once a day. On a phone the table no
     longer jumps back to its head at every press: the player's cards and
     the buttons stay in view. A new street starts with the statuses
     cleared, five cards up is the Showdown, a verdict shows only where the
     cards were shown, the head's pot is the real one (a fold at draw too),
     hands of one name are told apart by their kickers, a stake that is not
     a multiple of $5 says "at most $20 in" (and the narrator "of the $23
     named"), and Check alone says there is no room for a bet. `/cheat win`
     typed with a hand open is the Win (cheat) control and `/cheat cards`
     says the cards are dealt; the switch hint is on the chooser and the
     newest finished table only; `/reroll` after a cheat-win hand says
     "Nothing to reroll: that hand was yours." (only `/undo` arms the cheat
     again); the chooser has its own status line, and another tab taking
     over at the chooser takes the turn back with nothing lost. The cheat
     hands vary (at hold'em a set, the nut flush, a straight, a full house
     or four of a kind against hands that lose; at draw a full house, a
     flush or a straight). The demo reads "a hand of cards", "Mind if I sit
     in?" and a game named in a short line as a bet, says "Curtis Pruett
     folds to you" heads up, and never has the people at the table
     "arrive" after the hand; "draw to an inside straight" is no game. The
     Win (cheat) control is 44px tall on a phone. Left open: a live
     narrator's telling of a hand, as before.
   - **Wave 15** (31 Oct 2026). A verification QA pass over the wave 14
     table confirmed all 24 of its fixes and found one rough edge and seven
     nits, fixed by one agent as decided. Notes: the "Wave 15" sections of
     `docs/notes/engine-world.md` and `docs/notes/ui.md`; tests:
     `tests/wave15-table-polish.test.cjs`. A draw hand left open in a game
     saved before wave 13 (no game stored with it) folds on load at the
     normal price instead of opening the chooser, and Stop at a chooser with
     no line to put back says only "Stopped. Nothing lost." Hands of one
     name at a showdown are named to one depth from the first kicker
     ("king-jack kickers" / "king-ten kickers" / "nine-eight kickers"). A
     cheat deal at hold'em gives the other seats hands that differ from one
     another when the deck allows (two alike in about 1 of 400 five-seat
     deals, from 184), every one still losing. After a hand only the dealer
     and the seats are left out of who arrived, in the demo and in the
     narrator's packet. After a press the focus goes to the table's first
     button, in view; the head has it only when the table first appears.
     With a hand open `/help` works and `/undo` says to finish the hand or
     Stop it first. The demo reads "Mind if I join you for a hand?", "I take
     a seat at the card table", "I sit at the table" and "Deal me into the
     game" as bets where a dealer sits, and "Count me in" or "I'm in" with
     the cards, a hand, the table or the game named, or right after a hand.
     A game named and then put down ("draw poker is for old men") is the
     one being left. Left open: a live narrator's telling of a hand, as
     before.
   - **Wave 16** (31 Oct 2026). The owner, playing on a phone: "Let me undo
     multiple times. I was in the middle of a poker game and I can't undo
     to the start of the game."; then, for turns played as plain text on
     the build before the card table, which have no undo step anywhere, a
     way to strike them from the story. Built by one agent. Notes: the
     "Wave 16" sections of `docs/notes/engine-state.md`,
     `docs/notes/engine-world.md` and `docs/notes/ui.md`; tests:
     `tests/wave16-undo.test.cjs`. `/undo` with a hand open (typed, the
     Undo link, which now shows with a hand or the chooser open, or the ⋯
     list's Undo) takes back the whole turn that dealt it, free, at the
     chooser, at draw and on any hold'em street, with a marked deck too: no
     fold price, no catch roll, nothing recorded, the table and the line
     out of the story, the line back in the box, the stored hand dropped,
     the pipeline free, a cheat the hand spent armed again ("You took back
     the last turn; the hand is off the table."); Stop still folds at a
     price. The undo stack (20 steps, about 8 MB at most) is kept in
     IndexedDB for the game in the autosave, written a moment after each
     step and when the page is hidden, never by a tab another tab has
     taken over; Continue and Play here instead read it back (its steps up
     to the turn loaded), a new game, a slot, an import or the previous
     autosave start it empty and clear it, and without IndexedDB undo is
     the page's own as before, with nothing said. `/undo 3` and `/undo all`
     take back several steps, every notice ending with how many more can
     be ("2 more can be taken back.") and the Undo link's name counting
     them; asked for more than there is, it takes back what it can and
     names `/rewind` for the rest. `/redo` (`/redo 2`, `/redo all`) puts
     back what an undo took, in memory only, emptied by the next step
     played or another game. `/rewind N` (`/rewind to turn 12`, `/rewind
     day 2`) strikes turns from the story from the records that carry a
     turn (the log, memories, journal notes, progression, seen marks, who
     was met, people and places first named then that nothing else names),
     sets the clock back to when the first struck turn began and says what
     it cannot take back (money, health, things carried, feelings, where
     the player is, what they heard); it is one undo step, an engine-only
     op (`rewind`), and the turn count goes on. `/cheat cash <amount>` sets
     the cash (one undo step, nothing in the story). The fold on load after
     a reload is one step back to before the bet, and `/undo` after an
     update still takes back exactly the update. Left open: a live
     narrator's telling of a hand, as before.
   - **Wave 17** (31 Oct 2026). The owner's live game showed "What changed
     this turn could not be recorded yet (the bookkeeper did not answer)"
     on every turn, and the debug view had the cause: HTTP 400, "The
     compiled grammar is too large". The API had stopped accepting the
     bookkeeper's `record_changes` schema (45 properties, six enums; the
     earlier live probe had passed 46), so nothing a turn changed was
     recorded, both attempts. Notes: `docs/API_NOTES.md` ("record_changes
     and the grammar limit"), `docs/notes/prompts.md` and
     `docs/notes/transport.md` Wave 17; tests:
     `tests/wave17-grammar.test.cjs`, with `tests/api.test.cjs` and
     `tests/prompts-fixes.test.cjs` following. The schema is held at the
     shape known to pass live that morning: 41 properties and four enums.
     `npcFates` and `memoriesSettled` cross the wire as "npc_id: ..."
     strings, which `Api.recordFromWire` turns into the engine's objects
     (the engine, the demo and `World.knockDown` are unchanged); the clock
     delta and the seed trigger type lose their enums (State checks them).
     If the API refuses the grammar again, the bookkeeper asks once more
     with `record_changes_core` (the thirteen essentials), fills the rest
     in empty and logs it, so the turn is still recorded. Deployed to
     `main` the same hour.
   - **Wave 18** (31 Oct 2026). The owner: "Make the poker game
     interactive, as in I decide how much money to add, go all in, etc.";
     then, with Curtis stating the table's terms in the story ("$20 to
     sit, $1 ante"), the earlier build's $4 bet kept as a house rule, the
     house game limit and no limit something the player asks for. Built by
     one agent with the two amendments. Notes: the "Wave 18" sections of
     `docs/notes/engine-world.md` and `docs/notes/ui.md`; tests:
     `tests/wave18-betting.test.cjs`. The stake is the buy-in and every
     seat sits with it, so the stacks start equal and there are no side
     pots; the house rules come from it: a twentieth to ante (`anteFor`,
     $1 at $20) and a fifth a bet (`unitFor`, wave 13's unit, $4 at $20),
     in the head ("$20 to sit · $1 ante · $4 limit"), in words once on the
     chooser or the first deal ("Twenty to sit, a dollar ante, four-dollar
     limit."), and to the narrator, who has the dealer state them at a new
     stake. Hold'em bets on four rounds and five-card draw on one after the
     draw (the fold before the draw costs the ante), the player first. The
     house game is limit (Check / Bet $4, Call / Raise to $8 / Fold, four
     raises a round, all in only when the stack is short of a bet); an
     amount typed past it is refused by the dealer in character at no cost
     (Curtis taps the felt: "Four-dollar bets at this table."), told to
     the narrator in one clause. Asked for table stakes between hands ("no
     limit", "take the limit off", "a bigger game"), the dealer answers a
     Charm roll (cold: no without a roll; a yes: no limit at his table for
     the day, `flags['cardsNoLimit.<id>']`; a no, repeated without a roll
     that day; a fumble: a no and 5 colder), and at table stakes an amount
     control sits under the buttons (a field, − and + by the bet, Min, ½
     pot, Pot, All in; bets in multiples of the bet, the least raise the
     bet and the last raise, clamped and said). Bets can be typed with a
     hand open ("bet 8", "raise to 24", "all in", "call", "check", "fold").
     The seats bet, raise, call and bluff by strength, the price and their
     nature, from the hand's seed; the money goes in as it is bet, a bet
     nobody called comes back and the pot is shared a layer at a time; the
     record keeps every action, the structure and the pushbacks, so a
     reload, `/undo`, `/reroll`, the Win (cheat) (the bet on the table
     called) and `/cheat win` (everyone all in) work as before. OUTCOME,
     the plain line and the demo tell the big moments ("you raised to $120
     before the flop, Curtis Pruett went all in and you called"). Left
     open: a live narrator's telling of a hand and of the terms.
   - **Wave 19** (31 Oct 2026). A QA player played 150 hands of the wave
     18 table (both games, both structures, phones and laptops) and found
     the money exact everywhere; the 17 defects were in words, notices,
     layout and telling, fixed by one agent as decided. Notes: the "Wave
     19" sections of `docs/notes/engine-world.md` and `docs/notes/ui.md`;
     tests: `tests/wave19-betting-fixes.test.cjs`. An ask for table stakes
     needs words plainly about the game's stakes ("no limit" not followed
     by to, on, of, for or in; "a bigger game" not followed by "than")
     aimed at the dealer: said to him in Say mode, the parser's targets,
     his name, or the game or table named (`STAKES_GAME`); a parser that
     aimed the line at someone else is never overridden ("There's no limit
     to what I'd do for her" and a whiskey from Loretta "no limit on the
     whiskey" are talk and a purchase). The demo reads "shove" or "push"
     as an attack only with a person to shove, and betting words typed
     just after a hand at this table ("all in", "shove", "bet 10", "raise
     30", "call", "check", "fold") are a notice ("No hand is on the table.
     'Another hand' or 'deal me in for $20' starts one."), the line kept in
     the box, no turn (`Pipeline.betweenHands`). Stop, a closed page and
     another tab say what the fold cost ("the $15 you put in is gone", "the
     $1 ante is gone"). The status line follows every move at once (a
     nudge is read again, or goes, when the table is drawn again). The
     first deal keeps the player's cards and the controls in view when the
     table is taller than the story (the head at the top only when it all
     fits), and at 360px and under the rows from the cards to the hint sit
     closer and the board's cards are smaller, so at 320×640 the player's
     cards, the buttons and the amount stay in view at every text size.
     The amount control says each change (`clampWhy`, `sizeWhy`: "Bets go
     in twenties: $50 rounds up to $60.", "That would leave you less than
     a bet, so it is all in $110.", "Half the pot ($60) would leave you
     less than a bet, …") and Enter commits only what the field and the
     button show. A fold is told once across OUTCOME, the plain line and
     the demo (`betMoments` returns the folds it told; the player's own
     fold is told with its cost). Typed with a hand open: "call $8", "raise
     it to 30", "I'm going all in", "I fold", and at the draw "draw 3"
     (Draw when exactly that many are not held). The dealer's pushbacks
     are kept on the stored hand through a reload; the limit refusal names
     the buttons ("All in $19"). The terms are told when the stake or the
     structure differs from the last hand at this dealer ("Tomas Reed
     sits down at Curtis Pruett's twenty-dollar table ($1 ante, $4
     limit)"), and
     the demo has him state them before the hand; a hand Stop folds stays a
     plain line, by design. "A hundred-dollar ante", never "a a"; "Dr." and
     an initial end no sentence in the demo; one `validMove`. Left open: a
     live narrator's telling of a hand and of the terms, as before.
   - **Wave 20** (31 Oct 2026). A verification QA of the wave 19 table
     confirmed its fixes (the money exact over 110 more hands) and found
     eleven leftovers (N1-N11), fixed by one agent as decided. Notes: the
     "Wave 20" sections of `docs/notes/engine-world.md` and
     `docs/notes/ui.md`; tests: `tests/wave20-table-words.test.cjs`. The
     demo reads "shove" or "push" as an attack only with a person as the
     verb's own object ("I shove Loretta", "push him", "shove the old
     man"), never "I push my chips toward Curtis", "shove, Curtis" or "I
     push past Curtis to the bar"; a push of the chips, the money or the
     stack is all in with a hand open and the notice right after one. The
     ask for table stakes reads its words and its scene alike in the engine
     and the demo (`stakesWords`): a limit that is someone's, that
     something has, knows or is, or that is without ("Curtis, your greed
     has no limit.", "He'll play without a limit, that one.") is talk; the
     ask words alone ("no limit", "Take the limit off.", "Raise the
     stakes.") are an ask at the dealer's table with him there, said to him
     or done with nobody else as the target, and take no time; at a table
     already no limit "deal me in for $50, no limit" deals. A typed amount
     the table changed that ends the hand leaves "Your $70 went in as all
     in $95: that would have left you less than a bet." under the result
     (on the record, `amountWhy`), its note on the status line until the
     narration arrives. "all in, Curtis", "I bet $20, Curtis" and "all in
     at the table" sit down; the terms are told at the next hand after one
     told in a plain line (Stop, a closed page, a narrator that failed:
     `plain` on its record); "Prof.", "Sgt.", "Rev.", "Jr.", "Sr.", "Lt.",
     "Capt.", "Gen.", "Col." and "Hon." end no sentence; "another hand"
     plays at the last stake at the table that day; "I'm calling", "I see
     your bet", "I'll see that", "draw a card"; the amount field says a
     minus ("Bets are at least $4.") and cents ("Whole dollars at this
     table: $60."). Under 600px of height the hint is one short line
     ("Check or bet." and the Win (cheat)), the terms and the Stop price
     the button row's title and the status line's, so at 320×568 with
     Large text and five at the table the cards, the buttons, the amount
     and the Win (cheat) are in view on the first deal and after every
     press. Left open: a live narrator's telling of a hand and of the
     terms, as before.
   - **Wave 21** (31 Oct 2026). The owner, at last call with Jodie: "I
     can't talk to Jodie now cz the clock moved forward by itself?" A long
     action at night rolled the clock into the next morning, so the scene's
     people were gone. Night now holds one long too: a long at a night not
     yet late lands in the small hours (`time.late`, no phase passed, no
     tick); the second long, `/wait`, `/skip`, a rest or a defeat bring the
     morning. And `/cheat time` may go back as well as forward ("Clock set
     back to Day 1 · Night. What has already happened stays in the story."):
     nothing is caught up and nothing told is untold. And `/cheat success`
     gives a success (never a partial): with a penalty and a hard target the
     die that reaches the target, or the 20 when nothing less does (the
     owner, Tired at Charm -1: "Charm 19 - 2 = 17 vs 18 · Partial"). Tests:
     `tests/wave21-night-clock.test.cjs`; wave 6's forward-only test follows.
   - **Wave 22** (1 Nov 2026). The owner, at Pittman's in the morning: Jodie
     Strayhorn said "Low Water, back door, half past ten. Nobody's in before
     eleven. Come by yourself and knock twice", the player went and
     knocked, and the engine still had Jodie on her own schedule, so she was
     not there and Loretta said "Nobody's back there right now." A meeting
     someone agrees to in the story is now kept by the engine. Built by one
     agent. Notes: the "Wave 22" sections of `docs/notes/engine-state.md`,
     `docs/notes/engine-world.md` and `docs/notes/prompts.md`; tests:
     `tests/wave22-appointments.test.cjs`, with `tests/pipeline.test.cjs`
     following the bookkeeper packet's seed line. The bookkeeper is told
     (prompt only: `record_changes` was unchanged on main, 41 properties; since the merge with the relationship branch it is wave 32's, 34 properties) to record a
     meeting as one seed, a location trigger with the place (a day trigger
     for another day, the place named), the effect starting with the
     person's full name and saying where and when. A seed planted through
     `newSeeds` that names someone in the cast (a full name, or a first
     name nobody else has; alive, in town, free) and a place is an
     appointment (`seed.appointment = { npcId, locationId, day, phase,
     phases, spot?, hour? }`): the time words give the phase ("half past
     ten" and "before opening" the morning, "noon" the afternoon, "supper"
     the evening, "last call" the night; an hour by 5-11, 12-16, 17-20 and
     21-4; none: the rest of today, or the whole of a later day), the day
     comes from a day trigger or "tomorrow", "tonight", a weekday, and a
     time already past today is tomorrow's. The person is at the place for
     those phases (visits, kept with the seed's id; a later day's at its
     morning; a visit for a phase still to come now outlasts the clock's
     step), and someone with the player whose meeting elsewhere is this
     phase only leaves the scene (the next narration shows it). The
     narrator hears "APPOINTMENTS: Jodie Strayhorn at the Low Water (back
     door, half past ten) this morning, as agreed" until the player gets
     there, the People card says "Meeting you: the Low Water, this morning
     (back door, half past ten)", and the seed fires as a walk lands there
     or a turn there begins in one of those phases (told in that
     narration), at the end of a turn there, or as the last phase ends with
     the player there. Missed: the seed goes, the person remembers "waited
     for <player> at <place> and they never came" (weight 1) and is 3
     colder, and a quiet line says "Jodie Strayhorn waited at the Low Water
     and you never came."; a person who can no longer keep it drops it
     quietly; `/cheat time` past one misses it the same way. `/undo` takes
     a meeting back with its turn, and `/rewind` strikes a seed planted on
     a struck turn (model seeds carry their turn now). The demo has someone
     agree to "meet me at <place> <time words>" said to them in Say mode
     ("Jodie Strayhorn nods. "The Low Water, tonight."") and its bookkeeper
     records it. Left open: the demo's other "find me at ..." lines stay
     talk, as before.
   - **Wave 23** (1 Nov 2026). The owner: "What can i use fact for? I
     thought it was asking a question about a character" ("/fact how to
     seduce Jodie" became a protected "fact" on her card and cost a point).
     `/fact` now refuses a question or a how-to (a question word first, or a
     "?" at the end) at no cost, with what a fact is for and a pointer to
     asking someone in the story; the command list and the README row say
     "make a statement true". Test in `tests/wave21-night-clock.test.cjs`.
   - **Wave 24** (1 Nov 2026). The owner paid Jodie about $4,200 and Carter
     $6,850 from cheated cash, the story counted it "paid in full", and the
     cash barely moved: the bookkeeper's `goldDelta` was held to $500 either
     way a turn. The cap now holds only what the player gains (the model
     never invents money); what they hand over is held by what they carry,
     the affordability check being the whole guard on spending. README "What
     one turn can do", `docs/notes/engine-state.md`; test in
     `tests/wave21-night-clock.test.cjs`, the engine-state test follows.
   - **Wave 25** (1 Nov 2026). The owner: "I can't talk to Jodie". The
     story had Jodie say she would come to the player's room in ten minutes
     and then wrote her slipping in, but the engine's scene had her on her
     schedule, so the Say chips did not list her. `Pipeline.noteArrivals`
     now reads each narration after the introductions: a cast member named
     as the subject of an arrival outside quoted speech ("Jodie slips in",
     "Curtis Pruett shows up at the door", "Royce knocks and lets himself
     in") gets a `visits` entry for this phase where the player stands, so
     they are in `npcsAt`, the parser's presence, the chips and the People
     tab; never the dead, the gone, the arrested, the laid up or someone
     already here; a debug line "walked in by the story" records it. The
     bookkeeper's meeting rule also counts "I'll come by in ten minutes" as
     a meeting at the player's place, now. Tests:
     `tests/wave25-arrivals.test.cjs`.
   - **Wave 26** (1 Nov 2026). The owner: "It will be good to have a side
     panel with something like 'Objectives' to track what people asked me to
     do, by when, and details about the objectives (that I know of)." Their
     chronicle: Carter Sturdivant offered $500 cash for copies of the
     station's debts from Darlene Pittman's back office before the council
     vote, and Travis Cagle asked the player to say nothing about his parked
     cruiser and to report Boyd's questions; none of it was anywhere but the
     story. Built by one agent. Notes: the "Wave 26" sections of
     `docs/notes/engine-state.md`, `docs/notes/ui.md` and
     `docs/notes/prompts.md`; tests: `tests/wave26-objectives.test.cjs`, with
     `tests/shell.test.cjs` and `tests/mobile.test.cjs` following the fifth
     tab. The bookkeeper is told (prompt only: `record_changes` is unchanged,
     41 properties, the same schema; 34 since the merge with the relationship branch) to record a favour or a job asked of the
     player as one seed: a day trigger with its deadline's day, else an npc
     trigger with the person who asked; the effect starting with that
     person's full name and saying what they asked, the reward or the threat
     and the deadline in words; the bookkeeper's TURN line numbers the week
     ahead ("DAYS: Day 1 Thursday, ..., Day 8 Thursday."), so "before
     Tuesday's vote" can be a day. A model seed that is no appointment and
     names someone in the cast (wave 22's person matcher; alive and not gone)
     is an ask: `seed.ask = { npcId, dueDay?, reward? }` (the day trigger's
     day; the words after a semicolon or a dash, else a sum offered, else "or
     else ..."). Nothing changes in how seeds fire. The side panel's fifth
     tab, **Objectives** (after Journal, on the laptop and in the phone's tab
     row), lists from State on every draw: Asked of you (`State.asks()`: who,
     what, by when, the stakes; "(no longer in town)" for someone dead or
     gone), Meetings (`State.appointments()`), Owed (open, and missed but
     still owed, with the day, the status and what is paid), Threads you know
     of and Loose ends, newest first, each section only when it has
     something; each entry opens on its details (open by default on a
     laptop): the whole text, the person, the place, the day and the turn it
     was asked on with that turn's journal line. Its label counts asks,
     meetings and owed ("Objectives · 4"). A tab row that does not fit its
     labels whole steps down (`UI.fitTabs`): widths that follow the labels, a
     smaller face, "Goals", then "You" for Character, then the smallest face
     (a 320px phone in the test browser reads "Goals · N"), every tab at
     least 44px wide. `/recap` adds "Asked of you:" after "Open:" and the
     People card "Asked you:" under "Meeting you". The demo has someone asked
     "what do you want from me" in Say mode ask for the outboard part by the
     day after tomorrow, and its bookkeeper records it. Left open: the
     one-plan-a-turn cap (`modelSeedsPerTurn`) is shared by asks and
     meetings, and a game's seeds planted before this wave are not made asks.
     Wave 26 was built twice in parallel, on main (this Objectives tab) and
     on the relationship branch (its A1, under direction change 11 below);
     the two met in one merge (3 Nov 2026), and the relationship waves keep
     their numbers 26 to 32.
11. **People who remember** (owner, 1 Nov 2026: "plan a complicated
    relationship system that isn't 2 dimensional, what we have now is very
    basic"). One number, `attitude`, decided more than twenty unrelated
    things, the bookkeeper picked it, drift erased earned warmth, and
    nothing remembered why. The plan is `docs/RELATIONSHIPS_PLAN.md` (its
    appendices in `docs/relationships/`: the audit, the design, the review
    and the integration plan, which has each wave's scope, files and tests):
    six tracks per person (liking, trust, fear, knows-you, spark, owed),
    events instead of deltas, memories that carry their cause and fade by
    class, a stance in twelve phrases, leverage as a record, an airtight
    guard for anyone under 18, and in tier B the town as a graph. Eight
    waves, A1 to A5 and B1 to B3, each leaving the game playable and the
    suite green.
   - **Wave 26** (1 Nov 2026). A1, "The tracks under the number", a
     refactor: every number the game shows or stores is what it was, and
     no existing test changed. A new module `Rel` (between State and Town,
     on `window.Game`) is pure: frozen tables (`EVENTS`, 41 events plus
     `card_win`, `card_loss` and `unwanted_advance`; `TRAIT_AXES`, `DECAY`,
     `CAPS`, `SETTLE`, `BANDS`, `STANCE_GRID`, `CUES`, `GATES` and the
     rest) and functions (`recompute`, `applyEvent`, `landTo`, `stance`,
     `cue`, `reasons`, `isMinor`, `eligible`, `rng`, `debugLine`) that State's
     ops call and write. Every person carries `rel` (`start`, `everyday`,
     `fix`, the repeat counters, `asks`, `owed` and the cache); a track is
     start + what each typed memory still carries (four fading classes, one
     fear clock, settlements that combine and never lock) + everyday + fix;
     `attitude` stays as the stored alias of liking (`relWrite`), and a
     direct write to it holds. `attitudeDelta`, `attitudeChanges` and
     `meetingRep` land in everyday with today's exact meaning (past its
     bound of 15 the rest goes into fix); new: the `socialEvent` effect op
     (29 ops), and the engine keys `socialEvents`, `relSet` (World's
     `forceAttitude`) and `relDay` (the morning: the old drift exactly).
     `editPerson` takes `rel`; `setMemories`, `mergePeople` and an edit's
     memories leave the tracks where they were; `/rewind` strikes stamped
     settlements, owed entries and asks; `state.leverage` and
     `state.known` start empty. Spark is 0 for everyone (no romance list
     yet) and refused at every writer for a minor. Debug's person line ends
     with `w t f k s · stance`. `Rel.rng` and `Dice.burn` exist for wave
     27. `docs/notes/engine-state.md`; tests:
     `tests/wave26-rel-tracks.test.cjs`.
   - **Wave 27** (1 Nov 2026). A2, "What the engine sees, people remember
     for what it was". The engine's own events are typed: a fight is one
     memory (`hit`, raised x1.4 by a second hit, replaced by the third's
     `beat_down`; a swing that misses is `shoved`), `threatened` from an
     intimidate roll, `stole_from` and `caught_you_at` from a theft or a
     sneak, `gift` and `bribed` once money or a thing has moved (the
     bookkeeper's apply, `opts.engineEvents`), `spent_time` and knows-you
     (`relTurn`), kept and broken words from the loose ends' obligations
     and the appointments, `cheated`, the card seats' `card_win` and
     `card_loss`, `rescued` from a seed marked `danger` (never danger the
     player made). The people who saw it take one lighter copy a scene (the
     old weight-3 witness memories retired); the bookkeeper's events of a
     class the engine recorded are dropped and its legacy
     `attitudeChanges` and `newMemories` for that person yield. Fading
     replaces the drift (only the everyday bucket drifts, on days unseen);
     a grudge come due softens its memory (`relSettle`). The gates read the
     tracks: the dice (`Rel.rollMod`), fear's no-roll compliance with the
     d20 burned, rescue on a defeat, the grudge (an unsettled weight-3 harm;
     a beat-down on someone tough is answered at once), the report to a
     protector (content `protector`, `TOWN_DATA.policeHead`, four
     `GRUDGE_TEMPLATES` of kind `report`; on `Rel.rng` sub-streams so the
     dice and clocks do not shift), the shop that won't sell. Town
     reputation moves on public events (`World.driftReputation` keeps only
     the factions' part) and the town tier gains "feared". `/fact` writes a
     relationship fact into `rel.start` (`relStart`, which the loose ends'
     shift uses too). New engine-only keys (never effect ops; the 29 ops are
     unchanged): `relTurn`, `relAsk`, `relSettle`, `relStart`.
     `docs/notes/engine-state.md`, `engine-world.md`, `content.md`; tests:
     `tests/wave27-rel-engine.test.cjs`,
     `tests/relationships-examples.test.cjs` (the design's examples 4 and
     7).
   - **Wave 28** (1 Nov 2026). A3, "The bookkeeper names the act, and
     minors are protected before the story is told". `record_changes`
     sends `socialEvents` lines in place of attitude deltas and memories
     (34 properties, three enums; the core 11), and `parse_action` a
     nullable `romantic` (14); `EVENT_RULES` and `MEMORY_WORDS` are the
     rubric, and `MEMORY_RULES` stays word for word for the Upgrade
     rewrite. State applies the model's events as a whole (presence,
     `Rel.wireEvent`'s preconditions and downgrades, the humiliation, the
     caps, the engine's events first); an apology settles by its words.
     Trust gates the dice for a lie, a difficulty floor, the secret, the
     couch, the card seats and dealer, rumours and favours (liking 50,
     trust 20, a help to answer; templates' `needs`). The minor rule is
     the engine's, before narration: `Rel.romanceTurn` (the flag, the
     phrase list, the bookkeeper's romance for a minor set aside), the
     narrator's UNDER 18 line every turn, the light row on one signal and
     the full row on a named target with two (`World.minorAdvance`: the
     guardians, the reports to the police head or `TOWN_DATA.policeFallback`
     (Sheriff Hoyt) or the news, reputation -10 outside the cap); a hit or
     threat on a minor reports too (`World.minorHarm`); coercion (a
     romantic ask with a threat) is refused with no roll and reported
     (`World.coercion`); the player under 18 or with no age is never
     flirted with; intimate scenes fade to black (the cached style block,
     +18 tokens). Content: `start` and `axes` on ten people, three report
     templates, favour `needs`; the validator and `docs/CAST.md` follow.
     Debug can export the bookkeeper's turns as JSONL for the labelled eval
     (Settings, Advanced, "Keep bookkeeper packets").
     `tests/probe-grammar.cjs` checks the schemas live and has not been
     run (it needs a key). `docs/notes/prompts.md`, `transport.md`,
     `content.md`, `engine-state.md`, `engine-world.md`; tests:
     `tests/wave28-social-events.test.cjs`, `tests/relationships.test.cjs`,
     examples 1, 3(b) and 5 in `tests/relationships-examples.test.cjs`.
   - **Wave 29** (1 Nov 2026). A4, "What people hold: wanting, leverage
     and favours". Spark is live for the twelve adults of the shipped
     `TOWN_DATA.romance`: welcome is decided before narration (`Rel.welcomeOf`,
     the narrator's `ROMANCE (decided by the engine)` line), statuses with
     hysteresis read caring liking (liking less the flirts' own,
     `wRom`) and earned distrust ("using you" needs it or the mercenary
     flag), a status's feed line prints once a week (`rel.status = { name,
     day }`), a lost one "takes the hint", a partner who sees a flirt cools
     (`Rel.jealousyOf`), `rebuffed`, and `intimate` behind every gate (both
     adults, eligible, welcome, spark 50, liking 40, trust 30, knows 30),
     fade to black and a weight-3 scar. Leverage in full: `known.secrets`
     and `secretShown`; `learned_secret` needs two `leverageKeys` in the
     narration; true rumours with `leverageOver`; `caught_you_at` with one
     witness; the secret loose end's informant holds a record from the
     start; a backed ask (the player's words must use the record) skips the
     roll at weight 2 with the d20 burned, and `Rel.leverageAnswer` decides
     (pays tomorrow up to `canRaise`, refuses, answers with violence, calls
     the bluff, "already paid"), told in a present-tense `LEVERAGE:` line;
     the payment seed; `paid` final; no goldDelta from someone owing a
     demand or on the backed turn; the obligation link inside `settle`
     (`paid_silence` for `paid_back`, missed is told, `lapsed` in a
     standoff); coming clean voids; the police bar and its lift; the
     holders' `tell` and `price` templates; `whenTold` and the inquiry seed;
     a holder's report spends the record. Favours owed: paid back unasked
     (`owedSettle`, cash only at liking 25 and trust 0), and asked for back
     twice, then crossed. Ops 31 (`owedSettle`, `leverageSet`); engine keys
     `leverageAdd`, `secretShown`; seed origins leverage, inquiry, tell,
     price. Content: Appendix C's fields on 24 people, three rumours, two
     grudge and three favour templates; the validator and `docs/CAST.md`
     follow. No cached block changed. `docs/notes/prompts.md`,
     `transport.md`, `content.md`, `engine-state.md`, `engine-world.md`;
     tests: `tests/wave29-rel-hold.test.cjs`, `tests/relationships.test.cjs`,
     examples 2, 6, 8, 10, 11, 12 and 14 in
     `tests/relationships-examples.test.cjs` (where the code differs from
     `docs/relationships/design.md` the code's numbers are pinned and the
     design says so).
   - **Wave 30** (1 Nov 2026). A5, "What people show". The number is never
     shown or sent: the People card's row is the stance in words with one
     tag, tinted by side (`UI.stanceChip`); an open card gives two dated
     reasons, how each was made good, a hidden tie's day only ("Cooler since
     Day 3. Hasn't said why."), what is held and what is owed, and "More"
     the tracks in words (Interested only for an eligible adult with a
     status; `UI.personStanding`). The editor has four sliders and
     Interested (each landing exactly), keeps every memory field, labels
     each line's kind, picks an added one's, and deletes a record (void).
     The feed ranks the band lines (`App.noteRel`, `State.FEED_RANK`,
     `State.relTouched`): two a turn, one a person, harm first; fading,
     undo and edits print none. `/recap` has Warm, Cold and Careful and owes
     favours. The narrator's PRESENT line is `to you: <stance, tag> — <two
     reasons> — plays it: <cue>` within 50 tokens (`Pipeline.toYou`,
     `turnMemory`, `reasonText`, `holdsYouTo`), plus `open to a flirt` and
     `holds you to:`; the cached blocks gain `Style.PEOPLE_NOTE` and the
     example turns lose their numbers (12,970 of 13,000). Conditions read
     `relAtLeast` and `relBelow` (`Rel.below`); the council weighs trust
     (Royce: trust 30 and knows 25; the friendly face liking 15; bought,
     trust 20; no fear branch) and the ending's Loretta liking 40. Rules
     version 9, "People who remember" (`Upgrade.peopleRemember`, no call,
     one quiet `relFill`): every older memory typed (the engine's own
     strings first, `Upgrade.LEGACY_ENGINE_TEXTS`), liking exactly the old
     attitude, trust and knows worked out, the old secret gate kept, the
     informant's record, the content still to come copied; Settings' "Rewrite
     memories in the short form first" runs version 2 before it. Tooling:
     `tests/relationships-sim.cjs` (three playstyles over 21 days, `--assert`,
     an eight-day cut in the suite), `tests/eval-classify.cjs` with an empty
     `tests/eval/labelled.jsonl`, and `tests/fixtures/make-v8-save.cjs` (a
     save made by the 56e69f5 build's own code). The live probe and the
     labelled eval are still to run with the owner's key.
     `docs/notes/ui.md`, `prompts.md`, `content.md`, `engine-state.md`,
     `transport.md`; tests: `tests/wave30-rel-people.test.cjs`, example 3
     whole in `tests/relationships-examples.test.cjs`.
   - **Wave 31** (1 Nov 2026). B1, "The town is a graph". People have ties
     to each other (`state.ties`, directed, what B is to A, liking and trust
     as base plus a turn-stamped log): both sides of every relation with
     their kind's defaults (`Rel.TIE_KINDS`, `RELATION_KINDS` through
     `kinWord`), the town's own `TOWN_DATA.ties` (62, design Appendix B, 20
     hidden with `revealedBy`) and fellows of a faction, for the people in
     town (`Rel.tiesPlan`, the engine key `tiesFill`, at a new game and in
     rules version 10). What the player does to someone reaches the people
     tied to them, one hop (`Rel.propagate`, from `State.socialEvent` after
     the witnesses): the factor by what the person is to them and how they
     feel about them (`Rel.FACTORS`; a rival negative, never the police over
     a crime nor clergy over violence; a teen's parents x1.25), saw it x1,
     heard x0.75; under 2 nothing, 2 to 4 everyday, 5 up a secondhand
     memory one class lighter (`Rel.carry`), at most 15 a turn through the
     graph. Those here at once, into their witness copy; the rest as
     `state.hearsay` by the kind of tie (`Rel.DELIVERY`: a spouse and the
     household, one home not the motel or the trailer park, overnight;
     family and work by the morning; the rest when they meet, in two days,
     or by the morning for town news), delivered in World's step i (the
     engine key `hearsayDeliver`, no Rng) with one line a night ("Word got
     round: ..."). A settlement reaches the copies; an absent victim of the
     bookkeeper's is told by whoever here is tied to them; an arrest turns
     the family against the officer (`npcStatus` `by`). A tie the town does
     not know gives the narrator no cause and the card the act and its day;
     it is found out by a rumour, a flag or a record naming it, and a hidden
     protector is read from the tie. Rules version 10, "A town that talks"
     (`Upgrade.townTalks`, no call): the ties, nothing re-spread. Debug:
     Ties and Hearsay. `docs/notes/engine-state.md`, `engine-world.md`,
     `content.md`, `ui.md`; tests: `tests/wave31-town-ties.test.cjs`,
     examples 1, 4 and 5 (B) and 9 in `tests/relationships-examples.test.cjs`.
   - **Wave 32** (1 Nov 2026). B2, "Ties that change". Telling X what the
     player holds over Y (`exposed`) moves X's tie to Y by the town's
     `TOWN_DATA.secretTies` (25, design Appendix C: Dewayne's trust in Mavis
     60 to 15 for the garage money), in front of the player and known from
     then on, with a seed where one is written (Tammy Lott after Colt
     Purvis); X takes trust +8, or liking -8 when they like Y at 60 or more
     (`Rel.MESSENGER`); Y hears who told by the tie between them (State's
     `exposeTo` queues Y's own events: overnight for a spouse or the
     household, by the morning otherwise; at once if Y is there; "Word got
     round: Mavis Mangum has heard what you told Dewayne."). `badmouthed`
     and `vouched_for` are open on the wire (the schema's description only):
     on a persuade aimed at X that worked, X's liking for Y moves -10 or +8
     times clamp((X's trust + 50) / 100, 0, 1), once a pair a day, 20 in all
     from the player's words (`Rel.wordsTie`, `WORDS_TIE`); badmouthing Y to
     someone who likes Y at 40 or more costs the player 5 of X's liking; K +2
     either way. Ops 33: `tieDelta` (the photographs of Royce and Loretta:
     Darlene's trust in Loretta -20, known) and `propagate` (the grudge
     templates' gossip along the holder's ties, edited in place). The
     narrator gets `BETWEEN THEM: <A> and <B>, strained since <why> (Day N).`
     after PRESENT for two pairs at most whose tie the player saw change,
     known ties only (`Rel.betweenThem`); the card's Ties say "wife Mavis
     Mangum, strained since Day 5" (`Rel.tieWords`). The cached blocks are
     unchanged. `docs/notes/content.md`, `engine-world.md`, `prompts.md`;
     tests: `tests/wave32-ties-change.test.cjs`, examples 2 and 11 (B) in
     `tests/relationships-examples.test.cjs`.
   - **Wave 33** (3 Nov 2026). The owner: "You didn't add the 6th one which
     is spark … In my save, jodie and I kissed … but she doesn't like me at
     all." Jodie Strayhorn, his enemy loose end, had walked into his motel
     room by the story; "I don't say anything, I lean in to kiss her" was
     parsed as a flirt aimed at nobody (Sonnet) or at Brianna (Haiku), and
     a flirt aimed at nobody went to everyone here (`Rel.romanceTurn`'s
     `open`): "Curtis Pruett is open to it". Now only a Say to everyone
     fans out; `Pipeline.romanceTarget` reads the words first (a person
     here named, else a pronoun that fits one person here, or the one the
     last turn was said to or the last narration walked in) and puts them
     in the parse's targets, the minor rule reading the same; a turn still
     aimed at nobody tells the bookkeeper so, and its `flirted` for an adult
     here is the engine's flirt, late (`Rel.wireEvent`, State's
     `lateFlirt`: welcome by `Rel.welcomeOf` then). Arrivals gain "is
     here", "in the doorway", "comes through the door", "pushes the door
     open", and a first name unique among those who could walk in. The
     owner's turn 96 places Jodie with the code as it is (that turn predates
     wave 25). README People and Updating, `docs/notes/prompts.md`,
     `engine-world.md`, design section 6.4 example 15; tests:
     `tests/wave33-romance-target.test.cjs`, example 15 in
     `tests/relationships-examples.test.cjs`.
   - **Wave 34** (3 Nov 2026). The owner, seeing Tammy Lott's Edit form with
     four sliders: "Yeah that's where it should be complicated. There is
     characters that will go from 0 to 100 easier than others. But everyone
     should be allowed to go to 100. Like if I try to romance dewayne who's
     straight, i can succeed, barely, but Jodie should be easier for
     example. You know. But everyone should have all 6. Romance and spark
     included." Every adult is eligible (`Rel.eligible`; the under-18 rules
     unchanged); `TOWN_DATA.romance` ships as tuning (`sparkRate`,
     `opensAt`, `difficulty`; Jodie and Shayla easy, the other ten normal,
     anyone unlisted rate 0.5, opens at 10, hard; `open` refused,
     `faithful: true` read as very hard: `Rel.tuningOf`). A flirt at a named
     adult past their `opensAt` is a charm roll at their difficulty, eased
     a step at spark 20 and two at 40 (`Rel.flirtDifficulty`), decided at
     resolve (`Pipeline.romanceLanded`, `Rel.romanceRolled`,
     `Rel.flirtAnswer`): critical spark 15 x the rate, success the row,
     partial turned aside kindly with no change, failure the unwelcome row,
     critical failure double the liking and an awkward weight-2 memory;
     short of `opensAt` no roll, the first free, then liking 1. The night
     keeps its gate with no roll; the late flirt reads the turn's charm
     roll. The Edit form has Interested for every adult. No schema change
     (no probe). README People and Editing the town, `docs/notes/content.md`,
     `prompts.md`, `engine-world.md`, design sections 2.5 and Appendix E,
     `docs/RELATIONSHIPS_PLAN.md` 4.3 and decision 9, `docs/CAST.md`;
     tests: `tests/wave34-romance-difficulty.test.cjs`, the flirt rows of
     waves 26, 29, 30 and 33, examples 10, 14 and 15, and
     `tests/relationships.test.cjs`'s eligibility checks.
   - **Wave 35** (3 Nov 2026). The owner: "I want 6 sliders with spark
     too.", then "Romance and spark are different.", then "Do it 7 then,
     the more detailed the better." Romance is a stored track (`m`, 0..100;
     `Rel.TRACKS` is `w t f k s m`) under the same guard as spark (0, and
     refused at every writer, for anyone under 18 and with a player under
     18; `Rel.sparkGuard` holds both). The table's `m` column grows it out
     of wanting plus substance (a flirt +2; time, confidences, favours, a
     defence, a rescue, a word kept only at spark 20 or more; the night
     +10; a rebuff, a caught lie, a broken word, a betrayed confidence
     down; weight-3 harm halves it), x `romanceRate` (the `sparkRate` by
     default); it fades on a 14-day clock. The statuses read spark and
     romance in place of wave 29's caring liking; the night reads romance
     40 in place of liking 40. The Edit form has seven sliders (Likes,
     Trusts, Scared, Knows, Spark, Romance, Owes you: the favours' net set
     by hand as one ledger entry, for everyone); the card's More shows all
     seven words for an adult, five for a minor or with a player under 18;
     Debug prints the seven. The design's decision to derive caring
     (design 2.5, plan decision 2) is reversed by the owner. Loads fill
     romance at 0, no version bump. No schema change. README People,
     Editing people and Updating, `docs/notes/engine-state.md`, `ui.md`,
     `prompts.md`, `engine-world.md`, design 2.1, 2.5 and 10,
     `docs/RELATIONSHIPS_PLAN.md` 2, 3, 4.1 and 4.3; tests:
     `tests/wave35-romance-track.test.cjs`, waves 26, 29, 30, 33 and 34,
     examples 10 and 15, and `tests/relationships.test.cjs` (its checks
     and fuzz carry `rel.m`).
12. **Creator Mode** (wave 37, 9 to 10 Nov 2026). The owner: "convert Low
   Water to a JSON so it can be used as a story pack. No hard coded story
   allowed.", and for the editor, "ideally as little as possible generative
   AI in the creator mode", and the second sample "a space station or
   starport". The town became the built-in story pack
   (`packs/low-water.json`, inlined as an inert JSON element; the eight
   content constants are gone, read through `Pack` from the pack that
   plays), with one validator in the page (`Pack.validate`, rules in
   `PackRules` with ids and classes; `tests/validate-pack.cjs` replaced
   `validate-town.cjs` and `mentions.cjs`). Every Low Water assumption the
   engine held became pack data or generic (`docs/CREATOR_GUIDE.md`, "What
   the engine used to assume about Low Water"). Dials with engine defaults
   (`narration`, `directions`, `rules`, `freedom`, `prompts`) and the
   player's per-story layer in Settings (`settings.perPack`,
   `SETTINGS_VERSION` 3). Saves name their pack (`saveVersion` 2,
   `packRef`), keep a frozen copy by hash in IndexedDB (`novatria` v2:
   `packs`, `drafts`, `frozen`), and exports embed it; Upgrade 11 "A story
   pack". The Creator screen (Library, editor, JSON tab, Prompt view, Test,
   the Dev overlay), import and export by file with the share sheet, the
   rating gate (Low Water rated adult), and the Story to Pack converter
   (the `creator` role, extraction only). The intimacy roll is on in Low
   Water too (the owner's decision). The guide is `docs/CREATOR_GUIDE.md`;
   the engineering notes, deviations and phone checklist are
   `docs/notes/creator-mode.md`; tests: `tests/wave37-*.test.cjs`,
   `tests/validate-pack.cjs`, `tests/pack-inline.cjs --check`,
   `tests/guide-doc.cjs --check`.
