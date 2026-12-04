/*
 * The computer opponent (Opp), part 3 of 11: 03-effects-1.js
 *
 * Voting (the Lord of the Rings precons), then the first quarter of EFFECTS: the effect rules
 * runEffect reads a sentence with ("draw a card", "create a 1/1 …"). EFFECTS is split over 03–06
 * only for size; the order matters (the first rule that matches is used).
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';

// ---------- voting (the Lord of the Rings precons) ----------
// Two players vote: the one whose card it is (you're asked with ctx.chooseModes, as "Vote time — Plea for Power"; Opp votes for the
// first choice, or by what its graveyard holds) and the other, whose vote is made for them against the card's controller: for the
// choice that wins ties (will of the council), the first choice (council's dilemma), aid (Elrond) or for themselves (Círdan).
// v: { kind, options, x, y } (x and y: what each choice does).
function councilVote(g, v, ctx) {
  const src = nameOfSrc(ctx);
  if (ctx.chooseModes) {
    g.pendingVotes = { ...g.pendingVotes, [src]: v };
    ctx.chooseModes(v.options.map(o => `Vote ${o} — ${src}`), 1, ctx.self);
    return 'pause';
  }
  const grave = g.zones.graveyard.some(iid => !G.isLand(g.cards[iid]));
  const mine = v.kind === 'dilemma' && grave && /\bgraveyard\b/i.test(v.y) ? v.options[1] : v.options[0];
  return countVotes(g, v, mine, ctx);
}
function countVotes(g, v, mine, ctx) {
  const src = nameOfSrc(ctx);
  const other = otherOf(g, ctx);
  const theirs = { will: v.options[1], dilemma: v.options[0], elrond: 'aid', cirdan: 'for your opponent' }[v.kind];
  const votes = [mine, theirs];
  const n = o => votes.filter(x => x === o).length;
  G.log(g, `${src}: the votes are ${mine} and ${theirs}.`);
  const left = [];
  if (v.kind === 'will') left.push(...runEffect(g, n(v.options[0]) > n(v.options[1]) ? v.x : v.y, ctx));
  else if (v.kind === 'dilemma') v.options.forEach((o, i) => { if (n(o)) left.push(...runEffect(g, i ? v.y : v.x, ctx, n(o))); });
  else if (v.kind === 'elrond') {
    // "For each fellowship vote, the voter chooses a creature they control. You gain control of each creature chosen this way": only
    // your own vote can be fellowship, so it's a creature you already control.
    if (n('aid')) left.push(...runEffect(g, 'put a +1/+1 counter on each creature you control', ctx, n('aid')));
  } else if (v.kind === 'cirdan') {
    // "Each player draws a card for each vote they received. Each player who received no votes may put a permanent card from their
    // hand onto the battlefield." (Their vote is for themselves.)
    const toMe = mine === 'for yourself' ? 1 : 0;
    const toThem = 2 - toMe;
    const game = gameOf(g, ctx) || g;
    if (toMe) G.drawCards(g, toMe, isOpps(game, g));
    if (other) G.drawCards(other, toThem, isOpps(game, other));
    G.log(g, `${src}: ${toMe} card${toMe === 1 ? '' : 's'} for its controller, ${toThem} for the other player.`);
    if (!toMe) {
      const spec = { from: 'hand', what: 'permanent', min: 0, max: 1, action: 'toBattlefield', title: 'You may put a permanent card from your hand onto the battlefield' };
      votingDone(g, mine, theirs, ctx);
      if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
      autoChoice(g, spec, ctx);
      return;
    }
  }
  votingDone(g, mine, theirs, ctx);
  if (left.length) G.log(g, `${src}: do by hand: ${left.join('; ')}.`);
}
// Erestor of the Council, Model of Unity: "Whenever players finish voting, …" on either table (g: the voting card's controller's).
const ERESTOR = /^whenever players finish voting, each opponent who voted for a choice you voted for creates a treasure token\. you scry x, where x is the number of opponents who voted for a choice you didn't vote for\. draw a card\.?$/i;
const UNITY = /^whenever players finish voting, you and each opponent who voted for a choice you voted for may scry (\w+)\.?$/i;
function votingDone(g, mine, theirs, ctx) {
  const game = gameOf(g, ctx);
  const other = otherOf(g, ctx);
  if (!game || !other) return;
  const defOf = defOfCtx(ctx);
  const same = mine === theirs;
  for (const t of [g, other]) {
    const opp = t === g ? other : g;
    for (const w of permanents(t)) {
      for (const line of oracleLines(w, defOf)) {
        const u = UNITY.exec(line);
        if (ERESTOR.test(line)) {
          if (same) runFor(game, opp, w, 'create a Treasure token', 'voted the same, so it makes a Treasure', null, defOf);
          runFor(game, t, w, same ? 'draw a card' : 'scry 1. draw a card', 'players finished voting', null, defOf);
        } else if (u) {
          runFor(game, t, w, `scry ${u[1]}`, 'players finished voting', null, defOf);
          if (same) runFor(game, opp, w, `scry ${u[1]}`, 'voted the same, so it scries too', null, defOf);
        }
      }
    }
  }
}

const EFFECTS_1 = [
  // "If you control six or more lands, create …", "if you're the monarch, …" (see condition).
  // Land Tax: "if an opponent controls more lands than you, you may search …" (taken, when there's no "you may" form of it; a "you may pay"
  // stays a choice)
  [/^(?:then )?if (.+?), (.+)$/i, (g, m, ctx) => {
    if (!condition(g, m[1], ctx)) { G.log(g, `${nameOfSrc(ctx)}: not this time (${m[1]}).`); return; }
    // Defy Death: "If it's an Angel, put two +1/+1 counters on it." — "it" is the card it returned.
    const it = /^it's an? \w+/i.test(m[1]) && g.lastMoved && g.cards[g.lastMoved.iid] && g.cards[g.lastMoved.iid].zone === 'battlefield' ? g.cards[g.lastMoved.iid] : null;
    const left = runEffect(g, ifRest(m[2], ctx), it ? Object.assign({}, ctx, { self: it }) : ctx);
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }, (m, ctx) => condition(null, m[1], ctx) !== null && canRunAll(ifRest(m[2], ctx), ctx)],
  // Reveal (or exile) until: see revealSpec.
  [/^.+$/, (g, m, ctx) => revealUntil(g, revealSpec(m[0]), ctx) !== false, m => !!revealSpec(m[0])],
  // ---- The 6–15-cards-left precons (settleNear) ----
  // Mind's Desire: "Until end of turn, you may play that card without paying its mana cost."
  [/^until end of turn, you may play that card without paying its mana cost$/i, (g, m, ctx) => {
    const c = g.cards[g.lastExiledTop];
    if (!c || c.zone !== 'exile') return;
    c.playable = { turn: g.turn, free: true };
    G.log(g, `${nameOfSrc(ctx)}: you may play ${c.name} from exile this turn without paying its mana cost.`);
  }],
  // Apex of Power: "Until end of turn, you may cast spells from among them." (the nonland cards it exiled)
  [/^until end of turn, you may cast spells from among them$/i, (g, m, ctx) => {
    const list = (g.lastExiledIds || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'exile' && !G.isLand(c));
    list.forEach(c => { c.playable = { turn: g.turn }; });
    G.log(g, `${nameOfSrc(ctx)}: you may cast ${list.length ? andList(list.map(c => c.name)) : 'nothing'} from exile this turn.`);
  }],
  // Apex of Power: "If this spell was cast from your hand, add ten mana of any one color." (the color your hand needs most)
  [/^if this spell was cast from your hand, add (\w+) mana of any one colou?r$/i, (g, m, ctx) => {
    if (ctx.self && ctx.self.castFrom && ctx.self.castFrom !== 'hand') return G.log(g, `${nameOfSrc(ctx)}: not cast from the hand, so no mana.`);
    const k = neededColor(g);
    g.mana[k] = (g.mana[k] || 0) + toNumber(m[1]);
    G.log(g, `${nameOfSrc(ctx)}: added ${toNumber(m[1])} {${k}}.`);
  }],
  // Black Market: "add {B} for each charge counter on this enchantment"
  [/^add \{([WUBRGC])\} for each ([\w+/-]+) counter on (?:this \w+|it)$/i, (g, m, ctx) => {
    const n = ((ctx.self && ctx.self.counters) || {})[m[2].toLowerCase()] || 0;
    const k = m[1].toUpperCase();
    g.mana[k] = (g.mana[k] || 0) + n;
    G.log(g, `${nameOfSrc(ctx)}: added ${n} {${k}}.`);
  }, (m, ctx) => !!ctx.self],
  // Nykthos: "Add an amount of mana of that color equal to your devotion to that color." (the color you're most devoted to)
  [/^add an amount of mana of that colou?r equal to your devotion to that colou?r$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const k = WUBRG.map(x => ({ x, n: devotionTo(g, x, defOf) })).sort((a, b) => b.n - a.n || (b.x === neededColor(g)) - (a.x === neededColor(g)))[0];
    g.mana[k.x] = (g.mana[k.x] || 0) + k.n;
    G.log(g, `${nameOfSrc(ctx)}: devotion to {${k.x}} is ${k.n}; added ${k.n} {${k.x}}.`);
  }],
  // Geode Rager: "goad each creature target player controls" (the opponent's)
  [/^goad each creature target player controls$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    creatures(o).forEach(c => goad(g, c));
  }, (m, ctx) => !!ctx.other],
  // Cosmos Elixir (settleNear)
  [/^draw a card if above your starting life, or else gain (\w+) life$/i, (g, m, ctx) => {
    if (lifeOfTable(g, ctx) > startLifeOf(g)) return void runEffect(g, 'draw a card', ctx);
    runEffect(g, `you gain ${m[1]} life`, ctx);
  }],
  // Eldrazi Monument (settleNear): a creature (you pick; Opp its least useful), or with none the artifact itself
  [/^sacrifice a creature, or else (this \w+)$/i, (g, m, ctx) => {
    if (creatures(g).some(c => !cantSac(c, defOfCtx(ctx)))) return runEffect(g, 'sacrifice a creature', ctx).length ? false : undefined;
    if (!ctx.self || ctx.self.zone !== 'battlefield') return;
    G.move(g, ctx.self.iid, 'graveyard');
    sacrificed(gameOf(g, ctx) || g, g, ctx.self, defOfCtx(ctx), ctx);
    G.log(g, `${ctx.self.name}: no creature to sacrifice, so it was sacrificed.`);
  }, (m, ctx) => !!ctx.self],
  // Rise from the Grave: "That creature is a black Zombie in addition to its other colors and types." (the creature it put onto the battlefield: g.lastMoved)
  [/^that creature is a (\w+) (\w+) in addition to its other colors and types$/i, (g, m, ctx) => {
    const c = g.lastMoved && g.cards[g.lastMoved.iid];
    if (!c || c.zone !== 'battlefield') return;
    const k = PRO_COLORS[m[1].toLowerCase()];
    if (!isA(c, m[2])) c.extraTypes = [...(c.extraTypes || []), m[2].toLowerCase()];
    if (k) c.tokenColors = [...new Set([...colorsOfInst(c, defOfCtx(ctx)).filter(x => x !== 'C'), k])];
    G.log(g, `${c.name} is a ${m[1].toLowerCase()} ${m[2]} too.`);
  }],
  // Golgari Charm: "Regenerate each creature you control."
  [/^regenerate each creature you control$/i, (g, m, ctx) => {
    creatures(g).forEach(c => { c.regen = (c.regen || 0) + 1; });
    G.log(g, `${nameOfSrc(ctx)}: each creature you control will regenerate.`);
  }],
  // Condemn: "Its controller gains life equal to its toughness." (the creature it targeted: g.lastTarget)
  [/^its controller gains life equal to its toughness$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (!c) return;
    const n = Math.max(0, stats(c, factsOf(c, defOfCtx(ctx))).tou);
    const game = gameOf(g, ctx);
    if (game) addLife(game, isOpps(game, t.s) ? 'opp' : 'you', n);
    else if (t.s === g) g.life += n;
    G.log(g, `${nameOfSrc(ctx)}: ${c.name}'s controller gained ${n} life.`);
  }],
  // Release to Memory (settleNear)
  [/^exile the opponent's graveyard, an? (\d+\/\d+ [a-z ]+? creature) token for each creature card$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const ids = o.zones.graveyard.slice();
    const n = ids.filter(iid => G.isCreature(o.cards[iid])).length;
    ids.forEach(iid => G.move(o, iid, 'exile'));
    G.log(g, `${nameOfSrc(ctx)}: exiled the opponent's graveyard (${n} creature card${n === 1 ? '' : 's'}).`);
    if (n) runEffect(g, `create ${n} ${m[1]} tokens`, ctx);
  }, (m, ctx) => !!ctx.other],
  // Mulch (settleNear)
  [/^reveal the top (\w+) cards of your library, the (\w+) cards into your hand and the rest into your graveyard$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const keep = ids.filter(iid => cardFits(g.cards[iid], m[2]));
    ids.forEach(iid => G.move(g, iid, keep.includes(iid) ? 'hand' : 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: revealed ${ids.map(iid => g.cards[iid].name).join(', ') || 'nothing'}; ${keep.length} into the hand.`);
  }],
  // Raiders' Karve (settleNear)
  [/^the top card of your library onto the battlefield tapped if it's a land$/i, (g, m, ctx) => {
    const top = g.cards[g.zones.library[0]];
    if (!top || !G.isLand(top)) return G.log(g, `${nameOfSrc(ctx)}: the top card isn't a land.`);
    G.move(g, top.iid, 'battlefield', { put: true });
    top.tapped = true;
    G.log(g, `${nameOfSrc(ctx)}: put ${top.name} onto the battlefield tapped.`);
  }],
  // Muse Vortex (settleNear): the instants and sorceries it exiled and didn't cast into your hand, the rest on the bottom
  [/^the exiled (instant and sorcery) cards left into your hand, the rest on the bottom$/i, (g, m, ctx) => {
    const left = (g.lastExiledIds || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'exile');
    const spells = left.filter(c => /\b(instant|sorcery)\b/i.test(front(c.typeLine)));
    spells.forEach(c => G.move(g, c.iid, 'hand'));
    left.filter(c => !spells.includes(c)).sort(() => G.random() - 0.5).forEach(c => { G.move(g, c.iid, 'library'); const k = g.zones.library.indexOf(c.iid); if (k >= 0) { g.zones.library.splice(k, 1); g.zones.library.push(c.iid); } });
    G.log(g, `${nameOfSrc(ctx)}: ${spells.length} into the hand, ${left.length - spells.length} on the bottom.`);
  }],
  // Obuun, Embodiment of Insight (settleNear): your best land, an animated creature until end of turn (X filled in)
  [/^your best land becomes an? (\d+)\/(\d+) (\w+) creature with ([a-z ,]+?) until end of turn$/i, (g, m, ctx) => {
    const land = permanents(g).filter(c => G.isLand(c) && !G.isCreature(c)).sort((a, b) => (a.tapped - b.tapped) || (G.producesOf(a).length - G.producesOf(b).length))[0];
    if (!land) return G.log(g, `${nameOfSrc(ctx)}: no land to animate.`);
    land.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase()], kw: kwWords(m[4]), turn: g.turn };
    G.log(g, `${land.name} is a ${m[1]}/${m[2]} ${m[3]} with ${m[4]} until end of turn.`);
  }],
  // Waker of the Wilds (settleNear): the land it animated before (more counters), else your best other land; a 0/0 creature for good
  [/^put (\d+) \+1\/\+1 counters on your best land, a 0\/0 (\w+) creature with (\w+) for good$/i, (g, m, ctx) => {
    const lands = permanents(g).filter(c => G.isLand(c));
    const land = lands.find(c => c.becomes && c.becomes.forever && c.becomes.wakerOf) || lands.filter(c => !G.isCreature(c)).sort((a, b) => (G.producesOf(a).length - G.producesOf(b).length) || (a.tapped - b.tapped))[0];
    if (!land) return G.log(g, `${nameOfSrc(ctx)}: no land.`);
    G.counter(g, land.iid, '+1/+1', Number(m[1]), { effect: true });
    if (!(land.becomes && land.becomes.forever)) land.becomes = { pt: '0/0', types: [m[2].toLowerCase()], kw: [m[3].toLowerCase()], forever: true, wakerOf: true };
    G.log(g, `${nameOfSrc(ctx)}: ${land.name} got ${m[1]} +1/+1 counters and is a ${m[2]} creature with ${m[3]}.`);
  }],
  // Katsumasa (settleNear): your Vehicle with the most power, else your costliest noncreature artifact
  [/^your best noncreature artifact becomes an artifact creature with (\w+) until end of turn, (\d+)\/(\d+) unless a vehicle$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = permanents(g).filter(c => isA(c, 'artifact') && !G.isCreature(c));
    const c = list.filter(G.isVehicle).sort((a, b) => num(factsOf(b, defOf).power) - num(factsOf(a, defOf).power))[0] || list.sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no noncreature artifact.`);
    c.becomes = { pt: G.isVehicle(c) ? null : `${m[2]}/${m[3]}`, types: ['artifact'], kw: [m[1].toLowerCase()], turn: g.turn };
    if (G.isVehicle(c)) { const st = stats(Object.assign({}, c, { becomes: null, crewed: true }), factsOf(c, defOf)); c.becomes.keepPT = `${st.pow}/${st.tou}`; }
    G.log(g, `${c.name} is an artifact creature with ${m[1]} until end of turn.`);
  }],
  // Mobilizer Mech (settleNear), Armed and Armored: Vehicles crewed for the turn
  [/^your best other uncrewed vehicle becomes an artifact creature until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const v = permanents(g).filter(c => c !== ctx.self && G.isVehicle(c) && !G.isCreature(c)).sort((a, b) => num(factsOf(b, defOf).power) - num(factsOf(a, defOf).power))[0];
    if (!v) return G.log(g, `${nameOfSrc(ctx)}: no other Vehicle.`);
    v.crewed = true;
    G.log(g, `${nameOfSrc(ctx)}: ${v.name} is an artifact creature until end of turn.`);
  }],
  [/^your vehicles become artifact creatures until end of turn$/i, (g, m, ctx) => {
    const list = permanents(g).filter(c => G.isVehicle(c) && !c.crewed);
    list.forEach(c => { c.crewed = true; });
    G.log(g, `${nameOfSrc(ctx)}: ${list.length ? andList(list.map(c => c.name)) : 'no Vehicles'} artifact creatures until end of turn.`);
  }],
  // Armed and Armored (settleNear): every Equipment of yours onto your best creature of that type
  [/^attach your equipment to your best (\w+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const host = creatures(g, c => isA(c, m[1])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!host) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} to equip.`);
    const eq = permanents(g).filter(c => isA(c, 'equipment') && c.attachedTo !== host.iid);
    eq.forEach(e => { if (e.attachedTo) G.detach(g, e.iid, true); G.attach(g, e.iid, host.iid, attachBonus(oracleText(e, defOf))); });
    G.log(g, `${nameOfSrc(ctx)}: attached ${eq.length ? andList(eq.map(e => e.name)) : 'no Equipment'} to ${host.name}.`);
  }],
  // Dance of the Manse (settleNear; X filled in): your costliest fitting ones
  [/^return up to (\d+) artifact and non-aura enchantment cards with mana value \1 or less from your graveyard to the battlefield, (\d+)\/(\d+) creatures if \1 is (\d+) or more$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = Number(m[1]);
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => (isA(c, 'artifact') || (isA(c, 'enchantment') && !G.isAura(c))) && cmcOfInst(c, defOf) <= x)
      .sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, x);
    list.forEach(c => {
      G.move(g, c.iid, 'battlefield', { put: true });
      if (x >= Number(m[4]) && c.zone === 'battlefield') c.becomes = { pt: `${m[2]}/${m[3]}`, types: [], kw: [], forever: true };
    });
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length ? andList(list.map(c => c.name)) : 'nothing'}${x >= Number(m[4]) && list.length ? `, each a ${m[2]}/${m[3]} creature too` : ''}.`);
  }],
  // Angel of Serenity (settleNear): the opponent's best creatures, then its best creature cards in graveyards, exiled with this
  [/^exile up to (\w+) of the opponent's best creatures and creature cards from graveyards, kept with this$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const me = ctx.self;
    if (!o || !me) return false;
    const n = toNumber(m[1]) || 0;
    const onField = creatures(o, c => !stats(c, factsOf(c, defOf)).kw.has('hexproof') && !stats(c, factsOf(c, defOf)).kw.has('shroud')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf));
    const inGrave = o.zones.graveyard.map(iid => o.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf));
    const picks = [...onField, ...inGrave].slice(0, n);
    picks.forEach(c => { G.move(o, c.iid, 'exile'); c.exiledWith = me.iid; c.exiledBySide = roleOf(g); });
    G.log(g, `${me.name}: exiled ${picks.length ? andList(picks.map(c => c.name)) : 'nothing'}.`);
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  // Admonition Angel (settleNear)
  [/^exile the opponent's best nonland permanent, kept with this$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const me = ctx.self;
    if (!o || !me) return false;
    const c = permanents(o).filter(x => !G.isLand(x) && !stats(x, factsOf(x, defOf)).kw.has('hexproof') && !stats(x, factsOf(x, defOf)).kw.has('shroud')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${me.name}: nothing to exile.`);
    G.move(o, c.iid, 'exile');
    c.exiledWith = me.iid;
    c.exiledBySide = roleOf(g);
    G.log(g, `${me.name}: exiled ${c.name}.`);
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  // Trove Warden (settleNear)
  [/^exile your best permanent card with mana value (\d+) or less from your graveyard, kept with this$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => PERM_TYPES.some(k => isA(x, k)) && cmcOfInst(x, defOf) <= Number(m[1])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no permanent card to exile.`);
    G.move(g, c.iid, 'exile');
    c.exiledWith = ctx.self.iid;
    c.exiledBySide = roleOf(g);
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name} from the graveyard.`);
  }, (m, ctx) => !!ctx.self],
  // Angel of Serenity, Admonition Angel, Trove Warden (settleNear): the cards exiled with this, from any exile, back to their owners
  [/^return each card exiled with this (to its owner's hand|to the battlefield under its owner's control)$/i, (g, m, ctx) => {
    const me = ctx.self;
    const got = [];
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      for (const c of t.zones.exile.map(iid => t.cards[iid]).filter(c => c && c.exiledWith === me.iid && c.exiledBySide === roleOf(g))) {
        delete c.exiledWith;
        delete c.exiledBySide;
        G.move(t, c.iid, /hand/i.test(m[1]) ? 'hand' : 'battlefield', { put: true });
        got.push(c.name);
      }
    }
    G.log(g, `${me.name}: returned ${got.length ? andList(got) : 'nothing'}.`);
  }, (m, ctx) => !!ctx.self],
  // Diabolic Servitude: "When this enchantment enters, return target creature card from your graveyard to the battlefield." (your best; bound to it for its other lines)
  [/^return target creature card from your graveyard to the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature card in the graveyard.`);
    G.move(g, c.iid, 'battlefield', { put: true });
    ctx.self.bound = c.iid;
    G.log(g, `${nameOfSrc(ctx)}: returned ${c.name}.`);
  }, (m, ctx) => !!ctx.self && oracleLines(ctx.self, defOfCtx(ctx)).some(l => NEAR.SERVITUDE_DIES.test(l))],
  [/^exile the creature bound to this$/i, (g, m, ctx) => {
    const c = ctx.self && g.cards[ctx.self.bound];
    if (!c || c.zone !== 'battlefield') return;
    G.move(g, c.iid, 'exile');
    G.log(g, `${ctx.self.name}: exiled ${c.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Goblin Welder (settleNear): only when the artifact card is worth more than the artifact it replaces
  [/^swap your least useful artifact for the best artifact card in your graveyard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const out = permanents(g).filter(c => isA(c, 'artifact') && !cantSac(c, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    const back = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => isA(c, 'artifact')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!out || !back || cmcOfInst(back, defOf) <= worthOf(out, defOf)) return G.log(g, `${nameOfSrc(ctx)}: no better artifact to swap in.`);
    G.move(g, out.iid, 'graveyard');
    sacrificed(gameOf(g, ctx) || g, g, out, defOf, ctx);
    G.move(g, back.iid, 'battlefield', { put: true });
    G.log(g, `${nameOfSrc(ctx)}: swapped ${out.name} for ${back.name}.`);
  }],
  // Scrap Mastery (settleNear)
  [/^each player swaps the artifacts they control for the artifact cards in their graveyard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const cards = t.zones.graveyard.filter(iid => isA(t.cards[iid], 'artifact'));
      cards.forEach(iid => G.move(t, iid, 'exile'));
      permanents(t).filter(c => isA(c, 'artifact') && !cantSac(c, defOf)).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); sacrificed(gameOf(g, ctx) || g, t, c, defOf, t === g ? ctx : null); });
      cards.filter(iid => t.cards[iid] && t.cards[iid].zone === 'exile').forEach(iid => G.move(t, iid, 'battlefield', { put: true }));
      G.log(t, `${nameOfSrc(ctx)}: ${cards.length} artifact card${cards.length === 1 ? '' : 's'} came back.`);
    }
  }],
  // Incite Rebellion (settleNear)
  [/^each player is dealt damage equal to the number of creatures they control, as is each creature they control$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const mine = creatures(g).length;
    const theirs = o ? creatures(o).length : 0;
    if (o) damageEach(g, ctx, theirs, () => true, { only: o, what: "creature the opponent controls" });
    damageEach(g, ctx, mine, () => true, { only: g, what: 'creature you control' });
    if (ctx.hitOpps && theirs) ctx.hitOpps(theirs, true);
    const game = gameOf(g, ctx);
    if (mine) { if (game) addLife(game, isOpps(game, g) ? 'opp' : 'you', -mine); else g.life -= mine; }
    G.log(g, `${nameOfSrc(ctx)}: ${mine} damage to you, ${theirs} to the opponent.`);
  }, (m, ctx) => !!ctx.hitOpps],
  // Open the Vaults
  [/^return all artifact and enchantment cards from all graveyards to the battlefield under their owners' control$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const ids = t.zones.graveyard.filter(iid => isA(t.cards[iid], 'artifact') || isA(t.cards[iid], 'enchantment'));
      ids.forEach(iid => { const c = t.cards[iid]; if (G.isAura(c)) placeAura(gameOf(g, ctx) || g, t, c, defOfCtx(ctx)); else G.move(t, iid, 'battlefield', { put: true }); });
      G.log(t, `${nameOfSrc(ctx)}: ${ids.length} artifact and enchantment card${ids.length === 1 ? '' : 's'} returned.`);
    }
  }],
  // Volcanic Offering (settleNear): the opponent's best, and then the one it picks (its least useful)
  [/^destroy the opponent's best nonbasic land and the one it picks$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const lands = permanents(o).filter(c => G.isLand(c) && !/\bbasic\b/i.test(front(c.typeLine))).sort((a, b) => G.producesOf(b).length - G.producesOf(a).length);
    const gone = [lands[0], lands[lands.length - 1]].filter((c, k, a) => c && a.indexOf(c) === k);
    gone.forEach(c => G.move(o, c.iid, 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${gone.length ? andList(gone.map(c => c.name)) : 'no nonbasic lands'}.`);
  }, (m, ctx) => !!ctx.other],
  [/^.+? deals (\d+) damage to the opponent's best creature and the one it picks$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return false;
    const list = creatures(o, c => !stats(c, factsOf(c, defOf)).kw.has('hexproof') && !stats(c, factsOf(c, defOf)).kw.has('shroud')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf));
    const hit = [list[0], list[list.length - 1]].filter((c, k, a) => c && a.indexOf(c) === k);
    hit.forEach(c => applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n: Number(m[1]), what: 'creature' }, nameOfSrc(ctx), defOf, g));
  }, (m, ctx) => !!ctx.other],
  // Daxos the Returned (settleNear)
  [/^create a daxos spirit$/i, (g, m, ctx) => {
    const tok = G.createToken(g, { id: 'Spirit', name: 'Spirit', typeLine: 'Token Enchantment Creature — Spirit', custom: true, pt: '0/0', text: "This creature's power and toughness are each equal to the number of experience counters you have." }, { quiet: true });
    tok.tokenColors = ['W', 'B'];
    if (isOpps(gameOf(g, ctx) || g, g)) tokenFacts(g, ctx, tok, '0/0', ['W', 'B']);
    G.log(g, `${nameOfSrc(ctx)}: created a Spirit (${g.experience || 0}/${g.experience || 0}).`);
  }],
  // Sly Instigator (settleNear)
  [/^goad the opponent's weakest creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature to goad.`);
    goad(g, c);
  }, (m, ctx) => !!ctx.other],
  // Goldwardens' Gambit (settleNear)
  [/^create (\w+) (\d+\/\d+ [a-z ]+? creature) tokens with haste until end of turn, each wearing one of your equipment$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const before = g.zones.battlefield.length;
    runEffect(g, `create ${m[1]} ${m[2]} tokens`, ctx);
    const toks = g.zones.battlefield.slice(before).map(iid => g.cards[iid]).filter(c => G.isCreature(c));
    toks.forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; });
    const eq = permanents(g).filter(c => isA(c, 'equipment')).sort((a, b) => !!a.attachedTo - !!b.attachedTo);
    toks.forEach((c, k) => { const e = eq[k]; if (!e) return; if (e.attachedTo) G.detach(g, e.iid, true); G.attach(g, e.iid, c.iid, attachBonus(oracleText(e, defOf))); });
    G.log(g, `${nameOfSrc(ctx)}: ${Math.min(eq.length, toks.length)} Equipment attached to the tokens.`);
  }],
  // Dawnbreak Reclaimer (settleNear): you pick the opponent's weakest creature card, it picks your weakest; both come back only if yours is the better one
  [/^trade creature cards from the graveyards back if it helps you$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const worst = t => (t && t.zones ? t.zones.graveyard.map(iid => t.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0] : null);
    const theirs = worst(o);
    const mine = worst(g);
    if (!mine || (theirs && cmcOfInst(theirs, defOf) >= cmcOfInst(mine, defOf))) return G.log(g, `${nameOfSrc(ctx)}: not worth returning.`);
    G.move(g, mine.iid, 'battlefield', { put: true });
    if (theirs) G.move(o, theirs.iid, 'battlefield', { put: true });
    G.log(g, `${nameOfSrc(ctx)}: returned ${mine.name}${theirs ? ` (and the opponent's ${theirs.name})` : ''}.`);
  }],
  // Angel of Destiny (settleNear)
  [/^you and the opponent each gain (\d+) life$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    const game = gameOf(g, ctx);
    if (game) { addLife(game, 'you', n); addLife(game, 'opp', n); } else g.life += n;
    G.log(g, `${nameOfSrc(ctx)}: each player gained ${n} life.`);
  }],
  // Angel of Destiny: "each player this creature attacked this turn loses the game"
  [/^each player this creature attacked this turn loses the game$/i, (g, m, ctx) => {
    if (!ctx.self || ctx.self.attackTurn !== g.turn) return G.log(g, `${nameOfSrc(ctx)}: it didn't attack this turn.`);
    runEffect(g, 'you win the game', ctx);
  }, (m, ctx) => !!ctx.self],
  // Jace, Architect of Thought's −2 (settleNear): Opp puts the best card alone; you take the pile worth more
  [/^piles of the top (\w+) cards of your library, the better one into your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    if (!ids.length) return;
    const worth = iid => cmcOfInst(g.cards[iid], defOf) + (G.isLand(g.cards[iid]) ? 1 : 0);
    const sorted = [...ids].sort((a, b) => worth(b) - worth(a));
    const alone = [sorted[0]];
    const rest = sorted.slice(1);
    const take = rest.reduce((k, iid) => k + worth(iid), 0) > worth(sorted[0]) ? rest : alone;
    ids.forEach(iid => { if (take.includes(iid)) G.move(g, iid, 'hand'); else G.move(g, iid, 'library', { bottom: true }); });
    G.log(g, `${nameOfSrc(ctx)}: took ${take.length} card${take.length === 1 ? '' : 's'}; the other pile went to the bottom.`);
  }],
  // Jace, Architect of Thought's −8 (settleNear): the costliest nonland card of each library, cast for free (the opponent's comes over to you)
  [/^cast the best nonland card of each player's library for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const pick = t.zones.library.map(iid => t.cards[iid]).filter(c => !G.isLand(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
      G.shuffle(t);
      if (!pick) continue;
      G.move(t, pick.iid, 'exile');
      const mine = t === g ? pick : takeCard(t, pick.iid, g, 'exile', { quiet: true, defOf });
      if (mine) castFree(g, mine, ctx, defOf);
    }
  }],
  // Deluxe Dragster, Diluvian Primordial (settleNear): you pick (Opp its costliest); exiled once it resolves
  [/^cast an instant or sorcery card from the opponent's graveyard for free, exiled after$/i, (g, m, ctx) => {
    const spec = { from: 'graveyard', side: 'theirs', what: 'instant or sorcery', min: 0, max: 1, action: 'cast', exileAfter: true, title: "Cast an instant or sorcery card from the opponent's graveyard for free (exiled after)" };
    if (!choiceIds(g, spec, ctx).length) return G.log(g, `${nameOfSrc(ctx)}: no instant or sorcery card in the opponent's graveyard.`);
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }, (m, ctx) => !!ctx.other],
  // Wildfire Devils (settleNear): a random player; yours: your best card to cast a copy of; the opponent's: its cheapest, cast by you and exiled after
  [/^a random player's instant or sorcery card from their graveyard, copied for you to cast free$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const t = o && G.random() < 0.5 ? o : g;
    if (t === g) return runEffect(g, 'exile an instant or sorcery card from your graveyard to cast a copy of it for free', ctx).length ? false : undefined;
    const c = t.zones.graveyard.map(iid => t.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || ''))).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: the opponent has no instant or sorcery card in its graveyard.`);
    G.move(t, c.iid, 'exile');
    const mine = takeCard(t, c.iid, g, 'exile', { quiet: true, defOf });
    mine.castAftermath = true;
    G.log(g, `${nameOfSrc(ctx)}: the opponent exiled ${c.name}; you cast a copy.`);
    castFree(g, mine, ctx, defOf);
  }],
  // Gisela, the Broken Blade (settleNear): she and Bruna you own and control are exiled, and Brisela comes in (a melded card: its halves come back when it dies)
  [/^meld this and (.+?) into (.+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    const mate = permanents(g).find(c => c.name === m[1] && !c.owner);
    if (!me || me.zone !== 'battlefield' || me.owner || !mate) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} to meld with.`);
    G.move(g, me.iid, 'exile');
    G.move(g, mate.iid, 'exile');
    const tok = G.createToken(g, { id: m[2], name: m[2], typeLine: 'Legendary Creature — Eldrazi Angel', custom: true, pt: '9/10', text: "Flying, first strike, vigilance, lifelink\nYour opponents can't cast spells with mana value 3 or less." }, { quiet: true });
    tok.tokenColors = ['W'];
    tok.meldOf = [me.iid, mate.iid];
    if (isOpps(gameOf(g, ctx) || g, g)) tokenFacts(g, ctx, tok, '9/10', ['W']);
    G.log(g, `${me.name} and ${mate.name} melded into ${m[2]}.`);
  }, (m, ctx) => !!ctx.self],
  // Living Lore (settleNear)
  [/^cast the card exiled with this for free$/i, (g, m, ctx) => {
    const c = g.zones.exile.map(iid => g.cards[iid]).find(x => x.exiledWith === (ctx.self && ctx.self.iid));
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no card exiled with it.`);
    delete c.exiledWith;
    castFree(g, c, ctx, defOfCtx(ctx));
  }, (m, ctx) => !!ctx.self],
  // Chant of Vitu-Ghazi (settleNear): no combat damage this turn; life for the power of the creatures attacking you
  [/^prevent all combat damage this turn, gaining life equal to the power of the creatures attacking you$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const n = o ? creatures(o, c => c.attacking).reduce((k, c) => k + Math.max(0, stats(c, factsOf(c, defOf)).pow), 0) : 0;
    runEffect(g, 'prevent all combat damage that would be dealt this turn', ctx);
    if (n) runEffect(g, `you gain ${n} life`, ctx);
  }],
  // Angel of Salvation (settleNear): a shield on you
  [/^prevent the next (\d+) damage that would be dealt to you this turn$/i, (g, m, ctx) => {
    g.preventNext = { turn: g.turn, n: ((g.preventNext && g.preventNext.turn === g.turn) ? g.preventNext.n : 0) + Number(m[1]) };
    G.log(g, `${nameOfSrc(ctx)}: the next ${m[1]} damage to you this turn is prevented.`);
  }],
  // Venerated Loxodon (settleNear; app.js's convoke keeps convokedBy)
  [/^put a \+1\/\+1 counter on each creature that convoked this$/i, (g, m, ctx) => {
    const list = ((ctx.self && ctx.self.convokedBy) || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'battlefield' && G.isCreature(c));
    list.forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true }));
    G.log(g, `${nameOfSrc(ctx)}: a +1/+1 counter on ${list.length ? andList(list.map(c => c.name)) : 'nothing'}.`);
  }, (m, ctx) => !!ctx.self],
  // Impact Resonance (settleNear): the turn's greatest damage (g.bigDamage), killing the opponent's most valuable creatures it can
  [/^.+? deals the turn's greatest damage divided among the opponent's creatures$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx) || g;
    let left = game.bigDamage && game.bigDamage.turn === g.turn ? game.bigDamage.n : 0;
    if (!o || !left) return G.log(g, `${nameOfSrc(ctx)}: no damage dealt this turn, so X is 0.`);
    const list = creatures(o, c => !stats(c, factsOf(c, defOf)).kw.has('indestructible')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf));
    for (const c of list) {
      const need = Math.max(1, stats(c, factsOf(c, defOf)).tou - (c.damageTaken || 0));
      if (need > left) continue;
      left -= need;
      applyTarget(game, o, c, { action: 'damage', n: need, what: 'creature' }, nameOfSrc(ctx), defOf, g);
    }
  }, (m, ctx) => !!ctx.other],
  // Mistmeadow Vanisher (settleNear): back under its owner's control at the next end step
  [/^exile the opponent's best nonland, nontoken permanent until the next end step$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    const c = o && permanents(o).filter(x => !G.isLand(x) && !x.token && !stats(x, factsOf(x, defOf)).kw.has('hexproof') && !stats(x, factsOf(x, defOf)).kw.has('shroud')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to exile.`);
    G.move(o, c.iid, 'exile');
    if (game) atNextEnd(game, o, { fromExile: c.iid, why: nameOfSrc(ctx) });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name} until the next end step.`);
  }, (m, ctx) => !!ctx.other],
  // Radiant Performer (settleNear): the last spell of yours this turn that targeted one of the opponent's creatures (applyTarget's lastTargetSpell), on each other one
  [/^if you cast it, copy your last single-target spell this turn for each other creature the opponent controls$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const last = g.lastTargetSpell;
    if (!(ctx.self && ctx.self.wasCast) || !o || !last || last.turn !== g.turn) return G.log(g, `${nameOfSrc(ctx)}: no spell to copy.`);
    const defOf = defOfCtx(ctx);
    const list = creatures(o, c => c.iid !== last.iid);
    list.forEach(c => applyTarget(gameOf(g, ctx) || g, o, c, { ...last.eff }, `${last.name} (copy)`, defOf, g));
    G.log(g, `${nameOfSrc(ctx)}: copied ${last.name} for ${list.length} other creature${list.length === 1 ? '' : 's'}.`);
  }, (m, ctx) => !!ctx.other],
  // Wand of the Worldsoul, Flockchaser Phantom: "The next spell you cast this turn has convoke." (hasConvoke; spellCast uses it up)
  [/^the next spell you cast this turn has convoke$/i, (g, m, ctx) => { g.nextConvoke = g.turn; G.log(g, `${nameOfSrc(ctx)}: the next spell you cast this turn has convoke.`); }],
  // Champion of Stray Souls: "Put this card from your graveyard on top of your library."
  [/^put this card from your graveyard on top of your library$/i, (g, m, ctx) => {
    const c = ctx.self;
    if (!c || c.zone !== 'graveyard') return;
    G.move(g, c.iid, 'library');
    const k = g.zones.library.indexOf(c.iid);
    if (k > 0) { g.zones.library.splice(k, 1); g.zones.library.unshift(c.iid); }
    G.log(g, `${c.name} went on top of the library.`);
  }, (m, ctx) => !!ctx.self],
  // Mage-Ring Network: "Add {C} for each storage counter removed this way." (X: the counters removed; app.js fills it in)
  [/^add (\d+|x) \{([WUBRGC])\}$/i, (g, m, ctx) => {
    const k = m[2].toUpperCase();
    const n = Number(m[1]) || 0;
    g.mana[k] = (g.mana[k] || 0) + n;
    G.log(g, `${nameOfSrc(ctx)}: added ${n} {${k}}.`);
  }],
  // Osgir (settleNear): the artifact card with that mana value (the costliest fit), two token copies of it
  [/^exile an artifact card with mana value (\d+|x) from your graveyard for two token copies$/i, (g, m, ctx) => {
    const x = Number(m[1]) || 0;
    const c = g.zones.graveyard.map(iid => g.cards[iid]).find(c => isA(c, 'artifact') && cmcOfInst(c, defOfCtx(ctx)) === x);
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no artifact card with mana value ${x} in the graveyard.`);
    G.move(g, c.iid, 'exile');
    G.copyAsToken(g, c.iid, { n: 2 });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name} for two token copies.`);
  }],
  // Exchange of Words (settleNear): your creature with the least rules text and the opponent's with the most swap texts while it stays (swapText; grantsOnce undoes it)
  [/^exchange the text boxes of your plainest creature and the opponent's while this stays$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const textOf = c => oracleText(c, defOf);
    const size = c => textOf(c).split('\n').filter(Boolean).length;
    const mine = creatures(g).sort((a, b) => size(a) - size(b) || worthOf(a, defOf) - worthOf(b, defOf))[0];
    const theirs = o && creatures(o, c => !stats(c, factsOf(c, defOf)).kw.has('hexproof') && !stats(c, factsOf(c, defOf)).kw.has('shroud')).sort((a, b) => size(b) - size(a) || worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!mine || !theirs || size(theirs) <= size(mine)) return G.log(g, `${nameOfSrc(ctx)}: no text worth exchanging.`);
    const a = textOf(mine);
    const b = textOf(theirs);
    mine.swapText = b;
    theirs.swapText = a;
    mine.swapBy = theirs.swapBy = { iid: ctx.self.iid, side: roleOf(g) };
    G.log(g, `${nameOfSrc(ctx)}: ${mine.name} and ${theirs.name} exchanged text boxes.`);
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  // ---- the next seven (settleNear) ----
  [/^attach your best unattached equipment to (your best creature|it)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const eq = permanents(g).filter(c => isA(c, 'equipment') && !c.attachedTo).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    const host = /it$/i.test(m[1]) ? g.cards[(ctx.made || [])[ctx.made.length - 1]] : creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!eq || !host) return G.log(g, `${nameOfSrc(ctx)}: nothing to attach.`);
    G.attach(g, eq.iid, host.iid, attachBonus(oracleText(eq, defOf)));
    G.log(g, `${nameOfSrc(ctx)}: attached ${eq.name} to ${host.name}.`);
  }],
  [/^attach your equipment to this creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const me = ctx.self;
    if (!me || me.zone !== 'battlefield') return;
    const eq = permanents(g).filter(c => isA(c, 'equipment') && c.attachedTo !== me.iid);
    eq.forEach(e => { if (e.attachedTo) G.detach(g, e.iid, true); G.attach(g, e.iid, me.iid, attachBonus(oracleText(e, defOf))); });
    G.log(g, `${me.name}: attached ${eq.length ? andList(eq.map(e => e.name)) : 'no Equipment'}.`);
  }, (m, ctx) => !!ctx.self],
  // Odric, Lunarch Marshal
  [/^your creatures share their keywords until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = ['first strike', 'flying', 'deathtouch', 'double strike', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'skulk', 'trample', 'vigilance'];
    const have = list.filter(k => creatures(g).some(c => stats(c, factsOf(c, defOf)).kw.has(k)));
    creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...have])] }; });
    G.log(g, `${nameOfSrc(ctx)}: your creatures gain ${have.length ? andList(have) : 'nothing'} until end of turn.`);
  }],
  // Comet Storm (X filled in; one target and one more per kick): the opponent's creatures it kills (best first), the rest at the opponent
  [/^deal (\d+) damage to one target and one more for each kick$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const n = Number(m[1]);
    let left = 1 + ((ctx.self && ctx.self.kickCount) || 0);
    const kill = o ? creatures(o, c => stats(c, factsOf(c, defOf)).tou - (c.damageTaken || 0) <= n && !stats(c, factsOf(c, defOf)).kw.has('indestructible') && !stats(c, factsOf(c, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)) : [];
    for (const c of kill.slice(0, Math.max(0, left - 1))) { applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g); left--; }
    if (left > 0 && kill[left - 1 + 0] && left > 1) { /* (all spent on creatures) */ }
    if (left > 0 && ctx.hitOpps) { ctx.hitOpps(n, true); G.log(g, `${nameOfSrc(ctx)}: ${n} damage to the opponent.`); }
  }, (m, ctx) => !!ctx.hitOpps],
  // Dawn Charm
  [/^counter the opponent's spell waiting on the stack if it targets you$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const st = game && game.bot && game.bot.s.stack;
    const c = st && game.bot.s.cards[st.iid];
    if (!c || !/\btarget (?:player|opponent)\b|\bany target\b/i.test(spellText(c, defOfCtx(ctx)))) return G.log(g, `${nameOfSrc(ctx)}: no spell targeting you to counter.`);
    G.log(g, `${nameOfSrc(ctx)}: countered Opp's ${counterStack(game)}.`);
  }],
  // Deflecting Palm
  [/^prevent the damage of the opponent's strongest creature to you this turn, dealing it back to the opponent$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const list = o ? creatures(o) : [];
    const pool = list.some(c => c.attacking) ? list.filter(c => c.attacking) : list;
    const n = Math.max(0, ...pool.map(c => stats(c, factsOf(c, defOf)).pow));
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no damage to deflect.`);
    g.preventNext = { turn: g.turn, n: ((g.preventNext && g.preventNext.turn === g.turn) ? g.preventNext.n : 0) + n };
    ctx.hitOpps(n, true);
    G.log(g, `${nameOfSrc(ctx)}: ${n} damage to you prevented and dealt to the opponent.`);
  }, (m, ctx) => !!ctx.hitOpps],
  // Ring of Thune, Ring of Valkas
  [/^a \+1\/\+1 counter on the (white|blue|black|red|green) equipped creature$/i, (g, m, ctx) => {
    const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo];
    if (!c || !colorsOfInst(c, defOfCtx(ctx)).includes(PRO_COLORS[m[1].toLowerCase()])) return;
    G.counter(g, c.iid, '+1/+1', 1, { effect: true });
  }, (m, ctx) => !!ctx.self],
  // Sunforger
  [/^unattach this and cast the best red or white instant card with mana value (\d+) or less from your library for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    if (ctx.self && ctx.self.attachedTo) G.detach(g, ctx.self.iid, true);
    const c = g.zones.library.map(iid => g.cards[iid]).filter(x => /\binstant\b/i.test(front(x.typeLine || '')) && cmcOfInst(x, defOf) <= Number(m[1]) && colorsOfInst(x, defOf).some(k => k === 'R' || k === 'W'))
      .sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (c) castFree(g, c, ctx, defOf);
    else G.log(g, `${nameOfSrc(ctx)}: no red or white instant to cast.`);
    G.shuffle(g);
  }],
  [/^put (\w+) \+1\/\+1 counters on your best creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) G.counter(g, c.iid, '+1/+1', toNumber(m[1]) || 0, { effect: true });
  }],
  // Necroplasm
  [/^destroy each creature with mana value equal to its \+1\/\+1 counters$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = ((ctx.self && ctx.self.counters) || {})['+1/+1'] || 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t, c => cmcOfInst(c, defOf) === n && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: destroyed each creature with mana value ${n}.`);
  }, (m, ctx) => !!ctx.self],
  // Reveillark
  [/^return your (\w+) best creature cards with power (\d+) or less from your graveyard to the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c) && c !== ctx.self && num(factsOf(c, defOf).power) <= Number(m[2])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, toNumber(m[1]) || 0);
    list.forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length ? andList(list.map(c => c.name)) : 'nothing'}.`);
  }],
  // Manifold Insights
  [/^the opponent gives you the cheapest nonland card of the top (\w+) cards of your library$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const pick = ids.filter(iid => !G.isLand(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[a], defOf) - cmcOfInst(g.cards[b], defOf))[0];
    G.shuffleArray(ids.filter(iid => iid !== pick)).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (pick) G.move(g, pick, 'hand');
    G.log(g, `${nameOfSrc(ctx)}: the opponent gave you ${pick ? g.cards[pick].name : 'nothing'}.`);
  }],
  // Solidarity of Heroes
  [/^double the \+1\/\+1 counters on your creature with the most$/i, (g, m, ctx) => {
    const c = creatures(g).sort((a, b) => ((b.counters || {})['+1/+1'] || 0) - ((a.counters || {})['+1/+1'] || 0))[0];
    const n = c ? (c.counters || {})['+1/+1'] || 0 : 0;
    if (n) G.counter(g, c.iid, '+1/+1', n, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: ${c && n ? `doubled ${c.name}'s counters` : 'no counters to double'}.`);
  }],
  // Grip of Phyresis
  [/^take the opponent's best equipment onto a 0\/0 germ token$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const eq = o && permanents(o).filter(c => isA(c, 'equipment')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!eq) return G.log(g, `${nameOfSrc(ctx)}: no Equipment to take.`);
    if (eq.attachedTo) G.detach(o, eq.iid, true);
    const mine = gainControl(o, eq.iid, g, defOf);
    const germ = G.createToken(g, { id: 'Germ', name: 'Phyrexian Germ', typeLine: 'Token Creature — Phyrexian Germ', custom: true, pt: '0/0', text: '' }, { quiet: true });
    germ.tokenColors = ['B'];
    if (mine) G.attach(g, mine.iid, germ.iid, attachBonus(oracleText(mine, defOf)));
    G.log(g, `${nameOfSrc(ctx)}: took ${eq.name} onto a Germ.`);
  }, (m, ctx) => !!ctx.other],
  // Ancient Excavation
  [/^draw as many cards as are in your hand to discard as many$/i, (g, m, ctx) => {
    const n = g.zones.hand.length;
    if (!n) return;
    return runEffect(g, `draw ${n} cards. discard ${n} cards`, ctx).length ? false : undefined;
  }],
  // Nahiri's −10
  [/^create a stoneforged blade on your best creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const tok = G.createToken(g, { id: 'Stoneforged Blade', name: 'Stoneforged Blade', typeLine: 'Token Artifact — Equipment', custom: true, pt: '', text: 'Indestructible\nEquipped creature gets +5/+5 and has double strike.\nEquip {0}' }, { quiet: true });
    const host = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (host) G.attach(g, tok.iid, host.iid, attachBonus(oracleText(tok, defOf)));
    G.log(g, `${nameOfSrc(ctx)}: created Stoneforged Blade${host ? ` on ${host.name}` : ''}.`);
  }],
  // Adarkar Valkyrie (nearDied brings it over)
  [/^the opponent's best creature comes to you if it dies this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature to mark.`);
    c.valkyrie = { turn: g.turn, side: roleOf(g) };
    G.log(g, `${nameOfSrc(ctx)}: if ${c.name} dies this turn, it comes to you.`);
  }, (m, ctx) => !!ctx.other],
  // Twilight Shepherd (diedStamp: died)
  [/^return to your hand the cards that went to your graveyard from the battlefield this turn$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const stamp = game ? turnStamp(game) : null;
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c.diedStamp && c.diedStamp === stamp);
    list.forEach(c => G.move(g, c.iid, 'hand'));
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length ? andList(list.map(c => c.name)) : 'nothing'} to the hand.`);
  }],
  // Angel of the Dire Hour
  [/^exile every attacking creature$/i, (g, m, ctx) => {
    const gone = [];
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t, c => c.attacking).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'exile'); gone.push(c.name); });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${gone.length ? andList(gone) : 'no attackers'}.`);
  }],
  // Oblation
  [/^shuffle the opponent's best nonland permanent into its library for two cards it draws$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && permanents(o).filter(x => !G.isLand(x) && !stats(x, factsOf(x, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to shuffle away.`);
    G.move(o, c.iid, c.token ? 'graveyard' : 'library');
    G.shuffle(o);
    G.drawCards(o, 2, true);
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} was shuffled away; the opponent drew two.`);
  }, (m, ctx) => !!ctx.other],
  // Wing Shards, Consuming Vapors (the opponent's least valuable)
  [/^the opponent sacrifices an attacking creature of its choice$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o, x => x.attacking && !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no attacking creature.`);
    G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    sacrificed(gameOf(g, ctx) || g, o, c, defOf, null);
    G.log(g, `${nameOfSrc(ctx)}: the opponent sacrificed ${c.name}.`);
  }, (m, ctx) => !!ctx.other],
  [/^the opponent sacrifices a creature of its choice for its toughness in life$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o, x => !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: the opponent has no creature.`);
    const n = Math.max(0, stats(c, factsOf(c, defOf)).tou);
    G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    sacrificed(gameOf(g, ctx) || g, o, c, defOf, null);
    runEffect(g, `you gain ${n} life`, ctx);
  }, (m, ctx) => !!ctx.other],
  // Benevolent Offering
  [/^you and the opponent each create (\w+) (\d+\/\d+ [a-z ]+? creature) tokens with ([a-z]+)$/i, (g, m, ctx) => {
    runEffect(g, `create ${m[1]} ${m[2]} tokens with ${m[3]}`, ctx);
    const o = otherOf(g, ctx);
    if (o) runEffect(o, `create ${m[1]} ${m[2]} tokens with ${m[3]}`, { self: ctx.self, defOf: defOfCtx(ctx), other: g });
  }],
  [/^you and the opponent each gain (\d+) life for each creature they control$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const game = gameOf(g, ctx);
    const a = Number(m[1]) * creatures(g).length;
    const b = o ? Number(m[1]) * creatures(o).length : 0;
    if (game) { addLife(game, isOpps(game, g) ? 'opp' : 'you', a); addLife(game, isOpps(game, g) ? 'you' : 'opp', b); } else g.life += a;
    G.log(g, `${nameOfSrc(ctx)}: you gained ${a} life and the opponent ${b}.`);
  }],
  // Comeuppance
  [/^prevent combat damage to you this turn, the attackers dealt their own damage$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    g.combatFog = { turn: g.turn, name: nameOfSrc(ctx) };
    for (const c of o ? creatures(o, x => x.attacking) : []) {
      const n = Math.max(0, stats(c, factsOf(c, defOf)).pow);
      if (n) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g);
    }
  }],
  // Strata Scythe
  [/^exile the land card from your library that shares a name with the most lands, kept with this$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const all = [g, o].filter(x => x && x.zones).flatMap(t => permanents(t).filter(c => G.isLand(c)));
    const n = name => all.filter(c => c.name === name).length;
    const c = g.zones.library.map(iid => g.cards[iid]).filter(x => G.isLand(x)).sort((a, b) => n(b.name) - n(a.name))[0];
    G.shuffle(g);
    if (!c) return;
    G.move(g, c.iid, 'exile');
    c.exiledWith = ctx.self.iid;
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Trinket Mage
  [/^put the best artifact card with mana value (\d+) or less from your library into your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.library.map(iid => g.cards[iid]).filter(x => isA(x, 'artifact') && cmcOfInst(x, defOf) <= Number(m[1])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf) || G.isLand(a) - G.isLand(b))[0];
    if (c) G.move(g, c.iid, 'hand');
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: ${c ? `found ${c.name}` : 'found nothing'}.`);
  }],
  // Magus of the Will (graveCast, landsFromGrave, graveInstead read willTurn)
  [/^play from your graveyard this turn, exiling what would go there$/i, (g, m, ctx) => { g.willTurn = g.turn; G.log(g, `${nameOfSrc(ctx)}: you may play cards from your graveyard this turn.`); }],
  // Sydri
  [/^your costliest noncreature artifact becomes an artifact creature with power and toughness equal to its mana value until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = permanents(g).filter(x => isA(x, 'artifact') && !G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no noncreature artifact.`);
    const n = cmcOfInst(c, defOf);
    c.becomes = { pt: `${n}/${n}`, types: ['artifact'], kw: [], turn: g.turn };
    G.log(g, `${c.name} is a ${n}/${n} artifact creature until end of turn.`);
  }],
  // Temur Battle Rage: "that creature gains trample until end of turn" (the one it targeted: g.lastTarget)
  [/^that creature gains ([a-z ]+) until end of turn$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (!c || c.zone !== 'battlefield') return;
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...kwWords(m[1])])] };
  }],
  // Master Warcraft: you'd have none of the opponent's creatures attack
  [/^creatures your opponents control can't attack this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    creatures(o).forEach(c => { c.noAttackTurn = o.turn; });
    G.log(g, `${nameOfSrc(ctx)}: the opponent's creatures can't attack this turn.`);
  }, (m, ctx) => !!ctx.other],
  // Godo
  [/^untap all (\w+?) you control$/i, (g, m, ctx) => { creatures(g, c => isA(c, singular(m[1]))).forEach(c => { c.tapped = false; c.tappedFor = null; }); }, m => !/^(?:creature|land|permanent|nonland|artifact|attacking)/i.test(m[1])],
  // Trial
  [/^return the opponent's blocking creatures to their owner's hand$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const list = o ? creatures(o, c => c.blocking) : [];
    list.forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'hand'));
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length ? andList(list.map(c => c.name)) : 'no blockers'}.`);
  }, (m, ctx) => !!ctx.other],
  // Strefan
  [/^two blood tokens for an? (\w+) from your hand, tapped and attacking with (\w+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const blood = permanents(g).filter(c => c.token && isA(c, 'blood'));
    const card = g.zones.hand.map(iid => g.cards[iid]).filter(c => isA(c, m[1]) && G.isCreature(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (blood.length < 2 || !card) return G.log(g, `${nameOfSrc(ctx)}: not done (two Blood tokens and a ${m[1]} in hand needed).`);
    blood.slice(0, 2).forEach(c => G.move(g, c.iid, 'graveyard'));
    G.move(g, card.iid, 'battlefield', { put: true });
    Object.assign(card, { tapped: true, tappedFor: null, attacking: true, attackedNow: true });
    card.pump = { pow: 0, tou: 0, ...card.pump, kw: [...new Set([...((card.pump && card.pump.kw) || []), m[2].toLowerCase()])] };
    ctx.joined = [...(ctx.joined || []), card.iid];
    G.log(g, `${nameOfSrc(ctx)}: ${card.name} entered tapped and attacking.`);
  }],
  // Shadowgrange Archfiend
  [/^the opponent sacrifices its strongest creature for its power in life$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const list = o ? creatures(o, c => !cantSac(c, defOf)) : [];
    const top = Math.max(-1, ...list.map(c => stats(c, factsOf(c, defOf)).pow));
    const c = list.filter(x => stats(x, factsOf(x, defOf)).pow === top).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: the opponent has no creature.`);
    G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    sacrificed(gameOf(g, ctx) || g, o, c, defOf, null);
    if (top > 0) runEffect(g, `you gain ${top} life`, ctx);
  }, (m, ctx) => !!ctx.other],
  // Predators' Hour (combatDamage's predatorsTurn)
  [/^creatures you control gain menace until end of turn and steal a card with each hit$/i, (g, m, ctx) => {
    creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'menace'])] }; });
    g.predatorsTurn = g.turn;
  }],
  // Imposing Grandeur: a player trades when their commander's mana value beats their hand
  [/^each player may trade their hand for cards equal to their commander's mana value$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const n = Math.max(0, ...Object.values(t.cards).filter(c => c.commander && ['battlefield', 'command'].includes(c.zone) && !c.owner).map(c => cmcOfInst(c, defOf)));
      if (n <= t.zones.hand.length) continue;
      [...t.zones.hand].forEach(iid => G.move(t, iid, 'graveyard'));
      G.drawCards(t, n, t !== g);
      G.log(t, `${nameOfSrc(ctx)}: discarded the hand and drew ${n}.`);
    }
  }],
  // Sinister Waltz
  [/^two of your three best creature cards in your graveyard at random to the battlefield, the other to the bottom$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const three = G.shuffleArray(g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 3));
    three.slice(0, 2).forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
    if (three[2]) G.move(g, three[2].iid, 'library', { bottom: true });
    G.log(g, `${nameOfSrc(ctx)}: returned ${three.slice(0, 2).map(c => c.name).join(' and ') || 'nothing'}.`);
  }],
  // Mob Rule's modes: the opponent's creatures of that power, back at the end step
  [/^gain control of all creatures with power (\d+) or (greater|less) until end of turn, untapped with haste$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    const n = Number(m[1]);
    const list = o ? creatures(o, c => { const p = stats(c, factsOf(c, defOf)).pow; return /greater/i.test(m[2]) ? p >= n : p <= n; }) : [];
    for (const c of list) {
      const mine = gainControl(o, c.iid, g, defOf);
      if (!mine) continue;
      mine.tapped = false;
      mine.tappedFor = null;
      mine.enteredTurn = -1;
      mine.pump = { pow: 0, tou: 0, ...mine.pump, kw: [...new Set([...((mine.pump && mine.pump.kw) || []), 'haste'])] };
      if (game) atNextEnd(game, g, { giveBack: mine.iid });
    }
    G.log(g, `${nameOfSrc(ctx)}: took ${list.length ? andList(list.map(c => c.name)) : 'nothing'} until end of turn.`);
  }, (m, ctx) => !!ctx.other],
  // Urge to Feed (only on the opponent's turn, when tapping costs no attack)
  [/^tap your untapped (\w+?)s for a \+1\/\+1 counter each on the opponent's turn$/i, (g, m, ctx) => {
    if (!g.offTurn) return;
    creatures(g, c => !c.tapped && isA(c, m[1])).forEach(c => { c.tapped = true; c.tappedFor = null; G.counter(g, c.iid, '+1/+1', 1, { effect: true }); });
  }],
  // Kheru Mind-Eater: the opponent's least useful card, playable by you from exile
  [/^the opponent exiles a card from its hand face down for you$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: the opponent has no cards in hand.`);
    G.move(o, c.iid, 'exile');
    const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf });
    mine.exiledWith = ctx.self && ctx.self.iid;
    mine.playable = { forever: true };
    G.log(g, `${nameOfSrc(ctx)}: the opponent exiled ${mine.name} face down; you may play it.`);
  }, (m, ctx) => !!ctx.other],
  // Kindred Charge
  [/^hasty token copies of your creatures of your most common type until the end step$/i, (g, m, ctx) => {
    const type = commonType(g);
    const game = gameOf(g, ctx);
    const list = type ? creatures(g, c => isA(c, type)) : [];
    for (const c of list) {
      const tok = G.copyAsToken(g, c.iid);
      if (!tok) continue;
      tok.pump = { pow: 0, tou: 0, ...tok.pump, kw: [...new Set([...((tok.pump && tok.pump.kw) || []), 'haste'])] };
      if (game) atNextEnd(game, g, { exile: tok.iid, why: nameOfSrc(ctx) });
    }
    G.log(g, `${nameOfSrc(ctx)}: copied ${list.length} ${type || 'creature'}${list.length === 1 ? '' : 's'}.`);
  }],
  // Blood Tribute
  [/^the opponent loses half its life rounded up, which you gain if this spell was kicked$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const theirs = game ? lifeOf(game, isOpps(game, g) ? 'you' : 'opp') : g.oppLife || 0;
    const n = Math.ceil(Math.max(0, theirs) / 2);
    ctx.hitOpps(n);
    if (ctx.self && ctx.self.kicked) runEffect(g, `you gain ${n} life`, ctx);
  }, (m, ctx) => !!ctx.hitOpps],
  // Bloodlord of Vaasgoth: "it gains bloodthirst 3" (the Vampire spell cast: nearEnters reads it)
  [/^it gains bloodthirst (\d+)$/i, (g, m, ctx) => { if (ctx.castSpell) ctx.castSpell.bloodthirst = Number(m[1]); }],
  // ---- Silverquill Statement, Feline Ferocity, Coven Counters (settleNear) ----
  [/^this planeswalker becomes an indestructible human soldier creature with power and toughness equal to its loyalty until end of turn$/i, (g, m, ctx) => {
    const me = ctx.self;
    const n = (me.counters && me.counters.loyalty) || me.loyalty || 0;
    me.becomes = { pt: `${n}/${n}`, types: ['human', 'soldier'], kw: ['indestructible'], turn: g.turn };
    G.log(g, `${me.name} is a ${n}/${n} indestructible creature until end of turn.`);
  }, (m, ctx) => !!ctx.self],
  [/^your best creature gains protection from each color until end of turn, once$/i, (g, m, ctx) => {
    if (ctx.self && ctx.self.usedOnce) return G.log(g, `${nameOfSrc(ctx)}: already used.`);
    const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (ctx.self) ctx.self.usedOnce = true;
    if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'protection from each color'])] };
  }],
  [/^each player behind on lands catches up with basic lands, tapped$/i, (g, m, ctx) => {
    const tables = [g, otherOf(g, ctx)].filter(x => x && x.zones);
    const most = Math.max(...tables.map(t => permanents(t).filter(c => G.isLand(c)).length));
    for (const t of tables) {
      const k = most - permanents(t).filter(c => G.isLand(c)).length;
      const got = t.zones.library.map(iid => t.cards[iid]).filter(c => /\bbasic\b/i.test(c.typeLine || '') && G.isLand(c)).slice(0, Math.max(0, k));
      got.forEach(c => { G.move(t, c.iid, 'battlefield', { put: true }); c.tapped = true; });
      if (k > 0) { G.shuffle(t); G.log(t, `${nameOfSrc(ctx)}: ${got.length} basic land${got.length === 1 ? '' : 's'} onto the battlefield tapped.`); }
    }
  }],
  [/^exile the opponent's graveyard, its best nonland card yours to cast with any mana$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return false;
    const best = o.zones.graveyard.map(iid => o.cards[iid]).filter(c => !G.isLand(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    o.zones.graveyard.slice().forEach(iid => G.move(o, iid, 'exile'));
    if (best) { const mine = takeCard(o, best.iid, g, 'exile', { quiet: true, defOf }); mine.playable = { forever: true, anyMana: true }; }
    G.log(g, `${nameOfSrc(ctx)}: exiled the opponent's graveyard${best ? `; you may cast ${best.name}` : ''}.`);
  }, (m, ctx) => !!ctx.other],
  [/^plains for the lands you are behind, one tapped onto the battlefield, the rest into your hand$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const k = o ? permanents(o).filter(c => G.isLand(c)).length - permanents(g).filter(c => G.isLand(c)).length : 0;
    if (k <= 0) return G.log(g, `${nameOfSrc(ctx)}: the opponent doesn't control more lands.`);
    const got = g.zones.library.map(iid => g.cards[iid]).filter(c => isA(c, 'plains')).slice(0, k);
    got.forEach((c, i) => { G.move(g, c.iid, i ? 'hand' : 'battlefield', { put: true }); if (!i) c.tapped = true; });
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: found ${got.length} Plains.`);
  }],
  [/^destroy the opponent's best tapped creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o, x => x.tapped && !stats(x, factsOf(x, defOf)).kw.has('indestructible')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no tapped creature to destroy.`);
    G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${c.name}.`);
  }, (m, ctx) => !!ctx.other],
  [/^you and the opponent each create a treasure token$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (o) artifactTokens(o, { name: nameOfSrc(ctx) }, 1, 'treasure');
    artifactTokens(g, { name: nameOfSrc(ctx) }, 1, 'treasure');
  }],
  [/^you and its owner each draw a card and may put a land from hand onto the battlefield$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const owner = ctx.self && ctx.self.owner && o ? o : g;
    for (const t of owner === g ? [g] : [g, owner]) {
      G.drawCards(t, 1, t !== g);
      const land = t.zones.hand.map(iid => t.cards[iid]).find(c => G.isLand(c));
      if (land) G.move(t, land.iid, 'battlefield', { put: true });
    }
  }],
  [/^find your best equipment, (.+?) onto the battlefield, any other into your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = g.zones.library.map(iid => g.cards[iid]).filter(c => isA(c, 'equipment'));
    const c = list.find(x => x.name.toLowerCase() === m[1].toLowerCase()) || list.sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (c) G.move(g, c.iid, c.name.toLowerCase() === m[1].toLowerCase() ? 'battlefield' : 'hand', { put: true });
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: found ${c ? c.name : 'nothing'}.`);
  }],
  [/^only the opponent's strongest creature can block this combat$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const list = o ? creatures(o, c => !c.tapped).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)) : [];
    list.slice(1).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] }; });
  }],
  [/^this creature gains protection from the opponent's main color until end of turn$/i, (g, m, ctx) => {
    const k = mainColorOf(otherOf(g, ctx), defOfCtx(ctx));
    const name = k && Object.keys(PRO_COLORS).find(x => PRO_COLORS[x] === k);
    if (!name || !ctx.self) return;
    ctx.self.pump = { pow: 0, tou: 0, ...ctx.self.pump, kw: [...new Set([...((ctx.self.pump && ctx.self.pump.kw) || []), `protection from ${name}`])] };
  }, (m, ctx) => !!ctx.self],
  [/^pay what you can for the best equipment that costs that much or less from your library onto the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let x = 0;
    const pays = k => (isOpps(gameOf(g, ctx) || g, g) ? affordable(g, `{${k}}`, 0) : !!G.autoPay(JSON.parse(JSON.stringify(g)), `{${k}}`));
    while (x < 12 && pays(x + 1)) x++;
    const c = g.zones.library.map(iid => g.cards[iid]).filter(e => isA(e, 'equipment') && cmcOfInst(e, defOf) <= x).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no Equipment found for X ${x}.`);
    const k = cmcOfInst(c, defOf);
    if (k > 0) { if (isOpps(gameOf(g, ctx) || g, g)) onOpp(gameOf(g, ctx), () => G.autoPay(g, `{${k}}`)); else G.autoPay(g, `{${k}}`); }
    G.move(g, c.iid, 'battlefield', { put: true });
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: paid {${k}} for ${c.name}.`);
  }],
  [/^basic lands onto the battlefield tapped, as many as (the greatest power among creatures you control|the number of different powers among creatures you control)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pows = creatures(g).map(c => stats(c, factsOf(c, defOf)).pow);
    const n = /greatest/i.test(m[1]) ? Math.max(0, ...pows) : new Set(pows).size;
    const got = g.zones.library.map(iid => g.cards[iid]).filter(c => /\bbasic\b/i.test(c.typeLine || '') && G.isLand(c)).slice(0, n);
    got.forEach(c => { G.move(g, c.iid, 'battlefield', { put: true }); c.tapped = true; });
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: ${got.length} basic land${got.length === 1 ? '' : 's'} onto the battlefield tapped.`);
  }],
  [/^each player keeps their best creature, the rest destroyed$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const list = creatures(t).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf));
      list.slice(1).filter(c => !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
    }
  }],
  [/^draw cards equal to the power of your strongest creature$/i, (g, m, ctx) => {
    const n = Math.max(0, ...creatures(g).map(c => stats(c, factsOf(c, defOfCtx(ctx))).pow));
    if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
  }],
  [/^forests, one tapped onto the battlefield and the rest into your hand, three with spell mastery else two$/i, (g, m, ctx) => {
    const mastery = g.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || ''))).length >= 2;
    const got = g.zones.library.map(iid => g.cards[iid]).filter(c => /\bbasic\b/i.test(c.typeLine || '') && isA(c, 'forest')).slice(0, mastery ? 3 : 2);
    got.forEach((c, i) => { G.move(g, c.iid, i ? 'hand' : 'battlefield', { put: true }); if (!i) c.tapped = true; });
    G.shuffle(g);
  }],
  [/^three \+1\/\+1 counters on your best creature to be doubled with the rest$/i, (g, m, ctx) => {
    const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!c) return;
    G.counter(g, c.iid, '+1/+1', 3, { effect: true });
    G.counter(g, c.iid, '+1/+1', (c.counters || {})['+1/+1'] || 0, { effect: true });
  }],
  [/^keep one creature of each power, the rest destroyed$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const all = [g, otherOf(g, ctx)].filter(x => x && x.zones).flatMap(t => creatures(t).map(c => ({ t, c, p: stats(c, factsOf(c, defOf)).pow })));
    const keep = new Set();
    for (const p of new Set(all.map(x => x.p))) {
      const pick = all.filter(x => x.p === p).sort((a, b) => (a.t === g ? 0 : 1) - (b.t === g ? 0 : 1) || worthOf(b.c, defOf) - worthOf(a.c, defOf))[0];
      keep.add(pick.c);
    }
    all.filter(x => !keep.has(x.c) && !stats(x.c, factsOf(x.c, defOf)).kw.has('indestructible')).forEach(x => G.move(x.t, x.c.iid, x.c.commander ? 'command' : 'graveyard'));
  }],
  [/^your best creature of each power gains ([a-z ]+) until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const best = {};
    creatures(g).forEach(c => { const p = stats(c, factsOf(c, defOf)).pow; if (!best[p] || worthOf(c, defOf) > worthOf(best[p], defOf)) best[p] = c; });
    Object.values(best).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...kwWords(m[1])])] }; });
  }],
  [/^your best creature of each power gets this creature's power as \+x\/\+x with ([a-z ]+) until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = ctx.self ? Math.max(0, stats(ctx.self, factsOf(ctx.self, defOf)).pow) : 0;
    const best = {};
    creatures(g).forEach(c => { const p = stats(c, factsOf(c, defOf)).pow; if (!best[p] || worthOf(c, defOf) > worthOf(best[p], defOf)) best[p] = c; });
    Object.values(best).forEach(c => { pumpBy(c, x, x); c.pump.kw = [...new Set([...(c.pump.kw || []), ...kwWords(m[1])])]; });
  }],
  [/^exile the top card of your library face down, kept with this$/i, (g, m, ctx) => {
    const top = g.zones.library[0];
    if (!top) return;
    G.move(g, top, 'exile');
    g.cards[top].exiledWith = ctx.self && ctx.self.iid;
  }],
  [/^return a card exiled with this to its owner's hand$/i, (g, m, ctx) => {
    const c = g.zones.exile.map(iid => g.cards[iid]).find(x => x.exiledWith === (ctx.self && ctx.self.iid));
    if (c) { delete c.exiledWith; G.move(g, c.iid, 'hand'); G.log(g, `${nameOfSrc(ctx)}: ${c.name} went to the hand.`); }
  }, (m, ctx) => !!ctx.self],
  [/^your best other creature with a \+1\/\+1 counter gains indestructible until end of turn$/i, (g, m, ctx) => {
    const c = creatures(g, x => x !== ctx.self && ((x.counters || {})['+1/+1'] || 0) > 0).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'indestructible'])] };
  }],
  [/^exile the opponent's best artifact or enchantment for its mana value in \+1\/\+1 counters on your best creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && permanents(o).filter(x => isA(x, 'artifact') || isA(x, 'enchantment')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to exile.`);
    const n = cmcOfInst(c, defOf);
    G.move(o, c.iid, 'exile');
    const best = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (best && n) G.counter(g, best.iid, '+1/+1', n, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}.`);
  }, (m, ctx) => !!ctx.other],
  [/^find a mana artifact or a basic land from your library$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const art = g.zones.library.map(iid => g.cards[iid]).find(c => isA(c, 'artifact') && /\{t\}[^:]*: add\b/i.test(oracleText(c, defOf)));
    const c = art || g.zones.library.map(iid => g.cards[iid]).find(x => /\bbasic\b/i.test(x.typeLine || '') && G.isLand(x));
    if (c) G.move(g, c.iid, 'hand');
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: found ${c ? c.name : 'nothing'}.`);
  }],
  // Ludevic: X creature cards from your graveyard (the least useful), kept with it; Olag gets a +1/+1 counter for each (its copy left out)
  [/^exile (\d+|x) creature cards from your graveyard for olag$/i, (g, m, ctx) => {
    const x = Number(m[1]) || 0;
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx))).slice(0, x);
    list.forEach(c => { G.move(g, c.iid, 'exile'); c.exiledWith = ctx.self && ctx.self.iid; });
    if (ctx.self) ctx.self.olagCounters = list.length;
  }],
  [/^transform (?:ludevic|this creature)$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; transformNow(g, me, defOfCtx(ctx)); if (me.olagCounters) G.counter(g, me.iid, '+1/+1', me.olagCounters, { effect: true }); }, (m, ctx) => !!ctx.self && (ctx.self.olagCounters != null)],
  [/^shuffle your graveyard and hand away to draw (\w+) if you control a time lord$/i, (g, m, ctx) => {
    if (!creatures(g).some(c => /time lord/i.test(c.typeLine || ''))) return G.log(g, `${nameOfSrc(ctx)}: no Time Lord.`);
    [...g.zones.graveyard, ...g.zones.hand].forEach(iid => G.move(g, iid, 'library'));
    G.shuffle(g);
    G.drawCards(g, toNumber(m[1]) || 0, isOpps(gameOf(g, ctx) || g, g));
  }],
  // Abolisher of Bloodlines: "target opponent sacrifices three creatures of their choice" (its least useful)
  [/^(?:target|each) opponent sacrifices (two|three|four|five|\d+) creatures of their choice$/i, (g, m, ctx) => ctx.oppsSacrifice(toNumber(m[1]), 'creature'), (m, ctx) => !!ctx.oppsSacrifice],
  // Sigarda, Heron's Grace (its cost)
  [/^exile your least useful graveyard card$/i, (g, m, ctx) => {
    const c = g.zones.graveyard.map(iid => g.cards[iid]).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx)))[0];
    if (c) G.move(g, c.iid, 'exile');
  }],
  // Magister of Worth's grace
  [/^each player returns each creature card from their graveyard to the battlefield$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) t.zones.graveyard.filter(iid => G.isCreature(t.cards[iid])).forEach(iid => G.move(t, iid, 'battlefield', { put: true }));
  }],
  [/^destroy all creatures other than (?:this creature|.+?)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t, c => c !== ctx.self && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
  }, (m, ctx) => !!ctx.self],
  // ---- Ahoy Mateys, Grand Larceny, Scrappy Survivors (settleNear) ----
  [/^that card has base power and toughness (\d+)\/(\d+)$/i, (g, m, ctx) => {
    const c = g.lastMoved && g.cards[g.lastMoved.iid];
    if (!c || c.zone !== 'battlefield') return;
    c.becomes = { pt: `${m[1]}/${m[2]}`, types: [], kw: [], forever: true };
  }],
  [/^parley for (\w+) tokens$/i, (g, m, ctx) => {
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const n = tables.map(t => t.cards[t.zones.library[0]]).filter(c => c && !G.isLand(c)).length;
    if (n) artifactTokens(g, { name: nameOfSrc(ctx) }, n, m[1].toLowerCase());
    tables.forEach(t => G.drawCards(t, 1, t !== g));
    G.log(g, `${nameOfSrc(ctx)}: ${n} nonland card${n === 1 ? '' : 's'} revealed; each player drew a card.`);
  }],
  [/^your creature cards are castable from your graveyard this turn$/i, g => { g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).forEach(c => { c.graveOkTurn = g.turn; }); }],
  [/^discard an? (\w+) card or else two cards$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const p = g.zones.hand.map(iid => g.cards[iid]).filter(c => isA(c, m[1])).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0];
    if (p) { G.move(g, p.iid, 'graveyard'); discardWatch(g, p, defOf, gameOf(g, ctx)); return; }
    return runEffect(g, 'discard two cards', ctx).length ? false : undefined;
  }],
  [/^return every creature to its owner's hand$/i, (g, m, ctx) => { for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'hand')); }],
  [/^destroy all creatures for a tapped treasure per nontoken one$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let n = 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t, c => !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => { if (!c.token) n++; G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); });
    if (n) artifactTokens(g, { name: nameOfSrc(ctx) }, n, 'treasure', true);
  }],
  [/^each player loses a third of their life rounded up$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game) { g.life -= Math.ceil(Math.max(0, g.life) / 3); return; }
    for (const who of ['you', 'opp']) addLife(game, who, -Math.ceil(Math.max(0, lifeOf(game, who)) / 3));
  }],
  [/^the creature you took gains haste and is an? (\w+)$/i, (g, m, ctx) => {
    creatures(g, c => c.owner && c.enteredTurn === g.turn).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; if (!isA(c, m[1])) c.extraTypes = [...(c.extraTypes || []), m[1].toLowerCase()]; });
  }],
  [/^take the opponent's best instant or sorcery card from its graveyard to cast this turn with any mana, exiled after$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones.graveyard.map(iid => o.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no instant or sorcery card to take.`);
    const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf });
    mine.playable = { turn: g.turn, anyMana: true };
    mine.castAftermath = true;
    G.log(g, `${nameOfSrc(ctx)}: you may cast ${mine.name} this turn.`);
  }, (m, ctx) => !!ctx.other],
  [/^create (\w+), an? (\d+)\/(\d+) (\w+) (\w+) token attacking until end of combat$/i, (g, m, ctx) => {
    const tok = G.createToken(g, { id: m[1], name: m[1], typeLine: `Legendary Token Creature — ${m[5]}`, custom: true, pt: `${m[2]}/${m[3]}`, text: '' }, { quiet: true });
    tok.tokenColors = [PRO_COLORS[m[4].toLowerCase()]].filter(Boolean);
    Object.assign(tok, { tapped: true, tappedFor: null, attacking: true, attackedNow: true, exileAfterCombat: true });
    ctx.joined = [...(ctx.joined || []), tok.iid];
    G.log(g, `${nameOfSrc(ctx)}: ${m[1]} entered tapped and attacking.`);
  }],
  [/^take the opponent's best nonland permanent if three or more (\w+?)s hit it this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o || !(g.typeHits && g.typeHits.turn === g.turn && (g.typeHits.n[m[1].toLowerCase()] || 0) >= 3)) return G.log(g, `${nameOfSrc(ctx)}: not three ${m[1]}s this turn.`);
    const c = permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) { gainControl(o, c.iid, g, defOf); G.log(g, `${nameOfSrc(ctx)}: took ${c.name}.`); }
  }, (m, ctx) => !!ctx.other],
  [/^exile the best creature or planeswalker card from each graveyard, kept with this$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const c = t.zones.graveyard.map(iid => t.cards[iid]).filter(x => G.isCreature(x) || isPlaneswalker(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
      if (!c) continue;
      G.move(t, c.iid, 'exile');
      const mine = t === g ? c : takeCard(t, c.iid, g, 'exile', { quiet: true, defOf });
      mine.exiledWith = ctx.self.iid;
    }
  }, (m, ctx) => !!ctx.self],
  [/^the cards exiled with this are castable this turn with any mana$/i, (g, m, ctx) => { g.zones.exile.map(iid => g.cards[iid]).filter(c => c.exiledWith === ctx.self.iid && !G.isLand(c)).forEach(c => { c.playable = { turn: g.turn, anyMana: true }; }); }, (m, ctx) => !!ctx.self],
  [/^the opponent's best creature card in hand joins your attack until the end step$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    const c = o && o.zones.hand.map(iid => o.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature card in the opponent's hand.`);
    const mine = takeCard(o, c.iid, g, 'battlefield', { quiet: true, defOf });
    Object.assign(mine, { tapped: true, tappedFor: null, attacking: true, attackedNow: true });
    ctx.joined = [...(ctx.joined || []), mine.iid];
    if (game) atNextEnd(game, g, { bounce: mine.iid, why: nameOfSrc(ctx) });
    G.log(g, `${nameOfSrc(ctx)}: ${mine.name} joined the attack.`);
  }, (m, ctx) => !!ctx.other],
  [/^a creature card of the chosen type from the top three cards of your library into your hand$/i, (g, m, ctx) => {
    const type = ctx.self && ctx.self.chosenType;
    const ids = g.zones.library.slice(0, 3);
    const pick = ids.find(iid => G.isCreature(g.cards[iid]) && (!type || isA(g.cards[iid], type)));
    G.shuffleArray(ids.filter(iid => iid !== pick)).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (pick) G.move(g, pick, 'hand');
  }],
  [/^your best other creature can only be blocked by (\w+?)s this turn$/i, (g, m, ctx) => {
    const c = creatures(g, x => x !== ctx.self).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), `evade non-${m[1].toLowerCase()}`])] };
  }],
  [/^your best card discarded or milled this turn back to your hand$/i, (g, m, ctx) => {
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => x.discardedTurn === g.turn || (g.lastMilled || []).includes(x.iid)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0];
    if (c) G.move(g, c.iid, 'hand');
  }],
  [/^tap and hold the opponent's best creature while this stays$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const c = o && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!c) return;
    c.tapped = true;
    c.tappedFor = null;
    c.frozenBy = { who: roleOf(g), iid: ctx.self.iid };
  }, (m, ctx) => !!ctx.self],
  [/^hold that creature while this stays$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (c && c.zone === 'battlefield') c.frozenBy = { who: roleOf(g), iid: ctx.self.iid };
  }, (m, ctx) => !!ctx.self],
  [/^steal the top card of the opponent's library to play while exiled( with any mana)?$/i, (g, m, ctx) => {
    const got = stealTop(g, otherOf(g, ctx), 1, { forever: true, anyMana: !!m[1] });
    G.log(g, `${nameOfSrc(ctx)}: took ${got.length ? got[0].name : 'nothing'} from the top of the opponent's library.`);
  }, (m, ctx) => !!ctx.other],
  [/^attach the artifact you took to this creature if it's an equipment$/i, (g, m, ctx) => {
    const c = g.lastStolen && g.cards[g.lastStolen];
    if (c && c.zone === 'battlefield' && isA(c, 'equipment') && ctx.self) G.attach(g, c.iid, ctx.self.iid, attachBonus(oracleText(c, defOfCtx(ctx))));
  }, (m, ctx) => !!ctx.self],
  [/^steal the opponent's next nonland card from its library to cast free this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    while (o.zones.library.length && G.isLand(o.cards[o.zones.library[0]])) G.move(o, o.zones.library[0], 'exile');
    const got = stealTop(g, o, 1, { turn: g.turn, free: true });
    G.log(g, `${nameOfSrc(ctx)}: you may cast ${got.length ? got[0].name : 'nothing'} free this turn.`);
  }, (m, ctx) => !!ctx.other],
  [/^exile the opponent's spell waiting on the stack, kept with this$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const o = game && game.bot && game.bot.s;
    const st = o && o.stack;
    if (!st) return G.log(g, `${nameOfSrc(ctx)}: no spell to exile.`);
    const iid = st.iid;
    counterStack(game);
    const c = o.cards[iid];
    if (c && c.zone !== 'exile' && c.zone !== 'battlefield') { const mine = takeCard(o, iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); mine.exiledWith = ctx.self.iid; G.log(g, `${nameOfSrc(ctx)}: exiled ${mine.name}.`); }
  }, (m, ctx) => !!ctx.self],
  [/^steal the best of the top four cards of the opponent's library to cast while exiled with any mana$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return false;
    const ids = o.zones.library.slice(0, 4);
    const best = ids.filter(iid => !G.isLand(o.cards[iid])).sort((a, b) => cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0] || ids[0];
    G.shuffleArray(ids.filter(iid => iid !== best)).forEach(iid => G.move(o, iid, 'library', { bottom: true }));
    if (best) { const c = takeCard(o, best, g, 'exile', { quiet: true, defOf }); c.playable = { forever: true, anyMana: true }; G.log(g, `${nameOfSrc(ctx)}: took ${c.name}.`); }
  }, (m, ctx) => !!ctx.other],
  [/^manifest the top card of the opponent's library$/i, (g, m, ctx) => { const c = manifestFrom(g, otherOf(g, ctx)); G.log(g, `${nameOfSrc(ctx)}: manifested ${c ? 'a card' : 'nothing'} from the opponent's library.`); }, (m, ctx) => !!ctx.other],
  [/^exile all creatures, yours to play while exiled with any mana$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      for (const c of creatures(t)) {
        G.move(t, c.iid, c.commander ? 'command' : 'exile');
        if (c.token || c.zone !== 'exile') continue;
        const mine = t === g ? c : takeCard(t, c.iid, g, 'exile', { quiet: true, defOf });
        mine.playable = { forever: true, anyMana: true };
      }
    }
  }],
  [/^the better top card of the two libraries, playable this turn for life$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const tops = [g, o].filter(x => x && x.zones && x.zones.library.length).map(t => ({ t, c: t.cards[t.zones.library[0]] }));
    tops.forEach(x => G.move(x.t, x.c.iid, 'exile'));
    const best = tops.filter(x => !G.isLand(x.c)).sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0];
    if (!best) return;
    const mine = best.t === g ? best.c : takeCard(best.t, best.c.iid, g, 'exile', { quiet: true, defOf });
    const k = cmcOfInst(mine, defOf);
    if (lifeOfTable(g, ctx) <= k) return;
    runEffect(g, `you lose ${k} life`, ctx);
    mine.playable = { turn: g.turn, free: true };
    G.log(g, `${nameOfSrc(ctx)}: paid ${k} life; you may play ${mine.name} this turn.`);
  }],
  [/^your best permanent card from your graveyard, playable from exile$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => PERM_TYPES.some(k => isA(x, k))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return;
    G.move(g, c.iid, 'exile');
    c.playable = { forever: true };
  }],
  [/^find (.+?) in your library or graveyard$/i, (g, m, ctx) => {
    const c = [...g.zones.library, ...g.zones.graveyard].map(iid => g.cards[iid]).find(x => x.name.toLowerCase() === m[1].toLowerCase());
    if (c) { const lib = c.zone === 'library'; G.move(g, c.iid, 'hand'); if (lib) G.shuffle(g); }
  }],
  [/^cast the best spell from the opponent's hand for free$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones.hand.map(iid => o.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to cast from the opponent's hand.`);
    castFree(g, takeCard(o, c.iid, g, 'exile', { quiet: true, defOf }), ctx, defOf);
  }, (m, ctx) => !!ctx.other],
  [/^steal the top two cards of the opponent's library to play free this turn$/i, (g, m, ctx) => { stealTop(g, otherOf(g, ctx), 2, { turn: g.turn, free: true }); }, (m, ctx) => !!ctx.other],
  [/^steal the better of the top two cards of the opponent's library to play while exiled with any mana$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return false;
    const ids = o.zones.library.slice(0, 2);
    const best = ids.filter(iid => !G.isLand(o.cards[iid])).sort((a, b) => cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0] || ids[0];
    ids.filter(iid => iid !== best).forEach(iid => G.move(o, iid, 'library', { bottom: true }));
    if (best) { const c = takeCard(o, best, g, 'exile', { quiet: true, defOf }); c.playable = { forever: true, anyMana: true }; }
  }, (m, ctx) => !!ctx.other],
  [/^the opponent shows its (\d+) cheapest cards; cast the best for free$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return false;
    const shown = o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf)).slice(0, Number(m[1]));
    const c = shown.filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (c) castFree(g, takeCard(o, c.iid, g, 'exile', { quiet: true, defOf }), ctx, defOf);
  }, (m, ctx) => !!ctx.other],
  [/^cast the spells with mana value (\d+) or less among the top \1 cards of the opponent's library for free$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return false;
    const x = Number(m[1]);
    const ids = o.zones.library.slice(0, x);
    ids.forEach(iid => G.move(o, iid, 'exile'));
    for (const iid of ids) { const c = o.cards[iid]; if (c && !G.isLand(c) && cmcOfInst(c, defOf) <= x) castFree(g, takeCard(o, iid, g, 'exile', { quiet: true, defOf }), ctx, defOf); }
  }, (m, ctx) => !!ctx.other],
  [/^the opponent destroys its least useful nonland permanent$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && permanents(o).filter(x => !G.isLand(x) && !stats(x, factsOf(x, defOf)).kw.has('indestructible')).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
  }, (m, ctx) => !!ctx.other],
  [/^take the lands among the top four cards of the opponent's library$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const ids = o.zones.library.slice(0, 4);
    ids.forEach(iid => G.move(o, iid, 'exile'));
    ids.filter(iid => G.isLand(o.cards[iid])).forEach(iid => takeCard(o, iid, g, 'battlefield', { quiet: true, defOf: defOfCtx(ctx) }));
  }, (m, ctx) => !!ctx.other],
  [/^put a card the opponent owns from exile into its graveyard$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const iid = o && o.zones.exile[0];
    if (iid) G.move(o, iid, 'graveyard');
  }],
  [/^a settlement on your best land$/i, (g, m, ctx) => {
    const land = permanents(g).filter(c => G.isLand(c) && !G.attachmentsOf(g, c.iid).length).sort((a, b) => G.producesOf(a).length - G.producesOf(b).length)[0];
    if (!land) return;
    const tok = G.createToken(g, { id: 'Settlement', name: 'Settlement', typeLine: 'Token Enchantment — Aura', custom: true, pt: '', text: 'Enchant land\nEnchanted land has "{T}: Add one mana of any color."' }, { quiet: true });
    tok.tokenColors = ['G'];
    tok.extraManaAura = 'any';
    G.attach(g, tok.iid, land.iid, attachBonus(oracleText(tok, defOfCtx(ctx))));
    G.log(g, `${nameOfSrc(ctx)}: a Settlement on ${land.name}.`);
  }],
  [/^untap your enchanted permanents$/i, g => { permanents(g).filter(c => G.attachmentsOf(g, c.iid).some(iid => G.isAura(g.cards[iid]))).forEach(c => { c.tapped = false; c.tappedFor = null; }); }],
  [/^return your best creature card with mana value (\d+) or less from your graveyard wearing this$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && cmcOfInst(x, defOf) <= Number(m[1])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    G.move(g, c.iid, 'battlefield', { put: true });
    if (ctx.self && ctx.self.zone === 'battlefield') G.attach(g, ctx.self.iid, c.iid, attachBonus(oracleText(ctx.self, defOf)));
  }, (m, ctx) => !!ctx.self],
  [/^your best aura or equipment from hand or graveyard onto the battlefield, on your best creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = [...g.zones.hand, ...g.zones.graveyard].map(iid => g.cards[iid]).filter(x => G.isAura(x) || isA(x, 'equipment')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return;
    if (G.isAura(c)) { placeAura(gameOf(g, ctx) || g, g, c, defOf); return; }
    G.move(g, c.iid, 'battlefield', { put: true });
    const host = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (host) G.attach(g, c.iid, host.iid, attachBonus(oracleText(c, defOf)));
  }],
  [/^the equipped creature's power doubles until end of turn$/i, (g, m, ctx) => {
    const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo];
    if (c) pumpBy(c, Math.max(0, stats(c, factsOf(c, defOfCtx(ctx))).pow), 0);
  }, (m, ctx) => !!ctx.self],
  [/^each player gets (\w+) rad counters$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(Boolean).forEach(t => { t.rad = (t.rad || 0) + toNumber(m[1]); }); }],
  [/^the opponent gets (\w+) rad counters$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o) o.rad = (o.rad || 0) + toNumber(m[1]); }],
  [/^treasures for the nonland cards in your hand that share a mana value$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const by = {};
    g.zones.hand.map(iid => g.cards[iid]).filter(c => !G.isLand(c)).forEach(c => { const k = cmcOfInst(c, defOf); by[k] = (by[k] || 0) + 1; });
    let left = 5;
    let n = 0;
    Object.values(by).filter(k => k >= 2).sort((a, b) => b - a).forEach(k => { const take = Math.min(k, left); if (take >= 2) { n += take; left -= take; } });
    if (n) artifactTokens(g, { name: nameOfSrc(ctx) }, n, 'treasure');
  }],
  [/^create a 1\/1 green squirrel with a counter for each other aura and equipment on this creature$/i, (g, m, ctx) => {
    const me = ctx.self;
    const n = me ? Math.max(0, G.attachmentsOf(g, me.iid).filter(iid => G.isAura(g.cards[iid]) || isA(g.cards[iid], 'equipment')).length - 1) : 0;
    const tok = G.createToken(g, { id: 'Squirrel', name: 'Squirrel', typeLine: 'Token Creature — Squirrel', custom: true, pt: '1/1', text: '' }, { quiet: true });
    tok.tokenColors = ['G'];
    if (n) G.counter(g, tok.iid, '+1/+1', n, { effect: true });
  }],
  [/^you and the opponent each loot, two counters on this if yours was the costlier$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const loot = t => { G.drawCards(t, 1, t !== g); const c = t.zones.hand.map(iid => t.cards[iid]).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; if (c) { G.move(t, c.iid, 'graveyard'); discardWatch(t, c, defOf, gameOf(g, ctx)); } return c ? cmcOfInst(c, defOf) : -1; };
    const mine = loot(g);
    const theirs = o ? loot(o) : -1;
    if (mine >= theirs && ctx.self) G.counter(g, ctx.self.iid, '+1/+1', 2, { effect: true });
  }],
  [/^its auras and equipment move to your best creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const dead = ctx.dead;
    const host = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!dead || !host) return;
    for (const iid of (dead.diedWith && dead.diedWith.iids) || []) {
      const c = g.cards[iid];
      if (!c) continue;
      if (c.zone === 'graveyard' && G.isAura(c)) { G.move(g, iid, 'battlefield', { put: true }); G.attach(g, iid, host.iid, attachBonus(oracleText(c, defOf))); }
      else if (c.zone === 'battlefield' && isA(c, 'equipment')) G.attach(g, iid, host.iid, attachBonus(oracleText(c, defOf)));
    }
  }],
  [/^attach your equipment to your best creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const host = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!host) return;
    permanents(g).filter(c => isA(c, 'equipment') && c.attachedTo !== host.iid).forEach(e => { if (e.attachedTo) G.detach(g, e.iid, true); G.attach(g, e.iid, host.iid, attachBonus(oracleText(e, defOf))); });
  }],
  [/^create a (.+?) guide with equip (\d+)$/i, (g, m, ctx) => {
    G.createToken(g, { id: m[1], name: m[1], typeLine: 'Token Artifact — Equipment Book', custom: true, pt: '', text: `Equipped creature gets +1/+1 for each quest counter among permanents you control.\nEquip {${m[2]}}` }, { quiet: true });
  }],
  [/^pay \{(\d+)\} to spread an aura on this to your other attackers$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const me = ctx.self;
    const aura = me && G.attachmentsOf(g, me.iid).map(iid => g.cards[iid]).find(c => G.isAura(c));
    const others = creatures(g, c => c.attacking && c !== me);
    if (!aura || !others.length) return;
    const cost = `{${m[1]}}`;
    const pays = isOpps(gameOf(g, ctx) || g, g) ? affordable(g, cost, 0) : !!G.autoPay(JSON.parse(JSON.stringify(g)), cost);
    if (!pays) return;
    if (isOpps(gameOf(g, ctx) || g, g)) onOpp(gameOf(g, ctx), () => G.autoPay(g, cost)); else G.autoPay(g, cost);
    G.move(g, aura.iid, 'graveyard');
    others.forEach(c => { const tok = G.createToken(g, { id: aura.id, name: aura.name, typeLine: `Token ${front(aura.typeLine)}` }, { quiet: true }); G.attach(g, tok.iid, c.iid, attachBonus(oracleText(tok, defOf))); });
    G.log(g, `${me.name}: ${aura.name} copied onto ${others.length} attacker${others.length === 1 ? '' : 's'}.`);
  }, (m, ctx) => !!ctx.self],
  [/^put a \+1\/\+1 counter on the equipped creature$/i, (g, m, ctx) => { const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; if (c) G.counter(g, c.iid, '+1/+1', 1, { effect: true }); }, (m, ctx) => !!ctx.self],
  [/^each player sacrifices all but their best creature or planeswalker, no creature spells until your next turn ends$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const list = permanents(t).filter(c => G.isCreature(c) || isPlaneswalker(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf));
      list.slice(1).filter(c => !cantSac(c, defOf)).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); sacrificed(gameOf(g, ctx) || g, t, c, defOf, t === g ? ctx : null); });
    }
    const game = gameOf(g, ctx);
    if (game) game.lockCreatures = (isOpps(game, g) ? game.turn : game.turn + 1); // Opp can't cast creature spells (castOptions) while your turn count is at most this
  }],
  [/^if it's modified, it deals its power in damage to you and to the opponent$/i, (g, m, ctx) => {
    if (!condition(g, "it's modified", ctx)) return;
    const n = Math.max(0, stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx))).pow);
    runEffect(g, `you lose ${n} life`, ctx);
    ctx.hitOpps(n, true);
  }, (m, ctx) => !!ctx.hitOpps && !!ctx.self],
  [/^add \{G\} for the greatest power among creatures you control$/i, (g, m, ctx) => { const n = Math.max(0, ...creatures(g).map(c => stats(c, factsOf(c, defOfCtx(ctx))).pow)); g.mana.G = (g.mana.G || 0) + n; }],
  [/^your (\d+) best creatures gain haste and evade all but hasty creatures this turn$/i, (g, m, ctx) => {
    creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, Number(m[1])).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste', 'evade lacking haste'])] }; });
  }],
  [/^cast the best spell with mana value (\d+) or less among the top (\d+) cards of your library for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = g.zones.library.slice(0, Number(m[2]));
    const pick = ids.filter(iid => !G.isLand(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) <= Number(m[1])).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    G.shuffleArray(ids.filter(iid => iid !== pick)).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (pick) castFree(g, g.cards[pick], ctx, defOf);
  }],
  [/^draw a card for artifacts and one for enchantments you control$/i, (g, m, ctx) => {
    const n = (permanents(g).some(c => isA(c, 'artifact')) ? 1 : 0) + (permanents(g).some(c => isA(c, 'enchantment')) ? 1 : 0);
    if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
  }],
  // Thieving Varmint: "Add two mana of any one color." (the color your hand needs most)
  [/^add (two|three) mana of any one colou?r$/i, (g, m, ctx) => { const k = neededColor(g); g.mana[k] = (g.mana[k] || 0) + toNumber(m[1]); G.log(g, `${nameOfSrc(ctx)}: added ${toNumber(m[1])} {${k}}.`); }],
  // Commander Sofia Daguerre: "That permanent's controller creates a Junk token." (the one it destroyed: g.lastTarget)
  [/^that permanent's controller creates an? (\w+) artifact token$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    if (t && t.s) artifactTokens(t.s, { name: nameOfSrc(ctx) }, 1, m[1].toLowerCase());
  }],
  [/^put this creature on the bottom of its owner's library$/i, (g, m, ctx) => { if (ctx.self && ctx.self.zone === 'battlefield') G.move(g, ctx.self.iid, 'library', { bottom: true }); }, (m, ctx) => !!ctx.self],
  // ---- Political Puppets (settleNear) ----
  [/^return the opponent's two cheapest graveyard cards to its hand$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx))).slice(0, 2).forEach(c => G.move(o, c.iid, 'hand'));
  }, (m, ctx) => !!ctx.other],
  [/^that creature's controller draws (\d+) cards for it$/i, (g, m, ctx) => { const t = g.lastTarget; if (t && t.s) G.drawCards(t.s, Number(m[1]), isOpps(gameOf(g, ctx) || g, t.s)); }],
  [/^the best of the top (\w+) cards of your library into your hand, the rest on the bottom$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const land = !g.zones.hand.some(iid => G.isLand(g.cards[iid]));
    const pick = ids.find(iid => land && G.isLand(g.cards[iid])) || ids.sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    ids.filter(iid => iid !== pick).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (pick) G.move(g, pick, 'hand');
  }],
  [/^shuffle this creature and the attacker it blocks into their owners' libraries$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const a = o && creatures(o, c => c.attacking).sort((x, y) => worthOf(y, defOfCtx(ctx)) - worthOf(x, defOfCtx(ctx)))[0];
    if (a) { G.move(o, a.iid, a.commander ? 'command' : 'library'); G.shuffle(o); }
    if (ctx.self && ctx.self.zone === 'battlefield') { G.move(g, ctx.self.iid, 'library'); G.shuffle(g); }
  }, (m, ctx) => !!ctx.self],
  [/^swap your least useful land for the opponent's best land$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const mine = permanents(g).filter(c => G.isLand(c)).sort((a, b) => G.producesOf(a).length - G.producesOf(b).length)[0];
    const theirs = permanents(o).filter(c => G.isLand(c)).sort((a, b) => G.producesOf(b).length - G.producesOf(a).length || /\bbasic\b/i.test(a.typeLine) - /\bbasic\b/i.test(b.typeLine))[0];
    if (!mine || !theirs) return;
    gainControl(g, mine.iid, o, defOfCtx(ctx));
    gainControl(o, theirs.iid, g, defOfCtx(ctx));
    G.log(g, `${nameOfSrc(ctx)}: swapped ${mine.name} for ${theirs.name}.`);
  }, (m, ctx) => !!ctx.other],
  [/^swap your weakest creature for the opponent's best creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return false;
    const mine = creatures(g, c => !c.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    const theirs = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!mine || !theirs || worthOf(theirs, defOf) <= worthOf(mine, defOf)) return;
    gainControl(g, mine.iid, o, defOf);
    gainControl(o, theirs.iid, g, defOf);
    G.log(g, `${nameOfSrc(ctx)}: swapped ${mine.name} for ${theirs.name}.`);
  }, (m, ctx) => !!ctx.other],
  [/^take the opponent's best creature until end of turn, untapped with haste$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    const c = o && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    const mine = gainControl(o, c.iid, g, defOf);
    if (!mine) return;
    Object.assign(mine, { tapped: false, tappedFor: null, enteredTurn: -1 });
    mine.pump = { pow: 0, tou: 0, ...mine.pump, kw: [...new Set([...((mine.pump && mine.pump.kw) || []), 'haste'])] };
    if (game) atNextEnd(game, g, { giveBack: mine.iid });
  }, (m, ctx) => !!ctx.other],
  [/^take all the opponent's creatures until end of turn, untapped with haste$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    for (const c of o ? creatures(o) : []) {
      const mine = gainControl(o, c.iid, g, defOf);
      if (!mine) continue;
      Object.assign(mine, { tapped: false, tappedFor: null, enteredTurn: -1 });
      mine.pump = { pow: 0, tou: 0, ...mine.pump, kw: [...new Set([...((mine.pump && mine.pump.kw) || []), 'haste'])] };
      if (game) atNextEnd(game, g, { giveBack: mine.iid });
    }
  }, (m, ctx) => !!ctx.other],
  [/^trade all creatures with the opponent until end of turn, untapped with haste$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    if (!o) return false;
    const mine = creatures(g);
    const theirs = creatures(o);
    const swap = (from, to, c) => { const x = gainControl(from, c.iid, to, defOf); if (!x) return; Object.assign(x, { tapped: false, tappedFor: null, enteredTurn: -1 }); x.pump = { pow: 0, tou: 0, ...x.pump, kw: [...new Set([...((x.pump && x.pump.kw) || []), 'haste'])] }; if (game) atNextEnd(game, to, { giveBack: x.iid }); };
    mine.forEach(c => swap(g, o, c));
    theirs.forEach(c => swap(o, g, c));
  }, (m, ctx) => !!ctx.other],
  [/^each player's life becomes the highest$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game) return;
    const top = Math.max(lifeOf(game, 'you'), lifeOf(game, 'opp'));
    ['you', 'opp'].forEach(w => addLife(game, w, top - lifeOf(game, w)));
  }],
  [/^if you win, that creature's controller is dealt (\d+) damage$/i, (g, m, ctx) => {
    if (!g.clashWon) return;
    const t = g.lastTarget;
    const game = gameOf(g, ctx);
    if (t && game) damagePlayer(game, t.s === game ? 'you' : 'opp', Number(m[1]), nameOfSrc(ctx), defOfCtx(ctx));
  }],
  [/^if you win, the opponent's creatures don't untap during its next untap step$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (g.clashWon && o) creatures(o).forEach(c => { c.skipUntap = true; }); }],
  [/^if you win, put that card on top of its owner's library$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (g.clashWon && c && c.zone === 'hand') G.move(t.s, c.iid, 'library');
  }],
  [/^the top three cards of your library into your hand but the best, which the opponent puts in your graveyard$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, 3);
    const best = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOfCtx(ctx)) - cmcOfInst(g.cards[a], defOfCtx(ctx)))[0];
    ids.forEach(iid => G.move(g, iid, iid === best ? 'graveyard' : 'hand'));
  }],
  [/^move this aura to that creature if it is the better one$/i, (g, m, ctx) => {
    const me = ctx.self;
    const c = ctx.entered;
    const defOf = defOfCtx(ctx);
    if (!me || !c || !me.enchanting || me.enchanting.pid !== 'bot') return;
    const now = ctx.enteredT && ctx.enteredT.cards[me.enchanting.iid];
    if (now && now.zone === 'battlefield' && worthOf(now, defOf) >= worthOf(c, defOf)) return;
    me.enchanting = { ...me.enchanting, iid: c.iid, name: c.name };
    G.log(g, `${me.name} moved to ${c.name}.`);
  }, (m, ctx) => !!ctx.self],
  [/^the opponent sacrifices its least useful permanent sharing a card type with it$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const it = ctx.dead || ctx.leftCard || ctx.self;
    const defOf = defOfCtx(ctx);
    if (!o || !it) return;
    const kinds = PERM_TYPES.filter(k => isA(it, k) && k !== 'land');
    const c = permanents(o).filter(x => kinds.some(k => isA(x, k)) && !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return;
    G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    sacrificed(gameOf(g, ctx) || g, o, c, defOf, null);
    G.log(g, `${nameOfSrc(ctx)}: the opponent sacrificed ${c.name}.`);
  }, (m, ctx) => !!ctx.other],
  // ---- Deadly Disguise (settleNear) ----
  [/^(manifest|cloak) the top card of your library$/i, (g, m, ctx) => {
    const c = manifestFrom(g, g);
    if (c && /cloak/i.test(m[1])) c.cloaked = true;
    G.log(g, `${nameOfSrc(ctx)}: ${m[1].toLowerCase()}ed the top card of the library.`);
  }],
  [/^turn your best face-down attacker face up$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x.faceDown && x.attacking).sort((a, b) => cmcOfInst(Object.assign({}, b, { faceDown: false }), defOf) - cmcOfInst(Object.assign({}, a, { faceDown: false }), defOf))[0];
    turnUp(gameOf(g, ctx) || g, g, c, defOf, ctx);
  }],
  [/^exile the opponent's best nonland permanent; it cloaks the top card of its library$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && permanents(o).filter(x => !G.isLand(x) && !stats(x, factsOf(x, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    G.move(o, c.iid, c.commander ? 'command' : 'exile');
    const k = manifestFrom(o, o);
    if (k) k.cloaked = true;
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}; the opponent cloaked a card.`);
  }, (m, ctx) => !!ctx.other],
  [/^no new targets to choose$/i, () => {}],
  [/^turn that creature face up$/i, (g, m, ctx) => { const t = g.lastTarget; const c = t && t.s.cards[t.iid]; if (c) turnUp(gameOf(g, ctx) || g, t.s, c, defOfCtx(ctx), ctx); }],
  [/^counters on the turned-up creature equal to its power$/i, (g, m, ctx) => { const c = ctx.turned; if (c && c.zone === 'battlefield') { const n = Math.max(0, stats(c, factsOf(c, defOfCtx(ctx))).pow); if (n) G.counter(g, c.iid, '+1/+1', n, { effect: true }); } }],
  [/^two \+1\/\+1 counters on the turned-up creature$/i, (g, m, ctx) => { const c = ctx.turned; if (c && c.zone === 'battlefield' && G.isCreature(c)) G.counter(g, c.iid, '+1/+1', 2, { effect: true }); }],
  [/^create a 0\/0 green ooze with trample plus a counter per other creature you control$/i, (g, m, ctx) => {
    const n = creatures(g).length;
    const tok = G.createToken(g, { id: 'Ooze', name: 'Ooze', typeLine: 'Token Creature — Ooze', custom: true, pt: '0/0', text: 'Trample' }, { quiet: true });
    tok.tokenColors = ['G'];
    if (n) G.counter(g, tok.iid, '+1/+1', n, { effect: true });
  }],
  [/^the turned-up creature fights the opponent's best creature it can kill$/i, (g, m, ctx) => {
    const c = ctx.turned;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!c || !o || !G.isCreature(c) || c.zone !== 'battlefield') return;
    const p = Math.max(0, stats(c, factsOf(c, defOf)).pow);
    const foe = creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= p && !stats(x, factsOf(x, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (foe) fightOn(gameOf(g, ctx) || g, g, c, o, foe, defOf);
  }, (m, ctx) => !!ctx.other],
  [/^your next face-down creature spell this turn costs \{(\d+)\} less$/i, (g, m) => { g.faceDownNext = { turn: g.turn, n: Number(m[1]) }; }],
  [/^return this card to the battlefield face down$/i, (g, m, ctx) => {
    const c = ctx.self;
    if (!c || c.zone !== 'graveyard') return;
    G.move(g, c.iid, 'battlefield', { put: true, faceDown: true });
    G.log(g, `${c.name} returned face down.`);
  }, (m, ctx) => !!ctx.self],
  [/^turn this permanent face down$/i, (g, m, ctx) => { if (ctx.self && ctx.self.zone === 'battlefield') { ctx.self.faceDown = true; G.log(g, `${ctx.self.name} was turned face down.`); } }, (m, ctx) => !!ctx.self],
  [/^untap your best other tapped creature or land$/i, (g, m, ctx) => {
    const c = permanents(g).filter(x => x !== ctx.self && x.tapped && (G.isCreature(x) || G.isLand(x))).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (c) { c.tapped = false; c.tappedFor = null; }
  }],
  [/^your creatures manifest when they die this turn$/i, g => { g.whisperTurn = g.turn; }],
  [/^manifest your best creature card from your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.hand.map(iid => g.cards[iid]).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return;
    G.move(g, c.iid, 'battlefield', { put: true, faceDown: true });
    c.manifested = true;
  }],
  // ---- Mutant Menace (settleNear) ----
  [/^rad (\d+) for (each player|the opponent|you)$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    const o = otherOf(g, ctx);
    if (/each/i.test(m[2])) { giveRad(g, n); giveRad(o, n); } else if (/opponent/i.test(m[2])) giveRad(o, n); else giveRad(g, n);
  }],
  [/^the best (creature|land) card milled this turn joins you(?: as an? (\d+)\/(\d+) (\w+)| tapped)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pool = [g, otherOf(g, ctx)].filter(x => x && x.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c.milledTurn === x.t.turn && cardFits(x.c, m[1]));
    const best = pool.sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0];
    if (!best) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} card milled this turn.`);
    const c = best.t === g ? best.c : takeCard(best.t, best.c.iid, g, 'exile', { quiet: true, defOf });
    G.move(g, c.iid, 'battlefield', { put: true });
    if (m[2]) c.becomes = { pt: `${m[2]}/${m[3]}`, types: [m[4].toLowerCase()], kw: [], forever: true };
    else c.tapped = true;
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} joined you.`);
  }],
  [/^two \+1\/\+1 counters on each of your (\w+?)s and (\w+?)s$/i, (g, m) => { creatures(g, c => isA(c, m[1]) || isA(c, m[2])).forEach(c => G.counter(g, c.iid, '+1/+1', 2, { effect: true })); }],
  [/^it returns as an aura on your best forest$/i, (g, m, ctx) => {
    const forest = permanents(g).filter(c => isA(c, 'forest')).sort((a, b) => G.attachmentsOf(g, a.iid).length - G.attachmentsOf(g, b.iid).length)[0];
    if (!forest) return;
    const me = ctx.self || ctx.dead;
    const tok = G.createToken(g, { id: (me && me.id) || 'Harold and Bob', name: (me && me.name) || 'Harold and Bob', typeLine: 'Enchantment — Aura', custom: true, pt: '', text: 'Enchant Forest you control\nEnchanted Forest has "{T}: Add three mana of any one color. You get two rad counters."' }, { quiet: true });
    tok.token = false;
    tok.extraManaAura = 'any';
    if (me && g.cards[me.iid] && g.cards[me.iid].zone === 'graveyard') G.move(g, me.iid, 'exile');
    G.attach(g, tok.iid, forest.iid, attachBonus(oracleText(tok, defOfCtx(ctx))));
    G.log(g, `${tok.name} returned as an Aura on ${forest.name}.`);
  }],
  [/^double its \+1\/\+1 counters up to power (\d+), else cash them in for life$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || me.zone !== 'battlefield') return;
    const n = (me.counters || {})['+1/+1'] || 0;
    if (stats(me, factsOf(me, defOfCtx(ctx))).pow <= Number(m[1])) { if (n) G.counter(g, me.iid, '+1/+1', n, { effect: true }); return; }
    if (n > 1) { G.counter(g, me.iid, '+1/+1', -(n - 1)); runEffect(g, `you gain ${n - 1} life`, ctx); }
  }, (m, ctx) => !!ctx.self],
  [/^destroy the opponent's best artifacts or enchantments with total mana value (x|\d+) or less$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    let left = /x/i.test(m[1]) ? (ctx.self && ctx.self.xValue) || 0 : Number(m[1]);
    for (const c of (o ? permanents(o) : []).filter(x => isA(x, 'artifact') || isA(x, 'enchantment')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))) {
      const k = cmcOfInst(c, defOf);
      if (k > left || stats(c, factsOf(c, defOf)).kw.has('indestructible')) continue;
      left -= k;
      G.move(o, c.iid, 'graveyard');
    }
  }, (m, ctx) => !!ctx.other],
  [/^your creatures with counters gain hexproof plus indestructible until end of turn$/i, g => { creatures(g, c => Object.values(c.counters || {}).some(v => v > 0)).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'hexproof', 'indestructible'])] }; }); }],
  [/^two rad counters for each spell the opponent casts until the end of its next turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o) o.nukaUntil = o.turn + (o.offTurn ? 1 : 0); }],
  [/^the opponent mills as many cards as went to its graveyard this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const n = o && o.graveCount && o.graveCount.turn === o.turn ? o.graveCount.n : 0; if (n) G.mill(o, n); }],
  [/^two rad counters for the opponent if it has none, else proliferate$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o && !(o.rad > 0)) giveRad(o, 2); else proliferate(g, o); }],
  // ---- Blast from the Past, From Cute to Brute (settleNear) ----
  [/^a tapped copy of your best token that entered this turn$/i, (g, m, ctx) => { const c = permanents(g).filter(x => x.token && x.enteredTurn === g.turn).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) { const t = G.copyAsToken(g, c.iid); if (t) t.tapped = true; } }],
  [/^a copy of your best token$/i, (g, m, ctx) => { const c = permanents(g).filter(x => x.token && !isA(x, 'saga')).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) G.copyAsToken(g, c.iid); }],
  [/^destroy every token$/i, (g, m, ctx) => { for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) permanents(t).filter(c => c.token).forEach(c => G.move(t, c.iid, 'graveyard')); }],
  [/^destroy every nonland nontoken permanent$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) permanents(t).filter(c => !c.token && !G.isLand(c) && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard')); }],
  [/^each player creates three tapped goaded 1\/1 white warriors$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) for (let i = 0; i < 3; i++) {
      const tok = G.createToken(t, { id: 'Warrior', name: 'Warrior', typeLine: 'Token Creature — Warrior', custom: true, pt: '1/1', text: '' }, { quiet: true });
      tok.tokenColors = ['W'];
      tok.tapped = true;
      tok.goad = { by: roleOf(g), until: g.turn, forever: true };
      if (t !== gameOf(g, ctx) && gameOf(g, ctx)) tokenFacts(t, ctx, tok, '1/1', ['W']);
    }
  }],
  [/^exile your weakest nontoken creature to exile all warriors$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => !x.token && !x.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return;
    G.move(g, c.iid, 'exile');
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t, x => isA(x, 'warrior')).forEach(x => G.move(t, x.iid, x.commander ? 'command' : 'exile'));
  }],
  [/^a tied vote changes nothing$/i, () => {}],
  [/^a (\w+) counter on that card$/i, (g, m, ctx) => { const c = g.lastMoved && g.cards[g.lastMoved.iid]; if (c && c.zone === 'battlefield') G.counter(g, c.iid, m[1].toLowerCase(), 1, { effect: true }); }],
  [/^sacrifice your artifact tokens to tap as many of the opponent's creatures, drawing as many cards$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const toks = permanents(g).filter(c => c.token && isA(c, 'artifact'));
    toks.forEach(c => G.move(g, c.iid, 'graveyard'));
    const n = toks.length;
    if (!n) return;
    if (o) creatures(o, c => !c.tapped).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, n).forEach(c => { c.tapped = true; c.tappedFor = null; });
    G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
  }],
  [/^switch each creature's power with its toughness until end of turn$/i, (g, m, ctx) => { for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t).forEach(c => { const st = stats(c, factsOf(c, defOfCtx(ctx))); pumpBy(c, st.tou - st.pow, st.pow - st.tou); }); }],
  [/^creatures you control can't be blocked this turn$/i, g => { creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] }; }); }],
  [/^an artifact token for a \+1\/\+1 counter and a fight$/i, (g, m, ctx) => {
    const me = ctx.self;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const art = permanents(g).filter(c => c.token && isA(c, 'artifact'))[0];
    if (!art || !me || me.zone !== 'battlefield') return;
    G.move(g, art.iid, 'graveyard');
    G.counter(g, me.iid, '+1/+1', 1, { effect: true });
    const p = Math.max(0, stats(me, factsOf(me, defOf)).pow);
    const foe = o && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= p && !stats(x, factsOf(x, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (foe) fightOn(gameOf(g, ctx) || g, g, me, o, foe, defOf);
  }, (m, ctx) => !!ctx.self],
  [/^up to five (\w+) cards from your library or graveyard, onto the battlefield if kicked$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = [...g.zones.library, ...g.zones.graveyard].map(iid => g.cards[iid]).filter(c => isA(c, m[1])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 5);
    list.forEach(c => G.move(g, c.iid, ctx.self && ctx.self.kicked ? 'battlefield' : 'hand', { put: true }));
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: found ${list.length} ${m[1]} card${list.length === 1 ? '' : 's'}.`);
  }],
  [/^your (\w+?)s hit the opponent's creatures too this turn$/i, (g, m) => { g.seaDevils = { turn: g.turn, type: m[1].toLowerCase() }; }],
  [/^a \+1\/\+1 counter on each of your creatures that stayed home, untapped$/i, g => { creatures(g, c => c.attackTurn !== g.turn && c.enteredTurn !== g.turn).forEach(c => { G.counter(g, c.iid, '+1/+1', 1, { effect: true }); c.tapped = false; c.tappedFor = null; }); }],
  [/^copy the historic spell, nonlegendary$/i, (g, m, ctx) => {
    const sp = ctx.castSpell;
    const defOf = defOfCtx(ctx);
    if (!sp) return;
    if (/\b(instant|sorcery)\b/i.test(front(sp.typeLine || ''))) return void runEffect(g, spellText(sp, defOf), Object.assign({}, ctx, { self: sp }));
    if (sp.zone !== 'battlefield') return;
    const tok = G.copyAsToken(g, sp.iid);
    if (tok) tok.typeLine = String(tok.typeLine || '').replace(/\blegendary\s+/i, '');
  }],
  [/^a guessing game: your best card cast free, or investigate$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (c && G.random() < 0.5) { G.log(g, `${nameOfSrc(ctx)}: the opponent guessed wrong.`); return void castFree(g, c, ctx, defOf); }
    runEffect(g, 'investigate', ctx);
  }],
  [/^destroy the opponent's best creature, its controller a (\d+\/\d+ [a-z ]+? creature) with (\w+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o, x => !stats(x, factsOf(x, defOf)).kw.has('indestructible')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    runEffect(o, `create a ${m[1]} token with ${m[2]}`, { self: ctx.self, defOf, other: g });
  }, (m, ctx) => !!ctx.other],
  [/^the opponent's best nontoken creature becomes a vanilla (\d+)\/(\d+) named (\w+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const c = o && creatures(o, x => !x.token).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!c) return;
    c.becomes = { pt: `${m[1]}/${m[2]}`, types: ['horror'], kw: [], forever: true, loseAll: true };
    c.name = m[3];
    G.log(g, `${nameOfSrc(ctx)}: the opponent's creature became ${m[3]}.`);
  }, (m, ctx) => !!ctx.other],
  [/^your (\w+) fights the creature named (\w+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const mine = creatures(g, c => isA(c, m[1])).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    const foe = o && creatures(o, c => c.name === m[2])[0];
    if (mine && foe) fightOn(gameOf(g, ctx) || g, g, mine, o, foe, defOfCtx(ctx));
  }, (m, ctx) => !!ctx.other],
  [/^twice this creature's power in damage to the opponent's best creature, once$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || me.usedOnce) return;
    me.usedOnce = true;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const n = 2 * Math.max(0, stats(me, factsOf(me, defOf)).pow);
    const c = o && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c && n) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, me.name, defOf, g);
  }, (m, ctx) => !!ctx.self],
  [/^your best time lord regenerates if it dies this turn$/i, (g, m, ctx) => { const c = creatures(g, x => isA(x, 'time lord') || /time lord/i.test(x.typeLine || '')).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) c.regenTL = g.turn; }],
  [/^untap your best other tapped artifact$/i, (g, m, ctx) => { const c = permanents(g).filter(x => x !== ctx.self && x.tapped && isA(x, 'artifact')).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) { c.tapped = false; c.tappedFor = null; } }],
  [/^your next spell this turn has cascade if you control a time lord$/i, g => { if (creatures(g).some(c => /time lord/i.test(c.typeLine || ''))) g.cascadeNext = { turn: g.turn, any: true, instant: true, sorcery: true }; }],
  [/^exile all but the bottom card of the opponent's library$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o) o.zones.library.slice(0, -1).forEach(iid => G.move(o, iid, 'exile')); }, (m, ctx) => !!ctx.other],
  [/^the best legendary permanent card cheaper than this creature's power from your library onto the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const p = ctx.self ? stats(ctx.self, factsOf(ctx.self, defOf)).pow : 0;
    const c = g.zones.library.map(iid => g.cards[iid]).filter(x => /\blegendary\b/i.test(x.typeLine || '') && PERM_TYPES.some(k => isA(x, k)) && cmcOfInst(x, defOf) < p).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (c) G.move(g, c.iid, 'battlefield', { put: true });
    G.shuffle(g);
  }],
  [/^ping the opponent, transforming at (\d+) damage this turn$/i, (g, m, ctx) => {
    const me = ctx.self;
    ctx.hitOpps(1, true);
    if (!me) return;
    me.pings = { turn: g.turn, n: (me.pings && me.pings.turn === g.turn ? me.pings.n : 0) + 1 };
    if (me.pings.n >= Number(m[1]) && !me.flipped) transformNow(g, me, defOfCtx(ctx));
  }, (m, ctx) => !!ctx.hitOpps],
  [/^the opponent gets a burning emblem of (\d+)$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o) o.burnEmblem = (o.burnEmblem || 0) + Number(m[1]); }],
  [/^the opponent's best creature gets -(\d+)\/-0 until your next turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) { pumpBy(c, -Number(m[1]), 0); c.jaceShrink = { turn: g.turn, n: Number(m[1]) }; } }],
  [/^no attack to force$/i, () => {}],
  [/^your best creature gains (\w+) until your next turn, untapped$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) { c.untilNextKw = [...new Set([...(c.untilNextKw || []), m[1].toLowerCase()])]; c.tapped = false; c.tappedFor = null; } }],
  [/^return your best nonlegendary creature card with mana value (\d+|x) from your graveyard to the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = Number(m[1]) || 0;
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(y => G.isCreature(y) && !/\blegendary\b/i.test(y.typeLine || '') && cmcOfInst(y, defOf) === x).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) G.move(g, c.iid, 'battlefield', { put: true });
  }],
  [/^create ([\w ,]+?), a legendary (\d+)\/(\d+) (\w+) (\w+) token$/i, (g, m, ctx) => {
    const tok = G.createToken(g, { id: m[1], name: m[1], typeLine: `Legendary Token Creature — ${m[5]}`, custom: true, pt: `${m[2]}/${m[3]}`, text: '' }, { quiet: true });
    tok.tokenColors = [PRO_COLORS[m[4].toLowerCase()]].filter(Boolean);
  }],
  [/^your six best lands become untapped (\d+)\/(\d+) (\w+) creatures for good$/i, (g, m) => { permanents(g).filter(c => G.isLand(c)).slice(0, 6).forEach(c => { c.tapped = false; c.tappedFor = null; c.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase()], kw: [], forever: true }; }); }],
  [/^loot into the gateway, transforming at five mana values for (\d+) life$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    if (!me) return;
    G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
    const have = new Set(g.zones.exile.map(iid => g.cards[iid]).filter(c => c.exiledWith === me.iid).map(c => cmcOfInst(c, defOf)));
    const c = g.zones.hand.map(iid => g.cards[iid]).sort((a, b) => (have.has(cmcOfInst(a, defOf)) - have.has(cmcOfInst(b, defOf))) || (G.isLand(b) - G.isLand(a)))[0];
    if (!c) return;
    G.move(g, c.iid, 'exile');
    c.exiledWith = me.iid;
    have.add(cmcOfInst(c, defOf));
    if (have.size >= 5 && !me.flipped) { runEffect(g, `you gain ${m[1]} life`, ctx); me.tapped = false; me.tappedFor = null; transformNow(g, me, defOf); }
  }, (m, ctx) => !!ctx.self],
  [/^transform this if that creature has (\w+) or more \+1\/\+1 counters$/i, (g, m, ctx) => { const t = g.lastTarget; const c = t && t.s.cards[t.iid]; if (c && ((c.counters || {})['+1/+1'] || 0) >= toNumber(m[1]) && ctx.self && !ctx.self.flipped) transformNow(g, ctx.self, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self],
  [/^return the creature that died to the battlefield$/i, (g, m, ctx) => { const d = ctx.dead; if (d && g.cards[d.iid] && g.cards[d.iid].zone === 'graveyard') G.move(g, d.iid, 'battlefield', { put: true }); }],
  [/^this card returns transformed$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !g.cards[me.iid]) return; G.move(g, me.iid, 'battlefield', { put: true }); if (!me.flipped) transformNow(g, me, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self],
  [/^the opponent creates (\w+) (\d+\/\d+ [a-z ]+? creature) tokens with (\w+)$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o) runEffect(o, `create ${m[1]} ${m[2]} tokens with ${m[3]}`, { self: ctx.self, defOf: defOfCtx(ctx), other: g }); }],
  [/^transform this if you have (\w+) or more cards in your graveyard$/i, (g, m, ctx) => { if (g.zones.graveyard.length >= toNumber(m[1]) && ctx.self && !ctx.self.flipped) transformNow(g, ctx.self, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self],
  [/^at (\w+) ([\w+/-]+) counters this transforms for (\w+) treasures$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || ((me.counters || {})[m[2].toLowerCase()] || 0) < toNumber(m[1])) return;
    me.counters[m[2].toLowerCase()] = 0;
    transformNow(g, me, defOfCtx(ctx));
    artifactTokens(g, { name: me.name }, toNumber(m[3]), 'treasure');
  }, (m, ctx) => !!ctx.self],
  [/^(\d+) damage to the opponent's best creature it kills, its power off this planeswalker's loyalty$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const n = Number(m[1]);
    const c = o && (creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0] || creatures(o).sort((a, b) => stats(a, factsOf(a, defOf)).pow - stats(b, factsOf(b, defOf)).pow)[0]);
    if (!c) return;
    const p = Math.max(0, stats(c, factsOf(c, defOf)).pow);
    applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g);
    if (ctx.self && p) G.counter(g, ctx.self.iid, 'loyalty', -p);
    if (ctx.self && ((ctx.self.counters || {}).loyalty || 0) <= 2 && !ctx.self.flipped && (ctx.self.counters || {}).loyalty > 0) transformNow(g, ctx.self, defOf); // "When Garruk has two or fewer loyalty counters on him, transform him."
  }, (m, ctx) => !!ctx.other],
  [/^trade spare lands from your hand, drawing one more$/i, (g, m, ctx) => {
    const lands = permanents(g).filter(c => G.isLand(c)).length;
    const spare = lands >= 5 ? g.zones.hand.filter(iid => G.isLand(g.cards[iid])) : [];
    spare.forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    G.drawCards(g, spare.length + 1, isOpps(gameOf(g, ctx) || g, g));
  }],
  [/^exile the best creature card from the opponent's hand while this stays$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const c = o && o.zones.hand.map(iid => o.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0];
    if (!c) return;
    G.move(o, c.iid, 'exile');
    c.exiledWith = ctx.self.iid;
    c.exiledBySide = roleOf(g);
    c.valkiHold = true;
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  [/^become a copy of the card exiled with this with mana value (\d+|x)$/i, (g, m, ctx) => {
    const me = ctx.self;
    const o = otherOf(g, ctx);
    const x = Number(m[1]) || 0;
    const c = [g, o].filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => t.cards[iid])).find(y => y.exiledWith === me.iid && cmcOfInst(y, defOfCtx(ctx)) === x);
    if (!c || !me) return;
    me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null };
    me.id = c.id;
    me.name = c.name;
    me.typeLine = front(c.typeLine);
    if (me.bot) me.bot = facts(defOfCtx(ctx)(c.id) || { typeLine: me.typeLine });
    G.log(g, `${me.original.name} became a copy of ${c.name}.`);
  }, (m, ctx) => !!ctx.self],
  [/^exile the top card of each library for you to play$/i, (g, m, ctx) => {
    const top = g.zones.library[0];
    if (top) { G.move(g, top, 'exile'); g.cards[top].playable = { forever: true, anyMana: true }; }
    stealTop(g, otherOf(g, ctx), 1, { forever: true, anyMana: true });
  }],
  [/^cosima stays$/i, () => {}],
  [/^steal the lands among the top (\d+) cards of the opponent's library$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return;
    const ids = o.zones.library.slice(0, Number(m[1]));
    ids.forEach(iid => G.move(o, iid, 'exile'));
    ids.filter(iid => G.isLand(o.cards[iid])).forEach(iid => { const c = takeCard(o, iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); c.playable = { forever: true }; });
  }, (m, ctx) => !!ctx.other],
  [/^cast the next nonlegendary nonland card with mana value (\d+) or less from your library for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const k = g.zones.library.findIndex(iid => { const c = g.cards[iid]; return !G.isLand(c) && !/\blegendary\b/i.test(c.typeLine || '') && cmcOfInst(c, defOf) <= Number(m[1]); });
    const shown = k < 0 ? g.zones.library.slice() : g.zones.library.slice(0, k);
    const hit = k < 0 ? null : g.cards[g.zones.library[k]];
    G.shuffleArray(shown).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (hit) castFree(g, hit, ctx, defOf);
  }],
  [/^a \+1\/\+1 counter on each of your creatures that entered this turn$/i, g => { creatures(g, c => c.enteredTurn === g.turn).forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true })); }],
  [/^a \+1\/\+1 counter and (\d+) damage on the right creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const n = Number(m[1]);
    const foe = o && creatures(o, c => stats(c, factsOf(c, defOf)).tou + 1 - (c.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    const mine = !foe && creatures(g, c => c !== ctx.self && stats(c, factsOf(c, defOf)).tou + 1 - (c.damageTaken || 0) > n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    const t = foe ? o : g;
    const c = foe || mine;
    if (!c) return;
    G.counter(t, c.iid, '+1/+1', 1, { effect: true });
    applyTarget(gameOf(g, ctx) || g, t, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g);
  }],
  [/^loot, two cards for a creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.hand.map(iid => g.cards[iid]).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0];
    if (!c) return;
    G.move(g, c.iid, 'graveyard');
    discardWatch(g, c, defOf, gameOf(g, ctx));
    G.drawCards(g, G.isCreature(c) ? 2 : 1, isOpps(gameOf(g, ctx) || g, g));
  }],
  [/^your best creature card from your graveyard returns with haste until your next upkeep$/i, (g, m, ctx) => {
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!c) return;
    G.move(g, c.iid, 'battlefield', { put: true });
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] };
    g.upkeepExile = [...(g.upkeepExile || []), c.iid];
  }],
  [/^your creatures enter with an extra counter until your next turn$/i, g => { g.arlinnTurn = g.turn; }],
  [/^your best other (\w+) or (\w+) fights the opponent's best creature it can kill$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const mine = creatures(g, c => c !== ctx.self && (isA(c, m[1]) || isA(c, m[2]))).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0];
    if (!mine || !o) return;
    const p = Math.max(0, stats(mine, factsOf(mine, defOf)).pow);
    const foe = creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= p && !stats(x, factsOf(x, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (foe) fightOn(gameOf(g, ctx) || g, g, mine, o, foe, defOf);
  }, (m, ctx) => !!ctx.other],
  // ---- Colorless artifacts and spells (settleNear) ----
  [/^nothing happens here$/i, (g, m, ctx) => G.log(g, `${nameOfSrc(ctx)}: not applied here, so nothing happens.`)], // (colorless spells not applied)
  // White sorceries: Armageddon, Ravages of War; Providence; Revival // Revenge; Ravnica at War
  [/^destroy all lands$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => G.isLand(c) && !stats(c, factsOf(c, defOfCtx(ctx))).kw.has('indestructible')).forEach(c => G.move(t, c.iid, 'graveyard'))); }],
  [/^your life total becomes (\d+)$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || g; const who = isOpps(game, g) ? 'opp' : 'you'; addLife(game, who, Number(m[1]) - lifeOf(game, who)); }],
  [/^the opponent's strongest creature hurts itself$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (c) c.damageTaken = (c.damageTaken || 0) + Math.max(0, stats(c, factsOf(c, defOf)).pow); }],
  [/^double your life total$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || g; const who = isOpps(game, g) ? 'opp' : 'you'; addLife(game, who, Math.max(0, lifeOf(game, who))); }],
  [/^exile all multicolored permanents$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => (factsOf(c, defOf).colors || []).length > 1).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'exile'))); }],
  [/^grave birthing$/i, (g, m, ctx) => { runEffect(g, "exile up to one cards from the opponent's graveyard", ctx); return runEffect(g, 'create a 1/1 colorless eldrazi scion creature token with "sacrifice this token: add {c}."', ctx); }],
  [/^grip of desolation$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; const l = permanents(o).filter(G.isLand).sort((a, b) => isA(a, 'basic') - isA(b, 'basic'))[0]; [c, l].filter(Boolean).forEach(x => G.move(o, x.iid, x.commander ? 'command' : 'exile')); }],
  [/^transgress the mind$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = o.zones.hand.map(iid => o.cards[iid]).filter(x => cmcOfInst(x, defOf) >= 3).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(o, c.iid, 'exile'); }],
  [/^witness the end$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => (G.isLand(a) - G.isLand(b)) || cmcOfInst(a, defOf) - cmcOfInst(b, defOf)).slice(0, 2).forEach(c => G.move(o, c.iid, 'exile')); return runEffect(g, 'each opponent loses 2 life', ctx); }], // (their cheapest two)
  [/^serpentine spike$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const list = creatures(o).sort((a, b) => stats(a, factsOf(a, defOf)).tou - stats(b, factsOf(b, defOf)).tou).slice(0, 3); [2, 3, 4].forEach((n, i) => { const c = list[i]; if (c) c.damageTaken = (c.damageTaken || 0) + n; }); }],
  [/^crumble to dust$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const l = permanents(o).find(c => G.isLand(c) && !isA(c, 'basic')); if (!l) return; const name = l.name; ['battlefield', 'graveyard', 'hand', 'library'].forEach(z => o.zones[z].filter(iid => o.cards[iid].name === name).forEach(iid => G.move(o, iid, 'exile'))); G.shuffle(o); }],
  [/^move a \+1\/\+1 counter from this onto your best creature$/i, (g, m, ctx) => { const me = ctx.self; const c = creatures(g, x => x !== me).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!me || !c || !((me.counters || {})['+1/+1'] > 0)) return; G.counter(g, me.iid, '+1/+1', -1); G.counter(g, c.iid, '+1/+1', 1, { effect: true }); }],
  [/^double your best attacker's power$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = creatures(g, x => x.attacking).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (c) pumpBy(c, Math.max(0, stats(c, factsOf(c, defOf)).pow), 0); }],
  [/^this artifact makes (.+?)( per counter)?$/i, (g, m, ctx) => {
    g.pool = g.pool || {};
    const add = (k, n = 1) => { g.pool[k] = (g.pool[k] || 0) + n; };
    const w = m[1].toLowerCase();
    if (/per powerstone shard/.test(w)) return add('C', permanents(g).filter(c => c.name === 'Powerstone Shard').length);
    if (m[2]) { const me = ctx.self; const n = me ? ((me.counters || {}).charge || 0) : 0; if (me && n) me.counters.charge = 0; return add(w.replace(/[{}]/g, '').toUpperCase(), 1 + n); } // the Batteries (all counters)
    if (/^(\{[wubrgc]\})+$/.test(w)) return (w.match(/[wubrgc]/g) || []).forEach(k => add(k.toUpperCase()));
    const n = /three/.test(w) ? 3 : /two/.test(w) ? 2 : 1;
    if (/different colors/.test(w)) { const k = neededColor(g); add(k); add(['W', 'U', 'B', 'R', 'G'].find(x => x !== k)); return; }
    add(neededColor(g), n); // (the color your hand needs most)
  }],
  [/^each opponent loses a life per tapped creature you control$/i, (g, m, ctx) => { const n = creatures(g, c => c.tapped).length; if (n) return runEffect(g, `each opponent loses ${n} life`, ctx); }],
  [/^double your mana$/i, g => { Object.keys(g.pool || {}).forEach(k => { g.pool[k] *= 2; }); }],
  [/^this artifact deals 2 damage to the land's controller$/i, (g, m, ctx) => { const t = ctx.landTable || g; if (t === g) return runEffect(g, 'you lose 2 life', ctx); return runEffect(g, 'each opponent loses 2 life', ctx); }], // Ankh of Mishra (yours only here)
  [/^introduction to annihilation$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.move(o, c.iid, c.commander ? 'command' : 'exile'); G.drawCards(o, 1, true); }],
  [/^abstruse appropriation$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = permanents(o).filter(x => !G.isLand(x) && !x.token && !x.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; const t = takeCard(o, c.iid, g, 'exile', { defOf }); t.playable = { forever: true, anyMana: true }; }],
  [/^aether vial$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? ((me.counters || {}).charge || 0) : 0; const defOf = defOfCtx(ctx); const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && cmcOfInst(x, defOf) === n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(g, c.iid, 'battlefield', { put: true }); }],
  [/^iron maiden$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const n = o && o.zones ? o.zones.hand.length - 4 : 0; if (n > 0) return runEffect(g, `this artifact deals ${n} damage to each opponent`, ctx); }],
  [/^charbelcher$/i, (g, m, ctx) => { let n = 0; let land = null; const seen = []; while (g.zones.library.length) { const c = g.cards[g.zones.library[0]]; G.move(g, c.iid, 'exile'); seen.push(c); if (G.isLand(c)) { land = c; break; } n++; } if (land && isA(land, 'mountain')) n *= 2; seen.forEach(c => { G.move(g, c.iid, 'library'); const L = g.zones.library; L.splice(L.indexOf(c.iid), 1); L.push(c.iid); }); if (n) return runEffect(g, `this artifact deals ${n} damage to each opponent`, ctx); }], // Goblin Charbelcher (at the opponent)
  [/^blink your best creature until the end step$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.flickerTillEnd(g, [c.iid], ctx); }], // Voyager Staff (your own)
  // ---- Colorless artifact creatures (settleNear) ----
  [/^this creature makes one of any color$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.madeTurn === g.turn && /once each turn/i.test(oracleText(me, defOfCtx(ctx)))) return; if (me) me.madeTurn = g.turn; const k = neededColor(g); g.pool = g.pool || {}; g.pool[k] = (g.pool[k] || 0) + 1; G.log(g, `Added {${k}}.`); }],
  [/^this creature makes ((?:\{[wubrgc]\})+)$/i, (g, m) => { g.pool = g.pool || {}; (m[1].match(/[wubrgc]/gi) || []).forEach(k => { k = k.toUpperCase(); g.pool[k] = (g.pool[k] || 0) + 1; }); }],
  [/^diamond lion pays out$/i, g => { [...g.zones.hand].forEach(iid => G.move(g, iid, 'graveyard')); const k = neededColor(g); g.pool = g.pool || {}; g.pool[k] = (g.pool[k] || 0) + 3; }],
  [/^metalworker reveals artifacts$/i, g => { const n = g.zones.hand.filter(iid => isA(g.cards[iid], 'artifact')).length; g.pool = g.pool || {}; g.pool.C = (g.pool.C || 0) + 2 * n; }],
  [/^survey mechan$/i, (g, m, ctx) => { runEffect(g, 'this creature deals 3 damage to each opponent', ctx); G.drawCards(g, 3, isOpps(gameOf(g, ctx) || g, g)); return runEffect(g, 'you gain 3 life', ctx); }],
  [/^leveler destroys$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); G.createToken(o, { custom: true, name: 'Powerstone', typeLine: 'Token Artifact — Powerstone', text: '{T}: Add {C}. This mana can\'t be spent to cast a nonartifact spell.' }); const p = o.cards[o.zones.battlefield[o.zones.battlefield.length - 1]]; if (p) p.tapped = true; }], // Cityscape Leveler
  [/^shuffle colossus back$/i, () => {}],
  [/^karn makes colorless mana$/i, g => { const n = permanents(g).filter(c => isA(c, 'artifact')).length; g.pool = g.pool || {}; g.pool.C = (g.pool.C || 0) + n; }],
  [/^transform this if each player has 10 or less life$/i, (g, m, ctx) => { const game = gameOf(g, ctx); if (!game || game.life > 10 || game.oppLife > 10 || !ctx.self) return; transformNow(g, ctx.self, defOfCtx(ctx)); }],
  [/^move its counters to your best creature$/i, (g, m, ctx) => { const me = ctx.self; const c = creatures(g, x => x !== me).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!me || !c) return; Object.entries(me.counters || {}).forEach(([k, n]) => { if (n > 0) G.counter(g, c.iid, k, n, { effect: true }); }); }],
  [/^exile your library$/i, g => { [...g.zones.library].forEach(iid => G.move(g, iid, 'exile')); }],
  [/^untap your myr$/i, (g, m, ctx) => { creatures(g, c => c !== ctx.self && isA(c, 'myr')).forEach(c => { c.tapped = false; }); }],
  [/^rust elemental feeds$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => x !== ctx.self && isA(x, 'artifact')).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) return void G.move(g, c.iid, 'graveyard'); if (ctx.self) ctx.self.tapped = true; return runEffect(g, 'you lose 4 life', ctx); }],
  [/^each player creates a treasure$/i, (g, m, ctx) => { runEffect(g, 'create a treasure token', ctx); const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) runEffect(o, 'create a treasure token', { defOf: defOfCtx(ctx) }); }],
  [/^dreadnought feeds$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const defOf = defOfCtx(ctx); const others = creatures(g, c => c !== me).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow); let sum = 0; const pick = []; for (const c of others) { if (sum >= 12) break; pick.push(c); sum += stats(c, factsOf(c, defOf)).pow; } if (sum >= 12) pick.forEach(c => G.move(g, c.iid, c.commander ? 'command' : 'graveyard')); else G.move(g, me.iid, 'graveyard'); }],
  [/^draco upkeep$/i, (g, m, ctx) => { const types = ['plains', 'island', 'swamp', 'mountain', 'forest'].filter(t => permanents(g).some(c => G.isLand(c) && isA(c, t))).length; const cost = `{${Math.max(0, 10 - 2 * types)}}`; if (cost !== '{0}' && !affordable(g, cost, 0)) { if (ctx.self) G.move(g, ctx.self.iid, 'graveyard'); return; } if (cost !== '{0}') G.autoPay(g, cost); }],
  [/^mole counters$/i, (g, m, ctx) => { if (ctx.self) G.counter(g, ctx.self.iid, '+1/+1', 1, { effect: true }); const c = creatures(g, x => x.commander)[0]; if (c) G.counter(g, c.iid, '+1/+1', 1, { effect: true }); }],
  [/^argentum masticore upkeep$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const card = g.zones.hand.map(iid => g.cards[iid]).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!card) { if (ctx.self) G.move(g, ctx.self.iid, 'graveyard'); return; } G.move(g, card.iid, 'graveyard'); const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const t = permanents(o).filter(x => !G.isLand(x) && cmcOfInst(x, defOf) <= cmcOfInst(card, defOf)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (t) G.move(o, t.iid, t.commander ? 'command' : 'graveyard'); }], // (discards your costliest card)
  [/^each player creates a tapped powerstone$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); [g, o].filter(t => t && t.zones).forEach(t => { const before = new Set(t.zones.battlefield); G.createToken(t, { custom: true, name: 'Powerstone', typeLine: 'Token Artifact — Powerstone', text: '{T}: Add {C}.' }); t.zones.battlefield.filter(iid => !before.has(iid)).forEach(iid => { t.cards[iid].tapped = true; }); }); }],
  [/^skitterfang oil$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !((me.counters || {}).oil > 0)) return; const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; G.counter(g, me.iid, 'oil', -1); c.pump = { pow: 0, tou: 0, ...c.pump }; c.pump.kw = [...new Set([...(c.pump.kw || []), 'flying'])]; }],
  [/^treasure keeper$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const seen = []; while (g.zones.library.length) { const c = g.cards[g.zones.library[0]]; G.move(g, c.iid, 'exile'); if (!G.isLand(c) && cmcOfInst(c, defOf) <= 3) { castFree(g, c, ctx, defOf); break; } seen.push(c); } seen.forEach(c => { G.move(g, c.iid, 'library'); const L = g.zones.library; L.splice(L.indexOf(c.iid), 1); L.push(c.iid); }); }],
  [/^an infect creature card from your graveyard to your hand$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).find(x => G.isCreature(x) && /\binfect\b/i.test(oracleText(x, defOfCtx(ctx)))); if (c) G.move(g, c.iid, 'hand'); }],
  [/^counters on your modular creatures$/i, (g, m, ctx) => { creatures(g, c => /^modular\b/im.test(oracleText(c, defOfCtx(ctx)))).forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true })); }],
  [/^exile your top card face down with this$/i, (g, m, ctx) => { const iid = g.zones.library[0]; if (!iid || !ctx.self) return; G.move(g, iid, 'exile'); g.cards[iid].faceDown = true; g.cards[iid].exiledWith = ctx.self.iid; }],
  [/^cards exiled with this to your hand$/i, (g, m, ctx) => { g.zones.exile.filter(iid => ctx.self && g.cards[iid].exiledWith === ctx.self.iid).forEach(iid => { g.cards[iid].faceDown = false; G.move(g, iid, 'hand'); }); }],
  [/^steal a \+1\/\+1 counter$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const c = o && o.zones ? creatures(o, x => ((x.counters || {})['+1/+1'] || 0) > 0)[0] : null; if (!c || !ctx.self) return; G.counter(o, c.iid, '+1/+1', -1); G.counter(g, ctx.self.iid, '+1/+1', 1, { effect: true }); }],
  [/^clone shell hides a creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const top = g.zones.library.slice(0, 4).map(iid => g.cards[iid]); const pick = top.filter(c => G.isCreature(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0] || top[0]; if (!pick || !ctx.self) return; G.move(g, pick.iid, 'exile'); pick.faceDown = true; pick.exiledWith = ctx.self.iid; top.filter(c => c !== pick).forEach(c => { const L = g.zones.library; L.splice(L.indexOf(c.iid), 1); L.push(c.iid); }); }],
  [/^the hidden creature comes out$/i, (g, m, ctx) => { const c = g.zones.exile.map(iid => g.cards[iid]).find(x => ctx.self && x.exiledWith === ctx.self.iid); if (!c) return; c.faceDown = false; if (G.isCreature(c)) G.move(g, c.iid, 'battlefield', { put: true }); }],
  [/^copy your best token for \{1\}$/i, (g, m, ctx) => { const c = permanents(g).filter(x => x.token && x.name !== 'Dutiful Replicator').sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c || !affordable(g, '{1}', 0)) return; G.autoPay(g, '{1}'); G.copyAsToken(g, c.iid); }],
  [/^exile their best nonland permanent$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = permanents(o).filter(x => !G.isLand(x) && colorsOfInst(x, defOf).length !== 2).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, 'exile'); }],
  [/^brass herald$/i, (g, m, ctx) => { const type = ctx.self && ctx.self.chosenType; const top = g.zones.library.slice(0, 4).map(iid => g.cards[iid]); top.forEach(c => { if (type && G.isCreature(c) && isA(c, type)) G.move(g, c.iid, 'hand'); else { const L = g.zones.library; L.splice(L.indexOf(c.iid), 1); L.push(c.iid); } }); }],
  [/^a permanent card from your graveyard to your hand$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => isPermanentCard(x) && x !== ctx.self).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(g, c.iid, 'hand'); }], // Salvager of Ruin (any permanent card)
  [/^draw a card if this has power (\d+)$/i, (g, m, ctx) => { if (ctx.self && stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx))).pow >= Number(m[1])) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^living brain animates$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => isA(x, 'artifact') && !isA(x, 'equipment') && !G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; c.becomes = { pt: '3/3', types: ['artifact'], kw: [], turn: g.turn }; c.tapped = false; }],
  [/^spread -1\/-1 counters$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); [g, o].filter(t => t && t.zones).forEach(t => creatures(t, c => ((c.counters || {})['-1/-1'] || 0) > 0).forEach(c => G.counter(t, c.iid, '-1/-1', 1))); }],
  [/^arcane proxy$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !me.wasCast) return; const defOf = defOfCtx(ctx); const p = stats(me, factsOf(me, defOf)).pow; const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || '')) && cmcOfInst(x, defOf) <= p).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { castFree(g, c, ctx, defOf); c.exileAfter = true; } }], // (the card itself, then exiled)
  [/^hydra spits$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !((me.counters || {})['+1/+1'] > 0)) return; G.counter(g, me.iid, '+1/+1', -1); return runEffect(g, 'this creature deals 1 damage to any target', ctx); }],
  [/^return this card transformed$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'graveyard') return; G.move(g, me.iid, 'battlefield', { put: true }); transformNow(g, me, defOfCtx(ctx)); }], // Harvest Hand
  [/^an equipment from your graveyard onto this$/i, (g, m, ctx) => { const me = ctx.self; const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => isA(x, 'equipment')).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!me || !c) return; G.move(g, c.iid, 'battlefield', { put: true }); G.attach(g, c.iid, me.iid, attachBonus(oracleText(c, defOfCtx(ctx)))); }],
  [/^woodcaller wakes a land$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !me.wasCast) return; const l = permanents(g).filter(c => G.isLand(c) && !G.isCreature(c)).sort((a, b) => b.tapped - a.tapped)[0]; if (!l) return; const st0 = stats(me, factsOf(me, defOfCtx(ctx))); l.tapped = false; l.becomes = { pt: `${st0.pow}/${st0.tou}`, types: ['treefolk'], kw: ['haste'], forever: true }; }],
  [/^biskelion trades counters$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones || !ctx.self) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => stats(a, factsOf(a, defOf)).tou - stats(b, factsOf(b, defOf)).tou)[0]; if (!c) return; G.counter(g, ctx.self.iid, '-1/-1', 1); G.counter(o, c.iid, '-1/-1', 1); }],
  [/^myr servitors return$/i, g => { g.zones.graveyard.filter(iid => g.cards[iid].name === 'Myr Servitor').forEach(iid => G.move(g, iid, 'battlefield', { put: true })); }],
  [/^the opponent's graveyard is cut to two$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const keep = o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 2); o.zones.graveyard.filter(iid => !keep.some(c => c.iid === iid)).forEach(iid => G.move(o, iid, 'exile')); }],
  [/^victor mancha$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; G.move(g, c.iid, 'exile'); c.playable = { forever: true }; }], // (playable for good)
  [/^untap all creatures your opponents control$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) creatures(o).forEach(c => { c.tapped = false; }); }],
  [/^each opponent sacrifices a nonland permanent$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = permanents(o).filter(x => !G.isLand(x) && !cantSac(x, defOf)).sort((a, b) => (b.token - a.token) || worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) { G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); G.log(g, `${nameOfSrc(ctx)}: the opponent sacrificed ${c.name}.`); } }], // The Grim Captain (their worst one)
  [/^chrome replicator$/i, (g, m, ctx) => { const names = permanents(g).filter(c => !c.token && !G.isLand(c)).map(c => c.name); if (names.some((n, i) => names.indexOf(n) !== i)) return runEffect(g, 'create a 4/4 colorless construct artifact creature token', ctx); }],
  [/^search your library for an assembly-?worker$/i, g => { const c = g.zones.library.map(iid => g.cards[iid]).find(x => G.isCreature(x) && isA(x, 'assembly-worker')); if (c) { G.move(g, c.iid, 'hand'); G.shuffle(g); } }],
  [/^rackling$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const n = o && o.zones ? 3 - o.zones.hand.length : 0; if (n > 0) return runEffect(g, `this creature deals ${n} damage to each opponent`, ctx); }],
  [/^the opponent's best graveyard card to the bottom$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { G.move(o, c.iid, 'library'); const L = o.zones.library; L.splice(L.indexOf(c.iid), 1); L.push(c.iid); } }],
  [/^pay \{3\} or tap this$/i, (g, m, ctx) => { if (affordable(g, '{3}', 0)) G.autoPay(g, '{3}'); else if (ctx.self) ctx.self.tapped = true; }],
  [/^war machine upkeep$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.hand.map(iid => g.cards[iid]).sort((a, b) => (G.isLand(b) - G.isLand(a)) || cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; if (c && g.zones.hand.length > 1) return void G.move(g, c.iid, 'graveyard'); if (ctx.self) ctx.self.tapped = true; return runEffect(g, 'you lose 3 life', ctx); }],
  [/^gemini twin$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const st0 = stats(me, factsOf(me, defOfCtx(ctx))); const before = new Set(g.zones.battlefield); G.createToken(g, { custom: true, name: 'Twin', typeLine: 'Token Artifact Creature — Construct', pt: `${st0.pow}/${st0.tou}`, text: '' }); g.zones.battlefield.filter(iid => !before.has(iid)).forEach(iid => { g.cards[iid].attacking = true; g.cards[iid].tapped = true; const game = gameOf(g, ctx); if (game) atNextEnd(game, g, { sacrifice: iid, name: 'Twin' }); }); }],
  [/^tezzeret drain$/i, (g, m, ctx) => runEffect(g, `each opponent loses ${permanents(g).some(c => isPlaneswalker(c) && /tezzeret/i.test(c.name)) ? 3 : 1} life`, ctx)],
  [/^pattern matcher$/i, g => { const names = new Set(creatures(g).map(c => c.name)); const c = g.zones.library.map(iid => g.cards[iid]).find(x => names.has(x.name)); if (c) { G.move(g, c.iid, 'hand'); G.shuffle(g); } }],
  [/^shuffle their best creature into their library$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = permanents(o).filter(x => G.isCreature(x) || isPlaneswalker(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { G.move(o, c.iid, c.commander ? 'command' : 'library'); G.shuffle(o); } }],
  [/^sacrifice your worst colored permanent$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => colorsOfInst(x, defOf).length).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(g, c.iid, c.commander ? 'command' : 'graveyard'); }],
  [/^battlewagon$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const c = creatures(g, x => x !== me && !x.tapped).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (!me || !c) return; c.tapped = true; pumpBy(me, Math.max(0, stats(c, factsOf(c, defOf)).pow), 0); }], // (the tap cost paid here)
  [/^junk golem upkeep$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; if (((me.counters || {})['+1/+1'] || 0) > 0) G.counter(g, me.iid, '+1/+1', -1); else G.move(g, me.iid, 'graveyard'); }],
  [/^feed a chimera (\w+(?: \w+)?)$/i, (g, m, ctx) => { const c = creatures(g, x => x !== ctx.self && isA(x, 'chimera')).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; G.counter(g, c.iid, '+2/+2', 1, { effect: true }); c.extraKw = [...new Set([...(c.extraKw || []), m[1].toLowerCase()])]; }],
  [/^a random land from your library onto the battlefield tapped$/i, g => { const ids = g.zones.library.filter(iid => G.isLand(g.cards[iid])); if (!ids.length) return; const iid = ids[Math.floor(G.random() * ids.length)]; G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; }],
  // ---- Colorless cards: lands, batch 2 (settleNear) ----
  [/^oasis shields your best creature$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) pumpBy(c, 0, 1); }], // Oasis (as +0/+1 this turn)
  [/^sorrow's path hurts you$/i, (g, m, ctx) => { runEffect(g, 'you lose 2 life', ctx); creatures(g).forEach(c => { c.damageTaken = (c.damageTaken || 0) + 2; }); }],
  [/^this land makes ((?:\{[wubrgc]\})+)$/i, (g, m) => { g.pool = g.pool || {}; (m[1].match(/[wubrgc]/gi) || []).forEach(k => { k = k.toUpperCase(); g.pool[k] = (g.pool[k] || 0) + 1; }); G.log(g, `Added ${m[1].toUpperCase()}.`); }],
  [/^this land makes (\{[wubrg]\})(?: or (\{[wubrg]\}))(?: or (\{[wubrg]\}))?$/i, g => { const k = neededColor(g); g.pool = g.pool || {}; g.pool[k] = (g.pool[k] || 0) + 1; G.log(g, `Added {${k}}.`); }], // (the color your hand needs, from the listed ones — approximate)
  [/^this land makes two of one color$/i, g => { const k = neededColor(g); g.pool = g.pool || {}; g.pool[k] = (g.pool[k] || 0) + 2; }],
  [/^tarnation vista makes mana$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const cols = new Set(permanents(g).map(c => colorsOfInst(c, defOf)).filter(c => c.length === 1).map(c => c[0])); g.pool = g.pool || {}; cols.forEach(k => { g.pool[k] = (g.pool[k] || 0) + 1; }); }],
  [/^magosi takes an extra turn$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !((me.counters || {}).eon > 0)) return G.log(g, 'Magosi: no eon counter.'); G.counter(g, me.iid, 'eon', -1); G.move(g, me.iid, 'hand'); return runEffect(g, 'take an extra turn after this one', ctx); }],
  [/^starnheim sacrifices a creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = creatures(g).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(g, c.iid, c.commander ? 'command' : 'graveyard'); }], // Great Hall of Starnheim (your weakest)
  [/^sacrifice all your lands$/i, g => { permanents(g).filter(G.isLand).forEach(c => G.move(g, c.iid, 'graveyard')); }], // Tomb of Urami
  [/^exile up to (\w+) cards from the opponent's graveyard$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const o = otherOf(g, ctx) || otherTable(g); const t = o && o.zones && o.zones.graveyard.length ? o : g; t.zones.graveyard.map(iid => t.cards[iid]).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, toNumber(m[1]) || 1).forEach(c => G.move(t, c.iid, 'exile')); }],
  [/^eden$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); g.zones.library.slice(0, 2).forEach(iid => G.move(g, iid, 'graveyard')); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => isPermanentCard(x) && !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c || cmcOfInst(c, defOf) < 3 || !ctx.self) return; G.move(g, ctx.self.iid, 'graveyard'); G.move(g, c.iid, 'hand'); G.log(g, `Eden: sacrificed for ${c.name}.`); }], // (for a card worth 3 or more)
  [/^their best attacker deals no combat damage$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o, x => x.attacking).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (!c) return; const p = stats(c, factsOf(c, defOf)).pow; pumpBy(c, -p, 0); G.log(g, `${nameOfSrc(ctx)}: ${c.name} deals no combat damage.`); }], // Kor Haven (its power goes to 0)
  [/^their best creature is (\d+)\/(\d+) this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) c.becomes = { pt: `${m[1]}/${m[2]}`, types: [], kw: [], turn: g.turn }; }], // Restless Vinestalk
  [/^this land animates (\d+)\/(\d+) ([a-z,]+) ([a-z-]+)( forever)?$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; if (m[5] && G.isCreature(me)) return; me.becomes = { pt: `${m[1]}/${m[2]}`, types: m[3].split(','), kw: m[4] === '-' ? [] : [m[4]], ...(m[5] ? { forever: true } : { turn: g.turn }) }; if (/shapeshifter/.test(m[3])) me.changeling = true; G.log(g, `${me.name} is a ${m[1]}/${m[2]} creature${m[5] ? '' : ' until end of turn'}.`); }],
  [/^your best creature makes treasure on hits this turn$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) { c.pump = { pow: 0, tou: 0, ...c.pump }; c.pump.lines = [...(c.pump.lines || []), 'Whenever this creature deals combat damage to a player, create a Treasure token.']; } }],
  [/^golden guardian fights$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = creatures(g, x => x !== ctx.self).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c && ctx.self) fightOn(gameOf(g, ctx) || g, g, ctx.self, g, c, defOf); }], // (your weakest; it doesn't come back transformed)
  [/^this land gets \+2\/\+2 if attacking$/i, (g, m, ctx) => { if (ctx.self && ctx.self.attacking) pumpBy(ctx.self, 2, 2); }],
  [/^top card to hand if (snow|instant or sorcery|mount)$/i, (g, m) => { const top = g.zones.library[0] && g.cards[g.zones.library[0]]; if (!top) return; const ok = /snow/i.test(m[1]) ? /\bsnow\b/i.test(top.typeLine || '') : /mount/i.test(m[1]) ? isA(top, 'mount') : /\b(instant|sorcery)\b/i.test(front(top.typeLine || '')); if (ok) G.move(g, top.iid, 'hand'); }],
  [/^the galleon flips after combat$/i, (g, m, ctx) => { if (ctx.self) ctx.self.flipAfterCombat = true; }], // (endOfCombat)
  [/^return a non-lair land or sacrifice this$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const l = permanents(g).filter(c => G.isLand(c) && c !== me && !isA(c, 'lair')).sort((a, b) => (isA(b, 'basic') - isA(a, 'basic')) || (b.tapped - a.tapped))[0]; if (l) { G.move(g, l.iid, 'hand'); G.log(g, `${me.name}: returned ${l.name}.`); } else { G.move(g, me.iid, 'graveyard'); G.log(g, `${me.name}: no other land, so it was sacrificed.`); } }], // the Lairs
  [/^hall of echoes$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const c = creatures(g, x => x !== me).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!me || !c) return; me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.typeLine = c.typeLine; me.copyUntil = g.turn; G.log(g, `${me.original.name} is a copy of ${c.name} until end of turn.`); }],
  [/^an adventure card from your graveyard to your hand$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).find(x => /\badventure\b/i.test(x.typeLine || '')); if (c) G.move(g, c.iid, 'hand'); }],
  [/^your best creature gains protection from (artifacts)$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) { c.pump = { pow: 0, tou: 0, ...c.pump }; c.pump.kw = [...new Set([...(c.pump.kw || []), `protection from ${m[1]}`])]; } }],
  [/^sequestered stash$/i, (g, m, ctx) => { g.zones.library.slice(0, 5).forEach(iid => G.move(g, iid, 'graveyard')); const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => isA(x, 'artifact')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { G.move(g, c.iid, 'library'); const L = g.zones.library; L.splice(L.indexOf(c.iid), 1); L.unshift(c.iid); } }],
  [/^hostile hostel$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; G.counter(g, me.iid, 'soul', 1); if (((me.counters || {}).soul || 0) >= 3) { me.counters.soul = 0; transformNow(g, me, defOfCtx(ctx)); me.tapped = false; } }],
  [/^creeping inn drains$/i, (g, m, ctx) => { const me = ctx.self; const c = g.zones.graveyard.map(iid => g.cards[iid]).find(x => G.isCreature(x)); if (!me || !c) return; G.move(g, c.iid, 'exile'); c.exiledWith = me.iid; const n = g.zones.exile.filter(iid => g.cards[iid].exiledWith === me.iid && G.isCreature(g.cards[iid])).length; runEffect(g, `each opponent loses ${n} life`, ctx); return runEffect(g, `you gain ${n} life`, ctx); }],
  [/^fertile thicket$/i, g => { const top = g.zones.library.slice(0, 5); const b = top.find(iid => /\bbasic\b/i.test(g.cards[iid].typeLine || '') && G.isLand(g.cards[iid])); const L = g.zones.library; top.forEach(iid => L.splice(L.indexOf(iid), 1)); if (b) L.unshift(b); top.filter(iid => iid !== b).forEach(iid => L.push(iid)); }],
  [/^northampton farm$/i, (g, m, ctx) => { const me = ctx.self; const ex = g.zones.exile.map(iid => g.cards[iid]).filter(c => !c.owner && !c.faceDown && (c.exiledWith === (me && me.iid) || G.isCreature(c))); const defOf = defOfCtx(ctx); const best = ex.filter(c => G.isCreature(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (best) G.move(g, best.iid, 'battlefield', { put: true }); ex.filter(c => c !== best && c.exiledWith === (me && me.iid)).forEach(c => G.move(g, c.iid, 'hand')); }], // (your best exiled creature)
  [/^return this land to your hand$/i, (g, m, ctx) => { if (ctx.self && ctx.self.zone === 'battlefield') G.move(g, ctx.self.iid, 'hand'); }], // Thawing Glaciers
  [/^if (\w+) other (\w+?)s: (.+)$/i, (g, m, ctx) => { const n = permanents(g).filter(c => G.isLand(c) && isA(c, m[2])).length - 1; if (n < (toNumber(m[1]) || 0)) return; return runEffect(g, m[3], ctx); }], // Roiling Canopy
  [/^stardew valley$/i, (g, m, ctx) => { G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => x !== ctx.self && !x.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (o && o.zones && c) gainControl(g, c.iid, o, defOf); }], // (your least valuable permanent goes)
  [/^play the hidden card if (a library has twenty or fewer cards in it|each player has no cards in hand)$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const ok = /library/i.test(m[1]) ? [g, o].some(t => t && t.zones && t.zones.library.length <= 20) : [g, o].every(t => !t || !t.zones || !t.zones.hand.length); if (!ok) return G.log(g, `${nameOfSrc(ctx)}: the condition isn't met.`); const c = g.zones.exile.map(iid => g.cards[iid]).find(x => x.exiledWith === (ctx.self && ctx.self.iid)); if (!c) return; if (G.isLand(c)) G.move(g, c.iid, 'battlefield', { put: true }); else castFree(g, c, ctx, defOfCtx(ctx)); }],
  [/^a storage counter if this land is tapped$/i, (g, m, ctx) => { if (ctx.self && ctx.self.tapped) G.counter(g, ctx.self.iid, 'storage', 1); }],
  [/^forsaken city wakes$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !me.tapped || g.zones.hand.length < 2) return; const defOf = defOfCtx(ctx); const c = g.zones.hand.map(iid => g.cards[iid]).sort((a, b) => (G.isLand(b) - G.isLand(a)) || cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; G.move(g, c.iid, 'exile'); me.tapped = false; }],
  [/^their best flier has base power 0$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o, x => stats(x, factsOf(x, defOf)).kw.has('flying')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) c.becomes = { pt: `0/${num(factsOf(c, defOf).toughness)}`, types: [], kw: [], turn: g.turn }; }],
  [/^gain 1 life with three or fewer lands$/i, (g, m, ctx) => { if (permanents(g).filter(G.isLand).length <= 3) return runEffect(g, 'you gain 1 life', ctx); }],
  [/^remove a depletion counter from this land now$/i, (g, m, ctx) => { const me = ctx.self; if (me && ((me.counters || {}).depletion || 0) > 0) G.counter(g, me.iid, 'depletion', -1); }],
  [/^the opponent exiles their bottom card$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones && o.zones.library.length) G.move(o, o.zones.library[o.zones.library.length - 1], 'exile'); }],
  [/^a card exiled with this land to your hand$/i, (g, m, ctx) => { const c = g.zones.exile.map(iid => g.cards[iid]).find(x => x.exiledWith === (ctx.self && ctx.self.iid)); if (c) G.move(g, c.iid, 'hand'); }],
  [/^you fetch a land with a basic type$/i, (g, m, ctx) => { const c = g.zones.library.map(iid => g.cards[iid]).find(x => G.isLand(x) && /\b(plains|island|swamp|mountain|forest)\b/i.test(x.typeLine || '')); if (c) { G.move(g, c.iid, 'battlefield', { put: true }); G.shuffle(g); } }], // Potential Horizon
  // ---- Colorless cards: Equipment and Eldrazi (settleNear) ----
  [/^hearth and home$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = creatures(g, x => !x.token && !x.commander).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { G.move(g, c.iid, 'exile'); G.move(g, c.iid, 'battlefield', { put: true }); } return runEffect(g, 'search your library for a basic land card, put it onto the battlefield, then shuffle', ctx); }], // Sword of Hearth and Home (your costliest creature blinks)
  [/^forge and frontier$/i, (g, m, ctx) => { runEffect(g, 'exile the top two cards of your library. you may play them this turn', ctx); g.extraLands = (g.extraLands || 0) + 1; }],
  [/^war and peace$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const n = o && o.zones ? o.zones.hand.length : 0; if (n) runEffect(g, `each opponent loses ${n} life`, ctx); if (g.zones.hand.length) runEffect(g, `you gain ${g.zones.hand.length} life`, ctx); }], // (as life loss)
  [/^once and future$/i, (g, m, ctx) => { runEffect(g, 'surveil 2', ctx); const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || '')) && cmcOfInst(x, defOf) <= 2).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { castFree(g, c, ctx, defOf); c.exileAfter = true; } }], // Sword of Once and Future
  [/^cast (a spell|an instant or sorcery) from your hand up to the equipped creature's power for free$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const eq = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; const n = eq ? stats(eq, factsOf(eq, defOf)).pow : 0; const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => !G.isLand(x) && cmcOfInst(x, defOf) <= n && (/spell/i.test(m[1]) || /\b(instant|sorcery)\b/i.test(front(x.typeLine || '')))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) castFree(g, c, ctx, defOf); }], // Buster Sword, Glamdring (the creature's power for the damage)
  [/^equipped creature pumps ([+-]\d+) ([+-]\d+)(?: ([a-z ]+))?$/i, (g, m, ctx) => { const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; if (!c) return; pumpBy(c, Number(m[1]), Number(m[2])); if (m[3]) c.pump.kw = [...new Set([...(c.pump.kw || []), ...kwWords(m[3])])]; }],
  [/^equipped creature gets a \+1\/\+1 counter$/i, (g, m, ctx) => { const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; if (c) G.counter(g, c.iid, '+1/+1', 1, { effect: true }); }],
  [/^equipped creature untaps$/i, (g, m, ctx) => { const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; if (c) c.tapped = false; }],
  [/^equipped creature regenerates$/i, (g, m, ctx) => { const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; if (c) return runEffect(g, 'regenerate this creature', { ...ctx, self: c }); }],
  [/^anduril counters$/i, (g, m, ctx) => { const n = g.citysBlessing ? 2 : 1; creatures(g).forEach(c => G.counter(g, c.iid, '+1/+1', n, { effect: true })); }],
  [/^anduril spirits$/i, (g, m, ctx) => { const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; return runEffect(g, c && isA(c, 'legendary') ? 'create two 1/1 white spirit creature tokens with flying that are tapped and attacking' : 'create two tapped 1/1 white spirit creature tokens with flying', ctx); }],
  [/^mjolnir strikes$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o, x => !x.tapped).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { c.tapped = true; G.counter(o, c.iid, 'stun', 1); } const n = creatures(o, x => x.tapped).length; if (n) return runEffect(g, `each opponent loses ${n} life`, ctx); }], // Mjölnir (as life loss)
  [/^a treasure for each creature of your most common type$/i, (g, m, ctx) => { const type = bestOwnType(creatures(g), defOfCtx(ctx)); const n = type ? creatures(g, c => isA(c, type)).length : 0; for (let i = 0; i < n; i++) runEffect(g, 'create a treasure token', ctx); }], // Orcrist
  [/^worldslayer$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); [g, o].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => c !== ctx.self && !stats(c, factsOf(c, defOfCtx(ctx))).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); }],
  [/^iron man suits up$/i, (g, m, ctx) => { const me = ctx.self; if (!me || G.isCreature(me)) return; const n = permanents(g).filter(c => isA(c, 'artifact')).length; delete me.attachedTo; me.becomes = { pt: `${n}/${n}`, types: ['construct', 'hero', 'artifact'], kw: ['flying'], turn: g.turn }; }],
  [/^trepanation$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; if (!o || !o.zones || !c) return; let n = 0; while (o.zones.library.length) { const top = o.cards[o.zones.library[0]]; n++; G.move(o, top.iid, 'graveyard'); if (G.isLand(top)) break; } pumpBy(c, n, 0); G.log(g, `${nameOfSrc(ctx)}: ${n} cards revealed; ${c.name} gets +${n}/+0.`); }],
  [/^fishing gear$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones || !o.zones.library.length) return; const top = o.cards[o.zones.library[0]]; G.move(o, top.iid, 'exile'); if (isPermanentCard(top)) { const c = takeCard(o, top.iid, g, 'exile', { defOf: defOfCtx(ctx) }); G.move(g, c.iid, 'battlefield', { put: true }); } else G.createToken(g, { custom: true, name: 'Fish', typeLine: 'Token Creature — Fish', pt: '1/1', text: '' }); }],
  [/^vecna pumps by hand$/i, (g, m, ctx) => { const c = (ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]) || creatures(g, x => x.name === 'Vecna')[0]; const n = g.zones.hand.length; if (c && n) pumpBy(c, n, n); }],
  [/^sting hones$/i, (g, m, ctx) => { const me = ctx.self; const o = otherOf(g, ctx) || otherTable(g); if (!me) return; const n = o && o.zones ? creatures(o).length : 0; if (n) G.counter(g, me.iid, 'hone', n, { effect: true }); return runEffect(g, 'attach this to your best creature', ctx); }],
  [/^attach it if cast from your graveyard$/i, (g, m, ctx) => { if (ctx.self && ctx.self.castFrom === 'graveyard') return runEffect(g, 'attach this to your best creature', ctx); }],
  [/^attach this to your best creature( with a counter)?$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const c = creatures(g, x => x !== me).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!me || !c) return; G.attach(g, me.iid, c.iid, attachBonus(oracleText(me, defOf))); if (m[1]) G.counter(g, c.iid, '+1/+1', 1, { effect: true }); }],
  [/^deathrender$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.move(g, c.iid, 'battlefield', { put: true }); if (me && me.zone === 'battlefield') G.attach(g, me.iid, c.iid, attachBonus(oracleText(me, defOf))); }],
  [/^oathkeeper returns a samurai$/i, (g, m, ctx) => { const c = g.lastDied ? g.cards[g.lastDied.iid] || g.lastDied : null; if (c && c.zone === 'graveyard' && isA(c, 'samurai')) G.move(g, c.iid, 'battlefield', { put: true }); }],
  [/^magitek attaches$/i, (g, m, ctx) => { runEffect(g, 'attach this to your best creature', ctx); const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; if (c) { c.pump = { pow: 0, tou: 0, ...c.pump }; c.pump.kw = [...new Set([...(c.pump.kw || []), 'first strike'])]; } }],
  [/^cudgels$/i, (g, m, ctx) => { const me = ctx.self; const c = me && me.attachedTo && g.cards[me.attachedTo]; if (!me || !c) return; me.cudgel = me.cudgel && me.cudgel.turn === g.turn ? { turn: g.turn, n: me.cudgel.n + 1 } : { turn: g.turn, n: 1 }; pumpBy(c, me.cudgel.n, 0); }], // Bronze Cudgels
  [/^haunted plate mail rises$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; delete me.attachedTo; me.becomes = { pt: '4/4', types: ['spirit', 'artifact'], kw: [], turn: g.turn }; }],
  [/^wings of hubris$/i, (g, m, ctx) => { const c = g.lastSacEquipped ? g.cards[g.lastSacEquipped] : null; const t = c || (ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]); if (!t) return; unblockable(t); const game = gameOf(g, ctx); if (game) atNextEnd(game, g, { sacrifice: t.iid, name: t.name }); }],
  [/^saw$/i, (g, m, ctx) => { const c = permanents(g).filter(x => x.token && x !== ctx.self && !(ctx.self && x.iid === ctx.self.attachedTo))[0]; if (!c) return; G.move(g, c.iid, 'graveyard'); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Saw (only a token)
  [/^slab hammer$/i, (g, m, ctx) => { const c = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo]; const l = permanents(g).filter(x => G.isLand(x) && x.tapped).sort((a, b) => isA(b, 'basic') - isA(a, 'basic'))[0]; if (!c || !l || permanents(g).filter(G.isLand).length < 5) return; G.move(g, l.iid, 'hand'); pumpBy(c, 2, 2); }], // (with five or more lands, a tapped one)
  [/^the opponent sacrifices per blood counter$/i, (g, m, ctx) => { const n = (ctx.self && ctx.self.lastBlood) || ((ctx.self && ctx.self.counters) || {}).blood || 0; const game = gameOf(g, ctx); if (n && game && g === game) oppSacrifices(game, n, nameOfSrc(ctx)); }],
  [/^ten mana of one color$/i, g => { const n = {}; g.zones.hand.forEach(iid => (String(g.cards[iid].cost || '').match(/[WUBRG]/g) || []).forEach(k => { n[k] = (n[k] || 0) + 1; })); const k = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'C'; g.pool = g.pool || {}; g.pool[k] = (g.pool[k] || 0) + 10; }],
  [/^kaldra assembles$/i, (g, m, ctx) => { const parts = ['Helm of Kaldra', 'Sword of Kaldra', 'Shield of Kaldra'].map(n => permanents(g).find(c => c.name === n)); if (parts.some(c => !c)) return G.log(g, 'Helm of Kaldra: you need all three Kaldra Equipment.'); const before = new Set(g.zones.battlefield); G.createToken(g, { custom: true, name: 'Kaldra', typeLine: 'Legendary Token Creature — Avatar', pt: '4/4', text: '' }); const k = g.zones.battlefield.filter(iid => !before.has(iid)).map(iid => g.cards[iid])[0]; if (k) parts.forEach(c => G.attach(g, c.iid, k.iid, attachBonus(oracleText(c, defOfCtx(ctx))))); }],
  // Eldrazi
  [/^it ingests$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones && o.zones.library.length) { const top = o.cards[o.zones.library[0]]; G.move(o, top.iid, 'exile'); G.log(g, `${nameOfSrc(ctx)}: ingested ${top.name}.`); } }], // Ingest (the card stays exiled)
  [/^gleam of death$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 6); ids.forEach(iid => G.move(g, iid, /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || '')) ? 'hand' : 'graveyard')); }],
  [/^the opponent exiles their top (\d+)$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; o.zones.library.slice(0, Number(m[1])).forEach(iid => G.move(o, iid, 'exile')); }],
  [/^the opponent exiles the top half of their library$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; o.zones.library.slice(0, Math.ceil(o.zones.library.length / 2)).forEach(iid => G.move(o, iid, 'exile')); }],
  [/^mega flare$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const n = permanents(g).filter(c => c !== ctx.self).reduce((k, c) => k + cmcOfInst(c, defOf), 0); if (n) return runEffect(g, `this creature deals ${n} damage to each opponent`, ctx); }], // Summon: Bahamut
  [/^explore the vastlands$/i, (g, m, ctx) => { const top = g.zones.library.slice(0, 5).map(iid => g.cards[iid]); const land = top.find(G.isLand); const spell = top.find(c => /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))); [land, spell].filter(Boolean).forEach(c => G.move(g, c.iid, 'hand')); top.filter(c => c !== land && c !== spell).forEach(c => { const L = g.zones.library; L.splice(L.indexOf(c.iid), 1); L.push(c.iid); }); return runEffect(g, 'you gain 3 life', ctx); }], // (yours only)
  [/^anticausal vestige$/i, (g, m, ctx) => { G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); const defOf = defOfCtx(ctx); const lands = permanents(g).filter(G.isLand).length; const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => isPermanentCard(x) && !G.isLand(x) && cmcOfInst(x, defOf) <= lands).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { G.move(g, c.iid, 'battlefield', { put: true }); c.tapped = true; } }],
  [/^conduit of ruin$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.library.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && !colorsOfInst(x, defOf).length && cmcOfInst(x, defOf) >= 7).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; G.shuffle(g); const L = g.zones.library; L.splice(L.indexOf(c.iid), 1); L.unshift(c.iid); }],
  [/^gain control of all the opponent's creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; creatures(o).forEach(c => gainControl(o, c.iid, g, defOfCtx(ctx))); }],
  [/^sacrifice all your creatures$/i, (g, m, ctx) => { creatures(g).forEach(c => G.move(g, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : (c.owner ? 'graveyard' : 'graveyard'))); }],
  [/^herigast$/i, (g, m, ctx) => { if (g.zones.hand.length > 3) return; [...g.zones.hand].forEach(iid => G.move(g, iid, 'exile')); G.drawCards(g, 3, isOpps(gameOf(g, ctx) || g, g)); }], // (only with three or fewer cards in hand)
  [/^thief of existence$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const c = permanents(o).filter(x => !G.isCreature(x) && !G.isLand(x) && cmcOfInst(x, defOf) <= 4).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { G.move(o, c.iid, 'exile'); G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}.`); } }],
  [/^process (\d): (.+)$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const n = Number(m[1]); const ids = o && o.zones ? o.zones.exile.filter(iid => !o.cards[iid].exiledWith && !o.cards[iid].faceDown).slice(0, n) : []; if (ids.length < n) return G.log(g, `${nameOfSrc(ctx)}: not enough of the opponent's cards in exile.`); ids.forEach(iid => G.move(o, iid, 'graveyard')); return runEffect(g, m[2], ctx); }], // processors
  [/^mindbender$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const hand = o.zones.hand.map(iid => o.cards[iid]); const a = hand.filter(c => !G.isLand(c) && cmcOfInst(c, defOf) <= 3).sort((x, y) => cmcOfInst(y, defOf) - cmcOfInst(x, defOf))[0]; const b = hand.filter(c => cmcOfInst(c, defOf) >= 4).sort((x, y) => cmcOfInst(y, defOf) - cmcOfInst(x, defOf))[0]; [a, b].filter(Boolean).forEach(c => G.move(o, c.iid, 'graveyard')); G.log(g, `${nameOfSrc(ctx)}: the opponent discarded ${[a, b].filter(Boolean).map(c => c.name).join(' and ') || 'nothing'}.`); }],
  [/^pay \{1\}\{c\} to: (.+)$/i, (g, m, ctx) => { if (!affordable(g, '{1}{C}', 0)) return G.log(g, `${nameOfSrc(ctx)}: couldn't pay {1}{C}.`); G.autoPay(g, '{1}{C}'); return runEffect(g, m[1], ctx); }],
  [/^kozilek compleated$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; addPoison(o, 2); const n = o.zones.hand.length - 2; if (n > 0) { const game = gameOf(g, ctx); if (game && g === game) oppDiscards(game, n, false, nameOfSrc(ctx)); else o.zones.hand.slice(0, n).forEach(iid => G.move(o, iid, 'graveyard')); } }],
  [/^blight a land$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const l = permanents(o).filter(c => G.isLand(c) && !((c.counters || {}).blight)).sort((a, b) => isA(a, 'basic') - isA(b, 'basic'))[0]; if (!l) return; G.counter(o, l.iid, 'blight', 1); l.produces = ['C']; G.log(g, `${nameOfSrc(ctx)}: ${l.name} only taps for {C} now.`); }], // Ultima (abilities other than mana kept)
  [/^mimic the creature that entered$/i, (g, m, ctx) => { const me = ctx.self; const c = g.lastEntered; if (!me || !c || c === me) return; const st = stats(c, factsOf(c, defOfCtx(ctx))); const mine = stats(me, factsOf(me, defOfCtx(ctx))); if (st.pow + st.tou <= mine.pow + mine.tou) return; me.becomes = { pt: `${st.pow}/${st.tou}`, types: [], kw: [], turn: g.turn }; }],
  [/^inverter of truth$/i, g => { [...g.zones.library].forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].faceDown = true; }); [...g.zones.graveyard].forEach(iid => G.move(g, iid, 'library')); G.shuffle(g); }],
  [/^territory culler$/i, (g, m, ctx) => { const top = g.zones.library[0] && g.cards[g.zones.library[0]]; if (!top) return; if (G.isCreature(top)) G.move(g, top.iid, 'hand'); else if (!G.isLand(top)) G.move(g, top.iid, 'graveyard'); }],
  [/^their best creature can't block this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o, x => !x.tapped).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { c.pump = { pow: 0, tou: 0, ...c.pump }; c.pump.kw = [...new Set([...(c.pump.kw || []), "can't block"])]; } }],
  [/^their creatures with more toughness than power can't block$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); creatures(o, c => { const s2 = stats(c, factsOf(c, defOf)); return s2.tou > s2.pow; }).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump }; c.pump.kw = [...new Set([...(c.pump.kw || []), "can't block"])]; }); }],
  [/^each opponent loses 2 life if you control another colorless creature$/i, (g, m, ctx) => { if (creatures(g, c => c !== ctx.self && !colorsOfInst(c, defOfCtx(ctx)).length).length) return runEffect(g, 'each opponent loses 2 life', ctx); }],
  [/^reaver drone$/i, (g, m, ctx) => { if (!creatures(g, c => c !== ctx.self && !colorsOfInst(c, defOfCtx(ctx)).length).length) return runEffect(g, 'you lose 1 life', ctx); }],
  [/^barrage tyrant flings a colorless creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = creatures(g, x => x !== ctx.self && !colorsOfInst(x, defOf).length).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (!c) return; const n = Math.max(0, stats(c, factsOf(c, defOf)).pow); G.move(g, c.iid, c.token ? 'graveyard' : 'graveyard'); if (n) return runEffect(g, `this creature deals ${n} damage to any target`, ctx); }], // your strongest other colorless creature
  [/^dread defiler drains$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => num(factsOf(b, defOf).power) - num(factsOf(a, defOf).power))[0]; if (!c) return; G.move(g, c.iid, 'exile'); const n = num(factsOf(c, defOf).power); if (n) return runEffect(g, `each opponent loses ${n} life`, ctx); }],
  // ---- Colorless cards: lands (settleNear) ----
  [/^valakut: (\w+) other (\w+?)s, (\d+) damage$/i, (g, m, ctx) => { const n = permanents(g).filter(c => G.isLand(c) && isA(c, m[2])).length - 1; if (n < (toNumber(m[1]) || 0)) return G.log(g, `${nameOfSrc(ctx)}: only ${n} other ${m[2]}s.`); return runEffect(g, `this land deals ${m[3]} damage to any target`, ctx); }], // Valakut (the one that entered isn't counted)
  [/^exile three of your graveyard cards$/i, g => { g.zones.graveyard.slice(0, 3).forEach(iid => G.move(g, iid, 'exile')); }], // Mines of Moria's cost
  [/^the opponent fetches a land with a basic type$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const c = o.zones.library.map(iid => o.cards[iid]).find(x => G.isLand(x) && /\b(plains|island|swamp|mountain|forest)\b/i.test(x.typeLine || '')); if (c) { G.move(o, c.iid, 'battlefield', { put: true }); G.shuffle(o); G.log(g, `${nameOfSrc(ctx)}: the opponent put ${c.name} onto the battlefield.`); } }], // Boseiju
  [/^this saga gains "(.+)"$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const line = m[1].replace(/'/g, '"'); me.grantedLines = [...(me.grantedLines || []), line]; if (/^\{t\}: add \{c\}\.?$/i.test(line)) me.produces = [...new Set([...(me.produces || []), 'C'])]; G.log(g, `${me.name} gained "${line}".`); }], // Urza's Saga
  [/^garenbrig adds six green mana$/i, g => { g.pool = g.pool || {}; g.pool.G = (g.pool.G || 0) + 6; G.log(g, 'Castle Garenbrig: added six {G}.'); }],
  [/^your best creature connives for each death this turn$/i, (g, m, ctx) => { const n = Math.min(10, (g.deathsThisTurn || []).length); for (let i = 0; i < n; i++) runEffect(g, 'target creature you control connives', ctx); if (!n) G.log(g, `${nameOfSrc(ctx)}: no creatures died this turn.`); }], // Spymaster's Vault (connive once per death)
  [/^sacrifice your worst artifact or creature to draw two$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => G.isCreature(x) || isA(x, 'artifact')).filter(x => x.token || !x.commander).sort((a, b) => (b.token - a.token) || worthOf(a, defOf) - worthOf(b, defOf))[0]; if (!c) return; G.move(g, c.iid, 'graveyard'); sacrificed(gameOf(g, ctx), g, c, defOf); G.drawCards(g, 2, isOpps(gameOf(g, ctx) || g, g)); }], // Reactor Raid
  [/^mount doom erupts$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const art = permanents(g).filter(c => isA(c, 'legendary') && isA(c, 'artifact')).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (!art) return G.log(g, 'Mount Doom: no legendary artifact to sacrifice.'); G.move(g, art.iid, 'graveyard'); const keep = new Set(creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 2)); const o = otherOf(g, ctx) || otherTable(g); [g, o].filter(t => t && t.zones).forEach(t => creatures(t).filter(c => !keep.has(c)).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); G.log(g, `Mount Doom: kept ${keep.size ? andList([...keep].map(c => c.name)) : 'nothing'}; destroyed the rest.`); }],
  [/^two of your creatures that share a type can't be blocked this turn$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const list = creatures(g); let best = null; list.forEach((a, i) => list.slice(i + 1).forEach(b => { const ta = (front(a.typeLine).split('—')[1] || '').trim().split(/\s+/).filter(Boolean); if (!ta.some(t => isA(b, t))) return; const v = worthOf(a, defOf) + worthOf(b, defOf); if (!best || v > best.v) best = { v, a, b }; })); if (!best) return G.log(g, `${nameOfSrc(ctx)}: no two creatures share a type.`); [best.a, best.b].forEach(unblockable); G.log(g, `${nameOfSrc(ctx)}: ${best.a.name} and ${best.b.name} can't be blocked this turn.`); }], // Secret Tunnel
  [/^arid archway returns a land$/i, (g, m, ctx) => { const me = ctx.self; const l = permanents(g).filter(c => G.isLand(c) && c !== me).sort((a, b) => (isA(b, 'desert') - isA(a, 'desert')) || (isA(b, 'basic') - isA(a, 'basic')) || (b.tapped - a.tapped))[0] || me; if (!l) return; G.move(g, l.iid, 'hand'); G.log(g, `${nameOfSrc(ctx)}: returned ${l.name} to your hand.`); if (l !== me && isA(l, 'desert')) return runEffect(g, 'surveil 1', ctx); }],
  [/^fomori digs$/i, (g, m, ctx) => { const n = Math.min(permanents(g).filter(c => isA(c, 'artifact')).length, g.zones.library.length); if (!n) return G.log(g, `${nameOfSrc(ctx)}: no artifacts, so nothing to look at.`); return runEffect(g, `look at the top ${n} cards of your library. put one of them into your hand and the rest on the bottom of your library in a random order`, ctx); }], // Fomori Vault
  [/^the opponent mills half their library$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const n = Math.floor(o.zones.library.length / 2); o.zones.library.slice(0, n).forEach(iid => G.move(o, iid, 'graveyard')); G.log(g, `${nameOfSrc(ctx)}: the opponent milled ${n} cards.`); }], // Overture
  [/^the amulet transforms at four charge counters$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield' || ((me.counters || {}).charge || 0) < 4 || me.flipped) return; me.counters.charge = 0; transformNow(g, me, defOfCtx(ctx)); }], // Primal Amulet
  [/^pay cumulative upkeep of (\w+) life or sacrifice this permanent$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; G.counter(g, me.iid, 'age', 1); const n = (toNumber(m[1]) || 0) * ((me.counters || {}).age || 1); const game = gameOf(g, ctx); const mine = !game || g === game; const life = mine ? (game || g).life : game.oppLife; if (life - n < 5) { G.move(g, me.iid, 'graveyard'); return G.log(g, `${me.name}: sacrificed (cumulative upkeep of ${n} life).`); } if (mine) (game || g).life -= n; else game.oppLife -= n; G.log(g, `${me.name}: paid ${n} life (cumulative upkeep).`); }], // Glacial Chasm
  [/^exile a big colorless card from your hand with this$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const ids = g.zones.hand.filter(iid => !G.isLand(g.cards[iid]) && !colorsOfInst(g.cards[iid], defOf).length && cmcOfInst(g.cards[iid], defOf) >= 7); if (!ids.length || !me) return; return youPick(g, ctx, { ids, min: 0, action: 'exileWith', title: 'Exile a colorless card with this land' }); }], // Ugin's Labyrinth
  [/^counters on your new frogs, rabbits, raccoons and squirrels$/i, (g, m, ctx) => { const list = creatures(g, c => c.enteredTurn === g.turn && ['frog', 'rabbit', 'raccoon', 'squirrel'].some(t => isA(c, t))); list.forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true })); G.log(g, `${nameOfSrc(ctx)}: ${list.length} got a +1/+1 counter.`); }], // Oakhollow Village
  [/^warriors join your attacks this turn$/i, (g, m, ctx) => { g.dalkovanTurn = g.turn; g.dalkovanN = (g.dalkovanTurn === g.turn ? (g.dalkovanN || 0) : 0) + 1; G.log(g, `${nameOfSrc(ctx)}: whenever you attack this turn, two Warriors join.`); }], // Dalkovan Encampment (nearAttack)
  [/^command bridge taps a permanent or goes$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const c = permanents(g).filter(x => x !== me && !x.tapped).sort((a, b) => (G.isCreature(a) - G.isCreature(b)) || (G.isLand(a) - G.isLand(b)))[0]; if (c) { c.tapped = true; G.log(g, `Command Bridge: tapped ${c.name}.`); } else { G.move(g, me.iid, 'graveyard'); G.log(g, 'Command Bridge: nothing to tap, so it was sacrificed.'); } }],
  // ---- Colorless cards: planeswalkers and Vehicles (settleNear) ----
  // Karn, the Great Creator +1: your costliest noncreature artifact is a creature as big as its mana value (until end of turn here)
  [/^karn animates an artifact$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => isA(x, 'artifact') && !G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return G.log(g, `${nameOfSrc(ctx)}: no noncreature artifact.`); const n = cmcOfInst(c, defOf); c.becomes = { pt: `${n}/${n}`, types: ['artifact'], kw: [], turn: g.turn }; G.log(g, `${nameOfSrc(ctx)}: ${c.name} is a ${n}/${n} artifact creature.`); }],
  // Karn, the Great Creator −2: an artifact card of yours in exile to your hand (no cards from outside the game here)
  [/^an artifact card you own in exile to your hand$/i, (g, m, ctx) => youPick(g, ctx, { from: 'exile', ids: g.zones.exile.filter(iid => isA(g.cards[iid], 'artifact') && !g.cards[iid].faceDown && !g.cards[iid].owner), min: 0, action: 'hand', title: 'Put an artifact card from exile into your hand' })],
  // Karn, Scion of Urza +1: the opponent gives you the cheaper of the top two; the other is exiled with a silver counter
  [/^karn reveals two$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const top = g.zones.library.slice(0, 2).map(iid => g.cards[iid]); if (!top.length) return; const [give, keep] = [...top].sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf)); G.move(g, give.iid, 'hand'); if (keep) { G.move(g, keep.iid, 'exile'); keep.counters = { ...(keep.counters || {}), silver: 1 }; } G.log(g, `${nameOfSrc(ctx)}: ${give.name} to your hand${keep ? `; ${keep.name} exiled with a silver counter` : ''}.`); }],
  [/^put a card you own with a silver counter on it from exile into your hand$/i, (g, m, ctx) => youPick(g, ctx, { from: 'exile', ids: g.zones.exile.filter(iid => ((g.cards[iid].counters || {}).silver || 0) > 0 && !g.cards[iid].owner), action: 'hand', title: 'Put a card with a silver counter into your hand' })],
  // Karn, Living Legacy −1: pays with every untapped land, then digs that deep
  [/^karn digs with all your mana$/i, (g, m, ctx) => { const lands = permanents(g).filter(c => G.isLand(c) && !c.tapped); lands.forEach(c => { c.tapped = true; }); const n = Math.min(lands.length, g.zones.library.length); if (!n) return G.log(g, `${nameOfSrc(ctx)}: paid nothing.`); G.log(g, `${nameOfSrc(ctx)}: paid ${n} mana.`); return runEffect(g, `look at the top ${n} cards of your library. put one of them into your hand and the rest on the bottom of your library in a random order`, ctx); }],
  // Karn Liberated +4: the opponent exiles its cheapest card in hand (kept with Karn); −14: those cards come to you (the game isn't restarted)
  [/^the opponent exiles a card from their hand with karn$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const c = o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => (G.isLand(a) ? -1 : cmcOfInst(a, defOf)) - (G.isLand(b) ? -1 : cmcOfInst(b, defOf)))[0]; if (!c) return G.log(g, `${nameOfSrc(ctx)}: the opponent has no cards in hand.`); G.move(o, c.iid, 'exile'); if (ctx.self) c.exiledRef = { side: roleOf(g), iid: ctx.self.iid }; G.log(g, `${nameOfSrc(ctx)}: the opponent exiled ${c.name} from their hand.`); }],
  [/^karn's exiled permanents come to you$/i, (g, m, ctx) => { const got = []; exiledByRef(ctx.self).filter(x => isPermanentCard(x.c) && !isA(x.c, 'aura')).forEach(x => { const c = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'exile', { defOf: defOfCtx(ctx) }); delete c.exiledRef; G.move(g, c.iid, 'battlefield', { put: true }); got.push(c.name); }); G.log(g, `${nameOfSrc(ctx)}: ${got.length ? andList(got) : 'nothing'} onto the battlefield under your control.`); }],
  // Nautiloid Ship: a creature card it exiled comes to you
  [/^a creature card exiled with this vehicle comes to you$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const x = exiledByRef(ctx.self).filter(y => G.isCreature(y.c)).sort((a, b) => worthOf(b.c, defOf) - worthOf(a.c, defOf))[0]; if (!x) return; const c = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'exile', { defOf }); delete c.exiledRef; G.move(g, c.iid, 'battlefield', { put: true }); G.log(g, `${nameOfSrc(ctx)}: ${c.name} onto the battlefield under your control.`); }],
  // Unlicensed Hearse: up to two cards from the opponent's graveyard (creatures, then the costliest), kept with it
  [/^the hearse exiles two cards from a graveyard$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const o = otherOf(g, ctx) || otherTable(g); const t = o && o.zones && o.zones.graveyard.length ? o : g; const picks = t.zones.graveyard.map(iid => t.cards[iid]).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 2); picks.forEach(c => { G.move(t, c.iid, 'exile'); if (ctx.self) c.exiledRef = { side: roleOf(g), iid: ctx.self.iid }; }); G.log(g, `${nameOfSrc(ctx)}: exiled ${picks.length ? andList(picks.map(c => c.name)) : 'nothing'}.`); }],
  // Mechtitan Core: it and four other artifact creatures/Vehicles of yours are exiled for Mechtitan; they come back when Mechtitan leaves
  [/^form mechtitan$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield') return; const defOf = defOfCtx(ctx); const parts = permanents(g).filter(c => c !== me && ((isA(c, 'artifact') && G.isCreature(c)) || G.isVehicle(c))).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, 4); if (parts.length < 4) return G.log(g, `${me.name}: not enough artifact creatures and Vehicles (${parts.length} of 4).`); [me, ...parts].forEach(c => { G.move(g, c.iid, c.token ? 'graveyard' : 'exile'); }); const before = new Set(g.zones.battlefield); G.createToken(g, { custom: true, name: 'Mechtitan', typeLine: 'Legendary Token Artifact Creature — Construct', pt: '10/10', text: 'Flying, vigilance, trample, lifelink, haste' }); const made = g.zones.battlefield.filter(iid => !before.has(iid)).map(iid => g.cards[iid])[0]; if (made) made.mechtitanParts = [me, ...parts].filter(c => !c.token && c !== me).map(c => c.iid); G.log(g, `${me.name}: Mechtitan, from ${andList(parts.map(c => c.name))}.`); }],
  // Golden Argosy: the creatures that crewed it leave until the next end step
  [/^the creatures that crewed it blink until the end step$/i, (g, m, ctx) => { const me = ctx.self; const ids = ((me && me.crewedBy) || []).filter(iid => g.cards[iid] && g.cards[iid].zone === 'battlefield'); if (ids.length) PICKED.flickerTillEnd(g, ids, ctx); }],
  // Luxurious Locomotive
  [/^a treasure for each creature that crewed it$/i, (g, m, ctx) => { const n = ((ctx.self && ctx.self.crewedBy) || []).length; for (let i = 0; i < n; i++) runEffect(g, 'create a treasure token', ctx); }],
  // Adrestia (it stays an Assassin)
  [/^adrestia checks for an assassin$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; if ((me.crewedBy || []).some(iid => g.cards[iid] && isA(g.cards[iid], 'assassin'))) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); if (!(me.extraTypes || []).includes('assassin')) me.extraTypes = [...(me.extraTypes || []), 'assassin']; }],
  // Turtle Van: a +1/+1 counter on a creature that crewed it (doubled on a Mutant, Ninja or Turtle)
  [/^turtle van grows its crew$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const crew = ((me && me.crewedBy) || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'battlefield'); const tmnt = c => isA(c, 'mutant') || isA(c, 'ninja') || isA(c, 'turtle'); const c = crew.sort((a, b) => (tmnt(b) - tmnt(a)) || worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.counter(g, c.iid, '+1/+1', 1, { effect: true }); if (tmnt(c)) G.counter(g, c.iid, '+1/+1', (c.counters || {})['+1/+1'] || 0, { effect: true }); }],
  // Mobile Garrison: untap another tapped creature (the crew first) or artifact of yours
  [/^untap your best other tapped artifact or creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => x !== ctx.self && x.tapped && (G.isCreature(x) || isA(x, 'artifact'))).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { c.tapped = false; G.log(g, `${nameOfSrc(ctx)}: untapped ${c.name}.`); } }],
  // Weatherlight Compleated
  [/^weatherlight gets a phyresis counter$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield') return; G.counter(g, me.iid, 'phyresis', 1, { effect: true }); if (((me.counters || {}).phyresis || 0) >= 7) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); else return runEffect(g, 'scry 1', ctx); }],
  // Dermotaxi: a copy of the card it imprinted until end of turn
  [/^dermotaxi copies its exiled card$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const id = me && me.imprintId; const d = id && defOf(id); if (!me || !d) return G.log(g, `${nameOfSrc(ctx)}: no card exiled with it.`); me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = id; me.typeLine = `${front(d.typeLine || '')} Vehicle Artifact`; if (me.bot) me.bot = facts(d); me.copyUntil = g.turn; G.log(g, `${nameOfSrc(ctx)} is a copy of ${d.name} until end of turn.`); }],
  [/^soul shredder comes back$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'graveyard') return; G.move(g, me.iid, 'battlefield', { put: true }); G.log(g, `${me.name} returned from the graveyard.`); }],
  // Reckoner Bankbuster: the last charge counter pays out a Treasure and a Pilot
  [/^bankbuster pays out if empty$/i, (g, m, ctx) => { const me = ctx.self; if (!me || ((me.counters || {}).charge || 0) > 0) return; runEffect(g, 'create a treasure token', ctx); G.createToken(g, { custom: true, name: 'Pilot', typeLine: 'Token Creature — Pilot', pt: '1/1', text: 'This token crews Vehicles as though its power were 2 greater.' }); }],
  // ---- Blue cards, batch 20 (settleNear) ----
  [/^blink shuffles their best creature away$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'library'); G.shuffle(o); runEffect(o, 'investigate', { ...ctx, other: g }); }], // Blink (their owner investigates)
  [/^leviathan wakes$/i, (g, m, ctx) => { const me = ctx.self; const isl = permanents(g).filter(c => isA(c, 'island')); if (!me || !me.tapped || isl.length < 4) return; isl.filter(c => c.tapped).concat(isl.filter(c => !c.tapped)).slice(0, 2).forEach(c => G.move(g, c.iid, 'graveyard')); me.tapped = false; }, (m, ctx) => !!ctx.self], // Leviathan (only with four or more Islands)
  [/^discover by its toughness$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).tou) : 0; if (n) return runEffect(g, `discover ${n}`, ctx); }], // Dinosaur Egg
  [/^summitfest mana$/i, g => { g.pool = g.pool || {}; ['U', 'R'].forEach(k => { g.pool[k] = (g.pool[k] || 0) + 3; }); }], // Summitfest Closing Ceremony (intensity 3)
  [/^return all permanents$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); [g, o].filter(t => t && t.zones).forEach(t => permanents(t).forEach(c => G.move(t, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'))); }], // Upheaval
  [/^prize an artifact$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.filter(iid => isA(g.cards[iid], 'artifact') && !G.isLand(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) <= 1); if (ids.length) G.move(g, ids[Math.floor(G.random() * ids.length)], 'battlefield', { put: true }); }], // Plunderer's Prize
  [/^oglor sifts$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 2); const worst = [...ids].sort((a, b) => (G.isLand(g.cards[a]) ? -1 : cmcOfInst(g.cards[a], defOf)) - (G.isLand(g.cards[b]) ? -1 : cmcOfInst(g.cards[b], defOf)))[0]; if (worst) G.move(g, worst, 'graveyard'); }], // Oglor (the other stays on top)
  [/^your best three sneak$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 3).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] }; }); }],
  [/^bounty seeks$/i, (g, m, ctx) => { const noLand = !g.zones.hand.some(iid => G.isLand(g.cards[iid])); runEffect(g, noLand ? 'seek a land card' : 'seek a nonland card', ctx); return runEffect(g, 'seek a nonland card', ctx); }], // Bounty of the Deep
  [/^tap some of theirs at random$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const x = Math.floor(G.random() * 6); creatures(o, c => !c.tapped).slice(0, x).forEach(c => { c.tapped = true; }); }], // Saji's Torrent
  [/^a random (instant|sorcery) to the graveyard$/i, (g, m) => { const ids = g.zones.library.filter(iid => new RegExp(`\\b${m[1]}\\b`, 'i').test(front(g.cards[iid].typeLine || ''))); if (ids.length) G.move(g, ids[Math.floor(G.random() * ids.length)], 'graveyard'); }], // Geist of Regret
  [/^a random land comes in$/i, g => { const ids = g.zones.library.filter(iid => G.isLand(g.cards[iid])); if (ids.length) G.move(g, ids[Math.floor(G.random() * ids.length)], 'battlefield', { put: true }); }], // Nesting Grounds
  [/^draw per attacker$/i, (g, m, ctx) => { const n = creatures(g, c => c.attacking).length; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }], // Night of the Flying Merfolk (its attackers)
  [/^ambergris refills$/i, (g, m, ctx) => { if (g.zones.hand.length > 2) return; g.zones.hand.slice().forEach(iid => G.move(g, iid, 'graveyard')); G.drawCards(g, 3, isOpps(gameOf(g, ctx) || g, g)); }], // (with two or fewer cards)
  // ---- Blue cards, batch 19, chunk 2 (settleNear) ----
  [/^irenicus weighs libraries$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (g.zones.library.length > o.zones.library.length) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); else G.mill(o, 5); }], // Jon Irenicus
  [/^flash a creature in$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && G.autoPay(JSON.parse(JSON.stringify(g)), `{${Math.max(0, cmcOfInst(x, defOf) - 2)}}`)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; G.autoPay(g, `{${Math.max(0, cmcOfInst(c, defOf) - 2)}}`); G.move(g, c.iid, 'battlefield', { put: true }); }], // Flash (pays the reduced cost as generic mana)
  [/^untap four of your lands$/i, g => permanents(g).filter(c => G.isLand(c) && c.tapped).slice(0, 4).forEach(c => { c.tapped = false; })],
  [/^extractor seeks$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? (me.counters || {}).oil || 0 : 0; if (!n) return; me.counters.oil--; const defOf = defOfCtx(ctx); const ids = g.zones.library.filter(iid => cmcOfInst(g.cards[iid], defOf) === n); if (ids.length) G.move(g, ids[Math.floor(G.random() * ids.length)], 'hand'); }, (m, ctx) => !!ctx.self], // Glistening Extractor
  [/^take their worst dead creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = o.zones.graveyard.map(iid => o.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'graveyard', { quiet: true, defOf }); if (mine) G.move(g, mine.iid, 'battlefield', { put: true }); }], // Tasha (they choose their worst)
  [/^tasha raids their library$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); let n = 0; for (const iid of o.zones.library.slice()) { if (n >= 3) break; if (G.isCreature(o.cards[iid])) { n++; const mine = takeCard(o, iid, g, 'library', { quiet: true, defOf }); if (mine) G.move(g, mine.iid, 'battlefield', { put: true }); } else G.move(o, iid, 'graveyard'); } }],
  [/^your best attacker sneaks$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = creatures(g, x => x.attacking).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] }; }], // Alora
  [/^reckoning exiles three$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = [...g.zones.library].sort(() => G.random() - 0.5).slice(0, 3); ids.forEach(iid => G.move(g, iid, 'exile')); const best = ids.map(iid => g.cards[iid]).sort((a, b) => (G.isLand(a) ? -1 : cmcOfInst(a, defOf)) - (G.isLand(b) ? -1 : cmcOfInst(b, defOf))).pop(); if (best) best.playable = { turn: g.turn }; }], // Tezzeret's Reckoning (this turn)
  [/^water weird checks$/i, (g, m, ctx) => { const me = ctx.self; const top = g.cards[g.zones.library[0]]; if (!me || !top) return; if (!G.isLand(top)) G.counter(g, me.iid, '+1/+1', 1, { effect: true }); else G.move(g, top.iid, 'graveyard'); }, (m, ctx) => !!ctx.self],
  [/^otters grow$/i, g => creatures(g, c => isA(c, 'otter') || isA(c, 'enchantment')).forEach(c => pumpBy(c, 1, 1))],
  [/^they discard per your spells$/i, (g, m, ctx) => { const n = g.spellTurn === g.turn ? (g.castThisTurn || []).length : 0; const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; for (let i = 0; i < n; i++) { const w = worstInHand(o); if (w) G.move(o, w, 'graveyard'); } }], // Stone Drake
  // ---- Blue cards, batch 19, chunk 1 (settleNear) ----
  // Seek (digital): "Seek two nonland cards." — random cards of that kind from your library into your hand
  [/^seek (a|an|one|two|three|four) (.+?)\.?$/i, (g, m, ctx) => {
    const n = toNumber(m[1]) || 1;
    const d = m[2].toLowerCase();
    const defOf = defOfCtx(ctx);
    const mv = /with mana value (\d+) or (less|greater)/.exec(d);
    const ok = c => {
      if (/nonland/.test(d) && G.isLand(c)) return false;
      if (/\bland card/.test(d) && !/nonland/.test(d) && !G.isLand(c)) return false;
      if (/noncreature/.test(d) && G.isCreature(c)) return false;
      if (/\bcreature card/.test(d) && !/noncreature/.test(d) && !G.isCreature(c)) return false;
      if (/\bartifact\b/.test(d) && !isA(c, 'artifact')) return false;
      if (/instant or sorcery/.test(d) && !/\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))) return false;
      if (/multicolored/.test(d) && colorsOfInst(c, defOf).length < 2) return false;
      if (mv && (mv[2] === 'less' ? cmcOfInst(c, defOf) > Number(mv[1]) : cmcOfInst(c, defOf) < Number(mv[1]))) return false;
      return true;
    };
    for (let i = 0; i < n; i++) {
      const ids = g.zones.library.filter(iid => ok(g.cards[iid]));
      if (!ids.length) break;
      G.move(g, ids[Math.floor(G.random() * ids.length)], 'hand');
    }
  }],
  [/^cadets grow from the graveyard$/i, (g, m, ctx) => { if (!ctx.self || ctx.self.castFrom !== 'graveyard') return; const n = Math.floor(g.zones.graveyard.length / 3); if (n) permanents(g).filter(c => c.name === 'Cadet').slice(-2).forEach(c => G.counter(g, c.iid, '+1/+1', n, { effect: true })); }],
  [/^sealed fate$/i, (g, m, ctx) => { const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const o = otherOf(g, ctx) || otherTable(g); if (!x || !o || !o.zones) return; const defOf = defOfCtx(ctx); const c = o.zones.library.slice(0, x).map(iid => o.cards[iid]).sort((a, b) => (G.isLand(a) ? -1 : cmcOfInst(a, defOf)) - (G.isLand(b) ? -1 : cmcOfInst(b, defOf))).pop(); if (c) G.move(o, c.iid, 'exile'); }],
  [/^development$/i, (g, m, ctx) => { G.createToken(g, { custom: true, name: 'Elemental', typeLine: 'Token Creature — Elemental', pt: '3/1', text: '' }, { quiet: true }); G.drawCards(g, 2, isOpps(gameOf(g, ctx) || g, g)); }], // (they hand you two draws, one token)
  [/^your worst goes on top$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = creatures(g).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(g, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'library'); }], // Nulltread Gargantuan
  [/^lobotomy$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const best = o.zones.hand.map(iid => o.cards[iid]).filter(c => !(G.isLand(c) && /\bbasic\b/i.test(c.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!best) return; const name = best.name; ['hand', 'graveyard', 'library'].forEach(z => o.zones[z].slice().filter(iid => o.cards[iid].name === name).forEach(iid => G.move(o, iid, 'exile'))); G.shuffle(o); }],
  [/^you draw, they discard$/i, (g, m, ctx) => { G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); const o = otherOf(g, ctx) || otherTable(g); const w = o && o.zones && worstInHand(o); if (w) G.move(o, w, 'graveyard'); }],
  [/^river's grasp$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'); const d = o.zones.hand.map(iid => o.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (d) G.move(o, d.iid, 'graveyard'); }], // (both halves)
  [/^ral powers this$/i, (g, m, ctx) => { const me = ctx.self; if (me && permanents(g).some(c => isPlaneswalker(c) && isA(c, 'ral'))) pumpBy(me, g.zones.hand.length, 0); }, (m, ctx) => !!ctx.self],
  [/^vigean intuition$/i, g => { const ids = g.zones.library.slice(0, 4); const k = [...CARD_TYPE_CHOICES].sort((a, b) => ids.filter(iid => isA(g.cards[iid], b)).length - ids.filter(iid => isA(g.cards[iid], a)).length)[0]; ids.forEach(iid => G.move(g, iid, k && isA(g.cards[iid], k) ? 'hand' : 'graveyard')); }],
  [/^kirk finds a land$/i, g => { const iid = [...g.zones.library, ...g.zones.graveyard].find(i => g.cards[i].name === 'Starship Enterprise') || g.zones.library.find(i => G.isLand(g.cards[i]) && /\bbasic\b/i.test(g.cards[i].typeLine || '')); if (!iid) return; const lib = g.cards[iid].zone === 'library'; G.move(g, iid, 'hand'); if (lib) G.shuffle(g); }], // Captain Kirk
  [/^reap intellect$/i, (g, m, ctx) => { const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const o = otherOf(g, ctx) || otherTable(g); if (!x || !o || !o.zones) return; const defOf = defOfCtx(ctx); o.zones.hand.map(iid => o.cards[iid]).filter(c => !G.isLand(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, x).forEach(c => { const name = c.name; ['hand', 'graveyard', 'library'].forEach(z => o.zones[z].slice().filter(iid => o.cards[iid].name === name).forEach(iid => G.move(o, iid, 'exile'))); }); G.shuffle(o); }],
  [/^malicious advice$/i, (g, m, ctx) => { const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const o = otherOf(g, ctx) || otherTable(g); if (!x || !o || !o.zones) return; const defOf = defOfCtx(ctx); permanents(o).filter(c => !c.tapped && (G.isCreature(c) || G.isLand(c) || isA(c, 'artifact'))).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, x).forEach(c => { c.tapped = true; }); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'you' : 'opp', -x); }],
  [/^this sneaks by losing (\d)$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; pumpBy(me, -Number(m[1]), 0); me.pump = { ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), 'unblockable'])] }; }, (m, ctx) => !!ctx.self],
  [/^theirs lose one power$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) creatures(o).forEach(c => pumpBy(c, -1, 0)); }],
  [/^wurm pays or phases$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; if (G.autoPay(JSON.parse(JSON.stringify(g)), '{2}{G}{U}')) G.autoPay(g, '{2}{G}{U}'); else me.phasedOut = true; }, (m, ctx) => !!ctx.self], // Warping Wurm
  [/^gargoyle hunkers$/i, (g, m, ctx) => { const me = ctx.self; if (me) pumpBy(me, -2, 2); }, (m, ctx) => !!ctx.self], // Leering Gargoyle (keeps flying)
  [/^hoshi digs$/i, (g, m, ctx) => { const types = new Set(); creatures(g).forEach(c => (front(c.typeLine || '').split(/\s+[—-]\s+/)[1] || '').split(/\s+/).filter(Boolean).forEach(k => types.add(k.toLowerCase()))); const ids = g.zones.library.slice(0, types.size); if (!ids.length) return; const rest = () => G.shuffleArray(ids.filter(iid => g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); if (ctx.choose) { const out = youPick(g, ctx, { from: 'library', ids, fn: 'toHand', title: 'Put which card into your hand? (the rest go to the bottom)' }); rest(); return out; } const defOf = defOfCtx(ctx); const best = [...ids].sort((a, b) => (G.isLand(g.cards[a]) ? -1 : cmcOfInst(g.cards[a], defOf)) - (G.isLand(g.cards[b]) ? -1 : cmcOfInst(g.cards[b], defOf))).pop(); G.move(g, best, 'hand'); rest(); }], // Hoshi Sato
  [/^their best goes on top$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'library'); }], // Guidance Failure (they choose the top)
  [/^it stays tapped$/i, g => { const t = g.lastTarget; const c = t && t.s && t.s.cards[t.iid]; if (c && c.zone === 'battlefield') { c.tapped = true; c.skipUntap = true; } }], // Ethereal Grasp (one untap step)
  [/^both grow$/i, (g, m, ctx) => { const me = ctx.self; const e = g.lastEntered && g.cards[g.lastEntered.iid]; [me, e].filter(c => c && c.zone === 'battlefield').forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true })); }, (m, ctx) => !!ctx.self], // Leaf-Leap Guide (as counters)
  // ---- Blue cards, batch 18, chunk 3 (settleNear) ----
  [/^untap your artifacts$/i, g => permanents(g).filter(c => isA(c, 'artifact')).forEach(c => { c.tapped = false; })], // Dyfed (all of them)
  [/^discard to investigate twice$/i, (g, m, ctx) => { if (g.zones.hand.length < 2) return; const w = worstInHand(g); if (!w) return; G.move(g, w, 'graveyard'); runEffect(g, 'investigate', ctx); return runEffect(g, 'investigate', ctx); }],
  [/^zombies for your dead$/i, g => { const n = (g.deathsThisTurn || []).length; for (let i = 0; i < n; i++) G.createToken(g, { custom: true, name: 'Zombie', typeLine: 'Token Creature — Zombie', pt: '2/2', text: '' }, { quiet: true }); }], // Tobias (tokens counted too)
  [/^merfolk per its mana$/i, (g, m, ctx) => { const n = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOfCtx(ctx)) : 0; for (let i = 0; i < n; i++) G.createToken(g, { custom: true, name: 'Merfolk', typeLine: 'Token Creature — Merfolk', pt: '1/1', text: '' }, { quiet: true }); }], // Grandmother Goby
  [/^they sacrifice two attackers$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); creatures(o, c => c.attacking).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, 2).forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'graveyard')); }],
  [/^tresserhorn's lord arrives$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const others = creatures(g, c => c !== me).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)); const life = game ? (g === game ? game.life : game.oppLife) : 0; if (others.length >= 3 && life > 6) { others.slice(0, 3).forEach(c => G.move(g, c.iid, c.commander ? 'command' : 'graveyard')); if (game) addLife(game, g === game ? 'you' : 'opp', -3); const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.drawCards(o, 3, isOpps(game || g, o)); } else if (me) G.move(g, me.iid, me.commander ? 'command' : 'graveyard'); }],
  [/^their best loses two$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (c) pumpBy(c, -2, 0); }], // Chemister's Trick
  [/^clash of elements$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; if (c.commander || c.token) return G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); G.move(o, c.iid, 'library', { bottom: true }); }], // (they take the bottom)
  [/^unmoored ego$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const best = o.zones.hand.map(iid => o.cards[iid]).filter(c => !G.isLand(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!best) return; let n = 0, fromHand = 0; ['hand', 'graveyard', 'library'].forEach(z => o.zones[z].slice().forEach(iid => { if (n < 4 && o.cards[iid].name === best.name) { n++; if (z === 'hand') fromHand++; G.move(o, iid, 'exile'); } })); G.shuffle(o); if (fromHand) G.drawCards(o, fromHand, isOpps(gameOf(g, ctx) || g, o)); }], // (names their costliest card in hand)
  [/^rise$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const back = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (back) G.move(g, back.iid, 'hand'); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'); }],
  [/^fall$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const h = o.zones.hand.slice(); for (let i = 0; i < 2 && h.length; i++) { const iid = h.splice(Math.floor(G.random() * h.length), 1)[0]; if (!G.isLand(o.cards[iid])) G.move(o, iid, 'graveyard'); } }],
  [/^a surveil makes it a counter$/i, g => { if (g.surveilTurn !== g.turn) return; const t = g.lastTarget; const c = t && t.s === g && g.cards[t.iid]; if (c && c.zone === 'battlefield') G.counter(g, c.iid, '+1/+1', 1, { effect: true }); }], // Desperate Futurescribe (the pump stays too)
  [/^mill their good top$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const top = o && o.zones && o.cards[o.zones.library[0]]; if (top && !G.isLand(top) && cmcOfInst(top, defOfCtx(ctx)) >= 3) G.move(o, top.iid, 'graveyard'); }], // Lurking Informant
  [/^their tapped one goes on top$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o, x => x.tapped).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'library'); }],
  [/^twisted justice$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (!c) return; const n = Math.max(0, stats(c, factsOf(c, defOf)).pow); G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^kheru raises one$/i, (g, m, ctx) => { const ids = g.zones.graveyard.filter(iid => G.isCreature(g.cards[iid])); if (!ids.length || !G.autoPay(JSON.parse(JSON.stringify(g)), '{2}{B}')) return; G.autoPay(g, '{2}{B}'); const iid = ids[Math.floor(G.random() * ids.length)]; const c = g.cards[iid]; G.move(g, iid, 'battlefield', { put: true }); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'flying', 'trample', 'haste'])] }; c.exileAfterCombat = true; }], // Kheru Lich Lord (exiled after this combat)
  [/^soulquake$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); [g, o].filter(t => t && t.zones).forEach(t => { creatures(t).forEach(c => G.move(t, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand')); t.zones.graveyard.filter(iid => G.isCreature(t.cards[iid])).forEach(iid => G.move(t, iid, 'hand')); }); }],
  [/^conjure a midnight clock$/i, g => { G.createToken(g, { custom: true, name: 'Midnight Clock', typeLine: 'Artifact', text: '{T}: Add {U}.' }, { quiet: true }); }], // Rusko (its hour counters do nothing here)
  [/^the clocks tick$/i, g => permanents(g).filter(c => c.name === 'Midnight Clock').forEach(c => G.counter(g, c.iid, 'hour', 1, { effect: true }))],
  [/^a land flies$/i, g => { const c = permanents(g).filter(G.isLand).sort((a, b) => (a.tapped ? 1 : 0) - (b.tapped ? 1 : 0))[0]; if (c) c.becomes = { pt: '3/3', types: ['elemental'], kw: ['flying'], turn: g.turn }; }], // Hydroform
  [/^two at random$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const opts = ['face', ...(o && o.zones ? creatures(o).map(c => c.iid) : [])]; const pick = opts[Math.floor(G.random() * opts.length)]; if (pick === 'face') { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -2); } else PICKED.burnN(g, [pick], ctx, { n: 2 }); }], // Goblin Test Pilot (their side only)
  [/^discard three at random$/i, g => { for (let i = 0; i < 3 && g.zones.hand.length; i++) G.move(g, g.zones.hand[Math.floor(G.random() * g.zones.hand.length)], 'graveyard'); }],
  [/^destroy their tapped best$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const ids = creatures(o, c => c.tapped || c.blocking).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'destroyTheirs', title: 'Destroy which tapped or blocking creature?' }); const c = ids.map(iid => o.cards[iid]).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }], // Tetsuo Umezawa
  [/^shed a -1\/-1 counter$/i, (g, m, ctx) => { const me = ctx.self; if (me && ((me.counters || {})['-1/-1'] || 0) > 0) me.counters['-1/-1']--; }, (m, ctx) => !!ctx.self],
  [/^barrin's spite$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const two = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 2); if (two.length < 2) return; G.move(o, two[1].iid, two[1].commander ? 'command' : 'graveyard'); G.move(o, two[0].iid, two[0].commander ? 'command' : two[0].token ? 'graveyard' : 'hand'); }], // (they sacrifice the weaker one)
  [/^reviving vapors$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 3); if (!ids.length) return; const rest = () => ids.filter(iid => g.cards[iid].zone === 'library').forEach(iid => G.move(g, iid, 'graveyard')); if (ctx.choose) { const out = youPick(g, ctx, { from: 'library', ids, fn: 'toHandGain', title: 'Put which card into your hand? (you gain its mana value in life)' }); rest(); return out; } const defOf = defOfCtx(ctx); const best = [...ids].sort((a, b) => (G.isLand(g.cards[a]) ? -1 : cmcOfInst(g.cards[a], defOf)) - (G.isLand(g.cards[b]) ? -1 : cmcOfInst(g.cards[b], defOf))).pop(); PICKED.toHandGain(g, [best], ctx); rest(); }],
  [/^they lose 1 life$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -1); }],
  [/^their top creature goes back$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const top = o && o.zones && o.zones.graveyard[o.zones.graveyard.length - 1]; if (top && G.isCreature(o.cards[top])) G.move(o, top, 'library'); }], // Guiding Spirit (theirs)
  [/^growth feeds them$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? (me.counters || {}).growth || 0 : 0; const o = otherOf(g, ctx) || otherTable(g); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!n || !o || !o.zones) return; G.drawCards(o, n, isOpps(game || g, o)); if (game) addLife(game, g === game ? 'opp' : 'you', -n); }, (m, ctx) => !!ctx.self], // Malignant Growth
  // ---- Blue cards, batch 18, chunk 2 (settleNear) ----
  [/^they exile their best spell$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ok = c => isA(c, 'artifact') || /\b(instant|sorcery)\b/i.test(front(c.typeLine || '')); const ids = o.zones.hand.filter(iid => ok(o.cards[iid])); G.log(g, `${nameOfSrc(ctx)}: their hand is ${o.zones.hand.map(i => o.cards[i].name).join(', ') || 'empty'}.`); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'hand', ids, fn: 'exileTheirs', title: 'Exile which of their cards?' }); const defOf = defOfCtx(ctx); const c = ids.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(o, c.iid, 'exile'); }], // Nimble Larcenist
  [/^an artifact returns as a robot$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => isA(x, 'artifact')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; G.move(g, c.iid, 'battlefield', { put: true }); if (!G.isCreature(c)) c.becomes = { pt: '3/3', types: ['artifact', 'creature', 'robot'], kw: ['flying'], forever: true }; }],
  [/^hit them for 2$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -2); }],
  [/^mishra finds a twin$/i, (g, m, ctx) => { const sp = ctx.castSpell; if (!sp) return; const iid = ['graveyard', 'hand', 'library'].flatMap(z => g.zones[z]).find(i => g.cards[i].name === sp.name && g.cards[i] !== sp); if (iid) { const lib = g.cards[iid].zone === 'library'; G.move(g, iid, 'battlefield', { put: true }); if (lib) G.shuffle(g); } }],
  [/^bounce their small one$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const ids = creatures(o, c => stats(c, factsOf(c, defOf)).tou <= 2).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, min: 0, fn: 'bounceTheirs', title: 'Return which creature (toughness 2 or less)?' }); const c = ids.map(iid => o.cards[iid]).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'); }], // Skymark Roc
  [/^worldpurge$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); [g, o].filter(t => t && t.zones).forEach(t => { permanents(t).forEach(c => G.move(t, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand')); const keep = t.zones.hand.slice().sort((a, b) => worthOf(t.cards[b], defOf) - worthOf(t.cards[a], defOf)).slice(0, 7); t.zones.hand.filter(iid => !keep.includes(iid)).forEach(iid => G.move(t, iid, 'library')); G.shuffle(t); }); }],
  [/^draw per milled creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const n = o && o.zones ? o.zones.graveyard.slice(-4).filter(iid => G.isCreature(o.cards[iid])).length : 0; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }], // Coerced Confession
  [/^their best is held$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { c.tapped = true; c.skipUntap = true; } }], // Spara's Adjudicators (tapped, skips its untap)
  [/^a spirit if nothing from hand$/i, g => { if (g.spellTurn === g.turn && (g.castThisTurn || []).some(c => !c.from || c.from === 'hand')) return; G.createToken(g, { custom: true, name: 'Spirit', typeLine: 'Token Creature — Spirit', pt: '2/2', text: 'Flying' }, { quiet: true }); }],
  [/^worlds within worlds$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const ts = [g, o].filter(t => t && t.zones); const gone = ts.map(t => { const ids = creatures(t).map(c => c.iid); ids.forEach(iid => G.move(t, iid, t.cards[iid].commander ? 'command' : 'exile')); return ids; }); ts.forEach(t => t.zones.hand.filter(iid => G.isCreature(t.cards[iid])).forEach(iid => G.move(t, iid, 'battlefield', { put: true }))); ts.forEach((t, i) => gone[i].filter(iid => t.cards[iid].zone === 'exile' && !t.cards[iid].token).forEach(iid => G.move(t, iid, 'hand'))); }],
  [/^freeze three of their lands$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) permanents(o).filter(G.isLand).sort((a, b) => (a.tapped ? 0 : 1) - (b.tapped ? 0 : 1)).slice(-3).forEach(c => { c.tapped = true; c.skipUntap = true; }); }], // Rubble
  [/^return per its colors$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const dead = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).pop(); const x = dead ? colorsOfInst(dead, defOf).length : 0; g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c !== ctx.self).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, x).forEach(c => G.move(g, c.iid, 'hand')); }], // Bound
  [/^clarion ultimatum$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); permanents(g).filter(c => !c.token).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 5).forEach(p => { const iid = g.zones.library.find(i => g.cards[i].name === p.name); if (iid) { G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; } }); G.shuffle(g); }],
  [/^obscura souls$/i, (g, m, ctx) => { const me = ctx.self; const sp = ctx.castSpell; if (!me || !sp) return; if (cmcOfInst(sp, defOfCtx(ctx)) !== 1 + ((me.counters || {}).soul || 0)) return; G.counter(g, me.iid, 'soul', 1, { effect: true }); G.createToken(g, { custom: true, name: 'Spirit', typeLine: 'Token Creature — Spirit', pt: '2/2', text: 'Flying' }, { quiet: true }); }, (m, ctx) => !!ctx.self], // Obscura Ascendancy
  [/^scarscale cost$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = creatures(g).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.counter(g, c.iid, '-1/-1', 1, { effect: true }); }], // Scarscale Ritual (paid as it resolves)
  [/^they discard at random$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones || !o.zones.hand.length) return; G.move(o, o.zones.hand[Math.floor(G.random() * o.zones.hand.length)], 'graveyard'); }],
  [/^yours gain flying$/i, g => creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'flying'])] }; })],
  [/^burn per artifact$/i, (g, m, ctx) => { const n = permanents(g).filter(c => isA(c, 'artifact')).length; const o = otherOf(g, ctx) || otherTable(g); if (!n || !o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), min: 0, fn: 'damageN', n, title: `Deal ${n} damage to which creature?` }); const defOf = defOfCtx(ctx); const c = creatures(o).filter(x => stats(x, factsOf(x, defOf)).tou <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.burnN(g, [c.iid], ctx, { n }); }], // Reclusive Artificer
  [/^broker hides a card$/i, (g, m, ctx) => { const w = worstInHand(g); if (!w) return; G.move(g, w, 'exile'); if (ctx.self) g.cards[w].exiledWith = ctx.self.iid; }],
  [/^broker returns a card$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.exile.map(iid => g.cards[iid]).filter(x => ctx.self && x.exiledWith === ctx.self.iid).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^ant-man shrinks$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; pumpBy(me, -1, 0); me.pump = { ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), 'unblockable'])] }; }, (m, ctx) => !!ctx.self],
  // ---- Blue cards, batch 18, chunk 1 (settleNear) ----
  [/^kiora frees an attacker$/i, (g, m, ctx) => { if (!permanents(g).some(c => isPlaneswalker(c))) return; const defOf = defOfCtx(ctx); const c = creatures(g, x => x.attacking).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; c.tapped = false; c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] }; }], // Kiora (with a planeswalker out)
  [/^burn their best for 3$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = permanents(o).filter(c => G.isCreature(c) || isPlaneswalker(c)).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, min: 0, fn: 'damageN', n: 3, title: 'Deal 3 damage to which creature or planeswalker?' }); const defOf = defOfCtx(ctx); const c = creatures(o).filter(x => stats(x, factsOf(x, defOf)).tou <= 3).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.burnN(g, [c.iid], ctx, { n: 3 }); }], // Sol'Kanar
  [/^jester takes their top$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const top = o && o.zones && o.zones.library[0]; if (!top) return; G.move(o, top, 'exile'); const c = takeCard(o, top, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (c) c.playable = { turn: g.turn }; }], // The Madcap Jester (playable this turn)
  [/^one of yours is a 4\/4 dragon$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = creatures(g).sort((a, b) => stats(a, factsOf(a, defOf)).pow - stats(b, factsOf(b, defOf)).pow)[0]; if (c) c.becomes = { pt: '4/4', types: ['dragon'], kw: ['flying'], loseAll: true, turn: g.turn }; }], // Dragonshift (your smallest)
  [/^itazura keeps one$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.exile.slice(-3).map(iid => g.cards[iid]).sort((a, b) => (G.isLand(a) ? -1 : cmcOfInst(a, defOf)) - (G.isLand(b) ? -1 : cmcOfInst(b, defOf))).pop(); if (c) G.move(g, c.iid, 'hand'); }],
  [/^tresserhorn arrives$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'you' : 'opp', -2); const defOf = defOfCtx(ctx); creatures(g, c => c !== ctx.self).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, 2).forEach(c => G.move(g, c.iid, c.commander ? 'command' : 'graveyard')); const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.drawCards(o, 2, isOpps(game || g, o)); }], // Lord of Tresserhorn
  [/^treva gains$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const o = otherOf(g, ctx) || otherTable(g); const all = [g, o].filter(t => t && t.zones).flatMap(t => permanents(t)); const k = ['W', 'U', 'B', 'R', 'G'].sort((a, b) => all.filter(c => colorsOfInst(c, defOf).includes(b)).length - all.filter(c => colorsOfInst(c, defOf).includes(a)).length)[0]; const n = all.filter(c => colorsOfInst(c, defOf).includes(k)).length; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (n < 3 || !game || !G.autoPay(JSON.parse(JSON.stringify(g)), '{2}{W}')) return; G.autoPay(g, '{2}{W}'); addLife(game, g === game ? 'you' : 'opp', n); }], // Treva (pays for 3+ life)
  [/^they mill its power$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 0; const o = otherOf(g, ctx) || otherTable(g); if (n && o && o.zones) { G.mill(o, n); o.weaverMilled = o.zones.graveyard.slice(-n); } }],
  [/^weaver takes a milled creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = (o.weaverMilled || []).map(iid => o.cards[iid]).filter(x => x && x.zone === 'graveyard' && G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'graveyard', { quiet: true, defOf }); if (mine) G.move(g, mine.iid, 'battlefield', { put: true }); }], // The Weaver King
  [/^memory vampire collects$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const pile = []; let sum = 0; for (const c of g.zones.graveyard.map(iid => g.cards[iid]).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))) { if (sum >= 9) break; pile.push(c); sum += cmcOfInst(c, defOf); } if (sum < 9) return; pile.forEach(c => G.move(g, c.iid, 'exile')); return runEffect(g, 'jetsam casts', ctx); }], // Memory Vampire
  [/^begin the invasion$/i, (g, m, ctx) => { const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const seen = new Set(); g.zones.library.map(iid => g.cards[iid]).filter(c => /\bbattle\b/i.test(front(c.typeLine || ''))).forEach(c => { if (seen.size >= x || seen.has(c.name)) return; seen.add(c.name); G.move(g, c.iid, 'battlefield', { put: true }); }); G.shuffle(g); }],
  [/^you make a sanctum$/i, g => { const tk = G.createToken(g, { custom: true, name: 'Sanctum', typeLine: 'Token Land', text: '{T}: Add one mana of any color.' }, { quiet: true }); if (tk) tk.tapped = true; }], // Zagorka (the opponent declines)
  [/^rasputin dreams$/i, (g, m, ctx) => { const me = ctx.self; if (me && !me.tapped && ((me.counters || {}).dream || 0) < 7) G.counter(g, me.iid, 'dream', 1, { effect: true }); }, (m, ctx) => !!ctx.self], // Rasputin Dreamweaver (untapped at upkeep)
  [/^hit them per your draws$/i, (g, m, ctx) => { const n = g.drawnThisTurn || 0; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (n && game) addLife(game, g === game ? 'opp' : 'you', -n); }], // Thundering Djinn
  [/^big spell counters this$/i, (g, m, ctx) => { const sp = ctx.castSpell; const me = ctx.self; if (me && sp && cmcOfInst(sp, defOfCtx(ctx)) >= 5) G.counter(g, me.iid, '+1/+1', 1, { effect: true }); }],
  [/^detain their best two$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 2).forEach(c => { c.tapped = true; }); }], // (detain = tapped)
  [/^cyclops wakes$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; pumpBy(me, 3, 0); me.pump = { ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), DEFENDER_ATTACKS])] }; }, (m, ctx) => !!ctx.self], // Nivix Cyclops
  [/^urza's guilt$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); [g, o].filter(t => t && t.zones).forEach(t => { G.drawCards(t, 2, isOpps(game || g, t)); for (let i = 0; i < 3; i++) { const w = worstInHand(t); if (w) G.move(t, w, 'graveyard'); } if (game) addLife(game, t === game ? 'you' : 'opp', -4); }); }],
  [/^meeting of the five$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 10); ids.forEach(iid => G.move(g, iid, 'exile')); ids.map(iid => g.cards[iid]).filter(c => !G.isLand(c) && colorsOfInst(c, defOf).length === 3).forEach(c => castFree(g, c, ctx, defOf)); }], // (its three-color spells, free)
  [/^cunning strike$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -2); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'damageN', n: 2, title: 'Deal 2 damage to which creature?' }); const c = creatures(o).filter(x => stats(x, factsOf(x, defOf)).tou <= 2).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.burnN(g, [c.iid], ctx, { n: 2 }); }],
  [/^bounce the fighters$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); [g, o].filter(t => t && t.zones).forEach(t => creatures(t, c => c.attacking || c.blocking).forEach(c => G.move(t, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'))); }],
  [/^thoughtweft gambit$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) creatures(o).forEach(c => { c.tapped = true; }); creatures(g).forEach(c => { c.tapped = false; }); }],
  [/^their fighter goes on top$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o, x => x.attacking || x.blocking).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'library'); }], // Warrant
  // ---- Blue cards, batch 17, chunk 3 (settleNear) ----
  [/^draw per their discards$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const n = o && o.discardTurn === o.turn ? o.discardCount || 0 : 0; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^a coin flip lifts this$/i, (g, m, ctx) => { const me = ctx.self; if (!me || G.random() < 0.5) return; pumpBy(me, 1, 1); me.pump = { ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), 'flying'])] }; }, (m, ctx) => !!ctx.self],
  [/^dig two, take one, bottom$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 2); if (!ids.length) return; const rest = () => ids.filter(iid => g.cards[iid].zone === 'library').forEach(iid => G.move(g, iid, 'library', { bottom: true })); if (ctx.choose) { const out = youPick(g, ctx, { from: 'library', ids, fn: 'toHand', title: 'Put which card into your hand? (the other goes to the bottom)' }); rest(); return out; } const defOf = defOfCtx(ctx); const best = [...ids].sort((a, b) => (G.isLand(g.cards[a]) ? -1 : cmcOfInst(g.cards[a], defOf)) - (G.isLand(g.cards[b]) ? -1 : cmcOfInst(g.cards[b], defOf))).pop(); G.move(g, best, 'hand'); rest(); }], // Stress Dream
  [/^a devil joins the attack$/i, g => { if (permanents(g).some(c => c.token && isA(c, 'devil'))) return; const tk = G.createToken(g, { custom: true, name: 'Devil', typeLine: 'Token Creature — Devil', pt: '1/1', text: 'When this token dies, it deals 1 damage to any target.' }, { quiet: true }); if (tk) Object.assign(tk, { tapped: true, tappedFor: null, attacking: true }); }], // Maestros Diabolist
  [/^steal their artifacts and creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) permanents(o).filter(c => !c.commander && (G.isCreature(c) || isA(c, 'artifact'))).forEach(c => gainControl(o, c.iid, g, defOfCtx(ctx))); }],
  [/^corpse cobble$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const fodder = creatures(g, c => c.token && !c.commander); const x = fodder.reduce((k, c) => k + Math.max(0, stats(c, factsOf(c, defOf)).pow), 0); if (!x) return; fodder.forEach(c => G.move(g, c.iid, 'graveyard')); G.createToken(g, { custom: true, name: 'Zombie', typeLine: 'Token Creature — Zombie', pt: `${x}/${x}`, text: 'Menace' }, { quiet: true }); }], // Corpse Cobble (sacrifices your tokens)
  [/^discard two unless an artifact$/i, g => { const a = g.zones.hand.find(iid => isA(g.cards[iid], 'artifact')); if (a) return G.move(g, a, 'graveyard'); for (let i = 0; i < 2; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); } }], // Alpharael
  [/^trample at ten power$/i, (g, m, ctx) => { const me = ctx.self; if (me && stats(me, factsOf(me, defOfCtx(ctx))).pow >= 10) me.pump = { pow: 0, tou: 0, ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), 'trample'])] }; }, (m, ctx) => !!ctx.self],
  [/^ayesha arms$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const pow = me ? stats(me, factsOf(me, defOf)).pow : 0; const ids = g.zones.library.slice(0, 4); ids.forEach(iid => { const c = g.cards[iid]; if (isA(c, 'artifact') && !G.isLand(c) && cmcOfInst(c, defOf) <= pow) { G.move(g, iid, 'battlefield', { put: true }); c.tapped = true; } }); G.shuffleArray(ids.filter(iid => g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  [/^pyrulea reveals$/i, (g, m, ctx) => { const top = g.cards[g.zones.library[0]]; if (top && (G.isLand(top) || / \/\/ /.test(top.name || ''))) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Invasion of Pyrulea
  [/^they exile their best card$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; G.log(g, `${nameOfSrc(ctx)}: their hand is ${o.zones.hand.map(i => o.cards[i].name).join(', ') || 'empty'}.`); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'hand', ids: o.zones.hand.slice(), fn: 'exileTheirs', title: 'They exile which card?' }); const defOf = defOfCtx(ctx); const c = o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => (G.isLand(a) ? -1 : cmcOfInst(a, defOf)) - (G.isLand(b) ? -1 : cmcOfInst(b, defOf))).pop(); if (c) G.move(o, c.iid, 'exile'); }], // Ghastlord of Fugue
  [/^this becomes six-six$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const x = stats(me, factsOf(me, defOfCtx(ctx))); if (x.pow < 6 || x.tou < 6) pumpBy(me, Math.max(0, 6 - x.pow), Math.max(0, 6 - x.tou)); me.pump = { ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), 'trample'])] }; }, (m, ctx) => !!ctx.self], // Moon Girl (at least 6/6)
  [/^nurturer bounces$/i, (g, m, ctx) => { if (!ctx.choose) return; return youPick(g, ctx, { ids: permanents(g).filter(c => c !== ctx.self).map(c => c.iid), min: 0, fn: 'bounceCounter', title: 'Return which of your permanents? (this creature gets a +1/+1 counter)' }); }], // Mirkwood Nurturer (Opp keeps its permanents)
  [/^sovereign drains$/i, (g, m, ctx) => { const me = ctx.self; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!game || !me) return; if (!me.tapped) addLife(game, g === game ? 'you' : 'opp', 3); else addLife(game, g === game ? 'opp' : 'you', -3); }, (m, ctx) => !!ctx.self],
  [/^angels for the destroyed$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const n = Math.min(3, (o.deathsThisTurn || []).length) || 1; for (let i = 0; i < n; i++) G.createToken(o, { custom: true, name: 'Angel', typeLine: 'Token Creature — Angel', pt: '3/3', text: 'Flying' }, { quiet: true }); }], // Soul of Emancipation (their dead creatures, at least one)
  [/^find a multicolored card$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.library.map(iid => g.cards[iid]).filter(x => colorsOfInst(x, defOf).length >= 2).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(g, c.iid, 'hand'); G.shuffle(g); }], // Demand
  [/^detain their best$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) c.tapped = true; }], // Lyev Skyknight (detain = tapped)
  [/^protect yours from their color$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const tally = {}; (o && o.zones ? permanents(o) : []).forEach(c => colorsOfInst(c, defOf).forEach(k => { tally[k] = (tally[k] || 0) + 1; })); const k = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0]; if (!k) return; const name = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' }[k]; const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 99; creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, x).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), `protection from ${name}`])] }; }); }], // Prismatic Boon
  [/^big spell exiles top$/i, (g, m, ctx) => { const sp = ctx.castSpell; if (!sp || cmcOfInst(sp, defOfCtx(ctx)) < 5) return; const top = g.zones.library[0]; if (top) { G.move(g, top, 'exile'); g.cards[top].playable = { turn: g.turn }; } }], // Elemental Mascot
  [/^collected conjuring$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 6); ids.forEach(iid => G.move(g, iid, 'exile')); ids.map(iid => g.cards[iid]).filter(c => /\bsorcery\b/i.test(front(c.typeLine || '')) && cmcOfInst(c, defOf) <= 3).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 2).forEach(c => castFree(g, c, ctx, defOf)); G.shuffleArray(ids.filter(iid => g.cards[iid].zone === 'exile')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  [/^a card more if not from hand$/i, (g, m, ctx) => { if (ctx.self && ctx.self.castFrom && ctx.self.castFrom !== 'hand') G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Twinned Vision (flashback: two in all)
  [/^create a black lotus$/i, g => { G.createToken(g, { custom: true, name: 'Black Lotus', typeLine: 'Token Artifact', text: '{T}, Sacrifice this artifact: Add three mana of any one color.' }, { quiet: true }); }], // Arzakon
  [/^hostile takeover$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const theirs = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (theirs) { const x = stats(theirs, factsOf(theirs, defOf)); pumpBy(theirs, 1 - x.pow, 1 - x.tou); } const mine = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (mine) { const x = stats(mine, factsOf(mine, defOf)); if (x.tou < 4) pumpBy(mine, Math.max(0, 4 - x.pow), 4 - x.tou); } return runEffect(g, 'four damage to everything', ctx); }], // (3 damage read as the Splatter row's 4)
  [/^tide resets$/i, (g, m, ctx) => { const me = ctx.self; if (me && ((me.counters || {}).tide || 0) >= 4) me.counters.tide = 0; }, (m, ctx) => !!ctx.self],
  [/^nael scries$/i, (g, m, ctx) => { const types = ['plains', 'island', 'swamp', 'mountain', 'forest'].filter(k => permanents(g).some(c => G.isLand(c) && isA(c, k))).length; if (types) runEffect(g, `scry ${types}`, ctx); if (types >= 5) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Nael (scry X)
  [/^appraiser digs$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const t = [o, g].filter(x => x && x.zones).find(x => x.zones.graveyard.some(iid => G.isCreature(x.cards[iid]))); if (!t) return; const c = t.zones.graveyard.map(iid => t.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; G.move(t, c.iid, 'exile'); const ids = g.zones.library.slice(0, 3); if (!ids.length) return; const rest = () => ids.filter(iid => g.cards[iid].zone === 'library').forEach(iid => G.move(g, iid, 'graveyard')); if (ctx.choose) { const out = youPick(g, ctx, { from: 'library', ids, fn: 'toHand', title: 'Put which card into your hand? (the rest go to your graveyard)' }); rest(); return out; } const best = [...ids].sort((a, b) => (G.isLand(g.cards[a]) ? -1 : cmcOfInst(g.cards[a], defOf)) - (G.isLand(g.cards[b]) ? -1 : cmcOfInst(g.cards[b], defOf))).pop(); G.move(g, best, 'hand'); rest(); }], // Corpse Appraiser (their creature card first)
  [/^dromar bounces a color$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const score = k => creatures(o, c => colorsOfInst(c, defOf).includes(k)).length - creatures(g, c => colorsOfInst(c, defOf).includes(k)).length; const k = ['W', 'U', 'B', 'R', 'G'].sort((a, b) => score(b) - score(a))[0]; if (score(k) <= 0 || !G.autoPay(JSON.parse(JSON.stringify(g)), '{2}{U}')) return; G.autoPay(g, '{2}{U}'); [g, o].forEach(t => creatures(t, c => colorsOfInst(c, defOf).includes(k)).forEach(c => G.move(t, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'))); }], // Dromar (the color that hurts them most)
  [/^surveyor digs$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 5); const pick = ids.map(iid => g.cards[iid]).filter(c => G.isLand(c) || /\{X\}/.test(c.mana || '')).sort((a, b) => (G.isLand(a) ? 0 : 1) - (G.isLand(b) ? 0 : 1)).pop(); if (pick) G.move(g, pick.iid, 'hand'); G.shuffleArray(ids.filter(iid => g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }], // Paradox Surveyor
  [/^draw if nothing from hand$/i, (g, m, ctx) => { if (g.spellTurn === g.turn && (g.castThisTurn || []).some(c => !c.from || c.from === 'hand')) return; G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Jem Lightfoote
  [/^create feroz's ban$/i, g => { G.createToken(g, { custom: true, name: "Feroz's Ban", typeLine: 'Token Artifact', text: 'Permanent spells cost {2} more to cast.' }, { quiet: true }); }],
  // ---- Blue cards, batch 17, chunk 2 (settleNear) ----
  [/^they sacrifice their worst creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }],
  [/^last stand$/i, (g, m, ctx) => { const n = k => permanents(g).filter(c => isA(c, k)).length; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) { addLife(game, g === game ? 'opp' : 'you', -2 * n('swamp')); addLife(game, g === game ? 'you' : 'opp', 2 * n('plains')); } const o = otherOf(g, ctx) || otherTable(g); const d = n('mountain'); const defOf = defOfCtx(ctx); const c = d && o && o.zones && (creatures(o).filter(x => stats(x, factsOf(x, defOf)).tou <= d).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]); if (c) PICKED.burnN(g, [c.iid], ctx, { n: d }); for (let i = 0; i < n('forest'); i++) G.createToken(g, { custom: true, name: 'Saproling', typeLine: 'Token Creature — Saproling', pt: '1/1', text: '' }, { quiet: true }); return runEffect(g, 'loot per island', ctx); }],
  [/^gain your hand minus four$/i, (g, m, ctx) => { const n = g.zones.hand.length - 4; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (n > 0 && game) addLife(game, g === game ? 'you' : 'opp', n); }],
  [/^circu exiles their top$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const top = o && o.zones && o.zones.library[0]; if (top) { G.move(o, top, 'exile'); if (ctx.self) o.cards[top].exiledWith = ctx.self.iid; } }],
  [/^an artifact becomes an 8\/8$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => isA(x, 'artifact') && !G.isCreature(x)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; if (c) c.becomes = { pt: '8/8', types: ['artifact', 'creature', 'robot', 'villain'], kw: [], forever: true }; }], // Doc Ock (your cheapest)
  [/^tap all their permanents$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) permanents(o).forEach(c => { c.tapped = true; }); }],
  [/^dig two, take one$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 2); if (!ids.length) return; const rest = () => ids.filter(iid => g.cards[iid].zone === 'library').forEach(iid => G.move(g, iid, 'graveyard')); if (ctx.choose) { const out = youPick(g, ctx, { from: 'library', ids, fn: 'toHand', title: 'Put which card into your hand? (the other goes to your graveyard)' }); rest(); return out; } const defOf = defOfCtx(ctx); const best = [...ids].sort((a, b) => (G.isLand(g.cards[a]) ? -1 : cmcOfInst(g.cards[a], defOf)) - (G.isLand(g.cards[b]) ? -1 : cmcOfInst(g.cards[b], defOf))).pop(); G.move(g, best, 'hand'); rest(); }], // Ral's Outburst
  [/^untap your other merfolk$/i, (g, m, ctx) => creatures(g, c => c !== ctx.self && isA(c, 'merfolk')).forEach(c => { c.tapped = false; })],
  [/^canal clues$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (![g, o].filter(Boolean).some(t => (t.deathsThisTurn || []).length)) return; runEffect(g, 'you gain 2 life', ctx); runEffect(g, 'surveil 2', ctx); return runEffect(g, 'investigate', ctx); }], // Drag the Canal
  [/^one returns attacking$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.move(g, c.iid, 'battlefield', { put: true }); Object.assign(c, { tapped: true, tappedFor: null, attacking: true }); }], // Yore-Tiller Nephilim
  [/^they mill one$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.mill(o, 1); }],
  [/^spidey refills$/i, (g, m, ctx) => { const before = g.discardTurn === g.turn ? g.discardCount || 0 : 0; const h = g.zones.hand.slice(); h.forEach(iid => G.move(g, iid, 'graveyard')); const n = before + h.length; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }], // Astonishing Spider-Man (always)
  [/^move one of your counters$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const from = creatures(g, c => ((c.counters || {})['+1/+1'] || 0) > 0).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; const to = creatures(g, c => c !== from).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!from || !to) return; from.counters['+1/+1']--; G.counter(g, to.iid, '+1/+1', 1, { effect: true }); }], // Combine Guildmage
  [/^discard lands to burn$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const lands = g.zones.hand.filter(iid => G.isLand(g.cards[iid])); const keep = permanents(g).filter(G.isLand).length >= 5 ? 0 : 1; const out = lands.slice(keep); const o = otherOf(g, ctx) || otherTable(g); if (!out.length || !o || !o.zones || !creatures(o).length) return; out.forEach(iid => G.move(g, iid, 'graveyard')); const n = 2 * out.length; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'damageN', n, title: `Deal ${n} damage to which creature?` }); const c = creatures(o).filter(x => stats(x, factsOf(x, defOf)).tou <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0] || creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.burnN(g, [c.iid], ctx, { n }); }], // Borborygmos and Fblthp (keeps a land under five)
  [/^immard charges$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; if (((me.counters || {}).charge || 0) > 0) { me.counters.charge--; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -4); } else G.counter(g, me.iid, 'charge', 1, { effect: true }); }, (m, ctx) => !!ctx.self], // Immard (4 to their face when it removes one)
  [/^a giant reveal burns$/i, (g, m, ctx) => { if (!g.zones.hand.some(iid => isA(g.cards[iid], 'giant'))) return; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -2); }],
  [/^create an etherium cell$/i, g => { G.createToken(g, { custom: true, name: 'Etherium Cell', typeLine: 'Token Artifact', text: '{T}, Sacrifice this token: Add one mana of any color.' }, { quiet: true }); }],
  [/^gain life per their hand$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const n = o && o.zones ? o.zones.hand.length : 0; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (n && game) addLife(game, g === game ? 'you' : 'opp', n); }],
  [/^kotose takes a card$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = o.zones.graveyard.map(iid => o.cards[iid]).filter(x => !(G.isLand(x) && /\bbasic\b/i.test(x.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; const name = c.name; ['hand', 'library'].forEach(z => o.zones[z].filter(iid => o.cards[iid].name === name).forEach(iid => G.move(o, iid, 'exile'))); takeCard(o, c.iid, g, 'hand', { quiet: true, defOf }); G.shuffle(o); }], // Kotose (one copy into your hand)
  [/^big spell grows this$/i, (g, m, ctx) => { const sp = ctx.castSpell; const me = ctx.self; if (me && sp && cmcOfInst(sp, defOfCtx(ctx)) >= 5) G.counter(g, me.iid, '+1/+1', 3, { effect: true }); }], // Spectacular Skywhale (keeps the +3/+0 too)
  [/^loot per island$/i, (g, m, ctx) => { const n = permanents(g).filter(c => isA(c, 'island')).length; if (!n) return; G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); for (let i = 0; i < n; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); } }], // Last Stand
  [/^fate transfer$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const to = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; const from = o && o.zones && creatures(o, c => ((c.counters || {})['+1/+1'] || 0) > 0).sort((a, b) => b.counters['+1/+1'] - a.counters['+1/+1'])[0]; if (from && to) { const n = from.counters['+1/+1']; from.counters['+1/+1'] = 0; G.counter(g, to.iid, '+1/+1', n, { effect: true }); return; } const bad = creatures(g, c => ((c.counters || {})['-1/-1'] || 0) > 0)[0]; const foe = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (bad && foe) { const n = bad.counters['-1/-1']; bad.counters['-1/-1'] = 0; G.counter(o, foe.iid, '-1/-1', n, { effect: true }); } }], // (their +1/+1 counters to yours, or your -1/-1 counters to theirs)
  [/^nashi recasts$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => !G.isLand(x) && (isA(x, 'rat') || /\blegendary\b/i.test(front(x.typeLine || '')))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; G.move(g, c.iid, 'exile'); if (/\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))) runEffect(g, spellText(c, defOf), { ...ctx, self: c }); else if (G.autoPay(JSON.parse(JSON.stringify(g)), c.mana || '{0}')) { G.autoPay(g, c.mana || '{0}'); G.createToken(g, { id: c.id, name: c.name, typeLine: front(c.typeLine) }, { quiet: true }); } }], // Nashi (pays for the copy)
  [/^necromaster pays$/i, (g, m, ctx) => { if (!G.autoPay(JSON.parse(JSON.stringify(g)), '{2}')) return; G.autoPay(g, '{2}'); G.createToken(g, { custom: true, name: 'Zombie', typeLine: 'Token Creature — Zombie', pt: '2/2', text: '' }, { quiet: true }); const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.mill(o, 2); }],
  // ---- Blue cards, batch 17, chunk 1 (settleNear) ----
  [/^a spirit attacks for the combat$/i, g => { const tok = G.createToken(g, { custom: true, name: 'Spirit', typeLine: 'Token Creature — Spirit', pt: '4/4', text: 'Flying' }, { quiet: true }); if (tok) Object.assign(tok, { tapped: true, tappedFor: null, attacking: true, exileAfterCombat: true }); }], // Dorothea's Retribution
  [/^respite settles$/i, g => { const t = g.lastTarget; const c = t && t.s && t.s.cards[t.iid]; if (!c || c.zone !== 'battlefield') return; if (t.s === g) G.counter(g, c.iid, '+1/+1', 1, { effect: true }); else c.tapped = true; }],
  [/^shanna draws$/i, (g, m, ctx) => { const gained = g.gainTurn === g.turn ? g.gainedLife || 0 : 0; let x = 0; while (x < gained && G.autoPay(JSON.parse(JSON.stringify(g)), `{${x + 1}}`)) x++; if (!x) return; G.autoPay(g, `{${x}}`); G.drawCards(g, x, isOpps(gameOf(g, ctx) || g, g)); }], // Shanna, Purifying Blade
  [/^believe$/i, g => { const top = g.cards[g.zones.library[0]]; if (!top) return; G.move(g, top.iid, G.isCreature(top) ? 'battlefield' : 'hand', G.isCreature(top) ? { put: true } : {}); }],
  [/^zombies for the dead$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const n = [g, o].filter(Boolean).reduce((k, t) => k + (t.deathsThisTurn || []).length, 0); for (let i = 0; i < n; i++) { const tk = G.createToken(g, { custom: true, name: 'Zombie', typeLine: 'Token Creature — Zombie', pt: '2/2', text: '' }, { quiet: true }); if (tk) tk.tapped = true; } }], // Nevinyrral
  [/^vision quest$/i, (g, m, ctx) => { const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const defOf = defOfCtx(ctx); const c = [...g.zones.library, ...g.zones.graveyard].map(iid => g.cards[iid]).filter(y => G.isCreature(y) && isA(y, 'artifact') && cmcOfInst(y, defOf) <= x).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { const fromLib = c.zone === 'library'; G.move(g, c.iid, 'battlefield', { put: true }); if (x) G.counter(g, c.iid, '+1/+1', x, { effect: true }); if (x >= 4) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; if (fromLib) G.shuffle(g); } }],
  [/^two copies of the dead ooze$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(y => isA(y, 'ooze') && G.isCreature(y)).pop(); if (c) for (let i = 0; i < 2; i++) G.copyAsToken(g, c.iid); }], // Uugguu (full-size copies)
  [/^homer mills$/i, (g, m, ctx) => { const n = 2 * creatures(g, c => ['crab', 'lobster', 'nautilus', 'starfish', 'trilobite'].some(k => isA(c, k))).length; const o = otherOf(g, ctx) || otherTable(g); if (n && o && o.zones) G.mill(o, n); }], // Homer (the opponent)
  [/^take counters for cards$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => ((b.counters || {})['+1/+1'] || 0) - ((a.counters || {})['+1/+1'] || 0))[0]; const n = c ? (c.counters || {})['+1/+1'] || 0 : 0; if (!n) return; c.counters['+1/+1'] = 0; G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }], // Take
  [/^a discarded land comes back tapped$/i, g => { const c = g.cards[g.zones.graveyard[g.zones.graveyard.length - 1]]; if (c && G.isLand(c)) { G.move(g, c.iid, 'battlefield', { put: true }); c.tapped = true; } }], // Silvan Reveler
  [/^find the animus$/i, g => { const iid = ['graveyard', 'hand', 'library'].flatMap(z => g.zones[z]).find(i => g.cards[i].name === 'The Animus'); if (iid) G.move(g, iid, 'battlefield', { put: true }); G.shuffle(g); }], // Shaun & Rebecca
  [/^three to the graveyard draws$/i, (g, m, ctx) => { const n = (g.milledTurn === g.turn ? g.milledCount || 0 : 0) + (g.discardTurn === g.turn ? g.discardCount || 0 : 0); if (n >= 3) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Dimir Strandcatcher (milled + discarded)
  [/^hama takes a spell$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = o.zones.graveyard.map(iid => o.cards[iid]).filter(x => !G.isLand(x) && !G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) takeCard(o, c.iid, g, 'hand', { quiet: true, defOf }); }], // Hama (into your hand; cast normally)
  [/^tender makes a fractal$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.counterTurn !== g.turn) return; const tk = G.createToken(g, { custom: true, name: 'Fractal', typeLine: 'Token Creature — Fractal', pt: '0/0', text: '' }, { quiet: true }); if (tk) G.counter(g, tk.iid, '+1/+1', 3, { effect: true }); }, (m, ctx) => !!ctx.self], // Fractal Tender
  [/^blast of genius$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); G.drawCards(g, 3, isOpps(game || g, g)); const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0] || g.cards[worstInHand(g)]; if (!c) return; const n = cmcOfInst(c, defOf); G.move(g, c.iid, 'graveyard'); if (game && n) addLife(game, g === game ? 'opp' : 'you', -n); }], // (their face; your costliest card)
  [/^beck watches$/i, g => { g.beckTurn = g.turn; }],
  [/^this creature is protected from (\w+) ?(\w*)$/i, (g, m, ctx) => { const me = ctx.self; if (me) me.pump = { pow: 0, tou: 0, ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), `protection from ${m[1].toLowerCase()}`, ...(m[2] ? [`protection from ${m[2].toLowerCase()}`] : [])])] }; }, (m, ctx) => !!ctx.self],
  [/^disciple trades$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const hand = g.zones.hand.map(iid => g.cards[iid]).filter(c => !G.isLand(c)); for (const c of hand.sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))) { const v = cmcOfInst(c, defOf); const hit = g.zones.library.map(iid => g.cards[iid]).filter(x => !G.isLand(x) && cmcOfInst(x, defOf) === v).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (hit && worthOf(hit, defOf) > worthOf(c, defOf)) { G.move(g, c.iid, 'graveyard'); G.move(g, hit.iid, 'hand'); G.shuffle(g); return; } } }], // Disciple of Deceit (only for a better card)
  [/^tetsuo strikes$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const n = me ? Math.max(0, ...permanents(g).filter(c => c.attachedTo === me.iid && isA(c, 'equipment')).map(c => cmcOfInst(c, defOf))) : 0; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (n && game) addLife(game, g === game ? 'opp' : 'you', -n); }],
  [/^tetsuo casts$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const n = me ? Math.max(0, ...permanents(g).filter(c => c.attachedTo === me.iid && isA(c, 'equipment')).map(c => cmcOfInst(c, defOf))) : 0; const c = g.zones.hand.map(iid => g.cards[iid]).filter(y => /\b(instant|sorcery)\b/i.test(front(y.typeLine || '')) && cmcOfInst(y, defOf) <= n).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) castFree(g, c, ctx, defOf); }],
  [/^covetous urge$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = [...o.zones.hand, ...o.zones.graveyard].map(iid => o.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) takeCard(o, c.iid, g, 'hand', { quiet: true, defOf }); }], // (into your hand; normal colors)
  [/^yours become ten-ten$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); creatures(g).forEach(c => { const x = stats(c, factsOf(c, defOf)); pumpBy(c, 10 - x.pow, 10 - x.tou); c.pump = { ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'trample'])] }; }); }], // Oko, the Trickster
  [/^culmination of studies$/i, (g, m, ctx) => { const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const ids = g.zones.library.slice(0, x); ids.forEach(iid => G.move(g, iid, 'exile')); const cards = ids.map(iid => g.cards[iid]); cards.filter(c => G.isLand(c)).forEach(() => runEffect(g, 'create a treasure token', ctx)); const blue = cards.filter(c => colorsOfInst(c, defOf).includes('U')).length; if (blue) G.drawCards(g, blue, isOpps(game || g, g)); const red = cards.filter(c => colorsOfInst(c, defOf).includes('R')).length; if (red && game) addLife(game, g === game ? 'opp' : 'you', -red); }],
  [/^sanar reveals$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const cols = [...new Set(permanents(g).flatMap(c => colorsOfInst(c, defOf)))]; let left = cols.length; const seen = []; for (const iid of g.zones.library.slice()) { if (!left) break; seen.push(iid); if (!G.isLand(g.cards[iid])) left--; } const took = new Set(); cols.forEach(k => { const c = seen.map(i => g.cards[i]).find(x => !took.has(x.iid) && !G.isLand(x) && colorsOfInst(x, defOf).includes(k)); if (c) took.add(c.iid); }); took.forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].playable = { turn: g.turn }; }); G.shuffle(g); }], // Sanar
  // ---- Blue cards, batch 16, chunk 3 (settleNear) ----
  [/^your main type gets three$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const tally = {}; creatures(g).forEach(c => (front(c.typeLine || '').split(/\s+[—-]\s+/)[1] || '').split(/\s+/).filter(Boolean).forEach(k => { tally[k.toLowerCase()] = (tally[k.toLowerCase()] || 0) + 1; })); const best = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0]; if (best) creatures(g, c => isA(c, best)).forEach(c => pumpBy(c, 3, 3)); }], // Karona (your most common type)
  [/^the fewest get a salamander$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const ts = [g, o].filter(t => t && t.zones); const min = Math.min(...ts.map(t => creatures(t).length)); ts.filter(t => creatures(t).length === min).forEach(t => G.createToken(t, { custom: true, name: 'Salamander Warrior', typeLine: 'Token Creature — Salamander Warrior', pt: '4/3', text: '' }, { quiet: true })); }], // Gor Muldrak
  [/^nathan drake digs$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const mine = g.zones.library[0]; if (mine) { G.move(g, mine, 'exile'); g.cards[mine].playable = { turn: g.turn }; } const top = o && o.zones && o.zones.library[0]; if (top) { G.move(o, top, 'exile'); const c = takeCard(o, top, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (c) c.playable = { turn: g.turn }; } }], // (both playable this turn)
  [/^adventures from the milled$/i, g => g.zones.graveyard.slice(-7).filter(iid => /adventure/i.test(g.cards[iid].typeLine || '')).forEach(iid => G.move(g, iid, 'hand'))], // Seek Thrills
  [/^an artifact becomes a 5\/5$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => isA(x, 'artifact') && !G.isCreature(x)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0] || permanents(g).filter(x => isA(x, 'artifact')).sort((a, b) => stats(a, factsOf(a, defOf)).pow - stats(b, factsOf(b, defOf)).pow)[0]; if (c) c.becomes = { pt: '5/5', types: ['artifact', 'creature'], kw: [], forever: true }; }], // Tezzeret, Agent of Bolas (your cheapest noncreature artifact)
  [/^niambi bounces$/i, (g, m, ctx) => { if (!ctx.choose) return; const ids = creatures(g, c => c !== ctx.self).map(c => c.iid); return youPick(g, ctx, { ids, min: 0, fn: 'bounceGain', title: 'Return which creature (you gain its mana value in life)?' }); }], // (Opp keeps its creatures)
  [/^they discard their best nonland card$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); G.log(g, `${nameOfSrc(ctx)}: their hand is ${o.zones.hand.map(i => o.cards[i].name).join(', ') || 'empty'}.`); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'hand', ids: o.zones.hand.filter(iid => !G.isLand(o.cards[iid])), fn: 'discardTheirs', title: 'They discard which card?' }); const c = o.zones.hand.map(iid => o.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(o, c.iid, 'graveyard'); }], // Deceit
  [/^they bounce one of theirs$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = permanents(o).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'); }], // Blizzard Specter (their cheapest)
  [/^dark intimations$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (o && o.zones) { const c = permanents(o).filter(x => G.isCreature(x) || isPlaneswalker(x)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); const w = worstInHand(o); if (w) G.move(o, w, 'graveyard'); } const back = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) || isPlaneswalker(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (back) G.move(g, back.iid, 'hand'); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^six lands make it six$/i, (g, m, ctx) => { if (permanents(g).filter(G.isLand).length < 6) return; const t = g.lastTarget; const c = t && t.s && t.s.cards[t.iid]; if (c && c.becomes) c.becomes = { ...c.becomes, pt: '6/6' }; }], // Genemorph Imago
  [/^discover by the exiled$/i, (g, m, ctx) => { const c = g.cards[g.zones.exile[g.zones.exile.length - 1]]; const n = c ? cmcOfInst(c, defOfCtx(ctx)) : 0; return runEffect(g, `discover ${n}`, ctx); }], // Ellie and Alan
  [/^jetsam$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.mill(o, 3); return runEffect(g, 'jetsam casts', ctx); }],
  [/^jetsam casts$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = o.zones.graveyard.map(iid => o.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'graveyard', { quiet: true, defOf }); if (mine) castFree(g, mine, ctx, defOf); }],
  [/^tap and goad their worst$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) { c.tapped = true; goad(o, c); } }], // Fell Beast's Shriek (they choose their worst)
  [/^evelyn collects$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const mine = g.zones.library[0]; if (mine) { G.move(g, mine, 'exile'); g.cards[mine].playable = { turn: g.turn }; } const top = o && o.zones && o.zones.library[0]; if (top) G.move(o, top, 'exile'); }], // (your own card, this turn)
  [/^exile five of their graveyard$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) o.zones.graveyard.slice(-5).forEach(iid => G.move(o, iid, 'exile')); }], // Lochmere Serpent
  [/^discard nonland to deal (\d+)$/i, (g, m, ctx) => { const n = Number(m[1]); const defOf = defOfCtx(ctx); const nl = g.zones.hand.map(iid => g.cards[iid]).filter(c => !G.isLand(c)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; const o = otherOf(g, ctx) || otherTable(g); if (!nl || !o || !o.zones || !creatures(o).length) return; G.move(g, nl.iid, 'graveyard'); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'damageN', n, title: `Deal ${n} damage to which creature?` }); const c = creatures(o).filter(x => stats(x, factsOf(x, defOf)).tou <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.burnN(g, [c.iid], ctx, { n }); }], // Hypothesizzle
  [/^uldaros recasts$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); let left = 6; g.zones.graveyard.map(iid => g.cards[iid]).filter(c => /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).forEach(c => { const v = cmcOfInst(c, defOf); if (v > left) return; left -= v; G.move(g, c.iid, 'exile'); runEffect(g, spellText(c, defOf), { ...ctx, self: c }); }); }], // Uldaros Theorix (its instants and sorceries)
  [/^yours fly and double strike$/i, g => creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'flying', 'double strike'])] }; })], // Flying Crane Technique
  [/^steal their worst creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const c = creatures(o, x => !x.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) gainControl(o, c.iid, g, defOf); }], // Riches
  [/^lara finds a relic$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const pick = t => t && t.zones && t.zones.graveyard.map(iid => t.cards[iid]).find(c => /\blegendary\b/i.test(front(c.typeLine || '')) && (isA(c, 'artifact') || G.isLand(c))); const c = pick(g); if (c) { G.move(g, c.iid, 'exile'); c.playable = { turn: g.turn }; return; } const t = pick(o); if (t) G.move(o, t.iid, 'exile'); }], // Lara Croft (yours to play; theirs just exiled)
  [/^dig five, take one$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 5); if (!ids.length) return; const rest = () => G.shuffleArray(ids.filter(iid => g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); if (ctx.choose) { const out = youPick(g, ctx, { from: 'library', ids, fn: 'toHand', title: 'Put which card into your hand? (the rest go to the bottom)' }); rest(); return out; } const defOf = defOfCtx(ctx); const best = [...ids].sort((a, b) => (G.isLand(g.cards[a]) ? -1 : cmcOfInst(g.cards[a], defOf)) - (G.isLand(g.cards[b]) ? -1 : cmcOfInst(g.cards[b], defOf))).pop(); G.move(g, best, 'hand'); rest(); }], // Creative Outburst
  [/^gandalf casts$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const x = 2 * creatures(g, c => isA(c, 'wizard') && /\blegendary\b/i.test(front(c.typeLine || ''))).length; const c = g.zones.hand.map(iid => g.cards[iid]).filter(y => /\b(instant|sorcery)\b/i.test(front(y.typeLine || '')) && cmcOfInst(y, defOf) <= x).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) castFree(g, c, ctx, defOf); }], // Gandalf, Party Guest
  [/^equip the newcomer$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const host = g.lastEntered && g.cards[g.lastEntered.iid]; const eq = permanents(g).find(c => isA(c, 'equipment') && !c.attachedTo); if (host && eq && G.isCreature(host)) G.attach(g, eq.iid, host.iid, attachBonus(oracleText(eq, defOf))); }], // Sokka and Suki
  [/^an artifact from the milled$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.slice(-3).map(iid => g.cards[iid]).filter(x => isA(x, 'artifact')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(g, c.iid, 'hand'); }], // Tetzin
  // ---- Blue cards, batch 16, chunk 2 (settleNear) ----
  [/^vortex burns$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.drawCards(o, 2, isOpps(game || g, o)); const n = (o && o.drawnThisTurn) || 0; if (game && n) addLife(game, g === game ? 'opp' : 'you', -n); }], // Cerebral Vortex (the opponent drew)
  [/^zombie drain and mill$/i, (g, m, ctx) => { const x = creatures(g, c => isA(c, 'zombie')).length; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const o = otherOf(g, ctx) || otherTable(g); if (!x) return; if (game) addLife(game, g === game ? 'opp' : 'you', -x); if (o && o.zones) G.mill(o, x); }],
  [/^beacon bolt$/i, (g, m, ctx) => { const n = [...g.zones.exile, ...g.zones.graveyard].filter(iid => /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || '')) && g.cards[iid] !== ctx.self).length; const o = otherOf(g, ctx) || otherTable(g); if (!n || !o || !o.zones) return; const ids = creatures(o).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'damageN', n, title: `Deal ${n} damage to which creature?` }); const defOf = defOfCtx(ctx); const c = creatures(o).filter(x => stats(x, factsOf(x, defOf)).tou <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.burnN(g, [c.iid], ctx, { n }); }],
  [/^find an instant and a sorcery$/i, g => { ['instant', 'sorcery'].forEach(k => { const c = g.zones.library.find(iid => new RegExp(`\\b${k}\\b`, 'i').test(front(g.cards[iid].typeLine || ''))); if (c) G.move(g, c, 'hand'); }); G.shuffle(g); }], // Invent
  [/^cecily attacks$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); G.drawCards(g, 1, isOpps(game || g, g)); if (game) addLife(game, g === game ? 'you' : 'opp', -1); if (g.zones.hand.length < 11) return; const defOf = defOfCtx(ctx); const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) castFree(g, c, ctx, defOf); }], // Cecily, Haunted Mage
  [/^krang casts$/i, (g, m, ctx) => { const me = ctx.self; const o = otherOf(g, ctx) || otherTable(g); if (!me || !o || !o.zones) return; const defOf = defOfCtx(ctx); const c = o.zones.exile.map(iid => o.cards[iid]).filter(x => x.exiledWith === me.iid && !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf }); if (mine) castFree(g, mine, ctx, defOf); }], // Krang & Shredder (the "left the battlefield" check isn't kept)
  [/^applied geometry$/i, (g, m, ctx) => { const tk = G.createToken(g, { custom: true, name: 'Fractal', typeLine: 'Token Creature — Fractal', pt: '0/0', text: '' }, { quiet: true }); if (tk) G.counter(g, tk.iid, '+1/+1', 6, { effect: true }); }], // (a 0/0 Fractal with six counters; not a copy)
  [/^they discard their hand$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) o.zones.hand.slice().forEach(iid => G.move(o, iid, 'graveyard')); }],
  [/^atris piles$/i, g => { const ids = g.zones.library.slice(0, 3); ids.forEach((iid, i) => G.move(g, iid, i < 2 ? 'hand' : 'graveyard')); }], // (two cards to your hand)
  [/^brilliant ultimatum$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 5); ids.forEach(iid => G.move(g, iid, 'exile')); const cards = ids.map(iid => g.cards[iid]); const spells = cards.filter(c => !G.isLand(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 3); spells.forEach(c => castFree(g, c, ctx, defOf)); const land = cards.find(c => G.isLand(c)); if (land && !g.landTurn) G.move(g, land.iid, 'battlefield', { put: true }); }], // (the best three spells and a land)
  [/^bolas taxes$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!o || !o.zones || !game) return; const defOf = defOfCtx(ctx); if (o === game) { const w = worstInHand(o); if (w) return G.move(o, w, 'graveyard'); const p = permanents(o).filter(c => !G.isLand(c) && !c.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (p) return G.move(o, p.iid, 'graveyard'); } addLife(game, o === game ? 'opp' : 'you', -3); }], // Nicol Bolas, the Deceiver (you lose the life)
  [/^a full party adds two$/i, g => { if (partyOf(g).length >= 4) creatures(g).forEach(c => pumpBy(c, 2, 0)); }],
  [/^draw per artifact$/i, (g, m, ctx) => { const n = permanents(g).filter(c => isA(c, 'artifact')).length; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^drain per artifact$/i, (g, m, ctx) => { const x = permanents(g).filter(c => isA(c, 'artifact')).length; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!x || !game) return; addLife(game, g === game ? 'opp' : 'you', -x); addLife(game, g === game ? 'you' : 'opp', x); }],
  [/^lie in wait$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const back = g.cards[g.zones.hand[g.zones.hand.length - 1]]; const n = back && G.isCreature(back) ? Math.max(0, stats(back, factsOf(back, defOf)).pow) : 0; const o = otherOf(g, ctx) || otherTable(g); if (!n || !o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'damageN', n, title: `Deal ${n} damage to which creature?` }); const c = creatures(o).filter(x => stats(x, factsOf(x, defOf)).tou <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.burnN(g, [c.iid], ctx, { n }); }],
  [/^dragonhunt$/i, (g, m, ctx) => { G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); const defOf = defOfCtx(ctx); const nl = g.zones.hand.map(iid => g.cards[iid]).filter(c => !G.isLand(c)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; const o = otherOf(g, ctx) || otherTable(g); if (!nl || !o || !o.zones || !creatures(o).length) return; G.move(g, nl.iid, 'graveyard'); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'damageN', n: 3, title: 'Deal 3 damage to which creature?' }); const c = creatures(o).filter(x => stats(x, factsOf(x, defOf)).tou <= 3).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.burnN(g, [c.iid], ctx, { n: 3 }); }], // Glacial Dragonhunt (its cheapest nonland card)
  [/^raff taps two$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const free = creatures(g, c => !c.tapped && !c.attacking && c !== ctx.self).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)); if (free.length < 2) return; free.slice(0, 2).forEach(c => { c.tapped = true; }); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Raff
  [/^vadrok recasts$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.graveyard.filter(iid => !G.isLand(g.cards[iid]) && !G.isCreature(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) <= 3); if (ctx.choose) return youPick(g, ctx, { from: 'graveyard', ids, min: 0, fn: 'castGraveFree', title: 'Cast which card (noncreature, mana value 3 or less)?' }); const c = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; if (c) PICKED.castGraveFree(g, [c], ctx); }],
  [/^grasping tentacles$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); G.mill(o, 8); const a = o.zones.graveyard.map(iid => o.cards[iid]).filter(c => isA(c, 'artifact')).sort((x, y) => cmcOfInst(y, defOf) - cmcOfInst(x, defOf))[0]; if (!a) return; const mine = takeCard(o, a.iid, g, 'graveyard', { quiet: true, defOf }); if (mine) G.move(g, mine.iid, 'battlefield', { put: true }); }],
  [/^discard two unless a spell$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const sp = g.zones.hand.map(iid => g.cards[iid]).filter(c => /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; if (sp) return G.move(g, sp.iid, 'graveyard'); for (let i = 0; i < 2; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); } }], // Practical Research
  [/^create (x|a) shard tokens?$/i, (g, m, ctx) => { const n = m[1].toLowerCase() === 'a' ? 1 : (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; for (let i = 0; i < n; i++) G.createToken(g, { custom: true, name: 'Shard', typeLine: 'Token Enchantment — Shard', text: '{2}, Sacrifice this token: Scry 1, then draw a card.' }, { quiet: true }); }], // Niko Aris
  [/^niko shatters$/i, (g, m, ctx) => { const n = 2 * (g.drawnThisTurn || 0); const o = otherOf(g, ctx) || otherTable(g); if (!n || !o || !o.zones) return; const ids = creatures(o, c => c.tapped).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'damageN', n, title: `Deal ${n} damage to which tapped creature?` }); const defOf = defOfCtx(ctx); const c = creatures(o, x => x.tapped).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.burnN(g, [c.iid], ctx, { n }); }],
  [/^big spell copies this$/i, (g, m, ctx) => { const sp = ctx.castSpell; const me = ctx.self; if (me && sp && cmcOfInst(sp, defOfCtx(ctx)) >= 5) G.copyAsToken(g, me.iid); }], // Colorstorm Stallion (its mana value)
  [/^flicker an artifact and a creature of yours$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); if (ctx.choose) return youPick(g, ctx, { ids: permanents(g).filter(c => isA(c, 'artifact') || G.isCreature(c)).map(c => c.iid), min: 0, max: 2, fn: 'flickerMine', title: 'Flicker up to one artifact and one creature of yours' }); const c = creatures(g, x => !x.token && !x.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.flickerMine(g, [c.iid], ctx); }], // Don & Leo
  // ---- Blue cards, batch 16, chunk 1 (settleNear) ----
  [/^ultimecia transforms$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.flipped || g.zones.graveyard.length < 8 || !G.autoPay(JSON.parse(JSON.stringify(g)), '{4}{U}{U}{B}{B}')) return; G.autoPay(g, '{4}{U}{U}{B}{B}'); g.zones.graveyard.slice(0, 8).forEach(iid => G.move(g, iid, 'exile')); transformNow(g, me, defOfCtx(ctx)); return runEffect(g, 'take an extra turn after this one', ctx); }, (m, ctx) => !!ctx.self], // (pays whenever it can)
  [/^niv-mizzet guildpact$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const pairs = new Set(permanents(g).map(c => colorsOfInst(c, defOf)).filter(k => k.length === 2).map(k => [...k].sort().join(''))); const x = pairs.size; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!x || !game) return; addLife(game, g === game ? 'opp' : 'you', -x); G.drawCards(g, x, isOpps(game, g)); addLife(game, g === game ? 'you' : 'opp', x); }],
  [/^flicker one of theirs tapped$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = permanents(o).filter(c => !c.token && (G.isCreature(c) || isA(c, 'artifact'))).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, min: 0, fn: 'flickerTapped', title: 'Flicker which of theirs (it returns tapped)?' }); const c = creatures(o, x => !x.token && !x.tapped).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.flickerTapped(g, [c.iid], ctx); }], // The Mighty Thor
  [/^four damage to everything$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => G.isCreature(c) || isPlaneswalker(c)).forEach(c => { if (isPlaneswalker(c) && !G.isCreature(c)) { G.counter(t, c.iid, 'loyalty', -4); if (((c.counters || {}).loyalty || 0) <= 0) G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); return; } c.damageTaken = (c.damageTaken || 0) + 4; const x = stats(c, factsOf(c, defOf)); if (c.damageTaken >= x.tou && !x.kw.has('indestructible')) G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); })); }], // Splatter Technique
  [/^move your counters to your best$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const from = creatures(g, c => ((c.counters || {})['+1/+1'] || 0) > 0).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; const to = creatures(g, c => c !== from).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!from || !to) return; const n = from.counters['+1/+1']; from.counters['+1/+1'] = 0; G.counter(g, to.iid, '+1/+1', n, { effect: true }); }], // Bioshift (yours: weakest to best)
  [/^exile their top three with this$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; o.zones.library.slice(0, 3).forEach(iid => { G.move(o, iid, 'exile'); if (ctx.self) o.cards[iid].exiledWith = ctx.self.iid; }); }], // Ashiok, Nightmare Weaver
  [/^ashiok frees a nightmare$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const me = ctx.self; const x = (me && me.xValue) || Number(ctx.x) || 0; if (!o || !o.zones || !me) return; const defOf = defOfCtx(ctx); const c = o.zones.exile.map(iid => o.cards[iid]).filter(y => y.exiledWith === me.iid && G.isCreature(y) && (!x || cmcOfInst(y, defOf) === x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf }); if (mine) { G.move(g, mine.iid, 'battlefield', { put: true }); mine.extraTypes = [...new Set([...(mine.extraTypes || []), 'nightmare'])]; } }],
  [/^exile the opponent's hand and graveyard$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) [...o.zones.hand, ...o.zones.graveyard].forEach(iid => G.move(o, iid, 'exile')); }],
  [/^shiko recasts$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.graveyard.filter(iid => !G.isLand(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) <= 3 && g.cards[iid] !== ctx.self); if (ctx.choose) return youPick(g, ctx, { from: 'graveyard', ids, min: 0, fn: 'castGraveFree', title: 'Cast a copy of which card (mana value 3 or less)?' }); const c = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; if (c) PICKED.castGraveFree(g, [c], ctx); }],
  [/^kasmina casts$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.library.map(iid => g.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || '')) && colorsOfInst(x, defOf).some(k => k === 'G' || k === 'U')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; G.shuffle(g); if (c) { G.move(g, c.iid, 'exile'); castFree(g, c, ctx, defOf); } }],
  [/^insects for the counters$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? (me.counters || {})['+1/+1'] || 0 : 0; if (!n) return; me.counters['+1/+1'] = 0; for (let i = 0; i < n; i++) G.createToken(g, { custom: true, name: 'Insect', typeLine: 'Token Creature — Insect', pt: '1/1', text: '' }, { quiet: true }); }, (m, ctx) => !!ctx.self],
  [/^lizrog gathers counters$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; let n = 0; creatures(g, c => c !== me).forEach(c => { const k = (c.counters || {})['+1/+1'] || 0; if (k) { n += k; c.counters['+1/+1'] = 0; } }); if (n) G.counter(g, me.iid, '+1/+1', 2 * n, { effect: true }); }, (m, ctx) => !!ctx.self],
  [/^tails helps the vehicle$/i, (g, m, ctx) => { const v = g.lastEntered && g.cards[g.lastEntered.iid]; if (!v) return; if (stats(v, factsOf(v, defOfCtx(ctx))).kw.has('flying')) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); else v.extraKw = [...new Set([...(v.extraKw || []), 'flying'])]; }],
  [/^hit them for your hand size$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -g.zones.hand.length); }], // The Royal Scions
  [/^zethi stores instants$/i, (g, m, ctx) => { const me = ctx.self; const k = (me && (me.kickCount || (me.kicked ? 1 : 0))) || 0; const defOf = defOfCtx(ctx); g.zones.graveyard.map(iid => g.cards[iid]).filter(c => isA(c, 'instant')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, k).forEach(c => { G.move(g, c.iid, 'exile'); c.counters = { ...(c.counters || {}), kick: 1 }; }); }],
  [/^zethi casts the stored$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); g.zones.exile.map(iid => g.cards[iid]).filter(c => ((c.counters || {}).kick || 0) > 0).forEach(c => runEffect(g, spellText(c, defOf), { ...ctx, self: c })); }],
  [/^invasion of alara$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const seen = []; const hits = []; for (const iid of g.zones.library.slice()) { seen.push(iid); const c = g.cards[iid]; if (!G.isLand(c) && cmcOfInst(c, defOf) <= 4) { hits.push(c); if (hits.length >= 2) break; } } hits.sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)); G.shuffleArray(seen.filter(iid => !hits.some(c => c.iid === iid))).forEach(iid => G.move(g, iid, 'library', { bottom: true })); if (hits[0]) { G.move(g, hits[0].iid, 'exile'); castFree(g, hits[0], ctx, defOf); } if (hits[1]) G.move(g, hits[1].iid, 'hand'); }],
  [/^awaken the maelstrom$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); G.drawCards(g, 2, isOpps(gameOf(g, ctx) || g, g)); const a = g.zones.hand.find(iid => isA(g.cards[iid], 'artifact')); if (a) G.move(g, a, 'battlefield', { put: true }); const best = permanents(g).filter(c => !G.isLand(c)).sort((x, y) => worthOf(y, defOf) - worthOf(x, defOf))[0]; if (best) G.copyAsToken(g, best.iid); const c = creatures(g).sort((x, y) => worthOf(y, defOf) - worthOf(x, defOf))[0]; if (c) G.counter(g, c.iid, '+1/+1', 3, { effect: true }); const o = otherOf(g, ctx) || otherTable(g); const t = o && o.zones && permanents(o).filter(x => !G.isLand(x)).sort((x, y) => worthOf(y, defOf) - worthOf(x, defOf))[0]; if (t) G.move(o, t.iid, t.commander ? 'command' : 'graveyard'); }],
  [/^genku makes a fox$/i, g => { G.createToken(g, { custom: true, name: 'Fox', typeLine: 'Token Creature — Fox', pt: '2/2', text: 'Vigilance' }, { quiet: true }); }], // Genku (always the Fox)
  [/^loot opens the vault$/i, (g, m, ctx) => { const kinds = CARD_TYPE_CHOICES.filter(k => permanents(g).some(c => c !== ctx.self && !G.isLand(c) && isA(c, k))).length; g.zones.library.slice(0, kinds).forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].playable = { turn: g.turn }; }); }], // Loot, the Key to Everything
  [/^no noncreature spells for them next turn$/i, (g, m, ctx) => { const game = gameOf(g, ctx); if (game && g === game) game.lockNoncreature = true; }], // Azor (their noncreature spells, until your next turn)
  [/^saruman recasts$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const mv = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOf) : 0; if (!o || !o.zones) return; const c = o.zones.graveyard.map(iid => o.cards[iid]).filter(x => (isA(x, 'enchantment') || /\b(instant|sorcery)\b/i.test(front(x.typeLine || ''))) && cmcOfInst(x, defOf) <= mv).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; G.move(o, c.iid, 'exile'); if (/\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))) runEffect(g, spellText(c, defOf), { ...ctx, self: c }); else G.createToken(g, { id: c.id, name: c.name, typeLine: front(c.typeLine) }, { quiet: true }); }], // Saruman of Many Colors
  [/^steal all their creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) creatures(o, c => !c.commander).forEach(c => gainControl(o, c.iid, g, defOfCtx(ctx))); }],
  [/^double one of yours$/i, (g, m, ctx) => { const ids = creatures(g).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'doublePT', title: 'Double which creature\'s power and toughness?' }); const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.doublePT(g, [c.iid], ctx); }], // Dragonclaw Strike
  [/^take the top card if a creature$/i, g => { const top = g.cards[g.zones.library[0]]; if (top && G.isCreature(top)) G.move(g, top.iid, 'hand'); }], // Momir Vig
  [/^amareth matches$/i, g => { const top = g.cards[g.zones.library[0]]; const e = g.lastEntered && g.cards[g.lastEntered.iid]; if (top && e && CARD_TYPE_CHOICES.some(k => isA(top, k) && isA(e, k))) G.move(g, top.iid, 'hand'); }],
  [/^narset refills$/i, (g, m, ctx) => { const n = g.spellTurn === g.turn ? (g.castThisTurn || []).length : 0; if (n <= g.zones.hand.length && !ctx.choose) return; if (!n) return; g.zones.hand.slice().forEach(iid => G.move(g, iid, 'graveyard')); G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }], // Narset, Jeskai Waymaster (you: always; Opp when it gains)
  [/^oko loots$/i, (g, m, ctx) => { G.drawCards(g, 2, isOpps(gameOf(g, ctx) || g, g)); const k = g.crimeTurn === g.turn ? 1 : 2; for (let i = 0; i < k; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); } }],
  [/^copy each of your nonland permanents$/i, (g, m, ctx) => permanents(g).filter(c => !G.isLand(c) && c !== ctx.self).forEach(c => G.copyAsToken(g, c.iid))], // Oko, the Ringleader
  [/^ping and goad one of theirs$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'pingGoad', title: 'Ping and goad which creature?' }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.pingGoad(g, [c.iid], ctx); }], // Bjorna
  [/^guided passage$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const worst = f => g.zones.library.map(iid => g.cards[iid]).filter(f).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; [worst(c => G.isCreature(c)), worst(c => G.isLand(c)), worst(c => !G.isCreature(c) && !G.isLand(c))].filter(Boolean).forEach(c => G.move(g, c.iid, 'hand')); G.shuffle(g); }], // (the opponent picks the cheapest)
  [/^loot by its power$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 0; if (!n) return; G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); for (let i = 0; i < n; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); } }], // Horrid Shadowspinner
  [/^gain life per discard this turn$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const n = g.discardTurn === g.turn ? g.discardCount || 0 : 0; if (game && n) addLife(game, g === game ? 'you' : 'opp', n); }], // Dihada's Ploy
  [/^one of theirs is a 3\/3 frog$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'frogTurn', title: 'Which creature becomes a 3/3 Frog this turn?' }); const c = creatures(o).sort((a, b) => stats(b, factsOf(b, defOfCtx(ctx))).pow - stats(a, factsOf(a, defOfCtx(ctx))).pow)[0]; if (c) PICKED.frogTurn(g, [c.iid], ctx); }], // Omnibian
  // ---- Blue cards, batches 14-15 redo (settleNear) ----
  [/^exile three graveyard cards to fly$/i, (g, m, ctx) => { const c = ctx.self; if (!c || g.zones.graveyard.length < 3) return; g.zones.graveyard.slice(0, 3).forEach(iid => G.move(g, iid, 'exile')); PICKED.flyTurn(g, [c.iid]); }, (m, ctx) => !!ctx.self], // Psychic Frog
  [/^tiamat fetches dragons$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const seen = new Set(); const ids = g.zones.library.filter(iid => isA(g.cards[iid], 'dragon') && g.cards[iid].name !== 'Tiamat'); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, min: 0, max: 5, fn: 'tutorHand', title: 'Take up to five Dragons with different names' }); PICKED.tutorHand(g, [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf)).filter(iid => !seen.has(g.cards[iid].name) && seen.add(g.cards[iid].name)).slice(0, 5)); }],
  [/^animate an enchantment of yours$/i, (g, m, ctx) => { const ids = permanents(g).filter(c => isA(c, 'enchantment') && !isA(c, 'aura') && !G.isCreature(c)).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'zurAnimate', title: 'Which enchantment becomes a creature?' }); PICKED.zurAnimate(g, ids.slice(0, 1), ctx); }], // Zur, Eternal Schemer
  [/^two counters and flying on one of yours$/i, (g, m, ctx) => { const ids = creatures(g).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'kheruCounters', title: 'Which creature gets two +1/+1 counters and flying?' }); const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.kheruCounters(g, [c.iid]); }], // Kheru Goldkeeper
  [/^teferi slows the sunset$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const o = otherOf(g, ctx) || otherTable(g); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const c = creatures(g, x => x.tapped).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { c.tapped = false; c.tappedFor = null; } const l = permanents(g).find(x => G.isLand(x) && x.tapped); if (l) { l.tapped = false; l.tappedFor = null; } const t = o && o.zones && creatures(o, x => !x.tapped).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (t) t.tapped = true; if (game) addLife(game, g === game ? 'you' : 'opp', 2); }], // (your best tapped creature and a land; their best creature)
  [/^copy an artifact as a soldier$/i, (g, m, ctx) => { const ids = permanents(g).filter(c => isA(c, 'artifact')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'soldierCopy', title: 'Copy which artifact as a 1/1 Soldier?' }); const c = permanents(g).filter(x => ids.includes(x.iid)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) PICKED.soldierCopy(g, [c.iid]); }], // Urza, Prince of Kroog
  [/^tasha takes a page$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const c = o.zones.graveyard.map(iid => o.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf }); if (mine) mine.counters = { ...(mine.counters || {}), page: 1 }; }],
  [/^cast a page for free$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.exile.map(iid => g.cards[iid]).filter(x => ((x.counters || {}).page || 0) > 0).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) castFree(g, c, ctx, defOf); }], // Tasha
  [/^draw if they lost life$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && (o.lostLife || 0) > 0) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Kaito, Bane of Nightmares
  [/^kellan casts from hand$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const mv = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOf) : 0; const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => PERM_TYPES.some(k => isA(x, k)) && !G.isLand(x) && cmcOfInst(x, defOf) <= mv).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) return void castFree(g, c, ctx, defOf); const l = g.zones.hand.find(iid => G.isLand(g.cards[iid])); if (l) G.move(g, l, 'battlefield', { put: true }); }], // Kellan, the Kid
  [/^bring to light$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const n = Math.min(5, new Set(permanents(g).filter(G.isLand).flatMap(c => G.producesOf(c)).filter(k => 'WUBRG'.includes(k))).size); const ids = g.zones.library.filter(iid => (G.isCreature(g.cards[iid]) || /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || ''))) && cmcOfInst(g.cards[iid], defOf) <= n); const c = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; G.shuffle(g); if (c) { G.move(g, c, 'exile'); castFree(g, g.cards[c], ctx, defOf); } }],
  [/^two damage to each of their creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) PICKED.burnN(g, creatures(o).map(c => c.iid), ctx, { side: 'theirs', n: 2 }); }], // Ashling's Command
  [/^phase out if this entered this turn$/i, (g, m, ctx) => { const c = ctx.self; if (c && c.enteredTurn === g.turn) c.phasedOut = true; }, (m, ctx) => !!ctx.self], // Kaito Shizuki
  [/^adewale reveals six$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 6); const c = ids.filter(iid => ['assassin', 'pirate', 'vehicle'].some(k => isA(g.cards[iid], k))).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; PICKED.handRestBottom(g, c ? [c] : [], ctx, { ids }); }],
  [/^linvala detains$/i, (g, m, ctx) => { if (partyOf(g).length < 4) return; const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'detain', title: "Which creature can't attack or block?" }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.detain(g, [c.iid], ctx); }], // Linvala (this turn)
  [/^your creatures gain indestructible this turn$/i, g => creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'indestructible'])] }; })],
  [/^the opponent discards half$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const n = Math.floor(o.zones.hand.length / 2); for (let i = 0; i < n; i++) { const w = worstInHand(o); if (w) G.move(o, w, 'graveyard'); } }],
  [/^the opponent mills half$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.mill(o, Math.floor(o.zones.library.length / 2)); }],
  [/^the opponent sacrifices half$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const list = permanents(o).filter(c => !G.isLand(c) && !c.commander); list.sort((a, b) => worthOf(a, defOfCtx(ctx)) - worthOf(b, defOfCtx(ctx))).slice(0, Math.floor(list.length / 2)).forEach(c => G.move(o, c.iid, 'graveyard')); }],
  [/^exile their best artifact or enchantment$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = permanents(o).filter(c => isA(c, 'artifact') || isA(c, 'enchantment')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'exileTheirsAny', title: 'Exile which artifact or enchantment?' }); const c = permanents(o).filter(x => ids.includes(x.iid)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'exile'); }], // Wistfulness
  [/^cloak a card from your hand$/i, (g, m, ctx) => { const w = worstInHand(g); if (!w) return; G.move(g, w, 'library'); const L = g.zones.library; const i = L.indexOf(w); if (i > 0) { L.splice(i, 1); L.unshift(w); } const x = manifestFrom(g, g); if (x) x.extraKw = [...new Set([...(x.extraKw || []), 'ward'])]; }], // Vannifar, Evolved Enigma (your worst card)
  [/^marina reveals seven$/i, g => { const ids = g.zones.library.slice(0, 7); ids.filter(iid => isA(g.cards[iid], 'enchantment')).forEach(iid => G.move(g, iid, 'hand')); G.shuffleArray(ids.filter(iid => g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  [/^zurgo and ojutai dig$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 3); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, fn: 'handRestBottom', title: 'Put which into your hand? (the rest go under)' }); const defOf = defOfCtx(ctx); PICKED.handRestBottom(g, [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf)).slice(0, 1), ctx, { ids }); }], // (no Dragon returned)
  [/^corrupt one of theirs$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const c = permanents(o).filter(x => G.isCreature(x) || isPlaneswalker(x)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) G.counter(o, c.iid, 'corruption', 1, { effect: true }); }], // Geyadrone Dihada (their best)
  [/^steal the corrupted$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) permanents(o).filter(c => ((c.counters || {}).corruption || 0) > 0).forEach(c => gainControl(o, c.iid, g, defOfCtx(ctx))); }],
  [/^nashi searches$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? Math.max(1, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 1; const ids = g.zones.library.slice(0, n); G.mill(g, n); const got = ids.filter(iid => g.cards[iid].zone === 'graveyard' && (/\blegendary\b/i.test(g.cards[iid].typeLine || '') || isA(g.cards[iid], 'enchantment'))); got.forEach(iid => G.move(g, iid, 'hand')); if (!got.length && me) G.counter(g, me.iid, '+1/+1', 1, { effect: true }); }], // (its power for the damage)
  [/^symbiote digs$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? Math.max(1, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 1; const ids = g.zones.library.slice(0, n); const defOf = defOfCtx(ctx); const k = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; ids.forEach(iid => G.move(g, iid, iid === k ? 'hand' : 'graveyard')); }], // Symbiote Spider-Man
  [/^guidelight searches$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.library.map(iid => g.cards[iid]).filter(x => isA(x, 'artifact')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(g, c.iid, cmcOfInst(c, defOf) <= 2 ? 'battlefield' : 'hand', cmcOfInst(c, defOf) <= 2 ? { put: true } : undefined); G.shuffle(g); }], // Guidelight Pathmaker (your costliest artifact)
  [/^lose life equal to the spell$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const n = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOfCtx(ctx)) : 0; if (game && n) addLife(game, g === game ? 'you' : 'opp', -n); }], // Teval
  // ---- Blue cards, batch 15, chunk 3 (settleNear) ----
  [/^return this to the battlefield$/i, (g, m, ctx) => { const c = ctx.dead || ctx.self; if (c && c.zone === 'graveyard') G.move(g, c.iid, 'battlefield', { put: true }); }], // Optimus Prime
  [/^coalition victory$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); if (['plains', 'island', 'swamp', 'mountain', 'forest'].every(k => permanents(g).some(c => G.isLand(c) && isA(c, k))) && ['W', 'U', 'B', 'R', 'G'].every(k => creatures(g).some(c => colorsOfInst(c, defOf).includes(k)))) return runEffect(g, 'you win the game', ctx); G.log(g, 'Coalition Victory: not yet.'); }],
  [/^tatyova animates a land$/i, (g, m, ctx) => { if (permanents(g).filter(G.isLand).length < 7) return; const ids = permanents(g).filter(c => G.isLand(c) && !G.isCreature(c)).map(c => c.iid); const spec = { pt: '3/3', types: ['elemental'], kw: ['haste'] }; if (ctx.choose) return youPick(g, ctx, { ids, min: 0, fn: 'becomesForever', ...spec, title: 'Which land becomes a 3/3 Elemental with haste?' }); if (ids[0]) PICKED.becomesForever(g, [ids[0]], ctx, spec); }],
  [/^tap an artifact to draw$/i, (g, m, ctx) => { const a = permanents(g).filter(c => isA(c, 'artifact') && !c.tapped).sort((x, y) => worthOf(x, defOfCtx(ctx)) - worthOf(y, defOfCtx(ctx)))[0]; if (!a) return; a.tapped = true; G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Saheeli, Filigree Master
  [/^make your own luck$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 3); const best = ids.filter(iid => !G.isLand(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; if (best) { G.move(g, best, 'exile'); g.cards[best].playable = { forever: true, free: true }; } ids.filter(iid => iid !== best).forEach(iid => G.move(g, iid, 'hand')); }], // (plotted: castable free later)
  [/^golem for three artifacts$/i, g => { if (permanents(g).filter(c => isA(c, 'artifact') && c.enteredTurn === g.turn).length >= 3) G.createToken(g, { custom: true, name: 'Phyrexian Golem', typeLine: 'Token Artifact Creature — Phyrexian Golem', pt: '3/3', text: '' }, { quiet: true }); }], // Malcator
  [/^sensational stun$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const after = () => { let n = 0; permanents(g).forEach(c => { while (n < 3 && ((c.counters || {}).stun || 0) > 0) { c.counters.stun--; n++; } }); if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }; if (ctx.choose && o && o.zones) { const r = youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'stun1', title: 'Tap and stun which creature?' }); after(); return r; } const c = o && o.zones && creatures(o, x => !x.tapped).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.stun1(g, [c.iid], ctx); after(); }], // Sensational Spider-Man (your own stun counters)
  [/^runo checks the top card$/i, (g, m, ctx) => { const top = g.cards[g.zones.library[0]]; const me = ctx.self; if (top && me && !me.flipped && G.isCreature(top) && cmcOfInst(top, defOfCtx(ctx)) >= 6) transformNow(g, me, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self],
  [/^krothuss copies an attacker$/i, (g, m, ctx) => { const c = creatures(g, x => x.attacking && x !== ctx.self).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; const n = ['kraken', 'leviathan', 'octopus', 'serpent'].some(k => isA(c, k)) ? 2 : 1; for (let i = 0; i < n; i++) { const tok = G.copyAsToken(g, c.iid); if (tok) { tok.tapped = true; tok.attacking = true; } } }],
  [/^the opponent mills until (\w+) lands$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const x = toNumber(m[1]) || 4; if (!o || !o.zones) return; let lands = 0; let n = 0; for (const iid of o.zones.library) { n++; if (G.isLand(o.cards[iid]) && ++lands >= x) break; } G.mill(o, n); }], // Mind Funeral, Mirko Vosk
  [/^the exiled card stays castable$/i, g => { const c = g.cards[g.zones.exile[g.zones.exile.length - 1]]; if (c) c.playable = { forever: true }; }], // Monk Class
  [/^this copies another of yours this turn$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; if (ctx.choose) return youPick(g, ctx, { ids: creatures(g, c => c !== me).map(c => c.iid), min: 0, fn: 'copyTillEnd', onto: me.iid, title: 'Become a copy of which of your creatures this turn?' }); }, (m, ctx) => !!ctx.self], // Deepfathom Echo (Opp stays itself)
  [/^oildeep looks$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; G.log(g, `${nameOfSrc(ctx)}: their hand is ${o.zones.hand.map(i => o.cards[i].name).join(', ') || 'empty'}.`); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'hand', ids: o.zones.hand.slice(), min: 0, fn: 'discardTheirsDraw', title: 'Make them discard which card (they draw one)?' }); const defOf = defOfCtx(ctx); const c = o.zones.hand.filter(iid => !G.isLand(o.cards[iid])).sort((a, b) => cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0]; if (c) PICKED.discardTheirsDraw(g, [c], ctx); }], // Oildeep Gearhulk
  [/^reflect one of yours$/i, (g, m, ctx) => { const names = new Set(permanents(g).filter(c => c.token).map(c => c.name)); const ids = creatures(g, c => !c.token && !names.has(c.name)).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'reflection', title: 'Make a hasty Reflection copy of which creature?' }); const c = creatures(g, x => ids.includes(x.iid)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.reflection(g, [c.iid]); }], // The Apprentice's Folly
  [/^sacrifice your reflections$/i, g => permanents(g).filter(c => c.reflection || isA(c, 'reflection')).forEach(c => G.move(g, c.iid, 'graveyard'))],
  [/^keep one of their top three$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = o.zones.library.slice(0, 3); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'library', ids, fn: 'keepOneTheirs', title: 'Put which one back? (the rest go to their graveyard)' }); const defOf = defOfCtx(ctx); const keep = [...ids].sort((a, b) => (G.isLand(o.cards[b]) - G.isLand(o.cards[a])) || (cmcOfInst(o.cards[a], defOf) - cmcOfInst(o.cards[b], defOf)))[0]; PICKED.keepOneTheirs(g, keep ? [keep] : [], ctx, { ids }); }], // Dimir Charm (Opp leaves you a land)
  [/^detain their cheap creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) PICKED.detain(g, creatures(o, c => cmcOfInst(c, defOfCtx(ctx)) <= 4).map(c => c.iid), ctx); }], // Lavinia of the Tenth (creatures; this turn)
  [/^unexpected results$/i, (g, m, ctx) => { G.shuffle(g); const top = g.cards[g.zones.library[0]]; if (!top) return; G.log(g, `Unexpected Results: revealed ${top.name}.`); if (G.isLand(top)) { G.move(g, top.iid, 'battlefield', { put: true }); if (ctx.self) G.move(g, ctx.self.iid, 'hand'); return; } G.move(g, top.iid, 'exile'); castFree(g, top, ctx, defOfCtx(ctx)); }],
  [/^return a flashback card from exile$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.exile.filter(iid => oracleLines(g.cards[iid], defOf).some(l => /^flashback\b/i.test(l))); if (ctx.choose) return youPick(g, ctx, { from: 'exile', ids, fn: 'toHand', title: 'Return which card with flashback?' }); if (ids[0]) G.move(g, ids[0], 'hand'); }], // Rootcoil Creeper
  [/^repeat with eight lands$/i, (g, m, ctx) => { if (permanents(g).filter(G.isLand).length < 8) return; G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); const l = g.zones.hand.find(iid => G.isLand(g.cards[iid])); if (l) { G.move(g, l, 'battlefield', { put: true }); g.cards[l].tapped = true; } }], // Zimone and Dina
  [/^draw for the counters on this$/i, (g, m, ctx) => { const c = ctx.self; const n = c ? Object.values(c.counters || {}).reduce((a, b) => a + Math.max(0, b), 0) : 0; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }, (m, ctx) => !!ctx.self], // Indominus Rex
  [/^queller exiles a spell$/i, (g, m, ctx) => { const game = gameOf(g, ctx); const s2 = game && game.bot && game.bot.s; const inst = s2 && s2.stack && s2.cards[s2.stack.iid]; if (!inst || g !== game || cmcOfInst(inst, defOfCtx(ctx)) > 4) return G.log(g, 'Spell Queller: no spell to exile.'); counterStack(game); const c = s2.cards[inst.iid]; if (c) { G.move(s2, c.iid, 'exile'); if (ctx.self) c.exiledWith = ctx.self.iid; } }], // Spell Queller (Opp's spell)
  [/^return what this exiled to hand$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => t.zones.exile.slice().filter(iid => t.cards[iid].exiledWith === me.iid).forEach(iid => { delete t.cards[iid].exiledWith; G.move(t, iid, 'hand'); })); }, (m, ctx) => !!ctx.self],
  [/^teferi akosa shuffles$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const untapped = creatures(g, c => !c.tapped); const c = permanents(o).filter(x => !G.isLand(x) && cmcOfInst(x, defOf) <= untapped.length).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; untapped.slice(0, cmcOfInst(c, defOf)).forEach(x => { x.tapped = true; }); G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'library'); G.shuffle(o); }], // (just enough creatures for their best)
  [/^ignis exiles$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const c = o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(o, c.iid, 'exile'); if (G.isCreature(c)) artifactTokens(g, ctx.self || { name: 'Ignis Scientia' }, 1, 'food'); }],
  [/^swashbuckler loots$/i, (g, m, ctx) => { if (!(creatures(g, c => c.attacking && isA(c, 'pirate')).length && permanents(g).some(c => c.attacking && isA(c, 'vehicle')))) return; G.drawCards(g, 3, isOpps(gameOf(g, ctx) || g, g)); for (let i = 0; i < 2; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); } }],
  [/^eshki grows$/i, (g, m, ctx) => { const list = g.spellTurn === g.turn ? g.castThisTurn || [] : []; if (!(list.some(x => /\bcreature\b/i.test(x.typeLine || '')) && list.some(x => !/\bcreature\b/i.test(x.typeLine || '')))) return; G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); if (ctx.self) G.counter(g, ctx.self.iid, '+1/+1', 2, { effect: true }); }],
  [/^counters on the fractal for your library$/i, g => { const tok = creatures(g, c => c.token && isA(c, 'fractal')).pop(); if (tok) G.counter(g, tok.iid, '+1/+1', g.zones.library.length, { effect: true }); }], // Body of Research
  [/^jolrael animates a land$/i, (g, m, ctx) => { const n = g.zones.hand.length; const ids = permanents(g).filter(c => G.isLand(c) && !G.isCreature(c)).map(c => c.iid); const spec = { pt: `${n}/${n}`, types: ['bird'], kw: ['flying', 'haste'] }; if (ctx.choose) return youPick(g, ctx, { ids, min: 0, fn: 'becomesPT', ...spec, title: `Which land becomes a ${n}/${n} flying Bird this turn?` }); if (ids[0] && n) PICKED.becomesPT(g, [ids[0]], ctx, spec); }],
  // ---- Blue cards, batch 15, chunk 2 (settleNear) ----
  [/^investigate per creature$/i, (g, m, ctx) => { const n = [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).reduce((k, t) => k + creatures(t).length, 0); for (let i = 0; i < n; i++) runEffect(g, 'investigate', ctx); }], // Officious Interrogation (both players)
  [/^three artifacts from your library$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const seen = new Set(); const ids = g.zones.library.filter(iid => isA(g.cards[iid], 'artifact')); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, min: 0, max: 3, fn: 'tutorPlay', title: 'Put up to three artifacts with different names onto the battlefield' }); PICKED.tutorPlay(g, [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf)).filter(iid => !seen.has(g.cards[iid].name) && seen.add(g.cards[iid].name)).slice(0, 3)); }], // Saheeli Rai
  [/^krydle drains$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) { addLife(game, g === game ? 'opp' : 'you', -1); addLife(game, g === game ? 'you' : 'opp', 1); } if (o && o.zones) G.mill(o, 1); return runEffect(g, 'scry 1', ctx); }],
  [/^hidetsugu and kairi$/i, (g, m, ctx) => { const top = g.cards[g.zones.library[0]]; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!top) return; const defOf = defOfCtx(ctx); G.move(g, top.iid, 'exile'); if (game) addLife(game, g === game ? 'opp' : 'you', -cmcOfInst(top, defOf)); if (/\b(instant|sorcery)\b/i.test(front(top.typeLine || ''))) castFree(g, top, ctx, defOf); }],
  [/^conflux$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); ['W', 'U', 'B', 'R', 'G'].forEach(k => { const c = g.zones.library.map(iid => g.cards[iid]).filter(x => colorsOfInst(x, defOf).includes(k)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(g, c.iid, 'hand'); }); G.shuffle(g); }],
  [/^ill-timed explosion$/i, (g, m, ctx) => { if (ctx.choose && g.zones.hand.length >= 2) return youPick(g, ctx, { from: 'hand', ids: g.zones.hand.slice(), min: 0, max: 2, fn: 'explosionDiscard', title: 'Discard two cards to deal the greater mana value to each creature? (None: no)' }); }], // (Opp doesn't discard)
  [/^atreus draws$/i, (g, m, ctx) => { const n = g.experience || 0; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -2); }],
  [/^nine-fingers keene$/i, g => { const ids = g.zones.library.slice(0, 9); const gate = ids.find(iid => isA(g.cards[iid], 'gate')); if (gate) G.move(g, gate, 'battlefield', { put: true }); const rest = ids.filter(iid => iid !== gate); if (permanents(g).filter(c => isA(c, 'gate')).length >= 9) rest.forEach(iid => G.move(g, iid, 'hand')); else G.shuffleArray(rest).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  [/^gandalf's sanction$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const n = g.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || ''))).length; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'burnExcess', n, title: `Deal ${n} damage to which creature (the excess to its controller)?` }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.burnExcess(g, [c.iid], ctx, { n }); }],
  [/^draw if another spell was cast$/i, (g, m, ctx) => { if (g.spellTurn === g.turn && (g.castThisTurn || []).length >= 2) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Slick Sequence
  [/^equip the new assassin from your graveyard$/i, (g, m, ctx) => { const tok = creatures(g, c => c.token && isA(c, 'assassin')).pop(); const eq = g.zones.graveyard.find(iid => isA(g.cards[iid], 'equipment')); if (!tok || !eq) return; G.move(g, eq, 'battlefield', { put: true }); g.cards[eq].attachedTo = tok.iid; }], // Ratonhnhaké꞉ton
  [/^taskmaster copies$/i, (g, m, ctx) => { const me = ctx.self; const o = otherOf(g, ctx) || otherTable(g); if (!me || !o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), min: 0, fn: 'taskCopy', onto: me.iid, title: 'Taskmaster becomes a copy of which creature this turn?' }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.taskCopy(g, [c.iid], ctx, { side: 'theirs', onto: me.iid }); }, (m, ctx) => !!ctx.self],
  [/^return what this exiled$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => t.zones.exile.slice().filter(iid => t.cards[iid].exiledWith === me.iid).forEach(iid => { delete t.cards[iid].exiledWith; G.move(t, iid, 'battlefield', { put: true }); })); }, (m, ctx) => !!ctx.self], // Detention Sphere
  [/^the opponent discards a card$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const w = o && o.zones && worstInHand(o); if (w) G.move(o, w, 'graveyard'); }], // Dr. Eggman
  [/^tamiyo names a card$/i, g => { const ids = g.zones.library.slice(0, 4); const count = {}; ids.forEach(iid => { const c = g.cards[iid]; if (!G.isLand(c)) count[c.name] = (count[c.name] || 0) + 1; }); const nm = Object.keys(count).sort((a, b) => count[b] - count[a])[0]; ids.forEach(iid => G.move(g, iid, g.cards[iid].name === nm ? 'hand' : 'graveyard')); }], // Tamiyo, Collector of Tales (the most common name)
  [/^turn this face up$/i, (g, m, ctx) => { const c = ctx.self; if (c && c.faceDown) turnUp(gameOf(g, ctx) || g, g, c, defOfCtx(ctx), ctx); }, (m, ctx) => !!ctx.self], // Etrata, Deadly Fugitive's grant
  [/^cloak the top of their library$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) { const x = manifestFrom(g, o); if (x) x.extraKw = [...new Set([...(x.extraKw || []), 'ward'])]; } }], // Etrata
  [/^lotuslight searches$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); ['B', 'G', 'U'].forEach(k => { const c = g.zones.library.map(iid => g.cards[iid]).filter(x => colorsOfInst(x, defOf).includes(k)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(g, c.iid, 'graveyard'); }); G.shuffle(g); }],
  [/^tellah reacts$/i, (g, m, ctx) => { const sp = ctx.castSpell; const n = sp ? cmcOfInst(sp, defOfCtx(ctx)) : 0; if (n >= 4) G.drawCards(g, 2, isOpps(gameOf(g, ctx) || g, g)); if (n >= 8 && ctx.self && ctx.self.zone === 'battlefield') { G.move(g, ctx.self.iid, 'graveyard'); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -n); } }],
  [/^silvan rally$/i, g => { const ids = g.zones.library.slice(0, 4); G.mill(g, 4); ids.filter(iid => G.isLand(g.cards[iid]) && g.cards[iid].zone === 'graveyard').slice(0, 2).forEach(iid => G.move(g, iid, 'hand')); }], // Thranduil's Silvan Rally
  [/^kiora digs$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const x = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOf) : 0; const ids = g.zones.library.slice(0, x); const c = ids.map(iid => g.cards[iid]).filter(y => !G.isLand(y) && cmcOfInst(y, defOf) < x).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; G.shuffleArray(ids.filter(iid => !c || iid !== c.iid)).forEach(iid => G.move(g, iid, 'library', { bottom: true })); if (c) { G.move(g, c.iid, 'exile'); castFree(g, c, ctx, defOf); } }], // Kiora, Sovereign of the Deep
  [/^counters on your flash and haste creatures$/i, (g, m, ctx) => creatures(g, c => { const k = stats(c, factsOf(c, defOfCtx(ctx))).kw; return k.has('flash') || k.has('haste'); }).forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true }))], // Sonic
  [/^create two shard tokens$/i, g => { for (let i = 0; i < 2; i++) G.createToken(g, { custom: true, name: 'Shard', typeLine: 'Token Enchantment — Shard', text: '{2}, Sacrifice this token: Scry 1, then draw a card.' }, { quiet: true }); }], // Niko
  [/^niko mirrors$/i, (g, m, ctx) => { const ids = creatures(g, c => !/\blegendary\b/i.test(c.typeLine || '') && !c.token).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'nikoMirror', title: 'Exile which creature (your Shards copy it until the end step)?' }); if (ids[0]) PICKED.nikoMirror(g, [ids[0]], ctx); }],
  [/^discard unless five mana values$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); if (new Set(g.zones.graveyard.map(iid => cmcOfInst(g.cards[iid], defOf))).size >= 5) return; if (ctx.choose) return youPick(g, ctx, { from: 'hand', ids: g.zones.hand.slice(), fn: 'toGraveyard', worst: true, title: 'Discard which card?' }); const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); }], // Tainted Indulgence
  [/^exile their top card for you to play$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones || !o.zones.library.length) return; const mine = takeCard(o, o.zones.library[0], g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (mine) { mine.playable = { forever: true }; if (ctx.self) mine.exiledWith = ctx.self.iid; } }], // Nightveil Specter
  [/^remove a counter to draw$/i, (g, m, ctx) => { const c = permanents(g).find(x => Object.keys(x.counters || {}).some(k => x.counters[k] > 0 && k !== 'loyalty')) || permanents(g).find(x => Object.values(x.counters || {}).some(n => n > 0)); if (!c) return; const k = Object.keys(c.counters).find(x => c.counters[x] > 0); c.counters[k]--; G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }], // Soul Diviner
  [/^tawnos copies the creature$/i, (g, m, ctx) => { const sp = ctx.castSpell; if (!sp) return; G.createToken(g, { id: sp.id, name: sp.name, typeLine: /\bartifact\b/i.test(sp.typeLine || '') ? front(sp.typeLine) : `Artifact ${front(sp.typeLine)}` }, { quiet: true }); }], // Tawnos (a token copy as it's cast)
  [/^three octopuses$/i, g => { for (let i = 0; i < 3; i++) G.createToken(g, { custom: true, name: 'Octopus', typeLine: 'Token Creature — Octopus', pt: '8/8', text: '' }, { quiet: true }); }], // Kiora, Master of the Depths
  [/^copy a graveyard permanent$/i, (g, m, ctx) => { const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const defOf = defOfCtx(ctx); const ids = g.zones.graveyard.filter(iid => PERM_TYPES.some(k => isA(g.cards[iid], k)) && !G.isLand(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) === x); if (ctx.choose) return youPick(g, ctx, { from: 'graveyard', ids, fn: 'graveTokenCopy', title: `Copy which permanent card (mana value ${x})?` }); PICKED.graveTokenCopy(g, ids.slice(0, 1)); }], // Tamiyo, Compleated Sage
  [/^create tamiyo's notebook$/i, g => { G.createToken(g, { custom: true, name: "Tamiyo's Notebook", typeLine: 'Legendary Token Artifact — Book', text: '{T}: Draw a card.' }, { quiet: true }); }],
  [/^niv-mizzet reborn reveals$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 10); const keep = []; const cols = ['W', 'U', 'B', 'R', 'G']; cols.forEach((a, i) => cols.slice(i + 1).forEach(b => { const c = ids.find(iid => !keep.includes(iid) && (() => { const k = colorsOfInst(g.cards[iid], defOf); return k.length === 2 && k.includes(a) && k.includes(b); })()); if (c) keep.push(c); })); PICKED.handRestBottom(g, keep, ctx, { ids }); }],
  [/^omega fires$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const x = permanents(g).filter(c => G.isLand(c) && !/\bbasic\b/i.test(c.typeLine || '')).length; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const c = o && o.zones && permanents(o).filter(y => !G.isLand(y)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) { c.tapped = true; if (x) G.counter(o, c.iid, 'stun', x, { effect: true }); } if (game && x) addLife(game, g === game ? 'you' : 'opp', x); }], // Omega (their best)
  [/^sin raises a copy$/i, (g, m, ctx) => { for (let k = 0; k < 10; k++) { const ids = g.zones.graveyard.filter(iid => PERM_TYPES.some(t => isA(g.cards[iid], t))); if (!ids.length) break; const iid = ids[Math.floor(G.random() * ids.length)]; const c = g.cards[iid]; G.move(g, iid, 'exile'); const tok = G.createToken(g, { id: c.id, name: c.name, typeLine: front(c.typeLine) }, { quiet: true }); if (tok) tok.tapped = true; if (!G.isLand(c)) break; } }],
  // ---- Blue cards, batch 15, chunk 1 (settleNear) ----
  [/^the opponent's life total becomes (\d+)$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!game) return; if (g === game) game.oppLife = Number(m[1]); else game.life = Number(m[1]); }], // Magister Sphinx
  [/^etrata hits$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const me = ctx.self; if (!o || !o.zones || !me) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'etrataHit', onto: me.iid, title: 'Exile which creature with a hit counter?' }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; return PICKED.etrataHit(g, c ? [c.iid] : [], ctx, { onto: me.iid }); }, (m, ctx) => !!ctx.self],
  [/^rilsa empowers an attacker$/i, (g, m, ctx) => { if (!((g.dungeonsDone || 0) > 0)) return; const c = creatures(g, x => x.attacking).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; pumpBy(c, 5, 0); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'first strike', 'menace'])] }; }],
  [/^pod for a creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const sac = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).pop(); const k = (sac ? cmcOfInst(sac, defOf) : 0) + 1; const ids = g.zones.library.filter(iid => G.isCreature(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) === k); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, min: 0, fn: 'tutorPlay', title: `Put which creature (mana value ${k}) onto the battlefield?` }); PICKED.tutorPlay(g, ids.slice(0, 1)); }], // Prime Speaker Vannifar
  [/^the opponent discards seven and sacrifices seven$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; for (let i = 0; i < 7; i++) { const w = worstInHand(o); if (w) G.move(o, w, 'graveyard'); } permanents(o).filter(c => !c.commander).sort((a, b) => worthOf(a, defOfCtx(ctx)) - worthOf(b, defOfCtx(ctx))).slice(0, 7).forEach(c => G.move(o, c.iid, c.token ? 'graveyard' : 'graveyard')); }],
  [/^azula takes$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const c = creatures(o, x => !x.token && !x.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; const gy = o.zones.graveyard.map(iid => o.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; [c, gy].filter(Boolean).forEach(x => { const mine = takeCard(o, x.iid, g, 'exile', { quiet: true, defOf }); if (mine) { mine.playable = { forever: true, anyMana: true }; if (ctx.self) mine.exiledWith = ctx.self.iid; } }); }], // Azula (they pick their worst)
  [/^put this on top of your library$/i, (g, m, ctx) => { const c = ctx.self; if (c && c.zone === 'battlefield') G.move(g, c.iid, c.commander ? 'command' : 'library'); }, (m, ctx) => !!ctx.self], // Gandalf the Grey
  [/^one of theirs can't attack or block$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), min: 0, fn: 'detain', title: "Which creature can't attack or block?" }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.detain(g, [c.iid], ctx); }], // Kaito
  [/^cast a spell from their hand for free$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = o.zones.hand.filter(iid => !G.isLand(o.cards[iid])); G.log(g, `${nameOfSrc(ctx)}: their hand is ${o.zones.hand.map(i => o.cards[i].name).join(', ') || 'empty'}.`); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'hand', ids, min: 0, fn: 'castFromTheirHand', title: 'Cast which of their cards for free?' }); const defOf = defOfCtx(ctx); const c = [...ids].sort((a, b) => cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0]; if (c) PICKED.castFromTheirHand(g, [c], ctx); }], // Mindleech Mass
  [/^spider-man 2099 strikes$/i, (g, m, ctx) => { const me = ctx.self; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!me || !game) return; if (!(g.spellTurn === g.turn && (g.castThisTurn || []).some(x => x.from && x.from !== 'hand'))) return; addLife(game, g === game ? 'opp' : 'you', -stats(me, factsOf(me, defOfCtx(ctx))).pow); }, (m, ctx) => !!ctx.self], // (the opponent)
  [/^the opponent exiles until a land$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; for (const iid of o.zones.library.slice()) { G.move(o, iid, 'exile'); if (G.isLand(o.cards[iid])) break; } }], // Umbris
  [/^suppression ray$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; creatures(o).forEach(c => { c.tapped = true; }); const n = Math.min(g.energy || 0, creatures(o).length); creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, n).forEach(c => G.counter(o, c.iid, 'stun', 1, { effect: true })); g.energy = (g.energy || 0) - n; }], // (all the energy, on their best)
  [/^arna doubles the counters$/i, (g, m, ctx) => PICKED.doubleCounters(g, creatures(g, c => c.attacking && Object.values(c.counters || {}).some(n => n > 0)).map(c => c.iid))], // Arna Kennerüd
  [/^irenicus gives a creature away$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const c = creatures(g, x => !x.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (!c) return; G.counter(g, c.iid, '+1/+1', 2, { effect: true }); const got = gainControl(g, c.iid, o, defOf); if (got) { got.tapped = true; goad(o, got); } }], // Jon Irenicus (your weakest creature)
  [/^exile this until the next end step$/i, (g, m, ctx) => { if (ctx.self) PICKED.flickerTillEnd(g, [ctx.self.iid], ctx); }, (m, ctx) => !!ctx.self], // Stenn
  [/^one of theirs deals no combat damage$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const c = creatures(o).sort((a, b) => stats(b, factsOf(b, defOfCtx(ctx))).pow - stats(a, factsOf(a, defOfCtx(ctx))).pow)[0]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), NO_COMBAT_DMG])] }; }], // Kiora (their strongest)
  // ---- Blue cards, batch 14, chunk 3 (settleNear) ----
  [/^iron man upgrades$/i, (g, m, ctx) => { artifactTokens(g, ctx.self || { name: 'Iron Man' }, 1, 'treasure'); const ids = permanents(g).filter(c => isA(c, 'artifact') && !G.isCreature(c) && !c.commander).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, min: 0, fn: 'ironSac', worst: true, title: 'Sacrifice which noncreature artifact (to fetch one costing 1 more)?' }); const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => ids.includes(x.iid) && g.zones.library.some(i => isA(g.cards[i], 'artifact') && cmcOfInst(g.cards[i], defOf) === cmcOfInst(x, defOf) + 1)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) PICKED.ironSac(g, [c.iid], ctx); }],
  [/^mind grind$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 1; if (!o || !o.zones) return; let lands = 0; let n = 0; for (const iid of o.zones.library) { n++; if (G.isLand(o.cards[iid]) && ++lands >= x) break; } G.mill(o, n); }],
  [/^wargate$/i, (g, m, ctx) => { const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const defOf = defOfCtx(ctx); const ids = g.zones.library.filter(iid => PERM_TYPES.some(k => isA(g.cards[iid], k)) && cmcOfInst(g.cards[iid], defOf) <= x); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, min: 0, fn: 'tutorPlay', title: `Put which permanent (mana value ${x} or less) onto the battlefield?` }); PICKED.tutorPlay(g, [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf)).slice(0, 1)); }],
  [/^rogue class exiles$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones || !o.zones.library.length) return; const mine = takeCard(o, o.zones.library[0], g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (mine) { mine.playable = { forever: true, anyMana: true }; if (ctx.self) mine.exiledWith = ctx.self.iid; } }],
  [/^ephara draws$/i, (g, m, ctx) => { if (creatures(g, c => c !== ctx.self && c.enteredTurn != null && c.enteredTurn >= g.turn - 1).length) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^the opponent mills the discarded mana value$/i, (g, m, ctx) => { const d = g.lastDiscard; const o = otherOf(g, ctx) || otherTable(g); if (d && o && o.zones) G.mill(o, cmcOfInst(d, defOfCtx(ctx))); }], // The Ancient One
  [/^flicker another of yours till the end step$/i, (g, m, ctx) => { const ids = permanents(g).filter(c => c !== ctx.self && !c.token && (G.isCreature(c) || isA(c, 'artifact'))).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'flickerTillEnd', title: 'Exile which until the next end step?' }); }], // Abuelo (Opp keeps its own)
  [/^croaking counterpart$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: o && o.zones ? creatures(o, c => !isA(c, 'frog')).map(c => c.iid) : [], min: 0, fn: 'frogCopy', title: 'Copy which of their creatures as a 1/1 Frog? (None: one of yours)' }); const c = o && o.zones && creatures(o, x => !isA(x, 'frog')).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.frogCopy(g, [c.iid], ctx, { side: 'theirs' }); }],
  [/^dream harvest$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; let total = 0; while (total < 5 && o.zones.library.length) { const mine = takeCard(o, o.zones.library[0], g, 'exile', { quiet: true, defOf }); if (!mine) break; total += cmcOfInst(mine, defOf); if (!G.isLand(mine)) mine.playable = { turn: g.turn, free: true }; } }],
  [/^choco looks$/i, (g, m, ctx) => { const n = Math.max(1, creatures(g, c => c.attacking && isA(c, 'bird')).length); const ids = g.zones.library.slice(0, n); const defOf = defOfCtx(ctx); const keep = ids.filter(iid => !G.isLand(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; if (keep) G.move(g, keep, 'hand'); ids.filter(iid => iid !== keep).forEach(iid => { if (G.isLand(g.cards[iid])) { G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; } else G.move(g, iid, 'graveyard'); }); }], // Choco (your best nonland card)
  [/^duskmantle watches this turn$/i, g => { g.duskTurn = g.turn; }], // (cardMoved)
  [/^all your dragons from your library$/i, g => { g.zones.library.filter(iid => G.isCreature(g.cards[iid]) && isA(g.cards[iid], 'dragon')).forEach(iid => G.move(g, iid, 'battlefield', { put: true })); G.shuffle(g); }], // Sarkhan Unbroken
  [/^jhoira suspends a card from your hand$/i, (g, m, ctx) => { const ids = g.zones.hand.filter(iid => !G.isLand(g.cards[iid])); if (ctx.choose) return youPick(g, ctx, { from: 'hand', ids, fn: 'suspendFour', title: 'Suspend which card (four time counters)?' }); const defOf = defOfCtx(ctx); PICKED.suspendFour(g, [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf)).slice(0, 1)); }],
  [/^aang returns to the avatar$/i, (g, m, ctx) => { const me = ctx.self; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!me || me.zone !== 'battlefield') return; transformNow(g, me, defOfCtx(ctx)); if (game) { addLife(game, g === game ? 'you' : 'opp', 4); addLife(game, g === game ? 'opp' : 'you', -4); } G.drawCards(g, 4, isOpps(game || g, g)); G.counter(g, me.iid, '+1/+1', 4, { effect: true }); }, (m, ctx) => !!ctx.self],
  [/^jackdaw refills$/i, (g, m, ctx) => { const n = permanents(g).filter(c => isA(c, 'artifact')).length; if (!ctx.choose && n <= g.zones.hand.length) return; g.zones.hand.slice().forEach(iid => G.move(g, iid, 'graveyard')); G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }], // (Opp only when it gains cards)
  [/^the belligerent attacks$/i, (g, m, ctx) => { artifactTokens(g, ctx.self || { name: 'The Belligerent' }, 1, 'treasure'); const top = g.zones.library[0]; if (top) { G.move(g, top, 'exile'); g.cards[top].playable = { turn: g.turn }; } }],
  [/^emergent ultimatum$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const seen = new Set(); const picks = g.zones.library.map(iid => g.cards[iid]).filter(c => colorsOfInst(c, defOf).length === 1 && !seen.has(c.name) && seen.add(c.name)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 3); if (!picks.length) return; G.shuffle(g); picks.slice(1).forEach(c => { G.move(g, c.iid, 'exile'); castFree(g, c, ctx, defOf); }); }], // (the opponent shuffles away your best)
  [/^ashiok bounces and exiles$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const after = () => { const w = worstInHand(o); if (w) G.move(o, w, 'exile'); }; if (ctx.choose) { const r = youPick(g, ctx, { side: 'theirs', ids: permanents(o).filter(c => !G.isLand(c)).map(c => c.iid), fn: 'bounceTheirs', title: 'Return which nonland permanent?' }); after(); return r; } const c = permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.bounceTheirs(g, [c.iid], ctx, { side: 'theirs' }); after(); }], // (they exile before the bounced card is back in hand)
  [/^the opponent mills your life total$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (o && o.zones && game) G.mill(o, Math.max(0, g === game ? game.life : game.oppLife)); }],
  [/^dreamdew stuns$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: o && o.zones ? creatures(o).map(c => c.iid) : [], min: 0, fn: 'dreamdew', title: 'Tap and stun which of their creatures? (None: one of yours, to draw two)' }); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.dreamdew(g, [c.iid], ctx, { side: 'theirs' }); }],
  // ---- Blue cards, batch 14, chunk 2 (settleNear) ----
  [/^sauron's ransom$/i, (g, m, ctx) => { runEffect(g, 'the opponent splits the top four cards', ctx); return runEffect(g, 'the ring tempts you', ctx); }],
  [/^golbez drains$/i, (g, m, ctx) => { if (permanents(g).filter(c => isA(c, 'artifact')).length < 8) return; const c = g.cards[g.zones.hand[g.zones.hand.length - 1]]; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const n = c && G.isCreature(c) ? stats(c, factsOf(c, defOfCtx(ctx))).pow : 0; if (game && n > 0) addLife(game, g === game ? 'opp' : 'you', -n); }],
  [/^the emperor grows$/i, (g, m, ctx) => { const me = ctx.self; const sp = ctx.castSpell; if (!me || !sp || cmcOfInst(sp, defOfCtx(ctx)) < 4) return; G.counter(g, me.iid, '+1/+1', 1, { effect: true }); if (((me.counters || {})['+1/+1'] || 0) >= 3 && !me.flipped) transformNow(g, me, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self],
  [/^lozhan burns$/i, (g, m, ctx) => { const sp = ctx.castSpell; const n = sp ? cmcOfInst(sp, defOfCtx(ctx)) : 0; const o = otherOf(g, ctx) || otherTable(g); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!n || !o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o, c => !c.commander).map(c => c.iid), min: 0, fn: 'burnOrFace', n, title: `Deal ${n} damage to which creature? (None: the opponent)` }); const c = creatures(o, x => !x.commander && stats(x, factsOf(x, defOfCtx(ctx))).tou <= n).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) return PICKED.burnN(g, [c.iid], ctx, { n }); if (game) addLife(game, g === game ? 'opp' : 'you', -n); }], // Lozhan
  [/^helga grows$/i, (g, m, ctx) => { G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'you' : 'opp', 1); if (ctx.self) G.counter(g, ctx.self.iid, '+1/+1', 1, { effect: true }); }],
  [/^an attacker of yours connives$/i, (g, m, ctx) => { const n = creatures(g, c => c.attacking).length || 1; const ids = creatures(g, c => c.attacking).map(c => c.iid); const c = g.cards[ids[0]] || ctx.self; if (!c) return; for (let i = 0; i < n; i++) runEffect(g, 'this creature connives', { ...ctx, self: c }); }], // Raffine (the first attacker; connive X as X connives)
  [/^gyruda takes an even creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const pool = [g, o].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.slice(-4).map(iid => ({ t, c: t.cards[iid] }))).filter(x => G.isCreature(x.c) && cmcOfInst(x.c, defOf) % 2 === 0).sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf)); const x = pool[0]; if (!x) return; const mine = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'graveyard', { quiet: true, defOf }); if (mine) G.move(g, mine.iid, 'battlefield', { put: true }); }], // (the best even one)
  [/^fevered visions burns$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const t = activeTable(g, ctx); if (!game || !t || t === g || t.zones.hand.length < 4) return; addLife(game, t === game ? 'you' : 'opp', -2); }],
  [/^call the spirit dragons$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const used = new Set(); ['W', 'U', 'B', 'R', 'G'].forEach(k => { const d = creatures(g, c => isA(c, 'dragon') && colorsOfInst(c, defOf).includes(k) && !used.has(c.iid))[0] || creatures(g, c => isA(c, 'dragon') && colorsOfInst(c, defOf).includes(k))[0]; if (d) { used.add(d.iid); G.counter(g, d.iid, '+1/+1', 1, { effect: true }); } }); if (used.size >= 5) return runEffect(g, 'you win the game', ctx); }],
  [/^yorion blinks$/i, (g, m, ctx) => { const ids = permanents(g).filter(c => !G.isLand(c) && c !== ctx.self && !c.token && !c.commander).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, min: 0, max: ids.length, fn: 'flickerTillEnd', title: 'Exile which until the next end step?' }); PICKED.flickerTillEnd(g, permanents(g).filter(c => ids.includes(c.iid) && oracleLines(c, defOfCtx(ctx)).some(l => /^when .+ enters\b/i.test(l))).map(c => c.iid), ctx); }], // (Opp: its enters-ability permanents)
  [/^kellan breaks an artifact$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = permanents(o).filter(c => isA(c, 'artifact')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, min: 0, fn: 'destroyTheirs', title: 'Destroy which artifact?' }); const c = permanents(o).filter(x => ids.includes(x.iid)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.destroyTheirs(g, [c.iid], ctx); }], // Kellan (theirs: no draw)
  [/^faramir watches$/i, g => { g.faramirWatch = true; }], // (nearPhase: the opponent's next end step)
  [/^blink another of yours with a counter$/i, (g, m, ctx) => { const ids = creatures(g, c => c !== ctx.self && !c.token).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'blinkNow', counter: true, title: 'Blink which creature (it returns with a +1/+1 counter)?' }); if (ids[0]) PICKED.blinkNow(g, [ids[0]], ctx, { counter: true }); }], // Lilysplash Mentor
  [/^aang looks for a creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 5); const ok = ids.filter(iid => G.isCreature(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) <= 4); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids: ok, rest: ids, min: 0, fn: 'playRestBottom', title: 'Put which creature (mana value 4 or less) onto the battlefield?' }); PICKED.playRestBottom(g, [...ok].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf)).slice(0, 1), ctx, { ids }); }],
  [/^earthbend (\d+)$/i, (g, m, ctx) => { const n = Number(m[1]); const ids = permanents(g).filter(c => G.isLand(c)).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'earthbendLand', n, title: `Earthbend ${n}: which land becomes a 0/0 creature with ${n} +1/+1 counters?` }); const l = permanents(g).filter(c => G.isLand(c)).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || (b.tapped - a.tapped))[0]; if (l) PICKED.earthbendLand(g, [l.iid], ctx, { n }); }], // (haste)
  [/^saheeli copies one of yours$/i, (g, m, ctx) => { const ids = permanents(g).filter(c => c !== ctx.self && (G.isCreature(c) || isA(c, 'artifact'))).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'saheeli', title: 'Copy which creature or artifact (sacrificed at the end step)?' }); const c = creatures(g, x => x !== ctx.self).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.saheeli(g, [c.iid], ctx); }],
  [/^the opponent mills this creature's toughness$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const c = ctx.self; if (o && o.zones && c) G.mill(o, Math.max(0, stats(c, factsOf(c, defOfCtx(ctx))).tou)); }, (m, ctx) => !!ctx.self], // Phenax
  [/^discard to regrow a creature or land$/i, (g, m, ctx) => { const w = worstInHand(g); const back = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c) || G.isLand(c)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!w || !back) return; G.move(g, w, 'graveyard'); G.move(g, back.iid, 'hand'); }], // Awaken the Honored Dead (your worst card for your best)
  [/^o-kagachi regrows$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; if (!c) return; G.move(g, c.iid, 'hand'); if (ctx.self) pumpBy(ctx.self, cmcOfInst(c, defOf), 0); }, (m, ctx) => !!ctx.self], // (the defender picks the cheapest)
  [/^kotis plunders$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const me = ctx.self; if (!o || !o.zones || !me) return; const x = Math.max(0, stats(me, factsOf(me, defOf)).pow); const ids = o.zones.library.slice(0, x); ids.forEach(iid => G.move(o, iid, 'exile')); ids.map(iid => o.cards[iid]).filter(c => !G.isLand(c) && cmcOfInst(c, defOf) <= x).forEach(c => { const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf }); if (mine) castFree(g, mine, ctx, defOf); }); }, (m, ctx) => !!ctx.self],
  [/^the opponent exiles two from hand$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; for (let i = 0; i < 2; i++) { const w = worstInHand(o); if (w) G.move(o, w, 'exile'); } }],
  [/^pay two energy or discard at random$/i, g => { if ((g.energy || 0) >= 2) { g.energy -= 2; return; } const h = g.zones.hand; if (h.length) G.move(g, h[Math.floor(G.random() * h.length)], 'graveyard'); }], // Rush of Inspiration
  [/^draw two if it has an odd number of counters$/i, (g, m, ctx) => { const c = ctx.self; if (c && Object.values(c.counters || {}).reduce((a, b) => a + Math.max(0, b), 0) % 2) G.drawCards(g, 2, isOpps(gameOf(g, ctx) || g, g)); }, (m, ctx) => !!ctx.self], // Sab-Sunen
  [/^narset casts from a graveyard$/i, (g, m, ctx) => { const me = ctx.self; const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!me) return; const p = stats(me, factsOf(me, defOf)).pow; const ok = t => t.zones.graveyard.filter(iid => !G.isCreature(t.cards[iid]) && !G.isLand(t.cards[iid]) && cmcOfInst(t.cards[iid], defOf) < p); const mine = ok(g); const theirs = o && o.zones ? ok(o) : []; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'graveyard', ids: theirs, min: 0, fn: 'narsetCast', okIds: { mine }, title: 'Cast a copy of which card from their graveyard? (None: one of yours)' }); const best = [...mine.map(iid => ({ t: g, c: g.cards[iid] })), ...theirs.map(iid => ({ t: o, c: o.cards[iid] }))].sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0]; if (best) PICKED.narsetCast(g, [best.c.iid], ctx, { side: best.t === g ? undefined : 'theirs' }); }, (m, ctx) => !!ctx.self],
  [/^sanctum fetches a shrine$/i, g => { const z = ['library', 'graveyard'].find(k => g.zones[k].some(iid => isA(g.cards[iid], 'shrine'))); if (!z) return; G.move(g, g.zones[z].find(iid => isA(g.cards[iid], 'shrine')), 'battlefield', { put: true }); if (z === 'library') G.shuffle(g); }],
  [/^omnath takes the top card$/i, g => { const top = g.zones.library[0]; if (top) G.move(g, top, 'hand'); }],
  [/^maralen exiles two$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const n = creatures(g, c => isA(c, 'elf') || isA(c, 'faerie')).length; o.zones.library.slice(0, 2).forEach(iid => { const mine = takeCard(o, iid, g, 'exile', { quiet: true, defOf }); if (mine && !G.isLand(mine) && cmcOfInst(mine, defOf) <= n) mine.playable = { turn: g.turn, free: true }; }); }], // (each castable free this turn; the once-a-turn limit isn't kept)
  // ---- Blue cards, batch 14, chunk 1 (settleNear) ----
  [/^put an enchantment of mana value (\d+) or less from your library$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.filter(iid => isA(g.cards[iid], 'enchantment') && cmcOfInst(g.cards[iid], defOf) <= Number(m[1])); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, min: 0, fn: 'tutorPlay', title: `Put which enchantment (mana value ${m[1]} or less) onto the battlefield?` }); PICKED.tutorPlay(g, [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf)).slice(0, 1)); }], // Zur the Enchanter
  [/^thousand-year storm copies$/i, (g, m, ctx) => { const sp = ctx.castSpell; if (!sp) return; const defOf = defOfCtx(ctx); const n = (g.spellTurn === g.turn ? (g.castThisTurn || []) : []).filter(x => /\b(instant|sorcery)\b/i.test(x.typeLine || '')).length - 1; const text = spellText(sp, defOf); for (let i = 0; i < n; i++) runEffect(g, text, { ...ctx, self: sp }); if (n > 0) G.log(g, `Thousand-Year Storm: ${n} cop${n === 1 ? 'y' : 'ies'} of ${sp.name}.`); }],
  [/^copy what entered, not legendary$/i, (g, m, ctx) => { const c = g.lastEntered && g.cards[g.lastEntered.iid]; if (!c || c.zone !== 'battlefield') return; const tok = G.copyAsToken(g, c.iid); if (tok) tok.typeLine = String(tok.typeLine || '').replace(/^legendary /i, ''); }], // Miirym
  [/^make an elk$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: permanents(o).filter(c => G.isCreature(c) || isA(c, 'artifact')).map(c => c.iid), fn: 'elk', title: 'Which artifact or creature becomes a 3/3 Elk?' }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c && worthOf(c, defOfCtx(ctx)) > 3) PICKED.elk(g, [c.iid], ctx, { side: 'theirs' }); else { const f = permanents(g).find(x => isA(x, 'food')); if (f) PICKED.elk(g, [f.iid], ctx); } }], // Oko (Opp: your best creature, else its own Food)
  [/^oko swaps$/i, (g, m, ctx) => { if (ctx.choose) return youPick(g, ctx, { ids: permanents(g).filter(c => (G.isCreature(c) || isA(c, 'artifact')) && !c.commander).map(c => c.iid), fn: 'okoMine', worst: true, title: 'Exchange which of your artifacts or creatures?' }); const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const mine = permanents(g).filter(c => (G.isCreature(c) || isA(c, 'artifact')) && !c.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; const theirs = o && o.zones && creatures(o, x => !x.commander && stats(x, factsOf(x, defOf)).pow <= 3).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (mine && theirs) { gainControl(g, mine.iid, o, defOf); gainControl(o, theirs.iid, g, defOf); } }],
  [/^singularity rupture$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); [g, o].filter(t => t && t.zones).forEach(t => creatures(t, c => !stats(c, factsOf(c, defOfCtx(ctx))).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); if (o && o.zones) G.mill(o, Math.floor(o.zones.library.length / 2)); }],
  [/^invert polarity$/i, (g, m, ctx) => { const game = gameOf(g, ctx); const s2 = game && game.bot && game.bot.s; const inst = s2 && s2.stack && s2.cards[s2.stack.iid]; if (!inst || g !== game) return G.log(g, 'Invert Polarity: no spell to take.'); counterStack(game); G.log(g, `Invert Polarity: ${inst.name} was countered.`); }],
  [/^neoform$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const sac = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).pop(); const k = (sac ? cmcOfInst(sac, defOf) : 0) + 1; const ids = g.zones.library.filter(iid => G.isCreature(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) === k); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, min: 0, fn: 'neoform', title: `Put which creature (mana value ${k}) onto the battlefield?` }); PICKED.neoform(g, ids.slice(0, 1)); }], // (the sacrificed creature: the last creature card in your graveyard)
  [/^ringsight searches$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const cols = new Set(creatures(g, c => /\blegendary\b/i.test(c.typeLine || '')).flatMap(c => colorsOfInst(c, defOf))); const ids = g.zones.library.filter(iid => colorsOfInst(g.cards[iid], defOf).some(k => cols.has(k))); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, min: 0, fn: 'tutorHand', title: 'Put which card into your hand?' }); PICKED.tutorHand(g, [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf)).slice(0, 1)); }],
  [/^mnemonic betrayal$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; o.zones.graveyard.slice().forEach(iid => { const mine = takeCard(o, iid, g, 'exile', { quiet: true, defOf }); if (mine && !G.isLand(mine)) mine.playable = { turn: g.turn, anyMana: true }; }); }],
  [/^untap your creatures$/i, g => creatures(g).forEach(c => { c.tapped = false; c.tappedFor = null; })], // Jeskai Ascendancy
  [/^counter their spell unless it pays your greatest power$/i, (g, m, ctx) => { const game = gameOf(g, ctx); const s2 = game && game.bot && game.bot.s; const inst = s2 && s2.stack && s2.cards[s2.stack.iid]; if (!inst || g !== game) return; const n = Math.max(0, ...creatures(g).map(c => stats(c, factsOf(c, defOfCtx(ctx))).pow)); const cost = `{${n}}`; if (n && G.autoPay(JSON.parse(JSON.stringify(s2)), cost)) return void G.autoPay(s2, cost); counterStack(game); }], // Repulsive Mutation
  [/^jodah cascades$/i, (g, m, ctx) => { const sp = ctx.castSpell; const defOf = defOfCtx(ctx); const mv = sp ? cmcOfInst(sp, defOf) : 0; const seen = []; let hit = null; for (const iid of g.zones.library.slice()) { const c = g.cards[iid]; seen.push(iid); if (!G.isLand(c) && /\blegendary\b/i.test(c.typeLine || '') && cmcOfInst(c, defOf) < mv) { hit = c; break; } } G.shuffleArray(seen.filter(iid => !hit || iid !== hit.iid)).forEach(iid => G.move(g, iid, 'library', { bottom: true })); if (hit) { G.move(g, hit.iid, 'exile'); castFree(g, hit, ctx, defOf); } }], // Jodah
  [/^doppelgang$/i, (g, m, ctx) => { const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 1; const ids = permanents(g).filter(c => !c.token).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, min: 0, max: x, fn: 'doppel', n: x, title: `Make ${x} token copies each of up to ${x} permanents` }); PICKED.doppel(g, permanents(g).filter(c => G.isCreature(c)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, x).map(c => c.iid), ctx, { n: x }); }], // (yours)
  [/^double counters on two of yours$/i, (g, m, ctx) => { const ids = permanents(g).filter(c => (G.isCreature(c) || isA(c, 'artifact')) && Object.values(c.counters || {}).some(n => n > 0)).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, min: 0, max: 2, fn: 'doubleCounters', title: 'Double the counters on up to two' }); PICKED.doubleCounters(g, ids.slice(0, 2)); }], // Zimone
  [/^counter it if it was free$/i, (g, m, ctx) => { const sp = ctx.castSpell; const game = gameOf(g, ctx); const s2 = game && game.bot && game.bot.s; if (sp && sp.freeCast && s2 && s2.stack && s2.cards[s2.stack.iid] === sp) { counterStack(game); G.log(g, `Lavinia: countered ${sp.name}.`); } }], // (Opp's spells)
  [/^tezzeret ten$/i, g => { const ids = g.zones.library.slice(0, 10); ids.forEach(iid => G.move(g, iid, 'exile')); ids.filter(iid => isA(g.cards[iid], 'artifact')).forEach(iid => G.move(g, iid, 'battlefield', { put: true })); }],
  [/^another of yours gains protection from creatures$/i, (g, m, ctx) => { const ids = creatures(g, c => c !== ctx.self).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'proCreatures', title: 'Which creature gains protection from creatures this turn?' }); const c = creatures(g, x => x !== ctx.self && x.attacking)[0]; if (c) PICKED.proCreatures(g, [c.iid]); }], // Pippin (the card type: creature)
  [/^the new goblins gain haste$/i, g => creatures(g, c => c.token && isA(c, 'goblin') && c.enteredTurn === g.turn).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; })], // Ovika
  [/^airbend one of theirs$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o, c => !c.commander).map(c => c.iid), min: 0, fn: 'airbend', title: 'Airbend which creature?' }); const c = creatures(o, x => !x.commander).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.airbend(g, [c.iid], ctx); }], // Aang
  [/^atraxa reveals$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 10); const kinds = CARD_TYPE_CHOICES.filter(k => ids.some(iid => isA(g.cards[iid], k))); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, min: 0, max: kinds.length, fn: 'handRestBottom', title: 'Take one card of each card type (the rest go under)' }); const keep = []; kinds.forEach(k => { const c = ids.filter(iid => !keep.includes(iid) && isA(g.cards[iid], k)).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; if (c) keep.push(c); }); PICKED.handRestBottom(g, keep, ctx, { ids }); }], // Atraxa, Grand Unifier
  [/^one of theirs third from the top$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = permanents(o).filter(c => !G.isLand(c)).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, min: 0, fn: 'thirdFromTop', title: 'Put which nonland permanent third from the top?' }); const c = permanents(o).filter(x => ids.includes(x.iid)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.thirdFromTop(g, [c.iid], ctx); }], // Riptide Gearhulk
  [/^the opponent exiles a card or permanent$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const w = worstInHand(o); if (w) return void G.move(o, w, 'exile'); const c = permanents(o).filter(x => !x.commander).sort((a, b) => worthOf(a, defOfCtx(ctx)) - worthOf(b, defOfCtx(ctx)))[0]; if (c) G.move(o, c.iid, 'exile'); }], // Nicol Bolas, Dragon-God (its owner's choice)
  [/^bolas wins against no legends$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (!permanents(o).some(c => (G.isCreature(c) && /\blegendary\b/i.test(c.typeLine || '')) || isPlaneswalker(c))) return runEffect(g, 'you win the game', ctx); }],
  [/^sorcerer class burns$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const n = (g.spellTurn === g.turn ? (g.castThisTurn || []) : []).filter(x => /\b(instant|sorcery)\b/i.test(x.typeLine || '')).length; if (game && n) addLife(game, g === game ? 'opp' : 'you', -n); }],
  [/^drain one if a spell was discarded$/i, (g, m, ctx) => { const d = g.lastDiscard; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!d || !game || !/\b(instant|sorcery)\b/i.test(front(d.typeLine || ''))) return; addLife(game, g === game ? 'opp' : 'you', -1); addLife(game, g === game ? 'you' : 'opp', 1); }], // Vohar
  // ---- Blue cards, batch 13 (settleNear) ----
  [/^pay one for each (other creature you control|card in your hand) or sacrifice this$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield') return; const n = /hand/i.test(m[1]) ? g.zones.hand.length : creatures(g, c => c !== me).length; if (!n) return; const cost = `{${n}}`; if (G.autoPay(JSON.parse(JSON.stringify(g)), cost)) return void G.autoPay(g, cost); G.move(g, me.iid, 'graveyard'); G.log(g, `${me.name}: couldn't pay ${cost}.`); }, (m, ctx) => !!ctx.self], // Fettergeist, Extravagant Spirit
  [/^the opponent discards its traps$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) o.zones.hand.slice().filter(iid => isA(o.cards[iid], 'trap')).forEach(iid => G.move(o, iid, 'graveyard')); }], // Trapfinder's Trick
  [/^one of their red or green creatures gets -2\/-0$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const ids = creatures(o, c => colorsOfInst(c, defOf).some(k => k === 'R' || k === 'G')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'shrinkPow', n: 2, title: 'Which red or green creature gets -2/-0?' }); if (ids[0]) PICKED.shrinkPow(g, [ids[0]], ctx, { side: 'theirs', n: 2 }); }], // Wilderness Hypnotist
  [/^this creature takes (\d+) damage$/i, (g, m, ctx) => { const c = ctx.self; if (!c || c.zone !== 'battlefield') return; c.damageTaken = (c.damageTaken || 0) + Number(m[1]); if (c.damageTaken >= stats(c, factsOf(c, defOfCtx(ctx))).tou) G.move(g, c.iid, c.commander ? 'command' : 'graveyard'); }, (m, ctx) => !!ctx.self], // Psionic Entity
  [/^pay \{u\}\{u\} or this phases out$/i, (g, m, ctx) => { const c = ctx.self; if (!c || c.zone !== 'battlefield') return; if (G.autoPay(JSON.parse(JSON.stringify(g)), '{U}{U}')) return void G.autoPay(g, '{U}{U}'); c.phasedOut = true; delete c.attacking; }, (m, ctx) => !!ctx.self], // Vaporous Djinn
  [/^cut the tethers$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => creatures(t, c => isA(c, 'spirit')).forEach(c => { if (t !== g && G.autoPay(JSON.parse(JSON.stringify(t)), '{3}')) return void G.autoPay(t, '{3}'); G.move(t, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'); })); }], // (you never pay for your own)
  [/^unblockable if a land was milled$/i, (g, m, ctx) => { const top = g.cards[g.zones.graveyard[g.zones.graveyard.length - 1]]; if (ctx.self && top && G.isLand(top)) unblockable(ctx.self); }, (m, ctx) => !!ctx.self], // Saprazzan Breaker
  [/^top one of their artifacts$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = permanents(o).filter(c => isA(c, 'artifact')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'topOfLibrary', title: 'Put which artifact on top of its library?' }); const c = permanents(o).filter(x => ids.includes(x.iid)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.topOfLibrary(g, [c.iid], ctx, { side: 'theirs' }); }], // Looming Hoverguard
  // ---- Blue cards, batch 12, chunk 3 (settleNear) ----
  [/^top one of their red or green creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const ids = creatures(o, c => colorsOfInst(c, defOf).some(k => k === 'R' || k === 'G')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'topOfLibrary', title: 'Put which red or green creature on top of its library?' }); const c = creatures(o, x => ids.includes(x.iid)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.topOfLibrary(g, [c.iid], ctx, { side: 'theirs' }); }], // Hunting Drake
  [/^return a white or black creature of yours$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = creatures(g, c => colorsOfInst(c, defOf).some(k => k === 'W' || k === 'B')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'bounceOwn', title: 'Return which white or black creature?' }); }], // Escape Routes (Opp keeps its own)
  [/^tap the small creatures$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => creatures(t, c => c !== ctx.self && stats(c, factsOf(c, defOf)).tou <= 2).forEach(c => { c.tapped = true; })); }], // Thundercloud Elemental
  [/^neurok familiar reveals$/i, g => { const top = g.cards[g.zones.library[0]]; if (top) G.move(g, top.iid, isA(top, 'artifact') ? 'hand' : 'graveyard'); }],
  [/^peek at your top card$/i, (g, m, ctx) => { const top = g.cards[g.zones.library[0]]; if (top && !isOpps(gameOf(g, ctx) || g, g)) G.log(g, `${nameOfSrc(ctx)}: your top card is ${top.name}.`); }], // Callous Deceiver
  [/^callous deceiver reveals$/i, (g, m, ctx) => { const top = g.cards[g.zones.library[0]]; const c = ctx.self; if (!top || !c) return; G.log(g, `${c.name}: revealed ${top.name}.`); if (!G.isLand(top)) return; pumpBy(c, 1, 0); PICKED.flyTurn(g, [c.iid]); }, (m, ctx) => !!ctx.self],
  [/^illusionary presence walks$/i, (g, m, ctx) => { const c = ctx.self; const o = otherOf(g, ctx) || otherTable(g); if (!c || !o || !o.zones) return; const k = ['island', 'swamp', 'mountain', 'forest', 'plains'].map(x => ({ x, n: permanents(o).filter(l => isA(l, x)).length })).sort((a, b) => b.n - a.n)[0]; if (k && k.n) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), `${k.x}walk`])] }; }, (m, ctx) => !!ctx.self], // (the opponent's most common land type)
  [/^the opponent draws a card$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.drawCards(o, 1, isOpps(gameOf(g, ctx) || g, o)); }], // Sibilant Spirit (it always does)
  [/^a white or black creature of yours flies$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = creatures(g, c => colorsOfInst(c, defOf).some(k => k === 'W' || k === 'B')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'flyTurn', title: 'Which white or black creature gains flying?' }); if (ids[0]) PICKED.flyTurn(g, [ids[0]]); }], // Sky Weaver
  [/^psychic transfer$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!game) return; if (Math.abs((game.life || 0) - (game.oppLife || 0)) > 5) return G.log(g, 'Psychic Transfer: the life totals are too far apart.'); const a = game.life; game.life = game.oppLife; game.oppLife = a; G.log(g, `Psychic Transfer: life totals exchanged (${game.life} / ${game.oppLife}).`); }],
  [/^exile your top five with this, face down$/i, (g, m, ctx) => { const me = ctx.self; g.zones.library.slice(0, 5).forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].faceDown = true; if (me) g.cards[iid].exiledWith = me.iid; }); }], // Duplicity
  [/^duplicity swaps$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const held = g.zones.exile.filter(iid => g.cards[iid].exiledWith === me.iid); if (held.length <= g.zones.hand.length && !ctx.choose) return; const hand = g.zones.hand.slice(); hand.forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].faceDown = true; g.cards[iid].exiledWith = me.iid; }); held.forEach(iid => { g.cards[iid].faceDown = false; delete g.cards[iid].exiledWith; G.move(g, iid, 'hand'); }); }, (m, ctx) => !!ctx.self], // (you always swap; Opp when it gains cards)
  [/^top this at end of combat$/i, (g, m, ctx) => { if (ctx.self) ctx.self.outriggerTop = true; }, (m, ctx) => !!ctx.self], // Saprazzan Outrigger (endOfCombat: attackers)
  [/^suffocation$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -4); return runEffect(g, 'you draw a card next upkeep', ctx); }],
  [/^metathran aerostat swaps$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const defOf = defOfCtx(ctx); const ids = g.zones.hand.filter(iid => G.isCreature(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) === x); if (ctx.choose) return youPick(g, ctx, { from: 'hand', ids, min: 0, fn: 'dermoplasm', onto: me.iid, title: `Put which creature (mana value ${x}) onto the battlefield (this returns)?` }); if (ids[0]) PICKED.dermoplasm(g, [ids[0]], ctx, { onto: me.iid }); }, (m, ctx) => !!ctx.self],
  // ---- Blue cards, batch 12, chunk 2 (settleNear) ----
  [/^discard a card or sacrifice this$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; if (ctx.choose) return youPick(g, ctx, { from: 'hand', ids: g.zones.hand.slice(), min: 0, fn: 'discardOrSac', onto: me.iid, worst: true, title: 'Discard a card to keep this? (None: sacrifice it)' }); PICKED.discardOrSac(g, [worstInHand(g)].filter(Boolean), ctx, { onto: me.iid }); }, (m, ctx) => !!ctx.self], // Coral Net's creature
  [/^return two of your lands$/i, (g, m, ctx) => { const ids = permanents(g).filter(G.isLand).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, min: Math.min(2, ids.length), max: 2, fn: 'bounceOwn', worst: true, title: 'Return which two lands?' }); PICKED.bounceOwn(g, permanents(g).filter(G.isLand).sort((a, b) => b.tapped - a.tapped).slice(0, 2).map(c => c.iid)); }], // Sea Drake
  [/^disappear$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !me.attachedTo) return; const o = otherOf(g, ctx) || otherTable(g); const t = [o, g].filter(x => x && x.cards).find(x => x.cards[me.attachedTo] && x.cards[me.attachedTo].zone === 'battlefield'); const c = t && t.cards[me.attachedTo]; if (c) G.move(t, c.iid, c.commander ? 'command' : 'hand'); if (me.zone === 'battlefield') G.move(g, me.iid, 'hand'); }, (m, ctx) => !!ctx.self],
  [/^erratic mutation$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'erratic', title: 'Which creature gets +X/-X?' }); const c = creatures(o).sort((a, b) => stats(a, factsOf(a, defOfCtx(ctx))).tou - stats(b, factsOf(b, defOfCtx(ctx))).tou)[0]; PICKED.erratic(g, c ? [c.iid] : [], ctx, { side: 'theirs' }); }],
  [/^inventory of (frantic inventory|take inventory)$/i, (g, m, ctx) => { const nm = m[1].replace(/\b\w/g, k => k.toUpperCase()); const n = g.zones.graveyard.filter(iid => g.cards[iid].name === nm && g.cards[iid] !== ctx.self).length; G.drawCards(g, 1 + n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^pay \{u\} or destroy a knight$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const ids = o && o.zones ? creatures(o, c => isA(c, 'knight')).map(c => c.iid) : []; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, min: 0, fn: 'mistKnight', title: 'Destroy which Knight? (None: pay {U})' }); PICKED.mistKnight(g, ids.slice(0, 1), ctx); }], // Knight of the Mists
  [/^mill one of their top (two|five)$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = o.zones.library.slice(0, /five/i.test(m[1]) ? 5 : 2); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'library', ids, fn: 'millTheirTop', title: 'Put which one into their graveyard?' }); const defOf = defOfCtx(ctx); const c = [...ids].sort((a, b) => (G.isLand(o.cards[a]) - G.isLand(o.cards[b])) || cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0]; if (c) G.move(o, c, 'graveyard'); }], // Wu Spy, Balshan Beguiler
  [/^tap the enchanted creature with a desert$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !me.attachedTo) return; if (!permanents(g).some(c => isA(c, 'desert')) && !g.zones.graveyard.some(iid => isA(g.cards[iid], 'desert'))) return; const c = lastTables.concat([g, otherOf(g, ctx)]).filter(t => t && t.cards).map(t => t.cards[me.attachedTo]).find(x => x && x.zone === 'battlefield'); if (c) c.tapped = true; }, (m, ctx) => !!ctx.self], // Unquenchable Thirst
  [/^shattered ego tucks$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !me.attachedTo) return; const o = otherOf(g, ctx) || otherTable(g); const t = [o, g].filter(x => x && x.cards).find(x => x.cards[me.attachedTo] && x.cards[me.attachedTo].zone === 'battlefield'); const c = t && t.cards[me.attachedTo]; if (!c) return; if (c.commander || c.token) return G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); G.move(t, c.iid, 'library'); const L = t.zones.library; const i = L.indexOf(c.iid); if (i >= 0) { L.splice(i, 1); L.splice(Math.min(2, L.length), 0, c.iid); } }, (m, ctx) => !!ctx.self],
  [/^skip your next untap step$/i, g => permanents(g).forEach(c => { c.skipUntap = true; })], // Avizoa
  [/^return one of theirs no bigger than your warriors$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const n = creatures(g, c => isA(c, 'warrior')).length; const ids = creatures(o, c => stats(c, factsOf(c, defOf)).pow <= n).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, min: 0, fn: 'bounceTheirs', title: `Return which creature with power ${n} or less?` }); const c = creatures(o, x => ids.includes(x.iid)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.bounceTheirs(g, [c.iid], ctx, { side: 'theirs' }); }], // Nimbus Champion
  [/^planar overlay$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => ['plains', 'island', 'swamp', 'mountain', 'forest'].forEach(k => { const l = permanents(t).filter(c => G.isLand(c) && isA(c, k)).sort((a, b) => b.tapped - a.tapped)[0]; if (l) G.move(t, l.iid, 'hand'); })); }], // (the tapped one of each type)
  [/^zubera draws three if it took four$/i, (g, m, ctx) => { const d = ctx.dead || ctx.self; if (d && (d.damageTaken || 0) >= 4) G.drawCards(g, 3, isOpps(gameOf(g, ctx) || g, g)); }], // Rushing-Tide Zubera
  [/^exile artifacts and enchantments from graveyards$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => t.zones.graveyard.slice().filter(iid => isA(t.cards[iid], 'artifact') || isA(t.cards[iid], 'enchantment')).forEach(iid => G.move(t, iid, 'exile'))); }], // Saprazzan Bailiff
  [/^return artifacts and enchantments from graveyards$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => t.zones.graveyard.slice().filter(iid => isA(t.cards[iid], 'artifact') || isA(t.cards[iid], 'enchantment')).forEach(iid => G.move(t, iid, 'hand'))); }],
  [/^venarian glimmer$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const ids = o.zones.hand.filter(iid => !G.isLand(o.cards[iid]) && cmcOfInst(o.cards[iid], defOf) <= x); G.log(g, `${nameOfSrc(ctx)}: their hand is ${o.zones.hand.map(i => o.cards[i].name).join(', ') || 'empty'}.`); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'hand', ids, fn: 'discardTheirs', title: `Discard which card (mana value ${x} or less)?` }); const c = [...ids].sort((a, b) => cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0]; if (c) PICKED.discardTheirs(g, [c], ctx); }],
  [/^tap your lands$/i, g => permanents(g).filter(G.isLand).forEach(c => { c.tapped = true; })], // Troublesome Spirit
  [/^browse$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 5); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, fn: 'handRestExile', title: 'Put which into your hand? (the rest are exiled)' }); const defOf = defOfCtx(ctx); const k = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; PICKED.handRestExile(g, k ? [k] : [], ctx, { ids }); }],
  [/^exile your hand with this$/i, (g, m, ctx) => { const me = ctx.self; g.zones.hand.slice().forEach(iid => { G.move(g, iid, 'exile'); if (me) g.cards[iid].exiledWith = me.iid; }); }], // Wormfang Behemoth
  [/^cephalid shrine taxes$/i, (g, m, ctx) => { const sp = ctx.castSpell; const game = gameOf(g, ctx); if (!sp || !game || !game.bot) return; const s2 = game.bot.s; if (!(s2.stack && s2.cards[s2.stack.iid] === sp)) return; const n = [game, s2].reduce((k, t) => k + t.zones.graveyard.filter(iid => t.cards[iid].name === sp.name).length, 0); const cost = `{${n}}`; if (!n) return; if (G.autoPay(JSON.parse(JSON.stringify(s2)), cost)) return void G.autoPay(s2, cost); counterStack(game); G.log(g, `Cephalid Shrine: countered ${sp.name}.`); }], // (Opp's spells)
  [/^temporal eddy$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = permanents(o).filter(c => G.isCreature(c) || G.isLand(c)).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'topOfLibrary', title: 'Put which creature or land on top of its library?' }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0] || permanents(o).find(G.isLand); if (c) PICKED.topOfLibrary(g, [c.iid], ctx, { side: 'theirs' }); }],
  [/^pay per counter or sacrifice this$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield') return; const n = (me.counters || {})['+1/+1'] || 0; const cost = `{${n}}`; if (!n) return; if (G.autoPay(JSON.parse(JSON.stringify(g)), cost)) return void G.autoPay(g, cost); G.move(g, me.iid, 'graveyard'); }, (m, ctx) => !!ctx.self], // Phantasmal Sphere
  // ---- Blue cards, batch 12, chunk 1 (settleNear) ----
  [/^return two of their attackers$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = creatures(o, c => c.attacking).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, min: Math.min(1, ids.length), max: 2, fn: 'bounceTheirs', title: 'Return one or two attacking creatures' }); PICKED.bounceTheirs(g, creatures(o, c => c.attacking).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, 2).map(c => c.iid), ctx, { side: 'theirs' }); }], // Command of Unsummoning
  [/^untap and transform this if a creature was discarded$/i, (g, m, ctx) => { const me = ctx.self; const d = g.lastDiscard; if (!me || !d || !G.isCreature(d) || d.zone !== 'graveyard') return; me.tapped = false; me.tappedFor = null; if (!me.flipped) transformNow(g, me, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self], // Civilized Scholar
  [/^tap and transform this if you didn't attack$/i, (g, m, ctx) => { const me = ctx.self; if (!me || g.attackedTurn === g.turn) return; me.tapped = true; transformNow(g, me, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self], // Homicidal Brute
  [/^volcanic eruption$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const x = (ctx.self && ctx.self.xValue) || Number(ctx.x) || 0; const ids = permanents(o).filter(c => isA(c, 'mountain')).map(c => c.iid); if (!x) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, min: Math.min(x, ids.length), max: x, fn: 'eruption', title: `Destroy ${x} Mountain${x === 1 ? '' : 's'}` }); PICKED.eruption(g, ids.slice(0, x), ctx); }],
  [/^churning eddy$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'eddyCreature', title: 'Return which creature?' }); const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; const l = permanents(o).filter(G.isLand).sort((a, b) => G.producesOf(b).length - G.producesOf(a).length)[0]; PICKED.bounceTheirs(g, [c, l].filter(Boolean).map(x => x.iid), ctx, { side: 'theirs' }); }],
  [/^this creature's base power copies a creature's$/i, (g, m, ctx) => { const me = ctx.self; const o = otherOf(g, ctx) || otherTable(g); if (!me || !o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'manglerPower', onto: me.iid, title: "Take which creature's power as this creature's base power?" }); const defOf = defOfCtx(ctx); const c = creatures(o).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (c) PICKED.manglerPower(g, [c.iid], ctx, { side: 'theirs', onto: me.iid }); }, (m, ctx) => !!ctx.self], // Riptide Mangler
  [/^one of their lands becomes an island$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = permanents(o).filter(c => G.isLand(c) && !isA(c, 'island')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'becomesIsland', title: 'Which of their lands becomes an Island?' }); if (ids[0]) PICKED.becomesIsland(g, [ids[0]], ctx); }], // Kukemssa Serpent
  [/^return a land or sacrifice this (?:aura|creature)$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const ids = permanents(g).filter(G.isLand).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, min: 0, fn: 'snareLand', onto: me.iid, worst: true, title: 'Return which land to keep this Aura? (None: sacrifice it)' }); const l = permanents(g).filter(G.isLand).sort((a, b) => b.tapped - a.tapped)[0]; PICKED.snareLand(g, l ? [l.iid] : [], ctx, { onto: me.iid }); }, (m, ctx) => !!ctx.self], // Vapor Snare
  [/^one of theirs gets -(\d+)\/-0 this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const n = Number(m[1]); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), min: 0, fn: 'shrinkPow', n, title: `Which creature gets -${n}/-0 this turn?` }); const c = creatures(o).sort((a, b) => stats(b, factsOf(b, defOfCtx(ctx))).pow - stats(a, factsOf(a, defOfCtx(ctx))).pow)[0]; if (c) PICKED.shrinkPow(g, [c.iid], ctx, { side: 'theirs', n }); }], // Ant-Man's Air Force, Nebelgast Intruder
  [/^your wizards gain flying this turn$/i, g => PICKED.flyTurn(g, creatures(g, c => isA(c, 'wizard')).map(c => c.iid))], // Gempalm Sorcerer
  [/^foreshadow$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.mill(o, 1); return runEffect(g, 'you draw a card next upkeep', ctx); }],
  [/^a wizard of yours gets \+2\/\+2 and shroud$/i, (g, m, ctx) => { const ids = creatures(g, c => isA(c, 'wizard')).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'courierBoost', title: 'Which Wizard gets +2/+2 and shroud?' }); const c = creatures(g, x => isA(x, 'wizard')).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.courierBoost(g, [c.iid]); }], // Ghosthelm Courier (this turn)
  [/^shuffle this into your library$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield') return; G.move(g, me.iid, me.commander ? 'command' : 'library'); G.shuffle(g); }, (m, ctx) => !!ctx.self], // Cerulean Sphinx
  [/^tap every blue creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => creatures(t, c => colorsOfInst(c, defOf).includes('U')).forEach(c => { c.tapped = true; })); }], // Riptide
  [/^ether well$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'etherWell', title: 'Put which creature on top of its library? (red: the bottom)' }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.etherWell(g, [c.iid], ctx); }],
  [/^maelstrom djinn vanishes$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; G.counter(g, me.iid, 'time', 2, { effect: true }); me.grantedLines = [...new Set([...(me.grantedLines || []), 'Vanishing'])]; }, (m, ctx) => !!ctx.self],
  [/^telekinesis$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'telekinesis', title: 'Tap which creature (no combat damage; frozen two untaps)?' }); const c = creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.telekinesis(g, [c.iid], ctx); }],
  [/^pay \{u\}\{u\}\{u\} to return this to hand$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'graveyard') return; if (!G.autoPay(JSON.parse(JSON.stringify(g)), '{U}{U}{U}')) return; G.autoPay(g, '{U}{U}{U}'); G.move(g, me.iid, 'hand'); }, (m, ctx) => !!ctx.self], // Puppet Master (paid when it can be)
  [/^goad the opponent's creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) creatures(o).forEach(c => goad(o, c)); }], // Taunt (read as goaded)
  [/^ransack$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = o.zones.library.slice(0, 5); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'library', ids, min: 0, max: ids.length, fn: 'bottomTheirs', title: 'Put which on the bottom of their library? (the rest stay on top)' }); const defOf = defOfCtx(ctx); PICKED.bottomTheirs(g, ids.filter(iid => !G.isLand(o.cards[iid]) && cmcOfInst(o.cards[iid], defOf) >= 2), ctx); }],
  [/^dichotomancy$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; permanents(o).filter(c => c.tapped && !G.isLand(c)).forEach(c => { const iid = o.zones.library.find(i => o.cards[i].name === c.name); if (!iid) return; const mine = takeCard(o, iid, g, 'exile', { quiet: true, defOf }); if (mine) G.move(g, mine.iid, 'battlefield', { put: true }); }); G.shuffle(o); }],
  [/^wall of wonder attacks$/i, (g, m, ctx) => { const c = ctx.self; if (!c) return; pumpBy(c, 4, -4); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), DEFENDER_ATTACKS])] }; }, (m, ctx) => !!ctx.self],
  [/^aether burst$/i, (g, m, ctx) => { const n = 1 + [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).reduce((k, t) => k + t.zones.graveyard.filter(iid => t.cards[iid].name === 'Aether Burst' && t.cards[iid] !== ctx.self).length, 0); return runEffect(g, `return ${n} of their creatures`, ctx); }],
  [/^a snow land of yours is 2\/2 this turn$/i, (g, m, ctx) => { const ids = permanents(g).filter(c => G.isLand(c) && isA(c, 'snow') && !G.isCreature(c)).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'becomesPT', pt: '2/2', title: 'Which snow land becomes a 2/2 this turn?' }); if (ids[0]) PICKED.becomesPT(g, [ids[0]], ctx, { pt: '2/2' }); }], // Balduvian Conjurer
  [/^mindculling$/i, (g, m, ctx) => { G.drawCards(g, 2, isOpps(gameOf(g, ctx) || g, g)); const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) for (let i = 0; i < 2; i++) { const w = worstInHand(o); if (w) G.move(o, w, 'graveyard'); } }],
  [/^barrin's unmaking$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const count = {}; [g, o].forEach(t => permanents(t).forEach(c => colorsOfInst(c, defOf).forEach(k => { count[k] = (count[k] || 0) + 1; }))); const top = Math.max(0, ...Object.values(count)); const common = Object.keys(count).filter(k => count[k] === top); const ids = permanents(o).filter(c => colorsOfInst(c, defOf).some(k => common.includes(k))).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids, fn: 'barrin', title: 'Return which permanent of the most common color?' }); const c = permanents(o).filter(x => ids.includes(x.iid)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) PICKED.barrin(g, [c.iid], ctx); }],
  [/^frostpyre searches$/i, (g, m, ctx) => { const names = new Set(g.zones.graveyard.map(iid => g.cards[iid].name)); const ids = g.zones.library.filter(iid => names.has(g.cards[iid].name) && /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || ''))); if (ctx.choose) return youPick(g, ctx, { from: 'library', ids, min: 0, fn: 'tutorHand', title: 'Put which matching instant or sorcery into your hand?' }); PICKED.tutorHand(g, ids.slice(0, 1)); }], // Frostpyre Arcanist
  // ---- Blue cards, batch 11, chunk 3 (settleNear) ----
  [/^mimeofacture$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: permanents(o).map(c => c.iid), fn: 'mimeo', title: 'Copy the name of which of their permanents (from their library)?' }); const names = new Set(o.zones.library.map(i => o.cards[i].name)); const c = permanents(o).filter(x => names.has(x.name)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) PICKED.mimeo(g, [c.iid], ctx); else G.shuffle(o); }],
  [/^return an enchantment or sacrifice this$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const o = otherOf(g, ctx) || otherTable(g); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: o && o.zones ? permanents(o).filter(c => isA(c, 'enchantment')).map(c => c.iid) : [], min: 0, fn: 'drakeFam', onto: me.iid, title: 'Return which of their enchantments? (None: one of yours)' }); const e = o && o.zones && permanents(o).filter(c => isA(c, 'enchantment')).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; PICKED.drakeFam(g, e ? [e.iid] : [], ctx, { side: e ? 'theirs' : undefined, onto: me.iid }); }, (m, ctx) => !!ctx.self], // Drake Familiar (Opp: yours, else it's sacrificed)
  [/^disarm$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const equipped = new Set(permanents(o).filter(e => e.attachedTo && isA(e, 'equipment')).map(e => e.attachedTo)); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), fn: 'disarm', title: 'Unattach the Equipment from which creature?' }); const c = creatures(o, x => equipped.has(x.iid))[0]; if (c) PICKED.disarm(g, [c.iid], ctx, { side: 'theirs' }); }],
  [/^keeper of the cadence tucks$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = o.zones.graveyard.filter(iid => isA(o.cards[iid], 'artifact') || /\b(instant|sorcery)\b/i.test(front(o.cards[iid].typeLine || ''))); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'graveyard', ids, fn: 'graveBottomTheirs', title: 'Put which card from their graveyard on the bottom of their library?' }); const defOf = defOfCtx(ctx); const c = [...ids].sort((a, b) => cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0]; if (c) PICKED.graveBottomTheirs(g, [c], ctx); }],
  [/^return another of yours$/i, (g, m, ctx) => { const ids = creatures(g, c => c !== ctx.self).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, fn: 'bounceOwn', worst: true, title: 'Return which of your creatures?' }); const c = creatures(g, x => x !== ctx.self && !x.commander).sort((a, b) => worthOf(a, defOfCtx(ctx)) - worthOf(b, defOfCtx(ctx)))[0]; if (c) PICKED.bounceOwn(g, [c.iid]); }], // Yarok's Wavecrasher
  [/^cyclone sire animates a land$/i, (g, m, ctx) => { const ids = permanents(g).filter(c => G.isLand(c) && !G.isCreature(c)).map(c => c.iid); if (ctx.choose) return youPick(g, ctx, { ids, min: 0, fn: 'sireLand', title: 'Which land becomes a 0/0 Elemental with three +1/+1 counters?' }); if (ids.length) PICKED.sireLand(g, [ids[0]]); }],
  [/^scalpelexis exiles$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; for (let k = 0; k < 20; k++) { const ids = o.zones.library.slice(0, 4); if (!ids.length) break; const names = ids.map(i => o.cards[i].name); ids.forEach(i => G.move(o, i, 'exile')); if (new Set(names).size === names.length) break; } }],
  [/^shifty doppelganger swaps$/i, (g, m, ctx) => { const me = ctx.self; const ids = g.zones.hand.filter(iid => G.isCreature(g.cards[iid])); if (ctx.choose) return youPick(g, ctx, { from: 'hand', ids, min: 0, fn: 'shifty', onto: me && me.iid, title: 'Put which creature onto the battlefield (haste; sacrificed at the end step)?' }); const defOf = defOfCtx(ctx); const c = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]; if (c) PICKED.shifty(g, [c], ctx, { onto: me && me.iid }); }],
  [/^psychic theft$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; const ids = o.zones.hand.filter(iid => /\b(instant|sorcery)\b/i.test(front(o.cards[iid].typeLine || ''))); G.log(g, `${nameOfSrc(ctx)}: their hand is ${o.zones.hand.map(i => o.cards[i].name).join(', ') || 'empty'}.`); if (ctx.choose) return youPick(g, ctx, { side: 'theirs', from: 'hand', ids, fn: 'psychicTheft', title: 'Exile which instant or sorcery (you may cast it)?' }); const defOf = defOfCtx(ctx); const c = [...ids].sort((a, b) => cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0]; if (c) PICKED.psychicTheft(g, [c], ctx); }],
];
