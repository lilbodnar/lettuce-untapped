/*
 * The computer opponent (Opp), part 6 of 11: 06-effects-4.js
 *
 * The last quarter of EFFECTS (see 03-effects-1.js), and EFFECTS itself: the four quarters in order.
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';

const EFFECTS_4 = [
  // Renewed Solidarity: "for each token you control of the chosen type that entered this turn, create a token that's a copy of it"
  [/^for each token you control of the chosen type that entered this turn, create a token that's a copy of it$/i, (g, m, ctx) => {
    const type = ctx.self && ctx.self.chosenType;
    const list = permanents(g).filter(c => c.token && c.enteredTurn === g.turn && type && isA(c, type));
    list.forEach(c => G.copyAsToken(g, c.iid));
    G.log(g, `${nameOfSrc(ctx)}: copied ${list.length} token${list.length === 1 ? '' : 's'}.`);
  }, (m, ctx) => true],
  // Prophet of the Scarab: "draw cards equal to the number of Zombies you control or the number of Zombie cards in your graveyard, whichever is greater"
  [/^draw cards equal to the number of (\w+?)s you control or the number of \w+ cards in your graveyard, whichever is greater$/i, (g, m, ctx) => {
    const n = Math.max(permanents(g).filter(c => isA(c, m[1])).length, g.zones.graveyard.filter(iid => isA(g.cards[iid], m[1])).length);
    G.drawCards(g, n);
    G.log(g, `${nameOfSrc(ctx)}: drew ${n}.`);
  }],
  // The Scarab God: "you scry X" (filled in)
  [/^you scry (\w+)$/i, (g, m, ctx) => runEffect(g, `scry ${m[1]}`, ctx).length ? undefined : undefined],
  // ---- Bloomburrow (settleBloom) ----
  [/^mill (\w+) for a permanent card and a food if squirrels$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, toNumber(m[1]) || 0);
    G.mill(g, top.length);
    const pick = top.filter(iid => g.cards[iid].zone === 'graveyard' && !/\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || ''))).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    if (pick) G.move(g, pick, 'hand');
    if (permanents(g).some(c => isA(c, 'squirrel')) || (pick && isA(g.cards[pick], 'squirrel'))) artifactTokens(g, ctx.self, 1, 'food');
    G.log(g, `${nameOfSrc(ctx)}: ${pick ? `took ${g.cards[pick].name}` : 'took nothing'}.`);
  }],
  // Rick Jones, Destined Sidekick (settleAlara): "Mill four cards. You may put a Hero or enchantment card from among those cards into your hand."
  // (the costliest one)
  [/^mill (\w+) for an? (\w+) or (\w+) card into your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, toNumber(m[1]) || 0);
    G.mill(g, top.length);
    const pick = top.filter(iid => g.cards[iid].zone === 'graveyard' && (isA(g.cards[iid], m[2]) || isA(g.cards[iid], m[3]))).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    if (pick) G.move(g, pick, 'hand');
    G.log(g, `${nameOfSrc(ctx)}: ${pick ? `took ${g.cards[pick].name}` : 'took nothing'}.`);
  }],
  [/^each player sacrifices a creature or planeswalker or else discards a card$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const c = permanents(t).filter(p => G.isCreature(p) || isPlaneswalker(p)).filter(p => !(ctx.self && p === ctx.self && permanents(t).filter(q => G.isCreature(q)).length > 1)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
      if (c) { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); sacrificed(gameOf(g, ctx) || g, t, c, defOf, t === g ? ctx : null); G.log(t, `${nameOfSrc(ctx)}: sacrificed ${c.name}.`); continue; }
      if (t.zones.hand.length) { const w = worstInHand(t); G.move(t, w, 'graveyard'); G.log(t, `${nameOfSrc(ctx)}: discarded ${t.cards[w].name}.`); }
    }
  }],
  [/^create a food token for every three cards exiled from your graveyard$/i, (g, m, ctx) => {
    let n = 1;
    while (g.zones.graveyard.length >= 3) { g.zones.graveyard.slice(0, 3).forEach(iid => G.move(g, iid, 'exile')); n++; }
    artifactTokens(g, ctx.self, n, 'food');
    G.log(g, `${nameOfSrc(ctx)}: ${n} Food token${n === 1 ? '' : 's'}.`);
  }],
  [/^each creature that is not an insect, rat, spider or squirrel gets -1\/-1 for each of yours that is$/i, (g, m, ctx) => {
    const kinds = ['insect', 'rat', 'spider', 'squirrel'];
    const n = creatures(g, c => kinds.some(k => isA(c, k))).length;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t, c => !kinds.some(k => isA(c, k))).forEach(c => { c.pump = { ...c.pump, pow: ((c.pump && c.pump.pow) || 0) - n, tou: ((c.pump && c.pump.tou) || 0) - n }; });
    G.log(g, `${nameOfSrc(ctx)}: the others get -${n}/-${n} until end of turn.`);
    if (gameOf(g, ctx)) [g, otherOf(g, ctx)].filter(x => x && x.zones).forEach(t => creatures(t).filter(c => stats(c, factsOf(c, defOfCtx(ctx))).tou <= 0).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard')));
  }],
  [/^exile this card from your graveyard$/i, (g, m, ctx) => { if (ctx.self && ctx.self.zone === 'graveyard') G.move(g, ctx.self.iid, 'exile'); }, (m, ctx) => !!ctx.self],
  // Hazel of the Rootbloom, Esika's Chariot, Rootcast Apprenticeship: your most valuable token (a Squirrel twice, for Hazel)
  // Octomancer: "… that entered this turn" (a creature token)
  [/^copy your best (creature token that entered this turn|token)(?:, twice if it is an? (\w+))?$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const fresh = /entered/i.test(m[1]);
    const tok = permanents(g).filter(c => c.token && (!fresh || (G.isCreature(c) && c.enteredTurn === g.turn))).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!tok) return G.log(g, `${nameOfSrc(ctx)}: no token to copy.`);
    m[1] = m[2];
    const n = m[1] && isA(tok, singular(m[1])) ? 2 : 1;
    for (let i = 0; i < n; i++) { const c = G.copyAsToken(g, tok.iid); if (c && tok.bot) c.bot = tok.bot; }
  }],
  // Saw in Half: the opponent's best creature (it comes back as two half-size copies)
  [/^saw a creature in half$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o, x => !stats(x, factsOf(x, defOf)).kw.has('indestructible') && !stats(x, factsOf(x, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to destroy.`);
    const st = stats(c, factsOf(c, defOf));
    const half = `${Math.ceil(Math.max(0, num(factsOf(c, defOf).power)) / 2)}/${Math.ceil(Math.max(0, num(factsOf(c, defOf).toughness)) / 2)}`;
    G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    if (c.zone !== 'graveyard' || c.token) return G.log(g, `${nameOfSrc(ctx)}: destroyed ${c.name}.`);
    for (let i = 0; i < 2; i++) { const tok = G.copyAsToken(o, c.iid); if (tok) { tok.basePT = half; if (c.bot) tok.bot = { ...c.bot }; } }
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${c.name}; its controller got two ${half} copies (was ${st.pow}/${st.tou}).`);
  }],
  [/^target opponent sacrifices a nontoken (\w+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && permanents(o).filter(x => !x.token && isA(x, m[1].toLowerCase())).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: the opponent has no nontoken ${m[1]}.`);
    G.move(o, c.iid, 'graveyard');
    sacrificed(gameOf(g, ctx) || g, o, c, defOf, null);
    G.log(g, `${nameOfSrc(ctx)}: the opponent sacrificed ${c.name}.`);
  }, (m, ctx) => !!ctx.other],
  // Scarlet Witch, Chaotic Avenger (settlePrecons26): the top cards go face down (exiledBy: hers), then the costliest Hero or noncreature spell
  // among all the cards she exiled is cast for free.
  [/^exile the top (\w+) cards of your library face down and cast the best (\w+) or noncreature spell exiled with this creature for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const me = ctx.self;
    g.zones.library.slice(0, toNumber(m[1]) || 0).forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].exiledBy = me.iid; });
    const fits = c => !G.isLand(c) && (isA(c, m[2]) || !G.isCreature(c));
    const pick = g.zones.exile.map(iid => g.cards[iid]).filter(c => c.exiledBy === me.iid && fits(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: exiled ${m[1]} face down; nothing to cast.`);
    delete pick.exiledBy;
    castFree(g, pick, ctx, defOf);
  }, (m, ctx) => !!ctx.self],
  // Etali, Primal Storm: the nonland cards are cast for free (yours and the opponent's, which come over to you)
  [/^exile the top card of each player's library and cast the spells for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const top = t.zones.library[0];
      if (!top) continue;
      G.move(t, top, 'exile');
      const c = t.cards[top];
      G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}.`);
      if (G.isLand(c)) continue;
      const mine = t === g ? c : takeCard(t, top, g, 'exile', { quiet: true, defOf });
      if (mine) castFree(g, mine, ctx, defOf);
    }
  }],
  [/^your best land becomes an? (\d+)\/(\d+) (\w+) creature with (\w+) until end of turn$/i, (g, m, ctx) => {
    const land = permanents(g).filter(c => G.isLand(c) && !G.isCreature(c)).sort((a, b) => (a.tapped - b.tapped) || (G.producesOf(a).length - G.producesOf(b).length))[0];
    if (!land) return G.log(g, `${nameOfSrc(ctx)}: no land to animate.`);
    land.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase()], kw: [m[4].toLowerCase()], turn: g.turn };
    G.log(g, `${land.name} is a ${m[1]}/${m[2]} ${m[3]} with ${m[4]} until end of turn.`);
  }],
  // Sunbird's Invocation (settleBloom)
  [/^cast the best spell with mana value (\d+) or less among the top \1 cards of your library for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = Number(m[1]);
    const top = g.zones.library.splice(0, n);
    const pick = top.filter(iid => !G.isLand(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) <= n).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    const rest = top.filter(iid => iid !== pick);
    G.shuffleArray(rest);
    if (pick) g.zones.library.unshift(pick);
    g.zones.library.push(...rest);
    if (pick) castFree(g, g.cards[pick], ctx, defOf); else G.log(g, `${nameOfSrc(ctx)}: no spell with mana value ${n} or less.`);
  }],
  [/^destroy the opponent's best artifact, creature, enchantment and land$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return;
    const gone = [];
    for (const k of ['artifact', 'creature', 'enchantment', 'land']) {
      const c = permanents(o).filter(x => isA(x, k) && !stats(x, factsOf(x, defOf)).kw.has('indestructible')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
      if (c) { G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); gone.push(c.name); }
    }
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${gone.length ? andList(gone) : 'nothing'}.`);
  }, (m, ctx) => !!ctx.other],
  [/^you draw cards equal to the damage it had$/i, (g, m, ctx) => { const n = (ctx.self && ctx.self.lastInfo && ctx.self.lastInfo.damage) || 0; if (n) G.drawCards(g, n); G.log(g, `${nameOfSrc(ctx)}: drew ${n}.`); }],
  [/^play the best card exiled with this creature for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.exile.map(iid => g.cards[iid]).filter(x => ctx.self && (x.exiledWith === ctx.self.iid || x.hideawayOf === ctx.self.iid)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no card exiled with it.`);
    c.faceDown = false;
    if (G.isLand(c)) { G.move(g, c.iid, 'battlefield', { put: true }); return; }
    castFree(g, c, ctx, defOf);
  }, (m, ctx) => !!ctx.self],
  [/^(\w+) spells you cast this turn are uncounterable$/i, (g, m, ctx) => { g.noCounterTurn = { turn: g.turn, what: m[1].toLowerCase() }; G.log(g, `${nameOfSrc(ctx)}: ${m[1]} spells you cast this turn can't be countered.`); }],
  [/^add \{([WUBRG])\} or \{([WUBRG])\}$/i, (g, m, ctx) => { const k = m[1].toUpperCase(); g.mana[k] = (g.mana[k] || 0) + 1; G.log(g, `${nameOfSrc(ctx)}: added {${k}}.`); }],
  // Kodama of the East Tree (the permanent that entered: entering, or the table's last one)
  [/^put a permanent card from your hand onto the battlefield \(kodama\)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const came = (entering && entering !== true && entering) || g.lastEntered;
    if (!came || came.byKodama) return;
    const mv = cmcOfInst(came, defOf);
    const pick = g.zones.hand.filter(iid => !/\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || '')) && cmcOfInst(g.cards[iid], defOf) <= mv).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    if (!pick) return;
    g.cards[pick].byKodama = true;
    G.move(g, pick, 'battlefield', { put: true });
    G.log(g, `${nameOfSrc(ctx)}: put ${g.cards[pick].name} onto the battlefield.`);
  }],
  [/^discard a card unless you attacked this turn$/i, (g, m, ctx) => { if (condition(g, 'you attacked this turn', ctx)) return; return runEffect(g, 'discard a card', ctx).length ? undefined : undefined; }],
  [/^return the creature that died to the battlefield with an? (\w+) counter$/i, (g, m, ctx) => {
    const c = ctx.dead && g.cards[ctx.dead.iid];
    if (!c || c.zone !== 'graveyard' || c.token) return;
    G.move(g, c.iid, 'battlefield', { put: true });
    G.counter(g, c.iid, m[1].toLowerCase(), 1, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} returned with a ${m[1]} counter.`);
  }],
  [/^steal the opponent's best noncommander creature with a shield counter$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o, x => !x.commander && !stats(x, factsOf(x, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to take.`);
    const mine = gainControl(o, c.iid, g, defOf);
    if (mine) G.counter(g, mine.iid, 'shield', 1, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: gained control of ${c.name}.`);
  }, (m, ctx) => !!ctx.other],
  [/^tap and freeze the opponent's (?:(\w+) )?best nonland permanents?$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const list = o ? permanents(o).filter(c => !G.isLand(c)).sort((a, b) => (a.tapped - b.tapped) || (worthOf(b, defOf) - worthOf(a, defOf))).slice(0, toNumber(m[1] || 'one') || 1) : [];
    list.forEach(c => { c.tapped = true; c.skipUntap = true; });
    G.log(g, `${nameOfSrc(ctx)}: tapped ${list.length ? andList(list.map(c => c.name)) : 'nothing'}; they don't untap next time.`);
  }, (m, ctx) => !!ctx.other],
  [/^return all creature cards from your graveyard to the battlefield as 1\/1 spirits with flying$/i, (g, m, ctx) => {
    const list = g.zones.graveyard.filter(iid => G.isCreature(g.cards[iid]));
    list.forEach(iid => { G.move(g, iid, 'battlefield', { put: true }); const c = g.cards[iid]; c.basePT = '1/1'; c.extraTypes = [...new Set([...(c.extraTypes || []), 'spirit'])]; c.extraKw = [...new Set([...(c.extraKw || []), 'flying'])]; });
    if (ctx.self && ctx.self.zone !== 'exile' && g.cards[ctx.self.iid]) G.move(g, ctx.self.iid, 'exile');
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length} creature card${list.length === 1 ? '' : 's'} as 1/1 Spirits with flying.`);
  }],
  // Arthur, Marigold Knight: tapped and attacking (ctx.joined), back to the hand at end of combat
  [/^put the best creature among the top (\w+) cards of your library onto the battlefield attacking until end of combat$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    if (ctx.self && !ctx.self.attacking) return; // Arthur: only when it's attacking too
    const top = g.zones.library.splice(0, toNumber(m[1]) || 0);
    const pick = top.filter(iid => G.isCreature(g.cards[iid])).sort((a, b) => worthOf(g.cards[b], defOf) - worthOf(g.cards[a], defOf))[0];
    const rest = top.filter(iid => iid !== pick);
    G.shuffleArray(rest);
    g.zones.library.push(...rest);
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no creature card.`);
    g.zones.library.unshift(pick);
    G.move(g, pick, 'battlefield', { put: true });
    const c = g.cards[pick];
    c.tapped = true;
    c.attacking = true;
    c.bounceAfterCombat = true;
    ctx.joined = [...(ctx.joined || []), c.iid];
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} entered tapped and attacking.`);
  }],
  // Echoing Assault: a 1/1 token copy of your best attacking nontoken creature, attacking (ctx.joined), sacrificed at the next end step
  [/^a tapped and attacking 1\/1 copy of your best attacking nontoken creature until the next end step$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x.attacking && !x.token).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    const tok = G.copyAsToken(g, c.iid);
    if (!tok) return;
    tok.basePT = '1/1';
    if (c.bot) tok.bot = { ...c.bot, power: '1', toughness: '1', pow: 1, tou: 1 };
    tok.tapped = true;
    tok.attacking = true;
    ctx.joined = [...(ctx.joined || []), tok.iid];
    atNextEnd(gameOf(g, ctx) || g, g, { sacrifice: tok.iid, name: tok.name });
  }],
  [/^create a treasure token for the first two times this turn$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me) return;
    const key = `${g.turn}${g.offTurn ? 'o' : ''}`;
    if (me.treasurerKey !== key) { me.treasurerKey = key; me.treasurerN = 0; }
    me.treasurerN++;
    if (me.treasurerN <= 2) artifactTokens(g, me, 1, 'treasure');
  }, (m, ctx) => !!ctx.self],
  [/^the opponent's creatures attack next combat if able$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return;
    creatures(o).forEach(c => { c.mustAttackUntil = o.turn + 1; });
    G.log(g, `${nameOfSrc(ctx)}: the opponent's creatures attack next combat if able.`);
  }, (m, ctx) => !!ctx.other],
  [/^you and the opponent each create an? (\w+) token$/i, (g, m, ctx) => {
    artifactTokens(g, ctx.self, 1, m[1].toLowerCase());
    const o = otherOf(g, ctx);
    if (o) artifactTokens(o, null, 1, m[1].toLowerCase());
  }],
  [/^the opponent draws a card, your best creature gets a \+1\/\+1 counter and flying, two cards for you the second time$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (o) G.drawCards(o, 1, isOpps(gameOf(g, ctx) || g, o));
    const c = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) { G.counter(g, c.iid, '+1/+1', 1, { effect: true }); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'flying'])] }; }
    const me = ctx.self;
    const key = `${g.turn}${g.offTurn ? 'o' : ''}`;
    if (me) { if (me.bumbleKey !== key) { me.bumbleKey = key; me.bumbleN = 0; } me.bumbleN++; if (me.bumbleN === 2) G.drawCards(g, 2); }
  }],
  [/^destroy target artifact or enchantment, two if the gift was promised$/i, (g, m, ctx) => runEffect(g, `destroy up to ${ctx.self && ctx.self.giftPromised ? 2 : 1} target artifacts and/or enchantments`, ctx).length ? undefined : undefined],
  [/^return target permanent card from your graveyard to your hand, two if the gift was promised$/i, (g, m, ctx) => runEffect(g, `return up to ${ctx.self && ctx.self.giftPromised ? 'two' : 'one'} target permanent cards from your graveyard to your hand`, ctx).length ? undefined : undefined],
  [/^if the gift was promised, you are protected until your next turn$/i, (g, m, ctx) => {
    if (!(ctx.self && ctx.self.giftPromised)) return;
    g.untilNextTurn = { ...g.untilNextTurn, protection: true, lifeLock: true };
    G.log(g, `${nameOfSrc(ctx)}: you're protected until your next turn.`);
  }],
  [/^untap all attacking creatures$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(x => x && x.zones).forEach(t => creatures(t, c => c.attacking).forEach(c => { c.tapped = false; })); }],
  [/^create a 1\/1 blue fish creature token if the top card of your library is a land$/i, (g, m, ctx) => {
    const top = g.cards[g.zones.library[0]];
    if (top && G.isLand(top)) runEffect(g, 'create a 1/1 blue Fish creature token', ctx);
  }],
  [/^you win the game$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || g; addLife(game, isOpps(game, g) ? 'you' : 'opp', -9999); G.log(g, `${nameOfSrc(ctx)}: ${isOpps(game, g) ? 'Opp wins' : 'you win'} the game.`); }],
  [/^untap all nonland permanents$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(x => x && x.zones).forEach(t => permanents(t).filter(c => !G.isLand(c)).forEach(c => { c.tapped = false; })); }],
  // Spore Frog, Illusionist's Gambit: "Prevent all combat damage that would be dealt this turn." (preventCombatExcept with a type nothing has)
  [/^prevent all combat damage that would be dealt this turn$/i, (g, m, ctx) => {
    [g, otherOf(g, ctx)].filter(Boolean).forEach(t => { t.preventCombatExcept = { type: '(none)', turn: (gameOf(g, ctx) || g).turn }; });
    G.log(g, `${nameOfSrc(ctx)}: all combat damage this turn is prevented.`);
  }],
  // Pyreswipe Hawk: "gain control of up to one target artifact for as long as you control this creature" (the opponent's best)
  [/^gain control of up to one target artifact for as long as you control this creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const a = o && permanents(o).filter(c => isA(c, 'artifact')).sort((x, y) => worthOf(y, defOf) - worthOf(x, defOf))[0];
    if (!a) return;
    gainControl(o, a.iid, g, defOf);
    G.log(g, `${nameOfSrc(ctx)}: gained control of ${a.name}.`);
  }],
  // Alchemist's Talent: "this Class deals damage equal to that spell's mana value to each opponent" (ctx.castSpell)
  [/^(?:this \w+|.+?) deals damage equal to that spell's mana value to each opponent$/i, (g, m, ctx) => {
    const n = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOfCtx(ctx)) : 0;
    if (n && ctx.hitOpps) ctx.hitOpps(n);
  }, (m, ctx) => !!ctx.hitOpps],
  // Hazel of the Rootbloom: "Add X mana in any combination of colors." (X filled in: app.js; the colors your hand wants: the first of your commander's)
  [/^add (\d+) mana in any combination of colors$/i, (g, m, ctx) => {
    const k = (colorsOf(factsOf(ctx.self || {}, defOfCtx(ctx))) || [])[0] || 'G';
    g.mana[k] = (g.mana[k] || 0) + Number(m[1]);
    G.log(g, `${nameOfSrc(ctx)}: added ${m[1]} mana.`);
  }],
  // Simic Ascendancy: "put that many growth counters on this enchantment" (filled in)
  [/^put (\d+) ([\w+/-]+) counters on this (\w+)$/i, (g, m, ctx) => { if (ctx.self) G.counter(g, ctx.self.iid, m[2].toLowerCase(), Number(m[1]), { effect: true }); }, (m, ctx) => !!ctx.self],
  [/^foxglove: draw up to their hand size, else put a creature card from your hand onto the battlefield$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const n = Math.max(0, ((o && o.zones.hand.length) || 0) - g.zones.hand.length);
    if (n) { G.drawCards(g, n); return G.log(g, `${nameOfSrc(ctx)}: drew ${n}.`); }
    const defOf = defOfCtx(ctx);
    const pick = g.zones.hand.filter(iid => G.isCreature(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    if (pick) { G.move(g, pick, 'battlefield', { put: true }); G.log(g, `${nameOfSrc(ctx)}: put ${g.cards[pick].name} onto the battlefield.`); }
  }],
  [/^double the \+1\/\+1 counters on each creature you control$/i, (g, m, ctx) => {
    creatures(g, c => ((c.counters || {})['+1/+1'] || 0) > 0).forEach(c => G.counter(g, c.iid, '+1/+1', c.counters['+1/+1'], { effect: true }));
  }],
  // Communal Brewing: "that creature enters with X additional +1/+1 counters on it" (the spell: ctx.castSpell; enterTrigger adds them)
  [/^that creature enters with (\d+) additional ([\w+/-]+) counters? on it$/i, (g, m, ctx) => {
    const sp = ctx.castSpell;
    if (sp && G.isCreature(sp)) sp.extraEnter = [...(sp.extraEnter || []), { kind: m[2].toLowerCase(), n: Number(m[1]) }];
  }],
  [/^your two best creatures draw you a card when they deal combat damage this turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 2).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, lines: [...((c.pump && c.pump.lines) || []), 'Whenever this creature deals combat damage to a player, draw a card.'] }; });
  }],
  [/^each player draws a card and gains (\w+) life$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) { G.drawCards(t, 1, isOpps(game, t)); addLife(game, t === game ? 'you' : 'opp', toNumber(m[1]) || 0); }
  }],
  [/^creatures you control are x\/x until end of turn by your hand$/i, (g, m, ctx) => {
    const n = g.zones.hand.length;
    creatures(g).forEach(c => { c.basePTUntil = `${n}/${n}`; });
    G.log(g, `${nameOfSrc(ctx)}: your creatures are ${n}/${n} until end of turn.`);
  }],
  // Rites of Flourishing, Ghirapur Orrery: the player whose step it is (phaseActive: phaseTriggers)
  [/^that player draws an additional card$/i, (g, m, ctx) => { const t = phaseActive || g; G.drawCards(t, 1, isOpps(gameOf(g, ctx) || g, t)); }],
  [/^if that player has no cards in hand, that player draws (\w+) cards$/i, (g, m, ctx) => { const t = phaseActive || g; if (!t.zones.hand.length) G.drawCards(t, toNumber(m[1]) || 0, isOpps(gameOf(g, ctx) || g, t)); }],
  // Planetary Annihilation (settleSpace): each player keeps its most useful lands (untapped ones that make the most colors).
  [/^each player keeps (\w+) lands and sacrifices the rest$/i, (g, m, ctx) => {
    const keep = toNumber(m[1]) || 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const lands = permanents(t).filter(G.isLand).sort((a, b) => (G.producesOf(b).length - G.producesOf(a).length) || (a.tapped - b.tapped));
      const gone = lands.slice(keep);
      gone.forEach(c => { G.move(t, c.iid, 'graveyard'); sacrificed(gameOf(g, ctx) || g, t, c, defOfCtx(ctx), t === g ? ctx : null); });
      G.log(t, `${nameOfSrc(ctx)}: kept ${Math.min(keep, lands.length)} lands, sacrificed ${gone.length}.`);
    }
  }],
  // Loamcrafter Faun (settleSpace): all but one of the lands in your hand (one if that's all), for the best nonland permanent cards.
  [/^discard lands to return as many nonland permanent cards from your graveyard to your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const back = g.zones.graveyard.filter(iid => !G.isLand(g.cards[iid]) && !/\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || ''))).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf));
    const lands = g.zones.hand.filter(iid => G.isLand(g.cards[iid]));
    const n = Math.min(back.length, lands.length > 1 ? lands.length - 1 : lands.length);
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no lands discarded.`);
    lands.slice(0, n).forEach(iid => { discardWatch(g, g.cards[iid], defOf, gameOf(g, ctx)); G.move(g, iid, 'graveyard'); });
    back.slice(0, n).forEach(iid => G.move(g, iid, 'hand'));
    G.log(g, `${nameOfSrc(ctx)}: discarded ${n} land${n === 1 ? '' : 's'} and returned ${andList(back.slice(0, n).map(iid => g.cards[iid].name))}.`);
  }],
  // Worldsoul's Rage: "Put up to X land cards from your hand and/or graveyard onto the battlefield tapped." (the graveyard's first)
  [/^put up to (\d+) land cards from your hand and\/or graveyard onto the battlefield tapped$/i, (g, m, ctx) => {
    const pick = [...g.zones.graveyard, ...g.zones.hand].filter(iid => G.isLand(g.cards[iid])).slice(0, Number(m[1]));
    pick.forEach(iid => { G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; });
    G.log(g, `${nameOfSrc(ctx)}: put ${pick.length} land${pick.length === 1 ? '' : 's'} onto the battlefield tapped.`);
  }],
  // Eumidian Hatchery: "for each hatchling counter on it, create a 1/1 black Insect creature token with flying" (the counters it had as it left)
  [/^for each ([\w+/-]+) counter on it, create an? (.+? creature) token(.*)$/i, (g, m, ctx) => {
    const me = ctx.self;
    const had = (me && ((me.lastInfo && me.lastInfo.counters) || me.counters)) || {};
    const n = had[m[1].toLowerCase()] || 0;
    if (n) runEffect(g, `create ${n} ${m[2]} tokens${m[3]}`, ctx);
  }],
  // Rakdos Charm: "Each creature deals 1 damage to its controller."
  [/^each creature deals (\d+) damage to its controller$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const n = creatures(t).length * Number(m[1]);
      if (n) addLife(game, t === game ? 'you' : 'opp', -n);
    }
  }],
  // Eumidian Wastewaker: "you and defending player each discard a card or sacrifice a permanent. You draw a card for each land card put into a graveyard
  // this way." (a land card from the hand when there is one, else the worst card, else the worst permanent)
  [/^each player discards a card or sacrifices a permanent, drawing you a card for each land$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let lands = 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const land = t.zones.hand.find(iid => G.isLand(t.cards[iid]));
      if (land || t.zones.hand.length) { const iid = land || worstInHand(t); if (G.isLand(t.cards[iid])) lands++; G.move(t, iid, 'graveyard'); continue; }
      const worst = permanents(t).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
      if (worst) { if (G.isLand(worst)) lands++; G.move(t, worst.iid, worst.commander ? 'command' : 'graveyard'); sacrificed(gameOf(g, ctx) || g, t, worst, defOf, t === g ? ctx : null); }
    }
    if (lands) G.drawCards(g, lands);
    G.log(g, `${nameOfSrc(ctx)}: ${lands} land card${lands === 1 ? '' : 's'} went to a graveyard; drew ${lands}.`);
  }],
  // Korvold: "sacrifice another permanent" (you pick; Opp its least useful)
  [/^sacrifice another permanent$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const spec = { from: 'battlefield', mine: true, what: 'permanent', min: 1, max: 1, action: 'sacrifice', title: 'Sacrifice another permanent' };
    const ids = choiceIds(g, spec, ctx).filter(iid => !(ctx.self && iid === ctx.self.iid));
    if (!ids.length) return G.log(g, `${nameOfSrc(ctx)}: nothing else to sacrifice.`);
    if (ctx.choose) { ctx.choose({ ...spec, ids }, ctx.self); return 'pause'; }
    applyChoice(g, spec, [ids.sort((a, b) => worthOf(g.cards[a], defOf) - worthOf(g.cards[b], defOf))[0]], ctx);
  }],
  // The Gitrog Monster: "sacrifice The Gitrog Monster unless you sacrifice a land" (your least useful land)
  [/^sacrifice (.+?) unless you sacrifice an? (\w+)$/i, (g, m, ctx) => {
    const land = permanents(g).filter(c => isA(c, m[2])).sort((a, b) => (G.producesOf(a).length - G.producesOf(b).length) || (b.tapped - a.tapped))[0];
    const go = land || ctx.self;
    if (!go) return;
    G.move(g, go.iid, go.commander ? 'command' : 'graveyard');
    sacrificed(gameOf(g, ctx) || g, g, go, defOfCtx(ctx), ctx);
    G.log(g, `${nameOfSrc(ctx)}: sacrificed ${go.name}.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Scouring Swarm (settleSpace)
  [/^a tapped copy of this creature with (\w+) land cards in your graveyard, else a tapped (.+)$/i, (g, m, ctx) => {
    const lands = g.zones.graveyard.filter(iid => G.isLand(g.cards[iid])).length;
    if (lands >= (toNumber(m[1]) || 0) && ctx.self && g.cards[ctx.self.iid]) { const tok = G.copyAsToken(g, ctx.self.iid); if (tok) tok.tapped = true; return; }
    return runEffect(g, `create a tapped ${m[2]}`, ctx).length ? undefined : undefined;
  }, (m, ctx) => !!ctx.self],
  // Braids, Arisen Nightmare (settleSpace): you give up a token, or a land when you have six or more; the opponent answers with a token of that type
  // when it has one, else loses the life and you draw.
  [/^sacrifice a permanent for each opponent to match by type, or lose (\w+) life while you draw$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const types = c => CARD_TYPE_NAMES.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(front(c.typeLine || '')));
    const mine = permanents(g).filter(c => c !== ctx.self && !c.commander);
    const pick = mine.filter(c => c.token).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0] || (mine.filter(G.isLand).length >= 6 ? mine.filter(G.isLand)[0] : null);
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: sacrificed nothing.`);
    const kinds = types(pick);
    G.move(g, pick.iid, 'graveyard');
    sacrificed(gameOf(g, ctx) || g, g, pick, defOf, ctx);
    const o = otherOf(g, ctx);
    const theirs = o && permanents(o).filter(c => c.token && types(c).some(k => kinds.includes(k))).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (theirs) { G.move(o, theirs.iid, 'graveyard'); sacrificed(gameOf(g, ctx) || g, o, theirs, defOf, null); return G.log(g, `${nameOfSrc(ctx)}: sacrificed ${pick.name}; the opponent sacrificed ${theirs.name}.`); }
    const game = gameOf(g, ctx) || g;
    addLife(game, isOpps(game, g) ? 'you' : 'opp', -(toNumber(m[1]) || 0));
    G.drawCards(g, 1);
    G.log(g, `${nameOfSrc(ctx)}: sacrificed ${pick.name}; the opponent lost ${m[1]} life and you drew a card.`);
  }],
  // Moxite Refinery (activatedAbilities): charge counters on a Spacecraft that still needs them, else +1/+1 counters on your best creature.
  [/^put (\d+) charge counters on target artifact or \1 \+1\/\+1 counters on target creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = Number(m[1]);
    const ship = permanents(g).filter(c => stationAt(c, defOf) > ((c.counters || {}).charge || 0)).sort((a, b) => ((b.counters || {}).charge || 0) - ((a.counters || {}).charge || 0))[0];
    const best = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    const to = ship || best;
    if (!to) return G.log(g, `${nameOfSrc(ctx)}: nothing to put counters on.`);
    G.counter(g, to.iid, ship ? 'charge' : '+1/+1', n, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: ${n} ${ship ? 'charge' : '+1/+1'} counter${n === 1 ? '' : 's'} on ${to.name}.`);
  }],
  // Station (activatedAbilities): the creature tapped for it (app.js, oppStation: g.lastTappedPower).
  [/^put charge counters equal to the tapped creature's power on this spacecraft$/i, (g, m, ctx) => {
    const n = Math.max(0, g.lastTappedPower || 0);
    if (!ctx.self || !n) return G.log(g, `${nameOfSrc(ctx)}: no charge counters (power 0).`);
    G.counter(g, ctx.self.iid, 'charge', n, { effect: true });
    G.log(g, `${ctx.self.name}: ${n} charge counter${n === 1 ? '' : 's'} (now ${ctx.self.counters.charge}).`);
  }, (m, ctx) => !!ctx.self],
  // The Mycosynth Gardens: "This land becomes a copy of target nontoken artifact you control with mana value X." (for good; the best one)
  [/^this land becomes a copy of target nontoken artifact you control with mana value (\d+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    const pick = me && permanents(g).filter(c => c !== me && !c.token && isA(c, 'artifact') && cmcOfInst(c, defOf) === Number(m[1])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no nontoken artifact with mana value ${m[1]}.`);
    me.id = pick.id;
    me.name = pick.name;
    me.typeLine = pick.typeLine;
    if (pick.bot) me.bot = pick.bot;
    if (pick.custom) me.custom = { ...pick.custom };
    G.log(g, `The Mycosynth Gardens became a copy of ${pick.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Cyberdrive Awakener: "each noncreature artifact you control becomes a 4/4 artifact creature until end of turn"; Depthshaker Titan (settleSpace):
  // your noncreature artifact tokens, sacrificed at the next end step.
  [/^each noncreature artifact (token )?you control becomes an? (\d+)\/(\d+) artifact creature until end of turn( and is sacrificed at the next end step)?$/i, (g, m, ctx) => {
    const list = permanents(g).filter(c => isA(c, 'artifact') && !G.isCreature(c) && (!m[1] || c.token));
    list.forEach(c => {
      c.becomes = { pt: `${m[2]}/${m[3]}`, types: ['artifact'], kw: [], turn: g.turn };
      if (m[4]) atNextEnd(gameOf(g, ctx) || g, g, { sacrifice: c.iid, name: c.name });
    });
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} artifact${list.length === 1 ? ' is' : 's are'} ${m[2]}/${m[3]} creatures until end of turn.`);
  }],
  // Wake the Past (settleSpace): "Return all artifact cards from your graveyard to the battlefield. They gain haste until end of turn."
  [/^return all (\w+) cards from your graveyard to the battlefield with haste$/i, (g, m, ctx) => {
    const list = g.zones.graveyard.filter(iid => isA(g.cards[iid], m[1]));
    list.forEach(iid => { G.move(g, iid, 'battlefield', { put: true }); const c = g.cards[iid]; c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; });
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length} ${m[1]} card${list.length === 1 ? '' : 's'} with haste.`);
  }],
  // Inspirit, Flagship Vessel (settleSpace): a +1/+1 counter on your best other artifact creature, else two charge counters on another artifact.
  [/^put a \+1\/\+1 counter on another artifact creature you control or two charge counters on another artifact you control$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const others = permanents(g).filter(c => c !== ctx.self && isA(c, 'artifact'));
    const cr = others.filter(c => G.isCreature(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (cr) { G.counter(g, cr.iid, '+1/+1', 1, { effect: true }); return G.log(g, `${nameOfSrc(ctx)}: a +1/+1 counter on ${cr.name}.`); }
    const a = others.sort((x, y) => (stationAt(y, defOf) - stationAt(x, defOf)) || (worthOf(y, defOf) - worthOf(x, defOf)))[0];
    if (!a) return G.log(g, `${nameOfSrc(ctx)}: no other artifact.`);
    G.counter(g, a.iid, 'charge', 2, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: two charge counters on ${a.name}.`);
  }],
  // Lux Artillery: "Whenever you cast an artifact creature spell, it gains sunburst." (the spell: ctx.castSpell; enterTrigger counts the colors)
  [/^it gains sunburst$/i, (g, m, ctx) => { if (ctx.castSpell) ctx.castSpell.sunburst = true; }],
  // Emry, Lurker of the Loch: "Choose target artifact card in your graveyard. You may cast that card this turn." (the costliest; graveCast)
  // Zul Ashur, Lich Lord: "You may cast target Zombie creature card from your graveyard this turn." (the same, for a Zombie creature)
  [/^you may cast your best (.+?) card from your graveyard this turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pick = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => cardFits(c, m[1])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} card in your graveyard.`);
    pick.graveOkTurn = g.turn;
    G.log(g, `${nameOfSrc(ctx)}: you may cast ${pick.name} from your graveyard this turn.`);
  }],
  // Resourceful Defense: "Move any number of counters from target permanent you control onto a second target permanent you control." (your
  // +1/+1 counters from your weakest creature that has some onto your best other creature)
  [/^move any number of counters from target permanent you control onto a second target permanent you control$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const has = creatures(g, c => ((c.counters || {})['+1/+1'] || 0) > 0).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf));
    const from = has[0];
    const to = from && creatures(g, c => c !== from).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!from || !to) return G.log(g, `${nameOfSrc(ctx)}: no counters to move.`);
    const n = from.counters['+1/+1'];
    G.counter(g, from.iid, '+1/+1', -n);
    G.counter(g, to.iid, '+1/+1', n, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: moved ${n} +1/+1 counter${n === 1 ? '' : 's'} from ${from.name} to ${to.name}.`);
  }],
  // Darksteel Reactor: "When this artifact has twenty or more charge counters on it, you win the game." (checked as its counters change: winCheck)
  // One with the Machine: "Draw cards equal to the greatest mana value among artifacts you control."
  [/^draw cards equal to the greatest mana value among (\w+?)s you control$/i, (g, m, ctx) => {
    const n = Math.max(0, ...permanents(g).filter(c => isA(c, m[1])).map(c => cmcOfInst(c, defOfCtx(ctx))));
    G.drawCards(g, n);
    G.log(g, `${nameOfSrc(ctx)}: drew ${n}.`);
  }],
  // Midnight Clock (settleEnergy)
  [/^shuffle your hand and graveyard into your library$/i, (g, m, ctx) => {
    [...g.zones.hand, ...g.zones.graveyard].forEach(iid => G.move(g, iid, 'library'));
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: shuffled your hand and graveyard into your library.`);
  }],
  // Pia Nalaar, Territorial Aetherkite, Rampaging Aetherhood (settleEnergy): all you have (the Aetherkite: only enough for the biggest creature
  // an opponent controls, its own damage hurts yours too).
  [/^pay any energy to do "(.+)"$/i, (g, m, ctx) => {
    let n = g.energy || 0;
    if (/\bdeals that much damage to each other creature\b/i.test(m[1])) { const o = otherOf(g, ctx); n = Math.min(n, o ? Math.max(0, ...creatures(o).map(c => stats(c, factsOf(c, defOfCtx(ctx))).tou)) : 0); }
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no energy paid.`);
    payEnergy(g, n);
    G.log(g, `${nameOfSrc(ctx)}: paid ${n} energy (${g.energy} left).`);
    const left = runEffect(g, m[1].replace(/\bthat (?:many|much)\b/gi, String(n)).replace(/\bx\/x\b/gi, `${n}/${n}`).replace(/\bx\b/g, String(n)), ctx);
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }, (m, ctx) => canRunAll(m[1].replace(/\bthat (?:many|much)\b/gi, '1').replace(/\bx\/x\b/gi, '1/1').replace(/\bx\b/g, '1'), ctx)],
  // Confiscation Coup (settleEnergy): the best one it can pay for.
  [/^gain control of target (.+?) by paying energy equal to its mana value$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const have = g.energy || 0;
    const pick = o && permanents(o).filter(c => cardFits(c, m[1]) && cmcOfInst(c, defOf) <= have && !stats(c, factsOf(c, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: nothing it can pay for (${have} energy).`);
    payEnergy(g, cmcOfInst(pick, defOf));
    gainControl(o, pick.iid, g, defOf);
    G.log(g, `${nameOfSrc(ctx)}: paid ${cmcOfInst(pick, defOf)} energy and gained control of ${pick.name}.`);
  }],
  // Combustible Gearhulk (settleEnergy): the opponent lets you draw when it's low on life, else takes the damage.
  [/^target opponent chooses: you draw three cards, or you mill three cards and deal their total mana value to them$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    const theirLife = isOpps(game, g) ? game.life : game.oppLife;
    if (theirLife != null && theirLife <= 12) { G.drawCards(g, 3); return G.log(g, `${nameOfSrc(ctx)}: the opponent let you draw three cards.`); }
    const top = g.zones.library.slice(0, 3);
    G.mill(g, 3);
    const n = top.reduce((k, iid) => k + cmcOfInst(g.cards[iid], defOfCtx(ctx)), 0);
    if (isOpps(game, g)) addLife(game, 'you', -n); else if (ctx.hitOpps) ctx.hitOpps(n);
    G.log(g, `${nameOfSrc(ctx)}: milled three and dealt ${n} damage.`);
  }],
  // Aetherworks Marvel (settleEnergy): the costliest spell among them, cast for free; the rest go to the bottom.
  [/^cast the best spell among the top (\w+) cards of your library for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.splice(0, toNumber(m[1]) || 0);
    const pick = top.filter(iid => !G.isLand(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    const rest = top.filter(iid => iid !== pick);
    G.shuffleArray(rest);
    if (pick) g.zones.library.unshift(pick);
    g.zones.library.push(...rest);
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no spell among them.`);
    castFree(g, g.cards[pick], ctx, defOf);
  }],
  // Aetherflux Conduit: "You may cast any number of spells from your hand without paying their mana costs." (all of them, costliest first)
  [/^you may cast any number of spells from your hand without paying their mana costs$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = g.zones.hand.filter(iid => !G.isLand(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf));
    list.forEach(iid => { if (g.cards[iid].zone === 'hand') castFree(g, g.cards[iid], ctx, defOf); });
  }],
  // Aetheric Amplifier: "Double the number of each kind of counter you have." (energy, experience, poison)
  [/^double the number of each kind of counter you have$/i, (g, m, ctx) => {
    ['energy', 'experience', 'poison'].forEach(k => { if (g[k]) g[k] *= 2; });
    G.log(g, `${nameOfSrc(ctx)}: doubled your counters (${g.energy || 0} energy).`);
  }],
  // Aethersquall Ancient: "Return all other creatures to their owners' hands."
  [/^return all other creatures to their owners' hands$/i, (g, m, ctx) => {
    let n = 0;
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      for (const c of creatures(t, c => c !== ctx.self)) { G.move(t, c.iid, c.commander ? 'command' : 'hand'); n++; }
    }
    G.log(g, `${nameOfSrc(ctx)}: returned ${n} other creature${n === 1 ? '' : 's'} to their owners' hands.`);
  }],
  // Peema Aether-Seer: "Target creature blocks this turn if able." (the opponent's biggest untapped one; Opp's blocks: mustBlock)
  [/^target creature blocks this turn if able$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o, x => !x.tapped).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature to make block.`);
    c.mustBlock = (gameOf(g, ctx) || g).turn;
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} blocks this turn if able.`);
  }],
  // Bespoke Battlewagon: "This Vehicle becomes an artifact creature until end of turn." (crewed)
  [/^(?:this vehicle|.+?) becomes an artifact creature until end of turn$/i, (g, m, ctx) => { ctx.self.crewed = true; G.log(g, `${ctx.self.name} is an artifact creature until end of turn.`); }, (m, ctx) => !!ctx.self],
  [/^pay energy (\d+) to do "(.+)"$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    if ((g.energy || 0) < n) return G.log(g, `${nameOfSrc(ctx)}: not enough energy.`);
    payEnergy(g, n);
    G.log(g, `${nameOfSrc(ctx)}: paid ${n} energy (${g.energy} left).`);
    const left = runEffect(g, m[2], ctx);
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }, (m, ctx) => canRunAll(m[2], ctx)],
  // Alrund (see settleIfYouDo): the type chosen is the one most of the library's cards are (lands count too).
  [/^reveal the top (\w+) cards for the most common card type, those into your hand and the rest on the bottom$/i, (g, m, ctx) => {
    const types = g.zones.library.flatMap(iid => CARD_TYPE_NAMES.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(front(g.cards[iid].typeLine || ''))));
    const n = {};
    types.forEach(k => { n[k] = (n[k] || 0) + 1; });
    const type = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'creature';
    const top = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const hits = top.filter(iid => new RegExp(`\\b${type}\\b`, 'i').test(front(g.cards[iid].typeLine || '')));
    hits.forEach(iid => G.move(g, iid, 'hand'));
    top.filter(iid => !hits.includes(iid)).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    G.log(g, `${nameOfSrc(ctx)}: chose ${type}; revealed ${andList(top.map(iid => g.cards[iid].name)) || 'nothing'}${hits.length ? `, ${andList(hits.map(iid => g.cards[iid].name))} into the hand` : ''}.`);
  }],
  // Aegis Sculptor (see settleIfYouDo): the cheapest cards go, lands first.
  [/^exile (\w+) cards from your graveyard to (.+)$/i, (g, m, ctx) => {
    const n = toNumber(m[1]);
    if (g.zones.graveyard.length < n) return G.log(g, `${nameOfSrc(ctx)}: not enough cards in the graveyard.`);
    const defOf = defOfCtx(ctx);
    const gone = [...g.zones.graveyard].sort((a, b) => (G.isLand(g.cards[b]) - G.isLand(g.cards[a])) || cmcOfInst(g.cards[a], defOf) - cmcOfInst(g.cards[b], defOf)).slice(0, n);
    gone.forEach(iid => G.move(g, iid, 'exile'));
    G.log(g, `${nameOfSrc(ctx)}: exiled ${andList(gone.map(iid => g.cards[iid].name))} from the graveyard.`);
    runEffect(g, m[2], ctx);
  }, (m, ctx) => !!toNumber(m[1]) && canRunAll(m[2], ctx)],
  // Emrakul, the Promised End: "you gain control of target opponent during that player's next turn. After that turn, that player takes an extra
  // turn." That turn is wasted for them (they untap and draw, and do nothing), then they take their turn as usual (t.lostTurn: beginTurn,
  // app.js's startNextTurn).
  [/^you gain control of target opponent during that player's next turn\. after that turn, that player takes an extra turn$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t) return false;
    t.lostTurn = (t.lostTurn || 0) + 1;
    G.log(g, `${nameOfSrc(ctx)}: the opponent's next turn is controlled (wasted), then they take an extra turn.`);
  }, (m, ctx) => !!ctx.other],
  // Hope of Ghirapur: "Until your next turn, target player who was dealt combat damage by Hope of Ghirapur this turn can't cast noncreature
  // spells." (sacrificed as the cost, after this; g.lockNoncreature until game.js's nextTurn: castOptions, app.js's tryPlay)
  [/^until your next turn, target player who was dealt combat damage by (.+?) this turn can't cast noncreature spells$/i, (g, m, ctx) => {
    if (ctx.self.hitTurn !== g.turn) return G.log(g, `${nameOfSrc(ctx)}: it hasn't dealt combat damage to a player this turn.`);
    g.lockNoncreature = nameOfSrc(ctx);
    G.log(g, `${nameOfSrc(ctx)}: the opponent can't cast noncreature spells until your next turn.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Silence: "Your opponents can't cast spells this turn." (castOptions; app.js's tryPlay for Opp's)
  [/^your opponents can't cast spells this turn$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (t) t.cantCast = nameOfSrc(ctx);
    G.log(g, `${nameOfSrc(ctx)}: your opponents can't cast spells this turn.`);
  }],
  // Perplexing Test: "Return all creature tokens to their owners' hands." / "Return all nontoken creatures to their owners' hands."
  [/^return all (creature tokens|nontoken creatures) to their owners' hands$/i, (g, m, ctx) => {
    const tok = /tokens/i.test(m[1]);
    let n = 0;
    [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => !!c.token === tok).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'hand'); n++; }));
    G.log(g, `${nameOfSrc(ctx)}: returned ${n} ${m[1]}.`);
  }],
  // Biomass Mutation: "Creatures you control have base power and toughness X/X until end of turn." Tanazir Quandrix (attacking): "… the base
  // power and toughness of other creatures you control become equal to Tanazir Quandrix's power and toughness until end of turn."
  [/^creatures you control have base power and toughness (\d+)\/(\d+) until end of turn$/i, (g, m) => {
    creatures(g).forEach(c => { c.becomes = { pt: `${m[1]}/${m[2]}`, types: [], kw: [] }; });
  }],
  [/^(?:you may )?have the base power and toughness of other creatures you control become equal to (.+?)'s power and toughness until end of turn$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me) return;
    const st = stats(me, factsOf(me, defOfCtx(ctx)));
    creatures(g, c => c !== me).forEach(c => { c.becomes = { pt: `${st.pow}/${st.tou}`, types: [], kw: [] }; });
    G.log(g, `${me.name}: other creatures are ${st.pow}/${st.tou} until end of turn.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Goldvein Hydra: "create a number of tapped Treasure tokens equal to its power" (the number filled in as it dies: died)
  [/^create a number of (tapped )?(\w+) tokens equal to (\d+)$/i, (g, m, ctx) => {
    if (!ARTIFACT_TOKENS[m[2].toLowerCase()]) return false;
    artifactTokens(g, ctx.self || { name: nameOfSrc(ctx) }, Number(m[3]), m[2].toLowerCase(), !!m[1]);
  }],
  // Hydroid Krasis (see settleIfYouDo): half X, rounded down (X: the spell's, ctx.self or ctx.castSpell).
  [/^life gained, cards drawn: half of (x|\d+), rounded down$/i, (g, m, ctx) => {
    const x = /^x$/i.test(m[1]) ? ((ctx.castSpell || ctx.self || {}).xValue || 0) : Number(m[1]);
    const n = Math.floor(x / 2);
    if (n) runEffect(g, `you gain ${n} life. draw ${n} cards`, ctx);
  }],
  // Commander's Insight (see settleIfYouDo): X cards and one more for each time you've cast your commander.
  [/^you draw (x|\d+) cards plus one for each time you've cast your commander$/i, (g, m, ctx) => {
    const x = /^x$/i.test(m[1]) ? ((ctx.self || {}).xValue || 0) : Number(m[1]);
    const n = x + Object.values(g.cards).filter(c => c.commander).reduce((k, c) => k + (c.castCount || 0), 0);
    if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
    G.log(g, `${nameOfSrc(ctx)}: drew ${n}.`);
  }],
  // Quandrix Command: "Target player shuffles up to three target cards from their graveyard into their library." (the opponent's priciest)
  // Loaming Shaman: "… any number of target cards …" (all of the opponent's graveyard, or your own when theirs is empty)
  [/^target player shuffles (?:up to (\w+)|any number of) target cards from their graveyard into their library$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const t = o && o.zones && o.zones.graveyard.length ? o : g;
    const defOf = defOfCtx(ctx);
    const ids = [...t.zones.graveyard].sort((a, b) => cmcOfInst(t.cards[b], defOf) - cmcOfInst(t.cards[a], defOf)).slice(0, m[1] ? toNumber(m[1]) || 3 : Infinity);
    ids.forEach(iid => G.move(t, iid, 'library'));
    if (ids.length) G.shuffle(t);
    G.log(g, `${nameOfSrc(ctx)}: ${ids.length} card${ids.length === 1 ? '' : 's'} shuffled into ${t === g ? 'your' : "the opponent's"} library.`);
  }],
  // Nexus Mentality: "Move all counters from target nonland permanent you control onto another target nonland permanent you control." (picked for
  // you: from the one with the most onto your best creature)
  [/^move all counters from target nonland permanent you control onto another target nonland permanent you control$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const total = c => Object.values(c.counters || {}).reduce((k, v) => k + (v > 0 ? v : 0), 0);
    const from = permanents(g).filter(c => !G.isLand(c) && total(c) > 0).sort((a, b) => total(b) - total(a))[0];
    const to = from && creatures(g, c => c !== from).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!from || !to) return G.log(g, `${nameOfSrc(ctx)}: no counters to move.`);
    Object.keys(from.counters).filter(k => from.counters[k] > 0).forEach(k => { const n = from.counters[k]; G.counter(g, from.iid, k, -n); G.counter(g, to.iid, k, n); });
    G.log(g, `${nameOfSrc(ctx)}: moved ${from.name}'s counters onto ${to.name}.`);
  }],
  [/^remove all counters from your permanent with the most to draw that many$/i, (g, m, ctx) => {
    const total = c => Object.values(c.counters || {}).reduce((k, v) => k + (v > 0 ? v : 0), 0);
    const c = permanents(g).filter(p => !G.isLand(p) && total(p) > 0).sort((a, b) => total(b) - total(a))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no counters to remove.`);
    const n = total(c);
    Object.keys(c.counters).forEach(k => G.counter(g, c.iid, k, -(c.counters[k] || 0)));
    G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
    G.log(g, `${nameOfSrc(ctx)}: removed ${n} counters from ${c.name} and drew ${n}.`);
  }],
  // Zimone's Hypothesis (see settleIfYouDo): the counter on your best creature, then the parity that sends back more of theirs than yours.
  [/^bounce each creature with odd or even power, the better for you$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    const best = creatures(g).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (best) G.counter(g, best.iid, '+1/+1', 1, { effect: true });
    const worth = (t, odd) => (t && t.zones ? creatures(t, c => Math.abs(stats(c, factsOf(c, defOf)).pow) % 2 === (odd ? 1 : 0)).reduce((k, c) => k + value(stats(c, factsOf(c, defOf))), 0) : 0);
    const odd = worth(o, true) - worth(g, true) >= worth(o, false) - worth(g, false);
    let n = 0;
    [g, o].filter(t => t && t.zones).forEach(t => creatures(t, c => Math.abs(stats(c, factsOf(c, defOf)).pow) % 2 === (odd ? 1 : 0)).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'hand'); n++; }));
    G.log(g, `${nameOfSrc(ctx)}: chose ${odd ? 'odd' : 'even'}; ${n} creature${n === 1 ? '' : 's'} returned.`);
  }],
  // Forgotten Ancient: "you may move any number of +1/+1 counters from this creature onto other creatures" (all onto your best other creature)
  [/^move any number of ([\w+/-]+) counters from this creature onto other creatures$/i, (g, m, ctx) => {
    const me = ctx.self;
    const kind = m[1].toLowerCase();
    const n = me ? (me.counters || {})[kind] || 0 : 0;
    const defOf = defOfCtx(ctx);
    const to = me && creatures(g, c => c !== me).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!n || !to) return;
    G.counter(g, me.iid, kind, -n);
    G.counter(g, to.iid, kind, n);
    G.log(g, `${me.name}: moved ${n} ${kind} counters onto ${to.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Ingenious Prodigy (see settleIfYouDo)
  [/^remove an? ([\w+/-]+) counter from this creature to draw a card$/i, (g, m, ctx) => {
    const me = ctx.self;
    const kind = m[1].toLowerCase();
    if (!me || !((me.counters || {})[kind] > 0)) return;
    G.counter(g, me.iid, kind, -1);
    G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
  }, (m, ctx) => !!ctx.self],
  // Animist's Awakening, Open the Way (see settleIfYouDo)
  [/^the lands among the top (\w+) cards onto the battlefield tapped, the rest on the bottom$/i, (g, m, ctx) => {
    const top = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const lands = top.filter(iid => G.isLand(g.cards[iid]));
    lands.forEach(iid => { G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; });
    G.shuffleArray(top.filter(iid => !lands.includes(iid))).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    g.lastLands = lands; // spell mastery: "untap those lands"
    G.log(g, `${nameOfSrc(ctx)}: ${lands.length} land${lands.length === 1 ? '' : 's'} onto the battlefield tapped.`);
  }],
  [/^the first (\w+) lands from the top onto the battlefield tapped, the rest on the bottom$/i, (g, m, ctx) => {
    const want = toNumber(m[1]) || 0;
    const seen = [];
    const lands = [];
    for (const iid of [...g.zones.library]) {
      if (lands.length >= want) break;
      (G.isLand(g.cards[iid]) ? lands : seen).push(iid);
    }
    lands.forEach(iid => { G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; });
    G.shuffleArray(seen).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    G.log(g, `${nameOfSrc(ctx)}: ${lands.length} land${lands.length === 1 ? '' : 's'} onto the battlefield tapped.`);
  }],
  // Animist's Awakening (spell mastery): "untap those lands"
  // Songbirds' Blessing, Armored Skyhunter, Herald of Amity (see settleIfYouDo): the priciest Aura (or Equipment) found goes onto the
  // battlefield (cast, for Herald) on the best creature for it (placeAura; Equipment on your best creature); the rest go on the bottom.
  [/^dig (?:the top (\w+) )?for an (aura|aura or equipment) to (put|cast), the rest on the bottom$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const fits = c => (/equipment/i.test(m[2]) && /\bequipment\b/i.test(front(c.typeLine))) || G.isAura(c);
    let seen;
    let pick;
    if (m[1]) {
      seen = g.zones.library.slice(0, toNumber(m[1]) || 0);
      pick = seen.map(iid => g.cards[iid]).filter(fits).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    } else {
      const at = g.zones.library.findIndex(iid => fits(g.cards[iid]));
      seen = g.zones.library.slice(0, at < 0 ? g.zones.library.length : at + 1);
      pick = at < 0 ? null : g.cards[g.zones.library[at]];
    }
    if (pick) {
      if (m[3].toLowerCase() === 'cast') pick.freeCast = true;
      G.move(g, pick.iid, 'battlefield', m[3].toLowerCase() === 'cast' ? { cast: true } : { put: true });
      if (pick.zone === 'battlefield' && !pick.attachedTo && !pick.enchanting) {
        if (G.isAura(pick)) placeAura(gameOf(g, ctx) || g, g, pick, defOf);
        else { const best = creatures(g).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0]; if (best) G.attach(g, pick.iid, best.iid, attachBonus(oracleText(pick, defOf))); }
      }
    }
    G.shuffleArray(seen.filter(iid => g.cards[iid] !== pick && g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    G.log(g, `${nameOfSrc(ctx)}: ${pick ? `${pick.name} onto the battlefield` : 'nothing found'}; the rest on the bottom.`);
  }],
  // Shadrix Silverquill (see settleIfYouDo): picked for you. You take the counters (with two or more creatures) or the Inkling; the opponent
  // draws a card and loses 1 life.
  [/^choose two modes, each for a different player$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const o = otherOf(g, ctx);
    const modes = oracleLines(ctx.self, defOfCtx(ctx)).filter(l => /^•/.test(l)).map(l => settleIfYouDo(l.replace(/^•\s*/, ''), g).replace(/\.$/, ''));
    const counters = modes.find(l => /^put an? .+ counter on each creature you control$/i.test(l));
    const token = modes.find(l => /^create /i.test(l));
    const mine = creatures(g).length >= 2 && counters ? counters : token || counters;
    if (mine) runEffect(g, mine, ctx);
    if (o && modes.some(l => /^target player draws a card and loses 1 life$/i.test(l))) {
      G.drawCards(o, 1, !!game && isOpps(game, o));
      if (game) addLife(game, isOpps(game, o) ? 'opp' : 'you', -1);
    }
    G.log(g, `${nameOfSrc(ctx)}: ${mine ? `"${mine}" for you; ` : ''}the opponent draws a card and loses 1 life.`);
  }, (m, ctx) => !!ctx.self],
  // Channel (see settleIfYouDo; game.js's autoPay pays the life)
  [/^pay life for \{c\} as needed this turn$/i, (g, m, ctx) => { g.lifeManaTurn = g.turn; G.log(g, `${nameOfSrc(ctx)}: this turn, 1 life pays for {1} when your mana runs short.`); }],
  [/^untap those lands with spell mastery$/i, g => {
    if (g.zones.graveyard.filter(iid => /\b(?:instant|sorcery)\b/i.test(g.cards[iid].typeLine || '')).length < 2) return;
    (g.lastLands || []).forEach(iid => { if (g.cards[iid]) g.cards[iid].tapped = false; });
  }],
  [/^(?:x|\d+) can't be greater than the number of players in the game$/i, () => {}],
  // Oran-Rief, the Vastwood: "Put a +1/+1 counter on each green creature that entered this turn."
  [/^put an? ([\w+/-]+) counter on each (\w+) creature that entered this turn$/i, (g, m, ctx) => {
    const list = creatures(g, c => c.enteredTurn === g.turn && cardFits(c, `${m[2]} creature`));
    list.forEach(c => G.counter(g, c.iid, m[1].toLowerCase(), 1, { effect: true }));
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} creature${list.length === 1 ? '' : 's'} got a ${m[1]} counter.`);
  }],
  // Oversimplify (see settleIfYouDo)
  [/^oversimplify$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const list = creatures(t);
      const power = list.reduce((k, c) => k + Math.max(0, stats(c, factsOf(c, defOf)).pow), 0);
      list.forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'exile'));
      const tok = G.createToken(t, { custom: true, name: 'Fractal', typeLine: 'Token Creature — Fractal', pt: '0/0', text: '' }, { quiet: true });
      tok.tokenColors = ['G', 'U'];
      if (isOpps(gameOf(g, ctx) || g, t)) tok.bot = facts({ typeLine: tok.typeLine, oracle: '', power: '0', toughness: '0' });
      if (power) G.counter(t, tok.iid, '+1/+1', power, { effect: true });
      G.log(t, `Oversimplify: a Fractal with ${power} +1/+1 counters.`);
    }
  }],
  // Zimone, All-Questioning (see settleIfYouDo): "that many": the lands you control.
  [/^create primo when a land entered this turn and your lands are a prime number$/i, (g, m, ctx) => {
    const lands = permanents(g).filter(G.isLand);
    const n = lands.length;
    let prime = n > 1;
    for (let k = 2; k * k <= n; k++) if (n % k === 0) prime = false;
    if (!lands.some(c => c.enteredTurn === g.turn) || !prime) return G.log(g, `${nameOfSrc(ctx)}: no land entered this turn, or ${n} lands isn't a prime number.`);
    const tok = G.createToken(g, { custom: true, name: 'Primo, the Indivisible', typeLine: 'Legendary Token Creature — Fractal', pt: '0/0', text: '' }, { quiet: true });
    tok.tokenColors = ['G', 'U'];
    if (isOpps(gameOf(g, ctx) || g, g)) tok.bot = facts({ typeLine: tok.typeLine, oracle: '', power: '0', toughness: '0' });
    G.counter(g, tok.iid, '+1/+1', n, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: created Primo, the Indivisible with ${n} +1/+1 counters.`);
  }],
  // Astral Cornucopia: "Choose a color. Add one mana of that color for each charge counter on this artifact." (the color you most need)
  [/^add one mana of that colou?r for each ([\w+/-]+) counter on this (\w+)$/i, (g, m, ctx) => {
    const n = ctx.self ? (ctx.self.counters || {})[m[1].toLowerCase()] || 0 : 0;
    const k = ctx.chosenColor || neededColor(g);
    g.mana[k] = (g.mana[k] || 0) + n;
    G.log(g, `${nameOfSrc(ctx)}: added ${n} {${k}}.`);
  }],
  // Alchemist's Refuge: "You may cast spells this turn as though they had flash." (cast when you like here)
  [/^you may cast spells this turn as though they had flash$/i, () => {}],
  // Kinetic Ooze: "double the number of +1/+1 counters on any number of other target creatures" (all of yours)
  [/^double the number of ([\w+/-]+) counters on any number of other target creatures$/i, (g, m, ctx) => {
    const kind = m[1].toLowerCase();
    creatures(g, c => c !== ctx.self && (c.counters || {})[kind] > 0).forEach(c => G.counter(g, c.iid, kind, c.counters[kind], { effect: true }));
  }],
  // Lifeblood Hydra: "you gain life and draw cards equal to its power" (filled in as it dies)
  [/^life gained, cards drawn: (\d+)$/i, (g, m, ctx) => runEffect(g, `you gain ${m[1]} life. draw ${m[1]} cards`, ctx).length ? undefined : undefined],
  // Song of Freyalise I, II: 'Until your next turn, creatures you control gain "{T}: Add one mana of any color."' (game.js's baseSource)
  [/^until your next turn, creatures you control gain "\{t\}: add one mana of any colou?r\.?"$/i, (g, m, ctx) => {
    g.creatureManaTurn = g.turn;
    G.log(g, `${nameOfSrc(ctx)}: your creatures tap for one mana of any color until your next turn.`);
  }],
  // Elspeth, Storm Slayer's 0: "Put a +1/+1 counter on each creature you control. Those creatures gain flying until your next turn."
  [/^those creatures gain (.+?) until your next turn$/i, (g, m) => {
    const kws = kwWords(m[1]);
    creatures(g).forEach(c => { c.untilNextKw = [...new Set([...(c.untilNextKw || []), ...kws])]; });
    G.log(g, `Your creatures gain ${m[1]} until your next turn.`);
  }, m => kwWords(m[1]).length > 0],
  // Song of Freyalise III: "Those creatures gain vigilance, trample, and indestructible until end of turn." (after the counters on each of them)
  [/^those creatures gain (.+?) until end of turn$/i, (g, m, ctx) => {
    const kws = kwWords(m[1]);
    creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...kws])] }; });
  }, m => kwWords(m[1]).length > 0],
  // Silverquill Lecturer (spellCast): a token copy of the creature for you and one for the opponent.
  [/^demonstrate (.+?): a token copy for you and one for the opponent$/i, (g, m, ctx) => {
    const c = ctx.self;
    const o = otherOf(g, ctx);
    if (!c || !g.cards[c.iid]) return;
    const mine = G.copyAsToken(g, c.iid);
    if (mine && c.bot) mine.bot = c.bot;
    if (o && o.zones) {
      const tok = G.createToken(o, { id: c.id, name: c.name, typeLine: c.typeLine, custom: !!c.custom, pt: c.custom && c.custom.pt, text: c.custom && c.custom.text, producedMana: c.produces, mana: c.mana || null, loyalty: c.loyalty }, { quiet: true });
      if (isOpps(gameOf(g, ctx) || g, o)) tok.bot = c.bot || facts(defOfCtx(ctx)(c.id) || { typeLine: c.typeLine });
    }
    G.log(g, `${c.name} (demonstrate): a token copy for each player.`);
  }],
  [/^don't demonstrate$/i, () => {}],
  // Phyrexian Processor: "As this artifact enters, pay any amount of life." (you pick; Opp pays down to 15) and "where X is the life paid
  // as this artifact entered" (countOf: ctx.self.lifePaid)
  [/^as this artifact enters, pay any amount of life$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    const life = lifeOf(game, isOpps(game, g) ? 'opp' : 'you');
    if (ctx.chooseModes) { ctx.chooseModes([0, 2, 4, 6, 8, 10].filter(n => n < life).map(n => `Pay ${n} life for ${ctx.self.name}`), 1, ctx.self); return 'pause'; }
    runEffect(g, `pay ${Math.max(0, Math.min(10, life - 15))} life for ${ctx.self.name}`, ctx);
  }, (m, ctx) => !!ctx.self],
  [/^pay (\d+) life for (.+)$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    const game = gameOf(g, ctx) || g;
    if (n) addLife(game, isOpps(game, g) ? 'opp' : 'you', -n);
    if (ctx.self) ctx.self.lifePaid = n;
    G.log(g, `${m[2]}: paid ${n} life.`);
  }],
  // Bramble Sovereign: "that creature's controller creates a token that's a copy of that creature" (ctx.entered on ctx.enteredT)
  [/^that creature's controller creates a token that's a copy of that creature$/i, (g, m, ctx) => {
    const c = ctx.entered;
    const t = ctx.enteredT || g;
    if (!c || !t.cards[c.iid]) return;
    const tok = G.copyAsToken(t, c.iid);
    if (tok && c.bot) tok.bot = c.bot;
    G.log(t, `${nameOfSrc(ctx)}: a token copy of ${c.name}.`);
  }],
  // Haunting Voyage (see settleIfYouDo): the type picked for you; the best ones come back (all of them if it was foretold).
  [/^return up to (\w+) creature cards of your graveyard's most common creature type to the battlefield, all of them if foretold$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const cards = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c && G.isCreature(c));
    const type = bestOwnType(cards, defOf);
    if (!type) return G.log(g, `${nameOfSrc(ctx)}: no creature cards to return.`);
    const fits = cards.filter(c => isA(c, type)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf));
    const back = ctx.self && ctx.self.foretold ? fits : fits.slice(0, toNumber(m[1]) || 2);
    back.forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
    G.log(g, `${nameOfSrc(ctx)}: chose ${type}; returned ${back.length ? andList(back.map(c => c.name)) : 'nothing'}.`);
  }],
  // Cavalier of Thorns (see settleIfYouDo): the land that makes the most colors.
  [/^from the top (\w+) cards, a land onto the battlefield and the rest into your graveyard$/i, (g, m, ctx) => {
    const top = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const land = top.filter(iid => G.isLand(g.cards[iid])).sort((a, b) => G.producesOf(g.cards[b]).length - G.producesOf(g.cards[a]).length)[0];
    if (land) G.move(g, land, 'battlefield', { put: true });
    top.filter(iid => iid !== land).forEach(iid => G.move(g, iid, 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: ${land ? `${g.cards[land].name} onto the battlefield, ` : ''}${top.length - (land ? 1 : 0)} into the graveyard.`);
  }],
  // Descendants' Fury (see settleIfYouDo): your least valuable creature that attacked this turn is sacrificed (picked for you); cards are revealed
  // until a creature card sharing a type with it, which goes onto the battlefield, the rest on the bottom in a random order.
  [/^sacrifice one of the creatures that hit for a creature card from the top of your library sharing one of its types$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pick = creatures(g, c => c.attackedTurn === g.turn && creatureTypes(c).length).sort((a, b) => value(stats(a, factsOf(a, defOf))) - value(stats(b, factsOf(b, defOf))))[0];
    if (!pick) return;
    const types = creatureTypes(pick);
    G.move(g, pick.iid, pick.commander ? 'command' : 'graveyard');
    sacrificed(gameOf(g, ctx) || g, g, pick, defOf, ctx);
    const seen = [];
    let hit = null;
    for (const iid of [...g.zones.library]) {
      const c = g.cards[iid];
      if (G.isCreature(c) && types.some(t => isA(c, t))) { hit = iid; break; }
      seen.push(iid);
    }
    if (hit) G.move(g, hit, 'battlefield', { put: true });
    G.shuffleArray(seen).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    G.log(g, `${nameOfSrc(ctx)}: sacrificed ${pick.name}; ${hit ? `${g.cards[hit].name} onto the battlefield` : 'no creature card sharing a type'}.`);
  }],
  // Elemental Spectacle: "you gain life equal to the number of creatures you control".
  [/^you gain life equal to the number of (.+)$/i, (g, m, ctx) => {
    const n = countOf(g, m[1], ctx.self, ctx) || 0;
    return runEffect(g, `you gain ${n} life`, ctx).length ? undefined : undefined;
  }, (m, ctx) => countOf(null, m[1], ctx.self, ctx) != null],
  // Distant Melody (see settleIfYouDo).
  [/^draw a card for each permanent you control of your most common creature type$/i, (g, m, ctx) => {
    const type = bestOwnType(permanents(g), defOfCtx(ctx));
    const n = type ? permanents(g).filter(c => isA(c, type)).length : 0;
    if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
    G.log(g, `${nameOfSrc(ctx)}: chose ${type || 'nothing'}; drew ${n}.`);
  }],
  // Endurance: "up to one target player puts all the cards from their graveyard on the bottom of their library in a random order." (the opponent)
  [/^up to one target player puts all the cards from their graveyard on the bottom of their library in a random order$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const t = o && o.zones && o.zones.graveyard.length ? o : null;
    if (!t) return G.log(g, `${nameOfSrc(ctx)}: no graveyard worth it.`);
    const ids = G.shuffleArray([...t.zones.graveyard]);
    ids.forEach(iid => G.move(t, iid, 'library', { bottom: true }));
    G.log(g, `${nameOfSrc(ctx)}: the opponent's ${ids.length} graveyard card${ids.length === 1 ? '' : 's'} went to the bottom of their library.`);
  }],
  // Vernal Sovereign: 'create a green and white Elemental creature token with "This token's power and toughness are each equal to the number of
  // creatures you control."' (grantsOnce reads the token's own line)
  [/^create an? ((?:white|blue|black|red|green|colorless)(?: and (?:white|blue|black|red|green))?) (\w+) creature token with "(this token's power and toughness are each equal to .+?)"$/i, (g, m, ctx) => {
    const name = m[2].replace(/^\w/, ch => ch.toUpperCase());
    const text = m[3].replace(/^\w/, ch => ch.toUpperCase());
    const tok = G.createToken(g, { custom: true, name, typeLine: `Token Creature — ${name}`, pt: '0/0', text, oracle: text });
    const letters = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
    tok.tokenColors = m[1].toLowerCase().split(' and ').map(w => letters[w]).filter(Boolean);
    if (isOpps(gameOf(g, ctx) || g, g)) tok.bot = facts({ typeLine: tok.typeLine, oracle: text, power: '0', toughness: '0' });
    G.log(g, `${nameOfSrc(ctx)}: created a ${name} token (power and toughness: the creatures you control).`);
  }],
  // Cream of the Crop (see settleIfYouDo): the entering creature is ctx.self; you pick the one to keep; Opp its priciest nonland.
  [/^keep one of the top cards, as many as that creature's power, on top with the rest on the bottom$/i, (g, m, ctx) => {
    const n = ctx.self ? Math.max(0, stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx))).pow) : 0;
    if (n < 2) return;
    const top = g.zones.library.slice(0, n);
    const spec = { from: 'library', ids: top, min: 1, max: 1, action: 'keepTop', title: 'Keep one on top (the rest go to the bottom)' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    const pick = [...top].sort((a, b) => (G.isLand(g.cards[a]) - G.isLand(g.cards[b])) || cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    applyChoice(g, spec, [pick], ctx);
  }],
  // Incandescent Soulstoke (see settleIfYouDo): you pick; Opp its biggest.
  [/^put an? (\w+) creature card from your hand onto the battlefield with haste, sacrificed at the next end step$/i, (g, m, ctx) => {
    const spec = { from: 'hand', what: `${m[1]} creature`, min: 0, max: 1, action: 'sneak', title: `Put a ${m[1]} creature card onto the battlefield` };
    const ids = choiceIds(g, spec, ctx);
    if (!ids.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    applyChoice(g, spec, [ids.sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]], ctx);
  }],
  // Horde of Notions: "You may play target Elemental card from your graveyard without paying its mana cost." (you pick)
  [/^you may play target (\w+) card from your graveyard without paying its mana cost$/i, (g, m, ctx) => {
    const spec = { from: 'graveyard', what: m[1], min: 0, max: 1, action: 'cast', title: `Play a ${m[1]} card from your graveyard for free` };
    const ids = choiceIds(g, spec, ctx);
    if (!ids.length) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} card in the graveyard.`);
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    applyChoice(g, spec, [ids.sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]], ctx);
  }],
  // Titan of Industry: "Target player gains 5 life." (you)
  [/^target player gains (\w+) life$/i, (g, m, ctx) => runEffect(g, `you gain ${m[1]} life`, ctx).length === 0 || undefined],
  // Titan of Industry: "Put a shield counter on a creature you control." (your best one; regenerates uses it)
  [/^put an? (\w+) counter on a creature you control$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const best = creatures(g).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!best) return;
    G.counter(g, best.iid, m[1].toLowerCase(), 1, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: a ${m[1]} counter on ${best.name}.`);
  }],
  // Shatter the Sky: "Each player who controls a creature with power 4 or greater draws a card."
  [/^each player who controls a creature with power (\d+) or greater draws a card$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx) || g;
    [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => { if (creatures(t).some(c => stats(c, factsOf(c, defOf)).pow >= Number(m[1]))) G.drawCards(t, 1, isOpps(game, t)); });
  }],
  // Slithermuse (see settleIfYouDo): "If that player has more cards in hand than you, draw cards equal to the difference."
  [/^draw cards equal to how many more cards in hand an opponent has than you$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const n = o && o.zones ? Math.max(0, o.zones.hand.length - g.zones.hand.length) : 0;
    if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
    G.log(g, `${nameOfSrc(ctx)}: drew ${n}.`);
  }],
  // Risen Reef (see settleIfYouDo): the top card onto the battlefield tapped if it's a land, else into your hand.
  [/^the top card of your library onto the battlefield tapped if it's a land, else into your hand$/i, (g, m, ctx) => {
    const iid = g.zones.library[0];
    if (!iid) return;
    const land = G.isLand(g.cards[iid]);
    G.move(g, iid, land ? 'battlefield' : 'hand', land ? { put: true } : {});
    if (land) g.cards[iid].tapped = true;
    G.log(g, `${nameOfSrc(ctx)}: ${g.cards[iid].name} ${land ? 'onto the battlefield tapped' : 'into the hand'}.`);
  }],
  // Greenwarden of Murasa, Cavalier of Thorns (dying): "you may exile it. If you do, …" (see settleIfYouDo)
  [/^exile this card from your graveyard to do "(.+)"$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || me.zone !== 'graveyard' || !g.cards[me.iid]) return G.log(g, `${nameOfSrc(ctx)}: it's no longer in the graveyard.`);
    G.move(g, me.iid, 'exile');
    return runEffect(g, m[1], ctx).length ? undefined : undefined;
  }, (m, ctx) => canRunAll(m[1], ctx)],
  // Cavalier of Thorns: "put another target card from your graveyard on top of your library" (you pick; Opp its priciest)
  [/^put (?:another )?target card from your graveyard on top of your library$/i, (g, m, ctx) => {
    const spec = { from: 'graveyard', min: 1, max: 1, action: 'top', title: 'Put a card from your graveyard on top of your library', ids: g.zones.graveyard.filter(iid => !ctx.self || iid !== ctx.self.iid) };
    if (!spec.ids.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    applyChoice(g, spec, [spec.ids.sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]], ctx);
  }],
  // Advanced Reconstruction: "exile a card from your graveyard at random" (then "You may play the exiled card this turn").
  [/^exile a card from your graveyard at random$/i, (g, m, ctx) => {
    const ids = g.zones.graveyard;
    if (!ids.length) return;
    const iid = ids[Math.floor(G.random() * ids.length)];
    G.move(g, iid, 'exile');
    g.lastExiledTop = iid;
    g.lastExiledIds = [iid];
    G.log(g, `${nameOfSrc(ctx)}: exiled ${g.cards[iid].name} from the graveyard at random.`);
  }],
  // Quintorius, Loremaster: "exile target noncreature, nonland card from your graveyard" (kept with it: you pick, Opp its priciest)
  [/^exile target (.+?) card from your graveyard$/i, (g, m, ctx) => {
    const spec = { from: 'graveyard', what: m[1].replace(/,\s*/g, ' '), min: 1, max: 1, action: 'exileWith', title: `Exile a ${m[1]} card from your graveyard` };
    const ids = choiceIds(g, spec, ctx);
    if (!ids.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    applyChoice(g, spec, [ids.sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]], ctx);
  }],
  // Quintorius, Loremaster (see settleIfYouDo): a card exiled with it, castable for free this turn, then on the bottom of its owner's library.
  [/^cast a card exiled with this creature for free this turn, to the bottom of its owner's library after$/i, (g, m, ctx) => {
    const spec = { from: 'exile', exiledWith: ctx.self && ctx.self.iid, min: 1, max: 1, action: 'freeBottom', title: `Choose a card exiled with ${nameOfSrc(ctx)}` };
    const ids = choiceIds(g, spec, ctx);
    if (!ids.length) return G.log(g, `${nameOfSrc(ctx)}: no card exiled with it.`);
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    applyChoice(g, spec, [ids.sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]], ctx);
  }, (m, ctx) => !!ctx.self],
  // Wheel of Fortune (see settleIfYouDo): "Each player discards their hand, then draws seven cards."
  [/^each player wheels into (\w+) cards$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      [...t.zones.hand].forEach(iid => G.move(t, iid, 'graveyard'));
      G.drawCards(t, toNumber(m[1]) || 0, isOpps(game, t));
    }
    G.log(g, `${nameOfSrc(ctx)}: each player discarded their hand and drew ${m[1]}.`);
  }],
  // Perpetual Timepiece: "Shuffle any number of target cards from your graveyard into your library." (you pick; Opp shuffles them all)
  [/^shuffle any number of target cards from your graveyard into your library$/i, (g, m, ctx) => {
    const spec = { from: 'graveyard', min: 0, max: g.zones.graveyard.length, action: 'shuffleIn', title: 'Shuffle cards from your graveyard into your library' };
    if (!g.zones.graveyard.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    applyChoice(g, spec, [...g.zones.graveyard], ctx);
  }],
  // Mistveil Plains: "Put target card from your graveyard on the bottom of your library." (you pick; Opp its best card)
  [/^put target card from your graveyard on the bottom of your library$/i, (g, m, ctx) => {
    const spec = { from: 'graveyard', min: 1, max: 1, action: 'bottom', title: 'Put a card from your graveyard on the bottom of your library' };
    if (!g.zones.graveyard.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    applyChoice(g, spec, [[...g.zones.graveyard].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0]], ctx);
  }],
  // Nesting Grounds: "Move a counter from target permanent you control onto a second target permanent." (picked for you: a bad counter
  // of yours onto their best creature, or else a good one onto your best other creature)
  [/^move an? counter from target permanent you control onto a second target permanent$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    const best = list => list.sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    const kindOn = (c, bad) => Object.keys(c.counters || {}).find(k => c.counters[k] > 0 && BAD_COUNTERS.test(k) === bad);
    let from = permanents(g).find(c => kindOn(c, true));
    let kind = from && kindOn(from, true);
    let to = from && o && o.zones ? best(creatures(o)) : null;
    let toT = o;
    if (!to) {
      from = permanents(g).find(c => kindOn(c, false) && kindOn(c, false) !== 'loyalty');
      kind = from && kindOn(from, false);
      to = from ? best(creatures(g, c => c !== from)) : null;
      toT = g;
    }
    if (!from || !to) return G.log(g, `${nameOfSrc(ctx)}: no counter worth moving.`);
    G.counter(g, from.iid, kind, -1);
    G.counter(toT, to.iid, kind, 1);
    G.log(g, `${nameOfSrc(ctx)}: moved a ${kind} counter from ${from.name} onto ${to.name}.`);
  }],
  // Vraska, Betrayal's Sting −9: "If target player has fewer than nine poison counters, they get a number of poison counters equal to the difference."
  [/^if target player has fewer than (\w+) poison counters, they get a number of poison counters equal to the difference$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const n = toNumber(m[1]) || 0;
    if (o) o.poison = Math.max(o.poison || 0, n);
    G.log(g, `${nameOfSrc(ctx)}: the opponent has ${n} poison counters.`);
  }, (m, ctx) => !!ctx.other],
  // Batroc the Leaper: "he deals damage equal to his power to each of up to X targets, where X is the number of times he was kicked".
  // (fillWhereX may have put the number of kicks in already.)
  [/^(?:he|she|it|.+?) deals damage equal to (?:his|her|its) power to each of up to (x|\d+) targets(?:, where x is the number of times (?:he|she|it) was kicked)?$/i, (g, m, ctx) => {
    const me = ctx.self;
    const n = /^x$/i.test(m[1]) ? me.kickCount || 0 : Number(m[1]);
    const pow = Math.max(0, hitOf(stats(me, factsOf(me, defOfCtx(ctx)))));
    for (let i = 0; i < n && pow > 0; i++) ctx.target({ action: 'damage', n: pow, what: 'any target', srcIid: me.iid }, m[0], me);
  }, (m, ctx) => !!ctx.self && !!ctx.target],
  // Loki, Living Laser (see settleIfYouDo): nonlegendary token copies that join the attack (ctx.joined), gone at the next end step.
  [/^copy (another (\w+) you control|this creature) as a tapped and attacking (?:(\w+) )?token(?: for each card you discarded this turn)? until the next end step$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let from = ctx.self;
    let n = 1;
    if (m[2]) from = creatures(g, c => c !== ctx.self && isA(c, m[2])).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    else n = g.discardTurn === g.turn ? g.discardCount || 0 : 0;
    if (!from || !n) return G.log(g, `${nameOfSrc(ctx)}: no token copies.`);
    for (let i = 0; i < n; i++) {
      const tok = G.copyAsToken(g, from.iid);
      if (!tok) continue;
      if (from.bot) tok.bot = from.bot;
      tok.typeLine = tok.typeLine.replace(/\blegendary\s+/i, '');
      if (m[3] && !new RegExp(`\\b${m[3]}\\b`, 'i').test(tok.typeLine)) tok.typeLine = `${tok.typeLine}${tok.typeLine.includes('—') ? '' : ' —'} ${m[3]}`;
      tok.tapped = true;
      tok.tappedFor = null;
      tok.attacking = true;
      ctx.joined = [...(ctx.joined || []), tok.iid];
      atNextEnd(gameOf(g, ctx) || g, g, { sacrifice: tok.iid, name: tok.name });
    }
    G.log(g, `${nameOfSrc(ctx)}: ${n} token cop${n === 1 ? 'y' : 'ies'} of ${from.name}, tapped and attacking.`);
  }, (m, ctx) => !!ctx.self],
  // Flamerush Rider (settleLotr): a token copy of the best other attacker, tapped and attacking, exiled at end of combat (combatOver).
  [/^copy another attacking creature as a tapped and attacking token until end of combat$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const from = creatures(g, c => c.attacking && c !== ctx.self).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!from) return G.log(g, `${nameOfSrc(ctx)}: no other attacking creature to copy.`);
    const tok = G.copyAsToken(g, from.iid);
    if (!tok) return;
    if (from.bot) tok.bot = from.bot;
    Object.assign(tok, { tapped: true, tappedFor: null, attacking: true, exileAfterCombat: true });
    ctx.joined = [...(ctx.joined || []), tok.iid];
    G.log(g, `${nameOfSrc(ctx)}: a token copy of ${from.name}, tapped and attacking.`);
  }, (m, ctx) => !!ctx.self],
  // Brudiclad (see settleIfYouDo): the best token (picked for you) and the others become copies of it.
  [/^each other token you control becomes a copy of your best token$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const toks = permanents(g).filter(c => c.token);
    const worth = c => (G.isCreature(c) ? value(stats(c, factsOf(c, defOf))) : 0);
    const best = [...toks].sort((a, b) => worth(b) - worth(a))[0];
    const others = toks.filter(c => c !== best && worth(c) < worth(best));
    if (!best || !others.length) return G.log(g, `${nameOfSrc(ctx)}: no token copies worth making.`);
    others.forEach(c => Object.assign(c, { id: best.id, name: best.name, typeLine: best.typeLine, custom: best.custom ? { ...best.custom } : best.custom, mana: best.mana || null, tokenColors: best.tokenColors, ...(best.bot ? { bot: best.bot } : {}) }));
    G.log(g, `${nameOfSrc(ctx)}: ${others.length} other token${others.length === 1 ? '' : 's'} became cop${others.length === 1 ? 'y' : 'ies'} of ${best.name}.`);
  }],
  // Plargg and Nassari (see settleIfYouDo): the opponent takes out the priciest nonland card; you cast the other for free (you're asked).
  [/^each player exiles from the top to a nonland card, the opponent taking out the best, the other cast for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const hits = [];
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      while (t.zones.library.length) {
        const iid = t.zones.library[0];
        G.move(t, iid, 'exile');
        if (!G.isLand(t.cards[iid])) { hits.push({ t, iid }); break; }
      }
    }
    if (!hits.length) return;
    hits.sort((a, b) => cmcOfInst(b.t.cards[b.iid], defOf) - cmcOfInst(a.t.cards[a.iid], defOf));
    const [out, ...rest] = hits;
    G.log(g, `${nameOfSrc(ctx)}: exiled ${andList(hits.map(h => h.t.cards[h.iid].name))}; the opponent chose ${out.t.cards[out.iid].name}.`);
    for (const h of rest) {
      const spec = { from: 'exile', ids: [h.iid], side: h.t === g ? undefined : 'theirs', min: 0, max: 1, action: 'cast', title: `Cast ${h.t.cards[h.iid].name} for free?` };
      if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
      applyChoice(g, spec, [h.iid], ctx);
    }
  }],
  // Etali, Primal Conqueror (see settleIfYouDo): each player's first nonland card from the top, any of them cast for free (you're asked
  // about each; Opp casts them all).
  [/^each player exiles from the top to a nonland card, any of them cast for free$/i, (g, m, ctx) => {
    const hits = [];
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      while (t.zones.library.length) {
        const iid = t.zones.library[0];
        G.move(t, iid, 'exile');
        if (!G.isLand(t.cards[iid])) { hits.push({ t, iid }); break; }
      }
    }
    if (!hits.length) return;
    G.log(g, `${nameOfSrc(ctx)}: exiled ${andList(hits.map(h => h.t.cards[h.iid].name))}.`);
    let asked = false;
    for (const h of hits) {
      const spec = { from: 'exile', ids: [h.iid], side: h.t === g ? undefined : 'theirs', min: 0, max: 1, action: 'cast', title: `Cast ${h.t.cards[h.iid].name} for free?` };
      if (ctx.choose) { ctx.choose(spec, ctx.self); asked = true; } else applyChoice(g, spec, [h.iid], ctx);
    }
    return asked ? 'pause' : undefined;
  }],
  // Redoubled Stormsinger: "for each creature token you control that entered this turn, create a tapped and attacking token that's a copy of
  // that token. At the beginning of the next end step, sacrifice those tokens."
  [/^for each creature token you control that entered this turn, a tapped and attacking token copy of it, sacrificed at the next end step$/i, (g, m, ctx) => {
    const list = creatures(g, c => c.token && c.enteredTurn === g.turn);
    for (const from of list) {
      const tok = G.copyAsToken(g, from.iid);
      if (!tok) continue;
      if (from.bot) tok.bot = from.bot;
      tok.tapped = true;
      tok.tappedFor = null;
      tok.attacking = true;
      ctx.joined = [...(ctx.joined || []), tok.iid];
      atNextEnd(gameOf(g, ctx) || g, g, { sacrifice: tok.iid, name: tok.name });
    }
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} token cop${list.length === 1 ? 'y' : 'ies'}, tapped and attacking.`);
  }],
  // Dance with Calamity (see settleIfYouDo): cards exiled one at a time while the total stays at 13 or less (stopping at 10 or more); then
  // any number of them cast for free (you pick; Opp casts them all).
  [/^dance: exile the top cards up to a total mana value of (\d+) and cast any of them for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const cap = Number(m[1]);
    G.shuffle(g);
    const ids = [];
    let total = 0;
    while (g.zones.library.length && total < cap - 3) {
      const iid = g.zones.library[0];
      G.move(g, iid, 'exile');
      ids.push(iid);
      total += cmcOfInst(g.cards[iid], defOf);
    }
    G.log(g, `${nameOfSrc(ctx)}: exiled ${ids.length} card${ids.length === 1 ? '' : 's'}, total mana value ${total}.`);
    if (total > cap) return;
    const spec = { from: 'exile', ids: ids.filter(iid => !G.isLand(g.cards[iid])), min: 0, max: ids.length, action: 'cast', title: 'Cast any number of them for free' };
    if (!spec.ids.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    applyChoice(g, spec, spec.ids, ctx);
  }],
  // Abstract Performance (see settleIfYouDo): two piles of four; the opponent bins the face-up pile when it's worth 12 or more, else the
  // face-down one (picked for whoever's choosing). From the other: a spell cast for free (you pick; Opp its priciest), the rest to hand.
  [/^two piles of (\w+): the opponent's pick to the graveyard, a spell from the other cast for free and the rest into your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = toNumber(m[1]) || 4;
    const down = g.zones.library.slice(0, n);
    down.forEach(iid => G.move(g, iid, 'exile'));
    const up = g.zones.library.slice(0, n);
    up.forEach(iid => G.move(g, iid, 'exile'));
    const worth = ids => ids.reduce((k, iid) => k + cmcOfInst(g.cards[iid], defOf), 0);
    const binned = worth(up) >= 12 ? up : down;
    const kept = binned === up ? down : up;
    binned.forEach(iid => G.move(g, iid, 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: the opponent put the ${binned === up ? 'face-up' : 'face-down'} pile into the graveyard.`);
    const spec = { from: 'exile', ids: kept.filter(iid => !G.isLand(g.cards[iid])), min: 0, max: 1, action: 'cast', restHand: kept, title: 'Cast a spell from the pile for free (the rest go to your hand)' };
    if (spec.ids.length && ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    applyChoice(g, spec, spec.ids.sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf)).slice(0, 1), ctx);
  }],
  // Kang Dynasty (see settleIfYouDo): the opponent's best creature is tapped and goaded; its combat damage to a player draws you a card (combatDamage).
  [/^tap and goad an opponent's best creature, drawing a card whenever it deals combat damage to a player until your next turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature to tap and goad.`);
    c.tapped = true;
    c.tappedFor = null;
    goad(g, c);
    c.drawOnHit = { by: roleOf(g), until: g.turn + 1 };
    G.log(g, `${nameOfSrc(ctx)}: tapped and goaded ${c.name}.`);
  }],
  // Titan of Littjara (see settleIfYouDo): draw for each other creature sharing a type with it, then discard one (only if it drew).
  [/^draw a card per other creature you control sharing a creature type with it and afterwards discard one card$/i, (g, m, ctx) => {
    const n = creatures(g, c => c !== ctx.self && sharesType(c, ctx.self)).length;
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no other creature shares a type with it.`);
    G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
    const spec = { from: 'hand', min: 1, max: 1, action: 'discard', title: 'Discard a card' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    applyChoice(g, spec, [worstInHand(g)].filter(Boolean), ctx);
  }, (m, ctx) => !!ctx.self],
  // Typhoid Mary (see settleIfYouDo): a random mode, or yours to choose if you discarded a card this turn.
  [/^choose one at random unless you discarded a card this turn$/i, (g, m, ctx) => {
    const modes = oracleLines(ctx.self, defOfCtx(ctx)).filter(l => /^•/.test(l)).map(l => l.replace(/^•\s*/, '').replace(/^[A-Z][A-Za-z'’ -]{1,40}? — /, ''));
    if (!modes.length) return;
    if (g.discardTurn === g.turn) {
      if (ctx.chooseModes) { ctx.chooseModes(modes, 1, ctx.self); return 'pause'; }
      const chosen = autoModes(g, modes, 1, ctx);
      chosen.forEach(mode => runEffect(g, mode, ctx));
      return G.log(g, `${ctx.self.name}: chose "${chosen[0]}".`);
    }
    const mode = modes[G.randomInt(modes.length)];
    G.log(g, `${ctx.self.name}: at random, "${mode}".`);
    const left = runEffect(g, mode, ctx);
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }, (m, ctx) => !!ctx.self],
  // Superior Foes of Spider-Man (see settleIfYouDo): the new card can be played; one exiled with it before can't any more.
  [/^exile the top card of your library to play until another card is exiled with this creature$/i, (g, m, ctx) => {
    const iid = g.zones.library[0];
    if (!iid || !ctx.self) return;
    for (const c of g.zones.exile.map(i => g.cards[i]).filter(c => c && c.exiledWith === ctx.self.iid)) delete c.playable;
    G.move(g, iid, 'exile');
    g.cards[iid].exiledWith = ctx.self.iid;
    g.cards[iid].playable = { forever: true };
    G.log(g, `${ctx.self.name}: exiled ${g.cards[iid].name}; it can be played until another card is exiled with it.`);
  }, (m, ctx) => !!ctx.self],
  // Klaw (see settleIfYouDo): their top card, exiled face down for you to play with any mana while it stays exiled.
  [/^exile the top card of that player's library to play for as long as it remains exiled, with any mana$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const iid = o && o.zones.library[0];
    if (!iid) return;
    const mine = takeCard(o, iid, g, 'exile', { defOf: defOfCtx(ctx) });
    mine.playable = { forever: true, anyMana: true };
    G.log(g, `${nameOfSrc(ctx)}: exiled the top card of the opponent's library face down (${isOpps(gameOf(g, ctx) || g, g) ? 'Opp' : 'you'} may play it).`);
  }, (m, ctx) => !!ctx.other],
  // Glorious Purpose (see settleIfYouDo): every nonland card among them is cast for free, the lands go to your hand.
  [/^cast every spell among the top (\w+) cards of your library for free, the rest into your hand$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    ids.forEach(iid => G.move(g, iid, 'exile'));
    for (const iid of ids) {
      const c = g.cards[iid];
      if (!c || c.zone !== 'exile') continue;
      if (G.isLand(c)) { G.move(g, iid, 'hand'); continue; }
      c.freeCast = true;
      c.xValue = 0;
      G.move(g, iid, 'battlefield', { cast: true });
      if (isOpps(game, g) && c.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(c.typeLine))) { runFor(game, g, c, spellText(c, defOfCtx(ctx)), 'resolved', null, defOfCtx(ctx)); if (c.zone === 'battlefield') G.move(g, iid, 'graveyard'); }
    }
    G.log(g, `${nameOfSrc(ctx)}: cast the spells among the top ${m[1]} for free; the lands went to the hand.`);
  }],
  // ---- The Fantastic Four ----
  // Explore (Path of Discovery: "it explores"; a Map: "target creature you control explores"): reveal the top card; a land
  // goes to your hand, otherwise a +1/+1 counter and the card stays on top or goes to the graveyard (kept if it's castable soon).
  [/^(it|that creature|target creature you control|.+?) explores$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const who = /^target creature you control$/i.test(m[1]) ? creatures(g).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0] : ctx.self;
    if (!who || who.zone !== 'battlefield') return;
    // Topography Tracker: it explores, then explores again
    const times = permanents(g).some(w => oracleLines(w, defOf).some(l => NEAR.TOPOGRAPHY.test(l))) ? 2 : 1;
    for (let i = 0; i < times; i++) {
      const top = g.cards[g.zones.library[0]];
      if (!top) return;
      if (G.isLand(top)) { G.move(g, top.iid, 'hand'); G.log(g, `${who.name} explores: ${top.name} (a land) into the hand.`); exploreWatch(g, who, true, ctx); continue; }
      G.counter(g, who.iid, '+1/+1', 1, { effect: true });
      const lands = permanents(g).filter(c => G.isLand(c)).length;
      const away = cmcOfInst(top, defOf) > lands + 2;
      if (away) G.move(g, top.iid, 'graveyard');
      G.log(g, `${who.name} explores: a +1/+1 counter; ${top.name} ${away ? 'into the graveyard' : 'stays on top'}.`);
      exploreWatch(g, who, false, ctx);
    }
  }, (m, ctx) => /^target creature you control$/i.test(m[1]) || (!!ctx.self && isSelf(m[1], ctx.self)) || /^that creature$/i.test(m[1])],
  // Alicia Masters: "each player gains control of all creatures they own".
  [/^each player gains control of all creatures they own$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game) return;
    for (const t of [game, game.bot.s]) for (const c of creatures(t).filter(c => c.owner)) giveBack(game, t, c, defOfCtx(ctx));
  }],
  // Cosmic Crucible: "add four mana in any combination of colors" (the colors your hand needs).
  // Chrome Mox's imprint: "you may exile a nonartifact, nonland card from your hand." You pick; Opp exiles the colored one it can least soon cast.
  [/^exile a nonartifact, nonland card from your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = g.zones.hand.filter(iid => cardFits(g.cards[iid], 'nonartifact nonland'));
    if (!ids.length) return;
    const spec = { from: 'hand', what: 'nonartifact nonland', min: 0, max: 1, action: 'imprint', title: `${nameOfSrc(ctx)}: exile a nonartifact, nonland card (it taps for that card's colors)` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const colored = ids.filter(iid => colorsOfInst(g.cards[iid], defOf).length).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf));
    if (colored.length) applyChoice(g, spec, [colored[0]], ctx);
  }, (m, ctx) => !!ctx.self],
  // Sylvan Library (see settleIfYouDo): two more cards, then two cards from your hand go back on top unless you pay 4 life for each. You pick
  // (the ones you don't put back cost the life); Opp puts back its two least useful.
  [/^draw two cards with two cards from your hand back on top unless you pay (\d+) life for each$/i, (g, m, ctx) => {
    G.drawCards(g, 2);
    const spec = { from: 'hand', min: 0, max: 2, action: 'top', lifeEachKept: { n: 2, life: Number(m[1]) }, title: `Sylvan Library: put two cards back on top (${m[1]} life for each one you keep)` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, { ...spec, min: 2 }, ctx);
  }],
  // Orcish Lumberjack: "Add three mana in any combination of {R} and/or {G}." (the color you need most, of those two)
  [/^add (\w+) mana in any combination of \{([WUBRG])\} and\/or \{([WUBRG])\}$/i, (g, m, ctx) => {
    const n = toNumber(m[1]) || 0;
    const two = [m[2].toUpperCase(), m[3].toUpperCase()];
    const k = two.includes(neededColor(g)) ? neededColor(g) : two[0];
    g.mana[k] = (g.mana[k] || 0) + n;
    G.log(g, `${nameOfSrc(ctx)}: added ${n} {${k}} (change it by hand if you need the other color).`);
  }, m => !!toNumber(m[1])],
  // Food Chain (see settleIfYouDo): "Add X mana of any one color, where X is 1 plus the exiled creature's mana value." (g.lastExiledMv: app.js)
  [/^add mana of any one color equal to 1 plus the exiled creature's mana value$/i, (g, m, ctx) => {
    const n = 1 + (g.lastExiledMv || 0);
    const k = neededColor(g);
    g.mana[k] = (g.mana[k] || 0) + n;
    G.log(g, `${nameOfSrc(ctx)}: added ${n} {${k}} (for creature spells).`);
  }],
  [/^add (\w+) mana in any combination of colou?rs$/i, (g, m) => {
    const n = toNumber(m[1]) || 0;
    for (let i = 0; i < n; i++) { const k = neededColor(g); g.mana[k] = (g.mana[k] || 0) + 1; }
    G.log(g, `Added ${n} mana.`);
  }],
  // Cosmic Crucible: "you may copy it. You may choose new targets for the copy." (the spell just cast: ctx.castSpell)
  [/^(?:you may )?copy (?:it|that spell)$/i, (g, m, ctx) => {
    const sp = ctx.castSpell;
    if (!sp) return;
    if (/\b(instant|sorcery)\b/i.test(front(sp.typeLine || ''))) sp.extraCopies = (sp.extraCopies || 0) + 1;
    else if (sp.zone === 'battlefield') { const tok = G.copyAsToken(g, sp.iid); if (tok && sp.bot) tok.bot = sp.bot; }
    G.log(g, `${nameOfSrc(ctx)}: copied ${sp.name}.`);
  }],
  [/^you may choose (?:a )?new targets? for the cop(?:y|ies)$/i, () => {}],
  // Ultimate Nullification: "As an additional cost to cast this spell, sacrifice a legendary creature." (done as it resolves; you pick)
  [/^as an additional cost to cast this spell, sacrifice an? (.+)$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', mine: true, what: singular(m[1]), min: 1, max: 1, action: 'sacrifice', title: `Sacrifice ${m[1]} (the spell's additional cost)` };
    if (!choiceIds(g, spec, ctx).length) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} to sacrifice.`);
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // "Put Ultimate Nullification on the bottom of its owner's library."
  [/^put (.+?) on the bottom of its owner's library$/i, (g, m, ctx) => { if (ctx.self.iid && g.cards[ctx.self.iid]) G.move(g, ctx.self.iid, 'library', { bottom: true }); }, (m, ctx) => !!ctx.self && (isSelf(m[1], ctx.self) || /^this spell$/i.test(m[1]))],
  // Power Pack: "exile target instant or sorcery card from your graveyard chosen at random. At the beginning of your next upkeep,
  // you may cast that card without paying its mana cost. If that spell would be put into your graveyard, exile it instead." (upkeepSuspend)
  [/^exile target (.+?) card from your graveyard chosen at random$/i, (g, m) => {
    const ids = g.zones.graveyard.filter(iid => cardFits(g.cards[iid], m[1]));
    g.lastExiledCard = null;
    if (!ids.length) return;
    const c = g.cards[ids[G.randomInt(ids.length)]];
    G.move(g, c.iid, 'exile');
    g.lastExiledCard = c;
  }],
  [/^at the beginning of your next upkeep, you may cast that card without paying its mana cost$/i, g => { const c = g.lastExiledCard; if (c && c.zone === 'exile') c.castNextUpkeep = true; }],
  [/^if that spell would be put into (?:your|a) graveyard, exile it instead$/i, g => { const c = g.lastExiledCard; if (c) c.exileAfterCast = true; }],
  // Clever Concealment: "Any number of target nonland permanents you control phase out." (you pick; Opp all of them)
  [/^any number of target (.+?) you control phase out$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', mine: true, what: m[1], min: 0, max: 99, action: 'phaseOut', title: 'Phase out any number of your permanents' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    applyChoice(g, spec, choiceIds(g, spec, ctx).filter(iid => iid !== (ctx.self && ctx.self.iid)), ctx);
  }],
  // Lockjaw: "Lockjaw and up to one other target creature you control can't be blocked this turn." (your best other one)
  [/^(.+?) and up to one other target creature you control can't be blocked this turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const other = creatures(g, c => c !== ctx.self).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    for (const c of [ctx.self, other].filter(c => c && c.zone === 'battlefield')) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] };
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Recurring Insight: "Draw cards equal to the number of cards in target opponent's hand."
  [/^draw cards equal to the number of cards in target opponent's hand$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const n = o ? o.zones.hand.length : 0;
    if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
    G.log(g, `Drew ${n} (the cards in the opponent's hand).`);
  }],
  // Collective Effort: "Put a +1/+1 counter on each creature target player controls." (you: your own creatures)
  [/^put an? ([\w+/-]+) counter on each creature target player controls$/i, (g, m) => { creatures(g).forEach(c => G.counter(g, c.iid, m[1].toLowerCase(), 1, { effect: true })); }],
  // Goad all: Taunt from the Rampart. "Until your next turn, those creatures can't block." (with the goad: stats)
  // Komainu Battle Armor: "goad each creature that player controls" (the one opponent)
  [/^goad (?:all creatures your opponents control|each creature that player controls)$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o) creatures(o).forEach(c => goad(g, c)); g.lastGoaded = o ? creatures(o).map(c => c.iid) : []; }],
  [/^until your next turn, those creatures can't block$/i, (g, m, ctx) => { const o = otherOf(g, ctx); (g.lastGoaded || []).forEach(iid => { const c = o && o.cards[iid]; if (c && c.goad) c.goad.noBlock = true; }); }],
  // The Fantasticar: "you may have The Fantasticar become an artifact creature until end of turn" (crewed until end of turn).
  [/^(?:you may )?have (.+?) become an artifact creature until end of turn$/i, (g, m, ctx) => { ctx.self.crewed = true; G.log(g, `${ctx.self.name} is an artifact creature until end of turn.`); }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Galvanic Iteration: "When you next cast an instant or sorcery spell this turn, copy that spell." (spellCast)
  // Thunderclap Drake: "… copy it for each time you've cast your commander from the command zone this game." (g.copyNextN copies)
  [/^when you next cast an instant or sorcery spell this turn, copy (?:that spell|it)( for each time you've cast your commander from the command zone this game)?$/i, (g, m) => {
    g.copyNextTurn = g.turn;
    g.copyNextN = m[1] ? Object.values(g.cards).filter(c => c.commander).reduce((k, c) => k + (c.castCount || 0), 0) : 1;
    G.log(g, `The next instant or sorcery spell this turn is copied${g.copyNextN === 1 ? '' : ` ${g.copyNextN} times`}.`);
  }],
  // Rootha, Mercurial Artist: "Copy target instant or sorcery spell you control." (spells resolve as they're cast here: the next one is copied)
  [/^copy target instant or sorcery spell you control$/i, g => { g.copyNextTurn = g.turn; g.copyNextN = 1; G.log(g, 'The next instant or sorcery spell this turn is copied.'); }],
  // Lithoform Engine: "Copy target permanent spell you control." (spells resolve as they're cast here: the next permanent spell this turn, spellCast)
  [/^copy target permanent spell you control$/i, g => { g.copyPermTurn = g.turn; G.log(g, 'The next permanent spell this turn is copied.'); }],
  // The Thing: "double the number of each kind of counter on any number of target permanents you control" (all of them; not -1/-1).
  [/^double the number of each kind of counter on any number of target permanents you control$/i, g => {
    for (const c of permanents(g)) for (const [k, n] of Object.entries(c.counters || {})) if (n > 0 && k !== '-1/-1') G.counter(g, c.iid, k, n, { effect: true });
  }],
  // Invisible Force Field: "Up to four target permanents you control gain indestructible until end of turn." (your best ones)
  [/^up to (\w+) target (.+?) you control gain (.+?) until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const kw = kwWords(m[3]);
    const list = permanents(g).filter(c => cardFits(c, m[2])).sort((a, b) => (G.isCreature(b) ? value(stats(b, factsOf(b, defOf))) : cmcOfInst(b, defOf)) - (G.isCreature(a) ? value(stats(a, factsOf(a, defOf))) : cmcOfInst(a, defOf))).slice(0, toNumber(m[1]) || 1);
    list.forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...kw])] }; });
    G.log(g, `${nameOfSrc(ctx)}: ${list.map(c => c.name).join(', ') || 'nothing'} gain ${kw.join(', ')} until end of turn.`);
  }, m => kwWords(m[3]).length > 0],
  // Human Torch: "until end of turn, whenever he deals combat damage to an opponent, he deals that much damage to each other opponent." (no other opponents here)
  [/^until end of turn, whenever .+? deals combat damage to an opponent, .+? deals that much damage to each other opponent$/i, () => {}],
  // Nova Flame: "It deals damage equal to its power to each other creature." (it: the creature it put counters on, g.lastTarget)
  [/^it deals damage equal to its power to each other creature$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const it = t && t.s.cards[t.iid];
    if (!it || it.zone !== 'battlefield') return;
    const n = Math.max(0, hitOf(stats(it, factsOf(it, defOfCtx(ctx)))));
    damageEach(g, ctx, n, c => c !== it);
  }],
  // Genesis Ultimatum (see settleIfYouDo): every permanent card onto the battlefield, the rest into your hand.
  [/^from the top (\w+) cards of your library, put the (\w+) cards onto the battlefield and the rest into your hand$/i, (g, m) => {
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const put = ids.filter(iid => cardFits(g.cards[iid], m[2]));
    put.forEach(iid => G.move(g, iid, 'battlefield', { put: true }));
    ids.filter(iid => !put.includes(iid)).forEach(iid => G.move(g, iid, 'hand'));
    G.log(g, `Put ${put.length} onto the battlefield and ${ids.length - put.length} into the hand.`);
  }],
  // Expressive Iteration (see settleIfYouDo): the best into your hand, the next one exiled to play this turn, the worst on the bottom.
  [/^sort the top three cards of your library: one into your hand, one on the bottom, one exiled to play this turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const lands = permanents(g).filter(c => G.isLand(c)).length;
    const worth = iid => { const c = g.cards[iid]; return G.isLand(c) ? (lands < 5 ? 3 : -1) : cmcOfInst(c, defOf) <= lands + 1 ? 4 + cmcOfInst(c, defOf) : 1; };
    const order = g.zones.library.slice(0, 3).sort((a, b) => worth(b) - worth(a));
    if (order[0]) G.move(g, order[0], 'hand');
    if (order[1]) { G.move(g, order[1], 'exile'); g.cards[order[1]].playable = { turn: g.turn }; }
    if (order[2]) G.move(g, order[2], 'library', { bottom: true });
    G.log(g, `${nameOfSrc(ctx)}: one into the hand, ${order[1] ? `${g.cards[order[1]].name} exiled (play it this turn)` : 'none exiled'}, one on the bottom.`);
  }],
  // Tragic Arrogance (see settleIfYouDo): you keep your best of each kind, Opp keeps its worst (and the other way round when Opp casts it).
  [/^each player keeps one artifact, creature, enchantment and planeswalker you choose and sacrifices the other nonland permanents$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const worth = c => (G.isCreature(c) ? value(stats(c, factsOf(c, defOf))) : cmcOfInst(c, defOf));
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const keep = new Set();
      for (const kind of ['artifact', 'creature', 'enchantment', 'planeswalker']) {
        const list = permanents(t).filter(c => !G.isLand(c) && isA(c, kind) && !keep.has(c.iid)).sort((a, b) => worth(b) - worth(a));
        const pick = t === g ? list[0] : list[list.length - 1];
        if (pick) keep.add(pick.iid);
      }
      for (const c of permanents(t).filter(c => !G.isLand(c) && !keep.has(c.iid))) G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
    }
    G.log(g, `${nameOfSrc(ctx)}: each player kept one of each kind and sacrificed the rest.`);
  }],
  // Promise of Loyalty (see settleIfYouDo): each player keeps its best creature with a vow counter; vowed creatures can't attack the caster.
  [/^each player keeps one creature with a vow counter and sacrifices the rest$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const list = creatures(t).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))));
      const keep = list[0];
      list.slice(1).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
      if (keep) { G.counter(t, keep.iid, 'vow', 1, { effect: true }); keep.vowAgainst = roleOf(g); }
    }
  }],
  // Mirage Mirror: "This artifact becomes a copy of target artifact, creature, enchantment, or land until end of turn." (the best creature
  // on any table, or the most expensive of the rest; itself again at end of turn like Cursed Mirror)
  // Muddle, the Ever-Changing: "Muddle becomes a copy of up to one target nonlegendary creature you control until end of turn, except it has
  // myriad." (myriad does nothing with one opponent)
  [/^(?:this \w+|.+?) becomes a copy of (?:up to one )?target (.+?) until end of turn(?:, except it has myriad)?$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || me.zone !== 'battlefield' || me.original) return;
    const defOf = defOfCtx(ctx);
    const mine = / you control$/i.test(m[1]);
    const what = m[1].replace(/ you control$/i, '').replace(/\bnonlegendary\b/i, '').trim();
    const tables = (mine ? [g] : [g, otherOf(g, ctx)]).filter(Boolean);
    const opts = tables.flatMap(t => permanents(t).filter(c => c !== me && cardFits(c, what) && !c.token && !(/\bnonlegendary\b/i.test(m[1]) && /\blegendary\b/i.test(front(c.typeLine)))));
    const pick = opts.filter(c => G.isCreature(c)).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0]
      || opts.sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!pick) return G.log(g, `${me.name}: nothing to copy.`);
    me.original = { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, custom: me.custom || null };
    me.id = pick.id;
    me.name = pick.name;
    me.typeLine = pick.typeLine;
    me.copyUntil = g.turn;
    if (me.bot || isOpps(gameOf(g, ctx) || g, g)) me.bot = pick.bot || facts(defOf(pick.id) || { typeLine: pick.typeLine });
    if (pick.custom) me.custom = { ...pick.custom };
    G.log(g, `${me.original.name} is a copy of ${pick.name} until end of turn.`);
  }, (m, ctx) => !!ctx.self],
  // The Fantasticar (see settleIfYouDo): sacrifice itself, then the rest.
  // Springbloom Druid: "you may sacrifice a land. If you do, search …"; Witherbloom Charm: "… a permanent. If you do, draw two cards."
  // (you pick, or skip; Opp its least useful one)
  [/^you may sacrifice (.+?) to do "(.+)"$/i, (g, m, ctx) => {
    if (ctx.self && isSelf(m[1], ctx.self)) {
      if (ctx.self.zone !== 'battlefield') return G.log(g, `${ctx.self.name} is gone, so nothing happened.`);
      g.lastSacPower = Math.max(0, stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx))).pow); // Foot Chopper: "draw cards equal to its power"
      G.move(g, ctx.self.iid, ctx.self.commander ? 'command' : 'graveyard');
      sacrificed(gameOf(g, ctx), g, ctx.self, defOfCtx(ctx), ctx);
      const left = runEffect(g, m[2], ctx);
      if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
      return;
    }
    const what = m[1].replace(/^(?:an?|another) /i, '');
    const spec = { from: 'battlefield', mine: true, what: singular(what), min: 0, max: 1, action: 'sacrifice', then: m[2], title: `Sacrifice ${m[1]}? (then: ${m[2]})` };
    const ids = choiceIds(g, spec, ctx).filter(iid => !(ctx.self && iid === ctx.self.iid && /^another /i.test(m[1])));
    if (!ids.length) return G.log(g, `${nameOfSrc(ctx)}: no ${what} to sacrifice.`);
    if (ctx.choose) { ctx.choose({ ...spec, ids }, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    const worth = iid => { const c = g.cards[iid]; return c.token ? -5 : G.isCreature(c) ? value(stats(c, factsOf(c, defOf))) : cmcOfInst(c, defOf); };
    applyChoice(g, spec, [ids.sort((a, b) => worth(a) - worth(b))[0]], ctx);
  }, (m, ctx) => canRunAll(m[2], ctx) && (!!ctx.self && isSelf(m[1], ctx.self) || /^(?:an?|another) (?:\w+ )?\w+$/i.test(m[1]))],
  // Deflecting Swat: "You may choose new targets for target spell or ability." Opp's spell waiting on the stack (s.stack) goes to Opp's side
  // instead (resolveStack's redirectedCast).
  [/^you may choose new targets for target spell or ability$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const st = o && o.stack;
    if (!st || !st.target) return G.log(g, `${nameOfSrc(ctx)}: no spell aimed at you or yours to redirect.`);
    st.redirect = true;
    G.log(g, `${nameOfSrc(ctx)}: Opp's ${o.cards[st.iid] ? o.cards[st.iid].name : 'spell'} will hit Opp's side instead.`);
  }],
  // Mister Fantastic: "Copy target triggered ability you control twice." (your most recent trigger, done twice more)
  // Lithoform Engine: "Copy target activated or triggered ability you control." (your most recent triggered ability; activated ones aren't kept)
  [/^copy target (?:activated or )?triggered ability you control( twice)?$/i, (g, m, ctx) => {
    const lt = g.lastTrigger;
    const src = lt && (g.cards[lt.iid] || { name: lt.name });
    if (!lt) return G.log(g, `${nameOfSrc(ctx)}: no triggered ability to copy.`);
    for (let i = 0; i < (m[1] ? 2 : 1); i++) fireOn(gameOf(g, ctx) || g, g, src, `${lt.what} (copied)`, lt.effect, isOpps(gameOf(g, ctx) || g, g) ? null : ctx, defOfCtx(ctx));
  }],
  // Willie Lumpkin: "you draw a card and that player may draw a card." (they don't: then they can still attack)
  [/^you draw a card and that player may draw a card$/i, g => G.drawCards(g, 1)],
  [/^if they do, that player can't attack you or permanents you control during their next turn$/i, () => {}],
  // Vision: "Vision phases out." (back at its controller's next untap, game.js)
  [/^(.+?) phases out$/i, (g, m, ctx) => { ctx.self.phasedOut = true; delete ctx.self.attacking; }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  [/^regenerate (.+)$/i, (g, m, ctx) => { ctx.self.regen = (ctx.self.regen || 0) + 1; }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)], // used up by regenerates()
  [/^proliferate$/i, (g, m, ctx) => proliferate(g, ctx.other)],
  // Expansion Algorithm: "Proliferate X times." (the X paid)
  [/^proliferate (x|\w+) times?$/i, (g, m, ctx) => {
    const n = /^x$/i.test(m[1]) ? (ctx.self && ctx.self.xValue) || 0 : toNumber(m[1]) || 0;
    for (let i = 0; i < n; i++) proliferate(g, ctx.other);
    G.log(g, `${nameOfSrc(ctx)}: proliferated ${n} time${n === 1 ? '' : 's'}.`);
  }],
  [/^you become the monarch$/i, g => becomeMonarch(g)],
  [/^untap all creatures you control$/i, g => creatures(g).forEach(c => { c.tapped = false; c.tappedFor = null; })],
  [/^untap all nonland permanents you control$/i, g => permanents(g).filter(c => !G.isLand(c)).forEach(c => { c.tapped = false; c.tappedFor = null; })], // Curse of Bounty
  [/^untap all creatures that attacked this turn$/i, g => creatures(g, c => c.attackedTurn === g.turn).forEach(c => { c.tapped = false; c.tappedFor = null; })],
  [/^after this (?:main )?phase, there is an additional combat phase(?: followed by an additional main phase)?$/i, g => extraCombat(g)],
  // Great Train Heist: "If it's your combat phase, there is an additional combat phase after this phase." (the "if" is a condition)
  [/^there is an additional combat phase after this phase$/i, g => extraCombat(g)],
  // The Incredible Hulk: "If he's attacking, untap him and there is an additional combat phase after this phase."
  [/^if (?:he's|she's|it's) attacking, untap (?:him|her|it) and there is an additional combat phase after this phase$/i, (g, m, ctx) => {
    if (!ctx.self.attacking) return;
    ctx.self.tapped = false;
    extraCombat(g);
  }, (m, ctx) => !!ctx.self],
  // Arena of Glory: "If any of that mana is spent on a creature spell, it gains haste until end of turn." (the next creature spell this turn, game.js's move)
  [/^if any of that mana is spent on a creature spell, it gains haste until end of turn$/i, g => { g.hasteMana = g.turn; }],
  // Great Train Heist: "Whenever a creature you control deals combat damage to that player this turn, create a tapped Treasure token." (heistTreasure)
  [/^whenever a creature you control deals combat damage to that player this turn, create a tapped treasure token$/i, g => { g.heistTurn = g.turn; }],
  [/^create .+$/i, (g, m, ctx) => triggerTokens(g, ctx.self || { name: 'Effect' }, m[0], 'effect') !== null, m => TOKEN_TEXT.test(m[0])],
  // Liliana's Reaver: "… and you create a tapped 2/2 black Zombie creature token".
  // Monologue Tax: "you create a Treasure token".
  [/^you (create .+)$/i, (g, m, ctx) => runEffect(g, m[1], ctx).length === 0 || false, (m, ctx) => canRunAll(m[1], ctx)],
  // Mind's Dilation: "that player exiles the top card of their library. If it's a nonland card, you may cast it without paying its mana cost." (see settleIfYouDo)
  [/^cast the top card of that player's library for free if it's a nonland card$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const game = gameOf(g, ctx) || g;
    const iid = o && o.zones.library[0];
    if (!iid) return;
    G.move(o, iid, 'exile');
    const c = o.cards[iid];
    if (G.isLand(c)) return G.log(g, `${nameOfSrc(ctx)}: ${c.name} is a land; it stays exiled.`);
    const mine = takeCard(o, iid, g, 'exile', { defOf: defOfCtx(ctx) });
    mine.freeCast = true;
    mine.xValue = 0;
    G.move(g, mine.iid, 'battlefield', { cast: true });
    if (isOpps(game, g) && mine.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(mine.typeLine))) { runFor(game, g, mine, spellText(mine, defOfCtx(ctx)), 'resolved', null, defOfCtx(ctx)); if (mine.zone === 'battlefield') G.move(g, mine.iid, 'graveyard'); }
    G.log(g, `${nameOfSrc(ctx)}: cast ${mine.name} from the opponent's library for free.`);
  }, (m, ctx) => !!ctx.other],
  // "Create a Treasure token", "create two Food tokens": the artifact tokens every set uses.
  [new RegExp(`^create ${COUNT} (tapped )?(${Object.keys(ARTIFACT_TOKENS).join('|')}) tokens?$`, 'i'), (g, m, ctx) => artifactTokens(g, ctx.self, toNumber(m[1]), m[3], !!m[2])],
  // Farmer Cotton: "create X Food tokens" (the X it was cast with, when runFor hasn't filled it in)
  [new RegExp(`^create x (tapped )?(${Object.keys(ARTIFACT_TOKENS).join('|')}) tokens$`, 'i'), (g, m, ctx) => {
    const n = (ctx.self && ctx.self.xValue) || 0;
    if (n) artifactTokens(g, ctx.self, n, m[2], !!m[1]);
  }],
  // "This creature gets +2/+0 until end of turn", "Ashcoat gains flying until end of turn" (itself).
  [/^(.+?) gets ([+-]\d+)\/([+-]\d+)(?: and gains (.+?))? until end of turn$/i, (g, m, ctx) => {
    pumpBy(ctx.self, Number(m[2]), Number(m[3]));
    const kw = kwWords(m[4]);
    if (kw.length) ctx.self.pump.kw = [...new Set([...(ctx.self.pump.kw || []), ...kw])];
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self) && (!m[4] || kwWords(m[4]).length === kwList(m[4]).length)],
  [/^(.+?) gains (.+?) until end of turn$/i, (g, m, ctx) => {
    ctx.self.pump = { pow: 0, tou: 0, ...ctx.self.pump };
    ctx.self.pump.kw = [...new Set([...(ctx.self.pump.kw || []), ...kwWords(m[2])])];
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self) && kwWords(m[2]).length > 0 && kwWords(m[2]).length === kwList(m[2]).length],
  // "Creatures you control get +1/+1 until end of turn", "Goblins you control gain haste until end of turn".
  [/^.+? you control (?:get [+-]\d+\/[+-]\d+(?: and gain .+?)?|gain .+?) until end of turn$/i, (g, m, ctx) => pumpSentence(g, ctx.self || { name: 'Effect' }, m[0]),
    m => !/\btarget\b/i.test(m[0])],
  [new RegExp(`^mill ${COUNT} cards?$`, 'i'), (g, m) => { G.mill(g, toNumber(m[1])); }],
  // Searching your library: you pick (ctx.search, app.js); Opp and automatic games pick for themselves.
  [/^(?:then )?(?:you may )?search your library .+$/i, (g, m, ctx) => {
    const spec = searchSpec(m[0]);
    const src = (ctx.self && ctx.self.name) || 'Effect';
    if (!ctx.search) return autoSearch(g, spec, src, ctx.defOf || (() => null));
    ctx.search(spec, src);
    return 'pause';
  }, m => !!searchSpec(m[0])],
  // Eldritch Evolution (see settleIfYouDo): the creature card is found with the sacrificed creature's mana value (g.lastSacMv) in mind.
  [/^search your library for a creature card with mana value up to (\d+) more than the sacrificed creature's onto the battlefield and this spell exiled$/i, (g, m, ctx) => {
    // Exiled as it resolves (already in the graveyard when the rest waited for your sacrifice pick).
    const me = ctx.self && ctx.self.iid && g.cards[ctx.self.iid];
    if (me && me.zone === 'graveyard') G.move(g, me.iid, 'exile');
    else if (me) me.castAftermath = true;
    const spec = { n: 1, what: 'creature', to: 'battlefield', tapped: false, rest: null, mvMax: Number(m[1]) + (g.lastSacMv || 0) };
    const src = (ctx.self && ctx.self.name) || 'Effect';
    if (!ctx.search) { autoSearch(g, spec, src, ctx.defOf || (() => null)); return G.shuffle(g); }
    ctx.search(spec, src);
    return 'pause';
  }],
  [/^(?:then )?shuffle$/i, g => G.shuffle(g)],
  [new RegExp(`^(scry|surveil) ${COUNT}$`, 'i'), (g, m, ctx) => {
    const kind = m[1].toLowerCase();
    const src = (ctx.self && ctx.self.name) || 'Effect';
    if (kind === 'scry') { const plus = permanents(g).filter(w => oracleLines(w, ctx.defOf || (() => null)).some(l => NEAR.SCRY_PLUS_ONE.test(l))).length; if (plus) m = [m[0], m[1], String(toNumber(m[2]) + plus)]; } // Kenessos
    if (kind === 'scry' && permanents(g).some(w => oracleLines(w, ctx.defOf || (() => null)).some(l => NEAR.ELIGETH.test(l)))) { G.drawCards(g, toNumber(m[2]), isOpps(gameOf(g, ctx) || g, g)); return; } // Eligeth
    const n = toNumber(m[2]) + (kind === 'surveil' ? permanents(g).flatMap(w => oracleLines(w, ctx.defOf || (() => null)).map(l => NEAR.ENHANCED_SURVEIL.exec(l))).filter(Boolean).reduce((k, x) => k + (toNumber(x[1]) || 0), 0) : 0); // Enhanced Surveillance
    if (!ctx.scry) return autoScry(g, n, kind, src, ctx.defOf || (() => null));
    ctx.scry(n, kind, src);
    return 'pause';
  }],
  [/^untap (.+)$/i, (g, m, ctx) => { ctx.self.tapped = false; ctx.self.tappedFor = null; }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Limits on when an ability can be used: you keep to them; nothing to do.
  [/^activate (?:this ability )?only (?:as a sorcery|once each turn|during your turn|during your upkeep|any time you could cast a sorcery)(?: and only if .+)?$/i, () => {}],
  // Throne of Eldraine: "Spend only mana of the chosen color to activate this ability." (not checked: auto-tap pays with what it finds)
  [/^spend only mana of the chosen colou?r to activate this ability$/i, () => {}],
  // Syr Konrad's "deals 1 damage to each opponent" (damage, so Massacre Girl, Most Wanted sees it).
  [/^.+? deals (\w+) damage to each opponent$/i, (g, m, ctx) => { if (toNumber(m[1]) > 0) ctx.hitOpps(toNumber(m[1]), true); }, (m, ctx) => !!ctx.hitOpps && toNumber(m[1]) != null], // 0: Crystal with a colorless spell
  // Agent of the Fates: "each opponent sacrifices a creature of their choice".
  [new RegExp(`^each opponent sacrifices ${COUNT} (.+?) of their choice$`, 'i'), (g, m, ctx) => ctx.oppsSacrifice(toNumber(m[1]), singular(m[2])), (m, ctx) => !!ctx.oppsSacrifice],
  // Unstoppable Slasher: "they lose half their life, rounded up" (the player it hit).
  [/^(?:they|that player) loses? half (?:their|his or her) life, rounded up$/i, (g, m, ctx) => ctx.loseHalf(), (m, ctx) => !!ctx.loseHalf],
  // Drana: "put a +1/+1 counter on each attacking creature you control".
  [new RegExp(`^put ${COUNT} ([\\w+/-]+) counters? on each attacking creature you control$`, 'i'), (g, m) => {
    const who = creatures(g, c => c.attacking);
    who.forEach(c => G.counter(g, c.iid, m[2].toLowerCase(), toNumber(m[1]), { effect: true }));
    G.log(g, `${m[1]} ${m[2]} counter${toNumber(m[1]) === 1 ? '' : 's'} on each attacking creature (${who.length}).`);
  }],
  // Massacre Girl: "each other creature gets -1/-1 until end of turn", "each creature other than Massacre Girl gets …".
  [/^each (other )?creatures?(?: other than (.+?))? gets? ([+-]\d+)\/([+-]\d+) until end of turn$/i, (g, m, ctx) => {
    const skip = c => (m[1] || (m[2] && isSelf(m[2], ctx.self || {}))) && ctx.self && c.iid === ctx.self.iid && c.name === ctx.self.name;
    const hit = [g, ctx.other].filter(t => t && t.zones).flatMap(t => creatures(t).filter(c => !skip(c)));
    hit.forEach(c => pumpBy(c, Number(m[3]), Number(m[4])));
    G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: ${hit.length} creature${hit.length === 1 ? '' : 's'} get ${m[3]}/${m[4]} until end of turn.`);
  }],
  // Massacre Girl: "Whenever a creature dies this turn, …" lasts until the turn ends (afterDeath runs it).
  [/^whenever a creature dies this turn, (.+)$/i, (g, m, ctx) => {
    g.delayed = [...(g.delayed || []), { on: 'dies', effect: m[1], src: ctx.self ? ctx.self.iid : null, name: ctx.self ? ctx.self.name : 'Effect' }];
  }],
  // The Sibsig Ceremony: "destroy that creature" (the one that entered).
  [/^destroy (?:that creature|it|this creature)$/i, (g, m, ctx) => {
    const c = ctx.self;
    if (c.zone !== 'battlefield') return;
    if (stats(c, c.bot || (ctx.defOf || (() => null))(c.id)).kw.has('indestructible')) return G.log(g, `${c.name} is indestructible.`);
    G.move(g, c.iid, c.commander ? 'command' : 'graveyard');
  }, (m, ctx) => !!ctx.self && !!ctx.self.iid],
  // Blot Out: the opponent exiles their creature or planeswalker with the greatest mana value.
  [/^target opponent exiles an? (.+?) they control with the greatest mana value among .+? they control$/i, (g, m, ctx) => ctx.oppsExileGreatest(m[1]), (m, ctx) => !!ctx.oppsExileGreatest],
  // Bojuka Bog, Boggart Trawler: the opponent's graveyard (the one worth exiling).
  [/^exile target (?:player|opponent)'s graveyard$/i, (g, m, ctx) => ctx.exileGrave(), (m, ctx) => !!ctx.exileGrave],
  // Appetite for Brains: "Target opponent reveals their hand. You choose a card from it with mana value 4 or greater and exile that card."
  [/^target opponent reveals (?:their|his or her) hand$/i, () => {}, (m, ctx) => !!ctx.oppsHandPick],
  [/^you choose an? (?:(nonland|creature|noncreature|nonland, noncreature|instant or sorcery) )?card from it(?: with mana value (\d+) or greater)? and (exile|discard)s? that card$/i,
    (g, m, ctx) => ctx.oppsHandPick({ what: m[1] || '', mv: Number(m[2] || 0), to: m[3].toLowerCase() === 'exile' ? 'exile' : 'graveyard' }), (m, ctx) => !!ctx.oppsHandPick],
  // Baleful Mastery: its other cost is picked when you cast it (app.js); an opponent draws if it was.
  [/^you may pay ((?:\{[^}]+\})+) rather than pay this spell's mana cost$/i, () => {}],
  [/^if the ((?:\{[^}]+\})+) cost was paid, an opponent draws (\w+) cards?$/i, (g, m, ctx) => { if (ctx.self && ctx.self.altPaid) ctx.oppsDraw(toNumber(m[2])); }, (m, ctx) => !!ctx.oppsDraw],
  // Junji: "Each opponent discards two cards and loses 2 life."
  [new RegExp(`^each opponent discards ${COUNT} cards?(?: and loses ${COUNT} life)?$`, 'i'), (g, m, ctx) => {
    ctx.oppsDiscard(toNumber(m[1]));
    if (m[2]) ctx.hitOpps(toNumber(m[2]));
  }, (m, ctx) => !!ctx.oppsDiscard && (!m[2] || !!ctx.hitOpps)],
  // Ob Nixilis, the Fallen: "have target player lose 3 life".
  [new RegExp(`^have target (?:player|opponent) lose ${COUNT} life$`, 'i'), (g, m, ctx) => (ctx.hitTarget || ctx.hitOpps)(toNumber(m[1])), (m, ctx) => !!(ctx.hitTarget || ctx.hitOpps)],
  // Syr Konrad: "Each player mills a card."
  [/^each player mills (a|an|\w+) cards?$/i, (g, m, ctx) => { // Breach the Multiverse: "ten"
    G.mill(g, toNumber(m[1]));
    if (ctx.other && ctx.other.zones) G.mill(ctx.other, toNumber(m[1]));
    else if (ctx.othersMill) ctx.othersMill(toNumber(m[1]));
  }],
  // The Immortal Sun: "At the beginning of your draw step, draw an additional card."
  [/^draw an additional card$/i, g => { G.drawCards(g, 1); }],
  // Ugin, Eye of the Storms' "0: Add {C}{C}{C}." (a loyalty ability, so not tapping for mana).
  [/^add ((?:\{[WUBRGC]\})+)$/i, (g, m) => { m[1].toUpperCase().match(/[WUBRGC]/g).forEach(k => { g.mana[k] = (g.mana[k] || 0) + 1; }); }],
  // Ugin, the Spirit Dragon's −X: "Exile each permanent with mana value X or less that's one or more colors." (X filled in when you activate it)
  [/^exile each (nonland )?permanent with mana value (\d+) or less that's one or more colors$/i, (g, m, ctx) => {
    const gone = [];
    for (const t of [g, ctx.other].filter(x => x && x.zones)) {
      for (const c of permanents(t)) {
        const card = c.bot || (ctx.defOf || (() => null))(c.id) || {};
        if (!colorsOf(card).length || (card.cmc || 0) > Number(m[2]) || (m[1] && G.isLand(c))) continue;
        G.move(t, c.iid, c.commander ? 'command' : 'exile');
        gone.push(c.name);
      }
    }
    G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: exiled ${gone.length ? andList(gone) : 'nothing'}.`);
  }],
  // Ugin, Eye of the Storms' −11: the cards it exiled can be cast for free this turn (app.js offers it from exile).
  [/^until end of turn, you may cast those cards without paying their mana costs$/i, g => {
    (g.lastSearched || []).forEach(iid => { if (g.cards[iid] && g.cards[iid].zone === 'exile') g.cards[iid].playable = { free: true }; });
  }],
  // Reno and Rude: "exile the top card of that player's library", then "you may sacrifice another
  // creature or artifact to play the exiled card this turn" (see settleIfYouDo).
  [/^exile the top card of that player's library$/i, (g, m, ctx) => ctx.exileTop(ctx.self), (m, ctx) => !!ctx.exileTop],
  [/^you may sacrifice another (.+?) to play the exiled card this turn$/i, (g, m, ctx) => ctx.sacToPlay(m[1], ctx.self), (m, ctx) => !!ctx.sacToPlay],
  // "Choose one —" on a trigger (Retreat to Hagra, Junji): you tick the mode (ctx.chooseModes,
  // app.js); Opp and automatic games pick one themselves.
  // Read ahead: the chapter you picked as the Saga entered (enterEffects).
  [/^start at chapter ([IVX]+)$/i, (g, m, ctx) => { loreUp(gameOf(g, ctx) || g, g, ctx.self, ctx.defOf || (() => null), ctx, ROMAN.indexOf(m[1].toUpperCase())); }, (m, ctx) => !!ctx.self && ROMAN.includes(m[1].toUpperCase())],
  // Parapet Thrasher: "choose one that hasn't been chosen this turn —" (self.modesUsed, cleared at end of turn).
  // Kimoyo Beads: "choose one that hasn't been chosen —" (ever, while it stays: self.modesEver). A mode's name ("AV Bead — ") only names it.
  // Hullbreaker Horror: "choose up to one —"; Rankle: "choose any number —" (all of them)
  [/^choose (one|two|three|one or both|one or more|up to one|any number)( that hasn't been chosen( this turn)?)?\s*[—-]?$/i, (g, m, ctx) => {
    const key = m[3] ? 'modesUsed' : 'modesEver';
    const used = (m[2] && ctx.self[key]) || [];
    const modes = oracleLines(ctx.self, ctx.defOf).filter(l => /^•/.test(l)).map(l => l.replace(/^•\s*/, '').replace(/^[A-Z][A-Za-z'’ -]{1,40}? — /, '')).filter(l => !used.includes(l));
    if (!modes.length) return G.log(g, `${ctx.self.name}: every mode has been chosen${m[3] ? ' this turn' : ''}.`);
    const pick = /both|more|any/i.test(m[1]) ? modes.length : /up to one/i.test(m[1]) ? 1 : toNumber(m[1]) || 1;
    if (ctx.chooseModes) { ctx.chooseModes(modes, pick, ctx.self, m[2] ? key : false); return 'pause'; }
    const chosen = autoModes(g, modes, pick, ctx);
    if (m[2]) ctx.self[key] = [...used, ...chosen];
    for (const mode of chosen) runEffect(g, mode, ctx);
    G.log(g, `${ctx.self.name}: chose "${chosen.join('" and "')}".`);
  }, (m, ctx) => !!ctx.self && !!ctx.defOf],
  // Huatli, Last March of the Ents: "equal to the greatest toughness among creatures you control".
  // Return of the Wildspeaker: "… among non-Human creatures you control".
  [/^(?:you )?(gain life|draw cards) equal to the greatest (power|toughness) among (.*?)creatures you control$/i, (g, m, ctx) => {
    const n = Math.max(0, ...creatures(g, c => !m[3].trim() || isA(c, m[3].trim())).map(c => { const st = stats(c, c.bot || (ctx.defOf || (() => null))(c.id)); return /power/i.test(m[2]) ? st.pow : st.tou; }));
    if (/life/i.test(m[1])) g.life += n;
    else G.drawCards(g, n);
    G.log(g, `${/life/i.test(m[1]) ? 'Gained' : 'Drew'} ${n} (the greatest ${m[2].toLowerCase()} among your creatures).`);
  }],
  // The Battle of Bywater: "Then create a Food token for each creature you control."
  [new RegExp(`^(?:then )?create an? (${Object.keys(ARTIFACT_TOKENS).join('|')}) token for each (.+?) you control$`, 'i'), (g, m, ctx) => {
    const n = permanents(g).filter(c => isA(c, m[2])).length;
    if (n) artifactTokens(g, ctx.self, n, m[1]);
  }],
  // Towering Titan: "All creatures gain trample until end of turn."
  // Mole Module (see settleIfYouDo): the priciest permanent card of the ones milled.
  [/^mill (\w+) cards to put the best (\w+) card milled onto the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    ids.forEach(iid => G.move(g, iid, 'graveyard'));
    const fits = c => (/^permanent$/i.test(m[2]) ? !/\b(instant|sorcery)\b/i.test(front(c.typeLine)) : isA(c, m[2]));
    const pick = ids.map(iid => g.cards[iid]).filter(c => c && c.zone === 'graveyard' && fits(c) && !G.isAura(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (pick) G.move(g, pick.iid, 'battlefield', { put: true });
    G.log(g, `${nameOfSrc(ctx)}: milled ${ids.length}${pick ? `; ${pick.name} onto the battlefield` : ''}.`);
  }],
  // Special Move, Foot Toss (see settleIfYouDo): your most powerful creature, at the best target (ctx.target), then it's sacrificed.
  [/^your best creature deals damage equal to its power to any target and is sacrificed$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const me = creatures(g).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0];
    if (!me) return G.log(g, `${nameOfSrc(ctx)}: no creature to throw.`);
    const n = Math.max(0, hitOf(stats(me, factsOf(me, defOf))));
    ctx.target({ action: 'damage', n, what: 'any', srcIid: me.iid }, `${me.name} deals ${n} damage to any target`, me);
    if (me.zone === 'battlefield') G.move(g, me.iid, me.commander ? 'command' : 'graveyard');
  }, (m, ctx) => !!ctx.target],
  [/^nothing for other opponents$/i, () => {}],
  // Dazzling Sphinx, Chaos Wand (see settleIfYouDo): the instant or sorcery is cast for you (it goes to its owner's graveyard after).
  [/^the opponent exiles until an instant or sorcery card you cast for free, the rest on the bottom$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return;
    const seen = [];
    let hit = null;
    for (const iid of [...o.zones.library]) {
      G.move(o, iid, 'exile');
      if (/\b(instant|sorcery)\b/i.test(front(o.cards[iid].typeLine || ''))) { hit = o.cards[iid]; break; }
      seen.push(iid);
    }
    G.shuffleArray(seen).forEach(iid => G.move(o, iid, 'library', { bottom: true }));
    // Cast as yours (X is 0); it goes back to its owner's graveyard as it leaves (sendHome).
    if (hit) castFree(g, takeCard(o, hit.iid, g, 'exile', { defOf }), ctx, defOf);
    if (!hit) G.log(g, `${nameOfSrc(ctx)}: no instant or sorcery card in the opponent's library.`);
  }],
  // Marvo: "you may cast a spell from your hand with mana value 8 or less without paying its mana cost" (the priciest one)
  [/^you may cast a spell from your hand with mana value (\d+) or less without paying its mana cost$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pick = g.zones.hand.map(iid => g.cards[iid]).filter(c => c && !G.isLand(c) && cmcOfInst(c, defOf) <= Number(m[1])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (pick) castFree(g, pick, ctx, defOf); else G.log(g, `${nameOfSrc(ctx)}: no spell in hand to cast.`);
  }],
  // Clash (Marvo): each player reveals their top card; the higher mana value wins (yours "whenever you win a clash" go off). Lands go to the bottom.
  [/^clash with (?:defending player|target opponent|an opponent)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx) || g;
    const o = otherOf(g, ctx);
    const mine = g.cards[g.zones.library[0]];
    const theirs = o && o.cards[o.zones.library[0]];
    const won = !!mine && cmcOfInst(mine, defOf) > (theirs ? cmcOfInst(theirs, defOf) : -1);
    G.log(g, `${nameOfSrc(ctx)}: clash: ${mine ? mine.name : 'nothing'} against ${theirs ? theirs.name : 'nothing'}; ${won ? 'won' : 'lost'}.`);
    g.clashWon = won; // "If you win, …
    [[g, mine], [o, theirs]].forEach(([t, c]) => { if (t && c && G.isLand(c)) G.move(t, c.iid, 'library', { bottom: true }); });
    if (!won) return;
    for (const w of permanents(g)) {
      const k = oracleLines(w, defOf).map(l => /^whenever you win a clash, (?:you may )?(.+)$/i.exec(l)).find(Boolean);
      if (k) runFor(game, g, w, k[1], 'won a clash', isOpps(game, g) ? null : ctx, defOf);
    }
  }],
  // Breach the Multiverse (see settleIfYouDo)
  [/^put the best creature or planeswalker card from each graveyard onto the battlefield under your control$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const pick = bestOf(t.zones.graveyard.map(iid => t.cards[iid]).filter(c => c && (G.isCreature(c) || /\bplaneswalker\b/i.test(front(c.typeLine || '')))), defOf);
      if (!pick) continue;
      const mine = t === g ? pick : takeCard(t, pick.iid, g, 'exile', { defOf });
      G.move(g, mine.iid, 'battlefield', { put: true });
      G.log(g, `${nameOfSrc(ctx)}: ${mine.name} onto the battlefield under ${isOpps(gameOf(g, ctx) || g, g) ? "Opp's" : 'your'} control.`);
    }
  }],
  // Grimoire of the Dead: "Put all creature cards from all graveyards onto the battlefield under your control. They're black Zombies in addition
  // to their other colors and types." (settleScd joins them)
  [/^put all creature cards from all graveyards onto the battlefield under your control( as black zombies)?$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const names = [];
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      for (const iid of t.zones.graveyard.filter(i => t.cards[i] && G.isCreature(t.cards[i]))) {
        const mine = t === g ? t.cards[iid] : takeCard(t, iid, g, 'exile', { defOf });
        G.move(g, mine.iid, 'battlefield', { put: true });
        if (m[1]) { mine.extraTypes = [...new Set([...(mine.extraTypes || []), 'zombie'])]; mine.tokenColors = [...new Set([...colorsOfInst(mine, defOf).filter(k => k !== 'C'), 'B'])]; }
        names.push(mine.name);
      }
    }
    G.log(g, `${nameOfSrc(ctx)}: ${names.length ? andList(names) : 'no creature cards'} onto the battlefield${m[1] ? ' as black Zombies' : ''}.`);
  }],
  // Thief of Sanity (see settleIfYouDo): yours to cast while it stays exiled, with any mana.
  [/^steal the best of the top (\w+) cards of the opponent's library with the rest into their graveyard$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return;
    const top = o.zones.library.slice(0, toNumber(m[1]) || 0).map(iid => o.cards[iid]);
    const pick = top.filter(c => !G.isLand(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0] || top[0];
    top.filter(c => c !== pick).forEach(c => G.move(o, c.iid, 'graveyard'));
    if (!pick) return;
    const mine = takeCard(o, pick.iid, g, 'exile', { defOf });
    mine.playable = { forever: true, anyMana: true };
    G.log(g, `${nameOfSrc(ctx)}: exiled ${mine.name} to cast later.`);
  }],
  // Planeswalker's Mischief (see settleIfYouDo)
  [/^cast a random instant or sorcery card from the opponent's hand for free$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o || !o.zones.hand.length) return G.log(g, `${nameOfSrc(ctx)}: the opponent has no cards in hand.`);
    const c = o.cards[o.zones.hand[G.randomInt(o.zones.hand.length)]];
    if (!/\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))) return G.log(g, `${nameOfSrc(ctx)}: revealed ${c.name}, not an instant or sorcery.`);
    castFree(g, takeCard(o, c.iid, g, 'exile', { defOf: defOfCtx(ctx) }), ctx, defOfCtx(ctx));
  }],
  // Master of Predicaments (see settleIfYouDo): your priciest spell; they guess at random.
  [/^the opponent guesses about a card in your hand at (\d+), cast free if wrong$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => x && !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no spell in hand.`);
    const big = cmcOfInst(c, defOf) > Number(m[1]);
    const guess = G.randomInt(2) === 1;
    G.log(g, `${nameOfSrc(ctx)}: the opponent guessed ${guess ? 'greater' : 'not greater'} than ${m[1]} — ${guess === big ? 'right' : 'wrong'}.`);
    if (guess !== big) castFree(g, c, ctx, defOf);
  }],
  // Yennett (see settleIfYouDo)
  [/^cast your top card for free if its mana value is odd, otherwise draw a card$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.cards[g.zones.library[0]];
    if (c && !G.isLand(c) && cmcOfInst(c, defOf) % 2 === 1) return castFree(g, c, ctx, defOf);
    G.log(g, `${nameOfSrc(ctx)}: revealed ${c ? c.name : 'nothing'}; drew a card.`);
    G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
  }],
  // Vesuvan Drifter (see settleIfYouDo): itself again at end of turn (copyUntil, like Cursed Mirror).
  [/^become a copy of your top card if it's a better creature until end of turn with (\w+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    const c = g.cards[g.zones.library[0]];
    if (!me || me.zone !== 'battlefield' || !c || !G.isCreature(c) || value(stats(c, factsOf(c, defOf))) <= value(stats(me, factsOf(me, defOf)))) return;
    if (!me.original) me.original = { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null };
    me.id = c.id;
    me.name = c.name;
    me.typeLine = front(c.typeLine);
    me.extraKw = [m[1].toLowerCase()];
    me.copyUntil = g.turn;
    if (me.bot) me.bot = facts(defOf(c.id) || { typeLine: me.typeLine });
    G.log(g, `${me.original.name} is a copy of ${c.name} until end of turn, with ${m[1]}.`);
  }, (m, ctx) => !!ctx.self],
  // Jeskai Infiltrator (see settleIfYouDo): both face down as 2/2s.
  [/^manifest this creature with the top card of your library$/i, (g, m, ctx) => {
    const me = ctx.self;
    const ids = [me && me.zone === 'battlefield' ? me.iid : null, g.zones.library[0]].filter(Boolean);
    ids.forEach(iid => { if (g.cards[iid].zone === 'battlefield') G.move(g, iid, 'exile'); G.move(g, iid, 'battlefield', { put: true, faceDown: true }); });
    G.log(g, `${nameOfSrc(ctx)}: manifested ${ids.length} card${ids.length === 1 ? '' : 's'}.`);
  }, (m, ctx) => !!ctx.self],
  // Oubliette (see settleIfYouDo): phased out (heldBy keeps it there; refreshGrants brings it back tapped once Oubliette is gone).
  [/^the opponent's best creature phases out while this enchantment stays$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const c = o && bestOf(creatures(o, x => !x.faceDown), defOfCtx(ctx));
    if (!c || !ctx.self) return G.log(g, `${nameOfSrc(ctx)}: no creature to phase out.`);
    c.phasedOut = true;
    c.heldBy = { who: roleOf(g), iid: ctx.self.iid };
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} phased out.`);
  }, (m, ctx) => !!ctx.self],
  // Fatespinner (see settleIfYouDo): the player whose upkeep it is.
  [/^that player skips their combat this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (o) { o.skipCombatTurn = o.turn; G.log(g, `${nameOfSrc(ctx)}: the opponent skips combat this turn.`); }
  }],
  // Time Stop (see settleIfYouDo)
  [/^end the turn here$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (o && g.offTurn) { g.combatFog = { turn: o.turn, name: nameOfSrc(ctx) }; o.skipCombatTurn = o.turn; }
    G.log(g, `${nameOfSrc(ctx)}: the turn ends (no more combat damage this turn).`);
  }],
  // Aminatou −6 (see settleIfYouDo)
  [/^trade all nonland permanents but this with the opponent$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return;
    const mine = permanents(g).filter(c => !G.isLand(c) && c !== ctx.self).map(c => c.iid);
    const theirs = permanents(o).filter(c => !G.isLand(c)).map(c => c.iid);
    mine.forEach(iid => gainControl(g, iid, o, defOf));
    theirs.forEach(iid => gainControl(o, iid, g, defOf));
    G.log(g, `${nameOfSrc(ctx)}: the players traded ${mine.length} and ${theirs.length} nonland permanents.`);
  }],
  // Approach of the Second Sun (see settleIfYouDo): g.approachCast counts the ones cast from hand that resolved.
  [/^win with the second approach, else seventh from the top with (\d+) life$/i, (g, m, ctx) => {
    const me = ctx.self;
    const game = gameOf(g, ctx);
    const fromHand = !!me && me.castFrom === 'hand';
    if (fromHand && (g.approachCast || 0) >= 1 && game) {
      addLife(game, isOpps(game, g) ? 'you' : 'opp', -9999);
      return G.log(g, `${nameOfSrc(ctx)}: the second one — ${isOpps(game, g) ? 'Opp wins' : 'you win'} the game.`);
    }
    if (fromHand) g.approachCast = (g.approachCast || 0) + 1;
    if (me && me.zone !== 'library') G.move(g, me.iid, 'library', { index: Math.min(6, g.zones.library.length) });
    if (game) addLife(game, isOpps(game, g) ? 'opp' : 'you', Number(m[1])); else g.life += Number(m[1]);
  }, (m, ctx) => !!ctx.self],
  // Skyclave Relic: "create two tapped tokens that are copies of this artifact"
  [/^create (\w+) (tapped )?tokens that are copies of this (?:artifact|creature|permanent)$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || me.zone !== 'battlefield') return;
    const before = new Set(g.zones.battlefield);
    G.copyAsToken(g, me.iid, { n: toNumber(m[1]) || 1 });
    if (m[2]) g.zones.battlefield.filter(iid => !before.has(iid)).forEach(iid => { g.cards[iid].tapped = true; });
  }, (m, ctx) => !!ctx.self],
  // Toxrill: "put a slime counter on each creature you don't control"
  [/^put an? ([\w+/-]+) counter on each creature you don't control$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    (o ? creatures(o) : []).forEach(c => G.counter(o, c.iid, m[1].toLowerCase(), 1, { effect: true }));
  }],
  // Enigma Sphinx: "put it into your library third from the top"
  [/^put it into your library (second|third|fourth|fifth) from the top$/i, (g, m, ctx) => {
    const c = ctx.dead || ctx.self;
    if (c && g.cards[c.iid] && c.zone === 'graveyard') G.move(g, c.iid, 'library', { index: Math.min(ORDINALS[m[1].toLowerCase()] - 1, g.zones.library.length) });
  }],
  // Aerial Extortionist: "For as long as that card remains exiled, its owner may cast it." (the card it exiled: g.lastTarget)
  [/^for as long as that card remains exiled, its owner may cast it$/i, g => {
    const t = g.lastTarget;
    const c = t && t.s && t.s.cards[t.iid];
    if (c && c.zone === 'exile') c.playable = { forever: true };
  }],
  // Ponder, Sensei's Divining Top, Soothsaying (see settleIfYouDo): lands on top while you're short of them, otherwise the cheapest spells.
  [/^arrange the top (\w+) cards of your library$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = toNumber(m[1]) || 0;
    const top = g.zones.library.slice(0, n);
    const needLand = g.zones.hand.filter(iid => G.isLand(g.cards[iid])).length < 2;
    const rank = iid => { const c = g.cards[iid]; return G.isLand(c) ? (needLand ? -1 : 99) : cmcOfInst(c, defOf); };
    const order = [...top].sort((a, b) => rank(a) - rank(b));
    g.zones.library.splice(0, top.length, ...order);
    G.log(g, `${nameOfSrc(ctx)}: arranged the top ${top.length} card${top.length === 1 ? '' : 's'}.`);
  }],
  [/^shuffle your library if they're all lands$/i, (g, m, ctx) => {
    const top = g.zones.library.slice(0, 3);
    if (top.length && top.every(iid => G.isLand(g.cards[iid]))) { G.shuffle(g); G.log(g, `${nameOfSrc(ctx)}: shuffled.`); }
  }],
  [/^shuffle your library$/i, g => G.shuffle(g)],
  // Extinction Event (see settleIfYouDo)
  [/^exile each creature with odd or even mana value, the better for you$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    const odd = c => cmcOfInst(c, defOf) % 2 === 1;
    const worth = (t, want) => (t && t.zones ? creatures(t, c => odd(c) === want).reduce((k, c) => k + value(stats(c, factsOf(c, defOf))), 0) : 0);
    const pick = worth(o, true) - worth(g, true) >= worth(o, false) - worth(g, false);
    let n = 0;
    [g, o].filter(t => t && t.zones).forEach(t => creatures(t, c => odd(c) === pick).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'exile'); n++; }));
    G.log(g, `${nameOfSrc(ctx)}: chose ${pick ? 'odd' : 'even'}; exiled ${n} creature${n === 1 ? '' : 's'}.`);
  }],
  // Sensei's Divining Top: "put this artifact on top of its owner's library"
  [/^put this (\w+) on top of its owner's library$/i, (g, m, ctx) => { if (ctx.self && ctx.self.zone === 'battlefield') G.move(g, ctx.self.iid, 'library', { index: 0 }); }, (m, ctx) => !!ctx.self],
  // Fractured Identity: "Each player other than its controller creates a token that's a copy of it." (the card it exiled: g.lastTarget)
  [/^each player other than its controller creates a token that's a copy of it$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s && t.s.cards[t.iid];
    if (!c) return;
    const to = t.s === g ? otherOf(g, ctx) : g;
    if (!to || !to.zones) return;
    const tok = G.createToken(to, { id: c.id, name: c.name, typeLine: c.typeLine, custom: !!c.custom, pt: c.custom && c.custom.pt, text: c.custom && c.custom.text, producedMana: c.produces, mana: c.mana || null, loyalty: c.loyalty }, { quiet: true });
    if (isOpps(gameOf(g, ctx) || g, to)) tok.bot = c.bot || facts(defOfCtx(ctx)(c.id) || { typeLine: c.typeLine });
    else delete tok.bot;
    G.log(to, `${nameOfSrc(ctx)}: a token copy of ${c.name}.`);
  }],
  // Smuggler's Share: "draw a card for each opponent who drew two or more cards this turn, then create a Treasure token for each opponent who
  // had two or more lands enter the battlefield under their control this turn"
  [/^draw a card for each opponent who drew two or more cards this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (o && o.drawTurn === o.turn && (o.drawCount || 0) >= 2) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
  }],
  [/^create an? (\w+) token for each opponent who had two or more lands enter the battlefield under their control this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (o && permanents(o).filter(c => G.isLand(c) && c.enteredTurn === o.turn).length >= 2) artifactTokens(g, ctx.self, 1, m[1]);
  }],
  // Myriad Landscape (see settleIfYouDo): the basic land type you have the most of in your library.
  [/^search for up to (\w+) basic lands of one type onto the battlefield tapped$/i, (g, m, ctx) => {
    const basics = g.zones.library.filter(iid => /\bbasic\b/i.test(g.cards[iid].typeLine || '') && G.isLand(g.cards[iid]));
    const kind = iid => (/(plains|island|swamp|mountain|forest)/i.exec(g.cards[iid].typeLine || '') || [])[1];
    const by = {};
    basics.forEach(iid => { const k = kind(iid); if (k) (by[k] = by[k] || []).push(iid); });
    const best = Object.values(by).sort((a, b) => b.length - a.length)[0] || [];
    const picks = best.slice(0, toNumber(m[1]) || 0);
    picks.forEach(iid => { G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; });
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: ${picks.length ? andList(picks.map(iid => g.cards[iid].name)) : 'nothing'} onto the battlefield tapped.`);
  }],
  // Profane Transfusion (see settleIfYouDo)
  [/^exchange life totals with the opponent when it helps, with an x\/x (\w+) artifact creature token for the difference$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game) return;
    const me = isOpps(game, g) ? 'opp' : 'you';
    const mine = me === 'you' ? game.life : game.oppLife;
    const theirs = me === 'you' ? game.oppLife : game.life;
    const diff = Math.abs(mine - theirs);
    if (theirs > mine) { addLife(game, me, theirs - mine); addLife(game, me === 'you' ? 'opp' : 'you', mine - theirs); G.log(g, `${nameOfSrc(ctx)}: life totals exchanged.`); }
    const name = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
    const tok = G.createToken(g, { custom: true, name, typeLine: `Token Artifact Creature — ${name}`, pt: `${diff}/${diff}`, text: '' }, { quiet: true });
    if (me === 'opp') tok.bot = facts({ typeLine: tok.typeLine, oracle: '', power: String(diff), toughness: String(diff) });
    G.log(g, `${nameOfSrc(ctx)}: a ${diff}/${diff} ${name} token.`);
  }],
  // Leadership Vacuum (see settleIfYouDo)
  [/^return the opponent's commanders to the command zone$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    (o ? permanents(o).filter(c => c.commander) : []).forEach(c => { G.move(o, c.iid, 'command'); G.log(g, `${nameOfSrc(ctx)}: ${c.name} returned to the command zone.`); });
  }],
  // Command Beacon: "Put your commander into your hand from the command zone."
  [/^put your commander into your hand from the command zone$/i, (g, m, ctx) => {
    const c = g.zones.command.map(iid => g.cards[iid]).find(x => x && x.commander);
    if (c) { G.move(g, c.iid, 'hand'); G.log(g, `${nameOfSrc(ctx)}: ${c.name} went to your hand.`); }
  }],
  // Continue? (see settleIfYouDo): the priciest ones (died: diedStamp).
  [/^return up to (\w+) creature cards that died this turn from your graveyard to the battlefield$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    const defOf = defOfCtx(ctx);
    const back = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c && G.isCreature(c) && c.diedStamp === turnStamp(game))
      .sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, toNumber(m[1]) || 0);
    back.forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
    G.log(g, `${nameOfSrc(ctx)}: returned ${back.length ? andList(back.map(c => c.name)) : 'nothing'} to the battlefield.`);
  }],
  // Together Forever (see settleIfYouDo; died moves it to the hand)
  [/^your best creature with a counter on it goes back to your hand if it dies this turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => Object.values(x.counters || {}).some(v => v > 0)).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature with a counter on it.`);
    c.handIfDies = true;
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} returns to your hand if it dies this turn.`);
  }],
  // Irma, Part-Time Mutant (see settleIfYouDo): she's that creature now, but keeps her name and this ability (keepLines; she's herself again
  // once she leaves the battlefield).
  [/^become a copy of your best other creature, keeping this name and ability$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    if (!me || me.zone !== 'battlefield') return;
    const pick = creatures(g, c => c !== me && !c.faceDown).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!pick) return G.log(g, `${me.name}: no other creature to copy.`);
    // (Aurora Shifter keeps its energy ability too)
    const keep = me.keepLines || oracleLines(me, defOf).filter(l => /becomes a copy of (?:up to one other|another) target creature you control|^whenever this creature deals combat damage to a player, you get that many \{E\}/i.test(l));
    if (!me.original) me.original = { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null };
    me.id = pick.id;
    me.typeLine = front(pick.typeLine);
    me.copiedName = pick.name;
    me.keepLines = keep;
    if (me.bot) me.bot = facts(defOf(pick.id) || { typeLine: me.typeLine });
    G.log(g, `${me.name} became a copy of ${pick.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Double Jump: "Until end of turn, it has base power and toughness 5/5." (the creature it targeted: g.lastTarget)
  [/^until end of turn, it has base power and toughness (\d+)\/(\d+)$/i, (g, m) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (!c || c.zone !== 'battlefield') return;
    c.becomes = { pt: `${m[1]}/${m[2]}`, types: [], kw: [] };
    G.log(g, `${c.name} has base power and toughness ${m[1]}/${m[2]} until end of turn.`);
  }],
  // Level Up: "When this Aura enters, put a +1/+1 counter on enchanted creature." (the creature it's on, once attached)
  [/^put an? ([\w+/-]+) counter on enchanted creature$/i, (g, m, ctx) => {
    const me = ctx.self;
    const host = me && me.attachedTo && g.cards[me.attachedTo];
    const theirs = me && me.enchanting && otherOf(g, ctx);
    const c = host || (theirs && theirs.cards[me.enchanting.iid]);
    if (!c || c.zone !== 'battlefield') { me.onAttachCounter = m[1].toLowerCase(); return; } // you attach it after it enters (spellTargeted)
    G.counter(host ? g : theirs, c.iid, m[1].toLowerCase(), 1, { effect: true });
  }, (m, ctx) => !!ctx.self],
  // High Score: "draw a card if you control a creature with the greatest power among creatures on the battlefield" (or tied)
  [/^draw a card if you control a creature with the greatest power among creatures on the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = t => Math.max(-99, ...creatures(t).map(c => stats(c, factsOf(c, defOf)).pow));
    const o = otherOf(g, ctx);
    if (creatures(g).length && top(g) >= (o ? top(o) : -99)) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
  }],
  // Swift Demise (see settleIfYouDo): the creatures with damage marked this turn (damageTaken).
  [/^destroy each creature you don't control that was dealt damage this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const list = o ? creatures(o, c => (c.damageTaken || 0) > 0 && !stats(c, factsOf(c, defOfCtx(ctx))).kw.has('indestructible')) : [];
    list.forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${list.length ? andList(list.map(c => c.name)) : 'nothing'}.`);
  }],
  // Foot Chopper: "draw cards equal to its power" (the creature, as it was sacrificed: g.lastSacPower)
  [/^draw cards equal to (?:its|this creature's) power$/i, (g, m, ctx) => {
    const me = ctx.self;
    const n = me.zone === 'battlefield' ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow) : g.lastSacPower || 0;
    G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
  }, (m, ctx) => !!ctx.self],
  // Wave Goodbye: "Return each creature without a +1/+1 counter on it to its owner's hand."
  [/^return each creature without an? ([\w+/-]+) counter on it to its owner's hand$/i, (g, m, ctx) => {
    const kind = m[1].toLowerCase();
    let n = 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t, c => !((c.counters || {})[kind] > 0)).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'hand'); n++; });
    G.log(g, `${nameOfSrc(ctx)}: returned ${n} creature${n === 1 ? '' : 's'} to ${n === 1 ? 'its' : 'their'} owner's hand.`);
  }],
  // Baxter, Fly in the Ointment: "each creature you control with a counter on it gains flying until end of turn"
  [/^each creature you control with a counter on it gains (.+?) until end of turn$/i, (g, m) => {
    const kws = kwWords(m[1]);
    creatures(g, c => Object.values(c.counters || {}).some(v => v > 0)).forEach(c => { pumpBy(c, 0, 0); c.pump.kw = [...new Set([...(c.pump.kw || []), ...kws])]; });
  }, m => kwWords(m[1]).length > 0],
  // Scriv (see settleIfYouDo): yours rides Opp's creature like your other auras there (enchanting, syncAuras); Opp's sits on its table and
  // your creature carries it as an 'opp:<token iid>' boost (gone with the token, syncAuras).
  [/^put a contract on the opponent's best creature: its controller loses (\d+) life when it attacks$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const host = o && creatures(o, c => !c.faceDown).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!host) return G.log(g, `${nameOfSrc(ctx)}: the opponent has no creature for the Contract.`);
    const text = `Enchant creature\nWhenever enchanted creature attacks, its controller loses ${m[1]} life.`;
    const tok = G.createToken(g, { custom: true, name: 'Contract', typeLine: 'Token Enchantment — Aura', text }, { quiet: true });
    tok.tokenColors = ['W'];
    const bonus = attachBonus(text);
    if (g === game) { tok.enchanting = { pid: 'bot', iid: host.iid, name: host.name, bonus }; syncAuras(game); } else host.boosts = { ...host.boosts, ['opp:' + tok.iid]: bonus };
    G.log(g, `${nameOfSrc(ctx)}: a Contract on ${g === game ? "Opp's" : 'your'} ${host.name}.`);
  }],
  // Keen Duelist (see settleIfYouDo)
  [/^you and the opponent each take your top card, losing life equal to the mana value of the other one$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const mine = g.cards[g.zones.library[0]];
    const theirs = o && o.cards[o.zones.library[0]];
    const mv = c => (c ? cmcOfInst(c, defOf) : 0);
    if (game) { addLife(game, isOpps(game, g) ? 'opp' : 'you', -mv(theirs)); if (o) addLife(game, isOpps(game, o) ? 'opp' : 'you', -mv(mine)); }
    if (mine) G.move(g, mine.iid, 'hand');
    if (theirs) G.move(o, theirs.iid, 'hand');
    G.log(g, `${nameOfSrc(ctx)}: revealed ${mine ? mine.name : 'nothing'} and ${theirs ? theirs.name : 'nothing'}; each player lost life equal to the other's mana value.`);
  }],
  // Winds of Rath (see settleIfYouDo): yours on Opp's creatures count as enchanting them ('you:' boosts).
  [/^destroy all creatures that aren't enchanted, without regeneration$/i, (g, m, ctx) => {
    const enchanted = (t, c) => Object.keys(c.boosts || {}).some(id => id.startsWith('you:') || (t.cards[id] && G.isAura(t.cards[id])));
    let n = 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      creatures(t, c => !enchanted(t, c) && !stats(c, factsOf(c, defOfCtx(ctx))).kw.has('indestructible')).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); n++; });
    }
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${n} creature${n === 1 ? '' : 's'} that weren't enchanted.`);
  }],
  // Nils, Discipline Enforcer: "for each player, put a +1/+1 counter on up to one target creature that player controls" (your best one, and
  // the opponent's best: Nils makes it pay to attack you)
  [/^for each player, put an? ([\w+/-]+) counter on up to one target creature that player controls$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const best = t => creatures(t, c => !c.faceDown).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) { const c = best(t); if (c) G.counter(t, c.iid, m[1].toLowerCase(), 1, { effect: true }); }
  }],
  // Animate Dead (see settleIfYouDo): the priciest creature card in either graveyard comes back under your control with this Aura on it
  // (-1/-0); once the Aura is gone, the creature is sacrificed (refreshGrants: animatedBy).
  [/^animate the best creature card in a graveyard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    const pick = [g, o].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] })))
      .filter(x => x.c && G.isCreature(x.c)).sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0];
    const me = ctx.self;
    if (!pick || !me || me.zone !== 'battlefield') {
      if (me && me.zone === 'battlefield') G.move(g, me.iid, 'graveyard'); // nothing to enchant
      return G.log(g, `${nameOfSrc(ctx)}: no creature card in a graveyard.`);
    }
    const mine = pick.t === g ? pick.c : takeCard(pick.t, pick.c.iid, g, 'exile', { defOf });
    G.move(g, mine.iid, 'battlefield', { put: true });
    if (mine.zone !== 'battlefield') return;
    G.attach(g, me.iid, mine.iid, attachBonus(oracleText(me, defOf)));
    mine.animatedBy = me.iid;
    G.log(g, `${me.name}: returned ${mine.name} to the battlefield under ${isOpps(gameOf(g, ctx) || g, g) ? "Opp's" : 'your'} control.`);
  }, (m, ctx) => !!ctx.self],
  // Inkshield (see settleIfYouDo): through the other player's combat this turn (g.combatFog, read by the combat code).
  [/^prevent combat damage to you this turn, for each 1 prevented: (.+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    g.combatFog = { turn: o ? o.turn : g.turn, token: m[1], name: nameOfSrc(ctx) };
    G.log(g, `${nameOfSrc(ctx)}: combat damage to ${isOpps(gameOf(g, ctx) || g, g) ? 'Opp' : 'you'} is prevented this turn.`);
  }],
  // Selfless Squire: "prevent all damage that would be dealt to you this turn" (cast on the other player's turn: their combat damage, as Inkshield's)
  [/^prevent all damage that would be dealt to you this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    g.combatFog = { turn: o && g.offTurn ? o.turn : -1, name: nameOfSrc(ctx) };
    G.log(g, `${nameOfSrc(ctx)}: damage to ${isOpps(gameOf(g, ctx) || g, g) ? 'Opp' : 'you'} is prevented this turn.`);
  }],
  // Hateful Eidolon (died: g.deadAuras)
  [/^draw a card for each aura you controlled that was attached to it$/i, (g, m, ctx) => G.drawCards(g, g.deadAuras || 0, isOpps(gameOf(g, ctx) || g, g))],
  // Sage's Reverie: "draw a card for each Aura you control that's attached to a creature" (yours on Opp's creatures too)
  [/^draw a card for each aura you control that's attached to a creature$/i, (g, m, ctx) => {
    const n = permanents(g).filter(c => G.isAura(c) && ((c.attachedTo && g.cards[c.attachedTo] && G.isCreature(g.cards[c.attachedTo])) || c.enchanting)).length;
    G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
  }],
  // Arcane Lighthouse: "Until end of turn, creatures your opponents control lose hexproof and shroud and can't have hexproof or shroud."
  // (the ones there now: pump.noHex, read by canTarget)
  [/^until end of turn, creatures your opponents control lose hexproof and shroud and can't have hexproof or shroud$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    (o ? creatures(o) : []).forEach(c => { pumpBy(c, 0, 0); c.pump.noHex = true; });
    G.log(g, `${nameOfSrc(ctx)}: the opponent's creatures lose hexproof and shroud until end of turn.`);
  }],
  // Doomwake Giant: "creatures your opponents control get -1/-1 until end of turn"
  [/^creatures your opponents control get ([+-]\d+)\/([+-]\d+) until end of turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const list = o ? creatures(o) : [];
    list.forEach(c => pumpBy(c, Number(m[1]), Number(m[2])));
    G.log(g, `${nameOfSrc(ctx)}: the opponent's ${list.length} creature${list.length === 1 ? '' : 's'} get ${m[1]}/${m[2]} until end of turn.`);
  }],
  [/^all creatures (?:gain (.+?)|get ([+-]\d+)\/([+-]\d+)) until end of turn$/i, (g, m, ctx) => {
    const kw = kwWords(m[1]);
    [g, ctx.other].filter(t => t && t.zones).forEach(t => creatures(t).forEach(c => {
      pumpBy(c, Number(m[2] || 0), Number(m[3] || 0));
      if (kw.length) c.pump.kw = [...new Set([...(c.pump.kw || []), ...kw])];
    }));
  }, m => !m[1] || kwWords(m[1]).length === kwList(m[1]).length],
  // Flumph: "you and target opponent each draw a card".
  [new RegExp(`^you and (?:target opponent|that player) each draw ${COUNT} cards?$`, 'i'), (g, m, ctx) => { G.drawCards(g, toNumber(m[1])); ctx.oppsDraw(toNumber(m[1])); }, (m, ctx) => !!ctx.oppsDraw],
  // The Dragon Spirit from Vrondiss: "When this token deals damage, sacrifice it."
  // Riveteers Overlook: "sacrifice it" (a land).
  [/^sacrifice (?:it|this creature|this token|this permanent|this land)$/i, (g, m, ctx) => {
    if (!ctx.self.iid || ctx.self.zone !== 'battlefield') return;
    G.move(g, ctx.self.iid, ctx.self.commander ? 'command' : 'graveyard');
    G.log(g, `Sacrificed ${ctx.self.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Tree of Redemption: "Exchange your life total with this creature's toughness."; Tree of Perdition: "Exchange target opponent's life
  // total with this creature's toughness." (g.oppLife: the opponent's, on either table)
  [/^exchange (your|target opponent's) life total with (.+?)'s toughness$/i, (g, m, ctx) => {
    const tou = stats(ctx.self, ctx.self.bot || (ctx.defOf || (() => null))(ctx.self.id)).tou;
    const theirs = /opponent/i.test(m[1]);
    const life = theirs ? g.oppLife : g.life;
    const extra = tou - (ctx.self.baseTou != null ? ctx.self.baseTou : num(((ctx.self.bot || (ctx.defOf || (() => ({})))(ctx.self.id)) || {}).toughness));
    ctx.self.baseTou = life - extra; // its toughness becomes that life total (counters and pumps still count on top)
    if (theirs) g.oppLife = tou;
    else g.life = tou;
    G.log(g, `${ctx.self.name}: ${theirs ? "the opponent's " : ''}life ${life} ↔ toughness ${tou}.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[2], ctx.self) && (!/opponent/i.test(m[1]) || !!ctx.other)],
  // Dawn: "Return all creature cards with power 2 or less from your graveyard to your hand."
  [/^return all (.+?) cards with (power|toughness|mana value) (\d+) or (less|greater) from your graveyard to your hand$/i, (g, m, ctx) => {
    const defOf = ctx.defOf || (() => null);
    const val = c => { const card = c.bot || defOf(c.id) || {}; return /mana/i.test(m[2]) ? card.cmc || 0 : num(/power/i.test(m[2]) ? card.power : card.toughness); };
    const back = g.zones.graveyard.filter(iid => cardFits(g.cards[iid], m[1]) && (/less/i.test(m[4]) ? val(g.cards[iid]) <= Number(m[3]) : val(g.cards[iid]) >= Number(m[3])));
    back.forEach(iid => G.move(g, iid, 'hand'));
    G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: returned ${back.length} card${back.length === 1 ? '' : 's'} to your hand.`);
  }],
  // Slaughter the Strong: each player keeps creatures with total power 4 or less (the most valuable
  // such group, worked out for everyone) and sacrifices the rest.
  [/^each player chooses any number of creatures they control with total power (\d+) or less$/i, (g, m, ctx) => {
    for (const t of [g, ctx.other].filter(x => x && x.zones)) {
      const list = creatures(t).map(c => ({ c, st: stats(c, c.bot || (ctx.defOf || (() => null))(c.id)) }));
      const keep = keepByPower(list, Number(m[1]));
      const gone = list.filter(x => !keep.includes(x));
      gone.forEach(x => G.move(t, x.c.iid, x.c.commander ? 'command' : 'graveyard'));
      G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: ${t === g ? 'you' : 'Opp'} kept ${keep.map(x => x.c.name).join(', ') || 'nothing'}${gone.length ? ` and sacrificed ${andList(gone.map(x => x.c.name))}` : ''}.`);
    }
  }],
  [/^sacrifices all other creatures they control$/i, () => {}],
  // Cataclysmic Gearhulk (settleScd): "each player chooses an artifact, a creature, an enchantment, and a planeswalker from among the nonland
  // permanents they control, then sacrifices the rest." Each keeps its most valuable one of each type (a different permanent for each).
  [/^each player keeps an artifact, a creature, an enchantment and a planeswalker and sacrifices the rest$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const all = permanents(t).filter(c => !G.isLand(c));
      // The most valuable set of different permanents, one per type (an artifact creature counts as either): each type's best four tried together.
      const options = ['artifact', 'creature', 'enchantment', 'planeswalker'].map(type => [null, ...all.filter(c => isA(c, type)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 4)]);
      let keep = new Set();
      let best = -1;
      const tryAll = (i, chosen) => {
        if (i === options.length) {
          const worth = chosen.reduce((n, c) => n + worthOf(c, defOf) + 1, 0);
          if (worth > best) { best = worth; keep = new Set(chosen); }
          return;
        }
        for (const c of options[i]) if (!c || !chosen.includes(c)) tryAll(i + 1, c ? [...chosen, c] : chosen);
      };
      tryAll(0, []);
      const gone = all.filter(c => !keep.has(c));
      gone.forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); if (game) sacrificed(game, t, c, defOf, null); });
      G.log(g, `${nameOfSrc(ctx)}: ${t === g ? 'you' : 'the opponent'} kept ${andList([...keep].map(c => c.name)) || 'nothing'}${gone.length ? ` and sacrificed ${andList(gone.map(c => c.name))}` : ''}.`);
    }
  }],
  // Wave of Reckoning: "Each creature deals damage to itself equal to its power."
  [/^each creature deals damage to itself equal to its power$/i, (g, m, ctx) => {
    const defOf = ctx.defOf || (() => null);
    const game = g.bot ? g : ctx.other && ctx.other.bot ? ctx.other : null;
    for (const t of [g, ctx.other].filter(x => x && x.zones)) {
      for (const c of creatures(t)) {
        const st = stats(c, c.bot || defOf(c.id));
        if (st.pow <= 0 || preventsDamage(t, c, defOf)) continue;
        if (st.kw.has('lifelink') && game) addLife(game, t === game ? 'you' : 'opp', st.pow);
        if (st.kw.has('indestructible') || !(st.kw.has('deathtouch') || st.pow >= st.tou)) continue;
        if (game && regenerates(game, c, defOf, t !== game)) continue;
        G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
      }
    }
    G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: each creature dealt damage to itself equal to its power.`);
  }],
  // Teferi's Protection (until your next turn, see G.nextTurn).
  [/^until your next turn, your life total can't change$/i, g => { g.untilNextTurn = { ...g.untilNextTurn, lifeLock: true }; }],
  [/^you gain protection from everything$/i, g => { g.untilNextTurn = { ...g.untilNextTurn, protection: true }; }],
  // The One Ring: "When The One Ring enters, if you cast it, you gain protection from everything until your next turn."
  [/^if you cast it, you gain protection from everything until your next turn$/i, (g, m, ctx) => {
    if (ctx.self && !ctx.self.wasCast) return G.log(g, `${nameOfSrc(ctx)}: it wasn't cast, so no protection.`);
    g.untilNextTurn = { ...g.untilNextTurn, protection: true };
    G.log(g, `${nameOfSrc(ctx)}: protection from everything until your next turn.`);
  }],
  [/^all permanents you control phase out$/i, g => {
    g.zones.battlefield.forEach(iid => { g.cards[iid].phasedOut = true; });
    G.log(g, 'All your permanents phased out until your next turn.');
  }],
  // "Exile Teferi's Protection." / "This spell can't be countered." (Dovin's Veto, Last March of the Ents: Opp never counters it).
  // Steward of the Harvest: "exile up to three target land cards from your graveyard" (kept with it: refreshGrants gives their mana to your creatures)
  [/^exile up to (\w+) target land cards from your graveyard$/i, (g, m, ctx) => {
    const ids = g.zones.graveyard.filter(iid => G.isLand(g.cards[iid])).slice(0, toNumber(m[1]));
    ids.forEach(iid => { G.move(g, iid, 'exile'); if (ctx.self) g.cards[iid].exiledWith = ctx.self.iid; });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${ids.length} land card${ids.length === 1 ? '' : 's'} from the graveyard.`);
  }, (m, ctx) => !!ctx.self],
  // Shelob, Dread Weaver: "Whenever a nontoken creature an opponent controls dies, exile it." (the card that died, kept with Shelob by name
  // for its abilities: EXILED_MOVE, activatedAbilities' exiledToGrave)
  [/^exile it$/i, (g, m, ctx) => {
    const t = ctx.deadT || g;
    const c = t.cards[ctx.dead.iid];
    if (!c || c.zone !== 'graveyard') return;
    G.move(t, c.iid, 'exile');
    if (ctx.self) c.exiledWith = ctx.self.name;
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}.`);
  }, (m, ctx) => !!ctx.dead && !!ctx.dead.iid],
  [/^(?:you )?exile (.+)$/i, (g, m, ctx) => { if (ctx.self.iid && g.cards[ctx.self.iid]) G.move(g, ctx.self.iid, 'exile'); }, (m, ctx) => !!ctx.self && (isSelf(m[1], ctx.self) || /^this spell$/i.test(m[1]))],
  [/^this spell can't be countered$/i, () => {}],
  // Eerie Interlude: "Exile any number of target creatures you control. Return those cards to the
  // battlefield under their owner's control at the beginning of the next end step." You pick (ctx.flicker).
  [/^exile any number of target (.+?) you control$/i, (g, m, ctx) => { ctx.flicker(m[1], ctx.self); return 'pause'; }, (m, ctx) => !!ctx.flicker],
  [/^return those cards to the battlefield under their owner's control at the beginning of the next end step$/i, () => {}],
  // Wall of Frost: "that creature doesn't untap during its controller's next untap step" (the one it blocked).
  [/^that creature doesn't untap during its controller's next untap step$/i, (g, m, ctx) => { ctx.blocked.skipUntap = true; G.log(g, `${ctx.blocked.name} won't untap during its controller's next untap step.`); }, (m, ctx) => !!ctx.blocked],
  // Wall of Junk: "return it to its owner's hand at end of combat".
  [/^return (?:it|this creature) to its owner's hand at end of combat$/i, (g, m, ctx) => { ctx.self.bounceAfterCombat = true; }, (m, ctx) => !!ctx.self],
  // Pack Rat: "Create a token that's a copy of this creature."
  [/^create a token that's a copy of (.+)$/i, (g, m, ctx) => { G.copyAsToken(g, ctx.self.iid); }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Herald's Horn (see settleIfYouDo): the top card goes to your hand if it fits.
  [/^take the top card of your library if it's an? (.+?) card( of the chosen type)?$/i, (g, m, ctx) => {
    const top = g.cards[g.zones.library[0]];
    if (!top) return;
    const fits = cardFits(top, m[1]) && (!m[2] || (ctx.self && ctx.self.chosenType && isA(top, ctx.self.chosenType)));
    if (fits) G.move(g, top.iid, 'hand');
    G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: the top card is ${top.name}${fits ? ', so it went to your hand' : ''}.`);
  }],
  // Karumonix (see settleIfYouDo): "dig 5 for any number of Rat cards". You pick (ctx.dig); Opp takes them all.
  // Dig Through Time: "dig 7 for up to two cards" (any cards).
  [/^dig (\w+) for (any number of|an?|up to \w+) (?:(.+?) )?cards$/i, (g, m, ctx) => {
    const n = toNumber(m[1]);
    const max = /any number/i.test(m[2]) ? 99 : toNumber(m[2].replace(/^up to /i, '')) || 1;
    const top = g.zones.library.slice(0, n);
    const fits = top.filter(iid => !m[3] || cardFits(g.cards[iid], m[3]));
    if (ctx.dig) { ctx.dig({ top, fits, max, what: m[3] }, ctx.self); return 'pause'; }
    applyDig(g, top, fits.slice(0, max), (ctx.self && ctx.self.name) || 'Effect');
  }],
  // Conjurer's Mantle (settleScd; the equipped creature's own trigger, so ctx.self): "a card that shares a creature type with that creature"
  [/^dig (\w+) for a card sharing a creature type with this creature$/i, (g, m, ctx) => {
    const top = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const fits = top.filter(iid => sharesType(g.cards[iid], ctx.self));
    if (ctx.dig) { ctx.dig({ top, fits, max: 1, what: 'card sharing a creature type' }, ctx.self); return 'pause'; }
    applyDig(g, top, fits.slice(0, 1), nameOfSrc(ctx));
  }, (m, ctx) => !!ctx.self],
  // Lord Skitter's Butcher (see settleIfYouDo): sacrifice another creature, then the rest. You pick
  // (ctx.sacThen); Opp only sacrifices a token, then does the rest.
  [/^sacrifice another (.+?) to do "(.+)"$/i, (g, m, ctx) => {
    if (ctx.sacThen) { ctx.sacThen(m[1], m[2], ctx.self); return 'pause'; }
    const tok = permanents(g).filter(c => c.token && c !== ctx.self && cardFits(c, m[1]))[0];
    if (!tok) return;
    G.move(g, tok.iid, 'graveyard');
    runEffect(g, m[2], ctx);
  }],
  // Kindred Dominance: "Choose a creature type. Destroy all creatures that aren't of the chosen type."
  // The type picked is the one that's best for whoever cast it (their own most valuable type).
  // Dawn-Blessed Pennant: "Return target card of the chosen type from your graveyard to your hand." (you pick; Opp takes the priciest)
  [/^return target card of the chosen type from your graveyard to your hand$/i, (g, m, ctx) => {
    const type = ctx.self && ctx.self.chosenType;
    const ids = g.zones.graveyard.filter(iid => !!type && isA(g.cards[iid], type));
    return youPick(g, ctx, { from: 'graveyard', ids, action: 'hand', title: `Return a ${type || 'chosen-type'} card to your hand` });
  }],
  [/^choose a creature type$/i, (g, m, ctx) => {
    if (!ctx.self) return;
    ctx.self.chosenType = bestOwnType(creatures(g), ctx.defOf || (() => null));
    if (ctx.self.chosenType) G.log(g, `${ctx.self.name}: chose ${ctx.self.chosenType}.`);
  }],
  // Crippling Fear: "Creatures that aren't of the chosen type get -3/-3 until end of turn."
  [/^creatures that aren't of the chosen type get ([+-]\d+)\/([+-]\d+) until end of turn$/i, (g, m, ctx) => {
    const type = ctx.self && ctx.self.chosenType;
    const who = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => creatures(t, c => !(type && isA(c, type))));
    who.forEach(c => pumpBy(c, Number(m[1]), Number(m[2])));
    G.log(g, `${nameOfSrc(ctx)}: ${who.length} creature${who.length === 1 ? '' : 's'} not of the chosen type get ${m[1]}/${m[2]} until end of turn.`);
  }],
  // Raise the Palisade: "Return all creatures that aren't of the chosen type to their owners' hands."
  [/^return all creatures that aren't of the chosen type to their owners' hands$/i, (g, m, ctx) => {
    const type = ctx.self && ctx.self.chosenType;
    const gone = [];
    for (const t of [g, ctx.other].filter(x => x && x.zones)) {
      for (const c of creatures(t).filter(x => !(type && isA(x, type)))) { G.move(t, c.iid, c.token ? 'graveyard' : c.commander ? 'command' : 'hand'); gone.push(c.name); }
    }
    G.log(g, `${nameOfSrc(ctx)}: returned ${gone.length ? andList(gone) : 'nothing'} to their owners' hands.`);
  }],
  [/^destroy all creatures that aren't of the chosen type$/i, (g, m, ctx) => {
    const type = ctx.self && ctx.self.chosenType;
    const defOf = ctx.defOf || (() => null);
    const game = g.bot ? g : ctx.other && ctx.other.bot ? ctx.other : null;
    const gone = [];
    for (const t of [g, ctx.other].filter(x => x && x.zones)) {
      for (const c of creatures(t)) {
        if (type && isA(c, type)) continue;
        if (stats(c, c.bot || defOf(c.id)).kw.has('indestructible') || (game && regenerates(game, c, defOf, t !== game))) continue;
        G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
        gone.push(c.name);
      }
    }
    G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: destroyed ${gone.length ? andList(gone) : 'nothing'}.`);
  }],
  // Patriarch's Bidding: each player picks their best type in their graveyard; every creature card of
  // either type comes back.
  [/^each player chooses a creature type$/i, (g, m, ctx) => {
    if (!ctx.self) return;
    const grave = t => t.zones.graveyard.map(iid => t.cards[iid]).filter(c => /\bcreature\b/i.test(front(c.typeLine)));
    ctx.self.chosenTypes = [g, ctx.other].filter(t => t && t.zones).map(t => bestOwnType(grave(t), ctx.defOf || (() => null), true)).filter(Boolean);
    G.log(g, `${ctx.self.name}: the types chosen are ${ctx.self.chosenTypes.join(' and ') || 'none'}.`);
  }],
  [/^each player returns all creature cards of a type chosen this way from their graveyard to the battlefield$/i, (g, m, ctx) => {
    const types = (ctx.self && ctx.self.chosenTypes) || [];
    for (const t of [g, ctx.other].filter(x => x && x.zones)) {
      const back = t.zones.graveyard.filter(iid => /\bcreature\b/i.test(front(t.cards[iid].typeLine)) && types.some(ty => isA(t.cards[iid], ty)));
      back.forEach(iid => G.move(t, iid, 'battlefield', { put: true }));
      if (back.length) G.log(t, `${(ctx.self && ctx.self.name) || 'Effect'}: returned ${back.length} creature card${back.length === 1 ? '' : 's'} to the battlefield.`);
    }
  }],
  // Lord Skitter, Sewer King: "exile up to one target card from an opponent's graveyard" (their best one).
  [/^exile (?:up to one )?target card from (?:an opponent's|a) graveyard$/i, (g, m, ctx) => {
    const t = ctx.other && ctx.other.zones ? ctx.other : null;
    if (!t) return false;
    const cmc = c => ((c.bot ? c.bot.cmc : ((ctx.defOf || (() => null))(c.id) || {}).cmc) || 0) + (/\bcreature\b/i.test(front(c.typeLine)) ? 5 : 0);
    const pick = t.zones.graveyard.map(iid => t.cards[iid]).sort((a, b) => cmc(b) - cmc(a))[0];
    g.lastExiledCard = pick || null; // Scavenging Ooze: "If it was a creature card, …"
    if (pick) {
      G.move(t, pick.iid, 'exile');
      if (ctx.self && ctx.self.iid) pick.exiledWith = ctx.self.iid; // Negative Zone Portal: "creature cards exiled with this artifact"
      G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: exiled ${pick.name} from the opponent's graveyard.`);
    }
  }],
  // Negative Zone Portal: "if there are four or more creature cards exiled with this artifact, flip a coin. If you lose the flip,
  // sacrifice this artifact and return a card exiled with it at random to its owner's hand."
  [/^if there are (\w+) or more creature cards exiled with this artifact, flip a coin; if you lose the flip, sacrifice this artifact and return a card exiled with it at random to its owner's hand$/i, (g, m, ctx) => {
    const me = ctx.self;
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const mine = tables.flatMap(t => t.zones.exile.map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c && x.c.exiledWith === me.iid);
    if (mine.filter(x => isA(x.c, 'creature')).length < (toNumber(m[1]) || 0)) return;
    if (G.randomInt(2) === 0) return G.log(g, `${me.name}: won the coin flip.`);
    G.move(g, me.iid, 'graveyard');
    const back = mine[G.randomInt(mine.length)];
    if (back) { delete back.c.exiledWith; G.move(back.t, back.c.iid, 'hand'); }
    G.log(g, `${me.name}: lost the coin flip; sacrificed${back ? `, and ${back.c.name} went back to its owner's hand` : ''}.`);
  }, (m, ctx) => !!ctx.self],
  // Crypt Rats: "This creature deals X damage to each creature and each player." (X filled in when activated)
  // Earthquake: "… to each creature without flying and each player".
  [/^.+? deals (\d+) damage to each creature( without flying)? and each player$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    const defOf = ctx.defOf || (() => null);
    const game = g.bot ? g : ctx.other && ctx.other.bot ? ctx.other : null;
    for (const t of [g, ctx.other].filter(x => x && x.zones)) {
      for (const c of creatures(t)) {
        if (preventsDamage(t, c, defOf)) continue;
        const st = stats(c, c.bot || defOf(c.id));
        if (m[2] && st.kw.has('flying')) continue;
        if (game) creatureDamaged(game, t, c, n, defOf);
        if (n > 0 && st.tou <= n && !st.kw.has('indestructible') && !(game && regenerates(game, c, defOf, t !== game))) G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
      }
    }
    g.life -= n;
    if (ctx.hitOpps) ctx.hitOpps(n, true);
    G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: ${n} damage to each creature${m[2] || ''} and each player.`);
  }],
  [/^spend only (\w+) mana on (?:x|\d+)$/i, () => {}], // paid that way when activated (app.js)
  // Three Tree City: "{2}, {T}: Choose a color. Add an amount of mana of that color equal to the number of
  // creatures you control of the chosen type." The color is the one your hand needs most.
  [/^choose a color$/i, (g, m, ctx) => { ctx.chosenColor = neededColor(g); }],
  [/^add an amount of mana of that color equal to the number of creatures you control of the chosen type$/i, (g, m, ctx) => {
    const k = ctx.chosenColor || neededColor(g);
    const n = creatures(g).filter(c => ctx.self && ctx.self.chosenType && isA(c, ctx.self.chosenType)).length;
    g.mana[k] = (g.mana[k] || 0) + n;
    G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: added ${n} {${k}}.`);
  }],
  // The Lord of the Rings precons.
  // "The Ring tempts you": you choose your Ring-bearer (ctx.choose; Opp its best creature), and it gets more each time (grantsOnce, RING_LINES).
  [/^the ring tempts you$/i, (g, m, ctx) => {
    g.ringTempts = (g.ringTempts || 0) + 1;
    permanents(g).filter(w => creatures(g).some(c => c !== w) && oracleLines(w, defOfCtx(ctx)).some(l => NEAR.GANDALF_RING.test(l))).forEach(() => G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g))); // Gandalf, Friend of the Shire
    G.log(g, `${nameOfSrc(ctx)}: the Ring tempts ${isOpps(gameOf(g, ctx) || g, g) ? 'Opp' : 'you'} (${g.ringTempts} time${g.ringTempts === 1 ? '' : 's'} this game).`);
    if (!creatures(g).length) return;
    const spec = { from: 'battlefield', what: 'creature', mine: true, min: 1, max: 1, action: 'ringBearer', title: 'Choose your Ring-bearer' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Voting (settleLotr): you cast your vote (ctx.chooseModes, then "Vote … — card" below); the other player's is made for them (councilVote).
  [/^will of the council: "(.+?)" or "(.+?)", "(.+?)" else "(.+?)"$/i, (g, m, ctx) => councilVote(g, { kind: 'will', options: [m[1], m[2]], x: m[3], y: m[4] }, ctx),
    (m, ctx) => canRunAll(m[3], ctx) && canRunAll(m[4], ctx)],
  [/^council's dilemma: "(.+?)" or "(.+?)", each "(.+?)", each "(.+?)"$/i, (g, m, ctx) => councilVote(g, { kind: 'dilemma', options: [m[1], m[2]], x: m[3], y: m[4] }, ctx),
    (m, ctx) => canRunAll(m[3], ctx) && canRunAll(m[4], ctx)],
  [/^secret council: (each player votes for a player|fellowship or aid)$/i, (g, m, ctx) => councilVote(g, /fellowship/i.test(m[1])
    ? { kind: 'elrond', options: ['aid', 'fellowship'] } : { kind: 'cirdan', options: ['for yourself', 'for your opponent'] }, ctx)],
  [/^secret council: each player votes for a creature you don't control$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    if (!other || !creatures(other).length) return;
    const spec = { from: 'battlefield', side: 'theirs', what: 'creature', min: 1, max: 1, action: 'trapVote', title: 'Vote for a creature you don\'t control (stun counters)' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  [/^vote (.+?) — (.+)$/i, (g, m, ctx) => {
    const v = (g.pendingVotes || {})[m[2]];
    if (!v) return;
    delete g.pendingVotes[m[2]];
    countVotes(g, v, v.options.find(o => o.toLowerCase() === m[1].toLowerCase()) || v.options[0], ctx);
  }],
  // Plea for Power: "take an extra turn after this one" (the other player skips their next turn: beginTurn, app.js's startNextTurn).
  [/^take an extra turn after this one$/i, (g, m, ctx) => {
    if (lastTables.some(t => t && t.zones && permanents(t).some(w => oracleLines(w, defOfCtx(ctx)).some(l => NEAR.NO_EXTRA_ANY.test(l) || (t !== g && NEAR.NO_EXTRA_OPP.test(l)))))) return G.log(g, `${nameOfSrc(ctx)}: the extra turn is skipped.`);
    const other = otherOf(g, ctx);
    other.skipTurn = (other.skipTurn || 0) + 1;
    G.log(g, `${nameOfSrc(ctx)}: an extra turn after this one.`);
  }, (m, ctx) => !!ctx.other],
  // Sail into the West: "each player returns up to two cards from their graveyard to their hand" (the other player its best ones; you pick).
  [/^each player returns up to (\w+) cards? from their graveyard to their hand$/i, (g, m, ctx) => {
    const n = toNumber(m[1]);
    const other = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (other) {
      const back = [...other.zones.graveyard].sort((a, b) => cmcOfInst(other.cards[b], defOf) - cmcOfInst(other.cards[a], defOf)).slice(0, n);
      back.forEach(iid => G.move(other, iid, 'hand'));
      G.log(other, `${nameOfSrc(ctx)}: returned ${back.length ? andList(back.map(iid => other.cards[iid].name)) : 'nothing'} to their hand.`);
    }
    if (!g.zones.graveyard.length) return;
    const spec = { from: 'graveyard', min: 0, max: n, action: 'hand', title: `Return up to ${m[1]} cards from your graveyard to your hand` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // "each player may discard their hand and draw seven cards" (settleLotr): you're asked; the other player does it with three cards or fewer in hand.
  [/^each player may wheel into (\w+) cards$/i, (g, m, ctx) => {
    const n = toNumber(m[1]);
    const other = otherOf(g, ctx);
    const game = gameOf(g, ctx) || g;
    const wheel = t => { [...t.zones.hand].forEach(iid => G.move(t, iid, 'graveyard')); G.drawCards(t, n, isOpps(game, t)); };
    if (other && other.zones.hand.length <= 3) { wheel(other); G.log(other, `${nameOfSrc(ctx)}: discarded their hand and drew ${n}.`); }
    if (ctx.chooseModes) { ctx.chooseModes([`Discard your hand to draw ${m[1]} cards`, 'Keep your hand'], 1, ctx.self); return 'pause'; }
    if (g.zones.hand.length <= 3) { wheel(g); G.log(g, `${nameOfSrc(ctx)}: discarded their hand and drew ${n}.`); }
  }],
  [/^discard your hand to draw (\w+) cards$/i, (g, m, ctx) => {
    [...g.zones.hand].forEach(iid => G.move(g, iid, 'graveyard'));
    G.drawCards(g, toNumber(m[1]), isOpps(gameOf(g, ctx) || g, g));
  }],
  [/^keep your hand$/i, () => {}],
  // Gandalf, Westward Voyager (settleLotr): the spell is copied if the opponent's top card shares a card type with it (an instant's or
  // sorcery's copy resolves with it, spellResolve; a permanent's is a token), and they draw; otherwise you draw.
  [/^reveal the top card of each opponent's library to copy that spell$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const spell = ctx.castSpell;
    const game = gameOf(g, ctx) || g;
    const top = other && other.cards[other.zones.library[0]];
    const types = c => CARD_TYPE_NAMES.filter(k => k !== 'kindred' && new RegExp(`\\b${k}\\b`, 'i').test(front(c.typeLine || '')));
    const shares = !!top && !!spell && types(top).some(k => types(spell).includes(k));
    G.log(g, `${nameOfSrc(ctx)}: revealed ${top ? top.name : 'nothing'}${shares ? `, which shares a card type with ${spell.name}` : ''}.`);
    if (!shares) return void G.drawCards(g, 1, isOpps(game, g));
    if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || ''))) spell.extraCopies = (spell.extraCopies || 0) + 1;
    else if (spell.zone === 'battlefield') { const tok = G.copyAsToken(g, spell.iid); if (tok && spell.bot) tok.bot = spell.bot; }
    G.drawCards(other, 1, isOpps(game, other));
  }, (m, ctx) => !!ctx.other],
  // Rapacious Guest: "When this creature leaves the battlefield, target opponent loses life equal to its power." (its power as it left: game.js's lastInfo)
  [/^target opponent loses life equal to its power$/i, (g, m, ctx) => {
    const me = ctx.self;
    const was = me.zone === 'battlefield' ? {} : me.lastInfo || {};
    const n = Math.max(0, stats({ ...me, ...was }, factsOf(me, defOfCtx(ctx))).pow);
    if (n) ctx.hitOpps(n);
    G.log(g, `${me.name}: the opponent loses ${n} life.`);
  }, (m, ctx) => !!ctx.self && !!ctx.hitOpps],
  // Tireless Provisioner: "create a Food token or a Treasure token" (you choose; Opp a Treasure when its hand has spells it can't cast yet)
  [/^create an? (\w+) token or an? (\w+) token$/i, (g, m, ctx) => {
    if (ctx.chooseModes) { ctx.chooseModes([`Create a ${m[1]} token`, `Create a ${m[2]} token`], 1, ctx.self); return 'pause'; }
    const lands = permanents(g).filter(G.isLand).length;
    const big = g.zones.hand.some(iid => !G.isLand(g.cards[iid]) && cmcOfInst(g.cards[iid], defOfCtx(ctx)) > lands);
    const pick = big && /treasure/i.test(m[2]) ? m[2] : big && /treasure/i.test(m[1]) ? m[1] : m[1];
    runEffect(g, `create a ${pick} token`, ctx);
  }],
  [/^each opponent hit by gollum loses life equal to the life you gained this turn$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const n = g.gainTurn === g.turn ? g.gainedLife || 0 : 0;
    if (!other || !other.hitByGollum || !n) return G.log(g, `${nameOfSrc(ctx)}: no life lost.`);
    ctx.hitOpps(n);
    G.log(g, `${nameOfSrc(ctx)}: the opponent loses ${n} life.`);
  }, (m, ctx) => !!ctx.hitOpps],
  // Well of Lost Dreams (lifeChanged's gainFill): "pay up to {N} to draw that many cards" (you pick how much; Opp pays what it can)
  [/^pay up to \{(\d+)\} to draw that many cards$/i, (g, m, ctx) => {
    const most = [...Array(Number(m[1]) + 1).keys()].reverse().find(k => affordable(g, `{${k}}`, 0)) || 0;
    if (!most) return;
    if (ctx.chooseModes) { ctx.chooseModes([...Array(most).keys()].map(k => `Pay {${most - k}} to draw ${most - k} card${most - k === 1 ? '' : 's'}`), 1, ctx.self); return 'pause'; }
    runEffect(g, `pay {${most}} to draw ${most} cards`, ctx);
  }],
  [/^pay \{(\d+)\} to draw (\d+) cards?$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    if (isOpps(game, g)) onOpp(game, () => G.autoPay(g, `{${m[1]}}`));
    else G.autoPay(g, `{${m[1]}}`);
    G.drawCards(g, Number(m[2]), isOpps(game, g));
  }],
  // Prize Pig: "Then if there are three or more ribbon counters on this creature, remove those counters and untap it."
  [/^(?:then )?if there are (\w+) or more ([\w+/-]+) counters on this creature, remove those counters and untap it$/i, (g, m, ctx) => {
    const me = ctx.self;
    const k = m[2].toLowerCase();
    if (!me || ((me.counters || {})[k] || 0) < toNumber(m[1])) return;
    G.counter(g, me.iid, k, -me.counters[k]);
    me.tapped = false;
    G.log(g, `${me.name}: removed its ${k} counters and untapped.`);
  }, (m, ctx) => !!ctx.self],
  // Field-Tested Frying Pan: "create a 1/1 white Halfling creature token and attach this Equipment to it"
  [/^create (an? .+? creature token(?: with [a-z, ]+)?) and attach this equipment to it$/i, (g, m, ctx) => {
    const before = new Set(g.zones.battlefield);
    runEffect(g, `create ${m[1]}`, ctx);
    const tok = g.zones.battlefield.map(iid => g.cards[iid]).find(c => !before.has(c.iid) && G.isCreature(c));
    const me = ctx.self && g.cards[ctx.self.iid];
    if (tok && me && me.zone === 'battlefield') { G.attach(g, me.iid, tok.iid, attachBonus(oracleText(me, defOfCtx(ctx)))); G.log(g, `${me.name} is attached to ${tok.name}.`); }
  }, (m, ctx) => !!ctx.self],
  // Motivated Pony (settleLotr)
  [/^untap all attacking creatures and they get \+(\d+)\/\+(\d+) until end of turn$/i, (g, m, ctx) => {
    const list = creatures(g, c => c.attacking);
    list.forEach(c => { c.tapped = false; pumpBy(c, Number(m[1]), Number(m[2])); });
    G.log(g, `${nameOfSrc(ctx)}: untapped ${list.length} attacking creature${list.length === 1 ? '' : 's'}; +${m[1]}/+${m[2]} until end of turn.`);
  }],
  // Lobelia, Defender of Bag End: "look at the top card of each opponent's library and exile those cards face down" (kept with Lobelia, on
  // its controller's side), then "Until end of turn, you may play a card exiled with Lobelia without paying its mana cost."
  [/^look at the top card of each opponent's library and exile those cards face down$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const top = other && other.zones.library[0];
    if (!top) return;
    const c = takeCard(other, top, g, 'exile', { defOf: defOfCtx(ctx), quiet: true });
    c.exiledWith = ctx.self && ctx.self.iid;
    G.log(g, `${nameOfSrc(ctx)}: exiled the top card of the opponent's library face down.`);
  }, (m, ctx) => !!ctx.other],
  [/^until end of turn, you may play a card exiled with (.+?) without paying its mana cost$/i, (g, m, ctx) => {
    const list = g.zones.exile.map(iid => g.cards[iid]).filter(c => c.exiledWith && ctx.self && c.exiledWith === ctx.self.iid);
    list.forEach(c => { c.playable = { free: true }; });
    G.log(g, `${nameOfSrc(ctx)}: ${list.length ? `you may play ${andList(list.map(c => c.name))} for free this turn` : 'nothing exiled with it'}.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Assemble the Entmoot: "Put a reach counter on each of them." (the tokens just made: ctx.made)
  [/^put an? ([\w+/-]+) counter on each of them$/i, (g, m, ctx) => {
    const list = (ctx.made || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'battlefield');
    list.forEach(c => G.counter(g, c.iid, m[1].toLowerCase(), 1, { effect: true }));
  }],
  // Hithlain Rope: "The player to your right gains control of this artifact."
  [/^the player to your right gains control of this artifact$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    if (other && ctx.self && g.cards[ctx.self.iid]) { gainControl(g, ctx.self.iid, other, defOfCtx(ctx)); G.log(g, `${nameOfSrc(ctx)}: the other player gains control of it.`); }
  }, (m, ctx) => !!ctx.self],
  // Crypt Incursion: "Exile all creature cards from target player's graveyard." (the one with more of them; counted for "… exiled this way")
  [/^exile all (\w+) cards from target player's graveyard$/i, (g, m, ctx) => {
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const fits = t => t.zones.graveyard.filter(iid => cardFits(t.cards[iid], singular(m[1])));
    const t = tables.sort((a, b) => fits(b).length - fits(a).length + (a === g ? 0.5 : 0) - (b === g ? 0.5 : 0))[0];
    const ids = fits(t);
    ids.forEach(iid => G.move(t, iid, 'exile'));
    g.wayCount = ids.length;
    G.log(g, `${nameOfSrc(ctx)}: exiled ${ids.length} ${m[1]} card${ids.length === 1 ? '' : 's'} from a graveyard.`);
  }],
  // Grey Host Reinforcements (settleLotr): the graveyard with more creature cards (the opponent's on a tie); a counter for each one.
  [/^exile target player's graveyard for ([\w+/-]+) counters on this creature$/i, (g, m, ctx) => {
    const tables = [otherOf(g, ctx), g].filter(Boolean);
    const n = t => t.zones.graveyard.filter(iid => isA(t.cards[iid], 'creature')).length;
    const t = tables.sort((a, b) => n(b) - n(a))[0];
    const k = n(t);
    [...t.zones.graveyard].forEach(iid => G.move(t, iid, 'exile'));
    if (k && ctx.self && ctx.self.zone === 'battlefield') G.counter(g, ctx.self.iid, m[1].toLowerCase(), k, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${t === g ? 'its own' : "the opponent's"} graveyard (${k} creature card${k === 1 ? '' : 's'}).`);
  }, (m, ctx) => !!ctx.self],
  // Angel of Finality, Bojuka Bog: "Exile target player's graveyard." (the bigger one; the opponent's on a tie)
  [/^exile target player's graveyard$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const t = other && other.zones && other.zones.graveyard.length >= g.zones.graveyard.length ? other : g;
    const n = t.zones.graveyard.length;
    [...t.zones.graveyard].forEach(iid => { G.move(t, iid, 'exile'); if (ctx.self && t.cards[iid]) t.cards[iid].exiledRef = { side: roleOf(g), iid: ctx.self.iid }; }); // (Nautiloid Ship: kept with it)
    g.wayCount = n;
    G.log(g, `${nameOfSrc(ctx)}: exiled ${t === g ? 'its own' : "the opponent's"} graveyard (${n} card${n === 1 ? '' : 's'}).`);
  }],
  // Court of Ire (settleLotr)
  [/^(.+?) deals (\d+) damage to any target, or (\d+) damage if you're the monarch$/i, (g, m, ctx) => {
    const n = condition(g, "you're the monarch", ctx) ? m[3] : m[2];
    return runEffect(g, `${m[1]} deals ${n} damage to any target`, ctx).length ? false : undefined;
  }, (m, ctx) => canRunAll(`${m[1]} deals ${m[2]} damage to any target`, ctx)],
  // Humble Defector: "Target opponent gains control of this creature."
  [/^target opponent gains control of (?:this creature|.+)$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    if (other && ctx.self && g.cards[ctx.self.iid] && ctx.self.zone === 'battlefield') { gainControl(g, ctx.self.iid, other, defOfCtx(ctx)); G.log(g, `${nameOfSrc(ctx)}: the opponent gains control of it.`); }
  }, (m, ctx) => !!ctx.self],
  // Gilraen (settleLotr): you pick the creature; it's back at the next end step with the counters (flickerReturn).
  [/^flicker another creature you control until the next end step, returning with an? (\w+) counter and an? (\w+) counter$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', mine: true, what: 'creature', min: 1, max: 1, action: 'flickerCounters', counters: [m[1].toLowerCase(), m[2].toLowerCase()], title: 'Exile another creature you control (back at the next end step)' };
    spec.ids = choiceIds(g, spec, ctx).filter(iid => !(ctx.self && iid === ctx.self.iid));
    if (!spec.ids.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Aragorn, King of Gondor (settleLotr)
  [/^creatures can't block this turn if you're the monarch, or up to one target creature can't$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    if (!condition(g, "you're the monarch", ctx)) return runEffect(g, "target creature you don't control can't block this turn", ctx).length ? false : undefined;
    for (const c of other ? creatures(other) : []) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] };
    G.log(g, `${nameOfSrc(ctx)}: creatures can't block this turn.`);
  }, (m, ctx) => !!ctx.other],
  // Frontline Medic: "Counter target spell with {X} in its mana cost unless its controller pays {3}." (Opp never casts spells with {X};
  // Opp's Medic answers yours: oppCounters)
  [/^counter target spell with \{x\} in its mana cost unless its controller pays \{\d+\}$/i, (g, m, ctx) => G.log(g, `${nameOfSrc(ctx)}: no spell with {X} to counter.`)],
  // Combat Celebrant (plainLine): exert it as it attacks (you're asked; Opp, which doesn't take extra combats, never does).
  [/^(?:you may )?exert this creature to untap all other creatures you control for an additional combat phase$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || me.exertTurn === g.turn) return;
    if (ctx.chooseModes) { ctx.chooseModes([`Exert ${me.name} to untap your other creatures for an additional combat phase`, `Don't exert ${me.name}`], 1, me); return 'pause'; }
  }, (m, ctx) => !!ctx.self],
  [/^exert (.+?) to untap your other creatures for an additional combat phase$/i, (g, m, ctx) => {
    const me = ctx.self;
    me.exertTurn = g.turn;
    me.skipUntap = true; // it doesn't untap during your next untap step
    creatures(g, c => c !== me).forEach(c => { c.tapped = false; });
    extraCombat(g);
    G.log(g, `${me.name} is exerted: your other creatures untap, and there's an additional combat phase.`);
  }, (m, ctx) => !!ctx.self],
  [/^don't exert (.+)$/i, () => {}],
  // Unbreakable Formation (settleLotr): "put a +1/+1 counter on each creature you control and they gain vigilance until end of turn"
  [/^put an? ([\w+/-]+) counter on each creature you control and they gain ([a-z ,]+) until end of turn$/i, (g, m, ctx) => {
    const kw = kwWords(m[2]);
    creatures(g).forEach(c => { G.counter(g, c.iid, m[1].toLowerCase(), 1, { effect: true }); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...kw])] }; });
    G.log(g, `${nameOfSrc(ctx)}: a ${m[1]} counter on each creature you control; they gain ${kw.join(', ')} until end of turn.`);
  }],
  // The Hosts of Mordor (settleLotr). Grishnákh: the Army's power as it is now.
  [/^borrow target (.+?) with power up to your army's$/i, (g, m, ctx) => {
    const army = creatures(g, c => isA(c, 'army'))[0];
    const p = army ? Math.max(0, stats(army, factsOf(army, defOfCtx(ctx))).pow) : 0;
    return runEffect(g, `gain control of target ${m[1]} with power ${p} or less until end of turn. untap that creature. it gains haste until end of turn`, ctx).length ? false : undefined;
  }, (m, ctx) => canRunAll(`gain control of target ${m[1]} with power 1 or less until end of turn. untap that creature. it gains haste until end of turn`, ctx)],
  // Lidless Gaze: each top card, playable by the caster with any mana until the end of their next turn.
  [/^exile the top card of each player's library to play until the end of your next turn$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const got = [];
    if (g.zones.library[0]) { const c = g.cards[g.zones.library[0]]; G.move(g, c.iid, 'exile'); got.push(c); }
    if (other && other.zones.library[0]) got.push(takeCard(other, other.zones.library[0], g, 'exile', { defOf: defOfCtx(ctx), quiet: true }));
    got.forEach(c => { c.playable = { until: g.turn + 1, anyMana: true }; });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${got.length ? andList(got.map(c => c.name)) : 'nothing'}; playable until the end of the next turn.`);
  }],
  // Forbidden Alchemy: you pick one for your hand (Opp its best); the rest go to the graveyard. Keskit, the Flesh Sculptor: two (settleScd).
  [/^dig the top (\w+) cards: (one|two|three) into your hand, the rest into your graveyard$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, toNumber(m[1]));
    if (!ids.length) return;
    const k = Math.min(ids.length, toNumber(m[2]) || 1);
    const spec = { from: 'library', ids, min: k, max: k, action: 'handRestGrave', title: `Put ${m[2]} into your hand (the rest go to your graveyard)` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Knollspine Dragon: you're asked; Opp does it when that's more cards than it has.
  [/^you may discard your hand to draw as many cards as the damage dealt to the opponent this turn$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const n = other ? other.lostLife || 0 : 0;
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no damage dealt to the opponent this turn.`);
    if (ctx.chooseModes) { ctx.chooseModes([`Discard your hand to draw ${n} cards`, 'Keep your hand'], 1, ctx.self); return 'pause'; }
    if (n > g.zones.hand.length) runEffect(g, `discard your hand to draw ${n} cards`, ctx);
  }, (m, ctx) => !!ctx.other],
  // Living Death: each player's graveyard creatures come back, the creatures on the battlefield go to the graveyard.
  [/^living death$/i, (g, m, ctx) => {
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const back = tables.map(t => { const ids = t.zones.graveyard.filter(iid => G.isCreature(t.cards[iid]) || isA(t.cards[iid], 'creature')); ids.forEach(iid => G.move(t, iid, 'exile')); return ids; });
    tables.forEach(t => creatures(t).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); sacrificed(gameOf(g, ctx), t, c, defOfCtx(ctx), null); }));
    tables.forEach((t, i) => back[i].forEach(iid => { if (t.cards[iid] && t.cards[iid].zone === 'exile') G.move(t, iid, 'battlefield', { put: true }); }));
    G.log(g, `${nameOfSrc(ctx)}: ${back.map(b => b.length).join(' and ')} creature card${back.flat().length === 1 ? '' : 's'} came back; the others were sacrificed.`);
  }],
  // Summons of Saruman: one instant or sorcery from the milled cards, cast for free (you pick; Opp its best).
  [/^cast an instant or sorcery card with mana value (\d+) or less from among the milled cards for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = (g.lastMilled || []).filter(iid => g.cards[iid] && g.cards[iid].zone === 'graveyard' && cardFits(g.cards[iid], 'instant or sorcery') && cmcOfInst(g.cards[iid], defOf) <= Number(m[1]));
    if (!ids.length) return G.log(g, `${nameOfSrc(ctx)}: no instant or sorcery to cast.`);
    const spec = { from: 'graveyard', ids, min: 0, max: 1, action: 'cast', title: 'Cast an instant or sorcery for free' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  [/^creatures can't be regenerated now$/i, () => { noRegenNow = true; }], // Decree of Pain (destroyAll)
  // Monstrosity of the Lake
  [/^tap all creatures your opponents control with an? ([\w+/-]+) counter on each$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const list = other ? creatures(other) : [];
    list.forEach(c => { c.tapped = true; c.tappedFor = null; G.counter(other, c.iid, m[1].toLowerCase(), 1, { effect: true }); });
    G.log(g, `${nameOfSrc(ctx)}: tapped ${list.length} creature${list.length === 1 ? '' : 's'}, each with a ${m[1]} counter.`);
  }, (m, ctx) => !!ctx.other],
  // Too Greedily, Too Deep: "That creature deals damage equal to its power to each other creature." (the one just put onto the battlefield)
  [/^that creature deals damage equal to its power to each other creature$/i, (g, m, ctx) => {
    const it = g.lastMoved && g.cards[g.lastMoved.iid];
    if (!it || it.zone !== 'battlefield') return;
    const n = Math.max(0, stats(it, factsOf(it, defOfCtx(ctx))).pow);
    damageEach(g, ctx, n, c => c !== it);
  }],
  // Treason of Isengard: "Put up to one target instant or sorcery card from your graveyard on top of your library."
  [/^put up to one target (.+?) card from your graveyard on top of your library$/i, (g, m, ctx) => {
    const spec = { from: 'graveyard', what: m[1], min: 0, max: 1, action: 'top', title: `Put up to one ${m[1]} card on top of your library` };
    if (!choiceIds(g, spec, ctx).length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    const best = choiceIds(g, spec, ctx).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    applyChoice(g, spec, [best], ctx);
  }],
  // Subjugate the Hobbits: "Gain control of each noncommander creature with mana value 3 or less."
  [/^gain control of each noncommander creature with mana value (\d+) or less$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const list = other ? creatures(other, c => !c.commander && cmcOfInst(c, defOfCtx(ctx)) <= Number(m[1])) : [];
    list.forEach(c => gainControl(other, c.iid, g, defOfCtx(ctx)));
    G.log(g, `${nameOfSrc(ctx)}: gained control of ${list.length ? andList(list.map(c => c.name)) : 'nothing'}.`);
  }, (m, ctx) => !!ctx.other],
  // Reanimate: "You lose life equal to that card's mana value." (the card it put onto the battlefield: g.lastMoved)
  [/^you lose life equal to that card's mana value$/i, (g, m, ctx) => {
    const n = g.lastMoved ? cmcOfInst(g.lastMoved, defOfCtx(ctx)) : 0;
    const game = gameOf(g, ctx);
    if (game) addLife(game, isOpps(game, g) ? 'opp' : 'you', -n);
    else g.life -= n;
    G.log(g, `${nameOfSrc(ctx)}: lost ${n} life.`);
  }],
  // Lord of the Nazgûl: "Wraiths you control have base power and toughness 9/9 until end of turn." (grantsOnce's basePTUntil)
  [/^(\w+?)s? you control have base power and toughness (\d+)\/(\d+) until end of turn$/i, (g, m, ctx) => {
    creatures(g, c => isA(c, singular(m[1]))).forEach(c => { c.basePTUntil = `${m[2]}/${m[3]}`; });
    refreshGrants(gameOf(g, ctx) || g, defOfCtx(ctx));
  }],
  // Marshal's Anthem unkicked: "return up to X target creature cards …" with X 0.
  [/^(?:return|put) up to 0 .+$/i, () => {}],
  // Genesis Wave (settleLotr): every permanent card that fits goes onto the battlefield.
  [/^the top (\d+) cards: permanents with mana value (\d+) or less onto the battlefield, the rest into your graveyard$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, Number(m[1]));
    const defOf = defOfCtx(ctx);
    const put = ids.filter(iid => !/\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine)) && cmcOfInst(g.cards[iid], defOf) <= Number(m[2]));
    put.forEach(iid => G.move(g, iid, 'battlefield', { put: true }));
    ids.filter(iid => !put.includes(iid)).forEach(iid => G.move(g, iid, 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: ${put.length} permanent${put.length === 1 ? '' : 's'} onto the battlefield, ${ids.length - put.length} into the graveyard.`);
  }],
  // Learn from the Past: "Target player shuffles their graveyard into their library." (its caster's own, for the cards in it)
  [/^target player shuffles their graveyard into their library$/i, (g, m, ctx) => {
    const n = g.zones.graveyard.length;
    [...g.zones.graveyard].forEach(iid => G.move(g, iid, 'library'));
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: shuffled ${n} card${n === 1 ? '' : 's'} from the graveyard into the library.`);
  }],
  // Field of Ruin (settleLotr)
  [/^each player fetches a basic land onto the battlefield$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) { autoSearch(t, { n: 1, what: 'basic land', to: 'battlefield', tapped: false, rest: null }, nameOfSrc(ctx), defOfCtx(ctx)); G.shuffle(t); }
  }],
  // Call for Aid (settleLotr): each of their creatures is yours, untapped and hasty, until end of turn (returned at the end step); no attacks.
  [/^borrow all creatures your opponents control until end of turn, but you can't attack this turn$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const game = gameOf(g, ctx);
    if (!other || !game) return false;
    for (const c of creatures(other)) applyTarget(game, other, c, { action: 'threaten', what: 'creature', untapIt: true, kw: ['haste'] }, nameOfSrc(ctx), defOfCtx(ctx), g);
    g.noAttackTurn = g.turn;
    G.log(g, `${nameOfSrc(ctx)}: you can't attack this turn.`);
  }, (m, ctx) => !!ctx.other],
  // The Tarkir: Dragonstorm precons. Wall of Reverence: "you may gain life equal to the power of target creature you control" (your strongest).
  [/^(?:you )?gain life equal to the power of target creature you control$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = Math.max(0, ...creatures(g).map(c => stats(c, factsOf(c, defOf)).pow));
    runEffect(g, `you gain ${n} life`, ctx);
  }],
  // Wakestone Gargoyle, Assault Formation: "… can attack this turn as though they didn't have defender."
  [/^creatures you control with defender can attack this turn as though they didn't have defender$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    creatures(g, c => stats(c, factsOf(c, defOf)).kw.has('defender')).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), DEFENDER_ATTACKS])] }; });
    G.log(g, `${nameOfSrc(ctx)}: your creatures with defender can attack this turn.`);
  }],
  // Felothar (settleTdc; g.lastSacTough and lastSacPower: the sacrificed creature, app.js)
  [/^draw and discard by the sacrificed creature's toughness and power$/i, (g, m, ctx) => {
    const draw = g.lastSacTough || 0;
    const dump = g.lastSacPower || 0;
    return runEffect(g, [draw ? `draw ${draw} cards` : '', dump ? `discard ${dump} cards` : ''].filter(Boolean).join('. ') || 'keep your hand', ctx).length ? false : undefined;
  }],
  // Jaws of Defeat: "target opponent loses life equal to the difference between that creature's power and its toughness" (the creature that entered)
  [/^target opponent loses life equal to the difference between that creature's power and its toughness$/i, (g, m, ctx) => {
    const st = stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx)));
    const n = Math.abs(st.pow - st.tou);
    if (n) ctx.hitOpps(n);
    G.log(g, `${nameOfSrc(ctx)}: the opponent loses ${n} life.`);
  }, (m, ctx) => !!ctx.self && !!ctx.hitOpps],
  // Canopy Gargantuan: "put a number of +1/+1 counters on each other creature you control equal to that creature's toughness"
  [/^put a number of ([\w+/-]+) counters on each other creature you control equal to that creature's toughness$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    creatures(g, c => c !== ctx.self).forEach(c => { const n = Math.max(0, stats(c, factsOf(c, defOf)).tou); if (n) G.counter(g, c.iid, m[1].toLowerCase(), n, { effect: true }); });
  }],
  // Colfenor's Urn (settleTdc): back once three are exiled with it (cardMoved exiles them).
  [/^sacrifice this artifact for the cards exiled with it once there are (\w+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    const game = gameOf(g, ctx);
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const held = tables.flatMap(t => t.zones.exile.map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c.exiledWith === me.iid);
    if (held.length < toNumber(m[1]) || me.zone !== 'battlefield') return;
    G.move(g, me.iid, 'graveyard');
    if (game) sacrificed(game, g, me, defOfCtx(ctx), ctx);
    held.forEach(x => { delete x.c.exiledWith; G.move(x.t, x.c.iid, 'battlefield', { put: true }); });
    G.log(g, `${me.name}: sacrificed; ${andList(held.map(x => x.c.name))} returned to the battlefield.`);
  }, (m, ctx) => !!ctx.self],
  // Velomachus Lorehold (settleTdc): one instant or sorcery from the top cards, cast for free (you pick; Opp its best); the rest on the bottom.
  [/^cast an instant or sorcery card with mana value (\d+) or less from the top (\w+) cards for free, the rest on the bottom$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, toNumber(m[2]));
    const ids = top.filter(iid => cardFits(g.cards[iid], 'instant or sorcery') && cmcOfInst(g.cards[iid], defOf) <= Number(m[1]));
    const rest = () => G.shuffleArray(top.filter(iid => g.cards[iid] && g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (!ids.length) { rest(); return G.log(g, `${nameOfSrc(ctx)}: no instant or sorcery to cast; the cards go on the bottom.`); }
    const spec = { from: 'library', ids, min: 0, max: 1, action: 'cast', bottomRest: top, title: 'Cast an instant or sorcery for free (the rest go on the bottom)' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Frantic Search: "Untap up to three lands."
  [/^untap up to (\w+) lands$/i, (g, m, ctx) => {
    const list = permanents(g).filter(c => G.isLand(c) && c.tapped).slice(0, toNumber(m[1]));
    list.forEach(c => { c.tapped = false; c.tappedFor = null; });
    G.log(g, `${nameOfSrc(ctx)}: untapped ${list.length} land${list.length === 1 ? '' : 's'}.`);
  }],
  // Baral and Kari Zev (settleTdc): a cheaper spell sharing a card type, from your hand for free (you pick or skip; Opp its best), or a token.
  [/^cast a smaller spell of the same type from your hand for free, or else create (.+)$/i, (g, m, ctx) => {
    const spell = ctx.castSpell;
    const defOf = defOfCtx(ctx);
    const types = c => CARD_TYPE_NAMES.filter(k => k !== 'kindred' && new RegExp(`\\b${k}\\b`, 'i').test(front(c.typeLine || '')));
    const ids = spell ? g.zones.hand.filter(iid => { const c = g.cards[iid]; return !G.isLand(c) && cmcOfInst(c, defOf) < cmcOfInst(spell, defOf) && types(c).some(k => types(spell).includes(k)); }) : [];
    const spec = { from: 'hand', ids, min: 0, max: 1, action: 'cast', elseThen: `create ${m[1]}`, title: 'Cast a cheaper spell of the same type for free (or skip for First Mate Ragavan)' };
    if (!ids.length) return runEffect(g, spec.elseThen, ctx).length ? false : undefined;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }, (m, ctx) => TOKEN_TEXT.test(`create ${m[1]}`)],
  // Shiko and Narset (settleTdc): an instant or sorcery that targets is copied (spellResolve); otherwise draw a card.
  [/^copy that spell if it targets, or else draw a card$/i, (g, m, ctx) => {
    const spell = ctx.castSpell;
    const text = spell ? oracleText(spell, defOfCtx(ctx)) : '';
    if (spell && /\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && /\btarget\b/i.test(text)) { spell.extraCopies = (spell.extraCopies || 0) + 1; G.log(g, `${nameOfSrc(ctx)}: ${spell.name} is copied.`); }
    else G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
  }],
  // Sublime Epiphany: "Counter target activated or triggered ability." (abilities resolve at once here: nothing to counter)
  [/^counter target activated or triggered ability$/i, (g, m, ctx) => G.log(g, `${nameOfSrc(ctx)}: no ability waiting to be countered.`)],
  // Expansion, Narset's Reversal: "Copy target instant or sorcery spell (with mana value 4 or less)" — Opp's spell waiting for your answer is
  // copied for you (its text runs as yours); Narset's Reversal also returns it to Opp's hand.
  [/^copy target instant or sorcery spell(?: with mana value (\d+) or less)?(, then return it to its owner's hand)?$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const s = game && game.bot && game.bot.s;
    const st = s && s.stack;
    const spell = st && s.cards[st.iid];
    if (!spell || g !== game || !/\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) || (m[1] && cmcOfInst(spell, defOfCtx(ctx)) > Number(m[1]))) return G.log(g, `${nameOfSrc(ctx)}: no spell to copy.`);
    runFor(game, game, { name: `${spell.name} (copy)` }, spellText(spell, defOfCtx(ctx)), 'copied', ctx, defOfCtx(ctx));
    if (m[2]) { delete s.stack; spell.zone = st.from; s.zones[st.from].push(spell.iid); if (st.from !== 'hand') G.move(s, spell.iid, 'hand'); G.log(s, `Opp's ${spell.name} went back to its hand.`); }
  }],
  // Transcendent Dragon (settleTdc): Opp's waiting spell is countered into your exile, castable for free.
  [/^counter the opponent's waiting spell into your exile to cast for free$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const s = game && game.bot && game.bot.s;
    const st = s && s.stack;
    if (!st || g !== game) return G.log(g, `${nameOfSrc(ctx)}: no spell to counter.`);
    const spell = s.cards[st.iid];
    delete s.stack;
    spell.zone = st.from;
    s.zones[st.from].push(spell.iid);
    const c = takeCard(s, spell.iid, game, 'exile', { defOf: defOfCtx(ctx), quiet: true });
    c.playable = { free: true };
    G.log(game, `${nameOfSrc(ctx)}: countered Opp's ${spell.name}; you may cast it for free this turn.`);
  }],
  // Compulsive Research (settleTdc): a land if there's one in hand (picked for you), otherwise two cards.
  [/^discard (\w+) cards unless you discard a land card$/i, (g, m, ctx) => {
    const land = g.zones.hand.find(iid => G.isLand(g.cards[iid]));
    if (land) { G.move(g, land, 'graveyard'); return G.log(g, `${nameOfSrc(ctx)}: discarded ${g.cards[land].name}.`); }
    return runEffect(g, `discard ${m[1]} cards`, ctx).length ? false : undefined;
  }],
  // Manaform Hellkite: "Exile that token at the beginning of the next end step." (the token just made: ctx.made)
  [/^exile that token at the beginning of the next end step$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    (ctx.made || []).filter(iid => g.cards[iid] && g.cards[iid].token).forEach(iid => atNextEnd(game, g, { exile: iid, why: g.cards[iid].name }));
  }],
  // Mobilize N (plainLine): N 1/1 red Warriors, tapped and attacking, sacrificed at the next end step.
  [/^mobilize (\d+)$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    if (!n) return;
    const joined = triggerTokens(g, ctx.self || { name: nameOfSrc(ctx) }, `create ${n} 1/1 red Warrior creature token${n === 1 ? '' : 's'}${n === 1 ? " that's" : ' that are'} tapped and attacking`, 'attacks') || [];
    joined.forEach(iid => { g.cards[iid].attacking = true; atNextEnd(gameOf(g, ctx) || g, g, { sacrifice: iid, name: g.cards[iid].name }); });
    ctx.joined = [...(ctx.joined || []), ...joined];
  }],
  // Mentor (plainLine): a +1/+1 counter on the strongest attacking creature with less power than this one.
  [/^mentor$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const me = ctx.self;
    const pow = c => stats(c, factsOf(c, defOf)).pow;
    const pick = creatures(g, c => c.attacking && c !== me && pow(c) < pow(me)).sort((a, b) => pow(b) - pow(a))[0];
    if (pick) { G.counter(g, pick.iid, '+1/+1', 1, { effect: true }); G.log(g, `${me.name} mentors ${pick.name}.`); }
  }, (m, ctx) => !!ctx.self],
  // Fabricate N (plainLine): you choose; Opp makes the tokens.
  [/^fabricate (\d+)$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    const modes = [`Put ${n} +1/+1 counters on this creature`, `Create ${n} 1/1 colorless Servo artifact creature tokens`];
    if (ctx.chooseModes) { ctx.chooseModes(modes, 1, ctx.self); return 'pause'; }
    return runEffect(g, modes[1], ctx).length ? false : undefined;
  }, (m, ctx) => !!ctx.self],
  // Legion Warboss, Loyal Apprentice: "That token gains haste until end of turn." (the one just made)
  [/^that token gains haste until end of turn$/i, (g, m, ctx) => {
    (ctx.made || []).map(iid => g.cards[iid]).filter(c => c && c.token).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; });
  }],
  // Zurgo (settleTdc; ctx.leftCard: the token that left)
  // Grist, the Plague Swarm's +1: "Put a deathtouch counter on the token if a black card was milled this way." (the newest token; game.js's lastMilled)
  [/^put an? ([\w+/-]+) counter on the token if an? (white|blue|black|red|green) card was milled this way$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const tok = permanents(g).filter(c => c.token).sort((a, b) => Number(String(b.iid).slice(1)) - Number(String(a.iid).slice(1)))[0];
    const hit = (g.lastMilled || []).some(iid => g.cards[iid] && colorsOfInst(g.cards[iid], defOf).includes(PRO_COLORS[m[2].toLowerCase()]));
    if (tok && hit) G.counter(g, tok.iid, m[1].toLowerCase(), 1, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: ${tok && hit ? `a ${m[1]} counter on ${tok.name}` : `no ${m[2]} card was milled`}.`);
  }],
  // Grist, the Plague Swarm's −6: "For each creature card in your graveyard, create a token that's a copy of it, except it's a 1/1 black and
  // green Insect."
  [/^for each creature card in your graveyard, create a token that's a copy of it, except it's a (\d+)\/(\d+) black and green (\w+)$/i, (g, m, ctx) => {
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c && /\bcreature\b/i.test(front(c.typeLine)));
    for (const c of list) {
      const tok = G.copyAsToken(g, c.iid);
      if (!tok) continue;
      if (c.bot) tok.bot = { ...c.bot, power: m[1], toughness: m[2], colors: ['B', 'G'] };
      tok.retype = { types: m[3], pt: `${m[1]}/${m[2]}`, kw: [], lines: [] };
      tok.tokenColors = ['B', 'G'];
    }
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} 1/1 Insect cop${list.length === 1 ? 'y' : 'ies'} of the creature cards in the graveyard.`);
  }],
  // Tamiyo, Seasoned Scholar's −7: "Draw cards equal to half the number of cards in your library, rounded up."
  [/^draw cards equal to half the number of cards in your library, rounded up$/i, (g, m, ctx) => {
    G.drawCards(g, Math.ceil(g.zones.library.length / 2), isOpps(gameOf(g, ctx) || g, g));
  }],
  // Tamiyo, Seasoned Scholar's +2: "Until your next turn, whenever a creature attacks you or a planeswalker you control, it gets -1/-0 until end
  // of turn." (g.shrinkAttackers: declareAttack on the other table; game.js's nextTurn clears it)
  [/^until your next turn, whenever a creature attacks you or a planeswalker you control, it gets -(\d+)\/-0 until end of turn$/i, (g, m, ctx) => {
    g.shrinkAttackers = (g.shrinkAttackers || 0) + Number(m[1]);
    G.log(g, `${nameOfSrc(ctx)}: until your next turn, creatures attacking you get -${g.shrinkAttackers}/-0.`);
  }],
  // Errant, Street Artist: "Copy target spell you control that wasn't cast." Copies resolve as they're made here (there's no stack to hold
  // one), so there's never one to target.
  [/^copy target spell you control that wasn't cast$/i, (g, m, ctx) => { G.log(g, `${nameOfSrc(ctx)}: no copied spell is waiting to resolve, so nothing to copy.`); }],
  // Skrelv, Defector Mite (settleAlara)
  [/^another creature you control gains toxic (\d+), hexproof from and evasion against the opponent's main color this turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const other = otherOf(g, ctx);
    const c = creatures(g, x => x !== ctx.self).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no other creature.`);
    const tally = {};
    (other ? creatures(other) : []).forEach(x => colorsOfInst(x, defOf).forEach(k => { tally[k] = (tally[k] || 0) + 1; }));
    const color = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0] || 'B';
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'toxic', `hexproof from ${color}`, `evade color ${color}`])] };
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} gains toxic ${m[1]} and hexproof from {${color}}, and can't be blocked by {${color}} creatures this turn.`);
  }, (m, ctx) => !!ctx.self],
  // Mabel, Bitter Recluse: "remove up to three counters from another target creature or planeswalker" (the opponent's with the most counters,
  // or else your own with -1/-1 or stun counters)
  [/^remove up to (\w+) counters from another target creature or planeswalker$/i, (g, m, ctx) => {
    let n = toNumber(m[1]) || 0;
    const other = otherOf(g, ctx);
    const total = c => Object.values(c.counters || {}).reduce((k, v) => k + Math.max(0, v), 0);
    const fits = c => c !== ctx.self && (G.isCreature(c) || isPlaneswalker(c));
    const bad = ['-1/-1', 'stun'];
    const theirs = other ? permanents(other).filter(c => fits(c) && total(c) > 0).sort((a, b) => total(b) - total(a))[0] : null;
    const mine = permanents(g).filter(c => fits(c) && bad.some(k => (c.counters || {})[k] > 0))[0];
    const pick = theirs ? { t: other, c: theirs } : mine ? { t: g, c: mine } : null;
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no counters to remove.`);
    const kinds = Object.keys(pick.c.counters).filter(k => pick.t === g ? bad.includes(k) : true).sort((a, b) => (b === 'loyalty' || b === '+1/+1') - (a === 'loyalty' || a === '+1/+1'));
    const gone = [];
    for (const k of kinds) while (n > 0 && (pick.c.counters[k] || 0) > 0) { G.counter(pick.t, pick.c.iid, k, -1); n--; gone.push(k); }
    G.log(g, `${nameOfSrc(ctx)}: removed ${gone.length} counter${gone.length === 1 ? '' : 's'} from ${pick.c.name}.`);
  }],
  // Stiltzkin, Moogle Merchant (settleAlara): your least useful other permanent goes to the opponent, and you draw.
  [/^give your least useful other permanent to target opponent, drawing a card$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const pick = permanents(g).filter(c => c !== ctx.self && !c.commander).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!other || !pick) return G.log(g, `${nameOfSrc(ctx)}: nothing to give.`);
    gainControl(g, pick.iid, other, defOf);
    G.log(g, `${nameOfSrc(ctx)}: the opponent gains control of ${pick.name}.`);
    G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
  }, (m, ctx) => !!ctx.other],
  // Frodo, Sauron's Bane (its Rogue's): "that player loses the game if the Ring has tempted you four or more times this game. Otherwise, the
  // Ring tempts you." (losing the game: all of their life)
  [/^that player loses the game if the ring has tempted you (\w+) or more times this game, or else the ring tempts you$/i, (g, m, ctx) => {
    if ((g.ringTempts || 0) < toNumber(m[1])) return runEffect(g, 'the Ring tempts you', ctx);
    G.log(g, `${nameOfSrc(ctx)}: the Ring has tempted ${isOpps(gameOf(g, ctx) || g, g) ? 'Opp' : 'you'} ${g.ringTempts} times, so that player loses the game.`);
    ctx.hitOpps(Math.max(1, g.oppLife || 0));
  }, (m, ctx) => !!ctx.hitOpps],
  [/^draw a card if the token was attacking, or else each opponent loses (\w+) life$/i, (g, m, ctx) => {
    if (ctx.leftCard && ctx.leftCard.attacking) return void G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
    ctx.hitOpps(toNumber(m[1]));
  }, (m, ctx) => !!ctx.hitOpps],
  // Eliminate the Competition (settleTdc): you pick the creatures (Opp its least useful, as many as it has targets for); then that many targets.
  [/^sacrifice any number of creatures to destroy that many target creatures$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const most = Math.min(creatures(g).length, other ? creatures(other).length : 0);
    if (!most) return G.log(g, `${nameOfSrc(ctx)}: nothing to sacrifice or destroy.`);
    const spec = { from: 'battlefield', mine: true, what: 'creature', min: 0, max: most, action: 'sacrifice', thenN: 'destroy N target creatures', title: 'Sacrifice any number of creatures (that many of theirs are destroyed)' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }, (m, ctx) => !!ctx.target],
  // Bitter Triumph (settleTdc): you choose; Opp pays life while it has more than 10.
  [/^discard a card or pay (\w+) life$/i, (g, m, ctx) => {
    if (ctx.chooseModes) { ctx.chooseModes(['Discard a card', `Pay ${m[1]} life`], 1, ctx.self); return 'pause'; }
    const game = gameOf(g, ctx);
    const life = game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life;
    return runEffect(g, life > 10 || !g.zones.hand.length ? `you lose ${m[1]} life` : 'discard a card', ctx).length ? false : undefined;
  }],
  [/^pay (\w+) life$/i, (g, m, ctx) => runEffect(g, `you lose ${m[1]} life`, ctx).length ? false : undefined],
  // Neriv (settleTdc)
  [/^exile a card from the top of your library for each differently named token you control, playable this turn$/i, (g, m, ctx) => {
    const n = new Set(permanents(g).filter(c => c.token).map(c => c.name)).size;
    const got = g.zones.library.slice(0, n).map(iid => g.cards[iid]);
    got.forEach(c => { G.move(g, c.iid, 'exile'); c.playable = {}; });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${got.length}; you may play ${got.length === 1 ? 'it' : 'them'} this turn.`);
  }],
  // Within Range (settleTdc)
  [/^each opponent loses life equal to the number of attacking creatures you control$/i, (g, m, ctx) => {
    const n = creatures(g, c => c.attacking).length;
    if (n) ctx.hitOpps(n);
  }, (m, ctx) => !!ctx.hitOpps],
  // Kaya, Geist Hunter's −2 (settleTdc; game.js's tokenCount: s.tokensTwiceTurn)
  [/^double the tokens you create this turn$/i, (g, m, ctx) => { g.tokensTwiceTurn = g.turn; G.log(g, `${nameOfSrc(ctx)}: tokens you create this turn are doubled.`); }],
  // Kaya's −6: "Exile all cards from all graveyards" (counted for "… for each card exiled this way")
  [/^exile all cards from all graveyards$/i, (g, m, ctx) => {
    let n = 0;
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) { n += t.zones.graveyard.length; [...t.zones.graveyard].forEach(iid => G.move(t, iid, 'exile')); }
    g.wayCount = n;
  }],
  // Gix (settleTdc): the opponent's top cards, yours to play for free while they stay exiled.
  [/^exile the top (\d+|x) cards of the opponent's library for you to play for free$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    if (!other) return false;
    const got = other.zones.library.slice(0, Number(m[1]) || 0) // X: app.js fills in the number discarded.map(iid => takeCard(other, iid, g, 'exile', { defOf: defOfCtx(ctx), quiet: true }));
    got.forEach(c => { c.playable = { forever: true, free: true }; });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${got.length} of the opponent's cards; you may play them for free.`);
  }, (m, ctx) => !!ctx.other],
  // Ogre Battledriver: "that creature gets +2/+0 and gains haste until end of turn" (the creature that entered: ctx.self)
  [/^that creature gets ([+-]\d+)\/([+-]\d+) and gains ([a-z ,]+) until end of turn$/i, (g, m, ctx) => {
    const c = ctx.self;
    pumpBy(c, Number(m[1]), Number(m[2]));
    c.pump.kw = [...new Set([...(c.pump.kw || []), ...kwWords(m[3])])];
  }, (m, ctx) => !!ctx.self],
  // Meren of Clan Nel Toth: "you get an experience counter"; its end step (settleTdc): back to the battlefield if its mana value fits, else to your hand.
  [/^you get an? (\w+) counters?$/i, (g, m, ctx) => { g.experience = (g.experience || 0) + 1; G.log(g, `${nameOfSrc(ctx)}: ${g.experience} experience counter${g.experience === 1 ? '' : 's'}.`); }],
  [/^return a creature card from your graveyard by your experience$/i, (g, m, ctx) => {
    const spec = { from: 'graveyard', what: 'creature', min: 1, max: 1, action: 'meren', title: `Choose a creature card (mana value ${g.experience || 0} or less comes back to the battlefield; others to your hand)` };
    if (!choiceIds(g, spec, ctx).length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    const ids = choiceIds(g, spec, ctx).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf));
    applyChoice(g, spec, [ids.find(iid => cmcOfInst(g.cards[iid], defOf) <= (g.experience || 0)) || ids[0]], ctx);
  }],
  // Consuming Aberration (settleTdc)
  [/^each opponent mills until they mill a land card$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    if (!other) return false;
    let n = 0;
    while (other.zones.library.length) { const top = other.cards[other.zones.library[0]]; G.mill(other, 1); n++; if (G.isLand(top)) break; }
    G.log(g, `${nameOfSrc(ctx)}: the opponent milled ${n}.`);
  }, (m, ctx) => !!ctx.other],
  // Tasigur: "return a nonland card of an opponent's choice from your graveyard to your hand" (the cheapest one)
  [/^return a nonland card of an opponent's choice from your graveyard to your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pick = g.zones.graveyard.filter(iid => !G.isLand(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[a], defOf) - cmcOfInst(g.cards[b], defOf))[0];
    if (pick) { G.move(g, pick, 'hand'); G.log(g, `${nameOfSrc(ctx)}: the opponent chose ${g.cards[pick].name}.`); }
  }],
  // Jarad: "Each opponent loses life equal to the sacrificed creature's power." (app.js's cost: lastSacPower)
  [/^each opponent loses life equal to the sacrificed creature's power$/i, (g, m, ctx) => { const n = g.lastSacPower || 0; if (n) ctx.hitOpps(n); }, (m, ctx) => !!ctx.hitOpps],
  // Disciple of Bolas (settleTdc): you pick another creature (Opp its least useful); life and cards for its power.
  [/^sacrifice another creature for life and cards equal to its power$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', mine: true, what: 'creature', min: 1, max: 1, action: 'sacrifice', thenPower: 'you gain N life. draw N cards', title: 'Sacrifice another creature (you gain life and draw cards equal to its power)' };
    spec.ids = choiceIds(g, spec, ctx).filter(iid => !(ctx.self && iid === ctx.self.iid));
    if (!spec.ids.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Grisly Salvage, Satyr Wayfinder, Shigeki (settleTdc): one card that fits to your hand (or onto the battlefield tapped), the rest into the graveyard.
  [/^dig the top (\w+) cards: an? (.+?) card (into your hand|onto the battlefield tapped), the rest into your graveyard$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, toNumber(m[1]));
    const fits = ids.filter(iid => cardFits(g.cards[iid], m[2]));
    const spec = { from: 'library', ids: fits, rest: ids, min: 0, max: 1, action: 'handRestGrave', toBattlefield: /battlefield/i.test(m[3]), title: `You may take ${/^[aeiou]/i.test(m[2]) ? 'an' : 'a'} ${m[2]} card (the rest go to your graveyard)` };
    if (!fits.length) { ids.forEach(iid => G.move(g, iid, 'graveyard')); return; }
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Diviner of Mist (settleTdc): one from your graveyard for free, exiled once it resolves.
  [/^cast an instant or sorcery card with mana value (\d+) or less from your graveyard for free, exiled after$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = g.zones.graveyard.filter(iid => cardFits(g.cards[iid], 'instant or sorcery') && cmcOfInst(g.cards[iid], defOf) <= Number(m[1]));
    if (!ids.length) return;
    ids.forEach(iid => { g.cards[iid].exileAfterFree = true; });
    const spec = { from: 'graveyard', ids, min: 0, max: 1, action: 'cast', exileAfter: true, title: 'Cast an instant or sorcery from your graveyard for free (exiled after)' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Necromantic Selection (settleTdc): the best creature card that destroyAll just put into a graveyard.
  [/^return the best creature card destroyed this way to the battlefield under your control$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const tables = { you: gameOf(g, ctx) || g, opp: (gameOf(g, ctx) || g).bot && (gameOf(g, ctx) || g).bot.s };
    const pool = (g.destroyedWay || []).map(x => ({ t: tables[x.who], iid: x.iid })).filter(x => x.t && x.t.cards[x.iid] && x.t.cards[x.iid].zone === 'graveyard');
    const best = pool.sort((a, b) => cmcOfInst(b.t.cards[b.iid], defOf) - cmcOfInst(a.t.cards[a.iid], defOf))[0];
    if (!best) return;
    const c = best.t === g ? best.t.cards[best.iid] : takeCard(best.t, best.iid, g, 'exile', { defOf, quiet: true });
    G.move(g, c.iid, 'battlefield', { put: true });
    G.log(g, `${nameOfSrc(ctx)}: returned ${c.name} under your control.`);
  }],
  // Dauthi Voidwalker (settleTdc): the opponent's best card with a void counter, yours to play for free this turn.
  [/^play an opponent's card with a void counter for free this turn$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const pick = other && other.zones.exile.filter(iid => other.cards[iid].voidCounter).sort((a, b) => cmcOfInst(other.cards[b], defOf) - cmcOfInst(other.cards[a], defOf))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no card with a void counter.`);
    const c = takeCard(other, pick, g, 'exile', { defOf, quiet: true });
    c.playable = { free: true };
    G.log(g, `${nameOfSrc(ctx)}: you may play ${c.name} for free this turn.`);
  }, (m, ctx) => !!ctx.other],
  // Lord of the Forsaken's mana: "Spend this mana only to cast a spell from your graveyard." (not held to that here)
  [/^spend this mana only to cast a spell from your graveyard$/i, () => {}],
  // Eshki: "Eshki deals damage equal to Eshki's power to each opponent."
  [/^(.+?) deals damage equal to (.+?)'s power to each opponent$/i, (g, m, ctx) => {
    const n = Math.max(0, stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx))).pow);
    if (n) ctx.hitOpps(n, true);
    G.log(g, `${ctx.self.name}: ${n} damage to each opponent.`);
  }, (m, ctx) => !!ctx.self && !!ctx.hitOpps && isSelf(m[2], ctx.self)],
  // Territorial Hellkite (settleTdc): it attacked last turn, so it's tapped; otherwise it must attack.
  [/^this creature attacks this combat if able unless it attacked in your last combat, or else tap it$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (me.attackedTurn === g.turn - 1) { me.tapped = true; me.tappedFor = null; G.log(g, `${me.name} attacked last combat, so it's tapped.`); }
    else me.mustAttackUntil = g.turn;
  }, (m, ctx) => !!ctx.self],
  // Zenith Festival (settleTdc)
  [/^exile the top (\d+) cards of your library to play until the end of your next turn$/i, (g, m, ctx) => {
    const got = g.zones.library.slice(0, Number(m[1])).map(iid => g.cards[iid]);
    got.forEach(c => { G.move(g, c.iid, 'exile'); c.playable = { until: g.turn + 1 }; });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${got.length}; playable until the end of your next turn.`);
  }],
  // Ureni (settleTdc): one card that fits onto the battlefield (you pick; Opp its best), the rest on the bottom.
  // Loot, Exuberant Explorer: "… with mana value less than or equal to the number of lands you control" (m[3])
  [/^dig the top (\w+) cards for an? (.+?) card( with mana value up to the lands you control)? onto the battlefield, the rest on the bottom$/i, (g, m, ctx) => {
    const top = g.zones.library.slice(0, toNumber(m[1]));
    const lands = permanents(g).filter(G.isLand).length;
    const ids = top.filter(iid => cardFits(g.cards[iid], m[2]) && (!m[3] || cmcOfInst(g.cards[iid], defOfCtx(ctx)) <= lands));
    const spec = { from: 'library', ids, rest: top, min: 0, max: 1, action: 'toBattlefield', title: `You may put ${/^[aeiou]/i.test(m[2]) ? 'an' : 'a'} ${m[2]} card onto the battlefield (the rest go on the bottom)` };
    if (!ids.length) { G.shuffleArray(top).forEach(iid => G.move(g, iid, 'library', { bottom: true })); return; }
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Stormbreath Dragon (monstrosity's "When this creature becomes monstrous, …"): "it deals damage to each opponent equal to the number of cards in that player's hand"
  [/^it deals damage to each opponent equal to the number of cards in that player's hand$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const n = other ? other.zones.hand.length : 0;
    if (n) ctx.hitOpps(n, true);
    G.log(g, `${nameOfSrc(ctx)}: ${n} damage to the opponent.`);
  }, (m, ctx) => !!ctx.other && !!ctx.hitOpps],
  // Glorybringer (plainLine): exert it as it attacks (you're asked; Opp does when there's a target).
  [/^(?:you may )?exert this creature to (.+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || me.exertTurn === g.turn) return;
    const text = `${me.name} ${m[1].replace(/^deal\b/i, 'deals')}`; // "to deal 4 damage …" (plainLine keeps "deals")
    if (ctx.chooseModes) { ctx.chooseModes([`Exert ${me.name}: ${text}`, `Don't exert ${me.name}`], 1, me); return 'pause'; }
    runEffect(g, `exert ${me.name}: ${text}`, ctx);
  }, (m, ctx) => !!ctx.self],
  [/^exert (.+?): (.+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    me.exertTurn = g.turn;
    me.skipUntap = true;
    return runEffect(g, m[2], ctx).length ? false : undefined;
  }, (m, ctx) => !!ctx.self && canRunAll(m[2], ctx)],
  // Sarkhan, Soul Aflame: "you may have Sarkhan become a copy of it until end of turn, except its name is Sarkhan, Soul Aflame and it's legendary
  // in addition to its other types" (it: the Dragon that just entered, the newest one)
  [/^have (.+?) become a copy of it until end of turn, except its name is (.+?) and it's legendary in addition to its other types$/i, (g, m, ctx) => {
    const me = ctx.self;
    const d = permanents(g).filter(c => c !== me && isA(c, 'dragon')).sort((a, b) => (b.enteredTurn || 0) - (a.enteredTurn || 0) || g.zones.battlefield.indexOf(b.iid) - g.zones.battlefield.indexOf(a.iid))[0];
    if (!d || !me || me.zone !== 'battlefield' || me.original) return;
    me.original = { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null };
    me.id = d.id;
    me.copiedName = d.name;
    me.typeLine = /\blegendary\b/i.test(front(d.typeLine)) ? front(d.typeLine) : `Legendary ${front(d.typeLine)}`;
    me.copyUntil = g.turn; // itself again at end of turn (G.endOfTurn)
    if (d.bot) me.bot = d.bot;
    G.log(g, `${me.name} is a copy of ${d.name} until end of turn.`);
  }, (m, ctx) => !!ctx.self],
  // Hellkite Courser: "you may put a commander you own from the command zone onto the battlefield. It gains haste. Return it to the command zone
  // at the beginning of the next end step." (the best one)
  [/^(?:you may )?put a commander you own from the command zone onto the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.command.map(iid => g.cards[iid]).filter(x => x.commander && !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no commander in the command zone.`);
    G.move(g, c.iid, 'battlefield', { put: true });
    g.lastMoved = c;
    G.log(g, `${nameOfSrc(ctx)}: put ${c.name} onto the battlefield.`);
  }],
  [/^the commander gains haste until it returns to the command zone at the next end step$/i, (g, m, ctx) => {
    const c = g.lastMoved && g.cards[g.lastMoved.iid];
    if (!c || c.zone !== 'battlefield') return;
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] };
    atNextEnd(gameOf(g, ctx) || g, g, { bounce: c.iid, why: nameOfSrc(ctx), toCommand: true });
  }],
  // Harbinger of the Hunt: "This creature deals 1 damage to each other creature with flying."
  [/^(?:this creature|.+?) deals (\d+) damage to each other creature with flying$/i, (g, m, ctx) => {
    damageEach(g, ctx, Number(m[1]), c => c !== ctx.self && stats(c, factsOf(c, defOfCtx(ctx))).kw.has('flying'));
  }, (m, ctx) => !!ctx.self],
  // Fiend Hunter's leaves-the-battlefield trigger: the card it exiled comes back (applyTarget marked it exiledUntil; cardMoved).
  [/^return the exiled card to the battlefield under its owner's control$/i, () => {}],
  // Elven Farsight (settleLotr)
  [/^draw a card if the top card of your library is an? (\w+) card$/i, (g, m, ctx) => {
    const top = g.cards[g.zones.library[0]];
    G.log(g, `${nameOfSrc(ctx)}: revealed ${top ? top.name : 'nothing'}.`);
    if (top && cardFits(top, m[1])) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
  }],
  // Song of Eärendil: "Put a flying counter on each creature you control without flying."
  [/^put an? ([a-z ]+?) counter on each creature you control without ([a-z ]+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = creatures(g).filter(c => !stats(c, factsOf(c, defOf)).kw.has(m[2].toLowerCase()));
    list.forEach(c => G.counter(g, c.iid, m[1].toLowerCase(), 1, { effect: true }));
    G.log(g, `${nameOfSrc(ctx)}: a ${m[1]} counter on ${list.length} creature${list.length === 1 ? '' : 's'}.`);
  }],
  // Sylvan Offering (settleLotr): "each opponent creates …"
  [/^each opponent creates (.+)$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    if (!other) return false;
    const game = gameOf(g, ctx) || g;
    triggerTokens(other, { name: nameOfSrc(ctx), bot: isOpps(game, other) ? {} : undefined }, `create ${m[1]}`, 'effect');
  }, (m, ctx) => !!ctx.other && TOKEN_TEXT.test(`create ${m[1]}`)],
  // Devastation Tide: "Return all nonland permanents to their owners' hands." (tokens are gone; commanders go to the command zone)
  [/^return all nonland permanents to their owners' hands$/i, (g, m, ctx) => {
    let k = 0;
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      for (const c of permanents(t).filter(p => !G.isLand(p))) { G.move(t, c.iid, c.commander ? 'command' : 'hand'); k++; }
    }
    G.log(g, `${nameOfSrc(ctx)}: returned ${k} nonland permanent${k === 1 ? '' : 's'} to their owners' hands.`);
  }],
  [/^(?:you )?put (a|an|one|two|three|\d+) ([\w+/-]+) counters? on your ring-bearer$/i, (g, m, ctx) => {
    const c = g.ringBearer && g.cards[g.ringBearer];
    if (!c || c.zone !== 'battlefield') return;
    G.counter(g, c.iid, m[2].toLowerCase(), toNumber(m[1]), { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: ${m[1]} ${m[2]} counter${toNumber(m[1]) === 1 ? '' : 's'} on ${c.name}, the Ring-bearer.`);
  }],
  // ---- "vampires" (Edgar Markov; settleVampires) ----
  // Henrika, Infernal Seer: "Each creature you control with flying, deathtouch, and/or lifelink gets +1/+0 until end of turn."
  [/^each creature you control with ([a-z ,/]+?) gets ([+-]\d+)\/([+-]\d+) until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const kws = m[1].toLowerCase().split(/\s*,\s*(?:and\/or\s+|and\s+|or\s+)?|\s+(?:and\/or|and|or)\s+/).filter(Boolean);
    const who = creatures(g, c => { const has = stats(c, factsOf(c, defOf)).kw; return kws.some(k => has.has(k)); });
    who.forEach(c => pumpBy(c, Number(m[2]), Number(m[3])));
    G.log(g, `${nameOfSrc(ctx)}: ${who.length} creature${who.length === 1 ? '' : 's'} with ${m[1]} get ${m[2]}/${m[3]} until end of turn.`);
  }, m => m[1].toLowerCase().split(/\s*,\s*(?:and\/or\s+|and\s+|or\s+)?|\s+(?:and\/or|and|or)\s+/).filter(Boolean).every(k => KEYWORDS.includes(k))],
  // Vito, Fanatic of Aclazotz (settleVampires): the first, second and third time it resolves each turn
  [/^by the times this ability resolved this turn: (.+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    const key = turnKey(g, ctx);
    me.resolved = me.resolved && me.resolved.turn === key ? { turn: key, n: me.resolved.n + 1 } : { turn: key, n: 1 };
    const part = m[1].split('; ')[me.resolved.n - 1];
    if (part && runEffect(g, part, ctx).length) return false;
  }, (m, ctx) => !!ctx.self],
  // All-Out Assault (settleVampires; attackWatch untaps them)
  [/^untap each creature you control when you next attack this turn$/i, (g, m, ctx) => { g.untapAtAttack = g.turn; }],
  // Edgar, Charmed Groom: "When Edgar dies, return it to the battlefield transformed under its owner's control."
  [/^return (?:it|him|her) to the battlefield transformed under (?:its|his|her) owner's control$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || me.zone !== 'graveyard' || !g.cards[me.iid]) return;
    G.move(g, me.iid, 'battlefield', { put: true });
    me.flipped = false;
    transformNow(g, me, defOfCtx(ctx));
  }, (m, ctx) => !!ctx.self],
  // Edgar Markov's Coffin: "Then if there are three or more bloodline counters on it, remove those counters and transform it."
  [/^(?:then )?if there are (\w+) or more ([\w+/-]+) counters on it, remove those counters and transform it$/i, (g, m, ctx) => {
    const me = ctx.self;
    const k = m[2].toLowerCase();
    if (!me || !((me.counters || {})[k] >= toNumber(m[1]))) return;
    G.counter(g, me.iid, k, -me.counters[k]);
    transformNow(g, me, defOfCtx(ctx));
  }, (m, ctx) => !!ctx.self],
  // Aegis of Honor: "The next time an instant or sorcery spell would deal damage to you this turn, that spell deals that damage to its controller
  // instead." (Opp's spells: oppCtx's hitOpps)
  [/^the next time an instant or sorcery spell would deal damage to you this turn, that spell deals that damage to its controller instead$/i, (g, m, ctx) => {
    const key = turnKey(g, ctx);
    g.aegis = { turn: key, n: (g.aegis && g.aegis.turn === key ? g.aegis.n : 0) + 1 };
  }],
  // ---- The 16–20-cards-left precons (settleBatch29) ----
  // Satya, Aetherflux Genius: the copy is kept at the next end step if there's the energy (runAtEnd's keepFor)
  [/^a tapped and attacking copy of your best other nontoken creature, kept at the next end step for energy equal to its mana value$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const from = creatures(g, c => c !== ctx.self && !c.token).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!from) return G.log(g, `${nameOfSrc(ctx)}: no other nontoken creature to copy.`);
    const tok = G.copyAsToken(g, from.iid);
    if (!tok) return;
    if (from.bot) tok.bot = from.bot;
    tok.tapped = true;
    tok.tappedFor = null;
    tok.attacking = true;
    ctx.joined = [...(ctx.joined || []), tok.iid];
    atNextEnd(gameOf(g, ctx) || g, g, { keepFor: tok.iid, energy: cmcOfInst(from, defOf), why: nameOfSrc(ctx) });
    G.log(g, `${nameOfSrc(ctx)}: a token copy of ${from.name}, tapped and attacking.`);
  }],
  // Filigree Racer (settleBatch29): flashback for its mana cost until end of turn (Past in Flames' tempFlashback)
  [/^your best (.+?) card in your graveyard gains flashback until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => cardFits(x, m[1])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} card in the graveyard.`);
    const f = factsOf(c, defOf);
    c.tempFlashback = f.manaCost || f.cost || '{0}';
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} can be cast from the graveyard this turn.`);
  }],
  // Localized Destruction: the amount of energy that keeps the most of your creatures (by worth), if any.
  [/^pay energy to make your creatures with that power indestructible until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pow = c => stats(c, factsOf(c, defOf)).pow;
    let best = 0;
    let worth = 0;
    for (let n = 1; n <= (g.energy || 0); n++) {
      const w = creatures(g, c => pow(c) === n).reduce((k, c) => k + worthOf(c, defOf), 0);
      if (w > worth) { best = n; worth = w; }
    }
    if (!best) return G.log(g, `${nameOfSrc(ctx)}: no energy paid.`);
    payEnergy(g, best);
    const saved = creatures(g, c => pow(c) === best);
    saved.forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'indestructible'])] }; });
    G.log(g, `${nameOfSrc(ctx)}: paid ${best} energy; ${saved.map(c => c.name).join(', ')} gained indestructible.`);
  }],
  // Jolted Awake (settleBatch29)
  [/^return your best (.+?) card your energy pays its mana value for from your graveyard to the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => cardFits(x, m[1]) && cmcOfInst(x, defOf) <= (g.energy || 0)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing the energy pays for (${g.energy || 0}).`);
    payEnergy(g, cmcOfInst(c, defOf));
    G.move(g, c.iid, 'battlefield', { put: true });
    G.log(g, `${nameOfSrc(ctx)}: paid ${cmcOfInst(c, defOf)} energy and returned ${c.name} to the battlefield.`);
  }],
  // Amped Raptor (settleBatch29): the card stays exiled when there isn't the energy.
  [/^exile from the top of your library to a nonland card and cast it for energy equal to its mana value$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let c = null;
    while (g.zones.library.length) {
      const iid = g.zones.library[0];
      G.move(g, iid, 'exile');
      if (!G.isLand(g.cards[iid])) { c = g.cards[iid]; break; }
    }
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no nonland card.`);
    const cost = cmcOfInst(c, defOf);
    if ((g.energy || 0) < cost) return G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}; not enough energy to cast it (${g.energy || 0} of ${cost}).`);
    payEnergy(g, cost);
    G.log(g, `${nameOfSrc(ctx)}: paid ${cost} energy to cast ${c.name}.`);
    castFree(g, c, ctx, defOf);
  }],
  // Hourglass of the Lost: "Return each nonland permanent card with mana value X from your graveyard to the battlefield." (X filled in)
  [/^return each (.+?) card with mana value (\d+) from your graveyard to the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => cardFits(c, m[1]) && cmcOfInst(c, defOf) === Number(m[2]));
    list.forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length} card${list.length === 1 ? '' : 's'} with mana value ${m[2]} to the battlefield.`);
  }],
  // Champion (plainLine): your least valuable other one is exiled until this leaves (cardMoved); with none, this is sacrificed.
  [/^champion an? (\w+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const me = ctx.self;
    const pick = permanents(g).filter(c => c !== me && cardFits(c, m[1])).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!pick) { G.move(g, me.iid, 'graveyard'); return G.log(g, `${me.name}: no other ${m[1]} to champion, so it was sacrificed.`); }
    G.move(g, pick.iid, 'exile');
    g.champions = { ...g.champions, [me.iid]: pick.iid };
    G.log(g, `${me.name} championed ${pick.name} (exiled until it leaves).`);
  }, (m, ctx) => !!ctx.self],
  // Ezuri, Renegade Leader: "Regenerate another target Elf." (your best one without a shield yet)
  [/^regenerate another target (\w+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x !== ctx.self && isA(x, m[1])).sort((a, b) => (a.regen || 0) - (b.regen || 0) || worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no other ${m[1]} to regenerate.`);
    c.regen = (c.regen || 0) + 1;
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} will regenerate.`);
  }],
  // Grave Sifter: each player names the creature type most common in their graveyard and takes those cards back.
  [/^each player chooses a creature type and returns any number of cards of that type from their graveyard to their hand$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const n = {};
      t.zones.graveyard.map(iid => t.cards[iid]).filter(c => G.isCreature(c)).forEach(c => creatureTypes(c).forEach(k => { n[k] = (n[k] || 0) + 1; }));
      const type = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
      if (!type) continue;
      const back = t.zones.graveyard.map(iid => t.cards[iid]).filter(c => isA(c, type));
      back.forEach(c => G.move(t, c.iid, 'hand'));
      G.log(t, `${nameOfSrc(ctx)}: ${type}s chosen; ${back.length} card${back.length === 1 ? '' : 's'} back to the hand.`);
    }
  }],
  // Terastodon (settleBatch29): the opponent's three costliest noncreature permanents, each a 3/3 Elephant for its controller.
  [/^destroy up to three noncreature permanents, each one's controller a 3\/3 green elephant for each$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    if (!o) return false;
    const list = permanents(o).filter(c => !G.isCreature(c) && !stats(c, factsOf(c, defOf)).kw.has('indestructible') && !stats(c, factsOf(c, defOf)).kw.has('hexproof'))
      .sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 3).filter(c => !G.isLand(c) || cmcOfInst(c, defOf) > 0);
    list.forEach(c => G.move(o, c.iid, 'graveyard'));
    if (list.length) runEffect(o, `create ${list.length} 3/3 green Elephant creature tokens`, { self: { name: nameOfSrc(ctx) }, defOf, other: g });
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${list.map(c => c.name).join(', ') || 'nothing'}; the opponent got ${list.length} Elephant${list.length === 1 ? '' : 's'}.`);
  }, (m, ctx) => !!ctx.other],
  // Wave of Vitriol, From the Ashes (settleBatch29): a basic land (tapped, for Wave of Vitriol) for each land that went, on every table.
  [/^each player (sacrifices|loses) all (.+?), a basic land( tapped)? for each land$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const kinds = m[2].split(/,\s*(?:and\s+)?|\s+and\s+/).map(k => singular(k.trim()));
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const gone = permanents(t).filter(c => kinds.some(k => (k === 'nonbasic land' ? G.isLand(c) && !/\bbasic\b/i.test(c.typeLine || '') : cardFits(c, k)))
        && !(m[1] === 'loses' && stats(c, factsOf(c, defOf)).kw.has('indestructible')));
      gone.forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
      const lands = gone.filter(c => G.isLand(c)).length;
      let found = 0;
      for (let i = 0; i < lands; i++) {
        const iid = t.zones.library.find(x => G.isLand(t.cards[x]) && /\bbasic\b/i.test(t.cards[x].typeLine || ''));
        if (!iid) break;
        G.move(t, iid, 'battlefield', { put: true });
        if (m[3]) t.cards[iid].tapped = true;
        found++;
      }
      if (found) G.shuffle(t);
      G.log(t, `${nameOfSrc(ctx)}: ${gone.length} permanent${gone.length === 1 ? '' : 's'} went; ${found} basic land${found === 1 ? '' : 's'} put onto the battlefield.`);
    }
  }],
  // Praetor's Counsel: "You have no maximum hand size for the rest of the game." (s.noMaxHandGame: noMaxHand)
  [/^you have no maximum hand size for the rest of the game$/i, (g, m, ctx) => { g.noMaxHandGame = true; G.log(g, `${nameOfSrc(ctx)}: no maximum hand size for the rest of the game.`); }],
  // Haunted Fengraf, Moldgraf Monstrosity, Tomb Tyrant: "Return a creature card at random from your graveyard to your hand / the battlefield."
  [/^return (a|an|one|two|three) (.+?) cards? at random from your graveyard to (your hand|the battlefield)$/i, (g, m, ctx) => {
    const list = g.zones.graveyard.filter(iid => cardFits(g.cards[iid], singular(m[2])));
    G.shuffleArray(list);
    const picks = list.slice(0, toNumber(m[1]));
    picks.forEach(iid => G.move(g, iid, /hand/i.test(m[3]) ? 'hand' : 'battlefield', { put: true }));
    G.log(g, `${nameOfSrc(ctx)}: ${picks.map(iid => g.cards[iid].name).join(', ') || 'nothing'} at random, to ${/hand/i.test(m[3]) ? 'the hand' : 'the battlefield'}.`);
  }],
  // Karoo lands (Jungle Basin, Coral Atoll, Everglades): "sacrifice it unless you return an untapped Forest you control to its owner's hand";
  // Quickling: "… unless you return another creature you control …" (your least valuable one)
  [/^sacrifice (?:it|this \w+) unless you return (?:an untapped|another) (\w+) you control to its owner's hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const me = ctx.self;
    const back = permanents(g).filter(c => c !== me && cardFits(c, m[1]) && (G.isLand(c) ? !c.tapped : true)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (back) { G.move(g, back.iid, back.commander ? 'command' : 'hand'); return G.log(g, `${me.name}: returned ${back.name} to the hand.`); }
    G.move(g, me.iid, 'graveyard');
    G.log(g, `${me.name}: nothing to return, so it was sacrificed.`);
  }, (m, ctx) => !!ctx.self],
  // Adapt N: "If this creature has no +1/+1 counters on it, put N +1/+1 counters on it."
  [/^adapt (\d+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    if ((me.counters || {})['+1/+1'] > 0) return G.log(g, `${me.name}: already has +1/+1 counters (adapt does nothing).`);
    G.counter(g, me.iid, '+1/+1', Number(m[1]), { effect: true });
    G.log(g, `${me.name} adapted: ${m[1]} +1/+1 counters.`);
  }, (m, ctx) => !!ctx.self],
  // Shipbreaker Kraken (settleBatch29): they stay tapped while it stays (frozenBy, held)
  [/^tap and hold the opponent's (\w+) best creatures while this stays$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const list = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, toNumber(m[1]));
    list.forEach(c => { c.tapped = true; c.tappedFor = null; c.frozenBy = { who: roleOf(g), iid: ctx.self.iid, held: true }; });
    G.log(g, `${nameOfSrc(ctx)}: tapped ${list.map(c => c.name).join(', ') || 'nothing'}; they don't untap while it stays.`);
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  // Elder Deep-Fiend (settleBatch29)
  [/^tap the opponent's (\w+) best untapped permanents$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const list = permanents(o).filter(c => !c.tapped).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || worthOf(b, defOf) - worthOf(a, defOf)).slice(0, toNumber(m[1]));
    list.forEach(c => { c.tapped = true; c.tappedFor = null; });
    G.log(g, `${nameOfSrc(ctx)}: tapped ${list.map(c => c.name).join(', ') || 'nothing'}.`);
  }, (m, ctx) => !!ctx.other],
  // Nezahal (settleBatch29): back from exile, tapped, at the next end step (runAtEnd's fromExile)
  [/^exile this creature, back tapped at the next end step$/i, (g, m, ctx) => {
    const me = ctx.self;
    G.move(g, me.iid, 'exile');
    atNextEnd(gameOf(g, ctx) || g, g, { fromExile: me.iid, tapped: true, why: me.name });
    G.log(g, `${me.name} was exiled until the next end step.`);
  }, (m, ctx) => !!ctx.self],
  // Scourge of Fleets: "return each creature your opponents control with toughness X or less to its owner's hand" (X filled in)
  [/^return each creature your opponents control with toughness (\d+) or less to its owner's hand$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const list = creatures(o, c => stats(c, factsOf(c, defOf)).tou <= Number(m[1]));
    list.forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'hand'));
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length} creature${list.length === 1 ? '' : 's'} to the opponent's hand.`);
  }, (m, ctx) => !!ctx.other],
  // Trench Behemoth: "target creature an opponent controls attacks during its controller's next combat phase if able" (read as goad: it attacks you)
  [/^target creature an opponent controls attacks during its controller's next combat phase if able$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = creatures(o, x => !x.goad).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature to make attack.`);
    goad(g, c);
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} attacks next combat if able.`);
  }, (m, ctx) => !!ctx.other],
  // Slinn Voda, Whelming Wave: "Return all creatures to their owners' hands except for Merfolk, Krakens, Leviathans, Octopuses, and Serpents."
  [/^return all creatures to their owners' hands except for (.+)$/i, (g, m, ctx) => {
    const keep = m[1].split(/,\s*(?:and\s+)?|\s+and\s+/).map(k => singular(k.trim()).toLowerCase()).filter(Boolean);
    let n = 0;
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      for (const c of creatures(t, x => !keep.some(k => isA(x, k)))) { G.move(t, c.iid, c.commander ? 'command' : 'hand'); n++; }
    }
    G.log(g, `${nameOfSrc(ctx)}: returned ${n} creature${n === 1 ? '' : 's'} to their owners' hands.`);
  }],
  // Vampire Hexmage: "Remove all counters from target permanent." (the opponent's permanent with the most)
  [/^remove all counters from target permanent$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const count = c => Object.values(c.counters || {}).reduce((a, b) => a + Math.max(0, b), 0);
    const c = o && permanents(o).filter(x => count(x) > 0).sort((a, b) => count(b) - count(a))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no counters to remove.`);
    Object.keys(c.counters).forEach(k => { if (c.counters[k] > 0) G.counter(o, c.iid, k, -c.counters[k]); });
    G.log(g, `${nameOfSrc(ctx)}: removed all counters from ${c.name}.`);
    if (isPlaneswalker(c) && !((c.counters || {}).loyalty > 0)) G.move(o, c.iid, 'graveyard');
  }],
  // Raving Dead: "that player loses half their life, rounded down"
  [/^that player loses half their life, rounded down$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game) return false;
    const who = isOpps(game, g) ? 'you' : 'opp';
    const n = Math.floor(Math.max(0, lifeOf(game, who)) / 2);
    addLife(game, who, -n);
    G.log(g, `${nameOfSrc(ctx)}: the opponent lost ${n} life (half).`);
  }],
  // Raving Dead (settleBatch29): "This creature attacks this combat if able."
  [/^(?:this creature|it) attacks this combat if able$/i, (g, m, ctx) => { ctx.self.mustAttackUntil = g.turn; }, (m, ctx) => !!ctx.self],
  // Xathrid Demon (settleBatch29)
  [/^sacrifice your weakest other creature, each opponent losing its power in life, or else tap this creature and lose (\d+) life$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const me = ctx.self;
    const c = creatures(g, x => x !== me).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    const game = gameOf(g, ctx);
    if (!c) {
      me.tapped = true;
      if (game) addLife(game, isOpps(game, g) ? 'opp' : 'you', -Number(m[1])); else g.life -= Number(m[1]);
      return G.log(g, `${me.name}: nothing to sacrifice; tapped and lost ${m[1]} life.`);
    }
    const p = Math.max(0, stats(c, factsOf(c, defOf)).pow);
    G.move(g, c.iid, c.commander ? 'command' : 'graveyard');
    if (game) addLife(game, isOpps(game, g) ? 'you' : 'opp', -p); else if (ctx.hitOpps) ctx.hitOpps(p);
    G.log(g, `${me.name}: sacrificed ${c.name}; the opponent lost ${p} life.`);
  }, (m, ctx) => !!ctx.self],
  // Infernal Offering (settleBatch29): each side's weakest creature, its best creature card back.
  [/^you and the opponent each (?:(sacrifice a creature to draw two cards; each )?returns?) a creature card from the graveyard to the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    if (m[1]) {
      for (const t of tables) {
        const c = creatures(t).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
        if (!c) continue;
        G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
        G.drawCards(t, 2, t !== g);
        G.log(t, `${nameOfSrc(ctx)}: sacrificed ${c.name} and drew two cards.`);
      }
    }
    for (const t of tables) {
      const c = t.zones.graveyard.map(iid => t.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
      if (c) { G.move(t, c.iid, 'battlefield', { put: true }); G.log(t, `${nameOfSrc(ctx)}: returned ${c.name} to the battlefield.`); }
    }
  }],
  // Aether Snap: "Remove all counters from all permanents and exile all tokens."
  [/^remove all counters from all permanents and exile all tokens$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      for (const c of permanents(t)) {
        if (c.token) { G.move(t, c.iid, 'exile'); continue; }
        Object.keys(c.counters || {}).forEach(k => { if (c.counters[k] > 0) G.counter(t, c.iid, k, -c.counters[k]); });
        if (isPlaneswalker(c)) G.move(t, c.iid, 'graveyard');
      }
    }
    G.log(g, `${nameOfSrc(ctx)}: removed all counters and exiled all tokens.`);
  }],
  // Profane Command: "Up to X target creatures gain fear until end of turn." (your best ones)
  [/^up to (\w+) target creatures gain ([a-z ]+?) until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const kws = kwWords(m[2]);
    const list = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, toNumber(m[1]));
    list.forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...kws])] }; });
    G.log(g, `${nameOfSrc(ctx)}: ${list.map(c => c.name).join(', ') || 'nothing'} gained ${m[2]}.`);
  }, m => kwWords(m[2]).length > 0],
  // Tragic Slip (settleBatch29): the bigger one with a death this turn (morbid)
  [/^target creature gets (-\d+\/-\d+) until end of turn, or (-\d+\/-\d+) if a creature died this turn$/i, (g, m, ctx) => {
    const died = [g, otherOf(g, ctx)].filter(Boolean).some(t => (t.deathsThisTurn || []).length);
    return runEffect(g, `target creature gets ${died ? m[2] : m[1]} until end of turn`, ctx).length ? false : undefined;
  }, (m, ctx) => !!ctx.target],
  // Malicious Affliction (settleBatch29): the spell's own lines again (not the ones about casting it), a target picked again.
  [/^copy this spell$/i, (g, m, ctx) => {
    const lines = oracleLines(ctx.self, defOfCtx(ctx)).filter(l => !/^(when|whenever|at)\b/i.test(l));
    G.log(g, `${nameOfSrc(ctx)}: copied.`);
    const left = runEffect(g, lines.join(' '), ctx);
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }, (m, ctx) => !!ctx.self && (ctx.self.id || ctx.self.bot)],
  // Sudden Spoiling (settleBatch29); Vedalken Humiliator
  [/^the opponent's creatures lose all abilities and are (\d+)\/(\d+) until end of turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    creatures(o).forEach(c => { c.becomes = { pt: `${m[1]}/${m[2]}`, types: [], kw: [], loseAll: true }; });
    G.log(g, `${nameOfSrc(ctx)}: the opponent's creatures lost all abilities and are ${m[1]}/${m[2]} until end of turn.`);
  }, (m, ctx) => !!ctx.other],
  // Wake the Dead (settleBatch29); its timing ("only during combat on an opponent's turn") isn't checked
  [/^cast this spell only during combat on an opponent's turn$/i, () => {}],
  [/^return (\d+) creature cards from your graveyard to the battlefield, sacrificed at the next end step$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, Number(m[1]));
    list.forEach(c => { G.move(g, c.iid, 'battlefield', { put: true }); atNextEnd(gameOf(g, ctx) || g, g, { sacrifice: c.iid, name: c.name }); });
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.map(c => c.name).join(', ') || 'nothing'} until the next end step.`);
  }],
  // Anikthea (settleBatch29)
  [/^exile your best non-aura enchantment card from your graveyard for a (\d+)\/(\d+) black zombie token copy$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => isA(x, 'enchantment') && !isA(x, 'aura')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no enchantment card to exile.`);
    G.move(g, c.iid, 'exile');
    const tok = G.copyAsToken(g, c.iid);
    if (!tok) return;
    tok.basePT = `${m[1]}/${m[2]}`;
    tok.tokenColors = ['B'];
    tok.typeLine = /\bcreature\b/i.test(tok.typeLine) ? tok.typeLine : tok.typeLine.replace(/^([^—]+?)(\s*—|$)/, '$1 Creature$2');
    if (!/\bzombie\b/i.test(tok.typeLine)) tok.typeLine = `${tok.typeLine}${tok.typeLine.includes('—') ? '' : ' —'} Zombie`;
    if (c.bot) tok.bot = { ...c.bot, power: m[1], toughness: m[2] };
    G.log(g, `${nameOfSrc(ctx)}: a ${m[1]}/${m[2]} Zombie token copy of ${c.name}.`);
  }],
  // Composer of Spring (settleBatch29): your best creature card with enough enchantments, else a land
  [/^put a land card, or a creature card with (\w+) enchantments, from your hand onto the battlefield tapped$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const many = permanents(g).filter(c => isA(c, 'enchantment')).length >= toNumber(m[1]);
    const hand = g.zones.hand.map(iid => g.cards[iid]);
    const c = (many && hand.filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]) || hand.find(x => G.isLand(x));
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to put onto the battlefield.`);
    G.move(g, c.iid, 'battlefield', { put: true });
    c.tapped = true;
    G.log(g, `${nameOfSrc(ctx)}: put ${c.name} onto the battlefield tapped.`);
  }],
  // The Mending of Dominaria, Struggle // Survive: shuffling graveyards back
  [/^(?:then )?(you shuffle|each player shuffles|shuffle) (?:your|their) graveyard into (?:your|their) library$/i, (g, m, ctx) => {
    const tables = /each player/i.test(m[1]) ? [g, otherOf(g, ctx)].filter(Boolean) : [g];
    tables.forEach(t => { [...t.zones.graveyard].forEach(iid => G.move(t, iid, 'library')); G.shuffle(t); });
    G.log(g, `${nameOfSrc(ctx)}: shuffled ${tables.length > 1 ? 'each graveyard into its library' : 'your graveyard into your library'}.`);
  }],
  // Battle for Bretagard (settleBatch29)
  [/^copy one of each artifact or creature token you control with a different name$/i, (g, m, ctx) => {
    const seen = new Set();
    const list = permanents(g).filter(c => c.token && (isA(c, 'artifact') || G.isCreature(c)) && !seen.has(c.name) && seen.add(c.name));
    list.forEach(c => { const tok = G.copyAsToken(g, c.iid); if (tok && c.bot) tok.bot = c.bot; });
    G.log(g, `${nameOfSrc(ctx)}: copied ${list.length} token${list.length === 1 ? '' : 's'}.`);
  }],
  // The Binding of the Titans (settleBatch29): creature cards first
  [/^exile the opponent's (\w+) best graveyard cards, (\d+) life for each creature card$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const list = o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, toNumber(m[1]));
    list.forEach(c => G.move(o, c.iid, 'exile'));
    const n = list.filter(c => G.isCreature(c)).length * Number(m[2]);
    if (n) runEffect(g, `you gain ${n} life`, ctx);
    G.log(g, `${nameOfSrc(ctx)}: exiled ${list.map(c => c.name).join(', ') || 'nothing'}.`);
  }, (m, ctx) => !!ctx.other],
  // Destiny Spinner (settleBatch29)
  [/^a land of yours becomes an? (\d+)\/(\d+) (\w+) creature with ([a-z ,]+?) until end of turn$/i, (g, m, ctx) => {
    const land = permanents(g).filter(c => G.isLand(c) && !G.isCreature(c)).sort((a, b) => a.tapped - b.tapped)[0];
    if (!land) return G.log(g, `${nameOfSrc(ctx)}: no land to animate.`);
    land.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase()], kw: kwWords(m[4]) };
    G.log(g, `${nameOfSrc(ctx)}: ${land.name} is a ${m[1]}/${m[2]} ${m[3]} until end of turn.`);
  }],
  // Saheeli, the Gifted's +1: "The next spell you cast this turn has affinity for artifacts." (selfDiscount; spellCast uses it up)
  [/^the next spell you cast this turn has affinity for artifacts$/i, (g, m, ctx) => { g.affinityNext = g.turn; G.log(g, `${nameOfSrc(ctx)}: the next spell this turn has affinity for artifacts.`); }],
  // Saheeli's −7 (settleBatch29)
  [/^copy each artifact you control with haste until the next end step$/i, (g, m, ctx) => {
    const list = permanents(g).filter(c => isA(c, 'artifact'));
    for (const c of list) {
      const tok = G.copyAsToken(g, c.iid);
      if (!tok) continue;
      if (c.bot) tok.bot = c.bot;
      tok.pump = { pow: 0, tou: 0, kw: ['haste'] };
      atNextEnd(gameOf(g, ctx) || g, g, { exile: tok.iid, why: nameOfSrc(ctx) });
    }
    G.log(g, `${nameOfSrc(ctx)}: copied ${list.length} artifact${list.length === 1 ? '' : 's'}, with haste until the next end step.`);
  }],
  // Thopter Assembly: the condition (ctx.self's)
  // Blinkmoth Urn: "if this artifact is untapped, that player adds {C} for each artifact they control" (on its controller's own turn)
  [/^if this artifact is untapped, that player adds \{c\} for each artifact they control$/i, (g, m, ctx) => {
    if (!ctx.self || ctx.self.tapped || g.offTurn) return;
    const n = permanents(g).filter(c => isA(c, 'artifact')).length;
    g.mana.C = (g.mana.C || 0) + n;
    G.log(g, `${ctx.self.name}: added {C} × ${n}.`);
  }, (m, ctx) => !!ctx.self],
  // Mimic Vat (settleBatch29): the creature that died (ctx.dead, on ctx.deadT), kept if it's better than the one there
  [/^imprint that card on this artifact$/i, (g, m, ctx) => {
    const dead = ctx.dead;
    const from = ctx.deadT || g;
    const defOf = defOfCtx(ctx);
    if (!dead || !from.cards[dead.iid] || dead.zone !== 'graveyard') return;
    const now = [g, otherOf(g, ctx)].filter(Boolean).flatMap(t => t.zones.exile.map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c.exiledWith === ctx.self.iid);
    if (now.some(x => worthOf(x.c, defOf) >= worthOf(dead, defOf))) return;
    now.forEach(x => { delete x.c.exiledWith; G.move(x.t, x.c.iid, 'graveyard'); });
    G.move(from, dead.iid, 'exile');
    dead.exiledWith = ctx.self.iid;
    G.log(g, `${ctx.self.name}: imprinted ${dead.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Prototype Portal, Soul Foundry: "you may exile an artifact (creature) card from your hand" (imprint: the best one)
  [/^(?:you may )?exile an? (\w+) card from your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => isA(x, m[1])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} card to exile.`);
    G.move(g, c.iid, 'exile');
    c.exiledWith = ctx.self.iid;
    G.log(g, `${nameOfSrc(ctx)}: imprinted ${c.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Mimic Vat, Prototype Portal, Soul Foundry (settleBatch29): a token copy of the card exiled with it (on either table)
  [/^copy the card exiled with this artifact( with haste until the next end step)?$/i, (g, m, ctx) => {
    const x = [g, otherOf(g, ctx)].filter(Boolean).flatMap(t => t.zones.exile.map(iid => ({ t, c: t.cards[iid] }))).find(y => y.c.exiledWith === ctx.self.iid);
    if (!x) return G.log(g, `${nameOfSrc(ctx)}: no card exiled with it.`);
    const tok = x.t === g ? G.copyAsToken(g, x.c.iid) : G.createToken(g, { id: x.c.id, name: x.c.name, typeLine: x.c.typeLine }, { quiet: true });
    if (!tok) return;
    if (g.bot === undefined && x.c.bot) tok.bot = x.c.bot;
    if (m[1]) { tok.pump = { pow: 0, tou: 0, kw: ['haste'] }; atNextEnd(gameOf(g, ctx) || g, g, { exile: tok.iid, why: nameOfSrc(ctx) }); }
    G.log(g, `${nameOfSrc(ctx)}: a token copy of ${x.c.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Scrabbling Claws, Relic of Progenitus (settleBatch29): the opponent picks its least valuable card
  [/^the opponent exiles a card from its graveyard$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0];
    if (c) G.move(o, c.iid, 'exile');
    G.log(g, `${nameOfSrc(ctx)}: the opponent exiled ${c ? c.name : 'nothing'} from its graveyard.`);
  }, (m, ctx) => !!ctx.other],
  // Vessel of Endless Rest (settleBatch29)
  [/^put the opponent's best graveyard card on the bottom of its library$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (c) G.move(o, c.iid, 'library', { bottom: true });
    G.log(g, `${nameOfSrc(ctx)}: put ${c ? c.name : 'nothing'} on the bottom of the opponent's library.`);
  }, (m, ctx) => !!ctx.other],
  // Enchanter's Bane (settleBatch29)
  [/^the opponent's costliest enchantment hurts it for its mana value unless sacrificed$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const game = gameOf(g, ctx);
    if (!o || !game) return false;
    const defOf = defOfCtx(ctx);
    const e = permanents(o).filter(c => isA(c, 'enchantment')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!e) return G.log(g, `${nameOfSrc(ctx)}: the opponent has no enchantment.`);
    const n = cmcOfInst(e, defOf);
    if (n >= 4) { G.move(o, e.iid, 'graveyard'); return G.log(g, `${nameOfSrc(ctx)}: the opponent sacrificed ${e.name}.`); }
    addLife(game, isOpps(game, g) ? 'you' : 'opp', -n);
    G.log(g, `${nameOfSrc(ctx)}: ${e.name} dealt ${n} damage to its controller.`);
  }, (m, ctx) => !!ctx.other],
  // Saheeli's Directive (settleBatch29)
  [/^reveal the top (\d+) cards for every (\w+) card with mana value (\d+) or less onto the battlefield, the rest into your graveyard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, Number(m[1]));
    const put = top.filter(iid => isA(g.cards[iid], m[2]) && cmcOfInst(g.cards[iid], defOf) <= Number(m[3]));
    put.forEach(iid => G.move(g, iid, 'battlefield', { put: true }));
    top.filter(iid => !put.includes(iid)).forEach(iid => G.move(g, iid, 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: ${put.length} ${m[2]} card${put.length === 1 ? '' : 's'} onto the battlefield.`);
  }],
  // Varchild (settleBatch29): "gain control of all the opponent's Survivors"
  [/^gain control of all the opponent's (\w+?)s$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const list = permanents(o).filter(c => isA(c, m[1]));
    list.forEach(c => gainControl(o, c.iid, g, defOfCtx(ctx)));
    G.log(g, `${nameOfSrc(ctx)}: gained control of ${list.length} ${m[1]}${list.length === 1 ? '' : 's'}.`);
  }, (m, ctx) => !!ctx.other],
  // Geode Golem: "you may cast your commander from the command zone without paying its mana cost"
  [/^(?:you may )?cast your commander from the command zone without paying its mana cost$/i, (g, m, ctx) => {
    const c = g.zones.command.map(iid => g.cards[iid]).find(x => x.commander);
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no commander in the command zone.`);
    castFree(g, c, ctx, defOfCtx(ctx));
  }],
  // Forge of Heroes (settleBatch29)
  [/^a counter on your commander that entered this turn$/i, (g, m, ctx) => {
    const c = permanents(g).find(x => x.commander && x.enteredTurn === g.turn);
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no commander entered this turn.`);
    if (isPlaneswalker(c)) G.counter(g, c.iid, 'loyalty', 1); else G.counter(g, c.iid, '+1/+1', 1, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: a counter on ${c.name}.`);
  }],
  // Ghired (settleBatch29): the copy joins the attack; Ghired's Belligerence, Full Flowering: populate more than once
  [/^populate (tapped and attacking|for each creature that died this turn|\d+ times)$/i, (g, m, ctx) => {
    const n = /^\d+/.test(m[1]) ? Number(m[1].split(' ')[0]) : /died/i.test(m[1]) ? [g, otherOf(g, ctx)].filter(Boolean).reduce((k, t) => Math.max(k, (t.deathsThisTurn || []).length), 0) : 1;
    for (let i = 0; i < n; i++) {
      const before = g.zones.battlefield.length;
      runEffect(g, 'populate', ctx);
      const tok = g.cards[g.zones.battlefield[before]];
      if (tok && /attacking/i.test(m[1])) { tok.tapped = true; tok.tappedFor = null; tok.attacking = true; ctx.joined = [...(ctx.joined || []), tok.iid]; }
    }
  }],
  // Doomed Artisan (settleBatch29): its power and toughness are the number of Sculptures you control (counted as it's made; grantsOnce's cda keeps it)
  [/^create a (\w+) artifact creature token sized by its kind$/i, (g, m, ctx) => {
    runEffect(g, `create a 0/0 colorless ${m[1]} artifact creature token with "This creature's power and toughness are each equal to the number of ${m[1]}s you control."`, ctx);
  }],
  // Tectonic Hellion (settleBatch29): whoever has the most lands (both, when tied) sacrifices their two least valuable ones
  [/^each player with the most lands sacrifices (\w+) lands$/i, (g, m, ctx) => {
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const most = Math.max(...tables.map(t => permanents(t).filter(c => G.isLand(c)).length));
    for (const t of tables.filter(x => permanents(x).filter(c => G.isLand(c)).length === most)) {
      const list = permanents(t).filter(c => G.isLand(c)).sort((a, b) => (a.tapped - b.tapped) || 0).slice(-toNumber(m[1]));
      list.forEach(c => G.move(t, c.iid, 'graveyard'));
      G.log(t, `${nameOfSrc(ctx)}: sacrificed ${list.map(c => c.name).join(' and ')}.`);
    }
  }],
  // Heart-Piercer Manticore (settleBatch29): your weakest other creature with power, at the opponent's best target (you're asked for the target)
  [/^sacrifice another creature for damage equal to its power to any target$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pow = c => Math.max(0, stats(c, factsOf(c, defOf)).pow);
    const c = creatures(g, x => x !== ctx.self && pow(x) > 0 && (x.token || pow(x) >= 3)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature worth sacrificing.`);
    const n = pow(c);
    G.move(g, c.iid, c.commander ? 'command' : 'graveyard');
    G.log(g, `${nameOfSrc(ctx)}: sacrificed ${c.name}.`);
    return runEffect(g, `this creature deals ${n} damage to any target`, ctx).length ? false : undefined;
  }, (m, ctx) => !!ctx.self && !!ctx.target],
  // Cliffside Rescuer (settleBatch29)
  [/^your best permanent gains hexproof and indestructible until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x !== ctx.self).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'hexproof', 'indestructible'])] };
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} is protected until end of turn.`);
  }],
  // Hate Mirage (settleBatch29)
  [/^copy the opponent's (\w+) best creatures with haste until the next end step$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const list = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, toNumber(m[1]));
    for (const c of list) {
      const tok = G.createToken(g, { id: c.id, name: c.name, typeLine: c.typeLine }, { quiet: true });
      if (!tok) continue;
      if (!g.bot) tok.bot = c.bot || facts(defOf(c.id) || { typeLine: c.typeLine });
      tok.pump = { pow: 0, tou: 0, kw: ['haste'] };
      atNextEnd(gameOf(g, ctx) || g, g, { exile: tok.iid, why: nameOfSrc(ctx) });
    }
    G.log(g, `${nameOfSrc(ctx)}: copied ${list.map(c => c.name).join(' and ') || 'nothing'}, with haste until the next end step.`);
  }, (m, ctx) => !!ctx.other],
  // Momentous Fall (settleBatch29): its additional cost paid as it resolves
  [/^sacrifice your weakest creature, drawing cards equal to its power and gaining life equal to its toughness$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature to sacrifice.`);
    const st = stats(c, factsOf(c, defOf));
    G.move(g, c.iid, c.commander ? 'command' : 'graveyard');
    runEffect(g, `draw ${Math.max(0, st.pow)} cards. you gain ${Math.max(0, st.tou)} life`, ctx);
  }],
  // Bolster N: N +1/+1 counters on your creature with the least toughness
  [/^bolster (\d+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g).sort((a, b) => stats(a, factsOf(a, defOf)).tou - stats(b, factsOf(b, defOf)).tou)[0];
    if (!c || !Number(m[1])) return;
    G.counter(g, c.iid, '+1/+1', Number(m[1]), { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: bolster ${m[1]} on ${c.name}.`);
  }],
  // Cutthroat Negotiator (settleBatch29)
  [/^parley for tapped treasures$/i, (g, m, ctx) => {
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const n = tables.map(t => t.cards[t.zones.library[0]]).filter(c => c && !G.isLand(c)).length;
    for (let i = 0; i < n; i++) { const before = g.zones.battlefield.length; runEffect(g, 'create a treasure token', ctx); g.zones.battlefield.slice(before).forEach(iid => { g.cards[iid].tapped = true; }); }
    tables.forEach(t => G.drawCards(t, 1, t !== g));
    G.log(g, `${nameOfSrc(ctx)}: ${n} nonland card${n === 1 ? '' : 's'} revealed; each player drew a card.`);
  }],
  // Aid from the Cowl (settleBatch29)
  [/^reveal the top card: a permanent onto the battlefield, else to the bottom$/i, (g, m, ctx) => {
    const c = g.cards[g.zones.library[0]];
    if (!c) return;
    const perm = /\b(creature|artifact|enchantment|planeswalker|land|battle)\b/i.test(front(c.typeLine || ''));
    G.move(g, c.iid, perm ? 'battlefield' : 'library', perm ? { put: true } : { bottom: true });
    G.log(g, `${nameOfSrc(ctx)}: revealed ${c.name}, ${perm ? 'onto the battlefield' : 'to the bottom'}.`);
  }],
  // Rise and Shine, Workshop Elders (settleBatch29): a 0/0 artifact creature with the counters, for good (overloaded: each of them)
  [/^animate your best noncreature artifact with (\w+) \+1\/\+1 counters$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const all = ctx.self && ctx.self.overloaded;
    const list = permanents(g).filter(c => isA(c, 'artifact') && !G.isCreature(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, all ? 99 : 1);
    list.forEach(c => { c.becomes = { pt: '0/0', types: [], kw: [], forever: true }; G.counter(g, c.iid, '+1/+1', toNumber(m[1]), { effect: true }); });
    G.log(g, `${nameOfSrc(ctx)}: ${list.map(c => c.name).join(', ') || 'nothing'} became a creature.`);
  }],
  // Replicating Ring (settleBatch29)
  [/^replicate the ring at (\w+) night counters into (\w+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (((me.counters || {}).night || 0) < toNumber(m[1])) return;
    G.counter(g, me.iid, 'night', -me.counters.night);
    for (let i = 0; i < toNumber(m[2]); i++) G.createToken(g, { name: 'Replicated Ring', typeLine: 'Snow Artifact', text: '{T}: Add one mana of any color.', producedMana: ['W', 'U', 'B', 'R', 'G'] }, { quiet: true });
    G.log(g, `${me.name}: eight Replicated Rings.`);
  }, (m, ctx) => !!ctx.self],
  // Rashmi and Ragavan (settleBatch29)
  [/^exile the opponent's top card, cast free under your artifact count, else castable this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const iid = o && o.zones.library[0];
    if (!iid) return;
    const defOf = defOfCtx(ctx);
    const c = takeCard(o, iid, g, 'exile', { defOf });
    if (!G.isLand(c) && cmcOfInst(c, defOf) < permanents(g).filter(x => isA(x, 'artifact')).length) return castFree(g, c, ctx, defOf);
    c.playable = { turn: g.turn, anyMana: true };
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}; castable this turn.`);
  }, (m, ctx) => !!ctx.other],
  // Everquill Phoenix (settleBatch29): the Feather keeps its ability as its own text
  [/^create a feather artifact token: (.+)$/i, (g, m, ctx) => {
    const tok = G.createToken(g, { name: 'Feather', typeLine: 'Artifact — Feather', text: m[1] }, { quiet: true });
    if (tok && !g.bot) tok.bot = { cost: '', cmc: 0, kw: [], n: {}, colors: ['R'], spell: null };
    G.log(g, `${nameOfSrc(ctx)}: a Feather token.`);
  }],
  // Masterful Replication (settleBatch29): your most valuable artifact, copied by the rest until end of turn (copyUntil)
  [/^each other artifact you control becomes a copy of your best artifact until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = permanents(g).filter(c => isA(c, 'artifact'));
    const pick = list.sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no artifact to copy.`);
    for (const me of list.filter(c => c !== pick)) {
      me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, custom: me.custom || null };
      me.id = pick.id;
      me.name = pick.name;
      me.typeLine = pick.typeLine;
      me.copyUntil = g.turn;
      if (me.bot) me.bot = pick.bot || facts(defOf(pick.id) || { typeLine: pick.typeLine });
      if (pick.custom) me.custom = { ...pick.custom };
    }
    G.log(g, `${nameOfSrc(ctx)}: the other artifacts are copies of ${pick.name} until end of turn.`);
  }],
  // Cultivator of Blades (settleBatch29)
  [/^other attacking creatures get \+x\/\+x until end of turn equal to this creature's power$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = Math.max(0, stats(ctx.self, factsOf(ctx.self, defOf)).pow);
    const list = creatures(g, c => c.attacking && c !== ctx.self);
    list.forEach(c => pumpBy(c, n, n));
    G.log(g, `${ctx.self.name}: other attackers get +${n}/+${n}.`);
  }, (m, ctx) => !!ctx.self],
  // Elvish Rejuvenator (settleBatch29)
  [/^dig the top (\w+) cards for an? (\w+) card onto the battlefield tapped, the rest on the bottom$/i, (g, m, ctx) => {
    const top = g.zones.library.slice(0, toNumber(m[1]));
    const pick = top.find(iid => cardFits(g.cards[iid], m[2]));
    if (pick) { G.move(g, pick, 'battlefield', { put: true }); g.cards[pick].tapped = true; }
    const rest = top.filter(iid => iid !== pick);
    g.zones.library = g.zones.library.filter(iid => !rest.includes(iid)).concat(G.shuffleArray(rest));
    G.log(g, `${nameOfSrc(ctx)}: ${pick ? `${g.cards[pick].name} onto the battlefield tapped` : `no ${m[2]} card`}; the rest on the bottom.`);
  }],
  // Numa (settleBatch29): X is the most it can pay twice over; the counters go one at a time on your best Elves
  [/^pay the most \{x\}\{x\} you can for x \+1\/\+1 counters among your (\w+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let x = 0;
    while (G.autoPay(JSON.parse(JSON.stringify({ zones: g.zones, cards: g.cards, mana: g.mana, turn: g.turn, life: 0, log: [] })), `{${2 * (x + 1)}}`)) x++;
    const elves = creatures(g, c => isA(c, singular(m[1]))).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf));
    if (!x || !elves.length) return G.log(g, `${nameOfSrc(ctx)}: nothing paid.`);
    G.autoPay(g, `{${2 * x}}`);
    for (let i = 0; i < x; i++) G.counter(g, elves[i % elves.length].iid, '+1/+1', 1, { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: paid {X}{X} with X ${x}; ${x} +1/+1 counters among your ${m[1]}.`);
  }],
  // Ruthless Winnower (settleBatch29): the weakest one of the player whose turn it is
  [/^the active player sacrifices a non-(\w+) creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const t = g.offTurn ? otherOf(g, ctx) : g;
    if (!t) return false;
    const c = creatures(t, x => !isA(x, m[1])).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return;
    G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
    G.log(t, `${nameOfSrc(ctx)}: sacrificed ${c.name}.`);
  }],
  // Sylvan Messenger (settleBatch29)
  [/^reveal the top (\w+) cards: every (\w+) card into your hand, the rest on the bottom$/i, (g, m, ctx) => {
    const top = g.zones.library.slice(0, toNumber(m[1]));
    const hits = top.filter(iid => cardFits(g.cards[iid], m[2]));
    hits.forEach(iid => G.move(g, iid, 'hand'));
    const rest = top.filter(iid => !hits.includes(iid));
    g.zones.library = g.zones.library.filter(iid => !rest.includes(iid)).concat(rest);
    G.log(g, `${nameOfSrc(ctx)}: ${hits.length} ${m[2]} card${hits.length === 1 ? '' : 's'} into the hand.`);
  }],
  // Bounty of Skemfar (settleBatch29)
  [/^reveal the top (\w+) cards: a land onto the battlefield tapped and an? (\w+) card into your hand, the rest on the bottom$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, toNumber(m[1]));
    const land = top.find(iid => G.isLand(g.cards[iid]));
    const card = top.filter(iid => iid !== land && cardFits(g.cards[iid], m[2])).sort((a, b) => worthOf(g.cards[b], defOf) - worthOf(g.cards[a], defOf))[0];
    if (land) { G.move(g, land, 'battlefield', { put: true }); g.cards[land].tapped = true; }
    if (card) G.move(g, card, 'hand');
    const rest = top.filter(iid => iid !== land && iid !== card);
    g.zones.library = g.zones.library.filter(iid => !rest.includes(iid)).concat(G.shuffleArray(rest));
    G.log(g, `${nameOfSrc(ctx)}: ${land ? g.cards[land].name : 'no land'} onto the battlefield, ${card ? g.cards[card].name : `no ${m[2]}`} into the hand.`);
  }],
  // Eyeblight Massacre: "Non-Elf creatures get -2/-2 until end of turn." (everyone's)
  [/^(?:each )?non-(\w+) creatures? gets? ([+-]\d+)\/([+-]\d+) until end of turn$/i, (g, m, ctx) => { // Olivia's Wrath: "Each non-Vampire creature gets -X/-X …"
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) creatures(t, c => !isA(c, m[1])).forEach(c => pumpBy(c, Number(m[2]), Number(m[3])));
    G.log(g, `${nameOfSrc(ctx)}: non-${m[1]} creatures get ${m[2]}/${m[3]}.`);
  }],
  // Pact of the Serpent (settleBatch29)
  [/^you draw a card and lose 1 life for each creature of your most common type$/i, (g, m, ctx) => {
    const n = {};
    creatures(g).forEach(c => creatureTypes(c).forEach(k => { n[k] = (n[k] || 0) + 1; }));
    const x = Math.max(0, ...Object.values(n));
    runEffect(g, `draw ${x} cards. you lose ${x} life`, ctx);
  }],
  // Roots of Wisdom (settleBatch29)
  [/^return a land or (\w+) card from your graveyard to your hand, else draw a card$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isLand(x) || cardFits(x, m[1])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) { G.move(g, c.iid, 'hand'); return G.log(g, `${nameOfSrc(ctx)}: returned ${c.name}.`); }
    G.drawCards(g, 1);
  }],
  // Serpent's Soul-Jar (settleBatch29)
  [/^your exiled elf creature cards are castable this turn$/i, (g, m, ctx) => {
    const list = g.zones.exile.map(iid => g.cards[iid]).filter(c => G.isCreature(c) && isA(c, 'elf'));
    list.forEach(c => { c.playable = { turn: g.turn }; });
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} exiled Elf card${list.length === 1 ? '' : 's'} castable this turn.`);
  }],
  // Mishra, Eminent One (settleBatch29)
  [/^copy your best noncreature artifact as a (\d+)\/(\d+) artifact creature with haste until the next end step$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const a = permanents(g).filter(c => isA(c, 'artifact') && !G.isCreature(c)).sort((x, y) => cmcOfInst(y, defOf) - cmcOfInst(x, defOf))[0];
    if (!a) return G.log(g, `${nameOfSrc(ctx)}: no noncreature artifact to copy.`);
    const tok = G.copyAsToken(g, a.iid);
    if (!tok) return;
    tok.becomes = { pt: `${m[1]}/${m[2]}`, types: ['construct'], kw: ['haste'], forever: true };
    if (a.bot) tok.bot = { ...a.bot, power: m[1], toughness: m[2] };
    atNextEnd(gameOf(g, ctx) || g, g, { sacrifice: tok.iid, name: tok.name });
    G.log(g, `${nameOfSrc(ctx)}: a ${m[1]}/${m[2]} copy of ${a.name} with haste.`);
  }],
  // Geth, Lord of the Vault (settleBatch29)
  [/^take the opponent's best (.+?) card with mana value (\d+) from its graveyard, tapped; it mills (\d+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = o.zones.graveyard.map(iid => o.cards[iid]).filter(x => cardFits(x, m[1]) && cmcOfInst(x, defOf) === Number(m[2])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) { const mine = takeCard(o, c.iid, g, 'battlefield', { defOf }); mine.tapped = true; G.log(g, `${nameOfSrc(ctx)}: took ${c.name}.`); }
    G.mill(o, Number(m[3]));
  }, (m, ctx) => !!ctx.other],
  // Oblivion Stone (settleBatch29)
  [/^destroy each nonland permanent without a fate counter and remove the fate counters$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      for (const c of permanents(t).filter(x => !G.isLand(x))) {
        if ((c.counters || {}).fate > 0) { G.counter(t, c.iid, 'fate', -c.counters.fate); continue; }
        if (!stats(c, factsOf(c, defOf)).kw.has('indestructible')) G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
      }
    }
    G.log(g, `${nameOfSrc(ctx)}: destroyed each nonland permanent without a fate counter.`);
  }],
  // Farid: "create a colorless Scrap artifact token" (no abilities)
  [/^create a colorless (\w+) artifact token$/i, (g, m, ctx) => {
    const tok = G.createToken(g, { name: m[1], typeLine: `Artifact — ${m[1]}` }, { quiet: true });
    if (tok && !g.bot) tok.bot = { cost: '', cmc: 0, kw: [], n: {}, colors: [], spell: null };
    G.log(g, `${nameOfSrc(ctx)}: a ${m[1]} token.`);
  }],
  // Scavenged Brawler (settleBatch29)
  [/^your best creature gets (\w+) \+1\/\+1 counters and flying, vigilance, trample and lifelink counters$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    G.counter(g, c.iid, '+1/+1', toNumber(m[1]), { effect: true });
    ['flying', 'vigilance', 'trample', 'lifelink'].forEach(k => G.counter(g, c.iid, k, 1, { effect: true }));
    G.log(g, `${nameOfSrc(ctx)}: counters on ${c.name}.`);
  }],
  // Wondrous Crucible (settleBatch29): the card itself is cast and stays exiled after
  [/^cast a random nonland card from your graveyard for free, exiled$/i, (g, m, ctx) => {
    const list = g.zones.graveyard.filter(iid => !G.isLand(g.cards[iid]));
    if (!list.length) return G.log(g, `${nameOfSrc(ctx)}: no nonland card in the graveyard.`);
    const c = g.cards[list[G.randomInt(list.length)]];
    G.move(g, c.iid, 'exile');
    c.castAftermath = true; // exiled after it resolves (spellResolve)
    castFree(g, c, ctx, defOfCtx(ctx));
  }],
  // Exterminatus (settleBatch29b)
  [/^destroy all nonland permanents, the opponent's indestructible ones too$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) permanents(t).filter(c => !G.isLand(c) && (t !== g || !stats(c, factsOf(c, defOf)).kw.has('indestructible'))).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
  }],
  // Neyam Shai Murad (settleBatch29b)
  [/^rogue trade: the opponent takes back a permanent card, you get your least valuable one back$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const perm = c => /\b(creature|artifact|enchantment|planeswalker|land|battle)\b/i.test(front(c.typeLine || ''));
    const mine = g.zones.graveyard.map(iid => g.cards[iid]).filter(perm).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    const theirs = o.zones.graveyard.map(iid => o.cards[iid]).filter(perm).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!mine || !theirs) return G.log(g, `${nameOfSrc(ctx)}: not done.`);
    G.move(o, theirs.iid, 'hand');
    G.move(g, mine.iid, 'battlefield', { put: true });
  }, (m, ctx) => !!ctx.other],
  // Sister Hospitaller (settleBatch29b): the card moved last (g.lastMoved)
  [/^you gain life equal to the returned card's mana value$/i, (g, m, ctx) => { const c = g.lastMoved; if (c) runEffect(g, `you gain ${cmcOfInst(c, defOfCtx(ctx))} life`, ctx); }],
  // Redemptor Dreadnought (settleBatch29b)
  [/^it gets \+x\/\+x until end of turn for the card exiled with it$/i, (g, m, ctx) => {
    const c = g.zones.exile.map(iid => g.cards[iid]).find(x => x.exiledWith === ctx.self.iid);
    const n = c ? num(factsOf(c, defOfCtx(ctx)).power) : 0;
    if (n) pumpBy(ctx.self, n, n);
  }, (m, ctx) => !!ctx.self],
  // And They Shall Know No Fear (settleBatch29b)
  [/^your most common creature type gets \+(\d+)\/\+(\d+) and gains ([a-z]+) until end of turn$/i, (g, m, ctx) => {
    const n = {};
    creatures(g).forEach(c => creatureTypes(c).forEach(k => { n[k] = (n[k] || 0) + 1; }));
    const type = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    creatures(g, c => !!type && isA(c, type)).forEach(c => { pumpBy(c, Number(m[1]), Number(m[2])); c.pump.kw = [...new Set([...(c.pump.kw || []), m[3].toLowerCase()])]; });
  }],
  // Grey Knight Paragon (settleBatch29b)
  [/^destroy the opponent's best attacking creature, exiling it if an? (\w+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = creatures(o, x => x.attacking).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    if (isA(c, m[1])) G.move(o, c.iid, c.commander ? 'command' : 'exile'); else if (!stats(c, factsOf(c, defOf)).kw.has('indestructible')) G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
  }, (m, ctx) => !!ctx.other],
  // Highcliff Felidar (settleBatch29b)
  [/^destroy the opponent's most powerful creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = creatures(o).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0];
    if (c && !stats(c, factsOf(c, defOf)).kw.has('indestructible')) G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
  }, (m, ctx) => !!ctx.other],
  [/^choose the opponent$/i, () => {}],
  [/^activate only once$/i, () => {}], // Stalking Leonin (not limited here)
  // Phabine (settleBatch29b)
  [/^parley: (create .+?) per land, \+1\/\+1 per nonland$/i, (g, m, ctx) => {
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const shown = tables.map(t => t.cards[t.zones.library[0]]).filter(Boolean);
    const lands = shown.filter(c => G.isLand(c)).length;
    for (let i = 0; i < lands; i++) runEffect(g, m[1], ctx);
    const k = shown.length - lands;
    if (k) creatures(g).forEach(c => pumpBy(c, k, k));
    tables.forEach(t => G.drawCards(t, 1, t !== g));
  }],
  // Pack Leader (settleBatch29b)
  [/^your (\w+)s gain indestructible until end of turn$/i, (g, m, ctx) => { creatures(g, c => isA(c, m[1])).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'indestructible'])] }; }); }],
  // Seht's Tiger (settleBatch29b; resolveOppAttack's colorPro)
  [/^you gain protection from the opponent's main color until end of turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const n = {};
    (o ? creatures(o) : []).forEach(c => colorsOfInst(c, defOfCtx(ctx)).filter(k => k !== 'C').forEach(k => { n[k] = (n[k] || 0) + 1; }));
    const k = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    if (k) { g.colorPro = { turn: (gameOf(g, ctx) || g).turn, k }; G.log(g, `${nameOfSrc(ctx)}: protection from ${k} until end of turn.`); }
  }],
  // Mirror Entity (settleBatch29b)
  [/^your creatures are (\d+)\/\1 of every type until end of turn$/i, (g, m, ctx) => { creatures(g).forEach(c => { c.becomes = { pt: `${m[1]}/${m[1]}`, types: [], kw: [] }; c.changelingTurn = g.turn; }); }],
  // Oreskos Explorer (settleBatch29b)
  [/^an? (\w+) into your hand if behind on lands$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o || permanents(o).filter(c => G.isLand(c)).length <= permanents(g).filter(c => G.isLand(c)).length) return;
    const iid = g.zones.library.find(x => isA(g.cards[x], m[1]));
    if (iid) { G.move(g, iid, 'hand'); G.shuffle(g); }
  }, (m, ctx) => !!ctx.other],
  // Temur Sabertooth (settleBatch29b)
  [/^bounce your weakest other creature: (this creature) gains ([a-z]+) until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x !== ctx.self).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return;
    G.move(g, c.iid, c.commander ? 'command' : 'hand');
    ctx.self.pump = { pow: 0, tou: 0, ...ctx.self.pump, kw: [...new Set([...((ctx.self.pump && ctx.self.pump.kw) || []), m[2].toLowerCase()])] };
  }, (m, ctx) => !!ctx.self],
  // Nacatl War-Pride (settleBatch29b)
  [/^tapped and attacking copies of it, one per creature the opponent has, exiled at the end step$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const n = o ? creatures(o).length : 0;
    for (let i = 0; i < n; i++) {
      const tok = G.copyAsToken(g, ctx.self.iid);
      if (!tok) break;
      if (ctx.self.bot) tok.bot = ctx.self.bot;
      tok.tapped = true;
      tok.attacking = true;
      ctx.joined = [...(ctx.joined || []), tok.iid];
      atNextEnd(gameOf(g, ctx) || g, g, { exile: tok.iid, why: nameOfSrc(ctx) });
    }
  }, (m, ctx) => !!ctx.self],
  // Warp World (settleBatch29b)
  [/^warp world$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const mine = permanents(t).filter(c => !c.token && !c.owner);
      permanents(t).filter(c => c.token).forEach(c => G.move(t, c.iid, 'graveyard'));
      mine.forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'library'));
      G.shuffle(t);
      const top = t.zones.library.slice(0, mine.length);
      const first = top.filter(iid => /\b(artifact|creature|land)\b/i.test(front(t.cards[iid].typeLine || '')));
      first.forEach(iid => G.move(t, iid, 'battlefield', { put: true }));
      const ench = top.filter(iid => !first.includes(iid) && /\benchantment\b/i.test(front(t.cards[iid].typeLine || '')));
      ench.forEach(iid => G.move(t, iid, 'battlefield', { put: true }));
      const rest = top.filter(iid => t.cards[iid].zone === 'library');
      t.zones.library = t.zones.library.filter(iid => !rest.includes(iid)).concat(rest);
      G.log(t, `Warp World: ${mine.length} permanents shuffled in, ${first.length + ench.length} put onto the battlefield.`);
    }
  }],
  // Masked Vandal (settleBatch29b)
  [/^exile a creature card from your graveyard to exile the opponent's best (.+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const mine = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    const theirs = o && permanents(o).filter(c => cardFits(c, m[1])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!mine || !theirs) return;
    G.move(g, mine.iid, 'exile');
    G.move(o, theirs.iid, 'exile');
  }],
  // Lurking Predators (settleBatch29b)
  [/^a creature on top onto the battlefield, a land to the bottom$/i, (g, m, ctx) => {
    const c = g.cards[g.zones.library[0]];
    if (!c) return;
    if (G.isCreature(c)) G.move(g, c.iid, 'battlefield', { put: true });
    else if (G.isLand(c)) G.move(g, c.iid, 'library', { bottom: true });
  }],
  // Showdown of the Skalds II, III (settleBatch29b; spellCast)
  [/^skalds: \+1\/\+1 counters as you cast spells this turn$/i, (g, m, ctx) => { g.skalds = { turn: g.turn, n: g.skalds && g.skalds.turn === g.turn ? g.skalds.n + 1 : 1 }; }],
  // The Beamtown Bullies (settleBatch29b)
  [/^the opponent gets your weakest nonlegendary creature card, goaded with haste until the end step$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && !/\blegendary\b/i.test(x.typeLine || '')).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return;
    const theirs = takeCard(g, c.iid, o, 'battlefield', { defOf });
    theirs.pump = { pow: 0, tou: 0, kw: ['haste'] };
    goad(g, theirs);
    atNextEnd(gameOf(g, ctx) || g, o, { exile: theirs.iid, why: nameOfSrc(ctx) });
  }, (m, ctx) => !!ctx.other],
  // Bellowing Mauler (settleBatch29b): a nontoken creature worth less than 4 life goes, else the life
  [/^each player loses (\w+) life or sacrifices a nontoken creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    const n = toNumber(m[1]);
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const c = creatures(t, x => !x.token && x !== ctx.self).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
      if (c && worthOf(c, defOf) <= n) { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); continue; }
      if (game) addLife(game, t === game ? 'you' : 'opp', -n); else if (t === g) g.life -= n;
    }
  }],
  // Grime Gorger (settleBatch29b)
  [/^gorge on the opponent's graveyard$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    let n = 0;
    for (const k of CARD_TYPE_NAMES) {
      const c = o.zones.graveyard.map(iid => o.cards[iid]).find(x => new RegExp(`\\b${k}\\b`, 'i').test(front(x.typeLine || '')));
      if (c) { G.move(o, c.iid, 'exile'); n++; }
    }
    if (n) G.counter(g, ctx.self.iid, '+1/+1', n, { effect: true });
  }, (m, ctx) => !!ctx.self],
  // First Responder (settleBatch29b)
  [/^respond: bounce your best creature with an enters ability for counters$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x !== ctx.self && !x.token && oracleLines(x, defOf).some(l => /^when(?:ever)? (?:this creature|.+?) enters\b/i.test(l))).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    const p = Math.max(0, stats(c, factsOf(c, defOf)).pow);
    G.move(g, c.iid, c.commander ? 'command' : 'hand');
    if (p) G.counter(g, ctx.self.iid, '+1/+1', p, { effect: true });
  }, (m, ctx) => !!ctx.self],
  // Riveteers Charm (settleBatch29b)
  [/^the opponent sacrifices its costliest creature or planeswalker$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = permanents(o).filter(x => G.isCreature(x) || isPlaneswalker(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
  }, (m, ctx) => !!ctx.other],
  // Dodgy Jalopy's scavenge: "Put +1/+1 counters equal to this card's power on target creature."
  [/^put \+1\/\+1 counters equal to this card's power on target creature$/i, (g, m, ctx) => {
    const p = num(factsOf(ctx.self, defOfCtx(ctx)).power);
    if (p) return runEffect(g, `put ${p} +1/+1 counters on target creature`, ctx).length ? false : undefined;
  }, (m, ctx) => !!ctx.self],
  // Protection Racket (settleBatch29b): Opp pays for cards with mana value 3 or less while above 10 life
  [/^racket$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const c = g.cards[g.zones.library[0]];
    if (!c || !game) return;
    const mv = cmcOfInst(c, defOfCtx(ctx));
    const who = isOpps(game, g) ? 'you' : 'opp';
    if (mv <= 3 && lifeOf(game, who) - mv > 10) { addLife(game, who, -mv); G.move(g, c.iid, 'exile'); G.log(g, `${nameOfSrc(ctx)}: the opponent paid ${mv} life; ${c.name} exiled.`); } else { G.move(g, c.iid, 'hand'); G.log(g, `${nameOfSrc(ctx)}: ${c.name} into your hand.`); }
  }],
  // Turf War (settleBatch29b; hitTurf takes them)
  [/^a contested counter on each side's best land$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const land = permanents(t).filter(c => G.isLand(c)).sort((a, b) => G.producesOf(b).length - G.producesOf(a).length)[0];
      if (land) G.counter(t, land.iid, 'contested', 1);
    }
  }],
  // Next of Kin (settleBatch29b): the creature that died (ctx.dead); the Aura comes back on the new one at the end step
  [/^next of kin$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const mv = ctx.dead ? cmcOfInst(ctx.dead, defOf) : 0;
    const c = [...g.zones.hand, ...g.zones.command].map(iid => g.cards[iid]).filter(x => G.isCreature(x) && cmcOfInst(x, defOf) < mv).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature with lesser mana value.`);
    G.move(g, c.iid, 'battlefield', { put: true });
    if (ctx.self && ctx.self.zone === 'graveyard') atNextEnd(gameOf(g, ctx) || g, g, { back: ctx.self.iid, to: 'battlefield', attachTo: c.iid, why: nameOfSrc(ctx) });
  }],
  // Suffer the Past (settleBatch29b; X: what was paid)
  [/^exile (x|\d+) cards from the opponent's graveyard, draining (\d+) for each$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const n = /^x$/i.test(m[1]) ? (ctx.self && ctx.self.xValue) || 0 : Number(m[1]);
    const list = o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, n);
    list.forEach(c => G.move(o, c.iid, 'exile'));
    if (list.length) runEffect(g, `each opponent loses ${list.length * Number(m[2])} life. you gain ${list.length * Number(m[2])} life`, ctx);
  }, (m, ctx) => !!ctx.other],
  // Elixir of Immortality (settleBatch29b)
  [/^shuffle this artifact and your graveyard into your library$/i, (g, m, ctx) => {
    if (ctx.self && ctx.self.zone === 'battlefield') G.move(g, ctx.self.iid, 'library');
    [...g.zones.graveyard].forEach(iid => G.move(g, iid, 'library'));
    G.shuffle(g);
  }],
  // Sun Droplet (settleBatch29b)
  [/^remove an? ([\w+/-]+) counter from this permanent to gain (\w+) life$/i, (g, m, ctx) => {
    const me = ctx.self;
    const k = m[1].toLowerCase();
    if (!((me.counters || {})[k] > 0)) return;
    G.counter(g, me.iid, k, -1);
    runEffect(g, `you gain ${m[2]} life`, ctx);
  }, (m, ctx) => !!ctx.self],
  // Alliance of Arms (settleBatch29b): you pay all your untapped mana; both sides get the tokens
  [/^join forces for (.+)$/i, (g, m, ctx) => {
    let x = 0;
    while (G.autoPay(JSON.parse(JSON.stringify({ zones: g.zones, cards: g.cards, mana: g.mana, turn: g.turn, life: 0, log: [] })), `{${x + 1}}`)) x++;
    if (!x) return G.log(g, `${nameOfSrc(ctx)}: no mana paid.`);
    G.autoPay(g, `{${x}}`);
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) runEffect(t, `create ${x} ${m[1]}`, { ...ctx, other: t === g ? otherOf(g, ctx) : g });
  }],
  // Footbottom Feast (settleBatch29b)
  [/^put your best creature card from your graveyard on top of your library$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) G.move(g, c.iid, 'library');
  }],
  // Soul Snare (settleBatch29b)
  [/^exile the opponent's best attacking creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = creatures(o, x => x.attacking).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) G.move(o, c.iid, c.commander ? 'command' : 'exile');
  }, (m, ctx) => !!ctx.other],
  // Shadow Puppeteers (settleBatch29b)
  [/^it becomes a (\d+)\/(\d+) dragon until end of turn, if bigger$/i, (g, m, ctx) => {
    const c = ctx.self;
    const st = stats(c, factsOf(c, defOfCtx(ctx)));
    if (st.pow >= Number(m[1]) && st.tou >= Number(m[2])) return;
    c.becomes = { pt: `${m[1]}/${m[2]}`, types: ['dragon'], kw: [] };
    G.log(g, `${c.name} is a ${m[1]}/${m[2]} Dragon until end of turn.`);
  }, (m, ctx) => !!ctx.self],
  // Nettling Nuisance (settleBatch29b)
  [/^the opponent creates a goaded (.+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const before = o.zones.battlefield.length;
    runEffect(o, `create ${m[1]}`, { self: { name: nameOfSrc(ctx) }, defOf: defOfCtx(ctx), other: g });
    o.zones.battlefield.slice(before).map(iid => o.cards[iid]).forEach(c => { goad(g, c); if (c.goad) c.goad.forever = true; });
  }, (m, ctx) => !!ctx.other],
  // Hullbreaker Horror, Take It Back: "Return target spell (you don't control) to its owner's hand." Mesmeric Glare, Sister of Silence: "Counter target
  // spell (with mana value 3 or less / instant or sorcery spell)." A spell of the opponent's waiting on the stack (s.stack), if it fits.
  [/^(return target spell(?: you don't control)? to its owner's hand|counter target (?:(instant or sorcery) )?spell(?: with mana value (\d+) or less)?)$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const st = game && game.bot && game.bot.s.stack;
    const sp = st && game.bot.s.cards[st.iid];
    const defOf = defOfCtx(ctx);
    if (!sp || (m[2] && !/\b(instant|sorcery)\b/i.test(front(sp.typeLine || ''))) || (m[3] && cmcOfInst(sp, defOf) > Number(m[3]))) return G.log(g, `${nameOfSrc(ctx)}: no spell of the opponent's to answer.`);
    const name = counterStack(game);
    if (/^return/i.test(m[1]) && name) { const c = game.bot.s.cards[st.iid]; if (c && c.zone === 'graveyard') G.move(game.bot.s, c.iid, 'hand'); }
  }],
  // Squallmonger: "This creature deals 1 damage to each player." (both of you)
  [/^(?:this creature|it) deals (\d+) damage to each player$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game) return false;
    addLife(game, 'you', -Number(m[1]));
    addLife(game, 'opp', -Number(m[1]));
  }],
  // Nightmare Unmaking (settleBatch29b)
  [/^exile each creature with power (greater|less) than your hand size$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = g.zones.hand.length;
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) creatures(t, c => { const p = stats(c, factsOf(c, defOf)).pow; return /greater/i.test(m[1]) ? p > n : p < n; }).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'exile'));
  }],
  // Rankle: "Each player discards a card." (each one's worst)
  [/^each player discards a card$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) if (t.zones.hand.length) G.move(t, worstInHand(t), 'graveyard');
  }],
  [/^each player draws a card$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(Boolean).forEach(t => G.drawCards(t, 1, t !== g)); }],
  // Thrilling Encore (settleBatch29b): creature cards put into any graveyard from the battlefield this turn (diedStamp)
  [/^take every creature card that died this turn$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game) return false;
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      for (const c of t.zones.graveyard.map(iid => t.cards[iid]).filter(x => G.isCreature(x) && x.diedStamp === turnStamp(game))) {
        if (t === g) G.move(g, c.iid, 'battlefield', { put: true }); else takeCard(t, c.iid, g, 'battlefield', { defOf });
      }
    }
  }],
  // Oona (settleBatch29b; X filled in)
  [/^the opponent exiles its top (\d+) cards: (create .+?) for each of the commonest color$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const ids = o.zones.library.slice(0, Number(m[1]));
    ids.forEach(iid => G.move(o, iid, 'exile'));
    const n = {};
    ids.forEach(iid => colorsOfInst(o.cards[iid], defOf).filter(k => k !== 'C').forEach(k => { n[k] = (n[k] || 0) + 1; }));
    const best = Math.max(0, ...Object.values(n));
    for (let i = 0; i < best; i++) runEffect(g, m[2], ctx);
  }, (m, ctx) => !!ctx.other],
  // Run Away Together (settleBatch29b)
  [/^return your weakest creature and the opponent's best to their owners' hands$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const mine = creatures(g).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    const theirs = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!mine || !theirs) return G.log(g, `${nameOfSrc(ctx)}: needs a creature on each side.`);
    G.move(g, mine.iid, mine.commander ? 'command' : 'hand');
    G.move(o, theirs.iid, theirs.commander ? 'command' : 'hand');
  }, (m, ctx) => !!ctx.other],
  // Halo Forager (settleBatch29b): the costliest instant or sorcery card in a graveyard you can pay for
  [/^pay for the best instant or sorcery card in a graveyard and cast it free, exiled$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const canPay = n => !!G.autoPay(JSON.parse(JSON.stringify({ zones: g.zones, cards: g.cards, mana: g.mana, turn: g.turn, life: 0, log: [] })), `{${n}}`);
    const pool = [g, otherOf(g, ctx)].filter(Boolean).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => /\b(instant|sorcery)\b/i.test(front(x.c.typeLine || '')) && canPay(cmcOfInst(x.c, defOf)))
      .sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf));
    if (!pool.length) return G.log(g, `${nameOfSrc(ctx)}: nothing paid.`);
    const { t, c } = pool[0];
    G.autoPay(g, `{${cmcOfInst(c, defOf)}}`);
    const mine = t === g ? c : takeCard(t, c.iid, g, 'exile', { defOf });
    if (t === g) G.move(g, c.iid, 'exile');
    mine.castAftermath = true;
    castFree(g, mine, ctx, defOf);
  }],
  // Launch the Fleet (settleBatch29b)
  [/^your creatures each gain until end of turn: (.+)$/i, (g, m, ctx) => {
    creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, lines: [...((c.pump && c.pump.lines) || []), m[1].replace(/"$/, '')] }; });
  }],
  // Entrapment Maneuver (settleBatch29b): Opp sacrifices its least valuable attacker
  [/^the opponent sacrifices an attacking creature, (.+?) for its toughness$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = creatures(o, x => x.attacking).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no attacking creature.`);
    const n = Math.max(0, stats(c, factsOf(c, defOf)).tou);
    G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    if (n) runEffect(g, `create ${n} ${m[1]}`, ctx);
  }, (m, ctx) => !!ctx.other],
  // Triumph of Saint Katherine (settleBatch29b)
  [/^shuffle it into the top (\w+) cards of your library$/i, (g, m, ctx) => {
    const me = ctx.self;
    const top = g.zones.library.slice(0, toNumber(m[1]));
    g.zones.library = g.zones.library.slice(top.length);
    if (me && me.zone === 'graveyard' && g.cards[me.iid]) { G.move(g, me.iid, 'library'); g.zones.library = g.zones.library.filter(iid => iid !== me.iid); top.push(me.iid); }
    g.zones.library.unshift(...G.shuffleArray(top));
  }],
  // Geometric Nexus: "put a number of charge counters on this artifact equal to that spell's mana value" (ctx.castSpell)
  [/^put a number of ([\w+/-]+) counters on this \w+ equal to that spell's mana value$/i, (g, m, ctx) => {
    const n = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOfCtx(ctx)) : 0;
    if (n) G.counter(g, ctx.self.iid, m[1].toLowerCase(), n, { effect: true });
  }, (m, ctx) => !!ctx.self],
  // Orochi Hatchery: "Create a 1/1 green Snake creature token for each charge counter on this artifact."
  [/^create an? (.+? creature token) for each ([\w+/-]+) counter on this \w+$/i, (g, m, ctx) => {
    const n = ((ctx.self && ctx.self.counters) || {})[m[2].toLowerCase()] || 0;
    if (n) runEffect(g, `create ${n} ${m[1]}s`, ctx);
  }, (m, ctx) => !!ctx.self],
  // Primal Empathy (settleBatch29b)
  [/^empathy: draw with the biggest creature, else a \+1\/\+1 counter$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pow = c => stats(c, factsOf(c, defOf)).pow;
    const mine = Math.max(-1, ...creatures(g).map(pow));
    const theirs = Math.max(-1, ...(otherOf(g, ctx) ? creatures(otherOf(g, ctx)).map(pow) : []));
    if (mine >= 0 && mine >= theirs) return G.drawCards(g, 1);
    const c = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) G.counter(g, c.iid, '+1/+1', 1, { effect: true });
  }],
  // Novijen (settleBatch29b)
  [/^put a \+1\/\+1 counter on each creature of yours that entered this turn$/i, (g, m, ctx) => {
    const list = creatures(g, c => c.enteredTurn === g.turn);
    list.forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true }));
  }],
  // Plaxmanta, Patagia Viper (settleBatch29b)
  [/^sacrifice it unless your lands make \{([WUBRG])\}$/i, (g, m, ctx) => {
    const me = ctx.self;
    const ok = permanents(g).some(c => G.isLand(c) && (G.producesOf ? (G.producesOf(c) || []).includes(m[1].toUpperCase()) : true));
    if (!ok) { G.move(g, me.iid, 'graveyard'); G.log(g, `${me.name}: no {${m[1]}} was spent, so it was sacrificed.`); }
  }, (m, ctx) => !!ctx.self],
  // Skullwinder (settleBatch29b)
  [/^the opponent returns its best card from its graveyard to its hand$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) { G.move(o, c.iid, 'hand'); G.log(g, `${nameOfSrc(ctx)}: the opponent returned ${c.name}.`); }
  }, (m, ctx) => !!ctx.other],
  [/^return your best card from your graveyard to your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) G.move(g, c.iid, 'hand');
  }],
  // Biomantic Mastery (settleBatch29b)
  [/^draw a card for each creature on the battlefield$/i, (g, m, ctx) => G.drawCards(g, [g, otherOf(g, ctx)].filter(Boolean).reduce((n, t) => n + creatures(t).length, 0))],
  // Snakeform (settleBatch29b)
  [/^the opponent's best creature loses all abilities and is a (\d+)\/(\d+) (\w+) until end of turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = creatures(o, x => !stats(x, factsOf(x, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    c.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase()], kw: [], loseAll: true };
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} is a ${m[1]}/${m[2]} ${m[3]} with no abilities until end of turn.`);
  }, (m, ctx) => !!ctx.other],
  // Mirror Match (settleBatch29b)
  [/^a copy of each attacker fights it$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    for (const a of creatures(o, c => c.attacking)) {
      const tok = G.createToken(g, { id: a.id, name: a.name, typeLine: a.typeLine }, { quiet: true });
      if (!tok) continue;
      if (!g.bot) tok.bot = a.bot;
      fightOn(gameOf(g, ctx) || g, g, tok, o, a, defOf);
      if (tok.zone === 'battlefield' && g.cards[tok.iid]) G.move(g, tok.iid, 'exile');
    }
  }, (m, ctx) => !!ctx.other],
  // Day of the Dragons (settleBatch29b)
  [/^exile your creatures with this, as many (.+)$/i, (g, m, ctx) => {
    const list = creatures(g, c => c !== ctx.self);
    list.forEach(c => { G.move(g, c.iid, c.commander ? 'command' : 'exile'); if (!c.commander) c.exiledWith = ctx.self.iid; });
    if (list.length) runEffect(g, `create ${list.length} ${m[1]}`, ctx);
  }, (m, ctx) => !!ctx.self],
  [/^sacrifice your (\w+)s and return the cards exiled with this$/i, (g, m, ctx) => {
    creatures(g, c => isA(c, m[1])).forEach(c => G.move(g, c.iid, c.commander ? 'command' : 'graveyard'));
    const back = g.zones.exile.map(iid => g.cards[iid]).filter(c => c.exiledWith === (ctx.self && ctx.self.iid));
    back.forEach(c => { delete c.exiledWith; G.move(g, c.iid, 'battlefield', { put: true }); });
    G.log(g, `${nameOfSrc(ctx)}: ${back.length} creature${back.length === 1 ? '' : 's'} back.`);
  }],
  // Armix (settleBatch29b): a card to spare (two or more in hand)
  [/^discard a spare card to shrink the opponent's best creature by your artifacts$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o || g.zones.hand.length < 2) return;
    const defOf = defOfCtx(ctx);
    const x = permanents(g).filter(c => isA(c, 'artifact')).length + g.zones.graveyard.filter(iid => isA(g.cards[iid], 'artifact')).length;
    const c = creatures(o, y => !stats(y, factsOf(y, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c || !x) return;
    G.move(g, worstInHand(g), 'graveyard');
    pumpBy(c, -x, -x);
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} gets -${x}/-${x}.`);
  }, (m, ctx) => !!ctx.other],
  // Chrome Courier (settleBatch29b)
  [/^reveal two: one into your hand, an artifact for (\w+) life$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, 2).map(iid => g.cards[iid]);
    const keep = top.slice().sort((a, b) => (isA(b, 'artifact') - isA(a, 'artifact')) || worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!keep) return;
    G.move(g, keep.iid, 'hand');
    top.filter(c => c !== keep).forEach(c => G.move(g, c.iid, 'graveyard'));
    if (isA(keep, 'artifact')) runEffect(g, `you gain ${m[1]} life`, ctx);
  }],
  // Urza's Ruinous Blast (settleBatch29b)
  [/^exile all nonlegendary nonland permanents$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) permanents(t).filter(c => !G.isLand(c) && !/\blegendary\b/i.test(c.typeLine || '')).forEach(c => G.move(t, c.iid, 'exile'));
    G.log(g, `${nameOfSrc(ctx)}: exiled every nonlegendary nonland permanent.`);
  }],
  // Liquimetal Torque (settleBatch29b): an artifact in its type line until the end step (atNextEnd's effect undoes it)
  [/^your best nonartifact creature is an artifact until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => !isA(x, 'artifact')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    c.typeLine = `Artifact ${c.typeLine}`;
    c.artifactUntil = g.turn;
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} is an artifact until end of turn.`);
  }],
  // Tawnos, Solemn Survivor (settleBatch29b; app.js keeps lastExiledCard)
  [/^copy the card exiled for this as an artifact token$/i, (g, m, ctx) => {
    const c = g.lastExiledCard;
    if (!c) return;
    const tok = G.createToken(g, { id: c.id, name: c.name, typeLine: /\bartifact\b/i.test(c.typeLine) ? c.typeLine : `Artifact ${c.typeLine}` }, { quiet: true });
    if (tok) G.log(g, `${nameOfSrc(ctx)}: an artifact token copy of ${c.name}.`);
  }],
  // Sanwell (settleBatch29b)
  [/^exile the top (\w+) cards, a vehicle or artifact creature among them castable this turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, toNumber(m[1]));
    top.forEach(iid => G.move(g, iid, 'exile'));
    const pick = top.map(iid => g.cards[iid]).filter(c => isA(c, 'vehicle') || (isA(c, 'artifact') && G.isCreature(c))).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (pick) pick.playable = { turn: g.turn };
    top.filter(iid => !pick || iid !== pick.iid).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    G.log(g, `${nameOfSrc(ctx)}: ${pick ? `${pick.name} castable this turn` : 'nothing to cast'}.`);
  }],
  // Scholar of New Horizons (settleBatch29b)
  [/^fetch an? (\w+), onto the battlefield tapped if behind on lands$/i, (g, m, ctx) => {
    const iid = g.zones.library.find(x => isA(g.cards[x], m[1]));
    if (!iid) return;
    const o = otherOf(g, ctx);
    const behind = !!o && permanents(o).filter(c => G.isLand(c)).length > permanents(g).filter(c => G.isLand(c)).length;
    G.move(g, iid, behind ? 'battlefield' : 'hand', behind ? { put: true } : undefined);
    if (behind) g.cards[iid].tapped = true;
    G.shuffle(g);
  }],
  // March of Progress (settleBatch29b)
  [/^copy (each|your best) artifact creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = creatures(g, c => isA(c, 'artifact')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf));
    (/each/i.test(m[1]) || (ctx.self && ctx.self.overloaded) ? list : list.slice(0, 1)).forEach(c => { const tok = G.copyAsToken(g, c.iid); if (tok && c.bot) tok.bot = c.bot; });
  }],
  // Wreck Hunter (settleBatch29b): nonland cards the opponent lost from the battlefield this turn (diedStamp)
  [/^tapped (\w+)s for the nonland cards the opponent lost from the battlefield this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const game = gameOf(g, ctx);
    if (!o || !game) return false;
    const n = o.zones.graveyard.map(iid => o.cards[iid]).filter(c => !G.isLand(c) && c.diedStamp === turnStamp(game)).length;
    for (let i = 0; i < n; i++) artifactTokens(g, { name: nameOfSrc(ctx) }, 1, m[1].toLowerCase(), true);
    G.log(g, `${nameOfSrc(ctx)}: ${n} ${m[1]} token${n === 1 ? '' : 's'}.`);
  }, (m, ctx) => !!ctx.other],
  // Kayla's Music Box (settleBatch29b)
  [/^exile your top card with this artifact$/i, (g, m, ctx) => { const iid = g.zones.library[0]; if (iid) { G.move(g, iid, 'exile'); g.cards[iid].exiledWith = ctx.self.iid; } }, (m, ctx) => !!ctx.self],
  [/^the cards exiled with this artifact are playable this turn$/i, (g, m, ctx) => { g.zones.exile.map(iid => g.cards[iid]).filter(c => c.exiledWith === ctx.self.iid).forEach(c => { c.playable = { turn: g.turn }; }); }, (m, ctx) => !!ctx.self],
  // Willowdusk (settleBatch29b)
  [/^counters on your best other creature for the life you gained or lost this turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = Math.max(g.gainTurn === g.turn ? g.gainedLife || 0 : 0, g.lostLife || 0);
    const c = creatures(g, x => x !== ctx.self).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c && n) G.counter(g, c.iid, '+1/+1', n, { effect: true });
  }],
  // Ob Nixilis Reignited's −8 (settleBatch29b)
  [/^the opponent gets an emblem: (.+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    o.emblems = [...(o.emblems || []), { from: nameOfSrc(ctx), text: m[1] }];
    G.log(g, `${nameOfSrc(ctx)}: the opponent got an emblem.`);
  }, (m, ctx) => !!ctx.other],
  // Marshland Bloodcaster (settleBatch29b; costChoices offers it)
  [/^your next spell this turn may be paid for with life$/i, (g, m, ctx) => { g.lifeNextTurn = g.turn; G.log(g, `${nameOfSrc(ctx)}: your next spell this turn may be paid for with life.`); }],
  // Tivash (settleBatch29b)
  [/^pay the life you gained this turn for an x\/x (.+)$/i, (g, m, ctx) => {
    const x = g.gainTurn === g.turn ? g.gainedLife || 0 : 0;
    const game = gameOf(g, ctx);
    const life = game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life;
    if (!x || life - x <= 10) return G.log(g, `${nameOfSrc(ctx)}: not paid.`);
    if (game) addLife(game, isOpps(game, g) ? 'opp' : 'you', -x); else g.life -= x;
    runEffect(g, `create a ${x}/${x} ${m[1]}`, ctx);
  }],
  // Yedora (settleBatch29b): the creature that died (ctx.dead) is exiled under a Forest land token
  [/^it becomes a forest land$/i, (g, m, ctx) => {
    const dead = ctx.dead;
    if (!dead || dead.zone !== 'graveyard') return;
    G.move(g, dead.iid, 'exile');
    G.createToken(g, { name: 'Forest', typeLine: 'Land — Forest', producedMana: ['G'] }, { quiet: true });
    G.log(g, `${nameOfSrc(ctx)}: ${dead.name} came back as a Forest.`);
  }],
  // Sapling of Colfenor (settleBatch29b)
  [/^sapling: a creature on top into your hand for its toughness minus its power in life$/i, (g, m, ctx) => {
    const c = g.cards[g.zones.library[0]];
    if (!c || !G.isCreature(c)) return G.log(g, `${nameOfSrc(ctx)}: ${c ? c.name : 'nothing'}, not a creature.`);
    const f = factsOf(c, defOfCtx(ctx));
    runEffect(g, `you gain ${num(f.toughness)} life. you lose ${num(f.power)} life`, ctx);
    G.move(g, c.iid, 'hand');
  }],
  // Revival Experiment (settleBatch29b)
  [/^revive one card of each permanent type, (\w+) life each$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const got = [];
    for (const k of ['artifact', 'battle', 'creature', 'enchantment', 'land', 'planeswalker']) {
      const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => !got.includes(x) && isA(x, k)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
      if (c) got.push(c);
    }
    got.forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
    if (got.length) runEffect(g, `you lose ${got.length * toNumber(m[1])} life`, ctx);
  }],
  // Deadly Tempest (settleBatch29b)
  [/^destroy all creatures, each player losing a life for each of theirs$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const list = creatures(t, c => !stats(c, factsOf(c, defOf)).kw.has('indestructible'));
      list.forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
      if (game) addLife(game, t === game ? 'you' : 'opp', -list.length); else if (t === g) g.life -= list.length;
    }
  }],
  // Timothar (settleBatch29): the Vampire that died (ctx.dead) is exiled under a Bat that brings it back when it hits (batFor)
  [/^pay ((?:\{[^}]+\})+) to exile it for a bat that brings it back$/i, (g, m, ctx) => {
    const dead = ctx.dead;
    if (!dead || dead.zone !== 'graveyard' || !g.cards[dead.iid]) return;
    if (!G.autoPay(JSON.parse(JSON.stringify({ zones: g.zones, cards: g.cards, mana: g.mana, turn: g.turn, life: 0, log: [] })), m[1])) return G.log(g, `${nameOfSrc(ctx)}: couldn't pay ${m[1]}.`);
    G.autoPay(g, m[1]);
    G.move(g, dead.iid, 'exile');
    const tok = G.createToken(g, { custom: true, name: 'Bat', typeLine: 'Token Creature — Bat', pt: '1/1', text: 'Flying\nWhenever this creature deals combat damage to a player, sacrifice it and return the card it keeps to the battlefield tapped.' }, { quiet: true });
    tok.batFor = dead.iid;
    tok.tokenColors = ['B'];
    G.log(g, `${nameOfSrc(ctx)}: exiled ${dead.name} under a Bat token.`);
  }],
  [/^sacrifice it and return the card it keeps to the battlefield tapped$/i, (g, m, ctx) => {
    const me = ctx.self;
    const c = me && me.batFor && g.cards[me.batFor];
    if (me && me.zone === 'battlefield') G.move(g, me.iid, 'graveyard');
    if (c && c.zone === 'exile') { G.move(g, c.iid, 'battlefield', { put: true }); c.tapped = true; G.log(g, `${c.name} returned to the battlefield tapped.`); }
  }, (m, ctx) => !!ctx.self],
  // Twilight Prophet (settleBatch29)
  [/^take the top card of your library, draining its mana value$/i, (g, m, ctx) => {
    const c = g.cards[g.zones.library[0]];
    if (!c) return;
    const x = cmcOfInst(c, defOfCtx(ctx));
    G.move(g, c.iid, 'hand');
    runEffect(g, `each opponent loses ${x} life. you gain ${x} life`, ctx);
  }],
  // Sorin, Lord of Innistrad's −6 (settleBatch29)
  [/^destroy the opponent's (\w+) best creatures and planeswalkers and take them$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const list = permanents(o).filter(c => (G.isCreature(c) || isPlaneswalker(c)) && !stats(c, factsOf(c, defOf)).kw.has('indestructible') && !c.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, toNumber(m[1]));
    for (const c of list) { G.move(o, c.iid, 'graveyard'); if (!c.token) takeCard(o, c.iid, g, 'battlefield', { defOf }); }
    G.log(g, `${nameOfSrc(ctx)}: took ${list.map(c => c.name).join(', ') || 'nothing'}.`);
  }, (m, ctx) => !!ctx.other],
  // Blade of the Bloodchief (settleBatch29)
  [/^counters on equipped creature, two if it is an? (\w+)$/i, (g, m, ctx) => {
    const host = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo];
    if (!host) return;
    G.counter(g, host.iid, '+1/+1', isA(host, m[1]) ? 2 : 1, { effect: true });
  }, (m, ctx) => !!ctx.self],
  // Magus of the Arena (settleBatch29): Opp picks its least valuable creature
  [/^your best creature fights the opponent's pick, both tapped$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const mine = creatures(g, c => c !== ctx.self).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0];
    const theirs = creatures(o).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!mine || !theirs) return;
    mine.tapped = true;
    theirs.tapped = true;
    fightOn(gameOf(g, ctx) || g, g, mine, o, theirs, defOf);
  }, (m, ctx) => !!ctx.other],
  // Mayael the Anima (settleBatch29)
  [/^dig the top (\w+) cards for a creature with power (\d+) or greater onto the battlefield, the rest on the bottom$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, toNumber(m[1]));
    const pick = top.filter(iid => G.isCreature(g.cards[iid]) && num(factsOf(g.cards[iid], defOf).power) >= Number(m[2])).sort((a, b) => worthOf(g.cards[b], defOf) - worthOf(g.cards[a], defOf))[0];
    if (pick) G.move(g, pick, 'battlefield', { put: true });
    const rest = top.filter(iid => iid !== pick);
    g.zones.library = g.zones.library.filter(iid => !rest.includes(iid)).concat(rest);
    G.log(g, `${nameOfSrc(ctx)}: ${pick ? `${g.cards[pick].name} onto the battlefield` : 'no big creature'}.`);
  }],
  // Naya Soulbeast (settleBatch29): the counters wait for it to enter (enterTrigger's enterCounters)
  [/^each player reveals the top card of their library for this creature's counters$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = [g, otherOf(g, ctx)].filter(Boolean).map(t => t.cards[t.zones.library[0]]).filter(Boolean).reduce((k, c) => k + cmcOfInst(c, defOf), 0);
    if (ctx.self) ctx.self.enterCounters = n;
    G.log(g, `${nameOfSrc(ctx)}: the revealed cards add up to ${n}.`);
  }],
  // Fiery Justice (settleBatch29)
  [/^the opponent gains (\w+) life$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game) return false;
    addLife(game, isOpps(game, g) ? 'you' : 'opp', toNumber(m[1]));
  }],
  // Druidic Satchel (settleBatch29)
  [/^satchel: (create .+?), a land onto the battlefield, else (\w+) life$/i, (g, m, ctx) => {
    const c = g.cards[g.zones.library[0]];
    if (!c) return;
    if (G.isCreature(c)) runEffect(g, m[1], ctx);
    else if (G.isLand(c)) G.move(g, c.iid, 'battlefield', { put: true });
    else runEffect(g, `you gain ${m[2]} life`, ctx);
    G.log(g, `${nameOfSrc(ctx)}: revealed ${c.name}.`);
  }],
  // War Cadence (settleBatch29): both tables' blockers (tableRules' blockTax)
  [/^this turn each blocker costs (\d+)$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) t.warCadence = { turn: t.turn, n: Number(m[1]) };
    G.log(g, `${nameOfSrc(ctx)}: this turn each blocker costs {${m[1]}}.`);
  }],
  // Witch Hunt (settleBatch29)
  [/^the opponent gains control of this permanent$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o || !ctx.self || ctx.self.zone !== 'battlefield') return false;
    gainControl(g, ctx.self.iid, o, defOfCtx(ctx));
    G.log(g, `${nameOfSrc(ctx)} went to the opponent.`);
  }, (m, ctx) => !!ctx.other],
  // Contested Cliffs (settleBatch29)
  [/^your best (\w+) fights the opponent's best creature it kills$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const mine = creatures(g, c => isA(c, m[1])).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0];
    if (!mine) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]}.`);
    const p = stats(mine, factsOf(mine, defOf)).pow;
    const prey = creatures(o, c => stats(c, factsOf(c, defOf)).tou - (c.damageTaken || 0) <= p && !stats(c, factsOf(c, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (prey) fightOn(gameOf(g, ctx) || g, g, mine, o, prey, defOf);
  }, (m, ctx) => !!ctx.other],
  // Ruxa (settleBatch29)
  [/^return your best vanilla creature card from your graveyard to your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && !oracleLines(x, defOf).length).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) { G.move(g, c.iid, 'hand'); G.log(g, `${nameOfSrc(ctx)}: returned ${c.name}.`); }
  }],
  // Crafty Cutpurse (settleBatch29; enterTrigger takes them)
  [/^steal the opponent's new tokens this turn$/i, (g, m, ctx) => { g.cutpurseTurn = g.turn; G.log(g, `${nameOfSrc(ctx)}: the opponent's tokens this turn come to you.`); }],
  // Arashi's channel: "It deals X damage to each creature with flying." (X filled in)
  [/^(?:it|.+?) deals (\d+) damage to each creature with flying$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx) || g;
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) creatures(t, c => stats(c, factsOf(c, defOf)).kw.has('flying')).forEach(c => creatureDamaged(game, t, c, Number(m[1]), defOf));
  }],
  // Incubation Druid: one mana of a color your hand needs, three with a +1/+1 counter on it
  [/^add one mana your lands could make, three with a \+1\/\+1 counter on this creature$/i, (g, m, ctx) => {
    const n = ((ctx.self && ctx.self.counters) || {})['+1/+1'] > 0 ? 3 : 1;
    const k = neededColor(g);
    g.mana[k] = (g.mana[k] || 0) + n;
    G.log(g, `${nameOfSrc(ctx)}: added {${k}} × ${n}.`);
  }],
  // Kaseto (settleBatch29)
  [/^your best (\w+) or else creature can't be blocked this turn, \+(\d+)\/\+(\d+) if an? \1$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => isA(x, m[1])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0] || creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] };
    if (isA(c, m[1])) pumpBy(c, Number(m[2]), Number(m[3]));
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} can't be blocked this turn.`);
  }],
  // Incubation (settleBatch29)
  [/^dig the top (\w+) cards for an? (\w+) card into your hand, the rest on the bottom$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, toNumber(m[1]));
    const pick = top.filter(iid => cardFits(g.cards[iid], m[2])).sort((a, b) => worthOf(g.cards[b], defOf) - worthOf(g.cards[a], defOf))[0];
    if (pick) G.move(g, pick, 'hand');
    const rest = top.filter(iid => iid !== pick);
    g.zones.library = g.zones.library.filter(iid => !rest.includes(iid)).concat(G.shuffleArray(rest));
    G.log(g, `${nameOfSrc(ctx)}: ${pick ? `${g.cards[pick].name} into the hand` : `no ${m[2]} card`}.`);
  }],
  // Sequence Engine (settleBatch29): the opponent's card first
  [/^sequence: exile a creature card with mana value (\d+) for a fractal$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = Number(m[1]);
    const pool = [otherOf(g, ctx), g].filter(Boolean).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(y => G.isCreature(y.c) && cmcOfInst(y.c, defOf) === x);
    if (!pool.length) return G.log(g, `${nameOfSrc(ctx)}: no creature card with mana value ${x}.`);
    G.move(pool[0].t, pool[0].c.iid, 'exile');
    const before = g.zones.battlefield.length;
    runEffect(g, 'create a 0/0 green and blue Fractal creature token', ctx);
    const tok = g.cards[g.zones.battlefield[before]];
    if (tok && x) G.counter(g, tok.iid, '+1/+1', x, { effect: true });
  }],
  // Mantle of the Ancients (settleBatch29): the Auras and Equipment that help, onto the creature it enchants
  [/^return your helpful auras and equipment from your graveyard onto enchanted creature$/i, (g, m, ctx) => {
    const host = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo];
    if (!host) return G.log(g, `${nameOfSrc(ctx)}: not on a creature.`);
    const defOf = defOfCtx(ctx);
    const helps = c => { const b = attachBonus(oracleText(c, defOf)); return !(b.goad || b.cantAttack || b.cantBlock || b.loseAll || b.noAbilities || b.pow < 0); };
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => (G.isAura(c) || isA(c, 'equipment')) && helps(c));
    list.forEach(a => { G.move(g, a.iid, 'battlefield', { put: true }); G.attach(g, a.iid, host.iid, attachBonus(oracleText(a, defOf))); });
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} Aura${list.length === 1 ? '' : 's'} and Equipment back on ${host.name}.`);
  }, (m, ctx) => !!ctx.self],
  // Retether (settleBatch29): placeAura picks each one's creature
  [/^return each aura card from your graveyard onto creatures$/i, (g, m, ctx) => {
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isAura(c));
    list.forEach(a => { G.move(g, a.iid, 'battlefield', { put: true }); placeAura(gameOf(g, ctx) || g, g, a, defOfCtx(ctx)); });
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} Aura${list.length === 1 ? '' : 's'} returned.`);
  }],
  // Warbriar Blessing (settleBatch29)
  [/^enchanted creature fights the best creature you don't control that it kills$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const host = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo];
    if (!o || !host) return;
    const defOf = defOfCtx(ctx);
    const p = stats(host, factsOf(host, defOf)).pow;
    const prey = creatures(o, c => stats(c, factsOf(c, defOf)).tou - (c.damageTaken || 0) <= p && !stats(c, factsOf(c, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!prey) return G.log(g, `${nameOfSrc(ctx)}: nothing worth fighting.`);
    fightOn(gameOf(g, ctx) || g, g, host, o, prey, defOf);
  }, (m, ctx) => !!ctx.other],
  // Alseid of Life's Bounty (settleBatch29)
  [/^your best creature gains protection from the opponent's main color until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    const n = {};
    (o ? permanents(o) : []).forEach(c => colorsOfInst(c, defOf).forEach(k => { n[k] = (n[k] || 0) + 1; }));
    const k = Object.keys(n).filter(x => x !== 'C').sort((a, b) => n[b] - n[a])[0];
    const c = creatures(g, x => x !== ctx.self).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c || !k) return;
    const name = Object.keys(PRO_COLORS).find(x => PRO_COLORS[x] === k);
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), `protection from ${name}`])] };
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} gains protection from ${name}.`);
  }],
  // Eerie Ultimatum (settleBatch29): the best card of each name
  [/^return one permanent card of each name from your graveyard to the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const seen = new Set();
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => /\b(creature|artifact|enchantment|planeswalker|land|battle)\b/i.test(front(c.typeLine || '')))
      .sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).filter(c => !seen.has(c.name) && seen.add(c.name));
    list.forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length} permanent card${list.length === 1 ? '' : 's'}.`);
  }],
  // Gateway Plaza, Rupture Spire: "sacrifice it unless you pay {1}" (paid when there's the mana)
  [/^sacrifice (?:it|this \w+) unless you pay ((?:\{[^}]+\})+)$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (G.autoPay(JSON.parse(JSON.stringify({ zones: g.zones, cards: g.cards, mana: g.mana, turn: g.turn, life: 0, log: [] })), m[1])) { G.autoPay(g, m[1]); return G.log(g, `${me.name}: paid ${m[1]}.`); }
    G.move(g, me.iid, 'graveyard');
    G.log(g, `${me.name}: couldn't pay ${m[1]}, so it was sacrificed.`);
  }, (m, ctx) => !!ctx.self],
  // Happily Ever After: "each player gains 5 life"
  [/^each player gains (\w+) life$/i, (g, m, ctx) => {
    const n = toNumber(m[1]);
    const game = gameOf(g, ctx);
    if (game) { addLife(game, 'you', n); addLife(game, 'opp', n); } else g.life += n;
    G.log(g, `${nameOfSrc(ctx)}: each player gained ${n} life.`);
  }],
  // Happily Ever After, Helix Pinnacle, Hellkite Tyrant, Mayael's Aria: "you win the game" (the opponent's life goes to 0)
  [/^you win the game$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game) return false;
    if (isOpps(game, g)) game.life = Math.min(game.life, 0); else game.oppLife = Math.min(game.oppLife, 0);
    G.log(g, `${nameOfSrc(ctx)}: ${isOpps(game, g) ? 'Opp wins' : 'you win'} the game!`);
  }],
  // Hellkite Tyrant: "gain control of all artifacts that player controls"
  [/^gain control of all (\w+?)s that player controls$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const list = permanents(o).filter(c => isA(c, m[1]));
    list.forEach(c => gainControl(o, c.iid, g, defOfCtx(ctx)));
    G.log(g, `${nameOfSrc(ctx)}: gained control of ${list.length} ${m[1]}${list.length === 1 ? '' : 's'}.`);
  }, (m, ctx) => !!ctx.other],
  // Kynaios and Tiro (settleBatch29)
  [/^kynaios: lands from hand, a card for the opponent without one$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const land = t.zones.hand.find(iid => G.isLand(t.cards[iid]));
      if (land) { G.move(t, land, 'battlefield', { put: true }); G.log(t, `${nameOfSrc(ctx)}: put ${t.cards[land].name} onto the battlefield.`); } else if (t !== g) G.drawCards(t, 1, true);
    }
  }],
  // Mechanized Production (settleBatch29)
  [/^create a token that's a copy of the permanent this is attached to$/i, (g, m, ctx) => {
    const host = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo];
    if (!host) return;
    const tok = G.copyAsToken(g, host.iid);
    if (tok && host.bot) tok.bot = host.bot;
  }, (m, ctx) => !!ctx.self],
  // The Eternal Wanderer's +1 (settleBatch29): back at its owner's next end step (runAtEnd's fromExile, waiting for that turn)
  [/^exile the opponent's best (.+?) until its next end step$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const c = permanents(o).filter(x => cardFits(x, m[1]) && !stats(x, factsOf(x, defOf)).kw.has('hexproof')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to exile.`);
    G.move(o, c.iid, c.commander ? 'command' : 'exile');
    if (!c.commander) atNextEnd(gameOf(g, ctx) || g, o, { fromExile: c.iid, ownersTurn: true, why: nameOfSrc(ctx) });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name} until its owner's next end step.`);
  }, (m, ctx) => !!ctx.other],
  // The Eternal Wanderer's −4 (settleBatch29)
  [/^each player keeps their best creature and sacrifices the rest$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const list = creatures(t).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(1);
      list.forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
      G.log(t, `${nameOfSrc(ctx)}: sacrificed ${list.length} creature${list.length === 1 ? '' : 's'}.`);
    }
  }],
  // Clavileño (settleBatch29): the type is written into its type line; the ability is kept with it (keepLines)
  [/^your best attacking (\w+) that isn't an? (\w+) becomes an? \2 and gains: (.+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x.attacking && isA(x, m[1]) && !isA(x, m[2])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    c.typeLine = `${c.typeLine}${c.typeLine.includes('—') ? '' : ' —'} ${m[2][0].toUpperCase()}${m[2].slice(1).toLowerCase()}`;
    c.keepLines = [...(c.keepLines || []), m[3].replace(/"$/, '')];
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} is a ${m[2]} now.`);
  }],
  // Charismatic Conqueror (settleBatch29): Opp taps a noncreature artifact, but leaves a creature untapped (you get the token)
  [/^unless the opponent taps that permanent, (create .+)$/i, (g, m, ctx) => {
    const c = g.lastEntered;
    if (c && c.zone === 'battlefield' && !G.isCreature(c)) { c.tapped = true; return G.log(g, `${nameOfSrc(ctx)}: the opponent tapped ${c.name}.`); }
    runEffect(g, m[1], ctx);
  }],
  // Dusk Legion Sergeant (settleBatch29)
  [/^your nontoken (\w+) creatures gain ([a-z]+) until end of turn$/i, (g, m, ctx) => {
    const list = creatures(g, c => !c.token && isA(c, m[1]));
    list.forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), m[2].toLowerCase()])] }; });
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} ${m[1]}${list.length === 1 ? '' : 's'} gained ${m[2]}.`);
  }],
  // Master of Dark Rites, Voldaren Estate: "Spend this mana only to cast …" (not checked here)
  [/^spend this mana only to cast .+$/i, () => {}],
  // Promise of Aclazotz, Foul Rebirth: 'you may sacrifice a non-Demon creature to do "…"' (your weakest one)
  [/^(?:you may )?sacrifice an? (non-)?(\w+) creature to do "(.+)"$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const populate = /^populate$/i.test(m[3].trim());
    const c = creatures(g, x => (m[1] ? !isA(x, m[2]) : isA(x, m[2])) && !(populate && x.token)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; // populating: keep the tokens
    if (!c || (populate && !creatures(g, x => x.token).length)) return G.log(g, `${nameOfSrc(ctx)}: nothing sacrificed.`);
    G.move(g, c.iid, c.commander ? 'command' : 'graveyard');
    G.log(g, `${nameOfSrc(ctx)}: sacrificed ${c.name}.`);
    runEffect(g, m[3], ctx);
  }],
  // New Blood (settleBatch29): its additional cost as it resolves
  [/^tap an untapped (\w+) you control$/i, (g, m, ctx) => {
    const c = creatures(g, x => !x.tapped && isA(x, m[1]))[0];
    if (c) { c.tapped = true; c.tappedFor = null; G.log(g, `${nameOfSrc(ctx)}: tapped ${c.name}.`); }
  }],
  // Cumulative upkeep (plainLine): kept while it costs {3} or less and can be paid
  [/^pay cumulative upkeep \{(\w)\} or sacrifice this permanent$/i, (g, m, ctx) => {
    const me = ctx.self;
    G.counter(g, me.iid, 'age', 1);
    const n = (me.counters || {}).age || 1;
    const cost = /^\d$/.test(m[1]) ? `{${n * Number(m[1])}}` : `{${m[1]}}`.repeat(n);
    const light = JSON.parse(JSON.stringify({ zones: g.zones, cards: g.cards, mana: g.mana, turn: g.turn, life: 0, log: [] }));
    if (n * (Number(m[1]) || 1) <= 3 && G.autoPay(light, cost)) { G.autoPay(g, cost); return G.log(g, `${me.name}: paid ${cost} (cumulative upkeep).`); }
    G.move(g, me.iid, 'graveyard');
    G.log(g, `${me.name}: cumulative upkeep not paid, so it was sacrificed.`);
  }, (m, ctx) => !!ctx.self],
  // Forger's Foundry (settleBatch29)
  [/^cast every card exiled with this artifact for free$/i, (g, m, ctx) => {
    const list = g.zones.exile.map(iid => g.cards[iid]).filter(c => c.exiledWith === ctx.self.iid);
    list.forEach(c => { delete c.exiledWith; castFree(g, c, ctx, defOfCtx(ctx)); });
    if (!list.length) G.log(g, `${nameOfSrc(ctx)}: no cards exiled with it.`);
  }, (m, ctx) => !!ctx.self],
  // Lord Windgrace's −11 (settleBatch29)
  [/^destroy the opponent's (\w+) best (.+?)s$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return false;
    const defOf = defOfCtx(ctx);
    const list = permanents(o).filter(c => cardFits(c, m[2]) && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, toNumber(m[1]));
    list.forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${list.map(c => c.name).join(', ') || 'nothing'}.`);
  }, (m, ctx) => !!ctx.other],
  // Budoka Gardener: "flip this creature" (its other face)
  [/^flip (?:this creature|it)$/i, (g, m, ctx) => { const c = ctx.self; c.flipped = true; c.typeLine = String(c.typeLine || '').split(' // ').pop(); G.log(g, `${c.name} flipped.`); }, (m, ctx) => !!ctx.self],
  // Borderland Explorer (settleBatch29): a player with three or more cards discards its worst one for a basic land
  [/^each player may discard a card for a basic land card$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      if (t.zones.hand.length < 3) continue;
      const iid = worstInHand(t);
      G.move(t, iid, 'graveyard');
      const land = t.zones.library.find(x => G.isLand(t.cards[x]) && /\bbasic\b/i.test(t.cards[x].typeLine || ''));
      if (land) { G.move(t, land, 'hand'); G.shuffle(t); }
      G.log(t, `${nameOfSrc(ctx)}: discarded a card${land ? ' for a basic land' : ''}.`);
    }
  }],
  // Stitch Together (settleBatch29)
  [/^return your best creature card from your graveyard to your hand, or to the battlefield with (\w+) cards in your graveyard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const threshold = g.zones.graveyard.length >= toNumber(m[1]);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature card.`);
    G.move(g, c.iid, threshold ? 'battlefield' : 'hand', threshold ? { put: true } : undefined);
    G.log(g, `${nameOfSrc(ctx)}: returned ${c.name} to ${threshold ? 'the battlefield' : 'the hand'}.`);
  }],
  // Hunting Wilds (settleBatch29)
  [/^fetch (\w+) forests tapped, as (\d+)\/(\d+) hasty untapped creatures if kicked$/i, (g, m, ctx) => {
    const kicked = !!(ctx.self && ctx.self.kicked);
    const got = [];
    for (let i = 0; i < toNumber(m[1]); i++) {
      const iid = g.zones.library.find(x => isA(g.cards[x], 'forest'));
      if (!iid) break;
      G.move(g, iid, 'battlefield', { put: true });
      const c = g.cards[iid];
      c.tapped = !kicked;
      if (kicked) c.becomes = { pt: `${m[2]}/${m[3]}`, types: [], kw: ['haste'], forever: true };
      got.push(c.name);
    }
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: ${got.length} Forest${got.length === 1 ? '' : 's'}${kicked ? ', now 3/3 creatures with haste' : ''}.`);
  }],
  // Moonlight Bargain (settleBatch29)
  [/^keep nonland cards among the top (\w+) for (\d+) life each, the rest into your graveyard$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const top = g.zones.library.slice(0, toNumber(m[1]));
    let kept = 0;
    for (const iid of top) {
      const life = game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life;
      if (!G.isLand(g.cards[iid]) && life - Number(m[2]) > 10) {
        if (game) addLife(game, isOpps(game, g) ? 'opp' : 'you', -Number(m[2])); else g.life -= Number(m[2]);
        G.move(g, iid, 'hand');
        kept++;
      } else G.move(g, iid, 'graveyard');
    }
    G.log(g, `${nameOfSrc(ctx)}: kept ${kept} card${kept === 1 ? '' : 's'} (${kept * Number(m[2])} life).`);
  }],
  // Gyrus (settleBatch29): the token goes at the end step
  [/^exile your best creature card with less power from your graveyard for a tapped and attacking token copy$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const p = stats(ctx.self, factsOf(ctx.self, defOf)).pow;
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && num(factsOf(x, defOf).power) < p).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature card with less power.`);
    G.move(g, c.iid, 'exile');
    const tok = G.copyAsToken(g, c.iid);
    if (!tok) return;
    if (c.bot) tok.bot = c.bot;
    tok.tapped = true;
    tok.tappedFor = null;
    tok.attacking = true;
    ctx.joined = [...(ctx.joined || []), tok.iid];
    atNextEnd(gameOf(g, ctx) || g, g, { exile: tok.iid, why: nameOfSrc(ctx) });
    G.log(g, `${nameOfSrc(ctx)}: a token copy of ${c.name}, tapped and attacking.`);
  }, (m, ctx) => !!ctx.self],
  // Reality Scramble (settleBatch29)
  [/^scramble your cheapest nonland permanent$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = permanents(g).filter(x => !G.isLand(x) && !x.token).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to scramble.`);
    const types = CARD_TYPE_NAMES.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(front(c.typeLine || '')));
    G.move(g, c.iid, c.commander ? 'command' : 'library', { bottom: true });
    const shown = [];
    let hit = null;
    for (const iid of [...g.zones.library]) {
      if (iid === c.iid) break;
      if (types.some(k => new RegExp(`\\b${k}\\b`, 'i').test(front(g.cards[iid].typeLine || '')))) { hit = iid; break; }
      shown.push(iid);
    }
    if (hit) G.move(g, hit, 'battlefield', { put: true });
    g.zones.library = g.zones.library.filter(iid => !shown.includes(iid)).concat(G.shuffleArray(shown));
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} to the bottom; ${hit ? g.cards[hit].name : 'nothing'} onto the battlefield.`);
  }],
  // Finale of Revelation (settleBatch29)
  [/^finale: draw (\d+) cards, more at (\d+) with (\w+) lands untapped$/i, (g, m, ctx) => {
    const x = Number(m[1]);
    if (x >= Number(m[2])) {
      [...g.zones.graveyard].filter(iid => iid !== (ctx.self && ctx.self.iid)).forEach(iid => G.move(g, iid, 'library'));
      G.shuffle(g);
      permanents(g).filter(c => G.isLand(c) && c.tapped).slice(0, toNumber(m[3])).forEach(c => { c.tapped = false; c.tappedFor = null; });
      g.noMaxHandGame = true;
    }
    G.drawCards(g, x);
  }],
  // Mizzix's Mastery (settleBatch29): cast from exile, staying exiled (castAftermath)
  [/^cast (your best|each) instant (?:or|and) sorcery card from your graveyard for free, exiled$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c !== ctx.self && /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf));
    for (const c of /^each$/i.test(m[1]) ? list : list.slice(0, 1)) { G.move(g, c.iid, 'exile'); c.castAftermath = true; castFree(g, c, ctx, defOf); }
    if (!list.length) G.log(g, `${nameOfSrc(ctx)}: no instant or sorcery card in the graveyard.`);
  }],
  // Crackling Spellslinger: "if you cast it, the next instant or sorcery spell you cast this turn has storm" (spellCast: stormNext)
  [/^the next instant or sorcery spell you cast this turn has storm$/i, (g, m, ctx) => { g.stormNext = g.turn; G.log(g, `${nameOfSrc(ctx)}: the next instant or sorcery spell this turn has storm.`); }],
  // Pyretic Charge (settleBatch29)
  [/^wheel your hand for (\w+), \+1\/\+0 to your creatures for each card discarded$/i, (g, m, ctx) => {
    const n = g.zones.hand.length;
    [...g.zones.hand].forEach(iid => G.move(g, iid, 'graveyard'));
    G.drawCards(g, toNumber(m[1]));
    creatures(g).forEach(c => pumpBy(c, n, 0));
    G.log(g, `${nameOfSrc(ctx)}: discarded ${n}, drew ${m[1]}; creatures get +${n}/+0.`);
  }],
  // Smoldering Stagecoach: "the next instant spell and the next sorcery spell you cast this turn each have cascade" (spellCast: cascadeNext)
  [/^the next instant spell and the next sorcery spell you cast this turn each have cascade$/i, (g, m, ctx) => { g.cascadeNext = { turn: g.turn, instant: true, sorcery: true }; G.log(g, `${nameOfSrc(ctx)}: the next instant and the next sorcery this turn have cascade.`); }],
  // Bloodthirsty Adversary (settleBatch29)
  [/^pay ((?:\{[^}]+\})+) for each instant or sorcery card with mana value (\d+) or less in your graveyard: a \+1\/\+1 counter and a free cast$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => /\b(instant|sorcery)\b/i.test(front(c.typeLine || '')) && cmcOfInst(c, defOf) <= Number(m[2])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf));
    let n = 0;
    for (const c of list) {
      if (!G.autoPay(JSON.parse(JSON.stringify({ zones: g.zones, cards: g.cards, mana: g.mana, turn: g.turn, life: 0, log: [] })), m[1])) break;
      G.autoPay(g, m[1]);
      G.counter(g, ctx.self.iid, '+1/+1', 1, { effect: true });
      G.move(g, c.iid, 'exile');
      c.castAftermath = true;
      castFree(g, c, ctx, defOf);
      n++;
    }
    G.log(g, `${nameOfSrc(ctx)}: paid ${m[1]} ${n} time${n === 1 ? '' : 's'}.`);
  }, (m, ctx) => !!ctx.self],
  // Finale of Promise (settleBatch29): copied twice with X 10 or more (extraCopies)
  [/^cast an instant and a sorcery with mana value (\d+) or less from your graveyard for free, exiled, copied twice at (\d+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = Number(m[1]);
    for (const kind of ['instant', 'sorcery']) {
      const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(y => y !== ctx.self && isA(y, kind) && cmcOfInst(y, defOf) <= x).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
      if (!c) continue;
      G.move(g, c.iid, 'exile');
      c.castAftermath = true;
      if (x >= Number(m[2])) c.extraCopies = (c.extraCopies || 0) + 2;
      castFree(g, c, ctx, defOf);
    }
  }],
  // Arcane Bombardment (settleBatch29): the copies are each exiled card's spell text, run again
  [/^bombard: exile a random instant or sorcery card from your graveyard and cast copies of each one exiled$/i, (g, m, ctx) => {
    const list = g.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || '')));
    if (list.length) { const c = g.cards[list[G.randomInt(list.length)]]; G.move(g, c.iid, 'exile'); c.exiledWith = ctx.self.iid; }
    const all = g.zones.exile.map(iid => g.cards[iid]).filter(c => c.exiledWith === ctx.self.iid);
    for (const c of all) {
      G.log(g, `${nameOfSrc(ctx)}: a copy of ${c.name}.`);
      const left = runEffect(g, spellText(c, defOfCtx(ctx)), { ...ctx, self: c });
      if (left.length) G.log(g, `${c.name} (copy): do by hand: ${left.join('; ')}.`);
    }
  }, (m, ctx) => !!ctx.self],
  // Kaza (settleBatch29): selfDiscount reads spellDiscountNext
  [/^the next instant or sorcery spell this turn costs less by your (\w+) count$/i, (g, m, ctx) => {
    const n = creatures(g, c => isA(c, m[1])).length;
    g.spellDiscountNext = { turn: g.turn, n };
    G.log(g, `${nameOfSrc(ctx)}: the next instant or sorcery spell this turn costs {${n}} less.`);
  }],
  // Epic Experiment (settleBatch29)
  [/^experiment with the top (\d+) cards$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = Number(m[1]);
    const ids = g.zones.library.slice(0, x);
    ids.forEach(iid => G.move(g, iid, 'exile'));
    for (const iid of ids) {
      const c = g.cards[iid];
      if (/\b(instant|sorcery)\b/i.test(front(c.typeLine || '')) && cmcOfInst(c, defOf) <= x) castFree(g, c, ctx, defOf);
    }
    ids.filter(iid => g.cards[iid] && g.cards[iid].zone === 'exile').forEach(iid => G.move(g, iid, 'graveyard'));
  }],
  // Leyline Dowser: "You may put an instant or sorcery card milled this way into your hand."
  [/^(?:you may )?put an? (instant or sorcery|\w+) card milled this way into your hand$/i, (g, m, ctx) => {
    const c = (g.lastMilled || []).map(iid => g.cards[iid]).find(x => x && x.zone === 'graveyard' && cardFits(x, m[1]));
    if (c) { G.move(g, c.iid, 'hand'); G.log(g, `${nameOfSrc(ctx)}: ${c.name} into the hand.`); }
  }],
  // Windfall (settleBatch29)
  [/^windfall$/i, (g, m, ctx) => {
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const n = Math.max(...tables.map(t => t.zones.hand.length));
    tables.forEach(t => { [...t.zones.hand].forEach(iid => G.move(t, iid, 'graveyard')); G.drawCards(t, n, t !== g); });
    G.log(g, `${nameOfSrc(ctx)}: each player discarded their hand and drew ${n}.`);
  }],
  // Gylwain: "Create a Royal (Sorcerer, Monster) Role token attached to that creature." (the one that entered)
  [/^create an? (\w+) role token attached to that creature$/i, (g, m, ctx) => {
    const host = g.lastEntered && g.lastEntered.zone === 'battlefield' && g.cards[g.lastEntered.iid] ? g.lastEntered : ctx.self;
    makeRole(g, m[1].toLowerCase(), host);
  }, m => !!ROLES[m[1].toLowerCase()]],
  // Liberated Livestock (settleBatch29): your best helpful Auras from your hand or graveyard
  [/^an aura from your hand or graveyard on each of those tokens$/i, (g, m, ctx) => {
    const toks = (ctx.made || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'battlefield' && G.isCreature(c));
    const helps = c => { const b = attachBonus(oracleText(c, defOfCtx(ctx))); return !(b.goad || b.cantAttack || b.cantBlock || b.loseAll || b.noAbilities || b.pow < 0); };
    const auras = [...g.zones.hand, ...g.zones.graveyard].map(iid => g.cards[iid]).filter(c => G.isAura(c) && helps(c));
    toks.forEach((t, i) => { const a = auras[i]; if (!a) return; G.move(g, a.iid, 'battlefield', { put: true }); G.attach(g, a.iid, t.iid, attachBonus(oracleText(a, defOfCtx(ctx)))); });
    G.log(g, `${nameOfSrc(ctx)}: ${Math.min(toks.length, auras.length)} Aura${Math.min(toks.length, auras.length) === 1 ? '' : 's'} on the tokens.`);
  }],
  // Unfinished Business (settleBatch29)
  [/^return your best creature card from your graveyard to the battlefield with up to (\w+) auras or equipment from your graveyard on it$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature card.`);
    G.move(g, c.iid, 'battlefield', { put: true });
    const extras = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isAura(x) || isA(x, 'equipment')).slice(0, toNumber(m[1]));
    extras.forEach(a => { G.move(g, a.iid, 'battlefield', { put: true }); G.attach(g, a.iid, c.iid, attachBonus(oracleText(a, defOf))); });
    G.log(g, `${nameOfSrc(ctx)}: returned ${c.name}${extras.length ? ` with ${extras.map(a => a.name).join(' and ')}` : ''}.`);
  }],
  // Knickknack Ouphe (settleBatch29)
  [/^reveal the top (x|\d+) cards for auras with mana value (?:x|\d+) or less, the rest on the bottom$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = /^x$/i.test(m[1]) ? (ctx.self && ctx.self.xValue) || 0 : Number(m[1]);
    const top = g.zones.library.slice(0, x);
    const auras = top.filter(iid => G.isAura(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) <= x);
    auras.forEach(iid => { G.move(g, iid, 'battlefield', { put: true }); placeAura(gameOf(g, ctx) || g, g, g.cards[iid], defOf); });
    const rest = top.filter(iid => !auras.includes(iid));
    g.zones.library = g.zones.library.filter(iid => !rest.includes(iid)).concat(G.shuffleArray(rest));
    G.log(g, `${nameOfSrc(ctx)}: ${auras.length} Aura${auras.length === 1 ? '' : 's'} onto the battlefield.`);
  }],
  // Marwyn, the Nurturer: "Add an amount of {G} equal to Marwyn's power." (activated from its menu: activatedAbilities' pool)
  [/^add an amount of \{([WUBRGC])\} equal to (?:its|this creature's|.+?'s) power$/i, (g, m, ctx) => {
    const n = Math.max(0, stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx))).pow);
    g.mana[m[1].toUpperCase()] = (g.mana[m[1].toUpperCase()] || 0) + n;
    G.log(g, `${ctx.self.name}: added {${m[1].toUpperCase()}} × ${n}.`);
  }, (m, ctx) => !!ctx.self],
  // Ashnod the Uncaring: "if one or more permanents were sacrificed to activate it, you may copy that ability" (app.js keeps lastAbility)
  [/^copy the last ability you activated, if it sacrificed something$/i, (g, m, ctx) => {
    const last = g.lastAbility;
    const src = last && last.turn === g.turn && last.sacrificed && g.cards[last.iid];
    if (!src || last.copied) return;
    last.copied = true;
    G.log(g, `${nameOfSrc(ctx)}: copied ${src.name}'s ability.`);
    const left = runEffect(g, last.effect, { ...ctx, self: src });
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }],
  // Mirrorworks: "create a token that's a copy of that artifact" (the one that entered: lastEntered)
  [/^create a token that's a copy of that (?:artifact|creature|permanent)$/i, (g, m, ctx) => {
    const c = g.lastEntered;
    if (!c || !g.cards[c.iid] || c.zone !== 'battlefield') return G.log(g, `${nameOfSrc(ctx)}: nothing to copy.`);
    const tok = G.copyAsToken(g, c.iid);
    if (tok && c.bot) tok.bot = c.bot;
  }],
  // Tawnos, Urza's Apprentice (settleBatch29; app.js keeps lastArtifactAbility)
  [/^copy the last artifact ability you activated this turn$/i, (g, m, ctx) => {
    const last = g.lastArtifactAbility;
    const src = last && last.turn === g.turn && g.cards[last.iid];
    if (!src) return G.log(g, `${nameOfSrc(ctx)}: no artifact ability activated this turn to copy.`);
    G.log(g, `${nameOfSrc(ctx)}: copied ${src.name}'s ability.`);
    const left = runEffect(g, last.effect, { ...ctx, self: src });
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }],
  // Stumpsquall Hydra (settleBatch29): "put X +1/+1 counters on this creature" (X: what was paid for it)
  [/^put x ([\w+/-]+) counters on (?:this creature|it)$/i, (g, m, ctx) => {
    const n = ctx.self.xValue || 0;
    if (n) G.counter(g, ctx.self.iid, m[1].toLowerCase(), n, { effect: true });
    G.log(g, `${ctx.self.name}: ${n} ${m[1]} counter${n === 1 ? '' : 's'}.`);
  }, (m, ctx) => !!ctx.self],
  // Skeletal Scrying (settleBatch29): its additional cost, paid as it resolves (lands first, then the cheapest)
  [/^exile (\d+) cards from your graveyard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pick = [...g.zones.graveyard].filter(iid => iid !== (ctx.self && ctx.self.iid))
      .sort((a, b) => (G.isLand(g.cards[b]) - G.isLand(g.cards[a])) || (cmcOfInst(g.cards[a], defOf) - cmcOfInst(g.cards[b], defOf))).slice(0, Number(m[1]));
    pick.forEach(iid => G.move(g, iid, 'exile'));
    G.log(g, `${nameOfSrc(ctx)}: exiled ${pick.length} card${pick.length === 1 ? '' : 's'} from the graveyard.`);
  }],
  // Overclocked Electromancer: "double its power until end of turn"
  [/^double (?:its|this creature's) power until end of turn$/i, (g, m, ctx) => {
    const c = ctx.self;
    const p = Math.max(0, stats(c, factsOf(c, defOfCtx(ctx))).pow);
    c.pump = { pow: 0, tou: 0, ...c.pump };
    c.pump.pow += p;
    G.log(g, `${c.name}: power doubled (${p * 2}).`);
  }, (m, ctx) => !!ctx.self],
  // Nahiri, the Harbinger's −8: "Return it to your hand at the beginning of the next end step." (the card it found: lastSearched)
  [/^return it to your hand at the beginning of the next end step$/i, (g, m, ctx) => {
    const c = (g.lastSearched || []).map(iid => g.cards[iid]).find(x => x && x.zone === 'battlefield');
    if (!c) return;
    atNextEnd(gameOf(g, ctx) || g, g, { bounce: c.iid, why: nameOfSrc(ctx) });
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} returns to the hand at the beginning of the next end step.`);
  }],
  // Kelsien, the Plague: "When that creature dies this turn, you get an experience counter." (the creature it just hit: g.lastTarget; only right away)
  [/^when that creature dies this turn, you get an experience counter$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (!c || c.zone === 'battlefield') return;
    g.experience = (g.experience || 0) + 1;
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} died, ${g.experience} experience counter${g.experience === 1 ? '' : 's'}.`);
  }],
  // Titan Hunter: "this creature deals 4 damage to that player" (the player whose end step it is: phaseActive)
  [/^this creature deals (\w+) damage to that player$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (!game || !phaseActive) return false;
    damagePlayer(game, phaseActive === game ? 'you' : 'opp', toNumber(m[1]), nameOfSrc(ctx), defOfCtx(ctx));
  }],
  // Fireflux Squad (settleBatch29b): a token or a creature with mana value 2 or less is traded for the next creature card of your library
  [/^trade a cheap other attacker for the next creature card of your library, tapped and attacking$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pick = creatures(g, c => c.attacking && c !== ctx.self && !c.commander && (c.token || cmcOfInst(c, defOf) <= 2)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no cheap attacker to trade.`);
    G.move(g, pick.iid, 'exile');
    G.log(g, `${nameOfSrc(ctx)}: exiled ${pick.name}.`);
    for (const iid of revealUntil(g, { n: 'a', what: 'creature', to: 'battlefield', rest: 'bottom' }, ctx)) {
      const c = g.cards[iid];
      if (!c || c.zone !== 'battlefield') continue;
      c.tapped = true;
      c.tappedFor = null;
      c.attacking = true;
      c.attackedNow = true;
      ctx.joined = [...(ctx.joined || []), c.iid];
    }
  }],
  // Odric, Master Tactician (settleBatch29b): you'd have none of them block
  [/^creatures your opponents control can't block this combat$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    for (const c of o ? creatures(o) : []) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] };
    G.log(g, `${nameOfSrc(ctx)}: you choose that no creature blocks.`);
  }, (m, ctx) => !!ctx.other],
  // Cavalry Pegasus: "each attacking Human gains flying until end of turn"
  [/^each attacking (\w+?)s? gains? (.+?) until end of turn$/i, (g, m, ctx) => {
    const list = creatures(g, c => c.attacking && isA(c, singular(m[1])));
    list.forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...kwWords(m[2])])] }; });
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} attacking ${m[1]}${list.length === 1 ? '' : 's'} gain ${m[2]}.`);
  }, m => kwWords(m[2]).length > 0],
  // Garna, the Bloodflame: "return to your hand all creature cards in your graveyard that were put there from anywhere this turn" (game.js's graveTurn)
  [/^return to your hand all creature cards in your graveyard that were put there from anywhere this turn$/i, (g, m, ctx) => {
    const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c) && c.graveTurn === g.turn);
    list.forEach(c => G.move(g, c.iid, 'hand'));
    G.log(g, `${nameOfSrc(ctx)}: returned ${list.length ? andList(list.map(c => c.name)) : 'nothing'} to the hand.`);
  }],
  // Dire Tactics: "you lose life equal to that creature's toughness" (the creature it exiled: g.lastTarget)
  [/^you lose life equal to that creature's toughness$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    const n = c ? Math.max(0, num(factsOf(c, defOfCtx(ctx)).toughness)) : 0;
    if (n) runEffect(g, `you lose ${n} life`, ctx);
  }],
  // Bonder's Ornament: "Each player who controls a permanent named Bonder's Ornament draws a card."
  [/^each player who controls a permanent named (.+?) draws a card$/i, (g, m, ctx) => {
    [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => {
      if (permanents(t).some(c => c.name.toLowerCase() === m[1].toLowerCase())) { G.drawCards(t, 1, !t.bot); G.log(t, `${m[1]}: drew a card.`); }
    });
  }],
  // Stitcher Geralf (settleBatch29b)
  [/^each player mills (\w+) cards, and the two strongest creature cards milled are exiled for an x\/x zombie$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const tables = [g, otherOf(g, ctx)].filter(t => t && t.zones);
    tables.forEach(t => G.mill(t, toNumber(m[1])));
    const pow = c => Math.max(0, num(factsOf(c, defOf).power));
    const best = tables.flatMap(t => (t.lastMilled || []).map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c.zone === 'graveyard' && G.isCreature(x.c))
      .sort((a, b) => pow(b.c) - pow(a.c)).slice(0, 2);
    const x = best.reduce((n, y) => n + pow(y.c), 0);
    best.forEach(y => G.move(y.t, y.c.iid, 'exile'));
    G.createToken(g, { custom: true, name: 'Zombie', typeLine: 'Token Creature — Zombie', pt: `${x}/${x}`, text: '' }, { quiet: true });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${best.length ? andList(best.map(y => y.c.name)) : 'no creature cards'}; a ${x}/${x} Zombie.`);
  }],
  // Hour of Eternity (settleBatch29b): token copies that are 4/4 Zombies (becomes, for good)
  [/^exile your (x|\d+) best creature cards from your graveyard as (\d+)\/(\d+) zombie token copies$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = /^x$/i.test(m[1]) ? (ctx.self && ctx.self.xValue) || 0 : toNumber(m[1]);
    m = [m[0], m[2], m[3]];
    const pick = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, n);
    for (const c of pick) {
      G.move(g, c.iid, 'exile');
      const tok = G.createToken(g, { id: c.id, name: c.name, typeLine: c.typeLine }, { quiet: true });
      if (tok) tok.becomes = { pt: `${m[1]}/${m[2]}`, types: ['zombie'], kw: [], forever: true };
    }
    G.log(g, `${nameOfSrc(ctx)}: ${pick.length ? `${m[1]}/${m[2]} Zombie copies of ${andList(pick.map(c => c.name))}` : 'no creature cards'}.`);
  }],
  // Dark Salvation (settleBatch29b): -1/-1 for each Zombie you control on the opponent's best creature it kills, else its biggest
  [/^shrink an opponent's creature by your zombie count$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const n = creatures(g, c => isA(c, 'zombie')).length;
    if (!o || !n) return;
    const st = c => stats(c, factsOf(c, defOf));
    const list = creatures(o, c => !st(c).kw.has('hexproof') && !st(c).kw.has('shroud')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf));
    const c = list.find(x => st(x).tou - (x.damageTaken || 0) <= n) || list[0];
    if (!c) return;
    pumpBy(c, -n, -n);
    G.log(g, `${nameOfSrc(ctx)}: ${c.name} gets -${n}/-${n}.`);
    if (st(c).tou - (c.damageTaken || 0) <= 0 && !st(c).kw.has('indestructible')) G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
  }, (m, ctx) => !!ctx.other],
  // Aetherspouts: "For each attacking creature, its owner puts it on their choice of the top or bottom of their library." (on top)
  [/^for each attacking creature, its owner puts it on their choice of the top or bottom of their library$/i, (g, m, ctx) => {
    const gone = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => creatures(t, c => c.attacking).map(c => { G.move(t, c.iid, c.commander ? 'command' : 'library', { index: 0 }); return c.name; }));
    G.log(g, `${nameOfSrc(ctx)}: ${gone.length ? `${andList(gone)} went on top of the library` : 'no attacking creatures'}.`);
  }],
  // Empty the Laboratory (settleBatch29b): your cheapest Zombies first
  [/^sacrifice (x|\d+) zombies for as many zombie creature cards from the top of your library$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = /^x$/i.test(m[1]) ? (ctx.self && ctx.self.xValue) || 0 : toNumber(m[1]);
    const gone = creatures(g, c => isA(c, 'zombie')).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, x);
    gone.forEach(c => { G.move(g, c.iid, c.commander ? 'command' : 'graveyard'); sacrificed(gameOf(g, ctx) || g, g, c, defOf, ctx); });
    G.log(g, `${nameOfSrc(ctx)}: sacrificed ${gone.length ? andList(gone.map(c => c.name)) : 'no Zombies'}.`);
    if (gone.length) revealUntil(g, { n: String(gone.length), what: 'zombie creature', to: 'battlefield', rest: 'bottom' }, ctx);
  }],
  // Ghouls' Night Out (settleBatch29b): Zombies (their type line) with decayed (extraKw)
  [/^the best creature card of each graveyard joins you as a zombie with decayed$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const c = t.zones.graveyard.map(iid => t.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
      if (!c) continue;
      const mine = t === g ? c : takeCard(t, c.iid, g, 'exile', { defOf, quiet: true });
      G.move(g, mine.iid, 'battlefield', { put: true });
      const type = front(mine.typeLine || '');
      if (!isA(mine, 'zombie')) mine.typeLine = `${type}${type.includes('—') ? '' : ' —'} Zombie`;
      mine.extraKw = [...new Set([...(mine.extraKw || []), 'decayed'])];
      G.log(g, `${nameOfSrc(ctx)}: ${mine.name} joined you as a Zombie with decayed.`);
    }
  }],
  // Ravenous Rotbelly (settleBatch29b): your cheapest other Zombies (none worth more than the opponent's best creature), no more than it has creatures
  [/^sacrifice up to (\w+) cheap other zombies, and the opponent as many creatures$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const theirs = o ? creatures(o) : [];
    const top = Math.max(0, ...theirs.map(c => worthOf(c, defOf)));
    const gone = creatures(g, c => c !== ctx.self && !c.commander && isA(c, 'zombie') && worthOf(c, defOf) <= top).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, Math.min(toNumber(m[1]) || 0, theirs.length));
    gone.forEach(c => { G.move(g, c.iid, 'graveyard'); sacrificed(gameOf(g, ctx) || g, g, c, defOf, ctx); });
    G.log(g, `${nameOfSrc(ctx)}: sacrificed ${gone.length ? andList(gone.map(c => c.name)) : 'no Zombies'}.`);
    if (gone.length) ctx.oppsSacrifice(gone.length, 'creature');
  }, (m, ctx) => !!ctx.oppsSacrifice],
  // Shadow Kin (settleBatch29b): a copy of the best creature card milled, if it's better than what it is now (keepLines: its upkeep ability)
  [/^become a copy of the best creature card milled this way, keeping this ability$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    if (!me || me.zone !== 'battlefield') return;
    const best = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => (t.lastMilled || []).map(iid => ({ t, c: t.cards[iid] })))
      .filter(x => x.c.zone === 'graveyard' && G.isCreature(x.c)).sort((a, b) => worthOf(b.c, defOf) - worthOf(a.c, defOf))[0];
    if (!best || worthOf(best.c, defOf) <= worthOf(me, defOf)) return G.log(g, `${me.name}: no better creature card milled.`);
    const keep = me.keepLines || oracleLines(me, defOf).filter(l => /^at the beginning of your upkeep, each player mills \w+ cards\. you may exile a creature card from among the cards milled this way/i.test(l));
    G.move(best.t, best.c.iid, 'exile');
    if (!me.original) me.original = { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null };
    const was = me.name;
    me.id = best.c.id;
    me.name = best.c.name;
    me.typeLine = front(best.c.typeLine);
    me.keepLines = keep;
    if (me.bot) me.bot = facts(defOf(best.c.id) || { typeLine: me.typeLine });
    G.log(g, `${was} exiled ${best.c.name} and became a copy of it.`);
  }, (m, ctx) => !!ctx.self],
  // Cleaver Skaab: "Create two tokens that are copies of the sacrificed creature." (app.js keeps lastSacCard)
  [/^create two tokens that are copies of the sacrificed creature$/i, (g, m, ctx) => {
    const c = g.lastSacCard;
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no sacrificed creature to copy.`);
    for (let i = 0; i < 2; i++) G.createToken(g, { id: c.id, name: c.name, typeLine: c.typeLine, custom: !!c.custom, pt: c.custom && c.custom.pt, text: c.custom && c.custom.text }, { quiet: true });
    G.log(g, `${nameOfSrc(ctx)}: two token copies of ${c.name}.`);
  }],
  // Gorex, the Tombshell: "choose a card at random exiled with Gorex and put that card into its owner's hand"
  [/^return a random card exiled with (?:this creature|.+?) to its owner's hand$/i, (g, m, ctx) => {
    const me = ctx.self;
    const list = g.zones.exile.filter(iid => g.cards[iid].exiledWith === me.iid);
    if (!list.length) return G.log(g, `${me.name}: no card exiled with it.`);
    const iid = list[Math.floor(G.random() * list.length)];
    G.move(g, iid, 'hand');
    G.log(g, `${me.name}: ${g.cards[iid].name} went to the hand.`);
  }, (m, ctx) => !!ctx.self],
  // Alesha, Who Smiles at Death: "return target creature card with power 2 or less from your graveyard to the battlefield tapped and attacking" (the best)
  [/^return target creature card with power (\d+) or less from your graveyard to the battlefield tapped and attacking$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && num(factsOf(x, defOf).power) <= Number(m[1])).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no creature card with power ${m[1]} or less in the graveyard.`);
    G.move(g, c.iid, 'battlefield', { put: true });
    c.tapped = true;
    c.tappedFor = null;
    c.attacking = true;
    c.attackedNow = true;
    ctx.joined = [...(ctx.joined || []), c.iid];
    G.log(g, `${nameOfSrc(ctx)}: returned ${c.name} tapped and attacking.`);
  }],
  // Prowling Geistcatcher: "return each card exiled with it to the battlefield under your control"
  [/^return each card exiled with (?:it|this creature) to the battlefield under your control$/i, (g, m, ctx) => {
    const me = ctx.self;
    const list = g.zones.exile.filter(iid => g.cards[iid].exiledWith === me.iid);
    list.forEach(iid => { delete g.cards[iid].exiledWith; G.move(g, iid, 'battlefield', { put: true }); });
    G.log(g, `${me.name}: returned ${list.length ? andList(list.map(iid => g.cards[iid].name)) : 'nothing'} to the battlefield.`);
  }, (m, ctx) => !!ctx.self],
  // Rat King, Verminister: "Return target creature card and all other cards with the same name as that
  // card from your graveyard to the battlefield tapped."
  [/^return target (.+?) card and all other cards with the same name as that card from your graveyard to the battlefield( tapped)?$/i, (g, m, ctx) => {
    const spec = { min: 1, max: 1, what: m[1].toLowerCase(), from: 'mine', to: 'battlefield', tapped: !!m[2], counters: null, sameName: true };
    if (ctx.moveCards) { ctx.moveCards(spec, ctx.self); return 'pause'; }
    autoMoveCards(g, ctx.other, spec, ctx.self, ctx.defOf || (() => null));
  }],
  // Cards from a graveyard (or your hand) to your hand or the battlefield: Liliana, Junji,
  // Archenemy's Charm, Ugin's −10, The Darkness Crystal. You pick (ctx.moveCards, app.js); Opp picks its best.
  [/^.+$/, (g, m, ctx) => {
    const spec = cardMoveSpec(m[0]);
    if (ctx.moveCards) { ctx.moveCards(spec, ctx.self); return 'pause'; }
    autoMoveCards(g, ctx.other, spec, ctx.self, ctx.defOf || (() => null));
  }, m => !!cardMoveSpec(m[0])],
  // "Destroy target creature", "deals 3 damage to any target"…: ctx.target(effect) picks the target
  // (you're asked; Opp picks its own). See targetEffect.
  // "another target …" and "… other than this creature" can't pick the card itself (eff.exclude);
  // "destroy up to two target creatures" asks twice.
  [/^.+$/, (g, m, ctx) => {
    const eff = targetEffect(m[0]);
    if (ctx.self && ctx.self.iid) {
      eff.srcIid = ctx.self.iid;
      if (eff.another || (targetFilter(eff.what) || {}).notSelf) eff.exclude = ctx.self.iid;
      const card = ctx.self.bot || (ctx.defOf && ctx.defOf(ctx.self.id));
      if (card) eff.colors = colorsOf(card); // for protection from a color
      eff.types = typeWords(ctx.self); // and from a card type (Serra's Emissary)
      if (eff.fromPower) { const st = stats(ctx.self, card || {}); eff.n = Math.max(0, hitOf(st)); } // Warstorm Surge (doubled by Gratuitous Violence)
    }
    if (eff.fromPower && !eff.n) return;
    // "each of up to two target creatures" (Master's Guidance): a different one each time (eff.skip: canTarget)
    const picked = [];
    for (let i = 0; i < (eff.count || 1); i++) {
      const before = g.lastTarget;
      ctx.target(picked.length ? { ...eff, skip: picked.slice() } : eff, m[0], ctx.self);
      if (g.lastTarget && g.lastTarget !== before) picked.push(g.lastTarget.iid);
    }
  }, (m, ctx) => !!ctx.target && !!targetEffect(m[0])],
];

// The effect rules in order: runEffect uses the first one that matches.
const EFFECTS = [...EFFECTS_1, ...EFFECTS_2, ...EFFECTS_3, ...EFFECTS_4];
