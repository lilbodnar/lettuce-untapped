// "Aura farming" (archidekt.com/decks/27236441, Eriette, the Beguiler): Opp casts Auras, and Eriette takes permanents with them.
const test = require('node:test');
const assert = require('node:assert/strict');
global.Game = require('../simulator/js/game.js');
const Bot = require('../simulator/js/bot.js');
global.Bot = Bot;
const Coverage = require('../simulator/js/coverage.js');
const { assertAllDone } = require('./helpers.js');

const cards = require('./aura-farming-cards.json');
const basics = {
  Plains: { id: 'Plains', name: 'Plains', typeLine: 'Basic Land — Plains', producedMana: ['W'], oracle: '', colors: [] },
  Island: { id: 'Island', name: 'Island', typeLine: 'Basic Land — Island', producedMana: ['U'], oracle: '', colors: [] },
  Swamp: { id: 'Swamp', name: 'Swamp', typeLine: 'Basic Land — Swamp', producedMana: ['B'], oracle: '', colors: [] },
  Bear: { id: 'Bear', name: 'Grizzly Bears', typeLine: 'Creature — Bear', manaCost: '{1}{G}', cmc: 2, power: '2', toughness: '2', oracle: '', colors: ['G'] },
  Giant: { id: 'Giant', name: 'Hill Giant', typeLine: 'Creature — Giant', manaCost: '{3}{R}', cmc: 4, power: '4', toughness: '4', oracle: '', colors: ['R'] },
  Ogre: { id: 'Ogre', name: 'Big Ogre', typeLine: 'Creature — Ogre', manaCost: '{5}{R}', cmc: 6, power: '6', toughness: '6', oracle: '', colors: ['R'] },
};
const defs = { ...cards, ...basics };
const defOf = id => defs[id];
const ERIETTE = 'Eriette, the Beguiler';
const deck = (name, ids) => ({ key: name, name, rows: ids.map(id => ({ id, qty: basics[id] && /Land/.test(basics[id].typeLine) ? 6 : 1 })) });
const ids = Object.keys(defs).filter(id => !/Commander/.test(id));
const vsOpp = () => {
  const game = Game.create(deck('You', ids), defs);
  game.bot = Bot.create(deck('Opp', ids), defs, { onDraw: true });
  game.life = 40;
  game.oppLife = 40;
  Bot.refreshGrants(game, defOf);
  return game;
};
const find = (s, id, zones = ['library', 'hand', 'graveyard', 'battlefield', 'command']) => zones.flatMap(z => s.zones[z]).find(i => s.cards[i].id === id);
const put = (s, id) => { const iid = find(s, id); if (s.cards[iid].zone !== 'battlefield') Game.move(s, iid, 'battlefield', { put: true }); s.cards[iid].enteredTurn = -1; return s.cards[iid]; };
const toHand = (s, id) => { const iid = find(s, id); Game.move(s, iid, 'hand'); return s.cards[iid]; };
// Opp's lands, untapped, so it can pay for what's in its hand (and only that: everything else stays in its library).
const oppLands = (game, n = 6) => { const s = game.bot.s; s.zones.hand.slice().forEach(i => Game.move(s, i, 'library')); ['Plains', 'Island', 'Swamp'].forEach(l => { for (let k = 0; k < n / 3; k++) put(s, l); }); };
const onTable = (s, id) => s.zones.battlefield.map(i => s.cards[i]).find(c => c.id === id);
test.afterEach(() => { Object.keys(Game.hooks).forEach(k => { Game.hooks[k] = null; }); });

test('every card in the deck is done for you', () => {
  assertAllDone(cards);
});

test("Opp now casts Auras that enchant a creature (coverage no longer says it never does)", () => {
  assert.equal(Coverage.oppSkips(cards['Angelic Destiny']), '');
  assert.equal(Coverage.oppSkips(cards['Imprisoned in the Moon']), '');
  assert.equal(Bot.auraReach(cards['Mantle of the Ancients'].oracle), 'own');
  assert.equal(Bot.auraReach('Enchant player\nEnchanted player skips their draw step.'), null);
});

