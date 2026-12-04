/*
 * The computer opponent (Opp), part 11 of 11: 11-limits.js
 *
 * Rules that limit attacks and blocks, costs and graveyards for a few cards, and the combat steps.
 * Last, Bot: everything the other files (game.js, app.js, autoplay.js, coverage.js) use.
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';

// ---------- rules that limit attacks and blocks ----------

// Arboria: "Creatures can't attack a player unless that player cast a spell or put a nontoken
// permanent onto the battlefield during their last turn." (game.js keeps s.actedTurn.)
const ARBORIA = /^creatures can't attack a player unless that player cast a spell or put a nontoken permanent onto the battlefield during (?:his or her|their) last turn\.?$/i;
// Mirri, Weatherlight Duelist: "As long as Mirri is tapped, no more than one creature can attack
// you each combat." Silent Arbiter: "No more than one creature can attack each combat."
const ATTACK_CAP = /^(?:as long as (.+?) is (un)?tapped, )?no more than (\w+) creatures? can attack( you)?(?: each combat)?\.?$/i;
const BLOCK_CAP = /^(?:as long as (.+?) is (un)?tapped, )?no more than (\w+) creatures? can block(?: each combat)?\.?$/i;
// Mirri: "Whenever Mirri attacks, each opponent can't block with more than one creature this combat."
const ATTACK_BLOCK_CAP = /^whenever (.+?) attacks, (?:each opponent|defending player) can't block with more than (\w+) creatures? this combat\.?$/i;
// Ghostly Prison, Propaganda: "Creatures can't attack you unless their controller pays {2} for each creature they control that's attacking you."
const ATTACK_TAX = /^creatures can't attack you(?: or planeswalkers you control)? unless their controller pays \{(\d+)\} for each (?:creature they control that's attacking you|of those creatures)\.?$/i;
// Thalia: "Noncreature spells cost {1} more to cast." Also "… spells your opponents cast cost {1} more to cast."
// Geist-Fueled Scarecrow: "Creature spells you cast cost {1} more to cast." (only its controller's)
const SPELL_TAX = /^(?:(.+?) )?spells( your opponents cast| you cast)? cost \{(\d+)\} more to cast\.?$/i;
// Sulfuric Vortex, Erebos: "Players can't gain life." / "Your opponents can't gain life."
// (Sulfuric Vortex's own words: "If a player would gain life, that player gains no life instead.")
const NO_GAIN = /^(?:(players|your opponents|you) can't gain life|if (a player|an opponent) would gain life, that player gains no life instead)\.?$/i;
const holds = (who, untapped, inst) => !who || (isSelf(who, inst) && !inst.tapped === !!untapped);
const lower = (a, n) => (a == null ? n : Math.min(a, n));

// What one table's own cards say about combat: { arboria: it has one, acted: this player cast a
// spell or put a nontoken permanent onto the battlefield during their latest turn, attackCap: the
// most creatures that can attack this player, allAttackCap: … that can attack at all, blockCap }
// (null: no limit). Online, each player sends theirs with their table.
// attackTax: what each creature attacking this player costs (Ghostly Prison). spellTaxes: [{ what,
// n, opps }] (Thalia; opps: only other players' spells). noGain: { all, opps, self }, who can't gain life.
const NO_GAIN_WHO = { players: 'all', 'a player': 'all', 'your opponents': 'opps', 'an opponent': 'opps', you: 'self' };
// Champions of Minas Tirith: "At the beginning of combat on each opponent's turn, if you're the monarch, that opponent may pay {X}, where X
// is the number of cards in their hand. If they don't, they can't attack you this combat." (handTax: attacking this player costs the
// attacker's hand size once, paid as they attack)
const CHAMPIONS = /^at the beginning of combat on each opponent's turn, if you're the monarch, that opponent may pay \{x\}, where x is the number of cards in their hand\. if they don't, they can't attack you this combat\.?$/i;
const isMonarchTable = s => !!s.monarch && lastTables.filter(t => t !== s).every(t => !t.monarch || s.monarch >= t.monarch);
function tableRules(s, defOf) {
  const out = { arboria: false, acted: s.actedTurn === s.turn, attackCap: null, allAttackCap: null, blockCap: null, attackTax: 0, spellTaxes: [], noGain: {},
    blockTax: s.warCadence && s.warCadence.turn === s.turn ? s.warCadence.n : 0 }; // War Cadence
  { const o = lastTables.find(t => t && t.zones && t !== s); if (s.warTax && o && o.turn === s.warTax.oppTurn && s.turn === s.warTax.myTurn) out.attackTax += s.warTax.n; } // War Tax
  for (const inst of permanents(s)) {
    for (const line of oracleLines(inst, defOf)) {
      let m;
      const u = UNTAPPED_ONLY.exec(line);
      if (u && isSelf(u[1], inst) && ATTACK_TAX.test(u[2])) { if (!inst.tapped) out.attackTax += Number(ATTACK_TAX.exec(u[2])[1]); continue; } // Archangel of Tithes
      if ((m = ATTACK_TAX.exec(line))) out.attackTax += Number(m[1]);
      else if ((m = SPELL_TAX.exec(line)) && !/\btarget/i.test(line)) out.spellTaxes.push({ what: (m[1] || '').trim(), n: Number(m[3]), opps: /opponents/i.test(m[2] || ''), own: /you cast/i.test(m[2] || '') });
      else if ((m = B29.TITHE_TAKER.exec(line)) && !s.offTurn) out.spellTaxes.push({ what: '', n: Number(m[1]), opps: true, own: false }); // Tithe Taker (its own turn)
      else if ((m = NO_GAIN.exec(line))) out.noGain[NO_GAIN_WHO[(m[1] || m[2]).toLowerCase()]] = true;
      else if (ARBORIA.test(line)) out.arboria = true;
      else if (CHAMPIONS.test(line) && isMonarchTable(s)) out.handTax = true; // Champions of Minas Tirith
      else if ((m = ATTACK_CAP.exec(line)) && holds(m[1], m[2], inst) && toNumber(m[3])) {
        if (m[4]) out.attackCap = lower(out.attackCap, toNumber(m[3]));
        else out.allAttackCap = lower(out.allAttackCap, toNumber(m[3]));
      } else if ((m = BLOCK_CAP.exec(line)) && holds(m[1], m[2], inst) && toNumber(m[3])) out.blockCap = lower(out.blockCap, toNumber(m[3]));
    }
  }
  if (s.noAttackTurn === s.turn && !s.offTurn) out.allAttackCap = 0; // Call for Aid: "You can't attack that player this turn."
  return out;
}

// Attacking one player. all: every table's tableRules; defender: that player's.
// Returns { cap: the most creatures that can attack them (0: none, Infinity: no limit), why,
// tax: mana to pay for each one (Ghostly Prison) }.
function attackRules(all, defender) {
  const tax = defender.attackTax || 0;
  if (!defender.acted && all.some(r => r.arboria)) return { cap: 0, tax, why: "Arboria: they didn't cast a spell or put a nontoken permanent onto the battlefield during their last turn" };
  let cap = defender.attackCap == null ? Infinity : defender.attackCap;
  let why = cap < Infinity ? `no more than ${cap} creature${cap === 1 ? '' : 's'} can attack them each combat` : '';
  const all1 = all.reduce((n, r) => lower(n, r.allAttackCap), null);
  if (all1 != null && all1 < cap) { cap = all1; why = `no more than ${cap} creature${cap === 1 ? '' : 's'} can attack each combat`; }
  if (tax) why = `${why ? why + '; ' : ''}attacking them costs {${tax}} for each creature`;
  if (defender.handTax) why = `${why ? why + '; ' : ''}attacking them costs {X}, X the cards in your hand`;
  return { cap, why, tax, handTax: !!defender.handTax };
}

// Does a spell fit words like "noncreature", "creature", "instant or sorcery", "multicolored"? ('' fits any.)
// Words it doesn't know ("kicked", "with mana value 4 or greater") never fit.
function spellFits(spell, what, defOf) {
  if (!what) return true;
  const types = typeWords(spell);
  const card = (spell.bot && Array.isArray(spell.bot.colors) ? spell.bot : null) || defOf(spell.id) || {};
  const colors = colorsOf(card);
  const word = w => {
    if (w === 'multicolored') return colors.length > 1;
    if (w === 'monocolored') return colors.length === 1;
    if (w === 'colorless') return !colors.length;
    if (w === 'colored') return colors.length > 0; // Ancient Cornucopia: "a spell that's one or more colors"
    if (w === 'xcost') return hasX(spell, defOf); // "a spell with {X} in its mana cost"
    if (PRO_COLORS[w]) return colors.includes(PRO_COLORS[w]);
    const not = /^non-?(.+)$/.exec(w);
    if (not) return !types.includes(singular(not[1]));
    return /^[a-z]+$/.test(w) && types.includes(singular(w));
  };
  // "instant, sorcery, or Villain" is a list of three (Lady Loki); other commas only join words ("nonartifact, nonblack").
  const list = /,\s*or\s+/i.test(what) ? what.toLowerCase().replace(/,\s*(?:or\s+)?/g, ' or ') : what.toLowerCase().replace(/,/g, '');
  return list.split(/\s+(?:and\/or|or|and)\s+/)
    .some(alt => alt.split(/\s+/).filter(Boolean).every(word));
}

// The extra a spell costs because of Thalia and the like. all: [{ rules, own }], own being the
// table of whoever casts it.
const spellTax = (all, spell, defOf) => all.reduce((n, t) => n + t.rules.spellTaxes
  .filter(x => (!x.opps || !t.own) && (!x.own || t.own) && spellFits(spell, x.what, defOf)).reduce((m, x) => m + x.n, 0), 0);

// The most creatures a player can block with this combat: from any table (Silent Arbiter) and from
// the attackers themselves (Mirri attacking). attackers: [inst] on table s. Returns { cap, why } (cap Infinity: no limit).
// tax: mana the blocking player pays for each creature that blocks (Archangel of Tithes attacking).
function blockRules(all, attackers, defOf) {
  let cap = all.reduce((n, r) => lower(n, r.blockCap), null);
  let why = cap != null ? `no more than ${cap} creature${cap === 1 ? '' : 's'} can block each combat` : '';
  let tax = 0;
  for (const inst of attackers) {
    if (!inst || inst.faceDown) continue;
    for (const line of oracleLines(inst, defOf)) {
      const m = ATTACK_BLOCK_CAP.exec(line);
      const n = m && isSelf(m[1], inst) && toNumber(m[2]);
      if (n && (cap == null || n < cap)) { cap = n; why = `${inst.name} attacked: no blocking with more than ${n} creature${n === 1 ? '' : 's'}`; }
      const t = BLOCK_TAX.exec(line);
      if (t && isSelf(t[1], inst)) { tax += Number(t[2]); why = `${why ? why + '; ' : ''}${inst.name} is attacking: each blocker costs {${t[2]}}`; }
    }
  }
  // War Cadence: "This turn, creatures can't block unless their controller pays {X} for each blocking creature they control." (tableRules' blockTax)
  const cadence = all.reduce((n, r) => n + (r.blockTax || 0), 0);
  if (cadence) { tax += cadence; why = `${why ? why + '; ' : ''}War Cadence: each blocker costs {${cadence}}`; }
  return { cap: cap == null ? Infinity : cap, why, tax };
}
// Archangel of Tithes: "As long as this creature is attacking, creatures can't block unless their controller pays {1} for each of those creatures."
const BLOCK_TAX = /^as long as (this creature|.+?) is attacking, creatures can't block unless their controller pays \{(\d+)\} for each of those creatures\.?$/i;
// Archangel of Tithes: "As long as this creature is untapped, creatures can't attack you or planeswalkers you control unless …" (tableRules)
const UNTAPPED_ONLY = /^as long as (this creature|.+?) is untapped, (.+)$/i;
// The most blockers a table can pay a block tax for, and paying it (Opp: payBlockTax; yours: app.js).
const blockersAffordable = (s, tax) => (tax > 0 ? Math.floor(G.available(s).total / tax) : Infinity);

// Both tables' rules when playing against Opp: { you, opp, all }.
const botRules = (game, defOf) => {
  const you = tableRules(game, defOf);
  const opp = tableRules(game.bot.s, defOf);
  return { you, opp, all: [you, opp] };
};

// Runs "whenever this blocks" triggers for blocks { attackerIid: [blockerIid, …] } (a single iid
// works too), before any damage. Tokens made "blocking that creature" are added to that attacker's
// blockers. s: the blockers' table (yours); ctx: as for runEffect. Then "Whenever a creature you
// control blocks, …" (blockWatch). Returns the blocks, with every list an array.
function blockTriggers(s, blocks, defOf, ctx) {
  const declared = [];
  for (const [a, list] of Object.entries(blocks)) {
    const ids = [].concat(list || []);
    blocks[a] = [...ids];
    // Wall of Frost: "that creature" is the attacker it blocks (on ctx.other, Opp's table).
    const attacker = ctx && ctx.other && ctx.other.cards ? ctx.other.cards[a] : null;
    ids.forEach(id => { declared.push(s.cards[id]); blocks[a].push(...combatTrigger(s, s.cards[id], 'blocks', defOf, ctx ? Object.assign({ defOf }, ctx, attacker ? { blocked: attacker } : {}) : null)); });
  }
  blockWatch(s, s, defOf, ctx, declared);
  return blocks;
}

// "create two 1/1 white Cat creature tokens with lifelink that are tapped and attacking", "create
// a 1/1 … token with vigilance that's attacking", "… that's blocking that creature", or just
// "create …". Returns the iids of tokens that join the combat ([] if none do), or null if the
// text isn't a token like that.
const COLOR_WORDS = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G', colorless: null };
// "opponents you have" or "Elves you control" on table s, or null if it's something else.
function numberOf(s, phrase) {
  const p = phrase.trim().toLowerCase();
  if (/^opponents you have$/.test(p)) return s.opponents || 1;
  if (/^creatures attacking you$/.test(p)) return s.attackersNow || 0; // Arachnogenesis (declareAttack)
  // Endless Ranks of the Dead: "half the number of Zombies you control, rounded down"
  const h = /^half the number of (.+?) you control, rounded (down|up)$/.exec(p);
  if (h) { const k = permanents(s).filter(c => isA(c, h[1])).length / 2; return h[2] === 'down' ? Math.floor(k) : Math.ceil(k); }
  const m = /^(.+?) you control$/.exec(p);
  return m ? permanents(s).filter(c => isA(c, m[1])).length : null;
}
// Also "create a number of 2/2 white Knight creature tokens with vigilance equal to the number of
// opponents you have" (or "… of Elves you control"), and X: "create X 1/1 white Soldier creature
// tokens that are tapped and attacking, where X is the number of opponents you have", "create an
// X/X green Ooze creature token, where X is the number of creatures you control".
// Also "create a tapped 1/1 …" and quoted abilities: 'with "This token can't block."' (Lord Skitter).
const TOKEN_TEXT = /^create (a number of|\w+) (?:tapped )?(\d+|x)\/(\d+|x) ([a-z ,'-]+?) creature tokens?(?: with ((?:"[^"]*"|[^."])+?))?(?: that(?: are|'s| is) (?:(tapped and )?(attacking)|(blocking) that creature))?(?: equal to the number of (.+?))?(?:,? where x is (?:the number of )?(.+?))?\.?$/i;
function triggerTokens(s, inst, text, event) {
  const m = TOKEN_TEXT.exec(text);
  if (!m) return null;
  const enterTapped = /^create (?:a number of|\w+) tapped /i.test(text);
  if (/^a number of$/i.test(m[1]) !== !!m[9]) return null;
  const usesX = [m[1], m[2], m[3]].some(v => /^x$/i.test(v));
  if (usesX !== !!m[10]) return null; // an X with nothing saying what it is (or the other way round)
  // Ribtruss Roaster: "equal to the number of +1/+1 counters on this creature" (countOf, with the card itself).
  const count = phrase => { const n = numberOf(s, phrase); return n != null ? n : countOf(s, phrase, inst && inst.iid ? inst : null, null); };
  const x = m[10] ? count(m[10]) : 0;
  if (m[10] && x == null) return null; // an X it can't count
  const val = v => (/^x$/i.test(v) ? x : /^\d+$/.test(v) ? Number(v) : toNumber(v));
  const made = m[9] ? count(m[9]) : val(m[1]);
  const pow = val(m[2]);
  const tou = val(m[3]);
  if ((m[9] || /^x$/i.test(m[1])) && made === 0) { G.log(s, `${inst.name} ${event}: no tokens to make (X is 0).`); return []; }
  if (!made) return null;
  const { n, by } = G.tokenCount(s, made, m[4]); // Doubling Season, Parallel Lives… (m[4]: its colors and types, for Stridehangar Automaton)
  const words = m[4].replace(/,/g, ' ').split(/\s+/).filter(w => w && w.toLowerCase() !== 'and');
  const colors = words.filter(w => w.toLowerCase() in COLOR_WORDS).map(w => COLOR_WORDS[w.toLowerCase()]).filter(Boolean);
  const type = words.filter(w => !(w.toLowerCase() in COLOR_WORDS)).join(' ') || 'Creature';
  // Nesting Dragon's Dragon Egg: an ability inside one in single quotes ("… with flying and '{R}: This token gets +1/+0 until end of turn.'")
  const quoted = [...String(m[5] || '').matchAll(/"([^"]+)"/g)].map(q => q[1].replace(/[,.]$/, '.').replace(/'((?:\{|[A-Z])[^']*?\.)'/g, '"$1"'));
  const kw = String(m[5] || '').replace(/"[^"]*"/g, '').toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/).filter(k => KEYWORDS.includes(k));
  const abilities = [kw.map(k => k[0].toUpperCase() + k.slice(1)).join(', '), ...quoted].filter(Boolean).join('\n');
  const joins = (!!m[7] && event === 'attacks') || (!!m[8] && event === 'blocks');
  const tapped = (joins && !!m[6]) || enterTapped;
  const out = [];
  for (let i = 0; i < n; i++) {
    const tok = G.createToken(s, { custom: true, name: type, typeLine: `Token Creature — ${type}`, pt: `${pow}/${tou}`, text: abilities }, { quiet: true });
    if (inst.bot) tok.bot = { cost: '', cmc: 0, power: String(pow), toughness: String(tou), kw: keywords(abilities), colors, spell: null }; // Opp's: the facts botStats reads
    if (tapped) { tok.tapped = true; tok.tappedFor = null; }
    if (joins) out.push(tok.iid);
  }
  const how = !joins ? '' : event === 'blocks' ? ', blocking the same creature' : tapped ? ', tapped and attacking' : ', attacking';
  G.log(s, `${inst.name} ${event}: created ${n} ${pow}/${tou} ${type} token${n === 1 ? '' : 's'}${kw.length ? ` with ${kw.join(', ')}` : ''}${how}${by.length ? ` (doubled by ${by.join(', ')})` : ''}.`);
  return out;
}

// "At the beginning of your end step, (you may) mill four cards. If you do, return up to two Rat
// creature cards from your graveyard to your hand." Returns [{ inst, mill, up, what }].
const END_MILL = new RegExp(`^at the beginning of your end step, (?:you may )?mill ${COUNT} cards?\\. if you do, return up to ${COUNT} (.+?) cards? from your graveyard to your hand\\.?$`, 'i');
function endStepTriggers(s, defOf) {
  const out = [];
  for (const inst of permanents(s)) {
    for (const line of oracleLines(inst, defOf)) {
      const m = END_MILL.exec(line);
      if (m) out.push({ inst, mill: toNumber(m[1]), up: toNumber(m[2]), what: m[3] });
    }
  }
  return out;
}
// Graveyard cards one of those triggers can return.
const returnable = (s, t) => s.zones.graveyard.filter(iid => isA(s.cards[iid], t.what));

// The card Opp would most like to get rid of: lands when it has plenty, spells it can't use, big costs.
function worstInHand(s) {
  const lands = s.zones.battlefield.filter(iid => G.isLand(s.cards[iid])).length;
  const junk = c => (G.isLand(c) ? (lands >= 6 ? 50 : -50) : (c.bot ? c.bot.cmc : 0)) + (/\b(instant|sorcery)\b/i.test(front(c.typeLine)) && !(c.bot && c.bot.spell) ? 20 : 0);
  return [...s.zones.hand].sort((x, y) => junk(s.cards[y]) - junk(s.cards[x]))[0];
}

// Opp discards n cards (its worst ones, or at random). why: the card that made it.
function oppDiscards(game, n, random, why) {
  const s = game.bot.s;
  const gone = [];
  for (let i = 0; i < n && s.zones.hand.length; i++) {
    const iid = random ? s.zones.hand[G.randomInt(s.zones.hand.length)] : worstInHand(s);
    gone.push(s.cards[iid].name);
    G.move(s, iid, 'graveyard');
  }
  if (gone.length) G.log(game, `${why}: Opp discarded ${andList(gone)}.`);
}

// Which of Opp's creatures attack. Ones that a blocker of yours could kill without dying stay
// home, unless the whole team would be lethal. Enough stay home to survive your swing back.
// Arboria and Mirri (see attackRules) can keep some or all of them home.
function chooseAttackers(game, defOf) {
  const rules = botRules(game, defOf);
  let { cap } = attackRules(rules.all, rules.you);
  const { tax, handTax } = attackRules(rules.all, rules.you);
  const flat = handTax ? game.bot.s.zones.hand.length : 0; // Champions of Minas Tirith
  if (tax || flat) { // Ghostly Prison: only as many as it can pay for
    let n = 0;
    while (n < 20 && affordable(game.bot.s, `{${flat + tax * (n + 1)}}`, 0)) n++;
    cap = Math.min(cap, n);
  }
  const picked = pickAttackers(game, defOf);
  if (picked.length <= cap) return picked;
  const s = game.bot.s;
  return picked.map(iid => s.cards[iid]).sort((a, b) => value(botStats(b)) - value(botStats(a))).slice(0, cap).map(c => c.iid);
}

// Queen Mother Ramonda on the defending table t: "As long as you're the monarch, creatures with power 2 or less
// can't attack you." True when a creature with these stats can't attack t's player.
function tooWeakToAttack(game, t, st, defOf) {
  if (!t || monarchOf(game) !== (t === game ? 'you' : 'opp')) return false;
  return permanents(t).some(w => oracleLines(w, defOf).some(l => { const m = /^as long as you're the monarch, creatures with power (\d+) or less can't attack you\.?$/i.exec(l); return !!m && st.pow <= Number(m[1]); }));
}
// Your cards that keep one of Opp's creatures from attacking you. Combat Calligrapher: "Inklings can't attack you or planeswalkers you
// control." Nils, Discipline Enforcer: "Each creature with one or more counters on it can't attack you or planeswalkers you control unless
// its controller pays {X}, where X is the number of counters on that creature." (Opp doesn't pay)
const NO_KIND_ATTACK = /^(\w+?)s can't attack you(?: or planeswalkers you control)?\.?$/i;
const NO_COUNTERED_ATTACK = /^each creature with one or more counters on it can't attack you(?: or planeswalkers you control)? unless its controller pays \{x\}, where x is the number of counters on that creature\.?$/i;
// Eriette of the Charmed Apple: "Each creature that's enchanted by an Aura you control can't attack you or planeswalkers you control."
const NO_ENCHANTED_ATTACK = /^each creature that's enchanted by an aura you control can't attack you(?: or planeswalkers you control)?\.?$/i;
const barredFromYou = (game, inst, defOf) => permanents(game).some(w => oracleLines(w, defOf).some(l => {
  const k = NO_KIND_ATTACK.exec(l);
  if (k) return isA(inst, k[1]);
  if (NO_ENCHANTED_ATTACK.test(l)) return permanents(game).some(a => a.enchanting && a.enchanting.iid === inst.iid);
  if (B29.NO_FLIER_ATTACK.test(l)) return stats(inst, factsOf(inst, defOf)).kw.has('flying'); // Sandwurm Convergence
  if (NEAR.SPHERE.test(l)) return permanents(game).some(c => isA(c, 'enchantment')); // Sphere of Safety
  if (NEAR.NORN_ANNEX.test(l)) return true; // Norn's Annex (Opp never pays)
  const rb = NEAR.RAGER_BAR.exec(l);
  if (rb) return inst.name.toLowerCase() === rb[1].toLowerCase(); // Rite of the Raging Storm
  return NO_COUNTERED_ATTACK.test(l) && Object.values(inst.counters || {}).some(v => v > 0);
}));
function pickAttackers(game, defOf) {
  const s = game.bot.s;
  if (s.skipCombatTurn === s.turn) { G.log(s, 'Opp skips combat this turn.'); return []; } // Fatespinner, Time Stop
  const you = yourCreatures(game, defOf);
  const blockers = you.filter(c => !c.inst.tapped).map(c => c.st);
  const ready = creatures(s).map(inst => ({ inst, st: botStats(inst) }))
    .filter(c => !c.inst.tapped && !noAttack(c.st) && !sick(s, c.inst, c.st) && c.inst.noAttackTurn !== s.turn && !tooWeakToAttack(game, game, c.st, defOf)
      && !(c.inst.vowAgainst === 'you' && (c.inst.counters || {}).vow > 0) // Promise of Loyalty
      && !barredFromYou(game, c.inst, defOf)
      && (hitOf(c.st) > 0 || mustAttack(c.inst, defOf, s.turn)));
  if (!ready.length) return [];
  // Goaded creatures and "attacks each combat if able" (Chaos Dragon) always go.
  const forced = ready.filter(c => mustAttack(c.inst, defOf, s.turn)).map(c => c.inst.iid);
  return [...new Set([...pickFrom(game, defOf, ready.filter(c => hitOf(c.st) > 0)), ...forced])];
}
// A creature that must attack if it can: goaded, or "This creature attacks each combat if able."
// turn: its controller's turn number now (Silver Surfer's "until the end of your next turn").
const mustAttack = (inst, defOf, turn = null) => !!inst.goad || (inst.granted || []).includes(MUST_ATTACK) || ((inst.pump && inst.pump.kw) || []).includes(MUST_ATTACK) // Graaz: "Juggernauts you control attack each combat if able."; encore tokens
  || (inst.mustAttackUntil != null && turn != null && inst.mustAttackUntil >= turn) // Silver Surfer
  || oracleLines(inst, defOf).some(l => { const m = /^(.+?) attacks each combat if able\.?$/i.exec(l); return !!m && isSelf(m[1], inst); });
function pickFrom(game, defOf, ready) {
  const s = game.bot.s;
  const you = yourCreatures(game, defOf);
  const blockers = you.filter(c => !c.inst.tapped).map(c => c.st);
  if (!ready.length) return [];

  // Everyone attacks if that's lethal even after your blockers each stop the biggest one they can.
  const byPower = [...ready].sort((a, b) => hitOf(b.st) - hitOf(a.st));
  let through = 0;
  const left = [...blockers];
  for (const a of byPower) {
    const can = left.filter(b => canBlock(b, a.st, game));
    const need = a.st.kw.has('menace') ? 2 : 1;
    if (can.length >= need) can.slice(0, need).forEach(b => left.splice(left.indexOf(b), 1));
    else through += toPlayer(a.st);
  }
  if (through >= game.life) return ready.map(c => c.inst.iid);

  // Safe to attack: no block you could make kills it without losing as much. With menace, only pairs can block.
  // (Aggressive: any trade will do. Careful and controlling: no block may kill it at all.)
  const style = styleOf(game);
  const safeFrom = (a, group) => {
    const r = combat(a.st, group);
    if (!r.a.dead) return true;
    if (style === 'careful' || style === 'controlling') return false;
    const lost = group.filter((b, i) => r.b[i].dead).reduce((n, b) => n + value(b), 0);
    return style === 'aggressive' ? lost > 0 : lost >= value(a.st);
  };
  let attackers = ready.filter(a => {
    const can = blockers.filter(b => canBlock(b, a.st, game));
    if (!a.st.kw.has('menace')) return can.every(b => safeFrom(a, [b]));
    return can.every((x, i) => can.slice(i + 1).every(y => safeFrom(a, [x, y])));
  });

  // Keep blockers home if your creatures could swing back for lethal.
  const yourPower = you.filter(c => !noAttack(c.st)).map(c => hitOf(c.st)).sort((a, b) => b - a);
  const home = () => creatures(s, c => !c.tapped && (!attackers.some(a => a.inst === c) || botStats(c).kw.has('vigilance'))).length;
  const risk = style === 'careful' || style === 'controlling' ? Math.ceil(game.oppLife / 2) : game.oppLife; // careful: half its life is too much
  const danger = () => yourPower.slice(home()).reduce((n, p) => n + Math.max(0, p), 0) >= risk;
  while (danger()) {
    const goHome = attackers.filter(a => !a.st.kw.has('vigilance')).sort((a, b) => b.st.tou - a.st.tou)[0];
    if (!goHome) break;
    attackers = attackers.filter(a => a !== goHome);
  }
  return attackers.map(c => c.inst.iid);
}

// Which of your planeswalkers Opp goes after: unless the whole attack would kill you, the
// smallest attacker that can finish each one (lowest loyalty first). Returns { attackerIid: yourPlaneswalkerIid }.
function chooseTargets(game, attackers, defOf) {
  const s = game.bot.s;
  const targets = {};
  const list = attackers.map(iid => ({ iid, st: botStats(s.cards[iid]) }));
  if (list.reduce((n, a) => n + toPlayer(a.st), 0) >= game.life) return targets;
  // Jace, Multiverse Architect: "they may pay {2}. If they don't, creatures they control can't attack
  // Jaces you control this turn." Opp doesn't pay, so it leaves Jaces alone.
  const jaceSafe = yourPermanents(game).some(c => oracleLines(c, defOf).some(l => /^at the beginning of combat on each opponent's turn, they may pay \{\d+\}\. if they don't, creatures they control can't attack jaces you control this turn\.?$/i.test(l)));
  const walkers = game.zones.battlefield.map(iid => game.cards[iid]).filter(isPlaneswalker).filter(inst => !(jaceSafe && isA(inst, 'jace')))
    .map(inst => ({ inst, loyalty: loyaltyOf(inst, defOf(inst.id)) })).sort((a, b) => a.loyalty - b.loyalty);
  for (const w of walkers) {
    const pick = list.filter(a => !targets[a.iid] && toPlayer(a.st) >= Math.max(1, w.loyalty)).sort((a, b) => hitOf(a.st) - hitOf(b.st))[0];
    if (pick) targets[pick.iid] = w.inst.iid;
  }
  return targets;
}

// Opp's turn up to attacking: untap, draw, a land, spells. Returns the creatures that attack
// (also kept in game.bot.pending until you've blocked) and what Opp did, for a message.
// If Opp's spell waits for your answer (s.stack), it returns { waiting: true } and resumeTurn carries on.
function beginTurn(game, defOf) {
  const bot = game.bot;
  const s = bot.s;
  const notes = [];
  // Your end step: Opp's held removal and card draw.
  notes.push(...oppInstantAt(game, defOf, 'end'));
  game.offTurn = true; // what you play now isn't on your turn (Arboria)
  delete s.offTurn;
  G.endCrew(game); // your turn is over: your Vehicles stop being creatures
  G.endOfTurn(game); // and "until end of turn" pumps and regeneration shields wear off
  G.endOfTurn(s);
  if (!bot.started) {
    bot.started = true;
    G.log(s, '— Turn 1 —');
  } else if (s.skipTurn > 0) {
    // Plea for Power: the other player takes an extra turn, so this one is skipped (mainTwo ends it).
    s.skipTurn--;
    bot.skipping = true;
    G.log(s, 'Opp skips this turn: the other player takes an extra turn.');
    return { attackers: [], notes: ['skipped its turn (you take an extra turn)'] };
  } else {
    const empty = !s.zones.library.length;
    s.inDrawStep = true; // Xyris: its first draw this step doesn't count
    G.nextTurn(s);
    delete s.inDrawStep;
    if (empty) notes.push("couldn't draw from its empty library, so it loses");
    // Emrakul, the Promised End: the turn you controlled is over; now its extra turn.
    for (; s.lostTurn > 0; s.lostTurn--) {
      G.log(s, 'That turn was controlled by the opponent (nothing was done); now the extra turn.');
      notes.push('lost a turn to Emrakul, then took an extra turn');
      G.nextTurn(s);
    }
  }
  s.opponents = 1;
  endGoads(game, 'opp'); // Opp's goads from last turn wear off
  upkeepDraws(game); // Arcane Denial
  upkeepSuspend(game, s, defOf);
  phaseTriggers(game, s, 'upkeep', defOf, null);
  phaseTriggers(game, s, 'draw step', defOf, null); // The Immortal Sun
  phaseTriggers(game, s, 'main', defOf, null); // Coalition Relic
  const landsBefore = s.zones.battlefield.length;
  onOpp(game, () => { for (let i = 0; i < 3 && !s.landPlayed; i++) playLand(s); }); // more than one with Exploration (game.js's move)
  if (s.zones.battlefield.length > landsBefore) notes.push(`played ${s.zones.battlefield.slice(landsBefore).map(iid => s.cards[iid]).filter(c => G.isLand(c)).map(c => c.name).join(' and ') || s.cards[s.zones.battlefield[s.zones.battlefield.length - 1]].name}`);
  crackFetches(game, defOf);
  refreshGrants(game, defOf);
  return mainOne(game, defOf, notes);
}

// Casts what Opp wants in a main phase. Returns true if a spell is waiting on the stack (bot.wait remembers where).
function mainCasts(game, defOf, notes, phase) {
  for (let i = 0; i < 15; i++) {
    const r = castOne(game, defOf, notes);
    if (!r) break;
    if (r === 'wait') { game.bot.wait = { phase, notes }; return true; }
    refreshGrants(game, defOf);
  }
  return false;
}

// Oft-Nabbed Goat: "{1}: Draw a card. Gain control of this creature and put a -1/-1 counter on it. Only your opponents may activate this
// ability and only as a sorcery." t: the table that may activate it (the other one's Goats); the Goat goes to t.
const NAB = /^((?:\{[^}]+\})+): draw a card\. gain control of this creature and put an? ([\w+/-]+) counter on it\. only your opponents may activate this ability and only as a sorcery\.?$/i;
const nabCost = (c, defOf) => { const m = oracleLines(c, defOf).map(l => NAB.exec(l)).find(Boolean); return m ? { cost: m[1], kind: m[2].toLowerCase() } : null; };
// Xantcha: "{3}: Xantcha's controller loses 2 life and you draw a card. Any player may activate this ability." { cost, life } or null (app.js's
// menu on Opp's card; on your own side it's an activated ability of yours)
const anyPlayerAbility = (c, defOf) => { const m = oracleLines(c, defOf).map(l => B29.XANTCHA_PAY.exec(l)).find(Boolean); return m ? { cost: m[1], life: toNumber(m[2]) } : null; };
function nab(game, t, c, defOf) {
  const from = t === game ? game.bot && game.bot.s : game;
  const ab = from && c && c.zone === 'battlefield' && from.cards[c.iid] === c && nabCost(c, defOf);
  if (!ab) return false;
  G.drawCards(t, 1, t !== game);
  const mine = takeCard(from, c.iid, t, 'exile', { defOf });
  G.move(t, mine.iid, 'battlefield', { put: true });
  mine.enteredTurn = -1; // it isn't new to the battlefield
  G.counter(t, mine.iid, ab.kind, 1, { effect: true });
  G.log(t, `Took ${mine.name} (paid ${ab.cost}): drew a card and put a ${ab.kind} counter on it.`);
  return true;
}
// Opp takes your Goat when it has the mana spare and the Goat isn't about to die on its side.
function oppNabs(game, defOf, notes) {
  const s = game.bot.s;
  for (const c of permanents(game).filter(c => nabCost(c, defOf))) {
    const ab = nabCost(c, defOf);
    if (!affordable(s, ab.cost, 0) || ((c.counters || {})[ab.kind] || 0) >= 3) continue;
    onOpp(game, () => G.autoPay(s, ab.cost));
    if (nab(game, s, c, defOf)) notes.push(`took your ${c.name}`);
  }
}

// Opp's planeswalkers: the loyalty abilities it can use now (once a turn each, not with The Immortal
// Sun out, and not "−X"), those runEffect can do all of, paid with loyalty it has.
function oppLoyaltyChoices(game, pw, defOf) {
  const s = game.bot.s;
  if (pw.zone !== 'battlefield' || pw.loyaltyTurn === s.turn || loyaltyLocked(game, defOf)) return [];
  const have = loyaltyOf(pw, factsOf(pw, defOf));
  return activatedAbilities(pw, defOf).filter(ab => typeof ab.loyalty === 'number' && have + ab.loyalty >= 0 && oppCanRunLoyalty(game, pw, ab, defOf));
}
// canRunAll for a loyalty ability of Opp's, kept by card and text: reading new text is slow, and
// castOptions asks again for every card in hand each time it casts something.
const LOYALTY_RUNS = new Map();
function oppCanRunLoyalty(game, pw, ab, defOf) {
  const k = `${pw.name}\n${ab.effect}`;
  if (!LOYALTY_RUNS.has(k)) {
    if (LOYALTY_RUNS.size >= 5000) LOYALTY_RUNS.clear();
    LOYALTY_RUNS.set(k, canRunAll(ab.effect, Object.assign(oppCtx(game, pw, defOf), { self: pw })));
  }
  return LOYALTY_RUNS.get(k);
}
// Would Opp cast this planeswalker (castOptions)? Only if one of its abilities would do something now.
function oppWalkerUsable(game, inst, defOf) {
  const have = num(factsOf(inst, defOf).loyalty);
  return activatedAbilities(inst, defOf).some(ab => typeof ab.loyalty === 'number' && have + ab.loyalty >= 0 && oppCanRunLoyalty(game, inst, ab, defOf));
}
// Removal in a loyalty ability: worth a minus when you have a creature worth killing.
const LOYALTY_REMOVAL = /\b(?:destroy|exile) (?:another )?target (?:\w+ )?(?:creature|permanent|nonland permanent)|deals? \d+ damage to (?:any target|target creature)|target creature (?:an opponent controls )?gets -\d+\/-\d+/i;
// Each of Opp's planeswalkers uses one loyalty ability on its main phase: its ultimate (the biggest
// minus, 5 or more) when it has the loyalty for it; a minus that kills your best creature, if it
// stays alive; otherwise the biggest plus (or 0); otherwise a minus it survives.
function oppLoyalty(game, defOf, notes) {
  const s = game.bot.s;
  for (const pw of permanents(s).filter(isPlaneswalker)) {
    const options = oppLoyaltyChoices(game, pw, defOf);
    if (!options.length) continue;
    const have = loyaltyOf(pw, factsOf(pw, defOf));
    const all = activatedAbilities(pw, defOf).filter(ab => typeof ab.loyalty === 'number');
    const lowest = Math.min(...all.map(ab => ab.loyalty));
    const best = yourCreatures(game, defOf).sort((a, b) => value(b.st) - value(a.st))[0];
    const ult = options.find(ab => ab.loyalty === lowest && ab.loyalty <= -5);
    const removal = best && value(best.st) >= killBar(game, 'main') ? options.filter(ab => ab.loyalty < 0 && have + ab.loyalty > 0 && LOYALTY_REMOVAL.test(ab.effect)).sort((a, b) => b.loyalty - a.loyalty)[0] : null;
    const plus = options.filter(ab => ab.loyalty >= 0).sort((a, b) => b.loyalty - a.loyalty)[0];
    const minus = options.filter(ab => ab.loyalty < 0 && have + ab.loyalty > 0).sort((a, b) => b.loyalty - a.loyalty)[0];
    const ab = ult || removal || plus || minus;
    if (!ab) continue;
    pw.counters = { ...pw.counters, loyalty: have + ab.loyalty };
    pw.loyaltyTurn = s.turn;
    s.loyaltyActTurn = s.turn; // The Chain Veil
    const sign = ab.loyalty > 0 ? `+${ab.loyalty}` : String(ab.loyalty);
    runFor(game, s, pw, ab.effect, `${sign} (loyalty ${have + ab.loyalty})`, null, defOf);
    loyaltyPaid(s, ab.loyalty, defOf); // Way of the Mind Sculptor
    notes.push(`used ${pw.name}'s ${sign}`);
    if (pw.zone === 'battlefield' && pw.counters.loyalty <= 0) G.move(s, pw.iid, 'graveyard');
    refreshGrants(game, defOf);
  }
}

// Opp's first main phase, then combat.
function mainOne(game, defOf, notes) {
  const bot = game.bot;
  const s = bot.s;
  if (mainCasts(game, defOf, notes, 'main1')) return { attackers: [], notes, waiting: true };
  oppNabs(game, defOf, notes);
  oppLoyalty(game, defOf, notes);
  // Graveyard abilities (T'Chaka's monarch) when they're allowed and worth it.
  for (const c of s.zones.graveyard.map(iid => s.cards[iid]).filter(Boolean)) {
    for (const ab of graveAbilities(c, defOf)) {
      const cost = graveCost(ab, game);
      if (c.zone !== 'graveyard' || !affordable(s, cost, 0) || !canRunAll(ab.effect, Object.assign(oppCtx(game, c, defOf), { self: c }))) continue;
      if (ab.onlyIf && !condition(s, ab.onlyIf, Object.assign(oppCtx(game, c, defOf), { self: c }))) continue;
      if (/^you become the monarch$/i.test(ab.effect.trim()) && monarchOf(game) === 'opp') continue;
      onOpp(game, () => G.autoPay(s, cost));
      useGraveAbility(game, s, c, ab, defOf, null);
      notes.push(`used ${c.name} from its graveyard`);
    }
  }
  // A prepared creature's spell copy, when it can do all of it (the biggest X it can pay).
  for (const c of permanents(s).filter(c => c.prepared)) {
    const sp = preparedSpell(c, defOf);
    if (!sp || !canRunAll(sp.text.replace(/\bX\b/g, '1'), Object.assign(oppCtx(game, c, defOf), { self: c }))) continue;
    let x = 0;
    if (/\{X\}/i.test(sp.cost)) { for (let k = 10; k >= 1; k--) if (affordable(s, sp.cost.replace(/\{X\}/gi, `{${k}}`), 0)) { x = k; break; } if (!x) continue; }
    if (onOpp(game, () => castPrepared(game, s, c, defOf, null, x))) notes.push(`cast a copy of ${sp.name}`);
  }
  // Unearth a creature with the mana it has left.
  for (const c of s.zones.graveyard.map(iid => s.cards[iid]).filter(Boolean)) {
    const cost = unearthOf(c, defOf);
    if (!cost || !affordable(s, cost, 0)) continue;
    onOpp(game, () => G.autoPay(s, cost));
    if (unearth(game, s, c)) notes.push(`unearthed ${c.name}`);
    refreshGrants(game, defOf);
  }
  // Encore from its graveyard with the mana it has left (a free hasty attacker for the turn).
  for (const c of s.zones.graveyard.map(iid => s.cards[iid]).filter(Boolean)) {
    const cost = encoreOf(c, defOf);
    if (!cost || !affordable(s, cost, 0)) continue;
    onOpp(game, () => G.autoPay(s, cost));
    const tok = encore(game, s, c, defOf);
    if (tok) notes.push(`used encore on ${c.name}`);
    refreshGrants(game, defOf);
  }
  // Your Sentinel of the Eternal Watch: at the beginning of Opp's combat you pick what it taps
  // (tapChoices lists them), then beginCombat carries on.
  if (combatTappers(game, defOf).length && creatures(s).length) {
    bot.tapChoice = { notes };
    return { attackers: [], notes, tapChoice: true };
  }
  return beginCombat(game, defOf, {}, notes);
}

// What your tappers can tap at the beginning of Opp's combat: { tappers, targets: [{ inst, st }],
// best: the one most worth tapping (its best creature that could attack) }.
function tapChoices(game, defOf) {
  const s = game.bot.s;
  const targets = creatures(s).map(inst => ({ inst, st: botStats(inst) }));
  const best = targets.filter(x => !x.inst.tapped && !sick(s, x.inst, x.st) && !noAttack(x.st)).sort((a, b) => value(b.st) - value(a.st))[0];
  return { tappers: combatTappers(game, defOf), targets, best: best ? best.inst : null };
}

// The rest of Opp's turn from the beginning of combat. taps: { yourTapperIid: oppCreatureIid }.
function beginCombat(game, defOf, taps, notes = []) {
  const bot = game.bot;
  const s = bot.s;
  delete bot.tapChoice;
  phaseTriggers(game, s, 'combat', defOf, null);
  refreshGrants(game, defOf);
  for (const [tIid, cIid] of Object.entries(taps || {})) {
    const t = game.cards[tIid];
    const c = s.cards[cIid];
    if (!t || !c || c.zone !== 'battlefield') continue;
    c.tapped = true;
    c.tappedFor = null;
    G.log(game, `Your ${t.name} tapped Opp's ${c.name} at the beginning of combat.`);
    notes.push(`had its ${c.name} tapped by your ${t.name}`);
  }
  const attackers = chooseAttackers(game, defOf);
  // Your Ghostly Prison or Propaganda: Opp pays for each attacker (chooseAttackers kept it affordable).
  const { tax, handTax } = attackRules(botRules(game, defOf).all, botRules(game, defOf).you);
  const due = tax * attackers.length + (handTax && attackers.length ? s.zones.hand.length : 0); // Champions of Minas Tirith: its hand size
  if (due) {
    const paid = onOpp(game, () => G.autoPay(s, `{${due}}`));
    if (paid) G.log(s, `Opp paid {${due}} to attack you (${paid.sources.join(', ') || 'floating mana'}).`);
  }
  attackers.forEach(iid => { if (!botStats(s.cards[iid]).kw.has('vigilance')) s.cards[iid].tapped = true; });
  // Interceptor in Opp's graveyard: back tapped and attacking when Opp can pay.
  if (attackers.length) {
    for (const g of graveAttackers(s, attackers.map(iid => s.cards[iid]), defOf)) {
      if (!affordable(s, g.cost, 0)) continue;
      onOpp(game, () => G.autoPay(s, g.cost));
      attackers.push(returnAttacking(s, g.inst));
    }
  }
  // "Whenever this attacks" triggers, exalted, battle cry, annihilator; tokens that enter attacking join in.
  attackers.push(...declareAttack(s, attackers.map(iid => s.cards[iid]), defOf, { sacrifice: (n, why) => youSacrifice(game, n, why), game }).map(([, iid]) => iid));
  if (attackers.length) attackWatch(game, s, defOf, null, attackers.map(iid => s.cards[iid]));
  if (attackers.length) attackedBy(game, game, attackers.map(iid => s.cards[iid]), defOf, { hitOpps: n => { game.oppLife -= n; }, other: s, defOf }); // your Search the Premises
  // An attack trigger can take an attacker away (sacrificed, bounced): it's out of the combat.
  const live = attackers.filter(iid => s.cards[iid] && s.cards[iid].zone === 'battlefield');
  if (live.length) s.attackedYou = true; // Weathered Sentinels (until its next turn, G.nextTurn)
  bot.pending = live.length ? { attackers: live, targets: chooseTargets(game, live, defOf) } : null;
  return { attackers: live, notes };
}

// ---------- costs, graveyards and other rules for a few cards ----------

// The Darkness Crystal on another table than s: "If a nontoken creature an opponent controls would
// die, instead exile it and you gain 2 life." Returns 'exile' (G.hooks.wouldDie) or null. The card
// remembers it (exiledWith), for "Put target creature card exiled with The Darkness Crystal …".
const CRYSTAL = /^if a nontoken creature an opponent controls would die, instead exile it and you gain (\w+) life\.?$/i;
function wouldDie(game, s, inst, defOf) {
  if (inst.commander) return null;
  // Valentin (the other side's): a nontoken creature is exiled instead; {2} for a Pest when it can pay
  if (!inst.token && G.isCreature(inst)) {
    const o = s === game ? game.bot && game.bot.s : game;
    const v = o && permanents(o).flatMap(w => oracleLines(w, defOf).map(l => NEAR.VALENTIN.exec(l))).find(Boolean);
    if (v) {
      const cost = `{${v[1]}}`;
      const pays = o === game ? !!G.autoPay(JSON.parse(JSON.stringify(o)), cost) : affordable(o, cost, 0);
      if (pays) {
        if (o === game) G.autoPay(o, cost); else onOpp(game, () => G.autoPay(o, cost));
        const tok = G.createToken(o, { id: 'Pest', name: 'Pest', typeLine: 'Token Creature — Pest', custom: true, pt: '1/1', text: 'When this token dies, you gain 1 life.' }, { quiet: true });
        tok.tokenColors = ['B', 'G'];
      }
      G.log(o, `Valentin: ${inst.name} was exiled instead of dying.`);
      return 'exile';
    }
  }
  for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
    if (t === s) continue;
    for (const w of permanents(t)) {
      for (const line of oracleLines(w, defOf)) {
        // Head of the Hunt: "If a creature an opponent controls would die, exile it instead. When you do, create a 2/2 green Wolf creature token." (tokens too)
        const h = /^if a creature an opponent controls would die, exile it instead\. when you do, (create .+? creature token)\.?$/i.exec(line);
        if (h && G.isCreature(inst)) {
          triggerTokens(t, { name: w.name, bot: t === game ? undefined : {} }, h[1], 'effect');
          G.log(t, `${w.name}: ${inst.name} was exiled instead of dying.`);
          return 'exile';
        }
        if (inst.token) continue;
        // Kalitas: "If a nontoken creature an opponent controls would die, instead exile that card and create a 2/2 black Zombie creature token."
        const k = /^if a nontoken creature an opponent controls would die, instead exile that card and (create .+? creature token)\.?$/i.exec(line);
        if (k) {
          triggerTokens(t, { name: w.name, bot: t === game ? undefined : {} }, k[1], 'effect');
          G.log(t, `${w.name}: ${inst.name} was exiled instead of dying.`);
          return 'exile';
        }
        const m = CRYSTAL.exec(line);
        if (!m) continue;
        inst.exiledWith = w.name;
        addLife(game, t === game ? 'you' : 'opp', toNumber(m[1]));
        G.log(t, `${w.name}: ${inst.name} was exiled instead of dying, and ${t === game ? 'you' : 'Opp'} gained ${toNumber(m[1])} life.`);
        return 'exile';
      }
    }
  }
  return null;
}

// Madness {1}{B}: the cost, or null.
const madnessCost = (inst, defOf) => {
  const m = oracleLines(inst, defOf).map(l => /^madness\s*[—-]?\s*((?:\{[^}]+\})+)/i.exec(l)).find(Boolean);
  if (m) return m[1];
  // Falkenrath Gorger: your Vampire creature cards have madness equal to their mana cost
  const own = lastTables.find(t => t && t.zones && t.cards[inst.iid] === inst);
  if (own && G.isCreature(inst) && isA(inst, 'vampire') && permanents(own).some(c => oracleLines(c, defOf).some(l => NEAR.GORGER.test(l)))) return (defOf(inst.id) || {}).manaCost || null;
  return null;
};

// The ways you can cast a spell from your hand, when it has more than one: [{ key, label, cost }].
//   Offspring {2} (pay {2} more for a 1/1 token copy), Freerunning {3}{B} (after an Assassin or your
//   commander dealt combat damage to a player this turn), "You may pay {1}{B} rather than pay this
//   spell's mana cost." (Baleful Mastery). s: your table.
const NISSA = /^you may pay (\w+) \{E\} rather than pay the mana cost for permanent spells you cast\.?$/i;
function costChoices(s, inst, defOf) {
  const card = defOf(inst.id) || {};
  const cost = card.manaCost || '';
  const out = [{ key: 'normal', label: `Cast it (${cost || 'free'})`, cost }];
  // As Foretold: {0} for a spell with mana value up to its time counters (its once a turn isn't kept)
  if (inst.zone === 'exile' && G.isCreature(inst) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.TLINCALLI.test(l)))) out.push({ key: 'tlincalli', label: 'Cast it for {0} (Tlincalli Hunter)', cost: '' });
  if (!G.isLand(inst) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.FIST_OF_SUNS.test(l)))) out.push({ key: 'fistOfSuns', label: 'Cast it for {W}{U}{B}{R}{G} (Fist of Suns)', cost: '{W}{U}{B}{R}{G}' });
  const af = permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.AS_FORETOLD.test(l)));
  if (af && !G.isLand(inst) && cmcOfInst(inst, defOf) <= ((af.counters || {}).time || 0)) out.push({ key: 'asForetold', label: `Cast it for {0} (As Foretold)`, cost: '' });
  // Ashling, the Limitless: "Elemental permanent spells you cast from your hand gain evoke {4} as you cast them."
  const ashling = inst.zone === 'hand' && isA(inst, 'elemental') && !/\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && !oracleLines(inst, defOf).some(l => /^evoke\b/i.test(l))
    && permanents(s).map(c => oracleLines(c, defOf).map(l => /^(\w+) permanent spells you cast from your hand gain evoke ((?:\{[^}]+\})+) as you cast them\.?$/i.exec(l)).find(Boolean)).find(m => m && isA(inst, singular(m[1])));
  if (ashling) out.push({ key: 'evoke', label: `Evoke (${ashling[2]}): sacrificed as it enters, after its enter triggers`, cost: ashling[2] });
  // Hunting Velociraptor: "Dinosaur spells you cast have prowl {2}{R}." Prowl: for that cost when a creature sharing a creature type with it
  // dealt combat damage to a player this turn (s.prowl, combatDamage).
  const prowled = s.prowl && s.prowl.turn === s.turn && s.prowl.types;
  const prowl = prowled && (inst.zone === 'hand' || inst.zone === 'command') && permanents(s).map(c => oracleLines(c, defOf).map(l => /^(\w+) spells you cast have prowl ((?:\{[^}]+\})+)\.?$/i.exec(l)).find(Boolean))
    .find(m => m && isA(inst, singular(m[1])) && prowled.some(w => inst.changeling || typeWords(inst).includes(w)));
  if (prowl) out.push({ key: 'prowl', label: `Prowl (${prowl[2]})`, cost: prowl[2] });
  const ownProwl = !prowl && prowled && inst.zone === 'hand' && oracleLines(inst, defOf).map(l => /^prowl ((?:\{[^}]+\})+)$/i.exec(l)).find(Boolean); // Latchkey Faerie, Enigma Thief
  if (ownProwl && prowled.some(w => inst.changeling || typeWords(inst).includes(w))) out.push({ key: 'prowl', label: `Prowl (${ownProwl[1]})`, cost: ownProwl[1] });
  const zinnia = G.isCreature(inst) && !oracleLines(inst, defOf).some(l => /^offspring\b/i.test(l)) && permanents(s).map(c => oracleLines(c, defOf).map(l => /^creature spells you cast gain offspring ((?:\{[^}]+\})+) as you cast them\.?$/i.exec(l)).find(Boolean)).find(Boolean);
  if (zinnia) out.push({ key: 'offspring', label: `With offspring (${cost}${zinnia[1]}): also a 1/1 token copy (Zinnia)`, cost: cost + zinnia[1] });
  const nissa = !/\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && permanents(s).map(c => oracleLines(c, defOf).map(l => NISSA.exec(l)).find(Boolean)).find(Boolean);
  if (nissa && (s.energy || 0) >= toNumber(nissa[1])) out.push({ key: 'energy', label: `For ${toNumber(nissa[1])} energy instead (you have ${s.energy})`, cost: '', energy: toNumber(nissa[1]) });
  // Rooftop Storm: "You may pay {0} rather than pay the mana cost for Zombie creature spells you cast."
  const rooftop = G.isCreature(inst) && permanents(s).map(c => oracleLines(c, defOf).map(l => B29.ROOFTOP.exec(l)).find(Boolean)).find(m => m && isA(inst, singular(m[1])));
  if (rooftop) out.push({ key: 'free', label: 'For {0} instead (Rooftop Storm)', cost: '' });
  // Demon of Fate's Design: once each of your turns, an enchantment spell for life equal to its mana value (app.js pays it: s.lifeCastTurn)
  const lifeCast = s.lifeCastTurn !== s.turn && permanents(s).map(c => oracleLines(c, defOf).map(l => B29.LIFE_CAST.exec(l)).find(Boolean)).find(m => m && isA(inst, m[1]));
  if (lifeCast && !s.offTurn) out.push({ key: 'life', label: `For ${cmcOfInst(inst, defOf)} life instead (once a turn)`, cost: '', life: cmcOfInst(inst, defOf) });
  // Eye of Duskmantle: a card surveiled into your graveyard this turn, for life equal to its mana value
  if (inst.zone === 'graveyard' && inst.surveiledTurn === s.turn && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.DUSKMANTLE.test(l)))) out.push({ key: 'life', label: `For ${cmcOfInst(inst, defOf)} life instead (Eye of Duskmantle)`, cost: '', life: cmcOfInst(inst, defOf) });
  // Access Maze: once each of your turns, a spell from your hand for life equal to its mana value
  if (!out.some(o => o.key === 'life') && s.lifeCastTurn !== s.turn && !s.offTurn && inst.zone === 'hand' && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.ACCESS_MAZE.test(l)))) out.push({ key: 'life', label: `For ${cmcOfInst(inst, defOf)} life instead (once a turn)`, cost: '', life: cmcOfInst(inst, defOf) });
  if (oracleLines(inst, defOf).some(l => NEAR.BIO_TITAN.test(l))) { const have = creatures(s).reduce((k, c) => k + ((c.counters || {})['+1/+1'] || 0), 0); const generic = Number((/\{(\d+)\}/.exec(cost) || [0, 0])[1]); for (const k of [2, 3, 4, 5].filter(n => n <= have)) out.push({ key: 'bioTitan', label: `Remove ${k} +1/+1 counters for {${2 * k}} less`, cost: `${Math.max(0, generic - 2 * k) ? `{${Math.max(0, generic - 2 * k)}}` : ''}${cost.replace(/\{\d+\}/, '')}`, kicks: k }); } // Hierophant Bio-Titan (nearEnters removes them)
  const sqd = oracleLines(inst, defOf).map(l => NEAR.SQUAD_DISCARD.exec(l)).find(Boolean); // Thrill-Kill Disciple: {1} and a discard for each copy
  if (sqd) [1, 2, 3].filter(n => n < s.zones.hand.length).forEach(n => out.push({ key: 'squad', label: `With squad ×${n} (${cost}${`{${sqd[1]}}`.repeat(n)}, discarding ${n}): ${n} token cop${n === 1 ? 'y' : 'ies'}`, cost: cost + `{${sqd[1]}}`.repeat(n), kicks: n }));
  // Pitch spells (the blue card isn't exiled): Force of Will (1 life), Force of Negation (not your turn), Misdirection, Mindbreak Trap (three
  // spells from the opponent this turn), Flare of Denial (a nontoken blue creature sacrificed); Omniscience: free from your hand
  const pitchBlue = inst.zone === 'hand' && s.zones.hand.some(iid => iid !== inst.iid && colorsOfInst(s.cards[iid], defOf).includes('U'));
  for (const l of oracleLines(inst, defOf)) {
    const pl = NEAR.PITCH_LIFE.exec(l);
    if (pl && pitchBlue) out.push({ key: 'life', label: `Pay ${pl[1]} life instead (exile a blue card by hand)`, cost: '', life: Number(pl[1]) });
    if ((NEAR.PITCH_FREE.test(l) || (NEAR.PITCH_OFFTURN.test(l) && s.offTurn)) && pitchBlue) out.push({ key: 'free', label: 'For free (exile a blue card by hand)', cost: '' });
    const o2 = lastTables.find(t => t && t.zones && t !== s);
    if (NEAR.PITCH_TRAP.test(l) && o2 && o2.spellTurn === o2.turn && (o2.spellsThisTurn || 0) >= 3) out.push({ key: 'free', label: 'For {0} (the opponent cast three spells)', cost: '' });
    if (NEAR.PITCH_SAC_BLUE.test(l)) creatures(s, c => !c.token && colorsOfInst(c, defOf).includes('U')).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, 2).forEach(c => out.push({ key: 'free', label: `For free, sacrificing ${c.name}`, cost: '', sacIid: c.iid }));
  }
  if (inst.zone === 'hand' && !G.isLand(inst) && s.visionTurn !== s.turn && !s.offTurn && (!G.isCreature(inst) || isA(inst, 'robot')) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.VISION_FREE.test(l)))) out.push({ key: 'vision', label: 'For free (Vision, once this turn)', cost: '' }); // Vision, Spectral Synthezoid (app.js)
  if (inst.zone === 'hand' && !G.isLand(inst) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.OMNISCIENCE.test(l)))) out.push({ key: 'free', label: 'For free (Omniscience)', cost: '' });
  for (const l of oracleLines(inst, defOf)) {
    const wp = NEAR.WARP.exec(l);
    if (wp && inst.zone === 'hand') out.push({ key: 'dash', label: `Warp (${wp[1]}): back to your hand at the end step`, cost: wp[1] }); // warp read as dash
    if (NEAR.PITCH_TWO.test(l) && inst.zone === 'hand' && s.zones.hand.filter(iid => iid !== inst.iid && colorsOfInst(s.cards[iid], defOf).includes('U')).length >= 2) out.push({ key: 'free', label: 'For free (exile two blue cards by hand)', cost: '' }); // Commandeer
    if (NEAR.DAZE.test(l) && permanents(s).some(c => isA(c, 'island'))) out.push({ key: 'daze', label: 'For free, returning an Island to your hand', cost: '' }); // Daze (app.js)
    if (NEAR.LEGATE_FREE.test(l) && inst.zone === 'hand' && lastTables.some(t => t && t.zones && t !== s && permanents(t).some(c => isA(c, 'mountain'))) && permanents(s).some(c => isA(c, 'island'))) out.push({ key: 'free', label: 'For free (Saprazzan Legate)', cost: '' });
    if (NEAR.THWART.test(l) && permanents(s).filter(c => isA(c, 'island')).length >= 3) out.push({ key: 'thwart', label: 'For free, returning three Islands to your hand', cost: '' }); // Thwart (app.js)
    if (NEAR.GUSH.test(l) && permanents(s).filter(c => isA(c, 'island')).length >= 2) out.push({ key: 'gush', label: 'For free, returning two Islands to your hand', cost: '' }); // Gush (app.js)
    if (NEAR.FOIL.test(l) && s.zones.hand.some(iid => isA(s.cards[iid], 'island')) && s.zones.hand.length >= 3) out.push({ key: 'foil', label: 'For free, discarding an Island and another card', cost: '' }); // Foil (app.js)
    const o3 = lastTables.find(t => t && t.zones && t !== s);
    if (NEAR.SUBMERGE.test(l) && o3 && permanents(o3).some(c => isA(c, 'forest')) && permanents(s).some(c => isA(c, 'island'))) out.push({ key: 'free', label: 'For free (Submerge)', cost: '' });
    const wb = NEAR.WATERBEND_EXTRA.exec(l);
    if (wb) out.push({ key: 'kicked', label: `With waterbend (${cost}${wb[1]})`, cost: cost + wb[1] }); // Spirit Water Revival
  }
  // Darksteel Monolith: once each turn, a colorless spell from your hand for {0} (app.js: monolithTurn)
  if (s.monolithTurn !== s.turn && inst.zone === 'hand' && !G.isLand(inst) && !colorsOfInst(inst, defOf).length && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.MONOLITH.test(l)))) out.push({ key: 'monolith', label: 'For {0} (Darksteel Monolith, once a turn)', cost: '' });
  // One with the Multiverse: once each of your turns, a spell from your hand or the top of your library for free (app.js: multiverseTurn)
  if (s.multiverseTurn !== s.turn && !s.offTurn && !G.isLand(inst) && (inst.zone === 'hand' || (inst.zone === 'library' && s.zones.library[0] === inst.iid)) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.MULTIVERSE_FREE.test(l)))) out.push({ key: 'multiverse', label: 'For free (One with the Multiverse, once a turn)', cost: '' });
  // Casualty N (Flawless Forgery), Anhelo's first instant or sorcery each turn: sacrifice a creature with power N or more as it's cast for a copy
  // (app.js sacrifices it: sacIid; the copy is replicate's)
  const casualty = oracleLines(inst, defOf).map(l => /^casualty (\d+)$/i.exec(l)).find(Boolean)
    || (/\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && s.anheloTurn !== s.turn && permanents(s).map(c => oracleLines(c, defOf).map(l => NEAR.ANHELO.exec(l)).find(Boolean)).find(Boolean));
  if (casualty) creatures(s, c => !c.commander && stats(c, factsOf(c, defOf)).pow >= Number(casualty[1])).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, 3)
    .forEach(c => out.push({ key: 'replicate1', label: `Casualty ${casualty[1]}: sacrifice ${c.name} for a copy`, cost, kicks: 1, sacIid: c.iid }));
  // Henzie: creature spells with mana value 4 or greater have blitz for their mana cost, {1} less for each time you've cast your commander
  const henzie = inst.zone === 'hand' && G.isCreature(inst) && !oracleLines(inst, defOf).some(l => /^blitz\b/i.test(l))
    && permanents(s).map(c => oracleLines(c, defOf).map(l => B29.HENZIE.exec(l)).find(Boolean)).find(m => m && cmcOfInst(inst, defOf) >= Number(m[1]));
  if (henzie) {
    const casts = Object.values(s.cards).filter(c => c.commander).reduce((n, c) => n + (c.castCount || 0), 0);
    const generic = Number((/\{(\d+)\}/.exec(cost) || [0, 0])[1]);
    const blitz = `${Math.max(0, generic - casts) ? `{${Math.max(0, generic - casts)}}` : ''}${cost.replace(/\{\d+\}/, '')}`;
    out.push({ key: 'blitz', label: `Blitz (${blitz}, Henzie): haste, draw a card when it dies, sacrificed at the end step`, cost: blitz });
  }
  // Chorus of the Conclave: a creature spell may cost {1}, {2} or {3} more for that many +1/+1 counters (app.js: extraCounters, enterTrigger's enterCounters)
  if (G.isCreature(inst) && permanents(s).some(c => oracleLines(c, defOf).some(l => B29.CHORUS.test(l)))) [1, 2, 3].forEach(n => out.push({ key: `chorus${n}`, label: `Pay {${n}} more for ${n} +1/+1 counter${n === 1 ? '' : 's'} (Chorus of the Conclave)`, cost: `${cost}{${n}}`, extraCounters: n }));
  // Marshland Bloodcaster: the next spell this turn for life equal to its mana value (s.lifeNextTurn; app.js uses it up)
  else if (s.lifeNextTurn === s.turn) out.push({ key: 'life', label: `For ${cmcOfInst(inst, defOf)} life instead (Marshland Bloodcaster)`, cost: '', life: cmcOfInst(inst, defOf) });
  for (const line of oracleLines(inst, defOf)) {
    let m;
    if ((m = /^offspring ((?:\{[^}]+\})+)/i.exec(line))) out.push({ key: 'offspring', label: `With offspring (${cost}${m[1]}): also a 1/1 token copy`, cost: cost + m[1] });
    else if ((m = /^freerunning ((?:\{[^}]+\})+)/i.exec(line)) && s.freerunTurn === s.turn) out.push({ key: 'freerun', label: `Freerunning (${m[1]})`, cost: m[1] });
    // Ruinous Path: "Awaken 4—{5}{B}{B}" (spellCast animates a land of yours: awakenN)
    else if ((m = /^awaken (\d+)\s*[—-]\s*((?:\{[^}]+\})+)/i.exec(line))) out.push({ key: 'awaken', label: `Awaken ${m[1]} (${m[2]}): also a land of yours becomes a 0/0 Elemental with ${m[1]} +1/+1 counters and haste`, cost: m[2], awaken: Number(m[1]) });
    // Emerge {5}{U}{U} (Elder Deep-Fiend), artifact offering (Blast-Furnace Hellkite): sacrifice a creature (an artifact), its mana value off the
    // generic part (app.js sacrifices it: sacIid)
    else if ((m = /^emerge ((?:\{[^}]+\})+)/i.exec(line)) || (m = B29.ARTIFACT_OFFERING.exec(line))) {
      const offering = !/^emerge/i.test(line);
      for (const c of (offering ? permanents(s).filter(p => isA(p, m[1])) : creatures(s)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 4)) {
        const full = offering ? cost : m[1];
        const generic = Number((/\{(\d+)\}/.exec(full) || [0, 0])[1]);
        const rest = full.replace(/\{\d+\}/, '');
        const left = Math.max(0, generic - cmcOfInst(c, defOf));
        const reduced = `${left ? `{${left}}` : ''}${rest}`;
        out.push({ key: offering ? 'offering' : 'emerge', label: `${offering ? 'Offering' : 'Emerge'} (${reduced}), sacrificing ${c.name}`, cost: reduced, sacIid: c.iid });
      }
    }
    else if ((m = /^you may pay ((?:\{[^}]+\})+) rather than pay this spell's mana cost\.?$/i.exec(line))) out.push({ key: 'alt', label: `For ${m[1]} instead${oracleLines(inst, defOf).some(l => /^if the .+ cost was paid, an opponent draws/i.test(l)) ? ' (an opponent draws a card)' : ''}`, cost: m[1] });
    // Flawless Maneuver: "If you control a commander, you may cast this spell without paying its mana cost."
    else if (/^if you control a commander, you may cast this spell without paying its mana cost\.?$/i.test(line) && permanents(s).some(c => c.commander)) out.push({ key: 'free', label: 'For free (you control a commander)', cost: '' });
    else if ((m = /^impending (\d+)\s*[—-]\s*((?:\{[^}]+\})+)/i.exec(line))) out.push({ key: 'impending', label: `Impending (${m[2]}): ${m[1]} time counters, not a creature until they're gone`, cost: m[2], impending: Number(m[1]) });
    else if ((m = /^bestow ((?:\{[^}]+\})+)/i.exec(line))) out.push({ key: 'bestow', label: `Bestow (${m[1]}): an aura on a creature, a creature again when that one leaves`, cost: m[1] });
    else if ((m = /^mutate ((?:\{[^}]+\})+)/i.exec(line)) && mutateHosts(s, inst, defOf).length) out.push({ key: 'mutate', label: `Mutate (${m[1]}) onto a non-Human creature you own`, cost: m[1] });
    else if (/^(?!.)/.test(line)) {} // (never)
    else if ((m = /^(morph|megamorph|disguise) ((?:\{[^}]+\})+)/i.exec(line))) {
      // Obscuring Aether: face-down spells cost {1} less; Panoptic Projektor: the next one {3} less
      const less = permanents(s).flatMap(w => oracleLines(w, defOf).map(l => NEAR.DOWN_DISCOUNT.exec(l)).filter(Boolean)).reduce((k, x) => k + Number(x[1]), 0) + (s.faceDownNext && s.faceDownNext.turn === s.turn ? s.faceDownNext.n : 0);
      const k = Math.max(0, 3 - less);
      out.push({ key: 'morph', label: `Face down as a 2/2 for {${k}}${/disguise/i.test(m[1]) ? ' with ward {2}' : ''} (turn it up for ${m[2]})`, cost: k ? `{${k}}` : '' });
    }
    else if ((m = /^suspend (\d+)\s*[—-]\s*((?:\{[^}]+\})+)/i.exec(line))) out.push({ key: 'suspend', label: `Suspend ${m[1]} (${m[2]}): exile it with ${m[1]} time counters, cast it free when the last comes off`, cost: m[2], suspend: Number(m[1]) });
    // Multikicker {2} (Batroc): kicked once, twice or three times (inst.kickCount).
    else if ((m = /^multikicker ((?:\{[^}]+\})+)/i.exec(line))) [1, 2, 3].forEach(n => out.push({ key: `multikick${n}`, label: `Kicked ${n === 1 ? 'once' : n === 2 ? 'twice' : 'three times'} (${cost}${m[1].repeat(n)})`, cost: cost + m[1].repeat(n), kicks: n }));
    // Replicate {2} (Super Combo, Changing Loyalty): paid once, twice or three times for that many copies (inst.replicateCount).
    else if ((m = /^replicate ((?:\{[^}]+\})+)/i.exec(line)) || (isA(inst, 'saga') && /^saga\b/i.test(line) && permanents(s).some(w => oracleLines(w, defOf).some(l => NEAR.SAGA_REPLICATE.test(l))) && (m = [line, cost]))) [1, 2, 3].forEach(n => out.push({ key: `replicate${n}`, label: `Replicated ×${n} (${cost}${m[1].repeat(n)}): ${n} cop${n === 1 ? 'y' : 'ies'}`, cost: cost + m[1].repeat(n), kicks: n }));
    // Fuse: both halves of a split card from your hand, for both costs (inst.fused: oracleText reads both).
    else if (/^fuse$/i.test(line) && inst.zone === 'hand' && / \/\/ /.test(cost) && !out.some(o => o.key === 'fuse')) out.push({ key: 'fuse', label: `Fused: both halves (${cost.replace(' // ', '')})`, cost: cost.replace(' // ', '') });
    // Squad {1}{W} (Endless Foot Assault, Roadkill Rodney): paid once, twice or three times for that many token copies (inst.squadCount).
    else if ((m = /^squad ((?:\{[^}]+\})+)/i.exec(line))) [1, 2, 3].forEach(n => out.push({ key: 'squad', label: `With squad ×${n} (${cost}${m[1].repeat(n)}): ${n} token cop${n === 1 ? 'y' : 'ies'}`, cost: cost + m[1].repeat(n), kicks: n }));
    // Blitz (Jaxis), dash (Ragavan): haste, then sacrificed (blitz, drawing a card as it dies) or back to your hand at the end step (fastCast).
    else if ((m = /^(blitz|dash) ((?:\{[^}]+\})+)/i.exec(line)) && inst.zone === 'hand') out.push({ key: m[1].toLowerCase(), label: /^blitz$/i.test(m[1]) ? `Blitz (${m[2]}): haste, draw a card when it dies, sacrificed at the end step` : `Dash (${m[2]}): haste, back to your hand at the end step`, cost: m[2] });
    // Kicker (Josu Vess): pay the extra too.
    else if ((m = /^kicker ((?:\{[^}]+\})+)/i.exec(line))) out.push({ key: 'kicked', label: `Kicked (${cost}${m[1]})`, cost: cost + m[1] });
    // Buyback (Capsize): back to your hand as it resolves (game.js's move).
    else if ((m = /^buyback ((?:\{[^}]+\})+)/i.exec(line))) out.push({ key: 'buyback', label: `With buyback (${cost}${m[1]}): it goes back to your hand`, cost: cost + m[1] });
    // Overload (Vandalblast): "target" becomes "each" (spellText).
    else if ((m = /^overload ((?:\{[^}]+\})+)/i.exec(line))) out.push({ key: 'overload', label: `Overloaded (${m[1]}): each instead of target`, cost: m[1] });
    // Evoke (Mulldrifter): cheaper, and sacrificed as it enters (its enter triggers still happen).
    else if ((m = /^evoke ((?:\{[^}]+\})+)/i.exec(line))) out.push({ key: 'evoke', label: `Evoke (${m[1]}): sacrificed as it enters, after its enter triggers`, cost: m[1] });
    // Gift (Scrapshooter, Consumed by Greed): promise an opponent the gift (they draw a card).
    else if ((m = /^gift an? (card|treasure|food|tapped fish|extra turn)\b/i.exec(line))) out.push({ key: 'gift', label: `Promise the gift (an opponent gets ${/card/i.test(m[1]) ? 'a card' : /extra turn/i.test(m[1]) ? 'an extra turn' : `a ${m[1]}`})`, cost, gift: m[1].toLowerCase() });
    // Sephara: "You may pay {W} and tap four untapped creatures you control with flying rather than pay this spell's mana cost."
    else if ((m = /^you may pay ((?:\{[^}]+\})+) and tap (\w+) untapped (.+?) you control(?: with (\w+))? rather than pay this spell's mana cost\.?$/i.exec(line))) {
      const n = toNumber(m[2]);
      const can = creatures(s, c => c !== inst && !c.tapped && isA(c, singular(m[3])) && (!m[4] || stats(c, factsOf(c, defOf)).kw.has(m[4].toLowerCase())));
      if (can.length >= n) out.push({ key: 'altTap', label: `For ${m[1]} and tapping ${m[2]} ${m[3]}${m[4] ? ` with ${m[4]}` : ''}`, cost: m[1], tapOthers: can.slice(0, n).map(c => c.iid) });
    }
  }
  return out;
}
// A blitzed or dashed creature as it enters (inst.fastCast: 'blitz' or 'dash', set by app.js's playCard).
function fastCast(game, s, inst) {
  const how = inst.fastCast;
  delete inst.fastCast;
  if (!how || inst.zone !== 'battlefield') return;
  const p = inst.pump || {};
  inst.pump = { ...p, pow: p.pow || 0, tou: p.tou || 0, kw: [...new Set([...(p.kw || []), 'haste'])] };
  if (how === 'blitz') { inst.diesDraw = true; atNextEnd(game, s, { sacrifice: inst.iid, name: inst.name }); } // died draws the card
  else atNextEnd(game, s, { bounce: inst.iid, why: `${inst.name} (dash)` });
  G.log(s, `${inst.name} ${how === 'blitz' ? 'was blitzed: it has haste and is sacrificed' : 'was dashed: it has haste and goes back to your hand'} at the end step.`);
}
// Convoke: the spell's own keyword, or Fallaji Wayfarer's "Multicolored spells you cast have convoke."
const hasConvoke = (s, spell, defOf) => /^convoke\b/im.test(oracleText(spell, defOf)) || s.nextConvoke === s.turn // Wand of the Worldsoul, Flockchaser Phantom
  || (isA(spell, 'artifact') && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.ARTIFACT_CONVOKE.test(l)))) // Chief Engineer
  || (G.isCreature(spell) && /\blegendary\b/i.test(spell.typeLine || '') && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.WE_RIDE.test(l)))) // We Ride at Dawn
  || (isHistoric(spell) && !(s.spellTurn === s.turn && (s.castThisTurn || []).some(x => isHistoric(x) && x.id !== spell.id)) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.PERI.test(l)))) // Peri Brown
  || (colorsOfInst(spell, defOf).length > 1 && permanents(s).some(c => oracleLines(c, defOf).some(l => /^multicolored spells you cast have convoke\.?$/i.test(l))))
  || (!G.isCreature(spell) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.CAETUS_CONVOKE.test(l)))) // Caetus
  || (G.isCreature(spell) && permanents(s).some(c => oracleLines(c, defOf).some(l => /^creature spells you cast have convoke\.?$/i.test(l)))); // Dazzling Theater
// Taps your untapped creatures (least valuable first) for the mana a spell is short of: each adds
// one mana of a color it is that the cost still needs, or one of its colors (or {C}) for the generic
// part. Stops as soon as the cost can be paid. Returns the creatures' names, or null if it still can't be.
function convokeTap(s, cost, extra, defOf) {
  const canPay = () => !!G.autoPay(JSON.parse(JSON.stringify({ zones: s.zones, cards: s.cards, mana: s.mana, turn: s.turn, life: s.life, log: [] })), cost, extra);
  const need = (String(cost).match(/\{([WUBRG])\}/gi) || []).map(x => x[1].toUpperCase());
  const tapped = [];
  const list = creatures(s, c => !c.tapped).sort((a, b) => value(stats(a, factsOf(a, defOf))) - value(stats(b, factsOf(b, defOf))));
  for (const c of list) {
    if (canPay()) break;
    const cols = colorsOfInst(c, defOf);
    const k = need.find(n => cols.includes(n)) || cols[0] || 'C';
    if (need.includes(k)) need.splice(need.indexOf(k), 1);
    c.tapped = true;
    c.tappedFor = null;
    s.mana[k] = (s.mana[k] || 0) + 1;
    tapped.push(c.name);
    s.lastConvoked = [...(tapped.length === 1 ? [] : s.lastConvoked || []), c.iid]; // Venerated Loxodon (app.js: convokedBy)
  }
  return canPay() ? tapped : null;
}
// Improvise (Kappa Cannoneer): "Your artifacts can help cast this spell. Each artifact you tap after
// you're done activating mana abilities pays for {1}." Taps untapped artifacts (ones that don't make
// mana first) for the generic part it's short of. Returns their names, or null if it still can't be paid.
// Inspiring Statuary: "Nonartifact spells you cast have improvise."
const hasImprovise = (s, spell, defOf) => /^improvise\b/im.test(oracleText(spell, defOf))
  || (!isA(spell, 'artifact') && permanents(s).some(c => oracleLines(c, defOf).some(l => B29.IMPROVISE_ALL.test(l))))
  || (!G.isCreature(spell) && permanents(s).some(c => oracleLines(c, defOf).some(l => NEAR.IMPROVISE_NONCREATURE.test(l)))); // Ironheart
function improviseTap(s, cost, extra, spell = null) {
  const canPay = () => !!G.autoPay(JSON.parse(JSON.stringify({ zones: s.zones, cards: s.cards, mana: s.mana, turn: s.turn, life: s.life, log: [] })), cost, extra, spell);
  const tapped = [];
  const list = permanents(s).filter(c => !c.tapped && c !== spell && /\bartifact\b/i.test(front(c.typeLine || '')))
    .sort((a, b) => (G.sourceOf(s, a) ? 1 : 0) - (G.sourceOf(s, b) ? 1 : 0));
  for (const c of list) {
    if (canPay()) break;
    c.tapped = true;
    c.tappedFor = null;
    s.mana.C = (s.mana.C || 0) + 1;
    tapped.push(c.name);
  }
  return canPay() ? tapped : null;
}
// Serra Avenger: "You can't cast this during your first, second, or third turns of the game."
const castTooEarly = (s, inst, defOf) => (s.turn || 1) <= 3 && oracleLines(inst, defOf).some(l => /^you can't cast .+? during your first, second, or third turns of the game\.?$/i.test(l));
// Thundermane Dragon: "You may cast creature spells with power 4 or greater from the top of your library. If you cast a
// creature spell this way, it gains haste until end of turn." The card that permits it, or null.
const TOP_CAST = /^you may cast creature spells with power (\d+) or greater from the top of your library\b/i;
// Conspicuous Snoop: "You may cast Goblin spells from the top of your library." (no haste); Realmwalker: "You may cast creature spells of
// the chosen type from the top of your library."
const FORTUNE = /^as long as you've cast a spell this turn, you may play cards from the top of your library\.?$/i;
const AUGUR = /^as long as you control three or more creatures with different powers, you may cast creature spells from the top of your library\.?$/i;
const TOP_TYPE = /^you may cast (\w+) spells( of the chosen type)? from the top of your library\.?$/i;
function topCastable(s, inst, defOf) {
  if (!inst || inst.zone !== 'library' || s.zones.library[0] !== inst.iid || G.isLand(inst)) return null;
  const skull = isHistoric(inst) && permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.CRYSTAL_SKULL.test(l))); // Crystal Skull
  if (skull) return skull;
  const chip = permanents(s).find(w => w.attachedTo && oracleLines(w, defOf).some(l => NEAR.REALITY_CHIP.test(l))); // The Reality Chip
  if (chip) return chip;
  const materia = G.isCreature(inst) && permanents(s).find(w => w.attachedTo && oracleLines(w, defOf).some(l => NEAR.SUMMONING_MATERIA.test(l))); // Summoning Materia
  if (materia) return materia;
  const forge = (isA(inst, 'artifact') || !colorsOfInst(inst, defOf).length) && permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.MYSTIC_FORGE.test(l))); // Mystic Forge
  if (forge) return forge;
  const whale = permanents(s).find(w => w.attackedTurn === s.turn && oracleLines(w, defOf).some(l => NEAR.LUNAR_TOP.test(l))); // The Lunar Whale
  if (whale) return whale;
  const web = (isA(inst, 'spider') || !G.isCreature(inst)) && permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.MADAME_WEB.test(l))); // Madame Web
  if (web) return web;
  const kinds = ['artifact', 'creature', 'enchantment', 'instant', 'sorcery', 'planeswalker', 'battle'].filter(k => isA(inst, k));
  const lamp = permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.ILLUMINATOR.test(l)) && lastTables.filter(t => t && t.zones).some(t => t.zones.exile.some(iid => t.cards[iid].exiledWith === w.iid && kinds.some(k => isA(t.cards[iid], k))))); // Cemetery Illuminator
  if (lamp) return lamp;
  const multi = permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.MULTIVERSE_TOP.test(l))); // One with the Multiverse
  if (multi) return multi;
  const elsha = !G.isCreature(inst) && permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.ELSHA.test(l))); // Elsha
  if (elsha) return elsha;
  const nalia = PARTY.some(k => isA(inst, k)) && permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.NALIA_TOP.test(l))); // Nalia de'Arnise
  if (nalia) return nalia;
  const melek = /\b(instant|sorcery)\b/i.test(front(inst.typeLine || '')) && permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.MELEK_TOP.test(l))); // Melek
  if (melek) return melek;
  const galea = (G.isAura(inst) || isA(inst, 'equipment')) && permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.GALEA.test(l))); // Galea
  if (galea) return galea;
  const fourth = isHistoric(inst) && s.fourthTurn !== s.turn && permanents(s).find(w => oracleLines(w, defOf).some(l => NEAR.FOURTH_DOCTOR.test(l))); // The Fourth Doctor
  if (fourth) return fourth;
  const card = inst.bot || defOf(inst.id) || {};
  const pow = Number(card.power);
  const hasty = /\bcreature\b/i.test(front(inst.typeLine || '')) && permanents(s).find(w => oracleLines(w, defOf).some(l => { const m = TOP_CAST.exec(l); return m && pow >= Number(m[1]); }));
  inst.topHasty = !!hasty; // topHaste
  const fortune = s.spellTurn === s.turn && permanents(s).find(w => oracleLines(w, defOf).some(l => FORTUNE.test(l)));
  if (fortune) return fortune;
  const coven = new Set(creatures(s).map(c => stats(c, factsOf(c, defOf)).pow)).size >= 3;
  const augur = /\bcreature\b/i.test(front(inst.typeLine || '')) && coven && permanents(s).find(w => oracleLines(w, defOf).some(l => AUGUR.test(l)));
  if (augur) return augur;
  return hasty || permanents(s).find(w => oracleLines(w, defOf).some(l => { const m = TOP_TYPE.exec(l); return m && isA(inst, singular(m[1])) && (!m[2] || (!!w.chosenType && isA(inst, w.chosenType))); })) || null;
}
// …and the haste it gains as it enters (Thundermane's, not Snoop's).
const topHaste = inst => { if (inst && inst.zone === 'battlefield' && inst.topHasty) inst.pump = { pow: 0, tou: 0, ...inst.pump, kw: [...new Set([...((inst.pump && inst.pump.kw) || []), 'haste'])] }; };
// Morph: the cost to turn a face-down card up ("Morph {3}{R}{R}{R}"), or null.
const morphCost = (inst, defOf) => {
  const text = oracleText(Object.assign({}, inst, { faceDown: false }), defOf);
  const m = /^(?:morph|megamorph|disguise) ((?:\{[^}]+\})+)/im.exec(text);
  if (m) return m[1];
  // A manifested or cloaked creature card: its mana cost
  return inst.manifested && /\bcreature\b/i.test(front((defOf(inst.id) || {}).typeLine || inst.typeLine || '')) ? (defOf(inst.id) || {}).manaCost || null : null;
};
// Mutate: the non-Human creatures you own it can go on (s: your table).
const mutateHosts = (s, inst, defOf) => creatures(s, c => c !== inst && !c.owner && !isA(c, 'human') && !c.faceDown);
// The mutating card goes on top of host: the creature has its power and toughness and the abilities
// of both. Then "Whenever this creature mutates, …" (from either card) triggers.
function mutate(game, s, inst, host, defOf, ctx) {
  if (!inst || !host || host.zone !== 'battlefield') return;
  const card = factsOf(inst, defOf);
  const from = inst.zone;
  s.zones[from].splice(s.zones[from].indexOf(inst.iid), 1);
  inst.zone = 'battlefield';
  inst.mutatedOnto = host.iid;
  s.zones.battlefield.push(inst.iid);
  const text = oracleText(inst, defOf);
  const lines = text.split('\n').map(plainLine).filter(l => l && !/^mutate\b/i.test(l) && !keywords(l).length);
  G.attach(s, inst.iid, host.iid, { pow: 0, tou: 0, kw: keywords(text), lines, setPT: card.power != null ? `${card.power}/${card.toughness}` : null });
  G.log(s, `${inst.name} mutated onto ${host.name} (on top).`);
  spellCast(game, s, inst, defOf, ctx); // it was cast
  for (const line of oracleLines(host, defOf)) {
    const m = /^whenever this creature mutates, (?:you may )?(.+)$/i.exec(line);
    if (m) fireOn(game, s, host, 'mutated', m[1], ctx, defOf);
  }
}
// Offspring: "When this creature enters, create a 1/1 token copy of it."
// Squad: "When this spell enters, create that many tokens that are copies of it."
function squadCopies(s, inst, n) {
  const tok = G.copyAsToken(s, inst.iid, { n });
  if (tok) G.log(s, `${inst.name} (squad): made ${n} token cop${n === 1 ? 'y' : 'ies'}.`);
}
function offspringCopy(s, inst) {
  const tok = G.copyAsToken(s, inst.iid);
  if (!tok) return;
  tok.custom = { pt: '1/1', text: '' };
  G.log(s, `${inst.name} (offspring): made a 1/1 token copy.`);
}

// Interceptor, Shadow's Hound: "Whenever you attack with one or more legendary creatures, you may
// pay {2}{B}. If you do, return this card from your graveyard to the battlefield tapped and
// attacking." The cards in table s's graveyard that can, for these attackers: [{ inst, cost }].
// Persistent Marshstalker: "Whenever you attack with one or more Rats, if there are seven or more cards in your graveyard, you may pay {2}{B}. …"
const GRAVE_ATTACK = /^whenever you attack with one or more (.+?)(?: creatures?)?(?:, if there are (\w+) or more cards in your graveyard)?, you may pay ((?:\{[^}]+\})+)\. if you do, return this card from your graveyard to the battlefield tapped and attacking\.?$/i;
function graveAttackers(s, attackers, defOf) {
  const out = [];
  for (const iid of s.zones.graveyard) {
    const inst = s.cards[iid];
    const m = oracleLines(inst, defOf).map(l => GRAVE_ATTACK.exec(l)).find(Boolean);
    if (m && (!m[2] || s.zones.graveyard.length >= toNumber(m[2])) && attackers.some(a => a && isA(a, m[1]))) out.push({ inst, cost: m[3] });
  }
  return out;
}
// Puts it onto the battlefield tapped and attacking (the caller adds it to the attack).
function returnAttacking(s, inst) {
  G.move(s, inst.iid, 'battlefield');
  inst.tapped = true;
  inst.tappedFor = null;
  inst.attacking = true;
  G.log(s, `${inst.name} returned from the graveyard tapped and attacking.`);
  return inst.iid;
}

// Roshan, Hidden Magister: "Whenever a permanent you control is turned face up, you draw a card and you lose 1 life."
function turnedFaceUp(game, inst, defOf, ctx) {
  // Bane of the Living: "all creatures get -X/-X until end of turn" (X: its morph's X, inst.morphX; 2 when not known)
  if (oracleLines(inst, defOf).some(l => NEAR.TURNED_UP_SHRINK.test(l))) {
    const x = inst.morphX || 2;
    [game, game.bot && game.bot.s].filter(Boolean).forEach(t => creatures(t).forEach(c => pumpBy(c, -x, -x)));
    G.log(game, `${inst.name}: all creatures get -${x}/-${x} until end of turn.`);
  }
  const base = Object.assign({ other: game.bot ? game.bot.s : null, defOf }, ctx, { turned: inst });
  // Panoptic Projektor: these triggers go off once more
  const times = 1 + yourPermanents(game).filter(w => oracleLines(w, defOf).some(l => NEAR.PROJEKTOR.test(l))).length;
  // Megamorph: a +1/+1 counter; Hooded Hydra: five
  if (/^megamorph\b/im.test(oracleText(inst, defOf))) G.counter(game, inst.iid, '+1/+1', 1, { effect: true });
  const hy = oracleLines(inst, defOf).map(l => NEAR.HYDRA_UP.exec(l)).find(Boolean);
  if (hy) G.counter(game, inst.iid, '+1/+1', toNumber(hy[1]) || 0, { effect: true });
  // Thelonite Hermit, Boltbender, Branch of Vitu-Ghazi: "When this … is turned face up, …" (its own)
  for (const line of oracleLines(inst, defOf)) {
    const m = NEAR.FACE_UP_SELF.exec(line);
    if (m) fire(game, inst, 'turned face up', m[1], base, times);
  }
  for (const w of yourPermanents(game)) {
    for (const line of oracleLines(w, defOf)) {
      const m = /^whenever a permanent you control is turned face up, (?:you may )?(?!return this card from your graveyard)(.+)$/i.exec(line);
      if (m) { fire(game, w, `${inst.name} was turned face up`, m[1], base, times); continue; }
      const f = NEAR.FACE_UP_WATCH.exec(line);
      if (!f || (f[2].toLowerCase() === 'another' && w === inst && !f[1]) || (f[3].toLowerCase() === 'creature' && !G.isCreature(inst))) continue;
      if (/this ability triggers only once each turn/i.test(line)) { if (w.faceUpOnce === game.turn) continue; w.faceUpOnce = game.turn; }
      fire(game, w, `${inst.name} was turned face up`, f[4], base, times);
    }
  }
  // Deathmist Raptor: back from your graveyard (face up)
  for (const c of game.zones.graveyard.map(iid => game.cards[iid]).filter(c => oracleLines(c, defOf).some(l => NEAR.RAPTOR.test(l)))) {
    G.move(game, c.iid, 'battlefield', { put: true });
    G.log(game, `${c.name} returned from the graveyard.`);
  }
}

// The Immortal Sun on any table: "Players can't activate planeswalkers' loyalty abilities."
const loyaltyLocked = (game, defOf) => [game, game.bot && game.bot.s].filter(Boolean)
  .some(t => permanents(t).some(c => oracleLines(c, defOf).some(l => /^players can't activate planeswalkers' loyalty abilities\.?$/i.test(l))));

// "A", "A and B", "A, B and C"
const andList = list => (list.length < 3 ? list.join(' and ') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

// "is blocked by your Bear and your Elf: Goblin dies, your Bear dies" for the combat log.
// own(name) words a blocker's name ("your Bear"), mine(name) the attacker's.
function blockText(aName, bNames, r, own, mine) {
  const deaths = [r.a.dead ? `${mine(aName)} dies` : '', ...bNames.map((n, i) => (r.b[i].dead ? `${own(n)} dies` : ''))].filter(Boolean);
  return `${andList(bNames.map(own))}: ${deaths.join(', ') || 'nothing dies'}`;
}

// Life from lifelink in one fight: { attacker, blockers }.
const lifelinkGain = (ast, bsts, r) => ({
  attacker: ast.kw.has('lifelink') ? r.a.dealt : 0,
  blockers: bsts.reduce((n, st, i) => n + (st.kw.has('lifelink') ? r.b[i].dealt : 0), 0),
});

// Combat damage n to a player from a creature: infect gives poison counters instead of life loss,
// toxic N adds N poison counters too. Returns { life, poison }.
const playerHit = (st, n) => ({
  life: n > 0 && !st.kw.has('infect') ? n : 0,
  poison: n > 0 ? (st.kw.has('infect') ? n : 0) + kwN(st, 'toxic') : 0,
});

// Damage from infect or wither to creatures is -1/-1 counters, which stay after the turn.
// Returns how many go on the attacker (a) and on each blocker (b), for the ones that live.
const witherCounters = (ast, bsts, r) => ({
  a: bsts.reduce((n, st, i) => n + (st.kw.has('infect') || st.kw.has('wither') ? r.b[i].dealt : 0), 0),
  b: bsts.map((st, i) => (ast.kw.has('infect') || ast.kw.has('wither') ? r.b[i].dmg : 0)),
});

// Puts those counters on the ones still on the battlefield. aT/bT: the attacker's and blockers' tables.
function applyWither(aT, a, bT, bl, w) {
  if (w.a && a.zone === 'battlefield') G.counter(aT, a.iid, '-1/-1', w.a, { effect: true });
  bl.forEach((b, i) => { if (w.b[i] && b.zone === 'battlefield') G.counter(bT, b.iid, '-1/-1', w.b[i], { effect: true }); });
}

// Opp's attack after you've picked blockers. blocks: { attackerIid: [yourBlockerIid, …] } (a
// single iid works too). Returns a short summary for a message.
// "create a 2/1 … creature token with flying" n times over, as one effect (Inkshield).
const tokensFor = (text, n) => `create ${n} ${String(text).replace(/^an? /i, '').replace(/\btoken\b/i, n === 1 ? 'token' : 'tokens')}`;
function resolveOppAttack(game, blocks, defOf) {
  const s = game.bot.s;
  const pending = game.bot.pending;
  game.bot.pending = null;
  if (!pending) return '';
  refreshGrants(game, defOf);
  // "Whenever this blocks" triggers happen before any damage.
  blockTriggers(game, blocks, defOf, { hitOpps: k => { game.oppLife -= k; }, other: s });
  let dmg = 0;
  let poison = 0;
  const oppHits = []; // Opp's creatures that dealt combat damage to you, for oppCombatDamage
  const lines = [];
  const own = n => `your ${n}`;
  const theirs = n => n;
  const oppDies = a => { if (!regenerates(game, a, defOf, true)) moveOpps(s, a); };
  const yoursDies = b => { if (!regenerates(game, b, defOf, false)) moveYours(game, b, 'graveyard'); };
  // She-Hulk on Opp's side: its blocked Heroes grow first.
  pending.attackers.map(iid => s.cards[iid]).filter(a => a && a.zone === 'battlefield').forEach(a => {
    const bl = [].concat(blocks[a.iid] || []).map(id => game.cards[id]).filter(b => b && b.zone === 'battlefield');
    becameBlocked(s, a, bl.length, defOf, bl, game);
  });
  // Everyone's stats first: a creature of yours can block more than one (Brave the Sands).
  const plan = pending.attackers.map(iid => s.cards[iid]).filter(a => a && a.zone === 'battlefield').map(a => {
    const bl = [].concat(blocks[a.iid] || []).map(id => game.cards[id]).filter(b => b && b.zone === 'battlefield');
    return { a, st: botStats(a), bl, blockers: bl.map(b => ({ key: b.iid, st: stats(b, defOf(b.id)) })) };
  });
  const results = combatAll(plan);
  for (const [i, { a, st: ast, bl, blockers }] of plan.entries()) {
    const iid = a.iid;
    const bsts = blockers.map(b => b.st);
    const r = results[i];
    // Heroic Sacrifice: damage to your other blockers goes to the chosen creature.
    const sp = sponge(game);
    if (sp) bl.forEach((b, j) => { if (b !== sp && r.b[j].dmg > 0) { redirected(game, game, r.b[j].dmg, a.name, defOf); r.b[j] = { ...r.b[j], dmg: 0, dead: false }; } });
    const hit = r.player;
    // Flumph: "whenever this creature is dealt damage"
    creatureDamaged(game, s, a, r.a.dmg, defOf, null, COMBAT);
    bl.forEach((b, j) => creatureDamaged(game, game, b, r.b[j].dmg, defOf, null, COMBAT));
    bl.forEach((b, j) => { if (r.b[j].dmg > 0) hitCreature(game, s, a, b, defOf); if (r.b[j].dealt > 0) hitCreature(game, game, b, a, defOf); });
    combatDealt(game, s, a, r.a.dealt, defOf); // Sword of Hours
    bl.forEach((b, j) => combatDealt(game, game, b, r.b[j].dealt, defOf, { hitOpps: k => { game.oppLife -= k; }, other: s }));
    const gain = lifelinkGain(ast, bsts, r);
    game.oppLife += gain.attacker;
    game.life += gain.blockers;
    const ll = gain.attacker ? ` (Opp gains ${gain.attacker} from lifelink)` : '';
    const pwIid = (pending.targets || {})[iid];
    const pw = pwIid && game.cards[pwIid] && game.cards[pwIid].zone === 'battlefield' ? game.cards[pwIid] : null;
    if (pwIid) { // went after one of your planeswalkers (no damage if it's already gone)
      const pwName = pw ? pw.name : (game.cards[pwIid] || {}).name || 'planeswalker';
      let what = bl.length ? `${a.name} is blocked by ${blockText(a.name, bl.map(b => b.name), r, own, theirs)}` : `${a.name} attacks your ${pwName}`;
      if (hit && pw) what += `${bl.length ? ',' : ':'} ${hit} damage to your ${pw.name}${damagePlaneswalker(pw, defOf(pw.id), hit) ? ', which dies' : ` (loyalty ${pw.counters.loyalty})`}`;
      lines.push(what + ll);
      if (r.a.dead) oppDies(a);
      bl.forEach((b, i) => { if (r.b[i].dead) yoursDies(b); });
      applyWither(s, a, game, bl, witherCounters(ast, bsts, r));
      if (pw && (pw.counters || {}).loyalty <= 0) moveYours(game, pw, 'graveyard');
      continue;
    }
    const fogged = !!game.combatFog && game.combatFog.turn === s.turn && hit > 0; // Inkshield
    // Pariah (yours, on a creature of yours): "All damage that would be dealt to you is dealt to enchanted creature instead."
    const pariah = hit > 0 && yourPermanents(game).map(a => oracleLines(a, defOf).some(l => B29.PARIAH.test(l)) && a.attachedTo && game.cards[a.attachedTo]).find(c => c && c.zone === 'battlefield');
    if (pariah) { creatureDamaged(game, game, pariah, hit, defOf, null, COMBAT); G.log(game, `Pariah: ${hit} damage went to ${pariah.name} instead.`); if (!regenerates(game, pariah, defOf, false) && stats(pariah, defOf(pariah.id)).tou - (pariah.damageTaken || 0) <= 0 && !stats(pariah, defOf(pariah.id)).kw.has('indestructible')) moveYours(game, pariah, 'graveyard'); }
    const colorPro = game.colorPro && game.colorPro.turn === game.turn && (ast.colors || []).includes(game.colorPro.k); // Seht's Tiger
    const shieldYou = (game.playerPro === 'creature' || fogged || proFromOpps(game) || !!pariah || colorPro) && hit > 0; // Serra's Emissary: you have protection from creatures; Absolute Virtue
    const ph = playerHit(ast, shieldYou ? 0 : hit);
    if (shieldYou) lines.push(`${a.name}'s ${hit} damage to you is prevented (${fogged ? game.combatFog.name : proFromOpps(game) ? 'protection' : 'protection from creatures'})`);
    if (fogged && game.combatFog.token) runFor(game, game, { name: game.combatFog.name }, tokensFor(game.combatFog.token, hit), `${hit} damage prevented`, null, defOf);
    if (shieldYou) damagePrevented(game, hit, defOf); // Selfless Squire
    if (ph.poison) { game.poison = (game.poison || 0) + ph.poison; poison += ph.poison; }
    if (hit && !shieldYou) {
      dmg += shieldTake(game, Math.max(0, ph.life - preventsOne(game, defOf))); // Heart-Shaped Herb: 1 less from each attacker; Angel of Salvation
      noteDamage(game, hit);
      oppHits.push({ inst: a, st: ast, card: a.bot });
      if (a.commander) {
        const key = `Opp|${a.name}`;
        game.cmdDamage = game.cmdDamage || {};
        game.cmdDamage[key] = (game.cmdDamage[key] || 0) + hit;
      }
    }
    const px = ph.poison ? ` (${ph.poison} poison)` : '';
    if (!bl.length) { lines.push(`${a.name} hits you for ${hit}${px}${ll}`); continue; }
    lines.push(`${a.name} is blocked by ${blockText(a.name, bl.map(b => b.name), r, own, theirs)}${hit ? `, ${hit} tramples over${px}` : ''}${ll}`);
    if (r.a.dead) oppDies(a);
    bl.forEach((b, i) => { if (r.b[i].dead) yoursDies(b); });
    applyWither(s, a, game, bl, witherCounters(ast, bsts, r));
  }
  if (dmg > 0 && redirected(game, game, dmg, 'Combat damage to you', defOf)) dmg = 0; // Heroic Sacrifice
  if (plan.some(x => !x.bl.length && !(pending.targets || {})[x.a.iid])) jewelSteal(game, game, s, defOf); // your Coveted Jewel
  game.life -= dmg;
  const msg = `Attacked: ${lines.join('; ')}.${dmg ? ` You took ${dmg} (now ${game.life}).` : ''}${poison ? ` You got ${poison} poison (now ${game.poison}).` : ''}`;
  dealtDamage(game, dmg, defOf);
  G.log(s, msg); // shown in your log as Opp's line
  oppCombatDamage(game, oppHits, defOf);
  bigHits(game, s, oppHits, defOf, null);
  monarchHit(game, game, 'you', oppHits.map(h => h.inst), defOf); // Tamiyo, before the crown moves
  if (oppHits.length) takeMonarch(game, 'opp'); // combat damage to the monarch takes it
  endCombatPings(game, game, plan.map(x => x.a), defOf); // your Desert
  endOfCombat(s, plan.map(x => x.a), defOf);
  combatOver(game);
  return msg;
}

// Opp's turn after combat: anything it can still cast, then discard down to 7 and empty its mana.
// Returns its notes; with a spell waiting for your answer (s.stack), resumeTurn finishes the turn.
function endTurn(game, defOf) {
  return mainTwo(game, defOf, []);
}

// After you answer (or let it resolve): Opp's waiting spell resolves, then its turn goes on from
// where it stopped. Returns what beginTurn would (first main phase) or { notes, ended: true }.
function resumeTurn(game, defOf) {
  const bot = game.bot;
  const wait = bot.wait || { phase: 'main1', notes: [] };
  delete bot.wait;
  const notes = wait.notes || [];
  if (bot.s.stack) resolveStack(game, defOf, notes);
  refreshGrants(game, defOf);
  if (wait.phase === 'main1') return mainOne(game, defOf, notes);
  const out = mainTwo(game, defOf, notes);
  return { notes: out, ended: !bot.s.stack };
}

// Sam, Loyal Attendant: "Activated abilities of Foods you control cost {1} less to activate." How much less inst's cost on table s.
const ABILITY_DISCOUNT = /^activated abilities of (\w+?)s? you control cost \{(\d+)\} less to activate\.?$/i;
const activationDiscount = (s, inst, defOf) => permanents(s).reduce((n, w) => n + oracleLines(w, defOf).map(l => ABILITY_DISCOUNT.exec(l))
  .filter(m => m && isA(inst, m[1])).reduce((k, m) => k + Number(m[2]), 0), 0);
// Opp eats its Foods at the end of its turn with the mana it has left, when it's lost life or something of its rewards gaining life
// or sacrificing a Food (Rapacious Guest, Well of Lost Dreams).
function oppEats(game, defOf, notes) {
  const s = game.bot.s;
  const wants = lifeOf(game, 'opp') < 40 || permanents(s).some(w => oracleLines(w, defOf).some(l => GAIN_WATCH.test(l) || /^whenever you (?:create or )?sacrifice an? (?:food|token)\b/i.test(l)));
  if (!wants) return;
  let ate = 0;
  for (const food of permanents(s).filter(c => isA(c, 'food') && !c.tapped)) {
    const cost = `{${Math.max(0, 2 - activationDiscount(s, food, defOf))}}`;
    if (!affordable(s, cost, 0)) break;
    onOpp(game, () => G.autoPay(s, cost));
    G.move(s, food.iid, 'graveyard');
    sacrificed(game, s, food, defOf, null);
    runFor(game, s, food, 'you gain 3 life', 'eaten', null, defOf);
    abilityActivated(game, s, food, defOf, null); // your Harsh Mentor
    ate++;
  }
  if (ate) notes.push(`ate ${ate} Food${ate === 1 ? '' : 's'}`);
}

function giftGiven(game, s, defOf, ctx) {
  for (const w of permanents(s)) {
    const m = oracleLines(w, defOf).map(l => /^whenever you give a gift, (?:you may )?(.+)$/i.exec(l)).find(Boolean);
    if (m) runFor(game, s, w, m[1], 'you gave a gift', s === game ? ctx : null, defOf);
  }
}
function oppStation(game, defOf) {
  const s = game.bot.s;
  for (const ship of permanents(s).filter(c => stationAt(c, defOf) > ((c.counters || {}).charge || 0))) {
    const crew = creatures(s, c => c !== ship && !c.tapped && stats(c, factsOf(c, defOf)).pow > 0).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow);
    const spare = crew.slice(0, Math.max(0, crew.length - 2));
    for (const c of spare) {
      if (((ship.counters || {}).charge || 0) >= stationAt(ship, defOf)) break;
      c.tapped = true;
      s.lastTappedPower = stats(c, factsOf(c, defOf)).pow;
      runFor(game, s, ship, "put charge counters equal to the tapped creature's power on this spacecraft", `station (tapped ${c.name})`, null, defOf);
      tappedWatch(game, s, c, defOf, null);
    }
  }
}
// "Whenever Kilo becomes tapped, …" (station, and your abilities' tap costs: app.js). Attacking reads it as an attack (plainLine).
function tappedWatch(game, s, inst, defOf, ctx) {
  const watcher = game && game.bot ? (s === game ? game.bot.s : game) : null;
  if (watcher && G.isCreature(inst) && !inst.attacking) permanents(watcher).forEach(w => { const tf = oracleLines(w, defOf).map(l => NEAR.TAPPED_FOE.exec(l)).find(Boolean); if (tf) runFor(game, watcher, w, tf[1], `${inst.name} became tapped`, watcher === game ? ctx : null, defOf); });
  for (const line of oracleLines(inst, defOf)) {
    const m = /^whenever (.+?) becomes tapped, (?:you may )?(.+)$/i.exec(line);
    if (m && isSelf(m[1], inst)) runFor(game, s, inst, m[2], 'became tapped', s === game ? ctx : null, defOf);
  }
}
function mainTwo(game, defOf, notes) {
  const s = game.bot.s;
  if (game.bot.skipping) { // a skipped turn (beginTurn): nothing happens in it
    delete game.bot.skipping;
    delete game.offTurn;
    s.offTurn = true;
    return notes;
  }
  if (mainCasts(game, defOf, notes, 'main2')) return notes;
  oppLoyalty(game, defOf, notes); // one cast in this main phase
  oppEats(game, defOf, notes);
  oppStation(game, defOf);
  // End step: "mill four, then return up to two Rat creature cards" when its library can spare them.
  for (const t of endStepTriggers(s, defOf)) {
    if (s.zones.library.length < t.mill + 5) continue;
    G.mill(s, t.mill);
    const back = returnable(s, t).sort((x, y) => (s.cards[y].bot ? s.cards[y].bot.cmc : 0) - (s.cards[x].bot ? s.cards[x].bot.cmc : 0)).slice(0, t.up);
    back.forEach(iid => G.move(s, iid, 'hand'));
    const names = andList(back.map(iid => s.cards[iid].name));
    G.log(s, `${t.inst.name}: Opp milled ${t.mill}${back.length ? ` and returned ${names} to its hand` : ''}.`);
    notes.push(`milled ${t.mill} with ${t.inst.name}${back.length ? ` and got back ${names}` : ''}`);
  }
  phaseTriggers(game, s, 'second main', defOf, null); // Ninja Pizza, Michelangelo: "At the beginning of your second main phase, …" (after combat)
  phaseTriggers(game, s, 'end step', defOf, null);
  flickerReturn(game); // Eerie Interlude: "at the beginning of the next end step"
  if (monarchOf(game) === 'opp') {
    const more = monarchExtra(game, defOf); // Archivist of Gondor
    G.drawCards(s, 1 + more, true);
    G.log(s, `Opp is the monarch and drew ${more ? `${1 + more} cards` : 'a card'}.`);
  }
  const jinCap = Math.max(0, 7 - 7 * lastTables.filter(t => t && t.zones && t !== s).reduce((k, t) => k + permanents(t).filter(w => oracleLines(w, defOf).some(l => NEAR.JIN_HAND.test(l))).length, 0) - permanents(s).reduce((k, w) => k + oracleLines(w, defOf).map(l => NEAR.THOUGHT_EATER.exec(l)).filter(Boolean).reduce((j, x) => j + toNumber(x[1]), 0), 0)); // Jin-Gitaxias, Core Augur; Thought Eater, Thought Devourer
  while (s.zones.hand.length > Math.max(0, jinCap - (s.handCapMinus || 0)) && !noMaxHand(s, defOf)) G.move(s, worstInHand(s), 'graveyard'); // Reliquary Tower; Inspired Idea
  G.emptyMana(s);
  runAtEnd(game, defOf, null); // "at the beginning of the next end step" (Venser's copies, Avacyn, Synthetic Destiny)
  endImpending(s, defOf);
  returnLent(game, s, defOf); // Treasure Nabber's loot goes back
  G.endOfTurn(s);
  G.endOfTurn(game);
  delete game.offTurn;
  s.offTurn = true;
  G.log(s, 'Opp ended its turn.');
  return notes;
}

// Opp blocks your attack and the damage is done. attacks: [{ iid, pw }], your creatures that
// attack and, for ones going after a planeswalker, which of Opp's. Returns a short summary for a message.
function resolveYourAttack(game, attacks, defOf, combatCtx = {}) {
  const st = yourAttackBlocks(game, attacks, defOf);
  return finishYourAttack(game, st.attackers, st.blocks, defOf, st.answered, combatCtx);
}
// Ninjutsu: after blocks, an unblocked attacker (attackerIid) goes back to your hand and the ninja
// (ninjaIid, in your hand) comes in tapped and attacking in its place. state: yourAttackBlocks's.
function ninjutsu(game, state, attackerIid, ninjaIid, defOf) {
  const a = state.attackers.find(x => x.inst.iid === attackerIid && !(state.blocks.get(x) || []).length);
  const ninja = game.cards[ninjaIid];
  if (!a || !ninja || ninja.zone !== 'hand') return false;
  const back = a.inst;
  G.move(game, back.iid, 'hand');
  ninja.combatEntry = true; // its "When this enters" picks its own targets (combat won't wait)
  G.move(game, ninjaIid, 'battlefield', { put: true });
  delete ninja.combatEntry;
  ninja.tapped = true;
  ninja.tappedFor = null;
  ninja.attacking = true;
  a.inst = ninja;
  a.st = stats(ninja, defOf(ninja.id));
  G.log(game, `Ninjutsu: ${back.name} returned to your hand and ${ninja.name} is attacking in its place.`);
  return true;
}
// Your attack up to Opp's blocks: { attackers, blocks, answered } for finishYourAttack.
function yourAttackBlocks(game, attacks, defOf) {
  const s = game.bot.s;
  if (attacks.length) game.attackedYou = true; // Opp's Weathered Sentinels
  if (attacks.length) attackedBy(game, s, attacks.map(x => game.cards[typeof x === 'string' ? x : x.iid]), defOf, null); // Opp's Marchesa's Decree
  refreshGrants(game, defOf);
  // "Whenever this attacks" triggers, exalted, battle cry, annihilator; tokens that enter attacking
  // go after the same player or planeswalker.
  const list = attacks.map(x => (typeof x === 'string' ? { iid: x } : x));
  const joined = declareAttack(game, list.map(a => game.cards[a.iid]), defOf, {
    sacrifice: (n, why) => oppSacrifices(game, n, why), game, ctx: { hitOpps: n => { game.oppLife -= n; } },
    info: inst => ({ player: !(list.find(a => a.iid === inst.iid) || {}).pw }),
  })
    .map(([from, iid]) => ({ iid, pw: (list.find(a => a.iid === from) || {}).pw }));
  attacks = list.concat(joined);
  let attackers = attacks.map(x => (typeof x === 'string' ? { iid: x } : x))
    .map(x => ({ inst: game.cards[x.iid], pw: x.pw && s.cards[x.pw] && s.cards[x.pw].zone === 'battlefield' ? s.cards[x.pw] : null }))
    .filter(a => a.inst && a.inst.zone === 'battlefield')
    .map(a => Object.assign(a, { st: stats(a.inst, defOf(a.inst.id)) }))
    .sort((a, b) => hitOf(b.st) - hitOf(a.st));
  // Opp's instants when you attack: removal on an attacker, before blocks.
  const answered = oppInstantAt(game, defOf, 'attack', attackers);
  attackers = attackers.filter(a => a.inst.zone === 'battlefield');
  // uses: how many attackers it can still block (Brave the Sands gives each one more).
  // Void Winnower (yours): "Your opponents can't block with creatures with even mana values."
  const winnowed = winnows(game, WINNOW_BLOCK, defOf);
  const free = creatures(s, c => !c.tapped && !(winnowed && cmcOfInst(c, defOf) % 2 === 0)).map(inst => ({ inst, st: botStats(inst), uses: blocksAllowed(s, inst, defOf) }));
  // Mirri attacking (or Silent Arbiter): only so many of Opp's creatures can block.
  const limit = blockRules(botRules(game, defOf).all, attackers.map(a => a.inst), defOf);
  if (limit.why) G.log(game, `${limit.why[0].toUpperCase()}${limit.why.slice(1)}.`);
  let blocks = pickBlocks(attackers, free, game.oppLife, Math.min(limit.cap, blockersAffordable(s, limit.tax)), s);
  // Archangel of Tithes: Opp pays for each of its blockers.
  const blockerCount = new Set([...blocks.values()].flat().map(b => b.inst)).size;
  if (limit.tax && blockerCount) { onOpp(game, () => G.autoPay(s, `{${limit.tax * blockerCount}}`)); G.log(game, `Opp paid {${limit.tax * blockerCount}} to block.`); }
  // Berserker's Frenzy: Opp's creatures must block this turn (all), or block the way you'd choose (worst).
  const forced = s.forcedBlock && s.forcedBlock.turn === game.turn ? s.forcedBlock : null;
  if (forced) blocks = forcedBlocks(attackers, free, forced.worst ? new Map() : blocks, forced, s);
  // Peema Aether-Seer: "Target creature blocks this turn if able."
  const must = free.filter(b => b.inst.mustBlock === game.turn);
  if (must.length) blocks = forcedBlocks(attackers, must, blocks, {}, s);
  // Treeshaker Chimera, Noble Quarry: "All creatures able to block this creature do so." (its unassigned blockers go to it)
  const lured = attackers.filter(a => !a.pw && a.st.kw.has('lure'));
  if (lured.length) {
    const busy = new Set([...blocks.values()].flat().map(b => b.inst));
    for (const b of free.filter(f => !busy.has(f.inst))) { const a = lured.find(x => canBlock(b.st, x.st, s)); if (a) blocks.set(a, [...(blocks.get(a) || []), b]); }
  }

  // Opp's "whenever this blocks" triggers, then everyone's stats again with the pumps.
  // Tokens made "blocking that creature" (Brimaz) block the same attacker.
  const declared = [...blocks.values()].flat().map(b => b.inst);
  for (const [a, list] of blocks) [...list].forEach(b => combatTrigger(s, b.inst, 'blocks', defOf, Object.assign(oppCtx(game, b.inst, defOf), { run: fn => onOpp(game, fn), blocked: a.inst })).forEach(iid => list.push({ inst: s.cards[iid], st: botStats(s.cards[iid]) })));
  blockWatch(game, s, defOf, null, declared);
  if (blocks.size) {
    attackers.forEach(a => { a.st = stats(a.inst, defOf(a.inst.id)); });
    [...blocks.values()].flat().forEach(b => { b.st = botStats(b.inst); });
  }
  return { attackers, blocks, answered };
}

// Berserker's Frenzy on the defending side's blocks. all: every creature that isn't blocking yet and
// can block does (the attacker it kills, else the biggest). worst: you choose, so each blocks an
// attacker it dies to without killing, and the rest don't block.
function forcedBlocks(attackers, free, blocks, forced, defender) {
  const busy = new Set([...blocks.values()].flat().map(b => b.inst));
  const add = (a, b) => { blocks.set(a, [...(blocks.get(a) || []), b]); busy.add(b.inst); };
  for (const b of free) {
    if (busy.has(b.inst)) continue;
    const can = attackers.filter(a => canBlock(b.st, a.st, defender) && !(a.st.kw.has('menace')));
    if (!can.length) continue;
    if (forced.worst) {
      const doomed = can.find(a => { const r = combat(a.st, [b.st]); return r.b[0].dead && !r.a.dead; });
      if (doomed) add(doomed, b);
    } else add(can.find(a => combat(a.st, [b.st]).a.dead) || can[0], b);
  }
  return blocks;
}

// How the defending side blocks: kill an attacker without dying, trade for something at least as
// good, or wall it; chump only when the rest would be lethal. attackers [{ inst, st, pw }], free
// [{ inst, st, uses }] its untapped creatures, life its life, cap the most creatures that may block
// (Mirri), defender its table (for landwalk). Returns Map attacker → [blockers].
function pickBlocks(attackers, free, life, cap, defender) {
  free = [...free];
  const blocks = new Map();
  let room = cap;
  const take = (a, picks) => {
    const fresh = (picks || []).filter(p => !p.used).length;
    if (!picks || !picks.length || fresh > room) return;
    room -= fresh;
    blocks.set(a, picks);
    // One that can block again does so with what it has left: its power after killing this
    // attacker, its toughness after the damage it takes.
    const r = combat(a.st, picks.map(p => p.st));
    picks.forEach((p, i) => {
      p.used = true;
      p.uses--;
      if (p.uses > 0 && !r.b[i].dead) {
        const kw = new Set([...p.st.kw].filter(k => k !== TOUGH_DMG)); // what it has left is in pow now
        p.st = { ...p.st, pow: Math.max(0, hitOf(p.st) - Math.max(0, a.st.tou)), tou: p.st.tou - r.b[i].dmg, kw };
      }
      else free.splice(free.indexOf(p), 1);
    });
  };
  const byValue = list => [...list].sort((x, y) => value(x.st) - value(y.st));
  const lostIn = (group, r) => group.filter((b, i) => r.b[i].dead).reduce((n, b) => n + value(b.st), 0);
  for (const a of attackers) {
    const can = byValue(free.filter(b => canBlock(b.st, a.st, defender)));
    if (a.st.kw.has('menace')) {
      // Only two together: the pair that kills it losing the least, if that's worth it.
      let best = null;
      can.forEach((x, i) => can.slice(i + 1).forEach(y => {
        const r = combat(a.st, [x.st, y.st]);
        const lost = lostIn([x, y], r);
        if (r.a.dead && lost <= value(a.st) && (!best || lost < best.lost)) best = { pair: [x, y], lost };
      }));
      if (best) take(a, best.pair);
      continue;
    }
    const tries = can.map(b => ({ b, r: fight(a.st, b.st) }));
    const good = tries.filter(x => x.r.a.dead && !x.r.b.dead).map(x => x.b);
    const trade = tries.filter(x => x.r.a.dead && x.r.b.dead && value(a.st) >= value(x.b.st)).map(x => x.b);
    const wall = tries.filter(x => !x.r.b.dead).map(x => x.b);
    const pick = byValue(good)[0] || byValue(trade)[0] || byValue(wall)[0];
    if (pick) take(a, [pick]);
  }
  // Chump block when the rest would be lethal (two chumps for menace).
  const incoming = () => attackers.filter(a => !a.pw && !blocks.has(a)).reduce((n, a) => n + toPlayer(a.st), 0);
  for (const a of attackers) {
    if (incoming() < life) break;
    if (blocks.has(a)) continue;
    const picks = byValue(free.filter(b => canBlock(b.st, a.st, defender))).slice(0, a.st.kw.has('menace') ? 2 : 1);
    if (legalBlock(a.st, picks.length)) take(a, picks);
  }
  return blocks;
}

// She-Hulk: "Whenever a Hero you control becomes blocked, put a +1/+1 counter on that Hero for each
// creature blocking it." inst (on table s) was blocked by n creatures. Returns true if it changed.
const BLOCKED_GROW = /^whenever an? (.+?) you control becomes blocked, put an? ([\w+/-]+) counter on that \w+ for each creature blocking it\.?$/i;
// Somberwald Alpha: "Whenever a creature you control becomes blocked, it gets +1/+1 until end of turn."
const BLOCKED_PUMP = /^whenever an? (.+?) you control becomes blocked, it gets ([+-]\d+)\/([+-]\d+) until end of turn\.?$/i;
function afflictOf(s, inst, defOf) {
  let k = 0;
  for (const l of oracleLines(inst, defOf)) { const m = /^afflict (\d+)$/i.exec(l); if (m) k += Number(m[1]); const cp = NEAR.CYBER_AFFLICT.exec(l); if (cp && isA(inst, 'artifact')) k += Number(cp[1]); const ls = /^sliver creatures you control have afflict (\d+)\.?$/i.exec(l); if (ls && isA(inst, 'sliver')) k += Number(ls[1]); }
  for (const w of permanents(s).filter(w => w !== inst)) {
    for (const l of oracleLines(w, defOf)) { const m = /^other (\w+?)s you control have afflict (\d+)\.?$/i.exec(l); if (m && isA(inst, m[1])) k += Number(m[2]); const cp = NEAR.CYBER_AFFLICT.exec(l); if (cp && isA(inst, 'artifact')) k += Number(cp[1]); const ls = /^sliver creatures you control have afflict (\d+)\.?$/i.exec(l); if (ls && isA(inst, 'sliver')) k += Number(ls[1]); }
  }
  return k;
}
const NORIN_SWIFT = /^whenever a creature you control becomes blocked, you may exile it\. you may play that card from exile this turn\.?$/i;
// Goblin Cadets: it goes to the other player once it blocks or is blocked (after combat damage it stays there).
function cadetsSwap(s, inst, defOf, game) {
  if (!game || !game.bot || !inst || inst.zone !== 'battlefield' || !oracleLines(inst, defOf).some(l => NEAR.CADETS.test(l))) return;
  const o = s === game ? game.bot.s : game;
  gainControl(s, inst.iid, o, defOf);
  G.log(s, `${inst.name} went over to the opponent.`);
}
function becameBlocked(s, inst, n, defOf, blockers = [], game = null) {
  if (inst && n) permanents(s).filter(e => e.attachedTo === inst.iid && oracleLines(e, defOf).some(l => NEAR.LENS.test(l))).forEach(() => G.drawCards(s, 2, !!(game && s !== game))); // Infiltration Lens
  if (inst && oracleLines(inst, defOf).some(l => NEAR.GHOUL_BLOCKED.test(l))) { const gm = game || lastTables.find(t => t && t.bot); if (gm) addLife(gm, s === gm ? 'opp' : 'you', -4); } // Vedalken Ghoul
  cadetsSwap(s, inst, defOf, game || lastTables.find(t => t && t.bot));
  if (inst && n && oracleLines(inst, defOf).some(l => NEAR.HEIR_BLOCKED.test(l))) G.drawCards(s, 3, !!(game && s !== game)); // Saprazzan Heir
  if (inst && n && inst.zone === 'battlefield' && oracleLines(inst, defOf).some(l => NEAR.RAIDER_BLOCKED.test(l))) { G.move(s, inst.iid, inst.commander ? 'command' : 'hand'); return; } // Saprazzan Raider
  if (inst && n && game && game.bot && s === game && oracleLines(inst, defOf).some(l => NEAR.PORT_INSPECTOR.test(l))) G.log(s, `${inst.name}: their hand is ${game.bot.s.zones.hand.map(iid => game.bot.s.cards[iid].name).join(', ') || 'empty'}.`); // Port Inspector
  { const nb = inst && n && oracleLines(inst, defOf).map(l => NEAR.NAUTILUS_BLOCKED.exec(l)).find(Boolean); if (nb) G.drawCards(s, /two/i.test(nb[1]) ? 2 : 1, !!(game && s !== game)); } // Chambered Nautilus, Drelnoch
  { const gm = game || lastTables.find(t => t && t.bot); const bt = gm && gm.bot ? (s === gm ? gm.bot.s : gm) : null; if (bt && inst) {
    blockers.forEach(b => { if ([gm, gm.bot.s].some(t => permanents(t).some(a => a.attachedTo === b.iid && oracleLines(a, defOf).some(l => NEAR.DWINDLE.test(l)))) && bt.cards[b.iid] === b && b.zone === 'battlefield') { G.move(bt, b.iid, b.commander ? 'command' : 'graveyard'); G.log(bt, `Dwindle: ${b.name} was destroyed.`); } }); // Dwindle
    const fighter = oracleLines(inst, defOf).some(l => NEAR.DREAM_FIGHTER.test(l)); blockers.forEach(b => { if (b.zone !== 'battlefield') return; if (fighter || oracleLines(b, defOf).some(l => NEAR.DREAM_FIGHTER.test(l))) { b.phasedOut = true; inst.phasedOut = true; delete inst.attacking; } }); // Dream Fighter
    const bs = oracleLines(inst, defOf).map(l => NEAR.BLOCKER_SHRINKS.exec(l)).find(Boolean); if (bs) blockers.forEach(b => pumpBy(b, -Number(bs[1]), -Number(bs[2]))); // Order of the Alabaster Host
  } }
  if (inst && blockers.some(b => (b.damageTaken || 0) > 0) && oracleLines(inst, defOf).some(l => NEAR.GIANT_SHARK.test(l))) { pumpBy(inst, 2, 0); inst.pump = { pow: 0, tou: 0, ...inst.pump, kw: [...new Set([...((inst.pump && inst.pump.kw) || []), 'trample'])] }; } // Giant Shark (blocked)
  if (inst && blockers.length && oracleLines(inst, defOf).some(l => NEAR.SHAPE_STEALER.test(l))) { const b = blockers[0]; const x = stats(b, factsOf(b, defOf)); const me = stats(inst, factsOf(inst, defOf)); pumpBy(inst, x.pow - me.pow, x.tou - me.tou); } // Shape Stealer (blocked; the first blocker)
  if (inst && blockers.length && oracleLines(inst, defOf).some(l => NEAR.ENTRANCER.test(l))) { const gm = game || lastTables.find(t => t && t.bot); const o = gm && gm.bot ? (s === gm ? gm.bot.s : gm) : null; if (o) blockers.forEach(b => { if (o.cards[b.iid] === b && b.zone === 'battlefield') gainControl(o, b.iid, s, defOf); }); } // Tolarian Entrancer (at once)
  if (inst && n && oracleLines(inst, defOf).some(l => NEAR.FERNY_BLOCKED.test(l))) artifactTokens(s, inst, 1, 'treasure'); // Bill Ferny (a Treasure)
  let changed = false;
  if (!inst || !n) return false;
  const aff = game ? afflictOf(s, inst, defOf) : 0;
  if (aff) { addLife(game, s === game ? 'opp' : 'you', -aff); G.log(s, `${inst.name} (afflict ${aff}): the defending player loses ${aff} life.`); }
  // The Ring's third temptation: each creature blocking your Ring-bearer is sacrificed at end of combat (combatOver).
  if (s.ringBearer === inst.iid && (s.ringTempts || 0) >= 3) blockers.forEach(b => { if (b) b.sacAfterCombat = true; });
  // Norin, Swift Survivalist: "Whenever a creature you control becomes blocked, you may exile it. You may play that card from exile this turn."
  // (when its blockers would kill it; it's out of the combat then)
  if (G.isCreature(inst) && !inst.token && permanents(s).some(w => oracleLines(w, defOf).some(l => NORIN_SWIFT.test(l)))
    && combat(stats(inst, factsOf(inst, defOf)), blockers.filter(Boolean).map(b => stats(b, factsOf(b, defOf)))).a.dead) {
    G.move(s, inst.iid, 'exile');
    inst.playable = { turn: s.turn };
    G.log(s, `Norin, Swift Survivalist: ${inst.name} was blocked, so it was exiled (it can be played from exile this turn).`);
    return true;
  }
  for (const w of permanents(s)) {
    for (const line of oracleLines(w, defOf)) {
      const bp = BLOCKED_PUMP.exec(line);
      if (bp && G.isCreature(inst) && isA(inst, bp[1])) {
        inst.pump = { ...inst.pump, pow: (inst.pump ? inst.pump.pow : 0) + Number(bp[2]), tou: (inst.pump ? inst.pump.tou : 0) + Number(bp[3]) };
        G.log(s, `${w.name}: ${inst.name} was blocked, so it gets ${bp[2]}/${bp[3]} until end of turn.`);
        changed = true;
        continue;
      }
      const m = BLOCKED_GROW.exec(line);
      if (!m || !isA(inst, m[1])) continue;
      G.counter(s, inst.iid, m[2].toLowerCase(), n, { effect: true });
      G.log(s, `${w.name}: ${inst.name} was blocked by ${n}, so it gets ${n} ${m[2]} counter${n === 1 ? '' : 's'}.`);
      changed = true;
    }
  }
  return changed;
}

// Your attack after Opp has blocked: the damage, deaths and triggers. answered: what Opp cast first.
function finishYourAttack(game, attackers, blocks, defOf, answered, combatCtx = {}) {
  const s = game.bot.s;
  for (const a of attackers) if (!a.pw && becameBlocked(game, a.inst, (blocks.get(a) || []).length, defOf, (blocks.get(a) || []).map(b => b.inst), game)) a.st = stats(a.inst, defOf(a.inst.id));
  attackers = attackers.filter(a => a.inst.zone === 'battlefield'); // Norin, Swift Survivalist exiled one
  // For "whenever … deals combat damage to a player" (app.js adds the ones that ask you things).
  const hitCtx = {
    hitOpps: n => { game.oppLife -= n; }, other: s,
    loseHalf: () => { game.oppLife -= Math.ceil(Math.max(0, game.oppLife) / 2); },
    exileTop: src => { const c = exileTopCard(game, game, src ? src.name : 'Effect'); game.lastExiledTop = c ? c.iid : null; },
    ...combatCtx,
  };
  const oppDies = b => { if (!regenerates(game, b, defOf, true)) moveOpps(s, b); };
  const yoursDies = a => { if (!regenerates(game, a, defOf, false)) moveYours(game, a, 'graveyard'); };
  if (attackers.some(a => !a.pw && !(blocks.get(a) || []).length)) jewelSteal(game, s, game, defOf); // Opp's Coveted Jewel
  let dmg = 0;
  let poison = 0;
  const lines = [];
  const own = n => `your ${n}`;
  const theirs = n => n;
  const hits = []; // your creatures that dealt combat damage to Opp, for "whenever … deals combat damage" cards
  // Unblocked first strikers hit first, so their triggers (Drana's "put a +1/+1 counter on each
  // attacking creature you control") happen before the rest deal damage.
  const firstOnly = st => st.kw.has('first strike') && !st.kw.has('double strike');
  const early = attackers.filter(a => !a.pw && !(blocks.get(a) || []).length && (a.st.kw.has('first strike') || a.st.kw.has('double strike')) && hitOf(a.st) > 0 && !a.st.kw.has('infect'));
  if (early.length && attackers.length > early.length - early.filter(a => firstOnly(a.st)).length) {
    combatDamage(game, early.map(a => ({ inst: a.inst, st: a.st, card: defOf(a.inst.id), dmg: hitOf(a.st) })), defOf, hitCtx);
    attackers.forEach(a => { if (!(early.includes(a) && firstOnly(a.st)) && a.inst.zone === 'battlefield') a.st = stats(a.inst, defOf(a.inst.id)); });
    early.forEach(a => { a.early = true; });
  }
  const results = combatAll(attackers.map(a => ({ st: a.st, blockers: (blocks.get(a) || []).map(b => ({ key: b.inst.iid, st: b.st })) })));
  for (const [i, a] of attackers.entries()) {
    if (!a.st.kw.has('vigilance')) a.inst.tapped = true;
    a.inst.attackedTurn = game.turn; // one attack per creature per turn, even if it gets untapped
    const bl = blocks.get(a) || [];
    const r = results[i];
    const hit = r.player;
    // Heroic Sacrifice: damage to your other attackers goes to the chosen creature (and Opp's, on its side).
    if (r.a.dmg > 0 && redirected(game, game, r.a.dmg, bl.map(b => b.inst.name).join(', ') || 'Combat', defOf, a.inst)) r.a = { ...r.a, dmg: 0, dead: false };
    const ssp = sponge(s);
    if (ssp) bl.forEach((b, j) => { if (b.inst !== ssp && r.b[j].dmg > 0) { redirected(game, s, r.b[j].dmg, a.inst.name, defOf); r.b[j] = { ...r.b[j], dmg: 0, dead: false }; } });
    creatureDamaged(game, game, a.inst, r.a.dmg, defOf, null, COMBAT); // Flumph
    bl.forEach((b, j) => creatureDamaged(game, s, b.inst, r.b[j].dmg, defOf, null, COMBAT));
    bl.forEach((b, j) => { if (r.b[j].dmg > 0) hitCreature(game, game, a.inst, b.inst, defOf); if (r.b[j].dealt > 0) hitCreature(game, s, b.inst, a.inst, defOf); });
    combatDealt(game, game, a.inst, r.a.dealt, defOf, hitCtx); // Sword of Hours
    bl.forEach((b, j) => combatDealt(game, s, b.inst, r.b[j].dealt, defOf));
    const gain = lifelinkGain(a.st, bl.map(b => b.st), r);
    game.life += gain.attacker;
    game.oppLife += gain.blockers;
    const ll = gain.attacker ? ` (you gain ${gain.attacker} from lifelink)` : '';
    const blockedBy = () => `Opp blocks ${a.inst.name} with ${blockText(a.inst.name, bl.map(b => b.inst.name), r, theirs, own)}`;
    if (a.pw) {
      let what = bl.length ? blockedBy() : `${a.inst.name} attacks ${a.pw.name}`;
      const alreadyDead = a.pw.zone !== 'battlefield';
      if (hit && !alreadyDead) what += `${bl.length ? ',' : ':'} ${hit} damage to ${a.pw.name}${damagePlaneswalker(a.pw, a.pw.bot, hit) ? ', which dies' : ` (loyalty ${a.pw.counters.loyalty})`}`;
      lines.push(what + ll);
      bl.forEach((b, i) => { if (r.b[i].dead) oppDies(b.inst); });
      if (r.a.dead) yoursDies(a.inst);
      applyWither(game, a.inst, s, bl.map(b => b.inst), witherCounters(a.st, bl.map(b => b.st), r));
      if (!alreadyDead && (a.pw.counters || {}).loyalty <= 0) moveOpps(s, a.pw);
      continue;
    }
    const fogged = !!s.combatFog && s.combatFog.turn === game.turn && hit > 0; // Opp's Inkshield
    const shieldOpp = (s.playerPro === 'creature' || fogged || proFromOpps(s)) && hit > 0; // Opp's Serra's Emissary, Absolute Virtue
    const ph = playerHit(a.st, shieldOpp ? 0 : hit);
    if (shieldOpp) lines.push(`${a.inst.name}'s ${hit} damage to Opp is prevented (${fogged ? s.combatFog.name : proFromOpps(s) ? 'protection' : 'protection from creatures'})`);
    if (fogged && s.combatFog.token) runFor(game, s, { name: s.combatFog.name }, tokensFor(s.combatFog.token, hit), `${hit} damage prevented`, null, defOf);
    if (shieldOpp) damagePrevented(s, hit, defOf); // Opp's Selfless Squire
    if (ph.poison) { s.poison = (s.poison || 0) + ph.poison; poison += ph.poison; }
    // Undead Alchemist: "If a Zombie you control would deal combat damage to a player, instead that player mills that many cards."
    const alch = ph.life > 0 && permanents(game).some(w => oracleLines(w, defOf).some(l => { const v = B29.ALCHEMIST_MILL.exec(l); return !!v && isA(a.inst, singular(v[1])); }));
    if (alch) {
      G.mill(s, ph.life);
      lines.push(`${a.inst.name}'s ${ph.life} damage mills Opp instead`);
      if (!bl.length) continue;
    } else dmg += shieldTake(s, ph.life); // Opp's Angel of Salvation
    if (hit && !shieldOpp) noteDamage(game, hit);
    if (hit && !shieldOpp && !alch && !(a.early && firstOnly(a.st))) hits.push({ inst: a.inst, st: a.st, card: defOf(a.inst.id), dmg: hit });
    if (hit && a.inst.commander && !alch) {
      game.cmdDealt = game.cmdDealt || {};
      game.cmdDealt[a.inst.name] = (game.cmdDealt[a.inst.name] || 0) + hit;
    }
    const px = ph.poison ? ` (${ph.poison} poison)` : '';
    if (!bl.length) { lines.push(`${a.inst.name} hits Opp for ${hit}${px}${ll}`); continue; }
    lines.push(`${blockedBy()}${hit ? `, ${hit} tramples over${px}` : ''}${ll}`);
    bl.forEach((b, i) => { if (r.b[i].dead) oppDies(b.inst); });
    if (r.a.dead) yoursDies(a.inst);
    applyWither(game, a.inst, s, bl.map(b => b.inst), witherCounters(a.st, bl.map(b => b.st), r));
  }
  game.oppLife -= dmg;
  const first = answered && answered.length ? `Opp ${answered.join(', ')}. ` : '';
  const msg = `${first}You attacked: ${lines.join('; ') || 'nothing left to attack with'}.${dmg ? ` Opp took ${dmg} (now ${game.oppLife}).` : ''}${poison ? ` Opp got ${poison} poison (now ${s.poison}).` : ''}`;
  G.log(game, msg);
  combatDamage(game, hits.filter(h => h.inst.zone === 'battlefield' || h.inst.zone === 'graveyard'), defOf, hitCtx);
  bigHits(game, game, hits, defOf, hitCtx); // Dragonborn Champion
  monarchHit(game, s, 'opp', hits.map(h => h.inst), defOf); // Opp's Tamiyo
  if (hits.length) takeMonarch(game, 'you');
  endCombatPings(game, s, attackers.map(a => a.inst), defOf); // Opp's Desert
  endOfCombat(game, attackers.map(a => a.inst), defOf);
  combatOver(game);
  return msg;
}

const Bot = { KEYWORDS, gainEnergy, payEnergy, energyPaidThisTurn, barredFromYou, anyPlayerAbility, sacrificed, countOf, keywordCounter, tableRules, attackRules, blockRules, botRules, combatAll, blocksAllowed,
  declareAttack, endOfCombat, afterDeath, spellCast, spellResolve, spellTax, lifeChanged, proliferate, monarchOf, takeMonarch,
  extraCombat, playerHit, witherCounters, keywordNumbers, kwN, becameBlocked, tappedWatch, oppStation, broodOk, payBrood, manaSpent, giftGiven, artifactTokens,
  targetEffect, targetFilter, canTarget, applyTarget, damagePlayer, oppTarget, enterEffects,
  auraReach, equipAlt, equipText, setResponder, getResponder, isInstantSpeed, resumeTurn, resolveStack, counterStack, oppCounters, doveCounter, oppInstantAt, pickBlocks, castOptions, castOne, blockTriggers, combatTappers, oppCombatTaps, tapChoices, beginCombat, spellModes, runModes, refreshGrants, spellPump, regenerates, combatTrigger, endStepTriggers, returnable, oppDiscards, colorsOf, create, beginTurn, resolveOppAttack, endTurn, resolveYourAttack, stats, keywords, attachBonus, equipCost, runEffect, dealtDamage, landEntered, creatureEntered, enterTrigger, died, noAttack, silenced, syncAuras, combatDamage, combatDealt, destroyable, activatedAbilities, crewOf, spellEffect, fight, combat, canBlock, legalBlock, toPlayer, lifelinkGain, blockText,
  yourCreatures, botStats, sick, isPlaneswalker, loyaltyOf, damagePlaneswalker, phaseTriggers, attackWatch, blockWatch, hitOf, TOUGH_DMG, DEFENDER_ATTACKS, selfDiscount, wipeVictims, bestNumber,
  searchSpec, searchable, applySearch, applyScry, crackFetches, ARTIFACT_TOKENS, faceOracle,
  yourAttackBlocks, finishYourAttack, ninjutsu, ninjutsuOf, flashbackOf, graveAltCost, graveAltSac, abilityActivated, bestColor, applyDig, autoMoveCards,
  wouldDie, madnessCost, costChoices, fastCast, offspringCopy, squadCopies, graveAttackers, returnAttacking, turnedFaceUp, loyaltyLocked, cardMoved,
  sendHome, takeCard, applyRecover, recoverCost, opponentDamaged, spellTargeted, graveCast, autoTarget, playerEffect,
  cardMoveSpec, moveChoices, applyMoveCards, exileTopCard, exileGreatest, exileGraveyard, handPick, addLife, cardFits, oppSacrifices,
  opponentActed, applyTax, counterExtras, upkeepDraws, noMaxHand, flickerOut, flickerReturn, cloneLine, cloneChoices, becomeCopy, autoCopy,
  handAbilities, ownTarget, aftermathOf, sacChoices, keepByPower, combatOver, creatureDamaged, playerShielded, grantKws,
  choiceIds, applyChoice, autoChoice, siegeModes, choosesCardType, cardTypeModes, runAtEnd, endImpending, upkeepSuspend, endGoads,
  discardWatch, exiledOnEntry, mustAttack, morphCost, mutateHosts, mutate, rollDice, revealSpec, condition, colorsOfInst,
  hasConvoke, convokeTap, hasImprovise, improviseTap, revealUntil, damageEach, forcedBlocks, countersPut, attackedBy, fightOn, castTooEarly, loyaltyPaid, shuffled, condition, topCastable, topHaste, sagaChapters, loreUp, becameBlocked, encoreOf, encore, unearthOf, unearth, preparedSpell, castPrepared, flashbackLife, payEscalate, graveDiscards, mayhemOf, mayhemOk, escapeOf, escapeOk, devourOf, devourWhat, activationDiscount, landsFromTop, monarchExtra, manaTapped, returnLent, drawInstead, graveInstead, kotisOk, payKotis, tooWeakToAttack, graveAbilities, graveCost, useGraveAbility, landsFromGrave, cmcOfInst, nabCost, nab,
  // For coverage.js, which reads card text the same way the rest of this file does.
  crewedNow, milled, approximations, STYLES, chooseAttackers,
  cycled, loyaltyTwice,
  parts: { B29, NEAR, VAMP, oppCtx, ZABAZ, ALL_BASICS, SELF_DEALT, NORIN, NORIN_SWIFT, ORDINAL_DRAW, GRIST, ANY_TARGETED,HEX_FROM, STONE_IDOL, BLACK_ROSE, TARGET_TAX, GRAVE_KIND, GRAVE_ONCE, FIGHT_GROW, BOAST_DISCOUNT, CHAMPION_BLOCK, SPREAD_COPY, GIADA, LEGEND_TWICE, MARVEL_COPY, SELF_TARGETED, BLOCK_TAX, NO_ENCHANTED_ATTACK, EXPEND, TOKEN_SWAP, BELLO, OPP_SAC_POISON, settleBloom, SAC_WATCH, BRUSHRAZER, LANDS_FROM_TOP, AUGUR, BROOD, VINECRASHER, ENTER_EQUAL, STATION_ROW, CRIME, DEFENSE, CONVERGE_ENTER, settleSpace, tappedWatch, WINGS, MASKWOOD, RHET_TOMB, VIZIER, MENTOR, DISCARD_PAY, settleZombies, PLUS_THOPTER, MARVEL, NISSA, settleEnergy, BLOCKED_PUMP, PACKLEADER, SOULBOND, LONE_WOLF, SILVERFUR, PROWLER, CLONE_POWER, KELPIE_CAST, STEWARD, OWN_COLORS_MANA, KOTIS, LAND_TO_GRAVE, LEAVE_GRAVE, KELPIE, REAVER, DAUTHI, AINOK, DIED_COUNTERS, LIER, BIBLIOPHILE, GRAVE_CDA, SIDAR, URN, HOARD, THREE_BLOCKERS, NOTION, NO_UNTAP, NABBER, FORTH, HARSH, MONARCH_DRAW, VERGE, PREVENT_GROW, CHAMPIONS, NO_SAC, ABILITY_DISCOUNT, gainFill, TOKEN_WATCH, ARWEN, DEARLY, REALM, SCRY_GROW, ERESTOR, UNITY, MIRKWOOD, WARMONGER, BATTALION, NOT_ATTACKING_YOU, CHAPTER, ABOLETH, WINNOW_CAST, WINNOW_BLOCK, ABOLISHER, HAND_ONLY, DOVESCAPE, KW_LOST, GRAVE_TYPES_DISCOUNT, PRO_FROM_OPPS, ALL_ISLANDS, ALL_FORESTS, GROUNDED, OPPS_ENTER_TAPPED, DRAW_CAP, GRAVE_LOCK, NO_GRAVE_CAST, SEARCH_TOP, SEARCH_WATCH, COIN_MASTERY, KRANG, SHUFFLE_BACK, PLUS_MUTAGEN, GRAVE_ALT, SELF_LOSS_WATCH, CLONE_OWN, CLONE_X, UNBOUND_DOUBLE, UNBOUND_COPY, NO_KIND_ATTACK, NO_COUNTERED_ATTACK, CAP_UNTAP, BLOCKED_GROW, SHARES_TYPE, moreLifeAttack, ROLL_ROW, SIEGE, DICE_PLUS, ROLL_WATCH, ATTACK_TWICE, DESERT, CAST_ONLY, CLONE_EOT, condition, OTHER_KEYWORDS, GRAVE_CAST3,
    // Would grantsOnce's staticExtra read this line of inst? (tried on an empty table)
    staticKnown: (line, inst) => { const s = { zones: { battlefield: [], hand: [], graveyard: [], exile: [], library: [] }, cards: {}, life: 0 }; return !!staticExtra(s, null, inst, line, () => null, [s]); }, isKeyword, protectionKw, effectParts, canRunAll, TOKEN_TEXT, DIES_WATCH, CAST_WATCH, COMBAT_TAP, PHASE_TRIGGER, CANT,
    OLD_MENACE, UNBLOCKABLE, ATTACK_TAX, SPELL_TAX, NO_GAIN, ARBORIA, ATTACK_CAP, BLOCK_CAP, ATTACK_BLOCK_CAP, isSelf,
    counterSpell, plainSpell, facts, destroyTheirs, COUNT, ENTER_WATCH, ATTACK_WATCH, BLOCK_WATCH, TOUGH_RULE, DEFENDER_RULE, SELF_DISCOUNT, WIPE, CHOOSE_WIPE, plainLine,
    LEAVES_WATCH, ACTIVATE_WATCH, CLONE, TAX_WATCH, COUNTER_EXTRAS, counterExtraParts, EXTRA_BLOCK, RETURN_STUNNED, KONRAD, RECOVER, GRAVE_CAST, GRAVE_ATTACK, CRYSTAL, DEALT_WATCH, TARGET_WATCH, GAIN_WATCH, LOSS_WATCH, landfallText, settleIfYouDo, enteredElsewhere, fillWhereX } };
