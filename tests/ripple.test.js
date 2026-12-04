// Ripple (the Surging cards): when the spell is cast, the top four cards are revealed, the ones with
// the same name are cast for free (and ripple too), and the rest go to the bottom (bot.js's ripple,
// from spellCast). The line itself does nothing on resolving (CAST_ONLY) or on the battlefield
// (NEAR.WP_SHARED), so coverage counts it as done.
const test = require('node:test');
const assert = require('node:assert/strict');
global.Game = require('../simulator/js/game.js');
const Bot = require('../simulator/js/bot.js');
global.Bot = Bot;
const { assertAllDone } = require('./helpers.js');

const cards = require('./ripple-cards.json');

test('every Surging card (the Ripple 4 cards) is done for you', () => {
  assertAllDone(cards);
});

test('Ripple on a permanent is a line that is not applied', () => {
  assert.ok(Bot.parts.NEAR.WP_SHARED.test('Ripple 4'));
  assert.ok(Bot.parts.NEAR.WP_SHARED.test('ripple 4.'));
});

const defs = { forest: { id: 'forest', name: 'Forest', typeLine: 'Basic Land — Forest', producedMana: ['G'], oracle: '' } };
for (const c of Object.values(cards)) defs[c.id] = c;
const defOf = id => defs[id];
const deck = (name, id) => ({ key: name, name, rows: [{ id, qty: 4 }, { id: 'forest', qty: 20 }] });
const vsOpp = (yours, opps) => {
  const game = Game.create(deck('You', yours), defs);
  game.bot = Bot.create(deck('Opp', opps), defs, { onDraw: true });
  game.life = 20;
  game.oppLife = 20;
  game.poison = 0;
  return game;
};
// s's library from the top: the given layout ('x' a copy of the card, '.' a Forest), then the rest.
// Returns the copy left over, to cast.
const stack = (s, id, layout) => {
  const all = Object.values(s.cards);
  for (const c of all) if (c.zone !== 'library') Game.move(s, c.iid, 'library');
  const copies = all.filter(c => c.id === id).map(c => c.iid);
  const forests = all.filter(c => c.id === 'forest').map(c => c.iid);
  const top = [...layout].map(ch => (ch === 'x' ? copies.shift() : forests.shift()));
  s.zones.library = [...top, ...forests, ...copies.slice(1)];
  Game.move(s, copies[0], 'hand');
  return s.cards[copies[0]];
};
const ctx = game => ({ hitOpps: n => { game.oppLife -= n; }, hitTarget: n => { game.oppLife -= n; } });
test.afterEach(() => { Game.hooks.cast = null; });

test('your Surging Sentinels casts the copies in the top four for free; the rest go to the bottom', () => {
  const game = vsOpp('Surging Sentinels', 'Surging Flame');
  Game.hooks.cast = (s, inst) => { if (s === game) { Bot.spellCast(game, game, inst, defOf, ctx(game)); Bot.spellResolve(game, game, inst, defOf, ctx(game)); } };
  const first = stack(game, 'Surging Sentinels', '.x.x...x');
  Game.move(game, first.iid, 'battlefield', { cast: true });
  const onField = Object.values(game.cards).filter(c => c.id === 'Surging Sentinels' && c.zone === 'battlefield');
  // the one cast, the two in the top four, and the 8th from the top: a copy's ripple reveals 5–8
  assert.equal(onField.length, 4);
  assert.ok(onField.filter(c => c !== first).every(c => c.freeCast));
  assert.equal(game.zones.library.length, 20);
  // the first ripple's two Forests went to the bottom, then the next ripples' four each
  assert.ok(game.zones.library.every(i => game.cards[i].id === 'forest'));
});

test('nothing with the same name: the four go to the bottom', () => {
  const game = vsOpp('Surging Sentinels', 'Surging Flame');
  Game.hooks.cast = (s, inst) => { if (s === game) Bot.spellCast(game, game, inst, defOf, ctx(game)); };
  const first = stack(game, 'Surging Sentinels', '....x');
  const top4 = game.zones.library.slice(0, 4);
  Game.move(game, first.iid, 'battlefield', { cast: true });
  assert.deepEqual(game.zones.library.slice(-4), top4);
  assert.equal(game.cards[game.zones.library[0]].id, 'Surging Sentinels'); // the fifth card is on top now
});

test("Opp's Surging Flame: each copy revealed deals its 2 damage too, and ripples again", () => {
  const game = vsOpp('Surging Sentinels', 'Surging Flame');
  const s = game.bot.s;
  const first = stack(s, 'Surging Flame', 'x...x');
  Game.move(s, first.iid, 'graveyard');
  Bot.spellCast(game, s, first, defOf, null);
  // the copy in the top four, then the one its ripple found (5th from the top, 4th after the first ripple)
  const cast = Object.values(s.cards).filter(c => c.id === 'Surging Flame' && c.freeCast);
  assert.equal(cast.length, 2);
  assert.ok(cast.every(c => c.zone === 'graveyard'));
  assert.equal(game.life, 16); // 2 from each free copy (the first one's own damage is spellResolve's)
});
