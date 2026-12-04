// Opp casts planeswalkers and uses one loyalty ability of each on its main phase (bot.js's
// oppLoyalty): the ultimate when it can, a minus that removes your best creature, otherwise the
// biggest plus. Its planeswalkers come from the "angels" deck (Lyra), which has twelve.
const test = require('node:test');
const assert = require('node:assert/strict');
global.Game = require('../simulator/js/game.js');
const Bot = require('../simulator/js/bot.js');
global.Bot = Bot;
const Autoplay = require('../simulator/js/autoplay.js');

const angels = require('./angels-cards.json');
const defs = {
  plains: { id: 'plains', name: 'Plains', typeLine: 'Basic Land — Plains', producedMana: ['W'], oracle: '', colors: [] },
  ogre: { id: 'ogre', name: 'Hill Giant', typeLine: 'Creature — Giant', manaCost: '{3}{R}', cmc: 4, power: '3', toughness: '3', oracle: '', colors: ['R'] },
};
for (const c of Object.values(angels)) defs[c.id] = { ...c, colors: c.colors || [] };
const defOf = id => defs[id];
const walkers = Object.values(defs).filter(c => /Planeswalker/.test(c.typeLine || ''));
const byName = name => walkers.find(c => c.name === name).id;

// You (Hill Giants) against Opp, whose hand is the planeswalker and who has `lands` untapped Plains.
function setup(walker, lands, yourGiants = 0) {
  const game = Game.create({ key: 'You', name: 'You', rows: [{ id: 'ogre', qty: 4 }, { id: 'plains', qty: 30 }] }, defs);
  game.bot = Bot.create({ key: 'Opp', name: 'Opp', rows: [{ id: walker, qty: 1 }, { id: 'plains', qty: 30 }] }, defs, { onDraw: true });
  game.life = 20;
  game.oppLife = 20;
  game.poison = 0;
  const s = game.bot.s;
  for (const c of Object.values(s.cards)) if (c.zone !== 'library') Game.move(s, c.iid, 'library');
  Game.move(s, Object.values(s.cards).find(c => c.id === walker).iid, 'hand');
  for (const c of Object.values(s.cards).filter(c => c.id === 'plains').slice(0, lands)) { Game.move(s, c.iid, 'battlefield'); c.enteredTurn = -1; }
  for (const c of Object.values(game.cards).filter(c => c.id === 'ogre').slice(0, yourGiants)) { Game.move(game, c.iid, 'battlefield'); c.enteredTurn = -1; }
  return game;
}
const walkerOf = (game, id) => Object.values(game.bot.s.cards).find(c => c.id === id);

test('Opp casts Ajani Goldmane and uses its +1 (2 life)', () => {
  const id = byName('Ajani Goldmane');
  const game = setup(id, 4);
  Bot.beginTurn(game, defOf);
  const ajani = walkerOf(game, id);
  assert.equal(ajani.zone, 'battlefield');
  assert.equal(ajani.counters.loyalty, 5);
  assert.equal(game.oppLife, 22);
});

test("Opp doesn't cast a planeswalker it can't pay for", () => {
  const id = byName('Ajani Goldmane');
  const game = setup(id, 3);
  Bot.beginTurn(game, defOf);
  assert.equal(walkerOf(game, id).zone, 'hand');
});

test("Ajani, Inspiring Leader's −3 exiles your best creature; with none, it's the +2", () => {
  const id = byName('Ajani, Inspiring Leader');
  const game = setup(id, 6, 1);
  Bot.beginTurn(game, defOf);
  const ajani = walkerOf(game, id);
  assert.equal(ajani.zone, 'battlefield');
  assert.equal(ajani.counters.loyalty, 2);
  assert.equal(Object.values(game.cards).filter(c => c.id === 'ogre' && c.zone === 'battlefield').length, 0);

  const calm = setup(id, 6);
  Bot.beginTurn(calm, defOf);
  assert.equal(walkerOf(calm, id).counters.loyalty, 7);
  assert.equal(calm.oppLife, 22);
});

test('a planeswalker with enough loyalty uses its ultimate', () => {
  const id = byName('Elspeth Tirel');
  const game = setup(id, 5);
  const s = game.bot.s;
  const elspeth = walkerOf(game, id);
  Game.move(s, elspeth.iid, 'battlefield');
  elspeth.enteredTurn = -1;
  elspeth.counters = { ...elspeth.counters, loyalty: 6 };
  Bot.beginTurn(game, defOf);
  assert.equal(elspeth.counters.loyalty, 1); // −5: destroy all other permanents except lands and tokens
  assert.ok(s.log.some(l => /Elspeth Tirel: -5/.test(l.msg)), 'its −5 was used');
});

test('in automatic games planeswalkers are cast and used on both sides, without errors', () => {
  const deck = key => ({ key, name: key, rows: [...walkers.map(c => ({ id: c.id, qty: 2 })), { id: 'ogre', qty: 6 }, { id: 'plains', qty: 24 }] });
  let cast = 0;
  let used = 0;
  for (let seed = 1; seed <= 4; seed++) {
    Game.setSeed(seed);
    Autoplay.match(deck('A'), deck('B'), defs, {
      maxTurns: 10,
      check: tables => tables.forEach(({ s }) => {
        const on = Object.values(s.cards).filter(c => c.zone === 'battlefield' && /Planeswalker/.test(c.typeLine || ''));
        cast += on.length;
        used += on.filter(c => c.loyaltyTurn != null).length;
      }),
    });
  }
  Game.setSeed(null);
  assert.ok(cast > 0, 'some planeswalker was cast');
  assert.ok(used > 0, 'and used');
});
