#!/usr/bin/env node
// Builds demo.json, the "Demo Profile" a new device starts with: the Archidekt decks below, fetched through
// the app's Archidekt relay and matched to Scryfall cards the same way the Import tab does it.
//
//   node tools/build-demo.js
//
// To change the demo, edit DECKS and run it again.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Archidekt = require('../js/archidekt.js');
const ArchidektParser = require('../js/parser.js');
const Backup = require('../js/backup.js');

const DECKS = [
  'https://archidekt.com/decks/26319358/crazy_i_was_crazy_once',
  'https://archidekt.com/decks/27236441/aura_farming',
  'https://archidekt.com/decks/25045429/lluwen_pests',
  'https://archidekt.com/decks/28127408/merfolk',
  'https://archidekt.com/decks/27591898/assassins',
  'https://archidekt.com/decks/27811522/wolfies',
];
const PROFILE_NAME = 'Demo Profile';

// Scryfall asks for a User-Agent and an Accept header.
const realFetch = global.fetch;
global.fetch = (url, opts = {}) => realFetch(url, { ...opts, headers: { 'User-Agent': 'MTGTracker/1.0', ...(opts.headers || {}) } });

// scryfall.js is a browser script (no module.exports): run it and take the Scryfall object.
const Scryfall = vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../js/scryfall.js'), 'utf8') + '\nScryfall;');

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// The Import tab's resolveEntries (js/app.js): exact printing, then name, then fuzzy name.
async function resolveEntries(entries, cards) {
  const lineKey = e => (e.set && e.cn ? `sc:${e.set}|${e.cn.toLowerCase()}` : `n:${e.name.toLowerCase()}`);
  const nameKeyOf = e => `n:${e.name.toLowerCase()}`;
  const found = new Map();
  const index = list => {
    for (const c of list) {
      cards[c.id] = c;
      found.set(`sc:${c.set}|${String(c.cn).toLowerCase()}`, c);
      for (const n of c.names) if (!found.has('n:' + n)) found.set('n:' + n, c);
    }
  };
  const idents = new Map();
  for (const e of entries) {
    const k = lineKey(e);
    if (!idents.has(k)) idents.set(k, e.set && e.cn ? { set: e.set, collector_number: e.cn } : { name: e.name });
  }
  index((await Scryfall.collection([...idents.values()])).found);
  const byName = new Map();
  for (const e of entries) if (!found.has(lineKey(e)) && !found.has(nameKeyOf(e))) byName.set(nameKeyOf(e), { name: e.name });
  if (byName.size) index((await Scryfall.collection([...byName.values()])).found);
  for (const name of [...new Set(entries.filter(e => !found.has(lineKey(e)) && !found.has(nameKeyOf(e))).map(e => e.name))]) {
    const c = await Scryfall.named(name, true);
    if (c) { index([c]); found.set('n:' + name.toLowerCase(), c); }
  }
  const rows = [];
  const missing = [];
  for (const e of entries) {
    const c = found.get(lineKey(e)) || found.get(nameKeyOf(e));
    if (c) rows.push({ scryfallId: c.id, name: c.name, qty: e.qty, finish: e.finish, categories: e.categories, inDeck: e.inDeck, tags: e.tags });
    else missing.push(e);
  }
  return { rows, missing };
}

(async () => {
  const cards = {};
  const decks = [];
  const now = Date.now();
  for (const link of DECKS) {
    const { deckId } = Archidekt.parseInput(link);
    const deck = await Archidekt.fetchDeck(Archidekt.DEFAULT_RELAY, deckId);
    const { entries, errors } = ArchidektParser.parse(deck.text);
    const { rows, missing } = await resolveEntries(entries, cards);
    decks.push({ id: uid(), name: deck.name, createdAt: now, updatedAt: now, cards: rows });
    const n = rows.filter(r => r.inDeck).reduce((s, r) => s + r.qty, 0);
    console.log(`${deck.name}: ${n} cards in the deck, ${rows.length} rows` +
      (missing.length || errors.length ? `; NOT MATCHED: ${[...missing.map(e => e.name), ...errors].join(', ')}` : ''));
  }
  // Price history starts with today's prices.
  const today = new Date().toISOString().slice(0, 10);
  const history = Object.fromEntries(Object.values(cards).map(c => [c.id, [{ d: today, ...c.prices }]]));
  const out = { app: 'mtg-tracker', version: 1, exportedAt: new Date().toISOString(),
    profiles: [{ id: uid(), name: PROFILE_NAME, collection: [], decks, wishlist: [] }], cards, history };
  Backup.clean(out); // throws if the app couldn't read it back
  fs.writeFileSync(path.join(__dirname, '../demo.json'), JSON.stringify(out));
  console.log(`demo.json: ${decks.length} decks, ${Object.keys(cards).length} cards`);
})().catch(e => { console.error(e); process.exit(1); });