test('your Eriette takes the creature your Aura goes on (mana value up to the Aura\'s), and it goes back when the Aura leaves', () => {
  const game = vsOpp();
  put(game, ERIETTE);
  const bear = put(game.bot.s, 'Bear');
  const aura = put(game, 'All That Glitters'); // mana value 2, Grizzly Bears 2
  aura.enchanting = { pid: 'bot', iid: bear.iid, name: bear.name, bonus: Bot.attachBonus(cards['All That Glitters'].oracle) };
  Bot.syncAuras(game);
  const mine = onTable(game, 'Bear');
  assert.ok(mine, 'the Bears are yours now');
  assert.ok(!onTable(game.bot.s, 'Bear'));
  assert.equal(aura.attachedTo, mine.iid);
  Game.move(game, aura.iid, 'graveyard');
  Bot.syncAuras(game);
  assert.ok(!onTable(game, 'Bear'));
  assert.ok(onTable(game.bot.s, 'Bear'), 'back to Opp once the Aura is gone');
});

test("your Eriette doesn't take a creature with a bigger mana value than the Aura", () => {
  const game = vsOpp();
  put(game, ERIETTE);
  const giant = put(game.bot.s, 'Giant');
  const aura = put(game, 'All That Glitters');
  aura.enchanting = { pid: 'bot', iid: giant.iid, name: giant.name, bonus: Bot.attachBonus(cards['All That Glitters'].oracle) };
  Bot.syncAuras(game);
  assert.ok(onTable(game.bot.s, 'Giant'));
  assert.ok(aura.enchanting, 'it just stays on Opp\'s Giant');
});

test('Opp casts Imprisoned in the Moon on your best creature', () => {
  const game = vsOpp();
  oppLands(game);
  const giant = put(game, 'Giant');
  toHand(game.bot.s, 'Imprisoned in the Moon');
  const notes = [];
  assert.ok(Bot.castOne(game, defOf, notes));
  const aura = onTable(game.bot.s, 'Imprisoned in the Moon');
  assert.ok(aura && aura.enchanting && aura.enchanting.pid === 'you' && aura.enchanting.iid === giant.iid, notes.join('; '));
  const st = Bot.stats(giant, defOf('Giant'));
  assert.ok(st.cantAttack || (giant.boosts && Object.values(giant.boosts).some(b => b.cantAttack)), 'your Giant is shut down');
  // Your Giant leaves: Opp's Aura goes to its graveyard.
  Game.move(game, giant.iid, 'graveyard');
  Bot.syncAuras(game);
  assert.equal(aura.zone, 'graveyard');
});

test('Opp puts a helpful Aura on its own creature', () => {
  const game = vsOpp();
  oppLands(game);
  const bear = put(game.bot.s, 'Bear');
  put(game, 'Giant');
  toHand(game.bot.s, 'Angelic Destiny');
  assert.ok(Bot.castOne(game, defOf, []));
  const aura = onTable(game.bot.s, 'Angelic Destiny');
  assert.equal(aura.attachedTo, bear.iid);
  assert.equal(Bot.stats(bear, defOf('Bear')).pow, 6);
});

test("Opp's Eriette aims its Aura at a creature of yours it can take, and takes it", () => {
  const game = vsOpp();
  oppLands(game);
  put(game.bot.s, ERIETTE);
  put(game, 'Bear');
  put(game, 'Ogre'); // mana value 6: too big for a 4-mana Aura
  toHand(game.bot.s, 'Angelic Destiny');
  assert.ok(Bot.castOne(game, defOf, []));
  const bear = onTable(game.bot.s, 'Bear');
  assert.ok(bear, 'Opp controls your Bears now');
  assert.ok(onTable(game, 'Ogre'));
  const aura = onTable(game.bot.s, 'Angelic Destiny');
  assert.equal(aura.attachedTo, bear.iid);
  // You destroy the Aura: the Bears come back.
  Game.move(game.bot.s, aura.iid, 'graveyard');
  Bot.syncAuras(game);
  assert.ok(onTable(game, 'Bear'));
});
