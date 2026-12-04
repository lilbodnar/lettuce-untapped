/*
 * The computer opponent (Opp), part 10 of 11: 10-abilities.js
 *
 * Regeneration, combat pumps and the end step; always-on abilities (refreshGrants, grantsOnce,
 * staticExtra), cost discounts, the Ring, enter triggers, and more abilities: attacking, dying,
 * casting a spell, gaining life.
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';

// ---------- regeneration, combat pumps, end step ----------

// "Rats" → "rat", "Elves" → "elf", "creatures" → "creature".
const singular = w => /^plains$/i.test(w) ? 'plains' : w.toLowerCase().replace(/ves$/, 'f').replace(/(x|ch|sh)es$/, '$1').replace(/([^s])s$/, '$1'); // "Sphinxes" → "sphinx"
// Does this permanent have every word of a phrase like "Rat creature" in its type line? Types other
// cards give it count too (Roshan's "Other creatures you control are Assassins", see grantsOnce).
// Frodo, Kellan: "it becomes a Halfling Scout" (inst.retype: its creature types now)
const typeLineNow = inst => (inst.retype ? `${faceTypeOf(inst).split('—')[0]}— ${inst.retype.types}` : faceTypeOf(inst));
const typeWords = inst => typeLineNow(inst).toLowerCase().split(/[^a-z-]+/).filter(Boolean).concat(inst.extraTypes || [], inst.becomes ? ['creature', ...inst.becomes.types] : []);
// Changeling: every creature type (game.js marks the card), but not the card types.
const CARD_TYPES = ['creature', 'artifact', 'enchantment', 'land', 'planeswalker', 'instant', 'sorcery', 'battle', 'legendary', 'basic', 'token', 'snow', 'tribal', 'kindred', 'card', 'permanent', 'spell', 'nonland', 'historic'];
const isChangeling = inst => !!(inst && (inst.changeling || inst.maskwood) && !inst.faceDown); // Maskwood Nexus: inst.maskwood (refreshGrants)
const MASKWOOD = /^creatures you control are every creature type\. the same is true for creature spells you control and creature cards you own that aren't on the battlefield\.?$/i;
const RHET_TOMB = /^each creature card in your hand has cycling ((?:\{[^}]+\})+)\.?$/i;
// Changeling is every creature type, not a land, artifact or enchantment type (Masked Vandal isn't a "Forest card").
const NOT_CREATURE_TYPES = ['forest', 'island', 'swamp', 'mountain', 'plains', 'wastes', 'desert', 'gate', 'cave', 'lair', 'locus', 'sphere', 'town', 'mine', 'power-plant', 'tower',
  'equipment', 'vehicle', 'treasure', 'food', 'clue', 'blood', 'gold', 'map', 'powerstone', 'incubator', 'junk', 'aura', 'saga', 'curse', 'shrine', 'cartouche', 'class', 'room', 'role', 'case', 'background'];
const hasType = (inst, w) => typeWords(inst).includes(w) || (isChangeling(inst) && /\bcreature\b/i.test(front(inst.typeLine)) && !CARD_TYPES.includes(w) && !NOT_CREATURE_TYPES.includes(w));
// "non-Human creatures" (Return of the Wildspeaker): a word starting with non- rules a type out.
// "Wolves and Werewolves", "Wolf or Werewolf" (Nightpack Ambusher, Hollowhenge Overlord): either one.
const isA = (inst, phrase) => (/\s(?:and\/or|and|or)\s/i.test(phrase) ? phrase.split(/\s+(?:and\/or|and|or)\s+/i).some(p => isA1(inst, p)) : isA1(inst, phrase));
const isA1 = (inst, phrase) => phrase.toLowerCase().split(/\s+/).filter(Boolean).map(singular).every(w => {
  if (w === 'multicolored' || w === 'monocolored') return colorCount(inst) > 1 === (w === 'multicolored') && colorCount(inst) > 0; // Rienne
  // Bad Moon's "Black creatures", Forsaken Monument's "Colorless creatures".
  if (PRO_COLORS[w]) return inst.allColors || (inst.tokenColors || inst.cardColors || (inst.bot && inst.bot.colors) || []).includes(PRO_COLORS[w]);
  if (w === 'colorless') return colorCount(inst) === 0;
  const not = /^non-?(.+)$/.exec(w);
  return not ? !hasType(inst, not[1]) : hasType(inst, w);
});
// How many colors a card is, from what's kept on it (game.js's cardColors, a token's colors, Opp's facts).
const colorCount = inst => (inst.allColors ? 5 : (inst.tokenColors || inst.cardColors || (inst.bot && inst.bot.colors) || []).length);
const permanents = s => s.zones.battlefield.map(iid => s.cards[iid]).filter(c => c && !c.faceDown && !c.phasedOut);

// What other permanents give, all the time: keywords ("Goblins you control have haste", "Other
// Rats you control have menace") and +X/+X ("Other Elves you control get +1/+1 and have
// trample", "Pride Sovereign gets +1/+1 for each other Cat you control"). Stored on each
// creature as granted and anthem (stats adds them); run after anything that changes a battlefield.
// "Creatures your opponents control get -2/-2" (Elesh Norn) reaches the other table. Then a
// creature left with 0 or less toughness goes to the graveyard, which can change the lords again.
// Basalt Monolith; Treasure Nabber: "Whenever an opponent taps an artifact for mana, gain control of that artifact until the end of your next turn."
const NO_UNTAP = /^this (?:artifact|creature|permanent) doesn't untap during your untap step\.?$/i;
const LIER = /^each instant and sorcery card in your graveyard has flashback\. the flashback cost is equal to that card's mana cost\.?$/i;
// Voracious Bibliophile: "Whenever you cast a spell with one or more targets, draw that many cards." (spellCast; the targets its text names)
const BIBLIOPHILE = /^whenever you cast a spell with one or more targets, draw that many cards\.?$/i;
const NABBER = /^whenever an opponent taps an artifact for mana, gain control of that artifact until the end of your next turn\.?$/i;
// G.hooks.manaTapped (app.js, autoplay.js): table s tapped inst for mana; an artifact is queued for the other side's Treasure Nabber.
const EXPEND = /^whenever you expend (\d+), (?:you may )?(.+)$/i;
function manaSpent(game, s, before, after, defOf, ctx) {
  if (!game || !game.zones || (s !== game && s !== (game.bot && game.bot.s))) return; // not a copy made to see if a cost can be paid
  for (const w of permanents(s)) {
    for (const line of oracleLines(w, defOf)) {
      const m = EXPEND.exec(line);
      if (m && before < Number(m[1]) && after >= Number(m[1])) runFor(game, s, w, m[2], `you expend ${m[1]}`, s === game ? ctx : null, defOf);
    }
  }
}
function manaTapped(s, inst) {
  // Kinnan: a nonland permanent tapped for mana adds one more of a type it makes
  if (inst && !G.isLand(inst) && permanents(s).some(w => oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.KINNAN.test(l)))) { const k = (G.producesOf(inst) || [])[0]; if (k) s.mana[k] = (s.mana[k] || 0) + 1; }
  const hc = inst && oracleLines(inst, lastDefOf || (() => null)).map(l => /^\{T\}, pay \w+ life: add \{\w\}\. put an? ([\w+/-]+) counter on this land\.?$/i.exec(l)).find(Boolean);
  if (hc) G.counter(s, inst.iid, hc[1].toLowerCase(), 1, { effect: true });
  if (inst && !G.isLand(inst) && /\bartifact\b/i.test(front(inst.typeLine || ''))) s.nabbed = [...(s.nabbed || []), inst.iid];
  if (inst && s.highTideTurn === s.turn && isA(inst, 'island')) s.mana.U = (s.mana.U || 0) + 1; // High Tide
  // Mana Reflection: a permanent tapped for mana makes twice as much (one more of what it makes)
  if (inst && permanents(s).some(w => oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.MANA_REFLECTION.test(l)))) { const k = G.producesOf(inst)[0] || neededColor(s); s.mana[k] = (s.mana[k] || 0) + permanents(s).filter(w => oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.MANA_REFLECTION.test(l))).length; }
  // Regal Behemoth: a land tapped for mana while you're the monarch makes one more
  if (inst && G.isLand(inst) && permanents(s).some(w => oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.REGAL_BEHEMOTH.test(l)))) { const game = lastTables.find(t => t && t.bot); if (game && monarchOf(game) === (s === game ? 'you' : 'opp')) { const k = neededColor(s); s.mana[k] = (s.mana[k] || 0) + 1; } }
  // Barbflare Gremlin (anyone's, tapped): a land tapped for mana makes one more, and deals 1 damage to its controller
  if (inst && G.isLand(inst) && lastTables.some(t => t && t.zones && permanents(t).some(w => w.tapped && oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.BARBFLARE.test(l))))) { const k = (G.producesOf(inst) || [])[0]; if (k) s.mana[k] = (s.mana[k] || 0) + 1; const game = lastTables.find(t => t && t.bot); if (game) damagePlayer(game, s === game ? 'you' : 'opp', 1, inst.name, lastDefOf); }
  // Orochi Merge-Keeper: modified, it adds {G}{G}
  if (inst && (Object.values(inst.counters || {}).some(v => v > 0) || G.attachmentsOf(s, inst.iid).length) && oracleLines(inst, lastDefOf || (() => null)).some(l => NEAR.OROCHI.test(l))) s.mana.G = (s.mana.G || 0) + 1;
  // Chea, Friend to Maybe Too Many: each opponent loses X life (X: the mana it made)
  if (inst && inst.mana && inst.mana.drain) { const src = G.sourceOf(s, { ...inst, tapped: false }); const n = (src && src.amount) || 0; const game = n && lastTables.find(t => t && t.bot); if (game) { addLife(game, s === game ? 'opp' : 'you', -n); G.log(game, `${inst.name}: ${s === game ? 'Opp' : 'you'} lost ${n} life.`); } }
  // Zhur-Taa Druid: 1 damage to each opponent
  if (inst && oracleLines(inst, lastDefOf || (() => null)).some(l => NEAR.ZHUR.test(l))) { const game = lastTables.find(t => t && t.bot); if (game) damagePlayer(game, s === game ? 'opp' : 'you', 1, inst.name, lastDefOf); }
  // Forbidden Orchard: "Whenever you tap this land for mana, target opponent creates a 1/1 colorless Spirit creature token."
  const fo = inst && oracleLines(inst, lastDefOf || (() => null)).map(l => B29.ORCHARD.exec(l)).find(Boolean);
  const o = fo && lastTables.find(t => t && t !== s && t.zones);
  if (o) runEffect(o, `create ${fo[1].replace(/\.$/, '')}`, { self: { name: inst.name }, defOf: lastDefOf || (() => null), other: s });
}
// Notion Thief (G.hooks.drawInstead): table s would draw a card (first: the first one of its draw step, which it keeps). True when the
// other side's Notion Thief takes the draw instead.
const NOTION = /^if an opponent would draw a card except the first one they draw in each of their draw steps, instead that player skips that draw and you draw a card\.?$/i;
let stealingDraw = false;
function drawInstead(game, s, first, defOf) {
  if (s.plagiarize && s.plagiarize.turn === s.turn && game) { const o = s === game ? game.bot && game.bot.s : game; if (o) { G.drawCards(o, 1, o !== game); G.log(s, 'Plagiarize: the draw went to the other player.'); return true; } } // Plagiarize
  if (!s.zones.library.length && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.CONUNDRUM_SKIP.test(l)))) return true; // Living Conundrum
  if (!s.tomorrowing && s.zones.library.length && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.TOMORROW_DRAW.test(l)))) { const ids = s.zones.library.slice(0, 3); const best = [...ids].sort((a, b) => cmcOfInst(s.cards[b], defOf) - cmcOfInst(s.cards[a], defOf))[0]; G.move(s, best, 'hand'); ids.filter(iid => iid !== best).forEach(iid => { const L = s.zones.library; const i = L.indexOf(iid); if (i >= 0) { L.splice(i, 1); L.push(iid); } }); return true; } // Tomorrow, Azami's Familiar (the costliest)
  if (s.wordsOfWind && s.wordsOfWind.turn === s.turn && s.wordsOfWind.n > 0) { s.wordsOfWind.n--; [game, game && game.bot && game.bot.s].filter(t => t && t.zones).forEach(t => { const c = permanents(t).filter(x => !x.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(t, c.iid, 'hand'); }); G.log(s, 'Words of Wind: each player returned a permanent instead of a draw.'); return true; } // Words of Wind (each returns its least valuable)
  if (!s.zones.library.length && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.LAB_MANIAC.test(l)))) { runEffect(s, 'you win the game', { defOf }); return true; } // Laboratory Maniac
  if (!s.riddling && s.zones.hand.length <= 1 && s.zones.library.length >= 2 && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.QUANTUM_RIDDLER.test(l)))) { s.riddling = true; try { G.drawCards(s, 2, !!(game && s !== game)); } finally { delete s.riddling; } return true; } // Quantum Riddler
  // Thought Reflection: two cards instead
  if (!s.reflecting && s.zones.library.length && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.THOUGHT_REFLECTION.test(l)))) { s.reflecting = true; try { G.drawCards(s, 2, !!(game && game.bot && s === game.bot.s)); } finally { s.reflecting = false; } return true; }
  // River Song: draws come from the bottom of the library
  if (s.zones.library.length > 1 && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.RIVER_BOTTOM.test(l)))) { const iid = s.zones.library[s.zones.library.length - 1]; G.move(s, iid, 'hand'); return true; }
  // Shared Fate (anyone's): the top card of the other player's library, exiled face down for the drawer to play
  const o = s === game ? game.bot && game.bot.s : game;
  if (o && [game, game.bot && game.bot.s].filter(Boolean).some(t => permanents(t).some(c => oracleLines(c, defOf).some(l => NEAR.SHARED_FATE.test(l))))) {
    if (!o.zones.library.length) return true;
    const got = takeCard(o, o.zones.library[0], s, 'exile', { quiet: true, defOf });
    got.playable = { forever: true };
    G.log(s, `Shared Fate: exiled ${s === game ? got.name : 'a card'} from the opponent's library instead of drawing.`);
    return true;
  }
  // Dredge (Life from the Loam): a card you marked in your graveyard (app.js's graveyard menu) comes back instead of this draw.
  const dredge = s.zones.graveyard.map(iid => s.cards[iid]).find(c => c.dredgeNext);
  if (dredge) {
    const n = Number((oracleLines(dredge, defOf).map(l => /^dredge (\d+)$/i.exec(l)).find(Boolean) || [])[1]) || 0;
    delete dredge.dredgeNext;
    if (s.zones.library.length >= n) { G.mill(s, n); G.move(s, dredge.iid, 'hand'); G.log(s, `Dredged ${dredge.name} (milled ${n}) instead of drawing.`); return true; }
  }
  // Abundance: a land when the hand has none and there are fewer than seven on the battlefield, else a nonland card; the rest go to the bottom.
  if (!stealingDraw && permanents(s).some(w => oracleLines(w, defOf).some(l => B29.ABUNDANCE.test(l))) && s.zones.library.length) {
    const land = !s.zones.hand.some(iid => G.isLand(s.cards[iid])) && permanents(s).filter(c => G.isLand(c)).length < 7;
    const shown = [];
    let found = null;
    for (const iid of [...s.zones.library]) {
      if (G.isLand(s.cards[iid]) === land) { found = iid; break; }
      shown.push(iid);
    }
    if (found) {
      s.zones.library = s.zones.library.filter(iid => !shown.includes(iid));
      s.zones.library.push(...shown);
      G.move(s, found, 'hand');
      G.log(s, `Abundance: chose ${land ? 'land' : 'nonland'}; ${shown.length} card${shown.length === 1 ? '' : 's'} to the bottom.`);
      return true;
    }
  }
  // Alhammarret's Archive: "If you would draw a card except the first one you draw in each of your draw steps, draw two cards instead."
  if (!s.zones.library.length) { const orm = permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.ORMOS.test(l))); if (orm) { G.counter(s, orm.iid, '+1/+1', 5, { effect: true }); G.log(s, `${orm.name}: five +1/+1 counters instead of drawing.`); return true; } } // Ormos
  { const pt = permanents(s).find(w => (w.pile || []).some(iid => s.cards[iid] && s.cards[iid].zone === 'exile') && oracleLines(w, defOf).some(l => NEAR.PARALLEL_DRAW.test(l))); if (pt) { pt.pile = pt.pile.filter(iid => s.cards[iid] && s.cards[iid].zone === 'exile'); G.move(s, pt.pile.shift(), 'hand'); return true; } } // Parallel Thoughts
  if (!first && !stealingDraw && s.reedTurn !== s.turn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.REED_DRAW.test(l)))) { s.reedTurn = s.turn; stealingDraw = true; try { G.drawCards(s, 4, !!game.bot && isOpps(game, s)); } finally { stealingDraw = false; } G.log(s, 'Reed Richards: drew four instead.'); return true; }
  if (!first && !stealingDraw && permanents(s).some(w => oracleLines(w, defOf).some(l => B29.ARCHIVE.test(l)))) {
    stealingDraw = true;
    try { G.drawCards(s, 2, !!game.bot && isOpps(game, s)); } finally { stealingDraw = false; }
    G.log(s, "Alhammarret's Archive: drew two instead.");
    return true;
  }
  if (first || stealingDraw || !game.bot) return false;
  const other = s === game ? game.bot.s : game;
  const thief = permanents(other).find(w => oracleLines(w, defOf).some(l => NOTION.test(l)));
  if (!thief) return false;
  stealingDraw = true;
  try { G.drawCards(other, 1, isOpps(game, other)); } finally { stealingDraw = false; }
  G.log(s, `${thief.name}: that draw was skipped, and its controller drew instead.`);
  return true;
}
// Dauthi Voidwalker (G.hooks.graveInstead): a card of table s headed to its graveyard is exiled with a void counter when the other side has one.
const DAUTHI = /^if a card would be put into an opponent's graveyard from anywhere, instead exile it with a void counter on it\.?$/i;
function graveInstead(game, s, inst, defOf) {
  if (!game.bot || !inst) return false;
  if (s.willTurn === s.turn) return true; // Magus of the Will
  if (inst.flipped && oracleLines(inst, defOf).some(l => NEAR.DENNICK_EXILE.test(l))) return true; // Dennick, Pious Apparition
  const other = s === game ? game.bot.s : game;
  return permanents(other).some(w => oracleLines(w, defOf).some(l => DAUTHI.test(l)));
}
// At the end of table t's turn: what its Treasure Nabber took goes back (c.lentUntil: the turn it's kept through).
function returnLent(game, t, defOf) {
  const owner = t === game ? game.bot && game.bot.s : game;
  for (const c of permanents(t).filter(p => p.lentUntil && t.turn >= p.lentUntil)) {
    delete c.lentUntil;
    if (owner) { const back = gainControl(t, c.iid, owner, defOf); if (back) G.log(t, `${back.name} went back to its owner (Treasure Nabber).`); }
  }
}
function refreshGrants(game, defOf) {
  lastDefOf = defOf || lastDefOf; // for the few places that don't get one (oppSacrifices' watchers)
  const tables = [game, game.bot && game.bot.s].filter(Boolean);
  lastTables = tables;
  // Colorless lands: Urborg (anyone's: every land taps for {B} too), Multiversal Passage (the color your hand needs most), Gemstone Mine (gone when
  // its last mining counter is used), Glacial Chasm (combat damage to you is prevented)
  { const sw = tables.some(x => permanents(x).some(w => oracleLines(w, defOf).some(l => NEAR.URBORG.test(l)))); tables.forEach(t => { if (sw) t.allSwamps = true; else delete t.allSwamps; }); }
  tables.forEach(t => permanents(t).filter(c => G.isLand(c) && !c.chosenBasic && oracleLines(c, defOf).some(l => NEAR.CHOSEN_BASIC.test(l) || /^this land is the chosen type in addition to its other types\.?$/i.test(l))).forEach(c => { const k = neededColor(t); c.chosenBasic = { W: 'plains', U: 'island', B: 'swamp', R: 'mountain', G: 'forest' }[k] || 'swamp'; c.produces = [k]; c.extraTypes = [...(c.extraTypes || []), c.chosenBasic]; G.log(t, `${c.name}: chose ${c.chosenBasic[0].toUpperCase()}${c.chosenBasic.slice(1)}.`); }));
  tables.forEach(t => permanents(t).filter(c => !c.hadDepletion && NEAR.NO_UNTAP_DEPLETED && oracleLines(c, defOf).some(l => NEAR.NO_UNTAP_DEPLETED.test(l))).forEach(c => { if (((c.counters || {}).depletion || 0) > 0) { c.skipUntap = true; c.depletionHold = true; } else if (c.depletionHold) { delete c.skipUntap; delete c.depletionHold; } })); // River Delta & co
  tables.forEach(t => permanents(t).filter(c => oracleLines(c, defOf).some(l => NEAR.NO_UNTAP_LAND.test(l))).forEach(c => { c.skipUntap = true; })); // Forsaken City
  tables.forEach(t => permanents(t).filter(c => /if there are no depletion counters on this land, sacrifice it/i.test(oracleText(c, defOf))).forEach(c => { const n = (c.counters || {}).depletion || 0; if (n > 0) c.hadMining = true; else if (c.hadMining) { G.move(t, c.iid, 'graveyard'); G.log(t, `${c.name} had no depletion counters left, so it was sacrificed.`); } })); // Sandstone Needle & co
  tables.forEach(t => permanents(t).filter(c => /if there are no mining counters on this land, sacrifice it/i.test(oracleText(c, defOf))).forEach(c => { const n = (c.counters || {}).mining || 0; if (n > 0) c.hadMining = true; else if (c.hadMining) { G.move(t, c.iid, 'graveyard'); G.log(t, `${c.name} had no mining counters left, so it was sacrificed.`); } }));
  tables.forEach(t => { if (permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.PREVENT_TO_YOU.test(l)))) { const o = tables.find(x => x !== t); if (o) t.combatFog = { turn: o.turn, name: 'Glacial Chasm' }; } });
  // Ensnaring Bridge (anyone's): creatures with power greater than its controller's hand size can't attack (boosts.bridge)
  { const caps = tables.filter(t => permanents(t).some(w => oracleLines(w, defOf).some(l => /^creatures with power greater than the number of cards in your hand can't attack\.?$/i.test(l)))).map(t => t.zones.hand.length); const cap = caps.length ? Math.min(...caps) : null; tables.forEach(t => creatures(t).forEach(c => { if (c.boosts) delete c.boosts.bridge; if (cap != null && stats(c, factsOf(c, defOf)).pow > cap) c.boosts = { ...c.boosts, bridge: { pow: 0, tou: 0, kw: ["can't attack"] } }; })); }
  // Null Rod / Cursed Totem (anyone's): no activated abilities of artifacts / creatures (boosts.rodLock)
  { const rod = tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => /^activated abilities of artifacts can't be activated\.?$/i.test(l)))); const totem = tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => /^activated abilities of creatures can't be activated\.?$/i.test(l)))); tables.forEach(t => permanents(t).forEach(c => { if ((rod && isA(c, 'artifact')) || (totem && G.isCreature(c))) c.boosts = { ...c.boosts, rodLock: { pow: 0, tou: 0, kw: [], noAbilities: true } }; else if (c.boosts && c.boosts.rodLock) delete c.boosts.rodLock; })); }
  // Karn, the Great Creator: the other side's artifacts' activated abilities can't be activated
  tables.forEach(t => { const lock = tables.some(x => x !== t && permanents(x).some(w => oracleLines(w, defOf).some(l => NEAR.KARN_GC_LOCK.test(l)))); permanents(t).forEach(c => { if (lock && isA(c, 'artifact')) c.boosts = { ...c.boosts, karnLock: { pow: 0, tou: 0, kw: [], noAbilities: true } }; else if (c.boosts && c.boosts.karnLock) delete c.boosts.karnLock; }); });
  tables.forEach(t => permanents(t).filter(c => oracleLines(c, defOf).some(l => NEAR.WEATHERLIGHT_CREATURE.test(l))).forEach(c => { if (((c.counters || {}).phyresis || 0) >= 4) { c.crewed = true; c.crewedForever = true; if (!(c.extraTypes || []).includes('phyrexian')) c.extraTypes = [...(c.extraTypes || []), 'phyrexian']; } })); // Weatherlight Compleated
  tables.forEach(t => permanents(t).filter(c => oracleLines(c, defOf).some(l => NEAR.TRAXOS.test(l))).forEach(c => { c.skipUntap = true; }));
  if (tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.INTRUDER_ALARM.test(l))))) tables.forEach(t => creatures(t).forEach(c => { c.skipUntap = true; })); // Intruder Alarm
  // Auras that make the creature they enchant a plain one (Witness Protection, Utter Insignificance, Unable to Scream, Spider-Man No More,
  // Honest Work): on whichever table that creature is
  tables.forEach(t => permanents(t).filter(a => a.attachedTo).forEach(a => { const ls = oracleLines(a, defOf); let b = null; let m;
    if (ls.some(l => NEAR.WITNESS.test(l))) b = { pt: '1/1', types: ['citizen'], kw: [] };
    else if (ls.some(l => NEAR.UNABLE_SCREAM.test(l))) b = { pt: '0/2', types: ['toy', 'artifact'], kw: [] };
    else if (ls.some(l => NEAR.SPIDER_NO_MORE.test(l))) b = { pt: '1/1', types: ['citizen'], kw: ['defender'] };
    else if (ls.some(l => NEAR.HONEST_WORK.test(l))) b = { pt: '1/1', types: ['citizen'], kw: [] };
    else if (ls.some(l => NEAR.NOGGLE.test(l))) b = { pt: '1/1', types: ['noggle'], kw: [] };
    else if (ls.some(l => NEAR.STASIS_FIELD.test(l))) b = { pt: '0/2', types: [], kw: ['defender'] }; // Stasis Field
    else if ((m = ls.map(l => NEAR.BASE_ONE_ONE.exec(l)).find(Boolean))) b = { pt: `${m[1]}/${m[2]}`, types: [], kw: [] };
    if (!b) return; tables.forEach(x => { const c = x.cards[a.attachedTo]; if (c && c.zone === 'battlefield' && G.isCreature(c)) c.becomes = { ...b, loseAll: true, turn: x.turn }; }); }));
  tables.forEach(t => permanents(t).filter(e => e.attachedTo && oracleLines(e, defOf).some(l => NEAR.BLADE_SOULS.test(l))).forEach(e => { const c = t.cards[e.attachedTo]; if (!c || c.zone !== 'battlefield' || !G.isCreature(c)) return; if (c.original) { if (c.bladeOf === e.iid) c.copyUntil = t.turn; return; } const best = creatures(t, x => x !== c && !x.original && !x.token).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!best || worthOf(best, defOf) <= worthOf(c, defOf)) return; c.original = { id: c.id, name: c.name, typeLine: c.typeLine, bot: c.bot, copiedName: null }; c.id = best.id; c.typeLine = front(best.typeLine); if (c.bot) c.bot = facts(defOf(best.id) || { typeLine: c.typeLine }); c.copyUntil = t.turn; c.bladeOf = e.iid; })); // Blade of Shared Souls (renewed each turn while attached)
  if (tables.some(x => permanents(x).some(w => oracleLines(w, defOf).some(l => NEAR.ICE_SNOW.test(l))))) tables.forEach(t => permanents(t).filter(c => ((c.counters || {}).ice || 0) > 0 && !(c.extraTypes || []).includes('snow')).forEach(c => { c.extraTypes = [...(c.extraTypes || []), 'snow']; })); // Rimefeather Owl
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.WINTERS_REST.test(l))).forEach(a => { const on = permanents(t).some(x => x !== a && isA(x, 'snow')); tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; if (on) c.frozenBy = { who: roleOf(t), iid: a.iid }; else if (c.frozenBy && c.frozenBy.iid === a.iid) delete c.frozenBy; }); })); // Winter's Rest
  tables.forEach(t => permanents(t).filter(a => a.attachedTo).forEach(a => { const zk = oracleLines(a, defOf).map(l => NEAR.ZENDIKON.exec(l)).find(Boolean); if (!zk) return; const c = t.cards[a.attachedTo]; if (c && c.zone === 'battlefield' && !(c.becomes && c.becomes.glyph === a.iid)) c.becomes = { pt: `${zk[1]}/${zk[2]}`, types: [zk[3].toLowerCase()], kw: kwWords(zk[4]), forever: true, glyph: a.iid }; })); // Wind Zendikon (cleared with Zoetic Glyph's)
  tables.forEach(t => { const refl = permanents(t).some(c => isA(c, 'reflection')); creatures(t, c => oracleLines(c, defOf).some(l => NEAR.ALIRIOS_UNTAP.test(l))).forEach(c => { if (refl) { c.skipUntap = true; c.aliriosHold = true; } else if (c.aliriosHold) { delete c.skipUntap; delete c.aliriosHold; } }); }); // Alirios
  tables.forEach(t => permanents(t).filter(c => c.becomes && c.becomes.retroBy).forEach(c => { const w = t.cards[c.becomes.retroBy]; if (!w || w.zone !== 'battlefield') delete c.becomes; })); // Unctus's Retrofitter
  tables.forEach(t => creatures(t).forEach(c => { const ni = oracleLines(c, defOf).map(l => NEAR.NO_ISLANDS_SAC.exec(l)).find(Boolean); if (!ni) return; const k = ni[1].toLowerCase(); if (!permanents(t).some(x => G.isLand(x) && (k === 'lands' || (k === 'islands' ? isA(x, 'island') : k === 'swamps' ? isA(x, 'swamp') : isA(x, 'snow'))))) G.move(t, c.iid, 'graveyard'); })); // Seasinger, Ronom Serpent, Serendib Djinn
  if (!tables.some(t => permanents(t).some(G.isLand))) tables.forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.VORTEX_NO_LANDS.test(l))).forEach(w => G.move(t, w.iid, 'graveyard'))); // Mana Vortex
  tables.forEach(t => permanents(t).filter(c => c.becomes && c.becomes.staffBy).forEach(c => { const w = t.cards[c.becomes.staffBy]; if (w && w.zone === 'battlefield' && w.tapped) return; if (w) delete w.noUntap; delete c.becomes; })); // The Blackstaff of Waterdeep
  tables.forEach(t => permanents(t).filter(c => c.copyTillTurn != null && c.copyTillTurn !== t.turn).forEach(c => { delete c.copyTillTurn; const o = c.original; if (o) { c.id = o.id; c.typeLine = o.typeLine; c.bot = o.bot; delete c.original; } })); // Renegade Doppelganger (until end of turn)
  tables.forEach(t => creatures(t, c => oracleLines(c, defOf).some(l => NEAR.FLOODGATE_FLYING.test(l)) && stats(c, factsOf(c, defOf)).kw.has('flying')).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); G.log(t, `${c.name} had flying, so it was sacrificed.`); })); // Floodgate
  tables.forEach(t => permanents(t).filter(a => a.attachedTo).forEach(a => { const zg = oracleLines(a, defOf).map(l => NEAR.ZOETIC.exec(l)).find(Boolean); if (!zg) return; tables.forEach(x => { const c = x.cards[a.attachedTo]; if (c && c.zone === 'battlefield' && !(c.becomes && c.becomes.glyph === a.iid)) c.becomes = { pt: `${zg[2]}/${zg[3]}`, types: zg[1] ? [zg[1].toLowerCase()] : [], kw: [], forever: true, glyph: a.iid }; }); })); // Zoetic Glyph
  tables.forEach(x => permanents(x).filter(c => c.becomes && c.becomes.glyph).forEach(c => { if (!tables.some(t => { const a = t.cards[c.becomes.glyph]; return a && a.zone === 'battlefield' && a.attachedTo === c.iid; })) delete c.becomes; })); // (Zoetic Glyph gone)
  tables.forEach(t => { const off = t === game ? !!game.offTurn : !game.offTurn; permanents(t).forEach(c => { if (c.crewedForever) c.crewed = true; else if (oracleLines(c, defOf).some(l => NEAR.MANGLER.test(l))) { if (off) { c.crewed = true; c.manglerCrewed = true; } else if (c.manglerCrewed) { delete c.crewed; delete c.manglerCrewed; } } }); }); // Midnight Mangler, Invasion Submersible
  tables.forEach(t => permanents(t).filter(d => oracleLines(d, defOf).some(l => NEAR.DANCE_TOKEN_LEAVES.test(l))).forEach(d => { if (!d.danceToken) { const at = t.zones.battlefield.indexOf(d.iid); const tok = t.zones.battlefield.slice(at + 1).map(iid => t.cards[iid]).filter(c => c.token && G.isCreature(c)).pop(); if (tok) d.danceToken = tok.iid; return; } const tok = t.cards[d.danceToken]; if (!tok || tok.zone !== 'battlefield') { G.move(t, d.iid, 'graveyard'); G.log(t, `${d.name}: its token left, so it was sacrificed.`); } })); // Dance of Many
  tables.forEach(t => permanents(t).filter(c => c.tappedHold).forEach(c => { const w = t.cards[c.heldBy]; if (w && w.zone === 'battlefield' && w.tapped) return; delete c.tappedHold; if (w) delete w.noUntap; giveBack(game, t, c, defOf); })); // Callous Oppressor: back once it untaps
  tables.forEach(t => { const gf = t.gatherFor; if (!gf) return; if (gf.turn !== t.turn) { delete t.gatherFor; return; } const to = tables.find(x => x !== t); if (to) creatures(t, c => !gf.seen.includes(c.iid)).forEach(c => { gf.seen.push(c.iid); gainControl(t, c.iid, to, defOf); }); }); // Gather Specimens
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.CRYOSHATTER.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (c && c.zone === 'battlefield' && (c.tapped || (c.damageTaken || 0) > 0)) { G.move(x, c.iid, c.commander ? 'command' : 'graveyard'); G.log(x, `Cryoshatter destroyed ${c.name}.`); } }))); // Cryoshatter
  tables.forEach(t => permanents(t).filter(w => w.wanPending).forEach(w => { delete w.wanPending; for (let i = 0; i < 2; i++) G.createToken(t, { custom: true, name: 'Spirit', typeLine: 'Token Creature — Spirit', pt: '1/1', text: "This token can't block or be blocked by non-Spirit creatures." }, { quiet: true }); G.log(t, `${w.name}: two 1/1 Spirits.`); })); // Wan Shi Tong
  tables.forEach(t => { if (permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.ENERGY_FIELD.test(l)))) { const o = tables.find(x => x !== t); if (o) t.combatFog = { turn: o.turn, name: 'Energy Field' }; } }); // Energy Field (the other side's combat damage)
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.SLEEP_MAGIC_HIT.test(l))).forEach(a => { const c = tables.map(x => x.cards[a.attachedTo]).find(z => z && z.zone === 'battlefield'); if (c && (c.damageTaken || 0) > 0) { G.move(t, a.iid, 'graveyard'); G.log(t, `${a.name}: ${c.name} was dealt damage, so it was sacrificed.`); } })); // Sleep Magic
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.BLOSSOMBIND.test(l) || NEAR.FROZEN_ICE.test(l))).forEach(a => { const ice = oracleLines(a, defOf).some(l => NEAR.FROZEN_ICE.test(l)); tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; c.frozenBy = { who: roleOf(t), iid: a.iid }; if (ice) c.boosts = { ...(c.boosts || {}), frozenIce: { pow: 0, tou: 0, kw: [], loseAll: true } }; }); })); // Blossombind, Frozen in Ice
  tables.forEach(x => permanents(x).filter(c => c.boosts && c.boosts.frozenIce).forEach(c => { if (!(c.frozenBy && tables.some(t => { const a = t.cards[c.frozenBy.iid]; return a && a.zone === 'battlefield' && a.attachedTo === c.iid; }))) delete c.boosts.frozenIce; })); // (Frozen in Ice gone)
  tables.forEach(t => permanents(t).filter(w => w.chosenType && oracleLines(w, defOf).some(l => NEAR.XENOGRAFT.test(l))).forEach(w => creatures(t).forEach(c => { if (!(c.extraTypes || []).includes(w.chosenType)) c.extraTypes = [...(c.extraTypes || []), w.chosenType]; }))); // Xenograft
  { const on = tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.MARCH_MACHINES.test(l)))); tables.forEach(t => permanents(t).forEach(c => { if (on && isA(c, 'artifact') && !c.attachedTo && (!G.isCreature(c) || (c.becomes && c.becomes.march))) { const mv = cmcOfInst(c, defOf); c.becomes = { pt: `${mv}/${mv}`, types: [], kw: [], forever: true, march: true }; } else if (!on && c.becomes && c.becomes.march) delete c.becomes; })); } // March of the Machines
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.ALTERATION_COPY.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield' || !G.isCreature(c) || c.alterBy === a.iid) return; const pick = tables.flatMap(y => creatures(y, z => z !== c && !z.token && !z.original)).sort((p, q) => (x === t ? worthOf(q, defOf) - worthOf(p, defOf) : worthOf(p, defOf) - worthOf(q, defOf)))[0]; if (!pick) return; c.original = c.original || { id: c.id, name: c.name, typeLine: c.typeLine, bot: c.bot, copiedName: null }; c.id = pick.id; c.typeLine = front(pick.typeLine); if (c.bot) c.bot = facts(defOf(pick.id) || { typeLine: c.typeLine }); c.alterBy = a.iid; }))); // Metamorphic Alteration (yours: the best creature; theirs: the weakest)
  tables.forEach(x => permanents(x).filter(c => c.alterBy).forEach(c => { if (tables.some(t => { const a = t.cards[c.alterBy]; return a && a.zone === 'battlefield' && a.attachedTo === c.iid; })) return; delete c.alterBy; const o = c.original; if (o) { c.id = o.id; c.typeLine = o.typeLine; c.bot = o.bot; delete c.original; } })); // (Metamorphic Alteration gone)
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.SUGAR_COAT.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield' || c.sugarBy === a.iid) return; c.sugarBy = a.iid; c.notCreature = true; c.boosts = { ...(c.boosts || {}), sugarCoat: { pow: 0, tou: 0, kw: [], loseAll: true } }; c.extraTypes = [...(c.extraTypes || []), 'food', 'artifact']; }))); // Sugar Coat
  tables.forEach(x => permanents(x).filter(c => c.sugarBy).forEach(c => { if (tables.some(t => { const a = t.cards[c.sugarBy]; return a && a.zone === 'battlefield' && a.attachedTo === c.iid; })) return; delete c.sugarBy; delete c.notCreature; if (c.boosts) delete c.boosts.sugarCoat; c.extraTypes = (c.extraTypes || []).filter(k => k !== 'food' && k !== 'artifact'); })); // (Sugar Coat gone)
  // So Tiny, Song of Stupefaction: an -X/-0 that follows a graveyard (boosts['dyn:' + aura])
  tables.forEach(t => permanents(t).filter(a => a.attachedTo).forEach(a => { const ls = oracleLines(a, defOf); const st = ls.map(l => NEAR.SO_TINY.exec(l)).find(Boolean); const sg = ls.some(l => NEAR.SONG_STUPEFY.test(l)); if (!st && !sg) return; tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; const n = st ? Number(x.zones.graveyard.length >= (toNumber(st[3]) || 7) ? st[2] : st[1]) : t.zones.graveyard.filter(iid => PERM_TYPES.some(k => isA(t.cards[iid], k))).length; c.boosts = { ...c.boosts, ['dyn:' + a.iid]: { pow: -n, tou: 0, kw: [] } }; }); }));
  tables.forEach(x => permanents(x).forEach(c => Object.keys(c.boosts || {}).filter(k => k.startsWith('dyn:')).forEach(k => { const aid = k.slice(4); if (!tables.some(t => { const a = t.cards[aid]; return a && a.zone === 'battlefield' && a.attachedTo === c.iid; })) delete c.boosts[k]; })));
  tables.forEach(x => permanents(x).forEach(c => { if (!oracleLines(c, defOf).some(l => NEAR.WALKING_DREAM.test(l))) return; const o2 = tables.find(t => t !== x); if (o2 && creatures(o2).length >= 2) { c.skipUntap = true; c.dreamHold = true; } else if (c.dreamHold) { delete c.skipUntap; delete c.dreamHold; } })); // Walking Dream
  tables.forEach(x => permanents(x).forEach(c => { const net = tables.some(t => permanents(t).some(a => a.attachedTo === c.iid && ((((a.counters || {}).net || 0) > 0 && oracleLines(a, defOf).some(l => NEAR.MERSEINE.test(l))) || (isA(c, 'artifact') && oracleLines(a, defOf).some(l => NEAR.INERTIA_BUBBLE.test(l))) || (((c.counters || {}).sleep || 0) > 0 && oracleLines(a, defOf).some(l => NEAR.VENARIAN_GOLD_HOLD.test(l)))))); if (net) { c.skipUntap = true; c.merseineHold = true; } else if (c.merseineHold) { delete c.skipUntap; delete c.merseineHold; } })); // Merseine
  if (tables.some(t => !t.zones.hand.length)) tables.forEach(t => permanents(t).filter(c => !G.isCreature(c) && isA(c, 'enchantment') && oracleLines(c, defOf).some(l => NEAR.VEILED_CROC.test(l))).forEach(c => { c.becomes = { pt: '4/4', types: ['crocodile'], kw: [], forever: true }; })); // Veiled Crocodile
  tables.forEach(t => permanents(t).forEach(c => { if (((c.counters || {}).tide || 0) >= 4 && oracleLines(c, defOf).some(l => NEAR.TIDE_RESET.test(l))) c.counters.tide = 0; })); // Homarid, Tidal Influence
  { const tide = tables.flatMap(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.TIDAL_INFLUENCE_ONE.test(l)))).map(w => (w.counters || {}).tide || 0); tables.forEach(t => permanents(t).forEach(c => { const n = G.isCreature(c) && colorsOfInst(c, defOf).includes('U') ? tide.reduce((k, x) => k + (x === 1 ? -2 : x === 3 ? 2 : 0), 0) : 0; if (n) c.boosts = { ...c.boosts, tidal: { pow: n, tou: 0, kw: [] } }; else if (c.boosts && c.boosts.tidal) delete c.boosts.tidal; })); } // Tidal Influence
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.HYBRID_AURA.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; const cols = colorsOfInst(c, defOf); let n = 0; const kw = []; oracleLines(a, defOf).forEach(l => { const h = NEAR.HYBRID_AURA.exec(l); if (h && cols.includes(({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' })[h[1].toLowerCase()])) { n++; kw.push(h[2].toLowerCase()); } }); c.boosts = { ...c.boosts, ['dyn:' + a.iid]: { pow: n, tou: n, kw } }; }))); // Favor of the Overbeing
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.CLOUT_DOMINUS.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; const cols = colorsOfInst(c, defOf); let n = 0; const kw = []; if (cols.includes('U')) { n++; kw.push('shroud'); } if (cols.includes('R')) { n++; kw.push('haste'); } c.boosts = { ...c.boosts, ['dyn:' + a.iid]: { pow: n, tou: n, kw } }; }))); // Clout of the Dominus
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.HELM_GHASTLORD.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; const cols = colorsOfInst(c, defOf); const n = (cols.includes('U') ? 1 : 0) + (cols.includes('B') ? 1 : 0); c.boosts = { ...c.boosts, ['dyn:' + a.iid]: { pow: n, tou: n, kw: [] } }; }))); // Helm of the Ghastlord (the +1/+1s)
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.STEEL_GODHEAD.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; const cols = colorsOfInst(c, defOf); let pow = 0; const kw = []; if (cols.includes('W')) { pow++; kw.push('lifelink'); } if (cols.includes('U')) { pow++; kw.push('unblockable'); } c.boosts = { ...c.boosts, ['dyn:' + a.iid]: { pow, tou: pow, kw } }; }))); // Steel of the Godhead
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.SPECTRAL_CLOAK.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (c && c.zone === 'battlefield') c.boosts = { ...c.boosts, ['dyn:' + a.iid]: { pow: 0, tou: 0, kw: c.tapped ? [] : ['shroud'] } }; }))); // Spectral Cloak
  tables.forEach(t => creatures(t, c => !c.flipped && oracleLines(c, defOf).some(l => NEAR.STUDENT_FLIP.test(l))).forEach(c => { if (stats(c, factsOf(c, defOf)).kw.has('flying')) transformNow(t, c, defOf); })); // Student of Elements
  { const mist = tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.MIST_STAGNATION.test(l)))); tables.forEach(t => permanents(t).forEach(c => { if (mist) { c.skipUntap = true; c.mistHold = true; } else if (c.mistHold) { delete c.skipUntap; delete c.mistHold; } })); } // Mist of Stagnation
  tables.forEach(t => permanents(t).filter(a => a.attachedTo).forEach(a => { const ls = oracleLines(a, defOf); const sc = ls.map(l => NEAR.SHORT_CIRCUIT.exec(l)).find(Boolean); const sl = ls.map(l => NEAR.SEA_LEGS.exec(l)).find(Boolean); const an = ls.some(l => NEAR.ANIMATE_ARTIFACT.test(l)); if (!sc && !sl && !an) return; tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; if (an && isA(c, 'artifact') && (!G.isCreature(c) || (c.becomes && c.becomes.animBy === a.iid))) { const mv = cmcOfInst(c, defOf); c.becomes = { pt: `${mv}/${mv}`, types: [], kw: [], forever: true, animBy: a.iid }; } if (sc) c.boosts = { ...c.boosts, ['dyn:' + a.iid]: G.isCreature(c) ? { pow: -Number(sc[1]), tou: 0, kw: [] } : { pow: 0, tou: 0, kw: [] } }; if (sl) c.boosts = { ...c.boosts, ['dyn:' + a.iid]: isA(c, 'pirate') ? { pow: 0, tou: Number(sl[1]), kw: [] } : { pow: -Number(sl[2]), tou: 0, kw: [] } }; }); })); // Short Circuit, Sea Legs, Animate Artifact
  tables.forEach(x => permanents(x).filter(c => c.becomes && c.becomes.animBy).forEach(c => { if (!tables.some(t => { const a = t.cards[c.becomes.animBy]; return a && a.zone === 'battlefield' && a.attachedTo === c.iid; })) delete c.becomes; })); // (Animate Artifact gone)
  { const wr = tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.MARIT_LAGE.test(l)))); tables.forEach(t => permanents(t).forEach(c => { if (wr && G.isCreature(c) && colorsOfInst(c, defOf).includes('R')) { c.skipUntap = true; c.maritHold = true; } else if (c.maritHold) { delete c.skipUntap; delete c.maritHold; } })); } // Wrath of Marit Lage
  tables.forEach(x => permanents(x).filter(c => c.mutedBy).forEach(c => { const st = tables.find(t => roleOf(t) === c.mutedBy.who); const src = st && st.cards[c.mutedBy.iid]; if (src && src.zone === 'battlefield') { if (!(c.becomes && c.becomes.mute)) c.becomes = { pt: null, types: [], kw: [], loseAll: true, forever: true, mute: true }; } else { delete c.mutedBy; if (c.becomes && c.becomes.mute) delete c.becomes; } })); // The Wondrous Wasp
  tables.forEach(t => { if (permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.PEACOCK.test(l)))) permanents(t).filter(c => isA(c, 'artifact') && !(c.extraTypes || []).includes('clue')).forEach(c => { c.extraTypes = [...(c.extraTypes || []), 'clue']; }); }); // Senator Peacock
  tables.forEach(t => { if (permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.DISMISS.test(l)))) tables.filter(x => x !== t).forEach(x => creatures(x).filter(c => !(c.extraTypes || []).includes('illusion')).forEach(c => { c.extraTypes = [...(c.extraTypes || []), 'illusion']; })); }); // Dismiss into Dream
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.SPREADING_SEAS.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (c && c.zone === 'battlefield' && !(c.extraTypes || []).includes('island')) c.extraTypes = [...(c.extraTypes || []), 'island']; }))); // Spreading Seas
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.STUCK_SANCTUM.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (c && c.zone === 'battlefield') c.skipUntap = true; }))); // Stuck in Summoner's Sanctum
  tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.WATERY_GRASP.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (c && c.zone === 'battlefield') c.skipUntap = true; }))); // Watery Grasp
  if (tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.BACK_TO_BASICS.test(l))))) tables.forEach(t => permanents(t).filter(c => G.isLand(c) && !/\bbasic\b/i.test(c.typeLine || '')).forEach(c => { c.skipUntap = true; })); // Back to Basics // Traxos (its cast trigger still untaps it)
  // Omo, Queen of Vesuva: a creature with an everything counter is every creature type
  if (tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.OMO_CREATURES.test(l))))) tables.forEach(t => creatures(t, c => ((c.counters || {}).everything || 0) > 0).forEach(c => { c.changeling = true; }));
  for (const t of tables) {
    t.plusSquirrels = permanents(t).filter(c => oracleLines(c, defOf).some(l => /^if one or more tokens would be created under your control, those tokens plus that many 1\/1 green squirrel creature tokens are created instead\.?$/i.test(l))).length;
    const swap = {};
    permanents(t).forEach(c => oracleLines(c, defOf).forEach(l => { const m = TOKEN_SWAP.exec(l); if (m) swap[m[1].toLowerCase()] = { custom: true, name: m[4], typeLine: `Token Creature — ${m[4]}`, pt: m[2], text: '', oracle: '', colors: [COLOR_WORDS[m[3].toLowerCase()]].filter(Boolean) }; }));
    t.tokenSwap = Object.keys(swap).length ? swap : null;
    // Bello, Bard of the Brambles: "During your turn, each non-Equipment artifact and non-Aura enchantment you control with mana value 4 or greater is a 4/4
    // Elemental creature in addition to its other types and has indestructible, haste, and "Whenever this creature deals combat damage to a player, draw a card.""
    const bello = !t.offTurn && permanents(t).some(c => oracleLines(c, defOf).some(l => BELLO.test(l)));
    for (const c of permanents(t)) {
      const fits = bello && !G.isCreature(Object.assign({}, c, { becomes: null })) && (isA(c, 'artifact') || isA(c, 'enchantment')) && !isA(c, 'equipment') && !isA(c, 'aura') && cmcOfInst(c, defOf) >= 4;
      if (fits) c.becomes = { pt: '4/4', types: ['elemental'], kw: ['indestructible', 'haste'], bello: true, lines: ['Whenever this creature deals combat damage to a player, draw a card.'] };
      else if (c.becomes && c.becomes.bello) delete c.becomes;
    }
    t.extraLandAll = tables.reduce((n, x) => n + permanents(x).filter(c => oracleLines(c, defOf).some(l => /^each player may play an additional land on each of their turns\.?$/i.test(l))).length, 0);
    t.landsUntapped = permanents(t).some(c => oracleLines(c, defOf).some(l => /^lands you control enter untapped\.?$/i.test(l)));
    for (const c of permanents(t)) {
      const at = stationAt(c, defOf);
      if (at) c.stationAt = at; else delete c.stationAt;
      // Darksteel Reactor: "When this artifact has twenty or more charge counters on it, you win the game."
      const dr = oracleLines(c, defOf).map(l => /^when (?:this \w+|.+?) has (\w+) or more ([\w+/-]+) counters on it, you win the game\.?$/i.exec(l)).find(Boolean);
      if (dr && ((c.counters || {})[dr[2].toLowerCase()] || 0) >= toNumber(dr[1]) && game.bot) { addLife(game, t === game ? 'opp' : 'you', -9999); G.log(t, `${c.name}: ${dr[1]} ${dr[2]} counters — ${t === game ? 'you win' : 'Opp wins'} the game.`); }
    }
    // Maskwood Nexus (isChangeling); Rhet-Tomb Mystic: "Each creature card in your hand has cycling {1}{U}." (handAbilities)
    const mask = permanents(t).some(c => oracleLines(c, defOf).some(l => MASKWOOD.test(l)));
    const rhet = permanents(t).map(c => oracleLines(c, defOf).map(l => RHET_TOMB.exec(l)).find(Boolean)).find(Boolean);
    for (const c of Object.values(t.cards)) {
      if (mask && /\bcreature\b/i.test(front(c.typeLine || ''))) c.maskwood = true; else delete c.maskwood;
      if (rhet && c.zone === 'hand' && /\bcreature\b/i.test(front(c.typeLine || ''))) c.grantCycling = rhet[1]; else delete c.grantCycling;
    }
  }
  thawCopies(game);
  if (game.bot) syncAuras(game); // automatic games too (app.js also calls it)
  // Oubliette: the creature it holds phases back in, tapped, once it's gone.
  for (const t of tables) {
    for (const c of Object.values(t.cards).filter(x => x.heldBy && x.zone === 'battlefield')) {
      const holder = (c.heldBy.who === 'you' ? game : game.bot && game.bot.s) || null;
      const h = holder && holder.cards[c.heldBy.iid];
      if (h && h.zone === 'battlefield') continue;
      delete c.heldBy;
      delete c.phasedOut;
      c.tapped = true;
      G.log(t, `${c.name} phased back in, tapped.`);
    }
  }
  // Animate Dead: "When this Aura leaves the battlefield, that creature's controller sacrifices it."
  for (const t of tables) {
    for (const c of permanents(t).filter(p => p.animatedBy)) {
      const a = t.cards[c.animatedBy];
      if (a && a.zone === 'battlefield' && a.attachedTo === c.iid) continue;
      delete c.animatedBy;
      G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
      G.log(t, `${c.name} was sacrificed: the aura that returned it is gone.`);
    }
  }
  // Lier, Disciple of the Drowned: "Each instant and sorcery card in your graveyard has flashback. The flashback cost is equal to that card's mana cost."
  for (const t of tables) {
    const lier = permanents(t).some(c => oracleLines(c, defOf).some(l => LIER.test(l)));
    for (const iid of t.zones.graveyard) {
      const c = t.cards[iid];
      if (lier && /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))) c.lierFlashback = (c.bot && c.bot.cost) || (defOf(c.id) || {}).manaCost || '';
      else delete c.lierFlashback;
    }
  }
  // Basalt Monolith: "This artifact doesn't untap during your untap step." (game.js's nextTurn reads c.noUntap)
  for (const t of tables) {
    for (const c of permanents(t)) {
      if (oracleLines(c, defOf).some(l => NO_UNTAP.test(l) || (B29.TRAXOS.test(l) && isSelf(B29.TRAXOS.exec(l)[1], c)))) c.noUntap = true;
      else delete c.noUntap;
    }
  }
  // Treasure Nabber (the other side's): artifacts tapped for mana change sides now that the paying is done (G.hooks.manaTapped queued them).
  for (const t of tables) {
    const q = t.nabbed || [];
    delete t.nabbed;
    const other = tables.find(x => x !== t);
    for (const iid of q) {
      const c = t.cards[iid];
      if (!c || c.zone !== 'battlefield' || !other || !permanents(other).some(w => oracleLines(w, defOf).some(l => NABBER.test(l)))) continue;
      const got = gainControl(t, iid, other, defOf);
      if (got) { got.lentUntil = other.turn + 1; G.log(other, `Treasure Nabber: took ${got.name} until the end of its controller's next turn.`); }
    }
  }
  // Mazemind Tome: "When there are four or more page counters on this artifact, exile it. If you do, you gain 4 life."
  for (const t of tables) {
    for (const c of permanents(t)) {
      const m = oracleLines(c, defOf).map(l => /^when there are (\w+) or more ([\w+/-]+) counters on (?:this \w+|it), exile it\. if you do, you gain (\w+) life\.?$/i.exec(l)).find(Boolean);
      if (!m || ((c.counters || {})[m[2].toLowerCase()] || 0) < toNumber(m[1])) continue;
      G.move(t, c.iid, 'exile');
      if (t === game) game.life += toNumber(m[3]);
      else game.oppLife += toNumber(m[3]);
      G.log(t, `${c.name} had ${m[1]} ${m[2]} counters, so it was exiled and ${toNumber(m[3])} life gained.`);
    }
  }
  // Start your engines! (Howlsquad Heavy): its controller's speed starts at 1, and goes up 1 (to 4) once each turn of theirs that an opponent
  // lost life (t.speedLife: that opponent's life when the turn began, upkeepSuspend). At 4, "Max speed — …" lines count (byLevel).
  for (const t of tables) {
    if (!t.speed && permanents(t).some(c => oracleLines(c, defOf).some(l => /^start your engines!?$/i.test(l)))) t.speed = 1;
    if (!t.speed) continue;
    const theirs = lifeOf(game, t === game ? 'opp' : 'you');
    if (t.speed < 4 && !t.offTurn && t.speedUpTurn !== t.turn && t.speedLife && t.speedLife.turn === t.turn && theirs < t.speedLife.life) {
      t.speed++;
      t.speedUpTurn = t.turn;
      G.log(t, `Speed ${t.speed}${t.speed === 4 ? ' (max speed)' : ''}.`);
    }
    permanents(t).forEach(c => { if (t.speed >= 4) c.maxSpeed = true; else delete c.maxSpeed; });
  }
  // Turbulent lands: "… unless your opponents control eight or more lands" (game.js's tapsOnEntry).
  tables.forEach(t => { const o = tables.find(x => x !== t); if (o) t.oppLandCount = permanents(o).filter(G.isLand).length; });
  // Archelos: other permanents enter tapped while it's tapped, untapped while it's untapped (every table).
  let state = null;
  for (const t of tables) for (const c of permanents(t)) if (oracleLines(c, defOf).some(l => /^as long as (.+?) is tapped, other permanents enter tapped\.?$/i.test(l))) state = { src: c.iid, tapped: !!c.tapped };
  // Blind Obedience, Authority of the Consuls, Thalia, Heretic Cathar: "Creatures and nonbasic lands your opponents control enter tapped."
  // (game.js's tapsOnEntry: t.tapKinds, from the other tables' cards)
  tables.forEach(t => {
    const kinds = tables.filter(o => o !== t).flatMap(o => permanents(o)).flatMap(c => oracleLines(c, defOf).map(l => OPPS_ENTER_TAPPED.exec(l)).filter(Boolean))
      .flatMap(m => m[1].toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/).map(k => singular(k.trim())));
    if (kinds.length) t.tapKinds = [...new Set(kinds)];
    else delete t.tapKinds;
    // Narset, Parter of Veils: "Each opponent can't draw more than one card each turn." (game.js's drawCards)
    if (tables.some(o => o !== t && permanents(o).some(c => oracleLines(c, defOf).some(l => DRAW_CAP.test(l))))) t.drawCap = 1;
    else delete t.drawCap;
    // Soulless Jailer (anyone's): "Permanent cards in graveyards can't enter the battlefield." (game.js's move) "Players can't cast
    // noncreature spells from graveyards or exile." (castOptions, app.js's tryPlay)
    const jailer = re => tables.some(o => permanents(o).some(c => oracleLines(c, defOf).some(l => re.test(l))));
    if (jailer(GRAVE_LOCK)) t.graveLocked = true;
    else delete t.graveLocked;
    if (jailer(NO_GRAVE_CAST)) t.noGraveCast = true;
    else delete t.noGraveCast;
    // Aven Mindcensor: "If an opponent would search a library, that player searches the top four cards of that library instead." (searchable)
    if (tables.some(o => o !== t && permanents(o).some(c => oracleLines(c, defOf).some(l => SEARCH_TOP.test(l))))) t.searchTop = 4;
    else delete t.searchTop;
    // Archetype of Imagination: "Creatures your opponents control lose flying and can't have or gain flying." (stats)
    const lost = [...new Set(tables.filter(o => o !== t).flatMap(o => permanents(o)).flatMap(c => oracleLines(c, defOf).map(l => KW_LOST.exec(l)).filter(Boolean)).map(m => m[1].toLowerCase()))];
    permanents(t).forEach(c => { if (lost.length) c.lostKw = lost; else delete c.lostKw; });
    // Stormtide Leviathan (anyone's): "All lands are Islands in addition to their other types." (walksPast) "Creatures without flying or
    // islandwalk can't attack." (stats)
    const allLines = tables.flatMap(o => permanents(o)).flatMap(c => oracleLines(c, defOf));
    // Absolute Virtue: "You have protection from each of your opponents." (proFromOpps)
    if (permanents(t).some(c => oracleLines(c, defOf).some(l => PRO_FROM_OPPS.test(l)))) t.proFromOpps = true;
    else delete t.proFromOpps;
    if (allLines.some(l => ALL_ISLANDS.test(l))) t.allIslands = true;
    else delete t.allIslands;
    // Yavimaya, Cradle of Growth (anyone's): "Each land is a Forest in addition to its other land types." (walksPast; game.js's baseSource: {G} too)
    if (allLines.some(l => ALL_FORESTS.test(l))) t.allForests = true;
    else delete t.allForests;
    // Prismatic Omen, Leyline of the Guildpact: "Lands you control are every basic land type in addition to their other types." (walksPast; game.js's baseSource: any color)
    if (permanents(t).some(c => oracleLines(c, defOf).some(l => ALL_BASICS.test(l)))) t.allBasics = true;
    else delete t.allBasics;
    // Leyline of the Guildpact: "Each nonland permanent you control is all colors." (colorsOfInst)
    const rainbow = permanents(t).some(c => oracleLines(c, defOf).some(l => /^each nonland permanent you control is all colors\.?$/i.test(l)));
    permanents(t).forEach(c => { if (rainbow && !G.isLand(c)) c.guildpact = true; else delete c.guildpact; });
    const needs = allLines.map(l => GROUNDED.exec(l)).find(Boolean);
    permanents(t).forEach(c => { if (needs) c.attackNeeds = [needs[1].toLowerCase(), needs[2].toLowerCase()]; else delete c.attackNeeds; });
  });
  // Archivist of Oghma: "Whenever an opponent searches their library, you gain 1 life and draw a card." (applySearch counts the searches)
  for (const t of tables.filter(x => x.searchesSeen)) {
    const n = t.searchesSeen;
    delete t.searchesSeen;
    for (const o of tables.filter(x => x !== t)) {
      for (const w of permanents(o)) {
        const m = oracleLines(w, defOf).map(l => SEARCH_WATCH.exec(l)).find(Boolean);
        if (m) runFor(game, o, w, m[1], 'an opponent searched their library', null, defOf, n);
      }
    }
  }
  // Omnath, Locus of the Void: "If you would lose unspent mana, that mana becomes colorless instead."
  tables.forEach(t => {
    if (state) t.enterState = state;
    else delete t.enterState;
    t.keepMana = permanents(t).some(c => oracleLines(c, defOf).some(l => /^if you would lose unspent mana, that mana becomes colorless instead\.?$/i.test(l)));
  });
  for (let i = 0; i < 30; i++) { // Massacre Girl can take many rounds
    grantsOnce(tables, defOf);
    if (!zeroToughness(tables, defOf)) return;
  }
}

// Puts each creature with 0 or less toughness into its owner's graveyard (its commander into the
// command zone). Indestructible doesn't help. One whose toughness is "*" and that nothing here
// works out is left alone. Returns true if any died.
function zeroToughness(tables, defOf) {
  let any = false;
  for (const s of tables) {
    for (const c of creatures(s)) {
      if (c.copyPending) continue; // Wall of Stolen Identity before you pick what it copies
      const card = c.bot || defOf(c.id) || {};
      const printed = c.custom && c.custom.pt ? String(c.custom.pt).split('/')[1] : card.toughness;
      if (!/^-?\d+$/.test(String(printed == null ? '' : printed).trim()) && !c.cda) continue;
      if (stats(c, card).tou > 0) continue;
      G.log(s, `${c.name} has 0 or less toughness.`);
      G.move(s, c.iid, c.commander ? 'command' : 'graveyard');
      any = true;
    }
  }
  return any;
}

// A spell's discount on itself, from table s: "This spell costs {X} less to cast, where X is the
// total toughness of creatures you control" (The Pride of Hull Clade) or "This spell costs {1}
// less to cast for each Wall you control". Only generic mana comes off (autoPay).
const GRAVE_TYPES_DISCOUNT = /^this spell costs \{(\d+)\} less to cast for each card type among cards in your graveyard\.?$/i;
const SELF_DISCOUNT = /^this spell costs \{(x|\d+)\} less to cast(?:, where x is the total (power|toughness) of (.+?) you control| for each (.+?) you control)\.?$/i;
// other: the other side's table (yours when s is Opp's; Opp's when s is yours, found by itself).
const PROWLER = /^spells you cast cost \{(\d+)\} less to cast for each card type they share with cards exiled with this creature\.?$/i;
const HOARD = /^this spell costs \{x\} less to cast, where x is the greatest number of (\w+) an opponent controls\.?$/i;
function selfDiscount(s, inst, defOf, other = s.bot && s.bot.s) {
  let total = 0;
  // Gonti, Canny Acquisitor (spells you don't own); Doc Aurlock (from your graveyard or exile); Grim Reaper's Sprint (morbid); Strong Back (every Aura of yours)
  const lines = permanents(s).flatMap(w => oracleLines(w, defOf));
  if (inst.owner) lines.forEach(l => { const g1 = NEAR.UNOWNED_DISCOUNT.exec(l); if (g1) total += Number(g1[1]); });
  lines.forEach(l => { const cs = NEAR.CELLAR_DISCOUNT.exec(l); if (cs && [cs[1], cs[2], cs[3]].some(k => isA(inst, k))) total += Number(cs[4]); }); // Ancient Cellarspawn
  if (s.sopranoTurn === s.turn && /\b(instant|sorcery)\b/i.test(front(inst.typeLine || ''))) total += s.sopranoN || 0; // Spellbinding Soprano
  if (s.cultistNext && s.cultistNext.turn === s.turn) total += s.cultistNext.n; // Mutated Cultist
  if (other && other.zones && oracleLines(inst, defOf).some(l => NEAR.SENTRY_DISCOUNT.test(l))) total += creatures(other, c => c.attacking).length; // Sentry Bot
  if (s.spellTurn === s.turn && (s.castThisTurn || []).length === 1) lines.forEach(l => { const dc = NEAR.DUALCAST.exec(l); if (dc) total += Number(dc[1]); }); // Alisaie
  if (inst.zone === 'graveyard') lines.forEach(l => { const gd = NEAR.GRAVE_DISCOUNT2.exec(l); if (gd) total += Number(gd[1]); }); // Emet-Selch
  if (other && other.zones && other.zones.graveyard.length >= 7 && oracleLines(inst, defOf).some(l => NEAR.INTO_STORY.test(l))) total += 3; // Into the Story
  if (inst.uriangerTurn === s.turn && inst.zone === 'exile') total += 2; // Urianger Augurelt
  if (/\b(instant|sorcery)\b/i.test(front(inst.typeLine || ''))) lines.forEach(l => { if (NEAR.MAGNUS.test(l)) total += creatures(s, c => c.token).length; }); // Magnus the Red
  if (s.offTurn) lines.forEach(l => { const nd = NEAR.NAIAD.exec(l); if (nd) total += Number(nd[1]); }); // Naiad of Hidden Coves
  if (/\b(instant|sorcery)\b/i.test(front(inst.typeLine || ''))) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.MINDSPLICE.test(l))).forEach(w => { total += (w.counters || {}).oil || 0; }); // Mindsplice Apparatus
  if (/\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && !(s.spellTurn === s.turn && (s.castThisTurn || []).some(x => /\b(instant|sorcery)\b/i.test(x.typeLine || ''))) && lines.some(l => NEAR.ELUGE_DISCOUNT.test(l))) total += permanents(s).filter(c => G.isLand(c) && ((c.counters || {}).flood || 0) > 0).length; // Eluge
  lines.forEach(l => { const th = NEAR.THRYX.exec(l); if (th && cmcOfInst(inst, defOf) >= Number(th[1])) total += 1; }); // Thryx
  if (s.historicLess && s.historicLess.turn === s.turn && isHistoric(inst)) total += s.historicLess.n; // Ballad of the Black Flag
  if (G.isCreature(inst) && oracleLines(inst, defOf).some(l => /^mutate\b/i.test(l))) lines.forEach(l => { if (NEAR.MUTATE_DISCOUNT.test(l)) total += 1; }); // Pollywog Symbiote
  { const il = oracleLines(inst, defOf); const cast2 = s.spellTurn === s.turn && (s.spellsThisTurn || 0) > 0; const opp2 = other && other.spellTurn === other.turn && (other.spellsThisTurn || 0) >= 2; const oppDrew4 = other && other.drawTurn === other.turn && (other.drawCount || 0) >= 4; const legends = creatures(s, c => /\blegendary\b/i.test(c.typeLine || '')).length >= 2;
    if (opp2 && il.some(l => /^this spell costs \{u\} less to cast if an opponent cast two or more spells this turn\.?$/i.test(l))) total += 1; // Ertai's Scorn
    if (cast2 && il.some(l => /^this spell costs \{2\} less to cast if you've cast another spell this turn\.?$/i.test(l))) total += 2; // Focus the Mind
    if (cast2 && il.some(l => /^this spell costs \{3\} less to cast if you've cast another spell this turn\.?$/i.test(l))) total += 3; // Gigastorm Titan
    if (other && other.zones && creatures(other, c => c.attacking && !c.token).length && il.some(l => /^this spell costs \{1\} less to cast if it targets an attacking nontoken creature\.?$/i.test(l))) total += 1; // Uneasy Partings
    if (other && other.zones && creatures(other, c => c.tapped).length && il.some(l => /^this spell costs \{2\} less to cast if it targets a tapped creature\.?$/i.test(l))) total += 2; // Fantastic Bounce
    { const gh = il.map(l => NEAR.GWAIHIR_DISCOUNT.exec(l)).find(Boolean); if (gh && s.drawTurn === s.turn && (s.drawCount || 0) >= 2) total += Number(gh[1]); } // Gwaihir
    { const gw = il.map(l => NEAR.GIANT_WIZARD_DISCOUNT.exec(l)).find(Boolean); if (gw && permanents(s).some(c => isA(c, 'giant') || isA(c, 'wizard'))) total += Number(gw[1]); } // Frostpyre Arcanist
    { const rd = il.map(l => NEAR.RAID_DISCOUNT_SELF.exec(l)).find(Boolean); if (rd && s.attackedTurn === s.turn) total += Number(rd[1]); } // Siren Reaver
    { const aw = il.map(l => NEAR.AVATAR_WILL.exec(l)).find(Boolean); if (aw && other && other.zones && !other.zones.hand.length) total += Number(aw[1]); } // Avatar of Will
    if (CARD_TYPE_CHOICES.filter(k => s.zones.graveyard.some(iid => isA(s.cards[iid], k))).length >= 4 && il.some(l => /^(?:delirium\s*[—-]\s*)?this spell costs \{2\} less to cast if there are four or more card types among cards in your graveyard\.?$/i.test(l))) total += 2; // Scour the Laboratory
    if (oppDrew4 && il.some(l => /^this spell costs \{u\}\{u\}\{u\} less to cast if an opponent has drawn four or more cards this turn\.?$/i.test(l))) total += 3; // Even the Score
    if (legends && il.some(l => /^this spell costs \{1\} less to cast if you control two or more legendary creatures\.?$/i.test(l))) total += 1; } // Arwen's Gift
  if (oracleLines(inst, defOf).some(l => NEAR.STOIC_DISCOUNT.test(l) || /^metalcraft\s*[—-]\s*this spell costs \{1\} less to cast if you control three or more artifacts\.?$/i.test(l)) && permanents(s).filter(c => isA(c, 'artifact')).length >= 3) total += 1; // Stoic Rebuttal
  oracleLines(inst, defOf).forEach(l => { const sd = NEAR.SUNDERFLOCK_DISCOUNT.exec(l); if (sd) total += Math.max(0, ...creatures(s, c => isA(c, singular(sd[1].toLowerCase()))).map(c => cmcOfInst(c, defOf))); }); // Sunderflock
  if (oracleLines(inst, defOf).some(l => NEAR.MIRROR_DISCOUNT.test(l))) total += s.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(s.cards[iid].typeLine || ''))).length; // The Magic Mirror
  if (oracleLines(inst, defOf).some(l => /^this spell costs \{1\} less to cast if you control an artifact and \{1\} less to cast if you control an enchantment\.?$/i.test(l))) total += (permanents(s).some(c => isA(c, 'artifact')) ? 1 : 0) + (permanents(s).some(c => isA(c, 'enchantment')) ? 1 : 0); // Assassin's Ink
  if (G.isCreature(inst) && !(s.spellTurn === s.turn && (s.castThisTurn || []).some(x => /\bcreature\b/i.test(x.typeLine || '')))) lines.forEach(l => { const sw = NEAR.SHADOW_WARP.exec(l); if (sw) total += Number(sw[1]); }); // Shadow in the Warp
  if (oracleLines(inst, defOf).some(l => /^this spell costs \{7\} less to cast if it targets a spell or ability that targets a creature you control with power 7 or greater\.?$/i.test(l)) && creatures(s, c => stats(c, factsOf(c, defOf)).pow >= 7).length) total += 7; // Not of This World
  if (inst.zone === 'graveyard' || inst.zone === 'exile') lines.forEach(l => { const d1 = NEAR.ODD_ZONE_DISCOUNT.exec(l); if (d1) total += Number(d1[1]); });
  if (G.isAura(inst)) lines.forEach(l => { const sb = NEAR.STRONG_BACK_AURA.exec(l); if (sb) total += Number(sb[1]); });
  if (oracleLines(inst, defOf).some(l => NEAR.PRIMEVAL.test(l)) && other && other.zones) total += creatures(other).length; // Primeval Protector
  const withCounters = creatures(s, c => ((c.counters || {})['+1/+1'] || 0) > 0).length;
  if (G.isCreature(inst)) permanents(s).forEach(w => oracleLines(w, defOf).forEach(l => { if (NEAR.ANIMAR.test(l)) total += (w.counters || {})['+1/+1'] || 0; if (NEAR.HAMZA.test(l)) total += withCounters; })); // Animar, Hamza
  if (oracleLines(inst, defOf).some(l => NEAR.HAMZA_SELF.test(l))) total += withCounters;
  if (oracleLines(inst, defOf).some(l => NEAR.OSKAR_SELF.test(l))) total += new Set(s.zones.graveyard.map(iid => cmcOfInst(s.cards[iid], defOf))).size;
  // Arcane Melee, Urza's Filter, Feeding Grounds, Helm of Awakening: "… spells cost {N} less" is for everyone's spells, so
  // the other player's count too (your own are in game.js's discount)
  if (other && other.zones && other !== s) permanents(other).filter(w => !w.faceDown).forEach(w => G.costReductions(oracleLines(w, defOf).join('\n'))
    .forEach(r => { if (r.anyone && G.reductionCovers(r, { ...inst, ...(colorsOfInst(inst, defOf).length ? { cardColors: colorsOfInst(inst, defOf) } : {}) }, w)) total += r.n; }));
  // It That Heralds the End: "Colorless spells you cast with mana value 7 or greater cost {1} less to cast."
  if (!colorsOfInst(inst, defOf).length) lines.forEach(l => { const ih = /^colorless spells you cast with mana value (\d+) or greater cost \{(\d+)\} less to cast\.?$/i.exec(l); if (ih && cmcOfInst(inst, defOf) >= Number(ih[1])) total += Number(ih[2]); });
  if (isA(inst, 'artifact') && !(s.spellTurn === s.turn && (s.castThisTurn || []).some(x => isA(x, 'artifact') && x.iid !== inst.iid))) permanents(s).forEach(w => oracleLines(w, defOf).forEach(l => { const ac = NEAR.ARTIFICER_FIRST.exec(l); if (ac) total += Number(ac[1]); })); // Artificer Class
  if (/\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.MIZZIX_DISCOUNT.test(l)))) total += s.experience || 0; // Mizzix
  permanents(s).filter(w => w.chosenType && isA(inst, w.chosenType) && oracleLines(w, defOf).some(l => NEAR.MOROPHON.test(l))).forEach(() => { total += WUBRG.filter(k => new RegExp(`\\{${k}\\}`).test(factsOf(inst, defOf).manaCost || '')).length; }); // Morophon (its colored pips read as generic)
  if (oracleLines(inst, defOf).some(l => NEAR.TAZRI.test(l))) total += partyOf(s).length; // Tazri
  if (oracleLines(inst, defOf).some(l => NEAR.VALIANT.test(l))) total += Math.min(5, new Set(creatures(s).flatMap(c => creatureTypes(c))).size); // Valiant Changeling
  permanents(s).filter(w => (w.sealColors || []).length && oracleLines(w, defOf).some(l => NEAR.SEAL.test(l))).forEach(w => { total += w.sealColors.filter(k => colorsOfInst(inst, defOf).includes(k)).length; }); // Seal of the Guildpact
  if (G.isCreature(inst) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.RAKDOS_DISCOUNT.test(l))) && other && other.zones) total += other.lostLife || 0; // Rakdos, Lord of Riots
  if (s.kenrithTurn === s.turn && (/\b(instant|sorcery|planeswalker)\b/i.test(front(inst.typeLine || '')))) total += 2; // Will Kenrith's -2 (this turn)
  const aw = oracleLines(inst, defOf).map(l => NEAR.AVATAR_WOE.exec(l)).find(Boolean); // Avatar of Woe
  if (aw && [s, other].filter(t => t && t.zones).reduce((k, t) => k + t.zones.graveyard.filter(iid => G.isCreature(t.cards[iid])).length, 0) >= toNumber(aw[1])) total += Number(aw[2]);
  if (G.isCreature(inst) && oracleLines(inst, defOf).some(l => /^flying\b/i.test(l))) permanents(s).forEach(w => oracleLines(w, defOf).forEach(l => { const e = NEAR.EVOS.exec(l); if (e) total += Number(e[1]); })); // Warden of Evos Isle
  if (/\b(instant|sorcery)\b/i.test(front(inst.typeLine || ''))) { const fonts = lines.filter(l => NEAR.FONT_MAGIC.test(l)).length; if (fonts) total += fonts * Object.values(s.cards).filter(c => c.commander).reduce((k, c) => k + (c.castCount || 0), 0); } // Font of Magic
  if (/\b(instant|sorcery)\b/i.test(front(inst.typeLine || ''))) { const th = lines.filter(l => NEAR.THAUMATURGE.test(l)).length; if (th) total += th * Math.min(3, (String(oracleText(inst, defOf)).match(/\btarget (?:[a-z]+ )?creatures?\b/gi) || []).length); } // Battlefield Thaumaturge
  if (oracleLines(inst, defOf).some(l => /^this spell costs \{1\} less to cast if you control a spirit\. it also costs \{1\} less to cast if you control an enchantment\.?$/i.test(l))) total += (permanents(s).some(c => isA(c, 'spirit')) ? 1 : 0) + (permanents(s).some(c => isA(c, 'enchantment')) ? 1 : 0); // Geistlight Snare
  if (other && other.zones && other.zones.graveyard.length >= 8 && oracleLines(inst, defOf).some(l => /^this spell costs \{3\} less to cast if it targets a creature whose controller has eight or more cards in their graveyard\.?$/i.test(l))) total += 3; // Lullmage's Domination
  if (oracleLines(inst, defOf).some(l => /^this spell costs \{2\} less to cast if you control at least two creatures that share a creature type\.?$/i.test(l))) { const types = creatures(s).flatMap(c => [...new Set(String(front(c.typeLine || '')).split(/\s+[—-]\s+/)[1] ? front(c.typeLine).split(/\s+[—-]\s+/)[1].toLowerCase().split(/\s+/) : [])]); if (types.some((k, i) => types.indexOf(k) !== i)) total += 2; } // Synchronized Eviction
  if (G.isCreature(inst)) permanents(s).forEach(w => { const wc = oracleLines(w, defOf).map(l => NEAR.WARCHIEF_DISCOUNT.exec(l)).find(Boolean); if (!wc) return; const sub = c => ((front(c.typeLine || '').split(/\s+[—-]\s+/)[1]) || '').toLowerCase().split(/\s+/).filter(Boolean); if (sub(inst).some(k => sub(w).includes(k))) total += Number(wc[1]); }); // Mistform Warchief
  { const tx = oracleLines(inst, defOf).map(l => NEAR.TRAXOS_DISCOUNT.exec(l)).find(Boolean); if (tx && s.spellTurn === s.turn && (s.castThisTurn || []).some(x => !/\bcreature\b/i.test(x.typeLine || ''))) total += Number(tx[1]); } // Traxos, Academy Guardian
  if (other && other.zones && creatures(other, c => c.attacking).length && oracleLines(inst, defOf).some(l => /^this spell costs \{1\} less to cast if it targets an attacking creature\.?$/i.test(l))) total += 1; // Run Behind
  if (other && other.zones && permanents(other).some(c => !G.isLand(c) && colorsOfInst(c, defOf).includes('G')) && oracleLines(inst, defOf).some(l => /^this spell costs \{2\} less to cast if it targets a green permanent\.?$/i.test(l))) total += 2; // Out of the Way
  if (other && other.zones && permanents(other).some(c => (G.isCreature(c) || isA(c, 'vehicle')) && cmcOfInst(c, defOf) === 1) && oracleLines(inst, defOf).some(l => /^this spell costs \{2\} less to cast if it targets a permanent with mana value 1\.?$/i.test(l))) total += 2; // Roadside Blowout
  if (G.isCreature(inst)) { const cd = oracleLines(inst, defOf).map(l => NEAR.CREATURE_DISCOUNT_IF.exec(l)).find(Boolean); if (cd && permanents(s).some(c => c !== inst && isA(c, cd[2].toLowerCase()))) total += Number(cd[1]); } // Academy Journeymage
  if (oracleLines(inst, defOf).some(l => NEAR.STORMWING.test(l)) && s.spellTurn === s.turn && (s.castThisTurn || []).some(x => /\b(instant|sorcery)\b/i.test(x.typeLine || ''))) total += 3; // Stormwing Entity
  { const oy = oracleLines(inst, defOf).map(l => NEAR.ORYSA_DISCOUNT.exec(l)).find(Boolean); if (oy && creatures(s).reduce((k, c) => k + Math.max(0, stats(c, factsOf(c, defOf)).tou), 0) >= Number(oy[2])) total += Number(oy[1]); } // Orysa
  if (other && other.zones && oracleLines(inst, defOf).some(l => /^this spell costs \{1\} less to cast if it targets an attacking or tapped creature\.?$/i.test(l)) && creatures(other, c => c.tapped || c.attacking).length) total += 1; // Dire Downdraft
  if (oracleLines(inst, defOf).some(l => NEAR.DEMILICH_DISCOUNT.test(l))) total += s.spellTurn === s.turn ? (s.castThisTurn || []).filter(x => /\b(instant|sorcery)\b/i.test(x.typeLine || '')).length : 0; // Demilich
  if (oracleLines(inst, defOf).some(l => NEAR.SERPENT_DISCOUNT.test(l))) total += s.zones.graveyard.filter(iid => iid !== inst.iid && !G.isCreature(s.cards[iid]) && !G.isLand(s.cards[iid])).length; // Serpent of the Pass
  if (oracleLines(inst, defOf).some(l => /^this spell costs \{1\} less to cast if you control an artifact creature\.?$/i.test(l)) && creatures(s, c => isA(c, 'artifact')).length) total += 1; // Machine Over Matter
  if (oracleLines(inst, defOf).some(l => NEAR.EAGLES_DISCOUNT.test(l))) total += creatures(s, c => stats(c, factsOf(c, defOf)).kw.has('flying')).reduce((k, c) => k + Math.max(0, stats(c, factsOf(c, defOf)).pow), 0); // The Lord of the Eagles
  { const cr = oracleLines(inst, defOf).map(l => NEAR.CRIME_DISCOUNT.exec(l)).find(Boolean); if (cr && s.crimeTurn === s.turn) total += Number(cr[1]); } // Seize the Secrets
  const ww = oracleLines(inst, defOf).map(l => NEAR.WINGED_WORDS.exec(l)).find(Boolean); // Winged Words
  if (ww && creatures(s, c => stats(c, factsOf(c, defOf)).kw.has('flying')).length) total += Number(ww[1]);
  const af = oracleLines(inst, defOf).map(l => NEAR.AVATAR_FURY.exec(l)).find(Boolean);
  if (af && other && other.zones && permanents(other).filter(c => G.isLand(c)).length >= toNumber(af[1])) total += Number(af[2]);
  if (oracleLines(inst, defOf).some(l => NEAR.MEGASLOTH.test(l))) total += [s, other].filter(t => t && t.zones).reduce((k, t) => k + (t.rad || 0) + (t.poison || 0) + (t.energy || 0) + (t.experience || 0) + permanents(t).reduce((j, c) => j + Object.values(c.counters || {}).reduce((a, v) => a + Math.max(0, v), 0), 0), 0); // Lumbering Megasloth
  const mb = oracleLines(inst, defOf).map(l => NEAR.MORBID_DISCOUNT.exec(l)).find(Boolean);
  if (mb && [s, other].some(t => t && (t.deathsThisTurn || []).length)) total += Number(mb[1]);
  // Hour of Revelation: "This spell costs {3} less to cast if there are ten or more nonland permanents on the battlefield."
  const hr = oracleLines(inst, defOf).map(l => NEAR.CROWDED.exec(l)).find(Boolean);
  if (hr && [s, other].filter(t => t && t.zones).reduce((n, t) => n + permanents(t).filter(c => !G.isLand(c)).length, 0) >= toNumber(hr[2])) total += Number(hr[1]);
  if (s.affinityNext === s.turn) total += permanents(s).filter(c => isA(c, 'artifact')).length; // Saheeli, the Gifted's +1 (spellCast uses it up)
  if (s.spellDiscountNext && s.spellDiscountNext.turn === s.turn && /\b(instant|sorcery)\b/i.test(front(inst.typeLine || ''))) total += s.spellDiscountNext.n; // Kaza, Roil Chaser
  // Ezzaroot Channeler (creature spells), Sproutback Trudge (itself): {X} less, X the life you gained this turn
  const gained = s.gainTurn === s.turn ? s.gainedLife || 0 : 0;
  if (gained && G.isCreature(inst) && permanents(s).some(w => oracleLines(w, defOf).some(l => B29.EZZAROOT.test(l)))) total += gained;
  if (gained && oracleLines(inst, defOf).some(l => B29.SPROUT_DISCOUNT.test(l) || NEAR.LIFE_DISCOUNT.test(l))) total += gained; // Licia too
  // Gorex: {2} less for each creature card exiled from your graveyard (enterTrigger exiles them)
  const gx = oracleLines(inst, defOf).map(l => B29.GOREX_COST.exec(l)).find(Boolean);
  if (gx) total += Number(gx[1]) * s.zones.graveyard.filter(iid => G.isCreature(s.cards[iid])).length;
  // Zimone, Infinite Analyst: the first {X} spell each turn costs {1} less for each +1/+1 counter on Zimone.
  if (hasX(inst, defOf) && !(s.spellTurn === s.turn && (s.castThisTurn || []).some(c => hasX(c, defOf)))) {
    for (const z of permanents(s)) {
      const m = oracleLines(z, defOf).map(l => /^the first spell you cast with \{x\} in its mana cost each turn costs \{(\d+)\} less to cast for each ([\w+/-]+) counter on (.+?)\.?$/i.exec(l)).find(Boolean);
      if (m && isSelf(m[3], z)) total += Number(m[1]) * ((z.counters || {})[m[2].toLowerCase()] || 0);
    }
  }
  // Cloud Key: "Spells you cast of the chosen type cost {1} less to cast."
  for (const z of permanents(s)) {
    const m = z.chosenCardType && oracleLines(z, defOf).map(l => /^spells you cast of the chosen type cost \{(\d+)\} less to cast\.?$/i.exec(l)).find(Boolean);
    if (m && new RegExp(`\\b${z.chosenCardType}\\b`, 'i').test(front(inst.typeLine || ''))) total += Number(m[1]);
  }
  // Cemetery Prowler: "Spells you cast cost {1} less to cast for each card type they share with cards exiled with this creature."
  for (const z of permanents(s)) {
    const m = oracleLines(z, defOf).map(l => PROWLER.exec(l)).find(Boolean);
    if (!m) continue;
    const types = c => CARD_TYPE_NAMES.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(front(c.typeLine || '')));
    const under = new Set([s, other].filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => t.cards[iid]).filter(c => c && c.exiledWith === z.iid)).flatMap(types));
    total += Number(m[1]) * types(inst).filter(k => under.has(k)).length;
  }
  for (const line of oracleLines(inst, defOf)) {
    // Metalwork Colossus: "This spell costs {X} less to cast, where X is the total mana value of noncreature artifacts you control."
    if (/^this spell costs \{x\} less to cast, where x is the total mana value of noncreature artifacts you control\.?$/i.test(line)) total += permanents(s).filter(c => isA(c, 'artifact') && !G.isCreature(c)).reduce((n, c) => n + cmcOfInst(c, defOf), 0);
    // Avenge: "… if a player attacked you during their last turn"; Heroic Return: "… if a creature is attacking you"; Mortality Spear: "… if you gained life this turn".
    const m = /^this spell costs \{(\d+)\} less to cast if (a player attacked you during their last turn|a creature is attacking you|you gained life this turn)\.?$/i.exec(line);
    if (m && (/attacked/i.test(m[2]) ? !!(other && other.attackedYou) : /gained/i.test(m[2]) ? s.gainTurn === s.turn : !!s.attackersNow)) total += Number(m[1]);
    // Game Over: "This spell costs {2} less to cast if a player's life total is less than or equal to half their starting life total."
    const half = /^this spell costs \{(\d+)\} less to cast if a player's life total is less than or equal to half their starting life total\.?$/i.exec(line);
    if (half && [s, other].some(t => t && t.zones && t.life <= (t.commander ? 40 : 20) / 2)) total += Number(half[1]);
    // Seeds of Renewal: "Undaunted" ({1} less for each opponent). Bitter Downfall: "… if it targets a creature that was dealt damage
    // this turn" (when there's such a creature to target).
    if (/^undaunted$/i.test(line)) total += s.opponents || 1;
    // Draconic Lore: "This spell costs {2} less to cast if you control a Dragon."
    const ifc = /^this spell costs \{(\d+)\} less to cast if you control an? (\w+)\.?$/i.exec(line);
    if (ifc && permanents(s).some(c => isA(c, ifc[2]))) total += Number(ifc[1]);
    // Ancient Stone Idol: "This spell costs {1} less to cast for each attacking creature." (anyone's)
    const atk = STONE_IDOL.exec(line);
    if (atk) total += Number(atk[1]) * [s, other].filter(t => t && t.zones).reduce((n, t) => n + creatures(t, c => c.attacking).length, 0);
    // Cavern-Hoard Dragon: "This spell costs {X} less to cast, where X is the greatest number of artifacts an opponent controls."
    const hoard = HOARD.exec(line);
    if (hoard && other && other.zones) total += permanents(other).filter(c => isA(c, singular(hoard[1]))).length;
    const dd = /^this spell costs \{(\d+)\} less to cast if it targets a creature that was dealt damage this turn\.?$/i.exec(line);
    if (dd && [s, other].some(t => t && t.zones && creatures(t).some(c => c.damageTaken > 0))) total += Number(dd[1]);
  }
  for (const line of oracleLines(inst, defOf)) {
    // Emrakul, the Promised End: "This spell costs {1} less to cast for each card type among cards in your graveyard."
    const ep = B29.ENERGY_DISCOUNT.exec(line); // Blaster Hulk
    if (ep) total += Number(ep[1]) * energyPaidThisTurn(s);
    // Eris: "{2} less for each different mana value among instant and sorcery cards in your graveyard"; Octavia: "{8} less if you have eight or more …"
    const eris = B29.ERIS.exec(line);
    const spellsInGrave = s.zones.graveyard.map(iid => s.cards[iid]).filter(c => /\b(instant|sorcery)\b/i.test(front(c.typeLine || '')));
    if (eris) total += Number(eris[1]) * new Set(spellsInGrave.map(c => cmcOfInst(c, defOf))).size;
    const octavia = B29.OCTAVIA.exec(line);
    if (octavia && spellsInGrave.length >= toNumber(octavia[2])) total += Number(octavia[1]);
    const tmv = B29.TOTAL_MV_DISCOUNT.exec(line); // Nyxborn Behemoth
    if (tmv) total += permanents(s).filter(c => isA(c, tmv[1]) && !G.isCreature(c)).reduce((n, c) => n + cmcOfInst(c, defOf), 0);
    const gt = GRAVE_TYPES_DISCOUNT.exec(line);
    if (gt) total += Number(gt[1]) * new Set(s.zones.graveyard.flatMap(iid => CARD_TYPE_NAMES.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(front(s.cards[iid].typeLine || ''))))).size;
    const m = SELF_DISCOUNT.exec(line);
    if (!m) continue;
    const mine = what => permanents(s).filter(c => isA(c, what));
    if (m[2] && /^x$/i.test(m[1])) {
      total += mine(m[3]).reduce((n, c) => { const st = stats(c, c.bot || defOf(c.id)); return n + Math.max(0, /power/i.test(m[2]) ? st.pow : st.tou); }, 0);
    } else if (m[4] && /^\d+$/.test(m[1])) total += Number(m[1]) * mine(m[4]).length;
  }
  for (const line of oracleLines(inst, defOf)) {
    let m;
    // Affinity for artifacts / for Islands (Broodstar, Thoughtcast, Spire Golem): {1} less for each one you control.
    if ((m = /^affinity for (\w+)$/i.exec(line))) total += permanents(s).filter(c => isA(c, singular(m[1]))).length;
    // Furygale Flocking: "This spell costs {1} less to cast for each instant and sorcery card in your graveyard."
    if ((m = /^this spell costs \{(\d+)\} less to cast for each (.+?) cards? in your graveyard\.?$/i.exec(line))) {
      const kinds = m[2].split(/\s+and\s+|\s+or\s+|,\s*/).filter(Boolean);
      total += Number(m[1]) * s.zones.graveyard.filter(iid => kinds.some(k => cardFits(s.cards[iid], k))).length;
    }
    // Delve (Treasure Cruise): {1} less for each card in your graveyard (spellCast exiles them).
    if (/^delve$/i.test(line)) total += s.zones.graveyard.filter(iid => iid !== inst.iid).length;
    // Blasphemous Act: "This spell costs {1} less to cast for each creature on the battlefield."
    if ((m = /^this spell costs \{(\d+)\} less to cast for each creature on the battlefield\.?$/i.exec(line))) {
      const tables = [s, other].filter(Boolean);
      total += Number(m[1]) * tables.reduce((n, t) => n + creatures(t).length, 0);
    }
  }
  // Herald of War: "Angel spells and Human spells you cast cost {1} less to cast for each +1/+1 counter on this creature."
  // Goreclaw: "Creature spells you cast with power 4 or greater cost {2} less to cast."
  for (const src of permanents(s)) {
    for (const line of oracleLines(src, defOf)) {
      let m = /^(\w+) spells and (\w+) spells you cast cost \{(\d+)\} less to cast for each ([\w+/-]+) counter on (?:this creature|it)\.?$/i.exec(line);
      if (m && (isA(inst, m[1]) || isA(inst, m[2]))) total += Number(m[3]) * ((src.counters || {})[m[4].toLowerCase()] || 0);
      m = /^creature spells you cast with power (\d+) or greater cost \{(\d+)\} less to cast\.?$/i.exec(line);
      if (m && G.isCreature(inst) && num(factsOf(inst, defOf).power) >= Number(m[1])) total += Number(m[2]);
    }
  }
  return total;
}

// "Each creature you control with defender assigns combat damage equal to its toughness rather
// than its power and can attack as though it didn't have defender" (Arcades), "Each creature
// assigns …" (Doran, every table's), "Creatures you control can attack as though they didn't have
// defender" (High Alert), "Wall creatures can attack …" (Rolling Stones). Returns
// { what, mine, self, kw, tough, attack } or null.
const TOUGH_RULE = /^each (.+?)( you control)?(?: with ([a-z ]+?))? assigns combat damage equal to its toughness rather than its power( and can attack as though it didn['’]?t have defender)?\.?$/i;
const DEFENDER_RULE = /^(?:each )?(.+?)( you control)?(?: with ([a-z ]+?))? can attack as though (?:it|they) didn['’]?t have defender\.?$/i;
function combatRuleOf(line, src) {
  // Baldin, Century Herdmaster: "During your turn, each creature assigns combat damage …" (only on its controller's turn: grantsOnce)
  const during = /^during your turn, /i.test(line);
  let m = TOUGH_RULE.exec(line.replace(/^during your turn, /i, ''));
  if (m) return { what: m[1], mine: !!m[2], self: false, kw: (m[3] || '').toLowerCase(), tough: true, attack: !!m[4], ...(during ? { yourTurn: true } : {}) };
  m = DEFENDER_RULE.exec(line);
  if (!m || m[1].includes(':')) return null;
  const self = isSelf(m[1], src);
  return { what: m[1], mine: !!m[2] || self, self, kw: (m[3] || '').toLowerCase(), tough: false, attack: true };
}

// What your Ring-bearer has once the Ring has tempted you twice, three times and four or more times
// (the first time: legendary and "can't be blocked by creatures with greater power", grantsOnce).
// The third is done by becameBlocked and combatOver.
const RING_LINES = ['Whenever this creature attacks, draw a card, then discard a card.',
  "Whenever this creature becomes blocked by a creature, that creature's controller sacrifices it at end of combat.",
  'Whenever this creature deals combat damage to a player, each opponent loses 3 life.'];
function grantsOnce(tables, defOf) {
  const kwList = text => text.toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/).map(k => k.trim()).filter(Boolean);
  // "Creatures your opponents control get -2/-2": from each table, for the other ones.
  const hostile = [];
  const fighting = []; // combatRuleOf's rules, from each table
  const everyone = []; // Marrow-Gnawer: "All Rats have fear." (every table)
  allWither = false;
  noPrevent = false;
  // Exchange of Words: the texts go back once it's gone (or the creature is)
  for (const t of tables) {
    for (const c of Object.values(t.cards).filter(c => c.swapBy)) {
      const by = tables.find(x => roleOf(x) === c.swapBy.side);
      const w = by && by.cards[c.swapBy.iid];
      if (c.zone !== 'battlefield' || !w || w.zone !== 'battlefield') { delete c.swapText; delete c.swapBy; }
    }
  }
  // Arterial Alchemy: your Blood tokens are Equipment ("Equipped creature gets +2/+0", equip {2}) while it stays
  for (const t of tables) {
    const al = permanents(t).flatMap(c => oracleLines(c, defOf).map(l => NEAR.ALCHEMY.exec(l))).find(Boolean);
    for (const c of permanents(t).filter(c => c.token && /\bblood\b/i.test(c.typeLine || ''))) {
      if (al && !c.alchemy) { c.alchemy = { typeLine: c.typeLine, text: c.custom ? c.custom.text : '' }; c.typeLine = `${c.typeLine} Equipment`; if (c.custom) c.custom.text = [c.custom.text, `Equipped creature gets +${al[1]}/+${al[2]}.`, `Equip {${al[3]}}`].filter(Boolean).join('\n'); }
      else if (!al && c.alchemy) { c.typeLine = c.alchemy.typeLine; if (c.custom) c.custom.text = c.alchemy.text; delete c.alchemy; }
    }
  }
  // Holds (The Pandorica while tapped, The Moment and Out of Time while they stay): released when their holder untaps or leaves
  for (const t of tables) {
    for (const c of Object.values(t.cards).filter(c => c.heldSide)) {
      const by = tables.find(x => roleOf(x) === c.heldSide);
      const w = by && by.cards[c.heldBy];
      const pandorica = w && oracleLines(w, defOf).some(l => NEAR.PANDORICA_UNTAP.test(l));
      if (!w || w.zone !== 'battlefield' || (pandorica && !w.tapped)) { delete c.phasedOut; delete c.heldBy; delete c.heldSide; if (w && pandorica) delete w.noUntap; }
    }
    // Idris: the artifact exiled until it leaves comes back
    for (const c of t.zones.exile.map(iid => t.cards[iid]).filter(c => c.returnWhenGone)) { const w = t.cards[c.exiledWith]; if (!w || w.zone !== 'battlefield') { delete c.returnWhenGone; delete c.exiledWith; if (c.returnToHand) { delete c.returnToHand; G.move(t, c.iid, 'hand'); } else G.move(t, c.iid, 'battlefield', { put: true }); } }
    // Become the Pilot: you control the creature it enchants
    for (const a of permanents(t).filter(a => a.enchanting && a.enchanting.pid === 'bot' && oracleLines(a, defOf).some(l => NEAR.PILOT.test(l)))) {
      const o = tables.find(x => x !== t);
      const host = o && o.cards[a.enchanting.iid];
      if (!host || host.zone !== 'battlefield') continue;
      const mine = gainControl(o, host.iid, t, defOf);
      delete a.enchanting;
      if (mine) G.attach(t, a.iid, mine.iid, attachBonus(oracleText(a, defOf)));
    }
  }
  for (const t of tables) {
    const ap = permanents(t).flatMap(c => oracleLines(c, defOf).map(l => NEAR.ARMED.exec(l))).find(Boolean); // Armed with Proof
    for (const c of permanents(t).filter(c => isA(c, 'clue') && !G.isCreature(c) && (ap ? !c.armedProof : c.armedProof))) {
      if (ap) { c.armedProof = { typeLine: c.typeLine }; c.typeLine = `${c.typeLine} Equipment`; c.grantedText = `Equipped creature gets +${ap[1]}/+${ap[2]}.\nEquip {${ap[3]}}`; }
      else { c.typeLine = c.armedProof.typeLine; delete c.grantedText; delete c.armedProof; }
    }
    // Endrek Sahr: sacrificed at seven Thrulls; Plague Boiler: at three plague counters, it wipes the board
    permanents(t).forEach(w => {
      const el = oracleLines(w, defOf).map(l => NEAR.ENDREK_LIMIT.exec(l)).find(Boolean);
      if (el && creatures(t, c => isA(c, el[2])).length >= toNumber(el[1])) G.move(t, w.iid, w.commander ? 'command' : 'graveyard');
      const pb = oracleLines(w, defOf).map(l => NEAR.PLAGUE_BOILER.exec(l)).find(Boolean);
      if (pb && ((w.counters || {})[pb[2].toLowerCase()] || 0) >= toNumber(pb[1]) && w.zone === 'battlefield') { G.move(t, w.iid, 'graveyard'); tables.forEach(x => permanents(x).filter(c => !G.isLand(c) && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(x, c.iid, c.commander ? 'command' : 'graveyard'))); }
    });
    // Infinite Reflection: your other nontoken creatures are copies of the creature it enchants
    for (const a of permanents(t).filter(w => w.attachedTo && oracleLines(w, defOf).some(l => NEAR.REFLECTION.test(l)))) {
      const host = t.cards[a.attachedTo];
      if (!host || host.zone !== 'battlefield') continue;
      creatures(t, c => c !== host && !c.token && c.id !== host.id).forEach(c => {
        c.original = c.original || { id: c.id, name: c.name, typeLine: c.typeLine, bot: c.bot, copiedName: null };
        c.id = host.id; c.name = host.name; c.typeLine = front(host.typeLine);
        if (c.bot) c.bot = facts(defOf(host.id) || { typeLine: c.typeLine });
      });
    }
    // Baeloth Barrityl: the opponent's creatures weaker than it are goaded
    for (const b of permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.BAELOTH.test(l)))) { const o = tables.find(x => x !== t); const p = stats(b, factsOf(b, defOf)).pow; if (o) creatures(o, c => stats(c, factsOf(c, defOf)).pow < p).forEach(c => goad(t, c)); }
    // Curse of the Nightly Hunt: the enchanted player's creatures attack each combat
    if (permanents(t).some(c => oracleLines(c, defOf).some(l => NEAR.NIGHTLY_HUNT.test(l)))) { const o = tables.find(x => x !== t); if (o) creatures(o).forEach(c => { c.mustAttackUntil = o.turn + (o.offTurn ? 1 : 0); }); }
  }
  for (const t of tables) {
    const dl = permanents(t).flatMap(c => oracleLines(c, defOf).map(l => NEAR.DAN_LEWIS.exec(l))).find(Boolean); // Dan Lewis
    for (const c of permanents(t).filter(c => isA(c, 'artifact') && !G.isCreature(c) && !/\bequipment\b/i.test(c.typeLine || '') || c.danLewis)) {
      if (dl && !c.danLewis) { c.danLewis = { typeLine: c.typeLine, text: c.custom ? c.custom.text : null }; c.typeLine = `${c.typeLine} Equipment`; c.grantedText = `Equipped creature gets +${dl[1]}/+${dl[2]}.\nEquip {${dl[3]}}`; }
      else if (!dl && c.danLewis) { c.typeLine = c.danLewis.typeLine; delete c.grantedText; delete c.danLewis; }
    }
  }
  for (const t of tables) {
    const tq = permanents(t).flatMap(c => oracleLines(c, defOf).map(l => NEAR.TREASURE_EQUIP.exec(l))).find(Boolean);
    for (const c of permanents(t).filter(c => c.token && /\btreasure\b/i.test(c.typeLine || ''))) {
      if (tq && !c.gemcutter) { c.gemcutter = { typeLine: c.typeLine, text: c.custom ? c.custom.text : '' }; c.typeLine = `${c.typeLine} Equipment`; if (c.custom) c.custom.text = [c.custom.text, `Equipped creature gets +${tq[1]}/+${tq[2]}.`, `Equip {${tq[3]}}`].filter(Boolean).join('\n'); }
      else if (!tq && c.gemcutter) { c.typeLine = c.gemcutter.typeLine; if (c.custom) c.custom.text = c.gemcutter.text; delete c.gemcutter; }
    }
  }
  // Bitter Feud (anyone's): every creature's damage is doubled (you and the opponent are the chosen players)
  const feud = tables.some(t => permanents(t).some(c => oracleLines(c, defOf).some(l => NEAR.FEUD.test(l))));
  let coats = 0; // Coat of Arms
  for (const s of tables) {
    for (const src of permanents(s)) {
      for (const line of oracleLines(src, defOf)) {
        const m = /^(.+?) your opponents control get ([+-]\d+)\/([+-]\d+)\.?$/i.exec(line);
        if (m && !m[1].includes(':')) hostile.push({ from: s, what: m[1], pow: Number(m[2]), tou: Number(m[3]) });
        // Toxrill, the Corrosive: "Creatures you don't control get -1/-1 for each slime counter on them."
        const tx = /^creatures you don't control get ([+-]\d+)\/([+-]\d+) for each ([\w+/-]+) counter on them\.?$/i.exec(line);
        if (tx) hostile.push({ from: s, what: 'creature', pow: Number(tx[1]), tou: Number(tx[2]), perCounter: tx[3].toLowerCase() });
        // Kulrath Knight: "Creatures your opponents control with counters on them can't attack or block."
        if (/^creatures your opponents control with counters on them can't attack or block\.?$/i.test(line)) hostile.push({ from: s, what: 'creature', pow: 0, tou: 0, kws: ["can't attack", "can't block"], test: c => Object.values(c.counters || {}).some(v => v > 0) });
        // Everlasting Torment: "All damage is dealt as though its source had wither." (combat: the keyword; other damage: creatureDamaged)
        if (/^all damage is dealt as though its source had wither\.?$/i.test(line)) { everyone.push({ src: null, other: false, what: 'creature', kws: ['wither'], pow: 0, tou: 0 }); allWither = true; }
        if (/^damage can't be prevented\.?$/i.test(line)) noPrevent = true; // Everlasting Torment (preventsDamage)
        const a = /^all (.+?) (?:have (.+?)|get ([+-]\d+)\/([+-]\d+))\.?$/i.exec(line);
        if (a && !a[1].includes(':')) everyone.push({ src: null, other: false, what: a[1], kws: grantKws(a[2] || ''), pow: Number(a[3] || 0), tou: Number(a[4] || 0) });
        // Lord of the Undead: "Other Zombie creatures get +1/+1."; Bad Moon: "Black creatures get +1/+1." (every table)
        const o = /^(other )?(\w+) creatures get ([+-]\d+)\/([+-]\d+)\.?$/i.exec(line);
        if (o && !/^(?:all|each)$/i.test(o[2])) everyone.push({ src, other: !!o[1], what: `${o[2]} creature`, kws: [], pow: Number(o[3]), tou: Number(o[4]) });
        if (/^each creature gets \+1\/\+1 for each other creature on the battlefield that shares at least one creature type with it\.?$/i.test(line)) coats++;
        const f = combatRuleOf(line, src);
        if (f) fighting.push({ from: s, src, ...f });
      }
    }
  }
  for (const s of tables) {
    const lords = hostile.filter(h => h.from !== s).map(h => ({ src: null, other: false, what: h.what, kws: h.kws || [], pow: h.pow, tou: h.tou, test: h.test, perCounter: h.perCounter })).concat(everyone);
    const each = []; // "This gets +1/+1 for each other Cat you control"
    const threshold = []; // Dirty Wererat: "As long as there are seven or more cards in your graveyard, this creature gets +2/+2 and can't block."
    const quoted = []; // 'Commander creatures you own have "Whenever this creature attacks …"'
    const types = []; // Roshan: "Other creatures you control are Assassins in addition to their other types."
    const sneaky = []; // Tetsuko Umezawa: "Creatures you control with power or toughness 1 or less can't be blocked."
    const byColors = []; // Knight of New Alara: "+1/+1 for each of its colors"
    const extras = []; // staticExtra's: (c, st) → { pow, tou, kws, types, basePT } for creature c
    s.extraC = 0; // Forsaken Monument
    // Hardened Scales, Ozolith, Kami of Whispered Hopes, Benevolent Hydra: "that many plus one +1/+1 counters" (game.js's counter)
    s.counterPlus = permanents(s).flatMap(c => oracleLines(c, defOf).map(l => /^if one or more \+1\/\+1 counters would be put on (another creature|an? [a-z ]+?) you control, that many plus one \+1\/\+1 counters are put on (?:it|that permanent|that creature) instead\.?$/i.exec(l)).filter(Boolean)
      .map(m => ({ what: m[1].toLowerCase().replace(/^(?:an?|another) /, ''), not: /^another/i.test(m[1]) ? c.iid : null })))
      .concat(permanents(s).filter(c => oracleLines(c, defOf).some(l => NEAR.CONSTRICTOR.test(l))).map(() => ({ what: 'artifact or creature', not: null }))); // Winding Constrictor (+1/+1 counters)
    // Donatello, the Brains: "If one or more tokens would be created under your control, those tokens plus a Mutagen token are created
    // instead." (game.js's tokenCount makes them)
    s.plusMutagen = permanents(s).filter(c => oracleLines(c, defOf).some(l => PLUS_MUTAGEN.test(l))).length ? ARTIFACT_TOKENS.mutagen : null;
    s.plusThopter = permanents(s).filter(c => oracleLines(c, defOf).some(l => PLUS_THOPTER.test(l))).length; // Stridehangar Automaton (tokenCount)
    // Mirari's Wake, Vorinclex: "Whenever you tap a land for mana, add one mana of any type that land produced." (game.js's sourceOf)
    s.landDouble = permanents(s).filter(c => oracleLines(c, defOf).some(l => /^whenever you tap a land for mana, add one mana of any type that land produced\.?$/i.test(l))).length;
    s.swampExtra = permanents(s).filter(c => oracleLines(c, defOf).some(l => B29.CRYPT_GHAST.test(l))).length; // Crypt Ghast (game.js's sourceOf)
    // Caged Sun: an extra mana of the chosen color from a land that makes it (game.js's auraMana)
    s.colorExtra = {};
    permanents(s).filter(c => c.chosenColor && oracleLines(c, defOf).some(l => NEAR.CAGED_SUN.test(l))).forEach(c => { s.colorExtra[c.chosenColor] = (s.colorExtra[c.chosenColor] || 0) + 1; });
    s.gatesUntapped = permanents(s).some(c => oracleLines(c, defOf).some(l => B29.GOND_GATE.test(l))); // Gond Gate (game.js's move)
    // Vorinclex: "Whenever an opponent taps a land for mana, that land doesn't untap during its controller's next untap step." (on the other table; game.js's autoPay)
    s.landsFrozen = tables.filter(t => t !== s).some(o => permanents(o).some(c => oracleLines(c, defOf).some(l => /^whenever an opponent taps a land for mana, that land doesn't untap during its controller's next untap step\.?$/i.test(l))));
    // Goldspan Dragon: 'Treasures you control have "{T}, Sacrifice this artifact: Add two mana of any one color."' (game.js's sourceOf)
    s.treasureMana = permanents(s).some(c => oracleLines(c, defOf).some(l => /^treasures you control have "\{t\}, sacrifice this artifact: add two mana of any one colou?r\.?"\.?$/i.test(l))) ? 2 : 0;
    s.keepRed = false; // Leyline Tyrant
    s.counterMana = null; // Rishkar
    const other = tables.find(t => t !== s);
    s.playerPro = null; // Serra's Emissary: "You … have protection from the chosen card type."
    s.noMinusCounters = false; // Darksteel Angel
    // Abyssal Persecutor (the other side's): "You can't win the game and your opponents can't lose the game."
    s.cantLose = tables.some(t => t !== s && permanents(t).some(c => oracleLines(c, defOf).some(l => B29.PERSECUTOR.test(l))));
    if (permanents(s).some(c => ((c.counters || {}).enlightened || 0) > 0)) s.cantLose = true; // The Book of Exalted Deeds' Angel
    // The Golden Throne: "If you would lose the game, instead exile The Golden Throne and your life total becomes 1."
    const throne = permanents(s).find(c => oracleLines(c, defOf).some(l => B29.THRONE.test(l)));
    const whole = tables.find(t => t && t.bot); // the whole game (your table)
    const who = s === whole ? 'you' : 'opp';
    if (throne && whole && lifeOf(whole, who) <= 0) { G.move(s, throne.iid, 'exile'); addLife(whole, who, 1 - lifeOf(whole, who)); G.log(s, `${throne.name}: exiled instead of losing the game; life is 1.`); }
    // Heliod, Erebos: "As long as your devotion to white is less than five, … isn't a creature." (game.js's isCreature: notCreature)
    const devotion = colors => permanents(s).reduce((n, p) => { const f = factsOf(p, defOf); return n + (String(f.manaCost || f.cost || '').match(new RegExp(`\\{[^}]*[${colors}][^}]*\\}`, 'g')) || []).length; }, 0);
    for (const p of permanents(s)) {
      const d = oracleLines(p, defOf).map(l => B29.DEVOTION.exec(l)).find(Boolean);
      if (d) p.notCreature = devotion([d[1], d[2]].filter(Boolean).map(k => PRO_COLORS[k.toLowerCase()]).join('')) < toNumber(d[3]);
      else delete p.notCreature;
    }
    // Starfield of Nyx: with five or more enchantments, each other non-Aura enchantment is a creature with base power and toughness its mana value.
    const sf = permanents(s).map(p => ({ p, m: oracleLines(p, defOf).map(l => B29.STARFIELD.exec(l)).find(Boolean) })).find(x => x.m);
    const nEnch = permanents(s).filter(p => isA(p, 'enchantment')).length;
    for (const p of permanents(s)) {
      const on = !!sf && p !== sf.p && isA(p, 'enchantment') && !isA(p, 'aura') && nEnch >= toNumber(sf.m[1]);
      if (on && (!p.becomes || p.becomes.starfield)) { const mv = cmcOfInst(p, defOf); p.becomes = { pt: `${mv}/${mv}`, types: [], kw: [], forever: true, starfield: true }; }
      else if (!on && p.becomes && p.becomes.starfield) delete p.becomes;
    }
    for (const src of [...permanents(s), ...emblemsOf(s)]) {
      for (let line of oracleLines(src, defOf)) {
        // Gratuitous Violence: creatures you control deal double damage (stats' kw, see hitOf).
        if (/^if a creature you control would deal damage to a permanent or player, it deals double that damage instead\.?$/i.test(line)) { lords.push({ src, other: false, what: 'creature', kws: [DOUBLE_DMG], pow: 0, tou: 0 }); continue; }
        if (PLUS_ONE.test(line)) { lords.push({ src, other: true, what: 'creature', kws: [PLUS_DMG], pow: 0, tou: 0 }); continue; } // Thor (other sources: damagePlayer, applyTarget)
        // Serra's Emissary: "You and creatures you control have protection from the chosen card type."
        if (/^you and creatures you control have protection from the chosen card type\.?$/i.test(line)) {
          if (src.chosenCardType) { s.playerPro = src.chosenCardType; lords.push({ src, other: false, what: 'creature', kws: [`protection from ${src.chosenCardType}`], pow: 0, tou: 0 }); }
          continue;
        }
        // Skrelv's Hive (corrupted): "As long as an opponent has three or more poison counters, creatures you control with toxic have lifelink."
        let c = /^as long as an opponent has (\w+) or more poison counters, (.+?) you control with (\w+) have (.+?)\.?$/i.exec(line);
        if (c) { if (other && (other.poison || 0) >= toNumber(c[1])) lords.push({ src, other: false, what: c[2], withKw: c[3].toLowerCase(), kws: grantKws(c[4]), pow: 0, tou: 0 }); continue; }
        // Knight of New Alara.
        c = /^each other (multicolored )?creature you control gets \+1\/\+1 for each of its colors\.?$/i.exec(line);
        if (c) { byColors.push({ src, multi: !!c[1] }); continue; }
        // Omnath: "+1/+1 for each unspent mana you have"; Faeburrow Elder: "for each color among permanents you control".
        c = /^(.+?) gets \+1\/\+1 for each (unspent mana you have|color among permanents you control)\.?$/i.exec(line);
        if (c && isSelf(c[1], src)) {
          const n = /mana/i.test(c[2]) ? Object.values(s.mana || {}).reduce((k, v) => k + (v || 0), 0) : new Set(permanents(s).flatMap(p => colorsOfInst(p, defOf))).size;
          each.push({ src, pow: 1, tou: 1, fixed: n });
          continue;
        }
        // The FDC precons' always-on lines (see staticExtra).
        const fx = staticExtra(s, other, src, line, defOf, tables);
        if (fx) { extras.push(fx); continue; }
        // Darksteel Angel.
        if (/^creatures you control can't have -1\/-1 counters put on them\.?$/i.test(line)) { s.noMinusCounters = true; continue; }
        if (/^you can't lose the game and your opponents can't win the game\.?$/i.test(line)) { s.cantLose = true; continue; }
        let q = /^(other )?(.+?) you (?:control|own) have "(.+)"\.?$/i.exec(line);
        // Hexing Squelcher: 'Other creatures you control have "Ward—Pay 2 life."' is the keyword ward (Opp doesn't target them).
        if (q && !q[2].includes(':') && /^ward—pay \d+ life\.?$/i.test(q[3])) { lords.push({ src, other: !!q[1], what: q[2], withKw: '', kws: ['ward'], pow: 0, tou: 0, color: null }); continue; }
        if (q && !q[2].includes(':')) { quoted.push({ src, other: !!q[1], what: q[2], line: q[3] }); continue; }
        q = /^other creatures you control are (\w+?)s? in addition to their other types\.(.*)$/i.exec(line);
        if (q) { types.push({ src, type: q[1].toLowerCase(), everywhere: /aren't on the battlefield/i.test(q[2]) }); continue; }
        q = /^(.+?) you control with power or toughness (\d+) or less can't be blocked\.?$/i.exec(line);
        if (q) { sneaky.push({ what: q[1], n: Number(q[2]) }); continue; }
        // Weathered Sentinels: "can attack players who attacked you during their last turn as though it didn't have defender".
        q = /^(.+?) can attack players who attacked you during their last turn as though it didn't have defender\.?$/i.exec(line);
        if (q) { if (isSelf(q[1], src) && other && other.attackedYou) fighting.push({ from: s, src, self: true, mine: true, attack: true, kw: '' }); continue; }
        // Banners: "Creatures you control of the chosen type get +1/+1" reads as "Elf creatures you control get +1/+1".
        if (/ of the chosen type\b/i.test(line)) {
          if (!src.chosenType) continue;
          line = line.replace(/ of the chosen type\b/i, '').replace(/^(other )?(\w+)/i, (all, o, w) => `${o || ''}${src.chosenType} ${w}`);
        }
        // Heraldic Banner: "Creatures you control of the chosen color get +1/+0." (color: a lord for that color only)
        let color = null;
        if (/ of the chosen color\b/i.test(line)) {
          if (!src.chosenColor) continue;
          color = src.chosenColor;
          line = line.replace(/ of the chosen color\b/i, '');
        }
        q = /^as long as there are (\w+) or more cards in your graveyard, (.+?) gets ([+-]\d+)\/([+-]\d+)(?: and (can't block|can't attack|has (.+?)))?\.?$/i.exec(line);
        if (q && isSelf(q[2], src)) {
          if (s.zones.graveyard.length >= toNumber(q[1])) threshold.push({ src, pow: Number(q[3]), tou: Number(q[4]), kws: q[6] ? grantKws(q[6]) : q[5] ? [q[5].toLowerCase()] : [] });
          continue;
        }
        let m = /^(other )?(.+?) you control can't be blocked except by two or more creatures\.?$/i.exec(line);
        if (m) { lords.push({ src, other: !!m[1], what: m[2], kws: ['menace'], pow: 0, tou: 0 }); continue; } // menace, older words
        // "Other creatures you control with defender get +0/+2" (Stalwart Shield-Bearers): withKw.
        // Door of Destinies: "Creatures you control of the chosen type get +1/+1 for each charge counter on this artifact."
        const per = /^(.+? you control) get ([+-])(\d+)\/([+-])(\d+) for each ([\w+/-]+) counter on (?:this \w+|it)\.?$/i.exec(line);
        if (per) {
          const k = (src.counters || {})[per[6].toLowerCase()] || 0;
          if (!k) continue;
          line = `${per[1]} get ${per[2]}${per[3] * k}/${per[4]}${per[5] * k}`;
        }
        m = /^(other )?(.+?) you control(?: with ([a-z]+(?: [a-z]+)?))? (?:get ([+-]\d+)\/([+-]\d+)(?: and have (.+?))?|have (.+?))\.?$/i.exec(line);
        if (m && m[2].includes(':')) continue; // an activated ability ("{2}: Elves you control get …"), not always on
        if (m) {
          const kws = grantKws(m[6] || m[7] || ''); // "protection from Dogs" is left to you; "protection from black and from red" isn't
          const pow = Number(m[4] || 0);
          const tou = Number(m[5] || 0);
          if (kws.length || pow || tou) lords.push({ src, other: !!m[1], what: m[2], withKw: (m[3] || '').toLowerCase(), kws, pow, tou, color });
          continue;
        }
        // Desmond Miles: "… for each other Assassin you control and each Assassin card in your graveyard."
        m = /^(.+?) gets ([+-]\d+)\/([+-]\d+) for each (other )?(.+?) you control(?: and each (.+?) cards? in your graveyard)?\.?$/i.exec(line);
        if (m && isSelf(m[1], src)) { each.push({ src, pow: Number(m[2]), tou: Number(m[3]), other: !!m[4], what: m[5], grave: m[6] || null }); continue; }
        // "Silverwing Squadron's power and toughness are each equal to the number of creatures you control."
        // Pestilence Rats: "… equal to the number of other Rats on the battlefield." (every table)
        m = /^(.+?)['’]s (power and toughness are each|power is|toughness is) equal to the number of (other )?(.+?) (you control|on the battlefield)\.?$/i.exec(line);
        if (m && isSelf(m[1], src)) each.push({ src, pow: /power/i.test(m[2]) ? 1 : 0, tou: /toughness/i.test(m[2]) ? 1 : 0, other: !!m[3], what: m[4], cda: true, everywhere: /battlefield/i.test(m[5]) });
        // Haughty Djinn, Consuming Aberration, Lord of Extinction: "… equal to the number of instant and sorcery cards in your graveyard"
        // ("cards in your opponents' graveyards", "cards in all graveyards").
        m = GRAVE_CDA.exec(line);
        if (m && isSelf(m[1], src)) {
          const where = m[4].toLowerCase();
          const from = where === 'your graveyard' ? [s] : where === 'all graveyards' ? tables : tables.filter(t => t !== s);
          const kinds = (m[3] || '').split(/\s+(?:and|or)\s+|,\s*/).map(k => k.trim()).filter(Boolean);
          const n = from.reduce((k, t) => k + t.zones.graveyard.filter(iid => !kinds.length || kinds.some(w => cardFits(t.cards[iid], singular(w)))).length, 0);
          each.push({ src, pow: /power/i.test(m[2]) ? 1 : 0, tou: /toughness/i.test(m[2]) ? 1 : 0, fixed: n, cda: true });
        }
      }
    }
    // Types first, since the rest checks them ("Assassins you control have menace").
    for (const c of Object.values(s.cards)) {
      const add = types.filter(t => t.src !== c && (c.zone === 'battlefield' ? G.isCreature(c) && !c.faceDown : t.everywhere && /\bcreature\b/i.test(front(c.typeLine))))
        .map(t => singular(t.type)).filter(t => !front(c.typeLine).toLowerCase().split(/[^a-z-]+/).includes(t));
      if (add.length) c.extraTypes = [...new Set(add)];
      else delete c.extraTypes;
    }
    const all = permanents(s);
    if (s.ringBearer && !all.some(c => c.iid === s.ringBearer && G.isCreature(c))) delete s.ringBearer; // it left: you'll choose another the next time
    // "commander creatures": its commander.
    const fitsWhat = (c, what) => {
      const w = what.replace(/^commander\s+/i, '');
      return (w === what || c.commander) && isA(c, w);
    };
    for (const c of creatures(s)) {
      const got = new Set();
      let pow = 0;
      let tou = 0;
      const lines = quoted.filter(q => !(q.other && q.src === c) && fitsWhat(c, q.what)).map(q => q.line);
      if (lines.length) c.grantedLines = lines;
      else delete c.grantedLines;
      // An aura on its equipment that says 'it has "Equipped creature has deathtouch."' (Rune of Mortality).
      G.attachmentsOf(s, c.iid).forEach(id => Object.values(s.cards[id].boosts || {}).forEach(b => (b.equipKw || []).forEach(k => got.add(k))));
      lords.forEach(l => {
        if ((l.other && l.src === c) || !isA(c, l.what) || (l.test && !l.test(c))) return;
        if (l.withKw && !stats(c, c.bot || defOf(c.id)).kw.has(l.withKw)) return;
        if (l.color && !stats(c, c.bot || defOf(c.id)).colors.includes(l.color)) return;
        l.kws.forEach(k => got.add(k));
        const per = l.perCounter ? (c.counters || {})[l.perCounter] || 0 : 1; // Toxrill: "for each slime counter on them"
        pow += l.pow * per;
        tou += l.tou * per;
      });
      fighting.forEach(f => {
        if ((f.mine && f.from !== s) || !(f.self ? f.src === c : isA(c, f.what))) return;
        if (f.yourTurn && (f.from.offTurn || (f.from === tables[0] && tables[0].offTurn))) return; // Baldin: its controller's turn only
        if (f.kw && !stats(c, c.bot || defOf(c.id)).kw.has(f.kw)) return;
        if (f.tough) got.add(TOUGH_DMG);
        if (f.attack) got.add(DEFENDER_ATTACKS);
      });
      const cda = { pow: 0, tou: 0 };
      threshold.filter(t => t.src === c).forEach(t => { pow += t.pow; tou += t.tou; t.kws.forEach(k => got.add(k)); });
      // Coat of Arms: +1/+1 for each other creature (any table) that shares a creature type with it.
      if (coats) {
        const subs = x => new Set((front(x.typeLine).split('—')[1] || '').toLowerCase().split(/\s+/).filter(Boolean).concat(x.extraTypes || []));
        const mineSubs = subs(c);
        const n = tables.flatMap(t => creatures(t)).filter(o => o !== c && [...subs(o)].some(w => mineSubs.has(w))).length;
        pow += coats * n;
        tou += coats * n;
      }
      byColors.forEach(b => {
        const k = colorsOfInst(c, defOf).length;
        if (b.src === c || (b.multi && k < 2)) return;
        pow += k;
        tou += k;
      });
      each.filter(e => e.src === c).forEach(e => {
        const n = e.fixed != null ? e.fixed : (e.everywhere ? tables.flatMap(t => permanents(t)) : all).filter(p => !(e.other && p === c) && isA(p, e.what)).length
          + (e.grave ? s.zones.graveyard.filter(iid => isA(s.cards[iid], e.grave)).length : 0);
        if (e.cda) { cda.pow += e.pow * n; cda.tou += e.tou * n; return; }
        pow += e.pow * n;
        tou += e.tou * n;
      });
      if (each.some(e => e.src === c && e.cda)) c.cda = cda;
      else delete c.cda;
      sneaky.forEach(t => { const st = stats(c, c.bot || defOf(c.id)); if (isA(c, t.what) && (st.pow <= t.n || st.tou <= t.n)) got.add('unblockable'); });
      // The FDC precons: conditional bonuses, base power and toughness, extra types, equipment that counts.
      let basePT = null;
      const moreTypes = [];
      // Varchild (the other side's): "Survivors your opponents control can't block, and they can't attack you …"
      if (other && permanents(other).some(w => oracleLines(w, defOf).some(l => { const v = B29.SURVIVORS.exec(l); return !!v && isA(c, v[1]); }))) { got.add("can't block"); got.add("can't attack"); }
      if (other && permanents(other).some(w => oracleLines(w, defOf).some(l => B29.ALL_ATTACK.test(l) || B29.OPPS_ATTACK.test(l)))) got.add(MUST_ATTACK); // Thantis, Fumiko (the other side's)
      if (feud) got.add(DOUBLE_DMG); // Bitter Feud
      // Unleash given by Tesak: can't block with a +1/+1 counter
      if (((c.counters || {})['+1/+1'] || 0) > 0 && permanents(s).some(w => w !== c && oracleLines(w, defOf).some(l => { const u = NEAR.UNLEASH_ALL.exec(l); return !!u && isA(c, u[1]); }))) got.add("can't block");
      // Disguise, cloak: a face-down one has ward {2}
      if (c.faceDown && (c.cloaked || /^disguise\b/im.test(oracleText(Object.assign({}, c, { faceDown: false }), defOf)))) got.add('ward');
      // Crescendo of War (the other side's): attacking creatures get +1/+0 for each strife counter
      if (other && c.attacking) permanents(other).forEach(w => oracleLines(w, defOf).forEach(l => { const cr = NEAR.CRESCENDO.exec(l); if (cr) pow += (w.counters || {})[cr[1].toLowerCase()] || 0; }));
      // Curse of Conformity (the other side's, on this player): nonlegendary creatures are 3/3
      const conf = other && !/\blegendary\b/i.test(c.typeLine || '') && permanents(other).flatMap(w => oracleLines(w, defOf).map(l => NEAR.CONFORMITY.exec(l))).find(Boolean);
      if (conf) basePT = `${conf[1]}/${conf[2]}`;
      // Harmonious Archon (the other side's): "Non-Archon creatures have base power and toughness 3/3."
      const archon = other && permanents(other).flatMap(w => oracleLines(w, defOf).map(l => NEAR.BASE_ALL.exec(l))).find(x => x && !isA(c, x[1]));
      if (archon) basePT = `${archon[2]}/${archon[3]}`;
      if (tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => /^creatures controlled by players who chose war get/i.test(l))))) { if (s.strife === 'war') pow += 3; else if (s.strife === 'peace') tou += 3; } // Archangel of Strife
      if ((c.counters || {}).slime > 0 && !isA(c, 'horror') && tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.SLUDGE.test(l))))) basePT = '2/2'; // Sludge Monster
      // Avatar of Slaughter (anyone's): double strike, attacks each combat; Goblin Spymaster's token: your creatures attack each combat
      if (tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.SLAUGHTER.test(l))))) { got.add('double strike'); c.mustAttackUntil = s.turn; }
      if (permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.ALL_ATTACK.test(l)))) c.mustAttackUntil = s.turn;
      // Gravitational Shift (anyone's): fliers +2/+0, the rest -2/-0
      tables.forEach(t => permanents(t).forEach(w => oracleLines(w, defOf).forEach(l => { const gs = NEAR.GRAV_SHIFT.exec(l); if (gs && !!gs[1] !== oracleLines(c, defOf).some(x => /^flying\b/i.test(x))) { pow += Number(gs[2]); tou += Number(gs[3]); } })));
      for (const fx of extras) {
        const r = fx(c);
        if (!r) continue;
        pow += r.pow || 0;
        tou += r.tou || 0;
        (r.kws || []).forEach(k => got.add(k));
        moreTypes.push(...(r.types || []));
        if (r.basePT) basePT = r.basePT;
        if (r.lines) c.grantedLines = [...(c.grantedLines || []), ...r.lines];
      }
      for (const b of Object.values(c.boosts || {})) {
        if (!b) continue;
        if (b.perEach) { const k = permanents(s).filter(p => cardFits(p, b.perEach)).length; pow += k; tou += k; } // Nettlecyst
        if (b.perCommanderMv) { const k = Math.max(0, ...Object.values(s.cards).filter(p => p.commander).map(p => cmcOfInst(p, defOf))); pow += k; tou += k; } // Tangleweave Armor
        moreTypes.push(...(b.types || [])); // Angelic Destiny: "is an Angel in addition to its other types"
      }
      if (c.imprint) { basePT = c.imprint.pt; moreTypes.push(...c.imprint.types); } // Duplicant
      // The Ring-bearer (ringTempts): legendary, not blocked by bigger creatures, and more with each time the Ring tempted you.
      if (s.ringBearer === c.iid) c.isRingBearer = true; // stats' ringBearer (Lord of the Nazgûl's protection)
      else delete c.isRingBearer;
      if (s.ringBearer === c.iid) {
        moreTypes.push('legendary');
        got.add('evade greater power');
        const lines = RING_LINES.slice(0, Math.max(0, (s.ringTempts || 1) - 1));
        if (lines.length) c.grantedLines = [...(c.grantedLines || []), ...lines];
      }
      if (c.basePTUntil) basePT = c.basePTUntil; // Lord of the Nazgûl: "… have base power and toughness 9/9 until end of turn"
      if (basePT) c.basePT = basePT;
      else delete c.basePT;
      if (moreTypes.length) c.extraTypes = [...new Set([...(c.extraTypes || []), ...moreTypes.map(t => t.toLowerCase())])];
      // Rishkar: 'Each creature you control with a counter on it has "{T}: Add {G}."' (game.js's sourceOf)
      if (s.counterMana && Object.values(c.counters || {}).some(n => n > 0)) c.grantedMana = s.counterMana;
      else if (stewardMana(s, defOf)) c.grantedMana = stewardMana(s, defOf); // Steward of the Harvest
      else if ((isA(c, 'fungus') || isA(c, 'saproling')) && permanents(s).some(w => oracleLines(w, defOf).some(l => /^each fungus and saproling you control has "\{t\}: add \{g\}\."\.?$/i.test(l)))) c.grantedMana = { colors: ['G'], amount: 1, sacrifice: false }; // Brightcap Badger
      else if (ownColorsMana(s, c, defOf)) c.grantedMana = ownColorsMana(s, c, defOf); // Katilda, Tazri
      else delete c.grantedMana;
      if (got.size) c.granted = [...got];
      else delete c.granted;
      if (pow || tou) c.anthem = { pow, tou };
      else delete c.anthem;
    }
    // How many creatures have defender (Overgrown Battlement's and Axebane Guardian's mana, game.js).
    s.kwCount = { defender: creatures(s).filter(c => stats(c, c.bot || defOf(c.id)).kw.has('defender')).length };
  }
}
// Always-on lines of the FDC precons, read for grantsOnce. Returns (c) → { pow, tou, kws, types,
// basePT, lines } for each creature c on table s (null when it doesn't apply to c), or null for a
// line it doesn't read. Some set table-wide rules instead (s.extraC, s.keepRed, s.counterMana).
const MUST_ATTACK = 'attacks each combat if able';
const NO_COMBAT_DMG = 'prevent combat damage to it';
const CAP_UNTAP = /^whenever a creature you control becomes tapped during your turn, if it's the first time that creature has become tapped this turn, untap it\.?$/i;
// (older printings name the card: "As long as Wolfir Silverheart is paired …")
const WINGS = /^creatures you control that are (\w+?)s and\/or tokens get \+(\d+)\/\+(\d+) and have (.+?)\.?$/i;
const TOKEN_SWAP = /^if you would create an? (\w+) token, create an? (\d+\/\d+) (\w+) (\w+) creature token instead\.?$/i;
const BELLO = /^during your turn, each non-equipment artifact and non-aura enchantment you control with mana value 4 or greater is a 4\/4 elemental creature in addition to its other types and has indestructible, haste, and "whenever this creature deals combat damage to a player, draw a card\."\.?$/i;
const SOULBOND = /^as long as (?:this creature|.+?) is paired with another creature, each of those creatures gets \+(\d+)\/\+(\d+)\.?$/i;
const LONE_WOLF = /^you may have this creature assign its combat damage as though it weren't blocked\.?$/i;
function soulMate(s, src, defOf) {
  const here = c => c && c.zone === 'battlefield' && permanents(s).includes(c) && G.isCreature(c);
  const now = src.pairedWith && s.cards[src.pairedWith];
  if (here(now) && now.pairedWith === src.iid) return now;
  if (src.noPair) return null; // you unpaired it (app.js's menu); pick again with "Pair with…"
  const free = creatures(s, c => c !== src && !(c.pairedWith && here(s.cards[c.pairedWith]) && s.cards[c.pairedWith].pairedWith === c.iid));
  const mate = free.sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
  if (!mate) { delete src.pairedWith; return null; }
  src.pairedWith = mate.iid;
  mate.pairedWith = src.iid;
  return mate;
}
function staticExtra(s, other, src, line, defOf, tables) {
  let m;
  // The 16–20-cards-left precons (B29.STATIC_EXTRA: [regex, (s, other, src, m, defOf, tables) => c => grant | null])
  for (const [re, fn] of B29.STATIC_EXTRA) if ((m = re.exec(line))) { const r = fn(s, other, src, m, defOf, tables); if (r) return r; }
  const lifeOf = t => (t === tables[0] ? t.life : tables[0].oppLife);
  const self = c => c === src;
  // Captain America, Living Legend: "Whenever a creature you control becomes tapped during your turn, if it's the first
  // time that creature has become tapped this turn, untap it." Read as vigilance on your turn (attacking is the tap that matters).
  if (CAP_UNTAP.test(line)) return c => (!s.offTurn && permanents(s).includes(c) ? { kws: ['vigilance'] } : null);
  if ((m = /^equipped creature gets \+(\d+)\/\+(\d+) for each counter on this equipment\.?$/i.exec(line))) {
    const k = Object.values(src.counters || {}).reduce((a, b) => a + Math.max(0, b), 0);
    return c => (src.attachedTo && c.iid === src.attachedTo ? { pow: Number(m[1]) * k, tou: Number(m[2]) * k } : null);
  }
  if ((m = /^as long as this equipment has (\w+) or more counters on it, equipped creature has (.+?)\.?$/i.exec(line))) {
    const k = Object.values(src.counters || {}).reduce((a, b) => a + Math.max(0, b), 0);
    const kws = kwWords(m[2]);
    return c => (src.attachedTo && c.iid === src.attachedTo && k >= toNumber(m[1]) ? { kws } : null);
  }
  if ((m = /^each creature you control gets \+(\d+)\/\+0 for each time it has attacked this turn\.?$/i.exec(line))) return c => (permanents(s).includes(c) && c.attackTurn === s.turn && c.attackCount ? { pow: Number(m[1]) * c.attackCount, tou: 0 } : null);
  if ((m = /^(.+?) gets \+x\/\+0, where x is the number of other creatures you control with base power (\d+)\.?$/i.exec(line)) && isSelf(m[1], src)) {
    const n = creatures(s, c => c !== src && num((c.custom && c.custom.pt ? { power: c.custom.pt.split('/')[0] } : factsOf(c, defOf)).power) === Number(m[2])).length;
    return c => (self(c) ? { pow: n, tou: 0 } : null);
  }
  if ((m = /^during your turn, artifacts you control are foods in addition to their other types and have "(.+)"\.?$/i.exec(line))) { const given = m[1]; return c => (!s.offTurn && permanents(s).includes(c) && isA(c, 'artifact') && !isA(c, 'food') ? { lines: [given] } : null); }
  if (/^foods you control have all activated abilities of all creature cards exiled with this creature\.?$/i.test(line)) {
    const lines = [...new Set(lastTables.filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => t.cards[iid]).filter(c => c && c.exiledWith === src.iid && G.isCreature(c)).flatMap(c => oracleLines(c, defOf).filter(l => /^[^:"]+:\s*.+$/.test(l) && !/^(when|whenever|at)\b/i.test(l)))))];
    return c => (lines.length && permanents(s).includes(c) && isA(c, 'food') ? { lines } : null);
  }
  // Wolfir Silverheart (soulbond): paired with your biggest other unpaired creature, for as long as both stay.
  if ((m = SOULBOND.exec(line))) {
    const mate = soulMate(s, src, defOf);
    return c => (mate && (self(c) || c === mate) ? { pow: Number(m[1]), tou: Number(m[2]) } : null);
  }
  // On Wings of Gold: "Creatures you control that are Zombies and/or tokens get +1/+1 and have flying."
  if ((m = WINGS.exec(line))) {
    const kws = kwWords(m[4]);
    return c => (permanents(s).includes(c) && G.isCreature(c) && (isA(c, singular(m[1])) || c.token) ? { pow: Number(m[2]), tou: Number(m[3]), kws } : null);
  }
  // Zombie Master: "Other Zombie creatures have swampwalk." / 'Other Zombies have "{B}: Regenerate this permanent."' (everyone's)
  if ((m = /^other (\w+) creatures have ([a-z]+)\.?$/i.exec(line)) && KEYWORDS.includes(m[2].toLowerCase())) return c => (c !== src && G.isCreature(c) && isA(c, m[1]) ? { kws: [m[2].toLowerCase()] } : null);
  if ((m = /^other (\w+?)s have "(.+)"\.?$/i.exec(line))) { const given = m[2]; return c => (c !== src && G.isCreature(c) && isA(c, m[1]) ? { lines: [given] } : null); }
  // Wolf Pack: "You may have this creature assign its combat damage as though it weren't blocked." (always)
  if (LONE_WOLF.test(line)) return c => (self(c) ? { kws: [AS_UNBLOCKED] } : null);
  // Nev, the Practical Dean: "Creatures you control with counters on them have trample."
  if ((m = /^creatures you control with counters on them have (.+?)\.?$/i.exec(line)) && kwWords(m[1]).length) {
    const kws = kwWords(m[1]);
    return c => (Object.values(c.counters || {}).some(v => v > 0) ? { kws } : null);
  }
  // Primordial Hydra: "This creature has trample as long as it has ten or more +1/+1 counters on it."
  if ((m = /^(?:this creature|.+?) has (.+?) as long as it has (\w+) or more ([\w+/-]+) counters on it\.?$/i.exec(line)) && kwWords(m[1]).length) {
    const n = toNumber(m[2]) || 0;
    const kind = m[3].toLowerCase();
    const kws = kwWords(m[1]);
    return c => (self(c) && ((c.counters || {})[kind] || 0) >= n ? { kws } : null);
  }
  // Voice of the Blessed: "As long as this creature has four or more +1/+1 counters on it, it has flying and vigilance."
  if ((m = /^as long as (?:this creature|.+?) has (\w+) or more ([\w+/-]+) counters on it, it has (.+?)\.?$/i.exec(line)) && kwWords(m[3]).length) {
    const n = toNumber(m[1]) || 0;
    const kind = m[2].toLowerCase();
    const kws = kwWords(m[3]);
    return c => (self(c) && ((c.counters || {})[kind] || 0) >= n ? { kws } : null);
  }
  // Soul of Eternity: "Soul of Eternity's power and toughness are each equal to your life total."
  if ((m = /^(.+?)['’]s power and toughness are each equal to your life total\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) ? { basePT: `${lifeOf(s)}/${lifeOf(s)}` } : null);
  // Elusive Otter: "Creatures with power less than this creature's power can't block it." (canBlock)
  if (/^creatures with power less than (?:this creature's|its) power can't block it\.?$/i.test(line)) return c => (self(c) ? { kws: ['evades smaller'] } : null);
  // Sidar Kondo of Jamuraa: "Creatures your opponents control without flying or reach can't block creatures with power 2 or less." (yours, here)
  // Gadrak, the Crown-Scourge: "Gadrak can't attack unless you control four or more artifacts."
  // Chief Warg's Company: "This creature can't attack unless you control two or more other Wolves."
  if ((m = /^(.+?) can't attack unless you control (\w+) or more (other )?(\w+)\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) && permanents(s).filter(p => (!m[3] || p !== c) && isA(p, singular(m[4]))).length < toNumber(m[2]) ? { kws: ["can't attack"] } : null);
  // Duskwatch Hunter: "This creature can't be blocked by tokens."
  if ((m = /^(.+?) can't be blocked by tokens\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) ? { kws: ['evade token'] } : null);
  if ((m = SIDAR.exec(line))) return c => (permanents(s).includes(c) && stats(c, c.bot || defOf(c.id)).pow <= Number(m[1]) ? { kws: ['evade lacking flying|reach'] } : null);
  // Champion of Lambholt: "Creatures with power less than this creature's power can't block creatures you control." (its power less one: "evade power N")
  if (CHAMPION_BLOCK.test(line)) return c => (permanents(s).includes(c) && src.zone === 'battlefield' ? { kws: [`evade power ${stats(src, src.bot || defOf(src.id)).pow - 1}`] } : null);
  if ((m = THREE_BLOCKERS.exec(line)) && isSelf(m[1], src)) return c => (self(c) ? { kws: ['three blockers'] } : null); // Troll of Khazad-dûm (legalBlock)
  // Jeskai Infiltrator: "This creature can't be blocked as long as you control no other creatures."
  if (/^(?:this creature|.+?) can't be blocked as long as you control no other creatures\.?$/i.test(line)) return c => (self(c) && creatures(s).filter(x => x !== c).length === 0 ? { kws: ['unblockable'] } : null);
  // Raphael, the Muscle: "Double all damage that creatures you control with counters on them would deal." (combat damage: DOUBLE_DMG)
  if (/^double all damage that creatures you control with counters on them would deal\.?$/i.test(line)) return c => (permanents(s).includes(c) && Object.values(c.counters || {}).some(v => v > 0) ? { kws: [DOUBLE_DMG] } : null);
  // Vigor: "If damage would be dealt to another creature you control, prevent that damage. Put a +1/+1 counter on that creature for each 1
  // damage prevented this way." (DMG_COUNTERS, like Panther Habit)
  if (/^if damage would be dealt to another creature you control, prevent that damage\. put a \+1\/\+1 counter on that creature for each 1 damage prevented this way\.?$/i.test(line)) return c => (c !== src && permanents(s).includes(c) ? { kws: [DMG_COUNTERS] } : null);
  // Unbreathing Horde (creatureDamaged)
  if (DMG_SHRINK_LINE.test(line)) return c => (self(c) ? { kws: [DMG_SHRINKS] } : null);
  // Kor Spiritdancer: "This creature gets +2/+2 for each Aura attached to it."
  if ((m = /^(?:this creature|.+?) gets \+(\d+)\/\+(\d+) for each aura attached to it\.?$/i.exec(line))) {
    const [p, t] = [Number(m[1]), Number(m[2])];
    return c => { if (!self(c)) return null; const n = G.attachmentsOf(s, c.iid).filter(id => G.isAura(s.cards[id])).length; return { pow: p * n, tou: t * n }; };
  }
  // Eidolon of Countless Battles: "This creature and enchanted creature each get +1/+1 for each creature you control and +1/+1 for each Aura you
  // control." (bestowed: only the creature it's on)
  if (/^this creature and enchanted creature each get \+1\/\+1 for each creature you control and \+1\/\+1 for each aura you control\.?$/i.test(line)) {
    const n = creatures(s).length + permanents(s).filter(G.isAura).length;
    return c => ((self(c) && !src.attachedTo) || c.iid === src.attachedTo ? { pow: n, tou: n } : null);
  }
  // Brazen Borrower: "This creature can block only creatures with flying." (canBlock)
  if ((m = /^(.+?) can block only creatures with flying\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) ? { kws: ['blocks only flyers'] } : null);
  // Kid Loki: "Each creature you control that you've put one or more +1/+1 counters on this turn has hexproof." (game.js's counter: plusTurn)
  if (/^each creature you control that you've put one or more \+1\/\+1 counters on this turn has hexproof\.?$/i.test(line)) return c => (permanents(s).includes(c) && c.plusTurn === s.turn ? { kws: ['hexproof'] } : null);
  // Zurgo Bellstriker: "Zurgo can't block creatures with power 2 or greater." (canBlock)
  if ((m = /^(.+?) can't block creatures with power (\d+) or greater\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) ? { kws: [`blocks power under ${m[2]}`] } : null);
  // Stature, Size Shifter: "Stature can't be blocked if her power is 1 or less."
  if ((m = /^(.+?) can't be blocked if (?:her|his|its) power is (\d+) or less\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) && stats(c, factsOf(c, defOf)).pow <= Number(m[2]) ? { kws: ['unblockable'] } : null);
  // Freya Crescent: "Jump — During your turn, Freya Crescent has flying." (plainLine drops the ability word)
  if ((m = /^during your turn, (.+?) has ([a-z ,]+?)\.?$/i.exec(line)) && isSelf(m[1], src) && kwWords(m[2]).length) { const kws = kwWords(m[2]); return c => (self(c) && !s.offTurn ? { kws } : null); }
  // Vanguard of the Restless: "Spirits you control get +1/+1 for each time you've cast your commander from the command zone this game."
  if ((m = /^(\w+?)s? you control get \+1\/\+1 for each time you've cast your commander from the command zone this game\.?$/i.exec(line))) {
    const n = Object.values(s.cards).filter(c => c.commander).reduce((k, c) => k + (c.castCount || 0), 0);
    return c => (n && isA(c, singular(m[1])) ? { pow: n, tou: n } : null);
  }
  // Conspicuous Snoop: "As long as the top card of your library is a Goblin card, this creature has all activated abilities of that card."
  if ((m = /^as long as the top card of your library is an? (\w+) card, (.+?) has all activated abilities of that card\.?$/i.exec(line)) && isSelf(m[2], src)) {
    const top = s.cards[s.zones.library[0]];
    if (!top || !isA(top, singular(m[1]))) return null;
    const lines = oracleLines(top, defOf).filter(l => /^[^:"]+:\s*\S/.test(l) && !/^(when|whenever|at|if|as)\b/i.test(l));
    return c => (self(c) && lines.length ? { lines } : null);
  }
  // Galactus: "Galactus attacks an opponent with the most life among your opponents each combat if able unless you control a
  // creature named Silver Surfer, Galactus's Herald." (one opponent here)
  if ((m = /^(.+?) attacks an opponent with the most life among your opponents each combat if able unless you control a creature named (.+?)\.?$/i.exec(line)) && isSelf(m[1], src)) {
    const name = m[2].toLowerCase();
    return c => (self(c) && !creatures(s).some(p => p.name.toLowerCase() === name) ? { kws: [MUST_ATTACK] } : null);
  }
  // Dragon Man: "Dragon Man's power is equal to the greatest mana value among noncreature permanents you control and noncreature cards in your graveyard."
  if ((m = /^(.+?)'s power is equal to the greatest mana value among noncreature permanents you control and noncreature cards in your graveyard\.?$/i.exec(line)) && isSelf(m[1], src)) {
    return c => {
      if (!self(c)) return null;
      const mvs = [...permanents(s).filter(p => !G.isCreature(p)), ...s.zones.graveyard.map(iid => s.cards[iid]).filter(p => p && !/\bcreature\b/i.test(front(p.typeLine)))].map(p => cmcOfInst(p, defOf));
      return { basePT: `${Math.max(0, ...mvs)}/${factsOf(src, defOf).toughness || 0}` };
    };
  }
  // Bloodghast: "This creature has haste as long as an opponent has 10 or less life."
  if ((m = /^(.+?) has (\w+) as long as an opponent has (\d+) or less life\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) && other && lifeOf(other) <= Number(m[3]) ? { kws: [m[2].toLowerCase()] } : null);
  // Ascend (Tendershoot Dryad): the city's blessing for good once you control ten permanents.
  if (/^ascend$/i.test(line)) { if (permanents(s).length >= 10 && !s.citysBlessing) { s.citysBlessing = true; G.log(s, "You got the city's blessing."); } return () => null; }
  // Tendershoot Dryad: "Saprolings you control get +2/+2 as long as you have the city's blessing."
  if ((m = /^(\w+?)s you control get ([+-]\d+)\/([+-]\d+) as long as you have the city's blessing\.?$/i.exec(line))) return c => (s.citysBlessing && isA(c, m[1]) ? { pow: Number(m[2]), tou: Number(m[3]) } : null);
  // Bast: "Bast can't attack or block unless you control three or more creatures."
  if ((m = /^(.+?) can't attack or block unless you control (\w+) or more creatures\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) && creatures(s).length < toNumber(m[2]) ? { kws: ["can't attack", "can't block"] } : null);
  // Fleecemane Lion: "As long as this creature is monstrous, it has hexproof and indestructible."
  if ((m = /^as long as (.+?) is monstrous, (?:it|.+?) has (.+?)\.?$/i.exec(line)) && isSelf(m[1], src)) { const kws = kwWords(m[2]); return c => (self(c) && src.monstrous ? { kws } : null); }
  // Folk Hero: 'Commander creatures you own have "Whenever you cast a spell that shares a creature type with this creature, …"'.
  if ((m = /^commander creatures you own have "(.+)"\.?$/i.exec(line))) { const given = m[1]; return c => (c.commander && permanents(s).includes(c) ? { lines: [given] } : null); }
  // Metallic Mimic: "This creature is the chosen type in addition to its other types."
  if ((m = /^(.+?) is the chosen type in addition to its other types\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) && src.chosenType ? { types: [src.chosenType] } : null);
  // Soulless One: "… equal to the number of Zombies on the battlefield plus the number of Zombie cards in all graveyards."
  if ((m = /^(.+?)['’]s power and toughness are each equal to the number of (\w+?)s? on the battlefield plus the number of (\w+) cards in all graveyards\.?$/i.exec(line)) && isSelf(m[1], src)) {
    return c => { if (!self(c)) return null; const n = tables.flatMap(t => permanents(t)).filter(p => isA(p, m[2])).length + tables.flatMap(t => t.zones.graveyard.map(i => t.cards[i])).filter(p => isA(p, m[3])).length; return { basePT: `${n}/${n}` }; };
  }
  // Fiendslayer Paladin: "This creature can't be the target of black or red spells your opponents control." (canTarget)
  if ((m = HEX_FROM.exec(line)) && isSelf(m[1], src)) { const k = `hexproof from ${[m[2], m[3]].filter(Boolean).map(w => PRO_COLORS[w.toLowerCase()]).join(' ')}`; return c => (self(c) ? { kws: [k] } : null); }
  // Syr Elenora: "Spells your opponents cast that target Syr Elenora cost {2} more to cast." (read as ward: Opp doesn't pay to target it)
  if ((m = TARGET_TAX.exec(line)) && isSelf(m[1], src)) return c => (self(c) ? { kws: ['ward'] } : null);
  // Psychosis Crawler: "… equal to the number of cards in your hand." Syr Elenora: "Syr Elenora's power is equal to …" (her toughness printed)
  if ((m = /^(.+?)['’]s (power and toughness are each|power is) equal to the number of cards in your hand\.?$/i.exec(line)) && isSelf(m[1], src)) {
    return c => (self(c) ? { basePT: `${s.zones.hand.length}/${/toughness/i.test(m[2]) ? s.zones.hand.length : factsOf(src, defOf).toughness || 0}` } : null);
  }
  // Wight of Precinct Six: "This creature gets +1/+1 for each creature card in your opponents' graveyards."
  if ((m = /^(.+?) gets \+1\/\+1 for each (.+?)\.?$/i.exec(line)) && isSelf(m[1], src) && countOf(null, m[2]) !== null && !/ you control$/i.test(m[2])) {
    return c => { if (!self(c)) return null; const n = countOf(s, m[2], src, { other, defOf }) || 0; return { pow: n, tou: n }; };
  }
  // Goddric (celebration): "As long as two or more nonland permanents entered the battlefield under your control this turn, Goddric is a Dragon with base power and toughness 4/4, flying, and "…"."
  if ((m = /^as long as (\w+) or more nonland permanents entered the battlefield under your control this turn, (.+?) is an? (\w+) with base power and toughness (\d+)\/(\d+), (.+?), and "(.+)"\.?$/i.exec(line)) && isSelf(m[2], src)) {
    return c => (self(c) && s.enteredMark === s.turn && (s.enteredCount || 0) >= toNumber(m[1]) ? { basePT: `${m[4]}/${m[5]}`, types: [m[3]], kws: kwWords(m[6]), lines: [m[7].replace(/\.$/, '')] } : null);
  }
  // Rhonas: "can't attack or block unless you control another creature with power 4 or greater".
  if ((m = /^(.+?) can't attack or block unless you control another creature with power (\d+) or greater\.?$/i.exec(line)) && isSelf(m[1], src)) {
    return c => (self(c) && !creatures(s).some(p => p !== src && stats(p, factsOf(p, defOf)).pow >= Number(m[2])) ? { kws: ["can't attack", "can't block"] } : null);
  }
  // Tyrant's Familiar (lieutenant): "As long as you control your commander, this creature gets +2/+2 and has "…"."
  if ((m = /^as long as you control your commander, (.+?) gets \+(\d+)\/\+(\d+) and has "(.+)"\.?$/i.exec(line)) && isSelf(m[1], src)) {
    return c => (self(c) && permanents(s).some(p => p.commander) ? { pow: Number(m[2]), tou: Number(m[3]), lines: [m[4].replace(/\.$/, '')] } : null);
  }
  // Angel of Vitality: "This creature gets +2/+2 as long as you have 25 or more life."
  if ((m = /^(.+?) gets \+(\d+)\/\+(\d+) as long as you have (\d+) or more life\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) && lifeOf(s) >= Number(m[4]) ? { pow: Number(m[2]), tou: Number(m[3]) } : null);
  // Steel Leaf Champion: "can't be blocked by creatures with power 2 or less"; Graaz: "Juggernauts you control can't be blocked by Walls."
  if ((m = /^(.+?) can't be blocked by creatures with power (\d+) or less\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) ? { kws: [`evade power ${m[2]}`] } : null);
  if ((m = /^(.+?) can't be blocked by creatures with greater power\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) ? { kws: ['evade greater power'] } : null);
  if ((m = /^(\w+?)s you control can't be blocked by (\w+?)s\.?$/i.exec(line))) return c => (isA(c, m[1]) ? { kws: [`evade ${singular(m[2])}`] } : null);
  // Challenger Troll: "Each creature you control with power 4 or greater can't be blocked by more than one creature."
  if ((m = /^each creature you control with power (\d+) or greater can't be blocked by more than one creature\.?$/i.exec(line))) return c => (stats(c, factsOf(c, defOf)).pow >= Number(m[1]) ? { kws: ['one blocker'] } : null);
  // Graaz: "Juggernauts you control attack each combat if able." and "Other creatures you control have base power and toughness 5/3 and are Juggernauts …"
  if ((m = /^(\w+?)s you control attack each combat if able\.?$/i.exec(line))) return c => (isA(c, m[1]) ? { kws: [MUST_ATTACK] } : null);
  if ((m = /^other creatures you control have base power and toughness (\d+)\/(\d+) and are (\w+?)s in addition to their other creature types\.?$/i.exec(line))) return c => (self(c) ? null : { basePT: `${m[1]}/${m[2]}`, types: [m[3]] });
  // Seraph of the Sword: "Prevent all combat damage that would be dealt to this creature."
  if ((m = /^prevent all combat damage that would be dealt to (.+?)\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) ? { kws: [NO_COMBAT_DMG] } : null);
  // Shimmer Dragon: "As long as you control four or more artifacts, this creature has hexproof."; Paradise Druid: "… has hexproof as long as it's untapped."
  if ((m = /^as long as (.+?), (.+?) has (\w+)\.?$/i.exec(line)) && isSelf(m[2], src) && condition(null, m[1]) !== null && KEYWORDS.includes(m[3].toLowerCase())) return c => (self(c) && condition(s, m[1], { self: src, defOf, other }) ? { kws: [m[3].toLowerCase()] } : null);
  if ((m = /^(.+?) has (\w+) as long as it's untapped\.?$/i.exec(line)) && isSelf(m[1], src)) return c => (self(c) && !src.tapped ? { kws: [m[2].toLowerCase()] } : null);
  // Mesmerizing Benthid: "This creature has hexproof as long as you control an Illusion."
  if ((m = /^(.+?) has (\w+) as long as (.+?)\.?$/i.exec(line)) && isSelf(m[1], src) && condition(null, m[3]) !== null && KEYWORDS.includes(m[2].toLowerCase())) return c => (self(c) && condition(s, m[3], { self: src, defOf, other }) ? { kws: [m[2].toLowerCase()] } : null);
  // Aboshan's Desire: "Enchanted creature has shroud as long as there are seven or more cards in your graveyard."
  if ((m = /^enchanted creature has (\w+) as long as (.+?)\.?$/i.exec(line)) && condition(null, m[2]) !== null && KEYWORDS.includes(m[1].toLowerCase())) return c => (src.attachedTo && c.iid === src.attachedTo && condition(s, m[2], { self: src, defOf, other }) ? { kws: [m[1].toLowerCase()] } : null);
  // Scorpion Sentinel: "As long as you control seven or more lands, this creature gets +3/+0."
  if ((m = /^as long as (.+?), (.+?) gets \+(\d+)\/\+(\d+)\.?$/i.exec(line)) && isSelf(m[2], src) && condition(null, m[1]) !== null) return c => (self(c) && condition(s, m[1], { self: src, defOf, other }) ? { pow: Number(m[3]), tou: Number(m[4]) } : null);
  // Most Decrepit Old Bird: "This creature gets +1/+1 as long as there are seven or more cards in your graveyard."
  if ((m = /^(.+?) gets \+(\d+)\/\+(\d+) as long as (.+?)\.?$/i.exec(line)) && isSelf(m[1], src) && condition(null, m[4]) !== null) return c => (self(c) && condition(s, m[4], { self: src, defOf, other }) ? { pow: Number(m[2]), tou: Number(m[3]) } : null);
  // Way of the Thief: "Enchanted creature can't be blocked as long as you control a Gate."
  if ((m = /^enchanted creature can't be blocked as long as (.+?)\.?$/i.exec(line)) && condition(null, m[1]) !== null) return c => (src.attachedTo && c.iid === src.attachedTo && condition(s, m[1], { self: src, defOf, other }) ? { kws: ['unblockable'] } : null);
  // Trawler Drake: "This creature gets +1/+1 for each oil counter on it."
  if ((m = /^(.+?) gets \+1\/\+1 for each ([\w-]+) counter on it\.?$/i.exec(line)) && isSelf(m[1], src)) return c => { if (!self(c)) return null; const n = (src.counters || {})[m[2].toLowerCase()] || 0; return n ? { pow: n, tou: n } : null; };
  // Nimble Brigand: "This creature can't be blocked if you've committed a crime this turn."
  if ((m = /^(.+?) can't be blocked if (.+?)\.?$/i.exec(line)) && isSelf(m[1], src) && condition(null, m[2]) !== null) return c => (self(c) && condition(s, m[2], { self: src, defOf, other }) ? { kws: ['unblockable'] } : null);
  // Slippery Scoundrel: "As long as you have the city's blessing, this creature has hexproof and can't be blocked."
  if ((m = /^as long as (.+?), (.+?) has (\w+) and can't be blocked\.?$/i.exec(line)) && isSelf(m[2], src) && condition(null, m[1]) !== null && KEYWORDS.includes(m[3].toLowerCase())) return c => (self(c) && condition(s, m[1], { self: src, defOf, other }) ? { kws: [m[3].toLowerCase(), 'unblockable'] } : null);
  // Cephalid Inkmage: "This creature can't be blocked as long as there are seven or more cards in your graveyard."
  if ((m = /^(.+?) can't be blocked as long as (.+?)\.?$/i.exec(line)) && isSelf(m[1], src) && condition(null, m[2]) !== null) return c => (self(c) && condition(s, m[2], { self: src, defOf, other }) ? { kws: ['unblockable'] } : null);
  // Nightwhorl Hermit: "As long as there are seven or more cards in your graveyard, this creature gets +1/+0 and can't be blocked."
  if ((m = /^as long as (.+?), (.+?) gets \+(\d+)\/\+(\d+) and can't be blocked\.?$/i.exec(line)) && isSelf(m[2], src) && condition(null, m[1]) !== null) return c => (self(c) && condition(s, m[1], { self: src, defOf, other }) ? { pow: Number(m[3]), tou: Number(m[4]), kws: ['unblockable'] } : null);
  // Forsaken Monument: "Whenever you tap a permanent for {C}, add an additional {C}." (game.js's sourceOf)
  if (/^whenever you tap a permanent for \{C\}, add an additional \{C\}\.?$/i.test(line)) { s.extraC++; return () => null; }
  // Leyline Tyrant: "You don't lose unspent red mana as steps and phases end."
  if (/^you don't lose unspent red mana as steps and phases end\.?$/i.test(line)) { s.keepRed = true; return () => null; }
  // Rishkar: 'Each creature you control with a counter on it has "{T}: Add {G}."'
  if ((m = /^each creature you control with a counter on it has "\{T\}: add \{([WUBRGC])\}\."\.?$/i.exec(line))) { s.counterMana = { colors: [m[1].toUpperCase()], amount: 1, sacrifice: false }; return () => null; }
  return null;
}
// Keywords a lord gives: "flying, first strike, …, and protection from black and from red" (Akroma's Memorial).
function grantKws(text) {
  let t = String(text || '').toLowerCase();
  const out = [];
  const pro = /protection from [a-z-]+(?:,? (?:and )?from [a-z-]+)*/.exec(t);
  if (pro) {
    const k = protectionKw(`protection from ${pro[0].replace(/^protection from /, '').replace(/,? (?:and )?from /g, ' and ')}`);
    if (k) out.push(k);
    t = t.replace(pro[0], '');
  }
  // Hexing Squelcher: 'have "Ward—Pay 2 life."' is ward (Opp doesn't target it).
  t = t.replace(/"?ward—pay \d+ life\.?"?/g, 'ward').replace(/\bward \{\d+\}/g, 'ward'); // Radagast, Saruman: "have ward {1}"
  // "toxic 1" (Karumonix) is the keyword toxic.
  return out.concat(kwList(t).map(k => { const n = /^([a-z ]+?) \d+$/.exec(k); return n && NUMBERED.includes(n[1]) ? n[1] : k; }).filter(k => KEYWORDS.includes(k)));
}

// A regeneration shield saves a creature that would be destroyed: it's tapped instead and taken
// out of combat. Opp pays for its own "…: Regenerate this" right then if it can (mana, discards,
// life). theirs: the creature is Opp's. Returns true if it was saved.
function regenerates(game, inst, defOf, theirs) {
  const s = theirs ? game.bot.s : game;
  if (!inst || inst.zone !== 'battlefield' || inst.faceDown) return false;
  // Umbra armor (Bear Umbra; Umbra Mystic gives it to your Auras): the Aura is destroyed instead, and the damage removed.
  const mystic = permanents(s).some(w => oracleLines(w, defOf).some(l => B29.UMBRA_MYSTIC.test(l)));
  const umbra = G.attachmentsOf(s, inst.iid).map(id => s.cards[id]).find(a => G.isAura(a) && (mystic || oracleLines(a, defOf).some(l => /^(?:umbra|totem) armor$/i.test(l))));
  if (umbra) {
    G.move(s, umbra.iid, 'graveyard');
    inst.damageTaken = 0;
    G.log(s, `${inst.name}: ${umbra.name} was destroyed instead (umbra armor).`);
    return true;
  }
  // A shield counter (Titan of Industry): "If it would be dealt damage or destroyed, instead remove a shield counter from it."
  if ((inst.counters || {}).shield > 0) {
    G.counter(s, inst.iid, 'shield', -1);
    inst.damageTaken = 0;
    G.log(s, `${inst.name}: a shield counter came off instead.`);
    return true;
  }
  if (!(inst.regen > 0) && theirs) {
    const ab = activatedAbilities(inst, defOf).find(a => {
      const m = /^regenerate (.+?)\.?$/i.exec(a.effect.trim());
      return m && isSelf(m[1], inst) && !a.sacrifice && !(a.tap && inst.tapped)
        && (!a.mana || affordable(s, a.mana, 0)) && s.zones.hand.length >= (a.discard || 0)
        && (!a.life || game.oppLife > a.life) && (!a.remove || (inst.counters[a.remove.kind] || 0) >= a.remove.n);
    });
    if (ab) {
      if (ab.mana) onOpp(game, () => G.autoPay(s, ab.mana));
      for (let i = 0; i < (ab.discard || 0); i++) G.move(s, worstInHand(s), 'graveyard');
      if (ab.life) game.oppLife -= ab.life;
      if (ab.remove) G.counter(s, inst.iid, ab.remove.kind, -ab.remove.n);
      G.log(s, `Opp activated ${inst.name}: ${ab.text}`);
      inst.regen = 1;
    }
  }
  if (!(inst.regen > 0)) return false;
  inst.regen--;
  if (!inst.regen) delete inst.regen;
  inst.tapped = true;
  G.log(s, `${theirs ? "Opp's " : ''}${inst.name} regenerated (tapped instead of destroyed).`);
  return true;
}

// An instant or sorcery like "Creatures you control get +2/+2 until end of turn", "Goblins you
// control get +1/+0 and gain haste until end of turn" or "Creatures you control gain flying until
// end of turn": pumps each one (and gives the keywords) until G.endOfTurn. Returns true if the spell
// did that. s: the table of whoever cast it. Modal spells ("Choose one —") are left to runModes.
function spellPump(s, inst, defOf) {
  if (!inst || inst.faceDown || !/\b(instant|sorcery)\b/i.test(front(inst.typeLine)) || spellModes(inst, defOf)) return false;
  let done = false;
  for (const line of oracleLines(inst, defOf)) {
    for (const sentence of line.split(/(?<=\.)\s+/)) if (pumpSentence(s, inst, sentence)) done = true;
  }
  return done;
}

// One "… you control get +X/+X and gain …" or "… you control gain … until end of turn" sentence.
function pumpSentence(s, inst, sentence) {
  const p = /^(.+?) you control (?:get ([+-]\d+)\/([+-]\d+)(?: and gain (.+?))?|gain (.+?)) until end of turn\.?$/i.exec(sentence.trim());
  if (!p || /\btarget\b/i.test(p[1])) return false;
  const pow = Number(p[2] || 0);
  const tou = Number(p[3] || 0);
  const gain = p[4] || p[5];
  const kw = gain ? gain.toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/).map(k => k.trim()).filter(k => KEYWORDS.includes(k)) : [];
  if (!pow && !tou && !kw.length) return false;
  // "Other creatures you control get +1/+0" (Guul Draz Overseer): not the card itself.
  const other = /^other /i.test(p[1]);
  const who = permanents(s).filter(c => G.isCreature(c) && isA(c, p[1].replace(/^other /i, '')) && !(other && c === inst));
  who.forEach(c => {
    inst.undoPump = inst.undoPump || {}; // for a counterspell (G.counterLast)
    if (!(c.iid in inst.undoPump)) inst.undoPump[c.iid] = c.pump ? { ...c.pump } : null;
    c.pump = { ...c.pump, pow: (c.pump ? c.pump.pow : 0) + pow, tou: (c.pump ? c.pump.tou : 0) + tou };
    if (kw.length) c.pump.kw = [...new Set([...(c.pump.kw || []), ...kw])];
  });
  const pt = pow || tou ? `get ${p[2]}/${p[3]}${kw.length ? ' and ' : ''}` : '';
  G.log(s, `${inst.name}: ${p[1]} you control ${pt}${kw.length ? `gain ${kw.join(', ')}` : ''} until end of turn${who.length ? ` (${who.length})` : ' (none to pump)'}.`);
  return true;
}

// A modal instant or sorcery: "Choose one. If you control a commander as you cast this spell, you
// may choose both instead." then a "•" line per mode. Returns { modes, pick, commanderPick }: the
// modes, and how many you may choose (commanderPick: with a commander on the battlefield). Or null.
function spellModes(inst, defOf) {
  if (!inst || inst.faceDown || !/\b(instant|sorcery)\b/i.test(front(inst.typeLine))) return null;
  const lines = oracleLines(inst, defOf);
  // Spree (Great Train Heist): "+ {2}{R} — Untap all creatures you control. …" Any number of modes, each for its extra cost (app.js's chooseModes pays them).
  if (lines.some(l => /^spree$/i.test(l))) {
    const ms = lines.map(l => /^\+\s*((?:\{[^}]+\})+)\s*[—-]\s*(.+)$/.exec(l)).filter(Boolean);
    if (ms.length >= 2) return { modes: ms.map(x => fillX(x[2], inst, defOf)), costs: ms.map(x => x[1]), pick: ms.length, commanderPick: ms.length, repeat: false, spree: true };
  }
  const head = lines.map(l => /^choose (one or both|one or more|any number|one|two|three|four|five)\b/i.exec(l)).find(Boolean);
  // A mode's name ("Breathe Flame — ") only names it; X is what you paid (Klauth's Will).
  const modes = lines.filter(l => /^•/.test(l)).map(l => fillX(l.replace(/^•\s*/, '').replace(/^[A-Z][A-Za-z'’ -]{1,40}? — /, ''), inst, defOf));
  if (!head || modes.length < 2) return null;
  const word = head[1].toLowerCase();
  // Unite the Coalition: "Choose five. You may choose the same mode more than once."
  const repeat = lines.some(l => /\byou may choose the same mode more than once\b/i.test(l));
  const pick = /both|more|any/.test(word) ? modes.length : repeat ? toNumber(word) : Math.min(modes.length, toNumber(word));
  const cmd = lines.some(l => /if you control a commander as you cast this spell, you may choose \w+ instead/i.test(l));
  return { modes, pick, commanderPick: cmd ? modes.length : pick, repeat };
}

// Does the chosen modes (indexes into spellModes' list) on table s. Returns the ones it couldn't
// do, which are logged for you to do by hand.
// ctx (as for runEffect) does the other modes ("Exile target creature or planeswalker.", "Return one
// or two target creature … cards from your graveyard to your hand.").
// Escalate (Collective Effort): "Escalate—Tap an untapped creature you control." Pays it for each mode past the first
// (your least valuable creatures, or the mana). Returns a note of what was paid, or null if it can't be paid.
function payEscalate(s, inst, extra, defOf) {
  const line = oracleLines(inst, defOf).map(l => /^escalate\s*[—-]?\s*(.+?)\.?$/i.exec(l)).find(Boolean);
  if (!line || extra <= 0) return '';
  const cost = line[1];
  if (/^tap an untapped creature you control$/i.test(cost)) {
    const list = creatures(s, c => !c.tapped).sort((a, b) => value(stats(a, factsOf(a, defOf))) - value(stats(b, factsOf(b, defOf)))).slice(0, extra);
    if (list.length < extra) return null;
    list.forEach(c => { c.tapped = true; c.tappedFor = null; });
    return `tapped ${list.map(c => c.name).join(', ')} for escalate`;
  }
  if (/^(?:\{[^}]+\})+$/.test(cost)) {
    const all = cost.repeat(extra);
    if (!G.autoPay(JSON.parse(JSON.stringify(s)), all)) return null;
    G.autoPay(s, all);
    return `paid ${all} for escalate`;
  }
  return null;
}
function runModes(s, inst, defOf, chosen, ctx) {
  const info = spellModes(inst, defOf);
  const left = [];
  for (const i of chosen) {
    const text = info && info.modes[i];
    if (!text) continue;
    const done = text.split(/(?<=\.)\s+/).map(sentence => pumpSentence(s, inst, sentence)).some(Boolean);
    if (done) continue;
    if (ctx && canRunAll(text, Object.assign({ self: inst, defOf }, ctx))) left.push(...runEffect(s, text, Object.assign({ self: inst, defOf }, ctx)));
    else left.push(text);
  }
  if (left.length) G.log(s, `${inst.name}: do by hand: ${left.join(' ')}`);
  return left;
}

// "Whenever this attacks (or blocks), other Rats you control get +X/+X until end of turn, where X
// is the number of Rats you control" and "…, it gets +2/+0 until end of turn." The pump lasts
// until G.endOfTurn. Also "…, create two 1/1 white Cat creature tokens with lifelink that are
// tapped and attacking." and Brimaz's "…that's attacking" / "…that's blocking that creature."
// s: the table the creature is on. event: 'attacks' or 'blocks'. Returns the iids of tokens that
// entered attacking (or blocking the same attacker), for the caller to add to the combat.
// Anything else it can do ("another target Assassin you control gains deathtouch until end of turn",
// 'put a +1/+1 counter on this creature. It gains deathtouch and indestructible until end of turn')
// runs with ctx, whose targets are picked without asking (autoTarget) since combat doesn't wait.
// "Whenever this creature attacks a player, if no opponent has more life than that player, …":
// info.player is false when it attacks a planeswalker, info.mostLife false when someone else has more life.
// Namor: "Whenever Namor attacks a player who has more life than you, other creatures you control attacking that player get
// +2/+0 until end of turn." With one opponent: "attacks while an opponent has more life than you, other attacking creatures get …".
const moreLifeAttack = line => String(line).replace(/^(when(?:ever)? .+? attacks) a player who has more life than you, (.+)$/i, '$1 while an opponent has more life than you, $2')
  .replace(/\bother creatures you control attacking that player get\b/i, 'other attacking creatures get');
function combatTrigger(s, inst, event, defOf, ctx, info = {}) {
  const attacking = [];
  if (!inst || inst.faceDown) return attacking;
  for (const raw of oracleLines(inst, defOf)) {
    const line = moreLifeAttack(raw);
    // Scourge of the Throne: "attacks for the first time each turn"; Pugnacious Hammerskull: "attacks while you don't control another Dinosaur".
    const m = /^when(?:ever)? (.+?) (enters(?: the battlefield)? or attacks|attacks or blocks|attacks or becomes the target of a spell|attacks or dies|attacks|blocks)( a player)?(?: a creature)?( for the first time each turn)?(?: while (.+?))?, (.+)$/i.exec(line); // "When this creature blocks" (Wall of Junk)
    if (!m || !isSelf(m[1], inst) || !m[2].toLowerCase().split(' or ').includes(event)) continue;
    if (m[3] && info.player === false) continue;
    if (m[4]) { if (inst.firstAttackTurn === s.turn) continue; inst.firstAttackTurn = s.turn; }
    if (m[5] && condition(s, m[5], { self: inst, defOf, other: ctx && ctx.other }) === false) continue;
    m[4] = m[6];
    let effect = m[4];
    const most = /^if no opponent has more life than that player, (.+)$/i.exec(effect);
    if (most) {
      if (info.mostLife === false) continue;
      effect = most[1];
    }
    m[3] = effect.replace(/^you may (?=draw )/i, ''); // Fallowsage (its "becomes tapped" read as attacking: plainLine)
    if (/ creatures (?:you control )?with flying get |different kinds of counters among permanents you control|^if there are four or more card types among cards in your graveyard/i.test(m[3])) m[3] = settleIfYouDo(m[3], s); // Kangee, Steel-Plume Marshal, Perrie, Demolisher Spawn (runEffect)
    if (counterEach(s, inst, m[3], event)) continue;
    const t = triggerTokens(s, inst, m[3].trim(), event);
    if (t) { attacking.push(...t); continue; }
    const p = /^(.+?) gets? ([+-](?:\d+|x))\/([+-](?:\d+|x)) until end of turn(?:, where x is the number of (.+?) you control)?\.?$/i.exec(m[3].trim());
    if (!p || (/x/i.test(p[2] + p[3]) && !p[4])) {
      if (ctx && canRunAll(m[3], Object.assign({ self: inst }, ctx))) {
        const c2 = Object.assign({ self: inst }, ctx);
        const go = () => runEffect(s, m[3], c2);
        const left = ctx.run ? ctx.run(go) : go();
        attacking.push(...(c2.joined || [])); // Minion of the Mighty's Dragon joins the attack
        G.log(s, `${inst.name} ${event === 'blocks' ? 'blocks' : 'attacks'}: ${m[3]}${left.length ? ` Do by hand: ${left.join('; ')}.` : ''}`);
      }
      continue;
    }
    const x = p[4] ? permanents(s).filter(c => isA(c, p[4])).length : 0;
    const amount = v => (/x/i.test(v) ? (v[0] === '-' ? -x : x) : Number(v));
    let who;
    if (isSelf(p[1], inst)) who = [inst];
    else {
      const g = /^(other )?(.+?) you control$/i.exec(p[1]);
      if (!g) continue;
      who = permanents(s).filter(c => G.isCreature(c) && isA(c, g[2]) && !(g[1] && c === inst));
    }
    who.forEach(c => { c.pump = { ...c.pump, pow: (c.pump ? c.pump.pow : 0) + amount(p[2]), tou: (c.pump ? c.pump.tou : 0) + amount(p[3]) }; });
    G.log(s, `${inst.name} ${event === 'blocks' ? 'blocks' : 'attacks'}: ${p[1]} get${who.length === 1 && who[0] === inst ? 's' : ''} ${p[2]}/${p[3]}${p[4] ? ` (X = ${x})` : ''} until end of turn${who.length ? '' : ' (none to pump)'}.`);
  }
  return attacking;
}

// Your auras on Opp's creatures (aura.enchanting = { pid: 'bot', iid, name, bonus }): the aura
// stays on your side, and Opp's creature gets its bonus (Arrest: can't attack or block) under the
// key 'you:<aura iid>'. Once that creature is gone the aura goes to your graveyard.
// Run after anything that changes either battlefield.
function syncAuras(game, again = 1) {
  const s = game.bot && game.bot.s;
  const ids0 = (game.nextId || 0) + ((s && s.nextId) || 0); // gainControl gives the moved card a new id: something changed sides
  if (s) {
    for (const c of Object.values(s.cards)) {
      if (!c.boosts) continue;
      Object.keys(c.boosts).filter(k => k.startsWith('you:')).forEach(k => delete c.boosts[k]);
      if (!Object.keys(c.boosts).length) delete c.boosts;
    }
    for (const c of Object.values(s.cards)) if (c.goad && c.goad.aura) delete c.goad; // set again below while the aura stays
    // A creature that changed sides (Eriette, gainControl) doesn't keep a bonus from across the table: 'you:' only on Opp's cards, 'opp:' only on yours.
    for (const [t, k] of [[game, 'you:'], [s, 'opp:']]) {
      for (const c of Object.values(t.cards)) {
        if (!c.boosts) continue;
        Object.keys(c.boosts).filter(x => x.startsWith(k)).forEach(x => delete c.boosts[x]);
        if (!Object.keys(c.boosts).length) delete c.boosts;
      }
    }
    // Opp's Contract (Scriv) on your creature: gone with the token.
    for (const c of Object.values(game.cards)) {
      if (!c.boosts) continue;
      Object.keys(c.boosts).filter(k => k.startsWith('opp:') && !(s.cards[k.slice(4)] && s.cards[k.slice(4)].zone === 'battlefield' && c.zone === 'battlefield')).forEach(k => delete c.boosts[k]);
      if (!Object.keys(c.boosts).length) delete c.boosts;
    }
  }
  for (const iid of [...game.zones.battlefield]) {
    const a = game.cards[iid];
    if (!a.enchanting || a.enchanting.pid !== 'bot') continue;
    const host = s && s.cards[a.enchanting.iid];
    if (!host || host.zone !== 'battlefield') {
      const was = a.enchanting.name;
      G.move(game, iid, 'graveyard');
      G.log(game, `${a.name} went to your graveyard: Opp's ${was} left the battlefield.`);
      continue;
    }
    // Its lines run as Opp's creature's own, so "you" in them is the aura's controller (Parasitic Impetus: "… and you gain 2 life").
    let b = a.enchanting.bonus || {};
    // Fealty to the Realm: the monarch controls it (yours while you are, attacking each combat); on Opp's side it can't attack you.
    if (b.monarchControls && monarchOf(game) === 'you') {
      const mine = gainControl(s, host.iid, game, lastDefOf);
      delete a.enchanting;
      if (mine) { G.attach(game, iid, mine.iid, { ...b, kw: [...(b.kw || []), MUST_ATTACK] }); G.log(game, `${a.name}: you're the monarch, so you control ${mine.name}.`); }
      continue;
    }
    // Eriette, the Beguiler (yours): the first time this Aura is seen on Opp's permanent.
    if (!a.enchanting.seen) {
      a.enchanting.seen = true;
      if (eriettesTake(game, s, game, a, host, lastDefOf)) continue;
    }
    if (b.fealty) b = { ...b, cantAttack: true };
    // Martial Impetus: "… each other creature that's attacking one of your opponents …" (Opp's attacks you, so none are)
    const lines = (b.lines || []).filter(l => !/attacking one of your opponents/i.test(l)).map(l => l.replace(/\byou gain (\w+) life\b/i, "the aura's controller gains $1 life"));
    host.boosts = { ...host.boosts, ['you:' + iid]: b.lines ? { ...b, lines } : b };
    // Ghoulish Impetus, Martial Impetus: "… and is goaded." (for as long as it's enchanted)
    if (a.enchanting.bonus && a.enchanting.bonus.goad && !host.goad) host.goad = { by: 'you', forever: true, aura: iid };
  }
  // Opp's Auras on your creatures (aura.enchanting = { pid: 'you', … }, castOppAura): your creature gets the bonus under 'opp:<aura iid>'
  // (lines that speak for the Aura's controller, like Coercive Impetus's "you draw a card", aren't kept); Opp's Eriette takes it.
  for (const iid of s ? [...s.zones.battlefield] : []) {
    const a = s.cards[iid];
    if (!a || !a.enchanting || a.enchanting.pid !== 'you') continue;
    if (a.enchanting.table && a.enchanting.table !== tableId(game)) continue; // on another table's creature (see tableId)
    const host = game.cards[a.enchanting.iid];
    if (!host || host.zone !== 'battlefield') {
      const was = a.enchanting.name;
      delete a.enchanting;
      G.move(s, iid, 'graveyard');
      G.log(s, `Opp's ${a.name} went to its graveyard: your ${was} left the battlefield.`);
      continue;
    }
    if (!a.enchanting.seen) {
      a.enchanting.seen = true;
      if (eriettesTake(game, game, s, a, host, lastDefOf)) continue;
    }
    const b = a.enchanting.bonus || {};
    const { goad, monarchControls, lines, ...rest } = b;
    const kept = (lines || []).filter(l => !/\byou\b|\bcontroller\b/i.test(l));
    const shown = { ...rest, label: `Opp's ${a.name}` }; // the tag on your card
    host.boosts = { ...host.boosts, ['opp:' + iid]: kept.length ? { ...shown, lines: kept } : shown };
  }
  if (s) { eriettesReturn(game, game, s, lastDefOf); eriettesReturn(game, s, game, lastDefOf); }
  // Fealty to the Realm on a creature you took: back to Opp once Opp is the monarch (the aura stays on it).
  for (const iid of s ? [...game.zones.battlefield] : []) {
    const a = game.cards[iid];
    const host = a && a.attachedTo && game.cards[a.attachedTo];
    if (!host || monarchOf(game) !== 'opp' || !/^the monarch controls enchanted creature\.?$/im.test(oracleText(a, lastDefOf))) continue;
    const b = attachBonus(oracleText(a, lastDefOf));
    G.detach(game, iid, true);
    const theirs = gainControl(game, host.iid, s, lastDefOf);
    if (theirs) { a.enchanting = { pid: 'bot', iid: theirs.iid, name: theirs.name, bonus: b }; G.log(game, `${a.name}: Opp is the monarch, so it controls ${theirs.name}.`); }
  }
  if (again > 0 && (game.nextId || 0) + ((s && s.nextId) || 0) !== ids0) syncAuras(game, again - 1);
}

// "Put a +1/+1 counter on each other creature you control. Those creatures gain trample until end
// of turn." (Spider-Man, Miles Morales), or just the counters. s: the table inst is on. Sentences
// after the counters that it can't do are logged for you to do by hand. Returns true if it did the counters.
function counterEach(s, inst, text, event) {
  const [first, ...rest] = String(text).trim().split(/(?<=\.)\s+/);
  const m = new RegExp(`^put ${COUNT} ([\\w+/-]+) counters? on each (other )?(.+?) you control\\.?$`, 'i').exec(first);
  if (!m || !toNumber(m[1])) return false;
  const plain = /^creatures?$/i.test(m[4]); // face-down cards are creatures too
  const who = s.zones.battlefield.map(iid => s.cards[iid])
    .filter(c => c && (c.faceDown ? plain : G.isCreature(c) && isA(c, m[4])) && !(m[3] && c === inst));
  const kind = m[2].toLowerCase();
  who.forEach(c => G.counter(s, c.iid, kind, toNumber(m[1]), { effect: true }));
  const left = [];
  let kw = [];
  for (const sentence of rest) {
    const g = /^(?:those creatures|they|each of them) gain (.+?) until end of turn\.?$/i.exec(sentence);
    const got = g ? g[1].toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/).map(k => k.trim()).filter(k => KEYWORDS.includes(k)) : [];
    if (!got.length) { left.push(sentence); continue; }
    kw = [...new Set([...kw, ...got])];
    who.forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...got])] }; });
  }
  const verb = event === 'attacks' ? 'attacks' : event === 'blocks' ? 'blocks' : 'entered';
  G.log(s, `${inst.name} ${verb}: ${who.length ? `${who.length} creature${who.length === 1 ? '' : 's'} got` : 'no creatures to get'} ${m[1]} ${kind} counter${toNumber(m[1]) === 1 ? '' : 's'}${kw.length && who.length ? ` and ${kw.join(', ')} until end of turn` : ''}.${left.length ? ` Do by hand: ${left.join(' ')}` : ''}`);
  return true;
}

// "When(ever) this enters (or attacks), put a +1/+1 counter on each other creature you control…"
// on either table. Other enter effects (life, drawing) are done by game.js.
const ARWEN = /^each other creature you control enters with a number of additional ([\w+/-]+) counters on it equal to (.+?)'s toughness\.?$/i;
const GIADA = /^each other (\w+) you control enters with an additional ([\w+/-]+) counter on it for each (\w+) you already control\.?$/i;
const DEARLY = /^as long as this creature is in your graveyard, each (\w+) creature you control enters with an additional ([\w+/-]+) counter on it\.?$/i;
const ENTER_EQUAL = /^(.+?) enters with a number of ([\w+/-]+) counters on it equal to the number of (land cards in all graveyards)\.?$/i;
const CONVERGE_ENTER = /^(.+?) enters with an? ([\w+/-]+) counter on it for each color of mana spent to cast it\.?$/i;
const PACKLEADER = /^(.+?) enters with an? ([\w+/-]+) counter on it if you control an? (\w+) with mana value (\d+) or greater\.?$/i;
const DIED_COUNTERS = /^(.+?) enters with a number of ([\w+/-]+) counters on it equal to the number of creatures that died this turn\.?$/i; // Bone Devourer
const REALM = /^(.+?) enters with x ([\w+/-]+) counters on it, where x is the total number of cards in all players' hands\.?$/i;
// The 6–15-cards-left precons' "as it enters" lines (NEAR), for inst entering on table s.
function nearEnters(s, inst, defOf, other) {
  const lines = oracleLines(inst, defOf);
  const has = re => lines.map(l => re.exec(l)).find(Boolean);
  let m;
  // Mox Diamond: a land card from your hand is discarded, or it goes to the graveyard
  if (has(NEAR.MOX_DIAMOND)) { const l = s.zones.hand.map(iid => s.cards[iid]).find(G.isLand); if (l) { G.move(s, l.iid, 'graveyard'); G.log(s, `${inst.name}: discarded ${l.name}.`); } else { G.move(s, inst.iid, 'graveyard'); G.log(s, `${inst.name}: no land to discard, so it went to the graveyard.`); return; } }
  // Lake of the Dead, Lotus Vale & co: "If this land would enter, sacrifice a Swamp instead. … If you don't, put it into its owner's graveyard."
  if ((m = has(NEAR.SAC_INSTEAD)) && G.isLand(inst)) {
    const n = /two/i.test(m[1]) ? 2 : 1;
    const untapped = /untapped/i.test(m[1]);
    const pay = permanents(s).filter(c => c !== inst && G.isLand(c) && isA(c, m[2]) && (!untapped || !c.tapped)).sort((a, b) => (b.tapped - a.tapped) || (isA(b, 'basic') - isA(a, 'basic'))).slice(0, n);
    if (pay.length < n) { G.move(s, inst.iid, 'graveyard'); G.log(s, `${inst.name}: nothing to sacrifice, so it went to the graveyard.`); return; }
    pay.forEach(c => G.move(s, c.iid, 'graveyard'));
    G.log(s, `${inst.name}: sacrificed ${andList(pay.map(c => c.name))}.`);
  }
  // Sword of the Meek: back from your graveyard onto a 1/1 that entered
  if (G.isCreature(inst) && !inst.faceDown) { const st0 = stats(inst, factsOf(inst, defOf)); if (st0.pow === 1 && st0.tou === 1) { const sw = s.zones.graveyard.map(iid => s.cards[iid]).find(c => oracleLines(c, defOf).some(l => NEAR.SWORD_MEEK.test(l))); if (sw) { G.move(s, sw.iid, 'battlefield', { put: true }); G.attach(s, sw.iid, inst.iid, attachBonus(oracleText(sw, defOf))); } } }
  // Grifter's Blade: enters attached to your best creature
  if (has(NEAR.GRIFTER)) { const c = creatures(s, x => x !== inst).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.attach(s, inst.iid, c.iid, attachBonus(oracleText(inst, defOf))); }
  // Ulamog's Despoiler: two of the opponent's exiled cards to their graveyard for four +1/+1 counters
  if (has(NEAR.DESPOILER) && other && other.zones) { const ids = other.zones.exile.filter(iid => !other.cards[iid].exiledWith && !other.cards[iid].faceDown).slice(0, 2); if (ids.length === 2) { ids.forEach(iid => G.move(other, iid, 'graveyard')); G.counter(s, inst.iid, '+1/+1', 4, { effect: true }); } }
  // Ulamog, the Defiler: +1/+1 counters equal to the greatest mana value in exile
  if (has(NEAR.DEFILER_COUNTERS)) { const n = Math.max(0, ...[s, other].filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => cmcOfInst(t.cards[iid], defOf)))); if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true }); }
  // Dermotaxi: the best creature card in a graveyard is exiled (imprinted)
  if (has(NEAR.DERMOTAXI_IMPRINT)) {
    const pick = [s, other].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => G.isCreature(x.c)).sort((a, b) => worthOf(b.c, defOf) - worthOf(a.c, defOf))[0];
    if (pick) { G.move(pick.t, pick.c.iid, 'exile'); inst.imprintId = pick.c.id; G.log(s, `${inst.name} exiled ${pick.c.name}.`); }
  }
  // Epochrasite: "This creature enters with three +1/+1 counters on it if you didn't cast it from your hand."
  if ((m = has(NEAR.UNCAST_COUNTERS)) && !(inst.wasCast && inst.castFrom === 'hand')) G.counter(s, inst.iid, '+1/+1', toNumber(m[1]) || 0, { effect: true });
  // Inferno Project: "… X +1/+1 counters on it, where X is the total mana value of instant and sorcery cards in your graveyard."
  if (has(NEAR.SPELLS_MV)) {
    const n = s.zones.graveyard.map(iid => s.cards[iid]).filter(c => /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))).reduce((k, c) => k + cmcOfInst(c, defOf), 0);
    if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true });
  }
  // Thief of Blood: every counter on every permanent comes off, and it enters with that many +1/+1 counters
  if (has(NEAR.THIEF)) {
    let n = 0;
    for (const t of [s, other].filter(x => x && x.zones)) {
      for (const c of permanents(t).filter(c => c !== inst)) {
        n += Object.values(c.counters || {}).reduce((k, v) => k + Math.max(0, v), 0);
        c.counters = {};
      }
    }
    if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true });
    G.log(s, `${inst.name}: removed ${n} counter${n === 1 ? '' : 's'} from all permanents.`);
  }
  // Living Lore: "As this creature enters, exile an instant or sorcery card from your graveyard." (the costliest; its power and toughness: staticExtra)
  if (has(NEAR.LORE_EXILE)) {
    const c = s.zones.graveyard.map(iid => s.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (c) { G.move(s, c.iid, 'exile'); c.exiledWith = inst.iid; G.log(s, `${inst.name}: exiled ${c.name} from the graveyard.`); }
  }
  // Bloodspore Thrinax: "Each other creature you control enters with an additional X +1/+1 counters on it, where X is the number of +1/+1 counters on this creature."
  if (G.isCreature(inst)) {
    for (const w of permanents(s).filter(c => c !== inst && oracleLines(c, defOf).some(l => NEAR.THRINAX.test(l)))) {
      const n = (w.counters || {})['+1/+1'] || 0;
      if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true });
    }
  }
  // Brainstealer Dragon: a nonland permanent an opponent owns entered under your control: they lose its mana value
  if (inst.owner && !G.isLand(inst) && other && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.UNOWNED_ENTERS.test(l)))) {
    const game = lastTables.find(t => t && t.bot);
    const k = cmcOfInst(inst, defOf);
    if (game && k) { addLife(game, s === game ? 'opp' : 'you', -k); G.log(s, `Brainstealer Dragon: ${inst.name}'s owner lost ${k} life.`); }
  }
  // The Mimeoplasm: a copy of the best creature card in a graveyard, with counters for the strongest other
  if (has(NEAR.MIMEOPLASM)) {
    const pool = [s, other].filter(x => x && x.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => G.isCreature(x.c));
    const copy = pool.sort((a, b) => worthOf(b.c, defOf) - worthOf(a.c, defOf))[0];
    const extra = copy && pool.filter(x => x !== copy).sort((a, b) => num(factsOf(b.c, defOf).power) - num(factsOf(a.c, defOf).power))[0];
    if (copy && extra) {
      const n = Math.max(0, num(factsOf(extra.c, defOf).power));
      G.move(copy.t, copy.c.iid, 'exile');
      G.move(extra.t, extra.c.iid, 'exile');
      inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null };
      inst.id = copy.c.id;
      inst.name = copy.c.name;
      inst.typeLine = front(copy.c.typeLine);
      if (inst.bot) inst.bot = facts(defOf(copy.c.id) || { typeLine: inst.typeLine });
      if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true });
      G.log(s, `The Mimeoplasm entered as ${copy.c.name} with ${n} more +1/+1 counters.`);
    }
  }
  // Displaced Dinosaurs: a historic permanent of yours enters as a 7/7 Dinosaur creature too
  if (isHistoric(inst)) { const dd = permanents(s).filter(w => w !== inst).flatMap(w => oracleLines(w, defOf).map(l => NEAR.DINOSAURS.exec(l))).find(Boolean); if (dd) inst.becomes = { pt: `${dd[1]}/${dd[2]}`, types: [dd[3].toLowerCase()], kw: [], forever: true }; }
  // Arlinn, the Pack's Hope's +1: until your next turn, your creatures enter with an extra +1/+1 counter
  if (G.isCreature(inst) && s.arlinnTurn != null && s.arlinnTurn === s.turn - (s.offTurn ? 0 : 0)) G.counter(s, inst.iid, '+1/+1', 1, { effect: true });
  // Unleash (its own, or Tesak's for Dogs): it enters with a +1/+1 counter (always taken)
  if (G.isCreature(inst) && (lines.some(l => /^unleash$/i.test(l)) || permanents(s).some(w => w !== inst && oracleLines(w, defOf).some(l => { const u = NEAR.UNLEASH_ALL.exec(l); return !!u && isA(inst, u[1]); })))) G.counter(s, inst.iid, '+1/+1', 1, { effect: true });
  // Custodi Soulbinders: X +1/+1 counters, X the other creatures on the battlefield
  if (has(NEAR.SOULBINDERS)) { const n = [s, other].filter(x => x && x.zones).reduce((k, t) => k + creatures(t, c => c !== inst).length, 0); if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true }); }
  // Bloodthirst N (its own, or Bloodlord of Vaasgoth's on a Vampire spell): +1/+1 counters if an opponent was dealt damage this turn
  const bt = has(NEAR.BLOODTHIRST);
  const btN = (bt ? Number(bt[1]) : 0) + (inst.bloodthirst || 0);
  if (btN && other && (other.lostLife || 0) > 0) G.counter(s, inst.iid, '+1/+1', btN, { effect: true });
  delete inst.bloodthirst;
  // Masterwork of Ingenuity: a copy of the costliest Equipment on the battlefield
  if (has(NEAR.MASTERWORK)) {
    const pick = [s, other].filter(x => x && x.zones).flatMap(t => permanents(t)).filter(c => c !== inst && isA(c, 'equipment') && !c.token).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (pick) {
      inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null };
      inst.id = pick.id;
      inst.name = pick.name;
      inst.typeLine = front(pick.typeLine);
      if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine });
      G.log(s, `${inst.original.name} entered as a copy of ${pick.name}.`);
    }
  }
  // Auton Soldier, Flesh Duplicate: a copy of the best creature on the battlefield (Auton: nonlegendary artifact with myriad; Flesh: vanishing 3)
  const copyLine = lines.find(l => /^you may have this creature enter as a copy of any creature on the battlefield, except (?:it isn't legendary, is an artifact in addition to its other types, and has myriad|it has vanishing 3 if that creature doesn't have vanishing|it has "at the beginning of your upkeep, if this creature isn't a token, create a token that's a copy of this creature\.")\.?$/i.test(l));
  if (copyLine) {
    const pick = [s, other].filter(x => x && x.zones).flatMap(t => creatures(t)).filter(c => c !== inst).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (pick) {
      inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null };
      inst.id = pick.id; inst.name = pick.name;
      inst.typeLine = /myriad/i.test(copyLine) ? `Artifact ${front(pick.typeLine).replace(/\blegendary\s+/i, '')}` : front(pick.typeLine);
      if (/myriad/i.test(copyLine)) inst.extraKw = [...(inst.extraKw || []), 'myriad'];
      else if (/upkeep/i.test(copyLine)) inst.keepLines = ["At the beginning of your upkeep, if this creature isn't a token, create a token that's a copy of this creature."]; // Progenitor Mimic
      else if (!oracleLines(pick, defOf).some(l => /^vanishing\b/i.test(l))) { inst.keepLines = ['Vanishing 3']; inst.counters = { ...(inst.counters || {}), time: 3 }; }
      if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine });
    }
  }
  // Mocking Doppelganger: a copy of the opponent's best creature; the others with its name are goaded
  if (has(NEAR.MOCKING) && other && other.zones) {
    const pick = creatures(other).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (pick) {
      inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null };
      inst.id = pick.id; inst.name = pick.name; inst.typeLine = front(pick.typeLine);
      if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine });
      creatures(other, c => c.name === pick.name).forEach(c => { goad(s, c); if (c.goad) c.goad.forever = true; });
    }
  }
  // The Master, Formed Anew: a copy of a creature card in exile with a takeover counter
  if (has(NEAR.TAKEOVER)) {
    const pick = s.zones.exile.map(iid => s.cards[iid]).find(c => G.isCreature(c) && ((c.counters || {}).takeover || 0) > 0);
    if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = front(pick.typeLine); if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); }
  }
  // Crack in Time: "When this enchantment enters and at the beginning of your first main phase, …" (the main phase: nearPhase)
  const ck = has(NEAR.ENTER_MAIN);
  if (ck) { const game = lastTables.find(t => t && t.bot); if (game) fireOn(game, s, inst, 'entered', ck[1], s === game ? { other: game.bot.s, defOf, hitOpps: k => { game.oppLife -= k; }, target: (eff, part, from) => { autoTarget(game, game, from || inst, eff, defOf); } } : null, defOf); }
  if (has(/^as this creature enters, each player chooses war or peace\.?$/i)) { s.strife = 'war'; if (other) other.strife = 'peace'; } // Archangel of Strife: you war, Opp peace
  if (G.isCreature(inst) && !colorsOfInst(inst, defOf).length && permanents(s).some(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.CURATOR.test(l)))) G.counter(s, inst.iid, '+1/+1', 2, { effect: true }); // Curator Beastie
  if (has(NEAR.EXP_LAB)) { const c = manifestDread(s); if (c) { G.counter(s, c.iid, '+1/+1', 2, { effect: true }); G.counter(s, c.iid, 'trample', 1); } } // Experimental Lab
  if (has(/^you may have this creature enter as a copy of any nonland permanent on the battlefield\.?$/i)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => permanents(t)).filter(c => c !== inst && !G.isLand(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = front(pick.typeLine); if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); } } // Clever Impersonator
  // Phantasmal Image: a copy of the best creature (an Illusion too)
  if (has(NEAR.PHANTASMAL)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(c => c !== inst).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = `${front(pick.typeLine)} Illusion`; if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); } }
  // Moritte of the Frost: a copy of your best other permanent, two more +1/+1 counters if a creature
  if (has(NEAR.MORITTE)) { const pick = permanents(s).filter(c => c !== inst && !G.isLand(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = `Legendary Snow ${front(pick.typeLine).replace(/\blegendary\s+/i, '')}`; if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); if (G.isCreature(pick)) G.counter(s, inst.iid, '+1/+1', 2, { effect: true }); } }
  // Academy Elite: counters for the instants and sorceries in all graveyards
  if (has(NEAR.ACADEMY_ELITE)) { const n = [s, other].filter(t => t && t.zones).reduce((k, t) => k + t.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(t.cards[iid].typeLine || ''))).length, 0); if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true }); }
  // Body Double: a copy of the best creature card in a graveyard
  if (has(NEAR.BODY_DOUBLE)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => t.cards[iid])).filter(c => G.isCreature(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = front(pick.typeLine); if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); } }
  if (has(NEAR.DENRY_ENTERS)) G.counter(s, inst.iid, '+1/+1', 1, { effect: true }); // Denry Klin
  if (has(NEAR.TOOLKIT_ENTERS)) ['+1/+1', 'flying', 'deathtouch', 'shield'].forEach(k => G.counter(s, inst.iid, k, 1)); // Agent's Toolkit
  if (has(NEAR.RENDMAW)) rendmawBirds(s, inst, defOf); // Rendmaw
  // Hedonist's Trove: the opponent's graveyard (and what it just exiled) is yours to play
  if (has(NEAR.TROVE_SPELLS) && other && other.zones) { [...other.zones.graveyard, ...other.zones.exile.filter(iid => { const c = other.cards[iid]; return !c.faceDown && !c.suspended && !c.playable && !c.exiledWith && !c.foretold; })].forEach(iid => { const c = takeCard(other, iid, s, 'exile', { quiet: true, defOf }); c.playable = { forever: true }; }); }
  // Share the Spoils: each player's top card exiled (yours playable)
  if (has(NEAR.SHARE_SPOILS)) runEffect(s, "exile each player's top card for the spoils", { self: inst, defOf, other });
  // Gigantoplasm: a copy of the best other creature, with "{X}: … X/X"
  if (has(NEAR.GIGANTOPLASM)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(c => c !== inst).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = front(pick.typeLine); if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); inst.keepLines = ['{X}: This creature has base power and toughness X/X.']; } }
  // Seal of the Guildpact: your two most common colors
  if (has(NEAR.SEAL_CHOOSE)) { const cards = [...s.zones.library, ...s.zones.hand].map(iid => s.cards[iid]); inst.sealColors = WUBRG.map(k => ({ k, n: cards.filter(c => colorsOfInst(c, defOf).includes(k)).length })).sort((a, b) => b.n - a.n).slice(0, 2).map(x => x.k); }
  // Estrid's Invocation: a copy of your best other enchantment
  if (has(NEAR.INVOCATION)) { const pick = permanents(s).filter(c => c !== inst && isA(c, 'enchantment') && !G.isAura(c) && !c.token).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = front(pick.typeLine); } }
  // Thought Sponge: counters for the most cards the opponent drew this turn
  if (has(NEAR.SPONGE_ENTERS) && other && other.drawnThisTurn) G.counter(s, inst.iid, '+1/+1', other.drawnThisTurn, { effect: true });
  // Vesuvan Shapeshifter: a copy of the best other creature
  if (has(NEAR.VESUVAN)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(c => c !== inst).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = front(pick.typeLine); if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); } }
  const copyOnto = pick => { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.typeLine = front(pick.typeLine); if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); };
  if (has(NEAR.MOCKINGBIRD)) { const cap = (inst.xValue || 0) + 1; const pick = [s, other].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(c => c !== inst && cmcOfInst(c, defOf) <= cap).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { copyOnto(pick); inst.extraKw = [...new Set([...(inst.extraKw || []), 'flying'])]; inst.extraTypes = [...new Set([...(inst.extraTypes || []), 'bird'])]; } } // Mockingbird
  if (has(NEAR.COPY_ENCHANTMENT)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => permanents(t)).filter(c => c !== inst && isA(c, 'enchantment') && !G.isAura(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (pick) { copyOnto(pick); inst.name = pick.name; } } // Copy Enchantment
  if (inst.attacking && inst.enteredFrom === 'hand' && has(NEAR.SHADOW_NINJA)) { const pick = creatures(s, c => c !== inst && c.attacking).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; const tok = pick && G.copyAsToken(s, pick.iid); if (tok) Object.assign(tok, { tapped: true, tappedFor: null, attacking: true, attackedNow: true }); } // Thousand-Faced Shadow
  const ca = has(NEAR.COPY_ANY);
  if (ca) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(c => c !== inst).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { copyOnto(pick); if (ca[1]) inst.extraTypes = [...new Set([...(inst.extraTypes || []), ca[1].toLowerCase()])]; } } // Mirrorhall Mimic, Naga Fleshcrafter
  if (isA(inst, 'artifact')) s.artifactEnteredTurn = s.turn; // Fugitive Droid
  if (G.isCreature(inst) && ['cleric', 'rogue', 'warrior', 'wizard'].some(k => isA(inst, k))) { if (!s.partyEntered || s.partyEntered.turn !== s.turn) s.partyEntered = { turn: s.turn, iids: [] }; s.partyEntered.iids.push(inst.iid); } // Nimble Trapfinder
  if (has(NEAR.CONFISCATE) && other && other.zones) { const kind = has(NEAR.CONFISCATE)[1].toLowerCase(); const e = permanents(other).filter(c => (kind === 'permanent' ? !G.isLand(c) : isA(c, kind)) && !c.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (e) { const got = gainControl(other, e.iid, s, defOf); if (got) got.heresyBy = inst.iid; } } // Confiscate
  if (has(NEAR.STEAL_ENCHANTMENT) && other && other.zones) { const e = permanents(other).filter(c => isA(c, 'enchantment') && !G.isAura(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (e) { const got = gainControl(other, e.iid, s, defOf); if (got) got.heresyBy = inst.iid; } } // Steal Enchantment
  if (other && other.zones && (G.isCreature(inst) || G.isLand(inst) || isA(inst, 'artifact')) && permanents(other).some(w => oracleLines(w, defOf).some(l => NEAR.FROZEN_AETHER.test(l)))) inst.tapped = true; // Frozen Aether
  if (s.offTurn && has(NEAR.TAPPED_UNLESS_TURN)) inst.tapped = true; // Horned Loch-Whale
  if (s.offTurn && has(NEAR.EDDY_TAPPED)) inst.tapped = true; // Eddymurk Crab
  if (has(NEAR.MYOJIN_ENTERS) && inst.wasCast && inst.castFrom === 'hand') G.counter(s, inst.iid, 'divinity', 1, { effect: true }); // Myojins
  if (has(NEAR.NAMED_PREPARED)) inst.prepared = true; // Jadzi
  if (has(NEAR.ROOST)) runEffect(s, 'create a 1/1 blue Bird creature token with flying', { self: inst, defOf }); // Ominous Roost
  if (G.isCreature(inst) && isA(inst, 'detective')) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.PROJEKTOR_LOOT.test(l))).forEach(() => { G.drawCards(s, 1, !s.bot); const wh = worstInHand(s); if (wh) G.move(s, wh, 'graveyard'); }); // Projektor Inspector
  if (has(NEAR.THRESHOLD_ENTERS) && s.zones.graveyard.length >= 7) { G.drawCards(s, 3, !s.bot); for (let i = 0; i < 2; i++) { const wh = worstInHand(s); if (wh) G.move(s, wh, 'graveyard'); } } // Cephalid Sage
  if (has(NEAR.KICKED_COUNTER) && inst.kicked) G.counter(s, inst.iid, '+1/+1', 1, { effect: true }); // Arctic Merfolk
  { const cp = oracleLines(inst, defOf).map(l => NEAR.CHOOSE_PT.exec(l)).find(Boolean); if (cp) inst.becomes = { pt: `${cp[1]}/${cp[2]}`, types: [], kw: [], forever: true }; } // Aquamorph Entity, Primal Plasma (the first choice)
  { const kf = oracleLines(inst, defOf).map(l => NEAR.KICKED_COUNTERS_FLYING.exec(l)).find(Boolean); if (kf && inst.kicked) { G.counter(s, inst.iid, '+1/+1', toNumber(kf[1]) || 2, { effect: true }); inst.extraKw = [...new Set([...(inst.extraKw || []), 'flying'])]; } } // Faerie Squadron
  if (inst.kicked && has(NEAR.DRALNU_ENTERS)) { inst.extraKw = [...new Set([...(inst.extraKw || []), 'flying'])]; const d = s.lastDiscard; const x = d && G.isCreature(d) ? cmcOfInst(d, defOf) : 0; if (x) G.counter(s, inst.iid, '+1/+1', x, { effect: true }); } // Dralnu's Pet
  if (G.isCreature(inst)) [s, other].filter(t => t && t.zones).forEach(t => creatures(t, c => c !== inst && oracleLines(c, defOf).some(l => NEAR.TIMID.test(l))).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'hand'))); // Timid Drake
  if (inst.kicked && has(NEAR.CETAVOLVER_R)) { G.counter(s, inst.iid, '+1/+1', 2, { effect: true }); inst.extraKw = [...new Set([...(inst.extraKw || []), 'first strike'])]; } // Cetavolver
  if (inst.kicked && (inst.kickCount || 1) >= 2 && has(NEAR.CETAVOLVER_G)) { G.counter(s, inst.iid, '+1/+1', 1, { effect: true }); inst.extraKw = [...new Set([...(inst.extraKw || []), 'trample'])]; }
  if (has(NEAR.ADAMANT_COUNTER) && permanents(s).filter(c => isA(c, 'island')).length >= 3) G.counter(s, inst.iid, '+1/+1', 1, { effect: true }); // Vantress Paladin (three Islands)
  if (has(NEAR.KRANG_EXILE)) krangExile(s, inst, other);
  if (s.beckTurn === s.turn && G.isCreature(inst)) G.drawCards(s, 1, !s.bot); // Beck
  if (has(NEAR.FLARING_CINDER)) cinderLoot(s);
  if (has(NEAR.ARSENAL_THRESHER)) { const n = s.zones.hand.filter(iid => isA(s.cards[iid], 'artifact')).length; if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true }); } // Arsenal Thresher
  if (has(NEAR.DRACOPLASM)) { const fod = creatures(s, c => c !== inst && c.token); const t = fod.reduce((k, c) => k + Math.max(0, stats(c, c.bot || defOf(c.id)).tou), 0); fod.forEach(c => G.move(s, c.iid, 'graveyard')); if (t) G.counter(s, inst.iid, '+1/+1', t, { effect: true }); } // Dracoplasm (your tokens, as counters)
  if (has(NEAR.EFFORTLESS) && s.spellTurn === s.turn && (s.castThisTurn || []).length >= 2) G.counter(s, inst.iid, '+1/+1', 2, { effect: true }); // Effortless Master
  if (has(NEAR.VERAZOL_ENTERS) && inst.wasCast !== false) G.counter(s, inst.iid, '+1/+1', (inst.xValue || 0) + 2, { effect: true }); // Verazol (X + {G}{U})
  if (has(NEAR.MIMEO_ENTERS)) { const x = inst.xValue || 0; const ids = s.zones.graveyard.filter(iid => G.isCreature(s.cards[iid])).slice(0, x); ids.forEach(iid => { G.move(s, iid, 'exile'); s.cards[iid].exiledWith = inst.iid; }); if (ids.length) G.counter(s, inst.iid, '+1/+1', 3 * ids.length, { effect: true }); } // Mimeoplasm
  if (has(NEAR.DAKKON_LOYALTY)) inst.counters = { ...(inst.counters || {}), loyalty: permanents(s).filter(G.isLand).length }; // Dakkon
  if (has(NEAR.DISCARD_HAND_ENTERS)) s.zones.hand.slice().forEach(iid => G.move(s, iid, 'graveyard')); // Heightened Awareness
  if (has(NEAR.KICKED_TWO_EACH)) { const k = inst.kickCount || (inst.kicked ? 1 : 0); if (k) G.counter(s, inst.iid, '+1/+1', 2 * k, { effect: true }); } // Vodalian Mindsinger
  if (has(NEAR.PTERON)) inst.extraKw = [...new Set([...(inst.extraKw || []), 'flying'])]; // Wingfold Pteron (the flying counter)
  if (has(NEAR.RESCUER_ENTERS)) { const c = permanents(s).filter(x => x !== inst && !G.isLand(x) && !x.token && !x.commander && oracleLines(x, defOf).some(l => /^when .+ enters\b/i.test(l))).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) { G.move(s, c.iid, 'hand'); G.counter(s, inst.iid, '+1/+1', 1, { effect: true }); } } // Rescuer Sphinx (one with an enters ability)
  if (has(NEAR.RAID_COUNTER) && s.attackedTurn === s.turn) G.counter(s, inst.iid, '+1/+1', 1, { effect: true }); // Storm Fleet Aerialist
  { const fd = has(NEAR.FADING); if (fd) G.counter(s, inst.iid, 'fade', Number(fd[1]), { effect: true }); } // fading
  if (has(NEAR.ALHAMMARRET_NAME) && other && other.zones) { const c = other.zones.hand.map(iid => other.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { inst.chosenName = c.name; G.log(s, `${inst.name}: named ${c.name}.`); } } // Alhammarret (their costliest)
  if (has(NEAR.MURKTIDE_ENTERS)) { const n = s.zones.exile.map(iid => s.cards[iid]).filter(c => c.exiledWith === inst.iid && /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))).length; if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true }); } // Murktide Regent (delve marks them)
  { const ex = has(NEAR.EXPLOITS_WHEN); if (ex && lines.some(l => /^exploit$/i.test(l))) { const fodder = creatures(s, c => c !== inst && !c.commander && (c.token || worthOf(c, defOf) <= 2)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (fodder) { const st = stats(fodder, factsOf(fodder, defOf)); G.move(s, fodder.iid, 'graveyard'); G.log(s, `${inst.name} exploited ${fodder.name}.`); runEffect(s, ex[1], { self: inst, defOf, other, exploited: { tou: st.tou, name: fodder.name } }); } } } // exploit (a token or a creature worth 2 or less)
  if (G.isCreature(inst) && !inst.token && [s, other].filter(t => t && t.zones).some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.OVERBURDEN.test(l))))) { const land = permanents(s).filter(c => G.isLand(c)).sort((a, b) => (b.tapped - a.tapped) || (G.producesOf(a).length - G.producesOf(b).length))[0]; if (land) { G.move(s, land.iid, 'hand'); G.log(s, `Overburden: ${land.name} returned to its owner's hand.`); } } // Overburden
  if (has(NEAR.MISTBIND) && creatures(s, c => c !== inst && isA(c, 'faerie')).length && other && other.zones) permanents(other).filter(G.isLand).forEach(c => { c.tapped = true; }); // Mistbind Clique (its champion is read as done)
  const cy = has(NEAR.COPY_ALLY); // Jwari Shapeshifter
  if (cy) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(c => c !== inst && isA(c, cy[1].toLowerCase())).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.typeLine = front(pick.typeLine); if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); } }
  if (G.isCreature(inst) && !inst.token && (inst.enteredFrom === 'exile' || inst.castFrom === 'exile') && s.journeyTurn !== s.turn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.JOURNEY_DRAW.test(l)))) { s.journeyTurn = s.turn; G.drawCards(s, 1, !!(other && s !== lastTables.find(t => t && t.bot))); } // Extraordinary Journey
  if (inst.enteredFrom === 'hand' && has(NEAR.MYOJIN_COUNTER)) G.counter(s, inst.iid, 'indestructible', 1, { effect: true }); // Myojin of Cryptic Dreams
  if (G.isCreature(inst)) s.zones.graveyard.map(iid => s.cards[iid]).forEach(a => { const sh = oracleLines(a, defOf).map(l => NEAR.SMOKE_SHROUD.exec(l)).find(Boolean); if (sh && isA(inst, singular(sh[1].toLowerCase())) && inst.zone === 'battlefield') { G.move(s, a.iid, 'battlefield', { put: true }); G.attach(s, a.iid, inst.iid, attachBonus(oracleText(a, defOf))); } }); // Smoke Shroud
  if (has(NEAR.BRINELIN)) runEffect(s, "return target nonland permanent an opponent controls to its owner's hand", { self: inst, defOf, other }); // Brinelin
  if (has(NEAR.PROTEGE_COPY)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => permanents(t).filter(c => c !== inst && c.enteredTurn === t.turn)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) copyOnto(pick); } // Sakashima's Protege
  if (has(NEAR.COPY_OWN)) { const pick = permanents(s).filter(c => c !== inst && (G.isCreature(c) || isA(c, 'artifact'))).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) copyOnto(pick); } // Mirror Image
  if (has(NEAR.ENTERS_PREPARED)) G.drawCards(s, 3, !!(other && s !== lastTables.find(t => t && t.bot))); // Emeritus of Ideation (its Ancestral Recall)
  const sak = has(NEAR.SAKASHIMA_COPY);
  if (sak) { const keep = /sakashima's other abilities/i.test(sak[0]) ? oracleLines(inst, defOf).filter(l => !NEAR.SAKASHIMA_COPY.test(l)) : []; const pick = creatures(s, c => c !== inst).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { copyOnto(pick); if (keep.length) inst.keepLines = keep; } } // Sakashima of a Thousand Faces, Glasspool Mimic
  if (G.isCreature(inst) && [s, other].filter(t => t && t.zones).some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.INTRUDER_UNTAP.test(l))))) [s, other].filter(t => t && t.zones).forEach(t => creatures(t).forEach(c => { c.tapped = false; c.tappedFor = null; })); // Intruder Alarm
  if (has(NEAR.DRACH_NYEN)) inst.drachPending = true; // Drach'Nyen (staticExtra reads the creature exiled as it entered)
  if (has(NEAR.SWARMLORD)) { const n = 2 * Object.values(s.cards).filter(c => c.commander).reduce((k, c) => k + (c.castCount || 0), 0); if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true }); } // The Swarmlord
  if (has(NEAR.BIO_TITAN) && inst.kickCount) { let left = inst.kickCount; creatures(s, c => c !== inst).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).forEach(c => { const k = Math.min(left, (c.counters || {})['+1/+1'] || 0); if (k) { G.counter(s, c.iid, '+1/+1', -k); left -= k; } }); } // Hierophant Bio-Titan
  if (has(NEAR.HRAESVELGR)) { const c = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { pumpBy(c, 1, 0); c.pump.kw = [...new Set([...(c.pump.kw || []), 'unblockable'])]; } } // Hraesvelgr
  if (has(NEAR.JOB_SELECT)) { const hero = G.createToken(s, { custom: true, name: 'Hero', typeLine: 'Token Creature — Hero', pt: '1/1', text: '' }, { quiet: true }); if (hero) { hero.tokenColors = []; G.attach(s, inst.iid, hero.iid, attachBonus(oracleText(inst, defOf))); } } // Job select
  const ge = inst.enteredFrom === 'graveyard' && has(NEAR.GRAVE_ENTRY);
  if (ge) runEffect(s, ge[1], { self: inst, defOf, other }); // Canoptek Tomb Sentinel, Triarch Praetorian
  if (has(NEAR.SAUTEKH)) { const n = [s, other].filter(t => t && t.zones).reduce((k, t) => k + (t.myDeathsTurn === t.turn ? t.myDeaths || 0 : 0), 0); if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true }); } // Sautekh Immortal
  if (has(NEAR.SIN_ENTERS)) { let n = 0; const bad = ['-1/-1', 'stun', 'time']; [s, other].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => c !== inst && ['artifact', 'creature', 'enchantment'].some(k => isA(c, k))).forEach(c => { const take = t === s ? Object.keys(c.counters || {}).filter(k => bad.includes(k)) : Object.keys(c.counters || {}); take.forEach(k => { n += Math.max(0, c.counters[k] || 0); delete c.counters[k]; }); })); if (n) G.counter(s, inst.iid, '+1/+1', 2 * n, { effect: true }); } // Sin, Unending Cataclysm
  if (inst.squadCount && has(NEAR.SQUAD_DISCARD)) for (let i = 0; i < inst.squadCount; i++) { const w = worstInHand(s); if (w) G.move(s, w, 'graveyard'); } // Thrill-Kill Disciple
  if (has(NEAR.JOURNAL)) { const n = Math.max(...[s, other].filter(t => t && t.zones).map(t => creatures(t).length)); if (n > 0) G.counter(s, inst.iid, 'suspect', n, { effect: true }); } // Investigator's Journal
  if (inst.kicked && has(NEAR.MYRIAD_KICK) && other && other.zones) { const n = permanents(other).filter(c => G.isLand(c) && !/\bbasic\b/i.test(c.typeLine || '')).length; if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true }); } // Myriad Construct
  const bl = has(NEAR.BEACON_LOYALTY);
  if (bl) G.counter(s, inst.iid, 'loyalty', toNumber(bl[1]) || 0, { effect: true }); // Gatewatch Beacon
  if (has(NEAR.SAKASHIMA)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(c => c !== inst).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.typeLine = `Legendary ${front(pick.typeLine).replace(/^legendary /i, '')}`; if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); } } // Sakashima the Impostor
  // Copy Land, Vesuva: a copy of the land making the most colors
  if (has(NEAR.COPY_LAND)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => permanents(t)).filter(c => c !== inst && G.isLand(c) && !c.token).sort((a, b) => (G.producesOf(b).length - G.producesOf(a).length) || (/\bbasic\b/i.test(a.typeLine || '') - /\bbasic\b/i.test(b.typeLine || '')))[0]; if (pick) { const ench = isA(inst, 'enchantment'); inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = front(pick.typeLine); inst.produces = G.producesOf(pick); if (ench) inst.extraTypes = [...(inst.extraTypes || []), 'enchantment']; if (!ench) inst.tapped = true; } }
  // Mirrormade: a copy of the best other artifact or enchantment on either battlefield
  if (has(NEAR.MIRRORMADE)) { const pick = [s, other].filter(t => t && t.zones).flatMap(t => permanents(t)).filter(c => c !== inst && (isA(c, 'artifact') || isA(c, 'enchantment')) && !G.isAura(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (pick) { inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null }; inst.id = pick.id; inst.name = pick.name; inst.typeLine = front(pick.typeLine); if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine }); } }
  // Skyclave Shade: "If this creature was kicked, it enters with two +1/+1 counters on it."
  const kc = inst.kicked && has(NEAR.KICK_COUNTERS);
  if (kc) G.counter(s, inst.iid, '+1/+1', toNumber(kc[1]) || 0, { effect: true });
  // Spiked Corridor: "When you unlock this door, …" (as the Room enters)
  const cor = has(NEAR.CORRIDOR);
  if (cor) runEffect(s, cor[1].replace(/\.$/, ''), { self: inst, defOf });
  // Archon of Valor's Reach: the opponent's most common noncreature spell type (in its hand and library)
  if (has(NEAR.ARCHON_CHOOSE) && other && other.zones) { const cards = [...other.zones.hand, ...other.zones.library].map(iid => other.cards[iid]); inst.chosenCardType = ['instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker'].map(k => ({ k, n: cards.filter(c => isA(c, k) && !G.isCreature(c)).length })).sort((a, b) => b.n - a.n)[0].k; }
  // Derevi: entering, untap your best tapped land
  if (has(NEAR.DEREVI)) { const l = permanents(s).find(c => G.isLand(c) && c.tapped); if (l) { l.tapped = false; l.tappedFor = null; } }
  // Ixidron: every other nontoken creature turned face down
  if (has(NEAR.IXIDRON)) [s, other].filter(t => t && t.zones).forEach(t => creatures(t, c => c !== inst && !c.token).forEach(c => { c.faceDown = true; c.manifested = true; }));
  // False Floor (anyone's): creatures enter tapped
  if (G.isCreature(inst) && lastTables.some(t => t && t.zones && permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.ENTER_TAPPED_ALL.test(l))))) inst.tapped = true;
  // Bess, Soul Nourisher: another base 1/1 creature of yours entered
  if (G.isCreature(inst) && base11(inst, defOf)) permanents(s).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.BESS_ENTER.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true }));
  // Rotating Fireplace: enters tapped with a time counter
  if (has(NEAR.FIREPLACE_ENTERS)) { inst.tapped = true; G.counter(s, inst.iid, 'time', 1, { effect: true }); }
  // Imposter Mech: a copy of the opponent's best creature (when it's worth more than the Mech), a Vehicle with crew 3
  if ((m = has(NEAR.IMPOSTER)) && other) {
    const pick = creatures(other).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (pick && worthOf(pick, defOf) > value(stats(inst, factsOf(inst, defOf)))) {
      inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null };
      inst.id = pick.id;
      inst.name = pick.name;
      inst.typeLine = 'Artifact — Vehicle';
      inst.crewN = Number(m[1]);
      if (inst.bot) inst.bot = facts(defOf(pick.id) || { typeLine: inst.typeLine });
      G.log(s, `${inst.original.name} entered as a copy of ${pick.name} (a Vehicle with crew ${m[1]}).`);
    }
  }
  // Wildfire Devils: "When this creature enters and at the beginning of your upkeep, …" (its upkeep: nearPhase)
  const wd = has(NEAR.ENTER_UPKEEP);
  if (wd) { const game = lastTables.find(t => t && t.bot); if (game) fireOn(game, s, inst, 'entered', wd[1], s === game ? { other: game.bot.s, defOf, hitOpps: k => { game.oppLife -= k; } } : null, defOf); }
  // For Mirrodin!: "When this Equipment enters, create a 2/2 red Rebel creature token, then attach this Equipment to it."
  if (lines.some(l => /^for mirrodin!$/i.test(l)) && isA(inst, 'equipment')) {
    const before = s.zones.battlefield.length;
    runEffect(s, 'create a 2/2 red Rebel creature token', { self: inst, defOf, other: other || null });
    const tok = s.zones.battlefield.slice(before).map(iid => s.cards[iid]).find(c => G.isCreature(c));
    if (tok) { G.attach(s, inst.iid, tok.iid, attachBonus(oracleText(inst, defOf))); G.log(s, `${inst.name}: attached to the Rebel token.`); }
  }
}
function enterTrigger(s, inst, defOf) {
  if (!inst || inst.faceDown) return;
  // Akim, the Soaring Wind: the first token each turn makes a Bird
  if (inst.token && s.akimTurn !== s.turn) permanents(s).forEach(w => { const ak = oracleLines(w, defOf).map(l => NEAR.AKIM.exec(l)).find(Boolean); if (ak && s.akimTurn !== s.turn) { s.akimTurn = s.turn; runEffect(s, ak[1], { self: w, defOf }); } });
  const other = lastTables.find(t => t && t !== s && t.zones);
  // Callidus Assassin (a copy, tapped): "When this creature enters, destroy up to one other target creature with the same name as this creature."
  if (inst.original && /destroy up to one other target creature with the same name as this creature/i.test(String((defOf(inst.original.id) || {}).oracle || ''))) {
    inst.tapped = true;
    const twin = other && creatures(other, c => c.name === inst.name && !stats(c, factsOf(c, defOf)).kw.has('indestructible'))[0];
    if (twin) { G.move(other, twin.iid, twin.commander ? 'command' : 'graveyard'); G.log(s, `${inst.original.name}: destroyed the opponent's ${twin.name}.`); }
  }
  // Redemptor Dreadnought: its additional cost, paid as it enters (cast): your strongest creature card in the graveyard, exiled with it
  if (inst.wasCast && oracleLines(inst, defOf).some(l => B29.DREADNOUGHT_COST.test(l))) {
    const c = s.zones.graveyard.map(iid => s.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => num(factsOf(b, defOf).power) - num(factsOf(a, defOf).power))[0];
    if (c) { G.move(s, c.iid, 'exile'); c.exiledWith = inst.iid; G.log(s, `${inst.name}: exiled ${c.name} from the graveyard.`); }
  }
  // Gorex, the Tombshell: its additional cost, paid as it enters (cast): enough creature cards to take off all of its generic mana (the cheapest; selfDiscount)
  const gx = inst.wasCast && oracleLines(inst, defOf).map(l => B29.GOREX_COST.exec(l)).find(Boolean);
  if (gx) {
    const generic = Number((/\{(\d+)\}/.exec(factsOf(inst, defOf).manaCost || '') || [0, 0])[1]);
    const list = s.zones.graveyard.map(iid => s.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf)).slice(0, Math.ceil(generic / Number(gx[1])));
    list.forEach(c => { G.move(s, c.iid, 'exile'); c.exiledWith = inst.iid; });
    if (list.length) G.log(s, `${inst.name}: exiled ${andList(list.map(c => c.name))} from the graveyard.`);
  }
  // Curse of the Restless Dead (the other side's): "Whenever a land enchanted player controls enters, you create a 2/2 black Zombie creature token with decayed."
  if (G.isLand(inst) && other) {
    for (const w of permanents(other)) {
      const rc = oracleLines(w, defOf).map(l => B29.RESTLESS_CURSE.exec(l)).find(Boolean);
      if (rc) runEffect(other, rc[1], { self: w, defOf, other: s });
    }
  }
  nearEnters(s, inst, defOf, other);
  // Prime Speaker Zegana: "enters with X +1/+1 counters on it, where X is the greatest power among other creatures you control"
  const zg = oracleLines(inst, defOf).map(l => B29.ZEGANA.exec(l)).find(m => m && isSelf(m[1], inst));
  if (zg) { const n = Math.max(0, ...creatures(s, c => c !== inst).map(c => stats(c, factsOf(c, defOf)).pow)); if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true }); }
  // Losheel: "Whenever one or more artifact creatures you control enter, draw a card. This ability triggers only once each turn."
  if (isA(inst, 'artifact') && G.isCreature(inst)) {
    for (const w of permanents(s)) {
      const lo = w.losheelTurn !== s.turn && oracleLines(w, defOf).map(l => B29.LOSHEEL_ENTER.exec(l)).find(Boolean);
      if (lo) { w.losheelTurn = s.turn; runEffect(s, lo[1], { self: w, defOf, other: other || null }); }
    }
  }
  // Naya Soulbeast: the counters its cast trigger counted (enterCounters)
  if (inst.enterCounters) { G.counter(s, inst.iid, '+1/+1', inst.enterCounters, { effect: true }); delete inst.enterCounters; }
  // Esix: the first token(s) you make on your turn are copies of your best other creature instead (the first token of them here)
  if (inst.token && !s.offTurn && s.esixTurn !== s.turn && G.isCreature(inst)) {
    const esix = permanents(s).find(w => oracleLines(w, defOf).some(l => B29.ESIX.test(l)));
    const pick = esix && creatures(s, c => c !== esix && c !== inst).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (pick) {
      s.esixTurn = s.turn;
      Object.assign(inst, { id: pick.id, name: pick.name, typeLine: pick.typeLine, custom: pick.custom ? { ...pick.custom } : null });
      if (pick.bot) inst.bot = pick.bot;
      G.log(s, `${esix.name}: the token is a copy of ${pick.name} instead.`);
    }
  }
  // Master Biomancer: other creatures of yours enter with +1/+1 counters equal to its power, and as Mutants
  if (G.isCreature(inst)) {
    for (const w of permanents(s).filter(c => c !== inst)) {
      const bm = oracleLines(w, defOf).map(l => B29.BIOMANCER.exec(l)).find(Boolean);
      if (!bm) continue;
      const n = Math.max(0, stats(w, factsOf(w, defOf)).pow);
      if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true });
      if (!isA(inst, bm[1])) inst.typeLine = `${inst.typeLine}${inst.typeLine.includes('—') ? '' : ' —'} ${bm[1]}`;
    }
  }
  // Crafty Cutpurse (the other side's, this turn): a token made on this side comes over
  if (inst.token && other && other.cutpurseTurn === other.turn && inst.zone === 'battlefield') {
    const c = gainControl(s, inst.iid, other, defOf);
    if (c) { G.log(other, `Crafty Cutpurse: took ${c.name}.`); return; }
  }
  // Theoretical Duplication (the other side's, this turn): a copy of each nontoken creature entering here
  if (!inst.token && G.isCreature(inst) && other && other.dupTurn === other.turn) {
    const tok = G.createToken(other, { id: inst.id, name: inst.name, typeLine: inst.typeLine }, { quiet: true });
    if (tok && !other.bot) tok.bot = inst.bot || facts(defOf(inst.id) || { typeLine: inst.typeLine });
    G.log(other, `Theoretical Duplication: a token copy of ${inst.name}.`);
  }
  // Siona: "Whenever an Aura you control becomes attached to a creature you control, …" (an Aura of yours entering is read as that)
  if (G.isAura(inst)) {
    for (const w of permanents(s)) {
      const si = oracleLines(w, defOf).map(l => B29.SIONA.exec(l)).find(Boolean);
      if (si) runEffect(s, si[1], { self: w, defOf, other: lastTables.find(t => t && t !== s) || null });
    }
  }
  // Xantcha, Sleeper Agent: "Xantcha enters under the control of an opponent of your choice." (the one opponent)
  const away = oracleLines(inst, defOf).map(l => B29.XANTCHA_ENTER.exec(l)).find(m => m && isSelf(m[1], inst));
  const to = away && lastTables.find(t => t && t !== s && t.zones);
  if (to && inst.zone === 'battlefield') { const c = gainControl(s, inst.iid, to, defOf); if (c) { c.owner = roleOf(s); G.log(s, `${inst.name} entered under the opponent's control.`); } return; }
  // Gyrus, Marath: "… enters with a number of +1/+1 counters on it equal to the amount of mana spent to cast it." (its mana value plus each X paid)
  if (inst.wasCast && oracleLines(inst, defOf).some(l => B29.MANA_SPENT.test(l))) {
    const f = factsOf(inst, defOf);
    const n = cmcOfInst(inst, defOf) + (inst.xValue || 0) * (String(f.manaCost || f.cost || '').match(/\{X\}/gi) || []).length;
    if (n) G.counter(s, inst.iid, '+1/+1', n, { effect: true });
  }
  // Opp's choices as its cards enter (yours are asked in app.js): a Siege's mode, Serra's Emissary's card type.
  if (inst.bot && !inst.chosenMode) {
    const modes = siegeModes(inst, defOf);
    const pick = modes && (modes.find(m => /at the beginning of your upkeep/i.test(m)) || modes[0]);
    if (pick) { inst.chosenMode = pick.split(/\s*[—-]\s*/)[0]; G.log(s, `${inst.name}: chose ${inst.chosenMode}.`); }
  }
  if (inst.bot && !inst.chosenCardType && choosesCardType(inst, defOf)) { inst.chosenCardType = 'creature'; G.log(s, `${inst.name}: chose creature.`); }
  // Heraldic Banner, Thriving lands: "As this enters, choose a color (other than blue)." (the color most of the deck's creatures are)
  const text = oracleText(inst, defOf);
  if (!inst.chosenColor && G.choosesColor(text)) {
    const not = /choose a colou?r other than (white|blue|black|red|green)\b/i.exec(text);
    inst.chosenColor = bestColor(s, defOf, not ? PRO_COLORS[not[1].toLowerCase()] : null);
    G.log(s, `${inst.name}: chose ${{ W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' }[inst.chosenColor]}.`);
  }
  // Riot, its own or from Rhythm of the Wild ("Nontoken creatures you control have riot."): haste on its controller's turn when it
  // would need it, a +1/+1 counter otherwise.
  const riot = G.isCreature(inst) && (/^riot\b/im.test(text)
    || permanents(s).some(p => oracleLines(p, defOf).some(l => /^(nontoken )?creatures you control have riot\.?$/i.test(l) && !(inst.token && /^nontoken/i.test(l)))));
  if (riot) {
    if (!s.offTurn && !stats(inst, factsOf(inst, defOf)).kw.has('haste')) { const p = inst.pump || {}; inst.pump = { ...p, pow: p.pow || 0, tou: p.tou || 0, kw: [...new Set([...(p.kw || []), 'haste'])] }; G.log(s, `${inst.name} (riot): gained haste.`); }
    else { G.counter(s, inst.iid, '+1/+1', 1, { effect: true }); G.log(s, `${inst.name} (riot): entered with a +1/+1 counter.`); }
  }
  // Devour N (Mycoloth): "As this enters, you may sacrifice any number of creatures. This creature enters with N +1/+1 counters on it for each
  // creature sacrificed this way." Opp devours its small tokens; yours asks (app.js, devourOf).
  const dv = inst.bot && devourOf(inst, defOf);
  if (dv) {
    const food = devourWhat(inst, defOf) === 'food' ? permanents(s).filter(c => c !== inst && isA(c, 'food')) // Feasting Hobbit: all its Foods
      : creatures(s, c => c !== inst && c.token && !c.commander && stats(c, factsOf(c, defOf)).pow <= 1);
    food.forEach(c => { G.move(s, c.iid, 'graveyard'); sacrificed(null, s, c, defOf); });
    if (food.length) { G.counter(s, inst.iid, '+1/+1', dv * food.length, { effect: true }); G.log(s, `${inst.name} devoured ${food.length}.`); }
  }
  // Gorma, the Gullet: "Nontoken creatures you control enter with an additional +1/+1 counter on them for each creature that died under your control this turn."
  if (G.isCreature(inst) && !inst.token) {
    const died = s.myDeathsTurn === s.turn ? s.myDeaths || 0 : 0;
    for (const w of permanents(s).filter(p => p !== inst)) {
      if (died && oracleLines(w, defOf).some(l => /^nontoken creatures you control enter with an additional \+1\/\+1 counter on them for each creature that died under your control this turn\.?$/i.test(l))) {
        G.counter(s, inst.iid, '+1/+1', died, { effect: true });
        G.log(s, `${inst.name} enters with ${died} more +1/+1 counter${died === 1 ? '' : 's'} (${w.name}).`);
      }
    }
  }
  // Metallic Mimic ("Each other creature you control of the chosen type enters with an additional +1/+1 counter on it."), Dragonstorm Globe ("Each Dragon you control …").
  if (G.isCreature(inst)) {
    for (const w of permanents(s).filter(p => p !== inst)) {
      for (const line of oracleLines(w, defOf)) {
        const e = /^each (?:other )?((?:non-)?\w+(?: creature)?(?: or \w+)?) you control( of the chosen type)? enters with an additional ([\w+/-]+) counter on it\.?$/i.exec(line);
        if (!e || !isA(inst, e[1]) || (e[2] && !(w.chosenType && isA(inst, w.chosenType)))) continue;
        G.counter(s, inst.iid, e[3].toLowerCase(), 1, { effect: true });
        G.log(s, `${inst.name} enters with an additional ${e[3]} counter (${w.name}).`);
      }
      // Giada, Font of Hope: "Each other Angel you control enters with an additional +1/+1 counter on it for each Angel you already control."
      const gi = oracleLines(w, defOf).map(l => GIADA.exec(l)).find(Boolean);
      if (gi && isA(inst, gi[1])) {
        const n = permanents(s).filter(c => c !== inst && isA(c, gi[3])).length;
        if (n) G.counter(s, inst.iid, gi[2].toLowerCase(), n, { effect: true });
        G.log(s, `${inst.name} enters with ${n} additional ${gi[2]} counter${n === 1 ? '' : 's'} (${w.name}).`);
      }
      // Arwen, Weaver of Hope: "Each other creature you control enters with a number of additional +1/+1 counters on it equal to Arwen's toughness."
      const aw = oracleLines(w, defOf).map(l => ARWEN.exec(l)).find(Boolean);
      if (aw && isSelf(aw[2], w)) {
        const n = Math.max(0, stats(w, factsOf(w, defOf)).tou);
        if (n) G.counter(s, inst.iid, aw[1].toLowerCase(), n, { effect: true });
        G.log(s, `${inst.name} enters with ${n} additional ${aw[1]} counter${n === 1 ? '' : 's'} (${w.name}).`);
      }
    }
    // Dearly Departed: "As long as this creature is in your graveyard, each Human creature you control enters with an additional +1/+1 counter on it."
    for (const d of s.zones.graveyard.map(iid => s.cards[iid])) {
      const dd = oracleLines(d, defOf).map(l => DEARLY.exec(l)).find(Boolean);
      if (!dd || !isA(inst, dd[1])) continue;
      G.counter(s, inst.iid, dd[2].toLowerCase(), 1, { effect: true });
      G.log(s, `${inst.name} enters with an additional ${dd[2]} counter (${d.name}, in the graveyard).`);
    }
  }
  (inst.extraEnter || []).forEach(e => G.counter(s, inst.iid, e.kind, e.n, { effect: true })); // Communal Brewing
  delete inst.extraEnter;
  // Replicate on an Aura (Changing Loyalty): the copies are token Auras, each put where placeAura picks.
  if (inst.replicateCount && isA(inst, 'aura')) {
    const n = inst.replicateCount;
    delete inst.replicateCount;
    for (let i = 0; i < n; i++) {
      const tok = G.copyAsToken(s, inst.iid);
      if (tok) placeAura(lastTables[0] || s, s, tok, defOf);
    }
  }
  for (const line of oracleLines(inst, defOf)) {
    // Woe Strider: "This creature escapes with two +1/+1 counters on it." (inst.escaped: cast with escape)
    const esc = /^(?:this creature|.+?) escapes with (\w+) ([\w+/-]+) counters? on it\.?$/i.exec(line);
    if (esc) { if (inst.escaped) { G.counter(s, inst.iid, esc[2].toLowerCase(), toNumber(esc[1]) || 0, { effect: true }); delete inst.escaped; } continue; }
    const eq = ENTER_EQUAL.exec(line);
    if (eq && isSelf(eq[1], inst)) {
      const n = countOf(s, eq[3], inst, { other: lastTables.find(t => t !== s && t.zones), defOf }) || 0;
      if (n) { G.counter(s, inst.iid, eq[2].toLowerCase(), n, { effect: true }); G.log(s, `${inst.name} enters with ${n} ${eq[2]} counter${n === 1 ? '' : 's'}.`); }
      continue;
    }
    // Baloth Prime: "This creature enters tapped with six stun counters on it."
    const ets = /^(?:this creature|.+?) enters tapped with (\w+) ([\w+/-]+) counters on it\.?$/i.exec(line);
    if (ets) { inst.tapped = true; G.counter(s, inst.iid, ets[2].toLowerCase(), toNumber(ets[1]) || 0, { effect: true }); continue; }
    if (/^ravenous$/i.test(line)) {
      const x = inst.xValue || 0;
      if (x) G.counter(s, inst.iid, '+1/+1', x, { effect: true });
      if (x >= 5) G.drawCards(s, 1, !!inst.bot);
      continue;
    }
    // Boss's Chauffeur: "… equal to one plus the number of other creatures you control."
    const op = /^(?:this creature|.+?) enters with a number of ([\w+/-]+) counters on it equal to one plus the number of other creatures you control\.?$/i.exec(line);
    if (op) { G.counter(s, inst.iid, op[1].toLowerCase(), 1 + creatures(s, c => c !== inst).length, { effect: true }); continue; }
    // Converge: "This creature enters with a +1/+1 counter on it for each color of mana spent to cast it." (inst.spentColors: app.js; Opp's: its colors)
    const cv = CONVERGE_ENTER.exec(line);
    const sb = /^sunburst$/i.test(line);
    if (cv || sb) {
      const n = inst.spentColors != null ? inst.spentColors : inst.freeCast ? 0 : colorsOf(factsOf(inst, defOf)).length;
      const kind = cv ? cv[2].toLowerCase() : G.isCreature(inst) ? '+1/+1' : 'charge';
      if (n) { G.counter(s, inst.iid, kind, n, { effect: true }); G.log(s, `${inst.name} enters with ${n} ${kind} counter${n === 1 ? '' : 's'}.`); }
      continue;
    }
    // Ascendant Packleader: "This creature enters with a +1/+1 counter on it if you control a permanent with mana value 4 or greater."
    const pl = PACKLEADER.exec(line);
    if (pl) {
      if (permanents(s).some(c => c !== inst && isA(c, pl[3]) && cmcOfInst(c, defOf) >= Number(pl[4]))) { G.counter(s, inst.iid, pl[2].toLowerCase(), 1, { effect: true }); G.log(s, `${inst.name} enters with a ${pl[2]} counter.`); }
      continue;
    }
    // Batroc: "Batroc enters with a +1/+1 counter on him for each time he was kicked."
    const kc = /^(.+?) enters with an? ([\w+/-]+) counter on (?:him|her|it) for each time (?:he|she|it) was kicked\.?$/i.exec(line);
    if (kc && isSelf(kc[1], inst)) { if (inst.kickCount) G.counter(s, inst.iid, kc[2].toLowerCase(), inst.kickCount, { effect: true }); continue; }
    // Shivan Devastator: "This creature enters with X +1/+1 counters on it." (the X you paid)
    // Primo, the Unbounded: "Primo enters with twice X +1/+1 counters on it."
    const xc = /^(.+?) enters with (twice )?x ([\w+/-]+) counters on it\.?$/i.exec(line);
    if (xc && isSelf(xc[1], inst)) { if (inst.xValue) G.counter(s, inst.iid, xc[3].toLowerCase(), inst.xValue * (xc[2] ? 2 : 1), { effect: true }); continue; }
    // Bone Devourer: "This creature enters with a number of +1/+1 counters on it equal to the number of creatures that died this turn."
    const bd = DIED_COUNTERS.exec(line);
    if (bd && isSelf(bd[1], inst)) {
      const n = (s.deathsThisTurn || []).length;
      if (n) G.counter(s, inst.iid, bd[2].toLowerCase(), n, { effect: true });
      G.log(s, `${inst.name} enters with ${n} ${bd[2]} counter${n === 1 ? '' : 's'}.`);
      continue;
    }
    // Realm Seekers: "This creature enters with X +1/+1 counters on it, where X is the total number of cards in all players' hands."
    const hc = REALM.exec(line);
    if (hc && isSelf(hc[1], inst)) {
      const n = [s, ...lastTables.filter(t => t !== s && t.zones)].reduce((k, t) => k + t.zones.hand.length, 0);
      if (n) G.counter(s, inst.iid, hc[2].toLowerCase(), n, { effect: true });
      G.log(s, `${inst.name} enters with ${n} ${hc[2]} counter${n === 1 ? '' : 's'}.`);
      continue;
    }
    // Diregraf Colossus: "This creature enters with a +1/+1 counter on it for each Zombie card in your graveyard."
    const gc = /^(.+?) enters with an? ([\w+/-]+) counter on it for each (.+?) cards? in your graveyard\.?$/i.exec(line);
    if (gc && isSelf(gc[1], inst)) {
      const n = s.zones.graveyard.filter(iid => isA(s.cards[iid], gc[3])).length;
      if (n) G.counter(s, inst.iid, gc[2].toLowerCase(), n, { effect: true });
      G.log(s, `${inst.name} enters with ${n} ${gc[2]} counter${n === 1 ? '' : 's'}.`);
      continue;
    }
    // Living weapon (Nettlecyst): "When this Equipment enters, create a 0/0 black Phyrexian Germ creature token, then attach this to it."
    if (/^living weapon$/i.test(line)) {
      const germ = G.createToken(s, { custom: true, name: 'Phyrexian Germ', typeLine: 'Token Creature — Phyrexian Germ', pt: '0/0', text: '' }, { quiet: true });
      if (inst.bot) germ.bot = { cost: '', cmc: 0, power: '0', toughness: '0', kw: [], n: {}, colors: ['B'], spell: null };
      G.attach(s, inst.iid, germ.iid, attachBonus(oracleText(inst, defOf)));
      G.log(s, `${inst.name}: a 0/0 Germ token, with it attached.`);
      continue;
    }
    // Neverwinter Hydra: "As this creature enters, roll X d6. It enters with a number of +1/+1 counters on it equal to the total of those results."
    const hy = /^as (?:this creature|.+?) enters, roll x d(\d+)\. it enters with a number of ([\w+/-]+) counters on it equal to the total of those results\.?$/i.exec(line);
    if (hy) {
      const x = inst.xValue || 0;
      const total = x ? rollDice(s, x, Number(hy[1]), inst.name, { defOf }).reduce((a, b) => a + b, 0) : 0;
      if (total) G.counter(s, inst.iid, hy[2].toLowerCase(), total, { effect: true });
      G.log(s, `${inst.name} enters with ${total} ${hy[2]} counter${total === 1 ? '' : 's'} (X = ${x}).`);
      continue;
    }
    const m = /^when(?:ever)? (.+?) enters(?: the battlefield)?(?: or [^,]+)?, (.+)$/i.exec(line);
    if (m && isSelf(m[1], inst)) counterEach(s, inst, m[2], 'enters');
    if (m && isSelf(m[1], inst) && /^you become the monarch\.?$/i.test(m[2].trim())) becomeMonarch(s);
    // "This creature enters with a +1/+1 counter on it for each other creature you control." or
    // "… enters with X +1/+1 counters on it, where X is the number of Elves you control." (it doesn't count itself)
    const c = /^(.+?) enters(?: the battlefield)? with (?:an? ([\w+/-]+) counter on it for each (?:other )?(.+?)|x ([\w+/-]+) counters on it, where x is the number of (?:other )?(.+?)) you control\.?$/i.exec(line);
    if (c && isSelf(c[1], inst)) {
      const kind = (c[2] || c[4]).toLowerCase();
      const n = permanents(s).filter(p => p !== inst && isA(p, c[3] || c[5])).length;
      if (n) G.counter(s, inst.iid, kind, n, { effect: true });
      G.log(s, `${inst.name} enters with ${n} ${kind} counter${n === 1 ? '' : 's'}.`);
    }
    // Towering Titan: "… enters with X +1/+1 counters on it, where X is the total toughness of other creatures you control."
    const t = /^(.+?) enters(?: the battlefield)? with x ([\w+/-]+) counters on it, where x is the total (power|toughness) of other (.+?) you control\.?$/i.exec(line);
    if (t && isSelf(t[1], inst)) {
      const n = permanents(s).filter(p => p !== inst && G.isCreature(p) && isA(p, t[4])).reduce((k, p) => { const st = stats(p, p.bot || defOf(p.id)); return k + Math.max(0, /power/i.test(t[3]) ? st.pow : st.tou); }, 0);
      if (n) G.counter(s, inst.iid, t[2].toLowerCase(), n, { effect: true });
      G.log(s, `${inst.name} enters with ${n} ${t[2]} counter${n === 1 ? '' : 's'}.`);
    }
  }
}

// "At the beginning of combat on each opponent's turn, tap target creature that player controls"
// (Sentinel of the Eternal Watch): the permanents on table s that have it.
const COMBAT_TAP = /^at the beginning of combat on each opponent's turn, tap (?:up to one )?target creature (?:that player controls|an opponent controls)\.?$/i;
const combatTappers = (s, defOf) => permanents(s).filter(c => oracleLines(c, defOf).some(l => COMBAT_TAP.test(l)));

// Each tapper taps the best creature on the other table that could attack this turn. pool: [{ inst, st }]
// of that table's creatures; sickOf(inst, st): it arrived this turn without haste. Returns [[tapper, tapped]].
function combatTaps(tappers, pool, sickOf) {
  const out = [];
  for (const t of tappers) {
    const pick = pool.filter(x => !x.inst.tapped && !sickOf(x.inst, x.st) && !noAttack(x.st)).sort((a, b) => value(b.st) - value(a.st))[0];
    if (!pick) continue;
    pick.inst.tapped = true;
    pick.inst.tappedFor = null;
    out.push([t, pick.inst]);
  }
  return out;
}

// Opp's tappers at the beginning of combat on your turn, once a turn (when you open the Attack screen).
// Returns a message for each creature of yours it tapped.
function oppCombatTaps(game, defOf) {
  const s = game.bot.s;
  if (game.combatTapTurn === game.turn) return [];
  game.combatTapTurn = game.turn;
  return combatTaps(combatTappers(s, defOf), yourCreatures(game, defOf), (c, st) => c.enteredTurn === game.turn && !st.kw.has('haste'))
    .map(([t, c]) => { const msg = `Opp's ${t.name} tapped your ${c.name} at the beginning of combat.`; G.log(s, msg); return msg; });
}

// ---------- more abilities: attacking, dying, casting, gaining life ----------

function oracleText(inst, defOf) {
  const card = (inst.id && defOf(inst.id)) || inst.bot || {};
  // A token made here (a Jace token, a Dragon Spirit): the abilities it was made with.
  if (card.oracle == null && inst.custom && inst.custom.text) return inst.custom.text;
  // Fuse (Double Jump // Flying Kick): cast fused, it's both halves, one after the other.
  if (inst.fused) return [faceOracle(card.oracle, card.name || inst.name, false), faceOracle(card.oracle, card.name || inst.name, true)].join('\n');
  return faceOracle(card.oracle, card.name || inst.name, inst.flipped);
}
const kwOf = (inst, defOf) => new Set(inst.bot ? inst.bot.kw || [] : keywords(oracleText(inst, defOf)));
const pumpBy = (c, pow, tou) => { c.pump = { ...c.pump, pow: (c.pump ? c.pump.pow : 0) + pow, tou: (c.pump ? c.pump.tou : 0) + tou }; };
const isOpps = (game, s) => !!(game.bot && s === game.bot.s);

// Runs an effect for whoever controls src: on your table (ctx as for runEffect), or on Opp's with
// your life as its opponent's. Logs it, with what's left to do by hand. Returns what's left.
function runFor(game, s, src, text, what, ctx, defOf, times = 1) {
  if (src && src.xValue != null && defOf) text = fillX(text, src, defOf); // Springleaf Parade: "create X …" (the X it was cast with)
  if (isOpps(game, s)) {
    const left = onOpp(game, t => runEffect(t, text, Object.assign(oppCtx(game, src, defOf), ctx || {}), times));
    G.log(s, `${src.name}: ${what}${times > 1 ? ` (×${times})` : ''}.${left.length ? ` Not done: ${left.join('; ')}.` : ''}`);
    return left;
  }
  // Without your ctx (a watcher firing on Opp's draw), your life loss for Opp still goes through (Scrawling Crawler).
  const base = { self: src, other: game.bot ? game.bot.s : null, defOf, ...(game.bot ? { hitOpps: n => addLife(game, 'opp', -n), target: (eff, part, from) => { autoTarget(game, s, from || src, eff, defOf); } } : {}) };
  const left = runEffect(s, text, Object.assign(base, ctx), times);
  G.log(s, `${src.name}: ${what}${times > 1 ? ` (×${times})` : ''}.${left.length ? ` Do by hand: ${left.join('; ')}.` : ''}`);
  return left;
}

// What Opp's effects do to you (src: Opp's card). Run inside onOpp, so life goes through addLife.
function oppCtx(game, src, defOf) {
  const s = game.bot.s;
  const why = `Opp's ${src.name}`;
  return {
    self: src, other: game, defOf,
    target: eff => { autoTarget(game, s, src, eff, defOf); },
    hitOpps: (n, dmg) => {
      // Aegis of Honor (yours, used this turn): the damage of Opp's instant or sorcery goes back to Opp
      if (dmg && game.aegis && game.aegis.n > 0 && game.aegis.turn === `${game.turn}/${s.turn}` && /\b(instant|sorcery)\b/i.test(front(src.typeLine || ''))) {
        game.aegis.n--;
        addLife(game, 'opp', -n);
        G.log(game, `Aegis of Honor: ${src.name}'s ${n} damage goes to Opp instead.`);
        return;
      }
      addLife(game, 'you', -n); if (dmg) opponentDamaged(game, s, n, defOf);
    },
    oppsSacrifice: (n, what) => youSacrifice(game, n, why, what),
    loseHalf: () => addLife(game, 'you', -Math.ceil(Math.max(0, lifeOf(game, 'you')) / 2)),
    oppsExileGreatest: what => exileGreatest(game, game, what, why, defOf),
    exileGrave: () => exileGraveyard(game, why),
    oppsHandPick: spec => handPick(game, s, game, spec, why, defOf),
    oppsDraw: n => G.drawCards(game, n),
    oppsDiscard: n => youDiscard(game, n, false, why),
    exileTop: () => exileTopCard(game, s, why),
  };
}

// Blot Out on table t: it exiles its creature or planeswalker with the greatest mana value (the
// least valuable one when there's a tie). g: the table it's logged on.
function exileGreatest(g, t, what, why, defOf) {
  const cmc = c => (c.bot ? c.bot.cmc : (defOf(c.id) || {}).cmc) || 0;
  const list = permanents(t).filter(c => what.split(/\s+or\s+/).some(w => isA(c, w)));
  if (!list.length) return G.log(g, `${why}: nothing to exile.`);
  const top = Math.max(...list.map(cmc));
  const pick = list.filter(c => cmc(c) === top).sort((a, b) => value(stats(a, a.bot || defOf(a.id))) - value(stats(b, b.bot || defOf(b.id))))[0];
  G.log(g, `${why}: ${t === g ? 'you' : 'Opp'} exiled ${pick.name} (mana value ${top}).`);
  G.move(t, pick.iid, pick.commander ? 'command' : 'exile');
}
// Bojuka Bog on table t's graveyard.
function exileGraveyard(t, why) {
  const n = t.zones.graveyard.length;
  [...t.zones.graveyard].forEach(iid => G.move(t, iid, 'exile'));
  G.log(t, `${why}: exiled ${n} card${n === 1 ? '' : 's'} from the graveyard.`);
}
// Appetite for Brains: from table t's hand, the chooser (table by) takes its best card that fits
// spec { what, mv, to }. g: where it's logged.
function handPick(g, by, t, spec, why, defOf) {
  const cmc = c => (c.bot ? c.bot.cmc : (defOf(c.id) || {}).cmc) || 0;
  const fits = c => cmc(c) >= (spec.mv || 0) && (!spec.what || spellFits(c, spec.what.replace(/,/g, ''), defOf));
  const pick = t.zones.hand.map(iid => t.cards[iid]).filter(fits).sort((a, b) => cmc(b) - cmc(a))[0];
  G.log(g, `${why}: ${pick ? `${spec.to === 'exile' ? 'exiled' : 'discarded'} ${pick.name} from the hand` : 'no card in the hand to take'}.`);
  if (pick) G.move(t, pick.iid, spec.to);
}
// Reno and Rude: the top card of the other table's library goes to that player's exile. by: the
// table of whoever's card did it. Returns the exiled card (on the other table).
function exileTopCard(game, by, why) {
  const t = by === game ? game.bot && game.bot.s : game;
  const iid = t && t.zones.library[0];
  if (!iid) return null;
  G.move(t, iid, 'exile');
  G.log(by, `${why}: exiled ${t.cards[iid].name} from the top of ${t === game ? 'your' : "Opp's"} library.`);
  return t.cards[iid];
}

// Proliferate on table s: one more of each kind of counter on its permanents (not -1/-1), and on
// the opponent's table (other, if there is one) one more -1/-1 counter and poison counter.
// Flaring Cinder: discard the worst card, then draw (only with a card to spare)
function cinderLoot(s) {
  const w = s.zones.hand.length && worstInHand(s);
  if (!w) return;
  G.move(s, w, 'graveyard');
  G.drawCards(s, 1, !s.bot);
}

// Krang & Shredder: the opponent exiles from the top until a nonland card (marked as exiled with it)
function krangExile(s, inst, other) {
  const o = other && other.zones ? other : otherTable(s);
  if (!o || !o.zones) return;
  for (const iid of o.zones.library.slice()) { G.move(o, iid, 'exile'); o.cards[iid].exiledWith = inst.iid; if (!G.isLand(o.cards[iid])) break; }
}

function proliferate(s, other, again = true) {
  if (again && s && s.zones) s.zones.graveyard.slice().filter(iid => oracleLines(s.cards[iid], lastDefOf).some(l => NEAR.VOIDWING.test(l))).forEach(iid => G.move(s, iid, 'hand')); // Voidwing Hybrid
  if (again && s && s.zones) permanents(s).filter(w => oracleLines(w, lastDefOf).some(l => NEAR.EZURI_DRAW.test(l))).forEach(() => G.drawCards(s, 1, !s.bot)); // Ezuri, Stalker of Spheres
  if (again && s && s.zones && permanents(s).some(w => oracleLines(w, lastDefOf).some(l => NEAR.VENSER_PROLIF.test(l))) && !permanents(s).some(c => c.name === 'The Hollow Sentinel')) G.createToken(s, { custom: true, name: 'The Hollow Sentinel', typeLine: 'Legendary Token Artifact Creature — Phyrexian Golem', pt: '3/3', text: '' }, { quiet: true }); // Venser, Corpse Puppet
  const twice = again && permanents(s).filter(c => oracleLines(c, lastDefOf || (() => null)).some(l => /^if you would proliferate, proliferate twice instead\.?$/i.test(l))).length;
  for (let i = 0; i < twice; i++) proliferate(s, other, false);
  let n = 0;
  for (const c of permanents(s)) {
    for (const [kind, k] of Object.entries(c.counters || {})) if (k > 0 && kind !== '-1/-1') { G.counter(s, c.iid, kind, 1, { effect: true }); n++; }
  }
  if (other) {
    for (const c of permanents(other)) if ((c.counters || {})['-1/-1'] > 0) { G.counter(other, c.iid, '-1/-1', 1, { effect: true }); n++; }
    if (other.poison > 0) { other.poison++; n++; }
    if (other.rad > 0) { other.rad++; n++; } // rad counters (Mutant Menace)
  }
  G.log(s, `Proliferated: ${n} counter${n === 1 ? '' : 's'} added.`);
}

// The monarch draws a card at the end of their turn, and loses it to a player whose creature
// deals them combat damage. Each table keeps when it became the monarch (s.monarch); the newest wins.
function becomeMonarch(s) {
  const other = s.bot ? s.bot.s : lastTables.find(t => t && t.bot && t.bot.s === s); // your game links Opp's table; Opp's is found from it
  const prev = other && other.monarch && other.monarch >= (s.monarch || 0) ? other : null;
  s.monarch = Math.max(Date.now(), prev ? prev.monarch + 1 : 0);
  G.log(s, 'Became the monarch.');
  if (prev) crownTaken(s, prev);
  monarchWatch(s);
}
// Knights of the Black Rose: "Whenever an opponent becomes the monarch, if you were the monarch as the turn began, that player loses 2 life and
// you gain 2 life." (from: the table that had the crown up to now, read as having it when the turn began)
const BLACK_ROSE = /^whenever an opponent becomes the monarch, if you were the monarch as the turn began, that player loses (\w+) life and you gain (\w+) life\.?$/i;
function crownTaken(to, from) {
  const game = [to, from].find(t => t && t.bot); // your game (Opp's table hangs off it)
  if (!from || !from.zones || !game || !game.zones) return;
  for (const c of permanents(from)) {
    for (const l of oracleLines(c, lastDefOf)) {
      const m = BLACK_ROSE.exec(l);
      if (!m) continue;
      addLife(game, roleOf(to), -toNumber(m[1]));
      addLife(game, roleOf(from), toNumber(m[2]));
      G.log(from, `${c.name}: the new monarch loses ${m[1]} life and ${roleOf(from) === 'you' ? 'you gain' : 'Opp gains'} ${m[2]} life.`);
    }
  }
}
// Playing against Opp: 'you', 'opp' or null.
// Archivist of Gondor (any table's): "At the beginning of the monarch's end step, that player draws a card." Cards the monarch draws
// at their end step on top of the usual one.
const MONARCH_DRAW = /^at the beginning of the monarch's end step, that player draws a card\.?$/i;
const monarchExtra = (game, defOf) => [game, game.bot && game.bot.s].filter(Boolean).reduce((n, t) => n + permanents(t).filter(c => oracleLines(c, defOf).some(l => MONARCH_DRAW.test(l))).length, 0);
function monarchOf(game) {
  const a = game.monarch || 0;
  const b = (game.bot && game.bot.s.monarch) || 0;
  if (!a && !b) return null;
  return a >= b ? 'you' : 'opp';
}
// who ('you' or 'opp') dealt combat damage to the other: they take the crown if the other had it.
function takeMonarch(game, who) {
  const holder = monarchOf(game);
  if (!holder || holder === who) return;
  const [to, from] = who === 'you' ? [game, game.bot.s] : [game.bot.s, game];
  to.monarch = Math.max(Date.now(), (from.monarch || 0) + 1);
  delete from.monarch;
  G.log(to, `${who === 'you' ? 'You' : 'Opp'} dealt combat damage to the monarch and became the monarch.`);
  crownTaken(to, from);
  monarchWatch(to);
}

// "After this main phase, there is an additional combat phase": creatures that attacked can attack again.
function extraCombat(s) {
  creatures(s).filter(c => !oracleLines(c, lastDefOf).some(l => NEAR.REPEAT_ATTACK.test(l))).forEach(c => { delete c.attackedTurn; }); // Port Razer can't attack the one opponent again
  delete s.combatTapTurn;
  s.extraCombatTurn = s.turn; // Hexplate Wallbreaker's "first combat phase of the turn"
  G.log(s, 'An additional combat phase: creatures that attacked can attack again (once untapped).');
}

// Attackers are declared on table s: "whenever this attacks" triggers (combatTrigger), exalted (a
// creature attacking alone gets +1/+1 for each exalted), battle cry (each other attacker gets
// +1/+0) and annihilator N (opts.sacrifice(n, why) makes the defending player sacrifice).
// Returns [[attackerIid, tokenIid]] for tokens that entered attacking.
// opts.game: the whole game, so attack triggers can pick targets (autoTarget) and change life;
// opts.ctx: more of the context for yours (hitOpps); opts.info(inst): { player, mostLife } (see combatTrigger).
function declareAttack(s, insts, defOf, opts = {}) {
  insts = insts.filter(i => i && i.zone === 'battlefield');
  if (opts.game && opts.game.bot && insts.length) truceBroken(opts.game, defOf); // Tenuous Truce
  if (opts.game && opts.game.bot && insts.length) norinWary(opts.game, defOf);
  insts.forEach(i => { i.attacking = true; i.attackedNow = true; i.attackCount = (i.attackTurn === s.turn ? i.attackCount || 0 : 0) + 1; i.attackTurn = s.turn; }); // until endOfCombat ("each attacking creature"); attackedNow until the turn ends (Desert)
  const joined = [];
  const game = opts.game;
  // "the number of creatures attacking you" on the defending table (cleared at end of turn).
  const defending = game && (isOpps(game, s) ? game : game.bot && game.bot.s);
  if (defending) defending.attackersNow = insts.length;
  if (defending && defending.shrinkAttackers) insts.forEach(i => pumpBy(i, -defending.shrinkAttackers, 0)); // Tamiyo, Seasoned Scholar's +2
  if (defending) insts.forEach(i => { if (i.jaceShrink && i.jaceShrink.turn === defending.turn) pumpBy(i, -i.jaceShrink.n, 0); }); // Jace, Telepath Unbound's +1
  const ctxFor = inst => {
    if (!game) return null;
    if (isOpps(game, s)) return Object.assign(oppCtx(game, inst, defOf), { run: fn => onOpp(game, fn) });
    return Object.assign({ other: game.bot ? game.bot.s : null, defOf }, opts.ctx, { target: (eff, part, src) => { autoTarget(game, s, src || inst, eff, defOf); } });
  };
  // Wulfgar, Windcrag Siege (Mardu): an attack trigger of a permanent you control triggers an additional time.
  const times = attackTriggerTimes(s, defOf);
  insts.forEach(inst => { for (let k = 0; k < times; k++) combatTrigger(s, inst, 'attacks', defOf, ctxFor(inst), opts.info ? opts.info(inst) : {}).forEach(iid => joined.push([inst.iid, iid])); });
  // Jocasta: "Whenever you attack with your commander, if this card is in your graveyard, you may return it to the
  // battlefield tapped and attacking." (always: a free attacker; it goes after the same player as the commander)
  const cmd = insts.find(i => i.commander);
  if (cmd) {
    for (const c of s.zones.graveyard.map(iid => s.cards[iid]).filter(Boolean)) {
      if (oracleLines(c, defOf).some(l => /^whenever you attack with your commander, if this card is in your graveyard, (?:you may )?return it to the battlefield tapped and attacking\.?$/i.test(l))) joined.push([cmd.iid, returnAttacking(s, c)]);
    }
  }
  const stOf = inst => stats(inst, inst.bot || defOf(inst.id));
  // Attacking the monarch: Okoye's marked creature ("it gains double strike and trample until end of turn"), and
  // M'Baku: "Whenever a creature attacks one of your opponents, if that player is the monarch, that creature gets +1/+1 and gains trample until end of turn."
  if (game && game.bot && monarchOf(game) === (s === game ? 'opp' : 'you')) {
    for (const i of insts) {
      if (i.monarchAttack && i.monarchAttack.turn === s.turn) { i.pump = { pow: 0, tou: 0, ...i.pump, kw: [...new Set([...((i.pump && i.pump.kw) || []), ...i.monarchAttack.kws])] }; G.log(s, `${i.name} attacks the monarch: ${i.monarchAttack.kws.join(' and ')} until end of turn.`); }
    }
    for (const w of permanents(s)) {
      const mb = oracleLines(w, defOf).map(l => /^whenever a creature attacks one of your opponents, if that player is the monarch, that creature gets ([+-]\d+)\/([+-]\d+)(?: and gains (.+?))? until end of turn\.?$/i.exec(l)).find(Boolean);
      if (!mb) continue;
      for (const i of insts) { pumpBy(i, Number(mb[1]), Number(mb[2])); const kw = kwWords(mb[3]); if (kw.length) i.pump.kw = [...new Set([...(i.pump.kw || []), ...kw])]; }
      G.log(s, `${w.name}: the attackers get ${mb[1]}/${mb[2]}${mb[3] ? ` and ${mb[3]}` : ''} until end of turn.`);
    }
  }
  // Melee: +1/+1 for each opponent attacked (one here).
  insts.filter(i => stOf(i).kw.has('melee')).forEach(i => { pumpBy(i, 1, 1); G.log(s, `${i.name} (melee) gets +1/+1 until end of turn.`); });
  // Dethrone: a +1/+1 counter when it attacks the player with the most life (or tied). Myriad: no other opponents here.
  if (game && game.bot) {
    const mine = s === game ? game.life : game.oppLife;
    const theirs = s === game ? game.oppLife : game.life;
    insts.filter(i => stOf(i).kw.has('dethrone') && theirs >= mine).forEach(i => { G.counter(s, i.iid, '+1/+1', 1, { effect: true }); G.log(s, `${i.name} (dethrone) got a +1/+1 counter.`); });
  }
  // Vengeful Ancestor: "Whenever a goaded creature attacks, it deals 1 damage to its controller."
  if (game) {
    for (const inst of insts.filter(i => i.goad)) {
      for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
        for (const w of permanents(t)) {
          const m = oracleLines(w, defOf).map(l => /^whenever a goaded creature attacks, it deals (\d+) damage to its controller\.?$/i.exec(l)).find(Boolean);
          if (m) { addLife(game, s === game ? 'you' : 'opp', -Number(m[1])); G.log(s, `${w.name}: goaded ${inst.name} attacked and dealt ${m[1]} damage to its controller.`); }
        }
      }
    }
  }
  if (insts.length === 1) {
    const n = permanents(s).filter(p => (G.isCreature(p) ? stOf(p).kw.has('exalted') : kwOf(p, defOf).has('exalted'))).length;
    if (n) {
      pumpBy(insts[0], n, n);
      G.log(s, `Exalted: ${insts[0].name} attacks alone and gets +${n}/+${n} until end of turn.`);
    }
  }
  const all = [...insts, ...joined.map(([, iid]) => s.cards[iid]).filter(Boolean)];
  for (const inst of insts) {
    const st = stOf(inst);
    if (st.kw.has('battle cry')) {
      all.filter(c => c !== inst).forEach(c => pumpBy(c, 1, 0));
      G.log(s, `${inst.name} (battle cry): each other attacking creature gets +1/+0.`);
    }
    const an = kwN(st, 'annihilator');
    if (an && opts.sacrifice) opts.sacrifice(an, `${inst.name} (annihilator ${an})`);
  }
  return joined;
}

// After combat on both tables: "return it to its owner's hand at end of combat" (Wall of Junk).
function combatOver(game) {
  for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
    for (const c of creatures(t).filter(x => x.bounceAfterCombat)) {
      G.move(t, c.iid, 'hand');
      G.log(t, `${c.name} returned to its owner's hand at end of combat.`);
    }
    for (const c of creatures(t).filter(x => x.exileAfterCombat)) { // Flamerush Rider's copy
      G.move(t, c.iid, 'exile');
      G.log(t, `${c.name} (a token copy) is exiled at end of combat.`);
    }
    for (const c of creatures(t).filter(x => x.bounceAfterCombat)) { // Arthur, Marigold Knight
      delete c.bounceAfterCombat;
      G.move(t, c.iid, c.commander ? 'command' : 'hand');
      G.log(t, `${c.name} returned to its owner's hand at end of combat.`);
    }
    for (const c of Object.values(t.cards).filter(x => x.sacAfterCombat)) { // it blocked a Ring-bearer (becameBlocked)
      delete c.sacAfterCombat;
      if (c.zone !== 'battlefield') continue;
      G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
      sacrificed(game, t, c, lastDefOf, null);
      G.log(t, `${c.name} blocked a Ring-bearer, so it's sacrificed at end of combat.`);
    }
  }
}

// End of combat: decayed creatures that attacked are sacrificed.
function endOfCombat(s, attackers, defOf) {
  attackers.filter(c => c && c.flipAfterCombat && c.zone === 'battlefield').forEach(c => { delete c.flipAfterCombat; delete c.attacking; transformNow(s, c, defOf); }); // Conqueror's Galleon
  attackers.filter(c => c && c.zone === 'battlefield' && oracleLines(c, defOf).some(l => NEAR.DRAGSTER.test(l))).forEach(c => { G.counter(s, c.iid, 'velocity', 1, { effect: true }); if (((c.counters || {}).velocity || 0) >= 2) { G.move(s, c.iid, 'graveyard'); G.drawCards(s, 2, !!s.bot); G.log(s, `${c.name}: sacrificed; drew two cards.`); } }); // Daredevil Dragster
  if (attackers.length) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.LARA_RAID.test(l))).forEach(() => runEffect(s, 'create a treasure token', { defOf })); // Lara Croft
  creatures(s).forEach(c => { delete c.attacking; });
  attackers.forEach(c => { if (c && c.outriggerTop && c.zone === 'battlefield') { delete c.outriggerTop; G.move(s, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'library'); G.log(s, `${c.name} went on top of its owner's library.`); } }); // Saprazzan Outrigger
  for (const inst of attackers) {
    if (!inst || inst.zone !== 'battlefield' || !stats(inst, inst.bot || defOf(inst.id)).kw.has('decayed')) continue;
    G.log(s, `${inst.name} (decayed) is sacrificed at end of combat.`);
    G.move(s, inst.iid, inst.commander ? 'command' : 'graveyard');
  }
}

// Opp sacrifices n permanents (of a kind, like "creature", when what is given): tokens first, then
// its cheapest cards, lands last (unless it has plenty).
// Hithlain Rope: "This artifact can't be sacrificed." (left out of what Opp sacrifices and what you're offered: choiceIds)
const NO_SAC = /^this (?:artifact|creature|enchantment|permanent) can't be sacrificed\.?$/i;
const cantSac = (c, defOf) => oracleLines(c, defOf).some(l => NO_SAC.test(l));
function oppSacrifices(game, n, why, what) {
  const s = game.bot.s;
  const lands = permanents(s).filter(G.isLand).length;
  const cost = c => (c.token ? -10 : G.isLand(c) ? (lands >= 6 ? 0 : 50) : (c.bot ? c.bot.cmc : 0) + 1);
  const gone = permanents(s).filter(c => (!what || isA(c, what)) && !cantSac(c, lastDefOf)).sort((a, b) => cost(a) - cost(b)).slice(0, n);
  gone.forEach(c => { moveOpps(s, c); sacrificed(game, s, c, lastDefOf); });
  if (gone.length) G.log(game, `${why}: Opp sacrificed ${andList(gone.map(c => c.name))}.`);
  else if (what) G.log(game, `${why}: Opp had no ${what} to sacrifice.`);
}
// Table t sacrificed inst (already moved): "Whenever a player sacrifices a permanent, …" (Merchant of Venom), "… another permanent"
// (Mazirek), "Whenever you sacrifice a creature, draw a card." (Smothering Abomination). Called where sacrifices happen.
const SAC_WATCH = /^whenever you sacrifice (another )?(?:an? )?(nontoken )?(\w+(?: or \w+)?)( during your turn)?, (?:you may )?(.+)$/i;
const OPP_SAC_POISON = /^whenever an opponent sacrifices a noncreature token, that player gets (\w+) poison counters\.?$/i;
const BRUSHRAZER = /^during your turn, as long as you've sacrificed a nontoken permanent this turn, you may play cards exiled with this creature\.?$/i;
function sacrificed(game, t, inst, defOf, ctx = null) {
  if (!game || !inst) return;
  if (isA(inst, 'artifact')) t.artifactSacTurn = t.turn; // Furtive Courier
  if (oracleLines(inst, defOf).some(l => NEAR.BIOLUME_SAC.test(l))) inst.biolumeBack = true; // Biolume Egg (nearPhase: at the next end step)
  if (isA(inst, 'clue')) permanents(t).filter(w => !w.flipped && oracleLines(w, defOf).some(l => NEAR.SLEUTH_CLUE.test(l))).forEach(w => transformNow(t, w, defOf)); // Daring Sleuth
  // Esoteric Duplicator: an artifact of yours sacrificed: pay {2} for a token copy (made now)
  if (isA(inst, 'artifact') && permanents(t).concat([inst]).some(w => oracleLines(w, defOf).some(l => NEAR.DUPLICATOR.test(l))) && G.autoPay(JSON.parse(JSON.stringify(t)), '{2}')) { G.autoPay(t, '{2}'); G.createToken(t, { id: inst.id, name: inst.name, typeLine: front(inst.typeLine) }, { quiet: true }); }
  // Legate Lanius (the other side's): a +1/+1 counter for each creature sacrificed
  if (G.isCreature(inst)) [game, game.bot && game.bot.s].filter(w => w && w !== t).forEach(w => permanents(w).filter(c => oracleLines(c, defOf).some(l => NEAR.LANIUS.test(l))).forEach(c => G.counter(w, c.iid, '+1/+1', 1, { effect: true })));
  // It That Betrays (the other side's): a nontoken permanent sacrificed comes over
  const betrayer = !inst.token && [game, game.bot && game.bot.s].filter(w => w && w !== t).find(w => permanents(w).some(c => oracleLines(c, defOf).some(l => NEAR.IT_BETRAYS.test(l))));
  if (betrayer && t.cards[inst.iid] === inst && inst.zone === 'graveyard') { const c = takeCard(t, inst.iid, betrayer, 'exile', { quiet: true, defOf }); if (c) { G.move(betrayer, c.iid, 'battlefield', { put: true }); G.log(betrayer, `It That Betrays: took ${c.name}.`); } }
  for (const w of [game, game.bot && game.bot.s].filter(Boolean)) {
    for (const c of permanents(w)) {
      for (const line of oracleLines(c, defOf)) {
        let m = /^whenever a player sacrifices (another )?(?:a )?(\w+), (?:you may )?(.+)$/i.exec(line);
        if (m && !(m[1] && c === inst) && cardFits(inst, m[2])) { fireOn(game, w, c, `${inst.name} was sacrificed`, m[3], w === game && t === game ? ctx : null, defOf); continue; }
        // Ashling, the Limitless: "Whenever you sacrifice a nontoken Elemental, create a token that's a copy of it. The token gains haste until end
        // of turn. At the beginning of your next end step, sacrifice it unless you pay {W}{U}{B}{R}{G}." (paid when it can be: runAtEnd)
        const ash = /^whenever you sacrifice a nontoken (\w+), create a token that's a copy of it\. the token gains haste until end of turn\. at the beginning of your next end step, sacrifice it unless you pay ((?:\{[^}]+\})+)\.?$/i.exec(line);
        if (ash) {
          if (w === t && !inst.token && isA(inst, singular(ash[1])) && t.cards[inst.iid]) {
            const tok = G.copyAsToken(t, inst.iid);
            if (tok) {
              if (inst.bot) tok.bot = inst.bot;
              tok.pump = { pow: 0, tou: 0, kw: ['haste'] };
              atNextEnd(game, t, { sacUnless: tok.iid, cost: ash[2], why: c.name });
              G.log(t, `${c.name}: a token copy of ${inst.name} with haste.`);
            }
          }
          continue;
        }
        // Prowling Geistcatcher: the sacrificed card is exiled with it (a token: a +1/+1 counter instead, since it's gone)
        if (B29.GEISTCATCHER.test(line)) {
          if (w === t && inst !== c && G.isCreature(inst)) {
            if (inst.token) { G.counter(t, c.iid, '+1/+1', 1, { effect: true }); G.log(t, `${c.name}: a +1/+1 counter (a token was sacrificed).`); } else if (inst.zone === 'graveyard') { G.move(t, inst.iid, 'exile'); inst.exiledWith = c.iid; G.log(t, `${c.name}: exiled ${inst.name}.`); }
          }
          continue;
        }
        m = SAC_WATCH.exec(line);
        if (m && w === t && cardFits(inst, m[3]) && !(m[1] && inst === c) && !(m[2] && inst.token) && !(m[4] && t.offTurn)) {
          // Evendo Brushrazer: "exile the top card of your library" (kept with it; playable on your turn: see below)
          if (/^exile the top card of your library\.?$/i.test(m[5])) {
            const top = t.zones.library[0];
            if (top) { G.move(t, top, 'exile'); t.cards[top].exiledWith = c.iid; G.log(t, `${c.name}: exiled ${t.cards[top].name}.`); }
          } else fireOn(game, w, c, `you sacrificed ${inst.name}`, m[5], w === game ? ctx : null, defOf);
        }
        const ps = w !== t && inst.token && !G.isCreature(inst) && OPP_SAC_POISON.exec(line);
        if (ps) { t.poison = (t.poison || 0) + (toNumber(ps[1]) || 0); G.log(t, `${c.name}: ${toNumber(ps[1])} poison counters.`); }
        // Evendo Brushrazer: "During your turn, as long as you've sacrificed a nontoken permanent this turn, you may play cards exiled with this creature."
        if (w === t && !inst.token && !t.offTurn && BRUSHRAZER.test(line)) t.zones.exile.map(iid => t.cards[iid]).filter(x => x.exiledWith === c.iid).forEach(x => { x.playable = { turn: t.turn }; });
        m = /^whenever you create or sacrifice a token, (?:you may )?(.+)$/i.exec(line); // Mirkwood Bats
        if (m && w === t && inst.token) fireOn(game, w, c, `you sacrificed ${inst.name}`, m[1], w === game ? ctx : null, defOf);
      }
    }
  }
}
// You sacrifice n permanents (of a kind, when what is given): you pick them (app.js shows game.mustSacrifice).
function youSacrifice(game, n, why, what) {
  if (!permanents(game).filter(c => !what || isA(c, what)).length) return;
  game.mustSacrifice = { n: ((game.mustSacrifice || {}).n || 0) + n, why, what: what || (game.mustSacrifice || {}).what || null };
}

// "Whenever Blood Artist or another creature dies", "Whenever a creature you control dies",
// "… or another creature or planeswalker you control dies", "a nontoken creature", "a creature an opponent controls".
const DIES_WATCH = /^whenever (?:(.+?) or )?(another |an? )(nontoken )?(.+?)( you control| an opponent controls| your opponents control)? dies, (?:you may )?(.+)$/i;

// Something died on table s (info: { counters it had, to: where it went }). Undying and persist
// bring it back; afterlife leaves Spirits; Blood Artist and friends on any table trigger.
const ZABAZ = /^if a modular triggered ability would put one or more \+1\/\+1 counters on a creature you control, that many plus one \+1\/\+1 counters are put on it instead\.?$/i;
function afterDeath(game, s, inst, info, defOf, ctx) {
  const kw = kwOf(inst, defOf);
  const had = info.counters || {};
  if (!inst.token && !inst.faceDown && inst.zone === 'graveyard' && s.cards[inst.iid]) {
    const back = (kw.has('undying') && !(had['+1/+1'] > 0) && '+1/+1') || (kw.has('persist') && !(had['-1/-1'] > 0) && '-1/-1');
    if (back) {
      G.move(s, inst.iid, 'battlefield');
      G.counter(s, inst.iid, back, 1, { effect: true });
      G.log(s, `${inst.name} (${back === '+1/+1' ? 'undying' : 'persist'}) came back with a ${back} counter.`);
    }
  }
  const spirits = (inst.bot ? (inst.bot.n || {}).afterlife : keywordNumbers(oracleText(inst, defOf)).afterlife) || 0;
  if (spirits) triggerTokens(s, inst, `create ${spirits} 1/1 white and black Spirit creature tokens with flying`, 'dies');
  // Modular (Arcbound Mouser): "When it dies, you may put its +1/+1 counters on target artifact creature." (your best other one)
  if (had['+1/+1'] > 0 && oracleLines(inst, defOf).some(l => /^modular\b/i.test(l))) {
    const to = creatures(s, c => c !== inst && isA(c, 'artifact')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    // Zabaz, the Glimmerwasp: "If a modular triggered ability would put one or more +1/+1 counters on a creature you control, that many plus one …"
    const plus = permanents(s).filter(c => oracleLines(c, defOf).some(l => ZABAZ.test(l))).length;
    if (to) { G.counter(s, to.iid, '+1/+1', had['+1/+1'] + plus, { effect: true }); G.log(s, `${inst.name} (modular): ${had['+1/+1'] + plus} +1/+1 counter${had['+1/+1'] + plus === 1 ? '' : 's'} on ${to.name}.`); }
  }
  // Mathas, Fiend Seeker's bounty counter: 'it has "When this creature dies, each opponent draws a card and gains 2 life."'
  if (had.bounty > 0 && game.bot && G.isCreature(inst)) {
    const o = s === game ? game.bot.s : game;
    G.drawCards(o, 1, o !== game);
    addLife(game, o === game ? 'you' : 'opp', 2);
    G.log(s, `${inst.name} died with a bounty counter: ${o === game ? 'you draw' : 'Opp draws'} a card and gain${o === game ? '' : 's'} 2 life.`);
  }
  if (!G.isCreature(inst) && !isPlaneswalker(inst)) return;
  const tables = [game, game.bot && game.bot.s].filter(Boolean);
  if (G.isCreature(inst)) tables.forEach(t => { t.deathsThisTurn = [...(t.deathsThisTurn || []), inst.name]; if (!inst.token) t.nontokenDeaths = (t.nontokenDeaths || 0) + 1; }); // Ebondeath; Gadrak (nontokenDeaths)
  if (G.isCreature(inst)) { if (s.myDeathsTurn !== s.turn) { s.myDeathsTurn = s.turn; s.myDeaths = 0; s.myDead = []; } s.myDeaths++; } // Gorma: "each creature that died under your control this turn"
  // Brimaz, Blight of Oreskos: "if a Phyrexian died under your control this turn" (what they were: their types)
  if (G.isCreature(inst)) s.myDead = [...(s.myDead || []), { typeLine: inst.typeLine, extraTypes: inst.extraTypes, changeling: inst.changeling, token: !!inst.token }];
  for (const t of tables) {
    // Morbid Opportunist: "Whenever one or more other creatures die, draw a card. This ability triggers only once each turn."
    for (const w of permanents(t).filter(w => w !== inst && G.isCreature(inst))) {
      if (!oracleLines(w, defOf).some(l => /^whenever one or more other creatures die, draw a card\. this ability triggers only once each turn\.?$/i.test(l)) || w.onceDie === t.turn) continue;
      w.onceDie = t.turn;
      G.drawCards(t, 1, isOpps(game, t));
      G.log(t, `${w.name}: a creature died, so a card was drawn.`);
    }
    // Nether Traitor (in the graveyard): "Whenever another creature is put into your graveyard from the battlefield, you may pay {B}. If you
    // do, return this card from your graveyard to the battlefield." (paid when it can be)
    if (t === s && G.isCreature(inst) && info.to === 'graveyard') {
      for (const c of t.zones.graveyard.map(iid => t.cards[iid]).filter(c => c && c !== inst)) {
        const m = oracleLines(c, defOf).map(l => /^whenever another creature is put into your graveyard from the battlefield, you may pay ((?:\{[^}]+\})+)\. if you do, return this card from your graveyard to the battlefield\.?$/i.exec(l)).find(Boolean);
        if (!m) continue;
        const pays = isOpps(game, t) ? affordable(t, m[1], 0) : !!G.autoPay(JSON.parse(JSON.stringify(t)), m[1]);
        if (!pays) continue;
        if (isOpps(game, t)) onOpp(game, () => G.autoPay(t, m[1])); else G.autoPay(t, m[1]);
        G.move(t, c.iid, 'battlefield', { put: true });
        G.log(t, `${c.name}: paid ${m[1]} and returned to the battlefield.`);
      }
    }
    const watchers = permanents(t).filter(w => w !== inst);
    if (t === s) watchers.push(inst); // "Blood Artist or another creature dies" sees itself die
    for (const w of watchers) {
      for (const raw of oracleLines(w, defOf)) {
        // Boggart Shenanigans: "Whenever another Goblin you control is put into a graveyard from the battlefield, …" (the same as dying)
        const line = raw.replace(/ is put into a graveyard from the battlefield, /i, ' dies, ');
        const m = DIES_WATCH.exec(line);
        if (!m || KONRAD.test(line)) continue; // Syr Konrad: cardMoved
        // The one that died sees itself only with "Blood Artist or another creature".
        if (w === inst && !(m[1] && isSelf(m[1], w))) continue;
        if (m[3] && inst.token) continue;
        // The Reaper, Necroskitter: "a creature an opponent controls with a -1/-1 counter on it" (the counters it died with; whose, before it).
        let what = m[4];
        let whose = m[5];
        const wc = /^(.+?) with (?:an? ([\w+/-]+) counter|an? counter|(?:one or more )?counters) on it$/i.exec(what);
        if (wc) {
          what = wc[1];
          if (!(wc[2] ? had[wc[2].toLowerCase()] > 0 : Object.values(had).some(v => v > 0))) continue;
          const ow = /^(.+?)( you control| an opponent controls| your opponents control)$/i.exec(what);
          if (ow) { what = ow[1]; whose = ow[2]; }
        }
        if (!what.split(/\s+or\s+/).some(x => isA(inst, x))) continue;
        if (whose && (/you control/i.test(whose) ? t !== s : t === s)) continue;
        // Massacre Girl, Known Killer: "if its toughness was less than 1, draw a card".
        let effect = m[6];
        // Blowfly Infestation: "if it had a -1/-1 counter on it, put a -1/-1 counter on target creature".
        const hadIt = /^if it had an? ([\w+/-]+) counter on it, (.+)$/i.exec(effect);
        if (hadIt) {
          if (!(had[hadIt[1].toLowerCase()] > 0)) continue;
          effect = hadIt[2];
        }
        const cond = /^if its toughness was less than (\d+), (.+)$/i.exec(effect);
        if (cond) {
          if (!(toughnessAtDeath(inst, info, defOf) < Number(cond[1]))) continue;
          effect = cond[2];
        }
        // ctx.dead: the creature that died (Avacyn's "return that card", Atla Palani, Rienne).
        t.deadCounters = Object.values(had).reduce((k, v) => k + (v > 0 ? v : 0), 0); // Puca's Covenant: "the number of counters on that creature"
        // Hateful Eidolon: "draw a card for each Aura you controlled that was attached to it" (yours on Opp's: 'you:<iid>', see syncAuras)
        t.deadAuras = Object.keys(info.boosts || {}).filter(id => (t === s ? !id.startsWith('you:') && t.cards[id] && G.isAura(t.cards[id]) : t === game && id.startsWith('you:'))).length;
        runFor(game, t, w, effect, `${inst.name} died`, Object.assign({}, t === game ? ctx : {}, { dead: inst, deadT: s }), defOf);
      }
    }
    // "Whenever a creature dies this turn, …" (Massacre Girl), until the turn ends.
    for (const d of [...(t.delayed || [])]) {
      if (d.on !== 'dies' || !G.isCreature(inst)) continue;
      const src = t.cards[d.src] && t.cards[d.src].name === d.name ? t.cards[d.src] : { name: d.name, iid: d.src };
      runFor(game, t, src, d.effect, `${inst.name} died`, t === game ? ctx : null, defOf);
    }
  }
  if (G.isCreature(inst) && info.to === 'graveyard') recoverTriggers(game, s, inst, defOf, ctx);
  // Together Forever: "When that creature dies this turn, return that card to its owner's hand."
  if (inst.handIfDies && inst.zone === 'graveyard') { delete inst.handIfDies; G.move(s, inst.iid, 'hand'); G.log(s, `${inst.name} returned to its owner's hand (Together Forever).`); }
}

// Its toughness as it left the battlefield (Game.move's info has its counters, pumps and equipment).
function toughnessAtDeath(inst, info, defOf) {
  const was = Object.assign({}, inst, { counters: info.counters || {}, pump: info.pump, anthem: info.anthem, cda: info.cda, boosts: info.boosts, custom: info.custom || inst.custom });
  return stats(was, inst.bot || defOf(inst.id)).tou;
}

// Recover (Garza's Assassin): "When another creature is put into your graveyard from the
// battlefield, you may pay half your life, rounded up. If you do, return this card from your
// graveyard to your hand. Otherwise, exile this card." You're asked (ctx.recover, app.js); Opp pays
// mana when it can and life when it keeps 10 or more.
const RECOVER = /^recover\s*[—-]?\s*(.+?)\.?$/i;
const recoverCost = (inst, defOf) => { const m = oracleLines(inst, defOf).map(l => RECOVER.exec(l)).find(Boolean); return m ? m[1] : null; };
function recoverTriggers(game, s, dead, defOf, ctx) {
  for (const iid of [...s.zones.graveyard]) {
    const card = s.cards[iid];
    if (!card || card === dead || card.iid === dead.iid) continue;
    const cost = recoverCost(card, defOf);
    if (!cost) continue;
    if (s === game && ctx && ctx.recover) { ctx.recover(card, cost); continue; }
    const who = s === game ? 'you' : 'opp';
    const half = /^pay half your life, rounded up$/i.test(cost) ? Math.ceil(Math.max(0, lifeOf(game, who)) / 2) : 0;
    const mana = /^(\{[^}]+\})+$/.test(cost);
    const pay = half ? lifeOf(game, who) - half >= 10 : mana && affordable(s, cost, 0);
    applyRecover(game, s, iid, pay, defOf);
  }
}
// Pays the recover cost and returns the card to its owner's hand (pay), or exiles it.
function applyRecover(game, s, iid, pay, defOf) {
  const card = s.cards[iid];
  if (!card || card.zone !== 'graveyard') return;
  const cost = recoverCost(card, defOf) || '';
  const who = s === game ? 'you' : 'opp';
  if (pay) {
    if (/^pay half your life, rounded up$/i.test(cost)) addLife(game, who, -Math.ceil(Math.max(0, lifeOf(game, who)) / 2));
    else if (/^(\{[^}]+\})+$/.test(cost)) { if (who === 'opp') onOpp(game, () => G.autoPay(s, cost)); else G.autoPay(s, cost); }
    G.move(s, iid, 'hand');
    G.log(s, `${card.name} (recover): paid ${/^pay/i.test(cost) ? cost.replace(/^pay /i, '') : cost} and returned it to ${who === 'you' ? 'your' : "Opp's"} hand.`);
  } else {
    G.move(s, iid, 'exile');
    G.log(s, `${card.name} (recover): not paid, so it was exiled.`);
  }
}

// Syr Konrad: "Whenever another creature dies, or a creature card is put into a graveyard from
// anywhere other than the battlefield, or a creature card leaves your graveyard, Syr Konrad deals 1
// damage to each opponent." Run for every card that changes zones (G.hooks.moved), on table s.
const KONRAD = /^whenever another creature dies, or a creature card is put into a graveyard from anywhere other than the battlefield, or a creature card leaves your graveyard, (?:you may )?(.+)$/i;
// Rat King, Pale Piper: "Whenever Rat King or another nontoken creature you control leaves the battlefield, …"
// (not into a quoted ability: Hofri Ghostforge's token's "When this token leaves the battlefield, …")
const LEAVES_WATCH = /^whenever (?:([^",]+?) or )?(another |an? )?(nontoken )?([^",]+?)( you control)? leaves the battlefield, (?:you may )?(.+)$/i;
// The Sultai graveyard watchers. Crawling Sensation: "Whenever one or more land cards are put into your graveyard from anywhere for the first
// time each turn, create a 1/1 green Insect creature token." Kishla Skimmer: "Whenever a card leaves your graveyard during your turn, draw a card.
// This ability triggers only once each turn." River Kelpie: "Whenever this creature or another permanent enters from a graveyard, draw a card."
// Colossal Grave-Reaver: "Whenever one or more creature cards are put into your graveyard from your library, put one of them onto the battlefield."
const LAND_TO_GRAVE = /^whenever one or more land cards are put into your graveyard from anywhere for the first time each turn, (.+)$/i;
const LEAVE_GRAVE = /^whenever a card leaves your graveyard during your turn, (.+?)\. this ability triggers only once each turn\.?$/i;
const KELPIE = /^whenever this creature or another permanent enters from a graveyard, (.+)$/i;
const KELPIE_CAST = /^whenever a player casts a spell from a graveyard, (.+)$/i; // (spellCast)
const REAVER = /^whenever one or more creature cards are put into your graveyard from your library, put one of them onto the battlefield\.?$/i;
const VINECRASHER = /^whenever a land card is put into a graveyard from anywhere, you may pay ((?:\{[^}]+\})+)\. if you do, return this card from your graveyard to your hand\.?$/i;
const DEFENSE = /^whenever a permanent you control leaves the battlefield, if it had counters on it, put those counters on target permanent you control\.?$/i;
const MARVEL = /^whenever a permanent you control is put into a graveyard(?: from the battlefield)?, (?:you may )?(.+)$/i;
function graveWatch(game, s, inst, from, to, defOf, ctx) {
  if (!game || !game.zones) return;
  const yours = t => (t === game ? ctx : null);
  // Centaur Vinecrasher (in a graveyard): a land card went to a graveyard; Opp pays when it can, you when your lands can.
  if (to === 'graveyard' && G.isLand(inst)) {
    for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
      for (const c of t.zones.graveyard.map(iid => t.cards[iid]).filter(c => c && c !== inst)) {
        const v = oracleLines(c, defOf).map(l => VINECRASHER.exec(l)).find(Boolean);
        if (!v) continue;
        const pays = isOpps(game, t) ? affordable(t, v[1], 0) : !!G.autoPay(JSON.parse(JSON.stringify(t)), v[1]);
        if (!pays) continue;
        if (isOpps(game, t)) onOpp(game, () => G.autoPay(t, v[1])); else G.autoPay(t, v[1]);
        G.move(t, c.iid, 'hand');
        G.log(t, `${c.name}: paid ${v[1]} and returned to ${isOpps(game, t) ? "Opp's" : 'your'} hand.`);
      }
    }
  }
  // Eumidian Hatchery: "When this land is put into a graveyard from the battlefield, …" (a land's own)
  if (from === 'battlefield' && to === 'graveyard' && G.isLand(inst)) {
    const h = oracleLines(inst, defOf).map(l => /^when this land is put into a graveyard from the battlefield, (.+)$/i.exec(l)).find(Boolean);
    if (h) runFor(game, s, inst, h[1], 'went to the graveyard', yours(s), defOf);
  }
  // The Gitrog Monster: "Whenever one or more land cards are put into your graveyard from anywhere, draw a card." (once for each batch)
  if (to === 'graveyard' && G.isLand(inst)) {
    const mark = s.log[0] ? `${s.log[0].at}|${s.log[0].msg}` : '';
    for (const w of permanents(s)) {
      const g2 = oracleLines(w, defOf).map(l => /^whenever one or more land cards are put into your graveyard from anywhere, (?:you may )?(.+)$/i.exec(l)).find(Boolean);
      if (!g2 || w.gitrogMark === mark) continue;
      w.gitrogMark = mark;
      runFor(game, s, w, g2[1], `${inst.name} went to the graveyard`, yours(s), defOf);
    }
  }
  if (from === 'battlefield' && to !== 'battlefield') {
    const had = (inst.lastInfo && inst.lastInfo.counters) || {};
    for (const w of permanents(s).filter(w => w !== inst)) {
      if (!oracleLines(w, defOf).some(l => DEFENSE.test(l))) continue;
      const to2 = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
      const moved = Object.entries(had).filter(([k, v]) => v > 0 && !BAD_COUNTERS.test(k));
      if (!to2 || !moved.length) continue;
      moved.forEach(([k, v]) => G.counter(s, to2.iid, k, v, { effect: true }));
      G.log(s, `${w.name}: ${inst.name}'s counters went onto ${to2.name}.`);
    }
  }
  if (from === 'graveyard' && to !== 'graveyard' && /\b(instant|sorcery)\b/i.test(front(inst.typeLine || ''))) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.MURKTIDE_GROW.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true })); // Murktide Regent
  if (from === 'library' && to === 'graveyard' && oracleLines(inst, defOf).some(l => NEAR.NARCOMOEBA.test(l))) { G.move(s, inst.iid, 'battlefield', { put: true }); G.log(s, `${inst.name} came from the graveyard onto the battlefield.`); } // Narcomoeba
  if (to === 'graveyard') permanents(s).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.ENERGY_FIELD_SAC.test(l))).forEach(w => { G.move(s, w.iid, 'graveyard'); G.log(s, `${w.name} was sacrificed.`); }); // Energy Field
  if (to === 'library' && from !== 'library') [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.WAN_LIBRARY.test(l))).forEach(w => { w.wanPending = true; })); // Wan Shi Tong (refreshGrants makes the tokens)
  if (from === 'battlefield' && to === 'hand' && !G.isLand(inst)) permanents(s).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.JUSTICE_BOUNCED.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true })); // Justice, Vance Astrovik
  if (to === 'graveyard') permanents(s).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.QUEST_GRAVE.test(l))).forEach(w => G.counter(s, w.iid, 'quest', 1)); // Quest for Ancient Secrets
  if (to === 'library' && from !== 'library') [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.LIBRARY_GROW.test(l))).forEach(w => G.counter(t, w.iid, '+1/+1', 1, { effect: true }))); // Dutiful Knowledge Seeker (each card)
  if (from === 'battlefield' && to === 'graveyard' && isA(inst, 'artifact')) { const had = Object.entries((inst.lastInfo && inst.lastInfo.counters) || inst.counters || {}).filter(([k, v]) => v > 0 && !BAD_COUNTERS.test(k)); if (had.length) permanents(s).filter(w => w !== inst && oracleLines(w, defOf).some(l => /^whenever an artifact you control is put into a graveyard from the battlefield, if it had counters on it, put those counters on up to one target artifact or creature you control\.?$/i.test(l))).slice(0, 1).forEach(w => { const to2 = permanents(s).filter(c => c !== inst && (G.isCreature(c) || isA(c, 'artifact'))).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (to2) { had.forEach(([k, v]) => G.counter(s, to2.iid, k, v, { effect: true })); G.log(s, `${w.name}: ${inst.name}'s counters went onto ${to2.name}.`); } }); } // Donatello, Mutant Mechanic
  if (from === 'battlefield' && to === 'graveyard') {
    for (const w of permanents(s).concat(inst.zone === 'graveyard' ? [inst] : [])) {
      const m = oracleLines(w, defOf).map(l => MARVEL.exec(l)).find(Boolean);
      if (m) runFor(game, s, w, m[1], `${inst.name} was put into a graveyard`, yours(s), defOf);
    }
  }
  if (to === 'graveyard' && !inst.token && G.isLand(inst) && s.landToGraveTurn !== s.turn) {
    const ws = permanents(s).flatMap(w => oracleLines(w, defOf).map(l => LAND_TO_GRAVE.exec(l)).filter(Boolean).map(m => ({ w, m })));
    if (ws.length) s.landToGraveTurn = s.turn;
    ws.forEach(({ w, m }) => runFor(game, s, w, m[1], `${inst.name} went to the graveyard`, yours(s), defOf));
  }
  if (from === 'graveyard' && !s.offTurn) {
    for (const w of permanents(s)) {
      const m = oracleLines(w, defOf).map(l => LEAVE_GRAVE.exec(l)).find(Boolean);
      if (!m || w.leaveGraveTurn === s.turn) continue;
      w.leaveGraveTurn = s.turn;
      runFor(game, s, w, m[1], `${inst.name} left the graveyard`, yours(s), defOf);
    }
  }
  // Along the Crooked Way: "Whenever a creature card leaves your graveyard, amass Goblins 1."
  if (from === 'graveyard' && G.isCreature(inst)) {
    for (const w of permanents(s)) {
      const m = oracleLines(w, defOf).map(l => VAMP.CROOKED.exec(l)).find(Boolean);
      if (m) runFor(game, s, w, m[1], `${inst.name} left the graveyard`, yours(s), defOf);
    }
  }
  // Angelic Renewal: "Whenever a creature is put into your graveyard from the battlefield, you may sacrifice this enchantment. If you do, return that
  // card to the battlefield." (a nontoken creature worth 2 or more mana; the first Renewal)
  if (from === 'battlefield' && to === 'graveyard' && !inst.token && G.isCreature(inst) && inst.zone === 'graveyard' && cmcOfInst(inst, defOf) >= 2) {
    const w = permanents(s).find(c => c !== inst && oracleLines(c, defOf).some(l => VAMP.RENEWAL.test(l)));
    if (w) {
      G.move(s, w.iid, 'graveyard');
      sacrificed(game, s, w, defOf, yours(s));
      if (inst.zone === 'graveyard') G.move(s, inst.iid, 'battlefield', { put: true });
      G.log(s, `${w.name}: sacrificed it and returned ${inst.name} to the battlefield.`);
    }
  }
  if (from === 'graveyard' && to === 'battlefield') {
    for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
      for (const w of permanents(t)) {
        const m = oracleLines(w, defOf).map(l => KELPIE.exec(l)).find(Boolean);
        if (m) runFor(game, t, w, m[1], `${inst.name} entered from a graveyard`, yours(t), defOf);
      }
    }
  }
  if (from === 'library' && to === 'graveyard' && G.isCreature(inst)) {
    for (const w of permanents(s)) {
      const mark = s.log[0] ? `${s.log[0].at}|${s.log[0].msg}` : '';
      if (!oracleLines(w, defOf).some(l => REAVER.test(l)) || w.reaverBatch === mark) continue;
      G.move(s, inst.iid, 'battlefield', { put: true });
      G.log(s, `${w.name}: ${inst.name} went onto the battlefield.`);
      w.reaverBatch = `${s.log[0].at}|${s.log[0].msg}`; // one for each batch milled together (mill logs once, after the batch)
      break;
    }
  }
}
function cardMoved(game, s, inst, from, to, defOf, ctx) {
  if (!inst || from === to || inst.faceDown) return;
  if (to === 'battlefield' && s && s.cards[inst.iid] === inst && inst.tapped && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.AMULET_VIGOR.test(l)))) { inst.tapped = false; G.log(s, `Amulet of Vigor untapped ${inst.name}.`); } // Amulet of Vigor
  if (to === 'graveyard' && from === 'battlefield' && s && s.cards[inst.iid] === inst && oracleLines(inst, defOf).some(l => NEAR.SHUFFLE_SELF_BACK.test(l))) { G.move(s, inst.iid, 'library'); G.shuffle(s); } // Lembas
  if (to === 'battlefield' && s && s.cards[inst.iid] === inst && isA(inst, 'artifact')) permanents(s).forEach(w => oracleLines(w, defOf).forEach(l => { const ae = NEAR.ARTIFACT_ENTERS.exec(l); if (ae && !(w === inst && /another/i.test(ae[1]))) { if (/^untap this creature\.?$/i.test(ae[2])) w.tapped = false; else runEffect(s, ae[2], { self: w, defOf, ...(game && s === game ? ctx || {} : {}) }); } })); // Arcbound Crusher, Battered Golem
  if (to === 'graveyard' && s && s.cards[inst.iid] === inst && /^Shuffle colossus back\.$/m.test(oracleLines(inst, defOf).join('\n'))) { G.move(s, inst.iid, 'library'); G.shuffle(s); G.log(s, `${inst.name} was shuffled into the library instead.`); return; } // Blightsteel, Darksteel Colossus
  if (to === 'graveyard' && s && s.cards[inst.iid] === inst && oracleLines(inst, defOf).some(l => NEAR.SHUFFLE_GRAVE_BACK.test(l))) { [...s.zones.graveyard].forEach(iid => G.move(s, iid, 'library')); G.shuffle(s); G.log(s, `${inst.name}: the graveyard was shuffled into the library.`); } // Kozilek, Ulamog, Emrakul
  if (from === 'graveyard' && to === 'battlefield' && s && game && s.cards[inst.iid] === inst) { const el = oracleLines(inst, defOf).map(l => NEAR.ENTERS_FROM_GRAVE_LOSE.exec(l)).find(Boolean); if (el) { const n = toNumber(el[1]) || 0; if (s === game) game.life -= n; else game.oppLife -= n; G.log(s, `${inst.name} entered from a graveyard: lost ${n} life.`); } } // Oscorp Industries
  if (from === 'battlefield' && s && inst.mechtitanParts) { const back = inst.mechtitanParts.filter(iid => s.cards[iid] && s.cards[iid].zone === 'exile'); delete inst.mechtitanParts; back.forEach(iid => { G.move(s, iid, 'battlefield', { put: true }); s.cards[iid].tapped = true; }); } // Mechtitan Core
  if (from === 'graveyard' && s && G.isCreature(inst)) s.creatureLeftGraveTurn = s.turn; // Syrix
  if (from === 'battlefield' && s && !G.isLand(inst)) s.nonlandLeftTurn = s.turn; // Chorale of the Void
  if (from === 'battlefield' && to === 'hand' && s) s.bouncedTurn = s.turn; // Barrin
  if (from === 'battlefield' && to === 'hand' && s && game && !G.isCreature(inst)) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => { if (t.tameshiTurn !== t.turn && permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.TAMESHI.test(l)))) { t.tameshiTurn = t.turn; G.drawCards(t, 1, t !== game); } }); // Tameshi
  if (to === 'exile' && s && s.cards[inst.iid] === inst && oracleLines(inst, defOf).some(l => NEAR.CAST_FROM_EXILE.test(l))) inst.playable = { forever: true }; // Misthollow Griffin
  if (from === 'battlefield' && s && game && isHistoric(inst)) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => w.attachedTo === inst.iid && oracleLines(w, defOf).some(l => NEAR.CURATOR_LEAVES.test(l))).forEach(() => G.drawCards(t, 2, t !== game))); // Curator's Ward
  if (to === 'graveyard' && s && s.cards[inst.iid] === inst && oracleLines(inst, defOf).some(l => NEAR.NEXUS.test(l))) { G.move(s, inst.iid, 'library'); G.shuffle(s); } // Nexus of Fate
  if (from === 'battlefield' && to !== 'graveyard' && s && game && G.isCreature(inst) && !inst.token) permanents(s).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.PORT_MAGE.test(l))).forEach(() => G.drawCards(s, 1, s !== game)); // Dour Port-Mage
  if (from === 'battlefield' && s && inst.zenosOf && game && game.bot) { const o = s === game ? game.bot.s : game; const z = o.cards[inst.zenosOf]; delete inst.zenosOf; if (z && z.zone === 'battlefield' && !z.flipped) transformNow(o, z, defOf); } // Zenos yae Galvus
  if (from === 'battlefield' && s && game && game.bot) { const o = s === game ? game.bot.s : game; permanents(s).filter(c => c.heresyBy === inst.iid && c.owner).forEach(c => { delete c.heresyBy; gainControl(s, c.iid, o, defOf); }); } // The Horus Heresy
  if (from === 'battlefield' && s && inst.luciusOf && game && game.bot) { const o = s === game ? game.bot.s : game; const l = o.cards[inst.luciusOf]; delete inst.luciusOf; if (l && l.zone === 'exile') G.move(o, l.iid, 'battlefield', { put: true }); } // Lucius the Eternal
  if (from === 'graveyard' && s && game && isA(inst, 'artifact')) permanents(s).forEach(w => { const im = oracleLines(w, defOf).map(l => NEAR.IMOTEKH.exec(l)).find(Boolean); if (im) runEffect(s, im[1], { self: w, defOf }); }); // Imotekh
  if (from === 'battlefield' && (to === 'graveyard' || to === 'exile') && s && game && isA(inst, 'artifact')) {
    [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).forEach(w => { const ma = oracleLines(w, defOf).map(l => NEAR.MATTER_ABSORPTION.exec(l)).find(Boolean); if (ma && w !== inst) G.counter(t, w.iid, '+1/+1', toNumber(ma[1]) || 0, { effect: true }); })); // Shard of the Void Dragon
    if (!inst.token) [...permanents(s), inst].forEach(w => { const ps = oracleLines(w, defOf).map(l => NEAR.PSYCHOMANCER.exec(l)).find(Boolean); if (ps && (w === inst || permanents(s).includes(w))) { addLife(game, s === game ? 'opp' : 'you', -Number(ps[1])); addLife(game, s === game ? 'you' : 'opp', Number(ps[1])); } }); // Psychomancer
  }
  if (to === 'graveyard' && s && ['hand', 'library', 'battlefield'].includes(from) && !inst.token && isDesert(inst, s, defOf) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.DESERT_WARFARE.test(l)))) inst.desertBack = true; // Desert Warfare (a Desert leaving the battlefield read as sacrificed)
  if (from === 'battlefield' && s && inst.uginCard && s.cards[inst.uginCard] && s.cards[inst.uginCard].zone === 'exile') { s.cards[inst.uginCard].faceDown = false; G.move(s, inst.uginCard, 'hand'); delete inst.uginCard; } // Ugin, the Ineffable
  if (to === 'graveyard' && s && PERM_TYPES.some(k => isA(inst, k)) && !inst.token) s.descendTurn = s.turn; // descend (Enterprising Scallywag)
  if (to === 'graveyard' && s && !inst.token) s.graveCount = { turn: s.turn, n: (s.graveCount && s.graveCount.turn === s.turn ? s.graveCount.n : 0) + 1 }; // Fraying Sanity
  if (to === 'graveyard' && game && game.bot) { const o = s === game ? game.bot.s : game; o.zones.exile.map(iid => o.cards[iid]).filter(c => c.suspended && ((c.counters || {}).time || 0) > 0 && oracleLines(Object.assign({}, c, { faceDown: false }), defOf).some(l => NEAR.NIHILITH.test(l))).forEach(c => { G.counter(o, c.iid, 'time', -1); if (!c.counters.time) timeTravelCast(o, c, { defOf }); }); } // Nihilith
  if (to === 'graveyard' && game && G.isLand(inst)) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.GROVEDANCER.test(l))).forEach(() => addLife(game, s === game ? 'you' : 'opp', 1)); // Skola Grovedancer
  if (to === 'graveyard' && G.isCreature(inst)) permanents(s).filter(w => w !== inst && !w.flipped && oracleLines(w, defOf).some(l => NEAR.SOULCIPHER.test(l))).forEach(w => { const n = Math.max(0, ((w.counters || {}).omen || 0) - 1); w.counters = { ...(w.counters || {}), omen: n }; if (!n) transformNow(s, w, defOf); }); // Soulcipher Board
  if (to === 'graveyard' && G.isLand(inst)) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.SLOGURK.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true })); // Slogurk
  if (from === 'battlefield' && to !== 'battlefield' && to !== 'graveyard' && G.isCreature(inst)) permanents(s).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.COSMOGRAPHER.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 2, { effect: true })); // Imperial Cosmographer
  if (from === 'battlefield' && to !== 'battlefield') { const ef = oracleLines(inst, defOf).map(l => NEAR.ERTAI_FAMILIAR.exec(l)).find(Boolean); if (ef) G.mill(s, toNumber(ef[1]) || 3); } // Ertai's Familiar
  if (from === 'battlefield' && to === 'graveyard' && G.isCreature(inst) && oracleLines(inst, defOf).some(l => NEAR.OCULUS_WHELP.test(l)) && permanents(s).some(c => c.flipped)) G.drawCards(s, 1, !!(game && s !== game)); // Oculus Whelp
  if (from === 'battlefield' && to === 'graveyard' && G.isCreature(inst) && oracleLines(inst, defOf).some(l => NEAR.DIVINER.test(l)) && creatures(s, c => c !== inst && isA(c, 'wizard')).length) G.drawCards(s, 1, !!(game && s !== game)); // Expedition Diviner
  if (to === 'graveyard' && isA(inst, 'artifact') && game) [game, game.bot && game.bot.s].filter(t => t && t.zones).forEach(t => permanents(t).concat(t.zones.graveyard.map(i => t.cards[i])).filter(a => a.attachedTo === inst.iid && oracleLines(a, defOf).some(l => NEAR.TOUCH_RETURN.test(l))).slice(0, 1).forEach(() => G.move(s, inst.iid, 'hand'))); // Tezzeret's Touch
  if (to === 'graveyard' && G.isLand(inst) && game) [game, game.bot && game.bot.s].filter(t => t && t.zones).forEach(t => permanents(t).filter(a => a.attachedTo === inst.iid && oracleLines(a, defOf).some(l => NEAR.GENJU_RETURN.test(l))).forEach(a => G.move(t, a.iid, 'hand'))); // Genju of the Falls (back to hand)
  if (to === 'battlefield' && from === 'hand' && G.isLand(inst)) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.FLUBS.test(l))).forEach(() => { if (!s.zones.hand.length) G.drawCards(s, 1, !!(game && s !== game)); else { const w = worstInHand(s); if (w) G.move(s, w, 'graveyard'); } }); // Flubs
  if (to === 'graveyard' && oracleLines(inst, defOf).some(l => NEAR.PROGENITUS_SHUFFLE.test(l))) { G.move(s, inst.iid, 'library'); G.shuffle(s); return; } // Progenitus
  if (to === 'graveyard' && game && game.bot) { const foe = s === game ? game.bot.s : game; if (foe.duskTurn === foe.turn) addLife(game, s === game ? 'you' : 'opp', -1); } // Duskmantle Guildmage
  if (to === 'battlefield' && from === 'hand' && G.isLand(inst) && isA(inst, 'island')) permanents(s).filter(w => w.tapped && oracleLines(w, defOf).some(l => NEAR.JOKUL_ISLAND.test(l))).forEach(w => { w.tapped = false; w.tappedFor = null; }); // Jokulmorder
  if (to === 'graveyard' && game && G.isCreature(inst) && s.sefrisTurn !== s.turn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.SEFRIS.test(l)))) { s.sefrisTurn = s.turn; venture(s, { defOf }); } // Sefris
  if (from === 'exile' && to === 'battlefield' && game && G.isLand(inst)) permanents(s).forEach(w => { const fd = oracleLines(w, defOf).map(l => NEAR.FALDORN.exec(l)).find(Boolean); if (fd) runEffect(s, fd[1].replace(/2\/2 green wolf/i, '2/2 green Wolf'), { self: w, defOf }); }); // Faldorn
  // Flayer of the Hatebound: a creature entering from your graveyard deals its power to the opponent's best creature it kills, else the opponent
  if (from === 'graveyard' && to === 'battlefield' && game && G.isCreature(inst) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.FLAYER.test(l)))) { const o = s === game ? game.bot && game.bot.s : game; const n = Math.max(0, num(factsOf(inst, defOf).power)); const c = o && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (n && c) applyTarget(game, o, c, { action: 'damage', n, what: 'creature' }, inst.name, defOf, s); else if (n) damagePlayer(game, s === game ? 'opp' : 'you', n, inst.name, defOf); }
  // Lorcan (the other side's): a creature card into this side's graveyard: bought for its mana value in life, as a Warlock; Lazav: a copy of it
  if (to === 'graveyard' && game && game.bot && G.isCreature(inst) && !inst.token) {
    const o = s === game ? game.bot.s : game;
    const mv = cmcOfInst(inst, defOf);
    const lorcan = permanents(o).find(w => oracleLines(w, defOf).some(l => NEAR.LORCAN.test(l)));
    if (lorcan && lifeOf(game, o === game ? 'you' : 'opp') > mv + 10 && s.cards[inst.iid] && s.cards[inst.iid].zone === 'graveyard') { addLife(game, o === game ? 'you' : 'opp', -mv); const mine = takeCard(s, inst.iid, o, 'graveyard', { quiet: true, defOf }); G.move(o, mine.iid, 'battlefield', { put: true }); mine.extraTypes = [...(mine.extraTypes || []), 'warlock']; }
    const lazav = permanents(o).find(w => oracleLines(w, defOf).some(l => NEAR.LAZAV.test(l)));
    if (lazav && num(factsOf(inst, defOf).power) > stats(lazav, factsOf(lazav, defOf)).pow) { const keep = oracleLines(lazav, defOf).filter(l => NEAR.LAZAV.test(l)); lazav.original = lazav.original || { id: lazav.id, name: lazav.name, typeLine: lazav.typeLine, bot: lazav.bot, copiedName: null }; lazav.id = inst.id; lazav.typeLine = `Legendary ${front(inst.typeLine).replace(/\blegendary\s+/i, '')}`; lazav.keepLines = keep; lazav.extraKw = [...new Set([...(lazav.extraKw || []), 'hexproof'])]; if (lazav.bot) lazav.bot = facts(defOf(inst.id) || { typeLine: lazav.typeLine }); }
  }
  // Izzet Chemister: an instant or sorcery exiled from your graveyard is one it exiled
  if (from === 'graveyard' && to === 'exile' && game && /\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && !inst.exiledWith) { const ch = permanents(s).find(w => oracleLines(w, defOf).some(l => /^\{\d+\}\{R\}, \{T\}, sacrifice this creature: cast any number of cards exiled with this creature without paying their mana costs\.?$/i.test(l))); if (ch) inst.exiledWith = ch.iid; }
  // Myth Unbound: your commander into the command zone: draw
  if (to === 'command' && inst.commander && game) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.MYTH_DRAW.test(l))).forEach(() => G.drawCards(s, 1, !!game.bot && s === game.bot.s));
  // Disa the Restless: a Lhurgoyf permanent card into your graveyard from anywhere but the battlefield: onto the battlefield
  if (to === 'graveyard' && from !== 'battlefield' && game) { const dz = permanents(s).map(w => oracleLines(w, defOf).map(l => NEAR.DISA.exec(l)).find(Boolean)).find(Boolean); if (dz && isA(inst, dz[1]) && (G.isLand(inst) || PERM_TYPES.some(k => isA(inst, k)))) G.move(s, inst.iid, 'battlefield', { put: true }); }
  // Coram: on your turn, your cards milled this turn can be cast from the graveyard
  if (from === 'library' && to === 'graveyard' && game && !s.offTurn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.CORAM_PLAY.test(l)))) inst.graveOkTurn = s.turn;
  if (from === 'graveyard' && game) { s.graveLeftTurn = s.turn; if (G.isCreature(inst)) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.CYAN.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true })); } // Gau, Cyan
  // Ranar, Hero of Bretagard: a card exiled from your hand, or a permanent exiled from the battlefield on your turn
  if (to === 'exile' && game && (from === 'hand' || from === 'battlefield')) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => { if (from === 'hand' ? t !== s : t.offTurn) return; permanents(t).forEach(w => { const ew = oracleLines(w, defOf).map(l => NEAR.EXILE_WATCH.exec(l)).find(Boolean); if (ew) runEffect(t, ew[1].replace(/^put that many \+1\/\+1 counters on this creature$/i, 'put a +1/+1 counter on this creature'), { self: w, defOf }); }); });
  // Phyrexian Ingester: the creature exiled as it enters (this turn, none imprinted yet)
  if (from === 'battlefield' && to === 'exile' && game && G.isCreature(inst) && !inst.token) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => w.enteredTurn === t.turn && !w.ingested && oracleLines(w, defOf).some(l => NEAR.INGESTER.test(l))).slice(0, 1).forEach(w => { w.ingested = true; inst.exiledWith = w.iid; }));
  // Soulherder (anyone's): a creature exiled from the battlefield
  if (from === 'battlefield' && to === 'exile' && game && G.isCreature(inst)) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.SOULHERDER.test(l))).forEach(w => G.counter(t, w.iid, '+1/+1', 1, { effect: true })));
  // Cosmic Intervention: your permanent going to the graveyard this turn is exiled, back at the end step
  if (from === 'battlefield' && to === 'graveyard' && game && s.cosmicTurn === s.turn && !inst.token) { G.move(s, inst.iid, 'exile'); atNextEnd(game, s, { fromExile: inst.iid, why: 'Cosmic Intervention' }); }
  // What went to a graveyard from the battlefield this turn (Gerrard's Hourglass Pendant, Moira)
  if (from === 'battlefield' && to === 'graveyard') inst.diedTurn = s.turn;
  // Patron of the Nezumi (the other side's): a permanent into this side's graveyard: 1 life
  if (from === 'battlefield' && to === 'graveyard' && game && game.bot) { const o = s === game ? game.bot.s : game; if (permanents(o).some(w => oracleLines(w, defOf).some(l => NEAR.PATRON.test(l)))) addLife(game, s === game ? 'you' : 'opp', -1); }
  // Theater of Horrors: cards exiled from your library on your turn can be played (read as any time)
  if (from === 'library' && to === 'exile' && !s.offTurn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.THEATER.test(l)))) inst.playable = { forever: true };
  // Bell Borca (anyone's): note the mana value of each card put into exile
  if (to === 'exile' && game) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.BELL_NOTE.test(l))).forEach(w => { const k = cmcOfInst(inst, defOf); w.bellNote = { turn: t.turn, max: Math.max(k, w.bellNote && w.bellNote.turn === t.turn ? w.bellNote.max : 0) }; }));
  // Yuma, Proud Protector: a Desert card put into your graveyard from anywhere
  if (to === 'graveyard' && game && isDesert(inst, s, defOf)) permanents(s).forEach(w => { const y = oracleLines(w, defOf).map(l => NEAR.YUMA_DESERT.exec(l)).find(Boolean); if (y) runEffect(s, y[1], { self: w, defOf, other: s === game ? game.bot && game.bot.s : game }); });
  // Endless Sands: your creature exiled from the battlefield is one it exiled (its "{2}, {T}: Exile target creature you control")
  if (from === 'battlefield' && to === 'exile' && G.isCreature(inst) && !inst.exiledWith) { const sands = permanents(s).find(w => oracleLines(w, defOf).some(l => /^return each creature card exiled with this land to the battlefield under its owner's control\.?$/i.test(l.split(': ').pop()))); if (sands && sands.tapped) inst.exiledWith = sands.iid; }
  // Sally Sparrow: another creature of yours left the battlefield: investigate (once a turn)
  if (from === 'battlefield' && game && G.isCreature(inst)) permanents(s).filter(w => w !== inst && w.sallyTurn !== s.turn && oracleLines(w, defOf).some(l => NEAR.SALLY.test(l))).forEach(w => { w.sallyTurn = s.turn; runEffect(s, 'investigate', { self: w, defOf }); });
  // The War Doctor (anyone's): a card put into exile adds a time counter
  if (to === 'exile' && game) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.WAR_DOCTOR_CLOCK.test(l))).forEach(w => G.counter(t, w.iid, 'time', 1, { effect: true })));
  // Dennick, Pious Apparition (anyone's, flipped): a creature card put into a graveyard investigates once a turn
  if (to === 'graveyard' && game && G.isCreature(inst)) for (const t of [game, game.bot && game.bot.s].filter(Boolean)) permanents(t).filter(w => w.flipped && w.dennickTurn !== t.turn && oracleLines(w, defOf).some(l => NEAR.DENNICK_INVESTIGATE.test(l))).forEach(w => { w.dennickTurn = t.turn; runEffect(t, 'investigate', { self: w, defOf }); });
  // Skeleton Crew: "Whenever one or more creature cards leave your graveyard, create a 2/2 black Skeleton Pirate creature token."
  if (from === 'graveyard' && game && G.isCreature(inst) && s.skeletonTurn !== `${s.turn}:${inst.iid}`) {
    s.skeletonTurn = `${s.turn}:${inst.iid}`;
    for (const w of permanents(s)) { const sk = oracleLines(w, defOf).map(l => NEAR.GRAVE_LEAVE_CREATURE.exec(l)).find(Boolean); if (sk) fireOn(game, s, w, `${inst.name} left the graveyard`, sk[1], s === game ? ctx : null, defOf); }
  }
  // Karmic Justice: one of your noncreature permanents went to the graveyard while the other side's effect resolved (oppDepth: Opp's)
  if (from === 'battlefield' && to === 'graveyard' && game && game.bot && !G.isCreature(inst) && (s === game) === (oppDepth > 0)) {
    const o = s === game ? game.bot.s : game;
    for (const w of permanents(s).filter(w => w !== inst)) {
      const k = oracleLines(w, defOf).map(l => NEAR.KARMIC.exec(l)).find(Boolean);
      if (k) fireOn(game, s, w, `${inst.name} was destroyed`, k[1].replace(/^destroy target permanent that opponent controls$/i, 'destroy target nonland permanent an opponent controls'), s === game ? { other: o, defOf, hitOpps: n => { game.oppLife -= n; }, target: (eff, part, from) => { autoTarget(game, game, from || w, eff, defOf); } } : null, defOf);
    }
  }
  // Vulturous Zombie (the other side's): "Whenever a card is put into an opponent's graveyard from anywhere, put a +1/+1 counter on this creature."
  if (to === 'graveyard' && game && game.bot && !inst.token) {
    const o = s === game ? game.bot.s : game;
    for (const w of permanents(o).filter(w => oracleLines(w, defOf).some(l => NEAR.VULTURE.test(l)))) G.counter(o, w.iid, '+1/+1', 1, { effect: true });
  }
  graveWatch(game, s, inst, from, to, defOf, ctx);
  // Undead Alchemist (the other side's): "Whenever a creature card is put into an opponent's graveyard from their library, exile that card and create a
  // 2/2 black Zombie creature token."
  if (from === 'library' && to === 'graveyard' && game && G.isCreature(inst)) {
    const o = s === game ? game.bot && game.bot.s : game;
    for (const w of o ? permanents(o) : []) {
      const ua = oracleLines(w, defOf).map(l => B29.ALCHEMIST_EXILE.exec(l)).find(Boolean);
      if (!ua || inst.zone !== 'graveyard') continue;
      G.move(s, inst.iid, 'exile');
      G.log(o, `${w.name}: exiled ${inst.name}.`);
      runEffect(o, ua[1], { self: w, defOf, other: s });
    }
  }
  // Gorex: "Whenever Gorex attacks or dies, …" (the attack: combatTrigger)
  if (from === 'battlefield' && to === 'graveyard' && game) {
    const ad = oracleLines(inst, defOf).map(l => B29.ATTACKS_OR_DIES.exec(l)).find(m => m && isSelf(m[1], inst));
    if (ad) fireOn(game, s, inst, `${inst.name} died`, ad[2], s === game ? ctx : null, defOf);
  }
  // Pain Distributor (the other side's): "Whenever an artifact an opponent controls is put into a graveyard from the battlefield, this creature
  // deals 1 damage to that player."
  if (from === 'battlefield' && to === 'graveyard' && game && isA(inst, 'artifact')) {
    const o = s === game ? game.bot && game.bot.s : game;
    for (const w of o ? permanents(o) : []) {
      const pd = oracleLines(w, defOf).map(l => B29.PAIN_ART.exec(l)).find(Boolean);
      if (pd) { addLife(game, s === game ? 'you' : 'opp', -Number(pd[1])); G.log(o, `${w.name}: ${pd[1]} damage (an artifact went to the graveyard).`); }
    }
  }
  // Thopter Shop: "Whenever one or more artifact creatures you control die, draw a card. This ability triggers only once each turn."
  if (from === 'battlefield' && to === 'graveyard' && game && isA(inst, 'artifact') && /\bcreature\b/i.test(front(inst.typeLine || ''))) {
    for (const w of permanents(s)) {
      const ts = w.shopTurn !== s.turn && oracleLines(w, defOf).map(l => B29.THOPTER_SHOP.exec(l)).find(Boolean);
      if (ts) { w.shopTurn = s.turn; fireOn(game, s, w, `${inst.name} died`, ts[1], s === game ? ctx : null, defOf); }
    }
  }
  // Oni-Cult Anvil: "Whenever one or more artifacts you control leave the battlefield during your turn, …" (once each turn)
  if (from === 'battlefield' && game && isA(inst, 'artifact') && !s.offTurn) {
    for (const w of permanents(s)) {
      const oa = w !== inst && w.anvilTurn !== s.turn && oracleLines(w, defOf).map(l => B29.ARTIFACTS_LEAVE.exec(l)).find(Boolean);
      if (!oa) continue;
      w.anvilTurn = s.turn;
      fireOn(game, s, w, `${inst.name} left`, oa[1], s === game ? ctx : null, defOf);
    }
  }
  // Champion (Wren's Run Packmaster): the card it exiled comes back when it leaves the battlefield (s.champions: its iid → that card's).
  if (from === 'battlefield' && s.champions && s.champions[inst.iid]) {
    const c = s.cards[s.champions[inst.iid]];
    delete s.champions[inst.iid];
    if (c && c.zone === 'exile') { G.move(s, c.iid, 'battlefield', { put: true }); G.log(s, `${inst.name} left the battlefield; ${c.name} returned.`); }
  }
  // Vigor (the Incarnations): "When Vigor is put into a graveyard from anywhere, shuffle it into its owner's library."
  if (to === 'graveyard' && !inst.token && oracleLines(inst, defOf).some(l => SHUFFLE_BACK.test(l) && isSelf(SHUFFLE_BACK.exec(l)[1], inst))) {
    G.move(s, inst.iid, 'library');
    G.shuffle(s);
    G.log(s, `${inst.name} was shuffled into its owner's library.`);
    return;
  }
  // Serra Paragon: a land played or a permanent spell cast from the graveyard uses it for the turn, and the card gains "When this permanent is
  // put into a graveyard from the battlefield, exile it and you gain 2 life."
  const fromGrave = from === 'graveyard' && to === 'battlefield' && !inst.castAftermath && !inst.escaped && inst.graveOkTurn !== s.turn && (inst.wasCast || G.isLand(inst));
  if (fromGrave && paragonFits(s, inst, defOf)) {
    s.paragonTurn = s.turn;
    inst.paragonExile = true;
    G.log(s, `${inst.name} came from the graveyard (Serra Paragon).`);
  } else if (fromGrave && muldrothaTypes(s, inst, defOf).length) {
    // Muldrotha: one of its permanent types is used for this turn.
    const type = muldrothaTypes(s, inst, defOf)[0];
    s.muldrotha = { turn: s.turn, types: [...(s.muldrotha && s.muldrotha.turn === s.turn ? s.muldrotha.types : []), type] };
    G.log(s, `${inst.name} came from the graveyard (Muldrotha: ${type}).`);
  } else if (fromGrave && inst.wasCast && graveKinds(s, inst, defOf).length && graveKinds(s, inst, defOf).every(k => k.once)) {
    s.graveOnceTurn = s.turn; // Gisa and Geralf: used for this turn (only when nothing else let it be cast)
    G.log(s, `${inst.name} was cast from the graveyard (once this turn).`);
  }
  if (from === 'battlefield' && to === 'graveyard' && inst.paragonExile) {
    delete inst.paragonExile;
    G.move(s, inst.iid, 'exile');
    addLife(game, isOpps(game, s) ? 'opp' : 'you', 2);
    G.log(s, `${inst.name} was exiled and 2 life gained (Serra Paragon).`);
  }
  // Hofri Ghostforge's token: "When this token leaves the battlefield, return the exiled card to its owner's graveyard."
  if (from === 'battlefield' && inst.returnOnLeave) {
    const c = s.cards[inst.returnOnLeave.iid];
    delete inst.returnOnLeave;
    if (c && c.zone === 'exile') { G.move(s, c.iid, 'graveyard'); G.log(s, `${inst.name} left: ${c.name} went back to the graveyard.`); }
  }
  // Laelia, the Blade Reforged: "Whenever one or more cards are put into exile from your library and/or your graveyard, put a +1/+1 counter
  // on Laelia." (cards moved together share s.moveSeq: once for them)
  if (to === 'exile' && (from === 'library' || from === 'graveyard')) {
    for (const w of permanents(s)) {
      for (const line of oracleLines(w, defOf)) {
        const m = /^whenever one or more cards are put into exile from your library and\/or your graveyard, (?:you may )?(.+)$/i.exec(line);
        if (!m || w.exileSeq === s.moveSeq) continue;
        w.exileSeq = s.moveSeq;
        fireOn(game, s, w, `${inst.name} was exiled from the ${from}`, m[1], isOpps(game, s) ? null : ctx, defOf);
      }
    }
  }
  // A Wicked Role: "When this Aura is put into a graveyard from the battlefield, each opponent loses 1 life."
  if (from === 'battlefield' && inst.roleKind === 'wicked' && game.bot) { addLife(game, isOpps(game, s) ? 'you' : 'opp', -1); G.log(s, 'Wicked Role: each opponent loses 1 life.'); }
  // Squee, the Immortal: castable from exile for as long as it's there.
  if (to === 'exile' && !inst.token && !inst.playable && oracleLines(inst, defOf).some(l => /^you may cast this card from your graveyard or from exile\.?$/i.test(l))) inst.playable = { forever: true };
  // Klaw: "Whenever you play a card from exile, Klaw gains indestructible until end of turn." (a card you were allowed to play from there)
  if (from === 'exile' && (to === 'battlefield' || to === 'stack') && inst.playable) {
    delete inst.playable;
    for (const w of permanents(s)) {
      for (const line of oracleLines(w, defOf)) {
        const m = /^whenever you play a card from exile, (?:you may )?(.+)$/i.exec(line);
        if (m) fireOn(game, s, w, `played ${inst.name} from exile`, m[1], isOpps(game, s) ? null : ctx, defOf);
      }
    }
  }
  // Quintorius, Spirit of Resilience: "Whenever one or more cards leave your graveyard, …" once for cards that leave
  // together (game.js counts s.moveSeq up for every other move).
  if (from === 'graveyard') {
    const fresh = s.graveBatch !== s.moveSeq;
    s.graveBatch = s.moveSeq;
    if (fresh) {
      for (const w of permanents(s)) {
        for (const line of oracleLines(w, defOf)) {
          const m = /^whenever one or more cards leave your graveyard, (?:you may )?(.+)$/i.exec(line);
          if (m) fireOn(game, s, w, `${inst.name} left your graveyard`, m[1], isOpps(game, s) ? null : ctx, defOf);
        }
      }
    }
  }
  // Colfenor's Urn: "Whenever a creature with toughness 4 or greater is put into your graveyard from the battlefield, you may exile it." (kept with the Urn)
  if (from === 'battlefield' && to === 'graveyard' && !inst.token && G.isCreature(inst) && s.cards[inst.iid]) {
    const urn = permanents(s).find(w => oracleLines(w, defOf).some(l => URN.test(l)));
    const k = urn && Number(URN.exec(oracleLines(urn, defOf).find(l => URN.test(l)))[1]);
    if (urn && toughnessAtDeath(inst, inst.lastInfo || {}, defOf) >= k) { G.move(s, inst.iid, 'exile'); inst.exiledWith = urn.iid; G.log(s, `${urn.name}: exiled ${inst.name}.`); }
  }
  if (from === 'battlefield') {
    s.leftThisTurn = true; // Rat King, Verminister's "if a permanent left the battlefield under your control this turn"
    // Opportunistic Dragon left: what it took goes back to its owner.
    for (const c of permanents(s).filter(c => c.heldBy === inst.iid)) giveBack(game, s, c, defOf);
    // Grasp of Fate left: what it exiled comes back under its owner's control.
    for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
      for (const c of t.zones.exile.map(iid => t.cards[iid]).filter(c => c && c.exiledUntil && c.exiledUntil.src === inst.iid && c.exiledUntil.by === roleOf(s))) {
        delete c.exiledUntil;
        delete c.playable; // Hostage Taker's hold on it ends
        // Kept on the other side (Hostage Taker): it goes back to its owner first.
        const home = c.owner && c.owner !== roleOf(t) ? (c.owner === 'you' ? game : game.bot && game.bot.s) : t;
        const back = home && home !== t ? takeCard(t, c.iid, home, 'exile', { defOf, quiet: true }) : c;
        G.move(home || t, back.iid, 'battlefield', { put: true });
        G.log(t, `${c.name} returned: ${inst.name} left the battlefield.`);
      }
    }
    // Primeval Spawn: "When this creature leaves the battlefield, …" (it's already gone). Bontu: "… dies or is put into exile from the battlefield, …" (the exile half).
    for (const line of oracleLines(inst, defOf)) {
      const m = /^when (.+?) leaves the battlefield, (?:you may )?(.+)$/i.exec(line) || (to === 'exile' && /^when(?:ever)? (.+?) dies or is put into exile from the battlefield, (?:you may )?(.+)$/i.exec(line));
      if (m && isSelf(m[1], inst)) runFor(game, s, inst, m[2], 'left the battlefield', s === game ? ctx : null, defOf);
    }
    const watchers = permanents(s).concat(inst);
    for (const w of watchers) {
      for (const line of oracleLines(w, defOf)) {
        const m = LEAVES_WATCH.exec(line);
        if (!m) continue;
        if (w === inst) {
          if (!(m[1] && isSelf(m[1], w))) continue; // the one that left sees itself only by name
        } else if (!m[2] || (m[3] && inst.token) || !isA(inst, m[4])) continue;
        runFor(game, s, w, m[6], `${inst.name} left the battlefield`, Object.assign({}, s === game ? ctx : {}, { leftCard: inst }), defOf); // Zurgo: ctx.leftCard
      }
    }
  }
  const creatureCard = /\bcreature\b/i.test(front(inst.typeLine));
  const dies = from === 'battlefield' && (to === 'graveyard' || (to === 'command' && inst.commander)) && G.isCreature(inst);
  const intoGrave = to === 'graveyard' && from !== 'battlefield' && creatureCard && !inst.token;
  const leaves = from === 'graveyard' && creatureCard;
  if (!dies && !intoGrave && !leaves) return;
  for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
    for (const w of permanents(t)) {
      if (w === inst) continue; // "another creature"
      for (const line of oracleLines(w, defOf)) {
        const m = KONRAD.exec(line);
        if (!m || (!dies && !intoGrave && !(leaves && t === s))) continue;
        runFor(game, t, w, m[1], `${inst.name} ${dies ? 'died' : intoGrave ? 'went to a graveyard' : 'left your graveyard'}`, t === game ? ctx : null, defOf);
      }
    }
  }
}

// "Whenever you cast a noncreature spell", "Magecraft — Whenever you cast or copy an instant or sorcery spell", …
const SHARES_TYPE = /^whenever you cast a spell that shares a creature type with this creature, (.+?)(\. this ability triggers only once each turn)?\.?$/i;
const MV_CLAUSE = / with mana value (\d+) or greater(?=,| from your hand,)/i;
const ONCE_EACH_TURN = /\.?\s*do this only once each turn\.?$/i;
const CAST_WATCH = /^(?:magecraft\s*[—-]\s*)?whenever you cast (?:or copy )?(?:an? )?(.*?)\s*spells?( of the chosen type)?( during an opponent's turn| during your turn)?, (?:you may )?(.+)$/i;

// A spell was cast on table s (a permanent spell is already on the battlefield, an instant or
// sorcery may be too): prowess, "whenever you cast" triggers, cascade and storm. ctx: as for runEffect, for yours.
const UNBOUND_DOUBLE = /^whenever you cast a permanent spell with a mana cost that contains \{x\}, double the value of x\.?$/i;
const UNBOUND_COPY = /^whenever you cast an instant or sorcery spell or activate an ability, if that spell's mana cost or that ability's activation cost contains \{x\}, copy that spell or ability\.(?: you may choose new targets for the copy\.?)?$/i;
function spellCast(game, s, spell, defOf, ctx) {
  if (s && s.zones && spell && cmcOfInst(spell, defOf) >= 4) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.FLARING_CINDER.test(l))).forEach(() => cinderLoot(s)); // Flaring Cinder
  if (s && s.zones && spell) creatures(s, w => w !== spell && oracleLines(w, defOf).some(l => NEAR.ILLUSORY_DEMON.test(l))).forEach(w => G.move(s, w.iid, w.commander ? 'command' : 'graveyard')); // Illusory Demon
  if (s && s.zones && spell) creatures(s).forEach(w => { const mm = oracleLines(w, defOf).map(l => NEAR.MIMIC_PAIR.exec(l)).find(Boolean); if (!mm) return; const want = [mm[1], mm[2]].map(k => ({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' })[k.toLowerCase()]); const cols = colorsOfInst(spell, defOf); if (!want.every(k => cols.includes(k))) return; const st = stats(w, factsOf(w, defOf)); pumpBy(w, Number(mm[3]) - st.pow, Number(mm[4]) - st.tou); w.pump = { ...w.pump, kw: [...new Set([...((w.pump && w.pump.kw) || []), mm[5] ? 'trample' : 'unblockable'])] }; }); // Shorecrasher/Riverfall Mimic
  if (s && s.zones && spell && /\bflash\b/i.test(oracleText(spell, defOf))) permanents(s).filter(w => w !== spell && oracleLines(w, defOf).some(l => NEAR.SLITHERWISP.test(l))).forEach(() => { G.drawCards(s, 1, !s.bot); if (game) addLife(game, s === game ? 'opp' : 'you', -1); }); // Slitherwisp
  if (s && s.zones) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.FLUBS.test(l))).forEach(() => { if (!s.zones.hand.length) G.drawCards(s, 1, !s.bot); else { const w = worstInHand(s); if (w) G.move(s, w, 'graveyard'); } }); // Flubs
  if (game && game.bot) { const o = s === game ? game.bot.s : game; permanents(o).filter(c => !G.isCreature(c) && isA(c, 'enchantment')).forEach(c => { const vb = oracleLines(c, defOf).map(l => NEAR.VEIL_BECOMES.exec(l)).find(Boolean); if (!vb || NEAR.VEILED_SERPENT.test(oracleLines(c, defOf).find(l => NEAR.VEIL_BECOMES.test(l)))) return; const pt = /(\d+)\/(\d+) (\w+) creature(?: with (\w+))?/i.exec(vb[1]); const mv = cmcOfInst(spell, defOf); if (pt) c.becomes = { pt: `${pt[1]}/${pt[2]}`, types: [pt[3].toLowerCase()], kw: pt[4] ? [pt[4].toLowerCase()] : [], forever: true }; else if (/each equal to that spell's mana value/i.test(vb[1])) c.becomes = { pt: `${mv}/${mv}`, types: ['illusion'], kw: [], forever: true }; if (c.becomes) G.log(o, `${c.name} became a creature.`); }); } // Veil of Birds, Veiled Sentry
  if (game && game.bot) { const o = s === game ? game.bot.s : game; permanents(o).filter(c => !G.isCreature(c) && isA(c, 'enchantment') && oracleLines(c, defOf).some(l => NEAR.VEILED_SERPENT.test(l))).forEach(c => { c.becomes = { pt: '4/4', types: ['serpent'], kw: [], forever: true, lines: ["This creature can't attack unless defending player controls an Island."] }; G.log(o, `${c.name} became a 4/4 Serpent.`); }); } // Veiled Serpent
  { const sk = spell && oracleLines(spell, defOf).map(l => NEAR.SKAAB_EXILE.exec(l)).find(Boolean); if (sk) s.zones.graveyard.map(iid => s.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf)).slice(0, toNumber(sk[1]) || 2).forEach(c => G.move(s, c.iid, 'exile')); } // Skaab Goliath, Skaab Ruinator's kin (the cheapest)
  if (game && game.bot) norinWary(game, defOf, spell);
  if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) s.anheloTurn = s.turn; // Anhelo: only the first one has casualty
  delete s.cultistNext; // Mutated Cultist: only the next spell
  if (spell.castFrom === 'graveyard' && (isA(spell, 'artifact') || isA(spell, 'human')) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.GANNON.test(l)))) s.gannonTurn = s.turn; // Arcade Gannon
  // Kozilek's Return (in your graveyard): an Eldrazi creature spell with mana value 7 or more
  if (G.isCreature(spell) && isA(spell, 'eldrazi')) s.zones.graveyard.map(iid => s.cards[iid]).forEach(c => { const kr = oracleLines(c, defOf).map(l => NEAR.KOZ_RETURN.exec(l)).find(Boolean); if (!kr || cmcOfInst(spell, defOf) < Number(kr[1])) return; G.move(s, c.iid, 'exile'); runEffect(s, `this card deals ${kr[2]} damage to each creature`, { self: c, defOf, other: game && game.bot ? (s === game ? game.bot.s : game) : null }); });
  // Titans' Vanguard: "When you cast this spell …"
  const tv = oracleLines(spell, defOf).map(l => NEAR.TITANS_VANGUARD.exec(l)).find(Boolean);
  if (tv) runEffect(s, tv[1], { self: spell, defOf });
  // Ancient Cellarspawn: a spell cast for less than its mana value (free, or discounted) costs the opponent the difference
  if (game && game.bot && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.CELLARSPAWN.test(l)))) {
    const mv = cmcOfInst(spell, defOf);
    const diff = Math.min(mv, spell.freeCast ? mv : selfDiscount(s, spell, defOf));
    permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.CELLARSPAWN.test(l))).forEach(w => { if (diff > 0) { addLife(game, s === game ? 'opp' : 'you', -diff); G.log(s, `${w.name}: ${spell.name} cost ${diff} less than its mana value.`); } });
  }
  delete s.affinityNext; // Saheeli, the Gifted: only the next spell
  // Kasla, Saint Traft and Rem Karolus, Joyful Stormsculptor: "Whenever you cast (another) spell that has convoke, …" (Wand of the Worldsoul's counts; then it's used up)
  if (hasConvoke(s, spell, defOf)) {
    for (const w of permanents(s)) {
      const cv = oracleLines(w, defOf).map(l => NEAR.CONVOKE_CAST.exec(l)).find(Boolean);
      if (cv && !(/another/i.test(cv[1]) && w.iid === spell.iid)) fireOn(game, s, w, `${spell.name} has convoke`, cv[2], s === game ? ctx : null, defOf);
    }
  }
  delete s.nextConvoke;
  if (spell.faceDown) delete s.faceDownNext; // Panoptic Projektor's discount used
  if (s.nukaUntil != null && s.turn <= s.nukaUntil) giveRad(s, 2); // Nuka-Nuke Launcher
  // Trouble in Pairs, Sewer Nemesis (the other side's)
  const sideO = otherTable(s);
  if (sideO) for (const w of permanents(sideO)) for (const l of oracleLines(w, defOf)) {
    if (NEAR.TROUBLE.test(l) && s.spellTurn === s.turn && (s.castThisTurn || []).length === 2) G.drawCards(sideO, 1, !!sideO.bot === false && sideO !== lastTables.find(t => t && t.bot));
    if (NEAR.SEWER_CAST.test(l)) G.mill(s, 1);
  }
  if (sideO) for (const k of sideO.zones.exile.map(iid => sideO.cards[iid]).filter(c => c.suspended && ((c.counters || {}).time || 0) > 0 && oracleLines(Object.assign({}, c, { faceDown: false }), defOf).some(l => NEAR.KRAKEN.test(l)))) { G.counter(sideO, k.iid, 'time', -1); if (!k.counters.time) timeTravelCast(sideO, k, { defOf }); } // Deep-Sea Kraken
  // The Lord of Pain (anyone's): a player's first spell each turn: its mana value in damage to the other player
  if (s.spellTurn === s.turn && (s.castThisTurn || []).length === 1) { const game = lastTables.find(t => t && t.bot); const n = cmcOfInst(spell, defOf); if (game && n) [s, sideO].filter(Boolean).forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.LORD_OF_PAIN.test(l))).forEach(w => damagePlayer(game, s === game ? 'opp' : 'you', n, w.name, defOf))); }
  // Skyfire Phoenix: casting your commander brings it back from your graveyard
  if (spell.commander) s.zones.graveyard.map(iid => s.cards[iid]).filter(c => oracleLines(c, defOf).some(l => NEAR.SKYFIRE.test(l))).forEach(c => G.move(s, c.iid, 'battlefield', { put: true }));
  // Donal, Herald of Wings: a nonlegendary creature spell with flying is copied as a 1/1 Spirit (once a turn)
  if (G.isCreature(spell) && !/\blegendary\b/i.test(spell.typeLine || '') && oracleLines(spell, defOf).some(l => /^flying\b/i.test(l)) && s.donalTurn !== s.turn) permanents(s).forEach(w => { const dn = oracleLines(w, defOf).map(l => NEAR.DONAL.exec(l)).find(Boolean); if (!dn || s.donalTurn === s.turn) return; s.donalTurn = s.turn; const tok = G.createToken(s, { id: spell.id, name: spell.name, typeLine: spell.typeLine }, { quiet: true }); if (tok) tok.becomes = { pt: '1/1', types: [dn[1].toLowerCase()], kw: [], forever: true }; });
  // Bygone Bishop: a cheap creature spell investigates
  if (G.isCreature(spell)) permanents(s).forEach(w => { const bb = oracleLines(w, defOf).map(l => NEAR.BISHOP.exec(l)).find(Boolean); if (bb && cmcOfInst(spell, defOf) <= Number(bb[1])) runEffect(s, bb[2], { self: w, defOf }); });
  // Shanid, Sleepers' Scourge: a legendary spell: draw, lose 1 life
  if (/\blegendary\b/i.test(spell.typeLine || '')) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.SHANID.test(l))).forEach(() => { const game = lastTables.find(t => t && t.bot); G.drawCards(s, 1, !!game && s !== game); if (game) addLife(game, s === game ? 'you' : 'opp', -1); });
  // Kami of Celebration: a spell cast from exile puts a +1/+1 counter on your best creature
  if (spell.castFrom === 'exile') permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.KAMI_EXILE.test(l))).forEach(() => { const c = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.counter(s, c.iid, '+1/+1', 1, { effect: true }); });
  // Ride the Avalanche: the next spell this turn puts counters equal to its mana value on your best creature
  if (s.avalancheTurn === s.turn && !/^ride the avalanche$/i.test(spell.name || '')) { delete s.avalancheTurn; const c = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; const n = cmcOfInst(spell, defOf); if (c && n) G.counter(s, c.iid, '+1/+1', n, { effect: true }); }
  // River Song's Diary (anyone's): an instant or sorcery cast from a hand is exiled with it as it resolves
  if (spell.castFrom === 'hand' && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) { const d = lastTables.filter(t => t && t.zones).flatMap(t => permanents(t)).find(w => oracleLines(w, defOf).some(l => NEAR.DIARY_EXILE.test(l))); if (d) { spell.castAftermath = true; spell.diaryOf = d.iid; } }
  // Rory Williams: cast from anywhere but exile: exiled with three time counters, suspended; then investigate
  const rory = spell.castFrom !== 'exile' && oracleLines(spell, defOf).map(l => NEAR.RORY.exec(l)).find(Boolean);
  if (rory && spell.zone === 'battlefield') { G.move(s, spell.iid, 'exile'); spell.counters = { ...(spell.counters || {}), time: toNumber(rory[1]) || 3 }; spell.suspended = true; runEffect(s, 'investigate', { self: spell, defOf }); }
  // Return the Past: the flashback is exiled after it resolves
  if (spell.castFrom === 'graveyard' && !s.offTurn && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.RETURN_PAST.test(l)))) spell.castAftermath = true;
  // The Fourth Doctor: a historic card from the top of the library makes a Food (once a turn)
  if (spell.castFrom === 'library' && isHistoric(spell) && s.fourthTurn !== s.turn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.FOURTH_DOCTOR.test(l)))) { s.fourthTurn = s.turn; artifactTokens(s, { name: 'The Fourth Doctor' }, 1, 'food'); }
  // The First Doctor: a spell with cascade puts a +1/+1 counter on your best creature
  if (oracleLines(spell, defOf).some(l => /^cascade\b/i.test(l)) || (s.cascadeNext && s.cascadeNext.turn === s.turn && s.cascadeNext.any)) {
    for (const w of permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.CASCADE_CAST.test(l)))) { const c = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.counter(s, c.iid, '+1/+1', 1, { effect: true }); }
  }
  // TARDIS: the next spell this turn has cascade (any kind)
  if (s.cascadeNext && s.cascadeNext.turn === s.turn && s.cascadeNext.any) { delete s.cascadeNext; cascade(game, s, spell, defOf, ctx); }
  if (!G.isCreature(spell) && !G.isLand(spell)) {
    creatures(s, c => permanents(s).some(e => e.attachedTo === c.iid && oracleLines(e, defOf).some(l => /whenever you cast a noncreature spell and whenever you draw your third card each turn/i.test(l)))).forEach(c => G.counter(s, c.iid, '+1/+1', 1, { effect: true })); // Astrologian's Planisphere
    if (permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.HRAESVELGR.test(l)))) { const c = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { pumpBy(c, 1, 0); c.pump.kw = [...new Set([...(c.pump.kw || []), 'unblockable'])]; } } // Hraesvelgr
    if (s.mogTurn === s.turn) { const tok = permanents(s).filter(c => c.token && !isA(c, 'saga')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (tok) G.copyAsToken(s, tok.iid); } // Good King Mog XII
  }
  if (spell.castFrom === 'exile') permanents(s).forEach(w => { const uw = oracleLines(w, defOf).map(l => NEAR.URIANGER_WATCH.exec(l)).find(Boolean); if (uw && game) addLife(game, s === game ? 'you' : 'opp', Number(uw[1])); }); // Urianger Augurelt
  if (!s.offTurn && spell.castFrom === 'hand' && game && game.bot) { const o = s === game ? game.bot.s : game; if (cmcOfInst(spell, defOf) <= (o.lostLife || 0) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.ABADDON.test(l)))) cascade(game, s, spell, defOf, ctx); } // Abaddon the Despoiler
  if (G.isCreature(spell) && s.cascadeNext && s.cascadeNext.turn === s.turn && s.cascadeNext.creature) { s.cascadeNext.creature = false; cascade(game, s, spell, defOf, ctx); } // Sloppity Bilepiper
  if (!G.isCreature(spell) && s.cascadeNext && s.cascadeNext.turn === s.turn && s.cascadeNext.noncreature) { s.cascadeNext.noncreature = false; cascade(game, s, spell, defOf, ctx); } // Dark Apostle
  if (spell.castFrom === 'graveyard' && oracleLines(spell, defOf).some(l => NEAR.HELBRUTE.test(l))) { const x = s.zones.graveyard.map(iid => s.cards[iid]).filter(c => c !== spell && G.isCreature(c)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; if (x) G.move(s, x.iid, 'exile'); } // Helbrute
  if (spell.castFrom && spell.castFrom !== 'hand') permanents(s).forEach(w => { const ld = oracleLines(w, defOf).map(l => NEAR.LOST_DAMNED.exec(l)).find(Boolean); if (ld) runEffect(s, ld[1], { self: w, defOf }); }); // The Lost and the Damned
  creatures(s, c => c !== spell && oracleLines(c, defOf).some(l => NEAR.INCREMENT.test(l))).forEach(c => { const x = stats(c, factsOf(c, defOf)); if (cmcOfInst(spell, defOf) > Math.min(x.pow, x.tou)) G.counter(s, c.iid, '+1/+1', 1, { effect: true }); }); // increment (mana spent read as its mana value)
  permanents(s).forEach(w => { const br = oracleLines(w, defOf).map(l => NEAR.BRINELIN.exec(l)).find(Boolean); if (br && cmcOfInst(spell, defOf) >= Number(br[1])) runEffect(s, "return target nonland permanent an opponent controls to its owner's hand", { self: w, defOf, other: game && game.bot ? (s === game ? game.bot.s : game) : null }); }); // Brinelin
  if (oracleLines(spell, defOf).some(l => NEAR.OCULUS_COST.test(l))) s.zones.graveyard.slice(0, 6).forEach(iid => G.move(s, iid, 'exile')); // Abhorrent Oculus
  if (s.mirariTurn === s.turn && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && !spell.token) { runEffect(s, spellText(spell, defOf), { self: spell, defOf, other: game && game.bot ? (s === game ? game.bot.s : game) : null }); G.log(s, `The Mirari Conjecture: copied ${spell.name}.`); } // its chapter III
  if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && !spell.token) lastTables.filter(t => t && t.zones).forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.EYE_STORM.test(l))).forEach(eye => { const past = [...(eye.eyeCards || [])]; eye.eyeCards = [...past, spell.id]; past.forEach(id => { const d = defOf(id); if (d) runEffect(s, spellText({ id, name: d.name, typeLine: d.typeLine }, defOf), { self: { id, name: d.name, typeLine: d.typeLine }, defOf, other: game && game.bot ? (s === game ? game.bot.s : game) : null }); }); })); // Eye of the Storm (the card itself resolves; each earlier one is copied)
  if ((isA(spell, 'artifact') || /\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) && game) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.APRIL.test(l))).forEach(() => runEffect(t, 'create a Mutagen token', { defOf }))); // April O'Neil
  if (oracleLines(spell, defOf).some(l => NEAR.DEPRIVE_COST.test(l))) { const l = permanents(s).filter(G.isLand).sort((a, b) => (b.tapped ? 1 : 0) - (a.tapped ? 1 : 0))[0]; if (l) G.move(s, l.iid, 'hand'); } // Deprive
  if (!G.isCreature(spell)) { const u = ((factsOf(spell, defOf).manaCost || '').match(/\{U(?:\/[^}]+)?\}/gi) || []).length; if (u) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.NAMOR.test(l))).forEach(() => { for (let i = 0; i < u; i++) runEffect(s, 'create a 1/1 blue Merfolk creature token', { defOf }); }); } // Namor
  if (G.isCreature(spell)) permanents(s).filter(j => j.name === "Volo's Journal").forEach(j => { const k = creatureTypes(spell).find(x => !(j.noted || []).includes(x)); if (k) j.noted = [...(j.noted || []), k]; }); // Volo's Journal
  if (oracleLines(spell, defOf).some(l => NEAR.RUSE_COST.test(l))) { const c = creatures(s, x => !x.token && !x.commander).sort((a, b) => (oracleLines(b, defOf).some(l => /^when .+ enters\b/i.test(l)) - oracleLines(a, defOf).some(l => /^when .+ enters\b/i.test(l))) || worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(s, c.iid, 'hand'); } // Familiar's Ruse
  if (spell.castFrom === 'hand' && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.CAST_THROUGH_TIME.test(l)))) spell.reboundArmed = true; // Cast Through Time
  if (game && G.isCreature(spell)) { const o = s === game ? game.bot && game.bot.s : game; if (o) permanents(o).forEach(w => { const sb = oracleLines(w, defOf).map(l => NEAR.SOUL_BARRIER.exec(l)).find(Boolean); if (!sb) return; const cost = `{${sb[2]}}`; if (G.autoPay(JSON.parse(JSON.stringify(s)), cost)) { G.autoPay(s, cost); return; } addLife(game, s === game ? 'you' : 'opp', -Number(sb[1])); G.log(s, `${w.name}: ${sb[1]} damage.`); }); } // Soul Barrier (paid when it can be)
  if (oracleLines(spell, defOf).some(l => NEAR.VORTEX_CAST.test(l))) { const l = permanents(s).filter(G.isLand).sort((a, b) => (b.tapped ? 1 : 0) - (a.tapped ? 1 : 0))[0]; if (l) G.move(s, l.iid, 'graveyard'); } // Mana Vortex (always sacrificed)
  if (isA(spell, 'doctor') || oracleLines(spell, defOf).some(l => /^doctor's companion$/i.test(l))) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.DOCTOR_CAST.test(l))).forEach(() => G.drawCards(s, 1, !!(game && s !== game))); // Rose Noble
  if (oracleLines(spell, defOf).some(l => /^as an additional cost to cast this spell, sacrifice an artifact\.?$/i.test(l))) { const c = permanents(s).filter(x => isA(x, 'artifact') && !x.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(s, c.iid, 'graveyard'); } // Splitting the Powerstone (your least valuable)
  if (oracleLines(spell, defOf).some(l => NEAR.LANCER_COST.test(l))) { const c = s.zones.graveyard.map(iid => s.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; if (c) G.move(s, c.iid, 'exile'); } // Cobbled Lancer (your cheapest creature card)
  if (oracleLines(spell, defOf).some(l => NEAR.GRAFTED_COST.test(l))) { const c = creatures(s, x => !x.commander && x !== spell).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(s, c.iid, 'graveyard'); } // Grafted Identity (your least valuable)
  if (oracleLines(spell, defOf).some(l => NEAR.SHARED_TAP.test(l))) creatures(s, x => !x.tapped).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, 4).forEach(c => { c.tapped = true; }); // Shared Discovery
  if (s.stormcaller && s.stormcaller.turn === s.turn && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && cmcOfInst(spell, defOf) <= (s.stormcaller.mv || 2)) { const n = s.stormcaller.n; delete s.stormcaller; for (let i = 0; i < n; i++) runEffect(s, spellText(spell, defOf), { self: spell, defOf, other: game && (s === game ? game.bot && game.bot.s : game) }); G.log(s, `Sea Gate Stormcaller: copied ${spell.name}${n > 1 ? ' twice' : ''}.`); } // Sea Gate Stormcaller
  if (spell.castFrom === 'graveyard') permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.ROOST.test(l))).forEach(w => runEffect(s, 'create a 1/1 blue Bird creature token with flying', { self: w, defOf })); // Ominous Roost
  if (s.nightmaresTurn === s.turn && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) { const o = game && (s === game ? game.bot && game.bot.s : game); const n = cmcOfInst(spell, defOf); if (o && n) G.mill(o, n); } // Nightmares and Daydreams (until your next turn)
  if (spell.castFrom === 'exile') permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.NASSARI_GROW.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true })); // Nassari
  { const bh = oracleLines(spell, defOf).map(l => NEAR.CHAMPIONS_BEHOLD.exec(l)).find(Boolean); if (bh) { const k = singular(bh[1].toLowerCase()); const by = (a, b) => worthOf(a, defOf) - worthOf(b, defOf); const c = s.zones.hand.map(iid => s.cards[iid]).filter(x => x !== spell && isA(x, k)).sort(by)[0] || permanents(s).filter(x => isA(x, k) && !x.commander).sort(by)[0]; if (c) { G.move(s, c.iid, 'exile'); c.exiledWith = spell.iid; G.log(s, `${spell.name}: beheld and exiled ${c.name}.`); } } } // Champions of the Shoal
  if (oracleLines(spell, defOf).some(l => NEAR.ISOLATION_COST.test(l))) { const pool = permanents(s).filter(x => x !== spell && !x.token && !x.commander); const by = (a, b) => worthOf(a, defOf) - worthOf(b, defOf); const c = pool.filter(x => !G.isLand(x) && oracleLines(x, defOf).some(l => /^when .+ enters\b/i.test(l))).sort(by)[0] || pool.find(x => G.isLand(x) && x.tapped) || pool.sort(by)[0]; if (c) G.move(s, c.iid, 'hand'); } // Fear of Isolation (an enters-trigger permanent, else a tapped land)
  if (s.copyAllTurn === s.turn && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) spell.extraCopies = (spell.extraCopies || 0) + 1; // Jace Reawakened's -6 (instants and sorceries)
  if (s.cloneNextTurn === s.turn && G.isCreature(spell)) { delete s.cloneNextTurn; const tok = G.createToken(s, { id: spell.id, name: spell.name, typeLine: front(spell.typeLine).replace(/^legendary /i, '') }, { quiet: true }); if (tok) G.log(s, `The Clone Saga: a copy of ${spell.name}.`); } // The Clone Saga
  if (game && game.bot) [game, game.bot.s].forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.STANDSTILL.test(l))).forEach(w => { G.move(t, w.iid, 'graveyard'); const o = s === game ? game.bot.s : game; G.drawCards(o, 3, o !== game); })); // Standstill
  if (spell.castFrom === 'graveyard') permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.NEERDIV_GRAVE.test(l))).forEach(w => { G.drawCards(s, 1, s !== game); G.counter(s, w.iid, '+1/+1', 1, { effect: true }); }); // Neerdiv
  if (oracleLines(spell, defOf).some(l => NEAR.ABJURE.test(l))) { const b = permanents(s).filter(c => c !== spell && colorsOfInst(c, defOf).includes('U') && !c.commander).sort((a, c2) => worthOf(a, defOf) - worthOf(c2, defOf))[0]; if (b) G.move(s, b.iid, 'graveyard'); } // Abjure
  if (!s.offTurn && s.spellsThisTurn >= 2) permanents(s).forEach(w => { const gf = oracleLines(w, defOf).map(l => NEAR.GERALF.exec(l)).find(Boolean); if (gf) runEffect(s, gf[1], { self: w, defOf }); }); // Geralf
  const pact = oracleLines(spell, defOf).map(l => NEAR.PACT.exec(l)).find(Boolean);
  if (pact) s.pactCosts = [...(s.pactCosts || []), pact[1]]; // Pact of Negation (nearPhase: your next upkeep)
  if (s.spellsThisTurn === 2 && game && game.bot) [game, game.bot.s].forEach(t => permanents(t).forEach(w => { const ss = oracleLines(w, defOf).map(l => NEAR.SECOND_SPELL.exec(l)).find(Boolean); if (ss) runEffect(t, ss[1], { self: w, defOf, other: t === game ? game.bot.s : game }); })); // Ledger Shredder, Dreamtide Whale
  if (spell.ruinousLoss && game && game.bot) { delete spell.ruinousLoss; addLife(game, s === game ? 'opp' : 'you', -cmcOfInst(spell, defOf)); } // The Ruinous Powers
  // Zhulodok: a colorless spell with mana value 7 or more from your hand cascades twice
  if (spell.castFrom === 'hand' && !colorsOfInst(spell, defOf).length && !G.isLand(spell)) permanents(s).forEach(w => { const z = oracleLines(w, defOf).map(l => NEAR.ZHULODOK.exec(l)).find(Boolean); if (z && cmcOfInst(spell, defOf) >= Number(z[1])) { cascade(game, s, spell, defOf, ctx); cascade(game, s, spell, defOf, ctx); } });
  if (spell.castFrom === 'graveyard' && spell.milledTurn === s.turn) s.raulTurn = s.turn; // Raul's once a turn
  if (spell.castFrom === 'graveyard' && isHistoric(spell) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.EIGHTH_DOCTOR.test(l)))) { s.eighthTurn = s.turn; spell.exileIfDies = true; } // The Eighth Doctor
  // Don Andres: "Whenever you cast a noncreature spell you don't own, …"
  if (spell.owner && !G.isCreature(spell)) for (const w of permanents(s)) { const da = oracleLines(w, defOf).map(l => NEAR.UNOWNED_CAST.exec(l)).find(Boolean); if (da) fireOn(game, s, w, `cast ${spell.name}, which you don't own`, da[1], s === game ? ctx : null, defOf); }
  // Ghostly Pilferer (the other side's): "Whenever an opponent casts a spell from anywhere other than their hand, draw a card."
  if (spell.castFrom && spell.castFrom !== 'hand' && game && game.bot) { const go = s === game ? game.bot.s : game; permanents(go).filter(w => oracleLines(w, defOf).some(l => NEAR.OPP_ODD_CAST.test(l))).forEach(w => G.drawCards(go, 1, go !== game)); }
  // Curse of Vengeance (the other side's, on this player): a spite counter for each spell
  const cvo = game && game.bot ? (s === game ? game.bot.s : game) : null;
  for (const w of cvo ? permanents(cvo) : []) { const cv = oracleLines(w, defOf).map(l => NEAR.VENGEANCE_CAST.exec(l)).find(Boolean); if (cv) G.counter(cvo, w.iid, cv[1].toLowerCase(), 1, { effect: true }); }
  // Showdown of the Skalds (chapters II, III): "Whenever you cast a spell this turn, put a +1/+1 counter on target creature you control." (your best)
  if (s.skalds && s.skalds.turn === s.turn) {
    const best = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (best) G.counter(s, best.iid, '+1/+1', s.skalds.n, { effect: true });
  }
  // Theoretical Duplication: its "Whenever a nontoken creature an opponent controls enters this turn, …" (enterTrigger)
  if (oracleLines(spell, defOf).some(l => /^whenever a nontoken creature an opponent controls enters this turn, create a token that's a copy of that creature\.?$/i.test(l))) s.dupTurn = s.turn;
  // Forger's Foundry: an instant or sorcery with mana value 3 or less cast while it's tapped for {U} this turn is exiled with it as it resolves
  const foundry = /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && cmcOfInst(spell, defOf) <= 3
    && permanents(s).find(c => c.tapped && c.tappedFor === 'U' && oracleLines(c, defOf).some(l => B29.FOUNDRY.test(l)));
  if (foundry) { spell.castAftermath = true; spell.foundry = foundry.iid; }
  if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) delete s.spellDiscountNext; // Kaza: the next instant or sorcery
  if (s.spellTurn !== s.turn) { s.spellTurn = s.turn; s.spellsThisTurn = 0; s.castThisTurn = []; }
  s.spellsThisTurn++;
  // What was cast this turn (Plan for All Outcomes: "your first noncreature spell each turn"), as type lines.
  s.castThisTurn = [...(s.castThisTurn || []), { typeLine: spell.typeLine, id: spell.id, bot: spell.bot, colors: colorsOfInst(spell, defOf), mv: cmcOfInst(spell, defOf), from: spell.castFrom, flying: kwOf(spell, defOf).has('flying') }]; // from: Laboratory Drudge; flying: Momo
  if (oracleLines(spell, defOf).some(l => FORTH.test(l))) s.crownOnHit = s.turn; // Forth Eorlingas!
  // River Kelpie (any table's): "Whenever a player casts a spell from a graveyard, draw a card."
  if (spell.castFrom === 'graveyard') {
    for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
      for (const w of permanents(t)) { const k = oracleLines(w, defOf).map(l => KELPIE_CAST.exec(l)).find(Boolean); if (k) runFor(game, t, w, k[1], `${spell.name} was cast from a graveyard`, t === game ? ctx : null, defOf); }
    }
  }
  const aims = (spellText(spell, defOf).match(/\btarget\b/gi) || []).length; // Voracious Bibliophile: one for each "target"
  if (aims) permanents(s).filter(w => oracleLines(w, defOf).some(l => BIBLIOPHILE.test(l))).forEach(w => { G.drawCards(s, aims, isOpps(game, s)); G.log(s, `${w.name}: drew ${aims}.`); });
  // Galvanic Iteration: "When you next cast an instant or sorcery spell this turn, copy that spell." (spellResolve does it twice)
  if (s.willEmblem && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && s.copyNextTurn !== s.turn) { s.copyNextTurn = s.turn; s.copyNextN = 1; } // Will Kenrith's emblem
  if (spell.castFrom === 'graveyard' && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.KESS.test(l)))) { s.kessTurn = s.turn; spell.castAftermath = true; } // Kess
  if (spell.castFrom === 'graveyard' && isA(spell, 'artifact') && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.EDGAR.test(l)))) { s.edgarTurn = s.turn; spell.tapped = true; } // Edgar
  if (spell.castFrom === 'graveyard') {
    if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && s.sevinneTurn !== s.turn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.SEVINNE_COPY.test(l)))) { s.sevinneTurn = s.turn; s.copyNextTurn = s.turn; s.copyNextN = 1; } // Sevinne
    permanents(s).forEach(w => { const gw = oracleLines(w, defOf).map(l => NEAR.GRAVE_CAST_WATCH.exec(l)).find(Boolean); if (!gw) return; if (/deals 2 damage to any target/i.test(gw[1])) { const game = lastTables.find(t => t && t.bot); if (game) damagePlayer(game, s === game ? 'opp' : 'you', 2, w.name, defOf); } else runEffect(s, gw[1].replace(/white spirit/i, 'white Spirit'), { self: w, defOf }); }); // Thalia's Geistcaller, Secrets of the Dead, Burning Vengeance
  }
  // Rod of Absorption (anyone's): instants and sorceries are exiled with it as they resolve
  if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) { const rod = lastTables.filter(t => t && t.zones).flatMap(t => permanents(t)).find(w => oracleLines(w, defOf).some(l => NEAR.ROD_ABSORB.test(l))); if (rod) { spell.castAftermath = true; spell.exiledWith = rod.iid; } }
  if (s.yidrisTurn === s.turn && spell.castFrom === 'hand') s.cascadeNext = { turn: s.turn, any: true }; // Yidris
  if (spell.castFrom === 'exile') permanents(s).forEach(w => { const fd = oracleLines(w, defOf).map(l => NEAR.FALDORN.exec(l)).find(Boolean); if (fd) runEffect(s, fd[1].replace(/2\/2 green wolf/i, '2/2 green Wolf'), { self: w, defOf }); }); // Faldorn
  if (oracleLines(spell, defOf).some(l => /^cascade\b/i.test(l))) s.zones.graveyard.map(iid => s.cards[iid]).filter(c => oracleLines(c, defOf).some(l => NEAR.AURORA.test(l))).forEach(c => G.move(s, c.iid, 'hand')); // Aurora Phoenix
  if (spell.castFrom === 'exile' && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.NALFESHNEE.test(l)))) { if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) { s.copyNextTurn = s.turn; s.copyNextN = 1; } else { const tok = G.createToken(s, { id: spell.id, name: spell.name, typeLine: spell.typeLine }, { quiet: true }); const game = lastTables.find(t => t && t.bot); if (tok) { tok.pump = { pow: 0, tou: 0, ...tok.pump, kw: [...new Set([...((tok.pump && tok.pump.kw) || []), 'haste'])] }; if (game) atNextEnd(game, s, { sacrifice: tok.iid }); } } } // Nalfeshnee
  // Kalamax: the first instant each turn, while it's tapped, is copied; copying an instant grows it
  if (isA(spell, 'instant') && !(s.castThisTurn || []).some(x => x !== spell && isA(x, 'instant') && s.spellTurn === s.turn)) permanents(s).filter(w => w.tapped && oracleLines(w, defOf).some(l => /^whenever you cast your first instant spell each turn, if (?:kalamax|this creature) is tapped, copy that spell/i.test(l))).forEach(() => { s.copyNextTurn = s.turn; s.copyNextN = 1; });
  if (isA(spell, 'instant') && s.copyNextTurn === s.turn) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.KALAMAX_COPY.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true }));
  if (CARD_TYPE_CHOICES.filter(k => isA(spell, k)).length >= 2) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.RENDMAW.test(l))).forEach(w => rendmawBirds(s, w, defOf)); // Rendmaw
  if (spell.castFrom === 'library' && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && s.copyNextTurn !== s.turn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.MELEK_COPY.test(l)))) { s.copyNextTurn = s.turn; s.copyNextN = 1; } // Melek
  if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && cmcOfInst(spell, defOf) > (s.experience || 0) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.MIZZIX_EXP.test(l)))) s.experience = (s.experience || 0) + 1; // Mizzix
  if (spell.castFrom === 'exile' && s.wildMagicTurn !== s.turn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.WILD_MAGIC.test(l)))) { s.wildMagicTurn = s.turn; s.cascadeNext = { turn: s.turn, any: true }; } // Wild-Magic Sorcerer
  if (s.copyNextTurn === s.turn && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && !oracleLines(spell, defOf).some(l => /^when you next cast an instant or sorcery spell this turn\b/i.test(l))) {
    delete s.copyNextTurn;
    spell.extraCopies = (spell.extraCopies || 0) + (s.copyNextN || 1);
    delete s.copyNextN;
    G.log(s, `${spell.name} is copied (Galvanic Iteration).`);
  }
  // Lithoform Engine: the copy of a permanent spell is a token.
  if (s.copyPermTurn === s.turn && !/\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && spell.zone === 'battlefield' && !spell.token) {
    delete s.copyPermTurn;
    const tok = G.copyAsToken(s, spell.iid);
    if (tok && spell.bot) tok.bot = spell.bot;
  }
  // Unbound Flourishing: "Whenever you cast a permanent spell with a mana cost that contains {X}, double the value of X." and "Whenever you
  // cast an instant or sorcery spell or activate an ability, if that spell's mana cost or that ability's activation cost contains {X}, copy
  // that spell or ability." (abilities aren't copied here)
  if (hasX(spell, defOf)) {
    const lines = permanents(s).filter(c => c !== spell).flatMap(c => oracleLines(c, defOf));
    if (!/\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) {
      const n = lines.filter(l => UNBOUND_DOUBLE.test(l)).length;
      if (n && spell.xValue > 0) { spell.xValue *= 2 ** n; G.log(s, `${spell.name}: X is doubled to ${spell.xValue} (Unbound Flourishing).`); }
    } else {
      const n = lines.filter(l => UNBOUND_COPY.test(l)).length;
      if (n) { spell.extraCopies = (spell.extraCopies || 0) + n; G.log(s, `${spell.name} is copied (Unbound Flourishing).`); }
    }
  }
  // Silverquill Lecturer: "Creature spells you cast have demonstrate." You're asked (ctx.chooseModes); Opp doesn't.
  if (s === game && G.isCreature(spell) && ctx && ctx.chooseModes && permanents(s).some(c => c !== spell && oracleLines(c, defOf).some(l => /^creature spells you cast have demonstrate\.?$/i.test(l)))) {
    ctx.chooseModes([`Demonstrate ${spell.name}: a token copy for you and one for the opponent`, "Don't demonstrate"], 1, spell);
  }
  // Demonstrate (Replication Technique): "When you cast this spell, you may copy it. If you do, choose an opponent to also copy it." Yours
  // always do (spellResolve does the opponent's copy); Opp doesn't.
  if (s === game && oracleLines(spell, defOf).some(l => /^demonstrate$/i.test(l)) && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) {
    spell.extraCopies = (spell.extraCopies || 0) + 1;
    spell.demonstrated = true;
    G.log(s, `${spell.name} (demonstrate): copied, and the opponent copies it too.`);
  }
  // Delve (Treasure Cruise, Dig Through Time): the graveyard cards that paid for it are exiled (lands first, then the cheapest).
  if (oracleLines(spell, defOf).some(l => /^delve$/i.test(l))) {
    const cost = factsOf(spell, defOf).manaCost || factsOf(spell, defOf).cost || '';
    const generic = Number((/\{(\d+)\}/.exec(cost) || [0, 0])[1]);
    const n = Math.max(0, generic - G.discount(s, spell, oracleOf(defOf)));
    const pile = s.zones.graveyard.filter(iid => iid !== spell.iid).sort((a, b) => (G.isLand(s.cards[b]) - G.isLand(s.cards[a])) || cmcOfInst(s.cards[a], defOf) - cmcOfInst(s.cards[b], defOf)).slice(0, n);
    pile.forEach(iid => { G.move(s, iid, 'exile'); s.cards[iid].exiledWith = spell.iid; }); // (Ethereal Forager)
    if (pile.length) G.log(s, `${spell.name} (delve): exiled ${pile.length} card${pile.length === 1 ? '' : 's'} from the graveyard.`);
  }
  // Extort (Blind Obedience): "Whenever you cast a spell, you may pay {W/B}. If you do, each opponent loses 1 life and you gain 1 life."
  // You're asked (ctx.chooseModes); Opp pays when it can.
  // Pontiff of Blight: "Other creatures you control have extort."
  const pontiffs = permanents(s).filter(p => oracleLines(p, defOf).some(l => B29.EXTORT_ALL.test(l)));
  permanents(s).filter(c => c !== spell && !c.faceDown && (oracleLines(c, defOf).some(l => /^extort$/i.test(l)) || (G.isCreature(c) && pontiffs.some(p => p !== c))))
    .forEach(c => runFor(game, s, c, 'you may pay {W/B} to do "each opponent loses 1 life. you gain 1 life"', 'extort', s === game ? ctx : null, defOf));
  // The spell, for "If that spell was all colors" (Jenson) and "the number of colors that spell is" (Mana Cannons).
  const castCtx = Object.assign({}, isOpps(game, s) ? {} : ctx, { castSpell: spell });
  for (const w of permanents(s)) {
    if (w === spell) continue;
    for (const line of oracleLines(w, defOf)) {
      // Plan for All Outcomes: "Whenever you cast your first noncreature spell each turn, empower Jace 1."
      // The Fantasticar: "Whenever you cast your fourth noncreature spell each turn, …"
      // Nev, Zimone, Owlin Spiralmancer, Lattice Library: "your first spell with {X} in its mana cost each turn" ("xcost": spellFits); X is the spell's.
      const first = /^whenever you cast your (first|second|third|fourth|fifth) ((?:[\w,]+ )*?)spell each turn, (?:you may )?(.+)$/i.exec(line
        .replace(/^(?:when (?:this \w+|.+?) enters and )?whenever you cast your (first|second|third|fourth|fifth) spell with \{x\} in its mana cost each turn, /i, 'whenever you cast your $1 xcost spell each turn, '));
      if (first && spellFits(spell, first[2].trim(), defOf) && s.castThisTurn.filter(c => spellFits(c, first[2].trim(), defOf)).length === ORDINALS[first[1].toLowerCase()]) {
        runFor(game, s, w, /xcost/i.test(first[2]) ? first[3].replace(/\bX\b/g, String(spell.xValue || 0)) : first[3], `you cast ${spell.name}`, castCtx, defOf, 1 + extraTriggers(s, w, defOf, spell));
      }
      // Rashmi and Ragavan: "… your first spell during each of your turns"; Alela, Blightwing Bandit, Nymris: "… during each opponent's turn"
      const fd = B29.FIRST_DURING.exec(line);
      if (fd && s.castThisTurn.length === 1 && (/your turns/i.test(fd[1]) ? !s.offTurn : !!s.offTurn)) runFor(game, s, w, fd[2], `you cast ${spell.name}`, castCtx, defOf, 1 + extraTriggers(s, w, defOf, spell));
      // Zaxara: "Whenever you cast a spell with {X} in its mana cost, create a 0/0 green Hydra creature token, then put X +1/+1 counters on it."
      const x = /^whenever you cast a spell with \{x\} in its mana cost, (?:you may )?(.+)$/i.exec(line);
      if (x && hasX(spell, defOf)) runFor(game, s, w, x[1].replace(/\bX\b/g, String(spell.xValue || 0)), `you cast ${spell.name}`, castCtx, defOf);
      if (/^enchantment spells you cast from your hand have cascade\.?$/i.test(line) && isA(spell, 'enchantment') && spell.castFrom === 'hand') cascade(game, s, spell, defOf, ctx);
      if (/^the first spell you cast each turn that mana from a treasure was spent to cast has cascade\.?$/i.test(line) && spell.treasureSpent && s.richesTurn !== s.turn) { s.richesTurn = s.turn; cascade(game, s, spell, defOf, ctx); }
      // Maelstrom Nexus: "The first spell you cast each turn has cascade."
      if (/^the first spell you cast each turn has cascade\.?$/i.test(line) && s.spellsThisTurn === 1) cascade(game, s, spell, defOf, ctx);
    }
  }
  // Pain Distributor (anyone's): "Whenever a player casts their first spell each turn, they create a Treasure token."
  if (s.castThisTurn.length === 1 && game) {
    const n = [game, game.bot && game.bot.s].filter(Boolean).reduce((k, t) => k + permanents(t).filter(w => oracleLines(w, defOf).some(l => B29.PAIN_FIRST.test(l))).length, 0);
    if (n) runEffect(s, `create ${n} treasure tokens`, { self: { name: 'Pain Distributor' }, defOf, other: s === game ? game.bot && game.bot.s : game });
  }
  // Automatic games keep the turn each card was first cast, for the Auto-test card impact table.
  if (s.trackCasts && spell.id && !(spell.id in (s.casts = s.casts || {}))) s.casts[spell.id] = s.turn;
  if (!G.isCreature(spell)) {
    const prowess = creatures(s, c => c !== spell && stats(c, c.bot || defOf(c.id)).kw.has('prowess'));
    prowess.forEach(c => pumpBy(c, 1, 1));
    if (prowess.length) G.log(s, `Prowess: ${andList(prowess.map(c => c.name))} get${prowess.length === 1 ? 's' : ''} +1/+1 until end of turn.`);
  }
  for (const w of permanents(s)) {
    if (w === spell) continue;
    for (const line of oracleLines(w, defOf)) {
      // Folk Hero's commanders: "Whenever you cast a spell that shares a creature type with this creature, draw a card. This ability triggers only once each turn."
      const sh = SHARES_TYPE.exec(line);
      if (sh) {
        if (!/\b(creature|kindred|tribal)\b/i.test(front(spell.typeLine || '')) || !sharesType(spell, w) || (sh[2] && w.sharesTurn === s.turn)) continue;
        if (sh[2]) w.sharesTurn = s.turn;
        runFor(game, s, w, sh[1], `you cast ${spell.name}`, castCtx, defOf);
        continue;
      }
      // Zuri, T'Challa: "Whenever you cast an artifact spell with mana value 4 or greater, …"
      const mvq = MV_CLAUSE.exec(line);
      // Dirgur Focusmage: "… with mana value 5 or greater from your hand, …" (game.js's castFrom)
      const fromHand = / from your hand(?=,)/i.test(line);
      if (fromHand && spell.castFrom !== 'hand') continue;
      // Vega, the Watcher: "Whenever you cast a spell from anywhere other than your hand, …"
      const notHand = / from anywhere other than your hand(?=,)/i.test(line);
      if (notHand && !(spell.castFrom && spell.castFrom !== 'hand')) continue;
      const m = CAST_WATCH.exec((mvq ? line.replace(MV_CLAUSE, '') : line).replace(/ from (?:anywhere other than )?your hand(?=,)/i, '').replace(/^whenever you cast a spell that's one or more colors, /i, 'whenever you cast a colored spell, '));
      if (!m || /\b(first|second)\b/i.test(line) || !spellFits(spell, m[1], defOf)) continue;
      if (mvq && cmcOfInst(spell, defOf) < Number(mvq[1])) continue;
      // Vanquisher's Banner: "a creature spell of the chosen type".
      if (m[2] && !(w.chosenType && isA(spell, w.chosenType))) continue;
      // Nightmare Sower: "during an opponent's turn" (s.offTurn while someone else's turn is on).
      if (m[3] && /opponent/i.test(m[3]) !== !!s.offTurn) continue;
      // Jenson: "If that spell was all colors, …" is settled now (a scry before it waits for you).
      // Shark Typhoon: "create an X/X … token …, where X is that spell's mana value".
      const mv = cmcOfInst(spell, defOf);
      const effect = m[4].trim().replace(/\s*if that spell was all colors, ([^.]+)\.?/i, (all, e) => (colorsOfInst(spell, defOf).length === 5 ? ` ${e}.` : ''))
        .replace(/\bwhere x is the amount of mana spent to cast that spell\b/i, "where X is that spell's mana value") // Manaform Hellkite
        .replace(/\bwith mana value less than or equal to that spell's mana value\b/i, `with mana value ${mv} or less`) // Hammerhead Tyrant
        .replace(/\bX\/X\b(.*?),? where X is that spell's mana value/i, (all, mid) => `${mv}/${mv}${mid}`)
        .replace(/\+X\/\+0 until end of turn, where X is that spell's mana value/i, `+${mv}/+0 until end of turn`) // Renegade Bull
        .replace(/\bX\b(.*?),? where X is that spell's mana value/i, (all, mid) => `${mv}${mid}`); // Deekah: "Put X +1/+1 counters on it, where X is …"
      const p = /^(.+?) gets? ([+-]\d+)\/([+-]\d+) until end of turn\.?$/i.exec(effect);
      const times = 1 + extraTriggers(s, w, defOf, spell); // Veyran, Harmonic Prodigy, Roaming Throne
      if (p && isSelf(p[1], w)) {
        pumpBy(w, Number(p[2]) * times, Number(p[3]) * times);
        G.log(s, `${w.name}: you cast ${spell.name}, so it gets ${p[2]}/${p[3]} until end of turn${times > 1 ? ` (×${times})` : ''}.`);
      } else if (!pumpSentence(s, w, effect)) runFor(game, s, w, effect, `you cast ${spell.name}`, castCtx, defOf, times);
    }
  }
  opponentActed(game, s, 'cast', 1, defOf, isOpps(game, s) ? null : ctx, spell); // Rhystic Study on the other side
  // Managorger Hydra: "Whenever a player casts a spell, …" (on every table).
  for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
    for (const w of permanents(t)) {
      for (const line of oracleLines(w, defOf)) {
        const pc = /^whenever a player casts (?:an? )?(.*?)\s*spell, (?:you may )?(.+)$/i.exec(line);
        if (!pc || !spellFits(spell, pc[1], defOf) || DOVESCAPE.test(line)) continue; // Dovescape: doveCounter
        // Vision: "if it isn't that player's turn, choose one —" (s.offTurn: the caster's turn isn't on).
        const off = /^if it isn't that player's turn, (.+)$/i.exec(pc[2]);
        if (off && !s.offTurn) continue;
        runFor(game, t, w, off ? off[1] : pc[2], `${spell.name} was cast`, t === game && !isOpps(game, s) ? ctx : null, defOf);
      }
    }
  }
  // Maddening Hex on Opp: "Whenever enchanted player casts a noncreature spell, roll a d6. This Aura deals damage to that player equal to the result. …"
  if (isOpps(game, s) && !G.isCreature(spell)) {
    for (const w of yourPermanents(game).filter(c => c.enchantPlayer === 'opp')) {
      const h = oracleLines(w, defOf).map(l => /^whenever enchanted player casts a noncreature spell, (.+)$/i.exec(l)).find(Boolean);
      if (h) runFor(game, game, w, h[1], `Opp cast ${spell.name}`, { hitOpps: (n, dmg) => { addLife(game, 'opp', -n); if (dmg) opponentDamaged(game, game, n, defOf); }, defOf }, defOf);
    }
  }
  const lines = oracleLines(spell, defOf);
  // Replicate (Super Combo): a copy for each time it was paid (an Aura's copies are tokens as it enters: enterTrigger).
  if (spell.replicateCount && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) {
    spell.extraCopies = (spell.extraCopies || 0) + spell.replicateCount;
    G.log(s, `${spell.name} (replicate): ${spell.replicateCount} cop${spell.replicateCount === 1 ? 'y' : 'ies'}.`);
    delete spell.replicateCount;
  }
  // Ugin, Eye of the Storms: "When you cast this spell, exile up to one target permanent that's one or more colors."
  for (const l of lines) {
    // Gravestorm (Ominous Harvest): a copy for each permanent put into a graveyard from the battlefield this turn.
    if (/^gravestorm$/i.test(l)) {
      const n = [game, game.bot && game.bot.s].filter(Boolean).reduce((k, t) => k + (t.toGraveTurn === t.turn ? t.toGraveN || 0 : 0), 0);
      if (n) { spell.extraCopies = (spell.extraCopies || 0) + n; G.log(s, `${spell.name} (gravestorm): ${n} cop${n === 1 ? 'y' : 'ies'}.`); }
      continue;
    }
    // Ancestral Communion: "When you cast this spell while you control your commander, copy this spell." (spellResolve does it twice)
    if (/^when you cast this spell while you control your commander, copy this spell\b/i.test(l)) {
      if (permanents(s).some(p => p.commander)) { spell.extraCopies = (spell.extraCopies || 0) + 1; G.log(s, `${spell.name}: copied (you control your commander).`); }
      continue;
    }
    const c = /^when you cast this spell, (?:you may )?(.+)$/i.exec(l);
    if (c) runFor(game, s, spell, c[1], 'cast', isOpps(game, s) ? null : ctx, defOf);
  }
  if (lines.some(l => /^cascade\b/i.test(l))) cascade(game, s, spell, defOf, ctx);
  const rip = lines.map(l => RIPPLE.exec(l)).find(Boolean);
  if (rip) ripple(game, s, spell, Number(rip[1]), defOf);
  // Smoldering Stagecoach: "the next instant spell and the next sorcery spell you cast this turn each have cascade" (s.cascadeNext)
  const kind = /\binstant\b/i.test(front(spell.typeLine || '')) ? 'instant' : /\bsorcery\b/i.test(front(spell.typeLine || '')) ? 'sorcery' : null;
  if (kind && s.cascadeNext && s.cascadeNext.turn === s.turn && s.cascadeNext[kind]) { s.cascadeNext[kind] = false; cascade(game, s, spell, defOf, ctx); }
  // Crackling Spellslinger: "the next instant or sorcery spell you cast this turn has storm" (s.stormNext)
  const stormGiven = !!kind && s.stormNext === s.turn;
  if (stormGiven) delete s.stormNext;
  // Ruinous Path: awakened (app.js: awakenN) — a land of yours becomes a 0/0 Elemental creature with haste and that many +1/+1 counters
  if (spell.awakenN) {
    const land = permanents(s).filter(c => G.isLand(c) && !G.isCreature(c)).sort((a, b) => a.tapped - b.tapped)[0];
    if (land) { land.becomes = { pt: '0/0', types: ['elemental'], kw: ['haste'], forever: true }; G.counter(s, land.iid, '+1/+1', spell.awakenN, { effect: true }); G.log(s, `${spell.name} (awaken): ${land.name} is a 0/0 Elemental with ${spell.awakenN} +1/+1 counters.`); }
    delete spell.awakenN;
  }
  if ((stormGiven || lines.some(l => /^storm\b/i.test(l))) && s.spellsThisTurn > 1) {
    const n = s.spellsThisTurn - 1;
    const text = spellText(spell, defOf);
    if (canRunAll(text, Object.assign({ other: true, hitOpps: true }, ctx))) runFor(game, s, spell, text, 'storm copies', ctx, defOf, n);
    else {
      G.log(s, `${spell.name} (storm): copy it ${n} time${n === 1 ? '' : 's'}. Do the copies by hand.`);
      if (!isOpps(game, s)) s.notice = `${spell.name} has storm: copy it ${n} time${n === 1 ? '' : 's'} (do the copies by hand).`;
    }
  }
}

// An instant or sorcery's rules text without its keyword lines (Storm, Cascade), the X you paid
// filled in (spell.xValue, app.js asks when you cast it) and lines that are only about casting it
// left out ("If you control a commander, you may cast this spell without paying its mana cost.").
const spellText = (spell, defOf) => overloaded(spell, fillX(oracleLines(spell, defOf).filter(l => l && !keywords(l).length && !CAST_ONLY.test(l)).join(' '), spell, defOf));
// Overload: "Destroy target artifact you don't control." reads "Destroy all artifacts you don't control."
const overloaded = (spell, text) => (spell && spell.overloaded ? text.replace(/\btarget (\w+)( you don't control| an opponent controls)?\b/gi, (all, w, who) => `all ${w.endsWith('s') ? w : `${w}s`}${who ? ' your opponents control' : ''}`) : text);
// Consumed by Greed: "Gift a card" (asked as you cast it, see costChoices); Blasphemous Act's discount (selfDiscount).
const CAST_ONLY = /^(?:rebound|convoke|delve|dredge \d+|demonstrate|gravestorm|devoid|fuse|whenever .+|(?:multi)?kicker\s*(?:\{[^}]+\})+|buyback\s*(?:\{[^}]+\})+|(?:flashback|harmonize|overload)\s*[—-]?\s*\{.*|escalate\s*[—-].*|when you cast this spell\b.*|if you control a commander, you may cast this spell without paying its mana cost|cast this spell only before combat or during combat before blockers are declared|gift an? \w+|plot\s*(?:\{[^}]+\})+|awaken \d+\s*[—-]\s*(?:\{[^}]+\})+|jump-start|cast this spell only during the declare blockers step on an opponent's turn|this spell costs (?:\{[^}]+\})+ more to cast for each target beyond the first|this spell costs \{x\} less to cast, where x is the total (?:power|toughness|mana value) of .+|this spell costs \{\d+\} less to cast (?:for each .+|if (?:a player attacked you during their last turn|a creature is attacking you|you gained life this turn|a player's life total is less than or equal to half their starting life total|it targets a creature that was dealt damage this turn|you control an? \w+|there are \w+ or more nonland permanents on the battlefield))|undaunted|you may cast this spell as though it had flash if you pay \{\d+\} more to cast it|cast this spell only before attackers are declared|cast this spell only if you control two or more \w+?s|if you control an? \w+, you may pay \d+ life rather than pay this spell's mana cost|if you control an? \w+, rather than pay this spell's mana cost, you may have an opponent gain \d+ life|this spell costs \{\d+\} less to cast if you control a creature with flying|cast this spell only during combat(?: on an opponent's turn)?|if this spell was kicked, it has split second|spectacle (?:\{[^}]+\})+|replicate\s*[—-]\s*tap an untapped \w+ you control|this spell costs \{2\} less to cast if it targets a dinosaur you control|this spell costs \{2\} less to cast if it targets an attacking creature|this spell costs \{3\} less to cast if you've cast another spell this turn|ripple \d+|cast this spell only if you were dealt damage this turn by a red instant or sorcery spell|cast this spell only during the declare attackers step(?: and only if you've been attacked this step)?|if an opponent had a green creature enter the battlefield under their control this turn, you may pay \{u\} rather than pay this spell's mana cost|(?:delirium\s*[—-]\s*)?this spell costs \{2\} less to cast if there are four or more card types among cards in your graveyard|this spell costs \{2\} less to cast if it targets a tapped creature|conspire|if three or more creatures are attacking, you may pay \{u\} rather than pay this spell's mana cost|this spell costs \{1\} less to cast if it targets an attacking nontoken creature|you may pay \d+ life and exile a blue card from your hand rather than pay this spell's mana cost|if it's not your turn, you may exile a blue card from your hand rather than pay this spell's mana cost|you may exile a blue card from your hand rather than pay this spell's mana cost|if an opponent cast three or more spells this turn, you may pay \{0\} rather than pay this spell's mana cost|you may sacrifice a nontoken blue creature rather than pay this spell's mana cost|you may exile two blue cards from your hand rather than pay this spell's mana cost|as an additional cost to cast this spell, you may waterbend \{\d+\}|you may discard an island card and another card rather than pay this spell's mana cost|if an opponent searched their library this turn, you may pay \{0\} rather than pay this spell's mana cost|you may return two islands you control to their owner's hand rather than pay this spell's mana cost|as an additional cost to cast this spell, return a creature you control to its owner's hand|buyback\s*[—-]\s*discard two cards|assist|if this spell was kicked, create a 1\/1 white soldier creature token|you may pay \{2\}\{u\} rather than pay this spell's mana cost|this spell costs \{\d+\} less to cast if you've committed a crime this turn|as an additional cost to cast this spell, you may reveal a dragon card from your hand|this spell costs \{1\} less to cast if you control an artifact creature|this spell costs \{1\} less to cast if you control a spirit\. it also costs \{1\} less to cast if you control an enchantment|as long as you control a giant, you may cast this card from your graveyard by paying \{u\} rather than paying its mana cost\. if you cast this card this way and it would be put into your graveyard, exile it instead|splice onto arcane\s*[—-].+|splice onto arcane\s*(?:\{[^}]+\})+|this spell costs \{1\} less to cast if it targets an attacking or tapped creature|during turns other than yours, this spell costs \{3\} more to cast|as an additional cost to cast this spell, return a permanent you control to its owner's hand|as an additional cost to cast this spell, tap four untapped creatures you control|as an additional cost to cast this spell, sacrifice an artifact|cast this spell only during an opponent's turn, before attackers are declared|this spell costs \{1\} less to cast if it targets an attacking creature|this spell costs \{2\} less to cast if it targets a green permanent|this spell costs \{2\} less to cast if it's bargained|this spell costs \{2\} less to cast if it targets a permanent with mana value 1|splice onto instant or sorcery (?:\{[^}]+\})+|this spell costs \{3\} less to cast if it targets a creature whose controller has eight or more cards in their graveyard|this spell has flash as long as you control an? \w+|this spell costs \{2\} less to cast if you control at least two creatures that share a creature type|you may return three islands you control to their owner's hand rather than pay this spell's mana cost|this spell costs \{2\} less to cast if it targets a creature spell|as an additional cost to cast this spell, behold a jace or pay \{1\}|cast this spell only during an opponent's turn after their upkeep step|teamwork \d+|this spell costs \{1\}\{u\} less to cast if it targets an instant or sorcery spell|as an additional cost to cast this spell, blight \d+ or pay \{\d+\}|surge (?:\{[^}]+\})+|this spell costs \{2\} less to cast if you control a human creature and a non-human creature|this spell costs \{2\} less to cast if it targets a blue spell|during your turn, this spell costs \{2\}\{u\}\{u\} less to cast|this spell costs \{1\} less to cast during your turn|(?:raid\s*[—-]\s*)?if you attacked this turn, you may pay \{u\} rather than pay this spell's mana cost|as an additional cost to cast this spell, waterbend \{\d+\}|(?:corrupted\s*[—-]\s*)?this spell costs \{2\} less to cast if an opponent has three or more poison counters|as an additional cost to cast this spell, return a land you control to its owner's hand|you may exile a blue card with mana value (?:x|\d+) from your hand rather than pay this spell's mana cost|this spell costs \{u\} less to cast if an opponent cast two or more spells this turn|you may cast this spell as though it had flash if (?:x|\d+) is 3 or less|this spell costs \{2\} less to cast if you've cast another spell this turn|this spell costs \{u\}\{u\}\{u\} less to cast if an opponent has drawn four or more cards this turn|this spell costs \{1\} less to cast if you control two or more legendary creatures|sneak (?:\{[^}]+\})+|as an additional cost to cast this spell, sacrifice an artifact or creature|as an additional cost to cast this spell, you may behold an? \w+|this spell costs \{3\} less to cast if it targets a permanent you control|bargain|this spell costs \{1\} less to cast if it's bargained|you may cast this spell as though it had flash if you pay \{2\} more to cast it|as an additional cost to cast this spell, you may waterbend \{10\}|as an additional cost to cast this spell, sacrifice a blue permanent|buyback\s*[—-]\s*sacrifice three islands|as an additional cost to cast this spell, tap an untapped artifact you control or pay \{1\}|(?:metalcraft\s*[—-]\s*)?this spell costs \{1\} less to cast if you control three or more artifacts|as an additional cost to cast this spell, sacrifice a legendary creature or pay \{2\}|as an additional cost to cast this spell, waterbend \{x\}|if an opponent controls a forest and you control an island, you may cast this spell without paying its mana cost|you may cast this spell as though it had flash if it targets a permanent you control|paradigm|you may return an island you control to its owner's hand rather than pay this spell's mana cost|\w+cycling (?:\{[^}]+\})+|web-slinging (?:\{[^}]+\})+|cleave (?:\{[^}]+\})+|as an additional cost to cast this spell, you may exile any number of blue cards from your hand\. this spell costs \{2\} less to cast for each card exiled this way|this spell costs \{1\} less to cast if you control an artifact and \{1\} less to cast if you control an enchantment|this spell costs \{3\} less to cast if an opponent has seven or more cards in their graveyard|this spell costs \{7\} less to cast if it targets a spell or ability that targets a creature you control with power 7 or greater|as an additional cost to cast this spell, reveal a dinosaur card from your hand or pay \{1\}|prowl (?:\{[^}]+\})+|if an opponent had two or more creatures enter the battlefield under their control this turn, you may pay \{u\} rather than pay this spell's mana cost|this spell costs \{\d+\} less to cast if it targets a legendary creature|escape\s*[—-]\s*(?:\{[^}]+\})+, exile \w+ other cards from your graveyard|cast this spell only during combat (?:after|before) blockers are declared|cast this spell only after combat|cast this spell only during the declare blockers step|cast this spell only during an opponent's upkeep|if you control a plains, you may tap an untapped creature you control rather than pay this spell's mana cost|as an additional cost to cast this spell, discard x cards|as an additional cost to cast this spell, exile a creature card from your graveyard|as an additional cost to cast this spell, reveal a creature card from your hand|if you control a swamp, you may sacrifice a creature rather than pay this spell's mana cost|this spell costs \{x\} less to cast, where x is your devotion to black(?: \(.*\))?|all creatures able to block target creature this turn do so)\.?$/i; // (white and black instants: these timings and costs aren't applied)
const hasX = (inst, defOf) => /\{X\}/i.test(String(factsOf(inst, defOf).manaCost || factsOf(inst, defOf).cost || ''));
const fillX = (text, inst, defOf) => (inst && inst.xValue != null && hasX(inst, defOf) ? String(text).replace(/\bX\b/g, String(inst.xValue)) : text);

// Your instant or sorcery whose whole text runEffect can do ("Draw two cards.", "Each opponent
// loses 3 life.", "Proliferate.", Relentless Assault): it's done and goes to the graveyard.
// Returns true if it did that.
function spellResolve(game, s, spell, defOf, ctx) {
  if (!spell || spell.faceDown || spell.zone !== 'battlefield' || !/\b(instant|sorcery)\b/i.test(front(spell.typeLine))) return false;
  const text = spellText(spell, defOf);
  if (!canRunAll(text, Object.assign({ self: spell, other: true }, ctx))) return false;
  for (let i = 0; i <= (spell.extraCopies || 0); i++) runFor(game, s, spell, text, i ? 'resolved (the copy)' : 'resolved', ctx, defOf); // Ancestral Communion's copy
  delete spell.extraCopies;
  delete spell.fused; // Fuse: one card again
  // Demonstrate: the opponent's copy, done on their side.
  if (spell.demonstrated && s === game && game.bot) runFor(game, game.bot.s, spell, text, "resolved (the opponent's copy)", null, defOf);
  delete spell.demonstrated;
  if (spell.zone === 'battlefield') G.move(s, spell.iid, spell.castAftermath ? 'exile' : 'graveyard'); // aftermath: exiled after
  if (spell.foundry && spell.zone === 'exile') spell.exiledWith = spell.foundry; // Forger's Foundry
  return true;
}

// Cascade: cards come off the top of the library until a nonland card that costs less; that one
// is cast for free, the rest go on the bottom in a random order. Opp's instants and sorceries are
// done only if runEffect can do all of them.
function cascade(game, s, spell, defOf, ctx) {
  const cmcOf = c => (c.bot ? c.bot.cmc : (defOf(c.id) || {}).cmc) || 0;
  const cmc = cmcOf(spell);
  const k = s.zones.library.findIndex(iid => !G.isLand(s.cards[iid]) && cmcOf(s.cards[iid]) < cmc);
  const shown = s.zones.library.splice(0, k < 0 ? s.zones.library.length : k);
  G.shuffleArray(shown);
  if (k < 0) {
    s.zones.library.push(...shown);
    G.log(s, `${spell.name} (cascade): no card that costs less than ${cmc}.`);
    return;
  }
  const hit = s.cards[s.zones.library[0]];
  s.zones.library.push(...shown);
  G.log(s, `${spell.name} (cascade): revealed ${shown.length + 1} and cast ${hit.name} for free.`);
  castFromLibrary(game, s, hit, defOf, 'cast by cascade');
}

// A card in s's library cast without paying its mana cost (cascade, ripple). Yours goes to the
// battlefield as cast, and app.js resolves it. Opp's instants and sorceries are done only if
// runEffect can do all of them, then go to the graveyard. Returns true for those (Opp's
// instants and sorceries), since spellCast isn't run for them.
function castFromLibrary(game, s, hit, defOf, how) {
  hit.freeCast = true;
  hit.xValue = 0; // cast without paying its mana cost: X is 0
  const opps = isOpps(game, s);
  if (opps && /\b(instant|sorcery)\b/i.test(front(hit.typeLine))) {
    const text = spellText(hit, defOf);
    // target: Opp picks targets (oppCtx), as for the spells it casts from its hand (plainSpell)
    if (canRunAll(text, { hitOpps: true, other: true, target: true })) runFor(game, s, hit, text, how, null, defOf);
    G.move(s, hit.iid, 'graveyard');
    return true;
  }
  G.move(s, hit.iid, 'battlefield', { cast: true }); // yours: game.js tells app.js it was cast
  if (opps) spellCast(game, s, hit, defOf, null);
  return false;
}

// Ripple N (the Surging cards): "When you cast this spell, you may reveal the top N cards of your
// library. You may cast spells with the same name as this spell from among those cards without
// paying their mana costs. Put the rest on the bottom of your library." Always done (the free
// spells are only ever good for you). Each card cast this way ripples too, after this ripple is
// over (as on the stack): their ripples wait in a queue, so they see the library without these
// four.
const RIPPLE = /^ripple (\d+)\b/i;
let rippleQueue = null; // [s, spell, n] waiting while a ripple is being done
function ripple(game, s, spell, n, defOf) {
  if (rippleQueue) { rippleQueue.push([s, spell, n]); return; }
  rippleQueue = [[s, spell, n]];
  try {
    while (rippleQueue.length) {
      const [t, sp, k] = rippleQueue.shift();
      const top = t.zones.library.slice(0, k);
      if (!top.length) continue;
      const same = top.filter(iid => t.cards[iid].name === sp.name);
      // the rest to the bottom; the same-named ones stay on top until they're cast, just below
      t.zones.library = [...same, ...t.zones.library.slice(top.length), ...top.filter(iid => !same.includes(iid))];
      G.log(t, `${sp.name} (ripple ${k}): revealed ${top.length}, ${same.length ? `cast ${same.length} more for free` : 'none with the same name'}.`);
      for (const iid of same) {
        // spellCast queues the ripple of yours and of Opp's permanents; Opp's instants and sorceries skip spellCast
        if (castFromLibrary(game, t, t.cards[iid], defOf, 'cast by ripple')) rippleQueue.push([t, t.cards[iid], k]);
      }
    }
  } finally {
    rippleQueue = null;
  }
}

// After an action: life gained ("Whenever you gain life, put a +1/+1 counter on Ajani's
// Pridemate", "… that many …"), unless a card says that player can't gain life (Sulfuric Vortex),
// in which case the gain is taken back. before: { you, opp } life totals before the action.
// friends: online, the other players' tableRules (their Erebos counts too).
// Also "Whenever an opponent loses life, you gain that much life." (Bloodthirsty Conqueror) when the
// other side lost life. What those triggers do can set off more (Sanguine Bond with Bloodthirsty
// Conqueror goes on until someone is at 0), so it goes round until nothing changes (at most 100 times).
const GAIN_WATCH = /^whenever you gain life( for the first time each turn)?, (?:you may )?(.+)$/i;
// n, the life gained or lost, filled in: "that much life", "that many". Field-Tested Frying Pan: "this creature gets +X/+X until end of
// turn, where X is the amount of life you gained"; Well of Lost Dreams: "you may pay {X}, where X is less than or equal to the amount of
// life you gained. If you do, draw X cards."
const gainFill = (text, n) => text.replace(/put a \+1\/\+1 counter on target creature for each 1 life you gained/i, `put ${n} +1/+1 counters on target creature`).replace(/\bthat much life\b/gi, `${n} life`).replace(/\bthat many\b/gi, String(n))
  .replace(/\+x\/\+x until end of turn, where x is the amount of life you gained\b/i, `+${n}/+${n} until end of turn`)
  .replace(/^pay \{x\}, where x is less than or equal to the amount of life you gained\. if you do, draw x cards\.?$/i, `pay up to {${n}} to draw that many cards`);
const LOSS_WATCH = /^whenever an opponent loses life( during your turn)?, (?:you may )?(.+)$/i;
const SELF_LOSS_WATCH = /^whenever you lose life( for the first time each turn)?, (?:you may )?(.+)$/i;
function lifeChanged(game, before, defOf, ctx, friends = []) {
  const tables = [{ t: game, key: 'life', was: before.you }];
  if (game.bot && before.opp != null) tables.push({ t: game.bot.s, key: 'oppLife', was: before.opp });
  const rules = tables.map(x => tableRules(x.t, defOf)).concat(friends.map(r => ({ noGain: r.noGain || {} })));
  // Teferi's Protection: "your life total can't change" until your next turn. Platinum Emperion: always.
  tables.forEach(x => { if (game[x.key] !== x.was && permanents(x.t).some(w => oracleLines(w, defOf).some(l => NEAR.PLATINUM.test(l)))) { G.log(x.t, `Platinum Emperion: the life total stays ${x.was}.`); game[x.key] = x.was; } });
  tables.forEach(x => {
    if (x.t.untilNextTurn && x.t.untilNextTurn.lifeLock && game[x.key] !== x.was) {
      G.log(x.t, `${x.t === game ? 'Your' : "Opp's"} life total can't change, so it stays ${x.was}.`);
      game[x.key] = x.was;
    }
  });
  const fill = gainFill;
  for (let round = 0; round < 100; round++) {
    const fired = [];
    tables.forEach((x, i) => {
      const gained = game[x.key] - x.was;
      if (gained > 0 && rules.some((r, j) => r.noGain.all || (r.noGain.opps && j !== i) || (r.noGain.self && j === i))) {
        game[x.key] = x.was;
        G.log(x.t, `${x.t === game ? 'You' : 'Opp'} can't gain life, so the ${gained} life is taken back.`);
      }
    });
    tables.forEach((x, i) => {
      // Plague Drone (the other side's): life gained is lost instead
      const pg = game[x.key] - x.was;
      if (pg > 0 && tables.length > 1 && permanents(tables[1 - i].t).some(w => oracleLines(w, defOf).some(l => NEAR.PLAGUE_DRONE.test(l)))) { game[x.key] = x.was - pg; G.log(x.t, `Plague Drone: ${pg} life lost instead.`); }
      // Emet-Selch (the other side's): this side lost life, so an instant or sorcery in its graveyard can be cast (once a turn)
      if (game[x.key] < x.was && tables.length > 1) { const o = tables[1 - i].t; if (o.emetTurn !== o.turn && permanents(o).some(w => oracleLines(w, defOf).some(l => NEAR.EMET_SELCH.test(l)))) { const c = o.zones.graveyard.map(iid => o.cards[iid]).filter(y => /\b(instant|sorcery)\b/i.test(front(y.typeLine || ''))).sort((p1, p2) => cmcOfInst(p2, defOf) - cmcOfInst(p1, defOf))[0]; if (c) { o.emetTurn = o.turn; c.graveOkTurn = o.turn; c.castAftermath = true; } } }
    });
    tables.forEach((x, i) => {
      // Bloodletter of Aclazotz (the other side's, on its turn): "If an opponent would lose life during your turn, they lose twice that much life instead."
      if (game[x.key] < x.was && tables.length > 1 && !tables[1 - i].t.offTurn) {
        const twice = permanents(tables[1 - i].t).filter(w => oracleLines(w, defOf).some(l => VAMP.BLOODLETTER.test(l))).length;
        if (twice) { const more = (x.was - game[x.key]) * (2 ** twice - 1); game[x.key] -= more; G.log(x.t, `${more} more life lost (they lose twice that much).`); }
      }
      // Valgavoth (the other side's): this side lost life for the first time on its own turn
      if (game[x.key] < x.was && tables.length > 1 && !x.t.offTurn && x.t.valgaTurn !== x.t.turn) { const o = tables[1 - i].t; const vs = permanents(o).filter(w => oracleLines(w, defOf).some(l => NEAR.VALGAVOTH.test(l))); if (vs.length) { x.t.valgaTurn = x.t.turn; vs.forEach(w => { G.counter(o, w.iid, '+1/+1', 1, { effect: true }); G.drawCards(o, 1, o !== game); }); } }
      // Vizkopa Guildmage: this side gained life this turn: the other side loses that much
      if (game[x.key] > x.was && tables.length > 1 && x.t.vizkopaTurn === x.t.turn) game[tables[1 - i].key] -= game[x.key] - x.was;
      // Wedding Ring (the other side's): this side, holding a Wedding Ring, gained life on its turn: they gain that much
      if (game[x.key] > x.was && tables.length > 1 && !x.t.offTurn) { const o = tables[1 - i]; for (const w of permanents(o.t)) { const wr = oracleLines(w, defOf).map(l => NEAR.WEDDING_LIFE.exec(l)).find(Boolean); if (wr && permanents(x.t).some(c => c.name === wr[1]) && w.ringTurn !== x.t.turn) { w.ringTurn = x.t.turn; game[o.key] += game[x.key] - x.was; } } }
      // Punishing Fire (the other side's graveyard): back to hand for {R} when this side gains life
      if (game[x.key] > x.was && tables.length > 1) {
        const o = tables[1 - i].t;
        for (const c of o.zones.graveyard.map(iid => o.cards[iid]).filter(c => c.punishTurn !== o.turn)) {
          const pf = oracleLines(c, defOf).map(l => NEAR.PUNISHING.exec(l)).find(Boolean);
          if (!pf) continue;
          const pays = o === game ? !!G.autoPay(JSON.parse(JSON.stringify(o)), pf[1]) : affordable(o, pf[1], 0);
          if (!pays) continue;
          c.punishTurn = o.turn;
          if (o === game) G.autoPay(o, pf[1]); else onOpp(game, () => G.autoPay(o, pf[1]));
          G.move(o, c.iid, 'hand');
          G.log(o, `${c.name}: paid ${pf[1]} and returned to the hand.`);
        }
      }
      // Boon Reflection: "If you would gain life, you gain twice that much life instead." (each one doubles; before Angel of Vitality's +1)
      if (game[x.key] > x.was) {
        const twice = permanents(x.t).filter(w => oracleLines(w, defOf).some(l => /^if you would gain life, you gain twice that much life instead\.?$/i.test(l))).length;
        if (twice) { const more = (game[x.key] - x.was) * (2 ** twice - 1); game[x.key] += more; G.log(x.t, `${more} more life (you gain twice that much).`); }
      }
      // Angel of Vitality: "If you would gain life, you gain that much life plus 1 instead." (once for each of them)
      if (game[x.key] > x.was) {
        const plus = permanents(x.t).filter(w => oracleLines(w, defOf).some(l => /^if you would gain life, you gain that much life plus (\d+) instead\.?$/i.test(l))).length;
        if (plus) { game[x.key] += plus; G.log(x.t, `${plus} more life (if you would gain life, you gain that much plus 1).`); }
      }
      const change = game[x.key] - x.was;
      x.was = game[x.key];
      if (change < 0) x.t.lostLife = (x.t.lostLife || 0) - change; // Archfiend of Despair (until G.endOfTurn)
      // Intermediate Chirography: "Whenever you lose life for the first time each turn, put a +1/+1 counter on target creature you control."
      if (change < 0) {
        for (const w of permanents(x.t)) {
          for (const line of oracleLines(w, defOf)) {
            const m = SELF_LOSS_WATCH.exec(line);
            if (!m || (m[1] && x.t.lossTurn === x.t.turn)) continue;
            fired.push({ t: x.t, w, effect: fill(m[2], -change), why: `lost ${-change} life` });
          }
        }
        x.t.lossTurn = x.t.turn;
      }
      if (change > 0) {
        for (const w of permanents(x.t)) {
          for (const line of oracleLines(w, defOf)) {
            const m = GAIN_WATCH.exec(line);
            if (!m || (m[1] && x.t.gainTurn === x.t.turn)) continue;
            fired.push({ t: x.t, w, effect: fill(m[2], change), why: `gained ${change} life` });
          }
        }
        x.t.gainedLife = (x.t.gainTurn === x.t.turn ? x.t.gainedLife || 0 : 0) + change; // Blossoming Bogbeast: "the amount of life you gained this turn"
        x.t.pendingGain = 0;
        x.t.gainTurn = x.t.turn;
      } else if (change < 0 && tables.length > 1) {
        const other = tables[1 - i].t;
        for (const w of permanents(other)) {
          for (const line of oracleLines(w, defOf)) {
            const m = LOSS_WATCH.exec(line);
            if (!m || (m[1] && other.offTurn)) continue;
            fired.push({ t: other, w, effect: fill(m[2], -change), why: `${x.t === game ? 'you' : 'Opp'} lost ${-change} life` });
          }
        }
      }
    });
    if (!fired.length) return;
    fired.forEach(f => runFor(game, f.t, f.w, f.effect, f.why, f.t === game ? ctx : null, defOf));
    if (game.life <= 0 || (game.bot && game.oppLife <= 0)) return;
  }
}
