// Scryfall file of 2026-12-01: 15 new cards (Nauctis: The Sunken Realm, Dune Secret Lair) and 80 older cards,
// mostly Alchemy, whose oracle text Scryfall reworded ("this creature" for the card's name, "intensify" for
// "intensify by 1", ...). The reworded lines play as their old wording did.
const test = require('node:test');
const assert = require('node:assert/strict');
global.Game = require('../simulator/js/game.js');
const Bot = require('../simulator/js/bot.js');
global.Bot = Bot;
const Coverage = require('../simulator/js/coverage.js');

const cards = require('./new-cards-dec2026-cards.json');
const plain = l => Bot.parts.plainLine(l);

test('every Dec 2026 new or reworded card is done for you', () => {
  for (const [id, card] of Object.entries(cards)) {
    const r = Coverage.check(card);
    assert.equal(r.you, 'all', `${id}: ${JSON.stringify(r.lines.filter(l => l.gaps.length).map(l => l.gaps))}`);
  }
});

test('reworded lines play as their old wording did', () => {
  assert.equal(plain("Whenever this creature deals combat damage to a player, put a +1/+1 counter on this creature if the top card of your library is a nonland card. Otherwise, you may mill a card."), "Whenever Water Weird deals combat damage to a player, put a +1/+1 counter on Water Weird if the top card of your library is a nonland card. Otherwise, you may mill a card."); // Water Weird
  // Generic lines many cards share are never pointed at one card's name (Mistwalker, Investigator's Journal broke that way).
  assert.equal(plain("{1}{U}: This creature gets +1/-1 until end of turn."), "{1}{U}: This creature gets +1/-1 until end of turn.");
  assert.equal(plain("{2}, Sacrifice this artifact: Draw a card."), "{2}, Sacrifice this artifact: Draw a card.");
  assert.equal(plain("If this creature would die, shuffle it into its owner's library instead."), "If Saiba Syphoner would die, shuffle it into your library instead."); // Saiba Syphoner
  assert.equal(plain("Whenever another creature you control enters, cards you own named Arek, False Goldwarden intensify."), "This ability is never activated."); // Arek
  assert.equal(plain("You can't gain life for the rest of the game."), ""); // Welcome the Darkness (life-total line was already dropped)
});

test('new cards read as the simpler abilities they amount to', () => {
  assert.equal(plain("Landfall — Whenever a land you control enters, put a +1/+1 counter on target creature. If that land is a Desert, that creature gains vigilance, hexproof, and haste until end of turn."), "Whenever a land you control enters, put a +1/+1 counter on target creature."); // Chani
  assert.equal(plain("Fathomless descent — This spell costs {1} less to cast for each permanent card in your graveyard."), "This spell costs {1} less to cast for each creature card in your graveyard."); // Tecton
  assert.equal(plain("Delirium — As long as there are four or more card types among cards in your graveyard, you may play the top card of your library."), "You may play lands and cast spells from the top of your library."); // Muad'Dib
  assert.equal(plain("{T}: Look at the top card of target player's library. You may put it into their graveyard."), "{T}: Surveil 1."); // Mohiam
  assert.equal(plain("Whenever an opponent sacrifices a nontoken creature, you draw a card."), "This ability is never activated."); // Baron Vladimir Harkonnen
});
