/*
 * The computer opponent (Opp), part 2 of 11: 02-deck-lines.js
 *
 * Wordings of particular decks and precons: "vampires", the 16–20-cards-left precons (B29) and the
 * 6–15-cards-left precons (NEAR), with the always-on lines, triggers, counts and conditions they
 * add. Then turning cards face up, and PICKED / applyChoice: what happens to the cards picked in a
 * choice.
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';

// ---------- "vampires" (Edgar Markov, archidekt.com/decks/27914654): its lines, for this file and coverage.js ----------
const VAMP = {
  BLOODLETTER: /^if an opponent would lose life during your turn, they lose twice that much life instead\.?$/i, // Bloodletter of Aclazotz (lifeChanged)
  MADNESS_UNTAP: /^whenever you discard a card, if it has madness, untap (.+?)\.?$/i, // Anje Falkenrath (discardWatch)
  BATTLE_STRAIN: /^whenever a creature blocks, (?:this \w+|.+?) deals (\w+) damage to that creature's controller\.?$/i, // (blockWatch)
  CROOKED: /^whenever a creature card leaves your graveyard, (?:you may )?(.+)$/i, // Along the Crooked Way (graveWatch)
  RENEWAL: /^whenever a creature is put into your graveyard from the battlefield, you may sacrifice (?:this \w+|.+?)\. if you do, return that card to the battlefield\.?$/i, // Angelic Renewal (graveWatch)
  PLOT: /^plot (?:\{[^}]+\})+$/i, // Brimstone Roundup: plotted from your hand like a spell (handAbilities)
};
// The turn as both tables see it ("this turn" for an ability that can be used on either player's turn).
const turnKey = (g, ctx) => `${g.turn}/${(otherOf(g, ctx) || {}).turn || 0}`;

// ---------- the 16–20-cards-left precons (Creative Energy … Undead Unleashed): their lines, for this file and coverage.js ----------
const B29 = {
  ENERGY_TWICE: /^if you would get one or more \{E\}\s*, you get twice that many \{E\}\s*instead\.?$/i, // Aether Refinery
  ENERGY_PLUS: /^if you would get one or more \{E\}\s*, you get that many plus one \{E\}\s*instead\.?$/i, // Izzet Generatorium
  ENERGY_DISCOUNT: /^this spell costs \{(\d+)\} less to cast for each \{E\}\s*you've paid or lost this turn\.?$/i, // Blaster Hulk (selfDiscount)
  FABRICATE_ALL: /^other nontoken creatures you control have fabricate (\d+)\.?$/i, // Cayth (enterEffectsNow)
  EXCESS_ENERGY: /^whenever this creature deals combat damage to a creature, if that creature was dealt excess damage this turn, you get x \{E\}\s*, where x is that excess damage\.?$/i, // Overclocked Electromancer (hitCreature)
  VIPER: /^whenever this creature deals combat damage to a creature, destroy that creature at end of combat\.?$/i, // Ohran Viper: read as deathtouch (keywords)
  CRYPT_GHAST: /^whenever you tap a swamp for mana, add an additional \{b\}\.?$/i, // (refreshGrants' swampExtra, game.js's auraMana)
  PERSECUTOR: /^you can't win the game and your opponents can't lose the game\.?$/i, // Abyssal Persecutor (refreshGrants' cantLose)
  UNTAP_OTHERS: /^untap all (green and\/or blue creatures|artifacts) you control during each other player's untap step\.?$/i, // Murkfiend Liege, Unwinding Clock (upkeepSuspend)
  SELF_COUNTER: /^whenever (a|one or more) ([\w+/-]+) counters? (?:is|are) put on this creature, (?:you may )?(.+)$/i, // Fathom Mage, Sharktocrab (countersPut)
  NO_COUNTER: /^(creature and enchantment|creature) spells you control(?: with power (\d+) or greater)? can't be countered\.?$/i, // Destiny Spinner, Spellbreaker Behemoth (oppCounters)
  EXTORT_ALL: /^other creatures you control have extort\.?$/i, // Pontiff of Blight (spellCast's extort)
  NO_FLIER_ATTACK: /^creatures with flying can't attack you(?: or planeswalkers you control)?\.?$/i, // Sandwurm Convergence (barredFromYou)
  DEVOTION: /^as long as your devotion to (white|blue|black|red|green)(?: and (white|blue|black|red|green))? is less than (\w+), (.+?) isn't a creature\.?$/i, // Heliod, Erebos (refreshGrants' notCreature)
  STARFIELD: /^as long as you control (\w+) or more enchantments, each other non-aura enchantment you control is a creature in addition to its other types and has base power and base toughness each equal to its mana value\.?$/i, // Starfield of Nyx (refreshGrants)
  TOTAL_MV_DISCOUNT: /^this spell costs \{x\} less to cast, where x is the total mana value of noncreature (\w+?)s you control\.?$/i, // Nyxborn Behemoth (selfDiscount)
  LIFE_CAST: /^once during each of your turns, you may cast an? (\w+) spell by paying life equal to its mana value rather than paying its mana cost\.?$/i, // Demon of Fate's Design (costChoices)
  NARCI: /^whenever the final chapter ability of a saga you control resolves, each opponent loses x life and you gain x life, where x is that saga's mana value\.?$/i, // Narci (loreUp)
  ABUNDANCE: /^if you would draw a card, you may instead choose land or nonland and reveal cards from the top of your library until you reveal a card of the chosen kind\. put that card into your hand and put all other cards revealed this way on the bottom of your library in any order\.?$/i, // (drawInstead)
  ATTACKED_ANY: /^whenever an opponent attacks you and\/or one or more planeswalkers you control, (?:you may )?(.+)$/i, // Cunning Rhetoric (attackedBy)
  NO_COMBAT_CAST: /^your opponents can't cast spells during combat\.?$/i, // Marisi (oppInstantAt; Opp's doesn't stop you)
  SURVIVORS: /^(\w+?)s your opponents control can't block, and they can't attack you or planeswalkers you control\.?$/i, // Varchild (staticExtra)
  TOKEN_SHIELD: /^prevent all damage that would be dealt to creature tokens you control\.?$/i, // Emmara Tandris (staticExtra: indestructible, approx.)
  ONE_BLOCKER: /^(.+?) can't be blocked by more than one creature\.?$/i, // Tahngarth (staticExtra)
  SCULPTURES: /^(\w+?)s you control can't attack or block\.?$/i, // Doomed Artisan (staticExtra)
  IMPROVISE_ALL: /^nonartifact spells you cast have improvise\.?$/i, // Inspiring Statuary (hasImprovise)
  FIRST_DURING: /^whenever you cast your first spell during each (of your turns|opponent's turn), (?:you may )?(.+)$/i, // Rashmi and Ragavan, Alela (spellCast)
  PAIN_FIRST: /^whenever a player casts their first spell each turn, they create a treasure token\.?$/i, // Pain Distributor (spellCast)
  PAIN_ART: /^whenever an artifact an opponent controls is put into a graveyard from the battlefield, (?:this creature|.+?) deals (\d+) damage to that player\.?$/i, // Pain Distributor (cardMoved)
  TAHNGARTH: /^whenever an opponent attacks with one or more creatures, if (?:tahngarth|this creature) is tapped, you may have that opponent gain control of .+?$/i, // never done with one opponent
  TRAXOS: /^(.+?) enters tapped and doesn't untap during your untap step\.?$/i, // (refreshGrants' noUntap, game.js's entersTapped)
  TWO_ANY: /^enchanted land has "\{t\}: add two mana of any one colou?r\.?"\.?$/i, // Weirding Wood, Gift of Paradise (game.js: an extra mana of any color)
  ARTIFACT_OFFERING: /^(\w+) offering$/i, // Blast-Furnace Hellkite (costChoices)
  ATTACKING_OPPS: /^creatures attacking your opponents have ([a-z ]+)\.?$/i, // Blast-Furnace Hellkite (staticExtra: your attackers)
  ARTIFACTS_LEAVE: /^whenever one or more artifacts you control leave the battlefield during your turn, (.+?)\.? this ability triggers only once each turn\.?$/i, // Oni-Cult Anvil (cardMoved)
  WARD_ALL: /^permanents you control have ward \{(\d+)\}\.?$/i, // Wondrous Crucible (staticExtra)
  MANA_SPENT: /^(.+?) enters with a number of \+1\/\+1 counters on it equal to the amount of mana spent to cast it\.?$/i, // Gyrus, Marath (enterTrigger)
  ERIS: /^this spell costs \{(\d+)\} less to cast for each different mana value among instant and sorcery cards in your graveyard\.?$/i, // (selfDiscount)
  OCTAVIA: /^this spell costs \{(\d+)\} less to cast if you have (\w+) or more instant and\/or sorcery cards in your graveyard\.?$/i, // (selfDiscount)
  XANTCHA_ENTER: /^(.+?) enters under the control of an opponent of your choice\.?$/i, // (enterTrigger gives it away)
  XANTCHA_ATTACK: /^(.+?) attacks each combat if able and can't attack its owner or planeswalkers its owner controls\.?$/i, // (staticExtra: one opponent, so never while given away)
  XANTCHA_PAY: /^((?:\{[^}]+\})+): (?:.+?)'s controller loses (\w+) life and you draw a card\. any player may activate this ability\.?$/i, // (anyPlayerAbility; app.js's menu on Opp's card)
  SECRET_CHOICE: /^as this creature enters, secretly choose an opponent\.?$/i, // Emissary of Grudges, Stalking Leonin: one opponent, so it's chosen
  FOUNDRY: /^\{t\}: add \{u\}\. when you spend this mana to cast an instant or sorcery spell with mana value \d+ or less, you may exile that spell instead/i, // Forger's Foundry (spellCast)
  UMBRA_MYSTIC: /^auras attached to permanents you control have umbra armor\.?$/i, // Umbra Mystic (regenerates)
  TITHE_TAKER: /^during your turn, spells your opponents cast cost \{(\d+)\} more to cast and abilities your opponents activate cost \{\d+\} more to activate unless they're mana abilities\.?$/i, // (tableRules)
  CAREFUL: /^as long as enchanted permanent is a creature, it gets \+\d+\/\+\d+ and has [a-z ]+?(?: and "(.+?)\.?")?\.?$/i, // Careful Cultivation (attachBonus)
  SIONA: /^whenever an aura you control becomes attached to a creature you control, (.+)$/i, // Siona (enterTrigger: as an Aura of yours enters)
  ORCHARD: /^whenever you tap this land for mana, target opponent creates (.+)$/i, // Forbidden Orchard (manaTapped)
  GOND_GATE: /^gates you control enter untapped\.?$/i, // Gond Gate (refreshGrants' gatesUntapped, game.js)
  TIMELY_WARD: /^you may cast this spell as though it had flash if it targets a commander\.?$/i, // you cast when you like here
  WANDERER_CAP: /^no more than one creature can attack (?:the eternal wanderer|this planeswalker) each combat\.?$/i, // Opp's attacks (approx.: not checked)
  SHROUD_LAND: /^enchanted land has shroud\.?$/i, // Trace of Abundance (lands aren't targeted here)
  DIVINITY: /^each creature you control with an? ([\w+/-]+) counter on it has ([a-z]+)\.?$/i, // Kindred Boon (staticExtra)
  RADIANT: /^creatures you control of the chosen type get \+(\d+)\/\+(\d+)\. as long as you have the city's blessing, they also have ([a-z]+)\.?$/i, // Radiant Destiny (staticExtra)
  PARIAH: /^all damage that would be dealt to you is dealt to enchanted creature instead\.?$/i, // Pariah (resolveOppAttack: combat damage to you)
  CURSE_EACH: /^whenever a creature attacks enchanted player, (put a \+1\/\+1 counter on it|its controller gains \w+ life)\.?$/i, // Curse of Predation, of the Forsaken (attackWatch: yours, on the opponent)
  CURSE_CHAOS: /^whenever a player attacks enchanted player with one or more creatures, that attacking player may discard a card\. if the player does, they draw a card\.?$/i, // (attackWatch)
  LEVEL_ROW: /^level (\d+)(?:-(\d+)|\+)$/i, // Kazandu Tuskcaller: "LEVEL 2-5" (byLevel)
  PT_ROW: /^\d+\/\d+$/, // a leveler's power/toughness row (byLevel drops it: none of these change it)
  OATHSWORN: /^you may cast this card from your graveyard if you gained life this turn\.?$/i, // Oathsworn Vampire (graveCast)
  ESIX: /^the first time you would create one or more tokens during each of your turns, you may instead choose a creature other than (?:esix|this creature) and create that many tokens that are copies of that creature\.?$/i, // (enterTrigger)
  BIOMANCER: /^each other creature you control enters with a number of additional \+1\/\+1 counters on it equal to this creature's power and as an? (\w+) in addition to its other types\.?$/i, // Master Biomancer (enterTrigger)
  NO_ABILITIES_PUMP: /^creatures you control with no abilities get \+(\d+)\/\+(\d+)\.?$/i, // Ruxa (staticExtra)
  NO_ABILITIES_UNBLOCKED: /^for each creature you control with no abilities, you may have that creature assign its combat damage as though it weren't blocked\.?$/i, // Ruxa (staticExtra)
  BARRIER: /^(?:when this enchantment enters and at the beginning of your upkeep, choose left or right|each player may attack only the nearest opponent in the last chosen direction and planeswalkers controlled by that opponent)\.?$/i, // Mystic Barrier: one opponent
  NIGHTHAWK: /^(.+?)'s power is equal to 1 plus the number of card types among cards in your opponents' graveyards\.?$/i, // Nighthawk Scavenger (staticExtra)
  LAND_HAS: /^enchanted (?:land|permanent) has "(\{t\}(?:, pay \d+ life)?: .+?)"\.?$/i, // Spawning Grounds (attachBonus' lines)
  WIRE_SURGEONS: /^each artifact creature card in your graveyard has encore\. its encore cost is equal to its mana cost\.?$/i, // (encoreOf)
  LURE: /^all creatures able to block (this creature)(?: or enchanted creature)? do so\.?$/i, // Treeshaker Chimera, Noble Quarry (staticExtra: 'lure'; Opp's blocks)
  ZEGANA: /^(.+?) enters with x \+1\/\+1 counters on it, where x is the greatest power among other creatures you control\.?$/i, // (enterTrigger)
  THOPTER_SHOP: /^whenever one or more artifact creatures you control die, (.+?)\.? this ability triggers only once each turn\.?$/i, // (cardMoved)
  LOSHEEL_ENTER: /^whenever one or more artifact creatures you control enter, (.+?)\.? this ability triggers only once each turn\.?$/i, // (enterTrigger)
  LOSHEEL_SHIELD: /^prevent all combat damage that would be dealt to attacking artifact creatures you control\.?$/i, // (staticExtra: read as indestructible while attacking)
  SANGROMANCER: /^whenever an opponent discards a card, (?:you may )?(.+)$/i, // (discardWatch)
  SPROUTBACK: /^at the beginning of your end step, if you gained life this turn, you may cast this creature from your graveyard\.?$/i, // (graveCast: any time you gained life this turn)
  COBRA_TRAP: /^if a noncreature permanent under your control was destroyed this turn by a spell or ability an opponent controlled, you may pay \{g\} rather than pay this spell's mana cost\.?$/i, // (not offered)
  EZZAROOT: /^creature spells you cast cost \{x\} less to cast, where x is the amount of life you gained this turn\.?$/i, // (selfDiscount)
  SPROUT_DISCOUNT: /^this spell costs \{x\} less to cast, where x is the amount of life you gained this turn\.?$/i, // Sproutback Trudge (selfDiscount)
  SANWELL: /^as long as an artifact creature you control is attacking, prevent all damage that would be dealt to (.+?)\.?$/i, // (staticExtra: indestructible then)
  ARCHIVE: /^if you would draw a card except the first one you draw in each of your draw steps, draw two cards instead\.?$/i, // Alhammarret's Archive (drawInstead)
  KARADOR: /^this spell costs \{\d+\} less to cast for each creature card in your graveyard\.?$/i, // (selfDiscount reads it)
  CHORUS: /^as an additional cost to cast creature spells, you may pay any amount of mana\. if you do, that creature enters with that many additional \+1\/\+1 counters on it\.?$/i, // (costChoices)
  TURF_WAR: /^whenever a creature deals combat damage to a player, if that player controls one or more lands with contested counters on them, that creature's controller gains control of one of those lands of their choice and untaps it\.?$/i, // (turfWar)
  COMMANDER_PRO: /^commanders you control have protection from everything\.?$/i, // Vexilus Praetor (staticExtra: from each color, hexproof)
  JOLENE_PLUS: /^if you would create one or more treasure tokens, instead create those tokens plus an additional treasure token\.?$/i, // (artifactTokens)
  JOLENE_ATTACK: /^whenever a player attacks one or more of your opponents, that attacking player creates an? (\w+) token\.?$/i, // (attackWatch: yours)
  HENZIE: /^each creature spell you cast with mana value (\d+) or greater has blitz\. the blitz cost is equal to its mana cost\.?$/i, // (costChoices)
  EISENHORN: /^you may reveal the first card you draw each turn as you draw it\. whenever you reveal an instant or sorcery card this way, create (.+?)\.?$/i, // (opponentActed's draw)
  ALMS: /^if an opponent would draw two or more cards, instead you and that player each draw a card\.?$/i, // Alms Collector (opponentActed's draw)
  THRONE: /^if you would lose the game, instead exile (?:the golden throne|this artifact) and your life total becomes 1\.?$/i, // (refreshGrants)
  DREADNOUGHT_COST: /^as an additional cost to cast this spell, you may exile a creature card from your graveyard\.?$/i, // Redemptor Dreadnought (enterTrigger)
  NACATL_BLOCK: /^this creature must be blocked by exactly one creature if able\.?$/i, // (not checked)
  KITT_KANTO: /^at the beginning of combat on each player's turn, you may tap two untapped creatures you control\. when you do, target creature that player controls gets \+2\/\+2 and gains trample until end of turn\. goad that creature\.?$/i, // never done (one opponent)
  FLESH_WEAK: /^creatures you control with \+1\/\+1 counters on them are artifacts in addition to their other types\.?$/i, // The Flesh Is Weak (staticExtra)
  DODGY: /^(.+?)'s power is equal to the greatest mana value among creatures you control\.?$/i, // Dodgy Jalopy (staticExtra)
  OPPS_ATTACK: /^creatures your opponents control attack each combat if able\.?$/i, // Fumiko (refreshGrants: the other side's creatures)
  SANCTUARY_CHOOSE: /^as this equipment becomes attached to a creature, choose a colou?r\.?$/i, // Sanctuary Blade (staticExtra: the opponent's main color)
  ALCHEMIST_MILL: /^if an? (\w+) you control would deal combat damage to a player, instead that player mills that many cards\.?$/i, // Undead Alchemist (finishYourAttack)
  ALCHEMIST_EXILE: /^whenever a creature card is put into an opponent's graveyard from their library, exile that card and (create .+?)\.?$/i, // (cardMoved)
  ROOFTOP: /^you may pay \{0\} rather than pay the mana cost for (\w+) creature spells you cast\.?$/i, // Rooftop Storm (costChoices)
  CURSE_UNBIND: /^at the beginning of enchanted player's upkeep, that player reveals cards from the top of their library until they reveal a creature card\. put that card onto the battlefield under your control\. that player puts the rest of the revealed cards into their graveyard\.?$/i, // Curse of Unbinding (phaseTriggers)
  RESTLESS_CURSE: /^whenever a land enchanted player controls enters, you (create .+?)\.?$/i, // Curse of the Restless Dead (enterTrigger)
  GOREX_COST: /^as an additional cost to cast this spell, you may exile any number of creature cards from your graveyard\. this spell costs \{(\d+)\} less to cast for each card exiled this way\.?$/i, // Gorex (selfDiscount, enterTrigger)
  GEISTCATCHER: /^whenever you sacrifice another creature, exile it\. if that creature was a token, put a \+1\/\+1 counter on this creature\.?$/i, // Prowling Geistcatcher (sacrificed)
  ATTACKS_OR_DIES: /^whenever (.+?) attacks or dies, (.+)$/i, // Gorex (combatTrigger: the attack; cardMoved: the death)
};
// coverage.js: always-on lines that are done (STATIC), triggers done as they are (TRIGGERS), and triggers whose effect (group 1) runEffect does (THEN).
B29.STATIC = [B29.ENERGY_TWICE, B29.ENERGY_PLUS, B29.ENERGY_DISCOUNT, B29.FABRICATE_ALL, B29.PERSECUTOR, B29.UNTAP_OTHERS, B29.NO_COUNTER, B29.EXTORT_ALL,
  B29.NO_FLIER_ATTACK, B29.DEVOTION, B29.STARFIELD, B29.TOTAL_MV_DISCOUNT, B29.LIFE_CAST, B29.ABUNDANCE, B29.NO_COMBAT_CAST, B29.IMPROVISE_ALL, B29.SURVIVORS,
  B29.TRAXOS, B29.TWO_ANY, B29.ARTIFACT_OFFERING, B29.MANA_SPENT, B29.SECRET_CHOICE, B29.ERIS, B29.OCTAVIA, B29.XANTCHA_ENTER, B29.XANTCHA_ATTACK,
  B29.UMBRA_MYSTIC, B29.TITHE_TAKER, B29.CAREFUL, B29.GOND_GATE, B29.TIMELY_WARD, B29.WANDERER_CAP, B29.SHROUD_LAND, B29.PARIAH,
  B29.LEVEL_ROW, B29.PT_ROW, B29.OATHSWORN, B29.ESIX, B29.BIOMANCER, B29.BARRIER, B29.LAND_HAS,
  B29.WIRE_SURGEONS, B29.ZEGANA, B29.COBRA_TRAP, B29.EZZAROOT, B29.SPROUT_DISCOUNT, B29.ARCHIVE, B29.KARADOR, B29.CHORUS, B29.COMMANDER_PRO,
  B29.JOLENE_PLUS, B29.HENZIE, B29.EISENHORN, B29.ALMS, B29.THRONE, B29.DREADNOUGHT_COST, B29.NACATL_BLOCK, B29.FLESH_WEAK,
  B29.OPPS_ATTACK, B29.SANCTUARY_CHOOSE, B29.ALCHEMIST_MILL, B29.ROOFTOP, B29.GOREX_COST,
  /^(\w+) creatures you control have protection from creatures of the chosen type\.?$/i, // Riders of Gavony (staticExtra)
  /^if you would create one or more tokens, you may instead create that many 2\/2 green cat creature tokens with haste or that many 3\/1 green dog creature tokens with vigilance\.?$/i, // Jinnie Fay (game.js's createToken)
  /^blitz costs you pay cost \{\d+\} less for each time you've cast your commander from the command zone this game\.?$/i, // Henzie (costChoices)
  /^enchanted permanent is a colorless forest land\.?$/i, // Song of the Dryads (attachBonus)
];
B29.TRIGGERS = [B29.EXCESS_ENERGY, B29.VIPER, B29.CRYPT_GHAST, B29.NARCI, B29.PAIN_FIRST, B29.PAIN_ART, B29.TAHNGARTH,
  /^whenever an aura you control becomes attached to a creature you control, create an? .+? creature token\.?$/i, // Siona (B29.SIONA)
  /^whenever you tap this land for mana, target opponent creates an? .+? creature token\.?$/i, // Forbidden Orchard (B29.ORCHARD)
  B29.CURSE_EACH, B29.CURSE_CHAOS, B29.BARRIER, B29.SPROUTBACK, B29.JOLENE_ATTACK, B29.KITT_KANTO, B29.TURF_WAR,
  B29.ALCHEMIST_EXILE, B29.CURSE_UNBIND, B29.RESTLESS_CURSE, B29.GEISTCATCHER,
  /^when this creature is turned face up, create .+$/i, // Thelonite Hermit (turnedFaceUp)
  /^whenever a nontoken creature an opponent controls enters this turn, create a token that's a copy of that creature\.?$/i, // Theoretical Duplication (spellCast: s.dupTurn; enterTrigger)
  // Assault Suit: giving the creature away is never worth it with one opponent (it can't attack you), so it's never done
  /^at the beginning of each opponent's upkeep, you may have that player gain control of equipped creature until end of turn\. if you do, untap it\.?$/i,
];
// What an Equipment or Aura gives that changes nothing with one opponent (Assault Suit, the Vows: "can't attack you or planeswalkers you
// control" on your own creature) or isn't kept (Assault Suit's "can't be sacrificed").
B29.ATTACH_OK = [/^can't be blocked$/i, /^can't attack you or planeswalkers you control$/i, /^can't be sacrificed$/i, /^(?:has )?protection from the last chosen colou?r$/i];
B29.THEN = [
  /^whenever (?:a|one or more) [\w+/-]+ counters? (?:is|are) put on this creature, (?:you may )?(.+)$/i, // B29.SELF_COUNTER
  B29.ATTACKED_ANY, B29.ARTIFACTS_LEAVE,
  /^whenever you cast your first spell during each (?:of your turns|opponent's turn), (?:you may )?(.+)$/i, // B29.FIRST_DURING
  /^whenever another nontoken \w+ you control dies, ((?:you may )?pay (?:\{[^}]+\})+ and exile it\. .+)$/i, // Timothar (its quoted ability isn't a trigger of its own)
  /^whenever one or more artifact creatures you control die, (.+?)\.? this ability triggers only once each turn\.?$/i, // B29.THOPTER_SHOP
  /^whenever one or more artifact creatures you control enter, (.+?)\.? this ability triggers only once each turn\.?$/i, // B29.LOSHEEL_ENTER
  /^whenever an opponent discards a card, (?:you may )?(.+)$/i, // B29.SANGROMANCER
  /^whenever .+? attacks or dies, (.+)$/i, // B29.ATTACKS_OR_DIES
];
B29.COUNTS = [
  [/^the amount of \{e\}\s*you have$/i, g => g.energy || 0], // Razorfield Ripper
  [/^time (?:it|this creature) was kicked$/i, (g, m, self) => (self && self.kickCount) || 0], // Wolfbriar Elemental
  // Fresh Meat, Caller of the Claw: your creatures that died this turn (afterDeath's myDead)
  [/^creatures? put into your graveyard from the battlefield this turn$/i, g => (g.myDeathsTurn === g.turn ? (g.myDead || []).length : 0)],
  [/^nontoken creatures? put into your graveyard from the battlefield this turn$/i, g => (g.myDeathsTurn === g.turn ? (g.myDead || []).filter(d => !d.token).length : 0)],
  // Kresh: "where X is that creature's power" (the one that died: ctx.dead)
  [/^that creature's power$/i, (g, m, self, ctx) => (ctx && ctx.dead ? Math.max(0, stats(ctx.dead, factsOf(ctx.dead, defOfCtx(ctx))).pow) : 0)],
  // Ezuri, Claw of Progress: "the number of experience counters you have"
  [/^(?:the number of )?experience counters you have$/i, g => g.experience || 0],
  // Lock and Load: "draw a card for each other instant and sorcery spell you've cast this turn"
  [/^other instant and sorcery spells? you've cast this turn$/i, g => Math.max(0, (g.spellTurn === g.turn ? (g.castThisTurn || []).filter(c => /\b(instant|sorcery)\b/i.test(front(c.typeLine || ''))).length : 0) - 1)],
  // Skemfar Shadowsage: "the greatest number of creatures you control that have a creature type in common"
  [/^the greatest number of creatures you control that have a creature type in common$/i, g => { const n = {}; creatures(g).forEach(c => creatureTypes(c).forEach(k => { n[k] = (n[k] || 0) + 1; })); return Math.max(0, ...Object.values(n)); }],
  // Muzzio: "the greatest mana value among artifacts you control"
  [/^the greatest mana value among artifacts you control$/i, (g, m, self, ctx) => Math.max(0, ...permanents(g).filter(c => isA(c, 'artifact')).map(c => cmcOfInst(c, defOfCtx(ctx))))],
  // Wingmate Roc: "you gain 1 life for each attacking creature" (anyone's)
  [/^attacking creatures?$/i, (g, m, self, ctx) => [g, otherOf(g, ctx)].filter(Boolean).reduce((n, t) => n + creatures(t, c => c.attacking).length, 0)],
  // Sandsteppe War Riders: "bolster X, where X is the number of differently named artifact tokens you control"
  [/^(?:the number of )?differently named artifact tokens you control$/i, g => new Set(permanents(g).filter(c => c.token && isA(c, 'artifact')).map(c => c.name)).size],
  // Bosh, Demon of Fate's Design: "the sacrificed artifact's (enchantment's) mana value" (app.js's lastSacMv)
  [/^the sacrificed (?:artifact|enchantment|creature|permanent)'s mana value$/i, g => g.lastSacMv || 0],
  // Jirina Kudro: "for each time you've cast a commander from the command zone this game"
  [/^(?:each )?times? you've cast a commander from the command zone this game$/i, g => Object.values(g.cards).filter(c => c.commander).reduce((k, c) => k + (c.castCount || 0), 0)],
];
// Always-on lines grantsOnce reads (staticExtra)
B29.STATIC_EXTRA = [
  // Kelsien: "Kelsien gets +1/+1 for each experience counter you have."
  [/^(.+?) gets \+1\/\+1 for each experience counter you have\.?$/i, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src && s.experience ? { pow: s.experience, tou: s.experience } : null) : null)],
  // Fumiko: "Fumiko has bushido X, where X is the number of attacking creatures."
  [/^(.+?) has bushido x, where x is the number of attacking creatures\.?$/i, (s, o, src, m) => (isSelf(m[1], src) ? c => {
    if (c !== src) return null;
    const n = [s, o].filter(t => t && t.zones).reduce((k, t) => k + creatures(t, x => x.attacking).length, 0);
    return n ? { kws: [`bushido ${n}`] } : null;
  } : null)],
  // Riders of Gavony: "Human creatures you control have protection from creatures of the chosen type."
  [/^(\w+) creatures you control have protection from creatures of the chosen type\.?$/i, (s, o, src, m) => (src.chosenType ? c => (permanents(s).includes(c) && isA(c, m[1]) ? { kws: [`protection from type ${String(src.chosenType).toLowerCase()}`] } : null) : null)],
  // Titan of Eternal Fire: 'Each Human creature you control has "{R}, {T}: This creature deals 1 damage to any target."'
  [/^each (\w+) creature you control has "(.+?)"\.?$/i, (s, o, src, m) => c => (permanents(s).includes(c) && isA(c, m[1]) ? { lines: [m[2]] } : null)],
  // Sanctuary Blade: "Equipped creature gets +2/+0 and has protection from the last chosen color." (the color: the opponent's main one; the +2/+0: attachBonus)
  [/^equipped creature gets \+\d+\/\+\d+ and has protection from the last chosen colou?r\.?$/i, (s, o, src, m, defOf) => {
    const k = src.attachedTo && mainColorOf(o, defOf);
    return k ? c => (c.iid === src.attachedTo && permanents(s).includes(c) ? { kws: [`protection from ${Object.keys(PRO_COLORS).find(x => PRO_COLORS[x] === k)}`] } : null) : null;
  }],
  // The Flesh Is Weak: "Creatures you control with +1/+1 counters on them are artifacts in addition to their other types."
  [B29.FLESH_WEAK, (s, o, src) => c => (permanents(s).includes(c) && ((c.counters || {})['+1/+1'] || 0) > 0 ? { types: ['artifact'] } : null)],
  // Dodgy Jalopy: "power is equal to the greatest mana value among creatures you control" (its printed power is *)
  [B29.DODGY, (s, o, src, m, defOf) => (isSelf(m[1], src) ? c => (c === src ? { pow: Math.max(0, ...creatures(s, x => x !== src).map(x => cmcOfInst(x, defOf))), tou: 0 } : null) : null)],
  // Vexilus Praetor: "Commanders you control have protection from everything." (from each color, and hexproof)
  [B29.COMMANDER_PRO, (s, o, src) => c => (c.commander && permanents(s).includes(c) ? { kws: ['protection from each color', 'hexproof'] } : null)],
  // Treeshaker Chimera, Noble Quarry (bestowed: the creature it enchants too): lure
  [B29.LURE, (s, o, src) => c => (c === src || (src.attachedTo && c.iid === src.attachedTo) ? { kws: ['lure'] } : null)],
  // Losheel: attacking artifact creatures take no combat damage (read as indestructible while attacking); Sanwell: the same for it
  [B29.LOSHEEL_SHIELD, (s, o, src) => c => (permanents(s).includes(c) && c.attacking && isA(c, 'artifact') && G.isCreature(c) ? { kws: ['indestructible'] } : null)],
  [B29.SANWELL, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src && creatures(s, x => x.attacking && isA(x, 'artifact')).length ? { kws: ['indestructible'] } : null) : null)],
  // Indomitable Archangel: "Artifacts you control have shroud as long as you control three or more artifacts." Etched Champion: "This creature has
  // protection from each color as long as you control three or more artifacts."
  [/^artifacts you control have (\w+) as long as you control (\w+) or more artifacts\.?$/i, (s, o, src, m) => { const on = permanents(s).filter(c => isA(c, 'artifact')).length >= toNumber(m[2]); return c => (on && permanents(s).includes(c) && isA(c, 'artifact') ? { kws: [m[1].toLowerCase()] } : null); }],
  [/^(?:this creature|.+?) has (protection from each color) as long as you control (\w+) or more artifacts\.?$/i, (s, o, src, m) => { const on = permanents(s).filter(c => isA(c, 'artifact')).length >= toNumber(m[2]); return c => (on && c === src ? { kws: [m[1].toLowerCase()] } : null); }],
  // Nighthawk Scavenger: "power is equal to 1 plus the number of card types among cards in your opponents' graveyards" (its printed power is 1+*)
  [B29.NIGHTHAWK, (s, o, src, m) => {
    if (!isSelf(m[1], src)) return null;
    const n = new Set((o && o.zones ? o.zones.graveyard.map(iid => o.cards[iid]) : []).flatMap(c => CARD_TYPE_NAMES.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(front(c.typeLine || ''))))).size;
    return c => (c === src ? { pow: 1 + n, tou: 0 } : null);
  }],
  // Ruxa: "Creatures you control with no abilities get +1/+1." / "… may assign its combat damage as though it weren't blocked."
  [B29.NO_ABILITIES_PUMP, (s, o, src, m, defOf) => c => (permanents(s).includes(c) && G.isCreature(c) && !oracleLines(c, defOf).length ? { pow: Number(m[1]), tou: Number(m[2]) } : null)],
  [B29.NO_ABILITIES_UNBLOCKED, (s, o, src, m, defOf) => c => (permanents(s).includes(c) && G.isCreature(c) && !oracleLines(c, defOf).length ? { kws: [AS_UNBLOCKED] } : null)],
  // Kindred Boon: "Each creature you control with a divinity counter on it has indestructible."
  [B29.DIVINITY, (s, o, src, m) => c => (permanents(s).includes(c) && ((c.counters || {})[m[1].toLowerCase()] || 0) > 0 ? { kws: kwWords(m[2]) } : null)],
  // Radiant Destiny: the chosen type gets +1/+1, and vigilance with the city's blessing
  [B29.RADIANT, (s, o, src, m) => c => (src.chosenType && permanents(s).includes(c) && G.isCreature(c) && isA(c, src.chosenType) ? { pow: Number(m[1]), tou: Number(m[2]), kws: s.citysBlessing ? kwWords(m[3]) : [] } : null)],
  // Xantcha: it must attack, but never its owner (with one opponent: it can't attack while the opponent has it)
  [B29.XANTCHA_ATTACK, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src ? { kws: [src.owner && src.owner !== roleOf(s) ? "can't attack" : MUST_ATTACK] } : null) : null)],
  // Crash of Rhino Beetles: "This creature gets +10/+10 as long as you control ten or more lands."
  [/^(?:this creature|.+?) gets \+(\d+)\/\+(\d+) as long as you control (\w+) or more lands\.?$/i,
    (s, o, src, m) => { const on = permanents(s).filter(c => G.isLand(c)).length >= toNumber(m[3]); return c => (on && c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null); }],
  // Timber Paladin: base 3/3 with one Aura on it, 5/5 and vigilance with two, 10/10, vigilance and trample with three or more
  [/^as long as this creature is enchanted by (exactly one|exactly two|three or more) auras?, it has base power and toughness (\d+)\/(\d+)(?:,? and |, )?([a-z, ]+?)?\.?$/i, (s, o, src, m) => {
    const n = G.attachmentsOf(s, src.iid).filter(id => G.isAura(s.cards[id])).length;
    const want = /one/i.test(m[1]) ? n === 1 : /two/i.test(m[1]) ? n === 2 : n >= 3;
    return c => (want && c === src ? { basePT: `${m[2]}/${m[3]}`, kws: kwWords(m[4]) } : null);
  }],
  // Ox Drover: "This creature can't be blocked by Oxen." (evade: bot.js's canBlock)
  [/^(?:this creature|.+?) can't be blocked by (\w+)\.?$/i, (s, o, src, m) => (/^(?:walls|oxen|\w+s)$/i.test(m[1]) ? c => (c === src ? { kws: [`evade ${m[1].toLowerCase().replace(/en$/, '').replace(/s$/, '')}`] } : null) : null)],
  // Thantis: "All creatures attack each combat if able." (the other side's creatures too: refreshGrants)
  [B29.ALL_ATTACK = /^all creatures attack each combat if able\.?$/i, (s, o, src) => c => (permanents(s).includes(c) ? { kws: [MUST_ATTACK] } : null)],
  // Glint Raker: "This creature gets +X/+0, where X is the greatest mana value among artifacts you control."
  [/^(?:this creature|.+?) gets \+x\/\+0, where x is the greatest mana value among artifacts you control\.?$/i,
    (s, o, src, m, defOf) => { const n = Math.max(0, ...permanents(s).filter(c => isA(c, 'artifact')).map(c => cmcOfInst(c, defOf))); return c => (c === src ? { pow: n, tou: 0 } : null); }],
  // Blast-Furnace Hellkite: "Creatures attacking your opponents have double strike." (your attackers)
  [B29.ATTACKING_OPPS, (s, o, src, m) => c => (c.attacking && permanents(s).includes(c) ? { kws: kwWords(m[1]) } : null)],
  // Wondrous Crucible: "Permanents you control have ward {2}." (Opp doesn't target them)
  [B29.WARD_ALL, (s, o, src) => c => (permanents(s).includes(c) ? { kws: ['ward'] } : null)],
  // Emmara Tandris: damage to your creature tokens is prevented (read as indestructible: they don't die of damage)
  [B29.TOKEN_SHIELD, (s, o, src) => c => (c.token && permanents(s).includes(c) && G.isCreature(c) ? { kws: ['indestructible'] } : null)],
  // Tahngarth: "can't be blocked by more than one creature" (blocks: a creature with this can't be ganged up on)
  [B29.ONE_BLOCKER, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src ? { kws: ['one blocker'] } : null) : null)], // (as Challenger Troll's)
  // Doomed Artisan: "Sculptures you control can't attack or block."
  [B29.SCULPTURES, (s, o, src, m) => c => (permanents(s).includes(c) && isA(c, m[1]) ? { kws: ["can't attack", "can't block"] } : null)],
  // Tromokratis: hexproof unless it's attacking or blocking; "can't be blocked unless all creatures defending player controls block it" read as
  // can't be blocked
  [/^(.+?) has hexproof unless it's attacking or blocking\.?$/i, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src && !c.attacking && !c.blocking ? { kws: ['hexproof'] } : null) : null)],
  [/^(.+?) can't be blocked unless all creatures defending player controls block it\.?$/i, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src ? { kws: ['unblockable'] } : null) : null)],
  // Siege Behemoth: while it attacks, your creatures may assign their damage as though they weren't blocked
  [/^as long as this creature is attacking, for each creature you control, you may have that creature assign its combat damage as though it weren't blocked\.?$/i,
    (s, o, src) => c => (src.attacking && permanents(s).includes(c) && G.isCreature(c) ? { kws: [AS_UNBLOCKED] } : null)],
];
B29.CONDITIONS = [
  [/^it's not your turn$/i, g => !!g.offTurn], // Lighthouse Chronologist
  [/^you've paid or lost (\w+) or more \{E\}\s*this turn$/i, (g, m) => energyPaidThisTurn(g) >= toNumber(m[1])], // Izzet Generatorium
  [/^you control no (\w+?)s other than (?:this creature|it)$/i, (g, m, ctx) => !permanents(g).some(c => c !== (ctx && ctx.self) && isA(c, m[1]))], // Thopter Assembly
  [/^this spell was foretold$/i, (g, m, ctx) => !!(ctx && ctx.self && ctx.self.foretold)], // Poison the Cup (app.js marks foretold cards)
  [/^you have the city's blessing$/i, g => !!g.citysBlessing], // Twilight Prophet
  [/^it dealt combat damage to a player this turn$/i, (g, m, ctx) => !!(ctx && ctx.self && ctx.self.hitTurn === g.turn)], // Wave of Rats (combatDamage's hitTurn)
  [/^you cast it from your hand and there are (\w+) or more other creatures on the battlefield$/i, (g, m, ctx, o) => !!(ctx && ctx.self && ctx.self.wasCast) && [g, o].filter(Boolean).reduce((n, t) => n + creatures(t, c => c !== ctx.self).length, 0) >= toNumber(m[1])], // Deathbringer Regent
  [/^a land card (?:is|was) discarded this way$/i, g => (g.lastDiscarded || []).some(t => /\bland\b/i.test(t))], // Lord Windgrace
  // Sigil Captain: "if that creature is 1/1" (the creature that entered: ctx.self)
  [/^that creature is (\d+)\/(\d+)$/i, (g, m, ctx, o, defOf) => { const c = ctx && ctx.self; if (!c) return false; const st = stats(c, factsOf(c, defOf)); return st.pow === Number(m[1]) && st.tou === Number(m[2]); }],
  // Defenders of Humanity: "Activate only if you control no creatures and only during your turn."
  [/^you control no creatures and only during your turn$/i, g => !creatures(g).length && !g.offTurn],
  // Helix Pinnacle: "if there are 100 or more tower counters on this enchantment"
  [/^there are (\d+) or more ([\w+/-]+) counters on this \w+$/i, (g, m, ctx) => ((ctx && ctx.self && ctx.self.counters) || {})[m[2].toLowerCase()] >= Number(m[1])],
  // March of the Canonized: "if your devotion to white and black is seven or greater"
  [/^your devotion to (white|blue|black|red|green)(?: and (white|blue|black|red|green))? is (\w+) or greater$/i, (g, m, ctx, o, defOf) => devotionTo(g, [m[1], m[2]].filter(Boolean).map(k => PRO_COLORS[k.toLowerCase()]).join(''), defOf) >= toNumber(m[3])],
  // Happily Ever After: five colors among your permanents, six card types among them and your graveyard, and at least your starting life
  [/^your happily ever after holds$/i, (g, m, ctx, o, defOf) => {
    const cols = new Set(permanents(g).flatMap(c => colorsOfInst(c, defOf)).filter(k => k !== 'C'));
    const types = new Set([...permanents(g), ...g.zones.graveyard.map(iid => g.cards[iid])].flatMap(c => CARD_TYPE_NAMES.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(front(c.typeLine || '')))));
    const game = gameOf(g, ctx);
    const life = game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life;
    return cols.size >= 5 && types.size >= 6 && life >= (g.commander === false ? 20 : 40);
  }],
  // Mechanized Production: "if you control eight or more artifacts with the same name as one another"
  [/^you control (\w+) or more artifacts with the same name as one another$/i, (g, m) => { const n = {}; permanents(g).filter(c => isA(c, 'artifact')).forEach(c => { n[c.name] = (n[c.name] || 0) + 1; }); return Math.max(0, ...Object.values(n)) >= toNumber(m[1]); }],
  // Wilhelt: "if it didn't have decayed" (the Zombie that died: ctx.dead)
  [/^it didn't have decayed$/i, (g, m, ctx, o, defOf) => { const d = ctx && ctx.dead; return !!d && !d.decayed && !(d.extraKw || []).includes('decayed') && !oracleLines(d, defOf).some(l => /^decayed\b/i.test(l)); }],
];
// Energy you get (Aether Refinery doubles it, Izzet Generatorium adds one; the one first, then the doubling) and energy you pay
// (s.energyPaid: how much this turn, for Blaster Hulk and Izzet Generatorium).
function gainEnergy(s, n, defOf) {
  if (n > 0) {
    const lines = permanents(s).flatMap(c => oracleLines(c, defOf || (() => null)));
    n += lines.filter(l => B29.ENERGY_PLUS.test(l)).length;
    n *= 2 ** lines.filter(l => B29.ENERGY_TWICE.test(l)).length;
  }
  s.energy = (s.energy || 0) + n;
  if (n > 0 && !s.offTurn) permanents(s).filter(w => oracleLines(w, defOf || (() => null)).some(l => NEAR.SCRIBE_ENERGY.test(l))).forEach(() => creatures(s).forEach(c => pumpBy(c, 1, 1))); // Brotherhood Scribe
  return n;
}
function payEnergy(s, n) {
  s.energy = Math.max(0, (s.energy || 0) - n);
  s.energyPaid = { turn: s.turn, n: (s.energyPaid && s.energyPaid.turn === s.turn ? s.energyPaid.n : 0) + n };
}
const energyPaidThisTurn = s => (s.energyPaid && s.energyPaid.turn === s.turn ? s.energyPaid.n : 0);
// Devotion: the mana symbols of those colors (letters, "WB") among the mana costs of permanents on table s (a hybrid symbol counts once).
// The color most of table o's permanents have (a letter), or null: Sanctuary Blade's "choose a color".
const mainColorOf = (o, defOf) => {
  const n = {};
  (o && o.zones ? permanents(o) : []).forEach(c => colorsOfInst(c, defOf || (() => null)).filter(k => k !== 'C').forEach(k => { n[k] = (n[k] || 0) + 1; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || null;
};
const devotionTo = (s, colors, defOf) => permanents(s).filter(p => oracleLines(p, defOf || (() => null)).some(l => /^your devotion to each color and each combination of colors is increased by one\.?$/i.test(l))).length + permanents(s).reduce((n, p) => { const f = factsOf(p, defOf || (() => null)); return n + (String(f.manaCost || f.cost || '').match(new RegExp(`\\{[^}]*[${colors}][^}]*\\}`, 'g')) || []).length; }, 0);
// Your starting life total (as condition's "more than your starting life total" reads it).
const startLifeOf = s => (s.commander ? 40 : 20);
// The life of table s, whichever side it is.
const lifeOfTable = (g, ctx) => { const game = gameOf(g, ctx); return game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life; };

// The precons that had 6 to 15 cards left (Angels, Buckle Up, Built From Scratch, Call the Spirits, Divine Convocation, Land's Wrath, Lorehold
// Legacies, Odds and Ends, Plunder the Graves, Prismari Performance, Rebellion Rising): their lines, read as B29's are (pushed onto its lists
// below, so coverage.js, condition, countOf and staticExtra read them too).
const NEAR = {
  BRISELA: /^your opponents can't cast spells with mana value (\d+) or less\.?$/i, // Brisela (castOptions; Opp's doesn't stop you)
  UNCAST_COUNTERS: /^(?:this creature|.+?) enters with (\w+) \+1\/\+1 counters on it if you didn't cast it from your hand\.?$/i, // Epochrasite (nearEnters)
  SPELLS_MV: /^(?:this creature|.+?) enters with x \+1\/\+1 counters on it, where x is the total mana value of instant and sorcery cards in your graveyard\.?$/i, // Inferno Project
  THIEF: /^as (?:this creature|.+?) enters, remove all counters from all permanents\. (?:this creature|.+?) enters with a \+1\/\+1 counter on it for each counter removed this way\.?$/i, // Thief of Blood
  LORE_EXILE: /^as (?:this creature|.+?) enters, exile an instant or sorcery card from your graveyard\.?$/i, // Living Lore
  CREW_ALL: /^vehicles you control have crew (\d+)\.?$/i, // Kotori (crewOf)
  CREWED: /^whenever this vehicle becomes crewed, (.+)$/i, // Mobilizer Mech (crewedNow)
  SERVITUDE_DIES: /^when the creature put onto the battlefield with this enchantment dies, exile it and return this enchantment to its owner's hand\.?$/i, // Diabolic Servitude (nearDied)
  BREATHKEEPER: /^as long as (?:this creature|.+?) is paired with another creature, each of those creatures has "when this creature dies, you may return it to the battlefield under its owner's control at the beginning of your next upkeep\."\.?"?$/i, // (nearDied)
  ARDEN: /^at the beginning of your upkeep, if .+? is in your graveyard, roll a four-sided die\. if the result is 1, return .+? from your graveyard to the battlefield\.?$/i, // Arden Angel (nearPhase)
  KEY_UNTAP: /^whenever this artifact becomes untapped, ((?:you may )?pay (?:\{[^}]+\})+\. if you do, .+)$/i, // Key to the City (nearPhase)
  ENTER_UPKEEP: /^when (?:this creature|.+?) enters and at the beginning of your upkeep, (.+)$/i, // Wildfire Devils (nearEnters, nearPhase)
  CONVOKE_CAST: /^whenever you cast (another |an? )spell that has convoke, (?:you may )?(.+)$/i, // Kasla, Saint Traft and Rem Karolus (spellCast)
  ALONE: /^whenever (?:this creature|.+?) or a commander you control attacks alone, (.+)$/i, // Ironsoul Enforcer (nearAttack)
  COUNTER_ATTACKS: /^whenever a creature you control with an? ([\w+/-]+) counter on it attacks, (.+)$/i, // Elite Scaleguard
  TOKENS_ATTACK: /^whenever one or more tokens you control attack a player, exile the top card of your library\. during any turn you attacked with a token, you may play that card\.?$/i, // Neyali
  ROAR: /^whenever one or more creatures attack, you may pay ((?:\{[^}]+\})+)\. if you do, creatures attacking your opponents and\/or planeswalkers they control get \+(\d+)\/\+(\d+) until end of turn\.?$/i, // Roar of Resistance
  CROWDED: /^this spell costs \{(\d+)\} less to cast if there are (\w+) or more nonland permanents on the battlefield\.?$/i, // Hour of Revelation (selfDiscount)
  TEYSA: /^whenever a creature deals combat damage to you, destroy that creature\. (create .+?)\.?$/i, // Teysa (teysaHits)
  GRAVE_PERIL: /^when a nonblack creature enters, sacrifice this enchantment\. if you do, destroy that creature\.?$/i, // (creatureEnteredNow)
  VULTURE: /^whenever a card is put into an opponent's graveyard from anywhere, put a \+1\/\+1 counter on (?:this creature|.+?)\.?$/i, // Vulturous Zombie (cardMoved)
  ELIXIR: /^you may activate abilities of creatures you control as though those creatures had haste\.?$/i, // Thousand-Year Elixir: tap abilities of new creatures aren't held back here
  BRACERS: /^whenever an ability of equipped creature is activated, if it isn't a mana ability, you may pay ((?:\{[^}]+\})+)\. if you do, copy that ability\. you may choose new targets for the copy\.?$/i, // (abilityActivated)
  CAGED_SUN: /^whenever a land's ability causes you to add one or more mana of the chosen colou?r, add an additional one mana of that colou?r\.?$/i, // (grantsOnce's colorExtra, game.js's auraMana)
  FEUD_CHOOSE: /^as this enchantment enters, choose two players\.?$/i, // Bitter Feud: you and the opponent
  FEUD: /^if a source controlled by one of the chosen players would deal damage to the other chosen player or a permanent that player controls, that source deals double that damage to that player or permanent instead\.?$/i, // (creatures' damage doubled, every side)
  KARMIC: /^whenever a spell or ability an opponent controls destroys a noncreature permanent you control, (?:you may )?(.+)$/i, // Karmic Justice (cardMoved)
  IMPOSTER: /^you may have this vehicle enter as a copy of a creature an opponent controls, except it's a vehicle artifact with crew (\d+) and it loses all other card types\.?$/i, // Imposter Mech (nearEnters)
  PSYCHIC: /^whenever a player chooses one or more targets, each player reveals the top card of their library\. the player who reveals the card with the greatest mana value may change the target or targets\./i, // Psychic Battle (autoTarget)
  SHARED_FATE: /^if a player would draw a card, that player exiles the top card of one of their opponents' libraries face down instead\.?$/i, // (drawInstead)
  SHARED_PLAY: /^each player may look at cards they exiled with this enchantment, and they may play lands and cast spells from among those cards\.?$/i,
  // The next seven (Arm for Battle, Breed Lethality ×2, Forged in Stone, Invent Superiority, Vampiric Bloodline, Vampiric Bloodlust)
  RENOWNED: /^when this creature becomes renowned, (?:you may )?(.+)$/i, // Relic Seeker (renownHits)
  SUNSTEEL: /^whenever equipped creature is dealt damage, it deals that much damage to any target\.?$/i, // Blazing Sunsteel (creatureDamaged)
  REYHAN: /^whenever a creature you control dies or is put into the command zone, if it had one or more \+1\/\+1 counters on it, you may put that many \+1\/\+1 counters on target creature\.?$/i, // (nearDied)
  SOULBINDERS: /^(?:this creature|.+?) enters with x \+1\/\+1 counters on it, where x is the number of other creatures on the battlefield\.?$/i, // Custodi Soulbinders (nearEnters)
  TURNED_UP_SHRINK: /^when this creature is turned face up, all creatures get -x\/-x until end of turn\.?$/i, // Bane of the Living (turnedFaceUp)
  CONTAINMENT: /^if a nontoken creature would enter and it wasn't cast, exile it instead\.?$/i, // Containment Priest (exiledOnEntry)
  PAIRED_KW: /^as long as (?:this creature|.+?) is paired with another creature, both creatures have ([a-z ]+)\.?$/i, // Silverblade Paladin (staticExtra)
  MASTERWORK: /^you may have this equipment enter as a copy of any equipment on the battlefield\.?$/i, // Masterwork of Ingenuity (nearEnters)
  TYPE_KW: /^(\w+) creatures have ([a-z]+)\.?$/i, // Mobilization: "Soldier creatures have vigilance." (yours)
  ARTIFACT_CONVOKE: /^artifact spells you cast have convoke\.?$/i, // Chief Engineer (hasConvoke)
  ARTISANS: /^whenever a nontoken creature an opponent controls enters, create a token that's a copy of that creature except it's an artifact in addition to its other types\. then exile all other tokens created with this creature\.?$/i, // Faerie Artisans (creatureEnteredNow)
  VENGEANCE_CAST: /^whenever enchanted player casts a spell, put an? (\w+) counter on this aura\.?$/i, // Curse of Vengeance (spellCast)
  VENGEANCE_LOSE: /^when enchanted player loses the game, you gain x life and draw x cards, where x is the number of \w+ counters on this aura\.?$/i, // the game is over then
  MADNESS_LIFE: /^madness\s*[—-]\s*((?:\{[^}]+\})+), pay (\d+) life\.?$/i, // Shadowgrange Archfiend (madnessCost; the life is paid as it's cast)
  BLOODTHIRST: /^bloodthirst (\d+)$/i, // (nearEnters: if an opponent was dealt damage this turn)
  IMPOSTOR_ABILITIES: /^this creature has all activated abilities of all creature cards exiled with it\.?$/i, // Dark Impostor (staticExtra)
  HONOR_GUARD: /^at the beginning of each player's end step, (?:this creature|.+?) deals (\d+) damage to that player unless they control a commander\.?$/i, // Crimson Honor Guard (nearPhase)
  GORGER: /^each vampire creature card you own that isn't on the battlefield has madness\. the madness cost is equal to its mana cost\.?$/i, // Falkenrath Gorger (madnessCost)
  ALCHEMY: /^blood tokens you control are equipment in addition to their other types and have "equipped creature gets \+(\d+)\/\+(\d+)" and equip \{(\d+)\}\.?$/i, // Arterial Alchemy (grantsOnce)
  LIFE_DISCOUNT: /^this spell costs \{1\} less to cast for each 1 life you gained this turn\.?$/i, // Licia (selfDiscount)
  MIND_EATER: /^you may look at cards exiled with this creature, and you may play lands and cast spells from among those cards\.?$/i, // Kheru Mind-Eater (its cards are playable)
  BARON: /^as long as you have (\d+) or more life and an opponent has (\d+) or less life, (?:this creature|.+?) gets \+(\d+)\/\+(\d+) and has ([a-z]+)\.?$/i, // Blood Baron of Vizkopa (staticExtra)
  VITALITY: /^whenever enchanted player is attacked, you gain (\d+) life\. each opponent attacking that player does the same\.?$/i, // Curse of Vitality (nearAttack)
  DUELIST: /^whenever one or more creatures attack, (?:you may )?have target attacking creature gain ([a-z ]+) until end of turn\.?$/i, // Duelist's Heritage (nearAttack)
  SCYTHE: /^equipped creature gets \+1\/\+1 for each land on the battlefield with the same name as the exiled card\.?$/i, // Strata Scythe (staticExtra)
  // Silverquill Statement, Feline Ferocity, Coven Counters
  PLAGIARIST: /^whenever an opponent puts one or more counters on a creature they control, they put the same number and kind of counters on (?:this creature|.+?)\.?$/i, // Bold Plagiarist (countersPut)
  CHIMES: /^untap this artifact during each other player's untap step\.?$/i, // Victory Chimes (nearPhase)
  ARBITER: /^players can't search libraries\. any player may pay \{2\} for that player to ignore this effect until end of turn\.?$/i, // Leonin Arbiter: each player pays {2} (searches go on)
  SHIKARI: /^you may activate equip abilities any time you could cast an instant\.?$/i, // Leonin Shikari: you equip when you like here
  NISHOBA: /^if damage would be dealt to (?:this creature|.+?), prevent that damage\. remove a \+1\/\+1 counter from (?:this creature|.+?)\.?$/i, // Phantom Nishoba (creatureDamaged; indestructible meanwhile)
  EQUIPPED_KW: /^as long as (?:this creature|.+?) is equipped, it has ([a-z ,]+)\.?$/i, // Sunspear Shikari (staticExtra)
  TWO_EQUIPPED: /^(.+?) has ([a-z ]+) as long as (\w+) or more equipment are attached to it\.?$/i, // Balan (staticExtra)
  COUNTER_KW: /^each creature you control with an? ([\w+/-]+) counter on it has ([a-z ]+)\.?$/i, // Ainok Bond-Kin (staticExtra)
  KYLER: /^other (\w+?)s you control get \+1\/\+1 for each counter on (?:this creature|.+?)\.?$/i, // (staticExtra)
  CONFORMITY: /^nonlegendary creatures enchanted player controls have base power and toughness (\d+)\/(\d+) and lose all creature types\.?$/i, // Curse of Conformity (grantsOnce: the other side's)
  // Ahoy Mateys, Grand Larceny, Scrappy Survivors
  NOT_OWNED: /^each creature you control but don't own gets \+(\d+)\/\+(\d+), has ([a-z ,]+?), and is an? (\w+) in addition to its other types\.?$/i, // Don Andres (staticExtra)
  UNOWNED_CAST: /^whenever you cast a noncreature spell you don't own, (create .+?)\.?$/i, // Don Andres (spellCast)
  INDOMITABLE: /^you may cast this card from your graveyard as long as you control (\w+) or more tapped (\w+?)s and\/or (\w+?)s\.?$/i, // The Indomitable (graveCast)
  SKELETON_LORD: /^each other creature you control that's an? (\w+) or (\w+) gets \+(\d+)\/\+(\d+)\.?$/i, // Skeleton Crew (staticExtra)
  GRAVE_LEAVE_CREATURE: /^whenever one or more creature cards leave your graveyard, (create .+?)\.?$/i, // Skeleton Crew (cardMoved)
  TREASURE_EQUIP: /^treasures you control are equipment in addition to their other types and have "equipped creature gets \+(\d+)\/\+(\d+)," equip \w+ \{\d+\}, and equip \{(\d+)\}\.?$/i, // Gemcutter Buccaneer (grantsOnce)
  DOUBLE_YOURS: /^if a source you control would deal damage to a permanent or player, it deals double that damage to that permanent or player instead\.?$/i, // Angrath's Marauders (your creatures' damage)
  REPEAT_ATTACK: /^(?:this creature|.+?) can't attack a player it has already attacked this turn\.?$/i, // Port Razer (extraCombat keeps it out)
  MONARCH_EVADE: /^(?:this creature|.+?) can't be blocked by creatures the monarch controls\.?$/i, // Azure Fleet Admiral (staticExtra)
  TARGETED_SAC: /^when (?:this creature|.+?) becomes the target of a spell, sacrifice it\.?$/i, // Departed Deckhand (applyTarget)
  TOUGH_EVADE: /^(.+?) can't be blocked by creatures with toughness (\d+) or greater\.?$/i, // Ghost of Ramirez DePietro (staticExtra)
  PIRATE_TREASURE: /^whenever one or more (\w+?)s you control deal damage to your opponents, you create a treasure token for each opponent dealt damage\.?$/i, // Malcolm (combatDamage)
  PIRATE_STEAL: /^whenever one or more (\w+?)s you control deal damage to your opponents, exile the top card of each of those opponents' libraries\. you may play those cards this turn, and you may spend mana as though it were mana of any color to cast those spells\.?$/i, // Breeches (combatDamage)
  UNOWNED_DISCOUNT: /^spells you cast but don't own cost \{(\d+)\} less to cast\.?$/i, // Gonti, Canny Acquisitor (selfDiscount)
  FELIX: /^if a creature you control dealing combat damage to a player causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i, // Felix Five-Boots (hitTrigger times)
  UNTAPPED: /^whenever this (?:artifact|creature) becomes untapped, (.+?)(?:\.? this ability triggers only once each turn)?\.?$/i, // Ghostly Pilferer, Well Rested (nearPhase)
  OPP_ODD_CAST: /^whenever an opponent casts a spell from anywhere other than their hand, (draw a card)\.?$/i, // Ghostly Pilferer (spellCast)
  UNOWNED_ENTERS: /^whenever a nonland permanent an opponent owns enters the battlefield under your control, they lose life equal to its mana value\.?$/i, // Brainstealer Dragon (nearEnters)
  MANIFEST_UPKEEP: /^at the beginning of each opponent's upkeep, you manifest the top card of that player's library\.?$/i, // Thieving Amalgam (nearPhase)
  UNOWNED_DIES: /^whenever a creature you control but don't own dies, its owner loses (\d+) life and you gain \d+ life\.?$/i, // Thieving Amalgam (nearDied)
  VARMINT_ONLY: /^spend this mana only to cast spells you don't own\.?$/i,
  MIMEOPLASM: /^as (?:the mimeoplasm|this creature|.+?) enters, you may exile two creature cards from graveyards\. if you do, it enters as a copy of one of those cards with a number of additional \+1\/\+1 counters on it equal to the power of the other card\.?$/i, // (nearEnters)
  FLIER_EVADE: /^(?:this creature|.+?) can't be blocked except by creatures with flying\.?$/i, // Silhana Ledgewalker (staticExtra)
  ODD_ZONE_DISCOUNT: /^spells you cast from your graveyard or from exile cost \{(\d+)\} less to cast\.?$/i, // Doc Aurlock (selfDiscount)
  PLOT_DISCOUNT: /^plotting cards from your hand costs \{\d+\} less\.?$/i, // Doc Aurlock (plot costs aren't cut here)
  ALONE_PUMP: /^whenever this creature attacks alone, it gets \+x\/\+x until end of turn, where x is the number of (.+?)\.?$/i, // Idolized (nearAttack)
  MORBID_DISCOUNT: /^this spell costs \{(\d+)\} less to cast if a creature died this turn\.?$/i, // Grim Reaper's Sprint (selfDiscount)
  VERONICA: /^whenever you discard one or more nonland cards for the first time each turn, (create .+?)\.?$/i, // (discardWatch)
  STRONG_BACK_AURA: /^aura spells you cast that target enchanted creature cost \{(\d+)\} less to cast\.?$/i, // Strong Back (selfDiscount: every Aura of yours)
  GUIDE: /^equipped creature gets \+1\/\+1 for each quest counter among permanents you control\.?$/i, // Wasteland Survival Guide (staticExtra)
  PURESTEEL: /^equipment you control have equip \{0\} as long as you control (\w+) or more artifacts\.?$/i, // Puresteel Paladin (equipCostFor)
  LEGEND_HEXPROOF: /^as long as equipped creature is legendary, it has ([a-z]+)\.?$/i, // Champion's Helm (staticExtra)
  CAZUR: /^whenever a creature you control deals combat damage to a player, put a \+1\/\+1 counter on that creature\.?$/i, // (combatDamage)
  EDRIC: /^whenever a creature deals combat damage to one of your opponents, its controller may draw a card\.?$/i, // (combatDamage)
  // Political Puppets
  CADETS: /^whenever (?:this creature|.+?) blocks or becomes blocked, target opponent gains control of it\.?$/i, // Goblin Cadets (blockWatch, becameBlocked)
  GRUNT: /^cumulative upkeep\s*[—-]\s*put two cards from a single graveyard on the bottom of their owner's library\.?$/i, // Jötun Grunt (nearPhase)
  FOG_BANK: /^prevent all combat damage that would be dealt to and dealt by (?:this creature|.+?)\.?$/i, // (staticExtra: indestructible; it has no power anyway)
  PUNISHING: /^whenever an opponent gains life, (?:you may )?pay ((?:\{[^}]+\})+)\. if you do, return this card from your graveyard to your hand\.?$/i, // Punishing Fire (lifeChanged)
  HOWLING: /^at the beginning of each player's draw step, if (?:this artifact|.+?) is untapped, that player draws an additional card\.?$/i, // Howling Mine (nearPhase: at the upkeep)
  CRESCENDO: /^attacking creatures get \+1\/\+0 for each ([\w+/-]+) counter on (?:this enchantment|.+?)\.?$/i, // Crescendo of War (staticExtra; the other side's attackers: grantsOnce)
  // Deadly Disguise
  FACE_UP_WATCH: /^whenever (this \w+ or )?(another|a) (permanent|creature) you control is turned face up, (?:you may )?(.+?)(?:\.? this ability triggers only once each turn)?\.?$/i, // True Identity, Experiment Twelve, Printlifter Ooze, Salt Road Ambushers, Temur War Shaman (turnedFaceUp)
  FACE_UP_SELF: /^when this (?:creature|land|permanent|enchantment|artifact) is turned face up, (?:you may )?(.+)$/i, // Boltbender, Branch of Vitu-Ghazi (turnedFaceUp)
  RAPTOR: /^whenever a permanent you control is turned face up, you may return this card from your graveyard to the battlefield face up or face down\.?$/i, // Deathmist Raptor (turnedFaceUp)
  HYDRA_UP: /^as (?:this creature|.+?) is turned face up, put (\w+) \+1\/\+1 counters on it\.?$/i, // Hooded Hydra (turnedFaceUp)
  PROJEKTOR: /^if turning a face-down permanent face up causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i, // Panoptic Projektor (turnedFaceUp)
  FACE_DOWN_FLY: /^face-down creatures you control enter with a flying counter on them\.?$/i, // Veiled Ascension (staticExtra: flying while it stays)
  DOWN_DISCOUNT: /^(?:the first )?face-down creature spells? you cast (?:each turn )?costs? \{(\d+)\} less to cast\.?$/i, // Kadena: its once a turn isn't kept // Obscuring Aether (costChoices)
  BASE_22_ATTACK: /^whenever a creature you control with base power and toughness (\d+)\/(\d+) attacks, it gets \+(\d+)\/\+(\d+) until end of turn\.?$/i, // Duskana (nearAttack)
  BIG_ATTACK_UP: /^whenever you attack with creatures with total power (\d+) or greater, (?:you may )?turn a face-down creature you control face up\.?$/i, // Ugin's Mastery (nearAttack)
  UNLEASH_ALL: /^other (\w+?)s you control have unleash\.?$/i, // Tesak (nearEnters)
  NEHEB: /^at the beginning of each of your postcombat main phases, add \{([WUBRGC])\} for each 1 life your opponents have lost this turn\.?$/i, // (nearPhase)
  // Mutant Menace
  MILL_COUNTERS: /^whenever one or more nonland cards are milled, put a \+1\/\+1 counter on each of up to x target creatures, where x is the number of nonland cards milled this way\.?$/i, // The Wise Mothman (milled)
  MILL_QUEEN: /^whenever one or more nonland cards are milled, (draw a card, then put a \+1\/\+1 counter on this creature)\. this ability triggers only once each turn\.?$/i, // Mirelurk Queen
  MILL_ZOMBIES: /^whenever one or more nonland cards are milled, you may create that many (\d+\/\d+ [a-z ]+? creature) tokens\. do this only once each turn\.?$/i, // Screeching Scorchbeast
  MILL_ROACH: /^whenever an opponent mills a nonland card, if (?:this creature|.+?) is in your graveyard, you may return it to your hand\.?$/i, // Infesting Radroach
  MILL_LIFE: /^whenever a player mills a nonland card, you gain (\d+) life\.?$/i, // Glowing One
  ENCLAVE: /^whenever a player attacks you with one or more creatures, that player gets twice that many rad counters\.?$/i, // Struggle for Project Purity (nearAttack)
  HANCOCK: /^each other creature you control that's an? (\w+) or (\w+) gets \+x\/\+x, where x is the number of counters on (?:this creature|.+?)\.?$/i, // (staticExtra)
  RAD_LIFE: /^you gain life rather than lose life from radiation\.?$/i, // Strong (nearPhase's radiation)
  RADSTAG: /^whenever this creature evolves, (create a token that's a copy of it)\.?$/i, // Watchful Radstag (evolve)
  ATTACKED_INDESTRUCTIBLE: /^(.+?) has (\w+) as long as it attacked this turn\.?$/i, // Agent Frank Horrigan (staticExtra)
  MARCUS: /^whenever a creature you control deals combat damage to a player, draw a card if that creature has a \+1\/\+1 counter on it\. if it doesn't, put a \+1\/\+1 counter on it\.?$/i, // (nearHits)
  MARIPOSA: /^you may have this land enter tapped\. if you do, you get two rad counters\.?$/i, // (it enters untapped here)
  COUNTER_WARD: /^each creature you control with a counter on it has ward \{\d+\}\.?$/i, // Cathedral Acolyte (staticExtra)
  MEGASLOTH: /^this spell costs \{1\} less to cast for each counter among players and permanents\.?$/i, // Lumbering Megasloth (selfDiscount)
  RAD_EVADE: /^(?:this creature|.+?) can't be blocked as long as defending player has a rad counter\.?$/i, // Nightkin Ambusher (staticExtra)
  RAUL: /^once during each of your turns, you may cast a spell from among cards in your graveyard that were milled this turn\.?$/i, // (graveCast)
  DEATHCLAWS: /^each creature card in your graveyard has scavenge\. the scavenge cost is equal to its mana cost\.?$/i, // Young Deathclaws (graveAbilities)
  CONSTRICTOR: /^if one or more counters would be put on an artifact or creature you control, that many plus one of each of those kinds of counters are put on that permanent instead\.?$/i, // Winding Constrictor (counterPlus: +1/+1)
  CONSTRICTOR_YOU: /^if you would get one or more counters, you get that many plus one of each of those kinds of counters instead\.?$/i, // (giveRad)
  BLOATFLY: /^if damage would be dealt to (?:this creature|.+?) while it has a \+1\/\+1 counter on it, prevent that damage, remove that many \+1\/\+1 counters from it, then give each player a rad counter for each \+1\/\+1 counter removed this way\.?$/i, // (creatureDamaged)
  // Blast from the Past, From Cute to Brute
  FOURTH_DOCTOR: /^(?:.+? — )?once each turn, you may play a historic land or cast a historic spell from the top of your library\. when you do, create a food token\.?$/i, // (topCastable, spellCast)
  JO_GRANT: /^each historic card in your hand has cycling ((?:\{[^}]+\})+)\.?$/i, // (handAbilities)
  CYCLE_COUNTER: /^whenever you cycle a card, put a \+1\/\+1 counter on (?:this creature|.+?)\.?$/i, // Jo Grant (discardWatch: any discard of yours)
  READ_AHEAD_ALL: /^sagas you control have read ahead\.?$/i, // Barbara Wright (read ahead: chapters as they come)
  SAGA_REPLICATE: /^each saga spell you cast has replicate\. the replicate cost is equal to its mana cost\.?$/i, // Ian Chesterton (costChoices)
  PERI: /^the first historic spell you cast each turn has convoke\.?$/i, // Peri Brown (hasConvoke)
  PLANAR: /^if you would planeswalk, instead .+$/i, // Susan Foreman: no planar deck here
  CASCADE_CAST: /^whenever you cast a spell with cascade, (put a \+1\/\+1 counter on target artifact or creature)\.?$/i, // The First Doctor (spellCast)
  NO_MAX_HAND: /^players have no maximum hand size\.?$/i,
  EIGHTH_DOCTOR: /^once during each of your turns, you may play a historic land or cast a historic permanent spell from your graveyard\. if you do, it gains "if this permanent would leave the battlefield, exile it instead of putting it anywhere else\."\.?$/i, // (graveCast)
  BAT: /^as long as equipped creature is attacking, it has first strike and must be blocked by an? \w+ if able\.?$/i, // Ace's Baseball Bat (staticExtra; the Dalek block left out)
  PODIUM: /^each legendary creature you control gets \+1\/\+1 for each other legendary creature you control\.?$/i, // Heroes' Podium (staticExtra)
  DINOSAURS: /^as a historic permanent you control enters, it becomes a (\d+)\/(\d+) (\w+) creature in addition to its other types\.?$/i, // Displaced Dinosaurs (nearEnters)
  TRANSFORMS_INTO: /^when(?:ever)? this creature transforms into ((?:[^,]+, (?=\S+ \S+, ))?.+?), (.+)$/i, // Avacyn, Abolisher of Bloodlines (transformNow)
  AVACYN: /^when a non-angel creature you control dies, transform (.+?) at the beginning of the next upkeep\.?$/i, // Archangel Avacyn (nearDied, nearPhase)
  ELBRUS: /^when equipped creature deals combat damage to a player, unattach (.+?), then transform it\.?$/i, // (nearHits)
  LOSES_GAME: /^whenever a player loses the game, .+$/i, // Withengar: the game is over then
  ALTAR: /^your devotion to each color and each combination of colors is increased by one\.?$/i, // Altar of the Pantheon (devotionTo)
  KINNAN: /^whenever you tap a nonland permanent for mana, add one mana of any type that permanent produced\.?$/i, // (manaTapped)
  KYTHEON: /^at end of combat, if (?:kytheon|this creature|.+?) and at least two other creatures attacked this combat, exile (?:kytheon|this creature|.+?), then return (?:him|her|it) to the battlefield transformed under (?:his|her|its) owner's control\.?$/i, // (endCombatPings)
  KOLVORI: /^as long as you control (\w+) or more legendary creatures, (.+?) gets \+(\d+)\/\+(\d+) and has ([a-z]+)\.?$/i, // (staticExtra)
  VALENTIN: /^if a nontoken creature an opponent controls would die, exile it instead\. when you do, you may pay \{(\d+)\}\. if you do, create a 1\/1 black and green pest creature token with "when this token dies, you gain 1 life\."\.?$/i, // (wouldDie)
  MILA_ATTACK: /^whenever an opponent attacks one or more planeswalkers you control, put a loyalty counter on each planeswalker you control\.?$/i, // (nearAttack: any attack on you)
  MILA_TARGET: /^whenever a permanent you control becomes the target of a spell or ability an opponent controls, (?:you may )?(draw a card)\.?$/i, // (applyTarget)
  DAYBOUND: /^(?:daybound|nightbound)$/i, // day and night aren't tracked: these stay on their front face
  DENNICK_TARGET: /^cards in graveyards can't be the targets of spells or abilities\.?$/i, // (nothing here targets graveyard cards against you)
  DENNICK_INVESTIGATE: /^whenever one or more creature cards are put into graveyards from anywhere, investigate\. this ability triggers only once each turn\.?$/i, // (cardMoved)
  DENNICK_EXILE: /^if (?:dennick|this creature|.+?) would be put into a graveyard from anywhere, exile it instead\.?$/i, // (graveInstead)
  OLAG: /^as this creature transforms into olag, ludevic's hubris, it becomes a copy of a creature card exiled with it, .+$/i, // (the copy left out: Olag with its counters)
  TIBALT_EMBLEM: /^as tibalt enters, you get an emblem with "you may play cards exiled with tibalt, cosmic impostor, and you may spend mana as though it were mana of any color to cast those spells\."\.?$/i, // (its cards are marked playable)
  // Blue cards, batch 19: digital-only and joke mechanics (conjure, seek's spellbooks, perpetual changes, specialize,
  // boons, drafting, double team, heist, planets/resources, deck-building choices) aren't applied in static or trigger lines
  DIGITAL_ONLY: /\b(?:conjure|conjures|perpetually|spellbook|specializes?|unspecializes?|boons?|draft|double team|heist|resources?|sideboard|sleeve|start your engines|world champion|\[choice|\[a\]|ninjutsu|daunt|poisonous)\b|^planet$|^— as you create your deck/i, // (not applied)
  // White permanents: lines other cards share (not applied; coverage only)
  WP_SHARED: /^(?:as an additional cost to cast this spell, sacrifice an artifact or creature|when this aura enters, enchanted creature gains first strike until end of turn|while an opponent is choosing targets as part of casting a spell they control or activating an ability they control, that player must choose at least one flagbearer on the battlefield if able|if you control a plains, you may tap an untapped creature you control rather than pay this spell's mana cost|as long as enchanted permanent is a vehicle, it's a creature in addition to its other types|creatures you control that are enchanted get \+1\/\+1|this spell costs \{x\} less to cast, where x is your devotion to black|(?:delirium — )?this spell costs \{2\} less to cast if there are four or more card types among cards in your graveyard|this spell costs \{1\} less to cast for each creature that attacked this turn|ripple \d+)\.?$/i, // (ripple: Surging Might / Surging Sentinels, not applied on permanents; the Surging spells skip it via CAST_ONLY)
  // Colorless artifacts: lines other cards share (not applied; coverage only)
  OA_SHARED: /^(?:all permanents are artifacts in addition to their other types|all cards that aren't on the battlefield, spells, and permanents are colorless|players may spend mana as though it were mana of any color|creatures with power 3 or greater don't untap during their controllers' untap steps|players can't draw cards|you don't lose the game for having 0 or less life|players can't untap more than one artifact during their untap steps|remove this card from your deck before playing if you're not playing for ante|starting intensity [01])\.?$/i,
  // Colorless artifacts
  MOX_DIAMOND: /^if this artifact would enter, you may discard a land card instead\. if you do, put this artifact onto the battlefield\. if you don't, put it into its owner's graveyard\.?$/i, // (nearEnters)
  AMULET_VIGOR: /^whenever a permanent you control enters tapped, untap it\.?$/i, // (cardMoved)
  SHUFFLE_SELF_BACK: /^when this artifact is put into a graveyard from the battlefield, its owner shuffles it into their library\.?$/i, // Lembas (cardMoved)
  LOCKS: /^activated abilities of (?:artifacts|creatures) can't be activated\.?$/i, // Null Rod, Cursed Totem (refreshGrants)
  // Colorless artifact creatures
  AC_STATIC: /^(?:shuffle colossus back|as an additional cost to cast this spell, discard a card|this creature gets \+1\/\+2|creatures you control have vigilance if it's white, hexproof if it's blue, lifelink if it's black, first strike if it's red, and trample if it's green|each creature you control has vigilance if it's white, hexproof if it's blue, lifelink if it's black, first strike if it's red, and trample if it's green|max speed — this creature gets \+1\/\+2|a deck with this commander can have .+|if at least three mana of the same color was spent to cast this spell, this creature enters with a \+1\/\+1 counter on it)\.?$/i, // (cardMoved for the Colossi; the rest not applied)
  AC_STATIC_MORE: /^(?:this creature can't be blocked by artifact creatures|this creature can't attack alone|if a spell or ability an opponent controls causes you to discard this card|you may have this creature enter as a copy of an artifact or creature you control|this creature enters with x \+1\/\+1 counters on it, where x is the highest number you noted|this creature can't have counters put on it|this creature can't be blocked except by creatures with flying or reach|this creature blocks each combat if able).*$/i, // (not applied; coverage only, so other cards with these lines keep what they had)
  AC_TRIGGER: /^(?:whenever you cast a spell of the chosen color|when this creature enters, for each kind of counter on target permanent|whenever this creature becomes blocked, it gets \+1\/\+1 until end of turn for each creature blocking it|when this creature enters, if mana from a treasure was spent to cast it|whenever another nontoken artifact you control enters, you may pay \{2\}).*$/i, // (not applied; coverage only)
  ARTIFACT_ENTERS: /^whenever (another|an) artifact enters, (?:you may )?(.+)$/i, // Arcbound Crusher, Battered Golem (cardMoved)
  // Colorless cards: Equipment and Eldrazi
  INGEST: /^ingest$/i, // (plainLine: a combat damage trigger)
  SHUFFLE_GRAVE_BACK: /^when (?:\w+(?:, [\w ]+)?|this creature) is put into a graveyard from anywhere, its owner shuffles their graveyard into their library\.?$/i, // Kozilek, Ulamog, Emrakul (cardMoved)
  EQUIP_ALONE: /^whenever equipped creature attacks alone, (.+)$/i, // Bilbo's Ring, Sigil of Valor (nearAttack)
  LENS: /^whenever equipped creature becomes blocked by a creature, you may draw two cards\.?$/i, // Infiltration Lens (becameBlocked)
  SWORD_MEEK: /^whenever a 1\/1 creature you control enters, you may return this card from your graveyard to the battlefield, then attach it to that creature\.?$/i, // (nearEnters)
  GRIFTER: /^as this equipment enters, choose a creature you control it could be attached to\. if you do, it enters attached to that creature\.?$/i, // Grifter's Blade (nearEnters)
  DESPOILER: /^as this creature enters, you may put two cards your opponents own from exile into their owners' graveyards\. if you do, this creature enters with four \+1\/\+1 counters on it\.?$/i, // Ulamog's Despoiler (nearEnters)
  DEFILER_COUNTERS: /^ulamog enters with a number of \+1\/\+1 counters on it equal to the greatest mana value among cards in exile\.?$/i, // Ulamog, the Defiler (nearEnters)
  DUST_STALKER: /^at the beginning of each end step, if you control no other colorless creatures, return this creature to its owner's hand\.?$/i, // (not applied)
  EQUIP_NOT_APPLIED: /^(?:equipped creature has first strike as long as it's blocking or blocked by a goblin or orc|as long as the aetherspark is attached to a creature, .+|equipped creature has "if a creature dying causes .+|all damage that would be dealt to you is dealt to equipped creature instead|if equipped creature would deal combat damage, it deals double that damage instead|if another creature would deal combat damage to equipped creature, it deals double that damage to equipped creature instead|equipped permanent isn't a planeswalker and is a creature in addition to its other types|as long as this equipment is attached to a creature, the first time you would create one or more tokens each turn, .+|all creatures able to block equipped creature do so|this equipment can be attached only to a creature with (?:power|toughness) \d+ or greater|konda's banner can be attached only to a legendary creature|equipment named sword of kaldra, shield of kaldra, and helm of kaldra have indestructible|eater of virtue's? .+|as long as a card exiled with eater of virtue has flying, .+|prevent all (?:non)?combat damage that would be dealt to equipped creature|if a source would deal damage to equipped creature, prevent (?:x|\d+) of that damage.*|this equipment's equip ability costs \{2\} less to activate if it targets a colorless creature|equipped creature doesn't untap during its controller's untap step|as this equipment becomes attached to a creature, choose an exiled creature card used to craft this equipment|equipped creature is a copy of the last chosen card|this spell costs \{x\} less to cast, where x is the total mana value of historic permanents you control|this spell costs \{1\} less to cast for each historic card in your graveyard|colorless spells you cast with mana value 7 or greater cost \{1\} less to cast|each creature spell you cast has emerge\. the emerge cost is equal to its mana cost|creature tokens you control have evolve|you may reveal this card from your opening hand\. if you do, at the beginning of your first upkeep, .+|if damage would be dealt to this creature while it has a \+1\/\+1 counter on it, .+|you may sacrifice four eldrazi spawn rather than pay this spell's mana cost|ulamog has annihilator x, where x is the number of \+1\/\+1 counters on it|if this creature was kicked, it enters with two \+1\/\+1 counters and a trample counter on it and with haste|annihinfect|deworded|equipped creature has "this creature gets \+1\/\+1 for each artifact you control"|this equipment gives no ability here)\.?$/i, // (not applied)
  EQUIP_STATIC_MORE: /^(?:equipped creature can't be blocked by vampires or zombies|equip\s*[—-]\s*\{\d+\}, pay \d+ life)\.?$/i, // Blazing Torch (not applied); My Precious (equipAlt)
  EQUIP_TRIGGER_NOT_APPLIED: /^(?:whenever an ability of equipped creature is activated, .+|whenever a nontoken creature is put into your graveyard from the battlefield, you may pay \{4\}\. .+|whenever equipped creature blocks or becomes blocked by (?:a creature|a vampire), .+|whenever equipped creature deals damage to (?:a creature|a blocking creature|a player), .+|whenever equipped creature is dealt damage, destroy it\.?|whenever equipped creature becomes blocked(?: by one or more colorless creatures)?, .+|whenever a creature dealt damage by equipped creature this turn dies, .+|whenever this equipment becomes unattached from a permanent, destroy that permanent\.?|when equipped creature transforms, transform this equipment\.?|whenever a creature enters from your graveyard, you may attach this equipment to it\.?|whenever equipped creature becomes untapped, .+|when this creature becomes the target of a spell or ability an opponent controls, exile this creature\.?|whenever this creature becomes the target of a spell an opponent controls, counter that spell unless its controller discards a card\.?|whenever you tap a land for \{c\}, add an additional \{c\}\.?|at the beginning of your end step, if equipped creature didn't deal combat damage to a creature this turn, sacrifice it\.?|at the beginning of combat on your turn, reveal the top card of your library\. if a creature card is revealed this way, .+|when oathkeeper is put into a graveyard from the battlefield, exile equipped creature\.?|whenever an opponent casts an instant or sorcery spell, they may pay \{2\}\. .+)$/i, // (not applied)
  // Colorless cards: lands, batch 2
  SAC_INSTEAD: /^if this land would enter, sacrifice (an untapped |an? |two untapped )(\w+?)s? instead\. if you do, put this land onto the battlefield\. if you don't, put it into its owner's graveyard\.?$/i, // Lake of the Dead, Lotus Vale (nearEnters)
  NO_UNTAP_DEPLETED: /^this land doesn't untap during your untap step if it has a depletion counter on it\.?$/i, // River Delta (refreshGrants)
  NO_UNTAP_LAND: /^this land doesn't untap during your untap step\.?$/i, // Forsaken City (refreshGrants)
  LAND_NOT_APPLIED: /^(?:you may choose not to untap this land during your untap step|(?:white|green|red|black|blue) legendary creatures you control have "bands with other legendary creatures\."|as this land enters, choose a basic land type|mana abilities of this land cost an additional 1 life to activate|if a spell or ability an opponent controls causes you to discard a card, .+|all creatures have "at the beginning of your upkeep, destroy this creature unless you pay \{1\}\."|activated abilities of sources with the chosen name can't be activated unless they're mana abilities|lands with the chosen name have "\{t\}: add \{c\}\."|as you create your deck, circle two of the colors below|creatures that attacked during their controller's last turn can't attack|halflingcycling \{\d+\}|land casualty \d+|as forsaken crossroads enters the battlefield, choose a colou?r|as this land enters, choose up to two colors from among cards in your hand|if this land would enter, instead sacrifice each other permanent named .+? you control, then put this land onto the battlefield)\.?$/i, // (not applied)
  LAND_TRIGGER_NOT_APPLIED: /^(?:whenever this land deals combat damage to a creature, .+|when the creature put onto the battlefield with havengul mystery leaves the battlefield, .+|when this land transforms into havengul mystery, .+|whenever a creature deals combat damage to you, that creature's controller gains control of this land\.?|when gem bazaar comes into play, choose a random color\.?|when this land has eight traffic counters on it, .+|whenever one or more cards an opponent owns are put into exile, put a release counter on .+)$/i, // (not applied)
  // Colorless cards: lands
  URBORG: /^each land is a swamp in addition to its other land types\.?$/i, // Urborg (refreshGrants: allSwamps)
  GEMSTONE_CAVERNS: /^if this card is in your opening hand and you're not the starting player, you may begin the game with .+? on the battlefield with a luck counter on it\. if you do, exile a card from your hand\.?$/i, // (game.js's beginLeylines)
  CHOSEN_BASIC: /^this land is the chosen type\.?$/i, // Multiversal Passage (refreshGrants: the color your hand needs most)
  ECHOING_DEEPS: /^you may have this land enter tapped as a copy of any land card in a graveyard, except it's a cave in addition to its other types\.?$/i, // (not applied: it enters as itself)
  PREVENT_TO_YOU: /^prevent all damage that would be dealt to you\.?$/i, // Glacial Chasm (refreshGrants: combatFog, combat damage only)
  CUMULATIVE_LIFE: /^cumulative upkeep\s*[—-]\s*pay \w+ life\.?$/i, // Glacial Chasm (plainLine makes it the upkeep trigger)
  LAND_MAYHEM: /^mayhem$/i, // Oscorp Industries (not applied)
  CITY_TRAITORS: /^when you play another land, sacrifice (?:this land|.+?)\.?$/i, // (landEnteredNow)
  ENTERS_FROM_GRAVE_LOSE: /^when this land enters from a graveyard, you lose (\w+) life\.?$/i, // Oscorp Industries (cardMoved)
  // Colorless cards: planeswalkers and Vehicles
  KARN_GC_LOCK: /^activated abilities of artifacts your opponents control can't be activated\.?$/i, // Karn, the Great Creator (refreshGrants: boosts.karnLock)
  WEATHERLIGHT_CREATURE: /^as long as (?:weatherlight compleated|this vehicle) has four or more phyresis counters on it, it's a phyrexian creature in addition to its other types\.?$/i, // (refreshGrants)
  DERMOTAXI_IMPRINT: /^(?:imprint\s*[—-]\s*)?as (?:this vehicle|.+?) enters, exile a creature card from a graveyard\.?$/i, // Dermotaxi (nearEnters)
  HEART_KIRAN: /^you may remove a loyalty counter from a planeswalker you control rather than pay (?:heart of kiran|this vehicle)'s crew cost\.?$/i, // (app.js's crew)
  DRAGSTER: /^at end of combat, if (?:this vehicle|.+?) attacked or blocked this combat, put a velocity counter on it\. then if it has two or more velocity counters on it, sacrifice it and draw two cards\.?$/i, // Daredevil Dragster (endOfCombat; attacking only)
  CARAVEL: /^whenever a creature you control explores, put a \+1\/\+1 counter on (?:this vehicle|.+?)\.?$/i, // Shadowed Caravel (exploreWatch)
  SHREDDER_RETURN: /^((?:\{[^}]+\})+), sacrifice two creatures: return (?:soul shredder|this card) from your graveyard to the battlefield\.\s*activate only as a sorcery\.?$/i, // Soul Shredder (graveAbilities)
  PILOT_CREW: /^this (?:token|creature) crews vehicles as though its power were (\d+) greater\.?$/i, // Reckoner Bankbuster's Pilot (app.js's crew)
  // Blue cards, batch 20 (the last ones: rules this table doesn't keep)
  JETMIR: /^creatures you control (?:also )?get \+1\/\+0 and have (vigilance|trample|double strike) as long as you control (three|six|nine) or more creatures\.?$/i, // Jetmir, Nexus of Revels (staticExtra; precon card the old card data hid)
  CUNNING_AURA: /^when enchanted creature attacks or blocks, sacrifice this aura at the beginning of the next cleanup step\.?$/i, // Cunning (nearAttack: sacrificed at the next end step)
  LEVIATHAN_ATTACK: /^this creature can't attack unless you sacrifice two islands\.?$/i, // Leviathan (staticExtra: can't attack with fewer than two Islands; none sacrificed)
  TAIL2_STATIC: /^☐ |^as catch of the day enters the battlefield, choose one for each|^(?:keyword|whenever this creature attacks|size) → |^.+ can't be blocked as long as it's attacking alone\.?$|^subgoyf's power and toughness|^any time you could mulligan and |^(?:the name )?glimpse, the unthinkable can't be chosen\.?$|^zimone assigns combat damage as though her power were positive\.?$|^you may draw cards from anywhere in your library\.?$|^as long as the top card of your library is a faerie or instant card, |^as long as quintorius entered this turn, |^this spell costs \{2\} less to cast if there are no instant or sorcery cards in your hand\.?$|^if saiba syphoner would die, |^as long as this card is the top card of your library, |^bedtime story$|^echogoyfs's power is equal to |^each creature assigns combat damage equal to its mana value rather than its power\.?$|^as ominous lockbox enters, secretly choose a number|^enchanted card costs \{1\} less to cast\.?$|^your starting deck contains no cards with a silver/i, // (not applied)
  TAIL2_TRIGGER: /^whenever an opponent casts a creature spell that doesn't share a color with a creature you control|^whenever you complete one of the following objectives|^when oasis of renewal enters and whenever an? (?:nonland|land) card leaves your graveyard|^whenever you discard one or more cards, |^whenever you cast a spell that isn't from your starting deck|^whenever one or more cards are put into your graveyard from your library, |^whenever you seek one or more cards|^whenever you cast an instant or sorcery spell from your graveyard, |^whenever you or a permanent you control becomes the target of a spell or ability an opponent controls|^whenever the fourth spell of a turn is cast|^whenever you lose life during your turn|^whenever you cast a spell from among cards put into your hand this turn|^whenever you search your library|^whenever one or more counters are removed from a permanent you control|^when an opponent casts a spell with mana value equal to the chosen number|^when you cast enchanted card/i, // (not applied)
  // Blue cards, batch 19, chunk 2 (rules this table doesn't keep)
  TAIL_STATIC: /^beam me up \{|^as this creature enters, choose a word\.?$|^each card in your hand with the chosen word .+ has cycling|^nagas and serpents you control are snakes\.?$|^if you would (?:flip a coin|roll a d20), you may instead |^during each player's upkeep, that player exchanges control of random|^each creature you control with an exhaust ability has haste\.?$|^sliver cards in your hand have warp|^you may ignore the words "activate only as a sorcery"|^.+ crews vehicles as though its power were \d+ greater\.?$|^as .+ enters, choose a basic land type at random\.|^if an opponent would draw a card except the first one they draw|^untap all creatures and lands you control during each other player's untap step\.?$|^as this creature enters, for each opponent, note the most prevalent creature type|^this creature has protection from each of the noted creature types\.?$|^if you would empower jace, |^as long as another merfolk or an island entered the battlefield under your control this turn, |^this spell costs \{1\} less to cast if you weren't the starting player\.?$|^you may have .+ enter as a copy of any permanent on the battlefield, except it's an artifact|^as long as you control exactly one creature, that creature has vigilance and ward|^you may activate the loyalty abilities of .+ twice each turn/i, // (not applied)
  TAIL_TRIGGER: /^whenever you activate an exhaust ability that isn't a mana ability|^whenever you play a land or cast a spell, |^whenever you attack with one or more other creatures with flying, |^whenever you cast a spell that \[choice a\]|^when salacinder and soot enters and whenever you cast an elemental spell|^whenever a creature you control attacks alone, |^whenever you cast a spell you don't own, /i, // (not applied)
  // Blue cards, batch 19, chunk 1
  FLITWING: /^if you would create one or more tokens, you may create that many clue tokens instead\.?$/i, // (not applied)
  NULL_SUMMONER: /^as long as there are seven or more cards in your graveyard, you may cast the exiled card, .+$/i, // (not applied)
  GLACIERS: /^all mountains are plains\.?$/i, // (not applied)
  BUTLER_EVADE: /^whenever this creature attacks the player with the most life or tied for most life, it can't be blocked this turn\.?$/i, // Undercover Butler (not applied)
  DILEMMA: /^whenever you face a dilemma, draw a card\.?$/i, // Seven of Nine (not applied)
  ARSENAL_THRESHER: /^as this creature enters, you may reveal any number of other artifact cards from your hand\. this creature enters with a \+1\/\+1 counter on it for each card revealed this way\.?$/i, // (nearEnters)
  DEFENDER_ONLY_BLOCKS: /^this creature can't be blocked except by creatures with defender\.?$/i, // Noggle Bandit (not applied)
  DRACOPLASM: /^as this creature enters, sacrifice any number of creatures\. this creature's power becomes the total power of those creatures and its toughness becomes their total toughness\.?$/i, // (nearEnters: your tokens)
  MIMIC_PAIR: /^whenever you cast a spell that's both (white|blue|black|red|green) and (white|blue|black|red|green), this creature has base power and toughness (\d+)\/(\d+) until end of turn and (?:gains (trample) until end of turn|(can't be blocked) this turn)\.?$/i, // Shorecrasher/Riverfall Mimic (spellCast)
  SWAMPWALK_OFF: /^creatures with swampwalk can be blocked as though they didn't have swampwalk\.?$/i, // Ur-Drago (not applied)
  CASE_HOMUNCULUS: /^you control a legendary homunculus\.?$|^you may look at the top card of your library any time and you may play lands and cast spells from the top of your library\.?$/i, // Case of the Lost Witness (not applied)
  ILLUSORY_DEMON: /^when you cast a spell, sacrifice this creature\.?$/i, // (spellCast)
  CHOOSE_OPP_APPARITION: /^as this creature enters, choose an opponent\.?$/i, // (two players: the opponent)
  APPARITION_POWER: /^haunting apparition's power is equal to 1 plus the number of green creature cards in the chosen player's graveyard\.?$/i, // (staticExtra)
  PHASES_IN_COUNTER: /^whenever this creature phases in, put a \+1\/\+1 counter on it\.?$/i, // Warping Wurm (not applied)
  HYBRID_COPY: /^whenever you cast a spell with hybrid mana in its mana cost, copy it\..*$/i, // Providence of Night (not applied)
  // Blue cards, batch 18, chunk 3
  BANDING: /^banding$/i, // (not applied)
  SABOTEUR_COPY: /^you may have this creature enter as a copy of any artifact or creature on the battlefield, except it isn't legendary\. .+$/i, // Dominion Saboteur (not applied)
  VENSER_COUNTERS: /^each nontoken creature you control that wasn't cast from your hand enters with two additional \+1\/\+1 counters on it\.?$/i, // (not applied)
  AERIAL_ENGINEER: /^as long as you control an artifact, this creature gets \+2\/\+0 and has flying\.?$/i, // (staticExtra)
  GHOUL_BLOCKED: /^whenever this creature becomes blocked, defending player loses 4 life\.?$/i, // Vedalken Ghoul (becameBlocked)
  CLUE_SAC_RETURN: /^when you sacrifice a clue, return this card from your graveyard to your hand\.?$/i, // Curious Cadaver (not applied)
  VIZIER: /^whenever one or more cards are put into exile from your graveyard, put that many \+1\/\+1 counters on this creature\.?$/i, // Rakshasa Vizier (not applied)
  CHROMATIC_ARMOR: /^prevent all damage that would be dealt to enchanted creature by sources of the last chosen color\.?$/i, // (not applied)
  AURA_SHROUD: /^.+ can't be the target of aura spells\.?$/i, // Tetsuo Umezawa (not applied)
  WINDWRIGHT: /^this creature has flying as long as an artifact card is in your graveyard\.?$/i, // (staticExtra)
  // Blue cards, batch 18, chunk 2
  FACE_DOWN_EVADE: /^whenever a face-down creature attacks one of your opponents, it can't be blocked this combat\.?$/i, // Sash and Waistcoat (not applied)
  DARKBLADE: /^as long as you've surveilled this turn, this creature has deathtouch and "whenever this creature deals combat damage to a player, you draw a card\."$/i, // (staticExtra: deathtouch)
  TOUCH_RETURN: /^when enchanted artifact is put into a graveyard, return that card to its owner's hand\.?$/i, // Tezzeret's Touch (cardMoved)
  COLOR_IDENTITY_RULE: /^if .+ is your commander, the color identity of instant and sorcery cards in your deck can include .+$/i, // Tolabow (deck building)
  FLOODED_WOODLANDS: /^green creatures can't attack unless their controller sacrifices a land .+$/i, // (not applied)
  ARCADES_WALL: /^each untapped creature you control gets \+0\/\+2 as long as it's not attacking\.?$/i, // Arcades Sabboth (staticExtra)
  RONA_CAST: /^you may cast spells from among cards exiled with .+$/i, // Rona (not applied)
  COUNCIL_NAME: /^as this creature enters, choose a noncreature, nonland card name\.?$|^spells with the chosen name you cast cost \{2\} less to cast\.?$/i, // Council of the Absolute (not applied)
  AETHERMAGE: /^whenever a permanent is returned to your hand, you may pay \{1\}\. if you do, draw a card\.?$/i, // (not applied)
  ALARA_BLADE: /^as long as you control another multicolored permanent, this creature gets \+1\/\+1 and has (first strike|deathtouch|flying)\.?$/i, // Bant Sureblade, Grixis Grimblade, Esper Stormblade (staticExtra)
  SHIELD_BLOCK: /^whenever equipped creature blocks a creature, that creature doesn't untap during its controller's next untap step\.?$/i, // (not applied)
  ELDER_MASTERY: /^whenever enchanted creature deals damage to a player, that player discards two cards\.?$/i, // (not applied)
  EVIDENCE_WATCH: /^whenever you collect evidence, investigate\.?$/i, // Evidence Examiner (not applied)
  SAGES_ANIMA: /^if you would draw a card, instead reveal the top three cards of your library\. .+$/i, // (not applied)
  NEWSIE: /^as long as there are five or more mana values among cards in your graveyard, this creature gets \+1\/\+1 and has lifelink\.?$/i, // Snooping Newsie (staticExtra)
  // Blue cards, batch 18, chunk 1
  BEAMSPLITTER: /^whenever you cast an instant or sorcery spell that targets only this creature, .+$/i, // (not applied)
  JESTER_PLAY: /^whenever a spell or ability you control causes one or more cards to be exiled from an opponent's library, you may play those cards until the end of your next turn\..*$/i, // The Madcap Jester (its exile row makes them playable)
  DAMAGE_TO_ME: /^all damage that would be dealt to you is dealt to this creature instead\.?$/i, // Empyrial Archangel (not applied)
  NEPHILIM_LORD: /^nephilim you control get \+1\/\+1 for each other nephilim you control and can't be blocked by monocolored creatures\.?$/i, // (staticExtra: the pump)
  DINO_COUNTERS: /^for each kind of counter on .+, each other dinosaur you control enters with a counter of that kind on it\.?$/i, // (not applied)
  DIES_EXILE: /^if this creature would die, exile it instead\.?$/i, // Possessed Skaab (not applied)
  DREAM_CAP: /^rasputin can't have more than seven dream counters on it\.?$/i, // (the upkeep row stops at seven)
  EXHAUST_WATCH: /^whenever you activate an exhaust ability, .+$/i, // (not applied)
  DEVOURER: /^whenever one or more cards are put into your graveyard from your library, this creature gets \+1\/\+1 until end of turn and can't be blocked this turn\.?$/i, // (milled)
  EFFORTLESS: /^this creature enters with two \+1\/\+1 counters on it if you've cast two or more spells this turn\.?$/i, // (nearEnters)
  CAST_COPY_IF: /^when you cast this spell from your hand, copy it if you control an artifact, .+$/i, // Banish into Fable (not applied)
  BEAST_FLYING: /^as long as you've put one or more \+1\/\+1 counters on .+ this turn, he has flying\.?$/i, // Beast (staticExtra)
  REPARATIONS: /^whenever an opponent casts a spell that targets you or a creature you control, you may draw a card\.?$/i, // (not applied)
  SPEEDBALL: /^whenever a player casts a spell that targets .+, he gets \+2\/\+2 until end of turn\. .+$/i, // (not applied)
  // Blue cards, batch 17, chunk 3
  PALLIATION: /^whenever a creature an opponent controls becomes tapped, put a palliation counter on this enchantment\.?$/i, // (not applied)
  VERAZOL_ENTERS: /^verazol enters with a \+1\/\+1 counter on it for each mana spent to cast it\.?$/i, // (nearEnters: X + 2)
  AYESHA_EVADE: /^ayesha tanaka can't be blocked as long as defending player controls three or more artifacts\.?$/i, // (not applied)
  DRALNU_DAMAGE: /^if damage would be dealt to dralnu, sacrifice that many permanents instead\.?$/i, // (not applied)
  CLOUD_COVER: /^whenever another permanent you control becomes the target of a spell or ability an opponent controls, .+$/i, // (not applied)
  SHARKEY: /^activated abilities of lands your opponents control can't be activated unless they're mana abilities\.?$|^sharkey has all activated abilities of lands your opponents control except mana abilities\.?$|^mana of any type can be spent to activate sharkey's abilities\.?$/i, // (not applied)
  EXPLOIT_GRANT: /^.+ and other human creatures you control have exploit\.?$/i, // Henry Wu (not applied)
  EXPLOITS_WATCH: /^whenever a creature you control exploits an? (?:non-human|nontoken) creature, .+$/i, // Henry Wu, Skull Skaab (not applied)
  GODHEAD: /^other creatures have base power and toughness 1\/1\.?$/i, // Godhead of Awe (not applied)
  RIKALA_PUMP: /^creatures you control get \+1\/\+0 for each tide counter on .+$/i, // (staticExtra)
  ISLAND_TAP_EXTRA: /^whenever you tap an island for mana, if there are three or more tide counters on .+$/i, // Rikala (not applied)
  CRYSTALLIZE_TARGET: /^when enchanted creature becomes the target of a spell or ability, exile that creature\.?$/i, // (not applied)
  BIG_SPELL_DISCOUNT: /^instant and sorcery spells you cast with mana value 5 or greater cost \{1\} less to cast\.?$/i, // Spectacle Mage (not applied)
  // Blue cards, batch 17, chunk 2
  CIRCU_BAN: /^your opponents can't cast spells with the same name as a card exiled with .+$/i, // (not applied)
  MEDDLING_BAN: /^spells with the chosen name can't be cast\.?$/i, // Meddling Mage (not applied)
  COERCED_BASE: /^enchanted creature has base power and toughness 1\/1, has deathtouch, and is an assassin in addition to its other types\.?$/i, // (not applied)
  DON_RAPH: /^whenever .+ attack, the next noncreature spell you cast this turn has affinity for artifacts\.?$/i, // (not applied)
  FANTASTIC_FOUR: /^when the fantastic four enter and whenever you cast a spell with power, toughness, or mana value 4, choose one that hasn't been chosen this turn\.?$/i, // (not applied)
  FLARING_CINDER: /^when this creature enters and whenever you cast a spell with mana value 4 or greater, you may discard a card\. if you do, draw a card\.?$/i, // (nearEnters, spellCast)
  ACUITY_RETURN: /^whenever you cast an instant spell during your main phase, you may return this enchantment to its owner's hand\.?$/i, // Dovin's Acuity (never returns)
  TEFERIS_MOAT: /^creatures of the chosen color without flying can't attack you\.?$/i, // (not applied)
  TOCASIA_GRANT: /^creatures you control have vigilance and "\{t\}: surveil 1\."$/i, // (not applied)
  WALKER_GRANT: /^planeswalkers you control have "\[[−-]\d+\]: .+"$/i, // Avatar of Burgeoning Echoes (not applied)
  // Blue cards, batch 17, chunk 1
  HEXPROOF_FROM_ACE: /^hexproof from artifacts, creatures, and enchantments\.?$/i, // Nevinyrral (not applied)
  ROBE_HIT: /^whenever enchanted creature deals combat damage to an opponent, you may draw a card\.?$/i, // Sleeper's Robe (not applied)
  CRIME_RETURN: /^whenever you commit a crime, you may return this enchantment to its owner's hand\.?$/i, // Intimidation Campaign (never returns)
  ANTMAN_INSECT: /^whenever you put a \+1\/\+1 counter on a creature, create a 1\/1 green insect creature token\. this ability triggers only once each turn\.?$/i, // (not applied)
  PRIDE_CLOUDS: /^this creature gets \+1\/\+1 for each other creature on the battlefield with flying\.?$/i, // Pride of the Clouds (staticExtra)
  FIRST_IMPROVISE: /^the first nonartifact spell you cast each turn has improvise\.?$/i, // (not applied)
  BORDERPOST: /^you may pay \{1\} and return a basic land you control to its owner's hand rather than pay this spell's mana cost\.?$/i, // (not applied)
  SWANS: /^if a source would deal damage to this creature, prevent that damage\. the source's controller draws cards equal to the damage prevented this way\.?$/i, // (not applied)
  TOLUZ_EXILE: /^whenever you discard one or more cards, exile them from your graveyard\.?$/i, // (not applied)
  MAESTROS_ASC: /^once during each of your turns, you may cast an instant or sorcery spell from your graveyard by sacrificing a creature .+$/i, // (not applied)
  METROPOLIS_ANGEL: /^whenever you attack with one or more creatures with counters on them, draw a card\.?$/i, // (nearAttack)
  BIOESSENCE: /^whenever one or more loyalty counters are put on planeswalkers you control, .+$/i, // (not applied)
  // Blue cards, batch 16, chunk 3
  PRIZED_AMALGAM: /^whenever a creature enters, if it entered from your graveyard or you cast it from your graveyard, .+$/i, // (not applied)
  MIMEO_ENTERS: /^as mimeoplasm enters, exile up to x creature cards from your graveyard\. it enters with three \+1\/\+1 counters on it for each creature card exiled this way\.?$/i, // (nearEnters)
  RIGO_ATTACK: /^whenever you attack a player or planeswalker with one or more creatures with power 1 or less, draw a card\.?$/i, // (nearAttack)
  NOCTIS_EQUIP: /^whenever a creature you control enters during combat, .+$/i, // (not applied)
  NATHAN_MANA: /^you may spend mana as though it were mana of any color to cast spells you don't own or to activate abilities of permanents you control but don't own\.?$/i, // (not applied)
  ADVENTURE_DISCOUNT: /^permanent spells you cast that have an adventure cost \{1\} less to cast\.?$/i, // Beluna (not applied)
  PORTAL_MANIP: /^when this creature enters during the declare attackers step, .+$/i, // (not applied)
  SOUNDWAVE_PARITY: /^whenever you cast a spell with an (?:odd|even) mana value, convert .+$/i, // (not applied)
  BARDS_FLASH: /^you may cast this spell as though it had flash if you control a human\.?$/i, // Bard's Company (not applied)
  BOLAS_PW_CAST: /^when you cast a bolas planeswalker spell, exile this card from your graveyard\. .+$/i, // Dark Intimations (not applied)
  EVELYN_PLAY: /^once each turn, you may play a card from exile with a collection counter on it .+$/i, // (the exile row makes your own card playable)
  PRINCE_THRALLS: /^whenever a permanent an opponent controls is put into a graveyard, .+$/i, // (not applied)
  ERIETTE: /^whenever an aura you control becomes attached to a nonland permanent an opponent controls .+$/i, // (syncAuras: eriettesTake / eriettesReturn)
  LARA_RAID: /^at end of combat on your turn, if you attacked this turn, create a treasure token\.?$/i, // Lara Croft (endOfCombat)
  FOURTEENTH_COPY: /^you may have .+ enter as a copy of a doctor card in your graveyard .+$/i, // (not applied)
  STOIC_ANGEL: /^players can't untap more than one creature during their untap steps\.?$/i, // (not applied)
  MODERATION: /^you can't cast more than one spell each turn\.?$/i, // (not applied)
  BREATHSTEALER: /^if a player would draw a card, instead they draw a card and reveal it\. .+$/i, // Breathstealer's Crypt (not applied)
  // Blue cards, batch 16, chunk 2
  HAND_ELEVEN: /^your maximum hand size is eleven\.?$/i, // Cecily (not applied: no hand limit for you here)
  AEGAR: /^whenever a creature or planeswalker an opponent controls is dealt excess damage, .+$/i, // (not applied)
  VENSER_PROLIF: /^whenever you proliferate, choose one\s*[—-]?$/i, // Venser, Corpse Puppet (proliferate: The Hollow Sentinel)
  KRANG_EXILE: /^whenever .+ enters? or attacks?, each opponent exiles cards from the top of their library until they exile a nonland card\.?$/i, // (nearEnters, nearAttack)
  FENCE_CHOOSE: /^as this creature enters, you may choose a nonland permanent\.?$|^activated abilities of the chosen permanent can't be activated\.?$/i, // Scheming Fence (not applied)
  MELEK_PT: /^melek's power and toughness are each equal to twice the number of instant and sorcery cards in your graveyard\.?$/i, // (staticExtra)
  FIRST_SPELL_THREE: /^the first instant or sorcery spell you cast each turn costs \{3\} less to cast\.?$/i, // Melek (not applied)
  JOHANN_TOP: /^once each turn, you may cast an instant or sorcery spell from the top of your library\.?$/i, // (not applied)
  SLITHERWISP: /^whenever you cast another spell that has flash, you draw a card and each opponent loses 1 life\.?$/i, // (spellCast)
  LAZAV_CRIME: /^whenever you commit a crime, put a \+1\/\+1 counter on .+$/i, // Lazav, Familiar Stranger (spellTargeted's crime: the counter)
  GANDALF_SUSPEND: /^whenever you cast an instant or sorcery spell from your hand during an opponent's turn, .+$/i, // (not applied)
  SEDRIS: /^each creature card in your graveyard has unearth \{2\}\{b\}\.?$/i, // (not applied)
  KARAKYK: /^this creature has hexproof as long as it hasn't dealt damage yet\.?$/i, // (staticExtra)
  NIV_SUPREME: /^each instant and sorcery card in your graveyard that's exactly two colors has jump-start\.?$/i, // (not applied)
  HEARTSTABBER: /^as long as there are five or more mana values among cards in your graveyard, this creature gets \+2\/\+2 and has deathtouch\.?$/i, // (staticExtra)
  DYNAHEIR_HASTE: /^you may activate abilities of other creatures you control as though those creatures had haste\.?$/i, // (not applied)
  VILE_CONSUMPTION: /^all creatures have "at the beginning of your upkeep, sacrifice this creature unless you pay 1 life\."$/i, // (not applied)
  PROTEAN_RAIDER: /^if you attacked this turn, you may have this creature enter as a copy of any creature on the battlefield\.?$/i, // (not applied)
  NO_MAX_DECK: /^a deck with this commander has no maximum deck size\.?$/i, // Whtz (deck building)
  KANGEE: /^other bird creatures get \+1\/\+1 for each feather counter on .+$/i, // (staticExtra)
  // Blue cards, batch 16, chunk 1
  ULTIMECIA_TURN: /^ultimecia's extra turn comes as it transforms\.?$/i, // (plainLine; its transform row takes the turn)
  SOVEREIGNS: /^whenever a creature you control attacks alone, you may search your library for an aura card that could enchant that creature, put it onto the battlefield attached to that creature, then shuffle\.?$/i, // (nearAttack)
  DAKKON_LOYALTY: /^(?:dakkon|this planeswalker) enters with a number of loyalty counters on him equal to the number of lands you control\.?$/i, // (nearEnters)
  LONIS_COUNTERS: /^whenever one or more \+1\/\+1 counters are put on .+, investigate that many times\.?$/i, // (not applied)
  IAN_MALCOLM: /^during each player's turn, that player may cast a spell from among the cards they don't own exiled with .+$/i, // (not applied)
  CID_LORD: /^artifact creatures and heroes you control get \+1\/\+1 for each artificer you control and each artificer card in your graveyard\.?$/i, // (staticExtra)
  SLOGURK: /^whenever a land card is put into your graveyard from anywhere, put a \+1\/\+1 counter on .+$/i, // Slogurk (cardMoved)
  KASMINA_SHARE: /^each other planeswalker you control has the loyalty abilities of .+$/i, // (not applied)
  BOHN_FORETELL: /^each nonland card in your hand without foretell has foretell\. .+$/i, // (not applied)
  TOP_CAST_TURTLES: /^you may play lands and cast mutant, ninja, or turtle spells from the top of your library\. .+$/i, // Mikey & Don (not applied)
  MARCHESA: /^whenever you commit a crime, you may pay \{1\}\. if you do, look at the top two cards of your library\. put one of them into your hand and the other into your graveyard\.?$/i, // (spellTargeted's crime)
  WARD_DISCARD: /^ward\s*[—-]\s*discard an? .+$/i, // Saruman of Many Colors (ward isn't applied)
  GOLDBUG_STATIC: /^(?:prevent all combat damage that would be dealt to attacking humans you control|human spells you control can't be countered)\.?$/i, // (not applied)
  GOLDBUG_ATTACK: /^whenever goldbug and at least one human attack, .+$/i, // (not applied)
  VADRIK_DISCOUNT: /^instant and sorcery spells you cast cost \{x\} less to cast, where x is .+$/i, // (not applied)
  ZAFFAI: /^once during each of your turns, you may cast an instant or sorcery spell from your hand without paying its mana cost\.?$/i, // (not applied)
  GARLAND_MONARCH: /^whenever an opponent becomes the monarch, .+$/i, // (not applied)
  GARLAND_STOLEN: /^creatures you control but don't own get \+2\/\+2 and can't be sacrificed\.?$/i, // (not applied)
  LION_TURTLE: /^(?:the lion-turtle|this creature) can't attack or block unless there are three or more lesson cards in your graveyard\.?$/i, // (staticExtra)
  COMPANION_NAMES: /^each nonland card in your starting deck has a different name\.?$/i, // Lutri (companion: not used)
  LYNDE_CURSE: /^whenever a curse is put into your graveyard from the battlefield, .+$/i, // (not applied)
  // Blue cards, batches 14-15 redo (art-series data)
  TALION_NUMBER: /^as (?:talion|this creature) enters, choose a number between 1 and 10\.?$/i, // Talion (not applied)
  TALION_TRIGGER: /^whenever an opponent casts a spell with mana value, power, or toughness equal to the chosen number, .+$/i,
  IMOTI_CASCADE: /^spells you cast with mana value 6 or greater have cascade\.?$/i, // (not applied)
  UNLOCK_DISCOUNT: /^unlock costs you pay cost \{1\} less\.?$/i, // Inquisitive Glimmer (not applied)
  RING_TEMPTS_WATCH: /^whenever the ring tempts you, .+$/i, // Sauron, Galadriel (not applied)
  NINJUTSU_WATCH: /^whenever you activate a ninjutsu ability, .+$/i, // Satoru Umezawa (not applied)
  NINJUTSU_GRANT: /^each creature card in your hand has ninjutsu (?:\{[^}]+\})+\.?$/i,
  TOP_CAST_MV4: /^you may play lands and cast spells with mana value 4 or greater from the top of your library\.?$/i, // Glarb (not applied)
  GRAVE_LEAVE_TREASURE: /^whenever one or more cards leave your graveyard during your turn, create a treasure token\.?$/i, // Kheru Goldkeeper (not applied)
  TASHA_CAST: /^whenever you cast a spell you don't own, create a 3\/3 black demon creature token\.?$/i, // (not applied)
  KAITO_CREATURE: /^during your turn, as long as (?:kaito|this planeswalker) has one or more loyalty counters on him, he's a 3\/4 ninja creature and has hexproof\.?$/i, // (not applied)
  BOMBADIL_STATIC: /^as long as there are four or more lore counters among sagas you control, .+$/i, // Tom Bombadil (not applied)
  BOMBADIL_TRIGGER: /^whenever the final chapter ability of a saga you control resolves, .+$/i,
  IROH_FLASHBACK: /^during your turn, each (?:non-lesson instant and sorcery card|lesson card) in your graveyard has flashback.*$/i, // Iroh (not applied)
  ERUTH: /^if you would draw a card, exile the top two cards of your library instead\. you may play those cards this turn\.?$/i, // (not applied)
  SHARAE_TAP: /^whenever you tap one or more untapped creatures your opponents control, draw a card\. this ability triggers only once each turn\.?$/i, // (not applied)
  TOP_CAST_FLASH: /^you may cast spells with flash or flying from the top of your library\.?$/i, // Errant and Giada (not applied)
  ZURGO_HEXPROOF: /^(?:zurgo and ojutai|this creature) has hexproof as long as it entered this turn\.?$/i, // (staticExtra)
  TARGET_TAX: /^spells (?:you|your opponents) cast cost \{1\} (?:less|more) to cast for each target\.?$/i, // Hinata (not applied)
  ELF_ABILITIES: /^(?:thranduil|experiment kraj|this creature) has all activated abilities of .+$/i, // (not applied)
  DELVE_GRANT: /^spells you cast have delve\.?$/i, // Teval (not applied)
  RAFIQ: /^whenever a creature you control attacks alone, it gains double strike until end of turn\.?$/i, // (nearAttack)
  // Blue cards, batch 15, chunk 3
  SKYGUARD: /^whenever a player attacks you, if that player has another opponent who isn't being attacked, .+$/i, // Suppressor Skyguard (one opponent: never)
  AEGIS_ATTACH: /^whenever this equipment becomes attached to a creature, .+$/i, // Assimilation Aegis (not applied)
  INDOMINUS: /^as (?:indominus rex|this creature) enters, discard any number of creature cards\. .+$/i, // (no discard)
  NIGHTBONDER: /^spells with flash you cast cost \{1\} less to cast and can't be countered\.?$/i, // Cunning Nightbonder (not applied)
  ALOY: /^(?:in you, all things are possible\s*[—-]\s*)?whenever one or more artifact creatures you control attack, discover x, where x is the greatest power among them\.?$/i, // Aloy (nearAttack)
  EXTRA_LAND_ELF: /^as long as you control another elf, you may play an additional land on each of your turns\.?$/i, // Thranduil's Company (not applied)
  DREADWING: /^(?:threshold\s*[—-]\s*)?this creature gets \+(\d+)\/\+(\d+) and has (\w+) as long as there are seven or more cards in your graveyard\.?$/i, // Dreadwing Scavenger (staticExtra)
  // Blue cards, batch 15, chunk 2
  EXILED_PLAYABLE: /^you may play lands and cast spells from among cards exiled with this creature\.?$/i, // Nightveil Specter (its exile row marks them)
  MUTATE_FROM_GRAVE: /^you may cast this card from your graveyard using its mutate ability\.?$/i, // Brokkos (not applied)
  HYBRID_AURA: /^as long as enchanted creature is (white|blue|black|red|green), it gets \+1\/\+1 and has (flying|vigilance|haste|shroud|lifelink|trample|first strike)\.?$/i, // Favor of the Overbeing (refreshGrants: boosts)
  NOCTIS: /^you may cast artifact spells from your graveyard by paying 3 life in addition to paying their other costs\. .+$/i, // (not applied)
  TYRANNY: /^whenever a player draws a card, that player loses 2 life unless they pay \{2\}\.?$/i, // Phyrexian Tyranny (not applied)
  COATL: /^this creature has deathtouch as long as you control at least three other snow permanents\.?$/i, // Ice-Fang Coatl (staticExtra)
  RATONHNHAKETON: /^as long as .+ hasn't dealt damage yet, it has hexproof and can't be blocked\.?$/i, // (staticExtra: always, until it deals damage)
  ALL_ENCHANTMENTS: /^all permanents are enchantments in addition to their other types\.?$/i, // Enchanted Evening (not applied)
  DOVIN_TAX: /^artifact, instant, and sorcery spells your opponents cast cost \{1\} more to cast\.?$/i, // (not applied)
  ELOCUTORS: /^whenever a source deals damage to you, remove a filibuster counter from this creature\.?$/i, // Azor's Elocutors (not applied)
  TAMIYO_PROTECT: /^spells and abilities your opponents control can't cause you to discard cards or sacrifice permanents\.?$/i, // (not applied)
  VOLO_COPY: /^whenever you cast a creature spell that doesn't share a creature type with a creature you control or a creature card in your graveyard, copy that spell\.?$/i, // (not applied)
  SONIC_DAMAGED: /^whenever a creature you control with flash or haste is dealt damage, create a tapped treasure token\.?$/i, // (not applied)
  BERTA_COUNTERS: /^whenever one or more \+1\/\+1 counters are put on .+, add one mana of any color\.?$/i, // (not applied)
  // Blue cards, batch 15, chunk 1
  JIN_SAKAI: /^whenever a creature you control attacks a player, if no other creatures are attacking that player, choose one\s*[—-].*$/i, // (nearAttack: a lone attacker gets double strike)
  AZULA_CAST: /^during your turn, you may cast cards exiled with (?:azula|this creature) and you may cast them as though they had flash\. mana of any type can be spent to cast those spells\.?$/i, // (its exile row marks them)
  UMBRIS_POWER: /^(?:umbris|this creature) gets \+1\/\+1 for each card your opponents own in exile\.?$/i, // (staticExtra)
  VOIDWING: /^when you proliferate, return this card from your graveyard to your hand\.?$/i, // Voidwing Hybrid (proliferate)
  IRENICUS_DRAW: /^whenever a creature you own but don't control attacks, you draw a card\.?$/i, // (not applied)
  STENN_TYPE: /^as (?:stenn|this creature) enters, choose a card type other than creature or land\.?$/i, // (its discount isn't applied)
  CAP_CATCH: /^(?:\.\.\. )?catch\s*[—-]\s*at the beginning of combat on your turn, attach up to one target equipment you control to .+$/i, // Captain America (not applied)
  // Blue cards, batch 14, chunk 3
  ROGUE_CLASS_PLAY: /^you may play cards exiled with this class, and you may spend mana as though it were mana of any color to cast those spells\.?$/i, // Rogue Class (its exile row marks them playable)
  VREN_EXILE: /^if a creature an opponent controls would die, exile it instead\.?$/i, // Vren (not applied)
  DESCEND_ATTACK: /^(?:descend \d+\s*[—-]\s*)?(?:the ancient one|this creature) can't attack or block unless there are (\w+) or more permanent cards in your graveyard\.?$/i, // The Ancient One (staticExtra)
  RIELLE_POWER: /^(?:rielle|this creature) gets \+1\/\+0 for each instant and sorcery card in your graveyard\.?$/i, // (staticExtra)
  RIELLE_DISCARD: /^whenever you discard one or more cards for the first time each turn, draw that many cards\.?$/i, // (discardWatch: one per first discard)
  TAM_HEXPROOF: /^each other creature you control has hexproof from each of its colors\.?$/i, // (not applied)
  IVY_COPY: /^whenever a player casts a spell that targets only a single creature other than ivy, .+$/i, // Ivy (not applied)
  FLUBS: /^whenever you play a land or cast a spell, draw a card if you have no cards in hand\. otherwise, discard a card\.?$/i, // Flubs (spellCast, cardMoved)
  HADES_PLAY: /^(?:echo of the lost\s*[—-]\s*)?during your turn, you may play cards from your graveyard\.?$/i, // Hades (not applied)
  HADES_EXILE: /^if a card or token would be put into your graveyard from anywhere, exile it instead\.?$/i, // (not applied)
  MEDOMAI_EXTRA: /^(?:medomai|this creature) can't attack during extra turns\.?$/i, // (not applied)
  PROGENITUS_SHUFFLE: /^if (?:progenitus|this creature) would be put into a graveyard from anywhere, reveal (?:progenitus|it) and shuffle it into its owner's library instead\.?$/i, // (cardMoved)
  GWAIHIR_DISCOUNT: /^this spell costs \{(\d+)\} less to cast as long as you've drawn two or more cards this turn\.?$/i, // (selfDiscount)
  HYLDA: /^whenever you tap an untapped creature an opponent controls, you may pay \{1\}\. when you do, choose one\s*[—-].*$/i, // Hylda (not applied)
  BENDING_DRAW: /^whenever you waterbend, earthbend, firebend, or airbend, draw a card\. then if you've done all four this turn, transform .+$/i, // Avatar Aang (not applied)
  WUBRG_DISCOUNT: /^spells you cast cost \{w\}\{u\}\{b\}\{r\}\{g\} less to cast\.?$/i, // Aang, Master of Elements (not applied)
  ELROND: /^whenever (?:you scry|a creature you control with a \+1\/\+1 counter on it becomes the target of a spell or ability an opponent controls), .+$/i, // Elrond (not applied)
  GROLNOK_CROAK: /^whenever a permanent card is put into your graveyard from your library, exile it with a croak counter on it\.?$/i, // Grolnok (milled)
  GROLNOK_PLAY: /^you may play lands and cast spells from among cards you own in exile with croak counters on them\.?$/i, // (milled marks them playable)
  MIND_SWAP: /^you may have (?:superior spider-man|this creature) enter as a copy of any creature card in a graveyard, .+$/i, // Superior Spider-Man (not applied)
  CLOUT_DOMINUS: /^as long as enchanted creature is (blue|red), it gets \+1\/\+1 and has (shroud|haste)\.?$/i, // (refreshGrants: boosts)
  CASCADE_GRANT: /^instant and sorcery spells you cast from your hand have cascade\.?$/i, // Quandrix (not applied)
  KERANOS: /^reveal the first card you draw on each of your turns\. .+$/i, // Keranos (not applied)
  AVERNA: /^as you cascade, you may put a land card from among the exiled cards onto the battlefield tapped\.?$/i, // (not applied)
  FALCO_CAST: /^you may cast spells from the top of your library by removing a counter from a creature you control in addition to paying their other costs\.?$/i, // (not applied)
  HAND_SIZE_EIGHT: /^your maximum hand size is eight\.?$/i, // Doctor Octopus (not applied)
  // Blue cards, batch 14, chunk 2
  ALANIA: /^whenever you cast a spell, if it's the first instant spell, the first sorcery spell, or the first otter spell other than alania you've cast this turn, .+$/i, // Alania (not applied)
  SLIVER_CASCADE: /^sliver spells you cast have cascade\.?$/i, // The First Sliver (not applied)
  YORION_COMPANION: /^your starting deck contains at least twenty cards more than the minimum deck size\.?$/i, // Yorion (companion: not used)
  SLIVER_LEGION: /^all sliver creatures get \+1\/\+1 for each other sliver on the battlefield\.?$/i, // (staticExtra: your Slivers)
  AANG_LEAVES: /^when another creature you control leaves the battlefield, transform (?:aang|this creature) at the beginning of the next upkeep\.?$/i, // Aang, at the Crossroads (not applied)
  HOWLER_DISCARD: /^whenever you discard one or more cards, target creature gets \+2\/\+0 until end of turn for each card discarded this way\. whenever that creature deals combat damage to a player this turn, you draw a card\.?$/i, // Captain Howler (discardWatch: the pump)
  HELM_GHASTLORD: /^as long as enchanted creature is (blue|black), it gets \+1\/\+1 and has ".+"\.?$/i, // (refreshGrants: the +1/+1)
  TWINFLAME: /^if a triggered ability of another (?:elemental|shrine) you control triggers(?: while you control six or more shrines)?, (?:that ability|it) triggers an additional time\.?$/i, // Twinflame Travelers, Sanctum of All (not applied)
  MARY_READ: /^whenever you discard an island, pirate, or vehicle card, create a tapped treasure token\.?$/i, // Mary Read and Anne Bonny (discardWatch)
  SAB_SUNEN: /^(?:sab-sunen|this creature) can't attack or block unless it has an even number of counters on it\.?$/i, // (staticExtra)
  MANA_TO_BLACK: /^if you would lose unspent mana, that mana becomes black instead\.?$/i, // Omnath, Locus of All (not applied)
  ROOM_UNLOCK: /^when you unlock this door, .+$/i, // Restricted Office (rooms aren't unlocked here)
  MARALEN_CAST: /^once each turn, you may cast a spell with mana value less than or equal to the number of elves and faeries you control from among cards exiled with maralen this turn without paying its mana cost\.?$/i, // (its exile row marks them)
  // Blue cards, batch 14, chunk 1
  COUNCIL_FOUR: /^whenever a player (?:draws their second card|casts their second spell) during their turn, .+$/i, // The Council of Four (not applied)
  NIV_VISIONARY: /^whenever a source you control deals noncombat damage to an opponent, you draw that many cards\.?$/i, // Niv-Mizzet, Visionary (not applied)
  BATTLECRIER: /^during your turn, spells you cast cost \{1\} less to cast for each creature you control with power 4 or greater\.?$/i, // Temur Battlecrier (not applied)
  LEGEND_WARD: /^each legendary permanent you control has ward \{\d+\}\.?$/i, // Gold-Forged Thopteryx (not applied)
  ASHIOK_SEARCH: /^spells and abilities your opponents control can't cause their controller to search their library\.?$/i, // Ashiok, Dream Render (not applied)
  JODAH_LORD: /^legendary creatures you control get \+x\/\+x, where x is the number of legendary creatures you control\.?$/i, // Jodah (staticExtra)
  LAVINIA_TAX: /^each opponent can't cast noncreature spells with mana value greater than the number of lands that player controls\.?$/i, // Lavinia (oppMayCast)
  TEZZ_AFFINITY: /^creature and planeswalker spells you cast have affinity for artifacts\.?$/i, // Tezzeret, Master of the Bridge (not applied)
  EZURI_DRAW: /^whenever you proliferate, draw a card\.?$/i, // Ezuri, Stalker of Spheres (proliferate)
  SATORU: /^whenever satoru and\/or one or more other nontoken creatures you control enter, if none of them were cast or no mana was spent to cast them, draw a card\.?$/i, // (not applied)
  WARD_LIFE: /^ward\s*[—-]\s*\{\d+\}, pay \d+ life\.?$/i, // Ovika (ward isn't applied)
  STEEL_GODHEAD: /^as long as enchanted creature is (white|blue), it gets \+1\/\+1 and (has lifelink|can't be blocked)\.?$/i, // Steel of the Godhead (refreshGrants: boosts)
  SIDISI_MILL: /^whenever one or more creature cards are put into your graveyard from your library, create a 2\/2 black zombie creature token\.?$/i, // Sidisi (milled)
  FIREBENDING: /^firebending \d+$/i, // Fire Lord Azula (not applied)
  AZULA_COPY: /^whenever you cast a spell while .+ is attacking, copy that spell\.(?: you may choose new targets for the copy\.?)?$/i, // (not applied)
  BOLAS_LOYALTY: /^nicol bolas has all loyalty abilities of all other planeswalkers on the battlefield\.?$/i, // (not applied)
  STORM_GRANT: /^instant and sorcery spells you cast have storm\.?$/i, // Prismari (not applied)
  // Blue cards, batch 13
  DRALNU_KICKER: /^kicker\s*[—-]\s*\{2\}\{b\}, discard a creature card\.?$/i, // Dralnu's Pet (Opp never kicks it)
  DRALNU_ENTERS: /^if this creature was kicked, it enters with flying and with x \+1\/\+1 counters on it, where x is the discarded card's mana value\.?$/i, // (nearEnters: the last discarded card)
  ZANAM: /^this creature gets -(\d+)\/-(\d+) as long as blue is the most common color among all permanents or is tied for most common\.?$/i, // Zanam Djinn (staticExtra)
  WALKING_DREAM: /^this creature doesn't untap during your untap step if an opponent controls two or more creatures\.?$/i, // (refreshGrants)
  CYCLE_WATCH: /^whenever a player cycles a card, (this creature gains flying and shroud until end of turn|return this creature to its owner's hand)\.?$/i, // Warped Researcher, Fleeting Aven (cycled: yours)
  UNDERTOW: /^creatures with islandwalk can be blocked as though they didn't have islandwalk\.?$/i, // (not applied)
  TIMID: /^when another creature enters, return this creature to its owner's hand\.?$/i, // Timid Drake (nearEnters)
  DRAFT_FACE_UP: /^draft this card face up\.?$/i, // Illusionary Informant (no draft)
  DRAFT_PEEK: /^during the draft, you may turn this card face down\. if you do, look at the next card drafted by a player of your choice\.?$/i,
  DRAFT_GUESS: /^reveal this card as you draft it\. the next time a player drafts a card from this booster pack, guess that card's name\. then that player reveals the drafted card\.?$/i, // Spire Phantasm
  GRAXIPLON: /^this creature can't be blocked unless defending player controls three or more creatures that share a creature type\.?$/i, // (staticExtra)
  RAIDER_BLOCKED: /^when this creature becomes blocked, return it to its owner's hand\.?$/i, // Saprazzan Raider (becameBlocked)
  MIROZEL: /^when this creature becomes the target of a spell or ability, return this creature to its owner's hand\.?$/i, // (spellTargeted: spells)
  // Blue cards, batch 12, chunk 3
  POSSESSED_AVEN: /^(?:threshold\s*[—-]\s*)?as long as there are seven or more cards in your graveyard, this creature gets \+(\d+)\/\+(\d+), is black, and has ".+"\.?$/i, // (staticExtra: the bonus; not black, no ability)
  DRAFT_EXILE: /^before you shuffle your deck to start the game, you may reveal this card from your deck and exile an instant or sorcery card you drafted that isn't in your deck\.?$/i, // Arcane Savant (no draft here)
  OVERLOAD_UNTAP: /^enchanted permanent has "discard two artifact cards: untap this permanent\."\.?$/i, // Psychic Overload (never used)
  SEARCH_CITY: /^whenever you play a card with the same name as one of the exiled cards, .+$/i, // Search the City (not applied)
  VENARIAN_GOLD_HOLD: /^enchanted creature doesn't untap during its controller's untap step if it has a sleep counter on it\.?$/i, // (refreshGrants)
  SLEEP_REMOVE: /^at the beginning of the upkeep of enchanted creature's controller, remove a sleep counter from that creature\.?$/i, // (nearPhase)
  STEELCLAD: /^this creature can't attack unless you control another artifact\.?$/i, // Steelclad Serpent (staticExtra)
  CANT_BLOCK_ARTIFACTS: /^this creature can't block artifact creatures\.?$/i, // Hinterland Drake (not applied)
  ASSIST_STATIC: /^assist$/i, // Spellweaver Duo (no help here)
  PORT_INSPECTOR: /^whenever this creature becomes blocked, you may look at defending player's hand\.?$/i, // (becameBlocked)
  VEILED_CROC: /^when a player has no cards in hand, if this permanent is an enchantment, it becomes a 4\/4 crocodile creature\.?$/i, // (refreshGrants)
  MOUNTAIN_CRASHER: /^this creature can't attack unless there is a mountain on the battlefield\.?$/i, // Glacial Crasher (staticExtra)
  ENCHANTED_UNBLOCKABLE: /^this creature can't be blocked as long as it's enchanted\.?$/i, // Metathran Elite (staticExtra)
  TANGLE_KELP: /^enchanted creature doesn't untap during its controller's untap step if it attacked during its controller's last turn\.?$/i, // (not applied)
  CETAVOLVER_R: /^if this creature was kicked with its \{1\}\{r\} kicker, it enters with two \+1\/\+1 counters on it and with first strike\.?$/i, // (nearEnters: kicked reads as this one)
  CETAVOLVER_G: /^if this creature was kicked with its \{g\} kicker, it enters with a \+1\/\+1 counter on it and with trample\.?$/i,
  WATER_WURM: /^this creature gets \+(\d+)\/\+(\d+) as long as an opponent controls an island\.?$/i, // (staticExtra)
  DUPLICITY_LOST: /^when you lose control of this enchantment, put all cards exiled with this enchantment into their owner's graveyard\.?$/i, // (not applied)
  SECRETKEEPER: /^as long as you have more cards in hand than each opponent, this creature gets \+(\d+)\/\+(\d+) and has flying\.?$/i, // (staticExtra)
  // Blue cards, batch 12, chunk 2
  SPECTRAL_CLOAK: /^enchanted creature has shroud as long as it's untapped\.?$/i, // (refreshGrants: boosts)
  ESCAPED_SHIFTER: /^as long as an opponent controls a creature with flying not named escaped shapeshifter, this creature has flying\. the same is true for first strike, trample, and protection from any color\.?$/i, // (staticExtra)
  TIDE_ONE: /^as long as there is exactly one tide counter on this creature, it gets -1\/-1\.?$/i, // Homarid (staticExtra)
  TIDE_THREE: /^as long as there are exactly three tide counters on this creature, it gets \+1\/\+1\.?$/i,
  TIDE_RESET: /^whenever there are four or more tide counters on this (?:creature|enchantment), remove all tide counters from it\.?$/i, // (refreshGrants)
  TIDAL_INFLUENCE_ONE: /^as long as there is exactly one tide counter on this enchantment, all blue creatures get -2\/-0\.?$/i, // (refreshGrants: boosts)
  TIDAL_INFLUENCE_THREE: /^as long as there are exactly three tide counters on this enchantment, all blue creatures get \+2\/\+0\.?$/i,
  TIDAL_INFLUENCE_CAST: /^cast this spell only if no permanents named tidal influence are on the battlefield\.?$/i, // (not checked)
  ETERNALIZE_STATIC: /^eternalize\s*[—-]\s*(?:\{[^}]+\})+, discard a card\.?$/i, // Sinuous Striker (never eternalized)
  COSMOGRAPHER: /^whenever another creature you control leaves the battlefield without dying, put two \+1\/\+1 counters on this creature\.?$/i, // Imperial Cosmographer (cardMoved)
  TEAMWORK_CAST: /^whenever you cast a spell using teamwork, .+$/i, // Virtual Assistant (no teamwork here)
  FLOODTIDE: /^this creature can't attack unless you return an enchantment you control to its owner's hand\.?$/i, // Floodtide Serpent (staticExtra: needs an enchantment; nothing returned)
  DISRUPTION_AURA: /^enchanted artifact has "at the beginning of your upkeep, sacrifice this artifact unless you pay its mana cost\."\.?$/i, // (nearPhase)
  INERTIA_BUBBLE: /^enchanted artifact doesn't untap during its controller's untap step\.?$/i, // (refreshGrants)
  OSPREY: /^this creature has flying as long as it's enchanted\.?$/i, // Fledgling Osprey (staticExtra)
  // Blue cards, batch 12, chunk 1
  VEIL_BECOMES: /^when an opponent casts a spell, if this permanent is an enchantment, it becomes (?:an? )?(.+?)\.?$/i, // Veil of Birds, Veiled Sentry (spellCast)
  NUMBING: /^at the beginning of the upkeep of enchanted (?:permanent|creature)'s controller, that player loses (\d+) life\.?$/i, // Numbing Dose (nearPhase)
  PURGE_DISCARD: /^when a spell or ability an opponent controls causes you to discard this card, that player loses (\d+) life\.?$/i, // Psychic Purge (not applied)
  CHOOSE_OPPONENT: /^as this enchantment enters, choose an opponent\.?$/i, // Energy Vortex (the opponent)
  VORTEX_DAMAGE: /^at the beginning of the chosen player's upkeep, this enchantment deals (\d+) damage to that player unless they pay \{1\} for each vortex counter on this enchantment\.?$/i, // (nearPhase)
  TELEKINETIC_BONDS: /^whenever a player discards a card, you may pay \{1\}\{u\}\. if you do, you may tap or untap target permanent\.?$/i, // (not applied)
  SWIMMER: /^this creature gets \+(\d+)\/\+(\d+) as long as there are (\w+) or more cards in a single graveyard\.?$/i, // Swimmer in Nightmares (staticExtra)
  MERSEINE: /^enchanted creature doesn't untap during its controller's untap step if this aura has a net counter on it\.?$/i, // (refreshGrants)
  CHAMPION_DRAKE: /^this creature gets \+(\d+)\/\+(\d+) as long as you control a creature with (\w+) or more level counters on it\.?$/i, // (staticExtra)
  ADAMANT_COUNTER: /^(?:adamant\s*[—-]\s*)?if at least three blue mana was spent to cast this spell, this creature enters with a \+1\/\+1 counter on it\.?$/i, // Vantress Paladin (nearEnters: three Islands)
  IMP_PHASE: /^whenever this creature phases (?:out|in), (?:discard|draw) a card\.?$/i, // Teferi's Imp (it never phases)
  GIANT_WIZARD_DISCOUNT: /^this spell costs \{(\d+)\} less to cast if you control a giant or a wizard\.?$/i, // Frostpyre Arcanist (selfDiscount)
  // Blue cards, batch 11, chunk 3
  GOMAZOA_UNTAP: /^whenever you become the target of a spell, you may untap this creature\.?$/i, // Dormant Gomazoa (not applied)
  CHOOSE_PT: /^as this creature enters(?: or is turned face up)?, it becomes your choice of (?:a )?(\d+)\/(\d+)(?: creature)?,? .+$/i, // Aquamorph Entity, Primal Plasma (nearEnters: the first choice)
  KICKED_COUNTERS_FLYING: /^if this creature was kicked, it enters with (\w+) \+1\/\+1 counters on it and with flying\.?$/i, // Faerie Squadron (nearEnters)
  RAID_DISCOUNT_SELF: /^this spell costs \{(\d+)\} less to cast if you attacked this turn\.?$/i, // Siren Reaver (selfDiscount)
  LOST_IN_THOUGHT: /^enchanted creature can't attack or block, and its activated abilities can't be activated\. its controller may exile three cards from their graveyard for that player to ignore this effect until end of turn\.?$/i, // (never ignored)
  ERTAI_FAMILIAR: /^when this creature phases out or leaves the battlefield, mill (\w+) cards\.?$/i, // Ertai's Familiar (cardMoved: leaving)
  VEILED_SERPENT: /^when an opponent casts a spell, if this permanent is an enchantment, it becomes a 4\/4 serpent creature with "this creature can't attack unless defending player controls an island\."\.?$/i, // (spellCast)
  FEEDBACK: /^at the beginning of the upkeep of enchanted enchantment's controller, this aura deals (\d+) damage to that player\.?$/i, // (nearPhase)
  RELIC_RUNNER: /^this creature can't be blocked if you've cast a historic spell this turn\.?$/i, // (staticExtra)
  OCULUS_WHELP: /^as long as you control a transformed permanent, this creature has "when this creature dies, draw a card\."\.?$/i, // (cardMoved)
  SURVEILLANCE: /^whenever you collect evidence, create a 1\/1 colorless thopter artifact creature token with flying\.?$/i, // Surveillance Monitor (collectEvidence)
  RELIC_BIND: /^whenever enchanted artifact (?:becomes tapped|attacks)(?:, choose one\s*[—-].*)?$/i, // (not applied)
  LAND_TYPE_FIRST: /^as long as you control an? (plains|island|swamp|mountain|forest), this creature has (.+?)\.?$/i, // Sejiri Merfolk (staticExtra)
  STERN_MENTOR: /^as long as this creature is paired with another creature, each of those creatures has "\{t\}: target player mills two cards\."\.?$/i, // (soulbond not applied)
  BLUE_TAX: /^blue spells you cast cost \{u\} more to cast\.?$/i, // Sapphire Leech (not applied)
  NEVER_ACTIVATED: /^this ability is never activated\.?$/i, // Sphinx's Herald (plainLine)
  // Blue cards, batch 11, chunk 2
  COURIER_EVADE: /^this creature can't be blocked as long as you've sacrificed an artifact this turn\.?$/i, // Furtive Courier (staticExtra; sacrificed marks the turn)
  NAUTILUS_BLOCKED: /^whenever this creature becomes blocked, (?:you may )?draw (a card|two cards)\.?$/i, // Drelnoch: two // Chambered Nautilus (becameBlocked)
  BREATH_DREAMS: /^green creatures have "cumulative upkeep \{1\}\."\.?$/i, // Breath of Dreams (not applied)
  STUDENT_FLIP: /^when this creature has flying, flip it\.?$/i, // Student of Elements (refreshGrants)
  DISCARD_HAND_ENTERS: /^as this enchantment enters, discard your hand\.?$/i, // Heightened Awareness (nearEnters)
  CONTEMPT: /^when enchanted creature attacks, return it and this aura to their owners' hands at end of combat\.?$/i, // (nearAttack: at the end step)
  TARGETED_SAC_PERM: /^when this permanent becomes the target of a spell or ability, sacrifice it\.?$/i, // Crystalline Nautilus (spellTargeted: spells)
  TWIST_MANA: /^if tapped for mana, plains produce \{r\}, swamps produce \{g\}, mountains produce \{w\}, and forests produce \{b\} instead of any other type\.?$/i, // Reality Twist (not applied)
  ETERNALIZE_DRAW: /^whenever you activate an eternalize or embalm ability, draw a card\.?$/i, // Vizier of the Anointed (not applied)
  DWINDLE: /^when enchanted creature blocks, destroy it\.?$/i, // (becameBlocked)
  POWER_LEAK: /^at the beginning of the upkeep of enchanted (?:enchantment|creature)'s controller, that player may pay any amount of mana\. this aura deals (\d+) damage to that player\. prevent x of that damage, where x is the amount of mana that player paid this way\.?$/i, // (nearPhase: pays what it can)
  AVATAR_WILL: /^if an opponent has no cards in hand, this spell costs \{(\d+)\} less to cast\.?$/i, // Avatar of Will (selfDiscount)
  EROSION: /^at the beginning of the upkeep of enchanted land's controller, destroy that land unless that player pays \{1\} or 1 life\.?$/i, // (nearPhase: {1}, else 1 life)
  GRANDEUR_UNUSED: /^grandeur is never used\.?$/i, // Linessa (plainLine; never activated)
  DREAM_FIGHTER: /^whenever this creature blocks or becomes blocked by a creature, this creature and that creature phase out\.?$/i, // (becameBlocked)
  SNAPPER: /^this creature can't attack unless you've cast a noncreature spell this turn\.?$/i, // Silburlind Snapper (staticExtra)
  KICKED_TWO_EACH: /^this creature enters with two \+1\/\+1 counters on it for each time it was kicked\.?$/i, // Vodalian Mindsinger (nearEnters)
  PHASE_IN_TRIGGER: /^whenever this creature phases in, target creature phases out\.?$/i, // Shimmering Efreet (it never phases)
  BLOCKER_SHRINKS: /^whenever this creature becomes blocked by a creature, the blocking creature gets -(\d+)\/-(\d+) until end of turn\.?$/i, // Order of the Alabaster Host (becameBlocked)
  // Blue cards, batch 11, chunk 1
  HAZY_EVADE: /^this creature can't be blocked as long as defending player controls an untapped land\.?$/i, // Hazy Homunculus (staticExtra)
  TRIBUTE: /^tribute \d+$/i, // Siren of the Fanged Coast (tribute is never paid)
  ISLEBACK: /^this creature gets \+(\d+)\/\+(\d+) as long as a library has twenty or fewer cards in it\.?$/i, // Isleback Spawn (staticExtra)
  BRIARBERRY: /^this creature gets \+(\d+)\/\+(\d+) as long as you control another (white|blue|black|red|green) creature\.?$/i, // Briarberry Cohort (staticExtra)
  ENCH_PHASING: /^enchanted permanent has phasing\.?$/i, // Teferi's Curse (not applied)
  SIFTERS: /^whenever you discard a spirit card or a card with disturb, put a \+1\/\+1 counter on this creature\.?$/i, // Shipwreck Sifters (discardWatch)
  DIVINER: /^as long as you control another wizard, this creature has "when this creature dies, draw a card\."\.?$/i, // Expedition Diviner (cardMoved)
  POWER_TAINT: /^at the beginning of the upkeep of enchanted enchantment's controller, that player loses (\d+) life unless they pay \{(\d+)\}\.?$/i, // (nearPhase)
  SNOWFALL: /^whenever an island is tapped for mana, its controller may add an additional \{u\}\. if that island is snow, its controller may add an additional \{u\}\{u\} instead\. spend this mana only to pay cumulative upkeep costs\.?$/i, // (not applied)
  ANTI_MAGIC: /^enchanted creature can't be the target of spells and can't be enchanted by other auras\.?$/i, // Anti-Magic Aura (not applied)
  CONTROL_EQUIP: /^you control enchanted equipment\.?$/i, // Carry Away (its enters row takes it)
  HOURGLASS_TAP: /^whenever a creature or land becomes tapped, put an hourglass counter on it\.?$/i, // Temporal Distortion (not applied)
  HOURGLASS_HOLD: /^each permanent with an hourglass counter on it doesn't untap during its controller's untap step\.?$/i, // (not applied)
  ESSENCE_LEAK: /^as long as enchanted permanent is red or green, it has "at the beginning of your upkeep, sacrifice this permanent unless you pay its mana cost\."\.?$/i, // (nearPhase)
  // Blue cards, batch 10, chunk 3
  TERRAIN_TWO: /^as this enchantment enters, choose two basic land types\.?$/i, // Illusionary Terrain (not applied)
  TERRAIN_SWAP: /^basic lands of the first chosen type are the second chosen type\.?$/i, // (not applied)
  MIST_STAGNATION: /^permanents don't untap during their controllers' untap steps\.?$/i, // Mist of Stagnation (refreshGrants: skipUntap; its upkeep row untaps some)
  SHORT_CIRCUIT: /^as long as enchanted permanent is a creature, it gets -(\d+)\/-0 and loses flying\.?$/i, // (refreshGrants: boosts; flying kept)
  UNSTABLE_MUTATION: /^at the beginning of the upkeep of enchanted creature's controller, put an? (-1\/-1|-0\/-1) counter on that creature\.?$/i, // Essence Flare: -0/-1 // Unstable Mutation (nearPhase)
  VOLRATH_CURSE: /^enchanted creature can't attack or block, and its activated abilities can't be activated\. that creature's controller may sacrifice a permanent of their choice for that player to ignore this effect until end of turn\.?$/i, // (attachBonus: its first sentence; never ignored)
  UNTAPPED_TARGET_BAN: /^you can't choose an untapped creature as this spell's target as you cast it\.?$/i, // Enthralling Hold (not applied)
  FROZEN_SOLID: /^when enchanted creature is dealt damage, destroy it\.?$/i, // (creatureDamaged)
  DAY_START: /^if it's neither day nor night, it becomes day as (?:this creature|\w+) enters\.?$/i, // Vadrik too // Component Collector (no day and night here)
  DAY_FLIP: /^whenever day becomes night or night becomes day, .+$/i, // Component Collector, Firmament Sage (never)
  UPKEEP_SAC_LAND: /^cumulative upkeep\s*[—-]\s*sacrifice a land\.?$/i, // Polar Kraken (nearPhase: lands while they last)
  THRESHOLD_ENTERS: /^(?:threshold\s*[—-]\s*)?as long as there are seven or more cards in your graveyard, this creature has "when this creature enters, draw three cards, then discard two cards\."\.?$/i, // Cephalid Sage (nearEnters)
  KICKED_COUNTER: /^if this creature was kicked, it enters with a \+1\/\+1 counter on it\.?$/i, // Arctic Merfolk (nearEnters)
  GIANT_SHARK: /^whenever this creature blocks or becomes blocked by a creature that has been dealt damage this turn, this creature gets \+2\/\+0 and gains trample until end of turn\.?$/i, // (becameBlocked)
  TIDEWALKER: /^(?:tidewalker|this creature)'s power and toughness are each equal to the number of time counters on it\.?$/i, // (staticExtra)
  SHAPE_STEALER: /^whenever this creature blocks or becomes blocked by a creature, this creature's base power and toughness become equal to that creature's power and toughness until end of turn\.?$/i, // (becameBlocked)
  ANIMATE_ARTIFACT: /^as long as enchanted artifact isn't a creature, it's an artifact creature with power and toughness each equal to its mana value\.?$/i, // (refreshGrants: becomes)
  GENJU_RETURN: /^when enchanted island is put into a graveyard, you may return this card from your graveyard to your hand\.?$/i, // Genju of the Falls (cardMoved)
  SEA_LEGS: /^enchanted creature gets \+0\/\+(\d+) as long as it's a pirate\. otherwise, it gets -(\d+)\/-0\.?$/i, // (refreshGrants: boosts)
  // Blue cards, batch 10, chunk 2
  MARIT_LAGE: /^red creatures don't untap during their controllers' untap steps\.?$/i, // Wrath of Marit Lage (refreshGrants: skipUntap)
  PSYCHIC_VENOM: /^whenever enchanted land (?:becomes tapped|attacks), this aura deals (\d+) damage to that land's controller\.?$/i, // (nearPhase: a tapped land at its controller's end step)
  ENTRANCER: /^whenever this creature becomes blocked by a creature, gain control of that creature at end of combat\.?$/i, // Tolarian Entrancer (becameBlocked: at once)
  EXPEDITION_LOOKOUT: /^as long as an opponent has (\w+) or more cards in their graveyard, this creature can attack as though it didn't have defender and it can't be blocked\.?$/i, // Expedition Lookout (staticExtra)
  PEDANTIC: /^whenever a land card is put into your graveyard from your library, you may pay \{1\}\. if you do, draw a card\.?$/i, // Pedantic Learning (milled: paid when it can be)
  SO_TINY: /^enchanted creature gets -(\d+)\/-0\. it gets -(\d+)\/-0 instead as long as its controller has (\w+) or more cards in their graveyard\.?$/i, // So Tiny (refreshGrants: boosts)
  CHAMELEON: /^(?:chameleon spirit|this creature)'s power and toughness are each equal to the number of permanents of the chosen color your opponents control\.?$/i, // (staticExtra)
  SKILL_BORROWER: /^as long as the top card of your library is an artifact or creature card, this creature has all activated abilities of that card\.?$/i, // (not applied)
  MAYBE_EVIDENCE: /^as an additional cost to cast this spell, you may collect evidence (\d+)\.?$/i, // Crimestopper Sprite (never collected)
  MANTA_RAY: /^this creature can't be blocked except by blue creatures\.?$/i, // (staticExtra: unblockable while the opponent has no blue creature)
  TERRAIN_CHOOSE: /^as this aura enters, choose a basic land type\.?$/i, // Phantasmal Terrain (not applied)
  TERRAIN_TYPE: /^enchanted land is the chosen type\.?$/i, // (not applied)
  SONG_STUPEFY: /^(?:fathomless descent\s*[—-]\s*)?enchanted permanent gets -x\/-0, where x is the number of permanent cards in your graveyard\.?$/i, // Song of Stupefaction (refreshGrants: boosts)
  SABOTAGE: /^whenever one or more creatures attack you, those creatures get -(\d+)\/-0 until end of turn\.?$/i, // Sabotage Strategist (nearAttack)
  PROJEKTOR_LOOT: /^whenever this creature or another detective you control enters and whenever a detective you control is turned face up, you may draw a card\. if you do, discard a card\.?$/i, // Projektor Inspector (nearEnters; face up not kept)
  MYSTIC_DECREE: /^all creatures lose flying and islandwalk\.?$/i, // (not applied)
  TEAMWORK: /^teamwork \d+$/i, // Quantum Reduction (never cast with teamwork)
  TEAMWORK_FLASH: /^you may cast this spell as though it had flash if it's cast using teamwork\.?$/i,
  STUPEFY_TOUCH: /^enchanted creature's activated abilities can't be activated\.?$/i, // Stupefying Touch (attachBonus: noAbilities)
  SURGE_AURA: /^surge (?:\{[^}]+\})+$/i, // Containment Membrane (cast at its full cost)
  // Blue cards, batch 10, chunk 1
  RAY_FROST_LOSE: /^as long as enchanted creature is red, it loses all abilities\.?$/i, // Ray of Frost (not applied)
  SLOW_MOTION: /^at the beginning of the upkeep of enchanted creature's controller, that player sacrifices that creature unless they pay \{(\d+)\}\.?$/i, // (nearPhase)
  SHIMMER_CHOOSE: /^as this enchantment enters, choose a land type\.?$/i, // Shimmer (not applied)
  SHIMMER_PHASING: /^each land of the chosen type has phasing\.?$/i, // (not applied)
  SOULCIPHER: /^whenever a creature card is put into your graveyard from anywhere, remove an omen counter from this artifact\. then if it has no omen counters on it, transform it\.?$/i, // Soulcipher Board (cardMoved)
  AETHER_STORM: /^creature spells can't be cast\.?$/i, // Aether Storm (oppMayCast: Opp's creature spells)
  TORTOISE: /^this creature gets \+(\d+)\/\+(\d+) as long as it's untapped\.?$/i, // Giant Tortoise (staticExtra)
  MASTERPIECE: /^this creature gets -1\/-1 for each card in your hand\.?$/i, // Geralf's Masterpiece (staticExtra)
  AURA_FLASH: /^you may cast aura spells with enchant creature as though they had flash\.?$/i, // Rootwater Shaman (timing isn't kept)
  SNOWMELT: /^during your turn, this creature has base power and toughness (\d+)\/(\d+)\.?$/i, // Snowmelt Stag (staticExtra)
  JOKUL_ISLAND: /^whenever you play an island, you may untap this creature\.?$/i, // Jokulmorder (cardMoved)
  EVERY_TYPE: /^(?:this creature|mistform ultimus) is every creature type\s*\.?$/i, // (game.js: changeling)
  STUNNING_HOLD: /^as long as enchanted creature isn't legendary, it doesn't untap during its controller's untap step\.?$/i, // Stunning Strike (its enters row: frozenBy)
  CANAL_COURIER: /^whenever this creature and another creature attack different players, this creature can't be blocked this combat\.?$/i, // (one opponent: never)
  ICE_CAGE: /^when enchanted creature becomes the target of a spell(?: or ability)?, (?:destroy|sacrifice) this aura\.?$/i, // Spectral Prison too // Illusionary Armor too // (spellTargeted: spells)
  GRIMOIRE_LOOK: /^you may look at cards exiled with this creature\.?$/i, // Grimoire Thief (they show in the opponent's exile)
  PTERON: /^this creature enters with your choice of a flying counter or a hexproof counter on it\.?$/i, // Wingfold Pteron (nearEnters: flying)
  GIGASTORM: /^this spell costs \{3\} less to cast if you've cast another spell this turn\.?$/i, // Gigastorm Titan (selfDiscount)
  SKAAB_EXILE: /^as an additional cost to cast this spell, exile (two|three) creature cards from your graveyard\.?$/i, // Skaab Goliath (spellCast exiles them)
  // Blue cards, batch 9, chunk 3
  ATTACK_IF_ISLAND: /^this creature can't attack unless defending player controls (an island|a snow land|an enchantment or an enchanted permanent|a blue permanent)\.?$/i, // Whimwader too // Ronom Serpent, Godhunter Octopus too // Sealock Monster (staticExtra)
  BACKFIRE: /^whenever enchanted creature deals damage to you, this aura deals that much damage to that creature's controller\.?$/i, // (nearHits: combat damage)
  RESCUER_ENTERS: /^as this creature enters, you may return a nonland permanent you control to its owner's hand\. if you do, this creature enters with a \+1\/\+1 counter on it\.?$/i, // Rescuer Sphinx (nearEnters: one with an enters ability)
  HESITATION: /^when a player casts a spell, sacrifice this enchantment and counter that spell\.?$/i, // (not applied)
  VEILING_ODDITY: /^when the last time counter is removed from this card while it's exiled, creatures can't be blocked this turn\.?$/i, // (not applied)
  WELL_LAID: /^prevent all damage that would be dealt to a creature by another creature if they share a color\.?$/i, // (not applied)
  SWINDLER: /^whenever an opponent casts a spell from their hand, you may reveal the top card of your library\. if it shares a card type with that spell, counter that spell and that opponent may cast the revealed card without paying its mana cost\.?$/i, // Swindler's Scheme (not applied)
  APATHY_UPKEEP: /^at the beginning of the upkeep of enchanted creature's controller, that player may discard a card at random\. if the player does, untap that creature\.?$/i, // Apathy (not applied: never discards)
  VOLRATH_SHAPE: /^as long as the top card of your graveyard is a creature card, this creature has the full text of that card and has the text "\{2\}: discard a card\."\.?$/i, // (not applied)
  BURDEN_PROOF: /^enchanted creature gets \+(\d+)\/\+(\d+) as long as it's a detective you control\. otherwise, it has base power and toughness (\d+)\/(\d+) and can't block detectives\.?$/i, // Burden of Proof (staticExtra)
  MANA_CHAINS: /^enchanted creature has "cumulative upkeep \{1\}\."\.?$/i, // (nearPhase: paid when it can be, else sacrificed)
  DREAM_LEASH: /^you can't choose an untapped permanent as this spell's target as you cast it\.?$/i, // (not applied)
  // Blue cards, batch 9, chunk 2
  VAPOR_WALL: /^prevent all damage that would be dealt to this creature by creatures it's blocking\.?$/i, // Wall of Vapor (staticExtra: while blocking)
  LANCER_COST: /^as an additional cost to cast this spell, exile a creature card from your graveyard\.?$/i, // Cobbled Lancer (spellCast)
  LEECHCRAFT: /^if this creature would untap during your untap step, remove a \+1\/\+1 counter from it instead\. if you do, untap it\.?$/i, // Bewitching Leechcraft (nearPhase)
  ONE_WITH_STARS: /^enchanted permanent is an enchantment and loses all other card types\.?$/i, // One with the Stars (not applied)
  ALIRIOS_UNTAP: /^(?:alirios|this creature) doesn't untap during your untap step if you control a reflection\.?$/i, // (refreshGrants)
  TRAXOS_DISCOUNT: /^this spell costs \{(\d+)\} less to cast if you've cast a noncreature spell this turn\.?$/i, // Traxos, Academy Guardian (selfDiscount)
  SUNKEN_HOPE: /^at the beginning of each player's upkeep, that player returns a creature they control to its owner's hand\.?$/i, // (nearPhase)
  ANGEL_AFTER_SPELL: /^cast this spell only if you've cast another spell this turn\.?$/i, // Illusory Angel (not applied)
  // Blue cards, batch 9, chunk 1
  CONVERSION_MINUS: /^enchanted creature gets -x\/-0, where x is the number of cards in its controller's graveyard\.?$/i, // Disturbing Conversion (staticExtra)
  COUNCILLORS: /^this creature gets \+(\d+)\/\+0 for each graveyard with seven or more cards in it\.?$/i, // Master's Councillors (staticExtra)
  ATTACK_IF_POISONED: /^this creature can't attack unless defending player is poisoned\.?$/i, // Chained Throatseeker (staticExtra)
  HEIR_BLOCKED: /^whenever this creature becomes blocked, (?:you may )?draw three cards\.?$/i, // Saprazzan Heir (becameBlocked)
  FERNY_BLOCKED: /^whenever (?:bill ferny|this creature) becomes blocked, choose one\s*[—-]?$/i, // Bill Ferny (becameBlocked: a Treasure)
  CREATURE_DISCOUNT_IF: /^this spell costs \{(\d+)\} less to cast if you control an? (\w+)\.?$/i, // Academy Journeymage (selfDiscount: creature spells)
  GALVANIC_PAIR: /^as long as this creature is paired with another creature, each of those creatures has "\{2\}\{u\}: untap this creature\."\.?$/i, // Galvanic Alchemist (not applied)
  BIOLUME_SAC: /^when you sacrifice this creature, return it to the battlefield transformed under its owner's control at the beginning of the next end step\.?$/i, // Biolume Egg (sacrificed; nearPhase)
  AWAKENED_BASE: /^as long as enchanted permanent is a creature, it has base power and toughness (\d+)\/(\d+)\.?$/i, // Awakened Awareness (staticExtra)
  ALONE_UNBLOCKABLE_AURA: /^enchanted creature can't be blocked as long as it's attacking alone\.?$/i, // Gutter Shortcut (staticExtra)
  SIREN_END: /^at the beginning of the next end step, destroy all non-wall creatures that player controls that didn't attack this turn\. ignore this effect for each creature the player didn't control continuously since the beginning of the turn\.?$/i, // Siren's Call (nearPhase)
  JUSTICE_BOUNCED: /^whenever another nonland permanent you control is returned to its owner's hand, put a \+1\/\+1 counter on (?:justice|this creature)\.?$/i, // (graveWatch: to hand)
  // Blue cards, batch 8, chunk 3
  RED_WARD: /^this creature can't be the target of red spells or abilities from red sources\.?$/i, // Suq'Ata Firewalker (not applied)
  MUTATION_MINUS: /^enchanted creature gets -x\/-0, where x is the number of cards in your graveyard\.?$/i, // Spontaneous Mutation (staticExtra)
  ATTACK_UNLESS_ISLANDS: /^this creature can't attack unless there are (\w+) or more islands on the battlefield\.?$/i, // Harbor Serpent (staticExtra)
  HAND_PLUS: /^your maximum hand size is increased by (\w+)\.?$/i, // Trusted Advisor (not applied: no hand limit for you here)
  LIFETAP: /^whenever a forest an opponent controls becomes tapped, you gain 1 life\.?$/i, // (nearPhase: their tapped Forests at their end step)
  ZENDIKON: /^enchanted land is an? (\d+)\/(\d+) (?:white|blue|black|red|green) (\w+) creature with ([a-z ]+)\. it's still a land\.?$/i, // Wind Zendikon (refreshGrants)
  ZENDIKON_DIES: /^when enchanted land dies, return that card to its owner's hand\.?$/i, // (not applied)
  RAID_COUNTER: /^this creature enters with a \+1\/\+1 counter on it if you attacked this turn\.?$/i, // Storm Fleet Aerialist (nearEnters)
  DRAGON_WINGS: /^when a creature with mana value 6 or greater enters, you may return this card from your graveyard to the battlefield attached to that creature\.?$/i, // (not applied)
  EMBARGO: /^nonland permanents don't untap during their controllers' untap steps\.?$/i, // (nearPhase: skipUntap at each end step)
  FADING: /^fading (\d+)$/i, // Parallax Tide (nearEnters: fade counters; nearPhase: one off each upkeep, else sacrificed)
  LEGATE_FREE: /^if an opponent controls a mountain and you control an island, you may cast this spell without paying its mana cost\.?$/i, // Saprazzan Legate (costChoices)
  NO_ISLANDS_SAC: /^when you control no (islands|swamps|snow lands|lands), sacrifice this creature\.?$/i, // Ronom Serpent, Serendib Djinn, Bog Serpent, Barbarian Outcast too // Seasinger (refreshGrants)
  LUNAR_FORCE: /^when an opponent casts a spell, sacrifice this enchantment and counter that spell\.?$/i, // (not applied)
  LAND_EQUILIBRIUM: /^if an opponent who controls at least as many lands as you do would put a land onto the battlefield, that player instead puts that land onto the battlefield then sacrifices a land of their choice\.?$/i, // (not applied)
  // Blue cards, batch 8, chunk 2
  SLIVER_PING: /^all sliver creatures have "\{t\}: this creature deals 2 damage to any target and 3 damage to itself\."\.?$/i, // Psionic Sliver (not applied)
  AURA_SWAP: /^aura swap (?:\{[^}]+\})+$/i, // Arcanum Wings (not applied)
  WARCHIEF_DISCOUNT: /^creature spells you cast that share a creature type with this creature cost \{(\d+)\} less to cast\.?$/i, // Mistform Warchief (selfDiscount)
  BELLTOWER: /^whenever a source deals damage to this creature, that source's controller mills that many cards\.?$/i, // Belltower Sphinx (hitCreature: the source's power)
  ERASURE_BAN: /^your opponents can't cast spells with the same name as the exiled card\.?$/i, // Ashiok's Erasure (oppMayCast)
  BARGAIN_KW: /^bargain$/i, // Tenacious Tomeseeker (never bargained)
  SILUMGAR_EXPLOIT: /^when this creature exploits a creature, counter target creature spell\.?$/i, // Silumgar Sorcerer (not applied: exploit happens as it enters)
  SWIRL_MISTS: /^all instances of color words in the text of spells and permanents are changed to the chosen color word\.?$/i, // (not applied)
  VEXING_UPKEEP: /^cumulative upkeep\s*[—-]\s*discard a card\.?$/i, // Vexing Sphinx (nearPhase: discards, else sacrificed)
  VORTEX_CAST: /^when you cast this spell, counter it unless you sacrifice a land\.?$/i, // Mana Vortex (spellCast)
  VORTEX_NO_LANDS: /^when there are no lands on the battlefield, sacrifice this enchantment\.?$/i, // (refreshGrants)
  RAYNE: /^whenever you or a permanent you control becomes the target of a spell or ability an opponent controls, you may draw a card\. you may draw an additional card if (?:rayne|this creature) is enchanted\.?$/i, // (spellTargeted: spells)
  DOCTOR_CAST: /^whenever you cast a doctor spell or creature spell with doctor's companion, draw a card\.?$/i, // Rose Noble (spellCast)
  // Blue cards, batch 8, chunk 1
  SHIFTING_SKY: /^all nonland permanents are the chosen color\.?$/i, // (not applied)
  REWRITE_TAPPED: /^whenever one or more creatures you control become tapped, draw a card, then discard a card and put a plan counter on this enchantment\.?$/i, // Rewrite History (nearAttack: as they attack)
  ATTACK_UNLESS_GRAVE: /^this creature can't attack unless there are (\w+) or more cards in your graveyard\.?$/i, // River Serpent (staticExtra)
  WATERBEND_COST: /^as an additional cost to cast this spell, waterbend \{(\d+)\}\.?$/i, // Benevolent River Spirit (not applied: no extra cost)
  GRAFTED_COST: /^as an additional cost to cast this spell, sacrifice a creature\.?$/i, // Grafted Identity (spellCast: your least valuable)
  BLEB_UP: /^whenever this creature or another permanent is turned face up, (?:you may )?(.+?)\.?$/i, // Unblinking Bleb (plainLine: yours)
  SLEUTH_CLUE: /^when you sacrifice a clue, transform this creature\.?$/i, // Daring Sleuth (sacrificed)
  SHARED_TAP: /^as an additional cost to cast this spell, tap four untapped creatures you control\.?$/i, // Shared Discovery (spellCast)
  COWARDICE: /^whenever a creature becomes the target of a spell or ability, return that creature to its owner's hand\.?$/i, // (spellTargeted: spells)
  TOWASHI: /^whenever a permanent you control transforms or a permanent you control enters transformed, you may draw a card\. do this only once each turn\.?$/i, // Corruption of Towashi (transformNow)
  ROOST: /^when this enchantment enters and whenever you cast a spell from your graveyard, create a 1\/1 blue bird creature token with flying and "this token can block only creatures with flying\."\.?$/i, // Ominous Roost (nearEnters, spellCast)
  FAERIE_FLASH: /^you may cast this spell as though it had flash if you control a faerie\.?$/i, // Illusion Spinners (not applied)
  SNOW_DEVIL: /^enchanted creature has first strike as long as it's blocking and you control a snow land\.?$/i, // (staticExtra)
  // Blue cards, batch 7, chunk 3
  FLOODGATE_FLYING: /^when this creature has flying, sacrifice it\.?$/i, // Floodgate (refreshGrants)
  ALHAMMARRET_NAME: /^as alhammarret enters, each opponent reveals their hand\. you choose the name of a nonland card revealed this way\.?$/i, // (nearEnters: their costliest; oppMayCast)
  ALHAMMARRET_BAN: /^your opponents can't cast spells with the chosen name ?\.?$/i, // (oppMayCast: Opp's only)
  STORMWING: /^this spell costs \{2\}\{u\} less to cast if you've cast an instant or sorcery spell this turn\.?$/i, // Stormwing Entity (selfDiscount)
  VOLUTE: /^whenever you cast a sorcery spell, copy the enchanted instant card\. you may cast the copy without paying its mana cost\. if you do, exile the enchanted card and attach this aura to another instant card in a graveyard\.?$/i, // Spellweaver Volute (not applied)
  QUEST_GRAVE: /^whenever a card is put into your graveyard from anywhere, you may put a quest counter on this enchantment\.?$/i, // Quest for Ancient Secrets (graveWatch)
  REALMWRIGHT_CHOOSE: /^as this creature enters, choose a basic land type\.?$/i, // Realmwright (not applied)
  REALMWRIGHT_TYPES: /^lands you control are the chosen type in addition to their other types\.?$/i, // (not applied)
  FUTURIST_TAPPED: /^as long as this creature is tapped, it's an? [\w ]+? with base power and toughness (\d+)\/(\d+) and can't be blocked\.?$/i, // Futurist Operative (staticExtra)
  AWESOME_PRESENCE: /^enchanted creature can't be blocked unless defending player pays \{\d+\} for each creature they control that's blocking it\.?$/i, // (staticExtra: read as unblockable)
  MINDLOCK: /^players can't search libraries\.?$/i, // Mindlock Orb (not applied)
  // Blue cards, batch 7, chunk 2
  CHARISMA: /^whenever enchanted creature deals damage to a creature, gain control of the other creature for as long as this aura remains on the battlefield\.?$/i, // (not applied)
  RISING_WATERS: /^lands don't untap during their controllers' untap steps\.?$/i, // Rising Waters (nearPhase: each player untaps one at upkeep)
  DREAM_TIDES: /^creatures don't untap during their controllers' untap steps\.?$/i, // Dream Tides (nearPhase: {2} each for nongreen ones at upkeep, paid when it can be)
  NAMOR_FLYING: /^each other (\w+) you control with a \+1\/\+1 counter on it has (\w+)\.?$/i, // Namor, Scourge of the Seas (staticExtra)
  MEISHIN: /^all creatures get -x\/-0, where x is the number of cards in your hand\.?$/i, // Meishin (staticExtra)
  SOUL_BARRIER: /^whenever an opponent casts a creature spell, this enchantment deals (\d+) damage to that player unless they pay \{(\d+)\}\.?$/i, // (spellCast: paid when it can be)
  TOMORROW_DRAW: /^if you would draw a card, look at the top three cards of your library instead\. put one of those cards into your hand and the rest on the bottom of your library in any order\.?$/i, // Tomorrow (drawInstead: the costliest)
  ISU_TOP: /^you may play snow lands and cast snow spells from the top of your library\.?$/i, // Isu (not applied)
  UNBLOCKED_DO: /^whenever this creature attacks and isn't blocked, (?!you may sacrifice|defending player loses|it gets)(.+?)\.?$/i, // Eternal of Harsh Truths (nearAttack: as it attacks)
  ORYSA_DISCOUNT: /^this spell costs \{(\d+)\} less to cast if creatures you control have total toughness (\d+) or greater\.?$/i, // (selfDiscount)
  LIBRARY_GROW: /^whenever one or more cards are put into a library from anywhere, put a \+1\/\+1 counter on this creature\.?$/i, // Dutiful Knowledge Seeker (graveWatch)
  CASE_SOLVE_CONTROL: /^you control (\w+) or more (\w+)\.?$/i, // a Case's "To solve — You control three or more artifacts." (nearPhase checks it)
  CRIME_SURVEIL: /^whenever you commit a crime, surveil (\d+)\. this ability triggers only once each turn\.?$/i, // Marauding Sphinx (spellTargeted's crimes)
  CONUNDRUM_SKIP: /^if you would draw a card while your library has no cards in it, skip that draw instead\.?$/i, // Living Conundrum (drawInstead)
  CONUNDRUM_BIG: /^as long as there are no cards in your library, this creature has base power and toughness (\d+)\/(\d+) and has ([a-z ,]+)\.?$/i, // (staticExtra)
  TEO_ATTACK: /^whenever one or more creatures you control with flying attack, draw a card, then discard a card\. when you discard a nonland card this way, put a \+1\/\+1 counter on target creature you control\.?$/i, // Teo (nearAttack)
  EXHAUST_DRAW: /^whenever you activate an exhaust ability, draw a card\.?$/i, // Rangers' Refueler (its own exhaust here)
  CHOOSE_NAME: /^as this enchantment enters, choose a card name\.?$/i, // Declaration of Naught (not applied: it counters any spell)
  ZOETIC: /^enchanted artifact is an? (?:(\w+) )?creature with base power and toughness (\d+)\/(\d+) in addition to its other types\.?$/i, // Zoetic Glyph (refreshGrants)
  MAGEMARK: /^creatures you control that are enchanted get \+(\d+)\/\+(\d+) and can't be blocked except by creatures with defender\.?$/i, // Infiltrator's Magemark (staticExtra: read as unblockable)
  MANA_MAZE: /^players can't cast spells that share a color with the spell most recently cast this turn\.?$/i, // (not applied)
  // Blue cards, batch 7, chunk 1
  NASSARI_GROW: /^whenever you cast a spell from exile, put a \+1\/\+1 counter on (?:nassari|this creature)\.?$/i, // (spellCast)
  PHANTASMAL_TARGETED: /^when this creature becomes the target of a spell or ability, sacrifice it\.?$/i, // Phantasmal Dreadmaw, Shieldback (spellTargeted: spells only)
  PENDRELL: /^all creatures have "at the beginning of your upkeep, sacrifice this creature unless you pay \{1\}\."\.?$/i, // Pendrell Mists (nearPhase: paid when it can be)
  NIMRODEL: /^whenever you scry, this creature gets \+1\/\+0 until end of turn and can't be blocked this turn\. this ability triggers only once each turn\.?$/i, // Nimrodel Watcher (applyScry)
  // Blue cards, batch 6, chunk 3
  CAST_THROUGH_TIME: /^instant and sorcery spells you control have rebound\.?$/i, // (spellCast: cast from your hand, they rebound)
  THALAKOS: /^whenever this creature attacks and isn't blocked, you may sacrifice it\. if you do, gain control of target creature\.?$/i, // Thalakos Deceiver (nearAttack: as it attacks; shadow keeps it unblocked)
  WAY_CRYOMANCER: /^planeswalkers you control have "\[[−-]3\]: when you next cast an instant or sorcery spell this turn, copy that spell\. you may choose new targets for the copy\."\.?$/i, // Way of the Cryomancer (not applied)
  VISION_FREE: /^once during each of your turns, you may cast a noncreature or robot spell from your hand without paying its mana cost\.?$/i, // Vision (costChoices; app.js)
  MANGLER: /^during turns other than yours, this vehicle is an artifact creature\.?$/i, // Midnight Mangler (refreshGrants)
  DANCE_TOKEN_LEAVES: /^when the token leaves the battlefield, sacrifice this enchantment\.?$/i, // Dance of Many (refreshGrants)
  WAKE_THRASHER: /^whenever a permanent you control becomes untapped, this creature gets \+1\/\+1 until end of turn\.?$/i, // (nearPhase: at your upkeep, once per land you control)
  DEMILICH_DISCOUNT: /^this spell costs \{u\} less to cast for each instant and sorcery spell you've cast this turn\.?$/i, // (selfDiscount)
  DEMILICH_GRAVE: /^you may cast this card from your graveyard by exiling four instant and\/or sorcery cards from your graveyard in addition to paying its other costs\.?$/i, // (not applied)
  // Blue cards, batch 6, chunk 2
  SERPENT_FLASH: /^if there are three or more lesson cards in your graveyard, you may cast this spell as though it had flash\.?$/i, // Serpent of the Pass (not applied)
  SERPENT_DISCOUNT: /^this spell costs \{1\} less to cast for each noncreature, nonland card in your graveyard\.?$/i, // (selfDiscount)
  EMISSARY_HIT: /^whenever this creature or enchanted creature deals combat damage to a player, (.+?)\.?$/i, // Thassa's Emissary (nearHits: it, or what it's bestowed on)
  THWART: /^you may return three islands you control to their owner's hand rather than pay this spell's mana cost\.?$/i, // (costChoices; app.js returns them)
  COSI: /^whenever an opponent shuffles their library, you may put a \+1\/\+1 counter on this creature\.?$/i, // Cosi's Trickster (shuffled, from game.js's shuffle)
  LLAWAN_BAN: /^your opponents can't cast blue creature spells\.?$/i, // Llawan (oppMayCast: Opp's; yours aren't stopped by Opp's)
  FBLTHP_HIT: /^when one or more of your opponents are dealt combat damage during your turn, draw two cards\. if your library has no cards in it, you win the game\. fblthp's owner shuffles him into their library\.?$/i, // Fblthp, Impossibly Lost (nearHits)
  ESCAPE_PROTOCOL: /^whenever you cycle a card, you may pay \{1\}\. when you do, exile target artifact or creature you control, then return it to the battlefield under its owner's control\.?$/i, // (cycled)
  OPPRESSOR_CHOOSE: /^as this creature enters, an opponent chooses a creature type\.?$/i, // Callous Oppressor (not applied: any creature can be taken)
  BEHOLD_OR_PAY: /^as an additional cost to cast this spell, behold an? \w+ or pay \{\d+\}\.?$/i, // Silvergill Mentor (not applied: read as beheld)
  CHAMPIONS_BEHOLD: /^as an additional cost to cast this spell, behold an? (\w+) and exile it\.?$/i, // Champions of the Shoal (spellCast: one from your hand, else the battlefield)
  ERTAI_DELAY: /^at the beginning of each of that player's upkeeps, if that card is exiled, remove a delay counter from it\. if the card has no delay counters on it, the player puts it onto the stack as a copy of the original spell\.?$/i, // Ertai's Meddling (read as suspend's time counters)
  // Blue cards, batch 6, chunk 1
  IMPERIOUS_PAIR: /^as long as (?:imperious mindbreaker|this creature) is paired with another creature, each of those creatures has "whenever this creature attacks, each opponent mills cards equal to its toughness\."\.?"?$/i, // Imperious Mindbreaker (nearAttack)
  SNITCHES: /^players play with the top card of their libraries revealed\.?$/i, // Wizened Snitches (not applied: nothing hidden changes for the bot)
  ISOLATION_COST: /^as an additional cost to cast this spell, return a permanent you control to its owner's hand\.?$/i, // Fear of Isolation (spellCast)
  ENERGY_FLUX: /^all artifacts have "at the beginning of your upkeep, sacrifice this artifact unless you pay \{2\}\."\.?$/i, // (nearPhase: paid when it can be)
  CRYOSHATTER: /^when enchanted creature becomes tapped or is dealt damage, destroy it\.?$/i, // (refreshGrants: seen tapped or damaged)
  CLOAK_CHOOSE: /^as this aura enters, choose a land type\.?$/i, // Traveler's Cloak (staticExtra picks the type)
  CLOAK_WALK: /^enchanted creature has landwalk of the chosen type\.?$/i, // (staticExtra: the basic type the opponent has most of)
  MURKTIDE_ENTERS: /^this creature enters with a \+1\/\+1 counter on it for each instant and sorcery card exiled with it\.?$/i, // Murktide Regent (nearEnters: the delved cards)
  MURKTIDE_GROW: /^whenever an instant or sorcery card leaves your graveyard, put a \+1\/\+1 counter on this creature\.?$/i, // (graveWatch)
  VORTEX_UPKEEP: /^cumulative upkeep\s*[—-]\s*draw a card\.?$/i, // Psychic Vortex (nearPhase: always paid)
  NARCOMOEBA: /^when this card is put into your graveyard from your library, you may put it onto the battlefield\.?$/i, // (graveWatch)
  // Blue cards, batch 5, chunk 3
  KRAKEN_STRAITS: /^creatures with power less than the number of islands you control can't block this creature\.?$/i, // Kraken of the Straits (staticExtra: unblockable while no untapped blocker is strong enough)
  BOLAS_LEGEND: /^enchanted permanent is legendary\.?$/i, // In Bolas's Clutches (not applied)
  LEYLINE_LEGEND: /^all nonland permanents are legendary\.?$/i, // Leyline of Singularity (not applied)
  WEFTWALKING: /^the first spell each player casts during each of their turns may be cast without paying its mana cost\.?$/i, // (not applied)
  MIND_SCULPTOR: /^whenever you activate a loyalty ability, if you removed two or more loyalty counters to activate it, draw a card\.?$/i, // Way of the Mind Sculptor (loyaltyPaid, from app.js)
  THAUMATURGE: /^each instant and sorcery spell you cast costs \{1\} less to cast for each creature it targets\.?$/i, // Battlefield Thaumaturge (selfDiscount: "target creature"s in its text)
  BLOSSOMBIND: /^enchanted creature can't become untapped and can't have counters put on it\.?$/i, // (refreshGrants: frozenBy; counters still go on)
  FROZEN_ICE: /^enchanted (?:creature|permanent) loses all abilities and (?:can't become untapped|doesn't untap during its controller's untap step)\.?$/i, // (Flood the Engine, Stop Cold too) // Frozen in Ice (refreshGrants: frozenBy, no abilities)
  SLEEP_MAGIC_HIT: /^when enchanted creature is dealt damage, sacrifice this aura\.?$/i, // Sleep Magic (refreshGrants)
  ENERGY_FIELD: /^prevent all damage that would be dealt to you by sources you don't control\.?$/i, // (refreshGrants: combat damage, as a fog each turn)
  ENERGY_FIELD_SAC: /^when a card is put into your graveyard from anywhere, sacrifice this enchantment\.?$/i, // Energy Field (graveWatch)
  WAN_LIBRARY: /^whenever one or more cards are put into a library from anywhere, create two 1\/1 colorless spirit creature tokens with "this token can't block or be blocked by non-spirit creatures\."\.?$/i, // Wan Shi Tong (graveWatch marks it; refreshGrants makes them)
  EXPLOITS_WHEN: /^when this creature exploits a creature, (?!counter target)(.+)$/i, // Repository Skaab, Profaner of the Dead (nearEnters: a token or a cheap creature is exploited)
  PARALLEL_DRAW: /^if you would draw a card, you may instead put the top card of the pile you exiled into your hand\.?$/i, // Parallel Thoughts (drawInstead)
  XENOGRAFT: /^each creature you control is the chosen type in addition to its other types\.?$/i, // (refreshGrants)
  SURGERY: /^whenever an opponent shuffles their library, you may look at the top two cards of that library\. you may exile one of those cards\. then put the rest on top of that library in any order\.?$/i, // Psychic Surgery (not applied)
  MARCH_MACHINES: /^each noncreature artifact is an artifact creature with power and toughness each equal to its mana value\.?$/i, // (refreshGrants)
  PHASING: /^phasing$/i, // (not applied: it never phases out on its own)
  ALTERATION_CHOOSE: /^as this aura enters, choose a creature\.?$/i, // Metamorphic Alteration (refreshGrants)
  ALTERATION_COPY: /^enchanted creature is a copy of the chosen creature\.?$/i, // (refreshGrants: yours copies the best creature, theirs the weakest)
  // Blue cards, batch 5, chunk 2
  QUEEN_ICE: /^whenever this creature deals combat damage to a creature, tap that creature\. (?:it|that creature) doesn't untap during its controller's next untap step\.?$/i, // Queen of Ice (hitCreature)
  CHRONIC_FLOOD: /^whenever enchanted land (?:becomes tapped|attacks), its controller mills three cards\.?$/i, // Chronic Flooding (nearPhase: tapped at its controller's end step)
  TRITON_PROWESS: /^as long as this permanent is a creature, it has prowess\.?$/i, // Triton Wavebreaker (staticExtra)
  UNRAVELER: /^you may collect evidence (\w+) rather than pay the mana cost for spells you cast\.?$/i, // Conspiracy Unraveler (not applied)
  SADDLE: /^saddle \d+\.?$/i, // (not applied: never saddled)
  EAGLES_DISCOUNT: /^this spell costs \{x\} less to cast, where x is the total power of creatures you control with flying\.?$/i, // The Lord of the Eagles (selfDiscount)
  QUANAR_NEVER: /^mischievous quanar never turns itself face down\.?$/i, // (plainLine rewrites its face-down ability; not used)
  STASIS_FIELD: /^enchanted creature has base power and toughness 0\/2, has defender, and loses all other abilities\.?$/i, // Stasis Field (refreshGrants' plain auras)
  THOUGHT_EATER: /^your maximum hand size is reduced by (two|three|four)\.?$/i, // Thought Nibbler: two // (Thought Devourer: four) // (Opp's end-of-turn discard)
  SUGAR_COAT: /^enchanted permanent is a colorless food artifact with "\{2\}, \{t\}, sacrifice this artifact: you gain 3 life" and loses all other card types and abilities\.?$/i, // (refreshGrants: notCreature, no abilities; the Food ability isn't given)
  // Blue cards, batch 5, chunk 1
  BLADE_SOULS: /^whenever this equipment becomes attached to a creature, for as long as this equipment remains attached to it, you may have that creature become a copy of another target creature you control\.?$/i, // Blade of Shared Souls (refreshGrants: your best other creature)
  OVERBURDEN: /^whenever a player puts a nontoken creature onto the battlefield, that player returns a land they control to its owner's hand\.?$/i, // (nearEnters)
  URZA_DISCARD: /^whenever you discard one or more artifact cards, create a tapped powerstone token\. this ability triggers only once each turn\.?$/i, // Urza, Powerstone Prodigy (discardWatch)
  ICEWROUGHT_TAP: /^whenever you tap an untapped creature an opponent controls, this creature gets \+2\/\+1 until end of turn\.?$/i, // Icewrought Sentry (only its own attack trigger's tap)
  MYSTIC_REDACTION: /^whenever you discard a card, each opponent mills two cards\.?$/i, // (discardWatch)
  CURSE_TOME: /^at the beginning of enchanted player's upkeep, that player mills two cards\.?$/i, // Curse of the Bloody Tome (nearPhase)
  LASH_UNPAID: /^when a player doesn't pay this enchantment's cumulative upkeep, that player exiles all cards from their library\.?$/i, // Thought Lash (its upkeep is always paid)
  SCUTTLE_CRABS: /^crabs you control get \+1\/\+1 as long as there are four or more card types among cards in your graveyard\.?$/i, // Scuttletide (staticExtra)
  FORETELL_CHEAP: /^foretelling cards from your hand costs \{1\} less and can be done on any player's turn\.?$/i, // Cosmos Charger (not applied)
  FONT_MAGIC: /^instant and sorcery spells you cast cost \{1\} less to cast for each time you've cast a commander from the command zone this game\.?$/i, // Font of Magic (selfDiscount)
  DOC_OCK_BASE: /^as long as there are (\w+) or more cards in your graveyard, .+? has base power and toughness (\d+)\/(\d+)\.?$/i, // Doc Ock (staticExtra)
  CHANCELLOR_SPIRES: /^you may reveal this card from your opening hand\. if you do, at the beginning of the first upkeep, each opponent mills seven cards\.?$/i, // (nearPhase: the game's first upkeep it sees)
  MYOJIN_ENTERS: /^.+? enters with a divinity counter on it if you cast it from your hand\.?$/i, // (nearEnters)
  MYOJIN_INDESTRUCTIBLE: /^.+? has indestructible as long as it has a divinity counter on it\.?$/i, // (staticExtra)
  ICE_SNOW: /^permanents with ice counters on them are snow\.?$/i, // Rimefeather Owl (refreshGrants)
  EDDY_TAPPED: /^this creature enters tapped if it's not your turn\.?$/i, // Eddymurk Crab (nearEnters)
  ORMOS: /^if you would draw a card while your library has no cards in it, instead put five \+1\/\+1 counters on .+?\.?$/i, // (drawInstead)
  LASH_UPKEEP: /^cumulative upkeep\s*[—-]\s*exile the top card of your library\.?$/i, // Thought Lash (nearPhase: always paid)
  LASH_PREVENT: /^thought lash's damage prevention is never used\.?$/i, // (plainLine rewrites its exile-the-top-card ability; not used)
  WINTERS_REST: /^as long as you control another snow permanent, enchanted creature doesn't untap during its controller's untap step\.?$/i, // (refreshGrants: frozenBy)
  NAMED_PREPARED: /^(?!this creature )[^.]+ enters prepared\.?$/i, // Jadzi (nearEnters: prepared)
  CRIME_DISCOUNT: /^this spell costs \{(\d+)\} less to cast if you've committed a crime this turn\.?$/i, // Seize the Secrets (selfDiscount; CAST_ONLY)
  REED_DRAW: /^the first time you would draw a card each turn except the first card you draw during each of your draw steps, you draw four cards instead\.?$/i, // Reed Richards (drawInstead)
  // Blue cards, batch 4, chunk 3
  EYE_STORM: /^whenever a player casts an instant or sorcery card, exile it\. then that player copies each instant or sorcery card exiled with this enchantment\. for each copy, the player may cast the copy without paying its mana cost\.?$/i, // Eye of the Storm (spellCast: the card resolves, and is copied on each later cast)
  CREWED_FIRST: /^whenever this vehicle becomes crewed for the first time each turn, (.+)$/i, // Mindlink Mech (crewedNow)
  COUNCIL_SCRY: /^whenever you scry, if you control an island, you may exile this card from your graveyard\. if you do, draw a card\.?$/i, // Council's Deliberation (applyScry)
  GUILE: /^if a spell or ability you control would counter a spell, instead exile that spell and you may play that card without paying its mana cost\.?$/i, // (counterStack)
  HAUKEN_PLAY: /^once during each of your turns, you may play a land or cast a spell from among the cards exiled with this permanent without paying its mana cost\.?$/i, // Hauken's Insight (the exiled cards are playable for free)
  PEACOCK: /^artifacts you control are clues in addition to their other types and have "\{2\}, sacrifice this artifact: draw a card\."\.?$/i, // Senator Peacock (refreshGrants: Clue type)
  GARGOYLE_ATTACK: /^this creature can't attack unless defending player has seven or more cards in their graveyard\.?$/i, // Vantress Gargoyle (staticExtra)
  GARGOYLE_BLOCK: /^this creature can't block unless you have four or more cards in hand\.?$/i, // (staticExtra)
  DISMISS: /^each creature your opponents control is an illusion in addition to its other types and has "when this creature becomes the target of a spell or ability, sacrifice it\."\.?$/i, // Dismiss into Dream (refreshGrants, spellTargeted)
  SPREADING_SEAS: /^enchanted land is an island\.?$/i, // (refreshGrants: Island too)
  APRIL: /^whenever a player casts an artifact, instant, or sorcery spell, you create a mutagen token\.?$/i, // April O'Neil (spellCast)
  MADAME_WEB: /^you may cast spider spells and noncreature spells from the top of your library\.?$/i, // (topCastable)
  PARTY_SNEAK: /^this creature can't be blocked if you had another cleric, rogue, warrior, or wizard enter the battlefield under your control this turn\.?$/i, // Nimble Trapfinder (staticExtra)
  ILLUMINATOR: /^once each turn, you may cast a spell from the top of your library if it shares a card type with a card exiled with this creature\.?$/i, // Cemetery Illuminator (topCastable; not once a turn)
  ZURS_WEIRDING: /^players play with their hands revealed\.?$|^if a player would draw a card, they reveal it instead\. then any other player may pay 2 life\. if a player does, put that card into its owner's graveyard\. otherwise, that player draws a card\.?$/i, // (not applied)
  DREAM_HALLS: /^rather than pay the mana cost for a spell, its controller may discard a card that shares a color with that spell\.?$/i, // (not applied)
  // Blue cards, batch 4, chunk 2
  CONFISCATE: /^you control enchanted (permanent|artifact|land|creature)\.?$/i, // (Steal Artifact, Annex too) // Confiscate (nearEnters: the opponent's best nonland permanent)
  LUNAR_TOP: /^as long as .+? attacked this turn, you may play the top card of your library\.?$/i, // The Lunar Whale (topCastable)
  PUBLIC_ENEMY: /^all creatures attack enchanted creature's controller each combat if able\.?$/i, // (not applied)
  DROID_SNEAK: /^this creature can't be blocked if an artifact entered the battlefield under your control this turn\.?$/i, // Fugitive Droid (staticExtra)
  MERFOLK_ATTACK_DRAW: /^whenever one or more (\w+) you control attack a player, draw a card\.?$/i, // Attuma (nearAttack)
  POSSESSION_DRAW: /^whenever enchanted opponent draws a card, you may draw a card\.?$/i, // Psychic Possession (opponentActed)
  SEEING_ARBITER: /^whenever you discard a card, target creature an opponent controls gets -x\/-0 until your next turn, where x is the number of different mana values among cards in your graveyard\.?$/i, // All-Seeing Arbiter (discardWatch)
  FACE_DOWN_BUFF: /^face-down creatures get \+(\d+)\/\+(\d+)\.?$/i, // Ixidor (staticExtra: yours)
  ISLAND_BUFF: /^this creature gets \+1\/\+1 as long as an opponent controls an island\.?$/i, // Tide Shaper (staticExtra)
  // Blue cards, batch 4, chunk 1
  DEPRIVE_COST: /^as an additional cost to cast this spell, return a land you control to its owner's hand\.?$/i, // Deprive (spellCast)
  IMPROVISE_NONCREATURE: /^noncreature spells you cast have improvise\.?$/i, // Ironheart (hasImprovise)
  CURSE_ECHOES: /^whenever enchanted player casts an instant or sorcery spell, each other player may copy that spell and may choose new targets for the copy they control\.?$/i, // (not applied)
  CRIME_MILL: /^whenever you commit a crime, each opponent mills (\w+) cards\. this ability triggers only once each turn\.?$/i, // Deepmuck Desperado (spellTargeted)
  CRIME_LOOT: /^whenever you commit a crime, you may draw a card\. if you do, discard a card\. this ability triggers only once each turn\.?$/i, // Duelist of the Mind (spellTargeted)
  DUELIST_POWER: /^(?:duelist of the mind|this creature)'s power is equal to the number of cards you've drawn this turn\.?$/i, // (staticExtra)
  TAMESHI: /^whenever one or more noncreature permanents are returned to hand, draw a card\. this ability triggers only once each turn\.?$/i, // (cardMoved)
  MISTBIND: /^when a faerie is championed with this creature, tap all lands target player controls\.?$/i, // Mistbind Clique (nearEnters)
  VOLO_NOTE: /^whenever you cast a creature spell, note one of its creature types that hasn't been noted for volo's journal\.?$/i, // (spellCast)
  CURSE_SURVEILLANCE: /^at the beginning of enchanted player's upkeep, any number of target players other than that player each draw cards equal to the number of curses attached to that player\.?$/i, // (nearPhase)
  JOURNEY_DRAW: /^whenever one or more nontoken creatures enter, if one or more of them entered from exile or was cast from exile, you draw a card\. this ability triggers only once each turn\.?$/i, // Extraordinary Journey (nearEnters)
  STUCK_SANCTUM: /^enchanted permanent doesn't untap during its controller's untap step(?: and its activated abilities can't be activated)?\.?$/i, // (Tractor Beam too) // (refreshGrants: skipUntap)
  NAMOR: /^whenever you cast a noncreature spell with one or more blue mana symbols in its mana cost, create that many 1\/1 blue merfolk creature tokens\.?$/i, // (spellCast)
  PARANORMAL: /^whenever you manifest dread, put a card you put into your graveyard this way into your hand\.?$/i, // Paranormal Analyst (manifestDread)
  NOGGLE: /^enchanted creature loses all abilities and is a colorless noggle with base power and toughness 1\/1\.?$/i, // Noggle the Mind (refreshGrants)
  COPY_ALLY: /^you may have this creature enter as a copy of any (\w+) creature on the battlefield\.?$/i, // Jwari Shapeshifter (nearEnters)
  // Blue cards, batch 3, chunk 3
  STORMCHASER: /^whenever this creature becomes the target of a spell you control, draw a card\.?$/i, // Stormchaser Drake (spellTargeted)
  NEXT_SPELL_TWICE: /^when you next cast an instant or sorcery spell this turn, copy that spell twice\. you may choose new targets for the copies\.?$/i, // Complete the Circuit (settle: copyNext)
  FIGARO_COIN: /^the first time you flip one or more coins each turn, those coins come up heads and you win those flips\.?$/i, // Edgar, King of Figaro (coinFlip)
  TAPPED_UNLESS_TURN: /^this creature enters tapped unless it's your turn\.?$/i, // Horned Loch-Whale (nearEnters)
  FBLTHP_TARGETED: /^when (?:fblthp|this creature) becomes the target of a spell, shuffle (?:fblthp|this creature|it) into its owner's library\.?$/i, // (spellTargeted)
  MUTATE_DISCOUNT: /^each creature spell you cast costs \{1\} less to cast if it has mutate\.?$/i, // Pollywog Symbiote (selfDiscount)
  SUPER_INTELLIGENCE: /^at the beginning of the upkeep of enchanted creature's controller, that player draws a card\.?$/i, // (nearPhase)
  LOST_ISLE: /^whenever you scry, put an? (\w+) counter on this enchantment\.?$/i, // Lost Isle Calling (applyScry)
  SNEAK: /^sneak (?:\{[^}]+\})+$/i, // (not offered)
  WATERY_GRASP: /^enchanted creature doesn't untap during its controller's untap step\.?$/i, // (refreshGrants: skipUntap)
  DEEPCHANNEL: /^blue creatures you control can't be blocked\.?$/i, // Deepchannel Mentor (staticExtra)
  POWER_ARTIFACT: /^enchanted artifact's activated abilities cost \{2\} less to activate\. this effect can't reduce the mana in that cost to less than one mana\.?$/i, // (not applied)
  SCRY_PLUS_ONE: /^if you would scry a number of cards, scry that many cards plus one instead\.?$/i, // Kenessos (the scry effect)
  ARCANE_LAB: /^each player can't cast more than one spell each turn\.?$/i, // (not applied)
  STANDSTILL: /^when a player casts a spell, sacrifice this enchantment\. if you do, each of that player's opponents draws three cards\.?$/i, // (spellCast)
  // Blue cards, batch 3, chunk 2
  LOKI_TARGET: /^whenever a player or permanent becomes the target of an ability you control, draw a card\. this ability triggers only once each turn\.?$/i, // (not applied)
  LULLMAGE: /^whenever a spell or ability you control counters a spell, (?:you may )?(create .+?)\.?$/i, // Lullmage Mentor (counterStack)
  KEFNET_REVEAL: /^you may reveal the first card you draw each turn as you draw it\. whenever you reveal an instant or sorcery card this way, copy that card and you may cast the copy\. that copy costs \{2\} less to cast\.?$/i, // (the draw event)
  LEADER_CONNIVE: /^if a creature you control would connive, instead you draw a card, then that creature connives\.?$/i, // (not applied)
  SAMUT_SPLIT: /^instant and sorcery spells you control have split second\.?$/i, // (oppCounters)
  QUANTUM_RIDDLER: /^as long as you have one or fewer cards in hand, if you would draw one or more cards, you draw that many cards plus one instead\.?$/i, // (drawInstead)
  HONEST_WORK: /^enchanted creature loses all abilities and is a citizen with base power and toughness 1\/1 and "\{t\}: add \{c\}" named humble merchant\.?$/i, // (staticExtra)
  YUAN_TI: /^this creature can't be blocked as long as it's attacking alone\.?$/i, // (staticExtra)
  FROZEN_AETHER: /^artifacts, creatures, and lands your opponents control enter tapped\.?$/i, // (nearEnters)
  FINAL_WORD: /^instant and sorcery spells you control can't be countered\.?$/i, // (oppCounters)
  TEMPORAL_ANCHOR: /^whenever you choose to put one or more cards on the bottom of your library while scrying, exile that many cards from the bottom of your library\.?$/i, // (applyScry)
  TEMPORAL_PLAY: /^during your turn, you may play cards exiled with the temporal anchor\.?$/i, // (applyScry marks them playable)
  FORESIGHT_REVEAL: /^you may reveal this card from your opening hand\. if you do, scry 3 at the beginning of your first upkeep\.?$/i, // (not applied)
  CAST_FROM_EXILE: /^you may cast this card from exile\.?$/i, // Misthollow Griffin (cardMoved: playable in exile)
  EMISSARY: /^this creature gets \+x\/\+0, where x is the greatest mana value among other artifacts you control\.?$/i, // (staticExtra)
  // Blue cards, batch 3, chunk 1
  RUSE_COST: /^as an additional cost to cast this spell, return a creature you control to its owner's hand\.?$/i, // Familiar's Ruse (spellCast)
  BASE_ONE_ONE: /^enchanted creature loses all abilities and has base power and toughness (\d+)\/(\d+)\.?$/i, // Utter Insignificance, Kasmina's Transmutation (staticExtra)
  SPIDER_NO_MORE: /^enchanted creature is a citizen with base power and toughness 1\/1\. it has defender and loses all other abilities\.?$/i, // (staticExtra)
  SMOKE_SHROUD: /^when a (\w+) you control enters, you may return this card from your graveyard to the battlefield attached to that creature\.?$/i, // (nearEnters)
  SKYRAY: /^whenever you discard one or more cards, put that many \+1\/\+1 counters on (?:this creature|.+?)\.?$/i, // Scrounging Skyray (discardWatch)
  BLUE_SPIRIT_FLASH: /^you may cast the first creature spell you cast each turn as though it had flash\.?$/i, // (timing isn't kept)
  BLUE_SPIRIT_DRAW: /^whenever a nontoken creature you control enters during combat, draw a card\.?$/i, // (not applied)
  GRIMOIRE_LIFE: /^you have no maximum hand size and don't lose the game for having 0 or less life\.?$/i, // (not applied)
  QUICKSILVER: /^you may spend blue mana as though it were mana of any colou?r to pay the activation costs of this creature's abilities\.?$/i, // (nothing to do)
  CALLAPHE: /^(?:callaphe|this creature)'s power is equal to your devotion to (blue|white|black|red|green)\.?$/i, // (staticExtra)
  MYOJIN_COUNTER: /^(?:myojin of cryptic dreams|this creature) enters with an indestructible counter on it if you cast it from your hand\.?$/i, // (nearEnters)
  STASIS: /^players skip their untap steps\.?$/i, // (not applied)
  JACES_PHANTASM: /^this creature gets \+(\d+)\/\+(\d+) as long as an opponent has (\w+) or more cards in their graveyard\.?$/i, // (staticExtra)
  NEERDIV_GRAVE: /^whenever you cast a spell from your graveyard or activate an ability of a card in your graveyard, draw a card and put a \+1\/\+1 counter on (?:neerdiv|this creature)\.?$/i, // (spellCast: spells)
  ARCHMAGE_TUTOR: /^as long as this enchantment has six or more quest counters on it, if you would draw a card, you may instead search your library for a card, put that card into your hand, then shuffle\.?$/i, // (not applied)
  TEFERI_TALENT: /^enchanted planeswalker has "\[−12\]: you get an emblem with .+$/i, // (not applied)
  DOG_ILLUSION: /^this token's power and toughness are each equal to twice the number of cards in your hand\.?$/i, // Mordenkainen's Dog (staticExtra)
  // Blue cards, batch 2, chunk 3
  MARINER_SCRY: /^whenever you scry, tap up to x target nonland permanents, where x is the number of cards looked at while scrying this way\.?$/i, // Elvish Mariner (applyScry)
  GUSH: /^you may return two islands you control to their owner's hand rather than pay this spell's mana cost\.?$/i, // (costChoices; app.js returns them)
  ABJURE: /^as an additional cost to cast this spell, sacrifice a blue permanent\.?$/i, // (spellCast)
  KASMINA_TAX: /^spells your opponents cast that target a creature or planeswalker you control cost \{2\} more to cast\.?$/i, // (not applied)
  WILLBREAKER: /^whenever a creature an opponent controls becomes the target of a spell or ability you control, gain control of that creature for as long as you control this creature\.?$/i, // (spellTargeted)
  STEAL_ENCHANTMENT: /^you control enchanted enchantment\.?$/i, // (nearEnters: the opponent's best enchantment)
  LOCUS: /^locus of enlightenment has each activated ability of the exiled cards used to craft it\..*$|^whenever you activate an ability that isn't a mana ability, copy it\. you may choose new targets for the copy\.?$/i, // (not applied)
  SWORD_COAST: /^this creature can't be blocked as long as you've cast a noncreature spell this turn\.?$/i, // (staticExtra)
  DUPLICATOR: /^whenever you sacrifice this artifact or another artifact, you may pay \{2\}\. if you do, at the beginning of the next end step, create a token that's a copy of that artifact\.?$/i, // Esoteric Duplicator (sacrificed)
  POPPET_FACTORY: /^creature tokens you control lose all abilities and have base power and toughness 3\/3\.?$/i, // (staticExtra: 3/3)
  RESTRAINT: /^creatures can't attack you unless their controller pays \{x\} for each creature they control that's attacking you, where x is the number of basic land types among lands you control\.?$/i, // (not applied)
  GERALF: /^whenever you cast a spell during your turn other than your first spell that turn, (create .+?)\.?$/i, // (spellCast)
  STOIC_DISCOUNT: /^this spell costs \{1\} less to cast if you control three or more artifacts\.?$/i, // Stoic Rebuttal (selfDiscount)
  // Blue cards, batch 2, chunk 2
  INCREMENT: /^increment$/i, // (spellCast: a spell bigger than its power or toughness)
  ORVAR_DISCARD: /^when a spell or ability an opponent controls causes you to discard this card, (?:create a token that's a copy of target permanent|create four 1\/1 colorless gnome artifact creature tokens)\.?$/i, // (not applied; Metrognome too)
  TELEPATHY: /^your opponents play with their hands revealed\.?$/i, // (nothing to do)
  BACK_TO_BASICS: /^nonbasic lands don't untap during their controllers' untap steps\.?$/i, // (refreshGrants: skipUntap)
  BRINELIN: /^when (?:brinelin|this creature) enters and whenever you cast a spell with mana value (\d+) or greater, (?:you may )?return target nonland permanent to its owner's hand\.?$/i, // (nearEnters, spellCast)
  IYMRITH_WARD: /^(?:iymrith|this creature) has ward \{(\d+)\} as long as it's untapped\.?$/i, // (staticExtra)
  OCULUS_COST: /^as an additional cost to cast this spell, exile six cards from your graveyard\.?$/i, // Abhorrent Oculus (spellCast exiles them)
  GANDALF_RING: /^whenever the ring tempts you, if you chose a creature other than (?:gandalf|this creature) as your ring-bearer, draw a card\.?$/i, // (the ring tempts you)
  WATCHER_DRAW: /^whenever you draw a card during an opponent's turn, (create .+?)\.?$/i, // The Watcher in the Water (the draw event)
  CAETUS_CONVOKE: /^noncreature spells you cast have convoke\.?$/i, // (hasConvoke)
  CURATOR_LEAVES: /^when enchanted permanent leaves the battlefield, if it was historic, draw two cards\.?$/i, // Curator's Ward (cardMoved)
  CURATOR_HEXPROOF: /^enchanted permanent has hexproof\.?$/i, // (staticExtra)
  SUNDERFLOCK_DISCOUNT: /^this spell costs \{x\} less to cast, where x is the greatest mana value among (\w+?)s you control\.?$/i, // (selfDiscount)
  NABAN: /^if a wizard you control entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i, // (not applied)
  SECURITY_BYPASS: /^as long as enchanted creature is attacking alone, it can't be blocked\.?$/i, // (staticExtra)
  PROTEGE_COPY: /^you may have this creature enter as a copy of any permanent that entered this turn\.?$/i, // Sakashima's Protege (nearEnters)
  // Blue cards, batch 2, chunk 1
  SCRY_OR_SURVEIL: /^whenever you scry or surveil, (.+?)\.?$/i, // Matoya (applyScry)
  COPY_ANY: /^you may have this creature enter as a copy of any creature on the battlefield(?:, except it's an? (\w+) in addition to its other types)?\.?$/i, // Mirrorhall Mimic, Naga Fleshcrafter (nearEnters)
  COPY_OWN: /^you may have this creature enter as a copy of (?:a creature|an artifact or creature) you control\.?$/i, // Mirror Image (nearEnters)
  FOIL: /^you may discard an island card and another card rather than pay this spell's mana cost\.?$/i, // (costChoices; app.js discards)
  SUBMERGE: /^if an opponent controls a forest and you control an island, you may cast this spell without paying its mana cost\.?$/i, // (costChoices)
  DEFILER: /^as an additional cost to cast blue permanent spells, you may pay 2 life\. those spells cost \{u\} less to cast if you paid life this way\. this effect reduces only the amount of blue mana you pay\.?$/i, // (not applied)
  GEIST_NO_COUNTER: /^noncreature spells you control can't be countered\.?$/i, // Benevolent Geist (oppCounters)
  DEEPROOT: /^whenever one or more nontoken (\w+) you control become tapped, (create .+?)\.?$/i, // Deeproot Pilgrimage (nearAttack: attacking)
  SERPENT_EVASION: /^krakens, leviathans, octopuses, and serpents you control can't be blocked except by krakens, leviathans, octopuses, and serpents\.?$/i, // (staticExtra)
  GOBLIN_MAYHEM: /^each nonland card in your graveyard has mayhem\. the mayhem cost is equal to its mana cost\.?$/i, // Green Goblin (graveCast: discarded this turn)
  MOONLIT: /^the first time you would create one or more tokens each turn, you may instead create that many tokens that are copies of enchanted permanent\.?$/i, // (not applied)
  MIRROR_DISCOUNT: /^this spell costs \{1\} less to cast for each instant and sorcery card in your graveyard\.?$/i, // The Magic Mirror (selfDiscount)
  LORD_ATLANTIS: /^other (merfolk|\w+?s) get \+1\/\+1 and have (\w+)\.?$/i, // Lord of Atlantis (staticExtra: every table's)
  TYPED_EQUIP: /^equip (?:[a-z]+, )*(?:[a-z]+,? or )?[a-z]+ (?:\{[^}]+\})+$/i, // Robe of the Archmagi's cheaper equip (not offered)
  PLOT_TOP: /^the top card of your library has plot\. the plot cost is equal to its mana cost\.?$|^you may plot nonland cards from the top of your library\.?$/i, // Fblthp (not applied)
  MYRIAD_POOLS: /^whenever you cast a permanent spell using mana produced by the myriad pools, .+$/i, // (not applied)
  ENTERS_PREPARED: /^this creature enters prepared\.?$/i, // Emeritus of Ideation (nearEnters: its spell's draw)
  // Blue cards, batch 1, chunk 3
  ELUGE_DISCOUNT: /^the first instant or sorcery spell you cast each turn costs \{u\}\s*less to cast for each land you control with a flood counter on it\.?$/i, // Eluge (selfDiscount: read as generic)
  STAFF_DOUBLE: /^if a triggered ability of equipped creature triggers, that ability triggers an additional time\.?$/i, // Wizard's Staff (not applied)
  SIGIL_SLEEP: /^whenever enchanted creature deals damage to a player, return target creature that player controls to its owner's hand\.?$/i, // (nearHits)
  WORLDWALKER: /^if you would create one or more artifact tokens, instead create those tokens plus an additional map token\.?$/i, // Worldwalker Helm (not applied)
  WATERBEND_EXTRA: /^as an additional cost to cast this spell, you may waterbend (\{\d+\})\.?$/i, // Spirit Water Revival (costChoices: kicked)
  ESIOR: /^spells your opponents cast that target one or more commanders you control cost \{3\} more to cast\.?$/i, // (not applied)
  THRYX: /^spells you cast with mana value (\d+) or greater cost \{1\} less to cast and can't be countered\.?$/i, // (selfDiscount, oppCounters)
  RONA_DAMAGED: /^whenever a source deals damage to (?:rona|this creature), that source's controller exiles a card from their hand at random\..*$/i, // (not applied)
  SHADOW_SECOND_SUN: /^at the beginning of each of enchanted player's postcombat main phases, there is an additional beginning phase after this phase\.?$/i, // (not applied)
  HARBINGER_SEAS: /^nonbasic lands are islands\.?$/i, // (not applied)
  MYCOSYNTH: /^nonland permanents you control are artifacts in addition to their other types\. the same is true for permanent spells you control and nonland permanent cards you own that aren't on the battlefield\.?$/i, // Encroaching Mycosynth (staticExtra: creatures)
  UNABLE_SCREAM: /^enchanted creature loses all abilities and is a toy artifact creature with base power and toughness 0\/2 in addition to its other types\.?$/i, // (staticExtra)
  FACE_DOWN_LOCK: /^as long as enchanted creature is face down, it can't be turned face up\.?$/i, // (not applied)
  DRESS_DOWN: /^creatures lose all abilities\.?$/i, // Dress Down (not applied)
  // Blue cards, batch 1, chunk 2
  VOCALIST: /^if a permanent entering the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i, // Starfield Vocalist (not applied)
  WARP: /^warp ((?:\{[^}]+\})+)$/i, // (costChoices: like dash, back to your hand at the end step)
  PITCH_TWO: /^you may exile two blue cards from your hand rather than pay this spell's mana cost\.?$/i, // Commandeer (costChoices)
  WITNESS: /^enchanted creature loses all abilities and is a green and white citizen creature with base power and toughness 1\/1 named legitimate businessperson\.?$/i, // Witness Protection (staticExtra)
  CRYSTAL_SKULL: /^you may play historic lands and cast historic spells from the top of your library\.?$/i, // (topCastable, landsFromTop)
  COPY_ENCHANTMENT: /^you may have this enchantment enter as a copy of any enchantment on the battlefield\.?$/i, // (nearEnters)
  BRUVAC: /^if an opponent would mill one or more cards, they mill twice that many cards instead\.?$/i, // (milled)
  TEFERI_INSTANT: /^you may activate loyalty abilities of (?:teferi|this planeswalker) on any player's turn any time you could cast an instant\.?$/i, // (timing isn't kept)
  MINDSKINNER: /^if a source you control would deal damage to an opponent, prevent that damage and each opponent mills that many cards\.?$/i, // (nearHits: combat damage)
  LOOKOUT: /^as long as (?:tandem lookout|this creature) is paired with another creature, each of those creatures has "whenever this creature deals damage to an opponent, draw a card\."\.?$/i, // (not applied)
  COMBAT_RESEARCH: /^as long as enchanted creature is legendary, it gets \+1\/\+1 and has ward \{1\}\.?$/i, // (staticExtra)
  NEXUS: /^if (?:nexus of fate|this card) would be put into a graveyard from anywhere, reveal (?:nexus of fate|it) and shuffle it into its owner's library instead\.?$/i, // (cardMoved)
  GAUNTLET_GRANT: /^planeswalkers you control have "\[0\]: proliferate" and "\[−12\]: take an extra turn after this one\."\.?$/i, // Ichormoon Gauntlet (not applied)
  SHADOW_NINJA: /^when this creature enters from your hand, if it's attacking, create a token that's a copy of another target attacking creature\. the token enters tapped and attacking\.?$/i, // Thousand-Faced Shadow (nearEnters)
  INSTANTS_CAST: /^you've cast (\w+) or more instant and sorcery spells this turn\.?$/i, // Case of the Ransacked Lab's "to solve"
  PARADOX_HAZE: /^at the beginning of enchanted player's first upkeep each turn, that player gets an additional upkeep step after this step\.?$/i, // (not applied)
  DAZE: /^you may return an island you control to its owner's hand rather than pay this spell's mana cost\.?$/i, // (costChoices; app.js returns it)
  MINDSPLICE: /^instant and sorcery spells you cast cost \{1\} less to cast for each oil counter on this artifact\.?$/i, // (selfDiscount)
  // Blue cards, batch 1 (the most played mono-blue cards left)
  PITCH_LIFE: /^you may pay (\d+) life and exile a blue card from your hand rather than pay this spell's mana cost\.?$/i, // Force of Will (costChoices; the card isn't exiled)
  PITCH_OFFTURN: /^if it's not your turn, you may exile a blue card from your hand rather than pay this spell's mana cost\.?$/i, // Force of Negation (costChoices)
  PITCH_FREE: /^you may exile a blue card from your hand rather than pay this spell's mana cost\.?$/i, // Misdirection (costChoices)
  PITCH_TRAP: /^if an opponent cast three or more spells this turn, you may pay \{0\} rather than pay this spell's mana cost\.?$/i, // Mindbreak Trap (costChoices)
  PITCH_SAC_BLUE: /^you may sacrifice a nontoken blue creature rather than pay this spell's mana cost\.?$/i, // Flare of Denial (costChoices)
  PACT: /^at the beginning of your next upkeep, pay ((?:\{[^}]+\})+)\. if you don't, you lose the game\.?$/i, // Pact of Negation (spellCast, nearPhase)
  LAB_MANIAC: /^if you would draw a card while your library has no cards in it, you win the game instead\.?$/i, // (drawInstead)
  CURIOSITY: /^whenever enchanted creature deals damage to an opponent, (?:you may )?draw a card\.?$/i, // Curiosity, Ophidian Eye (nearHits: combat damage)
  MOCKINGBIRD: /^you may have this creature enter as a copy of any creature on the battlefield with mana value less than or equal to the amount of mana spent to cast this creature, except it's a bird in addition to its other types and it has flying\.?$/i, // (nearEnters)
  HIGH_TIDE: /^until end of turn, whenever a player taps an island for mana, that player adds an additional \{u\}\.?$/i, // (manaTapped)
  SECOND_SPELL: /^whenever a player casts their second spell each turn, (.+?)\.?$/i, // Ledger Shredder, Dreamtide Whale (spellCast)
  OMNISCIENCE: /^you may cast spells from your hand without paying their mana costs\.?$/i, // (costChoices)
  ABILITY_DISCOUNT: /^activated abilities of (?:creatures|artifacts) you control cost \{\d\} less to activate\. this effect can't reduce the mana in that cost to less than one mana\.?$/i, // Training Grounds, Forensic Gadgeteer (not applied)
  SAKASHIMA_COPY: /^you may have (?:sakashima|this creature) enter as a copy of (?:another|a) creature you control, except (?:it has sakashima's other abilities|it's a shapeshifter rogue in addition to its other types)\.?$/i, // Sakashima of a Thousand Faces, Glasspool Mimic (nearEnters)
  NO_LEGEND_RULE: /^the "legend rule" doesn't apply to permanents you control\.?$/i, // (the legend rule isn't kept)
  REALITY_CHIP: /^as long as (?:the reality chip|this equipment) is attached to a creature, you may play lands and cast spells from the top of your library\.?$/i, // (topCastable, landsFromTop)
  WATER_CRYSTAL: /^if an opponent would mill one or more cards, they mill that many cards plus four instead\.?$/i, // (not applied)
  NAVIGATOR: /^as long as (?:deadeye navigator|this creature) is paired with another creature, each of those creatures has "\{1\}\{u\}: exile this creature, then return it to the battlefield under your control\."\.?$/i, // (not applied)
  PORT_MAGE: /^whenever one or more other creatures you control leave the battlefield without dying, draw a card\.?$/i, // Dour Port-Mage (cardMoved)
  JIN_HAND: /^each opponent's maximum hand size is reduced by seven\.?$/i, // Jin-Gitaxias, Core Augur (the end-of-turn discard)
  JIN_COUNTER: /^whenever an opponent casts an artifact, instant, or sorcery spell, counter that spell\. this ability triggers only once each turn\.?$/i, // (not applied)
  INTRUDER_ALARM: /^creatures don't untap during their controllers' untap steps\.?$/i, // (refreshGrants: skipUntap)
  INTRUDER_UNTAP: /^whenever a creature enters, untap all creatures\.?$/i, // (nearEnters)
  // "drawing cards" (Rashmi, Eternities Crafter, archidekt.com/decks/28067559)
  ELIGETH: /^if you would scry a number of cards, draw that many cards instead\.?$/i, // (the scry effect)
  GNARLED_SAGE: /^as long as you've drawn two or more cards this turn, this creature gets \+(\d+)\/\+(\d+) and has (\w+)\.?$/i, // (staticExtra)
  INGA_ESIKA_GRANT: /^creatures you control have vigilance and "\{t\}: add one mana of any colou?r\. spend this mana only to cast a creature spell\."\.?$/i, // (vigilance only: staticExtra)
  COMPANION: /^companion\s*[—-]\s*.+$|^your starting deck contains only .+$/i, // (deckbuilding)
  TEFERI_FLASH: /^creature cards you own that aren't on the battlefield have flash\.?$/i, // (timing isn't kept for you)
  TEFERI_SORCERY: /^each opponent can cast spells only any time they could cast a sorcery\.?$/i, // (oppCounters: Opp doesn't counter)
  NAIAD: /^during turns other than yours, spells you cast cost \{(\d+)\} less to cast\.?$/i, // (selfDiscount)
  BARAL: /^whenever a spell or ability you control counters a spell, (?:you may )?draw a card\. if you do, discard a card\.?$/i, // (counterStack)
  // "zeno deck" (Zenos yae Galvus, archidekt.com/decks/28056764)
  ZENOS_LEAVES: /^when the chosen creature leaves the battlefield, transform (?:zenos yae galvus|this creature)\.?$/i, // (cardMoved: zenosOf)
  SHINRYU_CHOOSE: /^as this creature transforms into shinryu, choose an opponent\.?$/i, // (one opponent)
  SHINRYU_WIN: /^when the chosen player loses the game, you win the game\.?$/i, // (two players: the game is over anyway)
  PLATINUM: /^your life total can't change\.?$/i, // Platinum Emperion (lifeChanged)
  TRAXOS: /^(?:traxos|this creature) doesn't untap during your untap step\.?$/i, // (refreshGrants: skipUntap)
  CRAFT: /^craft with .+$/i, // (not offered)
  CLAWING: /^as long as enchanted permanent is a creature, it gets (-\d+)\/(-\d+) and can't block\.?$/i, // Clawing Torment (staticExtra)
  CLAWING_LINE: /^enchanted permanent has "(at the beginning of your upkeep, you lose 1 life\.)"\.?$/i, // (staticExtra: the line)
  CONTAMINATED: /^whenever enchanted creature attacks or blocks, its controller loses (\d+) life\.?$/i, // Contaminated Bond (nearAttack, blockWatch)
  COVER_DARKNESS: /^creatures of the chosen type have (\w+)\.?$/i, // Cover of Darkness (staticExtra)
  // The last twelve decks, chunk 4 (The Ruinous Powers, Tyranid Swarm)
  KHARN_ATTACK: /^(?:kh[aâ]rn the betrayer|this creature) attacks or blocks each combat if able\.?$/i, // (not applied)
  KHARN_LOSE: /^when you lose control of (?:kh[aâ]rn the betrayer|this creature), draw two cards\.?$/i, // (not applied)
  KHARN_BETRAY: /^if damage would be dealt to (?:kh[aâ]rn the betrayer|this creature), prevent that damage and an opponent of your choice gains control of it\.?$/i, // (not applied)
  DRACH_NYEN: /^equipped creature has menace and gets \+x\/\+0, where x is the exiled card's power\.?$/i, // (staticExtra: the creature card it exiled as it entered)
  HELBRUTE: /^you may cast this card from your graveyard by exiling another creature card from your graveyard in addition to paying its other costs\.?$/i, // (graveCast, spellCast)
  MAGNUS: /^instant and sorcery spells you cast cost \{1\} less to cast for each creature token you control\.?$/i, // (selfDiscount)
  SLAANESH: /^each opponent must attack with at least one creature each combat if able\.?$/i, // (not applied)
  LOST_DAMNED: /^whenever a land you control enters from anywhere other than your hand or you cast a spell from anywhere other than your hand, (create .+?)\.?$/i, // (spellCast, landEnteredNow)
  SWARMLORD: /^(?:the swarmlord|this creature) enters with two \+1\/\+1 counters on it for each time you've cast your commander from the command zone this game\.?$/i, // (nearEnters)
  RED_TERROR: /^whenever a red source you control deals damage to one or more permanents and\/or players, put a \+1\/\+1 counter on (?:the red terror|this creature)\.?$/i, // (nearHits: combat damage to a player)
  CLAMAVUS: /^each creature you control gets \+1\/\+1 for each \+1\/\+1 counter on it\.?$/i, // (staticExtra)
  BIO_TITAN: /^as an additional cost to cast this spell, you may remove any number of \+1\/\+1 counters from among creatures you control\. this spell costs \{2\} less to cast for each counter removed this way\.?$/i, // (costChoices; nearEnters removes them)
  TOXICRENE: /^all lands have "\{t\}: add one mana of any colou?r" and lose all other abilities\.?$/i, // (not applied)
  DEATHLEAPER: /^creatures you control that entered this turn have double strike\.?$/i, // (staticExtra)
  GHYRSON: /^whenever another source you control deals exactly 1 damage to a permanent or player, (?:ghyrson starn|this creature) deals 2 damage to that permanent or player\.?$/i, // (not applied)
  SHADOW_WARP: /^the first creature spell you cast each turn costs \{(\d+)\} less to cast\.?$/i, // (selfDiscount)
  HARRIDAN: /^whenever this creature or another (\w+) you control deals combat damage to a player, (create .+?)\.?$/i, // Tyranid Harridan (nearHits)
  TYRANID_PRIME: /^other creatures you control have evolve\.?$/i, // (creatureEntered's evolve)
  HIVE_TYRANT: /^other creatures you control with counters on them have (\w+) and (\w+)\.?$/i, // Winged Hive Tyrant (staticExtra)
  LOCUS_BUFF: /^whenever a creature attacks one of your opponents, it gets \+0\/\+1 until end of turn\.?$/i, // Genestealer Locus (nearAttack)
  // The last twelve decks, chunk 3 (Science!, Scions & Spellcraft, The Ruinous Powers)
  CAMP_TAP: /^whenever fortified land is tapped for mana, put a \+1\/\+1 counter on target creature you control\. if that creature shares a colou?r with the mana that land produced, create a junk token\.?$/i, // C.A.M.P. (fortify isn't kept)
  FORTIFY: /^fortify (?:\{[^}]+\})+$/i, // (not offered)
  DUALCAST: /^the second spell you cast each turn costs \{(\d+)\} less to cast\.?$/i, // Alisaie (selfDiscount)
  JOB_SELECT: /^job select$/i, // (nearEnters: a 1/1 Hero token wearing it)
  PLANISPHERE: /^whenever you cast a noncreature spell and whenever you draw your third card each turn, put a \+1\/\+1 counter on this creature\.?$/i, // (spellCast: the cast half)
  CHAKRAMS: /^equipped creature gets \+2\/\+2, has lifelink and "other commanders you control get \+2\/\+2 and have lifelink," and is a performer in addition to its other types\.?$/i, // Dancer's Chakrams (staticExtra)
  GRAVE_DISCOUNT2: /^spells you cast from your graveyard cost \{(\d+)\} less to cast\.?$/i, // Emet-Selch (selfDiscount)
  EMET_SELCH: /^whenever one or more opponents lose life, (?:you may )?cast target instant or sorcery card from your graveyard\. if that spell would be put into your graveyard, exile it instead\. do this only once each turn\.?$/i, // (lifeChanged)
  HRAESVELGR: /^when (?:hraesvelgr|this creature) enters and whenever you cast a noncreature spell, target creature gets \+1\/\+0 until end of turn and can't be blocked this turn\.?$/i, // (nearEnters, spellCast)
  INTO_STORY: /^this spell costs \{3\} less to cast if an opponent has seven or more cards in their graveyard\.?$/i, // Into the Story (selfDiscount)
  LYSE_HEXT: /^as long as you've cast two or more noncreature spells this turn, (?:lyse hext|this creature) has double strike\.?$/i, // (staticExtra)
  URIANGER_WATCH: /^whenever you play a land from exile or cast a spell from exile, you gain (\d+) life\.?$/i, // (spellCast: spells)
  ABADDON: /^during your turn, spells you cast from your hand with mana value x or less have cascade, where x is the total amount of life your opponents have lost this turn\.?$/i, // (spellCast)
  PLAGUE_DRONE: /^if an opponent would gain life, that player loses that much life instead\.?$/i, // (lifeChanged)
  // The last twelve decks, chunk 2 (Hail Caesar, Necron Dynasties, Science!)
  LANIUS: /^whenever an opponent sacrifices a creature, put a \+1\/\+1 counter on (?:legate lanius|this creature|.+?)\.?$/i, // (sacrificed)
  BIOTRANSFERENCE: /^creatures you control are artifacts in addition to their other types\. the same is true for creature spells you control and creature cards you own that aren't on the battlefield\.?$/i, // (staticExtra: on the battlefield)
  IMOTEKH: /^whenever one or more artifact cards leave your graveyard, (create .+?)\.?$/i, // (cardMoved)
  TOMBS_DRAW: /^if you would draw a card while your library has no cards in it, instead return a creature card from your graveyard to the battlefield\. if you can't, you lose the game\.?$/i, // Out of the Tombs (not applied)
  MATTER_ABSORPTION: /^whenever an artifact is put into a graveyard from the battlefield or is put into exile from the battlefield, put (\w+) \+1\/\+1 counters on (?:this creature|.+?)\.?$/i, // Shard of the Void Dragon (cardMoved)
  TRAZYN: /^as long as (?:trazyn|this creature) is on the battlefield, it has all activated abilities of all artifact cards in your graveyard\.?$/i, // (not applied)
  STALKER_MENACE: /^creatures attacking the last chosen player have menace\.?$/i, // Triarch Stalker (staticExtra: yours, two players)
  GRAVE_ENTRY: /^when this creature enters from a graveyard, (.+?)\.?$/i, // Canoptek Tomb Sentinel, Triarch Praetorian (nearEnters: enteredFrom)
  DOMINION_DISCOUNT: /^as long as you control your commander, activated abilities of cards in your graveyard cost \{2\} less to activate\. this effect can't reduce the mana in that ability's activation cost to less than one mana\.?$/i, // (not applied)
  HEXMARK: /^this creature can't be blocked except by (six|seven|eight) or more creatures\.?$/i, // (staticExtra: unblockable)
  PSYCHOMANCER: /^whenever this creature or another nontoken artifact you control is put into a graveyard from the battlefield or is put into exile from the battlefield, target opponent loses (\d+) life and you gain \1 life\.?$/i, // (cardMoved)
  SAUTEKH: /^this creature enters with a \+1\/\+1 counter on it for each creature that died this turn\.?$/i, // (nearEnters)
  SCRIBE_ENERGY: /^whenever you get one or more \{e\} during your turn, creatures you control get \+1\/\+1 until end of turn\.?$/i, // Brotherhood Scribe (gainEnergy)
  SENTRY_DISCOUNT: /^this spell costs \{1\} less to cast for each creature attacking you\.?$/i, // Sentry Bot (selfDiscount)
  NICK_VALENTINE: /^(?:nick valentine|this creature) can't be blocked except by artifact creatures\.?$/i, // (staticExtra: unblockable when the defender has none)
  GANNON: /^once during each of your turns, you may cast an artifact or human spell from your graveyard with mana value less than or equal to the number of quest counters on (?:arcade gannon|this creature)\.?$/i, // (graveCast)
  REX_ABILITIES: /^(?:rex|this creature) has all activated abilities of all cards in exile with brain counters on them\.?$/i, // (not applied)
  // The last twelve decks, chunk 1 (Counter Blitz, Hail Caesar)
  GENEROUS_PATRON: /^whenever you put one or more counters on a creature you don't control, draw a card\.?$/i, // Generous Patron (not applied: support goes on your own)
  LULU: /^whenever an opponent attacks you, choose target creature attacking you\. put an? (\w+) counter on that creature\.?$/i, // (nearAttack: the defending side's)
  RIKKU: /^whenever you put one or more counters on a creature, until end of turn, that creature can't be blocked by creatures your opponents control\.?$/i, // (countersPut)
  SIN_ENTERS: /^as (?:sin|this creature) enters, remove all counters from any number of artifacts, creatures, and enchantments\. (?:sin|this creature|it) enters with x \+1\/\+1 counters on it, where x is twice the number of counters removed this way\.?$/i, // (nearEnters)
  SPHERE_GRID: /^creatures you control with \+1\/\+1 counters on them have (\w+) and (\w+)\.?$/i, // (staticExtra)
  MR_HOUSE: /^whenever you roll a 4 or higher, create a 3\/3 colorless robot artifact creature token\. if you rolled 6 or higher, instead create that token and a treasure token\.?$/i, // (the roll effect)
  ARADESH: /^whenever a creature you control attacks, if it enlisted a creature this combat, the creature that attacked gains double strike until end of turn\. if that creature's power is 4 or greater, draw a card\.?$/i, // (nearAttack: enlist)
  RAID_JUNK: /^at end of combat on your turn, if you attacked this turn, create a junk token for each opponent you attacked\.?$/i, // Rose (nearPhase: second main)
  SQUAD_DISCARD: /^squad\s*[—-]\s*\{(\d+)\}, discard a card\.?$/i, // Thrill-Kill Disciple (costChoices; nearEnters discards)
  AUTUMN_GRANT: /^other legendary creatures you control have exploit\.?$/i, // (not applied)
  AUTUMN_WATCH: /^whenever a creature you control exploits a creature, put a \+1\/\+1 counter on each creature you control\.?$/i, // (not applied)
  MAXSON: /^creature tokens you control have training\.?$/i, // (nearAttack's training)
  MACCREADY: /^whenever a creature with power (\d+) or greater attacks you, its controller loses (\d+) life and you gain \2 life\.?$/i, // (nearAttack: the defending side's)
  // The 20-23 decks, chunk 4 (Eldrazi Unbound)
  MONOLITH: /^once each turn, you may pay \{0\} rather than pay the mana cost for a colorless spell you cast from your hand\.?$/i, // Darksteel Monolith (costChoices)
  IT_BETRAYS: /^whenever an opponent sacrifices a nontoken permanent, put that card onto the battlefield under your control\.?$/i, // (sacrificed)
  JOURNAL: /^this artifact enters with a number of suspect counters on it equal to the greatest number of creatures a player controls\.?$/i, // Investigator's Journal (nearEnters)
  KALDRA_EXILE: /^whenever this creature deals combat damage to a creature, exile that creature\.?$/i, // (not applied: the creature usually dies anyway)
  MYRIAD_KICK: /^if this creature was kicked, it enters with a \+1\/\+1 counter on it for each nonbasic land your opponents control\.?$/i, // Myriad Construct (nearEnters)
  MYRIAD_SPLIT: /^when this creature becomes the target of a spell, sacrifice it and create a number of 1\/1 colorless construct artifact creature tokens equal to its power\.?$/i, // (spellTargeted)
  // The 20-23 decks, chunk 3 (Heads I Win, Tails You Lose; Limit Break)
  COIN_WIN_HIT: /^whenever you win a coin flip, (?:this creature|.+?) deals (\d+) damage to any target\.?$/i, // Karplusan Minotaur (coinFlip)
  COIN_LOSE_HIT: /^whenever you lose a coin flip, (?:this creature|.+?) deals (\d+) damage to any target of an opponent's choice\.?$/i, // (coinFlip: to you)
  COIN_LUCK: /^whenever you win a coin flip, put an? (\w+) counter on (?:this enchantment|.+?)\.?$/i, // Chance Encounter (coinFlip)
  FLIP_UPKEEP: /^cumulative upkeep\s*[—-]\s*flip a coin\.?$/i, // Karplusan Minotaur (nearPhase: an age counter, that many flips)
  IMPULSIVE: /^whenever a creature attacks, flip a coin\. if you win the flip, the next time that creature would deal combat damage this turn, it deals double that damage instead\. if you lose the flip, the next time that creature would deal combat damage this turn, prevent that damage\.?$/i, // Impulsive Maneuvers (not applied)
  RISKY_MOVE: /^when you gain control of this enchantment from another player, choose a creature you control and an opponent\. flip a coin\. if you lose the flip, that opponent gains control of that creature\.?$/i, // (it stays put: not applied)
  SAKASHIMA: /^you may have (?:sakashima the impostor|this creature) enter as a copy of any creature on the battlefield, except .+$/i, // (nearEnters)
  AVALANCHE_POWER: /^(?:avalanche of sector 7|this creature)'s power is equal to the number of artifacts your opponents control\.?$/i, // (staticExtra)
  AVALANCHE_PING: /^whenever an opponent activates an ability of an artifact they control, (?:avalanche of sector 7|this creature) deals 1 damage to that player\.?$/i, // (not applied)
  HEIRLOOM: /^as long as equipped creature is legendary, it has (\w+) and (\w+)\.?$/i, // Hero's Heirloom (staticExtra)
  HOJO_DISCOUNT: /^the first activated ability you activate during your turn that targets a creature you control costs \{2\} less to activate\.?$/i, // (not applied)
  HOJO_DRAW: /^whenever one or more creatures you control become the target of an activated ability, draw a card\. this ability triggers only once each turn\.?$/i, // (not applied)
  SUMMONING_MATERIA: /^as long as this equipment is attached to a creature, you may cast creature spells from the top of your library\.?$/i, // (topCastable)
  WRECKING_BALL: /^equipped creature has base power and toughness (\d+)\/(\d+) and can't be blocked by creatures with power 2 or less\.?$/i, // (staticExtra: the evasion isn't kept)
  COIN_ANY_WIN: /^whenever a player wins a coin flip, (.+?)\.?$/i, // Zndrsplt, Okaun (coinFlip: either table's)
  KRARKS_THUMB: /^if you would flip a coin, instead flip two coins and ignore one\.?$/i, // (coinFlip: either one winning)
  ZHULODOK: /^colorless spells you cast from your hand with mana value (\d+) or greater have "cascade, cascade\."\.?$/i, // (spellCast)
  // The 20-23 decks, chunk 2 (Planeswalker Party, Tricky Terrain)
  BEACON_LOYALTY: /^this artifact enters with (\w+) loyalty counters on it\.?$/i, // Gatewatch Beacon (nearEnters)
  ONAKKE: /^creatures can't attack planeswalkers you control unless their controller pays \{1\} for each creature they control that's attacking a planeswalker you control\.?$/i, // (not applied)
  SARKHAN_GUARD: /^whenever a creature attacks you or a planeswalker you control, each dragon you control deals (\d+) damage to that creature\.?$/i, // (nearAttack: the defending side's)
  OATH_TEFERI: /^you may activate the loyalty abilities of planeswalkers you control twice each turn rather than only once\.?$/i, // (app.js: loyaltyTwice)
  WANDERER: /^prevent all noncombat damage that would be dealt to you and other permanents you control\.?$/i, // (not applied)
  OMO_LANDS: /^each land with an everything counter on it is every land type in addition to its other types\.?$/i, // (not applied)
  OMO_CREATURES: /^each nonland creature with an everything counter on it is every creature type\.?$/i, // (refreshGrants: changeling)
  DESERT_WARFARE: /^whenever you sacrifice a desert and whenever a desert card is put into your graveyard from your hand or library, put that card onto the battlefield under your control at the beginning of your next end step\.?$/i, // (cardMoved, nearPhase)
  FROGANTUA: /^this creature gets \+10\/\+10 for each player who has lost the game\.?$/i, // (two players: never)
  PLANAR_NEXUS: /^this land is every nonbasic land type\.?$/i, // (isDesert, isA gate)
  MANA_REFLECTION: /^if you tap a permanent for mana, it produces twice as much of that mana instead\.?$/i, // (manaTapped)
  COPY_LAND: /^you may have this (?:enchantment|land) enter(?: tapped)? as a copy of any land on the battlefield(?:, except it's an enchantment in addition to its other types)?\.?$/i, // Copy Land, Vesuva (nearEnters)
  DARK_DEPTHS: /^when (?:dark depths|this land) has no ice counters on it, sacrifice it\. if you do, create marit lage, a legendary 20\/20 black avatar creature token with flying and indestructible\.?$/i, // (the ice counter effect)
  // The 20-23 decks, chunk 1 (Revenant Recon, Eldrazi Incursion)
  SURVEIL_WATCH: /^whenever you surveil( for the first time each turn)?, (.+?)\.?$/i, // Mirko, Copy Catchers, Whispering Snitch (surveiled)
  GRAVE_FIFTEEN: /^there are (\w+) or more cards in your graveyard\.?$/i, // Case of the Shifting Visage's "to solve" (nearPhase: solved)
  END_STEP_FLASH: /^during each opponent's end step, you may cast spells as though they had flash\.?$/i, // (timing isn't kept)
  WATCHER_HOURS: /^whenever you remove a time counter from this card while it's exiled, (surveil \w+)\.?$/i, // (timeRemoved)
  DUSKMANTLE: /^you may play lands and cast spells from among cards in your graveyard you've surveilled this turn\. if you cast a spell this way, you pay life equal to its mana value rather than paying its mana cost\.?$/i, // (graveCast, landsFromGrave)
  TAIL_WATCH: /^whenever one or more creature cards are put into your graveyard from your library, (investigate)\.?$/i, // Unshakable Tail (milled, surveiled)
  ENHANCED_SURVEIL: /^you may look at an additional (\w+) cards each time you surveil\.?$/i, // (the surveil effect)
  NECRO_FLASH: /^you may cast this spell as though it had flash\. if you cast it any time a sorcery couldn't have been cast, the controller of the permanent it becomes sacrifices it at the beginning of the next cleanup step\.?$/i, // (timing isn't kept)
  TWINS_BLOODTHIRST: /^each other colorless creature you control has bloodthirst (\d+)\.?$/i, // (not applied)
  KOZ_RETURN: /^whenever you cast an eldrazi creature spell with mana value (\d+) or greater, you may exile this card from your graveyard\. if you do, this card deals (\d+) damage to each creature\.?$/i, // (spellCast)
  ENDBRINGER: /^untap this creature during each other player's untap step\.?$/i, // (upkeepSuspend)
  MYSTIC_FORGE: /^you may cast artifact spells and colorless spells from the top of your library\.?$/i, // (topCastable)
  TITANS_VANGUARD: /^when you cast this spell and whenever this creature attacks, (put a \+1\/\+1 counter on each colorless creature you control)\.?$/i, // (spellCast, nearAttack)
  // Miracle Worker, Maestros Massacre, Timeless Wisdom
  AMINATOU: /^each enchantment card in your hand has miracle\. its miracle cost is equal to its mana cost reduced by \{4\}\.?$/i, // (opponentActed's draw: miracle)
  MASTER_ESCAPE: /^each enchantment card in your graveyard has escape\. the escape cost is equal to the card's mana cost plus exile three other cards from your graveyard\.?$/i, // The Master of Keys (escapeOf)
  ARCADE: /^nonland permanents you control and permanent spells you control are enchantments in addition to their other types\.?$/i, // Secret Arcade (staticExtra: creatures only)
  STUN_LOCK: /^stun counters can't be removed from permanents your opponents control\.?$/i, // (not applied)
  CELLAR_DISCOUNT: /^each spell you cast that's an? (\w+), (\w+), or (\w+) costs \{(\d+)\} less to cast\.?$/i, // Ancient Cellarspawn (selfDiscount)
  CELLARSPAWN: /^whenever you cast a spell, if the amount of mana spent to cast it was less than its mana value, target opponent loses life equal to the difference\.?$/i, // (spellCast)
  ACCESS_MAZE: /^once during each of your turns, you may cast a spell from your hand by paying life equal to its mana value rather than paying its mana cost\.?$/i, // (costChoices)
  MIRRORMADE: /^you may have this (?:enchantment|artifact) enter as a copy of any artifact or enchantment on the battlefield\.?$/i, // (nearEnters)
  MULTIVERSE_TOP: /^you may play lands and cast spells from the top of your library\.?$/i, // One with the Multiverse (topCastable, landsFromTop)
  MULTIVERSE_FREE: /^once during each of your turns, you may cast a spell from your hand or the top of your library without paying its mana cost\.?$/i, // (costChoices)
  ARVINOX: /^(?:arvinox|this creature)(?:, the mind flail)? isn't a creature unless you control three or more permanents you don't own\.?$/i, // (staticExtra: can't attack or block)
  ATHREOS_COIN: /^whenever a creature with a coin counter on it dies or is put into exile, return that card to the battlefield under your control\.?$/i, // (nearDied: dies only)
  PARNESSE_TAX: /^whenever you or a permanent you control becomes the target of a spell or ability an opponent controls, counter that spell or ability unless that player pays (\d+) life\.?$/i, // (spellTargeted: they always pay)
  PARNESSE_COPY: /^whenever you copy a spell, up to one target opponent may also copy that spell\. they may choose new targets for that copy\.?$/i, // (the opponent never copies)
  ANHELO: /^the first instant or sorcery spell you cast each turn has casualty (\d+)\.?$/i, // (costChoices)
  KICK_COUNTERS: /^if this creature was kicked, it enters with (\w+) \+1\/\+1 counters on it\.?$/i, // Skyclave Shade (nearEnters)
  SKYCLAVE: /^whenever a land you control enters, if this card is in your graveyard and it's your turn, you may cast it from your graveyard this turn\.?$/i, // (landEnteredNow)
  BRALLIN: /^whenever you discard a card, put a \+1\/\+1 counter on (?:brallin|this creature|.+?) and it deals (\d+) damage to each opponent\.?$/i, // (discardWatch)
  SPIRIT_CAIRN: /^whenever a player discards a card, you may pay ((?:\{[^}]+\})+)\. if you do, (create .+?)\.?$/i, // (discardWatch: either table)
  AKIM: /^whenever you create one or more tokens for the first time each turn, (create .+?)\.?$/i, // (enterTrigger)
  CYCLE_FIRST: /^whenever you cycle another card for the first time each turn, (create .+?)\.?$/i, // Valiant Rescuer (cycled)
  SAVAI: /^whenever you cycle a card, you may pay ((?:\{[^}]+\})+)\. when you do, (?:savai thundermane|this creature) deals (\d+) damage to target creature and you gain (\d+) life\.?$/i, // (cycled)
  CRYSTAL_RESONANCE: /^whenever you cycle a card, you may have this enchantment become a copy of another target permanent until your next turn, except it has this ability\.?$/i, // (not applied)
  ASTRAL_DRIFT: /^whenever you cycle this card or cycle another card while this enchantment is on the battlefield, you may exile target creature\. if you do, return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i, // (cycled)
  LIGHTNING_RIFT: /^whenever a player cycles a card, you may pay ((?:\{[^}]+\})+)\. if you do, (?:this enchantment|lightning rift) deals (\d+) damage to any target\.?$/i, // (cycled: your cycling only)
  SPELLPYRE: /^at the beginning of each end step, if you cycled two or more cards this turn, return this card from your graveyard to your hand\.?$/i, // (nearPhase)
  FREE_CYCLE_FIRST: /^you may pay \{0\} rather than pay the cycling cost of the first card you cycle each turn\.?$/i, // Gavi (handAbilities)
  FREE_CYCLE_SEVEN: /^as long as you have seven or more cards in hand, you may pay \{0\} rather than pay cycling costs\.?$/i, // New Perspectives (handAbilities)
  LAND_CYCLING: /^each land card in your hand has cycling ((?:\{[^}]+\})+)\.?$/i, // Tectonic Reformation (handAbilities)
  SARCOPHAGUS: /^you may cast spells that have a cycling ability from your graveyard\.?$/i, // Abandoned Sarcophagus (graveCast)
  SARCOPHAGUS_EXILE: /^if a card that has a cycling ability would be put into your graveyard from anywhere and it wasn't cycled, exile it instead\.?$/i, // (not applied)
  // The twenty 16-20 decks, chunk 4
  DOOMGUIDE: /^each creature card in your graveyard that's a cleric, rogue, warrior, and\/or wizard has unearth \{1\}\{b\}\.?$/i, // (not offered)
  BALDRIC: /^equipped creature has lifelink if you control a cleric, deathtouch if you control a rogue, haste if you control a warrior, and flying if you control a wizard\.?$|^as long as you have a full party, prevent all damage that would be dealt to equipped creature\.?$/i, // Multiclass Baldric (staticExtra)
  BANON_PRAY: /^once during each of your turns, you may cast a creature spell from among cards in your graveyard that were put there from anywhere other than the battlefield this turn\.?$/i, // (not applied)
  CYAN: /^whenever one or more creature cards leave your graveyard, put a \+1\/\+1 counter on (?:cyan|this creature|.+?)\.?$/i, // (cardMoved)
  EDGAR: /^once during each of your turns, you may cast an artifact spell from your graveyard\. if you cast a spell this way, that artifact enters tapped\.?$/i, // (graveCast)
  SABIN: /^blitz\s*[—-]\s*(?:\{[^}]+\})+, discard a card\.?$|^you may cast this card from your graveyard using its blitz ability\.?$/i, // (not offered)
  COIN_WIN: /^whenever you win a coin flip, (create .+?)\.?$/i, // Setzer (the flip effect)
  TRIAD: /^as long as there are fewer than eight cards in your graveyard, (?:the warring triad|this creature) isn't a creature\.?$/i, // (staticExtra: can't attack or block)
  SLIVER_LEGEND: /^the "legend rule" doesn't apply to slivers you control\.?$/i,
  SLIVER_ENCORE: /^each sliver creature card in your graveyard has encore \{x\}, where x is its mana value\.?$/i, // (encoreOf)
  HATCHERY: /^each sliver spell you cast has replicate\. the replicate cost is equal to its mana cost\.?$/i, // (not applied)
  SLIVER_HIT: /^whenever a sliver deals combat damage to a player, its controller may (draw a card|create .+?)\.?$/i, // Synapse, Brood Sliver (nearHits)
  DIFFUSION: /^whenever a sliver creature you control becomes the target of a spell or ability an opponent controls, counter that spell or ability unless its controller pays \{\d+\}\.?$/i, // (staticExtra: ward)
  QUICK_SLIVER: /^any player may cast sliver spells as though they had flash\.?$/i, // (not applied)
  SOWER: /^as this creature enters, choose two players\.?$|^whenever damage is dealt to one of the chosen players, the other chosen player also loses that much life\.?$/i, // Sower of Discord (two players: not applied)
  COMMANDER_NINJUTSU: /^commander ninjutsu (?:\{[^}]+\})+$/i, // (not offered)
  WAYTA: /^if a creature you control being dealt damage causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i, // (not applied)
  WRATHFUL_RAPTORS: /^whenever an? (\w+) you control is dealt damage, it deals that much damage to any target that isn't an? \1\.?$/i, // (creatureDamaged)
  TEMPLE_ALTISAUR: /^if a source would deal damage to another dinosaur you control, prevent all but 1 of that damage\.?$/i, // (not applied)
  REGAL_BEHEMOTH: /^whenever you tap a land for mana while you're the monarch, add an additional one mana of any color\.?$/i, // (manaTapped)
  ARMASAUR: /^whenever an opponent activates an ability of a creature or land that isn't a mana ability, (?:you may )?draw a card\.?$/i, // (not applied)
  // The twenty 16-20 decks, chunk 3
  KAALIA: /^whenever (?:kaalia|this creature) attacks an opponent, (?:you may )?put an angel, demon, or dragon creature card from your hand onto the battlefield tapped and attacking that opponent\.?$/i, // (nearAttack)
  ANGELIC_ARBITER: /^each opponent who (?:cast a spell this turn can't attack with creatures|attacked with a creature this turn can't cast spells)\.?$/i, // Angelic Arbiter (not applied)
  STRIFE: /^as this creature enters, each player chooses war or peace\.?$|^creatures controlled by players who chose (?:war|peace) get \+\d\/\+\d\.?$/i, // Archangel of Strife (nearEnters, refreshGrants)
  BASANDRA: /^players can't cast spells during combat\.?$/i, // (not applied)
  RIGHTEOUS_CAUSE: /^whenever a creature attacks, you gain 1 life\.?$/i, // (attackWatch: anyone's attackers)
  STRANGLEHOLD: /^your opponents can't search libraries\.?$/i, // (not applied)
  KIANNE: /^as long as (?:kianne|this creature)'s power is (?:even|odd), you may cast (?:non)?creature spells as though they had flash\.?$/i, // (not applied)
  CURATOR: /^colorless creatures you control enter with two additional \+1\/\+1 counters on them\.?$/i, // Curator Beastie (nearEnters)
  EXP_LAB: /^when you unlock this door, manifest dread, then put two \+1\/\+1 counters and a trample counter on that creature\.?$/i, // Experimental Lab (nearEnters: as the Room enters)
  SKITTERSPIKE: /^whenever this creature attacks, blocks, or becomes the target of a spell, it deals damage equal to its power to each opponent\.?$/i, // (nearAttack, spellTargeted)
  SKAAB_COST: /^as an additional cost to cast this spell, exile three creature cards from your graveyard\.?$/i, // (not paid)
  ASHAYA: /^nontoken creatures you control are forest lands in addition to their other types\.?$/i, // (not applied)
  TURNED_UP: /^whenever you turn a permanent face up, put a \+1\/\+1 counter on it\.?$/i, // Growing Dread (turnUp)
  GRAZILAXX: /^whenever a creature you control becomes blocked, (?:you may )?return it to its owner's hand\.?$/i, // (not applied)
  EXPLOIT: /^exploit$|^when this creature exploits a creature, counter target spell, activated ability, or triggered ability\.?$/i, // Overcharged Amalgam (not used)
  SLUDGE: /^non-horror creatures with slime counters on them lose all abilities and have base power and toughness 2\/2\.?$/i, // (refreshGrants)
  NIHILITH: /^whenever a card is put into an opponent's graveyard from anywhere, if this card is suspended, (?:you may )?remove a time counter from this card\.?$/i, // (cardMoved)
  REVOKER: /^as this creature enters, choose a nonland card name\.?$|^activated abilities of sources with the chosen name can't be activated\.?$/i, // (not applied)
  MANGLER_COST: /^as an additional cost to cast this spell, sacrifice a creature, discard a card, or pay 4 life\.?$/i, // (not paid)
  ZELLIX: /^(?:.+? — )?whenever a player mills one or more creature cards, you (create .+?)\.?$/i, // (milled)
  SEVINNE_PREVENT: /^prevent all damage that would be dealt to (?:sevinne|this creature)\.?$/i, // (staticExtra: indestructible)
  SEVINNE_COPY: /^whenever you cast your first instant or sorcery spell from your graveyard each turn, copy that spell\. you may choose new targets for the copy\.?$/i, // (spellCast)
  ELSHA: /^you may cast noncreature spells from the top of your library\. if you cast a spell this way, you may cast it as though it had flash\.?$/i, // (topCastable)
  PRAMIKON: /^each player may attack only the nearest opponent in the chosen direction and planeswalkers controlled by that opponent\.?$/i, // (two players)
  GRAVE_CAST_WATCH: /^whenever you cast a spell from your graveyard, (.+?)\.?$/i, // Thalia's Geistcaller, Secrets of the Dead, Burning Vengeance (spellCast)
  NALIA_TOP: /^you may cast cleric, rogue, warrior, and wizard spells from the top of your library\.?$/i, // (topCastable)
  CALC_LICH: /^whenever a creature attacks one of your opponents, that player loses 1 life\.?$/i, // Calculating Lich (attackWatch)
  VALIANT: /^this spell costs \{1\} less to cast for each creature type among creatures you control\. this effect can't reduce the amount of mana this spell costs by more than \{5\}\.?$/i, // (selfDiscount)
  TERRAMANCER: /^(?:.+? — )?whenever one or more lands enter under an opponent's control without being played, (?:you may )?search your library for a plains card, put it onto the battlefield tapped, then shuffle\. do this only once each turn\.?$/i, // (landEnteredNow)
  // The twenty 16-20 decks, chunk 2
  TITANIA: /^you may play forests from your graveyard\.?$/i, // (landsFromGrave)
  MUTILATOR_COST: /^as an additional cost to cast this spell, sacrifice a creature or enchantment\.?$/i, // Vile Mutilator (not paid)
  GROVEDANCER: /^whenever a land card is put into your graveyard from anywhere, you gain 1 life\.?$/i, // Skola Grovedancer (cardMoved)
  SEFRIS: /^whenever one or more creature cards are put into your graveyard from anywhere, venture into the dungeon\. this ability triggers only once each turn\.?$/i, // (cardMoved)
  DUNGEON_DONE: /^(?:.+? — )?whenever you complete a dungeon, (.+?)\.?$/i, // Sefris, Loot Dispute (venture)
  PHANTASMAL: /^you may have this creature enter as a copy of any creature on the battlefield, except it's an illusion in addition to its other types and it has "when this creature becomes the target of a spell or ability, sacrifice it\."\.?$/i, // (nearEnters)
  NIHILOOR_ATTACK: /^whenever you attack with a creature an opponent owns, you gain 2 life and that player loses 2 life\.?$/i, // (nearAttack)
  ROD_ABSORB: /^whenever a player casts an instant or sorcery spell, exile it instead of putting it into a graveyard as it resolves\.?$/i, // Rod of Absorption (spellCast)
  WAND_ORCUS: /^whenever equipped creature attacks or blocks, it and (\w+?)s you control gain deathtouch until end of turn\.?$/i, // (nearAttack)
  PATHLIGHTER: /^creatures you control can't be blocked except by legendary creatures\.?$/i, // (staticExtra)
  HAMA: /^room abilities of dungeons you own trigger an additional time\.?$/i, // (venture)
  ACADEMY_ELITE: /^this creature enters with x \+1\/\+1 counters on it, where x is the number of instant and sorcery cards in all graveyards\.?$/i, // (nearEnters)
  GUILTFEEDER: /^whenever this creature attacks and isn't blocked, defending player loses 1 life for each card in their graveyard\.?$/i, // (nearAttack: as it attacks)
  BURGEONING: /^whenever an opponent plays a land, (?:you may )?put a land card from your hand onto the battlefield\.?$/i, // (landEnteredNow)
  WASTE_NOT: /^whenever an opponent discards an? (creature|land|noncreature, nonland) card, (.+?)\.?$/i, // (discardWatch: the other side's)
  MOROPHON: /^spells of the chosen type you cast cost \{w\}\{u\}\{b\}\{r\}\{g\} less to cast\. this effect reduces only the amount of colored mana you pay\.?$/i, // (selfDiscount: read as generic)
  ARCANE_ADAPTATION: /^creatures you control are the chosen type in addition to their other types\. the same is true for creature spells you control and creature cards you own that aren't on the battlefield\.?$/i, // (staticExtra)
  MAGDA_TAP: /^whenever an? (\w+) you control becomes tapped, (create .+?)\.?$/i, // Magda (nearAttack: attackers that tap)
  MORITTE: /^you may have (?:moritte|this creature) enter as a copy of a permanent you control, except it's legendary and snow in addition to its other types and, if it's a creature, it enters with two additional \+1\/\+1 counters on it and has changeling\.?$/i, // (nearEnters)
  RUKARUMEL: /^slivers you control and nontoken creatures you control are the chosen type in addition to their other creature types\. the same is true for creature spells you control and creature cards you own that aren't on the battlefield\.?$/i, // (staticExtra)
  TAZRI: /^this spell costs \{1\} less to cast for each creature in your party\.?$/i, // (selfDiscount)
  MARINER: /^whenever you or a permanent you control becomes the target of a spell or ability an opponent controls, counter that spell or ability unless its controller pays \{\d+\}\.?$/i, // Unsettled Mariner (staticExtra: ward)
  FALDORN: /^whenever you cast a spell from exile or a land you control enters from exile, (create .+?)\.?$/i, // (spellCast, cardMoved)
  VIVIEN_FLASH: /^you may cast creature spells as though they had flash\.?$/i,
  AURORA: /^whenever you cast a spell with cascade, return this card from your graveyard to your hand\.?$/i, // Aurora Phoenix (spellCast)
  BONECRUSHER: /^whenever this creature becomes the target of a spell, this creature deals 2 damage to that spell's controller\.?$/i, // (spellTargeted)
  LOVESTRUCK: /^this creature can't attack unless you control a 1\/1 creature\.?$/i, // (staticExtra)
  NALFESHNEE: /^whenever you cast a spell from exile, copy it\. you may choose new targets for the copy\. if it's a permanent spell, the copy gains haste and "at the beginning of the end step, sacrifice this permanent\."\.?$/i, // (spellCast)
  TLINCALLI: /^once each turn, you may pay \{0\} rather than pay the mana cost for a creature spell you cast from exile\.?$/i, // (costChoices; the once a turn isn't kept)
  // The twenty 16-20 decks, chunk 1
  KALAMAX_COPY: /^whenever you copy an instant spell, put a \+1\/\+1 counter on (?:kalamax|this creature|.+?)\.?$/i, // (spellCast)
  HALDAN: /^you may play lands and cast noncreature spells from among cards you exiled that have fetch counters on them, and you may spend mana as though it were mana of any color to cast those spells\.?$/i, // (Pako's effect marks them playable)
  DJINN_REPLICATE: /^each instant and sorcery spell you cast has replicate\. the replicate cost is equal to its mana cost\.?$/i, // (not applied)
  WORT_CONSPIRE: /^each red or green instant or sorcery spell you cast has conspire\.?$/i, // (not applied)
  TWINNING: /^if you would copy a spell one or more times, instead copy it that many times plus an additional time\. you may choose new targets for the additional copy\.?$/i, // (not applied)
  KESS: /^once during each of your turns, you may cast an instant or sorcery spell from your graveyard\. if a spell cast this way would be put into your graveyard, exile it instead\.?$/i, // (graveCast)
  MAIRSIL: /^(?:mairsil|this creature) has all activated abilities of all cards you own in exile with cage counters on them\. you may activate each of those abilities only once each turn\.?$/i, // (staticExtra lines; the once a turn isn't kept)
  PORTAL_MAGE: /^when this creature enters during the declare attackers step, (?:you may )?reselect which player or permanent target attacking creature is attacking\.?$/i, // (two players: nothing)
  BODY_DOUBLE: /^you may have this creature enter as a copy of any creature card in a graveyard\.?$/i, // (nearEnters)
  FLASH_TAX: /^you may cast this spell as though it had flash if you pay \{\d+\} more to cast it\.?$/i, // Harbinger of the Tides (not offered)
  KROS: /^whenever you put one or more counters on a creature you don't control, tap that creature and goad it\. it gains trample until your next turn\.?$/i, // (countersPut on your turn)
  DENRY_ENTERS: /^(?:denry klin|this creature) enters with your choice of a \+1\/\+1, first strike, or vigilance counter on it\.?$/i, // (nearEnters: +1/+1)
  MAVERICK: /^whenever this creature deals combat damage to a player or dies, proliferate\.?$/i, // Park Heights Maverick (nearHits, nearDied)
  SKYBOON: /^whenever a creature with a counter on it attacks one of your opponents, that creature gains flying until end of turn\.?$/i, // (nearAttack)
  MIMEOMANCER: /^at the beginning of your upkeep, (?:you may )?put a feather counter on target creature\. if you do, that creature has base power and toughness 3\/1 and has flying for as long as it has a feather counter on it\.?$/i, // (staticExtra: feathered creatures)
  TOOLKIT_ENTERS: /^this artifact enters with a \+1\/\+1 counter, a flying counter, a deathtouch counter, and a shield counter on it\.?$/i, // Agent's Toolkit (nearEnters)
  ICHORCLAW: /^whenever this creature becomes blocked, it gets \+(\d+)\/\+(\d+) until end of turn\.?$/i, // (blockWatch: any block)
  NORN_DECREE_HIT: /^whenever one or more creatures an opponent controls deal combat damage to you, that opponent gets a poison counter\.?$/i, // (nearHits)
  NORN_DECREE_ATTACK: /^whenever a player attacks, if one or more players being attacked are poisoned, the attacking player draws a card\.?$/i, // (attackWatch)
  GRAFTED: /^whenever this equipment becomes unattached from a permanent, sacrifice that permanent\.?$/i, // (not applied)
  NORN_ANNEX: /^creatures can't attack you or planeswalkers you control unless their controller pays \{w\/p\} for each of those creatures\.?$/i, // (barredFromYou: Opp doesn't pay)
  RENDMAW: /^when (?:rendmaw|this creature) enters and whenever you play a card with two or more card types, each player creates a tapped 2\/2 black bird creature token with flying\. the tokens are goaded for the rest of the game\.?$/i, // (nearEnters, spellCast)
  DEMON_COVENANT_ATTACK: /^whenever one or more (\w+?)s you control attack a player, you draw a card and lose 1 life\.?$/i, // (nearAttack)
  INTO_THE_PIT: /^you may cast spells from the top of your library by sacrificing a nonland permanent in addition to paying their other costs\.?$/i, // (not offered)
  CISTERN: /^whenever one or more cards are put into your graveyard from your library, each opponent loses 1 life for each card type among those cards\.?$/i, // Polluted Cistern (milled)
  OUBLIETTE: /^when you unlock this door, mill three cards, then return a creature card from your graveyard to the battlefield\.?$/i, // (rooms: the other door isn't unlocked)
  // The 16-17 cards left decks, second half
  FLAYER: /^whenever this creature or another creature enters from your graveyard, that creature deals damage equal to its power to any target\.?$/i, // Flayer of the Hatebound (cardMoved)
  GORGON_RECLUSE: /^whenever this creature blocks or becomes blocked by a nonblack creature, destroy that creature at end of combat\.?$/i, // (blockWatch: its block)
  FOOLS_WISDOM: /^whenever enchanted player draws a card, they lose 2 life and you gain 2 life\.?$/i, // Curse of Fool's Wisdom (opponentActed)
  TROVE_LANDS: /^you may play lands from among cards exiled with this enchantment\.?$/i, // Hedonist's Trove (nearEnters: playable)
  TROVE_SPELLS: /^you may cast spells from among cards exiled with this enchantment\. you can't cast more than one spell this way each turn\.?$/i,
  KARAZIKAR_OTHER: /^whenever an opponent attacks another one of your opponents, you and the attacking player each draw a card and lose 1 life\.?$/i, // (two players: never)
  LORCAN: /^whenever a creature card is put into an opponent's graveyard from anywhere, you may pay life equal to its mana value\. if you do, put it onto the battlefield under your control\. it's a warlock in addition to its other types\.?$/i, // (cardMoved)
  LORCAN_EXILE: /^if a warlock you control would die, exile it instead\.?$/i, // (nearDied: after it dies)
  FIENDLASH: /^whenever equipped creature is dealt damage, it deals damage equal to its power to target player or planeswalker\.?$/i, // (creatureDamaged)
  SHARE_SPOILS: /^when this enchantment enters and whenever an opponent loses the game, exile the top card of each player's library\.?$/i, // Share the Spoils (nearEnters)
  SHARE_PLAY: /^during each player's turn, that player may play a land or cast a spell from among cards exiled with this enchantment, and they may spend mana as though it were mana of any color to cast that spell\. when they do, exile the top card of their library\.?$/i, // (your exiled card: playable)
  WILD_MAGIC: /^the first spell you cast from exile each turn has cascade\.?$/i, // Wild-Magic Sorcerer (spellCast)
  ENDREK_LIMIT: /^when you control (\w+) or more (\w+?)s, sacrifice (?:endrek sahr|this creature|.+?)\.?$/i, // (grantsOnce)
  PLAGUE_BOILER: /^when this artifact has (\w+) or more (\w+) counters on it, sacrifice it\. if you do, destroy all nonland permanents\.?$/i, // (grantsOnce)
  WIDESPREAD_PANIC: /^whenever a spell or ability causes its controller to shuffle their library, that player puts a card from their hand on top of their library\.?$/i, // (not applied)
  MIZZIX_EXP: /^whenever you cast an instant or sorcery spell with mana value greater than the number of experience counters you have, you get an experience counter\.?$/i, // (spellCast)
  MIZZIX_DISCOUNT: /^instant and sorcery spells you cast cost \{1\} less to cast for each experience counter you have\.?$/i, // (selfDiscount)
  GIGANTOPLASM: /^you may have this creature enter as a copy of any creature on the battlefield, except it has "\{x\}: this creature has base power and toughness x\/x\."\.?$/i, // (nearEnters)
  MELEK_TOP: /^you may cast instant and sorcery spells from the top of your library\.?$/i, // (topCastable)
  MELEK_COPY: /^whenever you cast an instant or sorcery spell from your library, copy it\. you may choose new targets for the copy\.?$/i, // (spellCast)
  SEAL_CHOOSE: /^as this artifact enters, choose two colors\.?$/i, // Seal of the Guildpact (nearEnters)
  SEAL: /^each spell you cast costs \{1\} less to cast for each of the chosen colors it is\.?$/i, // (selfDiscount)
  SKY_TYRANT: /^when a source an opponent controls deals damage to you, sacrifice this enchantment\. if you do, (create .+?)\.?$/i, // Awaken the Sky Tyrant (damagePlayer, dealtDamage)
  THOUGHT_REFLECTION: /^if you would draw a card, draw two cards instead\.?$/i, // (drawInstead)
  ANOWON: /^whenever one or more (\w+?)s you control deal combat damage to a player, that player mills a card for each 1 damage dealt to them\. if the player mills at least one creature card this way, you draw a card\.?$/i, // (nearHits)
  LAZAV: /^whenever a creature card is put into an opponent's graveyard from anywhere, you may have (?:lazav|this creature|.+?) become a copy of that card, except its name is .+?, it's legendary in addition to its other types, and it has hexproof and this ability\.?$/i, // (cardMoved)
  MARANG: /^you may cast this card from your graveyard as long as you control a (\w+) or (\w+) permanent\.?$/i, // Marang River Prowler (graveCast)
  STINKDRINKER: /^whenever an? (\w+) you control attacks and isn't blocked, it gets \+(\d+)\/\+(\d+) until end of turn\.?$/i, // (nearAttack: as it attacks)
  // The 16-17 cards left decks (Adaptive Enchantment … Sneak Attack), first half
  ELDERWOOD: /^spells you cast that target this creature cost \{\d+\} less to cast\.?$/i, // (not applied)
  FINEST_HOUR: /^whenever a creature you control attacks alone, if it's the first combat phase of the turn, untap that creature\. after this phase, there is an additional combat phase\.?$/i, // (nearAttack)
  RIGHTEOUS_DRAW: /^at the beginning of the draw step of enchanted creature's controller, that player draws an additional card\.?$/i, // Righteous Authority (nearPhase)
  BLADEMASTER: /^other creatures you control get \+1\/\+1 for each aura and equipment attached to this creature\.?$/i, // Heavenly Blademaster (staticExtra)
  INVOCATION: /^you may have this enchantment enter as a copy of an enchantment you control, except it has "at the beginning of your upkeep, you may exile this enchantment\. if you do, return it to the battlefield under its owner's control\."\.?$/i, // Estrid's Invocation (nearEnters; no upkeep flicker)
  MYTH_DISCOUNT: /^your commander costs \{1\} less to cast for each time it's been cast from the command zone this game\.?$/i, // (not applied)
  MYTH_DRAW: /^whenever your commander is put into the command zone from anywhere, draw a card\.?$/i, // Myth Unbound (cardMoved)
  RAVENOUS_SLIME: /^if a creature an opponent controls would die, instead exile it and put a number of \+1\/\+1 counters equal to that creature's power on this creature\.?$/i, // (nearDied: after it dies)
  ARIX_LAND: /^as long as (?:arixmethes|this creature) has a slumber counter on it, it's a land\.?$/i, // (staticExtra: can't attack or block)
  SCALELORD: /^whenever an? (\w+) you control becomes the target of a spell or ability an opponent controls, destroy target nonland permanent that player controls\.?$/i, // Scalelord Reckoner (applyTarget)
  BONEYARD_SCOURGE: /^whenever an? (\w+) you control dies while this card is in your graveyard, (?:you may )?pay ((?:\{[^}]+\})+)\. if you do, return this card from your graveyard to the battlefield\.?$/i, // (nearDied)
  TAIGAM_STATIC: /^instant, sorcery, and dragon spells you control can't be countered\.?$/i, // (not applied)
  ORATOR_COST: /^as an additional cost to cast this spell, you may reveal an? \w+ card from your hand\.?$/i, // (not paid)
  FIST_OF_SUNS: /^you may pay \{w\}\{u\}\{b\}\{r\}\{g\} rather than pay the mana cost for spells you cast\.?$/i, // (costChoices)
  SIEGE_DRAGONS: /^spells your opponents cast that target you or a permanent you control cost \{\d+\} more to cast\.?$/i, // Monastery Siege (not applied)
  VALGAVOTH: /^whenever an opponent loses life for the first time during each of their turns, put a \+1\/\+1 counter on (?:valgavoth|this creature|.+?) and draw a card\.?$/i, // (lifeChanged)
  LORD_OF_PAIN: /^whenever a player casts their first spell each turn, choose another target player\. (?:the lord of pain|this creature|.+?) deals damage equal to that spell's mana value to the chosen player\.?$/i, // (spellCast)
  BARBFLARE: /^whenever a player taps a land for mana, if this creature is tapped, that player adds one mana of any type that land produced\. then that land deals 1 damage to that player\.?$/i, // Barbflare Gremlin (manaTapped)
  CORRIDOR: /^when you unlock this door, ((?:create|this room deals|return up to one|tap up to one|draw three cards|search your library for a room card|surveil \d+|manifest dread)(?:[ ,.].*)?)$/i, // Spiked Corridor (nearEnters: as the Room enters)
  TORTURE_PIT: /^if a source you control would deal noncombat damage to an opponent, it deals that much damage plus 2 instead\.?$/i, // (damagePlayer)
  RAKDOS_CAST: /^you can't cast (?:rakdos|this spell) unless an opponent lost life this turn\.?$/i, // (not checked)
  RAKDOS_DISCOUNT: /^creature spells you cast cost \{1\} less to cast for each 1 life your opponents have lost this turn\.?$/i, // (selfDiscount)
  FEAR_BURNING: /^(?:.+? — )?whenever a source you control deals noncombat damage to an opponent, if there are four or more card types among cards in your graveyard, this creature deals that amount of damage to target creature that player controls\.?$/i, // Fear of Burning Alive (damagePlayer)
  RAYAMI_EXILE: /^if a nontoken creature would die, exile that card with a blood counter on it instead\.?$/i, // (nearDied: after it dies)
  RAYAMI_KW: /^as long as an exiled creature card with a blood counter on it has flying, (?:rayami|this creature|.+?) has flying\. the same is true for .+\.?$/i, // (staticExtra)
  SPONGE_ENTERS: /^this creature enters with a number of \+1\/\+1 counters on it equal to the greatest number of cards an opponent has drawn this turn\.?$/i, // Thought Sponge (nearEnters)
  VESUVAN: /^as this creature enters or is turned face up, you may choose another creature on the battlefield\. if you do, until this creature is turned face down, it becomes a copy of that creature, except it has "at the beginning of your upkeep, you may turn this creature face down\."\.?$/i, // (nearEnters)
  GIFT_DOOM: /^as this aura is turned face up, you may attach it to a creature\.?$/i, // (not applied)
  ARCHFIEND_SPITE: /^whenever a source an opponent controls deals damage to this creature, that source's controller loses that much life unless they sacrifice that many permanents of their choice\.?$/i, // (creatureDamaged: Opp loses the life)
  BONE_MISER: /^whenever you discard an? (creature|land|noncreature, nonland) card, (.+?)\.?$/i, // (discardWatch)
  KRRIK: /^for each \{b\} in a cost, you may pay 2 life rather than pay that mana\.?$/i, // (not applied)
  SKYFIRE: /^when you cast your commander, return this card from your graveyard to the battlefield\.?$/i, // Skyfire Phoenix (spellCast)
  // Symbiotic Swarm
  CAIRN: /^as long as a creature card with flying is in a graveyard, this creature has flying\. the same is true for .+\.?$/i, // Cairn Wanderer (staticExtra)
  SOULFLAYER: /^if a creature card with flying was exiled with this creature's delve ability, this creature has flying\. the same is true for .+\.?$/i, // (staticExtra: the creature cards in your exile)
  ARCHON_CHOOSE: /^as this creature enters, choose artifact, enchantment, instant, sorcery, or planeswalker\.?$/i, // Archon of Valor's Reach (nearEnters)
  ARCHON_BAN: /^players can't cast spells of the chosen type\.?$/i, // (oppMayCast: Opp's spells)
  // Graveyard Overdrive, Spirit Squadron
  DISA: /^whenever a (\w+) permanent card is put into your graveyard from anywhere other than the battlefield, put it onto the battlefield\.?$/i, // (cardMoved)
  CORAM_PLAY: /^during each of your turns, you may play a land and cast a spell from among cards in graveyards that were put there from libraries this turn\.?$/i, // (cardMoved: your own milled cards, graveOkTurn)
  SAWHORN: /^if a source would deal damage to the chosen player or a permanent they control, it deals double that damage instead\.?$/i, // Sawhorn Nemesis (damagePlayer: the opponent)
  MAGMARCH: /^whenever you cast an instant or sorcery spell that targets only a single nonland permanent an opponent controls, if another opponent controls one or more nonland permanents that spell could target, choose one of those permanents\. copy that spell\. the copy targets the chosen permanent\.?$/i, // (two players: never)
  GRIST_CREATURE: /^as long as (?:grist|.+?) isn't on the battlefield, it's a 1\/1 insect creature in addition to its other types\.?$/i, // (not applied)
  ALTAR_GOYF: /^whenever a creature you control attacks alone, it gets \+x\/\+x until end of turn, where x is the number of card types among cards in all graveyards\.?$/i, // (nearAttack)
  MILLICENT: /^whenever (?:millicent|this creature) or another nontoken (\w+) you control dies or deals combat damage to a player, (create .+?)\.?$/i, // (nearDied, nearHits)
  DONAL: /^whenever you cast a nonlegendary creature spell with flying, you may copy it, except the copy is a 1\/1 (\w+) in addition to its other types\. do this only once each turn\.?$/i, // (spellCast)
  TAPPED_FOE: /^whenever a creature an opponent controls becomes tapped, if it isn't being declared as an attacker, (?:you may )?(.+?)\.?$/i, // Rhoda, Verity Circle (tappedWatch)
  DROGSKOL: /^prevent all noncombat damage that would be dealt to (\w+?)s you control\.?$/i, // (not applied)
  BISHOP: /^whenever you cast a creature spell with mana value (\d+) or less, (.+?)\.?$/i, // Bygone Bishop (spellCast)
  BUNREI: /^when a creature you control dies, sacrifice this enchantment\. if you do, (create .+?)\.?$/i, // Promise of Bunrei (nearDied)
  FIELD_SOULS: /^whenever a nontoken creature is put into your graveyard from the battlefield, (create .+?)\.?$/i, // Field of Souls (nearDied)
  // Evasive Maneuvers, Peer Through Time
  DEREVI: /^when(?:ever)? (?:derevi|this creature) enters and whenever a creature you control deals combat damage to a player, (?:you may )?tap or untap target permanent\.?$/i, // (nearEnters, nearHits: untaps your best tapped land)
  RUBINIA_UNTAP: /^you may choose not to untap (?:rubinia soulsinger|the blackstaff of waterdeep|this creature|this artifact) during your untap step\.?$/i, // (The Blackstaff: it stays tapped while it animates) // (not applied)
  THUNDERSTAFF: /^as long as this artifact is untapped, if a creature would deal combat damage to you, prevent 1 of that damage\.?$/i, // (not applied)
  LEAFDRAKE: /^enchanted land has "(?:\{[^}]+\})+, \{t\}: create .+?"\.?$/i, // Leafdrake Roost (attachBonus' lines)
  IXIDRON: /^as this creature enters, turn all other nontoken creatures face down\.?$/i, // (nearEnters)
  FROST_TITAN: /^whenever this creature becomes the target of a spell or ability an opponent controls, counter that spell or ability unless its controller pays \{(\d+)\}\.?$/i, // (staticExtra: read as ward)
  INGESTER: /^this creature gets \+x\/\+y, where x is the exiled creature card's power and y is its toughness\.?$/i, // Phyrexian Ingester (staticExtra; cardMoved marks what it exiled)
  REFLECTION_ENTER: /^when this aura enters attached to a creature, each other nontoken creature you control becomes a copy of that creature\.?$/i, // Infinite Reflection (grantsOnce)
  REFLECTION: /^nontoken creatures you control enter as a copy of enchanted creature\.?$/i, // (grantsOnce)
  WELL_OTHERS: /^at the beginning of each other player's draw step, that player draws an additional card\.?$/i, // Well of Ideas (nearPhase)
  KRAKEN: /^whenever an opponent casts a spell, if this card is suspended, remove a time counter from it\.?$/i, // Deep-Sea Kraken (spellCast)
  // Mind Seize, Draconic Dissent, Phantom Premonition
  TRUE_NAME: /^this creature has protection from the chosen player\.?$/i, // True-Name Nemesis (staticExtra: hexproof, unblockable, protection from each color)
  ARCANE_MELEE: /^instant and sorcery spells cost \{(\d+)\} less to cast\.?$/i, // (selfDiscount: anyone's)
  FIRKRAAG_GOAD: /^whenever one or more (\w+?)s you control attack an opponent, goad target creature that player controls\.?$/i, // (nearAttack)
  FIRKRAAG_HIT: /^whenever a creature deals combat damage to one of your opponents, if that creature had to attack this combat, you put a \+1\/\+1 counter on (?:firkraag|this creature|.+?) and you draw a card\.?$/i, // (nearHits: goaded attackers)
  SLAUGHTER: /^all creatures have double strike and attack each combat if able\.?$/i, // Avatar of Slaughter (refreshGrants)
  ALL_ATTACK: /^creatures you control attack each combat if able\.?$/i, // Goblin Spymaster's token (refreshGrants)
  DISSIPATION: /^whenever a permanent deals damage to you, return it to its owner's hand\.?$/i, // Dissipation Field (nearHits)
  BAELOTH: /^creatures your opponents control with power less than (?:baeloth barrityl|this creature|.+?)'s power are goaded\.?$/i, // (grantsOnce)
  ARTIFICER_FIRST: /^the first artifact spell you cast each turn costs \{(\d+)\} less to cast\.?$/i, // Artificer Class (selfDiscount)
  MOCKING: /^you may have this creature enter as a copy of a creature an opponent controls, except it has "other creatures with the same name as this creature are goaded\."\.?$/i, // Mocking Doppelganger (nearEnters)
  DEATH_KISS_ATTACK: /^whenever a creature an opponent controls attacks one of your opponents, double its power until end of turn\.?$/i, // (never with two players)
  LOOT_ATTACK: /^whenever you attack the player who has the initiative, create a treasure token\.?$/i, // (the initiative isn't kept)
  LOOT_DUNGEON: /^(?:.+? — )?whenever you complete a dungeon, create .+$/i, // (no dungeons)
  RANAR_FORETELL: /^the first card you foretell each turn costs \{0\} to foretell\.?$/i, // (not applied)
  EXILE_WATCH: /^whenever one or more cards are put into exile from your hand or a spell or ability you control exiles one or more permanents from the battlefield, (.+?)\.?$/i, // Ranar, Hero of Bretagard (cardMoved)
  SOULHERDER: /^whenever a creature is exiled from the battlefield, put a \+1\/\+1 counter on (?:this creature|.+?)\.?$/i, // (cardMoved)
  SURTLAND_COST: /^as an additional cost to cast this spell, reveal an? \w+ card from your hand or pay \{\d+\}\.?$/i, // (not paid)
  WILL_EMBLEM: /^whenever you cast an instant or sorcery spell, copy it\. you may choose new targets for the copy\.?$/i, // Will Kenrith's emblem (spellCast)
  // Blame Game, Chaos Incarnate, Devour for Power, Eternal Bargain, First Flight, Legends' Legacy
  NELLY_HIT: /^whenever one or more creatures an opponent controls deal combat damage to one or more of your opponents, you and the controller of those creatures each draw a card\.?$/i, // (never with two players)
  FEATHER: /^whenever you cast a noncreature spell that targets only (.+?), you may choose any number of other creatures that spell could target and pay \{2\} for each of those creatures\. if you do, for each of those creatures, copy that spell\. the copy targets that creature\.?$/i, // (applyTarget)
  NO_EXTRA_OPP: /^if an opponent would begin an extra turn, that player skips that turn instead\.?$/i, // Trouble in Pairs (take an extra turn)
  NO_EXTRA_ANY: /^if a player would begin an extra turn, that player skips that turn instead\.?$/i, // Gerrard's Hourglass Pendant
  TROUBLE: /^whenever an opponent attacks you with two or more creatures, draws their second card each turn, or casts their second spell each turn, you draw a card\.?$/i, // (attackWatch, opponentActed, spellCast)
  DARIEN: /^whenever you're dealt damage, (?:you may )?create that many (.+?)\.?$/i, // (dealtDamage: yours)
  DOUBLE_TO_OPP: /^if a source would deal damage to an opponent, it deals double that damage to that player instead\.?$/i, // Fiendish Duo (damagePlayer)
  DOUBLE_ALL: /^if a source would deal damage to a permanent or player, it deals double that damage to that permanent or player instead\.?$/i, // Dictate of the Twin Gods (damagePlayer, staticExtra)
  TECTONIC: /^whenever this creature attacks or becomes the target of a spell an opponent controls, choose one —$/i, // Tectonic Giant (nearAttack, spellTargeted: 3 damage to each opponent)
  SPITEFUL: /^whenever a player draws a card, (?:this enchantment|.+?) deals 1 damage to that player\.?$/i, // Spiteful Visions (opponentActed: both sides' draws)
  THEATER: /^during your turn, if an opponent lost life this turn, you may play lands and cast spells from among cards exiled with this enchantment\.?$/i, // (cardMoved: playable)
  SEWER_CHOOSE: /^as (?:this creature|.+?) enters, choose a player\.?$/i, // (the opponent)
  SEWER_CAST: /^whenever the chosen player casts a spell, that player mills a card\.?$/i, // (spellCast)
  PATRON: /^whenever a permanent is put into an opponent's graveyard, that player loses 1 life\.?$/i, // Patron of the Nezumi (cardMoved)
  DAMIA_SKIP: /^skip your draw step\.?$/i, // (not applied)
  SZADEK: /^if (?:szadek|this creature|.+?) would deal combat damage to a player, instead put that many \+1\/\+1 counters on (?:szadek|this creature|.+?) and that player mills that many cards\.?$/i, // (nearHits: life given back)
  AVATAR_WOE: /^if there are (\w+) or more creature cards total in all graveyards, this spell costs \{(\d+)\} less to cast\.?$/i, // (selfDiscount)
  SPRINGJACK: /^\{t\}, sacrifice x goats: add x mana of any one color\. you gain x life\.?$/i, // (not used)
  HAWK: /^when this creature deals combat damage to a player who controls more lands than you, return it to its owner's hand\. if you do, you may search your library for a plains card, put it onto the battlefield tapped, then shuffle\.?$/i, // Cartographer's Hawk (nearHits)
  THRESHOLD: /^whenever an opponent attacks, if they attacked you and\/or a planeswalker you control, draw a card\.?$/i, // Ever-Watching Threshold (attackWatch)
  GRAV_SHIFT: /^creatures with(out)? flying get ([+-]\d+)\/([+-]\d+)\.?$/i, // Gravitational Shift (refreshGrants: every creature)
  WINDREADER: /^whenever a creature with flying attacks, (?:you may )?draw a card\.?$/i, // (attackWatch)
  EVOS: /^creature spells with flying you cast cost \{(\d+)\} less to cast\.?$/i, // Warden of Evos Isle (selfDiscount)
  WINGED_WORDS: /^this spell costs \{(\d+)\} less to cast if you control a creature with flying\.?$/i, // (selfDiscount)
  BELL_NOTE: /^note the mana value of each card as it's put into exile\.?$/i, // Bell Borca (cardMoved: bellNote)
  COMBAT_HIT_PW: /^whenever (?:this creature|.+?) deals combat damage to a player or planeswalker, (.+)$/i, // Neheb, Bladewing, The Reaver Cleaver (nearHits)
  LEGEND_TOKENS: /^the "legend rule" doesn't apply to tokens you control\.?$/i,
  SHANID: /^whenever you play a legendary land or cast a legendary spell, you draw a card and you lose 1 life\.?$/i, // (spellCast: spells)
  VERRAK: /^whenever you activate an ability that isn't a mana ability, if life was paid to activate it, you may pay that much life again\. if you do, copy that ability\. you may choose new targets for the copy\.?$/i, // (not applied)
  CURSE_INERTIA: /^whenever a player attacks enchanted player with one or more creatures, that attacking player may tap or untap target permanent of their choice\.?$/i, // (attackWatch)
  CURSE_GRAVES: /^whenever a player attacks enchanted player with one or more creatures, that attacking player may create a tapped 2\/2 black zombie creature token\.?$/i, // (attackWatch)
  // Desert Bloom, Upgrades Unleashed
  GRAVE_LANDS_DISCOUNT: /^this spell costs \{1\} less to cast for each land card in your graveyard\.?$/i, // Yuma, Rumbleweed (already done where spells' graveyard discounts are)
  YUMA_DESERT: /^whenever a desert card is put into your graveyard from anywhere, (create .+?)\.?$/i, // (cardMoved)
  POSTCOMBAT: /^at the beginning of each of your postcombat main phases, (?!you may pay x life)(.+)$/i, // Kirri (nearPhase)
  GREENWARDEN: /^if a land entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i, // (landEnteredNow's landfall)
  HAZEZON: /^you may play desert lands from your graveyard\.?$/i, // (landsFromGrave)
  DUNE_CHANTER: /^lands you control and land cards you own that aren't on the battlefield are deserts in addition to their other types\.?$/i, // (isDesert)
  KAMI_EXILE: /^whenever you cast a spell from exile, put a \+1\/\+1 counter on target creature you control\.?$/i, // Kami of Celebration (spellCast)
  KOSEI: /^as long as (?:kosei|this creature|.+?) is enchanted, equipped, and has a counter on it, (?:kosei|it|.+?) has "whenever (?:kosei|this creature) deals combat damage to an opponent, you draw that many cards and (?:kosei|this creature) deals that much damage to each other opponent\."\.?$/i, // (nearHits)
  OROCHI: /^as long as this creature is modified, it has "\{t\}: add \{g\}\{g\}\."\.?$/i, // Orochi Merge-Keeper (manaTapped: one more {G})
  ORDEAL_SAC: /^when you sacrifice this aura, (.+)$/i, // Ordeal of Nylea (its attack effect)
  // Cabaretti Cacophony, Mirror Mastery, Call for Backup, Obscura Operation
  BESS_ENTER: /^whenever one or more other creatures you control with base power and toughness 1\/1 enter, put a \+1\/\+1 counter on (?:bess|this creature|.+?)\.?$/i, // (nearEnters)
  ZURZOTH_ATTACK: /^whenever one or more (\w+?)s you control attack one or more players, you and those players each draw a card, then discard a card at random\.?$/i, // (nearAttack)
  INDULGE: /^whenever a creature you control attacks this turn, create a 1\/1 green and white Citizen creature token that's tapped and attacking\.?$/i, // (settleNear: g.indulgeTurn, nearAttack)
  STAMPEDE_DRAW: /^at the beginning of the next main phase this turn, draw a card for each player who was dealt combat damage this turn\.?$/i, // Vivien's Stampede (settleNear: g.stampedeTurn, nearPhase)
  ENTER_TAPPED_ALL: /^creatures enter tapped\.?$/i, // False Floor (nearEnters)
  ANIMAR: /^creature spells you cast cost \{1\} less to cast for each \+1\/\+1 counter on (?:animar|this creature|.+?)\.?$/i, // (selfDiscount)
  AVATAR_FURY: /^if an opponent controls (\w+) or more lands, this spell costs \{(\d+)\} less to cast\.?$/i, // (selfDiscount)
  INVIGORATE: /^if you control an? \w+, rather than pay this spell's mana cost, you may have an opponent gain \d+ life\.?$/i, // (not offered)
  UNREST: /^if a creature you control with a \+1\/\+1 counter on it would deal damage to a permanent or player, it deals double that damage instead\.?$/i, // Uncivil Unrest (staticExtra)
  MENTOR_PLUS: /^if one or more \+1\/\+1 counters would be put on a creature you control, that many plus one \+1\/\+1 counters are put on that creature instead\.?$/i, // Conclave Mentor (refreshGrants' counterPlus)
  HAMZA_SELF: /^this spell costs \{1\} less to cast for each creature you control with a \+1\/\+1 counter on it\.?$/i, // (selfDiscount)
  HAMZA: /^creature spells you cast cost \{1\} less to cast for each creature you control with a \+1\/\+1 counter on it\.?$/i, // (selfDiscount)
  ROBBER_ESCAPE: /^this creature escapes with "whenever this creature deals combat damage to a player, you may cast an artifact, instant, or sorcery spell from among cards exiled with this creature without paying its mana cost\."\.?$/i, // Skyway Robber (escape not offered)
  OSKAR_SELF: /^this spell costs \{1\} less to cast for each different mana value among cards in your graveyard\.?$/i, // (selfDiscount)
  OSKAR: /^whenever you discard a nonland card, you may cast it from your graveyard\.?$/i, // (discardWatch: graveOkTurn)
  ARCHON_CROWN: /^as long as you're the monarch, damage doesn't cause you to lose life\.?$/i, // Archon of Coronation (damagePlayer)
  CUSTODI: /^whenever you become the monarch, target player sacrifices a creature of their choice\.?$/i, // Custodi Lich (becomeMonarch, takeMonarch)
  DAXOS_EVADE: /^(.+?) can't be blocked by creatures with power (\d+) or greater\.?$/i, // (staticExtra: evade powerup)
  IN_TOO_DEEP: /^enchanted permanent is a colorless clue artifact with "\{2\}, sacrifice this artifact: draw a card" and loses all other abilities\.?$/i, // (attachBonus: can't attack or block, no abilities)
  // Aura of Courage, Deep Clue Sea, Enhanced Evolution, Explorers of the Deep, Most Wanted, Open Hostility, Stalwart Unity, Wade into Battle
  GALEA: /^you may cast aura and equipment spells from the top of your library\. when you cast an equipment spell this way, it gains "when this equipment enters, attach it to target creature you control\."\.?$/i, // (topCastable; the attach isn't done)
  VERBOSITY: /^whenever enchanted player is attacked, you draw a card\. each opponent attacking that player does the same\.?$/i, // Curse of Verbosity (attackWatch: yours, on the opponent: two cards)
  FEY: /^whenever a creature or planeswalker you control becomes the target of a spell or ability an opponent controls, you may draw a card\.?$/i, // Fey Steed (applyTarget)
  PUZZLE: /^(?:.+? — )?whenever you roll a die's highest natural result, draw a card\.?$/i, // Netherese Puzzle-Ward (rollDice)
  BELT: /^equip \{\d+\}\. this ability costs \{x\} less to activate, where x is the power of the creature it targets\.?$/i, // (the full cost is paid)
  ARMED: /^clues you control are equipment in addition to their other types and have "equipped creature gets \+(\d+)\/\+(\d+)" and equip \{(\d+)\}\.?$/i, // Armed with Proof (grantsOnce)
  TEZZERET: /^the first activated ability of an artifact you activate each turn costs \{\d+\} less to activate\.?$/i, // (not applied)
  ERDWAL: /^whenever you investigate for the first time each turn, investigate an additional time\.?$/i, // (the investigate effect)
  BARRACUDA: /^any player may cast spells as though they had flash\.?$/i, // (not offered)
  REFRACTOR: /^this artifact has all activated abilities of all lands on the battlefield\.?$|^you may spend mana as though it were mana of any color to pay the activation costs of this artifact's abilities\.?$/i, // Manascape Refractor (taps for nothing here)
  HISTORIAN: /^merfolk and druid cards in your graveyard have retrace\.?$/i, // Deeproot Historian (graveCast)
  TOPOGRAPHY: /^if a creature you control would explore, instead it explores, then it explores again\.?$/i, // (the explore effect)
  CAVE_DIVER: /^whenever a creature you control explores, this creature gets \+1\/\+0 until end of turn and can't be blocked this turn\.?$/i, // (exploreWatch)
  NICANZIL_LAND: /^whenever a creature you control explores a land card, you may put a land card from your hand onto the battlefield tapped\.?$/i, // (exploreWatch)
  NICANZIL_NONLAND: /^whenever a creature you control explores a nonland card, put a \+1\/\+1 counter on (?:nicanzil|this creature|.+?)\.?$/i, // (exploreWatch)
  WE_RIDE: /^legendary creature spells you cast have convoke\.?$/i, // We Ride at Dawn (hasConvoke)
  MARI: /^assassins, mercenaries, and rogues you control have deathtouch and "whenever this creature deals combat damage to a player, you may remove a hit counter from a card that player owns in exile\. if you do, draw a card and create two treasure tokens\."\.?$/i, // (staticExtra, nearHits)
  FIXER: /^each outlaw creature card in your graveyard has encore \{x\}, where x is its mana value\.?$/i, // Graywater's Fixer (encoreOf)
  BANDIT: /^whenever you commit a crime, put a loot counter on this artifact\. this ability triggers only once each turn\.?$/i, // Bandit's Haul (spellTargeted)
  SASKIA_CHOOSE: /^as (?:saskia|.+?) enters, choose a player\.?$/i, // (the opponent)
  SASKIA: /^whenever a creature you control deals combat damage to a player, it deals that much damage to the chosen player\.?$/i, // (nearHits)
  ZHUR: /^whenever you tap this creature for mana, it deals 1 damage to each opponent\.?$/i, // Zhur-Taa Druid (manaTapped)
  TYMNA: /^at the beginning of each of your postcombat main phases, you may pay x life, where x is the number of opponents that were dealt combat damage this turn\. if you do, draw x cards\.?$/i, // (nearPhase)
  FLAIL: /^as long as this equipment is attached to a creature, your opponents can't cast spells during your turn\.?$/i, // Conqueror's Flail (oppMayCast)
  BREATH: /^when enchanted creature deals combat damage to a player, sacrifice it and attach this aura to a creature you control\. if you do, untap all creatures you control and after this phase, there is an additional combat phase\.?$/i, // Breath of Fury (nearHits)
  HUSHWING: /^creatures entering don't cause abilities to trigger\.?$/i, // (not applied)
  BRIBERY: /^creatures with bribery counters on them can't attack or block\.?$/i, // Gwafa Hazid (the bribe effect)
  KAZUUL: /^whenever a creature an opponent controls attacks, if you're the defending player, create a 3\/3 red Ogre creature token unless that creature's controller pays \{3\}\.?$/i, // (attackWatch)
  SPHERE: /^creatures can't attack you or planeswalkers you control unless their controller pays \{x\} for each of those creatures, where x is the number of enchantments you control\.?$/i, // Sphere of Safety (barredFromYou: Opp doesn't pay)
  HOSTILITY: /^if a spell you control would deal damage to an opponent, prevent that damage\. create a 3\/1 red elemental shaman creature token with haste for each 1 damage prevented this way\.?$/i, // (not applied)
  GISELA_HALF: /^if a source would deal damage to you or a permanent you control, prevent half that damage, rounded up\.?$/i, // (not applied)
  NIGHTLY_HUNT: /^creatures enchanted player controls attack each combat if able\.?$/i, // Curse of the Nightly Hunt (grantsOnce: mustAttackUntil)
  PRIMEVAL: /^this spell costs \{1\} less to cast for each creature your opponents control\.?$/i, // Primeval Protector (selfDiscount)
  RAGER_BAR: /^creatures named (.+?) can't attack you or planeswalkers you control\.?$/i, // Rite of the Raging Storm (barredFromYou)
  // Paradox Power, Masters of Evil, Timey-Wimey
  DANNY: /^whenever one or more counters are put on this creature for the first time each turn, draw a card\.?$/i, // Danny Pink's gift (countersPut)
  PILOT: /^you control enchanted (?:artifact )?creature\.?$/i, // Domineer too // Become the Pilot (grantsOnce takes it)
  BILL: /^whenever you cast an instant or sorcery spell that targets only (.+?) or activate an ability that targets only \1, copy that spell or ability\. you may choose new targets for the copy\. this ability triggers only once each turn\.?$/i, // Bill Potts (applyTarget)
  DAN_LEWIS: /^noncreature, non-equipment artifacts you control are equipment in addition to their other types and have "equipped creature gets \+(\d+)\/\+(\d+)" and equip \{(\d+)\}\.?$/i, // (grantsOnce)
  RETURN_PAST: /^during your turn, each instant and sorcery card in your graveyard has flashback\. its flashback cost is equal to its mana cost\.?$/i, // Return the Past (graveCast)
  MUST_BE_BLOCKED: /^(.+?) must be blocked if able\.?$/i, // The Foretold Soldier, Madame Vastra (read as lure)
  RIVER_BOTTOM: /^you draw cards from the bottom of your library rather than the top\.?$/i, // River Song (drawInstead)
  RIVER_SPOILERS: /^whenever an opponent scries, surveils, or searches their library, put a \+1\/\+1 counter on (.+?)\. then .+? deals damage to that player equal to its power\.?$/i, // River Song (applyScry, applySearch)
  TRAINING: /^training$/i, // (nearAttack)
  STRAX_GROW: /^whenever (.+?) deals damage to a creature, put a \+1\/\+1 counter on .+?\.?$/i, // Strax (its fights)
  TWELFTH: /^the first spell you cast from anywhere other than your hand each turn has demonstrate\.?$/i, // (demonstrate isn't offered for these)
  COPY_GROW: /^whenever you copy a spell, put a \+1\/\+1 counter on .+?\.?$/i, // The Twelfth Doctor (Bill Potts' and the other copies made here count: spellCopied)
  ME_COUNTERS: /^counters remain on (?:me|this creature|.+?) as it moves to any zone other than a player's hand or library\.?$/i,
  ME_GRAVE: /^you may cast this card from your graveyard by discarding two cards in addition to paying its other costs\.?$/i, // Me, the Immortal (graveCast; the discards aren't asked)
  ESCAPE_LAND: /^escape\s*[—-]\s*(?:\{[^}]+\})+, exile a land you control, exile five other cards from your graveyard\.?$/i, // Lunar Hatchling (escape not offered)
  DIARY_EXILE: /^imprint — whenever a player casts an instant or sorcery spell from their hand, exile it instead of putting it into a graveyard as it resolves\.?$|^whenever a player casts an instant or sorcery spell from their hand, exile it instead of putting it into a graveyard as it resolves\.?$/i, // River Song's Diary (spellCast)
  CLARA_COLOR: /^if (?:clara oswald|.+?) is your commander, choose a colou?r before the game begins\. .+? is the chosen colou?r\.?$/i,
  CLARA: /^if a triggered ability of an? (\w+) you control triggers, that ability triggers an additional time\.?$/i, // (extraTriggers)
  PSYCHIC_PAPER: /^as this equipment becomes attached to a creature, choose a creature card name and a creature type\.?$/i,
  PSYCHIC_PAPER_HAS: /^equipped creature has ward \{\d+\}, it can't be blocked, and its name and creature type are the last chosen name and creature type\.?$/i, // (staticExtra: ward, unblockable)
  MASTER_LEGEND: /^the "legend rule" doesn't apply to creature tokens you control\.?$/i,
  MASTER_TOKENS: /^triggered abilities you control can't cause you to sacrifice or exile creature tokens you control\.?$/i, // (myriad's tokens are kept: myriad's end of combat isn't done here)
  SKULK_HIT: /^whenever a creature with skulk deals combat damage to one of your opponents, put a \+1\/\+1 counter on (?:the master|this creature|.+?) and draw a card\.?$/i, // The Master, Mesmerist (nearHits)
  CONSPIRE_EXILE: /^each noncreature spell you cast from exile has conspire\.?$/i, // Rassilon (conspire not offered)
  VALEYARD: /^if an opponent would face a villainous choice, they face that choice an additional time\.?$/i, // (villainTimes)
  VALEYARD_VOTE: /^while voting, you may vote an additional time\.?$/i,
  ANGEL_SHUFFLE: /^if this creature would deal combat damage to a creature, prevent that damage and that creature's owner shuffles it into their library\.?$/i, // Weeping Angel (left out: its damage is plain)
  BEAST: /^whenever a creature deals combat damage to its owner, untap (?:the beast|this creature|.+?) and draw a card\.?$/i, // (nearHits)
  GOADED_HIT: /^whenever a goaded creature deals combat damage to one of your opponents, investigate\.?$/i, // The Rani (nearHits)
  CASUALTY_FIRST: /^the first nonlegendary artifact spell you cast each turn has casualty 2\.?$/i, // Ashad (casualty not offered)
  TAKEOVER: /^you may have (?:the master|this creature|.+?) enter as a copy of a creature card in exile with a takeover counter on it\.?$/i, // The Master, Formed Anew (nearEnters)
  DRUMS_GOAD: /^enchanted creature is goaded\.?$/i, // The Sound of Drums (attachBonus's goad)
  DRUMS_DOUBLE: /^if enchanted creature would deal combat damage to a permanent or player, it deals double that damage instead\.?$/i, // (staticExtra)
  CYBER_AFFLICT: /^artifact creatures you control have afflict (\d+)\.?$/i, // Cyberman Patrol (afflictOf)
  CYBERMAT: /^whenever this creature attacks and isn't blocked, it gets \+x\/\+0 until end of turn, where x is the number of attacking artifact creatures\.?$/i, // (nearAttack: as it attacks)
  EXERT_UNBLOCKABLE: /^you may exert this creature as it attacks\. when you do, it can't be blocked this turn and you scry 1\.?$/i, // Clockwork Droid (nearAttack: always)
  SNUFF_OUT: /^if you control an? \w+, you may pay \d+ life rather than pay this spell's mana cost\.?$/i, // (not offered)
  ROSE_GROW: /^(.+?) gets \+1\/\+1 for each time counter on it\.?$/i, // Rose Tyler (staticExtra)
  PANDORICA_UNTAP: /^you may choose not to untap (?:the pandorica|this artifact) during your untap step\.?$/i, // (it stays tapped while it holds something)
  ENTER_MAIN: /^when (?:this enchantment|.+?) enters and at the beginning of your first main phase, (.+)$/i, // Crack in Time (nearEnters, nearPhase)
  DONNA: /^whenever (?:donna noble|this creature) or a creature it's paired with is dealt damage, (?:donna noble|this creature) deals that much damage to target opponent\.?$/i, // (creatureDamaged)
  NINTH: /^whenever (?:the ninth doctor|this creature) becomes untapped during your untap step, you get an additional upkeep step after this step\.?$/i, // (nearPhase)
  SALLY: /^whenever one or more other creatures you control leave the battlefield, investigate\. this ability triggers only once each turn\.?$/i, // (cardMoved)
  RORY: /^when you cast this spell from anywhere other than exile, exile it with (\w+) time counters on it\. it gains suspend\. then investigate\.?$/i, // (spellCast)
  WAR_DOCTOR_CLOCK: /^whenever one or more other permanents phase out and whenever one or more other cards are put into exile from anywhere, put a time counter on (?:the war doctor|this creature|.+?)\.?$/i, // (cardMoved)
  REGEN_RESTORED: /^whenever one or more time counters are removed from this enchantment, scry 1 and you gain 1 life\. then if this enchantment has no time counters on it, exile it\. when you do, take an extra turn after this one\.?$/i, // (timeRemoved)
  IDRIS: /^(?:idris|this creature|.+?) has all activated and triggered abilities of the exiled card and gets \+x\/\+x, where x is the exiled card's mana value\.?$/i, // (staticExtra)
  SPACESHIP: /^whenever a time counter is removed from this card while it's exiled, (.+?)\.?$/i, // Aeon Chronicler too // Dinosaurs on a Spaceship (timeRemoved)
  KATE_TOKENS: /^whenever you put one or more time counters on a permanent you control, (create .+?)\.?$/i, // Kate Stewart (countersPut)
  FIREPLACE_ENTERS: /^(?:this artifact|.+?) enters tapped with a time counter on it\.?$/i, // Rotating Fireplace (nearEnters)
  WEDDING_DRAW: /^whenever an opponent who controls an artifact named (.+?) draws a card during their turn, you draw a card\.?$/i, // Wedding Ring (opponentActed)
  WEDDING_LIFE: /^whenever an opponent who controls an artifact named (.+?) gains life during their turn, you gain that much life\.?$/i, // (lifeChanged)
  AS_FORETOLD: /^once each turn, you may pay \{0\} rather than pay the mana cost for a spell you cast with mana value x or less, where x is the number of time counters on (?:this enchantment|.+?)\.?$/i, // (costChoices)
  THRINAX: /^each other creature you control enters with an additional x \+1\/\+1 counters on it, where x is the number of \+1\/\+1 counters on this creature\.?$/i, // Bloodspore Thrinax
};
NEAR.STATIC = [NEAR.WP_SHARED, NEAR.OA_SHARED, NEAR.MOX_DIAMOND, NEAR.LOCKS, NEAR.AC_STATIC_MORE, NEAR.AC_STATIC, NEAR.SAC_INSTEAD, NEAR.NO_UNTAP_DEPLETED, NEAR.NO_UNTAP_LAND, NEAR.LAND_NOT_APPLIED, NEAR.EQUIP_STATIC_MORE, NEAR.INGEST, NEAR.GRIFTER, NEAR.DESPOILER, NEAR.DEFILER_COUNTERS, NEAR.EQUIP_NOT_APPLIED, NEAR.URBORG, NEAR.GEMSTONE_CAVERNS, NEAR.CHOSEN_BASIC, NEAR.ECHOING_DEEPS, NEAR.PREVENT_TO_YOU, NEAR.LAND_MAYHEM, NEAR.CUMULATIVE_LIFE, NEAR.KARN_GC_LOCK, NEAR.WEATHERLIGHT_CREATURE, NEAR.DERMOTAXI_IMPRINT, NEAR.HEART_KIRAN, NEAR.PILOT_CREW, NEAR.JETMIR, NEAR.LEVIATHAN_ATTACK, NEAR.TAIL2_STATIC, NEAR.TAIL_STATIC, NEAR.DIGITAL_ONLY, NEAR.FLITWING, NEAR.NULL_SUMMONER, NEAR.GLACIERS, NEAR.ARSENAL_THRESHER, NEAR.DEFENDER_ONLY_BLOCKS, NEAR.DRACOPLASM, NEAR.SWAMPWALK_OFF, NEAR.CASE_HOMUNCULUS, NEAR.CHOOSE_OPP_APPARITION, NEAR.APPARITION_POWER, NEAR.BANDING, NEAR.SABOTEUR_COPY, NEAR.VENSER_COUNTERS, NEAR.AERIAL_ENGINEER, NEAR.CHROMATIC_ARMOR, NEAR.AURA_SHROUD, NEAR.WINDWRIGHT, NEAR.DARKBLADE, NEAR.COLOR_IDENTITY_RULE, NEAR.FLOODED_WOODLANDS, NEAR.ARCADES_WALL, NEAR.RONA_CAST, NEAR.COUNCIL_NAME, NEAR.ALARA_BLADE, NEAR.SAGES_ANIMA, NEAR.NEWSIE, NEAR.DAMAGE_TO_ME, NEAR.NEPHILIM_LORD, NEAR.DINO_COUNTERS, NEAR.DIES_EXILE, NEAR.DREAM_CAP, NEAR.EFFORTLESS, NEAR.BEAST_FLYING, NEAR.VERAZOL_ENTERS, NEAR.AYESHA_EVADE, NEAR.DRALNU_DAMAGE, NEAR.SHARKEY, NEAR.EXPLOIT_GRANT, NEAR.GODHEAD, NEAR.RIKALA_PUMP, NEAR.BIG_SPELL_DISCOUNT, NEAR.CIRCU_BAN, NEAR.MEDDLING_BAN, NEAR.COERCED_BASE, NEAR.TEFERIS_MOAT, NEAR.TOCASIA_GRANT, NEAR.WALKER_GRANT, NEAR.HEXPROOF_FROM_ACE, NEAR.PRIDE_CLOUDS, NEAR.FIRST_IMPROVISE, NEAR.BORDERPOST, NEAR.SWANS, NEAR.MAESTROS_ASC, NEAR.MIMEO_ENTERS, NEAR.NATHAN_MANA, NEAR.ADVENTURE_DISCOUNT, NEAR.BARDS_FLASH, NEAR.EVELYN_PLAY, NEAR.FOURTEENTH_COPY, NEAR.STOIC_ANGEL, NEAR.MODERATION, NEAR.BREATHSTEALER, NEAR.HAND_ELEVEN, NEAR.FENCE_CHOOSE, NEAR.MELEK_PT, NEAR.FIRST_SPELL_THREE, NEAR.JOHANN_TOP, NEAR.SEDRIS, NEAR.KARAKYK, NEAR.NIV_SUPREME, NEAR.HEARTSTABBER, NEAR.DYNAHEIR_HASTE, NEAR.VILE_CONSUMPTION, NEAR.PROTEAN_RAIDER, NEAR.NO_MAX_DECK, NEAR.KANGEE, NEAR.ULTIMECIA_TURN, NEAR.DAKKON_LOYALTY, NEAR.IAN_MALCOLM, NEAR.CID_LORD, NEAR.KASMINA_SHARE, NEAR.BOHN_FORETELL, NEAR.TOP_CAST_TURTLES, NEAR.WARD_DISCARD, NEAR.GOLDBUG_STATIC, NEAR.VADRIK_DISCOUNT, NEAR.ZAFFAI, NEAR.GARLAND_STOLEN, NEAR.LION_TURTLE, NEAR.COMPANION_NAMES, NEAR.TALION_NUMBER, NEAR.IMOTI_CASCADE, NEAR.UNLOCK_DISCOUNT, NEAR.NINJUTSU_GRANT, NEAR.TOP_CAST_MV4, NEAR.KAITO_CREATURE, NEAR.BOMBADIL_STATIC, NEAR.IROH_FLASHBACK, NEAR.ERUTH, NEAR.TOP_CAST_FLASH, NEAR.ZURGO_HEXPROOF, NEAR.TARGET_TAX, NEAR.ELF_ABILITIES, NEAR.DELVE_GRANT, NEAR.INDOMINUS, NEAR.NIGHTBONDER, NEAR.ALOY, NEAR.EXTRA_LAND_ELF, NEAR.DREADWING, NEAR.EXILED_PLAYABLE, NEAR.MUTATE_FROM_GRAVE, NEAR.HYBRID_AURA, NEAR.NOCTIS, NEAR.COATL, NEAR.RATONHNHAKETON, NEAR.ALL_ENCHANTMENTS, NEAR.DOVIN_TAX, NEAR.TAMIYO_PROTECT, NEAR.AZULA_CAST, NEAR.UMBRIS_POWER, NEAR.STENN_TYPE, NEAR.CAP_CATCH, NEAR.ROGUE_CLASS_PLAY, NEAR.VREN_EXILE, NEAR.DESCEND_ATTACK, NEAR.RIELLE_POWER, NEAR.TAM_HEXPROOF, NEAR.HADES_PLAY, NEAR.HADES_EXILE, NEAR.MEDOMAI_EXTRA, NEAR.PROGENITUS_SHUFFLE, NEAR.GWAIHIR_DISCOUNT, NEAR.WUBRG_DISCOUNT, NEAR.GROLNOK_PLAY, NEAR.MIND_SWAP, NEAR.CLOUT_DOMINUS, NEAR.CASCADE_GRANT, NEAR.KERANOS, NEAR.AVERNA, NEAR.FALCO_CAST, NEAR.HAND_SIZE_EIGHT, NEAR.SLIVER_CASCADE, NEAR.YORION_COMPANION, NEAR.SLIVER_LEGION, NEAR.HELM_GHASTLORD, NEAR.TWINFLAME, NEAR.SAB_SUNEN, NEAR.MANA_TO_BLACK, NEAR.MARALEN_CAST, NEAR.BATTLECRIER, NEAR.LEGEND_WARD, NEAR.ASHIOK_SEARCH, NEAR.JODAH_LORD, NEAR.LAVINIA_TAX, NEAR.TEZZ_AFFINITY, NEAR.WARD_LIFE, NEAR.STEEL_GODHEAD, NEAR.FIREBENDING, NEAR.BOLAS_LOYALTY, NEAR.STORM_GRANT, NEAR.DRALNU_KICKER, NEAR.DRALNU_ENTERS, NEAR.ZANAM, NEAR.WALKING_DREAM, NEAR.UNDERTOW, NEAR.DRAFT_FACE_UP, NEAR.DRAFT_PEEK, NEAR.DRAFT_GUESS, NEAR.GRAXIPLON, NEAR.POSSESSED_AVEN, NEAR.DRAFT_EXILE, NEAR.OVERLOAD_UNTAP, NEAR.VENARIAN_GOLD_HOLD, NEAR.STEELCLAD, NEAR.CANT_BLOCK_ARTIFACTS, NEAR.ASSIST_STATIC, NEAR.MOUNTAIN_CRASHER, NEAR.ENCHANTED_UNBLOCKABLE, NEAR.TANGLE_KELP, NEAR.CETAVOLVER_R, NEAR.CETAVOLVER_G, NEAR.WATER_WURM, NEAR.SECRETKEEPER, NEAR.SPECTRAL_CLOAK, NEAR.ESCAPED_SHIFTER, NEAR.TIDE_ONE, NEAR.TIDE_THREE, NEAR.TIDAL_INFLUENCE_ONE, NEAR.TIDAL_INFLUENCE_THREE, NEAR.TIDAL_INFLUENCE_CAST, NEAR.ETERNALIZE_STATIC, NEAR.FLOODTIDE, NEAR.DISRUPTION_AURA, NEAR.INERTIA_BUBBLE, NEAR.OSPREY, NEAR.CHOOSE_OPPONENT, NEAR.SWIMMER, NEAR.MERSEINE, NEAR.CHAMPION_DRAKE, NEAR.ADAMANT_COUNTER, NEAR.GIANT_WIZARD_DISCOUNT, NEAR.CHOOSE_PT, NEAR.KICKED_COUNTERS_FLYING, NEAR.RAID_DISCOUNT_SELF, NEAR.LOST_IN_THOUGHT, NEAR.RELIC_RUNNER, NEAR.OCULUS_WHELP, NEAR.LAND_TYPE_FIRST, NEAR.STERN_MENTOR, NEAR.BLUE_TAX, NEAR.NEVER_ACTIVATED, NEAR.COURIER_EVADE, NEAR.BREATH_DREAMS, NEAR.DISCARD_HAND_ENTERS, NEAR.TWIST_MANA, NEAR.AVATAR_WILL, NEAR.GRANDEUR_UNUSED, NEAR.SNAPPER, NEAR.KICKED_TWO_EACH, NEAR.HAZY_EVADE, NEAR.TRIBUTE, NEAR.ISLEBACK, NEAR.BRIARBERRY, NEAR.ENCH_PHASING, NEAR.DIVINER, NEAR.ANTI_MAGIC, NEAR.CONTROL_EQUIP, NEAR.HOURGLASS_HOLD, NEAR.ESSENCE_LEAK, NEAR.TERRAIN_TWO, NEAR.TERRAIN_SWAP, NEAR.MIST_STAGNATION, NEAR.SHORT_CIRCUIT, NEAR.VOLRATH_CURSE, NEAR.UNTAPPED_TARGET_BAN, NEAR.DAY_START, NEAR.UPKEEP_SAC_LAND, NEAR.THRESHOLD_ENTERS, NEAR.KICKED_COUNTER, NEAR.TIDEWALKER, NEAR.ANIMATE_ARTIFACT, NEAR.SEA_LEGS, NEAR.MARIT_LAGE, NEAR.EXPEDITION_LOOKOUT, NEAR.SO_TINY, NEAR.CHAMELEON, NEAR.SKILL_BORROWER, NEAR.MAYBE_EVIDENCE, NEAR.MANTA_RAY, NEAR.TERRAIN_CHOOSE, NEAR.TERRAIN_TYPE, NEAR.SONG_STUPEFY, NEAR.MYSTIC_DECREE, NEAR.TEAMWORK, NEAR.TEAMWORK_FLASH, NEAR.SURGE_AURA, NEAR.STUPEFY_TOUCH, NEAR.RAY_FROST_LOSE, NEAR.SHIMMER_CHOOSE, NEAR.SHIMMER_PHASING, NEAR.AETHER_STORM, NEAR.TORTOISE, NEAR.MASTERPIECE, NEAR.AURA_FLASH, NEAR.SNOWMELT, NEAR.EVERY_TYPE, NEAR.STUNNING_HOLD, NEAR.SKAAB_EXILE, NEAR.GRIMOIRE_LOOK, NEAR.PTERON, NEAR.GIGASTORM, NEAR.ATTACK_IF_ISLAND, NEAR.RESCUER_ENTERS, NEAR.WELL_LAID, NEAR.VOLRATH_SHAPE, NEAR.BURDEN_PROOF, NEAR.MANA_CHAINS, NEAR.DREAM_LEASH, NEAR.VAPOR_WALL, NEAR.LANCER_COST, NEAR.LEECHCRAFT, NEAR.ONE_WITH_STARS, NEAR.ALIRIOS_UNTAP, NEAR.TRAXOS_DISCOUNT, NEAR.ANGEL_AFTER_SPELL, NEAR.CONVERSION_MINUS, NEAR.COUNCILLORS, NEAR.ATTACK_IF_POISONED, NEAR.CREATURE_DISCOUNT_IF, NEAR.GALVANIC_PAIR, NEAR.AWAKENED_BASE, NEAR.ALONE_UNBLOCKABLE_AURA, NEAR.RED_WARD, NEAR.MUTATION_MINUS, NEAR.ATTACK_UNLESS_ISLANDS, NEAR.HAND_PLUS, NEAR.ZENDIKON, NEAR.RAID_COUNTER, NEAR.EMBARGO, NEAR.FADING, NEAR.LEGATE_FREE, NEAR.LAND_EQUILIBRIUM, NEAR.SLIVER_PING, NEAR.AURA_SWAP, NEAR.WARCHIEF_DISCOUNT, NEAR.ERASURE_BAN, NEAR.BARGAIN_KW, NEAR.SWIRL_MISTS, NEAR.VEXING_UPKEEP, NEAR.SHIFTING_SKY, NEAR.ATTACK_UNLESS_GRAVE, NEAR.WATERBEND_COST, NEAR.GRAFTED_COST, NEAR.SHARED_TAP, NEAR.FAERIE_FLASH, NEAR.SNOW_DEVIL, NEAR.ALHAMMARRET_NAME, NEAR.ALHAMMARRET_BAN, NEAR.STORMWING, NEAR.REALMWRIGHT_CHOOSE, NEAR.REALMWRIGHT_TYPES, NEAR.MINDLOCK, NEAR.ZOETIC, NEAR.RISING_WATERS, NEAR.DREAM_TIDES, NEAR.TOMORROW_DRAW, NEAR.ISU_TOP, NEAR.ORYSA_DISCOUNT, NEAR.CASE_SOLVE_CONTROL, NEAR.CONUNDRUM_SKIP, NEAR.CHOOSE_NAME, NEAR.MANA_MAZE, NEAR.PENDRELL, NEAR.CAST_THROUGH_TIME, NEAR.WAY_CRYOMANCER, NEAR.VISION_FREE, NEAR.MANGLER, NEAR.DEMILICH_DISCOUNT, NEAR.DEMILICH_GRAVE, NEAR.SERPENT_FLASH, NEAR.SERPENT_DISCOUNT, NEAR.THWART, NEAR.LLAWAN_BAN, NEAR.OPPRESSOR_CHOOSE, NEAR.BEHOLD_OR_PAY, NEAR.CHAMPIONS_BEHOLD, NEAR.IMPERIOUS_PAIR, NEAR.SNITCHES, NEAR.ISOLATION_COST, NEAR.ENERGY_FLUX, NEAR.CLOAK_CHOOSE, NEAR.MURKTIDE_ENTERS, NEAR.VORTEX_UPKEEP, NEAR.BOLAS_LEGEND, NEAR.LEYLINE_LEGEND, NEAR.WEFTWALKING, NEAR.THAUMATURGE, NEAR.BLOSSOMBIND, NEAR.FROZEN_ICE, NEAR.ENERGY_FIELD, NEAR.PARALLEL_DRAW, NEAR.XENOGRAFT, NEAR.MARCH_MACHINES, NEAR.PHASING, NEAR.ALTERATION_CHOOSE, NEAR.ALTERATION_COPY, NEAR.UNRAVELER, NEAR.SADDLE, NEAR.EAGLES_DISCOUNT, NEAR.QUANAR_NEVER, NEAR.STASIS_FIELD, NEAR.THOUGHT_EATER, NEAR.SUGAR_COAT, NEAR.FORETELL_CHEAP, NEAR.FONT_MAGIC, NEAR.CHANCELLOR_SPIRES, NEAR.MYOJIN_ENTERS, NEAR.ICE_SNOW, NEAR.EDDY_TAPPED, NEAR.ORMOS, NEAR.LASH_UPKEEP, NEAR.LASH_PREVENT, NEAR.WINTERS_REST, NEAR.NAMED_PREPARED, NEAR.CRIME_DISCOUNT, NEAR.REED_DRAW, NEAR.GUILE, NEAR.HAUKEN_PLAY, NEAR.PEACOCK, NEAR.DISMISS, NEAR.SPREADING_SEAS, NEAR.MADAME_WEB, NEAR.ILLUMINATOR, NEAR.ZURS_WEIRDING, NEAR.DREAM_HALLS, NEAR.CONFISCATE, NEAR.LUNAR_TOP, NEAR.PUBLIC_ENEMY, NEAR.DEPRIVE_COST, NEAR.IMPROVISE_NONCREATURE, NEAR.STUCK_SANCTUM, NEAR.NOGGLE, NEAR.COPY_ALLY, NEAR.FIGARO_COIN, NEAR.TAPPED_UNLESS_TURN, NEAR.MUTATE_DISCOUNT, NEAR.SNEAK, NEAR.WATERY_GRASP, NEAR.POWER_ARTIFACT, NEAR.SCRY_PLUS_ONE, NEAR.ARCANE_LAB, NEAR.KEFNET_REVEAL, NEAR.LEADER_CONNIVE, NEAR.SAMUT_SPLIT, NEAR.QUANTUM_RIDDLER, NEAR.FROZEN_AETHER, NEAR.FINAL_WORD, NEAR.TEMPORAL_PLAY, NEAR.FORESIGHT_REVEAL, NEAR.CAST_FROM_EXILE, NEAR.RUSE_COST, NEAR.BLUE_SPIRIT_FLASH, NEAR.GRIMOIRE_LIFE, NEAR.QUICKSILVER, NEAR.MYOJIN_COUNTER, NEAR.STASIS, NEAR.ARCHMAGE_TUTOR, NEAR.TEFERI_TALENT, NEAR.GUSH, NEAR.ABJURE, NEAR.KASMINA_TAX, NEAR.STEAL_ENCHANTMENT, NEAR.LOCUS, NEAR.RESTRAINT, NEAR.STOIC_DISCOUNT, NEAR.INCREMENT, NEAR.TELEPATHY, NEAR.BACK_TO_BASICS, NEAR.OCULUS_COST, NEAR.CAETUS_CONVOKE, NEAR.SUNDERFLOCK_DISCOUNT, NEAR.NABAN, NEAR.PROTEGE_COPY, NEAR.COPY_ANY, NEAR.COPY_OWN, NEAR.FOIL, NEAR.SUBMERGE, NEAR.DEFILER, NEAR.GEIST_NO_COUNTER, NEAR.GOBLIN_MAYHEM, NEAR.MOONLIT, NEAR.MIRROR_DISCOUNT, NEAR.TYPED_EQUIP, NEAR.PLOT_TOP, NEAR.ENTERS_PREPARED, NEAR.ELUGE_DISCOUNT, NEAR.STAFF_DOUBLE, NEAR.WORLDWALKER, NEAR.WATERBEND_EXTRA, NEAR.ESIOR, NEAR.THRYX, NEAR.HARBINGER_SEAS, NEAR.FACE_DOWN_LOCK, NEAR.DRESS_DOWN, NEAR.VOCALIST, NEAR.WARP, NEAR.PITCH_TWO, NEAR.CRYSTAL_SKULL, NEAR.COPY_ENCHANTMENT, NEAR.BRUVAC, NEAR.TEFERI_INSTANT, NEAR.MINDSKINNER, NEAR.LOOKOUT, NEAR.GAUNTLET_GRANT, NEAR.INSTANTS_CAST, NEAR.DAZE, NEAR.MINDSPLICE, NEAR.PITCH_LIFE, NEAR.PITCH_OFFTURN, NEAR.PITCH_FREE, NEAR.PITCH_TRAP, NEAR.PITCH_SAC_BLUE, NEAR.LAB_MANIAC, NEAR.MOCKINGBIRD, NEAR.OMNISCIENCE, NEAR.ABILITY_DISCOUNT, NEAR.SAKASHIMA_COPY, NEAR.NO_LEGEND_RULE, NEAR.REALITY_CHIP, NEAR.WATER_CRYSTAL, NEAR.NAVIGATOR, NEAR.JIN_HAND, NEAR.INTRUDER_ALARM, NEAR.ELIGETH, NEAR.COMPANION, NEAR.TEFERI_FLASH, NEAR.TEFERI_SORCERY, NEAR.NAIAD, NEAR.SHINRYU_CHOOSE, NEAR.PLATINUM, NEAR.TRAXOS, NEAR.CRAFT, NEAR.KHARN_ATTACK, NEAR.KHARN_BETRAY, NEAR.HELBRUTE, NEAR.MAGNUS, NEAR.SLAANESH, NEAR.SWARMLORD, NEAR.BIO_TITAN, NEAR.TOXICRENE, NEAR.SHADOW_WARP, NEAR.TYRANID_PRIME, NEAR.FORTIFY, NEAR.DUALCAST, NEAR.JOB_SELECT, NEAR.GRAVE_DISCOUNT2, NEAR.INTO_STORY, NEAR.ABADDON, NEAR.PLAGUE_DRONE, NEAR.TOMBS_DRAW, NEAR.TRAZYN, NEAR.DOMINION_DISCOUNT, NEAR.SAUTEKH, NEAR.SENTRY_DISCOUNT, NEAR.GANNON, NEAR.REX_ABILITIES, NEAR.SIN_ENTERS, NEAR.SQUAD_DISCARD, NEAR.AUTUMN_GRANT, NEAR.MAXSON, NEAR.KRARKS_THUMB, NEAR.MONOLITH, NEAR.JOURNAL, NEAR.MYRIAD_KICK, NEAR.FLIP_UPKEEP, NEAR.SAKASHIMA, NEAR.HOJO_DISCOUNT, NEAR.SUMMONING_MATERIA, NEAR.ZHULODOK, NEAR.BEACON_LOYALTY, NEAR.ONAKKE, NEAR.OATH_TEFERI, NEAR.WANDERER, NEAR.OMO_LANDS, NEAR.OMO_CREATURES, NEAR.FROGANTUA, NEAR.PLANAR_NEXUS, NEAR.MANA_REFLECTION, NEAR.COPY_LAND, NEAR.GRAVE_FIFTEEN, NEAR.END_STEP_FLASH, NEAR.DUSKMANTLE, NEAR.ENHANCED_SURVEIL, NEAR.NECRO_FLASH, NEAR.TWINS_BLOODTHIRST, NEAR.ENDBRINGER, NEAR.MYSTIC_FORGE, NEAR.AMINATOU, NEAR.MASTER_ESCAPE, NEAR.STUN_LOCK, NEAR.CELLAR_DISCOUNT, NEAR.ACCESS_MAZE, NEAR.MIRRORMADE, NEAR.MULTIVERSE_TOP, NEAR.MULTIVERSE_FREE, NEAR.ANHELO, NEAR.KICK_COUNTERS, NEAR.FREE_CYCLE_FIRST, NEAR.FREE_CYCLE_SEVEN, NEAR.LAND_CYCLING, NEAR.SARCOPHAGUS, NEAR.SARCOPHAGUS_EXILE,
  /^sliver creatures you control have afflict (\d+)\.?$/i, NEAR.DOOMGUIDE, NEAR.BALDRIC, NEAR.BANON_PRAY, NEAR.EDGAR, NEAR.SABIN, NEAR.TRIAD, NEAR.SLIVER_LEGEND, NEAR.SLIVER_ENCORE, NEAR.HATCHERY, NEAR.QUICK_SLIVER, NEAR.SOWER, NEAR.COMMANDER_NINJUTSU, NEAR.WAYTA, NEAR.TEMPLE_ALTISAUR,
  /^you may have this creature enter as a copy of any nonland permanent on the battlefield\.?$/i, NEAR.ANGELIC_ARBITER, NEAR.STRIFE, NEAR.BASANDRA, NEAR.STRANGLEHOLD, NEAR.KIANNE, NEAR.CURATOR, NEAR.SKAAB_COST, NEAR.ASHAYA, NEAR.EXPLOIT, NEAR.SLUDGE, NEAR.REVOKER, NEAR.MANGLER_COST, NEAR.ELSHA, NEAR.PRAMIKON, NEAR.NALIA_TOP, NEAR.VALIANT,
  /^(?:burakos|this creature) is also a cleric, rogue, warrior, and wizard\.?$/i, // Burakos (staticExtra)
  /^enchanted permanent is a treasure artifact with "\{t\}, sacrifice this artifact: add one mana of any color," and it loses all other abilities\.?$/i, /^sacrifice an artifact, creature, or land: remove a time counter from this card\. activate only if this card is suspended\.?$/i, NEAR.TITANIA, NEAR.MUTILATOR_COST, NEAR.PHANTASMAL, NEAR.HAMA, NEAR.ACADEMY_ELITE, NEAR.MOROPHON, NEAR.MORITTE, NEAR.TAZRI, NEAR.VIVIEN_FLASH, NEAR.TLINCALLI, NEAR.HALDAN, NEAR.DJINN_REPLICATE, NEAR.WORT_CONSPIRE, NEAR.TWINNING, NEAR.KESS, NEAR.MAIRSIL, NEAR.BODY_DOUBLE, NEAR.FLASH_TAX, NEAR.DENRY_ENTERS, NEAR.TOOLKIT_ENTERS, NEAR.NORN_ANNEX, NEAR.INTO_THE_PIT, NEAR.TROVE_LANDS, NEAR.TROVE_SPELLS, NEAR.LORCAN_EXILE, NEAR.SHARE_PLAY, NEAR.WILD_MAGIC, NEAR.WIDESPREAD_PANIC, NEAR.MIZZIX_DISCOUNT, NEAR.GIGANTOPLASM, NEAR.MELEK_TOP, NEAR.SEAL_CHOOSE, NEAR.SEAL, NEAR.THOUGHT_REFLECTION, NEAR.MARANG, /^if one or more \+1\/\+1 counters would be put on a creature, twice that many \+1\/\+1 counters are put on that creature instead\.?$/i, NEAR.ELDERWOOD, NEAR.INVOCATION, NEAR.MYTH_DISCOUNT, NEAR.RAVENOUS_SLIME, NEAR.TAIGAM_STATIC, NEAR.ORATOR_COST, NEAR.FIST_OF_SUNS, NEAR.SIEGE_DRAGONS, NEAR.TORTURE_PIT, NEAR.RAKDOS_CAST, NEAR.RAKDOS_DISCOUNT, NEAR.RAYAMI_EXILE, NEAR.SPONGE_ENTERS, NEAR.VESUVAN, NEAR.GIFT_DOOM, NEAR.KRRIK, NEAR.ARCHON_CHOOSE, NEAR.ARCHON_BAN, NEAR.CORAM_PLAY, NEAR.SAWHORN, NEAR.GRIST_CREATURE, NEAR.DROGSKOL, NEAR.RUBINIA_UNTAP, NEAR.THUNDERSTAFF, NEAR.LEAFDRAKE, NEAR.IXIDRON, NEAR.REFLECTION, NEAR.TRUE_NAME, NEAR.ARCANE_MELEE, NEAR.SLAUGHTER, NEAR.BAELOTH, NEAR.ARTIFICER_FIRST, NEAR.MOCKING, NEAR.RANAR_FORETELL, NEAR.SURTLAND_COST, NEAR.NO_EXTRA_OPP, NEAR.NO_EXTRA_ANY, NEAR.DOUBLE_TO_OPP, NEAR.DOUBLE_ALL, NEAR.THEATER, NEAR.SEWER_CHOOSE, NEAR.DAMIA_SKIP, NEAR.SZADEK, NEAR.AVATAR_WOE, NEAR.SPRINGJACK, NEAR.EVOS, NEAR.BELL_NOTE, NEAR.LEGEND_TOKENS, NEAR.GRAV_SHIFT, NEAR.GRAVE_LANDS_DISCOUNT, NEAR.GREENWARDEN, NEAR.HAZEZON, NEAR.DUNE_CHANTER, NEAR.KOSEI, NEAR.OROCHI, NEAR.ENTER_TAPPED_ALL, NEAR.ANIMAR, NEAR.AVATAR_FURY, NEAR.INVIGORATE, NEAR.MENTOR_PLUS, NEAR.HAMZA_SELF, NEAR.HAMZA, NEAR.ROBBER_ESCAPE, NEAR.OSKAR_SELF, NEAR.ARCHON_CROWN, NEAR.IN_TOO_DEEP, NEAR.GALEA, NEAR.BELT, NEAR.ARMED, NEAR.TEZZERET, NEAR.BARRACUDA, NEAR.REFRACTOR, NEAR.HISTORIAN, NEAR.TOPOGRAPHY, NEAR.WE_RIDE, NEAR.MARI, NEAR.FIXER, NEAR.SASKIA_CHOOSE, NEAR.FLAIL, NEAR.HUSHWING, NEAR.BRIBERY, NEAR.SPHERE, NEAR.HOSTILITY, NEAR.GISELA_HALF, NEAR.NIGHTLY_HUNT, NEAR.RAGER_BAR, NEAR.PRIMEVAL,
  /^enchanted permanent can't attack or block, and its activated abilities can't be activated unless they're mana abilities\.?$/i, // Faith's Fetters (attachBonus)
  /^you may have this creature enter as a copy of any creature on the battlefield, except it has "at the beginning of your upkeep, if this creature isn't a token, create a token that's a copy of this creature\."\.?$/i, // Progenitor Mimic (nearEnters)
  /^you may have this creature enter as a copy of any creature on the battlefield, except (?:it isn't legendary, is an artifact in addition to its other types, and has myriad|it has vanishing 3 if that creature doesn't have vanishing)\.?$/i, NEAR.PILOT, NEAR.DAN_LEWIS, NEAR.RETURN_PAST, NEAR.RIVER_BOTTOM, NEAR.TWELFTH, NEAR.ME_COUNTERS, NEAR.ME_GRAVE, NEAR.ESCAPE_LAND, NEAR.CLARA_COLOR, NEAR.CLARA, NEAR.PSYCHIC_PAPER, NEAR.MASTER_LEGEND, NEAR.MASTER_TOKENS, NEAR.CONSPIRE_EXILE, NEAR.VALEYARD, NEAR.VALEYARD_VOTE, NEAR.ANGEL_SHUFFLE, NEAR.CASUALTY_FIRST, NEAR.TAKEOVER, NEAR.DRUMS_GOAD, NEAR.CYBER_AFFLICT, NEAR.EXERT_UNBLOCKABLE, NEAR.SNUFF_OUT, NEAR.PANDORICA_UNTAP, NEAR.FIREPLACE_ENTERS, NEAR.AS_FORETOLD,
  /^escape\s*[—-]\s*(?:\{[^}]+\})+, exile four other cards from your graveyard\.?$/i, NEAR.FOURTH_DOCTOR, NEAR.JO_GRANT, NEAR.READ_AHEAD_ALL, NEAR.SAGA_REPLICATE, NEAR.PERI, NEAR.PLANAR, NEAR.NO_MAX_HAND, NEAR.EIGHTH_DOCTOR, NEAR.DINOSAURS, NEAR.ALTAR, NEAR.VALENTIN, NEAR.DENNICK_TARGET, NEAR.DENNICK_EXILE, NEAR.OLAG, NEAR.TIBALT_EMBLEM, NEAR.RAD_LIFE, NEAR.MARIPOSA, NEAR.MEGASLOTH, NEAR.RAUL, NEAR.DEATHCLAWS, NEAR.CONSTRICTOR, NEAR.CONSTRICTOR_YOU, NEAR.BLOATFLY, NEAR.FACE_DOWN_FLY, NEAR.DOWN_DISCOUNT, NEAR.UNLEASH_ALL, NEAR.HYDRA_UP, NEAR.PROJEKTOR, NEAR.GRUNT, NEAR.INDOMITABLE, NEAR.DOUBLE_YOURS, NEAR.REPEAT_ATTACK, NEAR.MIMEOPLASM, NEAR.ODD_ZONE_DISCOUNT, NEAR.PLOT_DISCOUNT, NEAR.MORBID_DISCOUNT, NEAR.STRONG_BACK_AURA, NEAR.PURESTEEL, NEAR.UNOWNED_DISCOUNT, NEAR.FELIX, NEAR.TREASURE_EQUIP, NEAR.CHIMES, NEAR.ARBITER, NEAR.SHIKARI, NEAR.NISHOBA, NEAR.CONFORMITY, NEAR.SOULBINDERS, NEAR.CONTAINMENT, NEAR.MASTERWORK, NEAR.ARTIFACT_CONVOKE, NEAR.MADNESS_LIFE, NEAR.GORGER, NEAR.ALCHEMY, NEAR.LIFE_DISCOUNT, NEAR.MIND_EATER, NEAR.ELIXIR, NEAR.FEUD_CHOOSE, NEAR.FEUD, NEAR.IMPOSTER, NEAR.SHARED_FATE, NEAR.SHARED_PLAY, NEAR.UNCAST_COUNTERS, NEAR.SPELLS_MV, NEAR.THIEF, NEAR.LORE_EXILE, NEAR.THRINAX, NEAR.CREW_ALL];
NEAR.TRIGGERS = [NEAR.AMULET_VIGOR, NEAR.SHUFFLE_SELF_BACK, NEAR.AC_TRIGGER, NEAR.ARTIFACT_ENTERS, NEAR.LAND_TRIGGER_NOT_APPLIED, NEAR.SHUFFLE_GRAVE_BACK, NEAR.EQUIP_ALONE, NEAR.LENS, NEAR.SWORD_MEEK, NEAR.DUST_STALKER, NEAR.EQUIP_TRIGGER_NOT_APPLIED, NEAR.CITY_TRAITORS, NEAR.ENTERS_FROM_GRAVE_LOSE, NEAR.DRAGSTER, NEAR.CARAVEL, NEAR.CUNNING_AURA, NEAR.TAIL2_TRIGGER, NEAR.TAIL_TRIGGER, NEAR.DIGITAL_ONLY, NEAR.BUTLER_EVADE, NEAR.DILEMMA, NEAR.MIMIC_PAIR, NEAR.ILLUSORY_DEMON, NEAR.PHASES_IN_COUNTER, NEAR.HYBRID_COPY, NEAR.GHOUL_BLOCKED, NEAR.CLUE_SAC_RETURN, NEAR.VIZIER, NEAR.FACE_DOWN_EVADE, NEAR.TOUCH_RETURN, NEAR.AETHERMAGE, NEAR.SHIELD_BLOCK, NEAR.ELDER_MASTERY, NEAR.EVIDENCE_WATCH, NEAR.BEAMSPLITTER, NEAR.JESTER_PLAY, NEAR.EXHAUST_WATCH, NEAR.DEVOURER, NEAR.CAST_COPY_IF, NEAR.REPARATIONS, NEAR.SPEEDBALL, NEAR.PALLIATION, NEAR.CLOUD_COVER, NEAR.EXPLOITS_WATCH, NEAR.ISLAND_TAP_EXTRA, NEAR.CRYSTALLIZE_TARGET, NEAR.DON_RAPH, NEAR.FANTASTIC_FOUR, NEAR.FLARING_CINDER, NEAR.ACUITY_RETURN, NEAR.ROBE_HIT, NEAR.CRIME_RETURN, NEAR.ANTMAN_INSECT, NEAR.TOLUZ_EXILE, NEAR.METROPOLIS_ANGEL, NEAR.BIOESSENCE, NEAR.PRIZED_AMALGAM, NEAR.RIGO_ATTACK, NEAR.NOCTIS_EQUIP, NEAR.PORTAL_MANIP, NEAR.SOUNDWAVE_PARITY, NEAR.BOLAS_PW_CAST, NEAR.PRINCE_THRALLS, NEAR.ERIETTE, NEAR.LARA_RAID, NEAR.AEGAR, NEAR.VENSER_PROLIF, NEAR.KRANG_EXILE, NEAR.SLITHERWISP, NEAR.LAZAV_CRIME, NEAR.GANDALF_SUSPEND, NEAR.SOVEREIGNS, NEAR.LONIS_COUNTERS, NEAR.SLOGURK, NEAR.MARCHESA, NEAR.GOLDBUG_ATTACK, NEAR.GARLAND_MONARCH, NEAR.LYNDE_CURSE, NEAR.TALION_TRIGGER, NEAR.RING_TEMPTS_WATCH, NEAR.NINJUTSU_WATCH, NEAR.GRAVE_LEAVE_TREASURE, NEAR.TASHA_CAST, NEAR.BOMBADIL_TRIGGER, NEAR.SHARAE_TAP, NEAR.RAFIQ, NEAR.SKYGUARD, NEAR.AEGIS_ATTACH, NEAR.TYRANNY, NEAR.ELOCUTORS, NEAR.VOLO_COPY, NEAR.SONIC_DAMAGED, NEAR.BERTA_COUNTERS, NEAR.JIN_SAKAI, NEAR.VOIDWING, NEAR.IRENICUS_DRAW, NEAR.RIELLE_DISCARD, NEAR.IVY_COPY, NEAR.FLUBS, NEAR.HYLDA, NEAR.BENDING_DRAW, NEAR.ELROND, NEAR.GROLNOK_CROAK, NEAR.ALANIA, NEAR.AANG_LEAVES, NEAR.HOWLER_DISCARD, NEAR.MARY_READ, NEAR.ROOM_UNLOCK, NEAR.COUNCIL_FOUR, NEAR.NIV_VISIONARY, NEAR.EZURI_DRAW, NEAR.SATORU, NEAR.SIDISI_MILL, NEAR.AZULA_COPY, NEAR.CYCLE_WATCH, NEAR.TIMID, NEAR.RAIDER_BLOCKED, NEAR.MIROZEL, NEAR.SEARCH_CITY, NEAR.SLEEP_REMOVE, NEAR.PORT_INSPECTOR, NEAR.VEILED_CROC, NEAR.DUPLICITY_LOST, NEAR.TIDE_RESET, NEAR.COSMOGRAPHER, NEAR.TEAMWORK_CAST, NEAR.VEIL_BECOMES, NEAR.NUMBING, NEAR.PURGE_DISCARD, NEAR.VORTEX_DAMAGE, NEAR.TELEKINETIC_BONDS, NEAR.IMP_PHASE, NEAR.GOMAZOA_UNTAP, NEAR.ERTAI_FAMILIAR, NEAR.VEILED_SERPENT, NEAR.FEEDBACK, NEAR.SURVEILLANCE, NEAR.RELIC_BIND, NEAR.NAUTILUS_BLOCKED, NEAR.STUDENT_FLIP, NEAR.CONTEMPT, NEAR.TARGETED_SAC_PERM, NEAR.ETERNALIZE_DRAW, NEAR.DWINDLE, NEAR.POWER_LEAK, NEAR.EROSION, NEAR.DREAM_FIGHTER, NEAR.PHASE_IN_TRIGGER, NEAR.BLOCKER_SHRINKS, NEAR.SIFTERS, NEAR.POWER_TAINT, NEAR.SNOWFALL, NEAR.HOURGLASS_TAP, NEAR.UNSTABLE_MUTATION, NEAR.FROZEN_SOLID, NEAR.DAY_FLIP, NEAR.GIANT_SHARK, NEAR.SHAPE_STEALER, NEAR.GENJU_RETURN, NEAR.PSYCHIC_VENOM, NEAR.ENTRANCER, NEAR.PEDANTIC, NEAR.SABOTAGE, NEAR.PROJEKTOR_LOOT, NEAR.SLOW_MOTION, NEAR.SOULCIPHER, NEAR.JOKUL_ISLAND, NEAR.CANAL_COURIER, NEAR.ICE_CAGE, NEAR.BACKFIRE, NEAR.HESITATION, NEAR.VEILING_ODDITY, NEAR.SWINDLER, NEAR.APATHY_UPKEEP, NEAR.SUNKEN_HOPE, NEAR.SIREN_END, NEAR.HEIR_BLOCKED, NEAR.FERNY_BLOCKED, NEAR.BIOLUME_SAC, NEAR.JUSTICE_BOUNCED, NEAR.LIFETAP, NEAR.ZENDIKON_DIES, NEAR.DRAGON_WINGS, NEAR.NO_ISLANDS_SAC, NEAR.LUNAR_FORCE, NEAR.BELLTOWER, NEAR.SILUMGAR_EXPLOIT, NEAR.VORTEX_CAST, NEAR.VORTEX_NO_LANDS, NEAR.RAYNE, NEAR.DOCTOR_CAST, NEAR.REWRITE_TAPPED, NEAR.SLEUTH_CLUE, NEAR.COWARDICE, NEAR.TOWASHI, NEAR.ROOST, NEAR.FLOODGATE_FLYING, NEAR.VOLUTE, NEAR.QUEST_GRAVE, NEAR.CHARISMA, NEAR.SOUL_BARRIER, NEAR.UNBLOCKED_DO, NEAR.LIBRARY_GROW, NEAR.CRIME_SURVEIL, NEAR.TEO_ATTACK, NEAR.EXHAUST_DRAW, NEAR.NASSARI_GROW, NEAR.PHANTASMAL_TARGETED, NEAR.NIMRODEL, NEAR.THALAKOS, NEAR.DANCE_TOKEN_LEAVES, NEAR.WAKE_THRASHER, NEAR.EMISSARY_HIT, NEAR.COSI, NEAR.FBLTHP_HIT, NEAR.ESCAPE_PROTOCOL, NEAR.ERTAI_DELAY, NEAR.CRYOSHATTER, NEAR.MURKTIDE_GROW, NEAR.NARCOMOEBA, NEAR.MIND_SCULPTOR, NEAR.SLEEP_MAGIC_HIT, NEAR.ENERGY_FIELD_SAC, NEAR.WAN_LIBRARY, NEAR.EXPLOITS_WHEN, NEAR.SURGERY, NEAR.QUEEN_ICE, NEAR.CHRONIC_FLOOD, NEAR.BLADE_SOULS, NEAR.OVERBURDEN, NEAR.URZA_DISCARD, NEAR.ICEWROUGHT_TAP, NEAR.MYSTIC_REDACTION, NEAR.CURSE_TOME, NEAR.LASH_UNPAID, NEAR.EYE_STORM, NEAR.CREWED_FIRST, NEAR.COUNCIL_SCRY, NEAR.APRIL, NEAR.MERFOLK_ATTACK_DRAW, NEAR.POSSESSION_DRAW, NEAR.SEEING_ARBITER, NEAR.CURSE_ECHOES, NEAR.CRIME_MILL, NEAR.CRIME_LOOT, NEAR.TAMESHI, NEAR.MISTBIND, NEAR.VOLO_NOTE, NEAR.CURSE_SURVEILLANCE, NEAR.JOURNEY_DRAW, NEAR.NAMOR, NEAR.PARANORMAL, NEAR.STORMCHASER, NEAR.NEXT_SPELL_TWICE, NEAR.FBLTHP_TARGETED, NEAR.SUPER_INTELLIGENCE, NEAR.LOST_ISLE, NEAR.STANDSTILL, NEAR.LOKI_TARGET, NEAR.LULLMAGE, NEAR.TEMPORAL_ANCHOR, NEAR.SKYRAY, NEAR.BLUE_SPIRIT_DRAW, NEAR.NEERDIV_GRAVE, NEAR.LOCUS, NEAR.MARINER_SCRY, NEAR.WILLBREAKER, NEAR.DUPLICATOR, NEAR.GERALF, NEAR.ORVAR_DISCARD, NEAR.BRINELIN, NEAR.GANDALF_RING, NEAR.WATCHER_DRAW, NEAR.CURATOR_LEAVES, NEAR.SCRY_OR_SURVEIL, NEAR.DEEPROOT, NEAR.MYRIAD_POOLS, NEAR.SIGIL_SLEEP, NEAR.RONA_DAMAGED, NEAR.SHADOW_SECOND_SUN, NEAR.SHADOW_NINJA, NEAR.PARADOX_HAZE, NEAR.PACT, NEAR.CURIOSITY, NEAR.SECOND_SPELL, NEAR.PORT_MAGE, NEAR.JIN_COUNTER, NEAR.INTRUDER_UNTAP, NEAR.BARAL, NEAR.ZENOS_LEAVES, NEAR.SHINRYU_WIN, NEAR.CONTAMINATED, NEAR.KHARN_LOSE, NEAR.LOST_DAMNED, NEAR.RED_TERROR, NEAR.GHYRSON, NEAR.HARRIDAN, NEAR.LOCUS_BUFF, NEAR.CAMP_TAP, NEAR.PLANISPHERE, NEAR.EMET_SELCH, NEAR.HRAESVELGR, NEAR.URIANGER_WATCH, NEAR.LANIUS, NEAR.IMOTEKH, NEAR.MATTER_ABSORPTION, NEAR.GRAVE_ENTRY, NEAR.PSYCHOMANCER, NEAR.SCRIBE_ENERGY, NEAR.GENEROUS_PATRON, NEAR.LULU, NEAR.RIKKU, NEAR.MR_HOUSE, NEAR.ARADESH, NEAR.RAID_JUNK, NEAR.AUTUMN_WATCH, NEAR.MACCREADY, NEAR.COIN_ANY_WIN, NEAR.IT_BETRAYS, NEAR.KALDRA_EXILE, NEAR.MYRIAD_SPLIT, NEAR.COIN_WIN_HIT, NEAR.COIN_LOSE_HIT, NEAR.COIN_LUCK, NEAR.IMPULSIVE, NEAR.RISKY_MOVE, NEAR.AVALANCHE_PING, NEAR.HOJO_DRAW, /^when you next cast an instant spell, cast a sorcery spell, or activate a loyalty ability this turn, copy that spell or ability twice\. you may choose new targets for the copies\.?$/i, NEAR.SARKHAN_GUARD, NEAR.DESERT_WARFARE, NEAR.DARK_DEPTHS, NEAR.SURVEIL_WATCH, NEAR.WATCHER_HOURS, NEAR.TAIL_WATCH, NEAR.KOZ_RETURN, NEAR.TITANS_VANGUARD, NEAR.CELLARSPAWN, NEAR.ATHREOS_COIN, NEAR.PARNESSE_TAX, NEAR.PARNESSE_COPY, NEAR.SKYCLAVE, NEAR.BRALLIN, NEAR.SPIRIT_CAIRN, NEAR.AKIM, NEAR.CYCLE_FIRST, NEAR.SAVAI, NEAR.CRYSTAL_RESONANCE, NEAR.ASTRAL_DRIFT, NEAR.LIGHTNING_RIFT, NEAR.SPELLPYRE, NEAR.CYAN, NEAR.COIN_WIN, NEAR.SLIVER_HIT, NEAR.DIFFUSION, NEAR.SOWER, NEAR.WRATHFUL_RAPTORS, NEAR.REGAL_BEHEMOTH, NEAR.ARMASAUR, NEAR.KAALIA, NEAR.RIGHTEOUS_CAUSE, NEAR.EXP_LAB, NEAR.SKITTERSPIKE, NEAR.TURNED_UP, NEAR.GRAZILAXX, NEAR.EXPLOIT, NEAR.NIHILITH, NEAR.ZELLIX, NEAR.SEVINNE_COPY, NEAR.GRAVE_CAST_WATCH, NEAR.CALC_LICH, NEAR.TERRAMANCER, NEAR.GROVEDANCER, NEAR.SEFRIS, NEAR.DUNGEON_DONE, NEAR.NIHILOOR_ATTACK, NEAR.ROD_ABSORB, NEAR.WAND_ORCUS, NEAR.GUILTFEEDER, NEAR.BURGEONING, NEAR.WASTE_NOT, NEAR.MAGDA_TAP, NEAR.MARINER, NEAR.FALDORN, NEAR.AURORA, NEAR.BONECRUSHER, NEAR.NALFESHNEE, NEAR.KALAMAX_COPY, NEAR.PORTAL_MAGE, NEAR.KROS, NEAR.MAVERICK, NEAR.SKYBOON, NEAR.ICHORCLAW, NEAR.NORN_DECREE_HIT, NEAR.NORN_DECREE_ATTACK, NEAR.GRAFTED, NEAR.RENDMAW, NEAR.DEMON_COVENANT_ATTACK, NEAR.CISTERN, NEAR.OUBLIETTE, NEAR.WIDESPREAD_PANIC, NEAR.FLAYER, NEAR.GORGON_RECLUSE, NEAR.FOOLS_WISDOM, NEAR.KARAZIKAR_OTHER, NEAR.LORCAN, NEAR.FIENDLASH, NEAR.SHARE_SPOILS, NEAR.ENDREK_LIMIT, NEAR.PLAGUE_BOILER, NEAR.MIZZIX_EXP, NEAR.MELEK_COPY, NEAR.SKY_TYRANT, NEAR.ANOWON, NEAR.LAZAV, NEAR.STINKDRINKER, NEAR.FINEST_HOUR, NEAR.RIGHTEOUS_DRAW, NEAR.MYTH_DRAW, NEAR.SCALELORD, NEAR.BONEYARD_SCOURGE, NEAR.VALGAVOTH, NEAR.LORD_OF_PAIN, NEAR.BARBFLARE, NEAR.CORRIDOR, NEAR.FEAR_BURNING, NEAR.ARCHFIEND_SPITE, NEAR.BONE_MISER, NEAR.SKYFIRE, NEAR.DISA, NEAR.MAGMARCH, NEAR.ALTAR_GOYF, NEAR.MILLICENT, NEAR.DONAL, NEAR.TAPPED_FOE, NEAR.BISHOP, NEAR.BUNREI, NEAR.FIELD_SOULS, NEAR.DEREVI, NEAR.REFLECTION_ENTER, NEAR.WELL_OTHERS, NEAR.KRAKEN, NEAR.FIRKRAAG_GOAD, NEAR.FIRKRAAG_HIT, NEAR.DISSIPATION, NEAR.DEATH_KISS_ATTACK, NEAR.LOOT_ATTACK, NEAR.LOOT_DUNGEON, NEAR.EXILE_WATCH, NEAR.SOULHERDER, NEAR.NELLY_HIT, NEAR.FEATHER, NEAR.TROUBLE, NEAR.DARIEN, NEAR.TECTONIC, NEAR.SPITEFUL, NEAR.SEWER_CAST, NEAR.PATRON, NEAR.HAWK, NEAR.THRESHOLD, NEAR.WINDREADER, NEAR.COMBAT_HIT_PW, NEAR.SHANID, NEAR.VERRAK, NEAR.CURSE_INERTIA, NEAR.CURSE_GRAVES, NEAR.YUMA_DESERT, NEAR.POSTCOMBAT, NEAR.KAMI_EXILE, NEAR.ORDEAL_SAC, NEAR.BESS_ENTER, NEAR.ZURZOTH_ATTACK, NEAR.INDULGE, NEAR.STAMPEDE_DRAW, NEAR.OSKAR, NEAR.CUSTODI, NEAR.VERBOSITY, NEAR.FEY, NEAR.PUZZLE, NEAR.ERDWAL, NEAR.CAVE_DIVER, NEAR.NICANZIL_LAND, NEAR.NICANZIL_NONLAND, NEAR.BANDIT, NEAR.SASKIA, NEAR.ZHUR, NEAR.TYMNA, NEAR.BREATH, NEAR.KAZUUL, NEAR.DANNY, NEAR.BILL, NEAR.RIVER_SPOILERS, NEAR.STRAX_GROW, NEAR.COPY_GROW, NEAR.DIARY_EXILE, NEAR.SKULK_HIT, NEAR.BEAST, NEAR.GOADED_HIT, NEAR.CYBERMAT, NEAR.DONNA, NEAR.NINTH, NEAR.SALLY, NEAR.RORY, NEAR.WAR_DOCTOR_CLOCK, NEAR.REGEN_RESTORED, NEAR.SPACESHIP, NEAR.KATE_TOKENS, NEAR.WEDDING_DRAW, NEAR.WEDDING_LIFE, /^when (?:this enchantment|.+?) enters and at the beginning of your first main phase, exile target creature an opponent controls until (?:this enchantment|.+?) leaves the battlefield\.?$/i, /^when you attack with three or more creatures, transform .+?\.?$/i, /^when (?:garruk|.+?) has two or fewer loyalty counters on (?:him|her|it), transform (?:him|her|it)\.?$/i, /^at the beginning of each of your postcombat main phases, there is an additional beginning phase after this phase\.?$/i, NEAR.CYCLE_COUNTER, NEAR.AVACYN, NEAR.ELBRUS, NEAR.LOSES_GAME, NEAR.KINNAN, NEAR.KYTHEON, NEAR.MILA_ATTACK, NEAR.DENNICK_INVESTIGATE, NEAR.MILL_COUNTERS, NEAR.MILL_ZOMBIES, NEAR.MILL_ROACH, NEAR.MILL_LIFE, NEAR.ENCLAVE, NEAR.MARCUS, NEAR.RAPTOR, NEAR.BASE_22_ATTACK, NEAR.BIG_ATTACK_UP, NEAR.NEHEB, NEAR.CADETS, NEAR.PUNISHING, NEAR.HOWLING, NEAR.TARGETED_SAC, NEAR.PIRATE_TREASURE, NEAR.PIRATE_STEAL, NEAR.UNOWNED_ENTERS, NEAR.MANIFEST_UPKEEP, NEAR.UNOWNED_DIES, NEAR.CAZUR, NEAR.EDRIC, NEAR.ALONE_PUMP, NEAR.PLAGIARIST, NEAR.SUNSTEEL, NEAR.REYHAN, NEAR.TURNED_UP_SHRINK, NEAR.ARTISANS, NEAR.VENGEANCE_CAST, NEAR.VENGEANCE_LOSE, NEAR.HONOR_GUARD, NEAR.VITALITY, NEAR.DUELIST, NEAR.BRACERS, NEAR.CAGED_SUN, NEAR.PSYCHIC, NEAR.TEYSA, NEAR.GRAVE_PERIL, NEAR.VULTURE, NEAR.SERVITUDE_DIES, NEAR.ARDEN, NEAR.TOKENS_ATTACK, NEAR.ROAR];
NEAR.THEN = [NEAR.CASCADE_CAST, /^when(?:ever)? this creature transforms into (?:[^,]+, (?=\S+ \S+, ))?.+?, (.+)$/i, NEAR.MILA_TARGET, NEAR.MILL_QUEEN, NEAR.RADSTAG, /^when this (?:creature|land|permanent|enchantment|artifact) is turned face up, (?:you may )?(.+)$/i, /^whenever (?:this \w+ or )?(?:another|a) (?:permanent|creature)(?: you control)? is turned face up, (?:you may )?(.+?)(?:\.? this ability triggers only once each turn)?\.?$/i, NEAR.UNOWNED_CAST, NEAR.GRAVE_LEAVE_CREATURE, NEAR.UNTAPPED, NEAR.OPP_ODD_CAST, NEAR.VERONICA, NEAR.RENOWNED, NEAR.KARMIC, NEAR.ALONE, /^whenever a creature you control with an? [\w+/-]+ counter on it attacks, (.+)$/i, NEAR.CREWED, NEAR.KEY_UNTAP, NEAR.ENTER_UPKEEP, /^whenever you cast (?:another |an? )spell that has convoke, (?:you may )?(.+)$/i];
NEAR.COUNTS = [
  // Armorcraft Judge, Inspiring Call: "for each creature you control with a +1/+1 counter on it"
  [/^creatures? you control with an? ([\w+/-]+) counters? on (?:it|them)$/i, (g, m) => creatures(g, c => ((c.counters || {})[m[1].toLowerCase()] || 0) > 0).length],
  // Volcanic Vision: "that card's mana value" (the card it returned: g.lastMoved)
  [/^that card's mana value$/i, (g, m, self, ctx) => (g.lastMoved ? cmcOfInst(g.lastMoved, defOfCtx(ctx)) : 0)],
  // Surgehacker Mech: "twice the number of Vehicles you control"
  [/^twice the number of (.+)$/i, (g, m, self, ctx) => 2 * (countOf(g, m[1], self, ctx) || 0)],
  // Wyleth, Kemba: "for each Aura and Equipment attached to it", "for each Equipment attached to Kemba"
  [/^(aura and equipment|auras?|equipment) attached to (.+)$/i, (g, m, self) => {
    if (!self || !isSelf(m[2], self)) return 0;
    return G.attachmentsOf(g, self.iid).map(iid => g.cards[iid]).filter(c => c && (/aura/i.test(m[1]) && G.isAura(c) || /equipment/i.test(m[1]) && isA(c, 'equipment'))).length;
  }],
  // Cactus Preserve
  [/^the greatest mana value among your commanders$/i, (g, m, self, ctx) => (g ? Math.max(0, ...Object.values(g.cards).filter(c => c.commander).map(c => cmcOfInst(c, defOfCtx(ctx || {})))) : 1)],
  // Notorious Throng (read as the life the opponent lost this turn)
  [/^the damage dealt to your opponents this turn$/i, (g, m, self, ctx) => { const o = g && otherTable(g); return o ? o.lostLife || 0 : 1; }],
  // Surge of Brilliance, Impending Flux: spells cast this turn from anywhere other than your hand
  [/^spells? you've cast this turn from anywhere other than your hand$/i, g => (g.spellTurn === g.turn ? (g.castThisTurn || []).filter(c => c.from && c.from !== 'hand').length : 0)],
  // Traverse Eternity: "the greatest mana value among historic permanents you control"
  [/^the greatest mana value among historic permanents you control$/i, (g, m, self, ctx) => Math.max(0, ...permanents(g).filter(c => isHistoric(c)).map(c => cmcOfInst(c, defOfCtx(ctx))))],
  // Jamie McCrimmon: "where X is that spell's mana value" (the spell cast)
  [/^that spell's mana value$/i, (g, m, self, ctx) => (ctx && ctx.castSpell ? cmcOfInst(ctx.castSpell, defOfCtx(ctx)) : 0)],
  // Vault 87: "the greatest power among Mutants you control"
  [/^the greatest power among (\w+?)s you control$/i, (g, m, self, ctx) => Math.max(0, ...creatures(g, c => isA(c, m[1])).map(c => stats(c, factsOf(c, defOfCtx(ctx))).pow))],
  // Duskana: "for each creature you control with base power and toughness 2/2" (face-down ones are)
  [/^creatures? you control with base power and toughness (\d+)\/(\d+)$/i, (g, m, self, ctx) => (m[1] === '2' && m[2] === '2' ? g.zones.battlefield.filter(iid => g.cards[iid].faceDown && !g.cards[iid].phasedOut).length : 0) + creatures(g, c => { const f = c.custom && c.custom.pt ? { power: c.custom.pt.split('/')[0], toughness: c.custom.pt.split('/')[1] } : factsOf(c, defOfCtx(ctx)); return String(f.power) === m[1] && String(f.toughness) === m[2]; }).length],
  // Brion Stoutarm: "the sacrificed creature's power" (app.js keeps lastSacCard)
  [/^the sacrificed creature's power$/i, (g, m, self, ctx) => { const c = g.lastSacCard; return c ? Math.max(0, num((c.custom && c.custom.pt ? { power: c.custom.pt.split('/')[0] } : factsOf(c, defOfCtx(ctx))).power)) : 0; }],
  // Animal Friend: "for each Aura and Equipment attached to this creature other than Animal Friend"
  [/^aura and equipment attached to this creature other than (.+)$/i, (g, m, self) => (self ? G.attachmentsOf(g, self.iid).map(iid => g.cards[iid]).filter(c => c && c.name !== m[1] && (G.isAura(c) || isA(c, 'equipment'))).length : 0)],
  // Agility/Perception Bobblehead: "the number of Bobbleheads you control"
  [/^bobbleheads you control$/i, g => permanents(g).filter(c => isA(c, 'bobblehead')).length],
  // Stinging Study: "the mana value of a commander you own on the battlefield or in the command zone"
  [/^the mana value of a commander you own on the battlefield or in the command zone$/i, (g, m, self, ctx) => Math.max(0, ...Object.values(g.cards).filter(c => c.commander && !c.owner && ['battlefield', 'command'].includes(c.zone)).map(c => cmcOfInst(c, defOfCtx(ctx))))],
  // Death's Presence: "the power of the creature that died" (ctx.dead)
  [/^the power of the creature that died$/i, (g, m, self, ctx) => (ctx && ctx.dead ? Math.max(0, stats(ctx.dead, factsOf(ctx.dead, defOfCtx(ctx))).pow) : 0)],
  // Bloodhusk Ritualist: "the number of times it was kicked"
  [/^times? (?:it|this creature) was kicked$/i, (g, m, self) => (self && self.kickCount) || 0],
  // Parting Thoughts: "the number of counters on that creature" (applyTarget keeps them: lastTargetCounters)
  [/^counters on that creature$/i, g => g.lastTargetCounters || 0],
  // Strefan: "for each player who lost life this turn"
  [/^players? who lost life this turn$/i, (g, m, self, ctx) => [g, otherOf(g, ctx)].filter(t => t && (t.lostLife || 0) > 0).length],
  // Fiery Encore: the card it discarded (discardWatch's lastDiscardedIid)
  [/^the discarded nonland card's mana value$/i, (g, m, self, ctx) => { const c = g.cards[g.lastDiscardedIid]; return c && c.discardedTurn === g.turn && !G.isLand(c) ? cmcOfInst(c, defOfCtx(ctx)) : 0; }],
];
NEAR.CONDITIONS = [
  [/^you control a desert or there is a desert card in your graveyard$/i, g => permanents(g).some(c => isA(c, 'desert')) || g.zones.graveyard.some(iid => isA(g.cards[iid], 'desert'))], // Wall of Forgotten Pharaohs
  [/^an? (\w+), (\w+), (\w+), or (\w+) entered the battlefield under your control this turn$/i, (g, m) => creatures(g, c => c.enteredTurn === g.turn && [m[1], m[2], m[3], m[4]].some(t => isA(c, t))).length > 0], // Lilypad Village
  [/^an opponent has (\w+) or more poison counters$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); return !!o && (o.poison || 0) >= toNumber(m[1]); }], // The Seedcore
  [/^you have exactly (\w+) cards in hand$/i, (g, m) => g.zones.hand.length === toNumber(m[1])], // Library of Alexandria
  [/^you have exactly zero or seven cards in hand$/i, g => g.zones.hand.length === 0 || g.zones.hand.length === 7], // The Biblioplex
  [/^the number of other caves you control plus the number of cave cards in your graveyard is three or greater$/i, (g, m, ctx) => permanents(g).filter(c => c !== (ctx && ctx.self) && isA(c, 'cave')).length + g.zones.graveyard.filter(iid => isA(g.cards[iid], 'cave')).length >= 3], // Cavernous Maw
  [/^you control another colorless creature$/i, (g, m, ctx) => creatures(g, c => c !== (ctx && ctx.self) && !colorsOfInst(c, defOfCtx(ctx)).length).length > 0], // Skitterskin, Dominator Drone
  [/^you control a legendary (creature|artifact|planeswalker)$/i, (g, m) => permanents(g).some(c => isA(c, 'legendary') && (m[1].toLowerCase() === 'creature' ? G.isCreature(c) : isA(c, m[1])))], // Rivendell
  [/^you control an? (white|blue|black|red|green) permanent$/i, (g, m, ctx, o, defOf) => permanents(g).some(c => colorsOfInst(c, defOf || lastDefOf || (() => null)).includes({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[m[1].toLowerCase()]))], // View from Above
  [/^its power is (\d+) or less$/i, (g, m, ctx, o, defOf) => !!(ctx && ctx.self) && stats(ctx.self, factsOf(ctx.self, defOf || lastDefOf || (() => null))).pow <= Number(m[1])], // Writ of Passage
  [/^a land entered under your control this turn$/i, g => permanents(g).some(c => G.isLand(c) && c.enteredTurn === g.turn)], // Mysteries of the Deep
  [/^you control a sea creature$/i, g => ['fish', 'octopus', 'otter', 'seal', 'serpent', 'whale'].some(k => permanents(g).some(c => isA(c, k)))], // Unagi's Spray
  [/^you've discarded a card this turn$/i, g => g.discardTurn === g.turn && (g.discardCount || 0) > 0], // Recalibrate
  [/^you have (\d+) or less life$/i, (g, m) => lifeOf(g) <= Number(m[1])], // Second Chance
  [/^defending player controls an? (\w+)$/i, (g, m, ctx) => { const o = otherOf(g, ctx) || otherTable(g); return !!(o && o.zones && permanents(o).some(c => isA(c, m[1].toLowerCase()))); }], // Scrapdiver Serpent
  [/^at least three (white|blue|black|red|green) mana was spent to cast this spell$/i, (g, m) => permanents(g).filter(c => G.isLand(c) && (c.producedMana || []).includes({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[m[1].toLowerCase()])).length >= 3], // Unexplained Vision (adamant: three lands of that color)
  [/^it was bargained$/i, (g, m, ctx) => !!(ctx && ctx.self && ctx.self.bargained)], // Tenacious Tomeseeker
  [/^you haven't cast a spell this turn$/i, g => !(g.spellTurn === g.turn && (g.castThisTurn || []).length)], // Stoic Sphinx
  [/^you control another creature named (.+)$/i, (g, m, ctx) => creatures(g, c => c !== (ctx && ctx.self) && c.name.toLowerCase() === m[1].toLowerCase()).length > 0], // Faerie Miscreant
  [/^it wasn't kicked$/i, (g, m, ctx) => !(ctx && ctx.self && ctx.self.kicked)], // Sphinx of Lost Truths
  [/^there's an? (\w+) card in your graveyard$/i, (g, m) => g.zones.graveyard.some(iid => isA(g.cards[iid], m[1].toLowerCase()))], // First-Time Flyer
  [/^it's attacking$/i, (g, m, ctx) => !!(ctx && ctx.self && ctx.self.attacking)], // Kitesail Corsair
  [/^you own a card in exile$/i, g => g.zones.exile.length > 0], // Dreadlight Monstrosity
  [/^(\w+) or more cards are in your graveyard$/i, (g, m) => g.zones.graveyard.length >= (toNumber(m[1]) || 0)], // Sidequest: Card Collection
  [/^you discarded a card this turn$/i, g => g.discardTurn === g.turn && (g.discardCount || 0) > 0], // Mysterio's Mirage
  [/^you've drawn (\w+) or more cards this turn$/i, (g, m) => (g.drawnThisTurn || 0) >= (toNumber(m[1]) || 0)], // Lyra, Tolarian Archangel
  [/^you control an? (white|blue|black|red|green)(?: or (white|blue|black|red|green))? permanent$/i, (g, m) => { const want = [m[1], m[2]].filter(Boolean).map(w => ({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' })[w.toLowerCase()]); return permanents(g).some(c => colorsOfInst(c, lastDefOf).some(k => want.includes(k))); }], // Jeskai Runemark
  [/^you control another snow permanent$/i, (g, m, ctx) => permanents(g).some(c => c !== (ctx && ctx.self) && isA(c, 'snow'))], // Blizzard Strix
  [/^you've committed a crime this turn$/i, g => g.crimeTurn === g.turn], // Nimble Brigand
  [/^you control an? (\w+) planeswalker$/i, (g, m) => permanents(g).some(c => isPlaneswalker(c) && isA(c, m[1].toLowerCase()))], // Jace's Triumph
  [/^you control another artifact creature$/i, (g, m, ctx) => creatures(g, c => c !== (ctx && ctx.self) && isA(c, 'artifact')).length > 0], // Iron Man
  [/^you have (\w+) or more cards in hand$/i, (g, m) => g.zones.hand.length >= (toNumber(m[1]) || 0)], // Wiretapping
  [/^it isn't a token$/i, (g, m, ctx) => !((ctx && (ctx.dead || ctx.self)) || {}).token], // Sphinx of False Conclusions
  [/^you have no cards in hand$/i, g => g.zones.hand.length === 0], // Plan the Heist
  [/^you have (\d+) or more cards in your library$/i, (g, m) => g.zones.library.length >= Number(m[1])], // Battle of Wits
  [/^you control an artifact creature$/i, g => creatures(g, c => isA(c, 'artifact')).length > 0], // Machine Over Matter
  [/^you've cast (\w+) or more instant and sorcery spells this turn$/i, (g, m) => g.spellTurn === g.turn && (g.castThisTurn || []).filter(x => /\b(instant|sorcery)\b/i.test(x.typeLine || '')).length >= (toNumber(m[1]) || 0)], // Case of the Ransacked Lab
  [/^there are (\w+) or more cards in your graveyard$/i, (g, m) => g.zones.graveyard.length >= (toNumber(m[1]) || 0)], // Case of the Shifting Visage
  [/^an opponent lost (\w+) or more life this turn$/i, (g, m, ctx) => { const o = otherTable(g); return !!o && (o.lostLife || 0) >= toNumber(m[1]); }], // Sygg
  [/^its prowl cost was paid$/i, (g, m, ctx) => !!(ctx && ctx.self && ctx.self.prowled)], // Latchkey Faerie
  [/^two or more players have lost the game$/i, () => false], // Hot Pursuit (two players)
  [/^(.+?) is in the command zone$/i, (g, m, ctx) => !!(ctx && ctx.self) && ctx.self.zone === 'command'], // Oloro
  [/^it was kicked with its (?:\{[^}]+\})+ kicker$/i, (g, m, ctx) => !!(ctx && ctx.self && ctx.self.kicked)], // Stormscape Battlemage (either kicker)
  [/^you control another creature with a \+1\/\+1 counter on it$/i, (g, m, ctx) => creatures(g, c => c !== (ctx && ctx.self) && ((c.counters || {})['+1/+1'] || 0) > 0).length > 0], // Zegana
  [/^its power is (\d+) or greater$/i, (g, m, ctx, o, defOf) => !!(ctx && ctx.self) && stats(ctx.self, factsOf(ctx.self, defOf || lastDefOf || (() => null))).pow >= Number(m[1])], // Angelic Sell-Sword
  [/^an opponent is the monarch$/i, (g, m, ctx) => { const o = otherTable(g); return !!(o && o.monarch && (!g.monarch || o.monarch > g.monarch)); }], // Queen Marchesa
  // Keeper of the Accord, Aerial Surveyor: "if that player (defending player) controls more creatures (lands) than you"
  [/^(?:that|defending) player controls more (creatures|lands) than you$/i, (g, m, ctx, o) => { const k = singular(m[1].toLowerCase()); return !!o && permanents(o).filter(p => isA(p, k)).length > permanents(g).filter(p => isA(p, k)).length; }],
  // Zaffai: "If that spell's mana value is 5 or greater, …" (the spell cast: ctx.castSpell)
  [/^that spell's mana value is (\d+) or greater$/i, (g, m, ctx, o, defOf) => !!ctx && !!ctx.castSpell && cmcOfInst(ctx.castSpell, defOf) >= Number(m[1])],
  // Jason Bright: "if its power was different from its base power" (it had +1/+1 or -1/-1 counters: nearDied keeps them)
  [/^its power was different from its base power$/i, (g, m, ctx) => { const d = ctx && ctx.dead; const k = (d && d.diedCounters) || {}; return (k['+1/+1'] || 0) !== (k['-1/-1'] || 0); }],
  // Guardian Project: "if it doesn't have the same name as another creature you control or a creature card in your graveyard"
  [/^it doesn't have the same name as another creature you control or a creature card in your graveyard$/i, (g, m, ctx) => { const c = ctx && (ctx.entered || ctx.self); return !!c && !creatures(g, x => x !== c && x.name === c.name).length && !g.zones.graveyard.some(iid => G.isCreature(g.cards[iid]) && g.cards[iid].name === c.name); }],
  // Lash Out, Pollen Lullaby, Whirlpool Whelm: "If you win, …" (the clash just made: g.clashWon)
  [/^you win$/i, g => !!g.clashWon],
  // Fathom Fleet Captain: "if you control another nontoken Pirate"
  [/^you control another nontoken (\w+)$/i, (g, m, ctx) => creatures(g, c => c !== (ctx && ctx.self) && !c.token && isA(c, m[1])).length > 0],
  // Enterprising Scallywag: "if you descended this turn" (a permanent card went to your graveyard: cardMoved)
  [/^you descended this turn$/i, g => g.descendTurn === g.turn],
  // Smirking Spelljacker: "if a card is exiled with it"
  [/^a card is exiled with it$/i, (g, m, ctx) => !!ctx && !!ctx.self && g.zones.exile.some(iid => g.cards[iid].exiledWith === ctx.self.iid)],
  // Grim Reaper's Sprint: "If it's your main phase, …"
  [/^it's your main phase$/i, g => !g.offTurn && !creatures(g).some(c => c.attacking)],
  // Ian the Reckless: "if it's modified"
  [/^it's modified$/i, (g, m, ctx) => { const c = ctx && ctx.self; return !!c && (Object.values(c.counters || {}).some(v => v > 0) || G.attachmentsOf(g, c.iid).length > 0); }],
  // Gunner Conscript: "if it was enchanted" / "if it was equipped" (nearDied keeps it)
  [/^it was (enchanted|equipped)$/i, (g, m, ctx) => { const c = ctx && (ctx.dead || ctx.self); return !!c && !!(c.diedWith || {})[m[1].toLowerCase()]; }],
  // Wall of Mourning (coven): "if you control three or more creatures with different powers"
  [/^you control (\w+) or more creatures with different powers$/i, (g, m, ctx, o, defOf) => new Set(creatures(g).map(c => stats(c, factsOf(c, defOf)).pow)).size >= toNumber(m[1])],
  // Angel of the Dire Hour: "if you cast it from your hand"
  [/^you cast it from your hand$/i, (g, m, ctx) => !!(ctx && ctx.self && ctx.self.wasCast && ctx.self.castFrom === 'hand')],
  // Temur Battle Rage (ferocious)
  [/^you control a creature with power (\d+) or greater$/i, (g, m, ctx, o, defOf) => creatures(g).some(c => stats(c, factsOf(c, defOf)).pow >= Number(m[1]))],
  // Primal Growth
  [/^this spell wasn't kicked$/i, (g, m, ctx) => !(ctx && ctx.self && ctx.self.kicked)],
  // Hexplate Wallbreaker: "if it's the first combat phase of the turn" (none added this turn yet: extraCombat)
  [/^it's the first combat phase of the turn$/i, g => g.extraCombatTurn !== g.turn],
];
// The top n cards of table o's library, exiled and taken over by table g: playable (playable: { forever, turn, anyMana, free }) by g.
function stealTop(g, o, n, playable) {
  const got = [];
  for (let i = 0; i < n && o && o.zones.library.length; i++) {
    const c = takeCard(o, o.zones.library[0], g, 'exile', { quiet: true, defOf: lastDefOf });
    c.playable = { ...playable };
    got.push(c);
  }
  return got;
}
// Manifest dread: of the top two cards, the better one manifested (a creature card first), the other into the graveyard.
function manifestDread(g) {
  const ids = g.zones.library.slice(0, 2);
  if (!ids.length) return null;
  const pick = [...ids].sort((a, b) => (G.isCreature(g.cards[b]) - G.isCreature(g.cards[a])) || (cmcOfInst(g.cards[b], lastDefOf || (() => null)) - cmcOfInst(g.cards[a], lastDefOf || (() => null))))[0];
  const k = g.zones.library.indexOf(pick);
  if (k > 0) { g.zones.library.splice(k, 1); g.zones.library.unshift(pick); }
  const c = manifestFrom(g, g);
  ids.filter(iid => iid !== pick).forEach(iid => G.move(g, iid, 'graveyard'));
  if (permanents(g).some(w => oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.PARANORMAL.test(l)))) ids.filter(iid => iid !== pick && g.cards[iid].zone === 'graveyard').forEach(iid => G.move(g, iid, 'hand')); // Paranormal Analyst
  return c;
}
const mainColorOfTable = (t, defOf) => { const n = {}; [...permanents(t), ...t.zones.hand.map(iid => t.cards[iid])].forEach(c => colorsOfInst(c, defOf).forEach(k => { n[k] = (n[k] || 0) + 1; })); return Object.entries(n).sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || 'W'; };
// Venture into the dungeon (one dungeon here, read as Lost Mine of Phandelver: scry 1, a Treasure, a +1/+1 counter, a card; then it's
// completed and "whenever you complete a dungeon" triggers). Hama Pashar: each room twice.
function venture(g, ctx) {
  const defOf = defOfCtx(ctx || {});
  const room = g.dungeonRoom = (g.dungeonRoom || 0) + 1;
  const times = 1 + permanents(g).filter(w => oracleLines(w, defOf).some(l => NEAR.HAMA.test(l))).length;
  for (let i = 0; i < times; i++) {
    if (room === 1) runEffect(g, 'scry 1', ctx || { defOf });
    else if (room === 2) artifactTokens(g, { name: 'Dungeon' }, 1, 'treasure');
    else if (room === 3) { const c = creatures(g).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf))[0]; if (c) G.counter(g, c.iid, '+1/+1', 1, { effect: true }); }
    else G.drawCards(g, 1, !!(lastTables.find(t => t && t.bot) && g !== lastTables.find(t => t && t.bot)));
  }
  G.log(g, `Ventured into the dungeon (room ${room} of 4).`);
  if (room < 4) return;
  g.dungeonRoom = 0;
  g.dungeonsDone = (g.dungeonsDone || 0) + 1;
  permanents(g).forEach(w => { const dd = oracleLines(w, defOf).map(l => NEAR.DUNGEON_DONE.exec(l)).find(Boolean); if (dd) runEffect(g, dd[1].replace(/5\/5 red dragon/i, '5/5 red Dragon'), { ...(ctx || {}), self: w, defOf }); });
}
const deliriumOf = g => new Set(g.zones.graveyard.flatMap(iid => CARD_TYPE_CHOICES.filter(k => isA(g.cards[iid], k)))).size >= 4;
const PARTY = ['cleric', 'rogue', 'warrior', 'wizard'];
const partyOf = g => { const used = []; creatures(g).forEach(c => { const k = PARTY.find(x => isA(c, x) && !used.some(u => u.k === x)); if (k) used.push({ k, c }); }); return used; };
// Rendmaw: each player creates a tapped, goaded 2/2 flying Bird.
function rendmawBirds(s, w, defOf) {
  [s, otherTable(s)].filter(t => t && t.zones).forEach(t => { const tok = G.createToken(t, { id: 'Bird', name: 'Bird', typeLine: 'Token Creature — Bird', custom: true, pt: '2/2', text: 'Flying' }, { quiet: true }); if (!tok) return; tok.tokenColors = ['B']; tok.tapped = true; goad(s, tok); if (tok.goad) tok.goad.forever = true; });
}
// Poison counters for table t.
const addPoison = (t, n) => { if (t && n > 0) t.poison = (t.poison || 0) + n; };
const kindsOfCounters = g => new Set(permanents(g).flatMap(c => Object.entries(c.counters || {}).filter(([, v]) => v > 0).map(([k]) => k))).size;
// The keyword counters / grants of Symbiotic Swarm (Kathril, Selective Adaptation, Cairn Wanderer, Soulflayer, Majestic Myriarch).
const SWARM_KW = ['flying', 'first strike', 'double strike', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance', 'fear', 'shroud'];
const kwOfCard = (c, defOf) => { const k = keywords(oracleText(c, defOf || lastDefOf || (() => null))); return SWARM_KW.filter(x => k.includes(x)); };
// Suspect a creature: menace, can't block (for good here).
const suspect = c => { if (!c) return; c.suspected = true; c.extraKw = [...new Set([...(c.extraKw || []), 'menace', "can't block"])]; };
// A Desert, or any land of a table with Dune Chanter (t: the card's table).
const isDesert = (c, t, defOf) => isA(c, 'desert') || (G.isLand(c) && oracleLines(c, defOf || lastDefOf || (() => null)).some(l => NEAR.PLANAR_NEXUS.test(l))) || (G.isLand(c) && !!t && permanents(t).some(w => oracleLines(w, defOf || lastDefOf || (() => null)).some(l => NEAR.DUNE_CHANTER.test(l))));
// Base power and toughness 1/1 (Bess).
const base11 = (c, defOf) => { const f = factsOf(c, defOf || lastDefOf || (() => null)); return (c.custom && c.custom.pt === '1/1') || (String(f.power) === '1' && String(f.toughness) === '1'); };
// Alliance: how many times this ability of c resolved this turn (counting this one).
const allianceCount = (g, c) => { if (!c) return 1; c.alliance = c.alliance && c.alliance.turn === g.turn ? { turn: g.turn, n: c.alliance.n + 1 } : { turn: g.turn, n: 1 }; return c.alliance.n; };
// Custodi Lich: table s became the monarch: the other side sacrifices a creature.
function monarchWatch(s) {
  const defOf = lastDefOf || (() => null);
  const o = otherTable(s);
  for (const w of permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.CUSTODI.test(l)))) {
    const c = o && creatures(o, x => !cantSac(x, defOf)).sort((a, b) => worthOf(a, defOf) - worthOf(b, defOf))[0];
    if (c) { G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); G.log(s, `${w.name}: ${c.name} was sacrificed.`); }
  }
}
// Connive n for creature c of table g: draw n, discard n (the worst), a +1/+1 counter for each nonland discarded.
function conniveN(g, c, n, ctx) {
  if (!c || !n) return;
  G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g));
  let k = 0;
  for (let i = 0; i < n; i++) { const w = worstInHand(g); if (!w) break; if (!G.isLand(g.cards[w])) k++; G.move(g, w, 'graveyard'); }
  if (k && c.zone === 'battlefield') G.counter(g, c.iid, '+1/+1', k, { effect: true });
}
// The player whose turn it is ("that player" of "each player's upkeep / end step").
const activeTable = (g, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); return [game, game && game.bot && game.bot.s].filter(Boolean).find(t => !t.offTurn) || g; };
const otherTable = t => lastTables.find(x => x && x.zones && x !== t);
const isOutlaw = c => ['assassin', 'mercenary', 'pirate', 'rogue', 'warlock'].some(k => isA(c, k));
// How many times a mutated creature has mutated (the cards merged onto it).
const mutations = (g, c) => (c ? Object.values(g.cards).filter(x => x.zone === 'battlefield' && x.mutatedOnto === c.iid).length : 0);
// Table g takes creature c of table o until end of turn (untapped, hasty).
function borrow(g, o, c, ctx) {
  const defOf = defOfCtx(ctx);
  const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
  const mine = gainControl(o, c.iid, g, defOf);
  if (!mine) return null;
  mine.tapped = false;
  mine.tappedFor = null;
  mine.enteredTurn = -1;
  mine.pump = { pow: 0, tou: 0, ...mine.pump, kw: [...new Set([...((mine.pump && mine.pump.kw) || []), 'haste'])] };
  if (game) atNextEnd(game, g, { giveBack: mine.iid });
  return mine;
}
// A creature of table g explored (land: it was a land card): Merfolk Cave-Diver, Nicanzil.
function exploreWatch(g, who, land, ctx) {
  const defOf = defOfCtx(ctx);
  for (const w of permanents(g)) {
    for (const l of oracleLines(w, defOf)) {
      if (NEAR.CARAVEL.test(l)) G.counter(g, w.iid, '+1/+1', 1, { effect: true }); // Shadowed Caravel
      if (NEAR.CAVE_DIVER.test(l)) { pumpBy(w, 1, 0); w.pump.kw = [...new Set([...(w.pump.kw || []), 'unblockable'])]; }
      if (NEAR.NICANZIL_LAND.test(l) && land) { const c = g.zones.hand.map(iid => g.cards[iid]).find(x => G.isLand(x)); if (c) { G.move(g, c.iid, 'battlefield', { put: true }); c.tapped = true; } }
      if (NEAR.NICANZIL_NONLAND.test(l) && !land) G.counter(g, w.iid, '+1/+1', 1, { effect: true });
    }
  }
}
// Deeproot Historian: a Merfolk or Druid card in the graveyard of a table with one has retrace.
const historianRetrace = (inst, defOf) => (isA(inst, 'merfolk') || isA(inst, 'druid')) && lastTables.some(t => t && t.zones && t.cards[inst.iid] === inst && permanents(t).some(w => oracleLines(w, defOf).some(l => NEAR.HISTORIAN.test(l))));
// Join forces: the caster (table g) pays with all its untapped lands; returns X.
function joinForces(g) {
  const lands = permanents(g).filter(c => G.isLand(c) && !c.tapped);
  lands.forEach(c => { c.tapped = true; });
  return lands.length;
}
// A villainous choice for table o (the opponent): how many times (The Valeyard on the chooser's side t: once more each).
const villainTimes = (t, defOf) => 1 + (t ? permanents(t).filter(c => oracleLines(c, defOf || lastDefOf).some(l => NEAR.VALEYARD.test(l))).length : 0);
// A creature turned into a 2/2 Cyberman artifact creature (for good): face-down in the rules, a plain 2/2 here so it fights.
function cybermanize(t, c) {
  if (!c) return;
  c.original = c.original || { id: c.id, name: c.name, typeLine: c.typeLine, bot: c.bot, copiedName: null };
  c.typeLine = 'Artifact Creature — Cyberman';
  c.becomes = { pt: '2/2', types: ['cyberman', 'artifact'], kw: [], forever: true, loseAll: true };
  c.cyberman = true;
}
// Time travel (table g): each suspended card you own loses a time counter (cast when the last comes off); your other permanents with time counters get one
// more (Regenerations Restored loses one).
function timeTravel(g, ctx) {
  const defOf = defOfCtx(ctx);
  const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
  for (const c of g.zones.exile.map(iid => g.cards[iid]).filter(c => c && c.suspended && ((c.counters || {}).time || 0) > 0)) {
    G.counter(g, c.iid, 'time', -1);
    timeRemoved(game, g, c, defOf, ctx);
    if (c.counters.time > 0) continue;
    timeTravelCast(g, c, ctx);
  }
  for (const c of permanents(g).filter(c => ((c.counters || {}).time || 0) > 0)) {
    if (oracleLines(c, defOf).some(l => NEAR.REGEN_RESTORED.test(l))) { G.counter(g, c.iid, 'time', -1); timeRemoved(game, g, c, defOf, ctx); }
    else G.counter(g, c.iid, 'time', 1, { effect: true });
  }
  G.log(g, 'Time traveled.');
}
// The last time counter came off suspended card c of table g: it's cast for free.
function timeTravelCast(g, c, ctx) {
  const defOf = defOfCtx(ctx);
  const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot);
  delete c.suspended;
  c.freeCast = true;
  G.log(g, `${c.name}: the last time counter came off, so it's cast for free.`);
  G.move(g, c.iid, 'battlefield', { cast: true });
  if (game && isOpps(game, g) && c.zone === 'battlefield' && /\b(instant|sorcery)\b/i.test(front(c.typeLine))) { runFor(game, g, c, spellText(c, defOf), 'resolved', null, defOf); if (c.zone === 'battlefield') G.move(g, c.iid, 'graveyard'); }
}
// A time counter came off card c of table s: Regenerations Restored, Dinosaurs on a Spaceship.
function timeRemoved(game, s, c, defOf, ctx) {
  if (!c) return;
  const wh = c.zone === 'exile' && oracleLines(Object.assign({}, c, { faceDown: false }), defOf).map(l => NEAR.WATCHER_HOURS.exec(l)).find(Boolean); // Watcher of Hours
  if (wh) runEffect(s, wh[1], { self: c, defOf, other: game && (s === game ? game.bot && game.bot.s : game) });
  for (const l of oracleLines(Object.assign({}, c, { faceDown: false }), defOf)) {
    if (NEAR.REGEN_RESTORED.test(l) && c.zone === 'battlefield') {
      runEffect(s, 'scry 1. you gain 1 life', { self: c, defOf, other: game && (s === game ? game.bot && game.bot.s : game) });
      if (!((c.counters || {}).time > 0)) { G.move(s, c.iid, 'exile'); runEffect(s, 'take an extra turn after this one', { self: c, defOf }); }
    }
    const sp = NEAR.SPACESHIP.exec(l);
    if (sp && c.zone === 'exile') runEffect(s, sp[1], { self: c, defOf, other: game && (s === game ? game.bot && game.bot.s : game) });
  }
}
// Historic: legendary, artifact or Saga.
const isHistoric = c => /\b(legendary|artifact|saga)\b/i.test(front(c.typeLine || ''));
// Rad counters on table t (Winding Constrictor: one more).
function giveRad(t, n) {
  if (!t || !(n > 0)) return;
  n += permanents(t).filter(c => oracleLines(c, lastDefOf).some(l => NEAR.CONSTRICTOR_YOU.test(l))).length;
  t.rad = (t.rad || 0) + n;
  G.log(t, `${n} rad counter${n === 1 ? '' : 's'} (now ${t.rad}).`);
}
// Manifest the top card of table o's library onto table g (a face-down 2/2).
function manifestFrom(g, o) {
  if (!o || !o.zones.library.length) return null;
  const c = o === g ? g.cards[g.zones.library[0]] : takeCard(o, o.zones.library[0], g, 'exile', { quiet: true, defOf: lastDefOf });
  G.move(g, c.iid, 'battlefield', { put: true, faceDown: true });
  c.manifested = true; // turned up for its mana cost if it's a creature card (morphCost)
  return c;
}
// Turn a face-down permanent of table s up (free), with its triggers.
function turnUp(game, s, inst, defOf, ctx) {
  if (!inst || !inst.faceDown) return;
  inst.faceDown = false;
  if (permanents(s).some(w => oracleLines(w, defOf || lastDefOf || (() => null)).some(l => NEAR.TURNED_UP.test(l)))) G.counter(s, inst.iid, '+1/+1', 1, { effect: true }); // Growing Dread
  G.log(s, `${inst.name} was turned face up.`);
  if (s === game) turnedFaceUp(game, inst, defOf, ctx || {});
}
// Creature cards in every graveyard (Nighthowler, Bonehoard).
const graveCreatures = tables => tables.filter(t => t && t.zones).reduce((n, t) => n + t.zones.graveyard.filter(iid => G.isCreature(t.cards[iid])).length, 0);
NEAR.STATIC_EXTRA = [
  // Breathkeeper Seraph: soulbond pairs it (soulMate); the pair's return is nearDied's
  [NEAR.BREATHKEEPER, (s, o, src, m, defOf) => { soulMate(s, src, defOf); return null; }],
  // Serra Ascendant: "As long as you have 30 or more life, this creature gets +5/+5 and has flying."
  [/^as long as you have (\d+) or more life, (.+?) gets \+(\d+)\/\+(\d+) and has ([a-z ,]+?)\.?$/i, (s, o, src, m, defOf, tables) => {
    if (!isSelf(m[2], src)) return null;
    const life = s === tables[0] ? s.life : tables[0].oppLife;
    return life >= Number(m[1]) ? c => (c === src ? { pow: Number(m[3]), tou: Number(m[4]), kws: kwWords(m[5]) } : null) : null;
  }],
  // Jor Kadeen (metalcraft): "Creatures you control get +3/+0 as long as you control three or more artifacts."
  [/^creatures you control get \+(\d+)\/\+(\d+) as long as you control (\w+) or more artifacts\.?$/i, (s, o, src, m) => {
    const on = permanents(s).filter(c => isA(c, 'artifact')).length >= toNumber(m[3]);
    return on ? c => (permanents(s).includes(c) && G.isCreature(c) ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null;
  }],
  // Nighthowler (bestowed: the creature it enchants too), Bonehoard: "+X/+X, where X is the number of creature cards in all graveyards"
  [/^this creature and enchanted creature each get \+x\/\+x, where x is the number of creature cards in all graveyards\.?$/i, (s, o, src, m, defOf, tables) => {
    const n = graveCreatures(tables);
    return c => (c === src || (src.attachedTo && c.iid === src.attachedTo) ? { pow: n, tou: n } : null);
  }],
  [/^equipped creature gets \+x\/\+x, where x is the number of creature cards in all graveyards\.?$/i, (s, o, src, m, defOf, tables) => {
    const n = graveCreatures(tables);
    return c => (src.attachedTo && c.iid === src.attachedTo ? { pow: n, tou: n } : null);
  }],
  // Crackling Drake: "power is equal to the total number of instant and sorcery cards you own in exile and in your graveyard" (printed */4)
  [/^(.+?)'s power is equal to the total number of instant and sorcery cards you own in exile and in your graveyard\.?$/i, (s, o, src, m) => {
    if (!isSelf(m[1], src)) return null;
    const n = [...s.zones.exile, ...s.zones.graveyard].filter(iid => /\b(instant|sorcery)\b/i.test(front(s.cards[iid].typeLine || ''))).length;
    return c => (c === src ? { pow: n, tou: 0 } : null);
  }],
  // Living Lore: "power and toughness are each equal to the exiled card's mana value" (the card exiled with it as it entered)
  [/^(.+?)'s power and toughness are each equal to the exiled card's mana value\.?$/i, (s, o, src, m, defOf) => {
    if (!isSelf(m[1], src)) return null;
    const ex = s.zones.exile.map(iid => s.cards[iid]).find(c => c.exiledWith === src.iid);
    const n = ex ? cmcOfInst(ex, defOf) : 0;
    return c => (c === src ? { pow: n, tou: n } : null);
  }],
  // Daxos's Spirit: "This creature's power and toughness are each equal to the number of experience counters you have."
  [/^(.+?)'s power and toughness are each equal to the number of experience counters you have\.?$/i, (s, o, src, m) => {
    if (!isSelf(m[1], src)) return null;
    const n = s.experience || 0;
    return c => (c === src ? { pow: n, tou: n } : null);
  }],
  // Commander's Plate: protection from each color not in your commanders' color identity (the +3/+3: attachBonus)
  [/^equipped creature gets \+\d+\/\+\d+ and has protection from each colou?r that's not in your commander's colou?r identity\.?$/i, (s, o, src, m, defOf) => {
    if (!src.attachedTo) return null;
    const mine = new Set(Object.values(s.cards).filter(c => c.commander).flatMap(c => colorsOfInst(c, defOf)));
    const kws = Object.keys(PRO_COLORS).filter(k => WUBRG.includes(PRO_COLORS[k]) && !mine.has(PRO_COLORS[k])).map(k => `protection from ${k}`);
    return c => (c.iid === src.attachedTo && permanents(s).includes(c) ? { kws } : null);
  }],
  // Deluxe Dragster: "This Vehicle can't be blocked except by Vehicles." (evades)
  [/^(.+?) can't be blocked except by (\w+?)s\.?$/i, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src ? { kws: [`evade non-${m[2].toLowerCase()}`] } : null) : null)],
  // Blue cards, batch 4, chunk 3
  [/^living metal$/i, (s, o, src) => (!s.offTurn ? c => (c === src ? { types: ['creature'] } : null) : null)], // Jetfire, Air Guardian: a creature on your turn
  // Blue cards, batch 20
  // Colorless artifacts
  [/^each legendary creature you control gets \+1\/\+1\.?$/i, s => c => (G.isCreature(c) && permanents(s).includes(c) && isA(c, 'legendary') ? { pow: 1, tou: 1 } : null)], // Mirror Box
  [/^creatures with power greater than the number of cards in your hand can't attack\.?$/i, () => null], // Ensnaring Bridge (refreshGrants: boosts.bridge on every table)
  // Colorless artifact creatures
  [/^this creature has (\w+(?: \w+)?) as long as you control an? (white|blue|black|red|green) creature\.?$/i, (s, o, src, m) => { const k = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[m[2].toLowerCase()]; return creatures(s, c => colorsOfInst(c, lastDefOf || (() => null)).includes(k)).length ? c => (c === src ? { kws: [m[1].toLowerCase()] } : null) : null; }], // the Scarecrows
  [/^this creature gets \+(\d+)\/\+(\d+) as long as you control an? (white|blue|black|red|green) creature\.?$/i, (s, o, src, m) => { const k = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[m[3].toLowerCase()]; return creatures(s, c => c !== src && colorsOfInst(c, lastDefOf || (() => null)).includes(k)).length ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null; }], // Gearsmith Guardian
  [/^as long as you control an? (\w+)(?: planeswalker)?, this creature gets \+(\d+)\/\+(\d+) and has ([a-z, ]+?)\.?$/i, (s, o, src, m) => (permanents(s).some(c => c !== src && isA(c, m[1])) ? c => (c === src ? { pow: Number(m[2]), tou: Number(m[3]), kws: kwWords(m[4]) } : null) : null)], // Dragonloft Idol, Dovin's Automaton
  [/^(?:syr ginger|this creature) has trample, hexproof, and haste as long as an opponent controls a planeswalker\.?$/i, (s, o, src) => (o && permanents(o).some(isPlaneswalker) ? c => (c === src ? { kws: ['trample', 'hexproof', 'haste'] } : null) : null)],
  [/^(?:karn|this creature)'s power and toughness are each equal to the greatest mana value among artifacts you control\.?$/i, (s, o, src) => { const n = Math.max(0, ...permanents(s).filter(c => isA(c, 'artifact')).map(c => cmcOfInst(c, lastDefOf || (() => null)))); return c => (c === src ? { pow: n, tou: n } : null); }],
  [/^creatures of the chosen type get \+1\/\+1\.?$/i, (s, o, src) => (src.chosenType ? c => (G.isCreature(c) && isA(c, src.chosenType) ? { pow: 1, tou: 1 } : null) : null)], // Brass Herald
  [/^creatures you control with oil counters on them get \+1\/\+1\.?$/i, s => c => (G.isCreature(c) && permanents(s).includes(c) && ((c.counters || {}).oil || 0) > 0 ? { pow: 1, tou: 1 } : null)], // Ichorplate Golem
  [/^this creature gets \+1\/\+0 for each artifact and\/or enchantment card in your graveyard\.?$/i, (s, o, src) => { const n = s.zones.graveyard.filter(iid => isA(s.cards[iid], 'artifact') || isA(s.cards[iid], 'enchantment')).length; return c => (c === src ? { pow: n } : null); }], // Runaway Trash-Bot
  [/^as long as this creature is enchanted, it gets \+2\/\+2 and has flying, first strike, and trample\.?$/i, (s, o, src) => ([s, o].filter(Boolean).some(t => permanents(t).some(a => a.attachedTo === src.iid && isA(a, 'aura'))) ? c => (c === src ? { pow: 2, tou: 2, kws: ['flying', 'first strike', 'trample'] } : null) : null)], // Thran Golem
  [/^this creature gets \+0\/\+2 as long as you control a plains, has flying as long as you control an island, .+$/i, (s, o, src) => { const has = t => permanents(s).some(c => G.isLand(c) && isA(c, t)); return c => (c === src ? { pow: has('swamp') ? 2 : 0, tou: has('plains') ? 2 : 0, kws: [has('island') && 'flying', has('mountain') && 'first strike', has('forest') && 'trample'].filter(Boolean) } : null); }], // Tek
  [/^this creature can't attack or block unless (?:a player has no cards in hand|its power is 6 or greater|it's equipped)\.?$/i, (s, o, src, m) => { const line = m[0].toLowerCase(); const ok = /no cards in hand/.test(line) ? [s, o].some(t => t && t.zones && !t.zones.hand.length) : /power is 6/.test(line) ? stats(src, factsOf(src, lastDefOf || (() => null))).pow >= 6 : permanents(s).some(e => e.attachedTo === src.iid && isA(e, 'equipment')); return ok ? null : c => (c === src ? { kws: ["can't attack", "can't block"] } : null); }], // Lupine Prototype, Technodrome, Training Drone
  [/^this creature can't attack or block if an enchantment is on the battlefield\.?$/i, (s, o, src) => ([s, o].filter(Boolean).some(t => permanents(t).some(c => isA(c, 'enchantment'))) ? c => (c === src ? { kws: ["can't attack", "can't block"] } : null) : null)], // Wirecat
  [/^this creature can't be blocked except by creatures with haste\.?$/i, () => null],
  // Colorless cards: Equipment
  [/^equipped creature gets \+x\/\+x, where x is the number of (\w+?)s you control\.?$/i, (s, o, src, m) => { const n = permanents(s).filter(c => isA(c, m[1])).length; return c => (c.iid === src.attachedTo && permanents(s).includes(c) ? { pow: n, tou: n } : null); }], // Staff of Titania
  [/^equipped creature gets \+x\/\+x, where x is its mana value\.?$/i, (s, o, src) => c => (c.iid === src.attachedTo && permanents(s).includes(c) ? { pow: cmcOfInst(c, lastDefOf || (() => null)), tou: cmcOfInst(c, lastDefOf || (() => null)) } : null)], // Hedron Matrix
  [/^equipped creature gets \+x\/\+x, where x is the number of charge counters on this equipment\.?$/i, (s, o, src) => { const n = (src.counters || {}).charge || 0; return c => (c.iid === src.attachedTo ? { pow: n, tou: n } : null); }], // Opaline Bracers
  [/^equipped creature gets \+1\/\+0 for each blood counter on this equipment\.?$/i, (s, o, src) => { const n = (src.counters || {}).blood || 0; return c => (c.iid === src.attachedTo ? { pow: n } : null); }], // Rakdos Riteknife
  [/^equipped creature has first strike and gets \+(?:1\/\+0 for each|x\/\+0, where x is the number of) instant and sorcery cards? in your graveyard\.?$/i, (s, o, src) => { const n = s.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(s.cards[iid].typeLine || ''))).length; return c => (c.iid === src.attachedTo ? { pow: n, kws: ['first strike'] } : null); }], // Glamdring, Runechanter's Pike
  [/^equipped creature has base power and toughness x\/x, where x is your life total\.?$/i, (s, o, src) => c => { if (c.iid !== src.attachedTo || !permanents(s).includes(c)) return null; const f = factsOf(c, lastDefOf || (() => null)); return { pow: (s.life || 0) - num(f.power), tou: (s.life || 0) - num(f.toughness) }; }], // Aettir and Priwen
  [/^during your turn, equipped creature has hexproof and can't be blocked\.?$/i, (s, o, src) => (!s.offTurn ? c => (c.iid === src.attachedTo ? { kws: ['hexproof', 'unblockable'] } : null) : null)], // Bilbo's Ring
  [/^during your turn, equipped creature (?:gets \+(\d+)\/\+(\d+) and )?has first strike\.?$/i, (s, o, src, m) => (!s.offTurn ? c => (c.iid === src.attachedTo ? { pow: Number(m[1] || 0), tou: Number(m[2] || 0), kws: ['first strike'] } : null) : null)], // Quick-Draw Katana, Jousting Lance
  [/^during your turn, creatures you control that are equipped have first strike and vigilance\.?$/i, s => (!s.offTurn ? c => (G.isCreature(c) && permanents(s).includes(c) && permanents(s).some(e => e.attachedTo === c.iid && isA(e, 'equipment')) ? { kws: ['first strike', 'vigilance'] } : null) : null)], // Long-Lost Lances
  [/^equipped creature has deathtouch during your turn\. otherwise, it has reach\.?$/i, (s, o, src) => c => (c.iid === src.attachedTo ? { kws: [s.offTurn ? 'reach' : 'deathtouch'] } : null)], // Hunter's Blowgun
  [/^as long as equipped creature is an? (\w+)(?: or an? (\w+))?, it (?:gets an additional|gets) \+(\d+)\/\+(\d+)\.?$/i, (s, o, src, m) => c => (c.iid === src.attachedTo && (isA(c, m[1]) || (m[2] && isA(c, m[2]))) ? { pow: Number(m[3]), tou: Number(m[4]) } : null)], // True-Faith Censer, Sharpened Pitchfork, Heavy Mattock
  [/^as long as equipped creature is an? (\w+)(?: or an? (\w+))?, it has (\w+)\.?$/i, (s, o, src, m) => c => (c.iid === src.attachedTo && (isA(c, m[1]) || (m[2] && isA(c, m[2]))) ? { kws: [m[3].toLowerCase()] } : null)], // Butcher's Cleaver, Bladed Bracers
  [/^equipped creature gets \+1\/\+1\. if it's an? (\w+), it gets \+2\/\+1 instead\.?$/i, (s, o, src, m) => c => (c.iid === src.attachedTo ? (isA(c, m[1]) ? { pow: 2, tou: 1 } : { pow: 1, tou: 1 }) : null)], // Relic Axe
  [/^equipped creature gets \+2\/\+0 and has afflict (\d+)\.?$/i, (s, o, src, m) => c => (c.iid === src.attachedTo ? { pow: 2, kws: [`afflict ${m[1]}`] } : null)], // Dagger of the Worthy
  [/^equipped creature gets ([+-]\d+)\/([+-]\d+) and has protection from instants and (?:protection )?from sorceries\.?$/i, (s, o, src, m) => c => (c.iid === src.attachedTo ? { pow: Number(m[1]), tou: Number(m[2]), kws: ['protection from instants', 'protection from sorceries'] } : null)], // Sword of Wealth and Power
  [/^creatures that share a (colou?r|creature type) with equipped creature get \+1\/\+1\.?$/i, (s, o, src, m) => { const eq = src.attachedTo && s.cards[src.attachedTo]; if (!eq) return null; const d = lastDefOf || (() => null); const types = (front(eq.typeLine).split('—')[1] || '').trim().split(/\s+/).filter(Boolean); const cols = colorsOfInst(eq, d); return c => (G.isCreature(c) && permanents(s).includes(c) && (/colou?r/i.test(m[1]) ? colorsOfInst(c, d).some(k => cols.includes(k)) : types.some(t => isA(c, t))) ? { pow: 1, tou: 1 } : null); }], // Konda's Banner
  [/^this creature gets \+1\/\+1 for each land you control named wastes\.?$/i, (s, o, src) => { const n = permanents(s).filter(c => c.name === 'Wastes').length; return c => (c === src ? { pow: n, tou: n } : null); }], // Walker of the Wastes
  [/^this creature has haste as long as you control another colorless creature\.?$/i, (s, o, src) => (creatures(s, c => c !== src && !colorsOfInst(c, lastDefOf || (() => null)).length).length ? c => (c === src ? { kws: ['haste'] } : null) : null)], // Eldrazi Aggressor
  [/^creatures you control can't attack\.?$/i, s => c => (G.isCreature(c) && permanents(s).includes(c) ? { kws: ["can't attack"] } : null)], // Glacial Chasm
  // Colorless cards: Unlicensed Hearse (as big as the cards it exiled), Lifecraft Engine (its chosen type)
  [/^(?:unlicensed hearse|this vehicle)'s power and toughness are each equal to the number of cards exiled with it\.?$/i, (s, o, src) => { const n = exiledByRef(src).length; return n ? c => (c === src ? { pow: n, tou: n } : null) : null; }],
  [/^vehicle creatures you control are the chosen creature type in addition to their other types\.?$/i, (s, o, src) => (src.chosenType ? c => (G.isVehicle(c) && G.isCreature(c) && permanents(s).includes(c) ? { types: [src.chosenType.toLowerCase()] } : null) : null)],
  [/^each creature you control of the chosen type other than (?:this vehicle|.+?) gets \+(\d+)\/\+(\d+)\.?$/i, (s, o, src, m) => (src.chosenType ? c => (c !== src && G.isCreature(c) && permanents(s).includes(c) && (isA(c, src.chosenType) || G.isVehicle(c)) ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // (crewed Vehicles are the type too)
  [NEAR.JETMIR, (s, o, src, m) => (creatures(s).length >= toNumber(m[2]) ? c => (G.isCreature(c) && permanents(s).includes(c) ? { pow: 1, kws: [m[1].toLowerCase()] } : null) : null)], // Jetmir, Nexus of Revels
  [NEAR.LEVIATHAN_ATTACK, (s, o, src) => (permanents(s).filter(c => isA(c, 'island')).length < 2 ? c => (c === src ? { kws: ["can't attack"] } : null) : null)], // Leviathan
  // Blue cards, batch 19, chunk 1
  [NEAR.APPARITION_POWER, (s, o, src) => { const n = o && o.zones ? o.zones.graveyard.filter(iid => G.isCreature(o.cards[iid]) && colorsOfInst(o.cards[iid], lastDefOf || (() => null)).includes('G')).length : 0; return n ? c => (c === src ? { pow: n } : null) : null; }], // Haunting Apparition
  // Blue cards, batch 18, chunk 3
  [NEAR.AERIAL_ENGINEER, (s, o, src) => (permanents(s).some(c => isA(c, 'artifact')) ? c => (c === src ? { pow: 2, kws: ['flying'] } : null) : null)],
  [NEAR.WINDWRIGHT, (s, o, src) => (s.zones.graveyard.some(iid => isA(s.cards[iid], 'artifact')) ? c => (c === src ? { kws: ['flying'] } : null) : null)],
  // Blue cards, batch 18, chunk 2
  [NEAR.DARKBLADE, (s, o, src) => (s.surveilTurn === s.turn ? c => (c === src ? { kws: ['deathtouch'] } : null) : null)], // Darkblade Agent
  [NEAR.ARCADES_WALL, (s, o, src) => c => (G.isCreature(c) && permanents(s).includes(c) && !c.tapped && !c.attacking ? { tou: 2 } : null)], // Arcades Sabboth
  [NEAR.ALARA_BLADE, (s, o, src, m, defOf) => (permanents(s).some(c => c !== src && colorsOfInst(c, defOf).length >= 2) ? c => (c === src ? { pow: 1, tou: 1, kws: [m[1].toLowerCase()] } : null) : null)], // the Alara blades
  [NEAR.NEWSIE, (s, o, src, m, defOf) => (new Set(s.zones.graveyard.map(iid => cmcOfInst(s.cards[iid], defOf))).size >= 5 ? c => (c === src ? { pow: 1, tou: 1, kws: ['lifelink'] } : null) : null)], // Snooping Newsie
  // Blue cards, batch 18, chunk 1
  [NEAR.NEPHILIM_LORD, (s, o, src) => { const n = creatures(s, c => isA(c, 'nephilim')).length - 1; return n > 0 ? c => (G.isCreature(c) && isA(c, 'nephilim') && permanents(s).includes(c) ? { pow: n, tou: n } : null) : null; }], // Nephilim Epochal
  [NEAR.BEAST_FLYING, (s, o, src) => (src.counterTurn === s.turn ? c => (c === src ? { kws: ['flying'] } : null) : null)], // Beast, Erudite Aerialist
  // Blue cards, batch 17, chunk 3
  [NEAR.RIKALA_PUMP, (s, o, src) => { const n = (src.counters || {}).tide || 0; return n ? c => (G.isCreature(c) && permanents(s).includes(c) ? { pow: n } : null) : null; }], // Rikala, Homarid King
  // Blue cards, batch 17, chunk 1
  [NEAR.PRIDE_CLOUDS, (s, o, src, m, defOf) => { const n = [s, o].filter(t => t && t.zones).reduce((k, t) => k + creatures(t, c => c !== src && (/^flying\b/im.test(oracleText(c, defOf)) || (c.extraKw || []).includes('flying'))).length, 0); return n ? c => (c === src ? { pow: n, tou: n } : null) : null; }], // Pride of the Clouds
  // Blue cards, batch 16, chunk 2
  [NEAR.MELEK_PT, (s, o, src) => { const n = 2 * s.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(s.cards[iid].typeLine || ''))).length; return c => (c === src ? { basePT: [n, n] } : null); }], // Melek, Reforged Researcher
  [NEAR.KARAKYK, (s, o, src) => (!src.dealtDamage ? c => (c === src ? { kws: ['hexproof'] } : null) : null)], // Karakyk Guardian
  [NEAR.HEARTSTABBER, (s, o, src, m, defOf) => (new Set(s.zones.graveyard.map(iid => cmcOfInst(s.cards[iid], defOf))).size >= 5 ? c => (c === src ? { pow: 2, tou: 2, kws: ['deathtouch'] } : null) : null)], // Aven Heartstabber
  [NEAR.KANGEE, (s, o, src) => { const n = (src.counters || {}).feather || 0; return n ? c => (c !== src && G.isCreature(c) && isA(c, 'bird') ? { pow: n, tou: n } : null) : null; }], // Kangee, Aerie Keeper (your Birds)
  // Blue cards, batch 16, chunk 1
  [NEAR.CID_LORD, (s, o, src, m, defOf) => { const n = creatures(s, c => isA(c, 'artificer')).length + s.zones.graveyard.filter(iid => isA(s.cards[iid], 'artificer')).length; return n ? c => (permanents(s).includes(c) && G.isCreature(c) && (isA(c, 'artifact') || isA(c, 'hero')) ? { pow: n, tou: n } : null) : null; }], // Cid, Timeless Artificer
  [NEAR.LION_TURTLE, (s, o, src) => (s.zones.graveyard.filter(iid => isA(s.cards[iid], 'lesson')).length < 3 ? c => (c === src ? { kws: ["can't attack", "can't block"] } : null) : null)], // The Lion-Turtle
  // Blue cards, batches 14-15 redo
  [NEAR.ZURGO_HEXPROOF, (s, o, src) => (src.enteredTurn === s.turn ? c => (c === src ? { kws: ['hexproof'] } : null) : null)], // Zurgo and Ojutai
  // Blue cards, batch 15, chunk 3
  [NEAR.DREADWING, (s, o, src, m) => (s.zones.graveyard.length >= 7 ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]), kws: [m[3].toLowerCase()] } : null) : null)], // Dreadwing Scavenger
  // Blue cards, batch 15, chunk 2
  [NEAR.COATL, (s, o, src) => (permanents(s).filter(c => c !== src && isA(c, 'snow')).length >= 3 ? c => (c === src ? { kws: ['deathtouch'] } : null) : null)], // Ice-Fang Coatl
  [NEAR.RATONHNHAKETON, (s, o, src) => (!src.dealtDamage ? c => (c === src ? { kws: ['hexproof', 'unblockable'] } : null) : null)], // Ratonhnhaké꞉ton
  // Blue cards, batch 15, chunk 1
  [NEAR.UMBRIS_POWER, (s, o, src) => { const n = o && o.zones ? o.zones.exile.length : 0; return n ? c => (c === src ? { pow: n, tou: n } : null) : null; }], // Umbris
  // Blue cards, batch 14, chunk 3
  [NEAR.DESCEND_ATTACK, (s, o, src, m) => (s.zones.graveyard.filter(iid => PERM_TYPES.some(k => isA(s.cards[iid], k))).length < (toNumber(m[1]) || 8) ? c => (c === src ? { kws: ["can't attack", "can't block"] } : null) : null)], // The Ancient One
  [NEAR.RIELLE_POWER, (s, o, src) => { const n = s.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(s.cards[iid].typeLine || ''))).length; return n ? c => (c === src ? { pow: n, tou: 0 } : null) : null; }], // Rielle
  // Blue cards, batch 14, chunk 2
  [NEAR.SLIVER_LEGION, (s, o, src, m, defOf, tables) => { const n = (tables || [s, o]).filter(t => t && t.zones).reduce((k, t) => k + creatures(t, c => isA(c, 'sliver')).length, 0) - 1; return n > 0 ? c => (permanents(s).includes(c) && isA(c, 'sliver') && G.isCreature(c) ? { pow: n, tou: n } : null) : null; }], // Sliver Legion
  [NEAR.SAB_SUNEN, (s, o, src) => (Object.values(src.counters || {}).reduce((a, b) => a + Math.max(0, b), 0) % 2 ? c => (c === src ? { kws: ["can't attack", "can't block"] } : null) : null)], // Sab-Sunen
  // Blue cards, batch 14, chunk 1
  [NEAR.JODAH_LORD, (s, o, src) => { const n = creatures(s, c => /\blegendary\b/i.test(c.typeLine || '')).length; return c => (permanents(s).includes(c) && G.isCreature(c) && /\blegendary\b/i.test(c.typeLine || '') ? { pow: n, tou: n } : null); }], // Jodah, the Unifier
  // Blue cards, batch 13
  [NEAR.ZANAM, (s, o, src, m, defOf, tables) => { const count = {}; (tables || [s, o]).filter(t => t && t.zones).forEach(t => permanents(t).forEach(c => colorsOfInst(c, defOf).forEach(k => { count[k] = (count[k] || 0) + 1; }))); const top = Math.max(0, ...Object.values(count)); return top && count.U === top ? c => (c === src ? { pow: -Number(m[1]), tou: -Number(m[2]) } : null) : null; }], // Zanam Djinn
  [NEAR.GRAXIPLON, (s, o, src) => { if (!o || !o.zones) return null; const count = {}; creatures(o).forEach(c => creatureTypes(c).forEach(k => { count[k] = (count[k] || 0) + 1; })); return Math.max(0, ...Object.values(count)) >= 3 ? null : c => (c === src ? { kws: ['unblockable'] } : null); }], // Graxiplon
  // Blue cards, batch 12, chunk 3
  [NEAR.POSSESSED_AVEN, (s, o, src, m) => (s.zones.graveyard.length >= 7 ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // Possessed Aven
  [NEAR.STEELCLAD, (s, o, src) => (!permanents(s).some(c => c !== src && isA(c, 'artifact')) ? c => (c === src ? { kws: ["can't attack"] } : null) : null)], // Steelclad Serpent
  [NEAR.MOUNTAIN_CRASHER, (s, o, src) => (![s, o].some(t => t && t.zones && permanents(t).some(c => isA(c, 'mountain'))) ? c => (c === src ? { kws: ["can't attack"] } : null) : null)], // Glacial Crasher
  [NEAR.ENCHANTED_UNBLOCKABLE, (s, o, src, m, defOf, tables) => ((tables || [s, o]).filter(t => t && t.zones).some(t => permanents(t).some(a => a.attachedTo === src.iid && isA(a, 'aura'))) ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Metathran Elite
  [NEAR.WATER_WURM, (s, o, src, m) => (o && o.zones && permanents(o).some(c => isA(c, 'island')) ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // Water Wurm
  [NEAR.SECRETKEEPER, (s, o, src, m) => (o && o.zones && s.zones.hand.length > o.zones.hand.length ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]), kws: ['flying'] } : null) : null)], // Secretkeeper
  // Blue cards, batch 12, chunk 2
  [NEAR.ESCAPED_SHIFTER, (s, o, src, m, defOf) => { if (!o || !o.zones) return null; const kws = new Set(); creatures(o, c => c.name !== 'Escaped Shapeshifter').forEach(c => stats(c, factsOf(c, defOf)).kw.forEach(k => { if (['flying', 'first strike', 'trample'].includes(k) || /^protection from (white|blue|black|red|green)$/.test(k)) kws.add(k); })); return kws.size ? c => (c === src ? { kws: [...kws] } : null) : null; }], // Escaped Shapeshifter
  [NEAR.TIDE_ONE, (s, o, src) => (((src.counters || {}).tide || 0) === 1 ? c => (c === src ? { pow: -1, tou: -1 } : null) : null)], // Homarid
  [NEAR.TIDE_THREE, (s, o, src) => (((src.counters || {}).tide || 0) === 3 ? c => (c === src ? { pow: 1, tou: 1 } : null) : null)],
  [NEAR.FLOODTIDE, (s, o, src) => (!permanents(s).some(c => isA(c, 'enchantment')) ? c => (c === src ? { kws: ["can't attack"] } : null) : null)], // Floodtide Serpent
  [NEAR.OSPREY, (s, o, src, m, defOf, tables) => ((tables || [s, o]).filter(t => t && t.zones).some(t => permanents(t).some(a => a.attachedTo === src.iid && isA(a, 'aura'))) ? c => (c === src ? { kws: ['flying'] } : null) : null)], // Fledgling Osprey
  // Blue cards, batch 12, chunk 1
  [NEAR.SWIMMER, (s, o, src, m) => ([s, o].some(t => t && t.zones && t.zones.graveyard.length >= (toNumber(m[3]) || 10)) ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // Swimmer in Nightmares
  [NEAR.CHAMPION_DRAKE, (s, o, src, m) => (creatures(s, c => ((c.counters || {}).level || 0) >= (toNumber(m[3]) || 3)).length ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // Champion's Drake
  // Blue cards, batch 11, chunk 3
  [NEAR.RELIC_RUNNER, (s, o, src) => (s.spellTurn === s.turn && (s.castThisTurn || []).some(x => /\b(legendary|artifact|saga)\b/i.test(x.typeLine || '')) ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Relic Runner
  [NEAR.LAND_TYPE_FIRST, (s, o, src, m) => (permanents(s).some(c => G.isLand(c) && isA(c, m[1].toLowerCase())) ? c => (c === src ? { kws: m[2].toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean) } : null) : null)], // Sejiri Merfolk
  // Blue cards, batch 11, chunk 2
  [NEAR.COURIER_EVADE, (s, o, src) => (s.artifactSacTurn === s.turn ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Furtive Courier
  [NEAR.SNAPPER, (s, o, src) => (!(s.spellTurn === s.turn && (s.castThisTurn || []).some(x => !/\bcreature\b/i.test(x.typeLine || ''))) ? c => (c === src ? { kws: ["can't attack"] } : null) : null)], // Silburlind Snapper
  // Blue cards, batch 11, chunk 1
  [NEAR.HAZY_EVADE, (s, o, src) => (o && o.zones && permanents(o).some(c => G.isLand(c) && !c.tapped) ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Hazy Homunculus
  [NEAR.ISLEBACK, (s, o, src, m) => ([s, o].some(t => t && t.zones && t.zones.library.length <= 20) ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // Isleback Spawn
  [NEAR.BRIARBERRY, (s, o, src, m, defOf) => { const k = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[m[3].toLowerCase()]; return creatures(s, c => c !== src && colorsOfInst(c, defOf).includes(k)).length ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null; }], // Briarberry Cohort
  // Blue cards, batch 10, chunk 3
  [NEAR.TIDEWALKER, (s, o, src) => { const n = (src.counters || {}).time || 0; return c => (c === src ? { basePT: `${n}/${n}` } : null); }], // Tidewalker
  // Blue cards, batch 10, chunk 2
  [NEAR.EXPEDITION_LOOKOUT, (s, o, src, m) => (o && o.zones && o.zones.graveyard.length >= (toNumber(m[1]) || 8) ? c => (c === src ? { kws: [DEFENDER_ATTACKS, 'unblockable'] } : null) : null)], // Expedition Lookout
  [NEAR.CHAMELEON, (s, o, src, m, defOf) => { const k = src.chosenColor; const n = k && o && o.zones ? permanents(o).filter(c => colorsOfInst(c, defOf).includes(k)).length : 0; return c => (c === src ? { basePT: `${n}/${n}` } : null); }], // Chameleon Spirit
  [NEAR.MANTA_RAY, (s, o, src, m, defOf) => (o && o.zones && !creatures(o, c => colorsOfInst(c, defOf).includes('U')).length ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Manta Ray
  // Blue cards, batch 10, chunk 1
  [NEAR.TORTOISE, (s, o, src, m) => (!src.tapped ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // Giant Tortoise
  [NEAR.MASTERPIECE, (s, o, src) => { const n = s.zones.hand.length; return n ? c => (c === src ? { pow: -n, tou: -n } : null) : null; }], // Geralf's Masterpiece
  [NEAR.SNOWMELT, (s, o, src, m) => (!s.offTurn ? c => (c === src ? { basePT: `${m[1]}/${m[2]}` } : null) : null)], // Snowmelt Stag
  // Blue cards, batch 9, chunk 3
  [NEAR.ATTACK_IF_ISLAND, (s, o, src, m) => { const k = (m[1] || 'an island').toLowerCase(); const ok = o && o.zones && (k === 'an island' ? permanents(o).some(c => isA(c, 'island')) : k === 'a blue permanent' ? permanents(o).some(c => colorsOfInst(c, lastDefOf).includes('U')) : k === 'a snow land' ? permanents(o).some(c => G.isLand(c) && isA(c, 'snow')) : permanents(o).some(c => isA(c, 'enchantment')) || [s, o].some(t => permanents(t).some(a => a.attachedTo && isA(a, 'aura') && o.cards[a.attachedTo]))); return !ok ? c => (c === src ? { kws: ["can't attack"] } : null) : null; }], // Sealock Monster, Ronom Serpent, Godhunter Octopus
  [NEAR.BURDEN_PROOF, (s, o, src, m) => (src.attachedTo ? c => { if (c.iid !== src.attachedTo) return null; if (permanents(s).includes(c) && isA(c, 'detective')) return { pow: Number(m[1]), tou: Number(m[2]) }; return { basePT: `${m[3]}/${m[4]}` }; } : null)], // Burden of Proof (the Detective block limit left out)
  // Blue cards, batch 9, chunk 2
  [NEAR.VAPOR_WALL, (s, o, src) => c => (c === src && c.blocking ? { kws: [NO_COMBAT_DMG] } : null)], // Wall of Vapor
  // Blue cards, batch 9, chunk 1
  [NEAR.CONVERSION_MINUS, (s, o, src) => (src.attachedTo ? c => { if (c.iid !== src.attachedTo) return null; const t = [s, o].find(x => x && x.cards && x.cards[c.iid] === c); const n = t ? t.zones.graveyard.length : 0; return n ? { pow: -n } : null; } : null)], // Disturbing Conversion
  [NEAR.COUNCILLORS, (s, o, src, m) => { const n = [s, o].filter(t => t && t.zones && t.zones.graveyard.length >= 7).length; return n ? c => (c === src ? { pow: n * Number(m[1]) } : null) : null; }], // Master's Councillors
  [NEAR.ATTACK_IF_POISONED, (s, o, src) => (!o || !((o.poison || 0) > 0) ? c => (c === src ? { kws: ["can't attack"] } : null) : null)], // Chained Throatseeker
  [NEAR.AWAKENED_BASE, (s, o, src, m) => (src.attachedTo ? c => (c.iid === src.attachedTo && G.isCreature(c) ? { basePT: `${m[1]}/${m[2]}` } : null) : null)], // Awakened Awareness
  [NEAR.ALONE_UNBLOCKABLE_AURA, (s, o, src) => (src.attachedTo ? c => (c.iid === src.attachedTo && c.attacking && creatures(s, x => x.attacking).length === 1 ? { kws: ['unblockable'] } : null) : null)], // Gutter Shortcut
  // Blue cards, batch 8, chunk 3
  [NEAR.MUTATION_MINUS, (s, o, src) => { const n = s.zones.graveyard.length; return n && src.attachedTo ? c => (c.iid === src.attachedTo ? { pow: -n } : null) : null; }], // Spontaneous Mutation
  [NEAR.ATTACK_UNLESS_ISLANDS, (s, o, src, m) => { const n = [s, o].filter(t => t && t.zones).reduce((k, t) => k + permanents(t).filter(l => G.isLand(l) && isA(l, 'island')).length, 0); return n < (toNumber(m[1]) || 0) ? c => (c === src ? { kws: ["can't attack"] } : null) : null; }], // Harbor Serpent
  // Blue cards, batch 8, chunk 1
  [NEAR.ATTACK_UNLESS_GRAVE, (s, o, src, m) => (s.zones.graveyard.length < (toNumber(m[1]) || 0) ? c => (c === src ? { kws: ["can't attack"] } : null) : null)], // River Serpent
  [NEAR.SNOW_DEVIL, (s, o, src) => (permanents(s).some(l => G.isLand(l) && isA(l, 'snow')) ? c => (src.attachedTo && c.iid === src.attachedTo && c.blocking ? { kws: ['first strike'] } : null) : null)], // Snow Devil
  // Blue cards, batch 7, chunk 3
  [NEAR.FUTURIST_TAPPED, (s, o, src, m) => (src.tapped ? c => (c === src ? { basePT: `${m[1]}/${m[2]}`, kws: ['unblockable'] } : null) : null)], // Futurist Operative
  [NEAR.AWESOME_PRESENCE, (s, o, src) => c => (src.attachedTo && c.iid === src.attachedTo ? { kws: ['unblockable'] } : null)], // Awesome Presence
  // Blue cards, batch 7, chunk 2
  [NEAR.NAMOR_FLYING, (s, o, src, m) => { const kind = singular(m[1].toLowerCase()); return c => (c !== src && permanents(s).includes(c) && isA(c, kind) && ((c.counters || {})['+1/+1'] || 0) > 0 ? { kws: [m[2].toLowerCase()] } : null); }], // Namor, Scourge of the Seas
  [NEAR.MEISHIN, (s) => { const n = s.zones.hand.length; return n ? c => (G.isCreature(c) ? { pow: -n } : null) : null; }], // Meishin, the Mind Cage
  [NEAR.CONUNDRUM_BIG, (s, o, src, m) => (s.zones.library.length ? null : c => (c === src ? { basePT: `${m[1]}/${m[2]}`, kws: kwWords(m[3]) } : null))], // Living Conundrum
  [NEAR.MAGEMARK, (s, o, src, m) => c => (permanents(s).includes(c) && G.isCreature(c) && permanents(s).concat(o && o.zones ? permanents(o) : []).some(a => a.attachedTo === c.iid && isA(a, 'aura')) ? { pow: Number(m[1]), tou: Number(m[2]), kws: ['unblockable'] } : null)], // Infiltrator's Magemark
  // Blue cards, batch 6, chunk 1
  [NEAR.CLOAK_WALK, (s, o, src, m, defOf) => { if (!src.attachedTo || !o || !o.zones) return null; const best = ['plains', 'island', 'swamp', 'mountain', 'forest'].map(k => [k, permanents(o).filter(l => G.isLand(l) && isA(l, k)).length]).sort((a, b) => b[1] - a[1])[0]; return best && best[1] ? c => (c.iid === src.attachedTo ? { kws: [`${best[0]}walk`] } : null) : null; }], // Traveler's Cloak
  // Blue cards, batch 5, chunk 3
  [NEAR.KRAKEN_STRAITS, (s, o, src, m, defOf) => { const n = permanents(s).filter(c => isA(c, 'island')).length; const max = o && o.zones ? Math.max(-1, ...creatures(o, c => !c.tapped).map(c => stats(c, factsOf(c, defOf)).pow)) : -1; return max < n ? c => (c === src ? { kws: ['unblockable'] } : null) : null; }], // Kraken of the Straits
  // Blue cards, batch 5, chunk 2
  [NEAR.STASIS_FIELD, () => null], // Stasis Field (refreshGrants' plain auras)
  [NEAR.TRITON_PROWESS, (s, o, src) => (G.isCreature(src) ? c => (c === src ? { kws: ['prowess'] } : null) : null)], // Triton Wavebreaker
  // Blue cards, batch 5, chunk 1
  [NEAR.SCUTTLE_CRABS, s => (deliriumOf(s) ? c => (permanents(s).includes(c) && G.isCreature(c) && isA(c, 'crab') ? { pow: 1, tou: 1 } : null) : null)], // Scuttletide
  [NEAR.DOC_OCK_BASE, (s, o, src, m, defOf) => { if (s.zones.graveyard.length < (toNumber(m[1]) || 0)) return null; const f = factsOf(src, defOf); const p = Number(m[2]) - (Number(f.power) || 0), q = Number(m[3]) - (Number(f.toughness) || 0); return c => (c === src ? { pow: p, tou: q } : null); }], // Doc Ock (base 8/8 read as the difference)
  [NEAR.MYOJIN_INDESTRUCTIBLE, (s, o, src) => (((src.counters || {}).divinity || 0) > 0 ? c => (c === src ? { kws: ['indestructible'] } : null) : null)], // Myojins
  [NEAR.GARGOYLE_ATTACK, (s, o, src) => (!o || !o.zones || o.zones.graveyard.length < 7 ? c => (c === src ? { kws: ["can't attack"] } : null) : null)], // Vantress Gargoyle
  [NEAR.GARGOYLE_BLOCK, (s, o, src) => (s.zones.hand.length < 4 ? c => (c === src ? { kws: ["can't block"] } : null) : null)],
  [NEAR.PARTY_SNEAK, (s, o, src) => (s.partyEntered && s.partyEntered.turn === s.turn && s.partyEntered.iids.some(i => i !== src.iid) ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Nimble Trapfinder
  // Blue cards, batch 4, chunk 2
  [NEAR.DROID_SNEAK, (s, o, src) => (s.artifactEnteredTurn === s.turn ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Fugitive Droid
  [NEAR.FACE_DOWN_BUFF, (s, o, src, m) => c => (c.faceDown ? { pow: Number(m[1]), tou: Number(m[2]) } : null)], // Ixidor
  [NEAR.ISLAND_BUFF, (s, o, src) => (o && o.zones && permanents(o).some(c => isA(c, 'island')) ? c => (c === src ? { pow: 1, tou: 1 } : null) : null)], // Tide Shaper
  // Blue cards, batch 4, chunk 1
  [NEAR.DUELIST_POWER, (s, o, src) => { const n = s.drawTurn === s.turn ? s.drawCount || 0 : 0; return n ? c => (c === src ? { pow: n } : null) : null; }], // Duelist of the Mind
  // Blue cards, batch 3, chunk 3
  [NEAR.DEEPCHANNEL, s => c => (permanents(s).includes(c) && colorsOfInst(c, lastDefOf || (() => null)).includes('U') ? { kws: ['unblockable'] } : null)], // Deepchannel Mentor
  // Blue cards, batch 3, chunk 2
  [NEAR.HONEST_WORK, (s, o, src) => c => { if (src.attachedTo !== c.iid) return null; c.becomes = { pt: '1/1', types: ['citizen'], kw: [], loseAll: true, turn: (lastTables.find(t => t && t.cards && t.cards[c.iid] === c) || s).turn }; return null; }], // Honest Work
  [NEAR.YUAN_TI, (s, o, src) => (src.attacking && creatures(s, x => x.attacking).length === 1 ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Yuan-Ti Malison
  [NEAR.EMISSARY, (s, o, src) => { const n = Math.max(0, ...permanents(s).filter(c => c !== src && isA(c, 'artifact')).map(c => cmcOfInst(c, lastDefOf || (() => null)))); return n ? c => (c === src ? { pow: n } : null) : null; }], // Emissary Escort
  // Blue cards, batch 3, chunk 1
  [NEAR.BASE_ONE_ONE, (s, o, src, m) => c => { if (src.attachedTo !== c.iid) return null; c.becomes = { pt: `${m[1]}/${m[2]}`, types: [], kw: [], loseAll: true, turn: (lastTables.find(t => t && t.cards && t.cards[c.iid] === c) || s).turn }; return null; }], // Utter Insignificance, Kasmina's Transmutation
  [NEAR.SPIDER_NO_MORE, (s, o, src) => c => { if (src.attachedTo !== c.iid) return null; c.becomes = { pt: '1/1', types: ['citizen'], kw: ['defender'], loseAll: true, turn: (lastTables.find(t => t && t.cards && t.cards[c.iid] === c) || s).turn }; return null; }], // Spider-Man No More
  [NEAR.CALLAPHE, (s, o, src, m) => { const n = devotionTo(s, { blue: 'U', white: 'W', black: 'B', red: 'R', green: 'G' }[m[1].toLowerCase()], lastDefOf); return n ? c => (c === src ? { pow: n } : null) : null; }], // Callaphe
  [NEAR.JACES_PHANTASM, (s, o, src, m) => (o && o.zones && o.zones.graveyard.length >= (toNumber(m[3]) || 0) ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // Jace's Phantasm
  [NEAR.DOG_ILLUSION, (s, o, src) => { const n = 2 * s.zones.hand.length; return c => (c === src ? { basePT: `${n}/${n}` } : null); }], // Mordenkainen's Dog Illusion
  // Blue cards, batch 2, chunk 3
  [NEAR.SWORD_COAST, (s, o, src) => (s.spellTurn === s.turn && (s.castThisTurn || []).some(x => !/\bcreature\b/i.test(x.typeLine || '')) ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Sword Coast Serpent
  [NEAR.POPPET_FACTORY, s => c => (permanents(s).includes(c) && c.token ? { basePT: '3/3' } : null)], // Poppet Factory (the abilities stay)
  // Blue cards, batch 2, chunk 2
  [NEAR.IYMRITH_WARD, (s, o, src) => (src.tapped ? null : c => (c === src ? { kws: ['ward'] } : null))], // Iymrith
  [NEAR.CURATOR_HEXPROOF, (s, o, src) => c => (src.attachedTo === c.iid ? { kws: ['hexproof'] } : null)], // Curator's Ward
  [NEAR.SECURITY_BYPASS, s => c => (c.attacking && creatures(s, x => x.attacking).length === 1 && permanents(s).some(a => a.attachedTo === c.iid && oracleLines(a, lastDefOf || (() => null)).some(l => NEAR.SECURITY_BYPASS.test(l))) ? { kws: ['unblockable'] } : null)], // Security Bypass
  // Blue cards, batch 2, chunk 1
  [NEAR.SERPENT_EVASION, (s, o) => { const sea = c => ['kraken', 'leviathan', 'octopus', 'serpent'].some(k => isA(c, k)); return o && o.zones && creatures(o).some(sea) ? null : c => (permanents(s).includes(c) && sea(c) ? { kws: ['unblockable'] } : null); }], // Serpent of Yawning Depths
  [NEAR.LORD_ATLANTIS, (s, o, src, m) => c => (c !== src && isA(c, singular(m[1].toLowerCase())) ? { pow: 1, tou: 1, kws: [m[2].toLowerCase()] } : null)], // Lord of Atlantis (yours here)
  // Blue cards, batch 1, chunk 3
  [NEAR.MYCOSYNTH, s => c => (permanents(s).includes(c) ? { types: ['artifact'] } : null)], // Encroaching Mycosynth
  [NEAR.UNABLE_SCREAM, (s, o, src) => c => { if (src.attachedTo !== c.iid) return null; c.becomes = { pt: '0/2', types: ['toy', 'artifact'], kw: [], loseAll: true, turn: (lastTables.find(t => t && t.cards && t.cards[c.iid] === c) || s).turn }; return null; }], // Unable to Scream
  // Blue cards, batch 1
  [NEAR.WITNESS, (s, o, src) => c => { if (src.attachedTo !== c.iid) return null; c.becomes = { pt: '1/1', types: ['citizen'], kw: [], loseAll: true, turn: c.becomes && c.becomes.forever ? undefined : (lastTables.find(t => t && t.cards && t.cards[c.iid] === c) || s).turn }; return null; }], // Witness Protection (refreshed each time)
  [NEAR.COMBAT_RESEARCH, (s, o, src) => c => (src.attachedTo === c.iid && /\blegendary\b/i.test(c.typeLine || '') ? { pow: 1, tou: 1, kws: ['ward'] } : null)], // Combat Research
  // "drawing cards"
  [NEAR.GNARLED_SAGE, (s, o, src, m) => (s.drawTurn === s.turn && (s.drawCount || 0) >= 2 ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]), kws: [m[3].toLowerCase()] } : null) : null)], // Gnarled Sage
  [NEAR.INGA_ESIKA_GRANT, s => c => (permanents(s).includes(c) ? { kws: ['vigilance'] } : null)], // Inga and Esika (the creature mana isn't granted)
  // "zeno deck"
  [NEAR.CLAWING, (s, o, src, m) => c => (src.attachedTo === c.iid ? { pow: Number(m[1]), tou: Number(m[2]), kws: ["can't block"] } : null)], // Clawing Torment
  [NEAR.CLAWING_LINE, (s, o, src, m) => c => (src.attachedTo === c.iid ? { lines: [m[1]] } : null)],
  [NEAR.COVER_DARKNESS, (s, o, src, m) => (src.chosenType ? c => (isA(c, src.chosenType) ? { kws: [m[1].toLowerCase()] } : null) : null)], // Cover of Darkness
  // The last twelve, chunk 4
  [NEAR.DRACH_NYEN, (s, o, src) => { if (src.drachPending && o && o.zones) { const c = o.cards[o.zones.exile[o.zones.exile.length - 1]]; if (c && G.isCreature(c)) src.drachPow = num(factsOf(c, lastDefOf || (() => null)).power); delete src.drachPending; } return c => (src.attachedTo === c.iid ? { pow: src.drachPow || 0, kws: ['menace'] } : null); }], // Drach'Nyen
  [NEAR.CLAMAVUS, s => c => { const n = permanents(s).includes(c) ? (c.counters || {})['+1/+1'] || 0 : 0; return n ? { pow: n, tou: n } : null; }], // Clamavus
  [NEAR.DEATHLEAPER, s => c => (permanents(s).includes(c) && c.enteredTurn === s.turn ? { kws: ['double strike'] } : null)], // Deathleaper
  [NEAR.HIVE_TYRANT, (s, o, src, m) => c => (c !== src && permanents(s).includes(c) && Object.values(c.counters || {}).some(v => v > 0) ? { kws: [m[1].toLowerCase(), m[2].toLowerCase()] } : null)], // Winged Hive Tyrant
  // The last twelve, chunk 3
  [NEAR.CHAKRAMS, (s, o, src) => c => (src.attachedTo === c.iid || (c.commander && src.attachedTo && permanents(s).includes(c)) ? { pow: 2, tou: 2, kws: ['lifelink'] } : null)], // Dancer's Chakrams
  [NEAR.LYSE_HEXT, (s, o, src) => (s.spellTurn === s.turn && (s.castThisTurn || []).filter(x => !/\bcreature\b/i.test(x.typeLine || '')).length >= 2 ? c => (c === src ? { kws: ['double strike'] } : null) : null)], // Lyse Hext
  // The last twelve, chunk 2
  [NEAR.BIOTRANSFERENCE, s => c => (permanents(s).includes(c) ? { types: ['artifact'] } : null)], // Biotransference
  [NEAR.STALKER_MENACE, s => c => (permanents(s).includes(c) ? { kws: ['menace'] } : null)], // Triarch Stalker (the one opponent is always chosen)
  [NEAR.HEXMARK, (s, o, src) => c => (c === src ? { kws: ['unblockable'] } : null)], // Hexmark Destroyer (read as unblockable)
  [NEAR.NICK_VALENTINE, (s, o, src) => (o && o.zones && creatures(o, c => isA(c, 'artifact')).length ? null : c => (c === src ? { kws: ['unblockable'] } : null))], // Nick Valentine
  // The last twelve, chunk 1
  [NEAR.SPHERE_GRID, (s, o, src, m) => c => (permanents(s).includes(c) && ((c.counters || {})['+1/+1'] || 0) > 0 ? { kws: [m[1].toLowerCase(), m[2].toLowerCase()] } : null)], // Sphere Grid
  // 20-23 decks, chunk 3
  [NEAR.AVALANCHE_POWER, (s, o, src) => { const n = o && o.zones ? permanents(o).filter(c => isA(c, 'artifact')).length : 0; return n ? c => (c === src ? { pow: n } : null) : null; }], // Avalanche of Sector 7
  [NEAR.HEIRLOOM, (s, o, src, m) => c => (src.attachedTo === c.iid && /\blegendary\b/i.test(c.typeLine || '') ? { kws: [m[1].toLowerCase(), m[2].toLowerCase()] } : null)], // Hero's Heirloom
  [NEAR.WRECKING_BALL, (s, o, src, m) => c => (src.attachedTo === c.iid ? { basePT: `${m[1]}/${m[2]}` } : null)], // Wrecking Ball Arm
  // Miracle Worker, Maestros Massacre, Timeless Wisdom
  [NEAR.ARCADE, s => c => (permanents(s).includes(c) ? { types: ['enchantment'] } : null)], // Secret Arcade
  [NEAR.ARVINOX, (s, o, src) => (permanents(s).filter(c => c.owner).length >= 3 ? null : c => (c === src ? { kws: ["can't attack", "can't block"] } : null))], // Arvinox (read as a creature that can't attack or block)
  // 16-20 decks, chunk 4
  [NEAR.BALDRIC, (s, o, src, m) => { const kws = []; if (/lifelink if/i.test(m[0])) { [['cleric', 'lifelink'], ['rogue', 'deathtouch'], ['warrior', 'haste'], ['wizard', 'flying']].forEach(([k, kw]) => { if (creatures(s).some(c => isA(c, k))) kws.push(kw); }); } else if (partyOf(s).length >= 4) kws.push('indestructible'); return kws.length ? c => (src.attachedTo === c.iid ? { kws } : null) : null; }], // Multiclass Baldric
  [NEAR.TRIAD, (s, o, src) => (s.zones.graveyard.length >= 8 ? null : c => (c === src ? { kws: ["can't attack", "can't block"] } : null))], // The Warring Triad (read as a creature that can't attack or block)
  [NEAR.DIFFUSION, () => c => (isA(c, 'sliver') ? { kws: ['ward'] } : null)], // Diffusion Sliver (read as ward)
  [/^this creature can't attack or block unless you control (\w+) or more lands\.?$/i, (s, o, src, m) => (permanents(s).filter(G.isLand).length >= toNumber(m[1]) ? null : c => (c === src ? { kws: ["can't attack", "can't block"] } : null))], // Topiary Stomper
  [/^this creature can't attack or block unless you have the city's blessing\.?$/i, (s, o, src) => (s.citysBlessing ? null : c => (c === src ? { kws: ["can't attack", "can't block"] } : null))], // Wayward Swordtooth
  [/^this creature gets \+(\d+)\/\+(\d+) as long as you control an? (\w+)\.?$/i, (s, o, src, m) => (creatures(s).some(c => c !== src && isA(c, m[3])) ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // Drover of the Mighty
  // 16-20 decks, chunk 3
  [/^this creature has protection from the chosen colou?r\.?$/i, (s, o, src, m, defOf) => { const k = src.chosenColor || (o ? mainColorOfTable(o, defOf) : 'W'); return c => (c === src ? { kws: [`protection from ${k}`] } : null); }], // Voice of All
  [/^(?:kefnet the mindful|kefnet|this creature) can't attack or block unless you have seven or more cards in hand\.?$/i, (s, o, src) => (s.zones.hand.length >= 7 ? null : c => (c === src ? { kws: ["can't attack", "can't block"] } : null))], // Kefnet
  [/^this creature can't be blocked by (white|blue|black|red|green) creatures\.?$/i, (s, o, src, m) => c => (c === src ? { kws: [`evade color ${{ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[m[1].toLowerCase()]}`] } : null)], // Dauthi Horror
  [NEAR.SEVINNE_PREVENT, (s, o, src) => c => (c === src ? { kws: ['indestructible'] } : null)], // Sevinne (read as indestructible)
  [/^as long as this creature is untapped, it has protection from artifacts and from each color\.?$/i, (s, o, src) => (src.tapped ? null : c => (c === src ? { kws: ['protection from each color', 'protection from artifact'] } : null))], // Pristine Angel
  [/^(?:archpriest of iona|this creature)'s power is equal to the number of creatures in your party\.?$/i, (s, o, src) => { const n = partyOf(s).length; return c => (c === src ? { basePT: `${n}/2` } : null); }], // Archpriest of Iona
  [/^(?:burakos|this creature) is also a cleric, rogue, warrior, and wizard\.?$/i, (s, o, src) => c => (c === src ? { types: PARTY } : null)], // Burakos
  // 16-20 decks, chunk 2
  [/^this creature has deathtouch as long as there are four or more card types among cards in your graveyard\.?$/i, (s, o, src) => (deliriumOf(s) ? c => (c === src ? { kws: ['deathtouch'] } : null) : null)], // Deathcap Cultivator
  [/^this creature gets \+(\d+)\/\+(\d+) as long as there are four or more card types among cards in your graveyard\.?$/i, (s, o, src, m) => (deliriumOf(s) ? c => (c === src ? { pow: Number(m[1]), tou: Number(m[2]) } : null) : null)], // Grim Flayer, Gnarlwood Dryad
  [/^this creature gets \+x\/\+0, where x is the greatest power among creature cards in your graveyard\.?$/i, (s, o, src, m, defOf) => { const n = Math.max(0, ...s.zones.graveyard.map(iid => s.cards[iid]).filter(c => G.isCreature(c)).map(c => num(factsOf(c, defOf).power))); return n ? c => (c === src ? { pow: n } : null) : null; }], // Carrion Grub
  [/^this token's power and toughness are each equal to the number of (\w+?)s you control\.?$/i, (s, o, src, m) => { const n = permanents(s).filter(c => isA(c, m[1])).length; return c => (c === src ? { basePT: `${n}/${n}` } : null); }], // Wrenn and Seven's Treefolk
  [/^all slivers have "(.+)"\.?$/i, (s, o, src, m) => c => (isA(c, 'sliver') ? { lines: [m[1]] } : null)], // Necrotic Sliver, Gemhide Sliver (your Slivers)
  [NEAR.PATHLIGHTER, () => () => ({ kws: ['evade nonlegendary'] })], // Midnight Pathlighter
  [NEAR.ARCANE_ADAPTATION, (s, o, src) => (src.chosenType ? () => ({ types: [src.chosenType] }) : null)],
  [NEAR.RUKARUMEL, (s, o, src) => (src.chosenType ? c => (isA(c, 'sliver') || !c.token ? { types: [src.chosenType] } : null) : null)],
  [NEAR.MARINER, () => () => ({ kws: ['ward'] })], // Unsettled Mariner (read as ward)
  [NEAR.LOVESTRUCK, (s, o, src, m, defOf) => (creatures(s).some(c => { const st = stats(c, factsOf(c, defOf)); return st.pow === 1 && st.tou === 1; }) ? null : c => (c === src ? { kws: ["can't attack"] } : null))], // Lovestruck Beast
  // 16-20 decks, chunk 1
  [NEAR.MAIRSIL, (s, o, src, m, defOf) => { const lines = s.zones.exile.map(iid => s.cards[iid]).filter(c => ((c.counters || {}).cage || 0) > 0).flatMap(c => oracleLines(c, defOf).filter(l => /^[^:"]+:\s*.+$/.test(l) && !/^add\b/i.test(l.split(':')[1].trim()))); return lines.length ? c => (c === src ? { lines } : null) : null; }], // Mairsil
  [NEAR.MIMEOMANCER, () => c => (((c.counters || {}).feather || 0) > 0 ? { basePT: '3/1', kws: ['flying'] } : null)], // Aven Mimeomancer (your feathered creatures)
  [/^(.+?) gets \+1\/\+1 for each poison counter your opponents have\.?$/i, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = (o && o.poison) || 0; return n ? c => (c === src ? { pow: n, tou: n } : null) : null; }], // Mycosynth Fiend, Vishgraz
  // 16-17 decks, first half
  [NEAR.BLADEMASTER, (s, o, src) => { const n = G.attachmentsOf(s, src.iid).filter(id => G.isAura(s.cards[id]) || isA(s.cards[id], 'equipment')).length; return n ? c => (c !== src ? { pow: n, tou: n } : null) : null; }], // Heavenly Blademaster
  [NEAR.ARIX_LAND, (s, o, src) => (((src.counters || {}).slumber || 0) > 0 ? c => (c === src ? { kws: ["can't attack", "can't block"] } : null) : null)], // Arixmethes (read as a creature that can't attack or block)
  [NEAR.RAYAMI_KW, (s, o, src, m, defOf) => { const kws = [...new Set([s, o].filter(Boolean).flatMap(t => t.zones.exile.map(iid => t.cards[iid]).filter(c => ((c.counters || {}).blood || 0) > 0 && G.isCreature(c)).flatMap(c => kwOfCard(c, defOf))))]; return kws.length ? c => (c === src ? { kws } : null) : null; }], // Rayami
  [/^creatures with power greater than this creature's power can't block it\.?$/i, (s, o, src) => c => (c === src ? { kws: ['evade greater power'] } : null)], // Silumgar Assassin
  [/^(.+?) gets \+x\/\+0, where x is the amount of life you've lost this turn\.?$/i, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = s.lostLife || 0; return n ? c => (c === src ? { pow: n } : null) : null; }], // Greven
  // Symbiotic Swarm
  [NEAR.CAIRN, (s, o, src, m, defOf) => { const kws = [...new Set([s, o].filter(Boolean).flatMap(t => t.zones.graveyard.map(iid => t.cards[iid]).filter(c => G.isCreature(c)).flatMap(c => kwOfCard(c, defOf))))]; return kws.length ? c => (c === src ? { kws } : null) : null; }], // Cairn Wanderer
  [NEAR.SOULFLAYER, (s, o, src, m, defOf) => { const kws = [...new Set(s.zones.exile.map(iid => s.cards[iid]).filter(c => G.isCreature(c)).flatMap(c => kwOfCard(c, defOf)).filter(k => !['fear', 'shroud', 'menace'].includes(k)))]; return kws.length ? c => (c === src ? { kws } : null) : null; }], // Soulflayer (read as: creature cards in your exile)
  [/^(.+?)'s power and toughness are each equal to twice the number of creatures you control\.?$/i, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = 2 * creatures(s).length; return c => (c === src ? { basePT: `${n}/${n}` } : null); }], // Majestic Myriarch
  // Graveyard Overdrive, Spirit Squadron
  [/^(.+?)'s power is equal to the number of card types among cards in all graveyards and its toughness is equal to that number plus 1\.?$/i, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = new Set([s, o].filter(Boolean).flatMap(t => t.zones.graveyard.flatMap(iid => CARD_TYPE_CHOICES.filter(k => isA(t.cards[iid], k))))).size; return c => (c === src ? { basePT: `${n}/${n + 1}` } : null); }], // the goyfs
  [/^(.+?) gets \+x\/\+0, where x is the greatest power among creature cards in all graveyards\.?$/i, (s, o, src, m, defOf) => { if (!isSelf(m[1], src)) return null; const n = Math.max(0, ...[s, o].filter(Boolean).flatMap(t => t.zones.graveyard.map(iid => t.cards[iid]).filter(c => G.isCreature(c)).map(c => num(factsOf(c, defOf).power)))); return n ? c => (c === src ? { pow: n } : null) : null; }], // Coram
  // Evasive Maneuvers, Peer Through Time
  [NEAR.FROST_TITAN, (s, o, src) => c => (c === src ? { kws: ['ward'] } : null)], // Frost Titan (read as ward)
  [NEAR.INGESTER, (s, o, src, m, defOf) => { const ex = [s, o].filter(Boolean).flatMap(t => t.zones.exile.map(iid => t.cards[iid])).find(c => c.exiledWith === src.iid); if (!ex) return null; const f = factsOf(ex, defOf); const p = Math.max(0, num(f.power)); const q = Math.max(0, num(f.toughness)); return c => (c === src ? { pow: p, tou: q } : null); }],
  // Mind Seize … Phantom Premonition
  [NEAR.TRUE_NAME, (s, o, src) => c => (c === src ? { kws: ['hexproof', 'unblockable', 'protection from each color'] } : null)], // True-Name Nemesis (protection from the opponent, roughly)
  [/^as long as this creature has (\w+) or more counters on it, it has (\w+) and is an? (\w+) in addition to its other types\.?$/i, (s, o, src, m) => (Object.values(src.counters || {}).reduce((k, v) => k + Math.max(0, v), 0) >= toNumber(m[1]) ? c => (c === src ? { kws: [m[2].toLowerCase()], types: [m[3].toLowerCase()] } : null) : null)], // Hero of Bretagard
  // Blame Game … Legends' Legacy
  [/^(.+?)'s power and toughness are each equal to the number of cards in the chosen player's graveyard\.?$/i, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = o ? o.zones.graveyard.length : 0; return c => (c === src ? { basePT: `${n}/${n}` } : null); }], // Sewer Nemesis (the opponent)
  [/^(.+?)'s power is equal to the number of creature cards in all graveyards and its toughness is equal to that number plus 1\.?$/i, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = [s, o].filter(Boolean).reduce((k, t) => k + t.zones.graveyard.filter(iid => G.isCreature(t.cards[iid])).length, 0); return c => (c === src ? { basePT: `${n}/${n + 1}` } : null); }], // Lhurgoyf
  [/^this creature can't attack unless defending player controls an? (\w+)\.?$/i, (s, o, src, m) => (o && permanents(o).some(c => isA(c, m[1])) ? null : c => (c === src ? { kws: ["can't attack"] } : null))], // Slipstream Eel
  [/^this creature can't be blocked as long as defending player controls the most creatures or is tied for the most\.?$/i, (s, o, src) => (o && creatures(o).length >= creatures(s).length ? c => (c === src ? { kws: ['unblockable'] } : null) : null)], // Hooded Horror
  [/^(.+?) gets \+1\/\+1 for each other creature you control with flying\.?$/i, (s, o, src, m, defOf) => { if (!isSelf(m[1], src)) return null; const n = creatures(s, c => c !== src && oracleLines(c, defOf).some(l => /^flying\b/i.test(l))).length; return n ? c => (c === src ? { pow: n, tou: n } : null) : null; }], // Skycat Sovereign
  [/^creatures you control with flying have "spells your opponents cast that target this creature cost \{\d+\} more to cast\."\.?$/i, (s, o, src, m, defOf) => c => (oracleLines(c, defOf).some(l => /^flying\b/i.test(l)) ? { kws: ['ward'] } : null)], // Jubilant Skybonder (read as ward)
  [/^(.+?)'s power is equal to the greatest number noted for it this turn\.?$/i, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = src.bellNote && src.bellNote.turn === s.turn ? src.bellNote.max : 0; return c => (c === src ? { basePT: `${n}/${(src.bot || {}).toughness || 5}` } : null); }], // Bell Borca
  [/^equipped creature gets \+1\/\+1\. as long as it's legendary, it gets an additional \+2\/\+2\. as long as it's red, it has trample\.?$/i, (s, o, src, m, defOf) => c => (src.attachedTo === c.iid ? { pow: /\blegendary\b/i.test(c.typeLine || '') ? 2 : 0, tou: /\blegendary\b/i.test(c.typeLine || '') ? 2 : 0, kws: colorsOfInst(c, defOf).includes('R') ? ['trample'] : [] } : null)], // Tenza (its +1/+1: attachBonus)
  [NEAR.DOUBLE_ALL, () => () => ({ kws: [DOUBLE_DMG] })], // Dictate of the Twin Gods (your creatures' damage; the rest in damagePlayer)
  [NEAR.UNREST, () => c => (((c.counters || {})['+1/+1'] || 0) > 0 ? { kws: [DOUBLE_DMG] } : null)], // Uncivil Unrest
  [/^(.+?) gets \+1\/\+1 for each other creature you control with a \+1\/\+1 counter on it\.?$/i, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = creatures(s, c => c !== src && ((c.counters || {})['+1/+1'] || 0) > 0).length; return n ? c => (c === src ? { pow: n, tou: n } : null) : null; }], // High Sentinels of Arashin
  [NEAR.DAXOS_EVADE, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src ? { kws: [`evade powerup ${m[2]}`] } : null) : null)], // Daxos
  // Aura of Courage … Wade into Battle
  [/^enchanted creature can't be the target of spells or abilities your opponents control\.?$/i, (s, o, src) => c => (src.attachedTo === c.iid ? { kws: ['hexproof'] } : null)], // Shielding Plax
  [/^as long as you have the city's blessing, (\w+?)s you control can't be blocked\.?$/i, (s, o, src, m) => (s.citysBlessing ? c => (isA(c, m[1]) ? { kws: ['unblockable'] } : null) : null)], // Detective of the Month
  [/^creatures you control get \+x\/\+x, where x is the number of cards you've drawn this turn\.?$/i, s => { const n = s.drawnThisTurn || 0; return n ? () => ({ pow: n, tou: n }) : null; }], // Knowledge Is Power
  [/^creatures you control with \+1\/\+1 counters on them can't be blocked\.?$/i, () => c => (((c.counters || {})['+1/+1'] || 0) > 0 ? { kws: ['unblockable'] } : null)], // Herald of Secret Streams
  [/^(?:spells your opponents cast|abilities your opponents activate) that target an? (\w+) you control cost \{\d+\} more to (?:cast|activate)\.?$/i, (s, o, src, m) => c => (isA(c, m[1]) ? { kws: ['ward'] } : null)], // Kopala (read as ward)
  [/^(.+?) has indestructible as long as you control at least (\w+) other (\w+)\.?$/i, (s, o, src, m) => (isSelf(m[1], src) && creatures(s, c => c !== src && isA(c, m[3])).length >= toNumber(m[2]) ? c => (c === src ? { kws: ['indestructible'] } : null) : null)], // Svyelun
  [/^(.+?)'s power is equal to the number of nonbasic lands your opponents control\.?$/i, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = o ? permanents(o).filter(c => G.isLand(c) && !/\bbasic\b/i.test(c.typeLine || '')).length : 0; const t = (src.bot || {}).toughness || 3; return c => (c === src ? { basePT: `${n}/${t}` } : null); }], // Wilderness Elemental
  [/^prevent all damage that would be dealt to attacking creatures you control\.?$/i, () => c => (c.attacking ? { kws: ['indestructible'] } : null)], // Iroas (read as indestructible)
  [/^(.+?) gets \+3\/\+3 for each opponent whose life total is less than half their starting life total\.?$/i, (s, o, src, m) => { const game = lastTables.find(t => t && t.bot); const theirs = game ? (s === game ? game.oppLife : game.life) : 99; return isSelf(m[1], src) && o && theirs < startLifeOf(o) / 2 ? c => (c === src ? { pow: 3, tou: 3 } : null) : null; }], // Anya
  [/^as long as an opponent's life total is less than half their starting life total, (.+?) has indestructible\.?$/i, (s, o, src, m) => { const game = lastTables.find(t => t && t.bot); const theirs = game ? (s === game ? game.oppLife : game.life) : 99; return isSelf(m[1], src) && o && theirs < startLifeOf(o) / 2 ? c => (c === src ? { kws: ['indestructible'] } : null) : null; }],
  [/^if a source would deal damage to an opponent or a permanent an opponent controls, that source deals double that damage to that player or permanent instead\.?$/i, () => () => ({ kws: [DOUBLE_DMG] })], // Gisela (your creatures' damage)
  [/^equipped creature has nonbasic landwalk\.?$/i, (s, o, src) => c => (src.attachedTo === c.iid ? { kws: ['nonbasic landwalk'] } : null)], // Trailblazer's Boots
  [NEAR.MARI, () => c => (['assassin', 'mercenary', 'rogue'].some(k => isA(c, k)) ? { kws: ['deathtouch'] } : null)],
  // The Foretold Soldier, Madame Vastra: must be blocked (lure)
  [NEAR.MUST_BE_BLOCKED, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src ? { kws: ['lure'] } : null) : null)],
  // Psychic Paper, The Sound of Drums, Rose Tyler, Idris
  [NEAR.PSYCHIC_PAPER_HAS, (s, o, src) => c => (src.attachedTo && c.iid === src.attachedTo ? { kws: ['ward', 'unblockable'] } : null)],
  [NEAR.DRUMS_DOUBLE, (s, o, src) => c => (src.attachedTo && c.iid === src.attachedTo ? { kws: [DOUBLE_DMG] } : null)],
  [NEAR.ROSE_GROW, (s, o, src, m) => { if (!isSelf(m[1], src)) return null; const n = (src.counters || {}).time || 0; return n ? c => (c === src ? { pow: n, tou: n } : null) : null; }],
  [NEAR.IDRIS, (s, o, src, m, defOf) => {
    const ex = s.zones.exile.map(iid => s.cards[iid]).find(c => c.exiledWith === src.iid);
    if (!ex) return null;
    const n = cmcOfInst(ex, defOf);
    const lines = oracleLines(ex, defOf).filter(l => /^(when|whenever|at)\b/i.test(l) || (/^[^:"]+:\s*.+$/.test(l) && !/^add\b/i.test(l.split(':')[1].trim())));
    return c => (c === src ? { pow: n, tou: n, lines } : null);
  }],
  // Ace's Baseball Bat, Heroes' Podium, Kolvori
  [NEAR.BAT, (s, o, src) => c => (src.attachedTo && c.iid === src.attachedTo && c.attacking ? { kws: ['first strike'] } : null)],
  [NEAR.PODIUM, (s, o, src) => { const leg = creatures(s, c => /\blegendary\b/i.test(c.typeLine || '')); return c => (leg.includes(c) ? { pow: leg.length - 1, tou: leg.length - 1 } : null); }],
  [NEAR.KOLVORI, (s, o, src, m) => (isSelf(m[2], src) && creatures(s, c => /\blegendary\b/i.test(c.typeLine || '')).length >= toNumber(m[1]) ? c => (c === src ? { pow: Number(m[3]), tou: Number(m[4]), kws: [m[5].toLowerCase()] } : null) : null)],
  // Esika: other legendary creatures have vigilance (and the mana ability: lines)
  [/^other legendary creatures you control have vigilance and "(\{t\}: add one mana of any colou?r\.?)"\.?$/i, (s, o, src, m) => c => (c !== src && permanents(s).includes(c) && G.isCreature(c) && /\blegendary\b/i.test(c.typeLine || '') ? { kws: ['vigilance'], lines: [m[1]] } : null)],
  // Hancock
  [NEAR.HANCOCK, (s, o, src, m) => { const n = Object.values(src.counters || {}).reduce((k, v) => k + Math.max(0, v), 0); return n ? c => (c !== src && permanents(s).includes(c) && G.isCreature(c) && (isA(c, m[1]) || isA(c, m[2])) ? { pow: n, tou: n } : null) : null; }],
  // Agent Frank Horrigan
  [NEAR.ATTACKED_INDESTRUCTIBLE, (s, o, src, m) => (isSelf(m[1], src) && src.attackTurn === s.turn ? c => (c === src ? { kws: [m[2].toLowerCase()] } : null) : null)],
  // Cathedral Acolyte
  [NEAR.COUNTER_WARD, (s, o, src) => c => (permanents(s).includes(c) && Object.values(c.counters || {}).some(v => v > 0) ? { kws: ['ward'] } : null)],
  // Nightkin Ambusher
  [NEAR.RAD_EVADE, (s, o, src) => (o && (o.rad || 0) > 0 ? c => (c === src ? { kws: ['unblockable'] } : null) : null)],
  // Bloatfly Swarm: no damage while it has +1/+1 counters (read as indestructible then; creatureDamaged takes the counters)
  [NEAR.BLOATFLY, (s, o, src) => (((src.counters || {})['+1/+1'] || 0) > 0 ? c => (c === src ? { kws: ['indestructible'] } : null) : null)],
  // Veiled Ascension: face-down creatures of yours fly (read as flying while it stays)
  [NEAR.FACE_DOWN_FLY, (s, o, src) => c => (c.faceDown && permanents(s).includes(c) && G.isCreature(c) ? { kws: ['flying'] } : null)],
  // Unleash (Tesak; its Dogs): it can't block while it has a +1/+1 counter
  [/^unleash$/i, (s, o, src) => c => (c === src && ((c.counters || {})['+1/+1'] || 0) > 0 ? { kws: ["can't block"] } : null)],
  // Fog Bank: no combat damage to it (it deals none: power 0)
  [NEAR.FOG_BANK, (s, o, src) => c => (c === src ? { kws: ['indestructible'] } : null)],
  // Crescendo of War: your attackers and blockers (the other side's attackers: grantsOnce)
  [NEAR.CRESCENDO, (s, o, src, m) => { const n = (src.counters || {})[m[1].toLowerCase()] || 0; return n ? c => (permanents(s).includes(c) && (c.attacking || c.blocking) ? { pow: n, tou: 0 } : null) : null; }],
  [/^blocking creatures you control get \+1\/\+0 for each ([\w+/-]+) counter on (?:this enchantment|.+?)\.?$/i, () => null], // (Crescendo's other line: the one above does it)
  // Don Andres: creatures you control but don't own
  [NEAR.NOT_OWNED, (s, o, src, m) => c => (c.owner && permanents(s).includes(c) && G.isCreature(c) ? { pow: Number(m[1]), tou: Number(m[2]), kws: kwWords(m[3]), types: [m[4].toLowerCase()] } : null)],
  // Skeleton Crew
  [NEAR.SKELETON_LORD, (s, o, src, m) => c => (c !== src && permanents(s).includes(c) && G.isCreature(c) && (isA(c, m[1]) || isA(c, m[2])) ? { pow: Number(m[3]), tou: Number(m[4]) } : null)],
  // Angrath's Marauders: your creatures' damage doubled (spells' damage isn't)
  [NEAR.DOUBLE_YOURS, (s, o, src) => c => (permanents(s).includes(c) && G.isCreature(c) ? { kws: [DOUBLE_DMG] } : null)],
  // Azure Fleet Admiral: unblockable while the opponent is the monarch
  [NEAR.MONARCH_EVADE, (s, o, src) => (o && o.monarch && (!s.monarch || o.monarch > s.monarch) ? c => (c === src ? { kws: ['unblockable'] } : null) : null)],
  // Ghost of Ramirez DePietro, Silhana Ledgewalker
  [NEAR.TOUGH_EVADE, (s, o, src, m) => (isSelf(m[1], src) ? c => (c === src ? { kws: [`evade toughness ${m[2]}`] } : null) : null)],
  [NEAR.FLIER_EVADE, (s, o, src) => c => (c === src ? { kws: ['evade lacking flying|reach'] } : null)],
  // Wasteland Survival Guide
  [NEAR.GUIDE, (s, o, src) => { const n = permanents(s).reduce((k, c) => k + Math.max(0, (c.counters || {}).quest || 0), 0); return src.attachedTo ? c => (c.iid === src.attachedTo ? { pow: n, tou: n } : null) : null; }],
  // Champion's Helm
  [NEAR.LEGEND_HEXPROOF, (s, o, src, m) => c => (src.attachedTo && c.iid === src.attachedTo && /\blegendary\b/i.test(c.typeLine || '') ? { kws: [m[1].toLowerCase()] } : null)],
  // Sunspear Shikari, Balan, Ainok Bond-Kin, Kyler
  [NEAR.EQUIPPED_KW, (s, o, src, m) => (G.attachmentsOf(s, src.iid).some(iid => isA(s.cards[iid], 'equipment')) ? c => (c === src ? { kws: kwWords(m[1]) } : null) : null)],
  [NEAR.TWO_EQUIPPED, (s, o, src, m) => (isSelf(m[1], src) && G.attachmentsOf(s, src.iid).filter(iid => isA(s.cards[iid], 'equipment')).length >= toNumber(m[3]) ? c => (c === src ? { kws: kwWords(m[2]) } : null) : null)],
  [NEAR.COUNTER_KW, (s, o, src, m) => c => (permanents(s).includes(c) && ((c.counters || {})[m[1].toLowerCase()] || 0) > 0 ? { kws: kwWords(m[2]) } : null)],
  [NEAR.KYLER, (s, o, src, m) => { const n = Object.values(src.counters || {}).reduce((k, v) => k + Math.max(0, v), 0); return n ? c => (c !== src && permanents(s).includes(c) && G.isCreature(c) && isA(c, m[1]) ? { pow: n, tou: n } : null) : null; }],
  // Phantom Nishoba: its damage is prevented (a counter comes off instead: creatureDamaged)
  [NEAR.NISHOBA, (s, o, src) => c => (c === src ? { kws: ['indestructible'] } : null)],
  // Silverblade Paladin (soulbond): "both creatures have double strike"
  [NEAR.PAIRED_KW, (s, o, src, m, defOf) => { const mate = soulMate(s, src, defOf); const kws = kwWords(m[1]); return mate ? c => (c === src || c === mate ? { kws } : null) : null; }],
  // Mobilization: "Soldier creatures have vigilance." (yours)
  [NEAR.TYPE_KW, (s, o, src, m) => (KEYWORDS.includes(m[2].toLowerCase()) && !/^(?:all|other|each|non\w*)$/i.test(m[1]) ? c => (permanents(s).includes(c) && G.isCreature(c) && isA(c, m[1]) ? { kws: [m[2].toLowerCase()] } : null) : null)],
  // Dark Impostor: the activated abilities of the creature cards exiled with it (any exile)
  [NEAR.IMPOSTOR_ABILITIES, (s, o, src, m, defOf) => {
    const lines = [...new Set(lastTables.filter(t => t && t.zones).flatMap(t => t.zones.exile.map(iid => t.cards[iid]).filter(c => c && c.exiledWith === src.iid && G.isCreature(c)).flatMap(c => oracleLines(c, defOf).filter(l => /^[^:"]+:\s*.+$/.test(l) && !/^(when|whenever|at)\b/i.test(l)))))];
    return lines.length ? c => (c === src ? { lines } : null) : null;
  }],
  // Blood Baron of Vizkopa
  [NEAR.BARON, (s, o, src, m, defOf, tables) => {
    const mine = s === tables[0] ? s.life : tables[0].oppLife;
    const theirs = s === tables[0] ? tables[0].oppLife : tables[0].life;
    return mine >= Number(m[1]) && theirs <= Number(m[2]) ? c => (c === src ? { pow: Number(m[3]), tou: Number(m[4]), kws: [m[5].toLowerCase()] } : null) : null;
  }],
  // Strata Scythe: lands everywhere named like the land exiled with it
  [NEAR.SCYTHE, (s, o, src, m, defOf, tables) => {
    const ex = s.zones.exile.map(iid => s.cards[iid]).find(c => c.exiledWith === src.iid);
    const n = ex ? tables.filter(t => t && t.zones).reduce((k, t) => k + permanents(t).filter(c => G.isLand(c) && c.name === ex.name).length, 0) : 0;
    return src.attachedTo ? c => (c.iid === src.attachedTo ? { pow: n, tou: n } : null) : null;
  }],
  // Harmonious Archon: "Non-Archon creatures have base power and toughness 3/3." (yours here; the other side's: grantsOnce)
  [NEAR.BASE_ALL = /^non-(\w+) creatures have base power and toughness (\d+)\/(\d+)\.?$/i, (s, o, src, m) => c => (permanents(s).includes(c) && G.isCreature(c) && !isA(c, m[1]) ? { basePT: `${m[2]}/${m[3]}` } : null)],
];
NEAR.STATIC.push(...NEAR.STATIC_EXTRA.map(([re]) => re));
B29.STATIC.push(...NEAR.STATIC);
B29.TRIGGERS.push(...NEAR.TRIGGERS);
B29.THEN.push(...NEAR.THEN);
B29.COUNTS.push(...NEAR.COUNTS);
B29.CONDITIONS.push(...NEAR.CONDITIONS);
B29.STATIC_EXTRA.push(...NEAR.STATIC_EXTRA);
// src (on table s) dealt combat damage to victim (already marked on it): Overclocked Electromancer's energy for the excess.
// Turf War (either side's): each creature of table from that dealt combat damage to table to takes one of to's contested lands, untapped.
function turfWar(game, from, to, n, defOf) {
  if (![game, game.bot && game.bot.s].filter(Boolean).some(t => permanents(t).some(w => oracleLines(w, defOf).some(l => B29.TURF_WAR.test(l))))) return;
  for (let i = 0; i < n; i++) {
    const land = permanents(to).find(c => G.isLand(c) && ((c.counters || {}).contested || 0) > 0);
    if (!land) return;
    const mine = gainControl(to, land.iid, from, defOf);
    if (mine) { mine.tapped = false; G.log(from, `Turf War: took ${mine.name}.`); }
  }
}
// Way of the Mind Sculptor: "Whenever you activate a loyalty ability, if you removed two or more loyalty counters to activate it, draw a card." (app.js's activateLoyalty)
function loyaltyPaid(s, delta, defOf) { if (!(delta <= -2)) return; permanents(s).filter(w => oracleLines(w, defOf).some(l => NEAR.MIND_SCULPTOR.test(l))).forEach(() => G.drawCards(s, 1, false)); }
// Table s shuffled its library (game.js's hooks.shuffled): Cosi's Trickster on the other side.
function shuffled(game, s, defOf) { if (!game || !game.bot) return; const o = s === game ? game.bot.s : game; permanents(o).filter(w => oracleLines(w, defOf).some(l => NEAR.COSI.test(l))).forEach(w => G.counter(o, w.iid, '+1/+1', 1, { effect: true })); }
function hitCreature(game, s, src, victim, defOf) {
  if (victim && src && oracleLines(victim, defOf).some(l => NEAR.BELLTOWER.test(l))) { const n = Math.max(0, stats(src, factsOf(src, defOf)).pow); if (n) G.mill(s, n); } // Belltower Sphinx (the source's power)
  if (!src || !victim) return;
  if (oracleLines(src, defOf).some(l => NEAR.QUEEN_ICE.test(l))) { victim.tapped = true; victim.skipUntap = true; } // Queen of Ice
  for (const l of oracleLines(src, defOf)) {
    if (!B29.EXCESS_ENERGY.test(l)) continue;
    const excess = Math.max(0, (victim.damageTaken || 0) - stats(victim, factsOf(victim, defOf)).tou);
    if (!excess) continue;
    const n = gainEnergy(s, excess, defOf);
    G.log(s, `${src.name}: ${excess} excess damage to ${victim.name}, ${n} energy (now ${s.energy}).`);
  }
}
// Foe-Razer Regent: "Whenever a creature you control fights, put two +1/+1 counters on it at the beginning of the next end step."
// c: a creature on table t that just fought (fightOn, applyTarget's fightBack).
const FIGHT_GROW = /^whenever a creature you control fights, put (\w+) ([\w+/-]+) counters? on it at the beginning of the next end step\.?$/i;
function fought(game, t, c, defOf) {
  if (!game || !t || !t.zones || !c) return;
  for (const src of permanents(t)) {
    for (const l of oracleLines(src, defOf)) {
      const m = FIGHT_GROW.exec(l);
      if (!m) continue;
      atNextEnd(game, t, { grow: c.iid, kind: m[2].toLowerCase(), n: toNumber(m[1]) || 1, why: src.name });
      G.log(t, `${src.name}: ${c.name} fought, so it gets ${m[1]} ${m[2]} counters at the next end step.`);
    }
  }
}
function runAtEnd(game, defOf, ctx) {
  const list = game.atEnd || [];
  delete game.atEnd;
  for (const item of list) {
    const t = item.who === 'you' ? game : game.bot && game.bot.s;
    if (!t) continue;
    const c = t.cards[item.sacrifice || item.back || item.giveBack || item.exile || item.sacUnless || item.bounce || item.grow || item.keepFor];
    if (item.fromExile) { // Nezahal: back from exile (tapped); The Eternal Wanderer's: at its owner's own end step (ownersTurn)
      if (item.ownersTurn && t.offTurn) { game.atEnd = [...(game.atEnd || []), item]; continue; }
      const x = t.cards[item.fromExile];
      if (x && x.zone === 'exile') { G.move(t, x.iid, 'battlefield', { put: true }); if (item.tapped) x.tapped = true; if (item.plusOne && G.isCreature(x)) G.counter(t, x.iid, '+1/+1', 1, { effect: true }); const ra = item.reattach && t.cards[item.reattach]; if (ra && ra.zone === 'exile') { G.move(t, ra.iid, 'battlefield', { put: true }); G.attach(t, ra.iid, x.iid, attachBonus(oracleText(ra, defOf))); } G.log(t, `${item.why}: returned to the battlefield (end step).`); }
      continue;
    }
    if (item.keepFor) { // Satya's token: kept for its energy when there's enough (you and Opp both pay when they can)
      if (!c || c.zone !== 'battlefield') continue;
      if ((t.energy || 0) >= item.energy) { payEnergy(t, item.energy); G.log(t, `${item.why}: paid ${item.energy} energy to keep ${c.name}.`); } else { G.move(t, c.iid, 'graveyard'); G.log(t, `${item.why}: sacrificed ${c.name} (end step).`); }
      continue;
    }
    if (item.grow) { // Foe-Razer Regent: counters on the creature that fought
      if (c && c.zone === 'battlefield') { G.counter(t, c.iid, item.kind, item.n, { effect: true }); G.log(t, `${item.why}: ${item.n} ${item.kind} counter${item.n === 1 ? '' : 's'} on ${c.name} (end step).`); }
      continue;
    }
    if (item.bounce) { // dash: back to its owner's hand; Hellkite Courser's commander: back to the command zone (toCommand)
      if (c && c.zone === 'battlefield') { G.move(t, c.iid, item.toCommand ? 'command' : 'hand'); G.log(t, `${item.why}: returned ${c.name} to the ${item.toCommand ? 'command zone' : 'hand'} (end step).`); }
      continue;
    }
    if (item.sacUnless) { // Ashling's token: kept when the mana can be paid (you and Opp both pay when they can)
      if (!c || c.zone !== 'battlefield') continue;
      const pays = t === game ? !!G.autoPay(JSON.parse(JSON.stringify(t)), item.cost) : affordable(t, item.cost, 0);
      if (pays) { if (t === game) G.autoPay(t, item.cost); else onOpp(game, () => G.autoPay(t, item.cost)); G.log(t, `${item.why}: paid ${item.cost} to keep ${c.name}.`); } else { G.move(t, c.iid, 'graveyard'); G.log(t, `${item.why}: sacrificed ${c.name} (end step).`); }
    } else if (item.exile) { // Puppeteer Clique
      if (c && c.zone === 'battlefield') { G.move(t, c.iid, 'exile'); G.log(t, `${item.why}: exiled ${c.name} (end step).`); }
    } else if (item.giveBack) { // Spreading Insurrection: the creature goes back to its owner
      if (c && c.zone === 'battlefield') giveBack(game, t, c, defOf);
    } else if (item.sacrifice) {
      if (c && c.zone === 'battlefield') { G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); G.log(t, `Sacrificed ${c.name} (end step).`); }
    } else if (item.back) {
      if (c && c.zone === 'graveyard') {
        G.move(t, c.iid, item.to, { put: true });
        // Gift of Immortality: back attached to the creature it brought back (if that's still there).
        const host = item.attachTo && t.cards[item.attachTo];
        if (host && host.zone === 'battlefield') G.attach(t, c.iid, host.iid, attachBonus(oracleText(c, defOf)));
        else if (item.aura) placeAura(game, t, c, defOf); // Ghoulish Impetus: onto a creature again
        if (c.zone !== 'battlefield') continue;
        G.log(t, `${item.why}: ${c.name} returned to ${item.to === 'hand' ? 'the hand' : 'the battlefield'}${host && host.zone === 'battlefield' ? `, on ${host.name}` : ''} (end step).`);
      }
    } else if (item.effect) {
      const self = t.cards[item.srcIid] || { name: item.name || 'Effect' };
      t.lastExiledIds = item.ids || []; // "those cards that are still exiled"
      if (t === game) fire(game, self, 'the next end step', item.effect, Object.assign({ other: game.bot ? game.bot.s : null, defOf }, ctx || {}));
      else runFor(game, t, self, item.effect, 'the next end step', null, defOf);
    }
  }
}
// At the start of a player's turn (who: 'you' or 'opp'), their goads end.
function endGoads(game, who) {
  for (const t of [game, game.bot && game.bot.s].filter(Boolean)) {
    for (const c of Object.values(t.cards)) if (c.goad && c.goad.by === who && !c.goad.forever) delete c.goad;
  }
}

// "Destroy all tapped creatures your opponents control", "Exile all creatures you control",
// "Exile all artifacts", "Destroy each creature that isn't all colors", "destroy all other
// creatures" (not the tokens this effect just made, ctx.made). How many went is kept in g.wayCount
// ("You gain 1 life for each creature destroyed this way", "that many", "Incubate X").
// Lists too (Nevinyrral's Disk: "artifacts, creatures, and enchantments"), and Austere Command's mana values, Whiptongue Hydra's flyers.
const MASS_KIND = '(?:creatures?|nontoken creatures?|artifacts?|enchantments?|planeswalkers?|nonland permanents?|permanents?)'; // Hour of Reckoning: "nontoken creatures"
const MASS = new RegExp(`^(destroy|exile) (?:all|each) (other )?(tapped )?(${MASS_KIND}(?:(?:,|,? and) ${MASS_KIND})*)( that isn't all colors| without flying| with flying| with mana value \\d+ or (?:less|greater))?( you control| your opponents control| an opponent controls)?$`, 'i');
function massRemove(g, m, ctx) {
  const defOf = defOfCtx(ctx);
  const game = gameOf(g, ctx);
  const exile = /^exile/i.test(m[1]);
  const whose = (m[6] || '').trim().toLowerCase();
  const tables = [g, otherOf(g, ctx)].filter(t => t && (!whose || (whose === 'you control') === (t === g)));
  const spared = new Set([...(ctx.made || []), ...(m[2] && ctx.self ? [ctx.self.iid] : [])]);
  const gone = [];
  let mineNontoken = 0;
  for (const t of tables) {
    for (const c of permanents(t)) {
      if (spared.has(c.iid) && t === g) continue;
      if (!cardFits(c, m[4].replace(/,? and /gi, ', ')) || (m[3] && !c.tapped)) continue;
      if (/all colors/i.test(m[5] || '') && colorsOfInst(c, defOf).length === 5) continue;
      if (/without flying/i.test(m[5] || '') && stats(c, factsOf(c, defOf)).kw.has('flying')) continue;
      if (/ with flying/i.test(m[5] || '') && !stats(c, factsOf(c, defOf)).kw.has('flying')) continue;
      const mv = /mana value (\d+) or (less|greater)/i.exec(m[5] || '');
      if (mv && (/less/i.test(mv[2]) ? cmcOfInst(c, defOf) > Number(mv[1]) : cmcOfInst(c, defOf) < Number(mv[1]))) continue;
      if (!exile && (stats(c, factsOf(c, defOf)).kw.has('indestructible') || (game && G.isCreature(c) && regenerates(game, c, defOf, t !== game)))) continue;
      if (t === g && !c.token && G.isCreature(c)) mineNontoken++; // Ceaseless Conflict: "each nontoken creature you controlled that was destroyed this way"
      G.move(t, c.iid, c.commander ? 'command' : exile ? 'exile' : 'graveyard');
      gone.push(c.name);
    }
  }
  g.wayCount = gone.length;
  g.wayMineNontoken = mineNontoken;
  G.log(g, `${nameOfSrc(ctx)}: ${exile ? 'exiled' : 'destroyed'} ${gone.length ? andList(gone) : 'nothing'}.`);
}

// Damage to each creature (and planeswalker, and player): Magmaquake, Chain Reaction, Radiant
// Flames, Klauth's Will. test(c, st): which creatures. Returns the names of the ones that died.
function damageEach(g, ctx, n, test, opts = {}) {
  const defOf = defOfCtx(ctx);
  const game = gameOf(g, ctx);
  const dead = [];
  const tables = opts.only ? [opts.only] : [g, otherOf(g, ctx)].filter(Boolean);
  for (const t of tables) {
    for (const c of permanents(t)) {
      const st = stats(c, factsOf(c, defOf));
      if (opts.walkers && isPlaneswalker(c)) { if (damagePlaneswalker(c, factsOf(c, defOf), n)) { G.move(t, c.iid, 'graveyard'); dead.push(c.name); } continue; }
      if (!G.isCreature(c) || !test(c, st) || n <= 0 || preventsDamage(t, c, defOf)) continue;
      creatureDamaged(game || g, t, c, n, defOf, t === g && !isOpps(game || g, t) ? ctx : null, opts.src || (ctx && ctx.self));
      if (c.zone !== 'battlefield' || st.kw.has('indestructible') || (c.damageTaken || 0) < st.tou) continue;
      if (game && regenerates(game, c, defOf, t !== game)) continue;
      G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
      dead.push(c.name);
    }
  }
  G.log(g, `${nameOfSrc(ctx)}: ${n} damage to each ${opts.what || 'creature'}${dead.length ? `; ${andList(dead)} died` : ''}.`);
  return dead;
}

// Choices that wait for you (ctx.choose, app.js's mustChoose) or are made for Opp (autoChoice):
// spec { from: 'hand' | 'battlefield' | 'exile' | 'library', what, mine, min, max, action, ids,
// mvMax, mvTotal, exiledWith, title } where action is
//   'top' / 'bottom'  put the cards from your hand on top of (or under) your library (Brainstorm, Jace)
//   'bounce'          return them to their owner's hand (Time Wipe)
//   'spare'           destroy every other creature (Duneblast)
//   'cast'            cast them without paying their mana costs (Rishkar's Expertise, Primeval Spawn)
//   'toGrave'         put a card exiled with this into its owner's graveyard (Currency Converter)
//   'sacrifice'       sacrifice them (Earth-Cult Elemental)
// spec.side 'theirs': the cards are on the other table (The Ur-Sphinx casting what the opponent milled).
const choiceTable = (g, spec, ctx) => (spec.side === 'theirs' ? otherOf(g, ctx) : g);
function choiceIds(g, spec, ctx) {
  const defOf = defOfCtx(ctx);
  if (spec.ids) { const t = choiceTable(g, spec, ctx); return t ? spec.ids.filter(iid => t.cards[iid]) : []; }
  const tables = spec.side === 'theirs' ? [otherOf(g, ctx)].filter(Boolean) : spec.from === 'battlefield' && !spec.mine ? [g, otherOf(g, ctx)].filter(Boolean) : [g];
  return tables.flatMap(t => (spec.from === 'battlefield' ? permanents(t) : t.zones[spec.from].map(iid => t.cards[iid])).filter(c => c
    && (!spec.what || cardFits(c, spec.what)) && (spec.mvMax == null || cmcOfInst(c, defOf) <= spec.mvMax)
    && (!spec.exiledWith || c.exiledWith === spec.exiledWith) && (spec.from !== 'hand' || spec.action !== 'cast' || !G.isLand(c))
    && !(spec.action === 'sacrifice' && cantSac(c, defOf))).map(c => c.iid));
}
// Opp (or a game with no one to ask) chooses: its worst cards to put back, its best creature to
// keep or save, its best spells to cast.
function autoChoice(g, spec, ctx) {
  const defOf = defOfCtx(ctx);
  const ids = choiceIds(g, spec, ctx);
  const t = choiceTable(g, spec, ctx);
  const worth = iid => { const c = t.cards[iid]; return G.isCreature(c) && c.zone === 'battlefield' ? value(stats(c, factsOf(c, defOf))) : cmcOfInst(c, defOf) + (G.isLand(c) ? -3 : 0); };
  let order = [...ids].sort((a, b) => worth(b) - worth(a));
  // The least useful: cards to put back or sacrifice, and a land to return to your hand (Gruul Turf).
  if (spec.worst || spec.action === 'top' || spec.action === 'bottom' || spec.action === 'sacrifice' || spec.action === 'zenos' || (spec.action === 'bounce' && /\bland\b/i.test(spec.what || ''))) order.reverse();
  if (spec.action === 'spare') order = order.filter(iid => g.cards[iid] && g.zones.battlefield.includes(iid)); // its own
  let picks = order.slice(0, spec.action === 'cast' || spec.action === 'spare' ? spec.max : Math.max(spec.min, Math.min(spec.max, order.length)));
  if (spec.mvTotal != null) { let left = spec.mvTotal; picks = order.filter(iid => { const k = cmcOfInst(g.cards[iid], defOf); if (k > left) return false; left -= k; return true; }); }
  return applyChoice(g, spec, picks, ctx);
}
// Custom effects that pick cards: you're asked (ctx.choose, app.js's mustChoose), Opp picks (autoChoice: its best, or its worst with
// spec.worst). spec.ids: the cards to pick from (on choiceTable: yours, or the other table's with side 'theirs'); spec.fn names what
// to do with the picks (PICKED[fn](g, picks, ctx, spec)), so a waiting choice holds no function.
function youPick(g, ctx, spec) {
  const full = { action: 'run', min: 1, max: 1, ...spec };
  if (full.ids && !full.ids.length) return void applyChoice(g, full, [], ctx);
  if (ctx && ctx.choose) { ctx.choose(full, ctx.self); return 'pause'; }
  autoChoice(g, full, ctx);
}
const oppOf = (g, ctx) => otherOf(g, ctx) || otherTable(g);
const pickT = (g, ctx, spec) => (spec && spec.side === 'theirs' ? otherOf(g, ctx) || g : g); // (ids repeat across tables)
const unblockable = c => { c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] }; };
const PICKED = {
  crypsis: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable', NO_COMBAT_DMG])] }; c.tapped = false; c.tappedFor = null; }),
  tap: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = pickT(g, ctx, spec).cards[iid]; if (c) c.tapped = true; }); },
  topOfLibrary: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const t = pickT(g, ctx, spec); const c = t.cards[iid]; if (c) G.move(t, iid, c.commander ? 'command' : c.token ? 'graveyard' : 'library'); }); },
  copyOnto: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const me = g.cards[spec.onto]; const pick = spec.pickCard || pickT(g, ctx, spec).cards[picks[0]]; if (!me || !pick || me.zone !== 'battlefield') return; me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = pick.id; me.typeLine = front(pick.typeLine); if (me.bot) me.bot = facts(defOf(pick.id) || { typeLine: me.typeLine }); G.log(g, `${me.original.name} became a copy of ${pick.name}.`); },
  bounceOwn: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) G.move(g, iid, c.commander ? 'command' : 'hand'); }),
  becomesFlier: (g, picks, ctx, spec) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.becomes = { pt: spec.pt, types: [], kw: ['flying'], ...(spec.forever ? { forever: true } : { turn: g.turn }) }; }),
  steamcore: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const ok = c => /\b(instant|sorcery)\b/i.test(front(c.typeLine || '')) || (G.isCreature(c) && /\bflying\b/i.test(oracleText(c, defOf))); const cs = picks.map(iid => g.cards[iid]).filter(Boolean); if (cs.length === 1 && ok(cs[0])) return void G.move(g, cs[0].iid, 'graveyard'); cs.forEach(c => G.move(g, c.iid, 'graveyard')); for (let i = cs.length; i < 2; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); } },
  brackish: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; const tapped = !!c.tapped; G.move(o, c.iid, c.commander ? 'command' : 'hand'); if (tapped) runEffect(g, 'create a map token', ctx); },
  reweave: (g, picks, ctx) => { const c = g.cards[picks[0]]; if (!c) return; const kinds = ['artifact', 'creature', 'enchantment', 'land', 'planeswalker', 'battle'].filter(k => isA(c, k)); G.move(g, c.iid, 'graveyard'); const i = g.zones.library.findIndex(iid => kinds.some(k => isA(g.cards[iid], k))); if (i < 0) return G.shuffle(g); const iid = g.zones.library[i]; G.move(g, iid, 'battlefield', { put: true }); G.shuffle(g); G.log(g, `${nameOfSrc(ctx)}: ${c.name} became ${g.cards[iid].name}.`); },
  rummage: (g, picks, ctx) => { if (!picks.length || !g.cards[picks[0]]) return; G.move(g, picks[0], 'graveyard'); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); },
  hexproofForGood: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.extraKw = [...new Set([...(c.extraKw || []), 'hexproof'])]; }),
  noDamage: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); picks.forEach(iid => { const c = pickT(g, ctx, spec).cards[iid]; if (!c) return; const n = stats(c, factsOf(c, defOf)).pow; if (n > 0) { pumpBy(c, -n, 0); c.jaceShrink = { turn: g.turn, n }; } }); },
  curse: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = pickT(g, ctx, spec).cards[picks[0]]; if (!c) return; c.tapped = true; c.becomes = { pt: '1/1', types: [], kw: [], forever: true, cursedRole: true }; G.log(g, `${nameOfSrc(ctx)}: ${c.name} is a 1/1 (Cursed Role).`); },
  flickerTillEnd: (g, picks, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!game) return; picks.forEach(iid => { if (!g.cards[iid]) return; G.move(g, iid, 'exile'); atNextEnd(game, g, { fromExile: iid, why: nameOfSrc(ctx) }); }); },
  polymorphFrom: (g, picks, ctx) => { const o = otherOf(g, ctx); if (!picks[0] || !o || !o.zones) return; return youPick(g, ctx, { side: 'theirs', ids: creatures(o, z => !z.token).map(c => c.iid), min: 0, fn: 'copyOnto', onto: picks[0], title: 'True Polymorph: it becomes a copy of which of their creatures?' }); },
  fallaji: (g, picks, ctx, spec) => { if (picks[0] && g.cards[picks[0]]) return void G.move(g, picks[0], 'hand'); const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') G.counter(g, me.iid, '+1/+1', 1, { effect: true }); },
  ingress: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; pumpBy(c, 1, 0); unblockable(c); }),
  wintersChill: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c || c.zone !== 'battlefield') return; if (G.autoPay(JSON.parse(JSON.stringify(o)), '{2}')) { G.autoPay(o, '{2}'); return; } G.move(o, iid, c.commander ? 'command' : 'graveyard'); G.log(g, `Winter's Chill: ${c.name} was destroyed.`); }); },
  tragic: (g, picks) => { if (picks[0] && g.cards[picks[0]]) return void G.move(g, picks[0], 'graveyard'); const l = permanents(g).filter(G.isLand).sort((a, b) => (b.tapped ? 1 : 0) - (a.tapped ? 1 : 0))[0]; if (l) G.move(g, l.iid, 'hand'); },
  filchedFalcon: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.counter(g, iid, '+1/+1', 4, { effect: true }); c.becomes = { pt: '0/0', types: ['bird'], kw: ['flying'], forever: true }; }),
  kahoExile: (g, picks, ctx, spec) => { picks.forEach(iid => { if (!g.cards[iid]) return; G.move(g, iid, 'exile'); g.cards[iid].exiledWith = spec.onto; }); G.shuffle(g); },
  castFreeExiled: (g, picks, ctx) => picks.forEach(iid => { const c = g.cards[iid]; if (c) castFree(g, c, ctx, defOfCtx(ctx)); }),
  callToHeel: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const t = pickT(g, ctx, spec); const c = t.cards[iid]; if (!c) return; G.move(t, iid, c.commander ? 'command' : 'hand'); G.drawCards(t, 1, isOpps(gameOf(g, ctx) || g, t)); }); },
  currencySwap: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const me = g.cards[spec.onto]; if (!picks[0] || !o || !me || me.zone !== 'battlefield') return; gainControl(o, picks[0], g, defOf); gainControl(g, me.iid, o, defOf); },
  finesseAura: (g, picks, ctx) => { const a = g.cards[picks[0]]; if (!a) return; const b = attachBonus(oracleText(a, defOfCtx(ctx))); const harmful = b.cantAttack || b.cantBlock || b.loseAll || b.pow < 0 || b.noAbilities; const o = otherOf(g, ctx); const t = harmful && o && o.zones ? o : g; return youPick(g, ctx, { side: t === g ? undefined : 'theirs', ids: creatures(t, c => c.iid !== a.attachedTo).map(c => c.iid), fn: 'finesseHost', onto: a.iid, worst: false, title: `Attach ${a.name} to which creature?` }); },
  finesseHost: (g, picks, ctx, spec) => { const a = g.cards[spec.onto]; if (a && picks[0]) a.attachedTo = picks[0]; },
  exileThese: (g, picks) => picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'exile'); }),
  becomesPT: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = pickT(g, ctx, spec).cards[iid]; if (c) c.becomes = { pt: spec.pt, types: spec.types || [], kw: spec.kw || [], turn: g.turn }; }); }, // (turn: until that table's next turn)
  discoverImpossible: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const c = g.cards[picks[0]]; (spec.ids || []).filter(iid => iid !== picks[0]).forEach(iid => { const L = g.zones.library; const i = L.indexOf(iid); if (i >= 0) { L.splice(i, 1); L.push(iid); } }); if (!c) return; if (/\binstant\b/i.test(front(c.typeLine || '')) && cmcOfInst(c, defOf) <= 2) castFree(g, c, ctx, defOf); else G.move(g, c.iid, 'hand'); },
  wanderwine: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); let n = 0; picks.forEach(iid => { const t = pickT(g, ctx, spec); const c = t.cards[iid]; if (!c) return; G.move(t, iid, c.commander ? 'command' : 'hand'); n++; }); if (n && creatures(g, c => isA(c, 'merfolk')).length) for (let i = 0; i < n; i++) runEffect(g, 'create a 1/1 white and blue Merfolk creature token', ctx); },
  portalBounce: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; lastTables.concat([g]).filter(t => t && t.zones).forEach(t => permanents(t).filter(a => a.attachedTo === iid && isA(a, 'aura')).forEach(a => G.move(t, a.iid, 'hand'))); G.move(g, iid, c.commander ? 'command' : 'hand'); }),
  stun2: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const t = pickT(g, ctx, spec); const c = t.cards[iid]; if (!c) return; c.tapped = true; G.counter(t, iid, 'stun', 2, { effect: true }); }); },
  landSwapMine: (g, picks, ctx) => { const o = otherOf(g, ctx); if (!picks[0] || !o || !o.zones) return; return youPick(g, ctx, { side: 'theirs', ids: permanents(o).filter(G.isLand).map(c => c.iid), fn: 'landSwapTheirs', onto: picks[0], title: 'Exchange it for which of their lands?' }); },
  landSwapTheirs: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); if (!picks[0] || !o || !g.cards[spec.onto]) return; gainControl(o, picks[0], g, defOf); gainControl(g, spec.onto, o, defOf); },
  shrinkPow: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = pickT(g, ctx, spec).cards[iid]; if (c) pumpBy(c, -spec.n, 0); }); },
  tapGoad: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; c.tapped = true; goad(o, c); }); },
  chisei: (g, picks, ctx, spec) => { const c = g.cards[picks[0]]; if (c && c.counters) { const k = Object.keys(c.counters).find(x => c.counters[x] > 0); if (k) { c.counters[k]--; return; } } const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') G.move(g, me.iid, me.commander ? 'command' : 'graveyard'); },
  glacialGrasp: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const t = pickT(g, ctx, spec); const c = t.cards[iid]; if (!c) return; c.tapped = true; c.skipUntap = true; G.mill(t, 2); }); },
  goadIt: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) goad(o, c); }); },
  tradewindsMine: (g, picks, ctx) => { PICKED.bounceOwn(g, picks); const o = otherOf(g, ctx); if (!o || !o.zones) return; return youPick(g, ctx, { side: 'theirs', ids: permanents(o).map(c => c.iid), fn: 'bounceTheirs', title: "Return which permanent you don't control?" }); },
  bounceTheirs: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) G.move(o, iid, c.commander ? 'command' : 'hand'); }); },
  shrinkLong: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = pickT(g, ctx, spec).cards[iid]; if (c) { pumpBy(c, -spec.n, 0); c.jaceShrink = { turn: g.turn, n: spec.n }; } }); },
  animate0: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; c.becomes = { pt: '0/0', types: [], kw: [], forever: true }; G.counter(g, iid, '+1/+1', 4, { effect: true }); }),
  counterFrom: (g, picks, ctx) => { const c = g.cards[picks[0]]; const o = otherOf(g, ctx); if (!c || !o || !o.zones) return; const k = Object.keys(c.counters || {}).find(x => c.counters[x] > 0); if (!k) return; return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(x => x.iid), fn: 'counterOnto', onto: c.iid, kind: k, title: `Move a ${k} counter onto which of their creatures?` }); },
  counterOnto: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const from = g.cards[spec.onto]; const to = o && o.cards[picks[0]]; if (!from || !to || !((from.counters || {})[spec.kind] > 0)) return; from.counters[spec.kind]--; G.counter(o, to.iid, spec.kind, 1, { effect: true }); },
  handRestBottom: (g, picks, ctx, spec) => { picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'hand'); }); (spec.rest || spec.ids || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library').forEach(iid => { const L = g.zones.library; const i = L.indexOf(iid); if (i >= 0) { L.splice(i, 1); L.push(iid); } }); },
  tritonTactics: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; pumpBy(c, 0, 3); c.tapped = false; c.tappedFor = null; }),
  moveCounters: (g, picks, ctx, spec) => { const from = g.cards[spec.onto]; const to = g.cards[picks[0]]; if (!from || !to) return; const n = Math.min(spec.n, (from.counters || {})['+1/+1'] || 0); if (!n) return; from.counters['+1/+1'] -= n; G.counter(g, to.iid, '+1/+1', n, { effect: true }); },
  freeze: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = pickT(g, ctx, spec).cards[iid]; if (c) { c.tapped = true; c.skipUntap = true; } }); },
  holdTapped: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; c.tapped = true; c.frozenBy = { who: roleOf(g), iid: spec.onto }; }); if (spec.whileTapped && g.cards[spec.onto]) g.cards[spec.onto].noUntap = true; },
  tapForUnblock: (g, picks, ctx, spec) => { const c = g.cards[picks[0]]; const me = g.cards[spec.onto]; if (!c || !me) return; c.tapped = true; unblockable(me); },
  lure: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), MUST_ATTACK])] }; }); },
  staffAnimate: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; c.becomes = { pt: '4/4', types: [], kw: [], forever: true, staffBy: spec.onto }; }); if (me && picks.length) me.noUntap = true; },
  voyage: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; const mv = cmcOfInst(c, defOf); G.move(o, iid, c.commander ? 'command' : 'hand'); if (mv <= 2) runEffect(g, 'scry 2', ctx); }); },
  writeIntoBeing: (g, picks) => { const iid = picks[0]; if (!iid) return; const L = g.zones.library; const i = L.indexOf(iid); if (i < 0) return; L.splice(i, 1); L.unshift(iid); manifestFrom(g, g); },
  detain: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), "can't attack", "can't block"])] }; }); },
  spawnMine: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = g.cards[picks[0]]; if (!c || !o || !o.zones) return; const p = stats(c, factsOf(c, defOf)).pow; return youPick(g, ctx, { side: 'theirs', ids: creatures(o, x => !x.commander && stats(x, factsOf(x, defOf)).pow <= p).map(x => x.iid), min: 0, fn: 'landSwapTheirs', onto: c.iid, title: `Exchange ${c.name} for which of their creatures?` }); },
  copyTillEnd: (g, picks, ctx, spec) => { PICKED.copyOnto(g, picks, ctx, spec); const me = g.cards[spec.onto]; if (me && picks.length) me.copyTillTurn = g.turn; },
  steal: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { if (o && o.cards[iid]) gainControl(o, iid, g, defOfCtx(ctx)); }); },
  retrofit: (g, picks, ctx, spec) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.becomes = { pt: spec.pt || '4/4', types: [], kw: [], forever: true, retroBy: spec.onto }; }),
  secondFromTop: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; if (c.commander || c.token) return G.move(o, iid, c.commander ? 'command' : 'graveyard'); G.move(o, iid, 'library'); const L = o.zones.library; const i = L.indexOf(iid); if (i >= 0) { L.splice(i, 1); L.splice(Math.min(1, L.length), 0, iid); } }); },
  graveToTop: (g, picks) => picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'library'); }),
  vortexBounce: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) G.move(o, iid, c.commander ? 'command' : spec.kicked ? 'library' : 'hand', spec.kicked ? { bottom: true } : undefined); }); },
  brinkCopy: (g, picks, ctx) => { const defOf = defOfCtx(ctx); const c = g.cards[picks[0]]; if (!c) return; const cost = (factsOf(c, defOf) || {}).manaCost || ''; if (cost && !G.autoPay(JSON.parse(JSON.stringify(g)), cost)) return G.log(g, `Back from the Brink: can't pay for ${c.name}.`); if (cost) G.autoPay(g, cost); G.move(g, c.iid, 'exile'); G.createToken(g, { id: c.id, name: c.name, typeLine: c.typeLine }, { quiet: true }); G.log(g, `Back from the Brink: a token copy of ${c.name}.`); },
  stun1: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; c.tapped = true; G.counter(o, iid, 'stun', 1, { effect: true }); }); },
  copyMineTillEnd: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const pick = o && o.cards[picks[0]]; if (!pick) return; return youPick(g, ctx, { ids: creatures(g).map(c => c.iid), fn: 'copyTheirsOnto', onto: pick.iid, title: `Which of your creatures becomes a copy of ${pick.name} this turn?` }); },
  copyTheirsOnto: (g, picks, ctx, spec) => { const me = g.cards[picks[0]]; if (!me) return; PICKED.copyOnto(g, [spec.onto], ctx, { onto: me.iid, side: 'theirs' }); me.copyTillTurn = g.turn; },
  skipUntapOnly: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) c.skipUntap = true; }); },
  reincarnate: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; G.move(o, c.iid, c.commander ? 'command' : 'exile'); const i = o.zones.library.findIndex(iid => G.isCreature(o.cards[iid])); if (i >= 0) G.move(o, o.zones.library[i], 'battlefield', { put: true }); G.shuffle(o); },
  aerial: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; pumpBy(c, 1, 1); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'flying'])] }; }),
  zulaport: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const t = pickT(g, ctx, spec); const c = t.cards[iid]; if (!c) return; pumpBy(c, -2, 0); G.mill(t, 2); }); },
  role: (g, picks, ctx, spec) => picks.forEach(iid => { const c = g.cards[iid]; if (c) makeRole(g, spec.kind, c); }),
  sweepAway: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) G.move(o, iid, c.commander ? 'command' : c.attacking && !c.token ? 'library' : 'hand'); }); },
  flickerNow: (g, picks) => picks.forEach(iid => { if (!g.cards[iid]) return; G.move(g, iid, 'exile'); G.move(g, iid, 'battlefield', { put: true }); }),
  kenku: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.counter(g, iid, '+1/+1', 3, { effect: true }); c.becomes = { pt: '0/0', types: ['homunculus'], kw: ['flying'], forever: true }; }),
  hubris: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const t = pickT(g, ctx, spec); const c = t.cards[iid]; if (!c) return; [g, o].filter(x => x && x.zones).forEach(x => permanents(x).filter(a => a.attachedTo === iid && isA(a, 'aura')).forEach(a => G.move(x, a.iid, 'hand'))); G.move(t, iid, c.commander ? 'command' : 'hand'); }); },
  withdraw: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach((iid, i) => { const c = o && o.cards[iid]; if (!c) return; if (i > 0 && G.autoPay(JSON.parse(JSON.stringify(o)), '{1}')) { G.autoPay(o, '{1}'); return; } G.move(o, iid, c.commander ? 'command' : 'hand'); }); },
  frog: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = pickT(g, ctx, spec).cards[iid]; if (c) c.becomes = { pt: '1/1', types: ['frog'], kw: [], turn: g.turn }; }); },
  // ---- batch 1-6 picks, now asked (batch 6) ----
  stealHeld: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { if (!o || !o.cards[iid]) return; const got = gainControl(o, iid, g, defOfCtx(ctx)); if (got) got.heldBy = spec.onto; }); },
  bergStrider: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; c.tapped = true; if (spec.snow) c.skipUntap = true; }); },
  swapMine: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = g.cards[picks[0]]; if (!c || !o || !o.zones) return; const kinds = (spec.kinds || []).filter(k => isA(c, k)); return youPick(g, ctx, { side: 'theirs', ids: permanents(o).filter(x => kinds.some(k => isA(x, k)) && !x.commander).map(x => x.iid), min: 0, fn: 'landSwapTheirs', onto: c.iid, title: `Exchange ${c.name} for which of theirs?` }); },
  handRestGrave: (g, picks, ctx, spec) => { picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'hand'); }); (spec.rest || spec.ids || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library').forEach(iid => G.move(g, iid, 'graveyard')); },
  blueDragon: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach((iid, i) => { const c = pickT(g, ctx, spec).cards[iid]; if (!c) return; const n = 3 - i; pumpBy(c, -n, 0); c.jaceShrink = { turn: g.turn, n }; }); },
  wickedSlumber: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const t = pickT(g, ctx, spec); const c = t.cards[iid]; if (!c) return; c.tapped = true; G.counter(t, iid, 'stun', picks.length === 1 ? 2 : 1, { effect: true }); }); },
  shuffleIn: (g, picks) => { picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'library'); }); G.shuffle(g); },
  unblock: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) unblockable(c); }),
  microsize: (g, picks, ctx) => { const defOf = defOfCtx(ctx); picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; const st = stats(c, factsOf(c, defOf)); unblockable(c); pumpBy(c, 1 - st.pow, 1 - st.tou); }); },
  blinkNow: (g, picks, ctx, spec) => picks.forEach(iid => { if (!g.cards[iid]) return; G.move(g, iid, 'exile'); G.move(g, iid, 'battlefield', { put: true }); if (spec.counter) G.counter(g, iid, '+1/+1', 1, { effect: true }); }),
  stealthMission: (g, picks, ctx, spec) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.counter(g, iid, '+1/+1', spec.n || 1, { effect: true }); unblockable(c); }),
  shackle: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; if (c.tapped) G.counter(o, iid, 'stun', 1, { effect: true }); else c.tapped = true; }); },
  stealTapped: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const me = g.cards[spec.onto]; picks.forEach(iid => { if (!o || !o.cards[iid] || !me) return; const got = gainControl(o, iid, g, defOfCtx(ctx)); if (got) { got.heldBy = me.iid; got.tappedHold = true; me.noUntap = true; } }); },
  exileFromTheirLibrary: (g, picks, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; picks.forEach(iid => { const c = o.cards[iid]; if (!c) return; G.move(o, iid, 'exile'); G.log(g, `${nameOfSrc(ctx)}: exiled ${c.name}.`); }); G.shuffle(o); },
  timeShift: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = pickT(g, ctx, spec).cards[iid]; if (c && c.counters) c.counters.time = Math.max(0, (c.counters.time || 0) + spec.n); }); },
  tapForUnblockAll: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; if (!me || picks.length < (spec.min || 1)) return; picks.forEach(iid => { if (g.cards[iid]) g.cards[iid].tapped = true; }); unblockable(me); },
  bounceForUnblock: (g, picks, ctx, spec) => { const c = g.cards[picks[0]]; const me = g.cards[spec.onto]; if (!c || !me) return; G.move(g, c.iid, c.commander ? 'command' : 'hand'); unblockable(me); },
  stealFromLibrary: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; picks.forEach(iid => { const c = o.cards[iid]; if (!c) return; const mine = takeCard(o, iid, g, 'exile', { quiet: true, defOf }); if (mine) G.move(g, mine.iid, 'battlefield', { put: true }); G.log(g, `${nameOfSrc(ctx)}: took ${c.name} from the opponent's library.`); }); G.shuffle(o); },
  phaseOutTheirs: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) { c.phasedOut = true; delete c.attacking; } }); },
  persuasion: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); ctx.chosenCard = pickT(g, ctx, spec).cards[picks[0]] || null; const r = rollDice(g, 1, 20, nameOfSrc(ctx), ctx)[0]; ctx.roll = r; rollTable(g, r, ctx); },
  playRestBottom: (g, picks, ctx, spec) => { picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'battlefield', { put: true }); }); (spec.rest || spec.ids || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library').forEach(iid => { const L = g.zones.library; const i = L.indexOf(iid); if (i >= 0) { L.splice(i, 1); L.push(iid); } }); },
  turbulentTargets: (g, picks, ctx) => { if (!picks.length) return; return youPick(g, ctx, { from: 'hand', ids: g.zones.hand.slice(), min: picks.length, max: picks.length, fn: 'turbulentDiscard', targets: picks, worst: true, title: `Discard ${picks.length} (one per permanent returned)` }); },
  turbulentDiscard: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'graveyard'); }); (spec.targets || []).slice(0, picks.length).forEach(iid => { const c = o && o.cards[iid]; if (c && c.zone === 'battlefield') G.move(o, iid, c.commander ? 'command' : 'hand'); }); },
  toGraveyard: (g, picks) => picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'graveyard'); }),
  latNam: (g, picks, ctx) => { const iid = picks[0]; if (!iid || !g.cards[iid]) return; G.move(g, iid, 'library'); G.shuffle(g); runEffect(g, 'you draw a card next upkeep', ctx); runEffect(g, 'you draw a card next upkeep', ctx); },
  recruitDiscard: (g, picks, ctx) => { const c = g.cards[picks[0]]; if (!c) return; const nonland = !G.isLand(c); G.move(g, c.iid, 'graveyard'); if (nonland) runEffect(g, 'create a 1/1 white Human Soldier creature token', ctx); },
  // ---- (batch 5) ----
  toHand: (g, picks) => picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'hand'); }),
  tutorHand: (g, picks) => { picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'hand'); }); G.shuffle(g); },
  parallelPile: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; picks.forEach(iid => { if (!g.cards[iid]) return; G.move(g, iid, 'exile'); g.cards[iid].exiledWith = spec.onto; }); if (me) me.pile = picks.slice().sort(() => G.random() - 0.5); G.shuffle(g); },
  tapOrUntap: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (c) { c.tapped = true; return; } const kind = spec.kind; const fits = x => x.iid !== spec.onto && (kind === 'nonland permanent' ? !G.isLand(x) : kind === 'creature' ? G.isCreature(x) : G.isCreature(x) || isA(x, 'artifact')); return youPick(g, ctx, { ids: permanents(g).filter(x => fits(x) && x.tapped).map(x => x.iid), min: 0, fn: 'untapMine', title: 'Untap which of yours instead?' }); },
  untapMine: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) { c.tapped = false; c.tappedFor = null; } }),
  momentHand: (g, picks, ctx, spec) => { const k = picks[0]; if (k && g.cards[k]) G.move(g, k, 'hand'); const rest = (spec.ids || []).filter(x => x !== k && g.cards[x] && g.cards[x].zone === 'library'); if (rest.length > 1) return youPick(g, ctx, { from: 'library', ids: rest, fn: 'momentGrave', worst: true, title: 'Put which into your graveyard? (the other goes under)' }); rest.forEach(iid => { const L = g.zones.library; const i = L.indexOf(iid); if (i >= 0) { L.splice(i, 1); L.push(iid); } }); },
  momentGrave: (g, picks, ctx, spec) => { picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'graveyard'); }); (spec.ids || []).filter(x => !picks.includes(x) && g.cards[x] && g.cards[x].zone === 'library').forEach(iid => { const L = g.zones.library; const i = L.indexOf(iid); if (i >= 0) { L.splice(i, 1); L.push(iid); } }); },
  robot: (g, picks) => picks.forEach(iid => { const a = g.cards[iid]; if (!a) return; G.counter(g, iid, '+1/+1', 3, { effect: true }); if (!G.isCreature(a)) a.becomes = { pt: '0/0', types: ['robot'], kw: [], forever: true }; }),
  desculpt: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; const atk = !!c.attacking; G.move(o, c.iid, c.commander ? 'command' : 'hand'); if (atk) G.createToken(g, { custom: true, name: 'Drone', typeLine: 'Token Artifact Creature — Drone', pt: '1/1', text: 'Flying\nThis token can block only creatures with flying.' }, { quiet: true }); },
  blinkLandsTapped: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.move(g, iid, 'exile'); G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; }),
  donate: (g, picks, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; picks.forEach(iid => { if (g.cards[iid]) gainControl(g, iid, o, defOfCtx(ctx)); }); },
  icewrought: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c || !G.autoPay(JSON.parse(JSON.stringify(g)), '{1}{U}')) return; G.autoPay(g, '{1}{U}'); c.tapped = true; const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') pumpBy(me, 2, 1); G.log(g, `${nameOfSrc(ctx)}: paid {1}{U} and tapped ${c.name}.`); },
  waspSting: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; c.tapped = true; if (spec.onto) c.mutedBy = { who: roleOf(g), iid: spec.onto }; },
  castTheirs: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.cards[picks[0]]; if (c) castFree(g, takeCard(o, c.iid, g, 'graveyard', { quiet: true, defOf }), ctx, defOf); if (o && o.zones) G.shuffle(o); },
  simicSteal: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const me = g.cards[spec.onto]; const c = o && o.cards[picks[0]]; if (!c || !me) return; const n = (me.counters || {})['+1/+1'] || 0; me.counters = { ...(me.counters || {}), '+1/+1': Math.max(0, n - Math.max(1, stats(c, factsOf(c, defOf)).pow)) }; gainControl(o, c.iid, g, defOf); },
  // ---- (batch 4) ----
  fleetingMine: (g, picks, ctx) => { const me = g.cards[picks[0]]; const o = otherOf(g, ctx); if (!me || !o || !o.zones) return; return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), min: 0, fn: 'fleetingCopy', onto: me.iid, title: `${me.name} becomes a copy of which creature this turn?` }); },
  fleetingCopy: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; if (!me || !picks.length) return; PICKED.copyOnto(g, picks, ctx, spec); if (me.original) me.copyUntil = g.turn; },
  mindlink: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const me = g.cards[spec.onto]; const c = g.cards[picks[0]]; if (!me || !c) return; me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.typeLine = `${front(c.typeLine)} Vehicle Artifact`; if (me.bot) me.bot = facts(defOf(c.id) || { typeLine: me.typeLine }); me.copyUntil = g.turn; me.becomes = { pt: '4/3', types: ['vehicle', 'artifact'], kw: ['flying'], turn: g.turn }; },
  graveShuffle: (g, picks) => { picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'graveyard'); }); G.shuffle(g); },
  haukenExile: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; const w = picks[0]; if (w && g.cards[w]) { G.move(g, w, 'exile'); if (me) g.cards[w].exiledWith = me.iid; } if (!me || me.zone !== 'battlefield' || me.flipped) return; if (!G.autoPay(JSON.parse(JSON.stringify(g)), '{4}{U}{U}')) return; G.autoPay(g, '{4}{U}{U}'); transformNow(g, me, defOfCtx(ctx)); g.zones.exile.map(iid => g.cards[iid]).filter(c => c.exiledWith === me.iid).forEach(c => { c.playable = { forever: true, free: true }; }); },
  airbend: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; G.move(o, iid, 'exile'); if (!c.token) c.playable = { forever: true }; }); },
  zhalfir: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; c.phasedOut = true; delete c.attacking; c.heldBy = { who: roleOf(g), iid: spec.onto }; G.log(g, `${nameOfSrc(ctx)}: ${c.name} phased out.`); },
  protEachColor: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'protection from each color'])] }; }),
  tutorPlay: (g, picks) => { picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'battlefield', { put: true }); }); G.shuffle(g); },
  turnUpPick: (g, picks, ctx) => picks.forEach(iid => { const c = g.cards[iid]; if (c) turnUp(gameOf(g, ctx) || g, g, c, defOfCtx(ctx), ctx); }),
  becomesIsland: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) c.extraTypes = [...new Set([...(c.extraTypes || []), 'island'])]; }); },
  artifactOrDraw: (g, picks, ctx) => { if (picks[0] && g.cards[picks[0]]) return void G.move(g, picks[0], 'hand'); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); },
  loseAllTurn: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) c.becomes = { pt: null, types: [], kw: [], loseAll: true, turn: o.turn }; }); },
  keepDiscardRest: (g, picks) => { g.zones.hand.filter(iid => !picks.includes(iid)).forEach(iid => G.move(g, iid, 'graveyard')); },
  anonymous: (g, picks) => { const c = g.cards[picks[0]]; if (c) G.move(g, c.iid, 'library'); for (let i = 0; i < 3; i++) { const x = manifestFrom(g, g); if (x) { x.tapped = true; x.extraKw = [...new Set([...(x.extraKw || []), 'ward'])]; } } },
  telepath: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; (spec.rest || []).filter(iid => !picks.includes(iid) && o.cards[iid] && o.cards[iid].zone === 'library').forEach(iid => G.move(o, iid, 'graveyard')); picks.forEach(iid => { if (!o.cards[iid]) return; const mine = takeCard(o, iid, g, 'exile', { quiet: true, defOf }); if (mine) { mine.castAftermath = true; castFree(g, mine, ctx, defOf); } }); },
  fetchToHand: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; const fromLib = c.zone === 'library'; G.move(g, iid, 'hand'); if (fromLib) G.shuffle(g); }),
  thaumaturge: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const me = g.cards[spec.onto]; if (!me) return; const c = pickT(g, ctx, spec).cards[picks[0]]; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { ids: creatures(g, x => x !== me).map(x => x.iid), min: 0, fn: 'thaumaturge', onto: me.iid, title: `${me.name} becomes a copy of which of your creatures?` }); return; } const keep = oracleLines(me, defOf).filter(l => /^whenever an enchantment you control enters/i.test(l)); me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.typeLine = front(c.typeLine); if (me.bot) me.bot = facts(defOf(c.id) || { typeLine: me.typeLine }); if (keep.length) me.keepLines = keep; },
  journeyDiscard: (g, picks, ctx, spec) => { const w = picks[0]; if (!w || !g.cards[w]) return; G.move(g, w, 'graveyard'); const me = g.cards[spec.onto] || ctx.self; if (me) me.boughtBack = true; },
  alora: (g, picks, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; unblockable(c); if (game) atNextEnd(game, g, { bounce: c.iid }); }); },
  // ---- (batch 3) ----
  spellbook: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; const me = g.cards[spec.onto]; if (!me) return; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { from: 'graveyard', ids: g.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || ''))), min: 0, fn: 'spellbook', onto: me.iid, title: 'Exile which instant or sorcery from your graveyard?' }); return; } G.move(t, c.iid, 'exile'); c.exiledWith = me.iid; g.spellbookLast = { t: t === g ? 'mine' : 'theirs', iid: c.iid }; return runEffect(g, 'roll a d20', Object.assign({}, ctx, { self: me })); },
  graveOkPick: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; c.graveOkTurn = g.turn; if (!isA(c, 'artifact')) c.castAftermath = true; }),
  cloneName: (g, picks) => { const c = g.cards[picks[0]]; if (c) g.cloneName = { turn: g.turn, name: c.name }; },
  releaseWind: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.move(g, iid, 'exile'); c.playable = { forever: true, free: true }; }),
  pucaMine: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = g.cards[picks[0]]; if (!c || !o || !o.zones) return; const mv = cmcOfInst(c, defOf); return youPick(g, ctx, { side: 'theirs', ids: permanents(o).filter(x => !G.isLand(x) && !x.commander && cmcOfInst(x, defOf) <= mv).map(x => x.iid), min: 0, fn: 'landSwapTheirs', onto: c.iid, title: `Exchange ${c.name} for which (mana value ${mv} or less)?` }); },
  castGraveFree: (g, picks, ctx) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; if (!isA(c, 'artifact')) c.castAftermath = true; castFree(g, c, ctx, defOfCtx(ctx)); }),
  plusOne: (g, picks) => picks.forEach(iid => { if (g.cards[iid]) G.counter(g, iid, '+1/+1', 1, { effect: true }); }),
  collectEvidence: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); let need = spec.need || 0; picks.forEach(iid => { const c = g.cards[iid]; if (!c || c.zone !== 'graveyard') return; need -= cmcOfInst(c, defOf); G.move(g, iid, 'exile'); }); g.zones.graveyard.map(iid => g.cards[iid]).filter(c => cmcOfInst(c, defOf) > 0).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)).forEach(c => { if (need <= 0) return; need -= cmcOfInst(c, defOf); G.move(g, c.iid, 'exile'); }); if (need <= 0) permanents(g).filter(w => oracleLines(w, defOf).some(l => NEAR.SURVEILLANCE.test(l))).forEach(() => G.createToken(g, { custom: true, name: 'Thopter', typeLine: 'Token Artifact Creature — Thopter', pt: '1/1', text: 'Flying' }, { quiet: true })); }, // (Surveillance Monitor)
  energyTap: (g, picks, ctx) => { const c = g.cards[picks[0]]; if (!c) return; c.tapped = true; g.mana = g.mana || {}; g.mana.C = (g.mana.C || 0) + cmcOfInst(c, defOfCtx(ctx)); },
  crashingWave: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); if (!o || !o.zones) return; picks.forEach(iid => { if (o.cards[iid]) o.cards[iid].tapped = true; }); const tapped = creatures(o, c => c.tapped).sort((a, b) => worthOf(b, defOf) - worthOf(a, defOf)); for (let i = 0; i < 3 && tapped.length; i++) G.counter(o, tapped[i % tapped.length].iid, 'stun', 1); },
  explore: (g, picks, ctx) => { const c = g.cards[picks[0]]; if (c) return runEffect(g, 'it explores', Object.assign({}, ctx, { self: c })); },
  connive: (g, picks, ctx) => { const c = g.cards[picks[0]]; if (c) return runEffect(g, 'this creature connives', Object.assign({}, ctx, { self: c })); },
  castTheirGrave: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.cards[picks[0]]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf }); if (!mine) return; mine.castAftermath = true; castFree(g, mine, ctx, defOf); },
  wallHits: (g, picks, ctx) => { const defOf = defOfCtx(ctx); picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; const x = stats(c, factsOf(c, defOf)); pumpBy(c, x.tou - x.pow, 0); }); },
  playFromHand: (g, picks) => picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'battlefield', { put: true }); }),
  quistis: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { from: 'graveyard', ids: g.zones.graveyard.filter(iid => /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || ''))), min: 0, fn: 'quistis', title: 'Cast which instant or sorcery from your graveyard this turn?' }); return; } if (t === g) { c.graveOkTurn = g.turn; c.castAftermath = true; return; } const mine = takeCard(t, c.iid, g, 'exile', { quiet: true, defOf }); if (!mine) return; mine.playable = { turn: g.turn, anyMana: true }; mine.castAftermath = true; },
  cliqueBottom: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; G.move(o, c.iid, 'library', { bottom: true }); G.drawCards(o, 1, o !== (gameOf(g, ctx) || {})); },
  plotFree: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.move(g, iid, 'exile'); c.playable = { forever: true, free: true }; }),
  icyBlast: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; c.tapped = true; if (spec.fer) c.skipUntap = true; }); },
  fadingHope: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; const small = cmcOfInst(c, defOfCtx(ctx)) <= 3; G.move(o, c.iid, c.commander ? 'command' : 'hand'); if (small) return runEffect(g, 'scry 1', ctx); },
  bounceWorth: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); let left = spec.total || 0; picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; const k = cmcOfInst(c, defOf); if (k > left) return; left -= k; G.move(o, iid, c.commander ? 'command' : 'hand'); }); },
  drowner: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; G.move(o, c.iid, c.commander ? 'command' : 'library'); G.shuffle(o); const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') { G.move(g, me.iid, 'library'); G.shuffle(g); } },
  // ---- (batch 2) ----
  mirrorform: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const t = pickT(g, ctx, spec).cards[picks[0]]; if (!t) { if (spec.side === 'theirs') return youPick(g, ctx, { ids: creatures(g).map(c => c.iid), min: 0, fn: 'mirrorform', title: 'Your creatures become copies of which of yours?' }); return; } creatures(g, c => c !== t).forEach(c => { c.original = c.original || { id: c.id, name: c.name, typeLine: c.typeLine, bot: c.bot, copiedName: null }; c.id = t.id; c.typeLine = front(t.typeLine); if (c.bot) c.bot = facts(defOf(t.id) || { typeLine: c.typeLine }); }); },
  heroCopy: (g, picks) => { const c = g.cards[picks[0]]; const tok = c && G.copyAsToken(g, c.iid); if (tok) { tok.typeLine = String(tok.typeLine || '').replace(/^legendary /i, ''); tok.becomes = { pt: '4/4', types: ['hero'], kw: [], forever: true }; } },
  cowardCopy: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; const tok = G.createToken(g, { id: c.id, name: c.name, typeLine: front(c.typeLine).replace(/^legendary /i, '') }, { quiet: true }); if (tok) tok.becomes = { pt: '2/2', types: ['coward'], kw: [], forever: true }; },
  tyLee: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (c && spec.onto) c.frozenBy = spec.onto; },
  arcumSac: (g, picks, ctx) => { const sac = g.cards[picks[0]]; if (!sac) return; G.move(g, sac.iid, sac.commander ? 'command' : 'graveyard'); return youPick(g, ctx, { from: 'library', ids: g.zones.library.filter(i => isA(g.cards[i], 'artifact') && !G.isCreature(g.cards[i])), min: 0, fn: 'tutorPlay', title: 'Put which noncreature artifact onto the battlefield?' }); },
  twist: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.cards[picks[0]]; if (!c) return; const x = stats(c, factsOf(c, defOf)); pumpBy(c, x.tou - x.pow, x.pow - x.tou); },
  heresySteal: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; const got = gainControl(o, c.iid, g, defOfCtx(ctx)); if (got) got.heresyBy = spec.onto; },
  loyalInventor: (g, picks) => { const iid = picks[0]; G.shuffle(g); if (!iid || !g.cards[iid]) return; if (creatures(g).some(c => isA(c, 'assassin'))) G.move(g, iid, 'hand'); else { const k = g.zones.library.indexOf(iid); if (k >= 0) { g.zones.library.splice(k, 1); g.zones.library.unshift(iid); } } },
  attachTo: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; const c = g.cards[picks[0]]; if (me && c && me.zone === 'battlefield') G.attach(g, me.iid, c.iid, attachBonus(oracleText(me, defOfCtx(ctx)))); },
  exileTheirsPlayable: (g, picks, ctx) => { const o = otherOf(g, ctx); if (!o || !o.zones) return; picks.forEach(iid => { if (!o.cards[iid]) return; const c = takeCard(o, iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (c) c.playable = { turn: g.turn }; }); G.shuffle(o); },
  sirensRuse: (g, picks, ctx) => { const c = g.cards[picks[0]]; if (!c) return; G.move(g, c.iid, 'exile'); G.move(g, c.iid, 'battlefield', { put: true }); if (isA(c, 'pirate')) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); },
  plain22: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (c) c.becomes = { pt: '2/2', types: [], kw: [], loseAll: true, turn: o.turn }; },
  consumingKeep: (g, picks, ctx) => { const o = otherOf(g, ctx); permanents(g).filter(c => !G.isLand(c) && !picks.includes(c.iid)).forEach(c => G.move(g, c.iid, c.commander ? 'command' : 'hand')); if (o && o.zones && o.zones.hand.length > g.zones.hand.length) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); },
  larcenist: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const me = g.cards[spec.onto]; const c = o && o.cards[picks[0]]; if (!c || !me) return; G.move(o, c.iid, 'exile'); if (!c.token) { c.exiledWith = me.iid; c.returnWhenGone = true; } artifactTokens(o, me, 1, 'treasure'); },
  topFromHand: (g, picks) => picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'library'); }),
  serumSnare: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; const small = cmcOfInst(c, defOfCtx(ctx)) <= 3; G.move(o, c.iid, c.commander ? 'command' : 'hand'); if (small) return runEffect(g, 'proliferate', ctx); },
  allCopy: (g, picks, ctx) => { const defOf = defOfCtx(ctx); const t = g.cards[picks[0]]; if (!t) return; creatures(g, c => c !== t).forEach(c => { c.original = c.original || { id: c.id, name: c.name, typeLine: c.typeLine, bot: c.bot, copiedName: null }; c.id = t.id; c.typeLine = front(t.typeLine); if (c.bot) c.bot = facts(defOf(t.id) || { typeLine: c.typeLine }); c.copyUntil = g.turn; }); },
  goldberry: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; const to = g.cards[picks[0]]; if (!me || !to) return; const ks = Object.keys(me.counters || {}).filter(k => me.counters[k] > 0); if (!ks.length) return; ks.forEach(k => { G.counter(g, to.iid, k, me.counters[k], { effect: true }); me.counters[k] = 0; }); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); },
  // ---- (batch 1) ----
  splashPortal: (g, picks, ctx) => { const c = g.cards[picks[0]]; if (!c) return; G.move(g, c.iid, 'exile'); G.move(g, c.iid, 'battlefield', { put: true }); if (['bird', 'frog', 'otter', 'rat'].some(k => isA(c, k))) G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); },
  court: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { ids: permanents(g).filter(x => x.iid !== spec.onto && (isA(x, 'artifact') || isA(x, 'enchantment')) && !G.isAura(x)).map(x => x.iid), min: 0, fn: 'court', title: 'Copy which of your artifacts or enchantments?' }); return; } if (t === g) G.copyAsToken(g, c.iid); else G.createToken(g, { id: c.id, name: c.name, typeLine: front(c.typeLine) }, { quiet: true }); },
  transmuteSac: (g, picks, ctx) => { const defOf = defOfCtx(ctx); const sac = g.cards[picks[0]]; if (!sac) return; const k = cmcOfInst(sac, defOf); G.move(g, sac.iid, sac.commander ? 'command' : 'graveyard'); const free = permanents(g).filter(c => G.isLand(c) && !c.tapped).length; return youPick(g, ctx, { from: 'library', ids: g.zones.library.filter(i => isA(g.cards[i], 'artifact') && cmcOfInst(g.cards[i], defOf) <= k + free), min: 0, fn: 'transmuteFetch', k, title: `Put which artifact onto the battlefield? (over mana value ${k}, you pay the difference)` }); },
  transmuteFetch: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const iid = picks[0]; if (iid && g.cards[iid]) { const d = cmcOfInst(g.cards[iid], defOf) - (spec.k || 0); if (d > 0) G.autoPay(g, `{${d}}`); G.move(g, iid, 'battlefield', { put: true }); } G.shuffle(g); },
  discardTwoOrLand: (g, picks) => { const cs = picks.map(iid => g.cards[iid]).filter(Boolean); if (cs.length === 1 && G.isLand(cs[0]) && /\bbasic\b/i.test(cs[0].typeLine || '')) return void G.move(g, cs[0].iid, 'graveyard'); cs.forEach(c => G.move(g, c.iid, 'graveyard')); for (let i = cs.length; i < 2; i++) { const w = worstInHand(g); if (w) G.move(g, w, 'graveyard'); } },
  mnemonic: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { from: 'graveyard', ids: g.zones.graveyard.filter(iid => iid !== spec.onto && /\b(instant|sorcery)\b/i.test(front(g.cards[iid].typeLine || ''))), min: 0, fn: 'mnemonic', onto: spec.onto, title: 'Exile which instant or sorcery from your graveyard (copied three times)?' }); return; } G.move(t, c.iid, 'exile'); const text = spellText(c, defOf); for (let i = 0; i < 3; i++) runEffect(g, text, Object.assign({}, ctx, { self: c })); const me = g.cards[spec.onto]; if (me) me.castAftermath = true; },
  becomesArtifact: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.becomes = { pt: null, types: ['artifact'], kw: [], turn: g.turn }; }),
  leaveTillEnd: (g, picks, ctx) => { const o = otherOf(g, ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!o || !game) return; picks.forEach(iid => { const c = o.cards[iid]; if (!c) return; G.move(o, iid, 'exile'); if (!c.token) atNextEnd(game, o, { fromExile: iid, why: nameOfSrc(ctx) }); }); },
  intuition: (g, picks, ctx) => { const defOf = defOfCtx(ctx); const cs = picks.map(iid => g.cards[iid]).filter(Boolean).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)); cs.forEach((c, i) => G.move(g, c.iid, i === cs.length - 1 ? 'hand' : 'graveyard')); G.shuffle(g); },
  gifts: (g, picks, ctx) => { const defOf = defOfCtx(ctx); const cs = picks.map(iid => g.cards[iid]).filter(Boolean).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf)); cs.forEach((c, i) => G.move(g, c.iid, i < 2 ? 'graveyard' : 'hand')); G.shuffle(g); },
  stormdrake: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const c = o && o.cards[picks[0]]; if (!c || !me || me.zone !== 'battlefield') return; gainControl(g, me.iid, o, defOf); const mine = gainControl(o, c.iid, g, defOf); gainEnergy(g, 4, defOf); if (!mine) return; const k = cmcOfInst(mine, defOf); if ((g.energy || 0) >= k) g.energy -= k; else G.move(g, mine.iid, 'graveyard'); },
  vaultCast: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); G.shuffleArray((spec.rest || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); const pick = picks[0]; if (pick && g.cards[pick]) { G.move(g, pick, 'exile'); castFree(g, g.cards[pick], ctx, defOf); } },
  addCounterOfKind: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; const k = ((c.counters || {}).loyalty || 0) > 0 ? 'loyalty' : '+1/+1'; G.counter(g, iid, k, 1, { effect: true }); }),
  timeTwist: (g, picks, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (!game) return; picks.forEach(iid => { if (!g.cards[iid]) return; G.move(g, iid, 'exile'); atNextEnd(game, g, { fromExile: iid, plusOne: true, why: nameOfSrc(ctx) }); }); },
  drakeSwap: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); if (!me || me.zone !== 'battlefield') return; const c = o && o.cards[picks[0]]; if (!c) return void G.move(g, me.iid, 'graveyard'); gainControl(g, me.iid, o, defOf); gainControl(o, c.iid, g, defOf); },
  oracleTop: (g, picks, ctx, spec) => { G.shuffleArray((spec.rest || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); picks.forEach(iid => { const L = g.zones.library; const i = L.indexOf(iid); if (i > 0) { L.splice(i, 1); L.unshift(iid); } }); },
  flyCopy: (g, picks) => { const c = g.cards[picks[0]]; if (!c) return; const tok = G.copyAsToken(g, c.iid); if (!tok) return; tok.typeLine = String(tok.typeLine || '').replace(/^legendary /i, ''); tok.extraKw = [...new Set([...(tok.extraKw || []), 'flying'])]; },
  copyKeepAll: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const me = g.cards[spec.onto]; const c = g.cards[picks[0]]; if (!me || !c) return; const keep = oracleLines(me, defOf); me.original = me.original || { id: me.id, name: me.name, typeLine: me.typeLine, bot: me.bot, copiedName: null }; me.id = c.id; me.typeLine = front(c.typeLine); if (me.bot) me.bot = facts(defOf(c.id) || { typeLine: me.typeLine }); me.keepLines = keep; },
  plusN: (g, picks, ctx, spec) => picks.forEach(iid => { if (g.cards[iid] && spec.n > 0) G.counter(g, iid, '+1/+1', spec.n, { effect: true }); }),
  // ---- Blue cards, batch 10, chunk 1 ----
  exileWithMe: (g, picks, ctx, spec) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.move(g, iid, c.token ? 'graveyard' : 'exile'); if (spec.onto && !c.token) c.exiledWith = spec.onto; }),
  exileWithMeOrSac: (g, picks, ctx, spec) => { if (picks.length) return PICKED.exileWithMe(g, picks, ctx, spec); const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') G.move(g, me.iid, me.commander ? 'command' : 'graveyard'); },
  bottomTheirs: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { if (o && o.cards[iid]) G.move(o, iid, 'library', { bottom: true }); }); },
  tapUnlessPay: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); picks.forEach(iid => { const c = t.cards[iid]; if (!c) return; const cost = `{${spec.n || 1}}`; if (G.autoPay(JSON.parse(JSON.stringify(t)), cost)) { G.autoPay(t, cost); G.log(g, `${c.name}'s controller paid ${cost}.`); return; } c.tapped = true; }); },
  maskMimic: (g, picks, ctx, spec) => { const c = pickT(g, ctx, spec).cards[picks[0]]; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { ids: creatures(g, x => !x.token).map(x => x.iid), min: 0, fn: 'maskMimic', title: 'Copy the name of which of your creatures?' }); return G.shuffle(g); } const iid = g.zones.library.find(i => g.cards[i].name === c.name); if (iid) G.move(g, iid, 'battlefield', { put: true }); G.shuffle(g); },
  seizerAttach: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!me || !c || me.zone !== 'battlefield') return; if (!me.flipped) transformNow(g, me, defOfCtx(ctx)); me.attachedTo = c.iid; const got = gainControl(o, c.iid, g, defOfCtx(ctx)); if (got) { me.attachedTo = got.iid; got.heldBy = me.iid; } },
  jokulLands: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; if (picks.length >= 5) return void picks.forEach(iid => { const c = g.cards[iid]; if (c) G.move(g, iid, 'graveyard'); }); if (me && me.zone === 'battlefield') G.move(g, me.iid, me.commander ? 'command' : 'graveyard'); },
  // ---- (batch 16, chunk 3) ----
  toHandGain: (g, picks, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.move(g, iid, 'hand'); const n = cmcOfInst(c, defOfCtx(ctx)); if (game && n) addLife(game, g === game ? 'you' : 'opp', n); }); },
  exileTheirs: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { if (o && o.cards[iid]) G.move(o, iid, 'exile'); }); },
  bounceCounter: (g, picks, ctx) => { picks.forEach(iid => { const c = g.cards[iid]; if (c) G.move(g, iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'); }); if (picks.length && ctx.self && ctx.self.zone === 'battlefield') G.counter(g, ctx.self.iid, '+1/+1', 1, { effect: true }); },
  bounceGain: (g, picks, ctx) => { const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; const n = cmcOfInst(c, defOf); G.move(g, iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'); if (game && n) addLife(game, g === game ? 'you' : 'opp', n); }); },
  // ---- (batch 16, chunk 2) ----
  damageN: (g, picks, ctx, spec) => PICKED.burnN(g, picks, ctx, spec),
  flickerMine: (g, picks, ctx) => picks.forEach(iid => { const c = g.cards[iid]; if (!c || c.zone !== 'battlefield') return; G.move(g, iid, 'exile'); G.move(g, iid, 'battlefield', { put: true }); }),
  // ---- (batch 16, chunk 1) ----
  flickerTapped: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; G.move(o, iid, 'exile'); G.move(o, iid, 'battlefield', { put: true }); o.cards[iid].tapped = true; }); },
  doublePT: (g, picks, ctx) => { const defOf = defOfCtx(ctx); picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; g.lastTarget = { s: g, iid }; const x = stats(c, factsOf(c, defOf)); pumpBy(c, x.pow, x.tou); }); },
  pingGoad: (g, picks, ctx) => { PICKED.burnN(g, picks, ctx, { side: 'theirs', n: 1 }); PICKED.goadIt(g, picks, ctx); },
  frogTurn: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) c.becomes = { pt: '3/3', types: ['frog'], kw: [], turn: g.turn }; }); },
  // ---- (batches 14-15 redo) ----
  zurAnimate: (g, picks, ctx) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; const mv = cmcOfInst(c, defOfCtx(ctx)); c.becomes = { pt: `${mv}/${mv}`, types: [], kw: [], forever: true }; }),
  kheruCounters: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.counter(g, iid, '+1/+1', 2, { effect: true }); c.extraKw = [...new Set([...(c.extraKw || []), 'flying'])]; }),
  soldierCopy: (g, picks) => picks.forEach(iid => { const tok = G.copyAsToken(g, iid); if (tok) tok.becomes = { pt: '1/1', types: ['soldier'], kw: [], forever: true }; }),
  // ---- (batch 15, chunk 3) ----
  exileTheirsAny: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c) G.move(o, iid, c.commander ? 'command' : 'exile'); }); },
  discardTheirsDraw: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { if (o && o.cards[iid]) { G.move(o, iid, 'graveyard'); G.drawCards(o, 1, isOpps(gameOf(g, ctx) || g, o)); } }); },
  reflection: (g, picks) => picks.forEach(iid => { const tok = G.copyAsToken(g, iid); if (!tok) return; tok.typeLine = String(tok.typeLine || '').replace(/^legendary /i, '').replace(/—/, '— Reflection'); tok.reflection = true; tok.pump = { pow: 0, tou: 0, ...tok.pump, kw: ['haste'] }; }),
  keepOneTheirs: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); (spec.ids || []).filter(iid => !picks.includes(iid) && o && o.cards[iid] && o.cards[iid].zone === 'library').forEach(iid => G.move(o, iid, 'graveyard')); },
  // ---- (batch 15, chunk 2) ----
  explosionDiscard: (g, picks, ctx) => { if (picks.length < 2) return; const defOf = defOfCtx(ctx); const x = Math.max(...picks.map(iid => cmcOfInst(g.cards[iid], defOf))); picks.forEach(iid => G.move(g, iid, 'graveyard')); [g, otherOf(g, ctx)].filter(t => t && t.zones).forEach(t => creatures(t).forEach(c => { c.damageTaken = (c.damageTaken || 0) + x; if (c.damageTaken >= stats(c, factsOf(c, defOf)).tou && !stats(c, factsOf(c, defOf)).kw.has('indestructible')) G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); })); },
  burnExcess: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const c = o && o.cards[picks[0]]; if (!c) return; const left = Math.max(0, stats(c, factsOf(c, defOf)).tou - (c.damageTaken || 0)); PICKED.burnN(g, [c.iid], ctx, { side: 'theirs', n: spec.n }); if (spec.n > left && game) addLife(game, g === game ? 'opp' : 'you', -(spec.n - left)); },
  taskCopy: (g, picks, ctx, spec) => { PICKED.copyOnto(g, picks, ctx, spec); const me = g.cards[spec.onto]; if (me && picks.length) me.copyTillTurn = g.turn; },
  nikoMirror: (g, picks, ctx) => { const c = g.cards[picks[0]]; if (!c) return; permanents(g).filter(x => x.token && x.name === 'Shard').forEach(sh => { PICKED.copyOnto(g, [c.iid], ctx, { onto: sh.iid, pickCard: c }); sh.copyTillTurn = g.turn; }); PICKED.flickerTillEnd(g, [c.iid], ctx); },
  graveTokenCopy: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.move(g, iid, 'exile'); G.createToken(g, { id: c.id, name: c.name, typeLine: front(c.typeLine) }, { quiet: true }); }),
  // ---- (batch 15, chunk 1) ----
  etrataHit: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (c && c.zone === 'battlefield') { G.move(o, c.iid, c.commander ? 'command' : 'exile'); c.counters = { ...(c.counters || {}), hit: 1 }; } const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') { G.move(g, me.iid, me.commander ? 'command' : 'library'); G.shuffle(g); } if (o && o.zones && o.zones.exile.filter(iid => ((o.cards[iid].counters || {}).hit || 0) > 0).length >= 3) return runEffect(g, 'you win the game', ctx); },
  castFromTheirHand: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (mine) castFree(g, mine, ctx, defOfCtx(ctx)); },
  // ---- (batch 14, chunk 3) ----
  ironSac: (g, picks, ctx) => { const defOf = defOfCtx(ctx); const sac = g.cards[picks[0]]; if (!sac) return; const k = cmcOfInst(sac, defOf) + 1; G.move(g, sac.iid, 'graveyard'); const iid = g.zones.library.filter(i => isA(g.cards[i], 'artifact') && cmcOfInst(g.cards[i], defOf) === k)[0]; if (iid) { G.move(g, iid, 'battlefield', { put: true }); g.cards[iid].tapped = true; } G.shuffle(g); },
  frogCopy: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { ids: creatures(g, x => !isA(x, 'frog')).map(x => x.iid), min: 0, fn: 'frogCopy', title: 'Copy which of your creatures as a 1/1 Frog?' }); return; } const tok = G.createToken(g, { id: c.id, name: c.name, typeLine: front(c.typeLine).replace(/^legendary /i, '') }, { quiet: true }); if (tok) tok.becomes = { pt: '1/1', types: ['frog'], kw: [], forever: true }; },
  suspendFour: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.move(g, iid, 'exile'); c.counters = { ...(c.counters || {}), time: 4 }; c.suspended = true; }),
  dreamdew: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { ids: creatures(g).map(x => x.iid), min: 0, fn: 'dreamdew', title: 'Stun one of yours to draw two? (None: no)' }); return; } c.tapped = true; G.counter(t, c.iid, 'stun', 3, { effect: true }); if (t === g) G.drawCards(g, 2, isOpps(gameOf(g, ctx) || g, g)); },
  // ---- (batch 14, chunk 2) ----
  earthbendLand: (g, picks, ctx, spec) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.counter(g, iid, '+1/+1', spec.n || 1, { effect: true }); if (!G.isCreature(c)) c.becomes = { pt: '0/0', types: ['elemental'], kw: ['haste'], forever: true }; }),
  burnOrFace: (g, picks, ctx, spec) => { if (picks.length) return PICKED.burnN(g, picks, ctx, spec); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); if (game) addLife(game, g === game ? 'opp' : 'you', -(spec.n || 0)); },
  destroyTheirs: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (c && c.zone === 'battlefield') G.move(o, iid, c.commander ? 'command' : 'graveyard'); }); },
  saheeli: (g, picks, ctx) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); picks.forEach(iid => { const tok = G.copyAsToken(g, iid); if (!tok) return; tok.typeLine = /\bartifact\b/i.test(tok.typeLine || '') ? tok.typeLine : String(tok.typeLine || '').replace(/^(legendary )?/i, '$1Artifact '); tok.pump = { pow: 0, tou: 0, ...tok.pump, kw: ['haste'] }; if (game) atNextEnd(game, g, { sacrifice: tok.iid, why: 'Saheeli' }); }); },
  narsetCast: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { from: 'graveyard', ids: g.zones.graveyard.filter(iid => spec.okIds && spec.okIds.mine.includes(iid)), min: 0, fn: 'narsetCast', title: 'Cast which card from your graveyard?' }); return; } const mine = t === g ? c : takeCard(t, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (!mine) return; if (t === g) G.move(g, mine.iid, 'exile'); castFree(g, mine, ctx, defOfCtx(ctx)); },
  // ---- (batch 14, chunk 1) ----
  elk: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); picks.forEach(iid => { const c = t.cards[iid]; if (c) c.becomes = { pt: '3/3', types: ['elk'], kw: [], loseAll: true, forever: true }; }); },
  okoMine: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = g.cards[picks[0]]; if (!c || !o || !o.zones) return; const defOf = defOfCtx(ctx); return youPick(g, ctx, { side: 'theirs', ids: creatures(o, x => !x.commander && stats(x, factsOf(x, defOf)).pow <= 3).map(x => x.iid), min: 0, fn: 'landSwapTheirs', onto: c.iid, title: 'Exchange it for which creature with power 3 or less?' }); },
  neoform: (g, picks) => { picks.forEach(iid => { if (!g.cards[iid]) return; G.move(g, iid, 'battlefield', { put: true }); G.counter(g, iid, '+1/+1', 1, { effect: true }); }); G.shuffle(g); },
  doppel: (g, picks, ctx, spec) => picks.forEach(iid => { for (let i = 0; i < (spec.n || 1); i++) G.copyAsToken(g, iid); }),
  doubleCounters: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c || !c.counters) return; Object.keys(c.counters).forEach(k => { if (c.counters[k] > 0) G.counter(g, iid, k, c.counters[k], { effect: true }); }); }),
  proCreatures: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'protection from creature'])] }; }),
  thirdFromTop: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; if (c.commander || c.token) return G.move(o, iid, c.commander ? 'command' : 'graveyard'); G.move(o, iid, 'library'); const L = o.zones.library; const i = L.indexOf(iid); if (i >= 0) { L.splice(i, 1); L.splice(Math.min(2, L.length), 0, iid); } }); },
  // ---- (batch 12, chunk 3) ----
  flyTurnAny: (g, picks) => PICKED.flyTurn(g, picks),
  // ---- (batch 12, chunk 2) ----
  erratic: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; const defOf = defOfCtx(ctx); const seen = []; let x = 0; for (const iid of g.zones.library.slice()) { seen.push(iid); if (!G.isLand(g.cards[iid])) { x = cmcOfInst(g.cards[iid], defOf); break; } } seen.forEach(iid => G.move(g, iid, 'library', { bottom: true })); if (c && x) pumpBy(c, x, -x); G.log(g, `Erratic Mutation: +${x}/-${x}.`); },
  mistKnight: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (c) { G.move(o, c.iid, c.commander ? 'command' : 'graveyard'); return; } if (G.autoPay(JSON.parse(JSON.stringify(g)), '{U}')) G.autoPay(g, '{U}'); },
  handRestExile: (g, picks, ctx, spec) => { picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'hand'); }); (spec.ids || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library').forEach(iid => G.move(g, iid, 'exile')); },
  discardTheirs: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { if (o && o.cards[iid]) G.move(o, iid, 'graveyard'); }); },
  discardOrSac: (g, picks, ctx, spec) => { if (picks[0] && g.cards[picks[0]]) return void G.move(g, picks[0], 'graveyard'); const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') G.move(g, me.iid, me.commander ? 'command' : 'graveyard'); },
  // ---- (batch 12, chunk 1) ----
  eruption: (g, picks, ctx) => { const o = otherOf(g, ctx); const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const defOf = defOfCtx(ctx); let n = 0; picks.forEach(iid => { const c = o && o.cards[iid]; if (c && c.zone === 'battlefield') { G.move(o, iid, 'graveyard'); n++; } }); if (!n) return; [g, o].filter(t => t && t.zones).forEach(t => creatures(t).forEach(c => { c.damageTaken = (c.damageTaken || 0) + n; if (c.damageTaken >= stats(c, factsOf(c, defOf)).tou && !stats(c, factsOf(c, defOf)).kw.has('indestructible')) G.move(t, c.iid, c.commander ? 'command' : 'graveyard'); })); if (game) { addLife(game, 'you', -n); addLife(game, 'opp', -n); } G.log(g, `Volcanic Eruption: ${n} damage to each creature and player.`); },
  eddyCreature: (g, picks, ctx) => { PICKED.bounceTheirs(g, picks, ctx, { side: 'theirs' }); const o = otherOf(g, ctx); if (!o || !o.zones) return; return youPick(g, ctx, { side: 'theirs', ids: permanents(o).filter(G.isLand).map(c => c.iid), fn: 'bounceTheirs', title: 'Return which land?' }); },
  manglerPower: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); const me = g.cards[spec.onto]; const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; if (!me || !c) return; const p = stats(c, factsOf(c, defOf)).pow; const tou = Number((factsOf(me, defOf) || {}).toughness) || 3; me.becomes = { pt: `${p}/${tou}`, types: [], kw: [], forever: true }; },
  snareLand: (g, picks, ctx, spec) => { const l = g.cards[picks[0]]; if (l) return void G.move(g, l.iid, 'hand'); const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') G.move(g, me.iid, 'graveyard'); },
  courierBoost: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; pumpBy(c, 2, 2); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'shroud'])] }; }),
  etherWell: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; if (c.commander || c.token) return G.move(o, iid, c.commander ? 'command' : 'graveyard'); G.move(o, iid, 'library', colorsOfInst(c, defOf).includes('R') ? { bottom: true } : undefined); }); },
  telekinesis: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; c.tapped = true; c.skipUntap = true; G.counter(o, iid, 'stun', 1, { effect: true }); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), NO_COMBAT_DMG])] }; }); },
  barrin: (g, picks, ctx) => PICKED.bounceTheirs(g, picks, ctx, { side: 'theirs' }),
  // ---- (batch 11, chunk 3) ----
  mimeo: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; const iid = o.zones.library.find(i => o.cards[i].name === c.name); if (iid) { const mine = takeCard(o, iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (mine) G.move(g, mine.iid, 'battlefield', { put: true }); } G.shuffle(o); },
  drakeFam: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; if (c) return void G.move(t, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'hand'); if (spec.side === 'theirs') return youPick(g, ctx, { ids: permanents(g).filter(x => isA(x, 'enchantment')).map(x => x.iid), min: 0, fn: 'drakeFam', onto: spec.onto, title: 'Return one of your enchantments instead? (None: sacrifice this)' }); const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') G.move(g, me.iid, me.commander ? 'command' : 'graveyard'); },
  disarm: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); picks.forEach(iid => { const c = t.cards[iid]; if (!c) return; [g, otherOf(g, ctx)].filter(x => x && x.zones).forEach(x => permanents(x).filter(e => e.attachedTo === iid && isA(e, 'equipment')).forEach(e => { delete e.attachedTo; })); }); },
  sireLand: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; G.counter(g, iid, '+1/+1', 3, { effect: true }); c.becomes = { pt: '0/0', types: ['elemental'], kw: ['haste'], forever: true }; }),
  shifty: (g, picks, ctx, spec) => { const game = gameOf(g, ctx) || lastTables.find(t => t && t.bot); const c = g.cards[picks[0]]; if (!c || !game) return; G.move(g, c.iid, 'battlefield', { put: true }); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] }; atNextEnd(game, g, { sacrifice: c.iid, why: nameOfSrc(ctx) }); if (spec.onto) atNextEnd(game, g, { fromExile: spec.onto, why: nameOfSrc(ctx) }); },
  psychicTheft: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = o && o.cards[picks[0]]; if (!c) return; const mine = takeCard(o, c.iid, g, 'exile', { quiet: true, defOf: defOfCtx(ctx) }); if (mine) mine.playable = { forever: true }; },
  allergyIslands: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; if (picks.length >= 2) return void picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'graveyard'); }); if (me && me.zone === 'battlefield') G.move(g, me.iid, 'graveyard'); },
  skywise: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.becomes = { pt: '4/4', types: ['dragon', 'illusion'], kw: ['flying'], loseAll: true, turn: g.turn }; }),
  rookieMine: (g, picks, ctx) => { picks.forEach(iid => { const c = g.cards[iid]; if (c) pumpBy(c, 0, 2); }); const o = otherOf(g, ctx); if (!o || !o.zones) return; return youPick(g, ctx, { side: 'theirs', ids: creatures(o).map(c => c.iid), min: 0, fn: 'shrinkPow', n: 2, title: 'Which of their creatures gets -2/-0?' }); },
  graveBottomTheirs: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { if (o && o.cards[iid]) G.move(o, iid, 'library', { bottom: true }); }); },
  // ---- (batch 11, chunk 2) ----
  mountLift: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; pumpBy(c, 1, 1); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'flying'])] }; }),
  bounceWithMe: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); picks.forEach(iid => { const c = t.cards[iid]; if (c && c.zone === 'battlefield') G.move(t, iid, c.commander ? 'command' : 'hand'); }); const me = g.cards[spec.onto]; if (me && me.zone === 'battlefield') G.move(g, me.iid, me.commander ? 'command' : 'hand'); },
  waspShrink: (g, picks, ctx) => { PICKED.shrinkLong(g, picks, ctx, { side: 'theirs', n: 3 }); const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); const n = [g, o].filter(t => t && t.zones).reduce((k, t) => k + creatures(t, c => stats(c, factsOf(c, defOf)).pow < 0).length, 0); if (n) G.drawCards(g, n, isOpps(gameOf(g, ctx) || g, g)); },
  keepTopRestBottom: (g, picks, ctx, spec) => { G.shuffleArray((spec.ids || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true })); },
  dermoplasm: (g, picks, ctx, spec) => { const c = g.cards[picks[0]]; const me = g.cards[spec.onto]; if (!c) return; G.move(g, c.iid, 'battlefield', { put: true }); if (me && me.zone === 'battlefield') G.move(g, me.iid, me.commander ? 'command' : 'hand'); },
  shroudTurn: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'shroud'])] }; }),
  // ---- (batch 11, chunk 1) ----
  consign: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; const rg = colorsOfInst(c, defOf).some(k => k === 'R' || k === 'G'); G.move(o, iid, c.commander ? 'command' : c.token ? 'graveyard' : rg ? 'library' : 'hand'); }); },
  flyTurn: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'flying'])] }; }),
  codeConstraint: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; pumpBy(c, -4, 0); if (spec.main) { c.tapped = true; c.skipUntap = true; } }); },
  becomesForever: (g, picks, ctx, spec) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.becomes = { pt: spec.pt, types: spec.types || [], kw: spec.kw || [], forever: true }; }),
  skaabDraw: (g, picks, ctx) => { if (picks.length < 2) return; picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'exile'); }); G.drawCards(g, 1, isOpps(gameOf(g, ctx) || g, g)); },
  auraOntoMe: (g, picks, ctx, spec) => { const a = g.cards[picks[0]]; const me = g.cards[spec.onto]; if (!a || !me || me.zone !== 'battlefield') return; G.move(g, a.iid, 'battlefield', { put: true }); G.attach(g, a.iid, me.iid, attachBonus(oracleText(a, defOfCtx(ctx)))); },
  // ---- (batch 10, chunk 3) ----
  auraFromHand: (g, picks, ctx, spec) => { const a = g.cards[picks[0]]; const me = g.cards[spec.onto]; if (!a || !me || me.zone !== 'battlefield') return; G.move(g, a.iid, 'battlefield', { put: true }); G.attach(g, a.iid, me.iid, attachBonus(oracleText(a, defOfCtx(ctx)))); },
  anatomist: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); picks.forEach(iid => { const c = t.cards[iid]; if (!c) return; G.counter(t, iid, '-1/-1', 1, { effect: true }); if (t === g) { c.tapped = false; c.tappedFor = null; } else c.tapped = true; }); },
  hourOfNeed: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); picks.forEach(iid => { const c = t.cards[iid]; if (!c || c.zone !== 'battlefield') return; G.move(t, iid, c.commander ? 'command' : 'exile'); G.createToken(t, { custom: true, name: 'Sphinx', typeLine: 'Token Creature — Sphinx', pt: '4/4', text: 'Flying' }, { quiet: true }); }); },
  basePowerN: (g, picks, ctx, spec) => { const defOf = defOfCtx(ctx); picks.forEach(iid => { const c = g.cards[iid]; if (!c) return; pumpBy(c, (spec.n || 0) - stats(c, factsOf(c, defOf)).pow, 0); }); },
  voidStalker: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const me = g.cards[spec.onto]; const c = o && o.cards[picks[0]]; if (c && c.zone === 'battlefield') { G.move(o, c.iid, c.commander ? 'command' : c.token ? 'graveyard' : 'library'); G.shuffle(o); } if (me && me.zone === 'battlefield') { G.move(g, me.iid, me.commander ? 'command' : 'library'); G.shuffle(g); } },
  drakeAura: (g, picks, ctx, spec) => { const me = g.cards[spec.onto]; const t = pickT(g, ctx, spec); const a = t.cards[picks[0]]; if (!a) { if (spec.side !== 'theirs') { const o = otherOf(g, ctx); if (o && o.zones) return youPick(g, ctx, { side: 'theirs', from: 'graveyard', ids: o.zones.graveyard.filter(iid => isA(o.cards[iid], 'aura')), min: 0, fn: 'drakeAura', onto: spec.onto, title: 'Put which Aura from their graveyard onto this?' }); } return; } if (!me || me.zone !== 'battlefield') return; const mine = t === g ? a : takeCard(t, a.iid, g, 'graveyard', { quiet: true, defOf: defOfCtx(ctx) }); if (!mine) return; G.move(g, mine.iid, 'battlefield', { put: true }); G.attach(g, mine.iid, me.iid, attachBonus(oracleText(mine, defOfCtx(ctx)))); },
  hotshot: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); const c = t.cards[picks[0]]; if (!c) { if (spec.side === 'theirs') return youPick(g, ctx, { ids: creatures(g, x => x.iid !== spec.onto).map(x => x.iid), min: 0, fn: 'hotshot', onto: spec.onto, title: 'Return one of yours instead (and investigate)? None: no' }); return; } G.move(t, c.iid, c.commander ? 'command' : 'hand'); if (t === g) runEffect(g, 'investigate', ctx); },
  mistUntap: (g, picks, ctx, spec) => { const t = pickT(g, ctx, spec); picks.forEach(iid => { const c = t.cards[iid]; if (c) { c.tapped = false; c.tappedFor = null; } }); },
  // ---- (batch 10, chunk 2) ----
  tapStunIf: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c) return; c.tapped = true; if (spec.stun) G.counter(o, iid, 'stun', 1, { effect: true }); }); },
  riteMine: (g, picks, ctx) => { PICKED.bounceOwn(g, picks); const o = otherOf(g, ctx); if (!o || !o.zones) return; return youPick(g, ctx, { side: 'theirs', ids: permanents(o).filter(c => !G.isLand(c)).map(c => c.iid), fn: 'bounceTheirs', title: "Return which nonland permanent you don't control?" }); },
  metamorphose: (g, picks, ctx) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); PICKED.topOfLibrary(g, picks, ctx, { side: 'theirs' }); if (!o || !o.zones) return; const c = o.zones.hand.map(iid => o.cards[iid]).filter(x => G.isLand(x) || ['artifact', 'creature', 'enchantment'].some(k => isA(x, k))).sort((a, b) => cmcOfInst(b, defOf) - cmcOfInst(a, defOf))[0]; if (c) { G.move(o, c.iid, 'battlefield', { put: true }); G.log(g, `Metamorphose: the opponent put ${c.name} onto the battlefield.`); } },
  shrewdMine: (g, picks, ctx) => { const o = otherOf(g, ctx); const c = g.cards[picks[0]]; if (!c || !o || !o.zones) return; return youPick(g, ctx, { side: 'theirs', ids: permanents(o).filter(x => (isA(x, 'artifact') || G.isCreature(x)) && !x.commander).map(x => x.iid), min: 0, fn: 'landSwapTheirs', onto: c.iid, title: `Exchange ${c.name} for which artifact or creature?` }); },
  keepTopRestGrave: (g, picks, ctx, spec) => { (spec.ids || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library').forEach(iid => G.move(g, iid, 'graveyard')); },
  sculptor: (g, picks, ctx, spec) => { const c = g.cards[picks[0]]; const me = g.cards[spec.onto]; if (!c) return; const n = Math.ceil(cmcOfInst(c, defOfCtx(ctx)) / 2); G.move(g, c.iid, 'exile'); if (me && me.zone === 'battlefield' && n) G.counter(g, me.iid, '+1/+1', n, { effect: true }); },
  burnN: (g, picks, ctx, spec) => { const o = otherOf(g, ctx); const defOf = defOfCtx(ctx); picks.forEach(iid => { const c = o && o.cards[iid]; if (!c || c.zone !== 'battlefield') return; const n = spec.n || 0; if (isPlaneswalker(c) && !G.isCreature(c)) { G.counter(o, iid, 'loyalty', -n); if (((c.counters || {}).loyalty || 0) <= 0) G.move(o, iid, c.commander ? 'command' : 'graveyard'); return; } c.damageTaken = (c.damageTaken || 0) + n; if (c.damageTaken >= stats(c, factsOf(c, defOf)).tou && !stats(c, factsOf(c, defOf)).kw.has('indestructible')) G.move(o, iid, c.commander ? 'command' : 'graveyard'); G.log(g, `${nameOfSrc(ctx)}: ${n} damage to ${c.name}.`); }); },
  islandwalk: (g, picks) => picks.forEach(iid => { const c = g.cards[iid]; if (c) c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'islandwalk'])] }; }),
  spinMyth: (g, picks, ctx, spec) => { PICKED.topOfLibrary(g, picks, ctx, spec); return runEffect(g, `fateseal ${spec.n || 0}`, ctx); },
  millTheirTop: (g, picks, ctx) => { const o = otherOf(g, ctx); picks.forEach(iid => { if (o && o.cards[iid]) G.move(o, iid, 'graveyard'); }); },
};
function applyChoice(g, spec, picks, ctx) {
  const defOf = defOfCtx(ctx);
  if (spec.action === 'run') { const f = PICKED[spec.fn]; if (f) f(g, picks, ctx, spec); return; } // youPick
  const other = otherOf(g, ctx);
  const where = iid => (g.cards[iid] ? g : other && other.cards[iid] ? other : null);
  const names = picks.map(iid => { const t = where(iid); return t ? t.cards[iid].name : '?'; });
  const src = (spec.src || nameOfSrc(ctx));
  if (spec.action === 'mark') g.marked = picks[0] || null; // Heroic Sacrifice: "the chosen creature"
  else if (spec.action === 'zenos') { // Zenos yae Galvus: the chosen creature (marked for cardMoved's transform) and Zenos are spared the -2/-2
    const me = ctx && ctx.self; const chosen = picks[0] && other && other.cards[picks[0]];
    if (chosen && me) chosen.zenosOf = me.iid;
    [g, other].filter(t => t && t.zones).forEach(t => creatures(t, c => c !== me && c !== chosen).forEach(c => pumpBy(c, -2, -2)));
    if (chosen) G.log(g, `${src}: chose ${chosen.name}.`);
  }
  else if (spec.action === 'plumb' || spec.action === 'bargain') {
    const game = gameOf(g, ctx);
    const gone = picks.map(iid => g.cards[iid]).filter(c => c && c.zone === 'battlefield');
    gone.forEach(c => { G.move(g, c.iid, c.commander ? 'command' : 'graveyard'); sacrificed(game, g, c, defOf, ctx); });
    if (spec.action === 'plumb') { // Plumb the Forbidden: a card and 1 life for the spell and each copy
      for (let i = 0; i <= gone.length; i++) runEffect(g, 'draw a card. you lose 1 life', ctx);
      G.log(g, `${src}: sacrificed ${gone.length}; drew ${gone.length + 1} and lost ${gone.length + 1} life.`);
    } else { // Immoral Bargain: that many target nonland permanents destroyed
      for (let i = 0; i < gone.length; i++) ctx.target && ctx.target({ action: 'destroy', what: 'nonland permanent' }, 'destroy target nonland permanent', ctx.self);
      G.log(g, `${src}: sacrificed ${gone.length}, so it destroys ${gone.length} nonland permanent${gone.length === 1 ? '' : 's'}.`);
    }
    return;
  }
  else if (spec.action === 'phaseOut') picks.forEach(iid => { const c = g.cards[iid]; if (c) { c.phasedOut = true; delete c.attacking; } }); // Clever Concealment
  else if (spec.action === 'graveOk') picks.forEach(iid => { if (g.cards[iid]) { g.cards[iid].graveOkTurn = g.turn; G.log(g, `${src}: ${g.cards[iid].name} can be cast from the graveyard this turn (then no more spells this turn).`); } }); // Conduit of Worlds
  else if (spec.action === 'reborn') { // Heart-Shaped Herb: sacrificed, back with counters, and you become the monarch
    for (const iid of picks) {
      const c = g.cards[iid];
      if (!c || c.zone !== 'battlefield') continue;
      G.move(g, iid, c.commander ? 'command' : 'graveyard');
      if (c.zone === 'graveyard' && !c.token) { G.move(g, iid, 'battlefield', { put: true }); G.counter(g, iid, spec.counters.kind, spec.counters.n, { effect: true }); }
    }
    if (picks.length) becomeMonarch(g);
  }
  else if (spec.action === 'hand') picks.forEach(iid => { if (g.cards[iid]) G.move(g, iid, 'hand'); }); // T'Chaka: "… from among the milled cards into your hand"
  else if (spec.action === 'ringBearer') { if (picks[0]) g.ringBearer = picks[0]; refreshGrants(gameOf(g, ctx) || g, defOf); } // the Ring tempts you
  else if (spec.action === 'handRestGrave') { // Forbidden Alchemy; Grisly Salvage (spec.rest: all the cards looked at), Shigeki (toBattlefield)
    picks.forEach(iid => { G.move(g, iid, spec.toBattlefield ? 'battlefield' : 'hand', { put: true }); if (spec.toBattlefield && g.cards[iid]) g.cards[iid].tapped = true; });
    (spec.rest || spec.ids || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library').forEach(iid => G.move(g, iid, 'graveyard'));
  }
  else if (spec.action === 'meren') { // Meren: by its mana value and your experience counters
    const c = g.cards[picks[0]];
    if (c) { const back = cmcOfInst(c, defOf) <= (g.experience || 0); G.move(g, c.iid, back ? 'battlefield' : 'hand', { put: true }); G.log(g, `${src}: ${c.name} ${back ? 'returned to the battlefield' : 'went to your hand'}.`); }
    return;
  }
  else if (spec.action === 'flickerCounters') { // Gilraen: back at the next end step with counters (flickerReturn)
    const game = gameOf(g, ctx) || g;
    flickerOut(game, g, picks, src);
    const last = (game.flickerBack || [])[game.flickerBack.length - 1];
    if (last) last.counters = spec.counters;
    return;
  }
  else if (spec.action === 'trapVote') { // Trap the Trespassers: your vote, then theirs (their least useful creature)
    const t = picks[0] && choiceTable(g, spec, ctx);
    if (!t || t === g) return;
    const theirs = [...creatures(t)].sort((a, b) => value(stats(a, factsOf(a, defOf))) - value(stats(b, factsOf(b, defOf))))[0];
    const votes = [picks[0], theirs && theirs.iid].filter(Boolean);
    for (const iid of new Set(votes)) {
      const n = votes.filter(v => v === iid).length;
      G.counter(t, iid, 'stun', n, { effect: true });
      t.cards[iid].tapped = true;
      G.log(g, `${src}: ${t.cards[iid].name} got ${n} vote${n === 1 ? '' : 's'}: ${n} stun counter${n === 1 ? '' : 's'}, and tapped.`);
    }
    votingDone(g, votes[0], votes[1], ctx);
    return;
  }
  else if (spec.action === 'imprint') { // Chrome Mox: the card it exiled gives it its colors
    const c = picks.map(iid => g.cards[iid]).find(Boolean);
    if (c && ctx.self) {
      G.move(g, c.iid, 'exile');
      const me = g.cards[ctx.self.iid] || ctx.self;
      me.imprintColors = colorsOfInst(c, defOf);
      G.log(g, `${src}: exiled ${c.name}${me.imprintColors.length ? ` (taps for ${me.imprintColors.map(k => `{${k}}`).join(' or ')})` : ''}.`);
    }
  }
  else if (spec.action === 'top') {
    [...picks].reverse().forEach(iid => G.move(g, iid, 'library', { index: 0 }));
    // Sylvan Library: 4 life for each of the two cards kept (spec.lifeEachKept)
    const k = spec.lifeEachKept;
    if (k && picks.length < k.n) { g.life -= k.life * (k.n - picks.length); G.log(g, `${src}: paid ${k.life * (k.n - picks.length)} life to keep ${k.n - picks.length} card${k.n - picks.length === 1 ? '' : 's'}.`); }
  }
  else if (spec.action === 'bottom') picks.forEach(iid => G.move(g, iid, 'library', { bottom: true }));
  // Surge to Victory: exiled, creatures +X/+0 (its mana value), and a free copy for each creature's combat damage to a player this turn (heistTreasure).
  else if (spec.action === 'surge') picks.forEach(iid => {
    const c = g.cards[iid];
    if (!c) return;
    G.move(g, iid, 'exile');
    const mv = cmcOfInst(c, defOf);
    creatures(g).forEach(p => pumpBy(p, mv, 0));
    g.surge = { iid, turn: g.turn };
    G.log(g, `${src}: exiled ${c.name}; creatures get +${mv}/+0, and each one's combat damage to a player copies it.`);
  });
  // Renegade Bull: exiled, and a copy of it cast for free (it resolves now).
  else if (spec.action === 'castCopy') picks.forEach(iid => {
    const c = g.cards[iid];
    if (!c) return;
    G.move(g, iid, 'exile');
    runFor(gameOf(g, ctx) || g, g, c, spellText(c, defOf), 'cast a copy for free', isOpps(gameOf(g, ctx) || g, g) ? null : ctx, defOf);
  });
  // Cream of the Crop: the pick stays on top, the rest of the cards looked at go to the bottom.
  else if (spec.action === 'keepTop') (spec.ids || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library').forEach(iid => G.move(g, iid, 'library', { bottom: true }));
  // Incandescent Soulstoke: onto the battlefield with haste, sacrificed at the next end step.
  else if (spec.action === 'sneak') picks.forEach(iid => {
    const c = g.cards[iid];
    if (!c) return;
    G.move(g, iid, 'battlefield', { put: true });
    c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'haste'])] };
    atNextEnd(gameOf(g, ctx) || g, g, { sacrifice: iid, name: c.name });
  });
  else if (spec.action === 'shuffleIn') { picks.forEach(iid => G.move(g, iid, 'library')); if (picks.length) G.shuffle(g); } // Perpetual Timepiece
  else if (spec.action === 'exileWith') picks.forEach(iid => { G.move(g, iid, 'exile'); if (g.cards[iid]) g.cards[iid].exiledWith = ctx && ctx.self && ctx.self.iid; }); // Quintorius, Loremaster
  else if (spec.action === 'freeBottom') picks.forEach(iid => { const c = g.cards[iid]; if (c) { c.playable = { free: true }; c.bottomInstead = true; } }); // Quintorius, Loremaster (game.js's move)
  else if (spec.action === 'bounce') picks.forEach(iid => { const t = where(iid); if (t) G.move(t, iid, 'hand'); });
  else if (spec.action === 'sacrifice') {
    g.sacrificedThisWay = picks.some(iid => g.cards[iid]); // Deadly Brew: "If you sacrificed a permanent this way"
    picks.forEach(iid => {
      const t = where(iid);
      if (!t) return;
      const c = t.cards[iid];
      g.lastSacMv = cmcOfInst(c, defOf); // Eldritch Evolution: "the sacrificed creature's mana value"
      if (G.isCreature(c)) { const st = stats(c, factsOf(c, defOf)); g.lastSacPower = Math.max(0, st.pow); g.lastSacTough = Math.max(0, st.tou); } // Tip the Scales
      G.move(t, iid, c.commander ? 'command' : 'graveyard');
      sacrificed(gameOf(g, ctx), t, c, defOf, ctx);
    });
    // Witherbloom Charm: "You may sacrifice a permanent. If you do, draw two cards." (spec.then: what follows)
    if (picks.length && spec.then) { const left = runEffect(g, spec.then, ctx); if (left.length) G.log(g, `${src}: do by hand: ${left.join('; ')}.`); }
    if (picks.length && spec.thenN) runEffect(g, spec.thenN.replace(/\bN\b/, String(picks.length)), ctx); // Eliminate the Competition
    if (picks.length && spec.thenPower) { const n = g.lastSacPower || 0; if (n) runEffect(g, spec.thenPower.replace(/\bN\b/g, String(n)), ctx); } // Disciple of Bolas
  }
  else if (spec.action === 'hideaway') {
    // Mosswort Bridge: the picked card is exiled face down (remembered by the land); the rest go on the bottom.
    picks.forEach(iid => { G.move(g, iid, 'exile'); g.cards[iid].faceDown = true; g.cards[iid].exiledWith = ctx.self && ctx.self.iid; });
    const rest = G.shuffleArray((spec.ids || []).filter(iid => !picks.includes(iid) && g.cards[iid] && g.cards[iid].zone === 'library'));
    rest.forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    G.log(g, `${src}: exiled a card face down; ${rest.length} on the bottom.`);
    return;
  } else if (spec.action === 'discard') {
    g.lastDiscarded = picks.map(iid => g.cards[iid].typeLine); // Occult Epiphany: "… discarded this way"
    g.wayCount = picks.length; // The Elder Dragon War: "then draw that many cards"
    const nonland = picks.some(iid => !G.isLand(g.cards[iid]));
    picks.forEach(iid => G.move(g, iid, 'graveyard'));
    if (spec.drawFor && picks.length) G.drawCards(g, spec.drawFor); // Hazoret's Monument, Bitter Reunion
    // Connive: a nonland card discarded puts a +1/+1 counter on the creature; then "whenever a creature you control connives".
    const who = spec.connive && g.cards[spec.connive];
    if (who && who.zone === 'battlefield') {
      if (nonland) G.counter(g, who.iid, '+1/+1', 1, { effect: true });
      connived(gameOf(g, ctx) || g, g, who, defOf, ctx);
    }
  }
  else if (spec.action === 'spare') {
    const keep = new Set(picks);
    g.wayCount = 0;
    massRemove(g, ['destroy all creatures', 'destroy'], Object.assign({}, ctx, { made: [...keep] }));
  } else if (spec.action === 'toBattlefield') {
    // Ao, the Dawn Sky: onto the battlefield (within the total mana value), the rest of the cards looked at on the bottom in a random order.
    let left = spec.mvTotal != null ? spec.mvTotal : Infinity;
    const put = [];
    for (const iid of picks) {
      const c = g.cards[iid];
      if (!c) continue;
      const k = cmcOfInst(c, defOf);
      if (k > left) { G.log(g, `${src}: ${c.name} would go over the total mana value, so it stays.`); continue; }
      left -= k;
      G.move(g, iid, 'battlefield', { put: true });
      put.push(c.name);
    }
    const rest = G.shuffleArray((spec.rest || []).filter(iid => g.cards[iid] && g.cards[iid].zone === 'library' && !picks.includes(iid)));
    rest.forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    G.log(g, `${src}: put ${put.length ? andList(put) : 'nothing'} onto the battlefield; ${rest.length} on the bottom.`);
    return;
  } else if (spec.action === 'cast') {
    let left = spec.mvTotal != null ? spec.mvTotal : Infinity;
    const from = choiceTable(g, spec, ctx);
    for (const iid of picks) {
      let c = from && from.cards[iid];
      if (!c) continue;
      const k = cmcOfInst(c, defOf);
      if (k > left) { G.log(g, `${src}: ${c.name} would go over the total mana value, so it stays.`); continue; }
      left -= k;
      if (from !== g) c = takeCard(from, iid, g, 'exile', { defOf, quiet: true }); // an opponent's card, cast by you
      c.xValue = 0;
      c.freeCast = true; // no mana spent (Primeval Spawn)
      if (spec.exileAfter) c.castAftermath = true; // Diviner of Mist: exiled once it resolves (spellResolve)
      G.move(g, c.iid, 'battlefield', { cast: true });
      if (isOpps(gameOf(g, ctx) || g, g) && /\b(instant|sorcery)\b/i.test(front(c.typeLine)) && c.zone === 'battlefield') {
        const text = spellText(c, defOf);
        if (canRunAll(text, Object.assign({ self: c }, ctx))) runEffect(g, text, Object.assign({}, ctx, { self: c }));
        if (c.zone === 'battlefield') G.move(g, c.iid, spec.exileAfter ? 'exile' : 'graveyard');
      }
    }
    // Abstract Performance: "Put the rest into your hand."
    (spec.restHand || []).filter(iid => g.cards[iid] && g.cards[iid].zone === 'exile').forEach(iid => G.move(g, iid, 'hand'));
    // Velomachus Lorehold: the other cards looked at go on the bottom; Baral and Kari Zev: nothing cast, so the token instead.
    G.shuffleArray((spec.bottomRest || []).filter(iid => g.cards[iid] && g.cards[iid].zone === 'library')).forEach(iid => G.move(g, iid, 'library', { bottom: true }));
    if (spec.elseThen && !picks.length) runEffect(g, spec.elseThen, ctx);
  } else if (spec.action === 'toGrave') {
    for (const iid of picks) {
      const c = g.cards[iid];
      if (!c) continue;
      const land = G.isLand(c);
      delete c.exiledWith;
      G.move(g, iid, 'graveyard');
      if (spec.then) runEffect(g, land ? spec.then.land : spec.then.nonland, ctx);
    }
    return;
  }
  G.log(g, `${src}: ${spec.action === 'spare' ? 'kept' : spec.action} ${names.length ? andList(names) : 'nothing'}.`);
}
