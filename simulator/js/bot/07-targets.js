/*
 * The computer opponent (Opp), part 7 of 11: 07-targets.js
 *
 * Cards cast or put back from graveyards, your hand or exile; targets (targetEffect, applyTarget);
 * and the settle… rewrites of the Tarkir, Bloomburrow, Lord of the Rings, Edge of Eternities and
 * 16–20-cards-left precons: their wordings as ones runEffect does.
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';

// ---------- cards from graveyards, your hand or exile ----------

// "Return target creature card from your graveyard to your hand", "Put target non-Dragon creature
// card from a graveyard onto the battlefield under your control", "Put up to two creature cards from
// graveyards onto the battlefield under your control", "Return one or two target creature and/or
// planeswalker cards from your graveyard to your hand", "put up to seven permanent cards from your
// hand onto the battlefield", "Put target creature card exiled with The Darkness Crystal onto the
// battlefield tapped under your control with two additional +1/+1 counters on it".
// Returns { min, max, what, from: 'mine' | 'any' | 'theirs' | 'hand' | 'exiled', exiledWith, to, tapped, counters } or null.
const CARD_MOVE = new RegExp(`^(?:return|put) (up to )?(one, two, or three|one or two|any number of|${COUNT.slice(1, -1)}|eight|nine|ten)? ?(?:target )?(.+?) cards? from (your graveyard|a graveyard|graveyards|an opponent's graveyard|that player's graveyard|your hand or graveyard|your hand) (to your hand|to its owner's hand|(?:onto|to) the battlefield( tapped)?(?: under your control)?)$`, 'i');
const EXILED_MOVE = /^put target (.+?) cards?(?: with mana value (x|\d+))? exiled with (.+?) onto the battlefield( tapped)? under your control(?: with (\w+) additional ([\w+/-]+) counters? on it)?$/i; // Shelob: "… with mana value X …" (the X paid)
// Also "put any number of creature cards from your hand onto the battlefield" (Last March of the
// Ents) and "You may put a land card from your hand onto the battlefield" (Growth Spiral).
function cardMoveSpec(part) {
  let p = String(part).trim().replace(/\.$/, '');
  const may = /^you may /i.test(p);
  p = p.replace(/^you may /i, '');
  // Nethroi: "… creature cards with total power 10 or less from your graveyard …"
  const tp = / with total power (\d+) or less(?= from )/i.exec(p);
  if (tp) p = p.replace(tp[0], '');
  // Shuri's Fabricator: "… to the battlefield with a finality counter on it"; Heart-Shaped Herb: "with three +1/+1 counters on it".
  const wc = /^(.+? (?:on)?to the battlefield(?: tapped)?(?: under (?:your|its owner's) control)?) with (an?|one|two|three|four|five|\d+) ([\w+/-]+) counters? on (?:it|them)$/i.exec(p);
  if (wc) { const inner = cardMoveSpec(wc[1]); return inner && Object.assign(inner, { counters: { n: toNumber(wc[2]), kind: wc[3].toLowerCase() } }); }
  // Winter Soldier: "… creature card with mana value 3 or less from your graveyard …" (see fillWhereX)
  const mv = / with mana value (\d+) or less(?= from )/i.exec(p);
  if (mv) { const inner = cardMoveSpec(p.replace(mv[0], '')); return inner && Object.assign(inner, { mvMax: Number(mv[1]) }); }
  let m = CARD_MOVE.exec(p);
  if (m && tp) return Object.assign(cardMoveSpec(p), { totalPower: Number(tp[1]) });
  if (m) {
    const any = /any number/i.test(m[2] || '');
    const n = any ? 99 : m[2] ? (/one or two/i.test(m[2]) ? 2 : /one, two, or three/i.test(m[2]) ? 3 : toNumber(m[2])) : 1; // Aberrant Return: one, two, or three
    if (!n) return null;
    const min = m[1] || may || any ? 0 : /one or two|one, two, or three/i.test(m[2] || '') ? 1 : n;
    const from = { 'your graveyard': 'mine', 'a graveyard': 'any', graveyards: 'any', "an opponent's graveyard": 'theirs', "that player's graveyard": 'theirs', 'your hand': 'hand', 'your hand or graveyard': 'handGrave' }[m[4].toLowerCase()]; // Dread Tiller: handGrave
    // Naya Charm: "Return target card from a graveyard to its owner's hand" (it stays on its own side).
    return { min, max: n, what: m[3].toLowerCase(), from, to: /hand/i.test(m[5]) ? 'hand' : 'battlefield', tapped: !!m[6], counters: null, owner: /owner/i.test(m[5]) };
  }
  m = EXILED_MOVE.exec(p);
  if (m) return { min: 1, max: 1, what: m[1].toLowerCase(), from: 'exiled', exiledWith: m[3], to: 'battlefield', tapped: !!m[4], counters: m[5] ? { n: toNumber(m[5]), kind: m[6].toLowerCase() } : null, ...(m[2] && /^\d+$/.test(m[2]) ? { mvExact: Number(m[2]) } : {}) };
  return null;
}
// Does a card fit "creature", "non-Dragon creature", "creature and/or planeswalker", "permanent"?
// Midnight Banshee: "each nonblack creature" (a color word; colorsOfInst with the last card lookup).
const COLOR_LETTER = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
const cardFits = (inst, what) => String(what).toLowerCase().split(/\s+(?:and\/or|or)\s+|,\s*/).some(alt => alt.split(/\s+/).filter(Boolean).every(w => {
  const not = /^non-?(.+)$/.exec(w);
  if (not && COLOR_LETTER[not[1]]) return !colorsOfInst(inst, lastDefOf).includes(COLOR_LETTER[not[1]]);
  if (COLOR_LETTER[w]) return colorsOfInst(inst, lastDefOf).includes(COLOR_LETTER[w]);
  if (not) return !hasType(inst, singular(not[1]));
  if (w === 'token' || w === 'tokens') return !!inst.token;
  if (w === 'permanent' || w === 'permanents') return !/\b(instant|sorcery)\b/i.test(front(inst.typeLine));
  if (w === 'card' || w === 'cards') return true;
  if (w === 'historic') return /\b(legendary|artifact|saga)\b/i.test(front(inst.typeLine));
  // Jared Carthalion: "target multicolored card" (game.js keeps a card's colors on it).
  if (w === 'multicolored' || w === 'monocolored') {
    const n = inst.allColors ? 5 : (inst.tokenColors || inst.cardColors || (inst.bot && inst.bot.colors) || []).length;
    return w === 'multicolored' ? n > 1 : n === 1;
  }
  return hasType(inst, singular(w));
}));
// The cards a spec can take, from table g (whoever's effect it is) and other (the other table):
// [{ s, iid }].
function moveChoices(g, other, spec) {
  const tables = spec.from === 'mine' || spec.from === 'hand' || spec.from === 'handGrave' ? [g] : spec.from === 'theirs' ? [other] : [g, other];
  const zones = spec.from === 'hand' ? ['hand'] : spec.from === 'exiled' ? ['exile'] : spec.from === 'handGrave' ? ['hand', 'graveyard'] : ['graveyard'];
  return tables.filter(t => t && t.zones).flatMap(t => zones.flatMap(zone => t.zones[zone]).filter(iid => {
    const c = t.cards[iid];
    return c && cardFits(c, spec.what) && (spec.from !== 'exiled' || c.exiledWith === spec.exiledWith || String(c.exiledWith).split(',')[0] === spec.exiledWith) // "exiled with Shelob"
      && (spec.mvMax == null || ((c.bot && c.bot.cmc) != null ? c.bot.cmc : c.cmc || 0) <= spec.mvMax)
      && (spec.mvExact == null || cmcOfInst(c, lastDefOf) === spec.mvExact); // Shelob
  }).map(iid => ({ s: t, iid })));
}
// Karumonix: picks from the top cards go to your hand, the rest to the bottom in a random order.
function applyDig(g, top, picks, src) {
  picks.forEach(iid => G.move(g, iid, 'hand'));
  const rest = G.shuffleArray(top.filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library'));
  rest.forEach(iid => G.move(g, iid, 'library', { bottom: true }));
  G.log(g, `${src}: took ${picks.length ? andList(picks.map(iid => g.cards[iid].name)) : 'nothing'}; ${rest.length} on the bottom.`);
}
// The creature type worth the most among these cards (for "choose a creature type"); grave: count cards
// (Patriarch's Bidding) rather than their stats.
function bestOwnType(list, defOf, grave) {
  const worth = {};
  for (const c of list) {
    const sub = (front(c.typeLine).split('—')[1] || '').trim().split(/\s+/).filter(Boolean).concat(c.extraTypes || []);
    const v = grave ? 1 + ((c.bot ? c.bot.cmc : (defOf(c.id) || {}).cmc) || 0) / 10 : value(stats(c, c.bot || defOf(c.id)));
    new Set(sub.map(w => w.toLowerCase())).forEach(w => { worth[w] = (worth[w] || 0) + v; });
  }
  const best = Object.keys(worth).sort((a, b) => worth[b] - worth[a])[0];
  return best ? best[0].toUpperCase() + best.slice(1) : null;
}
// The color the cards in hand on table g need most (B when nothing says).
function neededColor(g) {
  const n = {};
  g.zones.hand.forEach(iid => (String((g.cards[iid].bot && g.cards[iid].bot.cost) || g.cards[iid].cost || '').match(/[WUBRG]/g) || []).forEach(k => { n[k] = (n[k] || 0) + 1; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'B';
}

// Moves the picked cards where the spec says, onto g (taking them from the other table if they're there).
// spec.sameName: every other card in that graveyard with the same name comes too (Rat King, Verminister).
function applyMoveCards(g, spec, picks, src, defOf) {
  // Nethroi: only as many as fit in the total power (in the order picked).
  if (spec.totalPower != null) {
    let left = spec.totalPower;
    picks = picks.filter(p => { const k = num(factsOf(p.s.cards[p.iid], defOf).power); if (k > left) return false; left -= k; return true; });
  }
  if (spec.sameName) {
    const more = [];
    picks.forEach(p => { const name = p.s.cards[p.iid] && p.s.cards[p.iid].name; p.s.zones.graveyard.forEach(iid => { if (iid !== p.iid && p.s.cards[iid].name === name) more.push({ s: p.s, iid }); }); });
    picks = [...picks, ...more];
  }
  const names = [];
  for (const { s, iid } of picks) {
    const c = s.cards[iid];
    if (!c) continue;
    names.push(c.name);
    g.lastMoved = c; // Jared Carthalion: "If that card was all colors, …"
    if (spec.owner) { G.move(s, iid, 'hand'); continue; }
    const inst = s === g ? c : takeCard(s, iid, g, 'exile', { defOf });
    G.move(g, inst.iid, spec.to, { put: true });
    g.lastMoved = inst; // Puppeteer Clique: "It gains haste. At the beginning of your next end step, exile it."
    if (spec.to !== 'battlefield') continue;
    if (spec.tapped) { inst.tapped = true; inst.tappedFor = null; }
    if (spec.counters) G.counter(g, inst.iid, spec.counters.kind, spec.counters.n, { effect: true });
    delete inst.exiledWith;
  }
  const to = spec.to === 'hand' ? 'to your hand' : `onto the battlefield${spec.tapped ? ' tapped' : ''}`;
  G.log(g, `${src ? src.name : 'Effect'}: ${names.length ? `put ${andList(names)} ${to}` : 'no cards to take'}.`);
}
// Opp (or an automatic game) takes the most expensive cards it can.
function autoMoveCards(g, other, spec, src, defOf) {
  const cmc = c => (c.bot ? c.bot.cmc : (defOf(c.id) || {}).cmc) || 0;
  const picks = moveChoices(g, other, spec).sort((a, b) => cmc(b.s.cards[b.iid]) - cmc(a.s.cards[a.iid])).slice(0, spec.totalPower != null ? 99 : spec.max);
  applyMoveCards(g, spec, picks, src, defOf);
}

// A card changes tables (Junji putting Opp's creature onto your battlefield, Reno and Rude exiling
// Opp's top card for you): it leaves fromS's zones and arrives in toS's zone. The card remembers its
// owner ('you' or 'opp'), so it goes back to them once it leaves the battlefield (G.hooks.sendHome).
// opts.quiet: it just appears there (no zone-change triggers); opts.defOf: for Opp's facts about
// a card of yours it takes. Your table is the one with game.bot on it. Returns the card on toS.
const roleOf = t => (t.bot ? 'you' : 'opp');
function takeCard(fromS, iid, toS, zone, opts = {}) {
  const c = fromS.cards[iid];
  const from = c.zone;
  const list = fromS.zones[from];
  if (list && list.indexOf(iid) >= 0) list.splice(list.indexOf(iid), 1);
  delete fromS.cards[iid];
  const inst = Object.assign({}, c, { iid: 'c' + toS.nextId++, zone: 'exile' });
  const owner = c.owner || roleOf(fromS);
  if (owner === roleOf(toS)) delete inst.owner;
  else inst.owner = owner;
  if (roleOf(toS) === 'you') delete inst.bot;
  else if (!inst.bot) inst.bot = facts((opts.defOf && opts.defOf(c.id)) || { typeLine: c.typeLine });
  toS.cards[inst.iid] = inst;
  toS.zones.exile.push(inst.iid);
  if (!opts.quiet && G.hooks.moved) G.hooks.moved(fromS, c, from, zone);
  if (zone !== 'exile') G.move(toS, inst.iid, zone);
  return inst;
}
// Currency Converter: "Whenever you discard a card, you may exile that card from your graveyard." A
// card of table s being discarded goes to exile instead, kept with the artifact. Returns 'exile' or null.
// Also: Containment Construct ("… If you do, you may play that card this turn."), Moonstone ("… until the end of your
// next turn, you may play that card"), Doctor Doom ("Whenever you discard one or more land cards, each opponent loses 2 life.").
// s.discardTurn / s.discardCount: what was discarded this turn (Typhoid Mary, Living Laser). game: for life (optional).
const DISCARD_PAY = /^whenever you discard an? (?:(\w+) )?card, you may pay ((?:\{[^}]+\})+)\. if you do, (.+?)\.?$/i;
function discardWatch(s, inst, defOf, game = null) {
  if (inst.faceDown) return null;
  s.lastDiscard = inst; // Mercurial Chemister
  if (s.rielleTurn !== s.turn && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.RIELLE_DISCARD.test(l)))) { s.rielleTurn = s.turn; G.drawCards(s, 1, !s.bot); } // Rielle (one for the first discard)
  permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.HOWLER_DISCARD.test(l))).forEach(() => { const c = creatures(s).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (c) pumpBy(c, 2, 0); }); // Captain Howler (your strongest creature)
  if (isA(inst, 'island') || isA(inst, 'pirate') || isA(inst, 'vehicle')) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.MARY_READ.test(l))).forEach(w => { const tok = artifactTokens(s, w, 1, 'treasure'); (Array.isArray(tok) ? tok : [tok]).forEach(x => { if (x && x.iid) x.tapped = true; }); }); // Mary Read and Anne Bonny
  if (isA(inst, 'spirit') || oracleLines(inst, defOf).some(l => /^disturb\b/i.test(l))) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.SIFTERS.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true })); // Shipwreck Sifters
  if (isA(inst, 'artifact')) permanents(s).filter(w => w.urzaTurn !== s.turn && oracleLines(w, defOf).some(l => NEAR.URZA_DISCARD.test(l))).forEach(w => { w.urzaTurn = s.turn; runEffect(s, 'create a tapped Powerstone token', { defOf, self: w }); }); // Urza, Powerstone Prodigy
  { const mo = game && game.bot ? (s === game ? game.bot.s : game) : null; if (mo) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.MYSTIC_REDACTION.test(l))).forEach(() => G.mill(mo, 2)); } // Mystic Redaction
  { const ao = game && game.bot ? (s === game ? game.bot.s : game) : null; if (ao) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.SEEING_ARBITER.test(l))).forEach(() => { const x = new Set(s.zones.graveyard.map(iid => cmcOfInst(s.cards[iid], defOf))).size; const c = creatures(ao).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (c && x) pumpBy(c, -x, 0); }); } // All-Seeing Arbiter (until end of turn)
  // Waste Not (the other side's)
  const wnSide = game && game.bot && (s === game ? game.bot.s : game);
  if (wnSide) permanents(wnSide).forEach(w => oracleLines(w, defOf).forEach(l => { const wn = NEAR.WASTE_NOT.exec(l); if (!wn) return; const k = wn[1].toLowerCase(); const fits = k === 'creature' ? G.isCreature(inst) : k === 'land' ? G.isLand(inst) : !G.isCreature(inst) && !G.isLand(inst); if (!fits) return; if (/^add \{B\}\{B\}$/i.test(wn[2])) wnSide.mana.B = (wnSide.mana.B || 0) + 2; else runEffect(wnSide, wn[2].replace(/2\/2 black zombie/i, '2/2 black Zombie'), { self: w, defOf }); }));
  // Bone Miser: a creature card discarded makes a Zombie, a land {B}{B}, anything else a card
  permanents(s).forEach(w => oracleLines(w, defOf).forEach(l => { const bm = NEAR.BONE_MISER.exec(l); if (!bm) return; const k = bm[1].toLowerCase(); const fits = k === 'creature' ? G.isCreature(inst) : k === 'land' ? G.isLand(inst) : !G.isCreature(inst) && !G.isLand(inst); if (!fits) return; if (/^add \{B\}\{B\}$/i.test(bm[2])) s.mana.B = (s.mana.B || 0) + 2; else runEffect(s, bm[2].replace(/2\/2 black zombie/i, '2/2 black Zombie'), { self: w, defOf }); }));
  // Oskar, Rubbish Reclaimer: a nonland card discarded can be cast from the graveyard this turn
  if (!G.isLand(inst) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.OSKAR.test(l)))) inst.graveOkTurn = s.turn;
  // Sangromancer (the other side's): "Whenever an opponent discards a card, you may gain 3 life."
  const o = game && (s === game ? game.bot && game.bot.s : game);
  for (const w of o ? permanents(o) : []) {
    const sg = oracleLines(w, defOf).map(l => B29.SANGROMANCER.exec(l)).find(Boolean);
    if (sg) runFor(game, o, w, sg[1], 'an opponent discarded', o === game ? { other: s, defOf } : null, defOf);
  }
  if (s.discardTurn !== s.turn) { s.discardTurn = s.turn; s.discardCount = 0; }
  s.discardCount++;
  inst.discardedTurn = s.turn; // mayhem
  s.lastDiscardedIid = inst.iid; // Fiery Encore
  permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.SKYRAY.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true })); // Scrounging Skyray
  // Brallin: a +1/+1 counter and 1 damage to each opponent
  permanents(s).forEach(w => { const br = oracleLines(w, defOf).map(l => NEAR.BRALLIN.exec(l)).find(Boolean); if (!br) return; G.counter(s, w.iid, '+1/+1', 1, { effect: true }); if (game) addLife(game, s === game ? 'opp' : 'you', -Number(br[1])); });
  // Spirit Cairn (either table's): pay {W} for a Spirit
  if (game) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).forEach(w => { const sc = oracleLines(w, defOf).map(l => NEAR.SPIRIT_CAIRN.exec(l)).find(Boolean); if (sc) fireOn(game, t, w, `${inst.name} was discarded`, `you may pay ${sc[1]} to do "${sc[2]}"`, t === game ? { other: game.bot ? game.bot.s : null, defOf } : null, defOf); }));
  // Jo Grant: "Whenever you cycle a card, …" (read on any discard of yours)
  permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.CYCLE_COUNTER.test(l))).forEach(w => G.counter(s, w.iid, '+1/+1', 1, { effect: true }));
  // Veronica: the first nonland discard each turn makes a Junk token
  if (!G.isLand(inst) && s.veronicaTurn !== s.turn) {
    for (const w of permanents(s)) { const v = oracleLines(w, defOf).map(l => NEAR.VERONICA.exec(l)).find(Boolean); if (v) { s.veronicaTurn = s.turn; runEffect(s, v[1], { self: w, defOf, other: game ? (s === game ? game.bot && game.bot.s : game) : null }); } }
  }
  let to = null;
  for (const w of permanents(s)) {
    for (const l of oracleLines(w, defOf)) {
      if (!to && /^whenever you discard a card, (?:you may )?exile that card from your graveyard\.?$/i.test(l)) {
        inst.exiledWith = w.iid;
        G.log(s, `${w.name}: exiled the discarded ${inst.name}.`);
        to = 'exile';
      }
      const p = /^whenever you discard a card, you may exile that card from your graveyard\. if you do, (you may play that card this turn|until the end of your next turn, you may play that card)\.?$/i.exec(l);
      if (p && !to) {
        inst.playable = { until: s.turn + (/next turn/i.test(p[1]) ? 1 : 0) };
        G.log(s, `${w.name}: exiled the discarded ${inst.name}; it can be played ${/next turn/i.test(p[1]) ? 'until the end of the next turn' : 'this turn'}.`);
        to = 'exile';
      }
      // Anje Falkenrath: "Whenever you discard a card, if it has madness, untap Anje Falkenrath."
      const an = VAMP.MADNESS_UNTAP.exec(l);
      if (an && w.tapped && isSelf(an[1], w) && oracleLines(inst, defOf).some(x => /^madness\b/i.test(x))) { w.tapped = false; G.log(s, `${w.name}: ${inst.name} has madness, so it untaps.`); }
      const d = /^whenever you discard one or more land cards, each opponent loses (\w+) life\.?$/i.exec(l);
      if (d && G.isLand(inst) && game) { addLife(game, isOpps(game, s) ? 'you' : 'opp', -(toNumber(d[1]) || 0)); G.log(s, `${w.name}: a land was discarded, so each opponent loses ${d[1]} life.`); }
      // Conspiracy Theorist: "Whenever you discard one or more nonland cards, you may exile one of them from your graveyard. If you do, you
      // may cast it this turn." (each nonland card discarded, the first time it's seen)
      if (!to && !G.isLand(inst) && /^whenever you discard one or more nonland cards, you may exile one of them from your graveyard\. if you do, you may cast it this turn\.?$/i.test(l)) {
        inst.playable = { turn: s.turn };
        G.log(s, `${w.name}: exiled the discarded ${inst.name}; it can be cast this turn.`);
        to = 'exile';
      }
      // Lazotep Chancellor: "Whenever you discard a card, you may pay {1}. If you do, amass Zombies 2." Hashaton: "Whenever you discard a creature card, you
      // may pay {2}{U}. If you do, create a tapped token that's a copy of that card, except it's a 4/4 black Zombie." (paid when it can be)
      const lz = game && DISCARD_PAY.exec(l);
      if (lz && (!lz[1] || cardFits(inst, lz[1]))) {
        const eff = /^create a tapped token that's a copy of that card, except it's a 4\/4 black zombie$/i.test(lz[3]) ? 'create a tapped 4/4 black zombie token copy of the discarded card' : lz[3];
        const yours = !isOpps(game, s);
        fireOn(game, s, w, `${inst.name} was discarded`, `you may pay ${lz[2]} to do "${eff}"`, yours ? { other: game.bot ? game.bot.s : null, defOf, zombieOf: inst, hitOpps: k => { game.oppLife -= k; } } : null, defOf);
      }
      // Archfiend of Ifnir: "Whenever you cycle or discard another card, put a -1/-1 counter on each creature your opponents control."
      // (cycling discards it too, so it's seen here once)
      const a = /^whenever you cycle or discard (?:another|a) card, (?:you may )?(.+)$/i.exec(l);
      if (a && game && w !== inst) fireOn(game, s, w, `${inst.name} was discarded`, a[1], isOpps(game, s) ? null : { other: game.bot ? game.bot.s : null, defOf, hitOpps: k => { game.oppLife -= k; } }, defOf);
    }
  }
  return to;
}
// Table s surveiled (applyScry; away: the cards put into the graveyard): "Whenever you surveil (for the first time each turn), …" (Mirko, Copy
// Catchers, Whispering Snitch, Disinformation Campaign), Eye of Duskmantle's cards (surveiledTurn), Unshakable Tail.
function surveiled(s, away) {
  const game = lastTables.find(t => t && t.bot);
  const defOf = lastDefOf || (() => null);
  const first = s.surveilTurn !== s.turn;
  s.surveilTurn = s.turn;
  away.forEach(iid => { if (s.cards[iid]) s.cards[iid].surveiledTurn = s.turn; });
  if (!game) return;
  const o = s === game ? game.bot && game.bot.s : game;
  const yours = s === game ? { other: o, defOf, hitOpps: k => { game.oppLife -= k; } } : null;
  for (const w of permanents(s)) {
    for (const l of oracleLines(w, defOf)) {
      const sw = NEAR.SURVEIL_WATCH.exec(l);
      if (sw && (!sw[1] || first)) fireOn(game, s, w, 'surveiled', sw[2], yours, defOf);
    }
  }
  if (away.some(iid => s.cards[iid] && G.isCreature(s.cards[iid]))) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.TAIL_WATCH.test(l))).forEach(w => fireOn(game, s, w, 'creature cards were surveiled away', 'investigate', yours, defOf));
}
// Table g flips a coin: true when it wins. Its "Whenever you win a coin flip, …" (Setzer's token, Karplusan Minotaur's ping, Chance Encounter's luck
// counter) and "Whenever you lose a coin flip, …" (the Minotaur pings you).
function coinFlip(g, ctx) {
  const defOf = defOfCtx(ctx || {});
  const thumb = permanents(g).some(w => oracleLines(w, defOf).some(l => NEAR.KRARKS_THUMB.test(l))); // Krark's Thumb: two flips, the better kept
  const figaro = g.figaroTurn !== g.turn && permanents(g).some(w => oracleLines(w, defOf).some(l => NEAR.FIGARO_COIN.test(l))); // Edgar, King of Figaro: the first flip each turn wins
  if (figaro) g.figaroTurn = g.turn;
  const won = figaro || !G.randomInt(2) || (thumb && !G.randomInt(2));
  const game = gameOf(g, ctx || {}) || lastTables.find(t => t && t.bot);
  G.log(g, `${nameOfSrc(ctx || {})}: ${won ? 'won' : 'lost'} the flip.`);
  for (const w of permanents(g)) {
    for (const l of oracleLines(w, defOf)) {
      let m;
      if (won && (m = NEAR.COIN_WIN.exec(l))) runEffect(g, m[1], { ...(ctx || {}), self: w });
      if (won && (m = NEAR.COIN_WIN_HIT.exec(l)) && game) addLife(game, g === game ? 'opp' : 'you', -Number(m[1]));
      if (won && (m = NEAR.COIN_LUCK.exec(l))) G.counter(g, w.iid, m[1].toLowerCase(), 1, { effect: true });
      if (!won && (m = NEAR.COIN_LOSE_HIT.exec(l)) && game) addLife(game, g === game ? 'you' : 'opp', -Number(m[1]));
    }
  }
  // Zndrsplt, Okaun (either table's): "Whenever a player wins a coin flip, …"
  if (won) [game, game && game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).forEach(w => { const aw = oracleLines(w, defOf).map(l => NEAR.COIN_ANY_WIN.exec(l)).find(Boolean); if (aw) runEffect(t, aw[1], { self: w, defOf, other: t === game ? game.bot && game.bot.s : game }); }));
  return won;
}
// Oath of Teferi: your planeswalkers' loyalty abilities twice each turn (app.js's activateLoyalty)
const loyaltyTwice = (s, defOf) => permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.OATH_TEFERI.test(l)));
// You cycled a card (app.js): Valiant Rescuer, Savai Thundermane, Astral Drift, Lightning Rift (either table's), and the count Spellpyre
// Phoenix and Gavi read.
function cycled(game, inst, defOf, ctx) {
  const s = game;
  [game, game.bot && game.bot.s].filter(t => t && t.zones).forEach(t => creatures(t).forEach(c => { const cw = oracleLines(c, defOf).map(l => NEAR.CYCLE_WATCH.exec(l)).find(Boolean); if (!cw) return; if (/^return/i.test(cw[1])) G.move(t, c.iid, c.commander ? 'command' : 'hand'); else c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'flying', 'shroud'])] }; })); // Warped Researcher, Fleeting Aven
  if (s.cycleTurn !== s.turn) { s.cycleTurn = s.turn; s.cycleCount = 0; }
  s.cycleCount++;
  const o = game.bot && game.bot.s;
  const yours = { other: o, defOf, ...(ctx || {}) };
  const astral = l => NEAR.ASTRAL_DRIFT.test(l);
  if (oracleLines(inst, defOf).some(astral)) runFor(game, s, inst, "exile target creature. return that card to the battlefield under its owner's control at the beginning of the next end step", `${inst.name} was cycled`, yours, defOf);
  for (const w of permanents(s)) {
    for (const l of oracleLines(w, defOf)) {
      const cf = NEAR.CYCLE_FIRST.exec(l);
      if (cf && s.cycleCount === 1) runFor(game, s, w, cf[1], `${inst.name} was cycled`, yours, defOf);
      const sv = NEAR.SAVAI.exec(l);
      if (sv) fireOn(game, s, w, `${inst.name} was cycled`, `you may pay ${sv[1]} to do "this creature deals ${sv[2]} damage to target creature. you gain ${sv[3]} life"`, yours, defOf);
      if (astral(l)) runFor(game, s, w, "exile target creature. return that card to the battlefield under its owner's control at the beginning of the next end step", `${inst.name} was cycled`, yours, defOf);
      if (NEAR.ESCAPE_PROTOCOL.test(l)) fireOn(game, s, w, `${inst.name} was cycled`, 'you may pay {1} to do "blink your best creature"', yours, defOf); // Escape Protocol
    }
  }
  [s, o].filter(Boolean).forEach(t => permanents(t).forEach(w => { const lr = oracleLines(w, defOf).map(l => NEAR.LIGHTNING_RIFT.exec(l)).find(Boolean); if (lr) fireOn(game, t, w, `${inst.name} was cycled`, `you may pay ${lr[1]} to do "this enchantment deals ${lr[2]} damage to any target"`, t === game ? yours : null, defOf); }));
}
// Impending (Overlord of the Mistmoors): "At the beginning of your end step, remove a time counter
// from it." With none left it's a creature (inst.impending goes).
function endImpending(s) {
  for (const c of s.zones.battlefield.map(iid => s.cards[iid]).filter(c => c && c.impending)) {
    G.counter(s, c.iid, 'time', -1);
    if (!(c.counters.time > 0)) { delete c.impending; G.log(s, `${c.name}: the last time counter is gone, so it's a creature now.`); } else G.log(s, `${c.name}: ${c.counters.time} time counter${c.counters.time === 1 ? '' : 's'} left.`);
  }
}
// Suspend (Search for Tomorrow): at the beginning of your upkeep, a time counter comes off each
// suspended card in exile; when the last one does, it's cast without paying its mana cost.
function upkeepSuspend(game, s, defOf) {
  s.speedLife = { turn: s.turn, life: lifeOf(game, s === game ? 'opp' : 'you') }; // speed (refreshGrants)
  // Drumbellower: "Untap all creatures you control during each other player's untap step." (the other table, as this turn begins)
  const o = s === game ? game.bot && game.bot.s : game;
  if (o) permanents(o).filter(c => c.tapped && !c.frozenBy && oracleLines(c, defOf).some(l => NEAR.ENDBRINGER.test(l))).forEach(c => { c.tapped = false; c.tappedFor = null; }); // Endbringer
  const seedborn = o && permanents(o).some(w => oracleLines(w, defOf).some(l => /^untap all permanents you control during each other player's untap step\.?$/i.test(l))); // Seedborn Muse
  if (o && (seedborn || permanents(o).some(w => oracleLines(w, defOf).some(l => /^untap (?:all|each) creatures? you control during each other player's untap step\.?$/i.test(l))))) { // (Prop Room: "each creature")
    const list = (seedborn ? permanents(o) : creatures(o)).filter(c => c.tapped && !c.frozenBy);
    list.forEach(c => { c.tapped = false; c.tappedFor = null; });
    if (list.length) G.log(o, `Untapped ${list.length} ${seedborn ? 'permanent' : 'creature'}${list.length === 1 ? '' : 's'} (${seedborn ? 'Seedborn Muse' : 'Drumbellower'}).`);
  }
  // Murkfiend Liege ("green and/or blue creatures"), Unwinding Clock ("artifacts"): only those.
  for (const w of o ? permanents(o) : []) {
    const k = oracleLines(w, defOf).map(l => B29.UNTAP_OTHERS.exec(l)).find(Boolean);
    if (!k) continue;
    const fits = c => (/^artifacts$/i.test(k[1]) ? isA(c, 'artifact') : G.isCreature(c) && colorsOfInst(c, defOf).some(x => x === 'G' || x === 'U'));
    const list = permanents(o).filter(c => c.tapped && !c.frozenBy && fits(c));
    list.forEach(c => { c.tapped = false; c.tappedFor = null; });
    if (list.length) G.log(o, `${w.name}: untapped ${list.length} permanent${list.length === 1 ? '' : 's'}.`);
  }
  // Rebound (Terramorph): cast it again from exile for free. Power Pack's card (castNextUpkeep): the same, then exiled.
  for (const c of s.zones.exile.map(iid => s.cards[iid]).filter(c => c && (c.rebounding || c.castNextUpkeep))) {
    if (c.castNextUpkeep && c.exileAfterCast) c.castAftermath = true; // exiled after it resolves (spellResolve)
    delete c.rebounding;
    delete c.castNextUpkeep;
    delete c.exileAfterCast;
    c.freeCast = true;
    G.log(s, `${c.name} (rebound): cast again from exile for free.`);
    G.move(s, c.iid, 'battlefield', { cast: true });
    // Yours resolves through the cast hooks (app.js), as when you cast it; Opp's here (as suspend's below).
    if (isOpps(game, s) && c.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(c.typeLine))) {
      runFor(game, s, c, spellText(c, defOf), 'resolved', null, defOf);
      if (c.zone === 'battlefield') G.move(s, c.iid, 'graveyard');
    }
  }
  for (const c of s.zones.exile.map(iid => s.cards[iid]).filter(c => c && c.suspended)) {
    G.counter(s, c.iid, 'time', -1);
    timeRemoved(game, s, c, defOf, null); // Dinosaurs on a Spaceship
    if (c.counters.time > 0) { G.log(s, `${c.name} (suspended): ${c.counters.time} time counter${c.counters.time === 1 ? '' : 's'} left.`); continue; }
    delete c.suspended;
    c.freeCast = true;
    G.log(s, `${c.name}: the last time counter came off, so it's cast for free.`);
    G.move(s, c.iid, 'battlefield', { cast: true });
    if (isOpps(game, s) && c.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(c.typeLine))) {
      runFor(game, s, c, spellText(c, defOf), 'resolved', null, defOf);
      if (c.zone === 'battlefield') G.move(s, c.iid, 'graveyard');
    }
  }
  // Vanishing 3 (Lost Auramancers): a time counter comes off each upkeep; when the last one does, it's sacrificed.
  for (const c of permanents(s).filter(c => !c.faceDown && ((c.counters || {}).time || 0) > 0 && oracleLines(c, defOf).some(l => /^vanishing(?: \d+)?$/i.test(l)))) {
    G.counter(s, c.iid, 'time', -1);
    timeRemoved(game, s, c, defOf, null); // Regenerations Restored
    if (!c.counters.time && c.zone !== 'battlefield') continue;
    if (c.counters.time > 0) { G.log(s, `${c.name} (vanishing): ${c.counters.time} time counter${c.counters.time === 1 ? '' : 's'} left.`); continue; }
    G.log(s, `${c.name}: the last time counter came off, so it's sacrificed.`);
    G.move(s, c.iid, c.commander ? 'command' : 'graveyard');
    sacrificed(game, s, c, defOf);
  }
}
// Primeval Spawn: "If this creature would enter and it wasn't cast or no mana was spent to cast it,
// exile it instead." True when inst (just entered on table s) must go to exile.
const exiledOnEntry = (inst, defOf) => (!inst.faceDown && (!inst.wasCast || inst.freeCast)
  && oracleLines(inst, defOf).some(l => /^if this creature would enter and it wasn't cast or no mana was spent to cast it, exile it instead\.?$/i.test(l)))
  // Containment Priest (anyone's): a nontoken creature that wasn't cast
  || (!inst.token && !inst.wasCast && !inst.faceDown && G.isCreature(inst) && lastTables.some(t => t && t.zones && permanents(t).some(c => c !== inst && oracleLines(c, defOf).some(l => NEAR.CONTAINMENT.test(l)))));
// Control of a card taken "for as long as" something stays (Opportunistic Dragon) goes back: it moves
// to its owner's battlefield, as it is.
// Abilities used from the graveyard: "{3}, Exile this card from your graveyard: You become the monarch. Activate only if
// you control your commander." (T'Chaka). [{ cost, effect, onlyIf }]
// Eternalize {2}{G}{G} (Fanatic of Rhonas): exile it from your graveyard for a 4/4 black Zombie token copy (as a sorcery).
function graveAbilities(inst, defOf) {
  const own = G.isCreature(inst) && lastTables.find(t => t && t.zones && t.cards[inst.iid] === inst);
  const claws = own && permanents(own).some(c => oracleLines(c, defOf).some(l => NEAR.DEATHCLAWS.test(l))) && (defOf(inst.id) || {}).manaCost; // Young Deathclaws: scavenge for its mana cost
  const lines = oracleLines(inst, defOf).concat(claws ? [`${claws}, Exile this card from your graveyard: Put +1/+1 counters equal to this card's power on target creature. Activate only as a sorcery.`] : []);
  return lines.map(l => /^((?:\{[^}]+\})+), exile this card from your graveyard: (.+?)(?:\.\s*activate only if (.+?))?\.?$/i.exec(l))
    .filter(Boolean).map(m => ({ cost: m[1], effect: m[2], onlyIf: m[3] || null }))
    // Multani, Yavimaya's Avatar: "{1}{G}, Return two lands you control to their owner's hand: Return this card from your graveyard to your hand."
    .concat(lines.map(l => /^((?:\{[^}]+\})+), return (\w+) lands you control to their owner's hand: (return this card from your graveyard to your hand)\.?$/i.exec(l)).filter(Boolean)
      .map(m => ({ cost: m[1], effect: m[3], onlyIf: null, bounceLands: toNumber(m[2]), keep: true })))
    .concat(lines.map(l => /^eternalize ((?:\{[^}]+\})+)$/i.exec(l)).filter(Boolean).map(m => ({ cost: m[1], effect: 'create a 4/4 black zombie token copy of this card', onlyIf: null })))
    .concat(lines.map(l => /^embalm ((?:\{[^}]+\})+)$/i.exec(l)).filter(Boolean).map(m => ({ cost: m[1], effect: 'create a white zombie token copy of this card', onlyIf: null }))) // Vizier of Many Faces
    // Razorlash Transmogrant: "{4}{B}{B}: Return this card from your graveyard to the battlefield with a +1/+1 counter on it. This ability costs {4}
    // less to activate if an opponent controls four or more nonbasic lands." (graveCost)
    .concat(lines.map(l => /^((?:\{[^}]+\})+): (put this card from your graveyard on top of your library)\.?$/i.exec(l)).filter(Boolean).map(m => ({ cost: m[1], effect: m[2], onlyIf: null, keep: true }))) // Champion of Stray Souls
    .concat(lines.map(l => NEAR.SHREDDER_RETURN.exec(l)).filter(Boolean).map(m => ({ cost: m[1], effect: 'soul shredder comes back', onlyIf: null, keep: true, sacCreatures: 2, sorcery: true }))) // Soul Shredder
    .concat(lines.map(l => GRAVE_RETURN.exec(l)).filter(Boolean)
      .map(m => ({ cost: m[1], effect: m[2], onlyIf: null, keep: true, ...(m[3] ? { cheaper: { n: Number(m[3]), oppNonbasics: toNumber(m[4]) } } : {}) })));
}
const GRAVE_RETURN = /^((?:\{[^}]+\})+): (return this card from your graveyard to the battlefield(?: tapped)?(?: with an? [\w+/-]+ counter on it)?(?: attached to target creature)?)\.(?:\s*activate only as a sorcery\.?)?(?: this ability costs \{(\d+)\} less to activate if an opponent controls (\w+) or more nonbasic lands\.?)?$/i;
// What a graveyard ability costs now: Razorlash's {4} less while the other table (other) has enough nonbasic lands.
function graveCost(ab, other) {
  const ch = ab.cheaper;
  const nonbasics = other && other.zones ? permanents(other).filter(c => G.isLand(c) && !/\bbasic\b/i.test(c.typeLine || '')).length : 0;
  if (!ch || nonbasics < ch.oppNonbasics) return ab.cost;
  let off = ch.n;
  return ab.cost.replace(/\{(\d+)\}/, (all, k) => { const left = Math.max(0, Number(k) - off); off = 0; return left ? `{${left}}` : ''; });
}
// Uses one on table s: pays (already checked), exiles the card, does the effect.
function useGraveAbility(game, s, inst, ab, defOf, ctx) {
  if (!inst || inst.zone !== 'graveyard') return false;
  if (ab.bounceLands) { // Multani: two lands back to your hand (tapped ones first)
    const lands = permanents(s).filter(G.isLand).sort((a, b) => !!b.tapped - !!a.tapped).slice(0, ab.bounceLands);
    if (lands.length < ab.bounceLands) return false;
    lands.forEach(c => G.move(s, c.iid, 'hand'));
  }
  if (ab.sacCreatures) { // Soul Shredder: your weakest creatures
    const list = creatures(s).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, ab.sacCreatures);
    if (list.length < ab.sacCreatures) return false;
    list.forEach(c => { G.move(s, c.iid, c.commander ? 'command' : 'graveyard'); sacrificed(game, s, c, defOf); });
  }
  if (!ab.keep) G.move(s, inst.iid, 'exile');
  s.graveAbilityTurn = s.turn; // Laboratory Drudge: "… or activated an ability of a card in a graveyard this turn"
  runFor(game, s, inst, ab.effect, `from the graveyard (${ab.cost})`, isOpps(game, s) ? null : ctx, defOf);
  return true;
}
// Coveted Jewel on the defending table defT: "Whenever one or more creatures an opponent controls attack you and aren't
// blocked, that player draws three cards and gains control of this artifact. Untap it." (attT: the attacker's table)
function jewelSteal(game, defT, attT, defOf) {
  if (!defT || !attT) return;
  for (const w of permanents(defT)) {
    const m = oracleLines(w, defOf).map(l => /^whenever one or more creatures an opponent controls attack you and aren't blocked, that player draws (\w+) cards? and gains control of this artifact\. untap it\.?$/i.exec(l)).find(Boolean);
    if (!m) continue;
    G.drawCards(attT, toNumber(m[1]) || 0, isOpps(game, attT));
    const name = w.name;
    const got = takeCard(defT, w.iid, attT, 'exile', { quiet: true, defOf });
    attT.zones.exile.splice(attT.zones.exile.indexOf(got.iid), 1);
    got.zone = 'battlefield';
    got.tapped = false;
    got.tappedFor = null;
    attT.zones.battlefield.push(got.iid);
    G.place(attT, got);
    G.log(attT, `${name}: unblocked attackers took it (untapped) and drew ${m[1]}.`);
  }
}
function giveBack(game, s, c, defOf) {
  const home = c.owner === 'opp' ? game.bot && game.bot.s : c.owner === 'you' ? game : null;
  if (!home || home === s) return;
  const name = c.name;
  const back = takeCard(s, c.iid, home, 'exile', { quiet: true, defOf });
  home.zones.exile.splice(home.zones.exile.indexOf(back.iid), 1);
  back.zone = 'battlefield';
  delete back.heldBy;
  if (back.boosts) { delete back.boosts.held; if (!Object.keys(back.boosts).length) delete back.boosts; }
  home.zones.battlefield.push(back.iid);
  G.place(home, back);
  G.log(s, `${name} went back to its owner.`);
}
// A card you control but someone else owns left the battlefield (G.hooks.sendHome): it goes to
// the same zone on its owner's table. game: your table (with game.bot).
function sendHome(game, s, inst, to, defOf) {
  const home = inst.owner === 'opp' ? game.bot && game.bot.s : inst.owner === 'you' ? game : null;
  if (!home || home === s || !s.cards[inst.iid]) return;
  const back = takeCard(s, inst.iid, home, 'exile', { quiet: true, defOf });
  if (to === 'exile') return;
  home.zones.exile.splice(home.zones.exile.indexOf(back.iid), 1); // where it was going, without new triggers
  back.zone = to;
  if (to === 'library') home.zones.library.unshift(back.iid);
  else home.zones[to].push(back.iid);
}

// ---------- targets ----------

// A targeted part of an effect: { action, what, n, pow, tou, kw, kind }, or null.
//   destroy / exile target …, return target … to its owner's hand (bounce), … deals N damage to
//   any target / target …, tap / untap target …, target … gets +X/+Y (and gains …) until end of
//   turn (pump), put N … counters on target … (counter). what must be something targetFilter reads.
//   Also: target player draws N cards and loses N life (player), attach it to target … (attach).
//   "up to two target creatures" asks count times; "another target …" can't be the card itself.
// Sentences after it about the same creature (effectParts keeps them together) add to it:
//   "It gains lifelink until end of turn." (kw), "That creature can't be regenerated." (noRegen),
//   "If that creature would die this turn, exile it instead." (exileInstead), "If that creature is
//   an Assassin, it gains deathtouch until end of turn." (ifType), "Put X +1/+1 counters on a
//   commander creature you control, where X is the power of the creature exiled this way." (powerTo).
const FIEND_RETURN = /^when (?:this creature|.+?) leaves the battlefield, return the exiled card to the battlefield under its owner's control\.?$/i;
function targetEffect(part) {
  const [first, ...more] = String(part).trim().replace(/\.$/, '').split(/\.\s+/);
  let p = first;
  let m;
  // "Until end of turn, target creature gets …" reads as "target creature gets … until end of turn".
  if ((m = /^until end of turn, (.+)$/i.exec(p))) p = `${m[1]} until end of turn`;
  // The Pride of Hull Clade: "gets +1/+0, gains "…," and can attack as though …"
  p = p.replace(/ gets ([+-]\d+\/[+-]\d+), gains ("[^"]*"),? and can attack/i, ' gets $1 and gains $2 and can attack');
  // Fell the Mighty: "Destroy all creatures with power greater than target creature's power."
  if ((m = /^destroy all creatures with power greater than target (.+?)'s power$/i.exec(p))) return targetFilter(m[1]) ? { action: 'fell', what: m[1] } : null;
  let out = null;
  const T = '(?:up to (one|two|three|\\d+) )?(another |other )?target';
  const take = (o, n, another) => Object.assign(o, n && toNumber(n) > 1 ? { count: toNumber(n) } : {}, another ? { another: true } : {});
  // Druid of Purification: in a game of two, it's you destroying one of theirs.
  p = p.replace(/^starting with you, each player may choose an artifact or enchantment you don't control\. destroy each permanent chosen this way$/i, 'destroy up to one target artifact or enchantment you don\'t control');
  // Dismantling Wave: "For each opponent, destroy up to one target artifact or enchantment that player controls." (one opponent here)
  // King Solomon's Frogs: "… that player controls with mana value 3 or greater".
  p = p.replace(/^for each opponent, (destroy|exile) up to one target (.+?) that player controls( with mana value \d+ or (?:greater|less))?$/i, '$1 up to one target $2 an opponent controls$3');
  // Colossal Whale, Shire Shirriff: "exile target creature defending player controls until this creature leaves the battlefield"
  if ((m = new RegExp(`^exile ${T} (.+?) until (?:this \\w+|.+?) leaves the battlefield$`, 'i').exec(p))) out = take({ action: 'exile', what: m[3], untilSrc: true }, m[1], m[2]);
  else if ((m = new RegExp(`^(destroy|exile) ${T} (.+)$`, 'i').exec(p))) out = take({ action: m[1].toLowerCase(), what: m[4] }, m[2], m[3]);
  // Echoing Truth: "Return target nonland permanent and all other permanents with the same name as that permanent to their owners' hands."
  else if ((m = /^return (?:up to one )?(another )?target (.+?) and all other permanents with the same name as that permanent to their owners' hands$/i.exec(p))) out = take({ action: 'bounce', what: m[2], sameName: true }, null, m[1]);
  else if ((m = /^return (?:up to one )?(another |other )?target (.+?) to (?:its|their) owner's hand$/i.exec(p))) out = take({ action: 'bounce', what: m[2] }, null, m[1]);
  // Aether Gale: "Return six target nonland permanents to their owners' hands."
  else if ((m = /^return (?:up to )?(two|three|four|five|six|seven|\d+) target (.+?) to their owners' hands$/i.exec(p)) && toNumber(m[1])) out = { action: 'bounce', what: singular(m[2]), count: toNumber(m[1]) };
  // Prismari Charm: "deals 1 damage to each of one or two targets"; Volcanic Salvo: "deals 6 damage to each of up to two target creatures and/or planeswalkers".
  else if ((m = /^.+? deals (\d+) damage to each of (?:one or two|up to (one|two|three)) (targets|target (.+))$/i.exec(p))) out = { action: 'damage', n: Number(m[1]), what: m[4] ? singular(m[4].replace(/s and\/or /i, ' or ')) : 'any target', count: toNumber(m[2] || 'two') };
  else if ((m = /^.+? deals (\d+) damage to (any target|(?:up to one )?(another )?target (.+))$/i.exec(p))) out = take({ action: 'damage', n: Number(m[1]), what: m[4] || 'any target' }, null, m[3]);
  // Warstorm Surge: "it deals damage equal to its power to any target" (the creature that entered).
  else if ((m = /^(?:it|this creature) deals damage equal to its power to (any target|target (.+))$/i.exec(p))) out = { action: 'damage', n: 0, fromPower: true, what: m[2] || 'any target' };
  // Éomer, King of Rohan: "Éomer deals damage equal to its power to any target" (the card by its name)
  else if ((m = /^((?:(?!\b(?:target|each|all)\b)[^,])+?) deals damage equal to its power to (any target|target (.+))$/i.exec(p))) out = { action: 'damage', n: 0, fromPower: true, what: m[3] || 'any target' };
  // Lost to Legend: "Put target nonland historic permanent into its owner's library fourth from the top."
  else if ((m = /^put target (.+?) into its owner's library (second|third|fourth|fifth|sixth|seventh) from the top$/i.exec(p))) out = { action: 'tuck', what: m[1], depth: ['second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'].indexOf(m[2].toLowerCase()) + 1 };
  // Proteus Staff: "Put target creature on the bottom of its owner's library"; Underdark Rift: "… just
  // beneath the top 3 cards of that library"; Plan for All Outcomes: "the owner of up to one other
  // target nonland permanent puts it on their choice of the top or bottom of their library" (the top: they'd keep it).
  else if ((m = /^put target (.+?) on the bottom of its owner's library$/i.exec(p))) out = { action: 'tuck', what: m[1], depth: 'bottom' };
  else if ((m = /^put target (.+?) into its owner's library just beneath the top (\d+) cards of that library$/i.exec(p))) out = { action: 'tuck', what: m[1], depth: Number(m[2]) };
  else if ((m = /^the owner of (?:up to one )?(other |another )?target (.+?) puts it on their choice of the top or bottom of their library$/i.exec(p))) out = take({ action: 'tuck', what: m[2], depth: 0 }, null, m[1]);
  else if ((m = /^target (.+?) phases out$/i.exec(p))) out = { action: 'phase', what: m[1] }; // Unite the Coalition
  // Unleash Fury: "Double the power of target creature until end of turn." (applyTarget: +X/+0, X its power)
  else if ((m = /^double the power of (another )?target (.+?) until end of turn$/i.exec(p))) out = take({ action: 'pump', what: m[2], pow: 0, tou: 0, kw: [], doublePow: true }, null, m[1]);
  // Invisible Woman: "target creature gets +1/+0 until end of turn for each creature you control and can't be blocked this turn" (the count filled in)
  else if ((m = /^target (.+?) gets ([+-]\d+)\/([+-]\d+) until end of turn and can't be blocked this turn$/i.exec(p))) out = { action: 'pump', what: m[1], pow: Number(m[2]), tou: Number(m[3]), kw: ['unblockable'] };
  // Assault Formation: "Target creature with defender can attack this turn as though it didn't have defender."
  else if ((m = /^target (.+?) can attack this turn as though it didn't have defender$/i.exec(p))) out = { action: 'pump', what: m[1], pow: 0, tou: 0, kw: [DEFENDER_ATTACKS] };
  // Rogue's Passage, Whirler Rogue: "Target creature can't be blocked this turn."
  else if ((m = /^(another )?target (.+?) can't be blocked this turn$/i.exec(p))) out = take({ action: 'pump', what: m[2], pow: 0, tou: 0, kw: ['unblockable'] }, null, m[1]);
  // Speed, Young Avenger: "target creature with haste can't be blocked this turn except by creatures with haste".
  else if ((m = /^(another )?target (.+?) can't be blocked this turn except by creatures with (\w+)$/i.exec(p))) out = take({ action: 'pump', what: m[2], pow: 0, tou: 0, kw: [`evade lacking ${m[3].toLowerCase()}`] }, null, m[1]);
  // Rishkar: "put a +1/+1 counter on each of up to two target creatures"
  else if ((m = new RegExp(`^put ${COUNT} ([\\w+/-]+) counters? on each of up to (one|two|three|four|five|\\d+) (?:other )?target (.+)$`, 'i').exec(p))) out = { action: 'counter', n: toNumber(m[1]), kind: m[2].toLowerCase(), what: singular(m[4]), kw: [], count: toNumber(m[3]) }; // (Run the Play: X filled in)
  // Quandrix Charm: "Target creature has base power and toughness 5/5 until end of turn."
  else if ((m = /^target (.+?) has base power and toughness (\d+)\/(\d+) until end of turn$/i.exec(p))) out = { action: 'basePT', what: m[1], pt: `${m[2]}/${m[3]}` };
  // Thickest in the Thicket: "put X +1/+1 counters on target creature, where X is that creature's power"
  else if ((m = /^put x ([\w+/-]+) counters on target (.+?), where x is that creature's power$/i.exec(p))) out = { action: 'counter', n: 0, byPower: true, kind: m[1].toLowerCase(), what: m[2], kw: [] };
  // Grasp of Fate: "for each opponent, exile up to one target nonland permanent that player controls until this enchantment leaves the battlefield"
  else if ((m = /^for each opponent, exile up to one target (.+?) that player controls until (.+?) leaves the battlefield$/i.exec(p))) out = { action: 'exile', what: `${m[1]} an opponent controls`, untilSrc: true };
  // Chaos Warp: "The owner of target permanent shuffles it into their library, then reveals the top card of their library. If it's a permanent card, they put it onto the battlefield."
  else if ((m = /^the owner of target (.+?) shuffles it into their library$/i.exec(p))) out = { action: 'tuck', what: m[1], depth: 'shuffle' };
  // Monstrous Onslaught: "deals X damage divided as you choose among any number of target creatures" (1 at a time).
  else if ((m = /^.+? deals (\d+) damage divided as you choose among any number of target (creatures?|creatures and\/or planeswalkers)( your opponents control)?$/i.exec(p))) out = { action: 'damage', n: 1, what: singular(m[2].split(' ')[0]) + (m[3] ? ' an opponent controls' : ''), count: Number(m[1]) }; // Dragonlord Atarka: "… your opponents control"
  // Jared Carthalion: "Choose up to two target creatures. For each of them, put a number of +1/+1 counters on it equal to the number of colors it is."
  else if ((m = /^choose up to (one|two|three) target (.+?)s?$/i.exec(p)) && /^for each of them, put a number of ([\w+/-]+) counters on it equal to the number of colors it is$/i.test(more[0] || '')) {
    out = { action: 'counter', n: 0, byColors: true, kind: /^for each of them, put a number of ([\w+/-]+) counters/i.exec(more[0])[1].toLowerCase(), what: m[2], kw: [], count: toNumber(m[1]) };
    more.shift();
  }
  // Bogardan Hellkite: "it deals 5 damage divided as you choose among any number of targets" (1 at a time, picked 5 times).
  else if ((m = /^.+? deals (\d+) damage divided as you choose among (?:any number of|one, two, or three|one or two|up to \w+) targets$/i.exec(p)))out = { action: 'damage', n: 1, what: 'any target', count: Number(m[1]) };
  else if ((m = /^goad target (.+)$/i.exec(p))) out = { action: 'goad', what: m[1] }; // Vengeful Ancestor
  // Opportunistic Dragon: "choose target Human or artifact an opponent controls. For as long as this creature remains …"
  else if ((m = /^choose target (.+)$/i.exec(p)) && more.length) out = { action: 'steal', what: m[1] };
  // Venser: "Create two tokens that are copies of target permanent an opponent controls. They gain haste. At the beginning of the next end step, sacrifice them."
  // Rionya: "create X tokens that are copies of another target creature you control" (X filled in)
  else if ((m = new RegExp(`^create ${COUNT} tokens? that (?:are|is a) cop(?:ies|y) of (another )?target (.+)$`, 'i').exec(p))) out = { action: 'copy', n: toNumber(m[1]), what: m[3], ...(m[2] ? { another: true } : {}) };
  // Spreading Insurrection: "Gain control of target creature you don't control until end of turn." (back at the end step: runAtEnd)
  else if ((m = /^gain control of target (.+?) until end of turn$/i.exec(p))) out = { action: 'threaten', what: m[1] };
  // Witch's Mark: "Create a Wicked Role token attached to up to one target creature you control."
  else if ((m = /^create an? (.+?) role token attached to (?:up to one )?(another )?target (.+)$/i.exec(p)) && ROLES[m[1].toLowerCase()]) out = take({ action: 'role', kind: m[1].toLowerCase(), what: m[3] }, null, m[2]);
  // Quantum Misalignment: "Create a token that's a copy of target creature you control, except it isn't legendary."
  // Will of the Temur (settleTdc): "… a copy of target permanent as a 4/4 Dragon creature with flying"
  else if ((m = /^create a token that's a copy of target (.+?) as an? (\d+)\/(\d+) (\w+) creature with (\w+)$/i.exec(p))) out = { action: 'copy', n: 1, what: m[1], becomes: { pt: `${m[2]}/${m[3]}`, types: [m[4].toLowerCase()], kw: [m[5].toLowerCase()], forever: true } };
  else if ((m = /^create a token that's a copy of (another )?target (.+?)(, except it isn't legendary)?$/i.exec(p))) out = { action: 'copy', n: 1, what: m[2], ...(m[1] ? { another: true } : {}), ...(m[3] ? { nonLegendary: true } : {}) };
  // Silver Surfer: "until the end of your next turn, target creature attacks that player each combat if able" (your own: it goes in)
  else if ((m = /^until the end of your next turn, target (.+?) attacks that player each combat if able$/i.exec(p))) out = { action: 'mustAttack', what: `${m[1]} you control` };
  // Glissa Sunslayer: "Remove up to three counters from target permanent." (the bad ones from yours, the good ones from theirs)
  else if ((m = new RegExp(`^remove (?:up to )?${COUNT} counters? from target (.+)$`, 'i').exec(p)) && toNumber(m[1])) out = { action: 'removeCounters', n: toNumber(m[1]), what: m[2] };
  // Vraska, Betrayal's Sting −2: 'Target creature becomes a Treasure artifact with "{T}, Sacrifice this artifact: Add one mana of any color"
  // and loses all other card types and abilities.'
  else if ((m = /^target (.+?) becomes a treasure artifact with "(.+?)" and loses all other card types and abilities$/i.exec(p))) out = { action: 'treasure', what: m[1], text: m[2] };
  // Tanazir Quandrix: "double the number of +1/+1 counters on target creature you control"
  else if ((m = /^double the number of ([\w+/-]+) counters on target (.+)$/i.exec(p))) out = { action: 'doubleCounters', what: m[2], kind: m[1].toLowerCase() };
  // Curse of the Swine: "Exile X target creatures." (X filled in); "For each creature exiled this way, its controller creates a 2/2 green Boar creature token."
  else if ((m = /^(destroy|exile) (\d+|two|three|four|five) target (.+?)$/i.exec(p)) && toNumber(m[2])) out = { action: m[1].toLowerCase(), what: singular(m[3]), count: toNumber(m[2]) };
  // Grove's Bounty: "Distribute X +1/+1 counters among any number of target creatures you control." (X filled in, one at a time)
  else if ((m = new RegExp(`^distribute ${COUNT} ([\\w+/-]+) counters among any number of target (.+)$`, 'i').exec(p)) && toNumber(m[1])) out = { action: 'counter', n: 1, kind: m[2].toLowerCase(), what: singular(m[3]), kw: [], count: toNumber(m[1]) };
  // Ferrafor, Young Yew: "Double the number of each kind of counter on target creature."
  else if ((m = /^double the number of each kind of counter on target (.+)$/i.exec(p))) out = { action: 'doubleCounters', what: m[1] };
  // Reconnaissance: "Remove target attacking creature you control from combat and untap it."
  else if ((m = /^remove target (attacking creature you control) from combat and untap it$/i.exec(p))) out = { action: 'uncombat', what: m[1] };
  else if ((m = /^(tap|untap) (?:up to (one|two|three) )?target (.+)$/i.exec(p))) out = take({ action: m[1].toLowerCase(), what: m[3] }, m[2]); // Authority: "Tap up to two target creatures …"
  else if ((m = /^(tap|untap) (two|three) target (.+)$/i.exec(p))) out = { action: m[1].toLowerCase(), what: singular(m[3]), count: toNumber(m[2]) }; // Magma Opus
  else if ((m = /^(another )?target (.+?) gets ([+-]\d+)\/([+-]\d+)(?: and gains (.+?))?( and can attack as though it didn['’]?t have defender)? until end of turn$/i.exec(p))) {
    // It can also gain a quoted ability ("Whenever this creature deals combat damage …") as lines.
    const lines = [...String(m[5] || '').matchAll(/"([^"]+)"/g)].map(q => q[1].replace(/[,.]$/, ''));
    out = take({ action: 'pump', what: m[2], pow: Number(m[3]), tou: Number(m[4]), kw: kwWords(String(m[5] || '').replace(/"[^"]*"/g, '')), lines, attack: !!m[6] }, null, m[1]);
  } else if ((m = /^(another )?target (.+?) gains (.+?) until end of turn$/i.exec(p)) && kwWords(m[3]).length) out = take({ action: 'pump', what: m[2], pow: 0, tou: 0, kw: kwWords(m[3]) }, null, m[1]);
  else if ((m = new RegExp(`^put ${COUNT} ([\\w+/-]+) counters? on (?:up to one )?(another )?target (.+)$`, 'i').exec(p))) out = take({ action: 'counter', n: toNumber(m[1]), kind: m[2].toLowerCase(), what: m[4], kw: [] }, null, m[3]);
  else if ((m = new RegExp(`^target (player|opponent) draws ${COUNT} cards?(?: and loses ${COUNT} life)?$`, 'i').exec(p))) out = { action: 'player', what: m[1], draw: toNumber(m[2]), lose: m[3] ? toNumber(m[3]) : 0 };
  // Abzan Charm: "Distribute two +1/+1 counters among one or two target creatures." (one at a time, picked twice)
  else if ((m = new RegExp(`^distribute ${COUNT} ([\\w+/-]+) counters among one or ${COUNT} target (.+)$`, 'i').exec(p))) out = { action: 'counter', n: 1, kind: m[2].toLowerCase(), what: singular(m[4]), kw: [], count: toNumber(m[1]) };
  else if ((m = /^attach (?:it|this equipment|this aura) to target (.+)$/i.exec(p))) out = { action: 'attach', what: m[1] };
  else if ((m = /^gain control of target (.+)$/i.exec(p))) out = { action: 'steal', what: m[1] }; // Piper of the Swarm
  else if ((m = /^regenerate target (.+)$/i.exec(p))) out = { action: 'regen', what: m[1] }; // Swarmyard
  if (!out || !targetFilter(out.what)) return null;
  for (const s of more) {
    if ((m = /^(?:it|that creature) gains (.+?) until end of turn$/i.exec(s)) && kwWords(m[1]).length) out.kw = [...new Set([...(out.kw || []), ...kwWords(m[1])])];
    else if (/^(?:it|that creature) can't be regenerated$/i.test(s)) out.noRegen = true;
    else if (/^if that creature would die this turn, exile it instead$/i.test(s)) out.exileInstead = true;
    else if ((m = /^if that creature is an? (.+?), it gains (.+?) until end of turn$/i.exec(s)) && kwWords(m[2]).length) out.ifType = { type: m[1], kw: kwWords(m[2]) };
    else if ((m = /^put x ([\w+/-]+) counters on a commander creature you control, where x is the power of the creature exiled this way$/i.exec(s))) out.powerTo = { kind: m[1].toLowerCase() };
    // Swords to Plowshares, Path to Exile: what the creature's controller gets.
    else if (/^its controller gains life equal to its power$/i.test(s)) out.lifeFor = true;
    else if ((m = new RegExp(`^its controller gains ${COUNT} life$`, 'i').exec(s)) && (out.action === 'destroy' || out.action === 'exile')) out.lifeN = toNumber(m[1]); // Nature's Claim; Ajani, Inspiring Leader (exile)
    else if (/^its controller may search their library for a basic land card, put (?:that card|it) onto the battlefield( tapped)?$/i.test(s)) out.landFor = { tapped: /tapped$/i.test(s) }; // Path to Exile; Assassin's Trophy (untapped)
    else if (/^(?:then )?shuffle$/i.test(s) && out.landFor) continue;
    // Beast Within, Stroke of Midnight: "Its controller creates a 3/3 green Beast creature token."
    else if ((m = /^(?:its|that creature's) controller creates (.+)$/i.exec(s)) && TOKEN_TEXT.test(`create ${m[1]}`)) out.tokenFor = `create ${m[1]}`; // Rapid Hybridization: "That creature's controller creates …"
    // Run the Play: "Those creatures gain flying until end of turn."
    else if ((m = /^(?:those creatures|they) gain (.+?) until end of turn$/i.exec(s)) && kwWords(m[1]).length) out.kw = [...new Set([...(out.kw || []), ...kwWords(m[1])])];
    // Excavation Technique: "Its controller creates two Treasure tokens."
    else if ((m = /^its controller creates (an?|one|two|three|four|\d+) (\w+) tokens?$/i.exec(s)) && ARTIFACT_TOKENS[m[2].toLowerCase()]) out.artifactFor = { n: toNumber(m[1]) || 1, kind: m[2].toLowerCase() };
    // Goblin Negotiation: "Create a number of 1/1 red Goblin creature tokens equal to the amount of excess damage dealt to that creature this way."
    else if ((m = /^create a number of (.+?) tokens? equal to the amount of excess damage dealt to that creature this way$/i.exec(s))) out.excessTokens = m[1];
    // Spreading Insurrection: "Untap that creature. It gains haste until end of turn." (with gaining control of it)
    else if (/^untap that creature$/i.test(s)) out.untapIt = true;
    // Proteus Staff: the rest happens on the table of the creature's controller.
    else if (/^that creature's controller reveals cards from the top of their library until/i.test(s)) { out.reveal = more.slice(more.indexOf(s)).join('. '); break; }
    // Opportunistic Dragon: control while it stays, without abilities, and it can't attack or block.
    else if (/^for as long as this creature remains on the battlefield, gain control of that permanent, it loses all abilities, and it can't attack or block$/i.test(s) && out.action === 'steal') { out.whileSrc = true; out.silence = true; }
    // Hoard-Smelter Dragon: "This creature gets +X/+0 until end of turn, where X is that artifact's mana value."
    else if (/^this creature gets \+x\/\+0 until end of turn, where x is that (?:artifact|permanent)'s mana value$/i.test(s)) out.pumpByMv = true;
    // Venser's copies: "They gain haste. At the beginning of the next end step, sacrifice them."
    else if (/^they gain haste$/i.test(s) && out.action === 'copy') out.haste = true;
    else if (/^at the beginning of the next end step, sacrifice them$/i.test(s) && out.action === 'copy') out.sacAtEnd = true;
    else if (/^its token draws you a card when it dies$/i.test(s) && out.action === 'copy') out.diesDraw = true; // Jaxis
    // Curse of the Swine: "For each creature exiled this way, its controller creates a 2/2 green Boar creature token."
    else if ((m = /^for each creature exiled this way, its controller creates (.+)$/i.exec(s)) && TOKEN_TEXT.test(`create ${m[1]}`)) out.tokenFor = `create ${m[1]}`;
    // Maestro's Gift: "That token gains haste until end of turn."
    else if (/^that token gains haste until end of turn$/i.test(s) && out.action === 'copy') out.haste = true;
    // Rionya, Twinflame: "Exile them at the beginning of the next end step."
    else if (/^exile (?:them|those tokens) at the beginning of the next end step$/i.test(s) && out.action === 'copy') out.exileAtEnd = true;
    // Chaos Warp: then its owner reveals the top card, onto the battlefield if it's a permanent.
    else if (/^(?:then )?reveals the top card of their library$/i.test(s) && out.depth === 'shuffle') out.chaos = true;
    else if (/^if it's a permanent card, they put it onto the battlefield$/i.test(s) && out.chaos) continue;
    // Fateful Absence: "Its controller investigates."
    else if (/^its controller investigates$/i.test(s)) out.clueFor = true;
    else if (/^its controller incubates x, where x is its mana value$/i.test(s)) out.incubateFor = true; // Excise the Imperfect
    else if (/^its controller manifests the top card of their library$/i.test(s)) out.manifestFor = true; // Reality Shift
    else if (/^you lose life equal to that permanent's mana value$/i.test(s)) out.selfLoseMv = true; // Feed the Swarm
    else if (/^its controller casts the first nonland card from the top of their library for free$/i.test(s)) out.polymorph = true; // Transforming Flourish (settleTdc)
    else if (/^if a creature is destroyed this way, you gain life equal to its toughness$/i.test(s)) out.lifeTough = true; // Noxious Gearhulk
    else if (/^you gain 1 life for each of its colors$/i.test(s)) out.lifeColors = true; // Breathe Your Last
    // Hostage Taker: "You may cast that card for as long as it remains exiled, and mana of any type can be spent to cast that spell."
    else if (/^you may cast that card for as long as it remains exiled, and mana of any type can be spent to cast that spell$/i.test(s) && out.action === 'exile') out.castExiled = true;
    else return null;
  }
  return out;
}
// Sentences that say more about the target of the sentence before them.
const FOLLOW_UP = /^(?:(?:it|that creature) (?:gains .+ until end of turn|can't be regenerated)|create a number of .+ tokens? equal to the amount of excess damage dealt to that creature this way|untap that creature|if that creature (?:would die this turn, exile it instead|is an? .+?, it gains .+ until end of turn)|put x .+ exiled this way|(?:those creatures|they) gain [a-z ,]+ until end of turn|for each creature exiled this way, its controller creates .+|(?:its|that creature's) controller (?:gains life equal to its power|gains \w+ life|may search their library for a basic land card, put (?:that card|it) onto the battlefield(?: tapped)?|creates .+ tokens?(?: with [a-z, ]+)?)|that creature's controller reveals cards from the top of their library until .+|the player puts that card .+|for as long as this creature remains on the battlefield, gain control of that permanent, .+|this creature gets \+x\/\+0 until end of turn, where x is that (?:artifact|permanent)'s mana value|they gain haste|that token gains haste until end of turn|its token draws you a card when it dies|at the beginning of the next end step, sacrifice them|exile (?:them|those tokens) at the beginning of the next end step|for each of them, put a number of .+ counters on it equal to the number of colors it is|(?:then )?reveals the top card of their library|if it's a permanent card, they put it onto the battlefield|its controller investigates|its controller incubates x, where x is its mana value|its controller manifests the top card of their library|you lose life equal to that permanent's mana value|its controller casts the first nonland card from the top of their library for free|if a creature is destroyed this way, you gain life equal to its toughness|you gain 1 life for each of its colors|you may cast that card for as long as it remains exiled, and mana of any type can be spent to cast that spell)$/i;
const kwWords = text => String(text || '').toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/).map(k => k.trim()).filter(k => KEYWORDS.includes(k));

// What a target can be: "creature", "creature an opponent controls", "artifact or enchantment",
// "nonland permanent", "attacking creature", "creature with flying", "creature or planeswalker",
// "any target", "player", "opponent"… Returns { players: null | 'any' | 'opps', fits(inst, mine) }
// (mine: it's on the table of whoever's effect it is), or null for words it doesn't know.
const TYPES = ['creature', 'artifact', 'enchantment', 'planeswalker', 'land', 'battle'];
function targetFilter(what) {
  // "artifacts and/or enchantments" (Klauth's Will, Sylvan Reclamation); "spell or creature" (Fatehold
  // Charm: spells here have already resolved, so it's the creature).
  let w = String(what).toLowerCase().trim().replace(/\.$/, '').replace(/\s+and\/or\s+/g, ' or ').replace(/^spell or /, '');
  if (w === 'any target') return { players: 'any', fits: inst => ['creature', 'planeswalker', 'battle'].some(t => isA(inst, t)) };
  // "creature other than this creature" (Weed-Pruner Poplar): not the card itself (eff.exclude, see canTarget).
  let notSelf = false;
  const other = /\s+other than (?:this (?:creature|permanent|artifact|enchantment)|[^,]+)$/.exec(w); // Rosie Cotton: "… other than Rosie Cotton"
  if (other) { notSelf = true; w = w.slice(0, other.index); }
  // "permanent that's one or more colors" (Ugin): not colorless.
  let colored = false;
  const col = /\s+that's one or more colors$/.exec(w);
  if (col) { colored = true; w = w.slice(0, col.index); }
  let whose = null;
  const own = /\s+(you control|an opponent controls|you don't control|your opponents control|that player controls|that opponent controls|defending player controls)$/.exec(w);
  if (own) { whose = /^you control$/.test(own[1]) ? 'mine' : 'theirs'; w = w.slice(0, own.index); }
  let extra = () => true;
  // "with mana value 3" (Hearth Kami's X, once you've picked it) is exactly that.
  const x = /\s+with (flying|power (\d+) or less|power (\d+) or greater|mana value (\d+)( or less| or greater)?|power (\d+)|toughness (\d+) or (greater|less))$/.exec(w);
  if (x) {
    w = w.slice(0, x.index);
    extra = (inst, st) => (x[7] ? (x[8] === 'greater' ? st.tou >= Number(x[7]) : st.tou <= Number(x[7])) // Valorous Stance
      : x[1] === 'flying' ? st.kw.has('flying') : x[2] ? st.pow <= Number(x[2]) : x[3] ? st.pow >= Number(x[3])
      : x[6] ? st.pow === Number(x[6]) : x[5] === ' or less' ? (st.cmc || 0) <= Number(x[4]) : x[5] ? (st.cmc || 0) >= Number(x[4]) : (st.cmc || 0) === Number(x[4]));
    // Skyclave Apparition: "nonland, nontoken permanent you don't control with mana value 4 or less" (whose before the "with").
    const own2 = !whose && /\s+(you control|an opponent controls|you don't control|your opponents control)$/.exec(w);
    if (own2) { whose = /^you control$/.test(own2[1]) ? 'mine' : 'theirs'; w = w.slice(0, own2.index); }
  }
  // Liliana, Death Wielder: "target creature with a -1/-1 counter on it"; "… with a counter on it", "with counters on it".
  const ctr = /\s+with (?:an? ([\w+/-]+) counter|an? counter|(?:one or more )?counters) on (?:it|them)$/.exec(w);
  if (ctr) {
    w = w.slice(0, ctr.index);
    const before = extra;
    extra = (inst, st) => before(inst, st) && (ctr[1] ? ((inst.counters || {})[ctr[1].toLowerCase()] || 0) > 0 : Object.values(inst.counters || {}).some(v => v > 0));
  }
  // Landroval: "target attacking creature without flying"
  const without = /\s+without ([a-z]+(?: [a-z]+)?)$/.exec(w);
  if (without && KEYWORDS.includes(without[1])) {
    w = w.slice(0, without.index);
    const before = extra;
    extra = (inst, st) => before(inst, st) && !st.kw.has(without[1]);
  }
  let players = null;
  const alts = [];
  // "artifact, enchantment, or land" are three; in "nonartifact, nonblack creature" the words that
  // only rule things out go with the one after them.
  const pieces = [];
  let carry = '';
  for (const a of w.split(/,?\s+or\s+|,\s*(?:or\s+)?/).map(x => x.trim()).filter(Boolean)) {
    if (a.split(/\s+/).every(x => /^non-?[a-z]+$/.test(x))) { carry += `${a} `; continue; }
    pieces.push(carry + a);
    carry = '';
  }
  if (carry) return null;
  for (const alt of pieces) {
    if (alt === 'player') { players = 'any'; continue; }
    if (alt === 'opponent') { players = players || 'opps'; continue; }
    const words = alt.split(/\s+/);
    const checks = [];
    let base = false;
    for (const word of words) {
      const not = /^non-?(.+)$/.exec(word);
      if (TYPES.includes(singular(word))) { base = true; checks.push(inst => isA(inst, singular(word))); } else if (word === 'permanent' || word === 'permanents') { base = true; checks.push(() => true); } else if (not && (TYPES.includes(not[1]) || not[1] === 'token')) checks.push(inst => (not[1] === 'token' ? !inst.token : !isA(inst, not[1])));
      else if (not && PRO_COLORS[not[1]]) checks.push((inst, st) => !(st.colors || []).includes(PRO_COLORS[not[1]]));
      else if (not && ['basic', 'legendary', 'snow'].includes(not[1])) checks.push(inst => !typeWords(inst).includes(not[1])); // Saheeli, Radiant Creator (settleEnergy): "nonlegendary"
      else if (not && /^[a-z]+$/.test(not[1]) && !['basic', 'legendary', 'snow'].includes(not[1])) checks.push(inst => !typeWords(inst).includes(singular(not[1]))); // Amphin Mutineer: "non-Salamander"
      else if (PRO_COLORS[word]) checks.push((inst, st) => (st.colors || []).includes(PRO_COLORS[word]));
      else if (word === 'token') checks.push(inst => !!inst.token);
      else if (word === 'monocolored') checks.push((inst, st) => (st.colors || []).length === 1); // Sultai Charm
      else if (word === 'multicolored') checks.push((inst, st) => (st.colors || []).length > 1);
      else if (word === 'tapped') checks.push(inst => !!inst.tapped);
      else if (word === 'untapped') checks.push(inst => !inst.tapped);
      // Storm, Bast, Settle the Wreckage: attackers are marked while they attack (declareAttack, until endOfCombat). Desert's end-of-combat ping: endCombatPings.
      else if (word === 'attacking') checks.push(inst => !!inst.attacking);
      else if (word === 'blocking') return null; // blockers aren't kept on the cards
      else if (word === 'legendary') checks.push(inst => /\blegendary\b/i.test(front(inst.typeLine)));
      else if (word === 'historic') checks.push(inst => /\b(?:legendary|artifact|saga)\b/i.test(front(inst.typeLine))); // Lost to Legend
      else if (/^[a-z]+$/.test(word) && word !== 'spell' && word !== 'ability' && words.length > 1) checks.push(inst => typeWords(inst).includes(singular(word))); // "Elf creature"
      else if (/^[a-z]+$/.test(word) && !['spell', 'ability', 'card'].includes(word) && words.length === 1) { base = true; checks.push(inst => typeWords(inst).includes(singular(word))); } // "target Assassin"
      else return null;
    }
    if (!base) return null;
    alts.push(checks);
  }
  if (!alts.length && !players) return null;
  return {
    players: whose === 'mine' ? null : players,
    notSelf,
    fits: (inst, mine, st) => alts.length > 0 && !(whose === 'mine' && !mine) && !(whose === 'theirs' && mine)
      && alts.some(checks => checks.every(f => f(inst, st))) && extra(inst, st) && (!colored || (st.colors || []).length > 0),
  };
}

// Can this effect target that permanent? (On the battlefield, the right kind, and not hexproof or
// shroud against an opponent's effect; Opp also skips ward, since it doesn't pay for it.)
// mine: it's on the effect's own table. opp: Opp is the one choosing. eff.exclude: the card the
// effect is from, when it says "another target" or "other than this creature".
function canTarget(eff, inst, st, mine, opp) {
  const f = targetFilter(eff.what);
  if (!f || !inst || inst.zone !== 'battlefield' || inst.faceDown || inst.phasedOut) return false;
  if (eff.exclude && mine && inst.iid === eff.exclude) return false;
  if ((eff.skip || []).includes(inst.iid)) return false; // already picked for this effect
  const bare = !mine && !!(inst.pump && inst.pump.noHex); // Arcane Lighthouse: no hexproof or shroud this turn
  if (!bare && (st.kw.has('shroud') || (!mine && (st.kw.has('hexproof') || (opp && st.kw.has('ward')))))) return false;
  // Protection from a color: not by a spell or ability of that color (Black Knight and white cards).
  if (!mine && (eff.colors || eff.types) && shielded(st, { colors: eff.colors || [], types: eff.types || [] })) return false;
  // Fiendslayer Paladin: "can't be the target of black or red spells your opponents control" ('hexproof from B R', staticExtra)
  const hx = [...st.kw].find(k => /^hexproof from /.test(k));
  if (!mine && hx && (eff.colors || []).some(c => hx.slice(14).split(' ').includes(c))) return false;
  return f.fits(inst, mine, st);
}

// Does a targeted effect to one permanent on table s (or to a player: who is 'you' or 'opp' as
// seen from game, and life is changed there; online players are app.js's job). src: its name.
// Returns a log line.
// caster: the table of whoever's effect it is (for "put X +1/+1 counters on a commander creature you
// control" and attaching equipment); s when not given.
// Gravestorm: permanents put into a graveyard from the battlefield this turn, on both tables (game.js counts them).
const toGraveThisTurn = (g, ctx) => [g, otherOf(g, ctx)].filter(Boolean).reduce((n, t) => n + (t.toGraveTurn === t.turn ? t.toGraveN || 0 : 0), 0);
// { iid, s }: the table is kept out of JSON copies of the game (it would make a loop).
const lastTargetOf = (s, inst) => Object.defineProperty({ iid: inst.iid }, 's', { value: s, enumerable: false });
// Counters that hurt the permanent they're on (removeCounters, doubleCounters; Eventide's Shadow, Nesting Grounds).
const BAD_COUNTERS = /^(-1\/-1|-\d+\/-\d+|stun|shield-break|time|doom|bounty|bribery|blight|incarnation)$/i;
const SELF_TARGETED = /^(?:[a-z' -]+ — )?whenever (.+?) becomes the target of a spell or ability an opponent controls, (.+)$/i;
const ANY_TARGETED = /^whenever (.+?) becomes the target of a spell or ability( for the first time each turn)?, (.+)$/i; // Angelic Cub (applyTarget)
function applyTarget(game, s, inst, eff, src, defOf, caster = s) {
  caster.lastTarget = lastTargetOf(s, inst); // Dispatch's "that creature", Fight for the Throne's "it"
  caster.lastTargetCounters = Object.values(inst.counters || {}).reduce((n, v) => n + Math.max(0, v), 0); // Parting Thoughts
  // Feather, Radiant Arbiter: your noncreature spell targeting Feather is copied onto your other creatures, {2} each (while you can pay)
  if (src && typeof src === 'object' && s === caster && !G.isCreature(src) && oracleLines(inst, defOf).some(l => NEAR.FEATHER.test(l)) && !src.featherCopy) {
    for (const c of creatures(s, x => x !== inst)) {
      const opp = isOpps(game, s);
      if (!(opp ? affordable(s, '{2}', 0) : G.autoPay(JSON.parse(JSON.stringify(s)), '{2}'))) break;
      if (opp) onOpp(game, () => G.autoPay(s, '{2}')); else G.autoPay(s, '{2}');
      applyTarget(game, s, c, { ...eff }, Object.assign({}, src, { featherCopy: true }), defOf, caster);
    }
  }
  // Bill Potts: your instant or sorcery targeting only Bill Potts is copied (once a turn)
  if (src && typeof src === 'object' && s === caster && /\b(instant|sorcery)\b/i.test(front(src.typeLine || '')) && inst.billTurn !== s.turn && oracleLines(inst, defOf).some(l => NEAR.BILL.test(l))) { inst.billTurn = s.turn; applyTarget(game, s, inst, { ...eff }, src.name ? `${src.name} (copy)` : src, defOf, caster); }
  // Scalelord Reckoner: your Dragon targeted by the other side: destroy that player's best nonland permanent
  if (s !== caster && caster) permanents(s).forEach(w => { const sr = oracleLines(w, defOf).map(l => NEAR.SCALELORD.exec(l)).find(Boolean); if (!sr || !isA(inst, sr[1])) return; const c = permanents(caster).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c && !stats(c, factsOf(c, defOf)).kw.has('indestructible')) G.move(caster, c.iid, c.commander ? 'command' : 'graveyard'); });
  // Fey Steed: your creature or planeswalker targeted by the other side: you draw
  if (s !== caster && (G.isCreature(inst) || isA(inst, 'planeswalker')) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.FEY.test(l)))) G.drawCards(s, 1, !!(game && game.bot && s === game.bot.s));
  // Mila: one of your permanents targeted by the other side: you draw
  if (s !== caster && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.MILA_TARGET.test(l)))) G.drawCards(s, 1, !!(game.bot && s === game.bot.s));
  // Departed Deckhand: "When this creature becomes the target of a spell, sacrifice it."
  if (src && typeof src === 'object' && /\b(instant|sorcery)\b/i.test(front(src.typeLine || '')) && inst.zone === 'battlefield' && oracleLines(inst, defOf).some(l => NEAR.TARGETED_SAC.test(l))) { G.move(s, inst.iid, 'graveyard'); G.log(s, `${inst.name} was sacrificed as it was targeted.`); return `${inst.name} was sacrificed`; }
  // Radiant Performer: an instant or sorcery's single target among the other side's creatures (copied onto the rest of them)
  if (src && typeof src === 'object' && s !== caster && G.isCreature(inst) && /\b(instant|sorcery)\b/i.test(front(src.typeLine || '')) && !eff.fightBack) caster.lastTargetSpell = { turn: caster.turn, eff: { ...eff }, name: src.name, iid: inst.iid };
  // Fight for the Throne: the creature it fights deals damage back (its power before the damage).
  if (eff.fightBack) {
    const me = caster.cards[eff.fightBack];
    const back = Math.max(0, hitOf(stats(inst, inst.bot || defOf(inst.id))));
    const line = applyTarget(game, s, inst, { ...eff, fightBack: null }, src, defOf, caster);
    if (me && me.zone === 'battlefield' && back) applyTarget(game, caster, me, { action: 'damage', n: back, what: 'creature' }, inst.name, defOf, s);
    fought(game, caster, me, defOf);
    fought(game, s, inst, defOf);
    caster.lastTarget = lastTargetOf(s, inst);
    return line;
  }
  // Thor: damage to a permanent an opponent controls is 1 more.
  if (eff.action === 'damage' && eff.n > 0 && caster !== s) { const k = plusDamage(caster, src, defOf); if (k) eff = { ...eff, n: eff.n + k }; }
  // Panther Habit: no damage, counters instead.
  if (eff.action === 'damage' && G.isCreature(inst) && eff.n > 0 && stats(inst, inst.bot || defOf(inst.id)).kw.has(DMG_COUNTERS)) { creatureDamaged(game, s, inst, eff.n, defOf); return `${inst.name} got ${eff.n} +1/+1 counters instead of the damage`; }
  // Heroic Sacrifice: damage to another creature of that player's goes to the chosen one.
  if (eff.action === 'damage' && G.isCreature(inst) && redirected(game, s, eff.n, src, defOf, inst)) return `${eff.n} damage went to ${sponge(s) ? sponge(s).name : 'the chosen creature'} instead`;
  const st = stats(inst, inst.bot || defOf(inst.id));
  const theirs = !!(game.bot && s === game.bot.s);
  if (eff.selfLoseMv) addLife(game, caster === game ? 'you' : 'opp', -cmcOfInst(inst, defOf)); // Feed the Swarm
  if (eff.lifeColors) addLife(game, caster === game ? 'you' : 'opp', colorsOfInst(inst, defOf).length); // Breathe Your Last
  // Thunderbreak Regent: "Whenever a Dragon you control becomes the target of a spell or ability an
  // opponent controls, this creature deals 3 damage to that player."
  if (caster !== s && game.bot && isA(inst, 'dragon')) {
    for (const w of permanents(s)) {
      for (const line of oracleLines(w, defOf)) {
        const m = /^whenever a (\w+) you control becomes the target of a spell or ability an opponent controls, (?:this creature|.+?) deals (\d+) damage to that player\.?$/i.exec(line);
        if (m && isA(inst, m[1])) damagePlayer(game, caster === game ? 'you' : 'opp', Number(m[2]), w.name, defOf);
      }
    }
  }
  // Black Bolt, Inhuman King: "Lethal Voice — Whenever Black Bolt becomes the target of a spell or ability an opponent controls, destroy target
  // nonland permanent that player controls." (as the spell or ability resolves; your target is picked for you, the best one)
  if (caster !== s && game.bot) {
    for (const line of oracleLines(inst, defOf)) {
      const m = SELF_TARGETED.exec(line);
      if (!m || !isSelf(m[1], inst)) continue;
      const yours = { hitOpps: k => { game.oppLife -= k; }, other: game.bot.s, defOf, target: (e, part, from) => autoTarget(game, game, from, e, defOf) };
      fireOn(game, s, inst, 'targeted by the opponent', m[2], s === game ? yours : null, defOf);
    }
  }
  // Angelic Cub: "Whenever this creature becomes the target of a spell or ability for the first time each turn, put a +1/+1 counter on it."
  // (anyone's spell or ability; inst.targetedTurn marks the first time)
  const first = inst.targetedTurn !== s.turn;
  inst.targetedTurn = s.turn;
  for (const line of oracleLines(inst, defOf)) {
    const m = ANY_TARGETED.exec(line);
    if (!m || !isSelf(m[1], inst) || (m[2] && !first)) continue;
    const yours = game.bot ? { hitOpps: k => { game.oppLife -= k; }, other: game.bot.s, defOf, target: (e, part, from) => autoTarget(game, game, from, e, defOf) } : null;
    fireOn(game, s, inst, 'targeted', m[3], s === game ? yours : null, defOf);
  }
  const gone = to => { G.move(s, inst.iid, inst.commander && to !== 'hand' ? 'command' : to); };
  let what;
  // Crystal Barricade: "Prevent all noncombat damage that would be dealt to other creatures you control."
  if (eff.action === 'damage' && G.isCreature(inst) && preventsDamage(s, inst, defOf)) {
    const line = `${src}: the ${eff.n} damage to ${inst.name} is prevented.`;
    G.log(s, line);
    return line;
  }
  if (eff.action === 'damage' && G.isCreature(inst)) {
    inst.damagedBy = [...(inst.damagedBy || []), String(src)]; // Hawkeye: "if Hawkeye dealt damage to it this turn" (cleared at end of turn)
    creatureDamaged(game, s, inst, eff.n, defOf);
  }
  if (eff.action === 'fell') {
    const n = st.pow;
    const names = [];
    for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
      for (const c of creatures(t)) {
        const cst = stats(c, c.bot || defOf(c.id));
        if (cst.pow <= n || cst.kw.has('indestructible') || regenerates(game, c, defOf, t !== game)) continue;
        G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
        names.push(c.name);
      }
    }
    const line = `${src}: ${inst.name} has power ${n}; destroyed ${names.length ? andList(names) : 'nothing'}.`;
    G.log(s, line);
    return line;
  }
  // Ram Through: with trample, damage past what kills it goes to its controller.
  if (eff.action === 'damage' && eff.excess && G.isCreature(inst) && eff.n > st.tou) addLife(game, theirs ? 'opp' : 'you', -(eff.n - st.tou));
  // Goblin Negotiation: tokens for the damage past what kills it (its toughness less damage already marked).
  if (eff.action === 'damage' && eff.excessTokens && G.isCreature(inst)) {
    const extra = Math.max(0, (inst.damageTaken || eff.n) - st.tou); // damageTaken already has this damage (creatureDamaged)
    if (extra) triggerTokens(caster, { name: src }, `create ${extra} ${eff.excessTokens} token${extra === 1 ? '' : 's'}`, 'effect');
  }
  if (eff.action === 'destroy' || (eff.action === 'damage' && G.isCreature(inst) && st.tou <= eff.n)) {
    if (st.kw.has('indestructible')) what = `${inst.name} is indestructible`;
    else if (!eff.noRegen && regenerates(game, inst, defOf, theirs)) what = `${inst.name} regenerated`;
    else {
      gone('graveyard');
      what = eff.action === 'damage' ? `${eff.n} damage kills ${inst.name}` : `destroyed ${inst.name}`;
      if (eff.lifeTough && G.isCreature(inst)) addLife(game, caster === game ? 'you' : 'opp', Math.max(0, st.tou)); // Noxious Gearhulk
      // Transforming Flourish: its controller exiles from the top until a nonland card, and casts it for free (Opp's: now; yours: playable this turn).
      if (eff.polymorph) {
        let c = null;
        while (s.zones.library.length && !c) { const top = s.cards[s.zones.library[0]]; G.move(s, top.iid, 'exile'); if (!G.isLand(top)) c = top; }
        if (c && s === game) { c.playable = { free: true }; what += `; you may cast ${c.name} for free this turn`; }
        else if (c) {
          c.freeCast = true;
          G.move(s, c.iid, 'battlefield', { cast: true });
          if (c.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(c.typeLine))) { runFor(game, s, c, spellText(c, defOf), 'resolved', null, defOf); if (c.zone === 'battlefield') G.move(s, c.iid, 'graveyard'); }
          what += `; Opp cast ${c.name} for free`;
        }
      }
    }
    // Nature's Claim: "Its controller gains 4 life." (whether or not it was destroyed)
    if (eff.lifeN) { addLife(game, s === game ? 'you' : 'opp', eff.lifeN); what += ` (its controller gains ${eff.lifeN} life)`; }
  } else if (eff.action === 'damage' && isPlaneswalker(inst)) {
    const dead = damagePlaneswalker(inst, inst.bot || defOf(inst.id), eff.n);
    if (dead) gone('graveyard');
    what = `${eff.n} damage to ${inst.name}${dead ? ', which dies' : ` (loyalty ${inst.counters.loyalty})`}`;
  } else if (eff.action === 'damage') what = `${eff.n} damage to ${inst.name} (not enough to kill it)`;
  else if (eff.action === 'exile') {
    gone('exile');
    what = `exiled ${inst.name}`;
    // Grasp of Fate: back when the enchantment leaves the battlefield (cardMoved).
    // Duplicant: "has the power, toughness, and creature types of the last creature card exiled with it".
    const dup = eff.srcIid && caster.cards[eff.srcIid];
    const exiled = inst.bot || defOf(inst.id) || {};
    if (dup && G.isCreature(inst) && !inst.token && oracleLines(dup, defOf).some(l => /^as long as a card exiled with this creature is a creature card\b/i.test(l))) {
      const pt = exiled.power != null ? `${exiled.power}/${exiled.toughness}` : (inst.custom && inst.custom.pt) || null;
      const types = ((inst.typeLine || '').split(/\s+[—-]\s+/)[1] || '').split(/\s+/).filter(Boolean);
      if (pt) dup.imprint = { pt, types };
    }
    // Fiend Hunter: "When this creature leaves the battlefield, return the exiled card to the battlefield under its owner's control." (the same)
    if (dup && oracleLines(dup, defOf).some(l => FIEND_RETURN.test(l))) eff = { ...eff, untilSrc: true };
    if (eff.untilSrc && eff.srcIid && !inst.token) { inst.exiledUntil = { src: eff.srcIid, by: caster === game ? 'you' : 'opp' }; what += ' until it leaves the battlefield'; }
    // Hostage Taker: its controller may cast it while it stays exiled, with any mana (kept on the caster's side; it still goes home if it returns).
    if (eff.castExiled && !inst.token && inst.zone === 'exile') {
      const c = s === caster ? inst : takeCard(s, inst.iid, caster, 'exile', { defOf, quiet: true });
      c.playable = { forever: true, anyMana: true };
      what += ', and may be cast by its new holder';
    }
    // Skyclave Apparition: "the exiled card's owner creates an X/X blue Illusion creature token, where X is the mana value of the exiled card" (later)
    if (dup && !inst.token && oracleLines(dup, defOf).some(l => /\bthe exiled card's owner creates an x\/x\b/i.test(l))) dup.exiledCard = { mv: cmcOfInst(inst, defOf), owner: inst.owner || (s === game ? 'you' : 'opp') };
    // Swords to Plowshares: its controller gains life equal to its power.
    if (eff.lifeFor && st.pow > 0) { addLife(game, s === game ? 'you' : 'opp', st.pow); what += ` (its controller gains ${st.pow} life)`; }
    // Path to Exile: its controller searches for a basic land (picked for them), tapped.
    if (eff.landFor) { autoSearch(s, { n: 1, what: 'basic land', to: 'battlefield', tapped: eff.landFor.tapped !== false, rest: null }, `${inst.name}'s controller`, defOf); G.shuffle(s); }
    // Astarion's Thirst: counters equal to its power on a commander creature of the caster's.
    const cmd = eff.powerTo && creatures(caster, c => c.commander)[0];
    if (cmd && st.pow > 0) { G.counter(caster, cmd.iid, eff.powerTo.kind, st.pow, { effect: true }); what += ` and put ${st.pow} ${eff.powerTo.kind} counter${st.pow === 1 ? '' : 's'} on ${cmd.name}`; }
  } else if (eff.action === 'bounce') {
    // Echoing Truth: every other permanent with the same name goes too, on every table.
    const same = eff.sameName ? [game, game.bot && game.bot.s].filter(Boolean).flatMap(t => permanents(t).filter(c => c !== inst && c.name === inst.name).map(c => ({ t, c }))) : [];
    gone('hand');
    caster.lastMoved = inst; // Rescue: "If it was an artifact, …"
    same.forEach(({ t, c }) => G.move(t, c.iid, 'hand'));
    what = `returned ${inst.name}${same.length ? ` and ${same.length} more with the same name` : ''} to ${same.length ? 'their owners\' hands' : "its owner's hand"}`;
  } else if (eff.action === 'tuck') {
    // Into its owner's library: on the bottom, on top (0), or under the top N.
    if (inst.token || inst.commander) gone(inst.commander ? 'command' : 'graveyard');
    else if (eff.depth === 'bottom') G.move(s, inst.iid, 'library', { bottom: true });
    else if (eff.depth === 'shuffle') { G.move(s, inst.iid, 'library'); G.shuffle(s); } else G.move(s, inst.iid, 'library', { index: Math.min(eff.depth || 0, s.zones.library.length) });
    what = `put ${inst.name} ${eff.depth === 'bottom' ? 'on the bottom of' : eff.depth === 'shuffle' ? 'into' : eff.depth ? `under the top ${eff.depth} cards of` : 'on top of'} its owner's library`;
    // Chaos Warp: its owner reveals the top card and puts it onto the battlefield if it's a permanent card.
    const top = eff.chaos && s.cards[s.zones.library[0]];
    if (top) {
      const perm = !/\b(instant|sorcery)\b/i.test(front(top.typeLine));
      if (perm) G.move(s, top.iid, 'battlefield', { put: true });
      what += `, then revealed ${top.name}${perm ? ', which went onto the battlefield' : ''}`;
    }
  } else if (eff.action === 'phase') {
    inst.phasedOut = true;
    what = `${inst.name} phased out`;
  } else if (eff.action === 'goad') {
    goad(caster, inst);
    what = `goaded ${inst.name}`;
  } else if (eff.action === 'copy') {
    // Venser: token copies on the caster's side, with haste, sacrificed at the next end step.
    const made = [];
    for (let i = 0; i < (eff.n || 1); i++) {
      const tok = G.createToken(caster, { id: inst.id, name: inst.name, typeLine: inst.typeLine, custom: !!inst.custom, pt: inst.custom && inst.custom.pt, text: inst.custom && inst.custom.text, producedMana: inst.produces, mana: inst.mana || null, loyalty: inst.loyalty }, { quiet: true });
      if (caster !== game) tok.bot = inst.bot || facts(defOf(inst.id) || { typeLine: inst.typeLine });
      if (eff.haste) tok.pump = { pow: 0, tou: 0, kw: ['haste'] };
      if (eff.diesDraw) tok.diesDraw = true; // Jaxis (died)
      if (eff.sacAtEnd) atNextEnd(game, caster, { sacrifice: tok.iid, name: tok.name });
      if (eff.exileAtEnd) atNextEnd(game, caster, { exile: tok.iid, why: tok.name }); // Rionya
      if (eff.nonLegendary) tok.typeLine = tok.typeLine.replace(/\blegendary\s+/i, ''); // Quantum Misalignment
      if (eff.becomes) tok.becomes = { ...eff.becomes }; // Will of the Temur: a 4/4 flying Dragon creature too
      made.push(tok);
    }
    what = `made ${made.length} token cop${made.length === 1 ? 'y' : 'ies'} of ${inst.name}${eff.haste ? ' with haste' : ''}${eff.sacAtEnd ? ', sacrificed at the next end step' : ''}`;
  } else if (eff.action === 'threaten') {
    if (s === caster) return `${inst.name} is already yours`;
    const name = inst.name;
    const got = takeCard(s, inst.iid, caster, 'exile', { quiet: true, defOf });
    caster.zones.exile.splice(caster.zones.exile.indexOf(got.iid), 1);
    got.zone = 'battlefield';
    caster.zones.battlefield.push(got.iid);
    G.place(caster, got);
    if (eff.untapIt) { got.tapped = false; got.tappedFor = null; }
    if ((eff.kw || []).length) got.pump = { pow: 0, tou: 0, ...got.pump, kw: [...new Set([...((got.pump && got.pump.kw) || []), ...eff.kw])] };
    got.enteredTurn = -1; // it isn't new to the battlefield
    atNextEnd(game, caster, { giveBack: got.iid, name });
    what = `took ${name} until end of turn${eff.untapIt ? ', untapped' : ''}${(eff.kw || []).length ? ` with ${eff.kw.join(', ')}` : ''}`;
  } else if (eff.action === 'role') {
    // A Role token goes on its controller's side; one on another player's creature isn't kept here (it stays with you, unattached).
    if (s === caster) makeRole(caster, eff.kind, inst);
    what = `a ${eff.kind} Role on ${inst.name}`;
  } else if (eff.action === 'mustAttack') {
    inst.mustAttackUntil = (caster.turn || 0) + 1; // Silver Surfer: until the end of your next turn (mustAttack)
    what = `${inst.name} attacks each combat if able until the end of your next turn`;
  } else if (eff.action === 'removeCounters') {
    // The caster's own: the bad kinds first; someone else's: the good ones.
    const order = Object.keys(inst.counters || {}).filter(k => inst.counters[k] > 0).sort((a, b) => (BAD_COUNTERS.test(a) ? 0 : 1) - (BAD_COUNTERS.test(b) ? 0 : 1));
    if (s !== caster) order.reverse();
    let left = eff.n;
    const gone = [];
    for (const k of order) {
      if (!left || (s === caster ? !BAD_COUNTERS.test(k) : BAD_COUNTERS.test(k))) continue;
      const take = Math.min(left, inst.counters[k]);
      G.counter(s, inst.iid, k, -take);
      left -= take;
      gone.push(`${take} ${k}`);
    }
    what = gone.length ? `removed ${gone.join(' and ')} counter${eff.n - left === 1 ? '' : 's'} from ${inst.name}` : `${inst.name} had no counters worth removing`;
  } else if (eff.action === 'basePT') { // Quandrix Charm
    inst.becomes = { pt: eff.pt, types: [], kw: [] };
    what = `${inst.name} has base power and toughness ${eff.pt} until end of turn`;
  } else if (eff.action === 'treasure') {
    // It stays the same card, now only a Treasure (its own text gone: oracleText reads custom.text with no id).
    const text = `${eff.text.replace(/\.?$/, '.')}`;
    inst.id = null;
    if (isOpps(game, s)) inst.bot = facts({ typeLine: 'Artifact — Treasure', oracle: text });
    else delete inst.bot;
    inst.typeLine = 'Artifact — Treasure';
    inst.custom = { text, pt: null };
    inst.mana = G.manaAbility('Treasure', text);
    delete inst.pump;
    what = `${inst.name} became a Treasure`;
  } else if (eff.action === 'doubleCounters') {
    const kinds = Object.keys(inst.counters || {}).filter(k => inst.counters[k] > 0 && (!eff.kind || k === eff.kind)); // Tanazir: one kind
    kinds.forEach(k => G.counter(s, inst.iid, k, inst.counters[k], { effect: true }));
    what = kinds.length ? `doubled the ${kinds.join(', ')} counters on ${inst.name}` : `${inst.name} had no counters to double`;
  } else if (eff.action === 'regen') {
    inst.regen = (inst.regen || 0) + 1;
    what = `${inst.name} will regenerate this turn`;
  } else if (eff.action === 'steal') {
    // "Gain control of target creature": it moves to the caster's battlefield (and goes home when it leaves).
    if (s !== caster) {
      const mine = takeCard(s, inst.iid, caster, 'exile', { quiet: true, defOf });
      caster.zones.exile.splice(caster.zones.exile.indexOf(mine.iid), 1);
      mine.zone = 'battlefield';
      caster.zones.battlefield.push(mine.iid);
      G.place(caster, mine);
      mine.enteredTurn = caster.turn;
      // Opportunistic Dragon: only while the Dragon stays; it loses its abilities and can't attack or block.
      if (eff.whileSrc && eff.srcIid) mine.heldBy = eff.srcIid;
      if (eff.silence) mine.boosts = { ...mine.boosts, held: { pow: 0, tou: 0, kw: [], noAbilities: true, cantAttack: true, cantBlock: true } };
    }
    what = `gained control of ${inst.name}${eff.whileSrc ? ' for as long as the source stays' : ''}`;
  } else if (eff.action === 'attach') {
    // Hidden Blade: "attach it to target creature you control. If that creature is an Assassin, it gains deathtouch until end of turn."
    const gear = caster.cards[eff.srcIid];
    if (gear && gear.zone === 'battlefield') G.attach(caster, gear.iid, inst.iid, attachBonus(oracleText(gear, defOf)));
    what = `attached ${gear ? gear.name : 'it'} to ${inst.name}`;
  } else if (eff.action === 'uncombat') { // Reconnaissance
    inst.attacking = false;
    inst.tapped = false;
    inst.tappedFor = null;
    what = `${inst.name} left combat and untapped`;
  } else if (eff.action === 'tap' || eff.action === 'untap') {
    inst.tapped = eff.action === 'tap';
    inst.tappedFor = null;
    what = `${eff.action === 'tap' ? 'tapped' : 'untapped'} ${inst.name}`;
  } else if (eff.action === 'pump') {
    const pow = eff.doublePow ? Math.max(0, st.pow) : eff.pow; // Unleash Fury: +X/+0, X its power
    pumpBy(inst, pow, eff.tou);
    const kw = [...eff.kw, ...(eff.attack ? [DEFENDER_ATTACKS] : [])];
    if (kw.length) inst.pump.kw = [...new Set([...(inst.pump.kw || []), ...kw])];
    const lines = eff.lines || [];
    if (lines.length) inst.pump.lines = [...(inst.pump.lines || []), ...lines]; // oracleLines reads them until end of turn
    const gains = [...eff.kw, ...lines.map(l => `"${l}"`)];
    what = `${inst.name} gets ${pow >= 0 ? '+' : ''}${pow}/${eff.tou >= 0 ? '+' : ''}${eff.tou}${gains.length ? ` and ${gains.join(', ')}` : ''}${eff.attack ? ' and can attack as though it didn\'t have defender' : ''} until end of turn`;
  } else if (eff.action === 'counter') {
    const n = eff.byColors ? colorsOfInst(inst, defOf).length : eff.byPower ? Math.max(0, st.pow) : eff.n; // Jared: one for each of its colors; Thickest in the Thicket: its power
    if (n) G.counter(s, inst.iid, eff.kind, n, { effect: true });
    what = `${n} ${eff.kind} counter${n === 1 ? '' : 's'} on ${inst.name}`;
    if (eff.kw && eff.kw.length) {
      inst.pump = { pow: 0, tou: 0, ...inst.pump, kw: [...new Set([...((inst.pump && inst.pump.kw) || []), ...eff.kw])] };
      what += ` and it gains ${eff.kw.join(', ')} until end of turn`;
    }
    // Backup (Guardian Scalelord): another creature gains the abilities printed below it until end of turn.
    if (eff.backup && inst.iid !== eff.backup.iid && eff.backup.lines.length) {
      const kws = eff.backup.lines.flatMap(l => kwWords(l));
      const lines = eff.backup.lines.filter(l => !kwWords(l).length);
      inst.pump = { pow: 0, tou: 0, ...inst.pump, kw: [...new Set([...((inst.pump && inst.pump.kw) || []), ...kws])], lines: [...((inst.pump && inst.pump.lines) || []), ...lines] };
      what += ` and it gains ${eff.backup.name}'s abilities until end of turn`;
    }
  }
  // Beast Within: its controller gets a token. Fateful Absence: a Clue.
  if (eff.tokenFor) triggerTokens(s, { name: src, bot: theirs ? {} : undefined }, eff.tokenFor, 'effect');
  if (eff.artifactFor) artifactTokens(s, { name: src, bot: theirs ? {} : undefined }, eff.artifactFor.n, eff.artifactFor.kind);
  if (eff.clueFor) artifactTokens(s, { name: src, bot: theirs ? {} : undefined }, 1, 'clue');
  // Ajani, Inspiring Leader: "Exile target creature. Its controller gains 2 life." (a destroy's is paid above)
  if (eff.lifeN && eff.action === 'exile') addLife(game, s === game ? 'you' : 'opp', eff.lifeN);
  // Excise the Imperfect: "Its controller incubates X, where X is its mana value."
  if (eff.incubateFor) runEffect(s, `incubate ${cmcOfInst(inst, defOf)}`, { self: { name: src }, defOf, other: caster === s ? null : caster });
  // Reality Shift: "Its controller manifests the top card of their library." (face down, a 2/2 creature)
  if (eff.manifestFor && s.zones.library.length) { const top = s.zones.library[0]; G.move(s, top, 'battlefield', { put: true, faceDown: true }); G.log(s, `${src}: manifested the top card of the library (a face-down 2/2).`); }
  // Hoard-Smelter Dragon gets +X/+0, X the artifact's mana value.
  const smelter = eff.pumpByMv && eff.srcIid && caster.cards[eff.srcIid];
  if (smelter && smelter.zone === 'battlefield') { pumpBy(smelter, st.cmc || 0, 0); what += ` and ${smelter.name} gets +${st.cmc || 0}/+0`; }
  // Proteus Staff: its controller reveals until a creature card, onto the battlefield.
  if (eff.reveal) {
    const spec = revealSpec(eff.reveal);
    if (spec) revealUntil(caster, spec, { self: { name: src }, revealOn: s, defOf, other: caster === game ? game.bot && game.bot.s : game });
  }
  // "If that creature would die this turn, exile it instead." (Bleed Dry)
  if (eff.exileInstead && inst.zone === 'battlefield') inst.exileIfDies = true;
  // "If that creature is an Assassin, it gains deathtouch until end of turn." (Hidden Blade)
  if (eff.ifType && inst.zone === 'battlefield' && isA(inst, eff.ifType.type)) {
    inst.pump = { pow: 0, tou: 0, ...inst.pump, kw: [...new Set([...((inst.pump && inst.pump.kw) || []), ...eff.ifType.kw])] };
    what += ` (an ${eff.ifType.type}, so it gains ${eff.ifType.kw.join(', ')} until end of turn)`;
  }
  const line = `${src}: ${what}.`;
  G.log(s, line);
  return line;
}

// Selfless Squire: "Whenever damage that would be dealt to you is prevented, put that many +1/+1 counters on this creature." (t: the player's table)
const PREVENT_GROW = /^whenever damage that would be dealt to you is prevented, put that many ([\w+/-]+) counters on (this creature|.+?)\.?$/i;
function damagePrevented(t, n, defOf) {
  if (!(n > 0)) return;
  for (const w of permanents(t)) {
    const m = oracleLines(w, defOf).map(l => PREVENT_GROW.exec(l)).find(Boolean);
    if (!m || !isSelf(m[2], w)) continue;
    G.counter(t, w.iid, m[1].toLowerCase(), n, { effect: true });
    G.log(t, `${w.name}: ${n} damage was prevented, so it gets ${n} ${m[1]} counter${n === 1 ? '' : 's'}.`);
  }
}
// Damage to a player as the target, seen from game: who 'you' or 'opp'. With defOf, Massacre
// Girl, Most Wanted and the like on the damage dealer's side see it.
function damagePlayer(game, who, n, src, defOf) {
  const hurt = who === 'you' ? game : game.bot && game.bot.s;
  // Fiendish Duo (the other side's), Dictate of the Twin Gods (anyone's): double damage
  const foe = who === 'you' ? game.bot && game.bot.s : game;
  const doubles = (foe ? permanents(foe).filter(w => oracleLines(w, defOf || lastDefOf || (() => null)).some(l => NEAR.DOUBLE_TO_OPP.test(l) || NEAR.SAWHORN.test(l))).length : 0) + [game, game.bot && game.bot.s].filter(Boolean).flatMap(permanents).filter(w => oracleLines(w, defOf || lastDefOf || (() => null)).some(l => NEAR.DOUBLE_ALL.test(l))).length;
  if (doubles && n > 0) n *= 2 ** doubles;
  if (foe && n > 0 && permanents(foe).some(w => oracleLines(w, defOf || lastDefOf || (() => null)).some(l => NEAR.TORTURE_PIT.test(l)))) n += 2; // Torture Pit
  if (hurt && n > 0) permanents(hurt).forEach(w => { const st = oracleLines(w, defOf || lastDefOf || (() => null)).map(l => NEAR.SKY_TYRANT.exec(l)).find(Boolean); if (st && w.zone === 'battlefield') { G.move(hurt, w.iid, 'graveyard'); runEffect(hurt, st[1].replace(/5\/5 red dragon/i, '5/5 red Dragon'), { self: w, defOf }); } }); // Awaken the Sky Tyrant
  // Fear of Burning Alive (the other side's, delirium): the same damage to the player's best creature
  if (foe && hurt && n > 0 && permanents(foe).some(w => oracleLines(w, defOf || lastDefOf || (() => null)).some(l => NEAR.FEAR_BURNING.test(l))) && new Set(foe.zones.graveyard.flatMap(iid => CARD_TYPE_CHOICES.filter(k => isA(foe.cards[iid], k)))).size >= 4) { const c = creatures(hurt, x => stats(x, factsOf(x, defOf || lastDefOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf || lastDefOf) - worthOf(a, defOf || lastDefOf))[0]; if (c) applyTarget(game, hurt, c, { action: 'damage', n, what: 'creature' }, 'Fear of Burning Alive', defOf || lastDefOf, foe); }
  if (hurt && monarchOf(game) === who && permanents(hurt).some(w => oracleLines(w, defOf || lastDefOf || (() => null)).some(l => NEAR.ARCHON_CROWN.test(l)))) return G.log(hurt, `${src}: no life lost (Archon of Coronation).`);
  if (n > 0 && defOf) n += plusDamage(who === 'you' ? game.bot && game.bot.s : game, src, defOf); // Thor
  if (n > 0 && defOf) n = Math.max(0, n - preventsOne(who === 'you' ? game : game.bot && game.bot.s, defOf)); // Heart-Shaped Herb
  n = shieldTake(who === 'you' ? game : game.bot && game.bot.s, n); // Angel of Salvation
  noteDamage(game, n);
  if (n > 0 && proFromOpps(who === 'you' ? game : game.bot && game.bot.s)) { G.log(game, `${src}: the damage to ${who === 'you' ? 'you' : 'Opp'} is prevented (protection).`); return; } // Absolute Virtue
  if (redirected(game, who === 'you' ? game : game.bot && game.bot.s, n, src, defOf || (() => null))) return; // Heroic Sacrifice
  addLife(game, who, -n);
  G.log(game, `${src}: ${n} damage to ${who === 'you' ? 'you' : 'Opp'}.`);
  if (defOf && game.bot) opponentDamaged(game, who === 'you' ? game.bot.s : game, n, defOf);
}
// "Target player draws two cards and loses 2 life." (Sign in Blood) for who: 'you' or 'opp'.
function playerEffect(game, who, eff, src) {
  const t = who === 'you' ? game : game.bot.s;
  if (eff.draw) G.drawCards(t, eff.draw, t !== game);
  if (eff.lose) addLife(game, who, -eff.lose);
  const line = `${src}: ${who === 'you' ? 'you' : 'Opp'} drew ${eff.draw} and lost ${eff.lose} life.`;
  G.log(game, line);
  return line;
}

// Opp picks a target for its own effect (src on its table): removal and damage on your most
// valuable creature it can hit (damage only on one it kills, else your face for "any target"),
// pumps and counters on its own best creature, tap on your best untapped creature.
// Returns { inst, s } or { player: 'you' } or null. dry: just look.
function oppTarget(game, src, eff, defOf, dry) {
  return autoTarget(game, game.bot.s, src, eff, defOf, dry);
}
// A target picked without asking, for whoever controls src (table s): Opp's effects, and yours in
// the middle of combat ("Whenever this attacks, another target Assassin you control gains
// deathtouch"). Harmful effects go on the other side's most valuable creature it can hit; helpful
// ones on its own best creature (one that's attacking and lacks the keyword, when there is one).
// The player for "target player draws two cards and loses 2 life" is itself.
// ownTarget: a helpful pump or counter that can only go on something you control (Howling Moon's "target Wolf or Werewolf you control gets
// +2/+2"), which app.js picks for you at the beginning of combat.
const ownTarget = eff => !!eff && /\byou control$/i.test(eff.what || '') && !/\byou don't control$/i.test(eff.what || '')
  && ((eff.action === 'pump' && eff.pow >= 0 && eff.tou >= 0 && !(eff.kw || []).some(k => /^can't/.test(k))) || (eff.action === 'counter' && /^\+/.test(eff.kind || '')));
// Psychic Battle (anyone's): as a target is picked for table s, each player reveals the top card of their library; when the other side's is the costlier,
// it changes the target away (the spell or ability does nothing to it). Returns true then.
function psychicBattle(game, s, defOf) {
  const o = s === game ? game.bot && game.bot.s : game;
  if (!o || ![game, game.bot.s].some(t => permanents(t).some(c => oracleLines(c, defOf).some(l => NEAR.PSYCHIC.test(l))))) return false;
  const top = t => t.cards[t.zones.library[0]];
  const a = top(s);
  const b = top(o);
  const mv = c => (c ? cmcOfInst(c, defOf) : -1);
  G.log(game, `Psychic Battle: revealed ${a ? a.name : 'nothing'} and ${b ? b.name : 'nothing'}.`);
  return mv(b) > mv(a);
}
function autoTarget(game, s, src, eff, defOf, dry) {
  if (!dry && game.bot && psychicBattle(game, s, defOf)) { G.log(game, `Psychic Battle: the target of ${(src && src.name) || 'that'} was changed away.`); return null; }
  const other = s === game ? game.bot && game.bot.s : game;
  const theirs = s !== game; // Opp's effect
  const statsOf = inst => stats(inst, inst.bot || defOf(inst.id));
  const pool = [...(other ? permanents(other).map(inst => ({ inst, s: other, mine: false, st: statsOf(inst) })) : []),
    ...permanents(s).map(inst => ({ inst, s, mine: true, st: statsOf(inst) }))].filter(x => canTarget(eff, x.inst, x.st, x.mine, true));
  const best = list => list.sort((a, b) => value(b.st) - value(a.st))[0] || null;
  const foe = theirs ? 'you' : 'opp';
  const harmful = (eff.action === 'pump' && (eff.tou < 0 || eff.pow < 0 || (eff.kw || []).some(k => /^can't/.test(k)))) || (eff.action === 'counter' && (/^-/.test(eff.kind) || BAD_COUNTERS.test(eff.kind))); // Renegade Tactics: "can't block"; Mathas's bounty counter
  let pick = null;
  if (['destroy', 'exile', 'bounce', 'steal', 'threaten', 'treasure'].includes(eff.action)) pick = best(pool.filter(x => !x.mine && !(eff.action === 'destroy' && x.st.kw.has('indestructible'))));
  else if (eff.action === 'damage') {
    pick = best(pool.filter(x => !x.mine && G.isCreature(x.inst) && x.st.tou <= eff.n && !x.st.kw.has('indestructible')));
    const f = targetFilter(eff.what);
    if (!pick && f && f.players && !playerShielded(game, foe, defOf)) pick = { player: foe };
  } else if (harmful) {
    const cut = eff.action === 'pump' ? -eff.tou : eff.n;
    const theirsC = pool.filter(x => !x.mine && G.isCreature(x.inst));
    pick = best(theirsC.filter(x => x.st.tou <= cut && !x.st.kw.has('indestructible'))) || best(theirsC);
    // Only its own to pick (Channeler Initiate's "target creature you control", blight): the one that minds least (biggest toughness for its value).
    if (!pick) pick = pool.filter(x => x.mine && G.isCreature(x.inst)).sort((a, b) => (value(a.st) - a.st.tou) - (value(b.st) - b.st.tou))[0] || null;
  } else if (eff.action === 'fell') {
    // Fell the Mighty: the creature whose power destroys the most of the other side's and the least of its own.
    const all = pool.filter(x => G.isCreature(x.inst));
    const net = x => all.filter(y => y.st.pow > x.st.pow && !y.st.kw.has('indestructible')).reduce((n, y) => n + (y.mine ? -value(y.st) : value(y.st)), 0);
    pick = all.map(x => ({ x, n: net(x) })).filter(o => o.n > 0).sort((a, b) => b.n - a.n).map(o => o.x)[0] || null;
  } else if (eff.action === 'removeCounters' || eff.action === 'doubleCounters') {
    // Good counters off theirs or bad ones off its own (remove); its own good ones or their bad ones (double).
    const n = (x, bad) => Object.entries(x.inst.counters || {}).filter(([k, v]) => v > 0 && BAD_COUNTERS.test(k) === bad).reduce((t, [, v]) => t + v, 0);
    const score = x => (eff.action === 'removeCounters' ? (x.mine ? n(x, true) : n(x, false)) : (x.mine ? n(x, false) : n(x, true)));
    pick = pool.filter(x => score(x) > 0).sort((a, b) => score(b) - score(a))[0] || null;
  } else if (eff.action === 'player') pick = { player: theirs ? 'opp' : 'you', self: true };
  else if (eff.action === 'tap') pick = best(pool.filter(x => !x.mine && !x.inst.tapped));
  else if (eff.action === 'untap') pick = best(pool.filter(x => x.mine && x.inst.tapped));
  else {
    const own = pool.filter(x => x.mine && G.isCreature(x.inst));
    const wants = x => (eff.kw || []).some(k => !x.st.kw.has(k));
    pick = best(own.filter(x => x.inst.attacking && wants(x))) || best(own.filter(x => x.inst.attacking)) || best(own);
  }
  if (!pick || dry) return pick;
  const name = `${theirs ? "Opp's " : ''}${src.name}`;
  if (pick.self) playerEffect(game, pick.player, eff, name);
  else if (pick.player) damagePlayer(game, pick.player, eff.n, name, defOf);
  else applyTarget(game, pick.s, pick.inst, eff, name, defOf, s);
  if (/\b(instant|sorcery)\b/i.test(front(src.typeLine || ''))) spellTargeted(game, s, src, pick, defOf, null, eff);
  return pick;
}

// Your "When this enters, …" (or Opp's): the targeted parts ("destroy target creature an opponent
// controls") and tokens ("create two 1/1 …"). Life, cards and counters on entering are done elsewhere.
// s: the table it entered on. ctx.target is how you pick (app.js); Opp picks with oppTarget.
// Other parts ("each other creature gets -1/-1 until end of turn", "search your library …") run
// through runEffect; life, drawing and discarding on entering are done by game.js, and counters on
// each creature and the monarch by enterTrigger.
const ENTER_ELSEWHERE = [/^(?:you gain|you lose|each opponent loses|target opponent loses) \w+ life$/i, /^.+? deals \w+ damage to each opponent$/i,
  new RegExp(`^(?:you )?draw ${COUNT} cards?$`, 'i'), /^(?:each player discards|(?:each|target) opponent discards|(?:you )?discard|then discard) \w+ cards?/i, /^put .+ counters? on each (?!attacking).+ you control$/i, /^you become the monarch$/i]; // Soul Snuffers' "on each creature" runs here
const enteredElsewhere = part => ENTER_ELSEWHERE.some(re => re.test(part));
const enterEffects = (...a) => whileEntering(() => enterEffectsNow(...a), a[2]); // Yarok, Panharmonicon
function enterEffectsNow(game, s, inst, defOf, ctx) {
  if (!inst || inst.faceDown) return;
  const opps = isOpps(game, s);
  const ch = sagaChapters(inst, defOf);
  if (ch && !(inst.counters && inst.counters.lore)) {
    const n = Math.max(...Object.keys(ch).map(Number));
    const yours = Object.assign({ other: game.bot ? game.bot.s : null, defOf }, ctx);
    if (!opps && ctx && ctx.chooseModes && readAhead(inst, defOf)) ctx.chooseModes(Array.from({ length: n }, (x, i) => `Start at chapter ${ROMAN[i + 1]}`), 1, inst);
    else loreUp(game, s, inst, defOf, opps ? null : yours);
  }
  // Cayth, Famed Mechanist: "Other nontoken creatures you control have fabricate 1."
  if (G.isCreature(inst) && !inst.token) {
    for (const src of permanents(s).filter(c => c !== inst)) {
      const f = oracleLines(src, defOf).map(l => B29.FABRICATE_ALL.exec(l)).find(Boolean);
      if (!f) continue;
      if (opps) runFor(game, s, inst, `fabricate ${f[1]}`, 'fabricate', null, defOf);
      else fire(s, inst, 'fabricate', `fabricate ${f[1]}`, Object.assign({ other: game.bot ? game.bot.s : null, defOf }, ctx));
    }
  }
  for (const line of oracleLines(inst, defOf)) {
    // Phyrexian Processor: "As this artifact enters, pay any amount of life."
    if (/^as this artifact enters, pay any amount of life\.?$/i.test(line)) {
      if (opps) runFor(game, s, inst, line, 'entered', null, defOf);
      else fire(s, inst, 'entered', line, Object.assign({ other: game.bot ? game.bot.s : null, defOf }, ctx));
      continue;
    }
    // Backup 1 (Guardian Scalelord): "When this creature enters, put a +1/+1 counter on target creature. If that's another creature, it
    // gains the following abilities until end of turn." (the lines after it; you pick, Opp its best attacker)
    const bk = /^backup (\d+)$/i.exec(line);
    if (bk) {
      const all = oracleLines(inst, defOf);
      const eff = { action: 'counter', n: Number(bk[1]), kind: '+1/+1', what: 'creature', kw: [], backup: { iid: inst.iid, name: inst.name, lines: all.slice(all.indexOf(line) + 1) } };
      if (opps) oppTarget(game, inst, eff, defOf);
      else if (ctx && ctx.target) ctx.target(eff, line, inst);
      continue;
    }
    // Hideaway 4 (Mosswort Bridge): done as it enters.
    if (/^hideaway \d+$/i.test(line)) {
      if (opps) runFor(game, s, inst, line, 'hideaway', null, defOf);
      else fire(s, inst, 'hideaway', line, Object.assign({ other: game.bot ? game.bot.s : null, defOf }, ctx));
      continue;
    }
    // Witch's Cottage: "When this land enters untapped, …"
    const m = /^when(?:ever)? (.+?) enters(?: the battlefield)?( untapped)?(?: (?:or|and whenever) [^,]+)?, (?:you may )?(.+)$/i.exec(line); // Inspired Skypainter: "enters and whenever …"
    if (!m || !isSelf(m[1], inst) || (m[2] && inst.tapped)) continue;
    m[2] = m[3];
    const text = settleIfYouDo(m[2], s);
    if (/\bif you do\b/i.test(text)) continue; // left to you
    const rest = effectParts(text).filter(p => !enteredElsewhere(p)).join('. ');
    if (!rest) continue;
    const times = 1 + extraTriggers(s, inst, defOf, null); // Yarok (entering), Roaming Throne, Harmonic Prodigy
    if (opps) runFor(game, s, inst, rest, 'entered', null, defOf, times);
    else fire(s, inst, 'entered', rest, Object.assign({ other: game.bot ? game.bot.s : null, defOf }, ctx), times);
  }
}
// Sentences that finish the one before them: what's done with the cards revealed (see revealSpec),
// Coiling Oracle's "If it's a land card, …", Selvala's parley, Chaos Dragon's roll, Duneblast, and
// everything after Wild Endeavor's "choose one result".
const REVEAL_TAIL = /^(?:put (?:that card|those (?:creature )?cards|all creature cards revealed this way)|you put that card|the player puts that card|that player puts the rest|shuffle(?: the rest of the revealed cards into your library)?$|they're goaded for the rest of the game|for each of those permanents, choose a different opponent|each opponent gains control of the permanent)/i;
function joinsLast(last, p) {
  if (/deals damage equal to its power to target creature(?: or planeswalker)? you don't control$/i.test(last)) return /^if the creature you control has trample/i.test(p); // Ram Through
  if (/^(?:you may )?pay any amount of \{\w\}$/i.test(last)) return /^when you do, it deals that much damage/i.test(p); // Leyline Tyrant
  if (/^each player draws \w+ cards?$/i.test(last)) return /^(?:then )?discards \w+ cards?$/i.test(p); // Geier Reach Sanitarium
  if (/^for each creature your opponents control, create\b/i.test(last)) return /^each of those tokens fights/i.test(p); // Ezuri's Predation
  if (/^exile cards from the top of your library until you exile a nonland card$/i.test(last.split(/\.\s+/)[0])) return /^(?:you may cast it without paying|if you don't, put that card)/i.test(p); // Breaching Dragonstorm
  if (/^exile the top \w+ cards of your library$/i.test(last)) return /^you may cast any number of spells with total mana value/i.test(p); // Primeval Spawn
  if (/^put a card exiled with this \w+ into its owner's graveyard\b/i.test(last)) return /^if it's an? (?:land|nonland) card\b/i.test(p); // Currency Converter
  if (/\b(?:reveal|exile)s? cards from the top of (?:your|their) library until\b/i.test(last)) return REVEAL_TAIL.test(p);
  if (/^reveal the top card of your library\b/i.test(last)) return /^(?:if it's an? \w+ card|otherwise,)/i.test(p);
  if (/^each player reveals the top card of/i.test(last)) return true;
  if (/^you gain control of target opponent during that player's next turn$/i.test(last)) return /^after that turn, that player takes an extra turn$/i.test(p); // Emrakul, the Promised End
  // Enlightened Tutor: "Search your library for an artifact or enchantment card, reveal it, then shuffle and put that card on top." (searchSpec)
  if (/^(?:you may )?search your library for [^.]+?, reveal it(?:\. shuffle)?$/i.test(last)) return /^(?:shuffle|put that card on top)$/i.test(p);
  if (/^each player rolls a d20$/i.test(last)) return /^if one or more opponents had the highest result/i.test(p);
  if (/^choose up to one creature$/i.test(last)) return /^destroy the rest$/i.test(p);
  if (/^choose any number of creatures$/i.test(last)) return /^they block this turn if able$/i.test(p); // Berserker's Frenzy
  if (/^reveal the top \w+ cards of your library$|^an opponent separates those cards into two piles$/i.test(last.split(/\.\s+/).pop())) return /^(?:an opponent separates those cards|put one pile into your hand)/i.test(p); // Fact or Fiction
  return /^roll two d\d+ and choose one result\b/i.test(last);
}
// "Choose a number between 0 and 10." stays with the sentence that uses it (CHOOSE_WIPE), and so
// do sentences about the target before them ("It gains lifelink until end of turn.", FOLLOW_UP).
// Nothing inside quotes is split (a quoted ability it gives: 'gains "Whenever …, draw a card."').
const effectParts = text => String(text).replace(/\([^)]*\)/g, '').trim().replace(/\.$/, '')
  .split(/((?<!\bbetween \d+ and \d+)\.\s+|,?\s+and\s+(?=you |draw |each |put |target |create |amass |gain \w+ life|blight \w+$|scry \w+$|surveil \w+$)|,\s+then\s+|,\s+(?=draw (?:a|an|one|two|three|four|five|six|seven|\d+) cards?\b))/i)
  .reduce((acc, piece, i) => {
    const open = acc.length && (acc[acc.length - 1].match(/"/g) || []).length % 2 === 1;
    if (open) acc[acc.length - 1] += piece; // still inside quotes: keep the separator and the rest
    else if (i % 2 === 0) acc.push(piece);
    return acc;
  }, [])
  .map(p => p.trim()).filter(Boolean)
  .reduce((out, p) => {
    const last = out[out.length - 1];
    if (last && joinsLast(last, p)) out[out.length - 1] = `${last}. ${p}`;
    // "If you control a creature with power 4 or greater, draw a card" was cut at ", draw".
    else if (last && /^(?:then )?if\b[^,]*$/i.test(last)) out[out.length - 1] = `${last}, ${p}`;
    // Magmaquake: "… damage to each creature without flying and each planeswalker" was cut at "and".
    else if (last && /^each (?:planeswalker|player|opponent|creature that player .+)$/i.test(p) && /\bdamage (?:equal to [^.]+? )?to (?:each|target) [^.]+$/i.test(last)) out[out.length - 1] = `${last} and ${p}`;
    else if (last && /\btarget\b/i.test(last) && (FOLLOW_UP.test(p) || (/^shuffle$/i.test(p) && /its controller may search/i.test(last)))) out[out.length - 1] = `${last}. ${p}`;
    else if (last && /^you$/i.test(last)) out[out.length - 1] = `${last} and ${p}`; // Flumph: "you and target opponent each draw a card"
    else if (last && /^when that creature dies this turn, /i.test(last)) out[out.length - 1] = `${last} and ${p}`; // Heroic Sacrifice: all of it waits for the death
    else if (last && /^each player$/i.test(p) && /\beach creature$/i.test(last)) out[out.length - 1] = `${last} and ${p}`; // Crypt Rats
    else out.push(p);
    return out;
  }, []);
const effectFor = (part, ctx) => EFFECTS.find(([re, , can]) => { const m = re.exec(part); return m && (!can || can(m, ctx)); });
// Shatter the Sky: "Then destroy all creatures." (a leading "then", unless the effect reads it)
const dropThen = (part, ctx) => (/^then\s+/i.test(part) && !effectFor(part, ctx) ? part.replace(/^then\s+/i, '') : part);
// Can runEffect do all of this text? (Then a spell made of it can resolve on its own.)
const canRunAll = (text, ctx) => {
  const t = fillWhereX(settleIfYouDo(text, null), null, null, ctx);
  const parts = effectParts(t).map(p => dropThen(fillWhereX(fillForEach(p, null, null, ctx), null, null, ctx), ctx));
  return parts.length > 0 && !/\bif you do\b/i.test(t) && parts.every(p => effectFor(p, ctx));
};

// "If you do" after a choice that's always worth making, so it's made for you:
//   Ob Nixilis, the Fallen: "have target player lose 3 life. If you do, put three +1/+1 counters on Ob Nixilis."
//   Nightshade Assassin: "reveal X black cards in your hand. If you do, target creature gets -X/-X
//   until end of turn." X is every black card in hand on table g (1 when there's no table).
//   Reno and Rude: "Then you may sacrifice another creature or artifact. If you do, you may play the
//   exiled card this turn, …" becomes one choice (ctx.sacToPlay).
// Bloomburrow precons' wordings, read as ones runEffect does.
// The 2026 precons' last cards.
function settlePrecons26(t) {
  // Scarlet Witch: "look at the top two cards of your library, then exile them face down. Then you may cast a Hero or noncreature spell from
  // among cards exiled with Scarlet Witch without paying its mana cost."
  t = t.replace(/^look at the top (\w+) cards of your library, then exile them face down\. then you may cast an? (\w+) or noncreature spell from among cards exiled with (?:this creature|.+?) without paying its mana cost\.?$/i,
    'exile the top $1 cards of your library face down and cast the best $2 or noncreature spell exiled with this creature for free');
  // Bebop: "you may draw X cards, where X is the number of counters on Bebop. If you do, you lose X life." (both halves the same X)
  t = t.replace(/^(?:you may )?draw x cards, where x is ([^.]+)\. if you do, you lose x life\.?$/i, 'draw X cards, where X is $1. you lose X life, where X is $1.');
  // Restless Prairie: "This land becomes a 3/3 green and white Llama creature until end of turn. It's still a land." (as the other Restless lands say it)
  t = t.replace(/^(this land) becomes (an? \d+\/\d+ [a-z ]+? creature(?: with [^.]+?)?) until end of turn\. it's still a land\.?$/i, 'until end of turn, $1 becomes $2. it\'s still a land.');
  // The Goose Mother: "create half X Food tokens, rounded up" (X filled in by then: fillX)
  t = t.replace(/^create half (x|\d+) (\w+) tokens, rounded up\.?$/i, (all, x, kind) => `create ${/^x$/i.test(x) ? 'X' : Math.ceil(Number(x) / 2)} ${kind} tokens`);
  // Culling Ritual: "Add {B} or {G} for each permanent destroyed this way." (all of the first color)
  t = t.replace(/(^|\.\s+)add \{([WUBRG])\} or \{[WUBRG]\} for each ([^.]+?)(\.?)$/i, '$1add {$2} for each $3$4');
  // Zul Ashur, Lich Lord: "You may cast target Zombie creature card from your graveyard this turn." (the costliest one, as Emry's)
  t = t.replace(/^you may cast target ([a-z ]+?) card from your graveyard this turn\.?$/i, 'you may cast your best $1 card from your graveyard this turn');
  // Loot, Exuberant Explorer: "Look at the top six cards of your library. You may reveal a creature card with mana value less than or equal to the
  // number of lands you control from among them and put it onto the battlefield. Put the rest on the bottom in a random order."
  t = t.replace(/^look at the top (\w+) cards of your library\. you may reveal an? ([a-z ]+?) card with mana value less than or equal to the number of lands you control from among them and put it onto the battlefield\. put the rest on the bottom(?: of your library)? in a random order\.?$/i,
    'dig the top $1 cards for a $2 card with mana value up to the lands you control onto the battlefield, the rest on the bottom');
  return t;
}

// The Commander's Arsenal (SCD) and March of the Machine (MOC) precons.
function settleScd(t) {
  // Ajani Goldmane's −6: "Create a white Avatar creature token. It has "This token's power and toughness are each equal to your life total.""
  t = t.replace(/^(create an? [a-z ]+? creature token)\. it has ("this token's power and toughness are each equal to [^"]+")\.?$/i, '$1 with $2');
  // Ajani, Strength of the Pride's 0: "If you have at least 15 life more than your starting life total, exile Ajani and each artifact and
  // creature your opponents control." (one phrase, so all of it waits on the condition)
  t = t.replace(/^if ([^,]+), exile (?:this planeswalker|[A-Z][^,]*?) and each artifact and creature your opponents control\.?$/i, 'if $1, exile this planeswalker and all artifacts and creatures your opponents control');
  // Akroma, Vision of Ixidor: "until end of turn, each other creature you control gets +1/+1 if it has flying, +1/+1 if it has first strike,
  // and so on for double strike, deathtouch, …, and partner."
  t = t.replace(/^until end of turn, each other creature you control gets \+1\/\+1 if it has (\w+(?: \w+)?), \+1\/\+1 if it has (\w+(?: \w+)?), and so on for (.+?)\.?$/i,
    (all, a, b, rest) => `each other creature you control gets +1/+1 until end of turn for each of these it has: ${[a, b, ...rest.replace(/,? and /i, ', ').split(/,\s*/)].map(k => k.trim().toLowerCase()).filter(Boolean).join('|')}`);
  // Ajani, Outland Chaperone's −8: "Look at the top X cards of your library, where X is your life total. You may put any number of nonland
  // permanent cards with mana value 3 or less from among them onto the battlefield. Then shuffle." (all of them)
  t = t.replace(/^look at the top (x|\d+) cards of your library(, where x is [^.]+)?\. you may put any number of nonland permanent cards with mana value (\d+) or less from among them onto the battlefield\. then shuffle\.?$/i,
    'put each nonland permanent card with mana value $3 or less among the top $1 cards of your library onto the battlefield, then shuffle$2');
  // Will of the Planeswalkers (Path of the Enigma, Path of the Schemer): "Starting with you, each player votes for planeswalk or chaos. If
  // planeswalk gets more votes, planeswalk. If chaos gets more votes or the vote is tied, chaos ensues." (no planar deck here: nothing happens)
  t = t.replace(/(^|\.\s+)starting with you, each player votes for planeswalk or chaos\. if planeswalk gets more votes, planeswalk\. if chaos gets more votes or the vote is tied, chaos ensues\.?/i, '$1vote for planeswalk or chaos.');
  // Harvest Season: "Search your library for up to X basic land cards, where X is the number of tapped creatures you control, put those cards …"
  t = t.replace(/^(search your library for up to x [^,]+?), where x is ([^,.]+), (put .+?)\.?$/i, '$1, $3, where X is $2.');
  // Dream Pillager: "exile that many cards from the top of your library. Until end of turn, you may cast spells from among those exiled cards."
  // (that many filled in by hitTrigger; lands among them can be played too here)
  t = t.replace(/^exile (\w+) cards from the top of your library\. until end of turn, you may cast spells from among those exiled cards\.?$/i, 'exile the top $1 cards of your library to play this turn');
  // Sarkhan, the Dragonspeaker: "Until end of turn, Sarkhan becomes a legendary 4/4 red Dragon creature with …" (a planeswalker's legendary already)
  t = t.replace(/^(until end of turn, .+? becomes an?) legendary (\d+\/\d+ )/i, '$1 $2');
  // Atarka Monument: "This artifact becomes a 4/4 red and green Dragon artifact creature with flying until end of turn."
  t = t.replace(/^(this \w+) becomes (an? \d+\/\d+ [a-z ]+? creature(?: with [^.]+?)?) until end of turn\.?$/i, 'until end of turn, $1 becomes $2');
  // Thundermaw Hellkite: "it deals 1 damage to each creature with flying your opponents control. Tap those creatures."
  t = t.replace(/^(.+? deals \d+ damage to each creature with \w+ your opponents control)\. tap those creatures\.?$/i, '$1 and taps them');
  // Enter the God-Eternals: "deals 4 damage to target creature and you gain life equal to the damage dealt this way" (all of it is dealt)
  t = t.replace(/^(.+? deals (\d+) damage to target creature) and you gain life equal to the damage dealt this way\./i, '$1. you gain $2 life.');
  // Havengul Lich: "You may cast target creature card in a graveyard this turn. When you cast it this turn, this creature gains all activated
  // abilities of that card until end of turn." (your costliest one, as Emry's; the abilities aren't gained here)
  t = t.replace(/^you may cast target ([a-z ]+?) card in a graveyard this turn\. when you cast it this turn, .+$/i, 'you may cast your best $1 card from your graveyard this turn');
  // Keskit, the Flesh Sculptor: "Look at the top three cards of your library. Put two of them into your hand and the other into your graveyard."
  t = t.replace(/^look at the top (\w+) cards of your library\. put (\w+) of them into your hand and the other into your graveyard\.?$/i, 'dig the top $1 cards: $2 into your hand, the rest into your graveyard');
  // Vulpine Harvester: "return target artifact card from your graveyard to the battlefield if its mana value is less than or equal to their total
  // power" (the total filled in by attackWatch; 1 when it isn't)
  t = t.replace(/^return target (\w+) card from your graveyard to the battlefield if its mana value is less than or equal to (\d+|their total power)\.?$/i,
    (all, what, n) => `return target ${what} card with mana value ${/^\d+$/.test(n) ? n : 1} or less from your graveyard to the battlefield`);
  // Moira and Teshar: "Exile it at the beginning of the next end step." (as Puppeteer Clique's)
  t = t.replace(/(^|\.\s+)exile it at the beginning of the next end step(?=\.|$)/i, '$1at the beginning of the next end step, exile it');
  // Filigree Vector: "put a +1/+1 counter on each of any number of target creatures and a charge counter on each of any number of target
  // artifacts" (all of your own)
  t = t.replace(/^put an? ([\w+/-]+) counter on each of any number of target creatures and an? ([\w+/-]+) counter on each of any number of target artifacts\.?$/i,
    'put a $1 counter on each creature you control. put a $2 counter on each artifact you control.');
  // Cataclysmic Gearhulk
  t = t.replace(/^each player chooses an artifact, a creature, an enchantment, and a planeswalker from among the nonland permanents they control, then sacrifices the rest\.?$/i,
    'each player keeps an artifact, a creature, an enchantment and a planeswalker and sacrifices the rest');
  // Exsanguinator Cavalry: "Whenever a Knight you control deals combat damage to a player, put a +1/+1 counter on that creature and create a
  // Blood token." (fired with the Knight as itself: hitTrigger's hitters)
  t = t.replace(/^put a \+1\/\+1 counter on that creature and create (an? \w+ token)\.?$/i, 'put a +1/+1 counter on it and create $1');
  // Conjurer's Mantle: "look at the top six cards of your library. You may reveal a card that shares a creature type with that creature from
  // among them and put it into your hand. Put the rest on the bottom of your library in a random order."
  t = t.replace(/^look at the top (\w+) cards of your library\. you may reveal a card that shares a creature type with (?:that|this) creature from among them and put it into your hand\. put the rest on the bottom of your library in a random order\.?$/i,
    'dig $1 for a card sharing a creature type with this creature');
  // Liliana's Devotee: "if a creature died this turn, you may pay {1}{B}. If you do, create a 2/2 black Zombie creature token."
  t = t.replace(/^if ([^,]+), you may pay ((?:\{[^}]+\})+)\. if you do, ([^."]+?)\.?$/i, 'if $1, you may pay $2 to do "$3"');
  // Grimoire of the Dead
  t = t.replace(/^(put all creature cards from all graveyards onto the battlefield under your control)\. they're black zombies in addition to their other colors and types\.?$/i, '$1 as black Zombies');
  // Laboratory Drudge: "draw a card if you've cast a spell from a graveyard or activated an ability of a card in a graveyard this turn"
  t = t.replace(/^draw a card if (you've cast a spell from a graveyard or activated an ability of a card in a graveyard this turn)\.?$/i, 'if $1, draw a card');
  // Hunter's Insight: "Choose target creature you control. Whenever that creature deals combat damage to a player or planeswalker this turn,
  // draw that many cards." (a pump with the trigger on it; planeswalkers aren't attacked here)
  t = t.replace(/^choose target (creature you control)\. whenever that creature deals combat damage to a player or planeswalker this turn, ([^."]+?)\.?$/i,
    'target $1 gets +0/+0 and gains "Whenever this creature deals combat damage to a player, $2" until end of turn');
  return t;
}

function settleBloom(t) {
  // Cache Grab
  t = t.replace(/^mill (\w+) cards\. you may put a permanent card from among the cards milled this way into your hand\. if you control a squirrel or returned a squirrel card to your hand this way, create a food token\.?$/i,
    'mill $1 for a permanent card and a Food if Squirrels');
  // Plaguecrafter: "each player sacrifices a creature or planeswalker of their choice. Each player who can't discards a card."
  t = t.replace(/^each player sacrifices a creature or planeswalker of their choice\. each player who can't discards a card\.?$/i, 'each player sacrifices a creature or planeswalker or else discards a card');
  // Insatiable Frugivore: "create a Food token, then you may exile three cards from your graveyard. If you do, repeat this process."
  t = t.replace(/^create a food token, then you may exile three cards from your graveyard\. if you do, repeat this process\.?$/i, 'create a Food token for every three cards exiled from your graveyard');
  // Swarmyard Massacre
  t = t.replace(/(?:^|(?<=\.\s))then each creature that isn't an insect, rat, spider, or squirrel gets -1\/-1 until end of turn for each creature you control that's an insect, rat, spider, or squirrel\.?$/i,
    'each creature that is not an Insect, Rat, Spider or Squirrel gets -1/-1 for each of yours that is.');
  // Skyfisher Spider: "you may sacrifice another creature. When you do, destroy target nonland permanent." / "you may gain 1 life for each creature card in
  // your graveyard. If you do, exile this card from your graveyard."
  t = t.replace(/^(?:you may )?sacrifice another creature\. when you do, (.+?)\.?$/i, 'you may sacrifice another creature to do "$1"');
  t = t.replace(/^(?:you may )?gain (\w+) life for each creature card in your graveyard\. if you do, exile this card from your graveyard\.?$/i, 'you gain $1 life for each creature card in your graveyard. exile this card from your graveyard');
  // Hazel of the Rootbloom: "create a token that's a copy of target token you control. If that token is a Squirrel, instead create two tokens that are copies of it."
  t = t.replace(/^create a token that's a copy of target token you control\. if that token is an? (\w+), instead create two tokens that are copies of it\.?$/i, 'copy your best token, twice if it is a $1');
  t = t.replace(/^create a token that's a copy of target token you control\.?$/i, 'copy your best token');
  t = t.replace(/^create a token that's a copy of target creature token that entered the battlefield this turn\.?$/i, 'copy your best creature token that entered this turn'); // Octomancer
  // Saw in Half
  t = t.replace(/^destroy target creature\. if that creature dies this way, its controller creates two tokens that are copies of that creature, except their power is half that creature's power and their toughness is half that creature's toughness\. round up each time\.?$/i, 'saw a creature in half');
  // Rootcast Apprenticeship's mode: "Target opponent sacrifices a nontoken artifact of their choice."
  t = t.replace(/^target opponent sacrifices a nontoken (\w+) of their choice\.?$/i, 'target opponent sacrifices a nontoken $1');
  // Etali, Primal Storm
  t = t.replace(/^exile the top card of each player's library, then you may cast any number of spells from among those cards without paying their mana costs\.?$/i, "exile the top card of each player's library and cast the spells for free");
  // Llanowar Loamspeaker: "Target land you control becomes a 3/3 Elemental creature with haste until end of turn. It's still a land."
  t = t.replace(/^target land you control becomes an? (\d+)\/(\d+) (\w+) creature with (\w+) until end of turn\. it's still a land(\.\s*activate only as a sorcery)?\.?$/i, 'your best land becomes a $1/$2 $3 creature with $4 until end of turn$5');
  // Sunbird's Invocation (X filled in): "reveal the top X cards of your library. You may cast a spell with mana value X or less from among cards revealed
  // this way without paying its mana cost. Put the rest on the bottom of your library in a random order."
  t = t.replace(/^reveal the top (\w+) cards of your library\. you may cast a spell with mana value (?:x|\w+) or less from among cards revealed this way without paying its mana cost\. put the rest on the bottom of your library in a random order\.?$/i,
    'cast the best spell with mana value $1 or less among the top $1 cards of your library for free');
  // Decimate
  t = t.replace(/^destroy target artifact, target creature, target enchantment, and target land\.?$/i, "destroy the opponent's best artifact, creature, enchantment and land");
  // Grothama: "each player draws cards equal to the amount of damage dealt to Grothama this turn by sources they controlled" (its controller: the damage it had)
  t = t.replace(/^each player draws cards equal to the amount of damage dealt to .+? this turn by sources they controlled\.?$/i, 'you draw cards equal to the damage it had');
  // Evercoat Ursine: "if there are cards exiled with it, you may play one of them without paying its mana cost"
  t = t.replace(/^if there are cards exiled with it, you may play one of them without paying its mana cost\.?$/i, 'play the best card exiled with this creature for free');
  // Domri: "Creature spells you cast this turn can't be countered."
  t = t.replace(/^(\w+) spells you cast this turn can't be countered\.?$/i, '$1 spells you cast this turn are uncounterable');
  // Kodama of the East Tree
  t = t.replace(/^if it wasn't put onto the battlefield with this ability, you may put a permanent card with equal or lesser mana value from your hand onto the battlefield\.?$/i, 'put a permanent card from your hand onto the battlefield (Kodama)');
  // Chart a Course
  t = t.replace(/^then discard a card unless you attacked this turn\.?$/i, 'discard a card unless you attacked this turn');
  // Rapid Augmenter: "if it wasn't cast, put a +1/+1 counter on this creature and this creature can't be blocked this turn"
  t = t.replace(/^if it wasn't cast, put an? ([\w+/-]+) counter on this creature and this creature can't be blocked this turn\.?$/i, "if it wasn't cast, put a $1 counter on this creature. this creature can't be blocked this turn");
  // Luminous Broodmoth: "return it to the battlefield under its owner's control with a flying counter on it"
  t = t.replace(/^return it to the battlefield under its owner's control with an? (\w+) counter on it\.?$/i, 'return the creature that died to the battlefield with a $1 counter');
  // Shield Broker
  t = t.replace(/^put a shield counter on target noncommander creature you don't control\. you gain control of that creature for as long as it has a shield counter on it\.?$/i, "steal the opponent's best noncommander creature with a shield counter");
  // Jacked Rabbit, Threefold Thunderhulk: "create a number of 1/1 white Rabbit creature tokens equal to this creature's power"
  t = t.replace(/^create a number of (\d+\/\d+ [a-z ]+? creature tokens) equal to this creature's power\.?$/i, 'create X $1, where X is its power');
  // Junk Winder, Tamiyo: "It doesn't untap during its controller's next untap step." / "They don't untap …"
  t = t.replace(/^tap target nonland permanent an opponent controls\. it doesn't untap during its controller's next untap step\.?$/i, "tap and freeze the opponent's best nonland permanent");
  t = t.replace(/^tap up to (\w+) target nonland permanents\. they don't untap during their controller's next untap step\.?$/i, "tap and freeze the opponent's $1 best nonland permanents");
  // Storm of Souls
  t = t.replace(/^return all creature cards from your graveyard to the battlefield\. each of them is a 1\/1 spirit with flying in addition to its other types\. exile .+?\.?$/i, 'return all creature cards from your graveyard to the battlefield as 1/1 Spirits with flying');
  // Murmuration: "for each spell you've cast this turn, create a 1/2 blue Bird creature token with flying named Storm Crow"
  t = t.replace(/^for each spell you've cast this turn, create an? (\d+\/\d+ [a-z ]+? creature token with [a-z]+) named .+?\.?$/i, 'create a $1 for each spell you cast this turn');
  // Arthur, Marigold Knight (plainLine made it "if this creature is attacking")
  t = t.replace(/^(?:if this creature is attacking, )?look at the top (\w+) cards of your library\. you may put a creature card from among them onto the battlefield tapped and attacking\. put the rest on the bottom of your library in a random order\. return that creature to its owner's hand at end of combat\.?$/i,
    'put the best creature among the top $1 cards of your library onto the battlefield attacking until end of combat');
  // Echoing Assault
  t = t.replace(/^choose target nontoken creature that's attacking that player\. create a token that's a copy of that creature, except it's 1\/1\. the token enters tapped and attacking that player\. sacrifice it at the beginning of the next end step\.?$/i,
    'a tapped and attacking 1/1 copy of your best attacking nontoken creature until the next end step');
  // Rose Room Treasurer
  t = t.replace(/^create a treasure token if this is the first or second time this ability has resolved this turn\. otherwise, you may pay \{x\}\. when you do, this creature deals x damage to any target\.?$/i, 'create a Treasure token for the first two times this turn');
  // Bident of Thassa
  t = t.replace(/^creatures your opponents control attack this turn if able\.?$/i, "the opponent's creatures attack next combat if able");
  // Devilish Valet
  t = t.replace(/^double this creature's power until end of turn\.?$/i, 'this creature gets +X/+0 until end of turn, where X is its power');
  // Bloodroot Apothecary: "you and target opponent each create a Treasure token"
  t = t.replace(/^you and target opponent each create an? (\w+) token\.?$/i, 'you and the opponent each create a $1 token');
  // Ms. Bumbleflower
  t = t.replace(/^target opponent draws a card\. put a \+1\/\+1 counter on target creature\. it gains flying until end of turn\. if this is the second time this ability has resolved this turn, you draw two cards\.?$/i,
    'the opponent draws a card, your best creature gets a +1/+1 counter and flying, two cards for you the second time');
  // Gift: Wear Down, Peerless Recycling, Long River's Pull, Perch Protection
  t = t.replace(/^destroy target artifact or enchantment\. if the gift was promised, instead destroy two target artifacts and\/or enchantments\.?$/i, 'destroy target artifact or enchantment, two if the gift was promised');
  t = t.replace(/^return target permanent card from your graveyard to your hand\. if the gift was promised, instead return two target permanent cards from your graveyard to your hand\.?$/i, 'return target permanent card from your graveyard to your hand, two if the gift was promised');
  t = t.replace(/^(create four 2\/2 blue bird creature tokens with flying)\. if the gift was promised, all permanents you control phase out, and until your next turn, your life total can't change and you gain protection from everything\.(?: exile .+?\.?)?$/i, '$1. if the gift was promised, you are protected until your next turn');
  // Illusionist's Gambit: in a two-player game the attackers can't attack anyone else, so: no combat damage this turn, and the attackers untap.
  t = t.replace(/^remove all attacking creatures from combat and untap them\. after this phase, there is an additional combat phase\. each of those creatures attacks that combat if able\. they can't attack you or planeswalkers you control that combat\.?$/i,
    'prevent all combat damage that would be dealt this turn. untap all attacking creatures');
  // Fisher's Talent
  t = t.replace(/^look at the top card of your library\. you may reveal it if it's a land card\. create a 1\/1 blue fish creature token if you revealed it this way\. then draw a card\.?$/i, 'create a 1/1 blue Fish creature token if the top card of your library is a land. draw a card');
  // Tempting offers (Opp declines them)
  t = t.replace(/^search your library for a land card and put it onto the battlefield\. each opponent may search their library for a land card and put it onto the battlefield\. for each opponent who searches a library this way, search your library for a land card and put it onto the battlefield\. then each player who searched a library this way shuffles\.?$/i,
    'search your library for a land card, put it onto the battlefield, then shuffle');
  t = t.replace(/^draw a card and create a 1\/1 white rabbit creature token\. then each opponent may draw a card and create a 1\/1 white rabbit creature token\. for each opponent who does, you draw a card and you create a 1\/1 white rabbit creature token\.?$/i, 'draw a card. create a 1/1 white Rabbit creature token');
  // Simic Ascendancy, Twenty-Toed Toad, Triskaidekaphile
  t = t.replace(/^you win the game if there are (\w+) or more counters on it or you have (\w+) or more cards in hand\.?$/i, 'if there are $1 or more counters on it or you have $2 or more cards in hand, you win the game');
  // Intellectual Offering
  t = t.replace(/^choose an opponent\. you and that player each draw (\w+) cards\. choose an opponent\. untap all nonland permanents you control and all nonland permanents that player controls\.?$/i, 'each player draws $1 cards. untap all nonland permanents');
  // Mr. Foxglove
  t = t.replace(/^draw cards equal to the number of cards in defending player's hand minus the number of cards in your hand\. if you didn't draw cards this way, you may put a creature card from your hand onto the battlefield\.?$/i, 'foxglove: draw up to their hand size, else put a creature card from your hand onto the battlefield');
  // Kalonian Hydra
  t = t.replace(/^double the number of \+1\/\+1 counters on each creature you control\.?$/i, 'double the +1/+1 counters on each creature you control');
  // Communal Brewing: "any number of target opponents each draw a card. Put an ingredient counter on this enchantment, then put an ingredient counter on it for
  // each card drawn this way." / "that creature enters with X additional +1/+1 counters on it, where X is …"
  t = t.replace(/^any number of target opponents each draw a card\. put an? (\w+) counter on this enchantment, then put an? \w+ counter on it for each card drawn this way\.?$/i, 'each opponent draws a card. put two $1 counters on this enchantment');
  // Tamiyo: "Choose up to two target creatures. Until your next turn, whenever either of those creatures deals combat damage, you draw a card."
  t = t.replace(/^choose up to two target creatures\. until your next turn, whenever either of those creatures deals combat damage, you draw a card\.?$/i, 'your two best creatures draw you a card when they deal combat damage this turn');
  // Kwain: "Each player may draw a card, then each player who drew a card this way gains 1 life."
  t = t.replace(/^each player may draw a card, then each player who drew a card this way gains (\w+) life\.?$/i, 'each player draws a card and gains $1 life');
  // Jolrael: "Until end of turn, creatures you control have base power and toughness X/X, where X is the number of cards in your hand."
  t = t.replace(/^until end of turn, creatures you control have base power and toughness (?:x\/x|\d+\/\d+), where x is the number of cards in your hand\.?$/i, 'creatures you control are X/X until end of turn by your hand');
  t = t.replace(/^until end of turn, creatures you control have base power and toughness (\d+)\/\d+\.?$/i, 'creatures you control are X/X until end of turn by your hand');
  return t;
}
// Edge of Eternities precons' wordings, read as ones runEffect does.
function settleSpace(t) {
  // Depthshaker Titan: "any number of target noncreature artifacts you control become 3/3 artifact creatures. Sacrifice them at the beginning of the next
  // end step." (its tokens: Treasures, Thopters and the like)
  t = t.replace(/^any number of target noncreature artifacts you control become (\d+)\/(\d+) artifact creatures\. sacrifice them at the beginning of the next end step\.?$/i,
    'each noncreature artifact token you control becomes a $1/$2 artifact creature until end of turn and is sacrificed at the next end step');
  // Experimental Augury: "Look at the top three cards of your library. Put one of them into your hand and the rest on the bottom of your library in any order. Proliferate."
  t = t.replace(/^look at the top (\w+) cards of your library\. put (\w+) of them into your hand and the rest on the bottom of your library in any order\. proliferate\.?$/i, 'dig $1 for up to $2 cards. proliferate.');
  // Wake the Past
  t = t.replace(/^return all (\w+) cards from your graveyard to the battlefield\. they gain haste until end of turn\.?$/i, 'return all $1 cards from your graveyard to the battlefield with haste');
  // Ripples of Potential: "Proliferate, then choose any number of permanents you control that had a counter put on them this way. Those permanents phase
  // out." (proliferates; nothing of yours is phased out)
  t = t.replace(/^proliferate, then choose any number of permanents you control that had a counter put on them this way\. those permanents phase out\.?$/i, 'proliferate');
  // Inspirit, Flagship Vessel: "put your choice of a +1/+1 counter or two charge counters on up to one other target artifact"
  t = t.replace(/^put your choice of a \+1\/\+1 counter or two charge counters on up to one other target artifact\.?$/i, 'put a +1/+1 counter on another artifact creature you control or two charge counters on another artifact you control');
  // Threefold Thunderhulk: "create a number of 1/1 colorless Gnome artifact creature tokens equal to its power"
  t = t.replace(/^create a number of (\d+\/\d+ [a-z ]+? creature tokens) equal to its power\.?$/i, 'create X $1, where X is its power');
  // Pest Infestation: "Create twice X 1/1 black and green Pest creature tokens …" (X filled in)
  t = t.replace(/\bcreate twice (\d+) /i, (all, n) => `create ${2 * Number(n)} `);
  // Planetary Annihilation: "Each player chooses six lands they control, then sacrifices the rest."
  t = t.replace(/^each player chooses (\w+) lands they control, then sacrifices the rest\./i, 'each player keeps $1 lands and sacrifices the rest.');
  // Szarel: "put a number of +1/+1 counters equal to Szarel's power on up to one other target creature"
  t = t.replace(/^put a number of ([\w+/-]+) counters equal to (?:this creature|[^']+?)'s power on (.+?)\.?$/i, 'put X $1 counters on $2, where X is its power').replace(/ on up to one other target creature, where x is its power$/i, ' on another target creature, where X is its power');
  // Loamcrafter Faun: "you may discard one or more land cards. When you do, return up to that many target nonland permanent cards from your graveyard to
  // your hand."
  t = t.replace(/^(?:you may )?discard one or more land cards\. when you do, return up to that many target nonland permanent cards from your graveyard to your hand\.?$/i,
    'discard lands to return as many nonland permanent cards from your graveyard to your hand');
  // Juri: "it deals damage equal to its power to any target" (filled in as it dies)
  t = t.replace(/\b(it|this creature) deals damage equal to (\d+) to /i, '$1 deals $2 damage to ');
  // Escape to the Wilds: "You may play cards exiled this way until the end of your next turn."
  t = t.replace(/^(exile the top \w+ cards of your library)\. you may play cards exiled this way until the end of your next turn\./i, '$1. until the end of your next turn, you may play those cards.');
  // Moraug: "if it's your main phase, there's an additional combat phase after this phase. At the beginning of that combat, untap all creatures you control."
  t = t.replace(/^if it's your main phase, there's an additional combat phase after this phase\. at the beginning of that combat, untap all creatures you control\.?$/i,
    'untap all creatures you control. after this phase, there is an additional combat phase');
  // Sprouting Goblin: "a land card with a basic land type" (a basic land)
  t = t.replace(/\bsearch your library for a land card with a basic land type, reveal it, put it into your hand\b/i, 'search your library for a basic land card, reveal it, put it into your hand');
  // Scouring Swarm: "create a tapped token that's a copy of this creature if seven or more land cards are in your graveyard. Otherwise, create a tapped 1/1
  // black Insect creature token with flying."
  t = t.replace(/^create a tapped token that's a copy of this creature if (\w+) or more land cards are in your graveyard\. otherwise, create a tapped (\d+\/\d+ [a-z ]+? creature token with [a-z]+)\.?$/i,
    'a tapped copy of this creature with $1 land cards in your graveyard, else a tapped $2');
  // Baloth Prime: "create a tapped 4/4 green Beast creature token and untap this creature"
  t = t.replace(/^(create a tapped .+? creature token) and untap this creature\.?$/i, '$1. untap this creature');
  // Windgrace's Judgment: "For any number of opponents, destroy target nonland permanent that player controls."
  t = t.replace(/^for any number of opponents, destroy target nonland permanent that player controls\.?$/i, 'destroy target nonland permanent an opponent controls');
  // Braids, Arisen Nightmare: "you may sacrifice an artifact, creature, enchantment, land, or planeswalker. If you do, each opponent may sacrifice …"
  // (or settleIfYouDo's "… to do "…"" of it)
  t = t.replace(/^(?:you may )?sacrifice an artifact, creature, enchantment, land, or planeswalker(?:\. if you do, | to do ")each opponent may sacrifice a permanent of their choice that shares a card type with it\. for each opponent who doesn't, that player loses (\w+) life and you draw a card"?\.?$/i,
    'sacrifice a permanent for each opponent to match by type, or lose $1 life while you draw');
  // Eumidian Wastewaker: "you and defending player each discard a card or sacrifice a permanent. You draw a card for each land card put into a graveyard this way."
  t = t.replace(/^you and defending player each discard a card or sacrifice a permanent\. you draw a card for each land card put into a graveyard this way\.?$/i, 'each player discards a card or sacrifices a permanent, drawing you a card for each land');
  // Emry, Lurker of the Loch: "Choose target artifact card in your graveyard. You may cast that card this turn."
  t = t.replace(/^choose target artifact card in your graveyard\. you may cast that card this turn\.?$/i, 'you may cast your best artifact card from your graveyard this turn');
  // Deepglow Skate: "double the number of each kind of counter on any number of target permanents" (yours: The Thing's)
  t = t.replace(/^double the number of each kind of counter on any number of target permanents\.?$/i, 'double the number of each kind of counter on any number of target permanents you control');
  return t;
}
// Eternal Might (Aetherdrift's Zombie precon) wordings, read as ones runEffect does.
function settleZombies(t) {
  // Corpse Augur: "you draw X cards and you lose X life, where X is the number of creature cards in target player's graveyard"
  t = t.replace(/^you draw x cards and you lose x life, where x is the number of creature cards in target player's graveyard\.?$/i, "draw cards and lose life by the creature cards in a player's graveyard");
  // Champion of Wits: "you may draw cards equal to its power. If you do, discard two cards."
  t = t.replace(/^(?:you may )?draw cards equal to its power\. if you do, discard (\w+) cards\.?$/i, 'draw cards equal to its power, discarding $1');
  // Gate to the Afterlife: "you gain 1 life. Then you may draw a card. If you do, discard a card." / "Search your graveyard, hand, and/or library for a
  // card named God-Pharaoh's Gift and put it onto the battlefield. If you search your library this way, shuffle."
  t = t.replace(/^you gain (\w+) life\. then you may draw a card\. if you do, discard a card\.?$/i, 'you gain $1 life. draw a card, then discard a card');
  t = t.replace(/^search your graveyard, hand, and\/or library for a card named (.+?) and put it onto the battlefield\. if you search your library this way, shuffle\.?/i, 'put a card named $1 from your graveyard, hand, or library onto the battlefield.');
  // Damn: "Destroy target creature. A creature destroyed this way can't be regenerated."
  t = t.replace(/\. a creature destroyed this way can't be regenerated\b/i, ". it can't be regenerated");
  // Dread Summons: "Each player mills X cards. For each creature card put into a graveyard this way, you create a tapped 2/2 black Zombie creature token."
  t = t.replace(/^each player mills (\w+) cards\. for each creature card put into a graveyard this way, you create a tapped 2\/2 black zombie creature token\.?$/i, 'each player mills $1 cards, a tapped 2/2 black Zombie for you for each creature card milled');
  // Gempalm Polluter: "you may have target player lose life equal to the number of Zombies on the battlefield"
  t = t.replace(/^(?:you may )?have target player lose life equal to the number of (\w+?)s on the battlefield\.?$/i, 'each opponent loses 1 life for each $1 on the battlefield');
  // Forgotten Creation: "you may discard all the cards in your hand. If you do, draw that many cards."
  t = t.replace(/^(?:you may )?discard all the cards in your hand\. if you do, draw that many cards\.?$/i, 'wheel your hand for as many cards');
  // The Scarab God, God-Pharaoh's Gift, Lazotep Quarry-style: a 4/4 black Zombie token copy of a creature card from a graveyard
  t = t.replace(/^exile target creature card from a graveyard\. create a token that's a copy of it, except it's a 4\/4 black zombie\.?$/i, 'zombify the best creature card from a graveyard');
  t = t.replace(/^(?:you may )?exile a creature card from your graveyard\. if you do, create a token that's a copy of that card, except it's a 4\/4 black zombie\. it gains haste until end of turn\.?$/i, 'zombify the best creature card from your graveyard with haste');
  // Liliana, Death's Majesty: "That creature is a black Zombie in addition to its other colors and types."
  t = t.replace(/^(return target creature card from your graveyard to the battlefield)\. that creature is a black zombie in addition to its other colors and types\.?$/i, '$1 as a black Zombie');
  return t;
}
// Energy's wordings ({E}), read as ones runEffect does: "you get N energy", "you get energy equal to …", "pay energy N to do "…"",
// "pay any energy to do "…"" (you pay all you have; "that many" and X are what was paid).
function settleEnergy(t) {
  // Saheeli, Radiant Creator: "create a token that's a copy of target permanent you control, except it's a 5/5 artifact creature in addition to its
  // other types and has haste. Sacrifice it at the beginning of the next end step." (targetEffect's copy as a 5/5 artifact creature with haste, and
  // its sacAtEnd; a nonlegendary one: a legendary copy would only die to the legend rule)
  t = t.replace(/\bcreate a token that's a copy of target permanent you control, except it's a (\d+)\/(\d+) artifact creature in addition to its other types and has haste(\. sacrifice it at the beginning of the next end step)?/i,
    (all, p, q, sac) => `create a token that's a copy of target nonlegendary permanent you control as a ${p}/${q} artifact creature with haste${sac ? '. at the beginning of the next end step, sacrifice them' : ''}`);
  // Pia Nalaar: "create an X/X colorless Vehicle artifact token named Nalaar Aetherjet with flying and crew 2" (read as an artifact creature: no crew needed)
  t = t.replace(/\bcreate an? (\w+\/\w+) colorless vehicle artifact token named .+? with flying and crew \d+\b/i, 'create an $1 colorless Vehicle artifact creature token with flying');
  // Saheeli, Sublime Artificer: "Target artifact you control becomes a copy of another target artifact or creature you control until end of turn,
  // except it's an artifact in addition to its other types." (your least valuable artifact copies your best one)
  t = t.replace(/^target artifact you control becomes a copy of another target artifact or creature you control until end of turn, except it's an artifact in addition to its other types\.?$/i,
    'your weakest artifact becomes a copy of target artifact or creature you control until end of turn');
  // Disallow: "Counter target spell, activated ability, or triggered ability." (spells; abilities aren't kept to counter)
  t = t.replace(/^counter target spell, activated ability, or triggered ability\.?$/i, 'Counter target spell.');
  // Midnight Clock: "shuffle your hand and graveyard into your library, then draw seven cards. Exile this artifact."
  t = t.replace(/^shuffle your hand and graveyard into your library, then draw seven cards\. exile this artifact\.?$/i, 'shuffle your hand and graveyard into your library. draw seven cards. exile this artifact');
  // Combustible Gearhulk: "target opponent may have you draw three cards. If the player doesn't, you mill three cards, then this creature deals
  // damage to that player equal to the total mana value of those cards."
  t = t.replace(/^target opponent may have you draw three cards\. if the player doesn't, you mill three cards, then (?:this creature|.+?) deals damage to that player equal to the total mana value of those cards\.?$/i,
    'target opponent chooses: you draw three cards, or you mill three cards and deal their total mana value to them');
  // Confiscation Coup: "Choose target artifact or creature. You get {E}{E}{E}{E}, then you may pay an amount of {E} equal to that permanent's mana value.
  // If you do, gain control of it."
  t = t.replace(/^choose target (artifact or creature)\. you get ((?:\{E\}\s*)+), then you may pay an amount of \{E\}\s*equal to that permanent's mana value\. if you do, gain control of it\.?$/i,
    (all, what, e) => `you get ${e.match(/\{E\}/gi).length} energy. gain control of target ${what} by paying energy equal to its mana value`);
  // Lightning Runner: "you get {E}{E}, then you may pay eight {E}. If you pay, untap all creatures you control, and after this phase, there is an
  // additional combat phase."
  t = t.replace(/\byou get ((?:\{E\}\s*)+),? then /i, (all, e) => `you get ${e.match(/\{E\}/gi).length} energy. `);
  t = t.replace(/\b(?:then )?you may pay (\w+) \{E\}\s*\. if you (?:pay|do), (.+?)\.?$/i, (all, n, rest) => `pay energy ${toNumber(n)} to do "${rest.replace(/, and after this phase, /i, '. after this phase, ')}"`);
  // Pia Nalaar, Territorial Aetherkite, Rampaging Aetherhood: "you may pay one or more {E}. If you do (When you do), …" (X, that many, that much: the
  // energy paid)
  t = t.replace(/\b(?:then )?(?:you may )?pay one or more \{E\}\s*\. (?:if|when) you do, (.+?)\.?$/i, (all, rest) => `pay any energy to do "${rest.replace(/,? where x is the amount of \{E\}\s*paid this way/i, '')}"`);
  // Saheeli, Radiant Creator: "you may pay {E}{E}{E}. When you do, …" (settleIfYouDo has made it "you may pay {E}{E}{E} to do "…"")
  t = t.replace(/^(?:you may )?pay ((?:\{E\}\s*)+) to do "(.+)"$/i, (all, e, rest) => `pay energy ${e.match(/\{E\}/gi).length} to do "${rest}"`);
  // "you get an amount of {E} equal to …" (Peema Aether-Seer, Rampaging Aetherhood, Aetherflux Conduit), "you get {E} for each …" (Aetherwind
  // Basker), "you get six {E}" (Aethertide Whale), "you get that many {E}" (Peema Trailblazer, filled in)
  t = t.replace(/\byou get (?:an amount of )?\{E\}\s*equal to (.+?)(?=\.(?:\s|$)|$)/i, 'you get energy equal to $1');
  t = t.replace(/\byou get \{E\}\s*for each (.+?)(?=\.(?:\s|$)|$)/i, 'you get 1 energy for each $1');
  t = t.replace(/\byou get (\w+) \{E\}/i, 'you get $1 energy');
  // Aetherworks Marvel: "Look at the top six cards of your library. You may cast a spell from among them without paying its mana cost. Put the rest on
  // the bottom of your library in a random order."
  t = t.replace(/^look at the top (\w+) cards of your library\. you may cast a spell from among them without paying its mana cost\. put the rest on the bottom of your library in a random order\.?$/i,
    'cast the best spell among the top $1 cards of your library for free');
  return t;
}
// The "Wolfies" deck's wordings (archidekt.com/decks/27811522), read as ones runEffect does.
function settleWolves(t) {
  // Hollowhenge Overlord: "for each creature you control that's a Wolf or a Werewolf, create a 2/2 green Wolf creature token"
  t = t.replace(/^for each creature you control that's an? (\w+) or an? (\w+), (create .+? token)\.?$/i, '$3 for each $1 or $2 you control');
  // Spirit of the Hunt: "each other creature you control that's a Wolf or a Werewolf gets +0/+3 until end of turn"
  t = t.replace(/^each other creature you control that's an? (\w+) or an? (\w+) gets ([+-]\d+\/[+-]\d+) until end of turn\.?$/i, 'other $1s and $2s you control get $3 until end of turn');
  // Wargling: "until end of turn, this creature gets +1/+0 and creatures you control gain trample"
  t = t.replace(/^until end of turn, this creature gets ([+-]\d+\/[+-]\d+) and creatures you control gain ([a-z ]+?)\.?$/i, 'this creature gets $1 until end of turn. creatures you control gain $2 until end of turn');
  // Gnashing of Teeth: "Creatures target player controls get -1/-1 until end of turn." (the opponent's)
  t = t.replace(/^creatures target player controls get (-\d+\/-\d+) until end of turn\.?$/i, 'creatures your opponents control get $1 until end of turn');
  // Predator's Howl: "Create a 2/2 green Wolf creature token. Morbid — Create three 2/2 green Wolf creature tokens instead if a creature died this turn."
  t = t.replace(/^(create an? .+? creature token)\.\s+(?:morbid — )?(create .+? creature tokens) instead if a creature died this turn\.?$/i, 'if no creature died this turn, $1. if a creature died this turn, $2');
  // Zimone, Quandrix Prodigy: "Draw a card. If you control eight or more lands, draw two cards instead." (the second card on its own)
  t = t.replace(/^draw a card\. if ([^,.]+), draw two cards instead\.?$/i, 'draw a card. if $1, draw a card');
  // Primal Witchstalker: "mill four cards. When you do, return target land card …"
  t = t.replace(/^(mill \w+ cards?)\. when you do, /i, '$1. ');
  // Sarulf: "if Sarulf has one or more +1/+1 counters on it, you may remove all of them. If you do, exile each other nonland permanent with mana
  // value less than or equal to the number of counters removed this way."
  t = t.replace(/^if (.+?) has one or more ([\w+/-]+) counters on it, you may remove all of them\. if you do, exile each other nonland permanent with mana value less than or equal to the number of counters removed this way\.?$/i,
    'you may remove all $2 counters from this creature to exile each other nonland permanent with mana value up to that many');
  // Moonlight Hunt: "Choose target creature you don't control. Each creature you control that's a Wolf or a Werewolf deals damage equal to its power to that creature."
  t = t.replace(/^choose target creature you don't control\. each creature you control that's an? (\w+) or an? (\w+) deals damage equal to its power to that creature\.?$/i,
    "$1s and $2s you control deal damage equal to their power to target creature you don't control");
  // Master of the Wild Hunt: "Tap all untapped Wolf creatures you control. Each Wolf tapped this way deals damage equal to its power to target creature.
  // That creature deals damage equal to its power divided as its controller chooses among any number of those Wolves."
  t = t.replace(/^tap all untapped (\w+) creatures you control\. each \w+ tapped this way deals damage equal to its power to target creature\. that creature deals damage equal to its power divided as its controller chooses among any number of those \w+\.?$/i,
    'tap your untapped $1s to fight target creature');
  // Cemetery Prowler: "exile a card from a graveyard" (kept with it)
  t = t.replace(/^exile a card from a graveyard\.?$/i, 'exile a card from a graveyard with this creature');
  return t;
}
// The Tarkir: Dragonstorm precons' wordings, read as ones runEffect does.
function settleTdc(t) {
  // Baldin: "up to one hundred target creatures each get +0/+X until end of turn, where X is the number of cards in your hand" (yours)
  t = t.replace(/^up to one hundred target creatures each get \+0\/\+x until end of turn, where x is (.+?)\.?$/i, 'creatures you control get +0/+X until end of turn, where X is $1');
  // Will of the Abzan: "Any number of target opponents each sacrifice a creature with the greatest power among creatures that player controls and lose 3 life."
  t = t.replace(/^any number of target opponents each sacrifice a creature with the greatest power among creatures that player controls and lose (\w+) life\.?$/i,
    'target opponent sacrifices a creature with the greatest power among creatures they control. each opponent loses $1 life');
  // Felothar: "Draw cards equal to the sacrificed creature's toughness, then discard cards equal to its power."
  t = t.replace(/^draw cards equal to the sacrificed creature's toughness, then discard cards equal to its power\.?$/i, "draw and discard by the sacrificed creature's toughness and power");
  // Betor: "put a number of +1/+1 counters on up to one other target creature you control equal to the amount of life you gained this turn.
  // Return up to one target creature card with mana value less than or equal to the amount of life you lost this turn from your graveyard to the battlefield."
  t = t.replace(/\bput a number of ([\w+/-]+) counters on up to one other target creature you control equal to the amount of life you gained this turn\b/i,
    'put X $1 counters on another target creature you control, where X is the amount of life you gained this turn');
  t = t.replace(/\breturn up to one target creature card with mana value less than or equal to the amount of life you lost this turn from your graveyard to the battlefield\b/i,
    'return up to one target creature card with mana value X or less from your graveyard to the battlefield, where X is the amount of life you lost this turn');
  // Velomachus Lorehold: "look at the top seven cards of your library. You may cast an instant or sorcery spell with mana value less than or
  // equal to Velomachus Lorehold's power from among them without paying its mana cost. Put the rest on the bottom …" (fillWhereX: its power)
  t = t.replace(/^look at the top (\w+) cards of your library\. you may cast an instant or sorcery spell with mana value less than or equal to (.+?)'s power from among them without paying its mana cost\. put the rest on the bottom of your library in a random order\.?$/i,
    "cast an instant or sorcery card with mana value less than or equal to $2's power from the top $1 cards for free, the rest on the bottom");
  // Prismari Command, Compulsive Research: "Target player draws two cards, then discards two cards." (you)
  t = t.replace(/\btarget player draws (\w+) cards?, then discards (\w+) cards?\b/i, 'draw $1 cards, then discard $2 cards');
  t = t.replace(/^target player draws (\w+) cards\. then that player discards (\w+) cards unless they discard a land card\.?$/i, 'draw $1 cards. discard $2 cards unless you discard a land card');
  // Baral and Kari Zev: "you may cast a spell with lesser mana value that shares a card type with it from your hand without paying its mana
  // cost. If you don't, create First Mate Ragavan, a legendary 2/1 red Monkey Pirate creature token. It gains haste until end of turn."
  t = t.replace(/^(?:you may )?cast a spell with lesser mana value that shares a card type with it from your hand without paying its mana cost\. if you don't, create (.+?), a legendary (\d+\/\d+ .+? creature token)\. it gains haste until end of turn\.?$/i,
    'cast a smaller spell of the same type from your hand for free, or else create a $2 with haste');
  // Shiko and Narset (flurry): "copy that spell if it targets a permanent or player, and you may choose new targets for the copy. If you don't copy a spell this way, draw a card."
  t = t.replace(/^copy that spell if it targets a permanent or player, and you may choose new targets for the copy\. if you don't copy a spell this way, draw a card\.?$/i, 'copy that spell if it targets, or else draw a card');
  // Transforming Flourish: "If that permanent is destroyed this way, its controller exiles cards from the top of their library until they exile a
  // nonland card, then they may cast that card without paying its mana cost." (applyTarget's polymorph)
  t = t.replace(/\. if that permanent is destroyed this way, its controller exiles cards from the top of their library until they exile a nonland card, then they may cast that card without paying its mana cost\b/i,
    '. its controller casts the first nonland card from the top of their library for free');
  // Manaform Hellkite: "where X is the amount of mana spent to cast that spell" (its mana value here)
  t = t.replace(/\bwhere x is the amount of mana spent to cast that spell\b/i, "where X is that spell's mana value");
  // Transcendent Dragon: "counter target spell. If that spell is countered this way, exile it instead of putting it into its owner's graveyard,
  // then you may cast it without paying its mana cost."
  t = t.replace(/(^|, )counter target spell\. if that spell is countered this way, exile it instead of putting it into its owner's graveyard, then you may cast it without paying its mana cost\.?$/i,
    "$1counter the opponent's waiting spell into your exile to cast for free");
  // Mardu Surge. Legion Warboss, Loyal Apprentice: "That token gains haste until end of turn and attacks this combat if able."
  t = t.replace(/\bthat token gains haste until end of turn and attacks this combat if able\b/i, 'that token gains haste until end of turn');
  // Zurgo: "draw a card if it was attacking. Otherwise, each opponent loses 1 life." (the token that left: ctx.leftCard)
  t = t.replace(/^draw a card if it was attacking\. otherwise, each opponent loses (\w+) life\.?$/i, 'draw a card if the token was attacking, or else each opponent loses $1 life');
  // Eliminate the Competition, Bitter Triumph: "As an additional cost to cast this spell, …" (paid as it resolves here)
  t = t.replace(/^as an additional cost to cast this spell, sacrifice x creatures\. destroy x target creatures\.?$/i, 'sacrifice any number of creatures to destroy that many target creatures');
  t = t.replace(/^as an additional cost to cast this spell, discard a card or pay (\w+) life\.\s*/i, 'discard a card or pay $1 life. ');
  // Adeline, Ainok Strike Leader: "for each opponent, create a 1/1 … token that's tapped and attacking that player (or a planeswalker they control)"
  t = t.replace(/^for each opponent, (create an? .+? creature token that's tapped and attacking) that player(?: or a planeswalker they control)?\.?$/i, '$1');
  // Tempt with Vengeance: "Each opponent may create X … For each opponent who does, create X …" (the other player declines)
  t = t.replace(/\.\s*each opponent may create [^.]+\. for each opponent who does, create [^.]+\.?$/i, '');
  // Neriv: "exile a number of cards from the top of your library equal to the number of differently named tokens you control. During any turn you
  // attacked with a commander, you may play those cards."
  t = t.replace(/^exile a number of cards from the top of your library equal to the number of differently named tokens you control\. during any turn you attacked with a commander, you may play those cards\.?$/i,
    'exile a card from the top of your library for each differently named token you control, playable this turn');
  // Within Range: "each opponent loses life equal to the number of creatures attacking them"
  t = t.replace(/^each opponent loses life equal to the number of creatures attacking them\.?$/i, 'each opponent loses life equal to the number of attacking creatures you control');
  // Kaya, Geist Hunter's −2: "Until end of turn, if one or more tokens would be created under your control, twice that many of those tokens are created instead."
  t = t.replace(/^until end of turn, if one or more tokens would be created under your control, twice that many of those tokens are created instead\.?$/i, 'double the tokens you create this turn');
  // Gix: "Exile the top X cards of target opponent's library. You may play lands and cast spells from among cards exiled this way without paying their mana costs."
  t = t.replace(/^exile the top (\w+) cards of target opponent's library\. you may play lands and cast spells from among cards exiled this way without paying their mana costs\.?$/i,
    "exile the top $1 cards of the opponent's library for you to play for free");
  // Sultai Arisen. Meren: "choose target creature card in your graveyard. If that card's mana value is less than or equal to the number of experience
  // counters you have, return it to the battlefield. Otherwise, put it into your hand."
  t = t.replace(/^choose target creature card in your graveyard\. if that card's mana value is less than or equal to the number of experience counters you have, return it to the battlefield\. otherwise, put it into your hand\.?$/i,
    'return a creature card from your graveyard by your experience');
  // Afterlife from the Loam: "For each player, choose up to one target creature card in that player's graveyard. Put those cards onto the
  // battlefield under your control. They're Zombies in addition to their other types."
  t = t.replace(/^for each player, choose up to one target creature card in that player's graveyard\. put those cards onto the battlefield under your control\. they're zombies in addition to their other types\.?/i,
    "put up to one target creature card from your graveyard onto the battlefield. put up to one target creature card from an opponent's graveyard onto the battlefield under your control.");
  // Victimize: "Choose two target creature cards in your graveyard. Sacrifice a creature. If you do, return the chosen cards to the battlefield tapped."
  t = t.replace(/^choose two target creature cards in your graveyard\. sacrifice a creature\. if you do, return the chosen cards to the battlefield tapped\.?$/i,
    'you may sacrifice a creature to do "return two target creature cards from your graveyard to the battlefield tapped"');
  // Consuming Aberration: "each opponent reveals cards from the top of their library until they reveal a land card, then puts those cards into their graveyard"
  t = t.replace(/^each opponent reveals cards from the top of their library until they reveal a land card, then puts those cards into their graveyard\.?$/i, 'each opponent mills until they mill a land card');
  // Disciple of Bolas: "sacrifice another creature. You gain X life and draw X cards, where X is that creature's power."
  t = t.replace(/^sacrifice another creature\. you gain x life and draw x cards, where x is that creature's power\.?$/i, 'sacrifice another creature for life and cards equal to its power');
  // Grisly Salvage, Satyr Wayfinder, Shigeki: "Reveal the top five cards of your library. You may put a creature or land card from among them into
  // your hand (onto the battlefield tapped). Put the rest into your graveyard."
  t = t.replace(/^reveal the top (\w+) cards of your library\. you may put an? ([^.]+?) card from among them (into your hand|onto the battlefield tapped)\. put the rest into your graveyard\.?$/i,
    'dig the top $1 cards: a $2 card $3, the rest into your graveyard');
  // Diviner of Mist: "You may cast an instant or sorcery spell from your graveyard with mana value 4 or less without paying its mana cost. If that
  // spell would be put into your graveyard, exile it instead."
  t = t.replace(/\byou may cast an instant or sorcery spell from your graveyard with mana value (\d+) or less without paying its mana cost\. if that spell would be put into your graveyard, exile it instead\b/i,
    'cast an instant or sorcery card with mana value $1 or less from your graveyard for free, exiled after');
  // Necromantic Selection: "Destroy all creatures, then return a creature card put into a graveyard this way to the battlefield under your control.
  // It's a black Zombie in addition to its other colors and types."
  t = t.replace(/^destroy all creatures, then return a creature card put into a graveyard this way to the battlefield under your control\. it's a black zombie in addition to its other colors and types\./i,
    'destroy all creatures. return the best creature card destroyed this way to the battlefield under your control.');
  // Dauthi Voidwalker: "Choose an exiled card an opponent owns with a void counter on it. You may play it this turn without paying its mana cost."
  t = t.replace(/^choose an exiled card an opponent owns with a void counter on it\. you may play it this turn without paying its mana cost\.?$/i, "play an opponent's card with a void counter for free this turn");
  // Temur Roar. Territorial Hellkite: "choose an opponent at random that this creature didn't attack during your last combat. This creature
  // attacks that player this combat if able. If you can't choose an opponent this way, tap this creature." (one opponent: every other turn)
  t = t.replace(/^choose an opponent at random that this creature didn't attack during your last combat\. this creature attacks that player this combat if able\. if you can't choose an opponent this way, tap this creature\.?$/i,
    "this creature attacks this combat if able unless it attacked in your last combat, or else tap it");
  // Frontier Siege (Dragons): "you may have it fight target creature you don't control"
  t = t.replace(/^(?:you may )?have it fight target creature you don't control\.?$/i, 'this creature fights target creature you don\'t control'); // (ctx.self: the creature that entered)
  // Zenith Festival: "Exile the top X cards of your library. You may play them until the end of your next turn."
  t = t.replace(/^exile the top (\w+) cards of your library\. you may play them until the end of your next turn\.?$/i, 'exile the top $1 cards of your library to play until the end of your next turn');
  // Ureni: "look at the top eight cards of your library. You may put a Dragon creature card from among them onto the battlefield. Put the rest on the bottom …"
  t = t.replace(/^look at the top (\w+) cards of your library\. you may put an? (.+?) card from among them onto the battlefield\. put the rest on the bottom of your library in a random order\.?$/i,
    'dig the top $1 cards for a $2 card onto the battlefield, the rest on the bottom');
  // Verix Bladewing, Baral and Kari Zev: "create Karox Bladewing, a legendary 4/4 red Dragon creature token with flying" (the token, by its kind)
  t = t.replace(/\bcreate (?:[A-Z][^,.]*), a legendary (\d+\/\d+ [^.]+? creature token(?: with [a-z, ]+)?)/gi, 'create a $1');
  // Will of the Temur: "Target player draws cards equal to the greatest mana value among permanents you control." (you)
  t = t.replace(/^target player draws cards equal to the greatest mana value among permanents you control\.?$/i, 'draw X cards, where X is the greatest mana value among permanents you control');
  // Will of the Temur: "Create a token that's a copy of target permanent, except it's a 4/4 Dragon creature with flying in addition to its other types."
  t = t.replace(/^create a token that's a copy of target permanent, except it's a (\d+\/\d+) (\w+) creature with (\w+) in addition to its other types\.?$/i, 'create a token that\'s a copy of target permanent as a $1 $2 creature with $3');
  // Selvala's Stampede: "Starting with you, each player votes for wild or free. Reveal cards from the top of your library until you reveal a creature
  // card for each wild vote. Put those creature cards onto the battlefield, then shuffle the rest into your library. You may put a permanent card
  // from your hand onto the battlefield for each free vote."
  t = t.replace(/^starting with you, each player votes for (\w+) or (\w+)\. reveal cards from the top of your library until you reveal a creature card for each \1 vote\. put those creature cards onto the battlefield, then shuffle the rest into your library\. you may put a permanent card from your hand onto the battlefield for each \2 vote\.?$/i,
    'council\'s dilemma: "$1" or "$2", each "reveal cards from the top of your library until you reveal a creature card. put that card onto the battlefield and the rest on the bottom of your library in a random order", each "you may put a permanent card from your hand onto the battlefield"');
  // Hellkite Courser: "… onto the battlefield. It gains haste. Return it to the command zone at the beginning of the next end step."
  t = t.replace(/\bit gains haste\. return it to the command zone at the beginning of the next end step\b/i, 'the commander gains haste until it returns to the command zone at the next end step');
  // Kotis: "if one or more of them entered from a graveyard or was cast from a graveyard, put two +1/+1 counters on Kotis" (creatureEntered)
  // Colfenor's Urn: "if three or more cards have been exiled with this artifact, sacrifice it. If you do, return those cards to the battlefield under their owner's control."
  t = t.replace(/^if (\w+) or more cards have been exiled with this artifact, sacrifice it\. if you do, return those cards to the battlefield under their owner's control\.?$/i,
    'sacrifice this artifact for the cards exiled with it once there are $1');
  return t;
}
// The Lord of the Rings precons' wordings, read as ones runEffect does.
function settleLotr(t) {
  // Will of the council (Plea for Power, Sail into the West, Galadriel): "Starting with you, each player votes for time or knowledge. If time gets
  // more votes, …. If knowledge gets more votes or the vote is tied, …." Council's dilemma (Travel Through Caradhras): "… For each Redhorn Pass
  // vote, …. For each Mines of Moria vote, …." (councilVote; the quotes keep each part whole)
  t = t.replace(/\beach player may discard their hand and draw (\w+) cards\b/i, 'each player may wheel into $1 cards');
  t = t.replace(/\bsearch your library for a basic land card and put it onto the battlefield tapped\. if you search your library this way, shuffle\b/i,
    'search your library for a basic land card, put it onto the battlefield tapped, then shuffle');
  t = t.replace(/(^|, )starting with you, each player votes for (.+?) or (.+?)\. if \2 gets more votes, (.+?)\. if \3 gets more votes or the vote is tied, (.+?)\.?$/i,
    (all, pre, a, b, x, y) => `${pre}will of the council: "${a}" or "${b}", "${x}" else "${y}"`);
  t = t.replace(/(^|, )starting with you, each player votes for (.+?) or (.+?)\. for each \2 vote, (.+?)\. for each \3 vote, (.+?)(?=\.\s|\.?$)/i,
    (all, pre, a, b, x, y) => `${pre}council's dilemma: "${a}" or "${b}", each "${x}", each "${y}"`);
  // Secret council (Círdan, Elrond, Trap the Trespassers): see the "secret council" effects.
  t = t.replace(/^each player secretly votes for a player, then those votes are revealed\. each player draws a card for each vote they received\. each player who received no votes may put a permanent card from their hand onto the battlefield\.?$/i,
    'secret council: each player votes for a player');
  t = t.replace(/^each player secretly votes for fellowship or aid, then those votes are revealed\..*$/i, 'secret council: fellowship or aid');
  t = t.replace(/^each player secretly votes for a creature you don't control, then those votes are revealed\. for each creature with one or more votes, put that many stun counters on it, then tap it\.?$/i,
    "secret council: each player votes for a creature you don't control");
  // Elven Farsight: "then you may reveal the top card of your library. If a creature card is revealed this way, draw a card."
  t = t.replace(/\byou may reveal the top card of your library\. if an? (\w+) card is revealed this way, draw a card\b/i, 'draw a card if the top card of your library is a $1 card');
  // Windswift Slice: "… equal to the amount of excess damage dealt this way" (as Goblin Negotiation's)
  t = t.replace(/\bexcess damage dealt this way\b/i, 'excess damage dealt to that creature this way');
  // Song of Eärendil: "Create a Treasure token and a 2/2 blue Bird creature token with flying."
  t = t.replace(/^create an? (\w+) token and (an? .+? creature tokens?.*)$/i, 'create a $1 token. create $2');
  // Inscription of Abundance: "Target player gains X life, where X is the greatest power among creatures they control." (you)
  t = t.replace(/^target player gains x life, where x is the greatest power among creatures they control\.?$/i, 'you gain X life, where X is the greatest power among creatures you control');
  // Haldir: "Until end of turn, other Elves you control gain vigilance and get +1/+1 for each +1/+1 counter on Haldir."
  t = t.replace(/^until end of turn, (other \w+ you control) gain ([a-z ]+?) and get \+1\/\+1 for each ([\w+/-]+) counter on (.+?)\.?$/i, '$1 get +X/+X and gain $2 until end of turn, where X is the number of $3 counters on $4');
  // Colossal Whale: "you may exile target creature defending player controls until this creature leaves the battlefield" (always worth it)
  t = t.replace(/^you may (exile (?:another )?target .+? until .+? leaves the battlefield)/i, '$1');
  // Gandalf, Westward Voyager (spellCast's ctx.castSpell)
  t = t.replace(/^each opponent reveals the top card of their library\. if any of those cards shares a card type with that spell, copy that spell, you may choose new targets for the copy, and each opponent draws a card\. otherwise, you draw a card\.?$/i,
    'reveal the top card of each opponent\'s library to copy that spell');
  // Farmer Cotton: "create X 1/1 white Halfling creature tokens and X Food tokens"
  t = t.replace(/^create (x|\w+) (.+? creature tokens?) and (x|\w+) (\w+) tokens?\.?$/i, 'create $1 $2. create $3 $4 tokens');
  // Shire Shirriff: "you may sacrifice a token. When you do, exile target creature …"
  t = t.replace(/^(?:you may )?sacrifice (an? \w+)\. when you do, (.+?)\.?$/i, 'you may sacrifice $1 to do "$2"');
  // Gollum, Obsessed Stalker (combatDamage marks the player it hit)
  t = t.replace(/^each opponent dealt combat damage this game by a creature named (.+?) loses life equal to the amount of life you gained this turn\.?$/i,
    'each opponent hit by Gollum loses life equal to the life you gained this turn');
  // Motivated Pony: "attacking creatures get +1/+1 until end of turn. If a Food entered the battlefield under your control this turn, untap
  // those creatures and they get an additional +2/+2 until end of turn."
  t = t.replace(/\buntap those creatures and they get an additional \+(\d+)\/\+(\d+) until end of turn\b/i, 'untap all attacking creatures and they get +$1/+$2 until end of turn');
  // Great Oak Guardian: "creatures target player controls get +2/+2 until end of turn. Untap them." (yours)
  t = t.replace(/^creatures target player controls get ([+-]\d+\/[+-]\d+) until end of turn\. untap them\.?$/i, 'creatures you control get $1 until end of turn. untap all creatures you control');
  // Grey Host Reinforcements: "exile target player's graveyard. Put a number of +1/+1 counters on this creature equal to the number of
  // creature cards exiled this way."
  t = t.replace(/^exile target player's graveyard\. put a number of ([\w+/-]+) counters on (?:this creature|.+?) equal to the number of creature cards exiled this way\.?$/i,
    "exile target player's graveyard for $1 counters on this creature");
  // Court of Ire: "deals 2 damage to any target. If you're the monarch, it deals 7 damage instead."
  t = t.replace(/^(.+?) deals (\d+) damage to any target\. if you're the monarch, it deals (\d+) damage instead\.?$/i, "$1 deals $2 damage to any target, or $3 damage if you're the monarch");
  // Zealous Conscripts: "Untap that permanent." (as "untap that creature": FOLLOW_UP)
  t = t.replace(/\buntap that permanent\b/gi, 'untap that creature');
  // Éomer, Denethor: "target player becomes the monarch" (you)
  t = t.replace(/\btarget player becomes the monarch\b/gi, 'you become the monarch');
  // Increasing Devotion: "Create five 1/1 white Human creature tokens. If this spell was cast from a graveyard, create ten of those tokens instead."
  t = t.replace(/^create (\w+) (.+? creature tokens?)\. if this spell was cast from a graveyard, create (\w+) of those tokens instead\.?$/i,
    "if this spell wasn't cast from a graveyard, create $1 $2. if this spell was cast from a graveyard, create $3 $2");
  // Unbreakable Formation's addendum: "put a +1/+1 counter on each of those creatures and they gain vigilance until end of turn"
  t = t.replace(/\bput an? ([\w+/-]+) counter on each of those creatures and they gain\b/i, 'put a $1 counter on each creature you control and they gain');
  // Gilraen: "Exile another target creature you control. You may return that card to the battlefield under its owner's control. If you
  // don't, at the beginning of the next end step, return that card … with a vigilance counter and a lifelink counter on it." (the second)
  t = t.replace(/^exile another target creature you control\. you may return that card to the battlefield under its owner's control\. if you don't, at the beginning of the next end step, return that card to the battlefield under its owner's control with an? (\w+) counter and an? (\w+) counter on it\.?$/i,
    'flicker another creature you control until the next end step, returning with a $1 counter and a $2 counter');
  // Aragorn, King of Gondor: "up to one target creature can't block this turn. If you're the monarch, creatures can't block this turn."
  t = t.replace(/^up to one target creature can't block this turn\. if you're the monarch, creatures can't block this turn\.?$/i, "creatures can't block this turn if you're the monarch, or up to one target creature can't");
  // Flamerush Rider: "create a token that's a copy of another target attacking creature and that's tapped and attacking. Exile the token at end of combat."
  t = t.replace(/^create a token that's a copy of another target attacking creature and that's tapped and attacking\. exile the token at end of combat\.?$/i,
    'copy another attacking creature as a tapped and attacking token until end of combat');
  // The Hosts of Mordor. Grishnákh: "amass Orcs 2. When you do, until end of turn, gain control of target nonlegendary creature an opponent
  // controls with power less than or equal to the amassed Army's power. Untap that creature. It gains haste until end of turn."
  t = t.replace(/^amass (\w+) (\d+)\. when you do, until end of turn, gain control of target (.+?) with power less than or equal to the amassed army's power\. untap that creature\. it gains haste until end of turn\.?$/i,
    "amass $1 $2. borrow target $3 with power up to your army's");
  // Lidless Gaze: "Exile the top card of each player's library. Until the end of your next turn, you may play those cards, and mana of any type
  // can be spent to cast those spells."
  t = t.replace(/^exile the top card of each player's library\. until the end of your next turn, you may play those cards, and mana of any type can be spent to cast those spells\.?$/i,
    "exile the top card of each player's library to play until the end of your next turn");
  // The Black Gate: "Choose a player with the most life or tied for most life. Target creature can't be blocked by creatures that player controls
  // this turn." (with two players: unblockable when the opponent has the most life)
  t = t.replace(/^choose a player with the most life or tied for most life\. target creature can't be blocked by creatures that player controls this turn\.?$/i,
    "if an opponent has at least as much life as you, target creature you control can't be blocked this turn");
  // Forbidden Alchemy: "Look at the top four cards of your library. Put one of them into your hand and the rest into your graveyard."
  t = t.replace(/^look at the top (\w+) cards of your library\. put one of them into your hand and the rest into your graveyard\.?$/i, 'dig the top $1 cards: one into your hand, the rest into your graveyard');
  // Sauron, Lord of the Rings: "amass Orcs 5, mill five cards, then return a creature card from your graveyard to the battlefield"
  t = t.replace(/\bamass (\w+) (\d+), mill (\w+) cards, then /i, 'amass $1 $2. mill $3 cards. ');
  // Knollspine Dragon: "you may discard your hand and draw cards equal to the damage dealt to target opponent this turn"
  t = t.replace(/^(?:you may )?discard your hand and draw cards equal to the damage dealt to target opponent this turn\.?$/i, 'you may discard your hand to draw as many cards as the damage dealt to the opponent this turn');
  // Living Death
  t = t.replace(/^each player exiles all creature cards from their graveyard, then sacrifices all creatures they control, then puts all cards they exiled this way onto the battlefield\.?$/i, 'living death');
  // Summons of Saruman: "You may cast an instant or sorcery spell with mana value X or less from among them without paying its mana cost."
  t = t.replace(/\byou may cast an instant or sorcery spell with mana value (\d+|x) or less from among them without paying its mana cost\b/i, 'cast an instant or sorcery card with mana value $1 or less from among the milled cards for free');
  // Decree of Pain: "Destroy all creatures. They can't be regenerated." (destroyAll's noRegenNow)
  t = t.replace(/\bdestroy all (creatures|nonland permanents)\. they can't be regenerated\b/i, "creatures can't be regenerated now. destroy all $1"); // Child of Alara: "nonland permanents"
  // Monstrosity of the Lake: "tap all creatures your opponents control, then put a stun counter on each of those creatures"
  t = t.replace(/\btap all creatures your opponents control, then put an? (\w+) counter on each of those creatures\b/i, 'tap all creatures your opponents control with a $1 counter on each');
  // In the Darkness Bind Them: "For each opponent, gain control of up to one target creature that player controls until end of turn. Untap those
  // creatures. They gain haste until end of turn." (one opponent)
  t = t.replace(/\bfor each opponent, gain control of up to one target creature that player controls until end of turn\. untap those creatures\. they gain haste until end of turn\b/i,
    'gain control of target creature an opponent controls until end of turn. untap that creature. it gains haste until end of turn');
  // Extract from Darkness: "Then you put a creature card from a graveyard onto the battlefield under your control."
  t = t.replace(/\bthen you put an? (\w+) card from a graveyard onto the battlefield under your control\b/i, 'put target $1 card from a graveyard onto the battlefield under your control');
  // Genesis Wave: "Reveal the top X cards of your library. You may put any number of permanent cards with mana value X or less from among them
  // onto the battlefield. Then put all cards revealed this way that weren't put onto the battlefield into your graveyard."
  t = t.replace(/^reveal the top (\w+) cards of your library\. you may put any number of permanent cards with mana value \1 or less from among them onto the battlefield\. then put all cards revealed this way that weren't put onto the battlefield into your graveyard\.?$/i,
    'the top $1 cards: permanents with mana value $1 or less onto the battlefield, the rest into your graveyard');
  // Field of Ruin: "Each player searches their library for a basic land card, puts it onto the battlefield, then shuffles."
  t = t.replace(/\beach player searches their library for a basic land card, puts it onto the battlefield, then shuffles\b/i, 'each player fetches a basic land onto the battlefield');
  // Call for Aid: "Gain control of all creatures target opponent controls until end of turn. Untap those creatures. They gain haste until end of
  // turn. You can't attack that player this turn. You can't sacrifice those creatures this turn." (one opponent: you can't attack this turn)
  t = t.replace(/^gain control of all creatures target opponent controls until end of turn\. untap those creatures\. they gain haste until end of turn\. you can't attack that player this turn\. you can't sacrifice those creatures this turn\.?$/i,
    "borrow all creatures your opponents control until end of turn, but you can't attack this turn");
  // Sylvan Offering: "Choose an opponent. You and that player each create an X/X green Treefolk creature token."
  t = t.replace(/\bchoose an opponent\. you and that player each create (.+?)(?=\.\s|\.?$)/gi, 'create $1. each opponent creates $1');
  return t;
}
// "One drop legendaries?" (Child of Alara).
// "vampires" (Edgar Markov): its wordings as ones runEffect does.
function settleVampires(t) {
  // Vito, Fanatic of Aclazotz: "you gain 2 life if this is the first time this ability has resolved this turn. If it's the second time, each opponent
  // loses 2 life. If it's the third time, create a 4/3 white and black Vampire Demon creature token with flying."
  t = t.replace(/^(.+?) if this is the first time this ability has resolved this turn\. if it's the second time, (.+?)\. if it's the third time, (.+?)\.?$/i,
    'by the times this ability resolved this turn: $1; $2; $3');
  // Salt Vampire: "look at target opponent's hand. You may choose a nonland card from it. If you do, that player exiles that card, then draws a card."
  t = t.replace(/^look at target opponent's hand\. you may choose a nonland card from it\. if you do, that player exiles that card, then draws a card\.?$/i,
    'target opponent reveals their hand. you choose a nonland card from it and exile that card. each opponent draws a card');
  // All-Out Assault: "if it's your main phase, there is an additional combat phase after this phase followed by an additional main phase. When you next
  // attack this turn, untap each creature you control." (it's cast in a main phase)
  t = t.replace(/^if it's your main phase, there is an additional combat phase after this phase followed by an additional main phase\. when you next attack this turn, untap each creature you control\.?$/i,
    'after this phase, there is an additional combat phase followed by an additional main phase. untap each creature you control when you next attack this turn');
  // Mathas, Fiend Seeker: the bounty counter's "When this creature dies, each opponent draws a card and gains 2 life." (afterDeath reads the counter)
  t = t.replace(/^(put a bounty counter on target creature an opponent controls)\. for as long as that creature has a bounty counter on it, it has "when this creature dies, each opponent draws a card and gains 2 life\."\.?$/i, '$1');
  return t;
}
function settleAlara(t) {
  // Quicksilver, Brash Blur: "Put a +1/+1 counter and a double strike counter on Quicksilver." (two sentences)
  t = t.replace(/^put an? ([\w+/-]+) counter and an? ([a-z ]+?) counter on ([^.]+?)\.?$/i, 'put a $1 counter on $3. put a $2 counter on $3.');
  // Frodo's Rogue: "that player loses the game if the Ring has tempted you four or more times this game. Otherwise, the Ring tempts you." (one phrase)
  t = t.replace(/^(that player loses the game if the ring has tempted you \w+ or more times this game)\. otherwise, (the ring tempts you)\.?$/i, '$1, or else $2');
  // Stiltzkin, Moogle Merchant: "Target opponent gains control of another target permanent you control. If they do, you draw a card."
  t = t.replace(/^target opponent gains control of another target permanent you control\. if they do, you draw a card\.?$/i, 'give your least useful other permanent to target opponent, drawing a card');
  // Rick Jones, Destined Sidekick
  t = t.replace(/^mill (\w+) cards\. you may put an? (\w+) or (\w+) card from among those cards into your hand\.?$/i, 'mill $1 for a $2 or $3 card into your hand');
  // Tamiyo, Inquisitive Student: "exile Tamiyo, then return her to the battlefield transformed under her owner's control" (one phrase)
  t = t.replace(/^exile (.+?), then return (it|him|her) to the battlefield transformed under (?:its|his|her) owner's control\.?$/i, 'exile $1 and return $2 transformed');
  // Lady Octopus, Inspired Inventor: "You may cast an artifact spell from your hand with mana value less than or equal to the number of ingenuity
  // counters on Lady Octopus without paying its mana cost." (X filled in: fillWhereX)
  t = t.replace(/^(?:you may )?cast an? (\w+) spell from your hand with mana value less than or equal to (the number of [\w+/-]+ counters on [^.]+?) without paying its mana cost\.?$/i,
    'you may cast an $1 spell with mana value X or less from your hand without paying its mana cost, where X is $2.');
  // Skrelv, Defector Mite: "Choose a color. Another target creature you control gains toxic 1 and hexproof from that color until end of turn. It
  // can't be blocked by creatures of that color this turn." (the color most of the opponent's creatures are; your best other creature)
  t = t.replace(/^choose a colou?r\. another target creature you control gains toxic (\d+) and hexproof from that colou?r until end of turn\. it can't be blocked by creatures of that colou?r this turn\.?$/i,
    "another creature you control gains toxic $1, hexproof from and evasion against the opponent's main color this turn");
  // Tinybones, the Pickpocket: "you may cast target nonland permanent card from that player's graveyard, and mana of any type can be spent to
  // cast that spell."
  t = t.replace(/^(?:you may )?cast target nonland permanent card from that player's graveyard, and mana of any type can be spent to cast that spell\.?$/i,
    "take the best nonland permanent card from that player's graveyard to cast this turn, with any mana");
  // A double strike or first strike counter (Quicksilver): one word, as the counter readers take it (counterKw reads it back)
  t = t.replace(/\b(double|first) strike counter\b/gi, '$1-strike counter');
  return t;
}
// The 16–20-cards-left precons (Creative Energy … Undead Unleashed), read first: their wordings as ones runEffect does.
function settleBatch29(t, g) {
  // Satya, Aetherflux Genius: "create a tapped and attacking token that's a copy of up to one other target nontoken creature you control. You get
  // {E}{E}. At the beginning of the next end step, sacrifice that token unless you pay an amount of {E} equal to its mana value." (your best one;
  // the energy is paid at the end step when you have it)
  t = t.replace(/^create a tapped and attacking token that's a copy of up to one other target nontoken creature you control\. you get ((?:\{E\}\s*)+)\. at the beginning of the next end step, sacrifice that token unless you pay an amount of \{E\}\s*equal to its mana value\.?$/i,
    (all, e) => `you get ${e.match(/\{E\}/gi).length} energy. a tapped and attacking copy of your best other nontoken creature, kept at the next end step for energy equal to its mana value`);
  // Filigree Racer: "you may pay {E}{E}. When you do, target instant or sorcery card in your graveyard gains jump-start until end of turn." (your
  // costliest one; jump-start read as flashback: its mana cost, no discard)
  t = t.replace(/^(?:you may )?pay ((?:\{E\}\s*)+)\. when you do, target (instant or sorcery) card in your graveyard gains jump-start until end of turn\.?$/i,
    (all, e, what) => `pay energy ${e.match(/\{E\}/gi).length} to do "your best ${what} card in your graveyard gains flashback until end of turn"`);
  // Localized Destruction: "You get {E}, then you may pay one or more {E}. If you do, each creature you control with power equal to the amount of {E}
  // paid this way gains indestructible until end of turn." (the amount that saves the most)
  t = t.replace(/^you get \{E\}\s*, then you may pay one or more \{E\}\s*\. if you do, each creature you control with power equal to the amount of \{E\}\s*paid this way gains indestructible until end of turn\./i,
    'you get 1 energy. pay energy to make your creatures with that power indestructible until end of turn.');
  // Blaster Hulk: "then you may pay eight {E}. When you do, …" (settleEnergy reads "you get {E}{E}, then")
  t = t.replace(/\byou may pay (\w+) \{E\}\s*\. when you do, (.+?)\.?$/i, (all, n, rest) => `pay energy ${toNumber(n)} to do "${rest}"`);
  // Aurora Shifter: "you may pay {E}{E}. When you do, this creature becomes a copy of another target creature you control, except it has this
  // ability and "Whenever this creature deals combat damage to a player, you get that many {E}."" (your best other creature)
  t = t.replace(/^(?:you may )?pay ((?:\{E\}\s*)+)\. when you do, this creature becomes a copy of another target creature you control, except it has this ability and "whenever this creature deals combat damage to a player, you get that many \{E\}\s*\."\.?"?$/i,
    (all, e) => `pay energy ${e.match(/\{E\}/gi).length} to do "become a copy of your best other creature, keeping this name and ability"`);
  // Jolted Awake: "Choose up to one target artifact or creature card in your graveyard. You get {E}{E}. Then you may pay an amount of {E} equal to that
  // card's mana value. If you do, return it from your graveyard to the battlefield." (the best one the energy pays for)
  t = t.replace(/^choose up to one target (.+?) card in your graveyard\. you get ((?:\{E\}\s*)+)\. then you may pay an amount of \{E\}\s*equal to that card's mana value\. if you do, return it from your graveyard to the battlefield\.?/i,
    (all, what, e) => `you get ${e.match(/\{E\}/gi).length} energy. return your best ${what} card your energy pays its mana value for from your graveyard to the battlefield.`);
  // Unstable Amulet: "Exile the top card of your library. You may play it until you exile another card with this artifact." (this turn)
  t = t.replace(/^exile the top card of your library\. you may play it until you exile another card with this \w+\.?$/i, 'exile the top one card of your library to play this turn');
  // Amped Raptor: "Then if you cast it from your hand, exile cards from the top of your library until you exile a nonland card. You may cast that card by
  // paying an amount of {E} equal to its mana value rather than paying its mana cost." (whenever it enters)
  t = t.replace(/(^|\.\s+)then if you cast it from your hand, exile cards from the top of your library until you exile a nonland card\. you may cast that card by paying an amount of \{E\}\s*equal to its mana value rather than paying its mana cost\.?$/i,
    '$1exile from the top of your library to a nonland card and cast it for energy equal to its mana value');
  // Demolition Field: "That land's controller may search their library for a basic land card, …" (as Path to Exile's "its controller")
  t = t.replace(/(^|\.\s+)that land's controller may search their library/i, '$1its controller may search their library');
  // Creeperhulk: "Until end of turn, target creature you control has base power and toughness 5/5 and gains trample." (a pump that picks it, then
  // its base: "it" is the target)
  t = t.replace(/^until end of turn, target (creature you control) has base power and toughness (\d+)\/(\d+) and gains ([a-z ]+?)\.?$/i,
    'target $1 gets +0/+0 and gains $4 until end of turn. until end of turn, it has base power and toughness $2/$3');
  // Terastodon: "you may destroy up to three target noncreature permanents. For each permanent put into a graveyard this way, its controller creates a
  // 3/3 green Elephant creature token." (the opponent's costliest ones)
  t = t.replace(/^(?:you may )?destroy up to three target noncreature permanents\. for each permanent put into a graveyard this way, its controller creates a 3\/3 green elephant creature token\.?$/i,
    'destroy up to three noncreature permanents, each one\'s controller a 3/3 green elephant for each');
  // Wave of Vitriol: "Each player sacrifices all artifacts, enchantments, and nonbasic lands they control. For each land sacrificed this way, its
  // controller may search their library for a basic land card and put it onto the battlefield tapped. Then each player who searched …"
  // From the Ashes: "Destroy all nonbasic lands. For each land destroyed this way, its controller may search … onto the battlefield. Then …"
  t = t.replace(/^each player sacrifices all (.+?) they control\. for each land sacrificed this way, its controller may search their library for a basic land card and put it onto the battlefield tapped\. then each player who searched their library this way shuffles\.?$/i,
    'each player sacrifices all $1, a basic land tapped for each land');
  t = t.replace(/^destroy all (nonbasic lands)\. for each land destroyed this way, its controller may search their library for a basic land card and put it onto the battlefield\. then each player who searched their library this way shuffles\.?$/i,
    'each player loses all $1, a basic land for each land');
  // Stumpsquall Hydra: "distribute X +1/+1 counters among it and any number of commanders" (all on it)
  t = t.replace(/^distribute (x|\w+) \+1\/\+1 counters among it and any number of commanders\.?$/i, 'put $1 +1/+1 counters on this creature');
  // Shipbreaker Kraken: "tap up to four target creatures. Those creatures don't untap during their controllers' untap steps for as long as you control
  // this creature." (the opponent's best ones)
  t = t.replace(/^tap up to (\w+) target creatures\. those creatures don't untap during their controllers' untap steps for as long as you control (?:this creature|.+?)\.?$/i,
    "tap and hold the opponent's $1 best creatures while this stays");
  // Elder Deep-Fiend: "tap up to four target permanents" (the opponent's best untapped ones)
  t = t.replace(/^tap up to (\w+) target permanents\.?$/i, "tap the opponent's $1 best untapped permanents");
  // Nezahal: "Exile Nezahal. Return it to the battlefield tapped under its owner's control at the beginning of the next end step."
  t = t.replace(/^exile (?:this creature|[^.]+?)\. return it to the battlefield tapped under its owner's control at the beginning of the next end step\.?$/i, 'exile this creature, back tapped at the next end step');
  // Raving Dead: "choose an opponent at random. This creature attacks that player this combat if able." (one opponent)
  t = t.replace(/^choose an opponent at random\. (this creature) attacks that player this combat if able\.?$/i, '$1 attacks this combat if able');
  // Peel from Reality: "Return target creature you control and target creature you don't control to their owners' hands."
  t = t.replace(/^return target creature you control and target creature you don't control to their owners' hands\.?$/i,
    "return target creature you control to its owner's hand. return target creature you don't control to its owner's hand");
  // Drana, Kalastria Bloodchief: "Target creature gets -0/-X until end of turn and Drana gets +X/+0 until end of turn." (X filled in)
  t = t.replace(/^target creature gets -0\/-(\w+) until end of turn and .+? gets \+\1\/\+0 until end of turn\.?$/i, 'target creature gets -0/-$1 until end of turn. this creature gets +$1/+0 until end of turn');
  // Xathrid Demon: "sacrifice a creature other than this creature, then each opponent loses life equal to the sacrificed creature's power. If you can't
  // sacrifice a creature, tap this creature and you lose 7 life." (your weakest other one)
  t = t.replace(/^sacrifice a creature other than this creature, then each opponent loses life equal to the sacrificed creature's power\. if you can't sacrifice a creature, tap this creature and you lose (\w+) life\.?$/i,
    'sacrifice your weakest other creature, each opponent losing its power in life, or else tap this creature and lose $1 life');
  // Infernal Offering (both lines, one opponent): each side sacrifices its weakest creature and draws two for it, then each returns its best creature card.
  t = t.replace(/^choose an opponent\. you and that player each sacrifice a creature\. each player who sacrificed a creature this way draws two cards\.(?: choose an opponent\. return a creature card from your graveyard to the battlefield, then that player returns a creature card from their graveyard to the battlefield\.?)?$/i,
    'you and the opponent each sacrifice a creature to draw two cards; each returns a creature card from the graveyard to the battlefield');
  t = t.replace(/^choose an opponent\. return a creature card from your graveyard to the battlefield, then that player returns a creature card from their graveyard to the battlefield\.?$/i,
    'you and the opponent each return a creature card from the graveyard to the battlefield');
  // Tragic Slip (morbid): "Target creature gets -1/-1 until end of turn. That creature gets -13/-13 until end of turn instead if a creature died this turn."
  t = t.replace(/^target creature gets (-\d+\/-\d+) until end of turn\. that creature gets (-\d+\/-\d+) until end of turn instead if a creature died this turn\.?$/i,
    'target creature gets $1 until end of turn, or $2 if a creature died this turn');
  // Malicious Affliction: "you may copy Malicious Affliction and may choose a new target for the copy" (its text runs again, a new target picked)
  t = t.replace(/\byou may copy (?:this spell|[^.,]+?) and may choose a new target for the copy\.?$/i, 'copy this spell');
  // Sudden Spoiling: "Until end of turn, creatures target player controls lose all abilities and have base power and toughness 0/2." (the opponent)
  t = t.replace(/^until end of turn, creatures target player controls lose all abilities and have base power and toughness (\d+)\/(\d+)\.?$/i, "the opponent's creatures lose all abilities and are $1/$2 until end of turn");
  // Skeletal Scrying: "As an additional cost to cast this spell, exile X cards from your graveyard. You draw X cards and you lose X life."
  t = t.replace(/^as an additional cost to cast this spell, exile (x|\d+) cards from your graveyard\.?/i, 'exile $1 cards from your graveyard.');
  t = t.replace(/^you draw (x|\d+) cards and you lose \1 life\.?$/i, 'draw $1 cards. you lose $1 life');
  // Wake the Dead: "Return X target creature cards from your graveyard to the battlefield. Sacrifice those creatures at the beginning of the next
  // end step." (your best ones)
  t = t.replace(/(^|\.\s+)return (x|\d+) target creature cards from your graveyard to the battlefield\. sacrifice those creatures at the beginning of the next end step\.?$/i,
    '$1return $2 creature cards from your graveyard to the battlefield, sacrificed at the next end step');
  // Cunning Rhetoric: "exile the top card of that player's library. You may play that card for as long as it remains exiled, and you may spend mana
  // as though it were mana of any color to cast it." (castable while it stays: no turn limit)
  t = t.replace(/^exile the top card of that player's library\. you may play that card for as long as it remains exiled, and you may spend mana as though it were mana of any color to cast it\.?$/i,
    "exile the top card of that player's library to cast this turn, with any mana");
  // Bosh, Iron Golem: "Bosh deals damage equal to the sacrificed artifact's mana value to any target." (app.js's lastSacMv)
  t = t.replace(/^(.+?) deals damage equal to the sacrificed (?:artifact|creature|permanent)'s mana value to (any target)\.?$/i, (all, who, to) => `${who} deals ${g ? g.lastSacMv || 0 : 1} damage to ${to}`);
  // Anikthea: "exile up to one target non-Aura enchantment card from your graveyard. Create a token that's a copy of that card, except it's a 3/3
  // black Zombie creature in addition to its other types." (your costliest one)
  t = t.replace(/^exile up to one target non-aura enchantment card from your graveyard\. create a token that's a copy of that card, except it's a (\d+)\/(\d+) black zombie creature in addition to its other types\.?$/i,
    'exile your best non-aura enchantment card from your graveyard for a $1/$2 black zombie token copy');
  // Battle at the Helvault: "For each player, exile up to one target non-Saga, nonland permanent that player controls until this Saga leaves the
  // battlefield." (the opponent's; yours stay)
  t = t.replace(/^for each player, exile up to one target (non-saga, nonland permanent) that player controls until this saga leaves the battlefield\.?$/i,
    'exile target $1 an opponent controls until this saga leaves the battlefield');
  // Cacophony Unleashed: "It's still an enchantment." (it keeps its types here)
  t = t.replace(/(^|\.\s+)it's still an? (?:enchantment|artifact)\.?$/i, '$1');
  // Destiny Spinner: "Target land you control becomes an X/X Elemental creature with trample and haste until end of turn, where X is the number of
  // enchantments you control. It's still a land." (your best untapped land that isn't a creature)
  t = t.replace(/^target land you control becomes an? (x|\d+)\/\1 (\w+) creature with ([a-z ,]+?) until end of turn(, where x is [^.]+)?\. it's still a land\.?$/i,
    'a land of yours becomes an $1/$1 $2 creature with $3 until end of turn$4');
  // Composer of Spring: "you may put a land card from your hand onto the battlefield tapped. If you control six or more enchantments, instead you
  // may put a creature or land card from your hand onto the battlefield tapped."
  t = t.replace(/^(?:you may )?put a land card from your hand onto the battlefield tapped\. if you control (\w+) or more enchantments, instead you may put a creature or land card from your hand onto the battlefield tapped\.?$/i,
    'put a land card, or a creature card with $1 enchantments, from your hand onto the battlefield tapped');
  // Battle for Bretagard: "Choose any number of artifact tokens and/or creature tokens you control with different names. For each of them, create a
  // token that's a copy of it." (one of each name)
  t = t.replace(/^choose any number of artifact tokens and\/or creature tokens you control with different names\. for each of them, create a token that's a copy of it\.?$/i,
    'copy one of each artifact or creature token you control with a different name');
  // The Binding of the Titans: "Exile up to two target cards from graveyards. For each creature card exiled this way, you gain 1 life." (the
  // opponent's best ones)
  t = t.replace(/^exile up to (\w+) target cards from graveyards\. for each creature card exiled this way, you gain (\d+) life\.?$/i, "exile the opponent's $1 best graveyard cards, $2 life for each creature card");
  // Saheeli, the Gifted's −7: "For each artifact you control, create a token that's a copy of it. Those tokens gain haste. Exile those tokens at the
  // beginning of the next end step."
  t = t.replace(/^for each artifact you control, create a token that's a copy of it\. those tokens gain haste\. exile those tokens at the beginning of the next end step\.?$/i,
    'copy each artifact you control with haste until the next end step');
  // Mimic Vat: "you may exile that card. If you do, return each other card exiled with this artifact to its owner's graveyard." (when it's a better
  // creature than the one there)
  t = t.replace(/^(?:you may )?exile that card\. if you do, return each other card exiled with this artifact to its owner's graveyard\.?$/i, 'imprint that card on this artifact');
  // Mimic Vat, Prototype Portal, Soul Foundry: "Create a token that's a copy of a card exiled with this artifact. It gains haste. Exile it at the
  // beginning of the next end step." / "Create a token that's a copy of the exiled card. X is the mana value of that card."
  t = t.replace(/^create a token that's a copy of (?:a card exiled with this artifact|the exiled card)\. it gains haste\. (?:exile it at the beginning of the next end step|at the beginning of the next end step, exile it)\.?$/i,
    'copy the card exiled with this artifact with haste until the next end step');
  t = t.replace(/^create a token that's a copy of the exiled card\. (?:x|\d+) is the mana value of that card\.?$/i, 'copy the card exiled with this artifact');
  // Scrabbling Claws, Relic of Progenitus: "Target player exiles a card from their graveyard." (the opponent; it exiles its least valuable one)
  t = t.replace(/^target player exiles a card from their graveyard\.?$/i, 'the opponent exiles a card from its graveyard');
  // Vessel of Endless Rest: "put target card from a graveyard on the bottom of its owner's library" (the opponent's best one)
  t = t.replace(/^put target card from a graveyard on the bottom of its owner's library\.?$/i, "put the opponent's best graveyard card on the bottom of its library");
  // Tawnos, Urza's Apprentice: the last ability of an artifact you activated this turn (app.js keeps it: lastArtifactAbility)
  t = t.replace(/^copy target activated or triggered ability you control from an artifact source\. you may choose new targets for the copy\.?$/i, 'copy the last artifact ability you activated this turn');
  // Vedalken Humiliator: "creatures your opponents control lose all abilities and have base power and toughness 1/1 until end of turn"
  t = t.replace(/(^|,\s*)creatures your opponents control lose all abilities and have base power and toughness (\d+)\/(\d+) until end of turn\.?$/i, "$1the opponent's creatures lose all abilities and are $2/$3 until end of turn");
  // Enchanter's Bane: "target enchantment deals damage equal to its mana value to its controller unless that player sacrifices it" (the opponent's
  // costliest; it sacrifices one that would deal 4 or more)
  t = t.replace(/^target enchantment deals damage equal to its mana value to its controller unless that player sacrifices it\.?$/i, "the opponent's costliest enchantment hurts it for its mana value unless sacrificed");
  // Saheeli's Directive: "Reveal the top X cards of your library. You may put any number of artifact cards with mana value X or less from among
  // them onto the battlefield. Then put all cards revealed this way that weren't put onto the battlefield into your graveyard."
  t = t.replace(/(^|\.\s+)reveal the top (x|\d+) cards of your library\. you may put any number of (\w+) cards with mana value (?:x|\d+) or less from among them onto the battlefield\. then put all cards revealed this way that weren't put onto the battlefield into your graveyard\.?$/i,
    '$1reveal the top $2 cards for every $3 card with mana value $2 or less onto the battlefield, the rest into your graveyard');
  // Varchild: "that player creates that many 1/1 red Survivor creature tokens" (that many filled in; the one opponent)
  t = t.replace(/^that player creates (\w+) (\d+\/\d+ [a-z ]+? creature tokens?)\.?$/i, 'each opponent creates $1 $2');
  // Varchild: "gain control of all Survivors"
  t = t.replace(/^gain control of all (\w+?)s\.?$/i, "gain control of all the opponent's $1s");
  // Forge of Heroes: "Choose target commander that entered this turn. Put a +1/+1 counter on it if it's a creature and a loyalty counter on it if it's a planeswalker."
  t = t.replace(/^choose target commander that entered this turn\. put a \+1\/\+1 counter on it if it's a creature and a loyalty counter on it if it's a planeswalker\.?$/i, 'a counter on your commander that entered this turn');
  // Ghired: "populate. The token enters tapped and attacking."
  t = t.replace(/^populate\. the token enters tapped and attacking\.?$/i, 'populate tapped and attacking');
  // Doomed Artisan: 'create a colorless Sculpture artifact creature token with "This token's power and toughness are each equal to the number of Sculptures you control."'
  t = t.replace(/^create a colorless (\w+) artifact creature token with "this token's power and toughness are each equal to the number of \1s you control\."\.?$/i, 'create a $1 artifact creature token sized by its kind');
  // Tectonic Hellion: "each player who controls the most lands sacrifices two lands of their choice"
  t = t.replace(/^each player who controls the most lands sacrifices (\w+) lands of their choice\.?$/i, 'each player with the most lands sacrifices $1 lands');
  // Heart-Piercer Manticore: 'you may sacrifice another creature to do "this creature deals damage equal to that creature's power to any target"'
  // (settleBloom made it so; the weakest one that's worth it, its power filled in)
  t = t.replace(/^you may sacrifice another creature to do "(.+?) deals damage equal to that creature's power to (any target)"$/i, 'sacrifice another creature for damage equal to its power to any target');
  // Cliffside Rescuer: "Target permanent you control gains protection from each of your opponents until end of turn." (hexproof and indestructible:
  // nothing of the opponent's can touch it)
  t = t.replace(/^target permanent you control gains protection from each of your opponents until end of turn\.?$/i, 'your best permanent gains hexproof and indestructible until end of turn');
  // Ghired's Belligerence: "Whenever a creature dealt damage this way dies this turn, populate." (once for each creature it killed)
  t = t.replace(/(^|\.\s+)whenever a creature dealt damage this way dies this turn, populate\.?$/i, '$1populate for each creature that died this turn');
  // Full Flowering: "Populate X times." (X filled in)
  t = t.replace(/^populate (\w+) times\.?$/i, 'populate $1 times');
  // Hate Mirage: "Choose up to two target creatures you don't control. For each of those creatures, create a token that's a copy of that creature.
  // Those tokens gain haste. Exile them at the beginning of the next end step."
  t = t.replace(/^choose up to (\w+) target creatures you don't control\. for each of those creatures, create a token that's a copy of that creature\. those tokens gain haste\. exile them at the beginning of the next end step\.?$/i,
    "copy the opponent's $1 best creatures with haste until the next end step");
  // Momentous Fall: "You draw cards equal to the sacrificed creature's power, then you gain life equal to its toughness." (app.js's lastSacPower)
  t = t.replace(/^as an additional cost to cast this spell, sacrifice a creature\. you draw cards equal to the sacrificed creature's power, then you gain life equal to its toughness\.?$/i,
    'sacrifice your weakest creature, drawing cards equal to its power and gaining life equal to its toughness');
  // Druid's Deliverance: "Prevent all combat damage that would be dealt to you this turn." (a fog)
  t = t.replace(/^prevent all combat damage that would be dealt to you this turn\.(?= populate\.?$)/i, 'prevent all combat damage that would be dealt this turn.'); // (not Inkshield's)
  // Sandsteppe War Riders: "bolster X, where X is the number of differently named artifact tokens you control" (COUNTS)
  // Cutthroat Negotiator: "each player reveals the top card of their library. For each nonland card revealed this way, you create a tapped Treasure
  // token. Then each player draws a card."
  t = t.replace(/^each player reveals the top card of their library\. for each nonland card revealed this way, you create a tapped treasure token\. then each player draws a card\.?$/i,
    'parley for tapped treasures');
  // Aid from the Cowl: "reveal the top card of your library. If it's a permanent card, you may put it onto the battlefield. Otherwise, you may put it
  // on the bottom of your library."
  t = t.replace(/^reveal the top card of your library\. if it's a permanent card, you may put it onto the battlefield\. otherwise, you may put it on the bottom of your library\.?$/i,
    'reveal the top card: a permanent onto the battlefield, else to the bottom');
  // Everquill Phoenix: 'create a red artifact token named Feather with "{1}, Sacrifice this token: Return target Phoenix card from your graveyard
  // to the battlefield tapped."'
  t = t.replace(/^create a red artifact token named feather with "(.+?)"\.?$/i, 'create a red Feather artifact token with "$1"');
  // Rise and Shine, Workshop Elders: "Target noncreature artifact you control becomes a 0/0 artifact creature. Put four +1/+1 counters on each
  // artifact that became a creature this way." / "you may have target noncreature artifact you control become a 0/0 artifact creature. If you do,
  // put four +1/+1 counters on it." (your costliest one; overloaded: all of them)
  t = t.replace(/^target noncreature artifact you control becomes a 0\/0 artifact creature\. put (\w+) \+1\/\+1 counters on each artifact that became a creature this way\.?/i, 'animate your best noncreature artifact with $1 +1/+1 counters.');
  t = t.replace(/^(?:you may )?have target noncreature artifact you control become a 0\/0 artifact creature\. if you do, put (\w+) \+1\/\+1 counters on it\.?$/i, 'animate your best noncreature artifact with $1 +1/+1 counters');
  // Replicating Ring: "Then if it has eight or more night counters on it, remove all of them and create eight colorless snow artifact tokens named
  // Replicated Ring with "{T}: Add one mana of any color.""
  t = t.replace(/(^|\.\s+)then if it has (\w+) or more night counters on it, remove all of them and create (\w+) colorless snow artifact tokens named replicated ring with "\{t\}: add one mana of any color\."\.?"?$/i,
    '$1replicate the ring at $2 night counters into $3');
  // Rashmi and Ragavan: "exile the top card of target opponent's library and create a Treasure token. Then you may cast the exiled card without
  // paying its mana cost if it's a spell with mana value less than the number of artifacts you control. If you don't cast it this way, you may cast
  // it this turn."
  t = t.replace(/^exile the top card of target opponent's library and create a treasure token\. then you may cast the exiled card without paying its mana cost if it's a spell with mana value less than the number of artifacts you control\. if you don't cast it this way, you may cast it this turn\.?$/i,
    "create a treasure token. exile the opponent's top card, cast free under your artifact count, else castable this turn");
  // Struggle // Survive: "Struggle deals damage to target creature equal to the number of lands you control." with more text after it (fillWhereX
  // reads "equal to …" only at the end)
  t = t.replace(/^(\S+?) deals damage to target creature equal to (the number of [^.]+?)\.(?=\s+\S)/i, '$1 deals X damage to target creature, where X is $2.');
  // Brass's Bounty: "For each land you control, create a Treasure token."
  t = t.replace(/^for each (\w+) you control, (create .+? tokens?)\.?$/i, '$2 for each $1 you control');
  // Everquill Phoenix: 'create a red artifact token named Feather with "…"' (settleBatch29 read it; its ability is the token's own)
  t = t.replace(/^create a red feather artifact token with "(.+?)"\.?$/i, 'create a Feather artifact token: $1');
  // Masterful Replication: "Choose target artifact you control. Each other artifact you control becomes a copy of that artifact until end of turn."
  t = t.replace(/^choose target artifact you control\. each other artifact you control becomes a copy of that artifact until end of turn\.?$/i, 'each other artifact you control becomes a copy of your best artifact until end of turn');
  // Cultivator of Blades: "you may have other attacking creatures get +X/+X until end of turn, where X is this creature's power."
  t = t.replace(/^(?:you may )?have other attacking creatures get \+x\/\+x until end of turn, where x is (?:this creature's|its) power\.?$/i, 'other attacking creatures get +X/+X until end of turn equal to this creature\'s power');
  // Elvish Rejuvenator: "look at the top five cards of your library. You may put a land card from among them onto the battlefield tapped. Put the
  // rest on the bottom of your library in a random order."
  t = t.replace(/^look at the top (\w+) cards of your library\. you may put an? (\w+) card from among them onto the battlefield tapped\. put the rest on the bottom of your library in a random order\.?$/i,
    'dig the top $1 cards for a $2 card onto the battlefield tapped, the rest on the bottom');
  // Miara: "you may pay {1} and 1 life. If you do, draw a card."
  t = t.replace(/^(?:you may )?pay ((?:\{[^}]+\})+) and (\w+) life\. if you do, (draw (?:a|\w+) cards?)\.?$/i, 'you may pay $1 to do "you lose $2 life. $3"');
  // Numa: 'pay {X}{X}. When you do, distribute X +1/+1 counters among any number of target Elves.' (the most X you can pay)
  t = t.replace(/^(?:you may )?pay \{x\}\{x\}(?:\. when you do,| to do ")\s*distribute x \+1\/\+1 counters among any number of target (\w+?)s"?\.?$/i, 'pay the most {X}{X} you can for X +1/+1 counters among your $1s');
  // Ruthless Winnower: "that player sacrifices a non-Elf creature of their choice" (the player whose upkeep it is)
  t = t.replace(/^that player sacrifices a non-(\w+) creature of their choice\.?$/i, 'the active player sacrifices a non-$1 creature');
  // Shaman of the Pack: "target opponent loses life equal to the number of Elves you control"
  t = t.replace(/^target opponent loses life equal to (the number of [^.]+? you control)\.?$/i, 'each opponent loses X life, where X is $1');
  // Sylvan Messenger: "reveal the top four cards of your library. Put all Elf cards revealed this way into your hand and the rest on the bottom of your
  // library in any order."
  t = t.replace(/^reveal the top (\w+) cards of your library\. put all (\w+) cards revealed this way into your hand and the rest on the bottom of your library in any order\.?$/i,
    'reveal the top $1 cards: every $2 card into your hand, the rest on the bottom');
  // Tergrid's Shadow: "Each player sacrifices two creatures."
  t = t.replace(/^each player sacrifices (\w+) creatures\.?$/i, 'each player sacrifices $1 creatures of their choice');
  // Bounty of Skemfar: "Reveal the top six cards of your library. You may put up to one land card from among them onto the battlefield tapped and up
  // to one Elf card from among them into your hand. Put the rest on the bottom of your library in a random order."
  t = t.replace(/^reveal the top (\w+) cards of your library\. you may put up to one land card from among them onto the battlefield tapped and up to one (\w+) card from among them into your hand\. put the rest on the bottom of your library in a random order\.?$/i,
    'reveal the top $1 cards: a land onto the battlefield tapped and a $2 card into your hand, the rest on the bottom');
  // Pact of the Serpent: "Choose a creature type. Target player draws X cards and loses X life, where X is the number of creatures they control of the
  // chosen type." (you, your most common type)
  t = t.replace(/^choose a creature type\. target player draws x cards and loses x life, where x is the number of creatures they control of the chosen type\.?$/i,
    'you draw a card and lose 1 life for each creature of your most common type');
  // Roots of Wisdom: "Mill three cards, then return a land card or Elf card from your graveyard to your hand. If you can't, draw a card."
  t = t.replace(/^mill (\w+) cards, then return a land card or (\w+) card from your graveyard to your hand\. if you can't, draw a card\.?$/i,
    'mill $1 cards. return a land or $2 card from your graveyard to your hand, else draw a card');
  // Serpent's Soul-Jar: "Until end of turn, you may cast a creature spell from among cards exiled with this artifact." (your exiled Elves)
  t = t.replace(/^until end of turn, you may cast a creature spell from among cards exiled with this artifact\.?$/i, 'your exiled elf creature cards are castable this turn');
  // Skemfar Elderhall: "Up to one target creature you don't control gets -2/-2 until end of turn."
  t = t.replace(/^up to one target (creature you don't control) gets/i, 'target $1 gets');
  // Mishra, Eminent One: a copy of your best noncreature artifact as a 4/4 Construct artifact creature with haste, sacrificed at the end step
  t = t.replace(/^create a token that's a copy of target noncreature artifact you control, except its name is .+? and it's a (\d+)\/(\d+) \w+ artifact creature in addition to its other types\. (?:it gains|they gain) haste(?: until end of turn)?\. (?:sacrifice it at the beginning of the next end step|at the beginning of the next end step, sacrifice them)\.?$/i,
    'copy your best noncreature artifact as a $1/$2 artifact creature with haste until the next end step');
  // Muzzio: "Look at the top X cards of your library, where X is the greatest mana value among artifacts you control. You may put an artifact card from
  // among them onto the battlefield. Put the rest on the bottom of your library in any order."
  t = t.replace(/^look at the top (x|\d+) cards of your library(?:, where x is ([^.]+))?\. you may put an? (\w+) card from among them onto the battlefield\. put the rest on the bottom of your library in any order\.?$/i,
    (all, n, x, what) => `dig the top ${/^x$/i.test(n) && g ? countOf(g, x || '', null, {}) : n} cards for a ${what} card onto the battlefield, the rest on the bottom`);
  // Geth: "Put target artifact or creature card with mana value X from an opponent's graveyard onto the battlefield tapped under your control. Then that
  // player mills X cards." (X filled in; the best one with that mana value)
  t = t.replace(/^put target (artifact or creature) card with mana value (\d+) from an opponent's graveyard onto the battlefield tapped under your control\. then that player mills \2 cards\.?$/i,
    "take the opponent's best $1 card with mana value $2 from its graveyard, tapped; it mills $2");
  // Audacious Reshapers: "This creature deals damage to you equal to the number of cards revealed this way." (revealUntil's revealedCount)
  t = t.replace(/(^|\.\s+)this creature deals damage to you equal to the number of cards revealed this way\.?$/i, (all, lead) => `${lead}you lose ${g ? g.revealedCount || 0 : 1} life`);
  // Oblivion Stone: "Destroy each nonland permanent without a fate counter on it, then remove all fate counters from all permanents."
  t = t.replace(/^destroy each nonland permanent without a fate counter on it, then remove all fate counters from all permanents\.?$/i, 'destroy each nonland permanent without a fate counter and remove the fate counters');
  // Ashnod the Uncaring: "if one or more permanents were sacrificed to activate it, you may copy that ability. You may choose new targets for the copy."
  t = t.replace(/^if one or more permanents were sacrificed to activate it, you may copy that ability\. you may choose new targets for the copy\.?$/i, 'copy the last ability you activated, if it sacrificed something');
  // Glint Raker: "you may reveal that many cards from the top of your library. Put an artifact card revealed this way into your hand and the rest into
  // your graveyard." (that many filled in)
  t = t.replace(/^(?:you may )?reveal (\w+) cards from the top of your library\. put an? (\w+) card revealed this way into your hand and the rest into your graveyard\.?$/i,
    'dig the top $1 cards: a $2 card into your hand, the rest into your graveyard');
  // Farid: "create a colorless artifact token named Scrap"
  t = t.replace(/^create a colorless artifact token named (\w+)\.?$/i, 'create a colorless $1 artifact token');
  // Scavenged Brawler: "Choose target creature. Put four +1/+1 counters, a flying counter, a vigilance counter, a trample counter, and a lifelink counter
  // on that creature." (your best creature)
  t = t.replace(/^choose target creature\. put (\w+) \+1\/\+1 counters, a flying counter, a vigilance counter, a trample counter, and a lifelink counter on that creature\./i,
    'your best creature gets $1 +1/+1 counters and flying, vigilance, trample and lifelink counters.');
  // Smelting Vat: "Reveal the top eight cards of your library. Put up to two noncreature artifact cards with total mana value less than or equal to the
  // sacrificed artifact's mana value from among them onto the battlefield and the rest on the bottom …" (any number, up to that total)
  t = t.replace(/^reveal the top (\w+) cards of your library\. put up to (\w+) (noncreature artifact) cards with total mana value less than or equal to the sacrificed artifact's mana value from among them onto the battlefield and the rest on the bottom of your library in a random order\.?$/i,
    (all, n, k, what) => `dig the top ${n} cards for any number of ${what} cards with total mana value ${g ? g.lastSacMv || 0 : 1} or less onto the battlefield, the rest on the bottom`);
  // Wondrous Crucible: "exile a nonland card at random from your graveyard. Copy it. You may cast the copy without paying its mana cost."
  t = t.replace(/(^|\.\s+|,\s*then\s+)exile a nonland card at random from your graveyard\. copy it\. you may cast the copy without paying its mana cost\.?$/i, '$1cast a random nonland card from your graveyard for free, exiled');
  // Lord Windgrace's +2: "If a land card is discarded this way, draw an additional card."
  t = t.replace(/(^|\.\s+)if a land card is discarded this way, draw an additional card\.?$/i, '$1if a land card was discarded this way, draw a card');
  // Lord Windgrace's −11: "Destroy up to six target nonland permanents, then create six 2/2 …" (the opponent's best ones)
  t = t.replace(/^destroy up to (\w+) target nonland permanents(?=,? then |\.|$)/i, "destroy the opponent's $1 best nonland permanents");
  // Borderland Explorer: "each player may discard a card. Each player who discarded a card this way may search their library for a basic land card,
  // reveal it, put it into their hand, then shuffle." (a player discards its worst card when it has one to spare)
  t = t.replace(/^each player may discard a card\. each player who discarded a card this way may search their library for a basic land card, reveal it, put it into their hand, then shuffle\.?$/i,
    'each player may discard a card for a basic land card');
  // Stitch Together (threshold): "Return target creature card from your graveyard to your hand. Return that card from your graveyard to the battlefield
  // instead if there are seven or more cards in your graveyard."
  t = t.replace(/^return target creature card from your graveyard to your hand\. return that card from your graveyard to the battlefield instead if there are (\w+) or more cards in your graveyard\.?$/i,
    'return your best creature card from your graveyard to your hand, or to the battlefield with $1 cards in your graveyard');
  // Far Wanderings (threshold): "Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle. If there are seven
  // or more cards in your graveyard, instead search your library for up to three basic land cards, put them onto the battlefield tapped, then shuffle."
  t = t.replace(/^search your library for a basic land card, put that card onto the battlefield tapped, then shuffle\. if there are (\w+) or more cards in your graveyard, instead search your library for up to (\w+) basic land cards, put them onto the battlefield tapped, then shuffle\.?$/i,
    (all, n, k) => `search your library for up to ${g && g.zones.graveyard.length >= toNumber(n) ? k : 'one'} basic land cards, put them onto the battlefield tapped, then shuffle`);
  // Hunting Wilds: "Search your library for up to two Forest cards, put them onto the battlefield tapped, then shuffle. If this spell was kicked, untap
  // all Forests put onto the battlefield this way. They become 3/3 green creatures with haste that are still lands."
  t = t.replace(/^search your library for up to (\w+) forest cards, put them onto the battlefield tapped, then shuffle\. if this spell was kicked, untap all forests put onto the battlefield this way\. they become (\d+)\/(\d+) green creatures with haste that are still lands\.?$/i,
    'fetch $1 forests tapped, as $2/$3 hasty untapped creatures if kicked');
  // Moonlight Bargain: "Look at the top five cards of your library. For each card, put that card into your graveyard unless you pay 2 life. Then put the
  // rest into your hand." (2 life for each nonland card while your life stays above 10)
  t = t.replace(/^look at the top (\w+) cards of your library\. for each card, put that card into your graveyard unless you pay (\d+) life\. then put the rest into your hand\.?$/i,
    'keep nonland cards among the top $1 for $2 life each, the rest into your graveyard');
  // Consign to Dust: "Destroy any number of target artifacts and/or enchantments." (one; strive's extra cost isn't paid)
  t = t.replace(/^destroy any number of target artifacts and\/or enchantments\.?$/i, 'destroy target artifact or enchantment');
  // Gyrus: "you may exile target creature card with lesser power from your graveyard. If you do, create a token that's a copy of that card and that's
  // tapped and attacking. Exile the token at end of combat." (gone at the end step here)
  t = t.replace(/^(?:you may )?exile target creature card with lesser power from your graveyard\. if you do, create a token that's a copy of that card and that's tapped and attacking\. exile the token at end of combat\.?$/i,
    'exile your best creature card with less power from your graveyard for a tapped and attacking token copy');
  // Reality Scramble: "Put target permanent you own on the bottom of your library. Reveal cards from the top of your library until you reveal a card
  // that shares a card type with that permanent. Put that card onto the battlefield and the rest on the bottom of your library in a random order."
  // (your cheapest nonland permanent)
  t = t.replace(/^put target permanent you own on the bottom of your library\. reveal cards from the top of your library until you reveal a card that shares a card type with that permanent\. put that card onto the battlefield and the rest on the bottom of your library in a random order\.?/i,
    'scramble your cheapest nonland permanent.');
  // Finale of Revelation: "Draw X cards. If X is 10 or more, instead shuffle your graveyard into your library, draw X cards, untap up to five lands, and
  // you have no maximum hand size for the rest of the game." (X filled in)
  t = t.replace(/^draw (\d+|x) cards\. if (?:\1|x) is (\d+) or more, instead shuffle your graveyard into your library, draw (?:\1|x) cards, untap up to (\w+) lands, and you have no maximum hand size for the rest of the game\./i,
    'finale: draw $1 cards, more at $2 with $3 lands untapped.');
  // Mizzix's Mastery: "Exile target card that's an instant or sorcery from your graveyard. For each card exiled this way, copy it, and you may cast the
  // copy without paying its mana cost." (overloaded: each of them)
  t = t.replace(/^exile target card that's an instant or sorcery from your graveyard\. for each card exiled this way, copy it, and you may cast the copy without paying its mana cost\./i,
    'cast your best instant or sorcery card from your graveyard for free, exiled.');
  t = t.replace(/^exile each card that's an instant or sorcery from your graveyard\. for each card exiled this way, copy it, and you may cast the copy without paying its mana cost\./i,
    'cast each instant and sorcery card from your graveyard for free, exiled.');
  // Pyretic Charge: "Discard your hand, then draw four cards. For each card discarded this way, creatures you control get +1/+0 until end of turn."
  t = t.replace(/^discard your hand, then draw (\w+) cards\. for each card discarded this way, creatures you control get \+1\/\+0 until end of turn\.?/i, 'wheel your hand for $1, +1/+0 to your creatures for each card discarded.');
  // Bloodthirsty Adversary: "you may pay {2}{R} any number of times. When you pay this cost one or more times, put that many +1/+1 counters on this
  // creature, then exile up to that many target instant and/or sorcery cards with mana value 3 or less from your graveyard and copy them. You may cast
  // any number of the copies without paying their mana costs." (paid once for each such card, as many times as it can)
  t = t.replace(/^(?:you may )?pay ((?:\{[^}]+\})+) any number of times\. when you pay this cost one or more times, put that many \+1\/\+1 counters on this creature, then exile up to that many target instant and\/or sorcery cards with mana value (\d+) or less from your graveyard and copy them\. you may cast any number of the copies without paying their mana costs\.?$/i,
    'pay $1 for each instant or sorcery card with mana value $2 or less in your graveyard: a +1/+1 counter and a free cast');
  // Finale of Promise: "You may cast up to one target instant card and/or up to one target sorcery card from your graveyard each with mana value X or
  // less without paying their mana costs. If a spell cast this way would be put into your graveyard, exile it instead. If X is 10 or more, copy each of
  // those spells twice. You may choose new targets for the copies." (X filled in)
  t = t.replace(/^you may cast up to one target instant card and\/or up to one target sorcery card from your graveyard each with mana value (\d+|x) or less without paying their mana costs\. if a spell cast this way would be put into your graveyard, exile it instead\. if (?:\1|x) is (\d+) or more, copy each of those spells twice\. you may choose new targets for the copies\.?/i,
    'cast an instant and a sorcery with mana value $1 or less from your graveyard for free, exiled, copied twice at $2.');
  // Arcane Bombardment: "exile an instant or sorcery card at random from your graveyard. Then copy each card exiled with this enchantment. You may cast
  // any number of the copies without paying their mana costs."
  t = t.replace(/^exile an instant or sorcery card at random from your graveyard\. then copy each card exiled with this enchantment\. you may cast any number of the copies without paying their mana costs\.?$/i,
    'bombard: exile a random instant or sorcery card from your graveyard and cast copies of each one exiled');
  // Kaza: "The next instant or sorcery spell you cast this turn costs {X} less to cast, where X is the number of Wizards you control as this ability resolves."
  t = t.replace(/^the next instant or sorcery spell you cast this turn costs \{x\} less to cast, where x is the number of (\w+?)s you control as this ability resolves\.?$/i, 'the next instant or sorcery spell this turn costs less by your $1 count');
  // Forger's Foundry: "You may cast any number of spells from among cards exiled with this artifact without paying their mana costs."
  t = t.replace(/^you may cast any number of spells from among cards exiled with this artifact without paying their mana costs\./i, 'cast every card exiled with this artifact for free.');
  // Xantcha on your side (yours again): "Xantcha's controller loses 2 life and you draw a card. Any player may activate this ability."
  t = t.replace(/^(?:.+?)'s controller loses (\w+) life and you draw a card\. any player may activate this ability\.?$/i, 'you lose $1 life. draw a card');
  // Mantle of the Ancients: "return any number of target Aura and/or Equipment cards from your graveyard to the battlefield attached to enchanted creature"
  t = t.replace(/^return any number of target aura and\/or equipment cards from your graveyard to the battlefield attached to enchanted creature\.?$/i, 'return your helpful auras and equipment from your graveyard onto enchanted creature');
  // Retether: "Return each Aura card from your graveyard to the battlefield. Only creatures can be enchanted this way."
  t = t.replace(/^return each aura card from your graveyard to the battlefield\. only creatures can be enchanted this way\.?$/i, 'return each aura card from your graveyard onto creatures');
  // Warbriar Blessing: "enchanted creature fights up to one target creature you don't control" (the best one it kills, if any)
  t = t.replace(/^enchanted creature fights up to one target creature you don't control\.?$/i, 'enchanted creature fights the best creature you don\'t control that it kills');
  // Alseid of Life's Bounty: "Target creature or enchantment you control gains protection from the color of your choice until end of turn." (your best
  // creature; the opponent's most common color)
  t = t.replace(/^target creature or enchantment you control gains protection from the color of your choice until end of turn\.?$/i, "your best creature gains protection from the opponent's main color until end of turn");
  // Circuitous Route: "Search your library for up to two basic land cards and/or Gate cards, …" (basic lands)
  t = t.replace(/^search your library for up to (\w+) basic land cards and\/or gate cards, /i, 'search your library for up to $1 basic land cards, ');
  // Drown in Dreams, Heliod's Intervention: "mills twice X cards", "gains twice X life" (X filled in)
  t = t.replace(/\b(mills|gains) twice (\d+) (cards|life)\b/i, (all, verb, n, what) => `${verb} ${2 * Number(n)} ${what}`);
  // Eerie Ultimatum: "Return any number of permanent cards with different names from your graveyard to the battlefield."
  t = t.replace(/^return any number of permanent cards with different names from your graveyard to the battlefield\.?$/i, 'return one permanent card of each name from your graveyard to the battlefield');
  // Gateway Plaza, Rupture Spire: "sacrifice it unless you pay {1}" (paid when it can be)
  // Happily Ever After: "each player gains 5 life and draws a card"
  t = t.replace(/^each player gains (\w+) life and draws a card\.?$/i, 'each player gains $1 life. each player draws a card');
  // Happily Ever After's win (its condition has commas of its own)
  t = t.replace(/^if there are five colors among permanents you control, there are six or more card types among permanents you control and\/or cards in your graveyard, and your life total is greater than or equal to your starting life total, you win the game\.?$/i,
    'if your happily ever after holds, you win the game');
  // Kynaios and Tiro: "Each player may put a land card from their hand onto the battlefield, then each opponent who didn't draws a card."
  t = t.replace(/(^|\.\s+)each player may put a land card from their hand onto the battlefield, then each opponent who didn't draws a card\.?$/i, '$1kynaios: lands from hand, a card for the opponent without one');
  // Mayael's Aria: "put a +1/+1 counter on each creature you control if you control a creature with power 5 or greater. Then you gain 10 life if you
  // control a creature with power 10 or greater. Then you win the game if you control a creature with power 20 or greater."
  t = t.replace(/^put a \+1\/\+1 counter on each creature you control if (you control a creature with power \d+ or greater)\. then you gain (\d+) life if (you control a creature with power \d+ or greater)\. then you win the game if (you control a creature with power \d+ or greater)\.?$/i,
    'if $1, put a +1/+1 counter on each creature you control. if $3, you gain $2 life. if $4, you win the game');
  // Mechanized Production: "create a token that's a copy of enchanted artifact"
  t = t.replace(/^create a token that's a copy of enchanted (artifact|creature|permanent)(?=\.|$)/i, 'create a token that\'s a copy of the permanent this is attached to');
  // The Eternal Wanderer's +1: "Exile up to one target artifact or creature. Return that card to the battlefield under its owner's control at the beginning
  // of that player's next end step." (the opponent's best)
  t = t.replace(/^exile up to one target (artifact or creature)\. return that card to the battlefield under its owner's control at the beginning of that player's next end step\.?$/i,
    "exile the opponent's best $1 until its next end step");
  // The Eternal Wanderer's −4: "For each player, choose a creature that player controls. Each player sacrifices all creatures they control not chosen this way."
  t = t.replace(/^for each player, choose a creature that player controls\. each player sacrifices all creatures they control not chosen this way\.?$/i, 'each player keeps their best creature and sacrifices the rest');
  // Clavileño: "target attacking Vampire that isn't a Demon becomes a Demon in addition to its other types. It gains "When this creature dies, …""
  t = t.replace(/^target attacking (\w+) that isn't an? (\w+) becomes an? \2 in addition to its other types\. it gains "(.+)"\.?$/i, 'your best attacking $1 that isn\'t a $2 becomes a $2 and gains: $3');
  // Charismatic Conqueror: "they may tap that permanent. If they don't, you create a 1/1 white Vampire creature token with lifelink." (Opp taps a
  // noncreature, lets a creature stay untapped)
  t = t.replace(/^they may tap that permanent\. if they don't, you (create .+? token(?: with [a-z ]+)?)\.?$/i, 'unless the opponent taps that permanent, $1');
  // Dusk Legion Sergeant: "Each nontoken Vampire creature you control gains persist until end of turn."
  t = t.replace(/^each nontoken (\w+) creature you control gains ([a-z]+) until end of turn\.?$/i, 'your nontoken $1 creatures gain $2 until end of turn');
  // New Blood: "As an additional cost to cast this spell, tap an untapped Vampire you control. Gain control of target creature. Change the text of that
  // creature by replacing all instances of one creature type with Vampire." (the text change isn't made)
  t = t.replace(/^as an additional cost to cast this spell, tap an untapped (\w+) you control\. gain control of target creature\. change the text of that creature by replacing all instances of one creature type with \w+\.?$/i,
    'tap an untapped $1 you control. gain control of target creature');
  // Timothar: "you may pay {1} and exile it. If you do, create a 1/1 black Bat creature token with flying. It gains "When this token deals combat damage
  // to a player, sacrifice it and return the exiled card to the battlefield tapped.""
  t = t.replace(/^(?:you may )?pay ((?:\{[^}]+\})+) and exile it\. if you do, create a 1\/1 black bat creature token with flying\. it gains "when this token deals combat damage to a player, sacrifice it and return the exiled card to the battlefield tapped\."\.?"?$/i,
    'pay $1 to exile it for a Bat that brings it back');
  // Twilight Prophet: "if you have the city's blessing, reveal the top card of your library and put it into your hand. Each opponent loses X life and you
  // gain X life, where X is that card's mana value."
  t = t.replace(/^if you have the city's blessing, reveal the top card of your library and put it into your hand\. each opponent loses x life and you gain x life, where x is that card's mana value\.?$/i,
    "if you have the city's blessing, take the top card of your library, draining its mana value");
  // Sorin, Lord of Innistrad's −6: "Destroy up to three target creatures and/or other planeswalkers. Return each card put into a graveyard this way to
  // the battlefield under your control." (the opponent's best)
  t = t.replace(/^destroy up to (\w+) target creatures and\/or other planeswalkers\. return each card put into a graveyard this way to the battlefield under your control\.?$/i,
    "destroy the opponent's $1 best creatures and planeswalkers and take them");
  // Blade of the Bloodchief: "put a +1/+1 counter on equipped creature. If equipped creature is a Vampire, put two +1/+1 counters on it instead."
  t = t.replace(/^put a \+1\/\+1 counter on equipped creature\. if equipped creature is an? (\w+), put two \+1\/\+1 counters on it instead\.?$/i, 'counters on equipped creature, two if it is a $1');
  // Marath: "X can't be 0." (X is at least 1 when you pick it)
  t = t.replace(/(^|\.\s+)(?:x|\d+) can't be 0\.?$/i, '$1');
  // Magus of the Arena: "Tap target creature you control and target creature of an opponent's choice they control. Those creatures fight each other."
  t = t.replace(/^tap target creature you control and target creature of an opponent's choice they control\. those creatures fight each other\.?$/i, "your best creature fights the opponent's pick, both tapped");
  // Mayael the Anima: "Look at the top five cards of your library. You may put a creature card with power 5 or greater from among them onto the battlefield.
  // Put the rest on the bottom of your library in any order."
  t = t.replace(/^look at the top (\w+) cards of your library\. you may put a creature card with power (\d+) or greater from among them onto the battlefield\. put the rest on the bottom of your library in any order\.?$/i,
    'dig the top $1 cards for a creature with power $2 or greater onto the battlefield, the rest on the bottom');
  // Naya Soulbeast: "each player reveals the top card of their library. This creature enters with X +1/+1 counters on it, where X is the total mana value
  // of all cards revealed this way." (enterTrigger's enterCounters)
  t = t.replace(/^each player reveals the top card of their library\. this creature enters with x \+1\/\+1 counters on it, where x is the total mana value of all cards revealed this way\.?$/i,
    'each player reveals the top card of their library for this creature\'s counters');
  // Fiery Justice: "Target opponent gains 5 life."
  t = t.replace(/(^|\.\s+)target opponent gains (\w+) life\.?$/i, '$1the opponent gains $2 life');
  // Fireball: "deals X damage divided evenly, rounded down, among any number of targets" (one target; its cost for more isn't paid)
  t = t.replace(/^(?:this spell costs \{\d+\} more to cast for each target beyond the first\. )?(.+?) deals (x|\d+) damage divided evenly, rounded down, among any number of targets\.?$/i, '$1 deals $2 damage to any target');
  // Druidic Satchel: "Reveal the top card of your library. If it's a creature card, create a 1/1 green Saproling creature token. If it's a land card, put
  // that card onto the battlefield under your control. If it's a noncreature, nonland card, you gain 2 life."
  t = t.replace(/^reveal the top card of your library\. if it's a creature card, (create .+?)\. if it's a land card, put that card onto the battlefield under your control\. if it's a noncreature, nonland card, you gain (\w+) life\.?$/i,
    'satchel: $1, a land onto the battlefield, else $2 life');
  // War Cadence: "This turn, creatures can't block unless their controller pays {X} for each blocking creature they control." (X filled in)
  t = t.replace(/^this turn, creatures can't block unless their controller pays \{(\d+|x)\} for each blocking creature they control\.?$/i, 'this turn each blocker costs $1');
  // Witch Hunt: "target opponent chosen at random gains control of this enchantment"
  t = t.replace(/^target opponent chosen at random gains control of this (\w+)\.?$/i, 'the opponent gains control of this permanent');
  // Contested Cliffs: "Target Beast creature you control fights target creature an opponent controls." (your biggest Beast)
  t = t.replace(/^target (\w+) creature you control fights target creature an opponent controls\.?$/i, 'your best $1 fights the opponent\'s best creature it kills');
  // Ruxa: "return target creature card with no abilities from your graveyard to your hand"
  t = t.replace(/^return target creature card with no abilities from your graveyard to your hand\.?$/i, 'return your best vanilla creature card from your graveyard to your hand');
  // Crafty Cutpurse: "each token that would be created under an opponent's control this turn is created under your control instead" (enterTrigger)
  t = t.replace(/^each token that would be created under an opponent's control this turn is created under your control instead\.?$/i, 'steal the opponent\'s new tokens this turn');
  // Incubation Druid: "Add one mana of any type that a land you control could produce. If this creature has a +1/+1 counter on it, add three mana of that
  // type instead." (a color your hand needs)
  t = t.replace(/^add one mana of any type that a land you control could produce\. if this creature has a \+1\/\+1 counter on it, add three mana of that type instead\.?$/i, 'add one mana your lands could make, three with a +1/+1 counter on this creature');
  // Kaseto: "Target creature can't be blocked this turn. If that creature is a Snake, it gets +2/+2 until end of turn." (your best Snake, else your best)
  t = t.replace(/^target creature can't be blocked this turn\. if that creature is an? (\w+), it gets \+(\d+)\/\+(\d+) until end of turn\.?$/i, 'your best $1 or else creature can\'t be blocked this turn, +$2/+$3 if a $1');
  // Incubation: "Look at the top five cards of your library. You may reveal a creature card from among them and put it into your hand. Put the rest on
  // the bottom of your library in a random order." (Incongruity's text may follow)
  t = t.replace(/^look at the top (\w+) cards of your library\. you may reveal an? (\w+) card from among them and put it into your hand\. put the rest on the bottom of your library in a random order\.(?=\s|$)/i,
    'dig the top $1 cards for a $2 card into your hand, the rest on the bottom.');
  // Sequence Engine: "Exile target creature card with mana value X from a graveyard. Create a 0/0 green and blue Fractal creature token. Put X +1/+1
  // counters on it." (X filled in)
  t = t.replace(/^exile target creature card with mana value (\d+) from a graveyard\. create a 0\/0 green and blue fractal creature token\. put \1 \+1\/\+1 counters on it\.?/i, 'sequence: exile a creature card with mana value $1 for a Fractal.');
  // Epic Experiment: "Exile the top X cards of your library. You may cast instant and sorcery spells with mana value X or less from among them without
  // paying their mana costs. Then put all cards exiled this way that weren't cast into your graveyard."
  t = t.replace(/^exile the top (\d+|x) cards of your library\. you may cast instant and sorcery spells with mana value (?:\1|\d+|x) or less from among them without paying their mana costs\. then put all cards exiled this way that weren't cast into your graveyard\.?$/i,
    'experiment with the top $1 cards');
  // Windfall: "Each player discards their hand, then draws cards equal to the greatest number of cards a player discarded this way."
  t = t.replace(/^each player discards their hand, then draws cards equal to the greatest number of cards a player discarded this way\.?$/i, 'windfall');
  // Liberated Livestock: "For each of those tokens, you may put an Aura card from your hand and/or graveyard onto the battlefield attached to it."
  t = t.replace(/(^|\.\s+)for each of those tokens, you may put an aura card from your hand and\/or graveyard onto the battlefield attached to it\.?$/i, '$1an aura from your hand or graveyard on each of those tokens');
  // Ox Drover: "target opponent creates a 2/4 white Ox creature token and you draw a card"
  t = t.replace(/^target opponent creates (an? .+? creature token)( and you draw a card)?\.?$/i, (all, tok, draw) => `each opponent creates ${tok}${draw ? '. draw a card' : ''}`);
  // Unfinished Business: "Return target creature card from your graveyard to the battlefield, then return up to two target Aura and/or Equipment cards
  // from your graveyard to the battlefield attached to that creature."
  t = t.replace(/^return target creature card from your graveyard to the battlefield, then return up to (\w+) target aura and\/or equipment cards from your graveyard to the battlefield attached to that creature\.?$/i,
    'return your best creature card from your graveyard to the battlefield with up to $1 auras or equipment from your graveyard on it');
  // Knickknack Ouphe: "reveal the top X cards of your library. You may put any number of Aura cards with mana value X or less from among them onto the
  // battlefield. Then put all cards revealed this way that weren't put onto the battlefield on the bottom of your library in a random order."
  t = t.replace(/^reveal the top (x|\d+) cards of your library\. you may put any number of aura cards with mana value (?:x|\d+) or less from among them onto the battlefield\. then put all cards revealed this way that weren't put onto the battlefield on the bottom of your library in a random order\.?$/i,
    'reveal the top $1 cards for auras with mana value $1 or less, the rest on the bottom');
  return settleBatch29b(t, g);
}
// (settleBatch29 continued: Quantum Quandrix … Witherbloom)
function settleBatch29b(t, g) {
  // Cobra Trap: its alternative cost isn't offered (the condition isn't tracked); the rest is the spell
  t = t.replace(/^if a noncreature permanent under your control was destroyed this turn by a spell or ability an opponent controlled, you may pay \{g\} rather than pay this spell's mana cost\.\s*/i, '');
  // Primal Empathy: "draw a card if you control a creature with the greatest power among creatures on the battlefield. Otherwise, put a +1/+1 counter on
  // a creature you control." (your best one)
  t = t.replace(/^draw a card if you control a creature with the greatest power among creatures on the battlefield\. otherwise, put a \+1\/\+1 counter on a creature you control\.?$/i, 'empathy: draw with the biggest creature, else a +1/+1 counter');
  // Novijen: "Put a +1/+1 counter on each creature that entered this turn." (yours)
  t = t.replace(/^put a \+1\/\+1 counter on each creature that entered this turn\.?$/i, 'put a +1/+1 counter on each creature of yours that entered this turn');
  // Plaxmanta, Patagia Viper: "sacrifice it unless {G} was spent to cast it" (kept when your lands make that color)
  t = t.replace(/^sacrifice it unless \{([WUBRG])\} was spent to cast it\.?$/i, 'sacrifice it unless your lands make {$1}');
  // Skullwinder: "return target card from your graveyard to your hand, then choose an opponent. That player returns a card from their graveyard to their hand."
  t = t.replace(/^return target card from your graveyard to your hand, then choose an opponent\. that player returns a card from their graveyard to their hand\.?$/i,
    'return your best card from your graveyard to your hand. the opponent returns its best card from its graveyard to its hand');
  // Biomantic Mastery: "Draw a card for each creature target player controls, then draw a card for each creature another target player controls."
  t = t.replace(/^draw a card for each creature target player controls, then draw a card for each creature another target player controls\.?$/i, 'draw a card for each creature on the battlefield');
  // Snakeform: "Until end of turn, target creature loses all abilities and becomes a green Snake with base power and toughness 1/1." (the opponent's best)
  t = t.replace(/^until end of turn, target creature loses all abilities and becomes an? \w+ (\w+) with base power and toughness (\d+)\/(\d+)\.?/i, "the opponent's best creature loses all abilities and is a $2/$3 $1 until end of turn.");
  // Mirror Match: "For each creature attacking you or a planeswalker you control, create a token that's a copy of that creature and that's blocking that
  // creature. Exile those tokens at end of combat." (each copy fights its attacker; the timing isn't checked)
  t = t.replace(/^(?:cast this spell only during the declare blockers step\. )?for each creature attacking you or a planeswalker you control, create a token that's a copy of that creature and that's blocking that creature\. exile those tokens at end of combat\.?$/i,
    'a copy of each attacker fights it');
  // Day of the Dragons: "exile all creatures you control. Then create that many 5/5 red Dragon creature tokens with flying." / "sacrifice all Dragons you
  // control. Then return the exiled cards to the battlefield under your control."
  t = t.replace(/^exile all creatures you control\. then create that many (\d+\/\d+ [a-z ]+? creature tokens with [a-z]+)\.?$/i, 'exile your creatures with this, as many $1');
  t = t.replace(/^sacrifice all (\w+?)s you control\. then return the exiled cards to the battlefield under your control\.?$/i, 'sacrifice your $1s and return the cards exiled with this');
  // Marionette Master: "target opponent loses life equal to this creature's power"
  t = t.replace(/^target opponent loses life equal to (this creature's|its) power\.?$/i, "each opponent loses X life, where X is this creature's power");
  // Armix: "you may discard a card. When you do, target creature defending player controls gets -X/-X until end of turn, where X is the number of
  // artifacts you control plus the number of artifact cards in your graveyard."
  t = t.replace(/^(?:you may )?discard a card\. when you do, target creature defending player controls gets -x\/-x until end of turn, where x is the number of artifacts you control plus the number of artifact cards in your graveyard\.?$/i,
    'discard a spare card to shrink the opponent\'s best creature by your artifacts');
  // Chrome Courier: "reveal the top two cards of your library. Put one of them into your hand and the other into your graveyard. If you put an artifact
  // card into your hand this way, you gain 3 life."
  t = t.replace(/^reveal the top two cards of your library\. put one of them into your hand and the other into your graveyard\. if you put an artifact card into your hand this way, you gain (\w+) life\.?$/i,
    'reveal two: one into your hand, an artifact for $1 life');
  // Urza's Ruinous Blast: "Exile all nonland permanents that aren't legendary."
  t = t.replace(/^exile all nonland permanents that aren't legendary\.?$/i, 'exile all nonlegendary nonland permanents');
  // Liquimetal Torque: "Target nonland permanent becomes an artifact in addition to its other types until end of turn." (your best nonartifact creature)
  t = t.replace(/^target nonland permanent becomes an artifact in addition to its other types until end of turn\.?$/i, 'your best nonartifact creature is an artifact until end of turn');
  // Tawnos, Solemn Survivor: "Create a token that's a copy of the exiled card, except it's an artifact in addition to its other types." (app.js: lastExiledCard)
  t = t.replace(/^create a token that's a copy of the exiled card, except it's an artifact in addition to its other types\./i, 'copy the card exiled for this as an artifact token.');
  // Sanwell: "exile the top six cards of your library. You may cast a Vehicle or artifact creature spell from among them. Then put the rest on the bottom of
  // your library in a random order." (the best one castable this turn)
  t = t.replace(/^exile the top (\w+) cards of your library\. you may cast a vehicle or artifact creature spell from among them\. then put the rest on the bottom of your library in a random order\.?$/i,
    'exile the top $1 cards, a vehicle or artifact creature among them castable this turn');
  // Scholar of New Horizons: "Search your library for a Plains card and reveal it. If an opponent controls more lands than you, you may put that card onto
  // the battlefield tapped. If you don't put the card onto the battlefield, put it into your hand. Then shuffle."
  t = t.replace(/^search your library for a (\w+) card and reveal it\. if an opponent controls more lands than you, you may put that card onto the battlefield tapped\. if you don't put the card onto the battlefield, put it into your hand\. then shuffle\.?$/i,
    'fetch a $1, onto the battlefield tapped if behind on lands');
  // March of Progress: "Choose target artifact creature you control. For each creature chosen this way, create a token that's a copy of it." (overloaded:
  // each of them)
  t = t.replace(/^choose (target|each) artifact creature you control\. for each creature chosen this way, create a token that's a copy of it\./i, (all, w) => `copy ${/each/i.test(w) ? 'each' : 'your best'} artifact creature.`);
  // Wreck Hunter: "choose target player. You create a tapped Powerstone token for each nonland card in that player's graveyard that was put there from the
  // battlefield this turn." (the opponent)
  t = t.replace(/^choose target player\. you create a tapped (\w+) token for each nonland card in that player's graveyard that was put there from the battlefield this turn\.?$/i, 'tapped $1s for the nonland cards the opponent lost from the battlefield this turn');
  // Kayla's Music Box: "Look at the top card of your library, then exile it face down." / "Until end of turn, you may play cards you own exiled with …"
  t = t.replace(/^look at the top card of your library, then exile it face down\.?$/i, 'exile your top card with this artifact');
  t = t.replace(/^until end of turn, you may play cards you own exiled with (?:this artifact|.+?)\.?$/i, 'the cards exiled with this artifact are playable this turn');
  // Willowdusk: "Choose another target creature. Put a number of +1/+1 counters on it equal to the amount of life you gained this turn or the amount of life you
  // lost this turn, whichever is greater."
  t = t.replace(/^choose another target creature\. put a number of \+1\/\+1 counters on it equal to the amount of life you gained this turn or the amount of life you lost this turn, whichever is greater\./i,
    'counters on your best other creature for the life you gained or lost this turn.');
  // Ob Nixilis Reignited's −8: 'Target opponent gets an emblem with "Whenever a player draws a card, you lose 2 life."' (opponentActed)
  t = t.replace(/^target opponent gets an emblem with "(.+)"\.?$/i, 'the opponent gets an emblem: $1');
  // Marshland Bloodcaster: "Rather than pay the mana cost of the next spell you cast this turn, you may pay life equal to that spell's mana value." (costChoices)
  t = t.replace(/^rather than pay the mana cost of the next spell you cast this turn, you may pay life equal to that spell's mana value\.?$/i, 'your next spell this turn may be paid for with life');
  // Tivash: "if you gained life this turn, you may pay X life, where X is the amount of life you gained this turn. If you do, create an X/X black Demon
  // creature token with flying." (when it leaves you above 10)
  t = t.replace(/^if you gained life this turn, you may pay x life, where x is the amount of life you gained this turn\. if you do, create an x\/x (.+? creature token with flying)\.?$/i, 'pay the life you gained this turn for an X/X $1');
  // Yedora: "you may return it to the battlefield face down under its owner's control. It's a Forest land." (the card stays exiled under a Forest token)
  t = t.replace(/^(?:you may )?return it to the battlefield face down under its owner's control\. it's a forest land\.?$/i, 'it becomes a forest land');
  // Gluttonous Troll: "create a number of Food tokens equal to the number of opponents you have" (one)
  t = t.replace(/^create a number of (\w+) tokens equal to the number of opponents you have\.?$/i, 'create a $1 token');
  // Sapling of Colfenor: "reveal the top card of your library. If it's a creature card, you gain life equal to that card's toughness, lose life equal to its
  // power, then put it into your hand."
  t = t.replace(/^reveal the top card of your library\. if it's a creature card, you gain life equal to that card's toughness, lose life equal to its power, then put it into your hand\.?$/i, 'sapling: a creature on top into your hand for its toughness minus its power in life');
  // Revival Experiment: "For each permanent type, return up to one card of that type from your graveyard to the battlefield. You lose 3 life for each card
  // returned this way."
  t = t.replace(/^for each permanent type, return up to one card of that type from your graveyard to the battlefield\. you lose (\w+) life for each card returned this way\./i, 'revive one card of each permanent type, $1 life each.');
  // Deadly Tempest: "Destroy all creatures. Each player loses life equal to the number of creatures they controlled that were destroyed this way."
  t = t.replace(/^destroy all creatures\. each player loses life equal to the number of creatures they controlled that were destroyed this way\.?$/i, 'destroy all creatures, each player losing a life for each of theirs');
  // Suffer the Past: "Exile X target cards from target player's graveyard. For each card exiled this way, that player loses 1 life and you gain 1 life."
  t = t.replace(/^exile (x|\d+) target cards from target player's graveyard\. for each card exiled this way, that player loses (\d+) life and you gain \2 life\.?$/i, "exile $1 cards from the opponent's graveyard, draining $2 for each");
  // Elixir of Immortality: "Shuffle this artifact and your graveyard into their owner's library."
  t = t.replace(/^shuffle this artifact and your graveyard into their owner's library\.?$/i, 'shuffle this artifact and your graveyard into your library');
  // Sun Droplet: "you may remove a charge counter from this artifact. If you do, you gain 1 life."
  t = t.replace(/^(?:you may )?remove an? ([\w+/-]+) counter from this \w+\. if you do, you gain (\w+) life\.?$/i, 'remove a $1 counter from this permanent to gain $2 life');
  // Fertilid: "Target player searches their library for a basic land card, puts it onto the battlefield tapped, then shuffles." (you)
  t = t.replace(/^target player searches their library for a basic land card, puts it onto the battlefield tapped, then shuffles\.?$/i, 'search your library for a basic land card, put it onto the battlefield tapped, then shuffle');
  // Squallmonger: "This creature deals 1 damage to each creature with flying and each player. Any player may activate this ability." (only you do here)
  t = t.replace(/^(this creature) deals (\d+) damage to each creature with flying and each player\. any player may activate this ability\.?$/i, '$1 deals $2 damage to each creature with flying. $1 deals $2 damage to each player');
  // Vish Kal: "Target creature gets -1/-1 until end of turn for each +1/+1 counter removed this way." (app.js's removedCount)
  t = t.replace(/^target creature gets -1\/-1 until end of turn for each [\w+/-]+ counter removed this way\.?$/i, () => { const n = g ? g.removedCount || 0 : 1; return `target creature gets -${n}/-${n} until end of turn`; });
  // Alliance of Arms: "Starting with you, each player may pay any amount of mana. Each player creates X 1/1 white Soldier creature tokens, where X is the
  // total amount of mana paid this way." (you pay what's untapped; Opp pays nothing)
  t = t.replace(/^starting with you, each player may pay any amount of mana\. each player creates x (.+?), where x is the total amount of mana paid this way\.?$/i, 'join forces for $1');
  // Bestial Menace: "Create a 1/1 green Snake creature token, a 2/2 green Wolf creature token, and a 3/3 green Elephant creature token."
  t = t.replace(/^create (an? \d+\/\d+ [a-z ]+? creature token), (an? \d+\/\d+ [a-z ]+? creature token),? and (an? \d+\/\d+ [a-z ]+? creature token)\.?$/i, 'create $1. create $2. create $3');
  // Hex: "Destroy six target creatures." (the opponent's six best)
  t = t.replace(/^destroy (six|five|four|three|two) target creatures\.?$/i, "destroy the opponent's $1 best creatures");
  // Footbottom Feast: "Put any number of target creature cards from your graveyard on top of your library." (your best one)
  t = t.replace(/^put any number of target creature cards from your graveyard on top of your library\./i, 'put your best creature card from your graveyard on top of your library.');
  // Nemesis Trap, Tegwyll's Scouring: their other ways to cast aren't offered
  t = t.replace(/^if a white creature is attacking, you may pay \{b\}\{b\} rather than pay this spell's mana cost\.\s*/i, '');
  t = t.replace(/^you may cast this spell as though it had flash by tapping three untapped creatures you control with flying in addition to paying its other costs\.\s*/i, '');
  // Acorn Catapult: "That permanent's controller or that player creates a 1/1 green Squirrel creature token." (the opponent's)
  t = t.replace(/^that permanent's controller or that player creates (an? .+? creature token)\.?$/i, 'each opponent creates $1');
  // Soul Snare: "Exile target creature that's attacking you or a planeswalker you control." (the best one)
  t = t.replace(/^exile target creature that's attacking you or a planeswalker you control\.?$/i, "exile the opponent's best attacking creature");
  // Shadow Puppeteers: "you may have it become a red Dragon with base power and toughness 4/4 in addition to its other colors and types until end of turn"
  t = t.replace(/^(?:you may )?have it become a red dragon with base power and toughness (\d+)\/(\d+) in addition to its other colors and types until end of turn\.?$/i, 'it becomes a $1/$2 Dragon until end of turn, if bigger');
  // Blightwing Bandit: "look at the top card of that player's library, then exile it face down. You may play that card for as long as it remains exiled,
  // and mana of any type can be spent to cast it."
  t = t.replace(/^look at the top card of that player's library, then exile it face down\. you may play that card for as long as it remains exiled, and mana of any type can be spent to cast it\.?$/i,
    "exile the top card of that player's library to cast this turn, with any mana");
  // Nettling Nuisance: 'that player creates a 4/2 red Pirate creature token with "This token can't block." The token is goaded for the rest of the game.'
  t = t.replace(/^that player creates (an? \d+\/\d+ [a-z ]+? creature token with "this token can't block\.") the token is goaded for the rest of the game\.?$/i, 'the opponent creates a goaded $1');
  // Hullbreaker Horror's mode: "Return target spell you don't control to its owner's hand." (a spell of the opponent's waiting on the stack)
  // Nightmare Unmaking: "Exile each creature with power greater (less) than the number of cards in your hand."
  t = t.replace(/^exile each creature with power (greater|less) than the number of cards in your hand\.?$/i, 'exile each creature with power $1 than your hand size');
  // Rankle's modes: "Each player discards a card." / "Each player loses 1 life and draws a card."
  t = t.replace(/^each player loses (\w+) life and draws a card\.?$/i, 'each player loses $1 life. each player draws a card');
  // Thrilling Encore: "Put onto the battlefield under your control all creature cards in all graveyards that were put there from the battlefield this turn."
  t = t.replace(/^put onto the battlefield under your control all creature cards in all graveyards that were put there from the battlefield this turn\.?$/i, 'take every creature card that died this turn');
  // Nymris: "look at the top two cards of your library. Put one of those cards into your hand and the other into your graveyard."
  t = t.replace(/^look at the top (\w+) cards of your library\. put one of those cards into your hand and the other into your graveyard\.?$/i, 'dig the top $1 cards: one into your hand, the rest into your graveyard');
  // Oona: "Choose a color. Target opponent exiles the top X cards of their library. For each card of the chosen color exiled this way, create a 1/1 blue
  // and black Faerie Rogue creature token with flying." (X filled in; the most common color among them)
  t = t.replace(/^choose a color\. target opponent exiles the top (x|\d+) cards of their library\. for each card of the chosen color exiled this way, (create .+?)\.?$/i, "the opponent exiles its top $1 cards: $2 for each of the commonest color");
  // Spell Stutter: "Counter target spell unless its controller pays {2} plus an additional {1} for each Faerie you control."
  t = t.replace(/^counter target spell unless its controller pays \{(\d+)\} plus an additional \{1\} for each (\w+) you control\.?$/i, (all, n, k) => `Counter target spell unless its controller pays {${Number(n) + (g ? permanents(g).filter(c => isA(c, k)).length : 0)}}.`);
  // Run Away Together: "Choose two target creatures controlled by different players. Return those creatures to their owners' hands." (your weakest, the
  // opponent's best)
  t = t.replace(/^choose two target creatures controlled by different players\. return those creatures to their owners' hands\.?$/i, "return your weakest creature and the opponent's best to their owners' hands");
  // Halo Forager: "you may pay {X}. When you do, you may cast target instant or sorcery card with mana value X from a graveyard without paying its mana cost.
  // If that spell would be put into a graveyard, exile it instead." (the best one there's mana for)
  t = t.replace(/^(?:you may )?pay \{x\}(?:\. when you do,| to do ")\s*you may cast target instant or sorcery card with mana value x from a graveyard without paying its mana cost\. if that spell would be put into a graveyard, exile it instead\.?"?$/i,
    'pay for the best instant or sorcery card in a graveyard and cast it free, exiled');
  // Launch the Fleet: 'Until end of turn, any number of target creatures each gain "Whenever this creature attacks, …"' (each of yours; strive isn't paid)
  t = t.replace(/^until end of turn, any number of target creatures each gain "(.+)"\.?$/i, 'your creatures each gain until end of turn: $1');
  // Entrapment Maneuver: "Target player sacrifices an attacking creature of their choice. You create X 1/1 white Soldier creature tokens, where X is that
  // creature's toughness."
  t = t.replace(/^target player sacrifices an attacking creature of their choice\. you create x (.+?), where x is that creature's toughness\.?$/i, 'the opponent sacrifices an attacking creature, $1 for its toughness');
  // Triumph of Saint Katherine: "exile it and the top six cards of your library in a face-down pile. If you do, shuffle that pile and put it back on top
  // of your library."
  t = t.replace(/^exile it and the top (\w+) cards of your library in a face-down pile\. if you do, shuffle that pile and put it back on top of your library\.?$/i, 'shuffle it into the top $1 cards of your library');
  // Sister of Silence: "counter target instant spell, sorcery spell, activated ability, or triggered ability" (a spell of the opponent's on the stack)
  t = t.replace(/^counter target instant spell, sorcery spell, activated ability, or triggered ability\.?$/i, 'counter target instant or sorcery spell');
  // Company Commander: "create a number of 1/1 white Soldier creature tokens equal to the number of opponents you have" (one)
  t = t.replace(/^create a number of (\d+\/\d+ [a-z ]+? creature tokens?) equal to the number of opponents you have\.?$/i, (all, tok) => `create a ${tok.replace(/tokens$/i, 'token')}`);
  // Cybernetica Datasmith: "Target player draws a card. Another target player creates a 4/4 colorless Robot artifact creature token with "This token can't block.""
  t = t.replace(/^target player draws a card\. another target player creates (an? .+? token with "[^"]+")\.?$/i, 'draw a card. each opponent creates $1');
  // Exterminatus: "Nonland permanents your opponents control lose indestructible until end of turn. Destroy all nonland permanents."
  t = t.replace(/^nonland permanents your opponents control lose indestructible until end of turn\. destroy all nonland permanents\.?$/i, "destroy all nonland permanents, the opponent's indestructible ones too");
  // Inquisitor Eisenhorn: "investigate that many times" (that many filled in)
  t = t.replace(/^investigate (\w+) times\.?$/i, (all, n) => Array(toNumber(n) || Number(n) || 0).fill('investigate').join('. ') || 'investigate');
  // Neyam Shai Murad: "you may have that player return target permanent card from their graveyard to their hand. If you do, that player chooses a permanent
  // card in your graveyard, then you put it onto the battlefield under your control." (they give you your least valuable one)
  t = t.replace(/^(?:you may )?have that player return target permanent card from their graveyard to their hand\. if you do, that player chooses a permanent card in your graveyard, then you put it onto the battlefield under your control\.?$/i,
    'rogue trade: the opponent takes back a permanent card, you get your least valuable one back');
  // Sister Hospitaller: "You gain life equal to its mana value." (the card it returned)
  t = t.replace(/(^|\.\s+)you gain life equal to its mana value\.?$/i, '$1you gain life equal to the returned card\'s mana value');
  // Redemptor Dreadnought: "if a card is exiled with it, it gets +X/+X until end of turn, where X is the power of the exiled card."
  t = t.replace(/^if a card is exiled with it, it gets \+x\/\+x until end of turn, where x is the power of the exiled card\.?$/i, 'it gets +X/+X until end of turn for the card exiled with it');
  // And They Shall Know No Fear: "Choose a creature type. Creatures you control of the chosen type get +1/+0 and gain indestructible until end of turn."
  t = t.replace(/^choose a creature type\. creatures you control of the chosen type get \+(\d+)\/\+(\d+) and gain ([a-z]+) until end of turn\.?$/i, 'your most common creature type gets +$1/+$2 and gains $3 until end of turn');
  // Grey Knight Paragon: "destroy target attacking creature. If that creature is a Demon, exile it instead." (the opponent's best attacker)
  t = t.replace(/^destroy target attacking creature\. if that creature is an? (\w+), exile it instead\.?$/i, "destroy the opponent's best attacking creature, exiling it if a $1");
  // Highcliff Felidar: "for each opponent, choose a creature with the greatest power among creatures that player controls. Destroy those creatures."
  t = t.replace(/^for each opponent, choose a creature with the greatest power among creatures that player controls\. destroy those creatures\.?$/i, "destroy the opponent's most powerful creature");
  // Stalking Leonin: "secretly choose an opponent" (one opponent)
  t = t.replace(/^secretly choose an opponent\.?$/i, 'choose the opponent');
  // Phabine: "each player reveals the top card of their library. For each land card revealed this way, you create a 1/1 green and white Citizen creature
  // token. Then creatures you control get +1/+1 until end of turn for each nonland card revealed this way. Then each player draws a card."
  t = t.replace(/^each player reveals the top card of their library\. for each land card revealed this way, you (create .+?)\. then creatures you control get \+1\/\+1 until end of turn for each nonland card revealed this way\. then each player draws a card\.?$/i,
    'parley: $1 per land, +1/+1 per nonland');
  // Pack Leader: "prevent all combat damage that would be dealt this turn to Dogs you control." (read as indestructible)
  t = t.replace(/^prevent all combat damage that would be dealt this turn to (\w+?)s you control\.?$/i, 'your $1s gain indestructible until end of turn');
  // Hungry Lynx: "target opponent creates a 1/1 black Rat creature token with deathtouch"
  t = t.replace(/^target opponent creates (an? \d+\/\d+ [a-z ]+? creature token with [a-z]+)\.?$/i, 'each opponent creates $1');
  // Seht's Tiger: "you gain protection from the color of your choice until end of turn" (the opponent's main color; its creatures' combat damage)
  t = t.replace(/^you gain protection from the color of your choice until end of turn\.?$/i, "you gain protection from the opponent's main color until end of turn");
  // Mirror Entity: "Until end of turn, creatures you control have base power and toughness X/X and gain all creature types." (X filled in)
  t = t.replace(/^until end of turn, creatures you control have base power and toughness (\d+|x)\/(?:\d+|x) and gain all creature types\.?$/i, 'your creatures are $1/$1 of every type until end of turn');
  // Oreskos Explorer: "search your library for up to X Plains cards, where X is the number of players who control more lands than you. Reveal those cards,
  // put them into your hand, then shuffle."
  t = t.replace(/^search your library for up to x (\w+) cards, where x is the number of players who control more lands than you\. reveal those cards, put them into your hand, then shuffle\.?$/i, 'a $1 into your hand if behind on lands');
  // Temur Sabertooth: "You may return another creature you control to its owner's hand. If you do, this creature gains indestructible until end of turn."
  t = t.replace(/^(?:you may )?return another creature you control to its owner's hand\. if you do, (this creature) gains ([a-z]+) until end of turn\.?$/i, 'bounce your weakest other creature: $1 gains $2 until end of turn');
  // Nacatl War-Pride: "create X tokens that are copies of it and that are tapped and attacking, where X is the number of creatures defending player
  // controls. Exile the tokens at the beginning of the next end step."
  t = t.replace(/^create x tokens that are copies of it and that are tapped and attacking, where x is the number of creatures defending player controls\. exile the tokens at the beginning of the next end step\.?$/i, 'tapped and attacking copies of it, one per creature the opponent has, exiled at the end step');
  // Warp World
  t = t.replace(/^each player shuffles all permanents they own into their library, then reveals that many cards from the top of their library\. each player puts all artifact, creature, and land cards revealed this way onto the battlefield, then does the same for enchantment cards, then puts all cards revealed this way that weren't put onto the battlefield on the bottom of their library\.?$/i, 'warp world');
  // Masked Vandal: "you may exile a creature card from your graveyard. If you do, exile target artifact or enchantment an opponent controls."
  t = t.replace(/^(?:you may )?exile a creature card from your graveyard\. if you do, exile target (artifact or enchantment) an opponent controls\.?$/i, "exile a creature card from your graveyard to exile the opponent's best $1");
  // Lurking Predators: "reveal the top card of your library. If it's a creature card, put it onto the battlefield. Otherwise, you may put that card on the bottom
  // of your library." (a land goes to the bottom)
  t = t.replace(/^reveal the top card of your library\. if it's a creature card, put it onto the battlefield\. otherwise, you may put that card on the bottom of your library\.?$/i, 'a creature on top onto the battlefield, a land to the bottom');
  // Showdown of the Skalds II, III: "Whenever you cast a spell this turn, put a +1/+1 counter on target creature you control." (spellCast: s.skalds)
  t = t.replace(/^whenever you cast a spell this turn, put a \+1\/\+1 counter on target creature you control\.?$/i, 'skalds: +1/+1 counters as you cast spells this turn');
  // The Beamtown Bullies: "Target opponent whose turn it is puts target nonlegendary creature card from your graveyard onto the battlefield under their control.
  // It gains haste. Goad it. At the beginning of the next end step, exile it."
  t = t.replace(/^target opponent whose turn it is puts target nonlegendary creature card from your graveyard onto the battlefield under their control\. it gains haste\. goad it\. at the beginning of the next end step, exile it\.?$/i,
    'the opponent gets your weakest nonlegendary creature card, goaded with haste until the end step');
  // Mezzio Mugger: "exile the top card of each player's library. You may play those cards this turn, and you may spend mana as though it were mana of any color …"
  t = t.replace(/^exile the top card of each player's library\. you may play those cards this turn, and you may spend mana as though it were mana of any color to cast those spells\.?$/i, "exile the top one card of your library to play this turn. exile the top card of that player's library to cast this turn, with any mana");
  // Bellowing Mauler: "each player loses 4 life unless they sacrifice a nontoken creature of their choice"
  t = t.replace(/^each player loses (\w+) life unless they sacrifice a nontoken creature of their choice\.?$/i, 'each player loses $1 life or sacrifices a nontoken creature');
  // Grime Gorger: "exile up to one card of each card type from defending player's graveyard. Put a +1/+1 counter on this creature for each card exiled this way."
  t = t.replace(/^exile up to one card of each card type from defending player's graveyard\. put a \+1\/\+1 counter on this creature for each card exiled this way\.?$/i, "gorge on the opponent's graveyard");
  // First Responder: "you may return another creature you control to its owner's hand, then put a number of +1/+1 counters equal to that creature's power on
  // this creature." (one with an enters ability)
  t = t.replace(/^(?:you may )?return another creature you control to its owner's hand, then put a number of \+1\/\+1 counters equal to that creature's power on this creature\.?$/i, 'respond: bounce your best creature with an enters ability for counters');
  // World Shaper: "you may mill three cards."
  t = t.replace(/^(?:you may )?mill (\w+) cards\.$/i, 'mill $1 cards');
  // Riveteers Confluence: "deals 1 damage to each creature and planeswalker you don't control"
  t = t.replace(/^(.+?) deals (\d+) damage to each creature and planeswalker you don't control\.?$/i, '$1 deals $2 damage to each creature your opponents control');
  // Riveteers Charm: "Target opponent sacrifices a creature or planeswalker they control with the greatest mana value among creatures and planeswalkers they
  // control." / "Exile the top three cards of your library. Until your next end step, you may play those cards." (this turn)
  t = t.replace(/^target opponent sacrifices a creature or planeswalker they control with the greatest mana value among creatures and planeswalkers they control\.?$/i, "the opponent sacrifices its costliest creature or planeswalker");
  t = t.replace(/^exile the top (\w+) cards of your library\. until your next end step, you may play those cards\.?$/i, 'exile the top $1 cards of your library to play this turn');
  // Protection Racket: "repeat the following process for each opponent in turn order. Reveal the top card of your library. That player may pay life equal to
  // that card's mana value. If they do, exile that card. Otherwise, put it into your hand." (Opp pays when it can spare it: mana value 3 or less)
  t = t.replace(/^repeat the following process for each opponent in turn order\. reveal the top card of your library\. that player may pay life equal to that card's mana value\. if they do, exile that card\. otherwise, put it into your hand\.?$/i, 'racket');
  // Turf War: "for each player, put a contested counter on target land that player controls" (each side's best land; combat damage: hitCreature's land grab)
  t = t.replace(/^for each player, put a contested counter on target land that player controls\.?$/i, 'a contested counter on each side\'s best land');
  // Next of Kin: "you may put a creature card you own with lesser mana value from your hand or from the command zone onto the battlefield. If you do, return
  // this card to the battlefield attached to that creature at the beginning of the next end step."
  t = t.replace(/^(?:you may )?put a creature card you own with lesser mana value from your hand or from the command zone onto the battlefield\. if you do, return this card to the battlefield attached to that creature at the beginning of the next end step\.?$/i, 'next of kin');
  // Titan Hunter: "if no creatures died this turn, …"
  t = t.replace(/^if no creatures died this turn, /i, 'if no creature died this turn, ');
  // Fireflux Squad: "you may exile another target attacking creature you control. If you do, reveal cards from the top of your library until you reveal a
  // creature card. Put that card onto the battlefield tapped and attacking and the rest on the bottom of your library in a random order." (a cheap one)
  t = t.replace(/^(?:you may )?exile another target attacking creature you control\. if you do, reveal cards from the top of your library until you reveal a creature card\. put that card onto the battlefield tapped and attacking and the rest on the bottom of your library in a random order\.?$/i,
    'trade a cheap other attacker for the next creature card of your library, tapped and attacking');
  // Bounty Agent: "Destroy target legendary permanent that's an artifact, creature, or enchantment."
  t = t.replace(/^destroy target legendary permanent that's an artifact, creature, or enchantment\.?$/i, 'destroy target legendary artifact, creature, or enchantment');
  // Call the Coppercoats (strive: one opponent): "Choose any number of target opponents. Create X 1/1 white Human Soldier creature tokens, where X is the
  // number of creatures those opponents control."
  t = t.replace(/^choose any number of target opponents\. (create x .+? tokens), where x is the number of creatures those opponents control\.?$/i, '$1, where x is the number of creatures your opponents control');
  // Crackling Doom: "Each opponent sacrifices a creature with the greatest power among creatures that player controls."
  t = t.replace(/(^|\. )each opponent sacrifices a creature with the greatest power among creatures that player controls\.?$/i, '$1target opponent sacrifices a creature with the greatest power among creatures they control');
  // Ruthless Deathfang: "target opponent sacrifices a creature of their choice" (one opponent)
  t = t.replace(/^target opponent sacrifices a creature of their choice\.?$/i, 'each opponent sacrifices a creature of their choice');
  // Stitcher Geralf: "Each player mills three cards. Exile up to two creature cards put into graveyards this way. Create an X/X blue Zombie creature token,
  // where X is the total power of the cards exiled this way."
  t = t.replace(/^each player mills (\w+) cards\. exile up to two creature cards put into graveyards this way\. create an x\/x blue zombie creature token, where x is the total power of the cards exiled this way\.?$/i,
    'each player mills $1 cards, and the two strongest creature cards milled are exiled for an x/x zombie');
  // Hour of Eternity: "Exile X target creature cards from your graveyard. For each card exiled this way, create a token that's a copy of that card, except
  // it's a 4/4 black Zombie."
  t = t.replace(/^exile (x|\d+) target creature cards from your graveyard\. for each card exiled this way, create a token that's a copy of that card, except it's a (\d+)\/(\d+) black zombie\.?$/i,
    'exile your $1 best creature cards from your graveyard as $2/$3 zombie token copies');
  // Dark Salvation: "Target player creates X 2/2 black Zombie creature tokens, then up to one target creature gets -1/-1 until end of turn for each Zombie
  // that player controls." (you make them; the opponent's best creature it kills, else its biggest)
  t = t.replace(/^target player creates (x|\d+) (2\/2 black zombie creature tokens), then up to one target creature gets -1\/-1 until end of turn for each zombie that player controls\.?$/i,
    'create $1 $2. shrink an opponent\'s creature by your zombie count');
  // Empty the Laboratory: "Sacrifice X Zombies, then reveal cards from the top of your library until you reveal a number of Zombie creature cards equal to the
  // number of Zombies sacrificed this way. Put those cards onto the battlefield and the rest on the bottom of your library in a random order."
  t = t.replace(/^sacrifice (x|\d+) zombies, then reveal cards from the top of your library until you reveal a number of zombie creature cards equal to the number of zombies sacrificed this way\. put those cards onto the battlefield and the rest on the bottom of your library in a random order\.?$/i,
    'sacrifice $1 zombies for as many zombie creature cards from the top of your library');
  // Ghouls' Night Out: "For each player, choose a creature card in that player's graveyard. Put those cards onto the battlefield under your control. They're
  // black Zombies in addition to their other colors and types and they gain decayed."
  t = t.replace(/^for each player, choose a creature card in that player's graveyard\. put those cards onto the battlefield under your control\. they're black zombies in addition to their other colors and types and they gain decayed\.?$/i,
    'the best creature card of each graveyard joins you as a zombie with decayed');
  // Ravenous Rotbelly: "you may sacrifice up to three Zombies. When you sacrifice one or more Zombies this way, each opponent sacrifices that many creatures
  // of their choice." (your cheapest other Zombies, no more than the opponent has creatures)
  t = t.replace(/^(?:you may )?sacrifice up to (\w+) zombies\. when you sacrifice one or more zombies this way, each opponent sacrifices that many creatures of their choice\.?$/i,
    'sacrifice up to $1 cheap other zombies, and the opponent as many creatures');
  // Shadow Kin: "Each player mills three cards. You may exile a creature card from among the cards milled this way. If you do, this creature becomes a copy
  // of that card, except it has this ability."
  t = t.replace(/^each player mills (\w+) cards\. you may exile a creature card from among the cards milled this way\. if you do, this creature becomes a copy of that card, except it has this ability\.?$/i,
    'each player mills $1 cards. become a copy of the best creature card milled this way, keeping this ability');
  // Gorex: "choose a card at random exiled with Gorex and put that card into its owner's hand"
  t = t.replace(/^choose a card at random exiled with (.+?) and put that card into its owner's hand\.?$/i, 'return a random card exiled with $1 to its owner\'s hand');
  // Odric, Master Tactician: "you choose which creatures block this combat and how those creatures block" (you'd have none block)
  t = t.replace(/^you choose which creatures block this combat and how those creatures block\.?$/i, "creatures your opponents control can't block this combat");
  return settleNear(t, g);
}
