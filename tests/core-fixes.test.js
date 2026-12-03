// Core rules fixes (2026-12-03 review): countered spells, pool mana on hybrid costs, Grothama's damage, Gemstone Caverns, Backgrounds.
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../simulator/js/game.js');
const DeckCheck = require('../js/deckcheck.js');

const defs = {
  isl: { id: 'isl', name: 'Island', typeLine: 'Basic Land — Island', producedMana: ['U'], oracle: '({T}: Add {U}.)' },
  k: { id: 'k', name: 'Kitchen Finks', typeLine: 'Creature — Ouphe', oracle: 'Persist', manaCost: '{1}{G/W}{G/W}', cmc: 3 },
  gc: { id: 'gc', name: 'Gemstone Caverns', typeLine: 'Legendary Land', oracle: "If this card is in your opening hand and you're not the starting player, you may begin the game with Gemstone Caverns on the battlefield with a luck counter on it. If you do, exile a card from your hand.\n{T}: Add {C}." },
};
const deck = rows => ({ name: 'd', key: 'd', rows });
test.afterEach(() => { Object.keys(G.hooks).forEach(k => { G.hooks[k] = null; }); });

test("a countered spell doesn't die (no persist, no death triggers)", () => {
  const s = G.create(deck([{ id: 'k', name: 'Kitchen Finks', qty: 40 }]), defs);
  const died = [];
  G.hooks.died = (t, inst) => died.push(inst.name);
  G.move(s, s.zones.hand[0], 'battlefield');
  G.counterLast(s);
  assert.deepEqual(died, []);
});

test("a spell countered as it's cast isn't a discard (no madness, no Waste Not)", () => {
  const s = G.create(deck([{ id: 'k', name: 'Kitchen Finks', qty: 40 }]), defs);
  const discards = [];
  G.hooks.discard = (t, inst) => { discards.push(inst.name); return null; };
  G.hooks.casting = () => true;
  const iid = s.zones.hand[0];
  G.move(s, iid, 'battlefield');
  assert.equal(s.cards[iid].zone, 'graveyard');
  assert.deepEqual(discards, []);
});

test('floating mana goes to the single-color pip before the hybrid one', () => {
  for (const cost of ['{W/U}{W}', '{W}{W/U}']) {
    const s = G.create(deck([{ id: 'isl', name: 'Island', qty: 20 }]), defs);
    G.move(s, s.zones.hand[0], 'battlefield');
    s.mana.W = 1;
    assert.ok(G.autoPay(s, cost), `${cost} with {W} floating and an Island`);
  }
});

test("a creature leaving remembers the damage it had taken (Grothama)", () => {
  const s = G.create(deck([{ id: 'k', name: 'Kitchen Finks', qty: 40 }]), defs);
  const c = s.zones.hand[0];
  G.move(s, c, 'battlefield');
  s.cards[c].damageTaken = 3;
  G.move(s, c, 'graveyard');
  assert.equal(s.cards[c].lastInfo.damage, 3);
});

test('a mulligan brings back the card exiled for Gemstone Caverns', () => {
  let checked = false;
  for (let seed = 1; seed < 300 && !checked; seed++) {
    G.setSeed(seed);
    const t = G.create(deck([{ id: 'gc', name: 'Gemstone Caverns', qty: 1 }, { id: 'k', name: 'Kitchen Finks', qty: 59 }]), defs, { onDraw: true });
    if (!t.zones.exile.length) continue;
    G.mulligan(t);
    assert.equal(t.zones.exile.length, 0);
    assert.equal(t.zones.library.length + t.zones.hand.length + t.zones.battlefield.length, 60);
    checked = true;
  }
  G.setSeed(20261112);
  assert.ok(checked, 'a seed with Caverns in the opening hand');
});

test('the deck check accepts a Background next to a commander that chooses one', () => {
  const cards = {
    cmd: { name: 'Wilson, Refined Grizzly', typeLine: 'Legendary Creature — Bear Warrior', oracle: 'Choose a Background', colorIdentity: ['G'] },
    bg: { name: 'Raised by Giants', typeLine: 'Legendary Enchantment — Background', oracle: 'Commander creatures you own have base power and toughness 10/10 and are Giants in addition to their other types.', colorIdentity: ['G'] },
  };
  const rows = [{ scryfallId: 'cmd', qty: 1, inDeck: true, categories: ['Commander'] }, { scryfallId: 'bg', qty: 1, inDeck: true, categories: ['Commander'] }];
  const res = DeckCheck.run('commander', rows, r => cards[r.scryfallId]);
  assert.ok(!res.issues.some(i => /has to be a legendary creature/.test(i.text)), JSON.stringify(res.issues));
});

test('Wheel: hand and graveyard go into the library, it is shuffled, and you draw 7', () => {
  const s = G.create(deck([{ id: 'k', name: 'Kitchen Finks', qty: 40 }]), defs);
  G.move(s, s.zones.hand[0], 'graveyard');
  G.move(s, s.zones.hand[0], 'graveyard');
  G.wheel(s);
  assert.equal(s.zones.hand.length, 7);
  assert.equal(s.zones.graveyard.length, 0);
  assert.equal(s.zones.library.length + s.zones.hand.length, 40);
});

test('a turn with Auto-draw off draws nothing; on, it draws one', () => {
  const s = G.create(deck([{ id: 'k', name: 'Kitchen Finks', qty: 40 }]), defs);
  const hand = s.zones.hand.length;
  G.nextTurn(s, { draw: false });
  assert.equal(s.zones.hand.length, hand);
  G.nextTurn(s);
  assert.equal(s.zones.hand.length, hand + 1);
});
