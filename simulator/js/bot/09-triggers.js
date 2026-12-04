/*
 * The computer opponent (Opp), part 9 of 11: 09-triggers.js
 *
 * "Unless that player pays", counterspell extras and delayed draws; cycling; plainLine (whole lines
 * read through wp-lines.js and skip-lines.js); and the triggers for phases, attacks, deaths and
 * counters, and activated abilities.
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';

// ---------- "unless that player pays", counterspell extras, delayed draws ----------

// Rhystic Study ("Whenever an opponent casts a spell, you may draw a card unless that player pays
// {1}.") and Smothering Tithe ("Whenever an opponent draws a card, that player may pay {2}. If the
// player doesn't, you create a Treasure token."). A request: { cost, why, payer: 'you' | 'opp',
// gets: 'you' | 'opp', draw: n, token: kind }. You're asked when you're the one paying
// (ctx.payTax, app.js); Opp pays for Rhystic Study when it can, never for Smothering Tithe.
function taxRequests(game, s, line, w, event, spell = null, defOf = null) {
  const payer = s === game ? 'you' : 'opp';
  const gets = payer === 'you' ? 'opp' : 'you';
  let m = /^whenever an opponent casts a (noncreature )?spell, (?:you may )?draw (\w+) cards? unless that player pays ((?:\{[^}]+\})+)\.?$/i.exec(line); // Mystic Remora: "noncreature"
  if (m && event === 'cast' && !(m[1] && spell && G.isCreature(spell))) return { cost: m[3], why: w.name, payer, gets, draw: toNumber(m[2]) || 1 };
  m = /^whenever an opponent draws a card, that player may pay ((?:\{[^}]+\})+)\. if the player doesn't, you create an? (\w+) token\.?$/i.exec(line);
  if (m && event === 'draw') return { cost: m[1], why: w.name, payer, gets, token: m[2].toLowerCase() };
  // Spelltithe Enforcer: "Whenever an opponent casts a spell, that player sacrifices a permanent of their choice unless they pay {1}."
  m = SAC_TAX.exec(line);
  if (m && event === 'cast') return { cost: m[1], why: w.name, payer, gets, sac: 1 };
  // Esper Sentinel: "Whenever an opponent casts their first noncreature spell each turn, draw a card unless that player pays {X}, where X is
  // this creature's power."
  if (ESPER.test(line) && event === 'cast' && spell && !G.isCreature(spell) && (s.castThisTurn || []).filter(x => !/\bcreature\b/i.test(front(x.typeLine || ''))).length === 1) {
    const pow = Math.max(0, stats(w, factsOf(w, defOf || (() => null))).pow);
    return { cost: `{${pow}}`, why: w.name, payer, gets, draw: 1 };
  }
  return null;
}
const ESPER = /^whenever an opponent casts their first noncreature spell each turn, draw a card unless that player pays \{x\}, where x is this creature's power\.?$/i;
const SAC_TAX = /^whenever an opponent casts a spell, that player sacrifices a permanent of their choice unless they pay ((?:\{[^}]+\})+)\.?$/i;
const TAX_WATCH = [ESPER, SAC_TAX, /^whenever an opponent casts a (?:noncreature )?spell, (?:you may )?draw (\w+) cards? unless that player pays ((?:\{[^}]+\})+)\.?$/i,
  /^whenever an opponent draws a card, that player may pay ((?:\{[^}]+\})+)\. if the player doesn't, you create an? (\w+) token\.?$/i];
// Table s cast a spell (event 'cast') or drew n cards ('draw'): the other side's watchers.
// Krang: "If a player drawing a card causes a triggered ability of a permanent you control to trigger, that ability triggers an additional
// time." How many times table t's draw triggers go off.
const KRANG = /^if a player drawing a card causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i;
const krangs = (t, defOf) => 1 + permanents(t).filter(w => oracleLines(w, defOf).some(l => KRANG.test(l))).length;
const ORDINAL_DRAW = /^when(?:ever)? you draw your ((?:first|second|third|fourth|fifth)(?: or (?:first|second|third|fourth|fifth))?) card (?:in a|each) turn, (?:you may )?(.+)$/i;
let drawWatching = 0; // a "whenever an opponent draws a card, draw …" running now (Consecrated Sphinx)
function opponentActed(game, s, event, n, defOf, ctx, spell) {
  if (!game.bot) return;
  const other = s === game ? game.bot.s : game;
  // Curse of Fool's Wisdom (the other side's, on s): 2 life each card drawn
  if (event === 'draw' && !drawWatching) { const pp = permanents(other).filter(w => w.enchantPlayer && oracleLines(w, defOf).some(l => NEAR.POSSESSION_DRAW.test(l))).length; if (pp) { drawWatching++; try { G.drawCards(other, pp * (n || 1), other !== game); } finally { drawWatching--; } } } // Psychic Possession
  if (event === 'draw') permanents(other).filter(w => oracleLines(w, defOf).some(l => NEAR.FOOLS_WISDOM.test(l))).forEach(() => { addLife(game, s === game ? 'you' : 'opp', -2 * (n || 1)); addLife(game, s === game ? 'opp' : 'you', 2 * (n || 1)); });
  // Spiteful Visions (anyone's): 1 damage to the player who drew, for each card
  if (event === 'draw') [s, other].forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.SPITEFUL.test(l))).forEach(w => damagePlayer(game, s === game ? 'you' : 'opp', n || 1, w.name, defOf)));
  // Trouble in Pairs (the other side's): s drew its second card this turn
  if (event === 'draw' && (s.drawnThisTurn || 0) >= 2 && (s.drawnThisTurn || 0) - (n || 1) < 2) permanents(other).filter(w => oracleLines(w, defOf).some(l => NEAR.TROUBLE.test(l))).forEach(() => G.drawCards(other, 1, other !== game));
  // Wedding Ring: the opponent with a Wedding Ring draws on its turn: you draw too
  if (event === 'draw' && !s.offTurn) for (const w of permanents(other)) { const wr = oracleLines(w, defOf).map(l => NEAR.WEDDING_DRAW.exec(l)).find(Boolean); if (wr && permanents(s).some(c => c.name === wr[1])) G.drawCards(other, n || 1, other !== game); }
  // Inquisitor Eisenhorn: the first card s draws each turn, revealed (the newest card in hand): an instant or sorcery makes Cherubael
  if (event === 'draw' && s.eisenhornTurn !== s.turn) {
    s.eisenhornTurn = s.turn;
    const drawn = s.cards[s.zones.hand[s.zones.hand.length - n]];
    for (const w of permanents(s)) {
      const ei = oracleLines(w, defOf).map(l => B29.EISENHORN.exec(l)).find(Boolean);
      if (ei && drawn && /\b(instant|sorcery)\b/i.test(front(drawn.typeLine || ''))) runEffect(s, `create ${ei[1].replace(/^cherubael, a legendary /i, 'a ')}`, { self: w, defOf, other });
    }
  }
  // Alms Collector (the other side's): "If an opponent would draw two or more cards, instead you and that player each draw a card." (all but one go back)
  if (event === 'draw' && n >= 2 && permanents(other).some(w => oracleLines(w, defOf).some(l => B29.ALMS.test(l)))) {
    const back = s.zones.hand.slice(-(n - 1));
    back.reverse().forEach(iid => G.move(s, iid, 'library'));
    G.drawCards(other, 1, other !== game);
    G.log(s, 'Alms Collector: only one card was drawn; the Collector\'s controller drew one too.');
  }
  // Ob Nixilis Reignited's emblem: "Whenever a player draws a card, you lose 2 life." (its owner, for anyone's draws)
  if (event === 'draw') for (const t of [game, game.bot.s]) for (const e of t.emblems || []) { const ob = /^whenever a player draws a card, you lose (\w+) life\.?$/i.exec(e.text || ''); if (ob) addLife(game, t === game ? 'you' : 'opp', -toNumber(ob[1]) * n); }
  // The drawing player's own "Whenever you draw a card" (Psychosis Crawler) and "… your second card
  // each turn" (Thopter Fabricator); the other side's "… draws their second card each turn".
  if (event === 'draw') {
    if (s.drawTurn !== s.turn) { s.drawTurn = s.turn; s.drawCount = 0; }
    const before = s.drawCount;
    s.drawCount += n;
    const second = before < 2 && s.drawCount >= 2;
    if (s.offTurn) permanents(s).forEach(w => { const wd = oracleLines(w, defOf).map(l => NEAR.WATCHER_DRAW.exec(l)).find(Boolean); if (wd) for (let i = 0; i < n; i++) runEffect(s, wd[1], { self: w, defOf }); }); // The Watcher in the Water
    // Molecule Man: "Nonland cards in your hand have miracle {0}." The first card drawn this turn can be cast for free: yours is
    // marked (app.js's castCost), Opp casts its own right away.
    // A card's own "Miracle {1}{U}" (Devastation Tide): cast for that cost (c.miracleCost; Opp when it can pay).
    const first = before === 0 && s.cards[s.zones.hand[s.zones.hand.length - n]];
    if (first && /\b(instant|sorcery)\b/i.test(front(first.typeLine || '')) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.KEFNET_REVEAL.test(l)))) { const k = Math.max(0, cmcOfInst(first, defOf) - 2); if (!k || G.autoPay(JSON.parse(JSON.stringify(s)), `{${k}}`)) { if (k) G.autoPay(s, `{${k}}`); runEffect(s, spellText(first, defOf), { self: first, defOf, other: isOpps(game, s) ? game : game.bot && game.bot.s }); G.log(s, `God-Eternal Kefnet: ${first.name} copied.`); } } // God-Eternal Kefnet
    const aminatou = first && !G.isLand(first) && isA(first, 'enchantment') && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.AMINATOU.test(l)));
    const lessFour = c => { const full = String((defOf(c.id) || {}).manaCost || '').split(' // ')[0]; const left = Math.max(0, Number((/\{(\d+)\}/.exec(full) || [0, 0])[1]) - 4); return `${left ? `{${left}}` : ''}${full.replace(/\{\d+\}/, '')}`; };
    const ownMiracle = first && (oracleLines(first, defOf).map(l => /^miracle ((?:\{[^}]+\})+)$/i.exec(l)).find(Boolean) || (aminatou ? [null, lessFour(first)] : null));
    const molecule = before === 0 && permanents(s).some(w => oracleLines(w, defOf).some(l => /^nonland cards in your hand have miracle \{0\}\.?$/i.test(l)));
    if (ownMiracle && !molecule && !G.isLand(first)) {
      first.miracleTurn = s.turn;
      first.miracleCost = ownMiracle[1];
      if (isOpps(game, s) && affordable(s, ownMiracle[1], 0) && first.bot && first.bot.spell) {
        onOpp(game, () => G.autoPay(s, ownMiracle[1]));
        G.move(s, first.iid, 'battlefield', { cast: true });
        if (first.zone === 'battlefield') { runFor(game, s, first, spellText(first, defOf), 'resolved', null, defOf); if (first.zone === 'battlefield') G.move(s, first.iid, 'graveyard'); }
        G.log(s, `Opp cast ${first.name} for its miracle cost ${ownMiracle[1]}.`);
      } else if (!isOpps(game, s)) G.log(s, `Miracle: you may cast ${first.name} for ${ownMiracle[1]} this turn.`);
    }
    if (molecule) {
      const c = s.cards[s.zones.hand[s.zones.hand.length - n]];
      if (c && !G.isLand(c)) {
        c.miracleTurn = s.turn;
        if (isOpps(game, s)) {
          c.freeCast = true;
          c.xValue = 0;
          G.move(s, c.iid, 'battlefield', { cast: true });
          if (c.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(c.typeLine))) { runFor(game, s, c, spellText(c, defOf), 'resolved', null, defOf); if (c.zone === 'battlefield') G.move(s, c.iid, 'graveyard'); }
          G.log(s, `Opp cast ${c.name} for free (miracle).`);
        } else G.log(s, `Miracle: you may cast ${c.name} for free this turn.`);
      }
    }
    for (const w of permanents(s)) {
      for (const line of oracleLines(w, defOf)) {
        const a = /^whenever you draw a card, (?:you may )?(.+)$/i.exec(line);
        if (a) runFor(game, s, w, a[1], `drew ${n === 1 ? 'a card' : `${n} cards`}`, s === game ? ctx : null, defOf, n * krangs(s, defOf));
        const b = second && /^whenever you draw your second card each turn, (?:you may )?(.+)$/i.exec(line);
        if (b) runFor(game, s, w, b[1], 'drew your second card this turn', s === game ? ctx : null, defOf, krangs(s, defOf));
        // Tamiyo, Inquisitive Student: "When you draw your third card in a turn, …"; Lady Octopus: "Whenever you draw your first or second card each
        // turn, …" (once for each of those cards drawn now)
        const o = ORDINAL_DRAW.exec(line);
        const hit = o ? o[1].split(/ or /i).filter(w => { const k = ORDINALS[w.toLowerCase()]; return k > before && k <= s.drawCount; }).length : 0;
        if (hit) runFor(game, s, w, o[2], 'drew a card', s === game ? ctx : null, defOf, hit * krangs(s, defOf));
      }
    }
    // Krang, the All-Powerful: "Whenever a player draws their second card each turn, put a +1/+1 counter on Krang." (either table's)
    for (const t of second ? [s, other] : []) {
      for (const w of permanents(t)) {
        const k = oracleLines(w, defOf).map(l => /^whenever a player draws (?:their|his or her) second card each turn, (?:you may )?(.+)$/i.exec(l)).find(Boolean);
        if (k) runFor(game, t, w, k[1], 'a player drew their second card this turn', t === game ? ctx : null, defOf, krangs(t, defOf));
      }
    }
    for (const w of permanents(other)) {
      for (const line of oracleLines(w, defOf)) {
        const c = second && /^whenever an opponent draws (?:their|his or her) second card each turn, (?:you may )?(.+)$/i.exec(line);
        if (c) runFor(game, other, w, c[1], 'an opponent drew their second card this turn', other === game ? ctx : null, defOf, krangs(other, defOf));
      }
    }
  }
  for (const w of permanents(other)) {
    for (const line of oracleLines(w, defOf)) {
      // Taurean Mauler: "Whenever an opponent casts a spell, …"; Arasta: "… casts an instant or sorcery spell, …".
      const pw = event === 'cast' && spell && /^whenever an opponent casts an? (\w+) spell with mana value less than (?:this creature's|its) power, (?:you may )?(.+)$/i.exec(line);
      if (pw) { if (spellFits(spell, pw[1], defOf) && cmcOfInst(spell, defOf) < stats(w, factsOf(w, defOf)).pow) runFor(game, other, w, pw[2], 'an opponent cast a spell', other === game ? ctx : null, defOf); continue; }
      // Witchstalker: "Whenever an opponent casts a blue or black spell during your turn, …" (other.offTurn: not its controller's turn)
      const c = event === 'cast' && !/\bunless\b/i.test(line) && /^whenever an opponent casts (?:an? )?(.*?)\s*spell( during your turn)?, (?:you may )?(.+)$/i.exec(line);
      if (c && !/\b(first|second)\b/i.test(c[1])) { if ((!spell || spellFits(spell, c[1], defOf)) && !(c[2] && other.offTurn)) runFor(game, other, w, c[3], 'an opponent cast a spell', other === game ? ctx : null, defOf); continue; }
      // Monologue Tax: "Whenever an opponent casts their second spell each turn, you create a Treasure token."; Mind's Dilation: "… their first spell …"
      const oc = event === 'cast' && spell && !/\bunless that player pays\b/i.test(line) && /^whenever an opponent casts their (first|second|third) ((?:\w+ )*?)spell each turn, (?:you may )?(.+)$/i.exec(line);
      if (oc) {
        // The Frightful Four: "that player loses life equal to that spell's mana value".
        const eff = oc[3].replace(/\bloses life equal to that spell's mana value\b/i, `loses ${cmcOfInst(spell, defOf)} life`);
        if (spellFits(spell, oc[2].trim(), defOf) && (s.castThisTurn || []).filter(x => spellFits(x, oc[2].trim(), defOf)).length === ORDINALS[oc[1].toLowerCase()]) runFor(game, other, w, eff, `an opponent cast their ${oc[1]} spell`, other === game ? ctx : null, defOf);
        continue;
      }
      // Aerial Extortionist: "Whenever another player casts a spell from anywhere other than their hand, draw a card." (game.js's castFrom)
      const ah = event === 'cast' && spell && /^whenever another player casts a spell from anywhere other than their hand, (?:you may )?(.+)$/i.exec(line);
      if (ah) { if (spell.castFrom && spell.castFrom !== 'hand') runFor(game, other, w, ah[1], `an opponent cast ${spell.name} from their ${spell.castFrom}`, other === game ? ctx : null, defOf); continue; }
      // Scrawling Crawler: "Whenever an opponent draws a card, that player loses 1 life."; Mind's Eye: "… you may pay {1}. If you do, draw a card."
      const od = event === 'draw' && /^whenever an opponent draws a card, (?!that player may pay)(?:you may (?=draw ))?(.+)$/i.exec(line);
      // Consecrated Sphinx: "… you may draw two cards." (Not while answering the other side's draw: two Sphinxes would never stop.)
      if (od && /^draw /i.test(od[1]) && drawWatching) continue;
      if (od) {
        drawWatching++;
        try { runFor(game, other, w, od[1], `an opponent drew ${n === 1 ? 'a card' : `${n} cards`}`, other === game ? ctx : null, defOf, n * krangs(other, defOf)); } finally { drawWatching--; }
        continue;
      }
      // Xyris: "Whenever an opponent draws a card except the first one they draw in each of their draw steps, …"
      const d = event === 'draw' && /^whenever an opponent draws a card except the first one they draw in each of their draw steps, (?:you may )?(.+)$/i.exec(line);
      if (d) {
        const k = n - (s.inDrawStep ? 1 : 0);
        if (k > 0) runFor(game, other, w, d[1], `an opponent drew ${k === 1 ? 'a card' : `${k} cards`}`, other === game ? ctx : null, defOf, k);
        continue;
      }
      for (let i = 0; i < (event === 'draw' ? n : 1); i++) {
        const req = taxRequests(game, s, line, w, event, spell, defOf);
        if (!req) break;
        if (req.payer === 'you' && ctx && ctx.payTax) { ctx.payTax(req); continue; }
        const pays = req.payer === 'opp' ? (!!req.draw || !!req.sac) && affordable(game.bot.s, req.cost, 0) : (!!req.draw || !!req.sac) && !!G.autoPay(JSON.parse(JSON.stringify(game)), req.cost);
        applyTax(game, req, pays);
      }
    }
  }
}
// The tax is paid (pays) or not, and the watcher's side gets its card or token.
function applyTax(game, req, pays) {
  const t = req.gets === 'you' ? game : game.bot.s;
  if (pays) {
    if (req.payer === 'opp') onOpp(game, () => G.autoPay(game.bot.s, req.cost));
    else G.autoPay(game, req.cost);
    G.log(game, `${req.why}: ${req.payer === 'you' ? 'you' : 'Opp'} paid ${req.cost}.`);
    return;
  }
  if (req.draw) G.drawCards(t, req.draw, t !== game);
  if (req.token) artifactTokens(t, { name: req.why }, 1, req.token);
  if (req.sac) { // Spelltithe Enforcer: the one who didn't pay sacrifices
    G.log(game, `${req.why}: ${req.payer === 'you' ? 'you' : 'Opp'} didn't pay ${req.cost}, so ${req.payer === 'you' ? 'you sacrifice' : 'Opp sacrifices'} a permanent.`);
    if (req.payer === 'opp') oppSacrifices(game, req.sac, req.why);
    else youSacrifice(game, req.sac, req.why);
    return;
  }
  G.log(game, `${req.why}: ${req.payer === 'you' ? 'you' : 'Opp'} didn't pay ${req.cost}, so ${req.gets === 'you' ? 'you' : 'Opp'} ${req.draw ? `drew ${req.draw === 1 ? 'a card' : req.draw + ' cards'}` : `got a ${req.token} token`}.`);
}

// What a counterspell does besides countering, from its other sentences: An Offer You Can't Refuse
// ("Its controller creates two Treasure tokens."), Arcane Denial ("Its controller may draw up to two
// cards at the beginning of the next turn's upkeep. You draw a card at the beginning of the next
// turn's upkeep."). by: the table of whoever cast it; hit: the countered spell's table (null online).
const COUNTER_EXTRAS = [
  /^this spell can't be countered$/i,
  new RegExp(`^its controller creates ${COUNT} (${Object.keys(ARTIFACT_TOKENS).join('|')}) tokens?$`, 'i'),
  new RegExp(`^its controller may draw up to ${COUNT} cards? at the beginning of the next turn's upkeep$`, 'i'),
  new RegExp(`^you draw ${COUNT} cards? at the beginning of the next turn's upkeep$`, 'i'),
  /^create .+ creature tokens?(?: with .+)?$/i, // Launch Mishap: "Create a 1/1 colorless Thopter artifact creature token with flying."
  /^its controller creates (.+ creature tokens?(?: with .+)?)$/i, // Swan Song: "Its controller creates a 2/2 blue Bird creature token with flying."
  /^at the beginning of your next (?:first )?main phase, add (?:an amount of \{C\} equal to that spell's mana value|x mana in any combination of colors, where x is that spell's mana value)$/i, // Mana Drain (phaseTriggers), Plasm Capture
  /^its controller mills 1 to 3 cards at random and casts the next nonland card for free$/i, // Tibalt's Trickery (see counterExtraParts)
  /^its controller loses (\w+) life$/i, // Undermine
  /^(?:mindswipe|this spell) deals (\w+) damage to that spell's controller$/i, // Mindswipe
  /^put two \+1\/\+1 counters on up to one target creature$/i, // Trap Essence
  /^create an x\/x green ooze creature token, where x is that spell's mana value$/i, // Mystic Genesis
  /^its controller loses 3 life and you gain 3 life$/i, // Punish Ignorance
  /^(?:and )?(?:suffocating blast|this spell) deals 3 damage to target creature$/i, // Suffocating Blast
  /^(?:essence backlash|this spell) deals damage equal to that spell's power to its controller$/i, // Essence Backlash
  /^(?:surveil|scry) \w+$|^draw (?:a|\w+) cards?$|^investigate(?: twice| \w+ times)?$|^you gain \w+ life$/i, // Sinister Sabotage; Confirm Suspicions; Absorb: "Surveil 1." (the caster's)
  /^create x treasure tokens, where x is that spell's mana value$/i, // Spell Swindle (the caster's)
  /^its controller loses life equal to the number of creatures you control$/i, // Deny the Witch
  /^you may cast a spell with equal or lesser mana value from your hand without paying its mana cost$/i, // Reinterpret (the caster's costliest that fits)
  /^if that spell is countered this way, put it on the bottom of its owner's library instead of into that player's graveyard$/i, // Spell Crumple
  /^put (.+?) on the bottom of its owner's library$/i, // Spell Crumple itself
  /^clash with an opponent$/i, // Scattering Stroke
  /^if you win, at the beginning of your next main phase, you may add an amount of \{C\} equal to that spell's mana value$/i,
  /^you may cast a creature, instant, sorcery, or planeswalker spell from your graveyard with mana value less than or equal to that spell's mana value without paying its mana cost$/i, // Counterpoint
  /^counter target spell or ability that targets a permanent you control$/i, // Not of This World (the spell countered as any counterspell)
  /^you get an amount of \{e\}\s*equal to its mana value$/i, // Electrosiphon
  /^untap up to (\w+) lands$/i, // Unwind, Rewind
  /^if that spell is countered this way, exile it instead of putting it into its owner's graveyard$/i, // Force of Negation
  /^draw a card, then discard a card$/i, // Refute
  /^if you control (?:a bird|a creature with flying), counter that spell unless its controller pays \{\d+\} instead$/i, // Dazzling Denial, Lofty Denial (settle picks the tax)
  /^its controller draws a card$/i, // Dream Fracture
  /^if it was a legendary spell, the ring tempts you$/i, // Glorious Gale
  /^if they do, surveil (\w+)$/i, // Don't Make a Sound (read as not happening)
  /^draw a card, then mill three cards$/i, // Sokka's Haiku
  /^venture into the dungeon$/i, // Bar the Gate
  /^if you win, that spell's controller mills (\w+) cards$/i, // Broken Ambitions
  /^if you revealed a dragon card or controlled a dragon as you cast this spell, counter that spell instead$/i, // Silumgar's Scorn (settleNear drops the tax)
  /^if the amount of mana spent to cast that spell was less than its mana value, you draw a card$/i, // Unravel (a spell cast for free)
  /^you may shuffle up to (\w+) target cards from your graveyard into your library$/i, // Devious Cover-Up
  /^(?:you )?create an? (\w+) token$/i, // Ooze Spill, Hornswoggle
  /^empower jace (\d+)$/i, // Countersculpt
  /^counter target spell with mana value (\d+) or less$/i, // Minor Misstep
  /^discover x, where x is that spell's mana value$/i, // Hurl into History
  /^if a permanent spell is countered this way, exile it instead of putting it into its owner's graveyard$/i, // Thranduil's Decree
  /^you may cast that card without paying its mana cost for as long as it remains exiled$/i, // Thranduil's Decree (cast right away)
  /^if they do, you incubate 2$/i, // Assimilate Essence (your counters aren't paid for here)
  /^(?:spell mastery\s*[—-]\s*)?if there are two or more instant and\/or sorcery cards in your graveyard, scry 2$/i, // Calculated Dismissal
  /^suspect up to one target creature$/i, // Reasonable Doubt (none)
  /^you may cast a spell that shares a card type with it from your hand without paying its mana cost$/i, // Counterlash
  /^if that spell is countered this way, exile it instead of putting it into its owner's graveyard$/i, // Spelljack
  /^you may play it without paying its mana cost for as long as it remains exiled$/i, // Spelljack (played at once)
  /^counter target spell if its mana value is less than or equal to the greatest mana value among permanents you control$/i, // Dispersal Shield (yours: any spell)
  /^draw cards equal to that spell's mana value$/i, // Overwhelming Intellect
  /^counter target spell unless its controller pays \{1\} for each artifact you control$/i, // Override (yours: countered)
  /^if you control a wizard, draw a card$/i, // Sage's Dousing
  /^counter target spell if it shares a color with a creature you control$/i, // Jaded Response (yours: any)
  /^counter target spell or ability an opponent controls that targets a land you control$/i, // Teferi's Response (yours: any spell)
  /^if a permanent's ability is countered this way, destroy that permanent$/i,
  /^counter target spell if its mana value is 2 or less$/i, // Prohibit (yours: any)
  /^if this spell was kicked, counter that spell if its mana value is 4 or less instead$/i,
  /^counter target spell unless its controller pays \{2\} for each wizard on the battlefield$/i, // Ixidor's Will (yours: countered)
  /^counter target spell unless its controller pays \{x\}, where x is its mana value$/i, // Rethink (yours: countered)
  /^if it was a jace planeswalker spell, scry 2$/i, // Jace's Defeat (only blue spells here; scry when it's a Jace)
  /^if \{b\} was spent to cast this spell, that spell's controller mills x cards, where x is the spell's mana value$/i, // Induce Paranoia (no {B} here)
  /^look at the top four cards of your library, then put them back in any order$/i, // Discombobulate (kept in order)
  /^counter target instant or sorcery spell that targets you$/i, // Psychic Rebuttal (yours: any)
  /^(?:spell mastery\s*[—-]\s*)?if there are two or more instant and\/or sorcery cards in your graveyard, you may copy the spell countered this way$/i, // Psychic Rebuttal (no copy)
  /^you may choose new targets for the copy$/i,
  /^counter target spell unless its controller pays \{1\} for each blue permanent you control$/i, // Spell Syphon (yours: countered)
  /^counter target spell unless its controller exiles all cards from their graveyard$/i, // Grip of Amnesia (yours: countered)
  /^search its controller's graveyard, hand, and library for any number of cards with the same name as that spell and exile them$/i, // Test of Talents
  /^that player shuffles, then draws a card for each card exiled from their hand this way$/i, // Test of Talents
  /^counter target spell if you control more creatures than that spell's controller$/i, // Unified Will (yours: any spell)
  /^(?:fateful hour\s*[—-]\s*)?if you have 5 or less life, draw a card$/i, // Spell Snuff
  /^if that spell's mana value was 2 or less, recruit$/i, // Sound the Trumpets
  /^counter target spell unless its controller pays \{x\}, where x is your devotion to blue$/i, // Thassa's Rebuff
  /^if an opponent has eight or more cards in their graveyard, instead counter that spell, then scry (\w+)$/i, // Anticognition (settleNear drops the tax)
  /^if that spell is countered this way, put that card on your choice of the top or bottom of its owner's library instead of into that player's graveyard$/i, // Hinder
  /^counter that spell unless its controller pays \{\d+\} instead if this spell was cast using teamwork$/i, // We Say Thee Nay! (no teamwork here)
  /^if this spell was kicked, create a 1\/1 white soldier creature token$/i, // Protect the Negotiators
  /^counter that spell instead if its controller has three or more poison counters$/i, // Bring the Ending (the {2} is still asked)
  /^counter target spell if its mana value is (?:x|\d+)$/i, // Disrupting Shoal (any spell is countered)
  /^if that player doesn't, they tap all lands with mana abilities they control and lose all unspent mana$/i, // Power Sink (not applied)
  /^untap target land$/i, // Sokka's Haiku
  /^counter target spell unless its controller pays \{(\d+)\}\. if an? (\w+) was beheld, counter that spell unless its controller pays \{(\d+)\} instead$/i, // Dispelling Exhale (settle picks the tax)
  /^if an? (\w+) was beheld, counter that spell unless its controller pays \{(\d+)\} instead$/i, // Dispelling Exhale
  /^if an artifact or creature spell is countered this way, put that card onto the battlefield under your control instead of into its owner's graveyard$/i, // Desertion
  /^if they do, you create a lander token$/i, // Divert Disaster (read as not happening)
  /^counter target spell unless its controller pays \{1\} for each card in your graveyard$/i, // Circular Logic (settle sets the tax)
  /^if that spell targets a commander you control, instead counter that spell, scry 2, then draw a card$/i, // Bane's Contingency (not applied)
  /^counter target spell, then proliferate$/i, // Fuel for the Cause
  /^counter target spell that targets a permanent you control$/i, // Keep Safe (any spell)
  /^put a \+1\/\+1 counter on up to one target creature you control$/i, // Essence Capture
  /^counter target activated ability, triggered ability, or noncreature spell$/i, // Louisoix's Sacrifice
  /^if that spell is countered this way, put it into its owner's hand instead of into that player's graveyard$/i, // Remand
  /^amass (\w+) (\w+)$/i, // Saruman's Trickery
  /^if that spell's mana value was (\d+) or less, proliferate$/i, // Reject Imperfection
  /^if that spell is countered this way, put it on top of its owner's library instead of into that player's graveyard$/i, // Memory Lapse
  /^if you control a wizard, add an amount of \{c\} equal to the amount of mana spent to cast that spell at the beginning of your next main phase$/i, // Mana Sculpt (its mana value)
  /^its controller mills (\w+) cards$/i, // Didn't Say Please
  /^if the spell is countered this way, exile it with three time counters on it instead of putting it into its owner's graveyard$/i, // Delay
  /^if it doesn't have suspend, it gains suspend$/i, // Delay (with the line above)
  /^counter target instant spell, sorcery spell, or triggered ability$/i, // Spider-Sense
  /^counter target spell \[that wasn't cast from its owner's hand\]$/i, // Wash Away (cleave isn't offered)
  /^counter target spell with mana value \d+$/i, // Mental Misstep (any spell is countered)
  /^(?:ferocious — )?if you control a creature with power 4 or greater, counter that spell instead$/i, // Stubborn Denial (the {1} is still asked)
  /^(?:delirium\s*[—-]\s*)?if there are four or more card types among cards in your graveyard, search the graveyard, hand, and library of that spell's controller for any number of cards with the same name as that spell, exile those cards, then that player shuffles$/i, // Invasive Surgery
  /^look at its controller's hand$/i, // Lay Bare
  /^counter target spell unless its controller pays \{1\} for each card in your hand$/i, // Oppressive Will (settle sets the tax)
  /^return target permanent to its owner's hand$/i, // Lost in the Mist (their best nonland permanent)
  /^if you control a blue creature, draw a card, then discard a card$/i, // Statute of Denial
  /^that spell's controller may draw a card$/i, // Vex (it always does)
  /^draw a card for each time (?:spell contortion|this spell) was kicked$/i, // Spell Contortion
  /^its controller discards a card$/i, // Dismal Failure
  /^you may shuffle up to one target card from your graveyard into your library$/i, // Put Away
  /^counter target spell if no mana was spent to cast it$/i, // Nix (yours: any spell)
  /^recover (?:\{[^}]+\})+$/i, // Controvert (graveWatch's recover)
  /^counter target spell that's the second spell cast this turn$/i, // Second Guess (yours: any spell)
  /^that player discards a card$/i, // Frightful Delusion
  /^its controller reveals cards from the top of their library until they reveal an instant or sorcery card$/i, // Spellshift (cast free)
  /^that player may cast that card without paying its mana cost$/i,
  /^then the player shuffles$/i,
  /^search its controller's graveyard, hand, and library for all cards with the same name as that spell and exile them$/i, // Counterbore
  /^then that player shuffles$/i,
  /^draw a card at the beginning of the next turn's upkeep$/i, // Force Void
  /^counter target spell unless its controller pays \{2\} plus an additional \{2\} for each card named rune snag in each graveyard$/i, // Rune Snag (settle sets the tax)
  /^if that spell is countered this way, its controller may put a creature card from their hand onto the battlefield$/i, // Fold into Aether
  /^counter target spell cast from a graveyard$/i, // Laquatus's Disdain (yours: any spell)
  /^that spell's controller reveals their hand, then discards each card with the same name as a card spliced onto that spell$/i, // Minamo's Meddling (no splicing here)
  /^counter target spell if it was kicked$/i, // Ertai's Trickery (yours: any spell)
  /^its controller can't cast spells this turn$/i, // Render Silent (not applied)
  /^(?:ionize|this spell) deals 2 damage to that spell's controller$/i, // Ionize
  /^your opponents can't cast noncreature spells this turn$/i, // Permission Denied (game.lockNoncreature)
  /^counter target spell unless its controller discards their hand$/i, // Perplex (yours: countered)
  /^counter target spell that targets you or a permanent you control$/i, // Hindering Light (yours: any spell)
  /^transmute (?:\{[^}]+\})+$/i,
  // Abstruse Interference, Horribly Awry (not applied: no Scion; the countered spell isn't exiled)
  /^counter target creature spell with mana value \d+ or less$/i, /^you create a 1\/1 colorless eldrazi scion creature token$/i, /^it has "sacrifice this token: add \{c\}\."?\.?"?$/i, /^if that spell is countered this way, exile it instead of putting it into its owner's graveyard$/i,
];
// Tibalt's Trickery: "Choose 1, 2, or 3 at random. Its controller mills that many cards, then exiles cards from the top of their library until
// they exile a nonland card with a different name than that spell. They may cast that card without paying its mana cost. Then they put the
// exiled cards on the bottom of their library in a random order." (read as one sentence; any nonland card, whatever its name)
const TIBALT = /choose 1, 2, or 3 at random\. its controller mills that many cards, then exiles cards from the top of their library until they exile a nonland card with a different name than that spell\. they may cast that card without paying its mana cost\. then they put the exiled cards on the bottom of their library in a random order\./i;
// (Spell Stutter's "plus an additional {1} for each Faerie you control" is part of its tax: settleBatch29b counts it)
const counterExtraParts = oracle => String(oracle || '').replace(/\([^)]*\)/g, '').replace(/ plus an additional \{\d+\} for each (?:\w+ you control|creature in your party)(?=\.)/i, '').replace(TIBALT, 'Its controller mills 1 to 3 cards at random and casts the next nonland card for free.')
  .split(/\n|(?<=\.)\s+/).map(x => x.trim().replace(/\.$/, ''))
  .filter(x => x && !/^counter target (?:[a-z ,-]+ )?spell(?: unless its controller pays \{\d+\}| with mana value \d+ or greater| you don't control| with power or toughness \d+ or less| unless its controller pays \{x\}, where x is the greatest power among creatures you control| that targets an? (?:creature|permanent|player)| unless its controller pays \{1\} for each creature you control| if its controller is poisoned)?(?:, activated ability, or triggered ability)?$/i.test(x) && !/^if the gift was promised, instead counter target spell$/i.test(x)); // Disallow: spells only; Long River's Pull
// mv: the countered spell's mana value (Mana Drain).
function counterExtras(game, by, hit, oracle, src, mv = 0) {
  const role = t => (t === game ? 'you' : 'opp');
  for (const part of counterExtraParts(oracle)) {
    let m;
    if (/^you get an amount of \{e\}\s*equal to its mana value$/i.test(part)) { if (mv > 0) gainEnergy(by, mv, lastDefOf); continue; } // Electrosiphon
    if (/^if that spell is countered this way, put it on top of its owner's library instead of into that player's graveyard$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c) G.move(hit, c.iid, 'library'); continue; } // Memory Lapse
    if (/^if you control a wizard, add an amount of \{c\} equal to the amount of mana spent/i.test(part)) { if (mv > 0 && permanents(by).some(c => isA(c, 'wizard'))) by.drainMana = (by.drainMana || 0) + mv; continue; } // Mana Sculpt
    const cm = /^its controller mills (\w+) cards$/i.exec(part); // Didn't Say Please
    if (cm) { if (hit) G.mill(hit, toNumber(cm[1]) || 0); continue; }
    if (/^if an artifact or creature spell is countered this way, put that card onto the battlefield under your control/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c && (G.isCreature(c) || isA(c, 'artifact'))) { const mine = takeCard(hit, c.iid, by, 'graveyard', { quiet: true, defOf: lastDefOf }); if (mine) G.move(by, mine.iid, 'battlefield', { put: true }); } continue; } // Desertion
    if (/^venture into the dungeon$/i.test(part)) { venture(by); continue; } // Bar the Gate
    if (/^(?:delirium\s*[—-]\s*)?if there are four or more card types among cards in your graveyard, search the graveyard, hand, and library of that spell's controller/i.test(part)) { const kinds = CARD_TYPE_CHOICES.filter(k => by.zones.graveyard.some(iid => isA(by.cards[iid], k))).length; const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (kinds >= 4 && c) { const name = c.name; ['graveyard', 'hand', 'library'].forEach(z => hit.zones[z].slice().forEach(iid => { if (hit.cards[iid].name === name) G.move(hit, iid, 'exile'); })); G.shuffle(hit); } continue; } // Invasive Surgery
    if (/^(?:ionize|this spell) deals 2 damage to that spell's controller$/i.test(part)) { if (hit && game) addLife(game, hit === game ? 'you' : 'opp', -2); continue; } // Ionize
    if (/^your opponents can't cast noncreature spells this turn$/i.test(part)) { if (by === game) game.lockNoncreature = true; continue; } // Permission Denied
    if (/^that spell's controller may draw a card$/i.test(part)) { if (hit) G.drawCards(hit, 1, hit !== game); continue; } // Vex
    if (/^draw a card for each time (?:spell contortion|this spell) was kicked$/i.test(part)) { const nm = String(src || '').replace(/^Opp's /, ''); const me = Object.values(by.cards).find(c => c.name === nm && c.zone !== 'library' && c.zone !== 'battlefield'); const k = (me && (me.kickCount || (me.kicked ? 1 : 0))) || 0; if (k) G.drawCards(by, k, by !== game); continue; } // Spell Contortion
    if (/^that player discards a card$/i.test(part)) { const w = hit && worstInHand(hit); if (w) G.move(hit, w, 'graveyard'); continue; } // Frightful Delusion
    if (/^its controller reveals cards from the top of their library until they reveal an instant or sorcery card$/i.test(part)) { if (hit) { const iid = hit.zones.library.find(i => /\b(instant|sorcery)\b/i.test(front(hit.cards[i].typeLine || ''))); if (iid) castFree(hit, hit.cards[iid], { defOf: lastDefOf }, lastDefOf); G.shuffle(hit); } continue; } // Spellshift
    if (/^(?:that player may cast that card without paying its mana cost|then the player shuffles|then that player shuffles)$/i.test(part)) continue;
    if (/^if that spell is countered this way, its controller may put a creature card from their hand onto the battlefield$/i.test(part)) { const c = hit && hit.zones.hand.map(iid => hit.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, lastDefOf) - cmcOfInst(a, lastDefOf))[0]; if (c) G.move(hit, c.iid, 'battlefield', { put: true }); continue; } // Fold into Aether
    if (/^draw a card at the beginning of the next turn's upkeep$/i.test(part)) { runEffect(by, 'you draw a card next upkeep', { self: { name: src }, defOf: lastDefOf }); continue; } // Force Void
    if (/^search its controller's graveyard, hand, and library for all cards with the same name as that spell and exile them$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c) { const name = c.name; ['graveyard', 'hand', 'library'].forEach(z => hit.zones[z].slice().forEach(iid => { if (hit.cards[iid].name === name) G.move(hit, iid, 'exile'); })); G.shuffle(hit); } continue; } // Counterbore
    if (/^its controller loses 3 life and you gain 3 life$/i.test(part)) { if (hit) addLife(game, role(hit), -3); addLife(game, role(by), 3); continue; } // Punish Ignorance
    if (/^(?:and )?(?:suffocating blast|this spell) deals 3 damage to target creature$/i.test(part)) { const c = hit && creatures(hit).filter(x => stats(x, factsOf(x, lastDefOf)).tou <= 3).sort((a, b) => worthOf(b, lastDefOf) - worthOf(a, lastDefOf))[0]; if (c) { c.damageTaken = (c.damageTaken || 0) + 3; G.move(hit, c.iid, c.commander ? 'command' : 'graveyard'); } continue; } // Suffocating Blast
    if (/^create an x\/x green ooze creature token, where x is that spell's mana value$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; const x = c ? cmcOfInst(c, lastDefOf) : mv; G.createToken(by, { custom: true, name: 'Ooze', typeLine: 'Token Creature — Ooze', pt: `${x}/${x}`, text: '' }, { quiet: true }); continue; } // Mystic Genesis
    if (/^(?:essence backlash|this spell) deals damage equal to that spell's power to its controller$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; const n = c && G.isCreature(c) ? Math.max(0, stats(c, factsOf(c, lastDefOf)).pow) : 0; if (n && hit) addLife(game, role(hit), -n); continue; } // Essence Backlash
    if (/^put two \+1\/\+1 counters on up to one target creature$/i.test(part)) { const c = creatures(by).sort((a, b) => worthOf(b, lastDefOf) - worthOf(a, lastDefOf))[0]; if (c) G.counter(by, c.iid, '+1/+1', 2, { effect: true }); continue; } // Trap Essence
    { const ms = /^(?:mindswipe|this spell) deals (\w+) damage to that spell's controller$/i.exec(part); if (ms) { if (hit) addLife(game, role(hit), -(toNumber(ms[1]) || 1)); continue; } } // Mindswipe (X: 1)
    if (/^its controller discards a card$/i.test(part)) { const w = hit && worstInHand(hit); if (w) G.move(hit, w, 'graveyard'); continue; } // Dismal Failure
    if (/^look at its controller's hand$/i.test(part)) { if (hit) G.log(by, `${src}: their hand is ${hit.zones.hand.map(iid => hit.cards[iid].name).join(', ') || 'empty'}.`); continue; } // Lay Bare
    if (/^return target permanent to its owner's hand$/i.test(part)) { const c = hit && permanents(hit).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, lastDefOf) - worthOf(a, lastDefOf))[0]; if (c) G.move(hit, c.iid, c.commander ? 'command' : 'hand'); continue; } // Lost in the Mist
    if (/^if you control a blue creature, draw a card, then discard a card$/i.test(part)) { if (creatures(by).some(c => colorsOfInst(c, lastDefOf).includes('U'))) { G.drawCards(by, 1, by !== game); const w = worstInHand(by); if (w) G.move(by, w, 'graveyard'); } continue; } // Statute of Denial
    if (/^if you revealed a dragon card or controlled a dragon as you cast this spell, counter that spell instead$/i.test(part)) continue; // Silumgar's Scorn
    if (/^if the amount of mana spent to cast that spell was less than its mana value, you draw a card$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c && c.freeCast) G.drawCards(by, 1, by !== game); continue; } // Unravel
    { const dv = /^you may shuffle up to (\w+) target cards? from your graveyard into your library$/i.exec(part); if (dv) { by.zones.graveyard.map(iid => by.cards[iid]).sort((a, b) => cmcOfInst(b, lastDefOf) - cmcOfInst(a, lastDefOf)).slice(0, toNumber(dv[1]) || 0).forEach(c => G.move(by, c.iid, 'library')); G.shuffle(by); continue; } } // Devious Cover-Up
    if (/^empower jace (\d+)$/i.test(part)) { runEffect(by, part, { defOf: lastDefOf }); continue; } // Countersculpt
    if (/^you may cast that card without paying its mana cost for as long as it remains exiled$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c && /\b(artifact|creature|enchantment|planeswalker|battle)\b/i.test(front(c.typeLine || ''))) { const mine = takeCard(hit, c.iid, by, 'exile', { quiet: true, defOf: lastDefOf }); if (mine) { G.move(by, mine.iid, 'battlefield', { put: true }); G.log(by, `${src}: cast ${mine.name} for free.`); } } continue; } // Thranduil's Decree (the exile, then cast at once)
    if (/^you may play it without paying its mana cost for as long as it remains exiled$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; const mine = c && takeCard(hit, c.iid, by, 'exile', { quiet: true, defOf: lastDefOf }); if (mine) { if (/\b(instant|sorcery)\b/i.test(front(mine.typeLine || ''))) castFree(by, mine, { defOf: lastDefOf }, lastDefOf); else G.move(by, mine.iid, 'battlefield', { put: true }); G.log(by, `${src}: played ${mine.name} for free.`); } continue; } // Spelljack (at once)
    if (/^search its controller's graveyard, hand, and library for any number of cards with the same name as that spell and exile them$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c) { const name = c.name; let fromHand = 0; ['graveyard', 'hand', 'library'].forEach(z => hit.zones[z].slice().forEach(iid => { if (hit.cards[iid].name === name) { if (z === 'hand') fromHand++; G.move(hit, iid, 'exile'); } })); G.shuffle(hit); if (fromHand) G.drawCards(hit, fromHand, hit !== game); } continue; } // Test of Talents
    if (/^if you control a wizard, draw a card$/i.test(part)) { runEffect(by, part, { defOf: lastDefOf }); continue; } // Sage's Dousing
    { const fh = /^(?:fateful hour\s*[—-]\s*)?(if you have 5 or less life, draw a card)$/i.exec(part); if (fh) { runEffect(by, fh[1], { defOf: lastDefOf }); continue; } } // Spell Snuff
    if (/^draw cards equal to that spell's mana value$/i.test(part)) { if (mv > 0) G.drawCards(by, mv, by !== game); continue; } // Overwhelming Intellect
    if (/^if that spell's mana value was 2 or less, recruit$/i.test(part)) { if (mv <= 2) runEffect(by, 'recruit', { defOf: lastDefOf }); continue; } // Sound the Trumpets
    { const sm = /^(?:spell mastery\s*[—-]\s*)?(if there are two or more instant and\/or sorcery cards in your graveyard, scry 2)$/i.exec(part); if (sm) { runEffect(by, sm[1], { defOf: lastDefOf }); continue; } } // Calculated Dismissal
    if (/^you may cast a spell that shares a card type with it from your hand without paying its mana cost$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; const kinds = c ? ['artifact', 'creature', 'enchantment', 'instant', 'sorcery', 'planeswalker', 'battle'].filter(k => new RegExp(`\\b${k}\\b`, 'i').test(front(c.typeLine || ''))) : []; const pick = by.zones.hand.map(iid => by.cards[iid]).filter(x => !G.isLand(x) && kinds.some(k => new RegExp(`\\b${k}\\b`, 'i').test(front(x.typeLine || '')))).sort((a, b) => cmcOfInst(b, lastDefOf) - cmcOfInst(a, lastDefOf))[0]; if (pick) castFree(by, pick, { defOf: lastDefOf }, lastDefOf); continue; } // Counterlash
    if (/^discover x, where x is that spell's mana value$/i.test(part)) { if (mv > 0) runEffect(by, `discover ${mv}`, { defOf: lastDefOf }); continue; } // Hurl into History
    { const ct = /^(?:you )?create an? (\w+) token$/i.exec(part); if (ct) { runEffect(by, `create a ${ct[1]} token`, { defOf: lastDefOf }); continue; } } // Ooze Spill, Hornswoggle
    { const bm = /^if you win, that spell's controller mills (\w+) cards$/i.exec(part); if (bm) { if (by.clashWon && hit) G.mill(hit, toNumber(bm[1]) || 0); continue; } } // Broken Ambitions
    { const an = /^if an opponent has eight or more cards in their graveyard, instead counter that spell, then scry (\w+)$/i.exec(part); if (an) { if (hit && hit.zones.graveyard.length >= 8) runEffect(by, `scry ${toNumber(an[1]) || 0}`, { defOf: lastDefOf }); continue; } } // Anticognition
    if (/^if that spell is countered this way, put that card on your choice of the top or bottom of its owner's library/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c) G.move(hit, c.iid, 'library', { bottom: true }); continue; } // Hinder: the bottom
    if (/^if this spell was kicked, create a 1\/1 white soldier creature token$/i.test(part)) { const nm = String(src || '').replace(/^Opp's /, ''); const me = Object.values(by.cards).find(c => c.name === nm && c.kicked && c.zone !== 'library' && c.zone !== 'battlefield'); if (me) runEffect(by, 'create a 1/1 white Soldier creature token', { self: me, defOf: lastDefOf }); continue; } // Protect the Negotiators
    if (/^draw a card, then mill three cards$/i.test(part)) { G.drawCards(by, 1, by !== game); G.mill(by, 3); continue; } // Sokka's Haiku
    if (/^untap target land$/i.test(part)) { const l = permanents(by).find(c => G.isLand(c) && c.tapped); if (l) { l.tapped = false; l.tappedFor = null; } continue; }
    if (/^counter target spell, then proliferate$/i.test(part)) { runEffect(by, 'proliferate', { self: { name: src }, defOf: lastDefOf }); continue; } // Fuel for the Cause
    if (/^if it was a legendary spell, the ring tempts you$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c && /\blegendary\b/i.test(c.typeLine || '')) runEffect(by, 'the ring tempts you', { self: { name: src }, defOf: lastDefOf }); continue; } // Glorious Gale
    if (/^put a \+1\/\+1 counter on up to one target creature you control$/i.test(part)) { const c = creatures(by).sort((a, b) => worthOf(b, lastDefOf) - worthOf(a, lastDefOf))[0]; if (c) G.counter(by, c.iid, '+1/+1', 1, { effect: true }); continue; } // Essence Capture
    if (/^its controller draws a card$/i.test(part)) { if (hit) G.drawCards(hit, 1, hit !== game); continue; } // Dream Fracture
    if (/^if that spell is countered this way, put it into its owner's hand instead of into that player's graveyard$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c) G.move(hit, c.iid, 'hand'); continue; } // Remand
    if (/^amass (\w+) (\w+)$/i.test(part)) { runEffect(by, part, { self: { name: src }, other: by === game ? game.bot && game.bot.s : game, defOf: lastDefOf }); continue; } // Saruman's Trickery
    const ri = /^if that spell's mana value was (\d+) or less, proliferate$/i.exec(part); // Reject Imperfection
    if (ri) { if (mv <= Number(ri[1])) runEffect(by, 'proliferate', { self: { name: src }, defOf: lastDefOf }); continue; }
    if (/^draw a card, then discard a card$/i.test(part)) { G.drawCards(by, 1, by !== game); const w = worstInHand(by); if (w) G.move(by, w, 'graveyard'); continue; } // Refute
    if (/^if the spell is countered this way, exile it with three time counters on it instead of putting it into its owner's graveyard$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c) { G.move(hit, c.iid, 'exile'); c.counters = { ...(c.counters || {}), time: 3 }; c.suspended = true; } continue; } // Delay
    if (/^if that spell is countered this way, exile it instead of putting it into its owner's graveyard$/i.test(part)) { const c = hit && hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]]; if (c) G.move(hit, c.iid, 'exile'); continue; } // Force of Negation
    const ul = /^untap up to (\w+) lands$/i.exec(part); // Unwind, Rewind
    if (ul) { permanents(by).filter(c => G.isLand(c) && c.tapped).slice(0, toNumber(ul[1]) || 0).forEach(c => { c.tapped = false; c.tappedFor = null; }); continue; }
    if (/^you may cast a creature, instant, sorcery, or planeswalker spell from your graveyard with mana value less than or equal to that spell's mana value without paying its mana cost$/i.test(part)) { // Counterpoint: the best that fits
      const c = by.zones.graveyard.map(iid => by.cards[iid]).filter(x => ['creature', 'instant', 'sorcery', 'planeswalker'].some(k => isA(x, k)) && cmcOfInst(x, lastDefOf) <= mv).sort((a, b) => cmcOfInst(b, lastDefOf) - cmcOfInst(a, lastDefOf))[0];
      if (c) castFree(by, c, { other: by === game ? game.bot && game.bot.s : game }, lastDefOf);
      continue;
    }
    if ((m = COUNTER_EXTRAS[1].exec(part))) {
      if (hit) artifactTokens(hit, { name: src }, toNumber(m[1]), m[2]);
      else G.log(by, `${src}: its controller creates ${m[1]} ${m[2]} tokens (on their side).`);
    } else if ((m = COUNTER_EXTRAS[2].exec(part))) {
      if (hit) game.nextUpkeep = [...(game.nextUpkeep || []), { who: role(hit), n: toNumber(m[1]), why: src }];
    } else if ((m = COUNTER_EXTRAS[3].exec(part))) game.nextUpkeep = [...(game.nextUpkeep || []), { who: role(by), n: toNumber(m[1]), why: src }];
    else if (COUNTER_EXTRAS[4].test(part) && TOKEN_TEXT.test(part)) triggerTokens(by, { name: src, bot: by === game ? undefined : {} }, part, 'effect');
    else if ((m = COUNTER_EXTRAS[5].exec(part)) && TOKEN_TEXT.test(`create ${m[1]}`)) {
      if (hit) triggerTokens(hit, { name: src, bot: hit === game ? undefined : {} }, `create ${m[1]}`, 'effect');
      else G.log(by, `${src}: its controller creates ${m[1]} (on their side).`);
    } else if (COUNTER_EXTRAS[6].test(part) && mv > 0) {
      by.drainMana = (by.drainMana || 0) + mv;
      G.log(by, `${src}: {C}×${mv} at the beginning of the next main phase.`);
    } else if (COUNTER_EXTRAS[7].test(part) && hit) {
      // Tibalt's Trickery: the countered spell's controller mills 1–3, then casts the first nonland card from the top for free (Opp always;
      // yours is cast for you), the rest exiled this way to the bottom in a random order.
      const n = 1 + G.randomInt(3);
      G.mill(hit, n);
      const exiled = [];
      let hitCard = null;
      while (hit.zones.library.length && !hitCard) {
        const iid = hit.zones.library[0];
        G.move(hit, iid, 'exile');
        if (G.isLand(hit.cards[iid])) exiled.push(iid);
        else hitCard = hit.cards[iid];
      }
      G.log(hit, `${src}: milled ${n}, then exiled ${exiled.length ? `${andList(exiled.map(iid => hit.cards[iid].name))} and ` : ''}${hitCard ? hitCard.name : 'nothing more'}.`);
      if (hitCard) castFree(hit, hitCard, { other: hit === game ? game.bot && game.bot.s : game }, lastDefOf);
      G.shuffleArray(exiled).forEach(iid => { if (hit.cards[iid].zone === 'exile') G.move(hit, iid, 'library', { bottom: true }); });
    } else if ((m = COUNTER_EXTRAS[8].exec(part)) && hit) {
      addLife(game, role(hit), -toNumber(m[1]));
      G.log(by, `${src}: ${hit === game ? 'you lose' : 'Opp loses'} ${m[1]} life.`);
    } else if (COUNTER_EXTRAS[9].test(part)) {
      runEffect(by, part, { self: { name: src }, other: by === game ? game.bot && game.bot.s : game, defOf: lastDefOf });
    } else if (COUNTER_EXTRAS[10].test(part) && mv > 0) { // Spell Swindle
      artifactTokens(by, { name: src }, mv, 'treasure');
    } else if (COUNTER_EXTRAS[13].test(part) && hit) { // Spell Crumple: the countered spell to the bottom
      const c = hit.cards[hit.zones.graveyard[hit.zones.graveyard.length - 1]];
      if (c) G.move(hit, c.iid, 'library', { bottom: true });
    } else if ((m = COUNTER_EXTRAS[14].exec(part))) { // … and itself
      const c = Object.values(by.cards).find(x => x.name === m[1] || x.name === String(src).replace(/^Opp's /, ''));
      if (c && c.zone === 'graveyard') G.move(by, c.iid, 'library', { bottom: true });
      else if (c) c.bottomInstead = true;
    } else if (COUNTER_EXTRAS[15].test(part)) { // Scattering Stroke's clash
      const o = by === game ? game.bot && game.bot.s : game;
      const a = by.cards[by.zones.library[0]];
      const b = o && o.cards[o.zones.library[0]];
      by.clashWon = !!a && cmcOfInst(a, lastDefOf) > (b ? cmcOfInst(b, lastDefOf) : -1);
      G.log(by, `${src}: clash ${by.clashWon ? 'won' : 'lost'}.`);
    } else if (COUNTER_EXTRAS[16].test(part) && by.clashWon && mv > 0) {
      by.drainMana = (by.drainMana || 0) + mv;
    } else if (COUNTER_EXTRAS[12].test(part)) { // Reinterpret: the caster's costliest nonland card in hand with mana value up to the countered spell's
      const c = by.zones.hand.map(iid => by.cards[iid]).filter(x => !G.isLand(x) && cmcOfInst(x, lastDefOf) <= mv).sort((a, b) => cmcOfInst(b, lastDefOf) - cmcOfInst(a, lastDefOf))[0];
      if (c) castFree(by, c, { other: by === game ? game.bot && game.bot.s : game, defOf: lastDefOf }, lastDefOf);
      else G.log(by, `${src}: nothing in hand to cast for free.`);
    } else if (COUNTER_EXTRAS[11].test(part) && hit) { // Deny the Witch
      const n = creatures(by).length;
      addLife(game, role(hit), -n);
      G.log(by, `${src}: ${hit === game ? 'you lose' : 'Opp loses'} ${n} life.`);
    }
  }
}
// At the beginning of the next turn's upkeep (whoever's it is): the draws counterExtras saved.
function upkeepDraws(game) {
  for (const d of game.nextUpkeep || []) {
    const t = d.who === 'you' ? game : game.bot && game.bot.s;
    if (!t) continue;
    G.drawCards(t, d.n, t !== game);
    G.log(game, `${d.why}: ${d.who === 'you' ? 'you' : 'Opp'} drew ${d.n === 1 ? 'a card' : d.n + ' cards'}.`);
  }
  delete game.nextUpkeep;
}
// Crackdown Construct: "Whenever you activate an ability of an artifact or creature that isn't a mana
// ability, this creature gets +1/+1 until end of turn." src: what was activated, on table s.
const ACTIVATE_WATCH = /^whenever you activate an ability of an? (.+?)(?: that isn't a mana ability)?, (?:you may )?(.+)$/i;
function abilityActivated(game, s, src, defOf, ctx) {
  // Battlemage's Bracers: the ability just activated (game.lastAbility), copied for {1} when it can be paid
  const last = s.lastAbility;
  if (last && last.iid === src.iid && last.turn === s.turn && !/^add\b/i.test(last.effect || '')) {
    for (const w of permanents(s).filter(w => w.attachedTo === src.iid)) {
      const b = oracleLines(w, defOf).map(l => NEAR.BRACERS.exec(l)).find(Boolean);
      if (!b) continue;
      const pays = s === game ? !!G.autoPay(JSON.parse(JSON.stringify(s)), b[1]) : affordable(s, b[1], 0);
      if (!pays) continue;
      if (s === game) G.autoPay(s, b[1]); else onOpp(game, () => G.autoPay(s, b[1]));
      runFor(game, s, src, last.effect, `copied (${w.name})`, isOpps(game, s) ? null : ctx, defOf);
    }
  }
  for (const w of permanents(s)) {
    for (const line of oracleLines(w, defOf)) {
      const m = ACTIVATE_WATCH.exec(line);
      if (m && m[1].split(/\s+or\s+/).some(k => isA(src, k))) runFor(game, s, w, m[2], `${src.name}'s ability was activated`, isOpps(game, s) ? null : ctx, defOf);
    }
  }
  // Harsh Mentor (the other side's): "Whenever an opponent activates an ability of an artifact, creature, or land on the battlefield, if it
  // isn't a mana ability, this creature deals 2 damage to that player."
  const other = !game.bot ? null : s === game ? game.bot.s : game;
  if (!other) return;
  for (const w of permanents(other)) {
    // Wizened Mentor: "Whenever an opponent activates an ability of a permanent that isn't a mana ability, you create a 1/1 white Zombie creature token.
    // This ability triggers only once each turn."
    const wm = oracleLines(w, defOf).map(l => MENTOR.exec(l)).find(Boolean);
    if (wm && w.mentorTurn !== `${game.turn}/${game.bot.s.turn}`) { w.mentorTurn = `${game.turn}/${game.bot.s.turn}`; runFor(game, other, w, wm[1], `${src.name}'s ability was activated`, other === game ? ctx : null, defOf); }
    const h = oracleLines(w, defOf).map(l => HARSH.exec(l)).find(Boolean);
    if (h && ['artifact', 'creature', 'land'].some(k => isA(src, k))) runFor(game, other, w, `${w.name} deals ${h[1]} damage to each opponent`, `${src.name}'s ability was activated`, other === game ? ctx : null, defOf);
  }
}
const MENTOR = /^whenever an opponent activates an ability of a permanent that isn't a mana ability, (?:you )?(.+?)\. this ability triggers only once each turn\.?$/i;
const HARSH = /^whenever an opponent activates an ability of an artifact, creature, or land on the battlefield, if it isn't a mana ability, (?:this creature|.+?) deals (\d+) damage to that player\.?$/i;
// Forth Eorlingas!: "Whenever one or more creatures you control deal combat damage to one or more players this turn, you become the monarch."
// (spellCast marks the turn: crownOnHit; combatDamage, oppCombatDamage)
const FORTH = /^whenever one or more creatures you control deal combat damage to one or more players this turn, you become the monarch\.?$/i;
// Heraldic Banner's "choose a color": the color most of table s's creature cards are.
// not: a color it can't be (Thriving Isle: "choose a color other than blue").
function bestColor(s, defOf, not = null) {
  const n = {};
  Object.values(s.cards).filter(c => /\bcreature\b/i.test(front(c.typeLine))).forEach(c => colorsOf(c.bot || defOf(c.id) || {}).forEach(k => { n[k] = (n[k] || 0) + 1; }));
  return Object.keys(n).filter(k => k !== not).sort((a, b) => n[b] - n[a])[0] || (not === 'B' ? 'R' : 'B');
}
// Flashback {2}{B}{B}: its cost, or null.
// Encore {7}{R}{R} (Impulsivity): "{cost}, Exile this card from your graveyard: For each opponent, create a token
// copy that attacks that opponent this turn if able. They gain haste. Sacrifice them at the beginning of the next end step."
// Wire Surgeons (yours on the battlefield): "Each artifact creature card in your graveyard has encore. Its encore cost is equal to its mana cost." (lastTables)
const encoreOf = (inst, defOf) => {
  const m = oracleLines(inst, defOf).map(l => /^encore ((?:\{[^}]+\})+)/i.exec(l)).find(Boolean);
  if (m) return m[1];
  const t = inst.zone === 'graveyard' && lastTables.find(x => x && x.cards && x.cards[inst.iid] === inst);
  if (t && isA(inst, 'artifact') && G.isCreature(inst) && permanents(t).some(w => oracleLines(w, defOf).some(l => B29.WIRE_SURGEONS.test(l)))) return factsOf(inst, defOf).manaCost || factsOf(inst, defOf).cost || null;
  if (t && G.isCreature(inst) && isOutlaw(inst) && permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.FIXER.test(l)))) return `{${cmcOfInst(inst, defOf)}}`; // Graywater's Fixer
  if (t && G.isCreature(inst) && isA(inst, 'sliver') && permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.SLIVER_ENCORE.test(l)))) return `{${cmcOfInst(inst, defOf)}}`; // Sliver Gravemother
  return null;
};
function encore(game, s, inst, defOf) {
  if (!inst || inst.zone !== 'graveyard') return null;
  G.move(s, inst.iid, 'exile');
  const tok = G.createToken(s, { id: inst.id, name: inst.name, typeLine: inst.typeLine, custom: !!inst.custom, pt: inst.custom && inst.custom.pt, text: inst.custom && inst.custom.text, producedMana: inst.produces, mana: inst.mana || null, loyalty: inst.loyalty }, { quiet: true });
  if (isOpps(game, s)) tok.bot = inst.bot || facts(defOf(inst.id) || { typeLine: inst.typeLine });
  tok.pump = { pow: 0, tou: 0, ...tok.pump, kw: [...new Set([...((tok.pump && tok.pump.kw) || []), 'haste', MUST_ATTACK])] };
  atNextEnd(game, s, { sacrifice: tok.iid, name: tok.name });
  G.log(s, `Encore: a token copy of ${inst.name} with haste that attacks this turn; it's sacrificed at the next end step.`);
  return tok;
}
// Deep Analysis: "Flashback—{1}{U}, Pay 3 life." (flashbackLife: the life part)
// Harmonize (Wild Ride) the same way, without tapping a creature to pay less.
const FLASHBACK = /^(?:flashback|harmonize)\s*[—-]?\s*((?:\{[^}]+\})+)(?:, pay (\w+) life)?/i;
// Prepare (Stensian Sanguinist // Exsanguinate): "While it's prepared, you may cast a copy of its spell. Doing so unprepares it."
// The spell face: { name, cost, text } (or null).
function preparedSpell(inst, defOf) {
  const card = factsOf(inst, defOf);
  const names = String(card.name || inst.name || '').split(' // ');
  const types = String(card.typeLine || card.type_line || inst.typeLine || '').split(' // ');
  if (names.length < 2 || !/\b(instant|sorcery)\b/i.test(types[1] || '')) return null;
  const cost = String(card.manaCost || card.cost || '').split(' // ')[1] || '';
  const text = faceOracle(card.oracle, card.name || inst.name, true).split('\n').map(plainLine).filter(Boolean).join(' ');
  return { name: names[1], cost, text };
}
// Casts the copy on table s: pays (x for {X}), unprepares it, does the spell. Returns false if it can't be paid.
function castPrepared(game, s, inst, defOf, ctx, x = 0) {
  const sp = preparedSpell(inst, defOf);
  if (!sp || !inst.prepared) return false;
  const cost = sp.cost.replace(/\{X\}/gi, x ? `{${x}}` : '');
  if (!G.autoPay(JSON.parse(JSON.stringify(s)), cost)) return false;
  G.autoPay(s, cost);
  delete inst.prepared;
  const text = sp.text.replace(/\bX\b/g, String(x));
  runFor(game, s, inst, text, `cast a copy of ${sp.name}`, isOpps(game, s) ? null : ctx, defOf);
  return true;
}
// Unearth {7} (Tri-Sentinel): "{7}: Return this card from your graveyard to the battlefield. It gains haste. Exile it at the beginning
// of the next end step or if it would leave the battlefield. Unearth only as a sorcery." (game.js exiles it instead)
const unearthOf = (inst, defOf) => { const m = oracleLines(inst, defOf).map(l => /^unearth ((?:\{[^}]+\})+)/i.exec(l)).find(Boolean); if (m) return m[1]; const t = inst.arkUnearthTurn != null && lastTables.find(x => x && x.zones && x.cards[inst.iid] === inst); return t && inst.arkUnearthTurn === t.turn ? '{3}' : null; }; // Ghost Ark
function unearth(game, s, inst) {
  if (!inst || inst.zone !== 'graveyard') return false;
  G.move(s, inst.iid, 'battlefield', { put: true });
  inst.unearthed = true;
  inst.pump = { pow: 0, tou: 0, ...inst.pump, kw: [...new Set([...((inst.pump && inst.pump.kw) || []), 'haste'])] };
  atNextEnd(game, s, { sacrifice: inst.iid, name: inst.name });
  G.log(s, `Unearthed ${inst.name}: it has haste and is exiled at the next end step.`);
  return true;
}
// Past in Flames: tempFlashback is the cost it gave (its mana cost), until end of turn.
// Radical Idea: "Jump-start" (from the graveyard for its mana cost; the discard isn't asked for)
const flashbackOf = (inst, defOf) => { const m = oracleLines(inst, defOf).map(l => FLASHBACK.exec(l)).find(Boolean); return m ? m[1] : inst.tempFlashback || inst.lierFlashback || (oracleLines(inst, defOf).some(l => /^jump-start$/i.test(l)) ? factsOf(inst, defOf).manaCost || factsOf(inst, defOf).cost || null : null); }; // Lier: refreshGrants
// Raffine's Guidance: "You may cast this card from your graveyard by paying {2}{W} rather than paying its mana cost." (its cost, or null)
// Scourge of Nel Toth: "… by paying {B}{B} and sacrificing two creatures rather than paying its mana cost." (graveAltSac: how many; app.js asks which)
const GRAVE_ALT = /^you may cast this (?:card|creature) from your graveyard by paying ((?:\{[^}]+\})+)(?: and sacrificing (\w+) creatures)? rather than paying its mana cost\.?$/i;
const graveAltCost = (inst, defOf) => { const m = oracleLines(inst, defOf).map(l => GRAVE_ALT.exec(l)).find(Boolean); return m ? m[1] : null; };
const graveAltSac = (inst, defOf) => { const m = oracleLines(inst, defOf).map(l => GRAVE_ALT.exec(l)).find(Boolean); return m && m[2] ? toNumber(m[2]) || 0 : 0; };
const flashbackLife = (inst, defOf) => { const m = oracleLines(inst, defOf).map(l => FLASHBACK.exec(l)).find(Boolean); return m && m[2] ? toNumber(m[2]) || 0 : 0; };
// Ninjutsu {1}{B}: its cost, or null.
const ninjutsuOf = (inst, defOf) => { const m = oracleLines(inst, defOf).map(l => /^ninjutsu ((?:\{[^}]+\})+)/i.exec(l)).find(Boolean); return m ? m[1] : null; };

// "You have no maximum hand size." (Reliquary Tower) on table s.
const noMaxHand = (s, defOf) => !!s.noMaxHandGame || permanents(s).some(c => oracleLines(c, defOf).some(l => /^you have no maximum hand size\.?$/i.test(l)));

// Eerie Interlude: the cards on table s (iids) come back at the beginning of the next end step.
function flickerOut(game, s, iids, src) {
  const gone = iids.map(iid => s.cards[iid]).filter(c => c && c.zone === 'battlefield');
  gone.forEach(c => G.move(s, c.iid, 'exile'));
  game.flickerBack = [...(game.flickerBack || []), { who: s === game ? 'you' : 'opp', iids: gone.map(c => c.iid) }];
  G.log(s, `${src}: exiled ${gone.length ? andList(gone.map(c => c.name)) : 'nothing'} until the next end step.`);
}
// Norin the Wary (anyone's): "When a player casts a spell or a creature attacks, exile Norin. Return it to the battlefield under its owner's
// control at the beginning of the next end step." (not itself as it's cast: spell)
const NORIN = /^when a player casts a spell or a creature attacks, exile (.+?)\. return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i;
function norinWary(game, defOf, spell = null) {
  for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
    const out = permanents(t).filter(c => c !== spell && oracleLines(c, defOf).some(l => { const m = NORIN.exec(l); return m && isSelf(m[1], c); }));
    if (out.length) flickerOut(game, t, out.map(c => c.iid), out[0].name);
  }
}
// A two-faced card turns over (Etali, Bruce Banner, Cecil): the other face's text, power and toughness (the card's backPT), and a
// planeswalker face's loyalty (backLoyalty: Tamiyo, Seasoned Scholar; Grist, the Plague Swarm).
function transformNow(g, t, defOf) {
  if (g && g.zones && !t.flipped && g.towashiTurn !== g.turn && permanents(g).some(w => oracleLines(w, defOf).some(l => NEAR.TOWASHI.test(l)))) { g.towashiTurn = g.turn; G.drawCards(g, 1, !!(lastTables[0] && lastTables[0].bot && g !== lastTables[0])); } // Corruption of Towashi (once a turn)
  const card = defOf(t.id) || {};
  t.flipped = !t.flipped;
  if (t.flipped && card.backPT) t.basePT = card.backPT;
  else if (!t.flipped) delete t.basePT;
  if (isPlaneswalker(t)) t.counters = { ...t.counters, loyalty: Number(t.flipped ? card.backLoyalty : card.loyalty) || 3 };
  else if (t.counters) delete t.counters.loyalty;
  G.log(g, `${t.name} transformed into ${String(t.name).split(' // ')[t.flipped ? 1 : 0]}.`);
  // Avacyn, the Purifier; Abolisher of Bloodlines: "When this creature transforms into …, …"
  const game = lastTables.find(x => x && x.bot);
  if (t.flipped && game) for (const l of oracleLines(t, defOf)) { const tr = NEAR.TRANSFORMS_INTO.exec(l); if (tr) fireOn(game, g, t, 'transformed', tr[2], g === game ? { other: game.bot.s, defOf, hitOpps: k => { game.oppLife -= k; } } : null, defOf); }
}
function flickerReturn(game) {
  for (const f of game.flickerBack || []) {
    const t = f.who === 'you' ? game : game.bot && game.bot.s;
    if (!t) continue;
    const back = f.iids.filter(iid => t.cards[iid] && t.cards[iid].zone === 'exile');
    back.forEach(iid => { G.move(t, iid, 'battlefield', { put: true }); (f.counters || []).forEach(k => G.counter(t, iid, k, 1, { effect: true })); }); // Gilraen's vigilance and lifelink counters
    if (back.length) G.log(t, `Returned ${andList(back.map(iid => t.cards[iid].name))} to the battlefield (end step).`);
  }
  delete game.flickerBack;
}

// Wall of Stolen Identity: "You may have this creature enter as a copy of any creature on the
// battlefield, except it's a Wall in addition to its other types and has defender. When you do, tap
// the copied creature and it doesn't untap during its controller's untap step for as long as you
// control this creature." The card becomes the other one (its id, name and type line) until it
// leaves the battlefield (G's resetForZoneChange puts it back).
// Sculpting Steel: "… this artifact enter as a copy of any artifact on the battlefield." (cloneLine's artifactOnly)
const CLONE = /^you may have (?:this creature|.+?) enter as a copy of any (?:artifact or creature|creature|artifact) on the battlefield(, except it's an? (\w+) in addition to its other types(?: and has (\w+))?)?\.(?: when you do, tap the copied creature and it doesn't untap during its controller's untap step for as long as you control this creature\.)?$/i;
// Cursed Mirror: "As this artifact enters, you may have it become a copy of any creature on the
// battlefield until end of turn, except it has haste." (read as CLONE's match, with eot set)
const CLONE_EOT = /^as (?:this|.+?) enters, you may have it become a copy of any creature on the battlefield until end of turn, except it has (\w+)\.?$/i;
// Chameleon: "… enter as a copy of a creature you control, except his name is Chameleon, Master of Disguise." Spark Double: "… a creature
// or planeswalker you control, except it enters with an additional +1/+1 counter on it if it's a creature, … and it isn't legendary."
const CLONE_OWN = /^you may have (?:this creature|.+?) enter as a copy of an? (creature|creature or planeswalker) you control, except (?:(?:his|her|its) name is (.+?)|it enters with an additional \+1\/\+1 counter on it if it's a creature, it enters with an additional loyalty counter on it if it's a planeswalker, and it isn't legendary)\.?$/i;
// Altered Ego: "You may have this creature enter as a copy of any creature on the battlefield, except it enters with X additional +1/+1
// counters on it." (X: the one it was cast with)
const CLONE_X = /^you may have (?:this creature|.+?) enter as a copy of any creature on the battlefield, except it enters with x additional \+1\/\+1 counters on it\.?$/i;
// Deceptive Frostkite: "You may have this creature enter as a copy of a creature you control with power 4 or greater, except it's a Dragon in
// addition to its other types and it has flying."
const CLONE_POWER = /^you may have (?:this creature|.+?) enter as a copy of a creature you control with power (\d+) or greater, except it's an? (\w+) in addition to its other types and it has (\w+)\.?$/i;
const VIZIER = /^you may have (?:this creature|.+?) enter as a copy of any creature on the battlefield, except if (?:this creature|.+?) was embalmed, the token has no mana cost, it's white, and it's a zombie in addition to its other types\.?$/i;
const cloneLine = (inst, defOf) => oracleLines(inst, defOf).map(l => {
  if (VIZIER.test(l)) return [l, null, null, null];
  if (CLONE_X.test(l)) return Object.assign([l, null, null, null], { xCounters: true });
  const p = CLONE_POWER.exec(l);
  if (p) return Object.assign([l, ', except', p[2], p[3]], { own: true, minPow: Number(p[1]) });
  const e = CLONE_EOT.exec(l);
  if (e) return Object.assign([l, ', except', null, e[1]], { eot: true });
  const o = CLONE_OWN.exec(l);
  if (o) return Object.assign([l, null, null, null], { own: true, keepName: o[2] || null, plusCounter: !o[2], nonLegendary: !o[2] });
  const c = CLONE.exec(l);
  if (c && /\bany artifact on the battlefield\b/i.test(l)) c.artifactOnly = true;
  return c;
}).find(Boolean) || null;
// The creatures it can copy: [{ s, inst }]. Chameleon, Spark Double: only yours (the table it's on). Sculpting Steel: artifacts.
const cloneChoices = (game, inst, defOf = null) => {
  const m = defOf ? cloneLine(inst, defOf) : null;
  const home = [game, game.bot && game.bot.s].filter(Boolean).find(t => t.cards[inst.iid] === inst);
  const pool = t => (m && m.artifactOnly ? permanents(t).filter(c => isA(c, 'artifact')) : creatures(t));
  return [game, game.bot && game.bot.s].filter(Boolean).filter(t => !(m && m.own) || t === home).flatMap(t => pool(t).filter(c => c !== inst
    && !(m && m.minPow && stats(c, c.bot || defOf(c.id)).pow < m.minPow)).map(c => ({ s: t, inst: c }))); // Deceptive Frostkite: power 4 or greater
};
function becomeCopy(game, s, inst, pick, defOf) {
  const m = cloneLine(inst, defOf);
  if (!m || !pick) return;
  const target = pick.inst;
  inst.original = { id: inst.id, name: inst.name, typeLine: inst.typeLine, bot: inst.bot, copiedName: null };
  inst.id = target.id;
  inst.name = m.keepName || target.name; // Chameleon keeps his own name
  if (m.keepName) inst.copiedName = target.name; // …but "Prowler connives" in the copied text is still him (isSelf)
  const type = front(target.typeLine);
  inst.typeLine = m[2] && !new RegExp(`\\b${m[2]}\\b`, 'i').test(type) ? `${type}${type.includes('—') ? '' : ' —'} ${m[2]}` : type;
  if (m.nonLegendary) inst.typeLine = inst.typeLine.replace(/\blegendary\s+/i, ''); // Spark Double
  if (m.plusCounter && G.isCreature(target)) G.counter(s, inst.iid, '+1/+1', 1, { effect: true });
  if (m.xCounters && inst.xValue > 0) G.counter(s, inst.iid, '+1/+1', inst.xValue, { effect: true });
  if (m[3]) inst.extraKw = [m[3].toLowerCase()];
  if (m.eot) inst.copyUntil = s.turn; // Cursed Mirror: itself again at end of turn (G.endOfTurn)
  if (s === game) delete inst.bot;
  else inst.bot = facts(defOf(target.id) || { typeLine: inst.typeLine });
  if (/when you do, tap the copied creature/i.test(m[0])) {
    target.tapped = true;
    target.tappedFor = null;
    target.frozenBy = { who: s === game ? 'you' : 'opp', iid: inst.iid };
  }
  G.log(s, `${inst.original.name} entered as a copy of ${pick.s === s ? '' : pick.s === game ? 'your ' : "Opp's "}${target.name}${/when you do/i.test(m[0]) ? `, which is tapped and doesn't untap while it stays` : ''}.`);
}
// Opp (or an automatic game) copies the best creature there is.
function autoCopy(game, s, inst, defOf) {
  const pick = cloneChoices(game, inst, defOf).sort((a, b) => worthOf(b.inst, defOf) + (b.s !== s ? 1 : 0) - worthOf(a.inst, defOf) - (a.s !== s ? 1 : 0))[0]; // worthOf: value for creatures, mana value for others (Sculpting Steel)
  if (pick) becomeCopy(game, s, inst, pick, defOf);
}
// The copied creature untaps again once the copy is gone (refreshGrants).
function thawCopies(game) {
  const tables = [game, game.bot && game.bot.s].filter(Boolean);
  for (const t of tables) {
    for (const c of Object.values(t.cards)) {
      if (!c.frozenBy) continue;
      const src = (c.frozenBy.who === 'you' ? game : game.bot && game.bot.s);
      const w = src && src.cards[c.frozenBy.iid];
      if (!w || w.zone !== 'battlefield' || !(w.original || c.frozenBy.held) || c.zone !== 'battlefield') delete c.frozenBy; // held: Shipbreaker Kraken's, while it stays
    }
  }
}

const LAND_MANA = /^((?:\{[^}]+\})+), exile this card from your hand: target land gains "\{T\}: add ((?:\{C\})+)\.?" until this card is cast from exile\. you may cast this card for as long as it remains exiled\.?$/i;
// Abilities used from your hand: Cycling {3} (Spara's Headquarters), Transmute {1}{U}{U} (Drift of
// Phantasms: "search your library for a card with the same mana value"). [{ kind, cost, label }].
const HAND_DISCARD = /^((?:\{[^}]+\})+), discard this card: (.+)$/i;
function handAbilities(inst, defOf) {
  const out = handAbilityList(inst, defOf);
  const home = lastTables.find(t => t && t.zones && t.cards[inst.iid] === inst);
  const homeLines = home ? permanents(home).flatMap(w => oracleLines(w, defOf)) : [];
  const free = home && ((homeLines.some(l => NEAR.FREE_CYCLE_FIRST.test(l)) && !(home.cycleTurn === home.turn && home.cycleCount > 0)) || (homeLines.some(l => NEAR.FREE_CYCLE_SEVEN.test(l)) && home.zones.hand.length >= 7));
  if (free) out.filter(a => a.kind === 'cycling').forEach(a => { a.cost = ''; a.label = `${a.label}, free`; });
  return out;
}
function handAbilityList(inst, defOf) {
  const out = [];
  if (inst.grantCycling && !oracleLines(inst, defOf).some(l => /^cycling\b/i.test(l))) out.push({ kind: 'cycling', cost: inst.grantCycling, label: `Cycling (${inst.grantCycling}, Rhet-Tomb Mystic)` });
  // Jo Grant: "Each historic card in your hand has cycling {2}{W}."
  const jo = isHistoric(inst) && lastTables.filter(t => t && t.zones && t.cards[inst.iid] === inst).flatMap(t => permanents(t)).flatMap(w => oracleLines(w, defOf).map(l => NEAR.JO_GRANT.exec(l))).find(Boolean);
  if (jo && !oracleLines(inst, defOf).some(l => /^cycling\b/i.test(l))) out.push({ kind: 'cycling', cost: jo[1], label: `Cycling (${jo[1]}, Jo Grant)` });
  // Tectonic Reformation: "Each land card in your hand has cycling {R}."; Gavi (the first card cycled each turn) and New Perspectives (seven or more
  // cards in hand): cycling for {0} (applied below)
  const home = lastTables.find(t => t && t.zones && t.cards[inst.iid] === inst);
  const homeLines = home ? permanents(home).flatMap(w => oracleLines(w, defOf)) : [];
  const tr = G.isLand(inst) && homeLines.map(l => NEAR.LAND_CYCLING.exec(l)).find(Boolean);
  if (tr && !oracleLines(inst, defOf).some(l => /^cycling\b/i.test(l))) out.push({ kind: 'cycling', cost: tr[1], label: `Cycling (${tr[1]}, Tectonic Reformation)` });
  for (const line of oracleLines(inst, defOf)) {
    // Sylvan Reclamation: "Basic landcycling {2}" (search for a basic land instead of drawing); Angel of the Ruins: "Plainscycling {2}".
    const m = /^(cycling|transmute|basic landcycling|\w+cycling) ((?:\{[^}]+\})+)/i.exec(line); // (Wizardcycling: a Wizard card, app.js's search)
    if (m) out.push({ kind: m[1].toLowerCase(), cost: m[2], label: `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} (${m[2]})` });
    // Haunting Voyage: "Foretell {5}{B}{B}" (pay {2} on your turn to exile it face down; cast it on a later turn for the foretell cost)
    const f = /^foretell ((?:\{[^}]+\})+)$/i.exec(line);
    if (f) out.push({ kind: 'foretell', cost: '{2}', castCost: f[1], label: `Foretell ({2}): exile it face down, cast it on a later turn for ${f[1]}` });
    // Lock and Load, Pyretic Charge: "Plot {3}{U}" (pay it on your turn to exile it; cast it for free on a later turn: app.js)
    const pl = /^plot ((?:\{[^}]+\})+)$/i.exec(line);
    if (pl) out.push({ kind: 'plot', cost: pl[1], label: `Plot (${pl[1]}): exile it, cast it free on a later turn` });
    // Emrakul, the Exigent Doom: '{3}, Exile this card from your hand: Target land gains "{T}: Add {C}{C}" until this card is cast from exile. You
    // may cast this card for as long as it remains exiled.'
    // Elvish Spirit Guide: "Exile this card from your hand: Add {G}."
    const hm = /^exile this card from your hand: add ((?:\{[WUBRGC]\})+)\.?$/i.exec(line);
    if (hm) out.push({ kind: 'handMana', mana: hm[1].toUpperCase().match(/[WUBRGC]/g), label: `Exile it from your hand: add ${hm[1].toUpperCase()}` });
    const lm = LAND_MANA.exec(line);
    if (lm) out.push({ kind: 'landMana', cost: lm[1], mana: lm[2].match(/\{C\}/gi).length, label: `Exile it (${lm[1]}): a land taps for ${lm[2]} until you cast it from exile` });
    // Magma Opus: "{U/R}{U/R}, Discard this card: Create a Treasure token." Shigeki: "Channel — {X}{X}{G}{G}, Discard this card: …"
    // Skyscribing: "Forecast — {2}{U}, Reveal this card from your hand: Each player draws a card." (the card stays: keep)
    const fc = /^((?:\{[^}]+\})+), reveal this card from your hand: (.+?)\.?$/i.exec(line);
    if (fc) out.push({ kind: 'discardEffect', keep: true, cost: fc[1], effect: fc[2], label: `Forecast (${fc[1]}): ${fc[2]}` });
    const dc = HAND_DISCARD.exec(line);
    if (dc) out.push({ kind: 'discardEffect', cost: dc[1], effect: dc[2], label: `Discard it (${dc[1]}): ${dc[2]}` }); // {X}: app.js asks
  }
  return out;
}
// Aftermath (Dusk // Dawn): the back half, cast from your graveyard. { name, cost } or null.
function aftermathOf(inst, defOf) {
  const card = defOf(inst.id) || {};
  const names = String(card.name || '').split(' // ');
  if (names.length < 2 || !/^aftermath\b/im.test(faceOracle(card.oracle, card.name, true))) return null;
  return { name: names[1], cost: String(card.manaCost || '').split(' // ')[1] || '' };
}

// The permanents on table s that fit "creature with defender" (a cost to sacrifice one), not src.
function sacChoices(s, src, what, defOf) {
  const m = /^(.+?) with ([a-z]+(?: [a-z]+)?)$/i.exec(what);
  return permanents(s).filter(c => c !== src && cardFits(c, m ? m[1] : what) && (!m || stats(c, c.bot || defOf(c.id)).kw.has(m[2].toLowerCase())));
}

// Slaughter the Strong: the most valuable creatures [{ c, st }] with total power cap or less
// (power 0 or less always stays). Exact, since the cap is small.
function keepByPower(list, cap) {
  const free = list.filter(x => x.st.pow <= 0);
  const rest = list.filter(x => x.st.pow > 0 && x.st.pow <= cap);
  let best = { v: 0, set: [] };
  const go = (i, left, v, set) => {
    if (v > best.v) best = { v, set: [...set] };
    for (let k = i; k < rest.length; k++) {
      if (rest[k].st.pow <= left) { set.push(rest[k]); go(k + 1, left - rest[k].st.pow, v + value(rest[k].st), set); set.pop(); }
    }
  };
  if (rest.length <= 18) go(0, cap, 0, []);
  else { let left = cap; [...rest].sort((a, b) => value(b.st) / b.st.pow - value(a.st) / a.st.pow).forEach(x => { if (x.st.pow <= left) { best.set.push(x); left -= x.st.pow; } }); }
  return [...free, ...best.set];
}

// Crystal Barricade on table s: "Prevent all noncombat damage that would be dealt to other creatures you control."
// Everlasting Torment: "Damage can't be prevented." (on any table)
let allWither = false; // Everlasting Torment (grantsOnce)
let noPrevent = false; // (grantsOnce)
const preventsDamage = (s, inst, defOf) => !noPrevent && permanents(s).some(w => w !== inst && oracleLines(w, defOf).some(l => /^prevent all noncombat damage that would be dealt to other creatures you control\.?$/i.test(l)));

// Flumph: "Whenever this creature is dealt damage, you and target opponent each draw a card." s: its table.
// src: the source, when known (wither: Village Pillagers; Everlasting Torment makes all damage wither), or COMBAT (applyWither does those counters).
const COMBAT = 'combat';
function creatureDamaged(game, s, inst, n, defOf, ctx, src = null) {
  if (!(n > 0) || !inst) return;
  noteDamage(game, n); // Impact Resonance
  // Wrathful Raptors: your Dinosaur dealt damage deals that much to the opponent
  if (game && game.bot && s && n > 0) permanents(s).forEach(w => { const wr = oracleLines(w, defOf).map(l => NEAR.WRATHFUL_RAPTORS.exec(l)).find(Boolean); if (wr && isA(inst, wr[1])) damagePlayer(game, s === game ? 'opp' : 'you', n, w.name, defOf); });
  // Fiendlash: the equipped creature dealt damage: its power to the opponent
  if (game && game.bot && s && n > 0 && G.attachmentsOf(s, inst.iid).some(id => s.cards[id] && oracleLines(s.cards[id], defOf).some(l => NEAR.FIENDLASH.test(l)))) damagePlayer(game, s === game ? 'opp' : 'you', Math.max(0, stats(inst, factsOf(inst, defOf)).pow), 'Fiendlash', defOf);
  // Archfiend of Spite: damaged (read as by the other side): that player loses that much life
  if (game && game.bot && s && n > 0 && oracleLines(inst, defOf).some(l => NEAR.ARCHFIEND_SPITE.test(l))) addLife(game, s === game ? 'opp' : 'you', -n);
  // Donna Noble: she or her pair dealt damage: that much to the opponent
  if (game && game.bot && s) for (const w of permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.DONNA.test(l)))) { const mate = soulMate(s, w, defOf); if (inst === w || inst === mate) damagePlayer(game, s === game ? 'opp' : 'you', n, w.name, defOf); }
  // Bloatfly Swarm: the damage takes its +1/+1 counters instead, a rad counter for each player per counter
  if (((inst.counters || {})['+1/+1'] || 0) > 0 && oracleLines(inst, defOf).some(l => NEAR.BLOATFLY.test(l))) {
    const k = Math.min(n, inst.counters['+1/+1']);
    G.counter(s, inst.iid, '+1/+1', -k);
    [game, game && game.bot && game.bot.s].filter(Boolean).forEach(t => giveRad(t, k));
    return;
  }
  // Phantom Nishoba: the damage is prevented; a +1/+1 counter comes off instead
  if (oracleLines(inst, defOf).some(l => NEAR.NISHOBA.test(l))) { if ((inst.counters || {})['+1/+1'] > 0) G.counter(s, inst.iid, '+1/+1', -1, { effect: true }); G.log(s, `${inst.name}: damage prevented; a +1/+1 counter came off.`); return; }
  // Blazing Sunsteel: "Whenever equipped creature is dealt damage, it deals that much damage to any target."
  if (game && game.bot && s && !inst.sunsteelBusy) {
    for (const w of permanents(s).filter(w => w.attachedTo === inst.iid && oracleLines(w, defOf).some(l => NEAR.SUNSTEEL.test(l)))) {
      inst.sunsteelBusy = true;
      try { runFor(game, s, inst, `this creature deals ${n} damage to any target`, `dealt ${n} damage (${w.name})`, s === game ? ctx : null, defOf); } finally { delete inst.sunsteelBusy; }
    }
  }
  if (src !== COMBAT && (allWither || (src && src.zone === 'battlefield' && stats(src, factsOf(src, defOf)).kw.has('wither')))) {
    G.counter(s, inst.iid, '-1/-1', n, { effect: true });
    G.log(s, `${inst.name}: ${n} damage as -1/-1 counters (wither).`);
    return;
  }
  // Panther Habit: "If equipped creature would be dealt damage, prevent that damage and put that many +1/+1 counters on it."
  if (stats(inst, factsOf(inst, defOf)).kw.has(DMG_COUNTERS)) { G.counter(s, inst.iid, '+1/+1', n, { effect: true }); G.log(s, `${inst.name}: ${n} damage prevented, ${n} +1/+1 counter${n === 1 ? '' : 's'} instead.`); return; }
  // Unbreathing Horde: "If this creature would be dealt damage, prevent that damage and remove a +1/+1 counter from it." (at 0/0 it dies)
  if (stats(inst, factsOf(inst, defOf)).kw.has(DMG_SHRINKS)) {
    if (((inst.counters || {})['+1/+1'] || 0) > 0) G.counter(s, inst.iid, '+1/+1', -1);
    G.log(s, `${inst.name}: ${n} damage prevented, a +1/+1 counter removed instead.`);
    if (inst.zone === 'battlefield' && stats(inst, factsOf(inst, defOf)).tou <= 0) G.move(s, inst.iid, inst.commander ? 'command' : 'graveyard');
    return;
  }
  const first = !inst.damageTaken;
  inst.damageTaken = (inst.damageTaken || 0) + n; // this turn (Tangled Colony)
  if (n > 0 && inst.zone === 'battlefield' && [game, game && game.bot && game.bot.s].filter(t => t && t.zones).some(t => permanents(t).some(a => a.attachedTo === inst.iid && oracleLines(a, defOf).some(l => NEAR.FROZEN_SOLID.test(l)))) && !stats(inst, factsOf(inst, defOf)).kw.has('indestructible')) { G.move(s, inst.iid, inst.commander ? 'command' : 'graveyard'); G.log(s, `Frozen Solid: ${inst.name} was destroyed.`); return; } // Frozen Solid
  for (const line of oracleLines(inst, defOf)) {
    // Hercules: "Whenever Hercules is dealt damage for the first time each turn, put that many +1/+1 counters on him."
    const m = /^whenever (.+?) is dealt damage( for the first time each turn)?, (?:you may )?(.+)$/i.exec(line);
    if (!m || !isSelf(m[1], inst) || (m[2] && !first)) continue;
    const mine = Object.assign({ oppsDraw: k => { if (game.bot) G.drawCards(game.bot.s, k, true); }, other: game.bot ? game.bot.s : null, defOf }, ctx);
    runFor(game, s, inst, m[3].replace(/\bthat (?:much|many)\b/gi, String(n)), `dealt ${n} damage`, isOpps(game, s) ? null : mine, defOf); // Metropolis Reformer: "you gain that much life"
  }
}

// Does player who ('you' or 'opp') have hexproof (Crystal Barricade, Teyo) or protection from everything (Teferi's Protection)?
const playerShielded = (game, who, defOf) => {
  const t = who === 'you' ? game : game.bot && game.bot.s;
  return !!t && (proFromOpps(t) || permanents(t).some(c => oracleLines(c, defOf).some(l => /^you have hexproof\.?$/i.test(l))));
};
// Teferi's Protection, The One Ring: "you gain protection from everything" until your next turn; Absolute Virtue: "You have protection from
// each of your opponents." (t.proFromOpps, refreshGrants). Opp doesn't target you, and damage from the other side is prevented.
const PRO_FROM_OPPS = /^you have protection from each of your opponents\.?$/i;
const proFromOpps = t => !!t && (!!t.proFromOpps || !!(t.untilNextTurn && t.untilNextTurn.protection));

// An opponent of table s was dealt noncombat damage n: "Whenever an opponent is dealt noncombat
// damage, put a +1/+1 counter on Massacre Girl." on s.
const DEALT_WATCH = /^whenever an opponent is dealt noncombat damage, (?:you may )?(.+)$/i;
function opponentDamaged(game, s, n, defOf, ctx) {
  if (!(n > 0) || !s) return;
  for (const w of permanents(s)) {
    for (const line of oracleLines(w, defOf)) {
      const m = DEALT_WATCH.exec(line);
      if (m) runFor(game, s, w, m[1], `an opponent was dealt ${n} noncombat damage`, isOpps(game, s) ? null : ctx, defOf);
    }
  }
}

// A spell cast on table s targets something (pick: { inst, s } or { player }): heroic ("Whenever you
// cast a spell that targets this creature, …") and Danitha ("… that targets an opponent or a
// creature an opponent controls, …").
const TARGET_WATCH = /^(?:heroic\s*[—-]\s*)?whenever you cast a spell that targets (.+?), (?:you may )?(.+)$/i;
// Frontline Heroism: "Whenever you cast a spell that targets only a single creature you control, create a 1/1 red Soldier creature token
// with haste, then copy that spell. The copy targets that token." (eff: the spell's targetEffect, done again on the token)
const CRIME = /^whenever an opponent commits a crime, (?:you may )?(.+)$/i;
const SILVERFUR = /^whenever an? (.+?) you control becomes the target of an instant or sorcery spell, (?:you may )?(.+)$/i;
const COPY_TO_TOKEN = /^(.+?), then copy that spell\. the copy targets that token\.?$/i;
const SPREAD_COPY = /^whenever (a player casts|you cast) an instant or sorcery spell that targets only (?:this creature|.+?), (?:that player copies|copy) that spell for each other creature (?:they|you) control that the spell could target\. each copy targets a different one of those creatures\.?$/i;
function spellTargeted(game, s, spell, pick, defOf, ctx, eff = null) {
  if (!pick || !spell) return;
  // Level Up: its "put a +1/+1 counter on enchanted creature" waited for you to attach it.
  if (spell.onAttachCounter && pick.inst && pick.s && pick.inst.zone === 'battlefield') { G.counter(pick.s, pick.inst.iid, spell.onAttachCounter, 1, { effect: true }); delete spell.onAttachCounter; }
  if (pick.s && pick.s !== s && pick.s.zones) permanents(pick.s).filter(w => oracleLines(w, defOf).some(l => NEAR.RAYNE.test(l))).forEach(w => G.drawCards(pick.s, permanents(pick.s).concat(permanents(s)).some(a => a.attachedTo === w.iid) ? 2 : 1, !!(game && pick.s !== game))); // Rayne
  if (pick.inst && pick.s && pick.inst.zone === 'battlefield' && G.isCreature(pick.inst) && [game, game && game.bot && game.bot.s].filter(Boolean).some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.COWARDICE.test(l))))) { G.move(pick.s, pick.inst.iid, pick.inst.commander ? 'command' : 'hand'); G.log(pick.s, `Cowardice: ${pick.inst.name} returned to its owner's hand.`); return; } // Cowardice
  if (pick.inst && pick.s && pick.inst.zone === 'battlefield' && oracleLines(pick.inst, defOf).some(l => NEAR.MIROZEL.test(l))) { G.move(pick.s, pick.inst.iid, pick.inst.commander ? 'command' : 'hand'); G.log(pick.s, `${pick.inst.name} was targeted, so it returned to its owner's hand.`); return; } // Mirozel
  if (pick.inst && pick.s && pick.inst.zone === 'battlefield' && oracleLines(pick.inst, defOf).some(l => NEAR.PHANTASMAL_TARGETED.test(l) || NEAR.TARGETED_SAC_PERM.test(l))) { G.move(pick.s, pick.inst.iid, pick.inst.commander ? 'command' : 'graveyard'); G.log(pick.s, `${pick.inst.name} was targeted, so it was sacrificed.`); return; } // Phantasmal Dreadmaw, Shieldback
  const foe = s === game ? 'opp' : 'you';
  if (pick.inst && pick.s && pick.inst.zone === 'battlefield' && game && game.bot) [game, game.bot.s].forEach(t => permanents(t).filter(a => a.attachedTo === pick.inst.iid && oracleLines(a, defOf).some(l => NEAR.ICE_CAGE.test(l))).forEach(a => { G.move(t, a.iid, 'graveyard'); G.log(t, `${a.name} was destroyed.`); })); // Ice Cage
  if (pick.inst && pick.s && pick.inst.zone === 'battlefield' && G.isCreature(pick.inst) && game && game.bot) { const dt = pick.s === game ? game.bot.s : game; if (permanents(dt).some(w => oracleLines(w, defOf).some(l => NEAR.DISMISS.test(l)))) { G.move(pick.s, pick.inst.iid, pick.inst.commander ? 'command' : 'graveyard'); G.log(pick.s, `Dismiss into Dream: ${pick.inst.name} was sacrificed.`); } } // Dismiss into Dream
  if (pick.s && pick.s !== s && s.crimeTurn !== s.turn) { s.crimeTurn = s.turn; const o = pick.s; permanents(s).forEach(w => { const cm = oracleLines(w, defOf).map(l => NEAR.CRIME_MILL.exec(l)).find(Boolean); if (cm) G.mill(o, toNumber(cm[1]) || 0); if (oracleLines(w, defOf).some(l => NEAR.LAZAV_CRIME.test(l)) && w.lazavTurn !== s.turn) { w.lazavTurn = s.turn; G.counter(s, w.iid, '+1/+1', 1, { effect: true }); } if (oracleLines(w, defOf).some(l => NEAR.MARCHESA.test(l)) && G.autoPay(JSON.parse(JSON.stringify(s)), '{1}')) { G.autoPay(s, '{1}'); const ids = s.zones.library.slice(0, 2); const best = [...ids].sort((a, b) => cmcOfInst(s.cards[b], defOf) - cmcOfInst(s.cards[a], defOf))[0]; ids.forEach(iid => G.move(s, iid, iid === best ? 'hand' : 'graveyard')); } if (oracleLines(w, defOf).some(l => NEAR.CRIME_LOOT.test(l))) { G.drawCards(s, 1, s !== game); const wh = worstInHand(s); if (wh) G.move(s, wh, 'graveyard'); } const cs = oracleLines(w, defOf).map(l => NEAR.CRIME_SURVEIL.exec(l)).find(Boolean); if (cs) runEffect(s, `surveil ${cs[1]}`, { self: w, defOf }); }); } // crime: Deepmuck Desperado, Duelist of the Mind, Marauding Sphinx
  if (pick.inst && pick.s === s && pick.inst.zone === 'battlefield' && oracleLines(pick.inst, defOf).some(l => NEAR.STORMCHASER.test(l))) G.drawCards(s, 1, s !== game); // Stormchaser Drake
  if (pick.inst && pick.s && pick.inst.zone === 'battlefield' && oracleLines(pick.inst, defOf).some(l => NEAR.FBLTHP_TARGETED.test(l))) { G.move(pick.s, pick.inst.iid, 'library'); G.shuffle(pick.s); } // Fblthp, the Lost
  // Willbreaker: your spell targeting the opponent's creature takes it while Willbreaker stays
  if (pick.inst && pick.s && pick.s !== s && G.isCreature(pick.inst) && pick.inst.zone === 'battlefield') { const wb = permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.WILLBREAKER.test(l))); if (wb) { const got = gainControl(pick.s, pick.inst.iid, s, defOf); if (got) got.heresyBy = wb.iid; } }
  // Myriad Construct: targeted by a spell, it's sacrificed for that many 1/1 Constructs
  if (pick.inst && pick.s && pick.inst.zone === 'battlefield' && oracleLines(pick.inst, defOf).some(l => NEAR.MYRIAD_SPLIT.test(l))) { const n = Math.max(0, stats(pick.inst, factsOf(pick.inst, defOf)).pow); G.move(pick.s, pick.inst.iid, 'graveyard'); for (let i = 0; i < n; i++) { const tok = G.createToken(pick.s, { custom: true, name: 'Construct', typeLine: 'Token Artifact Creature — Construct', pt: '1/1', text: '' }, { quiet: true }); if (tok) tok.tokenColors = []; } }
  // Parnesse, the Subtle Brush: a spell targeting the other side's permanents costs its caster 4 life (always paid)
  if (pick.s && pick.s !== s) permanents(pick.s).forEach(w => { const pt = oracleLines(w, defOf).map(l => NEAR.PARNESSE_TAX.exec(l)).find(Boolean); if (pt) { addLife(game, s === game ? 'you' : 'opp', -Number(pt[1])); G.log(s, `${w.name}: paid ${pt[1]} life for targeting.`); } });
  // Mirrorwing Dragon: "Whenever a player casts an instant or sorcery spell that targets only this creature, that player copies that spell for
  // each other creature they control that the spell could target. Each copy targets a different one of those creatures." (eff done on each)
  // Zada, Hedron Grinder: "Whenever you cast an instant or sorcery spell that targets only Zada, copy that spell for each other creature you
  // control that the spell could target. …" (only its controller's spells)
  if (eff && pick.inst && pick.s && pick.inst.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))
    && oracleLines(pick.inst, defOf).some(l => { const z = SPREAD_COPY.exec(l); return !!z && (!/^you/i.test(z[1]) || pick.s === s); })) {
    const others = creatures(s, c => c !== pick.inst && canTarget(eff, c, stats(c, factsOf(c, defOf)), true, isOpps(game, s)));
    others.forEach(c => applyTarget(game, s, c, eff, `${spell.name} (copy, ${pick.inst.name})`, defOf, s));
    if (others.length) G.log(s, `${pick.inst.name}: ${spell.name} was copied for ${andList(others.map(c => c.name))}.`);
  }
  // Goldspan Dragon: "Whenever this creature attacks or becomes the target of a spell, create a Treasure token." (anyone's spell)
  if (pick.inst && pick.s && pick.inst.zone === 'battlefield') {
    for (const line of oracleLines(pick.inst, defOf)) {
      const m = /^whenever (.+?) (?:attacks or )?becomes the target of a spell, (?:you may )?(.+)$/i.exec(line);
      if (m && isSelf(m[1], pick.inst)) fireOn(game, pick.s, pick.inst, `targeted by ${spell.name}`, m[2], pick.s === game ? (ctx || { other: game.bot && game.bot.s, defOf }) : null, defOf);
    }
    if (oracleLines(pick.inst, defOf).some(l => NEAR.SKITTERSPIKE.test(l))) damagePlayer(game, pick.s === game ? 'opp' : 'you', Math.max(0, stats(pick.inst, factsOf(pick.inst, defOf)).pow), pick.inst.name, defOf); // Giggling Skitterspike
    // Bonecrusher Giant: targeted by a spell: 2 damage to that spell's controller
    if (oracleLines(pick.inst, defOf).some(l => NEAR.BONECRUSHER.test(l))) damagePlayer(game, s === game ? 'you' : 'opp', 2, pick.inst.name, defOf);
    // Tectonic Giant: targeted by an opponent's spell: 3 damage to each opponent
    if (pick.s !== s && oracleLines(pick.inst, defOf).some(l => NEAR.TECTONIC.test(l))) damagePlayer(game, pick.s === game ? 'opp' : 'you', 3, pick.inst.name, defOf);
    // Silverfur Partisan: "Whenever a Wolf or Werewolf you control becomes the target of an instant or sorcery spell, …" (anyone's spell)
    if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) {
      for (const w of permanents(pick.s)) {
        for (const line of oracleLines(w, defOf)) {
          const m = SILVERFUR.exec(line);
          if (m && isA(pick.inst, m[1])) fireOn(game, pick.s, w, `${pick.inst.name} was targeted by ${spell.name}`, m[2], pick.s === game ? (ctx || { other: game.bot && game.bot.s, defOf }) : null, defOf);
        }
      }
    }
  }
  const victim = pick.player ? (pick.player === 'you' ? game : game.bot && game.bot.s) : pick.s;
  if (victim && victim !== s && game.bot) {
    for (const w of permanents(victim)) {
      const cr = oracleLines(w, defOf).map(l => CRIME.exec(l)).find(Boolean);
      if (cr) runFor(game, victim, w, cr[1], `an opponent committed a crime (${spell.name})`, victim === game ? ctx : null, defOf);
    }
    // Bandit's Haul: you committed a crime (once a turn): a loot counter
    permanents(s).filter(w => w.haulTurn !== s.turn && oracleLines(w, defOf).some(l => NEAR.BANDIT.test(l))).forEach(w => { w.haulTurn = s.turn; G.counter(s, w.iid, 'loot', 1, { effect: true }); });
  }
  for (const w of permanents(s)) {
    for (const line of oracleLines(w, defOf)) {
      // Pearl-Ear: "Whenever you cast an Aura spell that targets a modified permanent you control, draw a card." (modified: counters, or
      // equipment or another aura on it; app.js has attached this one already)
      const pe = /^whenever you cast an aura spell that targets a modified permanent you control, (?:you may )?(.+)$/i.exec(line);
      if (pe) {
        const c = pick.inst;
        const modified = c && (Object.values(c.counters || {}).some(v => v > 0) || Object.keys(c.boosts || {}).some(k => k !== spell.iid));
        if (G.isAura(spell) && pick.s === s && modified) runFor(game, s, w, pe[1], `${spell.name} targeted ${c.name}`, isOpps(game, s) ? null : ctx, defOf);
        continue;
      }
      const m = TARGET_WATCH.exec(line.replace(/ targets only a single /i, ' targets a '));
      if (!m) continue;
      const copy = COPY_TO_TOKEN.exec(m[2]);
      if (copy && !(pick.inst && pick.s === s)) continue;
      if (copy) {
        const before = new Set(s.zones.battlefield);
        runFor(game, s, w, copy[1], `${spell.name} targeted ${pick.inst.name}`, isOpps(game, s) ? null : ctx, defOf);
        const tok = s.zones.battlefield.filter(iid => !before.has(iid)).map(iid => s.cards[iid]).find(c => c && c.token);
        if (tok && eff) {
          const line2 = applyTarget(game, s, tok, eff, `${spell.name} (copy)`, defOf, s);
          G.log(s, `${w.name}: copied ${spell.name} onto ${tok.name}${line2 ? ` (${line2})` : ''}.`);
        } else if (tok) G.log(s, `${w.name}: copy ${spell.name} onto ${tok.name} by hand.`);
        continue;
      }
      const hit = m[1].split(/\s+or\s+/).some(alt => {
        const a = alt.trim().toLowerCase();
        if (pick.player) return /^an opponent$/.test(a) ? pick.player === foe : /^a player$/.test(a);
        const mine = pick.s === s;
        if (isSelf(a, w)) return pick.inst === w;
        const c = /^an? (.+?)(?: (you control|an opponent controls))?$/.exec(a);
        return !!c && isA(pick.inst, c[1]) && (!c[2] || (c[2] === 'you control') === mine);
      });
      if (hit) runFor(game, s, w, m[2], `${spell.name} targeted ${pick.player ? (pick.player === 'you' ? 'you' : 'Opp') : pick.inst.name}`, isOpps(game, s) ? null : ctx, defOf);
    }
  }
}

// Ebondeath, Dracolich: "You may cast this card from your graveyard if a creature not named
// Ebondeath, Dracolich died this turn." (s.deathsThisTurn, kept by afterDeath.)
// Gravecrawler: "You may cast this card from your graveyard as long as you control a Zombie." (GRAVE_CAST2)
const GRAVE_CAST = /^you may cast this card from your graveyard if a creature not named (.+?) died this turn\.?$/i;
const GRAVE_CAST2 = /^you may cast this card from your graveyard as long as you control an? (\w+)\.?$/i;
// Squee, the Immortal: "You may cast this card from your graveyard or from exile." (from exile: cardMoved makes it playable there)
// Haakon, Stromgald Scourge: "You may cast this card from your graveyard, but not from anywhere else." (from your hand is still allowed here)
const GRAVE_CAST3 = /^you may cast this card from your graveyard(?: or from exile|, but not from anywhere else)?\.?$/i;
// Devour N: the N, or 0.
const devourOf = (inst, defOf) => { const m = oracleLines(inst, defOf).map(l => /^devour (?:food )?(\d+)$/i.exec(l)).find(Boolean); return m ? Number(m[1]) : 0; };
// Feasting Hobbit: "Devour Food 3" eats Foods instead of creatures.
const devourWhat = (inst, defOf) => (oracleLines(inst, defOf).some(l => /^devour food \d+$/i.test(l)) ? 'food' : 'creature');
// Escape (Woe Strider): "Escape—{3}{B}{B}, Exile four other cards from your graveyard." { cost, exile } or null.
const escapeOf = (inst, defOf) => {
  const m = oracleLines(inst, defOf).map(l => /^escape\s*[—-]\s*((?:\{[^}]+\})+), exile (\w+) other cards from your graveyard\.?$/i.exec(l)).find(Boolean);
  if (m) return { cost: m[1], exile: toNumber(m[2]) || 0 };
  // Desdemona: a creature card given escape this turn, for its mana cost and two other cards
  const dt = inst.escapeTurn != null && inst.zone === 'graveyard' && lastTables.find(x => x && x.zones && x.cards[inst.iid] === inst);
  if (dt && inst.escapeTurn === dt.turn) return { cost: String((defOf(inst.id) || {}).manaCost || '').split(' // ')[0], exile: 2 };
  // The Master of Keys: each enchantment card in your graveyard escapes for its mana cost and three other cards
  const t = isA(inst, 'enchantment') && inst.zone === 'graveyard' && lastTables.find(x => x && x.zones && x.cards[inst.iid] === inst);
  if (t && permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.MASTER_ESCAPE.test(l)))) return { cost: String((defOf(inst.id) || {}).manaCost || '').split(' // ')[0].replace(/\{X\}/gi, ''), exile: 3 };
  return null;
};
// A card with a cycling ability (Herald of the Forgotten, Spellpyre Phoenix, Zenith Flare, Abandoned Sarcophagus)
const hasCycling = (c, defOf) => !!c && oracleLines(c, defOf).some(l => /^(?:basic land|plains|island|swamp|mountain|forest|\w+)?cycling\b/i.test(l));
const escapeOk = (s, inst, defOf) => { const e = inst && inst.zone === 'graveyard' && escapeOf(inst, defOf); return !!e && s.zones.graveyard.length - 1 >= e.exile; };
// Mayhem {2}{U} (Chameleon): "You may cast this card from your graveyard for {2}{U} if you discarded it this turn."
const mayhemOf = (inst, defOf) => { const m = oracleLines(inst, defOf).map(l => /^mayhem ((?:\{[^}]+\})+)/i.exec(l)).find(Boolean); return m ? m[1] : null; };
const mayhemOk = (s, inst, defOf) => !!inst && inst.zone === 'graveyard' && inst.discardedTurn === s.turn && !!mayhemOf(inst, defOf);
// What Opp pays for a spell from a zone: mayhem from the graveyard; from exile nothing (free) or any mana (Klaw).
function oppCost(s, inst, zone, defOf) {
  const cost = (inst.bot && inst.bot.cost) || '';
  if (zone === 'graveyard' && !graveCast(s, inst, defOf) && mayhemOk(s, inst, defOf)) return mayhemOf(inst, defOf);
  if (zone === 'graveyard' && !graveCast(s, inst, defOf) && escapeOk(s, inst, defOf)) return escapeOf(inst, defOf).cost;
  if (zone === 'graveyard' && !graveCast(s, inst, defOf) && flashbackOf(inst, defOf)) return flashbackOf(inst, defOf);
  if (zone === 'exile' && inst.playable) return inst.playable.free ? '' : inst.playable.anyMana ? cost.replace(/\{[WUBRG](?:\/[WUBRGP2])?\}/gi, '{1}') : cost;
  return cost;
}
// Dragon Man: "You may cast this card from your graveyard by discarding a card in addition to paying its other costs."
const graveDiscards = (inst, defOf) => (oracleLines(inst, defOf).some(l => /^you may cast this card from your graveyard by discarding a card in addition to paying its other costs\.?$/i.test(l)) ? 'card'
  : (oracleLines(inst, defOf).some(l => /^retrace$/i.test(l)) || historianRetrace(inst, defOf)) ? 'land' : null);
// Kotis, Sibsig Champion: "Once during each of your turns, you may cast a creature spell from your graveyard by exiling three other cards from
// your graveyard in addition to paying its other costs." (payKotis exiles them: app.js's tryPlay, castOne)
const KOTIS = /^once during each of your turns, you may cast a creature spell from your graveyard by exiling (\w+) other cards from your graveyard in addition to paying its other costs\.?$/i;
const kotisN = (s, defOf) => { const m = permanents(s).map(w => oracleLines(w, defOf).map(l => KOTIS.exec(l)).find(Boolean)).find(Boolean); return m ? toNumber(m[1]) : 0; };
const kotisOk = (s, inst, defOf) => !!inst && inst.zone === 'graveyard' && G.isCreature(inst) && !s.offTurn && s.kotisTurn !== s.turn
  && kotisN(s, defOf) > 0 && s.zones.graveyard.length - 1 >= kotisN(s, defOf);
function payKotis(s, inst, defOf) {
  const n = kotisN(s, defOf);
  const pick = s.zones.graveyard.filter(iid => iid !== inst.iid).sort((a, b) => (G.isLand(s.cards[b]) - G.isLand(s.cards[a])) || (cmcOfInst(s.cards[a], defOf) - cmcOfInst(s.cards[b], defOf))).slice(0, n);
  pick.forEach(iid => G.move(s, iid, 'exile'));
  s.kotisTurn = s.turn;
  G.log(s, `Kotis: exiled ${pick.length} other cards from the graveyard to cast ${inst.name}.`);
}
const BROOD = /^once during each of your turns, you may cast a permanent spell from your graveyard by sacrificing a land in addition to paying its other costs\.?$/i;
const broodOk = (s, inst, defOf) => !!inst && inst.zone === 'graveyard' && !G.isLand(inst) && !/\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && s.broodTurn !== s.turn && !s.offTurn
  && permanents(s).some(G.isLand) && permanents(s).some(c => (!c.stationAt || ((c.counters || {}).charge || 0) >= c.stationAt) && oracleLines(c, defOf).some(l => BROOD.test(l)));
// Pays it: your least useful land (app.js lets you pick yours).
function payBrood(s, inst, defOf, land = null) {
  const go = land ? s.cards[land] : permanents(s).filter(G.isLand).sort((a, b) => (G.producesOf(a).length - G.producesOf(b).length) || (b.tapped - a.tapped))[0];
  if (!go) return;
  s.broodTurn = s.turn;
  G.move(s, go.iid, 'graveyard');
  G.log(s, `Sacrificed ${go.name} to cast ${inst.name} from the graveyard (Exploration Broodship).`);
  const game = lastTables[0];
  if (game && game.zones) sacrificed(game, s, go, defOf, null);
}
// Haakon, Stromgald Scourge: "As long as Haakon is on the battlefield, you may cast Knight spells from your graveyard." Gisa and Geralf: "Once
// during each of your turns, you may cast a Zombie creature spell from your graveyard." (once: s.graveOnceTurn, marked by cardMoved) Liliana,
// Untouched by Death's −3: "You may cast Zombie spells from your graveyard this turn." (s.graveKind)
const GRAVE_KIND = /^as long as .+? is on the battlefield, you may cast (\w+) spells from your graveyard\.?$/i;
const GRAVE_ONCE = /^once during each of your turns, you may cast an? ([a-z]+(?: creature)?) spell from your graveyard\.?$/i;
// The ways inst may be cast from s's graveyard by its kind: [{ what, once }].
function graveKinds(s, inst, defOf) {
  if (!inst || G.isLand(inst)) return [];
  const lines = permanents(s).flatMap(c => oracleLines(c, defOf || lastDefOf));
  const out = lines.map(l => GRAVE_KIND.exec(l)).filter(Boolean).map(m => ({ what: m[1] }));
  if (s.graveKind && s.graveKind.turn === s.turn) out.push({ what: s.graveKind.what });
  if (!s.offTurn && s.graveOnceTurn !== s.turn) lines.map(l => GRAVE_ONCE.exec(l)).filter(Boolean).forEach(m => out.push({ what: m[1], once: true }));
  return out.filter(k => k.what.split(' ').every(w => spellFits(inst, w, defOf || lastDefOf)));
}
function graveCast(s, inst, defOf, noBrood = false) {
  if (!inst || inst.zone !== 'graveyard') return false;
  if (!noBrood && broodOk(s, inst, defOf) && !graveCast(s, inst, defOf, true)) return true;
  if (inst.graveOkTurn === s.turn) return true; // Conduit of Worlds picked it this turn
  if (inst.graveOkUntil != null && inst.graveOkUntil >= s.turn) return true; // Hildibrand Manderville
  if (!G.isLand(inst) && inst.discardedTurn === s.turn && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.GOBLIN_MAYHEM.test(l)))) return true; // Green Goblin (mayhem)
  if (oracleLines(inst, defOf).some(l => NEAR.HELBRUTE.test(l)) && s.zones.graveyard.some(iid => iid !== inst.iid && G.isCreature(s.cards[iid]))) return true; // Helbrute (spellCast exiles the other card)
  if (!G.isLand(inst) && hasCycling(inst, defOf) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.SARCOPHAGUS.test(l)))) return true; // Abandoned Sarcophagus
  if (inst.surveiledTurn === s.turn && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.DUSKMANTLE.test(l)))) return true;
  if (!s.offTurn && s.gannonTurn !== s.turn && (isA(inst, 'artifact') || isA(inst, 'human')) && !G.isLand(inst) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.GANNON.test(l)) && cmcOfInst(inst, defOf) <= ((c.counters || {}).quest || 0))) return true; // Arcade Gannon (once a turn: spellCast) // Eye of Duskmantle (costChoices: for life)
  if (s.willTurn === s.turn) return true; // Magus of the Will
  if (isHistoric(inst) && PERM_TYPES.some(k => isA(inst, k)) && s.eighthTurn !== s.turn && !s.offTurn && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.EIGHTH_DOCTOR.test(l)))) return true; // The Eighth Doctor (once a turn: spellCast)
  if (oracleLines(inst, defOf).some(l => /^disturb (?:\{[^}]+\})+$/i.test(l))) return true; // disturb (cast for its mana cost, front face)
  if (!s.offTurn && /\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.RETURN_PAST.test(l)))) return true; // Return the Past
  if (oracleLines(inst, defOf).some(l => NEAR.ME_GRAVE.test(l)) && s.zones.hand.length >= 2) return true; // Me, the Immortal
  if (!s.offTurn && s.edgarTurn !== s.turn && isA(inst, 'artifact') && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.EDGAR.test(l)))) return true; // Edgar, Master Machinist
  if (!s.offTurn && s.kessTurn !== s.turn && /\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.KESS.test(l)))) return true; // Kess, Dissident Mage
  const mr = oracleLines(inst, defOf).map(l => NEAR.MARANG.exec(l)).find(Boolean); // Marang River Prowler
  if (mr && permanents(s).some(c => [mr[1], mr[2]].some(k => colorsOfInst(c, defOf).includes({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[k.toLowerCase()])))) return true;
  if (!G.isLand(inst) && inst.milledTurn === s.turn && s.raulTurn !== s.turn && !s.offTurn && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.RAUL.test(l)))) return true; // Raul
  const ind = oracleLines(inst, defOf).map(l => NEAR.INDOMITABLE.exec(l)).find(Boolean); // The Indomitable
  if (ind && permanents(s).filter(c => c.tapped && (isA(c, ind[2]) || isA(c, ind[3]))).length >= toNumber(ind[1])) return true;
  if (graveKinds(s, inst, defOf).length) return true; // Haakon, Gisa and Geralf, Liliana
  if (kotisOk(s, inst, defOf)) return true; // Kotis
  if (!G.isLand(inst) && paragonFits(s, inst, defOf)) return true; // Serra Paragon
  if (!G.isLand(inst) && muldrothaTypes(s, inst, defOf).length) return true; // Muldrotha
  const gd = graveDiscards(inst, defOf);
  if (gd) return s.zones.hand.some(iid => gd === 'card' || G.isLand(s.cards[iid])); // Dragon Man: by discarding a card too; retrace: a land card
  if (broodOk(s, inst, defOf)) return true; // Exploration Broodship
  if (oracleLines(inst, defOf).some(l => GRAVE_CAST3.test(l))) return true; // Squee
  if (oracleLines(inst, defOf).some(l => B29.OATHSWORN.test(l) || B29.SPROUTBACK.test(l))) return s.gainTurn === s.turn; // Oathsworn Vampire; Sproutback Trudge (any time then)
  const z = oracleLines(inst, defOf).map(l => GRAVE_CAST2.exec(l)).find(Boolean);
  if (z) return permanents(s).some(c => isA(c, z[1]));
  const m = oracleLines(inst, defOf).map(l => GRAVE_CAST.exec(l)).find(Boolean);
  return !!m && (s.deathsThisTurn || []).some(n => n.toLowerCase() !== m[1].toLowerCase());
}

const yourPermanents = game => game.zones.battlefield.map(iid => game.cards[iid]).filter(c => c && !c.faceDown && !c.phasedOut);
// A rules line without reminder text or an ability word ("Raid — When …", "Landfall — Whenever …"),
// which only names the ability. Saga chapters ("I, II — …") keep theirs.
// April O'Neil: "Whenever a Mutant, Ninja, or Turtle you control enters, …" reads as "a Mutant or Ninja or Turtle" (no commas before the effect).
const plainLine0 = l => equitLines(l).replace(/^\{2\}\{G\}\{G\}, \{T\}: Add six \{G\}\. Spend this mana only to cast creature spells or activate abilities of creatures\.$/i, '{2}{G}{G}, {T}: Garenbrig adds six green mana.') // Castle Garenbrig (any spell here)
  .replace(/^(\{T\}, Pay \w+ life: Add \{C\}\.) If that mana is spent on a creature spell, it gains haste\.$/i, '$1') // Hall of the Bandit Lord (no haste)
  .replace(/^(\{T\}, Remove a mining counter from this land: Add one mana of any color\.) If there are no mining counters on this land, sacrifice it\.$/i, '$1') // Gemstone Mine (refreshGrants sacrifices it)
  .replace(/^(\{5\}\{B\}\{R\}, \{T\}), Sacrifice Mount Doom and a legendary artifact: Choose up to two creatures, then destroy the rest\. Activate only as a sorcery\.$/i, '$1, Sacrifice this land: Mount Doom erupts. Activate only as a sorcery.')
  .replace(/^cumulative upkeep\s*[—-]\s*pay (\w+) life\.?$/i, 'At the beginning of your upkeep, pay cumulative upkeep of $1 life or sacrifice this permanent.') // Glacial Chasm
  .replace(/^\{5\}, exile this vehicle and four other artifact creatures and\/or vehicles you control: create mechtitan, .+$/i, '{5}: Form Mechtitan.') // Mechtitan Core (the cost is paid in the effect)
  .replace(/^I, III — Choose target creature\. Its owner shuffles it into their library, then investigates\.(?: \(.+\))?$/, 'I, III — blink shuffles their best creature away.').replace(/^At the beginning of your upkeep, look at the top two cards of your library, then put one of them into your graveyard\.$/, 'At the beginning of your upkeep, oglor sifts.').replace(/^When Signature Spells enters the battlefield, seek two instant and\/or sorcery cards with mana value 3, then exile them\.$/, 'When Signature Spells enters the battlefield, seek two instant or sorcery cards.').replace(/^Exhaust — \{2\}\{G\}: Seek a card named Audacious Knuckleblade and put it onto the battlefield tapped\.$/, 'This ability is never activated.').replace(/ Activate only if there are more cards in your graveyard than your library and only as a sorcery\.$/, ' Activate only as a sorcery.').replace(/^Wilson, Subtle Bear can't be blocked\.$/, "This creature can't be blocked.").replace(/^\{1\}\{G\}\{U\}, Exile Wilson from your graveyard: .+$/, 'This ability is never activated.').replace(/^\{U\}, Exile Holographic Double from your hand: .+$/, 'This ability is never activated.').replace(/^Choose target spell\. Counter that spell unless its controller pays \{2\}\.(.*)$/, 'Counter target spell unless its controller pays {2}.$1').replace(/^Counter target spell\. Seek a card with the same mana value as that spell\.$/, 'Counter target spell.').replace(/^Counter target spell\. Each card in its controller's graveyard, hand, and library with the same name as that spell perpetually gains .+$/, 'Counter target spell.').replace(/^(Imoen, \w+ Trickster) can't be blocked\.$/, "This creature can't be blocked.").replace(/^[^:]+: Target creature you control becomes a copy of a creature card exiled with Reflection Net\..*$/, 'This ability is never activated.').replace(/^Counter target spell\. Cards in your hand that share a card type with that spell perpetually gain .+$/, 'Counter target spell.').replace(/^X can't be 0\. Counter target spell\. Conjure .+$/, 'Counter target spell.').replace(/^Discard your hand to search your library for 1996 World Champion.+$/, 'This ability is never activated.').replace(/^(?:Calim's Breath — )?\{1\}\{U\}, Discard Calim[^:]*: .+$/, 'This ability is never activated.').replace(/^X can't be 0\.$/, '').replace(/^Counter target spell\. Conjure .+$/, 'Counter target spell.').replace(/^Whenever Captain Kirk enters or attacks, search your library and\/or graveyard for a basic land card or a card named Starship Enterprise, .+$/, 'Whenever Captain Kirk enters or attacks, kirk finds a land.').replace(/^\{W\}, Pay 1 life: Prevent the next 2 damage that would be dealt to target creature this turn\.$|^\{U\}: Prevent the next 1 damage that would be dealt to target Cleric or Wizard creature this turn\.$|^\{B\}, Put a -1\/-1 counter on a creature you control: Prevent the next 2 damage .+$/, 'This ability is never activated.').replace(/^Beam me up \{[^}]+\}(?:\{[^}]+\})*$/, '').replace(/^Federation — When Hoshi Sato enters, look at the top X cards of your library, .+$/, 'When Hoshi Sato enters, hoshi digs.').replace(/ and can't be beamed up\.$/, '.').replace(/^Counter target spell with mana value 2 or less\. If this spell was kicked, instead counter target spell\.$/, 'Counter target spell with mana value 2 or less.').replace(/^Counter target spell and Suffocating Blast deals 3 damage to target creature\.$/, 'Counter target spell. Suffocating Blast deals 3 damage to target creature.').replace(/^Counter all other spells\. Draw a card for each spell countered this way\.$/, 'Counter target spell. Draw a card.').replace(/^\{T\}, Tap X untapped artifacts you control: Copy target instant or sorcery spell .+$/, 'This ability is never activated.').replace(/^\{T\}: Prevent the next 1 damage that would be dealt to any target this turn\.$/, 'This ability is never activated.').replace(/^\{T\}: Counter target activated ability from an artifact source .+$/, 'This ability is never activated.').replace(/^\{1\}\{G\}\{U\}, Return this Aura to its owner's hand: Put two \+1\/\+1 counters on enchanted creature\.$/, 'This ability is never activated.').replace(/^\{1\}\{U\/R\}\{U\/R\}: Copy target instant or sorcery spell that targets you\..*$/, 'This ability is never activated.').replace(/^\{1\}\{U\}: Target creature an opponent controls attacks this turn if able\.$/, 'This ability is never activated.').replace(/^\{X\}: Put a sleight counter on this Aura and choose a color\..*$/, 'This ability is never activated.').replace(/^\{U\/R\}: Target creature can't block this creature this turn\.$/, 'This ability is never activated.').replace(/^\{W\}\{B\}, \{T\}: Prevent all combat damage that would be dealt by target creature this turn\.$/, 'This ability is never activated.').replace(/^(When(?:ever)? this creature enters(?: or attacks)?), you may draw a card\. If you do, discard a card\.$/, '$1, draw a card, then discard a card.').replace(/ Any player may activate this ability but only as a sorcery\.$/, ' Activate only as a sorcery.').replace(/^\{T\}: Counter target spell unless its controller pays \{1\} and 1 life\.$/, 'This ability is never activated.').replace(/^\{X\}, \{T\}: Choose a card name\. Target opponent reveals X cards at random .+$/, 'This ability is never activated.').replace(/^\{2\}\{W\/U\}\{W\/U\}: Return this card from your graveyard to the battlefield attached to target creature you control with power 1 or less\..*$/, 'This ability is never activated.').replace(/^Whenever you cast a spell, if its mana value is equal to 1 plus the number of soul counters on this enchantment, .+$/, 'Whenever you cast a spell, obscura ascendancy may gain a soul.').replace(/^\{2\}, Exile this card from your hand: Target land gains .+$/, 'This ability is never activated.').replace(/^Pay 1 life: Until your next upkeep, target permanent can't phase out\.$/, 'This ability is never activated.').replace(/^Remove a dream counter from Rasputin: Prevent the next 1 damage that would be dealt to Rasputin this turn\.$/, 'This ability is never activated.').replace(/^\{T\}: Choose a creature card name\. Reveal the top four cards of your library .+$/, 'This ability is never activated.').replace(/^Sacrifice this creature: You may change the targets of target instant or sorcery spell\.$/, 'This ability is never activated.').replace(/^Sol'Kanar deals 3 damage to up to one other target creature or planeswalker\.$/, 'Sol\u2019Kanar burns their best creature.').replace(/^\{1\}, Sacrifice another creature: The Ever-Changing 'Dane becomes a copy .+$/, 'This ability is never activated.').replace(/^\{X\}\{R\}, \{T\}: Copy target instant or sorcery spell you control with mana value X\..*$/, 'This ability is never activated.').replace(/^\{T\}: Untap target attacking creature\. Prevent all combat damage that would be dealt to and dealt by that creature this turn\.$/, 'This ability is never activated.').replace(/^\{1\}\{U\}: Attach target Aura attached to a permanent to another permanent with the same controller\.$/, 'This ability is never activated.').replace(/^Discard two cards: This Aura's controller sacrifices it, then draws two cards\. Only your opponents may activate this ability\.$/, 'This ability is never activated.').replace(/^When you control no Islands, sacrifice Skeleton Ship\.$/, 'When you control no Islands, sacrifice this creature.').replace(/^Counter up to two target spells\.$/, 'Counter target spell.').replace(/^Whenever this creature deals combat damage to a player, that player reveals their hand\. You choose a card from it\. That player exiles that card\.$/, 'Whenever this creature deals combat damage to a player, that player exiles a card you choose from their hand.').replace(/^Whenever a creature enters this turn, you may draw a card\.$/, 'Draw a card whenever a creature enters this turn.').replace(/^Forecast — Tap two untapped white and\/or blue creatures you control, .+$/, 'This ability is never activated.').replace(/^Tap three untapped Advisors, Artificers, and\/or Monks you control: Draw a card\.$/, 'This ability is never activated.').replace(/^\{1\}\{U\}: Put Borborygmos and Fblthp into its owner's library third from the top\.$/, 'This ability is never activated.').replace(/^\{G\}\{W\}\{U\}, \{T\}: Prevent all combat damage that would be dealt this turn\. Activate only before the combat damage step\.$/, '{G}{W}{U}, {T}: Prevent all combat damage that would be dealt this turn.').replace(/^\{2\}\{[UR]\}: Copy target (?:instant|sorcery) spell you control with mana value 2 or less\. .+$/, 'This ability is never activated.').replace(/^\{2\}\{G\}\{G\}\{W\}\{W\}\{U\}\{U\}, Exile this card from your graveyard: .+$/, 'This ability is never activated.').replace(/^When enchanted land is put into a graveyard, you may return Genju of the Realm from your graveyard to your hand\.$/, 'When enchanted Island is put into a graveyard, you may return this card from your graveyard to your hand.').replace(/^Exhaust — \{2\}\{U\}\{B\}, \{T\}, Exile X artifact cards from your graveyard: .+$/, 'This ability is never activated.').replace(/^Forecast — \{2\}\{W\}\{U\}, Reveal this creature from your hand: .+$/, 'This ability is never activated.').replace(/^Pay 2 life: Copy target activated or triggered ability you control from an artifact source\..*$/, 'This ability is never activated.').replace(/^Discard a card: Until end of turn, Chromium becomes .+$/, 'This ability is never activated.').replace(/^\{W\}\{B\}: Destroy target creature blocking or blocked by Cromat\.$/, 'This ability is never activated.').replace(/^\{G\}\{U\}: Put Cromat on top of its owner's library\.$/, 'This ability is never activated.').replace(/ Activate only if you've scried or surveilled this turn\.$/, '').replace(/^Whenever Karona attacks, creatures of the creature type of your choice get \+3\/\+3 until end of turn\.$/, 'Whenever Karona attacks, your main creature type grows by three.').replace(/ Activate only if this artifact or another artifact entered the battlefield under your control this turn\.$/, ' Activate only if an artifact entered the battlefield under your control this turn.').replace(/^\{T\}: Create a 1\/1 colorless Thopter artifact creature token with flying\. Activate only if you've sacrificed an artifact this turn\.$/, 'This ability is never activated.').replace(/^Warp-Strike — \{3\}: Exile .+$/, 'This ability is never activated.').replace(/^Merieke Ri Berit /, 'This creature ').replace(/^Dark One's Own Luck — /, '').replace(/^\{0\}: Flip a coin\. If you win the flip, .+ phases out\. If you lose the flip, sacrifice [^.]+\.(?: \(.+\))?$/, 'This ability is never activated.').replace(/^\{2\}, \{T\}: When you next cast an instant or sorcery spell that targets only a single opponent or a single permanent an opponent controls this turn, for each other opponent, .+$/, 'This ability is never activated.').replace(/^\{T\}: When you next activate an ability that isn't a mana ability this turn by spending four or more mana to activate it, copy that ability\. You may choose new targets for the copy\.$/, 'This ability is never activated.').replace(/^Rulebreaker — /, '').replace(/ This ability costs \{3\} less to activate if you had 200 or more cards in your starting deck\.$/, '').replace(/^Disappear — /, '').replace(/^Opus — /, '').replace(/^Time Compression — When this creature transforms into Ultimecia, Omnipotent, take an extra turn after this one\.$/, "Ultimecia's extra turn comes as it transforms.").replace(/^\{T\}, Exile cards from your graveyard equal to the number of opponents you have: .+$/, 'This ability is never activated.').replace(/^Companion — /, '').replace(/^Exile three cards from your graveyard: This creature gains flying until end of turn\.$/, '{0}: This creature exiles three graveyard cards to fly.').replace(/^Exile a card from your graveyard: Add \{C\}\. Spend this mana only to cast a spell that's one or more colors without \{X\} in its mana cost\.$/, 'This ability is never activated.').replace(/^\{2\}\{U\}\{B\}, Return an unblocked attacking Rogue you control to its owner's hand: .+$/, 'This ability is never activated.').replace(/^\{T\}, Remove a counter from an artifact, creature, land, or planeswalker you control: Draw a card\.$/, '{T}: Remove a counter from one of your permanents to draw a card.').replace(/^Whenever Aang and Katara enter or attack, /, 'Whenever this creature enters or attacks, ').replace(/^Throw \.\.\. — \{3\}, Unattach an Equipment from .+$/, 'This ability is never activated.').replace(/^\{2\}, Exile a nonland card from your hand: Put four time counters on the exiled card\. If it doesn't have suspend, it gains suspend\.$/, '{2}: Jhoira suspends a card from your hand.').replace(/^\{T\}: Add two mana in any combination of colors\. Spend this mana only to cast Lesson spells\.$/, '{T}: Add one mana of any color.').replace(/^Flying, firebending 2$/, 'Flying').replace(/^Prevent all damage that would be dealt to Black Panther\.$/, 'Prevent all damage that would be dealt to this creature.').replace(/^Companion — /, '').replace(/^\{T\}: Draw a card\. Activate only if you have seven or more cards in your hand\.$/, '{T}: If you have seven or more cards in hand, draw a card.').replace(/^Whenever Zur attacks, /, 'Whenever this creature attacks, ').replace(/^Whenever Aang and La attack, /, 'Whenever this creature attacks, ').replace(/^\{U\}, Exile the top card of your library: .+$/, 'This ability is never activated.').replace(/^\{U\}: Regenerate this creature\. Activate only if this creature blocked or was blocked by a blue creature this turn\.$/, '{U}: Regenerate this creature.').replace(/^Cumulative upkeep \{U\} or \{B\}$/, 'Cumulative upkeep {U}').replace(/^\{G\}, \{T\}: Add one mana of any color\.$/, '{T}: Add one mana of any color.').replace(/^Zhou Yu can't attack /, "This creature can't attack ").replace(/^Pay enchanted creature's mana cost: Remove a net counter from this Aura\. Only the controller of the enchanted creature may activate this ability\.$/, 'This ability is never activated.').replace(/^\{T\}, Untap a tapped land an opponent controls: Add one mana of any type that land could produce\.$/, '{T}: Add one mana of any color.').replace(/^\{2\}\{U\}, \{T\}, Sacrifice a white creature, a blue creature, and a black creature: .+$/, 'This ability is never activated.').replace(/^Grandeur — Discard another card named .+$/, 'Grandeur is never used.').replace(/^This creature can't block or be blocked by creatures with power (\d+) or greater\.$/, "This creature can't be blocked by creatures with power $1 or greater.").replace(/Remove a ki counter from Jaraku:/, 'Remove a ki counter from this creature:').replace(/^Pay 2 life or \{2\}: Counter target red or green spell\. Any player may activate this ability\.$/, '{2}: Counter target red or green spell.').replace(/^\{2\}, Reveal X blue cards from your hand, Sacrifice this creature: Counter target spell unless its controller pays \{X\}\.$/, '{2}, Sacrifice this creature: Counter target spell unless its controller pays {X}.').replace(/^\{1\}, Remove two \+1\/\+1 counters from among creatures you control: Draw a card\.$/, '{1}, Remove two +1/+1 counters from this creature: Draw a card.').replace(/^\{4\}, Return two lands you control to their owner's hand: Discard all the cards in your hand, then draw that many cards\.$/, "{4}, Return two lands you control to their owner's hand: Redraw your hand.").replace(/^\{U\}\{U\}, Return two Islands you control to their owner's hand: Return target creature to its owner's hand\.$/, '{4}{U}{U}: Return target creature to its owner\'s hand.').replace(/^Exile a creature card from your graveyard and pay its mana cost: Create a token that's a copy of that card\. Activate only as a sorcery\.$/, '{0}: Back from the brink. Activate only as a sorcery.').replace(/^When Donnie & April enter, choose one or both\. Each mode must target a different player\.$/, 'When this creature enters, choose one or both —').replace(/^Discard two nonland cards with the same name: Draw four cards\.$/, 'Discard two cards: Draw four cards.').replace(/^When equipped creature deals combat damage to a player, sacrifice this Equipment\. If you do, draw three cards\.$/, 'Whenever equipped creature deals combat damage to a player, mystery key pays out.').replace(/^You may have this creature enter as a copy of a creature you control, except it has "\{2\}\{U\}\{U\}: Return this creature to its owner's hand\."$/, 'You may have this creature enter as a copy of a creature you control.').replace(/^1—9 \| Tap that creature\.$/, '1—9 | Tap the chosen creature.').replace(/^10—20 \| Tap that creature\. It doesn't untap during its controller's next untap step\.$/, '10—20 | Freeze the chosen creature.').replace(/^(?:Threshold — )?\{1\}\{U\}: Put a \+1\/\+1 counter on this creature and draw a card\. Activate only if there are seven or more cards in your graveyard and only once\.$/, '{1}{U}: Put a +1/+1 counter on this creature and draw a card. Activate only if there are seven or more cards in your graveyard. Activate only once.').replace(/^Whenever a permanent is turned face up, you may draw a card\.$/, 'Whenever a permanent you control is turned face up, you may draw a card.').replace(/^Whenever you draw your first card during each of your draw steps, draw a card\. Then if you have nine or more cards in hand, you may play the exiled card without paying its mana cost\.$/, 'At the beginning of your draw step, draw a card. Then if you have nine or more cards in hand, you may play the exiled card without paying its mana cost.').replace(/^Enchanted land has "\{T\}, Discard a card: Gain control of target creature until end of turn\."$/, 'Enchanted land has "{T}: Gain control of target creature until end of turn."').replace(/^1—9 \| Return it to its owner's hand\.$/, "1—9 | Return the chosen creature to its owner's hand.").replace(/^10—19 \| Its owner puts it on their choice of the top or bottom of their library\.$/, "10—19 | Put the chosen creature on top of its owner's library.").replace(/^20 \| Gain control of it until the end of your next turn\.$/, '20 | Gain control of the chosen creature.').replace(/^This spell costs \{1\} less to cast for each card you own in exile and in your graveyard that's an instant card, a sorcery card, or a card that has an Adventure\.$/, 'This spell costs {1} less to cast for each instant and sorcery card in your graveyard.').replace(/^This creature gets \+2\/\+0 as long as you control a commander that's a creature or planeswalker\.$/, 'This creature gets +2/+0 as long as you control a commander.').replace(/^1—9 \| You may put that card on top of your library\.$/, '1—9 | Put the chosen card on top of your library.').replace(/^10—20 \| Return that card to your hand\.$/, '10—20 | Return the chosen card to your hand.').replace(/^\{T\}: Add an amount of \{C\} equal to Vhal's toughness\. This mana can't be spent to cast spells from your hand\.$/, '{T}: Add {C}.').replace(/^\{3\}\{U\}\{U\}: Turn this creature face down\.$/, 'Mischievous Quanar never turns itself face down.').replace(/^\{T\}, Exile this artifact: Add \{U\}\. When you next cast an instant or sorcery spell this turn, copy that spell\. You may choose new targets for the copy\.$/, '{T}, Sacrifice this artifact: Add {U}.').replace(/^\{T\}, Remove one or more \+1\/\+1 counters from this creature: Gain control of target creature with power less than or equal to the number of \+1\/\+1 counters removed this way\.$/, '{T}: Steal a creature with power up to its +1/+1 counters.').replace(/^\{1\}\{U\}\{U\}, Discard three cards with different names: Draw five cards\.$/, '{1}{U}{U}, Discard three cards: Draw five cards.').replace(/^Exile the top card of your library: Prevent the next 1 damage that would be dealt to you this turn\.$/, "Thought Lash's damage prevention is never used.").replace(/^Remove one or more \+1\/\+1 counters from among artifacts you control: Target player adds that much \{C\}\. This mana can't be spent to cast nonartifact spells\. Convert (.+?)\.$/, 'Remove a +1/+1 counter from this creature: this adds {C} to convert.').replace(/^Whenever Tui and La become tapped, /, 'Whenever Tui and La becomes tapped, ').replace(/^Whenever Tui and La become untapped, put a \+1\/\+1 counter on them\.$/, 'Whenever this creature becomes untapped, put a +1/+1 counter on it.').replace(/\([^)]*\)/g, '').replace(/ and whenever you fully unlock a Room(?=,)/i, '').replace(/^Ultimate Magic: \w+ deals /, 'This spell deals ').trim().replace(/^(?!(?:[IVX]+(?:, [IVX]+)*|Max speed|Boast) —)(?![^—]*villainous choice —)[A-Z][A-Za-z0-9'’.?! -]{1,40}? — (?=[A-Z{+−-])/, '')
  .replace(/^(whenever an? )(\w+), (\w+),? or (\w+)( you control)? (enters|attacks|dies)\b/i, '$1$2 or $3 or $4$5 $6')
  .replace(/^whenever you attack with one or more (\w+(?: creatures)?), (?!.*\bthis card from your graveyard\b)/i, 'Whenever one or more $1 you control attack, ') // Celeborn the Wise (not Persistent Marshstalker's GRAVE_ATTACK), Amazing Alliance
  // Aether Sting: "Whenever an opponent casts a creature spell, this enchantment deals 1 damage to that player." (the one opponent)
  .replace(/^(whenever an opponent casts an? [a-z ]+? spell), (this \w+) deals (\w+) damage to that player\.?$/i, '$1, $2 deals $3 damage to each opponent.')
  .replace(/^whenever (\w+) or more creatures you control attack a player, /i, 'Whenever you attack with $1 or more creatures, ') // Landroval (one opponent)
  // Combat Celebrant: exert as it attacks (read as an attack trigger, see EFFECTS)
  .replace(/^if this creature hasn't been exerted this turn, you may exert it as it attacks\. when you do, untap all other creatures you control and after this phase, there is an additional combat phase\.?$/i,
    'Whenever this creature attacks, you may exert this creature to untap all other creatures you control for an additional combat phase.')
  .replace(/^whenever you attack a player, /i, 'Whenever you attack, ')
  .replace(/^whenever this creature or equipped creature (attacks|deals combat damage to a player), /i, 'Whenever this creature $1, ') // Razorfield Ripper (equipped: attachBonus)
  .replace(/^champion an? (\w+)$/i, 'When this creature enters, champion a $1.') // Wren's Run Packmaster (see EFFECTS)
  // Company Commander: an ability word ending in "!" ("Bring it Down! — Whenever this creature attacks, …") only names it
  .replace(/^[A-Z][A-Za-z'’ -]{1,40}?! — (?=[A-Z{])/, '')
  // Stalking Leonin: "Reveal the player you chose: Exile target creature that's attacking you if it's controlled by the chosen player. Activate only once."
  // (one opponent: always the chosen one; free, once)
  .replace(/^reveal the player you chose: exile target creature that's attacking you if it's controlled by the chosen player\. activate only once\.?$/i, '{0}: Exile the opponent\'s best attacking creature. Activate only once.')
  // Scavenge {2}{G} (Dodgy Jalopy): from the graveyard, +1/+1 counters equal to its power on a creature, as a sorcery
  .replace(/^scavenge ((?:\{[^}]+\})+)$/i, "$1, Exile this card from your graveyard: Put +1/+1 counters equal to this card's power on target creature. Activate only as a sorcery.")
  // Paradise Plume: "Whenever a player casts a spell of the chosen color, you may gain 1 life." (any spell here)
  .replace(/^whenever a player casts a spell of the chosen colou?r, /i, 'Whenever a player casts a spell, ')
  // Malleable Impostor: "… a copy of a creature an opponent controls, except it's a Faerie Shapeshifter in addition to its other types and it has flying."
  .replace(/^you may have this creature enter as a copy of a creature an opponent controls, except it's an? (\w+)(?: \w+)? in addition to its other types and it has (\w+)\.?$/i,
    "You may have this creature enter as a copy of any creature on the battlefield, except it's a $1 in addition to its other types and has $2.")
  // Callidus Assassin: '… enter tapped as a copy of any creature on the battlefield, except it has "When this creature enters, destroy up to one other target
  // creature with the same name as this creature."' (enterTrigger destroys the other one)
  .replace(/^you may have this creature enter tapped as a copy of any creature on the battlefield, except it has "when this creature enters, destroy up to one other target creature with the same name as this creature\."\.?"?$/i,
    'You may have this creature enter as a copy of any creature on the battlefield.')
  // Level up {1}{G} (Kazandu Tuskcaller): a level counter, as a sorcery (byLevel reads the rows)
  .replace(/^level up ((?:\{[^}]+\})+)$/i, '$1: Put a level counter on this creature. Activate only as a sorcery.')
  // Gahiji: "Whenever a creature attacks one of your opponents or a planeswalker an opponent controls, that creature gets +2/+0 until end of turn." (yours)
  .replace(/^whenever a creature attacks one of your opponents or a planeswalker an opponent controls, that creature gets ([+-]\d+\/[+-]\d+) until end of turn\.?$/i, 'Whenever a creature you control attacks, it gets $1 until end of turn.')
  // Mystic Remora: "Cumulative upkeep {1}" (an age counter each upkeep, then pay for each or sacrifice it: see EFFECTS)
  .replace(/^cumulative upkeep (\{[^}]+\}) or \{[^}]+\}$/i, 'At the beginning of your upkeep, pay cumulative upkeep $1 or sacrifice this permanent.') // Krovikan Whispers (the first)
  .replace(/^cumulative upkeep ((?:\{[^}]+\})+)$/i, 'At the beginning of your upkeep, pay cumulative upkeep $1 or sacrifice this permanent.')
  // Emissary of Grudges: redirecting the chosen opponent's spell isn't modeled (its "Reveal the player you chose" ability is left out)
  .replace(/^reveal the player you chose: choose new targets for target spell or ability if it's controlled by the chosen player and if it targets you or a permanent you control\. activate only once\.?$/i, '')
  .replace(/^reinforce (\w+)\s*[—-]\s*((?:\{[^}]+\})+)$/i, '$2, Discard this card: Put $1 +1/+1 counters on target creature.') // Hunting Triad (handAbilities)
  .replace(/^whenever another nontoken (\w+) is put into your graveyard from the battlefield, /i, 'Whenever another nontoken $1 you control dies, ') // Prowess of the Fair
  // Machine God's Effigy: '… except it's an artifact and it has "{T}: Add {U}."' (CLONE; the copy keeps no mana ability here)
  .replace(/^(you may have this artifact enter as a copy of any creature on the battlefield), except it's an artifact and it has "\{t\}: add \{[wubrgc]\}\."\.?"?$/i, "$1, except it's an artifact in addition to its other types.")
  .replace(/^whenever (?!you\b)(.+?) and at least one other creature attack, /i, 'Whenever you attack with two or more creatures, ')
  .replace(/^your maximum hand size is (?:twenty|\d\d)\.?$/i, 'You have no maximum hand size.')
  .replace(/^whenever (?!a |an |one )(.+?) becomes tapped, /i, 'Whenever $1 attacks, ')
  .replace(/^each (artifact creature|creature) you control has (.+)$/i, '$1s you control have $2')
  // Wolfies. Howlpack Resurgence, Arlinn: "Each creature you control that's a Wolf or a Werewolf gets +1/+1 and has trample." / "… enters with …"
  .replace(/^each creature you control that's an? (\w+) or an? (\w+) gets ([+-]\d+\/[+-]\d+) and has (.+)$/i, '$1s and $2s you control get $3 and have $4')
  .replace(/^each creature you control that's an? (\w+) or an? (\w+) enters with /i, 'Each $1 or $2 you control enters with ')
  // The Chief Warg, Wargling (ferocious): "Whenever you attack while you control a creature with power 4 or greater, …"
  .replace(/^whenever you attack while (you control .+?), /i, 'Whenever you attack, if $1, ')
  // Glorybringer: "You may exert this creature as it attacks. When you do, it deals 4 damage to target non-Dragon creature an opponent controls."
  .replace(/^you may exert this creature as it attacks\. when you do, it (deals .+)$/i, 'Whenever this creature attacks, you may exert this creature to $1')
  // Mobilize N (Zurgo), mentor (Legion Warboss), fabricate N (Angel of Invention): read as the triggers they are (see EFFECTS).
  .replace(/^mobilize (\d+)$/i, 'Whenever this creature attacks, mobilize $1.')
  .replace(/^mentor$/i, 'Whenever this creature attacks, mentor.')
  .replace(/^fabricate (\d+)$/i, 'When this creature enters, fabricate $1.')
  // Mindblade Render: "Whenever your opponents are dealt combat damage, if any of that damage was dealt by a Warrior, …"
  .replace(/^whenever your opponents are dealt combat damage, if any of that damage was dealt by an? (\w+), /i, 'Whenever one or more $1s you control deal combat damage to a player, ')
  // Hordewing Skaab (one opponent): "… deal combat damage to one or more of your opponents, you may draw cards equal to the number of opponents dealt damage
  // this way. If you do, discard that many cards."
  .replace(/^whenever one or more (\w+) you control deal combat damage to one or more of your opponents, you may draw cards equal to the number of opponents dealt damage this way\. if you do, discard that many cards\.?$/i,
    'Whenever one or more $1 you control deal combat damage to a player, draw a card, then discard a card.')
  // Gix: "Whenever a creature deals combat damage to one of your opponents, its controller may pay 1 life. If they do, they draw a card." (yours, with two players)
  .replace(/^whenever a creature deals combat damage to one of your opponents, its controller may pay (\w+) life\. if they do, they draw a card\.?$/i, 'Whenever a creature you control deals combat damage to a player, you may pay $1 life. If you do, draw a card.')
  // Curse of Opulence (on your opponent): "Whenever enchanted player is attacked, create a Gold token. Each opponent attacking that player does the same."
  // Curse of Disturbance: "create a 2/2 black Zombie creature token"; Curse of Bounty: "untap all nonland permanents you control. Each opponent
  // attacking that player untaps all nonland permanents they control."
  .replace(/^whenever enchanted player is attacked, (create an? [^.]+? token)\. each opponent attacking that player does the same\.?$/i, 'Whenever you attack enchanted player, $1.')
  .replace(/^whenever enchanted player is attacked, (untap all [^.]+? you control)\. each opponent attacking that player untaps all [^.]+? they control\.?$/i, 'Whenever you attack enchanted player, $1.')
  // Archivist of Gondor: "When your commander deals combat damage to a player, …" (as "Whenever …")
  .replace(/^When your commander deals combat damage to a player, /i, 'Whenever your commander deals combat damage to a player, ')
  // Jeskai Infiltrator: "When this creature deals combat damage to a player, …" (as "Whenever …": it's the same each time)
  .replace(/^When (this creature|[A-Z][^,]*?) deals (combat )?damage to a player, /, 'Whenever $1 deals $2damage to a player, ');
// plainLine only rewrites text (the same line always reads the same way), and cards' lines are read again and
// again during a game, so each line's result is kept (a game used to spend most of its time here).
const PLAIN_CACHE = new Map();
const plainLine = l => { const k = String(l); let v = PLAIN_CACHE.get(k); if (v === undefined) { v = plainLine0(k); if (PLAIN_CACHE.size >= 200000) PLAIN_CACHE.clear(); PLAIN_CACHE.set(k, v); } return v; };
// Abilities a pump gave it until end of turn (inst.pump.lines) count too, and ones other cards give
// it ('Commander creatures you own have "Whenever this creature attacks …"', inst.grantedLines).
const lostAll = inst => Object.values(inst.boosts || {}).some(b => b && b.loseAll) || !!(inst.becomes && inst.becomes.loseAll); // Kenrith's Transformation; Sudden Spoiling (becomes)
// (Exchange of Words: swapText, the other creature's text box)
const oracleLines = (inst, defOf) => (lostAll(inst) ? [] : chosenLines(byLevel((inst.swapText != null ? inst.swapText : oracleText(inst, defOf)).split('\n').filter(l => inst.solved || !/^Solved —/.test(l)).map(plainLine), inst), inst)).concat((inst.pump && inst.pump.lines) || [], inst.grantedLines || [], inst.keepLines || [],
  Object.values(inst.boosts || {}).flatMap(b => (b && b.lines) || []), (inst.becomes && inst.becomes.lines) || [], (inst.retype && inst.retype.lines) || []); // abilities its equipment gives (Thornbite Staff); Kellan's
// A Class (Barbarian Class): the lines after "{1}{R}: Level 2" count once it's that level
// (inst.level), and only the next level's line can be activated.
// Max speed (Howlsquad Heavy): "Max speed — {T}: Add {R} for each Goblin you control." counts once its controller's speed is 4 (inst.maxSpeed, refreshGrants).
const STATION_ROW = /^(\d+)\+\s*\|\s*(.+)$/;
// The charge counters a Spacecraft needs to be a creature: its last threshold (the one its power and toughness go with).
const stationAt = (inst, defOf) => { const raw = String(oracleText(inst, defOf) || ''); if (!/^station\b/im.test(raw)) return 0; return Math.max(0, ...raw.split('\n').map(l => STATION_ROW.exec(l.trim())).filter(Boolean).map(m => Number(m[1]))); };
function byLevel(lines, inst) {
  lines = lines.flatMap(l => { const sp = /^max speed\s*[—-]\s*(.+)$/i.exec(l); return sp ? (inst.maxSpeed ? [sp[1]] : []) : [l]; });
  // Level up (Kazandu Tuskcaller): a "LEVEL 2-5" row's lines count while it has that many level counters; the power/toughness rows are left out.
  if (lines.some(l => B29.LEVEL_ROW.test(l))) {
    const lv = (inst.counters || {}).level || 0;
    let on = true;
    lines = lines.filter(l => {
      const r = B29.LEVEL_ROW.exec(l);
      if (r) { on = lv >= Number(r[1]) && (!r[2] || lv <= Number(r[2])); return false; }
      return on && !B29.PT_ROW.test(l);
    });
  }
  // Station: "8+ | Flying" is the Spacecraft's once it has 8 or more charge counters.
  lines = lines.flatMap(l => { const st = STATION_ROW.exec(l); return st ? (((inst.counters || {}).charge || 0) >= Number(st[1]) ? [st[2]] : []) : [l]; });
  if (!/\bclass\b/i.test(front(inst.typeLine || ''))) return lines;
  const now = inst.level || 1;
  let level = 1;
  return lines.filter(l => {
    const m = /^[^:]+:\s*level (\d+)$/i.exec(l);
    if (!m) return now >= level;
    level = Number(m[1]);
    return level === now + 1;
  });
}
// Sieges (Windcrag Siege, Outpost Siege): "As this enchantment enters, choose Mardu or Jeskai." Only
// the chosen "• Mardu — …" line counts (inst.chosenMode), read without its name.
const SIEGE = /^as (?:this|.+?) enters, choose (\w+) or (\w+)\.?$/i;
function chosenLines(lines, inst) {
  if (!lines.some(l => SIEGE.test(l))) return lines;
  return lines.flatMap(l => {
    const m = /^•\s*(\w+)\s*[—-]\s*(.+)$/.exec(l);
    if (!m) return [l];
    return inst.chosenMode && inst.chosenMode.toLowerCase() === m[1].toLowerCase() ? [m[2]] : [];
  });
}
// The choices a Siege offers ("Khans — At the beginning of your upkeep, …"), or null.
function siegeModes(inst, defOf) {
  const lines = oracleText(inst, defOf).split('\n').map(plainLine);
  if (!lines.some(l => SIEGE.test(l))) return null;
  return lines.filter(l => /^•/.test(l)).map(l => l.replace(/^•\s*/, ''));
}
// Serra's Emissary: "As this creature enters, choose a card type." The choices, as effects.
const CARD_TYPE_CHOICES = ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'land', 'battle'];
const choosesCardType = (inst, defOf) => oracleLines(inst, defOf).some(l => /^as (?:this|.+?) enters, choose (?:a card type|artifact, creature, enchantment, instant, or sorcery)\.?$/i.test(l));
const cardTypeModes = () => CARD_TYPE_CHOICES.map(t => `The chosen card type is ${t}`);

// Runs one trigger and logs it. Parts it can't do are logged for you to do by hand.
function fire(game, inst, what, effect, ctx, times = 1) {
  const left = runEffect(game, effect, Object.assign({ self: inst }, ctx), times);
  G.log(game, `${inst.name}: ${what}${times > 1 ? ` (×${times})` : ''}.${left.length ? ` Do by hand: ${left.join('; ')}.` : ''}`);
}

// You were dealt damage: "Whenever you're dealt damage, put that many charge counters on …".
function dealtDamage(game, n, defOf) {
  if (!(n > 0)) return;
  // Darien, King of Kjeldor: that many Soldiers
  yourPermanents(game).forEach(w => { const d = oracleLines(w, defOf).map(l => NEAR.DARIEN.exec(l)).find(Boolean); if (d) runEffect(game, `create ${n} ${d[1].replace(/^1\/1 /, '1/1 ').replace(/ tokens?$/i, ' tokens')}`, { self: w, defOf }); });
  for (const inst of yourPermanents(game)) {
    for (const line of oracleLines(inst, defOf)) {
      const m = /^whenever you(?:'re| are) dealt damage, (?:you may )?put that many ([\w+/-]+) counters? on (.+?)\.?$/i.exec(line);
      if (!m || !isSelf(m[2], inst)) continue;
      G.counter(game, inst.iid, m[1].toLowerCase(), n, { effect: true });
      G.log(game, `${inst.name}: you were dealt ${n}, so it gets ${n} ${m[1]} counter${n === 1 ? '' : 's'}.`);
    }
  }
}

// Sagas: "I — …", "II, III — …". A lore counter as it enters and at the beginning of your first main
// phase, each one doing its chapter; it's sacrificed after the last one. Read ahead (The Elder Dragon
// War): you pick the chapter it starts on ("Start at chapter II", see EFFECTS); Opp starts at I.
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const CHAPTER = /^((?:[IVX]+)(?:, [IVX]+)*) [—-] (.+)$/;
function sagaChapters(inst, defOf) {
  if (!inst || !/\bsaga\b/i.test(front(inst.typeLine || ''))) return null;
  const out = {};
  for (const line of oracleLines(inst, defOf)) {
    const m = CHAPTER.exec(line);
    if (m) m[1].split(/,\s*/).forEach(r => { if (ROMAN.includes(r)) out[ROMAN.indexOf(r)] = m[2]; });
  }
  return Object.keys(out).length ? out : null;
}
const readAhead = (inst, defOf) => oracleLines(inst, defOf).some(l => /^read ahead\b/i.test(l));
// to: the chapter it goes to (read ahead), otherwise one more than now.
function loreUp(game, s, inst, defOf, ctx, to = null) {
  const ch = sagaChapters(inst, defOf);
  if (!ch || inst.zone !== 'battlefield') return;
  const next = to || ((inst.counters && inst.counters.lore) || 0) + 1;
  inst.counters = { ...inst.counters, lore: next };
  const last = Math.max(...Object.keys(ch).map(Number));
  if (ch[next]) fireOn(game, s, inst, `chapter ${ROMAN[next]}`, ch[next], ctx, defOf);
  // Narci, Fable Singer: "Whenever the final chapter ability of a Saga you control resolves, each opponent loses X life and you gain X life,
  // where X is that Saga's mana value."
  if (next === last && ch[next]) {
    const x = cmcOfInst(inst, defOf);
    permanents(s).filter(w => oracleLines(w, defOf).some(l => B29.NARCI.test(l)))
      .forEach(w => fireOn(game, s, w, `${inst.name}'s final chapter`, `each opponent loses ${x} life. you gain ${x} life`, ctx, defOf));
  }
  if (next >= last && inst.zone === 'battlefield') {
    G.move(s, inst.iid, 'graveyard');
    G.log(s, `${inst.name}: its last chapter is done, so it's sacrificed.`);
  }
}

// A trigger on table s: yours with ctx (fire), or Opp's (runFor, Opp picks its own targets).
// How many more times a triggered ability of inst (on table s) triggers. spell: the instant or sorcery whose casting caused it, if so.
// Roaming Throne: "If a triggered ability of another creature you control of the chosen type triggers, it triggers an additional time."
// Harmonic Prodigy: "If a triggered ability of a Shaman or another Wizard you control triggers, that ability triggers an additional time."
// Veyran: "If you casting or copying an instant or sorcery spell causes a triggered ability of a permanent you control to trigger, …"
const LEGEND_TWICE = /^if a triggered ability of a legendary creature you control triggers, that ability triggers an additional time\.?$/i;
function extraTriggers(s, inst, defOf, spell) {
  if (!inst || inst.zone !== 'battlefield' || !permanents(s).includes(inst)) return 0;
  const d = defOf || lastDefOf || (() => null);
  let n = 0;
  permanents(s).forEach(w => oracleLines(w, d).forEach(l => { const cl = NEAR.CLARA.exec(l); if (cl && isA(inst, cl[1])) n++; })); // Clara Oswald
  for (const w of permanents(s)) {
    for (const l of oracleLines(w, d)) {
      if (G.isCreature(inst) && w !== inst && w.chosenType && isA(inst, w.chosenType) && /^if a triggered ability of another creature you control of the chosen type triggers, it triggers an additional time\.?$/i.test(l)) n++;
      const hp = /^if a triggered ability of (?:an? (\w+) or )?another (\w+) you control triggers, that ability triggers an additional time\.?$/i.exec(l);
      if (hp && G.isCreature(inst) && ((hp[1] && isA(inst, singular(hp[1]))) || (w !== inst && isA(inst, singular(hp[2]))))) n++;
      // Chief of the Wilds: "If a triggered ability of another Wolf or battle you control triggers, that ability triggers an additional time."
      const cw = /^if a triggered ability of another (\w+) or battle you control triggers, that ability triggers an additional time\.?$/i.exec(l);
      if (cw && w !== inst && (isA(inst, singular(cw[1])) || isA(inst, 'battle'))) n++;
      // Annie Joins Up: "If a triggered ability of a legendary creature you control triggers, that ability triggers an additional time."
      if (G.isCreature(inst) && isA(inst, 'legendary') && LEGEND_TWICE.test(l)) n++;
      if (spell && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && /^if you casting or copying an instant or sorcery spell causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i.test(l)) n++;
      if (entering && /^if a permanent entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i.test(l)) n++; // Yarok
      // Panharmonicon: "If an artifact or creature entering causes a triggered ability of a permanent you control to trigger, …"
      if (entering && entering !== true && (G.isCreature(entering) || isA(entering, 'artifact')) && /^if an artifact or creature entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i.test(l)) n++;
    }
  }
  return n;
}
// Yarok, the Desecrated: set while a permanent's entering triggers fire (enterEffects, creatureEntered, landEntered).
// (the card entering, or true when it isn't known)
let entering = false;
const whileEntering = (fn, card) => { const was = entering; entering = card || true; try { return fn(); } finally { entering = was; } };
const fireOn = (game, s, inst, what, effect, ctx, defOf, times = 1) => {
  if (!/\(copied\)$/.test(what)) s.lastTrigger = { iid: inst && inst.iid, name: inst && inst.name, what, effect }; // Mister Fantastic copies it
  times += extraTriggers(s, inst, defOf, null);
  return isOpps(game, s) ? runFor(game, s, inst, effect, what, null, defOf, times) : fire(s, inst, what, effect, ctx, times);
};

// Landfall: "Whenever a land (you control) enters (the battlefield under your control), …".
// s: the table it entered on (yours unless given).
const landEntered = (...a) => whileEntering(() => landEnteredNow(...a), a[1]); // Yarok
function landEnteredNow(game, land, defOf, ctx, s = game) {
  if (!land.put) permanents(s).filter(w => w !== land && w.zone === 'battlefield' && oracleLines(w, defOf).some(l => NEAR.CITY_TRAITORS.test(l))).forEach(w => { G.move(s, w.iid, 'graveyard'); G.log(s, `${w.name}: another land was played, so it was sacrificed.`); }); // City of Traitors
  s.lastLandIn = land.iid; // "untap that land" (Fabled Passage, Tiller Engine)
  if (!s.offTurn) s.zones.graveyard.map(iid => s.cards[iid]).filter(c => oracleLines(c, defOf).some(l => NEAR.SKYCLAVE.test(l))).forEach(c => { c.graveOkTurn = s.turn; }); // Skyclave Shade
  if (land.put) permanents(s).forEach(w => { const ld = oracleLines(w, defOf).map(l => NEAR.LOST_DAMNED.exec(l)).find(Boolean); if (ld) runEffect(s, ld[1], { self: w, defOf }); }); // The Lost and the Damned
  // Deep Gnome Terramancer (the other side's): a land entering for this side without being played: a Plains (once a turn)
  const tg = game.bot && (s === game ? game.bot.s : game);
  if (tg && land.put) permanents(tg).filter(w => w.terraTurn !== tg.turn && oracleLines(w, defOf).some(l => NEAR.TERRAMANCER.test(l))).forEach(w => { w.terraTurn = tg.turn; runEffect(tg, 'search your library for a Plains card, put it onto the battlefield tapped, then shuffle', { self: w, defOf }); });
  // Burgeoning (the other side's): a land from its hand too
  const bo = game.bot && (s === game ? game.bot.s : game);
  if (bo && !land.put) permanents(bo).filter(w => oracleLines(w, defOf).some(l => NEAR.BURGEONING.test(l))).forEach(() => { const c = bo.zones.hand.map(iid => bo.cards[iid]).find(x => G.isLand(x)); if (c) { c.put = true; G.move(bo, c.iid, 'battlefield', { put: true }); } });
  // Archaeomancer's Map (on the other table): "Whenever a land an opponent controls enters, if that player controls more lands than you,
  // you may put a land card from your hand onto the battlefield."
  const o = s === game ? game.bot && game.bot.s : game;
  for (const w of o ? permanents(o) : []) {
    for (const line of oracleLines(w, defOf)) {
      const m = /^whenever a land an opponent controls enters, (?:if that player controls more lands than you, )?(?:you may )?(.+)$/i.exec(line);
      if (!m) continue;
      if (/if that player controls more lands than you/i.test(line) && !(permanents(s).filter(G.isLand).length > permanents(o).filter(G.isLand).length)) continue;
      fireOn(game, o, w, `${land.name} entered for the opponent`, m[1], o === game ? Object.assign({ other: s, defOf }, s === game ? {} : ctx || {}) : null, defOf);
    }
  }
  for (const inst of permanents(s)) {
    // Tiller Engine: "Whenever a land you control enters tapped, choose one — • Untap that land. • Tap
    // target nonland permanent an opponent controls." You pick (ctx.chooseModes); Opp untaps it.
    if (land.tapped && oracleLines(inst, defOf).some(l => /^whenever a land you control enters tapped, choose one\s*[—-]?$/i.test(l))) {
      const modes = oracleLines(inst, defOf).filter(l => /^•/.test(l)).map(l => l.replace(/^•\s*/, ''));
      if (ctx && ctx.chooseModes && !isOpps(game, s)) ctx.chooseModes(modes, 1, inst);
      else fireOn(game, s, inst, `${land.name} entered tapped`, modes[0], ctx, defOf);
    }
    for (const line of oracleLines(inst, defOf)) {
      const m = /^(?:landfall\s*[—-]\s*)?whenever a land(?: you control)? enters(?: the battlefield)?(?: under your control)?, (?:you may )?(.+)$/i.exec(line);
      const times = 1 + permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.GREENWARDEN.test(l))).length; // Ancient Greenwarden
      if (m) for (let i = 0; i < times; i++) fireOn(game, s, inst, `landfall (${land.name})`, landfallText(m[1], land), ctx, defOf);
      // Valakut, the Molten Pinnacle: "Whenever a Mountain you control enters, …" (a land type)
      const lt = /^whenever an? (plains|island|swamp|mountain|forest|desert|gate|cave|town) you control enters, (?:you may )?(.+)$/i.exec(line);
      if (lt && isA(land, lt[1])) fireOn(game, s, inst, `${land.name} entered`, lt[2], ctx, defOf);
    }
  }
}
// Guul Draz Overseer: "other creatures you control get +1/+0 until end of turn. If that land is a
// Swamp, those creatures get +2/+0 until end of turn instead." becomes the one that applies.
function landfallText(effect, land) {
  // Emeria Shepherd: "return target nonland permanent card from your graveyard to your hand. If that land is a Plains, you may return that nonland permanent card to the battlefield instead."
  const e = /^(return target (.+?) card from your graveyard) to your hand\. if that land is an? (\w+), you may return that .+? card to the battlefield instead\.?$/i.exec(String(effect).trim());
  if (e) return `${e[1]} to ${land && isA(land, e[3]) ? 'the battlefield' : 'your hand'}`;
  // Akoum Hellkite: "this creature deals 1 damage to any target. If that land is a Mountain, this creature deals 2 damage instead."
  const d = /^(.+? deals) (\w+) damage to (.+?)\. if that land is an? (\w+), (?:this creature|it|.+?) deals (\w+) damage instead\.?$/i.exec(String(effect).trim());
  if (d) return `${d[1]} ${land && isA(land, d[4]) ? d[5] : d[2]} damage to ${d[3]}`;
  const tz = /^tap target creature an opponent controls\. if that land is an? (\w+), that creature doesn't untap during its controller's next untap step\.?$/i.exec(String(effect).trim()); // Guardian of Tazeem
  if (tz) return land && isA(land, tz[1]) ? "freeze the opponent's best untapped creature" : 'tap target creature an opponent controls';
  const m =/^(.+?) get ([+-]\d+\/[+-]\d+) until end of turn\. if that land is an? (\w+), those creatures get ([+-]\d+\/[+-]\d+) until end of turn instead\.?$/i.exec(String(effect).trim());
  if (!m) return effect;
  return `${m[1]} get ${land && isA(land, m[3]) ? m[4] : m[2]} until end of turn`;
}

// "Whenever a creature (you control) enters (the battlefield under your control), …" (Ajani's
// Welcome), also "another creature", "nontoken creature", "a Dragon you control", "this creature or
// another Dragon you control", "a creature you control with flying / with defender / with power 4
// or greater" ("a creature with defender you control" too) and "… of the chosen type". Face-down
// cards are creatures too (of no type). Ones that see every player's creatures (Soul Warden) are
// left to you. s: the table it entered on.
const WATCH_HEAD = '^when(?:ever)? (?:(.+?) or )?(an?|another) (nontoken )?(.+?)(?: you control)?( with (?:power (\\d+ or (?:greater|less))|mana value \\d+ or (?:greater|less)|[a-z]+(?: [a-z]+)?))?(?: you control)?( of the chosen type)?'; // Mentor of the Meek: "with power 2 or less"; Faramir: "with mana value 4 or greater"
const ENTER_WATCH = new RegExp(`${WATCH_HEAD} enters(?: the battlefield)?(?: under your control)?(?: or attacks)?, (?:you may )?(.+)$`, 'i');
const ATTACK_WATCH = new RegExp(`${WATCH_HEAD}(?: enters(?: the battlefield)? or)? attacks, (?:you may )?(.+)$`, 'i');
const BLOCK_WATCH = new RegExp(`${WATCH_HEAD} blocks(?: a creature)?, (?:you may )?(.+)$`, 'i');
// Does creature (on table s) fit a watcher's words? m: an ENTER_WATCH or ATTACK_WATCH match on inst's line.
function watched(m, inst, creature, defOf) {
  const self = creature === inst;
  if (self && !(m[1] && isSelf(m[1], inst)) && m[2].toLowerCase() === 'another') return false;
  if (self && m[1] && isSelf(m[1], inst)) return true; // "Whenever this creature or another Dragon you control enters"
  if (m[3] && creature.token) return false;
  if (creature.faceDown) return /^creatures?$/i.test(m[4]) && !m[5] && !m[7];
  // Kappa Cannoneer: "… or another artifact you control enters" (not only creatures).
  // Dawn-Blessed Pennant: "Whenever a permanent you control of the chosen type enters" (any permanent).
  if ((!/^permanents?$/i.test(m[4].trim()) && !isA(creature, m[4])) || (!G.isCreature(creature) && (/\bcreatures?\b/i.test(m[4]) || !CARD_TYPES.includes(singular(m[4].split(/\s+/).pop()))))) return false;
  if (m[7] && !(inst.chosenType && isA(creature, inst.chosenType))) return false;
  if (m[5]) {
    const st = stats(creature, creature.bot || defOf(creature.id));
    const mv = /mana value (\d+) or (greater|less)/i.exec(m[5]);
    if (mv) { const k = cmcOfInst(creature, defOf); if (mv[2] === 'less' ? k > Number(mv[1]) : k < Number(mv[1])) return false; } else if (m[6] ? (/less/i.test(m[6]) ? st.pow > parseInt(m[6], 10) : st.pow < parseInt(m[6], 10)) :!st.kw.has(m[5].replace(/^\s*with\s+/i, '').toLowerCase())) return false;
  }
  return true;
}
// In "…, it gains haste" or "put a +1/+1 counter on that creature", "it" is the creature that
// entered or attacked, not the card watching. Returns which one the effect is about.
const subjectOf = (effect, watcher, creature) => (/\b(it|that creature|that token)\b/i.test(effect) && !/\bthis (creature|enchantment|artifact|permanent)\b/i.test(effect)
  && !effect.toLowerCase().includes(watcher.name.split(',')[0].toLowerCase()) ? creature : watcher);
const creatureEntered = (...a) => whileEntering(() => creatureEnteredNow(...a), a[1]); // Yarok, Panharmonicon
const GRIST = /^whenever (.+?) or another creature you control enters, if it entered from your graveyard or you cast it from your graveyard, you may pay ((?:\{[^}]+\})+)\. if you do, exile .+?, then return it to the battlefield transformed under its owner's control\.?$/i;
const ABOLETH = /^whenever a creature entering under an opponent's control causes a triggered ability of that creature to trigger, you may copy that ability\. you may choose new targets for the copy\.?$/i;
const COIN_MASTERY = /^each creature you control enters with an additional \+1\/\+1 counter on it for each mana from an artifact source spent to cast it\.?$/i;
function creatureEnteredNow(game, creature, defOf, ctx, s = game) {
  // Faerie Artisans (the other side's): an artifact token copy of a nontoken creature the opponent's gets; its earlier copies are exiled
  const fo = s === game ? game.bot && game.bot.s : game;
  if (fo && !creature.token && G.isCreature(creature)) {
    for (const w of permanents(fo).filter(w => oracleLines(w, defOf).some(l => NEAR.ARTISANS.test(l)))) {
      permanents(fo).filter(c => c.token && c.artisanOf === w.iid).forEach(c => G.move(fo, c.iid, 'exile'));
      const tok = G.createToken(fo, { id: creature.id, name: creature.name, typeLine: /\bartifact\b/i.test(creature.typeLine) ? creature.typeLine : `Artifact ${creature.typeLine}` }, { quiet: true });
      tok.artisanOf = w.iid;
      if (fo !== game) tok.bot = facts(defOf(creature.id) || { typeLine: tok.typeLine });
      G.log(fo, `${w.name}: created a token copy of ${creature.name}.`);
    }
  }
  // Grave Peril (any table's): "When a nonblack creature enters, sacrifice this enchantment. If you do, destroy that creature."
  if (G.isCreature(creature) && !colorsOfInst(creature, defOf).includes('B')) {
    for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
      for (const w of permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.GRAVE_PERIL.test(l)))) {
        if (w.zone !== 'battlefield' || creature.zone !== 'battlefield') continue;
        G.move(t, w.iid, 'graveyard');
        if (!stats(creature, factsOf(creature, defOf)).kw.has('indestructible')) G.move(s, creature.iid, creature.commander ? 'command' : 'graveyard');
        G.log(t, `${w.name}: sacrificed; ${creature.name} was destroyed.`);
      }
    }
  }
  // Coin of Mastery: "Each creature you control enters with an additional +1/+1 counter on it for each mana from an artifact source spent to
  // cast it." (inst.artifactMana: what autoPay spent from artifacts)
  if (creature.artifactMana > 0 && G.isCreature(creature)) {
    const coins = permanents(s).filter(w => oracleLines(w, defOf).some(l => COIN_MASTERY.test(l))).length;
    if (coins) { G.counter(s, creature.iid, '+1/+1', creature.artifactMana * coins, { effect: true }); G.log(s, `${creature.name} entered with ${creature.artifactMana * coins} more +1/+1 counter${creature.artifactMana * coins === 1 ? '' : 's'} (artifact mana).`); }
  }
  delete creature.artifactMana;
  // Aboleth Spawn (on the other table): "Whenever a creature entering under an opponent's control causes a triggered ability of that creature to
  // trigger, you may copy that ability." (its "When this creature enters, …" done again for the Spawn's controller)
  const foe = s === game ? game.bot && game.bot.s : game;
  if (foe && G.isCreature(creature) && !creature.faceDown) {
    const spawns = permanents(foe).filter(w => oracleLines(w, defOf).some(l => ABOLETH.test(l)));
    const etb = spawns.length ? oracleLines(creature, defOf).map(l => /^when(?:ever)? (.+?) enters(?: the battlefield)?, (?:you may )?(.+)$/i.exec(l)).filter(x => x && isSelf(x[1], creature)) : [];
    for (const w of spawns) for (const e of etb) runFor(game, foe, w, e[2], `copied ${creature.name}'s enter ability`, foe === game ? ctx : null, defOf);
  }
  // Selvala, Heart of the Wilds (any table): "Whenever another creature enters, its controller may draw a card if its power is greater than
  // each other creature's power."
  if (G.isCreature(creature) && !creature.faceDown) {
    const tables = [game, game.bot && game.bot.s].filter(Boolean);
    const powOf = c => stats(c, factsOf(c, defOf)).pow;
    for (const t of tables) {
      for (const w of permanents(t).filter(w => w !== creature && oracleLines(w, defOf).some(l => /^whenever another creature enters, its controller may draw a card if its power is greater than each other creature's power\.?$/i.test(l)))) {
        const biggest = tables.every(x => creatures(x).every(c => c === creature || powOf(c) < powOf(creature)));
        if (!biggest) continue;
        G.drawCards(s, 1, s !== game);
        G.log(s, `${w.name}: ${creature.name} is the most powerful creature, so its controller drew a card.`);
      }
    }
  }
  // Tome of Legends: "Whenever your commander enters or attacks, …"
  if (creature.commander) permanents(s).forEach(w => oracleLines(w, defOf).forEach(l => { const c = /^whenever your commander enters(?: or attacks)?, (?:you may )?(.+)$/i.exec(l); if (c) fireOn(game, s, w, `${creature.name} entered`, c[1], ctx, defOf); }));
  // Rosie Cotton, Mirkwood Bats: "Whenever you create a token, …", "Whenever you create or sacrifice a token, …" (each one, Foods too)
  if (creature.token) {
    for (const w of permanents(s).filter(w => w !== creature)) {
      for (const line of oracleLines(w, defOf)) {
        const m = TOKEN_WATCH.exec(line);
        if (m) fireOn(game, s, w, `you created ${creature.name}`, m[1], ctx, defOf);
      }
    }
  }
  // Other permanents (an artifact) only for watchers that name a type that isn't creature (Kappa Cannoneer).
  if (!creature.faceDown && !G.isCreature(creature) && !permanents(s).some(w => oracleLines(w, defOf).some(l => /^when(?:ever)? .*\b(?:artifacts?|enchantments?|lands?|permanents?|equipment)\b.* enters?/i.test(l)))) return;
  // Staff of the Storyteller: "Whenever you create one or more creature tokens, …" (once for tokens
  // made together: they're all made before anything else is logged).
  if (creature.token) {
    for (const w of permanents(s)) {
      for (const line of oracleLines(w, defOf)) {
        const m = /^whenever you create one or more creature tokens, (?:you may )?(.+)$/i.exec(line);
        if (!m || w.tokenBatch === s.log.length) continue;
        w.tokenBatch = s.log.length;
        fireOn(game, s, w, 'you created creature tokens', m[1], ctx, defOf);
      }
    }
  }
  // Watchers that see every player's creatures (any table): Soul Warden ("Whenever another creature enters, you gain 1 life."), Bramble
  // Sovereign ("Whenever another nontoken creature enters, you may pay {1}{G}. If you do, that creature's controller creates a token that's a
  // copy of that creature."), Suture Priest ("Whenever a creature an opponent controls enters, you may have that player lose 1 life.").
  // ctx.entered / ctx.enteredT: the creature and its table.
  if (G.isCreature(creature) && !creature.faceDown) {
    for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
      for (const w of permanents(t).filter(w => w !== creature)) {
        for (const line of oracleLines(w, defOf)) {
          const any = /^whenever another (nontoken )?creature enters, (?:you may )?(.+)$/i.exec(line);
          const opp = /^whenever a creature an opponent controls enters, (?:you may )?(?:have that player )?(.+)$/i.exec(line);
          const effect = any && !(any[1] && creature.token) ? any[2] : opp && t !== s ? opp[1].replace(/^lose (\w+) life$/i, 'each opponent loses $1 life') : null;
          if (!effect || /^its controller may draw a card if its power is greater than each other creature's power\.?$/i.test(effect)) continue; // Selvala: above
          const extra = { entered: creature, enteredT: s };
          if (isOpps(game, t)) runFor(game, t, w, effect, `${creature.name} entered`, extra, defOf);
          else fire(t, w, `${creature.name} entered`, effect, Object.assign({ other: game.bot ? game.bot.s : null, defOf, hitOpps: k => { game.oppLife -= k; } }, ctx || {}, extra));
        }
      }
    }
  }
  // Spit Flame, from the graveyard: "Whenever a Dragon you control enters, you may pay {R}. If you do, return this card …"
  const graveWatchers = s.zones.graveyard.map(iid => s.cards[iid]).filter(c => c && oracleLines(c, defOf).some(l => /^whenever .+ enters, .*\breturn this card from your graveyard\b/i.test(l)));
  for (const inst of [...permanents(s), ...graveWatchers]) {
    // Evolve (Ray Fillet): "Whenever a creature you control enters, if that creature has greater power or toughness than this creature, put a
    // +1/+1 counter on this creature."
    if (inst !== creature && inst.zone === 'battlefield' && G.isCreature(creature) && !creature.faceDown && (oracleLines(inst, defOf).some(l => /^evolve$/i.test(l)) || (G.isCreature(inst) && permanents(s).some(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.TYRANID_PRIME.test(l)))))) {
      const a = stats(creature, factsOf(creature, defOf));
      const b = stats(inst, factsOf(inst, defOf));
      if (a.pow > b.pow || a.tou > b.tou) {
        G.counter(s, inst.iid, '+1/+1', 1, { effect: true });
        G.log(s, `${inst.name} evolved (${creature.name} entered).`);
        if (oracleLines(inst, defOf).some(l => NEAR.RADSTAG.test(l))) G.copyAsToken(s, inst.iid); // Watchful Radstag
      }
    }
    for (const line of oracleLines(inst, defOf)) {
      // Thornbite Staff: "Whenever a Shaman creature enters, you may attach this Equipment to it."
      // Shielded by Faith: "Whenever a creature enters, you may attach this Aura to that creature." (one of yours, when it's worth more
      // than the creature it's on)
      const at = /^whenever an? (.+?) enters, (?:you may )?attach this (equipment|aura) to (?:it|that creature)\.?$/i.exec(line);
      if (at) {
        if (creature.faceDown || creature === inst || !isA(creature, at[1].replace(/ you control$/i, '')) || inst.zone !== 'battlefield') continue;
        const now = inst.attachedTo && s.cards[inst.attachedTo];
        const worth = c => value(stats(c, factsOf(c, defOf)));
        if (/equipment/i.test(at[2]) ? !inst.attachedTo : !inst.enchanting && (!now || worth(creature) > worth(now))) G.attach(s, inst.iid, creature.iid, attachBonus(oracleText(inst, defOf)));
        continue;
      }
      // Ingenious Smith: "Whenever one or more artifacts you control enter, put a +1/+1 counter on this creature. This ability
      // triggers only once each turn." Tocasia's Welcome: "… creatures you control with mana value 3 or less enter, draw a card. …"
      // Elvish Warmaster: "Whenever one or more other Elves you control enter, …"
      // Welcoming Vampire: "… other creatures you control with power 2 or less enter, …"
      const om = /^whenever one or more (?:other )?(\w+?)s? you control(?: with (mana value|power) (\d+) or less)? enter, (?:you may )?(.+?)(?:\.\s*this ability triggers only once each turn)?\.?$/i.exec(line);
      if (om) {
        om.splice(2, 1);
        const byPow = /with power/i.test(line);
        const others = /^whenever one or more other /i.test(line);
        const once = /triggers only once each turn/i.test(line);
        if (creature.faceDown || (others && creature === inst) || !isA(creature, om[1]) || (om[2] && (byPow ? stats(creature, factsOf(creature, defOf)).pow : cmcOfInst(creature, defOf)) > Number(om[2])) || (once && inst.onceEnter === s.turn)) continue;
        // Kotis: "if one or more of them entered from a graveyard or was cast from a graveyard, …" (game.js's enteredFrom)
        const fromGrave = /^if one or more of them entered from a graveyard or was cast from a graveyard, (.+)$/i.exec(om[3]);
        if (fromGrave) { if (creature.enteredFrom !== 'graveyard') continue; om[3] = fromGrave[1]; }
        if (once) inst.onceEnter = s.turn;
        fireOn(game, s, inst, `${creature.name} entered (${inst.name})`, om[3], ctx, defOf);
        continue;
      }
      // Grist, Voracious Larva: "Whenever Grist or another creature you control enters, if it entered from your graveyard or you cast it from your
      // graveyard, you may pay {G}. If you do, exile Grist, then return it to the battlefield transformed …" (always, when it can pay)
      const gr = GRIST.exec(line);
      if (gr) {
        if (!isSelf(gr[1], inst) || inst.zone !== 'battlefield' || inst.flipped || !(creature.enteredFrom === 'graveyard' || creature.castFrom === 'graveyard') || !affordable(s, gr[2], 0)) continue;
        if (isOpps(game, s)) onOpp(game, () => G.autoPay(s, gr[2])); else G.autoPay(s, gr[2]);
        fireOn(game, s, inst, `${creature.name} entered from the graveyard (paid ${gr[2]})`, `exile ${gr[1]} and return it transformed`, ctx, defOf);
        continue;
      }
      const bp = /^whenever another creature you control with base power (\d+) enters, it gains (.+?) until end of turn\.?$/i.exec(line);
      if (bp) {
        if (creature !== inst && !creature.faceDown && num(factsOf(creature, defOf).power) === Number(bp[1])) { creature.pump = { pow: 0, tou: 0, ...creature.pump, kw: [...new Set([...((creature.pump && creature.pump.kw) || []), ...kwWords(bp[2])])] }; G.log(s, `${inst.name}: ${creature.name} gains ${bp[2]} until end of turn.`); }
        continue;
      }
      const m = ENTER_WATCH.exec(line);
      // Noxious Ghoul: "Whenever this creature or another Zombie enters" (any Zombie; here, ones on its own side).
      if (!m || (!/you control|under your control/i.test(line.split(',')[0]) && !(m[1] && isSelf(m[1], inst))) || !watched(m, inst, creature, defOf)) continue;
      if (/^lands?$/i.test(m[4].trim())) continue; // landfall: landEntered
      let effect = m[8];
      // The Sibsig Ceremony: "if you cast it, destroy that creature, …"
      const cast = /^if you cast it, (.+)$/i.exec(effect);
      if (cast) {
        if (!creature.wasCast) continue;
        effect = cast[1];
      }
      s.lastEntered = creature; // Captain America, Team Leader: "that Hero"
      // Captain America, Team Leader: "it gains vigilance and haste until end of turn. Put a +1/+1 counter on that
      // Hero and a +1/+1 counter on Captain America." Each sentence is about its own subject.
      const sentences = effect.split(/(?<=\.)\s+(?=[A-Z])/);
      const split = sentences.length > 1 && subjectOf(effect, inst, creature) === inst && /\bit\b/i.test(sentences[0]);
      for (const e of split ? sentences : [effect]) fireOn(game, s, subjectOf(e, inst, creature), `${creature.faceDown ? 'a creature' : creature.name} entered (${inst.name})`, e, ctx, defOf);
    }
  }
}

// "At the beginning of your upkeep / end step / combat on your turn, …" and "… of each upkeep /
// each end step" on every table. phase: 'upkeep', 'end step' or 'combat'; active: the table whose
// turn it is. ctx: as for runEffect, for your cards. What can't be done is logged to do by hand.
// dry: just count them. Returns how many there were.
// Coalition Relic: "At the beginning of your first main phase, …" is phase 'main'.
// Colfenor's Urn: "At the beginning of the end step" (every end step); Frontier Siege: "At the beginning of each of your main phases".
const PHASE_TRIGGER = /^at the beginning of (?:(your|each|each player's|each opponent's|the|each of your) )?(upkeep|draw step|end step|combat on your turn|combat|first main phase|precombat main phase|second main phase|postcombat main phase|main phases)(?:,| on [^,]+,) (?:you may )?(.+)$/i;
const phaseOf = word => word.toLowerCase().replace(' on your turn', '').replace(/^(?:first|precombat) main phase$/, 'main').replace(/^(?:second|postcombat) main phase$/, 'second main');
let phaseActive = null;
const TRUCE_DRAW = /^at the beginning of enchanted opponent's end step, you and that player each draw a card\.?$/i;
// Tenuous Truce: "When you attack enchanted opponent … or when they attack you …, sacrifice this Aura." (any attack between the two of you)
function truceBroken(game, defOf) {
  for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
    for (const c of permanents(t).filter(c => oracleLines(c, defOf).some(l => /^when you attack enchanted opponent or a planeswalker they control or when they attack you or a planeswalker you control, sacrifice this aura\.?$/i.test(l)))) {
      G.move(t, c.iid, 'graveyard');
      G.log(t, `${c.name} was sacrificed (an attack).`);
    }
  }
}
// The 6–15-cards-left precons' beginnings of steps (NEAR). Returns how many triggered.
function nearPhase(game, active, phase, defOf, ctx, dry) {
  let n = 0;
  const tables = [game, game.bot && game.bot.s].filter(Boolean);
  if (!dry && phase === 'upkeep') tables.forEach(t => permanents(t).filter(a => a.attachedTo && active.cards[a.attachedTo] && active.cards[a.attachedTo].zone === 'battlefield' && oracleLines(a, defOf).some(l => NEAR.SUPER_INTELLIGENCE.test(l))).forEach(() => G.drawCards(active, 1, active !== game))); // Super Intelligence
  // Old One Eye (in your graveyard): discard two at your first main to get it back
  if (!dry && phase === 'main') active.zones.graveyard.map(iid => active.cards[iid]).filter(c => oracleLines(c, defOf).some(l => /^at the beginning of your first main phase, you may discard two cards\. if you do, return this card from your graveyard to your hand\.?$/i.test(l))).forEach(c => runEffect(active, 'old one eye returns for two discards', { self: c, defOf }));
  if (!dry && phase === 'second main') permanents(active).filter(c => c.sacAfterCombat === active.turn).forEach(c => { delete c.sacAfterCombat; G.move(active, c.iid, c.commander ? 'command' : 'graveyard'); }); // Crumbling Colossus
  // Rose, Cutthroat Raider: a Junk token after combat if you attacked
  if (!dry && phase === 'second main' && active.attackedTurn === active.turn) permanents(active).filter(w => oracleLines(w, defOf).some(l => NEAR.RAID_JUNK.test(l))).forEach(w => artifactTokens(active, w, 1, 'junk'));
  // Desert Warfare: the marked Deserts come back at your end step
  if (!dry && phase === 'end step') active.zones.graveyard.map(iid => active.cards[iid]).filter(c => c.desertBack).forEach(c => { delete c.desertBack; G.move(active, c.iid, 'battlefield', { put: true }); });
  // Cases: "To solve — …" checked at the beginning of your end step
  if (!dry && phase === 'end step') permanents(active).filter(c => !c.solved).forEach(c => { const ts = String(oracleText(c, defOf)).split('\n').map(l => /^To solve — (.+?)\.?$/.exec(l.replace(/\([^)]*\)/g, '').trim())).find(Boolean); if (ts && condition(active, ts[1], { self: c, defOf })) { c.solved = true; G.log(active, `${c.name} is solved.`); } });
  // Karplusan Minotaur: cumulative upkeep (an age counter, then a flip for each)
  if (!dry && phase === 'upkeep') permanents(active).filter(c => oracleLines(c, defOf).some(l => NEAR.FLIP_UPKEEP.test(l))).forEach(c => { G.counter(active, c.iid, 'age', 1); for (let i = 0; i < (c.counters.age || 0); i++) coinFlip(active, { self: c, defOf }); });
  // Pact of Negation: pay at your next upkeep or lose the game
  if (!dry && phase === 'upkeep' && (active.pactCosts || []).length) { const costs = active.pactCosts; delete active.pactCosts; costs.forEach(c => { if (G.autoPay(JSON.parse(JSON.stringify(active)), c)) G.autoPay(active, c); else runEffect(active, 'you lose the game', { defOf }); }); }
  // Master of Death (in your graveyard): pay 1 life at your upkeep to return it
  if (!dry && phase === 'upkeep') active.zones.graveyard.map(iid => active.cards[iid]).filter(c => oracleLines(c, defOf).some(l => /^at the beginning of your upkeep, if this card is in your graveyard, you may pay 1 life\. if you do, return it to your hand\.?$/i.test(l))).forEach(c => runEffect(active, 'pay 1 life to return this card from your graveyard', { self: c, defOf }));
  if (!dry && phase === 'second main') tables.filter(t => t.veilTurn === t.turn).forEach(t => { creatures(t, c => c.attackedTurn === t.turn && !c.phasedOut).forEach(c => { c.phasedOut = true; delete c.attacking; }); delete t.veilTurn; }); // Teferi's Veil
  if (!dry && phase === 'end step') tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.CHRONIC_FLOOD.test(l))).forEach(a => { const land = active.cards[a.attachedTo]; if (land && land.zone === 'battlefield' && land.tapped) { G.mill(active, 3); G.log(active, `Chronic Flooding: ${land.name} was tapped, so its controller milled three.`); } })); // Chronic Flooding (a tapped enchanted land at its controller's end step)
  if (!dry && phase === 'upkeep') tables.filter(t => t !== active).forEach(t => permanents(t).filter(w => w.enchantPlayer && oracleLines(w, defOf).some(l => NEAR.CURSE_TOME.test(l))).forEach(() => G.mill(active, 2))); // Curse of the Bloody Tome
  if (!dry && phase === 'end step') tables.forEach(t => permanents(t).filter(a => a.attachedTo && oracleLines(a, defOf).some(l => NEAR.LEECHCRAFT.test(l))).forEach(a => tables.forEach(x => { const c = x.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield' || !c.tapped) return; if (((c.counters || {})['+1/+1'] || 0) > 0) c.counters['+1/+1']--; else c.skipUntap = true; }))); // Bewitching Leechcraft (a counter pays for the untap)
  if (!dry && phase === 'upkeep' && game) tables.forEach(t => permanents(t).filter(a => a.attachedTo && active.cards[a.attachedTo]).forEach(a => { const c = active.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; const ls = oracleLines(a, defOf); const pl = ls.map(l => NEAR.POWER_LEAK.exec(l)).find(Boolean); if (pl) { let dmg = Number(pl[1]); while (dmg > 0 && G.autoPay(JSON.parse(JSON.stringify(active)), '{1}')) { G.autoPay(active, '{1}'); dmg--; } if (dmg) addLife(game, active === game ? 'you' : 'opp', -dmg); } if (ls.some(l => NEAR.SLEEP_REMOVE.test(l)) && ((c.counters || {}).sleep || 0) > 0) c.counters.sleep -= 1; { const nd = ls.map(l => NEAR.NUMBING.exec(l)).find(Boolean); if (nd) addLife(game, active === game ? 'you' : 'opp', -Number(nd[1])); } { const fb = ls.map(l => NEAR.FEEDBACK.exec(l)).find(Boolean); if (fb && isA(c, 'enchantment')) addLife(game, active === game ? 'you' : 'opp', -Number(fb[1])); } if (ls.some(l => NEAR.EROSION.test(l)) && G.isLand(c)) { if (G.autoPay(JSON.parse(JSON.stringify(active)), '{1}')) G.autoPay(active, '{1}'); else addLife(game, active === game ? 'you' : 'opp', -1); } })); // Power Leak, Erosion ({1}, else 1 life)
  if (!dry && phase === 'upkeep' && game) tables.filter(t => t !== active).forEach(t => permanents(t).forEach(w => { const vd = oracleLines(w, defOf).map(l => NEAR.VORTEX_DAMAGE.exec(l)).find(Boolean); if (!vd) return; const n = (w.counters || {}).vortex || 0; const cost = `{${n}}`; if (!n) return; if (G.autoPay(JSON.parse(JSON.stringify(active)), cost)) G.autoPay(active, cost); else addLife(game, active === game ? 'you' : 'opp', -Number(vd[1])); })); // Energy Vortex (the opponent is the chosen player)
  if (!dry && phase === 'upkeep') active.zones.exile.map(iid => active.cards[iid]).filter(c => c && c.wishUntil != null && c.wishUntil < active.turn).forEach(c => { delete c.wishUntil; delete c.playable; G.move(active, c.iid, 'graveyard'); }); // Three Wishes
  if (!dry && phase === 'end step' && game) tables.filter(t => t !== active && t.faramirWatch).forEach(t => { delete t.faramirWatch; if (active.attackedTurn === active.turn) { for (let i = 0; i < 3; i++) G.createToken(t, { custom: true, name: 'Human Soldier', typeLine: 'Token Creature — Human Soldier', pt: '1/1', text: '' }, { quiet: true }); } else G.drawCards(t, 1, !t.bot); }); // Faramir
  if (!dry && phase === 'end step') tables.filter(t => t.exileAtEnd).forEach(t => { const n = t.exileAtEnd; delete t.exileAtEnd; t.zones.graveyard.slice(0, n).forEach(iid => G.move(t, iid, 'exile')); }); // False Memories (the oldest seven)
  if (!dry && phase === 'upkeep' && game) tables.forEach(t => permanents(t).filter(a => a.attachedTo && active.cards[a.attachedTo]).forEach(a => { const c = active.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; const pt = oracleLines(a, defOf).map(l => NEAR.POWER_TAINT.exec(l)).find(Boolean); if (pt && isA(c, 'enchantment')) { const cost = `{${pt[2]}}`; if (G.autoPay(JSON.parse(JSON.stringify(active)), cost)) G.autoPay(active, cost); else { addLife(game, active === game ? 'you' : 'opp', -Number(pt[1])); G.log(active, `${a.name}: lost ${pt[1]} life.`); } } if ((oracleLines(a, defOf).some(l => NEAR.ESSENCE_LEAK.test(l)) && colorsOfInst(c, defOf).some(k => k === 'R' || k === 'G')) || (oracleLines(a, defOf).some(l => NEAR.DISRUPTION_AURA.test(l)) && isA(c, 'artifact'))) { const cost = (factsOf(c, defOf) || {}).manaCost || ''; if (cost && G.autoPay(JSON.parse(JSON.stringify(active)), cost)) G.autoPay(active, cost); else if (cost) { G.move(active, c.iid, c.commander ? 'command' : 'graveyard'); G.log(active, `${a.name}: ${c.name} was sacrificed.`); } } })); // Power Taint, Essence Leak
  if (!dry && phase === 'upkeep') tables.forEach(t => permanents(t).filter(a => a.attachedTo && active.cards[a.attachedTo] && oracleLines(a, defOf).some(l => NEAR.UNSTABLE_MUTATION.test(l))).forEach(a => { const c = active.cards[a.attachedTo]; const um = c && oracleLines(a, defOf).map(l => NEAR.UNSTABLE_MUTATION.exec(l)).find(Boolean); if (c && um && c.zone === 'battlefield' && G.isCreature(c)) { if (um[1] === '-1/-1') G.counter(active, c.iid, '-1/-1', 1, { effect: true }); else { const k = 'flare:' + a.iid; const prev = ((c.boosts || {})[k] || {}).tou || 0; c.boosts = { ...c.boosts, [k]: { pow: 0, tou: prev - 1, kw: [] } }; } } })); // Unstable Mutation, Essence Flare (its -0/-1s kept as a boost)
  if (!dry && phase === 'upkeep') permanents(active).filter(c => oracleLines(c, defOf).some(l => NEAR.UPKEEP_SAC_LAND.test(l))).forEach(c => { G.counter(active, c.iid, 'age', 1); const n = (c.counters || {}).age || 0; const lands = permanents(active).filter(G.isLand).sort((a, b) => (b.tapped - a.tapped) || (G.producesOf(a).length - G.producesOf(b).length)); if (lands.length < n) { G.move(active, c.iid, 'graveyard'); return G.log(active, `${c.name}: couldn't pay its cumulative upkeep.`); } lands.slice(0, n).forEach(l => G.move(active, l.iid, 'graveyard')); G.log(active, `${c.name}: sacrificed ${n} land${n === 1 ? '' : 's'}.`); }); // Polar Kraken
  if (!dry && phase === 'end step' && game) tables.forEach(t => permanents(t).forEach(a => { const pv = a.attachedTo && oracleLines(a, defOf).map(l => NEAR.PSYCHIC_VENOM.exec(l)).find(Boolean); const c = pv && active.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield' || !G.isLand(c) || !c.tapped) return; addLife(game, active === game ? 'you' : 'opp', -Number(pv[1])); G.log(active, `${a.name}: ${pv[1]} damage.`); })); // Psychic Venom
  if (!dry && phase === 'upkeep') tables.forEach(t => permanents(t).filter(a => a.attachedTo && active.cards[a.attachedTo] && oracleLines(a, defOf).some(l => NEAR.SLOW_MOTION.test(l))).forEach(a => { const c = active.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; const sm = oracleLines(a, defOf).map(l => NEAR.SLOW_MOTION.exec(l)).find(Boolean); const cost = `{${sm[1]}}`; if (G.autoPay(JSON.parse(JSON.stringify(active)), cost)) { G.autoPay(active, cost); G.log(active, `${a.name}: paid ${cost}.`); return; } G.move(active, c.iid, c.commander ? 'command' : 'graveyard'); G.log(active, `${a.name}: ${c.name} was sacrificed.`); })); // Slow Motion
  if (!dry && phase === 'upkeep') tables.forEach(t => permanents(t).filter(a => a.attachedTo && active.cards[a.attachedTo] && oracleLines(a, defOf).some(l => NEAR.MANA_CHAINS.test(l))).forEach(a => { const c = active.cards[a.attachedTo]; if (!c || c.zone !== 'battlefield') return; G.counter(t, a.iid, 'age', 1); const cost = `{${(a.counters || {}).age || 1}}`; if (G.autoPay(JSON.parse(JSON.stringify(active)), cost)) { G.autoPay(active, cost); return; } G.move(active, c.iid, c.commander ? 'command' : 'graveyard'); G.log(active, `Mana Chains: ${c.name} was sacrificed.`); })); // Mana Chains (paid when it can be)
  if (!dry && phase === 'upkeep' && tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.SUNKEN_HOPE.test(l))))) { const c = creatures(active).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(active, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'); } // Sunken Hope (its least valuable)
  if (!dry && phase === 'end step') tables.forEach(t => t.zones.graveyard.map(iid => t.cards[iid]).filter(c => c.biolumeBack).forEach(c => { delete c.biolumeBack; G.move(t, c.iid, 'battlefield', { put: true }); transformNow(t, c, defOf); })); // Biolume Egg
  if (!dry && phase === 'end step' && active.sirenTurn === active.turn) { delete active.sirenTurn; creatures(active, c => (active.sirenIds || []).includes(c.iid) && c.attackedTurn !== active.turn && !isA(c, 'wall')).forEach(c => G.move(active, c.iid, c.commander ? 'command' : 'graveyard')); delete active.sirenIds; } // Siren's Call
  if (!dry && phase === 'upkeep') permanents(active).filter(c => oracleLines(c, defOf).some(l => NEAR.FADING.test(l))).forEach(c => { if (((c.counters || {}).fade || 0) > 0) c.counters.fade--; else { G.move(active, c.iid, 'graveyard'); G.log(active, `${c.name} faded away.`); } }); // fading
  if (!dry && phase === 'end step' && tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.EMBARGO.test(l))))) tables.forEach(t => permanents(t).filter(c => !G.isLand(c)).forEach(c => { c.skipUntap = true; })); // Embargo
  if (!dry && phase === 'end step') tables.filter(t => t !== active).forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.LIFETAP.test(l))).forEach(() => { const n = permanents(active).filter(c => G.isLand(c) && c.tapped && isA(c, 'forest')).length; if (n) addLife(game, t === game ? 'you' : 'opp', n); })); // Lifetap
  { const rw = tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.RISING_WATERS.test(l)))); const dt = tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.DREAM_TIDES.test(l)))); // Rising Waters, Dream Tides
    if (!dry && phase === 'end step' && (rw || dt)) tables.forEach(t => permanents(t).forEach(c => { if ((rw && G.isLand(c)) || (dt && G.isCreature(c))) c.skipUntap = true; }));
    if (!dry && phase === 'upkeep' && rw) { const l = permanents(active).find(c => G.isLand(c) && c.tapped); if (l) { l.tapped = false; l.tappedFor = null; } }
    if (!dry && phase === 'upkeep' && dt) creatures(active, c => c.tapped && !colorsOfInst(c, defOf).includes('G')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).forEach(c => { if (!G.autoPay(JSON.parse(JSON.stringify(active)), '{2}')) return; G.autoPay(active, '{2}'); c.tapped = false; c.tappedFor = null; }); }
  if (!dry && phase === 'upkeep' && tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.PENDRELL.test(l))))) creatures(active).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).forEach(c => { if (G.autoPay(JSON.parse(JSON.stringify(active)), '{1}')) { G.autoPay(active, '{1}'); return; } G.move(active, c.iid, c.commander ? 'command' : 'graveyard'); G.log(active, `Pendrell Mists: ${c.name} was sacrificed.`); }); // Pendrell Mists
  if (!dry && phase === 'upkeep' && tables.some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.ENERGY_FLUX.test(l))))) permanents(active).filter(c => isA(c, 'artifact')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).forEach(c => { if (G.autoPay(JSON.parse(JSON.stringify(active)), '{2}')) { G.autoPay(active, '{2}'); return; } G.move(active, c.iid, c.commander ? 'command' : 'graveyard'); G.log(active, `Energy Flux: ${c.name} was sacrificed.`); }); // Energy Flux
  if (!dry && phase === 'upkeep') { const n = permanents(active).filter(G.isLand).length; permanents(active).filter(c => oracleLines(c, defOf).some(l => NEAR.WAKE_THRASHER.test(l))).forEach(c => { if (n) pumpBy(c, n, n); }); } // Wake Thrasher (each land you control read as untapped)
  if (!dry && phase === 'end step') tables.filter(t => t.jarCards).forEach(t => { const ids = t.jarCards; delete t.jarCards; t.zones.hand.slice().forEach(iid => G.move(t, iid, 'graveyard')); ids.filter(iid => t.cards[iid] && t.cards[iid].zone === 'exile').forEach(iid => { t.cards[iid].faceDown = false; G.move(t, iid, 'hand'); }); }); // Magus of the Jar
  if (!dry && phase === 'upkeep') permanents(active).filter(c => oracleLines(c, defOf).some(l => NEAR.VEXING_UPKEEP.test(l))).forEach(c => { G.counter(active, c.iid, 'age', 1); const n = (c.counters || {}).age || 0; if (active.zones.hand.length < n) { G.move(active, c.iid, 'graveyard'); return G.log(active, `${c.name}: couldn't pay its cumulative upkeep.`); } for (let i = 0; i < n; i++) { const w = worstInHand(active); if (w) G.move(active, w, 'graveyard'); } }); // Vexing Sphinx
  if (!dry && phase === 'upkeep') permanents(active).filter(c => oracleLines(c, defOf).some(l => NEAR.VORTEX_UPKEEP.test(l))).forEach(c => { G.counter(active, c.iid, 'age', 1); const n = (c.counters || {}).age || 0; G.drawCards(active, n, active !== game); G.log(active, `${c.name}: drew ${n} (cumulative upkeep).`); }); // Psychic Vortex (always paid)
  if (!dry && (active.epics || []).length) { if (phase === 'upkeep') active.epics.forEach(e => runEffect(active, e, { defOf, other: tables.find(t => t !== active) || null, self: { name: 'Epic' } })); active.cantCast = active.cantCast || 'epic'; } // Eternal Dominion: copied each upkeep, no more spells
  if (!dry && phase === 'upkeep') permanents(active).filter(c => oracleLines(c, defOf).some(l => NEAR.LASH_UPKEEP.test(l))).forEach(c => { G.counter(active, c.iid, 'age', 1); const n = (c.counters || {}).age || 0; active.zones.library.slice(0, n).forEach(iid => G.move(active, iid, 'exile')); G.log(active, `${c.name}: exiled ${n} card${n === 1 ? '' : 's'} from the top of the library (cumulative upkeep).`); }); // Thought Lash
  if (!dry && phase === 'upkeep' && !game.spiresDone) { game.spiresDone = true; tables.forEach(t => t.zones.hand.map(iid => t.cards[iid]).filter(c => oracleLines(c, defOf).some(l => NEAR.CHANCELLOR_SPIRES.test(l))).forEach(c => { const o = tables.find(x => x !== t); if (o) { G.mill(o, 7); G.log(t, `${c.name} (revealed from the opening hand): the opponent milled seven.`); } })); } // Chancellor of the Spires
  if (!dry && phase === 'end step') tables.filter(t => t.discardAtEnd).forEach(t => { for (let i = 0; i < t.discardAtEnd; i++) { const w = worstInHand(t); if (w) G.move(t, w, 'graveyard'); } delete t.discardAtEnd; }); // Ideas Unbound
  if (!dry && phase === 'upkeep') tables.filter(t => t !== active).forEach(t => { const curses = permanents(t).filter(w => w.enchantPlayer && isA(w, 'curse')).length; permanents(t).filter(w => w.enchantPlayer && oracleLines(w, defOf).some(l => NEAR.CURSE_SURVEILLANCE.test(l))).forEach(() => { if (curses) G.drawCards(t, curses, t !== game); }); }); // Curse of Surveillance
  // Spellpyre Phoenix: back to your hand at an end step if you cycled two or more cards this turn
  if (!dry && phase === 'end step') tables.filter(t => t.cycleTurn === t.turn && t.cycleCount >= 2).forEach(t => t.zones.graveyard.map(iid => t.cards[iid]).filter(c => oracleLines(c, defOf).some(l => NEAR.SPELLPYRE.test(l))).forEach(c => G.move(t, c.iid, 'hand')));
  const yours = ctx || { hitOpps: k => { game.oppLife -= k; }, other: game.bot ? game.bot.s : null };
  // Key to the City: "Whenever this artifact becomes untapped, you may pay {2}. If you do, draw a card." (seen tapped at a step, untapped at its controller's upkeep)
  if (!dry) for (const t of tables) for (const c of permanents(t)) if (c.tapped && oracleLines(c, defOf).some(l => NEAR.KEY_UNTAP.test(l) || NEAR.UNTAPPED.test(l) || NEAR.NINTH.test(l))) c.keyTapped = true;
  // Crimson Honor Guard (anyone's): "At the beginning of each player's end step, this creature deals 4 damage to that player unless they control a commander."
  if (phase === 'end step') {
    for (const t of tables) {
      for (const c of permanents(t)) {
        const hg = oracleLines(c, defOf).map(l => NEAR.HONOR_GUARD.exec(l)).find(Boolean);
        if (!hg || permanents(active).some(x => x.commander)) continue;
        n++;
        if (!dry) damagePlayer(game, active === game ? 'you' : 'opp', Number(hg[1]), c.name, defOf);
      }
    }
  }
  // Sphinx of the Second Sun: an additional beginning phase after your postcombat main phase (read as: untap your permanents and draw a card)
  if (phase === 'second main') for (const c of permanents(active).filter(w => oracleLines(w, defOf).some(l => /^at the beginning of each of your postcombat main phases, there is an additional beginning phase after this phase\.?$/i.test(l)))) {
    n++;
    if (dry) continue;
    permanents(active).forEach(x => { x.tapped = false; x.tappedFor = null; });
    G.drawCards(active, 1, active !== game);
    G.log(active, `${c.name}: an additional beginning phase (untapped, drew a card).`);
  }
  // Neheb, the Eternal: {R} for each life the opponents lost this turn, at your postcombat main phase
  if (phase === 'second main') {
    for (const c of permanents(active)) {
      const nh = oracleLines(c, defOf).map(l => NEAR.NEHEB.exec(l)).find(Boolean);
      if (!nh) continue;
      n++;
      if (dry) continue;
      const o = tables.find(t => t !== active);
      const k = (o && o.lostLife) || 0;
      active.mana[nh[1]] = (active.mana[nh[1]] || 0) + k;
      G.log(active, `${c.name}: added ${k} {${nh[1]}}.`);
    }
  }
  // Righteous Authority: the enchanted creature's controller draws one more in its draw step
  if (phase === 'draw step') for (const a of permanents(active).filter(c => c.attachedTo && oracleLines(c, defOf).some(l => NEAR.RIGHTEOUS_DRAW.test(l)))) { n++; if (!dry) G.drawCards(active, 1, active !== game); }
  // Well of Ideas (the other side's): the active player draws one more in its draw step
  if (phase === 'draw step') for (const t of tables.filter(t => t !== active)) for (const c of permanents(t).filter(c => oracleLines(c, defOf).some(l => NEAR.WELL_OTHERS.test(l)))) { n++; if (!dry) G.drawCards(active, 1, active !== game); }
  // Kirri, Talented Sprout: "At the beginning of each of your postcombat main phases, …"
  if (phase === 'second main') for (const c of permanents(active)) { const pc = oracleLines(c, defOf).map(l => NEAR.POSTCOMBAT.exec(l)).find(Boolean); if (!pc) continue; n++; if (!dry) fireOn(game, active, c, 'postcombat main phase', pc[1], active === game ? (ctx || { hitOpps: k => { game.oppLife -= k; }, other: game.bot && game.bot.s }) : null, defOf); }
  // Vivien's Stampede: at the next main phase, a card if the opponent was dealt combat damage
  if (phase === 'second main' && active.stampedeTurn === active.turn) { n++; if (!dry) { delete active.stampedeTurn; if (active.tymnaHit === active.turn) G.drawCards(active, 1, active !== game); } }
  // Tymna the Weaver: at your postcombat main, 1 life for a card if the opponent was dealt combat damage this turn
  if (phase === 'second main' && active.tymnaHit === active.turn) for (const c of permanents(active).filter(c => oracleLines(c, defOf).some(l => NEAR.TYMNA.test(l)))) { n++; if (!dry) { addLife(game, active === game ? 'you' : 'opp', -1); G.drawCards(active, 1, active !== game); G.log(active, `${c.name}: paid 1 life to draw a card.`); } }
  // Crack in Time: at the beginning of your first main phase too
  if (phase === 'main') for (const c of permanents(active)) { const ck = oracleLines(c, defOf).map(l => NEAR.ENTER_MAIN.exec(l)).find(Boolean); if (!ck) continue; n++; if (!dry) fireOn(game, active, c, 'first main phase', ck[1], active === game ? (ctx || { hitOpps: k => { game.oppLife -= k; }, other: game.bot && game.bot.s }) : null, defOf); }
  // Rad counters: at the beginning of a player's first main phase, mill that many; a life and a counter off for each nonland card milled
  if (phase === 'main' && (active.rad || 0) > 0 && !dry) {
    const before = active.zones.library.slice(0, active.rad);
    G.mill(active, active.rad);
    const k = before.filter(iid => !G.isLand(active.cards[iid])).length;
    const gains = permanents(active).some(c => oracleLines(c, defOf).some(l => NEAR.RAD_LIFE.test(l))); // Strong
    if (k) { addLife(game, active === game ? 'you' : 'opp', gains ? k : -k); active.rad = Math.max(0, active.rad - k); }
    G.log(active, `Rad counters: milled ${before.length}; lost ${k} life.`);
  }
  if (phase !== 'upkeep') return n;
  // Archangel Avacyn transforms at the next upkeep (anyone's); the burning emblem; Lukka's creature leaves
  if (!dry) {
    for (const t of tables) { (t.avacynFlip || []).forEach(iid => { const c = t.cards[iid]; if (c && c.zone === 'battlefield' && !c.flipped) transformNow(t, c, defOf); }); delete t.avacynFlip; }
    if (active.burnEmblem) damagePlayer(game, active === game ? 'you' : 'opp', active.burnEmblem, 'Emblem', defOf);
    (active.upkeepExile || []).forEach(iid => { const c = active.cards[iid]; if (c && c.zone === 'battlefield') G.move(active, iid, 'exile'); });
    delete active.upkeepExile;
  }
  // Howling Mine (anyone's, untapped): the active player draws an extra card (at the upkeep, just before the draw step)
  for (const t of tables) for (const c of permanents(t).filter(w => !w.tapped && oracleLines(w, defOf).some(l => NEAR.HOWLING.test(l)))) { n++; if (!dry) { G.drawCards(active, 1, active !== game); G.log(active, `${c.name}: an additional card.`); } }
  // Jötun Grunt: cumulative upkeep: two cards per age counter from one graveyard (the opponent's when it has enough) to the bottom, else it's sacrificed
  for (const c of permanents(active).filter(w => oracleLines(w, defOf).some(l => NEAR.GRUNT.test(l)))) {
    n++;
    if (dry) continue;
    c.counters = { ...c.counters, age: ((c.counters || {}).age || 0) + 1 };
    const need = 2 * c.counters.age;
    const from = [...tables].sort((a, b) => (a === active) - (b === active)).find(t => t.zones.graveyard.length >= need);
    if (!from) { G.move(active, c.iid, 'graveyard'); G.log(active, `${c.name}: its cumulative upkeep couldn't be paid; sacrificed.`); continue; }
    from.zones.graveyard.slice(0, need).forEach(iid => G.move(from, iid, 'library', { bottom: true }));
    G.log(active, `${c.name}: ${need} cards from a graveyard to the bottom of the library.`);
  }
  // Thieving Amalgam (the other side's): it manifests the active player's top card
  for (const t of tables.filter(t => t !== active)) for (const c of permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.MANIFEST_UPKEEP.test(l)))) { n++; if (!dry) { manifestFrom(t, active); G.log(t, `${c.name}: manifested the top card of the opponent's library.`); } }
  // Victory Chimes: untaps during each other player's untap step
  if (!dry) for (const t of tables.filter(t => t !== active)) permanents(t).filter(c => c.tapped && oracleLines(c, defOf).some(l => NEAR.CHIMES.test(l))).forEach(c => { c.tapped = false; c.tappedFor = null; });
  for (const c of permanents(active).filter(c => c.keyTapped && !c.tapped)) {
    const k = oracleLines(c, defOf).map(l => NEAR.KEY_UNTAP.exec(l)).find(Boolean) || oracleLines(c, defOf).map(l => NEAR.UNTAPPED.exec(l)).filter(Boolean).map(x => [x[0], x[1]])[0]; // Ghostly Pilferer, Well Rested too
    if (!k) continue;
    n++;
    if (dry) continue;
    delete c.keyTapped;
    fireOn(game, active, c, 'became untapped', k[1], active === game ? yours : null, defOf);
  }
  // The Ninth Doctor: it untapped this untap step: an additional upkeep (its triggers once more)
  for (const c of permanents(active).filter(c => c.keyTapped && !c.tapped && oracleLines(c, defOf).some(l => NEAR.NINTH.test(l)))) {
    n++;
    if (dry || active.extraUpkeepTurn === active.turn) continue;
    delete c.keyTapped;
    active.extraUpkeepTurn = active.turn;
    G.log(active, `${c.name}: an additional upkeep step.`);
    phaseTriggers(game, active, 'upkeep', defOf, ctx, false);
  }
  // Breathkeeper Seraph: the creatures that died paired, back now (nearDied)
  if ((active.upkeepReturns || []).length) {
    n++;
    if (!dry) {
      for (const iid of active.upkeepReturns) { const c = active.cards[iid]; if (c && c.zone === 'graveyard') { G.move(active, iid, 'battlefield', { put: true }); G.log(active, `${c.name} returned to the battlefield (Breathkeeper Seraph).`); } }
      delete active.upkeepReturns;
    }
  }
  // Arden Angel: "At the beginning of your upkeep, if Arden Angel is in your graveyard, roll a four-sided die. If the result is 1, return Arden Angel …"
  for (const c of active.zones.graveyard.map(iid => active.cards[iid]).filter(c => oracleLines(c, defOf).some(l => NEAR.ARDEN.test(l)))) {
    n++;
    if (dry) continue;
    const roll = rollDice(active, 1, 4, c.name, null)[0];
    if (roll === 1) { G.move(active, c.iid, 'battlefield', { put: true }); G.log(active, `${c.name}: rolled a 1 and returned to the battlefield.`); }
  }
  // Wildfire Devils: "When this creature enters and at the beginning of your upkeep, …" (its entering: nearEnters)
  for (const c of permanents(active)) {
    const w = oracleLines(c, defOf).map(l => NEAR.ENTER_UPKEEP.exec(l)).find(Boolean);
    if (!w) continue;
    n++;
    if (!dry) fireOn(game, active, c, 'beginning of upkeep', w[1], active === game ? yours : null, defOf);
  }
  return n;
}
function phaseTriggers(game, active, phase, defOf, ctx, dry) {
  phaseActive = active;
  let n = 0;
  if (phase === 'end step' && !dry && game.bot) {
    for (const t of [game, game.bot.s]) {
      if (t === active) continue;
      permanents(t).filter(c => oracleLines(c, defOf).some(l => TRUCE_DRAW.test(l))).forEach(c => { G.drawCards(t, 1, t !== game); G.drawCards(active, 1, active !== game); G.log(t, `${c.name}: each player drew a card.`); });
    }
  }
  // Curse of Unbinding (on the other side): the active player reveals until a creature card, which goes to the curse's controller; the rest to the graveyard
  if (phase === 'upkeep' && game.bot) {
    for (const t of [game, game.bot.s]) {
      if (t === active) continue;
      for (const c of permanents(t).filter(w => oracleLines(w, defOf).some(l => B29.CURSE_UNBIND.test(l)))) {
        n++;
        if (dry) continue;
        const k = active.zones.library.findIndex(iid => G.isCreature(active.cards[iid]));
        G.mill(active, k < 0 ? active.zones.library.length : k);
        if (k < 0) { G.log(t, `${c.name}: no creature card revealed.`); continue; }
        const got = takeCard(active, active.zones.library[0], t, 'exile', { defOf, quiet: true });
        G.move(t, got.iid, 'battlefield', { put: true });
        G.log(t, `${c.name}: took ${got.name} from the opponent's library.`);
      }
    }
  }
  n += nearPhase(game, active, phase, defOf, ctx, dry);
  for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
    for (const inst of permanents(t)) {
      for (const line of oracleLines(inst, defOf)) {
        if (NEAR.ARDEN.test(line) || NEAR.HONOR_GUARD.test(line) || NEAR.HOWLING.test(line) || NEAR.NEHEB.test(line) || NEAR.ENTER_MAIN.test(line) || /^at the beginning of each of your postcombat main phases, there is an additional beginning phase/i.test(line)) continue; // Arden Angel: from the graveyard; Crimson Honor Guard (nearPhase)
        const m = PHASE_TRIGGER.exec(line);
        if (!m || (phaseOf(m[2]) !== phase && !(/^main phases$/i.test(m[2]) && /main$/.test(phase)))) continue;
        // "At the beginning of combat on your turn" is yours; "… of each combat" is everyone's.
        const whose = (m[1] || (/on your turn/i.test(m[2]) ? 'your' : 'each')).toLowerCase().replace(/^each of your$/, 'your');
        if (whose === 'your' && t !== active) continue;
        if (whose === "each opponent's" && t === active) continue;
        if (END_MILL.test(line)) continue; // Ashcoat's: endStepTriggers asks for it
        if (CHAMPIONS.test(line)) continue; // Champions of Minas Tirith: an attack cost (tableRules' handTax)
        // Rat King, Verminister (disappear): "if a permanent left the battlefield under your control this turn, …"
        let effect = m[3];
        const left = /^if a permanent left the battlefield under your control this turn, (.+)$/i.exec(effect);
        if (left) {
          if (!t.leftThisTurn) continue;
          effect = left[1];
        }
        n++;
        if (dry) continue;
        const yours = ctx || { hitOpps: k => { game.oppLife -= k; }, other: game.bot ? game.bot.s : null };
        fireOn(game, t, inst, `beginning of ${phase === 'end step' ? 'the end step' : phase}`, effect, t === game ? yours : null, defOf);
      }
    }
  }
  // Echo (Mogg War Marshal): at the first upkeep of yours after it came under your control, pay its echo cost or sacrifice it.
  if (phase === 'upkeep') {
    for (const inst of permanents(active).filter(c => !c.echoDone)) {
      const e = oracleLines(inst, defOf).map(l => /^echo ((?:\{[^}]+\})+)$/i.exec(l)).find(Boolean);
      if (!e) continue;
      n++;
      if (dry) continue;
      inst.echoDone = true;
      const yours = ctx || { hitOpps: k => { game.oppLife -= k; }, other: game.bot ? game.bot.s : null };
      fireOn(game, active, inst, 'echo', `echo ${e[1]}`, active === game ? yours : null, defOf);
    }
    // Braid of Fire: "Cumulative upkeep—Add {R}." An age counter, then that mana for each one (always paid; the mana stays this turn).
    for (const inst of permanents(active)) {
      const cu = oracleLines(inst, defOf).map(l => /^cumulative upkeep\s*[—-]\s*add ((?:\{[WUBRGC]\})+)\.?$/i.exec(l)).find(Boolean);
      if (!cu) continue;
      n++;
      if (dry) continue;
      G.counter(active, inst.iid, 'age', 1);
      const age = inst.counters.age || 1;
      const syms = cu[1].toUpperCase().match(/[WUBRGC]/g);
      active.mana = active.mana || {};
      for (let i = 0; i < age; i++) syms.forEach(k => { active.mana[k] = (active.mana[k] || 0) + 1; });
      G.log(active, `${inst.name}: cumulative upkeep (${age} age counter${age === 1 ? '' : 's'}) added ${cu[1].toUpperCase().repeat(age)}.`);
    }
  }
  if (phase === 'main' && !dry && active.drainMana) { // Mana Drain (counterExtras)
    active.mana = active.mana || {};
    active.mana.C = (active.mana.C || 0) + active.drainMana;
    G.log(active, `Mana Drain: added {C}×${active.drainMana}.`);
    delete active.drainMana;
  }
  if (phase === 'main' && !dry) {
    const yours =Object.assign({ hitOpps: k => { game.oppLife -= k; }, other: game.bot ? game.bot.s : null, defOf }, ctx);
    permanents(active).filter(c => !c.faceDown && sagaChapters(c, defOf)).forEach(c => loreUp(game, active, c, defOf, active === game ? yours : null));
  }
  return n;
}

// Attackers were declared on table s: "Whenever you attack, …", "Whenever a Dragon you control
// attacks, …" (once for each one) and "Whenever one or more Dragons you control attack, …" (once;
// "that many" is how many attack). attackers: the attacking creatures.
// Wulfgar of Icewind Dale, Windcrag Siege (Mardu): "If a creature you control attacking causes a
// triggered ability of a permanent you control to trigger, that ability triggers an additional time."
const ATTACK_TWICE = /^if a creature (?:you control )?attacking causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i;
const AINOK = /^whenever you attack with this creature and\/or your commander, (?:you may )?(.+)$/i; // Ainok Strike Leader (attackWatch)
const TOKEN_WATCH = /^whenever you create (?:or sacrifice )?a token, (?:you may )?(.+)$/i; // Rosie Cotton, Mirkwood Bats (creatureEntered)
const MIRKWOOD = /^whenever a player attacks you, target attacking creature gets ([+-]\d+)\/([+-]\d+) until end of turn\.?$/i;
const WARMONGER = /^whenever one or more creatures attack one of your opponents or a planeswalker they control, those creatures gain ([a-z ,]+?) until end of turn\.?$/i;
const BATTALION = /^whenever (this creature|.+?) and at least (\w+) other creatures attack, (?:you may )?(.+)$/i;
// Mirkwood Trapper: "Whenever a player attacks, if they aren't attacking you, …" (with two players, every attack is on you)
const NOT_ATTACKING_YOU = /^whenever a player attacks, if they aren't attacking you, /i;
const attackTriggerTimes = (s, defOf) =>1 + permanents(s).filter(c => oracleLines(c, defOf).some(l => ATTACK_TWICE.test(l))).length;
const THEY_GAIN = /^they gain ([a-z ,]+?) until end of turn\.?$/i; // Angelic Guardian (attackWatch: the attackers)
const EMINENCE_ATTACK =/^whenever one or more (.+?) you control attack, (if .+? is in the command zone or on the battlefield, .+)$/i; // (plainLine's form)
const dfdM = (game, s) => (game && game.bot ? (s === game ? game.bot.s : game) : null);
// The 6–15-cards-left precons' attack triggers (NEAR), for the attackers (list) of table s.
function nearAttack(game, s, defOf, ctx, list) {
  const mine = s === game ? ctx : null;
  if (list.length === 1) permanents(s).filter(e => e.attachedTo === list[0].iid).forEach(e => oracleLines(e, defOf).forEach(l => { const al = NEAR.EQUIP_ALONE.exec(l); if (!al) return; const sv = /^it gets \+1\/\+1 until end of turn for each other creature you control\.?$/i.test(al[1]); if (sv) { const n = creatures(s).length - 1; pumpBy(list[0], n, n); } else runEffect(s, al[1], { self: e, defOf, ...(mine || {}) }); })); // Bilbo's Ring, Sigil of Valor
  if (s.dalkovanTurn === s.turn && list.length) for (let i = 0; i < (s.dalkovanN || 1); i++) { const before = new Set(s.zones.battlefield); runEffect(s, 'create two 1/1 red warrior creature tokens that are tapped and attacking', { defOf, ...(mine || {}) }); s.zones.battlefield.filter(iid => !before.has(iid)).forEach(iid => atNextEnd(game, s, { sacrifice: iid, name: s.cards[iid].name })); } // Dalkovan Encampment
  list.forEach(c => { const tv = oracleLines(c, defOf).map(l => NEAR.TITANS_VANGUARD.exec(l)).find(Boolean); if (tv) runEffect(s, tv[1], { self: c, defOf }); }); // Titans' Vanguard
  const sdf = game && game.bot ? (s === game ? game.bot.s : game) : null;
  { const arts = list.filter(c => isA(c, 'artifact')); if (arts.length && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.ALOY.test(l)))) { const x = Math.max(...arts.map(c => stats(c, factsOf(c, defOf)).pow)); if (x > 0) runEffect(s, `discover ${x}`, { defOf }); } } // Aloy
  list.forEach(a => permanents(s).filter(au => au.attachedTo === a.iid && oracleLines(au, defOf).some(l => NEAR.CUNNING_AURA.test(l))).forEach(au => atNextEnd(game || s, s, { sacrifice: au.iid, name: au.name }))); // Cunning
  if (list.some(a => Object.values(a.counters || {}).some(n => n > 0))) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.METROPOLIS_ANGEL.test(l))).forEach(() => G.drawCards(s, 1, !s.bot)); // Metropolis Angel
  if (list.some(a => stats(a, a.bot || defOf(a.id)).pow <= 1)) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.RIGO_ATTACK.test(l))).forEach(() => G.drawCards(s, 1, !s.bot)); // Rigo, Streetwise Mentor
  list.filter(a => oracleLines(a, defOf).some(l => NEAR.KRANG_EXILE.test(l))).forEach(a => krangExile(s, a, game && game.bot ? (s === game ? game.bot.s : game) : null));
  if (list.length === 1 && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.SOVEREIGNS.test(l)))) { const a = s.zones.library.map(iid => s.cards[iid]).filter(c => isA(c, 'aura') && /\benchant creature\b/i.test(oracleText(c, defOf))).find(c => { const b = attachBonus(oracleText(c, defOf)); return !(b.cantAttack || b.cantBlock || b.noAbilities || b.pow < 0); }); if (a) { G.move(s, a.iid, 'battlefield', { put: true }); G.attach(s, a.iid, list[0].iid, attachBonus(oracleText(a, defOf))); G.shuffle(s); } } // Sovereigns of Lost Alara
  if (list.length === 1 && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.JIN_SAKAI.test(l) || NEAR.RAFIQ.test(l)))) list[0].pump = { pow: 0, tou: 0, ...list[0].pump, kw: [...new Set([...((list[0].pump && list[0].pump.kw) || []), 'double strike'])] }; // Jin Sakai (Standoff)
  if (game) list.forEach(c => [game, game.bot && game.bot.s].filter(t => t && t.zones).forEach(t => permanents(t).filter(a => a.attachedTo === c.iid && oracleLines(a, defOf).some(l => NEAR.CONTEMPT.test(l))).forEach(a => { atNextEnd(game, s, { bounce: c.iid }); atNextEnd(game, t, { bounce: a.iid }); }))); // Contempt (at the end step)
  if (sdf) permanents(sdf).forEach(w => { const sb = oracleLines(w, defOf).map(l => NEAR.SABOTAGE.exec(l)).find(Boolean); if (sb) list.forEach(c => pumpBy(c, -Number(sb[1]), 0)); }); // Sabotage Strategist
  // Enlist: an attacker taps a non-attacking creature of yours to add its power (the weakest that can help); Aradesh rewards it
  list.filter(c => oracleLines(c, defOf).some(l => /^enlist$/i.test(l))).forEach(c => { const help = creatures(s, h => !h.tapped && !h.attacking && h !== c && !list.includes(h) && stats(h, factsOf(h, defOf)).pow > 0).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (!help) return; help.tapped = true; pumpBy(c, stats(help, factsOf(help, defOf)).pow, 0); c.enlistedTurn = s.turn; G.log(s, `${c.name} enlisted ${help.name}.`); if (permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.ARADESH.test(l)))) { c.pump.kw = [...new Set([...(c.pump.kw || []), 'double strike'])]; if (stats(c, factsOf(c, defOf)).pow >= 4) G.drawCards(s, 1, s !== game); } });
  permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.LOCUS_BUFF.test(l))).forEach(() => list.forEach(c => pumpBy(c, 0, 1))); // Genestealer Locus
  list.filter(c => c.zone === 'battlefield').forEach(c => { const ub = oracleLines(c, defOf).map(l => NEAR.UNBLOCKED_DO.exec(l)).find(Boolean); if (ub && !NEAR.THALAKOS.test(ub[0]) && !NEAR.CYBERMAT.test(ub[0]) && !NEAR.GUILTFEEDER.test(ub[0])) runEffect(s, ub[1], { self: c, defOf, other: sdf }); }); // Eternal of Harsh Truths (as it attacks)
  if (list.length) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.REWRITE_TAPPED.test(l))).forEach(w => { G.drawCards(s, 1, s !== game); const wh = worstInHand(s); if (wh) G.move(s, wh, 'graveyard'); G.counter(s, w.iid, 'plan', 1); if (((w.counters || {}).plan || 0) >= 4) { G.move(s, w.iid, 'graveyard'); s.zones.graveyard.map(iid => s.cards[iid]).filter(c => /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 2).forEach(c => G.move(s, c.iid, 'hand')); } }); // Rewrite History (attacking taps them)
  if (list.some(c => stats(c, factsOf(c, defOf)).kw.has('flying'))) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.TEO_ATTACK.test(l))).forEach(() => { G.drawCards(s, 1, s !== game); const wh = worstInHand(s); if (!wh) return; const nonland = !G.isLand(s.cards[wh]); G.move(s, wh, 'graveyard'); if (nonland) { const c = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.counter(s, c.iid, '+1/+1', 1, { effect: true }); } }); // Teo, Spirited Glider
  if (sdf) list.filter(c => c.zone === 'battlefield' && oracleLines(c, defOf).some(l => NEAR.THALAKOS.test(l))).forEach(c => { const t = creatures(sdf, x => !x.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!t || worthOf(t, defOf) <= worthOf(c, defOf)) return; G.move(s, c.iid, c.commander ? 'command' : 'graveyard'); gainControl(sdf, t.iid, s, defOf); G.log(s, `${c.name} was sacrificed to take ${t.name}.`); }); // Thalakos Deceiver (as it attacks)
  if (sdf) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.IMPERIOUS_PAIR.test(l))).forEach(w => { const mate = soulMate(s, w, defOf); if (mate) [w, mate].filter(c => list.includes(c)).forEach(c => G.mill(sdf, Math.max(0, stats(c, factsOf(c, defOf)).tou))); }); // Imperious Mindbreaker
  permanents(s).forEach(w => { const dp = oracleLines(w, defOf).map(l => NEAR.DEEPROOT.exec(l)).find(Boolean); if (dp && list.some(c => !c.token && isA(c, singular(dp[1])))) runEffect(s, dp[2], { self: w, defOf }); }); // Deeproot Pilgrimage
  permanents(s).forEach(w => { const ma = oracleLines(w, defOf).map(l => NEAR.MERFOLK_ATTACK_DRAW.exec(l)).find(Boolean); if (ma && list.some(c => isA(c, singular(ma[1])))) G.drawCards(s, 1, s !== game); }); // Attuma
  if (s.leviathanTurn === s.turn) { const n = list.filter(c => ['kraken', 'leviathan', 'merfolk', 'octopus', 'serpent'].some(k => isA(c, k))).length; if (n) G.drawCards(s, n, s !== game); } // Summon: Leviathan
  if (game) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).forEach(w => { const cb = oracleLines(w, defOf).map(l => NEAR.CONTAMINATED.exec(l)).find(Boolean); if (cb && list.some(c => c.iid === w.attachedTo)) addLife(game, s === game ? 'you' : 'opp', -Number(cb[1])); })); // Contaminated Bond
  if (permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.MAXSON.test(l)))) list.filter(c => c.token && list.some(a => a !== c && stats(a, factsOf(a, defOf)).pow > stats(c, factsOf(c, defOf)).pow)).forEach(c => G.counter(s, c.iid, '+1/+1', 1, { effect: true })); // Elder Arthur Maxson: tokens train
  if (sdf) permanents(sdf).forEach(w => { const lu = oracleLines(w, defOf).map(l => NEAR.LULU.exec(l)).find(Boolean); if (!lu) return; const c = list.filter(a => a.zone === 'battlefield').sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.counter(s, c.iid, lu[1].toLowerCase(), 1); }); // Lulu
  if (sdf) permanents(sdf).forEach(w => { const mc = oracleLines(w, defOf).map(l => NEAR.MACCREADY.exec(l)).find(Boolean); if (!mc) return; list.filter(a => stats(a, factsOf(a, defOf)).pow >= Number(mc[1])).forEach(() => { addLife(game, s === game ? 'you' : 'opp', -Number(mc[2])); addLife(game, sdf === game ? 'you' : 'opp', Number(mc[2])); }); }); // MacCready
  if (sdf) permanents(sdf).forEach(w => { const sg = oracleLines(w, defOf).map(l => NEAR.SARKHAN_GUARD.exec(l)).find(Boolean); if (!sg) return; const n = creatures(sdf, d => isA(d, 'dragon')).length * Number(sg[1]); if (n) list.filter(c => c.zone === 'battlefield').forEach(c => applyTarget(game, s, c, { action: 'damage', n, what: 'creature' }, w.name, defOf, sdf)); }); // Sarkhan the Masterless
  // Mila (the defending side's): a loyalty counter on each of its planeswalkers when attacked
  if (dfdM(game, s)) permanents(dfdM(game, s)).filter(w => oracleLines(w, defOf).some(l => NEAR.MILA_ATTACK.test(l))).forEach(() => permanents(dfdM(game, s)).filter(isPlaneswalker).forEach(pw => G.counter(dfdM(game, s), pw.iid, 'loyalty', 1)));
  // Struggle for Project Purity (Enclave, the defending side's): twice that many rad counters for the attacker
  const dfd = game && game.bot ? (s === game ? game.bot.s : game) : null;
  if (dfd) permanents(dfd).filter(w => oracleLines(w, defOf).some(l => NEAR.ENCLAVE.test(l))).forEach(() => giveRad(s, 2 * list.length));
  for (const w of permanents(s)) {
    for (const line of oracleLines(w, defOf)) {
      let m;
      if (NEAR.KAALIA.test(line) && list.includes(w)) { const c = s.zones.hand.map(iid => s.cards[iid]).filter(x => G.isCreature(x) && ['angel', 'demon', 'dragon'].some(k => isA(x, k))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { G.move(s, c.iid, 'battlefield', { put: true }); c.tapped = true; c.attacking = true; } } // Kaalia
      if (NEAR.SKITTERSPIKE.test(line) && list.includes(w)) damagePlayer(game, s === game ? 'opp' : 'you', Math.max(0, stats(w, factsOf(w, defOf)).pow), w.name, defOf); // Giggling Skitterspike
      if (NEAR.NIHILOOR_ATTACK.test(line)) list.filter(a => a.owner && a.owner !== roleOf(s)).forEach(() => { addLife(game, s === game ? 'you' : 'opp', 2); addLife(game, s === game ? 'opp' : 'you', -2); }); // Nihiloor
      const wo = NEAR.WAND_ORCUS.exec(line); // Wand of Orcus (the equipped creature attacking)
      if (wo && w.attachedTo && list.some(a => a.iid === w.attachedTo)) creatures(s, c => c.iid === w.attachedTo || isA(c, wo[1])).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'deathtouch'])] }; });
      if (NEAR.GUILTFEEDER.test(line) && list.includes(w)) { const o = otherTable(s); if (o && o.zones.graveyard.length) addLife(game, o === game ? 'you' : 'opp', -o.zones.graveyard.length); } // Guiltfeeder (read as it attacks)
      const mg = NEAR.MAGDA_TAP.exec(line); // Magda: attacking Dwarves become tapped
      if (mg) list.filter(a => isA(a, mg[1]) && !stats(a, factsOf(a, defOf)).kw.has('vigilance')).forEach(() => artifactTokens(s, { name: w.name }, 1, 'treasure'));
      if (NEAR.SKYBOON.test(line)) list.filter(a => Object.values(a.counters || {}).some(v => v > 0)).forEach(a => { a.pump = { pow: 0, tou: 0, ...a.pump, kw: [...new Set([...((a.pump && a.pump.kw) || []), 'flying'])] }; }); // Skyboon Evangelist
      const dc = NEAR.DEMON_COVENANT_ATTACK.exec(line); // Demonic Covenant
      if (dc && list.some(a => isA(a, dc[1])) && w.covenantTurn !== s.turn) { w.covenantTurn = s.turn; G.drawCards(s, 1, s !== game); addLife(game, s === game ? 'you' : 'opp', -1); }
      // Stinkdrinker Bandit (read as it attacks): attacking Rogues get +2/+1
      const sb = NEAR.STINKDRINKER.exec(line);
      if (sb) list.filter(a => isA(a, sb[1])).forEach(a => pumpBy(a, Number(sb[2]), Number(sb[3])));
      // Finest Hour: a creature attacking alone in the first combat untaps; one more combat
      if (NEAR.FINEST_HOUR.test(line) && list.length === 1 && s.finestTurn !== s.turn) { s.finestTurn = s.turn; list[0].tapped = false; list[0].tappedFor = null; extraCombat(s); }
      // Altar of the Goyf: a creature attacking alone gets +X/+X for the card types in all graveyards
      if (NEAR.ALTAR_GOYF.test(line) && list.length === 1) { const n = new Set(lastTables.filter(t => t && t.zones).flatMap(t => t.zones.graveyard.flatMap(iid => CARD_TYPE_CHOICES.filter(k => isA(t.cards[iid], k))))).size; pumpBy(list[0], n, n); }
      // Firkraag: Dragons attacking: goad the opponent's best creature
      const fk = NEAR.FIRKRAAG_GOAD.exec(line);
      if (fk && list.some(a => isA(a, fk[1]))) { const o = otherTable(s); const c = o && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) goad(s, c); }
      // Zurzoth: Devils attacking: both players draw, then discard at random
      const zz = NEAR.ZURZOTH_ATTACK.exec(line);
      if (zz && list.some(a => isA(a, zz[1])) && w.zurzothTurn !== s.turn) {
        w.zurzothTurn = s.turn;
        [s, otherTable(s)].filter(t => t && t.zones).forEach(t => { G.drawCards(t, 1, t !== game); const h = t.zones.hand; if (h.length) G.move(t, h[G.randomInt(h.length)], 'graveyard'); });
      }
      // Training: attacking with a stronger creature
      if (/^training$/i.test(line) && list.includes(w) && list.some(a => a !== w && stats(a, factsOf(a, defOf)).pow > stats(w, factsOf(w, defOf)).pow)) G.counter(s, w.iid, '+1/+1', 1, { effect: true });
      // Cybermat (read as it attacks): +X/+0 for attacking artifact creatures
      if (NEAR.CYBERMAT.test(line) && list.includes(w)) pumpBy(w, list.filter(a => isA(a, 'artifact')).length, 0);
      // Clockwork Droid: exerted as it attacks (always): can't be blocked, scry 1, skips its next untap
      if (NEAR.EXERT_UNBLOCKABLE.test(line) && list.includes(w)) { w.pump = { pow: 0, tou: 0, ...w.pump, kw: [...new Set([...((w.pump && w.pump.kw) || []), 'unblockable'])] }; w.skipUntap = true; runEffect(s, 'scry 1', { self: w, defOf }); }
      // Legion's Landing: "When you attack with three or more creatures, transform Legion's Landing."
      if (/^when you attack with three or more creatures, transform .+?\.?$/i.test(line) && list.length >= 3 && !w.flipped) transformNow(s, w, defOf);
      // Duskana: base 2/2 attackers get +3/+3
      if ((m = NEAR.BASE_22_ATTACK.exec(line))) list.filter(a => countOf(s, `creature you control with base power and toughness ${m[1]}/${m[2]}`, a, { defOf }) && (a.faceDown || String(factsOf(a, defOf).power) === m[1] && String(factsOf(a, defOf).toughness) === m[2])).forEach(a => pumpBy(a, Number(m[3]), Number(m[4])));
      // Ugin's Mastery: with total power 6 or more, a face-down creature of yours turns face up
      if ((m = NEAR.BIG_ATTACK_UP.exec(line)) && list.reduce((k, a) => k + Math.max(0, stats(a, factsOf(a, defOf)).pow), 0) >= Number(m[1])) {
        const c = creatures(s, x => x.faceDown && morphCost(x, defOf)).sort((a, b) => cmcOfInst(Object.assign({}, b, { faceDown: false }), defOf) - cmcOfInst(Object.assign({}, a, { faceDown: false }), defOf))[0];
        if (c) turnUp(game, s, c, defOf, mine);
      }
      // Idolized: "Whenever this creature attacks alone, it gets +X/+X until end of turn, where X is the number of nonland permanents you control."
      if ((m = NEAR.ALONE_PUMP.exec(line)) && list.length === 1 && list[0] === w) { const x = countOf(s, m[1], w, { defOf }) || 0; pumpBy(w, x, x); }
      // Duelist's Heritage: your best attacker gains double strike
      if ((m = NEAR.DUELIST.exec(line))) {
        const a = [...list].sort((x, y) => stats(y, factsOf(y, defOf)).pow - stats(x, factsOf(x, defOf)).pow)[0];
        if (a) { a.pump = { pow: 0, tou: 0, ...a.pump, kw: [...new Set([...((a.pump && a.pump.kw) || []), ...kwWords(m[1])])] }; G.log(s, `${w.name}: ${a.name} gains ${m[1]} until end of turn.`); }
      }
      // Curse of Vitality (yours, on the player you attack): you gain 2, and again as an opponent attacking that player
      if ((m = NEAR.VITALITY.exec(line))) runFor(game, s, w, `you gain ${2 * Number(m[1])} life`, 'the enchanted player was attacked', mine, defOf);
      // Ironsoul Enforcer: "Whenever this creature or a commander you control attacks alone, …"
      if ((m = NEAR.ALONE.exec(line)) && list.length === 1 && (list[0] === w || list[0].commander)) fireOn(game, s, w, 'attacked alone', m[1], mine, defOf);
      // Elite Scaleguard: "Whenever a creature you control with a +1/+1 counter on it attacks, …" (each one)
      if ((m = NEAR.COUNTER_ATTACKS.exec(line))) list.filter(a => ((a.counters || {})[m[1].toLowerCase()] || 0) > 0).forEach(a => fireOn(game, s, w, `${a.name} attacked`, m[2], mine, defOf));
      // Neyali: "Whenever one or more tokens you control attack a player, exile the top card of your library. During any turn you attacked with a token, you may
      // play that card." (this turn)
      if ((m = NEAR.TOKENS_ATTACK.exec(line)) && list.some(a => a.token)) fireOn(game, s, w, 'tokens attacked', 'exile the top card of your library. you may play it this turn', mine, defOf);
      // Roar of Resistance: "Whenever one or more creatures attack, you may pay {1}{R}. If you do, creatures attacking your opponents … get +2/+0 until end of turn." (yours)
      if ((m = NEAR.ROAR.exec(line))) {
        const pays = s === game ? !!G.autoPay(JSON.parse(JSON.stringify(s)), m[1]) : affordable(s, m[1], 0);
        if (!pays) continue;
        if (s === game) G.autoPay(s, m[1]); else onOpp(game, () => G.autoPay(s, m[1]));
        list.forEach(a => pumpBy(a, Number(m[2]), Number(m[3])));
        G.log(s, `${w.name}: paid ${m[1]}; attacking creatures get +${m[2]}/+${m[3]} until end of turn.`);
      }
    }
  }
}
function attackWatch(game, s, defOf, ctx, attackers = []) {
  if (attackers.length) s.attackedTurn = s.turn; // Raid: "if you attacked this turn"
  // Windbrisk Heights: "if you attacked with three or more creatures this turn"
  if (attackers.length) s.attackedWith = { turn: s.turn, n: Math.max(attackers.length, s.attackedWith && s.attackedWith.turn === s.turn ? s.attackedWith.n : 0) };
  const list = attackers.filter(a => a && a.zone === 'battlefield');
  const times = attackTriggerTimes(s, defOf);
  // All-Out Assault: "When you next attack this turn, untap each creature you control."
  if (list.length && s.untapAtAttack === s.turn) {
    delete s.untapAtAttack;
    creatures(s).forEach(c => { c.tapped = false; });
    G.log(s, 'Untapped each creature you control (All-Out Assault).');
  }
  if (list.length) nearAttack(game, s, defOf, ctx, list);
  if (list.length) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.RIGHTEOUS_CAUSE.test(l))).forEach(() => addLife(game, t === game ? 'you' : 'opp', list.length))); // Righteous Cause
  if (list.length) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.CALC_LICH.test(l))).forEach(() => addLife(game, s === game ? 'opp' : 'you', -list.length)); // Calculating Lich
  // Norn's Decree (anyone's): attacking a poisoned player draws the attacker a card
  if (list.length && (((s === game ? game.bot && game.bot.s : game) || {}).poison || 0) > 0 && [game, game.bot && game.bot.s].filter(Boolean).some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.NORN_DECREE_ATTACK.test(l))))) G.drawCards(s, 1, s !== game);
  // The defending side's Trouble in Pairs (two or more attackers), Ever-Watching Threshold: a card
  const dfSide = s === game ? game.bot && game.bot.s : game;
  for (const w of list.length && dfSide ? permanents(dfSide) : []) for (const l of oracleLines(w, defOf)) { if ((NEAR.TROUBLE.test(l) && list.length >= 2) || NEAR.THRESHOLD.test(l)) G.drawCards(dfSide, 1, dfSide !== game); }
  // Windreader Sphinx (anyone's): a card for each attacking flier
  const fliers = list.filter(a => stats(a, factsOf(a, defOf)).kw.has('flying')).length;
  if (fliers) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.WINDREADER.test(l))).forEach(() => G.drawCards(t, fliers, t !== game)));
  // Tectonic Giant: attacking, 3 damage to each opponent
  list.filter(a => oracleLines(a, defOf).some(l => NEAR.TECTONIC.test(l))).forEach(a => damagePlayer(game, s === game ? 'opp' : 'you', 3, a.name, defOf));
  // Indulge: each attacker brings a tapped and attacking Citizen
  if (list.length && s.indulgeTurn === s.turn) list.forEach(() => { const tok = G.createToken(s, { id: 'Citizen', name: 'Citizen', typeLine: 'Token Creature — Citizen', custom: true, pt: '1/1', text: '' }, { quiet: true }); if (tok) { tok.tokenColors = ['G', 'W']; tok.tapped = true; tok.attacking = true; } });
  // Kazuul, Tyrant of the Cliffs (the defending side's): an Ogre for each attacker unless its controller pays {3} (Opp pays when it can; you never do)
  const kzSide = s === game ? game.bot && game.bot.s : game;
  for (const w of list.length && kzSide ? permanents(kzSide).filter(w => oracleLines(w, defOf).some(l => NEAR.KAZUUL.test(l))) : []) list.forEach(() => {
    if (s !== game && affordable(s, '{3}', 0)) onOpp(game, () => G.autoPay(s, '{3}'));
    else runEffect(kzSide, 'create a 3/3 red Ogre creature token', { self: w, defOf });
  });
  // Curses of yours (on the opponent): Curse of Predation, Curse of the Forsaken (each attacker), Curse of Chaos (once: loot)
  for (const w of list.length ? permanents(s) : []) {
    for (const line of oracleLines(w, defOf)) {
      const jo = B29.JOLENE_ATTACK.exec(line); // Jolene: the attacking player (its controller) gets a Treasure
      if (jo) artifactTokens(s, { name: w.name, bot: w.bot }, 1, jo[1].toLowerCase());
      const each = B29.CURSE_EACH.exec(line);
      if (each) list.forEach(a => fireOn(game, s, a, `attacked (${w.name})`, each[1].replace(/^put an? \+1\/\+1 counter on it$/i, 'put a +1/+1 counter on this creature').replace(/^its controller gains (\w+) life$/i, 'you gain $1 life'), s === game ? ctx : null, defOf));
      if (B29.CURSE_CHAOS.test(line) && s.zones.hand.length) fireOn(game, s, w, 'attacked', 'discard a card. draw a card', s === game ? ctx : null, defOf);
      if (NEAR.VERBOSITY.test(line)) G.drawCards(s, 2, s !== game); // you draw, and you're the opponent attacking too
      if (NEAR.CURSE_INERTIA.test(line)) { const o = s === game ? game.bot && game.bot.s : game; const c = o && creatures(o, x => !x.tapped).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { c.tapped = true; c.tappedFor = null; } }
      if (NEAR.CURSE_GRAVES.test(line)) runEffect(s, 'create a tapped 2/2 black Zombie creature token', { self: w, defOf });
    }
  }
  // The defending player's watchers. Tomik, Mangara: "Whenever an opponent attacks with creatures, if two or more of those creatures are
  // attacking you and/or planeswalkers you control, …" (all of them are, with two players)
  const d = s === game ? game.bot && game.bot.s : game;
  if (d && list.length) {
    for (const inst of permanents(d)) {
      for (const line of oracleLines(inst, defOf)) {
        const m = /^whenever an opponent attacks with creatures, if (\w+) or more of those creatures are attacking you and\/or planeswalkers you control, (.+)$/i.exec(line);
        if (m && list.length >= toNumber(m[1])) runFor(game, d, inst, m[2].replace(/\bthat opponent loses\b/i, 'each opponent loses'), `${list.length} creatures attacked`, null, defOf);
        // Mirkwood Trapper: "Whenever a player attacks you, target attacking creature gets -2/-0 until end of turn." (the strongest one)
        const tr = MIRKWOOD.exec(line);
        if (tr) {
          const a = [...list].sort((x, y) => stats(y, factsOf(y, defOf)).pow - stats(x, factsOf(x, defOf)).pow)[0];
          pumpBy(a, Number(tr[1]), Number(tr[2]));
          G.log(d, `${inst.name}: ${a.name} gets ${tr[1]}/${tr[2]} until end of turn.`);
        }
      }
    }
  }
  // Ainok Strike Leader: "Whenever you attack with this creature and/or your commander, …"
  for (const inst of list.length ? permanents(s) : []) {
    for (const line of oracleLines(inst, defOf)) {
      const a = AINOK.exec(line);
      if (a && (list.includes(inst) || list.some(c => c.commander))) fireOn(game, s, inst, 'you attacked', a[1], ctx, defOf, times);
    }
  }
  // Frontier Warmonger: "Whenever one or more creatures attack one of your opponents or a planeswalker they control, those creatures gain
  // menace until end of turn." (only your own attack is on your opponent, with two players). Frontline Medic's battalion: "Whenever this
  // creature and at least two other creatures attack, …"
  for (const inst of list.length ? permanents(s) : []) {
    for (const line of oracleLines(inst, defOf)) {
      const w = WARMONGER.exec(line);
      if (w) {
        const kw = kwWords(w[1]);
        list.forEach(a => { a.pump = { pow: 0, tou: 0, ...a.pump, kw: [...new Set([...((a.pump && a.pump.kw) || []), ...kw])] }; });
        G.log(s, `${inst.name}: the attacking creatures gain ${kw.join(', ')} until end of turn.`);
      }
      const b = BATTALION.exec(line);
      if (b && isSelf(b[1], inst) && list.includes(inst) && list.length > toNumber(b[2])) fireOn(game, s, inst, 'battalion', b[3], ctx, defOf, times);
    }
  }
  // Combat Calligrapher: "Whenever a player attacks one of your opponents, that attacking player creates a tapped 2/1 white and black Inkling
  // creature token with flying that's attacking that opponent." (only you attack your opponent here; the other player's Calligrapher would
  // give it to them, but with two players they're the one attacked). Breena: "… if that opponent has more life than another of your
  // opponents, …" (there's no other opponent with two players)
  // Inniaz, the Gale Force: "Whenever three or more creatures you control with flying attack, each player gains control of a nonland permanent
  // of your choice controlled by the player to their right." (two players: your least valuable one for their best one)
  for (const inst of list.length ? permanents(s) : []) {
    const k = oracleLines(inst, defOf).map(l => /^whenever (\w+) or more creatures you control with (\w+) attack, each player gains control of a nonland permanent of your choice controlled by the player to their right\.?$/i.exec(l)).find(Boolean);
    if (!k || list.filter(a => stats(a, factsOf(a, defOf)).kw.has(k[2].toLowerCase())).length < toNumber(k[1])) continue;
    if (!d) continue;
    const worth = c => worthOf(c, defOf);
    const give = permanents(s).filter(c => !G.isLand(c) && !c.attacking && c !== inst).sort((a, b) => worth(a) - worth(b))[0];
    const take = bestOf(permanents(d).filter(c => !G.isLand(c)), defOf);
    if (take) gainControl(d, take.iid, s, defOf);
    if (give) gainControl(s, give.iid, d, defOf);
    G.log(s, `${inst.name}: took ${take ? take.name : 'nothing'}${give ? ` and gave ${give.name}` : ''}.`);
  }
  for (const inst of list.length ? permanents(s) : []) {
    for (const line of oracleLines(inst, defOf)) {
      const m = /^whenever a player attacks one of your opponents, that attacking player creates an? tapped (.+? creature tokens?(?: with [a-z, ]+?)?) that's attacking that opponent\.?$/i.exec(line);
      if (m) fireOn(game, s, inst, 'you attacked', `create a ${m[1]} that's tapped and attacking`, ctx, defOf);
    }
  }
  // Eminence (Sidar Jabari of Zhalfir): "Whenever you attack with one or more Knights, if Sidar Jabari is in the command zone or on the
  // battlefield, …" — from the command zone here (on the battlefield the loop below fires it).
  for (const inst of list.length ? (s.zones.command || []).map(iid => s.cards[iid]).filter(Boolean) : []) {
    for (const line of oracleLines(inst, defOf)) {
      const m = EMINENCE_ATTACK.exec(line);
      if (m && list.some(a => isA(a, m[1]))) fireOn(game, s, inst, 'eminence', m[2], ctx, defOf, times);
    }
  }
  for (const inst of permanents(s)) {
    for (const line of oracleLines(inst, defOf)) {
      let m = /^whenever you attack, (?:you may )?(.+)$/i.exec(line);
      if (m) { fireOn(game, s, inst, 'you attacked', m[1], ctx, defOf, times); continue; }
      // Love on the Battlefield: "Whenever you attack with exactly two creatures, those creatures gain first strike until end
      // of turn, then draw a card. Whenever either of those creatures deals combat damage to a player this combat, put a
      // +1/+1 counter on it." (the second part rides on them as a pump line until the turn ends)
      m = /^whenever you attack with exactly (\w+) creatures, those creatures gain (.+?) until end of turn(?:, then (.+?))?(?:\. whenever either of those creatures deals combat damage to a player this combat, (.+?))?\.?$/i.exec(line);
      if (m) {
        if (list.length !== toNumber(m[1])) continue;
        const kw = kwWords(m[2]);
        for (const a of list) {
          a.pump = { pow: 0, tou: 0, ...a.pump, kw: [...new Set([...((a.pump && a.pump.kw) || []), ...kw])] };
          if (m[4]) a.pump.lines = [...(a.pump.lines || []), `Whenever this creature deals combat damage to a player, ${m[4]}.`];
        }
        G.log(s, `${inst.name}: ${list.map(a => a.name).join(' and ')} gain ${kw.join(', ')} until end of turn.`);
        if (m[3]) fireOn(game, s, inst, `you attacked with ${list.length}`, m[3], ctx, defOf);
        continue;
      }
      // Firemane Commando: "Whenever you attack with two or more creatures, draw a card." Master's Guidance: "… two or more legendary
      // creatures, …"; Spinneret and Spiderling: "… two or more Spiders, …"
      m = /^whenever you attack with (two|three|four|five|\d+) or more ([a-z ]+?), (?:you may )?(.+)$/i.exec(line);
      if (m) { if (list.filter(a => isA(a, singular(m[2]))).length >= toNumber(m[1])) fireOn(game, s, inst, `you attacked with ${list.length}`, m[3], ctx, defOf, times); continue; }
      // Archnemesis (on the opponent you attack): "Whenever you attack enchanted player, that player loses 2 life. You draw a card and gain 2 life."
      m = /^whenever you attack enchanted player, (.+)$/i.exec(line);
      if (m) { if (inst.enchantPlayer && list.length) fireOn(game, s, inst, 'you attacked the enchanted player', m[1], ctx, defOf); continue; }
      // W'Kabi: "Whenever you attack with your commander, if you control an artifact with mana value 4 or greater, create …"
      m = /^whenever you attack with your commander, (?!if this card is in your graveyard)(?:you may )?(.+)$/i.exec(line);
      if (m) { if (list.some(a => a.commander)) fireOn(game, s, inst, 'you attacked with your commander', m[1], ctx, defOf, times); continue; }
      // Tome of Legends: "Whenever your commander enters or attacks, …"
      m = /^whenever your commander (?:enters or )?attacks, (?:you may )?(.+)$/i.exec(line);
      if (m) { list.filter(a => a.commander).forEach(a => fireOn(game, s, inst, `${a.name} attacked`, m[1], ctx, defOf, times)); continue; }
      m = /^whenever one or more (.+?) you control attack, (?:you may )?(.+)$/i.exec(line);
      if (m) {
        const them = list.filter(a => isA(a, m[1]));
        const n = them.length;
        const power = them.reduce((k, a) => k + Math.max(0, stats(a, factsOf(a, defOf)).pow), 0); // Vulpine Harvester: "their total power"
        // Angelic Guardian: "they gain indestructible until end of turn" (the attackers)
        const gain = THEY_GAIN.exec(m[2].trim());
        if (gain && n) {
          for (let k = 0; k < times; k++) them.forEach(a => { a.pump = { pow: 0, tou: 0, ...a.pump, kw: [...new Set([...((a.pump && a.pump.kw) || []), ...kwWords(gain[1])])] }; });
          G.log(s, `${inst.name}: the attacking ${m[1]} gain ${gain[1]} until end of turn.`);
          continue;
        }
        // Amazing Alliance: "Whenever you attack with one or more legendary creatures, you gain that much life." (one for each)
        if (n) fireOn(game, s, inst, `${n} ${m[1]} attacked`, m[2].replace(/\bthat (?:many|much)\b/gi, String(n)).replace(/\btheir total power\b/gi, String(power)), ctx, defOf, times);
        continue;
      }
      m = ATTACK_WATCH.exec(line);
      if (!m || !/you control/i.test(line.split(',')[0])) continue;
      for (const a of list) {
        if (!watched(m, inst, a, defOf)) continue;
        fireOn(game, s, subjectOf(m[8], inst, a), `${a.name} attacked (${inst.name})`, m[8], ctx, defOf, times);
      }
    }
  }
}

// Blockers were declared on table s: "Whenever a creature you control with defender blocks, …"
// (Perimeter Captain), once for each one. blockers: the blocking creatures.
function blockWatch(game, s, defOf, ctx, blockers = []) {
  blockers.forEach(b => cadetsSwap(s, b, defOf, game));
  const list = [...new Set(blockers)].filter(b => b && b.zone === 'battlefield');
  // Noxious Assault (the attacking side's, this turn): each blocker poisons its controller
  const atk = s === game ? game.bot && game.bot.s : game;
  if (atk && atk.noxiousTurn === atk.turn && list.length) addPoison(s, list.length);
  // Ichorclaw Myr: blocked (read as any block this combat): +2/+2
  if (atk && list.length) creatures(atk, x => x.attacking).forEach(x => { const ic = oracleLines(x, defOf).map(l => NEAR.ICHORCLAW.exec(l)).find(Boolean); if (ic) pumpBy(x, Number(ic[1]), Number(ic[2])); });
  // Gorgon Recluse blocking: the best nonblack attacker it faces is destroyed
  if (atk && list.some(b => oracleLines(b, defOf).some(l => NEAR.GORGON_RECLUSE.test(l)))) { const c = creatures(atk, x => x.attacking && !colorsOfInst(x, defOf).includes('B') && !stats(x, factsOf(x, defOf)).kw.has('indestructible')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(atk, c.iid, c.commander ? 'command' : 'graveyard'); }
  // Benefactor's Draught (the attacking side's): each block draws it a card
  const drSide = s === game ? game.bot && game.bot.s : game;
  if (drSide && drSide.draughtTurn === drSide.turn && list.length) G.drawCards(drSide, list.length, drSide !== game);
  // Battle Strain (either side's): "Whenever a creature blocks, this enchantment deals 1 damage to that creature's controller."
  for (const w of list.length ? [game, game.bot && game.bot.s].filter(Boolean).flatMap(permanents) : []) {
    const bs = oracleLines(w, defOf).map(l => VAMP.BATTLE_STRAIN.exec(l)).find(Boolean);
    if (bs) list.forEach(() => damagePlayer(game, isOpps(game, s) ? 'opp' : 'you', toNumber(bs[1]) || 0, w.name, defOf));
  }
  for (const inst of permanents(s)) {
    for (const line of oracleLines(inst, defOf)) {
      const m = BLOCK_WATCH.exec(line);
      if (!m || !/you control/i.test(line.split(',')[0])) continue;
      for (const b of list) {
        if (!watched(m, inst, b, defOf)) continue;
        fireOn(game, s, subjectOf(m[8], inst, b), `${b.name} blocked (${inst.name})`, m[8], ctx, defOf);
      }
    }
  }
}

// "When this creature dies, create a 2/1 black Cat creature token." (older wording: "is put into
// a graveyard from play / the battlefield"). s: the table it died on. Tokens are made on either
// table; other effects run on yours (ctx) and on Opp's (game, when s is Opp's table), and what's
// left is logged to do by hand.
// Unstoppable Slasher: "When this creature dies, if it had no counters on it, return it to the
// battlefield tapped under its owner's control with two stun counters on it."
const RETURN_STUNNED = /^if it had no counters on it, return it to the battlefield( tapped)? under its owner's control(?: with (\w+) ([\w+/-]+) counters? on it)?\.?$/i;
// What follows "if …, ": as written, or without its "you may" when only that can be done (Land Tax's search).
const ifRest = (rest, ctx) => {
  const bare = /^you may (?!pay\b)(.+)$/i.exec(rest);
  return bare && !canRunAll(rest, ctx) && canRunAll(bare[1], ctx) ? bare[1] : rest;
};
const turnStamp = game => `${game.turn}/${game.bot ? game.bot.s.turn : 0}`;
// Casts card c of table g without paying its mana cost: yours resolve through app.js (hooks.cast), Opp's instants and sorceries here.
function castFree(g, c, ctx, defOf) {
  c.freeCast = true;
  c.xValue = 0;
  const game = gameOf(g, ctx);
  G.move(g, c.iid, 'battlefield', { cast: true });
  // Yours resolve through app.js's cast hook; with none (automatic games), here like Opp's.
  if (game && (isOpps(game, g) || !G.hooks.cast) && c.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))) {
    // A modal spell (Special Move, Perplexing Test): Opp picks its modes.
    const modes = spellModes(c, defOf);
    if (modes) autoModes(g, modes.modes, modes.pick, oppCtx(game, c, defOf)).forEach(mode => runFor(game, g, c, mode, 'resolved', null, defOf));
    else runFor(game, g, c, spellText(c, defOf), 'resolved', null, defOf);
    if (c.zone === 'battlefield') G.move(g, c.iid, 'graveyard');
  }
  G.log(g, `Cast ${c.name} without paying its mana cost.`);
}
// Table toS gains control of fromS's permanent (Aminatou, Inniaz): it moves across as it is, without entering again.
function gainControl(fromS, iid, toS, defOf) {
  const was = fromS.cards[iid];
  if (!was || was.zone !== 'battlefield') return null;
  const keep = { tapped: was.tapped, counters: { ...was.counters } };
  const c = takeCard(fromS, iid, toS, 'exile', { quiet: true, defOf });
  toS.zones.exile.splice(toS.zones.exile.indexOf(c.iid), 1);
  c.zone = 'battlefield';
  toS.zones.battlefield.push(c.iid);
  Object.assign(c, keep);
  c.enteredTurn = toS.turn;
  G.place(toS, c);
  toS.lastStolen = c.iid; // Thieving Skydiver
  return c;
}
// Colorless cards: Equipment and Eldrazi lines read as other ones (before plainLine's own rewrites)
const SKIP_LINES = typeof SkipLines !== 'undefined' ? SkipLines : require('./skip-lines.js'); // the lists live in skip-lines.js
const AC_SKIP = SKIP_LINES.AC_SKIP;
// Colorless artifacts and spells: exact lines not applied (they do nothing here). Exact text only, so no other card is touched.
const OA_SKIP = new Set(SKIP_LINES.OA_SKIP);
const OA_SKIP_SPELL = new Set(SKIP_LINES.OA_SKIP_SPELL);
// Whole lines read as simpler ones, or switched off: the table lives in wp-lines.js (one entry per line).
const WP_LINES = typeof WpLines !== 'undefined' ? WpLines : require('./wp-lines.js');
const wpLine = l => { const k = String(l).trim(); return Object.prototype.hasOwnProperty.call(WP_LINES, k) ? WP_LINES[k] : l; };
// The card's lines that the simulator plays as simpler ones (WP_LINES), for the card preview: [{ line, playsAs }];
// playsAs is null when the line isn't used at all (switched off or dropped).
function approximations(oracle) {
  const out = [];
  for (const raw of String(oracle || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const bare = line.replace(/^[^:]{1,60}: (?=\S)/, ''); // a face's "Name: " prefix on two-faced cards
    const k = [line, bare].flatMap(x => [x, x.replace(/ \([^)]*\)/g, '').trim()]).find(x => Object.prototype.hasOwnProperty.call(WP_LINES, x));
    if (k === undefined) continue;
    const v = WP_LINES[k];
    out.push({ line: k, playsAs: !v || /^(?:(?:[IVX]+, )*[IVX]+ — |[+−-]?\d+: |• )?(?:This ability is never activated|Nothing happens here)\.$/.test(v) ? null : v });
  }
  return out;
}
const equitLines = l => equitLines0(wpLine(l));
const equitLines0 = l => (OA_SKIP_SPELL.has(String(l).trim()) ? (/^\s*•.*\.\s*$/.test(l) ? '• Nothing happens here.' : 'Nothing happens here.') : OA_SKIP.has(String(l).trim()) || AC_SKIP.some(p => String(l).toLowerCase().startsWith(p)) ? 'This ability is never activated.' : equipText(l))
  // Colorless spells: whole lines
  .replace(/^Search your library for a basic land card\. If this spell was kicked, instead search your library for a basic land card and a Shrine card\. Reveal those cards, put them into your hand, then shuffle\.$/i, 'Search your library for a basic land card, reveal it, put it into your hand, then shuffle.') // Aang's Journey (no Shrine)
  .replace(/^Counter target spell unless its controller pays \{1\}\. You create a 1\/1 colorless Eldrazi Scion creature token\. It has "Sacrifice this token: Add \{C\}\."$/i, 'Counter target spell unless its controller pays {1}.') // Abstruse Interference (no Scion)
  .replace(/^Target opponent exiles a card from their graveyard\. You create a 1\/1 colorless Eldrazi Scion creature token\. It has "Sacrifice this token: Add \{C\}\."$/i, 'Grave birthing.')
  .replace(/^(Counter target creature spell with mana value 4 or less\.) If that spell is countered this way, exile it instead of putting it into its owner's graveyard\.$/i, '$1') // Horribly Awry
  .replace(/^Serpentine Spike deals 2 damage to target creature, 3 damage to another target creature, and 4 damage to a third target creature\..*$/i, 'Serpentine spike.')
  // Colorless artifacts: mana abilities with costs that aren't just {T} (sacrifice, life, counters, discarding your hand)
  .replace(/^((?:\{[^}]+\}, )*(?:\{T\}, )?(?:Discard your hand, )?(?:Sacrifice (?:this artifact|a creature|[A-Z][^:,]+?)|Pay \d+ life|Remove (?:a|two|any number of) [a-z]+ counters? from this artifact)(?:, Sacrifice this artifact)?): Add (\{[WUBRGC]\}(?:\{[WUBRGC]\})*|one mana of any color|two mana of any one color|three mana of any one color|two mana in any combination of colors|two mana of different colors|\{[WUBRG]\}, \{[WUBRG]\}, or \{[WUBRG]\}|(?:\{[WUBRG]\}), then add an additional (?:\{[WUBRG]\}) for each charge counter removed this way)\.((?: Draw a card(?: at the beginning of the next turn's upkeep)?\.)?)(?: Activate only as an instant\.)?$/i,
    (all, cost, what, draw) => `${cost}: This artifact makes ${what.replace(/, then add an additional \{[WUBRG]\} for each charge counter removed this way/i, ' per counter')}.${draw ? ' Draw a card.' : ''}`) // Chromatic Star, the Eggs, LED, Transmogrant Altar, the Batteries, Ramos's parts…
  .replace(/^\{1\}, Exile this card from your graveyard: Add one mana of any color\.$/i, 'This ability is never activated.') // Jack-o'-Lantern (from the graveyard: not offered)
  .replace(/^(\{2\}, \{T\}): Add one mana of any color\. Put a brick counter on this artifact\.$/i, '$1: This artifact makes one mana of any color. Put a brick counter on this artifact.') // Pyramid of the Pantheon
  .replace(/^\{T\}: Add two mana in any combination of colors\. Spend this mana only to cast .+$/i, '{T}: Add two mana of any one color.') // Interdimensional Web Watch, Altar of the Lost (any use)
  .replace(/^\{T\}: Add \{C\} for each artifact you control named Powerstone Shard\.$/i, '{T}: This artifact makes a {C} per Powerstone Shard.')
  // Colorless artifact creatures
  .replace(/^Whenever The Grim Captain attacks, each opponent sacrifices a nonland permanent of their choice\. Then you may put .+$/i, 'Whenever this creature attacks, each opponent sacrifices a nonland permanent.') // (no crafted card back)
  .replace(/^\{(\d)\}: Add one mana of any color\.(?: This creature becomes that color until end of turn\.)?(?: Activate only once each turn\.)?$/i, '{$1}: This creature makes one of any color.') // the Scarecrows, Prismite
  .replace(/^(\{\d\}, )?\{Q\}: Add one mana of any color\.$/i, '{2}: This creature makes one of any color.') // Pili-Pala (no untap symbol here)
  .replace(/^(\{\d\}, )?Sacrifice this creature: Add ((?:\{[WUBRG]\})+)\.$/i, '$1Sacrifice this creature: This creature makes $2.') // the Attendants, Coal Golem, Composite Golem
  .replace(/^\{T\}, Discard your hand, Sacrifice this creature: Add three mana of any one color\. Activate only as an instant\.$/i, '{T}, Sacrifice this creature: Diamond Lion pays out.')
  .replace(/^\{4\}, \{T\}: Add \{W\}\{U\}\{B\}\{R\}\{G\}\. When you next cast a spell this turn, .+$/i, '{4}, {T}: Add {W}{U}{B}{R}{G}.') // Codie (no rider)
  .replace(/^\{T\}: Reveal any number of artifact cards in your hand\. Add \{C\}\{C\} for each card revealed this way\.$/i, '{T}: Metalworker reveals artifacts.')
  .replace(/^(\{10\}, Sacrifice this creature): It deals 3 damage to any target\. Target player draws three cards and gains 3 life\. This ability costs .+$/i, '$1: Survey mechan.') // (no discount)
  .replace(/^When you cast this spell and whenever this creature attacks, destroy up to one target nonland permanent\. Its controller creates a tapped Powerstone token\.$/i, 'Whenever this creature attacks, leveler destroys.') // Cityscape Leveler (not when cast)
  .replace(/^If (?:Blightsteel|Darksteel) Colossus would be put into a graveyard from anywhere, reveal .+ and shuffle it into its owner's library instead\.$/i, 'Shuffle colossus back.') // (cardMoved)
  .replace(/^\{5\}: If this land isn't a creature, it becomes a 2\/4 Wizard creature with ".+" It's still a land\.$/i, '{5}: This land animates 2/4 wizard - forever.') // Great Hall of the Biblioplex (no trigger)
  .replace(/^(\{1\}, \{T\}, Sacrifice a creature): Put a soul counter on this land\. Then if there are three or more soul counters on it, remove those counters, transform it, then untap it\. (Activate only as a sorcery\.)$/i, '$1: Hostile hostel. $2')
  .replace(/^When this land enters, you may look at the top five cards of your library\. If you do, reveal up to one basic land card from among them, then put that card on top of your library and the rest on the bottom in any order\.$/i, 'When this land enters, fertile thicket.')
  .replace(/^(\{3\}, \{T\}): Choose target permanent you control\. Draw a card, then another player of your choice may gain control of that permanent\. (Activate only as a sorcery\.)$/i, '$1: Stardew valley. $2')
  .replace(/^(\{2\}): This land becomes a (\d+)\/(\d+) (\w+) creature until end of turn\. It's still a Cave land\. Activate only if (.+)$/i, '$1: This land animates $2/$3 $4 -. Activate only if $5') // Cavernous Maw
  .replace(/^(\{2\}, \{T\}): Look at the top card of your library\. If it's an instant or sorcery card, you may reveal it and put it into your hand\. If you don't put the card into your hand, you may put it into your graveyard\. (Activate only if .+)$/i, '$1: Top card to hand if instant or sorcery. $2') // The Biblioplex
  .replace(/^\{T\}: Target creature loses banding and all "bands with other" abilities until end of turn\. Activate only during any upkeep step\.$/i, 'This ability is never activated.') // Tolaria
  .replace(/^\{T\}: Prevent the next 1 damage that would be dealt to target creature this turn\.$/i, '{T}: Oasis shields your best creature.') // Oasis
  .replace(/^Whenever this land (?:attacks|becomes tapped), it deals 2 damage to you and each creature you control\.$/i, "Whenever this land becomes tapped, sorrow's path hurts you.")
  .replace(/^(\{T\}, Remove an? (?:depletion|charge) counter from this land): Add ((?:\{[WUBRG]\})+)\.(?: If there are no depletion counters on this land, sacrifice it\.)?$/i, '$1: This land makes $2.') // Sandstone Needle & co (refreshGrants sacrifices them)
  .replace(/^(\{T\}, Sacrifice this land): Add ((?:\{[WUBRG]\}){2})\.$/i, '$1: This land makes $2.') // Ancient Spring & co
  .replace(/^(\{\d\}, \{T\}): Add (\{[WUBRG]\}), (\{[WUBRG]\}), or (\{[WUBRG]\})\.$/i, '$1: This land makes $2 or $3 or $4.') // Crypt of the Eternals
  .replace(/^(\{\d\}, \{T\}): Add (\{[WUBRG]\}) or (\{[WUBRG]\})\.$/i, '$1: This land makes $2 or $3.') // Castle Sengir & co
  .replace(/^\{T\}: Add two mana of the chosen color\. Spend this mana only to activate abilities of land sources\.$/i, '{T}: Add two mana of any one color.') // Sunken Citadel (any color, any use)
  .replace(/^(\{T\}, Remove a charge counter from this land): Add two mana of any one color\. Spend this mana only to cast kicked spells\.$/i, '$1: This land makes two of one color.') // Throne of Makindi
  .replace(/^\{1\}, \{T\}: Add two mana in any combination of colors\. Spend this mana only to cast spells that aren't from your starting deck\.$/i, '{1}, {T}: This land makes two of one color.') // The Mystical Archive
  .replace(/^(\{1\}, \{T\}: Add one mana of any color\.) If that mana is spent on a multicolored creature spell, .+$/i, '$1') // Guildmages' Forum
  .replace(/^\{T\}: Choose a color of a permanent you control\. Add one mana of that color\.$/i, '{T}: Add one mana of any color.') // Meteor Crater
  .replace(/^\{T\}: Choose a color\. Add one mana of that color unless any player pays \{1\}\. Activate only as an instant\.$/i, '{T}: Add one mana of any color.') // Rhystic Cave (no one pays)
  .replace(/^\{T\}: Add one mana of a chosen color\.$/i, '{T}: Add one mana of any color.') // Desert Cenote
  .replace(/^\{T\}: Add one mana of the chosen color\.$/i, '{T}: Add one mana of any color.') // Forsaken Crossroads
  .replace(/^\{T\}: Add to your mana pool one mana of the color last chosen\. Then choose a random color\.$/i, '{T}: Add one mana of any color.') // Gem Bazaar
  .replace(/^(\{1\}, \{T\}): For each color among monocolored permanents you control, add one mana of that color\.$/i, '$1: Tarnation Vista makes mana.')
  .replace(/^\{T\}, Remove an eon counter from this land and return it to its owner's hand: Take an extra turn after this one\.$/i, '{T}: Magosi takes an extra turn.')
  .replace(/^(\{W\}\{W\}\{B\}, \{T\}), Sacrifice this land and a creature you control: (.+)$/i, '$1, Sacrifice this land: Starnheim sacrifices a creature. $2')
  .replace(/^(\{2\}\{B\}\{B\}, \{T\}), Sacrifice all lands you control: (.+)$/i, '$1: Sacrifice all your lands. $2') // Tomb of Urami
  .replace(/^(I{1,3}V?|IV|V) — Mega Flare — /, '$1 — ') // Summon: Bahamut
  .replace(/^ingest$/i, "Whenever this creature deals combat damage to a player, it ingests.")
  .replace(/^when you cast or cycle (?:[^,]+|this card), (create .+)$/i, 'When you cast this spell, $1') // Drownyard Lurker, Warped Tusker (not when cycled)
  .replace(/^when you cast this spell and when this creature dies, (create .+)$/i, 'When this creature dies, $1') // Eldrazi Repurposer (not when cast)
  .replace(/^flying, protection from spells and from permanents that were cast this turn$/i, 'Flying') // Emrakul, the World Anew (no protection)
  .replace(/^flying, protection from spells that are one or more colors, annihilator 6$/i, 'Flying, annihilator 6') // Emrakul, the Aeons Torn (no protection)
  .replace(/^exile any number of historic cards from your graveyard with total mana value 30 or greater: you get an emblem with .+$/i, 'This ability is never activated.') // The Capitoline Triad
  .replace(/^\{20\}: cast any number of eldrazi spells from among cards you own outside the game without paying their mana costs\.?$/i, 'This ability is never activated.') // Spawnsire of Ulamog
  .replace(/^(\{2\}\{R\}), sacrifice another colorless creature: this creature deals damage equal to the sacrificed creature's power to any target\.?$/i, '$1: Barrage Tyrant flings a colorless creature.')
  .replace(/^(\{3\}\{C\}), exile a creature card from your graveyard: target opponent loses life equal to the exiled card's power\.?$/i, '$1: Dread Defiler drains.')
  .replace(/^(\{\d+\}), exile tatsumasa: create a 5\/5 blue dragon spirit creature token with flying\. return tatsumasa to the battlefield under its owner's control when that token dies\.?$/i, '$1, Exile this artifact: Create a 5/5 blue Dragon Spirit creature token with flying.'); // (it doesn't come back)
// Cards exiled with src (Nautiloid Ship, Unlicensed Hearse, Karn Liberated): c.exiledRef = { side, iid } on either table. Returns [{ t, c }].
const exiledByRef = src => (src ? lastTables.filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c && x.c.exiledRef && x.c.exiledRef.iid === src.iid && lastTables.some(t => t && t.cards && t.cards[src.iid] === src && roleOf(t) === x.c.exiledRef.side)) : []);
const isPermanentCard = c => /\b(artifact|creature|enchantment|land|planeswalker|battle)\b/i.test(front(c.typeLine || ''));
const worthOf = (c, defOf) => (G.isCreature(c) ? value(stats(c, factsOf(c, defOf))) : cmcOfInst(c, defOf));
const bestOf = (list, defOf) => [...list].sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
// Void Winnower (on t's side): "Your opponents can't cast spells with even mana values." / "… can't block with creatures with even mana values."
const WINNOW_CAST = /^your opponents can't cast spells with even mana values\.?$/i;
const WINNOW_BLOCK = /^your opponents can't block with creatures with even mana values\.?$/i;
const winnows = (t, re, defOf) => !!t && permanents(t).some(w => oracleLines(w, defOf).some(l => re.test(l)));
// Grand Abolisher: "During your turn, your opponents can't cast spells or activate abilities of artifacts, creatures, or enchantments."
// Drannith Magistrate: "Your opponents can't cast spells from anywhere other than their hands." Silence: "… can't cast spells this turn." (cantCast)
// Yours stop Opp; Opp's don't stop you (but Opp's Silence does).
const ABOLISHER = /^(?:during your turn, your opponents can't cast spells(?: or activate abilities of artifacts, creatures, or enchantments)?|your opponents can't cast spells during your turn)\.?$/i; // Dragonlord Dromoka too
const HAND_ONLY = /^your opponents can't cast spells from anywhere other than their hands\.?$/i;
const GRAVE_LOCK = /^permanent cards in graveyards can't enter the battlefield\.?$/i; // Soulless Jailer (refreshGrants)
const NO_GRAVE_CAST = /^players can't cast noncreature spells from graveyards or exile\.?$/i;
const KW_LOST = /^creatures your opponents control lose (\w+) and can't have or gain \1\.?$/i; // Archetype of Imagination (refreshGrants)
const ALL_ISLANDS = /^all lands are islands in addition to their other types\.?$/i; // Stormtide Leviathan (refreshGrants)
const ALL_BASICS = /^lands you control are every basic land type in addition to their other types\.?$/i; // Prismatic Omen (refreshGrants)
const ALL_FORESTS = /^each land is a forest in addition to its other land types\.?$/i; // Yavimaya, Cradle of Growth (refreshGrants)
const GROUNDED = /^creatures without (\w+) or (\w+) can't attack\.?$/i;
const SEARCH_TOP = /^if an opponent would search a library, that player searches the top four cards of that library instead\.?$/i; // Aven Mindcensor
const SEARCH_WATCH = /^whenever an opponent searches their library, (?:you may )?(.+)$/i; // Archivist of Oghma
const DRAW_CAP = /^each opponent can't draw more than one card each turn\.?$/i; // Narset (refreshGrants)
const OPPS_ENTER_TAPPED = /^((?:artifacts|creatures|nonbasic lands)(?:(?:,\s*(?:and\s+)?|\s+and\s+)(?:artifacts|creatures|nonbasic lands))*) your opponents control enter tapped\.?$/i; // refreshGrants
// Hope of Ghirapur: game.lockNoncreature (no noncreature spells until your next turn)
const oppMayCast = (game, defOf, zone, inst = null) => !game.bot.s.cantCast && !(inst && permanents(game).some(w => w.chosenName && w.chosenName === inst.name && oracleLines(w, defOf).some(l => NEAR.ERASURE_BAN.test(l)))) && !(inst && permanents(game).some(w => w.chosenName && w.chosenName === inst.name && oracleLines(w, defOf).some(l => NEAR.ALHAMMARRET_BAN.test(l)))) && !(inst && G.isCreature(inst) && colorsOfInst(inst, defOf).includes('U') && permanents(game).some(w => oracleLines(w, defOf).some(l => NEAR.LLAWAN_BAN.test(l)))) && !(game.lockNoncreature && inst && !G.isCreature(inst) && !G.isLand(inst)) && !(!game.offTurn && winnows(game, ABOLISHER, defOf)) && !(!game.offTurn && permanents(game).some(w => w.attachedTo && oracleLines(w, defOf).some(l => NEAR.FLAIL.test(l)))) && !(inst && [game, game.bot.s].some(t => permanents(t).some(w => w.chosenCardType && isA(inst, w.chosenCardType) && oracleLines(w, defOf).some(l => NEAR.ARCHON_BAN.test(l))))) && !(zone !== 'hand' && winnows(game, HAND_ONLY, defOf))
  && !(inst && !G.isLand(inst) && cmcOfInst(inst, defOf) <= briselaCap(game, defOf))
  && !(inst && game.lockCreatures != null && game.turn <= game.lockCreatures && (G.isCreature(inst) || isPlaneswalker(inst))) // Single Combat
  && !(inst && G.isCreature(inst) && [game, game.bot.s].some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.AETHER_STORM.test(l))))) // Aether Storm
  && !(inst && !G.isCreature(inst) && !G.isLand(inst) && permanents(game).some(w => oracleLines(w, defOf).some(l => NEAR.LAVINIA_TAX.test(l))) && cmcOfInst(inst, defOf) > permanents(game.bot.s).filter(G.isLand).length); // Lavinia
// Brisela, Voice of Nightmares (yours): "Your opponents can't cast spells with mana value 3 or less." (0: none)
const briselaCap = (game, defOf) => Math.max(0, ...permanents(game).flatMap(c => oracleLines(c, defOf).map(l => NEAR.BRISELA.exec(l)).filter(Boolean).map(m => Number(m[1]))));
// The 6–15-cards-left precons' deaths (NEAR): Diabolic Servitude's creature, Brisela's halves, Breathkeeper Seraph's pair.
function nearDied(s, inst, defOf, info = {}) {
  if (inst.cryptekTurn === s.turn && s.cards[inst.iid] && s.cards[inst.iid].zone === 'graveyard') { delete inst.cryptekTurn; G.move(s, inst.iid, 'battlefield', { put: true }); inst.tapped = true; } // Cryptek
  // Yuna, Grand Summoner: another permanent of yours with counters died: that many +1/+1 counters on your best creature
  const yc = Object.values(info.counters || {}).reduce((k, v) => k + Math.max(0, v || 0), 0);
  if (yc) permanents(s).filter(w => w !== inst && oracleLines(w, defOf).some(l => /^whenever another permanent you control is put into a graveyard from the battlefield, if it had one or more counters on it, you may put that number of \+1\/\+1 counters on target creature\.?$/i.test(l))).forEach(() => { const c = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.counter(s, c.iid, '+1/+1', yc, { effect: true }); });
  // Syrix: another Phoenix of yours died, so Syrix can be cast from your graveyard this turn
  if (G.isCreature(inst) && isA(inst, 'phoenix')) s.zones.graveyard.map(iid => s.cards[iid]).filter(c => c !== inst && oracleLines(c, defOf).some(l => /^whenever another phoenix you control dies, you may cast this card from your graveyard\.?$/i.test(l))).forEach(c => { c.graveOkTurn = s.turn; });
  // Athreos, Shroud-Veiled: a creature with a coin counter on it comes back under Athreos's controller
  if (G.isCreature(inst) && !inst.token && ((info.counters || {}).coin || 0) > 0 && s.cards[inst.iid] && s.cards[inst.iid].zone === 'graveyard') {
    const t = lastTables.find(x => x && x.zones && permanents(x).some(w => oracleLines(w, defOf).some(l => NEAR.ATHREOS_COIN.test(l))));
    if (t === s) G.move(s, inst.iid, 'battlefield', { put: true });
    else if (t) { const c = takeCard(s, inst.iid, t, 'exile', { quiet: true, defOf }); if (c) G.move(t, c.iid, 'battlefield', { put: true }); }
  }
  if (G.isCreature(inst) && !inst.token && s.cards[inst.iid] && s.cards[inst.iid].zone === 'graveyard' && isA(inst, 'warlock') && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.LORCAN_EXILE.test(l)))) G.move(s, inst.iid, 'exile'); // Lorcan's Warlocks
  if (oracleLines(inst, defOf).some(l => NEAR.MAVERICK.test(l))) runEffect(s, 'proliferate', { defOf }); // Park Heights Maverick
  if (inst.reincarnate === s.turn) { delete inst.reincarnate; const back = s.zones.graveyard.map(iid => s.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (back) G.move(s, back.iid, 'battlefield', { put: true }); } // Reincarnation
  if (G.isCreature(inst) && !inst.token && s.cards[inst.iid] && s.cards[inst.iid].zone === 'graveyard') {
    const game = lastTables.find(t => t && t.bot);
    const o = game && (s === game ? game.bot && game.bot.s : game);
    // Ravenous Slime (the other side's): exiled instead, counters for its power
    const slime = o && permanents(o).find(w => oracleLines(w, defOf).some(l => NEAR.RAVENOUS_SLIME.test(l)));
    if (slime) { G.move(s, inst.iid, 'exile'); const p = Math.max(0, num(factsOf(inst, defOf).power)); if (p) G.counter(o, slime.iid, '+1/+1', p, { effect: true }); }
    // Rayami (anyone's): exiled with a blood counter instead
    else if ([s, o].filter(Boolean).some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.RAYAMI_EXILE.test(l))))) { G.move(s, inst.iid, 'exile'); G.counter(s, inst.iid, 'blood', 1); }
    // Boneyard Scourge (in your graveyard): your Dragon died: back for {1}{B} if you can pay
    for (const bs of s.zones.graveyard.map(iid => s.cards[iid]).filter(c => c !== inst)) {
      const b = oracleLines(bs, defOf).map(l => NEAR.BONEYARD_SCOURGE.exec(l)).find(Boolean);
      if (!b || !isA(inst, b[1]) || !game) continue;
      const opp = s !== game;
      if (!(opp ? affordable(s, b[2], 0) : G.autoPay(JSON.parse(JSON.stringify(s)), b[2]))) continue;
      if (opp) onOpp(game, () => G.autoPay(s, b[2])); else G.autoPay(s, b[2]);
      G.move(s, bs.iid, 'battlefield', { put: true });
    }
  }
  if (G.isCreature(inst)) {
    const ctxS = { defOf };
    permanents(s).forEach(w => {
      for (const l of oracleLines(w, defOf)) {
        const mc = NEAR.MILLICENT.exec(l); // Millicent: a nontoken Spirit of yours died
        if (mc && w !== inst && !inst.token && isA(inst, mc[1])) runEffect(s, mc[2], { ...ctxS, self: w });
        const fs = NEAR.FIELD_SOULS.exec(l); // Field of Souls
        if (fs && !inst.token) runEffect(s, fs[1], { ...ctxS, self: w });
        const bu = NEAR.BUNREI.exec(l); // Promise of Bunrei: sacrificed for four Spirits
        if (bu && w.zone === 'battlefield') { G.move(s, w.iid, 'graveyard'); runEffect(s, bu[1], { ...ctxS, self: w }); }
      }
    });
    // Infested Thrinax: Saprolings for its power this turn
    if (s.thrinaxTurn === s.turn && !inst.token) { const n = Math.max(0, num(factsOf(inst, defOf).power)); if (n) runEffect(s, `create ${n} 1/1 green Saproling creature tokens`, ctxS); }
  }
  // Smoke Blessing: 1 damage to its controller, a Treasure for the one who blessed it
  if (inst.smokeBlessing) { const game = lastTables.find(t => t && t.bot); const by = lastTables.find(t => t && t.zones && roleOf(t) === inst.smokeBlessing); if (game) damagePlayer(game, s === game ? 'you' : 'opp', 1, 'Smoke Blessing', defOf); if (by) artifactTokens(by, { name: 'Smoke Blessing' }, 1, 'treasure'); delete inst.smokeBlessing; }
  // What was on it (Gunner Conscript's "if it was enchanted", Cass's returns)
  const on = Object.keys(info.boosts || {}).map(k => s.cards[k] || s.cards[k.replace(/^(?:you|opp):/, '')]).filter(Boolean);
  inst.diedCounters = { ...(info.counters || {}) }; // Jason Bright
  inst.diedWith = { enchanted: on.some(c => G.isAura(c)), equipped: on.some(c => isA(c, 'equipment')), iids: on.map(c => c.iid) };
  // Thieving Amalgam: a creature you control but don't own died: its owner loses 2 and you gain 2
  if (inst.owner && G.isCreature(inst)) {
    const game = lastTables.find(t => t && t.bot);
    for (const w of permanents(s)) { const ta = oracleLines(w, defOf).map(l => NEAR.UNOWNED_DIES.exec(l)).find(Boolean); if (ta && game) { addLife(game, s === game ? 'opp' : 'you', -Number(ta[1])); addLife(game, s === game ? 'you' : 'opp', Number(ta[1])); } }
  }
  // Archangel Avacyn: a non-Angel creature of yours died: transform at the next upkeep
  if (G.isCreature(inst) && !isA(inst, 'angel')) permanents(s).filter(w => !w.flipped && oracleLines(w, defOf).some(l => NEAR.AVACYN.test(l))).forEach(w => { s.avacynFlip = [...new Set([...(s.avacynFlip || []), w.iid])]; });
  // Time Lord Regeneration: the next Time Lord creature card from the library
  if (inst.regenTL === s.turn) { delete inst.regenTL; runEffect(s, 'reveal cards from the top of your library until you reveal a time lord creature card. put that card onto the battlefield and the rest on the bottom of your library in a random order', { self: inst, defOf }); }
  // Valki: the creature cards held with it go back to their owners' hands
  lastTables.filter(t => t && t.zones).forEach(t => t.zones.exile.map(iid => t.cards[iid]).filter(c => c.valkiHold && c.exiledWith === inst.iid).forEach(c => { delete c.valkiHold; delete c.exiledWith; G.move(t, c.iid, 'hand'); }));
  // Whisperwood Elemental's sacrifice: a face-up nontoken creature that dies this turn manifests the top card
  if (s.whisperTurn === s.turn && G.isCreature(inst) && !inst.token && !inst.faceDown) manifestFrom(s, s);
  // Reyhan: its +1/+1 counters onto your best creature
  const had = (info.counters || {})['+1/+1'] || 0;
  if (had > 0 && G.isCreature(inst)) {
    for (const w of permanents(s).filter(w => w !== inst && oracleLines(w, defOf).some(l => NEAR.REYHAN.test(l)))) {
      const best = creatures(s).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
      if (best) { G.counter(s, best.iid, '+1/+1', had, { effect: true }); G.log(s, `${w.name}: ${had} +1/+1 counter${had === 1 ? '' : 's'} on ${best.name}.`); }
    }
  }
  // Adarkar Valkyrie: the marked creature comes to the Valkyrie's controller
  if (inst.valkyrie && inst.valkyrie.turn === s.turn && inst.zone === 'graveyard') {
    const to = lastTables.find(t => t && t.zones && roleOf(t) === inst.valkyrie.side);
    delete inst.valkyrie;
    if (to && to !== s) { const mine = takeCard(s, inst.iid, to, 'exile', { quiet: true, defOf }); if (mine) { G.move(to, mine.iid, 'battlefield', { put: true }); G.log(to, `Adarkar Valkyrie: ${mine.name} returned under your control.`); } }
    else if (to) G.move(s, inst.iid, 'battlefield', { put: true });
  }
  for (const w of permanents(s).filter(w => w.bound === inst.iid && oracleLines(w, defOf).some(l => NEAR.SERVITUDE_DIES.test(l)))) {
    delete w.bound;
    if (inst.zone === 'graveyard') G.move(s, inst.iid, 'exile');
    G.move(s, w.iid, 'hand');
    G.log(s, `${w.name}: exiled ${inst.name} and returned to its owner's hand.`);
  }
  if (inst.meldOf) {
    inst.meldOf.forEach(iid => { const c = s.cards[iid]; if (c && c.zone === 'exile') G.move(s, iid, 'graveyard'); });
    delete inst.meldOf;
  }
  // "When this creature dies, you may return it to the battlefield … at the beginning of your next upkeep." (it or its pair had it from the Seraph)
  const mate = permanents(s).find(c => c.pairedWith === inst.iid);
  const seraph = [inst, mate].find(c => c && oracleLines(c, defOf).some(l => NEAR.BREATHKEEPER.test(l)));
  if (seraph && mate && inst.zone === 'graveyard') {
    s.upkeepReturns = [...(s.upkeepReturns || []), inst.iid];
    G.log(s, `${seraph.name}: ${inst.name} returns at the beginning of the next upkeep.`);
  }
}
function died(s, inst, defOf, ctx, game, info = {}) {
  // Its equipment's "Whenever equipped creature dies, …" (Heirloom Blade) counts too; the equipment is already off it.
  const given = Object.values(info.boosts || {}).flatMap(b => (b && b.lines) || []).filter(l => !oracleLines(inst, defOf).includes(l));
  spongeDied(s, inst, info.counters, defOf); // Heroic Sacrifice
  nearDied(s, inst, defOf, info);
  // Continue?: "creature cards in your graveyard that were put there from the battlefield this turn" (both tables' turn numbers: this turn)
  if (game && info.to === 'graveyard') inst.diedStamp = turnStamp(game);
  // "Modified": it had counters, or an Equipment or Aura on it (Intermediate Chirography).
  if (Object.values(info.counters || {}).some(v => v > 0) || Object.keys(info.boosts || {}).length) s.modifiedDiedTurn = s.turn;
  // Fight for the Throne: "When the creature an opponent controls dies this turn, if you control your commander, you become the monarch."
  if (inst.monarchIfDies && game) {
    const t = inst.monarchIfDies.t === 'you' ? game : game.bot && game.bot.s;
    if (t && permanents(t).some(p => p.commander)) becomeMonarch(t);
    delete inst.monarchIfDies;
  }
  // Jaxis's token copy: 'It gains haste and "When this token dies, draw a card."'
  if (inst.diesDraw && info.to === 'graveyard') { delete inst.diesDraw; G.drawCards(s, 1); G.log(s, `${inst.name} died: drew a card.`); }
  if (ctx) ctx = Object.assign({}, ctx, { dead: inst });
  // Angelic Destiny on it: "When enchanted creature dies, return this card to its owner's hand."
  for (const id of Object.keys(info.boosts || {})) {
    // Your aura on Opp's creature ('you:<aura iid>', see syncAuras): Ghoulish Impetus.
    const yours = game && id.startsWith('you:') && isOpps(game, s);
    const aura = yours ? game.cards[id.slice(4)] : s.cards[id];
    const line = aura && oracleLines(aura, defOf).map(l => /^when enchanted creature dies, (?:you may )?(.+)$/i.exec(l)).find(Boolean);
    if (!line) continue;
    if (yours) {
      if (aura.zone === 'battlefield') { G.move(game, aura.iid, 'graveyard'); delete aura.enchanting; } // it goes with the creature
      fire(game, aura, `Opp's ${inst.name} died`, line[1], Object.assign({ defOf, other: s }, ctx, { dead: inst, deadT: s }));
    } else if (game && isOpps(game, s)) runFor(game, s, aura, line[1], `${inst.name} died`, { dead: inst }, defOf);
    else fire(s, aura, `${inst.name} died`, line[1], Object.assign({ defOf, other: game && game.bot ? game.bot.s : null }, ctx, { dead: inst }));
  }
  for (const line of oracleLines(inst, defOf).concat(given)) {
    // God-Eternal Bontu: "When God-Eternal Bontu dies or is put into exile from the battlefield, …"
    const m = /^when(?:ever)? (.+?) (?:dies|is put into (?:a|your) graveyard from (?:the battlefield|play))(?: or is put into exile from the battlefield)?, (?:you may )?(.+)$/i.exec(line);
    if (!m || !isSelf(m[1], inst)) continue;
    // Tangled Colony: "create X 1/1 … tokens …, where X is the amount of damage dealt to it this turn"
    m[2] = m[2].replace(/^(create )x\b(.+?),? where x is the amount of damage dealt to it this turn\.?$/i, (all, a, b) => `${a}${info.damage || 0}${b}`);
    // Goldvein Hydra, Lifeblood Hydra: "… equal to its power" (as it died: its counters still count)
    if (/\bequal to its power\b/i.test(m[2])) {
      const was = Object.assign({}, inst, { counters: info.counters || {}, pump: info.pump, boosts: info.boosts, custom: info.custom || inst.custom });
      m[2] = m[2].replace(/\bequal to its power\b/i, `equal to ${Math.max(0, stats(was, inst.bot || defOf(inst.id)).pow)}`);
    }
    const back = RETURN_STUNNED.exec(m[2].trim());
    if (back) {
      const had = Object.values(info.counters || {}).some(n => n > 0);
      if (had || inst.token || !s.cards[inst.iid] || inst.zone !== 'graveyard') { G.log(s, `${inst.name} died${had ? ' with counters on it, so it stays dead' : ''}.`); continue; }
      G.move(s, inst.iid, 'battlefield');
      inst.tapped = true;
      inst.tappedFor = null;
      if (back[2]) G.counter(s, inst.iid, back[3].toLowerCase(), toNumber(back[2]), { effect: true });
      G.log(s, `${inst.name} came back tapped${back[2] ? ` with ${back[2]} ${back[3]} counters` : ''}.`);
      continue;
    }
    // Oft-Nabbed Goat: "if it had one or more -1/-1 counters on it, its owner draws that many cards and each other player loses that much life".
    const goat = /^if it had one or more ([\w+/-]+) counters on it, its owner draws that many cards and each other player loses that much life\.?$/i.exec(m[2].trim());
    if (goat) {
      const n = (info.counters || {})[goat[1].toLowerCase()] || 0;
      if (!n || !game) continue;
      const owner = inst.owner || roleOf(s);
      const ownerT = owner === 'you' ? game : game.bot && game.bot.s;
      if (ownerT) G.drawCards(ownerT, n, ownerT !== game);
      addLife(game, owner === 'you' ? 'opp' : 'you', -n);
      G.log(s, `${inst.name} died with ${n} ${goat[1]} counter${n === 1 ? '' : 's'}: its owner drew ${n} and the other player lost ${n} life.`);
      continue;
    }
    // Lost Auramancers: "if it had no time counters on it, you may search your library for an enchantment card, put it onto the battlefield"
    const none = /^if it had no ([\w+/-]+) counters on it, (?:you may )?(.+)$/i.exec(m[2].trim());
    if (none) {
      if (((info.counters || {})[none[1].toLowerCase()] || 0) > 0) { G.log(s, `${inst.name} died with ${none[1]} counters on it, so nothing happens.`); continue; }
      m[2] = none[2];
    }
    if (triggerTokens(s, inst, m[2].trim(), 'dies')) continue;
    if (ctx) fire(s, inst, 'dies', m[2], ctx);
    else if (game && isOpps(game, s)) runFor(game, s, inst, m[2], 'died', { dead: inst }, defOf);
    else G.log(s, `${inst.name} died: ${m[2]}`);
  }
}

// Combat damage to a player. hits:[{ inst, st, card }] for each of your creatures that dealt
// combat damage to a player. Handles "Whenever this creature / a creature you control / one or
// more creatures you control (each with power greater than its base power) deals combat damage
// to a player, …".
// Kang Dynasty: "Until your next turn, whenever any of those creatures deals combat damage to a player, draw a card." (inst.drawOnHit)
function hitDraws(game, hits) {
  for (const h of hits) {
    const d = h.inst && h.inst.drawOnHit;
    const t = d && (d.by === 'you' ? game : game.bot && game.bot.s);
    if (!t || (t.turn || 0) > d.until) continue;
    G.drawCards(t, 1, t !== game);
    G.log(t, `${h.inst.name} dealt combat damage: drew a card (Kang Dynasty).`);
  }
}
// Great Train Heist: "Whenever a creature you control deals combat damage to that player this turn, create a tapped Treasure token." (t.heistTurn)
function heistTreasure(game, t, hits, defOf) {
  // Surge to Victory: "Whenever a creature you control deals combat damage to a player this turn, copy the exiled card. You may cast the copy …"
  const sv = t.surge && t.surge.turn === t.turn && t.cards[t.surge.iid];
  if (sv) hits.forEach(() => runFor(game, t, sv, spellText(sv, defOf), 'a copy cast for free (Surge to Victory)', t === game ? { other: game.bot && game.bot.s, defOf, hitOpps: k => { game.oppLife -= k; } } : null, defOf));
  if (t.heistTurn !== t.turn || !hits.length) return;
  runFor(game, t, { name: 'Great Train Heist' }, `create ${hits.length} tapped treasure token${hits.length === 1 ? '' : 's'}`, 'combat damage', null, defOf);
}
function combatDamage(game, hits, defOf, ctx) {
  if (!hits.length) return;
  if (game.bot) teysaHits(game, game.bot.s, game, hits, defOf); // Opp's Teysa
  // Predators' Hour: each hit exiles the top card of the opponent's library for you, playable with any mana
  if (game.bot && game.predatorsTurn === game.turn) {
    for (const h of hits) {
      const o = game.bot.s;
      if (!o.zones.library.length) break;
      const got = takeCard(o, o.zones.library[0], game, 'exile', { quiet: true, defOf });
      got.playable = { forever: true, anyMana: true };
      G.log(game, `Predators' Hour: ${h.inst.name} took ${got.name}.`);
    }
  }
  renownHits(game, game, hits, defOf, ctx);
  if (game.bot) nearHits(game, game, game.bot.s, hits, defOf, ctx);
  hits.forEach(h => { h.inst.hitTurn = game.turn; }); // Steel Hellkite, Hope of Ghirapur: "dealt combat damage by this creature this turn"
  if (game.bot) turfWar(game, game, game.bot.s, hits.length, defOf); // Turf War
  hitDraws(game, hits);
  if (game.bot && hits.some(h => /^gollum, obsessed stalker$/i.test(h.inst.name))) game.bot.s.hitByGollum = true; // Gollum's end step
  if (game.crownOnHit === game.turn) { becomeMonarch(game); G.log(game, 'Forth Eorlingas!: you become the monarch.'); }
  heistTreasure(game, game, hits, defOf);
  // Freerunning: "if you dealt combat damage to a player this turn with an Assassin or commander".
  if (hits.some(h => h.inst.commander || isA(h.inst, 'assassin'))) game.freerunTurn = game.turn;
  // Prowl (Hunting Velociraptor's Dinosaurs): the creature types that dealt combat damage to a player this turn.
  if (game.prowl && game.prowl.turn !== game.turn) delete game.prowl;
  const types = hits.flatMap(h => typeWords(h.inst)).filter(w => !CARD_TYPES.includes(w) && !['legendary', 'token', 'basic', 'snow'].includes(w));
  if (types.length) game.prowl = { turn: game.turn, types: [...new Set([...((game.prowl && game.prowl.types) || []), ...types])] };
  for (const inst of yourPermanents(game)) {
    for (const line of oracleLines(inst, defOf)) {
      const h = hitTrigger(line, inst, hits);
      if (!h) continue;
      const d = destroyTheirs(h.effect);
      if (d) {
        // You pick (or skip) which one: afterChange opens the picker for game.mustDestroy.
        game.mustDestroy = [...(game.mustDestroy || []), { what: d, why: inst.name }];
        G.log(game, `${inst.name}: combat damage to Opp, so you may destroy up to one ${d} Opp controls.`);
      } else if (h.hitters && h.hitters.some(c => subjectOf(h.effect, inst, c) === c)) {
        // "… put a +1/+1 counter on it": on each creature that dealt the damage.
        h.hitters.forEach(c => fire(game, c, `combat damage to a player (${inst.name})`, h.effect, ctx));
      } else fire(game, inst, 'combat damage to a player', h.effect, ctx, h.times);
    }
  }
}

// "Whenever this creature deals combat damage, …" (Sword of Hours, any damage in a fight) and "When
// this token deals damage, sacrifice it." (Vrondiss's Dragon Spirit). s: its table; n: the damage it dealt.
const SELF_DEALT = /^when(?:ever)? (.+?) deals (?:(\w+) or more )?(?:combat )?damage, (?:you may )?(.+)$/i;
function combatDealt(game, s, inst, n, defOf, ctx) {
  if (!(n > 0) || !inst) return;
  for (const line of oracleLines(inst, defOf)) {
    // Spinneret and Spiderling: "Whenever Spinneret and Spiderling deals 4 or more damage, …"; Cecil, Dark Knight: "Whenever Cecil deals damage, you
    // lose that much life. …" (ctx.dealt)
    const m = SELF_DEALT.exec(line);
    if (!m || !isSelf(m[1], inst) || (m[2] && n < toNumber(m[2]))) continue;
    const mine = Object.assign({ other: isOpps(game, s) ? game : game.bot ? game.bot.s : null, defOf }, ctx, { dealt: n });
    const effect = m[3].replace(/\bthat much life\b/gi, `${n} life`);
    if (isOpps(game, s)) runFor(game, s, inst, effect, `dealt ${n} damage`, { dealt: n }, defOf);
    else fire(s, inst, `dealt ${n} damage`, effect, mine);
  }
}
// Desert: "{T}: This land deals 1 damage to target attacking creature. Activate only during the end of
// combat step." The defending side (table t) uses its untapped Deserts on attackers they finish off.
const DESERT = /^\{T\}: (?:this land|.+?) deals (\d+) damage to target attacking creature\. activate only during the end of combat step\.?$/i;
function endCombatPings(game, t, attackers, defOf) {
  const live = attackers.filter(a => a && a.zone === 'battlefield');
  const at = game.bot ? (t === game ? game.bot.s : game) : null;
  if (at && live.length >= 3) live.filter(a => !a.flipped && oracleLines(a, defOf).some(l => NEAR.KYTHEON.test(l))).forEach(a => transformNow(at, a, defOf));
  const deserts = permanents(t).filter(c => !c.tapped && oracleLines(c, defOf).some(l => DESERT.test(l)));
  for (const d of deserts) {
    const n = Number(oracleLines(d, defOf).map(l => DESERT.exec(l)).find(Boolean)[1]);
    const other = t === game ? game.bot && game.bot.s : game;
    const victim = attackers.filter(a => a.zone === 'battlefield').map(a => ({ a, st: stats(a, factsOf(a, defOf)) }))
      .filter(x => !x.st.kw.has('indestructible') && x.st.tou - (x.a.damageTaken || 0) <= n && !shielded(x.st, { colors: [], types: ['land'] }))
      .sort((x, y) => value(y.st) - value(x.st))[0];
    if (!victim || !other) continue;
    d.tapped = true;
    d.tappedFor = null;
    creatureDamaged(game, other, victim.a, n, defOf);
    if (!regenerates(game, victim.a, defOf, other !== game)) G.move(other, victim.a.iid, victim.a.commander ? 'command' : 'graveyard');
    G.log(t, `${d.name}: ${n} damage to the attacking ${victim.a.name}, which dies (end of combat).`);
  }
}
// Counters were put on inst (table s): "Whenever you put one or more +1/+1 counters on this creature,
// draw a card. This ability triggers only once each turn." (Exemplar of Light), and "Whenever one or
// more +1/+1 counters are put on a creature you control, …" on the same table.
// "Whenever a creature you control connives, …" (Ultron, Iron Monger, Glorious Purpose) on table g; who connived
// ("that creature": g.lastEntered).
function connived(game, g, who, defOf, ctx) {
  g.lastEntered = who;
  for (const w of permanents(g)) {
    for (const line of oracleLines(w, defOf)) {
      const m = /^whenever a creature you control connives, (.+)$/i.exec(line);
      if (m) fireOn(game, g, w, `${who.name} connived`, m[1], isOpps(game, g) ? null : ctx, defOf);
    }
  }
}
let lastDefOf = () => null; // the card lookup refreshGrants last had
let lastTables = []; // and the tables (Realm Seekers counts every player's hand as it enters)
const ORDINALS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };
const COUNTER_ON_CREATURE = /^whenever (?:(one or more) ([\w+/-]+) counters are|an? ([\w+/-]+) counter is) put on a creature, (?:you may )?(.+)$/i;
const MARVEL_COPY = /^whenever you put one or more counters on another creature, if it's not an? (\w+), you may put the same number and kind of counters on (.+?)\.?$/i;
function countersPut(game, s, inst, kind, n, defOf, ctx) {
  if (n > 0 && G.isCreature(inst)) { s.counterPutTurn = s.turn; inst.counterTurn = s.turn; } // Lord Jyscal Guado, Wakka (counters arriving on your creatures)
  if (n > 0 && G.isCreature(inst) && permanents(s).includes(inst) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.RIKKU.test(l)))) inst.pump = { pow: 0, tou: 0, ...inst.pump, kw: [...new Set([...((inst.pump && inst.pump.kw) || []), 'unblockable'])] }; // Rikku
  // Kros, Defense Contractor (the other side's, on its turn): tap it, goad it, trample
  const krosSide = game && game.bot && (s === game ? game.bot.s : game);
  if (n > 0 && krosSide && !krosSide.offTurn && G.isCreature(inst) && permanents(s).includes(inst) && permanents(krosSide).some(w => oracleLines(w, defOf).some(l => NEAR.KROS.test(l)))) { inst.tapped = true; goad(krosSide, inst); inst.untilNextKw = [...new Set([...(inst.untilNextKw || []), 'trample'])]; }
  // Danny Pink's gift: the first counters each turn on one of your creatures draw a card
  if (n > 0 && G.isCreature(inst) && inst.dannyTurn !== s.turn && permanents(s).some(w => oracleLines(w, defOf).some(l => /^creatures you control have "whenever one or more counters are put on this creature for the first time each turn, draw a card\."\.?$/i.test(l)))) { inst.dannyTurn = s.turn; G.drawCards(s, 1, !!(game && game.bot && s === game.bot.s)); }
  // Kate Stewart: time counters on a permanent of yours make a Soldier
  if (n > 0 && kind === 'time' && permanents(s).includes(inst)) permanents(s).forEach(w => { const k = oracleLines(w, defOf).map(l => NEAR.KATE_TOKENS.exec(l)).find(Boolean); if (k) runEffect(s, k[1], { self: w, defOf }); });
  // Bold Plagiarist (the other side's): the same counters on it
  const po = game && game.bot ? (s === game ? game.bot.s : game) : null;
  if (po && n > 0 && G.isCreature(inst) && permanents(s).includes(inst)) {
    for (const w of permanents(po).filter(w => oracleLines(w, defOf).some(l => NEAR.PLAGIARIST.test(l)))) G.counter(po, w.iid, kind, n, { effect: true });
  }
  // Shang-Chi: "When the tenth +1/+1 counter is put on Shang-Chi, you draw five cards and gain 5 life."
  for (const line of oracleLines(inst, defOf)) {
    const t = new RegExp(`^when the (${Object.keys(ORDINALS).join('|')}) ([\\w+/-]+) counter is put on (.+?), (.+)$`, 'i').exec(line);
    if (!t || t[2].toLowerCase() !== kind.toLowerCase() || !isSelf(t[3], inst)) continue;
    const k = ORDINALS[t[1].toLowerCase()];
    const now = (inst.counters || {})[kind] || 0;
    if (now >= k && now - n < k) fireOn(game, s, inst, `its ${t[1]} ${kind} counter`, t[4], s === game ? ctx : null, defOf);
  }
  // Fathom Mage: "Whenever a +1/+1 counter is put on this creature, you may draw a card." (each one); Sharktocrab: "Whenever one or more …" (once)
  for (const line of oracleLines(inst, defOf)) {
    const t = B29.SELF_COUNTER.exec(line);
    if (!t || t[2].toLowerCase() !== kind.toLowerCase() || inst.zone !== 'battlefield') continue;
    fireOn(game, s, inst, `${n} ${kind} counter${n === 1 ? '' : 's'} on it`, t[3], s === game ? ctx : null, defOf, /^a$/i.test(t[1]) ? n : 1);
  }
  // On a creature, on any table: Wickersmith's Tools ("Whenever one or more -1/-1 counters are put on a creature, put a charge counter on
  // this artifact."), Auntie Ool ("… draw a card if you control that creature. If you don't control it, its controller loses 1 life."),
  // Flourishing Defenses ("Whenever a -1/-1 counter is put on a creature, you may create a 1/1 green Elf Warrior creature token." each one).
  if (G.isCreature(inst) && inst.zone === 'battlefield') {
    for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
      for (const w of permanents(t)) {
        for (const line of oracleLines(w, defOf)) {
          const m = COUNTER_ON_CREATURE.exec(line);
          if (!m || (m[2] || m[3]).toLowerCase() !== kind.toLowerCase()) continue;
          const auntie = /^draw a card if you control that creature\. if you don't control it, its controller loses (\w+) life\.?$/i.exec(m[4]);
          const effect = auntie ? (t === s ? 'draw a card' : `each opponent loses ${auntie[1]} life`) : m[4];
          const yours = ctx || { hitOpps: k => { game.oppLife -= k; }, other: game.bot ? game.bot.s : null, defOf };
          fireOn(game, t, w, `${m[1] ? `${n} ` : 'a '}${kind} counter${n === 1 || !m[1] ? '' : 's'} on ${inst.name}`, effect, t === game ? yours : null, defOf, m[1] ? 1 : n);
        }
      }
    }
  }
  for (const w of permanents(s)) {
    for (const line of oracleLines(w, defOf)) {
      // Captain Marvel, Apex Avenger: "Whenever you put one or more counters on another creature, if it's not a Kree, you may put the same number
      // and kind of counters on Captain Marvel." (always: more counters on her)
      const cm = MARVEL_COPY.exec(line);
      if (cm) {
        if (w !== inst && G.isCreature(inst) && !isA(inst, cm[1]) && isSelf(cm[2], w) && !w.countersFiring) {
          w.countersFiring = true;
          try { G.counter(s, w.iid, kind, n, { effect: true }); G.log(s, `${w.name}: ${n} ${kind} counter${n === 1 ? '' : 's'} too (as on ${inst.name}).`); } finally { delete w.countersFiring; }
        }
        continue;
      }
      let m = /^whenever you put one or more ([\w+/-]+) counters on (.+?), (?:you may )?(.+)$/i.exec(line);
      // Casey Jones, Back Alley Brute: "Whenever you put one or more +1/+1 counters on a creature you control, Casey Jones deals that much
      // damage to target opponent." (that much: n)
      const yours = m && /^an? (\w+) you control$/i.exec(m[2]);
      if (yours && isA(inst, yours[1])) m = [m[0], m[1], m[2], m[3].replace(/\bthat (?:much|many)\b/gi, String(n))];
      else if (!(m && w === inst && isSelf(m[2], w))) m = (m = /^whenever one or more ([\w+/-]+) counters are put on (?:a|another) (.+?) you control, (?:you may )?(.+)$/i.exec(line)) && isA(inst, m[2]) ? m : null;
      if (!m || m[1].toLowerCase() !== kind.toLowerCase()) continue;
      const once = /this ability triggers only once each turn/i.test(m[3]);
      if (once && w.onceTurn === s.turn) continue;
      if (once) w.onceTurn = s.turn;
      if (w.countersFiring) continue; // its own effect putting more counters doesn't loop
      w.countersFiring = true;
      // Simic Ascendancy: "put that many growth counters on this enchantment"
      try { fireOn(game, s, w, `${n} ${kind} counter${n === 1 ? '' : 's'} on ${inst.name}`, m[3].replace(/\.?\s*this ability triggers only once each turn\.?$/i, '').replace(/\bthat many\b/gi, String(n)), s === game ? ctx : null, defOf); } finally { delete w.countersFiring; }
    }
  }
}
// "Whenever a creature attacks you or a planeswalker you control, investigate." (Search the Premises),
// "… that creature's controller loses 1 life." (Marchesa's Decree): t is the defending table.
function attackedBy(game, t, attackers, defOf, ctx) {
  const list = attackers.filter(Boolean);
  const other = t === game ? game.bot && game.bot.s : game;
  for (const w of permanents(t)) {
    for (const line of oracleLines(w, defOf)) {
      // Everett K. Ross: "Whenever an opponent attacks you with two or more creatures, draw a card."
      let m = /^whenever an opponent attacks you with (\w+) or more creatures, (?:you may )?(.+)$/i.exec(line);
      if (m) { if (list.length >= toNumber(m[1])) fireOn(game, t, w, `attacked by ${list.length}`, m[2], t === game ? ctx : null, defOf); continue; }
      // Storm, Queen of Wakanda: "Whenever a creature with flying attacks you, Storm deals damage equal to her power to that creature."
      m = /^whenever a creature with (\w+) attacks you, (.+?) deals damage equal to (?:his|her|its) power to that creature\.?$/i.exec(line);
      if (m && isSelf(m[2], w)) {
        const n = Math.max(0, hitOf(stats(w, factsOf(w, defOf))));
        for (const a of list.filter(a => a.zone === 'battlefield' && other && stats(a, factsOf(a, defOf)).kw.has(m[1].toLowerCase()))) applyTarget(game, other, a, { action: 'damage', n, what: 'creature' }, w.name, defOf, t);
        continue;
      }
      // Cunning Rhetoric: "Whenever an opponent attacks you and/or one or more planeswalkers you control, …" (once a combat)
      m = B29.ATTACKED_ANY.exec(line);
      if (m) { if (list.length) fireOn(game, t, w, 'attacked', m[1], t === game ? ctx : null, defOf); continue; }
      m = /^whenever a creature attacks you(?: or a planeswalker you control)?, (?:you may )?(.+)$/i.exec(line);
      if (!m) continue;
      list.forEach(a => fireOn(game, t, w, `${a.name} attacked`, m[1], t === game ? ctx : null, defOf));
    }
  }
}
// Tamiyo, Upriser Crowned: "Whenever one or more creatures deal combat damage to you while you're
// the monarch, tap those creatures and put a stun counter on each of them." t: the table that was
// hit (who: 'you' or 'opp'), hitters: the creatures that hit it.
function monarchHit(game, t, who, hitters, defOf) {
  if (!hitters.length || monarchOf(game) !== who) return;
  for (const w of permanents(t)) {
    if (!oracleLines(w, defOf).some(l => /^whenever one or more creatures deal combat damage to you while you're the monarch, tap those creatures and put a stun counter on each of them\.?$/i.test(l))) continue;
    const other = t === game ? game.bot.s : game;
    hitters.forEach(c => { if (c.zone !== 'battlefield') return; c.tapped = true; c.tappedFor = null; G.counter(other, c.iid, 'stun', 1); });
    G.log(t, `${w.name}: tapped ${andList(hitters.map(c => c.name))} and put a stun counter on each.`);
  }
}
// Dragonborn Champion: "Whenever a source you control deals 5 or more damage to a player, draw a card." hits: [{ inst, st, dmg }].
function bigHits(game, s, hits, defOf, ctx) {
  for (const w of permanents(s)) {
    for (const line of oracleLines(w, defOf)) {
      const m = /^whenever a source you control deals (\w+) or more damage to a player, (?:you may )?(.+)$/i.exec(line);
      if (!m) continue;
      const n = hits.filter(h => (h.dmg != null ? h.dmg : hitOf(h.st)) >= toNumber(m[1])).length;
      if (n) fireOn(game, s, w, `a source dealt ${m[1]} or more damage`, m[2], ctx, defOf, n);
    }
  }
}

// Opp's creatures hit you: its "…, destroy up to one target artifact or enchantment that player
// controls" takes your priciest one; other effects ("draw a card") run as Opp's.
// Teysa, Envoy of Ghosts: "Whenever a creature deals combat damage to you, destroy that creature. Create a 1/1 white and black Spirit creature token with flying."
// (table d took combat damage from hits: [{ inst }] of table a)
function teysaHits(game, d, a, hits, defOf) {
  for (const w of permanents(d)) {
    const m = oracleLines(w, defOf).map(l => NEAR.TEYSA.exec(l)).find(Boolean);
    if (!m) continue;
    for (const h of hits) {
      const c = h.inst;
      if (c.zone === 'battlefield' && !stats(c, factsOf(c, defOf)).kw.has('indestructible') && !regenerates(game, c, defOf, a !== game)) G.move(a, c.iid, c.commander ? 'command' : 'graveyard');
      fireOn(game, d, w, `${c.name} dealt combat damage`, m[1], d === game ? { other: game.bot.s, defOf, hitOpps: k => { game.oppLife -= k; } } : null, defOf);
    }
  }
}
// Table a's creatures (hits: [{ inst }]) dealt combat damage to table d: Malcolm, Breeches, Admiral Beckett Brass's count, Cazur, Edric.
// Cards of table s were milled (ids): The Wise Mothman, Mirelurk Queen, Screeching Scorchbeast, Infesting Radroach, Glowing One; milledTurn (The Master, Tato Farmer, Raul).
function milled(game, s, ids, defOf) {
  if (ids && ids.length && s && s.zones) creatures(s, c => oracleLines(c, defOf).some(l => NEAR.DEVOURER.test(l))).forEach(c => { pumpBy(c, 1, 1); c.pump = { ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] }; }); // Devourer of Memory
  if (s.milledTurn !== s.turn) { s.milledTurn = s.turn; s.milledCount = 0; } s.milledCount += (ids || []).length; // Cruel Calculations
  if (permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.GROLNOK_CROAK.test(l)))) (ids || []).filter(iid => s.cards[iid] && s.cards[iid].zone === 'graveyard' && PERM_TYPES.some(k => isA(s.cards[iid], k))).forEach(iid => { G.move(s, iid, 'exile'); const c = s.cards[iid]; c.counters = { ...(c.counters || {}), croak: 1 }; c.playable = { forever: true }; }); // Grolnok
  if ((ids || []).some(iid => s.cards[iid] && G.isCreature(s.cards[iid]))) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.SIDISI_MILL.test(l))).forEach(() => G.createToken(s, { custom: true, name: 'Zombie', typeLine: 'Token Creature — Zombie', pt: '2/2', text: '' }, { quiet: true })); // Sidisi, Brood Tyrant
  { const lands = (ids || []).filter(iid => s.cards[iid] && G.isLand(s.cards[iid])).length; if (lands) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.PEDANTIC.test(l))).forEach(() => { for (let i = 0; i < lands; i++) { if (!G.autoPay(JSON.parse(JSON.stringify(s)), '{1}')) break; G.autoPay(s, '{1}'); G.drawCards(s, 1, !!(game && s !== game)); } }); } // Pedantic Learning (paid when it can be)
  if (!game || !ids.length) return;
  const bo = game.bot && (s === game ? game.bot.s : game);
  if (bo && !s.bruvacing && permanents(bo).some(w => oracleLines(w, defOf).some(l => NEAR.BRUVAC.test(l)))) { s.bruvacing = true; try { G.mill(s, ids.length); } finally { delete s.bruvacing; } } // Bruvac
  if (bo && !s.crystalMilling && permanents(bo).some(w => oracleLines(w, defOf).some(l => NEAR.WATER_CRYSTAL.test(l)))) { s.crystalMilling = true; try { G.mill(s, 4); } finally { delete s.crystalMilling; } } // The Water Crystal
  if (ids.some(iid => s.cards[iid] && G.isCreature(s.cards[iid]))) permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.TAIL_WATCH.test(l))).forEach(w => fireOn(game, s, w, 'creature cards were milled', 'investigate', s === game ? { other: game.bot && game.bot.s, defOf } : null, defOf)); // Unshakable Tail
  // Zellix (anyone's): creature cards milled make a Horror
  if (ids.some(iid => s.cards[iid] && G.isCreature(s.cards[iid]))) [game, game.bot && game.bot.s].filter(Boolean).forEach(t => permanents(t).forEach(w => { const z = oracleLines(w, defOf).map(l => NEAR.ZELLIX.exec(l)).find(Boolean); if (z) runEffect(t, z[1].replace(/black horror/i, 'black Horror'), { self: w, defOf }); }));
  // Polluted Cistern: the other side loses 1 life for each card type among the cards milled
  if (game.bot && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.CISTERN.test(l)))) { const n = new Set(ids.flatMap(iid => CARD_TYPE_CHOICES.filter(k => s.cards[iid] && isA(s.cards[iid], k)))).size; if (n) addLife(game, s === game ? 'opp' : 'you', -n); }
  ids.forEach(iid => { if (s.cards[iid]) s.cards[iid].milledTurn = s.turn; });
  const n = ids.filter(iid => s.cards[iid] && !G.isLand(s.cards[iid])).length;
  if (!n) return;
  const tables = [game, game.bot && game.bot.s].filter(Boolean);
  const yours = { other: game.bot && game.bot.s, defOf, hitOpps: k => { game.oppLife -= k; } };
  for (const t of tables) {
    for (const w of permanents(t)) {
      for (const l of oracleLines(w, defOf)) {
        let m;
        if (NEAR.MILL_COUNTERS.test(l)) creatures(t).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, n).forEach(c => G.counter(t, c.iid, '+1/+1', 1, { effect: true }));
        if ((m = NEAR.MILL_QUEEN.exec(l)) && w.millOnce !== t.turn) { w.millOnce = t.turn; fireOn(game, t, w, 'cards were milled', m[1], t === game ? yours : null, defOf); }
        if ((m = NEAR.MILL_ZOMBIES.exec(l)) && w.millOnce !== t.turn) { w.millOnce = t.turn; runEffect(t, `create ${n} ${m[1]} tokens`, { self: w, defOf, other: tables.find(x => x !== t) }); }
        if ((m = NEAR.MILL_LIFE.exec(l))) runEffect(t, `you gain ${n * Number(m[1])} life`, { self: w, defOf, other: tables.find(x => x !== t) });
      }
    }
    // Infesting Radroach: an opponent milled a nonland card: back to your hand from your graveyard
    if (t !== s) t.zones.graveyard.map(iid => t.cards[iid]).filter(c => oracleLines(c, defOf).some(l => NEAR.MILL_ROACH.test(l))).forEach(c => { G.move(t, c.iid, 'hand'); G.log(t, `${c.name} returned to the hand.`); });
  }
}
function nearHits(game, a, d, hits, defOf, ctx) {
  permanents(a).filter(w => w.attachedTo && hits.some(h => h.inst.iid === w.attachedTo) && oracleLines(w, defOf).some(l => NEAR.CURIOSITY.test(l))).forEach(() => G.drawCards(a, 1, a !== game)); // Curiosity, Ophidian Eye
  if (a.flitterTurn === a.turn && hits.length) G.drawCards(a, hits.length, a !== game); // Flitterwing Nuisance
  if (d !== a && game) hits.forEach(h => { if (permanents(d).concat(permanents(a)).some(w => w.attachedTo === h.inst.iid && oracleLines(w, defOf).some(l => NEAR.BACKFIRE.test(l)) && permanents(d).includes(w)) && h.n) addLife(game, a === game ? 'you' : 'opp', -h.n); }); // Backfire (combat damage)
  if (d !== a && a.armAetherTurn === a.turn) hits.forEach(() => { const c = creatures(d).sort((x, y) => worthOf(y, defOf) - worthOf(x, defOf))[0]; if (c) G.move(d, c.iid, c.commander ? 'command' : 'hand'); }); // Arm with Aether (their best each hit)
  if (d !== a && a.mistwayTurn === a.turn) hits.forEach(() => runEffect(a, 'investigate', { defOf })); // Mistway Spy
  if (d !== a) hits.filter(h => h.inst.lyraTurn === a.turn).forEach(() => G.drawCards(a, 2, a !== game)); // Lyra, Tolarian Archangel
  if (d !== a) hits.forEach(h => { [h.inst, ...permanents(a).filter(w => w.attachedTo === h.inst.iid)].forEach(w => { const em = oracleLines(w, defOf).map(l => NEAR.EMISSARY_HIT.exec(l)).find(Boolean); if (em && (w === h.inst ? !w.attachedTo : true)) runEffect(a, em[1], { self: w, defOf, other: d }); }); }); // Thassa's Emissary (itself, or bestowed)
  if (d !== a && hits.length) permanents(a).filter(w => oracleLines(w, defOf).some(l => NEAR.FBLTHP_HIT.test(l))).forEach(w => { G.drawCards(a, 2, a !== game); if (!a.zones.library.length) runEffect(a, 'you win the game', { self: w, defOf, other: d }); if (w.zone === 'battlefield') { G.move(a, w.iid, w.commander ? 'command' : 'library'); G.shuffle(a); } }); // Fblthp, Impossibly Lost
  if (d !== a) hits.filter(h => h.inst.combatDraw).forEach(() => G.drawCards(a, 1, a !== game)); // Ascendant Spirit
  if (a.jaceLootTurn === a.turn && hits.length && d !== a) { G.drawCards(a, 1, a !== game); const w = worstInHand(a); if (w) G.move(a, w, 'graveyard'); } // Jace, Cunning Castaway
  if (a.cloneName && a.cloneName.turn === a.turn) { const n = hits.filter(h => h.inst.name === a.cloneName.name).length; if (n) G.drawCards(a, n, a !== game); } // The Clone Saga
  permanents(a).filter(w => w.attachedTo && hits.some(h => h.inst.iid === w.attachedTo) && oracleLines(w, defOf).some(l => NEAR.SIGIL_SLEEP.test(l))).forEach(() => { const c = creatures(d).sort((x, y) => worthOf(y, defOf) - worthOf(x, defOf))[0]; if (c) G.move(d, c.iid, c.commander ? 'command' : 'hand'); }); // Sigil of Sleep
  if (d !== a && permanents(a).some(w => oracleLines(w, defOf).some(l => NEAR.MINDSKINNER.test(l)))) { const n = hits.reduce((k, h) => k + (h.n || 0), 0); if (n) { addLife(game, d === game ? 'you' : 'opp', n); G.mill(d, n); G.log(a, `The Mindskinner: ${n} damage prevented, ${n} cards milled.`); } } // The Mindskinner
  permanents(a).forEach(w => { const oL = oracleLines(w, defOf); if (oL.some(l => NEAR.RED_TERROR.test(l)) && hits.some(h => colorsOfInst(h.inst, defOf).includes('R'))) G.counter(a, w.iid, '+1/+1', 1, { effect: true }); const hr = oL.map(l => NEAR.HARRIDAN.exec(l)).find(Boolean); if (hr) hits.filter(h => h.inst === w || isA(h.inst, hr[1])).forEach(() => runEffect(a, hr[2], { self: w, defOf })); }); // The Red Terror, Tyranid Harridan
  if (hits.some(h => isA(h.inst, 'dragon') || oracleLines(h.inst, defOf).some(l => /draw x cards and lose x life, where x is the number of your opponents who were dealt combat damage by .+? or a dragon this turn/i.test(l)))) a.estinienTurn = a.turn; // Estinien Varlineau
  if (!hits.length) return;
  const n = {};
  hits.forEach(h => typeWords(h.inst).forEach(w => { n[w] = (n[w] || 0) + 1; }));
  a.tymnaHit = a.turn; // Tymna: the opponent was dealt combat damage
  a.hitCount = { turn: a.turn, n: (a.hitCount && a.hitCount.turn === a.turn ? a.hitCount.n : 0) + hits.length }; // Excess
  for (const h of hits) {
    const dmg = Math.max(0, h.n != null ? h.n : stats(h.inst, factsOf(h.inst, defOf)).pow);
    const lines = oracleLines(h.inst, defOf);
    // Szadek: counters and a mill instead (the damage given back as life)
    if (lines.some(l => NEAR.SZADEK.test(l))) { G.counter(a, h.inst.iid, '+1/+1', dmg, { effect: true }); G.mill(d, dmg); addLife(game, d === game ? 'you' : 'opp', dmg); }
    // Cartographer's Hawk: back to hand, a Plains, if they control more lands
    if (lines.some(l => NEAR.HAWK.test(l)) && permanents(d).filter(c => G.isLand(c)).length > permanents(a).filter(c => G.isLand(c)).length && h.inst.zone === 'battlefield') { G.move(a, h.inst.iid, 'hand'); runEffect(a, 'search your library for a Plains card, put it onto the battlefield tapped, then shuffle', { self: h.inst, defOf }); }
    for (const l of lines) {
      const cp = NEAR.COMBAT_HIT_PW.exec(l);
      if (!cp) continue;
      if (/^create that many treasure tokens\.?$/i.test(cp[1])) artifactTokens(a, h.inst, dmg, 'treasure'); // The Reaver Cleaver
      else if (/^for each creature card in your graveyard, create (.+?)\.?$/i.test(cp[1])) { const k = a.zones.graveyard.filter(iid => G.isCreature(a.cards[iid])).length; if (k) runEffect(a, `create ${k} 2/2 black Zombie Knight creature tokens with menace`, { self: h.inst, defOf }); } // Bladewing
      else if (/^you may discard any number of cards\./i.test(cp[1])) { // Neheb, Dreadhorde Champion: lands beyond the fifth and cards it can't cast soon
        const lands = permanents(a).filter(c => G.isLand(c)).length;
        const away = a.zones.hand.filter(iid => { const c = a.cards[iid]; return G.isLand(c) ? lands >= 5 : cmcOfInst(c, defOf) > lands + 2; });
        away.forEach(iid => G.move(a, iid, 'graveyard'));
        if (away.length) { G.drawCards(a, away.length, a !== game); a.mana.R = (a.mana.R || 0) + away.length; }
      }
    }
  }
  [a, d].forEach(t => permanents(t).forEach(w => { const sh = oracleLines(w, defOf).map(l => NEAR.SLIVER_HIT.exec(l)).find(Boolean); if (!sh) return; hits.filter(h => isA(h.inst, 'sliver')).forEach(() => { if (/^draw/i.test(sh[1])) G.drawCards(a, 1, a !== game); else runEffect(a, sh[1].replace(/colorless sliver/i, 'colorless Sliver'), { self: w, defOf }); }); })); // Synapse, Brood Sliver
  hits.filter(h => oracleLines(h.inst, defOf).some(l => NEAR.MAVERICK.test(l))).forEach(() => runEffect(a, 'proliferate', { defOf, other: d })); // Park Heights Maverick
  if (permanents(d).some(w => oracleLines(w, defOf).some(l => NEAR.NORN_DECREE_HIT.test(l)))) addPoison(a, 1); // Norn's Decree
  hits.filter(h => h.inst.favorTurn === a.turn && (h.inst.counters || {}).shield > 0).forEach(h => { G.counter(a, h.inst.iid, 'shield', -1); G.drawCards(a, 1, a !== game); }); // Family's Favor
  // Anowon: Rogues' damage mills that many; a creature card milled draws a card
  permanents(a).forEach(w => { const an = oracleLines(w, defOf).map(l => NEAR.ANOWON.exec(l)).find(Boolean); if (!an) return; const dmg = hits.filter(h => isA(h.inst, an[1])).reduce((k, h) => k + Math.max(0, h.n != null ? h.n : stats(h.inst, factsOf(h.inst, defOf)).pow), 0); if (!dmg) return; G.mill(d, dmg); if ((d.lastMilled || []).some(iid => G.isCreature(d.cards[iid]))) G.drawCards(a, 1, a !== game); });
  // Hellish Rebuke (the defending side's, this turn): each permanent that hit is sacrificed, its controller loses 2
  if (d.rebukeKey && d.rebukeKey === turnKey(d, { other: a })) hits.forEach(h => { if (h.inst.zone === 'battlefield') { G.move(a, h.inst.iid, h.inst.commander ? 'command' : 'graveyard'); addLife(game, a === game ? 'you' : 'opp', -2); } });
  // Awaken the Sky Tyrant (the defending side's): sacrificed for a 5/5 Dragon
  permanents(d).forEach(w => { const st = oracleLines(w, defOf).map(l => NEAR.SKY_TYRANT.exec(l)).find(Boolean); if (st && w.zone === 'battlefield') { G.move(d, w.iid, 'graveyard'); runEffect(d, st[1].replace(/5\/5 red dragon/i, '5/5 red Dragon'), { self: w, defOf }); } });
  // Millicent: a nontoken Spirit of yours (or Millicent) hit: a Spirit token
  permanents(a).forEach(w => { const mc = oracleLines(w, defOf).map(l => NEAR.MILLICENT.exec(l)).find(Boolean); if (mc) hits.filter(h => h.inst === w || (!h.inst.token && isA(h.inst, mc[1]))).forEach(() => runEffect(a, mc[2], { self: w, defOf })); });
  // Dovin, Grand Arbiter's +1: each hit this turn adds loyalty
  if (a.dovinHits && a.dovinHits.turn === a.turn && a.cards[a.dovinHits.iid] && a.cards[a.dovinHits.iid].zone === 'battlefield') G.counter(a, a.dovinHits.iid, 'loyalty', hits.length);
  // Derevi: each creature of yours that hit untaps one of your tapped lands
  permanents(a).filter(w => oracleLines(w, defOf).some(l => NEAR.DEREVI.test(l))).forEach(() => hits.forEach(() => { const l = permanents(a).find(c => G.isLand(c) && c.tapped); if (l) { l.tapped = false; l.tappedFor = null; } }));
  // Firkraag: a creature that had to attack (goaded, or made to) hit the opponent: a counter, a card
  permanents(a).filter(w => oracleLines(w, defOf).some(l => NEAR.FIRKRAAG_HIT.test(l))).forEach(w => hits.filter(h => h.inst.goad || h.inst.mustAttackUntil >= a.turn).forEach(() => { G.counter(a, w.iid, '+1/+1', 1, { effect: true }); G.drawCards(a, 1, a !== game); }));
  // Dissipation Field (the defending side's): each permanent that hit goes back to its owner's hand
  if (permanents(d).some(w => oracleLines(w, defOf).some(l => NEAR.DISSIPATION.test(l)))) hits.forEach(h => { if (h.inst.zone === 'battlefield') G.move(a, h.inst.iid, h.inst.commander ? 'command' : 'hand'); });
  // Kosei, Penitent Warlord: enchanted, equipped and with a counter: draws that many
  hits.filter(h => oracleLines(h.inst, defOf).some(l => NEAR.KOSEI.test(l)) && Object.values(h.inst.counters || {}).some(v => v > 0) && G.attachmentsOf(a, h.inst.iid).some(id => G.isAura(a.cards[id])) && G.attachmentsOf(a, h.inst.iid).some(id => isA(a.cards[id], 'equipment')))
    .forEach(h => G.drawCards(a, Math.max(0, h.n != null ? h.n : stats(h.inst, factsOf(h.inst, defOf)).pow), a !== game));
  // Saskia the Unyielding: the same damage again to the chosen player (the opponent)
  permanents(a).filter(w => oracleLines(w, defOf).some(l => NEAR.SASKIA.test(l))).forEach(w => hits.forEach(h => damagePlayer(game, a === game ? 'opp' : 'you', Math.max(0, h.n != null ? h.n : stats(h.inst, factsOf(h.inst, defOf)).pow), w.name, defOf)));
  // Mari, the Killing Quill: an Assassin, Mercenary or Rogue's hit takes a hit counter off one of the opponent's exiled cards: a card, two Treasures
  if (permanents(a).some(w => oracleLines(w, defOf).some(l => NEAR.MARI.test(l)))) hits.filter(h => ['assassin', 'mercenary', 'rogue'].some(k => isA(h.inst, k))).forEach(() => {
    const ex = d.zones.exile.map(iid => d.cards[iid]).find(c => ((c.counters || {}).hit || 0) > 0);
    if (!ex) return;
    G.counter(d, ex.iid, 'hit', -1);
    G.drawCards(a, 1, a !== game);
    artifactTokens(a, { name: 'Mari, the Killing Quill' }, 2, 'treasure');
  });
  // Breath of Fury: the creature it enchants hit: sacrificed, the aura onto another creature, untap, one more combat
  for (const h of hits) {
    const aura = G.attachmentsOf(a, h.inst.iid).map(id => a.cards[id]).find(x => x && oracleLines(x, defOf).some(l => NEAR.BREATH.test(l)));
    const next = aura && creatures(a, c => c !== h.inst).sort((x, y) => worthOf(y, defOf) - worthOf(x, defOf))[0];
    if (!aura || h.inst.zone !== 'battlefield') continue;
    G.move(a, h.inst.iid, h.inst.commander ? 'command' : 'graveyard');
    if (!next) continue;
    G.attach(a, aura.iid, next.iid, attachBonus(oracleText(aura, defOf)));
    creatures(a).forEach(c => { c.tapped = false; c.tappedFor = null; });
    extraCombat(a);
  }
  // The Girl in the Fireplace III: each hit time travels
  if (a.fireplaceTurn === a.turn) hits.forEach(() => timeTravel(a, { defOf }));
  // The Sea Devils III: those hits deal their damage to the defending player's creatures too
  if (a.seaDevils && a.seaDevils.turn === a.turn) hits.filter(h => isA(h.inst, a.seaDevils.type)).forEach(h => { const n = Math.max(0, stats(h.inst, factsOf(h.inst, defOf)).pow); const c = creatures(d, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((x, y) => worthOf(y, defOf) - worthOf(x, defOf))[0]; if (c) applyTarget(game, d, c, { action: 'damage', n, what: 'creature' }, h.inst.name, defOf, a); });
  a.typeHits = { turn: a.turn, n: Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v + (a.typeHits && a.typeHits.turn === a.turn ? a.typeHits.n[k] || 0 : 0)])) };
  for (const w of permanents(a)) {
    for (const l of oracleLines(w, defOf)) {
      let m;
      if ((m = NEAR.PIRATE_TREASURE.exec(l)) && hits.some(h => isA(h.inst, m[1]))) artifactTokens(a, { name: w.name }, 1, 'treasure');
      if ((m = NEAR.PIRATE_STEAL.exec(l)) && hits.some(h => isA(h.inst, m[1]))) { const got = stealTop(a, d, 1, { turn: a.turn, anyMana: true }); G.log(a, `${w.name}: took ${got.length ? got[0].name : 'nothing'}.`); }
      if (NEAR.CAZUR.test(l)) hits.forEach(h => { if (h.inst.zone === 'battlefield') G.counter(a, h.inst.iid, '+1/+1', 1, { effect: true }); });
      if (NEAR.EDRIC.test(l)) G.drawCards(a, hits.length, a !== game);
      const ex = NEAR.ELBRUS.exec(l);
      if (ex && w.attachedTo && hits.some(h => h.inst.iid === w.attachedTo) && !w.flipped) { G.detach(a, w.iid, true); transformNow(a, w, defOf); }
      if (NEAR.SKULK_HIT.test(l) && d !== a) hits.filter(h => stats(h.inst, factsOf(h.inst, defOf)).kw.has('skulk')).forEach(() => { G.counter(a, w.iid, '+1/+1', 1, { effect: true }); G.drawCards(a, 1, a !== game); });
      if (NEAR.BEAST.test(l)) hits.filter(h => h.inst.owner && h.inst.owner === roleOf(d)).forEach(() => { w.tapped = false; w.tappedFor = null; G.drawCards(a, 1, a !== game); });
      if (NEAR.GOADED_HIT.test(l)) hits.filter(h => h.inst.goad).forEach(() => runEffect(a, 'investigate', { self: w, defOf }));
      if (NEAR.MARCUS.test(l)) hits.forEach(h => { if (((h.inst.counters || {})['+1/+1'] || 0) > 0) G.drawCards(a, 1, a !== game); else if (h.inst.zone === 'battlefield') G.counter(a, h.inst.iid, '+1/+1', 1, { effect: true }); });
    }
  }
}
// Renown N: the first time it deals combat damage to a player, it gets N +1/+1 counters and becomes renowned ("When this creature becomes renowned, …").
function renownHits(game, s, hits, defOf, ctx) {
  for (const h of hits) {
    const c = h.inst;
    const r = !c.renowned && oracleLines(c, defOf).map(l => /^renown (\d+)$/i.exec(l)).find(Boolean);
    if (!r || c.zone !== 'battlefield') continue;
    c.renowned = true;
    G.counter(s, c.iid, '+1/+1', Number(r[1]), { effect: true });
    G.log(s, `${c.name} became renowned.`);
    for (const l of oracleLines(c, defOf)) { const m = NEAR.RENOWNED.exec(l); if (m) fireOn(game, s, c, 'became renowned', m[1], s === game ? ctx : null, defOf); }
  }
}
function oppCombatDamage(game, hits, defOf) {
  if (!hits.length) return;
  teysaHits(game, game, game.bot.s, hits, defOf);
  renownHits(game, game.bot.s, hits, defOf, null);
  nearHits(game, game.bot.s, game, hits, defOf, null);
  hitDraws(game, hits);
  const s = game.bot.s;
  hits.forEach(h => { h.inst.hitTurn = s.turn; }); // Steel Hellkite, Hope of Ghirapur
  turfWar(game, s, game, hits.length, defOf); // Turf War
  if (hits.some(h => /^gollum, obsessed stalker$/i.test(h.inst.name))) game.hitByGollum = true; // Gollum's end step
  if (s.crownOnHit === s.turn) { becomeMonarch(s); G.log(s, 'Forth Eorlingas!: Opp becomes the monarch.'); }
  heistTreasure(game, s, hits, defOf);
  for (const inst of permanents(s)) {
    for (const line of oracleLines(inst, defOf)) {
      const h = hitTrigger(line, inst, hits);
      const d = h && destroyTheirs(h.effect);
      if (h && !d) runFor(game, s, inst, h.effect, 'combat damage to you', null, defOf, h.times);
      if (!d) continue;
      const pick = destroyable(game, d).sort((a, b) => ((defOf(b.id) || {}).cmc || 0) - ((defOf(a.id) || {}).cmc || 0))[0];
      if (!pick) continue;
      G.log(s, `Opp's ${inst.name}: combat damage to you, so it destroys your ${pick.name}.`);
      moveYours(game, pick, 'graveyard');
    }
  }
}

// "Whenever this creature / a creature you control / one or more Cats you control (each with power
// greater than its base power) deals combat damage to a player, …" against hits [{ inst, st, card }].
// Returns { times, effect } when it triggers, or null.
function hitTrigger(line, inst, hits) {
  const felix = lastTables.filter(t => t && t.zones && permanents(t).includes(inst)).flatMap(t => permanents(t)).filter(c => oracleLines(c, lastDefOf).some(l => NEAR.FELIX.test(l))).length;
  const r = hitTriggerBase(line, inst, hits);
  if (r && felix) r.times = (r.times || 1) + felix; // Felix Five-Boots
  return r;
}
function hitTriggerBase(line, inst, hits) {
  // Goblin Lackey: "Whenever this creature deals damage to a player, …" (read here as its combat damage)
  // Inspired Skypainter: "When this creature enters and whenever one or more creature tokens you control deal combat damage to a player, …"
  const m = /^whenever (.+?) deals? (?:combat )?damage to (?:a player|an opponent|one or more players)(?: or battle)?, (?:you may )?(.+)$/i.exec(String(line).replace(/^when (?:this creature|.+?) enters and whenever /i, 'whenever '));
  if (!m) return null;
  const who = m[1].toLowerCase();
  if (who.includes('"')) return null; // Timothar: 'It gains "When this token deals combat damage to a player, …"' is the Bat's, not a trigger of its own
  // A token's base power is in its own P/T ("2/1"), not on a Scryfall card.
  const base = h => num(h.inst.custom && h.inst.custom.pt ? String(h.inst.custom.pt).split('/')[0] : h.card && h.card.power);
  const bigger = h => !/power greater than its base power/.test(who) || h.st.pow > base(h);
  let g;
  let times = 0;
  let effect = m[2];
  let hitters = null;
  if (who === 'your commander') times = hits.filter(h => h.inst.commander).length; // Jocasta
  else if ((g = /^one or more (.+?) you control/.exec(who))) {
    // Inspired Skypainter: "one or more creature tokens"; Primo: "… creatures you control with base power 0 …", "equal to the damage dealt".
    const base0 = / with base power 0$/i.exec(g[1]);
    const kind = base0 ? g[1].slice(0, base0.index) : g[1];
    const them = hits.filter(h => bigger(h) && (isA(h.inst, kind) || cardFits(h.inst, kind)) && (!base0 || base(h) === 0));
    times = them.length ? 1 : 0;
    const dealt = them.reduce((k, h) => k + Math.max(0, h.dmg != null ? h.dmg : hitOf(h.st)), 0);
    effect = effect.replace(/\bequal to the damage dealt\b/i, `equal to ${dealt}`)
      .replace(/\bwith mana value less than or equal to that damage\b/i, `with mana value ${dealt} or less`); // Broodcaller Scourge
  }
  else if ((g = /^(?:an?|another) (.+?) you control(?: with ([a-z]+(?: [a-z]+)?))?/.exec(who))) {
    // White Widow: "a creature you control with deathtouch"
    const kw = g[2] && KEYWORDS.includes(g[2]) ? g[2] : null;
    hitters = hits.filter(h => bigger(h) && isA(h.inst, g[1]) && !(/^another/.test(who) && h.inst === inst) && (!kw || h.st.kw.has(kw))).map(h => h.inst);
    times = hitters.length;
  } else if (isSelf(who, inst)) {
    const hit = hits.find(h => h.inst === inst);
    times = hit ? 1 : 0;
    // "draw cards equal to its toughness": the number, from its stats as it dealt the damage.
    if (hit) effect = effect.replace(/\bcards equal to (?:its|this creature's) (power|toughness)\b/i, (all, k) => `${Math.max(0, /power/i.test(k) ? hit.st.pow : hit.st.tou)} cards`);
    // Glint-Eye Nephilim, Xyris: "draw that many cards" (the damage it dealt); Photon: "add that much mana".
    if (hit) effect = effect.replace(/\bthat (?:many|much)\b/gi, String(Math.max(0, hit.dmg != null ? hit.dmg : hitOf(hit.st))));
    // Venerable Warsinger: "… with mana value X or less from your graveyard to the battlefield, where X is the amount of damage this creature dealt to that player"
    if (hit) effect = effect.replace(/ with mana value x or less (.+?), where x is the amount of damage (?:this creature|it|.+?) dealt to that player\.?$/i, (all, mid) => ` with mana value ${Math.max(0, hit.dmg != null ? hit.dmg : hitOf(hit.st))} or less ${mid}`);
    // Desmond Miles: "surveil X, where X is the amount of damage it dealt to that player".
    if (hit) effect = effect.replace(/\b(surveil|scry|draw|mill) x(?: cards)?, where x is the amount of damage (?:it|this creature|[^,]+?) dealt to that player\b/i, (all, verb) => `${verb} ${Math.max(0, hit.dmg != null ? hit.dmg : hitOf(hit.st))}${/draw|mill/i.test(verb) ? ' cards' : ''}`);
  }
  return times ? { times, effect, hitters } : null;
}

// "destroy up to one target artifact or enchantment that player controls" → 'artifact or enchantment'.
const destroyTheirs = effect => {
  const m = /^destroy (?:up to one|target) (?:target )?(.+?) that player controls\.?$/i.exec(effect.trim());
  return m ? m[1] : null;
};
// The permanents on a table that fit a phrase like "artifact or enchantment".
const destroyable = (s, what) => permanents(s).filter(c => what.split(/\s+or\s+/i).some(w => isA(c, w)));

// A Vehicle's crew number ("Crew 3"), or null.
function crewOf(inst, defOf) {
  const m = /^crew (\d+)/im.exec(String((defOf(inst.id) || {}).oracle || ''));
  // Kotori, Pilot Prodigy: "Vehicles you control have crew 2." (the lower crew counts)
  const t = lastTables.find(x => x && x.zones && x.cards[inst.iid] === inst);
  const given = t && G.isVehicle(inst) ? permanents(t).flatMap(c => oracleLines(c, defOf).map(l => NEAR.CREW_ALL.exec(l)).filter(Boolean).map(x => Number(x[1]))) : [];
  const all = [...(m ? [Number(m[1])] : []), ...(inst.crewN ? [inst.crewN] : []), ...given]; // Imposter Mech's copy: crewN
  return all.length ? Math.min(...all) : null;
}
// "Whenever this Vehicle becomes crewed, …" (Mobilizer Mech): app.js's crew, once v on table s is crewed.
function crewedNow(game, s, v, defOf) {
  for (const l of oracleLines(v, defOf)) {
    const cf = NEAR.CREWED_FIRST.exec(l); // Mindlink Mech
    if (cf && v.crewedTurn !== s.turn) { v.crewedTurn = s.turn; runFor(game, s, v, cf[1], 'became crewed', s === game ? { other: game.bot && game.bot.s, defOf } : null, defOf); continue; }
    const m = NEAR.CREWED.exec(l);
    if (m) runFor(game, s, v, m[1], 'became crewed', s === game ? { other: game.bot && game.bot.s, defOf } : null, defOf);
  }
}

// Activated abilities a menu can offer: "{2}, {T}, Remove four charge counters from this: You gain 2 life and draw a card."
// Costs it knows: mana, {T}, removing counters from itself, paying life, sacrificing itself, discarding cards.
// Returns [{ text, mana, tap, remove: { n, kind } | null, life, sacrifice, discard, effect }]. Mana abilities ("Add …") are left out.
function activatedAbilities(inst, defOf) {
  const out = [];
  if (silenced(inst)) return out; // Arrest
  for (const raw of oracleLines(inst, defOf)) {
    if (/^station$/i.test(raw)) {
      out.push({ text: 'Station: tap another untapped creature you control for charge counters equal to its power', mana: '', tap: false, remove: null, life: 0, sacrifice: false, discard: 0,
        tapOthers: { n: 1, what: 'creature' }, station: true, effect: "put charge counters equal to the tapped creature's power on this spacecraft. activate only as a sorcery" });
      continue;
    }
    // Outlast {W} (Abzan Falconer): "{W}, {T}: Put a +1/+1 counter on this creature. Outlast only as a sorcery."
    const outlast = /^outlast ((?:\{[^}]+\})+)$/i.exec(raw);
    if (outlast) {
      out.push({ text: `Outlast ${outlast[1]}`, mana: outlast[1], tap: true, remove: null, life: 0, sacrifice: false, discard: 0, effect: 'put a +1/+1 counter on this creature. activate only as a sorcery' });
      continue;
    }
    // Boast (Broadside Bombardiers; plainLine keeps the word): only if this creature attacked this turn.
    const boast = /^boast\s*[—-]\s*(.+)$/i.exec(raw);
    const line = boast ? boast[1] : raw;
    const m = /^([^:"]+):\s*(.+)$/.exec(line);
    const loyal = m && /^[+−-]?(\d+|x)$/i.test(m[1].trim()); // planeswalkers: "+1: …", "−X: …", "0: Add {C}{C}{C}."
    // Mana abilities are left out, except one that takes X counters (Crucible of the Spirit Dragon: you say how many).
    // Ones game.js can't tap for (Skirk Prospector: "Sacrifice a Goblin: Add {R}."; Howlsquad Heavy: "{T}: Add {R} for each Goblin
    // you control.") you activate, filling your mana pool.
    const pool = m && !G.manaAbility(inst.name, line) && (/^sacrifice an? \w+$/i.test(m[1].trim()) || /^add \{[WUBRGC]\} for each\b/i.test(m[2]) || /\bexert\b/i.test(m[1])
      || /^add x mana\b.*, where x is\b/i.test(m[2]) // Selvala: "Add X mana in any combination of colors, where X is the greatest power among creatures you control."
      || /^\{T\}, pay \w+ life$/i.test(m[1].trim()) // Ifnir Deadlands (game.js's lifeColors)
      || /^(?:\{T\}, )?pay (?:\{E\})+$/i.test(m[1].trim()) // Aether Hub: "{T}, Pay {E}: Add one mana of any color."
      || /^remove an? [\w+/-]+ counter from (?:this \w+|it)$/i.test(m[1].trim()) // Pentad Prism, Crystalline Crawler
      || /^\{T\}, remove any number of [\w+/-]+ counters from (?:this \w+|it)$/i.test(m[1].trim()) // Mage-Ring Network (you say X)
      || /\btap x untapped tokens you control$/i.test(m[1].trim())
      || /^\{T\}, sacrifice x \w+$/i.test(m[1].trim()) // Springjack Pasture (app.js asks X)
      || /^remove (\w+) \+1\/\+1 counters from (?:ramos|this \w+|it)$/i.test(m[1].trim()) // Ramos, Dragon Engine
      || /^add \{C\} for each card you've drawn this turn\.?$/i.test(m[2].trim()) // Kydele
      || /^pay \d+ life$/i.test(m[1].trim()) // Treasonous Ogre: "Pay 3 life: Add {R}."
      || (/^\{\d+\}, \{T\}$/i.test(m[1].trim()) && /^add (?:\{[WUBRGC]\}){2,}\. spend this mana only to cast instant and\/or sorcery spells\.?$/i.test(m[2].trim())) // Cormela (the restriction isn't kept)
      || (/^\{1\}, \{T\}$/i.test(m[1].trim()) && /^add two mana of different colors\. spend this mana only to cast planeswalker spells\.?$/i.test(m[2].trim())) // Interplanar Beacon
      || (/^\{T\}$/i.test(m[1].trim()) && /^add two mana in any combination of colors\.?$/i.test(m[2].trim())) // Sage of the Maze
      || /^\{1\}\{U\}, \{T\}, exile seven cards from your graveyard$/i.test(m[1].trim()) // Sunken Palace
      || (/^tap an untapped artifact you control$/i.test(m[1].trim()) && /^add \{U\}\.?$/i.test(m[2].trim())) // Urza, Lord High Artificer
      || (/^tap an untapped blue creature you control$/i.test(m[1].trim()) && /^add \{C\}\{C\}\./i.test(m[2].trim())) // Grand Architect (the restriction isn't kept)
      || /^\{T\}, tap an untapped artifact or creature you control$/i.test(m[1].trim()) // Moonsnare Prototype
      || (/^\{[WUBRG]\}, \{T\}$/i.test(m[1].trim()) && /^add (?:\{C\})+\.?$/i.test(m[2].trim())) // Apprentice Wizard
      || /^\{T\}, sacrifice (?:an?|another) \w+$/i.test(m[1].trim()) // Orcish Lumberjack: "{T}, Sacrifice a Forest: Add three mana …"; Master of Dark Rites: "another creature"
      || /^exile an? \w+ you control$/i.test(m[1].trim()) // Food Chain: "Exile a creature you control: Add X mana …"
      || /^add an amount of \{[WUBRGC]\} equal to\b/i.test(m[2]) // Marwyn, the Nurturer
      || /^add one mana of any type that a land you control could produce\. if this creature has a \+1\/\+1 counter on it\b/i.test(m[2])); // Incubation Druid
    if (!m || (/^add\b/i.test(m[2]) && !loyal && !/\bremove x\b/i.test(m[1]) && !pool) || /^(equip|crew|cycling|ward)\b/i.test(m[1])) continue;
    const ab = { text: line, mana: '', tap: false, remove: null, life: 0, sacrifice: false, discard: 0, effect: m[2] };
    if (loyal) {
      const k = m[1].trim().replace('−', '-');
      ab.loyalty = /x/i.test(k) ? 'x' : Number(k);
      out.push(ab);
      continue;
    }
    let ok = true;
    for (const part of m[1].replace(/\bartifacts, creatures, and planeswalkers\b/i, 'artifacts, creatures, and planeswalkers'.replace(/, (?:and )?/g, ' or ')) // Tekuthal's list is one cost
      .replace(/ and (sacrifice (?:it|this \w+))$/i, ', $1') // Grimoire of the Dead: "Remove three study counters from Grimoire of the Dead and sacrifice it"
      .replace(/ and (exile (?:it|this \w+))$/i, ', $1') // Hourglass of the Lost: "Remove X time counters from this artifact and exile it"
      .replace(/^(.*sacrifice (?:it|this \w+)) and (\w+) (\w+) tokens$/i, '$1, sacrifice $2 $3s') // Glass-Cast Heart: "Sacrifice this artifact and thirteen Blood tokens"
      .split(/,\s*/)) {
      let c;
      if (/^(\{[^}]+\})+$/.test(part) && part !== '{T}') ab.mana += part;
      else if ((c = /^waterbend ((?:\{[^}]+\})+)$/i.exec(part))) ab.mana += c[1]; // waterbend (its tapping help isn't kept)
      else if (part === '{T}') ab.tap = true;
      else if ((c = new RegExp(`^remove ${COUNT} ([\\w+/-]+) counters? from (.+)$`, 'i').exec(part)) && isSelf(c[3], inst)) ab.remove = { n: toNumber(c[1]), kind: c[2].toLowerCase() };
      else if ((c = /^pay (\d+) life$/i.exec(part))) ab.life = Number(c[1]);
      else if ((c = /^sacrifice x (other )?(\w+?)s$/i.exec(part))) { ab.sacX = singular(c[2]); if (c[1]) ab.sacXOther = true; } // Chatterfang, Insatiable Frugivore (app.js asks X); Champion of Stray Souls: "X other creatures"
      else if ((c = /^tap x untapped (\w+?)s you control$/i.exec(part))) ab.tapX = c[1].toLowerCase(); // Hazel of the Rootbloom: 'token'; Aryel: 'knight'
      else if ((c = /^remove (\w+) counters from among other artifacts or creatures or planeswalkers you control$/i.exec(part))) ab.removeAmong = toNumber(c[1]); // Tekuthal (app.js takes them)
      else if ((c = /^remove (\w+) counters from among creatures you control$/i.exec(part))) ab.removeAmong = toNumber(c[1]); // Tayam (read as Tekuthal's)
      else if ((c = /^exile (\w+) creature cards from a single graveyard$/i.exec(part)) && toNumber(c[1])) ab.effect = `exile ${c[1]} creature cards from a single graveyard. ${ab.effect}`; // Night Soil (paid as it resolves)
      else if (/^remove x counters from an artifact or creature you control$/i.test(part)) ab.removeAnyX = true;
      else if (/^pay x \{E\}$/i.test(part)) ab.energyX = true; // Sphinx of the Revelation (app.js asks X)
      // Fain, Ghave, Hexavus, Scholar of New Horizons: "Remove a (+1/+1) counter from a creature (another creature, a permanent) you control" (app.js
      // takes it from the one with the most); Vish Kal: "Remove all +1/+1 counters from Vish Kal" (removeAllSelf)
      else if ((c = /^remove a ([\w+/-]+) counter or a [\w+/-]+ counter from a permanent you control$/i.exec(part))) ab.removeFrom = { kind: c[1].toLowerCase(), another: false, what: 'permanent' }; // Ion Storm
      else if ((c = /^remove an? (?:([\w+/-]+) )?counter from (a|another) (creature|permanent) you control$/i.exec(part))) ab.removeFrom = { kind: c[1] ? c[1].toLowerCase() : null, another: /another/i.test(c[2]), what: c[3].toLowerCase() };
      else if ((c = /^remove all ([\w+/-]+) counters from (.+)$/i.exec(part)) && isSelf(c[2], inst)) ab.removeAllSelf = c[1].toLowerCase();
      else if ((c = /^pay ((?:\{E\})+|(\w+) \{E\})$/i.exec(part))) ab.energy = c[2] ? toNumber(c[2]) : c[1].match(/\{E\}/gi).length; // app.js checks and pays it
      else if ((c = /^sacrifice (.+)$/i.exec(part)) && isSelf(c[1], inst)) ab.sacrifice = true;
      else if ((c = /^exile (.+)$/i.exec(part)) && isSelf(c[1], inst)) ab.exileSelf = true; // Underdark Rift
      else if ((c = /^exile an? (.+?) you control$/i.exec(part))) ab.exileOther = singular(c[1]); // Food Chain (app.js asks which; g.lastExiledMv)
      else if ((c = /^exert (.+)$/i.exec(part)) && isSelf(c[1], inst)) ab.exert = true; // Arena of Glory (app.js: it skips your next untap)
      else if ((c = /^return (.+?) to its owner's hand$/i.exec(part)) && isSelf(c[1], inst)) ab.bounceSelf = true; // Rootha, Mercurial Artist (app.js)
      // Whirler Rogue, Cryptbreaker: "Tap two untapped artifacts you control"; Master Transmuter: "Return an artifact you control to its owner's hand"
      else if ((c = /^tap another untapped (.+?) you control$/i.exec(part))) ab.tapOthers = { n: 1, what: singular(c[1]) }; // Kumena
      else if (/^roll a d\d+$/i.test(part)) ab.rolls = true; // Clay Golem (the roll is its effect's)
      else if (/^sacrifice an artifact, creature, or land$/i.test(part)) ab.sacOther = 'creature'; // Greater Gargadon (read as a creature)
      else if (/^exile two creature cards from your graveyard$/i.test(part)) ab.effect = `exile two of your creature cards with this. ${ab.effect}`; // Coin of Fate (paid as it resolves)
      else if (/^mill a card$/i.test(part)) ab.effect = `mill a card. ${ab.effect}`; // The Warring Triad
      else if (/^exile two cards from your graveyard$/i.test(part)) ab.effect = `exile two cards from your graveyard. ${ab.effect}`; // Varina
      else if (/^exile three cards from your graveyard$/i.test(part)) ab.effect = `exile three of your graveyard cards. ${ab.effect}`; // Mines of Moria
      else if ((c = /^collect evidence (\d+)$/i.exec(part))) ab.effect = `collect evidence ${c[1]}. ${ab.effect}`; // Forensic Researcher
      else if (/^return three snow lands you control to their owner's hand$/i.test(part)) ab.effect = `return three of your snow lands. ${ab.effect}`; // Icebreaker Kraken
      else if (/^tap an untapped blue creature you control$/i.test(part)) ab.effect = `tap your untapped blue creature. ${ab.effect}`; // Grand Architect
      else if (/^tap an untapped artifact or creature you control$/i.test(part)) ab.effect = `tap your untapped artifact or creature. ${ab.effect}`; // Moonsnare Prototype
      else if (/^tap an untapped artifact you control$/i.test(part)) ab.effect = `tap your untapped artifact. ${ab.effect}`; // Urza, Lord High Artificer
      else if (/^exile another nontoken artifact creature you control$/i.test(part)) ab.effect = 'curie copies an exiled artifact creature'; // Curie
      else if (/^remove a counter from a nonland permanent you control$/i.test(part)) ab.effect = `remove a counter from your nonland permanent. ${ab.effect}`; // O'aka
      else if (/^discard a card with mana value x$/i.test(part)) ab.effect = 'discard a match to counter the spell'; // Kozilek, the Great Distortion
      else if (/^exile seven cards from your graveyard$/i.test(part)) ab.effect = `exile seven of your graveyard cards. ${ab.effect}`; // Sunken Palace (paid as it resolves)
      else if (/^exile a face-down permanent you control face up$/i.test(part)) ab.effect = `exile your face-down permanent face up to play. ${ab.effect}`; // Primordial Mist (paid as it resolves)
      else if ((c = /^return (\w+) lands you control to their owner's hand$/i.exec(part)) && toNumber(c[1])) ab.effect = `return ${c[1]} lands you control to their owner's hand. ${ab.effect}`; // Uyo (paid as it resolves)
      else if ((c = /^tap (\w+) untapped (.+?) you control$/i.exec(part)) && toNumber(c[1])) ab.tapOthers = { n: toNumber(c[1]), what: singular(c[2]) };
      // Halo Fountain: "Untap a tapped creature you control", "Untap fifteen tapped creatures you control" (app.js: you pick them)
      else if ((c = /^untap (\w+) tapped (.+?) you control$/i.exec(part)) && toNumber(c[1])) ab.untapOthers = { n: toNumber(c[1]), what: singular(c[2]) };
      else if ((c = /^return an? (.+?) you control to its owner's hand$/i.exec(part))) ab.bounceOther = singular(c[1]);
      // War Room: "Pay life equal to the number of colors in your commanders' color identity"
      else if (/^pay life equal to the number of colors in your commanders' color identity$/i.test(part)) ab.lifeIdentity = true;
      // Mazemind Tome: "Put a page counter on this artifact"
      else if ((c = /^put an? ([\w+/-]+) counter on (.+)$/i.exec(part)) && isSelf(c[2], inst)) ab.addCounter = c[1].toLowerCase();
      else if ((c = /^remove x ([\w+/-]+) counters from (.+)$/i.exec(part)) && isSelf(c[2], inst)) ab.removeX = c[1].toLowerCase(); // Crucible of the Spirit Dragon
      else if (/^exile an artifact card with mana value x from your graveyard$/i.test(part)) ab.exileGraveX = 'artifact';
      else if (/^unattach (?:this equipment|it)$/i.test(part)) ab.unattach = true; // Sunforger: its effect unattaches it
      else if ((c = /^remove (\w+) ([\w+/-]+) counters from (.+)$/i.exec(part)) && isSelf(c[3], inst) && toNumber(c[1])) ab.remove = { n: toNumber(c[1]), kind: c[2].toLowerCase() }; // Trenzalore Clocktower: twelve
      else if (/^exile x creature cards from your graveyard$/i.test(part)) ab.effect = `exile X creature cards from your graveyard for olag. ${ab.effect}`; // Ludevic (X: what you pay)
      else if (/^exile a card from your graveyard$/i.test(part)) ab.effect = `exile your least useful graveyard card. ${ab.effect}`; // Sigarda, Heron's Grace (the effect exiles it)
      else if (/^reveal the player you chose$/i.test(part)) {} // Guardian Archon (one opponent)
      else if (/^put this creature on the bottom of its owner's library$/i.test(part)) ab.effect = `put this creature on the bottom of its owner's library. ${ab.effect}`; // Timestream Navigator
      else if (/^put a card an opponent owns from exile into that player's graveyard$/i.test(part)) ab.effect = `put a card the opponent owns from exile into its graveyard. ${ab.effect}`; // Void Attendant // Osgir: its effect exiles the card (settleNear)
      else if ((c = /^remove any number of ([\w+/-]+) counters from (.+)$/i.exec(part)) && isSelf(c[2], inst)) { ab.removeX = c[1].toLowerCase(); ab.effect = ab.effect.replace(/^add \{([WUBRGC])\} for each [\w+/-]+ counter removed this way\.?$/i, 'add X {$1}'); } // Mage-Ring Network
      // Towering Titan: "Sacrifice a creature with defender"; Piper of the Swarm: "Sacrifice three Rats"
      else if ((c = /^sacrifice (an?|another|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen) (.+)$/i.exec(part))) { ab.sacOther = c[2]; ab.sacCount = toNumber(c[1]) || 1; } // Glass-Cast Heart: "thirteen Blood tokens"
      else if ((c = new RegExp(`^discard ${COUNT} cards?(?: from your hand)?$`, 'i').exec(part))) ab.discard = toNumber(c[1]);
      else if (/^discard x cards$/i.test(part)) ab.discardX = true; // Gix (app.js asks for X)
      else if (/^discard your hand$/i.test(part)) ab.discardHand = true; // Slate of Ancestry (app.js discards it all)
      else if ((c = /^discard an? (\w+) card$/i.exec(part))) { ab.discard = 1; ab.discardWhat = c[1].toLowerCase(); } // Floral Evoker
      else if (/^exile x cards from your graveyard$/i.test(part)) ab.exileGraveX = true; // Necropolis Fiend (app.js: X from {X})
      else if ((c = /^exile an? (\w+(?: or \w+)?) card from your graveyard$/i.exec(part))) ab.exileGraveCard = c[1].toLowerCase(); // Ashnod, Flesh Mechanist (app.js: the cheapest one)
      // The Duke, Rebel Sentry: "Remove a counter from The Duke" (any kind: app.js takes one of the kind it has most of)
      else if ((c = new RegExp(`^remove ${COUNT} counters? from (.+)$`, 'i').exec(part)) && isSelf(c[2], inst)) ab.remove = { n: toNumber(c[1]), kind: 'any' };
      // Shelob, Dread Weaver: "Put a creature card exiled with Shelob into its owner's graveyard" (app.js takes one: exiledToGrave)
      else if ((c = /^put an? (\w+) card exiled with (.+?) into its owner's graveyard$/i.exec(part)) && isSelf(c[2], inst)) ab.exiledToGrave = c[1].toLowerCase();
      else { ok = false; break; }
    }
    // Rules about using it, in its text: Tamiyo's Logbook ("This ability costs {1} less to activate for each other
    // artifact you control"), Endless Atlas and Speaker of the Heavens ("Activate only if …").
    const less = /\bthis ability costs \{(\d+)\} less to activate for each (?:other )?(\w+(?: creature)?) you control\b/i.exec(ab.effect); // Mirror of Galadriel: "each legendary creature"
    if (less) ab.lessFor = { n: Number(less[1]), what: less[2].toLowerCase() };
    // Exploding Barrel: "This ability costs {1} less to activate for each pressure counter on this artifact."
    const lessC = /\bthis ability costs \{(\d+)\} less to activate for each ([\w+/-]+) counter on (?:this \w+|it)\b/i.exec(ab.effect);
    if (lessC) ab.lessCounter = { n: Number(lessC[1]), kind: lessC[2].toLowerCase() };
    // Loreseeker's Stone: "… {1} more to activate for each card in your hand."; Pteramander: "… {1} less to activate for each instant and sorcery card in your graveyard."
    const moreH = /\bthis ability costs \{(\d+)\} more to activate for each card in your hand\b/i.exec(ab.effect);
    if (moreH) ab.moreHand = Number(moreH[1]);
    const lessG = /\bthis ability costs \{(\d+)\} less to activate for each (.+?) cards? in your graveyard\b/i.exec(ab.effect);
    if (lessG) ab.lessGrave = { n: Number(lessG[1]), kinds: lessG[2].split(/\s+and\s+|\s+or\s+|,\s*/).filter(Boolean) };
    const only = /\bactivate only (?:as a sorcery and only )?if (.+?)(?: and only as a sorcery)?\.?$/i.exec(ab.effect); // Hall of Oracles: "only as a sorcery and only if …"
    if (only && condition(null, only[1]) !== null) ab.onlyIf = only[1];
    if (boast) ab.onlyIf = 'this creature attacked this turn';
    // Dragonkin Berserker: "Boast abilities you activate cost {1} less to activate for each Dragon you control."
    const boastLess = boast && oracleLines(inst, defOf).map(l => BOAST_DISCOUNT.exec(l)).find(Boolean);
    if (boastLess) ab.lessFor = { n: Number(boastLess[1]), what: singular(boastLess[2]).toLowerCase() };
    if (ab.removeAnyX && /^choose one\b/i.test(ab.effect)) ab.effect = 'put x charge counters on target artifact or x +1/+1 counters on target creature. activate only as a sorcery';
    if (ok) out.push(ab);
  }
  return out;
}
