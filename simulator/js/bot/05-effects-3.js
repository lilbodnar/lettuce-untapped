/*
 * The computer opponent (Opp), part 5 of 11: 05-effects-3.js
 *
 * The third quarter of EFFECTS (see 03-effects-1.js).
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';

const EFFECTS_3 = [
  [/^narset reveals four free spells$/i, g => { g.zones.library.slice(0, 4).forEach(iid => { G.move(g, iid, 'exile'); const c = g.cards[iid]; if (!G.isLand(c) && !G.isCreature(c)) c.playable = { turn: g.turn, free: true }; }); }],
  [/^blink your best entering permanent until the end step$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const c = permanents(g).filter(x => x !== ctx.self && !x.token && !x.commander && oracleLines(x, defOf).some(l => /^when .+ enters\b/i.test(l))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c || !game) return; G.move(g, c.iid, 'exile'); atNextEnd(game, g, { fromExile: c.iid, why: nameOfSrc(ctx) }); }],
  [/^you lose 2 life unless you used a loyalty ability$/i, (g, m, ctx) => { if (g.loyaltyActTurn !== g.turn) runEffect(g, 'you lose 2 life', ctx); }],
  [/^your planeswalkers may act again$/i, g => { permanents(g).filter(isPlaneswalker).forEach(c => { delete c.loyaltyTurn; delete c.loyaltyTwice; }); }],
  [/^dryads for your commander casts$/i, (g, m, ctx) => { const n = Object.values(g.cards).filter(c => c.commander).reduce((k, c) => k + (c.castCount || 0), 0); for (let i = 0; i < n; i++) { const tok = G.createToken(g, { custom: true, name: 'Forest Dryad', typeLine: 'Token Land Creature — Forest Dryad', pt: '1/1', text: '' }, { quiet: true }); if (tok) tok.tokenColors = ['G']; } }],
  [/^march from velis vel$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const basics = ['plains', 'island', 'swamp', 'mountain', 'forest']; const kinds = {}; permanents(g).filter(G.isLand).forEach(l => (String(front(l.typeLine || '')).split('—')[1] || '').toLowerCase().split(/\s+/).filter(k => k && !basics.includes(k)).forEach(k => { kinds[k] = (kinds[k] || 0) + 1; })); const k = Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(x => x[0])[0]; const c = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!k || !c) return; const x = stats(c, factsOf(c, defOf)); permanents(g).filter(l => G.isLand(l) && isA(l, k)).forEach(l => { l.becomes = { pt: `${x.pow}/${x.tou}`, types: creatureTypes(c), kw: [...x.kw, 'haste'], turn: g.turn }; }); }],
  [/^draw, and discard unless the land was special$/i, (g, m, ctx) => { G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); const basics = ['plains', 'island', 'swamp', 'mountain', 'forest']; const special = g.zones.hand.map(iid => g.cards[iid]).some(c => G.isLand(c) && (String(front(c.typeLine || '')).split('—')[1] || '').toLowerCase().split(/\s+/).some(k => k && !basics.includes(k))); if (special) return; const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); }],
  [/^sand warriors for your deserts$/i, (g, m, ctx) => { const n = permanents(g).filter(c => isDesert(c, g, defOfCtx(ctx))).length; if (n < 5) return; for (let i = 0; i < n; i++) { const tok = G.createToken(g, { custom: true, name: 'Sand Warrior', typeLine: 'Token Creature — Sand Warrior', pt: '1/1', text: '' }, { quiet: true }); if (tok) { tok.tokenColors = ['R', 'G', 'W']; tok.pump = { pow: 0, tou: 0, kw: ['haste'] }; } } }],
  [/^a land of yours becomes a citizen of the gates$/i, g => { const n = 2 * permanents(g).filter(c => isA(c, 'gate')).length; const l = permanents(g).filter(c => G.isLand(c) && !G.isCreature(c)).sort((a, b) => (a.tapped - b.tapped))[0]; if (!n || !l) return; l.becomes = { pt: `${n}/${n}`, types: ['citizen'], kw: ['haste'], turn: g.turn }; }],
  [/^frogantua mills and keeps the lands$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 0; const ids = g.zones.library.slice(0, n); G.mill(g, n); ids.filter(iid => g.cards[iid].zone === 'graveyard' && G.isLand(g.cards[iid])).forEach(iid => { G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; }); }],
  [/^copy your next spell this turn$/i, g => { g.copyNextTurn = g.turn; g.copyNextN = 1; }], // Sunken Palace
  [/^exile seven of your graveyard cards$/i, g => { g.zones.graveyard.slice(0, 7).forEach(iid => G.move(g, iid, 'exile')); }], // Sunken Palace's cost
  [/^add two mana of different colors$/i, g => { const a = neededColor(g); g.mana[a] = (g.mana[a] || 0) + 1; const b = WUBRG.find(k => k !== a); g.mana[b] = (g.mana[b] || 0) + 1; }], // Interplanar Beacon
  [/^add one mana of any type that a land you control could produce$/i, g => { const k = neededColor(g); g.mana[k] = (g.mana[k] || 0) + 1; }], // Horizon of Progress
  [/^aggressive biomancy$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const x = (ctx.self && ctx.self.xValue) || 0; const c = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; const o = otherOf(g, ctx) || otherTable(g); if (!c || !x) return; for (let i = 0; i < x; i++) { const tok = G.copyAsToken(g, c.iid); const foe = tok && o && o.zones && creatures(o, f => stats(f, factsOf(f, defOf)).tou <= stats(tok, factsOf(tok, defOf)).pow).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (foe && game) fightOn(game, g, tok, o, foe, defOf); } }],
  [/^the opponent's best creature phases out$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) { c.phasedOut = true; delete c.attacking; } }],
  [/^untap (\w+) of your lands$/i, (g, m) => { permanents(g).filter(c => G.isLand(c) && c.tapped).slice(0, toNumber(m[1]) || 0).forEach(c => { c.tapped = false; c.tappedFor = null; }); }],
  [/^blast the charge counters$/i, (g, m, ctx) => { const n = ((ctx.self && ctx.self.counters) || {}).charge || 0; const defOf = defOfCtx(ctx); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => !G.isLand(c) && cmcOfInst(c, defOf) === n && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); }],
  [/^sacrifice this unless it escaped$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.zone === 'battlefield' && !me.escaped) G.move(g, me.iid, me.commander ? 'command' : 'graveyard'); }, (m, ctx) => !!ctx.self],
  [/^dark depths thaws$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield') return; if (((me.counters || {}).ice || 0) > 0) G.counter(g, me.iid, 'ice', -1); if (((me.counters || {}).ice || 0) > 0) return; G.move(g, me.iid, 'graveyard'); const tok = G.createToken(g, { custom: true, name: 'Marit Lage', typeLine: 'Legendary Token Creature — Avatar', pt: '20/20', text: 'Flying, indestructible' }, { quiet: true }); if (tok) tok.tokenColors = ['B']; G.log(g, 'Dark Depths: Marit Lage arrives.'); }, (m, ctx) => !!ctx.self],
  [/^the opponent fetches a basic land$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const iid = o && o.zones && o.zones.library.find(i => /\bbasic\b/i.test(o.cards[i].typeLine || '') && G.isLand(o.cards[i])); if (iid) { G.move(o, iid, 'battlefield', { put: true }); G.shuffle(o); } }],
  // ---- 20-23 decks, chunk 1 (settleNear) ----
  [/^the opponent's best creature can't attack or block this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't attack", "can't block"])] }; }, (m, ctx) => !!ctx.other], // Endbringer
  [/^mirko raises a smaller creature$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); if (!me) return; const p = stats(me, factsOf(me, defOf)).pow; const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && num(factsOf(x, defOf).power) < p).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; G.move(g, c.iid, 'battlefield', { put: true }); G.counter(g, c.iid, 'finality', 1); }, (m, ctx) => !!ctx.self],
  [/^the steamboat takes two from each player$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); if (!me) return; [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => creatures(t, c => !c.token && !G.isVehicle(c) && c !== me).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, 2).forEach(c => { G.move(t, c.iid, 'exile'); c.exiledWith = me.iid; c.returnWhenGone = true; })); }, (m, ctx) => !!ctx.self],
  [/^the steamboat drops one off and investigates$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const x = [otherOf(g, ctx) || otherTable(g), g].filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => ({ t, c: t.cards[iid] }))).find(y => y.c.exiledWith === me.iid); if (!x) return; delete x.c.returnWhenGone; G.move(x.t, x.c.iid, 'graveyard'); runEffect(g, 'investigate', ctx); }, (m, ctx) => !!ctx.self],
  [/^an instant or sorcery card in your graveyard is castable this turn, exiled after$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => x !== ctx.self && /\b(instant|sorcery)\b/i.test(front(x.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; c.graveOkTurn = g.turn; c.castAftermath = true; }],
  [/^lazav copies a graveyard creature with mana value (\w+)$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); const n = toNumber(m[1]); const c = me && g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && cmcOfInst(x, defOf) === n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; const keep = oracleLines(me, defOf).find(l => /^\{x\}: .+ becomes a copy of target creature card in your graveyard/i.test(l)); me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.typeLine = `Legendary ${front(c.typeLine).replace(/^legendary /i, '')}`; if (me.bot) me.bot = facts(defOf(c.id) || { typeLine: me.typeLine }); if (keep) me.keepLines = [keep]; }, (m, ctx) => !!ctx.self],
  [/^pay 1 life to return this card from your graveyard$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'graveyard' || lifeOfTable(g, ctx) <= 5) return; runEffect(g, 'you lose 1 life', ctx); G.move(g, me.iid, 'hand'); }],
  [/^the opponent returns its costliest permanent and discards$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const c = permanents(o).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'hand'); const w = worstInHand(o); if (w) G.move(o, w, 'graveyard'); }, (m, ctx) => !!ctx.other],
  [/^benthic copies the opponent's best creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; const st1 = stats(c, factsOf(c, defOf)); const tok = G.createToken(g, { id: c.id, name: c.name, typeLine: front(c.typeLine) }, { quiet: true }); if (!tok) return; tok.becomes = { pt: `${st1.pow}/${st1.tou}`, types: ['eldrazi'], kw: [], forever: true }; tok.tokenColors = []; G.log(g, `${nameOfSrc(ctx)}: a ${st1.pow}/${st1.tou} Eldrazi copy of ${c.name}.`); }, (m, ctx) => !!ctx.other],
  [/^selective obliteration$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => { const by = {}; permanents(t).forEach(c => colorsOfInst(c, defOf).forEach(k => { by[k] = (by[k] || 0) + worthOf(c, defOf); })); const keep = Object.entries(by).sort((a, b) => b[1] - a[1]).map(x => x[0])[0]; permanents(t).filter(c => { const cs = colorsOfInst(c, defOf); return cs.length && !(cs.length === 1 && cs[0] === keep); }).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'exile')); }); }],
  [/^trade your 1s for eldrazi angels$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const list = creatures(g, c => c !== ctx.self && !c.commander && (num(factsOf(c, defOf).power) <= 1 || num(factsOf(c, defOf).toughness) <= 1)); list.forEach(c => G.move(g, c.iid, 'graveyard')); for (let i = 0; i < list.length; i++) runEffect(g, 'create a 4/4 colorless Eldrazi Angel creature token with flying and vigilance', ctx); }],
  [/^the mindrender steals the next spell for life$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; let c = null; while (o.zones.library.length && !c) { const iid = o.zones.library[0]; G.move(o, iid, 'exile'); if (!G.isLand(o.cards[iid])) c = o.cards[iid]; } if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf }); const k = cmcOfInst(mine, defOf); if (lifeOfTable(g, ctx) <= k + 5) return; runEffect(g, `you lose ${k} life`, ctx); mine.playable = { turn: g.turn, free: true }; }, (m, ctx) => !!ctx.other],
  [/^the twins pick the opponent's blockers$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const odd = creatures(o, c => !c.tapped && cmcOfInst(c, defOf) % 2 === 1); const even = creatures(o, c => !c.tapped && cmcOfInst(c, defOf) % 2 === 0); const sum = l => l.reduce((n, c) => n + worthOf(c, defOf), 0); (sum(odd) >= sum(even) ? odd : even).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] }; }); }, (m, ctx) => !!ctx.other],
  [/^the cultist takes counters for a discount$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const total = c => Object.values(c.counters || {}).reduce((n, k) => n + Math.max(0, k || 0), 0); const c = o && o.zones && permanents(o).filter(x => total(x) > 0).sort((a, b) => total(b) - total(a))[0]; const n = c ? total(c) : 0; if (c) c.counters = {}; if (n) g.cultistNext = { turn: g.turn, n }; }], // Mutated Cultist (selfDiscount; spellCast uses it up)
  [/^blink the opponent's best nonland permanent tapped$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const c = permanents(o).filter(x => !G.isLand(x) && x !== ctx.self).sort((a, b) => (b.token - a.token) || worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.move(o, c.iid, 'exile'); if (c.token || o.cards[c.iid] !== c) return; G.move(o, c.iid, 'battlefield', { put: true }); c.tapped = true; }, (m, ctx) => !!ctx.other],
  [/^the behemoth inverts$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); creatures(g, c => { const x = stats(c, factsOf(c, defOf)); return x.tou > x.pow; }).forEach(c => { const x = stats(c, factsOf(c, defOf)); pumpBy(c, x.tou - x.pow, x.pow - x.tou); }); const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) creatures(o, c => stats(c, factsOf(c, defOf)).pow <= 0).forEach(c => { const x = stats(c, factsOf(c, defOf)); pumpBy(c, x.tou - x.pow, x.pow - x.tou); }); }],
  [/^ugin hides a card under a spirit$/i, (g, m, ctx) => { const top = g.zones.library[0]; if (top) { G.move(g, top, 'exile'); g.cards[top].faceDown = true; } const tok = G.createToken(g, { custom: true, name: 'Spirit', typeLine: 'Token Creature — Spirit', pt: '2/2', text: '' }, { quiet: true }); if (tok) { tok.tokenColors = []; if (top) tok.uginCard = top; } }], // the card comes back as the token leaves (cardMoved)
  [/^the opponent exiles its top two cards$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) o.zones.library.slice(0, 2).forEach(iid => G.move(o, iid, 'exile')); }],
  [/^scions for your nontoken dead$/i, (g, m, ctx) => { const n = g.myDeathsTurn === g.turn ? (g.myDead || []).filter(d => !d.token).length : 0; for (let i = 0; i < n; i++) runEffect(g, 'create a 1/1 colorless Eldrazi Scion creature token with "Sacrifice this token: Add {C}."', ctx); }],
  [/^process two to counter target spell$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const ids = o && o.zones ? o.zones.exile.filter(iid => !o.cards[iid].suspended && !o.cards[iid].playable) : []; if (ids.length < 2) return; ids.slice(0, 2).forEach(iid => G.move(o, iid, 'graveyard')); return runEffect(g, 'counter target spell', ctx); }],
  [/^exile the opponent's best creature with power or toughness 1 or less$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const c = o && o.zones && creatures(o, x => { const y = stats(x, factsOf(x, defOf)); return y.pow <= 1 || y.tou <= 1; }).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'exile'); }, (m, ctx) => !!ctx.other],
  [/^stir up a colorless card$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 5); const lands = permanents(g).filter(G.isLand).length; const pick = ids.filter(iid => !colorsOfInst(g.cards[iid], defOf).length).sort((a, b) => { const v = c => (G.isLand(c) ? (lands < 5 ? 20 : 0) : 5 + cmcOfInst(c, defOf)); return v(g.cards[b]) - v(g.cards[a]); })[0]; if (pick) G.move(g, pick, 'hand'); ids.filter(iid => iid !== pick).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  // ---- Miracle Worker, Maestros Massacre, Timeless Wisdom (settleNear) ----
  [/^the master of keys grows and mills$/i, (g, m, ctx) => { const me = ctx.self; const x = (me && me.xValue) || 0; if (!x) return; if (me.zone === 'battlefield') G.counter(g, me.iid, '+1/+1', x, { effect: true }); G.mill(g, 2 * x); }],
  [/^counters for the spell on your best creature$/i, (g, m, ctx) => { const n = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOfCtx(ctx)) : 0; const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (n && c) G.counter(g, c.iid, '+1/+1', n, { effect: true }); }],
  [/^the vents burn the opponent's best creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!o || !o.zones) return; const c = creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; const left = Math.max(0, stats(c, factsOf(c, defOf)).tou - (c.damageTaken || 0)); applyTarget(game || g, o, c, { action: 'damage', n: 6, what: 'creature' }, nameOfSrc(ctx), defOf, g); if (game && 6 > left) addLife(game, g === game ? 'you' : 'opp', 6 - left); }],
  [/^bounce your cheapest nonland permanent to draw$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = permanents(g).filter(x => !G.isLand(x) && !x.token && !x.owner && !x.commander && x !== ctx.self && cmcOfInst(x, defOf) <= 3).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; if (!c) return; G.move(g, c.iid, 'hand'); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^arvinox takes the bottom card$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones || !o.zones.library.length) return; const c = takeCard(o, o.zones.library[o.zones.library.length - 1], g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (c && !G.isLand(c) && !/\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))) c.playable = { forever: true, anyMana: true }; }],
  [/^the shepherd remakes the dead as a nightmare$/i, (g, m, ctx) => { const d = ctx.dead; if (!d || g.cards[d.iid] !== d || d.zone !== 'graveyard') return; G.move(g, d.iid, 'exile'); const tok = G.copyAsToken(g, d.iid); if (tok) tok.becomes = { pt: '1/1', types: ['nightmare'], kw: [], forever: true }; }],
  [/^spirit-sister's call trades up$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const cards = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => PERM_TYPES.some(k => isA(c, k))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)); for (const card of cards) { const kinds = PERM_TYPES.filter(k => isA(card, k)); const fodder = permanents(g).filter(p => !p.commander && kinds.some(k => isA(p, k)) && (p.token || cmcOfInst(p, defOf) < cmcOfInst(card, defOf))).sort((a, b) => (b.token - a.token) || cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0]; if (!fodder) continue; G.move(g, fodder.iid, 'graveyard'); G.move(g, card.iid, 'battlefield', { put: true }); card.exileOnLeave = true; return; } }],
  [/^diabolic vision$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 5); const lands = permanents(g).filter(G.isLand).length; const want = c => (G.isLand(c) ? (lands < 5 ? 10 : 0) : cmcOfInst(c, defOfCtx(ctx)) <= lands + 1 ? 5 + cmcOfInst(c, defOfCtx(ctx)) : 1); const best = [...ids].sort((a, b) => want(g.cards[b]) - want(g.cards[a]))[0]; if (best) G.move(g, best, 'hand'); }],
  [/^discard two cards or an enchantment$/i, (g, m, ctx) => { const ench = g.zones.hand.map(iid => g.cards[iid]).filter(c => isA(c, 'enchantment')).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx)))[0]; if (ench) return G.move(g, ench.iid, 'graveyard'); for (let i = 0; i < 2; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); } }],
  [/^your spells this turn cost one less$/i, g => { g.sopranoN = (g.sopranoTurn === g.turn ? g.sopranoN || 0 : 0) + 1; g.sopranoTurn = g.turn; }], // Spellbinding Soprano (selfDiscount)
  [/^the concierge suspends itself and a foe$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); if (!me || g.cards[me.iid] !== me || me.zone !== 'graveyard') return; G.move(g, me.iid, 'exile'); me.counters = { ...(me.counters || {}), time: 3 }; me.suspended = true; const o = otherOf(g, ctx) || otherTable(g); const c = o && o.zones && creatures(o, x => !x.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.move(o, c.iid, 'exile'); if (!c.token) { c.counters = { ...(c.counters || {}), time: 3 }; c.suspended = true; } }],
  [/^your best phoenix burns if a creature left your graveyard$/i, (g, m, ctx) => { if (g.creatureLeftGraveTurn !== g.turn) return; const defOf = defOfCtx(ctx); const p = creatures(g, c => isA(c, 'phoenix')).map(c => stats(c, factsOf(c, defOf)).pow).sort((a, b) => b - a)[0]; if (p > 0 && ctx.hitOpps) ctx.hitOpps(p, true); }],
  [/^this card is castable from your graveyard this turn$/i, (g, m, ctx) => { if (ctx.self && ctx.self.zone === 'graveyard' && !g.offTurn) ctx.self.graveOkTurn = g.turn; }], // Syrix, Skyclave Shade (nearDied, landEnteredNow when it's in the graveyard)
  [/^make an example$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const piles = [[], []]; const sum = k => piles[k].reduce((n, c) => n + worthOf(c, defOf), 0); creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).forEach(c => piles[sum(0) <= sum(1) ? 0 : 1].push(c)); piles[sum(0) >= sum(1) ? 0 : 1].forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'graveyard')); }, (m, ctx) => !!ctx.other],
  [/^the opponent's nonland permanents go home$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; permanents(o).filter(c => !G.isLand(c)).forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'hand')); }, (m, ctx) => !!ctx.other],
  [/^xander takes the top card for life$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones || !o.zones.library.length) return; const c = takeCard(o, o.zones.library[0], g, 'exile', { quiet: true, defOf }); if (!c || G.isLand(c)) return; const k = cmcOfInst(c, defOf); if (lifeOfTable(g, ctx) <= k + 5) return; runEffect(g, `you lose ${k} life`, ctx); c.playable = { turn: g.turn, free: true }; }, (m, ctx) => !!ctx.other],
  [/^friend and foe$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const mine = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (mine) G.copyAsToken(g, mine.iid); const o = otherOf(g, ctx) || otherTable(g); const foe = o && o.zones && creatures(o).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (foe) G.move(o, foe.iid, foe.commander ? 'command' : 'hand'); }],
  [/^dig five, keep one, bin the rest$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 5); const lands = permanents(g).filter(G.isLand).length; const want = c => (G.isLand(c) ? (lands < 5 ? 10 : 0) : cmcOfInst(c, defOfCtx(ctx)) <= lands + 1 ? 5 + cmcOfInst(c, defOfCtx(ctx)) : 1); const best = [...ids].sort((a, b) => want(g.cards[b]) - want(g.cards[a]))[0]; ids.forEach(iid => G.move(g, iid, iid === best ? 'hand' : 'graveyard')); }],
  [/^waste management$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const pile = o.zones.graveyard.map(iid => o.cards[iid]).sort((a, b) => (G.isCreature(b) - G.isCreature(a)) || cmcOfInst(b, defOf) - cmcOfInst(a, defOf)); const gone = ctx.self && ctx.self.kicked ? pile : pile.slice(0, 2); const n = gone.filter(c => G.isCreature(c)).length; gone.forEach(c => G.move(o, c.iid, 'exile')); for (let i = 0; i < n; i++) runEffect(g, 'create a 2/2 black Rogue creature token', ctx); }],
  [/^the audacious swap$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; const c = permanents(o).filter(x => !G.isLand(x) && !isA(x, 'enchantment') && !x.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.move(o, c.iid, 'library'); G.shuffle(o); const top = o.cards[o.zones.library[0]]; if (!top) return; G.move(o, top.iid, 'exile'); if (G.isLand(top)) G.move(o, top.iid, 'battlefield', { put: true }); else castFree(o, top, { defOf }, defOf); }, (m, ctx) => !!ctx.other],
  [/^draw for your dead this turn$/i, (g, m, ctx) => { const n = g.myDeathsTurn === g.turn ? g.myDeaths || 0 : 0; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^the buggy goes home if its card is gone$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield') return; if (!g.zones.exile.some(iid => g.cards[iid].exiledWith === me.iid || g.cards[iid].hideawayOf === me.iid)) G.move(g, me.iid, 'hand'); }, (m, ctx) => !!ctx.self],
  [/^pursue the fallen spell$/i, (g, m, ctx) => { const d = ctx.dead; if (!d || g.cards[d.iid] !== d || d.zone !== 'graveyard' || !/\b(instant|sorcery)\b/i.test(front(d.typeLine || ''))) return; G.move(g, d.iid, 'exile'); d.playable = { until: g.turn + 1 }; }],
  [/^wheel your hand plus one$/i, (g, m, ctx) => { const n = g.zones.hand.length; [...g.zones.hand].forEach(iid => G.move(g, iid, 'graveyard')); G.drawCards(g, n + 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^the herald returns the cyclers$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); g.zones.graveyard.map(iid => g.cards[iid]).filter(c => PERM_TYPES.some(k => isA(c, k)) && hasCycling(c, defOf)).forEach(c => G.move(g, c.iid, 'battlefield', { put: true })); }],
  [/^the forager returns a delved spell$/i, (g, m, ctx) => { const me = ctx.self; const c = me && g.zones.exile.map(iid => g.cards[iid]).filter(x => x.exiledWith === me.iid && /\b(instant|sorcery)\b/i.test(front(x.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^a cycling spell returns to your hand$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || '')) && hasCycling(x, defOf)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^this card returns to your hand if you cycled twice$/i, (g, m, ctx) => { if (ctx.self && ctx.self.zone === 'graveyard' && g.cycleTurn === g.turn && g.cycleCount >= 2) G.move(g, ctx.self.iid, 'hand'); }],
  [/^counter target activated or triggered ability you don't control$/i, (g, m, ctx) => G.log(g, `${nameOfSrc(ctx)}: no ability to counter.`)], // Nimble Obstructionist (abilities on the stack aren't kept)
  [/^the moloch frees a cycler$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => hasCycling(x, defOf)).sort((a, b) => (G.isLand(a) - G.isLand(b)) || cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; G.move(g, c.iid, 'exile'); c.playable = { until: g.turn + 1 }; }],
  [/^zenith flare$/i, (g, m, ctx) => { const n = g.zones.graveyard.filter(iid => hasCycling(g.cards[iid], defOfCtx(ctx))).length; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!n) return; if (ctx.hitOpps) ctx.hitOpps(n, true); if (game) addLife(game, g === game ? 'you' : 'opp', n); }],
  // ---- 16-20 decks, chunk 4 (settleNear) ----
  [/^your best party attacker is shielded and explores$/i, (g, m, ctx) => { const c = creatures(g, x => x.attacking && PARTY.some(k => isA(x, k))).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'protection from creature'])] }; runEffect(g, 'it explores', { ...ctx, self: c }); }],
  [/^your best creature card with power (\d+) or less returns tapped$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && num(factsOf(x, defOfCtx(ctx)).power) <= Number(m[1])).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) { G.move(g, c.iid, 'battlefield', { put: true }); c.tapped = true; } }],
  [/^pay \{1\} to loot$/i, (g, m, ctx) => { const opp = isOpps(gameOf(g, ctx) || g, g); if (!g.zones.hand.length || !(opp ? affordable(g, '{1}', 0) : G.autoPay(JSON.parse(JSON.stringify(g)), '{1}'))) return; if (opp) onOpp(gameOf(g, ctx), () => G.autoPay(g, '{1}')); else G.autoPay(g, '{1}'); const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); G.drawCards(g, 1, opp); }],
  [/^trade your spare cards, plus one$/i, (g, m, ctx) => { const lands = permanents(g).filter(G.isLand).length; const away = g.zones.hand.filter(iid => { const c = g.cards[iid]; return G.isLand(c) ? lands >= 5 : cmcOfInst(c, defOfCtx(ctx)) > lands + 2; }); away.forEach(iid => G.move(g, iid, 'graveyard')); G.drawCards(g, away.length + 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^espers to magicite$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; const best = o.zones.graveyard.map(iid => o.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; o.zones.graveyard.slice().forEach(iid => G.move(o, iid, 'exile')); if (best) { const tok = G.createToken(g, { id: best.id, name: best.name, typeLine: `Artifact ${front(best.typeLine).replace(/\bcreature\b/i, 'Creature')}` }, { quiet: true }); if (tok) tok.typeLine = `Artifact Creature — ${(front(best.typeLine).split('—')[1] || '').trim()}`; } }, (m, ctx) => !!ctx.other],
  [/^its power to the opponent if a card left your graveyard$/i, (g, m, ctx) => { if (g.graveLeftTurn !== g.turn) return; const me = ctx.self; const n = me ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 0; if (n && ctx.hitOpps) ctx.hitOpps(n, true); }],
  [/^gogo mimics your best creature$/i, (g, m, ctx) => { const me = ctx.self; const c = creatures(g, x => x !== me).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!me || !c) return; me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.typeLine = front(c.typeLine); if (me.bot) me.bot = facts(defOfCtx(ctx)(c.id) || { typeLine: me.typeLine }); me.copyUntil = g.turn; [me, c].forEach(x => { pumpBy(x, 2, 0); x.pump.kw = [...new Set([...(x.pump.kw || []), 'haste'])]; x.mustAttackUntil = g.turn; }); }, (m, ctx) => !!ctx.self],
  [/^kefka's dance$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); if (!o || !o.zones || !o.zones.graveyard.length) return; const iid = o.zones.graveyard[G.randomInt(o.zones.graveyard.length)]; const c = o.cards[iid]; G.move(o, iid, 'exile'); if (G.isLand(c)) return; const mv = cmcOfInst(c, defOf); castFree(g, takeCard(o, iid, g, 'exile', { quiet: true, defOf }), ctx, defOf); if (mv && ctx.hitOpps) ctx.hitOpps(mv); }, (m, ctx) => !!ctx.other],
  [/^locke's mug$/i, (g, m, ctx) => { let land = false; [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones && t.zones.library.length).forEach(t => { const iid = t.zones.library[0]; G.mill(t, 1); const c = t.cards[iid]; if (G.isLand(c)) land = true; else if (t === g) c.graveOkTurn = g.turn; }); if (land) artifactTokens(g, ctx.self, 1, 'treasure'); }],
  [/^mog's dance$/i, (g, m, ctx) => { const w = worstInHand(g); if (!w) return; const c = g.cards[w]; G.move(g, w, 'graveyard'); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); if (G.isCreature(c)) runEffect(g, 'create a 1/2 white Moogle creature token with lifelink', ctx); else creatures(g, x => isA(x, 'moogle')).forEach(x => G.counter(g, x.iid, '+1/+1', 1, { effect: true })); }],
  [/^rejoin the fight$/i, (g, m, ctx) => { G.mill(g, 3); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'battlefield', { put: true }); }],
  [/^create the blackjack$/i, g => { const tok = G.createToken(g, { id: 'The Blackjack', name: 'The Blackjack', typeLine: 'Legendary Token Artifact — Vehicle', custom: true, pt: '3/3', text: 'Flying\nCrew 2' }, { quiet: true }); if (tok) tok.tokenColors = []; }],
  [/^flip a coin for luck$/i, (g, m, ctx) => { coinFlip(g, ctx); }],
  [/^snort$/i, (g, m, ctx) => { if (g.zones.hand.length >= 5) return; [...g.zones.hand].forEach(iid => G.move(g, iid, 'graveyard')); G.drawCards(g, 5, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^strago sketches$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!o || !o.zones) return; const k = o.zones.library.findIndex(iid => /\b(instant|sorcery|creature)\b/i.test(front(o.cards[iid].typeLine || ''))); if (k < 0) return; o.zones.library.slice(0, k).forEach(iid => G.move(o, iid, 'exile')); const c = takeCard(o, o.zones.library[0], g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); castFree(g, c, ctx, defOfCtx(ctx)); if (G.isCreature(c) && c.zone === 'battlefield') { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; if (game) atNextEnd(game, g, { sacrifice: c.iid }); } }, (m, ctx) => !!ctx.other],
  [/^valigarmanda takes a spell from each graveyard$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => { const c = t.zones.graveyard.map(iid => t.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || ''))).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(t, c.iid, 'exile'); c.exiledWith = ctx.self && ctx.self.iid; }); }],
  [/^valigarmanda's spells are playable$/i, (g, m, ctx) => { lastTables.filter(t => t && t.zones).forEach(t => t.zones.exile.map(iid => t.cards[iid]).filter(c => ctx.self && c.exiledWith === ctx.self.iid).forEach(c => { const mine = t === g ? c : takeCard(t, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); mine.playable = { turn: g.turn, anyMana: true }; })); }],
  [/^regal slivers$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game && monarchOf(game) === (g === game ? 'you' : 'opp')) creatures(g, c => isA(c, 'sliver')).forEach(c => pumpBy(c, 1, 1)); else runEffect(g, 'you become the monarch', ctx); }],
  [/^for the ancestors$/i, (g, m, ctx) => { const types = {}; creatures(g).forEach(c => creatureTypes(c).forEach(k => { types[k] = (types[k] || 0) + 1; })); const k = Object.entries(types).sort((a, b) => b[1] - a[1]).map(x => x[0])[0]; const ids = g.zones.library.slice(0, 6); ids.forEach(iid => { if (k && isA(g.cards[iid], k)) G.move(g, iid, 'hand'); }); G.shuffleArray(ids.filter(iid => g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  [/^harsh mercy$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const main = t => { const n = {}; creatures(t).forEach(c => creatureTypes(c).forEach(k => { n[k] = (n[k] || 0) + 1; })); return Object.entries(n).sort((a, b) => b[1] - a[1]).map(x => x[0])[0]; }; const ts = [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones); const keep = ts.map(main).filter(Boolean); ts.forEach(t => creatures(t, c => !keep.some(k => isA(c, k)) && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); }],
  [/^the djinn's wish$/i, (g, m, ctx) => { const top = g.cards[g.zones.library[0]]; if (!top) return; if (G.isLand(top)) G.move(g, top.iid, 'battlefield', { put: true }); else if (cmcOfInst(top, defOfCtx(ctx)) >= 2) castFree(g, top, ctx, defOfCtx(ctx)); else G.move(g, top.iid, 'exile'); }],
  [/^the seer reveals$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones && t.zones.library.length).forEach(t => { const c = t.cards[t.zones.library[0]]; G.move(t, c.iid, 'hand'); const n = cmcOfInst(c, defOfCtx(ctx)); if (n && game) addLife(game, t === game ? 'you' : 'opp', -n); }); }],
  [/^terminus$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => creatures(t).forEach(c => G.move(t, c.iid, c.commander ? 'command' : (c.token ? 'graveyard' : 'library'), { bottom: true }))); }],
  [/^dream cache$/i, (g, m, ctx) => { G.drawCards(g, 3, isOpps(gameOf(g, ctx) || g, g)); for (let i = 0; i < 2; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'library', { bottom: true }); } }],
  [/^portent$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 3); const lands = permanents(g).filter(G.isLand).length; const want = c => (G.isLand(c) ? (lands < 5 ? 3 : 0) : cmcOfInst(c, defOfCtx(ctx)) <= lands + 1 ? 2 : 1); g.zones.library.splice(0, ids.length, ...[...ids].sort((a, b) => want(g.cards[b]) - want(g.cards[a]))); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^treasure hunt$/i, g => { while (g.zones.library.length) { const iid = g.zones.library[0]; G.move(g, iid, 'hand'); if (!G.isLand(g.cards[iid])) break; } }],
  [/^predict$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o && o.zones) G.mill(o, 1); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^telling time$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 3); if (!ids.length) return; const sorted = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOfCtx(ctx)) - cmcOfInst(g.cards[a], defOfCtx(ctx))); G.move(g, sorted[0], 'hand'); if (sorted[2]) G.move(g, sorted[2], 'library', { bottom: true }); }],
  [/^this aura dresses a manifest$/i, (g, m, ctx) => { const me = ctx.self; const c = manifestFrom(g, g); if (!me || !c) return; G.attach(g, me.iid, c.iid, attachBonus(oracleText(me, defOfCtx(ctx)))); }, (m, ctx) => !!ctx.self],
  [/^aminatou's augury$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const ids = g.zones.library.slice(0, 8); ids.forEach(iid => G.move(g, iid, 'exile')); const cards = ids.map(iid => g.cards[iid]); const land = cards.find(c => G.isLand(c)); if (land) G.move(g, land.iid, 'battlefield', { put: true }); const used = new Set(); cards.filter(c => !G.isLand(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).forEach(c => { const k = CARD_TYPE_CHOICES.find(t => t !== 'land' && isA(c, t) && !used.has(t)); if (!k) return; used.add(k); castFree(g, c, ctx, defOf); }); }],
  [/^skull storm$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!o || !o.zones || !game) return; const c = creatures(o, x => !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); else addLife(game, o === game ? 'you' : 'opp', -Math.ceil(lifeOf(game, o === game ? 'you' : 'opp') / 2)); }],
  [/^the opponent loses the drawn card's mana value$/i, (g, m, ctx) => { const c = g.cards[g.zones.hand[g.zones.hand.length - 1]]; const n = c ? cmcOfInst(c, defOfCtx(ctx)) : 0; if (n && ctx.hitOpps) ctx.hitOpps(n); }],
  [/^the watchtower$/i, (g, m, ctx) => { runEffect(g, 'scry 1', ctx); const top = g.cards[g.zones.library[0]]; if (top && G.isLand(top) && /\bbasic\b/i.test(top.typeLine || '')) { G.move(g, top.iid, 'battlefield', { put: true }); top.tapped = true; } }],
  [/^discover for the newcomer's toughness$/i, (g, m, ctx) => { const c = ctx.entered || ctx.self; const n = c ? Math.max(0, stats(c, factsOf(c, defOfCtx(ctx))).tou) : 0; if (n) runEffect(g, `discover ${n}`, ctx); }],
  [/^a chosen-type creature returns with finality$/i, (g, m, ctx) => { const k = ctx.self && ctx.self.chosenType; const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && (!k || isA(x, k))).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(g, c.iid, 'battlefield', { put: true }); G.counter(g, c.iid, 'finality', 1); }],
  [/^the raptor greets the newcomer$/i, (g, m, ctx) => { const c = ctx.entered; const me = ctx.self; if (!c || !me || c.zone !== 'battlefield') return; applyTarget(gameOf(g, ctx) || g, g, c, { action: 'damage', n: 2, what: 'creature' }, me.name, defOfCtx(ctx), g); if (isA(c, 'dinosaur')) pumpBy(me, 2, 0); }, (m, ctx) => !!ctx.self],
  [/^the descendants' path$/i, (g, m, ctx) => { const top = g.cards[g.zones.library[0]]; if (!top) return; if (G.isCreature(top) && creatures(g).some(c => sharesType(c, top))) castFree(g, top, ctx, defOfCtx(ctx)); else G.move(g, top.iid, 'library', { bottom: true }); }],
  [/^exile two of your creature cards with this$/i, (g, m, ctx) => { g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx))).slice(0, 2).forEach(c => { G.move(g, c.iid, 'exile'); c.exiledWith = ctx.self && ctx.self.iid; }); }], // Coin of Fate's cost
  [/^the coin of fate falls$/i, (g, m, ctx) => { const two = g.zones.exile.map(iid => g.cards[iid]).filter(c => ctx.self && c.exiledWith === ctx.self.iid).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx))); if (two[0]) G.move(g, two[0].iid, 'library', { bottom: true }); if (two[1]) { G.move(g, two[1].iid, 'battlefield', { put: true }); two[1].tapped = true; } }], // Opp sends the better one to the bottom
  [/^exile two of your graveyard cards$/i, g => { g.zones.graveyard.slice(0, 2).forEach(iid => G.move(g, iid, 'exile')); }], // Varina's cost
  // ---- 16-20 decks, chunk 3 (settleNear) ----
  [/^from the catacombs$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const pool = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => G.isCreature(x.c)); const x = pool.sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0]; if (x) { const c = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'graveyard', { quiet: true, defOf }); G.move(g, c.iid, 'battlefield', { put: true }); G.counter(g, c.iid, 'corpse', 1); } g.initiative = true; venture(g, ctx); }],
  [/^exile your face-down permanent face up to play$/i, (g, m, ctx) => { const c = permanents(g).find(x => x.faceDown); if (!c) return; c.faceDown = false; G.move(g, c.iid, 'exile'); c.playable = { turn: g.turn }; }], // Primordial Mist's cost
  [/^the opponent's best creature attacks this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) c.mustAttackUntil = o.turn; }, (m, ctx) => !!ctx.other],
  [/^the whelp burns out on the fourth$/i, (g, m, ctx) => { const me = ctx.self; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!me) return; me.whelp = me.whelp && me.whelp.turn === g.turn ? { turn: g.turn, n: me.whelp.n + 1 } : { turn: g.turn, n: 1 }; if (me.whelp.n === 4 && game) atNextEnd(game, g, { sacrifice: me.iid }); }, (m, ctx) => !!ctx.self],
  [/^the cacodemon arrives$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.castFrom && me.castFrom !== 'hand') return; const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); (o && o.zones ? creatures(o, c => !stats(c, factsOf(c, defOf)).kw.has('indestructible')) : []).forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'graveyard')); creatures(g, c => c !== me).forEach(c => { c.tapped = true; }); }],
  [/^discard your hand for the opponent's creatures$/i, (g, m, ctx) => { const n = g.zones.hand.length; [...g.zones.hand].forEach(iid => { G.move(g, iid, 'graveyard'); discardWatch(g, g.cards[iid], defOfCtx(ctx), gameOf(g, ctx)); }); const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); (o && o.zones ? creatures(o, c => !cantSac(c, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, n) : []).forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'graveyard')); }],
  [/^join forces for power$/i, (g, m, ctx) => { const x = joinForces(g); if (x && ctx.self) pumpBy(ctx.self, x, 0); }, (m, ctx) => !!ctx.self],
  [/^3 damage to each nonwhite creature$/i, (g, m, ctx) => { damageEach(g, ctx, 3, c => !colorsOfInst(c, defOfCtx(ctx)).includes('W'), { what: 'nonwhite creature' }); }],
  [/^the reiver demon arrives$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.castFrom && me.castFrom !== 'hand') return; const defOf = defOfCtx(ctx); [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => !isA(c, 'artifact') && !colorsOfInst(c, defOf).includes('B') && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); }],
  [/^a random creature card from the opponent's graveyard joins you$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const ids = o && o.zones ? o.zones.graveyard.filter(iid => G.isCreature(o.cards[iid])) : []; if (!ids.length) return; const c = takeCard(o, ids[G.randomInt(ids.length)], g, 'graveyard', { quiet: true, defOf: defOfCtx(ctx) }); G.move(g, c.iid, 'battlefield', { put: true }); }, (m, ctx) => !!ctx.other],
  [/^your creatures gain protection from the opponent's main color this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const k = o ? mainColorOfTable(o, defOfCtx(ctx)) : 'R'; creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), `protection from ${k}`])] }; }); }],
  [/^2 damage to the opponent's best creature and those sharing its color$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const best = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!best) return; const ks = colorsOfInst(best, defOf); damageEach(g, ctx, 2, c => c === best || colorsOfInst(c, defOf).some(k => ks.includes(k)), { what: 'creature sharing a color' }); }, (m, ctx) => !!ctx.other],
  [/^the sulfurous blast$/i, (g, m, ctx) => { const n = g.offTurn ? 2 : 3; damageEach(g, ctx, n, () => true); runEffect(g, `you lose ${n} life`, ctx); if (ctx.hitOpps) ctx.hitOpps(n, true); }],
  [/^sacrifice this with no creatures out$/i, (g, m, ctx) => { if ([g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).some(t => creatures(t).length)) return; if (ctx.self && ctx.self.zone === 'battlefield') G.move(g, ctx.self.iid, 'graveyard'); }],
  [/^manifest dread$/i, g => { manifestDread(g); }],
  [/^manifest dread the first time, else turn something up$/i, (g, m, ctx) => { if (allianceCount(g, ctx.self) === 1) return void manifestDread(g); const c = permanents(g).find(x => x.faceDown); if (c) turnUp(gameOf(g, ctx) || g, g, c, defOfCtx(ctx), ctx); }],
  [/^the glitch hides$/i, (g, m, ctx) => { if (permanents(g).some(c => c.faceDown)) return; if (ctx.self && ctx.self.zone === 'battlefield') G.move(g, ctx.self.iid, 'hand'); manifestDread(g); }],
  [/^the disorienting choice$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.zones && permanents(o).filter(x => isA(x, 'artifact') || isA(x, 'enchantment')).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (!c) return; if (worthOf(c, defOf) <= 3) G.move(o, c.iid, 'exile'); else { const land = g.zones.library.map(iid => g.cards[iid]).find(x => G.isLand(x)); if (land) { G.move(g, land.iid, 'battlefield', { put: true }); land.tapped = true; } G.shuffle(g); } }, (m, ctx) => !!ctx.other],
  [/^untap lands for your strongest attacker$/i, (g, m, ctx) => { const x = Math.max(0, ...creatures(g, c => c.attacking).map(c => stats(c, factsOf(c, defOfCtx(ctx))).pow)); permanents(g).filter(c => G.isLand(c) && c.tapped).slice(0, x).forEach(c => { c.tapped = false; c.tappedFor = null; }); }],
  [/^the opponent's best milled card this turn joins you$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const c = o && o.zones && o.zones.graveyard.map(iid => o.cards[iid]).filter(x => x.milledTurn === o.turn && (G.isCreature(x) || isA(x, 'artifact'))).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'graveyard', { quiet: true, defOf: defOfCtx(ctx) }); G.move(g, mine.iid, 'battlefield', { put: true }); }],
  [/^a slime counter on the opponent's best creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) G.counter(o, c.iid, 'slime', 1); }, (m, ctx) => !!ctx.other],
  [/^destroy the opponent's best creature its graveyard allows$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const n = o && o.zones ? o.zones.graveyard.length : 0; const c = o && o.zones && creatures(o, x => cmcOfInst(x, defOf) <= n && !stats(x, factsOf(x, defOf)).kw.has('indestructible')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }, (m, ctx) => !!ctx.other],
  [/^a 1\/1 copy of the enchanted creature$/i, (g, m, ctx) => { const host = ctx.self && g.cards[ctx.self.attachedTo]; if (!host) return; const tok = G.copyAsToken(g, host.iid); if (tok) tok.becomes = { pt: '1/1', types: [], kw: [], forever: true }; }, (m, ctx) => !!ctx.self],
  [/^this aura returns if a horror died$/i, (g, m, ctx) => { const d = ctx.dead; const me = ctx.self; if (d && isA(d, 'horror') && me && me.zone === 'graveyard') G.move(g, me.iid, 'hand'); }],
  [/^cast the best graveyard spell for free$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const pool = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c !== ctx.self && /\b(instant|sorcery)\b/i.test(front(x.c.typeLine || '')) && !G.isCounterspell(factsOf(x.c, defOf).oracle || '')); const x = pool.sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0]; if (!x) return; const c = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'graveyard', { quiet: true, defOf }); c.castAftermath = true; castFree(g, c, ctx, defOf); }],
  [/^an opponent's creature card for a copy of this$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const c = o && o.zones && o.zones.graveyard.map(iid => o.cards[iid]).find(x => G.isCreature(x)); if (!c) return; G.move(o, c.iid, 'exile'); if (ctx.self && ctx.self.zone === 'battlefield') G.copyAsToken(g, ctx.self.iid); }],
  [/^extra turns by five coins$/i, (g, m, ctx) => { const heads = Array.from({ length: 5 }, () => G.randomInt(2)).filter(Boolean).length; const o = otherOf(g, ctx) || otherTable(g); if (o && heads) o.skipTurn = (o.skipTurn || 0) + heads; G.log(g, `${nameOfSrc(ctx)}: ${heads} heads.`); }],
  [/^the opponent's creatures are 1\/1 this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); (o && o.zones ? creatures(o) : []).forEach(c => { c.becomes = { pt: '1/1', types: [], kw: [], turn: o.turn }; }); }, (m, ctx) => !!ctx.other],
  [/^your best exiled flashback card to your hand$/i, (g, m, ctx) => { const c = g.zones.exile.map(iid => g.cards[iid]).filter(x => oracleLines(x, defOfCtx(ctx)).some(l => /^flashback\b/i.test(l))).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^end the combat$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t).forEach(c => { delete c.attacking; delete c.blocking; })); }],
  [/^copy your next spell, twice from a graveyard$/i, (g, m, ctx) => { g.copyNextTurn = g.turn; g.copyNextN = ctx.self && ctx.self.castFrom === 'graveyard' ? 2 : 1; }],
  [/^a full party grows deadly$/i, (g, m, ctx) => { if (partyOf(g).length < 4) return; creatures(g).forEach(c => { G.counter(g, c.iid, '+1/+1', 1, { effect: true }); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'deathtouch'])] }; }); }],
  [/^a full party lifts your best creature$/i, (g, m, ctx) => { if (partyOf(g).length < 4) return; const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; pumpBy(c, 1, 1); c.pump.kw = [...new Set([...(c.pump.kw || []), 'flying'])]; }],
  [/^your best creature gains protection from white this turn$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'protection from W'])] }; }],
  [/^the balance$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx) || otherTable(g);
    const defOf = defOfCtx(ctx);
    if (!o || !o.zones) return;
    const ts = [g, o];
    const lands = Math.min(...ts.map(t => permanents(t).filter(G.isLand).length));
    ts.forEach(t => permanents(t).filter(G.isLand).sort((a, b) => G.producesOf(b).length - G.producesOf(a).length).slice(lands).forEach(c => G.move(t, c.iid, 'graveyard')));
    const hand = Math.min(...ts.map(t => t.zones.hand.length));
    ts.forEach(t => t.zones.hand.map(iid => t.cards[iid]).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(hand).forEach(c => G.move(t, c.iid, 'graveyard')));
    const crs = Math.min(...ts.map(t => creatures(t).length));
    ts.forEach(t => creatures(t).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(crs).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard')));
  }],
  [/^kor warriors for your party$/i, (g, m, ctx) => { const n = partyOf(g).length; if (n) runEffect(g, `create ${n} 1/1 white Kor Warrior creature tokens`, ctx); }],
  [/^drain by your party$/i, (g, m, ctx) => { const n = partyOf(g).length; if (!n) return; if (ctx.hitOpps) ctx.hitOpps(n); runEffect(g, `you gain ${n} life`, ctx); }],
  [/^your angels strike down the opponent's smaller creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); creatures(g, c => isA(c, 'angel')).forEach(a => { const p = stats(a, factsOf(a, defOf)).pow; const c = o && o.zones && creatures(o, x => stats(x, factsOf(x, defOf)).pow < p && !stats(x, factsOf(x, defOf)).kw.has('indestructible')).sort((x, y) => worthOf(y, defOf) - worthOf(x, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }); }],
  [/^the opponent loses the sacrificed creature's power in life$/i, (g, m, ctx) => { const c = g.lastSacCard; const n = c ? Math.max(0, num((c.custom && c.custom.pt ? { power: c.custom.pt.split('/')[0] } : factsOf(c, defOfCtx(ctx))).power)) : 0; if (n && ctx.hitOpps) ctx.hitOpps(n); }],
  [/^drain and treasures by your party$/i, (g, m, ctx) => { const n = partyOf(g).length; if (!n) return; if (ctx.hitOpps) ctx.hitOpps(n); artifactTokens(g, ctx.self, n, 'treasure'); }],
  // ---- 16-20 decks, chunk 2 (settleNear) ----
  [/^venture into the dungeon$/i, (g, m, ctx) => venture(g, ctx)],
  [/^the ursine charge$/i, (g, m, ctx) => { G.mill(g, 1); const me = ctx.self; if (!me) return; me.mustAttackUntil = g.turn; const n = new Set(g.zones.graveyard.flatMap(iid => CARD_TYPE_CHOICES.filter(k => isA(g.cards[iid], k)))).size; pumpBy(me, n, n); me.pump.kw = [...new Set([...(me.pump.kw || []), 'indestructible'])]; }, (m, ctx) => !!ctx.self],
  [/^the hidden card is free with twenty in your graveyard$/i, (g, m, ctx) => { if (g.zones.graveyard.length < 20) return; const c = g.zones.exile.map(iid => g.cards[iid]).find(x => ctx.self && (x.exiledWith === ctx.self.iid || x.hideawayOf === ctx.self.iid)); if (c) castFree(g, c, ctx, defOfCtx(ctx)); }],
  [/^the best of your top three into your hand, the rest milled$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 3); if (!ids.length) return; const pick = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOfCtx(ctx)) - cmcOfInst(g.cards[a], defOfCtx(ctx)))[0]; ids.forEach(iid => G.move(g, iid, iid === pick ? 'hand' : 'graveyard')); }],
  [/^seven rounds of discard or 3 life$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; for (let i = 0; i < 7; i++) { const c = o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx)))[0]; if (c) G.move(o, c.iid, 'graveyard'); else if (ctx.hitOpps) ctx.hitOpps(3); } }],
  [/^a treefolk as big as your lands$/i, g => { const tok = G.createToken(g, { id: 'Treefolk', name: 'Treefolk', typeLine: 'Token Creature — Treefolk', custom: true, pt: '0/0', text: "Reach\nThis token's power and toughness are each equal to the number of lands you control." }, { quiet: true }); if (tok) tok.tokenColors = ['G']; }],
  [/^mill creatures for (x|\d+)$/i, (g, m, ctx) => { const x = Number(m[1]) || (ctx.self && ctx.self.xValue) || 0; let n = 0; const shown = []; while (n < x && g.zones.library.length) { const iid = g.zones.library[0]; if (G.isCreature(g.cards[iid])) { G.move(g, iid, 'graveyard'); n++; } else { shown.push(iid); G.move(g, iid, 'exile'); } } G.shuffleArray(shown).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  [/^the opponent loses an enchantment before a creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; ['enchantment', 'creature'].forEach(k => { const c = permanents(o).filter(x => isA(x, k) && !x.token && !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }); }, (m, ctx) => !!ctx.other],
  [/^vanish into memory$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const defOf = defOfCtx(ctx); const c = o && o.zones && creatures(o, x => !x.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; const p = Math.max(0, stats(c, factsOf(c, defOf)).pow); G.move(o, c.iid, c.token ? 'graveyard' : 'exile'); if (!c.token && game) atNextEnd(game, o, { fromExile: c.iid, why: 'Vanish into Memory' }); if (p) G.drawCards(g, p, isOpps(game || g, g)); }, (m, ctx) => !!ctx.other],
  [/^nihiloor takes the opponent's creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const mine = creatures(g, c => !c.tapped && c !== ctx.self).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; const o = otherOf(g, ctx); if (!mine || !o || !o.zones) return; mine.tapped = true; const p = stats(mine, factsOf(mine, defOf)).pow; const c = creatures(o, x => stats(x, factsOf(x, defOf)).pow <= p && !x.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) gainControl(o, c.iid, g, defOf); }],
  [/^revivify$/i, (g, m, ctx) => { const dead = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c) && c.diedTurn === g.turn); const r = rollDice(g, 1, 20, nameOfSrc(ctx), ctx)[0] + dead.length; dead.forEach(c => G.move(g, c.iid, r >= 15 ? 'battlefield' : 'hand', r >= 15 ? { put: true } : undefined)); }],
  [/^a permanent from your hand for the illusion's power$/i, (g, m, ctx) => { const d = ctx.dead; const p = d ? Math.max(0, num(factsOf(d, defOfCtx(ctx)).power)) : 0; const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => (G.isLand(x) || PERM_TYPES.some(k => isA(x, k))) && cmcOfInst(x, defOfCtx(ctx)) <= p).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'battlefield', { put: true }); }],
  [/^an attacking copy of what this exiled$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const ex = g.zones.exile.map(iid => g.cards[iid]).find(c => ctx.self && c.exiledWith === ctx.self.iid && G.isCreature(c)); if (!ex) return; const tok = G.createToken(g, { id: ex.id, name: ex.name, typeLine: ex.typeLine }, { quiet: true }); if (!tok) return; tok.tapped = true; tok.attacking = true; if (game) atNextEnd(game, g, { sacrifice: tok.iid }); }],
  [/^cast what this rod absorbed for (x|\d+)$/i, (g, m, ctx) => { let budget = Number(m[1]) || Number(ctx.x) || 0; const defOf = defOfCtx(ctx); const pool = lastTables.filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => ({ t, c: t.cards[iid] }))).filter(x => ctx.self && x.c.exiledWith === ctx.self.iid).sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf)); for (const x of pool) { const v = cmcOfInst(x.c, defOf); if (v > budget || G.isCounterspell(factsOf(x.c, defOf).oracle || '')) continue; budget -= v; delete x.c.exiledWith; castFree(g, x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'exile', { quiet: true, defOf }), ctx, defOf); } }],
  [/^your spells from hand cascade this turn$/i, g => { g.yidrisTurn = g.turn; }],
  [/^thrasios's scry$/i, (g, m, ctx) => { runEffect(g, 'scry 1', ctx); const top = g.cards[g.zones.library[0]]; if (!top) return; if (G.isLand(top)) { G.move(g, top.iid, 'battlefield', { put: true }); top.tapped = true; } else G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^the gamekeeper trades itself for a creature$/i, (g, m, ctx) => { const d = ctx.dead; if (d && g.cards[d.iid] && g.cards[d.iid].zone === 'graveyard') G.move(g, d.iid, 'exile'); const k = g.zones.library.findIndex(iid => G.isCreature(g.cards[iid])); if (k < 0) return; g.zones.library.slice(0, k).forEach(iid => G.move(g, iid, 'graveyard')); G.move(g, g.zones.library[0], 'battlefield', { put: true }); }],
  [/^the opponent discards at random$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const h = o && o.zones ? o.zones.hand : []; if (!h.length) return; const iid = h[G.randomInt(h.length)]; G.move(o, iid, 'graveyard'); discardWatch(o, o.cards[iid], defOfCtx(ctx), gameOf(g, ctx)); }, (m, ctx) => !!ctx.other],
  [/^the blood tax$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!game) return; addLife(game, 'you', -1); addLife(game, 'opp', -1); if (ctx.self) G.counter(g, ctx.self.iid, '+1/+1', 2, { effect: true }); }],
  [/^the whims of the fates$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => { const list = permanents(t).filter(c => !G.isLand(c) && c !== ctx.self); G.shuffleArray(list.map(c => c.iid)).slice(0, Math.floor(list.length / 3)).forEach(iid => { const c = t.cards[iid]; if (!cantSac(c, defOf)) G.move(t, iid, c.commander ? 'command' : 'graveyard'); }); }); }],
  [/^boompile$/i, (g, m, ctx) => { if (G.randomInt(2)) return G.log(g, 'Boompile: lost the flip.'); const defOf = defOfCtx(ctx); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => !G.isLand(c) && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); }],
  [/^a food golem copy of the creature that died$/i, (g, m, ctx) => { const d = ctx.dead; if (!d || d.token || !g.cards[d.iid] || g.cards[d.iid].zone !== 'graveyard') return; G.move(g, d.iid, 'exile'); const tok = G.createToken(g, { id: d.id, name: d.name, typeLine: d.typeLine }, { quiet: true }); if (!tok) return; tok.becomes = { pt: '1/1', types: ['food', 'golem', 'artifact'], kw: [], forever: true }; tok.keepLines = ['{2}, {T}, Sacrifice this token: You gain 3 life.']; }],
  [/^an ox or a spell from the top$/i, (g, m, ctx) => { const top = g.zones.library[0]; if (!top) return; G.move(g, top, 'exile'); const c = g.cards[top]; if (G.isLand(c)) runEffect(g, 'create a 2/2 white Ox creature token', ctx); else c.playable = { until: g.turn + 1 }; }],
  [/^a party from your top four$/i, g => { const ids = g.zones.library.slice(0, 4); const taken = []; ids.forEach(iid => { const k = PARTY.find(x => isA(g.cards[iid], x) && !taken.includes(x)); if (k) { taken.push(k); G.move(g, iid, 'hand'); } }); G.shuffleArray(ids.filter(iid => g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  [/^this land is a 2\/2 changeling this turn$/i, (g, m, ctx) => { if (ctx.self) ctx.self.becomes = { pt: '2/2', types: ['shapeshifter'], kw: ['changeling'], turn: g.turn }; }, (m, ctx) => !!ctx.self],
  [/^the realmbreaker takes a land$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; G.mill(o, 3); const c = o.zones.graveyard.map(iid => o.cards[iid]).find(x => G.isLand(x)); if (!c) return; const mine = takeCard(o, c.iid, g, 'graveyard', { quiet: true, defOf: defOfCtx(ctx) }); G.move(g, mine.iid, 'battlefield', { put: true }); mine.tapped = true; }, (m, ctx) => !!ctx.other],
  [/^this becomes a copy of the best creature this turn$/i, (g, m, ctx) => { const me = ctx.self; const c = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(x => x !== me).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!me || !c) return; me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.name = c.name; me.typeLine = front(c.typeLine); if (me.bot) me.bot = facts(defOfCtx(ctx)(c.id) || { typeLine: me.typeLine }); me.copyUntil = g.turn; }, (m, ctx) => !!ctx.self],
  [/^your creatures get \+0\/\+1 this turn$/i, g => { creatures(g).forEach(c => pumpBy(c, 0, 1)); }],
  [/^stick together$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => { const keep = partyOf(t).map(x => x.c); creatures(t, c => !keep.includes(c) && !cantSac(c, defOf)).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard')); }); }],
  [/^your shapeshifters are 4\/4$/i, g => { creatures(g, c => isA(c, 'shapeshifter')).forEach(c => { c.becomes = { pt: '4/4', types: ['shapeshifter'], kw: [], forever: true }; }); }],
  [/^your big creatures hit the opponent's best creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const n = creatures(g, c => stats(c, factsOf(c, defOf)).pow >= 4).reduce((k, c) => k + stats(c, factsOf(c, defOf)).pow, 0); const o = otherOf(g, ctx); const c = n && o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g); }],
  [/^vivien's creature from the top three$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 3); const pick = ids.filter(iid => G.isCreature(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[b], defOfCtx(ctx)) - cmcOfInst(g.cards[a], defOfCtx(ctx)))[0]; ids.filter(iid => iid !== pick).forEach(iid => G.move(g, iid, 'library', { bottom: true })); if (pick) { G.move(g, pick, 'exile'); g.cards[pick].faceDown = true; g.cards[pick].playable = { forever: true }; } }],
  [/^xenagos's revel$/i, g => { g.zones.library.slice(0, 7).forEach(iid => { const c = g.cards[iid]; G.move(g, iid, G.isCreature(c) || G.isLand(c) ? 'battlefield' : 'exile', G.isCreature(c) || G.isLand(c) ? { put: true } : undefined); }); }],
  [/^three counters on each of your creatures that entered this turn$/i, (g, m, ctx) => { creatures(g, c => c.enteredTurn === g.turn).forEach(c => G.counter(g, c.iid, '+1/+1', 3, { effect: true })); }],
  [/^steal the opponent's top card this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o && o.zones) stealTop(g, o, 1, { turn: g.turn, anyMana: true }); }, (m, ctx) => !!ctx.other],
  [/^durnan's creature from the top four$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 4); const pick = ids.filter(iid => G.isCreature(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[b], defOfCtx(ctx)) - cmcOfInst(g.cards[a], defOfCtx(ctx)))[0]; ids.filter(iid => iid !== pick).forEach(iid => G.move(g, iid, 'library', { bottom: true })); if (pick) { G.move(g, pick, 'exile'); g.cards[pick].playable = { forever: true }; } }],
  [/^the delayed blast$/i, (g, m, ctx) => { const n = ctx.self && ctx.self.castFrom === 'exile' ? 5 : 2; const o = otherOf(g, ctx); if (o && o.zones) damageEach(g, ctx, n, () => true, { only: o, what: 'creature the opponent controls' }); if (ctx.hitOpps) ctx.hitOpps(n, true); }],
  [/^the journey exiles four before a d20$/i, (g, m, ctx) => { const me = ctx.self; g.zones.library.slice(0, 4).forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].exiledWith = me && me.iid; }); const r = rollDice(g, 1, 20, nameOfSrc(ctx), ctx)[0]; ctx.roll = r; rollTable(g, r, ctx); }, (m, ctx) => !!ctx.self],
  [/^a land from the journey$/i, (g, m, ctx) => { const c = g.zones.exile.map(iid => g.cards[iid]).find(x => ctx.self && x.exiledWith === ctx.self.iid && G.isLand(x)); if (c) G.move(g, c.iid, 'battlefield', { put: true }); }],
  [/^a wolf grown by the journey$/i, (g, m, ctx) => { const n = g.zones.exile.filter(iid => ctx.self && g.cards[iid].exiledWith === ctx.self.iid && G.isCreature(g.cards[iid])).length; const tok = G.createToken(g, { id: 'Wolf', name: 'Wolf', typeLine: 'Token Creature — Wolf', custom: true, pt: '2/2', text: '' }, { quiet: true }); if (!tok) return; tok.tokenColors = ['G']; if (n) G.counter(g, tok.iid, '+1/+1', n, { effect: true }); }],
  [/^the journey ends$/i, (g, m, ctx) => { g.zones.exile.map(iid => g.cards[iid]).filter(c => ctx.self && c.exiledWith === ctx.self.iid && (G.isLand(c) || PERM_TYPES.some(k => isA(c, k)))).forEach(c => G.move(g, c.iid, 'battlefield', { put: true })); if (ctx.self && ctx.self.zone === 'battlefield') G.move(g, ctx.self.iid, 'graveyard'); }],
  [/^your best creature card is yours to cast until your next turn$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(g, c.iid, 'exile'); c.playable = { until: g.turn + 1 }; }],
  [/^the tome's free spell$/i, (g, m, ctx) => { if (!(g.dungeonsDone > 0)) return; const k = g.zones.library.findIndex(iid => !G.isLand(g.cards[iid])); if (k < 0) return; g.zones.library.slice(0, k).forEach(iid => G.move(g, iid, 'exile')); castFree(g, g.cards[g.zones.library[0]], ctx, defOfCtx(ctx)); }],
  [/^add \{([WUBRGC])\} for each card you've drawn this turn$/i, (g, m) => { g.mana[m[1]] = (g.mana[m[1]] || 0) + (g.drawnThisTurn || 0); }], // Kydele
  // ---- 16-20 decks, chunk 1 (settleNear) ----
  [/^pako fetches$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const haldan = permanents(g).some(w => oracleLines(w, defOf).some(l => NEAR.HALDAN.test(l)));
    let k = 0;
    [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones && t.zones.library.length).forEach(t => {
      const iid = t.zones.library[0];
      G.move(t, iid, 'exile');
      G.counter(t, iid, 'fetch', 1);
      const c = t.cards[iid];
      if (!G.isCreature(c)) k++;
      if (haldan && !G.isCreature(c)) { const mine = t === g ? c : takeCard(t, iid, g, 'exile', { quiet: true, defOf }); mine.playable = { forever: true, anyMana: true }; }
    });
    if (k && ctx.self) G.counter(g, ctx.self.iid, '+1/+1', k, { effect: true });
  }],
  [/^the opponent takes an extra turn if this was cast$/i, (g, m, ctx) => { if (!(ctx.self && ctx.self.castFrom)) return; g.skipTurn = (g.skipTurn || 0) + 1; }],
  [/^this becomes the opponent's next creature card this turn$/i, (g, m, ctx) => {
    const me = ctx.self;
    const o = otherOf(g, ctx);
    if (!me || !o || !o.zones) return;
    const k = o.zones.library.findIndex(iid => G.isCreature(o.cards[iid]));
    const shown = k < 0 ? o.zones.library.slice() : o.zones.library.slice(0, k + 1);
    const c = k >= 0 ? o.cards[o.zones.library[k]] : null;
    if (c) { me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.name = c.name; me.typeLine = front(c.typeLine); if (me.bot) me.bot = facts(defOfCtx(ctx)(c.id) || { typeLine: me.typeLine }); me.copyUntil = g.turn; }
    G.shuffleArray(shown).forEach(iid => G.move(o, iid, 'library', { bottom: true }));
  }, (m, ctx) => !!ctx.self],
  [/^an off-turn caster draws a card$/i, (g, m, ctx) => { const sp = ctx.castSpell; const t = sp && lastTables.find(x => x && x.zones && x.cards[sp.iid] === sp); if (t && t.offTurn) G.drawCards(t, 1, isOpps(gameOf(g, ctx) || g, t)); }],
  [/^this creature fights the opponent's best creature$/i, (g, m, ctx) => { const me = ctx.self; const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (me && c && me.zone === 'battlefield') fightOn(gameOf(g, ctx) || g, g, me, o, c, defOf); }, (m, ctx) => !!ctx.self],
  [/^rashmi reveals$/i, (g, m, ctx) => { const top = g.cards[g.zones.library[0]]; if (!top) return; const mv = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOfCtx(ctx)) : 0; if (!G.isLand(top) && cmcOfInst(top, defOfCtx(ctx)) < mv) castFree(g, top, ctx, defOfCtx(ctx)); else G.move(g, top.iid, 'hand'); }],
  [/^the decoy gambit$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; if (worthOf(c, defOf) >= 3) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); else G.move(o, c.iid, c.commander ? 'command' : (c.token ? 'graveyard' : 'hand')); }, (m, ctx) => !!ctx.other],
  [/^x counters on your best creature$/i, (g, m, ctx) => { const n = (ctx.self && ctx.self.xValue) || 1; const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) G.counter(g, c.iid, '+1/+1', n, { effect: true }); }],
  [/^the channeled force$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = Math.min((ctx.self && ctx.self.xValue) || 2, g.zones.hand.length);
    for (let i = 0; i < x; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); }
    G.drawCards(g, x, isOpps(gameOf(g, ctx) || g, g));
    const o = otherOf(g, ctx);
    const c = x && o && o.zones && creatures(o, y => stats(y, factsOf(y, defOf)).tou - (y.damageTaken || 0) <= x).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n: x, what: 'creature' }, nameOfSrc(ctx), defOf, g);
  }],
  [/^your best creature grows and fights the opponent's$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const me = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!me) return; pumpBy(me, 1, 1); const o = otherOf(g, ctx); const p = stats(me, factsOf(me, defOf)).pow; const c = o && o.zones && (creatures(o, y => stats(y, factsOf(y, defOf)).tou - (y.damageTaken || 0) <= p).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]); if (c) fightOn(gameOf(g, ctx) || g, g, me, o, c, defOf); }],
  [/^creatures with power (\d+) or less can't block$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => stats(c, factsOf(c, defOf)).pow <= Number(m[1])).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] }; })); }],
  [/^the floodgates count down$/i, (g, m, ctx) => {
    const me = ctx.self;
    const a = activeTable(g, ctx);
    const o = otherTable(a);
    const defOf = defOfCtx(ctx);
    if (!me || me.zone !== 'battlefield') return;
    const mine = creatures(a).reduce((k, c) => k + worthOf(c, defOf), 0);
    const theirs = o ? creatures(o).reduce((k, c) => k + worthOf(c, defOf), 0) : 0;
    G.counter(g, me.iid, 'doom', mine < theirs ? 1 : -1);
    if (((me.counters || {}).doom || 0) >= 3) { G.move(g, me.iid, 'graveyard'); damageEach(g, ctx, 6, () => true); }
  }, (m, ctx) => !!ctx.self],
  [/^a hasty copy of the new wizard for \{1\}$/i, (g, m, ctx) => {
    const c = ctx.entered;
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const opp = isOpps(game || g, g);
    if (!c || c.token || !(opp ? affordable(g, '{1}', 0) : G.autoPay(JSON.parse(JSON.stringify(g)), '{1}'))) return;
    if (opp) onOpp(game, () => G.autoPay(g, '{1}')); else G.autoPay(g, '{1}');
    const tok = G.copyAsToken(g, c.iid);
    if (!tok) return;
    tok.pump = { pow: 0, tou: 0, ...tok.pump, kw: [...new Set([...((tok.pump && tok.pump.kw) || []), 'haste'])] };
    if (game) atNextEnd(game, g, { exile: tok.iid });
  }],
  [/^cage your best artifact or creature card$/i, (g, m, ctx) => { const c = [...g.zones.graveyard, ...g.zones.hand].map(iid => g.cards[iid]).filter(x => (G.isCreature(x) || isA(x, 'artifact')) && oracleLines(x, defOfCtx(ctx)).some(l => /^[^:"]+:\s*.+$/.test(l))).sort((a, b) => (a.zone === 'graveyard' ? 0 : 1) - (b.zone === 'graveyard' ? 0 : 1) || cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(g, c.iid, 'exile'); G.counter(g, c.iid, 'cage', 1); }],
  [/^the mind magus$/i, (g, m, ctx) => { G.shuffle(g); const o = otherTable(g); const casts = (g.spellTurn === g.turn ? (g.castThisTurn || []).length : 0) + (o && o.spellTurn === o.turn ? (o.castThisTurn || []).length : 0); g.zones.library.slice(0, 1 + casts).forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].playable = { turn: g.turn, free: true }; }); }],
  [/^the opponent discards (\w+) cards$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || !o.zones) return; o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx))).slice(0, toNumber(m[1])).forEach(c => G.move(o, c.iid, 'graveyard')); }],
  [/^the opponent's best creature shrinks by your exiled cards$/i, (g, m, ctx) => { const x = Number(ctx.x) || 2; const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.zones && (creatures(o, y => stats(y, factsOf(y, defOf)).tou <= x).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0] || creatures(o)[0]); if (c) pumpBy(c, -x, -x); }],
  [/^your best creature card returns hasty until the end step$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(g, c.iid, 'battlefield', { put: true }); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; if (game) atNextEnd(game, g, { sacrifice: c.iid }); }],
  [/^the discarded card's mana value in damage to the opponent's creature$/i, (g, m, ctx) => { const n = g.lastDiscard ? cmcOfInst(g.lastDiscard, defOfCtx(ctx)) : 0; const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = n && o && o.zones && creatures(o, y => stats(y, factsOf(y, defOf)).tou - (y.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g); }],
  [/^clone the stronger legion$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const worth = t => creatures(t).reduce((k, c) => k + worthOf(c, defOf), 0); const t = o && o.zones && worth(o) > worth(g) ? o : g; creatures(t).forEach(c => { if (t === g) G.copyAsToken(g, c.iid); else G.createToken(g, { id: c.id, name: c.name, typeLine: c.typeLine }, { quiet: true }); }); }],
  [/^twin spells from both graveyards$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => { const c = t.zones.graveyard.map(iid => t.cards[iid]).filter(x => x !== ctx.self && /\b(instant|sorcery)\b/i.test(front(x.typeLine || '')) && !G.isCounterspell(factsOf(x, defOf).oracle || '')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (!c) return; const mine = t === g ? c : takeCard(t, c.iid, g, 'graveyard', { quiet: true, defOf }); mine.castAftermath = true; castFree(g, mine, ctx, defOf); }); }],
  [/^the opponent's creatures are frogs this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); (o && o.zones ? creatures(o) : []).forEach(c => { c.becomes = { pt: '1/1', types: ['frog'], kw: [], turn: o.turn, loseAll: true }; }); }, (m, ctx) => !!ctx.other],
  [/^cast the opponent's best graveyard spell$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.zones && o.zones.graveyard.map(iid => o.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || '')) && !G.isCounterspell(factsOf(x, defOf).oracle || '')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) castFree(g, takeCard(o, c.iid, g, 'graveyard', { quiet: true, defOf }), ctx, defOf); }, (m, ctx) => !!ctx.other],
  [/^the cauldron dance$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const haste = c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; };
    const back = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0];
    if (back) { G.move(g, back.iid, 'battlefield', { put: true }); haste(back); if (game) atNextEnd(game, g, { bounce: back.iid, why: 'Cauldron Dance' }); }
    const hand = g.zones.hand.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0];
    if (hand) { G.move(g, hand.iid, 'battlefield', { put: true }); haste(hand); if (game) atNextEnd(game, g, { sacrifice: hand.iid }); }
  }],
  [/^the opponent's best attacker leaves until the end step$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const c = o && o.zones && creatures(o, x => x.attacking && !x.commander).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(o, c.iid, c.token ? 'graveyard' : 'exile'); if (!c.token && game) atNextEnd(game, o, { fromExile: c.iid, tapped: true, why: nameOfSrc(ctx) }); }, (m, ctx) => !!ctx.other],
  [/^your best creature grows by your counter kinds$/i, (g, m, ctx) => { const n = kindsOfCounters(g); const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; pumpBy(c, n, n); c.pump.kw = [...new Set([...(c.pump.kw || []), 'trample'])]; }],
  [/^share a counter kind$/i, (g, m, ctx) => { const kinds = [...new Set(permanents(g).flatMap(c => Object.entries(c.counters || {}).filter(([, v]) => v > 0).map(([k]) => k)))]; const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; const k = c && kinds.find(x => !((c.counters || {})[x] > 0)); if (k) G.counter(g, c.iid, k, 1, { effect: true }); }],
  [/^counters on this for your counter kinds$/i, (g, m, ctx) => { const n = kindsOfCounters(g); if (n && ctx.self) G.counter(g, ctx.self.iid, '+1/+1', n, { effect: true }); }, (m, ctx) => !!ctx.self],
  [/^a random new counter on this$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; const kinds = ['flying', 'first strike', 'deathtouch', 'hexproof', 'lifelink', 'menace', 'reach', 'trample', 'vigilance', '+1/+1'].filter(k => !((me.counters || {})[k] > 0)); if (kinds.length) G.counter(g, me.iid, kinds[G.randomInt(kinds.length)], 1, { effect: true }); }, (m, ctx) => !!ctx.self],
  [/^copy this creature's counters onto the newcomer$/i, (g, m, ctx) => { const me = ctx.self; const c = ctx.entered; if (!me || !c || c.token) return; Object.entries(me.counters || {}).filter(([, v]) => v > 0).forEach(([k, v]) => G.counter(g, c.iid, k, v, { effect: true })); }, (m, ctx) => !!ctx.self],
  [/^more of each counter on your best permanent$/i, (g, m, ctx) => { const c = permanents(g).sort((a, b) => Object.keys(b.counters || {}).length - Object.keys(a.counters || {}).length)[0]; if (c) Object.entries(c.counters || {}).filter(([, v]) => v > 0).forEach(([k]) => G.counter(g, c.iid, k, 1, { effect: true })); }],
  [/^a \+1\/\+1 counter on each of your fliers$/i, (g, m, ctx) => { creatures(g, c => stats(c, factsOf(c, defOfCtx(ctx))).kw.has('flying')).forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true })); }],
  [/^the declaration in stone$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; const all = creatures(o, x => x.name === c.name); const real = all.filter(x => !x.token).length; all.forEach(x => G.move(o, x.iid, x.commander ? 'command' : 'exile')); if (real) artifactTokens(o, { name: 'Declaration in Stone' }, real, 'clue'); }, (m, ctx) => !!ctx.other],
  [/^destroy every creature without counters$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => !Object.values(c.counters || {}).some(v => v > 0) && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); }],
  [/^the contractual safeguard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const best = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!best) return;
    if (!g.offTurn) G.counter(g, best.iid, 'shield', 1);
    const kind = ['shield', '+1/+1', 'indestructible', 'flying', 'deathtouch', 'lifelink', 'trample', 'vigilance'].find(k => creatures(g).some(c => (c.counters || {})[k] > 0));
    if (!kind) return;
    const from = creatures(g).find(c => (c.counters || {})[kind] > 0);
    creatures(g, c => c !== from).forEach(c => G.counter(g, c.iid, kind, 1, { effect: true }));
  }],
  [/^more of the opponent's permanents return for your counter kinds$/i, (g, m, ctx) => { for (let i = 0; i < kindsOfCounters(g); i++) runEffect(g, "the opponent's best nonland permanent returns to its hand", ctx); }],
  [/^your shielded attackers draw on a hit this turn$/i, g => { creatures(g, c => c.attacking && (c.counters || {}).shield > 0).forEach(c => { c.favorTurn = g.turn; }); }],
  [/^a counter from this onto the newcomer$/i, (g, m, ctx) => { const me = ctx.self; const c = ctx.entered; if (!me || !c || !G.isCreature(c)) return; const k = ['+1/+1', 'shield', 'deathtouch', 'flying'].find(x => (me.counters || {})[x] > 0); if (!k) return; G.counter(g, me.iid, k, -1); G.counter(g, c.iid, k, 1, { effect: true }); }, (m, ctx) => !!ctx.self],
  [/^a token copy of your best creature with a counter$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; const tok = G.copyAsToken(g, c.iid); if (tok) G.counter(g, tok.iid, '+1/+1', 1, { effect: true }); }],
  [/^steal the poisoned opponent's top card$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o && o.zones && (o.poison || 0) >= 3) stealTop(g, o, 1, { forever: true, anyMana: true }); }, (m, ctx) => !!ctx.other],
  [/^a card back if the opponent is poisoned$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || (o.poison || 0) < 3) return; const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => x !== ctx.self).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^each player gets a poison counter each$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].forEach(t => addPoison(t, 1)); }],
  [/^the caress of phyrexia$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; G.drawCards(o, 3, isOpps(gameOf(g, ctx) || g, o)); if (ctx.hitOpps) ctx.hitOpps(3); addPoison(o, 3); }, (m, ctx) => !!ctx.other],
  [/^expand the sphere$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 6); const lands = ids.filter(iid => G.isLand(g.cards[iid])).slice(0, 2); lands.forEach(iid => { G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; }); G.shuffleArray(ids.filter(iid => !lands.includes(iid))).forEach(iid => G.move(g, iid, 'library', { bottom: true })); for (let i = lands.length; i < 2; i++) runEffect(g, 'proliferate', ctx); }],
  [/^a poisoned opponent loses (\d+) life$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && (o.poison || 0) >= 3 && ctx.hitOpps) ctx.hitOpps(Number(m[1])); }],
  [/^the poisoned opponent's best creature card joins you$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o && (o.poison || 0) >= 3) runEffect(g, "the opponent's best creature card from its graveyard joins you", ctx); }, (m, ctx) => !!ctx.other],
  [/^the opponent gets (a|\w+) poison$/i, (g, m, ctx) => addPoison(otherOf(g, ctx) || otherTable(g), toNumber(m[1]) || 1)],
  [/^blockers poison their controller this turn$/i, g => { g.noxiousTurn = g.turn; }],
  [/^the phyresis outbreak$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; addPoison(o, 1); const n = o.poison || 0; creatures(o).forEach(c => pumpBy(c, -n, -n)); }, (m, ctx) => !!ctx.other],
  [/^another wurm if the opponent is poisoned$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && (o.poison || 0) >= 3) { const n = ctx.self ? cmcOfInst(ctx.self, defOfCtx(ctx)) : 6; runEffect(g, `create a ${n}/${n} green Phyrexian Wurm creature token with trample and toxic 1`, ctx); } }],
  [/^your best graveyard card on top of your library$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => x !== ctx.self).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(g, c.iid, 'library'); const k = g.zones.library.indexOf(c.iid); if (k > 0) { g.zones.library.splice(k, 1); g.zones.library.unshift(c.iid); } }],
  [/^the opponent sacrifices a creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); const c = o && o.zones && permanents(o).filter(x => (G.isCreature(x) || isA(x, 'planeswalker')) && !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }],
  [/^winter's delirium$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const cards = g.zones.graveyard.map(iid => g.cards[iid]);
    if (new Set(cards.flatMap(c => CARD_TYPE_CHOICES.filter(k => isA(c, k)))).size < 4) return;
    const pick = cards.filter(c => G.isLand(c) || PERM_TYPES.some(k => isA(c, k))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!pick) return;
    const used = new Set();
    cards.filter(c => c !== pick && CARD_TYPE_CHOICES.some(k => isA(c, k) && !used.has(k) && used.add(k))).forEach(c => G.move(g, c.iid, 'exile'));
    G.move(g, pick.iid, 'battlefield', { put: true });
    G.counter(g, pick.iid, 'finality', 1);
  }],
  [/^the demonic covenant$/i, (g, m, ctx) => { runEffect(g, 'create a 5/5 black Demon creature token with flying', ctx); runEffect(g, 'mill two cards', ctx); runEffect(g, 'the demonic covenant check', ctx); }],
  [/^the demonic covenant check$/i, (g, m, ctx) => { const ids = (g.lastMilled || []).slice(-2); if (ids.length < 2) return; const types = c => CARD_TYPE_CHOICES.filter(k => isA(c, k)).join(','); if (types(g.cards[ids[0]]) === types(g.cards[ids[1]]) && ctx.self && ctx.self.zone === 'battlefield') G.move(g, ctx.self.iid, 'graveyard'); }],
  [/^delirium: other attackers get \+(\d+)\/\+(\d+)$/i, (g, m, ctx) => { if (new Set(g.zones.graveyard.flatMap(iid => CARD_TYPE_CHOICES.filter(k => isA(g.cards[iid], k)))).size < 4) return; creatures(g, c => c.attacking && c !== ctx.self).forEach(c => pumpBy(c, Number(m[1]), Number(m[2]))); }],
  // ---- 16-17 decks, second half (settleNear) ----
  [/^the boneyard parley$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pool = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => G.isCreature(x.c)).sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf)).slice(0, 5);
    // the opponent splits the best one from the rest; you take the richer pile
    const piles = [pool.slice(0, 1), pool.slice(1)];
    const value = p => p.reduce((k, x) => k + cmcOfInst(x.c, defOf), 0);
    const mine = value(piles[0]) >= value(piles[1]) ? piles[0] : piles[1];
    mine.forEach(x => { const c = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'graveyard', { quiet: true, defOf }); G.move(g, c.iid, 'battlefield', { put: true }); });
  }],
  [/^destroy the opponent's creatures and planeswalkers$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); (o && o.zones ? permanents(o).filter(c => (G.isCreature(c) || isA(c, 'planeswalker')) && !stats(c, factsOf(c, defOf)).kw.has('indestructible')) : []).forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'graveyard')); }, (m, ctx) => !!ctx.other],
  [/^your commander returns to your hand$/i, g => { const c = permanents(g).find(x => x.commander); if (c) G.move(g, c.iid, 'hand'); }],
  [/^steal the best card from the opponent's hand$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); mine.playable = { forever: true, anyMana: true }; }, (m, ctx) => !!ctx.other],
  [/^cast what this creature exiled for free$/i, (g, m, ctx) => { g.zones.exile.map(iid => g.cards[iid]).filter(c => ctx.self && c.exiledWith === ctx.self.iid).forEach(c => { delete c.exiledWith; castFree(g, c, ctx, defOfCtx(ctx)); }); }],
  [/^the exiled cards are free if this came from a graveyard$/i, (g, m, ctx) => { if (!(ctx.self && ctx.self.castFrom === 'graveyard')) return; (g.lastExiledIds || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'exile' && c.playable).forEach(c => { c.playable = { ...c.playable, free: true }; }); }],
  [/^steal the top cards of the dead creature's library$/i, (g, m, ctx) => { const d = ctx.dead; const t = ctx.deadT || otherTable(g); const n = d ? Math.max(0, num(factsOf(d, defOfCtx(ctx)).power)) : 0; if (n && t && t !== g) stealTop(g, t, n, { forever: true, anyMana: true }); }],
  [/^what this exiled returns to hand$/i, (g, m, ctx) => { const r = rollDice(g, 1, 10, nameOfSrc(ctx), ctx)[0]; g.zones.exile.map(iid => g.cards[iid]).filter(c => ctx.self && c.exiledWith === ctx.self.iid).slice(0, r).forEach(c => G.move(g, c.iid, 'hand')); }],
  [/^the danse macabre$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let mine = null;
    const dead = [];
    [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => { const c = creatures(t, x => !x.token && !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (!c) return; if (t === g) mine = c; G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); if (c.zone === 'graveyard') dead.push({ t, c }); });
    const r = rollDice(g, 1, 20, nameOfSrc(ctx), ctx)[0] + (mine ? Math.max(0, num(factsOf(mine, defOf).toughness)) : 0);
    dead.sort((a, b) => worthOf(b.c, defOf) - worthOf(a.c, defOf)).slice(0, r >= 15 ? 2 : 1).forEach(x => { const c = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'graveyard', { quiet: true, defOf }); G.move(g, c.iid, 'battlefield', { put: true }); });
  }],
  [/^hellish rebuke$/i, (g, m, ctx) => { g.rebukeKey = turnKey(g, ctx); }],
  [/^exile each player's top card for the spoils$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones && t.zones.library.length).forEach(t => { const iid = t.zones.library[0]; G.move(t, iid, 'exile'); if (t === g) g.cards[iid].playable = { forever: true, anyMana: true }; }); }],
  [/^cast the opponent's next spell for free$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; const k = o.zones.library.findIndex(iid => !G.isLand(o.cards[iid])); if (k < 0) return; o.zones.library.slice(0, k).forEach(iid => G.move(o, iid, 'exile')); castFree(g, takeCard(o, o.zones.library[k], g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }), ctx, defOfCtx(ctx)); }, (m, ctx) => !!ctx.other],
  [/^hurl the opponent's best creature to your side$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && creatures(o, x => !x.commander).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; if (c.token) return void G.move(o, c.iid, 'graveyard'); G.move(o, c.iid, 'exile'); const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); mine.playable = { until: g.turn + 1, anyMana: true }; }, (m, ctx) => !!ctx.other],
  [/^one of the opponent's top three is yours to play$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; const ids = o.zones.library.slice(0, 3); ids.forEach(iid => G.move(o, iid, 'exile')); const pick = ids.map(iid => o.cards[iid]).sort((a, b) => (G.isLand(a) - G.isLand(b)) || cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!pick) return; const mine = takeCard(o, pick.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); mine.playable = { until: g.turn + 1, anyMana: true }; }, (m, ctx) => !!ctx.other],
  [/^treasures by a d(\d+) before passing this on$/i, (g, m, ctx) => { const r = rollDice(g, 1, Number(m[1]), nameOfSrc(ctx), ctx)[0]; artifactTokens(g, ctx.self, r, 'treasure'); const o = otherOf(g, ctx) || otherTable(g); if (ctx.self && o && ctx.self.zone === 'battlefield') gainControl(g, ctx.self.iid, o, defOfCtx(ctx)); }],
  [/^the capricious destruction$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const mine = permanents(g).filter(c => !G.isLand(c) && c !== ctx.self).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    const theirs = o && o.zones ? permanents(o).filter(c => !G.isLand(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 2).map(c => ({ t: o, c })) : [];
    const pool = [...(mine ? [{ t: g, c: mine }] : [{ t: g, c: ctx.self }].filter(x => x.c)), ...theirs];
    const x = pool[G.randomInt(pool.length)];
    if (x && x.c.zone === 'battlefield' && !stats(x.c, factsOf(x.c, defOf)).kw.has('indestructible')) G.move(x.t, x.c.iid, x.c.commander ? 'command' : 'graveyard');
  }],
  [/^your creatures that died this turn return to your hand$/i, g => { g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c) && c.diedTurn === g.turn).forEach(c => G.move(g, c.iid, 'hand')); }],
  [/^the opponent sacrifices its worst (creature|artifact|enchantment)$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.zones && permanents(o).filter(x => isA(x, m[1]) && !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }, (m, ctx) => !!ctx.other],
  [/^your best creature gains fear this turn$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'fear'])] }; }],
  [/^a land with a basic type onto the battlefield$/i, g => { const c = g.zones.library.map(iid => g.cards[iid]).find(x => G.isLand(x) && /\b(plains|island|swamp|mountain|forest)\b/i.test(x.typeLine || '')); if (c) G.move(g, c.iid, 'battlefield', { put: true }); G.shuffle(g); }],
  [/^(x|\d+) damage to the opponent's main color$/i, (g, m, ctx) => {
    const n = Number(m[1]) || (ctx.self && ctx.self.xValue) || 0;
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    const score = k => [o, g].filter(t => t && t.zones).reduce((v, t) => v + (t === g ? -1 : 1) * creatures(t, c => colorsOfInst(c, defOf).includes(k)).reduce((a, c) => a + worthOf(c, defOf), 0), 0);
    const k = WUBRG.slice().sort((a, b) => score(b) - score(a))[0];
    if (n) damageEach(g, ctx, n, c => colorsOfInst(c, defOf).includes(k), { what: 'creature of the chosen color' });
  }],
  [/^your best creature reincarnates this turn$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) c.reincarnate = g.turn; }],
  [/^tend the plague$/i, (g, m, ctx) => { const me = ctx.self; const o = otherOf(g, ctx); if (!me) return; const defOf = defOfCtx(ctx); const net = o && o.zones ? permanents(o).filter(c => !G.isLand(c)).reduce((k, c) => k + worthOf(c, defOf), 0) - permanents(g).filter(c => !G.isLand(c)).reduce((k, c) => k + worthOf(c, defOf), 0) : 0; G.counter(g, me.iid, 'plague', net > 0 ? 1 : -1); }, (m, ctx) => !!ctx.self],
  [/^the dead creature's controller draws a card$/i, (g, m, ctx) => { const t = ctx.deadT || g; G.drawCards(t, 1, isOpps(gameOf(g, ctx) || g, t)); }],
  [/^your next creature card into your hand, the rest milled$/i, g => { const k = g.zones.library.findIndex(iid => G.isCreature(g.cards[iid])); if (k < 0) return; g.zones.library.slice(0, k).forEach(iid => G.move(g, iid, 'graveyard')); G.move(g, g.zones.library[0], 'hand'); }],
  [/^cycle your whole hand$/i, (g, m, ctx) => { const n = g.zones.hand.length; [...g.zones.hand].forEach(iid => G.move(g, iid, 'library', { bottom: true })); G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^put the opponent's creatures to sleep$/i, (g, m, ctx) => { const o = otherOf(g, ctx); (o && o.zones ? creatures(o) : []).forEach(c => { c.tapped = true; c.tappedFor = null; c.skipUntap = true; }); }, (m, ctx) => !!ctx.other],
  [/^steal the opponent's best permanent$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && permanents(o).filter(x => !x.commander).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) gainControl(o, c.iid, g, defOfCtx(ctx)); }, (m, ctx) => !!ctx.other],
  [/^discard a random card$/i, (g, m, ctx) => { const h = g.zones.hand; if (!h.length) return; const iid = h[G.randomInt(h.length)]; G.move(g, iid, 'graveyard'); discardWatch(g, g.cards[iid], defOfCtx(ctx), gameOf(g, ctx)); }],
  [/^urza's rage$/i, (g, m, ctx) => {
    const n = ctx.self && ctx.self.kicked ? 10 : 3;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c && (n === 3 || worthOf(c, defOf) > 10)) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g); else if (ctx.hitOpps) ctx.hitOpps(n, true);
  }],
  [/^the best of your top four into your hand when alone$/i, (g, m, ctx) => { if (creatures(g, c => c !== ctx.self).length) return; runEffect(g, 'the best of your top four into your hand', ctx); }],
  [/^the steam augury$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 5); const sorted = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOfCtx(ctx)) - cmcOfInst(g.cards[a], defOfCtx(ctx))); const hand = sorted.filter((x, i) => i % 2 === 1); ids.forEach(iid => G.move(g, iid, hand.includes(iid) ? 'hand' : 'graveyard')); }],
  [/^firemind's foresight$/i, (g, m, ctx) => { [3, 2, 1].forEach(v => { const c = g.zones.library.map(iid => g.cards[iid]).find(x => isA(x, 'instant') && cmcOfInst(x, defOfCtx(ctx)) === v); if (c) G.move(g, c.iid, 'hand'); }); G.shuffle(g); }],
  [/^the opponent's best nonland permanent returns to its hand$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : (c.token ? 'graveyard' : 'hand')); }, (m, ctx) => !!ctx.other],
  [/^this creature is (\d+|x)\/(?:\d+|x) this turn$/i, (g, m, ctx) => { const n = Number(m[1]) || Number(ctx.x) || 0; if (ctx.self && n) ctx.self.basePTUntil = `${n}/${n}`; }, (m, ctx) => !!ctx.self],
  [/^your best (x|\d+) creatures are unblockable card-drawers this turn$/i, (g, m, ctx) => { const n = Number(m[1]) || (ctx.self && ctx.self.xValue) || 0; creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, n).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])], lines: [...((c.pump && c.pump.lines) || []), 'Whenever this creature deals combat damage to a player, draw a card.'] }; }); }],
  [/^the fated return$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const pool = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => G.isCreature(x.c)); const x = pool.sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0]; if (!x) return; const c = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'graveyard', { quiet: true, defOf }); G.move(g, c.iid, 'battlefield', { put: true }); c.extraKw = [...new Set([...(c.extraKw || []), 'indestructible'])]; if (!g.offTurn) runEffect(g, 'scry 2', ctx); }],
  [/^the opponent's best creature card is yours to cast this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && o.zones.graveyard.map(iid => o.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); mine.playable = { turn: g.turn, anyMana: true }; }, (m, ctx) => !!ctx.other],
  [/^this becomes an unblockable (\d+)\/(\d+) (\w+) this turn$/i, (g, m, ctx) => { if (!ctx.self) return; ctx.self.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase(), 'artifact'], kw: ['unblockable'], turn: g.turn }; }, (m, ctx) => !!ctx.self],
  // ---- 16-17 decks, first half (settleNear) ----
  [/^a mask on your best creature$/i, (g, m, ctx) => { const host = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!host) return; const tok = G.createToken(g, { id: 'Mask', name: 'Mask', typeLine: 'Token Enchantment — Aura', custom: true, pt: '', text: 'Enchant permanent\nUmbra armor' }, { quiet: true }); if (!tok) return; tok.tokenColors = ['W']; G.attach(g, tok.iid, host.iid, attachBonus(oracleText(tok, defOfCtx(ctx)))); }],
  [/^mill seven before your enchantments return$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    G.mill(g, 7);
    const ench = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => isA(c, 'enchantment'));
    ench.filter(c => !G.isAura(c)).forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
    ench.filter(c => G.isAura(c)).forEach(c => { if (game) placeAura(game, g, c, defOf); });
  }],
  [/^your auras gather on this creature$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    if (!me || me.zone !== 'battlefield') return;
    [...g.zones.hand, ...g.zones.graveyard].map(iid => g.cards[iid]).filter(c => G.isAura(c) && /^enchant creature$/im.test(oracleText(c, defOf))).forEach(c => { G.move(g, c.iid, 'battlefield', { put: true }); G.attach(g, c.iid, me.iid, attachBonus(oracleText(c, defOf))); });
    permanents(g).filter(c => G.isAura(c) && c.attachedTo && c.attachedTo !== me.iid && /^enchant creature$/im.test(oracleText(c, defOf))).forEach(c => G.attach(g, c.iid, me.iid, attachBonus(oracleText(c, defOf))));
  }, (m, ctx) => !!ctx.self],
  [/^your most common permanent type from your graveyard to your hand$/i, g => { const cards = g.zones.graveyard.map(iid => g.cards[iid]); const k = [...PERM_TYPES, 'land'].map(t => ({ t, n: cards.filter(c => isA(c, t)).length })).sort((a, b) => b.n - a.n)[0]; if (k && k.n) cards.filter(c => isA(c, k.t)).forEach(c => G.move(g, c.iid, 'hand')); }],
  [/^kruphix's insight$/i, g => { const ids = g.zones.library.slice(0, 6); let n = 0; ids.forEach(iid => { if (n < 3 && isA(g.cards[iid], 'enchantment')) { G.move(g, iid, 'hand'); n++; } else G.move(g, iid, 'graveyard'); }); }],
  [/^your auras and equipment gather on this creature$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); if (!me || me.zone !== 'battlefield') return; permanents(g).filter(c => (G.isAura(c) || isA(c, 'equipment')) && c.attachedTo && c.attachedTo !== me.iid && !c.enchanting).forEach(c => G.attach(g, c.iid, me.iid, attachBonus(oracleText(c, defOf)))); }, (m, ctx) => !!ctx.self],
  [/^the next nonland permanent of your library onto the battlefield$/i, g => { const k = g.zones.library.findIndex(iid => !G.isLand(g.cards[iid]) && PERM_TYPES.some(t => isA(g.cards[iid], t))); const shown = k < 0 ? g.zones.library.slice() : g.zones.library.slice(0, k); if (k >= 0) G.move(g, g.zones.library[k], 'battlefield', { put: true }); G.shuffleArray(shown).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  [/^double your best creature's power and toughness this turn$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; const st = stats(c, factsOf(c, defOfCtx(ctx))); pumpBy(c, Math.max(0, st.pow), Math.max(0, st.tou)); }],
  [/^a slumber counter off this$/i, (g, m, ctx) => { const me = ctx.self; if (me && ((me.counters || {}).slumber || 0) > 0) G.counter(g, me.iid, 'slumber', -1); }, (m, ctx) => !!ctx.self],
  [/^your creatures are shielded this turn if your commander is out$/i, g => { if (!permanents(g).some(c => c.commander)) return; creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'indestructible'])] }; }); }],
  [/^no rebound$/i, () => {}],
  [/^the opponent sacrifices a creature, else you (create .+)$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.zones && creatures(o, x => !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); else runEffect(g, m[1], ctx); }],
  [/^every (\w+) gets \+(\d+)\/\+(\d+) this turn$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => isA(c, singular(m[1]))).forEach(c => pumpBy(c, Number(m[2]), Number(m[3])))); }],
  [/^the opponent discards its hand's main color$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; const defOf = defOfCtx(ctx); const hand = o.zones.hand.map(iid => o.cards[iid]); const k = WUBRG.map(x => ({ x, n: hand.filter(c => colorsOfInst(c, defOf).includes(x)).length })).sort((a, b) => b.n - a.n)[0]; if (k && k.n) hand.filter(c => colorsOfInst(c, defOf).includes(k.x)).forEach(c => G.move(o, c.iid, 'graveyard')); }, (m, ctx) => !!ctx.other],
  [/^this becomes your best (\w+) from your library this turn$/i, (g, m, ctx) => { const me = ctx.self; const c = g.zones.library.map(iid => g.cards[iid]).filter(x => isA(x, m[1]) && PERM_TYPES.some(t => isA(x, t))).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; G.shuffle(g); if (!c || !me) return; G.move(g, c.iid, 'graveyard'); me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.name = c.name; me.typeLine = front(c.typeLine); if (me.bot) me.bot = facts(defOfCtx(ctx)(c.id) || { typeLine: me.typeLine }); me.copyUntil = g.turn; }, (m, ctx) => !!ctx.self],
  [/^the opponent's creatures get -(\d+)\/-(\d+) this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); (o && o.zones ? creatures(o) : []).forEach(c => pumpBy(c, -Number(m[1]), -Number(m[2]))); }, (m, ctx) => !!ctx.other],
  [/^loot for power$/i, (g, m, ctx) => { G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); const c = g.zones.hand.map(iid => g.cards[iid]).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(g, c.iid, 'graveyard'); discardWatch(g, c, defOfCtx(ctx), gameOf(g, ctx)); if (ctx.self) pumpBy(ctx.self, cmcOfInst(c, defOfCtx(ctx)), 0); }],
  [/^draw a card with an? (\w+) in hand or play$/i, (g, m, ctx) => { if (creatures(g, c => c !== ctx.self && isA(c, m[1])).length || g.zones.hand.some(iid => isA(g.cards[iid], m[1]))) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^the fortunate few$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const keepTheirs = o && o.zones && permanents(o).filter(c => !G.isLand(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    const keepMine = permanents(g).filter(c => !G.isLand(c) && c !== ctx.self).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    [g, o].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => !G.isLand(c) && c !== keepTheirs && c !== keepMine && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard')));
  }],
  [/^destroy every (\w+) creature$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => isA(c, singular(m[1])) && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); }],
  [/^this becomes a copy of your best creature of the chosen type this turn$/i, (g, m, ctx) => { const me = ctx.self; const k = me && me.chosenType; const c = creatures(g, x => x !== me && (!k || isA(x, k))).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!me || !c) return; me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.name = c.name; me.typeLine = `Artifact ${front(c.typeLine)}`; me.copyUntil = g.turn; }, (m, ctx) => !!ctx.self],
  [/^the active player loses 1 life, a -1\/-1 counter on its best creature$/i, (g, m, ctx) => { const a = activeTable(g, ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (a === g || !game) return; addLife(game, a === game ? 'you' : 'opp', -1); const c = creatures(a).sort((x, y) => worthOf(y, defOfCtx(ctx)) - worthOf(x, defOfCtx(ctx)))[0]; if (c) G.counter(a, c.iid, '-1/-1', 1); }],
  [/^the shell game$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const list = o && o.zones ? creatures(o).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)) : []; [...new Set([list[0], list[list.length - 1]])].filter(Boolean).forEach(c => { if (!stats(c, factsOf(c, defOf)).kw.has('indestructible')) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }); }, (m, ctx) => !!ctx.other],
  [/^its power in damage to the opponent$/i, (g, m, ctx) => { const me = ctx.self; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const n = me ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 0; if (n && game) damagePlayer(game, g === game ? 'opp' : 'you', n, me.name, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self],
  [/^the opponent gives up a permanent or takes 5$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.zones && permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c && worthOf(c, defOf) < 5) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); else if (ctx.hitOpps) ctx.hitOpps(5, true); }],
  [/^the active player gives up a creature or takes (\d+)$/i, (g, m, ctx) => { const a = activeTable(g, ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const defOf = defOfCtx(ctx); if (a === g || !game) return; const c = creatures(a, x => !cantSac(x, defOf)).sort((x, y) => worthOf(x, defOf) - worthOf(y, defOf))[0]; if (c && worthOf(c, defOf) <= Number(m[1])) G.move(a, c.iid, c.commander ? 'command' : 'graveyard'); else damagePlayer(game, a === game ? 'you' : 'opp', Number(m[1]), nameOfSrc(ctx), defOf); }],
  [/^the opponent takes 1 if you control a red permanent$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game && permanents(g).some(c => colorsOfInst(c, defOfCtx(ctx)).includes('R'))) damagePlayer(game, g === game ? 'opp' : 'you', 1, nameOfSrc(ctx), defOfCtx(ctx)); }],
  [/^pay its power in life for that many cards$/i, (g, m, ctx) => { const d = ctx.dead; const n = d ? Math.max(0, num(factsOf(d, defOfCtx(ctx)).power)) : 0; if (!n || lifeOfTable(g, ctx) <= n + 10) return; runEffect(g, `you lose ${n} life`, ctx); G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^the newcomer's controller takes 1$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const t = ctx.enteredT || g; if (game) damagePlayer(game, t === game ? 'you' : 'opp', 1, nameOfSrc(ctx), defOfCtx(ctx)); }],
  [/^the cast spell's mana value in damage to the opponent$/i, (g, m, ctx) => { const n = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOfCtx(ctx)) : 0; if (n && ctx.hitOpps) ctx.hitOpps(n, true); }],
  [/^this becomes a 7\/5 copy of the best creature with a counter$/i, (g, m, ctx) => { const me = ctx.self; const c = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(x => x !== me && Object.values(x.counters || {}).some(v => v > 0)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!me || !c) return; me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.name = c.name; me.typeLine = front(c.typeLine); me.copyUntil = g.turn; me.basePTUntil = '7/5'; }, (m, ctx) => !!ctx.self],
  [/^draw cards for this creature's power$/i, (g, m, ctx) => { const c = ctx.dead || ctx.self; const n = c ? Math.max(0, c.zone === 'battlefield' ? stats(c, factsOf(c, defOfCtx(ctx))).pow : num(factsOf(c, defOfCtx(ctx)).power) + (((c.diedCounters || {})['+1/+1']) || 0)) : 0; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^each player makes a (\d+)\/(\d+) (\w+) (\w+)$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => runEffect(t, `create a ${m[1]}/${m[2]} ${m[3]} ${m[4].charAt(0).toUpperCase()}${m[4].slice(1)} creature token`, { self: ctx.self, defOf: defOfCtx(ctx) })); }],
  [/^every other tapped creature returns to its hand$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => c.tapped && c !== ctx.self).forEach(c => G.move(t, c.iid, c.commander ? 'command' : (c.token ? 'graveyard' : 'hand')))); }],
  [/^manifest the creature cards of the fuller graveyard$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const t = [g, o].filter(x => x && x.zones).sort((a, b) => b.zones.graveyard.filter(iid => G.isCreature(b.cards[iid])).length - a.zones.graveyard.filter(iid => G.isCreature(a.cards[iid])).length)[0];
    if (!t) return;
    G.shuffleArray(t.zones.graveyard.filter(iid => G.isCreature(t.cards[iid]))).forEach(iid => { const c = t === g ? g.cards[iid] : takeCard(t, iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); G.move(g, c.iid, 'battlefield', { put: true }); c.faceDown = true; c.manifested = true; });
  }],
  [/^the luxa bounty$/i, (g, m, ctx) => { const me = ctx.self; if (!me) return; if (((me.counters || {}).flood || 0) > 0) { G.counter(g, me.iid, 'flood', -me.counters.flood); g.mana.C = (g.mana.C || 0) + 1; g.mana.G = (g.mana.G || 0) + 1; g.mana.U = (g.mana.U || 0) + 1; } else { G.counter(g, me.iid, 'flood', 1); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); } }, (m, ctx) => !!ctx.self],
  [/^your best creature card is castable from your graveyard this turn$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) c.graveOkTurn = g.turn; }],
  [/^the newcomer gains haste unless cast from your hand$/i, (g, m, ctx) => { const c = ctx.entered; if (c && c.castFrom !== 'hand') c.untilNextKw = [...new Set([...(c.untilNextKw || []), 'haste'])]; }],
  [/^a card for 1 life if the active player has no hand$/i, (g, m, ctx) => { const a = activeTable(g, ctx); if (a.zones.hand.length) return; G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); runEffect(g, 'you lose 1 life', ctx); }],
  // ---- Symbiotic Swarm (settleNear) ----
  [/^keyword counters for your graveyard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const have = new Set(g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).flatMap(c => kwOfCard(c, defOf)));
    const kinds = ['flying', 'first strike', 'double strike', 'deathtouch', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance'].filter(k => have.has(k));
    const best = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!best || !kinds.length) return;
    kinds.forEach(k => G.counter(g, best.iid, k, 1));
    if (ctx.self && ctx.self.zone === 'battlefield') G.counter(g, ctx.self.iid, '+1/+1', kinds.length, { effect: true });
  }],
  [/^your top three permanents into your hand$/i, g => { const ids = g.zones.library.slice(0, 3); ids.forEach(iid => { const c = g.cards[iid]; if (!G.isLand(c) && PERM_TYPES.some(k => isA(c, k))) G.move(g, iid, 'hand'); else G.move(g, iid, 'library', { bottom: true }); }); }],
  [/^a card for a creature that had counters$/i, (g, m, ctx) => { const d = ctx.dead || ctx.left; if (d && !Object.values(d.diedCounters || d.counters || {}).some(v => v > 0)) return; G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); runEffect(g, 'you lose 1 life', ctx); }],
  [/^yannik holds a creature for its power in counters$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x !== me && !x.commander).sort((a, b) => (b.token - a.token) || worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!me || !c) return;
    const n = Math.max(0, stats(c, factsOf(c, defOf)).pow);
    G.move(g, c.iid, c.token ? 'graveyard' : 'exile');
    if (!c.token) { c.exiledWith = me.iid; c.returnWhenGone = true; }
    const best = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (best && n) G.counter(g, best.iid, '+1/+1', n, { effect: true });
  }, (m, ctx) => !!ctx.self],
  [/^lifelink counters on your best creatures$/i, (g, m, ctx) => { const n = ((ctx.self && ctx.self.counters) || {})['+1/+1'] || 1; creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, n).forEach(c => G.counter(g, c.iid, 'lifelink', 1)); }],
  [/^this creature gains your creatures' keywords this turn$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    if (!me) return;
    const kws = [...new Set(creatures(g, c => c !== me).flatMap(c => [...stats(c, factsOf(c, defOf)).kw].filter(k => SWARM_KW.includes(k))))];
    if (kws.length) me.pump = { pow: 0, tou: 0, ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), ...kws])] };
  }, (m, ctx) => !!ctx.self],
  [/^the selective adaptation$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = g.zones.library.slice(0, 7);
    const chosen = [];
    SWARM_KW.filter(k => !['fear', 'shroud'].includes(k)).forEach(k => { const c = ids.map(iid => g.cards[iid]).find(x => !chosen.includes(x) && kwOfCard(x, defOf).includes(k)); if (c) chosen.push(c); });
    const onto = chosen.filter(c => PERM_TYPES.some(k => isA(c, k))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    ids.forEach(iid => { const c = g.cards[iid]; if (c === onto) G.move(g, iid, 'battlefield', { put: true }); else G.move(g, iid, chosen.includes(c) ? 'hand' : 'graveyard'); });
  }],
  [/^your two best creature cards return as zombies$/i, (g, m, ctx) => { g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx))).slice(0, 2).forEach(c => { G.move(g, c.iid, 'battlefield', { put: true }); if (!isA(c, 'zombie')) c.extraTypes = [...(c.extraTypes || []), 'zombie']; }); }],
  [/^you lose 3 life per soul counter$/i, (g, m, ctx) => { const n = ((ctx.self && ctx.self.counters) || {}).soul || 0; if (n) runEffect(g, `you lose ${3 * n} life`, ctx); }],
  // ---- Graveyard Overdrive, Spirit Squadron (settleNear) ----
  [/^create a goyf token named tarmogoyf$/i, g => { const tok = G.createToken(g, { id: 'Tarmogoyf', name: 'Tarmogoyf', typeLine: 'Token Creature — Lhurgoyf', custom: true, pt: '0/1', text: "Tarmogoyf's power is equal to the number of card types among cards in all graveyards and its toughness is equal to that number plus 1." }, { quiet: true }); if (tok) tok.tokenColors = ['G']; }],
  [/^the gluttonous feast$/i, (g, m, ctx) => {
    const x = (ctx.self && ctx.self.xValue) || 0;
    const defOf = defOfCtx(ctx);
    let n = 0;
    [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => creatures(t, c => c !== ctx.self && !cantSac(c, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf)).slice(0, x).forEach(c => { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); n++; }));
    if (n && ctx.self) ctx.self.counters = { ...(ctx.self.counters || {}), '+1/+1': ((ctx.self.counters || {})['+1/+1'] || 0) + 2 * n };
  }],
  [/^mill for its power, keeping a creature card$/i, (g, m, ctx) => { const n = ctx.self ? Math.max(0, stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx))).pow) : 0; const ids = g.zones.library.slice(0, n); if (!ids.length) return; G.mill(g, ids.length); const c = ids.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && x.zone === 'graveyard').sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^your dying creatures leave saprolings this turn$/i, g => { g.thrinaxTurn = g.turn; }],
  [/^your best milled creature card into your hand$/i, (g, m, ctx) => { const c = (g.lastMilled || []).map(iid => g.cards[iid]).filter(x => x && x.zone === 'graveyard' && G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^a random card from your graveyard$/i, g => { const ids = g.zones.graveyard; if (!ids.length) return; const c = g.cards[ids[G.randomInt(ids.length)]]; G.move(g, c.iid, G.isCreature(c) ? 'battlefield' : 'hand', G.isCreature(c) ? { put: true } : undefined); }],
  [/^insects while insects are milled$/i, (g, m, ctx) => {
    for (let i = 0; i < 20; i++) {
      runEffect(g, 'create a 1/1 black and green Insect creature token', ctx);
      const top = g.zones.library[0];
      if (!top) return;
      G.mill(g, 1);
      if (!isA(g.cards[top], 'insect')) return;
      if (ctx.self && ctx.self.zone === 'battlefield') G.counter(g, ctx.self.iid, 'loyalty', 1);
    }
  }],
  [/^fling a spare creature for three treasures$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x !== ctx.self && !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c || worthOf(c, defOf) > 4) return;
    const n = Math.max(0, stats(c, factsOf(c, defOf)).pow);
    G.move(g, c.iid, c.commander ? 'command' : 'graveyard');
    const o = otherOf(g, ctx);
    const foe = n && o && o.zones && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (foe && worthOf(foe, defOf) > n) applyTarget(gameOf(g, ctx) || g, o, foe, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g); else if (n && ctx.hitOpps) ctx.hitOpps(n, true);
    artifactTokens(g, ctx.self, 3, 'treasure');
  }],
  [/^your hits grow this planeswalker this turn$/i, (g, m, ctx) => { if (ctx.self) g.dovinHits = { turn: g.turn, iid: ctx.self.iid }; }, (m, ctx) => !!ctx.self],
  [/^cast a cheap instant or sorcery from a graveyard for your (\w+?)s$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = creatures(g, c => isA(c, m[1])).length;
    const pool = lastTables.filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => /\b(instant|sorcery)\b/i.test(front(x.c.typeLine || '')) && cmcOfInst(x.c, defOf) <= n && !G.isCounterspell(factsOf(x.c, defOf).oracle || ''));
    const x = pool.sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0];
    if (!x) return;
    const c = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'graveyard', { quiet: true, defOf });
    c.castAftermath = true;
    castFree(g, c, ctx, defOf);
  }],
  [/^an attacking angel until the end step$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const tok = G.createToken(g, { id: 'Angel', name: 'Angel', typeLine: 'Token Creature — Angel', custom: true, pt: '4/4', text: 'Flying' }, { quiet: true }); if (!tok) return; tok.tokenColors = ['W']; tok.tapped = true; tok.attacking = true; if (game) atNextEnd(game, g, { exile: tok.iid }); }],
  [/^the council returns two of your cards$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); const list = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isCreature(c) || isA(c, 'artifact') || isA(c, 'enchantment')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)); [...new Set([list[0], list[list.length - 1]])].filter(Boolean).forEach(c => G.move(g, c.iid, 'hand')); }],
  [/^haunting imitations$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones && t.zones.library.length).map(t => t.cards[t.zones.library[0]]).filter(c => G.isCreature(c)).forEach(c => { const tok = G.createToken(g, { id: c.id, name: c.name, typeLine: c.typeLine }, { quiet: true }); if (tok) tok.becomes = { pt: '1/1', types: ['spirit'], kw: ['flying'], forever: true }; }); }],
  [/^the flood of tears$/i, (g, m, ctx) => {
    const mine = permanents(g).filter(c => !G.isLand(c) && !c.token && c !== ctx.self).length;
    [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => !G.isLand(c)).forEach(c => G.move(t, c.iid, c.commander ? 'command' : (c.token ? 'graveyard' : 'hand'))));
    if (mine < 4) return;
    const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => PERM_TYPES.some(k => isA(x, k)) && !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0];
    if (c) G.move(g, c.iid, 'battlefield', { put: true });
  }],
  // ---- Evasive Maneuvers, Peer Through Time (settleNear) ----
  [/^this comes out of the command zone$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.zone === 'command') G.move(g, me.iid, 'battlefield', { put: true }); }, (m, ctx) => !!ctx.self],
  [/^swap your worst creature for their best$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const legend = c => /\blegendary\b/i.test(c.typeLine || '');
    const theirs = o && o.zones && creatures(o, c => !legend(c)).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    const mine = creatures(g, c => !legend(c) && c !== ctx.self).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!theirs || !mine || worthOf(theirs, defOf) <= worthOf(mine, defOf)) return;
    gainControl(o, theirs.iid, g, defOf);
    gainControl(g, mine.iid, o, defOf);
  }, (m, ctx) => !!ctx.other],
  [/^draw for the opponent's tapped creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const n = o && o.zones ? creatures(o, c => c.tapped).length : 0; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }, (m, ctx) => !!ctx.other],
  [/^kirtar's wrath$/i, (g, m, ctx) => { const threshold = g.zones.graveyard.length >= 7; const defOf = defOfCtx(ctx); [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); if (threshold) runEffect(g, 'create two 1/1 white Spirit creature tokens with flying', ctx); }],
  [/^the glorious offer$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones || !creatures(o).length) return; creatures(o).forEach(c => G.counter(o, c.iid, '+1/+1', 1, { effect: true })); creatures(g).forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true })); }],
  [/^wash out the opponent's main color$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const score = k => [o, g].filter(t => t && t.zones).reduce((v, t) => v + (t === g ? -1 : 1) * permanents(t).filter(c => !G.isLand(c) && colorsOfInst(c, defOf).includes(k)).reduce((a, c) => a + worthOf(c, defOf), 0), 0);
    const k = WUBRG.slice().sort((a, b) => score(b) - score(a))[0];
    if (score(k) <= 0) return;
    [g, o].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => colorsOfInst(c, defOf).includes(k)).forEach(c => G.move(t, c.iid, c.commander ? 'command' : (c.token ? 'graveyard' : 'hand'))));
  }],
  [/^aethermage's touch$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const ids = g.zones.library.slice(0, 4);
    const pick = ids.filter(iid => G.isCreature(g.cards[iid])).sort((a, b) => cmcOfInst(g.cards[b], defOfCtx(ctx)) - cmcOfInst(g.cards[a], defOfCtx(ctx)))[0];
    ids.filter(iid => iid !== pick).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (!pick) return;
    G.move(g, pick, 'battlefield', { put: true });
    if (game) atNextEnd(game, g, { bounce: pick, why: "Aethermage's Touch" });
  }],
  [/^(\d+) damage to each attacker without flying$/i, (g, m, ctx) => { damageEach(g, ctx, Number(m[1]), c => c.attacking && !stats(c, factsOf(c, defOfCtx(ctx))).kw.has('flying'), { what: 'attacking creature without flying' }); }],
  [/^a basic land if you are two lands behind$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (!o || permanents(o).filter(G.isLand).length < permanents(g).filter(G.isLand).length + 2) return; const c = g.zones.library.map(iid => g.cards[iid]).find(x => G.isLand(x) && /\bbasic\b/i.test(x.typeLine || '')); if (c) G.move(g, c.iid, 'battlefield', { put: true }); G.shuffle(g); }],
  [/^untap the equipped creature$/i, (g, m, ctx) => { const c = ctx.self && g.cards[ctx.self.attachedTo]; if (c) { c.tapped = false; c.tappedFor = null; } }, (m, ctx) => !!ctx.self],
  [/^flicker the enchanted creature until the end step$/i, (g, m, ctx) => {
    const me = ctx.self;
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const c = me && g.cards[me.attachedTo];
    if (!c || c.zone !== 'battlefield' || !game) return;
    G.move(g, c.iid, 'exile');
    G.move(g, me.iid, 'exile');
    atNextEnd(game, g, { fromExile: c.iid, reattach: me.iid, why: me.name });
  }, (m, ctx) => !!ctx.self],
  [/^untap four of your permanents$/i, g => { permanents(g).filter(c => c.tapped).sort((a, b) => G.isLand(b) - G.isLand(a)).slice(0, 4).forEach(c => { c.tapped = false; c.tappedFor = null; }); }],
  [/^no target changed$/i, () => {}],
  [/^your best creature attacks this turn$/i, (g, m, ctx) => { const c = creatures(g, x => x !== ctx.self).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) c.mustAttackUntil = g.turn; }],
  [/^shape the best creature to change$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const kill = o && o.zones && creatures(o, c => stats(c, factsOf(c, defOf)).tou - (c.damageTaken || 0) <= 2).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (kill) return pumpBy(kill, 2, -2);
    const mine = creatures(g, c => stats(c, factsOf(c, defOf)).tou > 2).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (mine) pumpBy(mine, 2, -2);
  }],
  [/^the opponent skips its next untap$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) permanents(o).forEach(c => { if (c.tapped) c.skipUntap = true; }); }],
  [/^freeze the opponent's best permanent$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && (creatures(o, x => !x.tapped).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0] || permanents(o).find(x => G.isLand(x) && !x.tapped)); if (c) { c.tapped = true; c.tappedFor = null; c.skipUntap = true; } }, (m, ctx) => !!ctx.other],
  [/^pay \{(\d+)\} to freeze the opponent's best (\w+)$/i, (g, m, ctx) => {
    const cost = `{${m[1]}}`;
    const opp = isOpps(gameOf(g, ctx) || g, g);
    if (!(opp ? affordable(g, cost, 0) : G.autoPay(JSON.parse(JSON.stringify(g)), cost))) return;
    if (opp) onOpp(gameOf(g, ctx), () => G.autoPay(g, cost)); else G.autoPay(g, cost);
    const o = otherOf(g, ctx);
    (o && o.zones ? permanents(o).filter(c => !c.tapped).sort((a, b) => G.isCreature(b) - G.isCreature(a) || worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, toNumber(m[2])) : []).forEach(c => { c.tapped = true; c.tappedFor = null; c.skipUntap = true; });
  }],
  [/^freeze all nonblue creatures if cast from your hand$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.castFrom && me.castFrom !== 'hand') return; const defOf = defOfCtx(ctx); [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => !colorsOfInst(c, defOf).includes('U')).forEach(c => { c.tapped = true; c.tappedFor = null; c.skipUntap = true; })); }],
  [/^a time counter off this suspended card$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.suspended && ((me.counters || {}).time || 0) > 0) { G.counter(g, me.iid, 'time', -1); if (!me.counters.time) timeTravelCast(g, me, ctx); } }, (m, ctx) => !!ctx.self],
  // ---- Mind Seize, Draconic Dissent, Phantom Premonition (settleNear) ----
  [/^each player exiles cards with this for its mana value$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? cmcOfInst(me, defOfCtx(ctx)) : 0; [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => t.zones.library.slice(0, n).forEach(iid => { G.move(t, iid, 'exile'); t.cards[iid].exiledWith = me && me.iid; })); }, (m, ctx) => !!ctx.self],
  [/^cast the best instant or sorcery exiled with this for free$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    const pool = lastTables.filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => ({ t, c: t.cards[iid] }))).filter(x => me && x.c.exiledWith === me.iid && /\b(instant|sorcery)\b/i.test(front(x.c.typeLine || '')));
    const x = pool.sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0];
    if (!x) return;
    delete x.c.exiledWith;
    castFree(g, x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'exile', { quiet: true, defOf }), ctx, defOf);
  }, (m, ctx) => !!ctx.self],
  [/^copy target instant or sorcery spell you control twice$/i, g => { g.copyNextTurn = g.turn; g.copyNextN = 2; }],
  [/^the drawing opponent takes 1 damage$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) damagePlayer(game, g === game ? 'opp' : 'you', 1, nameOfSrc(ctx), defOfCtx(ctx)); }],
  [/^the opponent takes its hand size minus (\d+)$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const n = o && o.zones ? o.zones.hand.length - Number(m[1]) : 0; if (n > 0 && game) damagePlayer(game, o === game ? 'you' : 'opp', n, nameOfSrc(ctx), defOfCtx(ctx)); }],
  [/^the cruel ultimatum$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (o && o.zones) {
      const c = creatures(o, x => !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
      if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
      o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf)).slice(0, 3).forEach(x => G.move(o, x.iid, 'graveyard'));
    }
    if (ctx.hitOpps) ctx.hitOpps(5);
    const back = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (back) G.move(g, back.iid, 'hand');
    G.drawCards(g, 3, isOpps(gameOf(g, ctx) || g, g));
    runEffect(g, 'you gain 5 life', ctx);
  }],
  [/^every hand is traded for new cards$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => { const n = t.zones.hand.length; [...t.zones.hand].forEach(iid => G.move(t, iid, 'graveyard')); G.drawCards(t, n, isOpps(gameOf(g, ctx) || g, t)); }); }],
  [/^destroy the opponent's best creature, its power and toughness lost as life$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    const st = stats(c, factsOf(c, defOf));
    if (!st.kw.has('indestructible')) G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    const n = Math.max(0, st.pow) + Math.max(0, st.tou);
    if (n && ctx.hitOpps) ctx.hitOpps(n);
  }, (m, ctx) => !!ctx.other],
  [/^doom counters on the best nonland permanents$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const defOf = defOfCtx(ctx); [[o, o], [g, g]].forEach(([t]) => { const c = t && t.zones && permanents(t).filter(x => !G.isLand(x) && x !== ctx.self).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.counter(t, c.iid, 'doom', 1); }); }],
  [/^destroy the doomed permanents$/i, (g, m, ctx) => { [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => ((c.counters || {}).doom || 0) > 0 && !stats(c, factsOf(c, defOfCtx(ctx))).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); }],
  [/^the opponent's two best creatures are (\d+)\/(\d+) without abilities this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); (o && o.zones ? creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, 2) : []).forEach(c => { c.becomes = { pt: `${m[1]}/${m[2]}`, types: [], kw: [], turn: o.turn, loseAll: true }; }); }, (m, ctx) => !!ctx.other],
  [/^your spells are cheaper this turn$/i, g => { g.kenrithTurn = g.turn; }],
  [/^you get the spell-copying emblem$/i, g => { g.willEmblem = true; }],
  [/^you get the ability-copying emblem$/i, () => {}], // (not applied)
  [/^(\d+) damage to each of the opponent's tapped creatures$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o && o.zones) damageEach(g, ctx, Number(m[1]), c => c.tapped, { only: o, what: 'tapped creature' }); }, (m, ctx) => !!ctx.other],
  [/^the active player gets a goblin that makes its creatures attack$/i, (g, m, ctx) => { const a = activeTable(g, ctx); const tok = G.createToken(a, { id: 'Goblin', name: 'Goblin', typeLine: 'Token Creature — Goblin', custom: true, pt: '1/1', text: 'Creatures you control attack each combat if able.' }, { quiet: true }); if (tok) tok.tokenColors = ['R']; }],
  [/^the opponent takes (\d+|the damage)$/i, (g, m, ctx) => { const n = Number(m[1]) || ctx.dealt || 0; const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (n && game) damagePlayer(game, g === game ? 'opp' : 'you', n, nameOfSrc(ctx), defOfCtx(ctx)); }],
  [/^this creature hurts itself$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.zone === 'battlefield') applyTarget(gameOf(g, ctx) || g, g, me, { action: 'damage', n: 1, what: 'creature' }, me.name, defOfCtx(ctx), g); }, (m, ctx) => !!ctx.self],
  [/^borrow three of the opponent's idle creatures this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); (o && o.zones ? creatures(o, c => !c.attacking).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, 3) : []).forEach(c => borrow(g, o, c, ctx)); }, (m, ctx) => !!ctx.other],
  [/^each tapped creature hurts itself$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => c.tapped).forEach(c => { const n = Math.max(0, stats(c, factsOf(c, defOf)).pow); if (n) applyTarget(gameOf(g, ctx) || g, t, c, { action: 'damage', n, what: 'creature' }, c.name, defOf, t); })); }],
  [/^two dragon copies of the best noncreature permanent$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    const mine = permanents(g).filter(c => !G.isCreature(c) && !G.isLand(c) && !c.token).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    const theirs = o && o.zones && permanents(o).filter(c => !G.isCreature(c) && !G.isLand(c) && !c.token).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    const src = mine || theirs;
    for (let i = 0; i < 2 && src; i++) {
      const tok = mine ? G.copyAsToken(g, mine.iid) : G.createToken(g, { id: src.id, name: src.name, typeLine: src.typeLine }, { quiet: true });
      if (tok) tok.becomes = { pt: '3/3', types: ['dragon'], kw: ['flying'], forever: true };
    }
  }],
  [/^goad the opponent's best creatures, one per counter$/i, (g, m, ctx) => { const n = ((ctx.self && ctx.self.counters) || {})['+1/+1'] || 0; const o = otherOf(g, ctx); (o && o.zones ? creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, n) : []).forEach(c => goad(g, c)); }],
  [/^take the initiative$/i, (g, m, ctx) => { g.initiative = true; venture(g, ctx); }], // (the Undercity read as the one dungeon here)
  [/^the artisan makes a creature token from your hand$/i, (g, m, ctx) => {
    G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
    const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0];
    if (!c) { const w = worstInHand(g); if (w) G.move(g, w, 'exile'); return; }
    G.move(g, c.iid, 'exile');
    const tok = G.createToken(g, { id: c.id, name: c.name, typeLine: c.typeLine }, { quiet: true });
    if (tok && ctx.self) tok.artisanOf = ctx.self.iid;
  }],
  [/^exile the artisan's tokens at the next end step$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); permanents(g).filter(c => c.token && ctx.self && c.artisanOf === ctx.self.iid).forEach(c => { if (game) atNextEnd(game, g, { exile: c.iid }); }); }],
  [/^blink your creatures that do something when they enter$/i, (g, m, ctx) => { creatures(g, c => !c.token && c !== ctx.self && oracleLines(c, defOfCtx(ctx)).some(l => /^when(?:ever)? .+? enters\b/i.test(l))).forEach(c => { G.move(g, c.iid, 'exile'); G.move(g, c.iid, 'battlefield', { put: true }); }); }],
  [/^foretell your costliest card$/i, (g, m, ctx) => { const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(g, c.iid, 'exile'); c.faceDown = true; c.foretold = true; c.foretoldTurn = g.turn; c.playable = { forever: true }; }],
  [/^soldiers for your devotion to white$/i, (g, m, ctx) => { const n = devotionTo(g, 'W', defOfCtx(ctx)); if (n) runEffect(g, `create ${n} 1/1 white Soldier creature tokens`, ctx); }],
  [/^the opponent's best creature leaves until the end step$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const c = o && o.zones && creatures(o, x => !x.commander).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(o, c.iid, c.token ? 'graveyard' : 'exile'); if (!c.token && game) atNextEnd(game, o, { fromExile: c.iid, why: nameOfSrc(ctx) }); }, (m, ctx) => !!ctx.other],
  [/^the best of your top two into your hand$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 2); if (!ids.length) return; const lands = permanents(g).filter(c => G.isLand(c)).length; const want = c => (G.isLand(c) ? (lands < 5 ? 3 : 0) : cmcOfInst(c, defOfCtx(ctx)) <= lands + 1 ? 2 : 1); const pick = [...ids].sort((a, b) => want(g.cards[b]) - want(g.cards[a]))[0]; G.move(g, pick, 'hand'); ids.filter(iid => iid !== pick).forEach(iid => G.move(g, iid, 'library', { bottom: true })); }],
  [/^a plains, onto the battlefield if you are behind on lands$/i, (g, m, ctx) => { const c = g.zones.library.map(iid => g.cards[iid]).find(x => G.isLand(x) && /\bbasic\b/i.test(x.typeLine || '') && isA(x, 'plains')); const o = otherOf(g, ctx) || otherTable(g); if (c) { const behind = o && permanents(o).filter(G.isLand).length > permanents(g).filter(G.isLand).length; G.move(g, c.iid, behind ? 'battlefield' : 'hand', behind ? { put: true } : undefined); if (behind) c.tapped = true; } G.shuffle(g); }],
  [/^cast your best instant or sorcery from your hand for free$/i, (g, m, ctx) => { const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine || '')) && !G.isCounterspell(factsOf(x, defOfCtx(ctx)).oracle || '')).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) castFree(g, c, ctx, defOfCtx(ctx)); }],
  [/^your permanents come back at the end step this turn$/i, g => { g.cosmicTurn = g.turn; }],
  [/^blink your two best permanents$/i, (g, m, ctx) => { permanents(g).filter(c => !c.token && (G.isCreature(c) || G.isLand(c) || isA(c, 'artifact'))).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, 2).forEach(c => { G.move(g, c.iid, 'exile'); G.move(g, c.iid, 'battlefield', { put: true }); }); }],
  [/^everyone draws up to the biggest hand$/i, (g, m, ctx) => { const ts = [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones); const most = Math.max(...ts.map(t => t.zones.hand.length)); ts.forEach(t => { const n = most - t.zones.hand.length; if (n > 0) G.drawCards(t, n, isOpps(gameOf(g, ctx) || g, t)); }); }],
  [/^you gain (\d+) life for each foretold card of yours$/i, (g, m, ctx) => { const n = Number(m[1]) * g.zones.exile.filter(iid => g.cards[iid].foretold).length; if (n) runEffect(g, `you gain ${n} life`, ctx); }],
  [/^your best foretell card from your graveyard to your hand$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => oracleLines(x, defOfCtx(ctx)).some(l => /^foretell\b/i.test(l))).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^exile (\w+) creature cards from a single graveyard$/i, (g, m, ctx) => { const n = toNumber(m[1]); const t = [otherOf(g, ctx), g].filter(x => x && x.zones).find(x => x.zones.graveyard.filter(iid => G.isCreature(x.cards[iid])).length >= n); if (t) t.zones.graveyard.filter(iid => G.isCreature(t.cards[iid])).slice(0, n).forEach(iid => G.move(t, iid, 'exile')); }], // Night Soil's cost
  [/^return (\w+) lands you control to their owner's hand$/i, (g, m, ctx) => { permanents(g).filter(G.isLand).sort((a, b) => !!b.tapped - !!a.tapped).slice(0, toNumber(m[1])).forEach(c => G.move(g, c.iid, 'hand')); }], // Uyo's cost (paid as it resolves)
  // ---- Blame Game … Legends' Legacy (settleNear) ----
  [/^suspect the opponent's best creature, goading the suspects$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; suspect(creatures(o, c => !c.suspected).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]); creatures(o, c => c.suspected).forEach(c => goad(g, c)); }, (m, ctx) => !!ctx.other],
  [/^the opponent's weakest creature card returns on duty$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && o.zones.graveyard.map(iid => o.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx)))[0]; if (!c) return; G.move(o, c.iid, 'battlefield', { put: true }); G.counter(o, c.iid, 'duty', 1); c.extraKw = [...new Set([...(c.extraKw || []), "can't attack", "can't block"])]; }, (m, ctx) => !!ctx.other],
  [/^it returns as a spirit unless it is one$/i, (g, m, ctx) => { const d = ctx.dead || ctx.self; const t = ctx.deadT || g; if (!d || isA(d, 'spirit') || !t.cards[d.iid] || t.cards[d.iid].zone !== 'graveyard') return; G.move(t, d.iid, 'battlefield', { put: true }); G.counter(t, d.iid, 'charge', 4); d.typeLine = 'Creature — Spirit Detective'; }],
  [/^goad the opponent's strongest creature, counters for its power$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.zones && creatures(o).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0]; if (!c) return; goad(g, c); const n = Math.max(0, stats(c, factsOf(c, defOf)).pow); if (n && ctx.self) G.counter(g, ctx.self.iid, '+1/+1', n, { effect: true }); }, (m, ctx) => !!ctx.other],
  [/^suspect the opponent's best creature, goaded$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; suspect(c); goad(g, c); if (c.goad) c.goad.forever = true; }, (m, ctx) => !!ctx.other],
  [/^the mob verdict$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o && o.zones) damageEach(g, ctx, 2, () => true, { only: o, what: 'creature the opponent controls' }); if (ctx.hitOpps) ctx.hitOpps(2, true); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^the opponent stays silent for (\d+)$/i, (g, m, ctx) => ctx.hitOpps(Number(m[1]), true), (m, ctx) => !!ctx.hitOpps],
  [/^the attackers untap goaded$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => c.attacking).forEach(c => { c.tapped = false; c.tappedFor = null; goad(g, c); })); }],
  [/^the opponent's best attacker leaves combat$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && creatures(o, x => x.attacking).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) delete c.attacking; }],
  [/^the active player keeps two creatures$/i, (g, m, ctx) => { const a = activeTable(g, ctx); if (a === g) return; creatures(a).sort((x, y) => worthOf(y, defOfCtx(ctx)) - worthOf(x, defOfCtx(ctx))).slice(2).forEach(c => G.move(a, c.iid, c.commander ? 'command' : 'graveyard')); }],
  [/^the opponent's best creature card from its graveyard joins you$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); const c = o && o.zones && o.zones.graveyard.map(iid => o.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); G.move(g, mine.iid, 'battlefield', { put: true }); }],
  [/^the opponent discards, losing its mana value$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx)))[0]; if (!c) return; G.move(o, c.iid, 'graveyard'); const n = cmcOfInst(c, defOfCtx(ctx)); if (n && ctx.hitOpps) ctx.hitOpps(n); }, (m, ctx) => !!ctx.other],
  [/^the opponent sacrifices its costliest creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && permanents(o).filter(x => G.isCreature(x) || isA(x, 'planeswalker')).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }, (m, ctx) => !!ctx.other],
  [/^exile your top two, one playable until your next turn ends$/i, g => { const ids = g.zones.library.slice(0, 2); ids.forEach(iid => G.move(g, iid, 'exile')); const pick = ids.map(iid => g.cards[iid]).sort((a, b) => G.isLand(a) - G.isLand(b))[0]; if (pick) pick.playable = { until: g.turn + 1 }; }],
  [/^the cast spell's mana value in damage$/i, (g, m, ctx) => {
    const n = ctx.castSpell ? cmcOfInst(ctx.castSpell, defOfCtx(ctx)) : 0;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!n) return;
    const c = o && o.zones && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c && worthOf(c, defOf) > n) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g); else if (ctx.hitOpps) ctx.hitOpps(n, true);
  }],
  [/^each player draws a card, losing 1 life$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => { G.drawCards(t, 1, t !== game); if (game) addLife(game, t === game ? 'you' : 'opp', -1); }); }],
  [/^the opponent pays a creature or 3 life, else you draw$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx) || otherTable(g);
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones && creatures(o, x => !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    const life = game ? lifeOf(game, o === game ? 'you' : 'opp') : 0;
    if (c && worthOf(c, defOf) <= 2) G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    else if (game && life > 12) addLife(game, o === game ? 'you' : 'opp', -3);
    else G.drawCards(g, 1, isOpps(game || g, g));
  }],
  [/^5 damage to the opponent$/i, (g, m, ctx) => ctx.hitOpps(5, true), (m, ctx) => !!ctx.hitOpps],
  [/^the opponent takes 3 with your artifact$/i, (g, m, ctx) => { if (permanents(g).some(c => isA(c, 'artifact'))) ctx.hitOpps(3, true); }, (m, ctx) => !!ctx.hitOpps],
  [/^flip this if the opponent's graveyard is empty$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (ctx.self && o && o.zones && !o.zones.graveyard.length) ctx.self.flipped = true; }, (m, ctx) => !!ctx.self],
  [/^the opponent mills (\w+) cards$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) G.mill(o, toNumber(m[1])); }],
  [/^the active player mills its hand size$/i, (g, m, ctx) => { const a = activeTable(g, ctx); if (a.zones.hand.length) G.mill(a, a.zones.hand.length); }],
  [/^your strongest creature card from your graveyard to your hand$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => num(factsOf(b, defOfCtx(ctx)).power) - num(factsOf(a, defOfCtx(ctx)).power))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^draw up to seven$/i, (g, m, ctx) => { const n = 7 - g.zones.hand.length; if (n > 0) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^join forces for mills$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const x = o && o.zones ? Math.min(joinForces(g), o.zones.library.length) : 0; if (x) G.mill(o, x); }], // (only the opponent mills: you'd rather not)
  [/^your three best creature cards from your library into your graveyard$/i, (g, m, ctx) => { g.zones.library.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx))).slice(0, 3).forEach(c => G.move(g, c.iid, 'graveyard')); G.shuffle(g); }],
  [/^this land is an? (\w+) (\w+) sized by your creature cards this turn$/i, (g, m, ctx) => { const n = g.zones.graveyard.filter(iid => G.isCreature(g.cards[iid])).length; if (ctx.self) ctx.self.becomes = { pt: `${n}/${n}`, types: [m[1].toLowerCase(), m[2].toLowerCase()], kw: [], turn: g.turn }; }, (m, ctx) => !!ctx.self],
  [/^your top card into your hand for its mana value in life$/i, (g, m, ctx) => { const top = g.zones.library[0]; if (!top) return; G.move(g, top, 'hand'); const n = cmcOfInst(g.cards[top], defOfCtx(ctx)); if (n) runEffect(g, `you gain ${n} life`, ctx); }],
  [/^you gain the sacrificed creature's toughness in life$/i, (g, m, ctx) => { const c = g.lastSacCard; const n = c ? Math.max(0, num((c.custom && c.custom.pt ? { toughness: c.custom.pt.split('/')[1] } : factsOf(c, defOfCtx(ctx))).toughness)) : 0; if (n) runEffect(g, `you gain ${n} life`, ctx); }],
  [/^trade power with the strongest attacker$/i, (g, m, ctx) => {
    const me = ctx.self;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const a = o && o.zones && creatures(o, x => x.attacking).sort((x, y) => stats(y, factsOf(y, defOf)).pow - stats(x, factsOf(x, defOf)).pow)[0];
    if (!me || !a) return;
    const mp = stats(me, factsOf(me, defOf)).pow;
    const ap = stats(a, factsOf(a, defOf)).pow;
    pumpBy(me, ap - mp, 0);
    pumpBy(a, mp - ap, 0);
  }, (m, ctx) => !!ctx.self],
  [/^your life gain drains this turn$/i, g => { g.vizkopaTurn = g.turn; }],
  [/^swap best creatures$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const theirs = o && o.zones && creatures(o, c => !c.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    const mine = creatures(g, c => !c.commander).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (theirs) gainControl(o, theirs.iid, g, defOf);
    if (mine) gainControl(g, mine.iid, o, defOf);
  }, (m, ctx) => !!ctx.other],
  [/^the tempting offer$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && o.zones.graveyard.map(iid => o.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(o, c.iid, 'battlefield', { put: true }); const mine = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (mine) G.move(g, mine.iid, 'battlefield', { put: true }); }],
  [/^lim-dul's vault$/i, (g, m, ctx) => {
    // the five on top, the best of them first (no life paid)
    const ids = g.zones.library.slice(0, 5);
    const lands = permanents(g).filter(c => G.isLand(c)).length;
    const want = c => (G.isLand(c) ? (lands < 5 ? 3 : 0) : cmcOfInst(c, defOfCtx(ctx)) <= lands + 1 ? 2 : 1);
    const sorted = [...ids].sort((a, b) => want(g.cards[b]) - want(g.cards[a]));
    g.zones.library.splice(0, ids.length, ...sorted);
  }],
  [/^the spinal embrace$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    const mine = gainControl(o, c.iid, g, defOf);
    if (!mine) return;
    mine.tapped = false; mine.tappedFor = null; mine.enteredTurn = -1;
    mine.pump = { pow: 0, tou: 0, ...mine.pump, kw: [...new Set([...((mine.pump && mine.pump.kw) || []), 'haste'])] };
    if (game) atNextEnd(game, g, { sacrifice: mine.iid });
    const n = Math.max(0, stats(mine, factsOf(mine, defOf)).tou);
    if (n) runEffect(g, `you gain ${n} life`, ctx); // (gained now)
  }, (m, ctx) => !!ctx.other],
  [/^exile the opponent's best artifact or enchantment, giving this away$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx) || otherTable(g);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones && permanents(o).filter(x => isA(x, 'artifact') || isA(x, 'enchantment')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c || cmcOfInst(c, defOf) < 3) return;
    G.move(o, c.iid, c.commander ? 'command' : 'exile');
    if (ctx.self && ctx.self.zone === 'battlefield') gainControl(g, ctx.self.iid, o, defOf);
  }],
  [/^you gain the newcomer's power in life$/i, (g, m, ctx) => { const c = ctx.entered || ctx.self; const n = c ? Math.max(0, stats(c, factsOf(c, defOfCtx(ctx))).pow) : 0; if (n) runEffect(g, `you gain ${n} life`, ctx); }],
  [/^this becomes a (\d+)\/(\d+) (\w+) (\w+) this turn$/i, (g, m, ctx) => { if (ctx.self) ctx.self.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase(), m[4].toLowerCase()], kw: ['indestructible'], turn: g.turn }; }, (m, ctx) => !!ctx.self],
  [/^you gain (\d+) life for each of your fliers$/i, (g, m, ctx) => { const n = Number(m[1]) * creatures(g, c => stats(c, factsOf(c, defOfCtx(ctx))).kw.has('flying')).length; if (n) runEffect(g, `you gain ${n} life`, ctx); }],
  [/^your best legend is guarded until your next turn$/i, (g, m, ctx) => { const c = creatures(g, x => /\blegendary\b/i.test(x.typeLine || '')).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) c.untilNextKw = [...new Set([...(c.untilNextKw || []), 'vigilance', 'lifelink', 'indestructible'])]; }],
  [/^legends from your top four, treasures for the rest$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 4); let n = 0; ids.forEach(iid => { if (/\blegendary\b/i.test(g.cards[iid].typeLine || '')) G.move(g, iid, 'hand'); else { G.move(g, iid, 'graveyard'); n++; } }); if (n) artifactTokens(g, ctx.self, n, 'treasure'); }],
  [/^borrow all the opponent's creatures this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); (o && o.zones ? creatures(o) : []).forEach(c => borrow(g, o, c, ctx)); }, (m, ctx) => !!ctx.other],
  [/^ashling erupts on the third time this turn$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me || allianceCount(g, me) !== 3) return;
    const n = (me.counters || {})['+1/+1'] || 0;
    if (!n) return;
    G.counter(g, me.iid, '+1/+1', -n);
    damageEach(g, ctx, n, () => true);
    runEffect(g, `you lose ${n} life`, ctx);
    if (ctx.hitOpps) ctx.hitOpps(n, true);
  }, (m, ctx) => !!ctx.self],
  [/^kaya's wrath$/i, (g, m, ctx) => { const defOf = defOfCtx(ctx); let mine = 0; [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => { if (t === g) mine++; G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); })); if (mine) runEffect(g, `you gain ${mine} life`, ctx); }],
  [/^your best legend becomes a god$/i, (g, m, ctx) => { const c = creatures(g, x => /\blegendary\b/i.test(x.typeLine || '')).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c && !isA(c, 'god')) c.extraTypes = [...(c.extraTypes || []), 'god']; }],
  [/^your permanents that died this turn return tapped$/i, g => { g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c.diedTurn === g.turn && (G.isLand(c) || PERM_TYPES.some(k => isA(c, k)))).forEach(c => { G.move(g, c.iid, 'battlefield', { put: true }); c.tapped = true; }); }],
  [/^your best creature that died this turn returns$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && x.diedTurn === g.turn).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'battlefield', { put: true }); }],
  [/^nothing to copy$/i, () => {}],
  [/^add x mana of any one colou?r$|^you gain x life$/i, () => {}], // Springjack Pasture (app.js fills X in as it's activated)
  [/^(other )?(attacking|blocking) fliers get \+(\d+)\/\+(\d+) this turn$/i, (g, m, ctx) => { creatures(g, c => (m[2].toLowerCase() === 'attacking' ? c.attacking : c.blocking) && (!m[1] || c !== ctx.self) && stats(c, factsOf(c, defOfCtx(ctx))).kw.has('flying')).forEach(c => pumpBy(c, Number(m[3]), Number(m[4]))); }],
  // ---- Desert Bloom, Upgrades Unleashed (settleNear) ----
  [/^untap all modified creatures you control$/i, g => { creatures(g, c => Object.values(c.counters || {}).some(v => v > 0) || G.attachmentsOf(g, c.iid).length).forEach(c => { c.tapped = false; c.tappedFor = null; }); }], // Akki Battle Squad
  [/^mill two cards for life per land$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 2); G.mill(g, 2); const n = ids.filter(iid => G.isLand(g.cards[iid])).length; if (n) runEffect(g, `you gain ${n} life`, ctx); }],
  [/^tapped treasures for your deserts$/i, (g, m, ctx) => { const n = Math.min((ctx.self && ctx.self.xValue) || 0, permanents(g).filter(c => isDesert(c, g, defOfCtx(ctx))).length); if (n) artifactTokens(g, ctx.self, n, 'treasure', true); }],
  [/^three lands from your graveyard, a plant for each$/i, (g, m, ctx) => { const lands = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => G.isLand(c)).slice(0, 3); lands.forEach(c => { G.move(g, c.iid, 'battlefield', { put: true }); c.tapped = true; }); for (let i = 0; i < lands.length; i++) runEffect(g, 'create a 4/2 green Plant Warrior creature token with reach', ctx); }],
  [/^the winding way$/i, (g, m, ctx) => { const ids = g.zones.library.slice(0, 4); const cr = ids.filter(iid => G.isCreature(g.cards[iid])).length; const ld = ids.filter(iid => G.isLand(g.cards[iid])).length; const keep = cr >= ld ? (c => G.isCreature(c)) : (c => G.isLand(c)); ids.forEach(iid => G.move(g, iid, keep(g.cards[iid]) ? 'hand' : 'graveyard')); }],
  [/^unholy heat$/i, (g, m, ctx) => {
    const types = new Set(g.zones.graveyard.flatMap(iid => CARD_TYPE_CHOICES.filter(k => isA(g.cards[iid], k))));
    const n = types.size >= 4 ? 6 : 2;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones && (creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0] || creatures(o)[0]);
    if (c) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g);
  }, (m, ctx) => !!ctx.other],
  [/^trade two cards for three$/i, (g, m, ctx) => { if (g.zones.hand.length < 2) return; for (let i = 0; i < 2; i++) { const w = worstInHand(g); if (w) { G.move(g, w, 'graveyard'); discardWatch(g, g.cards[w], defOfCtx(ctx), gameOf(g, ctx)); } } G.drawCards(g, 3, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^two basics or deserts onto the battlefield tapped$/i, (g, m, ctx) => { g.zones.library.map(iid => g.cards[iid]).filter(c => G.isLand(c) && (/\bbasic\b/i.test(c.typeLine || '') || isA(c, 'desert'))).slice(0, 2).forEach(c => { G.move(g, c.iid, 'battlefield', { put: true }); c.tapped = true; }); G.shuffle(g); }],
  [/^trade your spare land cards for counters and cards$/i, (g, m, ctx) => {
    const lands = g.zones.hand.filter(iid => G.isLand(g.cards[iid]));
    const keep = permanents(g).filter(c => G.isLand(c)).length < 5 ? 1 : 0;
    const away = lands.slice(keep);
    away.forEach(iid => { G.move(g, iid, 'graveyard'); discardWatch(g, g.cards[iid], defOfCtx(ctx), gameOf(g, ctx)); });
    if (!away.length) return;
    if (ctx.self && ctx.self.zone === 'battlefield') G.counter(g, ctx.self.iid, '+1/+1', away.length, { effect: true });
    G.drawCards(g, away.length, isOpps(gameOf(g, ctx) || g, g));
  }],
  [/^goad what your auras enchant, a counter each$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx) || otherTable(g);
    const list = o && o.zones ? creatures(o, c => permanents(g).some(a => a.enchanting && a.enchanting.iid === c.iid)) : [];
    list.forEach(c => goad(g, c));
    if (list.length && ctx.self) G.counter(g, ctx.self.iid, '+1/+1', list.length, { effect: true });
  }],
  [/^its \+1\/\+1 counters in damage to the opponent$/i, (g, m, ctx) => { const n = ((ctx.self && ctx.self.counters) || {})['+1/+1'] || 0; if (n) ctx.hitOpps(n, true); }, (m, ctx) => !!ctx.hitOpps],
  [/^the collision of realms$/i, (g, m, ctx) => {
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const mine = creatures(t);
      const real = mine.filter(c => !c.token && !c.commander).length;
      mine.forEach(c => G.move(t, c.iid, c.token ? 'graveyard' : c.commander ? 'command' : 'library'));
      G.shuffle(t);
      if (!real) continue;
      const k = t.zones.library.findIndex(iid => G.isCreature(t.cards[iid]));
      const shown = k < 0 ? t.zones.library.slice() : t.zones.library.slice(0, k);
      if (k >= 0) G.move(t, t.zones.library[k], 'battlefield', { put: true });
      G.shuffleArray(shown).forEach(iid => G.move(t, iid, 'library', { bottom: true }));
    }
  }],
  [/^smoke blessings on (x|\d+) of the opponent's creatures$/i, (g, m, ctx) => { const n = Number(m[1]) || (ctx.self && ctx.self.xValue) || 0; const o = otherOf(g, ctx); (o && o.zones ? creatures(o).sort((a, b) => worthOf(a, defOfCtx(ctx)) - worthOf(b, defOfCtx(ctx))).slice(0, n) : []).forEach(c => { c.smokeBlessing = roleOf(g); }); }],
  [/^it deals its power to the opponent$/i, (g, m, ctx) => { const me = ctx.self; const n = me ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 0; if (n) ctx.hitOpps(n, true); }, (m, ctx) => !!ctx.hitOpps && !!ctx.self],
  [/^it deals the opponent's hand size to the opponent$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const n = o && o.zones ? o.zones.hand.length : 0; if (n) ctx.hitOpps(n, true); }, (m, ctx) => !!ctx.hitOpps],
  [/^draw a card with an enchanted creature$/i, (g, m, ctx) => { if (creatures(g, c => G.attachmentsOf(g, c.iid).some(id => G.isAura(g.cards[id]))).length) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^a spirit with an equipped creature$/i, (g, m, ctx) => { if (creatures(g, c => G.attachmentsOf(g, c.iid).some(id => isA(g.cards[id], 'equipment'))).length) runEffect(g, 'create a 1/1 colorless Spirit creature token', ctx); }],
  [/^exile the new tokens at the next end step$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const ids = (ctx.made || []).filter(iid => g.cards[iid]); (ids.length ? ids : permanents(g).filter(c => c.token && c.enteredTurn === g.turn && /elemental/i.test(c.typeLine || '')).map(c => c.iid)).forEach(iid => { if (game) atNextEnd(game, g, { exile: iid }); }); }],
  [/^shift the shadow$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    if (!me || me.zone !== 'battlefield') return;
    const aura = G.attachmentsOf(g, me.iid).map(id => g.cards[id]).find(a => a && /shifting shadow/i.test(a.name));
    G.move(g, me.iid, me.commander ? 'command' : 'graveyard');
    const k = g.zones.library.findIndex(iid => G.isCreature(g.cards[iid]));
    const shown = k < 0 ? g.zones.library.slice() : g.zones.library.slice(0, k);
    const hit = k >= 0 ? g.cards[g.zones.library[k]] : null;
    if (hit) G.move(g, hit.iid, 'battlefield', { put: true });
    if (aura && hit) { if (aura.zone !== 'battlefield') G.move(g, aura.iid, 'battlefield', { put: true }); G.attach(g, aura.iid, hit.iid, attachBonus(oracleText(aura, defOf))); }
    G.shuffleArray(shown).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
  }, (m, ctx) => !!ctx.self],
  [/^the ordeal grows this creature$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    if (!me) return;
    G.counter(g, me.iid, '+1/+1', 1, { effect: true });
    if (((me.counters || {})['+1/+1'] || 0) < 3) return;
    const aura = G.attachmentsOf(g, me.iid).map(id => g.cards[id]).find(a => a && oracleLines(a, defOf).some(l => NEAR.ORDEAL_SAC.test(l)));
    if (!aura) return;
    const sac = oracleLines(aura, defOf).map(l => NEAR.ORDEAL_SAC.exec(l)).find(Boolean);
    G.move(g, aura.iid, 'graveyard');
    runEffect(g, sac[1], { ...ctx, self: aura });
  }, (m, ctx) => !!ctx.self],
  [/^return this card to your hand$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.zone === 'graveyard') G.move(g, me.iid, 'hand'); }, (m, ctx) => !!ctx.self],
  // ---- Cabaretti Cacophony, Mirror Mastery, Call for Backup, Obscura Operation (settleNear) ----
  [/^each player grows a creature to be goaded$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    [g, otherOf(g, ctx) || otherTable(g)].filter(t => t && t.zones).forEach(t => { const c = creatures(t).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (!c) return; G.counter(t, c.iid, '+1/+1', 2, { effect: true }); goad(g, c); });
  }],
  [/^your other base 1\/1 creatures get this creature's counters this turn$/i, (g, m, ctx) => { const n = ((ctx.self && ctx.self.counters) || {})['+1/+1'] || 0; if (n) creatures(g, c => c !== ctx.self && base11(c, defOfCtx(ctx))).forEach(c => pumpBy(c, n, n)); }, (m, ctx) => !!ctx.self],
  [/^scry 1, or draw on the second time this turn$/i, (g, m, ctx) => { if (allianceCount(g, ctx.self) === 2) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); else runEffect(g, 'scry 1', ctx); }],
  [/^the opponent's best creature can't block this turn, attacking on the second time$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!c) return;
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] };
    if (allianceCount(g, ctx.self) === 2) c.mustAttackUntil = o.turn + 1;
  }, (m, ctx) => !!ctx.other],
  [/^an insect, or a copy of this with six lands$/i, (g, m, ctx) => { if (ctx.self && ctx.self.zone === 'battlefield' && permanents(g).filter(c => G.isLand(c)).length >= 6) G.copyAsToken(g, ctx.self.iid); else runEffect(g, 'create a 1/1 green Insect creature token', ctx); }],
  [/^it deals (\d+) damage to any target$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g); else if (ctx.hitOpps) ctx.hitOpps(n, true);
  }],
  [/^the opponent gets a goaded copy of this unless it is a token$/i, (g, m, ctx) => {
    const me = ctx.self;
    const o = otherOf(g, ctx) || otherTable(g);
    if (!me || me.token || !o || !o.zones) return;
    const tok = G.createToken(o, { id: me.id, name: me.name, typeLine: me.typeLine }, { quiet: true });
    if (tok) { goad(g, tok); if (tok.goad) tok.goad.forever = true; }
  }, (m, ctx) => !!ctx.self],
  [/^money, friends, or secrets$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx) || otherTable(g);
    const k = G.randomInt(3);
    [g, o].filter(t => t && t.zones).forEach(t => {
      if (k === 0) artifactTokens(t, ctx.self, 1, 'treasure');
      else if (k === 1) runEffect(t, 'create a 1/1 green and white Citizen creature token', { self: ctx.self, defOf: defOfCtx(ctx) });
      else G.drawCards(t, 1, isOpps(gameOf(g, ctx) || g, t));
    });
    G.log(g, `${nameOfSrc(ctx)}: the opponent chose ${['money', 'friends', 'secrets'][k]}.`);
  }],
  [/^your attackers bring citizens this turn$/i, g => { g.indulgeTurn = g.turn; }],
  [/^a treasure for each of your hits this turn$/i, (g, m, ctx) => { const n = g.hitCount && g.hitCount.turn === g.turn ? g.hitCount.n : 0; if (n) artifactTokens(g, ctx.self, n, 'treasure'); }],
  [/^your creatures gain vigilance, trample, melee this turn$/i, g => { creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'vigilance', 'trample', 'melee'])] }; }); }],
  [/^draw at your next main phase if you hit the opponent$/i, g => { g.stampedeTurn = g.turn; }],
  [/^damage for your creatures to the opponent's best creature$/i, (g, m, ctx) => {
    const n = creatures(g).length;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones && (creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0] || creatures(o)[0]);
    if (c && n) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g);
  }, (m, ctx) => !!ctx.other],
  [/^exile all untapped creatures$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t, c => !c.tapped).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'exile'))); }],
  [/^the active player adds \{([WUBRGC])\}\{\1\}$/i, (g, m, ctx) => { const a = activeTable(g, ctx); a.mana[m[1]] = (a.mana[m[1]] || 0) + 2; }],
  [/^your costliest creature card of mana value (\d+) or more from your library into your hand$/i, (g, m, ctx) => { const c = g.zones.library.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && cmcOfInst(x, defOfCtx(ctx)) >= Number(m[1])).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'hand'); G.shuffle(g); }],
  [/^each player guesses the top card$/i, (g, m, ctx) => {
    // each player names the basic land type it has most of: a basic land on top goes to the hand, anything else to the bottom
    [g, otherOf(g, ctx)].filter(t => t && t.zones && t.zones.library.length).forEach(t => { const c = t.cards[t.zones.library[0]]; G.move(t, c.iid, G.isLand(c) && /\bbasic\b/i.test(c.typeLine || '') ? 'hand' : 'library', { bottom: true }); });
  }],
  [/^exile your top card to play free$/i, g => { const top = g.zones.library[0]; if (top) { G.move(g, top, 'exile'); g.cards[top].faceDown = true; g.cards[top].playable = { forever: true, free: true }; } }],
  [/^this creature grows on your exiled lands$/i, (g, m, ctx) => {
    const me = ctx.self;
    const lands = g.zones.library.filter(iid => G.isLand(g.cards[iid]));
    const n = Math.max(0, lands.length - 6); // a few kept to draw
    lands.slice(0, n).forEach(iid => G.move(g, iid, 'exile'));
    G.shuffle(g);
    if (me && n) me.becomes = { pt: `${n}/${n}`, types: ['leviathan'], kw: [], forever: true };
  }],
  [/^firespout the side that hurts the opponent more$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const flies = c => stats(c, factsOf(c, defOf)).kw.has('flying');
    const net = fl => [o, g].filter(t => t && t.zones).reduce((k, t) => k + (t === g ? -1 : 1) * creatures(t, c => flies(c) === fl && stats(c, factsOf(c, defOf)).tou - (c.damageTaken || 0) <= 3).reduce((v, c) => v + worthOf(c, defOf), 0), 0);
    const fl = net(true) > net(false);
    damageEach(g, ctx, 3, c => flies(c) === fl, { what: fl ? 'creature with flying' : 'creature without flying' });
  }],
  [/^your costliest card back, its mana value in damage$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => x !== ctx.self).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return;
    G.move(g, c.iid, 'hand');
    const n = G.isLand(c) ? 0 : cmcOfInst(c, defOf);
    if (!n) return;
    const o = otherOf(g, ctx);
    const foe = o && o.zones && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (foe && worthOf(foe, defOf) > n) applyTarget(gameOf(g, ctx) || g, o, foe, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g); else if (ctx.hitOpps) ctx.hitOpps(n, true);
  }],
  [/^the best of your top four into your hand$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, 4);
    if (!ids.length) return;
    const lands = permanents(g).filter(c => G.isLand(c)).length;
    const pick = [...ids].sort((a, b) => { const x = g.cards[a]; const y = g.cards[b]; const want = c => (G.isLand(c) ? (lands < 5 ? 3 : 0) : cmcOfInst(c, defOfCtx(ctx)) <= lands + 1 ? 2 + cmcOfInst(c, defOfCtx(ctx)) / 10 : 1); return want(y) - want(x); })[0];
    G.move(g, pick, 'hand');
    ids.filter(iid => iid !== pick).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
  }],
  [/^double the counters on your best creature, evading power (\d+)$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => (((b.counters || {})['+1/+1'] || 0) - ((a.counters || {})['+1/+1'] || 0)) || worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; const n = (c.counters || {})['+1/+1'] || 0; if (n) G.counter(g, c.iid, '+1/+1', n, { effect: true }); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), `evade power ${m[1]}`])] }; }],
  [/^copies of your attacking modified creatures join the attack$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    creatures(g, c => c.attacking && !c.token && (Object.values(c.counters || {}).some(v => v > 0) || G.attachmentsOf(g, c.iid).length)).forEach(c => {
      const tok = G.copyAsToken(g, c.iid);
      if (!tok) return;
      tok.tapped = true;
      tok.attacking = true;
      if (game) atNextEnd(game, g, { exile: tok.iid }); // (exiled at the end step, not end of combat)
    });
  }],
  [/^a permanent from your top cards by its power$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = ctx.self ? Math.max(0, stats(ctx.self, factsOf(ctx.self, defOf)).pow) : 0;
    const ids = g.zones.library.slice(0, x);
    const pick = ids.filter(iid => { const c = g.cards[iid]; return (G.isLand(c) || PERM_TYPES.some(k => isA(c, k))) && cmcOfInst(c, defOf) <= x; }).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    if (pick) G.move(g, pick, 'battlefield', { put: true });
    G.shuffleArray(ids.filter(iid => iid !== pick)).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
  }],
  [/^the pyromancer wheel$/i, (g, m, ctx) => { const n = g.zones.hand.length; [...g.zones.hand].forEach(iid => { G.move(g, iid, 'graveyard'); discardWatch(g, g.cards[iid], defOfCtx(ctx), gameOf(g, ctx)); }); g.mana.R = (g.mana.R || 0) + n; G.drawCards(g, n + 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^no damage from that spell$/i, () => {}],
  [/^destroy all nonbasic lands$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => permanents(t).filter(c => G.isLand(c) && !/\bbasic\b/i.test(c.typeLine || '')).forEach(c => G.move(t, c.iid, 'graveyard'))); }], // Ruination
  [/^the opponent sacrifices an enchantment$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && permanents(o).filter(x => isA(x, 'enchantment')).sort((a, b) => worthOf(a, defOfCtx(ctx)) - worthOf(b, defOfCtx(ctx)))[0]; if (c) G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); }, (m, ctx) => !!ctx.other],
  [/^a counter on this before goblins for its power$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield') return; G.counter(g, me.iid, '+1/+1', 1, { effect: true }); const n = Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow); if (n) runEffect(g, `create ${n} 1/1 red Goblin creature tokens`, ctx); }, (m, ctx) => !!ctx.self],
  [/^semester's end for your creatures$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    creatures(g, c => !c.token).forEach(c => { G.move(g, c.iid, 'exile'); if (game) atNextEnd(game, g, { fromExile: c.iid, plusOne: true, why: nameOfSrc(ctx) }); });
  }],
  [/^its \+1\/\+1 counters in damage to the opponent's creature$/i, (g, m, ctx) => {
    const n = ((ctx.self && ctx.self.counters) || {})['+1/+1'] || 0;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = n && o && o.zones && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g);
  }, (m, ctx) => !!ctx.self],
  [/^another counter on your creatures with counters$/i, g => { creatures(g, c => ((c.counters || {})['+1/+1'] || 0) > 0).forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true })); }],
  [/^kamiz sends two attackers$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const list = creatures(g, c => c.attacking).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow);
    const first = list[0];
    if (!first) return;
    first.pump = { pow: 0, tou: 0, ...first.pump, kw: [...new Set([...((first.pump && first.pump.kw) || []), 'unblockable'])] };
    conniveN(g, first, 1, ctx);
    const p = stats(first, factsOf(first, defOf)).pow;
    const second = list.find(c => c !== first && stats(c, factsOf(c, defOf)).pow < p);
    if (second) second.pump = { pow: 0, tou: 0, ...second.pump, kw: [...new Set([...((second.pump && second.pump.kw) || []), 'double strike'])] };
  }],
  [/^this becomes an unblockable 1\/4 copy of the best creature this turn$/i, (g, m, ctx) => {
    const me = ctx.self;
    const best = [g, otherOf(g, ctx)].filter(t => t && t.zones).flatMap(t => creatures(t)).filter(c => c !== me).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!me || !best) return;
    me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null };
    me.id = best.id; me.name = best.name; me.typeLine = front(best.typeLine);
    if (me.bot) me.bot = facts(defOfCtx(ctx)(best.id) || { typeLine: me.typeLine });
    me.copyUntil = g.turn;
    me.basePTUntil = '1/4';
    me.pump = { pow: 0, tou: 0, ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), 'unblockable'])] };
  }, (m, ctx) => !!ctx.self],
  [/^this steals the opponent's best creature's identity this turn$/i, (g, m, ctx) => {
    const me = ctx.self;
    const o = otherOf(g, ctx);
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const c = o && o.zones && creatures(o, x => !x.token).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!me || !c) return;
    me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null };
    me.id = c.id; me.name = c.name; me.typeLine = front(c.typeLine);
    if (me.bot) me.bot = facts(defOfCtx(ctx)(c.id) || { typeLine: me.typeLine });
    me.copyUntil = g.turn;
    G.move(o, c.iid, c.commander ? 'command' : 'exile');
    if (game && !c.commander) atNextEnd(game, o, { fromExile: c.iid, why: nameOfSrc(ctx) });
  }, (m, ctx) => !!ctx.self && !!ctx.other],
  [/^the opponent loses life for your creature cards in your graveyard$/i, (g, m, ctx) => { const n = g.zones.graveyard.filter(iid => G.isCreature(g.cards[iid])).length; if (n) ctx.hitOpps(n); }, (m, ctx) => !!ctx.hitOpps],
  [/^daxos takes the opponent's top card$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; const [c] = stealTop(g, o, 1, { turn: g.turn, anyMana: true }); const n = c ? cmcOfInst(c, defOfCtx(ctx)) : 0; if (n) runEffect(g, `you gain ${n} life`, ctx); }, (m, ctx) => !!ctx.other],
  [/^your attackers are (\d+)\/(\d+) this turn$/i, (g, m, ctx) => { creatures(g, c => c.attacking).forEach(c => { c.basePTUntil = `${m[1]}/${m[2]}`; }); }],
  [/^the jailbreak$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const isPerm = c => G.isLand(c) || PERM_TYPES.some(k => isA(c, k));
    const mine = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c !== ctx.self && isPerm(c)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf));
    const theirs = o && o.zones ? o.zones.graveyard.map(iid => o.cards[iid]).filter(isPerm).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf)) : [];
    // the opponent's cheapest permanent card that lets your best one come back
    const pick = mine.map(c => ({ c, t: theirs.find(x => cmcOfInst(x, defOf) >= cmcOfInst(c, defOf)) })).find(x => x.t);
    if (!pick) { if (theirs[0]) G.move(o, theirs[0].iid, 'battlefield', { put: true }); return; }
    G.move(o, pick.t.iid, 'battlefield', { put: true });
    G.move(g, pick.c.iid, 'battlefield', { put: true });
  }],
  [/^your best (x|\d+) creatures connive$/i, (g, m, ctx) => { const n = Number(m[1]) || (ctx.self && ctx.self.xValue) || 0; creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, n).forEach(c => conniveN(g, c, 1, ctx)); }],
  [/^your best creature connives$/i, (g, m, ctx) => { if (ctx.choose) return youPick(g, ctx, { ids: creatures(g).map(c => c.iid), fn: 'connive', title: 'Which creature connives?' }); const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) conniveN(g, c, 1, ctx); }],
  [/^your best creature card from your graveyard to your hand$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^it connives by its power$/i, (g, m, ctx) => { const me = ctx.self; if (me) conniveN(g, me, Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow), ctx); }, (m, ctx) => !!ctx.self],
  // ---- Aura of Courage … Wade into Battle (settleNear) ----
  [/^this aura from your graveyard onto your best creature$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'graveyard') return; const host = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!host) return; G.move(g, me.iid, 'battlefield', { put: true }); G.attach(g, me.iid, host.iid, attachBonus(oracleText(me, defOfCtx(ctx)))); }, (m, ctx) => !!ctx.self],
  [/^put an aura card from your hand onto the battlefield attached to it$/i, (g, m, ctx) => {
    const host = ctx.self;
    const defOf = defOfCtx(ctx);
    const aura = g.zones.hand.map(iid => g.cards[iid]).filter(c => G.isAura(c) && /^enchant creature$/im.test(oracleText(c, defOf))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!aura || !host || host.zone !== 'battlefield') return;
    G.move(g, aura.iid, 'battlefield', { put: true });
    G.attach(g, aura.iid, host.iid, attachBonus(oracleText(aura, defOf)));
  }, (m, ctx) => !!ctx.self],
  [/^equipped creature phases out$/i, (g, m, ctx) => { const c = ctx.self && g.cards[ctx.self.attachedTo]; if (c) { c.phasedOut = true; delete c.attacking; } }, (m, ctx) => !!ctx.self],
  [/^roll a d20 plus your hand$/i, (g, m, ctx) => { const r = rollDice(g, 1, 20, nameOfSrc(ctx), ctx)[0] + g.zones.hand.length; ctx.roll = r; rollTable(g, r, ctx); }],
  [/^draw x cards$/i, (g, m, ctx) => { const n = (ctx.self && ctx.self.xValue) || 0; if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }], // Diviner's Portent's rows: the spell's X
  [/^scry x$/i, (g, m, ctx) => { const n = (ctx.self && ctx.self.xValue) || 0; if (n) runEffect(g, `scry ${n}`, ctx); }],
  [/^song of inspiration$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const two = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => !G.isLand(c) && PERM_TYPES.some(k => isA(c, k))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).slice(0, 2);
    const mv = two.reduce((k, c) => k + cmcOfInst(c, defOf), 0);
    const r = rollDice(g, 1, 20, nameOfSrc(ctx), ctx)[0] + mv;
    two.forEach(c => G.move(g, c.iid, 'hand'));
    if (r >= 15 && mv) runEffect(g, `you gain ${mv} life`, ctx);
  }],
  [/^return those cards to your hand$|^you gain life equal to their total mana value$/i, () => {}], // (song of inspiration does them)
  [/^counters for your next spell this turn$/i, g => { g.avalancheTurn = g.turn; }],
  [/^monstrosity by a d(\d+)$/i, (g, m, ctx) => { const r = rollDice(g, 1, Number(m[1]), nameOfSrc(ctx), ctx)[0]; runEffect(g, `monstrosity ${r}`, ctx); }],
  [/^this becomes a flying (\w+) sized by a d(\d+)$/i, (g, m, ctx) => { const r = rollDice(g, 1, Number(m[2]), nameOfSrc(ctx), ctx)[0]; if (ctx.self) ctx.self.becomes = { pt: `${r}/${r}`, types: [m[1].toLowerCase(), 'artifact'], kw: ['flying'], turn: g.turn }; }, (m, ctx) => !!ctx.self],
  [/^investigate (twice|three times|(\w+) times)$/i, (g, m, ctx) => { const n = /twice/i.test(m[1]) ? 2 : toNumber(m[2] || 'three') || 3; for (let i = 0; i < n; i++) runEffect(g, 'investigate', ctx); }],
  [/^investigate for your goaded creatures, ungoading them$/i, (g, m, ctx) => { const list = creatures(g, c => c.goad); list.forEach(() => runEffect(g, 'investigate', ctx)); list.forEach(c => { delete c.goad; }); }],
  [/^your other clues are (\d+)\/(\d+) (\w+) creatures this turn$/i, (g, m, ctx) => { permanents(g).filter(c => c !== ctx.self && isA(c, 'clue')).forEach(c => { c.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase()], kw: [], turn: g.turn }; }); }],
  [/^parley for clues$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const n = [g, o].filter(t => t && t.zones && t.zones.library.length).filter(t => !G.isLand(t.cards[t.zones.library[0]])).length;
    for (let i = 0; i < n; i++) runEffect(g, 'investigate', ctx);
    G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
    if (o && o.zones) G.drawCards(o, 1, isOpps(gameOf(g, ctx) || g, o));
  }],
  [/^keep your lands as they are$/i, () => {}],
  [/^this creature plus your (\w+?)s get your hand size this turn$/i, (g, m, ctx) => { const n = g.zones.hand.length; creatures(g, c => c === ctx.self || isA(c, m[1])).forEach(c => pumpBy(c, n, n)); }],
  [/^your best noncreature artifact becomes a (\d+)\/(\d+) creature$/i, (g, m, ctx) => { const c = permanents(g).filter(x => isA(x, 'artifact') && !G.isCreature(x)).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) c.becomes = { pt: `${m[1]}/${m[2]}`, types: ['construct'], kw: [], forever: true }; }],
  [/^pay \{(\d+)\} sacrificing a token to (create .+)$/i, (g, m, ctx) => {
    const cost = `{${m[1]}}`;
    const opp = isOpps(gameOf(g, ctx) || g, g);
    const tok = permanents(g).filter(c => c.token && !G.isCreature(c))[0] || creatures(g, c => c.token).sort((a, b) => worthOf(a, defOfCtx(ctx)) - worthOf(b, defOfCtx(ctx)))[0];
    if (!tok || !(opp ? affordable(g, cost, 0) : G.autoPay(JSON.parse(JSON.stringify(g)), cost))) return;
    if (opp) onOpp(gameOf(g, ctx), () => G.autoPay(g, cost)); else G.autoPay(g, cost);
    G.move(g, tok.iid, 'graveyard');
    runEffect(g, m[2], ctx);
  }],
  [/^the court sends away (x|\d+)$/i, (g, m, ctx) => {
    const n = Number(m[1]) || (ctx.self && ctx.self.xValue) || 0;
    const o = otherOf(g, ctx);
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const list = o ? creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, n) : [];
    list.forEach(c => { G.move(o, c.iid, c.token ? 'graveyard' : 'exile'); if (!c.token && game) atNextEnd(game, o, { fromExile: c.iid, tapped: true, why: nameOfSrc(ctx) }); });
    for (let i = 0; i < n; i++) runEffect(g, 'investigate', ctx);
  }],
  [/^a permanent from the opponent's top (x|\d+)$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const n = Number(m[1]) || 1;
    if (!o || !o.zones) return;
    const ids = o.zones.library.slice(0, n);
    const pick = ids.filter(iid => { const c = o.cards[iid]; return !G.isLand(c) && PERM_TYPES.some(k => isA(c, k)) && cmcOfInst(c, defOf) <= n; }).sort((a, b) => cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0];
    if (pick) { const c = takeCard(o, pick, g, 'exile', { quiet: true, defOf }); G.move(g, c.iid, 'battlefield', { put: true }); }
    G.shuffleArray(ids.filter(iid => iid !== pick)).forEach(iid => G.move(o, iid, 'library', { bottom: true }));
  }, (m, ctx) => !!ctx.other],
  [/^nissa peeks at the top card$/i, (g, m, ctx) => {
    const top = g.cards[g.zones.library[0]];
    const loyalty = ((ctx.self && ctx.self.counters) || {}).loyalty || 0;
    if (top && (G.isLand(top) || (G.isCreature(top) && cmcOfInst(top, defOfCtx(ctx)) <= loyalty))) G.move(g, top.iid, 'battlefield', { put: true });
  }],
  [/^two of your lands become (\d+)\/(\d+) flying hasty (\w+?)s$/i, (g, m, ctx) => { permanents(g).filter(c => G.isLand(c) && !G.isCreature(c)).slice(0, 2).forEach(c => { c.tapped = false; c.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase()], kw: ['flying', 'haste'], turn: g.turn }; }); }],
  [/^steal the top card of the opponent's library$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o && o.zones) stealTop(g, o, 1, { forever: true }); }, (m, ctx) => !!ctx.other],
  [/^nothing in a two-player game$/i, () => {}],
  [/^a permanent from your top x cards$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = (ctx.self && ctx.self.xValue) || 0;
    const ids = g.zones.library.slice(0, n);
    const pick = ids.filter(iid => { const c = g.cards[iid]; return !G.isLand(c) && PERM_TYPES.some(k => isA(c, k)) && cmcOfInst(c, defOf) <= n; }).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    if (pick) G.move(g, pick, 'battlefield', { put: true });
    G.shuffle(g);
  }],
  [/^its counters onto your best creature$/i, (g, m, ctx) => { const d = ctx.dead || ctx.self; const n = ((d && d.counters) || {})['+1/+1'] || 0; const c = creatures(g, x => x !== d).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (n && c) G.counter(g, c.iid, '+1/+1', n, { effect: true }); }],
  [/^(.+?) can't be blocked this turn$/i, (g, m, ctx) => { const me = ctx.self; if (me) me.pump = { pow: 0, tou: 0, ...me.pump, kw: [...new Set([...((me.pump && me.pump.kw) || []), 'unblockable'])] }; }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)], // Kumena
  [/^return (.+?) to its owner's hand$/i, (g, m, ctx) => { const me = ctx.self; if (me && me.zone === 'battlefield') G.move(g, me.iid, me.commander ? 'command' : 'hand'); }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)], // Wydwen
  [/^freeze the opponent's best creatures, one per mutation$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const n = mutations(g, ctx.self); (o ? creatures(o, c => !c.tapped).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, n) : []).forEach(c => { c.tapped = true; c.tappedFor = null; c.skipUntap = true; }); }, (m, ctx) => !!ctx.other],
  [/^drain by mutations$/i, (g, m, ctx) => { const n = mutations(g, ctx.self); if (!n) return; ctx.hitOpps(n); runEffect(g, `you gain ${n} life`, ctx); }, (m, ctx) => !!ctx.hitOpps],
  [/^permanents from the top by mutations$/i, (g, m, ctx) => {
    let n = mutations(g, ctx.self);
    const got = [];
    while (n > 0 && g.zones.library.length) { const iid = g.zones.library[0]; const c = g.cards[iid]; G.move(g, iid, 'exile'); if (PERM_TYPES.some(k => isA(c, k)) || G.isLand(c)) { got.push(c); n--; } }
    got.forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
  }],
  [/^return target creature card with mutate from your graveyard to your hand$/i, (g, m, ctx) => { const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && oracleLines(x, defOfCtx(ctx)).some(l => /^mutate\b/i.test(l))).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (c) G.move(g, c.iid, 'hand'); }],
  [/^the opponent's weakest creature card from its graveyard joins you$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && o.zones.graveyard.map(iid => o.cards[iid]).filter(x => G.isCreature(x)).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx)))[0]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); G.move(g, mine.iid, 'battlefield', { put: true }); }, (m, ctx) => !!ctx.other],
  [/^return each creature card exiled with this land to the battlefield under its owner's control$/i, (g, m, ctx) => { g.zones.exile.map(iid => g.cards[iid]).filter(c => G.isCreature(c) && c.exiledWith === (ctx.self && ctx.self.iid)).forEach(c => { delete c.exiledWith; G.move(g, c.iid, 'battlefield', { put: true }); }); }, (m, ctx) => !!ctx.self],
  [/^each (\w+) creature you control explores$/i, (g, m, ctx) => { creatures(g, c => isA(c, m[1])).forEach(c => runEffect(g, 'it explores', { ...ctx, self: c })); }],
  [/^a land from your hand, else draw a card$/i, (g, m, ctx) => { const c = g.zones.hand.map(iid => g.cards[iid]).find(x => G.isLand(x)); if (c) G.move(g, c.iid, 'battlefield', { put: true }); else G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^untap each permanent you control with a counter on it$/i, g => { permanents(g).filter(c => Object.values(c.counters || {}).some(v => v > 0)).forEach(c => { c.tapped = false; c.tappedFor = null; }); }],
  [/^if there are (\w+) or more permanent cards in your graveyard, copy this spell twice$/i, (g, m, ctx) => { const n = g.zones.graveyard.filter(iid => PERM_TYPES.some(k => isA(g.cards[iid], k)) || G.isLand(g.cards[iid])).length; if (n < toNumber(m[1])) return; for (let i = 0; i < 2; i++) runEffect(g, 'return target permanent card from your graveyard to your hand', ctx); }],
  [/^everyone wheels to seven$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => { [...t.zones.hand, ...t.zones.graveyard].forEach(iid => G.move(t, iid, 'library')); G.shuffle(t); G.drawCards(t, 7, isOpps(gameOf(g, ctx) || g, t)); }); }],
  [/^tap or untap target permanent$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && creatures(o, x => !x.tapped).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) { c.tapped = true; c.tappedFor = null; } }],
  [/^untap another target permanent$/i, (g, m, ctx) => { const c = permanents(g).filter(x => x !== ctx.self && x.tapped).sort((a, b) => G.isLand(b) - G.isLand(a))[0]; if (c) { c.tapped = false; c.tappedFor = null; } }],
  [/^your treasures are (\d+)\/(\d+) (\w+) (\w+?)s this turn$/i, (g, m, ctx) => { permanents(g).filter(c => isA(c, 'treasure')).forEach(c => { c.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase(), m[4].toLowerCase()], kw: [], turn: g.turn }; }); }],
  [/^the council exiles$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const list = o && o.zones ? permanents(o).filter(c => !G.isLand(c)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))) : [];
    // your vote: its best; its vote: its least (tied at one each, both go)
    [...new Set([list[0], list[list.length - 1]])].filter(Boolean).forEach(c => G.move(o, c.iid, c.commander ? 'command' : 'exile'));
  }, (m, ctx) => !!ctx.other],
  [/^misfortune telling$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const pool = [o, g].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] })));
    const x = pool.find(p => p.t !== g && G.isCreature(p.c)) || pool.find(p => G.isCreature(p.c)) || pool.find(p => p.t !== g) || pool[0];
    if (!x) return runEffect(g, 'you gain 3 life', ctx);
    G.move(x.t, x.c.iid, 'exile');
    if (G.isCreature(x.c)) runEffect(g, 'create a 2/2 black Rogue creature token', ctx);
    else if (G.isLand(x.c)) artifactTokens(g, ctx.self, 1, 'treasure');
    else runEffect(g, 'you gain 3 life', ctx);
  }],
  [/^exile it with a hit counter on it$/i, (g, m, ctx) => { const d = ctx.dead; const t = ctx.deadT || (d && lastTables.find(x => x && x.zones && x.cards[d.iid] === d)); if (!d || !t || d.token || !t.cards[d.iid] || t.cards[d.iid].zone !== 'graveyard') return; G.move(t, d.iid, 'exile'); G.counter(t, d.iid, 'hit', 1); }],
  [/^fame or fortune$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const c = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (c && worthOf(c, defOfCtx(ctx)) < 3) borrow(g, o, c, ctx); // fame: it gives up a weak creature
    else { G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); artifactTokens(g, ctx.self, 1, 'treasure'); } // fortune
  }],
  [/^your outlaws sharpen this turn$/i, g => { creatures(g, isOutlaw).forEach(c => { pumpBy(c, 1, 0); c.pump.lines = [...(c.pump.lines || []), '{T}: This creature deals damage equal to its power to target creature.']; }); }],
  [/^the dead creature's foe draws a card, gaining 2 life$/i, (g, m, ctx) => {
    const d = ctx.dead;
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const dt = ctx.deadT || (d && lastTables.find(x => x && x.zones && x.cards[d.iid] === d)) || g;
    const foe = otherTable(dt);
    if (!foe || !game) return;
    G.drawCards(foe, 1, foe !== game);
    addLife(game, foe === game ? 'you' : 'opp', 2);
  }],
  [/^your creatures draw every block this turn$/i, g => { creatures(g).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'lure'])] }; }); }],
  [/^cinderhorn fury$/i, (g, m, ctx) => {
    const a = activeTable(g, ctx);
    const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
    const me = ctx.self;
    if (!me || !game || a.attackedTurn === a.turn || (otherTable(a) || {}).attackedTurn === a.turn) return;
    G.counter(g, me.iid, 'fury', 1);
    damagePlayer(game, a === game ? 'you' : 'opp', (me.counters || {}).fury || 0, me.name, defOfCtx(ctx));
  }, (m, ctx) => !!ctx.self],
  [/^fling your best spare creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = creatures(g, x => x.owner && x.owner !== roleOf(g))[0] || creatures(g, x => !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (!c) return;
    const n = Math.max(0, stats(c, factsOf(c, defOf)).pow);
    G.move(g, c.iid, c.commander ? 'command' : 'graveyard');
    const o = otherOf(g, ctx);
    const foe = o && o.zones && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (foe && worthOf(foe, defOf) > n) applyTarget(gameOf(g, ctx) || g, o, foe, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g); else if (ctx.hitOpps) ctx.hitOpps(n, true);
  }],
  [/^polymorph the opponent's best creature with your worst$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const theirs = o && o.zones && creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    const mine = creatures(g).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    for (const [t, c] of [[o, theirs], [g, mine]]) {
      if (!t || !c) continue;
      G.move(t, c.iid, c.commander ? 'command' : 'exile');
      const k = t.zones.library.findIndex(iid => G.isCreature(t.cards[iid]));
      if (k >= 0) G.move(t, t.zones.library[k], 'battlefield', { put: true });
      G.shuffle(t);
    }
  }],
  [/^creatures can't block this turn$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] }; })); }],
  [/^three counters on your best creature, three on the opponent's weakest$/i, (g, m, ctx) => {
    const mine = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    const o = otherOf(g, ctx);
    const theirs = o && o.zones && creatures(o).sort((a, b) => worthOf(a, defOfCtx(ctx)) - worthOf(b, defOfCtx(ctx)))[0];
    if (mine) G.counter(g, mine.iid, '+1/+1', 3, { effect: true });
    if (theirs) G.counter(o, theirs.iid, '+1/+1', 3, { effect: true });
  }],
  [/^borrow the enchanted permanent this turn$/i, (g, m, ctx) => { const me = ctx.self; const o = otherOf(g, ctx) || otherTable(g); const c = me && me.enchanting && o && o.cards[me.enchanting.iid]; if (c && c.zone === 'battlefield') borrow(g, o, c, ctx); }, (m, ctx) => !!ctx.self],
  [/^everyone ramps two basics$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => { t.zones.library.map(iid => t.cards[iid]).filter(c => /\bbasic\b/i.test(c.typeLine || '') && G.isLand(c)).slice(0, 2).forEach(c => G.move(t, c.iid, 'battlefield', { put: true })); G.shuffle(t); }); }],
  [/^bribe the opponent's best creature$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && o.zones && creatures(o, x => !((x.counters || {}).bribery)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; G.counter(o, c.iid, 'bribery', 1); c.extraKw = [...new Set([...(c.extraKw || []), "can't attack", "can't block"])]; G.drawCards(o, 1, isOpps(gameOf(g, ctx) || g, o)); }, (m, ctx) => !!ctx.other],
  [/^the active player draws if your opponent lost life$/i, (g, m, ctx) => { const a = activeTable(g, ctx); const o = otherTable(g); if (o && (o.lostLife || 0) > 0) G.drawCards(a, 1, isOpps(gameOf(g, ctx) || g, a)); }],
  [/^an opponent gains control of it$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (ctx.self && o && o.zones && ctx.self.zone === 'battlefield') gainControl(g, ctx.self.iid, o, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self],
  [/^a token copy of this unless it is a token$/i, (g, m, ctx) => { const me = ctx.self; if (me && !me.token && me.zone === 'battlefield') G.copyAsToken(g, me.iid); }, (m, ctx) => !!ctx.self],
  [/^join forces for cards$/i, (g, m, ctx) => { const x = joinForces(g); if (!x) return; G.drawCards(g, x, isOpps(gameOf(g, ctx) || g, g)); const o = otherOf(g, ctx); if (o && o.zones) G.drawCards(o, x, isOpps(gameOf(g, ctx) || g, o)); }],
  [/^join forces for lands$/i, (g, m, ctx) => { const x = joinForces(g); if (!x) return; [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => { t.zones.library.map(iid => t.cards[iid]).filter(c => /\bbasic\b/i.test(c.typeLine || '') && G.isLand(c)).slice(0, x).forEach(c => { G.move(t, c.iid, 'battlefield', { put: true }); c.tapped = true; }); G.shuffle(t); }); }],
  [/^swap life totals if it helps$/i, (g, m, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!game) return; const mine = g === game ? 'life' : 'oppLife'; const theirs = g === game ? 'oppLife' : 'life'; if (game[theirs] > game[mine]) [game[mine], game[theirs]] = [game[theirs], game[mine]]; }],
  [/^untap all creatures$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t).forEach(c => { c.tapped = false; c.tappedFor = null; })); }],
  [/^blocks draw you cards this turn$/i, g => { g.draughtTurn = g.turn; }],
  [/^the opponent mills its graveyard's size$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o && o.zones && o.zones.graveyard.length) G.mill(o, o.zones.graveyard.length); }, (m, ctx) => !!ctx.other],
  [/^the oath of druids$/i, (g, m, ctx) => {
    const a = activeTable(g, ctx);
    const o = otherTable(a);
    if (!o || creatures(o).length <= creatures(a).length) return;
    const k = a.zones.library.findIndex(iid => G.isCreature(a.cards[iid]));
    if (k < 0) return;
    const hit = a.zones.library[k];
    a.zones.library.slice(0, k).forEach(iid => G.move(a, iid, 'graveyard'));
    G.move(a, hit, 'battlefield', { put: true });
  }],
  [/^desolation$/i, (g, m, ctx) => { const me = ctx.self; const defOf = defOfCtx(ctx); [g, ...(me && me.kicked ? [otherOf(g, ctx)] : [])].filter(t => t && t.zones).forEach(t => creatures(t, c => c !== me && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'))); }],
  [/^target opponent creates (.+ tokens?(?: with .+)?)$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); if (o && o.zones) runEffect(o, `create ${m[1]}`, { self: { name: nameOfSrc(ctx) }, defOf: defOfCtx(ctx), other: g }); }],
  [/^creatures without flying your opponents control can't block this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); (o && o.zones ? creatures(o, c => !stats(c, factsOf(c, defOfCtx(ctx))).kw.has('flying')) : []).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] }; }); }],
  [/^damage for your (\w+?)s to each non-\1 creature$/i, (g, m, ctx) => { const n = creatures(g, c => isA(c, m[1])).length; if (n) damageEach(g, ctx, n, c => !isA(c, m[1]), { what: `non-${m[1]} creature` }); }],
  [/^counters on this for the newcomer's power$/i, (g, m, ctx) => { const c = ctx.entered; const n = c ? Math.max(0, stats(c, factsOf(c, defOfCtx(ctx))).pow) : 0; if (n && ctx.self) G.counter(g, ctx.self.iid, '+1/+1', n, { effect: true }); }, (m, ctx) => !!ctx.self],
  [/^the revealed creature's mana value in damage to the opponent's creatures$/i, (g, m, ctx) => {
    const n = Math.max(0, ...g.zones.hand.map(iid => g.cards[iid]).filter(c => G.isCreature(c)).map(c => cmcOfInst(c, defOfCtx(ctx))));
    const o = otherOf(g, ctx);
    if (n && o) damageEach(g, ctx, n, () => true, { only: o, what: 'creature the opponent controls' });
  }],
  [/^(\d+) damage to each of (x|\d+) targets$/i, (g, m, ctx) => {
    const k = Number(m[1]);
    let n = Number(m[2]) || (ctx.self && ctx.self.xValue) || 0;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const foes = o && o.zones ? creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= k).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)) : [];
    if (n && ctx.hitOpps) { ctx.hitOpps(k, true); n--; }
    foes.slice(0, n).forEach(c => applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n: k, what: 'creature' }, nameOfSrc(ctx), defOf, g));
  }],
  [/^orim's thunder$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && o.zones && permanents(o).filter(x => isA(x, 'artifact') || isA(x, 'enchantment')).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return;
    const n = cmcOfInst(c, defOf);
    G.move(o, c.iid, c.commander ? 'command' : 'graveyard');
    if (!(ctx.self && ctx.self.kicked) || !n) return;
    const foe = creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (foe) applyTarget(gameOf(g, ctx) || g, o, foe, { action: 'damage', n, what: 'creature' }, nameOfSrc(ctx), defOf, g);
  }],
  [/^the active player makes a (\d+)\/(\d+) (.+)$/i, (g, m, ctx) => {
    const a = activeTable(g, ctx);
    const tok = G.createToken(a, { id: m[3], name: m[3], typeLine: 'Token Creature — Elemental', custom: true, pt: `${m[1]}/${m[2]}`, text: 'Trample, haste\nAt the beginning of the end step, sacrifice this token.' }, { quiet: true });
    if (tok) tok.tokenColors = ['R'];
  }],
  [/^your spare \+1\/\+1 counters onto this creature$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    if (!me) return;
    let got = 0;
    for (const c of permanents(g).filter(x => x !== me && ((x.counters || {})['+1/+1'] || 0) > 0)) {
      const keep = G.isCreature(c) ? Math.max(0, 1 - (stats(c, factsOf(c, defOf)).tou - c.counters['+1/+1'])) : 0;
      const k = c.counters['+1/+1'] - keep;
      if (k > 0) { G.counter(g, c.iid, '+1/+1', -k); got += k; }
    }
    if (got) G.counter(g, me.iid, '+1/+1', got, { effect: true });
  }, (m, ctx) => !!ctx.self],
  // ---- Paradox Power, Masters of Evil, Timey-Wimey (settleNear) ----
  [/^time travel$/i, (g, m, ctx) => timeTravel(g, ctx)],
  [/^suspend the next nonland card with mana value (\d+) or more with (\d+) time counters$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const k = g.zones.library.findIndex(iid => !G.isLand(g.cards[iid]) && cmcOfInst(g.cards[iid], defOf) >= Number(m[1]));
    const shown = k < 0 ? g.zones.library.slice() : g.zones.library.slice(0, k);
    const hit = k < 0 ? null : g.cards[g.zones.library[k]];
    if (hit) { G.move(g, hit.iid, 'exile'); hit.counters = { ...(hit.counters || {}), time: Number(m[2]) }; hit.suspended = true; }
    G.shuffleArray(shown).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
  }],
  // Clockspinning: a time counter off your soonest suspended card, else another counter on your creature with the most
  [/^spin a counter$/i, (g, m, ctx) => {
    const sus = g.zones.exile.map(iid => g.cards[iid]).filter(c => c.suspended && ((c.counters || {}).time || 0) > 0).sort((a, b) => a.counters.time - b.counters.time)[0];
    if (sus) { G.counter(g, sus.iid, 'time', -1); timeRemoved(gameOf(g, ctx), g, sus, defOfCtx(ctx), ctx); if (!sus.counters.time) timeTravelCast(g, sus, ctx); return; }
    const c = permanents(g).filter(x => ((x.counters || {})['+1/+1'] || 0) > 0).sort((a, b) => b.counters['+1/+1'] - a.counters['+1/+1'])[0];
    if (c) G.counter(g, c.iid, '+1/+1', 1, { effect: true });
  }],
  [/^what dies this way is exiled$/i, () => {}], // (read as dying normally: the damage is already done)
  // Cult of Skaro: "choose one at random —" and its bullet lines
  [/^choose one at random$/i, (g, m, ctx) => {
    const modes = oracleLines(ctx.self, defOfCtx(ctx)).filter(l => /^•/.test(l)).map(l => l.replace(/^•\s*/, '').replace(/^[A-Z][A-Za-z'’ -]{1,40}? — /, ''));
    if (!modes.length) return;
    const mode = modes[G.randomInt(modes.length)];
    G.log(g, `${ctx.self.name}: at random, "${mode}".`);
    const left = runEffect(g, mode, ctx);
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }, (m, ctx) => !!ctx.self],
  [/^untap your creatures with counters$/i, g => { creatures(g, c => Object.values(c.counters || {}).some(v => v > 0)).forEach(c => { c.tapped = false; c.tappedFor = null; }); }],
  [/^create a nonlegendary token copy of this$/i, (g, m, ctx) => { const me = ctx.self; if (!me || !g.cards[me.iid]) return; const tok = G.copyAsToken(g, me.iid); if (tok) tok.typeLine = String(tok.typeLine || '').replace(/\blegendary\s+/i, ''); }, (m, ctx) => !!ctx.self],
  [/^add \{([WUBRGC])\} for each counter on this$/i, (g, m, ctx) => { const n = Object.values((ctx.self && ctx.self.counters) || {}).reduce((k, v) => k + Math.max(0, v), 0); g.mana[m[1]] = (g.mana[m[1]] || 0) + n; }, (m, ctx) => !!ctx.self],
  [/^the opponent's creatures are (\d+)\/(\d+) until end of turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o) creatures(o).forEach(c => { c.becomes = { pt: `${m[1]}/${m[2]}`, types: [], kw: [], turn: g.turn }; }); }],
  [/^the next nonland card of your library, cast free if it costs no more than this creature's power$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const k = g.zones.library.findIndex(iid => !G.isLand(g.cards[iid]));
    const shown = k < 0 ? g.zones.library.slice() : g.zones.library.slice(0, k + 1);
    const hit = k < 0 ? null : g.cards[g.zones.library[k]];
    const p = ctx.self ? stats(ctx.self, factsOf(ctx.self, defOf)).pow : 0;
    const cast = hit && cmcOfInst(hit, defOf) <= p;
    G.shuffleArray(shown.filter(iid => !(cast && iid === hit.iid))).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (cast) castFree(g, hit, ctx, defOf);
  }],
  [/^.+? deals the paradox damage to the opponent and its creatures$/i, (g, m, ctx) => {
    const n = 1 + countOf(g, "spells you've cast this turn from anywhere other than your hand", ctx.self, ctx);
    const o = otherOf(g, ctx);
    if (o) damageEach(g, ctx, n, () => true, { only: o, what: 'creature the opponent controls' });
    ctx.hitOpps(n, true);
  }, (m, ctx) => !!ctx.hitOpps],
  [/^your humans gain indestructible until your next turn$/i, g => { creatures(g, c => isA(c, 'human')).forEach(c => { c.untilNextKw = [...new Set([...(c.untilNextKw || []), 'indestructible'])]; }); }],
  [/^this card is exiled foretold$/i, (g, m, ctx) => { const me = ctx.self; if (!me || me.zone !== 'battlefield') return; G.move(g, me.iid, 'exile'); me.foretold = true; me.foretoldTurn = g.turn; }, (m, ctx) => !!ctx.self],
  [/^a human of yours and an artifact for an? (\w+) from your library onto the battlefield$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const h = creatures(g, c => isA(c, 'human')).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    const a = permanents(g).filter(c => isA(c, 'artifact')).sort((x, y) => worthOf(x, defOf) - worthOf(y, defOf))[0];
    const d = g.zones.library.map(iid => g.cards[iid]).filter(c => isA(c, m[1])).sort((x, y) => cmcOfInst(y, defOf) - cmcOfInst(x, defOf))[0];
    if (!h || !a || !d || h === a) return;
    G.move(g, h.iid, 'exile');
    G.move(g, a.iid, 'exile');
    G.move(g, d.iid, 'battlefield', { put: true });
    G.shuffle(g);
  }],
  [/^fight a creature of a random player$/i, (g, m, ctx) => {
    const me = ctx.self;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!me || me.zone !== 'battlefield') return;
    const t = o && G.random() < 0.5 ? o : g;
    const p = Math.max(0, stats(me, factsOf(me, defOf)).pow);
    const foe = t === g ? creatures(g, c => c !== me).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]
      : (creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= p).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0] || creatures(o)[0]);
    if (!foe) return;
    fightOn(gameOf(g, ctx) || g, g, me, t, foe, defOf);
    if (oracleLines(me, defOf).some(l => NEAR.STRAX_GROW.test(l)) && me.zone === 'battlefield') G.counter(g, me.iid, '+1/+1', 1, { effect: true });
  }, (m, ctx) => !!ctx.self],
  [/^a clue for flashback on your best instant or sorcery card$/i, (g, m, ctx) => { const c = permanents(g).find(x => x.token && isA(x, 'clue')); if (!c) return; G.move(g, c.iid, 'graveyard'); runEffect(g, 'your best instant or sorcery card in your graveyard gains flashback until end of turn', ctx); }],
  [/^seven cards if the opponent is dead, else this saga exiled to cast again$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const theirs = game ? lifeOf(game, isOpps(game, g) ? 'you' : 'opp') : 1;
    if (theirs <= 0) return void G.drawCards(g, 7, isOpps(game || g, g));
    const me = ctx.self;
    if (me && g.cards[me.iid]) { G.move(g, me.iid, 'exile'); me.playable = { turn: g.turn }; }
  }],
  [/^your two best creatures for a last night together$/i, (g, m, ctx) => {
    const two = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, 2);
    two.forEach(c => { c.tapped = false; c.tappedFor = null; G.counter(g, c.iid, '+1/+1', 2, { effect: true }); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'vigilance', 'indestructible', 'haste'])] }; });
    extraCombat(g);
  }],
  [/^the diary casts one of its cards at random if it holds four$/i, (g, m, ctx) => {
    const me = ctx.self;
    const pool = lastTables.filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c.diaryOf === me.iid);
    if (pool.length < 4) return;
    const x = pool[Math.floor(G.random() * pool.length)];
    delete x.c.diaryOf;
    const c = x.t === g ? x.c : takeCard(x.t, x.c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) });
    castFree(g, c, ctx, defOfCtx(ctx));
  }, (m, ctx) => !!ctx.self],
  [/^your best legendary creature card is castable from your graveyard this turn, three others exiled$/i, (g, m, ctx) => {
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => G.isCreature(x) && /\blegendary\b/i.test(x.typeLine || '')).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0];
    if (!c || g.zones.graveyard.length < 4) return;
    g.zones.graveyard.filter(iid => iid !== c.iid).slice(0, 3).forEach(iid => G.move(g, iid, 'exile'));
    c.graveOkTurn = g.turn;
  }],
  [/^mana for the opponent's islands once a turn$/i, (g, m, ctx) => {
    if (ctx.self && ctx.self.carpetTurn === g.turn) return;
    if (ctx.self) ctx.self.carpetTurn = g.turn;
    const o = otherOf(g, ctx);
    const n = o ? permanents(o).filter(c => isA(c, 'island')).length : 0;
    const k = neededColor(g);
    if (n) g.mana[k] = (g.mana[k] || 0) + n;
  }],
  [/^the opponent loots$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o) return; const c = o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx)))[0]; if (c) G.move(o, c.iid, 'graveyard'); G.drawCards(o, 1, true); }, (m, ctx) => !!ctx.other],
  [/^trade your whole hand for new cards$/i, (g, m, ctx) => { const n = g.zones.hand.length; [...g.zones.hand].forEach(iid => { G.move(g, iid, 'graveyard'); discardWatch(g, g.cards[iid], defOfCtx(ctx), gameOf(g, ctx)); }); G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); }],
  [/^if it was in combat, exile it and investigate$/i, (g, m, ctx) => { const d = ctx.dead; if (!d || !(d.attacking || d.blocking)) return; const t = ctx.deadT || g; if (t.cards[d.iid] && t.cards[d.iid].zone === 'graveyard') G.move(t, d.iid, 'exile'); runEffect(g, 'investigate', ctx); }],
  [/^truth or consequences$/i, (g, m, ctx) => {
    const extra = villainTimes(g, defOfCtx(ctx)) - 1; // The Valeyard: an extra vote (consequences)
    G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); // the opponent votes truth
    ctx.hitOpps(3 * (1 + extra), true); // you vote consequences
  }, (m, ctx) => !!ctx.hitOpps],
  [/^your next spell this turn has cascade$/i, g => { g.cascadeNext = { turn: g.turn, any: true }; }],
  [/^shuffle the opponent's best creature into its library$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) { G.move(o, c.iid, c.commander ? 'command' : 'library'); G.shuffle(o); } }, (m, ctx) => !!ctx.other],
  [/^the opponent chooses between your draw and its discard if it lost 3 life$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o || !((o.lostLife || 0) >= 3)) return;
    for (let i = 0; i < villainTimes(g, defOfCtx(ctx)); i++) { const c = o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOfCtx(ctx)) - cmcOfInst(b, defOfCtx(ctx)))[0]; if (c && o.zones.hand.length > 2) G.move(o, c.iid, 'graveyard'); else G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }
  }, (m, ctx) => !!ctx.other],
  [/^the creature that died joins you as a tapped cyberman$/i, (g, m, ctx) => {
    const d = ctx.dead;
    const t = ctx.deadT || (d && lastTables.find(x => x && x.zones && x.cards[d.iid] === d));
    if (!d || !t || !t.cards[d.iid] || t.cards[d.iid].zone !== 'graveyard' || d.token || isA(d, 'artifact')) return;
    const c = t === g ? d : takeCard(t, d.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) });
    G.move(g, c.iid, 'battlefield', { put: true });
    cybermanize(g, c);
    c.tapped = true;
  }],
  [/^the opponent chooses between your artifact creatures pinging it and your draw$/i, (g, m, ctx) => {
    const n = creatures(g, c => isA(c, 'artifact')).length;
    for (let i = 0; i < villainTimes(g, defOfCtx(ctx)); i++) { if (n >= 2) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); else if (n) ctx.hitOpps(n, true); else G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); }
  }, (m, ctx) => !!ctx.hitOpps],
  [/^the opponent's best creature becomes a copy of this creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const me = ctx.self;
    const c = o && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!c || !me) return;
    c.original = c.original || { id: c.id, name: c.name, typeLine: c.typeLine, bot: c.bot, copiedName: null };
    c.id = me.id; c.name = me.name; c.typeLine = front(me.typeLine);
    c.bot = facts(defOfCtx(ctx)(me.id) || { typeLine: c.typeLine });
    G.counter(o, c.iid, 'flood', 1);
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  [/^the opponent's best creature becomes a cyberman$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) cybermanize(o, c); }, (m, ctx) => !!ctx.other],
  [/^the opponent's four best creatures face the family$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const list = o ? creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx))).slice(0, 4) : [];
    list.forEach(c => { c.becomes = { pt: '1/1', types: ['human'], kw: [], forever: true, loseAll: true }; c.tokenColors = ['W']; }); // it takes the 1/1 (less than a copy for you)
  }, (m, ctx) => !!ctx.other],
  [/^an exiled card of the opponent's to the bottom of its library for 3 life$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const iid = o && o.zones.exile.find(i => !o.cards[i].faceDown); if (!iid) return; G.move(o, iid, 'library', { bottom: true }); runEffect(g, 'you gain 3 life', ctx); }, (m, ctx) => !!ctx.other],
  [/^the toymaker's guessing game$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me) return;
    const left = [1, 2, 3, 4, 5].filter(n => !(me.toyUsed || []).includes(n));
    if (!left.length) return;
    const mine = left[Math.floor(G.random() * left.length)];
    me.toyUsed = [...(me.toyUsed || []), mine];
    const guess = left[Math.floor(G.random() * left.length)];
    G.log(g, `${me.name}: chose ${mine}, the opponent guessed ${guess}.`);
    if (guess !== mine) { ctx.hitOpps(guess); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); } else { G.move(g, me.iid, 'graveyard'); }
  }, (m, ctx) => !!ctx.self && !!ctx.hitOpps],
  [/^keep vislor$/i, () => {}],
  [/^the opponent chooses between the daleks and everyone else$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return;
    const daleks = creatures(g, c => isA(c, 'dalek'));
    const pow = daleks.reduce((k, c) => k + Math.max(0, stats(c, factsOf(c, defOf)).pow), 0);
    const theirs = creatures(o, c => !isA(c, 'dalek')).reduce((k, c) => k + worthOf(c, defOf), 0);
    if (pow < theirs) { [g, o].forEach(t => creatures(t, c => isA(c, 'dalek')).forEach(c => G.move(t, c.iid, 'graveyard'))); ctx.hitOpps(pow, true); }
    else [g, o].forEach(t => creatures(t, c => !isA(c, 'dalek') && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard')));
  }, (m, ctx) => !!ctx.hitOpps],
  [/^shuffle the opponent's best creature away for 5 life or another creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const list = o ? creatures(o).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)) : [];
    if (!list.length) return;
    G.move(o, list[0].iid, list[0].commander ? 'command' : 'library');
    for (let i = 0; i < villainTimes(g, defOf); i++) { const next = creatures(o).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (next && worthOf(next, defOf) < 5) G.move(o, next.iid, next.commander ? 'command' : 'library'); else ctx.hitOpps(5); }
    G.shuffle(o);
  }, (m, ctx) => !!ctx.other && !!ctx.hitOpps],
  [/^the opponent mills two cards into exile with this$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o) return; G.mill(o, 2); o.zones.graveyard.slice().forEach(iid => { G.move(o, iid, 'exile'); o.cards[iid].exiledWith = ctx.self && ctx.self.iid; }); }, (m, ctx) => !!ctx.other],
  [/^the creature cards exiled with this join you as cybermen$/i, (g, m, ctx) => {
    const me = ctx.self;
    for (const t of lastTables.filter(x => x && x.zones)) for (const c of t.zones.exile.map(iid => t.cards[iid]).filter(c => c.exiledWith === (me && me.iid) && G.isCreature(c))) {
      const mine = t === g ? c : takeCard(t, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) });
      G.move(g, mine.iid, 'battlefield', { put: true });
      cybermanize(g, mine);
    }
  }, (m, ctx) => !!ctx.self],
  [/^.+? deals (\d+) damage to each non-artifact creature$/i, (g, m, ctx) => { damageEach(g, ctx, Number(m[1]), c => !isA(c, 'artifact'), { what: 'nonartifact creature' }); }],
  [/^.+? deals (\d+) damage to each player$/i, (g, m, ctx) => { const n = Number(m[1]); runEffect(g, `you lose ${n} life`, ctx); if (ctx.hitOpps) ctx.hitOpps(n, true); }],
  [/^the opponent chooses between giving you a spell and the mara's damage$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return;
    const four = o.zones.library.slice(0, 4).reduce((k, iid) => k + cmcOfInst(o.cards[iid], defOf), 0);
    const k = o.zones.library.findIndex(iid => !G.isLand(o.cards[iid]));
    const spell = k >= 0 ? o.cards[o.zones.library[k]] : null;
    if (spell && four > 2 * cmcOfInst(spell, defOf)) { o.zones.library.slice(0, k).forEach(iid => G.move(o, iid, 'exile')); castFree(g, takeCard(o, spell.iid, g, 'exile', { quiet: true, defOf }), ctx, defOf); }
    else { o.zones.library.slice(0, 4).forEach(iid => G.move(o, iid, 'exile')); ctx.hitOpps(four, true); }
  }, (m, ctx) => !!ctx.other && !!ctx.hitOpps],
  [/^goad every creature named like the opponent's best$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const best = o && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!best || !ctx.self) return;
    ctx.self.namesChosen = [...new Set([...(ctx.self.namesChosen || []), best.name])];
    [g, o].forEach(t => creatures(t, c => ctx.self.namesChosen.includes(c.name)).forEach(c => goad(g, c)));
  }, (m, ctx) => !!ctx.other],
  [/^the opponent's best creature no stronger than this one gains skulk and is goaded$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const p = ctx.self ? stats(ctx.self, factsOf(ctx.self, defOf)).pow : 0;
    const c = o && creatures(o, x => stats(x, factsOf(x, defOf)).pow <= p).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return;
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'skulk'])] };
    goad(g, c);
  }, (m, ctx) => !!ctx.other],
  [/^exile the top card of your library to play while exiled$/i, g => { const top = g.zones.library[0]; if (top) { G.move(g, top, 'exile'); g.cards[top].playable = { forever: true }; } }],
  [/^the opponent chooses between 4 life and a copy of the creature that died$/i, (g, m, ctx) => {
    const d = ctx.dead;
    const defOf = defOfCtx(ctx);
    const t = ctx.deadT || g;
    if (!d || !t.cards[d.iid]) return;
    G.move(t, d.iid, 'exile');
    for (let i = 0; i < villainTimes(g, defOf); i++) { if (worthOf(d, defOf) > 4) ctx.hitOpps(4); else G.createToken(g, { id: d.id, name: d.name, typeLine: d.typeLine }, { quiet: true }); }
  }, (m, ctx) => !!ctx.hitOpps],
  [/^this creature hides until end of turn$/i, () => {}],
  [/^mark your best other creature$/i, (g, m, ctx) => {
    const host = creatures(g, c => c !== ctx.self).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!host) return;
    const tok = G.createToken(g, { id: 'Mark of the Rani', name: 'Mark of the Rani', typeLine: 'Token Enchantment — Aura', custom: true, pt: '', text: 'Enchant creature\nEnchanted creature gets +2/+2 and is goaded.' }, { quiet: true });
    tok.tokenColors = ['R'];
    G.attach(g, tok.iid, host.iid, attachBonus(oracleText(tok, defOfCtx(ctx))));
  }],
  [/^the opponent chooses between a smaller hand and damage for its hand$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o) return;
    for (let i = 0; i < villainTimes(g, defOfCtx(ctx)); i++) {
      const h = o.zones.hand.length;
      if (h >= 4) { [...o.zones.hand].forEach(iid => G.move(o, iid, 'graveyard')); G.drawCards(o, Math.max(0, h - 1), true); } else if (h) ctx.hitOpps(h, true);
    }
  }, (m, ctx) => !!ctx.other && !!ctx.hitOpps],
  [/^the opponent mills (\d+|x) cards, its creature cards joining you as cybermen$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const x = Number(m[1]) || (ctx.self && ctx.self.xValue) || 0;
    if (!o || !x) return;
    G.mill(o, x);
    (o.lastMilled || []).filter(iid => o.cards[iid] && o.cards[iid].zone === 'graveyard' && G.isCreature(o.cards[iid])).forEach(iid => { const c = takeCard(o, iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); G.move(g, c.iid, 'battlefield', { put: true }); cybermanize(g, c); });
  }, (m, ctx) => !!ctx.other],
  [/^a random cult of skaro mode$/i, (g, m, ctx) => {
    const k = Math.floor(G.random() * 4);
    if (k === 0) creatures(g, c => isA(c, 'artifact')).forEach(c => G.counter(g, c.iid, '+1/+1', 1, { effect: true }));
    else if (k === 1) G.drawCards(g, 2, isOpps(gameOf(g, ctx) || g, g));
    else if (k === 2) runEffect(g, 'create a 3/3 black Dalek artifact creature token with menace', ctx);
    else ctx.hitOpps(4);
    G.log(g, `${nameOfSrc(ctx)}: ${['Thay', 'Caan', 'Sec', 'Jast'][k]}.`);
  }, (m, ctx) => !!ctx.hitOpps],
  [/^the opponent chooses between a creature and your dalek$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    for (let i = 0; i < villainTimes(g, defOf); i++) {
      const c = o && creatures(o, x => !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
      if (c && worthOf(c, defOf) <= 3) { G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); sacrificed(gameOf(g, ctx) || g, o, c, defOf, null); }
      else runEffect(g, 'create a 3/3 black Dalek artifact creature token with menace', ctx);
    }
  }],
  [/^exile your best creature with a takeover counter$/i, (g, m, ctx) => { const c = creatures(g, x => x !== ctx.self && !x.commander && oracleLines(x, defOfCtx(ctx)).some(l => /^when(?:ever)? .+? enters/i.test(l))).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(g, c.iid, 'exile'); G.counter(g, c.iid, 'takeover', 1); }],
  [/^the top two cards of the opponent's library join you as cybermen$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (!o) return; o.zones.library.slice(0, 2).forEach(iid => { const c = takeCard(o, iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); G.move(g, c.iid, 'battlefield', { put: true }); cybermanize(g, c); }); }, (m, ctx) => !!ctx.other],
  [/^the opponent loses its lost life again$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const n = (o && o.lostLife) || 0; if (n) ctx.hitOpps(n); }, (m, ctx) => !!ctx.hitOpps],
  [/^tap and stun the opponent's best creature, becoming a copy of it this turn$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const me = ctx.self;
    const c = o && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!c || !me) return;
    c.tapped = true; c.tappedFor = null;
    G.counter(o, c.iid, 'stun', 1);
    me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null };
    me.id = c.id; me.name = c.name; me.typeLine = front(c.typeLine);
    me.copyUntil = g.turn;
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  [/^no blink$/i, () => {}],
  [/^the opponent's best untapped creature is goaded and can't block this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && creatures(o, x => !x.tapped).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; goad(g, c); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] }; }, (m, ctx) => !!ctx.other],
  [/^the opponent chooses between three discards and your free spell$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return;
    for (let i = 0; i < villainTimes(g, defOf); i++) {
      if (o.zones.hand.length >= 4) o.zones.hand.map(iid => o.cards[iid]).sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf)).slice(0, 3).forEach(c => G.move(o, c.iid, 'graveyard'));
      else { const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => !G.isLand(x)).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) castFree(g, c, ctx, defOf); }
    }
  }, (m, ctx) => !!ctx.other],
  [/^the opponent chooses between a creature and lending you one$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    for (let i = 0; i < villainTimes(g, defOf); i++) { const c = o && creatures(o, x => !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0]; if (c) { G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); sacrificed(gameOf(g, ctx) || g, o, c, defOf, null); } }
  }, (m, ctx) => !!ctx.other],
  [/^time counters on this for your time$/i, (g, m, ctx) => {
    const me = ctx.self;
    if (!me) return;
    const n = g.zones.exile.filter(iid => g.cards[iid].suspended).length + permanents(g).filter(c => c !== me && ((c.counters || {}).time || 0) > 0).length;
    if (n) G.counter(g, me.iid, 'time', n, { effect: true });
  }, (m, ctx) => !!ctx.self],
  [/^a permanent with mana value (\d+) or less from the top cards by time counters$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = ((ctx.self && ctx.self.counters) || {}).time || 0;
    const ids = g.zones.library.slice(0, x);
    const pick = ids.filter(iid => { const c = g.cards[iid]; return !G.isLand(c) && PERM_TYPES.some(k => isA(c, k)) && cmcOfInst(c, defOf) <= Number(m[1]); }).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    G.shuffleArray(ids.filter(iid => iid !== pick)).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (pick) G.move(g, pick, 'battlefield', { put: true });
  }],
  [/^everything comes to dust$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const by = ((ctx.self && ctx.self.convokedBy) || []).map(iid => g.cards[iid]).filter(Boolean);
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) permanents(t).filter(c => isA(c, 'artifact') || isA(c, 'enchantment') || (G.isCreature(c) && !by.some(b => sharesType(b, c)))).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'exile'));
  }],
  [/^the opponent's best nonland permanent is held in the pandorica$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const me = ctx.self;
    const c = o && permanents(o).filter(x => !G.isLand(x)).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!c || !me) return;
    c.tapped = false; c.tappedFor = null;
    c.phasedOut = true;
    c.heldBy = me.iid;
    c.heldSide = roleOf(g);
    me.noUntap = true; // it stays tapped while it holds one ("you may choose not to untap")
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  [/^suspend your costliest card from your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => !G.isLand(x) && cmcOfInst(x, defOf) >= 3).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return;
    G.move(g, c.iid, 'exile');
    c.counters = { ...(c.counters || {}), time: cmcOfInst(c, defOf) };
    c.suspended = true;
  }],
  [/^more aliens for the creature it emerged from$/i, (g, m, ctx) => {
    if (!(ctx.self && ctx.self.emerged)) return;
    const c = g.lastSacCard;
    const n = c ? Math.max(0, num((c.custom && c.custom.pt ? { toughness: c.custom.pt.split('/')[1] } : factsOf(c, defOfCtx(ctx))).toughness)) - 1 : 0;
    if (n > 0) runEffect(g, `create ${n} 2/2 white alien creature tokens`, ctx);
  }],
  [/^your hits time travel this turn$/i, g => { g.fireplaceTurn = g.turn; }],
  [/^this creature and your best other creature can't be blocked this turn$/i, (g, m, ctx) => { [ctx.self, creatures(g, c => c !== ctx.self).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]].filter(Boolean).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] }; }); }],
  [/^each other creature becomes a copy of your best creature until end of turn$/i, (g, m, ctx) => {
    const best = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!best) return;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t, c => c !== best).forEach(c => {
      c.original = c.original || { id: c.id, name: c.name, typeLine: c.typeLine, bot: c.bot, copiedName: null };
      c.id = best.id; c.name = best.name; c.typeLine = front(best.typeLine).replace(/\blegendary\s+/i, '');
      if (t !== g || c.bot) c.bot = facts(defOfCtx(ctx)(best.id) || { typeLine: c.typeLine });
      c.copyUntil = g.turn;
    });
  }],
  [/^a token copy of your best creature named (.+)$/i, (g, m, ctx) => { const c = creatures(g).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (!c) return; const tok = G.copyAsToken(g, c.iid); if (tok) { tok.name = m[1]; tok.typeLine = `Legendary ${String(tok.typeLine).replace(/\blegendary\s+/i, '')}`; } }],
  [/^remove (\d+) time counters from your soonest suspended card$/i, (g, m, ctx) => {
    const c = g.zones.exile.map(iid => g.cards[iid]).filter(x => x.suspended).sort((a, b) => ((a.counters || {}).time || 0) - ((b.counters || {}).time || 0))[0];
    if (!c) return;
    for (let i = 0; i < Number(m[1]) && ((c.counters || {}).time || 0) > 1; i++) { G.counter(g, c.iid, 'time', -1); timeRemoved(gameOf(g, ctx), g, c, defOfCtx(ctx), ctx); }
  }],
  [/^you may play those cards this turn, suspending the ones with suspend$/i, g => { (g.lastExiledIds || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'exile').forEach(c => { if (oracleLines(Object.assign({}, c, { faceDown: false }), lastDefOf).some(l => /^suspend \d+/i.test(l))) { c.counters = { ...(c.counters || {}), time: 4 }; c.suspended = true; } else c.playable = { turn: g.turn }; }); }],
  [/^the opponent's best creature can't block this turn$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const c = o && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] }; }, (m, ctx) => !!ctx.other],
  [/^.+? deals (\d+) damage to the opponent's best creature and those sharing its type$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const best = o && creatures(o).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0];
    if (!best) return;
    damageEach(g, ctx, Number(m[1]), c => c === best || sharesType(best, c), { what: `creature sharing a type with ${best.name}` });
  }, (m, ctx) => !!ctx.other],
  [/^suspend the top five cards of your library by mana value$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    g.zones.library.slice(0, 5).forEach(iid => { const c = g.cards[iid]; G.move(g, iid, 'exile'); if (!G.isLand(c)) { c.counters = { ...(c.counters || {}), time: Math.max(1, cmcOfInst(c, defOf)) }; c.suspended = true; } });
  }],
  [/^its time counters in damage, exiling what dies$/i, (g, m, ctx) => {
    const me = ctx.self;
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const n = ((me && me.counters) || {}).time || 0;
    if (!n) return;
    const c = o && creatures(o, x => stats(x, factsOf(x, defOf)).tou - (x.damageTaken || 0) <= n).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (c) { c.exileIfDies = true; applyTarget(gameOf(g, ctx) || g, o, c, { action: 'damage', n, what: 'creature' }, me.name, defOf, g); } else ctx.hitOpps(n, true);
  }, (m, ctx) => !!ctx.self && !!ctx.hitOpps],
  [/^exile your best other artifact until this leaves$/i, (g, m, ctx) => { const c = permanents(g).filter(x => x !== ctx.self && isA(x, 'artifact')).sort((a, b) => cmcOfInst(b, defOfCtx(ctx)) - cmcOfInst(a, defOfCtx(ctx)))[0]; if (!c) return; G.move(g, c.iid, 'exile'); c.exiledWith = ctx.self.iid; c.returnWhenGone = true; }, (m, ctx) => !!ctx.self],
  [/^cast your best suspend card from your hand for its suspend cost$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const opts = g.zones.hand.map(iid => g.cards[iid]).map(c => ({ c, m: oracleLines(c, defOf).map(l => /^suspend \d+\s*[—-]\s*((?:\{[^}]+\})+)/i.exec(l)).find(Boolean) })).filter(x => x.m);
    const pays = cost => (isOpps(gameOf(g, ctx) || g, g) ? affordable(g, cost, 0) : !!G.autoPay(JSON.parse(JSON.stringify(g)), cost));
    const best = opts.filter(x => pays(x.m[1])).sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0];
    if (!best) return;
    if (isOpps(gameOf(g, ctx) || g, g)) onOpp(gameOf(g, ctx), () => G.autoPay(g, best.m[1])); else G.autoPay(g, best.m[1]);
    castFree(g, best.c, ctx, defOf);
  }],
  [/^the next legendary card of your library to play while exiled$/i, (g, m, ctx) => {
    const k = g.zones.library.findIndex(iid => /\blegendary\b/i.test(g.cards[iid].typeLine || ''));
    const shown = k < 0 ? g.zones.library.slice() : g.zones.library.slice(0, k);
    const hit = k < 0 ? null : g.zones.library[k];
    G.shuffleArray(shown).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (hit) { G.move(g, hit, 'exile'); g.cards[hit].playable = { forever: true }; }
  }],
  [/^the day of the doctor$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    if (!o) return;
    const doctors = creatures(g, c => isA(c, 'doctor')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)).slice(0, 3);
    const theirs = creatures(o).reduce((k, c) => k + worthOf(c, defOf), 0);
    const mine = creatures(g, c => !doctors.includes(c)).reduce((k, c) => k + worthOf(c, defOf), 0);
    if (theirs <= mine || lifeOfTable(g, ctx) <= 20) return;
    [g, o].forEach(t => creatures(t, c => !doctors.includes(c)).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'exile')));
    runEffect(g, 'you lose 13 life', ctx);
  }],
  [/^.+? deals (\d+) damage to each creature, exiling what dies$/i, (g, m, ctx) => { [g, otherOf(g, ctx)].filter(x => x && x.zones).forEach(t => creatures(t).forEach(c => { c.exileIfDies = true; })); damageEach(g, ctx, Number(m[1]), () => true); }],
  [/^pay \{(\d+)\} for attackers pumped by your time counters$/i, (g, m, ctx) => {
    const cost = `{${m[1]}}`;
    const pays = isOpps(gameOf(g, ctx) || g, g) ? affordable(g, cost, 0) : !!G.autoPay(JSON.parse(JSON.stringify(g)), cost);
    if (!pays) return;
    if (isOpps(gameOf(g, ctx) || g, g)) onOpp(gameOf(g, ctx), () => G.autoPay(g, cost)); else G.autoPay(g, cost);
    const x = permanents(g).reduce((k, c) => k + ((c.counters || {}).time || 0), 0);
    creatures(g, c => c.attacking).forEach(c => pumpBy(c, x, x));
  }],
  [/^add \{C\} for each time counter on this$/i, (g, m, ctx) => { const n = ((ctx.self && ctx.self.counters) || {}).time || 0; g.mana.C = (g.mana.C || 0) + n; }, (m, ctx) => !!ctx.self],
  [/^your best tapped creature phases out until this leaves$/i, (g, m, ctx) => { const c = creatures(g, x => x.tapped && x !== ctx.self).sort((a, b) => worthOf(b, defOfCtx(ctx)) - worthOf(a, defOfCtx(ctx)))[0] || creatures(g, x => x !== ctx.self)[0]; if (!c) return; c.tapped = false; c.phasedOut = true; c.heldBy = ctx.self.iid; c.heldSide = roleOf(g); }, (m, ctx) => !!ctx.self],
  [/^the moment arrives$/i, (g, m, ctx) => {
    const me = ctx.self;
    const defOf = defOfCtx(ctx);
    const n = ((me && me.counters) || {}).time || 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) permanents(t).filter(c => c !== me && !G.isLand(c) && cmcOfInst(c, defOf) <= n && !stats(c, factsOf(c, defOf)).kw.has('indestructible')).forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
    if (me && me.zone === 'battlefield') G.move(g, me.iid, 'graveyard');
  }, (m, ctx) => !!ctx.self],
  [/^all creatures phase out until this leaves$/i, (g, m, ctx) => {
    const me = ctx.self;
    let n = 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) creatures(t).forEach(c => { c.tapped = false; c.phasedOut = true; c.heldBy = me.iid; c.heldSide = roleOf(g); n++; });
    if (n) G.counter(g, me.iid, 'time', n, { effect: true });
  }, (m, ctx) => !!ctx.self],
  [/^the opponent gets a ring too if this was cast$/i, (g, m, ctx) => { const o = otherOf(g, ctx); const me = ctx.self; if (!o || !me || !me.wasCast) return; G.createToken(o, { id: me.id, name: me.name, typeLine: me.typeLine }, { quiet: true }); }, (m, ctx) => !!ctx.other],
  [/^become a copy of the opponent's best land, keeping this ability$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const me = ctx.self;
    const c = o && permanents(o).filter(x => G.isLand(x)).sort((a, b) => G.producesOf(b).length - G.producesOf(a).length || /\bbasic\b/i.test(a.typeLine) - /\bbasic\b/i.test(b.typeLine))[0];
    if (!c || !me) return;
    const keep = oracleLines(me, defOfCtx(ctx)).filter(l => /becomes a copy of target land/i.test(l));
    me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null };
    me.id = c.id; me.name = c.name; me.typeLine = front(c.typeLine);
    me.keepLines = keep;
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  // Exile for Dark Impostor
  [/^exile the opponent's best creature, kept with this$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const c = o && creatures(o, x => !stats(x, factsOf(x, defOf)).kw.has('hexproof') && !stats(x, factsOf(x, defOf)).kw.has('shroud')).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: nothing to exile.`);
    G.move(o, c.iid, c.commander ? 'command' : 'exile');
    c.exiledWith = ctx.self.iid;
    c.exiledBySide = roleOf(g);
    G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}.`);
  }, (m, ctx) => !!ctx.other && !!ctx.self],
  // Coiling Oracle: "reveal the top card of your library. If it's a land card, put it onto the battlefield. Otherwise, put that card into your hand."
  [/^reveal the top card of your library\. if it's an? (\w+) card, put it onto the battlefield\. otherwise, put that card into your hand$/i, (g, m, ctx) => {
    const top = g.cards[g.zones.library[0]];
    if (!top) return;
    const land = cardFits(top, m[1]);
    G.move(g, top.iid, land ? 'battlefield' : 'hand', { put: true });
    G.log(g, `${nameOfSrc(ctx)}: revealed ${top.name}, ${land ? 'onto the battlefield' : 'into your hand'}.`);
  }],
  // Selvala's parley: "Each player reveals the top card of their library. For each nonland card revealed this way, add {G} and you gain 1 life. Then each player draws a card."
  [/^each player reveals the top card of (?:their|his or her) library\. for each nonland card revealed this way, add \{([WUBRGC])\}(?: and|\.) you gain (\d+) life\. (?:then )?each player draws a card$/i, (g, m, ctx) => {
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const shown = tables.map(t => t.cards[t.zones.library[0]]).filter(Boolean);
    const n = shown.filter(c => !G.isLand(c)).length;
    g.mana[m[1].toUpperCase()] = (g.mana[m[1].toUpperCase()] || 0) + n;
    g.life += n * Number(m[2]);
    tables.forEach(t => G.drawCards(t, 1, t !== g));
    if (!otherOf(g, ctx) && ctx.oppsDraw) ctx.oppsDraw(1);
    G.log(g, `${nameOfSrc(ctx)}: revealed ${shown.map(c => c.name).join(' and ') || 'nothing'}; ${n} nonland, so +${n} {${m[1].toUpperCase()}} and ${n * Number(m[2])} life. Each player drew a card.`);
  }],
  // Dice: "Roll a d20." (then the card's "1—9 | …" lines), "Roll a d8." (Bag of Tricks keeps the result).
  [/^roll (a|an|one|two|\d+) d(\d+)(?: and ignore the lower roll)?$/i, (g, m, ctx) => {
    const rolls = rollDice(g, toNumber(m[1]), Number(m[2]), nameOfSrc(ctx), ctx);
    ctx.roll = Math.max(...rolls);
    rollTable(g, ctx.roll, ctx);
  }],
  // Wild Endeavor: "Roll two d4 and choose one result. Create a number of 3/3 … equal to that result. Then search … equal to the other result …"
  [/^roll two d(\d+) and choose one result\. (.+)$/i, (g, m, ctx) => {
    const [a, b] = rollDice(g, 2, Number(m[1]), nameOfSrc(ctx), ctx);
    const text = (x, y) => m[2].replace(/a number of (.+?) equal to that result/i, `${x} $1`).replace(/for a number of (.+?) equal to the other result/i, `for up to ${y} $1`);
    const modes = a === b ? [text(a, b)] : [text(a, b), text(b, a)];
    if (ctx.chooseModes && modes.length > 1) { ctx.chooseModes(modes, 1, ctx.self); return 'pause'; }
    const pick = a >= b ? modes[0] : modes[modes.length - 1];
    const left = runEffect(g, pick, ctx);
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }],
  // Chaos Dragon: "each player rolls a d20. If one or more opponents had the highest result, this creature can't attack those players …"
  [/^each player rolls a d20\. if one or more opponents had the highest result, (.+?) can't attack those players or planeswalkers they control this combat$/i, (g, m, ctx) => {
    const mine = rollDice(g, 1, 20, nameOfSrc(ctx), ctx)[0];
    const theirs = 1 + G.randomInt(20);
    G.log(g, `${nameOfSrc(ctx)}: the opponent rolled ${theirs}.`);
    if (theirs >= mine && ctx.self) { ctx.self.noAttackTurn = g.turn; G.log(g, `${ctx.self.name} can't attack this combat.`); }
  }, (m, ctx) => !!ctx.self],
  // Vrondiss: "have Vrondiss deal 1 damage to itself" (not when that would kill it, since you may).
  [/^have (.+?) deal (\d+) damage to itself$/i, (g, m, ctx) => {
    const c = ctx.self;
    const st = stats(c, factsOf(c, defOfCtx(ctx)));
    if (c.zone !== 'battlefield' || (c.damageTaken || 0) + Number(m[2]) >= st.tou) return;
    creatureDamaged(gameOf(g, ctx) || g, g, c, Number(m[2]), defOfCtx(ctx), ctx);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Sword of Hours: "double the number of +1/+1 counters on that creature".
  [/^double the number of ([\w+/-]+) counters on (?:that creature|it|this \w+)$/i, (g, m, ctx) => {
    const k = m[1].toLowerCase();
    const n = (ctx.self.counters || {})[k] || 0;
    if (n) G.counter(g, ctx.self.iid, k, n, { effect: true });
    G.log(g, `${ctx.self.name}: ${n ? `doubled its ${k} counters (${n * 2})` : `no ${k} counters to double`}.`);
  }, (m, ctx) => !!ctx.self],
  // Mass removal (see MASS), after the plain "destroy all creatures" wipes below.
  [MASS, (g, m, ctx) => massRemove(g, m, ctx), m => !/^destroy all creatures$/i.test(m[0])],
  // Zombie Apocalypse: "then destroy all Humans" (a creature type: massRemove with it as the kind)
  [/^(?:then )?(destroy|exile) all ([a-z]+?)s$/i, (g, m, ctx) => massRemove(g, [m[0], m[1], '', '', singular(m[2]).toLowerCase(), '', ''], ctx),
    m => !new RegExp(`^${MASS_KIND}$`, 'i').test(m[2]) && !/^(?:land|card|token|player|opponent)$/i.test(m[2])],
  // Duneblast: "Choose up to one creature. Destroy the rest." You pick (ctx.choose); Opp keeps its best.
  [/^choose up to one creature\. destroy the rest$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', what: 'creature', mine: true, min: 0, max: 1, action: 'spare', title: 'Choose up to one creature to keep (the rest are destroyed)' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Time Wipe: "Return a creature you control to its owner's hand" (then the wipe).
  [/^return (a|an|one|two) (.+?) you control to its owner's hand$/i, (g, m, ctx) => {
    const n = toNumber(m[1]);
    const spec = { from: 'battlefield', what: m[2], mine: true, min: n, max: n, action: 'bounce', title: `Return ${m[1]} ${m[2]} you control to your hand` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Brainstorm: "put two cards from your hand on top of your library in any order"; Jace: "put a card from your hand on the bottom of your library".
  [/^put (a|an|one|two|three) cards? from your hand on (top|the bottom) of your library(?: in any order)?$/i, (g, m, ctx) => {
    const n = toNumber(m[1]);
    const top = /top/i.test(m[2]);
    const spec = { from: 'hand', min: n, max: n, action: top ? 'top' : 'bottom', title: `Put ${m[1]} card${n === 1 ? '' : 's'} from your hand on ${top ? 'top' : 'the bottom'} of your library${top && n > 1 ? ' (the first one you click goes on top)' : ''}` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Rishkar's Expertise: "You may cast a spell with mana value 5 or less from your hand without paying its mana cost." Maelstrom Archangel: any spell.
  // West Coast Expansion: "you may cast a Hero spell from your hand without paying its mana cost".
  [/^(?:you may )?cast an? (?:(\w+) )?spell(?: with mana value (\d+) or less)? from your hand without paying its mana cost$/i, (g, m, ctx) => {
    const spec = { from: 'hand', min: 0, max: 1, action: 'cast', what: m[1] || null, mvMax: m[2] ? Number(m[2]) : null, title: `Cast a${m[1] ? ` ${m[1]}` : ''} spell${m[2] ? ` with mana value ${m[2]} or less` : ''} from your hand for free` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Primeval Spawn: "exile the top ten cards of your library. You may cast any number of spells with total mana value 10 or less from among them …"
  [/^exile the top (\w+) cards of your library\. you may cast any number of spells with total mana value (\d+) or less from among them without paying their mana costs$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, toNumber(m[1]));
    ids.forEach(iid => G.move(g, iid, 'exile'));
    const spec = { from: 'exile', ids: ids.filter(iid => !G.isLand(g.cards[iid])), min: 0, max: ids.length, mvTotal: Number(m[2]), action: 'cast', title: `Cast spells with total mana value ${m[2]} or less for free` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Earth-Cult Elemental: "Each player sacrifices a permanent of their choice."
  [new RegExp(`^each player sacrifices ${COUNT} (.+?) of their choice$`, 'i'), (g, m, ctx) => {
    const n = toNumber(m[1]);
    g.sacrificedThisWay = false;
    if (ctx.oppsSacrifice) ctx.oppsSacrifice(n, singular(m[2]));
    const spec = { from: 'battlefield', what: singular(m[2]), mine: true, min: n, max: n, action: 'sacrifice', title: `Sacrifice ${m[1]} ${m[2]}` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }, (m, ctx) => !!ctx.oppsSacrifice],
  // Discarding: "then discard a card" (Sultai Charm), "discard X cards" (Occult Epiphany). You pick
  // (ctx.discard, app.js); Opp drops its worst. What was discarded is kept for "… discarded this way".
  [new RegExp(`^(?:then )?discard ${COUNT} cards?$`, 'i'), (g, m, ctx) => {
    const n = toNumber(m[1]);
    if (ctx.choose) { ctx.choose({ from: 'hand', min: n, max: n, action: 'discard', title: `Discard ${m[1]} card${n === 1 ? '' : 's'}` }, ctx.self); return 'pause'; }
    g.lastDiscarded = [];
    for (let i = 0; i < n && g.zones.hand.length; i++) {
      const iid = worstInHand(g);
      g.lastDiscarded.push(g.cards[iid].typeLine);
      G.move(g, iid, 'graveyard');
    }
  }],
  // Teferi's Reproach: "Choose target opponent. Until that player's next turn, they gain protection
  // from everything and their life total can't change. All nonland permanents they control phase out."
  [/^choose target opponent$/i, () => {}, (m, ctx) => !!ctx.other],
  [/^until that player's next turn, they gain protection from everything and their life total can't change$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t) return false;
    t.untilNextTurn = { ...t.untilNextTurn, lifeLock: true, protection: true };
    G.log(g, 'Until their next turn, the opponent has protection from everything and their life total can\'t change.');
  }, (m, ctx) => !!ctx.other],
  [/^all nonland permanents they control phase out$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t) return false;
    const out = permanents(t).filter(c => !G.isLand(c));
    out.forEach(c => { c.phasedOut = true; });
    G.log(g, `${out.length} of the opponent's nonland permanents phased out.`);
  }, (m, ctx) => !!ctx.other],
  // Naya Charm: "Tap all creatures target player controls." (the opponent)
  [/^tap all creatures target (?:player|opponent) controls$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t) return false;
    creatures(t).forEach(c => { c.tapped = true; c.tappedFor = null; });
    G.log(g, `${nameOfSrc(ctx)}: tapped all the opponent's creatures.`);
  }, (m, ctx) => !!ctx.other],
  // Explore: "You may play an additional land this turn."
  [/^you may play an additional land this turn$/i, g => { g.extraLand = g.turn; G.log(g, 'You may play an additional land this turn.'); }],
  // Savage Ventmaw, Klauth: mana stays until the turn ends here anyway.
  [/^(?:until end of turn, )?you don't lose this mana as steps and phases end(?: until end of turn)?$/i, () => {}],
  [/^spend this mana only to cast (?:spells|dragon spells or activate abilities of dragons)$/i, () => {}],
  // Klauth: "add X mana in any combination of colors, where X is the total power of attacking creatures" (colors your hand needs).
  [/^add (\d+|x) mana in any combination of colors$/i, (g, m, ctx) => {
    const n = /^x$/i.test(m[1]) ? 0 : Number(m[1]);
    const k = neededColor(g);
    g.mana[k] = (g.mana[k] || 0) + n;
    G.log(g, `${nameOfSrc(ctx)}: added ${n} mana ({${k}}; change it by hand if you need other colors).`);
  }],
  // Faeburrow Elder: "For each color among permanents you control, add one mana of that color."
  [/^for each color among permanents you control, add one mana of that color$/i, (g, m, ctx) => {
    const have = [...new Set(permanents(g).flatMap(c => colorsOfInst(c, defOfCtx(ctx))))];
    have.forEach(k => { g.mana[k] = (g.mana[k] || 0) + 1; });
    G.log(g, `${nameOfSrc(ctx)}: added ${have.map(k => `{${k}}`).join('') || 'nothing'}.`);
  }],
  // Coalition Relic: "remove all charge counters from this artifact. Add one mana of any color for each charge counter removed this way."
  [/^remove all ([\w+/-]+) counters from (.+)$/i, (g, m, ctx) => {
    const k = m[1].toLowerCase();
    g.wayCount = (ctx.self.counters || {})[k] || 0;
    if (g.wayCount) G.counter(g, ctx.self.iid, k, -g.wayCount);
  }, (m, ctx) => !!ctx.self && isSelf(m[2], ctx.self)],
  [/^add (one|\d+) mana of any (?:one )?colou?r(?: for each .+? removed this way)?$/i, (g, m) => {
    const n = /removed this way/i.test(m[0]) ? g.wayCount || 0 : toNumber(m[1]);
    const k = neededColor(g);
    g.mana[k] = (g.mana[k] || 0) + n;
    G.log(g, `Added ${n} {${k}}.`);
  }],
  // ---------- the 2026 Foundations precons (FDC) ----------
  // Thrill of Possibility, Unexpected Windfall: "As an additional cost to cast this spell, discard a card." (asked as it resolves)
  // Magmatic Insight: "As an additional cost to cast this spell, discard a land card." (your worst land card, as it resolves)
  [/^as an additional cost to cast this spell, discard a land card$/i, g => { const c = g.zones.hand.map(iid => g.cards[iid]).find(x => G.isLand(x)); if (c) G.move(g, c.iid, 'graveyard'); }],
  [new RegExp(`^as an additional cost to cast this spell, discard ${COUNT} cards?$`, 'i'), (g, m, ctx) => {
    const n = toNumber(m[1]);
    const spec = { from: 'hand', min: Math.min(n, g.zones.hand.length), max: n, action: 'discard', title: `Discard ${m[1]} card${n === 1 ? '' : 's'} (the additional cost)` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Gift of Immortality ("When enchanted creature dies, …"): the creature (ctx.dead) comes back now, the aura at the next end step on it.
  // The Reaper: "put that card onto the battlefield under your control"; Necroskitter: "return that card to the battlefield under your
  // control" (the creature that died, ctx.dead, from its owner's graveyard: ctx.deadT).
  // Changing Loyalty: "When enchanted creature dies, return it to the battlefield under your control."
  [/^return it to the battlefield under your control$/i, (g, m, ctx) => runEffect(g, 'return that card to the battlefield under your control', ctx) && undefined, (m, ctx) => !!ctx.dead],
  [/^(?:put|return) that card (?:onto|to) the battlefield under your control$/i, (g, m, ctx) => {
    const dead = ctx.dead;
    const from = ctx.deadT || g;
    if (!dead || dead.zone !== 'graveyard' || from.cards[dead.iid] !== dead) return G.log(g, `${nameOfSrc(ctx)}: that card isn't in the graveyard any more.`);
    const mine = from === g ? dead : takeCard(from, dead.iid, g, 'exile', { defOf: defOfCtx(ctx) });
    G.move(g, mine.iid, 'battlefield', { put: true });
    g.lastMoved = mine;
    G.log(g, `${nameOfSrc(ctx)}: put ${mine.name} onto the battlefield under its control.`);
  }],
  [/^return that card to the battlefield under its owner's control$/i, (g, m, ctx) => {
    if (ctx.dead.zone === 'graveyard') G.move(g, ctx.dead.iid, 'battlefield', { put: true });
  }, (m, ctx) => !!ctx.dead],
  // Ghoulish Impetus: "When enchanted creature dies, return this card to the battlefield at the beginning of the next end step." (placeAura)
  [/^return this card to the battlefield at the beginning of the next end step$/i, (g, m, ctx) => {
    atNextEnd(gameOf(g, ctx) || g, g, { back: ctx.self.iid, to: 'battlefield', aura: true, why: ctx.self.name });
  }, (m, ctx) => !!ctx.self],
  [/^return this card to the battlefield attached to that creature at the beginning of the next end step$/i, (g, m, ctx) => {
    atNextEnd(gameOf(g, ctx) || g, g, { back: ctx.self.iid, to: 'battlefield', attachTo: ctx.dead.iid, why: ctx.self.name });
  }, (m, ctx) => !!ctx.dead && !!ctx.self],
  // Liliana's Reaver: "that player discards a card".
  [new RegExp(`^that player discards ${COUNT} cards?$`, 'i'), (g, m, ctx) => ctx.oppsDiscard(toNumber(m[1])), (m, ctx) => !!ctx.oppsDiscard],
  // Minion of the Mighty: "you may put a Dragon creature card from your hand onto the battlefield tapped and attacking" (the biggest).
  [/^(?:you may )?put an? (.+?) card from your hand onto the battlefield tapped and attacking$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.hand.map(iid => g.cards[iid]).filter(x => cardFits(x, m[1])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} card in hand.`);
    G.move(g, c.iid, 'battlefield', { put: true });
    c.tapped = true;
    c.tappedFor = null;
    c.attacking = true;
    c.attackedNow = true;
    ctx.joined = [...(ctx.joined || []), c.iid];
    G.log(g, `${nameOfSrc(ctx)}: put ${c.name} onto the battlefield tapped and attacking.`);
  }],
  // Witch's Cottage: "you may put target creature card from your graveyard on top of your library" (the best one).
  [/^(?:you may )?put target (.+?) card from your graveyard on top of your library$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const c = g.zones.graveyard.map(iid => g.cards[iid]).filter(x => cardFits(x, m[1])).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (c) { G.move(g, c.iid, 'library', { index: 0 }); G.log(g, `${nameOfSrc(ctx)}: put ${c.name} on top of your library.`); }
  }],
  // "Investigate" (a Clue), "investigate once for each opponent who has more cards in hand than you" (Wojek Investigator).
  [/^(?:its controller )?investigates?(?: once for each (.+))?$/i, (g, m, ctx) => {
    const n = m[1] ? countOf(g, m[1], ctx.self, ctx) || 0 : 1;
    const erdwal = n && g.investTurn !== g.turn && permanents(g).some(w => oracleLines(w, defOfCtx(ctx)).some(l => NEAR.ERDWAL.test(l))) ? 1 : 0; // Erdwal Illuminator
    if (n) g.investTurn = g.turn;
    if (n) artifactTokens(g, ctx.self, n + erdwal, 'clue');
  }, m => !m[1] || countOf(null, m[1]) !== null],
  // Scrawling Crawler, Geier Reach Sanitarium: "Each player draws a card(, then discards a card)."
  [new RegExp(`^each player draws ${COUNT} cards?(?:\\. (?:then )?discards ${COUNT} cards?)?$`, 'i'), (g, m, ctx) => {
    G.drawCards(g, toNumber(m[1]));
    ctx.oppsDraw(toNumber(m[1]));
    if (!m[2]) return;
    const n = toNumber(m[2]);
    if (ctx.oppsDiscard) ctx.oppsDiscard(n);
    const spec = { from: 'hand', min: n, max: n, action: 'discard', title: `Discard ${m[2]} card${n === 1 ? '' : 's'}` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, Object.assign(spec, { action: 'discard' }), ctx);
  }, (m, ctx) => !!ctx.oppsDraw],
  [new RegExp(`^each opponent draws ${COUNT} cards?$`, 'i'), (g, m, ctx) => ctx.oppsDraw(toNumber(m[1])), (m, ctx) => !!ctx.oppsDraw], // Cut a Deal
  // "draw that many cards" (God-Eternal Bontu: as many as were sacrificed; Hazoret's Monument: discarded).
  [/^(?:then )?draw that many cards$/i, g => { if (g.wayCount) G.drawCards(g, g.wayCount); }],
  // Bontu: "sacrifice any number of other permanents" (you pick; Opp sacrifices its tokens).
  [/^sacrifice any number of other (.+?)$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', what: singular(m[1]), mine: true, min: 0, max: 99, action: 'sacrifice', title: `Sacrifice any number of other ${m[1]}`, ids: permanents(g).filter(c => c !== ctx.self && cardFits(c, singular(m[1]))).map(c => c.iid) };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const toks = spec.ids.filter(iid => g.cards[iid].token);
    applyChoice(g, spec, toks, ctx);
    g.wayCount = toks.length;
  }],
  // God-Eternal Bontu: "you may put her into her owner's library third from the top".
  [/^(?:you may )?put (?:her|him|it|this card) into (?:her|his|its) owner's library (second|third|fourth) from the top$/i, (g, m, ctx) => {
    const c = ctx.self;
    if (!c || !g.cards[c.iid] || c.zone === 'battlefield' || c.zone === 'library') return;
    G.move(g, c.iid, 'library', { index: Math.min({ second: 1, third: 2, fourth: 3 }[m[1].toLowerCase()], g.zones.library.length) });
  }, (m, ctx) => !!ctx.self],
  // All Is Dust: "Each player sacrifices all permanents they control that are one or more colors."
  [/^each player sacrifices all permanents they control that are one or more colors$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const gone = [];
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) for (const c of permanents(t)) if (colorsOfInst(c, defOf).length) { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); gone.push(c.name); }
    G.log(g, `${nameOfSrc(ctx)}: sacrificed ${gone.length ? andList(gone) : 'nothing'}.`);
  }],
  // Soul-Guide Lantern: "Exile each opponent's graveyard"; Scavenger Grounds: "Exile all graveyards"; Phyrexian Scriptures: "Exile all opponents' graveyards".
  [/^exile (each opponent's graveyard|all opponents' graveyards|all graveyards)$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (t) exileGraveyard(t, nameOfSrc(ctx));
    else if (ctx.exileGrave) ctx.exileGrave();
    if (/^all graveyards$/i.test(m[1])) [...g.zones.graveyard].forEach(iid => G.move(g, iid, 'exile'));
  }],
  // Zack Fair: "Put Zack Fair's counters on that creature and attach an Equipment that was attached to Zack Fair to that creature." (sacrificed
  // as the cost, after this: app.js; the creature it targeted: g.lastTarget)
  [/^put (.+?)'s counters on that creature and attach an equipment that was attached to (.+?) to that creature$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s === g && g.cards[t.iid];
    const me = ctx.self;
    if (!c || c.zone !== 'battlefield' || !me || c === me) return;
    for (const [k, n] of Object.entries(me.counters || {})) if (n > 0) G.counter(g, c.iid, k, n);
    const eq = G.attachmentsOf(g, me.iid).find(iid => /\bequipment\b/i.test(front(g.cards[iid].typeLine)));
    if (eq) G.attach(g, eq, c.iid);
    G.log(g, `${me.name}: its counters${eq ? ` and ${g.cards[eq].name}` : ''} went to ${c.name}.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self) && isSelf(m[2], ctx.self)],
  // Phyrexian Scriptures: "That creature becomes an artifact in addition to its other types." (the creature it put a counter on: g.lastTarget)
  // Archangel Elspeth: "It becomes an Angel in addition to its other types and gains flying." (for good)
  [/^(?:that creature|it) becomes an? (\w+) in addition to its other types(?: and gains ([a-z ,]+))?$/i, (g, m) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (!c || c.zone !== 'battlefield') return;
    c.extraTypes = [...new Set([...(c.extraTypes || []), m[1].toLowerCase()])];
    if (m[2]) c.extraKw = [...new Set([...(c.extraKw || []), ...kwWords(m[2])])];
    G.log(g, `${c.name} is an ${m[1].toLowerCase()} too${m[2] ? ` and has ${m[2]}` : ''}.`);
  }, m => !m[2] || kwWords(m[2]).length > 0],
  // Scrawling Crawler: "that player loses 1 life" (an opponent drew); Marchesa's Decree: "that creature's controller loses 1 life" (it attacked you);
  // Midnight Reaper: "this creature deals 1 damage to you".
  [/^(?:that player|that creature's controller) loses (\w+) life$/i, (g, m, ctx) => ctx.hitOpps(toNumber(m[1])), (m, ctx) => !!ctx.hitOpps],
  // Scourge of the Throne: "untap all attacking creatures".
  // Hellkite Charger: "… and after this phase, there is an additional combat phase".
  [/^untap all attacking creatures(?: and (after this phase, there is an additional combat phase))?$/i, (g, m) => {
    creatures(g, c => c.attacking).forEach(c => { c.tapped = false; c.tappedFor = null; });
    if (m[1]) extraCombat(g);
  }],
  [/^(?:this creature|.+?) deals (\w+) damage to you$/i, (g, m) => { g.life -= toNumber(m[1]); }],
  // Gray Merchant: "each opponent loses X life, where X is your devotion to black. You gain life equal to the life lost this way."
  [/^you gain life equal to the life lost this way$/i, g => { g.life += g.lastDrain || 0; }],
  // Verdant Sun's Avatar: "you gain life equal to that creature's toughness" (the one that entered).
  [/^you gain life equal to (?:that creature's|its) (toughness|power)$/i, (g, m, ctx) => {
    const st = stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx)));
    g.life += Math.max(0, /power/i.test(m[1]) ? st.pow : st.tou);
  }, (m, ctx) => !!ctx.self],
  // Castle Locthwain: "then you lose life equal to the number of cards in your hand".
  [/^(?:then )?you lose life equal to the number of cards in your hand$/i, g => { g.life -= g.zones.hand.length; }],
  // Mana Geyser: "Add {R} for each tapped land your opponents control."
  [/^add \{([WUBRGC])\} for each (.+)$/i, (g, m, ctx) => {
    const n = countOf(g, m[2], ctx.self, ctx) || 0;
    g.mana[m[1].toUpperCase()] = (g.mana[m[1].toUpperCase()] || 0) + n;
    G.log(g, `${nameOfSrc(ctx)}: added ${n} {${m[1].toUpperCase()}}.`);
  }, m => countOf(null, m[2]) !== null],
  // Lord of the Accursed, Noxious Ghoul, Mutilate, Unnatural Growth: things for every creature of a kind until end of turn.
  [/^all (.+?) (?:gain (.+?)|get ([+-]\d+)\/([+-]\d+)) until end of turn(?: for each (.+?) you control)?$/i, (g, m, ctx) => {
    const n = m[5] ? countOf(g, `${m[5]} you control`, ctx.self, ctx) || 0 : 1;
    const kw = kwWords(m[2]);
    const who = [g, otherOf(g, ctx)].filter(Boolean).flatMap(t => creatures(t, c => /^creatures?$/i.test(m[1]) || isA(c, m[1].replace(/\bcreatures?\b/i, '').trim() || 'creature')));
    who.forEach(c => { pumpBy(c, Number(m[3] || 0) * n, Number(m[4] || 0) * n); if (kw.length) c.pump.kw = [...new Set([...(c.pump.kw || []), ...kw])]; });
    G.log(g, `${nameOfSrc(ctx)}: ${who.length} creature${who.length === 1 ? '' : 's'} ${m[2] ? `gain ${m[2]}` : `get ${Number(m[3]) * n}/${Number(m[4]) * n}`} until end of turn.`);
  }, m => !/^creatures?$/i.test(m[1]) || !!m[5]],
  // Firebird: "other attacking creatures get +X/+0 until end of turn" (X filled in); Iron Man: "other attacking modified
  // creatures gain flying until end of turn" (modified: with a counter, or equipped or enchanted).
  // Inniaz, the Gale Force: "Attacking creatures with flying get +1/+1 until end of turn."
  // Ajani, Strength of the Pride (settleScd)
  [/^exile this planeswalker and all (artifacts and creatures) your opponents control$/i, (g, m, ctx) => {
    if (ctx.self && g.cards[ctx.self.iid] === ctx.self && ctx.self.zone === 'battlefield') G.move(g, ctx.self.iid, 'exile');
    massRemove(g, MASS.exec(`exile all ${m[1]} your opponents control`), ctx);
  }],
  // Akroma, Vision of Ixidor (settleScd): +1/+1 for each of the listed keywords a creature has (any protection counts; partner from its text).
  [/^each other creature you control gets \+1\/\+1 until end of turn for each of these it has: ([a-z |]+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const kws = m[1].split('|');
    for (const c of creatures(g, x => !(ctx.self && x.iid === ctx.self.iid))) {
      const has = stats(c, factsOf(c, defOf)).kw;
      const n = kws.filter(k => (k === 'protection' ? [...has].some(h => /^protection\b/.test(h)) : k === 'partner' ? oracleLines(c, defOf).some(l => /^partner\b/i.test(l)) : has.has(k))).length;
      if (n) pumpBy(c, n, n);
    }
    G.log(g, `${nameOfSrc(ctx)}: each other creature gets +1/+1 for each of its keywords until end of turn.`);
  }],
  // Serra the Benevolent: "Creatures you control with flying get +1/+1 until end of turn."
  [/^creatures you control with ([a-z]+(?: strike)?) get ([+-]\d+)\/([+-]\d+) until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const who = creatures(g, c => stats(c, factsOf(c, defOf)).kw.has(m[1].toLowerCase()));
    who.forEach(c => pumpBy(c, Number(m[2]), Number(m[3])));
    G.log(g, `${nameOfSrc(ctx)}: ${who.length} creature${who.length === 1 ? '' : 's'} with ${m[1]} get ${m[2]}/${m[3]} until end of turn.`);
  }, m => KEYWORDS.includes(m[1].toLowerCase())],
  [/^attacking creatures with (\w+) get ([+-]\d+)\/([+-]\d+) until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    creatures(g, c => c.attacking && stats(c, factsOf(c, defOf)).kw.has(m[1].toLowerCase())).forEach(c => pumpBy(c, Number(m[2]), Number(m[3])));
  }],
  [/^(other )?attacking (modified )?creatures (?:get ([+-]\d+)\/([+-]\d+)|gain (.+?)) until end of turn\.?$/i, (g, m, ctx) => {
    const kw = kwWords(m[5]);
    const modified = c => Object.values(c.counters || {}).some(n => n > 0) || Object.values(c.boosts || {}).some(Boolean);
    const who = creatures(g, c => c.attacking && !(m[1] && ctx.self && c.iid === ctx.self.iid) && (!m[2] || modified(c)));
    who.forEach(c => { pumpBy(c, Number(m[3] || 0), Number(m[4] || 0)); if (kw.length) c.pump.kw = [...new Set([...(c.pump.kw || []), ...kw])]; });
    G.log(g, `${nameOfSrc(ctx)}: ${who.length} attacking creature${who.length === 1 ? '' : 's'} ${m[5] ? `gain ${m[5]}` : `get ${m[3]}/${m[4]}`} until end of turn.`);
  }, m => !m[5] || kwWords(m[5]).length === kwList(m[5]).length],
  [/^double the power and toughness of each creature you control until end of turn$/i, (g, m, ctx) => {
    creatures(g).forEach(c => { const st = stats(c, factsOf(c, defOfCtx(ctx))); pumpBy(c, Math.max(0, st.pow), Math.max(0, st.tou)); });
  }],
  // Goreclaw: "each creature you control with power 4 or greater gets +1/+1 and gains trample until end of turn".
  [/^each creature you control with power (\d+) or greater gets ([+-]\d+)\/([+-]\d+)(?: and gains (.+?))? until end of turn$/i, (g, m, ctx) => {
    const kw = kwWords(m[4]);
    creatures(g, c => stats(c, factsOf(c, defOfCtx(ctx))).pow >= Number(m[1])).forEach(c => { pumpBy(c, Number(m[2]), Number(m[3])); if (kw.length) c.pump.kw = [...new Set([...(c.pump.kw || []), ...kw])]; });
  }],
  // Kappa Cannoneer: "It can't be blocked this turn." (itself)
  [/^(?:it|this creature) can't be blocked this turn$/i, (g, m, ctx) => { ctx.self.pump = { pow: 0, tou: 0, ...ctx.self.pump, kw: [...new Set([...((ctx.self.pump && ctx.self.pump.kw) || []), 'unblockable'])] }; }, (m, ctx) => !!ctx.self],
  // Nogi, Sarkhan: "until end of turn, Nogi becomes a Dragon with base power and toughness 5/5 and gains flying",
  // "Until end of turn, Sarkhan becomes a Dragon in addition to his other types and gains flying."
  // Reptil, Dinomorpher: "Until end of turn, Reptil becomes a Dinosaur Hero with base power and toughness 3/5 and gains reach and vigilance."
  [/^until end of turn, (.+?) becomes an? (\w+(?: \w+)?)(?: in addition to (?:its|his|her) other types)?(?: with base power and toughness (\d+)\/(\d+))?(?: and gains (.+))?$/i, (g, m, ctx) => {
    const c = ctx.self;
    c.becomes = { pt: m[3] ? `${m[3]}/${m[4]}` : (c.becomes && c.becomes.pt) || null, types: m[2].toLowerCase().split(' '), kw: kwWords(m[5]), turn: g.turn };
    if (!c.becomes.pt) { const st = stats(Object.assign({}, c, { becomes: null }), factsOf(c, defOfCtx(ctx))); c.becomes.pt = null; c.becomes.keepPT = `${st.pow}/${st.tou}`; }
    G.log(g, `${c.name} is a ${m[2]} until end of turn.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Frodo, Sauron's Bane; Kellan, Planar Trailblazer: "If Frodo is a Citizen, it becomes a Halfling Scout with base power and toughness 2/3
  // and lifelink.", "If Kellan is a Detective, it becomes a 3/2 Human Faerie Rogue and gains double strike.", "… it becomes a Halfling Rogue
  // with "Whenever …"" (for as long as it stays: inst.retype, its creature types from then on)
  [/^if (.+?) is an? (\w+), it becomes an? (?:(\d+)\/(\d+) )?(.+?)(?: with base power and toughness (\d+)\/(\d+))?(?: and gains (.+)| and ([a-z ,]+)| with "(.+)")?$/i, (g, m, ctx) => {
    const c = ctx.self;
    if (!isA(c, m[2])) return;
    const was = c.retype || {};
    const pt = m[3] ? `${m[3]}/${m[4]}` : m[6] ? `${m[6]}/${m[7]}` : was.pt;
    const quoted = /^"(.+?)\.?"$/.exec((m[8] || '').trim());
    const lines = [...(was.lines || []), ...(quoted ? [quoted[1]] : []), ...(m[10] ? [m[10].replace(/\.$/, '')] : [])];
    const kw = [...new Set([...(was.kw || []), ...(quoted ? [] : kwWords(m[8] || m[9]))])];
    c.retype = { types: m[5], ...(pt ? { pt } : {}), kw, lines };
    G.log(g, `${c.name} is a ${m[5]} now.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Myr Battlesphere: "you may tap X untapped Myr you control. If you do, this creature gets +X/+0 until end of turn and deals X damage to the player or planeswalker it's attacking."
  [/^tap x untapped (\w+) you control for this creature's attack$/i, (g, m, ctx) => {
    const myr = creatures(g, c => c !== ctx.self && !c.tapped && !c.attacking && isA(c, m[1]));
    myr.forEach(c => { c.tapped = true; c.tappedFor = null; });
    pumpBy(ctx.self, myr.length, 0);
    if (myr.length && ctx.hitOpps) ctx.hitOpps(myr.length, true);
    G.log(g, `${ctx.self.name}: tapped ${myr.length} ${m[1]}, +${myr.length}/+0 and ${myr.length} damage.`);
  }, (m, ctx) => !!ctx.self && !!ctx.hitOpps],
  // Ezuri's Predation: "For each creature your opponents control, create a 4/4 green Phyrexian Beast creature token. Each of those tokens fights a different one of those creatures."
  [/^for each creature your opponents control, (create an? .+? creature token)\. each of those tokens fights a different one of those creatures$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t) return false;
    const defOf = defOfCtx(ctx);
    for (const foe of creatures(t)) {
      const before = g.zones.battlefield.length;
      triggerTokens(g, ctx.self || { name: 'Effect' }, m[1], 'effect');
      const tok = g.cards[g.zones.battlefield[before]];
      if (tok) fightOn(gameOf(g, ctx) || g, g, tok, t, foe, defOf);
    }
  }, (m, ctx) => !!ctx.other],
  // Ram Through, Bite Down, Chandra's Ignition: "Target creature you control deals damage equal to its
  // power to target creature (or planeswalker) you don't control" (your strongest creature does it; you pick what it hits).
  // Windswift Slice: "… Create a number of 1/1 green Elf Warrior creature tokens equal to the amount of excess damage dealt this way." (settleLotr)
  [/^target creature you control deals damage equal to its power to target (creature(?: or planeswalker)?) (?:you don't control|an opponent controls)(?:\. if the creature you control has trample, excess damage is dealt to that creature's controller instead)?(?:\. create a number of (.+?) tokens? equal to the amount of excess damage dealt to that creature this way)?$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const mine = creatures(g).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0];
    if (!mine) return G.log(g, `${nameOfSrc(ctx)}: you have no creature to deal the damage.`);
    const st = stats(mine, factsOf(mine, defOf));
    ctx.target({ action: 'damage', n: Math.max(0, hitOf(st)), what: `${m[1]} you don't control`, srcIid: mine.iid, excess: /trample/i.test(m[0]) && st.kw.has('trample'), excessTokens: m[2] || undefined }, m[0], mine);
    G.log(g, `${nameOfSrc(ctx)}: ${mine.name} (power ${st.pow}) deals the damage.`);
  }, (m, ctx) => !!ctx.target],
  [/^target creature you control deals damage equal to its power to each other creature and each opponent$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const mine = creatures(g).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0];
    if (!mine) return;
    const n = Math.max(0, hitOf(stats(mine, factsOf(mine, defOf))));
    damageEach(g, ctx, n, c => c !== mine);
    ctx.hitOpps(n, true);
  }, (m, ctx) => !!ctx.hitOpps],
  // Consumed by Greed: "Target opponent sacrifices a creature with the greatest power among creatures they control."
  [/^target opponent sacrifices a creature with the greatest power among creatures they control$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t) return false;
    const defOf = defOfCtx(ctx);
    const big = creatures(t).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0];
    if (big) { G.move(t, big.iid, big.commander ? 'command' : 'graveyard'); G.log(g, `${nameOfSrc(ctx)}: the opponent sacrificed ${big.name}.`); }
  }, (m, ctx) => !!ctx.other],
  // Syphon Flesh: "Each other player sacrifices a creature of their choice." (counted for "… for each creature sacrificed this way")
  [/^each other player sacrifices (a|an|one) (.+?) of their choice$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    g.wayCount = t && creatures(t).length ? 1 : t ? 0 : 1;
    ctx.oppsSacrifice(1, singular(m[2]));
  }, (m, ctx) => !!ctx.oppsSacrifice],
  // Aetherize: "Return all attacking creatures to their owner's hand." (cast while Opp attacks)
  [/^return all attacking creatures to their owners?'s? hands?$/i, (g, m, ctx) => {
    const gone = [g, otherOf(g, ctx)].filter(Boolean).flatMap(t => creatures(t, c => c.attacking).map(c => { G.move(t, c.iid, 'hand'); return c.name; }));
    G.log(g, `${nameOfSrc(ctx)}: returned ${gone.length ? andList(gone) : 'no attacking creatures'}.`);
  }],
  // Arachnogenesis: "Prevent all combat damage that would be dealt this turn by non-Spider creatures."
  [/^prevent all combat damage that would be dealt this turn by non-(\w+) creatures$/i, (g, m, ctx) => {
    [g, otherOf(g, ctx)].filter(Boolean).forEach(t => { t.preventCombatExcept = { type: singular(m[1]), turn: (gameOf(g, ctx) || g).turn }; });
  }],
  // Steel Hellkite: "Destroy each nonland permanent with mana value X whose controller was dealt combat damage by this creature this turn."
  [/^destroy each nonland permanent with mana value (\d+) whose controller was dealt combat damage by this creature this turn$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t || ctx.self.hitTurn !== g.turn) return G.log(g, `${nameOfSrc(ctx)}: it hasn't dealt combat damage to a player this turn.`);
    const defOf = defOfCtx(ctx);
    const gone = permanents(t).filter(c => !G.isLand(c) && cmcOfInst(c, defOf) === Number(m[1]));
    gone.forEach(c => G.move(t, c.iid, c.commander ? 'command' : 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${gone.length ? andList(gone.map(c => c.name)) : 'nothing'}.`);
  }, (m, ctx) => !!ctx.self && !!ctx.other],
  // Thirst for Knowledge: "Then discard two cards unless you discard an artifact card."
  [/^(?:then )?discard two cards unless you discard an artifact card$/i, (g, m, ctx) => {
    const art = g.zones.hand.filter(iid => isA(g.cards[iid], 'artifact'));
    const spec = { from: 'hand', min: Math.min(art.length ? 1 : 2, g.zones.hand.length), max: 2, action: 'discard', title: 'Discard an artifact card, or two cards' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const pick = art.length ? [art.sort((a, b) => cmcOfInst(g.cards[a], defOfCtx(ctx)) - cmcOfInst(g.cards[b], defOfCtx(ctx)))[0]] : [worstInHand(g), ...g.zones.hand.filter(i => i !== worstInHand(g)).slice(0, 1)].filter(Boolean);
    applyChoice(g, spec, pick, ctx);
  }],
  // Breaching Dragonstorm: "exile cards from the top of your library until you exile a nonland card. You may
  // cast it without paying its mana cost if that spell's mana value is 8 or less. If you don't, put that card into your hand."
  [/^exile cards from the top of your library until you exile a nonland card\. you may cast it without paying its mana cost if that spell's mana value is (\d+) or less\. if you don't, put that card into your hand$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let c = null;
    while (g.zones.library.length) { const iid = g.zones.library[0]; G.move(g, iid, 'exile'); if (!G.isLand(g.cards[iid])) { c = g.cards[iid]; break; } }
    if (!c) return;
    if (cmcOfInst(c, defOf) <= Number(m[1])) { c.freeCast = true; c.xValue = 0; G.move(g, c.iid, 'battlefield', { cast: true }); G.log(g, `${nameOfSrc(ctx)}: cast ${c.name} for free.`); } else { G.move(g, c.iid, 'hand'); G.log(g, `${nameOfSrc(ctx)}: ${c.name} went to your hand.`); }
  }],
  // Discover N (Franklin Richards): "Exile cards from the top of your library until you exile a nonland card with mana value N or less.
  // Cast it without paying its mana cost or put it into your hand. Put the rest on the bottom of your library in a random order." (cast)
  [/^discover (\d+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const passed = [];
    let c = null;
    while (g.zones.library.length) {
      const iid = g.zones.library[0];
      G.move(g, iid, 'exile');
      const x = g.cards[iid];
      if (!G.isLand(x) && cmcOfInst(x, defOf) <= Number(m[1])) { c = x; break; }
      passed.push(iid);
    }
    G.shuffleArray(passed).forEach(iid => { if (g.cards[iid] && g.cards[iid].zone === 'exile') G.move(g, iid, 'library', { bottom: true }); });
    g.discovered = c ? cmcOfInst(c, defOf) : null; // Hit the Mother Lode's "the discovered card's mana value"
    if (!c) return G.log(g, `${nameOfSrc(ctx)}: discover ${m[1]} found nothing.`);
    c.freeCast = true;
    c.xValue = 0;
    G.move(g, c.iid, 'battlefield', { cast: true });
    G.log(g, `${nameOfSrc(ctx)}: discover ${m[1]}, cast ${c.name} for free.`);
  }],
  // Hit the Mother Lode: "If the discovered card's mana value is less than 10, create a number of tapped Treasure tokens equal to the difference."
  // (nothing discovered: no difference to count)
  [/^if the discovered card's mana value is less than (\d+), create a number of (tapped )?(\w+) tokens equal to the difference$/i, (g, m, ctx) => {
    const n = g.discovered == null ? 0 : Math.max(0, Number(m[1]) - g.discovered);
    if (n) return runEffect(g, `create ${n} ${m[2] || ''}${m[3]} tokens`, ctx).length ? false : undefined;
    G.log(g, `${nameOfSrc(ctx)}: no ${m[3]} tokens.`);
  }],
  // Breaching Dragonstorm: "return this enchantment to its owner's hand"; Angelic Destiny: "return this card to its owner's hand".
  [/^return (?:this (?:enchantment|artifact|creature|card|aura)|it) to its owner's hand$/i, (g, m, ctx) => {
    const c = ctx.self;
    if (c && g.cards[c.iid] && (c.zone === 'battlefield' || c.zone === 'graveyard')) G.move(g, c.iid, 'hand');
  }, (m, ctx) => !!ctx.self],
  // Atsushi, Count on Luck, Parapet Thrasher: "Exile the top two cards of your library. Until the end of your next turn, you may play those cards." / "You may play it this turn."
  [/^exile the top (\w+) cards of your library$/i, (g, m) => {
    const ids = g.zones.library.slice(0, toNumber(m[1]));
    ids.forEach(iid => G.move(g, iid, 'exile'));
    g.lastExiledTop = ids[ids.length - 1];
    g.lastExiledIds = ids;
  }],
  // Advanced Reconstruction: "You may play the exiled card this turn."; Fateful Tempest: "… you may play the exiled cards".
  [/^(?:until the end of your next turn, you may play (?:those cards|them|the exiled cards|that card)|you may play (?:it|that card|the exiled card) this turn|you may play those cards until your next end step)$/i, (g, m, ctx) => {
    const ids = /those|them|cards/i.test(m[0]) ? g.lastExiledIds || [] : [g.lastExiledTop];
    const until = /next/i.test(m[0]) ? g.turn + 1 : g.turn;
    ids.map(iid => g.cards[iid]).filter(c => c && c.zone === 'exile').forEach(c => { c.playable = { until }; });
    G.log(g, `${nameOfSrc(ctx)}: you may play ${ids.length === 1 ? 'it' : 'them'} ${until > g.turn ? 'until the end of your next turn' : 'this turn'}.`);
  }],
  // Parapet Thrasher: "This creature deals 4 damage to each other opponent." (none other than the defending one here)
  [/^.+? deals \d+ damage to each other opponent$/i, () => {}],
  // Leyline Tyrant: "you may pay any amount of {R}. When you do, it deals that much damage to any target." (all the {R} you have)
  [/^(?:you may )?pay any amount of \{([WUBRG])\}\. when you do, it deals that much damage to any target$/i, (g, m, ctx) => {
    const k = m[1].toUpperCase();
    const n = g.mana[k] || 0;
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no {${k}} to pay.`);
    g.mana[k] = 0;
    ctx.target({ action: 'damage', n, what: 'any target' }, m[0], ctx.self);
  }, (m, ctx) => !!ctx.target],
  // Hazoret's Monument, Bitter Reunion: "you may discard a card. If you do, draw a card / two cards." (see settleIfYouDo)
  [/^discard up to one card to draw (\w+) cards?$/i, (g, m, ctx) => {
    const n = toNumber(m[1]);
    const spec = { from: 'hand', min: 0, max: 1, action: 'discard', title: `Discard a card to draw ${m[1]}`, drawFor: n };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    if (g.zones.hand.length) applyChoice(g, spec, [worstInHand(g)], ctx);
  }],
  // The Elder Dragon War: "Discard any number of cards, then draw that many cards." (g.wayCount: how many)
  // Opp throws away extra lands and what it can't cast for a while.
  // Cathartic Pyre: "Discard up to two cards, then draw that many cards."
  [/^discard (any number of|up to (\w+)) cards$/i, (g, m, ctx) => {
    const max = m[2] ? Math.min(toNumber(m[2]) || 0, g.zones.hand.length) : g.zones.hand.length;
    const spec = { from: 'hand', min: 0, max, action: 'discard', title: `Discard ${m[1]} cards` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const lands = permanents(g).filter(c => G.isLand(c)).length;
    const picks = g.zones.hand.filter(iid => { const c = g.cards[iid]; return G.isLand(c) ? lands >= 5 : cmcOfInst(c, ctx.defOf || (() => null)) > lands + 1; }).slice(0, max);
    applyChoice(g, spec, picks, ctx);
    G.log(g, `${nameOfSrc(ctx)}: discarded ${picks.length}.`);
  }],
  // A Class's "{1}{R}: Level 2" etc. (above); "This ability triggers only once each turn." (Exemplar of Light, see countersPut)
  [/^this ability triggers only once each turn$/i, () => {}],
  // Myriad (no other opponents here), Firemane Commando's "another player attacks …" (only you to attack).
  [/^they draw a card if none of those creatures attacked you$/i, () => {}],
  // "Tap enchanted creature" (Fall from Favor).
  [/^tap enchanted creature$/i, (g, m, ctx) => {
    const host = ctx.self && ((ctx.self.attachedTo && g.cards[ctx.self.attachedTo]) || (ctx.self.enchanting && otherOf(g, ctx) && otherOf(g, ctx).cards[ctx.self.enchanting.iid]));
    if (host) { host.tapped = true; host.tappedFor = null; }
  }, (m, ctx) => !!ctx.self],
  // Redemption Arc: "{1}{W}: Exile enchanted creature." (on either table)
  [/^exile enchanted creature$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const [t, host] = ctx.self.attachedTo && g.cards[ctx.self.attachedTo] ? [g, g.cards[ctx.self.attachedTo]]
      : ctx.self.enchanting && other && other.cards ? [other, other.cards[ctx.self.enchanting.iid]] : [null, null];
    if (!host || host.zone !== 'battlefield') return G.log(g, `${nameOfSrc(ctx)}: nothing to exile.`);
    G.move(t, host.iid, host.commander ? 'command' : 'exile');
    G.log(g, `${nameOfSrc(ctx)}: exiled ${host.name}.`);
  }, (m, ctx) => !!ctx.self],
  // A Siege's choice ("Khans — …", the mode you ticked), Serra's Emissary's card type, a Class's "{1}{R}: Level 2".
  [/^(\w+)\s*[—-]\s*(.+)$/, (g, m, ctx) => { ctx.self.chosenMode = m[1]; G.log(g, `${ctx.self.name}: chose ${m[1]}.`); },
    (m, ctx) => !!ctx.self && !!ctx.defOf && (siegeModes(ctx.self, ctx.defOf) || []).some(x => x.startsWith(m[1]))],
  [/^the chosen card type is (\w+)$/i, (g, m, ctx) => { ctx.self.chosenCardType = m[1].toLowerCase(); G.log(g, `${ctx.self.name}: chose ${m[1].toLowerCase()}.`); }, (m, ctx) => !!ctx.self],
  [/^level (\d+)$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    if ((ctx.self.level || 1) !== n - 1) { G.log(g, `${ctx.self.name} is level ${ctx.self.level || 1}, so it can't go to level ${n}.`); return; }
    ctx.self.level = n;
    G.log(g, `${ctx.self.name} is now level ${n}.`);
    // Cleric Class: "When this Class becomes level 3, return target creature card from your graveyard to the battlefield. You gain life equal
    // to that creature's toughness."
    const when = oracleText(ctx.self, defOfCtx(ctx)).split('\n').map(l => new RegExp(`^when this class becomes level ${n}, (.+?)\\.?$`, 'i').exec(plainLine(l))).find(Boolean);
    if (when) return runEffect(g, when[1], ctx).length ? undefined : undefined;
  }, (m, ctx) => !!ctx.self],
  // Cleric Class: "You gain life equal to that creature's toughness." (the card just returned: g.lastMoved)
  [/^you gain life equal to that (creature|card)'s (toughness|power|mana value)$/i, (g, m, ctx) => {
    const c = g.lastMoved;
    if (!c) return;
    const st = stats(c, factsOf(c, defOfCtx(ctx)));
    const n = Math.max(0, /mana/i.test(m[2]) ? cmcOfInst(c, defOfCtx(ctx)) : /power/i.test(m[2]) ? st.pow : st.tou);
    if (n) runEffect(g, `you gain ${n} life`, ctx);
  }],
  // Invincible Hymn: "Count the number of cards in your library. Your life total becomes that number."
  [/^your life total becomes the number of cards in your library$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    const who = isOpps(game, g) ? 'opp' : 'you';
    addLife(game, who, g.zones.library.length - lifeOf(game, who));
    G.log(g, `${nameOfSrc(ctx)}: life total is now ${g.zones.library.length}.`);
  }],
  // Gruff Triplets: "if it isn't a token, create two tokens that are copies of it"
  [/^if it isn't a token, create (\w+) tokens that are copies of it$/i, (g, m, ctx) => {
    if (!ctx.self || ctx.self.token || !g.cards[ctx.self.iid]) return;
    for (let i = 0; i < (toNumber(m[1]) || 0); i++) { const tok = G.copyAsToken(g, ctx.self.iid); if (tok && ctx.self.bot) tok.bot = ctx.self.bot; }
  }, (m, ctx) => !!ctx.self],
  // Gruff Triplets (dying): "put a number of +1/+1 counters equal to its power on each creature you control named Gruff Triplets"
  [/^put a number of ([\w+/-]+) counters equal to (its power|\d+) on each creature you control named (.+)$/i, (g, m, ctx) => {
    const me = ctx.dead || ctx.self;
    const n = /^\d+$/.test(m[2]) ? Number(m[2]) : me ? Math.max(0, num(factsOf(me, defOfCtx(ctx)).power)) : 0;
    creatures(g, c => c.name.toLowerCase() === m[3].toLowerCase() && c !== me).forEach(c => G.counter(g, c.iid, m[1].toLowerCase(), n, { effect: true }));
  }],
  // Finale of Devastation (see settleIfYouDo): the priciest creature card that fits (picked for you); X of 10 or more gives your creatures +X/+X and haste.
  [/^put the best creature card with mana value (\d+) or less from your library or graveyard onto the battlefield, pumping your team at (\d+) or more$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const x = Number(m[1]);
    const pick = [...g.zones.library, ...g.zones.graveyard].map(iid => g.cards[iid]).filter(c => c && G.isCreature(c) && cmcOfInst(c, defOf) <= x).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    const fromLibrary = pick && pick.zone === 'library';
    if (pick) G.move(g, pick.iid, 'battlefield', { put: true });
    if (fromLibrary) G.shuffle(g);
    if (x >= Number(m[2])) creatures(g).forEach(c => { pumpBy(c, x, x); c.pump.kw = [...new Set([...(c.pump.kw || []), 'haste'])]; });
    G.log(g, `${nameOfSrc(ctx)}: ${pick ? `${pick.name} onto the battlefield` : 'no creature card'}${x >= Number(m[2]) ? `; creatures get +${x}/+${x} and haste` : ''}.`);
  }],
  // Lazotep Quarry: "Exile target creature card with mana value X from your graveyard. Create a token that's a copy of it, except it's a 4/4
  // black Zombie." Eternalize (Fanatic of Rhonas, graveAbilities): the card itself.
  [/^zombify a creature card with mana value (\d+) from your graveyard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pick = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c && G.isCreature(c) && cmcOfInst(c, defOf) === Number(m[1])).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no creature card with mana value ${m[1]}.`);
    runEffect(g, 'create a 4/4 black zombie token copy of that card', Object.assign({}, ctx, { zombieOf: pick }));
  }],
  [/^create a 4\/4 black zombie token copy of (?:that card|this card)$/i, (g, m, ctx) => {
    const c = ctx.zombieOf || ctx.self;
    if (!c || !g.cards[c.iid]) return;
    if (c.zone !== 'exile') G.move(g, c.iid, 'exile');
    const tok = G.copyAsToken(g, c.iid);
    if (!tok) return;
    if (c.bot) tok.bot = { ...c.bot, power: '4', toughness: '4', pow: 4, tou: 4 };
    tok.basePT = '4/4';
    tok.tokenColors = ['B'];
    if (!/\bzombie\b/i.test(tok.typeLine)) tok.typeLine = `${tok.typeLine}${tok.typeLine.includes('—') ? '' : ' —'} Zombie`;
    G.log(g, `${nameOfSrc(ctx)}: a 4/4 black Zombie token copy of ${c.name}.`);
  }],
  // Rhys the Redeemed: "For each creature token you control, create a token that's a copy of that creature."
  // Second Harvest: "For each token you control, create a token that's a copy of that permanent."
  [/^for each (creature )?token you control, create a token that's a copy of that (?:creature|permanent)$/i, (g, m, ctx) => {
    const list = m[1] ? creatures(g, c => c.token) : permanents(g).filter(c => c.token);
    list.forEach(c => { const tok = G.copyAsToken(g, c.iid); if (tok && c.bot) tok.bot = c.bot; });
    G.log(g, `${nameOfSrc(ctx)}: copied ${list.length} creature token${list.length === 1 ? '' : 's'}.`);
  }],
  // Lathiel: "distribute up to that many +1/+1 counters among any number of other target creatures" (that many: the life gained this turn)
  [/^distribute up to that many ([\w+/-]+) counters among any number of other target creatures$/i, (g, m, ctx) => {
    const n = g.gainTurn === g.turn ? g.gainedLife || 0 : 0;
    const eff = { action: 'counter', n: 1, kind: m[1].toLowerCase(), what: 'creature', kw: [], another: true, exclude: ctx.self && ctx.self.iid };
    const game = gameOf(g, ctx) || g;
    for (let i = 0; i < n; i++) {
      if (ctx.target) ctx.target(eff, m[0], ctx.self);
      else autoTarget(game, g, ctx.self || { name: nameOfSrc(ctx) }, eff, defOfCtx(ctx)); // no one to ask: picked for the table's side
    }
  }],
  // Electro, Assaulting Battery: "you may pay {X}. When you do, he deals X damage to target player." You pick how much of what you can pay (all
  // of it, or {1}); Opp pays all it can. (one opponent: the damage goes to them)
  [/^you may pay \{x\} to do "(?:he|she|it|this creature|.+?) deals x damage to target (?:player|opponent)"$/i, (g, m, ctx) => {
    let n = 0;
    while (n < 30 && affordable(g, `{${n + 1}}`, 0)) n++;
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no mana to pay for X.`);
    const pay = k => `pay {${k}}: it deals ${k} damage to each opponent`;
    if (ctx.chooseModes) { ctx.chooseModes([pay(n), ...(n > 1 ? [pay(1)] : []), "Don't pay"], 1, ctx.self); return 'pause'; }
    runEffect(g, pay(n), ctx);
  }, (m, ctx) => !!ctx.hitOpps],
  // Flameblast Dragon: "you may pay {X}{R}. If you do, it deals X damage to any target."; Elenda and Azor: "you may pay {X}{W}{U}{B}. If you
  // do, draw X cards." (settleIfYouDo: 'you may pay {X}{R} to do "…"') As Electro's: the most X you can pay (or 1); Opp pays all it can.
  [/^you may pay \{x\}((?:\{[^}x]+\})*) to do "(.+?)\.?"$/i, (g, m, ctx) => {
    let n = 0;
    while (n < 30 && affordable(g, `{${n + 1}}${m[1]}`, 0)) n++;
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no mana to pay for X.`);
    const pay = k => `pay {${k}}${m[1]}: ${m[2].replace(/\bx\b/gi, String(k))}`;
    if (ctx.chooseModes) { ctx.chooseModes([pay(n), ...(n > 1 ? [pay(1)] : []), "Don't pay"], 1, ctx.self); return 'pause'; }
    runEffect(g, pay(n), ctx);
  }, (m, ctx) => canRunAll(m[2].replace(/\bx\b/gi, '1'), ctx)],
  // "You may pay 3 life to do "draw 3 cards"" (see settleIfYouDo): you're asked (ctx.chooseModes); Opp pays when it can.
  [/^you may pay (?!(?:\{E\}\s*)+ to do )(.+?) to do "(.+)"$/i, (g, m, ctx) => { // energy: "pay energy N to do" (settleEnergy)
    if (ctx.chooseModes) { ctx.chooseModes([`Pay ${m[1]}: ${m[2]}`, "Don't pay"], 1, ctx.self); return 'pause'; }
    const life = /^(\w+) life$/i.exec(m[1]);
    if (life ? g.life <= toNumber(life[1]) + 5 : !affordable(g, m[1], 0)) return G.log(g, `${nameOfSrc(ctx)}: didn't pay ${m[1]}.`);
    runEffect(g, `pay ${m[1]}: ${m[2]}`, ctx);
  }, (m, ctx) => canRunAll(m[2], ctx)],
  [/^pay (\w+ life|(?:\{[^}]+\})+): (.+)$/i, (g, m, ctx) => {
    const life = /^(\w+) life$/i.exec(m[1]);
    if (life) g.life -= toNumber(life[1]);
    else if (!G.autoPay(g, m[1])) return G.log(g, `${nameOfSrc(ctx)}: not enough untapped mana for ${m[1]}, so nothing happened.`);
    G.log(g, `${nameOfSrc(ctx)}: paid ${m[1]}.`);
    const left = runEffect(g, m[2], ctx);
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }],
  [/^don't pay$/i, () => {}],
  // Past in Flames: "Each instant and sorcery card in your graveyard gains flashback until end of turn. The flashback cost is equal to its mana cost."
  [/^each instant and sorcery card in your graveyard gains flashback until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const cards = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c && /\b(instant|sorcery)\b/i.test(front(c.typeLine)));
    cards.forEach(c => { const f = factsOf(c, defOf); c.tempFlashback = f.manaCost || f.cost || '{0}'; });
    G.log(g, `${nameOfSrc(ctx)}: ${cards.length} instant and sorcery card${cards.length === 1 ? '' : 's'} in the graveyard gained flashback this turn.`);
  }],
  [/^the flashback cost is equal to its mana cost$/i, () => {}],
  // Echo (phaseTriggers): you're asked; Opp pays when it can.
  [/^echo ((?:\{[^}]+\})+)$/i, (g, m, ctx) => {
    if (ctx.chooseModes) { ctx.chooseModes([`Pay ${m[1]}: keep it`, 'Sacrifice this creature'], 1, ctx.self); return 'pause'; }
    runEffect(g, affordable(g, m[1], 0) ? `pay ${m[1]}: keep it` : 'sacrifice this creature', ctx);
  }, (m, ctx) => !!ctx.self],
  [/^keep it$/i, () => {}],
  // Sarulf (settleWolves): you're asked; Opp does it when it exiles more of yours than of its own (by mana value).
  [/^you may remove all ([\w+/-]+) counters from this creature to exile each other nonland permanent with mana value up to that many$/i, (g, m, ctx) => {
    const n = ((ctx.self && ctx.self.counters) || {})[m[1].toLowerCase()] || 0;
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} counters to remove.`);
    const eff = `remove all ${m[1]} counters from this creature: exile each other nonland permanent with mana value ${n} or less`;
    if (ctx.chooseModes) { ctx.chooseModes([eff.replace(/^remove/, 'Remove'), "Don't remove"], 1, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    const lost = t => (t ? permanents(t).filter(c => c !== ctx.self && !G.isLand(c) && cmcOfInst(c, defOf) <= n).reduce((k, c) => k + cmcOfInst(c, defOf) + 1, 0) : 0);
    if (lost(o) > lost(g)) runEffect(g, eff, ctx);
    else G.log(g, `${nameOfSrc(ctx)}: kept its counters.`);
  }, (m, ctx) => !!ctx.self],
  [/^remove all ([\w+/-]+) counters from this creature: exile each other nonland permanent with mana value (\d+) or less$/i, (g, m, ctx) => {
    const kind = m[1].toLowerCase();
    if (ctx.self && ctx.self.counters) ctx.self.counters = { ...ctx.self.counters, [kind]: 0 };
    const defOf = defOfCtx(ctx);
    const n = Number(m[2]);
    let k = 0;
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      for (const c of permanents(t).filter(p => p !== ctx.self && !G.isLand(p) && cmcOfInst(p, defOf) <= n)) { G.move(t, c.iid, c.commander ? 'command' : 'exile'); k++; }
    }
    G.log(g, `${nameOfSrc(ctx)}: removed its counters and exiled ${k} other nonland permanent${k === 1 ? '' : 's'} with mana value ${n} or less.`);
  }],
  [/^don't remove$/i, () => {}],
  // Packsong Pup: "you gain life equal to its power" (filled in when it died)
  [/^you gain life equal to (\d+)$/i, (g, m, ctx) => { runEffect(g, `you gain ${m[1]} life`, ctx); }],
  // Cemetery Prowler (settleWolves): the card goes under it (exiledWith), an opponent's creature card first.
  [/^exile a card from a graveyard with this creature$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const pool = [o, g].filter(t => t && t.zones).flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c);
    const pick = pool.find(x => x.t !== g && G.isCreature(x.c)) || pool.find(x => x.t !== g) || pool.find(x => G.isCreature(x.c)) || pool[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no card in a graveyard to exile.`);
    G.move(pick.t, pick.c.iid, 'exile');
    pick.c.exiledWith = ctx.self && ctx.self.iid;
    G.log(g, `${nameOfSrc(ctx)}: exiled ${pick.c.name} from ${pick.t === g ? 'your' : "Opp's"} graveyard.`);
  }, (m, ctx) => !!ctx.self],
  // Moonlight Hunt (settleWolves): "Wolfs and Werewolfs you control deal damage equal to their power to target creature you don't control"
  [/^(\w+?)s and (\w+?)s you control deal damage equal to their power to target creature you don't control$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const n = creatures(g, c => isA(c, m[1]) || isA(c, m[2])).reduce((k, c) => k + Math.max(0, hitOf(stats(c, factsOf(c, defOf)))), 0);
    if (!n) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]}s or ${m[2]}s to deal damage.`);
    ctx.target({ action: 'damage', n, what: "creature you don't control" }, m[0], ctx.self || { name: nameOfSrc(ctx) });
  }, (m, ctx) => !!ctx.target],
  // Master of the Wild Hunt (settleWolves): the untapped Wolves tap and deal their total power to the target; it deals its power back to
  // one of them (the first it can kill).
  [/^tap your untapped (\w+?)s to fight target creature$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const pack = creatures(g, c => !c.tapped && isA(c, m[1]));
    if (!pack.length) return G.log(g, `${nameOfSrc(ctx)}: no untapped ${m[1]}s.`);
    pack.forEach(c => { c.tapped = true; });
    const n = pack.reduce((k, c) => k + Math.max(0, hitOf(stats(c, factsOf(c, defOf)))), 0);
    const o = otherOf(g, ctx);
    const big = o ? Math.max(0, ...creatures(o).map(c => stats(c, factsOf(c, defOf)).pow)) : 0;
    const back = pack.slice().sort((a, b) => stats(a, factsOf(a, defOf)).tou - stats(b, factsOf(b, defOf)).tou).find(c => stats(c, factsOf(c, defOf)).tou <= big) || pack[0];
    ctx.target({ action: 'damage', n, what: 'creature an opponent controls', srcIid: back.iid, fightBack: back.iid }, m[0], ctx.self);
  }, (m, ctx) => !!ctx.target],
  // Spit Flame (from your graveyard): "return this card from your graveyard to your hand".
  [/^return this card from your graveyard to your hand$/i, (g, m, ctx) => {
    if (ctx.self.zone !== 'graveyard') return;
    G.move(g, ctx.self.iid, 'hand');
  }, (m, ctx) => !!ctx.self && !!ctx.self.iid],
  // Decree of Savagery: "Put four +1/+1 counters on each creature you control."
  [new RegExp(`^put ${COUNT} ([\\w+/-]+) counters? on each (other )?(.+?) you control$`, 'i'), (g, m, ctx) => counterEach(g, ctx.self || { name: 'Effect' }, m[0], 'resolves'), m => !/attacking/i.test(m[4])],
  // Soul Snuffers, Black Sun's Zenith: "Put a -1/-1 counter on each creature."; Midnight Banshee: "… on each nonblack creature"; Carnifex
  // Demon: "… on each other creature"; Archfiend of Ifnir: "… on each creature your opponents control". Every table (or the other one).
  [new RegExp(`^put ${COUNT} ([\\w+/-]+) counters? on each (other )?(.+?)( your opponents control)?$`, 'i'), (g, m, ctx) => {
    const n = toNumber(m[1]);
    const kind = m[2].toLowerCase();
    const o = otherOf(g, ctx);
    let k = 0;
    (m[5] ? [o] : [g, o]).filter(Boolean).forEach(t => creatures(t, c => !(m[3] && ctx.self && c === ctx.self) && cardFits(c, m[4])).forEach(c => { G.counter(t, c.iid, kind, n, { effect: true }); k++; }));
    G.log(g, `${nameOfSrc(ctx)}: ${n} ${kind} counter${n === 1 ? '' : 's'} on each of ${k} creature${k === 1 ? '' : 's'}.`);
  }, m => !!toNumber(m[1]) && /\bcreatures?$/i.test(m[4]) && !/\b(you control|attacking|blocking|target)\b/i.test(m[4])],
  // Black Sun's Zenith: "Shuffle Black Sun's Zenith into its owner's library."
  [/^shuffle (.+?) into its owner's library$/i, (g, m, ctx) => {
    if (!g.cards[ctx.self.iid]) return;
    G.move(g, ctx.self.iid, 'library');
    G.shuffle(g);
    G.log(g, `${ctx.self.name} was shuffled into the library.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Kher Keep: "Create a 0/1 red Kobold creature token named Kobolds of Kher Keep."
  [/^(create .+? creature tokens?) named (.+)$/i, (g, m, ctx) => {
    const before = g.zones.battlefield.length;
    if (triggerTokens(g, ctx.self || { name: 'Effect' }, m[1], 'effect') === null) return false;
    g.zones.battlefield.slice(before).forEach(iid => { g.cards[iid].name = m[2]; });
  }, m => TOKEN_TEXT.test(m[1])],
  // Restless lands: "Until end of turn, this land becomes a 2/3 white and blue Bird creature with flying. It's still a land."
  [/^until end of turn, (.+?) becomes an? (\d+)\/(\d+) ([a-z ]+?) creature(?: with (.+?))?$/i, (g, m, ctx) => {
    const words = m[4].split(/\s+/).filter(w => w && w !== 'and' && !(w.toLowerCase() in COLOR_WORDS));
    const quoted = [...String(m[5] || '').matchAll(/"([^"]+)"/g)].map(q => q[1].replace(/\.$/, ''));
    // "During your turn, this creature has first strike." (it attacks on your turn)
    const kw = kwWords(String(m[5] || '').replace(/"[^"]*"/g, '')).concat(quoted.flatMap(q => (/^during your turn, this creature has (.+)$/i.exec(q) || [])[1] ? kwWords(/^during your turn, this creature has (.+)$/i.exec(q)[1]) : []));
    ctx.self.becomes = { pt: `${m[2]}/${m[3]}`, types: words.map(w => w.toLowerCase()), kw, turn: g.turn };
    G.log(g, `${ctx.self.name} is a ${m[2]}/${m[3]} ${words.join(' ')} creature until end of turn.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  [/^it's still a land$/i, () => {}],
  // Fabled Passage: "Then if you control four or more lands, untap that land." (the one it found)
  [/^untap that land$/i, (g, m, ctx) => {
    const land = g.cards[g.lastLandIn] && g.cards[g.lastLandIn].zone === 'battlefield' ? g.cards[g.lastLandIn] : null;
    if (!land) return;
    land.tapped = false;
    land.tappedFor = null;
    G.log(g, `Untapped ${land.name}.`);
  }],
  // Desert: "Activate only during the end of combat step." (you keep to it)
  [/^activate only during the end of combat step$/i, () => {}],
  // Checked before it's activated (app.js): Tamiyo's Logbook's discount, Endless Atlas's and Speaker of the Heavens' "Activate only if …".
  [/^this ability costs \{\d+\} less to activate for each (?:other )?\w+(?: creature)? you control$/i, () => {}],
  [/^this ability costs \{\d+\} less to activate for each [\w+/-]+ counter on (?:this \w+|it)$/i, () => {}], // Exploding Barrel (app.js: ab.lessCounter)
  [/^this ability costs \{\d+\} (?:more to activate for each card in your hand|less to activate for each .+? cards? in your graveyard)$/i, () => {}], // Loreseeker's Stone, Pteramander (app.js: ab.moreHand, ab.lessGrave)
  [/^activate only if (.+?)(?: and only as a sorcery)?$/i, () => {}, m => condition(null, m[1]) !== null],
  // Windcrag Siege (Jeskai): "create a 1/1 red Goblin creature token. It gains lifelink and haste until end of turn." (the token)
  [/^it gains (.+?) until end of turn$/i, (g, m, ctx) => {
    const tok = g.cards[ctx.made[ctx.made.length - 1]];
    if (!tok) return;
    tok.pump = { pow: 0, tou: 0, ...tok.pump, kw: [...new Set([...((tok.pump && tok.pump.kw) || []), ...kwWords(m[1])])] };
  }, (m, ctx) => !!ctx.made && ctx.made.length > 0 && kwWords(m[1]).length > 0],
  // Zaxara: "create a 0/0 green Hydra creature token, then put X +1/+1 counters on it" (the token; X filled in).
  [new RegExp(`^put ${COUNT} ([\\w+/-]+) counters? on it$`, 'i'), (g, m, ctx) => {
    const tok = g.cards[ctx.made[ctx.made.length - 1]];
    if (tok) G.counter(g, tok.iid, m[2].toLowerCase(), toNumber(m[1]), { effect: true });
  }, (m, ctx) => !!ctx.made && ctx.made.length > 0],
  // Harnfel, Jeska's Will (see settleIfYouDo): "Exile the top two cards of your library. You may play those cards this turn."
  [/^exile the top (\w+) cards? of your library to play this turn$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    ids.forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].playable = {}; });
    if (ids.length) G.log(g, `${nameOfSrc(ctx)}: exiled ${ids.map(iid => g.cards[iid].name).join(', ')} (playable this turn).`);
  }, m => !!toNumber(m[1])],
  // Outpost Siege (Khans): "exile the top card of your library. Until end of turn, you may play that card."
  [/^exile the top card of your library$/i, g => {
    const top = g.cards[g.zones.library[0]];
    if (!top) return;
    G.move(g, top.iid, 'exile');
    g.lastExiledTop = top.iid;
    g.lastMoved = top; // "If it's a Goblin creature card, …"
  }],
  // Rundvelt Hordemaster: "you may cast that card until the end of your next turn".
  [/^you may cast that card until the end of your next turn$/i, g => { const c = g.cards[g.lastExiledTop]; if (c && c.zone === 'exile') c.playable = { until: g.turn + 1 }; }],
  [/^until end of turn, you may play that card$/i, (g, m, ctx) => {
    const c = g.cards[g.lastExiledTop];
    if (!c || c.zone !== 'exile') return;
    c.playable = { turn: g.turn };
    G.log(g, `${nameOfSrc(ctx)}: you may play ${c.name} from exile this turn.`);
  }],
  // Hideaway 4 (Mosswort Bridge): look at the top four, exile one face down, the rest on the bottom.
  [/^hideaway (\d+)$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, Number(m[1]));
    const spec = { from: 'library', ids, min: Math.min(1, ids.length), max: 1, action: 'hideaway', title: `Hideaway: exile one of the top ${m[1]} face down` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }, (m, ctx) => !!ctx.self],
  // Mosswort Bridge: "You may play the exiled card without paying its mana cost if creatures you control have total power 10 or greater."
  [/^you may play the exiled card without paying its mana cost if (.+)$/i, (g, m, ctx) => {
    if (!condition(g, m[1], ctx)) return G.log(g, `${ctx.self.name}: not yet (${m[1]}).`);
    const c = Object.values(g.cards).find(x => x.zone === 'exile' && x.exiledWith === ctx.self.iid);
    if (!c) return G.log(g, `${ctx.self.name}: no card exiled with it.`);
    c.faceDown = false;
    delete c.exiledWith;
    if (G.isLand(c)) G.move(g, c.iid, 'battlefield', { put: true });
    else { c.freeCast = true; G.move(g, c.iid, 'battlefield', { cast: true }); }
    G.log(g, `${ctx.self.name}: played ${c.name} for free.`);
  }, (m, ctx) => !!ctx.self && condition(null, m[1], ctx) !== null],
  // Fact or Fiction: "Reveal the top five cards of your library. An opponent separates those cards
  // into two piles. Put one pile into your hand and the other into your graveyard." Opp splits off
  // the best card; you pick the pile (ctx.chooseModes).
  [/^reveal the top (\w+) cards of your library\. an opponent separates those cards into two piles\. put one pile into your hand and the other into your graveyard$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const top = g.zones.library.slice(0, toNumber(m[1]));
    if (!top.length) return;
    const sorted = [...top].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf));
    const piles = [[sorted[0]], sorted.slice(1)];
    g.piles = piles;
    const label = (p, i) => `Take pile ${i + 1}: ${p.map(iid => g.cards[iid].name).join(', ') || 'nothing'}`;
    if (ctx.chooseModes) { ctx.chooseModes(piles.map(label), 1, ctx.self); return 'pause'; }
    runEffect(g, label(piles[1], 1), ctx); // the bigger pile
  }],
  [/^take pile (\d)\b.*$/i, (g, m) => {
    const piles = g.piles || [];
    const keep = piles[Number(m[1]) - 1] || [];
    piles.flat().forEach(iid => { if (g.cards[iid] && g.cards[iid].zone === 'library') G.move(g, iid, keep.includes(iid) ? 'hand' : 'graveyard'); });
    delete g.piles;
  }],
  // Berserker's Frenzy: "1—14 | Choose any number of creatures. They block this turn if able." and
  // "15—20 | You choose which creatures block this turn and how those creatures block." (the
  // opponent's creatures: all of them must block, or they block the way that's worst for them)
  [/^choose any number of creatures\. they block this turn if able$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t) return false;
    t.forcedBlock = { turn: g.turn, all: true };
    G.log(g, `${nameOfSrc(ctx)}: the opponent's creatures must block this turn if able.`);
  }, (m, ctx) => !!ctx.other],
  [/^you choose which creatures block this turn and how those creatures block$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t) return false;
    t.forcedBlock = { turn: g.turn, worst: true };
    G.log(g, `${nameOfSrc(ctx)}: you choose how the opponent's creatures block this turn (each one that would die without killing blocks).`);
  }, (m, ctx) => !!ctx.other],
  // Magmaquake, Chain Reaction, Radiant Flames, Klauth's Will: "… deals 3 damage to each creature (without flying) (and each planeswalker)".
  // Breath Weapon: "… to each non-Dragon creature"; The Elder Dragon War: "… to each creature and each opponent".
  [/^.+? deals (\d+) damage to each (creature|creature without flying|creature with flying|other creature|non-\w+ creature|untapped creature)( and each planeswalker)?( and each opponent)?$/i, (g, m, ctx) => {
    const kind = m[2].toLowerCase();
    const not = /^non-(\w+) creature$/.exec(kind);
    damageEach(g, ctx, Number(m[1]), (c, st) => (not ? !isA(c, not[1]) : kind === 'untapped creature' ? !c.tapped : kind === 'creature without flying' ? !st.kw.has('flying') : kind === 'creature with flying' ? st.kw.has('flying')
      : !(kind === 'other creature' && ctx.self && c.iid === ctx.self.iid)), { walkers: !!m[3], what: kind + (m[3] ? ' and planeswalker' : '') });
    if (m[4]) ctx.hitOpps(Number(m[1]), true);
  }, (m, ctx) => !m[4] || !!ctx.hitOpps],
  // Village Pillagers: "it deals 1 damage to each creature your opponents control" (wither: creatureDamaged).
  // Volcanic Torrent: "… to each creature and planeswalker your opponents control" (X filled in).
  [/^.+? deals (\d+) damage to each creature( and planeswalker)? your opponents control$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (o && o.zones) damageEach(g, ctx, Number(m[1]), () => true, { only: o, walkers: !!m[2], what: `creature${m[2] ? ' and planeswalker' : ''} your opponents control` });
  }, (m, ctx) => !!ctx.other],
  // Thundermaw Hellkite: "it deals 1 damage to each creature with flying your opponents control. Tap those creatures." (settleScd joins them)
  [/^.+? deals (\d+) damage to each creature with (\w+) your opponents control( and taps them)?$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    if (!o || !o.zones) return;
    const kw = m[2].toLowerCase();
    const has = c => stats(c, factsOf(c, defOfCtx(ctx))).kw.has(kw);
    damageEach(g, ctx, Number(m[1]), (c, st) => st.kw.has(kw), { only: o, what: `creature with ${kw} your opponents control` });
    if (m[3]) creatures(o, has).forEach(c => { c.tapped = true; c.tappedFor = null; });
  }, (m, ctx) => !!ctx.other],
  // Lavalanche: "deals X damage to target player or planeswalker and each creature that player … controls" (the opponent).
  [/^.+? deals (\d+) damage to target player or planeswalker and each creature that player or that planeswalker's controller controls$/i, (g, m, ctx) => {
    const n = Number(m[1]);
    ctx.hitOpps(n, true);
    const t = otherOf(g, ctx);
    if (t) damageEach(g, ctx, n, () => true, { only: t });
    else G.log(g, `${nameOfSrc(ctx)}: ${n} damage to each creature that player controls (they do that on their side).`);
  }, (m, ctx) => !!ctx.hitOpps],
  // Archon of Cruelty: "target opponent sacrifices a creature or planeswalker of their choice, discards a card, and loses 3 life".
  [new RegExp(`^target opponent sacrifices ${COUNT} (.+?) of their choice, discards ${COUNT} cards?, and loses ${COUNT} life$`, 'i'), (g, m, ctx) => {
    ctx.oppsSacrifice(toNumber(m[1]), singular(m[2]).replace(/\bplaneswalkers\b/, 'planeswalker'));
    ctx.oppsDiscard(toNumber(m[3]));
    (ctx.hitTarget || ctx.hitOpps)(toNumber(m[4]));
  }, (m, ctx) => !!ctx.oppsSacrifice && !!ctx.oppsDiscard && !!(ctx.hitTarget || ctx.hitOpps)],
  // Archfiend of Despair: "each opponent loses life equal to the life that player lost this turn".
  [/^each opponent loses life equal to the life that player lost this turn$/i, (g, m, ctx) => {
    const t = otherOf(g, ctx);
    if (!t) return false;
    const n = t.lostLife || 0;
    if (n) ctx.hitOpps(n);
    G.log(g, `${nameOfSrc(ctx)}: the opponent lost ${n} life this turn, so they lose ${n} more.`);
  }, (m, ctx) => !!ctx.hitOpps && !!ctx.other],
  // Currency Converter: "Put a card exiled with this artifact into its owner's graveyard. If it's a land
  // card, create a Treasure token. If it's a nonland card, create a 2/2 black Rogue creature token."
  [/^put a card exiled with this (?:artifact|permanent) into its owner's graveyard\. if it's a land card, (.+?)\. if it's a nonland card, (.+)$/i, (g, m, ctx) => {
    const spec = { from: 'exile', exiledWith: ctx.self.iid, min: 1, max: 1, action: 'toGrave', then: { land: m[1], nonland: m[2] }, title: `Put a card exiled with ${ctx.self.name} into the graveyard` };
    if (!choiceIds(g, spec, ctx).length) return G.log(g, `${ctx.self.name}: no cards exiled with it.`);
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }, (m, ctx) => !!ctx.self],
  // The Ur-Sphinx: "For each player, you may cast a card that player milled this way without paying
  // its mana cost." You pick from yours, then from theirs (ctx.choose); Opp takes the priciest of each.
  [/^for each player, you may cast a card that player milled this way without paying its mana cost$/i, (g, m, ctx) => {
    const other = otherOf(g, ctx);
    const pick = (t, side) => ({ from: 'graveyard', side, ids: (t.lastMilled || []).filter(iid => t.cards[iid] && t.cards[iid].zone === 'graveyard' && !G.isLand(t.cards[iid])),
      min: 0, max: 1, action: 'cast', title: `Cast a card ${side === 'theirs' ? 'the opponent' : 'you'} milled, for free` });
    const specs = [pick(g, 'mine'), ...(other ? [pick(other, 'theirs')] : [])].filter(sp => sp.ids.length);
    if (!specs.length) return G.log(g, `${nameOfSrc(ctx)}: no spells were milled.`);
    if (ctx.choose) { specs.forEach(sp => ctx.choose(sp, ctx.self)); return 'pause'; }
    specs.forEach(sp => autoChoice(g, sp, ctx));
  }],
  // Maddening Hex: "This Aura deals damage to that player equal to the result. Then attach this Aura to another one of your opponents chosen at random."
  [/^this aura deals damage to that player equal to the result$/i, (g, m, ctx) => { if (ctx.roll) ctx.hitOpps(ctx.roll, true); }, (m, ctx) => !!ctx.hitOpps],
  [/^then attach this aura to another one of your opponents chosen at random$/i, (g, m, ctx) => {
    if (!otherOf(g, ctx)) G.log(g, `${nameOfSrc(ctx)}: move it to another opponent at random (do that by hand).`);
  }],
  // Painful Truths: "You draw X cards and lose X life" (X filled in).
  [new RegExp(`^(?:you )?draw ${COUNT} cards? and lose ${COUNT} life$`, 'i'), (g, m) => { G.drawCards(g, toNumber(m[1])); g.life -= toNumber(m[2]); }],
  // Dreadhorde Invasion: "amass Zombies 1": +1/+1 counters on your Army, made first (a 0/0 black Zombie Army) if you have none.
  [/^amass (?:(\w+) )?(\d+)$/i, (g, m, ctx) => {
    const type = m[1] ? singular(m[1]).replace(/^\w/, ch => ch.toUpperCase()) : '';
    let army = creatures(g, c => isA(c, 'army'))[0];
    if (!army) {
      army = G.createToken(g, { custom: true, name: `${type} Army`.trim(), typeLine: `Token Creature — ${`${type} Army`.trim()}`, pt: '0/0', text: '' }, { quiet: true });
      tokenFacts(g, ctx, army, '0/0', ['B']);
    } else if (type && !isA(army, type)) army.extraTypes = [...(army.extraTypes || []), type.toLowerCase()];
    G.counter(g, army.iid, '+1/+1', Number(m[2]), { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: amassed ${m[2]} (${army.name} has ${(army.counters || {})['+1/+1'] || 0} +1/+1 counters).`);
  }],
  // Sunfall: "Incubate X": an Incubator artifact token with X +1/+1 counters and "{2}: Transform this artifact."
  [/^incubate (\d+)$/i, (g, m, ctx) => {
    const tok = G.createToken(g, { custom: true, name: 'Incubator', typeLine: 'Token Artifact — Incubator', pt: '', text: '{2}: Transform this artifact.' }, { quiet: true });
    tokenFacts(g, ctx, tok, '', []);
    if (Number(m[1])) G.counter(g, tok.iid, '+1/+1', Number(m[1]), { effect: true });
    G.log(g, `${nameOfSrc(ctx)}: incubated ${m[1]}.`);
  }],
  // Etali, Primal Conqueror: "{9}{G/P}: Transform Etali." Its back face's text (faceOracle) and power and toughness (the card's backPT).
  [/^transform (.+)$/i, (g, m, ctx) => { transformNow(g, ctx.self, defOfCtx(ctx)); }, (m, ctx) => !!ctx.self && / \/\/ /.test(ctx.self.name || '') && isSelf(m[1], ctx.self)],
  // Tamiyo, Inquisitive Student; Grist, Voracious Larva: "exile Tamiyo, then return her to the battlefield transformed under her owner's control"
  [/^exile (.+?) and return (?:it|him|her) transformed$/i, (g, m, ctx) => {
    const t = ctx.self;
    if (!t || t.zone !== 'battlefield') return;
    G.move(g, t.iid, 'exile');
    G.move(g, t.iid, 'battlefield', { put: true });
    transformNow(g, t, defOfCtx(ctx));
  }, (m, ctx) => !!ctx.self && / \/\/ /.test(ctx.self.name || '') && isSelf(m[1], ctx.self)],
  // Cecil, Dark Knight: "… untap Cecil and transform it."
  [/^untap (.+?) and transform (?:it|him|her)$/i, (g, m, ctx) => {
    ctx.self.tapped = false;
    runEffect(g, `transform ${m[1]}`, ctx);
  }, (m, ctx) => !!ctx.self && / \/\/ /.test(ctx.self.name || '') && isSelf(m[1], ctx.self)],
  // Etali, Primal Sickness: "Whenever Etali deals combat damage to a player, they get that many poison counters." (hitTrigger fills it in)
  [/^(?:they get|that player gets) (\w+) poison counters?$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const n = toNumber(m[1]) || 0;
    if (!o || !n) return;
    o.poison = (o.poison || 0) + n;
    G.log(g, `${nameOfSrc(ctx)}: ${n} poison counter${n === 1 ? '' : 's'} (now ${o.poison}).`);
  }],
  // The Incubator turns into a 0/0 Phyrexian artifact creature (its counters stay).
  [/^transform this (?:artifact|token)$/i, (g, m, ctx) => {
    const t = ctx.self;
    Object.assign(t, { name: 'Phyrexian', typeLine: 'Token Artifact Creature — Phyrexian', custom: { pt: '0/0', text: '' } });
    if (t.bot) t.bot = { ...t.bot, power: '0', toughness: '0' };
    G.log(g, `The Incubator transformed into a ${stats(t, factsOf(t, defOfCtx(ctx))).pow}/${stats(t, factsOf(t, defOfCtx(ctx))).tou} Phyrexian.`);
  }, (m, ctx) => !!ctx.self && !!ctx.self.token && /incubator/i.test(ctx.self.typeLine || '')],
  // Plan for All Outcomes, Fatehold Charm: "Empower Jace 2": loyalty counters on your Jace token (made first if you have none).
  [/^empower jace (\d+)$/i, (g, m, ctx) => {
    let jace = permanents(g).find(c => c.token && isA(c, 'jace') && isPlaneswalker(c));
    if (!jace) {
      jace = G.createToken(g, { custom: true, name: 'Jace', typeLine: 'Token Planeswalker — Jace', pt: '', text: '−1: Surveil 1.\n−3: Draw a card.', loyalty: 0 }, { quiet: true });
      jace.tokenColors = ['U'];
      tokenFacts(g, ctx, jace, '', ['U']);
    }
    G.counter(g, jace.iid, 'loyalty', Number(m[1]));
    G.log(g, `${nameOfSrc(ctx)}: empowered Jace ${m[1]} (loyalty ${jace.counters.loyalty}).`);
  }],
  // Elspeth, Sun's Champion: "You get an emblem with "Creatures you control get +2/+2 and have flying."" (read like a permanent's line)
  [/^you get an emblem with "(.+)"$/i, (g, m, ctx) => {
    g.emblems = [...(g.emblems || []), { text: m[1], from: nameOfSrc(ctx) }];
    G.log(g, `${nameOfSrc(ctx)}: you got an emblem with "${m[1]}"`);
  }],
  // Jared Carthalion: "Create a 3/3 Kavu creature token with trample that's all colors."
  [/^(create .+? creature tokens?(?: with .+?)?) that's all colors$/i, (g, m, ctx) => {
    const before = g.zones.battlefield.length;
    if (triggerTokens(g, ctx.self || { name: 'Effect' }, m[1], 'effect') === null) return false;
    g.zones.battlefield.slice(before).forEach(iid => { g.cards[iid].tokenColors = WUBRG; });
  }, m => TOKEN_TEXT.test(m[1])],
  // Venser: "Copy target instant or sorcery spell an opponent controls twice." (Opp's spell waiting for your answer)
  [/^you may choose new targets for the copies$/i, () => {}],
  [/^copy target instant or sorcery spell an opponent controls twice$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const spell = game && game.bot && game.bot.s.stack && game.bot.s.cards[game.bot.s.stack.iid];
    if (!spell) { G.log(g, `${nameOfSrc(ctx)}: no instant or sorcery of an opponent's to copy.`); return; }
    const text = spellText(spell, defOfCtx(ctx));
    for (let i = 0; i < 2; i++) {
      const left = runEffect(g, text, Object.assign({}, ctx, { self: { name: `Copy of ${spell.name}` } }));
      if (left.length) G.log(g, `Copy of ${spell.name}: do by hand: ${left.join('; ')}.`);
    }
  }, (m, ctx) => !!ctx.other],
  // Avacyn, Angel of Horror: "return that card to the battlefield under your control at the beginning of the next end step";
  // Rienne: "return it to its owner's hand at the beginning of the next end step" (the creature that died, ctx.dead).
  [/^return (?:that card|it) to (the battlefield under your control|its owner's hand) at the beginning of the next end step$/i, (g, m, ctx) => {
    const dead = ctx.dead;
    if (!dead || !dead.iid || dead.token) return;
    atNextEnd(gameOf(g, ctx) || g, g, { back: dead.iid, to: /hand/i.test(m[1]) ? 'hand' : 'battlefield', why: nameOfSrc(ctx) });
    G.log(g, `${nameOfSrc(ctx)}: ${dead.name} returns at the beginning of the next end step.`);
  }, (m, ctx) => !!ctx.dead],
  // Synthetic Destiny: "At the beginning of the next end step, reveal cards …" waits until then.
  // Dragonhawk: "At the beginning of your next end step, Dragonhawk deals 2 damage to each opponent for each of those cards that are still exiled."
  [/^at the beginning of (?:the|your) next end step, (.+)$/i, (g, m, ctx) => {
    // Puppeteer Clique: "exile it" is the creature it just put onto the battlefield.
    const moved = g.lastMoved;
    if (/^exile it$/i.test(m[1]) && moved && moved !== ctx.self && moved.zone === 'battlefield' && permanents(g).includes(moved)) {
      atNextEnd(gameOf(g, ctx) || g, g, { exile: moved.iid, why: nameOfSrc(ctx) });
      return G.log(g, `${nameOfSrc(ctx)}: ${moved.name} is exiled at the beginning of the next end step.`);
    }
    atNextEnd(gameOf(g, ctx) || g, g, { effect: m[1].replace(/\bthat many\b/i, String(g.wayCount || 0)), srcIid: ctx.self && ctx.self.iid, name: nameOfSrc(ctx), ids: g.lastExiledIds || [] });
    G.log(g, `${nameOfSrc(ctx)}: at the beginning of the next end step, ${m[1]}.`);
  }, (m, ctx) => canRunAll(m[1], ctx)],
  // Blight N (Sinister Gnarlbark: "draw a card and blight 1"): put N -1/-1 counters on a creature you control (you pick; Opp the one that minds least).
  [/^(?:you )?blight (\w+)$/i, (g, m, ctx) => {
    const n = toNumber(m[1]);
    if (!creatures(g).length) return G.log(g, `${nameOfSrc(ctx)}: no creature to blight.`);
    ctx.target({ action: 'counter', what: 'creature you control', n, kind: '-1/-1', kw: [] }, m[0], ctx.self);
  }, (m, ctx) => !!toNumber(m[1]) && !!ctx.target],
  // Moira and Teshar: "If it would leave the battlefield, exile it instead of putting it anywhere else." (the card it returned: game.js's exileOnLeave)
  [/^if it would leave the battlefield, exile it instead of putting it anywhere else$/i, g => {
    const c = g.lastMoved && g.lastMoved.zone === 'battlefield' && permanents(g).includes(g.lastMoved) ? g.lastMoved : null;
    if (c) c.exileOnLeave = true;
  }],
  // Path of the Schemer: "It's an artifact in addition to its other types." (the creature it just put onto the battlefield)
  [/^it's an? (\w+) in addition to its other types$/i, (g, m) => {
    const c = g.lastMoved && g.lastMoved.zone === 'battlefield' && permanents(g).includes(g.lastMoved) ? g.lastMoved : null;
    if (!c) return;
    c.extraTypes = [...new Set([...(c.extraTypes || []), m[1].toLowerCase()])];
    G.log(g, `${c.name} is an ${m[1].toLowerCase()} too.`);
  }],
  // Puppeteer Clique: "It gains haste." (the creature it just put onto the battlefield, else the card itself)
  [/^it gains haste$/i, (g, m, ctx) => {
    const moved = g.lastMoved && g.lastMoved.zone === 'battlefield' && permanents(g).includes(g.lastMoved) ? g.lastMoved : null;
    const c = moved || (ctx.self && ctx.self.zone === 'battlefield' ? ctx.self : null);
    if (!c) return;
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] };
    G.log(g, `${c.name} gains haste.`);
  }],
  // Chameleon Colossus: "This creature gets +X/+X until end of turn, where X is its power."
  [/^(.+?) gets \+x\/\+x until end of turn, where x is its power$/i, (g, m, ctx) => {
    const n = Math.max(0, stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx))).pow);
    pumpBy(ctx.self, n, n);
    G.log(g, `${ctx.self.name} gets +${n}/+${n} until end of turn.`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Board wipes, on every table here. Expel the Interlopers: you pick the number (ctx.chooseNumber,
  // app.js; the wipe waits for it); Opp and automatic games pick the one that's best for them.
  [WIPE, (g, m, ctx) => destroyAll(g, ctx, m[0]), m => !/the chosen number/i.test(m[0])],
  [CHOOSE_WIPE, (g, m, ctx) => {
    const [min, max] = [Number(m[1]), Number(m[2])];
    const src = (ctx.self && ctx.self.name) || 'Effect';
    if (ctx.chooseNumber) {
      ctx.chooseNumber(min, max, src, m[3]);
      return 'pause';
    }
    const { n } = bestNumber(g, ctx.other, m[3], min, max, ctx.defOf || (() => null));
    G.log(g, `${src}: chose ${n}.`);
    destroyAll(g, ctx, m[3].replace(/the chosen number/gi, String(n)));
  }],
  [new RegExp(`^(?:then )?(?:you )?draw ${COUNT} cards?$`, 'i'), (g, m) => G.drawCards(g, toNumber(m[1]))],
  [new RegExp(`^(?:you )?gain ${COUNT} life$`, 'i'), (g, m) => { g.life += toNumber(m[1]); g.pendingGain = (g.pendingGain || 0) + toNumber(m[1]); }], // "you may gain 1 life" comes without its "you"; pendingGain: until lifeChanged counts it
  [new RegExp(`^(?:you )?lose ${COUNT} life$`, 'i'), (g, m) => { g.life -= toNumber(m[1]); }],
  [new RegExp(`^each opponent loses ${COUNT} life$`, 'i'), (g, m, ctx) => ctx.hitOpps(toNumber(m[1])), (m, ctx) => !!ctx.hitOpps],
  // Parasitic Impetus (on the enchanted creature, from attachBonus): "its controller loses 2 life"; "you gain 2 life" is the aura's controller
  // (syncAuras words it "the aura's controller gains 2 life" on Opp's creature).
  [new RegExp(`^its controller loses ${COUNT} life$`, 'i'), (g, m) => { g.life -= toNumber(m[1]); }],
  [new RegExp(`^the aura's controller gains ${COUNT} life$`, 'i'), (g, m, ctx) => {
    const game = gameOf(g, ctx);
    if (game) addLife(game, isOpps(game, g) ? 'you' : 'opp', toNumber(m[1]));
  }],
  // Vandal's Edit: "Each player loses 2 life."
  [new RegExp(`^each player loses ${COUNT} life$`, 'i'), (g, m, ctx) => { g.life -= toNumber(m[1]); ctx.hitOpps(toNumber(m[1])); }, (m, ctx) => !!ctx.hitOpps],
  // Blood Artist's "target player loses 1 life": an opponent, picked by you online.
  [new RegExp(`^target (?:player|opponent) loses ${COUNT} life$`, 'i'), (g, m, ctx) => (ctx.hitTarget || ctx.hitOpps)(toNumber(m[1])), (m, ctx) => !!(ctx.hitTarget || ctx.hitOpps)],
  [new RegExp(`^put ${COUNT} ([\\w+/-]+) counters? on (.+)$`, 'i'), (g, m, ctx) => G.counter(g, ctx.self.iid, m[2].toLowerCase(), toNumber(m[1]), { effect: true }),
    (m, ctx) => !!ctx.self && isSelf(m[3], ctx.self)],
  // Captain America, Team Leader: "Put a +1/+1 counter on that Hero and a +1/+1 counter on Captain America." (g.lastEntered: the Hero)
  [/^put an? ([\w+/-]+) counter on that (\w+) and an? ([\w+/-]+) counter on (.+)$/i, (g, m, ctx) => {
    const that = g.lastEntered && g.cards[g.lastEntered.iid] && g.lastEntered.zone === 'battlefield' ? g.lastEntered : null;
    if (that && isA(that, m[2])) G.counter(g, that.iid, m[1].toLowerCase(), 1, { effect: true });
    if (ctx.self.zone === 'battlefield') G.counter(g, ctx.self.iid, m[3].toLowerCase(), 1, { effect: true });
  }, (m, ctx) => !!ctx.self && isSelf(m[4], ctx.self)],
  // Heroic Sacrifice: "Choose target creature you control. Until end of turn, all damage that would be dealt to you and
  // creatures you control is dealt to the chosen creature instead. When that creature dies this turn, put its counters
  // on up to one target creature you control and draw a card." You pick it; Opp picks its toughest (see redirected).
  [/^choose target creature you control$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', mine: true, what: 'creature', min: 1, max: 1, action: 'mark', title: 'Choose a creature you control' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const best = creatures(g).sort((a, b) => stats(b, factsOf(b, defOfCtx(ctx))).tou - stats(a, factsOf(a, defOfCtx(ctx))).tou)[0];
    applyChoice(g, spec, best ? [best.iid] : [], ctx);
  }],
  [/^until end of turn, all damage that would be dealt to you and creatures you control is dealt to the chosen creature instead$/i, (g) => {
    if (!g.marked || !g.cards[g.marked] || g.cards[g.marked].zone !== 'battlefield') return G.log(g, 'No creature was chosen, so nothing happened.');
    g.redirect = { iid: g.marked };
    G.log(g, `Until end of turn, damage to you and your creatures goes to ${g.cards[g.marked].name}.`);
  }],
  [/^when that creature dies this turn, put its counters on up to one target creature you control and draw a card$/i, g => { if (g.redirect) g.redirect.onDeath = true; }],
  // Connive (Ultron, Kang: "he connives"): draw a card, then discard a card (you pick; Opp its worst). See applyChoice.
  [/^(.+?) connives$/i, (g, m, ctx) => {
    G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
    const spec = { from: 'hand', min: 1, max: 1, action: 'discard', title: `${ctx.self.name} connives: discard a card`, connive: ctx.self.iid };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    applyChoice(g, spec, [worstInHand(g)].filter(Boolean), ctx);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Populate: a token copy of the best creature token you control. Determined Iteration: "The token created
  // this way gains haste. Sacrifice it at the beginning of the next end step." (g.lastMade)
  [/^populate$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const best = creatures(g, c => c.token).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    g.lastMade = null;
    if (!best) return G.log(g, `${nameOfSrc(ctx)}: no creature token to populate.`);
    const tok = G.copyAsToken(g, best.iid);
    if (tok && best.bot) tok.bot = best.bot;
    g.lastMade = tok || null;
  }],
  [/^the token created this way gains (.+)$/i, (g, m) => {
    const tok = g.lastMade;
    if (tok && tok.zone === 'battlefield') tok.pump = { pow: 0, tou: 0, ...tok.pump, kw: [...new Set([...((tok.pump && tok.pump.kw) || []), ...kwWords(m[1])])] };
  }, m => kwWords(m[1]).length > 0],
  [/^sacrifice it at the beginning of the next end step$/i, (g, m, ctx) => {
    const tok = g.lastMade;
    if (tok && tok.zone === 'battlefield') atNextEnd(gameOf(g, ctx) || g, g, { sacrifice: tok.iid, name: tok.name });
  }],
  // Spirit of Resilience: "then you may have this creature become a copy of … from among those cards until end of turn" (a may: not done).
  [/^(?:then )?you may have this creature become a copy of .+ until end of turn$/i, () => {}],
  // ---- Wakanda Forever ----
  // M'Baku: "target opponent becomes the monarch".
  [/^target opponent becomes the monarch$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o) becomeMonarch(o); }],
  // Dispatch: "Tap target creature. Metalcraft — If you control three or more artifacts, exile that creature." (g.lastTarget: applyTarget's last pick)
  [/^(exile|destroy|tap|untap) that creature$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (!c || c.zone !== 'battlefield') return;
    const verb = m[1].toLowerCase();
    if (verb === 'exile') G.move(t.s, c.iid, 'exile');
    else if (verb === 'destroy') { if (!stats(c, factsOf(c, defOfCtx(ctx))).kw.has('indestructible')) G.move(t.s, c.iid, c.commander ? 'command' : 'graveyard'); }
    else { c.tapped = verb === 'tap'; c.tappedFor = null; }
    G.log(g, `${nameOfSrc(ctx)}: ${verb === 'exile' ? 'exiled' : verb === 'destroy' ? 'destroyed' : `${verb}ped`} ${c.name}.`);
  }],
  // Fight for the Throne: "Put a +1/+1 counter on target creature you control. Then it fights target creature an opponent controls."
  // Primal Might: "Then it fights up to one target creature you don't control." Decisive Denial: "Target creature you control fights target
  // creature you don't control." (your biggest one, picked for you)
  // Voracious Hydra: "This creature fights target creature you don't control."
  [/^(?:then it|target creature you control|this creature) fights (?:up to one )?target creature (?:an opponent controls|you don't control)$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const defOf = defOfCtx(ctx);
    const me = /^this creature/i.test(m[0]) ? ctx.self : /^target/i.test(m[0]) ? creatures(g).sort((a, b) => stats(b, factsOf(b, defOf)).pow - stats(a, factsOf(a, defOf)).pow)[0] : t && t.s === g && g.cards[t.iid];
    if (!me || me.zone !== 'battlefield') return G.log(g, `${nameOfSrc(ctx)}: no creature to fight with.`);
    const st = stats(me, factsOf(me, defOfCtx(ctx)));
    ctx.target({ action: 'damage', n: Math.max(0, hitOf(st)), what: 'creature an opponent controls', srcIid: me.iid, fightBack: me.iid, deathtouch: st.kw.has('deathtouch') }, m[0], me);
  }, (m, ctx) => !!ctx.target],
  // "When the creature an opponent controls dies this turn, if you control your commander, you become the monarch." (the creature it fought)
  [/^when the creature an opponent controls dies this turn, if you control your commander, you become the monarch$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s !== g && t.s.cards[t.iid];
    if (!c) return;
    const mine = () => permanents(g).some(p => p.commander);
    if (c.zone === 'battlefield') c.monarchIfDies = { t: roleOf(g), turn: g.turn };
    else if (c.zone === 'graveyard' && mine()) becomeMonarch(g);
  }],
  // T'Chaka: "mill three cards, then you may put an artifact or land card from among the milled cards into your hand".
  [/^(?:then )?(?:you may )?put an? (.+?) card from among the milled cards into your hand$/i, (g, m, ctx) => {
    const ids = (g.lastMilled || []).filter(iid => g.cards[iid] && g.cards[iid].zone === 'graveyard' && cardFits(g.cards[iid], m[1]));
    const spec = { from: 'graveyard', ids, min: 0, max: 1, action: 'hand', title: `Put ${/^[aeiou]/i.test(m[1]) ? 'an' : 'a'} ${m[1]} card into your hand` };
    if (!ids.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Scourglass: "Destroy all permanents except for artifacts and lands."
  [/^destroy all permanents except for (.+)$/i, (g, m, ctx) => {
    const keep = m[1].split(/,\s*(?:and\s+)?|\s+and\s+/).map(w => singular(w.trim())).filter(Boolean);
    const defOf = defOfCtx(ctx);
    let n = 0;
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      for (const c of permanents(t).filter(p => !keep.some(k => isA(p, k)))) {
        if (stats(c, factsOf(c, defOf)).kw.has('indestructible')) continue;
        G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
        n++;
      }
    }
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${n} permanent${n === 1 ? '' : 's'}.`);
  }],
  // Helm of the Host: "create a token that's a copy of equipped creature, except the token isn't legendary. That token gains haste."
  [/^create a token that's a copy of equipped creature(, except the token isn't legendary)?$/i, (g, m, ctx) => {
    const host = ctx.self && ctx.self.attachedTo && g.cards[ctx.self.attachedTo];
    g.lastMade = null;
    if (!host || host.zone !== 'battlefield') return G.log(g, `${nameOfSrc(ctx)}: it isn't attached to a creature.`);
    const tok = G.copyAsToken(g, host.iid);
    if (!tok) return;
    if (host.bot) tok.bot = host.bot;
    if (m[1]) tok.typeLine = tok.typeLine.replace(/\blegendary\s+/i, '');
    g.lastMade = tok;
  }, (m, ctx) => !!ctx.self],
  [/^(?:that|the) token(?: created this way)? gains (.+)$/i, (g, m) => {
    const tok = g.lastMade;
    if (tok && tok.zone === 'battlefield') tok.pump = { pow: 0, tou: 0, ...tok.pump, kw: [...new Set([...((tok.pump && tok.pump.kw) || []), ...kwWords(m[1])])] };
  }, m => kwWords(m[1]).length > 0],
  // Okoye: "Whenever that creature attacks the monarch this turn, it gains double strike and trample until end of turn." (declareAttack)
  [/^whenever that creature attacks the monarch this turn, it gains (.+) until end of turn$/i, (g, m) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (c && c.zone === 'battlefield') c.monarchAttack = { kws: kwWords(m[1]), turn: t.s.turn };
  }, m => kwWords(m[1]).length > 0],
  // Hatut Zeraze Strike Force: "copy it for each time you've cast your commander from the command zone this game" (token copies).
  [/^copy it for each time you've cast your commander from the command zone this game$/i, (g, m, ctx) => {
    const n = Object.values(g.cards).filter(c => c.commander).reduce((k, c) => k + (c.castCount || 0), 0);
    for (let i = 0; i < n && ctx.self.zone === 'battlefield'; i++) { const tok = G.copyAsToken(g, ctx.self.iid); if (tok && ctx.self.bot) tok.bot = ctx.self.bot; }
    G.log(g, `${ctx.self.name}: ${n} cop${n === 1 ? 'y' : 'ies'} (commander cast ${n} time${n === 1 ? '' : 's'}).`);
  }, (m, ctx) => !!ctx.self],
  // Kimoyo Beads' Prime Bead: "Exile this artifact, then return it to the battlefield under its owner's control." (a new object: its modes are free again)
  [/^return (?:it|this \w+) to the battlefield under its owner's control$/i, (g, m, ctx) => {
    if (ctx.self && ctx.self.zone === 'exile' && g.cards[ctx.self.iid]) G.move(g, ctx.self.iid, 'battlefield', { put: true });
  }, (m, ctx) => !!ctx.self],
  // Midnight Angel Armor: "create a 1/1 white Soldier creature token, then attach this Equipment to it." (the newest token)
  [/^(?:then )?attach this equipment to it$/i, (g, m, ctx) => {
    const made = (ctx.made || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'battlefield' && G.isCreature(c));
    const tok = made.slice(-1)[0] || creatures(g, c => c.token).slice(-1)[0];
    if (tok && ctx.self.zone === 'battlefield') G.attach(g, ctx.self.iid, tok.iid, attachBonus(oracleText(ctx.self, defOfCtx(ctx))));
  }, (m, ctx) => !!ctx.self],
  // Ajani's Chosen: "If that enchantment is an Aura, you may attach it to the token." (g.lastEntered; one that would hurt the Cat stays)
  [/^if that enchantment is an aura, you may attach it to the token$/i, (g, m, ctx) => {
    const e = g.lastEntered && g.cards[g.lastEntered.iid];
    const tok = (ctx.made || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'battlefield').slice(-1)[0];
    if (!e || !tok || e.zone !== 'battlefield' || !G.isAura(e) || e.enchanting) return;
    const b = attachBonus(oracleText(e, defOfCtx(ctx)));
    if (b.goad || b.cantAttack || b.cantBlock || b.loseAll || b.noAbilities || b.pow < 0) return;
    G.attach(g, e.iid, tok.iid, b);
  }],
  // Forum Filibuster: "When you do, return up to one target Aura or Equipment card from your graveyard to the battlefield attached to that
  // token." (the priciest one that helps it)
  [/^when you do, return up to one target aura or equipment card from your graveyard to the battlefield attached to that token$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const tok = (ctx.made || []).map(iid => g.cards[iid]).filter(c => c && c.zone === 'battlefield').slice(-1)[0];
    if (!tok) return;
    const helps = c => { const b = attachBonus(oracleText(c, defOf)); return !(b.goad || b.cantAttack || b.cantBlock || b.loseAll || b.noAbilities || b.pow < 0); };
    const pick = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c && (G.isAura(c) || /\bequipment\b/i.test(front(c.typeLine))) && !/^enchant (?:player|creature card in a graveyard)\b/im.test(oracleText(c, defOf)) && helps(c))
      .sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no Aura or Equipment card in your graveyard.`);
    G.move(g, pick.iid, 'battlefield', { put: true });
    if (pick.zone === 'battlefield') G.attach(g, pick.iid, tok.iid, attachBonus(oracleText(pick, defOf)));
  }],
  // Hammer of Nazahn: "attach that Equipment to target creature you control" (the Equipment that entered: g.lastEntered; your best creature).
  [/^attach that equipment to target creature you control$/i, (g, m, ctx) => {
    const eq = g.lastEntered && g.cards[g.lastEntered.iid];
    if (!eq || eq.zone !== 'battlefield' || eq.attachedTo) return;
    const defOf = defOfCtx(ctx);
    const best = creatures(g).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    if (best) G.attach(g, eq.iid, best.iid, attachBonus(oracleText(eq, defOf)));
  }],
  // Greater Good: "Sacrifice a creature: Draw cards equal to the sacrificed creature's power, then discard three cards." (g.lastSacPower: app.js's cost)
  [/^draw cards equal to the sacrificed creature's power$/i, g => { const n = g.lastSacPower || 0; if (n) G.drawCards(g, n); G.log(g, `Drew ${n}.`); }],
  // Wakanda Forever! (see settleIfYouDo): the most expensive permanent (not a land when there's another) onto the battlefield, the next into your hand.
  [/^dig the top (\w+) cards: an? (\w+) card onto the battlefield with an? (\w+) counter, an? (\w+) card into your hand, the rest into your graveyard$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const defOf = defOfCtx(ctx);
    const order = [...ids].sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf));
    const fits = (iid, w) => cardFits(g.cards[iid], w);
    const first = order.find(iid => fits(iid, m[2]) && !G.isLand(g.cards[iid])) || order.find(iid => fits(iid, m[2]));
    if (first) { G.move(g, first, 'battlefield', { put: true }); G.counter(g, first, m[3].toLowerCase(), 1, { effect: true }); }
    const second = order.find(iid => iid !== first && fits(iid, m[4]));
    if (second) G.move(g, second, 'hand');
    const rest = ids.filter(iid => iid !== first && iid !== second && g.cards[iid] && g.cards[iid].zone === 'library');
    rest.forEach(iid => G.move(g, iid, 'graveyard'));
    G.log(g, `${nameOfSrc(ctx)}: ${first ? `${g.cards[first].name} onto the battlefield with a ${m[3]} counter` : 'nothing onto the battlefield'}, ${second ? `${g.cards[second].name} into your hand` : 'nothing into your hand'}, ${rest.length} into your graveyard.`);
  }],
  // Conduit of Worlds (see settleIfYouDo): you pick the card, then cast it from your graveyard (graveCast) this turn.
  [/^let an? (.+?) card in your graveyard be cast this turn$/i, (g, m, ctx) => {
    if (g.spellTurn === g.turn && g.spellsThisTurn > 0) return G.log(g, `${nameOfSrc(ctx)}: you've already cast a spell this turn.`);
    const spec = { from: 'graveyard', min: 0, max: 1, what: m[1], action: 'graveOk', title: 'A card to cast from your graveyard this turn' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    autoChoice(g, spec, ctx);
  }],
  // Heart-Shaped Herb (see settleIfYouDo): you pick the creature; Opp its best one.
  [/^sacrifice a creature and return it with (\w+) ([\w+/-]+) counters and become the monarch$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', mine: true, what: 'creature', min: 0, max: 1, action: 'reborn', counters: { n: toNumber(m[1]) || 0, kind: m[2].toLowerCase() }, title: `Sacrifice a creature (it returns with ${m[1]} ${m[2]} counters)` };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    const list = creatures(g, c => !c.token).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))));
    applyChoice(g, spec, list.length ? [list[0].iid] : [], ctx);
  }],
  // Loyal Retainers: an activation rule (you use it at the right time).
  [/^activate only during your turn, before attackers are declared$/i, () => {}],
  // Fleecemane Lion: "Monstrosity 1." Only once: the counters, and it's monstrous (see staticExtra).
  [/^monstrosity (\w+)$/i, (g, m, ctx) => {
    const c = ctx.self;
    if (c.zone !== 'battlefield' || c.monstrous) return G.log(g, `${c.name} is already monstrous.`);
    G.counter(g, c.iid, '+1/+1', toNumber(m[1]) || 0, { effect: true });
    c.monstrous = true;
    G.log(g, `${c.name} became monstrous.`);
    // Stormbreath Dragon: "When this creature becomes monstrous, …"
    oracleLines(c, defOfCtx(ctx)).map(l => /^when (?:this creature|.+?) becomes monstrous, (.+)$/i.exec(l)).filter(Boolean).forEach(w => runEffect(g, w[1], ctx));
  }, (m, ctx) => !!ctx.self && toNumber(m[1]) != null],
  // King Solomon's Frogs: "For each permanent exiled this way, its controller draws a card." (the one it exiled: g.lastTarget)
  [/^for each permanent exiled this way, its controller draws a card$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (c && c.zone === 'exile') G.drawCards(t.s, 1);
  }],
  // ---- Witherbloom Pestilence ----
  // Prepare: "this creature becomes prepared" (castPrepared); Stensian Sanguinist: "Whenever that creature deals combat damage to a player
  // this combat, this creature becomes prepared." (the creature it targeted carries it as a pump line: "prepare <iid>")
  [/^(?:this creature|.+?) becomes prepared$/i, (g, m, ctx) => { ctx.self.prepared = true; G.log(g, `${ctx.self.name} is prepared.`); }, (m, ctx) => !!ctx.self && isSelf(m[0].replace(/ becomes prepared$/i, ''), ctx.self)],
  [/^whenever that creature deals combat damage to a player this combat, this creature becomes prepared$/i, (g, m, ctx) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (c && c.zone === 'battlefield') c.pump = { pow: 0, tou: 0, ...c.pump, lines: [...((c.pump && c.pump.lines) || []), `Whenever this creature deals combat damage to a player, prepare ${ctx.self.iid}.`] };
  }, (m, ctx) => !!ctx.self],
  [/^prepare (c\d+)$/i, (g, m) => { const c = g.cards[m[1]]; if (c && c.zone === 'battlefield') { c.prepared = true; G.log(g, `${c.name} is prepared.`); } }],
  // Gyome: "create a number of Food tokens equal to the number of nontoken creatures you had enter the battlefield under your control this turn" (game.js counts them)
  [/^create a number of (\w+) tokens equal to the number of nontoken creatures you had enter the battlefield under your control this turn$/i, (g, m, ctx) => {
    const n = g.creaturesInTurn === g.turn ? g.creaturesIn || 0 : 0;
    if (n) artifactTokens(g, ctx.self, n, m[1].toLowerCase(), false);
    else G.log(g, `${nameOfSrc(ctx)}: no nontoken creatures entered this turn.`);
  }, m => !!ARTIFACT_TOKENS[m[1].toLowerCase()]],
  // Gyome: "Target creature gains indestructible until end of turn. Tap it." (the target: g.lastTarget)
  [/^tap it$/i, g => { const t = g.lastTarget; const c = t && t.s.cards[t.iid]; if (c && c.zone === 'battlefield') { c.tapped = true; c.tappedFor = null; } }],
  // Scrap Trawler: "return to your hand target artifact card in your graveyard with lesser mana value" (than the one that went: ctx.dead; the costliest)
  [/^return to your hand target (\w+) card in your graveyard with lesser mana value$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const mv = cmcOfInst(ctx.dead, defOf);
    const pick = g.zones.graveyard.map(i => g.cards[i]).filter(c => c && c !== ctx.dead && isA(c, m[1]) && cmcOfInst(c, defOf) < mv).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no ${m[1]} card with lesser mana value in the graveyard.`);
    G.move(g, pick.iid, 'hand');
    G.log(g, `${nameOfSrc(ctx)}: returned ${pick.name} to the hand.`);
  }, (m, ctx) => !!ctx.dead],
  // Enduring Innocence (the Enduring cycle): "When this dies, if it was a creature, return it to the battlefield under its owner's control. It's an
  // enchantment." (not a creature any more: its type line loses "Creature" until it leaves; G's resetForZoneChange puts it back via original)
  [/^it's an enchantment$/i, (g, m, ctx) => {
    const c = ctx.self && g.cards[ctx.self.iid] === ctx.self && ctx.self.zone === 'battlefield' ? ctx.self : null;
    if (!c || !/\bcreature\b/i.test(front(c.typeLine))) return;
    if (!c.original) c.original = { typeLine: c.typeLine };
    c.typeLine = c.typeLine.replace(/\s*\bcreature\b/i, '');
    G.log(g, `${c.name} came back as an enchantment (not a creature).`);
  }],
  // Elspeth Tirel's −5: "Destroy all other permanents except for lands and tokens." (every table; indestructible and regenerating ones stay)
  [/^destroy all other permanents except for lands and tokens$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    const gone = [];
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      for (const c of permanents(t)) {
        if (G.isLand(c) || c.token || (ctx.self && c.iid === ctx.self.iid && t === g)) continue;
        if (stats(c, factsOf(c, defOf)).kw.has('indestructible') || (game && G.isCreature(c) && regenerates(game, c, defOf, t !== game))) continue;
        G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
        gone.push(c.name);
      }
    }
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${gone.length ? andList(gone) : 'nothing'}.`);
  }],
  // Ajani, Outland Chaperone's −8 (settleScd; X filled in)
  [/^put each nonland permanent card with mana value (\d+) or less among the top (\d+) cards of your library onto the battlefield(?:, then shuffle)?$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const picks = g.zones.library.slice(0, Number(m[2])).map(i => g.cards[i])
      .filter(c => c && !G.isLand(c) && !/\b(instant|sorcery)\b/i.test(front(c.typeLine || '')) && cmcOfInst(c, defOf) <= Number(m[1]));
    picks.forEach(c => G.move(g, c.iid, 'battlefield', { put: true }));
    G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: ${picks.length ? andList(picks.map(c => c.name)) : 'nothing'} onto the battlefield; library shuffled.`);
  }],
  // Planechase: Fractured Powerstone's "Roll the planar die.", Will of the Planeswalkers (settleScd). There's no planar deck here, so
  // planeswalking and chaos do nothing.
  [/^(?:roll the planar die|vote for planeswalk or chaos)$/i, (g, m, ctx) => G.log(g, `${nameOfSrc(ctx)}: no planes in this game, so nothing happens.`)],
  // Liliana, Untouched by Death's −3: "You may cast Zombie spells from your graveyard this turn." (graveKinds)
  [/^you may cast (\w+) spells from your graveyard this turn$/i, (g, m, ctx) => {
    g.graveKind = { turn: g.turn, what: singular(m[1]).toLowerCase() };
    G.log(g, `${nameOfSrc(ctx)}: ${m[1]} spells can be cast from the graveyard this turn.`);
  }],
  // Provoke the Trolls: "If a creature is dealt damage this way, it gets +5/+0 until end of turn." (the creature it hit, if it lived: g.lastTarget)
  [/^if a creature is dealt damage this way, it gets \+(\d+)\/\+(\d+) until end of turn$/i, (g, m) => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (!c || c.zone !== 'battlefield' || !G.isCreature(c) || !(c.damageTaken > 0)) return; // a player hit leaves an older lastTarget: it has no damage
    pumpBy(c, Number(m[1]), Number(m[2]));
    G.log(g, `${c.name} gets +${m[1]}/+${m[2]} until end of turn.`);
  }],
  // Priest of Forgotten Gods: "Any number of target players each lose 2 life and sacrifice a creature of their choice." (your opponents)
  [/^any number of target players each lose (\w+) life and sacrifice an? (\w+) of their choice$/i, (g, m, ctx) => { ctx.hitOpps(toNumber(m[1]) || 0); if (ctx.oppsSacrifice) ctx.oppsSacrifice(1, m[2].toLowerCase()); }, (m, ctx) => !!ctx.hitOpps],
  // Priest of Forgotten Gods: "You add {B}{B}" (into the mana pool).
  [/^(?:you )?add ((?:\{[WUBRGC]\})+)$/i, (g, m) => { (m[1].toUpperCase().match(/[WUBRGC]/g) || []).forEach(k => { g.mana[k] = (g.mana[k] || 0) + 1; }); }],
  // Morbid Opportunist and Final Act's other modes.
  [/^destroy all battles$/i, () => {}], // there are no battles here
  [/^each opponent loses all counters$/i, (g, m, ctx) => { const o = otherOf(g, ctx); if (o) o.poison = 0; const game = gameOf(g, ctx); if (game && o === game) game.poison = 0; }],
  // Witch of the Moors: "you return up to one target creature card from your graveyard to your hand" ("you" first).
  [/^you (return .+)$/i, (g, m, ctx) => runEffect(g, m[1], ctx).length === 0 || false, (m, ctx) => canRunAll(m[1], ctx)],
  // Ribtruss Roaster: "They have "When this token dies, you gain 1 life."" (the tokens just made: ctx.made); Pawn of Ulamog, Awakening
  // Zone: "It has "Sacrifice this token: Add {C}."" (the newest token; a mana ability).
  [/^(they|it) ha(?:ve|s) "(.+)"$/i, (g, m, ctx) => {
    const made = (ctx.made || []).map(iid => g.cards[iid]).filter(c => c && c.token);
    const toks = /^they$/i.test(m[1]) ? made : [made.slice(-1)[0] || permanents(g).filter(c => c.token).slice(-1)[0]].filter(Boolean);
    for (const t of toks) {
      if (t.custom) t.custom.text = [t.custom.text, m[2]].filter(Boolean).join('\n');
      const mana = G.manaAbility(t.name, m[2]);
      if (mana) t.mana = mana;
    }
  }],
  // ---- Goblin Storm ----
  // Brightstone Ritual: "Add {R} for each Goblin on the battlefield."
  [/^add \{([WUBRGC])\} for each (\w+?)s? on the battlefield$/i, (g, m, ctx) => {
    const n = [g, otherOf(g, ctx)].filter(Boolean).reduce((k, t) => k + permanents(t).filter(c => isA(c, m[2])).length, 0);
    g.mana[m[1].toUpperCase()] = (g.mana[m[1].toUpperCase()] || 0) + n;
    G.log(g, `Added ${n} {${m[1].toUpperCase()}}.`);
  }],
  // Renegade Tactics, Daring Discovery: "(Up to three) target creature(s) can't block this turn."
  [/^(?:up to (\w+) )?target (.+?) can't block this turn$/i, (g, m, ctx) => {
    const n = m[1] ? toNumber(m[1]) || 1 : 1;
    for (let i = 0; i < n; i++) ctx.target({ action: 'pump', what: singular(m[2].replace(/ creatures$/i, ' creature')), pow: 0, tou: 0, kw: ["can't block"] }, m[0], ctx.self);
  }, (m, ctx) => !!ctx.target],
  // Siege-Gang Lieutenant: "Those tokens gain haste until end of turn." (the tokens just made)
  [/^(?:those|the) tokens gain (.+) until end of turn$/i, (g, m, ctx) => {
    const kw = kwWords(m[1]);
    (ctx.made || []).map(iid => g.cards[iid]).filter(c => c && c.token).forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), ...kw])] }; });
  }, m => kwWords(m[1]).length > 0],
  // Howlsquad Heavy: "That token attacks this combat if able." (the token just made; mustAttack)
  [/^(?:that token|those tokens) attacks? this combat if able$/i, (g, m, ctx) => {
    (ctx.made || []).map(iid => g.cards[iid]).filter(c => c && c.token).forEach(c => { c.mustAttackUntil = g.turn; });
  }],
  // Tinybones, the Pickpocket (settleAlara): the costliest nonland permanent card in their graveyard, yours to cast this turn with any mana
  // (exiled until then)
  [/^take the best nonland permanent card from that player's graveyard to cast this turn, with any mana$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const defOf = defOfCtx(ctx);
    const iid = o && o.zones.graveyard.filter(i => !G.isLand(o.cards[i]) && !/\b(instant|sorcery)\b/i.test(front(o.cards[i].typeLine))).sort((a, b) => cmcOfInst(o.cards[b], defOf) - cmcOfInst(o.cards[a], defOf))[0];
    if (!iid) return G.log(g, `${nameOfSrc(ctx)}: no nonland permanent card in their graveyard.`);
    const mine = takeCard(o, iid, g, 'exile', { defOf });
    mine.playable = { anyMana: true };
    G.log(g, `${nameOfSrc(ctx)}: took ${mine.name} from the opponent's graveyard (castable this turn, any mana).`);
  }, (m, ctx) => !!ctx.other],
  // Grenzo (see settleIfYouDo): their top card, yours to cast this turn with any mana.
  // Ragavan: the same without "any mana".
  [/^exile the top card of that player's library to cast this turn(, with any mana)?$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const iid = o && o.zones.library[0];
    if (!iid) return;
    const mine = takeCard(o, iid, g, 'exile', { defOf: defOfCtx(ctx) });
    mine.playable = m[1] ? { anyMana: true } : {};
    G.log(g, `${nameOfSrc(ctx)}: exiled ${mine.name} from the opponent's library (castable this turn${m[1] ? ', any mana' : ''}).`);
  }, (m, ctx) => !!ctx.other],
  // Glimpse the Impossible (see settleIfYouDo): playable this turn; at the next end step the ones still exiled go to the graveyard, a Spawn each.
  [/^exile the top (\w+) cards of your library to play this turn, the rest becoming eldrazi spawn at the next end step$/i, (g, m, ctx) => {
    const ids = g.zones.library.slice(0, toNumber(m[1]) || 0);
    ids.forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].playable = { turn: g.turn }; });
    atNextEnd(gameOf(g, ctx) || g, g, { effect: 'put those cards that are still exiled into your graveyard, an eldrazi spawn token for each', srcIid: ctx.self && ctx.self.iid, name: nameOfSrc(ctx), ids });
  }],
  [/^put those cards that are still exiled into your graveyard, an eldrazi spawn token for each$/i, (g, m, ctx) => {
    const left = (g.lastExiledIds || []).filter(iid => g.cards[iid] && g.cards[iid].zone === 'exile');
    left.forEach(iid => G.move(g, iid, 'graveyard'));
    for (let i = 0; i < left.length; i++) {
      const text = 'Sacrifice this token: Add {C}.';
      const tok = G.createToken(g, { custom: true, name: 'Eldrazi Spawn', typeLine: 'Token Creature — Eldrazi Spawn', pt: '0/1', text, oracle: text }, { quiet: true });
      if (isOpps(gameOf(g, ctx) || g, g)) tok.bot = facts({ typeLine: tok.typeLine, oracle: text, power: '0', toughness: '1' });
    }
    G.log(g, `${nameOfSrc(ctx)}: ${left.length} card${left.length === 1 ? '' : 's'} to the graveyard, ${left.length} Eldrazi Spawn.`);
  }],
  // Goblin Dark-Dwellers (see settleIfYouDo): the best instant or sorcery it can do, cast for free, then exiled.
  // (Impulsivity: "from a graveyard": either one; a card from the opponent's comes to your side to be cast, then exiled)
  [/^cast an instant or sorcery card with mana value (\d+) or less from (your|a) graveyard for free, exiled after$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx) || g;
    const tables = /^a$/i.test(m[2]) ? [g, otherOf(g, ctx)].filter(t => t && t.zones) : [g];
    const pool = tables.flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] })));
    const best = pool.filter(({ c }) => c && /\b(instant|sorcery)\b/i.test(front(c.typeLine)) && cmcOfInst(c, defOf) <= Number(m[1])
      && canRunAll(spellText(c, defOf), Object.assign({}, ctx, { self: c }))).sort((a, b) => cmcOfInst(b.c, defOf) - cmcOfInst(a.c, defOf))[0];
    if (!best) return G.log(g, `${nameOfSrc(ctx)}: no instant or sorcery to cast.`);
    const pick = best.t === g ? best.c : takeCard(best.t, best.c.iid, g, 'exile', { defOf, quiet: true });
    runFor(game, g, pick, spellText(pick, defOf), 'cast from the graveyard for free', isOpps(game, g) ? null : ctx, defOf);
    if (g.cards[pick.iid] && pick.zone !== 'exile') G.move(g, pick.iid, 'exile');
  }],
  // Gempalm Incinerator, Boggart Shenanigans: "you may have it deal X damage to target creature" reads "it deals X damage to …" (settleIfYouDo).
  // Witherbloom Command: "Target player mills three cards" (you: to return a land after).
  [/^target player mills (\w+) cards?$/i, (g, m) => { G.mill(g, toNumber(m[1]) || 0); }],
  // Beledros Witherbloom: "Untap all lands you control."
  [/^untap all lands you control$/i, g => { permanents(g).filter(c => G.isLand(c)).forEach(c => { c.tapped = false; c.tappedFor = null; }); }],
  // Smothering Abomination: "sacrifice a creature" (at your upkeep: you pick; Opp its least useful one).
  // Lotus Field: "When this land enters, sacrifice two lands." (Opp keeps the lands that make the most mana)
  [/^sacrifice (an?|two|three) (creatures?|artifacts?|lands?|permanents?)$/i, (g, m, ctx) => {
    const n = toNumber(m[1]) || 1;
    const what = singular(m[2]);
    const spec = { from: 'battlefield', mine: true, what, min: n, max: n, action: 'sacrifice', title: `Sacrifice ${n === 1 ? `a ${what}` : `${n} ${what}s`}` };
    const ids = choiceIds(g, spec, ctx);
    if (!ids.length) return;
    if (ids.length <= n) return applyChoice(g, spec, ids, ctx);
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    const worth = iid => { const c = g.cards[iid]; const src = G.isLand(c) && G.sourceOf ? G.sourceOf(g, c) : null; return c.token ? -5 : G.isCreature(c) ? value(stats(c, factsOf(c, defOf))) : src ? (src.amount || 1) + src.colors.length / 10 : cmcOfInst(c, defOf); };
    applyChoice(g, spec, ids.sort((a, b) => worth(a) - worth(b)).slice(0, n), ctx);
  }],
  // Deadly Brew: "you may return another permanent card from your graveyard to your hand" (not the one just sacrificed).
  [/^(?:you may )?return another (\w+) card from your graveyard to your hand$/i, (g, m, ctx) => runEffect(g, `return up to one target ${m[1]} card from your graveyard to your hand`, ctx).length === 0 || false],
  // Plumb the Forbidden: "As an additional cost to cast this spell, you may sacrifice one or more creatures. When you do, copy this spell for
  // each creature sacrificed this way. You draw a card and lose 1 life." (see settleIfYouDo; you pick, Opp sacrifices its tokens)
  [/^sacrifice any number of creatures, and for each one and once more draw a card and lose 1 life$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', mine: true, what: 'creature', min: 0, max: 99, action: 'plumb', title: 'Sacrifice any number of creatures (a card and 1 life each, plus one)' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    applyChoice(g, spec, creatures(g, c => c.token).map(c => c.iid), ctx);
  }],
  // Immoral Bargain: "As an additional cost to cast this spell, sacrifice X creatures. Destroy X target nonland permanents." (see settleIfYouDo)
  [/^sacrifice any number of creatures to destroy that many target nonland permanents$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', mine: true, what: 'creature', min: 0, max: 99, action: 'bargain', title: 'Sacrifice creatures: destroy that many nonland permanents' };
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const o = otherOf(g, ctx);
    const n = Math.min(creatures(g, c => c.token).length, o ? permanents(o).filter(c => !G.isLand(c)).length : 0);
    applyChoice(g, spec, creatures(g, c => c.token).slice(0, n).map(c => c.iid), ctx);
  }],
  // ---- Doom Prevails ----
  // Doctor Doom: "target Villain you control gains menace until end of turn. It connives." (the target: g.lastTarget; see settleIfYouDo)
  // Baron Strucker: "you may have it connive" (the creature that entered); Villainous Hideout: "Target Villain you control connives."
  [/^(?:that creature connives|(?:you may )?have (?:it|that creature) connive|target (.+?) you control connives)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let who = null;
    if (m[1]) who = creatures(g, c => isA(c, singular(m[1]))).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    else if (/^that creature connives$/i.test(m[0])) { const t = g.lastTarget; who = t && t.s === g ? g.cards[t.iid] : null; } else who = ctx.self;
    if (!who || who.zone !== 'battlefield') return G.log(g, `${nameOfSrc(ctx)}: nothing to connive.`);
    G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
    const spec = { from: 'hand', min: 1, max: 1, action: 'discard', title: `${who.name} connives: discard a card`, connive: who.iid };
    if (ctx.choose) { ctx.choose(spec, who); return 'pause'; }
    applyChoice(g, spec, [worstInHand(g)].filter(Boolean), ctx);
  }],
  // Lethal Scheme: "Each creature that convoked this spell connives." (spell.convokedBy: app.js's convoke; Opp's picks its worst cards)
  [/^each creature that convoked this spell connives$/i, (g, m, ctx) => {
    for (const iid of (ctx.self && ctx.self.convokedBy) || []) {
      const who = g.cards[iid];
      if (!who || who.zone !== 'battlefield') continue;
      G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g));
      applyChoice(g, { from: 'hand', min: 1, max: 1, action: 'discard', connive: who.iid }, [worstInHand(g)].filter(Boolean), ctx);
    }
  }],
  // Age of Ultron, Endless Ranks of HYDRA: "For each opponent, you create a 2/2 … token." (one opponent)
  [/^for each opponent, you (create .+)$/i, (g, m, ctx) => { const left = runEffect(g, m[1], ctx); return left.length ? false : undefined; }, (m, ctx) => canRunAll(m[1], ctx)],
  // Puppet Master: "goad target creature an opponent controls. It can't block this turn." (g.lastTarget)
  [/^it can't block this turn$/i, g => {
    const t = g.lastTarget;
    const c = t && t.s.cards[t.iid];
    if (c && c.zone === 'battlefield') c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't block"])] };
  }],
  // Damocles Base: "that player faces a villainous choice — They sacrifice a nontoken creature of their choice, or they lose 2 life and you
  // draw two cards." They lose life while they have plenty (and no creature they'd rather lose), otherwise sacrifice.
  [/^that player faces a villainous choice: they sacrifice an? (.+?) of their choice, or they lose (\w+) life while you draw (\w+) cards?$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const o = otherOf(g, ctx);
    if (!game || !o) return;
    const who = o === game ? 'you' : 'opp';
    const loss = toNumber(m[2]) || 0;
    const fodder = creatures(o, c => !c.token);
    if (fodder.length && lifeOf(game, who) - loss <= 10) {
      const defOf = defOfCtx(ctx);
      const worst = fodder.sort((a, b) => value(stats(a, factsOf(a, defOf))) - value(stats(b, factsOf(b, defOf))))[0];
      G.move(o, worst.iid, worst.commander ? 'command' : 'graveyard');
      G.log(g, `Villainous choice: ${who === 'you' ? 'you' : 'Opp'} sacrificed ${worst.name}.`);
    } else {
      addLife(game, who, -loss);
      G.drawCards(g, toNumber(m[3]) || 0, isOpps(game, g));
      G.log(g, `Villainous choice: ${who === 'you' ? 'you' : 'Opp'} lost ${loss} life, and ${nameOfSrc(ctx)}'s controller drew ${m[3]}.`);
    }
  }],
  // The Frightful Four (the spell is filled in by opponentActed; this is what's read when it isn't).
  [/^that player loses life equal to that spell's mana value$/i, (g, m, ctx) => { if (ctx.castSpell && ctx.hitOpps) ctx.hitOpps(cmcOfInst(ctx.castSpell, defOfCtx(ctx))); }],
  // Killmonger: "that player sacrifices an artifact of their choice" (their least valuable).
  [/^that player sacrifices an? (\w+) of their choice$/i, (g, m, ctx) => { if (ctx.oppsSacrifice) ctx.oppsSacrifice(1, m[1].toLowerCase()); }, (m, ctx) => !!ctx.oppsSacrifice],
  // Syphon Mind: "Each other player discards a card. You draw a card for each card discarded this way." (one other player)
  [/^each other player discards a card$/i, (g, m, ctx) => { const o = otherOf(g, ctx); g.wayCount = o && o.zones.hand.length ? 1 : 0; if (ctx.oppsDiscard) ctx.oppsDiscard(1); }, (m, ctx) => !!ctx.oppsDiscard],
  [/^you draw a card for each card discarded this way$/i, g => { if (g.wayCount) G.drawCards(g, g.wayCount); }],
  // Progenitor's Icon: "The next spell of the chosen type you cast this turn can be cast as though it had flash." (you cast when you like here)
  [/^the next spell of the chosen type you cast this turn can be cast as though it had flash$/i, () => {}],
  // Stilt-Man: "It gains "This permanent can't be sacrificed" until the end of your next turn." (nothing here sacrifices what it took)
  [/^it gains "this permanent can't be sacrificed" until the end of your next turn$/i, () => {}],
  // Doom's Time Platform: "exile target nonland card from your graveyard with two time counters on it. If it doesn't have suspend, it gains suspend."
  // Kang Prime: "exile cards from the top of your library until you exile a nonland card. Put two time counters on that card. …" (upkeepSuspend)
  [/^exile target nonland card from your graveyard with (\w+) time counters on it$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const ids = g.zones.graveyard.filter(iid => !G.isLand(g.cards[iid]));
    const pick = ids.sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    g.lastSuspended = null;
    if (!pick) return;
    G.move(g, pick, 'exile');
    g.cards[pick].counters = { ...g.cards[pick].counters, time: toNumber(m[1]) || 0 };
    g.lastSuspended = g.cards[pick];
    G.log(g, `${nameOfSrc(ctx)}: exiled ${g.cards[pick].name} with ${m[1]} time counters.`);
  }],
  [/^exile cards from the top of your library until you exile a nonland card; it gets (\w+) time counters$/i, (g, m) => {
    g.lastSuspended = null;
    while (g.zones.library.length) {
      const iid = g.zones.library[0];
      G.move(g, iid, 'exile');
      if (!G.isLand(g.cards[iid])) { g.cards[iid].counters = { ...g.cards[iid].counters, time: toNumber(m[1]) || 0 }; g.lastSuspended = g.cards[iid]; break; }
    }
  }],
  [/^if it doesn't have suspend, it gains suspend$/i, g => { const c = g.lastSuspended; if (c && c.zone === 'exile') { c.suspended = true; G.log(g, `${c.name} is suspended (${(c.counters || {}).time || 0} time counters).`); } }],
  // Extract Power (see settleIfYouDo): both top cards, yours to play for free while they stay exiled.
  [/^exile the top card of each player's library to play for free while it stays exiled$/i, (g, m, ctx) => {
    const names = [];
    for (const t of [g, otherOf(g, ctx)].filter(Boolean)) {
      const iid = t.zones.library[0];
      if (!iid) continue;
      const c = t === g ? (G.move(g, iid, 'exile'), g.cards[iid]) : takeCard(t, iid, g, 'exile', { defOf: defOfCtx(ctx) });
      c.playable = { forever: true, free: true };
      names.push(c.name);
    }
    G.log(g, `${nameOfSrc(ctx)}: exiled ${andList(names)}, to play for free.`);
  }, (m, ctx) => !!ctx.other],
  // Helmut Zemo (see settleIfYouDo): the best instant or sorcery it can pay for and do, cast from the graveyard, then exiled; a counter on it.
  [/^cast an instant or sorcery card from your graveyard with mana value up to its power, exiled after, for an? ([\w+/-]+) counter on it$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx) || g;
    const me = ctx.self;
    const pow = Math.max(0, stats(me, factsOf(me, defOf)).pow);
    const pick = g.zones.graveyard.map(iid => g.cards[iid]).filter(c => c && /\b(instant|sorcery)\b/i.test(front(c.typeLine)) && cmcOfInst(c, defOf) <= pow
      && canRunAll(spellText(c, defOf), Object.assign({}, ctx, { self: c })) && !!G.autoPay(JSON.parse(JSON.stringify(g)), factsOf(c, defOf).manaCost || factsOf(c, defOf).cost || '', 0, c))
      .sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0];
    if (!pick) return G.log(g, `${me.name}: no instant or sorcery to cast from the graveyard.`);
    G.autoPay(g, factsOf(pick, defOf).manaCost || factsOf(pick, defOf).cost || '', 0, pick);
    pick.castAftermath = true; // exiled after it resolves
    runFor(game, g, pick, spellText(pick, defOf), 'cast from the graveyard', isOpps(game, g) ? null : ctx, defOf);
    if (g.cards[pick.iid] && pick.zone === 'graveyard') G.move(g, pick.iid, 'exile');
    G.counter(g, me.iid, m[1].toLowerCase(), 1, { effect: true });
    G.log(g, `${me.name}: cast ${pick.name} from the graveyard (exiled after) and got a ${m[1]} counter.`);
  }, (m, ctx) => !!ctx.self],
  // Lady Loki (see settleIfYouDo): the spell just cast is exiled; the next nonland card of the library is cast for free.
  [/^exile that spell for the next nonland card of your library: the difference in mana value to each opponent, and that card cast for free$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const sp = ctx.castSpell;
    if (!sp) return;
    const mv = cmcOfInst(sp, defOf);
    if (g.cards[sp.iid] && sp.zone !== 'exile') G.move(g, sp.iid, 'exile');
    let c = null;
    while (g.zones.library.length) { const iid = g.zones.library[0]; G.move(g, iid, 'exile'); if (!G.isLand(g.cards[iid])) { c = g.cards[iid]; break; } }
    if (!c) return;
    const n = Math.abs(mv - cmcOfInst(c, defOf));
    if (n && ctx.hitOpps) ctx.hitOpps(n, true);
    c.freeCast = true;
    c.xValue = 0;
    G.move(g, c.iid, 'battlefield', { cast: true });
    const game = gameOf(g, ctx) || g;
    if (isOpps(game, g) && c.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(c.typeLine))) { runFor(game, g, c, spellText(c, defOf), 'resolved', null, defOf); if (c.zone === 'battlefield') G.move(g, c.iid, 'graveyard'); }
    G.log(g, `${nameOfSrc(ctx)}: exiled ${sp.name}, cast ${c.name} for free, ${n} damage to each opponent.`);
  }, (m, ctx) => !!ctx.castSpell || !!ctx.hitOpps],
  // Toxic Deluge (see settleIfYouDo): you pick how much; Opp the least that kills your best creature (keeping 5 life).
  [/^pay any amount of life to give all creatures minus that much until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const tables = [g, otherOf(g, ctx)].filter(Boolean);
    const game = gameOf(g, ctx);
    const life = game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life;
    const tous = [...new Set(tables.flatMap(t => creatures(t).map(c => stats(c, factsOf(c, defOf)).tou)).filter(n => n > 0 && n < life))].sort((a, b) => a - b);
    if (!tous.length) return G.log(g, `${nameOfSrc(ctx)}: no creature worth paying life for.`);
    if (ctx.chooseModes) { ctx.chooseModes(tous.map(n => `Pay ${n} life: all creatures get -${n}/-${n} until end of turn`), 1, ctx.self); return 'pause'; }
    const o = otherOf(g, ctx);
    const best = o && creatures(o).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
    const n = best ? Math.min(stats(best, factsOf(best, defOf)).tou, Math.max(0, life - 5)) : 0;
    if (n > 0) runEffect(g, `pay ${n} life: all creatures get -${n}/-${n} until end of turn`, ctx);
  }],
  // Fire Covenant (see settleIfYouDo): you pick how much life; Opp pays what kills your creatures (smallest first) and keeps more than 5.
  [/^pay any amount of life to deal that much damage divided among target creatures$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    const life = game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life;
    const o = otherOf(g, ctx);
    const tous = (o ? creatures(o) : []).map(c => stats(c, factsOf(c, defOf)).tou).filter(n => n > 0).sort((a, b) => a - b);
    const sums = [];
    tous.reduce((acc, n) => { sums.push(acc + n); return acc + n; }, 0);
    const amounts = [...new Set([1, 2, 3, ...sums])].filter(n => n < life).sort((a, b) => a - b);
    if (!amounts.length) return G.log(g, `${nameOfSrc(ctx)}: not enough life to pay.`);
    if (ctx.chooseModes) { ctx.chooseModes(amounts.map(n => `Pay ${n} life: ${n} damage divided among target creatures`), 1, ctx.self); return 'pause'; }
    const n = sums.filter(k => life - k > 5).pop() || 0;
    if (n > 0) runEffect(g, `pay ${n} life: ${n} damage divided among target creatures`, ctx);
  }],
  [/^(\d+) damage divided among target creatures$/i, (g, m, ctx) => {
    for (let i = 0; i < Number(m[1]); i++) ctx.target({ action: 'damage', n: 1, what: 'creature' }, m[0], ctx.self);
  }, (m, ctx) => !!ctx.target],
  // Hoarder's Greed (see settleIfYouDo): clash: each reveals their top card; you win with the higher mana value (the cards stay on top).
  [/^lose (\w+) life to draw (\w+) cards, again while you win a clash$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const o = otherOf(g, ctx);
    const mv = t => { const c = t && t.zones && t.cards[t.zones.library[0]]; return c ? cmcOfInst(c, defOf) : -1; };
    let times = 0;
    for (;;) {
      times++;
      runEffect(g, `you lose ${m[1]} life`, ctx);
      G.drawCards(g, toNumber(m[2]) || 0, isOpps(gameOf(g, ctx) || g, g));
      const mine = mv(g);
      const theirs = mv(o);
      const won = mine > theirs;
      G.log(g, `${nameOfSrc(ctx)}: clash ${mine < 0 ? 'nothing' : mine} vs ${theirs < 0 ? 'nothing' : theirs}: ${won ? 'won, again' : 'lost'}.`);
      if (!won || times >= 20) break;
    }
  }],
  // Burning Curiosity (see settleIfYouDo): you're asked; Opp blights when it has a creature that can take it.
  [/^you may blight (\w+) to exile the top (\w+) cards instead of (\w+), playable until the end of your next turn$/i, (g, m, ctx) => {
    const more = `blight ${m[1]}. exile the top ${m[2]} cards of your library. until the end of your next turn, you may play those cards`;
    const fewer = `exile the top ${m[3]} cards of your library. until the end of your next turn, you may play those cards`;
    if (ctx.chooseModes && creatures(g).length) { ctx.chooseModes([`Blight ${m[1]}: ${more.replace(/^blight \w+\. /, '')}`, `Don't: ${fewer}`], 1, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    const ok = creatures(g).some(c => stats(c, factsOf(c, defOf)).tou > (toNumber(m[1]) || 1));
    runEffect(g, ok ? more : fewer, ctx);
  }, (m, ctx) => !!ctx.target],
  [/^blight (\w+): (.+)$/i, (g, m, ctx) => { runEffect(g, `blight ${m[1]}. ${m[2]}`, ctx); }],
  [/^don't: (.+)$/i, (g, m, ctx) => { runEffect(g, m[1], ctx); }],
  // Eventide's Shadow (see settleIfYouDo): the bad counters off yours and the good ones off theirs, as many as keep your life above 5.
  [/^remove counters from permanents to draw that many cards, losing that much life$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const life = game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life;
    let room = Math.max(0, life - 6);
    let n = 0;
    const o = otherOf(g, ctx);
    for (const [t, bad] of [[g, true], [o, false]]) {
      for (const c of t ? permanents(t) : []) {
        for (const k of Object.keys(c.counters || {})) {
          if (!(c.counters[k] > 0) || BAD_COUNTERS.test(k) !== bad) continue;
          const take = Math.min(room, c.counters[k]);
          if (!take) continue;
          G.counter(t, c.iid, k, -take);
          room -= take;
          n += take;
        }
      }
    }
    if (n) { G.drawCards(g, n, isOpps(game || g, g)); runEffect(g, `you lose ${n} life`, ctx); }
    G.log(g, `${nameOfSrc(ctx)}: removed ${n} counter${n === 1 ? '' : 's'}, drew ${n} and lost ${n} life.`);
  }],
  // Rousing Refrain: "Until end of turn, you don't lose this mana as steps and phases end." (mana stays in the pool here anyway);
  // "Exile Rousing Refrain with three time counters on it." (suspended again: upkeepSuspend)
  [/^until end of turn, you don't lose this mana as steps and phases end$/i, () => {}],
  [/^exile (.+?) with (\w+) time counters on it$/i, (g, m, ctx) => {
    const c = ctx.self;
    if (!c || !g.cards[c.iid]) return;
    G.move(g, c.iid, 'exile');
    c.counters = { ...(c.counters || {}), time: toNumber(m[2]) || 0 };
    c.suspended = true;
    G.log(g, `${c.name} was exiled with ${m[2]} time counters (suspended).`);
  }, (m, ctx) => !!ctx.self && isSelf(m[1], ctx.self)],
  // Surge to Victory, Renegade Bull (see settleIfYouDo): an instant or sorcery card from your graveyard (you pick; Opp its priciest) is exiled.
  [/^(surge an|exile an) instant or sorcery card from your graveyard(?: to cast a copy of it for free)?$/i, (g, m, ctx) => {
    const spec = { from: 'graveyard', what: 'instant or sorcery', min: /^surge/i.test(m[1]) ? 1 : 0, max: 1, action: /^surge/i.test(m[1]) ? 'surge' : 'castCopy', title: 'Choose an instant or sorcery card in your graveyard' };
    const ids = choiceIds(g, spec, ctx);
    if (!ids.length) return G.log(g, `${nameOfSrc(ctx)}: no instant or sorcery card in the graveyard.`);
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
    const defOf = defOfCtx(ctx);
    const ok = ids.filter(iid => canRunAll(spellText(g.cards[iid], defOf), Object.assign({}, ctx, { self: g.cards[iid] })));
    const pick = (ok.length ? ok : ids).sort((a, b) => cmcOfInst(g.cards[b], defOf) - cmcOfInst(g.cards[a], defOf))[0];
    applyChoice(g, spec, [pick], ctx);
  }],
  // Creative Technique (see settleIfYouDo): the card can be cast for free this turn (from exile: castOptions / app.js's exile menu).
  [/^shuffle and exile the first nonland card from the top to cast for free this turn, the rest on the bottom$/i, (g, m, ctx) => {
    G.shuffle(g);
    const seen = [];
    let hit = null;
    while (g.zones.library.length) {
      const iid = g.zones.library[0];
      if (!G.isLand(g.cards[iid])) { hit = iid; break; }
      seen.push(iid);
      G.move(g, iid, 'exile');
    }
    if (hit) { G.move(g, hit, 'exile'); g.cards[hit].playable = { free: true }; }
    G.shuffleArray(seen).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    G.log(g, `${nameOfSrc(ctx)}: ${hit ? `exiled ${g.cards[hit].name} to cast for free this turn` : 'no nonland card'}; ${seen.length} on the bottom.`);
  }],
  // Rite of Replication (see settleIfYouDo): five copies when kicked.
  [/^create a token that's a copy of target (.+?), (\w+) if kicked$/i, (g, m, ctx) => {
    ctx.target({ action: 'copy', n: ctx.self && ctx.self.kicked ? toNumber(m[2]) || 1 : 1, what: m[1] }, m[0], ctx.self);
  }, (m, ctx) => !!ctx.target],
  // Prismari Pianist (see settleIfYouDo): more tokens for a big spell (ctx.castSpell).
  [/^create (an? (.+?) creature token), (\w+) if that spell has mana value (\d+) or more$/i, (g, m, ctx) => {
    const big = ctx.castSpell && cmcOfInst(ctx.castSpell, defOfCtx(ctx)) >= Number(m[4]);
    runEffect(g, big ? `create ${m[3]} ${m[2]} creature tokens` : `create ${m[1]}`, ctx);
  }],
  // Leitmotif Composer: "Creatures named Leitmotif Composer can't be blocked this turn."
  [/^creatures named (.+?) can't be blocked this turn$/i, (g, m, ctx) => {
    const list = creatures(g, c => c.name.toLowerCase() === m[1].toLowerCase());
    list.forEach(c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] }; });
    G.log(g, `${nameOfSrc(ctx)}: ${list.length} creature${list.length === 1 ? '' : 's'} named ${m[1]} can't be blocked this turn.`);
  }],
  // Claim Jumper (see settleIfYouDo): the first Plains card found each time (a Plains is a Plains).
  [/^while an opponent controls more lands than you, twice at most, put an? (\w+) card from your library onto the battlefield tapped$/i, (g, m, ctx) => {
    const o = otherOf(g, ctx);
    const lands = t => (t && t.zones ? permanents(t).filter(G.isLand).length : 0);
    let n = 0;
    for (let i = 0; i < 2 && o && lands(o) > lands(g); i++) {
      const iid = g.zones.library.find(id => isA(g.cards[id], singular(m[1])));
      if (!iid) break;
      G.move(g, iid, 'battlefield', { put: true });
      g.cards[iid].tapped = true;
      n++;
    }
    if (n) G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: put ${n} ${m[1]} card${n === 1 ? '' : 's'} onto the battlefield tapped.`);
  }, (m, ctx) => !!ctx.other],
  // Fateful Tempest (see settleIfYouDo): you vote (ctx.chooseModes); the other player's vote is picked for them (the one that costs the caster
  // more: present when they're low on life, past otherwise).
  [/^each player votes past or present: a card milled for each past vote and that much damage to each opponent, a card exiled to play for each present vote$/i, (g, m, ctx) => {
    if (ctx.chooseModes) { ctx.chooseModes(['Vote past: mill a card, damage equal to its mana value', 'Vote present: exile the top card to play'], 1, ctx.self); return 'pause'; }
    runEffect(g, `tempest votes ${isOpps(gameOf(g, ctx) || g, g) ? 'past' : 'present'}`, ctx);
  }, (m, ctx) => !!ctx.hitOpps],
  [/^vote (past|present): .+$/i, (g, m, ctx) => { runEffect(g, `tempest votes ${m[1].toLowerCase()}`, ctx); }],
  [/^tempest votes (past|present)$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx) || g;
    const theirLife = lifeOf(game, isOpps(game, g) ? 'you' : 'opp');
    const votes = [m[1].toLowerCase(), theirLife <= 8 ? 'present' : 'past'];
    const past = votes.filter(v => v === 'past').length;
    const present = votes.length - past;
    const defOf = defOfCtx(ctx);
    const milled = g.zones.library.slice(0, past);
    milled.forEach(iid => G.move(g, iid, 'graveyard'));
    const dmg = milled.reduce((k, iid) => k + cmcOfInst(g.cards[iid], defOf), 0);
    if (dmg) ctx.hitOpps(dmg);
    const ids = g.zones.library.slice(0, present);
    ids.forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].playable = { until: g.turn + 1 }; });
    G.log(g, `${nameOfSrc(ctx)}: votes ${votes.join(' and ')}; milled ${past} (${dmg} damage to each opponent), exiled ${present} to play until the end of the next turn.`);
  }, (m, ctx) => !!ctx.hitOpps],
  // Sevinne's Reclamation: "If this spell was cast from a graveyard, you may copy this spell and may choose a new target for the copy." (flashback)
  [/^if this spell was cast from a graveyard, you may copy this spell and may choose a new target for the copy$/i, (g, m, ctx) => {
    if (!ctx.self || !ctx.self.castAftermath) return;
    const first = spellText(ctx.self, defOfCtx(ctx)).split(/\.\s+/)[0];
    G.log(g, `${ctx.self.name}: cast from the graveyard, so it's copied.`);
    return runEffect(g, first, ctx).length ? undefined : undefined;
  }, (m, ctx) => !!ctx.self],
  // Ao, the Dawn Sky (see settleIfYouDo): you pick from the top cards; Opp its priciest that fit.
  [/^dig the top (\w+) cards for any number of (.+?) cards with total mana value (\d+) or less onto the battlefield, the rest on the bottom$/i, (g, m, ctx) => {
    const top = g.zones.library.slice(0, toNumber(m[1]) || 0);
    const spec = { from: 'library', ids: top.filter(iid => cardFits(g.cards[iid], m[2])), rest: top, min: 0, max: top.length, mvTotal: Number(m[3]), action: 'toBattlefield', title: `Put ${m[2]} cards with total mana value ${m[3]} or less onto the battlefield` };
    if (ctx.choose && spec.ids.length) { ctx.choose(spec, ctx.self); return 'pause'; }
    if (spec.ids.length) autoChoice(g, spec, ctx); // (it applies the choice)
    else applyChoice(g, spec, [], ctx);
  }],
  // Hofri Ghostforge (see settleIfYouDo): the creature that died is exiled; a token copy that's a Spirit too comes, and when the token
  // leaves the battlefield the card goes back to its owner's graveyard (cardMoved).
  [/^exile it for a token copy that's also a spirit, the card back to the graveyard when the token leaves$/i, (g, m, ctx) => {
    const dead = ctx.dead;
    const from = ctx.deadT || g;
    if (!dead || dead.zone !== 'graveyard' || from.cards[dead.iid] !== dead) return G.log(g, `${nameOfSrc(ctx)}: that card isn't in the graveyard any more.`);
    G.move(from, dead.iid, 'exile');
    const before = new Set(g.zones.battlefield);
    G.copyAsToken(from === g ? g : from, dead.iid);
    g.zones.battlefield.filter(iid => !before.has(iid)).map(iid => g.cards[iid]).filter(c => c && c.token).forEach(tok => {
      tok.becomes = { pt: null, types: ['spirit'], kw: [], forever: true };
      tok.returnOnLeave = { iid: dead.iid };
    });
    G.log(g, `${nameOfSrc(ctx)}: exiled ${dead.name} and made a Spirit token copy of it.`);
  }],
  // Augusta (see settleIfYouDo): each player's card is picked for them: the controller's side a nonland card (for the counters), the other a land when it can.
  [/^each player exiles a card from their graveyard, an? ([\w+/-]+) counter on target attacking creature for each nonland one$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    let n = 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const cards = t.zones.graveyard.map(iid => t.cards[iid]).filter(Boolean);
      if (!cards.length) continue;
      const mine = t === g;
      const pick = (mine ? cards.filter(c => !G.isLand(c)) : cards.filter(c => G.isLand(c)))[0] || cards.sort((a, b) => cmcOfInst(a, defOf) - cmcOfInst(b, defOf))[0];
      G.move(t, pick.iid, 'exile');
      if (!G.isLand(pick)) n++;
      G.log(t, `${nameOfSrc(ctx)}: exiled ${pick.name} from the graveyard.`);
    }
    if (n) ctx.target({ action: 'counter', n, kind: m[1].toLowerCase(), what: 'attacking creature', kw: [] }, m[0], ctx.self);
  }, (m, ctx) => !!ctx.target],
  // Guardian of Faith: "any number of other target creatures you control phase out" (you pick; Opp keeps them in)
  [/^any number of other target creatures you control phase out$/i, (g, m, ctx) => {
    const spec = { from: 'battlefield', mine: true, what: 'creature', min: 0, max: 99, action: 'phaseOut', title: 'Phase out any number of your other creatures', ids: creatures(g, c => !ctx.self || c !== ctx.self).map(c => c.iid) };
    if (!spec.ids.length) return;
    if (ctx.choose) { ctx.choose(spec, ctx.self); return 'pause'; }
  }],
  // Skyclave Apparition (leaving): "the exiled card's owner creates an X/X blue Illusion creature token, where X is the mana value of the exiled card".
  [/^the exiled card's owner creates an x\/x (\w+) (\w+) creature token, where x is the mana value of the exiled card$/i, (g, m, ctx) => {
    const ex = ctx.self && ctx.self.exiledCard;
    if (!ex) return G.log(g, `${nameOfSrc(ctx)}: no card was exiled with it.`);
    delete ctx.self.exiledCard;
    const game = gameOf(g, ctx) || g;
    const t = ex.owner === 'you' ? game : game.bot && game.bot.s;
    if (!t) return;
    const name = m[2].replace(/^\w/, ch => ch.toUpperCase());
    const tok = G.createToken(t, { custom: true, name, typeLine: `Token Creature — ${name}`, pt: `${ex.mv}/${ex.mv}`, text: '' }, { quiet: true });
    tok.tokenColors = [{ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[m[1].toLowerCase()]].filter(Boolean);
    if (t !== game) tok.bot = facts({ typeLine: tok.typeLine, oracle: '', power: String(ex.mv), toughness: String(ex.mv) });
    G.log(g, `${nameOfSrc(ctx)} left: the exiled card's owner made a ${ex.mv}/${ex.mv} ${name}.`);
  }],
  // Excava, the Risen Past: "It's a 1/1 Spirit creature with flying in addition to its other types." (the card it just returned, for good)
  [/^it's an? (\d+)\/(\d+) (\w+) creature with ([a-z ,]+?) in addition to its other types$/i, (g, m, ctx) => {
    const c = g.lastMoved;
    if (!c || c.zone !== 'battlefield' || !permanents(g).includes(c)) return;
    c.becomes = { pt: `${m[1]}/${m[2]}`, types: [m[3].toLowerCase()], kw: kwWords(m[4]), forever: true };
    G.log(g, `${c.name} is a ${m[1]}/${m[2]} ${m[3]} creature with ${m[4]}.`);
  }],
  // Lattice Library, Fractal Harness, Deekah, Primo: counters on the token just made (ctx.made): "Put a number of +1/+1 counters on it equal to
  // the number of study counters on this enchantment."; "Put X +1/+1 counters on it and attach this Equipment to it." (X: the card's own)
  [/^put (x|a number of|an?|\w+) ([\w+/-]+) counters? on it(?: equal to (?:the number of )?(.+?))?( and attach this equipment to it)?$/i, (g, m, ctx) => {
    const tok = g.cards[(ctx.made || []).slice(-1)[0]];
    if (!tok || tok.zone !== 'battlefield') return;
    const n = /^a number of$/i.test(m[1]) ? (/^\d+$/.test(m[3]) ? Number(m[3]) : countOf(g, m[3], ctx.self, ctx) || 0) : /^x$/i.test(m[1]) ? (ctx.self && ctx.self.xValue) || 0 : toNumber(m[1]) || 0;
    if (n) G.counter(g, tok.iid, m[2].toLowerCase(), n, { effect: true });
    if (m[4] && ctx.self && ctx.self.zone === 'battlefield') G.attach(g, ctx.self.iid, tok.iid, attachBonus(oracleText(ctx.self, defOfCtx(ctx))));
    G.log(g, `${nameOfSrc(ctx)}: ${n} ${m[2]} counter${n === 1 ? '' : 's'} on ${tok.name}${m[4] ? `, and ${ctx.self.name} is attached to it` : ''}.`);
  }, (m, ctx) => (ctx.made || []).length > 0 && (!/^a number of$/i.test(m[1]) || !!m[3])],
  // Decisive Denial, Quandrix Charm, Quandrix Command: "Counter target noncreature spell unless its controller pays {3}." The spell Opp is casting
  // (game.bot.s.stack, waiting for your answer); it pays when it can.
  [/^counter target (?:(\w+(?: or \w+)?) )?spell(?: unless its controller pays \{(\d+)\})?$/i, (g, m, ctx) => {
    const game = gameOf(g, ctx);
    const s = game && game.bot && game.bot.s;
    const inst = s && s.stack && s.cards[s.stack.iid];
    if (!inst || isOpps(game, g)) return G.log(g, `${nameOfSrc(ctx)}: no spell to counter.`);
    if (m[1] && !m[1].split(/\s+or\s+/).some(w => (/^non(.+)$/i.test(w) ? !isA(inst, w.slice(3)) : isA(inst, w)))) return G.log(g, `${nameOfSrc(ctx)}: ${inst.name} isn't a ${m[1]} spell.`);
    if (m[2] && affordable(s, `{${m[2]}}`, 0)) { onOpp(game, () => G.autoPay(s, `{${m[2]}}`)); return G.log(s, `Opp paid {${m[2]}}, so ${inst.name} isn't countered.`); }
    counterStack(game);
  }],
  // Mistrise Village: "The next spell you cast this turn can't be countered." Boseiju, Who Shelters All: "If that mana is spent on an instant or
  // sorcery spell, that spell can't be countered." (read as the next one you cast this turn; oppCounters)
  [/^(?:the next spell you cast this turn|if that mana is spent on an? (.+?) spell, that spell) can't be countered$/i, (g, m, ctx) => {
    g.noCounter = { turn: g.turn, what: m[1] || '' };
    G.log(g, `${nameOfSrc(ctx)}: the next ${m[1] ? `${m[1]} ` : ''}spell you cast this turn can't be countered.`);
  }],
  // Energy (Aetherstorm Roc): "you get {E}" adds to g.energy; "pay energy 2 to do "…"" (see settleIfYouDo) spends it when there's enough.
  [/^you get ((?:\{E\})+)$/i, (g, m, ctx) => {
    const n = gainEnergy(g, m[1].match(/\{E\}/gi).length, defOfCtx(ctx));
    G.log(g, `${nameOfSrc(ctx)}: ${n} energy (now ${g.energy}).`);
  }],
  [/^you get (\w+) energy$/i, (g, m, ctx) => {
    const n = gainEnergy(g, toNumber(m[1]) || 0, defOfCtx(ctx));
    G.log(g, `${nameOfSrc(ctx)}: ${n} energy (now ${g.energy}).`);
  }],
  // "the greatest power among creatures you control" (Peema Aether-Seer), "this creature's power" (Rampaging Aetherhood), a number (filled in).
  [/^you get energy equal to (.+)$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const p = m[1].trim().toLowerCase();
    const spent = /^the amount of mana spent to cast that spell$/.test(p) ? (ctx.castSpell ? cmcOfInst(ctx.castSpell, defOf) : 0) : null;
    const n = spent != null ? spent : /^\d+$/.test(p) ? Number(p) : /^the greatest power among creatures you control$/.test(p) ? Math.max(0, ...creatures(g).map(c => stats(c, factsOf(c, defOf)).pow))
      : (countOf(g, p, ctx.self, ctx) || 0);
    const got = gainEnergy(g, n, defOf);
    G.log(g, `${nameOfSrc(ctx)}: ${got} energy (now ${g.energy}).`);
  }, (m, ctx) => /^(\d+|the greatest power among creatures you control|the amount of mana spent to cast that spell)$/i.test(m[1].trim()) || countOf(null, m[1], null, ctx) != null],
  // Saheeli's "pay energy 3 to do …" when the "you may" came first (settleEnergy runs on each part too)
  [/^you may pay ((?:\{E\}\s*)+) to do "(.+)"$/i, (g, m, ctx) => runEffect(g, `pay energy ${m[1].match(/\{E\}/gi).length} to do "${m[2]}"`, ctx).length ? undefined : undefined, (m, ctx) => canRunAll(settleEnergy(m[2]), ctx)],
  // Saheeli, Sublime Artificer (settleEnergy): the copy is made like Mirage Mirror's, on your least valuable artifact.
  [/^your weakest artifact becomes a copy of target artifact or creature you control until end of turn$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const a = permanents(g).filter(c => isA(c, 'artifact') && !c.original).sort((x, y) => worthOf(x, defOf) - worthOf(y, defOf))[0];
    if (!a) return G.log(g, `${nameOfSrc(ctx)}: no artifact to make a copy.`);
    runEffect(g, 'this artifact becomes a copy of target artifact or creature you control until end of turn', { ...ctx, self: a });
  }],
  // Corpse Augur (settleZombies): the graveyard with more creature cards, unless that much life would kill you.
  [/^draw cards and lose life by the creature cards in a player's graveyard$/i, (g, m, ctx) => {
    const counts = [g, otherOf(g, ctx)].filter(t => t && t.zones).map(t => t.zones.graveyard.filter(iid => G.isCreature(t.cards[iid])).length);
    const game = gameOf(g, ctx) || g;
    const life = isOpps(game, g) ? game.oppLife : game.life;
    const n = counts.filter(k => k < life).sort((a, b) => b - a)[0] || 0;
    G.drawCards(g, n);
    addLife(game, isOpps(game, g) ? 'opp' : 'you', -n);
    G.log(g, `${nameOfSrc(ctx)}: drew ${n} and lost ${n} life.`);
  }],
  // Gate to the Afterlife (settleZombies)
  [/^put a card named (.+?) from your graveyard, hand, or library onto the battlefield$/i, (g, m, ctx) => {
    const name = m[1].toLowerCase();
    const iid = ['graveyard', 'hand', 'library'].flatMap(z => g.zones[z]).find(i => String(g.cards[i].name).toLowerCase() === name);
    if (!iid) return G.log(g, `${nameOfSrc(ctx)}: no card named ${m[1]}.`);
    const fromLib = g.cards[iid].zone === 'library';
    G.move(g, iid, 'battlefield', { put: true });
    if (fromLib) G.shuffle(g);
    G.log(g, `${nameOfSrc(ctx)}: put ${g.cards[iid].name} onto the battlefield.`);
  }],
  // Dread Summons (settleZombies)
  [/^each player mills (\w+) cards, a tapped 2\/2 black zombie for you for each creature card milled$/i, (g, m, ctx) => {
    const n = toNumber(m[1]) || 0;
    let k = 0;
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      const top = t.zones.library.slice(0, n);
      G.mill(t, n);
      k += top.filter(iid => G.isCreature(t.cards[iid]) && t.cards[iid].zone === 'graveyard').length;
    }
    if (k) runEffect(g, `create ${k} tapped 2/2 black Zombie creature tokens`, ctx);
    G.log(g, `${nameOfSrc(ctx)}: ${k} creature card${k === 1 ? '' : 's'} milled.`);
  }],
  // Champion of Wits (settleZombies): "draw cards equal to its power. If you do, discard two cards."
  [/^draw cards equal to its power, discarding (\w+)$/i, (g, m, ctx) => {
    const n = Math.max(0, stats(ctx.self, factsOf(ctx.self, defOfCtx(ctx))).pow);
    if (!n) return;
    G.drawCards(g, n);
    return runEffect(g, `discard ${m[1]} cards`, ctx).length ? undefined : undefined;
  }, (m, ctx) => !!ctx.self],
  // Forgotten Creation (settleZombies)
  [/^wheel your hand for as many cards$/i, (g, m, ctx) => {
    const hand = [...g.zones.hand];
    hand.forEach(iid => G.move(g, iid, 'graveyard'));
    G.drawCards(g, hand.length);
    G.log(g, `${nameOfSrc(ctx)}: discarded ${hand.length} and drew that many.`);
  }],
  // The Scarab God, God-Pharaoh's Gift (settleZombies): the best creature card, as a 4/4 black Zombie token (with haste: the Gift's).
  [/^zombify the best creature card from (a|your) graveyard( with haste)?$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const tables = (/^a$/i.test(m[1]) ? [g, otherOf(g, ctx)] : [g]).filter(t => t && t.zones);
    const pool = tables.flatMap(t => t.zones.graveyard.map(iid => ({ t, c: t.cards[iid] }))).filter(x => x.c && G.isCreature(x.c));
    const pick = pool.sort((a, b) => value(stats(b.c, factsOf(b.c, defOf))) - value(stats(a.c, factsOf(a.c, defOf))))[0];
    if (!pick) return G.log(g, `${nameOfSrc(ctx)}: no creature card to exile.`);
    if (pick.t !== g) { G.move(pick.t, pick.c.iid, 'exile'); pick.c.exiledWith = ctx.self && ctx.self.iid; }
    const before = new Set(g.zones.battlefield);
    if (pick.t !== g) {
      // another player's card: the token is made from a copy of its facts on your side
      const tok = G.createToken(g, { id: pick.c.id, name: pick.c.name, typeLine: pick.c.typeLine }, { quiet: true });
      tok.basePT = '4/4';
      tok.tokenColors = ['B'];
      if (pick.c.bot) tok.bot = { ...pick.c.bot, power: '4', toughness: '4', pow: 4, tou: 4 };
      if (!/\bzombie\b/i.test(tok.typeLine)) tok.typeLine = `${tok.typeLine}${tok.typeLine.includes('—') ? '' : ' —'} Zombie`;
      G.log(g, `${nameOfSrc(ctx)}: a 4/4 black Zombie token copy of ${pick.c.name}.`);
    } else runEffect(g, 'create a 4/4 black zombie token copy of that card', Object.assign({}, ctx, { zombieOf: pick.c }));
    if (m[2]) g.zones.battlefield.filter(iid => !before.has(iid)).forEach(iid => { const c = g.cards[iid]; c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; });
  }],
  // Hashaton (discardWatch): "create a tapped token that's a copy of that card, except it's a 4/4 black Zombie" (the discarded card stays put)
  [/^create a tapped 4\/4 black zombie token copy of the discarded card$/i, (g, m, ctx) => {
    const c = ctx.zombieOf;
    if (!c) return;
    const tok = G.copyAsToken(g, c.iid);
    if (!tok) return;
    if (c.bot) tok.bot = { ...c.bot, power: '4', toughness: '4', pow: 4, tou: 4 };
    tok.basePT = '4/4';
    tok.tokenColors = ['B'];
    tok.tapped = true;
    if (!/\bzombie\b/i.test(tok.typeLine)) tok.typeLine = `${tok.typeLine}${tok.typeLine.includes('—') ? '' : ' —'} Zombie`;
    G.log(g, `${nameOfSrc(ctx)}: a tapped 4/4 black Zombie token copy of ${c.name}.`);
  }, (m, ctx) => true],
  // Embalm (Vizier of Many Faces, graveAbilities): a white Zombie token copy of the card.
  [/^create a white zombie token copy of this card$/i, (g, m, ctx) => {
    const c = ctx.self;
    if (!c || !g.cards[c.iid]) return;
    if (c.zone !== 'exile') G.move(g, c.iid, 'exile');
    const tok = G.copyAsToken(g, c.iid);
    if (!tok) return;
    tok.tokenColors = ['W'];
    tok.embalmed = true;
    if (!/\bzombie\b/i.test(tok.typeLine)) tok.typeLine = `${tok.typeLine}${tok.typeLine.includes('—') ? '' : ' —'} Zombie`;
    G.log(g, `${nameOfSrc(ctx)}: a white Zombie token copy of ${c.name} (embalm).`);
  }],
  // Liliana, Death's Majesty (settleZombies): the creature card returned is a black Zombie too.
  [/^return target creature card from your graveyard to the battlefield as a black zombie$/i, (g, m, ctx) => {
    const before = new Set(g.zones.battlefield);
    const left = runEffect(g, 'return target creature card from your graveyard to the battlefield', ctx);
    g.zones.battlefield.filter(iid => !before.has(iid)).forEach(iid => { const c = g.cards[iid]; c.extraTypes = [...new Set([...(c.extraTypes || []), 'zombie'])]; c.tokenColors = [...new Set([...(c.tokenColors || []), 'B'])]; });
    if (left.length) G.log(g, `${nameOfSrc(ctx)}: do by hand: ${left.join('; ')}.`);
  }],
  // Liliana, Death's Majesty: "Destroy all non-Zombie creatures." Organic Extinction: "Destroy all nonartifact creatures."
  [/^destroy all non-?(\w+) creatures$/i, (g, m, ctx) => {
    const defOf = defOfCtx(ctx);
    const game = gameOf(g, ctx);
    const gone = [];
    for (const t of [g, otherOf(g, ctx)].filter(x => x && x.zones)) {
      for (const c of creatures(t)) {
        if (isA(c, m[1].toLowerCase()) || stats(c, factsOf(c, defOf)).kw.has('indestructible') || (game && regenerates(game, c, defOf, isOpps(game, t)))) continue;
        G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
        gone.push(c.name);
      }
    }
    G.log(g, `${nameOfSrc(ctx)}: destroyed ${gone.length ? andList(gone) : 'nothing'}.`);
  }],
];
