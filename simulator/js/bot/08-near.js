/*
 * The computer opponent (Opp), part 8 of 11: 08-near.js
 *
 * settleNear: the 6–15-cards-left precons' wordings as ones runEffect does (the biggest single
 * rewrite list), then settleIfYouDo, runEffect and countOf.
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';

// The 6–15-cards-left precons (NEAR): their wordings as ones runEffect does.
function settleNear(t, g) {
  // Riddlesmith, Smuggler's Copter, Mask of Memory: "you may draw a card. If you do, discard a card." (you draw, then discard)
  t = t.replace(/^(?:you may )?draw (a card|two cards)\. if you do, discard a card\.?$/i, 'draw $1, then discard a card');
  // Cloudthresher: "it deals 2 damage to each creature with flying and each player"
  t = t.replace(/^(it|this creature) deals (\d+) damage to each creature with flying and each player\.?$/i, '$1 deals $2 damage to each creature with flying. $1 deals $2 damage to each player');
  // Whipflare: "deals 2 damage to each nonartifact creature"
  t = t.replace(/\b(deals \d+ damage to each )non(artifact|land) creature\b/i, '$1non-$2 creature');
  // Heroic Reinforcements: "Until end of turn, creatures you control get +1/+1 and gain haste."
  t = t.replace(/(^|\.\s+)until end of turn, (creatures you control) get ([+-]\d+\/[+-]\d+) and gain ([a-z ]+?)(\.?)$/i, '$1$2 get $3 and gain $4 until end of turn$5');
  // Otharri: "Then create a 2/2 red Rebel creature token that's tapped and attacking for each experience counter you have."
  t = t.replace(/(^|\.\s+)then create an? (\d+\/\d+ [a-z ]+? creature) token that's tapped and attacking for each experience counter you have\.?$/i,
    '$1create X $2 tokens that are tapped and attacking, where X is the number of experience counters you have');
  // Extractor Demon: "you may have target player mill two cards"
  t = t.replace(/^(?:you may )?have target player mill (\w+) cards?\.?$/i, 'target player mills $1 cards');
  // Treacherous Terrain: "deals damage to each opponent equal to the number of lands that player controls"
  t = t.replace(/^(.+?) deals damage to each opponent equal to the number of lands that player controls\.?$/i, '$1 deals X damage to each opponent, where X is the number of lands your opponents control');
  // Temporal Cleansing: "The owner of target nonland permanent puts it into their library second from the top or on the bottom." (the bottom)
  t = t.replace(/^the owner of target nonland permanent puts it into their library second from the top or on the bottom\.?$/i, "put target nonland permanent on the bottom of its owner's library");
  // Key to the City: "Up to one target creature can't be blocked this turn."
  t = t.replace(/^up to one target creature can't be blocked this turn\.?$/i, "target creature can't be blocked this turn");
  // Zaffai: "Zaffai deals 10 damage to an opponent chosen at random." (one opponent)
  t = t.replace(/^(.+?) deals (\d+) damage to an opponent chosen at random\.?$/i, '$1 deals $2 damage to each opponent');
  // Finale of Glory: "If X is 10 or more, also create X 4/4 white Angel creature tokens …"
  t = t.replace(/(^|\.\s+)(if (?:x|\d+) is \d+ or more), also create /i, '$1$2, create ');
  // Cosmos Elixir: "draw a card if your life total is greater than your starting life total. Otherwise, you gain 2 life."
  t = t.replace(/^draw a card if your life total is greater than your starting life total\. otherwise, you gain (\w+) life\.?$/i, 'draw a card if above your starting life, or else gain $1 life');
  // Volcanic Vision: "deals damage equal to that card's mana value to each creature your opponents control"
  t = t.replace(/(^|\.\s+)(.+?) deals damage equal to that card's mana value to each creature your opponents control(\.?)/i, "$1$2 deals X damage to each creature your opponents control, where X is that card's mana value$3");
  // Surgehacker Mech: "it deals damage equal to twice the number of Vehicles you control to target creature or planeswalker an opponent controls"
  t = t.replace(/^(.+?) deals damage equal to twice the number of (.+?) you control to (target .+?)\.?$/i, '$1 deals X damage to $3, where X is twice the number of $2 you control');
  // Eldrazi Monument: "sacrifice a creature. If you can't, sacrifice this artifact."
  t = t.replace(/^sacrifice a creature\. if you can't, sacrifice (this \w+)\.?$/i, 'sacrifice a creature, or else $1');
  // Release to Memory: "Exile target opponent's graveyard. For each creature card exiled this way, create a 1/1 colorless Spirit creature token."
  t = t.replace(/^exile target opponent's graveyard\. for each creature card exiled this way, create an? (\d+\/\d+ [a-z ]+? creature) token\.?$/i, "exile the opponent's graveyard, a $1 token for each creature card");
  // Mulch: "Reveal the top four cards of your library. Put all land cards revealed this way into your hand and the rest into your graveyard."
  t = t.replace(/^reveal the top (\w+) cards of your library\. put all (\w+) cards revealed this way into your hand and the rest into your graveyard\.?$/i, 'reveal the top $1 cards of your library, the $2 cards into your hand and the rest into your graveyard');
  // Raiders' Karve: "look at the top card of your library. If it's a land card, you may put it onto the battlefield tapped."
  t = t.replace(/^look at the top card of your library\. if it's a land card, (?:you may )?put it onto the battlefield tapped\.?$/i, 'the top card of your library onto the battlefield tapped if it\'s a land');
  // Fiery Encore: "When you discard a nonland card this way, Fiery Encore deals damage equal to that card's mana value to target creature or planeswalker."
  t = t.replace(/(^|\.\s+)when you discard a nonland card this way, (.+?) deals damage equal to that card's mana value to (target .+?)(\.?)$/i, "$1$2 deals X damage to $3, where X is the discarded nonland card's mana value$4");
  // Muse Vortex: "Then put the exiled instant and sorcery cards that weren't cast this way into your hand and the rest on the bottom of your library in a random order."
  t = t.replace(/(^|\.\s+)then put the exiled (instant and sorcery) cards that weren't cast this way into your hand and the rest on the bottom of your library in a random order\.?$/i,
    '$1the exiled $2 cards left into your hand, the rest on the bottom');
  // Hexplate Wallbreaker: "if it's the first combat phase of the turn, untap each attacking creature. After this phase, there is an additional combat phase." (both under the "if")
  t = t.replace(/^if it's the first combat phase of the turn, untap each attacking creature\. after this phase, there is an additional combat phase\.?$/i,
    "if it's the first combat phase of the turn, untap all attacking creatures and after this phase, there is an additional combat phase");
  // Primal Growth: "Search … a basic land card, put that card onto the battlefield, then shuffle. If this spell was kicked, instead search your library for up to two basic land cards, …"
  t = t.replace(/^search your library for a basic land card, put that card onto the battlefield, then shuffle\. if this spell was kicked, instead (search your library for up to two basic land cards, put them onto the battlefield, then shuffle)\.?$/i,
    "if this spell wasn't kicked, search your library for a basic land card, put it onto the battlefield, then shuffle. if this spell was kicked, $1");
  // Obuun: "up to one target land you control becomes an X/X Elemental creature with trample and haste until end of turn, where X is Obuun's power. It's still a land."
  t = t.replace(/^up to one target land you control becomes an x\/x (\w+) creature with ([a-z ,]+?) until end of turn, where x is (?:.+?)'s power\. it's still a land\.?$/i,
    'your best land becomes an X/X $1 creature with $2 until end of turn, where X is its power');
  // Embodiment of Insight: "you may have target land you control become a 3/3 Elemental creature with haste until end of turn. It's still a land."
  t = t.replace(/^(?:you may )?have target land you control become an? (\d+)\/(\d+) (\w+) creature with ([a-z ,]+?) until end of turn\. it's still a land\.?$/i, 'your best land becomes a $1/$2 $3 creature with $4 until end of turn');
  // Waker of the Wilds: "Put X +1/+1 counters on target land you control. That land becomes a 0/0 Elemental creature with haste. It's still a land."
  t = t.replace(/^put (x|\d+) \+1\/\+1 counters on target land you control\. that land becomes a 0\/0 (\w+) creature with (\w+)\. it's still a land\.?$/i, 'put $1 +1/+1 counters on your best land, a 0/0 $2 creature with $3 for good');
  // Katsumasa: "Until end of turn, target noncreature artifact you control becomes an artifact creature and gains flying. If it's not a Vehicle, it has base power and toughness 1/1 until end of turn."
  t = t.replace(/^until end of turn, target noncreature artifact you control becomes an artifact creature and gains (\w+)\. if it's not a vehicle, it has base power and toughness (\d+)\/(\d+) until end of turn\.?$/i,
    'your best noncreature artifact becomes an artifact creature with $1 until end of turn, $2/$3 unless a vehicle');
  // Mobilizer Mech: "up to one other target Vehicle you control becomes an artifact creature until end of turn"
  t = t.replace(/^up to one other target vehicle you control becomes an artifact creature until end of turn\.?$/i, 'your best other uncrewed vehicle becomes an artifact creature until end of turn');
  // Armed and Armored: "Vehicles you control become artifact creatures until end of turn. Choose a Dwarf you control. Attach any number of Equipment you control to it."
  t = t.replace(/^vehicles you control become artifact creatures until end of turn\. choose an? (\w+) you control\. attach any number of equipment you control to it\.?$/i, 'your vehicles become artifact creatures until end of turn. attach your equipment to your best $1');
  // Epochrasite: "exile it with three time counters on it and it gains suspend"
  t = t.replace(/^exile it with (\w+) time counters on it and it gains suspend\.?$/i, 'exile this creature with $1 time counters on it');
  // Dance of the Manse: "Return up to X target artifact and/or non-Aura enchantment cards each with mana value X or less from your graveyard to the battlefield. If X is 6 or
  // more, those permanents are 4/4 creatures in addition to their other types."
  t = t.replace(/^return up to (x|\d+) target artifact and\/or non-aura enchantment cards each with mana value \1 or less from your graveyard to the battlefield\. if \1 is (\d+) or more, those permanents are (\d+)\/(\d+) creatures in addition to their other types\.?$/i,
    'return up to $1 artifact and non-aura enchantment cards with mana value $1 or less from your graveyard to the battlefield, $3/$4 creatures if $1 is $2 or more');
  // Angel of Serenity: "exile up to three other target creatures from the battlefield and/or creature cards from graveyards" / "return the exiled cards to their owners' hands"
  t = t.replace(/^(?:you may )?exile up to (\w+) other target creatures from the battlefield and\/or creature cards from graveyards\.?$/i, "exile up to $1 of the opponent's best creatures and creature cards from graveyards, kept with this");
  t = t.replace(/^return the exiled cards to their owners' hands\.?$/i, "return each card exiled with this to its owner's hand");
  // Admonition Angel: "you may exile target nonland permanent other than this creature" / "return all cards exiled with it to the battlefield under their owners' control"
  t = t.replace(/^(?:you may )?exile target nonland permanent other than this creature\.?$/i, "exile the opponent's best nonland permanent, kept with this");
  t = t.replace(/^return all cards exiled with it to the battlefield under their owners' control\.?$/i, "return each card exiled with this to the battlefield under its owner's control");
  // Trove Warden: "exile target permanent card with mana value 3 or less from your graveyard" / "put each permanent card exiled with it onto the battlefield under the control of that card's owner"
  t = t.replace(/^exile target permanent card with mana value (\d+) or less from your graveyard\.?$/i, 'exile your best permanent card with mana value $1 or less from your graveyard, kept with this');
  t = t.replace(/^put each permanent card exiled with it onto the battlefield under the control of that card's owner\.?$/i, "return each card exiled with this to the battlefield under its owner's control");
  // Diabolic Servitude: "exile the creature put onto the battlefield with this enchantment" (the one it returned: bound)
  t = t.replace(/^exile the creature put onto the battlefield with this enchantment\.?$/i, 'exile the creature bound to this');
  // Liquimetal Coating: "Target permanent becomes an artifact in addition to its other types until end of turn." (as Liquimetal Torque's)
  t = t.replace(/^target permanent becomes an artifact in addition to its other types until end of turn\.?$/i, 'your best nonartifact creature is an artifact until end of turn');
  // Goblin Welder: "Choose target artifact a player controls and target artifact card in that player's graveyard. If both targets are still legal as this ability resolves,
  // that player simultaneously sacrifices the artifact and returns the artifact card to the battlefield." (yours: your least useful artifact for your best artifact card)
  t = t.replace(/^choose target artifact a player controls and target artifact card in that player's graveyard\. if both targets are still legal as this ability resolves, that player simultaneously sacrifices the artifact and returns the artifact card to the battlefield\.?$/i,
    'swap your least useful artifact for the best artifact card in your graveyard');
  // Scrap Mastery
  t = t.replace(/^each player exiles all artifact cards from their graveyard, then sacrifices all artifacts they control, then puts all cards they exiled this way onto the battlefield\.?$/i,
    'each player swaps the artifacts they control for the artifact cards in their graveyard');
  // Incite Rebellion: "For each player, Incite Rebellion deals damage to that player and each creature that player controls equal to the number of creatures they control."
  t = t.replace(/^for each player, .+? deals damage to that player and each creature that player controls equal to the number of creatures they control\.?$/i,
    'each player is dealt damage equal to the number of creatures they control, as is each creature they control');
  // Volcanic Offering (one opponent: it picks the second of each)
  t = t.replace(/(^|\.\s+)destroy target nonbasic land you don't control and target nonbasic land of an opponent's choice you don't control(\.?)/i, "$1destroy the opponent's best nonbasic land and the one it picks$2");
  t = t.replace(/(^|\.\s+)(.+?) deals (\d+) damage to target creature you don't control and \3 damage to target creature of an opponent's choice you don't control(\.?)/i, "$1$2 deals $3 damage to the opponent's best creature and the one it picks$4");
  // Search for Glory: "Search your library for a snow permanent card, a legendary card, or a Saga card, …. You gain 1 life for each {S} spent to cast this spell."
  // (a legendary card; no snow mana here)
  t = t.replace(/^search your library for a snow permanent card, a legendary card, or a saga card, reveal it, put it into your hand, then shuffle\. you gain 1 life for each \{s\} spent to cast this spell\.?$/i,
    'search your library for a legendary card, reveal it, put it into your hand, then shuffle');
  // The Book of Exalted Deeds: "Put an enlightened counter on target Angel. It gains "You can't lose the game and your opponents can't win the game."" (an
  // enlightened counter is what it gains it by: grantsOnce's cantLose)
  t = t.replace(/^put an enlightened counter on target angel\. it gains "you can't lose the game and your opponents can't win the game\."(\s*activate only as a sorcery\.?)?$/i, 'put an enlightened counter on target angel.$1');
  // Daxos the Returned: "Create a white and black Spirit enchantment creature token. It has "This creature's power and toughness are each equal to the number of experience counters you have.""
  t = t.replace(/^create a white and black spirit enchantment creature token\. it has "this creature's power and toughness are each equal to the number of experience counters you have\."\.?$/i, 'create a daxos spirit');
  // Sly Instigator: "Until your next turn, target creature an opponent controls can't be blocked. Goad that creature." (one opponent: the weakest, so it's forced to
  // attack you; its "can't be blocked" is left out)
  t = t.replace(/^until your next turn, target creature an opponent controls can't be blocked\. goad that creature\.?$/i, "goad the opponent's weakest creature");
  // Goldwardens' Gambit: "Create five 2/2 red Rebel creature tokens. They gain haste until end of turn. For each of those tokens, you may attach an Equipment you control to it."
  t = t.replace(/^create (\w+) (\d+\/\d+ [a-z ]+? creature) tokens\. they gain haste until end of turn\. for each of those tokens, you may attach an equipment you control to it\.?$/i, 'create $1 $2 tokens with haste until end of turn, each wearing one of your equipment');
  // Dawnbreak Reclaimer: "choose a creature card in an opponent's graveyard, then that player chooses a creature card in your graveyard. You may return those cards …"
  t = t.replace(/^choose a creature card in an opponent's graveyard, then that player chooses a creature card in your graveyard\. you may return those cards to the battlefield under their owners' control\.?$/i, 'trade creature cards from the graveyards back if it helps you');
  // Angel of Destiny: "you and that player each gain that much life" (that much filled in: hitTrigger)
  t = t.replace(/^you and that player each gain (\w+) life\.?$/i, 'you and the opponent each gain $1 life');
  // Jace, Architect of Thought's +1 (as Tamiyo, Seasoned Scholar's)
  t = t.replace(/^until your next turn, whenever a creature an opponent controls attacks, it gets -(\d+)\/-0 until end of turn\.?$/i, 'until your next turn, whenever a creature attacks you or a planeswalker you control, it gets -$1/-0 until end of turn');
  // Jace's −2: "Reveal the top three cards of your library. An opponent separates those cards into two piles. Put one pile into your hand and the other on the bottom of
  // your library in any order." (Opp puts the best card alone; you take the better pile)
  t = t.replace(/^reveal the top (\w+) cards of your library\. an opponent separates those cards into two piles\. put one pile into your hand and the other on the bottom of your library in any order\.?$/i, 'piles of the top $1 cards of your library, the better one into your hand');
  // Jace's −8: "For each player, search that player's library for a nonland card and exile it, then that player shuffles. You may cast those cards without paying their mana costs."
  t = t.replace(/^for each player, search that player's library for a nonland card and exile it, then that player shuffles\. you may cast those cards without paying their mana costs\.?$/i, "cast the best nonland card of each player's library for free");
  // Deluxe Dragster, Diluvian Primordial: "you may cast (up to one) target instant or sorcery card from that player's graveyard without paying its mana cost. If that spell
  // (a spell cast this way) would be put into a graveyard, exile it instead."
  t = t.replace(/^(?:for each opponent, )?(?:you may )?cast (?:up to one )?target instant or sorcery card from that player's graveyard without paying its mana cost\. if (?:that spell|a spell cast this way) would be put into a graveyard, exile it instead\.?$/i,
    "cast an instant or sorcery card from the opponent's graveyard for free, exiled after");
  // Wildfire Devils: "choose a player at random. That player exiles an instant or sorcery card from their graveyard. Copy that card. You may cast the copy without paying its mana cost."
  t = t.replace(/^choose a player at random\. that player exiles an instant or sorcery card from their graveyard\. copy that card\. you may cast the copy without paying its mana cost\.?$/i, "a random player's instant or sorcery card from their graveyard, copied for you to cast free");
  // Gisela: "if you both own and control Gisela and a creature named Bruna, the Fading Light, exile them, then meld them into Brisela, Voice of Nightmares"
  t = t.replace(/^if you both own and control .+? and a creature named (.+?), exile them, then meld them into (.+?)\.?$/i, 'meld this and $1 into $2');
  // Living Lore: "you may sacrifice it to do "you may cast the exiled card without paying its mana cost"" (settleIfYouDo's form)
  t = t.replace(/^(?:you may )?cast the exiled card without paying its mana cost\.?$/i, 'cast the card exiled with this for free');
  // Joyful Stormsculptor: "deals 1 damage to each opponent and each battle they protect" (no battles here)
  t = t.replace(/^(.+? deals \d+ damage to each opponent) and each battle they protect\.?$/i, '$1');
  // Space Beleren (space sculptor: each player's creatures are a sector of their own): +1 nothing can block this turn; −1 your sector; −5 the opponent's
  t = t.replace(/^creatures in each sector can be blocked this turn only by creatures in the same sector\.?$/i, "creatures your opponents control can't block this combat");
  t = t.replace(/^put a \+1\/\+1 counter on each creature in the sector of your choice\.?$/i, 'put a +1/+1 counter on each creature you control');
  t = t.replace(/^destroy all creatures in the sector of your choice\.?$/i, 'destroy all creatures your opponents control');
  // Exchange of Words: "choose two target creatures. For as long as this enchantment remains on the battlefield, exchange the text boxes of those creatures."
  t = t.replace(/^choose two target creatures\. for as long as this enchantment remains on the battlefield, exchange the text boxes of those creatures\.?$/i, "exchange the text boxes of your plainest creature and the opponent's while this stays");
  // Osgir: "Create two tokens that are copies of the exiled card." (its cost's card: exiled as it resolves, X the mana value)
  t = t.replace(/^create two tokens that are copies of the exiled card\.(\s*activate only as a sorcery\.?)?$/i, 'exile an artifact card with mana value X from your graveyard for two token copies.$1');
  // ---- the next seven ----
  // Brass Squire: "Attach target Equipment you control to target creature you control." (your best unattached Equipment on your best creature)
  t = t.replace(/^attach target equipment you control to target creature you control\.?$/i, 'attach your best unattached equipment to your best creature');
  // Flickerwisp
  t = t.replace(/^exile another target permanent\. return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'exile another target permanent until the next end step');
  // Odric, Lunarch Marshal
  t = t.replace(/^creatures you control gain first strike until end of turn if a creature you control has first strike\. the same is true for [a-z ,]+\.?$/i, 'your creatures share their keywords until end of turn');
  // Comet Storm: "Choose any target, then choose another target for each time this spell was kicked. Comet Storm deals X damage to each of them."
  t = t.replace(/^choose any target, then choose another target for each time this spell was kicked\. .+? deals (x|\d+) damage to each of them\.?$/i, 'deal $1 damage to one target and one more for each kick');
  // Dawn Charm's third mode
  t = t.replace(/^counter target spell that targets you\.?$/i, "counter the opponent's spell waiting on the stack if it targets you");
  // Deflecting Palm (the opponent's strongest attacker, else its strongest creature)
  t = t.replace(/^the next time a source of your choice would deal damage to you this turn, prevent that damage\. if damage is prevented this way, .+? deals that much damage to that source's controller\.?$/i, "prevent the damage of the opponent's strongest creature to you this turn, dealing it back to the opponent");
  // Temur Battle Rage (ferocious)
  t = t.replace(/(^|\.\s+)that creature also gains (\w+) until end of turn if you control a creature with power (\d+) or greater(\.?)$/i, '$1if you control a creature with power $3 or greater, that creature gains $2 until end of turn$4');
  // Master Warcraft: "You choose which creatures attack this turn." (none of the opponent's; yours as you like)
  t = t.replace(/(^|\.\s+)you choose which creatures attack this turn(\.?)/i, "$1creatures your opponents control can't attack this turn$2");
  // Wild Ricochet: "You may choose new targets for target instant or sorcery spell. Then copy that spell."
  t = t.replace(/^you may choose new targets for target instant or sorcery spell\. then /i, '');
  // Ring of Thune, Ring of Valkas: "put a +1/+1 counter on equipped creature if it's white"
  t = t.replace(/^put a \+1\/\+1 counter on equipped creature if it's (white|blue|black|red|green)\.?$/i, 'a +1/+1 counter on the $1 equipped creature');
  // Sunforger: "Search your library for a red or white instant card with mana value 4 or less and cast that card without paying its mana cost. Then shuffle."
  t = t.replace(/^search your library for a red or white instant card with mana value (\d+) or less and cast that card without paying its mana cost\. then shuffle\.?$/i, 'unattach this and cast the best red or white instant card with mana value $1 or less from your library for free');
  // Orzhov Advokist: each player may put two +1/+1 counters on a creature they control (you do; Opp doesn't, so it can attack)
  t = t.replace(/^each player may put (\w+) \+1\/\+1 counters on a creature they control\. if a player does, creatures that player controls can't attack you or planeswalkers you control until your next turn\.?$/i, 'put $1 +1/+1 counters on your best creature');
  // Necroplasm
  t = t.replace(/^destroy each creature with mana value equal to the number of \+1\/\+1 counters on (?:this creature|it)\.?$/i, 'destroy each creature with mana value equal to its +1/+1 counters');
  // Reveillark
  t = t.replace(/^return up to (\w+) target creature cards with power (\d+) or less from your graveyard to the battlefield\.?$/i, 'return your $1 best creature cards with power $2 or less from your graveyard to the battlefield');
  // Manifold Insights (one opponent: it picks your cheapest nonland card)
  t = t.replace(/^reveal the top (\w+) cards of your library\. starting with the next opponent in turn order, each opponent chooses a different nonland card from among them\. put the chosen cards into your hand and the rest on the bottom of your library in a random order\.?$/i,
    'the opponent gives you the cheapest nonland card of the top $1 cards of your library');
  // Solidarity of Heroes (strive: one target, your creature with the most +1/+1 counters)
  t = t.replace(/^choose any number of target creatures\. double the number of \+1\/\+1 counters on each of them\.?$/i, 'double the +1/+1 counters on your creature with the most');
  // Grip of Phyresis
  t = t.replace(/^gain control of target equipment, then create a 0\/0 black phyrexian germ creature token and attach that equipment to it\.?$/i, "take the opponent's best equipment onto a 0/0 germ token");
  // Ancient Excavation
  t = t.replace(/^draw cards equal to the number of cards in your hand, then discard a card for each card drawn this way\.?$/i, 'draw as many cards as are in your hand to discard as many');
  // Cauldron of Souls (your creatures)
  t = t.replace(/^choose any number of target creatures\. each of those creatures gains persist until end of turn\.?$/i, 'creatures you control gain persist until end of turn');
  // Nahiri, the Lithomancer
  t = t.replace(/^create a 1\/1 white kor soldier creature token\. you may attach an equipment you control to it\.?$/i, 'create a 1/1 white Kor Soldier creature token. attach your best unattached equipment to it');
  t = t.replace(/^create a colorless equipment artifact token named stoneforged blade\. it has indestructible, "equipped creature gets \+5\/\+5 and has double strike," and equip \{0\}\.?$/i, 'create a stoneforged blade on your best creature');
  // Kemba (its name): "for each Equipment attached to Kemba" (countOf)
  // Adarkar Valkyrie (the opponent's best creature)
  t = t.replace(/^when target creature other than this creature dies this turn, return that card to the battlefield under your control\.?$/i, "the opponent's best creature comes to you if it dies this turn");
  // Twilight Shepherd
  t = t.replace(/^return to your hand all cards in your graveyard that were put there from the battlefield this turn\.?$/i, 'return to your hand the cards that went to your graveyard from the battlefield this turn');
  // Angel of the Dire Hour
  t = t.replace(/^if you cast it from your hand, exile all attacking creatures\.?$/i, 'if you cast it from your hand, exile every attacking creature');
  // Oblation (the opponent's best nonland permanent)
  t = t.replace(/^the owner of target nonland permanent shuffles it into their library, then draws two cards\.?$/i, "shuffle the opponent's best nonland permanent into its library for two cards it draws");
  // Wing Shards, Consuming Vapors
  t = t.replace(/^target player sacrifices an attacking creature of their choice\.?$/i, 'the opponent sacrifices an attacking creature of its choice');
  t = t.replace(/^target player sacrifices a creature of their choice\. you gain life equal to that creature's toughness\.?$/i, "the opponent sacrifices a creature of its choice for its toughness in life");
  // Benevolent Offering (one opponent)
  t = t.replace(/^choose an opponent\. you and that player each create (\w+) (\d+\/\d+ [a-z ]+? creature) tokens with ([a-z]+)\.\s*choose an opponent\. you gain (\d+) life for each creature you control and that player gains \4 life for each creature they control\.?$/i,
    'you and the opponent each create $1 $2 tokens with $3. you and the opponent each gain $4 life for each creature they control');
  // Comeuppance (combat: the creatures attacking you are dealt their own damage)
  t = t.replace(/^prevent all damage that would be dealt to you and planeswalkers you control this turn by sources you don't control\. if damage from a creature source is prevented this way, .+? deals that much damage to that creature\. if damage from a noncreature source is prevented this way, .+? deals that much damage to the source's controller\.?$/i,
    'prevent combat damage to you this turn, the attackers dealt their own damage');
  // Strata Scythe (imprint): the land with the most copies on the battlefield
  t = t.replace(/^search your library for a land card, exile it, then shuffle\.?$/i, 'exile the land card from your library that shares a name with the most lands, kept with this');
  // Armory Automaton
  t = t.replace(/^(?:you may )?attach any number of target equipment to it\.?$/i, 'attach your equipment to this creature');
  // Trinket Mage
  t = t.replace(/^(?:you may )?search your library for an artifact card with mana value (\d+) or less, reveal that card, put it into your hand, then shuffle\.?$/i, 'put the best artifact card with mana value $1 or less from your library into your hand');
  // Magus of the Will
  t = t.replace(/^until end of turn, you may play lands and cast spells from your graveyard\. if a card would be put into your graveyard from anywhere this turn, exile that card instead\.?$/i, 'play from your graveyard this turn, exiling what would go there');
  // Sydri
  t = t.replace(/^target noncreature artifact becomes an artifact creature with power and toughness each equal to its mana value until end of turn\.?$/i, 'your costliest noncreature artifact becomes an artifact creature with power and toughness equal to its mana value until end of turn');
  // Godo
  t = t.replace(/^untap it and all (\w+?) you control\. after this phase, there is an additional combat phase\.?$/i, 'untap this creature. untap all $1 you control. after this phase, there is an additional combat phase');
  // Parting Thoughts: "You draw X cards and you lose X life, where X is the number of counters on that creature."
  t = t.replace(/(^|\.\s+)you draw x cards and you lose x life, where x is the number of counters on that creature(\.?)$/i, '$1draw X cards, where X is the number of counters on that creature. lose X life, where X is the number of counters on that creature$2');
  // Read the Runes: "For each card drawn this way, discard a card unless you sacrifice a permanent." (discards)
  t = t.replace(/^draw (x|\d+) cards\. for each card drawn this way, discard a card unless you sacrifice a permanent\.?$/i, 'draw $1 cards. discard $1 cards');
  // Trial
  t = t.replace(/(^|\.\s+)return all creatures blocking or blocked by target creature to their owner's hand(\.?)(?=\s|$)/i, "$1return the opponent's blocking creatures to their owner's hand$2");
  // Strefan: "you may sacrifice two Blood tokens. If you do, you may put a Vampire card from your hand onto the battlefield tapped and attacking. It gains indestructible until end of turn."
  t = t.replace(/^(?:you may )?sacrifice two blood tokens\. if you do, (?:you may )?put a (\w+) card from your hand onto the battlefield tapped and attacking\. it gains (\w+) until end of turn\.?$/i, 'two blood tokens for a $1 from your hand, tapped and attacking with $2');
  // Shadowgrange Archfiend
  t = t.replace(/^each opponent sacrifices a creature with the greatest power among creatures they control\. you gain life equal to the greatest power among creatures sacrificed this way\.?$/i, 'the opponent sacrifices its strongest creature for its power in life');
  // Malakir Bloodwitch
  t = t.replace(/^each opponent loses life equal to the number of (\w+?)s you control\. you gain life equal to the life lost this way\.?$/i, 'each opponent loses X life and you gain X life, where X is the number of $1s you control');
  // Anje's Ravager
  t = t.replace(/^discard your hand, then draw (\w+) cards\.?$/i, 'discard your hand to draw $1 cards');
  // Predators' Hour
  t = t.replace(/^until end of turn, creatures you control gain menace and "whenever this creature deals combat damage to a player, exile the top card of that player's library face down\. you may look at and play that card for as long as it remains exiled, and you may spend mana as though it were mana of any color to cast that spell\."\.?$/i,
    "creatures you control gain menace until end of turn and steal a card with each hit");
  // Imposing Grandeur
  t = t.replace(/^each player may discard their hand and draw cards equal to the greatest mana value of a commander they own on the battlefield or in the command zone\.?$/i, 'each player may trade their hand for cards equal to their commander\'s mana value');
  // Sinister Waltz
  t = t.replace(/^choose three target creature cards in your graveyard\. return two of them at random to the battlefield and put the other on the bottom of your library\.?$/i, 'two of your three best creature cards in your graveyard at random to the battlefield, the other to the bottom');
  // Avacyn's Judgment: its madness X is left out (2 damage)
  t = t.replace(/(^|\.\s+)if this spell's madness cost was paid, it deals x damage divided as you choose among those permanents and\/or players instead\.?$/i, '$1');
  // Mob Rule's modes
  t = t.replace(/^gain control of all creatures with power (\d+) or (greater|less) until end of turn\. untap those creatures\. they gain haste until end of turn\.?$/i, 'gain control of all creatures with power $1 or $2 until end of turn, untapped with haste');
  // Urge to Feed: "You may tap any number of untapped Vampire creatures you control. If you do, put a +1/+1 counter on each of those Vampires." (on the opponent's turn)
  t = t.replace(/(^|\.\s+)you may tap any number of untapped (\w+) creatures you control\. if you do, put a \+1\/\+1 counter on each of those \w+(\.?)$/i, '$1tap your untapped $2s for a +1/+1 counter each on the opponent\'s turn$3');
  // Licia: "Activate only during your turn and only once each turn."
  t = t.replace(/(^|\.\s+)activate only during your turn and only once each turn\.?$/i, '$1activate only once each turn');
  // Dark Impostor: "Exile target creature and put a +1/+1 counter on this creature." (the opponent's best, kept with it)
  t = t.replace(/^exile target creature and put a \+1\/\+1 counter on this creature\.?$/i, "exile the opponent's best creature, kept with this. put a +1/+1 counter on this creature");
  // Kheru Mind-Eater
  t = t.replace(/^that player exiles a card from their hand face down\.?$/i, 'the opponent exiles a card from its hand face down for you');
  // Vein Drinker
  t = t.replace(/^(?:this creature|.+?) deals damage equal to its power to target creature\. that creature deals damage equal to its power to (?:this creature|.+?)\.?$/i, "this creature fights target creature you don't control");
  // Bloodhusk Ritualist: "target opponent discards a card for each time it was kicked"
  t = t.replace(/^target opponent discards a card for each time it was kicked\.?$/i, 'target opponent discards X cards, where X is the number of times it was kicked');
  // Disrupt Decorum
  t = t.replace(/^goad all creatures you don't control\.?$/i, 'goad all creatures your opponents control');
  // Kindred Charge
  t = t.replace(/^choose a creature type\. for each creature you control of the chosen type, create a token that's a copy of that creature\. those tokens gain haste\. exile them at the beginning of the next end step\.?$/i, 'hasty token copies of your creatures of your most common type until the end step');
  // Blood Tribute
  t = t.replace(/^target opponent loses half their life, rounded up\. if this spell was kicked, you gain life equal to the life lost this way\.?$/i, 'the opponent loses half its life rounded up, which you gain if this spell was kicked');
  // Bloodlord of Vaasgoth: "it gains bloodthirst 3" (the spell cast)
  // ---- Silverquill Statement, Feline Ferocity, Coven Counters ----
  // Gideon, Champion of Justice
  t = t.replace(/^put a loyalty counter on (?:gideon|this planeswalker|.+?) for each creature target opponent controls\.?$/i, 'put X loyalty counters on this planeswalker, where X is the number of creatures your opponents control');
  t = t.replace(/^until end of turn, (?:gideon|.+?) becomes a human soldier creature with power and toughness each equal to the number of loyalty counters on him and gains indestructible\. he's still a planeswalker\. prevent all damage that would be dealt to him this turn\.?$/i, 'this planeswalker becomes an indestructible human soldier creature with power and toughness equal to its loyalty until end of turn');
  // Guardian Archon: "You and target permanent you control each gain protection from the chosen player until end of turn. Activate only once." (your best creature: protection from each color)
  t = t.replace(/^you and target permanent you control each gain protection from the chosen player until end of turn\.(?:\s*activate only once\.?)?$/i, 'your best creature gains protection from each color until end of turn, once');
  // Scholarship Sponsor
  t = t.replace(/^each player who controls fewer lands than the player who controls the most lands searches their library for a number of basic land cards less than or equal to the difference, puts those cards onto the battlefield tapped, then shuffles\.?$/i, 'each player behind on lands catches up with basic lands, tapped');
  // Author of Shadows
  t = t.replace(/^exile all opponents' graveyards\. choose a nonland card exiled this way\. you may cast that card for as long as it remains exiled, and you may spend mana as though it were mana of any color to cast that spell\.?$/i, "exile the opponent's graveyard, its best nonland card yours to cast with any mana");
  // Boreas Charger
  t = t.replace(/^choose an opponent who controls more lands than you\. search your library for a number of plains cards equal to the difference, reveal those cards, put one of them onto the battlefield tapped and the rest into your hand, then shuffle\.?$/i, 'plains for the lands you are behind, one tapped onto the battlefield, the rest into your hand');
  // Deathbringer Liege
  t = t.replace(/^destroy target creature if it's tapped\.?$/i, "destroy the opponent's best tapped creature");
  // Stinging Study
  t = t.replace(/^you draw x cards and you lose x life, where x is (the mana value of a commander you own on the battlefield or in the command zone)\.?$/i, 'draw X cards, where X is $1. lose X life, where X is $1');
  // Tempting Contract (Opp always takes the Treasure)
  t = t.replace(/^each opponent may create a treasure token\. for each opponent who does, you create a treasure token\.?$/i, 'you and the opponent each create a treasure token');
  // Pendant of Prosperity: its owner's half
  t = t.replace(/^draw a card, then you may put a land card from your hand onto the battlefield\. this artifact's owner draws a card, then that player may put a land card from their hand onto the battlefield\.?$/i, 'you and its owner each draw a card and may put a land from hand onto the battlefield');
  // Victory Chimes, Spectral Searchlight (you)
  t = t.replace(/^a player of your choice adds \{c\}\.?$/i, 'add {C}');
  t = t.replace(/^choose a player\. that player adds one mana of any color they choose\.?$/i, 'add one mana of any color');
  // Nazahn
  t = t.replace(/^search your library for an equipment card and reveal it\. if you reveal a card named (.+?) this way, put it onto the battlefield\. otherwise, put that card into your hand\. then shuffle\.?$/i, 'find your best equipment, $1 onto the battlefield, any other into your hand');
  // Mirri, Weatherlight Duelist (only the opponent's strongest creature may block)
  t = t.replace(/^each opponent can't block with more than one creature this combat\.?$/i, "only the opponent's strongest creature can block this combat");
  // Balan: "Attach all Equipment you control to Balan."
  t = t.replace(/^attach all equipment you control to (?:this creature|.+?)\.?$/i, 'attach your equipment to this creature');
  // Jareth (the opponent's main color)
  t = t.replace(/^(?:this creature|.+?) gains protection from the colou?r of your choice until end of turn\.?$/i, "this creature gains protection from the opponent's main color until end of turn");
  // Taj-Nar Swordsmith: "you may pay {X}. If you do, search your library for an Equipment card with mana value X or less, put that card onto the battlefield, then shuffle." (all the mana you can spare)
  t = t.replace(/^(?:you may )?pay \{x\}\. if you do, search your library for an equipment card with mana value x or less, put that card onto the battlefield, then shuffle\.?$/i, 'pay what you can for the best equipment that costs that much or less from your library onto the battlefield');
  t = t.replace(/^(?:you may )?pay \{x\} to do "search your library for an equipment card with mana value x or less, put that card onto the battlefield, then shuffle"\.?$/i, 'pay what you can for the best equipment that costs that much or less from your library onto the battlefield');
  // Traverse the Outlands, Celebrate the Harvest
  t = t.replace(/^search your library for up to x basic land cards, where x is (the greatest power among creatures you control|the number of different powers among creatures you control)\. put those cards onto the battlefield tapped, then shuffle\.?$/i, 'basic lands onto the battlefield tapped, as many as $1');
  // Divine Reckoning
  t = t.replace(/^each player chooses a creature they control\. destroy the rest\.?$/i, 'each player keeps their best creature, the rest destroyed');
  // Soul's Majesty
  t = t.replace(/^draw cards equal to the power of target creature you control\.?$/i, 'draw cards equal to the power of your strongest creature');
  // Nissa's Pilgrimage (spell mastery: three)
  t = t.replace(/^search your library for up to two basic forest cards, reveal those cards, and put one onto the battlefield tapped and the rest into your hand\. then shuffle\.\s*if there are two or more instant and\/or sorcery cards in your graveyard, search your library for up to three basic forest cards instead of two\.?$/i, 'forests, one tapped onto the battlefield and the rest into your hand, three with spell mastery else two');
  // Grappling Hook
  t = t.replace(/^(?:you may )?have target creature block it this turn if able\.?$/i, 'target creature blocks this turn if able');
  // Wild Beastmaster
  t = t.replace(/^each other creature you control gets \+x\/\+x until end of turn, where x is this creature's power\.?$/i, 'other creatures you control get +X/+X until end of turn, where X is its power');
  // Biogenic Upgrade (all three on your best creature)
  t = t.replace(/^distribute three \+1\/\+1 counters among one, two, or three target creatures, then double the number of \+1\/\+1 counters on each of those creatures\.?$/i, 'three +1/+1 counters on your best creature to be doubled with the rest');
  // Celestial Judgment (one creature of each power kept: yours first, the best)
  t = t.replace(/^for each different power among creatures on the battlefield, choose a creature with that power\. destroy each creature not chosen this way\.?$/i, 'keep one creature of each power, the rest destroyed');
  // Sigarda's Vanguard, Sigardian Zealot (your best creature of each power)
  t = t.replace(/^choose any number of creatures with different powers\. those creatures gain ([a-z ]+) until end of turn\.?$/i, 'your best creature of each power gains $1 until end of turn');
  t = t.replace(/^choose any number of creatures with different powers\. each of them gets \+x\/\+x and gains ([a-z ]+) until end of turn, where x is this creature's power\.?$/i, 'your best creature of each power gets this creature\'s power as +X/+X with $1 until end of turn');
  // Wall of Mourning
  t = t.replace(/^exile a card from the top of your library face down for each opponent you have\.?$/i, 'exile the top card of your library face down, kept with this');
  t = t.replace(/(^|\.\s+)put a card exiled with this creature into its owner's hand(\.?)$/i, '$1return a card exiled with this to its owner\'s hand$2');
  // Kurbis (indestructible for the turn)
  t = t.replace(/^prevent all damage that would be dealt this turn to another target creature with a \+1\/\+1 counter on it\.?$/i, 'your best other creature with a +1/+1 counter gains indestructible until end of turn');
  // Ruinous Intrusion
  t = t.replace(/^exile target artifact or enchantment\. put x \+1\/\+1 counters on target creature you control, where x is the mana value of the permanent exiled this way\.?$/i, "exile the opponent's best artifact or enchantment for its mana value in +1/+1 counters on your best creature");
  // Moonsilver Key
  t = t.replace(/^search your library for an artifact card with a mana ability or a basic land card, reveal it, put it into your hand, then shuffle\.?$/i, 'find a mana artifact or a basic land from your library');
  // Magister of Worth's grace
  // ---- Ahoy Mateys, Grand Larceny, Scrappy Survivors ----
  // Admiral Brass: "It has base power and toughness 4/4." (the card it returned)
  t = t.replace(/(^|\.\s+)it has base power and toughness (\d+)\/(\d+)(\.?)/i, '$1that card has base power and toughness $2/$3$4');
  // Storm Fleet Negotiator (parley)
  t = t.replace(/^each player reveals the top card of their library\. for each nonland card revealed this way, you create an? (\w+) token\. then each player draws a card\.?$/i, 'parley for $1 tokens');
  // The Grim Captain's Locker (escape read as: castable from the graveyard this turn)
  t = t.replace(/^until end of turn, each creature card in your graveyard gains "escape—(?:\{[^}]+\})+, exile four other cards from your graveyard\."\.?$/i, 'your creature cards are castable from your graveyard this turn');
  // Arm-Mounted Anchor
  t = t.replace(/(^|\.\s+)then discard two cards unless you discard a (\w+) card(\.?)$/i, '$1discard a $2 card or else two cards$3');
  // Evacuation
  t = t.replace(/^return all creatures to their owners' hands\.?$/i, 'return every creature to its owner\'s hand');
  // Blood Money
  t = t.replace(/^destroy all creatures\. for each nontoken creature destroyed this way, you create a tapped treasure token\.?$/i, 'destroy all creatures for a tapped treasure per nontoken one');
  // Dire Fleet Ravager
  t = t.replace(/^each player loses a third of their life, rounded up\.?$/i, 'each player loses a third of their life rounded up');
  // Coercive Recruiter
  t = t.replace(/(^|\.\s+)until end of turn, it gains haste and becomes a (\w+) in addition to its other types(\.?)$/i, '$1the creature you took gains haste and is a $2$3');
  // Dire Fleet Daredevil
  t = t.replace(/^exile target instant or sorcery card from an opponent's graveyard\. you may cast it this turn, and mana of any type can be spent to cast that spell\. if that spell would be put into a graveyard, exile it instead\.?$/i, "take the opponent's best instant or sorcery card from its graveyard to cast this turn with any mana, exiled after");
  // Kari Zev
  t = t.replace(/^create (\w+), a legendary (\d+)\/(\d+) (\w+) (\w+) creature token\. \1 enters tapped and attacking\. exile that token at end of combat\.?$/i, 'create $1, a $2/$3 $4 $5 token attacking until end of combat');
  // Port Razer
  t = t.replace(/^untap each creature you control\. after this phase, there is an additional combat phase\.?$/i, 'untap all creatures you control. after this phase, there is an additional combat phase');
  // Admiral Beckett Brass
  t = t.replace(/^gain control of target nonland permanent controlled by a player who was dealt combat damage by three or more (\w+?)s this turn\.?$/i, "take the opponent's best nonland permanent if three or more $1s hit it this turn");
  // King Narfi's Betrayal
  t = t.replace(/(^|\.\s+)then you may exile a creature or planeswalker card from each graveyard(\.?)$/i, '$1exile the best creature or planeswalker card from each graveyard, kept with this$2');
  t = t.replace(/^until end of turn, you may cast spells from among cards exiled with this saga, and you may spend mana as though it were mana of any color to cast those spells\.?$/i, 'the cards exiled with this are castable this turn with any mana');
  // Zara
  t = t.replace(/^look at defending player's hand\. you may put a creature card from it onto the battlefield under your control tapped and attacking that player or a planeswalker they control\. return that creature to its owner's hand at the beginning of the next end step\.?$/i, "the opponent's best creature card in hand joins your attack until the end step");
  // Icon of Ancestry
  t = t.replace(/^look at the top three cards of your library\. you may reveal a creature card of the chosen type from among them and put it into your hand\. put the rest on the bottom of your library in a random order\.?$/i, 'a creature card of the chosen type from the top three cards of your library into your hand');
  // Departed Deckhand: "Another target creature you control can't be blocked this turn except by Spirits."
  t = t.replace(/^another target creature you control can't be blocked this turn except by (\w+?)s\.?$/i, 'your best other creature can only be blocked by $1s this turn');
  // Ghost of Ramirez DePietro
  t = t.replace(/^choose up to one target card in a graveyard that was discarded or put there from a library this turn\. put that card into its owner's hand\.?$/i, 'your best card discarded or milled this turn back to your hand');
  // Merchant Raiders
  t = t.replace(/^tap up to one target creature\. that creature doesn't untap during its controller's untap step for as long as you control this creature\.?$/i, "tap and hold the opponent's best creature while this stays");
  t = t.replace(/(^|\.\s+)that creature doesn't untap during its controller's untap step for as long as you control (?:this creature|.+?)(\.?)$/i, "$1hold that creature while this stays$2");
  // Siren Stormtamer
  t = t.replace(/^counter target spell or ability that targets you or a creature you control\.?$/i, "counter the opponent's spell waiting on the stack if it targets you");
  // Ramirez DePietro, Gonti, Dream-Thief's Bandana, Brainstealer Dragon: the top card of the opponent's library, theirs no more
  t = t.replace(/^exile the top card of that player's library\. you may cast that card for as long as it remains exiled\.?$/i, "steal the top card of the opponent's library to play while exiled");
  t = t.replace(/^look at the top card of (?:that player's|their) library, then exile it face down\. (?:you may play that card for as long as it remains exiled, and mana of any type can be spent to cast that spell|for as long as it remains exiled, you may play it, and mana of any type can be spent to cast that spell)\.?$/i, "steal the top card of the opponent's library to play while exiled with any mana");
  t = t.replace(/^exile the top card of each opponent's library\. you may play those cards for as long as they remain exiled\. if you cast a spell this way, you may spend mana as though it were mana of any color to cast it\.?$/i, "steal the top card of the opponent's library to play while exiled with any mana");
  // Thieving Skydiver
  t = t.replace(/(^|\.\s+)if that artifact is an equipment, attach it to this creature(\.?)$/i, '$1attach the artifact you took to this creature if it\'s an equipment$2');
  // Timestream Navigator's cost (its effect does it)
  // Stolen Goods
  t = t.replace(/^target opponent exiles cards from the top of their library until they exile a nonland card\. until end of turn, you may cast that card without paying its mana cost\.?$/i, "steal the opponent's next nonland card from its library to cast free this turn");
  // Arcane Heist (cipher left out)
  t = t.replace(/^you may cast target instant or sorcery card from an opponent's graveyard without paying its mana cost\. if that spell would be put into their graveyard, exile it instead\.(?:\s*cipher\.?)?$/i, "cast an instant or sorcery card from the opponent's graveyard for free, exiled after");
  // Smirking Spelljacker
  t = t.replace(/^exile target spell an opponent controls\.?$/i, "exile the opponent's spell waiting on the stack, kept with this");
  t = t.replace(/^if a card is exiled with it, (?:you may )?cast the exiled card without paying its mana cost\.?$/i, 'if a card is exiled with it, cast the card exiled with this for free');
  // Gonti, Lord of Luxury
  t = t.replace(/^look at the top four cards of target opponent's library, exile one of them face down, then put the rest on the bottom of that library in a random order\. you may cast that card for as long as it remains exiled, and mana of any type can be spent to cast that spell\.?$/i, "steal the best of the top four cards of the opponent's library to cast while exiled with any mana");
  // Brainstealer Dragon: "they lose life equal to its mana value" (nearEnters)
  // Thieving Amalgam: "its owner loses 2 life" (nearDied)
  // Orochi Soul-Reaver
  t = t.replace(/^create a treasure token and manifest the top card of that player's library\.?$/i, "create a treasure token. manifest the top card of the opponent's library");
  t = t.replace(/^you manifest the top card of that player's library\.?$/i, "manifest the top card of the opponent's library");
  // Thieving Varmint
  t = t.replace(/(^|\.\s+)spend this mana only to cast spells you don't own\.?$/i, '$1');
  // Heartless Conscription
  t = t.replace(/^exile all creatures\. for each card exiled this way, you may play that card for as long as it remains exiled, and mana of any type can be spent to cast that spell\. exile .+?\.?$/i, 'exile all creatures, yours to play while exiled with any mana');
  // Nashi (life: its mana value paid now)
  t = t.replace(/^exile the top card of each player's library\. until end of turn, you may play one of those cards\. if you cast a spell this way, pay life equal to its mana value rather than paying its mana cost\.?$/i, 'the better top card of the two libraries, playable this turn for life');
  // Savvy Trader
  t = t.replace(/^exile target permanent card from your graveyard\. you may play that card for as long as it remains exiled\.?$/i, 'your best permanent card from your graveyard, playable from exile');
  // Tower Winder
  t = t.replace(/^search your library and\/or graveyard for a card named (.+?), reveal it, and put it into your hand\. if you search your library this way, shuffle\.?$/i, 'find $1 in your library or graveyard');
  // Cazur, Edric: done in combatDamage
  // Silent-Blade Oni
  t = t.replace(/^look at that player's hand\. you may cast a spell from among those cards without paying its mana cost\.?$/i, "cast the best spell from the opponent's hand for free");
  // Fallen Shinobi
  t = t.replace(/^that player exiles the top two cards of their library\. until end of turn, you may play those cards without paying their mana costs\.?$/i, "steal the top two cards of the opponent's library to play free this turn");
  // Siphon Insight
  t = t.replace(/^look at the top two cards of target opponent's library\. exile one of them face down and put the other on the bottom of that library\. you may play the exiled card for as long as it remains exiled, and you may spend mana as though it were mana of any color to cast that spell\.?$/i, "steal the better of the top two cards of the opponent's library to play while exiled with any mana");
  // Extract Brain
  t = t.replace(/^target opponent chooses (x|\d+) cards from their hand\. look at those cards\. you may cast a spell from among them without paying its mana cost\.?$/i, "the opponent shows its $1 cheapest cards; cast the best for free");
  // Villainous Wealth
  t = t.replace(/^target opponent exiles the top (x|\d+) cards of their library\. you may cast any number of spells with mana value \1 or less from among them without paying their mana costs\.?$/i, "cast the spells with mana value $1 or less among the top $1 cards of the opponent's library for free");
  // Plasm Capture (as Mana Drain's mana)
  // Bladegriff Prototype
  t = t.replace(/^destroy target nonland permanent of that player's choice that one of your opponents controls\.?$/i, "the opponent destroys its least useful nonland permanent");
  // Oblivion Sower
  t = t.replace(/^target opponent exiles the top four cards of their library, then you may put any number of land cards that player owns from exile onto the battlefield under your control\.?$/i, "take the lands among the top four cards of the opponent's library");
  // Void Attendant's cost (its effect does it)
  // Preston Garvey
  t = t.replace(/^create a green aura enchantment token named settlement attached to up to one target land you control\. it has enchant land and "enchanted land has '\{t\}: add one mana of any color\.'"\.?$/i, 'a settlement on your best land');
  t = t.replace(/^untap each enchanted permanent you control\.?$/i, 'untap your enchanted permanents');
  // Codsworth
  t = t.replace(/^attach target aura or equipment you control to target creature you control\.?$/i, 'attach your best unattached equipment to your best creature');
  // Pre-War Formalwear
  t = t.replace(/^return target creature card with mana value (\d+) or less from your graveyard to the battlefield and attach this equipment to it\.?$/i, 'return your best creature card with mana value $1 or less from your graveyard wearing this');
  // Vault 101: Birthday Party II, III
  t = t.replace(/^(?:you may )?put an aura or equipment card from your hand or graveyard onto the battlefield\. if an equipment is put onto the battlefield this way, you may attach it to a creature you control\.?$/i, 'your best aura or equipment from hand or graveyard onto the battlefield, on your best creature');
  // Grim Reaper's Sprint
  t = t.replace(/^untap each creature you control\. if it's your main phase, there is an additional combat phase after this phase\.?$/i, "untap all creatures you control. if it's your main phase, there is an additional combat phase after this phase");
  // Junk Jet
  t = t.replace(/^double equipped creature's power until end of turn\.?$/i, "the equipped creature's power doubles until end of turn");
  // Megaton's Fate (rad counters: radiation)
  t = t.replace(/^(.+?) deals (\d+) damage to each creature\. each player gets (\w+) rad counters\.?$/i, '$1 deals $2 damage to each creature. each player gets $3 rad counters');
  // Vault 21: House Gambit III
  t = t.replace(/^reveal up to five nonland cards from your hand\. for each of those cards that has the same mana value as another card revealed this way, create a treasure token\.?$/i, 'treasures for the nonland cards in your hand that share a mana value');
  // Animal Friend
  t = t.replace(/^create a 1\/1 green squirrel creature token\. put a \+1\/\+1 counter on that token for each aura and equipment attached to this creature other than (.+?)\.?$/i, 'create a 1/1 green squirrel with a counter for each other aura and equipment on this creature');
  // Armory Paladin
  t = t.replace(/(^|\.\s+)you may play that card until the end of your next turn(\.?)$/i, '$1until the end of your next turn, you may play that card$2');
  // Cait
  t = t.replace(/^you and defending player each draw a card, then discard a card\. put two \+1\/\+1 counters on (?:cait|this creature|.+?) if you discarded the card with the greatest mana value among those cards or tied for greatest\.?$/i, 'you and the opponent each loot, two counters on this if yours was the costlier');
  // Cass
  t = t.replace(/^if it was enchanted or equipped, return any number of aura cards that were attached to it from your graveyard to the battlefield attached to target creature, then attach any number of equipment that were attached to it to that creature\.?$/i, 'its auras and equipment move to your best creature');
  // Inventory Management
  t = t.replace(/^for each aura and equipment you control, you may attach it to a creature you control\.?$/i, 'attach your equipment to your best creature');
  // Moira Brown
  t = t.replace(/^create a colorless book equipment artifact token named (.+?) with "equipped creature gets \+1\/\+1 for each quest counter among permanents you control" and equip \{(\d+)\}\.?$/i, 'create a $1 guide with equip $2');
  // Three Dog
  t = t.replace(/^(?:you may )?pay \{(\d+)\} and sacrifice an aura attached to (?:three dog|this creature|.+?)\. when you sacrifice an aura this way, for each other attacking creature you control, create a token that's a copy of that aura attached to that creature\.?$/i, 'pay {$1} to spread an aura on this to your other attackers');
  // Pip-Boy 3000
  t = t.replace(/^put a \+1\/\+1 counter on that creature\.?$/i, 'put a +1/+1 counter on the equipped creature');
  // Single Combat
  t = t.replace(/^each player chooses a creature or planeswalker they control, then sacrifices the rest\. players can't cast creature or planeswalker spells until the end of your next turn\.?$/i, 'each player sacrifices all but their best creature or planeswalker, no creature spells until your next turn ends');
  // Commander Sofia Daguerre
  t = t.replace(/(^|\.\s+)that permanent's controller creates an? (\w+) token(\.?)$/i, '$1that permanent\'s controller creates a $2 artifact token$3');
  // Acquired Mutation
  t = t.replace(/^defending player gets (\w+) rad counters\.?$/i, 'the opponent gets $1 rad counters');
  // Ian the Reckless
  t = t.replace(/^if it's modified, (?:you may )?have it deal damage equal to its power to you and any target\.?$/i, "if it's modified, it deals its power in damage to you and to the opponent");
  // Bighorner Rancher
  t = t.replace(/^add an amount of \{g\} equal to the greatest power among creatures you control\.?$/i, 'add {G} for the greatest power among creatures you control');
  // Well Rested
  t = t.replace(/^put two \+1\/\+1 counters on it, then you gain (\d+) life and draw a card\.?$/i, 'put two +1/+1 counters on this creature. you gain $1 life. draw a card');
  // Agility Bobblehead
  t = t.replace(/^up to x target creatures you control each gain haste until end of turn and can't be blocked this turn except by creatures with haste, where x is the number of bobbleheads you control as you activate this ability\.?$/i, 'your X best creatures gain haste and evade all but hasty creatures this turn, where X is the number of bobbleheads you control');
  // Perception Bobblehead
  t = t.replace(/^look at the top (x|\d+) cards of your library, where x is the number of bobbleheads you control\. you may cast a spell with mana value (\d+) or less from among them without paying its mana cost\. put the rest on the bottom of your library in a random order\.?$/i, 'cast the best spell with mana value $2 or less among the top X cards of your library for free, where X is the number of bobbleheads you control');
  // Roadside Reliquary
  t = t.replace(/^draw a card if you control an artifact\. draw a card if you control an enchantment\.?$/i, 'draw a card for artifacts and one for enchantments you control');
  // ---- Political Puppets ----
  // Spurnmage Advocate (the opponent's two cheapest cards)
  t = t.replace(/^return two target cards from an opponent's graveyard to their hand\.\s*/i, "return the opponent's two cheapest graveyard cards to its hand. ");
  // Nin, the Pain Artist
  t = t.replace(/(^|\.\s+)that creature's controller draws (x|\d+) cards(\.?)$/i, "$1that creature's controller draws $2 cards for it$3");
  // Azorius Guildmage
  t = t.replace(/^counter target activated ability\.?$/i, 'counter target activated or triggered ability');
  // Court Hussar
  t = t.replace(/^look at the top (\w+) cards of your library, then put one of them into your hand and the rest on the bottom of your library in any order\.?$/i, 'the best of the top $1 cards of your library into your hand, the rest on the bottom');
  // Gomazoa (the opponent's strongest attacker)
  t = t.replace(/^put this creature and each creature it's blocking on top of their owners' libraries, then those players shuffle\.?$/i, "shuffle this creature and the attacker it blocks into their owners' libraries");
  // Vedalken Plotter
  t = t.replace(/^exchange control of target land you control and target land an opponent controls\.?$/i, "swap your least useful land for the opponent's best land");
  // Brion Stoutarm
  t = t.replace(/^(.+?) deals damage equal to the sacrificed creature's power to target player or planeswalker\.?$/i, "$1 deals X damage to each opponent, where X is the sacrificed creature's power");
  // Ruhan of the Fomori (one opponent)
  t = t.replace(/^choose an opponent at random\. (?:this creature|.+?) attacks that player this combat if able\.?$/i, 'this creature attacks this combat if able');
  // Chromeshell Crab
  t = t.replace(/^(?:you may )?exchange control of target creature you control and target creature an opponent controls\.?$/i, "swap your weakest creature for the opponent's best creature");
  // Dominus of Fealty
  t = t.replace(/^(?:you may )?gain control of target permanent until end of turn\. if you do, untap it and it gains haste until end of turn\.?$/i, "take the opponent's best creature until end of turn, untapped with haste");
  // Arbiter of Knollridge
  t = t.replace(/^each player's life total becomes the highest life total among all players\.?$/i, "each player's life becomes the highest");
  // Breath of Darigaaz
  t = t.replace(/^(.+?) deals (\d+) damage to each creature without flying and each player\. if this spell was kicked, it deals (\d+) damage to each creature without flying and each player instead\.?$/i,
    "if this spell wasn't kicked, $1 deals $2 damage to each creature without flying and each player. if this spell was kicked, $1 deals $3 damage to each creature without flying and each player");
  // Trade Secrets (Opp doesn't repeat it)
  t = t.replace(/^target opponent draws two cards, then you draw up to four cards\. that opponent may repeat this process as many times as they choose\.?$/i, 'target opponent draws two cards. draw four cards');
  // Death by Dragons (the target: the opponent)
  t = t.replace(/^each player other than target player creates an? (\d+\/\d+ [a-z ]+? creature) token with ([a-z]+)\.?$/i, 'create a $1 token with $2');
  // Insurrection
  t = t.replace(/^untap all creatures and gain control of them until end of turn\. they gain haste until end of turn\.?$/i, "take all the opponent's creatures until end of turn, untapped with haste. untap all creatures you control");
  // Lash Out
  t = t.replace(/(^|\.\s+)if you win, (.+?) deals (\d+) damage to that creature's controller(\.?)$/i, "$1if you win, that creature's controller is dealt $3 damage$4");
  // Pollen Lullaby
  t = t.replace(/(^|\.\s+)if you win, creatures that player controls don't untap during the player's next untap step(\.?)$/i, "$1if you win, the opponent's creatures don't untap during its next untap step$2");
  // Whirlpool Whelm
  t = t.replace(/^clash with an opponent, then return target creature to its owner's hand\. if you win, you may put that creature on top of its owner's library instead\.?$/i, "clash with an opponent. return target creature to its owner's hand. if you win, put that card on top of its owner's library");
  // Murmurs from Beyond (Opp puts your best one in the graveyard)
  t = t.replace(/^reveal the top three cards of your library\. an opponent chooses one of them\. put that card into your graveyard and the rest into your hand\.?$/i, 'the top three cards of your library into your hand but the best, which the opponent puts in your graveyard');
  // Reins of Power
  t = t.replace(/^untap all creatures you control and all creatures target opponent controls\. you and that opponent each gain control of all creatures the other controls until end of turn\. those creatures gain haste until end of turn\.?$/i, 'trade all creatures with the opponent until end of turn, untapped with haste');
  // Prison Term
  t = t.replace(/^attach this aura to that creature\.?$/i, 'move this aura to that creature if it is the better one');
  // Martyr's Bond
  t = t.replace(/^each opponent sacrifices a permanent of their choice that shares a card type with it\.?$/i, 'the opponent sacrifices its least useful permanent sharing a card type with it');
  // ---- Deadly Disguise ----
  // Kaust
  t = t.replace(/^turn target face-down attacking creature you control face up\.?$/i, 'turn your best face-down attacker face up');
  // Unexplained Absence (the opponent's best; it cloaks)
  t = t.replace(/^for each player, exile up to one target nonland permanent that player controls\. for each permanent exiled this way, its controller cloaks the top card of their library\.?$/i, "exile the opponent's best nonland permanent; it cloaks the top card of its library");
  // Veiled Ascension, Ransom Note: "cloak the top card of your library"; Ugin's Mastery and the others: "manifest the top card of your library"
  // Boltbender (targets aren't changed here)
  t = t.replace(/^choose new targets for any number of other spells and\/or abilities\.?$/i, 'no new targets to choose');
  // Showstopping Surprise
  t = t.replace(/(^|\.\s+)turn it face up if it's face down(\.?)/i, '$1turn that creature face up$2');
  // Experiment Twelve, Printlifter Ooze, Salt Road Ambushers, Temur War Shaman (the creature turned up: ctx.turned)
  t = t.replace(/^put \+1\/\+1 counters on that creature equal to its power\.?$/i, 'counters on the turned-up creature equal to its power');
  t = t.replace(/^create a 0\/0 green ooze creature token with trample\. the token enters with x \+1\/\+1 counters on it, where x is the number of other creatures you control\.?$/i, 'create a 0/0 green Ooze with trample plus a counter per other creature you control');
  t = t.replace(/^if it's a creature, put two \+1\/\+1 counters on it\.?$/i, 'two +1/+1 counters on the turned-up creature');
  t = t.replace(/^if it's a creature, (?:you may )?have it fight target creature you don't control\.?$/i, "the turned-up creature fights the opponent's best creature it can kill");
  // Panoptic Projektor
  t = t.replace(/^the next face-down creature spell you cast this turn costs \{(\d+)\} less to cast\.?$/i, 'your next face-down creature spell this turn costs {$1} less');
  // Ashcloud Phoenix
  t = t.replace(/^return it to the battlefield face down under your control\.?$/i, 'return this card to the battlefield face down');
  // Obscuring Aether
  t = t.replace(/^turn this enchantment face down\.?$/i, 'turn this permanent face down');
  // Saryth
  t = t.replace(/^untap another target creature or land you control\.?$/i, 'untap your best other tapped creature or land');
  // Whisperwood Elemental
  t = t.replace(/^until end of turn, face-up nontoken creatures you control gain "when this creature dies, manifest the top card of your library\."\.?$/i, 'your creatures manifest when they die this turn');
  // Scroll of Fate
  t = t.replace(/^manifest a card from your hand\.?$/i, 'manifest your best creature card from your hand');
  // ---- Mutant Menace ----
  // Rad counters: "each player gets a rad counter", "target player gets two rad counters", "you get three rad counters", "they get four rad counters",
  // "each opponent gets a number of rad counters equal to 3" (died fills it in), "you get half X rad counters, rounded up"
  t = t.replace(/(^|\.\s+|,\s+then\s+)(?:you )?get half (\d+) rad counters, rounded up(\.?)/i, (all, a, n, b) => `${a}you get ${Math.ceil(Number(n) / 2)} rad counters${b}`);
  t = t.replace(/(^|\.\s+|,\s+then\s+)(each opponent|each player|target player|target opponent|you|they|that player|the opponent)? ?gets? (?:a number of rad counters equal to (\d+)|(a|an|one|two|three|four|five|six|\d+) rad counters?)(\.?)/i,
    (all, a, who, eq, n, b) => `${a}rad ${eq || toNumber(n)} for ${(who || 'you').toLowerCase().replace(/^target (?:player|opponent)$|^they$|^that player$|^each opponent$/, 'the opponent')}${b}`);
  // The Master, Transcendent; Tato Farmer
  t = t.replace(/^put target creature card in a graveyard that was milled this turn onto the battlefield under your control\. it's a green mutant with base power and toughness (\d+)\/(\d+)\.?$/i, 'the best creature card milled this turn joins you as a $1/$2 mutant');
  t = t.replace(/^put target land card in a graveyard that was milled this turn onto the battlefield tapped under your control\.?$/i, 'the best land card milled this turn joins you tapped');
  // Struggle for Project Purity (Brotherhood)
  t = t.replace(/^each opponent draws a card\. you draw a card for each card drawn this way\.?$/i, 'each opponent draws a card. draw a card');
  // Nuclear Fallout: "Each creature gets twice -X/-X until end of turn."
  t = t.replace(/(^|\.\s+)each creature gets twice -(\d+)\/-\2 until end of turn(\.?)/i, (all, a, n, b) => `${a}all creatures get -${2 * Number(n)}/-${2 * Number(n)} until end of turn${b}`);
  // Vault 12 III
  t = t.replace(/^put two \+1\/\+1 counters on each creature you control that's an? (\w+) or (\w+)\.?$/i, 'two +1/+1 counters on each of your $1s and $2s');
  // Harold and Bob (an Aura on your best Forest: one extra mana of any color)
  t = t.replace(/^if it was a creature, return it to the battlefield\. it's an aura enchantment with enchant forest you control and "enchanted forest has '\{t\}: add three mana of any one color\. (?:you get two rad counters|rad 2 for you)\.'" (?:.+?) loses all other abilities\.?$/i, 'it returns as an aura on your best forest');
  // Lily Bowen
  t = t.replace(/^double the number of \+1\/\+1 counters on (?:lily bowen|this creature|.+?) if its power is (\d+) or less\. otherwise, remove all but one \+1\/\+1 counter from it, then you gain 1 life for each \+1\/\+1 counter removed this way\.?$/i, 'double its +1/+1 counters up to power $1, else cash them in for life');
  // Rampaging Yao Guai
  t = t.replace(/^destroy any number of target artifacts and\/or enchantments with total mana value (x|\d+) or less\.?$/i, "destroy the opponent's best artifacts or enchantments with total mana value $1 or less");
  // Agent Frank Horrigan
  t = t.replace(/^proliferate twice\.?$/i, 'proliferate. proliferate');
  // Mutational Advantage
  t = t.replace(/^permanents you control with counters on them gain hexproof and indestructible until end of turn\. prevent all damage that would be dealt to those permanents this turn\.\s*/i, 'your creatures with counters gain hexproof plus indestructible until end of turn. ');
  // Vault 87 III
  t = t.replace(/^draw cards equal to the greatest power among (\w+?)s you control\.?$/i, 'draw X cards, where X is the greatest power among $1s you control');
  // Nuka-Nuke Launcher
  t = t.replace(/^until the end of defending player's next turn, that player gets two rad counters whenever they cast a spell\.?$/i, 'two rad counters for each spell the opponent casts until the end of its next turn');
  // Mariposa Military Base: "This ability costs {1} less to activate for each rad counter you have." (not cut)
  t = t.replace(/(^|\.\s+)this ability costs \{1\} less to activate for each rad counter you have\.?$/i, '$1');
  // Fraying Sanity
  t = t.replace(/^enchanted player mills x cards, where x is the number of cards put into their graveyard from anywhere this turn\.?$/i, 'the opponent mills as many cards as went to its graveyard this turn');
  // Finality
  t = t.replace(/(^|\.\s+)(?:you may )?put two \+1\/\+1 counters on a creature you control(\.?)/i, '$1put two +1/+1 counters on your best creature$2');
  // Vexing Radgull
  t = t.replace(/^that player gets two rad counters if they don't have any rad counters\. otherwise, proliferate\.?$/i, 'two rad counters for the opponent if it has none, else proliferate');
  t = t.replace(/^rad 2 for the opponent if they don't have any rad counters\. otherwise, proliferate\.?$/i, 'two rad counters for the opponent if it has none, else proliferate');
  // ---- Blast from the Past, From Cute to Brute ----
  t = t.replace(/^create a tapped token that's a copy of target token that entered this turn\.?$/i, 'a tapped copy of your best token that entered this turn');
  t = t.replace(/^destroy all tokens\.?$/i, 'destroy every token');
  t = t.replace(/^destroy all nonland, nontoken permanents\.?$/i, 'destroy every nonland nontoken permanent');
  // The Caves of Androzani II, III (as proliferate)
  t = t.replace(/^for each non-saga permanent, choose a counter on it\. you may put an additional counter of that kind on that permanent\.?$/i, 'proliferate');
  // The War Games
  t = t.replace(/^each player creates three tapped 1\/1 white warrior creature tokens\. the tokens are goaded for as long as this saga remains on the battlefield\.?$/i, 'each player creates three tapped goaded 1/1 white warriors');
  t = t.replace(/^(?:you may )?exile a nontoken creature you control\. when you do, exile all warriors\.?$/i, 'exile your weakest nontoken creature to exile all warriors');
  // Trial of a Time Lord IV (one opponent: a tie, so nothing)
  t = t.replace(/^starting with you, each player votes for innocent or guilty\. if guilty gets more votes, the owner of each card exiled with this saga puts that card on the bottom of their library\.?$/i, 'a tied vote changes nothing');
  // The Night of the Doctor II
  t = t.replace(/(^|\.\s+)put your choice of a first strike, vigilance, or lifelink counter on it(\.?)/i, '$1a lifelink counter on that card$2');
  // Traverse Eternity
  t = t.replace(/^draw cards equal to the greatest mana value among historic permanents you control\.?$/i, 'draw X cards, where X is the greatest mana value among historic permanents you control');
  // Nyssa of Traken (your artifact tokens)
  t = t.replace(/^sacrifice any number of artifacts\. when you sacrifice one or more artifacts this way, tap up to that many target creatures and draw that many cards\.?$/i, 'sacrifice your artifact tokens to tap as many of the opponent\'s creatures, drawing as many cards');
  // Reverse the Polarity's modes
  t = t.replace(/^counter all other spells\.?$/i, "counter the opponent's spell waiting on the stack if it targets you");
  t = t.replace(/^switch each creature's power and toughness until end of turn\.?$/i, "switch each creature's power with its toughness until end of turn");
  t = t.replace(/^creatures can't be blocked this turn\.?$/i, "creatures you control can't be blocked this turn");
  // Trenzalore Clocktower
  t = t.replace(/^shuffle your graveyard and hand into your library, then draw (\w+) cards\. activate only if you control a time lord\.?$/i, 'shuffle your graveyard and hand away to draw $1 if you control a time lord');
  // Ludevic: "X can't be 0." (you pick X)
  t = t.replace(/(^|\.\s+)(?:x|\d+) can't be 0\.?\s*/i, '$1');
  // Ace, Fearless Rebel
  t = t.replace(/^(?:you may )?sacrifice an artifact\. when you do, put a \+1\/\+1 counter on (?:ace|this creature|.+?), then it fights up to one target creature defending player controls\.?$/i, 'an artifact token for a +1/+1 counter and a fight');
  // The Five Doctors
  t = t.replace(/^search your library and\/or graveyard for up to five (\w+) cards, reveal them, and put them into your hand\. if you search your library this way, shuffle\. if this spell was kicked, put those cards onto the battlefield instead of putting them into your hand\.?$/i, 'up to five $1 cards from your library or graveyard, onto the battlefield if kicked');
  // Jamie McCrimmon: "gets +X/+X until end of turn, where X is that spell's mana value" (coverage fills the first X only)
  t = t.replace(/^(?:jamie mccrimmon|this creature|.+?) gets \+(\d+)\/\+x until end of turn\.?$/i, 'this creature gets +$1/+$1 until end of turn');
  t = t.replace(/^(?:jamie mccrimmon|.+?) gets \+x\/\+x until end of turn, where x is that spell's mana value\.?$/i, "this creature gets +X/+X until end of turn, where X is that spell's mana value");
  // The Sea Devils III
  t = t.replace(/^until end of turn, whenever a (\w+) deals combat damage to a player, it deals that much damage to target creature that player controls\.?$/i, 'your $1s hit the opponent\'s creatures too this turn');
  // City of Death
  t = t.replace(/^create a token that's a copy of target non-saga token you control\.?$/i, 'a copy of your best token');
  // The Second Doctor (you draw; Opp doesn't)
  t = t.replace(/^each player may draw a card\. each opponent who does can't attack you or permanents you control during their next turn\.?$/i, 'draw a card');
  // The Third Doctor
  t = t.replace(/^create your choice of a clue token, a food token, or a treasure token\.?$/i, 'create a treasure token');
  // The Fifth Doctor
  t = t.replace(/^put a \+1\/\+1 counter on each creature you control that didn't attack or enter this turn\. untap those creatures\.?$/i, 'a +1/+1 counter on each of your creatures that stayed home, untapped');
  // The Sixth Doctor
  t = t.replace(/^copy it, except the copy isn't legendary\.?$/i, 'copy the historic spell, nonlegendary');
  // The Seventh Doctor (the guess: a coin flip)
  t = t.replace(/^choose a card in your hand\. defending player guesses whether that card's mana value is greater than the number of artifacts you control\. if they guessed wrong, you may cast it without paying its mana cost\. if you don't cast a spell this way, investigate\.?$/i, 'a guessing game: your best card cast free, or investigate');
  // The Curse of Fenric
  t = t.replace(/^for each player, destroy up to one target creature that player controls\. for each creature destroyed this way, its controller creates a (\d+\/\d+ [a-z ]+? creature) token with (\w+)\.?$/i, "destroy the opponent's best creature, its controller a $1 with $2");
  t = t.replace(/^target nontoken creature becomes a (\d+)\/(\d+) legendary (\w+) creature named (\w+) and loses all abilities\.?$/i, "the opponent's best nontoken creature becomes a vanilla $1/$2 named $4");
  t = t.replace(/^target (\w+) fights another target creature named (\w+)\.?$/i, 'your $1 fights the creature named $2');
  // Duggan
  t = t.replace(/^(?:duggan|this creature|.+?) deals damage equal to twice its power to another target creature\.(?:\s*activate only once\.?)?$/i, "twice this creature's power in damage to the opponent's best creature, once");
  // Trenzalore Clocktower: (its cost: remove twelve time counters and exile it)
  // Time Lord Regeneration
  t = t.replace(/^until end of turn, target time lord you control gains "when this creature dies, reveal cards from the top of your library until you reveal a time lord creature card\. put that card onto the battlefield and the rest on the bottom of your library in a random order\."\.?$/i, 'your best time lord regenerates if it dies this turn');
  // Sonic Screwdriver
  t = t.replace(/^untap another target artifact\.?$/i, 'untap your best other tapped artifact');
  // TARDIS (no planar deck)
  t = t.replace(/^if you control a time lord, the next spell you cast this turn has cascade and you may planeswalk\.?$/i, 'your next spell this turn has cascade if you control a time lord');
  // Nicol Bolas, the Arisen
  t = t.replace(/^exile all but the bottom card of target player's library\.?$/i, "exile all but the bottom card of the opponent's library");
  // Arlinn Kord
  t = t.replace(/^until end of turn, up to one target creature gets \+(\d+)\/\+(\d+) and gains ([a-z ]+?)\.?$/i, 'target creature gets +$1/+$2 and gains $3 until end of turn');
  // Sisay
  t = t.replace(/^search your library for a legendary permanent card with mana value less than (?:sisay|this creature|.+?)'s power, put that card onto the battlefield, then shuffle\.?$/i, "the best legendary permanent card cheaper than this creature's power from your library onto the battlefield");
  // Chandra, Fire of Kaladesh
  t = t.replace(/^(?:chandra|this creature|.+?) deals 1 damage to target player or planeswalker\. if (?:chandra|she|it) has dealt (\d+) or more damage this turn, exile (?:her|it), then return (?:her|it) to the battlefield transformed under (?:her|its) owner's control\.?$/i, 'ping the opponent, transforming at $1 damage this turn');
  t = t.replace(/^(.+?) deals (\d+) damage to each opponent\. each player dealt damage this way gets an emblem with "at the beginning of your upkeep, this emblem deals (\d+) damage to you\."\.?$/i, '$1 deals $2 damage to each opponent. the opponent gets a burning emblem of $3');
  // Jace, Telepath Unbound +1
  t = t.replace(/^up to one target creature gets -(\d+)\/-0 until your next turn\.?$/i, "the opponent's best creature gets -$1/-0 until your next turn");
  // Gideon, Battle-Forged
  t = t.replace(/^up to one target creature an opponent controls attacks (?:gideon|.+?) during its controller's next turn if able\.?$/i, 'no attack to force');
  t = t.replace(/^until your next turn, target creature gains (\w+)\. untap that creature\.?$/i, 'your best creature gains $1 until your next turn, untapped');
  t = t.replace(/(^|\.\s+)prevent all damage that would be dealt to (?:him|her|it) this turn(\.?)$/i, '$1');
  // Liliana, Heretical Healer
  t = t.replace(/^exile (.+?), then return her to the battlefield transformed under her owner's control\. if you do, create a 2\/2 black zombie creature token\.?$/i, 'exile $1 and return her transformed. create a 2/2 black zombie creature token');
  t = t.replace(/^return target nonlegendary creature card with mana value (x|\d+) from your graveyard to the battlefield\.?$/i, 'return your best nonlegendary creature card with mana value $1 from your graveyard to the battlefield');
  // Nissa, Sage Animist
  t = t.replace(/^reveal the top card of your library\. if it's a land card, put it onto the battlefield\. otherwise, put it into your hand\.?$/i, "reveal the top card of your library. If it's a land card, put it onto the battlefield. Otherwise, put that card into your hand");
  t = t.replace(/^create (\w+(?:, [\w ]+)?), a legendary (\d+)\/(\d+) (\w+) (\w+) creature token\.?$/i, 'create $1, a legendary $2/$3 $4 $5 token');
  t = t.replace(/^untap up to six target lands\. they become (\d+)\/(\d+) (\w+) creatures\. they're still lands\.?$/i, 'your six best lands become untapped $1/$2 $3 creatures for good');
  // Azor's Gateway
  t = t.replace(/^draw a card, then exile a card from your hand\. if cards with five or more different mana values are exiled with (.+?), you gain (\d+) life, untap .+?, and transform it\.?$/i, 'loot into the gateway, transforming at five mana values for $2 life');
  // Hadana's Climb
  t = t.replace(/(^|\.\s+)then if that creature has (\w+) or more \+1\/\+1 counters on it, transform .+?(\.?)$/i, "$1transform this if that creature has $2 or more +1/+1 counters$3");
  // Journey to Eternity
  t = t.replace(/(^|\.\s+)return this card to the battlefield transformed under your control(\.?)$/i, '$1this card returns transformed$2');
  t = t.replace(/^return it to the battlefield under your control, then this card returns transformed\.?$/i, 'return the creature that died to the battlefield. this card returns transformed');
  // Dowsing Dagger
  t = t.replace(/^target opponent creates (\w+) (\d+\/\d+ [a-z ]+? creature) tokens with (\w+)\.?$/i, 'the opponent creates $1 $2 tokens with $3');
  // Search for Azcanta
  t = t.replace(/(^|\.\s+)then if you have (\w+) or more cards in your graveyard, you may transform .+?(\.?)$/i, '$1transform this if you have $2 or more cards in your graveyard$3');
  // Treasure Map
  t = t.replace(/(^|\.\s+)then if there are (\w+) or more ([\w+/-]+) counters on it, remove those counters, transform this artifact, and create (\w+) treasure tokens(\.?)$/i, '$1at $2 $3 counters this transforms for $4 treasures$5');
  // Garruk Relentless
  t = t.replace(/^(?:garruk|.+?) deals (\d+) damage to target creature\. that creature deals damage equal to its power to (?:him|her|it)\.?$/i, "$1 damage to the opponent's best creature it kills, its power off this planeswalker's loyalty");
  // Valakut Awakening (your lands beyond five back) and the land faces' line
  t = t.replace(/^put any number of cards from your hand on the bottom of your library, then draw that many cards plus one\.?/i, 'trade spare lands from your hand, drawing one more.');
  t = t.replace(/(^|\.\s+)this land enters tapped\.?/i, '$1');
  // Hagra Mauling
  t = t.replace(/(^|\.\s+)this spell costs \{1\} less to cast if an opponent controls no basic lands\.?\s*/i, '$1');
  // Sphinx of the Second Sun (an extra untap and draw)
  // Valki, God of Lies
  t = t.replace(/^each opponent reveals their hand\. for each opponent, exile a creature card they revealed this way until (?:valki|.+?) leaves the battlefield\.?$/i, "exile the best creature card from the opponent's hand while this stays");
  t = t.replace(/^choose a creature card exiled with (?:valki|.+?) with mana value (x|\d+)\. (?:valki|.+?) becomes a copy of that card\.?$/i, 'become a copy of the card exiled with this with mana value $1');
  t = t.replace(/^exile the top card of each player's library\.?$/i, 'exile the top card of each library for you to play');
  // Cosima (never exiled here); The Omenkeel
  t = t.replace(/^(?:you may )?exile (?:cosima|this creature)\. if you do, it gains "whenever a land you control enters, if .+$/i, 'cosima stays');
  t = t.replace(/^that player exiles (\w+) cards from the top of their library\. you may play lands from among those cards for as long as they remain exiled\.?$/i, "steal the lands among the top $1 cards of the opponent's library");
  // Plargg, Augusta
  t = t.replace(/^reveal cards from the top of your library until you reveal a nonlegendary, nonland card with mana value (\d+) or less\. you may cast that card without paying its mana cost\. put all revealed cards not cast this way on the bottom of your library in a random order\.?$/i, 'cast the next nonlegendary nonland card with mana value $1 or less from your library for free');
  t = t.replace(/^untap each creature you control, then tap any number of creatures you control\.?$/i, 'untap all creatures you control');
  // Lisette (inside its "you may pay {1} to do")
  t = t.replace(/^put a \+1\/\+1 counter on each creature you control and those creatures gain trample until end of turn\.?$/i, 'put a +1/+1 counter on each creature you control. creatures you control gain trample until end of turn');
  // Shaile, Embrose
  t = t.replace(/^put a \+1\/\+1 counter on each creature that entered the battlefield under your control this turn\.?$/i, 'a +1/+1 counter on each of your creatures that entered this turn');
  t = t.replace(/^put a \+1\/\+1 counter on another target creature, then (?:embrose|this creature|.+?) deals (\d+) damage to that creature\.?$/i, 'a +1/+1 counter and $1 damage on the right creature');
  // Lukka
  t = t.replace(/^(?:you may )?discard a card\. if you do, draw a card\. if a creature card was discarded this way, draw two cards instead\.?$/i, 'loot, two cards for a creature');
  t = t.replace(/^return target creature card from your graveyard to the battlefield\. it gains haste\. exile it at the beginning of your next upkeep\.?$/i, 'your best creature card from your graveyard returns with haste until your next upkeep');
  // Arlinn, the Pack's Hope
  t = t.replace(/^until your next turn, you may cast creature spells as though they had flash, and each creature you control enters with an additional \+1\/\+1 counter on it\.?$/i, 'your creatures enter with an extra counter until your next turn');
  // Tovolar's Packleader
  t = t.replace(/^another target (\w+) or (\w+) you control fights target creature you don't control\.?$/i, "your best other $1 or $2 fights the opponent's best creature it can kill");
  // ---- Colorless artifacts and spells ----
  if (!/time counters on it/i.test(t)) t = t.replace(/(^|\.\s+)if (?:that creature or planeswalker|that creature|a creature dealt damage this way|the creature an opponent controls|a creature) would die this turn, exile it instead(?=\.|$)/i, '$1unkept effect: it dies as usual'); // the devoid spells (no exile rider)
  t = t.replace(/(^|\.\s+)if that spell is countered this way, exile it instead of putting it into its owner's graveyard(?=\.|$)/i, '$1unkept effect: it goes to the graveyard'); // Horribly Awry
  t = t.replace(/(^|\.\s+)you create a 1\/1 colorless eldrazi scion creature token\. it has "sacrifice this token: add \{c\}\."(?=\.|$|\s)/i, '$1create a 1/1 colorless eldrazi scion creature token with "sacrifice this token: add {c}."'); // Abstruse Interference, Grave Birthing
  t = t.replace(/^target opponent exiles a card from their graveyard\.?$/i, "exile up to one cards from the opponent's graveyard"); // Grave Birthing
  t = t.replace(/^return target spell or creature to its owner's hand\.?$/i, "return target creature to its owner's hand"); // Brutal Expulsion (a creature)
  t = t.replace(/^search your library for a basic land card and reveal it\. you may put that card onto the battlefield tapped if you control a land named wastes\. otherwise, put that card into your hand\. then shuffle\.?$/i, 'search your library for a basic land card, reveal it, put it into your hand, then shuffle'); // Ruin in Their Wake
  t = t.replace(/^exile target creature and target land\.?$/i, 'grip of desolation');
  t = t.replace(/(^|\.\s+)colorless creatures you control also gain first strike until end of turn(?=\.|$)/i, '$1unkept effect: no first strike'); // Swarm Surge
  t = t.replace(/^target player reveals their hand\. you choose a card from it with mana value 3 or greater and exile that card\.?$/i, 'transgress the mind');
  t = t.replace(/^target opponent exiles two cards from their hand and loses 2 life\.?$/i, 'witness the end');
  t = t.replace(/^(?:serpentine spike|this spell) deals 2 damage to target creature, 3 damage to another target creature, and 4 damage to a third target creature\.?$/i, 'serpentine spike');
  t = t.replace(/^exile target nonbasic land\. search its controller's graveyard, hand, and library for .+$/i, 'crumble to dust');
  t = t.replace(/^search your library for a basic land card\. if this spell was kicked, instead search your library for a basic land card and a shrine card\. reveal those cards, put them into your hand, then shuffle\.?$/i, 'search your library for a basic land card, reveal it, put it into your hand, then shuffle'); // Aang's Journey (no Shrine)
  t = t.replace(/^move a \+1\/\+1 counter from this artifact onto target creature\.?$/i, 'move a +1/+1 counter from this onto your best creature'); // Weapon Rack, Explorer's Cache
  t = t.replace(/^double target creature's power until end of turn\.?$/i, "double your best attacker's power"); // Rule with an Even Hand, Mr. Orfeo
  if (!/^(?:choose a card name|look at the top three cards of target player's library|suffocation deals)/i.test(t)) t = t.replace(/(^|\.\s+)draw a card at the beginning of the next turn's upkeep(?=\.|$)/i, '$1draw a card'); // Mishra's Bauble & co (at once here; not Foreshadow/Portent/Suffocation, rewritten whole later)
  t = t.replace(/^look at the top card of target player's library\.?$/i, 'unkept effect: just a look'); // Mishra's Bauble
  t = t.replace(/^look at a card at random in target player's hand\.?$/i, 'unkept effect: just a look'); // Urza's Bauble
  t = t.replace(/^each opponent loses life equal to the number of tapped creatures you control\.?$/i, 'each opponent loses a life per tapped creature you control'); // Throne of the God-Pharaoh
  t = t.replace(/^create a food token\. if the sacrificed creature's toughness was 4 or greater, create two food tokens instead\.?$/i, 'create a food token'); // Witch's Oven (one)
  t = t.replace(/^create your choice of a blood token, a clue token, or a food token\.?$/i, 'create a clue token'); // Transmutation Font
  t = t.replace(/^double the amount of each type of unspent mana you have\.?$/i, 'double your mana'); // Doubling Cube
  t = t.replace(/^this artifact deals 2 damage to that land's controller\.?$/i, "this artifact deals 2 damage to the land's controller"); // Ankh of Mishra
  t = t.replace(/^put up to one target card from your graveyard on the bottom of your library\. draw a card\.?$/i, 'draw a card'); // Conjurer's Bauble (no card moved)
  t = t.replace(/^exile target nonland permanent\. its controller draws a card\.?$/i, 'introduction to annihilation');
  t = t.replace(/^exile target nonland permanent\. you may cast that card for as long as it remains exiled, .+$/i, 'abstruse appropriation');
  t = t.replace(/^(?:you may )?put a creature card with mana value equal to the number of charge counters on this artifact from your hand onto the battlefield\.?$/i, 'aether vial');
  t = t.replace(/^return target creature to its owner's hand unless its controller pays \{1\}\.?$/i, "return target creature an opponent controls to its owner's hand"); // Erratic Portal, Crystal Shard (Opp never pays)
  t = t.replace(/^this artifact deals x damage to that player, where x is the number of cards in their hand minus 4\.?$/i, 'iron maiden'); // Iron Maiden
  t = t.replace(/^reveal cards from the top of your library until you reveal a land card\. this artifact deals damage equal to the number of nonland cards revealed this way to any target\..*$/i, 'charbelcher');
  t = t.replace(/^(?:you may )?add \{c\}\{c\}\. this mana can't be spent to cast spells\.?$/i, 'this artifact makes {C}{C}'); // Thran Turbine
  t = t.replace(/^you take the initiative, gain 3 life, draw a card, and create a treasure token\.?$/i, 'take the initiative. you gain 3 life. draw a card. create a treasure token'); // Dungeoneer's Pack
  t = t.replace(/^exile target creature\. return the exiled card to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'blink your best creature until the end step'); // Voyager Staff
  // ---- Colorless artifact creatures ----
  t = t.replace(/^(?:you may )?search your library for a basic land card or (?:a )?(?:cave|desert) card, (put it onto the battlefield tapped|reveal it), then shuffle(?: and put (?:that card|it) on top)?\.?$/i, (all, how) => (/reveal/i.test(how) ? 'search your library for a basic land card, reveal it, then shuffle and put that card on top' : 'search your library for a basic land card, put it onto the battlefield tapped, then shuffle')); // Scampering Surveyor, Compass Gnome, Silver Deputy
  t = t.replace(/^(?:you may )?search your library for a basic land card, reveal it, then shuffle and put that card on top\. if you control a dragon, put that card onto the battlefield tapped instead\.?$/i, 'search your library for a basic land card, reveal it, then shuffle and put that card on top'); // Embermouth Sentinel
  t = t.replace(/^this creature can't be blocked this turn except by creatures with haste\.?$/i, "this creature can't be blocked this turn"); // Gingerbrute
  t = t.replace(/^defending player mills half their library, rounded up\.?$/i, 'the opponent mills half their library'); // Terisian Mindbreaker
  t = t.replace(/^add \{c\} for each artifact you control\. this mana can't be spent to cast nonartifact spells\..*$/i, 'karn makes colorless mana'); // Karn, Legacy Reforged
  t = t.replace(/^if each player has 10 or less life, transform this artifact\.?$/i, 'transform this if each player has 10 or less life'); // Cryptolith Fragment
  t = t.replace(/^(?:if it had counters on it, )?put those counters on target creature you control\.?$/i, 'move its counters to your best creature'); // Iron Apprentice
  t = t.replace(/^exile all cards from your library\.?$/i, 'exile your library'); // Leveler
  t = t.replace(/^untap each (?:other )?myr you control\.?$/i, 'untap your myr'); // Myr Galvanizer, Urtet
  t = t.replace(/^sacrifice another artifact\. if you can't, tap this creature and you lose 4 life\.?$/i, 'rust elemental feeds'); // Rust Elemental
  t = t.replace(/^each player creates a treasure token\.?$/i, 'each player creates a treasure'); // Marching Duodrone
  t = t.replace(/^sacrifice it unless you sacrifice any number of creatures with total power 12 or greater\.?$/i, 'dreadnought feeds'); // Phyrexian Dreadnought
  t = t.replace(/^sacrifice this creature unless you pay \{10\}\. this cost is reduced by \{2\} for each basic land type among lands you control\.?$/i, 'draco upkeep');
  t = t.replace(/^put a \+1\/\+1 counter on this creature and a \+1\/\+1 counter on up to one target commander creature you control\.?$/i, 'mole counters');
  t = t.replace(/^sacrifice this creature unless you discard a card\. when you discard a card this way, .+$/i, 'argentum masticore upkeep');
  t = t.replace(/^you and target opponent each create a tapped powerstone token\.?$/i, 'each player creates a tapped powerstone'); // Thran Spider
  t = t.replace(/^(?:you may )?remove an oil counter from this creature\. when you do, target creature you control gains your choice of flying, vigilance, deathtouch, or lifelink until end of turn\.?$/i, 'skitterfang oil');
  t = t.replace(/^reveal cards from the top of your library until you reveal a nonland card with mana value 3 or less\. you may cast that card without paying its mana cost\..*$/i, 'treasure keeper');
  t = t.replace(/^(?:you may )?return target creature card with infect from your graveyard to your hand\.?$/i, 'an infect creature card from your graveyard to your hand'); // Corpse Cur
  t = t.replace(/^put a \+1\/\+1 counter on each creature you control with modular\.?$/i, 'counters on your modular creatures'); // Arcbound Overseer
  t = t.replace(/^scry 2\. then each opponent may scry 1\.?$/i, 'scry 2'); // Myr Custodian
  t = t.replace(/^exile the top card of your library face down\.?$/i, 'exile your top card face down with this'); // Bomat Courier
  t = t.replace(/^put all cards exiled with this creature into their owners' hands\.?$/i, 'cards exiled with this to your hand');
  t = t.replace(/^(?:you may )?move a \+1\/\+1 counter from target creature onto this creature\.?$/i, 'steal a +1/+1 counter'); // Arcbound Fiend
  t = t.replace(/^look at the top four cards of your library, exile one face down, then put the rest on the bottom of your library in any order\.?$/i, 'clone shell hides a creature');
  t = t.replace(/^turn the exiled card face up\. if it's a creature card, put it onto the battlefield under your control\.?$/i, 'the hidden creature comes out');
  t = t.replace(/^(?:you may )?pay \{1\}\. when you do, create a token that's a copy of target token you control not named dutiful replicator\.?$/i, 'copy your best token for {1}');
  t = t.replace(/^exile target nonland permanent an opponent controls that isn't exactly two colors\.?$/i, 'exile their best nonland permanent'); // Invasion of Ravnica
  t = t.replace(/^reveal the top four cards of your library\. put all creature cards of the chosen type revealed this way into your hand and the rest on the bottom of your library in any order\.?$/i, 'brass herald');
  t = t.replace(/^each opponent sacrifices a nonland permanent of their choice\. then you may put an exiled creature card used to craft .+$/i, 'each opponent sacrifices a nonland permanent');
  t = t.replace(/^choose target permanent card in your graveyard that was put there from the battlefield this turn\. return it to your hand\.?$/i, 'a permanent card from your graveyard to your hand');
  t = t.replace(/^draw a card if (?:her|his|its) power is (\d+) or greater\.?$/i, 'draw a card if this has power $1'); // Viv Vision
  t = t.replace(/^target non-equipment artifact you control becomes an artifact creature with base power and toughness 3\/3 until end of turn\. untap it\.?$/i, 'living brain animates');
  t = t.replace(/^put a -1\/-1 counter on each creature with a -1\/-1 counter on it\.?$/i, 'spread -1/-1 counters'); // Lockjaw Snapper
  t = t.replace(/^if you cast it, exile target instant or sorcery card with mana value less than or equal to this creature's power from your graveyard\. copy that card\. you may cast the copy without paying its mana cost\.?$/i, 'arcane proxy');
  t = t.replace(/^remove a \+1\/\+1 counter from it\. if you do, it deals 1 damage to any target\.?$/i, 'hydra spits'); // Clockwork Hydra
  t = t.replace(/^return it to the battlefield transformed under your control\.?$/i, 'return this card transformed'); // Harvest Hand
  t = t.replace(/^return target equipment card from your graveyard to the battlefield attached to this creature\.?$/i, 'an equipment from your graveyard onto this'); // Magnetic Snuffler
  t = t.replace(/^each player may scry 1\.?$/i, 'scry 1'); // Eager Construct
  t = t.replace(/^you gain 1 life\. if you control creatures named power plant worker and tower worker, you gain 3 life instead\.?$/i, 'you gain 1 life'); // Mine Worker
  t = t.replace(/^this creature gets \+2\/\+2 until end of turn\. if you control creatures named mine worker and tower worker, .+$/i, 'this creature gets +2/+2 until end of turn'); // Power Plant Worker
  t = t.replace(/^exile up to four target cards from a single graveyard\.?$/i, "exile up to four cards from the opponent's graveyard"); // Digsite Conservator
  t = t.replace(/^until end of turn, this creature gets -1\/-1 and gains your choice of (?:flying|banding)[a-z ,]*\.?$/i, 'this creature gets -1/-1 and gains flying until end of turn'); // Argivian Avenger
  t = t.replace(/^this creature gets -1\/-1 and gains your choice of banding, flying, first strike, or trample until end of turn\.?$/i, 'this creature gets -1/-1 and gains flying until end of turn'); // Urza's Avenger
  t = t.replace(/^this creature gains your choice of flying, (?:vigilance, or lifelink|first strike, or haste) until end of turn\.?$/i, 'this creature gains flying until end of turn'); // Multiform Wonder, Lunar Avenger
  t = t.replace(/^this creature gets \+2\/-2 or -2\/\+2 until end of turn\.?$/i, 'this creature gets +2/-2 until end of turn'); // Multiform Wonder
  t = t.replace(/^if it has one or more oil counters on it, put an oil counter on it\.?$/i, 'unkept effect: no extra oil'); // Ichorplate Golem
  t = t.replace(/^if you cast it, untap target land you control\. it becomes a treefolk creature with haste and base power and toughness equal to this creature's power and toughness\. it's still a land\.?$/i, 'woodcaller wakes a land');
  t = t.replace(/^put a -1\/-1 counter on this creature and a -1\/-1 counter on target creature\.?$/i, 'biskelion trades counters');
  t = t.replace(/^if this creature is on the battlefield, each player returns all cards named myr servitor from their graveyard to the battlefield\.?$/i, 'myr servitors return');
  t = t.replace(/^each opponent chooses two cards in their graveyard and exiles the rest\.?$/i, "the opponent's graveyard is cut to two"); // Watchers of the Dead
  t = t.replace(/^until end of turn, this creature loses defender and gains flying\.?$/i, 'this creature gains flying until end of turn'); // Manor Gargoyle, Gargoyle Sentinel
  t = t.replace(/^exile target card from your graveyard\. you may play it for as long as you control victor mancha\.?$/i, 'victor mancha');
  t = t.replace(/^untap all creatures defending player controls\.?$/i, 'untap all creatures your opponents control'); // Jangling Automaton
  t = t.replace(/^if at least three mana of the same color was spent to cast it, draw a card\.?$/i, 'unkept effect: no three of a color'); // Clockwork Servant
  t = t.replace(/^if you control two or more nonland, nontoken permanents with the same name as one another, create a 4\/4 colorless construct artifact creature token\.?$/i, 'chrome replicator');
  t = t.replace(/^(?:you may )?search your library for an assembly-?worker creature card, reveal it, put it into your hand, then shuffle\.?$/i, 'search your library for an assembly-worker'); // Self-Assembler
  t = t.replace(/^this creature gets \+(\d+)\/([+-]\d+) and gains trample until end of turn\. it can attack this turn as though it didn't have defender\.?$/i, 'this creature gets +$1/$2 and gains trample until end of turn'); // Roving Keep
  t = t.replace(/^this creature gets \+(\d+)\/([+-]\d+) until end of turn and can attack this turn as though it didn't have defender\.?$/i, 'this creature gets +$1/$2 until end of turn'); // Mobile Fort, Walking Wall
  t = t.replace(/^this creature deals x damage to that player, where x is 3 minus the number of cards in their hand\.?$/i, 'rackling'); // Rackling
  t = t.replace(/^put up to one target card from a graveyard on the bottom of its owner's library\.?$/i, "the opponent's best graveyard card to the bottom"); // Swiftgear Drake
  t = t.replace(/^you gain 3 life and get \{e\}\{e\}\{e\}\.?$/i, 'you gain 3 life. you get {e}{e}{e}'); // Reservoir Walker
  t = t.replace(/^this creature gets \+1\/\+1 until end of turn\. if exactly three colors of mana were spent to activate this ability, .+$/i, 'this creature gets +1/+1 until end of turn'); // Paragon of Modernity
  t = t.replace(/^exile target card from defending player's graveyard\.?$/i, "exile up to one cards from the opponent's graveyard"); // Graven Abomination
  t = t.replace(/^tap this creature unless you pay \{3\}\.?$/i, 'pay {3} or tap this'); // Heavyweight Demolisher
  t = t.replace(/^put a \+1\/\+1 counter on (?:machine man|this creature) and (?:he|it) gains flying until end of turn\.?$/i, 'put a +1/+1 counter on this creature. this creature gains flying until end of turn'); // Machine Man
  t = t.replace(/^this creature deals 3 damage to you unless you discard a card\. if it deals damage to you this way, tap it\.?$/i, 'war machine upkeep');
  t = t.replace(/^create a colorless construct artifact creature token named twin that's attacking\..*$/i, 'gemini twin'); // Gemini Engine
  t = t.replace(/^this creature deals 1 damage to target creature without flying that's attacking you\.?$/i, 'this creature deals 1 damage to target creature'); // Snow Fortress
  t = t.replace(/^tap target artifact\. it doesn't untap during its controller's untap step for as long as this creature remains tapped\.?$/i, 'tap target artifact'); // Rust Tick (no lock)
  t = t.replace(/^target opponent loses 1 life\. if you control a tezzeret planeswalker, that player loses 3 life instead\.?$/i, 'tezzeret drain');
  t = t.replace(/^(?:you may )?search your library for a card with the same name as another creature you control, reveal it, put it into your hand, then shuffle\.?$/i, 'pattern matcher');
  t = t.replace(/^choose target creature or planeswalker an opponent controls\. its owner shuffles it into their library\.?$/i, "shuffle their best creature into their library"); // Living Library
  t = t.replace(/^sacrifice a permanent that's one or more colors\.?$/i, 'sacrifice your worst colored permanent'); // Ugin's Construct
  t = t.replace(/^this creature gets \+x\/\+0 until end of turn, where x is the power of the creature tapped this way\.?$/i, 'battlewagon'); // Keldon Battlewagon
  t = t.replace(/^put a \+1\/\+1 counter on this creature or this creature gains flying, first strike, or trample\.?$/i, 'put a +1/+1 counter on this creature'); // Flowstone Sculpture
  t = t.replace(/^sacrifice this creature unless you remove a \+1\/\+1 counter from it\.?$/i, 'junk golem upkeep');
  t = t.replace(/^put a \+2\/\+2 counter on target chimera creature\. it gains (\w+(?: \w+)?)\.?$/i, 'feed a chimera $1');
  t = t.replace(/^regenerate this creature\. when it regenerates this way, put a -1\/-1 counter on it\.?$/i, 'regenerate this creature'); // Matopi Golem (no counter)
  t = t.replace(/^exile the top three cards of your library\. you may play them this turn without paying their mana costs\.?$/i, 'exile the top three cards of your library. you may play them this turn'); // Golos (paying)
  t = t.replace(/^put a 0\/1 colorless egg artifact creature token onto the battlefield\.?$/i, 'create a 0/1 colorless egg artifact creature token'); // Robot Chicken
  t = t.replace(/^seek a land card and put it onto the battlefield tapped\.?$/i, 'a random land from your library onto the battlefield tapped'); // Spirited Simulacrum
  // ---- Colorless cards: lands, batch 2 ----
  t = t.replace(/^exile up to (\w+) target cards? from graveyards?\.?$/i, "exile up to $1 cards from the opponent's graveyard"); // Pit of Offerings
  t = t.replace(/^create a food token and exile up to one target card from a graveyard\.?$/i, "create a food token. exile up to one cards from the opponent's graveyard"); // Restless Cottage
  t = t.replace(/^mill two cards\. then you may sacrifice this land\. when you do, return another target permanent card from your graveyard to your hand\.?$/i, 'eden');
  t = t.replace(/^until end of turn, your opponents and creatures your opponents control with hexproof can be the targets of spells and abilities you control as though they didn't have hexproof\.?$/i, 'unkept effect: hexproof stays'); // Detection Tower
  t = t.replace(/^prevent all combat damage that would be dealt by target attacking creature this turn\.?$/i, 'their best attacker deals no combat damage'); // Kor Haven
  t = t.replace(/^target 1\/1 creature gets ([+-]\d+\/[+-]\d+) until end of turn\.?$/i, 'target creature gets $1 until end of turn'); // The Seedcore, Pendelhaven (any creature)
  t = t.replace(/^up to one other target creature has base power and toughness (\d+)\/(\d+) until end of turn\.?$/i, "their best creature is $1/$2 this turn"); // Restless Vinestalk
  t = t.replace(/^if \{c\} was spent to cast it, (create .+)$/i, '$1'); // Drowner of Truth (always)
  t = t.replace(/^put two \+1\/\+1 counters on this land\. then you may have it become a 0\/0 elemental creature until end of turn\. it's still a land\.?$/i, 'put two +1/+1 counters on this land. this land animates 0/0 elemental -'); // Crawling Barrens
  t = t.replace(/^this land becomes a (\d+)\/(\d+) creature with vigilance and all creature types(?: until end of turn)?\. it's still a land\.?$/i, 'this land animates $1/$2 shapeshifter vigilance'); // Soulstone Sanctuary, Faceless Haven
  t = t.replace(/^this land becomes a (\d+)\/(\d+) elemental artifact creature that's still a land\.?$/i, 'this land animates $1/$2 elemental,artifact - forever'); // Stalking Stones
  t = t.replace(/^if this land isn't a creature, it becomes a (\d+)\/(\d+) (\w+) creature with "[^"]*"\. it's still a land\.?$/i, 'this land animates $1/$2 $3 - forever'); // Great Hall of the Biblioplex (no trigger)
  t = t.replace(/^this land becomes a (\d+)\/(\d+) (\w+) creature until end of turn\. it's still a cave land\.?$/i, 'this land animates $1/$2 $3 -'); // Cavernous Maw
  t = t.replace(/^this land becomes a (\d+)\/(\d+) (\w+) creature in addition to its other types until end of turn\.?$/i, 'this land animates $1/$2 $3 -'); // Rising Chicane
  t = t.replace(/^until end of turn, target creature gains "whenever this creature deals combat damage to a player, create a treasure token\."\.?$/i, 'your best creature makes treasure on hits this turn'); // Dragon-Cursed Halls
  t = t.replace(/^you may cast creature spells this turn as though they had flash\.?$/i, 'unkept effect: timing is not kept'); // Winding Canyons
  t = t.replace(/^this creature fights another target creature you control\. when this creature dies this turn, return it to the battlefield transformed under your control\.?$/i, 'golden guardian fights'); // (no return)
  t = t.replace(/^(search your library for a basic land card, put it onto the battlefield tapped, then shuffle)\. you may behold an elf\. if you do, untap that land\.?$/i, '$1'); // Elven Passage (stays tapped)
  t = t.replace(/^target attacking assembly-worker gets \+2\/\+2 until end of turn\.?$/i, 'this land gets +2/+2 if attacking'); // Mishra's Foundry
  t = t.replace(/^look at the top card of your library\. if (?:that card is|it's an?) (snow|instant or sorcery|mount) card,? you may reveal it and put it into your hand\.(?: if you don't put (?:it|the card) into your hand, you may put it (?:into your graveyard|on the bottom of your library)\.)?$/i, 'top card to hand if $1'); // Scrying Sheets, The Biblioplex, Bucolic Ranch
  t = t.replace(/^look at the top card of your library\. if that card is snow, you may reveal it and put it into your hand\.?$/i, 'top card to hand if snow');
  t = t.replace(/^exile it at end of combat, then return it to the battlefield transformed under your control\.?$/i, 'the galleon flips after combat'); // Conqueror's Galleon
  t = t.replace(/^sacrifice it unless you tap an untapped artifact or land you control\.?$/i, 'command bridge taps a permanent or goes'); // Public Thoroughfare
  t = t.replace(/^choose a land card name\.?$/i, 'unkept effect: no name'); // Petrified Hamlet
  t = t.replace(/^target creature loses (?:first strike or swampwalk|all landwalk abilities|banding and all "bands with other" abilities) until end of turn\.?$/i, 'unkept effect: nothing to lose'); // Urborg, Hammerheim, Tolaria
  t = t.replace(/^if you sacrificed three or more clues this turn, transform havengul laboratory\.?$/i, 'unkept effect: no transform'); // Havengul Laboratory
  t = t.replace(/^sacrifice it unless you return a non-lair land you control to its owner's hand\.?$/i, 'return a non-lair land or sacrifice this');
  t = t.replace(/^target creature becomes prepared\.?$|^target creature that attacked this turn becomes prepared\.?$/i, 'unkept effect: not prepared'); // Skycoach Waypoint, Hexhaven
  t = t.replace(/^this land becomes a copy of target creature you control until end of turn\. the "legend rule" doesn't apply to permanents you control this turn\.?$/i, 'hall of echoes');
  t = t.replace(/^return target card that has an adventure from your graveyard to your hand\.?$/i, 'an adventure card from your graveyard to your hand'); // Edgewall Inn
  t = t.replace(/^target creature gains protection from (artifacts) until end of turn\.?$/i, 'your best creature gains protection from $1'); // Tower of the Magistrate
  t = t.replace(/^mill five cards\. then you may put an artifact card from your graveyard on top of your library\.?$/i, 'sequestered stash');
  t = t.replace(/^put a soul counter on this land\. then if there are three or more soul counters on it, remove those counters, transform it, then untap it\.?$/i, 'hostile hostel');
  t = t.replace(/^(?:you may )?exile a creature card from your graveyard\. if you do, each opponent loses x life and you gain x life, where x is the number of creature cards exiled with this creature\.?$/i, 'creeping inn drains');
  t = t.replace(/^(?:you may )?look at the top five cards of your library\. if you do, reveal up to one basic land card from among them, then put that card on top of your library and the rest on the bottom in a random order\.?$/i, 'fertile thicket');
  t = t.replace(/^return a creature card exiled with this land to the battlefield under your control\. return each other card exiled with this land to its owner's hand\.?$/i, 'northampton farm');
  t = t.replace(/^(search your library for a basic land card, put that card onto the battlefield tapped, then shuffle)\. return this land to its owner's hand at the beginning of the next cleanup step\.?$/i, '$1. return this land to your hand'); // Thawing Glaciers (at once)
  t = t.replace(/^(look at the top five cards of your library\. you may reveal a creature card from among them and put it into your hand\.) then (put the rest on the bottom of your library in a random order)\.?$/i, '$1 $2'); // Memorial to Unity
  t = t.replace(/^if you control at least (\w+) other (\w+?)s, (?!you may have)(.+?)\.?$/i, 'if $1 other $2s: $3'); // Roiling Canopy
  t = t.replace(/^choose target permanent you control\. draw a card, then another player of your choice may gain control of that permanent\.?$/i, 'stardew valley');
  t = t.replace(/^(?:you may )?play the exiled card without paying its mana cost if (a library has twenty or fewer cards in it|each player has no cards in hand)\.?$/i, 'play the hidden card if $1'); // Shelldock Isle, Howltooth Hollow
  t = t.replace(/^if this land is tapped, put a storage counter on it\.?$/i, 'a storage counter if this land is tapped');
  t = t.replace(/^tap target creature without flying that's attacking you\. it doesn't untap during its controller's untap step for as long as this land remains tapped\.?$/i, "tap target creature an opponent controls"); // Ice Floe (no lock)
  t = t.replace(/^prevent all damage a source of your choice would deal this turn\.?$/i, 'unkept effect: no source chosen'); // Prahv
  t = t.replace(/^(?:you may )?sacrifice this land\. if you do, return each card exiled with this land to the battlefield under its owner's control\.?$/i, 'unkept effect: safe haven stays'); // Safe Haven
  t = t.replace(/^exile the top card of your library\. until your next turn, you may cast it if it's an instant or sorcery spell\.?$/i, 'exile the top card of your library. you may play it this turn'); // Nivix (this turn)
  t = t.replace(/^prevent the next 1 damage that would be dealt to target creature this turn\.?$/i, 'prevent the next 1 damage that would be dealt to any target this turn'); // Oasis
  t = t.replace(/^(?:you may )?exile a card from your hand\. if you do, untap this land\.?$/i, 'forsaken city wakes');
  t = t.replace(/^target creature with flying has base power 0 until end of turn\.?$/i, 'their best flier has base power 0'); // Island of Wak-Wak
  t = t.replace(/^untap target attacking creature with shadow\. prevent all combat damage that would be dealt to and dealt by that creature this turn\.?$/i, 'unkept effect: no shadow'); // Maze of Shadows
  t = t.replace(/^choose two target blocking creatures controlled by the same opponent\..*$/i, 'unkept effect: blocks stay'); // Sorrow's Path
  t = t.replace(/^it deals 2 damage to you and each creature you control\.?$/i, 'this land deals 2 damage to you. this land deals 2 damage to each creature you control'); // Sorrow's Path
  t = t.replace(/^if you control three or fewer lands, you gain 1 life\.?$/i, 'gain 1 life with three or fewer lands'); // Sheltered Valley
  t = t.replace(/^remove a depletion counter from this land\.?$/i, 'remove a depletion counter from this land now'); // River Delta & co
  t = t.replace(/^scry 1\. if you weren't the starting player, you may untap forsaken crossroads instead\.?$/i, 'scry 1'); // Forsaken Crossroads
  t = t.replace(/^(?:you may )?put a card an opponent owns from exile into that player's graveyard\. if you do, untap processing plant\. otherwise, exile the top card of each opponent's library\.?$/i, "the opponent exiles their top 1"); // Processing Plant (no untap)
  t = t.replace(/^exile the bottom card of target opponent's library\.?$/i, 'the opponent exiles their bottom card'); // The Heron Moon
  t = t.replace(/^put a card exiled with this land into its owner's hand\.?$/i, 'a card exiled with this land to your hand'); // The Mystical Archive
  t = t.replace(/^search your library for a land card with a basic land type, put it onto the battlefield, then shuffle\.?$/i, 'you fetch a land with a basic type'); // Potential Horizon
  // ---- Colorless cards: Equipment and Eldrazi ----
  t = t.replace(/^that player discards a card and you untap all lands you control\.?$/i, 'each opponent discards a card. untap all lands you control'); // Sword of Feast and Famine
  t = t.replace(/^exile up to one target creature you own, then search your library for a basic land card\. put both cards onto the battlefield under your control, then shuffle\.?$/i, 'hearth and home');
  t = t.replace(/^put a \+1\/\+1 counter on a creature you control, then proliferate\.?$/i, 'put a +1/+1 counter on target creature you control. proliferate'); // Sword of Truth and Justice
  t = t.replace(/^exile the top two cards of your library\. you may play those cards this turn\. you may play an additional land this turn\.?$/i, 'forge and frontier');
  t = t.replace(/^this equipment deals damage to that player equal to the number of cards in their hand and you gain 1 life for each card in your hand\.?$/i, 'war and peace');
  t = t.replace(/^you create a 2\/2 green wolf creature token and that player mills ten cards\.?$/i, 'create a 2/2 green wolf creature token. each opponent mills ten cards'); // Sword of Body and Mind
  t = t.replace(/^surveil 2\. then you may cast an instant or sorcery spell with mana value 2 or less from your graveyard without paying its mana cost\..*$/i, 'once and future');
  t = t.replace(/^draw a card, then you may cast a spell from your hand with mana value less than or equal to that damage without paying its mana cost\.?$/i, 'draw a card. cast a spell from your hand up to the equipped creature\'s power for free'); // Buster Sword
  t = t.replace(/^(?:you may )?cast an instant or sorcery spell from your hand with mana value less than or equal to that damage without paying its mana cost\.?$/i, 'cast an instant or sorcery from your hand up to the equipped creature\'s power for free'); // Glamdring
  t = t.replace(/^(?:•\s*)?equipped creature gets ([+-]\d+)\/([+-]\d+)(?: and gains ([a-z ]+?))? until end of turn\.?$/i, (all, p, q, k) => `equipped creature pumps ${p} ${q}${k ? ` ${k}` : ''}`); // Umezawa's Jitte, Adventuring Gear, Leering Emblem, Luxior
  t = t.replace(/^(?:•\s*)?put a \+1\/\+1 counter on equipped creature\.?$/i, 'equipped creature gets a +1/+1 counter'); // Lost Jitte, Tarrian's Soulcleaver
  t = t.replace(/^untap equipped creature\.?$/i, 'equipped creature untaps'); // Sting, Cloak of the Philosopher
  t = t.replace(/^regenerate equipped creature\.?$/i, 'equipped creature regenerates'); // Ring of Xathrid
  t = t.replace(/^equipped creature gains (\w+) until end of turn\.?$/i, 'equipped creature pumps +0 +0 $1'); // Ring of Evos Isle
  t = t.replace(/^put a \+1\/\+1 counter on each creature you control\. if you have the city's blessing, put two \+1\/\+1 counters on each creature you control instead\.?$/i, 'anduril counters'); // Andúril, Narsil Reforged
  t = t.replace(/^create two tapped 1\/1 white spirit creature tokens with flying\. if that creature is legendary, instead create two of those tokens that are tapped and attacking\.?$/i, 'anduril spirits');
  t = t.replace(/^tap target creature defending player controls and put a stun counter on it\. then (?:mjölnir|this equipment) deals damage to each opponent equal to the number of tapped creatures that opponent controls\.?$/i, 'mjolnir strikes');
  t = t.replace(/^choose a creature type\. create a treasure token for each creature you control of that type\.?$/i, 'a treasure for each creature of your most common type'); // Orcrist
  t = t.replace(/^destroy all permanents other than this equipment\.?$/i, 'worldslayer');
  t = t.replace(/^(?:\{2\}: )?if this equipment isn't a creature, it becomes a 0\/0 construct hero artifact creature with flying and "this creature gets \+1\/\+1 for each artifact you control" until end of turn\.?$/i, 'iron man suits up');
  t = t.replace(/^defending player reveals cards from the top of their library until they reveal a land card\. the creature gets \+1\/\+0 until end of turn for each card revealed this way\. that player puts the revealed cards into their graveyard\.?$/i, 'trepanation');
  t = t.replace(/^exile the top card of that player's library\. if it's a permanent card, you may put it onto the battlefield under your control\. if you don't, create a 1\/1 blue fish creature token\.?$/i, 'fishing gear');
  t = t.replace(/^equipped creature or a creature you control named vecna gets \+x\/\+x until end of turn, where x is the number of cards in your hand\.?$/i, 'vecna pumps by hand');
  t = t.replace(/^put a hone counter on sting for each creature target opponent controls\. attach sting to up to one target creature you control\.?$/i, 'sting hones');
  t = t.replace(/^if it was cast from your graveyard, attach it to target creature you control\.?$/i, 'attach it if cast from your graveyard'); // Rocket-Powered Goblin Glider
  t = t.replace(/^(?:you may )?put a creature card from your hand onto the battlefield and attach this equipment to it\.?$/i, 'deathrender'); // Deathrender
  t = t.replace(/^return that card to the battlefield under your control if it's a samurai card\.?$/i, 'oathkeeper returns a samurai');
  t = t.replace(/^(?:you may )?attach it to target creature you control\. if you do, that creature gains first strike until end of turn and must be blocked this turn if able\.?$/i, 'magitek attaches'); // Magitek Scythe (not lured)
  t = t.replace(/^(?:you may )?copy the exiled card\. if you do, you may cast the copy without paying its mana cost\.?$/i, 'unkept effect: no copy'); // Spellbinder
  t = t.replace(/^until end of turn, equipped creature gets \+x\/\+0, where x is the number of times this ability has resolved this turn\.?$/i, 'cudgels');
  t = t.replace(/^it doesn't untap during its controller's next untap step\.?$/i, 'unkept effect: it untaps'); // Stitcher's Graft
  t = t.replace(/^until end of turn, this permanent becomes a 4\/4 spirit artifact creature that's no longer an equipment\.?$/i, 'haunted plate mail rises');
  t = t.replace(/^equipped creature can't be blocked this turn\. sacrifice it at the beginning of the next end step\.?$/i, 'wings of hubris');
  t = t.replace(/^(?:you may )?sacrifice a permanent other than that creature or this equipment\. if you do, draw a card\.?$/i, 'saw'); // Saw
  t = t.replace(/^(?:you may )?return a land you control to its owner's hand\. if you do, the creature gets \+2\/\+2 until end of turn\.?$/i, 'slab hammer');
  t = t.replace(/^target player sacrifices a permanent of their choice for each blood counter on this equipment\.?$/i, 'the opponent sacrifices per blood counter'); // Rakdos Riteknife
  t = t.replace(/^attach the aetherspark to up to one target creature you control\. put a \+1\/\+1 counter on that creature\.?$/i, 'attach this to your best creature with a counter');
  t = t.replace(/^attach this equipment to up to one target creature you control\.?$/i, 'attach this to your best creature'); // Luxior
  t = t.replace(/^add ten mana of any one color\.?$/i, 'ten mana of one color'); // The Aetherspark
  t = t.replace(/^(?:you may )?search your library, hand, and\/or graveyard for a rune card and put it onto the battlefield attached to this equipment\. if you search your library this way, shuffle\.?$/i, 'unkept effect: no rune'); // Runed Crown
  t = t.replace(/^if you control equipment named helm of kaldra, sword of kaldra, and shield of kaldra, create kaldra, a legendary 4\/4 colorless avatar creature token\. attach those equipment to it\.?$/i, 'kaldra assembles');
  // Eldrazi
  t = t.replace(/(^|\.\s+)if a dragon is dealt damage this way, destroy it(?=\.|$)/i, '$1unkept effect: no dragon check'); // The Black Arrow
  t = t.replace(/^mill six cards, then put all instant and sorcery cards from among them into your hand\.?$/i, 'gleam of death');
  t = t.replace(/^defending player exiles the top twenty cards of their library\.?$/i, 'the opponent exiles their top 20'); // Ulamog, the Ceaseless Hunger
  t = t.replace(/^target opponent exiles the top half of their library, rounded up\.?$/i, 'the opponent exiles the top half of their library'); // Ulamog, the Defiler
  t = t.replace(/^this creature deals damage equal to the total mana value of other permanents you control to each opponent\.?$/i, 'mega flare');
  t = t.replace(/^each player looks at the top five cards of their library and may reveal a land card and\/or an instant or sorcery card from among them\..*$/i, 'explore the vastlands'); // (yours only)
  t = t.replace(/^draw a card, then you may put a permanent card with mana value less than or equal to the number of lands you control from your hand onto the battlefield tapped\.?$/i, 'anticausal vestige');
  t = t.replace(/^(?:you may )?search your library for a colorless creature card with mana value 7 or greater, reveal it, then shuffle and put that card on top\.?$/i, 'conduit of ruin');
  t = t.replace(/^gain control of all creatures target player controls\.?$/i, "gain control of all the opponent's creatures"); // Emrakul, the World Anew
  t = t.replace(/^sacrifice all creatures you control\.?$/i, 'sacrifice all your creatures');
  t = t.replace(/^up to two target players each manifest two cards from their hands\. for each card manifested this way, you draw a card\.?$/i, 'draw two cards'); // Kozilek, the Broken Reality (no one manifests)
  t = t.replace(/^(?:you may )?exile your hand\. if you do, draw three cards\.?$/i, 'herigast'); // Herigast
  t = t.replace(/^counter target spell an opponent controls unless they pay \{1\}\.?$/i, 'unkept effect: no spell to counter'); // Hope-Ender Coatl (cast on your turn)
  t = t.replace(/^exile up to one target noncreature, nonland permanent an opponent controls with mana value 4 or less\. if you do, .+$/i, 'thief of existence'); // (no leave trigger)
  t = t.replace(/^(?:you may )?put (a card|two cards) (?:an opponent owns|your opponents own) from exile into (?:that player's|their owners') graveyards?\. if you do, (.+?)\.?$/i, (all, n, rest) => `process ${/two/i.test(n) ? 2 : 1}: ${rest}`); // processors
  t = t.replace(/^target opponent reveals their hand\. you choose from it a nonland card with mana value 3 or less and a card with mana value 4 or greater\. that player discards those cards\.?$/i, 'mindbender');
  t = t.replace(/^(?:you may )?pay \{1\}\{c\}\. if you do, (.+?)\.?$/i, 'pay {1}{C} to: $1'); // Eldrazi Obligator, Bearer of Silence
  t = t.replace(/^if \{c\} wasn't spent to cast it, target opponent may put a creature card from their hand onto the battlefield\.?$/i, 'unkept effect: {C} was spent'); // Wumpus Aberration
  t = t.replace(/^each opponent gets two poison counters, then each opponent with more than two cards in hand discards cards equal to the difference\.?$/i, 'kozilek compleated');
  t = t.replace(/^choose one\. if it was kicked, choose both instead\.?$/i, 'unkept effect: no mode'); // Depth Defiler
  t = t.replace(/^put a blight counter on target land\. for as long as that land has a blight counter on it, .+$/i, 'blight a land'); // Ultima
  t = t.replace(/^(?:you may )?have this creature's base power and toughness become equal to that creature's power and toughness until end of turn\.?$/i, 'mimic the creature that entered'); // Eldrazi Mimic
  t = t.replace(/^exile all cards from your library face down, then shuffle all cards from your graveyard into your library\.?$/i, 'inverter of truth');
  t = t.replace(/^look at the top card of your library\. if it's a creature card, you may reveal it and put it into your hand\. if you don't put the card into your hand, you may put it into your graveyard\.?$/i, 'territory culler');
  t = t.replace(/^exile up to two target cards from graveyards\. you gain 3 life\.?$/i, 'the hearse exiles two cards from a graveyard. you gain 3 life'); // Rooftop Percher
  t = t.replace(/^target opponent exiles the top card of their library\. if it's a land card, you may return this creature to its owner's hand\.?$/i, 'the opponent exiles their top 1'); // Dimensional Infiltrator (stays)
  t = t.replace(/^target opponent exiles the top card of their library\.?$/i, 'the opponent exiles their top 1'); // Thought Harvester
  t = t.replace(/^target creature can't block this creature this turn\.?$/i, "their best creature can't block this turn"); // Kozilek's Pathfinder
  t = t.replace(/^(?:you may )?draw x cards, where x is the number of colors of mana spent to cast this spell\. if you draw one or more cards this way, discard two cards\.?$/i, 'unkept effect: colorless mana'); // Transcendent Archaic
  t = t.replace(/^if you control another colorless creature, each opponent loses 2 life\.?$/i, 'each opponent loses 2 life if you control another colorless creature'); // Dominator Drone
  t = t.replace(/^target opponent exiles a card from their hand\.?$/i, 'the opponent exiles a card from their hand with karn'); // Mindmelter
  t = t.replace(/^defending player loses (\d+) life\.?$/i, 'each opponent loses $1 life'); // Silent Skimmer
  t = t.replace(/^each creature with toughness greater than its power can't block this turn\.?$/i, "their creatures with more toughness than power can't block"); // Immobilizer Eldrazi
  t = t.replace(/^you lose 1 life unless you control another colorless creature\.?$/i, 'reaver drone'); // Reaver Drone
  t = t.replace(/^(?:you|it) draw(?:s)? a card and you lose 1 life\.?$/i, 'draw a card. you lose 1 life'); // Bilbo's Ring
  // ---- Colorless cards: lands ----
  t = t.replace(/(^|\.\s+)that player may search their library for a land card with a basic land type, put it onto the battlefield, then shuffle(?=\.|$)/i, '$1the opponent fetches a land with a basic type'); // Boseiju
  t = t.replace(/^search your library for an artifact card with mana cost \{0\} or \{1\}, put it onto the battlefield, then shuffle\.?$/i, 'search your library for an artifact card with mana value 1 or less, put it onto the battlefield, then shuffle'); // Urza's Saga
  t = t.replace(/^the next spell you cast this turn has improvise\.?$/i, 'unkept effect: no improvise'); // Archway of Innovation
  t = t.replace(/^target creature you control connives x, where x is the number of creatures that died this turn\.?$/i, 'your best creature connives for each death this turn');
  t = t.replace(/^you may sacrifice an artifact or creature\. if you do, draw two cards\.?$/i, 'sacrifice your worst artifact or creature to draw two'); // Reactor Raid
  t = t.replace(/^two target creatures you control that share a creature type can't be blocked this turn\.?$/i, "two of your creatures that share a type can't be blocked this turn"); // Secret Tunnel
  t = t.replace(/^if you control at least (\w+) other (\w+?)s, you may have (?:this land|.+?) deal (\d+) damage to any target\.?$/i, 'valakut: $1 other $2s, $3 damage'); // Valakut
  t = t.replace(/^return a land you control to its owner's hand\. if another desert was returned this way, surveil 1\.?$/i, 'arid archway returns a land');
  t = t.replace(/^create a token that's a copy of target artifact or enchantment you control, except it's legendary\.?$/i, "create a token that's a copy of target artifact or enchantment you control"); // Adagia (not legendary here)
  t = t.replace(/^look at the top x cards of your library, where x is the number of artifacts you control\. put one of those cards into your hand and the rest on the bottom of your library in a random order\.?$/i, 'fomori digs');
  t = t.replace(/^target creature you control gains firebending (\d+) until end of turn\.?$/i, 'unkept effect: no firebending'); // Fire Nation Palace
  t = t.replace(/(^|\.\s+)for as long as that creature has a shadow counter on it, it's a wraith in addition to its other types(?=\.|$)/i, '$1unkept effect: not a wraith'); // Minas Morgul
  t = t.replace(/^target opponent mills half their library, rounded down\.?$/i, 'the opponent mills half their library'); // Overture
  t = t.replace(/(^|\.\s+)then if there are four or more charge counters on it, you may remove those counters and transform it(?=\.|$)/i, '$1the amulet transforms at four charge counters'); // Primal Amulet
  t = t.replace(/^(?:you may )?exile a colorless card with mana value 7 or greater from your hand\.?$/i, 'exile a big colorless card from your hand with this'); // Ugin's Labyrinth
  t = t.replace(/^put a \+1\/\+1 counter on each frog, rabbit, raccoon, or squirrel you control that entered the battlefield this turn\.?$/i, 'counters on your new frogs, rabbits, raccoons and squirrels'); // Oakhollow Village
  t = t.replace(/^prevent the next (\d+) damage that would be dealt to target legendary creature this turn\.?$/i, 'prevent the next $1 damage that would be dealt to target creature this turn'); // Eiganjo Castle (any creature)
  t = t.replace(/^flip a coin\. if you win the flip, create a treasure token\.?$/i, 'flip a coin. if you win, create a treasure token'); // The Gold Saucer
  t = t.replace(/^whenever you attack this turn, create two 1\/1 red warrior creature tokens that are tapped and attacking\. sacrifice them at the beginning of the next end step\.?$/i, 'warriors join your attacks this turn'); // Dalkovan Encampment
  t = t.replace(/^sacrifice it unless you tap an untapped permanent you control\.?$/i, 'command bridge taps a permanent or goes');
  t = t.replace(/^search your library for an aura card and\/or an equipment card, reveal them, put them into your hand, then shuffle\.?$/i, 'search your library for an aura card, reveal it, put it into your hand, then shuffle. search your library for an equipment card, reveal it, put it into your hand, then shuffle'); // Axgard Armory
  // ---- Colorless cards: planeswalkers and Vehicles ----
  t = t.replace(/^until your next turn, up to one target noncreature artifact becomes an artifact creature with power and toughness each equal to its mana value\.?$/i, 'karn animates an artifact');
  t = t.replace(/^you may reveal an artifact card you own from outside the game or choose a face-up artifact card you own in exile\. put that card into your hand\.?$/i, 'an artifact card you own in exile to your hand');
  t = t.replace(/^reveal the top two cards of your library\. an opponent chooses one of them\. put that card into your hand and exile the other with a silver counter on it\.?$/i, 'karn reveals two');
  t = t.replace(/^pay any amount of mana\. look at that many cards from the top of your library, then put one of those cards into your hand and the rest on the bottom of your library in a random order\.?$/i, 'karn digs with all your mana');
  t = t.replace(/^target player exiles a card from their hand\.?$/i, 'the opponent exiles a card from their hand with karn'); // Karn Liberated (the opponent)
  t = t.replace(/^restart the game, leaving in exile all non-aura permanent cards exiled with karn\. then put those cards onto the battlefield under your control\.?$/i, "karn's exiled permanents come to you");
  t = t.replace(/^(?:you may )?put a creature card exiled with (?:this vehicle|.+?) onto the battlefield under your control\.?$/i, 'a creature card exiled with this vehicle comes to you'); // Nautiloid Ship
  t = t.replace(/^exile up to two target cards from a single graveyard\.?$/i, 'the hearse exiles two cards from a graveyard');
  t = t.replace(/^exile each creature that crewed it this turn\. return them to the battlefield tapped under their owner's control at the beginning of the next end step\.?$/i, 'the creatures that crewed it blink until the end step');
  t = t.replace(/^create a treasure token for each creature that crewed it this turn\.?$/i, 'a treasure for each creature that crewed it');
  t = t.replace(/^if an assassin crewed it this turn, draw a card\. (?:adrestia|this vehicle) becomes an assassin in addition to its other types until end of turn\.?$/i, 'adrestia checks for an assassin');
  t = t.replace(/^put a \+1\/\+1 counter on target creature that crewed it this turn\. then if that creature is a mutant, ninja, or turtle, double the number of \+1\/\+1 counters on it\.?$/i, 'turtle van grows its crew');
  t = t.replace(/^untap another target artifact or creature you control\.?$/i, 'untap your best other tapped artifact or creature'); // Mobile Garrison
  t = t.replace(/^vehicles you control become artifact creatures until end of turn\.?$/i, 'your vehicles become artifact creatures until end of turn'); // The Thanos-Copter
  t = t.replace(/^put a phyresis counter on (?:weatherlight compleated|this vehicle)\. then draw a card if it has seven or more phyresis counters on it\. if it doesn't, scry 1\.?$/i, 'weatherlight gets a phyresis counter');
  t = t.replace(/^until end of turn, (?:this vehicle|dermotaxi) becomes a copy of the exiled card, except it's a vehicle artifact in addition to its other types\.?$/i, 'dermotaxi copies its exiled card');
  t = t.replace(/(^|\.\s+)then if there are no charge counters on (?:this vehicle|.+?), create a treasure token and a 1\/1 colorless pilot creature token with "this token crews vehicles as though its power were 2 greater\."\.?"?$/i, '$1bankbuster pays out if empty'); // Reckoner Bankbuster
  // ---- Blue cards, batch 20 ----
  t = t.replace(/^return all permanents to their owners' hands\.\s+each player chooses up to seven cards in their hand, then shuffles the rest into their library\.\s+each player loses all unspent mana\.?$/i, 'worldpurge'); // (before Upheaval's rule)
  t = t.replace(/^blink shuffles their best creature away\.?$/i, 'blink shuffles their best creature away');
  t = t.replace(/^(?:you may )?discover x, where x is its toughness\.?$/i, 'discover by its toughness'); // Dinosaur Egg
  t = t.replace(/^you may sacrifice two islands to do "untap this creature"$|^(?:you may )?sacrifice two islands\. if you do, untap this creature\.?$/i, 'leviathan wakes');
  t = t.replace(/^(?:vivid\s*[—-]\s*)?seek (?:x|\d+) cards that each share a color with one or more permanents you control.*$/i, 'seek one nonland card'); // Circadian Struggle (one)
  t = t.replace(/^starting intensity 1 draw a card\..*intensify(?: by 1)?\.?$/i, 'draw a card'); // Piece It Together
  t = t.replace(/^sneak into your parents' closet to get a deck\..*$/i, 'unkept effect: no brother'); // Fraternal Exaltation
  t = t.replace(/^if you do, (each opponent loses 2 life|put a \+1\/\+1 counter on each creature you control|create a 1\/1 white soldier creature token)\.?$/i, '$1'); // the Alora and Imoen tricksters
  t = t.replace(/^its controller seeks a creature card\.?$/i, 'unkept effect: no polymorph'); // Obscura Polymorphist
  t = t.replace(/(^|\.\s+)starting intensity \d+ draw (?:a card|a number of cards equal to this spell's intensity)(?=\.|$)/i, '$1draw a card'); // Hymn to the Ages, Piece It Together
  t = t.replace(/(^|\.\s+)(?:all chorus cards you own intensify(?: by 1)?|if (?:piece it together's|this spell's) intensity is 4, instead take an extra turn after this one|cards you own named piece it together intensify(?: by 1)?)(?=\.|$)/i, '$1unkept effect: no intensity');
  t = t.replace(/(^|\.\s+)starting intensity 3 add x \{u\} and x \{r\}, where x is this spell's intensity(?=\.|$)/i, '$1summitfest mana'); // Summitfest Closing Ceremony
  t = t.replace(/(^|\.\s+)starting intensity 3 return any number of creature cards with total mana value x or less from your graveyard to the battlefield, where x is [^.]+?'s intensity(?=\.|$)/i, '$1return target creature card with mana value 3 or less from your graveyard to the battlefield'); // Legion's Chant (one card)
  t = t.replace(/^if five or more mana was spent to cast it, this card intensifies\.?$/i, 'unkept effect: no intensity');
  t = t.replace(/(^|\.\s+)return all permanents to their owners' hands(?=\.|$)/i, '$1return all permanents'); // Upheaval
  t = t.replace(/^seek a nonland artifact card with mana value 1 or less and put it onto the battlefield\..*$/i, 'prize an artifact'); // Plunderer's Prize
  t = t.replace(/(^|\.\s+)seek (?:x|\d+) cards that each share a color with one or more permanents you control(?=\.|$)/i, '$1seek one nonland card'); // Circadian Struggle (one)
  t = t.replace(/(^|\.\s+)if you weren't the starting player, this spell costs \{1\} less to cast(?=\.|$)/i, '$1unkept effect: full cost');
  t = t.replace(/^oglor sifts\.?$/i, 'oglor sifts'); // Oglor (plainLine)
  t = t.replace(/^exile a random card from your library\.?$/i, 'unkept effect: no exile'); // Tempest Trapper
  t = t.replace(/^spells you cast from your graveyard this turn cost \{2\} less to cast\.?$/i, 'unkept effect: no discount'); // Shellfish Scholar
  t = t.replace(/^(?:you may )?copy a card exiled with signature spells\.?$/i, 'unkept effect: no signature'); // Signature Spells
  t = t.replace(/(^|\.\s+)up to three target creatures can't be blocked this turn(?=\.|$)/i, '$1your best three sneak'); // There
  t = t.replace(/^seek a non-shark card\. discard that card at the beginning of the next end step\.?$/i, 'unkept effect: no seek'); // Arius
  t = t.replace(/^if you have an \{e\}, control a blood, .+ you win the game\.?$/i, 'unkept effect: no win'); // Wowzer
  t = t.replace(/^seek two creature cards from among the top ten cards of your library, then shuffle\..*$/i, 'seek two creature cards'); // Grow Old Together
  t = t.replace(/(^|\.\s+)if you have no land cards in your hand, seek a land card and a nonland card(?=\.|$)/i, '$1bounty seeks'); // Bounty of the Deep
  t = t.replace(/(^|\.\s+)otherwise, seek two nonland cards(?=\.|$)/i, '$1unkept effect: sought above');
  t = t.replace(/^tap x creatures, where x is a number from 0 to 5 chosen at random\.?$/i, 'tap some of theirs at random'); // Saji's Torrent
  t = t.replace(/^put a random (instant|sorcery) card from your library into your graveyard\.?$|^then put a random (instant|sorcery) card from your library into your graveyard\.?$/i, (all, a, b) => `a random ${a || b} to the graveyard`); // Geist of Regret
  t = t.replace(/^put a base (?:power|toughness) 4 counter on target creature\.?$/i, 'unkept effect: no base counters'); // Two by Four
  t = t.replace(/(^|\.\s+)seek a land card and put it onto the battlefield(?=\.|$)/i, '$1a random land comes in'); // Nesting Grounds
  t = t.replace(/^exile the top card of target opponent's library face down\.?$/i, 'jester takes their top'); // Thought-String Analyst
  t = t.replace(/^you may look at and play that card for as long as it remains exiled, and mana of any type can be spent to cast that spell\.?$/i, 'unkept effect: played above');
  t = t.replace(/(^|\.\s+)if a permanent you controlled explored this turn, seek a merfolk card instead(?=\.|$)/i, '$1unkept effect: no merfolk'); // Herald's Reveille
  t = t.replace(/^choose one that wasn't chosen during your last combat\s*[—-]?$/i, 'unkept effect: any mode'); // Yotian Courier
  t = t.replace(/(^|\.\s+)(?:sneak into your parents' closet to get a deck|your new brother is joining the game)(?=\.|$)/i, '$1unkept effect: no brother'); // Fraternal Exaltation
  t = t.replace(/^draw a card for each creature you control that dealt combat damage to a player this turn\.?$/i, 'draw per attacker'); // Night of the Flying Merfolk
  t = t.replace(/(^|\.\s+)forbidden target player draws three cards(?=\.|$)/i, '$1draw three cards'); // Can't Quite Recall
  t = t.replace(/(^|\.\s+)play (?:x|\d+) random fast effects(?=\.|$)/i, '$1unkept effect: no whimsy'); // Whimsy
  t = t.replace(/^it becomes a 2\/1 artifact creature and gains flying\.?$/i, 'unkept effect: stays a planet'); // Vv'viza
  t = t.replace(/^you may discard your hand and draw three cards\.?$/i, 'ambergris refills');
  t = t.replace(/^secretly choose land or nonland\.?$/i, 'unkept effect: no guessing'); // Cunning Azurescale
  t = t.replace(/(^|\.\s+)secretly choose land or nonland(?=\.|$)/i, '$1unkept effect: no guessing');
  // ---- Blue cards, batch 19, chunk 2 ----
  t = t.replace(/(^|\.\s+)then you may exile an instant or sorcery card from your hand\..*$/i, '$1unkept effect: no seek'); // Unexpected Conversion
  t = t.replace(/^the next (?:noncreature|dragon) spell you cast (?:this turn )?costs \{\d\} less to cast\.?$|^artifact, instant, and sorcery spells you cast this turn cost \{2\} less to cast\.?$/i, 'unkept effect: no discount'); // Xho Cai, Urza
  t = t.replace(/(^|\.\s+)the next dragon spell you cast costs \{2\} less to cast(?=\.|$)/i, '$1unkept effect: no discount'); // Stonehide Ancient's adventure
  t = t.replace(/^this ability triggers only twice each turn\.?$/i, 'unkept effect: no limit'); // Nadu
  t = t.replace(/^count the number of cards in your hand\.?$|^you may cast a spell with mana value equal to that number from your hand without paying its mana cost\.?$/i, 'unkept effect: no bowls'); // The Conundrum of Bowls
  t = t.replace(/^draw a card if your library has more cards in it than target opponent's library\.?$/i, 'irenicus weighs libraries');
  t = t.replace(/^otherwise, each opponent mills five cards\.?$/i, 'unkept effect: weighed above');
  t = t.replace(/^choose a 10-digit number at random and write it down\.?$/i, 'unkept effect: no number');
  t = t.replace(/(^|\.\s+)untap up to four lands you control(?=\.|$)/i, '$1untap four of your lands'); // Wrath of Leknif
  t = t.replace(/^if there are one or more oil counters on glistening extractor, seek a card with mana value equal to the number of oil counters on glistening extractor\.?$/i, 'extractor seeks');
  t = t.replace(/^remove an oil counter from glistening extractor\.?$/i, 'unkept effect: removed above');
  t = t.replace(/^until your next turn, whenever a creature attacks you or tasha, unholy archmage, put a -1\/-1 counter on that creature\.?$|^that creature gains ward \{2\}\.?$/i, 'unkept effect: no tasha watch');
  t = t.replace(/^target opponent puts a creature card of their choice from their graveyard onto the battlefield under your control\.?$/i, 'take their worst dead creature');
  t = t.replace(/^target opponent reveals cards from the top of their library until they reveal three creature cards\..*$/i, 'tasha raids their library');
  t = t.replace(/^up to one target attacking creature can't be blocked this turn\.?$/i, 'your best attacker sneaks'); // Alora
  t = t.replace(/^at the beginning of the next end step, return that creature to its owner's hand\.?$/i, 'unkept effect: it stays');
  t = t.replace(/^if you do, create a treasure token\.?$/i, 'create a treasure token');
  t = t.replace(/^if you do, sacrifice it unless you pay its mana cost reduced by \{2\}\.?$/i, 'unkept effect: it stays'); // Flash
  t = t.replace(/^seek three nonland cards, then nonland cards in your hand perpetually gain .+$/i, 'seek three nonland cards'); // Discover the Formula
  t = t.replace(/^if you do, draw a card\.?$/i, 'draw a card'); // Imoen, Wise Trickster
  t = t.replace(/^if you do, imoen deals 2 damage to each opponent\.?$/i, 'this creature deals 2 damage to each opponent'); // Imoen, Chaotic Trickster
  t = t.replace(/^you may shuffle them into your library\.?$|^if you do, seek two cards\.?$/i, 'unkept effect: you keep them'); // Choice of Fortunes
  t = t.replace(/^exile three random cards from your library face down and look at them\.?$/i, 'reckoning exiles three');
  t = t.replace(/^for as long as they remain exiled, you may play one of those cards\.?$/i, 'unkept effect: played above');
  t = t.replace(/^\[a1\] .+$|^\[b1\] .+$/i, 'unkept effect: convention choices'); // Convention Maro
  t = t.replace(/^put a \+1\/\+1 counter on water weird if the top card of your library is a nonland card\.?$/i, 'water weird checks');
  t = t.replace(/^otherwise, you may mill a card\.?$/i, 'unkept effect: checked above');
  t = t.replace(/^creatures you control that are otters and\/or enchantments get \+1\/\+1 until end of turn\.?$/i, 'otters grow'); // Enduring Friendship
  t = t.replace(/^prevent all damage that would be dealt to and dealt by that permanent until your next turn\.?$/i, 'unkept effect: no prevention'); // Kiora, the Tide's Fury
  t = t.replace(/^if the gift wasn't promised, each other player also shuffles their hand and graveyard into their library\.?$/i, 'unkept effect: only you'); // Archival Whorl
  t = t.replace(/^draws seven cards\.?$/i, 'draw seven cards');
  t = t.replace(/(^|\.\s+)beam me up \{[^.]*?(?=\.|$)/i, '$1unkept effect: no beaming'); // Open Communications
  t = t.replace(/^discard your hand to search your library for 1996 world champion.*$|^put 1996 world champion on top of it\.?$|^use this ability only at the beginning of your upkeep, and only if 1996 world champion is in your library\.?$/i, 'unkept effect: never activated');
  t = t.replace(/^you may put a creature card from your hand onto the battlefield\. if you do, sacrifice it unless you pay its mana cost reduced by \{2\}\.?$/i, 'flash a creature in'); // Flash
  t = t.replace(/^seek two cards\. you may shuffle them into your library\..*$/i, 'seek two cards'); // Choice of Fortunes
  t = t.replace(/(^|\.\s+)(?:x|\d+) can't be 0(?=\.|$)/i, '$1unkept effect: x');
  t = t.replace(/^exile three random cards from your library face down and look at them\.\s+for as long as they remain exiled, you may play one of those cards\.?$/i, 'reckoning exiles three');
  t = t.replace(/(^|\.\s+)if the gift wasn't promised, each other player also shuffles their hand and graveyard into their library(?=\.|$)/i, '$1unkept effect: only you'); // Archival Whorl
  t = t.replace(/(^|\.\s+)if the gift wasn't promised, each other player also shuffles their hand and graveyard into their library, then draws seven cards(?=\.|$)/i, '$1unkept effect: only you');
  t = t.replace(/^target player discards a card for each spell you've cast this turn\.?$/i, 'they discard per your spells'); // Stone Drake
  // ---- Blue cards, batch 19, chunk 1 ----
  t = t.replace(/(^|\.\s+)target spell or permanent becomes the color of your choice until end of turn(?=\.|$)/i, '$1unkept effect: no color change'); // Illusion
  t = t.replace(/(^|\.\s+)if this spell was cast from a graveyard, put a \+1\/\+1 counter on each of them for every three cards in your graveyard(?=\.|$)/i, '$1cadets grow from the graveyard'); // Recursive Recruitment
  t = t.replace(/^look at the top (?:x|\d+) cards of target opponent's library\.\s+exile one of those cards and put the rest back on top of that player's library in any order\.?$/i, 'sealed fate');
  t = t.replace(/(^|\.\s+)shuffle up to four cards you own from outside the game into your library(?=\.|$)/i, '$1unkept effect: no sideboard'); // Research
  t = t.replace(/(^|\.\s+)create a 3\/1 red elemental creature token unless any opponent has you draw a card\.\s+repeat this process two more times(?=\.|$)/i, '$1development'); // Development
  t = t.replace(/^put a creature you control on top of its owner's library\.?$/i, 'your worst goes on top'); // Nulltread Gargantuan
  t = t.replace(/(^|\.\s+)prevent the next 2 damage that would be dealt to target creature this turn(?=\.|$)/i, '$1unkept effect: no prevention'); // Stand
  t = t.replace(/^target player reveals their hand, then you choose a card other than a basic land card from it\.\s+search that player's graveyard, hand, and library for all cards with the same name as the chosen card and exile them\.\s+then that player shuffles\.?$/i, 'lobotomy');
  t = t.replace(/^you draw a card and that opponent discards a card\.?$/i, 'you draw, they discard'); // Fungal Shambler
  t = t.replace(/^attach all auras enchanting target permanent to another permanent with the same controller\.?$/i, 'unkept effect: auras stay'); // Glamer Spinners
  t = t.replace(/^if \{u\} was spent to cast this spell, return up to one target creature to its owner's hand\.\s+if \{b\} was spent to cast this spell, target player reveals their hand, you choose a nonland card from it, then that player discards that card\.?$/i, "river's grasp");
  t = t.replace(/^if you control a ral planeswalker, this creature gets \+1\/\+0 for each card in your hand until end of turn\.?$/i, 'ral powers this'); // Ral's Staticaster
  t = t.replace(/^choose a card type, then reveal the top four cards of your library\.\s+put all cards of the chosen type revealed this way into your hand and the rest into your graveyard\.?$/i, 'vigean intuition');
  t = t.replace(/^kirk finds a land\.?$/i, 'kirk finds a land');
  t = t.replace(/^target opponent reveals their hand\.\s+you choose up to (?:x|\d+) nonland cards from it and exile them\..*$/i, 'reap intellect');
  t = t.replace(/^tap (?:x|\d+) target artifacts, creatures, and\/or lands\.\s+you lose (?:x|\d+) life\.?$/i, 'malicious advice');
  t = t.replace(/^conjure (?:four cards named fblthp, the lost into your library|a card named mox emerald into your hand)(?:, then shuffle)?\.?$|^this ability triggers only once\.?$/i, 'unkept effect: no conjuring');
  t = t.replace(/^this creature gets -(\d)\/-0 until end of turn and can't be blocked this turn\.?$/i, 'this sneaks by losing $1'); // Vectis Agents
  t = t.replace(/^it fights up to one target creature an opponent controls\.?$/i, 'this creature fights target creature an opponent controls'); // Mind Meanderer
  t = t.replace(/^creatures your opponents control get -1\/-0 until end of turn if \{u\} was spent to cast this spell, and creatures you control get \+1\/\+0 until end of turn if \{r\} was spent to cast this spell\.?$/i, 'theirs lose one power'); // Unnerving Assault ({U} spent)
  t = t.replace(/^this creature phases out unless you pay \{2\}\{g\}\{u\}\.?$/i, 'wurm pays or phases'); // Warping Wurm
  t = t.replace(/^this creature gets -2\/\+2 and loses flying until end of turn\.?$/i, 'gargoyle hunkers'); // Leering Gargoyle
  t = t.replace(/^hoshi digs\.?$/i, 'hoshi digs');
  t = t.replace(/^target creature or spacecraft's owner puts it on their choice of the top or bottom of their library\.?$/i, 'their best goes on top'); // Guidance Failure
  t = t.replace(/^that creature perpetually gains "this creature doesn't untap during your untap step" and "\{8\}: untap this creature\."$/i, 'it stays tapped'); // Ethereal Grasp
  t = t.replace(/^return target creature you (control|don't control) to its owner's hand\. that card perpetually gains "this spell costs \{1\} (?:less|more) to cast\."$/i, 'return target creature you $1 to its owner\'s hand'); // Paths of Tuinvale
  t = t.replace(/^conjure a duplicate of a random creature card from an opponent's library into your hand\.?$|^it perpetually gains prismatic\.?$/i, 'unkept effect: no conjuring'); // Lae'zel
  t = t.replace(/^a random land card in your library perpetually gains "whenever this land becomes tapped, draw a card\."$/i, 'unkept effect: no perpetual'); // Ambassador of Evendo
  t = t.replace(/^.+ and that creature perpetually get \+1\/\+1\.?$/i, 'both grow'); // Leaf-Leap Guide
  t = t.replace(/^perpetually exchange target creature's base power with another target creature's base power\.?$|^high fae prankster perpetually has base power and toughness 4\/1\.?$/i, 'unkept effect: no perpetual'); // High Fae Prankster
  t = t.replace(/^then you may exile an instant or sorcery card from your hand\.?$|^if you do, search your hand and library for any number of cards with the same name, exile them(?:, then shuffle)?\.?$|^seek an instant or sorcery card for each card exiled from your hand this way\.?$/i, 'unkept effect: no seek'); // Unexpected Conversion
  t = t.replace(/^exile target creature you control\.\s+draft a \[\+1\] ability, .+$/i, 'unkept effect: no planeswalker'); // Enter the Eternities
  // ---- Blue cards, batch 18, chunk 3 ----
  t = t.replace(/^untap (?:x|\d+) target artifacts\.?$/i, 'untap your artifacts'); // Dyfed
  t = t.replace(/^(?:you may )?discard a card\. if you do, investigate twice\.?$/i, 'discard to investigate twice'); // Resonance Technician
  t = t.replace(/^for each nontoken creature you controlled that died this turn, create a 2\/2 black zombie creature token\.?$/i, 'zombies for your dead'); // Tobias
  t = t.replace(/^counter that spell\.?$/i, 'unkept effect: the spell resolves'); // Grandmother Goby
  t = t.replace(/^create a number of 1\/1 blue merfolk creature tokens equal to the amount of mana spent to cast that spell\.?$/i, 'merfolk per its mana');
  t = t.replace(/(^|\.\s+)flip a coin\.\s+if it comes up heads, counter target instant or sorcery spell\.\s+if it comes up tails, copy that spell and you may choose new targets for the copy(?=\.|$)/i, '$1unkept effect: no coin'); // Odds
  t = t.replace(/(^|\.\s+)target player sacrifices two attacking creatures of their choice(?=\.|$)/i, '$1they sacrifice two attackers'); // Ends
  t = t.replace(/^sacrifice him unless you sacrifice three creatures, pay 3 life, and have target opponent draw three cards\.?$/i, "tresserhorn's lord arrives");
  t = t.replace(/^choose a nonlegendary creature on the battlefield\.\s+target creature becomes a copy of that creature until end of turn\.?$/i, 'unkept effect: no copying'); // Cytoshape
  t = t.replace(/^target creature you don't control gets -2\/-0 until end of turn and attacks this turn if able\.?$/i, 'their best loses two'); // Chemister's Trick
  t = t.replace(/^choose target nonland permanent\.\s+its owner may put it on top of their library\..*$/i, 'clash of elements');
  t = t.replace(/^choose a card name\.\s+search target opponent's graveyard, hand, and library for up to four cards with that name and exile them\..*$/i, 'unmoored ego');
  t = t.replace(/(^|\.\s+)return target creature card from a graveyard and target creature on the battlefield to their owners' hands(?=\.|$)/i, '$1rise'); // Rise
  t = t.replace(/(^|\.\s+)target player reveals two cards at random from their hand, then discards each nonland card revealed this way(?=\.|$)/i, '$1fall'); // Fall
  t = t.replace(/^prevent all combat damage target creature would deal this turn\.\s+prevent all combat damage that would be dealt to target creature this turn\.?$/i, 'unkept effect: no prevention'); // Azorius Ploy
  t = t.replace(/^if you've scried or surveilled this turn, put a \+1\/\+1 counter on that creature instead\.?$/i, 'a surveil makes it a counter'); // Desperate Futurescribe
  t = t.replace(/^(?:you may )?put that card into that player's graveyard\.?$/i, 'mill their good top'); // Lurking Informant
  t = t.replace(/^manifest the top two cards of your library\.?$/i, 'manifest the top card of your library. manifest the top card of your library'); // Ethereal Ambush
  t = t.replace(/(^|\.\s+)put up to one target tapped creature on top of its owner's library(?=\.|$)/i, '$1their tapped one goes on top'); // Dovin's Dismissal
  t = t.replace(/(^|\.\s+)target opponent reveals their hand\.\s+you choose a card from it\.\s+that player discards that card(?=\.|$)/i, '$1they discard their best nonland card'); // Brainbite
  t = t.replace(/^target player sacrifices a creature of their choice\.\s+you draw cards equal to that creature's power\.?$/i, 'twisted justice');
  t = t.replace(/^you may pay \{2\}\{b\} to do "return a creature card at random from your graveyard to the battlefield\..*$|^(?:you may )?pay \{2\}\{b\}\. if you do, return a creature card at random from your graveyard to the battlefield\..*$/i, 'kheru raises one');
  t = t.replace(/^if you cast it, you may put a card you own from outside the game into your hand\.?$/i, 'unkept effect: no sideboard'); // North Wind Avatar
  t = t.replace(/^return all creatures on the battlefield and all creature cards in graveyards to their owners' hands\.?$/i, 'soulquake');
  t = t.replace(/^conjure a card named midnight clock onto the battlefield\.?$/i, 'conjure a midnight clock'); // Rusko
  t = t.replace(/^put an hour counter on each permanent you control named midnight clock\.?$/i, 'the clocks tick');
  t = t.replace(/(^|\.\s+)create two 1\/1 white kithkin soldier creature tokens if \{w\} was spent to cast this spell\.\s+counter up to one target creature spell if \{u\} was spent to cast this spell(?=\.|$)/i, '$1create two 1/1 white kithkin soldier creature tokens'); // Repel Intruders
  t = t.replace(/^target land becomes a 3\/3 elemental creature with flying until end of turn\. it's still a land\.?$|^target land becomes a 3\/3 elemental creature with flying until end of turn\.?$/i, 'a land flies'); // Hydroform
  t = t.replace(/^this creature deals 2 damage to any target chosen at random\.?$/i, 'two at random'); // Goblin Test Pilot
  t = t.replace(/^put a sleight counter on this aura and choose a color\.?$|^(?:x|\d+) is the number of sleight counters on this aura\.?$/i, 'unkept effect: never activated');
  t = t.replace(/,\s+then discard three cards at random(?=\.|$)/i, '. discard three at random'); // Drastic Revelation
  t = t.replace(/^draw seven cards\. discard three at random\.?$/i, 'draw seven cards. discard three at random');
  t = t.replace(/^destroy target tapped or blocking creature\.?$/i, 'destroy their tapped best'); // Tetsuo Umezawa
  t = t.replace(/^remove a -1\/-1 counter from this creature\.?$/i, 'shed a -1/-1 counter'); // Shrewd Hatchling
  t = t.replace(/^choose two target creatures controlled by the same player\.\s+their controller chooses and sacrifices one of them\.\s+return the other to its owner's hand\.?$/i, "barrin's spite");
  t = t.replace(/(^|\.\s+)target creature attacks or blocks this turn if able(?=\.|$)/i, '$1unkept effect: no forcing'); // Hustle
  t = t.replace(/(^|\.\s+)you may turn a creature you control face up(?=\.|$)/i, '$1unkept effect: no face up'); // Bustle
  t = t.replace(/^reveal the top three cards of your library and put one of them into your hand\.\s+you gain life equal to that card's mana value\.\s+put all other cards revealed this way into your graveyard\.?$/i, 'reviving vapors');
  t = t.replace(/^conjure the power nine into your library(?:, then shuffle)?\.?$/i, 'unkept effect: no conjuring'); // Oracle of the Alpha
  t = t.replace(/^target player loses 1 life and reveals their hand\.?$/i, 'they lose 1 life'); // Thoughtcutter Agent
  t = t.replace(/^halfdane's base power and toughness become equal to the power and toughness of target creature other than halfdane until the end of your next upkeep\.?$/i, 'unkept effect: halfdane stays');
  t = t.replace(/^if the top card of target player's graveyard is a creature card, put that card on top of that player's library\.?$/i, 'their top creature goes back'); // Guiding Spirit
  t = t.replace(/^that player draws an additional card for each growth counter on this enchantment\.?$/i, 'growth feeds them'); // Malignant Growth
  t = t.replace(/^(?:then )?this enchantment deals damage to the player equal to the number of cards they drew this way\.?$/i, 'unkept effect: burned above');
  // ---- Blue cards, batch 18, chunk 2 ----
  t = t.replace(/^look at that player's hand and choose a card from it\.?$/i, 'they discard their best nonland card'); // Doomsday Specter
  t = t.replace(/^the player discards that card\.?$/i, 'unkept effect: discarded above');
  t = t.replace(/^you choose an artifact, instant, or sorcery card from it and exile that card\.?$/i, 'they exile their best spell'); // Nimble Larcenist
  t = t.replace(/^choose target artifact card in your graveyard\. return it to the battlefield if it's an artifact creature card\. otherwise, return it to the battlefield and it's a 3\/3 robot artifact creature with flying\.?$/i, 'an artifact returns as a robot'); // Brilliance Unleashed
  t = t.replace(/^x is the number of spells you've cast this turn\.?$/i, 'unkept effect: x counted by the mode'); // Gnostro
  t = t.replace(/(^|\.\s+)(?:sonic assault|this spell) deals 2 damage to that creature's controller(?=\.|$)/i, '$1hit them for 2');
  t = t.replace(/^until end of turn, it gains "if this creature would leave the battlefield, exile it instead of putting it anywhere else" and .+$/i, 'unkept effect: no elemental'); // Elemental Expressionist
  t = t.replace(/^(?:you may )?search your graveyard, hand, and\/or library for a card with the same name as that spell(?: and put it onto the battlefield)?\.?$/i, 'mishra finds a twin');
  t = t.replace(/^if you search your library this way, shuffle\.?$/i, 'unkept effect: shuffled above');
  t = t.replace(/(^|\.\s+)then you may discard a nonland card\.\s+when you discard a card this way, this creature deals 3 damage to target creature or planeswalker(?=\.|$)/i, '$1discard nonland to deal 3'); // Serum-Core Chimera
  t = t.replace(/^then you may discard a nonland card\.?$/i, 'discard nonland to deal 3');
  t = t.replace(/^when you discard a card this way, this creature deals 3 damage to target creature or planeswalker\.?$/i, 'unkept effect: burned above');
  t = t.replace(/^(?:you may )?return target creature defending player controls with toughness 2 or less to its owner's hand\.?$/i, 'bounce their small one'); // Skymark Roc
  t = t.replace(/^return all permanents to their owners' hands\.\s+each player chooses up to seven cards in their hand, then shuffles the rest into their library\.\s+each player loses all unspent mana\.?$/i, 'worldpurge');
  t = t.replace(/(^|\.\s+)you draw a card for each creature card put into their graveyard this way(?=\.|$)/i, '$1draw per milled creature'); // Coerced Confession
  t = t.replace(/^target creature an opponent controls can't attack or block until your next turn\.?$/i, 'their best is held'); // Spara's Adjudicators
  t = t.replace(/^if you haven't cast a spell from your hand this turn, create a 2\/2 white spirit creature token with flying\.?$/i, 'a spirit if nothing from hand'); // Wrangler of the Damned
  t = t.replace(/^exile all creatures\.\s+each player may put any number of creature cards from their hand onto the battlefield\.\s+then put all cards exiled this way into their owners' hands\.\s+exile (?:worlds within worlds|this spell)\.?$/i, 'worlds within worlds');
  t = t.replace(/^sacrifice (?:arcades sabboth|chromium) unless you pay ((?:\{[wubrg]\})+)\.?$/i, 'sacrifice this creature unless you pay $1');
  t = t.replace(/(^|\.\s+)up to three target lands don't untap during their controller's next untap step(?=\.|$)/i, '$1freeze three of their lands'); // Rubble
  t = t.replace(/(^|\.\s+)return up to x cards from your graveyard to your hand, where x is the number of colors that creature was(?=\.|$)/i, '$1return per its colors'); // Bound
  t = t.replace(/(^|\.\s+)other spells you control can't be countered this turn(?=\.|$)/i, '$1unkept effect: counters allowed'); // Determined
  t = t.replace(/^choose five permanents you control\.\s+for each of those permanents, you may search your library for a card with the same name as that permanent\.\s+put those cards onto the battlefield tapped, then shuffle\.?$/i, 'clarion ultimatum');
  t = t.replace(/^obscura ascendancy may gain a soul\.?$/i, 'obscura souls');
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, put a -1\/-1 counter on a creature you control(?=\.|$)/i, '$1scarscale cost');
  t = t.replace(/^target player discards a card at random\.?$/i, 'they discard at random'); // Gwendlyn Di Corci
  t = t.replace(/(^|\.\s+)draw a card for each spell countered this way(?=\.|$)/i, '$1draw a card'); // Swift Silence (one spell)
  t = t.replace(/^creatures your opponents control lose flying until end of turn if \{g\} was spent to cast this spell, and creatures you control gain flying until end of turn if \{u\} was spent to cast this spell\.?$/i, 'yours gain flying'); // Invert the Skies ({U} spent)
  t = t.replace(/^(?:you may )?have it deal damage to target creature equal to the number of artifacts you control\.?$/i, 'burn per artifact'); // Reclusive Artificer
  t = t.replace(/^exile a card from your hand face down\.?$/i, 'broker hides a card'); // Bane Alley Broker
  t = t.replace(/^return a card exiled with this creature to its owner's hand\.?$/i, 'broker returns a card');
  t = t.replace(/^target creature defending player controls blocks it this combat if able\.?$/i, 'unkept effect: no forced block'); // Avalanche Tusker
  t = t.replace(/^ant-man gets -1\/-0 until end of turn and can't be blocked this turn\.?$/i, 'ant-man shrinks');
  // ---- Blue cards, batch 18, chunk 1 ----
  t = t.replace(/^if you've activated a loyalty ability this turn, untap target attacking creature\.(?:\s+it can't be blocked this turn\.?)?$|^if you've activated a loyalty ability this turn, untap target attacking creature$/i, 'kiora frees an attacker');
  t = t.replace(/^(?:sol'kanar|sol\u2019kanar) burns their best creature\.?$|^(?:sol'kanar|this creature) deals 3 damage to up to one other target creature or planeswalker\.?$/i, 'burn their best for 3');
  t = t.replace(/^exile (?:sol'kanar|this creature), then return it to the battlefield under an opponent's control\.?$|^return it to the battlefield under an opponent's control\.?$/i, 'unkept effect: it stays');
  t = t.replace(/^each opponent exiles the top card of their library\.?$/i, 'jester takes their top'); // The Madcap Jester
  t = t.replace(/^until end of turn, target creature you control becomes a blue and red dragon with base power and toughness 4\/4, loses all abilities, and gains flying\.?$/i, 'one of yours is a 4/4 dragon'); // Dragonshift
  t = t.replace(/(^|\.\s+)tap up to one target creature you don't control, and that creature doesn't untap during its controller's next untap step(?=\.|$)/i, "$1freeze the opponent's best untapped creature"); // Winterthorn Blessing
  t = t.replace(/^look at target player's hand and choose a card from it\.?$/i, 'they discard their best nonland card'); // Seer's Vision
  t = t.replace(/^each opponent secretly chooses a number 0 or greater\.?$|^then those numbers are revealed\.?$|^choose an opponent with the highest number\.?$|^itazura deals that much damage to them\.?$|^they may cast a spell from among those cards without paying its mana cost\.?$/i, 'unkept effect: they choose 0');
  t = t.replace(/^you put a card from among them that wasn't cast this way into your hand\.?$/i, 'itazura keeps one'); // Itazura (the opponent picks 0)
  t = t.replace(/^you lose 2 life, you sacrifice two creatures, and target opponent draws two cards\.?$/i, 'tresserhorn arrives');
  t = t.replace(/^you lose 2 life, you sacrifice two creatures\.?$/i, 'tresserhorn arrives');
  t = t.replace(/^(?:and )?target opponent draws two cards\.?$/i, 'unkept effect: in the arrival'); // (split)
  t = t.replace(/^you may pay \{2\}\{w\} to do "choose a color, then you gain 1 life for each permanent of that color"$|^(?:you may )?pay \{2\}\{w\}\. if you do, choose a color, then you gain 1 life for each permanent of that color\.?$/i, 'treva gains');
  t = t.replace(/^they mill (?:that many|\d+) cards\.?$/i, 'they mill its power'); // The Weaver King
  t = t.replace(/^then for each opponent, put a creature card from that player's graveyard that was put there from their library this turn onto the battlefield under your control\.?$/i, 'weaver takes a milled creature');
  t = t.replace(/(^|\.\s+)(?:choose a card name\.\s+)?until your next turn, your opponents can't cast spells with the chosen name(?=\.|$)/i, '$1unkept effect: no name'); // Comply
  t = t.replace(/^then you may collect evidence 9\.?$/i, 'memory vampire collects');
  t = t.replace(/^when you do, you may cast target nonland card from defending player's graveyard without paying its mana cost\.?$/i, 'unkept effect: cast above');
  t = t.replace(/^search your library for up to (?:x|\d+) battle cards with different names, put them onto the battlefield, then shuffle\.?$/i, 'begin the invasion');
  t = t.replace(/^each player may create a tapped land token named sanctum with "\{t\}: add one mana of any color\." each opponent who does can't attack you during their next turn\.?$/i, 'you make a sanctum'); // Zagorka
  t = t.replace(/^(?:then )?discard a card unless her additional cost was paid\.?$/i, 'discard a card'); // Katara (never paid)
  t = t.replace(/,\s+then discard a card unless her additional cost was paid(?=\.|$)/i, ', then discard a card');
  t = t.replace(/^the next instant or sorcery spell you cast this turn costs \{x\} less to cast, where x is this creature's power as this ability resolves\.?$/i, 'unkept effect: no discount'); // Maelstrom Muse
  t = t.replace(/^choose target creature you don't control and tap it\.?$/i, "tap target creature you don't control"); // Celestial Regulator
  t = t.replace(/^if you control a creature with a counter on it, the chosen creature doesn't untap during its controller's next untap step\.?$/i, 'unkept effect: it untaps');
  t = t.replace(/^if rasputin started the turn untapped, put a dream counter on it\.?$/i, 'rasputin dreams');
  t = t.replace(/^if this creature isn't prepared, it becomes prepared\.?$/i, 'this creature becomes prepared'); // Paradox Shaper
  t = t.replace(/^it deals damage to any target equal to the number of cards you've drawn this turn\.?$/i, 'hit them per your draws'); // Thundering Djinn
  t = t.replace(/^(?:you may )?have the base power and toughness of another target creature you control become x\/x until end of turn, where x is this creature's power\.?$/i, 'unkept effect: no base change'); // Unruly Krasis
  t = t.replace(/^if that spell has mana value 5 or greater, put a \+1\/\+1 counter on this creature\.?$/i, 'big spell counters this'); // Prismari Apprentice
  t = t.replace(/^detain up to two target nonland permanents your opponents control\.?$/i, 'detain their best two'); // Archon of the Triumvirate
  t = t.replace(/^this creature gets \+3\/\+0 until end of turn and can attack this turn as though it didn't have defender\.?$/i, 'cyclops wakes'); // Nivix Cyclops
  t = t.replace(/^each player draws two cards, then discards three cards, then loses 4 life\.?$/i, "urza's guilt");
  t = t.replace(/^exile the top ten cards of your library\.\s+you may cast spells with exactly three colors from among them this turn\..*$/i, 'meeting of the five');
  t = t.replace(/^(?:cunning strike|this spell) deals 2 damage to target creature and 2 damage to target player or planeswalker\.?$/i, 'cunning strike');
  t = t.replace(/(^|\.\s+)(?:cunning strike|this spell) deals 2 damage to target creature and 2 damage to target player or planeswalker(?=\.|$)/i, '$1cunning strike');
  t = t.replace(/^return each creature that dealt damage this turn to its owner's hand\.?$/i, 'bounce the fighters'); // Restore the Peace (the attackers and blockers)
  t = t.replace(/^tap all creatures your opponents control and untap all creatures you control\.?$/i, 'thoughtweft gambit');
  t = t.replace(/^you may cast an instant or sorcery spell from among cards exiled with it\. if that spell would be put into a graveyard, put it on the bottom of its owner's library instead\.?$/i, 'unkept effect: nothing exiled'); // Kylox's Voltstrider
  t = t.replace(/^prevent all damage that would be dealt to artifact creatures this turn\.?$/i, 'unkept effect: no prevention'); // Ethersworn Shieldmage
  t = t.replace(/(^|\.\s+)put target attacking or blocking creature on top of its owner's library(?=\.|$)/i, '$1their fighter goes on top'); // Warrant
  // ---- Blue cards, batch 17, chunk 3 ----
  t = t.replace(/^when it connives this way, return up to one target spell to its owner's hand\.?$/i, 'unkept effect: no spell bounce'); // Obscura Interceptor
  t = t.replace(/^draw cards equal to the number of cards target opponent discarded this turn\.?$/i, 'draw per their discards'); // Dream Salvage
  t = t.replace(/^flip a coin\. if you win the flip, this creature gets \+1\/\+1 and gains flying until end of turn\.?$/i, 'a coin flip lifts this'); // Skyclaw Thrash
  t = t.replace(/(^|\.\s+)look at the top two cards of your library\.\s+put one of those cards into your hand and the other on the bottom of your library(?=\.|$)/i, '$1dig two, take one, bottom'); // Stress Dream
  t = t.replace(/^if you don't control a devil token, create a tapped and attacking 1\/1 red devil creature token with "when this token dies, it deals 1 damage to any target\."$/i, 'a devil joins the attack'); // Maestros Diabolist
  t = t.replace(/^gain control of all artifacts and creatures target opponent controls\.?$/i, 'steal their artifacts and creatures'); // Tezzeret, Master of Metal
  t = t.replace(/(^|\.\s+)then discard two cards unless you discard an artifact card(?=\.|$)/i, '$1discard two unless an artifact'); // Alpharael
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, sacrifice any number of creatures\.\s+create an (?:x|\d+)\/(?:x|\d+) blue and black zombie creature token with menace, where (?:x|\d+) is the total power of the sacrificed creatures(?=\.|$)/i, '$1corpse cobble');
  t = t.replace(/^it gains trample until end of turn if its power is 10 or greater\.?$/i, 'trample at ten power'); // Witch-Maw Nephilim
  t = t.replace(/^(?:you may )?remove two \+1\/\+1 counters from verazol\.?$|^if you do, copy that spell\.?$/i, 'unkept effect: no copy'); // Verazol
  t = t.replace(/^look at the top four cards of your library\. you may put any number of artifact cards with mana value less than or equal to .+'s power from among them onto the battlefield tapped\. put the rest on the bottom of your library in a random order\.?$/i, 'ayesha arms');
  t = t.replace(/^reveal the top card of your library\.?$/i, 'pyrulea reveals'); // Invasion of Pyrulea
  t = t.replace(/^if it's a land or double-faced card, draw a card\.?$/i, 'unkept effect: revealed above');
  t = t.replace(/^that player exiles a card you choose from their hand\.?$/i, 'they exile their best card'); // Ghastlord of Fugue (plainLine)
  t = t.replace(/^until end of turn, .+'s base power and toughness become 6\/6 and they gain trample\.?$/i, 'this becomes six-six'); // Moon Girl and Devil Dinosaur
  t = t.replace(/^(?:you may )?return up to one other target permanent you control to its owner's hand\. if you do, put a \+1\/\+1 counter on this creature\.?$/i, 'nurturer bounces');
  t = t.replace(/^you gain 3 life if this creature is untapped\.?$/i, 'sovereign drains'); // Sphinx Sovereign
  t = t.replace(/^otherwise, each opponent loses 3 life\.?$/i, 'unkept effect: drained above');
  t = t.replace(/^for each of those permanents, its controller creates a 3\/3 white angel creature token with flying\.?$/i, 'angels for the destroyed'); // Soul of Emancipation
  t = t.replace(/(^|\.\s+)search your library for a multicolored card, reveal it, put it into your hand(?:, then shuffle)?(?=\.|$)/i, '$1find a multicolored card'); // Demand
  t = t.replace(/^detain target nonland permanent an opponent controls\.?$/i, 'detain their best'); // Lyev Skyknight
  t = t.replace(/^(?:x|\d+) target creatures gain protection from the chosen color until end of turn\.?$/i, 'protect yours from their color'); // Prismatic Boon
  t = t.replace(/(^|\.\s+)(?:choose a color\.\s+)?(?:x|\d+) target creatures gain protection from the chosen color until end of turn(?=\.|$)/i, '$1protect yours from their color');
  t = t.replace(/^if five or more mana was spent to cast that spell, exile the top card of your library\.?$/i, 'big spell exiles top'); // Elemental Mascot
  t = t.replace(/^move a \+1\/\+1 counter from target creature onto another target creature with the same controller\.?$/i, 'move one of your counters'); // Simic Guildmage
  t = t.replace(/^exile the top six cards of your library\.\s+you may cast up to two sorcery spells with mana value 3 or less from among them without paying their mana costs\..*$/i, 'collected conjuring');
  t = t.replace(/(^|\.\s+)exile the top two cards of your library\.\s+choose one of them\.\s+until the end of your next turn, you may play that card(?=\.|$)/i, '$1exile the top card of your library. until the end of your next turn, you may play that card'); // Riverwheel Sweep (one card)
  t = t.replace(/(^|\.\s+)if this spell wasn't cast from your hand, draw (?:a card|two cards instead)(?=\.|$)/i, '$1a card more if not from hand'); // Twinned Vision
  t = t.replace(/^look at the top three cards of target player's library\.?$|^(?:then )?put them back in any order\.?$/i, 'unkept effect: order kept'); // Architects of Will
  t = t.replace(/^(?:arzakon|this planeswalker) deals 3 damage to any other target\.?$/i, 'this planeswalker deals 3 damage to any target');
  t = t.replace(/^create a black lotus token\.?$/i, 'create a black lotus');
  t = t.replace(/^up to one target creature has base power and toughness 1\/1 until end of turn\.\s+up to one other target creature has base power and toughness 4\/4 until end of turn\.\s+then (?:hostile takeover|this spell) deals 3 damage to each creature\.?$/i, 'hostile takeover');
  t = t.replace(/^then if there are four or more tide counters on .+, remove them\.?$/i, 'tide resets'); // Rikala
  t = t.replace(/^look at the top (?:x|\d+) cards of your library(?:, where x is the number of basic land types among lands you control)?\.?$/i, 'nael scries');
  t = t.replace(/^put up to one of them on top of your library and the rest on the bottom in a random order\.?$|^then if there are five basic land types among lands you control, draw a card\.?$/i, 'unkept effect: scried above');
  t = t.replace(/^if a card is put into exile this way, look at the top three cards of your library\.?$/i, 'appraiser digs'); // Corpse Appraiser
  t = t.replace(/^(?:then )?put one of those cards into your hand and the rest into your graveyard\.?$/i, 'unkept effect: dug above');
  t = t.replace(/^you may pay \{2\}\{u\} to do "choose a color, then return all creatures of that color to their owners' hands"$/i, 'dromar bounces a color');
  t = t.replace(/^(?:you may )?pay \{2\}\{u\}\. if you do, choose a color, then return all creatures of that color to their owners' hands\.?$/i, 'dromar bounces a color');
  t = t.replace(/^look at the top five cards of your library\. you may reveal a land card or a card with \{x\} in its mana cost from among them and put it into your hand\. put the rest on the bottom of your library in a random order\.?$/i, 'surveyor digs');
  t = t.replace(/^if you haven't cast a spell from your hand this turn, draw a card\.?$/i, 'draw if nothing from hand'); // Jem Lightfoote
  t = t.replace(/^create a feroz's ban token\.?$/i, "create feroz's ban");
  // ---- Blue cards, batch 17, chunk 2 ----
  t = t.replace(/(^|\.\s+)target opponent reveals their hand\.\s+you choose a nonland card from it\.\s+that player discards that card(?=\.|$)/i, '$1they discard their best nonland card'); // Thought Erasure
  t = t.replace(/^you gain x life, where x is the number of cards in your hand minus 4\.?$/i, 'gain your hand minus four'); // The Archimandrite
  t = t.replace(/^each advisor, artificer, and monk you control gains vigilance and gets \+x\/\+0 until end of turn, where x is the amount of life you gained\.?$/i, 'unkept effect: no pump');
  t = t.replace(/^exile the top card of target player's library\.?$/i, 'circu exiles their top');
  t = t.replace(/^target noncreature artifact you control becomes an 8\/8 robot villain artifact creature in addition to its other types\.?$/i, 'an artifact becomes an 8/8'); // Doc Ock
  t = t.replace(/^tap all permanents target opponent controls\.?$/i, 'tap all their permanents'); // Dovin, Architect of Law
  t = t.replace(/^that player skips their next untap step\.?$/i, 'unkept effect: no skipped untap');
  t = t.replace(/(^|\.\s+)(?:master the way|this spell) deals damage to any target equal to the number of cards in your hand(?=\.|$)/i, '$1hit them for your hand size');
  t = t.replace(/(^|\.\s+)look at the top two cards of your library\.\s+put one of them into your hand and the other into your graveyard(?=\.|$)/i, '$1dig two, take one'); // Ral's Outburst
  t = t.replace(/^untap each other merfolk you control\.?$/i, 'untap your other merfolk'); // Deepway Navigator
  t = t.replace(/(^|\.\s+)if a creature died this turn, you gain 2 life, surveil 2, then investigate(?=\.|$)/i, '$1canal clues'); // Drag the Canal
  t = t.replace(/^return target creature card from your graveyard to the battlefield tapped and attacking\.?$/i, 'one returns attacking'); // Yore-Tiller Nephilim
  t = t.replace(/^each opponent mills a card\.?$/i, 'they mill one'); // Siren of the Silent Song
  t = t.replace(/^(?:you may )?discard your hand\. if you do, draw a card for each card you've discarded this turn\.?$/i, 'spidey refills'); // Astonishing Spider-Man
  t = t.replace(/^move a \+1\/\+1 counter from target creature you control onto another target creature you control\.?$/i, 'move one of your counters'); // Combine Guildmage
  t = t.replace(/^until your next turn, .+ becomes a copy of up to one target artifact, non-aura enchantment, or land, except .+$/i, 'unkept effect: no copying'); // Absorbing Man
  t = t.replace(/^sacrifice any number of other creatures, then exile the top x cards of your library, where x is their total power\..*$/i, 'unkept effect: kylox never sacrifices');
  t = t.replace(/^exile up to one target instant or sorcery card with mana value 1 from your graveyard\.?$|^if a card is exiled this way, that creature gains "whenever this creature deals combat damage to a player, copy the exiled card\..*$/i, 'unkept effect: massimo keeps its graveyard');
  t = t.replace(/^(?:you may )?discard any number of land cards\.?$/i, 'discard lands to burn'); // Borborygmos and Fblthp
  t = t.replace(/^when you discard one or more cards this way, .+ deals twice that much damage to target creature\.?$/i, 'unkept effect: burned above');
  t = t.replace(/^the fantastic four deal 3 damage to each opponent\.?$/i, 'this creature deals 3 damage to each opponent');
  t = t.replace(/^put a charge counter on it or remove one from it\.?$/i, 'immard charges');
  t = t.replace(/^when you remove a counter this way, choose one\s*[—-]?$/i, 'unkept effect: charged above');
  t = t.replace(/^that player reveals their hand\.?$|^if a card with the chosen name is revealed this way, search your library for a creature card with flying, reveal it, put it into your hand(?:, then shuffle)?\.?$/i, 'unkept effect: no name guessing'); // Isperia
  t = t.replace(/^(?:you may )?exile that card\.?$/i, 'unkept effect: the card stays'); // Unscythe
  t = t.replace(/^if you do, create a 2\/2 black zombie creature token\.?$/i, 'create a 2/2 black zombie creature token');
  t = t.replace(/^then you may reveal a giant card from your hand\. when you do, this saga deals 2 damage to target opponent or planeswalker\.?$|^then you may reveal a giant card from your hand\.?$/i, 'a giant reveal burns'); // Invasion of the Giants
  t = t.replace(/^when you do, this saga deals 2 damage to target opponent or planeswalker\.?$/i, 'unkept effect: burned above');
  t = t.replace(/^the next giant spell you cast this turn costs \{2\} less to cast\.?$/i, 'unkept effect: no discount');
  t = t.replace(/^whenever one or more creatures you control with flying deal combat damage to a player this turn, look at that player's hand(?: and draw a card)?\.?$|^you may put a card you own from outside the game on top of your library\.?$/i, "unkept effect: no raven's warning");
  t = t.replace(/^create a colorless artifact token named etherium cell with "\{t\}, sacrifice this token: add one mana of any color\."$/i, 'create an etherium cell');
  t = t.replace(/^target player reveals their hand\.\s+you gain life equal to the number of cards in that player's hand\.?$/i, 'gain life per their hand'); // Search Warrant
  t = t.replace(/^exile target card other than a basic land card from an opponent's graveyard\.?$/i, 'kotose takes a card');
  t = t.replace(/^search that player's graveyard, hand, and library for any number of cards with the same name as that card and exile them\.?$|^then that player shuffles\.?$|^for as long as you control kotose, you may play one of the exiled cards\.?$|^you may spend mana as though it were mana of any color to cast it\.?$/i, 'unkept effect: taken above');
  t = t.replace(/^if that spell targets only this creature, copy the spell for each other creature that spell could target\.?$|^each copy targets a different one of those creatures\.?$/i, 'unkept effect: no copies'); // Ink-Treader
  t = t.replace(/^if five or more mana was spent to cast that spell, put three \+1\/\+1 counters on this creature instead\.?$/i, 'big spell grows this'); // Spectacular Skywhale
  t = t.replace(/^target opponent loses 2 life for each swamp you control\.\s+(?:last stand|this spell) deals damage to target creature equal to the number of mountains you control\..+then discard that many cards\.?$/i, 'last stand');
  t = t.replace(/(^|\.\s+)draw a card for each island you control, then discard that many cards(?=\.|$)/i, '$1loot per island'); // Last Stand
  t = t.replace(/^move all counters from target creature onto another target creature\.?$/i, 'fate transfer');
  t = t.replace(/^until end of turn, that creature becomes a blue crab in addition to its other types and gains hexproof\.?$/i, 'unkept effect: no crab'); // Scuttling Sentinel
  t = t.replace(/^exile up to one target legendary or rat card from your graveyard and copy it\. you may cast the copy\.?$/i, 'nashi recasts');
  t = t.replace(/^if there are four or more card types among cards in your graveyard, choose both instead\.?$/i, 'unkept effect: one mode'); // Prophetic Titan
  t = t.replace(/^return any number of target artifact cards with total mana value 10 or less from your graveyard to the battlefield\.?$/i, 'unkept effect: never activated');
  t = t.replace(/^that creature can't become untapped for as long as you control .+$/i, 'unkept effect: it untaps'); // Spider-Woman
  t = t.replace(/^enchanted land becomes a legendary (\d+)\/(\d+) spirit creature with (\w+) until end of turn(?:\. it's still a land)?\.?$/i, 'genju animates the land $1/$2 $3'); // Genju of the Realm
  t = t.replace(/^(?:you may )?pay \{2\}\. if you do, create a 2\/2 black zombie creature token and each opponent mills two cards\.?$/i, 'necromaster pays');
  t = t.replace(/^you may pay \{2\} to do "create a 2\/2 black zombie creature token and each opponent mills two cards"$/i, 'necromaster pays');
  t = t.replace(/(^|\.\s+)players can't search libraries this turn(?=\.|$)/i, '$1unkept effect: searches allowed'); // Shadow of Doubt
  // ---- Blue cards, batch 17, chunk 1 ----
  t = t.replace(/^create a 4\/4 white spirit creature token with flying that's tapped and attacking\. sacrifice that token at end of combat\.?$/i, 'a spirit attacks for the combat'); // Dorothea's Retribution
  t = t.replace(/(^|\.\s+)if it entered under your control, put a \+1\/\+1 counter on it\. otherwise, tap it(?=\.|$)/i, '$1respite settles'); // Hallowed Respite
  t = t.replace(/^you may pay \{x\}\. if you do, draw x cards\. x can't be greater than the amount of life you gained this turn\.?$/i, 'shanna draws');
  t = t.replace(/^you may pay \{x\} to do "draw x cards\. x can't be greater than the amount of life you gained this turn"$/i, 'shanna draws');
  t = t.replace(/(^|\.\s+)look at the top card of your library\. you may put it onto the battlefield if it's a creature card\. if you don't, put it into your hand(?=\.|$)/i, '$1believe');
  t = t.replace(/^create a tapped 2\/2 black zombie creature token for each creature that died this turn\.?$/i, 'zombies for the dead'); // Nevinyrral
  t = t.replace(/^search your library and\/or graveyard for an artifact creature card with mana value (?:x|\d+) or less and put it onto the battlefield with (?:x|\d+) additional \+1\/\+1 counters on it\..*$/i, 'vision quest');
  t = t.replace(/^create two tokens that are copies of that creature, except they're 2\/2 and they aren't legendary\.?$/i, 'two copies of the dead ooze'); // Uugguu
  t = t.replace(/^any number of target players each mill (?:x|\d+) cards(?:, where x is twice the number of crabs, lobsters, nautiluses, starfish, and\/or trilobites you control)?\.?$/i, 'homer mills');
  t = t.replace(/(^|\.\s+)remove all \+1\/\+1 counters from target creature you control\. draw that many cards(?=\.|$)/i, '$1take counters for cards'); // Take
  t = t.replace(/^if you discard a land card this way, put it from your graveyard onto the battlefield tapped\.?$/i, 'a discarded land comes back tapped'); // Silvan Reveler
  t = t.replace(/^each opponent loses 1 life, you gain 1 life, and you draw a card\.?$/i, 'each opponent loses 1 life and you gain 1 life. draw a card'); // Intimidation Campaign
  t = t.replace(/^search your graveyard, hand, and library for a card named the animus and put it onto the battlefield, then shuffle\.?$/i, 'find the animus');
  t = t.replace(/^search your graveyard, hand, and library for a card named the animus\.?$/i, 'find the animus');
  t = t.replace(/^put it onto the battlefield, then shuffle\.?$|^put it onto the battlefield\.?$/i, 'unkept effect: found above'); // (Shaun & Rebecca's split)
  t = t.replace(/^(?:you may )?put an artifact card with mana value 2 or 3 from among them into your hand\.?$/i, 'an artifact from the milled'); // The Fifteenth Doctor
  t = t.replace(/^creatures target player controls gain lifelink until end of turn\.?$/i, 'creatures you control gain lifelink until end of turn'); // Sygg's Command
  t = t.replace(/(^|\.\s+)target player sacrifices a creature of their choice(?=\.|$)/i, '$1they sacrifice their worst creature'); // Away
  t = t.replace(/^whenever you cast a spell with mana value 5 or greater this turn$/i, 'unkept effect: loot at once'); // Battle of Frost and Fire III
  t = t.replace(/^surveil x, where x is the number of opponents being attacked\.?$/i, 'surveil 1'); // Dimir Strandcatcher
  t = t.replace(/^if three or more cards were put into your graveyard from anywhere other than the battlefield this turn, draw a card\.?$/i, 'three to the graveyard draws');
  t = t.replace(/^put the cards exiled with it into their owner's hand\.?$/i, 'unkept effect: nothing exiled'); // Toluz
  t = t.replace(/^choose three cards in each graveyard\.?$|^their owners shuffle those cards into their libraries\.?$/i, 'unkept effect: graveyards stay'); // The Three Seasons
  t = t.replace(/^(?:izzet staticaster|this creature) deals 1 damage to target creature and each other creature with the same name as that creature\.?$/i, 'this creature deals 1 damage to target creature');
  t = t.replace(/^each other creature with the same name as that creature\.?$/i, 'unkept effect: one creature');
  t = t.replace(/^exile up to one noncreature, nonland card from that player's graveyard\.?$/i, 'hama takes a spell');
  t = t.replace(/^for as long as you control hama, you may cast the exiled card during your turn by waterbending \{x\} rather than paying its mana cost, where x is its mana value\.?$/i, 'unkept effect: in your hand');
  t = t.replace(/^if you put a counter on this creature this turn, create a 0\/0 green and blue fractal creature token and put three \+1\/\+1 counters on it\.?$/i, 'tender makes a fractal');
  t = t.replace(/^if you put a counter on this creature this turn, create a 0\/0 green and blue fractal creature token\.?$/i, 'tender makes a fractal');
  t = t.replace(/^look at the top three cards of your library\. exile any number of them in a face-down pile and the rest in a face-up pile\. defending player chooses one of those piles\. put that pile into your hand\.?$/i, 'atris piles'); // The Celestial Toymaker
  t = t.replace(/^each opponent loses 2 life for each spell or ability that caused one or more players to guess or to group cards or permanents into a pile this turn\.?$/i, 'unkept effect: no pile count');
  t = t.replace(/^(?:ral|this planeswalker) deals damage to target creature equal to the total number of instant and sorcery cards you own in exile and in your graveyard\.?$/i, 'beacon bolt'); // Ral, Izzet Viceroy
  t = t.replace(/^then you may have the base power and toughness of each other creature you control become equal to .+'s power until end of turn\.?$/i, 'unkept effect: no base change'); // Sita Varma
  t = t.replace(/^choose any target\.\s+draw three cards, then discard a card\.\s+(?:blast of genius|this spell) deals damage equal to the discarded card's mana value to that permanent or player\.?$/i, 'blast of genius');
  t = t.replace(/^untap any number of target creatures\.\s+prevent all combat damage that would be dealt to and dealt by those creatures this turn\.?$/i, 'untap all creatures you control'); // Energy Arc (no prevention)
  t = t.replace(/(^|\.\s+)(?:whenever a creature enters this turn, you may draw a card|draw a card whenever a creature enters this turn)(?=\.|$)/i, '$1beck watches'); // Beck
  t = t.replace(/^(?:this creature|it) gains protection from (white|blue|black|red|green)(?: and from (white|blue|black|red|green))? until end of turn\.?$/i, 'this creature is protected from $1 $2');
  t = t.replace(/^(?:you may )?discard a nonland card\. if you do, search your library for a card with the same mana value as that card, reveal it, put it into your hand, then shuffle\.?$/i, 'disciple trades');
  t = t.replace(/^(?:you may )?discard a nonland card\.?$/i, 'disciple trades');
  t = t.replace(/^if you do, search your library for a card with the same mana value as that card, reveal it, put it into your hand(?:, then shuffle)?\.?$/i, 'unkept effect: traded above');
  t = t.replace(/^tetsuo deals damage equal to the greatest mana value among equipment attached to it to any target\.?$/i, 'tetsuo strikes');
  t = t.replace(/^(?:you may )?cast an instant or sorcery spell from your hand with mana value less than or equal to the greatest mana value among equipment attached to tetsuo without paying its mana cost\.?$/i, 'tetsuo casts');
  t = t.replace(/^target opponent reveals their hand\.\s+you choose a nonland card from that player's graveyard or hand and exile it\..*$/i, 'covetous urge');
  t = t.replace(/^until end of turn, (?:oko|this planeswalker) becomes a copy of target creature you control\. prevent all damage that would be dealt to him this turn\.?$|^until end of turn, oko becomes a copy of target creature you control\.?$/i, 'unkept effect: oko stays a planeswalker');
  t = t.replace(/^until end of turn, each creature you control has base power and toughness 10\/10 and gains trample\.?$/i, 'yours become ten-ten');
  t = t.replace(/^exile the top (?:x|\d+) cards of your library\.\s+for each land card exiled this way, create a treasure token\..*$/i, 'culmination of studies');
  t = t.replace(/^reveal cards from the top of your library until you reveal (?:x|\d+) nonland cards, where x is the number of colors among permanents you control\..*$/i, 'sanar reveals');
  t = t.replace(/^reveal cards from the top of your library until you reveal (?:x|\d+) nonland cards(?:, where x is the number of colors among permanents you control)?\.?$/i, 'sanar reveals');
  t = t.replace(/^for each of those colors, you may exile a card of that color from among the revealed cards\.?$|^you may cast the exiled cards this turn\.?$/i, 'unkept effect: revealed above');
  // ---- Blue cards, batch 16, chunk 3 ----
  t = t.replace(/^that player untaps karona and gains control of it\.?$/i, 'unkept effect: karona stays put');
  t = t.replace(/^creatures of the creature type of your choice get \+3\/\+3 until end of turn\.?$|^your main creature type grows by three\.?$/i, 'your main type gets three');
  t = t.replace(/^target opponent discards a card\.?$/i, 'each opponent discards a card'); // Wail of the Forgotten
  t = t.replace(/(^|\.\s+)look at the top five cards of your library\.\s+put one of them into your hand and the rest on the bottom of your library in a random order(?=\.|$)/i, '$1dig five, take one'); // Creative Outburst
  t = t.replace(/^each player who controls the fewest creatures creates a 4\/3 blue salamander warrior creature token\.?$/i, 'the fewest get a salamander');
  t = t.replace(/^(?:you may )?have lazav become a copy of a creature card exiled with it until end of turn\.?$/i, 'unkept effect: no copying');
  t = t.replace(/(put one of them into your hand and the rest on the bottom of your library) in a random order/i, '$1 in any order'); // Creative Outburst
  t = t.replace(/^(?:mimeoplasm|this creature) becomes a copy of target creature card exiled with it, except it's 0\/0 and has this ability\.?$/i, 'unkept effect: no copying');
  t = t.replace(/^target opponent may have you draw a card\.?$/i, 'draw a card'); // Bane (the opponent always lets you)
  t = t.replace(/^if they don't, you may put a creature card with equal or lesser toughness from your hand onto the battlefield\.?$/i, 'unkept effect: you drew');
  t = t.replace(/^when (?:merieke ri berit|this creature) leaves the battlefield or becomes untapped, destroy that creature\.?$|^it can't be regenerated\.?$/i, 'unkept effect: it stays yours');
  t = t.replace(/^exile any number of other target creatures controlled by different players until (?:lagrella|this creature) leaves the battlefield\.?$/i, 'exile target creature an opponent controls until this creature leaves the battlefield');
  t = t.replace(/^when an exiled card enters under your control this way, put two \+1\/\+1 counters on it\.?$/i, 'unkept effect: theirs return');
  t = t.replace(/^exile the top card of each player's library\. you may cast a spell from among those cards\.?$/i, 'nathan drake digs');
  t = t.replace(/(^|\.\s+)then put all cards that have an adventure from among the milled cards into your hand(?=\.|$)/i, '$1adventures from the milled');
  t = t.replace(/^target artifact becomes an artifact creature with base power and toughness 5\/5\.?$/i, 'an artifact becomes a 5/5');
  t = t.replace(/^(?:you may )?return another target creature you control to its owner's hand\. if you do, you gain life equal to that creature's mana value\.?$/i, 'niambi bounces');
  t = t.replace(/^if \{u\}\{u\} was spent to cast it, (return up to one other target nonland permanent to its owner's hand)\.?$/i, '$1'); // Deceit (both always)
  t = t.replace(/^if \{b\}\{b\} was spent to cast it, target opponent reveals their hand\.?$/i, 'they discard their best nonland card');
  t = t.replace(/^you choose a nonland card from it\.?$|^that player discards that card\.?$/i, 'unkept effect: discarded above');
  t = t.replace(/^(?:ezrim|this creature) gains your choice of vigilance, lifelink, or hexproof until end of turn\.?$/i, 'this creature gains lifelink until end of turn');
  t = t.replace(/^that player returns a permanent they control to its owner's hand\.?$/i, 'they bounce one of theirs'); // Blizzard Specter
  t = t.replace(/^exile target instant or sorcery card with mana value equal to (?:the damage dealt|\d+) from their graveyard\.?$|^if you do, convert soundwave\.?$/i, 'unkept effect: no soundwave copy');
  t = t.replace(/^copy it\. you may cast the copy without paying its mana cost\. if you do, convert soundwave\.?$/i, 'unkept effect: no soundwave copy');
  t = t.replace(/^(?:you may )?have target player draw a card\.?$/i, 'draw a card'); // Dire Undercurrents (you)
  t = t.replace(/^(?:you may )?have target player discard a card\.?$/i, 'each opponent discards a card');
  t = t.replace(/^each opponent sacrifices a creature or planeswalker of their choice, then discards a card\.\s+you return a creature or planeswalker card from your graveyard to your hand, then draw a card\.?$/i, 'dark intimations');
  t = t.replace(/^if you control six or more lands, that creature has base power and toughness 6\/6 until end of turn instead\.?$/i, 'six lands make it six');
  t = t.replace(/^discover x, where x is the mana value of the exiled card\.?$/i, 'discover by the exiled'); // Ellie and Alan
  t = t.replace(/(^|\.\s+)each opponent mills three cards, then you may cast a spell from each opponent's graveyard without paying its mana cost(?:\.\s+if a spell cast this way would be put into a graveyard, exile it instead)?(?=\.|$)/i, '$1jetsam');
  t = t.replace(/,\s+then you may cast a spell from each opponent's graveyard without paying its mana cost(?=\.|$)/i, '. jetsam casts');
  t = t.replace(/(^|\.\s+)you may cast a spell from each opponent's graveyard without paying its mana cost(?=\.|$)/i, '$1jetsam casts');
  t = t.replace(/(^|\.\s+)if a spell cast this way would be put into a graveyard, exile it instead(?=\.|$)/i, '$1unkept effect: the spell goes to your graveyard');
  t = t.replace(/^each opponent chooses a creature they control\.\s+tap and goad the chosen creatures\.?$/i, 'tap and goad their worst');
  t = t.replace(/^exile the top card of each player's library with a collection counter on it\.?$/i, 'evelyn collects');
  t = t.replace(/^(?:farideh|this creature) gains flying and menace until end of turn\. if any of those results was 10 or higher, draw a card\.?$/i, 'this creature gains flying and menace until end of turn');
  t = t.replace(/^if any of those results was 10 or higher, draw a card\.?$/i, 'unkept effect: no dice');
  t = t.replace(/^exile five target cards from an opponent's graveyard\.?$/i, 'exile five of their graveyard');
  t = t.replace(/^then you may discard a nonland card\.\s+when you do, (?:hypothesizzle|this spell) deals (\d+) damage to target creature\.?$/i, 'discard nonland to deal $1');
  t = t.replace(/(^|\.\s+)then you may discard a nonland card\.\s+when you do, (?:hypothesizzle|this spell) deals (\d+) damage to target creature(?=\.|$)/i, '$1discard nonland to deal $2');
  t = t.replace(/^(?:if you cast him, )?exile up to one target nonland card of each card type from your graveyard\.?$/i, 'uldaros recasts');
  t = t.replace(/^copy those cards\.?$|^you may cast any number of spells with total mana value 6 or less from among the copies without paying their mana costs\.?$/i, 'unkept effect: recast above');
  t = t.replace(/(^|\.\s+)they gain flying and double strike until end of turn(?=\.|$)/i, '$1yours fly and double strike');
  t = t.replace(/^target player searches their library and\/or graveyard for a card named ezio, blade of vengeance.*$/i, 'unkept effect: no ezio');
  t = t.replace(/(^|\.\s+)each opponent chooses a creature they control\.\s+you gain control of those creatures(?=\.|$)/i, '$1steal their worst creature'); // Riches
  t = t.replace(/^exile up to one target legendary artifact card or legendary land card from a graveyard and put a discovery counter on it\. you may play a card from exile with a discovery counter on it this turn\.?$/i, 'lara finds a relic');
  t = t.replace(/^reveal the top fourteen cards of your library\.?$|^put all doctor cards revealed this way into your graveyard and the rest on the bottom of your library in a random order\.?$/i, 'unkept effect: no doctor search');
  t = t.replace(/^(?:you may )?cast an instant or sorcery spell with mana value (?:x|\d+) or less from your hand without paying its mana cost(?:, where x is twice the number of legendary wizards you control)?\.?$/i, 'gandalf casts');
  t = t.replace(/^attach up to one target equipment you control to that creature\.?$/i, 'equip the newcomer'); // Sokka and Suki
  t = t.replace(/^(?:you may )?put an artifact card from among them into your hand\.?$/i, 'an artifact from the milled');
  t = t.replace(/^transform up to one other target double-faced artifact you control\.?$/i, 'unkept effect: no transforming');
  t = t.replace(/^copy that spell, except the copy isn't legendary\.?$/i, 'copy that spell');
  t = t.replace(/^except the copy isn't legendary\.?$/i, 'unkept effect: the copy is legendary');
  // ---- Blue cards, batch 16, chunk 2 ----
  t = t.replace(/^target player draws two cards, then (?:cerebral vortex|this spell) deals damage to that player equal to the number of cards they've drawn this turn\.?$/i, 'vortex burns');
  t = t.replace(/^target player loses x life and mills x cards, where x is the number of zombies you control\.?$/i, 'zombie drain and mill'); // Lich Lord of Unx
  t = t.replace(/^(?:beacon bolt|this spell) deals damage to target creature equal to the total number of instant and sorcery cards you own in exile and in your graveyard\.?$/i, 'beacon bolt');
  t = t.replace(/(^|\.\s+)switch the power and toughness of each of up to two target creatures until end of turn(?=\.|$)/i, '$1unkept effect: no switching'); // Invert
  t = t.replace(/(^|\.\s+)search your library for an instant card and\/or a sorcery card, reveal them, put them into your hand(?:, then shuffle)?(?=\.|$)/i, '$1find an instant and a sorcery'); // Invent
  t = t.replace(/^whenever you cast a noncreature spell this turn, target creature you control gains double strike until end of turn\.?$/i, 'target creature you control gains double strike until end of turn'); // Rediscover the Way (once)
  t = t.replace(/^you draw a card and you lose 1 life\. then if you have eleven or more cards in your hand, you may cast an instant or sorcery spell from your hand without paying its mana cost\.?$/i, 'cecily attacks');
  t = t.replace(/^if you don't control a creature named the hollow sentinel, create the hollow sentinel, a legendary 3\/3 colorless phyrexian golem artifact creature token\.?$/i, 'unkept effect: proliferate makes the sentinel'); // Venser
  t = t.replace(/^if you don't control a creature named the hollow sentinel, create a 3\/3 colorless phyrexian golem artifact creature token\.?$/i, 'unkept effect: proliferate makes the sentinel');
  t = t.replace(/^(?:if a permanent left the battlefield under your control this turn, )?you may cast a card exiled with .+ without paying its mana cost\.?$/i, 'krang casts');
  t = t.replace(/^create a token that's a copy of target non-aura permanent you control, except it's a 0\/0 fractal creature in addition to its other types\.\s+put six \+1\/\+1 counters on it\.?$/i, 'applied geometry');
  t = t.replace(/^sacrifice nicol bolas unless you pay \{u\}\{b\}\{r\}\.?$/i, 'sacrifice this creature unless you pay {u}{b}{r}');
  t = t.replace(/^that player discards their hand\.?$/i, 'they discard their hand'); // Nicol Bolas
  t = t.replace(/^then if cyclonus's power is 5 or greater, convert it\.?$|^convert it\.?$|^if you do, there is an additional beginning phase after this phase\.?$/i, 'unkept effect: no conversion'); // Cyclonus
  t = t.replace(/^target opponent looks at the top three cards of your library and separates them into a face-down pile and a face-up pile\.?$/i, 'atris piles');
  t = t.replace(/^put one pile into your hand and the other into your graveyard\.?$/i, 'unkept effect: atris piles above');
  t = t.replace(/^exile the top five cards of your library\.\s+an opponent separates those cards into two piles\..*$/i, 'brilliant ultimatum');
  t = t.replace(/^until your next turn, up to one target creature gets -3\/-0 and its activated abilities can't be activated\.?$/i, 'up to one target creature gets -3/-0 until end of turn'); // Dovin Baan (until end of turn)
  t = t.replace(/^each opponent loses 3 life unless that player sacrifices a nonland permanent of their choice or discards a card\.?$/i, 'bolas taxes');
  t = t.replace(/^target instant or sorcery card in your graveyard gains harmonize until end of turn\.?$|^its harmonize cost is equal to its mana cost\.?$/i, 'unkept effect: no harmonize'); // Songcrafter Mage
  t = t.replace(/^if you have a full party, creatures you control get \+3\/\+0 until end of turn instead\.?$/i, 'a full party adds two'); // The Destined Warrior
  t = t.replace(/^you may draw a card for each artifact you control\.?$/i, 'draw per artifact');
  t = t.replace(/^if you do, each opponent draws a card\.?$/i, 'each opponent draws a card'); // Armor Wars
  t = t.replace(/^artifact spells you cast this turn cost \{1\} less to cast\.?$/i, 'unkept effect: no discount');
  t = t.replace(/^then the chosen player loses x life and you gain x life, where x is the number of artifacts you control\.?$/i, 'drain per artifact'); // Haunt the Network
  t = t.replace(/(^|\.\s+)then the chosen player loses x life(?=\.|$)/i, '$1drain per artifact');
  t = t.replace(/^choose target opponent\.\s+(create two 1\/1 colorless thopter artifact creature tokens with flying)\.\s+then the chosen player loses x life and you gain x life, where x is the number of artifacts you control\.?$/i, '$1. drain per artifact'); // Haunt the Network
  t = t.replace(/^if you do, discard a card unless a permanent entered the battlefield face down under your control this turn or you turned a permanent face up this turn\.?$/i, 'discard a card'); // Oblivious Bookworm
  t = t.replace(/^(?:lie in wait|this spell) deals damage equal to that card's power to target creature\.?$/i, 'lie in wait');
  t = t.replace(/(^|\.\s+)(?:lie in wait|this spell) deals damage equal to that card's power to target creature(?=\.|$)/i, '$1lie in wait');
  t = t.replace(/^this creature becomes a copy of that card, except it has this ability\.?$/i, 'unkept effect: no copying'); // Dimir Doppelganger
  t = t.replace(/^choose up to x, where x is the number of times you chose a mode for that spell\s*[—-]?$/i, 'create a 1/1 blue bird creature token with flying'); // Riku (the Bird)
  t = t.replace(/^until the end of your next turn, you may play it\.?$/i, 'until the end of your next turn, you may play that card');
  t = t.replace(/^draw a card, then you may discard a card\.\s+when you discard a nonland card this way, (?:glacial dragonhunt|this spell) deals 3 damage to target creature\.?$/i, 'dragonhunt');
  t = t.replace(/^(?:you may )?tap two untapped creatures you control\. if you do, draw a card\.?$/i, 'raff taps two');
  t = t.replace(/(^|\.\s+)(?:you may )?tap two untapped creatures you control(?=\.|$)/i, '$1raff taps two');
  t = t.replace(/^draw a card, then exile a card from your hand and put a number of time counters on it equal to its mana value\..*$/i, 'draw a card'); // Alaundo (the suspend isn't kept)
  t = t.replace(/(^|,\s+)then exile a card from your hand(?=\.|$)/i, '$1. unkept effect: no alaundo exile');
  t = t.replace(/^it gains "when the last time counter is removed from this card.+$/i, 'unkept effect: no alaundo exile');
  t = t.replace(/^(?:you may )?cast target noncreature card with mana value 3 or less from your graveyard without paying its mana cost\.?$/i, 'vadrok recasts');
  t = t.replace(/^target opponent mills eight cards\.\s+you may put an artifact card from that player's graveyard onto the battlefield under your control\.?$/i, 'grasping tentacles');
  t = t.replace(/^then discard two cards unless you discard an instant or sorcery card\.?$/i, 'discard two unless a spell');
  t = t.replace(/(^|\.\s+)then discard two cards unless you discard an instant or sorcery card(?=\.|$)/i, '$1discard two unless a spell');
  t = t.replace(/^create x shard tokens\.?$/i, 'create x shard tokens');
  t = t.replace(/^whenever that creature deals damage this turn, return it to its owner's hand\.?$/i, 'unkept effect: it stays'); // Niko Aris
  t = t.replace(/^(?:niko aris|this planeswalker) deals 2 damage to target tapped creature for each card you've drawn this turn\.?$/i, 'niko shatters');
  t = t.replace(/^create a shard token\.?$/i, 'create a shard token');
  t = t.replace(/^if five or more mana was spent to cast that spell, create a token that's a copy of this creature\.?$/i, 'big spell copies this');
  t = t.replace(/^exile up to one target artifact you control and up to one target creature you control\.\s+then return them to the battlefield under their owners' control\.?$/i, 'flicker an artifact and a creature of yours');
  t = t.replace(/(^|\.\s+)then return them to the battlefield under their owners' control(?=\.|$)/i, '$1unkept effect: flickered above');
  t = t.replace(/^exile up to one target artifact you control and up to one target creature you control\.?$/i, 'flicker an artifact and a creature of yours');
  // ---- Blue cards, batch 16, chunk 1 ----
  t = t.replace(/^(?:you may )?pay \{4\}\{u\}\{u\}\{b\}\{b\} and exile eight cards from your graveyard\. if you do, transform (?:ultimecia|this creature)\.?$/i, 'ultimecia transforms');
  t = t.replace(/^it deals x damage to any target, target player draws x cards, and you gain x life, where x is the number of different color pairs among permanents you control that are exactly two colors\.?$/i, 'niv-mizzet guildpact');
  t = t.replace(/^exile up to one target nontoken artifact or creature, then return that card to the battlefield tapped under its owner's control\.?$/i, 'flicker one of theirs tapped'); // The Mighty Thor
  t = t.replace(/^(?:splatter technique|this spell) deals 4 damage to each creature and planeswalker\.?$/i, 'four damage to everything');
  t = t.replace(/^move any number of \+1\/\+1 counters from target creature onto another target creature with the same controller\.?$/i, 'move your counters to your best'); // Bioshift
  t = t.replace(/^exile the top three cards of target opponent's library\.?$/i, 'exile their top three with this'); // Ashiok, Nightmare Weaver
  t = t.replace(/^put a creature card with mana value (?:x|\d+) exiled with (?:ashiok|this planeswalker) onto the battlefield under your control\. that creature is a nightmare in addition to its other types\.?$/i, 'ashiok frees a nightmare');
  t = t.replace(/^exile all cards from all opponents' hands and graveyards\.?$/i, "exile the opponent's hand and graveyard");
  t = t.replace(/^exile target nonland card with mana value 3 or less from your graveyard\. copy it, then you may cast the copy without paying its mana cost\.?$/i, 'shiko recasts');
  t = t.replace(/^the next time a source of your choice would deal damage to you this turn, prevent that damage\. when damage is prevented this way, (?:new way forward|this spell) deals that much damage to that source's controller and you draw that many cards\.?$/i, 'unkept effect: no prevention'); // New Way Forward
  t = t.replace(/^search your library for an instant or sorcery card that shares a color with this planeswalker, exile that card, then shuffle\. you may cast that card without paying its mana cost\.?$/i, 'kasmina casts');
  t = t.replace(/^create that many 1\/1 green insect creature tokens\.?$/i, 'insects for the counters'); // The Astonishing Ant-Man (all its counters)
  t = t.replace(/^(?:you may )?remove any number of \+1\/\+1 counters from among creatures you control\. if you do, put twice that many \+1\/\+1 counters on this creature\.?$/i, 'lizrog gathers counters');
  t = t.replace(/^draw a card if it has flying\. otherwise, put a flying counter on it\.?$/i, 'tails helps the vehicle');
  t = t.replace(/(^|\.\s+)when you do, (?:the royal scions|this planeswalker) deals damage to any target equal to the number of cards in your hand(?=\.|$)/i, '$1hit them for your hand size');
  t = t.replace(/^exile up to (?:x|\d+) target instant cards from your graveyard(?:, where x is the number of times .+ was kicked)?\. put a kick counter on each of them\.?$/i, 'zethi stores instants');
  t = t.replace(/^copy each exiled card you own with a kick counter on it\. you may cast the copies\.?$/i, 'zethi casts the stored');
  t = t.replace(/^exile cards from the top of your library until you exile two nonland cards with mana value 4 or less\. you may cast one of those two cards without paying its mana cost\. put one of them into your hand\. then put the other cards exiled this way on the bottom of your library in a random order\.?$/i, 'invasion of alara');
  t = t.replace(/^(?:awaken the maelstrom|this spell) is all colors\.\s+target player draws two cards\. you may put an artifact card from your hand onto the battlefield\. create a token that's a copy of a permanent you control\. distribute three \+1\/\+1 counters among one, two, or three creatures you control\. destroy target permanent an opponent controls\.?$/i, 'awaken the maelstrom');
  t = t.replace(/^create a creature token with those characteristics\.\s*•\s*2\/2 white fox with vigilance\.\s*•\s*1\/2 blue moonfolk with flying\.\s*•\s*1\/1 black rat with lifelink\.?$/i, 'genku makes a fox');
  t = t.replace(/^choose one that hasn't been chosen this turn\. create a creature token with those characteristics\..*$/i, 'genku makes a fox');
  t = t.replace(/^exile the top (?:x|\d+) cards of your library, where x is the number of card types among other nonland permanents you control\. you may play those cards this turn\.?$/i, 'loot opens the vault');
  t = t.replace(/^each opponent can't cast instant or sorcery spells during that player's next turn\.?$/i, 'no noncreature spells for them next turn'); // Azor
  t = t.replace(/^look at the top four cards of your library\. put two of them into your hand and the rest into your graveyard\.?$/i, 'take two of the top four, the rest to the graveyard'); // Rakshasa's Bargain
  t = t.replace(/^when one or more cards are milled this way, exile target enchantment, instant, or sorcery card with equal or lesser mana value than that spell from an opponent's graveyard\. copy the exiled card\. you may cast the copy without paying its mana cost\.?$/i, 'saruman recasts');
  t = t.replace(/^gain control of all creatures target opponent controls\.?$/i, 'steal all their creatures'); // Ashiok, Sculptor of Fears
  t = t.replace(/^(?:you may )?exchange control of two target creatures\.?$/i, 'creature swap'); // The Trickster-God's Heist
  t = t.replace(/^(?:you may )?exchange control of two target nonbasic, noncreature permanents that share a card type\.?$/i, 'unkept effect: no swap');
  t = t.replace(/^convert (?:goldbug|this creature)\.?$/i, 'unkept effect: no conversion');
  t = t.replace(/(^|\.\s+)double the power and toughness of target creature you control until end of turn(?=\.|$)/i, '$1double one of yours'); // Dragonclaw Strike (then it fights: lastTarget)
  t = t.replace(/^(?:2\/2 white fox with vigilance|1\/2 blue moonfolk with flying|1\/1 black rat with lifelink)\.?$/i, 'unkept effect: genku always makes the fox'); // Genku's modes
  t = t.replace(/^when one or more cards are milled this way, exile target enchantment, instant, or sorcery card with equal or lesser mana value than that spell from an opponent's graveyard\.?$/i, 'saruman recasts'); // (split from its trigger)
  t = t.replace(/^copy the exiled card\.?$/i, 'unkept effect: the copy is cast above');
  t = t.replace(/^you may cast the copy without paying its mana cost\.?$/i, 'unkept effect: the copy is cast above');
  t = t.replace(/^reveal the top card of your library\. if it's a creature card, put that card into your hand\.?$/i, 'take the top card if a creature'); // Momir Vig
  t = t.replace(/^look at the top card of your library\. if it shares a card type with that permanent, you may reveal that card and put it into your hand\.?$/i, 'amareth matches');
  t = t.replace(/^(?:you may )?discard your hand\. if you do, draw cards equal to the number of spells you've cast this turn\.?$/i, 'narset refills');
  t = t.replace(/^copy the next spell you cast this turn when you cast it\. you may choose new targets for the copy\.?$/i, 'unkept effect: no spell copy'); // Flamehold Grappler
  t = t.replace(/^(?:oko|this planeswalker) becomes a copy of up to one target creature you control until end of turn, except he has hexproof\.?$/i, 'unkept effect: oko stays a planeswalker');
  t = t.replace(/^draw two cards\. if you've committed a crime this turn, discard a card\. otherwise, discard two cards\.?$/i, 'oko loots');
  t = t.replace(/^for each other nonland permanent you control, create a token that's a copy of that permanent\.?$/i, 'copy each of your nonland permanents');
  t = t.replace(/^(?:bjorna, nightfall alchemist|this creature) deals 1 damage to target creature\. goad that creature\.?$/i, 'ping and goad one of theirs');
  t = t.replace(/^reveal the cards in your library\. an opponent chooses from among them a creature card, a land card, and a noncreature, nonland card\. you put the chosen cards into your hand\. then shuffle\.?$/i, 'guided passage');
  t = t.replace(/^(?:you may )?draw cards equal to its power\. if you do, discard that many cards\.?$/i, 'loot by its power'); // Horrid Shadowspinner
  t = t.replace(/(^|\.\s+)you gain life equal to the number of cards you've discarded this turn(?=\.|$)/i, '$1gain life per discard this turn'); // Dihada's Ploy
  t = t.replace(/^target creature becomes a frog with base power and toughness 3\/3 until end of turn\.?$/i, 'one of theirs is a 3/3 frog'); // Omnibian
  t = t.replace(/^(?:you may )?attach a curse attached to you to one of your opponents\. if you do, draw two cards\.?$/i, 'unkept effect: no curse passing'); // Lynde
  // ---- Blue cards, batches 14-15 redo ----
  t = t.replace(/^this creature exiles three graveyard cards to fly\.?$/i, 'exile three graveyard cards to fly'); // Psychic Frog
  t = t.replace(/^if you cast it, search your library for up to five dragon cards not named tiamat that each have different names, reveal them, put them into your hand, then shuffle\.?$/i, 'tiamat fetches dragons');
  t = t.replace(/^target non-aura enchantment you control becomes a creature in addition to its other types and has base power and base toughness each equal to its mana value\.?$/i, 'animate an enchantment of yours'); // Zur, Eternal Schemer
  t = t.replace(/^put two \+1\/\+1 counters and a flying counter on target creature\.?$/i, 'two counters and flying on one of yours'); // Kheru Goldkeeper
  t = t.replace(/^choose up to one target artifact, up to one target creature, and up to one target land\. untap the chosen permanents you control\. tap the chosen permanents you don't control\. you gain 2 life\.?$/i, 'teferi slows the sunset');
  t = t.replace(/^create a token that's a copy of target artifact you control, except it's a 1\/1 soldier creature in addition to its other types\.?$/i, 'copy an artifact as a soldier'); // Urza, Prince of Kroog
  t = t.replace(/(^|\.\s+)for each opponent, exile up to one target instant or sorcery card from that player's graveyard and put a page counter on it(?=\.|$)/i, '$1tasha takes a page');
  t = t.replace(/^you may cast a spell from among cards in exile with page counters on them without paying its mana cost\.?$/i, 'cast a page for free');
  t = t.replace(/(^|\.\s+)then draw a card for each opponent who lost life this turn(?=\.|$)/i, '$1draw if they lost life'); // Kaito, Bane of Nightmares
  t = t.replace(/^(?:you may )?cast a permanent spell with equal or lesser mana value from your hand without paying its mana cost\. if you don't, you may put a land card from your hand onto the battlefield\.?$/i, 'kellan casts from hand'); // Kellan, the Kid
  t = t.replace(/(^|\.\s+)(?:converge\s*[—-]\s*)?search your library for a creature, instant, or sorcery card with mana value less than or equal to the number of colors of mana spent to cast this spell, exile that card, then shuffle\. you may cast that card without paying its mana cost(?=\.|$)/i, '$1bring to light'); // (colors: your lands')
  t = t.replace(/^look at the top card of that player's library, then exile it face down\. you may play that card for as long as it remains exiled\.?$/i, 'exile their top card for you to play'); // Edward Kenway
  t = t.replace(/(^|\.\s+)if you both own and control (?:urza, lord protector|this creature) and an artifact named the mightstone and weakstone, exile them, then meld them into urza, planeswalker(?=\.|$)/i, '$1unkept effect: no meld');
  t = t.replace(/^(?:ashling's command|this spell) deals 2 damage to each creature target player controls\.?$/i, 'two damage to each of their creatures');
  t = t.replace(/^if (?:kaito|this planeswalker) entered this turn, he phases out\.?$/i, 'phase out if this entered this turn'); // Kaito Shizuki
  t = t.replace(/^reveal the top six cards of your library\. put an assassin, pirate, or vehicle card from among them into your hand and the rest on the bottom of your library in a random order\.?$/i, 'adewale reveals six');
  t = t.replace(/^if you have a full party, choose target nonland permanent an opponent controls\. until your next turn, it can't attack or block, and its activated abilities can't be activated\.?$/i, 'linvala detains');
  t = t.replace(/^choose hexproof or indestructible\. creatures you control gain that ability until end of turn\.?$/i, 'your creatures gain indestructible this turn'); // Linvala
  t = t.replace(/^target opponent discards half the cards in their hand, rounded down\.?$/i, 'the opponent discards half'); // Lord Xander
  t = t.replace(/^defending player mills half their library, rounded down\.?$/i, 'the opponent mills half');
  t = t.replace(/^target opponent sacrifices half the nonland permanents they control of their choice, rounded down\.?$/i, 'the opponent sacrifices half');
  t = t.replace(/^if \{g\}\{g\} was spent to cast it, exile target artifact or enchantment an opponent controls\.?$/i, 'exile their best artifact or enchantment'); // Wistfulness (always)
  t = t.replace(/^if \{u\}\{u\} was spent to cast it, draw two cards, then discard a card\.?$/i, 'draw two cards, then discard a card'); // (always)
  t = t.replace(/(^|\.\s+)(?:you may )?put it on the bottom of its owner's library\. if you do, reveal cards from the top of your library until you reveal a nonland card\. you may cast that card without paying its mana cost\. then put all revealed cards not cast this way on the bottom of your library in a random order(?=\.|$)/i, '$1unkept effect: no swap'); // Neera
  t = t.replace(/^cloak a card from your hand\.?$/i, 'cloak a card from your hand');
  t = t.replace(/^reveal the top seven cards of your library\. put all enchantment cards from among them into your hand and the rest on the bottom of your library in a random order\.?$/i, 'marina reveals seven');
  t = t.replace(/^lock or unlock a door of target room you control\.?$/i, 'unkept effect: no rooms');
  t = t.replace(/^look at the top three cards of your library\. put one of them into your hand and the rest on the bottom of your library in any order\. you may return one of those dragons to its owner's hand\.?$/i, 'zurgo and ojutai dig');
  t = t.replace(/(^|\.\s+)put a corruption counter on up to one other target creature or planeswalker(?=\.|$)/i, '$1corrupt one of theirs'); // Geyadrone Dihada
  t = t.replace(/^gain control of each permanent with a corruption counter on it\.?$/i, 'steal the corrupted');
  t = t.replace(/^you mill (?:that many|\d+) cards\. you may put any number of legendary and\/or enchantment cards from among them into your hand\. if you put no cards into your hand this way, put a \+1\/\+1 counter on (?:nashi|this creature)\.?$/i, 'nashi searches');
  t = t.replace(/^look at (?:that many|\d+) cards from the top of your library\. put one of them into your hand and the rest into your graveyard\.?$/i, 'symbiote digs'); // Symbiote Spider-Man (its power)
  t = t.replace(/(^|\.\s+)it gains this card's other abilities(?=\.|$)/i, '$1unkept effect: no granted abilities');
  t = t.replace(/^(?:you may )?search your library for an artifact card and reveal it\. put it onto the battlefield if its mana value is 2 or less\. otherwise, put it into your hand\. if you search your library this way, shuffle\.?$/i, 'guidelight searches');
  t = t.replace(/^choose a card name that hasn't been chosen from among disenchant, braingeyser, terror, shivan dragon, regrowth, and black lotus\. create a copy of the card with the chosen name\. you may cast the copy\.?$/i, 'unkept effect: no garth copies');
  t = t.replace(/^you lose life equal to its mana value\.?$/i, 'lose life equal to the spell'); // Teval
  // ---- Blue cards, batch 15, chunk 3 ----
  t = t.replace(/^until your next turn, creatures can't attack you or planeswalkers you control unless their controller pays 2 life for each of those creatures\.?$/i, 'unkept effect: no attack tax'); // Sivitri
  t = t.replace(/^return it to the battlefield converted under its owner's control\.?$/i, 'return this to the battlefield'); // Optimus Prime (same face)
  t = t.replace(/(^|\.\s+)the chosen creature gains trample until end of turn\. when that creature deals combat damage to a player this turn, convert optimus prime(?=\.|$)/i, '$1unkept effect: no conversion'); // Optimus Prime, Autobot Leader
  t = t.replace(/(^|\.\s+)this turn, that player can't cast spells or activate abilities and plays with their hand revealed\. you may play lands and cast spells from that player's hand this turn(?=\.|$)/i, '$1unkept effect: no hand control'); // Sen Triplets
  t = t.replace(/^you win the game if you control a land of each basic land type and a creature of each color\.?$/i, 'coalition victory');
  t = t.replace(/^if you control seven or more lands, up to one target land you control becomes a 3\/3 elemental creature with haste\. it's still a land\.?$/i, 'tatyova animates a land');
  t = t.replace(/(^|\.\s+)you may tap an untapped artifact you control\. if you do, draw a card(?=\.|$)/i, '$1tap an artifact to draw'); // Saheeli, Filigree Master
  t = t.replace(/^look at the top three cards of your library\. you may exile a nonland card from among them\. if you do, it becomes plotted\. put the rest into your hand\.?$/i, 'make your own luck');
  t = t.replace(/^if three or more artifacts entered the battlefield under your control this turn, create a 3\/3 colorless phyrexian golem artifact creature token\.?$/i, 'golem for three artifacts'); // Malcator
  t = t.replace(/^tap target creature defending player controls and put a stun counter on it\. then you may remove up to three stun counters from among all permanents\. draw cards equal to the number of stun counters removed this way\.?$/i, 'sensational stun');
  t = t.replace(/^look at the top card of your library\. you may reveal that card\. if a creature card with mana value 6 or greater is revealed this way, transform (?:runo|this creature)\.?$/i, 'runo checks the top card');
  t = t.replace(/^create a tapped and attacking token that's a copy of another target attacking creature\. if that creature is a kraken, leviathan, octopus, or serpent, create two of those tokens instead\.?$/i, 'krothuss copies an attacker');
  t = t.replace(/^target opponent reveals cards from the top of their library until four land cards are revealed\. that player puts all cards revealed this way into their graveyard\.?$/i, 'the opponent mills until four lands'); // Mind Funeral
  t = t.replace(/^that player reveals cards from the top of their library until they reveal four land cards, then puts those cards into their graveyard\.?$/i, 'the opponent mills until four lands'); // Mirko Vosk
  t = t.replace(/(^|\.\s+)for as long as it remains exiled, it has "you may cast this card from exile as long as you've cast another spell this turn\."(?=\.|$)/i, '$1the exiled card stays castable'); // Monk Class
  t = t.replace(/(^|\.\s+)then you may have it become a copy of another creature you control until end of turn(?=\.|$)/i, '$1this copies another of yours this turn'); // Deepfathom Echo
  t = t.replace(/^look at target player's hand\. you may choose a card from it\. if you do, that player discards that card, then draws a card\.?$/i, 'oildeep looks');
  t = t.replace(/^choose target nontoken creature you control that doesn't have the same name as a token you control\. create a token that's a copy of it, except it isn't legendary, is a reflection in addition to its other types, and has haste\.?$/i, 'reflect one of yours'); // The Apprentice's Folly
  t = t.replace(/^sacrifice all reflections you control\.?$/i, 'sacrifice your reflections');
  t = t.replace(/^look at the top three cards of target player's library\. put one back and the rest into that player's graveyard\.?$/i, 'keep one of their top three'); // Dimir Charm
  t = t.replace(/^detain each nonland permanent your opponents control with mana value 4 or less\.?$/i, 'detain their cheap creatures'); // Lavinia of the Tenth
  t = t.replace(/^shuffle your library, then reveal the top card\. if it's a nonland card, you may cast it without paying its mana cost\. if it's a land card, you may put it onto the battlefield and return (?:unexpected results|this card) to its owner's hand\.?$/i, 'unexpected results');
  t = t.replace(/^return target card with flashback you own from exile to your hand\.?$/i, 'return a flashback card from exile'); // Rootcoil Creeper
  t = t.replace(/(^|\.\s+)if you control eight or more lands, repeat this process once(?=\.|$)/i, '$1repeat with eight lands'); // Zimone and Dina
  t = t.replace(/^this turn, each creature you control enters with an additional \+1\/\+1 counter on it\.?$/i, 'unkept effect: no extra counters'); // Zameck Guildmage
  t = t.replace(/^draw a card for each counter on it\.?$/i, 'draw for the counters on this'); // Indominus Rex
  t = t.replace(/^exile target spell with mana value 4 or less\.?$/i, 'queller exiles a spell'); // Spell Queller
  t = t.replace(/^the exiled card's owner may cast that card without paying its mana cost\.?$/i, 'return what this exiled to hand'); // (read as returned to hand)
  t = t.replace(/^tap any number of untapped creatures you control\. when you do, shuffle target nonland permanent an opponent controls with mana value x or less into its owner's library, where x is the number of creatures tapped this way\.?$/i, 'teferi akosa shuffles');
  t = t.replace(/^exile target card from a graveyard\. if a creature card was exiled this way, create a food token\.?$/i, 'ignis exiles');
  t = t.replace(/^exile that spell instead of putting it into your graveyard as it resolves\. if you do, it becomes plotted\.?$/i, 'unkept effect: no plotting'); // Lilah
  t = t.replace(/^if a pirate and a vehicle attacked this combat, draw three cards, then discard two cards\.?$/i, 'swashbuckler loots'); // Fearless Swashbuckler
  t = t.replace(/^if you've cast both a creature spell and a noncreature spell this turn, draw a card and put two \+1\/\+1 counters on (?:eshki dragonclaw|this creature)\.?$/i, 'eshki grows');
  t = t.replace(/^return target nonland permanent to its owner's hand\. target opponent discards two cards\.?$/i, "return target nonland permanent to its owner's hand"); // Consign // Oblivion (Consign's half)
  t = t.replace(/(^|\.\s+)put x \+1\/\+1 counters on it, where x is the number of cards in your library(?=\.|$)/i, '$1counters on the fractal for your library'); // Body of Research
  t = t.replace(/^up to one target land you control becomes an? (?:x|\d+)\/(?:x|\d+) green and blue bird creature with flying and haste until end of turn(?:, where x is the number of cards in your hand)?\. it's still a land\.?$/i, 'jolrael animates a land');
  // ---- Blue cards, batch 15, chunk 2 ----
  t = t.replace(/^exchange control of two target permanents that share a permanent type\.?$/i, 'legerdemain swap'); // Role Reversal
  t = t.replace(/^when you next cast an instant or sorcery spell from your hand this turn, it gains rebound\.?$/i, 'unkept effect: no rebound'); // Narset Transcendent
  t = t.replace(/(^|\.\s+)choose any number of target players\. investigate x times, where x is the total number of creatures those players control(?=\.|$)/i, '$1investigate per creature'); // Officious Interrogation
  t = t.replace(/^search your library for up to three artifact cards with different names, put them onto the battlefield, then shuffle\.?$/i, 'three artifacts from your library'); // Saheeli Rai
  t = t.replace(/^that player loses 1 life and mills a card, then you gain 1 life and scry 1\.?$/i, 'krydle drains'); // Krydle
  t = t.replace(/^exile the top card of your library\. target opponent loses life equal to its mana value\. if it's an instant or sorcery card, you may cast it without paying its mana cost\.?$/i, 'hidetsugu and kairi');
  t = t.replace(/^search your library for a white card, a blue card, a black card, a red card, and a green card\. reveal those cards, put them into your hand, then shuffle\.?$/i, 'conflux');
  t = t.replace(/(^|\.\s+)then you may discard two cards\. when you do, (?:ill-timed explosion|this spell) deals x damage to each creature, where x is the greatest mana value among cards discarded this way(?=\.|$)/i, '$1ill-timed explosion');
  t = t.replace(/^draw a card for each experience counter you have, then discard a card\. (?:atreus|this creature) deals 2 damage to each opponent\.?$/i, 'atreus draws');
  t = t.replace(/^look at the top nine cards of your library\. you may put a gate card from among them onto the battlefield\. then if you control nine or more gates, put the rest into your hand\. otherwise, put the rest on the bottom of your library in a random order\.?$/i, 'nine-fingers keene');
  t = t.replace(/^(?:gandalf's sanction|this spell) deals x damage to target creature, where x is the number of instant and sorcery cards in your graveyard\. excess damage is dealt to that creature's controller instead\.?$/i, "gandalf's sanction");
  t = t.replace(/(^|\.\s+)if you've cast another spell this turn, draw a card(?=\.|$)/i, '$1draw if another spell was cast'); // Slick Sequence
  t = t.replace(/(^|\.\s+)when you do, return target equipment card from your graveyard to the battlefield, then attach it to that token(?=\.|$)/i, '$1equip the new assassin from your graveyard'); // Ratonhnhaké꞉ton
  t = t.replace(/^until your next turn, (?:taskmaster|this creature) becomes a copy of up to one target creature on the battlefield or creature card in a graveyard, except .+$/i, 'taskmaster copies'); // (this turn; battlefield creatures)
  t = t.replace(/^return the exiled cards to the battlefield under their owner's control\.?$/i, 'return what this exiled'); // Detention Sphere
  t = t.replace(/^then each opponent faces a villainous choice\s*[—-]\s*that player discards a card, or you may put a construct, robot, or vehicle card from your hand onto the battlefield\.?$/i, 'the opponent discards a card'); // Dr. Eggman (they discard)
  t = t.replace(/^choose a nonland card name, then reveal the top four cards of your library\. put all cards with the chosen name from among them into your hand and the rest into your graveyard\.?$/i, 'tamiyo names a card');
  t = t.replace(/^turn this creature face up\. if you can't, exile it, then you may cast the exiled card without paying its mana cost\.?$/i, 'turn this face up'); // Etrata, Deadly Fugitive
  t = t.replace(/^cloak the top card of that player's library\.?$/i, "cloak the top of their library");
  t = t.replace(/^search your library for a black card, a green card, and a blue card\. put those cards into your graveyard, then shuffle\.?$/i, 'lotuslight searches');
  t = t.replace(/(^|\.\s+)if four or more mana was spent to cast that spell, draw two cards\. if eight or more mana was spent to cast that spell, sacrifice (?:tellah|this creature) and it deals that much damage to each opponent(?=\.|$)/i, '$1tellah reacts'); // (mana value for mana spent)
  t = t.replace(/(^|\.\s+)mill four cards, then put up to two land cards from among them into your hand(?=\.|$)/i, '$1silvan rally');
  t = t.replace(/^look at the top (?:x|\d+) cards of your library(?:, where x is that spell's mana value)?\. you may cast a spell with mana value less than x from among them without paying its mana cost\. put the rest on the bottom of your library in a random order\.?$/i, 'kiora digs');
  t = t.replace(/^put a \+1\/\+1 counter on each creature you control with flash or haste\.?$/i, 'counters on your flash and haste creatures'); // Sonic
  t = t.replace(/^create two shard tokens\.?$/i, 'create two shard tokens');
  t = t.replace(/^exile target nonlegendary creature you control\. shards you control become copies of it until the next end step\. return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'niko mirrors');
  t = t.replace(/(^|\.\s+)then discard a card unless there are five or more mana values among cards in your graveyard(?=\.|$)/i, '$1discard unless five mana values'); // Tainted Indulgence
  t = t.replace(/^that player exiles the top card of their library\.?$/i, 'exile their top card for you to play'); // Nightveil Specter
  t = t.replace(/^remove a counter from one of your permanents to draw a card\.?$/i, 'remove a counter to draw'); // Soul Diviner
  t = t.replace(/^(?:you may )?copy it, except the copy is an artifact in addition to its other types\.?$/i, 'tawnos copies the creature');
  t = t.replace(/^you get an emblem with "whenever a creature you control enters, you may have it fight target creature\." then create three 8\/8 blue octopus creature tokens\.?$/i, 'three octopuses'); // Kiora (no emblem)
  t = t.replace(/^tap up to one target artifact or creature\. it doesn't untap during its controller's next untap step\.?$/i, 'freeze one of theirs'); // Tamiyo, Compleated Sage
  t = t.replace(/^exile target nonland permanent card with mana value (?:x|\d+) from your graveyard\. create a token that's a copy of that card\.?$/i, 'copy a graveyard permanent');
  t = t.replace(/^create tamiyo's notebook, a legendary colorless book artifact token with "spells you cast cost \{2\} less to cast" and "\{t\}: draw a card\."\.?$/i, "create tamiyo's notebook"); // (no discount)
  t = t.replace(/^reveal the top ten cards of your library\. for each color pair, choose a card that's exactly those colors from among them\. put the chosen cards into your hand and the rest on the bottom of your library in a random order\.?$/i, 'niv-mizzet reborn reveals');
  t = t.replace(/^for each opponent, tap up to one target nonland permanent that opponent controls\. put x stun counters on each of those permanents and you gain x life, where x is the number of nonbasic lands you control\.?$/i, 'omega fires');
  t = t.replace(/^exile a permanent card from your graveyard at random, then create a tapped token that's a copy of that card\. if the exiled card is a land card, repeat this process\.?$/i, 'sin raises a copy');
  // ---- Blue cards, batch 15, chunk 1 ----
  t = t.replace(/^target player's life total becomes (\d+)\.?$/i, "the opponent's life total becomes $1"); // Magister Sphinx
  t = t.replace(/^exile target creature that player controls and put a hit counter on that card\. that player loses the game if they own three or more exiled cards with hit counters on them\. (?:etrata's|this creature's) owner shuffles (?:etrata|it) into their library\.?$/i, 'etrata hits');
  t = t.replace(/(^|\.\s+)if you've completed a dungeon, that creature also gets \+5\/\+0 and gains first strike and menace until end of turn(?=\.|$)/i, '$1rilsa empowers an attacker');
  t = t.replace(/(^|\.\s+)search your library for a creature card with mana value equal to 1 plus the sacrificed creature's mana value, put that card onto the battlefield, then shuffle(?=\.|$)/i, '$1pod for a creature'); // Prime Speaker Vannifar
  t = t.replace(/(^|\.\s+)that player or that planeswalker's controller discards seven cards, then sacrifices seven permanents of their choice(?=\.|$)/i, '$1the opponent discards seven and sacrifices seven'); // Nicol Bolas, Planeswalker
  t = t.replace(/^target opponent exiles a nontoken creature they control, then they exile a nonland card from their graveyard\.?$/i, 'azula takes');
  t = t.replace(/^put (?:gandalf|this creature) on top of its owner's library\.?$/i, 'put this on top of your library'); // Gandalf the Grey
  t = t.replace(/^(?:you may )?return one of them to its owner's hand\. if you do, you may activate loyalty abilities of (?:kaito|this planeswalker) twice this turn rather than only once\.?$/i, 'unkept effect: no double loyalty'); // Kaito
  t = t.replace(/^up to one target creature can't attack or block until your next turn\.?$/i, "one of theirs can't attack or block"); // Kaito +1 (this turn)
  t = t.replace(/(^|\.\s+)if you do, you may cast a spell from among those cards without paying its mana cost(?=\.|$)/i, '$1cast a spell from their hand for free'); // Mindleech Mass
  t = t.replace(/^if you've played a land or cast a spell this turn from anywhere other than your hand, (?:spider-man 2099|this creature) deals damage equal to (?:his|its) power to any target\.?$/i, 'spider-man 2099 strikes');
  t = t.replace(/^target opponent exiles cards from the top of their library until they exile a land card\.?$/i, 'the opponent exiles until a land'); // Umbris
  t = t.replace(/(^|\.\s+)tap all creatures target player controls\. you may pay any amount of \{e\}\. if you do, choose up to that many creatures tapped this way\. put a stun counter on each of them(?=\s*\.|$)/i, '$1suppression ray');
  t = t.replace(/^double the number of each kind of counter on it\. then for each nontoken permanent attached to it, create a token that's a copy of that permanent attached to that creature\.?$/i, 'arna doubles the counters'); // (no copies of attachments)
  t = t.replace(/^target opponent gains control of up to one target creature you control\. put two \+1\/\+1 counters on it and tap it\. it's goaded for the rest of the game and it gains "this creature can't be sacrificed\."\.?$/i, 'irenicus gives a creature away');
  t = t.replace(/^exile (?:stenn|this creature)\. return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'exile this until the next end step'); // Stenn
  t = t.replace(/^until your next turn, prevent all damage that would be dealt to and dealt by target permanent an opponent controls\.?$/i, "one of theirs deals no combat damage"); // Kiora (this turn; damage to it isn't prevented)
  t = t.replace(/^the player whose turn it is may end the turn\.?$/i, 'unkept effect: the turn goes on'); // Obeka, Brute Chronologist
  // ---- Blue cards, batch 14, chunk 3 ----
  t = t.replace(/^create a treasure token, then you may sacrifice a noncreature artifact\. if you do, search your library for an artifact card with mana value equal to 1 plus the sacrificed artifact's mana value, put it onto the battlefield tapped, then shuffle\.?$/i, 'iron man upgrades');
  t = t.replace(/\.\s+(?:x|\d+) can't be 0\.?$/i, '.'); // Mind Grind
  t = t.replace(/(^|\.\s+)each opponent reveals cards from the top of their library until they reveal (?:x|\d+) land cards, then puts all cards revealed this way into their graveyard(?=\.|$)/i, '$1mind grind');
  t = t.replace(/^search your library for a permanent card with mana value (?:x|\d+) or less, put it onto the battlefield, then shuffle\.?$/i, 'wargate');
  t = t.replace(/^exile the top card of that player's library face down\. you may look at it for as long as it remains exiled\.?$/i, 'rogue class exiles'); // (playable at once: read as level 3)
  t = t.replace(/^if you had another creature enter the battlefield under your control last turn, draw a card\.?$/i, 'ephara draws'); // (one entered since your last turn)
  t = t.replace(/^when you discard a card this way, target player mills cards equal to its mana value\.?$/i, 'the opponent mills the discarded mana value'); // The Ancient One
  t = t.replace(/^exile another target creature or artifact you control\. return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'flicker another of yours till the end step'); // Abuelo
  t = t.replace(/^you get (?:\d+|that many) additional upkeep steps after this phase\.?$/i, 'unkept effect: no extra upkeeps'); // Obeka
  t = t.replace(/^spells you cast this turn that are white and\/or blue cost \{(?:x|\d+)\} less to cast(?:, where x is the amount of life you gained this turn)?\.?$/i, 'unkept effect: no discount'); // Will, Scion of Peace
  t = t.replace(/^target creature you control becomes all colors until end of turn\.?$/i, 'unkept effect: a color change'); // Tam
  t = t.replace(/(^|\.\s+)create a token that's a copy of target non-frog creature, except it's a 1\/1 green frog(?=\.|$)/i, '$1croaking counterpart');
  t = t.replace(/^each opponent exiles cards from the top of their library until they have exiled cards with total mana value 5 or greater this way\. until end of turn, you may cast cards exiled this way without paying their mana costs\.?$/i, 'dream harvest');
  t = t.replace(/^look at (?:that many|\d+) cards from the top of your library\. you may put one of them into your hand\. then put any number of land cards from among them onto the battlefield tapped and the rest into your graveyard\.?$/i, 'choco looks');
  t = t.replace(/^whenever a card is put into an opponent's graveyard from anywhere this turn, that player loses 1 life\.?$/i, 'duskmantle watches this turn'); // Duskmantle Guildmage (cardMoved)
  t = t.replace(/^search your library for any number of dragon creature cards, put them onto the battlefield, then shuffle\.?$/i, 'all your dragons from your library'); // Sarkhan Unbroken
  t = t.replace(/^jhoira suspends a card from your hand\.?$/i, 'jhoira suspends a card from your hand');
  t = t.replace(/^(?:you may )?transform (?:aang, master of elements|this creature)\. if you do, you gain 4 life, draw four cards, put four \+1\/\+1 counters on him, and he deals 4 damage to each opponent\.?$/i, 'aang returns to the avatar');
  t = t.replace(/(^|\.\s+)until end of turn, that player can't cast spells, you may look at the top card of their library any time, you may play the top card of their library, and you may spend mana as though it were mana of any color to cast spells this way(?=\.|$)/i, "$1exile the top card of the opponent's library for you to play this turn"); // Xanathar (their spells aren't stopped)
  t = t.replace(/(^|\.\s+)(?:you may )?discard your hand\. if you do, draw a card for each artifact you control(?=\.|$)/i, '$1jackdaw refills'); // Jackdaw
  t = t.replace(/^create a treasure token\. until end of turn, you may look at the top card of your library any time, and you may play lands and cast spells from the top of your library\.?$/i, 'the belligerent attacks'); // (the top card: exiled and playable this turn)
  t = t.replace(/(^|\.\s+)search your library for up to three monocolored cards with different names and exile them\. an opponent chooses one of those cards\. shuffle that card into your library\. you may cast the other cards without paying their mana costs(?=\.|$)/i, '$1emergent ultimatum');
  t = t.replace(/(^|\.\s+)return target nonland permanent to its owner's hand, then that player exiles a card from their hand(?=\.|$)/i, '$1ashiok bounces and exiles'); // Ashiok, Nightmare Muse
  t = t.replace(/^you may cast up to three spells from among face-up cards your opponents own from exile without paying their mana costs\.?$/i, 'unkept effect: no free exile spells'); // Ashiok's −7
  t = t.replace(/^target player mills cards equal to your life total\.?$/i, 'the opponent mills your life total'); // Space-Time Anomaly
  t = t.replace(/^tap up to one target creature and put three stun counters on it\. if you control that creature, draw two cards\.?$/i, 'dreamdew stuns');
  // ---- Blue cards, batch 14, chunk 2 ----
  t = t.replace(/(^|\.\s+)then if you control eight or more artifacts, each opponent loses life equal to that card's power(?=\.|$)/i, '$1golbez drains'); // Golbez
  t = t.replace(/(?:omnath|this creature) deals 4 damage to each opponent and each planeswalker you don't control/i, 'this creature deals 4 damage to each opponent'); // Omnath, Locus of Creation (their planeswalkers aren't hit)
  t = t.replace(/^if at least four mana was spent to cast it, put a \+1\/\+1 counter on (?:the emperor of palamecia|this creature)\. then if it has three or more \+1\/\+1 counters on it, transform it\.?$/i, 'the emperor grows'); // (mana value for mana spent)
  t = t.replace(/^(?:lozhan|this creature) deals damage equal to that spell's mana value to any target that isn't a commander\.?$/i, 'lozhan burns');
  t = t.replace(/^you draw a card, gain 1 life, and put a \+1\/\+1 counter on (?:helga|this creature)\.?$/i, 'helga grows');
  t = t.replace(/^target attacking creature connives (x|\d+)\.?$/i, 'an attacker of yours connives'); // Raffine (once per attacker)
  t = t.replace(/^put a creature card with an even mana value from among the milled cards onto the battlefield under your control\.?$/i, 'gyruda takes an even creature');
  t = t.replace(/^if the player is your opponent and has four or more cards in hand, this enchantment deals 2 damage to that player\.?$/i, 'fevered visions burns');
  t = t.replace(/^for each color, put a \+1\/\+1 counter on a dragon you control of that color\. if you put \+1\/\+1 counters on five dragons this way, you win the game\.?$/i, 'call the spirit dragons');
  t = t.replace(/^until end of turn, target creature gains "if this creature would deal combat damage to a player, prevent that damage\. this creature's controller and that player each draw half that many cards, rounded down\."\.?$/i, 'unkept effect: no sokratic dialogue'); // Sokrates
  t = t.replace(/^exile any number of other nonland permanents you own and control\. return those cards to the battlefield at the beginning of the next end step\.?$/i, 'yorion blinks');
  t = t.replace(/^destroy up to one target artifact\. if you controlled that permanent, draw a card\.?$/i, 'kellan breaks an artifact');
  t = t.replace(/^choose an opponent\. at the beginning of that player's next end step, you draw a card if they didn't attack you that turn\. otherwise, create three 1\/1 white human soldier creature tokens\.?$/i, 'faramir watches');
  t = t.replace(/(^|\.\s+)exile another target creature you control, then return it to the battlefield under its owner's control with a \+1\/\+1 counter on it(?=\.|$)/i, '$1blink another of yours with a counter'); // Lilysplash Mentor
  t = t.replace(/(^|\.\s+)that creature's owner can't cast spells with the same name as that creature until your next turn(?=\.|$)/i, '$1unkept effect: no name lock'); // Reflector Mage
  t = t.replace(/^look at the top five cards of your library\. you may put a creature card with mana value 4 or less from among them onto the battlefield\. put the rest on the bottom of your library in a random order\.?$/i, 'aang looks for a creature');
  t = t.replace(/^earthbend (\d+)\.?$/i, 'earthbend $1');
  t = t.replace(/^choose an opponent\. they look at the top four cards of your library and separate them into a face-down pile and a face-up pile\. put one pile into your hand and the other into your graveyard\. the ring tempts you\.?$/i, "sauron's ransom");
  t = t.replace(/^create a token that's a copy of another target creature or artifact you control, except it's an artifact in addition to its other types\. it gains haste\. sacrifice it at the beginning of the next end step\.?$/i, 'saheeli copies one of yours');
  t = t.replace(/^target player mills x cards, where x is this creature's toughness\.?$/i, 'the opponent mills this creature\'s toughness'); // Phenax
  t = t.replace(/^(?:you may )?discard a card\. when you do, return target creature or land card from your graveyard to your hand\.?$/i, 'discard to regrow a creature or land'); // Awaken the Honored Dead
  t = t.replace(/^defending player chooses a nonland card in your graveyard\. return that card to your hand\. this creature gets \+x\/\+0 until end of turn, where x is the mana value of that card\.?$/i, 'o-kagachi regrows');
  t = t.replace(/^exile the top x cards of their library, where x is the amount of damage dealt\. you may cast any number of spells with mana value x or less from among them without paying their mana costs\.?$/i, 'kotis plunders'); // (X = its power)
  t = t.replace(/^each opponent exiles two cards from their hand\.?$/i, 'the opponent exiles two from hand'); // Nicol Bolas, God-Pharaoh
  t = t.replace(/(^|\.\s+)then discard a card at random unless you pay \{e\}\{e\}(?=\s*\.|$)/i, '$1pay two energy or discard at random'); // Rush of Inspiration
  t = t.replace(/(^|\.\s+)then if it has an odd number of counters on it, draw two cards(?=\.|$)/i, '$1draw two if it has an odd number of counters'); // Sab-Sunen
  t = t.replace(/^exile target noncreature, nonland card with mana value less than (?:narset's|this creature's) power from a graveyard and copy it\. you may cast the copy without paying its mana cost\.?$/i, 'narset casts from a graveyard');
  t = t.replace(/^(?:you may )?search your library and\/or graveyard for a shrine card and put it onto the battlefield\. if you search your library this way, shuffle\.?$/i, 'sanctum fetches a shrine');
  t = t.replace(/^look at the top card of your library\. you may reveal that card if it has three or more colored mana symbols in its mana cost\. if you do, add three mana in any combination of its colors and put it into your hand\. if you don't reveal it, put it into your hand\.?$/i, 'omnath takes the top card'); // (no mana added)
  t = t.replace(/^exile the top two cards of target opponent's library\.?$/i, 'maralen exiles two');
  // ---- Blue cards, batch 14, chunk 1 ----
  t = t.replace(/^until your next turn, you may cast sorcery spells as though they had flash\.?$/i, 'unkept effect: timing is free here'); // Teferi, Time Raveler
  t = t.replace(/^copy it for each other instant and sorcery spell you've cast before it this turn\.?$/i, 'thousand-year storm copies'); // (the copies resolve as its text)
  t = t.replace(/(^|\.\s+)search your library for an instant card or a card with flash, reveal it, put it into your hand, then shuffle(?=\.|$)/i, '$1fetch an instant or flash card'); // Waterlogged Teachings
  t = t.replace(/^create a token that's a copy of it, except the token isn't legendary\.?$/i, 'copy what entered, not legendary'); // Miirym
  t = t.replace(/^target artifact or creature loses all abilities and becomes a green elk creature with base power and toughness 3\/3\.?$/i, 'make an elk'); // Oko
  t = t.replace(/^exchange control of target artifact or creature you control and target creature an opponent controls with power 3 or less\.?$/i, 'oko swaps');
  t = t.replace(/(^|\.\s+)destroy all creatures, then any number of target players each mill half their library, rounded down(?=\.|$)/i, '$1singularity rupture');
  t = t.replace(/^choose target spell, then flip a coin\. if you win the flip, gain control of that spell and you may choose new targets for it\. if you lose the flip, counter that spell\.?$/i, 'invert polarity'); // (a win reads as countered too)
  t = t.replace(/(^|\.\s+)search your library for a creature card with mana value equal to 1 plus the sacrificed creature's mana value, put that card onto the battlefield with an additional \+1\/\+1 counter on it, then shuffle(?=\.|$)/i, '$1neoform');
  t = t.replace(/(^|\.\s+)search your library for a card that shares a color with a legendary creature you control, reveal it, put it into your hand, then shuffle(?=\.|$)/i, '$1ringsight searches');
  t = t.replace(/(^|\.\s+)exile all opponents' graveyards\. you may cast spells from among those cards this turn, and mana of any type can be spent to cast them\. at the beginning of the next end step, if any of those cards remain exiled, return them to their owners' graveyards(?=\.|$)/i, '$1mnemonic betrayal');
  t = t.replace(/^(?:you may )?search your library for an enchantment card with mana value (\d+) or less, put it onto the battlefield, then shuffle\.?$/i, 'put an enchantment of mana value $1 or less from your library'); // Zur the Enchanter // (they stay castable)
  t = t.replace(/^untap those creatures\.?$/i, 'untap your creatures'); // Jeskai Ascendancy
  t = t.replace(/(^|\.\s+)then counter up to one target spell unless its controller pays mana equal to the greatest power among creatures you control(?=\.|$)/i, '$1counter their spell unless it pays your greatest power'); // Repulsive Mutation
  t = t.replace(/^you draw that many cards\.?$/i, 'unkept effect: no extra draws'); // Kefka, Ruler of Ruin
  t = t.replace(/^exile cards from the top of your library until you exile a legendary nonland card with lesser mana value\. you may cast that card without paying its mana cost\. put the rest on the bottom of your library in a random order\.?$/i, 'jodah cascades');
  t = t.replace(/^for each of (?:x|\d+) target permanents, create (?:x|\d+) tokens that are copies of that permanent\.?$/i, 'doppelgang');
  t = t.replace(/^the next time target creature adapts this turn, it adapts as though it had no \+1\/\+1 counters on it\.?$/i, 'unkept effect: no adapt reset'); // Biomancer's Familiar
  t = t.replace(/^copy target creature spell you control, except it isn't legendary if the spell is legendary\.?$/i, 'unkept effect: no spell copy'); // Double Major
  t = t.replace(/^double the number of each kind of counter on up to two target creatures and\/or artifacts you control\.?$/i, 'double counters on two of yours'); // Zimone
  t = t.replace(/^if no mana was spent to cast it, counter that spell\.?$/i, 'counter it if it was free'); // Lavinia
  t = t.replace(/^exile the top ten cards of your library\. put all artifact cards from among them onto the battlefield\.?$/i, 'tezzeret ten');
  t = t.replace(/^another target creature you control gains protection from the card type of your choice until end of turn\.?$/i, 'another of yours gains protection from creatures'); // Pippin
  t = t.replace(/^they gain haste until end of turn\.?$/i, 'the new goblins gain haste'); // Ovika
  t = t.replace(/^airbend up to one other target creature or spell\.?$/i, 'airbend one of theirs'); // Aang
  t = t.replace(/^reveal the top ten cards of your library\. for each card type, you may put a card of that type from among the revealed cards into your hand\. put the rest on the bottom of your library in a random order\.?$/i, 'atraxa reveals');
  t = t.replace(/^for each opponent, put up to one target nonland permanent that player controls into its owner's library third from the top\.?$/i, 'one of theirs third from the top'); // Riptide Gearhulk
  t = t.replace(/(^|\.\s+)each opponent exiles a card from their hand or a permanent they control(?=\.|$)/i, '$1the opponent exiles a card or permanent'); // Nicol Bolas, Dragon-God
  t = t.replace(/^each opponent who doesn't control a legendary creature or planeswalker loses the game\.?$/i, 'bolas wins against no legends');
  t = t.replace(/^that spell deals damage to each opponent equal to the number of instant and sorcery spells you've cast this turn\.?$/i, 'sorcerer class burns'); // Sorcerer Class
  t = t.replace(/(^|\.\s+)if you discarded an instant or sorcery card this way, each opponent loses 1 life and you gain 1 life(?=\.|$)/i, '$1drain one if a spell was discarded'); // Vohar
  // ---- Blue cards, batch 13 ----
  t = t.replace(/^sacrifice this creature unless you pay \{1\} for each (other creature you control|card in your hand)\.?$/i, 'pay one for each $1 or sacrifice this'); // Fettergeist, Extravagant Spirit
  t = t.replace(/^destroy all merfolk tapped this turn to pay for its abilities\.?$/i, 'unkept effect: the merfolk are spared'); // Vodalian War Machine
  t = t.replace(/^prevent the next 2 damage that would be dealt to target creature this turn\. target opponent may draw a card\.?$/i, 'unkept effect: no prevention'); // Soldevi Heretic
  t = t.replace(/^target player reveals their hand and discards all trap cards\.?$/i, 'the opponent discards its traps'); // Trapfinder's Trick
  t = t.replace(/^target red or green creature gets -2\/-0 until end of turn\.?$/i, 'one of their red or green creatures gets -2/-0'); // Wilderness Hypnotist
  t = t.replace(/^this creature deals 2 damage to any target and 3 damage to itself\.?$/i, 'this creature deals 2 damage to any target. this creature takes 3 damage'); // Psionic Entity
  t = t.replace(/^this creature phases out unless you pay \{u\}\{u\}\.?$/i, 'pay {U}{U} or this phases out'); // Vaporous Djinn
  t = t.replace(/^for each spirit, return it to its owner's hand unless that player pays \{3\}\.?$/i, 'cut the tethers');
  t = t.replace(/(^|\.\s+)if a land card was milled this way, this creature can't be blocked this turn(?=\.|$)/i, '$1unblockable if a land was milled'); // Saprazzan Breaker
  t = t.replace(/^put target artifact on top of its owner's library\.?$/i, 'top one of their artifacts'); // Looming Hoverguard
  t = t.replace(/^if you guessed correctly for a card named spire phantasm, draw a card\.?$/i, 'unkept effect: no draft guess'); // Spire Phantasm
  // ---- Blue cards, batch 12, chunk 3 ----
  t = t.replace(/^copy a card you exiled with cards named arcane savant\. you may cast the copy without paying its mana cost\.?$/i, 'unkept effect: nothing was drafted'); // Arcane Savant
  t = t.replace(/^look at the top five cards of target opponent's library\. put one of those cards into that player's graveyard and the rest on top of their library in any order\.?$/i, 'mill one of their top five'); // Cruel Fate
  t = t.replace(/^put target red or green creature on top of its owner's library\.?$/i, 'top one of their red or green creatures'); // Hunting Drake
  t = t.replace(/^return target white or black creature you control to its owner's hand\.?$/i, 'return a white or black creature of yours'); // Escape Routes
  t = t.replace(/^this creature gains shroud until end of turn and doesn't untap during your next untap step\. tap it\.?$/i, 'deep spawn hides'); // Homarid Warrior
  t = t.replace(/^this creature can block an additional creature this turn\.?$/i, 'unkept effect: no extra block'); // Coastline Chimera
  t = t.replace(/^(?:you may )?have this creature become the color or colors of your choice\.?$/i, 'unkept effect: a color change'); // Shyft
  t = t.replace(/^tap all creatures with toughness 2 or less\.?$/i, 'tap the small creatures'); // Thundercloud Elemental
  t = t.replace(/^all other creatures lose flying until end of turn\.?$/i, 'unkept effect: flying loss');
  t = t.replace(/^change the target of target spell or ability that targets only this creature\. the new target must be a creature\.?$/i, 'unkept effect: a redirected target'); // Silver Wyvern
  t = t.replace(/^reveal the top card of your library\. if it's an artifact card, put it into your hand\. otherwise, put it into your graveyard\.?$/i, 'neurok familiar reveals');
  t = t.replace(/^exile the top three cards of target player's library\.?$/i, 'exile the top three of their library with this, face down'); // Mindreaver
  t = t.replace(/^counter target spell with the same name as a card exiled with this creature\.?$/i, 'grimoire thief counters'); // Mindreaver
  t = t.replace(/^look at the top card of your library\.?$/i, 'peek at your top card'); // Callous Deceiver
  t = t.replace(/^reveal the top card of your library\. if it's a land card, this creature gets \+1\/\+0 and gains flying until end of turn\.?$/i, 'callous deceiver reveals');
  t = t.replace(/^choose a basic land type\. each land you control becomes that type until end of turn\.?$/i, 'unkept effect: a land type change'); // Terraformer
  t = t.replace(/^the base power and toughness of each creature that dealt damage to it this turn become 0\/2\.?$/i, 'unkept effect: no 0/2 curse'); // Brine Hag
  t = t.replace(/^choose a land type\. this creature gains landwalk of the chosen type until end of turn\.?$/i, 'illusionary presence walks');
  t = t.replace(/^this creature loses flying until end of turn\.?$/i, 'unkept effect: flying loss'); // Ribbon Snake
  t = t.replace(/(^|\.\s+)draw a card, then draw cards equal to the number of cards named (frantic inventory|take inventory) in your graveyard(?=\.|$)/i, '$1inventory of $2'); // Take Inventory
  t = t.replace(/^one or two target creatures gain flying until end of turn\.?$/i, '2 of yours gain flying this turn'); // Wind Sail
  t = t.replace(/^defending player may draw a card\.?$/i, 'the opponent draws a card'); // Sibilant Spirit
  t = t.replace(/^target white or black creature gains flying until end of turn\.?$/i, 'a white or black creature of yours flies'); // Sky Weaver
  t = t.replace(/^if the difference between your life total and target player's life total is 5 or less, exchange life totals with that player\.?$/i, 'psychic transfer');
  t = t.replace(/^exile the top five cards of your library face down\.?$/i, 'exile your top five with this, face down'); // Duplicity
  t = t.replace(/^(?:you may )?exile all cards from your hand face down\. if you do, put all other cards you own exiled with this enchantment into your hand\.?$/i, 'duplicity swaps');
  t = t.replace(/^put it on top of its owner's library at end of combat\.?$/i, 'top this at end of combat'); // Saprazzan Outrigger
  t = t.replace(/^(?:you may )?have target creature lose flying until end of turn\.?$/i, 'unkept effect: flying loss'); // Kinscaer Harpoonist
  t = t.replace(/^choose target creature\. if a spell or ability that targets that creature would cause a source to deal damage to that creature this turn, prevent that damage\.?$/i, 'unkept effect: no prevention'); // Silhouette
  t = t.replace(/(^|\.\s+)suffocation deals 4 damage to the controller of the last red instant or sorcery spell that dealt damage to you this turn\.\s+draw a card at the beginning of the next turn's upkeep(?=\.|$)/i, '$1suffocation');
  t = t.replace(/^(?:you may )?put a creature card with mana value (?:x|\d+) from your hand onto the battlefield\. if you do, return this creature to its owner's hand\.?$/i, 'metathran aerostat swaps');
  // ---- Blue cards, batch 12, chunk 2 ----
  t = t.replace(/^sacrifice this creature unless you discard a card\.?$/i, 'discard a card or sacrifice this'); // Coral Net
  t = t.replace(/^return two target lands you control to their owner's hand\.?$/i, 'return two of your lands'); // Sea Drake
  t = t.replace(/^this creature deals 2 damage to that creature's controller\.?$/i, 'unkept effect: no licid damage'); // Stinging Licid (never an Aura here)
  t = t.replace(/^target creature loses protection from black until end of turn\.?$/i, 'unkept effect: protection loss'); // Cephalid Snitch
  t = t.replace(/^sacrifice this creature unless you return a land you control to its owner's hand\.?$/i, 'return a land or sacrifice this creature'); // Living Tsunami
  t = t.replace(/^return enchanted creature and this aura to their owners' hands\.?$/i, 'disappear');
  t = t.replace(/^choose target creature\. reveal cards from the top of your library until you reveal a nonland card\. that creature gets \+x\/-x until end of turn, where x is that card's mana value\. put all cards revealed this way on the bottom of your library in any order\.?$/i, 'erratic mutation');
  t = t.replace(/^all damage that would be dealt this turn by target sorcery spell is dealt to that spell's controller instead\.?$/i, 'unkept effect: redirected damage'); // Reverberation

  t = t.replace(/^(?:you may )?pay \{u\}\. if you don't, destroy target knight and it can't be regenerated\.?$/i, 'pay {U} or destroy a knight'); // Knight of the Mists
  t = t.replace(/^(?:you may )?pay \{1\}\{u\}\. if you do, for each creature that dealt damage to this creature this turn, destroy that creature unless its controller pays 2 life\. a creature destroyed this way can't be regenerated\.?$/i, 'unkept effect: no revenge'); // Giant Albatross
  t = t.replace(/^change the text of target white enchantment you control that doesn't have cumulative upkeep by replacing all instances of one color word with another\.?$/i, 'unkept effect: a text change'); // Balduvian Shaman (its two parts)
  t = t.replace(/^that enchantment gains "cumulative upkeep \{1\}\."\.?$/i, 'unkept effect: no cumulative upkeep');
  t = t.replace(/^change the text of target white enchantment you control that doesn't have cumulative upkeep by replacing all instances of one color word with another\. that enchantment gains "cumulative upkeep \{1\}\."\.?$/i, 'unkept effect: a text change'); // Balduvian Shaman
  t = t.replace(/^look at the top two cards of target player's library\. put one of them into their graveyard\.?$/i, 'mill one of their top two'); // Wu Spy
  t = t.replace(/^that player reveals the top two cards of their library\. you choose one of those cards and put it into their graveyard\.?$/i, 'mill one of their top two'); // Balshan Beguiler
  t = t.replace(/^if you control a desert or there is a desert card in your graveyard, tap enchanted creature\.?$/i, 'tap the enchanted creature with a desert'); // Unquenchable Thirst
  t = t.replace(/^counter target spell that targets this creature\.?$/i, 'counter target spell'); // Mistfolk (any spell)
  t = t.replace(/(^|\.\s+)return target \[wolf or werewolf\] creature to its owner's hand(?=\.|$)/i, "$1return target creature to its owner's hand"); // Lunar Rejection (any creature)
  t = t.replace(/^put enchanted creature into its owner's library third from the top\.?$/i, 'shattered ego tucks');
  t = t.replace(/^until end of turn, if you tap a land you control for mana, it produces \{u\} instead of any other type\.?$/i, 'unkept effect: a mana change'); // Deep Water
  t = t.replace(/(^|\.\s+)you skip your next untap step(?=\.|$)/i, '$1skip your next untap step'); // Avizoa
  t = t.replace(/^(?:you may )?return target creature to its owner's hand if that creature's power is less than or equal to the number of warriors your team controls\.?$/i, 'return one of theirs no bigger than your warriors'); // Nimbus Champion
  t = t.replace(/^each player chooses a land they control of each basic land type\. return those lands to their owners' hands\.?$/i, 'planar overlay');
  t = t.replace(/^if 4 or more damage was dealt to it this turn, draw three cards\.?$/i, 'zubera draws three if it took four'); // Rushing-Tide Zubera
  t = t.replace(/^exile all artifact and enchantment cards from all graveyards\.?$/i, 'exile artifacts and enchantments from graveyards'); // Saprazzan Bailiff
  t = t.replace(/^return all artifact and enchantment cards from all graveyards to their owners' hands\.?$/i, 'return artifacts and enchantments from graveyards');
  t = t.replace(/^target player reveals their hand\. you choose a nonland card with mana value (?:x|\d+) or less from it\. that player discards that card\.?$/i, 'venarian glimmer');
  t = t.replace(/^each creature you control becomes that type until end of turn\.?$/i, 'unkept effect: a type change'); // Mistform Wakecaster
  t = t.replace(/^tap all lands you control\.?$/i, 'tap your lands'); // Troublesome Spirit
  t = t.replace(/^look at the top five cards of your library, put one of them into your hand, and exile the rest\.?$/i, 'browse');
  t = t.replace(/^exile all cards from your hand\.?$/i, 'exile your hand with this'); // Wormfang Behemoth
  t = t.replace(/^counter that spell unless that player pays \{(?:x|\d+)\}, where (?:x|\d+) is the number of cards in all graveyards with the same name as the spell\.?$/i, 'cephalid shrine taxes');
  t = t.replace(/^target permanent becomes the color or colors of your choice until end of turn\.?$/i, 'unkept effect: a color change'); // Prismwake Merrow
  t = t.replace(/^put target creature or land on top of its owner's library\.?$/i, 'temporal eddy');
  t = t.replace(/^sacrifice this creature unless you pay \{1\} for each \+1\/\+1 counter on it\.?$/i, 'pay per counter or sacrifice this'); // Phantasmal Sphere
  t = t.replace(/^this creature becomes the color of your choice until end of turn\.?$/i, 'unkept effect: a color change'); // Rainbow Crow
  // ---- Blue cards, batch 12, chunk 1 ----
  t = t.replace(/^exile this creature, then return it to the battlefield face down under its owner's control\.?$/i, 'unkept effect: no face-down blink'); // Shorecrasher Elemental
  t = t.replace(/^this creature gets \+1\/-1 or -1\/\+1 until end of turn\.?$/i, 'this creature gets +1/-1 until end of turn'); // (always the +1/-1)
  t = t.replace(/^return one or two target attacking creatures to their owner's hand\.?$/i, 'return two of their attackers'); // Command of Unsummoning
  t = t.replace(/(^|\.\s+)if a creature card is discarded this way, untap this creature, then transform it(?=\.|$)/i, '$1untap and transform this if a creature was discarded'); // Civilized Scholar
  t = t.replace(/^if this creature didn't attack this turn, tap this creature, then transform it\.?$/i, "tap and transform this if you didn't attack"); // Homicidal Brute
  t = t.replace(/^destroy (?:x|\d+) target mountains\. volcanic eruption deals damage to each creature and each player equal to the number of mountains put into a graveyard this way\.?$/i, 'volcanic eruption');
  t = t.replace(/^for each attacking creature without flying, its controller may pay \{1\}\. if that player doesn't, creatures you control blocking that creature gain first strike until end of turn\.?$/i, 'unkept effect: first strike for blockers'); // Tidal Flats
  t = t.replace(/^counter target spell unless its controller pays \{2\} plus an additional \{2\} for each card named rune snag in each graveyard\.?$/i, () => `counter target spell unless its controller pays {${2 + 2 * [g, otherTable(g)].filter(x => x && x.zones).reduce((k, x) => k + x.zones.graveyard.filter(iid => x.cards[iid].name === 'Rune Snag').length, 0)}}`); // Rune Snag
  t = t.replace(/^return target creature and target land to their owners' hands\.?$/i, 'churning eddy');
  t = t.replace(/^this creature's base power becomes equal to target creature's power\.?$/i, "this creature's base power copies a creature's"); // Riptide Mangler
  t = t.replace(/(^|\.\s+)(?:you may )?reveal an instant card you own from outside the game and put it into your hand(?=\.|$)/i, '$1unkept effect: no cards outside the game'); // Cunning Wish
  t = t.replace(/^this creature loses defender and becomes a human until end of turn\.?$/i, 'this creature attacks despite defender this turn'); // Wishful Merfolk
  t = t.replace(/^target land an opponent controls becomes an island until end of turn\.?$/i, 'one of their lands becomes an island'); // Kukemssa Serpent (it stays one)
  t = t.replace(/^draw a card if you have no cards in hand\.?$/i, 'if you have no cards in hand, draw a card'); // Idle Thoughts
  t = t.replace(/^sacrifice this aura unless you return a land you control to its owner's hand\.?$/i, 'return a land or sacrifice this aura'); // Vapor Snare
  t = t.replace(/^up to one target creature(?: an opponent controls)? gets -(\d+)\/-0 until end of turn\.?$/i, 'one of theirs gets -$1/-0 this turn'); // Ant-Man's Air Force, Nebelgast Intruder
  t = t.replace(/^wizard creatures gain flying until end of turn\.?$/i, 'your wizards gain flying this turn'); // Gempalm Sorcerer
  t = t.replace(/^the owner of target creature an opponent controls puts it into their library second from the top or on the bottom\.?$/i, "the opponent's best nonland permanent goes second from the top"); // Happy Hogan (a creature)
  t = t.replace(/^choose a card name, then target opponent mills a card\. if a card with the chosen name was milled this way, you draw a card\.\s+draw a card at the beginning of the next turn's upkeep\.?$/i, 'foreshadow'); // (the name never matches)
  t = t.replace(/^target wizard creature gets \+2\/\+2 and has shroud for as long as this creature remains tapped\.?$/i, 'a wizard of yours gets +2/+2 and shroud'); // Ghosthelm Courier (this turn)
  t = t.replace(/^this creature's owner shuffles it into their library\.?$/i, 'shuffle this into your library'); // Cerulean Sphinx
  t = t.replace(/(^|\.\s+)tap all blue creatures(?=\.|$)/i, '$1tap every blue creature'); // Riptide
  t = t.replace(/^put target creature on top of its owner's library\. if that creature is red, you may put it on the bottom of its owner's library instead\.?$/i, 'ether well');
  t = t.replace(/^put two time counters on it and it gains vanishing\.?$/i, 'maelstrom djinn vanishes');
  t = t.replace(/^tap target creature\. prevent all combat damage that would be dealt by that creature this turn\. it doesn't untap during its controller's next two untap steps\.?$/i, 'telekinesis');
  t = t.replace(/(^|\.\s+)if that card is returned to its owner's hand this way, you may pay \{u\}\{u\}\{u\}\. if you do, return this card to its owner's hand(?=\.|$)/i, '$1pay {U}{U}{U} to return this to hand'); // Puppet Master
  t = t.replace(/^during target player's next turn, creatures that player controls attack you if able\.?$/i, 'goad the opponent\'s creatures'); // Taunt
  t = t.replace(/^target player reveals the top card of their library\.?$/i, 'peek at their top card'); // Aven Windreader
  t = t.replace(/^look at the top five cards of target player's library\. put any number of them on the bottom of that library in any order and the rest on top of the library in any order\.?$/i, 'ransack');
  t = t.replace(/^for each tapped nonland permanent target opponent controls, search that player's library for a card with the same name as that permanent\. put those cards onto the battlefield under your control, then that player shuffles\.?$/i, 'dichotomancy');
  t = t.replace(/^this creature gets \+4\/-4 until end of turn and can attack this turn as though it didn't have defender\.?$/i, 'wall of wonder attacks');
  t = t.replace(/^return up to x target creatures to their owners' hands, where x is one plus the number of cards named aether burst in all graveyards as you cast this spell\.?$/i, 'aether burst');
  t = t.replace(/^target snow land becomes a 2\/2 creature until end of turn\. it's still a land\.?$/i, 'a snow land of yours is 2/2 this turn'); // Balduvian Conjurer
  t = t.replace(/^you draw two cards and target opponent discards two cards\.?$/i, 'mindculling');
  t = t.replace(/^return target permanent to its owner's hand if that permanent shares a color with the most common color among all permanents or a color tied for most common\.?$/i, "barrin's unmaking");
  t = t.replace(/^search your library for an instant or sorcery card with the same name as a card in your graveyard, reveal it, put it into your hand, then shuffle\.?$/i, 'frostpyre searches');
  // ---- Blue cards, batch 11, chunk 3 ----
  t = t.replace(/^until end of turn, if a player taps a nonbasic land for mana, it produces colorless mana instead of any other type\.?$/i, 'unkept effect: a mana change'); // Pale Moon
  t = t.replace(/^choose target permanent an opponent controls\. search that player's library for a card with the same name and put it onto the battlefield under your control\. then that player shuffles\.?$/i, 'mimeofacture');
  t = t.replace(/^sacrifice it unless you return an enchantment to its owner's hand\.?$/i, 'return an enchantment or sacrifice this'); // Drake Familiar
  t = t.replace(/\.\s+this ability costs \{1\}\{u\} less to activate if another creature with flying entered the battlefield under your control this turn\.?$/i, '.'); // Flying Drone (full cost)
  t = t.replace(/^unattach all equipment from target creature\.?$/i, 'disarm');
  t = t.replace(/^put target artifact, instant, or sorcery card from a graveyard on the bottom of its owner's library\.?$/i, 'keeper of the cadence tucks');
  t = t.replace(/^until your next upkeep, this creature can't phase out\.?$/i, "unkept effect: it doesn't phase anyway"); // Ertai's Familiar
  t = t.replace(/^return another creature you control to its owner's hand\.?$/i, 'return another of yours'); // Yarok's Wavecrasher
  t = t.replace(/^(?:you may )?put three \+1\/\+1 counters on target land you control\. if you do, that land becomes a 0\/0 elemental creature with haste that's still a land\.?$/i, 'cyclone sire animates a land');
  t = t.replace(/^return one or two target creatures to their owners' hands\.?$/i, 'return 2 of their creatures'); // Counterintelligence
  t = t.replace(/^draw three cards, then discard one of them\.?$/i, 'draw three cards, then discard a card'); // Soldevi Sage (any card)
  t = t.replace(/^that player exiles the top four cards of their library\. if two or more of those cards have the same name, repeat this process\.?$/i, 'scalpelexis exiles');
  t = t.replace(/^(?:you may )?put a creature card from your hand onto the battlefield\. if you do, that creature gains haste until end of turn\. at the beginning of the next end step, sacrifice that creature\. if you do, return this card to the battlefield\.?$/i, 'shifty doppelganger swaps');
  t = t.replace(/^target player reveals their hand\. you choose an instant or sorcery card from it and exile that card\. you may cast that card for as long as it remains exiled\. at the beginning of the next end step, if you haven't cast the card, return it to its owner's hand\.?$/i, 'psychic theft'); // (the card stays castable)
  t = t.replace(/^untap all creatures of the creature type of your choice\.?$/i, 'untap a creature type'); // Riptide Chronologist
  t = t.replace(/^this enchantment deals x damage to that player, where x is the number of nontoken permanents of the chosen color they control\.?$/i, 'psychic allergy burns');
  t = t.replace(/^destroy this enchantment unless you sacrifice two islands\.?$/i, 'sacrifice two islands or this');
  t = t.replace(/^this creature (gains|loses) flying\.?$/i, 'this creature $1 flying for good'); // Mist Dragon
  t = t.replace(/^until end of turn, target creature you control becomes a blue dragon illusion with base power and toughness 4\/4, loses all abilities, and gains flying\.?$/i, 'dance of the skywise');
  t = t.replace(/^defending player may pay \{(\d+)\}\. if that player doesn't, this creature can't be blocked this turn\.?$/i, 'unblockable unless the defender pays {$1}'); // Shrouded Serpent
  t = t.replace(/^target (?:permanent|creature) becomes blue(?: in addition to its other colors)? until end of turn\.?$/i, 'unkept effect: a color change'); // Indigo Faerie, Fylamarid
  t = t.replace(/^target player skips their next draw step\.?$/i, 'the opponent skips a draw'); // Fatigue
  t = t.replace(/^counter it if a card with the same name is in a graveyard or a nontoken permanent with the same name is on the battlefield\.?$/i, 'bazaar of wonders counters');
  t = t.replace(/^sacrifice this creature unless you mill two cards\.?$/i, 'mill two or sacrifice this'); // Deep Spawn
  t = t.replace(/^this creature gains shroud until end of turn and doesn't untap during your next untap step\. tap this creature\.?$/i, 'deep spawn hides');
  t = t.replace(/^until end of turn, target creature gets \+0\/\+2 and another target creature gets -2\/-0\.?$/i, 'rookie mistake');
  t = t.replace(/(^|\.\s+)if that player discards an artifact card this way, untap this creature(?=\.|$)/i, '$1untap this if an artifact was discarded'); // Lumengrid Augur
  t = t.replace(/^sacrifice this enchantment unless any player pays \{(\d+)\}\.?$/i, 'sacrifice this unless you pay {$1}'); // Icy Prison (its controller pays)
  // ---- Blue cards, batch 11, chunk 2 ----
  t = t.replace(/^target creature you control with toughness 2 or less gets \+1\/\+1 and gains flying until end of turn\. when this creature leaves the battlefield this turn, sacrifice that creature\. when the creature leaves the battlefield this turn, sacrifice this creature\.?$/i, 'phantasmal mount lifts'); // (the linked sacrifices aren't kept)
  t = t.replace(/(^|\.\s+)at the beginning of the next end step, exile seven cards from your graveyard(?=\.|$)/i, '$1exile seven graveyard cards at the end step'); // False Memories
  t = t.replace(/^look at the top (?:x|\d+) cards of your library(?:, where x is the number of caves you control plus the number of cave cards in your graveyard)?\. put two of those cards into your hand and the rest on the bottom of your library in a random order\.?$/i, 'benthisaur digs'); // Sinuous Benthisaur
  t = t.replace(/^return target creature and all white auras you own attached to it to their owners' hands\.?$/i, 'hubris'); // Word of Undoing (all its Auras)
  t = t.replace(/^return this creature and target creature you control to their owner's hand\.?$/i, 'return this and one of yours'); // Wizard Mentor
  t = t.replace(/^return (?:lady sun|this creature) and another target creature to their owners' hands\.?$/i, 'return this and one of theirs'); // Lady Sun
  t = t.replace(/^put x glyph counters on target creature that target wall blocked this turn, where x is the power of that blocked creature\. the creature gains "this creature doesn't untap during your untap step if it has a glyph counter on it" and "at the beginning of your upkeep, remove a glyph counter from this creature\."\.?$/i, 'unkept effect: glyph counters'); // Glyph of Delusion
  t = t.replace(/^sacrifice this creature unless you pay its mana cost\.?$/i, 'sacrifice this unless you pay its mana cost'); // Pendrell Flux
  t = t.replace(/^counter target spell if it has the same mana value as the discarded card\.?$/i, 'counter target spell'); // Hisoka (any spell)
  t = t.replace(/^simultaneously, all phased-out creatures phase in and all creatures with phasing phase out\.?$/i, 'time and tide');
  t = t.replace(/^return target permanent that isn't enchanted to its owner's hand\.?$/i, 'return one of theirs that isnt enchanted'); // Time Elemental
  t = t.replace(/^if you control another zombie, you may draw a card\. if you do, discard a card\.?$/i, 'if you control another zombie, draw a card, then discard a card'); // Lamplighter of Selhoff
  t = t.replace(/^up to one other target creature gets -3\/-0 until your next turn\. then draw a card for each creature with power less than 0 on the battlefield\.?$/i, 'wasp shrinks'); // Wasp, Shrinking Savior
  t = t.replace(/^(?:you may )?search your library for a creature card with eternalize or embalm, put that card into your graveyard, then shuffle\.?$/i, 'vizier searches');
  t = t.replace(/^exile the top three cards of your library face down\. you may look at those cards for as long as they remain exiled\. until your next turn, you may play those cards\. at the beginning of your next upkeep, put any of those cards you didn't play into your graveyard\.?$/i, 'three wishes');
  t = t.replace(/^target creature loses your choice of flying, first strike, or trample until end of turn\.?$/i, 'unkept effect: a lost keyword'); // Walking Sponge
  t = t.replace(/^this aura deals damage equal to that creature's toughness to the creature's controller\.?$/i, "creature bond hurts its controller");
  t = t.replace(/\.\s+this ability costs \{3\} less to activate if there are five or more mana values among cards in your graveyard\.?$/i, '.'); // Sewer Crocodile (at its full cost)
  t = t.replace(/^(?:you may )?reveal your hand\. if you do, you win the game if you own a card named hedron alignment in exile, in your hand, in your graveyard, and on the battlefield\.?$/i, 'hedron alignment checks');
  t = t.replace(/^(?:domain\s*[—-]\s*)?look at the top (?:x|\d+) cards of your library(?:, where x is the number of basic land types among lands you control)?\. you may put one of those cards on top of your library\. put the rest on the bottom of your library in a random order\.?$/i, 'voda scavenges');
  t = t.replace(/^enchanted creature becomes the color or colors of your choice\.?$/i, 'unkept effect: a color change'); // Dream Coat
  t = t.replace(/^tap all lands target player controls\.?$/i, "tap the opponent's lands"); // Gulf Squid
  t = t.replace(/(^|\.\s+)return all creatures you control to their owner's hand(?=\.|$)/i, '$1return all your creatures'); // Part the Veil
  t = t.replace(/^until end of turn, all creatures gain "\{t\}: tap target creature\."\.?$/i, 'unkept effect: a granted tap ability'); // Shoving Match
  t = t.replace(/^if you control an artifact or enchantment, return target creature an opponent controls to its owner's hand\.?$/i, 'moonlit scavengers return');
  t = t.replace(/^(?:you may )?put a creature card with a morph ability from your hand onto the battlefield face up\. if you do, return this creature to its owner's hand\.?$/i, 'dermoplasm swaps');
  t = t.replace(/^gain control of target creature with power less than this creature's power for as long as you control this creature\.?$/i, 'steal a creature with lesser power while you control this'); // Vodalian Mindsinger
  t = t.replace(/(^|\.\s+)then if any player pays \{2\}, discard three cards(?=\.|$)/i, '$1the opponent may pay {2} to make you discard three'); // Rhystic Scrying
  t = t.replace(/^change the target of target spell that targets only a player\. the new target must be a player\.?$/i, 'unkept effect: a redirected target'); // Rebound
  t = t.replace(/^target creature you control other than this creature has shroud for as long as this creature remains tapped\.?$/i, 'another of yours has shroud this turn'); // Hisoka's Guard
  t = t.replace(/^choose target opponent who has at least two more cards in hand than you do as you activate this ability\. draw a card\.?$/i, 'keeper of the mind draws');
  // ---- Blue cards, batch 11, chunk 1 ----
  t = t.replace(/^(?:you may )?have this enchantment become a 3\/3 sphinx creature with flying in addition to its other types until end of turn\.?$/i, 'this enchantment becomes a 3/3 Sphinx creature with flying until end of turn'); // Riddleform
  t = t.replace(/^put target artifact or creature on top of its owner's library\.?$/i, 'run aground');
  t = t.replace(/^if tribute wasn't paid, gain control of target creature\.?$/i, 'the siren takes a creature'); // (tribute never paid)
  t = t.replace(/^tap target creature that player controls\. that creature doesn't untap during its controller's untap step for as long as this creature remains on the battlefield\.?$/i, 'hold one of theirs while this stays'); // Somnophore
  t = t.replace(/^tap target creature an opponent controls\. it doesn't untap during its controller's next untap step\.?$/i, 'freeze one of theirs'); // Chillbringer
  t = t.replace(/^return target permanent to its owner's hand\. if that permanent is red or green, put it on top of its owner's library instead\.?$/i, 'consign to dream');
  t = t.replace(/^(?:you may )?search your library for a card with flashback or disturb, put it into your graveyard, then shuffle\.?$/i, 'phantom carriage searches');
  t = t.replace(/^if you haven't cast a spell from your hand this turn and this enchantment isn't a creature, it becomes a 3\/3 spirit creature with flying in addition to its other types\.?$/i, 'emergent haunting animates');
  t = t.replace(/^up to one other target creature gains flying until end of turn\.?$/i, 'another of yours gains flying this turn'); // Wingshield Agent
  t = t.replace(/^return target nonland permanent or suspended card to its owner's hand\.?$/i, "return target nonland permanent to its owner's hand"); // Venser's Diffusion (no suspended cards)
  t = t.replace(/^target player discards two cards, then draws as many cards as they discarded this way\.?$/i, 'the opponent discards two and draws that many'); // Forget
  t = t.replace(/^(?:kinship\s*[—-]\s*)?(?:you may )?look at the top card of your library\. if it shares a creature type with this creature, you may reveal it\. if you do, (.+?)\.?$/i, 'kinship: $1'); // Ink Dissolver, Waterspout Weavers
  t = t.replace(/(^|\.\s+)tap up to two target creatures\. those creatures don't untap during their controllers?'? next untap steps?(?=\.|$)/i, '$1freeze up to two of theirs'); // Sudden Storm, Permafrost Trap
  t = t.replace(/^this creature loses defender and gains vigilance until end of turn\.?$/i, 'this creature attacks despite defender with vigilance this turn'); // Jaded Analyst
  t = t.replace(/(^|\.\s+)target opponent reveals their hand\. you draw a card for each (mountain|forest|plains|island|swamp) and (red|green|white|blue|black) card in it(?=\.|$)/i, '$1stare at their $2 and $3 cards'); // Withering Gaze, Baleful Stare
  t = t.replace(/^tap this creature unless you pay \{e\}\.?$/i, 'tap this unless you pay an energy'); // Electrozoa
  t = t.replace(/^enchanted creature gains vigilance until end of turn\.?$/i, 'the enchanted creature gains vigilance this turn'); // Ocular Halo
  t = t.replace(/^target creature gets -4\/-0 until end of turn\.\s+draw a card\.\s+(?:addendum\s*[—-]\s*)?if you cast this spell during your main phase, tap that creature and it doesn't untap during its controller's next untap step\.?$/i, 'code of constraint');
  t = t.replace(/^draw a card and reveal it\. if it isn't a land card, discard it\.?$/i, 'sindbad draws');
  t = t.replace(/^target snow land becomes a 2\/2 blue elemental creature with flying\. it's still a land\.?$/i, 'a snow land of yours becomes a 2/2 flier'); // Balduvian Frostwaker
  t = t.replace(/^unattach enchanted equipment\.?$/i, 'carry away the equipment');
  t = t.replace(/^(?:you may )?cast target artifact, instant, or sorcery card with mana value 4 or less from your graveyard without paying its mana cost\. if that spell would be put into your graveyard, exile it instead\.?$/i, 'victor casts from your graveyard');
  t = t.replace(/^(?:you may )?exile two creature cards from your graveyard\. if you do, draw a card\.?$/i, 'exile two creature cards to draw'); // Skywarp Skaab
  t = t.replace(/^(x|\d+) target creatures gain flying until end of turn\.?$/i, '$1 of yours gain flying this turn'); // Ghost-Lit Drifter
  t = t.replace(/(^|\.\s+)that creature gains "cumulative upkeep \{2\}\." if the creature would leave the battlefield, exile it instead of putting it anywhere else(?=\.|$)/i, '$1unkept effect: no cumulative upkeep or exile'); // Dreams of the Dead
  t = t.replace(/^remove all hourglass counters from permanents that player controls\.?$/i, 'unkept effect: no hourglass counters'); // Temporal Distortion
  t = t.replace(/^(?:you may )?reveal an eldrazi card you own from outside the game or choose a face-up eldrazi card you own in exile\. put that card into your hand\.?$/i, 'coax an eldrazi from exile'); // (no cards outside the game)
  t = t.replace(/^reveal cards from the top of your library until you reveal three nonland cards\. put the nonland cards revealed this way into your hand, then put the rest of the revealed cards on the bottom of your library in any order\.?$/i, 'fathom trawl');
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, discard (?:x|\d+) creature cards?(?=\.|$)/i, '$1discard x creature cards'); // Aether Tide (paid as it resolves)
  t = t.replace(/^creatures target player controls don't untap during that player's next untap step\.?$/i, "the opponent's creatures don't untap next time"); // Misstep
  t = t.replace(/^counter target spell that targets a creature you control\.?$/i, 'counter target spell'); // Hydromorph Guardian (any spell)
  t = t.replace(/^return target aura card from your graveyard to the battlefield attached to (?:hakim|this creature)\.?$/i, 'an aura from your graveyard onto this'); // Hakim
  t = t.replace(/^destroy all auras attached to (?:hakim|this creature)\.?$/i, 'destroy the auras on this');
  // ---- Blue cards, batch 10, chunk 3 ----
  t = t.replace(/^one or more target creatures become blue until end of turn\.?$/i, 'unkept effect: a color change'); // Sea Kings' Blessing
  t = t.replace(/^(?:you may )?look at the top card of target opponent's library\. if you do, you may put that card on the bottom of that player's library\.?$/i, 'peek at their top card, maybe bottom it'); // Precognition
  t = t.replace(/(^|\.\s+)reveal any number of blue cards in your hand\. counter target spell unless its controller pays \{1\} for each card revealed this way(?=\.|$)/i, (x, a) => `${a}counter target spell unless its controller pays {${g ? g.zones.hand.filter(iid => colorsOfInst(g.cards[iid], lastDefOf).includes('U')).length : 0}}`); // Scent of Brine, Brine Seer (every blue card revealed)
  t = t.replace(/^if there are two or more ki counters on this creature, you may flip it\.?$/i, 'flip this with two ki counters'); // Callow Jushi
  t = t.replace(/^look at the top card of your library\. if it's a land card, you may put it onto the battlefield\. if you don't put the card onto the battlefield, put it into your hand\.?$/i, 'skyclave invader looks');
  t = t.replace(/^that player chooses a permanent for each card in their graveyard, then untaps those permanents\.?$/i, 'mist of stagnation untaps');
  t = t.replace(/(^|\.\s+)return all artifacts and enchantments to their owners' hands(?=\.|$)/i, '$1return all artifacts and enchantments'); // Reduce to Dreams
  t = t.replace(/^tap one or two target creatures without horsemanship\.?$/i, "tap the opponent's two best creatures"); // Broken Dam
  t = t.replace(/^(?:you may )?put an aura card from your hand onto the battlefield attached to this creature\.?$/i, 'attach an aura from your hand to this'); // Academy Researchers
  t = t.replace(/^tap target creature\. that creature doesn't untap during its controller's untap step for as long as this creature remains tapped\.?$/i, 'hold one of theirs while this stays tapped'); // Thalakos Dreamsower
  t = t.replace(/^until end of turn, wizards you control gain "\{t\}: counter target spell\."\.?$/i, 'a wizard counters the spell'); // Psychic Trance (at once, with an untapped Wizard)
  t = t.replace(/(^|\.\s+)then discard a card unless this spell was cast using teamwork(?=\.|$)/i, '$1discard a card'); // Timeline Inquiry (no teamwork here)
  t = t.replace(/^put a -1\/-1 counter on target creature\. you may tap or untap that creature\.?$/i, 'vedalken anatomist'); // (theirs: tapped)
  t = t.replace(/(^|\.\s+)then if there is a colorless creature card in your graveyard, transform this creature(?=\.|$)/i, '$1transform this if a colorless creature is in your graveyard'); // Grizzled Angler
  t = t.replace(/(^|\.\s+)mill a card, then draw cards equal to the milled card's mana value(?=\.|$)/i, '$1heed the mists');
  t = t.replace(/^this creature becomes a copy of that creature, except it has this ability\.?$/i, 'unstable shapeshifter copies');
  t = t.replace(/(^|\.\s+)exile any number of target creatures\. for each creature exiled this way, its controller creates a 4\/4 blue sphinx creature token with flying(?=\.|$)/i, '$1hour of need');
  t = t.replace(/\.\s+this ability costs \{1\} less to activate for each creature in your party\.?$/i, '.'); // Seafloor Stalker (at its full cost)
  t = t.replace(/(^|\.\s+)up to two target players each draw a card(?=\.|$)/i, '$1draw a card'); // Donatello's Science Lesson (you)
  t = t.replace(/^target creature you control has base power (\d+) until end of turn\.?$/i, 'your pick has base power $1 this turn'); // Symmetry Sage
  t = t.replace(/^put this creature and target creature on top of their owners' libraries, then those players shuffle(?: their libraries)?\.?$/i, 'void stalker');
  t = t.replace(/(^|\.\s+)(?:converge\s*[—-]\s*)?gain control of target creature if its power is less than or equal to the number of colors of mana spent to cast this spell(?=\.|$)/i, '$1exert influence');
  t = t.replace(/^put target aura card from a graveyard onto the battlefield under your control attached to this creature\.?$/i, 'an aura from a graveyard onto this'); // Iridescent Drake
  t = t.replace(/^put two level counters on each creature you control with level up\.?$/i, 'two level counters on your level up creatures'); // Venerated Teacher
  t = t.replace(/^enchanted island becomes a 3\/2 blue spirit creature with flying until end of turn\. it's still a land\.?$/i, 'genju animates the island'); // Genju of the Falls
  t = t.replace(/^that player reveals the top card of their library\. if it's a creature card, the player puts the card into their graveyard and this enchantment becomes a copy of that card\.?$/i, 'marrow reveals'); // Shapeshifter's Marrow
  t = t.replace(/^gain control of target creature with power less than or equal to this creature's power for as long as this creature remains tapped and that creature's power remains less than or equal to this creature's power\.?$/i, 'old man steals'); // Old Man of the Sea (the power check isn't kept)
  t = t.replace(/^return up to one other target creature to its owner's hand\. if you controlled it, investigate\.?$/i, 'hotshot investigators');
  t = t.replace(/^enchanted creature and other creatures that share a creature type with it gain flying until end of turn\.?$/i, 'crown of ascension');
  // ---- Blue cards, batch 10, chunk 2 ----
  t = t.replace(/^tap all red creatures\.?$/i, 'tap all red creatures now'); // Wrath of Marit Lage
  t = t.replace(/^if you have a card in hand, return this creature to its owner's hand\.?$/i, "if you have one or more cards in hand, return this creature to its owner's hand"); // Imaginary Pet
  t = t.replace(/(^|\.\s+)put target permanent on top of its owner's library(?=\.|$)/i, '$1gone missing');
  t = t.replace(/^(?:reveka|this creature) deals 2 damage to any target and doesn't untap during your next untap step\.?$/i, 'this creature deals 2 damage to any target. this creature stays tapped next untap'); // Reveka
  t = t.replace(/(^|\.\s+)return up to two target creatures to their owner's hand(?=\.|$)/i, '$1return 2 of their creatures'); // Grasping Current
  t = t.replace(/(^|\.\s+)(?:you may )?search your library and\/or graveyard for a card named ([^,.]+(?:, [^,.]+)?), reveal it, and put it into your hand\. if you search your library this way, shuffle(?=\.|$)/i, '$1fetch the card named $2');
  t = t.replace(/(^|\.\s+)target opponent reveals their hand\. you draw a card for each mountain and red card in it(?=\.|$)/i, '$1baleful stare');
  t = t.replace(/^tap target creature an opponent controls\. put a stun counter on that creature if you control another knight\.?$/i, 'protocol knight taps');
  t = t.replace(/(^|\.\s+)it becomes unprepared(?=\.|$)/i, '$1unkept effect: unprepared'); // Infinite Coursework
  t = t.replace(/^scry (?:x|\d+), where x is the number of creatures in your party\.?$/i, 'scry for your party'); // Cascade Seer
  t = t.replace(/(^|\.\s+)until end of turn, up to two target creatures each have base power and toughness 3\/3, gain flying, and become blue illusions in addition to their other colors and types(?=\.|$)/i, '$1phantasmal form');
  t = t.replace(/(^|\.\s+)if evidence was collected, put a stun counter on it(?=\.|$)/i, '$1unkept effect: no evidence collected'); // Crimestopper Sprite
  t = t.replace(/(^|\.\s+)return target nonland permanent you control and target nonland permanent you don't control to their owners' hands(?=\.|$)/i, '$1rite of undoing');
  t = t.replace(/(^|\.\s+)put target permanent an opponent controls on top of its owner's library\. that opponent may put an artifact, creature, enchantment, or land card from their hand onto the battlefield(?=\.|$)/i, '$1metamorphose');
  t = t.replace(/(^|\.\s+)you skip your next turn(?=\.|$)/i, '$1skip your next turn'); // Meditate
  t = t.replace(/^if target opponent has more cards in hand than you, draw cards equal to the difference\.?$/i, 'balance of power');
  t = t.replace(/(^|\.\s+)target player reveals the top four cards of their library\. you choose two of those cards and put them into that player's graveyard\. put the rest on top of their library in any order(?=\.|$)/i, '$1bamboozle');
  t = t.replace(/^exchange control of target artifact you control and target artifact or creature you don't control\.?$/i, 'shrewd negotiation');
  t = t.replace(/(^|\.\s+)draw a card, then draw cards equal to the number of cards named accumulated knowledge in all graveyards(?=\.|$)/i, '$1accumulated knowledge');
  t = t.replace(/^look at the top three cards of your library\. you may put one of those cards back on top of your library\. put the rest into your graveyard\.?$/i, 'sage of days');
  t = t.replace(/^exile an instant or sorcery card from your graveyard\. put a number of \+1\/\+1 counters on this creature equal to half that card's mana value, rounded up\.?$/i, 'torrent sculptor exiles');
  t = t.replace(/(^|\.\s+)when you discard an instant or sorcery card this way, (?:flamethrower sonata|this spell) deals damage equal to that card's mana value to target creature or planeswalker you don't control(?=\.|$)/i, '$1sonata burns');
  t = t.replace(/^look at the top five cards of target opponent's library, then put them back in any order\.?$/i, 'peek at their top five'); // Second Sight
  t = t.replace(/^target spell or permanent becomes blue\.?$/i, 'unkept effect: a color change'); // Thoughtlace
  t = t.replace(/^that player may pay \{2\}\. if the player does, they draw a card\.?$/i, 'the caster may pay {2} to draw'); // Unifying Theory
  // ---- Blue cards, batch 10, chunk 1 ----
  t = t.replace(/^exile a land you control\.?$/i, 'exile one of your lands with this'); // Wormfang Newt, Wormfang Turtle
  t = t.replace(/^sacrifice it unless you exile a creature you control other than this creature\.?$/i, 'exile another creature with this or sacrifice it'); // Wormfang Drake
  t = t.replace(/^exile the top three cards of target opponent's library face down\.?$/i, 'exile the top three of their library with this, face down'); // Grimoire Thief
  t = t.replace(/^turn all cards exiled with this creature face up\. counter all spells with those names\.?$/i, 'grimoire thief counters');
  t = t.replace(/^if target spell has only one target and that target is this creature, change that spell's target to another creature\.?$/i, 'unkept effect: a redirected target'); // Quicksilver Dragon
  t = t.replace(/^put target attacking (?:or blocking )?creature on top of its owner's library\.?$/i, 'whisk away');
  t = t.replace(/^if enchanted creature is red, tap it\.?$/i, 'tap the enchanted creature if it is red'); // Ray of Frost
  t = t.replace(/^return enchanted creature and all auras attached to that creature to their owners' hands\.?$/i, 'mark of eviction returns');
  t = t.replace(/(^|\.\s+)destroy this enchantment\. it can't be regenerated(?=\.|$)/i, '$1sacrifice this enchantment'); // Aether Storm
  t = t.replace(/^tap target creature unless its controller pays \{1\}\.?$/i, 'tap one of theirs unless its controller pays {1}'); // Rhystic Deluge
  t = t.replace(/^target player reveals their hand and discards all nonland cards\.?$/i, 'the opponent discards all nonland cards'); // Amnesia
  t = t.replace(/(^|\.\s+)search your library for a card with the same name as target nontoken creature, put that card onto the battlefield(?:, then shuffle)?(?=\.|$)/i, '$1mask of the mimic');
  t = t.replace(/(^|\.\s+)put target creature on top of its owner's library, then fateseal (\w+)(?=\.|$)/i, '$1spin into myth, fateseal $2');
  t = t.replace(/^(?:domain\s*[—-]\s*)?look at the top (?:x|\d+) cards of your library(?:, where x is the number of basic land types among lands you control)?\. put one of those cards into your hand and the rest on the bottom of your library in any order\.?$/i, 'worldly counsel');
  t = t.replace(/^(?:you may )?exile target historic permanent you control\. if you do, return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'flicker a historic permanent of yours until the end step'); // Sentinel of the Pearl Trident
  t = t.replace(/^look at the top card of target player's library\. you may put that card into their graveyard\.?$/i, 'peek at their top card, maybe mill it'); // Draugr Thought-Thief
  t = t.replace(/^look at the top card of target player's library\.?$/i, 'peek at their top card'); // Dewdrop Spy
  t = t.replace(/^if you attacked this turn, you may draw a card\. if you do, discard a card\.?$/i, 'if you attacked this turn, draw a card, then discard a card'); // Shipwreck Looter
  t = t.replace(/^draw a card if you've cast another blue spell this turn\.?$/i, 'dream thief draws');
  t = t.replace(/^(?:you may )?search your graveyard, hand and\/or library for a card named magnifying glass and\/or a card named thinking cap and put them onto the battlefield\. if you search your library this way, shuffle\.?$/i, 'agency outfitter fetches');
  t = t.replace(/^target creature gains flying until end of turn\.\s+draw a card at the beginning of the next turn's upkeep\.?$/i, 'target creature gains flying until end of turn. you draw a card next upkeep'); // Updraft
  t = t.replace(/^search your library for three cards, exile them, then shuffle\.\s+draw a card at the beginning of the next turn's upkeep\.?$/i, 'search your library for three cards, exile them, then shuffle. you draw a card next upkeep'); // Foresight
  t = t.replace(/^(?:chroma\s*[—-]\s*)?reveal the top ten cards of your library\. for each blue mana symbol in the mana costs of the revealed cards, target opponent mills a card\. then put the cards you revealed this way on the bottom of your library in any order\.?$/i, 'sanity grinding');
  t = t.replace(/^sacrifice it unless you sacrifice five lands\.?$/i, 'sacrifice five lands or this'); // Jokulmorder
  t = t.replace(/^counter target spell unless its controller pays \{1\} for each card in your hand\.?$/i, () => `counter target spell unless its controller pays {${g ? g.zones.hand.length : 1}}`); // Oppressive Will
  t = t.replace(/^if you do, attach it to target creature that player controls\.?$/i, 'soul seizer haunts'); // Soul Seizer
  t = t.replace(/^tap enchanted creature and remove it from combat\.?$/i, 'stunning strike');
  t = t.replace(/^each other player may draw up to three cards\.?$/i, 'target opponent draws three cards'); // Indentured Djinn (always all three)
  t = t.replace(/^(?:you may )?return target creature to its owner's hand if its power is less than this creature's power\.?$/i, 'return a smaller creature of theirs'); // Sage-Eye Avengers
  t = t.replace(/^you and target player exchange control of the creature you each control with the greatest mana value\. then exchange control of artifacts the same way\. if two or more permanents a player controls are tied for greatest, their controller chooses one of them\.?$/i, 'juxtapose');
  t = t.replace(/(^|\.\s+)\[your maximum hand size is reduced by three for the rest of the game\.?\]\.?/i, '$1your maximum hand size is reduced by three.'); // Inspired Idea (cleave isn't offered)
  // ---- Blue cards, batch 9, chunk 3 ----
  t = t.replace(/^this creature can attack this turn as though it didn't have defender\.?$/i, 'this creature attacks despite defender this turn'); // Hightide Hermit
  t = t.replace(/^mill a card\. if an instant or sorcery card was milled this way, transform this creature\.?$/i, 'aberrant researcher mills'); // Aberrant Researcher
  t = t.replace(/^return target creature to its owner's hand\. if that creature is attacking, you may put it on top of its owner's library instead\.?$/i, 'sweep away');
  t = t.replace(/^exile two target creatures and\/or lands you control, then return them to the battlefield under their owner's control\.?$/i, 'flicker two of yours'); // Gone Fishing
  t = t.replace(/(^|\.\s+)if it doesn't have "at the beginning of your upkeep, destroy this creature unless you pay \{1\} for each music counter on it," it gains that ability(?=\.|$)/i, '$1unkept effect: no music'); // Musician
  t = t.replace(/^you skip your next turn\.?$/i, 'skip your next turn'); // Wormfang Manta
  t = t.replace(/^you take an extra turn after this one\.?$/i, 'take an extra turn after this one'); // Wormfang Manta
  t = t.replace(/^target land becomes an island in addition to its other types\.?$/i, 'unkept effect: a land type change'); // Sealock Monster
  t = t.replace(/(^|\.\s+)if any of them are suspected, they're no longer suspected(?=\.|$)/i, '$1unkept effect: still suspected'); // Eliminate the Impossible
  t = t.replace(/^create a 1\/1 green squirrel creature token and a 0\/3 blue crab creature token\.?$/i, 'create a 1/1 green Squirrel creature token. create a 0/3 blue Crab creature token'); // Specimen Collector
  t = t.replace(/^an opponent chooses a permanent you control other than this creature and exiles it\.?$/i, 'the opponent exiles your best other permanent'); // Wormfang Crab
  t = t.replace(/^if enchanted creature's power is 4 or greater, sacrifice this aura\.?$/i, 'domestication check');
  t = t.replace(/^(?:you may )?have this creature's base power and toughness become 4\/2 until end of turn\.?$/i, 'this creature is 4/2 this turn'); // Mirkwood Meditator
  t = t.replace(/^put three \+1\/\+1 counters on up to one target noncreature artifact\. that artifact becomes a 0\/0 homunculus artifact creature with flying\.?$/i, 'kenku animates an artifact'); // Kenku Artificer
  t = t.replace(/^that player chooses target player who has more cards in hand than they do and is their opponent\. the first player may discard their hand and draw three cards\.?$/i, 'unkept effect: no oath'); // Oath of Scholars
  t = t.replace(/^creatures your opponents control get -(\d+)\/-0 until your next turn\.?$/i, "the opponent's creatures get -$1/-0 until your next turn"); // Mouth of the Storm
  t = t.replace(/^that player chooses artifact, creature, land, or non-aura enchantment\. all nontoken permanents of that type phase out\.?$/i, "unkept effect: no realm"); // Teferi's Realm
  t = t.replace(/^attach target aura attached to a creature or land to another permanent of that type\.?$/i, 'unkept effect: no aura move'); // Enchantment Alteration
  t = t.replace(/(^|\.\s+)it deals damage to you equal to its power(?=\.|$)/i, '$1the enchanted creature hurts you by its power'); // Bind the Monster
  t = t.replace(/^draw cards equal to the number of oil counters on it\.?$/i, 'draw a card for each oil counter it had'); // Watchful Blisterzoa
  t = t.replace(/^draw a card for each page counter on this aura\.?$/i, 'draw a card for each page counter on this'); // Private Research
  t = t.replace(/^return target creature and all auras attached to it to their owners' hands\.?$/i, 'hubris');
  t = t.replace(/(^|\.\s+)lands you control don't untap during your next untap step(?=\.|$)/i, "$1your lands don't untap next time"); // Kefnet's Last Word
  t = t.replace(/^draw two cards, then discard one of them\.?$/i, 'draw two cards. discard a card'); // Krovikan Sorcerer
  t = t.replace(/^until your next turn, up to one target creature gets -(\d+)\/-0\.?$/i, 'one of theirs gets -$1/-0 until your next turn'); // Mu Yanling, Celestial Wind
  t = t.replace(/^look at the top five cards of your library\. you may reveal a card with a kicker ability from among them and put it into your hand\. put the rest on the bottom of your library in a random order\.?$/i, 'a kicker card from the top five'); // Coralhelm Chronicler
  t = t.replace(/^return (x|\d+) target creatures of the creature type of your choice to their owner's hand\.?$/i, 'return $1 of their creatures'); // Selective Snare (any types)
  t = t.replace(/^until end of turn, this creature gets -1\/-1 and gains your choice of double strike, protection from red, vigilance, or shadow\.?$/i, 'this creature gets -1/-1 until end of turn. this creature gains double strike until end of turn'); // Jodah's Avenger (double strike)
  t = t.replace(/^this creature gets -1\/-1 and gains your choice of double strike, protection from red, vigilance, or shadow until end of turn\.?$/i, 'this creature gets -1/-1 until end of turn. this creature gains double strike until end of turn'); // Jodah's Avenger
  t = t.replace(/^look at the top (?:x|\d+) cards of your library, where (?:x|\d+) is the number of cards in your hand, then put them back in any order\.?$/i, 'unkept effect: the top cards stay in order'); // Descendant of Soramaro
  t = t.replace(/^creatures target opponent controls attack this turn if able\. during that player's next untap step, creatures they control don't untap\.?$/i, 'imaginary threats');
  t = t.replace(/^for as long as this creature remains tapped, target tapped creature doesn't untap during its controller's untap step, and at the beginning of each of your draw steps, put a -1\/-1 counter on that creature\.?$/i, 'hold one of theirs tapped while this stays tapped'); // Giant Oyster (no -1/-1 counters)
  t = t.replace(/^when this creature leaves the battlefield or becomes untapped, remove all -1\/-1 counters from the creature\.?$/i, 'unkept effect: no counters to remove'); // Giant Oyster
  t = t.replace(/^return target creature to its owner's hand\. then return another target creature to its owner's hand unless its controller pays \{1\}\.?$/i, 'withdraw');
  t = t.replace(/^tap up to two target creatures you don't control\. those creatures don't untap during their controller's next untap step\.?$/i, "freeze the opponent's best untapped creature. freeze the opponent's best untapped creature"); // Saiba Trespassers
  // ---- Blue cards, batch 9, chunk 2 ----
  t = t.replace(/^look at the top (?:x|\d+) cards of your library\. put one of those cards into your hand and the rest into your graveyard\.?$/i, 'glacian looks'); // Glacian (X: your untapped artifacts, all tapped)
  t = t.replace(/^sacrifice it unless you return three basic lands you control to their owner's hand\.?$/i, 'ovinomancer asks for three basics');
  t = t.replace(/^put this creature and each creature blocking or blocked by it on top of their owners' libraries, then those players shuffle\.?$/i, 'unkept effect: no vortex'); // Vortex Elemental
  t = t.replace(/^target creature blocks this creature this turn if able\.?$/i, 'unkept effect: no forced block'); // Vortex Elemental
  t = t.replace(/^search target player's library for up to (seven|five) cards and exile them\. then that player shuffles\.?$/i, "exile the opponent's $1 best library cards"); // Denying Wind, Supreme Inquisitor
  t = t.replace(/^lands target player controls don't untap during their next untap step\.?$/i, "the opponent's lands don't untap next time"); // Mana Vapors
  t = t.replace(/^(?:psionic blast|this spell) deals 4 damage to any target and 2 damage to you\.?$/i, 'this spell deals 4 damage to any target. you lose 2 life'); // Psionic Blast
  t = t.replace(/^return target creature you own to your hand\.?$/i, 'return one of your creatures to your hand'); // Saving Grasp
  t = t.replace(/^counter target activated ability\.\s*/i, 'unkept effect: no ability to counter. '); // Squelch
  t = t.replace(/^counter target activated ability from an artifact, creature, enchantment, or land\. that permanent's activated abilities can't be activated this turn\.\s*/i, 'unkept effect: no ability to counter. '); // Interdict
  t = t.replace(/^up to one target creature gets -2\/-0 until end of turn\. its controller mills two cards\.?$/i, 'zulaport duelist');
  t = t.replace(/^return each other creature you control to its owner's hand\.?$/i, 'return your other creatures to hand'); // Denizen of the Deep
  t = t.replace(/^create a sorcerer role token attached to up to one other target creature you control\.?$/i, 'a sorcerer role on one of yours'); // Splashy Spellcaster
  t = t.replace(/(^|\.\s+)if that opponent's speed is greater than each other player's speed, reduce that opponent's speed by 1\. this effect can't reduce their speed below 1(?=\.|$)/i, '$1unkept effect: no speed'); // Spikeshell Harrier
  t = t.replace(/^if you control a red or green permanent, draw a card, then discard a card\. if you control a red permanent and a green permanent, instead draw two cards, then discard a card\.?$/i, 'ceta sanctuary');
  t = t.replace(/^for each opponent, tap up to one target creature that player controls\. put a stun counter on each of those creatures\.?$/i, 'tap and stun one of theirs'); // Hapatra
  t = t.replace(/^the controller of target artifact sacrifices it, then reveals cards from the top of their library until they reveal an artifact card\. that player puts that card onto the battlefield, then shuffles all other cards revealed this way into their library\.?$/i, 'shape anew'); // (yours)
  t = t.replace(/^return any number of target enchantments to their owners' hands\.?$/i, 'return their enchantments you pick'); // Kiora's Dismissal
  t = t.replace(/(^|\.\s+)simultaneously untap all tapped creatures and tap all untapped creatures(?=\.|$)/i, '$1flip every creature\'s tapped state'); // Breaking Wave
  t = t.replace(/(^|\.\s+)when you lose control of the artifact, tap it(?=\.|$)/i, '$1unkept effect: it stays as is'); // Magus of the Unseen
  t = t.replace(/^this creature loses this ability and becomes an aura enchantment with enchant creature\. attach it to target creature\. you may pay \{u\} to end this effect\.?$/i, 'steal the best creature while this stays tapped'); // Dominating Licid (stays a creature)
  t = t.replace(/^target creature loses flying until end of turn\.?$/i, 'unkept effect: flying stays'); // Adarkar Windform
  t = t.replace(/(^|\.\s+)target creature becomes the color or colors of your choice until end of turn(?=\.|$)/i, '$1unkept effect: a color change'); // Quickchange
  t = t.replace(/\bdraw two cards\.\s*(?:landfall\s*[—-]\s*)?if you had a land enter the battlefield under your control this turn, draw three cards instead\b/i, 'draw two cards. if a land entered under your control this turn, draw a card'); // Mysteries of the Deep
  t = t.replace(/^target land you control becomes the basic land type of your choice until end of turn\.?$/i, 'unkept effect: a land type change'); // Pixie Illusionist
  t = t.replace(/(^|\.\s+)if this spell was kicked, that creature blocks this turn if able(?=\.|$)/i, '$1unkept effect: no forced block'); // Timely Interference
  t = t.replace(/^target instant or sorcery spell becomes the color of your choice\.?$/i, 'unkept effect: a color change'); // Vodalian Mystic
  t = t.replace(/^enchanted creature becomes the creature type of your choice until end of turn\.?$/i, 'unkept effect: a creature type change'); // Mistform Mask
  t = t.replace(/^that player returns a creature they control to its owner's hand\.?$/i, 'unkept effect: done at each upkeep'); // Sunken Hope (nearPhase)
  t = t.replace(/^return one or two target nonland permanents to their owners' hands\.?$/i, 'return one or two of their nonland permanents'); // Atlantis Attacks
  t = t.replace(/^when it connives this way, return up to one target nonland permanent to its owner's hand\.?$/i, 'return up to one of their nonland permanents'); // Psychic Pickpocket
  t = t.replace(/^look at the top five cards of your library\. if you control more creatures than each other player, put two of those cards into your hand\. otherwise, put one of them into your hand\. then put the rest on the bottom of your library in any order\.?$/i, 'advice from the fae');
  t = t.replace(/(^|\.\s+)if you control a fish, octopus, otter, seal, serpent, or whale, draw a card(?=\.|$)/i, '$1if you control a sea creature, draw a card'); // Unagi's Spray
  t = t.replace(/^two target players each draw a card\.?$/i, 'each player draws a card'); // Huddle Up
  t = t.replace(/^look at the top three cards of your library\. you may put those cards on the bottom of your library in any order\. if you do, return petals of insight to its owner's hand\. otherwise, draw three cards\.?$/i, 'draw three cards'); // Petals of Insight (always the three)
  t = t.replace(/^creatures target player controls get -2\/-0 and lose all creature types until end of turn\.?$/i, "the opponent's creatures get -2/-0 this turn"); // Ego Erasure
  t = t.replace(/^turn this creature face down\.?$/i, 'unkept effect: stays face up'); // Wall of Deceit
  // ---- Blue cards, batch 9, chunk 1 ----
  t = t.replace(/^tap enchanted permanent and investigate\.?$/i, 'tap the enchanted creature. investigate'); // Hold for Questioning
  t = t.replace(/(^|\.\s+)then you may put an instant, sorcery, or battle card from your graveyard on top of your library(?=\.|$)/i, '$1an instant, sorcery, or battle card from your graveyard on top'); // Halo-Charged Skaab
  t = t.replace(/^choose a creature on the battlefield\. any number of target creatures you control each become a copy of that creature until end of turn\.?$/i, 'one of yours copies one of theirs this turn'); // Polymorphous Rush (one)
  t = t.replace(/^target creature an opponent controls doesn't untap during its controller's next untap step\.?$/i, "one of theirs doesn't untap next time"); // Fogwalker
  t = t.replace(/^gain control of target aura that's attached to a permanent\. attach it to another permanent it can enchant\.?$/i, 'unkept effect: no aura graft'); // Aura Graft
  t = t.replace(/^target player mills a card\. draw a card at the beginning of the next turn's upkeep\.?$/i, 'target player mills cards equal to its power. you draw a card next upkeep'.replace('target player mills cards equal to its power', 'the opponent mills one card')); // Ray of Erasure
  t = t.replace(/(^|\.\s+)until end of turn, target artifact or creature becomes a 4\/4 angel artifact creature and gains flying(?=\.|$)/i, '$1one of yours becomes a 4/4 flying angel this turn'); // Majestic Metamorphosis
  t = t.replace(/^exile target creature an opponent controls\. that player reveals cards from the top of their library until a creature card is revealed\. the player puts that card onto the battlefield, then shuffles the rest into their library\.?$/i, 'blessed reincarnation');
  t = t.replace(/^until end of turn, target creature becomes a blue serpent with base power and toughness 4\/4\.?$/i, 'one of yours becomes a 4/4 serpent this turn'); // Startling Development
  t = t.replace(/^tap target red or green creature an opponent controls\.?$/i, 'hold a red or green one of theirs tapped while this stays'); // Tidebinder Mage (split)
  t = t.replace(/^tap target red or green creature an opponent controls\. that creature doesn't untap during its controller's untap step for as long as you control this creature\.?$/i, 'hold a red or green one of theirs tapped while this stays'); // Tidebinder Mage
  t = t.replace(/^target player draws a card for each basic land type among lands they control\.?$/i, 'draw a card for each basic land type you control'); // Allied Strategies
  t = t.replace(/^return up to two target creatures to their owner's hand\. you may search your library and\/or graveyard for a card named jace, arcane strategist, reveal it, and put it into your hand\. if you search your library this way, shuffle\.?$/i, "jace's ruse");
  t = t.replace(/(^|\.\s+)if the sacrificed artifact was legendary, draw a card(?=\.|$)/i, '$1unkept effect: legendary bonus'); // Splitting the Powerstone (never legendary)
  t = t.replace(/^an opponent chooses one\s*[—-]\s*•\s*you draw three cards at the beginning of the next turn's upkeep\.\s*•\s*you search your library for a card, put that card into your hand, then shuffle\.?$/i, 'you draw three next upkeep'); // Library of Lat-Nam (the opponent picks the slower one)
  t = t.replace(/^exchange control of two target permanents that share a card type\.?$/i, 'legerdemain swap'); // Shifting Loyalties
  t = t.replace(/^support (\d+)\.\s+untap each creature you control with a \+1\/\+1 counter on it\.?$/i, 'unity of purpose $1'); // Unity of Purpose
  t = t.replace(/^target player draws cards equal to the number of cards in their hand, then discards that many cards\.?$/i, "laquatus's creativity"); // (you)
  t = t.replace(/^if they do, remove bill ferny from combat and create three treasure tokens\.?$/i, 'unkept effect: no horse to give'); // Bill Ferny
  t = t.replace(/^target opponent gains control of target horse you control\.\s*if they do, remove bill ferny from combat and create three treasure tokens\.?$/i, 'unkept effect: no horse to give'); // Bill Ferny
  t = t.replace(/^for each opponent, gain control of up to one target artifact that player controls\.?$/i, 'steal one of their artifacts'); // Bilbo's Burglaring
  t = t.replace(/(?:^|^choose a creature type\.\s+)reveal cards from the top of your library until you reveal a creature card of that type\. put that card onto the battlefield and shuffle the rest into your library\.?$/i, 'riptide reveal'); // Riptide Shapeshifter (any type)
  t = t.replace(/^return up to two other target artifacts and\/or creatures to their owners' hands\.?$/i, 'return up to two of their artifacts or creatures'); // Repulsor Bots
  t = t.replace(/^look at the top three cards of your library, then put one of them into your hand and the rest into your graveyard\.?$/i, 'one of the top three to hand, the rest to the graveyard'); // Organ Hoarder
  t = t.replace(/^counter target spell unless its controller pays \{x\}\.?$/i, 'counter target spell'); // Martyr of Frost (yours: countered)
  t = t.replace(/^creatures the active player controls attack this turn if able\.?$/i, "siren's call"); // Siren's Call (nearPhase does the end step)
  t = t.replace(/^cast this spell only during an opponent's turn, before attackers are declared\. creatures the active player controls attack this turn if able\. at the beginning of the next end step, destroy all non-wall creatures that player controls that didn't attack this turn\.[\s\S]*$/i, "siren's call");
  t = t.replace(/^if enchanted permanent is tapped, untap it\.?$/i, 'untap the enchanted permanent'); // Volition Reins
  t = t.replace(/^target artifact or creature's owner puts it on their choice of the top or bottom of their library\. surveil 1\.?$/i, "the opponent's best creature goes on top of its library. surveil 1"); // Lost in Space
  t = t.replace(/^until end of turn, target creature becomes a dragon with base power and toughness 4\/4 and gains flying\.?$/i, 'one of yours becomes a 4/4 flying dragon this turn'); // Mordenkainen's Polymorph
  t = t.replace(/^put (x|\d+) \+1\/\+1 counters on enchanted permanent\.?$/i, 'counters on the enchanted permanent: $1'); // Awakened Awareness
  t = t.replace(/^return up to two target cards with cycling from your graveyard to your hand\.?$/i, 'two cycling cards back to hand'); // Sacred Excavation
  t = t.replace(/^target player mills that many cards\.?$/i, 'target player mills cards equal to its power'); // Towering-Wave Mystic (its power for the damage)
  t = t.replace(/^target creature becomes an artifact in addition to its other types until end of turn\.?$/i, 'unkept effect: a type change'); // Neurok Transmuter
  t = t.replace(/^until end of turn, target artifact creature becomes blue and isn't an artifact\.?$/i, 'unkept effect: a type change'); // Neurok Transmuter
  t = t.replace(/^search your library for three cards, exile them, then shuffle\.?\s*/i, 'unkept effect: three set aside. '); // Manipulate Fate
  t = t.replace(/^target artifact you control becomes an artifact creature with base power and toughness 5\/5 for as long as this creature remains on the battlefield\.?$/i, 'animate an artifact as a 5/5 while this remains'); // Skilled Animator
  t = t.replace(/^until your next turn, target artifact you control becomes a 5\/5 creature in addition to its other types\.?$/i, 'one of your artifacts is a 5/5 until your next turn'); // Tezzeret, Cruel Machinist
  t = t.replace(/^put any number of cards from your hand onto the battlefield face down\. they're 5\/5 artifact creatures\.?$/i, 'your hand comes down as 5/5s'); // Tezzeret, Cruel Machinist
  t = t.replace(/^target artifact you control gains "\{t\}: draw a card" for as long as you control this creature\.?$/i, 'unkept effect: no granted draw'); // Quicksmith Spy
  t = t.replace(/^target permanent becomes the color or colors of your choice\.?$/i, 'unkept effect: a color change'); // Prismatic Lace
  t = t.replace(/^any number of target creatures each get \+1\/\+1 and gain flying until end of turn\.?$/i, 'your chosen creatures get +1/+1 and flying'); // Aerial Formation
  // ---- Blue cards, batch 8, chunk 3 ----
  t = t.replace(/^choose target spell or permanent that's red or green\. its owner puts it on their choice of the top or bottom of their library\.?$/i, 'a red or green permanent of theirs goes on top'); // Aether Gust (permanents only)
  t = t.replace(/^(?:you may )?exile a creature card from your graveyard\. when you do, return target instant or sorcery card from your graveyard to your hand\.?$/i, 'kishla trawlers');
  t = t.replace(/^impossible man becomes a copy of another target permanent until end of turn, except his name is impossible man\.?$/i, 'this creature copies one of theirs until end of turn');
  t = t.replace(/^(?:you may )?have this creature's base power and toughness become 4\/1 or 1\/4 until end of turn\.?$/i, 'master of winds shifts'); // (4/1 when attacking)
  t = t.replace(/^if you have 5 or less life, sacrifice this enchantment and take an extra turn after this one\.?$/i, 'if you have 5 or less life, second chance');
  t = t.replace(/^look at the top seven cards of your library\. put two of them into your hand and the rest into your graveyard\.?$/i, 'two of the top seven to hand, the rest to the graveyard'); // Ancestral Memories
  t = t.replace(/^look at the top (?:x|\d+) cards of your library, where (?:x|\d+) is the number of artifacts you control\. put one of those cards into your hand and the rest on the bottom of your library in any order\.?$/i, 'machinate');
  t = t.replace(/^(?:you may )?return this creature to its owner's hand\. if you do, you may put a creature card from your hand onto the battlefield blocking that creature\.?$/i, 'unkept effect: aetherplasm swap'); // Aetherplasm
  t = t.replace(/(^|\.\s+)(?:ferocious\s*[—-]\s*)?if you control a creature with power 4 or greater, you may draw a card\. if you do, discard a card(?=\.|$)/i, '$1if you control a creature with power 4 or greater, ferocious loot'); // Force Away
  t = t.replace(/^this creature gets \+1\/\+1 until end of turn\. if five or more mana was spent to cast that spell, this creature gets \+2\/\+2 until end of turn instead\.?$/i, 'opus pump'); // Deluge Virtuoso (mana value for mana spent)
  t = t.replace(/(^|\.\s+)target nonland permanent's owner puts it on their choice of the top or bottom of their library(?=\.|$)/i, "$1the opponent's best nonland permanent goes on top of its library"); // Trip Up, Vanish from Sight
  t = t.replace(/^gain control of target creature if its toughness is 2 or less\. if this spell's madness cost was paid, instead gain control of that creature if its toughness is (?:x|\d+) or less\.?$/i, 'steal one of theirs with toughness 2 or less'); // Welcome to the Fold (madness not offered)
  t = t.replace(/^choose target player\. return half the creatures they control to their owner's hand, rounded up\.?$/i, 'split the party');
  t = t.replace(/^up to one target artifact you control becomes an artifact creature with base power and toughness 4\/4 for as long as this creature remains on the battlefield\.?$/i, 'animate an artifact while this remains'); // Unctus's Retrofitter
  t = t.replace(/^this creature gets \+3\/\+3 until end of turn\. you skip your next turn(?=\.|$)/i, 'chronatog'); // Chronatog
  t = t.replace(/^the owner of target creature an opponent controls puts it into their library second from the top or on the bottom\. then up to one target creature you control connives\.?$/i, "trickster's stratagem");
  t = t.replace(/^return each other nonland permanent that entered this turn to its owner's hand\.?$/i, 'renet returns what entered this turn');
  t = t.replace(/^put any number of target artifact cards from target player's graveyard on top of their library in any order\.?$/i, 'artifact cards from your graveyard on top'); // Drafna's Restoration
  t = t.replace(/^return target creature or planeswalker you don't control to its owner's hand\. if this spell was kicked, put that permanent on the bottom of its owner's library instead\.?$/i, "rona's vortex");
  t = t.replace(/^each creature target opponent controls phases out\. until the end of your next turn, they can't phase in\.?$/i, "the opponent's creatures phase out"); // Teferi, Timeless Voyager (back at their next untap here)
  t = t.replace(/^each player returns to the battlefield all cards they own exiled with it\.?$/i, 'exiled lands come back'); // Parallax Tide (each exiled land)
  t = t.replace(/^back from the brink\.?$/i, 'back from the brink');
  t = t.replace(/^that player exiles the top ten cards of their library\.?$/i, 'the opponent exiles the top ten'); // Raven Guild Master
  t = t.replace(/^discard all the cards in your hand, then draw that many cards\.?$/i, 'redraw your hand'); // Soratami Seer
  t = t.replace(/^any other player may pay that spell's mana cost\. if a player does, counter the spell\.?$/i, 'unkept effect: no one pays'); // Ice Cave
  t = t.replace(/^gain control of target creature whose controller controls an island for as long as you control this creature and this creature remains tapped\.?$/i, 'steal the best creature while this stays tapped'); // Seasinger (the Island part not checked)
  t = t.replace(/^(?:gandalf's|this creature's) owner shuffles (?:him|it) into their library and draws three cards\.?$/i, 'gandalf goes home with three cards'); // Gandalf, Wandering Wizard
  t = t.replace(/^draw two cards, then discard two cards\. when you discard one or more nonland cards this way, tap up to that many target creatures and put a stun counter on each of them\.?$/i, 'seasoned cryomancer');
  t = t.replace(/^return enchanted creature to its owner's hand\.?$/i, 'return the enchanted creature to its owner\'s hand'); // Ghostly Wings
  t = t.replace(/^counter it unless that player pays \{(?:x|\d+)\}, where (?:x|\d+) is its mana value\.?$/i, 'unkept effect: no instant tax'); // In the Eye of Chaos
  t = t.replace(/^turn target creature with a morph ability face down\.?$/i, 'unkept effect: turning face down'); // Master of the Veil
  t = t.replace(/^if target spell has only one target and that target is a creature, change that spell's target to another creature\.?$/i, 'unkept effect: no retargeting'); // Meddle
  t = t.replace(/^the controller of target instant or sorcery spell copies it\. that player may choose new targets for the copy\.?$/i, 'copy target instant or sorcery spell you control'); // Meletis Charlatan (yours)
  // ---- Blue cards, batch 8, chunk 2 ----
  t = t.replace(/^put target green creature on top of its owner's library\.?$/i, 'a green creature of theirs goes on top of its library'); // King Crab
  t = t.replace(/^tap up to one target creature\. it doesn't untap during its controller's untap step for as long as this saga remains on the battlefield\.?$/i, 'hold one of theirs tapped while this stays'); // Origin of Iron Man
  t = t.replace(/^(?:you may )?tap another untapped creature you control\. if you do, this creature can't be blocked this turn\.?$/i, 'tap one other to be unblockable'); // Gravelgill Scoundrel
  t = t.replace(/^you may reveal a noncreature card you own from outside the game and put it into your hand\.?$/i, 'unkept effect: nothing outside the game'); // Granted
  t = t.replace(/^when you next cast an instant or sorcery spell with mana value 3 or less this turn, copy that spell\. you may choose new targets for the copy\.?$/i, 'copy your next spell costing 3 or less this turn'); // Gadwick's First Duel
  t = t.replace(/(^|\.\s+)if you revealed a dragon card or controlled a dragon as you cast this spell, this spell can't be countered(?=\.|$)/i, '$1unkept effect: uncounterable'); // Dragonlord's Prerogative
  t = t.replace(/(^|\.\s+)(?:adamant\s*[—-]\s*)?if at least three blue mana was spent to cast this spell, scry 3(?=\.|$)/i, '$1if at least three blue mana was spent to cast this spell, scry 3'); // Unexplained Vision
  t = t.replace(/(^|\.\s+)target permanent becomes an artifact in addition to its other types until end of turn(?=\.|$)/i, '$1unkept effect: a type change'); // Argent Mutation
  t = t.replace(/^until end of turn, if target player would draw a card, instead that player skips that draw and you draw a card\.?$/i, 'plagiarize the opponent this turn');
  t = t.replace(/^this creature becomes the creature type of your choice until end of turn\.?$/i, 'unkept effect: a creature type change'); // Mistform Warchief
  t = t.replace(/(^|\.\s+)if you've cast a spell named peer through depths and a spell named reach through mists this turn, you may search your library for a card named the unspeakable, put it onto the battlefield, then shuffle(?=\.|$)/i, '$1unkept effect: no unspeakable'); // Sift Through Sands
  t = t.replace(/^you may pay \{2\} to do "search that player's library for a card and exile it, then the player shuffles"$/i, 'you may pay {2} to do "exile the best card from the opponent\'s library"'); // Rootwater Thief
  t = t.replace(/^change the target of target spell with a single target unless that spell's controller pays \{2\}\.?$/i, 'unkept effect: no retargeting'); // Divert
  t = t.replace(/^return all green permanents to their owners' hands\.?$/i, 'return every green permanent to its owner\'s hand'); // Hibernation
  t = t.replace(/^target creature an opponent controls attacks you this turn if able\.?$/i, 'lure one of theirs to attack'); // Alluring Siren
  t = t.replace(/^target creature becomes the color of your choice until end of turn\.?$/i, 'unkept effect: a color change'); // Tidal Visionary
  t = t.replace(/^exile target spell\.?$/i, 'exile the spell on the stack'); // Ashiok's Erasure
  t = t.replace(/(^|\.\s+)change the text of target spell or permanent by replacing all instances of one color word with another or one basic land type with another until end of turn(?=\.|$)/i, '$1unkept effect: a text change'); // Crystal Spray
  t = t.replace(/^search your library for a card, exile it, then shuffle\. any opponent may have you put that card into your hand\. if no player does, you draw three cards\.?$/i, 'distant memories'); // Distant Memories (the opponent never hands it over)
  t = t.replace(/^another target nontoken artifact you control becomes a 4\/4 artifact creature for as long as the blackstaff of waterdeep remains tapped\.?$/i, 'animate an artifact while this stays tapped'); // The Blackstaff of Waterdeep
  t = t.replace(/^create a 1\/1 blue faerie creature token named cloud sprite\. it has flying and "this token can block only creatures with flying\."\.?$/i, 'create a 1/1 blue Faerie creature token with flying'); // Cloudseeder
  t = t.replace(/(^|\.\s+)until end of turn, target artifact or creature becomes an artifact creature with base power and toughness 4\/5(?=\.|$)/i, '$1one of yours becomes a 4/5 artifact creature this turn'); // Mind Transfer Protocol
  t = t.replace(/^return target nonland permanent you don't control to its owner's hand\. if its mana value was 2 or less, scry 2\.?$/i, 'perilous voyage');
  t = t.replace(/^until end of turn, creatures you control gain "whenever this creature deals damage to an opponent, you may return target creature that player controls to its owner's hand\."\.?$/i, 'arm with aether this turn');
  t = t.replace(/^look at the top two cards of your library\. manifest one of those cards, then put the other on the top or bottom of your library\.?$/i, 'write into being');
  t = t.replace(/(^|\.\s+)detain target creature an opponent controls(?=\.|$)/i, '$1detain one of theirs'); // Inaction Injunction
  t = t.replace(/^counter it unless you sacrifice a land\.?$/i, 'unkept effect: the land is sacrificed as it\'s cast'); // Mana Vortex (spellCast)
  t = t.replace(/^until end of turn, you may tap lands you don't control for mana\. spend this mana only to cast spells\.?$/i, 'unkept effect: no tapping their lands'); // Piracy
  t = t.replace(/^choose a land type and a basic land type\. each land of the first chosen type becomes the second chosen type until end of turn\.?$/i, 'unkept effect: a land type change'); // Vision Charm
  t = t.replace(/^(?:you may )?exchange control of target creature you control and target creature with power less than or equal to that creature's power an opponent controls\.?$/i, 'spawnbroker swap');
  t = t.replace(/^reveal the top three cards of your library\. target opponent may choose to put those cards into your hand\. if they don't, put those cards into your graveyard and draw five cards\.?$/i, 'covenant of minds'); // (the opponent lets you have the three)
  // ---- Blue cards, batch 8, chunk 1 ----
  t = t.replace(/^target spell or permanent becomes the color of your choice until end of turn\.?$/i, 'unkept effect: a color change'); // Blind Seer
  t = t.replace(/^that player reveals a card at random from their hand\.?$/i, 'unkept effect: a reveal'); // Merfolk Spy
  t = t.replace(/^sacrifice (?:chisei|this creature) unless you remove a counter from a permanent you control\.?$/i, 'remove a counter or sacrifice this'); // Chisei
  t = t.replace(/^tap target creature\. its controller mills two cards\. that creature doesn't untap during its controller's next untap step(?=\.|$)/i, 'glacial grasp');
  t = t.replace(/^(?:you may )?goad target creature defending player controls\.?$/i, 'goad one of theirs'); // Coveted Peacock
  t = t.replace(/^copy the next instant or sorcery spell with mana value 2 or less you cast this turn when you cast it\. if this creature was kicked, copy that spell twice instead\. you may choose new targets for the copies\.?$/i, 'copy your next cheap spell this turn'); // Sea Gate Stormcaller
  t = t.replace(/^each opponent sacrifices a permanent of their choice unless they pay \{(\d+)\}\.?$/i, 'the opponent pays {$1} or sacrifices a permanent'); // Rishadan Cutpurse, Footpad
  t = t.replace(/^return target permanent you control and target permanent you don't control to their owners' hands\.?$/i, 'aether tradewinds');
  t = t.replace(/^until end of turn, (?:mondo gecko|this creature) becomes the color of your choice and gains hexproof from that color\.?$/i, 'this creature gains hexproof until end of turn'); // Mondo Gecko (hexproof from a color read as hexproof)
  t = t.replace(/^(?:you may )?have this creature become a copy of that creature until end of turn\.?$/i, 'this creature copies what entered until end of turn'); // Renegade Doppelganger
  t = t.replace(/^target creature defending player controls gets -(\d+)\/-0 and loses flying until your next turn\.?$/i, 'one of theirs gets -$1/-0 until your next turn'); // Fear of Falling (the flying stays)
  t = t.replace(/^change the text of target spell or permanent by replacing all instances of one (?:basic land type|color word) with another\.?$/i, 'unkept effect: a text change'); // Spectral Shift
  t = t.replace(/^target player exiles all cards from their hand face down, then draws that many cards\.?$/i, 'induced amnesia'); // (the opponent)
  t = t.replace(/^return the exiled cards to their owner's hand\.?$/i, 'return the cards exiled with this to their owner\'s hand'); // Induced Amnesia
  t = t.replace(/^target noncreature artifact you control becomes a 0\/0 artifact creature\. put four \+1\/\+1 counters on it\.?$/i, 'a noncreature artifact becomes a 0/0 with four counters'); // Bring to Life
  t = t.replace(/^move a counter from target creature onto a second target creature\.?$/i, 'move a counter between creatures'); // Leech Bonder
  t = t.replace(/^target opponent reveals cards from the top of their library until they reveal a creature card\. that player puts all noncreature cards revealed this way into their graveyard, then you put the creature card onto the battlefield under your control\.?$/i, 'telemin performance');
  t = t.replace(/^counter target spell or ability that targets a creature\.?$/i, 'counter target spell'); // Diplomatic Escort (any spell)
  t = t.replace(/^target land becomes the basic land type of your choice until end of turn\. draw a card at the beginning of the next turn's upkeep\.?$/i, 'unkept effect: a land type change. you draw a card next upkeep'); // Jinx
  t = t.replace(/(^|\.\s+)tap target creature\. it doesn't untap during its controller's next untap step(?=\.|$)/i, "$1freeze the opponent's best untapped creature"); // Chill of the Grave
  t = t.replace(/^look at the top x cards of your library, where x is three plus the number of creatures in your party\. put three of those cards into your hand and the rest on the bottom of your library in a random order\.?$/i, 'skyclave plunder');
  t = t.replace(/^until end of turn, target creature or vehicle becomes an artifact creature with base power and toughness 4\/5(?=\.|$)/i, 'one of yours becomes a 4/5 artifact creature this turn'); // Suit Up
  t = t.replace(/^put target creature on top of its owner's library\. scry 1\.?$/i, "the opponent's best creature goes on top of its library. scry 1"); // Anchor to the Aether
  t = t.replace(/^up to two target creatures each get \+0\/\+3 until end of turn\. untap those creatures\. at this turn's next end of combat, tap each creature that was blocked by one of those creatures this turn and it doesn't untap during its controller's next untap step\.?$/i, 'triton tactics'); // (the creatures they blocked aren't tapped)
  t = t.replace(/^until end of turn, target artifact or creature becomes a dinosaur artifact creature with base power and toughness 4\/3 in addition to its other types\.?$/i, 'one of yours becomes a 4/3 dinosaur this turn'); // Relic's Roar
  t = t.replace(/(\.)\s+then that creature's controller may pay (?:\{[^}]+\})+\. if the player does, they may copy this spell and may choose a new target for that copy\.?$/i, '$1'); // String of Disappearances, Chain Stasis (no chain)
  t = t.replace(/^target player returns an artifact, instant, or sorcery card from their graveyard to their hand\.?$/i, 'return an artifact, instant, or sorcery card from your graveyard to your hand'); // Donnie & April
  t = t.replace(/(^|\.\s+)then if it wasn't kicked, discard three cards(?=\.|$)/i, "$1if it wasn't kicked, discard three cards"); // Sphinx of Lost Truths
  t = t.replace(/^create a 2\/2 blue and black zombie rogue creature token, then put two \+1\/\+1 counters on that token for each spell you've cast this turn other than the first\.?$/i, 'outlaw stitcher');
  t = t.replace(/^turn any number of target creatures with morph abilities other than this creature face down\.?$/i, 'unkept effect: turning face down'); // Weaver of Lies
  t = t.replace(/^you may pay \{x\} to do "move x \+1\/\+1 counters from this creature onto another target creature"$/i, 'move paid-for counters off this creature'); // Tester of the Tangential
  // ---- Blue cards, batch 7, chunk 3 ----
  t = t.replace(/^(?:you may )?exchange control of this enchantment and target permanent you neither own nor control\.?$/i, 'conjured currency swap');
  t = t.replace(/^attach target aura you control to target creature(?=\.|$)/i, 'move one of your auras');
  t = t.replace(/^look at the top ten cards of your library, then exile any number of them and put the rest back on top of your library in any order\.?$/i, 'exile any of the top ten');
  t = t.replace(/(^|\.\s+)you may tap or untap target permanent(?=\.|$)/i, '$1tap or untap target permanent'); // Psychic Puppetry, Rimewind Taskmage
  t = t.replace(/^it deals damage to each nonblue creature without flying equal to half the number of islands you control, rounded down\.?$/i, 'floodgate washes out');
  t = t.replace(/^until end of turn, target creature becomes a green and blue fractal with base power and toughness each equal to (x|\d+) plus 1\.?$/i, 'fractalize for $1');
  t = t.replace(/^look at the top five cards of your library\. exile one of them face down and put the rest on the bottom of your library in a random order\. you may cast the exiled card without paying its mana cost if it's an instant spell with mana value 2 or less\. if you don't, put that card into your hand\.?$/i, 'discover the impossible');
  t = t.replace(/^return one or two target nonland permanents to their owners' hands\. then if you control a merfolk, create a 1\/1 white and blue merfolk creature token for each permanent returned to its owner's hand this way\.?$/i, 'wanderwine farewell');
  t = t.replace(/(^|\.\s+)return target creature you control and each aura attached to it to their owners' hands(?=\.|$)/i, '$1return one of your creatures with its auras'); // Portal of Sanctuary
  t = t.replace(/^draw a card for each zubera that died this turn\.?$/i, 'draw a card for each zubera in a graveyard'); // Floating-Dream Zubera (any time read as this turn)
  t = t.replace(/^until end of turn, target creature becomes a blue serpent with base power and toughness 5\/5\.?$/i, 'one of yours becomes a 5/5 serpent this turn'); // Serpentine Ambush
  t = t.replace(/^if this creature regenerated this turn, create a 0\/1 blue starfish creature token for each time it regenerated this turn\.?$/i, 'starfish for each regeneration'); // Spiny Starfish
  t = t.replace(/^copy the enchanted instant card\. you may cast the copy without paying its mana cost\. if you do, exile the enchanted card and attach this aura to another instant card in a graveyard\.?$/i, 'unkept effect: spellweaver volute');
  t = t.replace(/^tap up to two target artifacts and\/or creatures\. put two stun counters on each of them\.?$/i, 'involuntary cooldown');
  t = t.replace(/^look at the top (?:x|\d+) cards of your library, where (?:x|\d+) is the number of wizards on the battlefield, then put them back in any order\.?$/i, 'unkept effect: the top cards stay in order'); // Information Dealer
  t = t.replace(/^exchange control of two target lands\.?$/i, 'swap a land of yours for one of theirs'); // Shifting Borders
  t = t.replace(/^shuffle enchanted creature into its owner's library\.?$/i, 'shuffle the enchanted creature into its library'); // Dramatic Accusation
  t = t.replace(/^draw x cards, where x is the number of cards that were put into target player's graveyard from their library this turn\.?$/i, 'draw a card for each card milled this turn'); // Cruel Calculations (the most milled table)
  t = t.replace(/(^|\.\s+)any number of target creatures become the color of your choice until end of turn(?=\.|$)/i, '$1unkept effect: a color change'); // Sway of Illusion
  t = t.replace(/^target creature defending player controls gets -(\d+)\/-0 until end of turn\.?$/i, 'one of theirs gets -$1/-0 this turn'); // Spring Splasher
  t = t.replace(/^until your next turn, whenever you cast an instant or sorcery spell, target player mills cards equal to that spell's mana value\.?$/i, 'nightmares until your next turn'); // Nightmares and Daydreams
  t = t.replace(/^untap target artifact, creature, or land\. draw a card at the beginning of the next turn's upkeep\.?$/i, 'untap target artifact, creature, or land. you draw a card next upkeep'); // Infuse
  t = t.replace(/^until end of turn, whenever a creature you control deals combat damage to a player, investigate\.?$/i, 'investigate on each hit this turn'); // Mistway Spy
  t = t.replace(/^as an additional cost to cast this spell, you may collect evidence 6\. until end of turn, target artifact or creature becomes an artifact creature with base power and toughness 4\/3\. if evidence was collected, it has base power and toughness 1\/1 until end of turn instead\.?$/i, 'behind the mask'); // (no evidence collected)
  t = t.replace(/^tap target creature an opponent controls\. goad it\.?$/i, 'tap and goad one of theirs'); // Oceanus Dragon
  t = t.replace(/^you may pay \{1\} to do "tap target creature an opponent controls and it doesn't untap during its controller's next untap step"$/i, 'you may pay {1} to do "freeze the opponent\'s best untapped creature"'); // Quiet Contemplation
  t = t.replace(/(^|\.\s+)then if there are five or more hatchling counters on it, remove all of them and transform it(?=\.|$)/i, '$1hatch at five'); // Ludevic's Test Subject
  t = t.replace(/^if enchanted creature is untapped, tap it\.?$/i, 'tap the enchanted creature'); // Narcolepsy
  t = t.replace(/^tap all creatures defending player controls\.?$/i, 'tap all creatures your opponents control'); // Torrent Elemental
  t = t.replace(/^put this card from exile onto the battlefield tapped\.?$/i, 'this card comes back from exile tapped'); // Torrent Elemental
  // ---- Blue cards, batch 7, chunk 2 ----
  t = t.replace(/^creatures and lands target opponent controls don't untap during their next untap step\.?$/i, 'exhaustion');
  t = t.replace(/(\.\s+)end the turn(?=\.|$)/i, '$1end the turn here'); // Hurkyl's Final Meditation
  t = t.replace(/(\.\s+)exile turtles in time(?=\.|$)/i, '$1exile this card'); // Turtles in Time
  t = t.replace(/^each player shuffles their hand, graveyard, and all permanents they own into their library, then draws seven cards\. each player's life total becomes 7\.?$/i, 'sway of the stars');
  t = t.replace(/^(?:you may )?search your library for any number of cards that have mana value 9, reveal them, put them into your hand, then shuffle\.?$/i, 'put every mana value 9 card from your library into your hand'); // Grozoth
  t = t.replace(/^this creature loses defender until end of turn\.?$/i, 'unkept effect: losing defender'); // Grozoth (it doesn't attack)
  t = t.replace(/^that player (?:untaps a land they control|may choose any number of tapped nongreen creatures they control and pay \{2\} for each creature chosen this way\. if the player does, untap those creatures)\.?$/i, 'unkept effect: done at each upkeep'); // Rising Waters, Dream Tides (nearPhase)
  t = t.replace(/^mill three cards\. you may put a noncreature, nonland card from among the cards milled this way into your hand\. if you don't, put a \+1\/\+1 counter on this creature\.?$/i, 'fallaji digs'); // Fallaji Archaeologist
  t = t.replace(/^put this card from your graveyard into your library second from the top\.?$/i, 'this card goes second from the top'); // Screaming Swarm
  t = t.replace(/^up to two target creatures each get \+1\/\+0 until end of turn and can't be blocked this turn\.?$/i, 'two of yours get +1/+0 and are unblockable'); // Aquatic Ingress
  t = t.replace(/^target spell or permanent becomes colorless\.?$/i, 'unkept effect: a color change'); // Moonlace
  t = t.replace(/^(?:cast this spell only during combat before blockers are declared\. )?(?:x|\d+) can't be greater than the number of snow lands you control\. choose (x|\d+) target attacking creatures\.[\s\S]*prevent all combat damage that would be dealt to and dealt by that creature this combat\.?$/i, "winter's chill on $1"); // (pays {2} or dies)
  t = t.replace(/^choose a card name\.?$/i, 'unkept effect: a card name'); // Medomai's Prophecy II
  t = t.replace(/^when you cast a spell with the chosen name for the first time this turn, draw two cards\.?$/i, 'unkept effect: no name chosen'); // Medomai's Prophecy III
  t = t.replace(/(^|,\s*then\s+|\.\s+)look at the top card of each player's library(?=\.|$)/i, '$1unkept effect: a look at the tops'); // Medomai's Prophecy IV, Case the Joint
  t = t.replace(/(^|\.\s+)shuffle enchanted creature into its owner's library, then manifest dread(?=\.|$)/i, '$1stay hidden, stay silent');
  t = t.replace(/^each player shuffles their hand and graveyard into their library\. you exile the top ten cards of your library\. then each player draws up to seven cards\.?$/i, 'diminishing returns');
  t = t.replace(/(^|\.\s+)target creature's owner puts it on their choice of the top or bottom of their library(?=\.|$)/i, "$1the opponent's best creature goes on top of its library"); // Uncharted Voyage, Dire Downdraft (its owner picks the top)
  t = t.replace(/^look at the top two cards of your library\. put one into your hand and the other into your graveyard\.?$/i, 'one of the top two to hand, the other to the graveyard'); // Codecracker Hound
  t = t.replace(/^return all creatures to their owners' hands\. each player may shuffle their hand and graveyard into their library, then each player who does draws seven cards(?=\.|$)/i, 'turtles in time'); // (everyone shuffles and draws)
  t = t.replace(/^each player may discard up to three cards\. mind bomb deals damage to each player equal to 3 minus the number of cards they discarded this way\.?$/i, 'mind bomb'); // (no one discards)
  t = t.replace(/(^|\.\s+)then discard a card unless you return a land you control to its owner's hand(?=\.|$)/i, '$1discard a card or return a land'); // Tragic Lesson
  t = t.replace(/^(?:you may )?pay \{g\}, \{w\}, or \{u\}\. if you do, put a \+1\/\+1 counter on isu\.?$/i, 'pay a mana for a counter on this'); // Isu
  t = t.replace(/^target player shuffles up to four target cards from their graveyard into their library\. you look at the top four cards of your library, then put one of those cards into your hand and the rest on the bottom of your library in a random order\.?$/i, 'shuffle your four best graveyard cards into your library. dig four for up to one cards'); // Witness the Future
  t = t.replace(/^(?:domain\s*[—-]\s*)?counter target spell unless its controller pays \{1\} for each basic land type among lands you control\.?$/i, () => `counter target spell unless its controller pays {${g ? ['plains', 'island', 'swamp', 'mountain', 'forest'].filter(k => permanents(g).some(c => G.isLand(c) && isA(c, k))).length : 1}}`); // Evasive Action
  t = t.replace(/^put four \+1\/\+1 counters on target noncreature artifact\. it becomes a 0\/0 bird creature with flying in addition to its other types\.?$/i, 'a noncreature artifact becomes a 4/4 bird'); // Case of the Filched Falcon
  t = t.replace(/^look at target opponent's hand\. draw a card\.?$/i, "look at the opponent's hand. draw a card"); // Sorcerous Sight
  t = t.replace(/^this vehicle becomes an artifact creature\. put (a|three|\w+) \+1\/\+1 counters? on it\.?$/i, (x, n) => `this vehicle is an artifact creature for good, with ${n === 'a' ? 'one' : n} +1/+1 counter${n === 'a' ? '' : 's'}`); // Rangers' Refueler, Invasion Submersible
  t = t.replace(/^counter target spell with the chosen name\.?$/i, 'counter target spell'); // Declaration of Naught (any spell: no name is chosen)
  t = t.replace(/^create a 0\/0 green and blue fractal creature token\. put x \+1\/\+1 counters on it, where x is one plus the total number of instant and sorcery cards you own in exile and in your graveyard\.?$/i, 'serpentine curve');
  t = t.replace(/^search your library for up to three instant cards, exile them, then shuffle\.?$/i, 'kaho exiles three instants');
  t = t.replace(/^you may cast a spell with mana value (x|\d+) from among cards exiled with kaho without paying its mana cost\.?$/i, 'cast a kaho card with mana value $1');
  t = t.replace(/^return target creature to its owner's hand\. its controller draws a card\.?$/i, 'call to heel');
  t = t.replace(/^enchanted creature becomes a copy of that creature until this aura leaves the battlefield\.?$/i, 'the enchanted creature copies what this exiled'); // Secret Invasion
  // ---- Blue cards, batch 7, chunk 1 ----
  t = t.replace(/^target creature you control gains protection from creatures your opponents control until end of turn\. untap it\.?$/i, 'crypsis');
  t = t.replace(/^(?:you may )?exile an instant or sorcery card from your hand and put three refine counters on it\. it gains "at the beginning of your upkeep, if this card is exiled, remove a refine counter from it" and "when the last refine counter is removed from this card, if it's exiled, you may cast it\. it costs \{4\} less to cast this way\."\.?$/i, 'uvilda refines'); // (refine counters read as suspend's time counters)
  t = t.replace(/^tap up to four target creatures\.?$/i, "tap the opponent's four best creatures"); // Choking Tethers
  t = t.replace(/^return target card with awaken from your graveyard to your hand\.?$/i, 'return your best awaken card from your graveyard to your hand');
  t = t.replace(/^put target nonland permanent on top of its owner's library\.?$/i, "the opponent's best nonland permanent goes on top of its library"); // Nevermaker
  t = t.replace(/^have this creature become a copy of target creature, except it has this ability\.?$/i, 'this creature becomes a copy of the best creature'); // Artisan of Forms
  t = t.replace(/^each player returns a creature they control to its owner's hand\.?$/i, 'curfew');
  t = t.replace(/^target artifact or creature becomes an artifact creature with base power and toughness 5\/5 and gains flying\.?$/i, 'your best small artifact or creature becomes a 5/5 flier for good'); // Iron Man, Futurist Paragon
  t = t.replace(/^mill four cards, then put an instant or sorcery card from among them into your hand\.?$/i, 'mill four, keeping an instant or sorcery'); // Speak Secrets
  t = t.replace(/(^|\.\s+)then discard two cards unless you discard an instant or sorcery card or a creature card with flying(?=\.|$)/i, '$1discard two unless an instant, sorcery, or flier'); // Steamcore Scholar
  t = t.replace(/^return target creature to its owner's hand\. if it was tapped, create a map token\.?$/i, 'brackish blunder');
  t = t.replace(/^target permanent's controller sacrifices it\. if the player does, they reveal cards from the top of their library until they reveal a permanent card that shares a card type with the sacrificed permanent, put that card onto the battlefield, then shuffle\.?$/i, 'reweave your weakest creature');
  t = t.replace(/(^|\.\s+)learn(?=\.|$)/i, '$1learn by rummaging'); // (no sideboard: discard a spare land to draw)
  t = t.replace(/^target creature you control gains hexproof for as long as this saga remains on the battlefield\.?$/i, 'your best creature gains hexproof for good'); // Old Fat Spider Can't See Me (kept after the Saga)
  t = t.replace(/^prevent all damage that would be dealt by up to one target creature for as long as this saga remains on the battlefield\.?$/i, "the opponent's best creature deals no damage until your next turn"); // (as -X/-0 until your next turn)
  t = t.replace(/^this creature gets \+(\d+)\/\+(\d+) until end of turn and can't be blocked this turn\.?$/i, "this creature gets +$1/+$2 until end of turn. this creature can't be blocked this turn"); // Otter-Penguin, Cunning Survivor
  t = t.replace(/^exile another target creature you control\. return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'exile another target creature you control until the next end step'); // Baboon Spirit
  t = t.replace(/^until end of turn, whenever lyra deals combat damage to a player, draw two cards\.?$/i, 'lyra draws two on a hit this turn');
  t = t.replace(/^you may tap or untap target artifact, creature, or land\. draw a card at the beginning of the next turn's upkeep\.?$/i, 'you may tap or untap target artifact or creature. you draw a card next upkeep'); // Jolt
  t = t.replace(/^look at target player's hand\.\s+draw a card at the beginning of the next turn's upkeep\.?$/i, "look at the opponent's hand. you draw a card next upkeep"); // Clairvoyance
  t = t.replace(/\bdraw two cards\. if this spell was kicked, draw three cards instead\b/i, 'draw two cards. if this spell was kicked, draw a card'); // Field Research
  t = t.replace(/^you may sacrifice trickster's talisman to do "create a token that's a copy of this creature"\.?$/i, 'sacrifice the talisman to copy this creature');
  t = t.replace(/^return target nonland permanent to its owner's hand\. then that player discards a card if you control a zombie\.?$/i, 'return target nonland permanent to its owner\'s hand. if you control a zombie, the opponent discards its worst card'); // Compelling Deterrence
  t = t.replace(/^tap target creature\. create a cursed role token attached to it\.?$/i, "tap the opponent's best creature and curse it"); // Croaking Curse
  t = t.replace(/^reveal the top five cards of your library\. put up to two instant and\/or sorcery cards from among them into your hand and the rest into your graveyard\.?$/i, 'pieces of the puzzle');
  t = t.replace(/^target land becomes an island until end of turn\.?$/i, 'unkept effect: a land type change'); // Tidal Warrior
  t = t.replace(/(^|\.\s+)during that turn, power-up abilities can't be activated(?=\.|$)/i, '$1unkept effect: no power-up then'); // Kang
  t = t.replace(/^draw a card for each card type among spells you've cast this turn\.?$/i, 'draw a card for each card type you cast this turn'); // April O'Neil, Hacktivist
  t = t.replace(/^target artifact or creature becomes a copy of another target artifact or creature\.?$/i, 'your weakest creature becomes a copy of the best creature'); // True Polymorph
  t = t.replace(/^exchange control of two target creatures you don't control\.?$/i, 'unkept effect: nothing to exchange between one opponent\'s creatures'); // Visions of Duplicity
  t = t.replace(/^target player mills x cards, where x is the number of creatures you control with defender\.?$/i, 'the opponent mills one per defender you control'); // Coral Colony
  t = t.replace(/^each player shuffles their hand and graveyard into their library\.?$/i, 'each player shuffles hand and graveyard in'); // Temporal Cascade
  t = t.replace(/(\.)\s+any player may activate this ability\.?$/i, '$1'); // Excavation (yours only here)
  t = t.replace(/^exile any number of other target permanents you control\. return those cards to the battlefield under their owner's control at the beginning of the next end step\. if a land enters this way, it enters tapped\.?$/i, 'flicker your enters permanents until the next end step'); // Silver Surfer
  t = t.replace(/^tap all untapped creatures that share a creature type with it or untap all tapped creatures that share a creature type with it\.?$/i, 'unkept effect: faces of the past');
  t = t.replace(/^draw two cards\. then you may exile this spell and four cards named sphinx's approach from your graveyard\. if you do, search your library for a sphinx creature card, put it onto the battlefield, then shuffle\.\s*a deck can have any number of cards named sphinx's approach\.?$/i, 'draw two cards'); // (never five copies)
  t = t.replace(/^until end of turn, target nonland permanent loses all abilities and becomes your choice of a blue frog creature with base power and toughness 1\/1 or a blue octopus creature with base power and toughness 4\/4\.?$/i, "the opponent's best creature becomes a 1/1 frog this turn"); // Mercurial Transformation
  t = t.replace(/^if at least four mana was spent to cast it, put a \+1\/\+1 counter on this creature and it can't be blocked this turn\.?$/i, 'sahagin grows if four mana was spent'); // (mana value for mana spent)
  t = t.replace(/^copy the exiled card\. you may cast the copy without paying its mana cost\. (?:x|\d+) is the mana value of the exiled card\.?$/i, 'cast a copy of the card exiled with this for free'); // Elite Arcanist
  t = t.replace(/^target creature's owner puts it on their choice of the top or bottom of their library\.?$/i, "put target creature on top of its owner's library"); // Dire Downdraft (its owner picks the top)
  // ---- Blue cards, batch 6, chunk 3 ----
  t = t.replace(/^exchange control of target artifact or creature you control and target artifact or creature an opponent controls\.?$/i, 'legerdemain swap'); // Trade the Helm
  t = t.replace(/^look at the top card of your library\. you may reveal that card\. if an instant or sorcery card is revealed this way, transform this creature\.?$/i, 'transform this creature if the top card is an instant or sorcery'); // Delver of Secrets
  t = t.replace(/^if you control another snow permanent, exile target permanent other than this creature\. return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'if you control another snow permanent, exile another target permanent until the next end step'); // Blizzard Strix
  t = t.replace(/(^|\.\s+)gain control of up to one target creature with lesser power for as long as you control this creature(?=\.|$)/i, '$1steal a creature with lesser power while you control this'); // Rangers of Ithilien
  t = t.replace(/^reveal the top five cards of your library and separate them into two piles\. an opponent chooses one of those piles\. put a card from the chosen pile into your hand, then put all other cards revealed this way on the bottom of your library in any order\.?$/i, 'truth or tale');
  t = t.replace(/^exile up to one target creature or land you control\. if you do, return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'flicker your best enters creature until the next end step'); // Roll-Roll-Roll-Roll
  t = t.replace(/^switch this creature's power and toughness until end of turn\.?$/i, "switch this creature's power with its toughness this turn"); // Aquamoeba
  t = t.replace(/^choose target creature you control and target equipment\. gain control of that equipment until end of turn\. attach it to the chosen creature\. when you lose control of that equipment this turn, if it's attached to a creature you control, unattach it\.?$/i, 'unkept effect: stolen uniform');
  t = t.replace(/^target creature you control gets \+0\/\+3 until end of turn\. if this spell was kicked, that creature also gains hexproof until end of turn\.?$/i, 'target creature you control gets +0/+3 until end of turn. if this spell was kicked, target creature you control gains hexproof until end of turn'); // Shell Shield
  t = t.replace(/^shuffle a card from your hand into your library\. if you do, draw two cards at the beginning of the next turn's upkeep\.?$/i, "lat-nam's legacy");
  t = t.replace(/^target player mills a card\. this creature gets \+x\/\+x until end of turn, where x is the milled card's mana value\.?$/i, 'mindshrieker mills'); // (the opponent)
  t = t.replace(/(^|\.\s+)if it's an equipment, unattach it(?=\.|$)/i, '$1unattach the enchanted equipment'); // Tamiyo's Compleation
  t = t.replace(/^target player activates a mana ability of each land they control\. then that player loses all unspent mana and you add the mana lost this way\.?$/i, 'drain power');
  t = t.replace(/^manifest dread, then attach this equipment to that creature\.?$/i, 'manifest dread and attach this equipment to it'); // Cursed Windbreaker
  t = t.replace(/(^|\.\s+)tap up to two target creatures\. those creatures don't untap during their controller's next untap step(?=\.|$)/i, "$1freeze the opponent's best untapped creature. freeze the opponent's best untapped creature"); // Done
  t = t.replace(/(^|\.\s+)until end of turn, target artifact or creature becomes an artifact creature with base power and toughness 4\/4 and gains flying(?=\.|$)/i, '$1your best small artifact or creature becomes a 4/4 flier this turn'); // I Am Iron Man
  t = t.replace(/^exile the token\.?$/i, 'exile the token this made'); // Dance of Many
  t = t.replace(/^copy it if you control a planeswalker, cleric, druid, shaman, warlock, or wizard\.?$/i, "mentor's guidance copies"); // Mentor's Guidance
  t = t.replace(/^tap target artifact or creature an opponent controls\. if \{s\} was spent to cast this spell, that permanent doesn't untap during its controller's next untap step\.?$/i, 'berg strider taps'); // (snow mana read as another snow permanent of yours)
  t = t.replace(/\bdraw two cards\. if you control a jace planeswalker, draw three cards instead\b/i, 'draw two cards. if you control a jace planeswalker, draw a card'); // Jace's Triumph
  t = t.replace(/^prevent all combat damage that would be dealt to and dealt by target creature you control this turn\.?$/i, 'cephalid illusionist protects itself'); // (it targets itself: its mill trigger)
  t = t.replace(/^exile up to one target instant or sorcery card from your graveyard\. copy it\. you may cast the copy\.?$/i, 'cast your best instant or sorcery card from your graveyard for free, exiled'); // Demilich
  t = t.replace(/^each player exiles all cards from their hand face down and draws seven cards\. at the beginning of the next end step, each player discards their hand and returns to their hand each card they exiled this way\.?$/i, 'magus of the jar');
  t = t.replace(/^exchange control of two other target creatures controlled by different players\.?$/i, 'creature swap'); // Kitsune
  t = t.replace(/^look at the top four cards of your library\. put two of those cards into your hand and the rest into your graveyard\.?$/i, 'take two of the top four, the rest to the graveyard'); // Scattered Thoughts
  t = t.replace(/^shuffle up to four target cards with mana value 3 or greater from your graveyard into your library\.?$/i, 'shuffle your four best graveyard cards into your library'); // Oracle of Tragedy
  t = t.replace(/^until your next turn, target creature an opponent controls gets -3\/-0, up to one other target creature gets -2\/-0, and up to one other target creature gets -1\/-0\.?$/i, "blue dragon's breath");
  t = t.replace(/^target opponent exiles the top card of their library\. until end of turn, you may play that card\.?$/i, "exile the top card of the opponent's library for you to play this turn"); // Knacksaw Clique
  t = t.replace(/^create a 3\/3 blue robot warrior artifact creature token\. then if this spell was cast from a graveyard, put two \+1\/\+1 counters on that token\.?$/i, 'retrieve the esper');
  // ---- Blue cards, batch 6, chunk 2 ----
  t = t.replace(/(\.)\s+as long as you control a giant, you may cast this card from your graveyard by paying \{u\} rather than paying its mana cost\. if you cast this card this way and it would be put into your graveyard, exile it instead\.?/i, '$1'); // Glimpse the Cosmos (no graveyard cast here)
  t = t.replace(/^tap up to two target creatures\. put a stun counter on either of them\. then put a stun counter on either of them\.?$/i, 'wicked slumber');
  t = t.replace(/^tap all creatures your opponents control\. you take an extra turn after this one\.?$/i, 'tap all creatures your opponents control. take an extra turn after this one'); // Mu Yanling
  t = t.replace(/^tap all lands target player controls and that player loses all unspent mana\.?$/i, 'mana short');
  t = t.replace(/^return all blue creatures your opponents control to their owners' hands\.?$/i, "return the opponent's blue creatures to their owners' hands");
  t = t.replace(/(^|\.\s+)you shuffle up to four cards from your graveyard into your library(?=\.|$)/i, '$1shuffle your four best graveyard cards into your library');
  t = t.replace(/^shuffle up to three target cards from your graveyard into your library\.?$/i, 'shuffle your three best graveyard cards into your library');
  t = t.replace(/^tap (x|\d+) target nonland permanents\.?$/i, "tap the opponent's $1 best nonland permanents");
  t = t.replace(/^change the text of target permanent by replacing all instances of one color word with another or one basic land type with another\.?$/i, 'unkept effect: a text change');
  t = t.replace(/^you may tap any number of untapped humans you control\. draw a card for each human tapped this way\.?$/i, 'tap your untapped humans to draw');
  t = t.replace(/^exchange control of target artifact or creature and another target permanent that shares one of those types with it\.?$/i, 'legerdemain swap');
  t = t.replace(/^exile all cards from your library\. then shuffle your graveyard into your library\.?$/i, 'exile your library. shuffle your graveyard into your library');
  t = t.replace(/^(?:you may )?tap it\. if you do, proliferate\.?$/i, 'tap it to proliferate');
  t = t.replace(/(^|\.\s+)if you control a white permanent, return view from above to its owner's hand(?=\.|$)/i, "$1if you control a white permanent, return this card to its owner's hand");
  t = t.replace(/^up to two target creatures can't be blocked this turn\.?$/i, "your two best creatures can't be blocked this turn");
  t = t.replace(/^the next time you would draw a card this turn, each player returns a permanent they control to its owner's hand instead\.?$/i, 'words of wind');
  t = t.replace(/^this turn, creatures can't attack unless their controller pays \{(x|\d+)\} for each attacking creature they control\.?$/i, 'war tax of $1');
  t = t.replace(/^draw a card\. then if you have nine or more cards in hand, you may play the exiled card without paying its mana cost\.?$/i, 'draw a card. if you have nine or more cards in hand, play the best card exiled with this creature for free'); // Wiretapping
  t = t.replace(/^this creature gains shroud until end of turn and can't be blocked this turn\.?$/i, "this creature gains shroud until end of turn. this creature can't be blocked this turn");
  t = t.replace(/^return the exiled card to its owner's hand\.?$/i, 'return the card exiled with this to its owner\'s hand'); // Champions of the Shoal
  t = t.replace(/^choose up to one target creature\. that creature can't be blocked this turn and has base power and toughness 1\/1 until end of turn\.?$/i, 'microsize a small attacker');
  t = t.replace(/^exile target artifact or creature, then return that card to the battlefield under its owner's control with a \+1\/\+1 counter on it\.?$/i, 'blink your best creature with a +1/+1 counter');
  t = t.replace(/^put two \+1\/\+1 counters on target creature you control\. that creature can't be blocked this turn\.?$/i, "put two +1/+1 counters on your best creature, which can't be blocked this turn"); // Stealth Mission
  t = t.replace(/^choose target creature an opponent controls\. if it's tapped, put a stun counter on it\. otherwise, tap it\.?$/i, "shackle the opponent's best creature");
  t = t.replace(/^gain control of target creature that isn't of the chosen type for as long as this creature remains tapped\.?$/i, 'steal the best creature while this stays tapped');
  t = t.replace(/^target artifact or creature's owner puts it on their choice of the top or bottom of their library\.?$/i, 'put target creature on top of its owner\'s library'); // Jailbreak Scheme (its owner picks the top)
  t = t.replace(/^search target player's library for a card and exile it\. then that player shuffles\.?$/i, "exile the best card from the opponent's library");
  t = t.replace(/^target spell's controller exiles it with (x|\d+) delay counters on it\.?$/i, "delay the opponent's spell with $1 counters");
  t = t.replace(/^exile this creature\. return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'exile this creature until the next end step');
  t = t.replace(/^discard any number of cards, then investigate twice for each card discarded this way\.?$/i, 'discard spare lands to investigate twice each');
  t = t.replace(/^target opponent reveals cards from the top of their library until they reveal a card with mana value equal to 1 plus the exiled spell's mana value\. exile that card, then that player shuffles\. you may cast that exiled card without paying its mana cost\.?$/i, 'unkept effect: synthesis pod');
  t = t.replace(/^if a creature would enter the battlefield under an opponent's control this turn, it enters under your control instead\.?$/i, 'gather specimens this turn');
  t = t.replace(/^remove two time counters from target permanent or suspended card\.?$/i, 'remove two time counters from your best timed card');
  t = t.replace(/^put two time counters on target permanent with a time counter on it or suspended card\.?$/i, "put two time counters on the opponent's timed card");
  t = t.replace(/^choose a creature type other than wall\. each creature becomes that type until end of turn\.?$/i, 'unkept effect: a creature type change');
  // ---- Blue cards, batch 6, chunk 1 ----
  t = t.replace(/^this creature's owner shuffles it into their library\. if that player does, they reveal cards from the top of that library until a card named mirror-mad phantasm is revealed\. the player puts that card onto the battlefield and all other cards revealed this way into their graveyard\.?$/i, 'mirror-mad phantasm reshuffles');
  t = t.replace(/^you may tap two other untapped creatures you control\. if you do, this creature can't be blocked this turn\.?$/i, 'tap two others to be unblockable');
  t = t.replace(/^you may return another creature you control to its owner's hand\. if you do, this creature can't be blocked this turn\.?$/i, 'bounce another to be unblockable');
  t = t.replace(/(^|\.\s+)until end of turn, ms\. marvel gains "ms\. marvel's base power is equal to the number of cards in your hand\."\.?/i, '$1ms marvel gets base power equal to your hand size this turn');
  t = t.replace(/^search target opponent's library for an artifact, creature, enchantment, or land card\. put that card onto the battlefield under your control\. then that player shuffles\.\s*epic\.?$/i, 'eternal dominion, epic');
  t = t.replace(/^target player creates an x\/x blue illusion creature token, where x is the number of cards in their hand\.?$/i, 'create an X/X blue Illusion creature token, where X is the number of cards in your hand');
  t = t.replace(/^(?:you may )?pay \{1\}\{u\} any number of times\. when you pay this cost one or more times, put that many \+1\/\+1 counters on this creature, then up to that many other target artifacts, creatures, and\/or enchantments phase out\.?$/i, 'spectral adversary pays');
  t = t.replace(/^untap another target creature you control\.?$/i, 'untap target creature you control');
  t = t.replace(/(^|\.\s+)whenever that creature attacks one of your opponents this turn, you draw a card(?=\.|$)/i, '$1unkept effect: no other opponent to attack');
  t = t.replace(/^change the text of target spell or permanent by replacing all instances of one color word with another(?=\.|$)/i, 'unkept effect: a text change');
  t = t.replace(/^starting with you, each player votes for feather or quill\. put a \+1\/\+1 counter on this creature for each feather vote and draw a card for each quill vote\. for each card drawn this way, discard a card\.?$/i, 'put a +1/+1 counter on this creature. draw a card. discard a card');
  t = t.replace(/^choose target creature an opponent controls, then roll a d20\.?$/i, "choose the opponent's best creature before a d20");
  t = t.replace(/^sacrifice a land and discard your hand\.?$/i, 'sacrifice a land. discard your hand'); // Psychic Vortex
  t = t.replace(/^discard any number of cards\. counter target spell unless its controller pays \{3\} for each card discarded this way\.?$/i, 'counter target spell'); // Rites of Refusal (yours need no payment here; none discarded)
  t = t.replace(/^scry x, where x is the number of attacking creatures with flying\.?$/i, 'scry for each attacking flyer');
  t = t.replace(/^target opponent looks at the top four cards of your library and separates them into a face-down pile and a face-up pile\. put one pile into your hand and the other into your graveyard\.?$/i, 'the opponent splits the top four cards for you to choose');
  t = t.replace(/^draw three cards\.\s+(?:addendum\s*[—-]\s*)?if you cast this spell during your main phase, instead scry 3, then draw three cards\.?$/i, 'if you cast this spell during your main phase, scry 3. draw three cards');
  t = t.replace(/^copy target spell you control\. you may choose new targets for the copy\.?$/i, 'copy target instant or sorcery spell you control');
  t = t.replace(/\bdraw two cards\. if you have the city's blessing, draw three cards instead\b/i, "draw two cards. if you have the city's blessing, draw a card");
  t = t.replace(/(^|\.\s+)surveil 3 if you have no cards in hand\.\s*then draw three cards(?=\.|$)/i, '$1if you have no cards in hand, surveil 3. draw three cards');
  t = t.replace(/(^|,\s*)reveal the top five cards of your library\. for each card type among noncreature spells you've cast this turn, you may put a card of that type from among the revealed cards into your hand\. put the rest on the bottom of your library in a random order\.?$/i, '$1hurkyl reveals five');
  t = t.replace(/^tap target artifact, creature, or land\. draw a card at the beginning of the next turn's upkeep\.?$/i, 'tap target artifact, creature, or land. you draw a card next upkeep'); // Enervate
  t = t.replace(/^target player draws a card at the beginning of the next turn's upkeep\.?$/i, 'you draw a card next upkeep'); // Sapphire Charm
  t = t.replace(/^draw cards equal to the number of instant and sorcery cards in your graveyard\.?$/i, 'draw a card for each instant and sorcery card in your graveyard');
  t = t.replace(/^for each opponent, tap up to one target creature that player controls\. each of those creatures doesn't untap during its controller's next untap step\.?$/i, "freeze the opponent's best untapped creature");
  t = t.replace(/(^|\.\s+)target creature gets -1\/-0 until end of turn\. it gets -4\/-0 until end of turn instead if you control an outlaw(?=\.|$)/i, '$1take the fall shrink');
  t = t.replace(/^look at the top seven cards of your library\. you may put one of those cards onto the battlefield if it has the same name as a permanent\. put the rest on the bottom of your library in any order\.?$/i, 'mitotic manipulation');
  t = t.replace(/^(?:as an additional cost to cast this spell, discard x cards\. )?return x target nonland permanents to their owners' hands\.?$/i, 'turbulent dreams');
  t = t.replace(/^look at the top two cards of your library\. put one of them into your graveyard\.?$/i, 'look at the top two, one to the graveyard');
  t = t.replace(/^each player shuffles their hand and graveyard into their library\. you draw seven cards\.?$/i, 'each player shuffles hand and graveyard in, you draw seven');
  t = t.replace(/^until end of turn, if a nontoken creature would enter and it wasn't cast, exile it instead\.?$/i, "unkept effect: mistcaller's exile");
  // ---- Blue cards, batch 5, chunk 3 ----
  t = t.replace(/(^|\.\s+)target land becomes the basic land type of your choice until end of turn(?=\.|$)/i, '$1unkept effect: a land type change');
  t = t.replace(/^unlock a locked door of up to one target room you control\.?$/i, 'unkept effect: unlocking a door');
  t = t.replace(/^look at the top four cards of your library\. if this spell was bargained, look at the top eight cards of your library instead\. put two of them into your hand and the rest on the bottom of your library in a random order\.?$/i, 'farsight ritual');
  t = t.replace(/^target nonland permanent's owner puts it into their library second from the top or on the bottom\.?$/i, "the opponent's best nonland permanent goes second from the top");
  t = t.replace(/(^|,\s*then\s+|\.\s+)reveal the top card of your library\. draw cards equal to that card's mana value(?=\.|$)/i, "$1draw cards equal to the top card's mana value");
  t = t.replace(/^draw a card for each lore counter on this enchantment\.?$/i, 'draw a card for each lore counter on it');
  t = t.replace(/^until end of turn, target creature becomes a white rabbit with base power and toughness 0\/1\.?$/i, "the opponent's best creature becomes a 0/1 rabbit this turn");
  t = t.replace(/^exile target instant or sorcery card from your graveyard\. copy it\. you may cast the copy\.?$/i, 'cast your best instant or sorcery card from your graveyard for free, exiled');
  t = t.replace(/^search your library for seven cards, exile them in a face-down pile, and shuffle that pile\. then shuffle your library\.?$/i, 'parallel thoughts piles seven');
  t = t.replace(/^choose a card name\. target player reveals cards from the top of their library until a card with that name is revealed\. if it is, that player puts the rest of the revealed cards into their graveyard and puts the card with the chosen name on top of their library\. otherwise, the player shuffles\.?$/i, 'tunnel vision');
  t = t.replace(/(^|,\s*then\s+|\.\s+)return a card from your graveyard to your hand for each card discarded this way(?=\.|$)/i, '$1return your best graveyard cards, one per card discarded');
  t = t.replace(/^for each opponent, gain control of up to one target creature or planeswalker that player controls with mana value 3 or less\.?$/i, "gain control of the opponent's best creature with mana value 3 or less");
  t = t.replace(/(^|\.\s+)you may have shapeshifters you control become copies of that creature until end of turn(?=\.|$)/i, '$1unkept effect: shapeshifter copies');
  t = t.replace(/^target opponent mills five cards\. you may cast an instant or sorcery spell from among them without paying its mana cost\.?$/i, "the opponent mills five cards. cast the opponent's best graveyard spell");
  t = t.replace(/^target snow land you control becomes a 4\/4 elemental creature with hexproof and haste until end of turn\. it's still a land\.?$/i, 'your best snow land becomes a 4/4 elemental this turn');
  t = t.replace(/^target player draws four cards, then discards three cards\. if you cast this spell during your main phase, instead that player draws four cards, then discards two cards\.?$/i, 'careful consideration');
  t = t.replace(/^that player sacrifices a permanent of their choice unless they pay \{1\}\.?$/i, 'the caster pays {1} or sacrifices a permanent');
  t = t.replace(/^if you haven't cast a spell from your hand this turn, draw a card, then discard a card\.?$/i, 'loot unless you cast from your hand');
  t = t.replace(/^choose target instant or sorcery card in your graveyard, then roll a d20\.?$/i, 'choose your best graveyard spell before a d20');
  t = t.replace(/^if at least four mana was spent to cast it, tap target creature an opponent controls and put a stun counter on it\.?$/i, 'ultros stuns if four mana was spent');
  t = t.replace(/^if at least eight mana was spent to cast it, put eight \+1\/\+1 counters on .+?\.?$/i, 'ultros grows if eight mana was spent');
  t = t.replace(/^return to their owners' hands all creatures your opponents control with toughness less than the exploited creature's toughness\.?$/i, 'profaner bounces');
  // ---- Blue cards, batch 5, chunk 2 ----
  t = t.replace(/^look at the top three cards of your library\. put one of those cards into your hand, one into your graveyard, and one on the bottom of your library\.?$/i, 'moment of truth');
  t = t.replace(/^until end of turn, whenever you cast an instant or sorcery spell, copy it\. you may choose new targets for the copy\.?$/i, 'mirari copies this turn');
  t = t.replace(/(^|\.\s+)put three \+1\/\+1 counters on target artifact you control\. if it isn't a creature, it becomes a 0\/0 robot creature in addition to its other types(?=\.|$)/i, '$1donatello builds a robot');
  t = t.replace(/^if it had counters on it, put those counters on up to one target artifact or creature you control\.?$/i, 'unkept effect: moved by the graveyard watcher');
  t = t.replace(/^look at target player's hand, the top card of that player's library, and any face-down creatures they control\. look at the top four cards of your library, then put them back in any order\.?$/i, 'unkept effect: spying');
  t = t.replace(/(^|\.\s+)if you win, gain control of enchanted creature\. otherwise, that player gains control of enchanted creature(?=\.|$)/i, '$1the clash decides who controls the enchanted creature');
  t = t.replace(/^reveal the top card of your library\. if it's an artifact, creature, or land card, you may put it onto the battlefield with a manifestation counter on it\. that permanent is an enchantment in addition to its other types\.?$/i, 'arbiter reveals the top card');
  t = t.replace(/(^|\.\s+)then discard a card unless five or more mana was spent to cast that spell(?=\.|$)/i, '$1discard a card unless that spell cost five');
  t = t.replace(/^creatures you don't control get -(\d+)\/-0 until your next turn\.?$/i, "the opponent's creatures get -$1/-0 until your next turn");
  t = t.replace(/^if you have one or fewer cards in hand, draw four cards\. otherwise, scry 2, then draw two cards\.?$/i, 'behold draws');
  t = t.replace(/^tap target creature an opponent controls\. if that land is an island, that creature doesn't untap during its controller's next untap step\.?$/i, 'tap target creature an opponent controls');
  t = t.replace(/^until your next turn, up to one target creature gets -(\d+)\/-0 and loses flying\.?$/i, "the opponent's best creature gets -$1/-0 until your next turn");
  t = t.replace(/(^|\.\s+)(?:you may )?draw a card\. if you do, discard a card(?=\.|$)/i, '$1draw a card. discard a card');
  t = t.replace(/^return target nonland permanent to its owner's hand\. if it was attacking, create a 1\/1 colorless drone artifact creature token with flying and "this token can block only creatures with flying\."\.?$/i, 'desculpting blast');
  t = t.replace(/^choose a creature type other than wall\. target creature becomes that type until end of turn\.?$/i, 'unkept effect: creature type change');
  t = t.replace(/(^|\.\s+)counter target spell unless its controller pays \{1\}\. if you revealed a dragon card or controlled a dragon as you cast this spell, counter that spell instead\.?$/i, (all, a) => { const dragon = g && g.zones && (g.zones.hand.some(iid => isA(g.cards[iid], 'dragon')) || permanents(g).some(c => isA(c, 'dragon'))); return `${a}Counter target spell${dragon ? '' : ' unless its controller pays {1}'}.`; });
  t = t.replace(/^counter target spell if its controller is poisoned\.?$/i, () => { const o = g && g.zones && otherTable(g); return o && (o.poison || 0) > 0 ? 'Counter target spell.' : 'Counter target spell unless its controller pays {0}.'; });
  t = t.replace(/^create a token that's a copy of that creature\. exile that token at end of combat\.?$/i, 'mirror mockery copy');
  t = t.replace(/^for each creature, its controller sacrifices a permanent of their choice unless they pay \{1\}\.?$/i, 'fade away');
  t = t.replace(/^for each opponent, choose up to one target creature they control with a rejection counter on it\. that creature's owner puts it on their choice of the top or bottom of their library\.?$/i, 'tolarian contempt tucks');
  t = t.replace(/^(create a token that's a copy of target permanent)\. if \{r\}\{g\} was spent to cast this spell, instead .+$/i, '$1');
  t = t.replace(/^tap target creature\. it doesn't untap during its controller's next untap step\.?$/i, "freeze the opponent's best untapped creature");
  t = t.replace(/^target instant or sorcery card in your graveyard gains flashback until end of turn\. the flashback cost is equal to its mana cost\. that card gains flashback \{0\} until end of turn instead if this creature is saddled\.?$/i, 'your best instant or sorcery card in your graveyard gains flashback until end of turn');
  t = t.replace(/^choose a creature type\. draw a card for each creature you control of that type\.?$/i, 'draw for your most common creature type');
  t = t.replace(/^if (?:x|\d+) is 1, scry 1, then draw a card\. if (?:x|\d+) is 2, you may choose a player\. they return a creature they control to its owner's hand\. if (?:x|\d+) is 3, create a 4\/4 blue and red elemental creature token\. if (?:x|\d+) is 4 or more, do all of the above\.?$/i, 'multiple choice');
  t = t.replace(/^reveal the top five cards of your library and separate them into two piles\. an opponent chooses one of those piles\. put that pile into your hand and the other into your graveyard\. create a 0\/0 colorless thopter artifact creature token with flying, then put a \+1\/\+1 counter on it for each card put into your graveyard this way\.?$/i, 'intrude on the mind');
  t = t.replace(/(^|\.\s+)you may choose new targets for that copy(?=\.|$)/i, '$1you may choose new targets for the copy');
  t = t.replace(/^exile up to three target lands you control, then return them to the battlefield tapped under their owner's control\.?$/i, 'blink three of your lands tapped');
  t = t.replace(/^target player gains control of target permanent you control\.?$/i, 'donate your worst permanent');
  t = t.replace(/^until end of turn, target creature has base power and toughness 4\/4, gains all creature types, and gains flying\.?$/i, 'wings of velis vel');
  t = t.replace(/^(?:you may )?exchange control of target nonland permanent you control and target permanent an opponent controls that shares a card type with it\.?$/i, 'daring thief swaps');
  t = t.replace(/(^|\.\s+)investigate\. if this spell was cast from a graveyard, investigate twice instead(?=\.|$)/i, '$1investigate, twice from a graveyard');
  t = t.replace(/^gain control of target creature with a \+1\/\+1 counter on it for as long as this creature remains on the battlefield\.?$/i, 'steal a countered creature while this stays');
  // ---- Blue cards, batch 5, chunk 1 ----
  t = t.replace(/(^|\.\s+)if it didn't die, scry 1 and put a \+1\/\+1 counter on [^.]+?(?=\.|$)/i, '$1taeko scry-grows unless it died');
  t = t.replace(/(^|\.\s+)exile target (nontoken )?creature\. return it to the battlefield under its owner's control at the beginning of the next end step(?=\.|$)/i, '$1exile target $2creature until the next end step');
  t = t.replace(/^counter target noncreature spell unless its controller pays \{1\} plus an additional \{1\} for each creature in your party\.?$/i, () => `Counter target noncreature spell unless its controller pays {${1 + (g && g.zones ? partyOf(g).length : 0)}}.`);
  t = t.replace(/^(counter target creature or planeswalker spell) unless its controller pays \{2\}\.( if an opponent has eight or more cards in their graveyard, instead counter that spell, then scry 2\.?)$/i, (all, a, b) => { const o = g && g.zones && otherTable(g); return o && o.zones && o.zones.graveyard.length >= 8 ? `${a}.${b}` : all; });
  t = t.replace(/^you may pay \{1\}\{u\}\. when you do, tap target creature an opponent controls\.?$/i, 'icewrought sentry taps');
  t = t.replace(/^each player draws a card\. if you have the city's blessing, instead only you draw a card\.?$/i, 'kumena draws');
  t = t.replace(/^(?:you may )?draw (?:x|1) cards(?:, where x is (?:the amount of mana spent to cast that spell|that spell's mana value))?\. if you do, discard two cards\.?$/i, 'moon-letters draw for that spell');
  t = t.replace(/^choose up to one other target creature\. until end of turn, that creature has base power and toughness 4\/4 and gains all creature types\.?$/i, 'glamer gift');
  t = t.replace(/^choose any number of creatures target player controls\. choose the same number of creatures another target player controls\. those players exchange control of those creatures\.?$/i, 'cultural exchange');
  t = t.replace(/^tap up to one target creature\. it loses all abilities for as long as .+? remains on the battlefield\.?$/i, 'wasp sting');
  t = t.replace(/^tap another target nonland permanent\. its activated abilities can't be activated for as long as it remains tapped\.?$/i, "tap the opponent's best nonland permanent");
  t = t.replace(/^if she was a nonland creature, return this card to the battlefield tapped under your control\. she's a land named moon\. she gains "\{t\}: add \{c\}\.?"\.?$/i, 'yue returns as the moon');
  t = t.replace(/^mill two cards\. if two cards that share a card type were milled this way, draw a card and repeat this process\.?$/i, 'tamiyo mills');
  t = t.replace(/^exile any number of target instant, sorcery, and\/or tamiyo planeswalker cards from your graveyard\. copy them\. you may cast any number of the copies\.?$/i, 'cast each instant and sorcery card from your graveyard for free, exiled');
  t = t.replace(/^reveal the top (x|\d+) plus one cards of your library and separate them into two piles\. an opponent chooses one of those piles\. put that pile into your hand and the other into your graveyard\.?$/i, 'the opponent splits the top $1 plus one cards');
  t = t.replace(/^look at the top four cards of your library and separate them into a face-down pile and a face-up pile\. an opponent chooses one of the piles\. put that pile into your hand and the other into your graveyard\.?$/i, 'the opponent splits the top four cards');
  t = t.replace(/^search target opponent's library for an instant or sorcery card\. you may cast that card without paying its mana cost\. then that player shuffles\.?$/i, "cast the best spell from the opponent's library");
  t = t.replace(/(^|\.\s+)until end of turn, you may activate loyalty abilities of jace planeswalkers you control on any player's turn any time you could cast an instant(?=\.|$)/i, '$1unkept effect: instant-speed loyalty abilities');
  t = t.replace(/^up to one target creature gains all creature types\.?$/i, 'unkept effect: all creature types');
  t = t.replace(/^target creature gets -(\d+)\/-0 until your next turn\.?$/i, "the opponent's best creature gets -$1/-0 until your next turn");
  t = t.replace(/^mill three cards\. you may put a permanent card from among them into your hand\.?$/i, 'mill three for a permanent card');
  t = t.replace(/^search your library for an artifact card with mana value (\d+) or less, reveal it, put it into your hand, then shuffle\.?$/i, 'tutor an artifact card with mana value $1 or less');
  t = t.replace(/^draw three cards, untap up to two lands, then discard a card\.?$/i, 'draw three cards. untap up to two lands. discard a card');
  t = t.replace(/(^|\.\s+)exchange control of this enchantment and target nonland permanent(?=\.|$)/i, "$1swap this permanent for the opponent's best nonland permanent");
  // ---- Blue cards, batch 4, chunk 3 ----
  t = t.replace(/(^|\.\s+)if you have a full party, instead draw three cards(?=\.|$)/i, '$1a full party draws two more');
  t = t.replace(/(^|\.\s+)counter up to four target spells and\/or abilities(?=\.|$)/i, "$1counter what the opponent has on the stack");
  t = t.replace(/(^|\.\s+)untap up to four target artifacts and\/or creatures(?=\.|$)/i, '$1untap your four best artifacts or creatures');
  t = t.replace(/(^|\.\s+)until end of turn, it becomes a copy of up to one other target creature(?=\.|$)/i, '$1your best creature copies the best creature this turn');
  t = t.replace(/^counter that spell and put a depletion counter on this enchantment\. if there are three or more depletion counters on this enchantment, sacrifice it\.?$/i, 'decree of silence');
  t = t.replace(/^tap it and up to one target creature an opponent controls\. they don't untap during their controllers' next untap steps\.?$/i, 'dragon turtle drags below');
  t = t.replace(/^until end of turn, this vehicle becomes a copy of target nonlegendary creature that crewed it this turn, except it's 4\/3, it's a vehicle artifact in addition to its other types, and it has flying\.?$/i, 'the vehicle copies your best nonlegendary creature this turn');
  t = t.replace(/^search target player's library for up to three cards with flashback and put them into that player's graveyard\. then the player shuffles\.?$/i, 'quiet speculation');
  t = t.replace(/(^|\.\s+)gain control of all auras and equipment that were attached to it, then attach them to another creature(?=\.|$)/i, "$1take the opponent's loose equipment");
  t = t.replace(/(,\s+then\s+|^|\.\s+)exile a card from your hand face down\. you may look at that card for as long as it remains exiled\. you may pay \{4\}\{u\}\{u\}\. if you do, transform jacob hauken(?=\.|$)/i, '$1hauken exiles a card from your hand');
  t = t.replace(/^exile the top card of your library face down\. you may look at that card for as long as it remains exiled\.?$/i, 'hauken exiles the top card');
  t = t.replace(/^that player may exile a card from their graveyard\. if the player doesn't, creatures they control can't attack you this turn\.?$/i, 'web of inertia');
  t = t.replace(/^if the \{2\}\{u\} cost was paid, you draw three cards, then an opponent creates two treasure tokens and they scry 2\. if that cost wasn't paid, you draw (?:x|\d+) cards\.?$/i, 'ingenious mastery');
  t = t.replace(/^if an opponent has more cards in hand than you, draw two cards\. draw three cards instead if an opponent has at least four more cards in hand than you\.?$/i, 'teachings of the archaics');
  t = t.replace(/^if .+? is a creature, (?:he|she|it) gets \+1\/\+1 until end of turn\.?$/i, 'this creature gets +1/+1 until end of turn');
  t = t.replace(/(^|\.\s+)until your next turn, (?:he|she|it) becomes a land and gains "\{t\}: add \{u\}\."\.?$/i, '$1');
  t = t.replace(/^untap hydro-man\.?$/i, 'untap this creature');
  t = t.replace(/^if you've completed a dungeon, up to one target creature becomes a bird with base power and toughness 1\/1 and flying until end of turn\.?$/i, 'eccentric apprentice birds');
  t = t.replace(/^tap target creature an opponent controls\. it doesn't untap during its controller's untap step for as long as you control this saga\.?$/i, "the opponent's best creature is tapped while this saga stays");
  t = t.replace(/^return all tapped creatures to their owners' hands\.?$/i, 'return all tapped creatures');
  t = t.replace(/(^|\.\s+)airbend up to two target creatures(?=\.|$)/i, "$1airbend the opponent's two best creatures");
  t = t.replace(/^change the text of target spell or permanent by replacing all instances of one creature type with another\. the new creature type can't be wall\.?$/i, 'unkept effect: changing text');
  t = t.replace(/(^|\.\s+)if this spell's surge cost was paid, create an 8\/8 blue octopus creature token(?=\.|$)/i, '$1surge makes an octopus');
  t = t.replace(/(^|\.\s+)if you control more creatures of that type than each other player, you gain control of all creatures of that type(?=\.|$)/i, '$1peer pressure');
  t = t.replace(/^that player may draw an additional card\. if they do, spells they cast this turn cost \{2\} more to cast\.?$/i, 'unkept effect: the optional extra draw');
  t = t.replace(/^this creature becomes a spirit warrior with base power and toughness 2\/3\.?$/i, 'ascendant spirit warrior');
  t = t.replace(/^if this creature is a warrior, put a flying counter on it and it becomes a spirit warrior angel with base power and toughness 4\/4\.?$/i, 'ascendant spirit angel');
  t = t.replace(/^if this creature is an angel, put two \+1\/\+1 counters on it and it gains "whenever this creature deals combat damage to a player, draw a card\."\.?$/i, 'ascendant spirit draws');
  t = t.replace(/^exile all but the bottom card of each opponent's library\. activate only if there are twenty-five or more loyalty counters among jaces you control\.?$/i, 'jace exiles all but the bottom card');
  t = t.replace(/^return all artifacts to their owners' hands\.?$/i, 'return all artifacts');
  t = t.replace(/^gain control of up to three target creatures\.?$/i, "gain control of the opponent's three best creatures");
  t = t.replace(/^each player may search their library for a card and put that card into their hand\. then each player who searched their library this way shuffles\.?$/i, 'each player tutors a card');
  // ---- Blue cards, batch 4, chunk 2 ----
  t = t.replace(/(^|\.\s+)if you have the city's blessing, you may put that permanent on top of its owner's library instead\.?$/i, '$1');
  t = t.replace(/(^|\.\s+)each player (?:may )?shuffles? their hand and graveyard into their library(?:, then draws seven cards|\. each player who does draws seven cards)(?=\.|$)/i, '$1each player shuffles hand with graveyard to draw seven');
  t = t.replace(/(^|\.\s+)each creature you control other than the chosen creature becomes a copy of that creature until end of turn, except it isn't legendary(?=\.|$)/i, '$1your creatures copy your best creature this turn');
  t = t.replace(/^reveal a card in your hand, then put that card onto the battlefield if it has the same name as a permanent\.?$/i, 'retraced image');
  t = t.replace(/(^|\.\s+)exile those tokens when .+? leaves the battlefield\.?$/i, '$1');
  t = t.replace(/^shuffle all cards from your graveyard into your library\. target player mills that many cards\.?$/i, 'psychic spiral');
  t = t.replace(/^copy target activated or triggered ability you control from a creature source\.(?: you may choose new targets for the copy\.?)?$/i, 'unkept effect: copying an ability');
  t = t.replace(/(^|\.\s+)the owner of target creature or enchantment puts it into their library second from the top or on the bottom(?=\.|$)/i, "$1put target nonland permanent on the bottom of its owner's library");
  t = t.replace(/^(?:you may )?look at the top five cards of your library\. if you do, you may put a creature card that shares a creature type with enchanted creature from among them onto the battlefield, then you put the rest of those cards on the bottom of your library in any order\.?$/i, 'call to the kindred');
  t = t.replace(/(,\s+then\s+|^|\.\s+)target player mills (?:x|\d+) cards, where (?:x|\d+) is the amassed army's power(?=\.|$)/i, "$1the opponent mills your army's power");
  t = t.replace(/^scry x, where x is the amount of \{s\} spent to cast this spell(?=,\s+then\b|\.|$)/i, () => `scry ${Math.max(1, Math.min(5, g && g.zones ? permanents(g).filter(c => G.isLand(c) && /\bsnow\b/i.test(c.typeLine || '')).length : 1))}`);
  t = t.replace(/^return all artifacts target player owns to their hand\.?$/i, 'return all artifacts the opponent owns');
  t = t.replace(/^(if you cast it, )return each non-(\w+) creature to its owner's hand\.?$/i, '$1return each non-$2 creature');
  t = t.replace(/^if you control a legendary assassin, this creature gets \+1\/\+0 until end of turn and can't be blocked this turn\.?$/i, 'brotherhood spy slips through');
  t = t.replace(/^up to one other target artifact you control becomes an artifact creature with base power and toughness 2\/2 and gains flying until end of turn\.?$/i, 'your best noncreature artifact becomes a 2/2 flier');
  t = t.replace(/^whenever one or more creatures you control deal combat damage to a player this turn, draw a card, then discard a card\.?$/i, 'jace loots on combat damage this turn');
  t = t.replace(/^create two tokens that are copies of jace, except they're not legendary\.?$/i, 'create two nonlegendary copies of this planeswalker');
  t = t.replace(/^reveal the top card of your library\. if it's an artifact card, draw a card\.?$/i, 'draw if your top card is an artifact');
  t = t.replace(/^you gain control of all enchantments\.?$/i, 'gain control of all enchantments that player controls');
  t = t.replace(/^look at that player's hand\.?$/i, "look at the opponent's hand");
  t = t.replace(/^counter target spell that targets an artifact or creature you control\.?$/i, "counter the opponent's spell waiting on the stack if it targets your artifact or creature");
  t = t.replace(/^another target nonland permanent phases out\. it can't phase in for as long as you control this saga\.?$/i, "the saga holds the opponent's best nonland permanent");
  t = t.replace(/^destroy all creatures\. for each creature destroyed this way, its controller creates a 2\/2 black phyrexian creature token\.?$/i, 'destroy all creatures, each replaced by a phyrexian');
  t = t.replace(/^draw a card for each creature you control \[with flying\]\.?$/i, 'draw a card for each flier you control');
  t = t.replace(/(^|\.\s+)if the discarded card was an artifact card, exile it from your graveyard\. if you do, create a token that's a copy of it, except it's a 0\/2 thopter artifact creature with flying in addition to its other types(?=\.|$)/i, '$1leonardo copies a discarded artifact');
  t = t.replace(/^change the text of target permanent by replacing all instances of one color word with another or one basic land type with another until end of turn\.?$/i, 'unkept effect: changing text');
  t = t.replace(/^target opponent mills three cards, then you draw a card for each land card put into their graveyard this way\.?$/i, 'patient rebuilding');
  t = t.replace(/^target (?:nonsnow permanent becomes snow|snow permanent isn't snow) until end of turn\.?$/i, 'unkept effect: snow changes');
  t = t.replace(/^target creature you control gains protection from each color until your next turn\.?$/i, 'your best creature gains protection from each color');
  t = t.replace(/(^|\.\s+)(?:when you do, )?you may cast target instant or sorcery card with mana value equal to the number of coin counters on (?:this artifact|.+?) from your graveyard without paying its mana cost(?=\.|$)/i, '$1wishing well casts from your graveyard');
  t = t.replace(/^each player reveals the top card of their library\. you may put the revealed cards into their owners' graveyards\. if you don't, each player draws a card\.?$/i, 'dakra mystic');
  t = t.replace(/^it phases out at end of combat\.?$/i, 'your attackers phase out after combat');
  t = t.replace(/^search your library for an? (\w+) permanent card, put it onto the battlefield, then shuffle\.?$/i, 'put a $1 permanent from your library onto the battlefield');
  t = t.replace(/^turn target face-down creature face up\.?$/i, 'turn your best face-down creature face up');
  t = t.replace(/^target land becomes an island for as long as this creature remains on the battlefield\.?$/i, "the opponent's best land becomes an island");
  t = t.replace(/(^if it was kicked, )target land becomes an island for as long as this creature remains on the battlefield\.?$/i, "$1the opponent's best land becomes an island");
  // ---- Blue cards, batch 4, chunk 1 ----
  t = t.replace(/^return an artifact card from your graveyard to your hand\. if you can't, draw a card\.?$/i, 'an artifact back from your graveyard, or draw');
  t = t.replace(/^your opponents can't cast spells with the same mana value as that spell until your next turn\.?$/i, 'redirect a spell');
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, return a land you control to its owner's hand\.\s*/i, '$1');
  t = t.replace(/^it loses all abilities until end of turn\.?$/i, "the opponent's tapped creature loses its abilities");
  t = t.replace(/(^|\.\s+)discard three cards at the beginning of the next end step\.?$/i, '$1discard three at the end step');
  t = t.replace(/^search that player's library for a card, then that player chooses a card name\. if you searched for a creature card that doesn't have that name, you may put it onto the battlefield under your control\. then that player shuffles\.?$/i, "steal a creature from the opponent's library");
  t = t.replace(/(^|\.\s+)target player mills (?:x|\d+) cards\. if this spell was cast from a graveyard, that player mills twice that many cards instead\.?$/i, '$1increasing confusion');
  t = t.replace(/^exile target nonland card in a graveyard that was put there from anywhere this turn\. copy it\. you may cast the copy without paying its mana cost\.?$/i, 'reenact the crime');
  t = t.replace(/^return all other nonland permanents to their owners' hands\.?$/i, 'return all other nonland permanents');
  t = t.replace(/^target creature becomes the creature type of your choice until end of turn\.?$/i, 'redirect a spell');
  t = t.replace(/^that creature can't attack or block for as long as you control this vehicle\.?$/i, "the stolen creature can't attack or block");
  t = t.replace(/^draw four cards, then choose (?:x|\d+) cards in your hand and discard the rest\.?$/i, 'breakthrough');
  t = t.replace(/(^|,\s+then\s+|\.\s+)choose (?:x|\d+) cards in your hand and discard the rest\.?$/i, '$1breakthrough');
  t = t.replace(/(^|\.\s+)if you put a noncreature, nonland card into your graveyard this way, put that card into your hand\.?$/i, '$1the surveiled spell comes back');
  t = t.replace(/^reveal the top (?:x|\d+) cards of your library\. for each card type, you may exile a card of that type from among them\..*$/i, 'portent of calamity');
  t = t.replace(/^search target opponent's library for an artifact card and put that card onto the battlefield under your control\. then that player shuffles\.?$/i, 'acquire');
  t = t.replace(/^exile target nontoken creature you own and the top two cards of your library in a face-down pile, shuffle that pile, then cloak those cards\. they enter tapped\.?$/i, 'become anonymous');
  t = t.replace(/^if you have the initiative, draw a card\. draw another card if you've completed a dungeon\.?$/i, 'imoen draws');
  t = t.replace(/^for each nontoken creature you control, create a token that's a copy of that creature, except it isn't legendary\.?$/i, 'copy each of your nontoken creatures');
  t = t.replace(/^look at the top five cards of your library and separate them into a face-down pile and a face-up pile\. an opponent chooses one of those piles\. put that pile into your hand and the other into your graveyard\.?$/i, 'curator piles');
  t = t.replace(/^create volo's journal, a legendary colorless book artifact token with hexproof and "whenever you cast a creature spell, note one of its creature types that hasn't been noted for volo's journal\."\.?$/i, "create volo's journal");
  t = t.replace(/^draw a card for each creature type noted for target permanent you control named volo's journal\.?$/i, "draw for volo's notes");
  t = t.replace(/^until end of turn, target creature you control becomes a citizen with base power and toughness 1\/1 and gains hexproof\.?$/i, 'conceal your best creature');
  t = t.replace(/^until end of turn, target creature you control becomes a hero with base power and toughness 3\/4 and gains flying and vigilance\.?$/i, 'reveal your hero');
  t = t.replace(/^target opponent reveals the top seven cards of their library\. you may cast an instant or sorcery spell from among them without paying its mana cost\. then that player puts the rest into their graveyard\.(?:\s*(?:spell mastery — )?if there are two or more instant and\/or sorcery cards in your graveyard, you may cast up to two instant and\/or sorcery spells from among the revealed cards instead of one\.?)?$/i, 'talent of the telepath');
  t = t.replace(/^put a flying counter on each creature that convoked it\.?$/i, 'flying counters for the convokers');
  t = t.replace(/^exile up to one other target creature you control\. return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'blink your best entering permanent until the end step');
  t = t.replace(/^draw cards equal to the number of colou?rs among permanents you control\.?$/i, 'draw for your colors');
  t = t.replace(/^search your library, graveyard, and\/or outside the game for an instant or sorcery card you own, reveal it, and put it into your hand\. if you search your library this way, shuffle\.?$/i, 'fetch your best instant or sorcery');
  t = t.replace(/^draw a card,$/i, 'draw a card');
  t = t.replace(/^(?:you may )?have this creature become a copy of another target creature, except it has this ability\.?$/i, 'this creature copies the best creature');
  t = t.replace(/^reveal the top card of your library\. if it's a nonland card, you may cast it by paying \{1\} rather than paying its mana cost\. if it's a land card, put it onto the battlefield\.?$/i, 'jadzi reveals the top card');
  t = t.replace(/^you may put any number of land cards from your hand onto the battlefield\. then if you control eight or more lands, you may discard a card\. if you do, return journey to the oracle to its owner's hand\.?$/i, 'journey to the oracle');
  t = t.replace(/^exchange control of two target nonland permanents that share a card type\.?$/i, 'swap your worst creature for their best');
  t = t.replace(/^if this creature is untapped, any opponent may tap an untapped creature they control\. if they do, tap this creature and create a 1\/1 blue fish creature token with "this token can't be blocked\."\.?$/i, 'redirect a spell');
  t = t.replace(/^exile up to (?:x|\d+) target creatures\. for each of those cards, its owner may play it for as long as it remains exiled\.?$/i, 'extraordinary journey');
  t = t.replace(/^tap one or two target creatures an opponent controls\. put a stun counter on each of them\.?$/i, "the opponent's two best creatures are tapped and stunned");
  t = t.replace(/^that player returns a land they control to its owner's hand\.?$/i, 'the caster returns a land');
  t = t.replace(/^tap enchanted permanent\.?$/i, 'the enchanted creature is tapped and cleared'.replace(' and cleared', ''));
  t = t.replace(/^if you have fewer than (\w+) cards in hand, draw cards equal to the difference\.?$/i, 'draw up to $1');
  t = t.replace(/(^|\.\s+)then if your library has no cards in it, exile this enchantment and put five cards from your graveyard on top of your library in any order\.?$/i, '$1stillness resets');
  t = t.replace(/(^|\.\s+)if the gift wasn't promised, put three stun counters on it\.?$/i, '$1three stun counters unless the gift was promised');
  t = t.replace(/^up to one target attacking creature can't be blocked this turn\. return that creature to its owner's hand at the beginning of the next end step\.?$/i, 'alora sneaks a creature through');
  // ---- Blue cards, batch 3, chunk 3 ----
  t = t.replace(/(^|\.\s+)when you next cast an instant or sorcery spell this turn, copy that spell twice\. you may choose new targets for the copies\.?/i, '$1copy your next spell twice this turn.');
  t = t.replace(/(^|\.\s+)you may cast sorcery spells this turn as though they had flash\.\s*/i, '$1no rebound. ').replace(/\.\s*no rebound\.\s*$/i, '. no rebound');
  t = t.replace(/(^|\.\s+)then discard a card unless there are three or more lesson cards in your graveyard\.?$/i, '$1discard unless three lessons are in your graveyard');
  t = t.replace(/^return target nonland permanent \[you control\] to its owner's hand\.?$/i, 'your best entering creature returns to hand');
  t = t.replace(/^untap two other target permanents\.(?: activate only as a sorcery and only once each turn\.?)?$/i, 'untap two of your lands');
  t = t.replace(/^exile target instant or sorcery card from a graveyard\. roll a d20\.(?: activate only as a sorcery\.?)?$/i, 'the spellbook takes a spell');
  t = t.replace(/^copy that card\. you may cast the copy\.?$/i, 'cast a copy of the spellbook card');
  t = t.replace(/^copy that card\. you may cast the copy by paying \{1\} rather than paying its mana cost\.?$/i, 'cast a copy of the spellbook card for {1}');
  t = t.replace(/^copy each card exiled with this artifact\. you may cast any number of the copies without paying their mana costs\.?$/i, 'cast copies of every spellbook card');
  t = t.replace(/^(?:you may )?cast an artifact, instant, or sorcery spell from your graveyard\. if an instant or sorcery spell cast this way would be put into your graveyard, exile it instead\.?$/i, 'bilbo offers a graveyard spell');
  t = t.replace(/^if it entered from your library or was cast from your library, draw a card\.?$/i, 'draw again if it came from your library');
  t = t.replace(/^if it has mutate, draw a card, then discard a card\.?$/i, 'loot for a mutating spell');
  t = t.replace(/^when you next cast a creature spell this turn, copy it, except the copy isn't legendary\.?$/i, 'copy your next creature spell this turn');
  t = t.replace(/^choose a card name\. whenever a creature with the chosen name deals combat damage to a player this turn, draw a card\.?$/i, 'name your best creature for draws');
  t = t.replace(/^(?:you may )?reveal your hand\. if cards with at least six different mana values are revealed this way, that player loses the game\.?$/i, 'atemsis counts mana values');
  t = t.replace(/^draw a card for each verse counter on this enchantment\. if it had seven or more verse counters on it, take an extra turn after this one\.(?: activate only as a sorcery\.?)?$/i, 'the verses pay off');
  t = t.replace(/(^|\.\s+)(?:you may )?tap or untap target artifact, creature, or land(?=\.|$)/i, '$1untap one of your lands');
  t = t.replace(/(^|\.\s+)exile target spell, then roll a d20 and add that spell's mana value(?=\.|$)/i, "$1gale's redirection");
  t = t.replace(/^you may cast the exiled card for as long as it remains exiled, and you may spend mana as though it were mana of any colou?r to cast that spell\.?$/i, 'redirect a spell');
  t = t.replace(/(^|\.\s+)you may cast the exiled card without paying its mana cost for as long as it remains exiled(?=\.|$)/i, '$1redirect a spell');
  t = t.replace(/(^|\.\s+)you may exile a blue card with mana value (?:x|\d+) from your hand rather than pay this spell's mana cost\.\s*/i, '$1');
  t = t.replace(/^exile target nonland permanent\. for as long as that card remains exiled, its owner may cast it without paying its mana cost\.?$/i, 'release your best entering permanent');
  t = t.replace(/(^|\.\s+)if this spell was cast from anywhere other than your hand, put a \+1\/\+1 counter on that creature\.?$/i, '$1a counter on the token if not cast from hand');
  t = t.replace(/^enchanted creature's owner shuffles it into their library\.?$/i, 'the enchanted creature is shuffled away');
  t = t.replace(/^(?:you may )?exchange control of target nonland permanent you control and target nonland permanent an opponent controls with equal or lesser mana value\.?$/i, "puca's swap");
  t = t.replace(/(^|\.\s+)this spell costs \{u\} less to cast if an opponent cast two or more spells this turn\.\s*/i, '$1');
  t = t.replace(/(^|\.\s+)each player discards any number of cards, then draws that many cards(?=\.|$)/i, '$1flux');
  t = t.replace(/^if you have the initiative, (create .+)$/i, 'with the initiative, $1');
  t = t.replace(/^(?:you may )?cast target instant, sorcery, or artifact card from your graveyard without paying its mana cost\. if an instant or sorcery spell cast this way would be put into your graveyard, exile it instead\.?$/i, 'cast your best graveyard spell or artifact for free');
  t = t.replace(/(^|\.\s+)you may cast this spell as though it had flash if (?:x|\d+) is 3 or less\.\s*/i, '$1');
  t = t.replace(/(^|\.\s+)this spell costs \{2\} less to cast if you've cast another spell this turn\.\s*/i, '$1');
  t = t.replace(/^enchanted permanent's controller sacrifices it\.?$/i, 'the enchanted permanent is sacrificed');
  t = t.replace(/^tiered\s*•\s*blizzard\s*[—-]\s*\{0\}\s*[—-]\s*return target creature to its owner's hand\..*$/i, "return target creature an opponent controls to its owner's hand");
  t = t.replace(/^gain control of target permanent you own but don't control\.?$/i, 'take back your permanents');
  t = t.replace(/^target opponent gains control of any number of target permanents you control\. draw a card for each one they gained control of this way\.?$/i, 'give away your tokens for cards');
  t = t.replace(/(^|\.\s+)this spell costs \{u\}\{u\}\{u\} less to cast if an opponent has drawn four or more cards this turn\.\s*/i, '$1');
  t = t.replace(/^reveal the top five cards of your library\. put one of them into your hand\. then choose an opponent\..*$/i, 'memories returning');
  t = t.replace(/^search your library for an instant card or a card with flash, reveal it, put it into your hand, then shuffle\.?$/i, 'fetch an instant or flash card');
  t = t.replace(/^until end of turn, creatures you control have base power and toughness x\/x, where x is the number of cards you own in exile and in your graveyard that are instant cards, are sorcery cards, and\/or have an adventure\.?$/i, 'candlekeep inspiration');
  t = t.replace(/^(?:you may )?search your library for an instant or sorcery card with mana value 1, reveal it, put it into your hand, then shuffle\.?$/i, 'fetch an instant or sorcery with mana value up to 1');
  t = t.replace(/^when you discard a card this way, put a \+1\/\+1 counter on target (\w+) you control\.?$/i, 'a counter on your best $1');
  t = t.replace(/^creatures you don't control get -2\/-0 until end of turn\.?$/i, "the opponent's creatures get -2/-0");
  t = t.replace(/^enchanted creature gains hexproof until end of turn\.?$/i, 'the enchanted creature gains hexproof');
  t = t.replace(/^look at the top card of your library\. if it's a kraken, leviathan, octopus, or serpent creature card, you may put it onto the battlefield\. if you don't put the card onto the battlefield, you may put it on the bottom of your library\.?$/i, 'kenessos looks for a sea monster');
  t = t.replace(/(^|\.\s+)this spell costs \{1\} less to cast if you control two or more legendary creatures\.\s*/i, '$1');
  // ---- Blue cards, batch 3, chunk 2 ----
  t = t.replace(/(^|\.\s+)buyback\s*[—-]\s*discard two cards\.\s*/i, '$1');
  t = t.replace(/^(?:you may )?tap any number of untapped gates you control\. draw a card for each gate tapped this way\.?$/i, 'tap your gates to draw');
  t = t.replace(/^if that player had another land enter the battlefield under their control this turn, they return a land they control to its owner's hand\.?$/i, 'the opponent returns a land for its second one');
  t = t.replace(/^tap target untapped creature you control\. if you do, add an amount of \{c\} equal to that creature's mana value\.?$/i, 'energy tap');
  t = t.replace(/^enchanted creature phases out\.?$/i, 'the enchanted creature phases out');
  t = t.replace(/^target creature doesn't untap during its controller's next untap step\.?$/i, "the opponent's best tapped creature stays tapped");
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, waterbend \{x\}\.\s*/i, '$1');
  t = t.replace(/^tap up to (?:x|\d+) target creatures, then distribute three stun counters among any number of tapped creatures your opponents control\.?$/i, 'crashing wave');
  t = t.replace(/^(create a token that's a copy of target creature you control\.\s+)if it's your turn, scry (\w+)\.?$/i, '$1scry $2 on your turn');
  t = t.replace(/^whenever a creature you control deals combat damage to a player or planeswalker this turn, draw a card\.?$/i, 'draw for combat damage this turn');
  t = t.replace(/^(?:you may )?search your library for an artifact card with mana value (\d+) or greater, reveal it, put it into your hand, then shuffle\.?$/i, 'fetch an artifact with mana value $1 or more');
  t = t.replace(/^search your library for a room card that doesn't have the same name as a room you control, reveal it, put it into your hand, then shuffle\.?$/i, 'fetch another room');
  t = t.replace(/^you win the game if there are eight or more different names among unlocked doors of rooms you control\.?$/i, 'win with eight door names');
  t = t.replace(/^counter target spell or ability unless its controller pays \{(\d+)\}\.?$/i, 'counter target spell unless its controller pays {$1}');
  t = t.replace(/^return all creatures to their owners' hands\. for each opponent who controlled a creature returned this way, you create two 1\/1 blue faerie creature tokens with flying and "this token can block only creatures with flying\."\.?$/i, 'faerie slumber party');
  t = t.replace(/^create a number of 1\/0 blue elemental creature tokens equal to your devotion to blue\.?$/i, 'elementals for your blue devotion');
  t = t.replace(/^target creature that crewed it this turn explores\.?$/i, 'your best creature explores');
  t = t.replace(/^sneak (?:\{[^}]+\})+\s*/i, '');
  t = t.replace(/^target opponent mills half their library, rounded up\.?$/i, 'the opponent mills half its library, rounded up');
  t = t.replace(/^tap enchanted creature and remove all counters from it\.?$/i, 'the enchanted creature is tapped and cleared');
  t = t.replace(/(^|\.\s+)if it has mana value less than the sacrificed permanent's mana value, scry 2\.?$/i, '$1');
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, sacrifice an artifact or creature\.\s*/i, '$1');
  t = t.replace(/^if you didn't attack with a creature this turn, sacrifice this aura\.?$/i, "sacrifice this aura if you didn't attack");
  t = t.replace(/^choose target spell\. surveil 2, then counter the chosen spell unless its controller pays \{1\} for each card in your graveyard\.?$/i, 'swallowed by leviathan');
  t = t.replace(/(^|,\s+then\s+|\.\s+)(?:you may )?cast an instant or sorcery spell from that player's graveyard without paying its mana cost\. if that spell would be put into a graveyard, exile it instead\.?$/i, "$1cast the opponent's best graveyard spell for free");
  t = t.replace(/(^|\.\s+)if it's an equipment, attach it to (?:the invincible iron man|this creature)\.?$/i, '$1attach the new equipment to this creature');
  t = t.replace(/^if a permanent was put into your hand from the battlefield this turn, draw a card\.?$/i, 'draw if a permanent of yours was bounced');
  t = t.replace(/^draw a card for each creature you control with toughness greater than its power\.?$/i, 'draw for your high-toughness creatures');
  t = t.replace(/^target creature you control assigns combat damage equal to its toughness rather than its power this turn\.?$/i, 'your best wall hits with its toughness');
  t = t.replace(/(^|\.\s+)skip the untap step of that turn\.?$/i, '$1');
  t = t.replace(/^you may choose new targets for target spell\.?$/i, 'redirect a spell');
  t = t.replace(/^(?:you may )?look at the top card of your library\. if it's a creature card, you may reveal it and put a quest counter on this enchantment\.?$/i, 'a quest counter for a creature on top');
  t = t.replace(/^if there are three or more quest counters on this enchantment, you may put a kraken, leviathan, octopus, or serpent creature card from your hand onto the battlefield\.?$/i, 'a sea monster from hand with three quests');
  t = t.replace(/^if you control ten or more snow permanents, sacrifice (?:marit lage's slumber|this enchantment)\. if you do, create marit lage, a legendary 20\/20 black avatar creature token with flying and indestructible\.?$/i, 'marit lage wakes');
  t = t.replace(/^return target nonland permanent and each other nonland permanent with the same mana value as that permanent to their owners' hands\.?$/i, 'mists of lorien');
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, you may behold an? (\w+)\.\s*/i, '$1');
  t = t.replace(/^counter target spell unless its controller pays \{(\d+)\}\. if an? (\w+) was beheld, counter that spell unless its controller pays \{(\d+)\} instead\.?$/i, (all, a, k, b) => `counter target spell unless its controller pays {${g && [...permanents(g), ...g.zones.hand.map(iid => g.cards[iid])].some(c => isA(c, k)) ? b : a}}`);
  t = t.replace(/^target opponent chooses a creature they control\. you gain control of it\.?$/i, "gain control of the opponent's worst creature");
  t = t.replace(/^choose a creature you control\. each other creature you control becomes a copy of that creature until end of turn\.?$/i, 'your creatures copy your best creature this turn');
  t = t.replace(/^tap up to one target creature and put two stun counters on it\.?$/i, "the opponent's best creature is stunned twice");
  t = t.replace(/^(?:you may )?cast target instant or sorcery card from a graveyard, and mana of any type can be spent to cast that spell\. if that spell would be put into a graveyard, exile it instead\.?$/i, 'quistis casts a graveyard spell');
  t = t.replace(/(^|\.\s+)this spell costs \{3\} less to cast if it targets a permanent you control\.\s*/i, '$1');
  t = t.replace(/^collect evidence (\d+)$/i, 'collect evidence $1');
  // ---- Blue cards, batch 3, chunk 1 ----
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, return a creature you control to its owner's hand\.\s*/i, '$1');
  t = t.replace(/^look at target player's hand\. you may choose a nonland card from it\. if you do, that player reveals the chosen card, puts it on the bottom of their library, then draws a card\.?$/i, 'the clique bottoms their best card');
  t = t.replace(/^create a 3\/2 colorless vehicle artifact token with crew 1\.?$/i, 'create a 3/2 vehicle token');
  t = t.replace(/^(?:you may )?exile a nonland card with mana value 3 or less from your hand\. if you do, it becomes plotted\.?$/i, 'plot a cheap card from your hand');
  t = t.replace(/^until end of turn, whenever you cast a spell, copy it\. you may choose new targets for the copy\.?$/i, 'copy every spell this turn');
  t = t.replace(/^turn any number of target tapped nontoken creatures face down\. they're 2\/2 horror creatures\.?$/i, "the opponent's tapped creatures turn face down");
  t = t.replace(/^tap (?:x|\d+) target creatures\. they don't untap during their controllers' next untap steps\.?$/i, "freeze the opponent's best x creatures");
  t = t.replace(/^tap (?:x|\d+) target creatures\.\s*(?:ferocious — )?if you control a creature with power 4 or greater, those creatures don't untap during their controllers' next untap steps\.?$/i, 'icy blast');
  t = t.replace(/^look at the top (?:x|\d+) cards of your library\. put up to two of them into your hand and the rest on the bottom of your library in a random order\.?$/i, 'look at x and keep two');
  t = t.replace(/^counter target spell unless its controller pays twice \{(?:x|\d+)\}\.?$/i, 'counter unless they pay twice x');
  t = t.replace(/^return this card from your graveyard to the battlefield attached to that creature\.?$/i, 'the shroud returns');
  t = t.replace(/^(?:will of the council — )?choose target instant or sorcery spell\. starting with you, each player votes for denial or duplication\..*$/i, 'redirect a spell');
  t = t.replace(/^return target creature to its owner's hand\. if its mana value was 3 or less, scry 1\.?$/i, 'fading hope');
  t = t.replace(/^if you cast it from your hand, return all permanents to their owners' hands except for giants, wizards, and lands\.?$/i, 'the cyclone sweeps');
  t = t.replace(/^shuffle the cards from your hand into your library, then draw that many cards\.?$/i, 'reshuffle your hand');
  t = t.replace(/^each player shuffles the cards from their hand into their library, then draws that many cards\.?$/i, 'each player reshuffles their hand');
  t = t.replace(/^target artifact creature becomes blue until end of turn\.?$/i, 'redirect a spell');
  t = t.replace(/(^|\.\s+)spend this mana only to cast artifact spells or activate abilities of artifacts\.?$/i, '$1');
  t = t.replace(/(^|\.\s+)then if you have no cards in hand, you lose the game\.?$/i, '$1you lose with an empty hand');
  t = t.replace(/^return any number of target nonland permanents with total mana value 6 or less to their owners' hands\.?$/i, "bounce the opponent's permanents worth six");
  t = t.replace(/^choose target spell\. you get \{e\}\{e\}\s*,\s*then you may pay any amount of \{e\}\s*\.\s*counter that spell unless its controller pays \{1\} for each \{e\}\s*paid this way\.?$/i, 'aether spike');
  t = t.replace(/(^|\.\s+)when you do, tap target creature an opponent controls\.?$/i, "$1tap the opponent's best untapped creature");
  t = t.replace(/^put the exiled card into its owner's hand\.?$/i, 'the hidden card goes to hand');
  t = t.replace(/^counter target spell unless its controller pays \{1\} for each card in your graveyard\.?$/i, () => `counter target spell unless its controller pays {${g ? g.zones.graveyard.length : 1}}`);
  t = t.replace(/^artifacts and creatures target opponent controls don't untap during that player's next untap step\.?$/i, "the opponent's artifacts and creatures stay tapped");
  t = t.replace(/(^|\.\s+)exile up to two target creatures you control, then return those cards to the battlefield under their owner's control(?=\.|$)/i, '$1blink your two best entering creatures');
  t = t.replace(/^you control target opponent during their next combat phase\.(?: if this spell's additional cost was paid, you control that player during their next turn instead\.?)?/i, 'redirect a spell. ');
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, you may waterbend \{10\}\.\s*/i, '$1');
  t = t.replace(/^each other player copies that spell\. each of those players may choose new targets for their copy\.?$/i, 'redirect a spell');
  t = t.replace(/^(?:you may )?tap or untap target artifact, creature, or land\.?$/i, 'untap one of your lands');
  t = t.replace(/^this creature gains all activated abilities of target creature until end of turn\.?$/i, 'redirect a spell');
  t = t.replace(/^copy target permanent spell you control three times\.?$/i, 'redirect a spell');
  t = t.replace(/^for each five counters removed this way, take an extra turn after this one\.?$/i, 'sage of hours');
  t = t.replace(/^target instant or sorcery card in your graveyard gains flashback until end of turn\. the flashback cost is equal to (?:that card's|its) mana cost\.?$/i, 'your best graveyard spell gains flashback');
  t = t.replace(/(^|,\s+then\s+|\.\s+)up to one target creature you control connives(?=\.|$)/i, '$1your best creature connives');
  t = t.replace(/(^|\.\s+)bargain\s*/i, '$1');
  t = t.replace(/^target player mills three cards\. if five or more mana was spent to cast that spell, that player mills ten cards instead\.?$/i, 'the opus mills');
  t = t.replace(/^exchange control of two target creatures controlled by different players\. if you control neither creature, draw three cards\.?$/i, 'swap your worst creature for their best');
  t = t.replace(/^target player mills cards equal to its power\.?$/i, 'the opponent mills its power');
  t = t.replace(/^if you drew two or more cards this turn, (?:you may )?put a quest counter on this enchantment\.?$/i, 'a quest counter after two draws');
  t = t.replace(/^create a blue dog illusion creature token with "this token's power and toughness are each equal to twice the number of cards in your hand\."\.?$/i, 'create the dog illusion');
  t = t.replace(/^exchange your hand and library, then shuffle\.?/i, 'swap your hand and library.');
  t = t.replace(/(^|\.\s+)its controller reveals cards from the top of their library until they reveal a creature card\. the player puts that card onto the battlefield, then shuffles all other cards revealed this way into their library\.?$/i, '$1the opponent polymorphs');
  t = t.replace(/^put a loyalty counter on enchanted planeswalker\.?$/i, 'a loyalty counter on the enchanted planeswalker');
  t = t.replace(/(^|\.\s+)you may cast this spell as though it had flash if you pay \{2\} more to cast it\.\s*/i, '$1');
  t = t.replace(/^for each creature your opponents control, create a cursed role token attached to that creature\.?$/i, "the opponent's creatures are cursed");
  t = t.replace(/(^|\.\s+)you choose how each player votes this turn(?=\.|$)/i, '$1redirect a spell');
  t = t.replace(/^shuffle this creature and target creature with a stun counter on it into their owners' libraries\.?$/i, 'the drowner drags a stunned creature down');
  // ---- Blue cards, batch 2, chunk 3 ----
  t = t.replace(/(^|\.\s+)you may return two islands you control to their owner's hand rather than pay this spell's mana cost\.\s*/i, '$1');
  t = t.replace(/^(?:you may )?draw a card for each experience counter you have\. if you do, discard a card\.?$/i, 'draw for your experience, then discard one'.replace(', then', ' and'));
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, sacrifice a blue permanent\.\s*/i, '$1');
  t = t.replace(/(^|\.\s+)if you've completed a dungeon, copy that spell twice instead\.(?:\s*you may choose new targets for the copies\.?)?/i, '$1one more copy after a dungeon.');
  t = t.replace(/^each nonland permanent you control becomes a copy of target non-aura permanent\.?$/i, 'mirrorform');
  t = t.replace(/^each player may put an artifact, creature, enchantment, or land card from their hand onto the battlefield\.?$/i, 'show and tell');
  t = t.replace(/^gain control of (?:x|\d+) target creatures and\/or planeswalkers\.?$/i, "gain control of the opponent's best x creatures");
  t = t.replace(/^for each spell and ability your opponents control, counter it unless its controller pays \{(\d+)\}\.?$/i, 'counter target spell unless its controller pays {$1}');
  t = t.replace(/^look at the top three cards of your library\. put one of those cards into your hand and the rest on the bottom of your library in any order\. if this spell was cast from anywhere other than your hand, put each of those cards into your hand instead\.?$/i, 'see the truth');
  t = t.replace(/(^|\.\s+)buyback\s*[—-]\s*sacrifice three islands\.\s*/i, '$1');
  t = t.replace(/^tap (?:x|\d+) target creatures\. put a stun counter on each of those creatures you don't control\.?$/i, "the opponent's best x creatures are tapped and stunned");
  t = t.replace(/^target creature you control can't be blocked this turn\. whenever that creature deals combat damage this turn, you may exile it\. if you do, return it to the battlefield under its owner's control\.?$/i, 'your best creature is unblockable this turn');
  t = t.replace(/^(?:you may )?tap or untap another target permanent\.?$/i, 'untap one of your lands');
  t = t.replace(/^(?:if that spell is countered this way, )?exile it instead of putting it into its owner's graveyard\.?$/i, "exile the countered spell");
  t = t.replace(/(^|\.\s+)if that spell is countered this way, exile it instead of putting it into its owner's graveyard\.?$/i, "$1exile the countered spell");
  t = t.replace(/^exchange control of two target (creature|artifact|enchantment)s\.?$/i, 'swap your worst $1 for their best');
  t = t.replace(/(^|\.\s+)if a permanent's ability is countered this way, activated abilities of that permanent can't be activated this turn\.?$/i, '$1');
  t = t.replace(/^create a token that's a copy of target creature you control, except it's not legendary and it's a 4\/4 hero in addition to its other types\.?$/i, 'copy your best creature as a 4/4 hero');
  t = t.replace(/^create a token that's a copy of target creature an opponent controls, except it's not legendary and it's a 2\/2 coward in addition to its other types\.?$/i, "copy the opponent's best creature as a 2/2 coward");
  t = t.replace(/^remove an ice counter from this creature\. then if it has no ice counters on it, transform it\.?$/i, 'the ice melts');
  t = t.replace(/^remove an ice counter from this creature\.?$/i, 'the ice melts');
  t = t.replace(/^return all non-(\w+) creatures to their owners' hands\.?$/i, 'return all non-$1 creatures');
  t = t.replace(/^mill three cards\. (?:you may )?put a historic card from among them into your hand\.?$/i, 'mill three for a historic card');
  t = t.replace(/^historic spells you cast this turn cost \{(\d+)\} less to cast\.?$/i, 'historic spells cost $1 less this turn');
  t = t.replace(/^it doesn't untap during its controller's untap step for as long as you control (?:ty lee|this creature)\.?$/i, "the tapped creature stays frozen");
  t = t.replace(/(^|,\s+then\s+|\.\s+)each other player draws a card(?=\.|$)/i, '$1the opponent draws a card');
  t = t.replace(/^copy target artifact spell you control\.?$/i, 'redirect a spell');
  t = t.replace(/^until end of turn, target artifact token you control becomes a 3\/1 construct artifact creature with flying\.?$/i, 'your artifact token flies as a 3/1');
  t = t.replace(/^target artifact creature's controller sacrifices it\. that player may search their library for a noncreature artifact card, put it onto the battlefield, then shuffle\.?$/i, "arcum's swap");
  t = t.replace(/^those creatures don't untap during their controllers' next untap steps\.?$/i, "the opponent's tapped creatures stay tapped");
  t = t.replace(/^until your next turn, creatures your opponents control enter tapped\.?$/i, 'redirect a spell');
  t = t.replace(/(^|\.\s+)you untap up to (\w+) lands(?=\.|$)/i, '$1untap $2 of your lands');
  t = t.replace(/(^|\.\s+)when you discard a creature card this way, target creature you control can't be blocked this turn\.?$/i, '$1unblockable if a creature was discarded');
  t = t.replace(/^put a \+1\/\+1 counter on it for each other zombie that entered the battlefield under your control this turn\.?$/i, 'counters for the other zombies this turn');
  t = t.replace(/^return any number of target nonland, nontoken permanents you control to their owners' hands\. draw a card for each card returned to your hand this way\.?$/i, 'paradoxical outcome');
  t = t.replace(/(^|\.\s+)switch target creature's power and toughness until end of turn(?=\.|$)/i, '$1twist the best target');
  t = t.replace(/(^|\.\s+)counter all spells your opponents control and all abilities your opponents control\. create a 1\/1 blue and black faerie creature token with flying for each spell and ability countered this way\.?$/i, "$1glen elendra's answer");
  // ---- Blue cards, batch 2, chunk 2 ----
  t = t.replace(/^that player may put an artifact, creature, or land card from their hand onto the battlefield\.?$/i, 'the active player puts a card from hand into play');
  t = t.replace(/^(?:you may )?search your library for an artifact card with mana value (\d+) or (\d+), reveal it, put it into your hand, then shuffle\.?$/i, 'fetch an artifact with mana value $1 or $2');
  t = t.replace(/^gain control of up to one target artifact for as long as you control this saga\.?$/i, "the saga borrows the opponent's best artifact");
  t = t.replace(/^if it targets one or more other permanents you control, create a token that's a copy of one of those permanents\.?$/i, 'orvar copies nothing');
  t = t.replace(/(^|\.\s+)(?:you may )?cast an instant or sorcery spell with equal or lesser mana value from your hand without paying its mana cost\.?$/i, '$1cast a cheap instant or sorcery from your hand for free');
  t = t.replace(/^until your next turn, up to one target creature gets -3\/-0\.?$/i, "the opponent's best creature gets -3/-0");
  t = t.replace(/^target player mills three cards\. then if a graveyard has twenty or more cards in it, you draw three cards\. otherwise, you draw a card\.?$/i, 'jace mills and draws');
  t = t.replace(/^target player mills three times (?:x|\d+) cards\.?$/i, 'the opponent mills three times x');
  t = t.replace(/^(?:you may )?search your library for an artifact card, reveal it, then shuffle\. put that card into your hand if you control an assassin\. otherwise, put that card on top of your library\.?$/i, 'the loyal inventor finds an artifact');
  t = t.replace(/(^|\.\s+)then if you have fewer than three cards in hand, draw cards equal to the difference\.?$/i, '$1draw up to three');
  t = t.replace(/^(?:you may )?exchange control of this creature and that spell\. if you do, you may choose new targets for the spell\.?$/i, 'redirect a spell');
  t = t.replace(/^look at the top three cards of your library\. put one of those cards into your hand and the rest on the bottom of your library in any order\. put each of those cards into your hand instead if there are three or more lesson cards in your graveyard\.?$/i, 'accumulate wisdom');
  t = t.replace(/^attach it to up to one target creature you control\.?$/i, 'attach this to your best creature');
  t = t.replace(/^counter that spell or ability\.?$/i, 'no ability to counter');
  t = t.replace(/^draw a card for each tapped creature target player controls\.?$/i, "draw for each of the opponent's tapped creatures");
  t = t.replace(/^target artifact you control becomes a copy of a second target artifact you control until end of turn, except it isn't legendary\.(?: activate only as a sorcery\.?)?$/i, 'no ability to counter');
  t = t.replace(/^untap up to four target creatures\.?$/i, 'untap four of your creatures');
  t = t.replace(/^its controller draws a card\.?$/i, 'the opponent draws a card');
  t = t.replace(/^search that player's library for an artifact card and exile it\. then that player shuffles\. until end of turn, you may play that card\.?$/i, "steal an artifact from the opponent's library");
  t = t.replace(/(^|\.\s+)if it's your turn, end the turn\.?$/i, '$1');
  t = t.replace(/^(?:you may )?remove two oil counters from it\. if you do, when you next cast an instant or sorcery spell this turn, copy that spell\. you may choose new targets for the copy\.?$/i, 'trade two oil counters for a copy');
  t = t.replace(/^any number of target players each draw twenty cards\.?$/i, 'the opponent draws twenty cards');
  t = t.replace(/(^|\.\s+)if this is the second time this ability has resolved this turn, the ring tempts you\.?$/i, '$1the ring tempts you on the second time');
  t = t.replace(/^for each opponent, return up to one target artifact or creature that player controls to its owner's hand\.?$/i, "the opponent's best artifact or creature returns to hand");
  t = t.replace(/(^|\.\s+)any number of target opponents each discard their hands, then draw seven cards(?=\.|$)/i, '$1the opponent wheels for seven');
  t = t.replace(/^if you cast it, return all non-(\w+) creatures to their owners' hands\.?$/i, 'return all non-$1 creatures');
  t = t.replace(/^(?:mesmerize|cold snap) — /i, '');
  t = t.replace(/^tap all lands your opponents control\.?$/i, "tap all the opponent's lands");
  t = t.replace(/(^|\.\s+)exile (?:shiva|this saga), then return it to the battlefield\s*\.?$/i, '$1the saga starts over');
  t = t.replace(/^exile this saga, then return it to the battlefield transformed under your control\s*\.?$/i, 'the saga transforms');
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, sacrifice a legendary creature or pay \{2\}\.\s*/i, '$1');
  t = t.replace(/^look at the top x cards of your library, where x is the amount of mana spent to cast this spell\. put two of them into your hand and the rest on the bottom of your library in a random order\.?$/i, 'memory deluge');
  t = t.replace(/^exile target creature you control, then return that card to the battlefield under its owner's control\. if a pirate was exiled this way, draw a card\.?$/i, "siren's ruse");
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, waterbend \{x\}\.\s*/i, '$1');
  t = t.replace(/(^|\.\s+)exile (?:x|\d+) target creatures you control\. return those cards to the battlefield under their owner's control at the beginning of the next end step\.?$/i, '$1your x best creatures blink at the end step');
  t = t.replace(/^return one or two target creatures and\/or enchantments you own to your hand\.?$/i, 'your best entering creature returns to hand');
  t = t.replace(/(^|\.\s+)the next sorcery spell you cast this turn can be cast as though it had flash\.?(?=\s|$)/i, '$1');
  t = t.replace(/^if (?:katara|this creature) is tapped, put a \+1\/\+1 counter on (?:her|him|it)\.?$/i, 'a counter if this creature is tapped');
  // ---- Blue cards, batch 2, chunk 1 ----
  t = t.replace(/(^|\.\s+)target player takes an extra turn after this one(?=\.)/i, '$1take an extra turn after this one');
  t = t.replace(/^until end of turn, target creature gains "\{t\}: return target nonland permanent to its owner's hand\."\.?$/i, "return target nonland permanent an opponent controls to its owner's hand");
  t = t.replace(/^create a token that's a copy of enchanted creature, except it's an? (\w+) in addition to its other types\.?$/i, 'copy the enchanted creature');
  t = t.replace(/^up to one target artifact, creature, or planeswalker an opponent controls loses all abilities until your next turn\. if it's a creature, it also has base power and toughness 2\/2 until your next turn\.?$/i, "the opponent's best creature becomes a plain 2/2");
  t = t.replace(/^return target nonland permanent to its owner's hand\. if you controlled that permanent, draw a card\.?$/i, "return target nonland permanent an opponent controls to its owner's hand");
  t = t.replace(/^choose artifact, creature, or land\. tap all untapped permanents of the chosen type target player controls, or untap all tapped permanents of that type that player controls\.?$/i, "tap all the opponent's creatures");
  t = t.replace(/^choose up to one target creature spell or planeswalker spell\. its owner puts it on their choice of the top or bottom of their library\.?$/i, "the opponent's creature spell goes on top of its library");
  t = t.replace(/(^|\.\s+)you may discard an island card and another card rather than pay this spell's mana cost\.\s*/i, '$1');
  t = t.replace(/^target player creates a token that's a copy of target creature you control\.?(?:\s*paradigm\.?)?$/i, 'copy your best creature with flying');
  t = t.replace(/^look at the top three cards of your library\. put one of them into your hand and the rest on the bottom of your library in any order\. if there is an instant card and a sorcery card in your graveyard, instead put two of them into your hand and the rest on the bottom of your library in any order\.?$/i, 'flow state');
  t = t.replace(/^each player chooses a nonland permanent they control\. return all nonland permanents not chosen this way to their owners' hands\. then you draw a card for each opponent who has more cards in their hand than you\.?$/i, 'consuming tide');
  t = t.replace(/(^|\.\s+)if an opponent controls a forest and you control an island, you may cast this spell without paying its mana cost\.\s*/i, '$1');
  t = t.replace(/(^|\.\s+)put target creature on top of its owner's library\.?$/i, "$1the opponent's best creature goes on top of its library");
  t = t.replace(/^counter target spell unless its controller pays \{(\d+)\}\. if you control (?:a bird|a creature with flying), counter that spell unless its controller pays \{(\d+)\} instead\.?$/i, (all, a, b) => `counter target spell unless its controller pays {${g && creatures(g).some(c => /a bird/i.test(all) ? isA(c, 'bird') : stats(c, factsOf(c, lastDefOf || (() => null))).kw.has('flying')) ? b : a}}`);
  t = t.replace(/^for each player, choose up to one other target artifact or creature that player controls\. for as long as this creature remains on the battlefield, the chosen permanents become treasure artifacts with "\{t\}, sacrifice this artifact: add one mana of any colou?r" and lose all other abilities\.?$/i, 'the larcenist turns a permanent into treasure');
  t = t.replace(/(^|\.\s+)then discard a card unless you waterbend \{(\d+)\}\.?$/i, '$1discard unless you pay {$2}');
  t = t.replace(/^draw cards equal to the number of cards in your library, then put a card from your hand on top of your library\. you have no maximum hand size until your next turn\.?$/i, 'enter the infinite');
  t = t.replace(/^target player draws 2[ˣx] cards\.?$/i, 'draw two to the x cards');
  t = t.replace(/(^|\.\s+)target creature becomes blue until end of turn\. untap that creature(?=\.|$)/i, '$1untap your best tapped creature');
  t = t.replace(/^return target nonland permanent to its owner's hand\. if that permanent had mana value 3 or less, proliferate\.?$/i, 'serum snare');
  t = t.replace(/^tap all nonland permanents target opponent controls\. they don't untap during their controller's next untap step\.?$/i, "the opponent's nonland permanents are frozen");
  t = t.replace(/^untap another target permanent you control\.?$/i, 'untap two of your lands');
  t = t.replace(/^copy it, then exile the spell you cast with four time counters on it\. if it doesn't have suspend, it gains suspend\.?$/i, 'copy that spell');
  t = t.replace(/^exile the spell you cast with four time counters on it\.?$/i, 'the spell stays');
  t = t.replace(/^each other creature you control becomes a copy of that creature until end of turn\.?$/i, 'your creatures copy your best creature this turn');
  t = t.replace(/^(?:heavenly strike|diamond dust) — /i, '');
  t = t.replace(/^draw a card for each tapped creature your opponents control\.?$/i, "draw for each of the opponent's tapped creatures");
  t = t.replace(/^move a counter of each kind not on (?:goldberry|this creature) from another target permanent you control onto (?:goldberry|this creature)\.?$/i, 'goldberry gathers counters');
  t = t.replace(/^move one or more counters from (?:goldberry|this creature) onto another target permanent you control\. if you do, draw a card\.?$/i, 'goldberry passes counters and draws');
  t = t.replace(/^(?:you may )?cast up to one target card of the other type from your graveyard\. if a spell cast from your graveyard this way would be put into your graveyard, exile it instead\.?$/i, 'gale offers the other type');
  t = t.replace(/^target player mills half their library, rounded up\.?$/i, 'the opponent mills half its library, rounded up');
  t = t.replace(/^return all noncreature, nonland permanents to their owners' hands\.?$/i, 'filter out');
  t = t.replace(/^return to their owners' hands all creatures with toughness less than or equal to the number of islands you control\.?$/i, 'engulf the shore');
  t = t.replace(/(^|\.\s+)target opponent mills (\w+) cards?(?=,|\.?$)/i, '$1the opponent mills $2 cards');
  t = t.replace(/(^|\.\s+)you may cast this spell as though it had flash if it targets a permanent you control\.\s*/i, '$1');
  t = t.replace(/^(?:you may )?exile eight cards from your graveyard\. if you do, this creature becomes prepared\.?$/i, 'the emeritus prepares again');
  t = t.replace(/^(?:you may )?draw x cards, where x is the number of shrines you control\. if you do, discard a card\.?$/i, 'the shrines draw with a discard');
  t = t.replace(/^its controller manifests dread\.?$/i, 'the opponent manifests dread');
  // ---- Blue cards, batch 1, chunk 3 ----
  t = t.replace(/^target player takes two extra turns after this one\.?$/i, 'take two extra turns');
  t = t.replace(/^exile target creature you control, then return it to the battlefield under its owner's control\. if that creature is a bird, frog, otter, or rat, draw a card\.?$/i, 'splash portal');
  t = t.replace(/(^|\.\s+)it's an island in addition to its other types for as long as it has a flood counter on it\.?$/i, '$1flooded lands are islands');
  t = t.replace(/^return up to two other target nonland permanents to their owners' hands\.?$/i, "the opponent's two best nonland permanents return to hand");
  t = t.replace(/^look at the top card of target player's library\. you may put that card on the bottom of that player's library\.?$/i, "bottom the opponent's top card if it's good");
  t = t.replace(/^exile all cards from target player's library, then that player shuffles their hand into their library\.?$/i, "exile the opponent's library and shuffle its hand in");
  t = t.replace(/^draw cards equal to the number of cards in your hand\. you have no maximum hand size for as long as you control this saga\.?$/i, 'draw your hand size again, no maximum hand size');
  t = t.replace(/^return all non-phyrexian creatures to their owners' hands\.?$/i, 'return all non-phyrexian creatures');
  t = t.replace(/^you may cast any number of spells from your hand without paying their mana costs\. exile this saga, then return it to the battlefield\.?$/i, 'the great synthesis');
  t = t.replace(/(^|\.\s+)exile this saga, then return it to the battlefield\s*\.?$/i, '$1the saga starts over');
  t = t.replace(/^(?:you may )?cast any number of spells from your hand without paying their mana costs\.?$/i, 'cast your hand for free');
  t = t.replace(/^look at the top (?:x|\d+) cards of your library, where x is the number of lands you control\. put one of those cards into your hand\. if this spell was kicked, put two of those cards into your hand instead\. put the rest on the bottom of your library in a random order\.?$/i, 'consult the star charts');
  t = t.replace(/(^|\.\s+)look at the top (?:x|\d+) cards of your library(?:, where x is the number of lands you control)?\. put one of those cards into your hand\. if this spell was kicked, put two of those cards into your hand instead\. put the rest on the bottom of your library in a random order\.?$/i, '$1consult the star charts');
  t = t.replace(/^choose up to one other target enchantment or artifact\. if you're the monarch, you may create a token that's a copy of it\. if you're not the monarch, you may have this enchantment become a copy of it, except it has this ability\.?$/i, 'the court copies an artifact or enchantment');
  t = t.replace(/^target opponent chooses a permanent they control and returns it to its owner's hand\. then they shuffle each nonland permanent they control into its owner's library\.?$/i, "teferi's ultimatum");
  t = t.replace(/^copy target activated or triggered ability you control (?:x|\d+) times\. you may choose new targets for the copies\. this ability can't be copied and (?:x|\d+) can't be 0\.?$/i, 'no ability to counter');
  t = t.replace(/^it gains rebound\.?$/i, 'the spell gains rebound');
  t = t.replace(/^return it to the battlefield tapped and transformed under its owner's control with three time counters on it\.?$/i, 'ojer returns as the temple');
  t = t.replace(/^activate only if it has no time counters on it and only as a sorcery\.?$/i, 'activate only if its power is high enough');
  t = t.replace(/(^|\.\s+)draw two cards\. if this spell's additional cost was paid, instead shuffle your graveyard into your library, draw seven cards, and you have no maximum hand size for the rest of the game\.?/i, '$1spirit water revival.');
  t = t.replace(/^(?:you may )?reveal the top card of your library\. if you do, counter that spell if it has the same mana value as the revealed card\.?$/i, 'counterbalance');
  t = t.replace(/^draw a card\. if a graveyard has twenty or more cards in it, draw three cards instead\.?$/i, 'visions of beyond');
  t = t.replace(/^any number of target players each mill two cards\.?$/i, 'the opponent mills two cards');
  t = t.replace(/^any number of target players each mill cards equal to the number of cards in their graveyard\.?$/i, 'the opponent mills its graveyard size');
  t = t.replace(/^copy target spell\. you may choose new targets for the copy\.?$/i, 'redirect a spell');
  t = t.replace(/^draw a card\. if you do, discard a card unless this creature entered this turn\.?$|^if you do, discard a card unless this creature entered this turn\.?$/i, 'discard unless it entered this turn');
  t = t.replace(/^target opponent mills two cards\. if two nonland cards that share a colou?r were milled this way, repeat this process\.?$/i, "sphinx's tutelage");
  t = t.replace(/^return each creature that isn't a kraken, leviathan, merfolk, octopus, or serpent to its owner's hand\.?$/i, 'the leviathan clears the sea');
  t = t.replace(/^until end of turn, whenever a kraken, leviathan, merfolk, octopus, or serpent attacks, draw a card\.?$/i, 'the sea creatures draw as they attack');
  t = t.replace(/(^|\.\s+)then if it has four or more quest counters on it, draw a card\.?$/i, '$1draw with four quest counters');
  t = t.replace(/^search your library for an artifact card with mana value equal to 1 plus the sacrificed artifact's mana value, put that card onto the battlefield, then shuffle\.(?: activate only as a sorcery\.?)?$/i, 'fetch an artifact one bigger than the sacrificed one');
  t = t.replace(/^(?:you may )?sacrifice an artifact\. if you do, search your library for an artifact card\..*$|^you may sacrifice an artifact to do "search your library for an artifact card\..*$/i, 'transmute artifact');
  t = t.replace(/(^|\.\s+)then discard two cards unless you discard a basic land card\.?$/i, '$1discard two cards or a basic land');
  t = t.replace(/^exile target instant or sorcery card from a graveyard\. copy that card three times\. you may cast the copies without paying their mana costs\.(?: exile mnemonic deluge\.?)?$/i, 'mnemonic deluge');
  t = t.replace(/^until end of turn, target creature you control becomes a blue artifact in addition to its other colou?rs and types\.(?: activate only as a sorcery\.?)?$/i, 'your best creature becomes an artifact');
  t = t.replace(/^choose target nonlegendary creature\. the next time one or more creatures or planeswalkers enter this turn, they enter as copies of the chosen creature\.?$/i, 'mystic reflection');
  t = t.replace(/^exile (?:x|\d+) target artifacts and\/or creatures\. return the exiled cards to the battlefield under their owners' control at the beginning of the next end step\.?$/i, "the opponent's best x creatures leave until the end step");
  t = t.replace(/^create a token that's a copy of that artifact or creature, except it's not legendary\.?$/i, 'copy your best creature with flying');
  t = t.replace(/^sacrifice this enchantment\.?$/i, 'sacrifice this permanent');
  t = t.replace(/^tap one or two target creatures\.?$/i, "tap the opponent's two best creatures");
  t = t.replace(/^up to one target creature you control can't be blocked this turn\.?$/i, 'your best creature is unblockable this turn');
  t = t.replace(/^(?:you may )?tap or untap target permanent, then you may tap or untap another target permanent\.?$/i, 'untap two of your lands');
  // ---- Blue cards, batch 1, chunk 2 ----
  t = t.replace(/(^|\.\s+)you may exile two blue cards from your hand rather than pay this spell's mana cost\.\s*/i, '$1');
  t = t.replace(/(^|\.\s+)gain control of target noncreature spell\. you may choose new targets for it\.?$/i, '$1counter target noncreature spell');
  t = t.replace(/^target player takes an extra turn after this one\.?$/i, 'take an extra turn after this one');
  t = t.replace(/(^|\.\s+)this land enters tapped\.?$/i, '$1');
  t = t.replace(/(^|\.\s+)look at the top six cards of your library\. you may reveal an instant or sorcery card from among them and put it into your hand\. put the rest on the bottom of your library in a random order\.?/i, '$1dig six for an instant or sorcery');
  t = t.replace(/^search your library for three cards and reveal them\. target opponent chooses one\. put that card into your hand and the rest into your graveyard\. then shuffle\.?$/i, 'intuition');
  t = t.replace(/^exchange control of this creature and target creature an opponent controls\. if you do, you get \{e\}\{e\}\{e\}\{e\}, then sacrifice that creature unless you pay an amount of \{e\} equal to its mana value\.?$/i, 'the stormdrake swaps sides');
  t = t.replace(/^take two extra turns after this one\.?$/i, 'take two extra turns');
  t = t.replace(/^activate only if (?:[a-z' -]+?)'s power is (\d+) or greater\.?$/i, 'activate only if its power is high enough');
  t = t.replace(/^look at (?:that many|\d+) cards from the top of your library\. you may exile a nonland card from among them\. put the rest on the bottom of your library in a random order\. you may cast the exiled card without paying its mana cost\.?$/i, 'the key opens the vault');
  t = t.replace(/^choose up to five \{p\} worth of modes\. you may choose the same mode more than once\..*$/i, 'season of weaving');
  t = t.replace(/^exile target artifact or creature, then return it to the battlefield under its owner's control with a \+1\/\+1 counter on it\.?$/i, 'blink your best entering creature with a counter');
  t = t.replace(/(^|\.\s+)if nexus of fate would be put into a graveyard from anywhere, reveal nexus of fate and shuffle it into its owner's library instead\.?$/i, '$1');
  t = t.replace(/^exile up to two target creatures you control, then return those cards to the battlefield under their owner's control\.?$/i, 'blink your two best entering creatures');
  t = t.replace(/^untap two other target legendary creatures\.?$/i, 'untap two of your legendary creatures');
  t = t.replace(/(^|\.\s+)then if it's the first end step of the turn, there is an additional end step after this step\.?$/i, '$1blink again for the second end step');
  t = t.replace(/(^|\.\s+)then if there are fifteen or more artifact cards in your graveyard, target opponent loses the game\.?$/i, '$1win with fifteen artifacts in your graveyard');
  t = t.replace(/^that player draws seven cards\.?$/i, 'the opponent draws seven cards');
  t = t.replace(/^search your library for a blue instant card, reveal that card, put it into your hand, then shuffle\.?$/i, 'fetch a blue instant');
  t = t.replace(/^choose a counter on target permanent\. put an additional counter of that kind on that permanent\.?$/i, 'add another of your best counter');
  t = t.replace(/^enchanted creature gains (flying|shroud) until end of turn\.?$/i, 'the enchanted creature gains $1');
  t = t.replace(/^enchanted creature gets \+1\/-1 or -1\/\+1 until end of turn\.?$/i, 'the enchanted creature gets +1/-1');
  t = t.replace(/^each opponent gets an? poison counter(?=\.?$|\.\s+draw a card\.?$)/i, 'the opponent gets a poison counter');
  t = t.replace(/^exile target permanent you control\. return that card to the battlefield under its owner's control at the beginning of the next end step\. if it enters as a creature, it enters with an additional \+1\/\+1 counter on it\.?$/i, 'time twist your best entering permanent');
  t = t.replace(/(^|\.\s+)wizardcycling (?:\{[^}]+\})+\.?/i, '$1');
  t = t.replace(/^exchange control of this creature and up to one target creature an opponent controls\. if you don't or can't make an exchange, sacrifice this creature\. this ability still resolves if its target becomes illegal\.?$/i, 'the drake swaps sides');
  t = t.replace(/^target player mills half their library, rounded down\.?$/i, 'the opponent mills half its library');
  t = t.replace(/^any number of target players each mill two cards\. if you're the monarch, each of those players mills ten cards instead\.?$/i, 'the court mills the opponent');
  t = t.replace(/^each opponent mills cards equal to the number of cards in their hand\.?$/i, 'the opponent mills its hand size');
  t = t.replace(/^counter up to one target activated or triggered ability\. if an ability of an artifact, creature, or planeswalker is countered this way, that permanent loses all abilities for as long as this creature remains on the battlefield\.?$/i, 'no ability to counter');
  t = t.replace(/^(?:web-slinging|cleave) (?:\{[^}]+\})+\s*/i, '');
  t = t.replace(/(^|\.\s+)then discard a card unless there are seven or more cards in your graveyard\.?$/i, '$1discard unless seven cards are in your graveyard');
  t = t.replace(/^each opponent exiles cards from the top of their library until that player has exiled cards with total mana value 20 or greater\.?$/i, "tasha's hideous laughter");
  t = t.replace(/(^|\.\s+)you may return an island you control to its owner's hand rather than pay this spell's mana cost\.\s*/i, '$1');
  t = t.replace(/^search target opponent's library for a creature card and put that card onto the battlefield under your control\. then that player shuffles\.?$/i, 'bribery');
  // ---- Blue cards, batch 1 ----
  t = t.replace(/\s*(^|\.\s+)as this land enters, you may pay 3 life\. if you don't, it enters tapped\.?\s*/i, (all, lead) => (lead ? '.' : '')).replace(/\.\.$/, '.');
  t = t.replace(/\blook at target player's hand(?=\.?(?:\s+draw\b|$))/i, "look at the opponent's hand");
  t = t.replace(/^when this creature enters, look at the top x cards of your library, where x is your devotion to blue\..*$|^look at the top (?:x|\d+) cards of your library, where x is your devotion to blue\. put up to one of them on top of your library and the rest on the bottom of your library in a random order\. if x is greater than or equal to the number of cards in your library, you win the game\.?$/i, "thassa's oracle");
  t = t.replace(/^look at the top (?:x|\d+) cards of your library\. put up to one of them on top of your library and the rest on the bottom of your library in a random order\. if x is greater than or equal to the number of cards in your library, you win the game\.?$/i, "thassa's oracle");
  t = t.replace(/^look at target (?:player's|opponent's) hand\.?$/i, "look at the opponent's hand");
  t = t.replace(/^exile any number of target spells\.?$/i, "exile the opponent's spell");
  t = t.replace(/^(?:you may )?change the target of target (?:instant or sorcery )?spell with a single target(?: to this creature)?\.?$/i, 'redirect a spell');
  t = t.replace(/(^|\.\s+)draw cards equal to the number of cards in your hand plus one(?=\.|$)/i, '$1draw your hand size plus one');
  t = t.replace(/(^|\.\s+)if the gift was promised, instead return target nonland permanent an opponent controls to its owner's hand\.?$/i, '$1if the gift was promised, bounce a nonland permanent instead');
  t = t.replace(/^(birds, frogs, otters, and rats) you control get \+1\/\+1 until end of turn\. untap them\.?$/i, 'your $1 grow and untap');
  t = t.replace(/^untap them\.?$/i, 'untap your pumped creatures');
  t = t.replace(/^until end of turn, whenever a player taps an island for mana, that player adds an additional \{u\}\.?$/i, 'high tide');
  t = t.replace(/^shuffle your library, then exile the top card\. until end of turn, you may play that card without paying its mana cost\.?$/i, 'shuffle and play the top card free');
  t = t.replace(/^create a token that's a copy of target creature you control, except the token has flying and it isn't legendary\.?$/i, 'copy your best creature with flying');
  t = t.replace(/^(?:you may )?search your library for an instant or sorcery card with mana value (\d+) or less, reveal it, put it into your hand, then shuffle\.?$/i, 'fetch an instant or sorcery with mana value up to $1');
  t = t.replace(/(^|\.\s+)then if your library has no cards in it, you win the game\.?$/i, '$1win if your library is empty');
  t = t.replace(/^put x \+1\/\+1 counters on (?:him|her|it)\. then draw half x cards, rounded down\.?$/i, 'wan shi tong grows and reads');
  t = t.replace(/^tap another target creature\.?$/i, "tap the opponent's best untapped creature");
  t = t.replace(/^target instant or sorcery card in your graveyard gains flashback until end of turn\. the flashback cost is equal to its mana cost\.?$/i, 'your best graveyard spell gains flashback');
  t = t.replace(/^this creature becomes a copy of another target creature you control\.?$/i, 'this creature copies your best other creature');
  t = t.replace(/^roll a d20\. draw cards equal to the result\.?$/i, 'roll a d20 and draw that many');
  t = t.replace(/^draw cards equal to the result\.?$/i, 'draw for the last roll');
  t = t.replace(/^each opponent mills cards equal to the number of cards in your hand\.?$/i, 'the opponent mills your hand size');
  t = t.replace(/^search your library for up to four cards with different names and reveal them\. target opponent chooses two of those cards\. put the chosen cards into your graveyard and the rest into your hand\. then shuffle\.?$/i, 'gifts ungiven');
  t = t.replace(/(^|\.\s+)if there are four or more chorus counters on (?:malcolm|this creature), (?:you may )?cast the discarded card without paying its mana cost\.?$/i, '$1malcolm sings the discarded card');
  t = t.replace(/^untap enchanted creature\.?$/i, 'untap the enchanted creature');
  t = t.replace(/^return each nonland permanent that's not historic to its owner's hand\.?$/i, 'desynchronization');
  t = t.replace(/^tap all creatures your opponents control\.?$/i, "tap all the opponent's creatures");
  t = t.replace(/(^|\.\s+)as an additional cost to cast this spell, you may exile any number of blue cards from your hand\. this spell costs \{2\} less to cast for each card exiled this way\.\s*/i, '$1');
  t = t.replace(/^up to (?:x|\d+) target creatures phase out\.?$/i, "the opponent's best x creatures phase out");
  t = t.replace(/(^|\.\s+)each opponent mills eight cards\. if this spell was kicked, instead each opponent mills half their library, rounded up\.?$/i, '$1maddening cacophony');
  t = t.replace(/^if you've drawn more than one card this turn, put x \+1\/\+1 counters on target creature you control, where x is the number of cards you've drawn this turn minus one\.?$/i, 'counters for your extra draws');
  t = t.replace(/^artifacts you control become artifact creatures with base power and toughness 5\/5 until end of turn\.?$/i, 'your artifacts become 5/5s');
  // ---- "drawing cards" ----
  t = t.replace(/^create beau, a legendary blue ox creature token with "beau's power and toughness are each equal to the number of lands you control\."\.?$/i, 'create beau');
  t = t.replace(/^draw three cards if three or more creatures died this turn\.?$/i, 'draw three if three creatures died this turn');
  t = t.replace(/^if three or more mana from creatures was spent to cast it, draw a card\.?$/i, 'inga and esika count the creature mana');
  t = t.replace(/^draw a card for each other permanent you control with mana value 3 or greater\.?$/i, 'draw for each other permanent with mana value 3 or more');
  t = t.replace(/^look at the top four cards of your library\. you may put a land card from among them onto the battlefield tapped\. if you don't, put a card from among them into your hand\. put the rest on the bottom of your library in a random order\.?$/i, 'planar genesis');
  // ---- "zeno deck" ----
  t = t.replace(/^choose a creature an opponent controls\. until end of turn, creatures other than (?:zenos yae galvus|this creature) and the chosen creature get -2\/-2\.?$/i, "zenos's first friend");
  t = t.replace(/^assimilate target creature card from a graveyard\.?$/i, 'assimilate the best creature card in a graveyard');
  t = t.replace(/^if there are three or more omen counters on this creature, untap it, then transform it\.?$/i, 'the statue awakens with three omens');
  t = t.replace(/^sacrifice it at end of combat\.?$/i, 'sacrifice this after combat');
  t = t.replace(/(^|\.\s+)you choose an artifact or creature card from it\. that player discards that card\.?$/i, '$1the opponent discards its best artifact or creature card');
  t = t.replace(/(^|\.\s+)(?:target opponent reveals their hand and )?you choose a nonland card from it\. exile that card until this creature leaves the battlefield\.?$/i, "$1the maggot holds the opponent's best card");
  t = t.replace(/^put target creature card from defending player's graveyard onto the battlefield under your control tapped and attacking\.?$/i, "the defender's best dead creature joins the attack");
  t = t.replace(/^sacrifice this aura unless a nonland permanent left the battlefield this turn or a spell was warped this turn\.?$/i, 'sacrifice this aura unless a nonland permanent left');
  t = t.replace(/^return that card to its owner's hand\.?$/i, "return the dead card to its owner's hand");
  // ---- The last twelve, chunk 4 ----
  t = t.replace(/^if a creature died this turn, you draw a card and you lose 1 life\. if seven or more creatures died this turn, instead you draw seven cards and you lose 7 life\.?$/i, 'the seven-fold chant');
  t = t.replace(/^(?:you may )?sacrifice it\. if you do, reveal cards from the top of your library until you reveal a creature card\. put that card onto the battlefield, then shuffle the rest into your library\. if that creature is a demon, it deals damage equal to its power to each opponent\.?$/i, 'the champion ascends');
  t = t.replace(/^you may sacrifice it to do "reveal cards from the top of your library until you reveal a creature card\. put that card onto the battlefield, then shuffle the rest into your library\. if that creature is a demon, it deals damage equal to its power to each opponent"$/i, 'the champion ascends');
  t = t.replace(/^the next noncreature spell you cast this turn has cascade\.?$/i, 'your next noncreature spell this turn has cascade');
  t = t.replace(/^this creature deals damage equal to that spell's mana value to target opponent\.?$/i, "the spell's mana value to the opponent");
  t = t.replace(/^it deals 4 damage to target opponent chosen at random\.?$/i, 'it deals 4 damage to the opponent');
  t = t.replace(/^(?:let the galaxy burn|this spell) deals (?:x|\d+) plus 2 damage to each creature that didn't enter this turn\.?$/i, 'let the galaxy burn');
  t = t.replace(/(^|\.\s+)discard your hand, then draw eight cards\./i, '$1wheel into eight.');
  t = t.replace(/^for each opponent, choose a nonland permanent that player controls\. destroy one of them chosen at random\.?$/i, "destroy the opponent's best nonland permanent");
  t = t.replace(/^exile any number of target creatures controlled by different players\. for each creature exiled this way, its controller reveals cards from the top of their library until they reveal a creature card, puts that card onto the battlefield, then puts the rest on the bottom of their library in a random order\.?$/i, 'chaos mutation');
  t = t.replace(/^for each opponent, gain control of up to one target nonlegendary creature that player controls for as long as this saga remains on the battlefield\.?$/i, 'the heresy turns a traitor');
  t = t.replace(/^draw a card for each creature you control but don't own\.?$/i, 'draw for each creature you borrowed');
  t = t.replace(/^starting with you, each player chooses a creature\. destroy each creature chosen this way\.?$/i, 'each player picks a creature to die');
  t = t.replace(/^exile it and choose target creature an opponent controls\. when that creature leaves the battlefield, return this card from exile to the battlefield under its owner's control\.?$/i, 'lucius waits in exile');
  t = t.replace(/^flip a coin for each opponent you have\. for each flip you win, draw a card\. for each flip you lose, this creature deals 3 damage to that player\.?$/i, 'the vortex flips');
  t = t.replace(/^choose an opponent at random\. exile the top card of that player's library\. until end of turn, you may play that card and you may spend mana as though it were mana of any colou?r to cast it\. when you cast a spell this way, its owner loses life equal to its mana value\.?$/i, 'the ruinous powers steal a card');
  t = t.replace(/^copy the next instant or sorcery spell you cast this turn when you cast it\. you may choose new targets for the copy\.?$/i, 'copy your next spell this turn');
  t = t.replace(/^copy the next instant or sorcery spell you cast this turn when you cast it\.?$/i, 'copy your next spell this turn');
  t = t.replace(/^it deals damage equal to the number of spells you've cast this turn to any target\.?$/i, 'it fires for your spells this turn');
  t = t.replace(/^create a token that's a copy of that creature, except it's a tyranid in addition to its other types\.?$/i, 'copy the infected creature as a tyranid');
  t = t.replace(/^it deals x damage to each player and each other creature\.?$/i, 'the exocrine bombards');
  t = t.replace(/^distribute x \+1\/\+1 counters among any number of other target creatures you control\.?$/i, 'spread x counters among your other creatures');
  t = t.replace(/^if a creature entered the battlefield under an opponent's control this turn, (create .+)$/i, 'if an opponent had a creature enter this turn, $1');
  t = t.replace(/^(?:you may )?discard two cards\. if you do, return this card from your graveyard to your hand\.?$/i, 'old one eye returns for two discards');
  t = t.replace(/^search your library for up to x basic land cards, put them onto the battlefield tapped, then shuffle\.?$/i, 'fetch x basic lands tapped');
  t = t.replace(/^creatures you control with counters on them gain hexproof and indestructible until end of turn\.?$/i, 'your creatures with counters are shielded');
  t = t.replace(/^(?:you may )?put a creature card from your hand onto the battlefield\. if its mana cost contains \{x\}, it enters with a number of \+1\/\+1 counters on it equal to the number of lands you control\.?$/i, 'the first tyrannic war');
  t = t.replace(/^exile target player's graveyard\. put a \+1\/\+1 counter on this creature for each creature card exiled this way\.?$/i, 'the malanthrope feeds');
  t = t.replace(/^it fights up to one target creature an opponent controls\. if that creature would die this turn, exile it instead\.?$/i, 'the mawloc strikes');
  t = t.replace(/^this enchantment deals 2 damage to that player\.?$/i, 'this enchantment deals 2 damage to the opponent');
  t = t.replace(/^it deals x damage to any target\.?$/i, 'it deals x damage to the best target');
  t = t.replace(/^destroy up to one target artifact\. if an artifact is destroyed this way, its controller draws a card\.?$/i, "destroy the opponent's best artifact; it draws");
  t = t.replace(/^(?:you may )?remove a \+1\/\+1 counter from it\. if you do, search your library for a basic land card, put it onto the battlefield tapped, then shuffle\.?$/i, 'trade a counter for a basic land');
  t = t.replace(/^put a \+1\/\+1 counter on it and a \+1\/\+1 counter on up to one other target attacking creature\. that creature can't be blocked this turn\.?$/i, 'the trygon tunnels');
  // ---- The last twelve, chunk 3 ----
  t = t.replace(/^(?:sentinel sarah lyons|this creature) deals damage equal to the number of artifacts you control to target player\.?$/i, 'sarah fires for each artifact');
  t = t.replace(/^(?:you may )?create a tapped and attacking token that's a copy of target attacking legendary creature you control other than (?:shaun|this creature), except it's not legendary and it's a synth artifact creature in addition to its other types\.?$/i, 'shaun makes a synth');
  t = t.replace(/^exile all synth tokens you control\.?$/i, 'your synth tokens are exiled');
  t = t.replace(/^pay any amount of \{e\}\. if you paid one or more \{e\} this way, shuffle your library, then exile that many cards from the top\. you may play one of those cards without paying its mana cost\.?$/i, 'the simulation pays out');
  t = t.replace(/untap equipped creature, then put your choice of a menace, trample, or lifelink counter on it/i, 'the armor untaps its wearer with a trample counter');
  t = t.replace(/^each creature you control that's an artifact or human gains indestructible until end of turn\.?$/i, 'your artifact and human creatures gain indestructible');
  t = t.replace(/^if you have ten or more cards in hand, it gets \+10\/\+10 until end of turn\.?$/i, 'nerd rage with ten cards');
  t = t.replace(/^(?:bottle-cap blast|this spell) deals 5 damage to any target\. if excess damage was dealt to a permanent this way, create that many tapped treasure tokens\.?$/i, 'bottle-cap blast');
  t = t.replace(/(^|\.\s+)if excess damage was dealt to a permanent this way, create that many tapped treasure tokens\.?$/i, '$1');
  t = t.replace(/^(?:you may )?pay an amount of \{e\} equal to target nonland permanent's mana value\. when you do, destroy that permanent\.?$/i, 'the behemoth spends energy to destroy');
  t = t.replace(/^up to x target creatures you control get \+1\/\+0 and gain indestructible until end of turn, where x is the number of bobbleheads you control as you activate this ability\.(?: activate only as a sorcery\.?)?$/i, 'the endurance bobblehead');
  t = t.replace(/^exile the top two cards of your library face down\.?$/i, 'the safe locks two cards');
  t = t.replace(/^you and target opponent each secretly choose 1, 2, or 3\. then those choices are revealed\. if they match, sacrifice this artifact and put all cards exiled with it into their owners' hands\. otherwise, exile the top card of your library face down\.?$/i, 'crack the safe');
  t = t.replace(/^if a player lost 4 or more life this turn, you draw a card\.?$/i, 'draw if a player lost 4 life');
  t = t.replace(/^they gain (vigilance|menace) until end of turn\.?$/i, 'your legendary creatures gain $1');
  t = t.replace(/^exile up to one target instant or sorcery card from defending player's graveyard\. if you do, copy it\. you may cast the copy by paying \{3\} rather than paying its mana cost\.?$/i, "the cane casts the defender's spell for {3}");
  t = t.replace(/^you draw x cards and lose x life, where x is the number of your opponents who were dealt combat damage by (?:estinien varlineau|this creature) or a dragon this turn\.?$/i, 'estinien draws for the dragon hits');
  t = t.replace(/^each opponent may sacrifice a nontoken creature of their choice\. each opponent who doesn't loses 2 life for each instant and sorcery card in your graveyard\.?$/i, "fandaniel's choice");
  t = t.replace(/^(?:you may )?cast it from your graveyard as an adventure until the end of your next turn\.?$/i, 'it can be cast from your graveyard until your next turn ends');
  t = t.replace(/^return target creature card with mana value equal to that spell's mana value from your graveyard to your hand\.?$/i, "a creature card matching the spell's mana value returns");
  t = t.replace(/^remove enchanted creature from combat\. then draw a card for each tapped creature its controller controls\.?$/i, 'observed stasis');
  t = t.replace(/^each opponent who lost life this turn sacrifices a creature with the greatest power among creatures they control\.?$/i, "the opponent sacrifices its strongest if it lost life");
  t = t.replace(/^whenever you cast a noncreature spell this turn, create a token that's a copy of a non-saga token you control\.?$/i, 'the moogle king copies tokens this turn');
  t = t.replace(/^target opponent may draw a card\.?$/i, 'the opponent draws a card');
  t = t.replace(/^another target legendary permanent you control gains indestructible for as long as you control (?:thancred waters|this creature)\.?$/i, 'your best other legendary permanent gains indestructible');
  t = t.replace(/^(?:you may )?cast target instant card from your graveyard without paying its mana cost\. if that spell would be put into your graveyard, exile it instead\.?$/i, 'cast your best graveyard instant for free, exiled after');
  t = t.replace(/^(?:you may )?cast target instant card from your graveyard without paying its mana cost\.?$/i, 'cast your best graveyard instant for free, exiled after');
  t = t.replace(/(^|\.\s+)if this spell was cast from your hand, create a 0\/1 black wizard creature token with "whenever you cast a noncreature spell, this token deals 1 damage to each opponent\."\.?$/i, '$1a wizard if cast from your hand');
  t = t.replace(/^look at the top card of your library\. (?:you may )?exile it face down\.?$/i, 'urianger stores the top card');
  t = t.replace(/^until end of turn, you may play cards exiled with (?:urianger augurelt|this creature)\. spells you cast this way cost \{2\} less to cast\.?$/i, "urianger's cards are playable");
  t = t.replace(/^target creature and all other creatures with the same name as that creature get -3\/-3 until end of turn\.?$/i, 'bile blight');
  t = t.replace(/(^|\.\s+)then for each opponent who has less life than you, create a 1\/3 black demon creature token named plaguebearer of nurgle\.?$/i, '$1a plaguebearer if the opponent has less life');
  t = t.replace(/^choose target creature you control\. destroy all creatures with power less than that creature's power\.?$/i, 'mandate of abaddon');
  t = t.replace(/^(?:you may pay \{x\}\. if you do, create|you may pay \{x\} to do "create) x 2\/2 black astartes warrior creature tokens with menace\. x can't be greater than the amount of life you lost this turn"?\.?$/i, 'mortarion raises the death guard');
  t = t.replace(/(^|,\s+then\s+|\.\s+)exile that player's graveyard\.?$/i, "$1exile the opponent's graveyard");
  t = t.replace(/^the next creature spell you cast this turn has cascade\.?$/i, 'your next creature spell this turn has cascade');
  // ---- The last twelve, chunk 2 ----
  t = t.replace(/^(?:craig boone|this creature) deals damage equal to the number of quest counters on it to up to one target creature unless that creature's controller has (?:craig boone|this creature) deal (?:that much|\d+) damage to them\.?$/i, 'boone takes his shot');
  t = t.replace(/^each opponent sacrifices a tenth of the creatures they control of their choice, rounded up\.?$/i, 'the opponent is decimated');
  t = t.replace(/^if another (\w+) died under your control this turn, /i, 'if a $1 died under your control this turn, ');
  t = t.replace(/^roll (?:x|\d+) six-sided dice(?:, where x is the number of bobbleheads you control)?\. create a tapped treasure token for each even result\. if you rolled 6 exactly seven times, you win the game\.?$/i, 'the luck bobblehead rolls');
  t = t.replace(/^target player loses all rad counters\. sacrifice this artifact\.?$/i, 'radaway');
  t = t.replace(/^target player loses all rad counters\.?$/i, 'radaway');
  t = t.replace(/^mill three cards\. (?:you may )?put an artifact creature card or vehicle card from among the cards milled this way into your hand\.?$/i, 'szarekh mills for a machine');
  t = t.replace(/^(?:you may )?cast an artifact spell from your hand or graveyard by paying life equal to its mana value rather than paying its mana cost\.?$/i, 'anrakyr casts an artifact for life');
  t = t.replace(/^choose another target artifact creature you control\. when that creature dies this turn, return it to the battlefield tapped under your control\.?$/i, 'the cryptek guards an artifact creature');
  t = t.replace(/^add an amount of \{b\} equal to the sacrificed creature's mana value\.?$/i, "add {B} for the sacrificed creature's mana value");
  t = t.replace(/(^|,\s+then\s+|\.\s+)mill cards equal to the number of eon counters on it\.?$/i, '$1mill for each eon counter');
  t = t.replace(/^if you cast it, target opponent loses half their life, rounded up\. you gain life equal to the life lost this way\.?$/i, 'the nightbringer drains half');
  t = t.replace(/(^|,\s+then\s+|\.\s+)return any number of artifact creature cards with total mana value (\d+) or less from your graveyard to the battlefield\.?$/i, '$1return artifact creatures worth up to $2 in total');
  t = t.replace(/^create (?:x|\d+) tapped 2\/2 black necron warrior artifact creature tokens, then you gain life equal to the number of artifacts you control\. exile their number is legion\.(?: you may cast this card from your graveyard\.?)?$/i, 'their number is legion');
  t = t.replace(/^that player loses life equal to the number of creatures they control unless they sacrifice a creature of their choice\.?$/i, 'the tomb blade demands a toll');
  t = t.replace(/^choose an opponent\.?$/i, 'choose the opponent');
  t = t.replace(/^choose up to three target creature cards with total mana value 8 or less in your graveyard\. return each of them to the battlefield with a necrodermis counter on it\. they're artifacts in addition to their other types\.?$/i, 'the war in heaven');
  t = t.replace(/^exile target player's graveyard\. for each artifact or land card exiled this way, create a 1\/1 colorless insect artifact creature token with flying\.?$/i, 'the scarabs feed');
  t = t.replace(/^(?:you may )?pay \{3\} and sacrifice it\. if you do, choose a land you control\. then search your library for up to two basic land cards which have the same name as the chosen land, put them onto the battlefield tapped, then shuffle\.?$/i, 'the wraith scouts');
  t = t.replace(/^each artifact creature card in your graveyard gains unearth \{3\} until end of turn\.?$/i, 'the ghost ark offers unearth');
  t = t.replace(/^mill three cards\. for each creature card milled this way, create a 2\/2 black necron warrior artifact creature token\.?$/i, 'the monolith opens');
  t = t.replace(/^return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'the orb returns it at the end step');
  t = t.replace(/^enchanted opponent creates a clue token, a food token, and a junk token\.?$/i, 'the opponent gets a clue, a food and a junk');
  t = t.replace(/^that player may pay \{1\} for each artifact they control\. if they don't, creatures can't attack this combat\.?$/i, 'overencumbered taxes the attack');
  t = t.replace(/^you get (?:1 energy|\{e\}) for each creature attacking you\.?$/i, 'energy for each attacker');
  t = t.replace(/^for each player, exile up to one other target enchantment or creature that player controls until this saga leaves the battlefield\.?$/i, "the vault takes the opponent's best");
  t = t.replace(/^return two cards exiled with this saga to the battlefield under their owners' control and put the rest on the bottom of their owners' libraries\.?$/i, 'the vault lets them out');
  t = t.replace(/^draw cards equal to its base power\.?$/i, 'draw for its base power');
  t = t.replace(/^put your choice of a \+1\/\+1, first strike, or trample counter on that creature\.?$/i, 'your attacking artifact creature gets a +1/+1 counter');
  t = t.replace(/^(?:you may )?pay \{e\}\{e\}\{e\}\{e\}\. when you do, destroy target nonbasic land defending player controls, and creatures that player controls without flying can't block this turn\.?$/i, 'the motherlode digs in');
  t = t.replace(/^choose target creature that's blocking equipped creature\. flip a coin\. if you win the flip, exile the chosen creature\. otherwise, this equipment deals 1 damage to it\.?$/i, 'the plasma caster fires');
  t = t.replace(/^exile the top card of your library\. (?:you may )?get \{e\}\{e\}\s*\. if you don't, you may play that card this turn\.?$/i, 'the eradicator scans');
  t = t.replace(/^exile the top card of your library\. (?:you may )?get \{e\}\{e\}\. if you don't, you may play that card this turn\.?$/i, 'the eradicator scans');
  t = t.replace(/(^|\.\s+)that player draws a card\.?$/i, '$1the opponent draws a card');
  t = t.replace(/^they mill two cards\.?$/i, 'the opponent mills two cards');
  t = t.replace(/^choose target creature card in a graveyard\. exile it with a brain counter on it\.(?: activate only as a sorcery\.?)?$/i, 'rex takes a brain');
  // ---- The last twelve, chunk 1 ----
  t = t.replace(/^(?:you may )?move a counter from target creature you control onto a second target creature you control\.?$/i, 'move a counter to your best creature');
  t = t.replace(/^(?:you may )?draw a card and proliferate\.?$/i, 'draw a card. proliferate');
  t = t.replace(/^put a \+1\/\+1 counter on it\. when you do, exile target creature defending player controls with power less than (?:auron's|this creature's) power until (?:auron|this creature) leaves the battlefield\.?$/i, 'auron grows and banishes a smaller foe');
  t = t.replace(/^put a \+1\/\+1 counter on each of up to (?:x|\d+) target creatures\.?$/i, 'support x');
  t = t.replace(/^until end of turn, target creature gains "whenever this creature deals combat damage to a player, draw a card for each kind of counter on it" and it can't be blocked this turn\.?$/i, 'go for the goal');
  t = t.replace(/^creatures you control with counters on them gain double strike until end of turn\.?$/i, 'your creatures with counters gain double strike');
  t = t.replace(/^the owner of target spell, nonland permanent, or card in a graveyard puts it on their choice of the top or bottom of their library\.?$/i, "the opponent's best nonland permanent goes on top of its library");
  t = t.replace(/(^|\.\s+)then if you control a creature with power 7 or greater, (?:you may )?play the exiled card without paying its mana cost\.?$/i, '$1play the hidden card free with a 7-power creature');
  t = t.replace(/^(?:choose target creature you control\. )?if damage would be dealt to that creature this turn, prevent that damage and put that many \+1\/\+1 counters on it\.?$/i, 'your best creature is guarded this turn');
  t = t.replace(/^put a \+1\/\+1 counter on (?:kimahri|this creature) and tap target creature an opponent controls\. then you may have (?:kimahri|this creature) become a copy of that creature, except .+$/i, 'kimahri rages');
  t = t.replace(/^if you put a counter on a creature this turn, investigate\.?$/i, 'investigate if you put a counter on a creature');
  t = t.replace(/^move a counter from target creature an opponent controls onto target creature you control\.(?: activate only as a sorcery\.?)?$/i, "steal a counter from the opponent's creature");
  t = t.replace(/^put a \+1\/\+1 counter on that creature if its power is less than (?:shelinda's|this creature's) power\. otherwise, put a \+1\/\+1 counter on (?:shelinda|this creature)\.?$/i, 'shelinda blesses the newcomer');
  t = t.replace(/^put its counters on target creature you control, then shuffle this card into its owner's library\.?$/i, 'sin passes its counters on. shuffle this card into your library');
  t = t.replace(/^put its counters on target creature you control\.?$/i, 'sin passes its counters on');
  t = t.replace(/^(?:aerospark|sonic wings|combine powers!|defense!|fight!) — /i, '');
  t = t.replace(/^each opponent chooses a creature with the greatest mana value among creatures they control\. return those creatures to their owners' hands\.?$/i, "the opponent's costliest creature returns to hand");
  t = t.replace(/^until your next turn, creatures can't attack you unless their controller pays \{2\} for each of those creatures\.?$/i, 'yojimbo stands guard');
  t = t.replace(/^create x treasure tokens, where x is the number of opponents who control a creature with power 4 or greater\.?$/i, 'yojimbo is paid');
  t = t.replace(/^(?:you may )?exile target creature card from a graveyard\. if you do, create a 1\/1 white spirit creature token with flying\. put a \+1\/\+1 counter on it if the exiled card's mana value is 4 or greater\.?$/i, "the summoner's sending");
  t = t.replace(/^proliferate x times, where x is the number of nontoken creatures you control that entered this turn\.?$/i, 'proliferate for each newcomer');
  t = t.replace(/^if a counter was put on (?:wakka|this creature) this turn, put a \+1\/\+1 counter on each other creature you control\.?$/i, 'wakka captains the team');
  t = t.replace(/^if it had one or more counters on it, (?:you may )?put that number of \+1\/\+1 counters on target creature\.?$/i, 'yuna passes on the counters');
  t = t.replace(/(^|\.\s+)when you reveal a creature card this way, put x \+1\/\+1 counters on target creature you control, where x is the mana value of that card\.?$/i, '$1the whistle grows your best creature');
  t = t.replace(/^(?:caesar|this creature) deals damage equal to the number of creature tokens you control to target opponent\.?$/i, 'caesar strikes for each token');
  t = t.replace(/^roll a six-sided die plus an additional six-sided die for each mana from treasures spent to activate this ability\.?$/i, 'mr house rolls');
  t = t.replace(/^if it enlisted a creature this combat, the creature that attacked gains double strike until end of turn\. if that creature's power is 4 or greater, draw a card\.?$/i, 'aradesh rewards the enlisted');
  t = t.replace(/^(?:you may )?remove three quest counters from among permanents you control\. when you do, put a \+1\/\+1 counter on each creature you control and they gain vigilance until end of turn\.?$/i, 'the overseer spends three quests');
  t = t.replace(/^exile all creatures with power (\d+) or greater\.?$/i, 'exile every creature with power $1 or more');
  t = t.replace(/^target opponent gains control of (?:yes man|this creature)\. when they do, you draw two cards and put a quest counter on (?:yes man|this creature)\.(?: activate only during your turn\.?)?$/i, 'yes man changes sides');
  t = t.replace(/^its owner creates a tapped 1\/1 white soldier creature token for each quest counter on it\.?$/i, "yes man's owner gets soldiers");
  t = t.replace(/^choose any number of target creatures with equal toughness\. destroy the chosen creatures\.?$/i, 'v.a.t.s');
  t = t.replace(/^for each graveyard with an instant or sorcery card in it, exile target instant or sorcery card from that graveyard\. if two or more cards are exiled this way, choose one of them at random and copy it\. you may cast the copy without paying its mana cost\.?$/i, 'the stranger steals a spell');
  t = t.replace(/^choose a creature at random\. you gain control of that creature until end of turn\. untap it\. it gains haste until end of turn\. then destroy all other creatures\.?$/i, 'the nipton lottery');
  t = t.replace(/(^|,\s+then\s+|\.\s+)(?:you may )?put a creature card with mana value (?:x|\d+) or less from your hand onto the battlefield tapped and attacking(?:, where x is .+?'s power)?\.?$/i, '$1put a creature card from your hand onto the battlefield attacking');
  t = t.replace(/^each player secretly votes for up to one creature, then those votes are revealed\. if no creature got votes, each player draws a card\. otherwise, destroy each creature with the most votes or tied for most votes\.?$/i, 'the vote destroys both favorites');
  t = t.replace(/^if the number of attacking creatures is greater than the number of quest counters on (?:ed-e|this creature), put a quest counter on it\.?$/i, 'ed-e counts the attackers');
  t = t.replace(/^draw a card, then draw an additional card for each quest counter on (?:ed-e|this creature)\.?$/i, 'ed-e draws for its quests');
  t = t.replace(/^move a shield counter from this land onto target creature\. activate only if two or more creatures entered the battlefield under your control this turn\.?$/i, 'diamond city lends its shield');
  t = t.replace(/^each creature you control named ([^.]+?) gets \+(\d+)\/\+0 until end of turn\.?$/i, 'each $1 you control gets +$2');
  t = t.replace(/^(?:target|a) creature card in your graveyard that's an artifact or that has mana value 3 or less gains escape until end of turn\. the escape cost is equal to its mana cost plus exile two other cards from your graveyard\.?$/i, 'desdemona lends escape');
  t = t.replace(/^target creature card in your graveyard that's an artifact or that has mana value 3 or less gains escape until end of turn\. the escape cost is equal to its mana cost plus exile two other cards from your graveyard\.?$/i, 'desdemona lends escape');
  // ---- 20-23 decks, chunk 4 ----
  t = t.replace(/^flip a coin\. if you win the flip, take an extra turn after this one\.?$/i, 'stitch in time');
  t = t.replace(/^manifest a number of cards from the top of your library equal to the number of counters on it\.?$/i, 'manifest one for each counter it had');
  t = t.replace(/^copy target activated or triggered ability you control from a colorless source\. you may choose new targets for the copy\.?$/i, 'the archaic copies nothing');
  t = t.replace(/^as an additional cost to cast this spell, reveal a colorless creature card from your hand\. exile each creature and planeswalker with mana value less than the revealed card's mana value\.?$/i, 'calamity of the titans');
  t = t.replace(/^as an additional cost to cast this spell, reveal a colorless creature card from your hand\. exile target creature if its power is less than or equal to the revealed card's power\.?$/i, "titan's presence");
  t = t.replace(/^for each opponent, exile up to one target permanent that player controls with an even mana value\.(?: adamant — | )?if at least three colorless mana was spent to cast this spell, return a permanent card with an odd mana value from your graveyard to the battlefield\.?$/i, 'desecrate reality');
  t = t.replace(/(^|\.\s+)until end of turn, it has base power and toughness 10\/10 and gains trample, annihilator 2, and haste\.?$/i, '$1it gains trample, annihilator 2, and haste until end of turn');
  t = t.replace(/^until end of turn, this creature gains trample and gets \+(?:x|\d+)\/\+(?:x|\d+)(?:, where x is that spell's mana value)?\.?$/i, 'the cicada grows by the spell');
  t = t.replace(/^reveal the top card of your library\. you may put that card onto the battlefield if it's a permanent card with mana value 3 or less\. otherwise, put that card into your hand\.?$/i, 'matter reshaper reveals');
  t = t.replace(/^defending player exiles two permanents they control\.?$/i, 'the opponent exiles its two worst permanents');
  // ---- 20-23 decks, chunk 3 ----
  t = t.replace(/^create a colorless artifact token named land mine with "\{r\}, sacrifice this token: this token deals 2 damage to target attacking creature without flying\." then flip a coin(?:\. |; )if you lose the flip, this creature deals 2 damage to itself\.?$/i, 'the kaboomist lays a land mine');
  t = t.replace(/^flip a coin(?:\. |; )if you lose the flip, return that spell to its owner's hand\. if you win the flip, copy that spell, and you may choose new targets for the copy\.?$/i, 'krark flips for the spell');
  t = t.replace(/^flip a coin\. if you win the flip, destroy target artifact and untap this creature\. if you lose the flip, sacrifice this creature\.?$/i, 'the archaeologist digs');
  t = t.replace(/^(?:you may )?search your library for an artifact card with mana value (\d+), reveal (?:that card|it), put it into your hand, then shuffle\.?$/i, 'fetch an artifact with mana value $1 to your hand');
  t = t.replace(/^(?:you may )?search your library for an artifact card, put it into your graveyard, then shuffle\.?$/i, 'bin your best artifact from the library');
  t = t.replace(/^choose a number between 1 and 5\. flip that many coins\. for each flip you win, draw a card\. for each flip you lose, (?:yusri|this creature) deals 2 damage to you\. if you won five flips this way, you may cast spells from your hand this turn without paying their mana costs\.?$/i, "yusri's flips");
  t = t.replace(/^you choose target creature an opponent controls, and that opponent chooses target creature\. flip a coin\. if you win the flip, destroy the creature you chose\. if you lose the flip, destroy the creature your opponent chose\.?$/i, 'the assassin flips');
  t = t.replace(/^flip a coin until you lose a flip or choose to stop flipping\. if you lose a flip, fiery gambit has no effect\. if you win one or more flips, fiery gambit deals 3 damage to target creature\. if you win two or more flips, fiery gambit deals 6 damage to each opponent\. if you win three or more flips, draw nine cards and untap all lands you control\.?$/i, 'fiery gambit');
  t = t.replace(/^search your library for a card, put that card into your hand, discard a card at random, then shuffle\.?$/i, 'gamble');
  t = t.replace(/(^|\.\s+)search your library for an artifact card with mana value (?:x|\d+) or less, put it onto the battlefield, then shuffle\.?$/i, '$1fetch an artifact with mana value up to x');
  t = t.replace(/^choose a number\. flip a coin that many times or until you lose a flip, whichever comes first\. if you win all the flips, draw two cards for each flip\.?$/i, "squee's revenge");
  t = t.replace(/^search your library for a card, then shuffle and put that card third from the top\.?$/i, 'long-term plans');
  t = t.replace(/^permanents your opponents control lose hexproof and indestructible until end of turn\.?$/i, 'shadowspear pierces');
  t = t.replace(/^flip a coin\. if you win the flip, destroy target creature an opponent controls\. if you lose the flip, destroy target creature you control unless you pay \{3\} and repeat this process\.?$/i, 'the crooked scales tip');
  t = t.replace(/^flip a coin until you lose a flip\. for each flip you won, create a token that's a copy of that creature\. those tokens gain haste\. exile them at the beginning of the next end step\.?$/i, 'mirror march');
  t = t.replace(/^flip a coin(?:\. |; )if you lose the flip, sacrifice this enchantment\.?$/i, 'flip a coin to keep this enchantment');
  t = t.replace(/^that player flips a coin\. if they lose the flip, counter that spell\.?$/i, 'planar chaos flips');
  t = t.replace(/^that player gains control of this enchantment\.?$/i, 'risky move stays');
  t = t.replace(/^attach up to one target equipment you control to (?:it|cloud|this creature)\.?$/i, 'attach your best equipment to this creature');
  t = t.replace(/^draw a card for each equipped attacking creature you control\. then if (?:cloud|this creature) has power 7 or greater, create two treasure tokens\.?$/i, "cloud's attack");
  t = t.replace(/^if you gained life this turn, return target creature card from your graveyard to your hand\. if you gained 7 or more life this turn, return that card to the battlefield instead\.?$/i, 'aerith raises the fallen');
  t = t.replace(/^it deals damage equal to the number of equipped creatures you control to defending player\.?$/i, 'barret fires for each equipped creature');
  t = t.replace(/^attach up to one target equipment you control to target rebel you control\.?$/i, 'attach your best equipment to your best rebel');
  t = t.replace(/^when you exile a card this way, target creature you control gets \+x\/\+0 until end of turn, where x is that card's mana value\.?$/i, "your best creature gets the exiled card's mana value");
  t = t.replace(/^tiered\s*•\s*cure\s*[—-]\s*\{0\}\s*[—-]\s*target permanent gains hexproof and indestructible until end of turn\..*$/i, 'target creature you control gains hexproof and indestructible until end of turn'); // Restoration Magic (the {0} tier)
  t = t.replace(/^tiered\s*•\s*cross-slash\s*[—-]\s*\{0\}\s*[—-]\s*destroy target tapped creature\..*$/i, "destroy the opponent's best tapped creature");
  t = t.replace(/^tiered\s+target creature you control gains indestructible until end of turn\.?$/i, 'target creature you control gains indestructible until end of turn'); // Vincent's Limit Break (WP_LINES dropped its tiers)
  t = t.replace(/^tiered\s+(?:•\s*somersault — \{0\} — )?target creature gets \+2\/\+2 until end of turn\.?$/i, 'target creature gets +2/+2 until end of turn'); // Tifa's Limit Break (WP_LINES dropped its tiers)
  t = t.replace(/^as an additional cost to cast this spell, pay x life\.\s+target creature gets \+5\/\+0 until end of turn\. you lose 5 life\.?$/i, 'target creature gets +5/+0 until end of turn. you lose 5 life'); // Hatred (X = 5)
  t = t.replace(/^as an additional cost to cast this spell, you may blight 1\.\s+destroy target creature with mana value 2 or less\.?$/i, 'destroy target creature with mana value 2 or less'); // Requiting Hex (never blights)
  t = t.replace(/^each opponent mills ten cards\.\s+epic\.?$/i, "each opponent mills ten cards"); // Neverending Torment (never copied)
  t = t.replace(/^as an additional cost to cast this spell, you may blight 1\.\s+this spell deals 2 damage to target creature\.?$/i, 'this spell deals 2 damage to target creature'); // Cinder Strike (never blights)
  t = t.replace(/^this spell deals 3 damage to any target\.\s+epic\.?$/i, 'this spell deals 3 damage to any target'); // Undying Flames (never copied)
  t = t.replace(/^support 2\.\s+(gain control of target creature until end of turn\. untap that creature\. it gains haste until end of turn)\.?$/i, '$1'); // Press into Service (no support)
  t = t.replace(/^support [0-9x]\.\s+(target creature you control deals damage equal to its power to target creature you don't control|creatures you control gain trample until end of turn)\.?$/i, '$1'); // Nissa's Judgment, The Crowd Goes Wild (no support)
  t = t.replace(/^target player discards a card\.\s+nothing happens here\.?$/i, "each opponent discards a card"); // Cry of Contrition (no haunt)
  t = t.replace(/^target player discards a card\.\s+destroy target land\.?$/i, "each opponent discards a card. destroy target land"); // Pain // Suffering
  t = t.replace(/^target opponent discards a card\.\s+draw a card\.?$/i, "each opponent discards a card. draw a card"); // Liliana's Spoils
  t = t.replace(/^target player discards a card\.\s+draw a card(?: at the beginning of the next turn's upkeep)?\.?$/i, "each opponent discards a card. draw a card"); // Unhinge, Mind Ravel (draws at once)
  t = t.replace(/^target player discards two cards\.\s+return target card from your graveyard to your hand\.?$/i, "each opponent discards two cards. return target card from your graveyard to your hand"); // Down // Dirty
  t = t.replace(/^as an additional cost to cast this spell, you may collect evidence 6\.\s+(destroy all creatures|each opponent sacrifices a creature of their choice)\.?$/i, "$1"); // Deadly Cover-Up, Extract a Confession (never collect)
  t = t.replace(/^an opponent chooses one —\s*• you draw three cards\.?$/i, "draw three cards"); // Fatal Lore (always the draw)
  t = t.replace(/^an opponent chooses one —\s*• you put a \+1\/\+1 counter on each creature you control and gain 4 life\.?$/i, "put a +1/+1 counter on each creature you control. you gain 4 life"); // Misfortune (always the counters)
  t = t.replace(/^as an additional cost to cast this spell, sacrifice any number of creatures\.\s+target creature gets \+(?:4\/\+4|2\/\+2) until end of turn(?: for each creature sacrificed this way)?\.?$/i, "as an additional cost to cast this spell, sacrifice a creature. target creature gets +4/+4 until end of turn"); // Vicious Betrayal (one creature)
  t = t.replace(/^this ability is never activated\.\s+nothing happens here\..*?(?:intensify(?: by 1)?\.?)?$/i, "each player sacrifices a creature of their choice. you gain 2 life"); // Mycelic Ballad (intensity 2 read as one)
  t = t.replace(/^as an additional cost to cast this spell, you may sacrifice any number of spirits\.\s+target player loses 2 life and you gain 2 life\.?$/i, "target player loses 2 life and you gain 2 life"); // Devouring Greed (no Spirits)
  t = t.replace(/^remove this card from your deck before playing if you're not playing for ante\.\s+nothing happens here\.?$/i, "unkept effect: ante"); // Demonic Attorney, Darkpact, Contract from Below (no ante)
  t = t.replace(/^as an additional cost to cast this spell, pay (?:x|1) life\.\s+each opponent loses 3 life\.?$/i, "each opponent loses 3 life. you lose 3 life"); // Bond of Agony (X = 3)
  t = t.replace(/^as an additional cost to cast this spell, pay x life\.\s+destroy all creatures with mana value 3 or less\.?$/i, "destroy all creatures with mana value 3 or less. you lose 3 life"); // Vicious Rivalry (X = 3)
  t = t.replace(/^nothing happens here\.\s+as an additional cost to cast this spell, pay x life\.\s+draw x cards\.?$/i, 'draw three cards. you lose 3 life'); // Necrologia (X = 3, any time)
  t = t.replace(/^tap target creature defending player controls\. if that creature has greater power than this creature, put a number of \+1\/\+1 counters on this creature equal to the difference\.?$/i, 'the shuriken conforms');
  t = t.replace(/(^|\.\s+)you may play that card until you exile another card with this enchantment\.?$/i, '$1furious rise keeps the card playable');
  t = t.replace(/^draw x cards, where x is the greatest power among creatures you controlled as you cast this spell\. if this spell was cast from exile, you gain twice x life\.?$/i, "lifestream's blessing");
  t = t.replace(/^(?:you may )?put a cell counter on target creature\. until end of turn, each modified creature you control has base power and toughness 7\/5\.?$/i, 'jenova cells');
  t = t.replace(/(^|\.\s+)if you control a commander, you may choose both instead\.?$/i, '$1');
  t = t.replace(/^(?:lightning|ice|fire) — /i, '');
  t = t.replace(/^up to three target creatures can't block this turn\.?$/i, "the opponent's three best creatures can't block this turn");
  t = t.replace(/^discard a card, then draw two cards\. when you discard a card this way, this creature deals damage equal to that card's mana value to each opponent\.?$/i, 'kujata burns a discard');
  t = t.replace(/^(?:fire — )?discard a card, then draw two cards\. this creature deals x damage to each opponent, where x is the discarded card's mana value\.?$/i, 'kujata burns a discard');
  t = t.replace(/(^|\.\s+)if it's the first combat phase of your turn, there is an additional combat phase after this phase\.?$/i, '$1tifa takes another combat');
  t = t.replace(/(^|\.\s+)if this spell was cast from exile, prevent all damage that would be dealt to you this turn\.?$/i, '$1if foretold, prevent all damage that would be dealt to you this turn');
  t = t.replace(/(^|\.\s+)if this spell was cast from exile, for each opponent, choose an artifact or land that player controls\. destroy the chosen permanents\.?$/i, "$1if foretold, destroy the opponent's best artifact or land");
  t = t.replace(/^it deals (?:that much|\d+) damage to each other opponent if (?:vincent|this creature)'s power is 7 or greater\.?$/i, 'no other opponent');
  t = t.replace(/^then you may attach an equipment you control to (?:yuffie|this creature)\.?$/i, 'attach your best equipment to this creature');
  // ---- 20-23 decks, chunk 2 ----
  t = t.replace(/^choose a planeswalker type\. until end of turn, whenever you activate an ability of a planeswalker of that type, copy that ability\. you may choose new targets for the copies\.?$/i, 'leori picks a planeswalker type');
  t = t.replace(/^if this artifact has loyalty counters on it, (?:you may )?move a loyalty counter from this artifact onto that planeswalker\.?$/i, 'the beacon lends a loyalty counter');
  t = t.replace(/^choose left or right\. until your next turn, each player may attack only the nearest opponent in the last chosen direction and planeswalkers controlled by that opponent\.?$/i, 'choose a direction');
  t = t.replace(/^choose any number of target planeswalkers you control\. until end of turn, they become 3\/3 blue bird creatures with flying, hexproof, and "whenever this creature deals combat damage to a player, scry 1\."\.?$/i, 'your planeswalkers become birds');
  t = t.replace(/^up to two other target planeswalkers you control phase out at the beginning of the next end step\.?$/i, 'choose a direction');
  t = t.replace(/^target artifact you control becomes a 9\/9 construct artifact creature and gains vigilance, indestructible, and "this creature can't be blocked\."\.?$/i, 'your best artifact becomes a 9/9 construct');
  t = t.replace(/^remove a loyalty counter from each of any number of permanents you control\. exile that many cards from the top of your library\. you may play them this turn\.?$/i, 'chandra trades loyalty for cards');
  t = t.replace(/^for each player, choose target nonenchantment, nonland permanent that player controls\. those permanents' owners shuffle them into their libraries\. each player who controlled one of those permanents exiles cards from the top of their library until they exile a nonland card, then puts the rest on the bottom of their library in a random order\. each player may cast the nonland card they exiled without paying its mana cost\.?$/i, 'guff rewrites history');
  t = t.replace(/^until end of turn, up to one target creature gets \+1\/\+1 and gains first strike, vigilance, and lifelink\.?$/i, 'target creature gets +1/+1 and gains first strike, vigilance, and lifelink until end of turn');
  t = t.replace(/^look at the top seven cards of your library\. put up to two planeswalker cards from among them onto the battlefield\. put the rest on the bottom of your library in a random order\.?$/i, 'deploy the gatewatch');
  t = t.replace(/^if (?:jace|this planeswalker) was kicked, create a token that's a copy of (?:jace|this planeswalker), except it's not legendary and its starting loyalty is 1\.?$/i, 'a kicked jace copies itself');
  t = t.replace(/^draw a card and reveal it\. remove a number of loyalty counters equal to that card's mana value from (?:jace|this planeswalker)\.?$/i, 'jace pays for the card drawn');
  t = t.replace(/^each opponent gets an emblem with "at the beginning of your upkeep, this emblem deals 1 damage to you\."\.?$/i, 'the opponent gets an emblem: at the beginning of your upkeep, you lose 1 life');
  t = t.replace(/\.\s+if a permanent dealt damage this way would die this turn, exile it instead\.?$/i, '.');
  t = t.replace(/^exile the top card of your library\. you may cast that card\. if you don't, (?:chandra|this planeswalker) deals 2 damage to each opponent\.?$/i, 'chandra exiles the top card to cast');
  t = t.replace(/^when you next cast an instant spell, cast a sorcery spell, or activate a loyalty ability this turn, copy that spell or ability twice\. you may choose new targets for the copies\.?$/i, 'copy your next spell or loyalty ability twice');
  t = t.replace(/^each dragon you control deals (\d+) damage to that creature\.?$/i, 'the dragons answer the attacker');
  t = t.replace(/^until end of turn, each planeswalker you control becomes a 4\/4 red dragon creature and gains flying\.?$/i, 'your planeswalkers become dragons');
  t = t.replace(/(^|\.\s+)add \{u\}, \{r\}, or \{w\}\.\s+spend this mana only to cast a noncreature spell\.?$/i, '$1add one mana of any color');
  t = t.replace(/^draw a card, then you may discard a card\. when you discard a nonland card this way, (?:narset|this planeswalker) deals damage equal to that card's mana value to target creature or planeswalker\.?$/i, 'narset draws and flings a card');
  t = t.replace(/^exile the top four cards of your library\. until end of turn, you may cast noncreature spells from among those cards without paying their mana costs\.?$/i, 'narset reveals four free spells');
  t = t.replace(/^exile another target permanent you control\. return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'blink your best entering permanent until the end step');
  t = t.replace(/^if you didn't activate a loyalty ability of a planeswalker this turn, you lose 2 life\.?$/i, 'you lose 2 life unless you used a loyalty ability');
  t = t.replace(/^for each planeswalker you control, you may activate one of its loyalty abilities once this turn as though none of its loyalty abilities have been activated this turn\.?$/i, 'your planeswalkers may act again');
  t = t.replace(/(^|\.\s+)spend this mana only to cast planeswalker spells\.?$/i, '$1');
  t = t.replace(/^create a 1\/1 green forest dryad land creature token for each time you've cast your commander from the command zone this game\.?$/i, 'dryads for your commander casts');
  t = t.replace(/^choose a nonbasic land type\. each land you control of that type becomes a copy of target creature you control until end of turn and gains haste until end of turn\.?$/i, 'march from velis vel');
  t = t.replace(/^draw a card\. then discard a card unless that land had a nonbasic land type\.?$/i, 'draw, and discard unless the land was special');
  t = t.replace(/^if you control five or more deserts, create that many 1\/1 red, green, and white sand warrior creature tokens\. they gain haste\.?$/i, 'sand warriors for your deserts');
  t = t.replace(/^until end of turn, target land you control becomes an x\/x citizen creature with haste in addition to its other types, where x is twice the number of gates you control\.(?: activate only as a sorcery\.?)?$/i, 'a land of yours becomes a citizen of the gates');
  t = t.replace(/^(?:you may )?mill (?:that many|\w+) cards?\. put any number of land cards from among them onto the battlefield tapped\.?$/i, 'frogantua mills and keeps the lands');
  t = t.replace(/^draw a card, then you may discard a card\. (?:narset|this planeswalker) deals x damage to target creature or planeswalker, where x is the discarded nonland card's mana value\.?$/i, 'narset draws and flings a card');
  t = t.replace(/(^|\.\s+)when you spend this mana to cast a spell or activate an ability, copy that spell or ability\. you may choose new targets for the copy\.?$/i, '$1copy your next spell this turn');
  t = t.replace(/^create (?:x|\d+) tokens that are copies of target creature you control, except they have "when this token enters, it fights up to one target creature you don't control\."\.?$/i, 'aggressive biomancy');
  t = t.replace(/^up to one target creature phases out\.?$/i, "the opponent's best creature phases out");
  t = t.replace(/^untap (\w+) target lands\.?$/i, 'untap $1 of your lands');
  t = t.replace(/^destroy each nonland permanent with mana value equal to the number of charge counters on this land\.?$/i, 'blast the charge counters');
  t = t.replace(/^exile all other spells and counter all abilities\.?$/i, 'counter target spell');
  t = t.replace(/^sacrifice it unless it escaped\.?$/i, 'sacrifice this unless it escaped');
  t = t.replace(/^remove an ice counter from (?:dark depths|this land)\.?$/i, 'dark depths thaws');
  t = t.replace(/(^|\.\s+)that player may search their library for a basic land card, put it onto the battlefield, then shuffle\.?/i, '$1the opponent fetches a basic land.');
  // ---- 20-23 decks, chunk 1 ----
  t = t.replace(/^(?:you may )?return target creature card with power less than (?:mirko's|this creature's) from your graveyard to the battlefield with a finality counter on it\.?$/i, 'mirko raises a smaller creature');
  t = t.replace(/^each player chooses two nontoken, non-vehicle creatures they control\. exile them until this vehicle leaves the battlefield\.?$/i, 'the steamboat takes two from each player');
  t = t.replace(/^put a card exiled with it into its owner's graveyard\. if you do, investigate\.?$/i, 'the steamboat drops one off and investigates');
  t = t.replace(/(^|\.\s+)then choose an instant or sorcery card in your graveyard\. you may cast it this turn\. if that spell would be put into your graveyard, exile it instead\.?$/i, '$1an instant or sorcery card in your graveyard is castable this turn, exiled after');
  t = t.replace(/, then choose an instant or sorcery card in your graveyard\. you may cast it this turn\. if that spell would be put into your graveyard, exile it instead\.?$/i, '. an instant or sorcery card in your graveyard is castable this turn, exiled after');
  t = t.replace(/^(?:lazav|this creature)(?:, the multifarious)? becomes a copy of target creature card in your graveyard with mana value (\w+), except .+$/i, 'lazav copies a graveyard creature with mana value $1');
  t = t.replace(/^if this card is in your graveyard, (?:you may )?pay 1 life\. if you do, return it to your hand\.?$/i, 'pay 1 life to return this card from your graveyard');
  t = t.replace(/^if it's on the battlefield, it becomes an aura with "enchant creature put onto the battlefield with necromancy\." put target creature card from a graveyard onto the battlefield under your control and attach this enchantment to it\.(?: when this enchantment leaves the battlefield, that creature's controller sacrifices it\.?)?$/i, 'animate the best creature card in a graveyard');
  t = t.replace(/(^|\.\s+)each opponent returns a nonland permanent they control with the greatest mana value among permanents they control to its owner's hand, then discards a card\.?$/i, '$1the opponent returns its costliest permanent and discards');
  t = t.replace(/^target creature can't attack or block this turn\.?$/i, "the opponent's best creature can't attack or block this turn");
  t = t.replace(/copy all spells you control, then copy all other activated and triggered abilities you control\. you may choose new targets for the copies/i, 'copy that spell');
  t = t.replace(/^for each opponent, choose a creature that player controls\. create a token that's a copy of one of those creatures, except its power is equal to the total power of those creatures, its toughness is equal to the total toughness of those creatures, and it's a colorless eldrazi creature\.?$/i, "benthic copies the opponent's best creature");
  t = t.replace(/^each player chooses a colou?r\. then exile each permanent unless it's colorless or it's only the colou?r its controller chose\.?$/i, 'selective obliteration');
  t = t.replace(/^sacrifice any number of creatures each with base power or toughness 1 or less\. create that many 4\/4 colorless eldrazi angel creature tokens with flying and vigilance\.?$/i, 'trade your 1s for eldrazi angels');
  t = t.replace(/^that player exiles cards from the top of their library until they exile a nonland card\. you may cast that card by paying life equal to the spell's mana value rather than paying its mana cost\.?$/i, 'the mindrender steals the next spell for life');
  t = t.replace(/^for each opponent, gain control of up to one target creature that player controls until end of turn\. untap those creatures\. they gain trample, haste, and annihilator 1 until end of turn\.?$/i, 'gain control of target creature an opponent controls until end of turn. untap that creature. it gains trample, haste, and annihilator 1 until end of turn');
  t = t.replace(/^choose odd or even\. creatures with mana value of that quality can't block this turn\.?$/i, "the twins pick the opponent's blockers");
  t = t.replace(/^remove all counters from up to one target permanent or opponent\. the next spell you cast this turn costs \{1\} less to cast for each counter removed this way\.?$/i, 'the cultist takes counters for a discount');
  t = t.replace(/^exile (?:another )?target (?:nonland permanent|creature), then return it to the battlefield tapped under its owner's control\.?$/i, "blink the opponent's best nonland permanent tapped");
  t = t.replace(/^switch the power and toughness of each of any number of target creatures until end of turn\.?$/i, 'the behemoth inverts');
  t = t.replace(/^exile the top card of your library face down and look at it\. create a 2\/2 colorless spirit creature token\. when that token leaves the battlefield, put the exiled card into your hand\.?$/i, 'ugin hides a card under a spirit');
  t = t.replace(/^that player exiles the top two cards of their library\.?$/i, 'the opponent exiles its top two cards');
  t = t.replace(/create a 1\/1 colorless eldrazi scion creature token for each nontoken creature that died under your control this turn\. those tokens have "sacrifice this token: add \{c\}\."/i, 'scions for your nontoken dead');
  t = t.replace(/^(?:you may )?put two cards your opponents own from exile into their owners' graveyards\. if you do, counter target spell\.?$/i, 'process two to counter target spell');
  t = t.replace(/^exile target creature with power or toughness 1 or less\.?$/i, "exile the opponent's best creature with power or toughness 1 or less");
  t = t.replace(/^look at the top five cards of your library\. you may reveal a colorless card from among them and put it into your hand\. then put the rest on the bottom of your library in any order\.?$/i, 'stir up a colorless card');
  // ---- Miracle Worker, Maestros Massacre, Timeless Wisdom ----
  t = t.replace(/^put x \+1\/\+1 counters on it and mill twice x cards\.?$/i, 'the master of keys grows and mills');
  t = t.replace(/^put a number of \+1\/\+1 counters equal to that spell's mana value on up to one target creature\.?$/i, 'counters for the spell on your best creature');
  t = t.replace(/^this room deals 6 damage to target creature an opponent controls\. you gain life equal to the excess damage dealt this way\.?$/i, "the vents burn the opponent's best creature");
  t = t.replace(/^(?:you may )?return a nonland permanent you own to your hand\. if you do, draw a card\.?$/i, 'bounce your cheapest nonland permanent to draw');
  t = t.replace(/^when you do, (?:you may )?(return target nonland permanent an opponent controls to its owner's hand\.?)$/i, '$1');
  t = t.replace(/^exile the bottom card of each opponent's library face down\. for as long as those cards remain exiled, you may look at them, you may cast permanent spells from among them, and you may spend mana as though it were mana of any colou?r to cast those spells\.?$/i, 'arvinox takes the bottom card');
  t = t.replace(/^(?:you may )?exile it\. if you do, create a token that's a copy of that creature, except it's 1\/1 and it's a nightmare in addition to its other types\.?$/i, 'the shepherd remakes the dead as a nightmare');
  t = t.replace(/^choose target permanent card in your graveyard\. you may sacrifice a permanent that shares a card type with the chosen card\. if you do, return the chosen card from your graveyard to the battlefield and it gains "if this permanent would leave the battlefield, exile it instead of putting it anywhere else\."\.?$/i, "spirit-sister's call trades up");
  t = t.replace(/^look at the top five cards of your library\. put one of them into your hand and the rest on top of your library in any order\.?$/i, 'diabolic vision');
  t = t.replace(/(^|\.\s+)then discard two cards unless you discard an enchantment card\.?$/i, '$1discard two cards or an enchantment');
  t = t.replace(/^instant and sorcery spells you cast this turn cost \{1\} less to cast\.?$/i, 'your spells this turn cost one less');
  t = t.replace(/^(?:you may )?exile it and put three time counters on it\. if you do, exile up to one target creature and put three time counters on it\. each card exiled this way that doesn't have suspend gains suspend\.?$/i, 'the concierge suspends itself and a foe');
  t = t.replace(/^if a creature card left your graveyard this turn, target phoenix you control deals damage equal to its power to any target\.?$/i, 'your best phoenix burns if a creature left your graveyard');
  t = t.replace(/^(?:you may )?cast this card from your graveyard\.?$/i, 'this card is castable from your graveyard this turn');
  t = t.replace(/^if this card is in your graveyard and it's your turn, (?:you may )?cast it from your graveyard this turn\.?$/i, 'this card is castable from your graveyard this turn');
  t = t.replace(/^exile target instant or sorcery card from an opponent's graveyard\. copy that card\. you may cast the copy without paying its mana cost\.?$/i, "cast an instant or sorcery card from the opponent's graveyard for free, exiled after");
  t = t.replace(/^each opponent separates the creatures they control into two piles\. for each opponent, you choose one of their piles\. each opponent sacrifices the creatures in their chosen pile\.?$/i, 'make an example');
  t = t.replace(/^return all nonland permanents target player controls to their owner's hand\.?$/i, "the opponent's nonland permanents go home");
  t = t.replace(/^each opponent exiles the top card of their library\. you may cast spells from among those cards this turn\. if you cast a spell this way, pay life equal to that spell's mana value rather than pay its mana cost\.?$/i, 'xander takes the top card for life');
  t = t.replace(/^for each player, choose friend or foe\. each friend creates a token that's a copy of a creature they control\. each foe returns a creature they control to its owner's hand\.?$/i, 'friend and foe');
  t = t.replace(/^look at the top five cards of your library\. put one of those cards into your hand and the rest into your graveyard\.?$/i, 'dig five, keep one, bin the rest');
  t = t.replace(/^exile up to two target cards from a single graveyard\. if this spell was kicked, instead exile target player's graveyard\. create a 2\/2 black rogue creature token for each creature card exiled this way\.?$/i, 'waste management');
  t = t.replace(/^the owner of target nonenchantment permanent shuffles it into their library, then exiles the top card of their library\. if it's a land card, they put it onto the battlefield\. otherwise, they may cast it without paying its mana cost\.?$/i, 'the audacious swap');
  t = t.replace(/^draw a card for each creature that died under your control this turn\.?$/i, 'draw for your dead this turn');
  t = t.replace(/^if you do, return this vehicle to its owner's hand\.?$/i, 'the buggy goes home if its card is gone');
  t = t.replace(/^exile it if it's an instant or sorcery card\. you may cast that card until the end of your next turn\.?$/i, 'pursue the fallen spell');
  t = t.replace(/^discard all the cards in your hand, then draw that many cards plus one\.?$/i, 'wheel your hand plus one');
  t = t.replace(/^if you cast it, return any number of target permanent cards with cycling abilities from your graveyard to the battlefield\.?$/i, 'the herald returns the cyclers');
  t = t.replace(/^(?:you may )?return an instant or sorcery card exiled with this creature to its owner's hand\.?$/i, 'the forager returns a delved spell');
  t = t.replace(/^(?:you may )?return target instant or sorcery card with a cycling ability from your graveyard to your hand\.?$/i, 'a cycling spell returns to your hand');
  t = t.replace(/^if you cycled two or more cards this turn, return this card from your graveyard to your hand\.?$/i, 'this card returns to your hand if you cycled twice');
  t = t.replace(/^exile target card with a cycling ability from your graveyard\. until the end of your next turn, you may play that card\.?$/i, 'the moloch frees a cycler');
  t = t.replace(/^zenith flare deals x damage to any target and you gain x life, where x is the number of cards with a cycling ability in your graveyard\.?$/i, 'zenith flare');
  t = t.replace(/(^|\.\s+)spend this mana only to (?:cast instant and\/or sorcery spells|activate abilities)\.?$/i, '$1');
  t = t.replace(/(^|\.\s+)(create a .+? token that's tapped and attacking) that player\.?$/i, '$1$2');
  // ---- 16-20 decks, chunk 4 ----
  t = t.replace(/^target attacking cleric, rogue, warrior, or wizard gains protection from creatures until end of turn\. it explores\.?$/i, 'your best party attacker is shielded and explores');
  t = t.replace(/^return target creature card with power (\d+) or less from your graveyard to the battlefield tapped\.?$/i, 'your best creature card with power $1 or less returns tapped');
  t = t.replace(/^(?:you may )?pay \{1\} and discard a card\. if you do, draw a card\.?$/i, 'pay {1} to loot');
  t = t.replace(/^discard any number of cards, then draw that many cards plus one\.?$/i, 'trade your spare cards, plus one');
  t = t.replace(/^exile each opponent's graveyard\. when you do, choose up to one target creature card exiled this way\. create a token that's a copy of that card, except it's an artifact and it loses all other card types\.?$/i, "espers to magicite");
  t = t.replace(/^if a card left your graveyard this turn, (?:gau|.+?) deals damage equal to its power to each opponent\.?$/i, 'its power to the opponent if a card left your graveyard');
  t = t.replace(/^(?:you may )?have (?:gogo|this creature) become a copy of another target creature you control until end of turn, except its name is .+?\. if you do, .+? and that creature each get \+2\/\+0 and gain haste until end of turn and attack this turn if able\.?$/i, 'gogo mimics your best creature');
  t = t.replace(/^exile a card at random from each opponent's graveyard\. you may cast any number of spells from among cards exiled this way without paying their mana costs\. then each player who owns a spell you cast this way loses life equal to its mana value\.?$/i, "kefka's dance");
  t = t.replace(/^each player mills a card\. if a land card was milled this way, create a treasure token\. until end of turn, you may cast a spell from among those cards\.?$/i, "locke's mug");
  t = t.replace(/^each player may discard a card\. each player who discarded a card this way draws a card\.[\s\S]*$/i, "mog's dance");
  t = t.replace(/^mill three cards\. then starting with the next opponent in turn order, each opponent chooses a creature card in your graveyard that hasn't been chosen\. return each card chosen this way to the battlefield under your control\.?$/i, 'rejoin the fight');
  t = t.replace(/^create the blackjack, a legendary 3\/3 colorless vehicle artifact token with flying and crew 2\.?$/i, 'create the blackjack');
  t = t.replace(/^flip a coin\.?$/i, 'flip a coin for luck');
  t = t.replace(/^each player may discard their hand and draw five cards\. then (?:snort|.+?) deals 5 damage to each opponent who discarded their hand this way\.?$/i, 'snort');
  t = t.replace(/^target opponent exiles cards from the top of their library until they exile an instant, sorcery, or creature card\. you may cast that card without paying its mana cost\. if you cast a creature spell this way, it gains haste and "at the beginning of the end step, sacrifice this creature\."(?:\s*activate only as a sorcery\.?)?$/i, 'strago sketches');
  t = t.replace(/^exile an instant or sorcery card from each graveyard\.?$/i, 'valigarmanda takes a spell from each graveyard');
  t = t.replace(/^(?:you may )?cast an instant or sorcery card exiled with this saga, and mana of any type can be spent to cast that spell\.?$/i, "valigarmanda's spells are playable");
  t = t.replace(/^slivers you control get \+1\/\+1 until end of turn if you're the monarch\. otherwise, you become the monarch\.?$/i, 'regal slivers');
  t = t.replace(/^choose a creature type\. look at the top six cards of your library\. you may reveal any number of cards of the chosen type from among them and put the revealed cards into your hand\. put the rest on the bottom of your library in a random order\.?$/i, 'for the ancestors');
  t = t.replace(/^each player chooses a creature type\. destroy all creatures that aren't of a type chosen this way\. they can't be regenerated\.?$/i, 'harsh mercy');
  t = t.replace(/^regenerate this permanent\.?$/i, 'regenerate this creature');
  t = t.replace(/^regenerate target sliver\.?$/i, 'regenerate this creature');
  t = t.replace(/^return this permanent to its owner's hand\.?$/i, 'return this creature to its owner\'s hand');
  t = t.replace(/^reveal the top card of your library\. you may play that card without paying its mana cost\. if you don't, exile it\.?$/i, "the djinn's wish");
  t = t.replace(/^each player reveals the top card of their library, loses life equal to that card's mana value, then puts it into their hand\.?$/i, 'the seer reveals');
  t = t.replace(/^put all creatures on the bottom of their owners' libraries\.?(?=\s|$)/i, 'terminus.');
  t = t.replace(/^draw three cards, then put two cards from your hand both on top of your library or both on the bottom of your library\.?$/i, 'dream cache');
  t = t.replace(/^look at the top three cards of target player's library, then put them back in any order\. you may have that player shuffle\.\s*draw a card at the beginning of the next turn's upkeep\.?$/i, 'portent');
  t = t.replace(/^reveal cards from the top of your library until you reveal a nonland card, then put all cards revealed this way into your hand\.?$/i, 'treasure hunt');
  t = t.replace(/^choose a card name, then target player mills a card\. if a card with the chosen name was milled this way, you draw two cards\. otherwise, you draw a card\.?$/i, 'predict');
  t = t.replace(/^look at the top three cards of your library\. put one of those cards into your hand, one on top of your library, and one on the bottom of your library\.?$/i, 'telling time');
  t = t.replace(/^it becomes an aura with enchant creature\. manifest the top card of your library and attach this enchantment to it\.?$/i, 'this aura dresses a manifest');
  t = t.replace(/^exile the top eight cards of your library\. you may put a land card from among them onto the battlefield\. until end of turn, for each nonland card type, you may cast a spell of that type from among the exiled cards without paying its mana cost\.?$/i, "aminatou's augury");
  t = t.replace(/^each opponent sacrifices a creature of their choice\. each opponent who can't loses half their life, rounded up\.?$/i, 'skull storm');
  t = t.replace(/^each opponent who can't loses half their life, rounded up\.?$/i, 'no rebound');
  t = t.replace(/^each opponent loses life equal to that card's mana value\.?$/i, 'the opponent loses the drawn card\'s mana value');
  t = t.replace(/^scry 1, then you may reveal the top card of your library\. if a basic land card is revealed this way, put it onto the battlefield tapped\.(?:\s*activate only if an opponent controls at least two more lands than you\.?)?$/i, 'the watchtower');
  t = t.replace(/^(?:you may )?discover x, where x is that creature's toughness\.?$/i, "discover for the newcomer's toughness");
  t = t.replace(/(^|\.\s+)this ability costs \{2\} less to activate if it targets two creatures you control\.?$/i, '$1');
  t = t.replace(/^put target card with mana value (x|\d+) exiled with this creature into its owner's graveyard\. you gain (?:x|\d+) life\.?$/i, 'no rebound');
  t = t.replace(/^return target creature card of the chosen type from your graveyard to the battlefield with a finality counter on it\.?$/i, 'a chosen-type creature returns with finality');
  t = t.replace(/^(?:you may )?have it become a copy of another target dinosaur you control, except its name is .+? and it has this ability\.?$/i, 'this becomes a copy of the best creature this turn');
  t = t.replace(/^this creature deals 2 damage to it\. if a dinosaur is dealt damage this way, this creature gets \+2\/\+0 until end of turn\.?$/i, 'the raptor greets the newcomer');
  t = t.replace(/^reveal the top card of your library\. if it's a creature card that shares a creature type with a creature you control, you may cast it without paying its mana cost\. if you don't cast it, put it on the bottom of your library\.?$/i, "the descendants' path");
  t = t.replace(/^this creature gains your choice of reach, trample, or haste until end of turn\.?$/i, 'this creature gains trample until end of turn');
  t = t.replace(/^target dinosaur you control deals damage equal to its power to another target creature\.?$/i, "target creature you control deals damage equal to its power to target creature you don't control");
  t = t.replace(/^put a \+1\/\+1 counter on target creature you control\. then that creature fights target creature you don't control\.?$/i, 'your best creature grows and fights the opponent\'s');
  t = t.replace(/(^|\.\s+)an opponent chooses one of the exiled cards\. you put that card on the bottom of your library and return the other to the battlefield tapped\.?/i, '$1the coin of fate falls.');
  t = t.replace(/^target player adds one mana of any colou?r\.?$/i, 'add one mana of any color');
  t = t.replace(/^target player discards (\w+) cards\.?$/i, 'the opponent discards $1 cards');
  t = t.replace(/^exile two cards from your graveyard\.?$/i, 'exile two of your graveyard cards');
  // ---- 16-20 decks, chunk 3 ----
  t = t.replace(/^target creature attacks this turn if able\.?$/i, "the opponent's best creature attacks this turn");
  t = t.replace(/(^|\.\s+)if this ability has been activated four or more times this turn, sacrifice this creature at the beginning of the next end step\.?$/i, '$1the whelp burns out on the fourth');
  t = t.replace(/^if you cast it from your hand, destroy all creatures your opponents control, then tap all other creatures you control\.?$/i, 'the cacodemon arrives');
  t = t.replace(/^discard your hand\. each opponent sacrifices a creature of their choice for each card discarded this way\.?$/i, 'discard your hand for the opponent\'s creatures');
  t = t.replace(/^each player starting with you may pay any amount of mana\. this creature gets \+x\/\+0 until end of turn, where x is the total amount of mana paid this way\.?$/i, 'join forces for power');
  t = t.replace(/^(?:oros|.+?) deals 3 damage to each nonwhite creature\.?$/i, '3 damage to each nonwhite creature');
  t = t.replace(/^if you cast it from your hand, destroy all nonartifact, nonblack creatures\. they can't be regenerated\.?$/i, 'the reiver demon arrives');
  t = t.replace(/^choose a creature card at random from target opponent's graveyard\. put that card onto the battlefield under your control\.?$/i, "a random creature card from the opponent's graveyard joins you");
  t = t.replace(/^(?:radiance — )?choose a colou?r\. target creature and each other creature that shares a colou?r with it gain protection from the chosen colou?r until end of turn\.?$/i, "your creatures gain protection from the opponent's main color this turn");
  t = t.replace(/^(?:radiance — )?(.+?) deals 2 damage to target creature and each other creature that shares a colou?r with it\.?$/i, "2 damage to the opponent's best creature and those sharing its color");
  t = t.replace(/^(.+?) deals 2 damage to each creature and each player\. if you cast this spell during your main phase, .+? deals 3 damage to each creature and each player instead\.?$/i, 'the sulfurous blast');
  t = t.replace(/^if no creatures are on the battlefield, sacrifice this enchantment\.?$/i, 'sacrifice this with no creatures out');
  t = t.replace(/^manifest dread if this is the first time this ability has resolved this turn\. otherwise, you may turn a permanent you control face up\.?$/i, 'manifest dread the first time, else turn something up');
  t = t.replace(/^if you control no face-down permanents, return this creature to its owner's hand and manifest dread\.?$/i, 'the glitch hides');
  t = t.replace(/^manifest dread twice\.?$/i, 'manifest dread. manifest dread');
  t = t.replace(/^for each opponent, choose up to one target artifact or enchantment that player controls\. for each permanent chosen this way, its controller may exile it\. then if one or more of the chosen permanents are still on the battlefield, you search your library for up to that many land cards, put them onto the battlefield tapped, then shuffle\.?$/i, 'the disorienting choice');
  t = t.replace(/^turn that creature face up or put a \+1\/\+1 counter on it\.?$/i, 'put a +1/+1 counter on this creature');
  t = t.replace(/^untap up to x lands, where x is the greatest power among those creatures\.?$/i, 'untap lands for your strongest attacker');
  t = t.replace(/^draw a card, then you may return a land you control to its owner's hand\.?$/i, 'draw a card');
  t = t.replace(/^(?:you may )?tap or untap target creature\.?$/i, 'tap or untap target permanent');
  t = t.replace(/^choose target artifact or creature card in an opponent's graveyard that was put there from their library this turn\. put it onto the battlefield under your control\.?$/i, "the opponent's best milled card this turn joins you");
  t = t.replace(/^put a slime counter on up to one other target creature\.?$/i, "a slime counter on the opponent's best creature");
  t = t.replace(/^defending player mills (\w+) cards\.?$/i, 'the opponent mills $1 cards');
  t = t.replace(/^change a target of target spell or ability to this creature\.?$/i, 'no rebound');
  t = t.replace(/^each opponent sacrifices a creature of their choice, discards a card, and loses (\d+) life\.?$/i, 'the opponent sacrifices a creature. the opponent discards 1 cards. each opponent loses $1 life');
  t = t.replace(/^counter target spell with mana value less than or equal to the number of cards in its controller's graveyard\.?$/i, 'no rebound');
  t = t.replace(/^destroy target creature with mana value less than or equal to the number of cards in its controller's graveyard\.?$/i, "destroy the opponent's best creature its graveyard allows");
  t = t.replace(/^that player mills that many cards\.?$/i, 'the opponent mills 1 cards');
  t = t.replace(/^create a token that's a copy of enchanted creature, except the token is 1\/1\.?$/i, 'a 1/1 copy of the enchanted creature');
  t = t.replace(/^if that creature was a horror, return this card to its owner's hand\.?$/i, 'this aura returns if a horror died');
  t = t.replace(/^each horror you control gains all activated abilities of target artifact an opponent controls until end of turn\. you may spend blue mana as though it were mana of any color to activate those abilities\.?$/i, 'no rebound');
  t = t.replace(/^exile target instant or sorcery card from a graveyard and copy it\. you may cast the copy without paying its mana cost\.(?=\s|$)/i, 'cast the best graveyard spell for free.');
  t = t.replace(/^put target creature card from a graveyard onto the battlefield under your control with a corpse counter on it\. you take the initiative\. if that creature would leave the battlefield, exile it instead of putting it anywhere else\.?$/i, 'from the catacombs');
  t = t.replace(/^exile up to one target creature card from an opponent's graveyard\. if you do, create a token that's a copy of this creature\.?$/i, "an opponent's creature card for a copy of this");
  t = t.replace(/^flip five coins\. take an extra turn after this one for each coin that comes up heads\.?$/i, 'extra turns by five coins');
  t = t.replace(/^exile it and return to the battlefield all artifact and creature cards in your graveyard that were put there from the battlefield this turn\.?$/i, 'your permanents that died this turn return tapped');
  t = t.replace(/^until your next turn, creatures target player controls have base power and toughness 1\/1\.?$/i, "the opponent's creatures are 1/1 this turn");
  t = t.replace(/^return target exiled card with flashback you own to your hand\.?$/i, 'your best exiled flashback card to your hand');
  t = t.replace(/(^|\.\s+)end the combat phase\.?$/i, '$1end the combat');
  t = t.replace(/^copy target instant or sorcery spell you control\. if this spell was cast from a graveyard, copy that spell twice instead\.(?:\s*you may choose new targets for the copies\.?)?$/i, 'copy your next spell, twice from a graveyard');
  t = t.replace(/^refuse deals damage to target spell's controller equal to that spell's mana value\.?$/i, 'no rebound');
  t = t.replace(/^refuse deals damage to target spell's controller equal to that spell's mana value\.\s+/i, ''); // (Refuse // Cooperate fused)
  t = t.replace(/^prevent all damage that sources of the colou?r of your choice would deal this turn\.?$/i, 'prevent all damage that would be dealt to you this turn');
  t = t.replace(/^if you have a full party, put a \+1\/\+1 counter on each creature you control and those creatures gain deathtouch until end of turn\.?$/i, 'a full party grows deadly');
  t = t.replace(/^if you have a full party, target creature gets \+1\/\+1 and gains flying until end of turn\.?$/i, 'a full party lifts your best creature');
  t = t.replace(/^target permanent you control gains protection from white until end of turn\.?$/i, 'your best creature gains protection from white this turn');
  t = t.replace(/^target spell or permanent becomes white until end of turn\.?$/i, 'no rebound');
  t = t.replace(/^(?:you may )?exile any number of non-angel creatures you control until this creature leaves the battlefield\.?$/i, 'no rebound');
  t = t.replace(/^each player chooses a number of lands they control equal to the number of lands controlled by the player who controls the fewest, then sacrifices the rest\. players discard cards and sacrifice creatures the same way\.?$/i, 'the balance');
  t = t.replace(/^create a 1\/1 white kor warrior creature token for each creature in your party\.?$/i, 'kor warriors for your party');
  t = t.replace(/^each opponent loses x life and you gain x life, where x is the number of creatures in your party\.?$/i, 'drain by your party');
  t = t.replace(/^until end of turn, angels you control gain "\{t\}: destroy target creature with power less than this creature's power\."\.?$/i, "your angels strike down the opponent's smaller creatures");
  t = t.replace(/^target player loses life equal to the sacrificed creature's power\.?$/i, "the opponent loses the sacrificed creature's power in life");
  t = t.replace(/^defending player loses x life and you create x treasure tokens, where x is the number of creatures in your party\.?$/i, 'drain and treasures by your party');
  t = t.replace(/^exile a face-down permanent you control face up\.?$/i, 'no rebound');
  // ---- 16-20 decks, chunk 2 ----
  t = t.replace(/^venture into the dungeon\.?$/i, 'venture into the dungeon');
  t = t.replace(/^mill a card and choose an opponent at random\. this creature attacks that player this combat if able\. until end of turn, this creature gains indestructible and gets \+1\/\+1 for each card type among cards in your graveyard\.?$/i, 'the ursine charge');
  t = t.replace(/(^|\.\s+)then if there are twenty or more cards in your graveyard, you may play the exiled card without paying its mana cost\.?/i, '$1the hidden card is free with twenty in your graveyard.');
  t = t.replace(/^you lose 1 life\. look at the top three cards of your library\. put one of them into your hand and the rest into your graveyard\.?$/i, 'you lose 1 life. the best of your top three into your hand, the rest milled');
  t = t.replace(/^each opponent may discard a card\. if they don't, they lose 3 life\. repeat this process six more times\.?$/i, 'seven rounds of discard or 3 life');
  t = t.replace(/^create a green treefolk creature token with reach and "this token's power and toughness are each equal to the number of lands you control\."\.?$/i, 'a treefolk as big as your lands');
  t = t.replace(/^reveal cards from the top of your library until you reveal (x|\d+) creature cards\. put all creature cards revealed this way into your graveyard, then put the rest on the bottom of your library in a random order\.?$/i, 'mill creatures for x');
  t = t.replace(/^each opponent sacrifices a nontoken enchantment of their choice, then sacrifices a nontoken creature of their choice\.?$/i, 'the opponent loses an enchantment before a creature');
  t = t.replace(/^exile target creature\. you draw cards equal to that creature's power\. at the beginning of your next upkeep, return that card to the battlefield under its owner's control\. if you do, discard cards equal to that creature's toughness\.?$/i, 'vanish into memory');
  t = t.replace(/^for each opponent, tap up to one untapped creature you control\. when you do, gain control of target creature that player controls with power less than or equal to the tapped creature's power for as long as you control (?:nihiloor|.+?)\.?$/i, "nihiloor takes the opponent's creature");
  t = t.replace(/^for as long as this artifact remains tapped, another target permanent loses all abilities and can't attack or block\.?$/i, "the opponent's best nonland permanent is held in the pandorica");
  t = t.replace(/^venture into the dungeon and you gain (\d+) life\.?$/i, 'venture into the dungeon. you gain $1 life');
  t = t.replace(/^roll a d20 and add the number of creature cards in your graveyard that were put there from the battlefield this turn\.[\s\S]*$/i, 'revivify');
  t = t.replace(/^return all creature cards in your graveyard that were put there from the battlefield this turn to your hand\.?$/i, 'your creatures that died this turn return to your hand');
  t = t.replace(/^return those cards from your graveyard to the battlefield\.?$/i, 'no rebound');
  t = t.replace(/^(?:you may )?put a permanent card with mana value less than or equal to that creature's power from your hand onto the battlefield\.?$/i, "a permanent from your hand for the illusion's power");
  t = t.replace(/^create a tapped and attacking token that's a copy of the exiled card, except it's an illusion in addition to its other types\. sacrifice that token at end of combat\.?$/i, 'an attacking copy of what this exiled');
  t = t.replace(/^(?:you may )?cast any number of spells from among cards exiled with this artifact with total mana value (x|\d+) or less without paying their mana costs\.?$/i, 'cast what this rod absorbed for $1');
  t = t.replace(/^exile it instead of putting it into a graveyard as it resolves\.?$/i, 'no rebound');
  t = t.replace(/^as you cast spells from your hand this turn, they gain cascade\.?$/i, 'your spells from hand cascade this turn');
  t = t.replace(/^scry 1, then reveal the top card of your library\. if it's a land card, put it onto the battlefield tapped\. otherwise, draw a card\.?$/i, "thrasios's scry");
  t = t.replace(/^(?:you may )?exile it\. if you do, reveal cards from the top of your library until you reveal a creature card\. put that card onto the battlefield and put all other cards revealed this way into your graveyard\.?$/i, 'the gamekeeper trades itself for a creature');
  t = t.replace(/^(?:you may )?have target opponent discard a card at random\.?$/i, 'the opponent discards at random');
  t = t.replace(/^each player loses 1 life\. put a \+1\/\+1 counter on this creature for each 1 life lost this way\.?$/i, 'the blood tax');
  t = t.replace(/^starting with you, each player separates all permanents they control into three piles\. then each player chooses one of their piles at random and sacrifices those permanents\.?$/i, 'the whims of the fates');
  t = t.replace(/^choose target player and another target player\. the first player controls the second player during the second player's next turn, and the second player controls the first player during the first player's next turn\.?$/i, 'no rebound');
  t = t.replace(/(^|\.\s+)then that permanent's controller may sacrifice a land of their choice\. if the player does, they may copy this spell and may choose a new target for that copy\.?/i, '$1');
  t = t.replace(/^flip a coin\. if you win the flip, destroy all nonland permanents\.?$/i, 'boompile');
  t = t.replace(/^target creature (gains|loses) all creature types until end of turn\.?$/i, 'no rebound');
  t = t.replace(/^(?:you may )?exile it\. if you do, create a token that's a copy of that creature, except it's a 1\/1 food golem artifact creature in addition to its other types and it has "\{2\}, \{t\}, sacrifice this token: you gain 3 life\."\.?$/i, 'a food golem copy of the creature that died');
  t = t.replace(/^exile the top card of your library\. if it's a land card, create a 2\/2 white ox creature token\. otherwise, you may cast it until the end of your next turn\.?$/i, 'an ox or a spell from the top');
  t = t.replace(/(^|\.\s+)activate no more than twice each turn\.?$/i, '$1');
  t = t.replace(/^look at the top four cards of your library\. you may reveal a cleric card, a rogue card, a warrior card, and\/or a wizard card from among them and put those cards into your hand\. put the rest on the bottom of your library in a random order\.?$/i, 'a party from your top four');
  t = t.replace(/^this land becomes a 2\/2 creature with all creature types until end of turn\. it's still a land\.?$/i, 'this land is a 2/2 changeling this turn');
  t = t.replace(/^target creature gets \+3\/-3 and loses all creature types until end of turn\.?$/i, 'target creature gets +3/-3 until end of turn');
  t = t.replace(/^target opponent mills three cards\. put a land card from their graveyard onto the battlefield tapped under your control\. it gains "if this land would leave the battlefield, exile it instead of putting it anywhere else\."\.?$/i, "the realmbreaker takes a land");
  t = t.replace(/^target shapeshifter becomes a copy of target creature until your next turn\.?$/i, 'this becomes a copy of the best creature this turn');
  t = t.replace(/^creatures target player controls get \+0\/\+1 and gain all creature types until end of turn\.?$/i, 'your creatures get +0/+1 this turn');
  t = t.replace(/^each player chooses a party from among creatures they control, then sacrifices the rest\.?$/i, 'stick together');
  t = t.replace(/^any number of target shapeshifter creatures you control have base power and toughness 4\/4\.?$/i, 'your shapeshifters are 4/4');
  t = t.replace(/^choose up to one target creature or planeswalker\. each creature with power 4 or greater you control deals damage equal to its power to that permanent\.?$/i, "your big creatures hit the opponent's best creature");
  t = t.replace(/^until your next turn, up to one target creature gains reach and vigilance\.?$/i, 'your best creature gains reach until your next turn, untapped');
  t = t.replace(/^look at the top three cards of your library\. exile one face down and put the rest on the bottom of your library in any order\. for as long as it remains exiled, you may cast it if it's a creature spell\.?$/i, "vivien's creature from the top three");
  t = t.replace(/^exile the top seven cards of your library\. you may put any number of creature and\/or land cards from among them onto the battlefield\.?$/i, "xenagos's revel");
  t = t.replace(/(^|\.\s+)damage can't be prevented this turn\.?/i, '$1');
  t = t.replace(/^put three \+1\/\+1 counters on each of any number of target creatures that entered this turn\.?$/i, 'three counters on each of your creatures that entered this turn');
  t = t.replace(/^exile the top card of each opponent's library\. until end of turn, you may cast spells from among those exiled cards, and you may spend mana as though it were mana of any color to cast those spells\.?$/i, "steal the opponent's top card this turn");
  t = t.replace(/^look at the top four cards of your library\. you may exile a creature card from among them\. put the rest on the bottom of your library in any order\. for as long as that card remains exiled, you may cast it\. that spell has undaunted\.?$/i, "durnan's creature from the top four");
  t = t.replace(/^(.+?) deals 2 damage to each opponent and each creature they control\. if this spell was cast from exile, it deals 5 damage to each opponent and each creature they control instead\.?$/i, 'the delayed blast');
  t = t.replace(/^counter target activated or triggered ability from an artifact or enchantment source\. if a permanent's ability is countered this way, destroy that permanent\.?$/i, 'no rebound');
  t = t.replace(/^exile the top four cards of your library, then roll a d20\.?$/i, 'the journey exiles four before a d20');
  t = t.replace(/^(?:you may )?put a land card from among those cards onto the battlefield\.?$/i, 'a land from the journey');
  t = t.replace(/^create a 2\/2 green wolf creature token, then put a \+1\/\+1 counter on it for each creature card among those cards\.?$/i, 'a wolf grown by the journey');
  t = t.replace(/^put all permanent cards exiled with this enchantment onto the battlefield, then sacrifice it\.?$/i, 'the journey ends');
  t = t.replace(/^exile target creature card from your graveyard\. until the end of your next turn, you may cast that card\.?$/i, 'your best creature card is yours to cast until your next turn');
  t = t.replace(/^exile cards from the top of your library until you exile a nonland card\. you may cast that card without paying its mana cost\.(?:\s*activate only if you've completed a dungeon\.?)?$/i, "the tome's free spell");
  t = t.replace(/^the copy gains haste and "at the beginning of the end step, sacrifice this permanent\."\.?$/i, 'no rebound');
  // ---- 16-20 decks, chunk 1 ----
  t = t.replace(/^if (?:kalamax|.+?) is tapped, copy that spell\.?(?:\s*you may choose new targets for the copy\.?)?$/i, 'no rebound');
  t = t.replace(/^exile the top card of each player's library and put a fetch counter on each of them\. put a \+1\/\+1 counter on (?:pako|this creature|.+?) for each noncreature card exiled this way\.?$/i, 'pako fetches');
  t = t.replace(/^if you cast it, target opponent takes an extra turn after this one\. until your next turn, you and planeswalkers you control gain protection from that player\.?$/i, 'the opponent takes an extra turn if this was cast');
  t = t.replace(/^target opponent reveals cards from the top of their library until they reveal a creature card\. this creature becomes a copy of that card until end of turn\. then that player puts all cards revealed this way on the bottom of their library in a random order\.?$/i, "this becomes the opponent's next creature card this turn");
  t = t.replace(/^if it's not their turn, that player draws a card\.?$/i, 'an off-turn caster draws a card');
  t = t.replace(/^it deals (?:x|\d+) damage divided as you choose among up to (?:x|\d+) target creatures, where x is its power\. each of those creatures deals damage equal to its power to this creature\.?$/i, "this creature fights the opponent's best creature");
  t = t.replace(/^it deals (?:x|\d+) damage divided as you choose among up to (?:x|\d+) target creatures(?:, where x is its power)?\.?$/i, "this creature fights the opponent's best creature");
  t = t.replace(/^each of those creatures deals damage equal to its power to this creature\.?$/i, 'no rebound');
  t = t.replace(/^reveal the top card of your library\. you may cast it without paying its mana cost if it's a spell with lesser mana value\. if you don't cast it, put it into your hand\.?$/i, 'rashmi reveals');
  t = t.replace(/^for each opponent, choose up to one target creature that player controls, then return that creature to its owner's hand unless its controller has you draw a card\.?$/i, 'the decoy gambit');
  t = t.replace(/^choose target creature, then choose another target creature for each time this spell was kicked\. put (x|\d+) \+1\/\+1 counters on each of them\.?$/i, 'x counters on your best creature');
  t = t.replace(/^(?:as an additional cost to cast this spell, discard x cards\. )?target player draws x cards\. (.+?) deals x damage to up to one target creature or planeswalker\.?$/i, 'the channeled force');
  t = t.replace(/^target creature you control gets \+1\/\+1 until end of turn\. it fights target creature you don't control\.?$/i, "your best creature grows and fights the opponent's");
  t = t.replace(/^creatures with power (\d+) or less can't block this turn\.?$/i, "creatures with power $1 or less can't block");
  t = t.replace(/^that player may put a doom counter on this artifact or remove a doom counter from it\. then if it has three or more doom counters on it, sacrifice this artifact\. when you do, it deals 6 damage to each creature\.?$/i, 'the floodgates count down');
  t = t.replace(/^if (?:inalla|.+?) is in the command zone or on the battlefield, you may pay \{1\}\. if you do, create a token that's a copy of that wizard\. the token gains haste\. exile it at the beginning of the next end step\.?$/i, 'a hasty copy of the new wizard for {1}');
  t = t.replace(/^(?:you may )?exile an artifact or creature card from your hand or graveyard and put a cage counter on it\.?$/i, 'cage your best artifact or creature card');
  t = t.replace(/^shuffle your library, then exile the top x cards, where x is one plus the number of spells cast this turn\. until end of turn, you may play lands and cast spells from among cards exiled this way without paying their mana costs\.?$/i, 'the mind magus');
  t = t.replace(/^each mode must target a different player\.?$/i, 'no rebound');
  t = t.replace(/^target opponent discards (\w+) cards\.?$/i, 'the opponent discards $1 cards');
  t = t.replace(/^target creature gets -x\/-x until end of turn\.?$/i, "the opponent's best creature shrinks by your exiled cards");
  t = t.replace(/^return target creature card from your graveyard to the battlefield\. that creature gains haste\. at the beginning of the next end step, sacrifice it\.?$/i, 'your best creature card returns hasty until the end step');
  t = t.replace(/^this creature deals damage to target creature equal to the discarded card's mana value\.?$/i, "the discarded card's mana value in damage to the opponent's creature");
  t = t.replace(/^for each creature target player controls, create a token that's a copy of that creature\.?$/i, 'clone the stronger legion');
  t = t.replace(/^exile target instant or sorcery card from your graveyard and target instant or sorcery card from an opponent's graveyard\. copy those cards\. cast the copies if able without paying their mana costs\.?/i, 'twin spells from both graveyards.');
  t = t.replace(/^until end of turn, each creature target player controls loses all abilities and becomes a blue frog with base power and toughness 1\/1\.?$/i, "the opponent's creatures are frogs this turn");
  t = t.replace(/^(?:you may )?cast target instant or sorcery card from an opponent's graveyard without paying its mana cost\.?$/i, "cast the opponent's best graveyard spell");
  t = t.replace(/^return target creature card from your graveyard to the battlefield\. that creature gains haste\. return it to your hand at the beginning of the next end step\.\s*(?:you may )?put a creature card from your hand onto the battlefield\. that creature gains haste\. its controller sacrifices it at the beginning of the next end step\.?$/i, 'the cauldron dance');
  t = t.replace(/^exile target attacking creature an opponent controls\. at the beginning of the next end step, return it to the battlefield tapped under its owner's control\.?$/i, "the opponent's best attacker leaves until the end step");
  t = t.replace(/^target creature you control gains trample and gets \+x\/\+x until end of turn, where x is the number of different kinds of counters among permanents you control\.?$/i, 'your best creature grows by your counter kinds');
  t = t.replace(/^choose a counter on a permanent you control\. put a counter of that kind on target permanent you control if it doesn't have a counter of that kind on it\.?$/i, 'share a counter kind');
  t = t.replace(/^if you do, that creature has base power and toughness 3\/1 and has flying for as long as it has a feather counter on it\.?$/i, 'no rebound');
  t = t.replace(/^for each kind of counter on permanents you control, (?:you may )?put your choice of a \+1\/\+1 counter or a counter of that kind on this creature\.?$/i, 'counters on this for your counter kinds');
  t = t.replace(/^choose a kind of counter at random that this creature doesn't have on it from among flying, first strike, deathtouch, hexproof, lifelink, menace, reach, trample, vigilance, and \+1\/\+1\. put a counter of that kind on this creature\.?$/i, 'a random new counter on this');
  t = t.replace(/^if (?:denry klin|.+?) has counters on it, put the same number of each kind of counter on that creature\.?$/i, "copy this creature's counters onto the newcomer");
  t = t.replace(/^proliferate, then proliferate again\.?$/i, 'proliferate. proliferate');
  t = t.replace(/^for each kind of counter on target permanent or player, give that permanent or player another counter of that kind\.?$/i, 'more of each counter on your best permanent');
  t = t.replace(/^put a \+1\/\+1 counter on each creature you control with flying\.?$/i, 'a +1/+1 counter on each of your fliers');
  t = t.replace(/^exile target creature and all other creatures its controller controls with the same name as that creature\. that player investigates for each nontoken creature exiled this way\.?$/i, 'the declaration in stone');
  t = t.replace(/^destroy all creatures with no counters on them\.?$/i, 'destroy every creature without counters');
  t = t.replace(/^(?:addendum — )?if you cast this spell during your main phase, put a shield counter on a creature you control\.\s*choose a kind of counter on a creature you control\. put a counter of that kind on each other creature you control\.?$/i, 'the contractual safeguard');
  t = t.replace(/^choose a kind of counter on a creature you control\. put a counter of that kind on each other creature you control\.?$/i, 'the contractual safeguard');
  t = t.replace(/^copy it for each kind of counter among permanents you control\.(?:\s*you may choose new targets for the copies\.?)?$/i, "more of the opponent's permanents return for your counter kinds");
  t = t.replace(/^until end of turn, it gains "whenever this creature deals combat damage to a player, remove a shield counter from it\. if you do, draw a card\."\.?$/i, 'your shielded attackers draw on a hit this turn');
  t = t.replace(/^(?:you may )?move a counter from this artifact onto that creature\.?$/i, "a counter from this onto the newcomer");
  t = t.replace(/(^|\.\s+)activate only if there are three or more brick counters on this artifact\.?$/i, '$1');
  t = t.replace(/^create a token that's a copy of target creature you control, except it enters with an additional \+1\/\+1 counter on it\.?$/i, 'a token copy of your best creature with a counter');
  t = t.replace(/^each opponent who has three or more poison counters exiles the top card of their library face down\. you may look at and play those cards for as long as they remain exiled, and you may spend mana as though it were mana of any color to cast those spells\.?$/i, "steal the poisoned opponent's top card");
  t = t.replace(/^return up to x target cards from your graveyard to your hand, where x is the number of opponents who have three or more poison counters\.?$/i, 'a card back if the opponent is poisoned');
  t = t.replace(/^each player gets a poison counter\.?$/i, 'each player gets a poison counter each');
  t = t.replace(/^target player draws three cards, loses 3 life, and gets three poison counters\.?$/i, 'the caress of phyrexia');
  t = t.replace(/^look at the top six cards of your library\. put up to two land cards from among them onto the battlefield tapped and the rest on the bottom of your library in a random order\. if you put fewer than two lands onto the battlefield this way, proliferate a number of times equal to the difference\.?$/i, 'expand the sphere');
  t = t.replace(/(^|\.\s+)(?:corrupted — )?each opponent who has three or more poison counters loses (\d+) life\.?$/i, '$1a poisoned opponent loses $2 life');
  t = t.replace(/(^|\.\s+)(?:corrupted — )?for each opponent who has three or more poison counters as you cast this spell, put up to one target creature card from that player's graveyard onto the battlefield under your control\.?$/i, "$1the poisoned opponent's best creature card joins you");
  t = t.replace(/(^|\.\s+)each opponent gets (a|\w+) poison counters?\.?$/i, '$1the opponent gets $2 poison');
  t = t.replace(/(^|\.\s+)whenever a creature blocks this turn, its controller gets a poison counter\.?$/i, '$1blockers poison their controller this turn');
  t = t.replace(/^each opponent gets a poison counter\. then each creature your opponents control gets -1\/-1 until end of turn for each poison counter its controller has\.?$/i, 'the phyresis outbreak');
  t = t.replace(/(^|\.\s+)then for each opponent with three or more poison counters, you create another one of those tokens\.?/i, '$1another wurm if the opponent is poisoned.');
  t = t.replace(/^put target card from a graveyard on top of its owner's library\.?$/i, 'your best graveyard card on top of your library');
  t = t.replace(/^each opponent sacrifices a creature or planeswalker of their choice and gets a poison counter\.?$/i, 'the opponent sacrifices a creature. the opponent gets a poison');
  t = t.replace(/^(?:you may )?exile any number of cards from your graveyard with four or more card types among them\. if you do, put a permanent card from among them onto the battlefield with a finality counter on it\.?$/i, "winter's delirium");
  t = t.replace(/^create a 5\/5 black demon creature token with flying, then mill two cards\. if two cards that share all their card types were milled this way, sacrifice this enchantment\.?$/i, 'the demonic covenant');
  t = t.replace(/^if two cards that share all their card types were milled this way, sacrifice this enchantment\.?$/i, 'the demonic covenant check');
  t = t.replace(/^if there are four or more card types among cards in your graveyard, other attacking creatures get \+(\d+)\/\+(\d+) until end of turn\.?$/i, 'delirium: other attackers get +$1/+$2');
  // ---- 16-17 decks, second half ----
  t = t.replace(/^if its madness cost was paid, (?:you may )?return target creature card from a graveyard to its owner's hand\.?$/i, 'no rebound');
  t = t.replace(/^exile up to five target creature cards from graveyards\. an opponent separates those cards into two piles\. put all cards from the pile of your choice onto the battlefield under your control and the rest into their owners' graveyards\.?$/i, 'the boneyard parley');
  t = t.replace(/(^|\.\s+)if this spell's madness cost was paid, instead create x of those tokens and you gain x life\.?/i, '$1');
  t = t.replace(/^destroy all creatures you don't control and all planeswalkers you don't control\.?$/i, "destroy the opponent's creatures and planeswalkers");
  t = t.replace(/^return target commander you own from the battlefield to your hand\.?$/i, 'your commander returns to your hand');
  t = t.replace(/^that player exiles a card from their hand\. you may play that card for as long as it remains exiled\.?$/i, "steal the best card from the opponent's hand");
  t = t.replace(/^cast any number of cards exiled with this creature without paying their mana costs\.?$/i, 'cast what this creature exiled for free');
  t = t.replace(/(^|\.\s+)if this spell was cast from a graveyard, you may play cards this way without paying their mana costs\.?/i, '$1the exiled cards are free if this came from a graveyard.');
  t = t.replace(/^exile cards equal to its power from the top of its owner's library\. you may cast spells from among those cards for as long as they remain exiled, and mana of any type can be spent to cast them\.?$/i, "steal the top cards of the dead creature's library");
  t = t.replace(/^return up to x cards from among cards exiled with this artifact to their owners' hands, where x is the result\.?$/i, 'what this exiled returns to hand');
  t = t.replace(/^each player sacrifices a nontoken creature of their choice\. roll a d20 and add the toughness of the creature you sacrificed this way\.[\s\S]*$/i, 'the danse macabre');
  t = t.replace(/^return (?:a creature card|up to two creature cards) put into (?:a graveyard|graveyards) this way to the battlefield under your control\.?$/i, 'no rebound');
  t = t.replace(/^until end of turn, permanents your opponents control gain "when this permanent deals damage to the player who cast hellish rebuke, sacrifice this permanent\. you lose 2 life\."\.?$/i, 'hellish rebuke');
  t = t.replace(/^exile the top card of each player's library\.?$/i, "exile each player's top card for the spoils");
  t = t.replace(/^each opponent exiles cards from the top of their library until they exile a nonland card\. you may cast any number of spells from among those nonland cards without paying their mana costs\.?$/i, "cast the opponent's next spell for free");
  t = t.replace(/^exile target creature\. until the end of your next turn, you may cast that card and you may spend mana as though it were mana of any color to cast that spell\.?$/i, "hurl the opponent's best creature to your side");
  t = t.replace(/^exile the top three cards of target opponent's library\. choose one of them\. until the end of your next turn, you may play that card, and you may spend mana as though it were mana of any color to cast it\.?$/i, "one of the opponent's top three is yours to play");
  t = t.replace(/^roll a d(\d+) and create a number of treasure tokens equal to the result\. the player to your right gains control of this artifact\.?$/i, 'treasures by a d$1 before passing this on');
  t = t.replace(/^each player gains control of all nontoken permanents they own\.?$/i, 'each player gains control of all creatures they own');
  t = t.replace(/^choose target nonland permanent you control and up to two target nonland permanents you don't control\. destroy one of them at random\.?$/i, 'the capricious destruction');
  t = t.replace(/^return to your hand all creature cards that were put into your graveyard from the battlefield this turn\.?$/i, 'your creatures that died this turn return to your hand');
  t = t.replace(/^each other player sacrifices an? (creature|artifact|enchantment)\.?$/i, 'the opponent sacrifices its worst $1');
  t = t.replace(/^(?:you may )?have target creature gain fear until end of turn\.?$/i, 'your best creature gains fear this turn');
  t = t.replace(/^search your library for a plains, island, swamp, mountain, or forest card and put that card onto the battlefield\. then shuffle\.?$/i, 'a land with a basic type onto the battlefield');
  t = t.replace(/^choose a colou?r\. (?:sudden demise|.+?) deals (x|\d+) damage to each creature of the chosen colou?r\.?$/i, "$1 damage to the opponent's main color");
  t = t.replace(/^choose target creature\. when that creature dies this turn, return a creature card from its owner's graveyard to the battlefield under the control of that creature's owner\.?$/i, 'your best creature reincarnates this turn');
  t = t.replace(/^look at the top (x|\d+) cards of your library, where x is the number of eyeball counters removed this way\. put one of them into your hand and the rest on the bottom of your library in any order\.?$/i, 'the best of your top four into your hand');
  t = t.replace(/^look at the top (\d+) cards of your library\. put one of them into your hand and the rest on the bottom of your library in any order\.?$/i, 'the best of your top four into your hand');
  t = t.replace(/^put a plague counter on this artifact or remove a plague counter from it\.?$/i, 'tend the plague');
  t = t.replace(/^that creature's controller may draw a card\.?$/i, "the dead creature's controller draws a card");
  t = t.replace(/^reveal cards from the top of your library until you reveal a creature card\. put that card into your hand and the rest into your graveyard\.?$/i, 'your next creature card into your hand, the rest milled');
  if (/verse counters on this enchantment/i.test(t)) t = t.replace(/(^|\.\s+)they can't be regenerated\.?$/i, '$1'); // Vile Requiem
  t = t.replace(/^(?:you may )?put the cards in your hand on the bottom of your library in any order, then draw that many cards\.?$/i, 'cycle your whole hand');
  t = t.replace(/^tap all creatures target player controls\. those creatures don't untap during that player's next untap step\.?$/i, "put the opponent's creatures to sleep");
  t = t.replace(/^for each opponent, gain control of target permanent that player controls\.?$/i, "steal the opponent's best permanent");
  t = t.replace(/(^|\.\s+)discard a card at random\.?$/i, '$1discard a random card');
  t = t.replace(/^draw two cards, then discard a card at random\.?$/i, 'draw two cards. discard a random card'); // Desperate Ravings
  t = t.replace(/^if you control no other creatures, look at the top four cards of your library\. put one of them into your hand and the rest on the bottom of your library in any order\.?$/i, 'the best of your top four into your hand when alone'); // Lone Revenant
  t = t.replace(/^(.+?) deals 3 damage to any target\. if this spell was kicked, instead it deals 10 damage to that permanent or player and the damage can't be prevented\.?$/i, "urza's rage");
  t = t.replace(/^reveal the top five cards of your library and separate them into two piles\. an opponent chooses one of those piles\. put that pile into your hand and the other into your graveyard\.?$/i, 'the steam augury');
  t = t.replace(/^gain control of target spell\. you may choose new targets for it\.?$/i, 'no rebound');
  t = t.replace(/^search your library for an instant card with mana value 3, reveal it, and put it into your hand\. then repeat this process for instant cards with mana values 2 and 1\. then shuffle\.?$/i, "firemind's foresight");
  t = t.replace(/^that player mills a card for each 1 damage dealt to them\. if the player mills at least one creature card this way, you draw a card\.?$/i, 'no rebound');
  t = t.replace(/^for each opponent, return up to one target nonland permanent that player controls to its owner's hand\.?$/i, "the opponent's best nonland permanent returns to its hand");
  t = t.replace(/^this creature has base power and toughness (\d+)\/(\d+) until end of turn\.?$/i, 'this creature is $1/$2 this turn');
  t = t.replace(/^that player mills a card\.?$/i, 'the opponent mills 1 cards');
  t = t.replace(/(^|\.\s+)activate only if an opponent has eight or more cards in their graveyard\.?$/i, '$1');
  t = t.replace(/^each opponent mills (\w+) cards\.?$/i, 'the opponent mills $1 cards');
  t = t.replace(/^prowl (?:\{[^}]+\})+\s*/i, '');
  t = t.replace(/(^|\.\s+)if this spell's prowl cost was paid, take an extra turn after this one\.?/i, '$1');
  t = t.replace(/^(x|\d+) target creatures can't be blocked this turn\. until end of turn, those creatures gain "whenever this creature deals combat damage to a player, draw a card\."\.?$/i, 'your best $1 creatures are unblockable card-drawers this turn');
  t = t.replace(/^put target creature card from a graveyard onto the battlefield under your control\. it gains indestructible\. if it's your turn, scry 2\.?$/i, 'the fated return');
  t = t.replace(/^(?:you may )?cast a creature spell from that player's graveyard this turn, and you may spend mana as though it were mana of any color to cast that spell\.?$/i, "the opponent's best creature card is yours to cast this turn");
  t = t.replace(/^this artifact becomes a (\d+)\/(\d+) blue and black (\w+) artifact creature until end of turn and can't be blocked this turn\.?$/i, 'this becomes an unblockable $1/$2 $3 this turn');
  t = t.replace(/^this creature has base power and toughness x\/x\.?$/i, 'this creature is x/x this turn');
  // ---- 16-17 decks, first half ----
  t = t.replace(/^create a white aura enchantment token named mask attached to another target permanent\. the token has enchant permanent and umbra armor\.?$/i, 'a mask on your best creature');
  t = t.replace(/^mill seven cards\. return all non-aura enchantment cards from your graveyard to the battlefield, then do the same for aura cards\.?$/i, 'mill seven before your enchantments return');
  t = t.replace(/^(?:you may )?attach to it any number of auras on the battlefield and you may put onto the battlefield attached to it any number of aura cards that could enchant it from your graveyard and\/or hand\.?$/i, 'your auras gather on this creature');
  t = t.replace(/^choose a permanent type\. return all cards of the chosen type from your graveyard to your hand\.?$/i, 'your most common permanent type from your graveyard to your hand');
  t = t.replace(/^reveal the top six cards of your library\. put up to three enchantment cards from among them into your hand and the rest of the revealed cards into your graveyard\.?$/i, "kruphix's insight");
  t = t.replace(/^(?:you may )?attach any number of auras and equipment you control to it\.?$/i, 'your auras and equipment gather on this creature');
  t = t.replace(/^reveal cards from the top of your library until you reveal a nonland permanent card\. you may put that card onto the battlefield\. then put all cards revealed this way that weren't put onto the battlefield on the bottom of your library in a random order\.?$/i, 'the next nonland permanent of your library onto the battlefield');
  t = t.replace(/^double target creature's power and toughness until end of turn\.?$/i, "double your best creature's power and toughness this turn");
  t = t.replace(/^(?:you may )?remove a slumber counter from (?:arixmethes|this creature|.+?)\.?$/i, 'a slumber counter off this');
  t = t.replace(/^if you control your commander, prevent all combat damage that would be dealt to creatures you control this turn\.?$/i, 'your creatures are shielded this turn if your commander is out');
  t = t.replace(/^if (?:taigam|.+?) attacked this turn, that spell gains rebound\.?$/i, 'no rebound');
  t = t.replace(/^that player sacrifices a creature of their choice\. if the player can't, you (create .+?)\.?$/i, 'the opponent sacrifices a creature, else you $1');
  t = t.replace(/^(\w+) creatures get \+(\d+)\/\+(\d+) until end of turn\.?$/i, 'every $1 gets +$2/+$3 this turn');
  t = t.replace(/^choose a colou?r, then that player reveals their hand and discards all cards of that colou?r\.?$/i, "the opponent discards its hand's main color");
  t = t.replace(/^tap target nonland permanent an opponent controls\. that permanent doesn't untap during its controller's next untap step\.?$/i, "freeze the opponent's best permanent");
  t = t.replace(/^search your library for an? (\w+) permanent card and put it into your graveyard\. if you do, (?:scion of the ur-dragon|this creature|.+?) becomes a copy of that card until end of turn\. then shuffle\.?$/i, 'this becomes your best $1 from your library this turn');
  t = t.replace(/^creatures defending player controls get -(\d+)\/-(\d+) until end of turn\.?$/i, "the opponent's creatures get -$1/-$2 this turn");
  t = t.replace(/^draw a card, then discard a card\. this creature gets \+x\/\+0 until end of turn, where x is the discarded card's mana value\.?$/i, 'loot for power');
  t = t.replace(/^if you revealed an? (\w+) card or controlled an? \1 as you cast this spell, draw a card\.?$/i, 'draw a card with a $1 in hand or play');
  t = t.replace(/^choose a nonland permanent you don't control, then each other player chooses a nonland permanent they don't control that hasn't been chosen this way\. destroy all other nonland permanents\.?$/i, 'the fortunate few');
  t = t.replace(/^destroy all (?!other\b|non|attacking\b|blocking\b|tapped\b|untapped\b)(\w+) creatures\.?$/i, 'destroy every $1 creature'); // Crux of Fate
  t = t.replace(/^until end of turn, this artifact becomes a copy of target creature you control of the chosen type, except it's an artifact in addition to its other types\.?$/i, 'this becomes a copy of your best creature of the chosen type this turn');
  t = t.replace(/^they lose 1 life and you put a -1\/-1 counter on up to one target creature they control\.?$/i, 'the active player loses 1 life, a -1/-1 counter on its best creature');
  t = t.replace(/^starting with the next opponent in turn order, each player chooses a creature you don't control\. destroy the chosen creatures\.?$/i, 'the shell game');
  t = t.replace(/^this creature deals damage equal to its power to that player\.?$/i, 'its power in damage to the opponent');
  t = t.replace(/^choose up to one target nonland permanent\. its controller may sacrifice it\. if they don't, this creature deals 5 damage to that player\.?$/i, 'the opponent gives up a permanent or takes 5');
  t = t.replace(/^(?:mogis|.+?) deals (\d+) damage to that player unless they sacrifice a creature of their choice\.?$/i, 'the active player gives up a creature or takes $1');
  t = t.replace(/^if you control a red permanent, (?:you may )?have this creature deal 1 damage to that player\.?$/i, 'the opponent takes 1 if you control a red permanent');
  t = t.replace(/^(?:you may )?pay x life, where x is its power\. if you do, draw x cards\.?$/i, "pay its power in life for that many cards");
  t = t.replace(/^this creature deals 1 damage to that creature's controller\.?$/i, "the newcomer's controller takes 1");
  t = t.replace(/^choose an opponent at random\. (?:vial smasher|.+?) deals damage equal to that spell's mana value to that player or a planeswalker that player controls\.?$/i, "the cast spell's mana value in damage to the opponent");
  t = t.replace(/^spectacle (?:\{[^}]+\})+\s*/i, '');
  t = t.replace(/^until your next turn, whenever a creature deals combat damage to (?:vraska|.+?), destroy that creature\.?$/i, 'no rebound');
  t = t.replace(/^until your next turn, (?:volrath|.+?) becomes a copy of target creature with a counter on it, except it's 7\/5 and it has this ability\.?$/i, 'this becomes a 7/5 copy of the best creature with a counter');
  t = t.replace(/^counter all abilities your opponents control\.?$/i, 'no rebound');
  t = t.replace(/^draw cards equal to (?:its power|\d+)\.?$/i, "draw cards for this creature's power");
  t = t.replace(/^it fights up to one target creature you don't control\.?$/i, "this creature fights target creature you don't control");
  t = t.replace(/^each player creates a (\d+)\/(\d+) (\w+) (\w+) creature token\.?$/i, 'each player makes a $1/$2 $3 $4');
  t = t.replace(/^if that spell is countered this way, exile it instead of putting it into its owner's graveyard\.?$/i, 'no rebound');
  t = t.replace(/^you may cast that card without paying its mana cost for as long as it remains exiled\.?$/i, 'no rebound');
  t = t.replace(/^return all other tapped creatures to their owners' hands\.?$/i, 'every other tapped creature returns to its hand');
  t = t.replace(/^exile all creature cards from target player's graveyard in a face-down pile, shuffle that pile, then manifest those cards\.?$/i, 'manifest the creature cards of the fuller graveyard');
  t = t.replace(/^exchange control of target noncreature spell and target creature\. then the spell's controller may choose new targets for it\.?$/i, 'swap your worst creature for their best');
  t = t.replace(/^remove all flood counters from this enchantment\. if no counters were removed this way, put a flood counter on this enchantment and draw a card\. otherwise, add \{c\}\{g\}\{u\}\.?$/i, 'the luxa bounty');
  t = t.replace(/^you may cast a creature spell from your graveyard this turn\.?$/i, 'your best creature card is castable from your graveyard this turn');
  t = t.replace(/^if you didn't cast it from your hand, it gains haste until your next turn\.?$/i, 'the newcomer gains haste unless cast from your hand');
  t = t.replace(/^if that player has no cards in hand, you draw a card and you lose 1 life\.?$/i, 'a card for 1 life if the active player has no hand');
  // ---- Symbiotic Swarm ----
  t = t.replace(/^put a flying counter on any creature you control if a creature card in your graveyard has flying\. repeat this process for .+?\. then put a \+1\/\+1 counter on (?:kathril|.+?) for each counter put on a creature this way\.?$/i, 'keyword counters for your graveyard');
  t = t.replace(/^reveal the top three cards of your library\. put all nonland permanent cards revealed this way into your hand and the rest on the bottom of your library in any order\.?$/i, 'your top three permanents into your hand');
  t = t.replace(/^if it had one or more counters on it, you draw a card and you lose 1 life\.?$/i, 'a card for a creature that had counters');
  t = t.replace(/^exile another creature you control until (?:yannik|.+?) leaves the battlefield\. when you do, distribute x \+1\/\+1 counters among any number of target creatures, where x is the exiled creature's power\.?$/i, 'yannik holds a creature for its power in counters');
  t = t.replace(/^put a lifelink counter on each of up to x target creatures\.?$/i, 'lifelink counters on your best creatures');
  t = t.replace(/(^|\.\s+)then move any number of counters from among creatures you control onto that creature\.?/i, '$1');
  t = t.replace(/^this creature gains flying until end of turn if you control a creature with flying\. the same is true for .+\.?$/i, "this creature gains your creatures' keywords this turn");
  t = t.replace(/^reveal the top seven cards of your library\. choose from among them a card with flying[\s\S]*$/i, 'the selective adaptation');
  t = t.replace(/^return up to two target creature cards from your graveyard to the battlefield\. each of those creatures is a black zombie in addition to its other colors and types\./i, 'your two best creature cards return as zombies.');
  t = t.replace(/^prevent all damage that would be dealt this turn by creatures your opponents control\.?$/i, 'prevent all damage that would be dealt to you this turn');
  t = t.replace(/^then you lose 3 life for each soul counter on this artifact\.?$/i, 'you lose 3 life per soul counter');
  // ---- Graveyard Overdrive, Spirit Squadron ----
  t = t.replace(/^create a tarmogoyf token\.?$/i, 'create a goyf token named tarmogoyf');
  t = t.replace(/^choose target instant or sorcery spell\. each opponent may copy that spell[\s\S]*$/i, 'copy target instant or sorcery spell you control');
  t = t.replace(/^each player sacrifices x creatures\. this creature enters with two \+1\/\+1 counters on it for each creature sacrificed this way\.?$/i, 'the gluttonous feast');
  t = t.replace(/^(?:you may )?mill that many cards\. if you do, you may put a creature card from among them into your hand\.?$/i, 'mill for its power, keeping a creature card');
  t = t.replace(/^until end of turn, whenever a nontoken creature you control dies, create a number of 1\/1 green saproling creature tokens equal to that creature's power\.?$/i, 'your dying creatures leave saprolings this turn');
  t = t.replace(/^mill ten cards\.?$/i, 'mill 10 cards');
  t = t.replace(/^if you do, you may put a creature card from among them into your hand\.?$/i, 'your best milled creature card into your hand'); // Barrowgoyf (its sentences split)
  t = t.replace(/^choose a card at random in your graveyard\. if it's a creature card, put it onto the battlefield\. otherwise, put it into your hand\.?$/i, 'a random card from your graveyard');
  t = t.replace(/^target player discards a card\.?$/i, 'each opponent discards a card');
  t = t.replace(/^create a 1\/1 black and green insect creature token, then mill a card\. if an insect card was milled this way, put a loyalty counter on (?:grist|.+?) and repeat this process\.?$/i, 'insects while insects are milled');
  t = t.replace(/^each opponent loses life equal to the number of creature cards in your graveyard\.?$/i, 'the opponent loses life for your creature cards in your graveyard');
  t = t.replace(/^(?:you may )?sacrifice another creature\. when you do, (?:ziatora|.+?) deals damage equal to that creature's power to any target and you create three treasure tokens\.?$/i, 'fling a spare creature for three treasures');
  t = t.replace(/^you may sacrifice another creature to do "(?:ziatora|.+?) deals damage equal to that creature's power to any target and you create three treasure tokens\.?"$/i, 'fling a spare creature for three treasures');
  t = t.replace(/^until end of turn, whenever a creature you control deals combat damage to a player, put a loyalty counter on (?:dovin|.+?)\.?$/i, 'your hits grow this planeswalker this turn');
  t = t.replace(/^(?:you may )?cast an instant or sorcery spell with mana value less than or equal to the number of (\w+?)s you control from a graveyard without paying its mana cost\. if that spell would be put into a graveyard, exile it instead\.?$/i, 'cast a cheap instant or sorcery from a graveyard for your $1s');
  t = t.replace(/^(?:you may )?cast an instant or sorcery spell with mana value less than or equal to the number of (\w+?)s you control from a graveyard without paying its mana cost\.?$/i, 'cast a cheap instant or sorcery from a graveyard for your $1s');
  t = t.replace(/^create a 4\/4 white angel creature token with flying that's tapped and attacking\. exile that token at end of combat\.?$/i, 'an attacking angel until the end step');
  t = t.replace(/^starting with you, each player votes for an artifact, creature, or enchantment card in your graveyard\. return each card with the most votes or tied for most votes to your hand\.?$/i, 'the council returns two of your cards');
  t = t.replace(/^each player reveals the top card of their library\. for each creature card revealed this way, create a token that's a copy of that card, except it's 1\/1, it's a spirit in addition to its other types, and it has flying\.[\s\S]*$/i, 'haunting imitations');
  t = t.replace(/^return all nonland permanents to their owners' hands\. if you return four or more nontoken permanents you control this way, you may put a permanent card from your hand onto the battlefield\.?$/i, 'the flood of tears');
  t = t.replace(/^choose up to three target permanent cards in graveyards that were put there from the battlefield this turn\. return them to the battlefield tapped under their owners' control\. you draw a card for each opponent who controls one or more of those permanents\.?$/i, 'your permanents that died this turn return tapped');
  // ---- Evasive Maneuvers, Peer Through Time ----
  t = t.replace(/^put (?:derevi|this creature) onto the battlefield from the command zone\.?$/i, 'this comes out of the command zone');
  t = t.replace(/^exchange control of two target nonlegendary creatures\.(?:\s*you can't activate this ability during combat\.?)?$/i, 'swap your worst creature for their best');
  t = t.replace(/^exile another target creature\. return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i, "the opponent's best creature leaves until the end step");
  t = t.replace(/^draw a card for each tapped creature target opponent controls\.?$/i, "draw for the opponent's tapped creatures");
  t = t.replace(/^destroy all creatures\. they can't be regenerated\.\s*(?:threshold — )?if there are seven or more cards in your graveyard, instead destroy all creatures, then create two 1\/1 white spirit creature tokens with flying\. creatures destroyed this way can't be regenerated\.?$/i, "kirtar's wrath");
  t = t.replace(/(^|\.\s+)each opponent may put a \+1\/\+1 counter on each creature they control\. for each opponent who does, put a \+1\/\+1 counter on each creature you control\.?/i, '$1the glorious offer.');
  t = t.replace(/^return all permanents of the color of your choice to their owners' hands\.?$/i, "wash out the opponent's main color");
  t = t.replace(/^reveal the top four cards of your library\. you may put a creature card from among them onto the battlefield\. it gains "at the beginning of your end step, return this creature to its owner's hand\." then put the rest of the cards revealed this way on the bottom of your library in any order\.?$/i, "aethermage's touch");
  t = t.replace(/^it deals (\d+) damage to each attacking creature without flying\.?$/i, '$1 damage to each attacker without flying');
  t = t.replace(/^search your library for up to x basic land cards, where x is the number of players who control at least two more lands than you\. put those cards onto the battlefield, then shuffle\.?$/i, 'a basic land if you are two lands behind');
  t = t.replace(/^(?:you may )?tap or untap equipped creature\.?$/i, 'untap the equipped creature');
  t = t.replace(/^exile enchanted creature and all auras attached to it\. at the beginning of the next end step, return that card to the battlefield under its owner's control\. if you do, return the other cards exiled this way to the battlefield under their owners' control attached to that creature\.?$/i, 'flicker the enchanted creature until the end step');
  t = t.replace(/^untap up to four target permanents\.?$/i, 'untap four of your permanents');
  t = t.replace(/^change the target of target spell or ability with a single target\.?$/i, 'no target changed');
  t = t.replace(/^target creature attacks target opponent this turn if able\.?$/i, 'your best creature attacks this turn');
  t = t.replace(/^target creature gets \+2\/-2 or -2\/\+2 until end of turn\.?$/i, 'shape the best creature to change');
  t = t.replace(/^each opponent skips their next untap step\.?$/i, 'the opponent skips its next untap');
  t = t.replace(/^counter that spell or ability unless its controller pays \{\d+\}\.?$/i, 'no target changed');
  t = t.replace(/^tap target permanent\. it doesn't untap during its controller's next untap step\.?$/i, "freeze the opponent's best permanent");
  t = t.replace(/^(?:you may )?pay \{(\d+)\}\. if you do, tap up to (\w+) target permanents\. those permanents don't untap during their controllers' next untap steps\.?$/i, "pay {$1} to freeze the opponent's best $2");
  t = t.replace(/^if you cast it from your hand, tap all nonblue creatures\. those creatures don't untap during their controllers' next untap steps\.?$/i, 'freeze all nonblue creatures if cast from your hand');
  t = t.replace(/^if this card is suspended, remove a time counter from it\.?$/i, 'a time counter off this suspended card');
  t = t.replace(/^target player other than this artifact's owner gains control of it\.?$/i, 'an opponent gains control of it');
  t = t.replace(/^draw two additional cards\.?$/i, 'draw two cards');
  t = t.replace(/(^|\.\s+)activate only if an opponent controls four or more lands\.?$/i, '$1');
  // ---- Mind Seize, Draconic Dissent, Phantom Premonition ----
  t = t.replace(/^each player exiles the top x cards of their library, where x is the amount of mana spent to cast (?:jeleva|.+?)\.?$/i, 'each player exiles cards with this for its mana value');
  t = t.replace(/^(?:you may )?cast an instant or sorcery spell from among cards exiled with (?:jeleva|this creature|.+?) without paying its mana cost\.?$/i, 'cast the best instant or sorcery exiled with this for free');
  t = t.replace(/^copy target instant or sorcery spell twice\.(?:\s*you may choose new targets for the copies\.?)?$/i, 'copy target instant or sorcery spell you control twice');
  t = t.replace(/^(?:nekusar|.+?) deals 1 damage to that player\.?$/i, 'the drawing opponent takes 1 damage');
  t = t.replace(/^defending player sacrifices a creature of their choice\.?$/i, 'each opponent sacrifices a creature of their choice');
  t = t.replace(/^this creature deals x damage to that player, where x is the number of cards in their hand minus (\d+)\.?$/i, "the opponent takes its hand size minus $1");
  t = t.replace(/^target opponent sacrifices a creature of their choice, discards three cards, then loses 5 life\. you return a creature card from your graveyard to your hand, draw three cards, then gain 5 life\.?$/i, 'the cruel ultimatum');
  t = t.replace(/^each player discards all the cards in their hand, then draws that many cards\.?$/i, 'every hand is traded for new cards');
  t = t.replace(/^destroy target creature\. its controller loses life equal to its power plus its toughness\.?$/i, "destroy the opponent's best creature, its power and toughness lost as life");
  t = t.replace(/^each player chooses a nonland permanent and puts a doom counter on it\.?$/i, 'doom counters on the best nonland permanents');
  t = t.replace(/^destroy each permanent with a doom counter on it\.?$/i, 'destroy the doomed permanents');
  t = t.replace(/^(?:this enchantment|.+?) deals damage to that player equal to the number of cards in that player's hand\.?$/i, 'the opponent takes its hand size minus 0');
  t = t.replace(/^until your next turn, up to two target creatures each have base power and toughness (\d+)\/(\d+) and lose all abilities\.?$/i, "the opponent's two best creatures are $1/$2 without abilities this turn");
  t = t.replace(/(^|\.\s+)until your next turn, instant, sorcery, and planeswalker spells that player casts cost \{(\d+)\} less to cast\.?/i, '$1your spells are cheaper this turn.');
  t = t.replace(/^target player gets an emblem with "whenever you cast an instant or sorcery spell, copy it\. you may choose new targets for the copy\."\.?$/i, 'you get the spell-copying emblem');
  t = t.replace(/^target player gets an emblem with "whenever you activate an ability that isn't a mana ability, copy it\. you may choose new targets for the copy\."\.?$/i, 'you get the ability-copying emblem');
  t = t.replace(/^during target player's next turn, each creature that player controls attacks if able\.?$/i, "the opponent's creatures attack next combat if able");
  t = t.replace(/^(?:rowan kenrith|.+?) deals (\d+) damage to each tapped creature target player controls\.?$/i, "$1 damage to each of the opponent's tapped creatures");
  t = t.replace(/^that player creates a 1\/1 red goblin creature token with "creatures you control attack each combat if able\."\.?$/i, 'the active player gets a goblin that makes its creatures attack');
  t = t.replace(/^it deals (\d+|that much) damage to the chosen player\.?$/i, (all, n) => `the opponent takes ${/\d/.test(n) ? n : 'the damage'}`);
  t = t.replace(/^this creature deals 1 damage to itself\.?$/i, 'this creature hurts itself');
  t = t.replace(/^target player gains control of up to three target nonattacking creatures until end of turn\. untap those creatures\. they block this turn if able\.?$/i, "borrow three of the opponent's idle creatures this turn");
  t = t.replace(/^until your next turn, creatures your opponents control attack each combat if able\.?$/i, "the opponent's creatures attack next combat if able");
  t = t.replace(/^each tapped creature deals damage to itself equal to its power\.?$/i, 'each tapped creature hurts itself');
  t = t.replace(/^create two tokens that are copies of target noncreature permanent, except they're 3\/3 dragon creatures in addition to their other types, and they have flying\.?$/i, 'two dragon copies of the best noncreature permanent');
  t = t.replace(/^goad up to x target creatures your opponents control\.?$/i, "goad the opponent's best creatures, one per counter");
  t = t.replace(/^you take the initiative\.?$/i, 'take the initiative');
  t = t.replace(/^target player draws a card, then exiles a card from their hand\. if a creature card is exiled this way, that player creates a token that's a copy of that card\.?$/i, 'the artisan makes a creature token from your hand');
  t = t.replace(/^exile all tokens created with it at the beginning of the next end step\.?$/i, "exile the artisan's tokens at the next end step");
  t = t.replace(/^exile any number of target nonland permanents you control, then return those cards to the battlefield under their owner's control\.?$/i, 'blink your creatures that do something when they enter');
  t = t.replace(/^draw a card, then exile a card from your hand face down\. it becomes foretold\. its foretell cost is its mana cost reduced by \{2\}\.?$/i, 'draw a card. foretell your costliest card');
  t = t.replace(/^create a number of 1\/1 white soldier creature tokens equal to your devotion to white\.?$/i, 'soldiers for your devotion to white');
  t = t.replace(/^exile target creature\. return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i, "the opponent's best creature leaves until the end step");
  t = t.replace(/^look at the top two cards of your library\. put one of them into your hand and the other on the bottom of your library\.?$/i, 'the best of your top two into your hand');
  t = t.replace(/^search your library for a basic plains card and reveal it\. if an opponent controls more lands than you, put it onto the battlefield tapped\. otherwise, put it into your hand\. then shuffle\.?$/i, 'a plains, onto the battlefield if you are behind on lands');
  t = t.replace(/^(?:you may )?cast an instant or sorcery spell from your hand without paying its mana cost\.?$/i, 'cast your best instant or sorcery from your hand for free');
  t = t.replace(/^if a permanent you control would be put into a graveyard from the battlefield this turn, exile it instead\. return it to the battlefield under its owner's control at the beginning of the next end step\.?$/i, 'your permanents come back at the end step this turn');
  t = t.replace(/^exile two target artifacts, creatures, and\/or lands you control, then return those cards to the battlefield under your control\.?$/i, 'blink your two best permanents');
  t = t.replace(/^each player with fewer cards in hand than the player with the most cards in hand draws cards equal to the difference\.?$/i, 'everyone draws up to the biggest hand');
  t = t.replace(/^you gain (\d+) life for each foretold card you own in exile\.?$/i, 'you gain $1 life for each foretold card of yours');
  t = t.replace(/(^|\.\s+)spend this mana only to foretell cards or cast spells that have foretell\.?/i, '$1');
  t = t.replace(/^return target card with foretell from your graveyard to your hand\.?$/i, 'your best foretell card from your graveyard to your hand');
  // ---- Blame Game, Chaos Incarnate, Devour for Power, Eternal Bargain, First Flight, Legends' Legacy ----
  t = t.replace(/^suspect target creature\. then goad all suspected creatures\.?$/i, "suspect the opponent's best creature, goading the suspects");
  t = t.replace(/^return target creature card from an opponent's graveyard to the battlefield under their control with a duty counter on it\. for as long as that creature has a duty counter on it, it is goaded, can't attack you or a permanent you control, and can't block creatures you control\.?$/i, "the opponent's weakest creature card returns on duty");
  t = t.replace(/^if it's not a spirit, return it to the battlefield under its owner's control with four charge counters on it\. it's a spirit detective\.?$/i, 'it returns as a spirit unless it is one');
  t = t.replace(/^for each opponent, goad up to one target creature that opponent controls\. put x \+1\/\+1 counters on this creature, where x is the total power of creatures goaded this way\.?$/i, "goad the opponent's strongest creature, counters for its power");
  t = t.replace(/^suspect target creature an opponent controls\. as long as this enchantment remains on the battlefield, that creature is also goaded\.?$/i, "suspect the opponent's best creature, goaded");
  t = t.replace(/^if two or more players have lost the game, gain control of all goaded and\/or suspected creatures until end of turn\. untap them\. they gain haste until end of turn\.?$/i, 'nothing in a two-player game');
  t = t.replace(/^each player secretly votes for another player, then those votes are revealed\. for each vote an opponent received, .+? deals 2 damage to that player and each creature that player controls\. for each vote you received, draw a card\.?$/i, 'the mob verdict');
  t = t.replace(/^each opponent secretly chooses silence or snitch, then the choices are revealed\.[\s\S]*$/i, 'the opponent stays silent for 4');
  t = t.replace(/^prevent all combat damage that would be dealt to you and planeswalkers you control this turn\. untap all attacking creatures and goad them\./i, 'prevent all damage that would be dealt to you this turn. the attackers untap goaded.');
  t = t.replace(/^(?:this creature|.+?) fights another target creature\.?$/i, "this creature fights target creature you don't control");
  t = t.replace(/(^|\.\s+)goad each creature that had a double-?strike counter put on it this way\.?/i, '$1');
  t = t.replace(/^put a double strike counter on target creature, then goad each creature that had a double strike counter put on it this way\.?$/i, 'put a double strike counter on target creature');
  t = t.replace(/^remove target attacking (?:or blocking )?creature from combat\.?$/i, "the opponent's best attacker leaves combat");
  t = t.replace(/^choose a creature or planeswalker you control\. all damage that would be dealt this turn to you and permanents you control is dealt to the chosen permanent instead\s*(?:\(if it's still on the battlefield\))?\s*\.?$/i, 'prevent all damage that would be dealt to you this turn');
  t = t.replace(/^until your next turn, creatures your opponents control attack each combat if able and attack a player other than you if able\.?$/i, "the opponent's creatures attack next combat if able");
  t = t.replace(/^that player chooses up to two creatures they control, then sacrifices the rest\.?$/i, 'the active player keeps two creatures');
  t = t.replace(/^put target creature card from defending player's graveyard onto the battlefield under your control\.?$/i, "the opponent's best creature card from its graveyard joins you");
  t = t.replace(/^for each opponent, (?:you may )?put up to one target creature card from that player's graveyard onto the battlefield under your control\.?$/i, "the opponent's best creature card from its graveyard joins you");
  t = t.replace(/^each opponent discards a card\. each player who discarded a card with the greatest mana value among cards discarded this way loses life equal to that mana value\.?$/i, 'the opponent discards, losing its mana value');
  t = t.replace(/^each opponent sacrifices a creature or planeswalker with the greatest mana value among creatures and planeswalkers they control\.?$/i, 'the opponent sacrifices its costliest creature');
  t = t.replace(/^exile the top two cards of your library\. choose one of them\. until the end of your next turn, you may play that card\.?$/i, 'exile your top two, one playable until your next turn ends');
  t = t.replace(/^(?:kaervek|.+?) deals damage equal to that spell's mana value to any target\.?$/i, "the cast spell's mana value in damage");
  t = t.replace(/^each player draws a card and loses 1 life\.?$/i, 'each player draws a card, losing 1 life');
  t = t.replace(/^draw a card unless target opponent sacrifices a creature of their choice or pays 3 life\.?$/i, 'the opponent pays a creature or 3 life, else you draw');
  t = t.replace(/^draw a card, then each other player may draw a card\. whenever a card is drawn this way, .+? deals 5 damage to target opponent chosen at random from among your opponents\.?$/i, 'draw a card. 5 damage to the opponent');
  t = t.replace(/(^|\.\s+)if you control an artifact, (.+?) deals 3 damage to that creature's controller\.?/i, '$1the opponent takes 3 with your artifact.');
  t = t.replace(/^if no cards are in that graveyard, flip this creature\.?$/i, "flip this if the opponent's graveyard is empty");
  t = t.replace(/^that creature's controller mills (\w+) cards\.?$/i, 'the opponent mills $1 cards');
  t = t.replace(/^that player mills (\w+) cards\.?$/i, 'the opponent mills $1 cards');
  t = t.replace(/^that player mills x cards, where x is the number of cards in their hand\.?$/i, 'the active player mills its hand size');
  t = t.replace(/^return to your hand the creature card in your graveyard with the greatest power\. if two or more cards are tied for greatest power, you choose one of them\.?$/i, 'your strongest creature card from your graveyard to your hand');
  t = t.replace(/^if you have fewer than seven cards in hand, draw cards equal to the difference\.?$/i, 'draw up to seven');
  t = t.replace(/^starting with you, each player may pay any amount of mana\. each player mills x cards, where x is the total amount of mana paid this way\.?$/i, 'join forces for mills');
  t = t.replace(/^search your library for up to three creature cards, put them into your graveyard, then shuffle\.?$/i, 'your three best creature cards from your library into your graveyard');
  t = t.replace(/^until end of turn, this land becomes a black and green (\w+) (\w+) creature with "this creature's power and toughness are each equal to the number of creature cards in your graveyard\." it's still a land\.?$/i, 'this land is a $1 $2 sized by your creature cards this turn');
  t = t.replace(/^reveal the top card of your library and put that card into your hand\. you gain life equal to its mana value\.?$/i, 'your top card into your hand for its mana value in life');
  t = t.replace(/^reveal the top card of your library and put that card into your hand\.(?=\s|$)/i, 'draw a card.'); // Augury Adept
  t = t.replace(/^until end of turn, (?:gideon jura|.+?) becomes a (\d+)\/(\d+) (\w+) (\w+) creature that's still a planeswalker\.?$/i, 'this becomes a $1/$2 $3 $4 this turn');
  t = t.replace(/^you gain life equal to the sacrificed creature's toughness\.?$/i, "you gain the sacrificed creature's toughness in life");
  t = t.replace(/^exchange its power and the power of target creature it's blocking until end of combat\.?$/i, 'trade power with the strongest attacker');
  t = t.replace(/^whenever you gain life this turn, each opponent loses that much life\.?$/i, 'your life gain drains this turn');
  t = t.replace(/^choose left or right\. starting with you and proceeding in the chosen direction, each player chooses a creature controlled by the next player in that direction\. each player gains control of the creature they chose\.?$/i, 'swap best creatures');
  t = t.replace(/(^|\.\s+)each opponent may return a creature card from their graveyard to the battlefield\. for each opponent who does, return a creature card from your graveyard to the battlefield\.?/i, '$1the tempting offer.');
  t = t.replace(/^look at the top five cards of your library\. as many times as you choose, you may pay 1 life, put those cards on the bottom of your library in any order, then look at the top five cards of your library\. then shuffle and put the last cards you looked at this way on top in any order\.?$/i, "lim-dul's vault");
  t = t.replace(/^untap target creature you don't control and gain control of it\. it gains haste until end of turn\. at the beginning of the next end step, sacrifice it\. if you do, you gain life equal to its toughness\.?$/i, 'the spinal embrace');
  t = t.replace(/^(?:you may )?exile target artifact or enchantment\. if you do, its controller gains control of this enchantment\.?$/i, "exile the opponent's best artifact or enchantment, giving this away");
  t = t.replace(/^put a \+1\/\+1 counter on target creature for each 1 life you gained\.?$/i, 'put a +1/+1 counter on target creature');
  t = t.replace(/^gain life equal to that creature's power\.?$/i, "you gain the newcomer's power in life");
  t = t.replace(/^during target opponent's next turn, creatures that player controls attack (?:gideon jura|.+?) if able\.?$/i, "the opponent's creatures attack next combat if able");
  t = t.replace(/^until end of turn, (?:gideon jura|.+?) becomes a (\d+)\/(\d+) (\w+) (\w+) creature that's still a planeswalker\. prevent all damage that would be dealt to him this turn\.?$/i, 'this becomes a $1/$2 $3 $4 this turn');
  t = t.replace(/^draw cards equal to the number of opponents you have\.?$/i, 'draw a card');
  t = t.replace(/^you gain (\d+) life for each creature you control with flying\.?$/i, 'you gain $1 life for each of your fliers');
  t = t.replace(/^up to one target legendary creature gains vigilance, lifelink, and indestructible until your next turn\.?$/i, 'your best legend is guarded until your next turn');
  t = t.replace(/^reveal the top four cards of your library\. put any number of legendary cards from among them into your hand and the rest into your graveyard\. create a treasure token for each card put into your graveyard this way\.?$/i, 'legends from your top four, treasures for the rest');
  t = t.replace(/^gain control of all nonland permanents until end of turn\. untap them\. they gain haste until end of turn\.?$/i, "borrow all the opponent's creatures this turn");
  t = t.replace(/^if this is the third time this ability has resolved this turn, remove all \+1\/\+1 counters from (?:ashling|.+?), and it deals that much damage to each creature and each player\.?$/i, 'ashling erupts on the third time this turn');
  t = t.replace(/^destroy all creatures\. you gain life equal to the number of creatures you controlled that were destroyed this way\.?$/i, "kaya's wrath");
  t = t.replace(/(^|\.\s+)this ability costs \{1\} less to activate for each legendary creature and planeswalker you control\.?/i, '$1');
  t = t.replace(/^target legendary creature becomes a god in addition to its other types\.?$/i, 'your best legend becomes a god');
  t = t.replace(/^return to the battlefield tapped all artifact, creature, enchantment, and land cards in your graveyard that were put there from the battlefield this turn\.?$/i, 'your permanents that died this turn return tapped');
  t = t.replace(/^return to the battlefield target creature card in your graveyard that was put there from the battlefield this turn\.?$/i, 'your best creature that died this turn returns');
  t = t.replace(/^copy target activated or triggered ability you control from another legendary source that's not a commander\. you may choose new targets for the copy\.?$/i, 'nothing to copy');
  t = t.replace(/^(other )?(attacking|blocking) creatures (?:you control )?with flying get \+(\d+)\/\+(\d+) until end of turn\.?$/i, (all, o, k, p, q) => `${o ? 'other ' : ''}${k} fliers get +${p}/+${q} this turn`);
  // ---- Desert Bloom, Upgrades Unleashed ----
  t = t.replace(/^mill two cards\. you gain 1 life for each land card milled this way\.?$/i, 'mill two cards for life per land');
  t = t.replace(/(^|\.\s+)for each mana from a desert spent to cast this spell, create a tapped treasure token\.?/i, '$1tapped treasures for your deserts.');
  t = t.replace(/^return up to three target land cards from your graveyard to the battlefield tapped\. create that many (.+?) tokens with reach\.?/i, 'three lands from your graveyard, a plant for each.');
  t = t.replace(/^choose creature or land\. reveal the top four cards of your library\. put all cards of the chosen type revealed this way into your hand and the rest into your graveyard\.?$/i, 'the winding way');
  t = t.replace(/^(.+?) deals 2 damage to target creature or planeswalker\. (?:delirium — )?.+? deals 6 damage instead if there are four or more card types among cards in your graveyard\.?$/i, 'unholy heat');
  t = t.replace(/(^|\.\s+)then you may discard two cards\. if you do, draw three cards\.?$/i, '$1trade two cards for three');
  t = t.replace(/^search your library for up to two basic land cards and\/or desert cards, put them onto the battlefield tapped, then shuffle\.?$/i, 'two basics or deserts onto the battlefield tapped');
  t = t.replace(/^(?:you may )?discard any number of land cards\. put that many \+1\/\+1 counters on this creature and draw that many cards\.?$/i, 'trade your spare land cards for counters and cards');
  t = t.replace(/^goad each creature your opponents control that's enchanted by an aura you control\. put a \+1\/\+1 counter on (?:kaima|this creature|.+?) for each creature goaded this way\.?$/i, 'goad what your auras enchant, a counter each');
  t = t.replace(/^(?:you may )?have this creature deal damage equal to the number of \+1\/\+1 counters on it to target player or planeswalker\.?$/i, 'its +1/+1 counters in damage to the opponent');
  t = t.replace(/^each player shuffles all creatures they own into their library\. each player who shuffled a nontoken creature into their library this way reveals cards[\s\S]*$/i, 'the collision of realms');
  t = t.replace(/^for each of up to (x|\d+) target creatures, create a red aura enchantment token named smoke blessing attached to that creature\.[\s\S]*$/i, 'smoke blessings on $1 of the opponent\'s creatures');
  t = t.replace(/^it deals damage equal to its power to the player or planeswalker it's attacking\.?$/i, 'it deals its power to the opponent');
  t = t.replace(/^it deals x damage to defending player, where x is the number of cards in their hand\.?$/i, "it deals the opponent's hand size to the opponent");
  t = t.replace(/^draw a card if you control an enchanted creature\.?$/i, 'draw a card with an enchanted creature');
  t = t.replace(/^create a 1\/1 colorless spirit creature token if you control an equipped creature\.?$/i, 'a spirit with an equipped creature');
  t = t.replace(/(^|\.\s+)activate only as a sorcery and only once each turn\.?$/i, '$1activate only as a sorcery');
  t = t.replace(/^exile them at the beginning of the next end step\.?$/i, 'exile the new tokens at the next end step');
  t = t.replace(/^destroy this creature\. reveal cards from the top of your library until you reveal a creature card\. put that card onto the battlefield and attach (.+?) to it, then put all other cards revealed this way on the bottom of your library in a random order\.?$/i, 'shift the shadow');
  t = t.replace(/^put a \+1\/\+1 counter on it\. then if it has three or more \+1\/\+1 counters on it, sacrifice this aura\.?$/i, 'the ordeal grows this creature');
  t = t.replace(/^return it to your hand\.?$/i, 'return this card to your hand');
  // ---- Cabaretti Cacophony, Mirror Mastery, Call for Backup, Obscura Operation ----
  t = t.replace(/^each player may put two \+1\/\+1 counters on a creature they control\. goad each creature that had counters put on it this way\.?$/i, 'each player grows a creature to be goaded');
  t = t.replace(/^each other creature you control with base power and toughness 1\/1 gets \+x\/\+x until end of turn, where x is the number of \+1\/\+1 counters on (?:bess|this creature|.+?)\.?$/i, "your other base 1/1 creatures get this creature's counters this turn");
  t = t.replace(/^scry 1\. if this is the second time this ability has resolved this turn, draw a card instead\.?$/i, 'scry 1, or draw on the second time this turn');
  t = t.replace(/^target creature an opponent controls can't block this turn\. if this is the second time this ability has resolved this turn, that creature attacks during its controller's next combat phase if able\.?$/i, "the opponent's best creature can't block this turn, attacking on the second time");
  t = t.replace(/^create a 1\/1 green Insect creature token\. if you control six or more lands, create a token that's a copy of this creature instead\.?$/i, 'an insect, or a copy of this with six lands');
  t = t.replace(/^if it's not a token, each opponent creates a token that's a copy of it\. the tokens are goaded for the rest of the game\.?$/i, 'the opponent gets a goaded copy of this unless it is a token');
  t = t.replace(/^each opponent chooses money, friends, or secrets\.[\s\S]*$/i, 'money, friends, or secrets');
  t = t.replace(/^creatures target player controls get \+1\/\+1 and gain first strike until end of turn\.?$/i, 'creatures you control get +1/+1 and gain first strike until end of turn');
  t = t.replace(/^whenever a creature you control attacks this turn, create a 1\/1 green and white Citizen creature token that's tapped and attacking\.?$/i, 'your attackers bring citizens this turn');
  t = t.replace(/^create a treasure token for each creature you controlled that dealt combat damage to a player this turn\.?$/i, 'a treasure for each of your hits this turn');
  t = t.replace(/^each creature you control gains vigilance, trample, and melee until end of turn\.?$/i, 'your creatures gain vigilance, trample, melee this turn');
  t = t.replace(/^at the beginning of the next main phase this turn, draw a card for each player who was dealt combat damage this turn\.?$/i, 'draw at your next main phase if you hit the opponent');
  t = t.replace(/^(.+?) deals damage equal to the number of creatures you control to target creature or planeswalker\.?$/i, "damage for your creatures to the opponent's best creature");
  t = t.replace(/^exile all untapped creatures\.?(?:\s*activate only as a sorcery\.?)?$/i, 'exile all untapped creatures');
  t = t.replace(/^that player adds \{([WUBRGC])\}\{\1\}\.?$/i, 'the active player adds {$1}{$1}');
  t = t.replace(/^(?:you may )?search your library for a creature card with mana value (\d+) or greater, reveal it, put it into your hand, then shuffle\.?$/i, 'your costliest creature card of mana value $1 or more from your library into your hand');
  t = t.replace(/^each player chooses a card name\. then each player reveals the top card of their library\.[\s\S]*$/i, 'each player guesses the top card');
  t = t.replace(/^exile the top card of your library face down\. you may look at that card for as long as it remains exiled\. you may play that card without paying its mana cost for as long as (?:intet|.+?) remains on the battlefield\.?$/i, 'exile your top card to play free');
  t = t.replace(/^(?:you may )?search your library for any number of land cards, exile them, then shuffle\. if you do, this creature has base power and base toughness each equal to the number of cards exiled this way\.?$/i, 'this creature grows on your exiled lands');
  t = t.replace(/^(.+?) deals 3 damage to each creature without flying if \{r\} was spent to cast this spell and 3 damage to each creature with flying if \{g\} was spent to cast this spell\.?$/i, 'firespout the side that hurts the opponent more');
  t = t.replace(/^return target card from your graveyard to your hand\. if you return a nonland card to your hand this way, (.+?) deals damage equal to that card's mana value to any target\.?/i, 'your costliest card back, its mana value in damage.');
  t = t.replace(/(^|\.\s+)when you lose control of the creature, tap it\.?/i, '$1');
  t = t.replace(/(^|\.\s+)look at the top four cards of your library\. put one of those cards into your hand and the rest on the bottom of your library in any order\.?/i, '$1the best of your top four into your hand.');
  t = t.replace(/^double the number of \+1\/\+1 counters on target creature\. that creature can't be blocked by creatures with power (\d+) or less this turn\.?$/i, 'double the counters on your best creature, evading power $1');
  t = t.replace(/^for each attacking modified creature you control, create a tapped and attacking token that's a copy of that creature\. exile those tokens at end of combat\.?$/i, 'copies of your attacking modified creatures join the attack');
  t = t.replace(/^look at the top x cards of your library, where x is its power\. you may put a permanent card with mana value x or less from among them onto the battlefield\. put the rest on the bottom of your library in a random order\.?$/i, 'a permanent from your top cards by its power');
  t = t.replace(/^discard all the cards in your hand\. add \{r\} for each card discarded this way, then draw that many cards plus one\.?(?=\s|$)/i, 'the pyromancer wheel.');
  t = t.replace(/^prevent all damage target instant or sorcery spell would deal this turn\.?$/i, 'no damage from that spell');
  t = t.replace(/^target player sacrifices an enchantment of their choice\.?$/i, 'the opponent sacrifices an enchantment');
  t = t.replace(/^put a \+1\/\+1 counter on it, then create a number of 1\/1 red Goblin creature tokens equal to (?:krenko|.+?)'s power\.?$/i, 'a counter on this before goblins for its power');
  t = t.replace(/^exile any number of target creatures and\/or planeswalkers you control\. at the beginning of the next end step, return each of them[\s\S]*$/i, "semester's end for your creatures");
  t = t.replace(/^this creature deals damage to target creature equal to the number of \+1\/\+1 counters on this creature\.?$/i, "its +1/+1 counters in damage to the opponent's creature");
  t = t.replace(/^prevent all combat damage that would be dealt this turn by creatures with no \+1\/\+1 counters on them\.?$/i, 'prevent all combat damage that would be dealt this turn');
  t = t.replace(/^put a \+1\/\+1 counter on each creature you control that has a \+1\/\+1 counter on it\.?$/i, 'another counter on your creatures with counters');
  t = t.replace(/^target attacking creature can't be blocked this turn\. it connives\. then choose another attacking creature with lesser power\. that creature gains double strike until end of turn\.?$/i, 'kamiz sends two attackers');
  t = t.replace(/^(?:you may )?have this creature become a copy of another target creature until end of turn, except it's 1\/4 and has "this creature can't be blocked\."\.?$/i, 'this becomes an unblockable 1/4 copy of the best creature this turn');
  t = t.replace(/^(?:you may )?exile another target nontoken creature\. if you do, this creature becomes a copy of that creature until end of turn\. return the exiled card to the battlefield under its owner's control at the beginning of the next end step\.?$/i, "this steals the opponent's best creature's identity this turn");
  t = t.replace(/^that player loses life equal to the number of creature cards in your graveyard\.?$/i, 'the opponent loses life for your creature cards in your graveyard');
  t = t.replace(/^exile the top card of that player's library\. you gain life equal to that card's mana value\. until end of turn, you may cast that card and you may spend mana as though it were mana of any color to cast that spell\.?$/i, "daxos takes the opponent's top card");
  t = t.replace(/^each unblocked creature has base power and toughness (\d+)\/(\d+) until end of turn\.?$/i, 'your attackers are $1/$2 this turn');
  t = t.replace(/^return target permanent card in an opponent's graveyard to the battlefield under their control\. when that permanent enters, return up to one target permanent card with equal or lesser mana value from your graveyard to the battlefield\.?$/i, 'the jailbreak');
  t = t.replace(/^each of (x|\d+) target creatures you control connive\. you may have any number of them phase out\.?$/i, 'your best $1 creatures connive');
  t = t.replace(/^target creature connives\.?$/i, 'your best creature connives');
  t = t.replace(/^target player returns a creature card from their graveyard to their hand\.?$/i, 'your best creature card from your graveyard to your hand');
  t = t.replace(/^it connives x, where x is the amount of damage it dealt to that player\.?$/i, 'it connives by its power');
  t = t.replace(/^it deals (\d+) damage to any target\.?"?$/i, 'it deals $1 damage to any target');
  // ---- Aura of Courage, Deep Clue Sea, Enhanced Evolution, Explorers of the Deep, Most Wanted, Open Hostility, Stalwart Unity, Wade into Battle ----
  t = t.replace(/^return this card from your graveyard to the battlefield attached to target creature\.?$/i, 'this aura from your graveyard onto your best creature');
  t = t.replace(/\bassembly-worker\b/gi, 'assemblyworker');
  t = t.replace(/^roll a d20 and add the number of cards in your hand\.?/i, 'roll a d20 plus your hand.');
  t = t.replace(/^choose up to two target permanent cards in your graveyard\. roll a d20 and add the total mana value of those cards\.[\s\S]*$/i, 'song of inspiration');
  t = t.replace(/^the next spell you cast this turn can be cast as though it had flash\. when you next cast a spell this turn, put x \+1\/\+1 counters on up to one target creature, where x is the mana value of that spell\.?$/i, 'counters for your next spell this turn');
  t = t.replace(/^monstrosity x, where x is the result\.?$/i, 'monstrosity by a d8');
  t = t.replace(/^roll a d(\d+)\. until end of turn, you may have this artifact become an x\/x (\w+) artifact creature with flying, where x is the result\.?$/i, 'this becomes a flying $2 sized by a d$1');
  t = t.replace(/^investigate for each goaded creature you control\. then each creature you control is no longer goaded\.?$/i, 'investigate for your goaded creatures, ungoading them');
  t = t.replace(/^other clues you control become (\d+)\/(\d+) (\w+) creatures in addition to their other types until end of turn\.?$/i, 'your other clues are $1/$2 $3 creatures this turn');
  t = t.replace(/^each player reveals the top card of their library\. for each nonland card revealed this way, you investigate\. then each player draws a card\.?$/i, 'parley for clues');
  t = t.replace(/^(?:you may )?untap all lands you control\. if you do, you can't cast spells until your next turn\.?$/i, 'keep your lands as they are');
  t = t.replace(/^(.+?) and (\w+?)s you control each get \+x\/\+x until end of turn, where x is the number of cards in your hand\.?$/i, 'this creature plus your $2s get your hand size this turn');
  t = t.replace(/^target artifact becomes an artifact creature\. if it isn't a vehicle, it has base power and toughness (\d+)\/(\d+)\.?$/i, 'your best noncreature artifact becomes a $1/$2 creature');
  t = t.replace(/^(?:you may )?pay \{(\d+)\} and sacrifice a token\. if you do, (create .+?)\.?$/i, 'pay {$1} sacrificing a token to $2');
  t = t.replace(/^exile (x|\d+) target creatures, then investigate (?:x|\d+) times\. return the exiled cards to the battlefield tapped under their owners' control at the beginning of the next end step\.?$/i, 'the court sends away $1');
  t = t.replace(/(^|\.\s+)its activated abilities can't be activated this turn\.?/i, '$1');
  t = t.replace(/^target opponent reveals the top (x|\d+) cards of their library\. you may put a nonland permanent card with mana value (?:x|\d+) or less from among them onto the battlefield under your control\. that player puts the rest on the bottom of their library in a random order\.?$/i, "a permanent from the opponent's top $1");
  t = t.replace(/^look at the top card of your library\. if it's a land card or a creature card with mana value less than or equal to the number of loyalty counters on (?:nissa|.+?), you may put that card onto the battlefield\.?$/i, 'nissa peeks at the top card');
  t = t.replace(/^untap up to two target lands you control\. they become (\d+)\/(\d+) (\w+) creatures with flying and haste until end of turn\. they're still lands\.?$/i, 'two of your lands become $1/$2 flying hasty $3s');
  t = t.replace(/^exile the top card of each opponent's library face down\. you may look at and play those cards for as long as they remain exiled\.?$/i, "steal the top card of the opponent's library");
  t = t.replace(/^put a \+1\/\+1 counter on this creature, then you may reselect which player this creature is attacking\. only the player this creature is attacking may activate this ability and only during the declare attackers step\.?$/i, 'nothing in a two-player game');
  t = t.replace(/^reveal the top x cards of your library\. you may put a nonland permanent card with mana value x or less from among them onto the battlefield\. then shuffle the rest into your library\.?$/i, 'a permanent from your top x cards');
  t = t.replace(/^(?:you may )?distribute a number of \+1\/\+1 counters equal to the number of \+1\/\+1 counters on this creature among any number of creatures you control\.?$/i, 'its counters onto your best creature');
  t = t.replace(/^tap up to x target creatures, where x is the number of times this creature has mutated\. those creatures don't untap during their controller's next untap step\.?$/i, "freeze the opponent's best creatures, one per mutation");
  t = t.replace(/^each opponent loses x life and you gain x life, where x is the number of times this creature has mutated\.?$/i, 'drain by mutations');
  t = t.replace(/^exile cards from the top of your library until you exile x permanent cards, where x is the number of times this creature has mutated\. put those permanent cards onto the battlefield\.?$/i, 'permanents from the top by mutations');
  t = t.replace(/^(?:you may )?search your library for a forest card, put it onto the battlefield tapped under target player's control, then shuffle\.?$/i, 'search your library for a Forest card, put it onto the battlefield tapped, then shuffle');
  t = t.replace(/^each opponent chooses a creature card in their graveyard\. put those cards onto the battlefield under your control\.?$/i, "the opponent's weakest creature card from its graveyard joins you");
  t = t.replace(/^(?:you may )?put a land card from your hand onto the battlefield\. if you don't, draw a card\.?$/i, 'a land from your hand, else draw a card');
  t = t.replace(/(^|\.\s+)that land is an island in addition to its other types for as long as it has a flood counter on it\.?/i, '$1');
  t = t.replace(/(^|\.\s+)each player shuffles their hand and graveyard into their library, then draws seven cards\.?/i, '$1everyone wheels to seven.');
  t = t.replace(/^(?:you may )?have treasures you control become (\d+)\/(\d+) (\w+) (\w+) artifact creatures in addition to their other types until end of turn\.?$/i, 'your treasures are $1/$2 $3 $4s this turn');
  t = t.replace(/^starting with you, each player votes for a nonland permanent you don't control\. exile each permanent with the most votes or tied for most votes\.?$/i, 'the council exiles');
  t = t.replace(/^exile target card from a graveyard\. if it was a creature card, create a 2\/2 black Rogue creature token\. if it was a land card, create a treasure token\. otherwise, you gain 3 life\.?$/i, 'misfortune telling');
  t = t.replace(/^each opponent chooses fame or fortune\. for each player who chose fame, gain control of a creature that player controls until end of turn\. untap those creatures and they gain haste until end of turn\. for each player who chose fortune, you draw a card and create a treasure token\.?$/i, 'fame or fortune');
  t = t.replace(/^until end of turn, outlaw creatures you control get \+1\/\+0 and gain "\{t\}: this creature deals damage equal to its power to target creature\."\.?$/i, 'your outlaws sharpen this turn');
  t = t.replace(/^each of its controller's opponents draws a card and gains 2 life\.?$/i, "the dead creature's foe draws a card, gaining 2 life");
  t = t.replace(/^defending player loses (\d+) life and you gain (\d+) life\.?$/i, 'each opponent loses $1 life. you gain $2 life');
  t = t.replace(/^creatures your opponents control block this turn if able, and you choose how those creatures block\.?$/i, 'your creatures draw every block this turn');
  t = t.replace(/^if no creatures attacked this turn, put a fury counter on this creature\. then this creature deals damage equal to the number of fury counters on it to that player\.?$/i, 'cinderhorn fury');
  t = t.replace(/^sacrifice a creature\. (.+?) deals damage equal to that creature's power to any target\.?$/i, 'fling your best spare creature');
  t = t.replace(/^exile two target creatures\. for each of those creatures, its controller reveals cards from the top of their library until they reveal a creature card, puts that card onto the battlefield, then shuffles the rest into their library\.?$/i, "polymorph the opponent's best creature with your worst");
  t = t.replace(/^put three \+1\/\+1 counters on target creature you control and three \+1\/\+1 counters on target creature an opponent controls\.?$/i, "three counters on your best creature, three on the opponent's weakest");
  t = t.replace(/^gain control of enchanted permanent until end of turn\. untap that permanent\. it gains haste until end of turn\.?$/i, 'borrow the enchanted permanent this turn');
  t = t.replace(/^each player may search their library for up to two basic land cards, put them onto the battlefield, then shuffle\.?$/i, 'everyone ramps two basics');
  t = t.replace(/^put a bribery counter on target creature you don't control\. its controller draws a card\.?$/i, "bribe the opponent's best creature");
  t = t.replace(/^that player may draw a card if a player other than you lost life this turn\.?$/i, 'the active player draws if your opponent lost life');
  t = t.replace(/^if this creature isn't a token, create a token that's a copy of this creature\.?$/i, 'a token copy of this unless it is a token');
  t = t.replace(/^starting with you, each player may pay any amount of mana\. each player draws x cards, where x is the total amount of mana paid this way\.?$/i, 'join forces for cards');
  t = t.replace(/^starting with you, each player may pay any amount of mana\. each player searches their library for up to x basic land cards, where x is the total amount of mana paid this way, puts them onto the battlefield tapped, then shuffles\.?$/i, 'join forces for lands');
  t = t.replace(/^redistribute any number of players' life totals\.?$/i, 'swap life totals if it helps');
  t = t.replace(/^untap all creatures\. until end of turn, whenever a creature an opponent controls blocks, draw a card\./i, 'untap all creatures. blocks draw you cards this turn.');
  t = t.replace(/^target player mills x cards, where x is the number of cards in that player's graveyard\.?$/i, "the opponent mills its graveyard's size");
  t = t.replace(/^that player chooses target player who controls more creatures than they do and is their opponent\. the first player may reveal cards from the top of their library until they reveal a creature card\. if the first player does, that player puts that card onto the battlefield and all other cards revealed this way into their graveyard\.?$/i, 'the oath of druids');
  t = t.replace(/^destroy all other creatures you control\. if it was kicked, destroy all other creatures instead\.?$/i, 'desolation');
  t = t.replace(/^it deals damage equal to the number of (\w+?)s you control to each non-\1 creature\.?$/i, 'damage for your $1s to each non-$1 creature');
  t = t.replace(/^until end of turn, you gain control of target creature and it gains haste\.?$/i, 'gain control of target creature until end of turn. untap that creature. it gains haste until end of turn');
  t = t.replace(/^(?:you may )?put (?:x|\d+) \+1\/\+1 counters on this creature, where (?:x|\d+) is that creature's power\.?$/i, "counters on this for the newcomer's power");
  t = t.replace(/^(.+?) deals x damage to each creature your opponents control, where x is the revealed card's mana value\.?$/i, "the revealed creature's mana value in damage to the opponent's creatures");
  t = t.replace(/^(.+?) deals (\d+) damage to each of (x|\d+) targets\.?$/i, '$2 damage to each of $3 targets');
  t = t.replace(/^target creature you control deals damage equal to its power to another target creature\.?$/i, "target creature you control deals damage equal to its power to target creature you don't control");
  t = t.replace(/^destroy target artifact or enchantment\. if this spell was kicked, it deals damage equal to that permanent's mana value to target creature\.?$/i, "orim's thunder");
  t = t.replace(/^that player creates a (\d+)\/(\d+) red elemental creature token named (.+?)\. it has trample, haste, and "at the beginning of the end step, sacrifice this token\."\.?$/i, 'the active player makes a $1/$2 $3');
  t = t.replace(/^each player reveals the top card of their library\. for each nonland card revealed this way, you investigate\. then each player draws a card\.?$/i, 'parley for clues');
  t = t.replace(/^(?:you may )?move any number of \+1\/\+1 counters from other permanents you control onto this creature\.?$/i, 'your spare +1/+1 counters onto this creature');
  // ---- Paradox Power, Masters of Evil, Timey-Wimey ----
  t = t.replace(/^time travel(?:, then time travel| three times)?\.?$/i, all => (/three/i.test(all) ? 'time travel. time travel. time travel' : /then/i.test(all) ? 'time travel. time travel' : 'time travel'));
  t = t.replace(/^untap each creature you control with a counter on it\.?$/i, 'untap your creatures with counters');
  t = t.replace(/(^|\.\s+)until your next end step, you may play it(\.?)$/i, '$1until the end of your next turn, you may play that card$2');
  t = t.replace(/^create a token that's a copy of it, except it isn't legendary\.?$/i, 'create a nonlegendary token copy of this');
  t = t.replace(/(^|\.\s+)spend this mana only to cast noncreature spells\.?$/i, '$1');
  t = t.replace(/^add \{([WUBRGC])\} for each counter on (?:nardole|this creature|.+?)\.?$/i, 'add {$1} for each counter on this');
  t = t.replace(/^creatures your opponents control have base power and toughness (\d+)\/(\d+) until end of turn\.?$/i, "the opponent's creatures are $1/$2 until end of turn");
  t = t.replace(/^exile cards from the top of your library until you exile a nonland card\. you may cast the exiled card without paying its mana cost if it's a spell with mana value less than or equal to (?:ryan|this creature|.+?)'s power\. put the exiled cards not cast this way on the bottom of your library in a random order\.?$/i, "the next nonland card of your library, cast free if it costs no more than this creature's power");
  t = t.replace(/^(.+?) deals x damage to each opponent and each creature they control, where x is 1 plus the number of spells you've cast from anywhere other than your hand this turn\.?$/i, "$1 deals the paradox damage to the opponent and its creatures");
  t = t.replace(/^add (two|three|four|five|six|seven|eight|nine|ten) \{([WUBRGC])\}\.?$/i, (all, n, k) => `add {${k}}`.repeat(toNumber(n)).replace(/\}add /g, '}'));
  t = t.replace(/^humans you control gain indestructible until your next turn\.?$/i, 'your humans gain indestructible until your next turn');
  t = t.replace(/^exile it face down\. it becomes foretold\.?$/i, 'this card is exiled foretold');
  t = t.replace(/^(?:you may )?exile a human you control and an artifact you control\. if you do, search your library for a (\w+) card, put it onto the battlefield, then shuffle\.?$/i, 'a human of yours and an artifact for a $1 from your library onto the battlefield');
  t = t.replace(/^create a clue token and a food token\.?$/i, 'create a clue token. create a food token');
  t = t.replace(/^choose a player at random\. when you do, (?:strax|this creature|.+?) fights another target creature that player controls\.?$/i, 'fight a creature of a random player');
  t = t.replace(/^(?:you may )?sacrifice a clue\. when you do, target instant or sorcery card in your graveyard gains flashback (?:\{[^}]+\})+ until end of turn\.?$/i, 'a clue for flashback on your best instant or sorcery card');
  t = t.replace(/^put your choice of a \+1\/\+1, first strike, vigilance, or menace counter on (?:me|this creature|.+?)\.?$/i, 'put a +1/+1 counter on this creature');
  t = t.replace(/(^|\.\s+)then if an opponent has 0 or less life, draw seven cards\. otherwise, exile this saga and you may cast it this turn\.?$/i, '$1seven cards if the opponent is dead, else this saga exiled to cast again');
  t = t.replace(/^choose two target creatures\. untap them\. put two \+1\/\+1 counters on each of them\. they gain vigilance, indestructible, and haste until end of turn\. after this main phase, there is an additional combat phase\. only the chosen creatures can attack during that combat phase\.?$/i, 'your two best creatures for a last night together');
  t = t.replace(/^if there are four or more cards exiled with this artifact, choose one of them at random\. you may cast it without paying its mana cost\.?$/i, 'the diary casts one of its cards at random if it holds four');
  t = t.replace(/^target legendary creature card in your graveyard gains escape until end of turn\. the escape cost is equal to its mana cost plus exile three other cards from your graveyard\.?$/i, 'your best legendary creature card is castable from your graveyard this turn, three others exiled');
  t = t.replace(/^if you haven't added mana with this ability this turn, (?:you may )?add x mana of any one color, where x is the number of islands target opponent controls\.?$/i, "mana for the opponent's islands once a turn");
  t = t.replace(/(^|\.\s+)you may planeswalk\.?$/i, '$1');
  t = t.replace(/^draw a card for each spell you've cast this turn from anywhere other than your hand\.?$/i, "draw X cards, where X is the number of spells you've cast this turn from anywhere other than your hand");
  t = t.replace(/(^|\.\s+)that player discards a card, then draws a card\.?/i, '$1the opponent loots.');
  t = t.replace(/^discard all the cards in your hand, then draw that many cards\.?$/i, 'trade your whole hand for new cards');
  t = t.replace(/^if it was attacking or blocking alone, exile it and investigate\.?$/i, 'if it was in combat, exile it and investigate');
  t = t.replace(/^each player secretly votes for truth or consequences, then those votes are revealed\. you draw cards equal to the number of truth votes\. then choose an opponent at random\. (.+?) deals 3 damage to that player for each consequences vote\.?$/i, 'truth or consequences');
  t = t.replace(/^target player adds two mana of any one color\. the next spell they cast this turn has cascade\.?$/i, 'add two mana of any one color. your next spell this turn has cascade');
  t = t.replace(/^target creature's owner shuffles it into their library\.?$/i, "shuffle the opponent's best creature into its library");
  t = t.replace(/(^|\.\s+)then each opponent who lost 3 or more life this turn faces a villainous choice — you draw a card, or that player discards a card(\.?)$/i, '$1the opponent chooses between your draw and its discard if it lost 3 life$2');
  t = t.replace(/^return it to the battlefield under your control face down and tapped\. it's a 2\/2 cyberman artifact creature\.?$/i, 'the creature that died joins you as a tapped cyberman');
  t = t.replace(/^each opponent faces a villainous choice — each artifact creature you control deals 1 damage to that opponent, or you draw a card and chaos ensues\.?$/i, 'the opponent chooses between your artifact creatures pinging it and your draw');
  t = t.replace(/^put a flood counter on another target creature or land\. if it's a creature, it becomes a copy of this creature\. if it's a land, it becomes an island in addition to its other types\.?$/i, "the opponent's best creature becomes a copy of this creature");
  t = t.replace(/^turn target creature face down\. it's a 2\/2 cyberman artifact creature\.?$/i, "the opponent's best creature becomes a cyberman");
  t = t.replace(/^choose up to four target creatures you don't control\. for each of them, that creature's controller faces a villainous choice — that creature becomes a 1\/1 white human creature and loses all abilities, or you create a token that's a copy of it\.?$/i, "the opponent's four best creatures face the family");
  t = t.replace(/^put target face-up card they own in exile on the bottom of their library\. if you do, you gain 3 life\.?$/i, "an exiled card of the opponent's to the bottom of its library for 3 life");
  t = t.replace(/^choose (x|\d+)\. you may choose the same mode more than once\.?\s*• each player sacrifices a nonartifact creature of their choice\.\s*• create a 3\/3 black Dalek artifact creature token with menace\.\s*• each opponent discards a card\.?$/i, 'create $1 3/3 black Dalek artifact creature tokens with menace');
  t = t.replace(/^secretly choose a number between 1 and 5 that hasn't been chosen\. if you do, an opponent guesses which number you chose, then you reveal the number you chose\. if they guessed wrong, they lose life equal to the number they guessed and you draw a card\. if they guessed right, sacrifice this enchantment\.?$/i, "the toymaker's guessing game");
  t = t.replace(/^(?:you may )?have an opponent gain control of it\. if you do, it's goaded for as long as they control it\.?$/i, 'keep vislor');
  t = t.replace(/^target opponent faces a villainous choice — destroy all dalek creatures and each of your opponents loses life equal to the total power of daleks that died this turn, or destroy all non-dalek creatures\.?$/i, 'the opponent chooses between the daleks and everyone else');
  t = t.replace(/^target creature's owner shuffles it into their library, then faces a villainous choice — they lose 5 life, or they shuffle another creature they own into their library\.?$/i, "shuffle the opponent's best creature away for 5 life or another creature");
  t = t.replace(/^target player mills two cards, then exiles their graveyard\.?$/i, "the opponent mills two cards into exile with this");
  t = t.replace(/^put all creature cards exiled with this enchantment onto the battlefield face down under your control\. they're 2\/2 cyberman artifact creatures\.?$/i, 'the creature cards exiled with this join you as cybermen');
  t = t.replace(/^(.+?) deals (\d+) damage to each non-artifact creature and each player\.?$/i, '$1 deals $2 damage to each non-artifact creature. $1 deals $2 damage to each player');
  t = t.replace(/^each opponent faces a villainous choice — they exile cards from the top of their library until they exile a nonland card, then you may cast that card without paying its mana cost, or that player exiles the top four cards of their library and .+? deals damage equal to the total mana value of those exiled cards to that player\.?$/i, 'the opponent chooses between giving you a spell and the mara\'s damage');
  t = t.replace(/^choose a creature card name, then goad all creatures with a name chosen for this enchantment\.?$/i, "goad every creature named like the opponent's best");
  t = t.replace(/^target creature an opponent controls with power less than or equal to (?:the master|this creature|.+?)'s power gains skulk until end of turn\. goad it\.?$/i, "the opponent's best creature no stronger than this one gains skulk and is goaded");
  t = t.replace(/^you lose (\d+) life and exile the top card of your library\. you may play that card for as long as it remains exiled\.?$/i, 'you lose $1 life. exile the top card of your library to play while exiled');
  t = t.replace(/^(?:you may )?exile it\. if you do, choose an opponent with the most life among your opponents\. that player faces a villainous choice — they lose 4 life, or you create a token that's a copy of that card\.?$/i, 'the opponent chooses between 4 life and a copy of the creature that died');
  t = t.replace(/^this creature isn't a creature until end of turn\.?$/i, 'this creature hides until end of turn');
  t = t.replace(/^create a red aura enchantment token named mark of the rani attached to another target creature\. that token has enchant creature and "enchanted creature gets \+2\/\+2 and is goaded\."\.?$/i, 'mark your best other creature');
  t = t.replace(/^each opponent faces a villainous choice — that opponent discards all the cards in their hand, then draws that many cards minus one, or this creature deals damage to that player equal to the number of cards in their hand\.?$/i, "the opponent chooses between a smaller hand and damage for its hand");
  t = t.replace(/^each opponent mills (x|\d+) cards\. put all creature cards milled this way onto the battlefield face down under your control\. they're 2\/2 cyberman artifact creatures\.?$/i, 'the opponent mills $1 cards, its creature cards joining you as cybermen');
  t = t.replace(/^choose one at random —\s*• thay — put a \+1\/\+1 counter on each artifact creature you control\.\s*• caan — draw two cards\.\s*• sec — create a 3\/3 black Dalek artifact creature token with menace\.\s*• jast — each opponent loses 4 life\.?$/i, 'a random cult of skaro mode');
  t = t.replace(/^each opponent faces a villainous choice — that player sacrifices a creature of their choice, or you create a 3\/3 black Dalek artifact creature token with menace\.?$/i, 'the opponent chooses between a creature and your dalek');
  t = t.replace(/^(?:you may )?exile a creature you control and put a takeover counter on it\.?$/i, 'exile your best creature with a takeover counter');
  t = t.replace(/^put the top two cards of that player's library onto the battlefield face down under your control\. they're 2\/2 cyberman artifact creatures\.?$/i, "the top two cards of the opponent's library join you as cybermen");
  t = t.replace(/^each opponent loses life equal to the life they lost this turn\.?$/i, 'the opponent loses its lost life again');
  t = t.replace(/^goad up to one target creature you don't control and put a \+1\/\+1 counter on this creature\. this creature phases out\.?$/i, "goad the opponent's weakest creature. put a +1/+1 counter on this creature. this creature phases out");
  t = t.replace(/^tap another target creature and put a stun counter on it\. this creature becomes a copy of that creature for as long as that creature remains tapped\.(?:\s*activate only as a sorcery\.?)?$/i, "tap and stun the opponent's best creature, becoming a copy of it this turn");
  t = t.replace(/^until end of turn, if one or more creatures would enter from exile or after being cast from exile, their owners shuffle them into their libraries instead\.?$/i, 'no blink');
  t = t.replace(/^for each opponent, goad up to one target creature that player controls\. those creatures can't block this turn\.?$/i, "the opponent's best untapped creature is goaded and can't block this turn");
  t = t.replace(/(^|\.\s+)then target opponent faces a villainous choice — they discard three cards, or you may cast a spell from your hand without paying its mana cost(\.?)$/i, '$1the opponent chooses between three discards and your free spell$2');
  t = t.replace(/^defending player faces a villainous choice — that player sacrifices a creature of their choice, or you gain control of a creature of your choice that player controls until end of turn\. if you gain control of a creature this way, tap it, and it's attacking that player\.?$/i, 'the opponent chooses between a creature and lending you one');
  t = t.replace(/^exile cards from the top of your library until you exile a nonland card\. put three time counters on it\. if it doesn't have suspend, it gains suspend\.?$/i, 'exile cards from the top of your library until you exile a nonland card; it gets three time counters. if it doesn\'t have suspend, it gains suspend');
  t = t.replace(/^put a time counter on it for each suspended card you own and each other permanent you control with a time counter on it\.?$/i, 'time counters on this for your time');
  t = t.replace(/(^|\.\s+)then look at the top x cards of your library, where x is the number of time counters on (?:wilfred mott|this creature|.+?)\. you may put a nonland permanent card with mana value (\d+) or less from among them onto the battlefield\. put the rest on the bottom of your library in a random order(\.?)$/i, '$1a permanent with mana value $2 or less from the top cards by time counters$3');
  t = t.replace(/(^|\.\s+)players gain hexproof until end of turn\. players can't lose life this turn and players can't lose the game or win the game this turn\.?$/i, '$1');
  t = t.replace(/^exile all creatures except those that share a creature type with a creature that convoked this spell, all artifacts, and all enchantments\.?$/i, 'everything comes to dust');
  t = t.replace(/^untap another target nonland permanent, then it phases out\. it can't phase in for as long as (?:the pandorica|this artifact) remains tapped\. when (?:the pandorica|this artifact) becomes untapped or leaves the battlefield, that permanent phases in\.(?:\s*activate only as a sorcery\.?)?$/i, "the opponent's best nonland permanent is held in the pandorica");
  t = t.replace(/^draw two cards, then you may exile a nonland card from your hand with a number of time counters on it equal to its mana value\. then target opponent does the same\. cards exiled this way that don't have suspend gain suspend\.?\s*time travel\.?$/i, 'draw two cards. suspend your costliest card from your hand. time travel');
  t = t.replace(/(^|\.\s+)if this creature's emerge cost was paid, instead create x of those tokens, where x is the sacrificed creature's toughness(\.?)$/i, "$1more aliens for the creature it emerged from$2");
  t = t.replace(/^whenever a creature you control deals combat damage to a player this turn, time travel\.?$/i, 'your hits time travel this turn');
  t = t.replace(/^(?:martha jones|this creature|.+?) and up to one other target creature can't be blocked this turn\.?$/i, 'this creature and your best other creature can\'t be blocked this turn');
  t = t.replace(/^choose target creature you control\. (?=each other creature becomes a copy)/i, '');
  t = t.replace(/^reveal cards from the top of your library until you reveal a nonland card with mana value (\d+) or greater\. exile that card with (\w+) time counters on it\. if it doesn't have suspend, it gains suspend\. put the rest of the revealed cards on the bottom of your library in a random order\.?$/i, (all, n, k) => `suspend the next nonland card with mana value ${n} or more with ${toNumber(k)} time counters`);
  t = t.replace(/^choose a counter on target permanent or suspended card\. remove that counter from that permanent or card or put another of those counters on it\.?$/i, 'spin a counter');
  t = t.replace(/^if a creature dealt damage this way would die this turn, exile it instead\.?$/i, 'what dies this way is exiled');
  t = t.replace(/^choose one at random\s*—$/i, 'choose one at random');
  t = t.replace(/^each other creature becomes a copy of that creature until end of turn, except it isn't legendary\.?$/i, 'each other creature becomes a copy of your best creature until end of turn');
  t = t.replace(/^create a token that's a copy of target creature, except it's a legendary alien named (.+?)\.?$/i, 'a token copy of your best creature named $1');
  t = t.replace(/^choose a suspended card you own and remove (\d+|that many) time counters from it\.?$/i, (all, n) => `remove ${/\d/.test(n) ? n : 1} time counters from your soonest suspended card`);
  t = t.replace(/(^|\.\s+)you may play those cards until end of turn\. put four time counters on each of those cards that has suspend\.?$/i, '$1you may play those cards this turn, suspending the ones with suspend');
  t = t.replace(/^target creature can't block this turn and becomes a coward in addition to its other types until end of turn\.?\s*time travel\.?/i, "the opponent's best creature can't block this turn. time travel.");
  t = t.replace(/(^|\.\s+)(.+?) deals (\d+) damage to target creature and each other creature that shares a creature type with it(\.?)$/i, "$1$2 deals $3 damage to the opponent's best creature and those sharing its type$4");
  t = t.replace(/^exile the top five cards of your library\. for each nonland card exiled this way, put a number of time counters on that card equal to its mana value\. if it doesn't have suspend, it gains suspend\.?$/i, 'suspend the top five cards of your library by mana value');
  t = t.replace(/^for each opponent, destroy up to one target artifact that player controls\.?$/i, 'destroy target artifact an opponent controls');
  t = t.replace(/^(?:you may )?exile a card from your hand with a number of time counters on it equal to its mana value\. if it doesn't have suspend, it gains suspend\.?$/i, 'suspend your costliest card from your hand');
  t = t.replace(/^it deals damage equal to the number of time counters on it to any target\. if a creature dealt damage this way would die this turn, exile it instead\.?$/i, 'its time counters in damage, exiling what dies');
  t = t.replace(/^exile another artifact you control until (?:idris|this creature|.+?) leaves the battlefield\.?$/i, 'exile your best other artifact until this leaves');
  t = t.replace(/^(?:you may )?cast a spell with suspend from your hand\. if you do, pay its suspend cost rather than its mana cost\.(?:\s*activate only as a sorcery\.?)?$/i, 'cast your best suspend card from your hand for its suspend cost');
  t = t.replace(/^one or two target creatures each gain haste until end of turn\. they can't be blocked this turn except by creatures with haste\.?/i, 'your 2 best creatures gain haste and evade all but hasty creatures this turn.');
  t = t.replace(/^exile cards from the top of your library until you exile a legendary card\. you may play that card for as long as this saga remains on the battlefield\. put the rest of those exiled cards on the bottom of your library in a random order\.?$/i, 'the next legendary card of your library to play while exiled');
  t = t.replace(/^choose up to three doctors\. (?:you may )?exile all other creatures\. if you do, this saga deals 13 damage to you\.?$/i, 'the day of the doctor');
  t = t.replace(/^(.+?) deals (\d+) damage to each creature\. if a creature dealt damage this way would die this turn, exile it instead\.?(?=\s|$)/i, '$1 deals $2 damage to each creature, exiling what dies.');
  t = t.replace(/^(?:you may )?pay \{(\d+)\}\. if you do, attacking creatures get \+x\/\+x until end of turn, where x is the number of time counters among permanents you control\.?$/i, 'pay {$1} for attackers pumped by your time counters');
  t = t.replace(/^add an amount of \{c\} equal to the number of time counters on this artifact\.?$/i, 'add {C} for each time counter on this');
  t = t.replace(/^untap target creature you control\. it phases out until (?:the moment|this artifact) leaves the battlefield\.?$/i, 'your best tapped creature phases out until this leaves');
  t = t.replace(/^destroy each nonland permanent with mana value less than or equal to the number of time counters on (?:the moment|this artifact)\. then sacrifice (?:the moment|this artifact)\.(?:\s*activate only as a sorcery\.?)?$/i, 'the moment arrives');
  t = t.replace(/^untap all creatures, then those creatures phase out until this enchantment leaves the battlefield\. put a time counter on this enchantment for each creature that phased out this way\.?$/i, 'all creatures phase out until this leaves');
  t = t.replace(/^if it was cast, target opponent creates a token that's a copy of it\.?$/i, 'the opponent gets a ring too if this was cast');
  t = t.replace(/^this land becomes a copy of target land, except it has this ability\.?$/i, "become a copy of the opponent's best land, keeping this ability");
  // Chant of Vitu-Ghazi: "Prevent all damage that would be dealt by creatures this turn. You gain life equal to the damage prevented this way." (the creatures attacking you now)
  t = t.replace(/^prevent all damage that would be dealt by creatures this turn\. you gain life equal to the damage prevented this way\.?$/i, 'prevent all combat damage this turn, gaining life equal to the power of the creatures attacking you');
  // Angel of Salvation: "prevent the next 5 damage that would be dealt this turn to any number of targets, divided as you choose" (all on you)
  t = t.replace(/^prevent the next (\d+) damage that would be dealt this turn to any number of targets, divided as you choose\.?$/i, 'prevent the next $1 damage that would be dealt to you this turn');
  // Venerated Loxodon: "put a +1/+1 counter on each creature that convoked it" (app.js keeps them: convokedBy)
  t = t.replace(/^put a \+1\/\+1 counter on each creature that convoked it\.?$/i, 'put a +1/+1 counter on each creature that convoked this');
  // Impact Resonance: "deals X damage divided as you choose among any number of target creatures, where X is the greatest amount of damage dealt by a source to a
  // permanent or player this turn" (killing the opponent's best creatures it can)
  t = t.replace(/^(.+?) deals x damage divided as you choose among any number of target creatures, where x is the greatest amount of damage dealt by a source to a permanent or player this turn\.?$/i,
    "$1 deals the turn's greatest damage divided among the opponent's creatures");
  // Mistmeadow Vanisher: "exile up to one target nonland, nontoken permanent. Return that card to the battlefield under its owner's control at the beginning of the next end step."
  t = t.replace(/^exile up to one target nonland, nontoken permanent\. return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i,
    "exile the opponent's best nonland, nontoken permanent until the next end step");
  // Radiant Performer: "if you cast it from your hand, choose target spell or ability that targets only a single permanent or player. Copy that spell or ability for each
  // other permanent or player the spell or ability could target. Each copy targets a different one of those permanents and players." (your last spell this turn that
  // targeted one of the opponent's creatures: again on each other creature it has)
  t = t.replace(/^if you cast it from your hand, choose target spell or ability that targets only a single permanent or player\. copy that spell or ability for each other permanent or player the spell or ability could target\. each copy targets a different one of those permanents and players\.?$/i,
    "if you cast it, copy your last single-target spell this turn for each other creature the opponent controls");
  return t;
}
// Without a table (g null: coverage, canRunAll) the answer only depends on the text, and the same texts are
// settled over and over, so those answers are kept.
const SETTLE_CACHE = new Map();
function settleIfYouDo(text, g) {
  if (g) return settleIfYouDo0(text, g);
  const k = String(text);
  let v = SETTLE_CACHE.get(k);
  if (v === undefined) { v = settleIfYouDo0(k, null); if (SETTLE_CACHE.size >= 100000) SETTLE_CACHE.clear(); SETTLE_CACHE.set(k, v); }
  return v;
}
function settleIfYouDo0(text, g) {
  let t = String(text).trim().replace(ONCE_EACH_TURN, ''); // done by runEffect
  t = settleBatch29(t, g);
  t = settleVampires(t);
  t = settleAlara(t);
  t = settleLotr(t);
  t = settleTdc(t);
  t = settleWolves(t);
  t = settleEnergy(t);
  t = settleZombies(t);
  t = settleSpace(t);
  t = settleBloom(t);
  t = settlePrecons26(t);
  t = settleScd(t);
  // Acclaimed Contender: "if you control another Knight, look at the top five cards of your library. You may reveal …" (the rest settled as it
  // would be on its own, kept under the condition when it becomes one phrase)
  const lead = /^if ([^,]+), (look at the top .+)$/i.exec(t);
  if (lead && condition(null, lead[1]) !== null) {
    const rest = settleIfYouDo(lead[2], g).trim().replace(/\.$/, '');
    if (!/\.\s/.test(rest)) t = `if ${lead[1]}, ${rest}`;
  }
  // Puca's Covenant: "return another target permanent card with mana value less than or equal to the number of counters on that creature
  // from your graveyard to your hand" (g.deadCounters: afterDeath)
  t = t.replace(/^return another target (.+?) card with mana value less than or equal to the number of counters on that creature from your graveyard/i,
    (all, what) => `return target ${what} card with mana value ${g && g.deadCounters != null ? g.deadCounters : 1} or less from your graveyard`);
  // Quintorius, Loremaster: "Choose target card exiled with Quintorius. You may cast that card this turn without paying its mana cost. If that
  // spell would be put into a graveyard, put it on the bottom of its owner's library instead."
  t = t.replace(/^choose target card exiled with .+?\. you may cast that card this turn without paying its mana cost\. if that spell would be put into a graveyard, put it on the bottom of its owner's library instead\.?$/i,
    "cast a card exiled with this creature for free this turn, to the bottom of its owner's library after");
  // Conspiracy Theorist: "you may pay {1} and discard a card. If you do, draw a card."
  t = t.replace(/^you may pay ((?:\{[^}]+\})+) and discard a card\. if you do, draw (a|\w+) cards?\.?$/i, (all, cost, n) => `you may pay ${cost} to do "discard up to one card to draw ${/^a$/i.test(n) ? 'one' : n} card${/^(a|one)$/i.test(n) ? '' : 's'}"`);
  // Ao, the Dawn Sky: "Look at the top seven cards of your library. Put any number of nonland permanent cards with total mana value 4 or less
  // from among them onto the battlefield. Put the rest on the bottom of your library in a random order."
  t = t.replace(/^look at the top (\w+) cards of your library\. put any number of (.+?) cards with total mana value (\d+) or less from among them onto the battlefield\. put the rest on the bottom of your library in a random order\.?$/i,
    'dig the top $1 cards for any number of $2 cards with total mana value $3 or less onto the battlefield, the rest on the bottom');
  // Alrund: "choose a card type, then reveal the top two cards of your library. Put all cards of the chosen type revealed this way into your hand
  // and the rest on the bottom of your library in any order."
  t = t.replace(/^choose a card type, then reveal the top (\w+) cards of your library\. put all cards of the chosen type revealed this way into your hand and the rest on the bottom of your library in any order\.?$/i,
    'reveal the top $1 cards for the most common card type, those into your hand and the rest on the bottom');
  // Aegis Sculptor: "you may exile two cards from your graveyard. If you do, put a +1/+1 counter on this creature." (always, when it can)
  t = t.replace(/^(?:you may )?exile (\w+) cards from your graveyard\. if you do, (put an? [\w+/-]+ counter on (?:this creature|it))\.?$/i, 'exile $1 cards from your graveyard to $2');
  // Aetherstorm Roc: "you may pay {E}{E}. If you do, put a +1/+1 counter on it and tap up to one target creature defending player controls."
  // (paid whenever you have the energy)
  t = t.replace(/^(?:you may )?pay ((?:\{E\})+)\. if you do, (.+?)\.?$/i, (all, e, rest) => `pay energy ${e.match(/\{E\}/gi).length} to do "${rest.replace(/,? and tap up to one target creature defending player controls$/i, '. tap target creature an opponent controls')}"`);
  // Ao: "Put two +1/+1 counters on each permanent you control that's a creature or Vehicle." (counterEach)
  t = t.replace(/^put (\w+) ([\w+/-]+) counters on each permanent you control that's a creature or vehicle\.?$/i, 'put $1 $2 counters on each creature you control');
  // Hofri Ghostforge: "exile it. If you do, create a token that's a copy of that creature, except it's a Spirit in addition to its other types and
  // it has "When this token leaves the battlefield, return the exiled card to its owner's graveyard.""
  t = t.replace(/^exile it\. if you do, create a token that's a copy of that creature, except it's a spirit in addition to its other types and it has "when this token leaves the battlefield, return the exiled card to its owner's graveyard\."\.?"?$/i,
    "exile it for a token copy that's also a spirit, the card back to the graveyard when the token leaves");
  // Augusta, Order Returned: "each player exiles a card from their graveyard. When one or more nonland cards are exiled this way, put that
  // many +1/+1 counters on target attacking creature."
  t = t.replace(/^each player exiles a card from their graveyard\. when one or more nonland cards are exiled this way, put that many ([\w+/-]+) counters on target attacking creature\.?$/i,
    'each player exiles a card from their graveyard, a $1 counter on target attacking creature for each nonland one');
  // Brudiclad: "Then you may choose a token you control. If you do, each other token you control becomes a copy of that token."
  t = t.replace(/(^|\.\s+)then you may choose a token you control\. if you do, each other token you control becomes a copy of that token\.?$/i, '$1each other token you control becomes a copy of your best token');
  // Plargg and Nassari: "each player exiles cards from the top of their library until they exile a nonland card. An opponent chooses a nonland
  // card exiled this way. You may cast up to two spells from among the other cards exiled this way without paying their mana costs."
  t = t.replace(/^each player exiles cards from the top of their library until they exile a nonland card\. an opponent chooses a nonland card exiled this way\. you may cast up to two spells from among the other cards exiled this way without paying their mana costs\.?$/i,
    "each player exiles from the top to a nonland card, the opponent taking out the best, the other cast for free");
  // Redoubled Stormsinger: "for each creature token you control that entered this turn, create a tapped and attacking token that's a copy of that
  // token. At the beginning of the next end step, sacrifice those tokens."
  t = t.replace(/^for each creature token you control that entered this turn, create a tapped and attacking token that's a copy of that token\. at the beginning of the next end step, sacrifice those tokens\.?$/i,
    'for each creature token you control that entered this turn, a tapped and attacking token copy of it, sacrificed at the next end step');
  // Dance with Calamity: "Shuffle your library. As many times as you choose, you may exile the top card of your library. If the total mana value of
  // the cards exiled this way is 13 or less, you may cast any number of spells from among those cards without paying their mana costs."
  t = t.replace(/^shuffle your library\. as many times as you choose, you may exile the top card of your library\. if the total mana value of the cards exiled this way is (\d+) or less, you may cast any number of spells from among those cards without paying their mana costs\.?$/i,
    'dance: exile the top cards up to a total mana value of $1 and cast any of them for free');
  // Abstract Performance: "Exile the top four cards of your library in a face-down pile, then exile the top four cards of your library in a
  // face-up pile. An opponent chooses one of those piles. Put that pile into your graveyard. Look at the cards in the other pile. You may cast a
  // spell from among them without paying its mana cost. Put the rest into your hand."
  t = t.replace(/^exile the top (\w+) cards of your library in a face-down pile, then exile the top \1 cards of your library in a face-up pile\. an opponent chooses one of those piles\. put that pile into your graveyard\. look at the cards in the other pile\. you may cast a spell from among them without paying its mana cost\. put the rest into your hand\.?$/i,
    "two piles of $1: the opponent's pick to the graveyard, a spell from the other cast for free and the rest into your hand");
  // Twinflame: "Choose any number of target creatures you control. For each of them, create a token that's a copy of that creature, except it
  // has haste. Exile those tokens at the beginning of the next end step." (one target: strive's extra targets aren't offered)
  t = t.replace(/^choose any number of target creatures you control\. for each of them, create a token that's a copy of that creature, except it has haste\. exile those tokens at the beginning of the next end step\.?$/i,
    "create a token that's a copy of target creature you control. they gain haste. exile them at the beginning of the next end step");
  // Heat Shimmer, Electroduplicate, Kindle the Inner Flame: 'Create a token that's a copy of target creature (you control), except it has
  // haste and "At the beginning of the end step, exile (sacrifice) this token."'
  t = t.replace(/^create a token that's a copy of target ([^.]+?), except it has haste and "at the beginning of the end step, (exile|sacrifice) this token\."\.?"?$/i,
    (all, what, how) => `create a token that's a copy of target ${what}. they gain haste. ${/^exile$/i.test(how) ? 'exile them at the beginning of the next end step' : 'at the beginning of the next end step, sacrifice them'}`);
  // Molten Duplication: "…, except it's an artifact in addition to its other types. It gains haste until end of turn. …" (the copy keeps its types)
  t = t.replace(/^(create a token that's a copy of target [^.,]+), except it's an artifact in addition to its other types\./i, '$1.');
  // Jaxis, the Troublemaker: 'It gains haste and "When this token dies, draw a card."'
  t = t.replace(/^(create a token that's a copy of another target creature you control)\. it gains haste and "when this token dies, draw a card\."\.?"? sacrifice it at the beginning of the next end step(?:\. activate only as a sorcery)?\.?$/i,
    '$1. they gain haste. its token draws you a card when it dies. at the beginning of the next end step, sacrifice them');
  // Orthion, Molten Duplication, Devastating Onslaught: "It gains haste (until end of turn). Sacrifice it at the beginning of the next end step."
  t = t.replace(/^(create (?:a token that's a copy|\w+ tokens that are copies) of (?:another )?target [^.]+)\. (?:it gains|they gain|those tokens gain) haste(?: until end of turn)?\. sacrifice (?:it|them) at the beginning of the next end step(?:\. activate only as a sorcery)?\.?$/i,
    '$1. they gain haste. at the beginning of the next end step, sacrifice them');
  // Surge to Victory: "Exile target instant or sorcery card from your graveyard. Creatures you control get +X/+0 until end of turn, where X is
  // that card's mana value. Whenever a creature you control deals combat damage to a player this turn, copy the exiled card. You may cast the
  // copy without paying its mana cost."
  t = t.replace(/^exile target instant or sorcery card from your graveyard\. creatures you control get \+x\/\+0 until end of turn, where x is that card's mana value\. whenever a creature you control deals combat damage to a player this turn, copy the exiled card\. you may cast the copy without paying its mana cost\.?$/i,
    'surge an instant or sorcery card from your graveyard');
  // Renegade Bull: "exile up to one target instant or sorcery card from your graveyard and copy it. You may cast the copy without paying its mana cost."
  t = t.replace(/^exile up to one target instant or sorcery card from your graveyard and copy it\. you may cast the copy without paying its mana cost\.?$/i,
    'exile an instant or sorcery card from your graveyard to cast a copy of it for free');
  // Creative Technique: "Shuffle your library, then reveal cards from the top of it until you reveal a nonland card. Exile that card and put
  // the rest on the bottom of your library in a random order. You may cast the exiled card without paying its mana cost."
  t = t.replace(/^shuffle your library, then reveal cards from the top of it until you reveal a nonland card\. exile that card and put the rest on the bottom of your library in a random order\. you may cast the exiled card without paying its mana cost\.?$/i,
    'shuffle and exile the first nonland card from the top to cast for free this turn, the rest on the bottom');
  // Furygale Flocking: "For each opponent, create two 3/3 blue and red Elemental creature tokens with flying that attack that opponent this
  // turn if able. They gain haste until end of turn." (one opponent here)
  t = t.replace(/^for each opponent, (create .+? creature tokens?(?: with [a-z, ]+?)?) that attack that opponent this turn if able\. they gain (.+?) until end of turn\.?$/i,
    '$1. those tokens attack this combat if able. those tokens gain $2 until end of turn');
  // Rite of Replication: "Create a token that's a copy of target creature. If this spell was kicked, create five of those tokens instead."
  t = t.replace(/^create a token that's a copy of target (.+?)\. if this spell was kicked, create (\w+) of those tokens instead\.?$/i, "create a token that's a copy of target $1, $2 if kicked");
  // Prismari Pianist: "create a 1/1 blue and red Elemental creature token. If that spell's mana value is 5 or greater, create three of those tokens instead."
  t = t.replace(/^create (an? .+? creature token)\. if that spell's mana value is (\d+) or greater, create (\w+) of those tokens instead\.?$/i, 'create $1, $3 if that spell has mana value $2 or more');
  // Dig Through Time: "Look at the top seven cards of your library. Put two of them into your hand and the rest on the bottom of your library in any order."
  t = t.replace(/^look at the top (\w+) cards of your library\. put (\w+) of them into your hand and the rest on the bottom of your library in (?:any|a random) order\.?$/i, 'dig $1 for up to $2 cards');
  // Nexus Mentality: "Remove all counters from target nonland permanent you control. Draw a card for each counter removed this way."
  t = t.replace(/^remove all counters from target nonland permanent you control\. draw a card for each counter removed this way\.?$/i, 'remove all counters from your permanent with the most to draw that many');
  // Zimone's Hypothesis: "You may put a +1/+1 counter on a creature. Then choose odd or even. Return each creature with power of the chosen
  // quality to its owner's hand."
  t = t.replace(/^you may put a \+1\/\+1 counter on a creature\. then choose odd or even\. return each creature with power of the chosen quality to its owner's hand\.?$/i,
    'bounce each creature with odd or even power, the better for you');
  // Ingenious Prodigy: "you may remove a +1/+1 counter from it. If you do, draw a card."
  t = t.replace(/^(?:if this creature has one or more [\w+/-]+ counters on it, )?(?:you may )?remove an? ([\w+/-]+) counter from (?:it|this creature)\. if you do, draw a card\.?$/i, 'remove a $1 counter from this creature to draw a card');
  // Breach the Multiverse: "For each player, choose a creature or planeswalker card in that player's graveyard. Put those cards onto the
  // battlefield under your control. Then each creature you control becomes a Phyrexian in addition to its other types."
  t = t.replace(/(^|\.\s+)for each player, choose a creature or planeswalker card in that player's graveyard\. put those cards onto the battlefield under your control\. then each creature you control becomes a phyrexian in addition to its other types\.?/i,
    "$1put the best creature or planeswalker card from each graveyard onto the battlefield under your control.");
  // Thief of Sanity: "look at the top three cards of that player's library, exile one of them face down, then put the rest into their
  // graveyard. You may cast that card for as long as it remains exiled, and mana of any type can be spent to cast that spell."
  t = t.replace(/^look at the top (\w+) cards of that player's library, exile one of them face down, then put the rest into their graveyard\. you may cast that card for as long as it remains exiled, and mana of any type can be spent to cast that spell\.?$/i,
    "steal the best of the top $1 cards of the opponent's library with the rest into their graveyard");
  // Planeswalker's Mischief: "Target opponent reveals a card at random from their hand. If it's an instant or sorcery card, exile it. You may
  // cast it without paying its mana cost for as long as it remains exiled. At the beginning of the next end step, if you haven't cast it,
  // return it to its owner's hand." (cast right away)
  t = t.replace(/^target opponent reveals a card at random from their hand\. if it's an instant or sorcery card, exile it\. you may cast it without paying its mana cost for as long as it remains exiled\. at the beginning of the next end step, if you haven't cast it, return it to its owner's hand\./i,
    "cast a random instant or sorcery card from the opponent's hand for free.");
  // Master of Predicaments: "choose a card in your hand. That player guesses whether the card's mana value is greater than 4. If the player
  // guessed wrong, you may cast the card without paying its mana cost." (they guess at random)
  t = t.replace(/^choose a card in your hand\. that player guesses whether the card's mana value is greater than (\d+)\. if the player guessed wrong, you may cast the card without paying its mana cost\.?$/i,
    'the opponent guesses about a card in your hand at $1, cast free if wrong');
  // Yennett: "reveal the top card of your library. You may cast it without paying its mana cost if its mana value is odd. If you don't cast
  // it, draw a card."
  t = t.replace(/^reveal the top card of your library\. you may cast it without paying its mana cost if its mana value is odd\. if you don't cast it, draw a card\.?$/i,
    'cast your top card for free if its mana value is odd, otherwise draw a card');
  // Vesuvan Drifter: "reveal the top card of your library. If you reveal a creature card this way, this creature becomes a copy of that card
  // until end of turn, except it has flying."
  t = t.replace(/^(?:you may )?reveal the top card of your library\. if you reveal a creature card this way, this creature becomes a copy of that card until end of turn, except it has (\w+)\.?$/i,
    'become a copy of your top card if it\'s a better creature until end of turn with $1');
  // Jeskai Infiltrator: "exile it and the top card of your library in a face-down pile, shuffle that pile, then manifest those cards."
  t = t.replace(/^exile it and the top card of your library in a face-down pile, shuffle that pile, then manifest those cards\.?$/i, 'manifest this creature with the top card of your library');
  // Oubliette: "target creature phases out until this enchantment leaves the battlefield. Tap that creature as it phases in this way."
  t = t.replace(/^target creature phases out until this enchantment leaves the battlefield\. tap that creature as it phases in this way\.?$/i, "the opponent's best creature phases out while this enchantment stays");
  // Fatespinner: "that player chooses draw step, main phase, or combat phase. The player skips each instance of the chosen step or phase this
  // turn." (their draw is done before upkeep here, so they skip combat)
  t = t.replace(/^that player chooses draw step, main phase, or combat phase\. the player skips each instance of the chosen step or phase this turn\.?$/i, 'that player skips their combat this turn');
  // Time Stop: "End the turn." (on the other player's turn: no combat damage to you; on yours, nothing more happens)
  t = t.replace(/^end the turn\.?$/i, 'end the turn here');
  // Aminatou −6: "Choose left or right. Each player gains control of all nonland permanents other than Aminatou controlled by the next player
  // in the chosen direction." (two players: they trade)
  t = t.replace(/^choose left or right\. each player gains control of all nonland permanents other than (.+?) controlled by the next player in the chosen direction\.?$/i, 'trade all nonland permanents but this with the opponent');
  // Approach of the Second Sun: "If this spell was cast from your hand and you've cast another spell named Approach of the Second Sun this
  // game, you win the game. Otherwise, put Approach of the Second Sun into its owner's library seventh from the top and you gain 7 life."
  t = t.replace(/^if this spell was cast from your hand and you've cast another spell named (.+?) this game, you win the game\. otherwise, put \1 into its owner's library seventh from the top and you gain (\d+) life\.?$/i,
    'win with the second approach, else seventh from the top with $2 life');
  // Marvo: "Then you may cast a spell from your hand with mana value 8 or less without paying its mana cost."
  t = t.replace(/^then you may cast a spell from your hand/i, 'you may cast a spell from your hand');
  // Dazzling Sphinx, Chaos Wand: "that player (target opponent) exiles cards from the top of their library until they exile an instant or
  // sorcery card. You may cast that card without paying its mana cost. Then that player puts (put) the exiled cards that weren't cast this
  // way on the bottom of their (that) library in a random order."
  t = t.replace(/^(?:that player|target opponent) exiles cards from the top of their library until they exile an instant or sorcery card\. you may cast that card without paying its mana cost\. then (?:that player puts|put) the exiled cards that weren't cast this way on the bottom of (?:their|that) library in a random order\.?$/i,
    "the opponent exiles until an instant or sorcery card you cast for free, the rest on the bottom");
  // Ponder, Sensei's Divining Top, Soothsaying: "Look at the top three cards of your library, then put them back in any order." (arranged for
  // you); Ponder: "You may shuffle." (when they're all lands)
  t = t.replace(/^look at the top (\w+) cards of your library, then put them back in any order\.?$/i, 'arrange the top $1 cards of your library');
  t = t.replace(/(^|\.\s+)look at the top (\w+) cards of your library, then put them back in any order\. you may shuffle\./i, '$1arrange the top $2 cards of your library. shuffle your library if they\'re all lands.');
  // Extinction Event: "Choose odd or even. Exile each creature with mana value of the chosen quality." (the better one for you)
  t = t.replace(/^choose odd or even\. exile each creature with mana value of the chosen quality\.?$/i, 'exile each creature with odd or even mana value, the better for you');
  // Myriad Landscape: "Search your library for up to two basic land cards that share a land type, put them onto the battlefield tapped, then
  // shuffle."
  t = t.replace(/^search your library for up to (\w+) basic land cards that share a land type, put them onto the battlefield tapped, then shuffle\.?$/i, 'search for up to $1 basic lands of one type onto the battlefield tapped');
  // Profane Transfusion: "Two target players exchange life totals. You create an X/X colorless Horror artifact creature token, where X is the
  // difference between those players' life totals." (you and the opponent, when you have less life)
  t = t.replace(/^two target players exchange life totals\. you create an x\/x colorless (\w+) artifact creature token, where x is the difference between those players' life totals\.?$/i,
    'exchange life totals with the opponent when it helps, with an X/X $1 artifact creature token for the difference');
  // Leadership Vacuum: "Target player returns each commander they control from the battlefield to the command zone." (the opponent)
  t = t.replace(/^target player returns each commander they control from the battlefield to the command zone(?=\.|$)/i, "return the opponent's commanders to the command zone");
  // Aeon Engine: "Reverse the game's turn order." (two players: nothing changes)
  t = t.replace(/^reverse the game's turn order\.?$/i, 'nothing for other opponents');
  // Command Beacon: "Put your commander into your hand from the command zone."
  t = t.replace(/^put your commander into your hand from the command zone\.?$/i, 'put your commander into your hand from the command zone');
  // Continue?: "Choose up to four target creature cards in your graveyard that were put there from the battlefield this turn. Return them to the
  // battlefield."
  t = t.replace(/^choose up to (\w+) target creature cards in your graveyard that were put there from the battlefield this turn\. return them to the battlefield\.?$/i,
    'return up to $1 creature cards that died this turn from your graveyard to the battlefield');
  // Together Forever: "Choose target creature with a counter on it. When that creature dies this turn, return that card to its owner's hand."
  t = t.replace(/^choose target creature with a counter on it\. when that creature dies this turn, return that card to its owner's hand\.?$/i, 'your best creature with a counter on it goes back to your hand if it dies this turn');
  // Here Comes a New Hero!: "Create a token that's a copy of up to one target creature with mana value X or less."
  t = t.replace(/\bcreate a token that's a copy of up to one target /i, "create a token that's a copy of target ");
  // Irma, Part-Time Mutant: "Irma becomes a copy of up to one other target creature you control, except her name is Irma, Part-Time Mutant and
  // she has this ability."
  t = t.replace(/^(.+?) becomes a copy of up to one other target creature you control, except (?:her|his|its) name is (.+?) and (?:she|he|it) has this ability(\.|$)/i, 'become a copy of your best other creature, keeping this name and ability$3');
  // Endless Foot Assault: "for each opponent, create a 1/1 black Ninja creature token that's tapped and attacking that player"
  t = t.replace(/^for each opponent, (create .+?) that's tapped and attacking that player\.?$/i, "$1 that's tapped and attacking");
  // Shredder, Shadow Master: "for each other opponent, create a token that's a copy of Shredder …" (there's no other opponent here)
  t = t.replace(/^for each other opponent, .+$/i, 'nothing for other opponents');
  // Shellshock: "For each opponent, choose up to one target creature that player controls. Shellshock deals X damage to each of those
  // creatures. You create a Mutagen token for each creature dealt damage this way." (one opponent: one creature)
  t = t.replace(/^for each opponent, choose up to one target creature that player controls\. (.+?) deals (\w+) damage to each of those creatures\. you create an? (\w+) token for each creature dealt damage this way\.?$/i,
    '$1 deals $2 damage to target creature an opponent controls. create a $3 token');
  // Swift Demise: "Then destroy each creature you don't control that was dealt damage this turn."
  t = t.replace(/^then destroy each creature you don't control that was dealt damage this turn\.?$/i, "destroy each creature you don't control that was dealt damage this turn");
  // Everything Pizza: "Each of your opponents discards a card." (one opponent here)
  t = t.replace(/\beach of your opponents (discards|loses|sacrifices)\b/gi, 'each opponent $1');
  // Everything Pizza: "Target player gains 3 life and draws a card." (you)
  t = t.replace(/^target player gains (\w+) life and draws (a|\w+) cards?\.?$/i, (all, n, k) => `you gain ${n} life. draw ${/^a$/i.test(k) ? 'a card' : `${k} cards`}`);
  // Tempestra, Dame of Games: "Create a token that's a copy of another target creature you control, except it isn't legendary."
  t = t.replace(/^create a token that's a copy of another target creature you control, except it isn't legendary\b/i, "create a token that's a copy of target creature you control, except it isn't legendary");
  // Special Move (Dash Attack): "target attacking or blocking creature you control"; Devouring Light: "exile target attacking or blocking creature"
  // (blockers aren't marked on the cards: an attacker)
  t = t.replace(/\btarget attacking or blocking creature\b/i, 'target attacking creature');
  // Support N (Together Forever): "Put a +1/+1 counter on each of up to N other target creatures." (on an enchantment: "target creatures")
  t = t.replace(/^as an additional cost to cast this spell, pay x life\.\s+return each artifact and creature card with mana value x from your graveyard to the battlefield\.?$/i, 'unkept effect: nothing returns'); // Fix What's Broken (not applied)
  t = t.replace(/^support (\w+)\.\s+draw a card\.?$/i, 'put a +1/+1 counter on each of up to $1 target creatures. draw a card'); // Shoulder to Shoulder
  t = t.replace(/^target creature deals damage to itself equal to its power\.?$/i, "the opponent's strongest creature hurts itself"); // Repentance, Wrack with Madness, Justice Strike…
  t = t.replace(/^support (\w+)\.?$/i, 'put a +1/+1 counter on each of up to $1 target creatures');
  // Mole Module: "mill four cards. You may put a permanent card from among them onto the battlefield."
  t = t.replace(/^mill (\w+) cards\. you may put an? (\w+) card from among them onto the battlefield\.?$/i, 'mill $1 cards to put the best $2 card milled onto the battlefield');
  // Special Move (Foot Toss): "Target creature you control deals damage equal to its power to any other target. Then sacrifice it."
  t = t.replace(/^target creature you control deals damage equal to its power to any other target\. then sacrifice it\.?$/i, 'your best creature deals damage equal to its power to any target and is sacrificed');
  // Scriv, the Obligator: 'create a white Aura enchantment token named Contract attached to target creature an opponent controls. The token
  // has enchant creature and "Whenever enchanted creature attacks, it gets +2/+0 until end of turn if it's attacking one of your opponents.
  // Otherwise, its controller loses 2 life."' (with two players it's always "otherwise")
  t = t.replace(/^create a white aura enchantment token named contract attached to target creature an opponent controls\. the token has enchant creature and "whenever enchanted creature attacks, it gets \+2\/\+0 until end of turn if it's attacking one of your opponents\. otherwise, its controller loses (\d+) life\."\.?$/i,
    "put a contract on the opponent's best creature: its controller loses $1 life when it attacks");
  // Keen Duelist: "you and target opponent each reveal the top card of your library. You each lose life equal to the mana value of the card
  // revealed by the other player. You each put the card you revealed into your hand."
  t = t.replace(/^you and target opponent each reveal the top card of your library\. you each lose life equal to the mana value of the card revealed by the other player\. you each put the card you revealed into your hand\.?$/i,
    'you and the opponent each take your top card, losing life equal to the mana value of the other one');
  // Winds of Rath: "Destroy all creatures that aren't enchanted. They can't be regenerated."
  t = t.replace(/^destroy all creatures that aren't enchanted\. they can't be regenerated\.?$/i, 'destroy all creatures that aren\'t enchanted, without regeneration');
  // Animate Dead: 'if it's on the battlefield, it loses "enchant creature card in a graveyard" and gains "enchant creature put onto the
  // battlefield with this Aura." Return enchanted creature card to the battlefield under your control and attach this Aura to it. When this
  // Aura leaves the battlefield, that creature's controller sacrifices it.'
  t = t.replace(/^if it's on the battlefield, it loses "enchant creature card in a graveyard" and gains "enchant creature put onto the battlefield with this aura\."\s*return enchanted creature card to the battlefield under your control and attach this aura to it\.(?: when this aura leaves the battlefield, that creature's controller sacrifices it\.?)?$/i,
    'animate the best creature card in a graveyard');
  // Inkshield: "Prevent all combat damage that would be dealt to you this turn. For each 1 damage prevented this way, create a 2/1 white and
  // black Inkling creature token with flying."
  t = t.replace(/^prevent all combat damage that would be dealt to you this turn\. for each 1 damage prevented this way, create (.+?)\.?$/i, 'prevent combat damage to you this turn, for each 1 prevented: $1');
  // Martial Impetus (on your creature: syncAuras drops it on Opp's, which attacks you, not one of your opponents)
  t = t.replace(/^each other creature that's attacking one of your opponents gets ([+-]\d+\/[+-]\d+) until end of turn\.?$/i, 'other attacking creatures get $1 until end of turn');
  // Songbirds' Blessing: "reveal cards from the top of your library until you reveal an Aura card. You may put that card onto the battlefield.
  // If you don't, put it into your hand. Put the rest on the bottom of your library in a random order."
  t = t.replace(/^reveal cards from the top of your library until you reveal an aura card\. you may put that card onto the battlefield\. if you don't, put it into your hand\. put the rest on the bottom of your library in a random order\.?$/i,
    'dig for an aura to put, the rest on the bottom');
  // Armored Skyhunter: "look at the top six cards of your library. You may put an Aura or Equipment card from among them onto the battlefield. If
  // an Equipment is put onto the battlefield this way, you may attach it to a creature you control. Put the rest of those cards on the bottom of
  // your library in a random order."
  t = t.replace(/^look at the top (\w+) cards of your library\. you may put an aura or equipment card from among them onto the battlefield\. if an equipment is put onto the battlefield this way, you may attach it to a creature you control\. put the rest of those cards on the bottom of your library in a random order\.?$/i,
    'dig the top $1 for an aura or equipment to put, the rest on the bottom');
  // Herald of Amity: "exile the top eight cards of your library. You may cast an Aura spell from among them without paying its mana cost. Then
  // put the rest on the bottom of your library in a random order."
  t = t.replace(/^exile the top (\w+) cards of your library\. you may cast an aura spell from among them without paying its mana cost\. then put the rest on the bottom of your library in a random order\.?$/i,
    'dig the top $1 for an aura to cast, the rest on the bottom');
  // Shadrix Silverquill: "you may choose two. Each mode must target a different player." and its modes ("Target player creates a 2/1 …",
  // "Target player puts a +1/+1 counter on each creature they control.") read as yours.
  t = t.replace(/^(?:you may )?choose two\. each mode must target a different player\.?$/i, 'choose two modes, each for a different player');
  t = t.replace(/^target player creates (.+? tokens?(?: with [a-z, ]+)?)\.?$/i, 'create $1');
  t = t.replace(/^target player puts an? ([\w+/-]+) counter on each creature they control\.?$/i, 'put a $1 counter on each creature you control');
  // Channel (Yavimaya Bloomsage): "Until end of turn, any time you could activate a mana ability, you may pay 1 life. If you do, add {C}."
  t = t.replace(/^until end of turn, any time you could activate a mana ability, you may pay 1 life\. if you do, add \{c\}\.?$/i, 'pay life for {C} as needed this turn');
  // Animist's Awakening: "Spell mastery — If there are two or more instant and/or sorcery cards in your graveyard, untap those lands."
  t = t.replace(/(^|\.\s+)(?:spell mastery — )?if there are two or more instant and\/or sorcery cards in your graveyard, untap those lands\.?/i, '$1untap those lands with spell mastery.');
  // Animist's Awakening: "Reveal the top X cards of your library. Put all land cards from among them onto the battlefield tapped and the rest on
  // the bottom of your library in a random order." (X filled in)
  t = t.replace(/(?<=^|\.\s)reveal the top (\w+) cards of your library\. put all land cards from among them onto the battlefield tapped and the rest on the bottom of your library in a random order\.?(?=\s|$)/i,
    'the lands among the top $1 cards onto the battlefield tapped, the rest on the bottom.');
  // Open the Way: "Reveal cards from the top of your library until you reveal X land cards. Put those land cards onto the battlefield tapped and
  // the rest on the bottom of your library in a random order."
  t = t.replace(/(?<=^|\.\s)reveal cards from the top of your library until you reveal (\w+) land cards\. put those land cards onto the battlefield tapped and the rest on the bottom of your library in a random order\.?(?=\s|$)/i,
    'the first $1 lands from the top onto the battlefield tapped, the rest on the bottom.');
  // Oversimplify: "Exile all creatures. Each player creates a 0/0 green and blue Fractal creature token and puts a number of +1/+1 counters on it
  // equal to the total power of creatures they controlled that were exiled this way."
  t = t.replace(/^exile all creatures\. each player creates a 0\/0 green and blue fractal creature token and puts a number of \+1\/\+1 counters on it equal to the total power of creatures they controlled that were exiled this way\.?$/i,
    'oversimplify');
  // Zimone, All-Questioning: "if a land entered the battlefield under your control this turn and you control a prime number of lands, create Primo,
  // the Indivisible, a legendary 0/0 green and blue Fractal creature token, then put that many +1/+1 counters on it."
  t = t.replace(/^if a land entered the battlefield under your control this turn and you control a prime number of lands, create primo, the indivisible, a legendary 0\/0 green and blue fractal creature token, then put that many \+1\/\+1 counters on it\.?$/i,
    'create primo when a land entered this turn and your lands are a prime number');
  // Lifeblood Hydra: "you gain life and draw cards equal to its power" (the number filled in as it dies)
  t = t.replace(/^you gain life and draw cards equal to (\d+)\.?$/i, 'life gained, cards drawn: $1');
  // Hydroid Krasis: "you gain half X life and draw half X cards. Round down each time." (X: the spell's)
  t = t.replace(/^you gain half (x|\d+) life and draw half \1 cards\. round down each time\.?$/i, 'life gained, cards drawn: half of $1, rounded down');
  // Commander's Insight: "Target player draws X cards plus an additional card for each time they've cast a commander from the command zone this game."
  t = t.replace(/^target player draws (x|\d+) cards plus an additional card for each time they've cast a commander from the command zone this game\.?$/i, "you draw $1 cards plus one for each time you've cast your commander");
  // Lazotep Quarry: "Exile target creature card with mana value X from your graveyard. Create a token that's a copy of it, except it's a 4/4 black Zombie."
  t = t.replace(/^exile target creature card with mana value (\d+) from your graveyard\. create a token that's a copy of it, except it's a 4\/4 black zombie(?:\. activate only as a sorcery)?\.?$/i, 'zombify a creature card with mana value $1 from your graveyard');
  // Ghalta and Mavren: "Create a tapped and attacking X/X green Dinosaur creature token with trample, where X is …" (TOKEN_TEXT's word order)
  t = t.replace(/^create a tapped and attacking (x\/x [a-z ]+? creature token(?: with [a-z, ]+?)?), where x is (.+?)\.?$/i, "create a $1 that's tapped and attacking, where x is $2");
  // Invincible Hymn: "Count the number of cards in your library. Your life total becomes that number."
  t = t.replace(/^count the number of cards in your library\. your life total becomes that number\.?$/i, 'your life total becomes the number of cards in your library');
  // Healing Technique: "You gain life equal to that card's mana value." (the card returned)
  // Finale of Devastation: "Search your library and/or graveyard for a creature card with mana value X or less and put it onto the battlefield.
  // If you search your library this way, shuffle. If X is 10 or more, creatures you control get +X/+X and gain haste until end of turn."
  t = t.replace(/^search your library and\/or graveyard for a creature card with mana value (\w+) or less and put it onto the battlefield\. if you search your library this way, shuffle\. if (?:x|\d+) is (\d+) or more, creatures you control get \+(?:x|\d+)\/\+(?:x|\d+) and gain haste until end of turn\.?$/i,
    'put the best creature card with mana value $1 or less from your library or graveyard onto the battlefield, pumping your team at $2 or more');
  // Resplendent Angel: "Until end of turn, this creature gets +2/+2 and gains lifelink."
  t = t.replace(/^until end of turn, ((?:this creature|it) gets [+-]\d+\/[+-]\d+(?: and gains [a-z ,]+)?)\.?$/i, '$1 until end of turn');
  // Haunting Voyage: "Choose a creature type. Return up to two creature cards of that type from your graveyard to the battlefield. If this spell
  // was foretold, return all creature cards of that type from your graveyard to the battlefield instead."
  t = t.replace(/^choose a creature type\. return up to (\w+) creature cards of that type from your graveyard to the battlefield\. if this spell was foretold, return all creature cards of that type from your graveyard to the battlefield instead\.?$/i,
    'return up to $1 creature cards of your graveyard\'s most common creature type to the battlefield, all of them if foretold');
  // Cavalier of Thorns: "reveal the top five cards of your library. Put a land card from among them onto the battlefield and the rest into your graveyard."
  t = t.replace(/^reveal the top (\w+) cards of your library\. put a land card from among them onto the battlefield and the rest into your graveyard\.?$/i,
    'from the top $1 cards, a land onto the battlefield and the rest into your graveyard');
  // Descendants' Fury: "you may sacrifice one of them. If you do, reveal cards from the top of your library until you reveal a creature card that
  // shares a creature type with the sacrificed creature. Put that card onto the battlefield and the rest on the bottom of your library in a random order."
  t = t.replace(/^(?:you may )?sacrifice one of them(?:\. if you do,| to do ")\s*reveal cards from the top of your library until you reveal a creature card that shares a creature type with the sacrificed creature\. put that card onto the battlefield and the rest on the bottom of your library in a random order\.?"?$/i,
    'sacrifice one of the creatures that hit for a creature card from the top of your library sharing one of its types');
  // Omnath, Locus of the Roil: "it deals damage to any target equal to the number of Elementals you control" (counted now)
  t = t.replace(/^(it|.+?) deals damage to (any target|target .+?) equal to the number of (.+? you control)\.?$/i, (all, who, to, what) => `${who} deals ${g ? countOf(g, what, null, null) || 0 : 1} damage to ${to}`);
  // Distant Melody: "Choose a creature type. Draw a card for each permanent you control of that type." (your most common type)
  t = t.replace(/^choose a creature type\. draw a card for each permanent you control of that type\.?$/i, 'draw a card for each permanent you control of your most common creature type');
  // Cream of the Crop: "look at the top X cards of your library, where X is that creature's power. If you do, put one of those cards on top of
  // your library and the rest on the bottom of your library in any order."
  t = t.replace(/^look at the top x cards of your library, where x is that creature's power\. if you do, put one of those cards on top of your library and the rest on the bottom of your library in any order\.?$/i,
    "keep one of the top cards, as many as that creature's power, on top with the rest on the bottom");
  // Incandescent Soulstoke: "You may put an Elemental creature card from your hand onto the battlefield. That creature gains haste until end of turn.
  // Sacrifice it at the beginning of the next end step."
  t = t.replace(/^you may put an? (\w+) creature card from your hand onto the battlefield\. that creature gains haste until end of turn\. sacrifice it at the beginning of the next end step\.?$/i,
    'put a $1 creature card from your hand onto the battlefield with haste, sacrificed at the next end step');
  // Slithermuse: "choose an opponent. If that player has more cards in hand than you, draw cards equal to the difference."
  t = t.replace(/^choose an opponent\. if that player has more cards in hand than you, draw cards equal to the difference\.?$/i, 'draw cards equal to how many more cards in hand an opponent has than you');
  // Risen Reef: "look at the top card of your library. If it's a land card, you may put it onto the battlefield tapped. If you don't put the card
  // onto the battlefield, put it into your hand."
  t = t.replace(/^look at the top card of your library\. if it's a land card, you may put it onto the battlefield tapped\. if you don't put the card onto the battlefield, put it into your hand\.?$/i,
    "the top card of your library onto the battlefield tapped if it's a land, else into your hand");
  // Greenwarden of Murasa, Cavalier of Thorns (dying): "you may exile it. If you do, return target card from your graveyard to your hand."
  t = t.replace(/^(?:you may )?exile it\. if you do, ((?:return|put) (?:another )?target card from your graveyard (?:to your hand|on top of your library))\.?$/i, 'exile this card from your graveyard to do "$1"');
  // Claim Jumper: "if an opponent controls more lands than you, you may search your library for a Plains card and put it onto the battlefield
  // tapped. Then if an opponent controls more lands than you, repeat this process once. If you search your library this way, shuffle."
  t = t.replace(/^if an opponent controls more lands than you, you may search your library for an? (\w+) card and put it onto the battlefield tapped\. then if an opponent controls more lands than you, repeat this process once\. if you search your library this way, shuffle\.?$/i,
    'while an opponent controls more lands than you, twice at most, put a $1 card from your library onto the battlefield tapped');
  // Fateful Tempest: "Starting with you, each player votes for past or present. You mill a card for each past vote. Fateful Tempest deals damage
  // to each opponent equal to the total mana value of cards milled this way. Exile the top card of your library for each present vote. Until the
  // end of your next turn, you may play the exiled cards."
  t = t.replace(/^starting with you, each player votes for past or present\. you mill a card for each past vote(?:\.|, then) .+? deals damage to each opponent equal to the total mana value of cards milled this way\. exile the top card of your library for each present vote\. until the end of your next turn, you may play the exiled cards\.?$/i,
    'each player votes past or present: a card milled for each past vote and that much damage to each opponent, a card exiled to play for each present vote');
  // Wheel of Fortune: "Each player discards their hand, then draws seven cards."
  t = t.replace(/^each player discards their hand, then draws (\w+) cards\.?$/i, 'each player wheels into $1 cards');
  // Riveteers Overlook: "sacrifice it. When you do, search your library …" (a reflexive trigger: it just happens after).
  t = t.replace(/^(sacrifice (?:it|this \w+))\. when you do, /i, '$1. ');
  // Aberrant Return: "Put one, two, or three target creature cards from graveyards onto the battlefield under your control. Each of them
  // enters with an additional -1/-1 counter on it." (cardMoveSpec's counters)
  t = t.replace(/^(put .+? cards from .+? onto the battlefield under your control)\. each of them enters with an additional ([\w+/-]+) counter on it\.?$/i, '$1 with a $2 counter on them');
  // Broadside Bombardiers: "deals damage equal to 2 plus the sacrificed permanent's mana value to any target" (g.lastSacMv: app.js's cost)
  t = t.replace(/\bdeals damage equal to (\d+) plus the sacrificed permanent's mana value to\b/i, (all, n) => `deals ${Number(n) + ((g && g.lastSacMv) || 0)} damage to`);
  t = t.replace(/^that player exiles the top card of their library\. if it's a nonland card, you may cast it without paying its mana cost\.?$/i, "cast the top card of that player's library for free if it's a nonland card");
  // Grenzo: "Exile the top card of that player's library. Until end of turn, you may cast that card and you may spend mana as though it
  // were mana of any color to cast that spell."
  t = t.replace(/^exile the top card of that player's library\. until end of turn, you may cast that card and you may spend mana as though it were mana of any color to cast that spell\.?$/i,
    "exile the top card of that player's library to cast this turn, with any mana");
  // Harnfel, Horn of Bounty; Jeska's Will: "Exile the top two cards of your library. You may play those cards (them) this turn."
  t = t.replace(/^exile the top (\w+) cards of your library\. you may play (?:those cards|them) this turn\.?$/i, 'exile the top $1 cards of your library to play this turn');
  // Food Chain: "Add X mana of any one color, where X is 1 plus the exiled creature's mana value. Spend this mana only to cast creature spells."
  // (it's added like any mana; spending it only on creature spells is up to you)
  t = t.replace(/^add x mana of any one colou?r, where x is 1 plus the exiled creature's mana value\. spend this mana only to cast creature spells\.?$/i,
    "add mana of any one color equal to 1 plus the exiled creature's mana value");
  // Etali, Primal Conqueror: "each player exiles cards from the top of their library until they exile a nonland card. You may cast any number of
  // spells from among the nonland cards exiled this way without paying their mana costs."
  t = t.replace(/^each player exiles cards from the top of their library until they exile a nonland card\. you may cast any number of spells from among the nonland cards exiled this way without paying their mana costs\.?$/i,
    'each player exiles from the top to a nonland card, any of them cast for free');
  // Eldritch Evolution: "Search your library for a creature card with mana value X or less, where X is 2 plus the sacrificed creature's mana value.
  // Put that card onto the battlefield, then shuffle. Exile Eldritch Evolution."
  t = t.replace(/(^|\.\s+)search your library for a creature card with mana value x or less, where x is (\d+) plus the sacrificed creature's mana value\. put that card onto the battlefield, then shuffle\. exile [^.]+?\.?$/i,
    "$1search your library for a creature card with mana value up to $2 more than the sacrificed creature's onto the battlefield and this spell exiled");
  // Pyroblast: "Counter target spell if it's blue." / "Destroy target permanent if it's blue." (read as Red Elemental Blast's modes)
  t = t.replace(/^counter target spell if it's (white|blue|black|red|green)\.?$/i, 'counter target $1 spell').replace(/^destroy target permanent if it's (white|blue|black|red|green)\.?$/i, 'destroy target $1 permanent');
  // Sylvan Library: "you may draw two additional cards. If you do, choose two cards in your hand drawn this turn. For each of those cards, pay 4
  // life or put the card on top of your library." (any two cards from your hand)
  t = t.replace(/^(?:you may )?draw two additional cards\. if you do, choose two cards in your hand drawn this turn\. for each of those cards, pay (\d+) life or put the card on top of your library\.?$/i,
    'draw two cards with two cards from your hand back on top unless you pay $1 life for each');
  // Worldly Tutor: "… reveal it, then shuffle and put the card on top." (read like Enlightened Tutor's "that card")
  t = t.replace(/(reveal it, then shuffle and put) the card on top\b/i, '$1 that card on top');
  // Ragavan: "create a Treasure token and exile the top card of that player's library. Until end of turn, you may cast that card."
  t = t.replace(/^create a treasure token and exile the top card of that player's library\. until end of turn, you may cast that card\.?$/i,
    "create a treasure token. exile the top card of that player's library to cast this turn");
  // Glimpse the Impossible: "Exile the top three cards of your library. You may play those cards this turn. At the beginning of the next end
  // step, if any of those cards remain exiled, put them into your graveyard, then create a 0/1 colorless Eldrazi Spawn creature token for each
  // card put into your graveyard this way. Those tokens have "Sacrifice this token: Add {C}.""
  t = t.replace(/^exile the top (\w+) cards of your library\. you may play those cards this turn\. at the beginning of the next end step, if any of those cards remain exiled, put them into your graveyard, then create a 0\/1 colorless eldrazi spawn creature token for each card put into your graveyard this way\. those tokens have "sacrifice this token: add \{c\}\."\.?$/i,
    'exile the top $1 cards of your library to play this turn, the rest becoming Eldrazi Spawn at the next end step');
  // Goblin Dark-Dwellers: "you may cast target instant or sorcery card with mana value 3 or less from your graveyard without paying its mana
  // cost. If that spell would be put into your graveyard, exile it instead."
  // Impulsivity: "cast target instant or sorcery card from a graveyard without paying its mana cost. If that spell would be put into a
  // graveyard, exile it instead." (either graveyard, any mana value)
  t = t.replace(/^(?:you may )?cast target instant or sorcery card (?:with mana value (\d+) or less )?from (your|a) graveyard without paying its mana cost\. if that spell would be put into (?:your|a) graveyard, exile it instead\.?$/i,
    (all, mv, whose) => `cast an instant or sorcery card with mana value ${mv || 99} or less from ${whose} graveyard for free, exiled after`);
  // Gempalm Incinerator, Boggart Shenanigans: "you may have it deal X damage to target creature" (they always do).
  t = t.replace(/(^|\.\s+)(?:you may )?have (it|this \w+) deal (\w+) damage to /i, '$1$2 deals $3 damage to ');
  // Plumb the Forbidden, Immoral Bargain: sacrificing creatures as a spell's extra cost (done as it resolves; you pick).
  t = t.replace(/^as an additional cost to cast this spell, you may sacrifice one or more creatures\. when you do, copy this spell for each creature sacrificed this way\. you draw a card and lose 1 life\.?$/i,
    'sacrifice any number of creatures, and for each one and once more draw a card and lose 1 life');
  t = t.replace(/^as an additional cost to cast this spell, sacrifice x creatures\. destroy x target nonland permanents\.?$/i, 'sacrifice any number of creatures to destroy that many target nonland permanents');
  // Blossoming Bogbeast: "creatures you control gain trample and get +X/+X until end of turn" (read as "get … and gain …").
  t = t.replace(/\b(?:then )?(creatures you control) gain (\w+) and get ([+-]\w+\/[+-]\w+) until end of turn\b/i, '$1 get $3 and gain $2 until end of turn');
  // Extract Power: "Look at the top card of each player's library, then exile those cards face down. You may play them without paying
  // their mana costs for as long as they remain exiled."
  t = t.replace(/^look at the top card of each player's library, then exile those cards face down\. you may play them without paying their mana costs for as long as they remain exiled\.?$/i,
    "exile the top card of each player's library to play for free while it stays exiled");
  // Helmut Zemo: "you may cast target instant or sorcery card with mana value less than or equal to his power from your graveyard. If that
  // spell would be put into your graveyard, exile it instead. If you cast a spell this way, put a +1/+1 counter on Helmut Zemo."
  t = t.replace(/^(?:you may )?cast target instant or sorcery card with mana value less than or equal to (?:his|her|its) power from your graveyard\. if that spell would be put into your graveyard, exile it instead\. if you cast a spell this way, put an? ([\w+/-]+) counter on .+?\.?$/i,
    'cast an instant or sorcery card from your graveyard with mana value up to its power, exiled after, for a $1 counter on it');
  // Lady Loki: "exile it, then exile cards from the top of your library until you exile a nonland card. Lady Loki deals damage to each opponent
  // equal to the difference between that spell's mana value and that nonland card's mana value. You may cast that card without paying its mana cost."
  t = t.replace(/^exile it, then exile cards from the top of your library until you exile a nonland card\. .+? deals damage to each opponent equal to the difference between that spell's mana value and that nonland card's mana value\. you may cast that card without paying its mana cost\.?$/i,
    "exile that spell for the next nonland card of your library: the difference in mana value to each opponent, and that card cast for free");
  // Toxic Deluge: "As an additional cost to cast this spell, pay X life. All creatures get -X/-X until end of turn." (X picked as it resolves)
  t = t.replace(/^as an additional cost to cast this spell, pay x life\. all creatures get -x\/-x until end of turn\.?$/i, 'pay any amount of life to give all creatures minus that much until end of turn');
  // Fire Covenant: "As an additional cost to cast this spell, pay X life. Fire Covenant deals X damage divided as you choose among any number of target creatures."
  t = t.replace(/^as an additional cost to cast this spell, pay x life\. .+? deals x damage divided as you choose among any number of target creatures\.?$/i, 'pay any amount of life to deal that much damage divided among target creatures');
  // Hoarder's Greed: "You lose 2 life and draw two cards, then clash with an opponent. If you win, repeat this process."
  t = t.replace(/^you lose (\w+) life and draw (\w+) cards, then clash with an opponent\. if you win, repeat this process\.?$/i, 'lose $1 life to draw $2 cards, again while you win a clash');
  // Burning Curiosity: "As an additional cost to cast this spell, you may blight 1. Exile the top two cards of your library. If this spell's
  // additional cost was paid, exile the top three cards instead. Until the end of your next turn, you may play those cards."
  t = t.replace(/^as an additional cost to cast this spell, you may blight (\w+)\. exile the top (\w+) cards of your library\. if this spell's additional cost was paid, exile the top (\w+) cards instead\. until the end of your next turn, you may play those cards\.?$/i,
    'you may blight $1 to exile the top $3 cards instead of $2, playable until the end of your next turn');
  // Eventide's Shadow: "Remove any number of counters from among permanents on the battlefield. You draw cards and lose life equal to the number of counters removed this way."
  t = t.replace(/^remove any number of counters from among permanents on the battlefield\. you draw cards and lose life equal to the number of counters removed this way\.?$/i,
    'remove counters from permanents to draw that many cards, losing that much life');
  // Incremental Blight: "Put a -1/-1 counter on target creature, two -1/-1 counters on another target creature, and three -1/-1 counters on a
  // third target creature." (three targeted parts; each picks its own)
  t = t.replace(/^put an? ([\w+/-]+) counter on target creature, two \1 counters on another target creature, and three \1 counters on a third target creature\.?$/i,
    'put a $1 counter on target creature. put two $1 counters on target creature. put three $1 counters on target creature');
  // Loki, the Deceiver: "create a tapped and attacking token that's a copy of another target Villain you control, except it isn't legendary and
  // it's an Illusion in addition to its other types. Sacrifice that token at the beginning of the next end step."
  t = t.replace(/^create a tapped and attacking token that's a copy of another target (\w+) you control, except it isn't legendary and it's an? (\w+) in addition to its other types\. sacrifice that token at the beginning of the next end step\.?$/i,
    'copy another $1 you control as a tapped and attacking $2 token until the next end step');
  // Living Laser: "for each card you've discarded this turn, create a token that's a copy of Living Laser, except the token isn't legendary.
  // The tokens enter tapped and attacking. Exile the tokens at the beginning of the next end step."
  t = t.replace(/^for each card you've discarded this turn, create a token that's a copy of .+?, except the token isn't legendary\. the tokens enter tapped and attacking\. exile the tokens at the beginning of the next end step\.?$/i,
    'copy this creature as a tapped and attacking token for each card you discarded this turn until the next end step');
  // Kang Dynasty: "For each opponent, tap up to one target creature that player controls. Goad those creatures. Until your next turn,
  // whenever any of those creatures deals combat damage to a player, draw a card."
  t = t.replace(/^for each opponent, tap up to one target creature that player controls\. goad those creatures\. until your next turn, whenever any of those creatures deals combat damage to a player, draw a card\.?$/i,
    "tap and goad an opponent's best creature, drawing a card whenever it deals combat damage to a player until your next turn");
  // Age of Ultron: "Artifact creatures you control gain deathtouch until end of turn. Put a +1/+1 counter on each of them."
  t = t.replace(/\b((\w+) creatures you control gain [^.]+? until end of turn)\. put an? ([\w+/-]+) counter on each of them\b/i, '$1. put a $3 counter on each $2 creature you control');
  // Damocles Base: "… or they lose 2 life and you draw two cards." (one choice: kept together)
  t = t.replace(/\bthat player faces a villainous choice — they sacrifice (.+?) of their choice, or they lose (\w+) life and you draw (\w+) cards?\b/i, 'that player faces a villainous choice: they sacrifice $1 of their choice, or they lose $2 life while you draw $3 cards');
  // Titan of Littjara: "you may draw a card for each other creature you control that shares a creature type with it. If you do, discard a card."
  t = t.replace(/^(?:you may )?draw a card for each other creature you control that shares a creature type with it\. if you do, discard a card\.?$/i, 'draw a card per other creature you control sharing a creature type with it and afterwards discard one card');
  // Typhoid Mary: "choose one at random. If you discarded a card this turn, you choose one instead."
  t = t.replace(/^choose one at random\. if you discarded a card this turn, you choose one instead\.?$/i, 'choose one at random unless you discarded a card this turn');
  // Superior Foes of Spider-Man: "you may exile the top card of your library. If you do, you may play that card until you exile another card with this creature."
  t = t.replace(/^(?:you may )?exile the top card of your library\. if you do, you may play that card until you exile another card with this creature\.?$/i, 'exile the top card of your library to play until another card is exiled with this creature');
  // Klaw: "look at the top card of that player's library, then exile it face down. You may play it for as long as it remains exiled.
  // Mana of any type can be spent to cast a spell this way."
  t = t.replace(/^look at the top card of that player's library, then exile it face down\. you may play it for as long as it remains exiled\. mana of any type can be spent to cast a spell this way\.?$/i, "exile the top card of that player's library to play for as long as it remains exiled, with any mana");
  // Kang Prime: "exile cards from the top of your library until you exile a nonland card. Put two time counters on that card."
  t = t.replace(/\bexile cards from the top of your library until you exile a nonland card\. put (\w+) time counters on that card\b/i, 'exile cards from the top of your library until you exile a nonland card; it gets $1 time counters');
  // Doctor Doom: "target Villain you control gains menace until end of turn. It connives." (it: the target)
  t = t.replace(/(\btarget [^.]+? gains [^.]+? until end of turn)\. it connives\b/i, '$1. that creature connives');
  // Glorious Purpose: "exile the top four cards of your library. You may cast any number of spells from among them without paying their mana costs. Put the rest into your hand."
  t = t.replace(/\bexile the top (\w+) cards of your library\. you may cast any number of spells from among them without paying their mana costs\. put the rest into your hand\b/i, 'cast every spell among the top $1 cards of your library for free, the rest into your hand');
  // Negative Zone Portal: "flip a coin. If you lose the flip, …" stays one effect.
  t = t.replace(/\bflip a coin\. if you lose the flip, /i, 'flip a coin; if you lose the flip, ');
  // Genesis Ultimatum: "Look at the top five cards of your library. Put any number of permanent cards from among them onto the battlefield and the rest into your hand."
  t = t.replace(/^look at the top (\w+) cards of your library\. put any number of (\w+) cards from among them onto the battlefield and the rest into your hand/i, 'from the top $1 cards of your library, put the $2 cards onto the battlefield and the rest into your hand');
  // Expressive Iteration: "Look at the top three cards of your library. Put one of them into your hand, put one of them on the bottom of
  // your library, and exile one of them. You may play the exiled card this turn."
  t = t.replace(/^look at the top three cards of your library\. put one of them into your hand, put one of them on the bottom of your library, and exile one of them\. you may play the exiled card this turn\.?$/i, 'sort the top three cards of your library: one into your hand, one on the bottom, one exiled to play this turn');
  // Tragic Arrogance: "For each player, you choose from among the permanents that player controls an artifact, a creature, an enchantment,
  // and a planeswalker. Then each player sacrifices all other nonland permanents they control."
  t = t.replace(/^for each player, you choose from among the permanents that player controls an artifact, a creature, an enchantment, and a planeswalker\. then each player sacrifices all other nonland permanents they control\.?$/i, 'each player keeps one artifact, creature, enchantment and planeswalker you choose and sacrifices the other nonland permanents');
  // Promise of Loyalty: "Each player puts a vow counter on a creature they control and sacrifices the rest. Each of those creatures can't
  // attack you or planeswalkers you control for as long as it has a vow counter on it."
  t = t.replace(/^each player puts a vow counter on a creature they control and sacrifices the rest\. each of those creatures can't attack you or planeswalkers you control for as long as it has a vow counter on it\.?$/i, 'each player keeps one creature with a vow counter and sacrifices the rest');
  // Invisible Woman: "target creature gets +1/+0 until end of turn for each creature you control and can't be blocked this turn" (counted here; 1 with no table).
  // Kang Dynasty: "… for each card in your hand and can't be blocked this turn".
  t = t.replace(/\bgets ([+-])(\d+)\/([+-])(\d+) until end of turn for each (.+?) and can't be blocked this turn\b/i, (all, a, p, b, q, what) => {
    const n = g ? countOf(g, what, null, null) || 0 : 1;
    return `gets ${a}${Number(p) * n}/${b}${Number(q) * n} until end of turn and can't be blocked this turn`;
  });
  // Hull Breach: "Destroy target artifact and target enchantment." (two targets)
  t = t.replace(/^destroy target (\w+) and target (\w+)\.?$/i, 'destroy target $1. destroy target $2');
  // Ultimate Nullification: "Exile all creatures and graveyards."
  t = t.replace(/\bexile all creatures and graveyards\b/i, 'exile all creatures. exile all graveyards');
  // N'Yami-Class Mother Ship: "look at the top card of your library. If it's a permanent card, you may put it onto the
  // battlefield. If you don't put it onto the battlefield, put it into your hand." (always onto the battlefield when it can)
  t = t.replace(/^look at the top card of your library\. if it's an? (\w+) card, you may put it onto the battlefield\. if you don't put it onto the battlefield, put it into your hand\.?$/i,
    "reveal the top card of your library. If it's a $1 card, put it onto the battlefield. Otherwise, put that card into your hand");
  // Conduit of Worlds: "Choose target nonland permanent card in your graveyard. If you haven't cast a spell this turn, you may
  // cast that card. If you do, you can't cast additional spells this turn."
  t = t.replace(/^choose target (nonland permanent) card in your graveyard\. if you haven't cast a spell this turn, you may cast that card\. if you do, you can't cast additional spells this turn(\. activate only as a sorcery)?\.?$/i,
    'let a $1 card in your graveyard be cast this turn$2');
  // Heart-Shaped Herb: "You may sacrifice a creature. If you do, return that card to the battlefield under its owner's control
  // with three +1/+1 counters on it and you become the monarch."
  t = t.replace(/^(?:you may )?sacrifice an? creature\. if you do, return that card to the battlefield under its owner's control with (\w+) ([\w+/-]+) counters on it and you become the monarch\.?$/i,
    'sacrifice a creature and return it with $1 $2 counters and become the monarch');
  // Wakanda Forever!: "Reveal the top six cards of your library. You may put a permanent card from among them onto the battlefield
  // with an indestructible counter on it. You may put a permanent card from among them into your hand. Put the rest into your graveyard."
  t = t.replace(/^reveal the top (\w+) cards of your library\. you may put an? (\w+) card from among them onto the battlefield with an? (\w+) counter on it\. you may put an? (\w+) card from among them into your hand\. put the rest into your graveyard\.?$/i,
    'dig the top $1 cards: a $2 card onto the battlefield with a $3 counter, a $4 card into your hand, the rest into your graveyard');
  // Storm, Queen of Wakanda: "until end of turn, another target attacking creature gains flying and gets +X/+0, where X is Storm's power."
  t = t.replace(/^until end of turn, ((?:another )?target .+?) gains (.+?) and gets ([+-]\w+\/[+-]\w+)(, where x is .+?)?\.?$/i, '$1 gets $3 and gains $2 until end of turn$4');
  // Heroic Return, Winter Soldier: "If a Hero enters this way, it enters with two additional +1/+1 counters on it." (as Defy Death's "If it's an Angel, …")
  t = t.replace(/\bif an? (\w+) enters this way, it enters with (an|a|one|two|three|\d+) additional ([\w+/-]+) counters? on it\b/gi,
    (all, type, n, kind) => `If it's a ${type}, put ${/^an?$/i.test(n) ? 'a' : n} ${kind} counter${/^(an?|one|1)$/i.test(n) ? '' : 's'} on it`);
  t = t.replace(/^(have target (?:player|opponent) lose \w+ life)\. if you do, /i, '$1. ');
  const r = /^(?:you may )?reveal x (white|blue|black|red|green) cards in your hand\. if you do, (.+?) gets -x\/-x until end of turn\.?$/i.exec(t);
  if (r) {
    const color = PRO_COLORS[r[1].toLowerCase()];
    const x = g ? g.zones.hand.filter(iid => colorsOf(g.cards[iid].bot || { manaCost: g.cards[iid].cost || '' }).includes(color)).length : 1;
    t = x ? `${r[2]} gets -${x}/-${x} until end of turn` : '';
  }
  t = t.replace(/\.\s+then you may sacrifice another (.+?)\. if you do, you may play the exiled card this turn, and mana of any type can be spent to cast it\.?$/i, '. You may sacrifice another $1 to play the exiled card this turn');
  // Herald's Horn: "look at the top card of your library. If it's a creature card of the chosen type,
  // you may reveal it and put it into your hand." (always taken when it fits)
  t = t.replace(/^look at the top card of your library\. if it's an? (.+?) card( of the chosen type)?, you may reveal it and put it into your hand\.?$/i, 'take the top card of your library if it\'s a $1 card$2');
  // Karumonix: "look at the top five cards of your library. You may reveal any number of Rat cards
  // from among them and put the revealed cards into your hand. Put the rest on the bottom …"
  t = t.replace(/^look at the top (\w+) cards of your library\. you may reveal (any number of|an?|up to \w+) (.+?) cards? from among them and put (?:the revealed cards|it|them|that card) into your hand\. put the rest on the bottom of your library in (?:a random|any) order\.?$/i, 'dig $1 for $2 $3 cards');
  // Lord Skitter's Butcher: "You may sacrifice another creature. If you do, scry 2, then draw a card."
  // (the rest is quoted so it stays one part, see ctx.sacThen)
  t = t.replace(/^(?:you may )?sacrifice another (\w+(?: \w+)?)\. if you do, (.+?)\.?$/i, (all, what, rest) => `sacrifice another ${what} to do "${rest}"`);
  // Niv-Mizzet, Ghost Counsel: "you may pay 3 life. If you do, draw 3 cards."; Spit Flame: "you may
  // pay {R}. If you do, return this card from your graveyard to your hand." You're asked; Opp pays when it can.
  // Speed, Young Avenger: "you may pay {1}. When you do, target creature …" (a reflexive trigger, the same here).
  t = t.replace(/^(?:you may )?pay (\w+ life|(?:\{[^}]+\})+)\. (?:if|when) you do, (.+?)\.?$/i, (all, cost, rest) => `you may pay ${cost} to do "${rest}"`);
  // Krosan Verge: "Search your library for a Forest card and a Plains card, put them onto the battlefield tapped" (one search each).
  t = t.replace(/^search your library for an? (\w+) card and an? (\w+) card, put them onto the battlefield( tapped)?/i, (all, a, b, tp) => `search your library for a ${a} card, put it onto the battlefield${tp || ''}. search your library for a ${b} card, put it onto the battlefield${tp || ''}`);
  // Druid of Purification: in a game of two, it's you destroying one of theirs.
  t = t.replace(/^starting with you, each player may choose an artifact or enchantment you don't control\. destroy each permanent chosen this way\.?$/i, 'destroy up to one target artifact or enchantment you don\'t control');
  // Path to the World Tree: "You create a 2/2 green Bear creature token."
  t = t.replace(/(^|\.\s+)you create /gi, '$1create ');
  // Hazoret's Monument, Bitter Reunion: "you may discard a card. If you do, draw a card (two cards)."
  t = t.replace(/(^|\.\s+)(?:you may )?discard a card\. if you do, draw (\w+) cards?(?=\.|,|$)/i, '$1discard up to one card to draw $2 cards'); // Witch's Mark: more after it; Quintorius: ", then mill a card"
  // Undead Butler: "you may exile it. When you do, return target creature card …" (always worth it).
  t = t.replace(/^(?:you may )?exile it\. when you do, (.+)$/i, 'exile it. $1');
  // Sarkhan, Dragon Ascendant: "you may behold a Dragon. If you do, create a Treasure token."
  t = t.replace(/^(?:you may )?behold an? (\w+)\. if you do, (.+)$/i, 'if you control or have in hand a $1, $2');
  // Drakuseth: "deals 4 damage to any target and 3 damage to each of up to two other targets" (one target at a time).
  t = t.replace(/^(.+?) deals (\d+) damage to any target and (\d+) damage to each of up to two other targets\.?$/i, '$1 deals $2 damage to any target. $1 deals $3 damage to any target. $1 deals $3 damage to any target');
  // Overwhelming Stampede: "Until end of turn, creatures you control gain trample and get +X/+X, where X is …"
  t = t.replace(/^until end of turn, (.+?) you control gain (.+?) and get ([+-]\w+\/[+-]\w+)(, where x is .+?)?\.?$/i, '$1 you control get $3 and gain $2 until end of turn$4');
  // Myr Battlesphere: "you may tap X untapped Myr you control. If you do, …" (all the ones not attacking).
  t = t.replace(/^(?:you may )?tap x untapped (\w+) you control\. if you do, this creature gets \+x\/\+0 until end of turn and deals x damage to the player or planeswalker it's attacking\.?$/i, 'tap x untapped $1 you control for this creature\'s attack');
  // Thickest in the Thicket: "draw two cards if you control the creature with the greatest power …"
  t = t.replace(/^draw (\w+) cards? if (you control the creature with the greatest power or tied for the greatest power)\.?$/i, 'if $2, draw $1 cards');
  // The Fantasticar: "you may sacrifice The Fantasticar. If you do, create four 4/4 … tokens …" (itself; always worth it)
  t = t.replace(/^(?:you may )?sacrifice (?!another )([^.]+?)\. if you do, (.+?)\.?$/i, (all, what, rest) => `you may sacrifice ${what} to do "${rest}"`);
  // Lockjaw: "put a +1/+1 counter on Lockjaw. When you do, …" (a reflexive trigger: it just happens after). After the "you may pay" ones above.
  t = t.replace(/(\bcounters? on [^.]+)\.\s+when you do, /i, '$1. ');
  // Blue cards, batch 19: digital-only pieces left over (conjure, perpetual changes, spellbooks, drafting, boons, specialize,
  // sideboard wishes, sleeves) do nothing here; "seek" is its own row (a random matching card from your library)
  if (!/^seek /i.test(t) && /\bfrom [^.]*spellbook\b|\b(?:conjure|conjures|perpetually|draft|boon|specializes?|unspecializes?|sideboard|sleeve|heist|prismatic|incorporates|resources?)\b/i.test(t)) t = 'unkept effect: digital-only';
  return t;
}

// Amounts worked out from the table g (1 when there's no table, for coverage.js), self the card:
//   "…, where X is the number of other Squirrels, Bats, Lizards, and Rats you control" (Valley Rotcaller)
//   "Each opponent loses 1 life for each creature you control." (Gruesome Fate)
//   "Create a tapped 1/1 black Rat creature token for each creature card in your graveyard." (Revenge of the Rats)
//   "Incubate X, where X is the number of creatures exiled this way" (Sunfall, g.wayCount), "where X is
//   the result" (the die just rolled, ctx.roll), "the number of colors of mana spent to cast this
//   spell" (converge, self.spentColors), "the number of creatures on the battlefield".
// ctx: for the other table and the die; g null: 1 for anything it knows how to count.
const CARD_TYPE_NAMES = ['artifact', 'battle', 'creature', 'enchantment', 'instant', 'kindred', 'land', 'planeswalker', 'sorcery'];
function countOf(g, phrase, self, ctx) {
  const p = phrase.trim().toLowerCase();
  const kinds = list => list.split(/,\s*(?:and\s+|or\s+)?|\s+and\s+|\s+or\s+/).map(x => x.trim()).filter(Boolean);
  const other = otherOf(g, ctx);
  // The 16–20-cards-left precons' amounts (B29.COUNTS: [regex, (g, m, self, ctx) => n]; 1 with no table)
  const b29 = B29.COUNTS.find(([re]) => re.test(p));
  if (b29) return g ? b29[1](g, b29[0].exec(p), self, ctx) : 1;
  // Storm Herd: "where X is your life total"; Elenda's Hierophant: "where X is its power"
  if (/^your life total$/.test(p)) { const game = g && gameOf(g, ctx); return g ? (game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life) : 1; }
  if (/^(?:its|this creature's) power$/.test(p)) return self ? Math.max(0, stats(self, factsOf(self, defOfCtx(ctx))).pow) : 1;
  // Phyrexian Processor: "where X is the life paid as this artifact entered"
  if (/^the life paid as this artifact entered$/.test(p)) return self ? self.lifePaid || 0 : 1;
  // Ancient Cornucopia: "gain 1 life for each of that spell's colors" (ctx.castSpell)
  if (/^(?:of )?that spell's colors$/.test(p)) return ctx && ctx.castSpell ? colorsOfInst(ctx.castSpell, defOfCtx(ctx)).filter(k => k !== 'C').length : 1;
  // Ghalta and Mavren: "the greatest power among other attacking creatures", "the number of other attacking creatures"
  const atk = /^(?:the )?(greatest power among )?other attacking creatures$/.exec(p);
  if (atk) {
    if (!g) return 1;
    const list = creatures(g, c => c.attacking && (!self || c !== self));
    return atk[1] ? list.reduce((k, c) => Math.max(k, stats(c, factsOf(c, defOfCtx(ctx))).pow), 0) : list.length;
  }
  // Rousing Refrain: "Add {R} for each card in target opponent's hand."
  if (/^cards? in target opponent's hand$/.test(p)) return g ? (other && other.zones ? other.zones.hand.length : 0) : 1;
  // Rionya: "one plus the number of instant and sorcery spells you've cast this turn"
  const plus = /^(one|two|three|\d+) plus (?:the number of )?(.+)$/.exec(p);
  if (plus && toNumber(plus[1])) { const k = countOf(g, plus[2], self, ctx); return k == null ? null : toNumber(plus[1]) + k; }
  // Ajani, Strength of the Pride: "the number of creatures you control plus the number of planeswalkers you control"
  const sum = /^(.+?) plus the number of (.+)$/.exec(p);
  if (sum) { const a = countOf(g, sum[1], self, ctx), b = countOf(g, sum[2], self, ctx); return a == null || b == null ? null : a + b; }
  // Prismari: "the number of spells you've cast this turn" (Volcanic Torrent), "… instant and sorcery spells you've cast this turn" (Rionya),
  // "the greatest mana value among instant and sorcery spells you've cast this turn" (Rootha). (castThisTurn, kept by spellCast)
  const sp = /^(?:the )?(greatest mana value among )?(instant and sorcery )?spells? you've cast this turn$/.exec(p); // Aetherflux Reservoir: "each spell"
  if (sp) {
    if (!g) return 1;
    const list = (g.spellTurn === g.turn ? g.castThisTurn || [] : []).filter(x => !sp[2] || /\b(instant|sorcery)\b/i.test(front(x.typeLine)));
    return sp[1] ? list.reduce((k, x) => Math.max(k, x.mv || 0), 0) : list.length;
  }
  // Ceaseless Conflict: "each nontoken creature you controlled that was destroyed this way" (massRemove)
  if (/^nontoken creatures? you controlled that (?:was|were) destroyed this way$/.test(p)) return g ? g.wayMineNontoken || 0 : 1;
  // Ferrafor, Young Yew: "the number of counters among creatures target player controls" (the player with more).
  if (/^counters among creatures target player controls$/.test(p)) {
    const sum = t => (t && t.zones ? creatures(t).reduce((k, c) => k + Object.values(c.counters || {}).reduce((a, v) => a + (v > 0 ? v : 0), 0), 0) : 0);
    return g ? Math.max(sum(g), sum(other)) : 1;
  }
  // Shamanic Revelation (ferocious): "each creature you control with power 4 or greater".
  let m = /^(.+?) you control with power (\d+) or greater$/.exec(p);
  if (m) return g ? creatures(g).filter(c => isA(c, singular(m[1])) && stats(c, factsOf(c, defOfCtx(ctx))).pow >= Number(m[2])).length : 1;
  m = /^(other )?(.+?) you control$/.exec(p);
  if (m) return g ? permanents(g).filter(c => !(m[1] && self && c.iid === self.iid) && kinds(m[2]).some(k => cardFits(c, k))).length : 1;
  if (/^cards? in your graveyard$/.test(p)) return g ? g.zones.graveyard.length : 1; // Yuriko, Hope from the Shadows
  // Whiplash, Vengeful Engineer: "the number of Equipment attached to him"
  if (/^equipment attached to (?:him|her|it|this creature)$/.test(p)) return g ? (me0 => (me0 ? G.attachmentsOf(g, me0.iid).filter(iid => /\bequipment\b/i.test(front(g.cards[iid].typeLine))).length : 0))(self || (ctx && ctx.self)) : 1;
  m = /^(.+?) cards? in your graveyard$/.exec(p);
  if (m) return g ? g.zones.graveyard.filter(iid => kinds(m[1]).some(k => cardFits(g.cards[iid], k))).length : 1;
  if (/^opponents? you have$/.test(p)) return g ? g.opponents || 1 : 1;
  if (/^(?:creatures?|cards?|permanents?) (?:destroyed|exiled|sacrificed) this way$|^(?:\w+ )?counters? removed this way$/.test(p)) return g ? g.wayCount || 0 : 1;
  if (/^creatures? on the battlefield$/.test(p)) return g ? creatures(g).length + (other ? creatures(other).length : 0) : 1; // Congregate: "each creature"
  // Converge. A spell whose payment wasn't watched (Opp's, a free one) counts the colors in its cost.
  if (/^colou?rs? of mana spent to cast this spell$/.test(p)) return g ? (self && self.spentColors != null ? self.spentColors : self ? (self.freeCast ? 0 : colorsOf(factsOf(self, defOfCtx(ctx))).length) : null) : 1;
  if (/^the result$/.test(p)) return g ? (ctx && ctx.roll) || 0 : 1;
  if (/^colors that spell is$/.test(p)) return g ? (ctx && ctx.castSpell ? colorsOfInst(ctx.castSpell, defOfCtx(ctx)).length : null) : 1; // Mana Cannons
  // The FDC precons: Mana Geyser, Cut a Deal, Wojek Investigator, Gray Merchant, Monstrous Onslaught, Wight of Precinct Six.
  m = /^(tapped )?(.+?) (?:your opponents control|an opponent controls)$/.exec(p);
  if (m) return g ? (other ? permanents(other).filter(c => (!m[1] || c.tapped) && cardFits(c, singular(m[2]))).length : null) : 1;
  if (/^opponents? who drew a card this way$/.test(p)) return g ? g.opponents || 1 : 1;
  if (/^(?:of )?those cards that are still exiled$/.test(p)) return g ? (g.lastExiledIds || []).filter(iid => g.cards[iid] && g.cards[iid].zone === 'exile').length : 1; // Dragonhawk
  if (/^opponents? who ha(?:s|ve) more cards in hand than you$/.test(p)) return g ? (other ? (other.zones.hand.length > g.zones.hand.length ? 1 : 0) : null) : 1;
  // Elenda and Azor: "equal to the number of cards you've drawn this turn" (game.js's drawnThisTurn; every turn's end clears it)
  if (/^cards you've drawn this turn$/.test(p)) return g ? g.drawnThisTurn || 0 : 1;
  // Voice of Many: "for each opponent who controls fewer creatures than you"
  if ((m = /^opponents? who controls? fewer (\w+?)s? than you$/.exec(p))) return g ? (other && other.zones ? (permanents(other).filter(c => cardFits(c, m[1])).length < permanents(g).filter(c => cardFits(c, m[1])).length ? 1 : 0) : null) : 1;
  if ((m = /^your devotion to (white|blue|black|red|green)$/.exec(p))) return g ? permanents(g).reduce((n, c) => n + (String(factsOf(c, defOfCtx(ctx)).manaCost || factsOf(c, defOfCtx(ctx)).cost || '').match(new RegExp(`\\{[^}]*${PRO_COLORS[m[1]]}[^}]*\\}`, 'g')) || []).length, 0) : 1;
  if (/^the greatest power among creatures you control(?: as you cast this spell)?$/.test(p)) return g ? Math.max(0, ...creatures(g).map(c => stats(c, factsOf(c, defOfCtx(ctx))).pow)) : 1;
  if (/^creature cards? in your opponents' graveyards?$/.test(p)) return g ? (other ? other.zones.graveyard.filter(iid => isA(other.cards[iid], 'creature')).length : null) : 1;
  if (/^card types? among cards discarded this way$/.test(p)) return g ? new Set((g.lastDiscarded || []).flatMap(t => CARD_TYPE_NAMES.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(front(t))))).size : 1;
  if (/^cards? in your hand$/.test(p)) return g ? g.zones.hand.length : 1; // Kang Dynasty
  // Alrund: "for each card in your hand and each foretold card you own in exile"
  if (/^cards? in your hand and each foretold card you own in exile$/.test(p)) return g ? g.zones.hand.length + g.zones.exile.filter(iid => g.cards[iid].foretold).length : 1;
  // Gempalm Incinerator: "the number of Goblins on the battlefield" (every table).
  if ((m = /^(\w+?)s? on the battlefield$/.exec(p)) && !/^(?:creature|permanent|land)$/.test(m[1])) return g ? [g, other].filter(Boolean).reduce((n, t) => n + permanents(t).filter(c => isA(c, m[1])).length, 0) : 1;
  // Blossoming Bogbeast, Defiling Daemogoth: "the amount of life you gained this turn" (counted ones, and gains not yet counted by lifeChanged).
  if (/^the amount of life you gained this turn$/.test(p)) return g ? (g.gainTurn === g.turn ? g.gainedLife || 0 : 0) + (g.pendingGain || 0) : 1;
  // Mycoloth: "for each +1/+1 counter on this creature"; The One Ring: "… burden counter on The One Ring".
  // (Not "this artifact": Astral Cornucopia's mana ability reads that itself.)
  if ((m = /^([\w+/-]+) counters? on (this creature|it|(?!this ).+)$/.exec(p)) && (self || (ctx && ctx.self)) && isSelf(m[2], self || ctx.self)) return g ? ((self || ctx.self).counters || {})[m[1]] || 0 : 1;
  // Ominous Harvest's gravestorm (counted by spellCast).
  if (/^permanents? put into a graveyard from the battlefield this turn$/.test(p)) return g ? toGraveThisTurn(g, ctx) : 1;
  // Killmonger: "for each artifact defending player controls" (the other player).
  if ((m = /^(.+?) defending player controls$/.exec(p))) return g ? (other ? permanents(other).filter(c => cardFits(c, singular(m[1]))).length : null) : 1;
  // First Family: "the number of colors among permanents you control and spells you've cast this turn".
  // Shimmercreep (vivid): "the number of colors among permanents you control".
  if (/^colors among permanents you control( and spells you've cast this turn)?$/.test(p)) {
    if (!g) return 1;
    const cols = new Set(permanents(g).flatMap(c => colorsOfInst(c, defOfCtx(ctx))));
    if (/spells/.test(p) && g.spellTurn === g.turn) (g.castThisTurn || []).forEach(c => (c.colors || []).forEach(k => cols.add(k)));
    return [...cols].filter(k => k !== 'C').length;
  }
  // Firebird: "where X is Firebird's power".
  const me = self || (ctx && ctx.self);
  if ((m = /^(.+?)'s power$/.exec(p)) && me && isSelf(m[1], me)) return g ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 1;
  // Thalisse: "the number of tokens you created this turn"; Welcome the Dead: "the number of cards that were put into your graveyard from your
  // hand or library this turn" (game.js keeps both)
  if (/^tokens you created this turn$/.test(p)) return g ? (g.tokensMadeTurn === g.turn ? g.tokensMade || 0 : 0) : 1;
  if (/^cards that were put into your graveyard from your hand or library this turn$/.test(p)) return g ? (g.handLibGraveTurn === g.turn ? g.handLibGrave || 0 : 0) : 1;
  // Gadrak: "for each nontoken creature that died this turn"; Will of the Temur: "the greatest mana value among permanents you control"
  if (/^nontoken creatures? that died this turn$/.test(p)) return g ? g.nontokenDeaths || 0 : 1;
  if (/^the greatest mana value among permanents you control$/.test(p)) return g ? Math.max(0, ...permanents(g).map(c => cmcOfInst(c, defOfCtx(ctx)))) : 1;
  // Betor: "the amount of life you lost this turn" (lostLife, until end of turn); Tip the Scales: "the sacrificed creature's toughness"
  if (/^the amount of life you lost this turn$/.test(p)) return g ? g.lostLife || 0 : 1;
  if ((m = /^([\w+/-]+) counters on (?:this \w+|it)$/.exec(p))) return self ? ((self.counters || {})[m[1]] || 0) : 1;
  // Bebop: "the number of counters on Bebop" (every kind)
  if ((m = /^counters on (.+)$/.exec(p)) && (!self || isSelf(m[1], self))) return self ? Object.values(self.counters || {}).reduce((n, k) => n + Math.max(0, k || 0), 0) : 1;
  if (/^land cards in all graveyards$/.test(p)) return g ? [g, other].filter(t => t && t.zones).reduce((n, t) => n + t.zones.graveyard.filter(iid => G.isLand(t.cards[iid])).length, 0) : 1;
  if (/^creatures that died under your control this turn$/.test(p)) return g ? (g.myDeathsTurn === g.turn ? g.myDeaths || 0 : 0) : 1;
  // Wolfcaller's Howl: "where X is the number of your opponents with four or more cards in hand"
  if ((m = /^(?:the number of )?your opponents with (\w+) or more cards in hand$/.exec(p))) { const o = other || lastTables.find(t => t !== g && t.zones); return g ? (o && o.zones.hand.length >= toNumber(m[1]) ? 1 : 0) : 1; }
  if ((m = /^the sacrificed creature's (power|toughness)$/.exec(p))) return g ? (m[1] === 'power' ? g.lastSacPower : g.lastSacTough) || 0 : 1;
  // Marshal's Anthem: "where X is the number of times this enchantment was kicked" (multikicker: kickCount)
  if (/^times (?:this \w+|it|.+?) was kicked$/.test(p)) return g ? ((me && me.kickCount) || 0) : 1;
  // The Mouth of Sauron: "the number of instant and sorcery cards in that player's graveyard" (the player it milled: "target player mills"
  // mills its controller here); Cavern-Hoard Dragon: "for each artifact that player controls" (the player it hit).
  if ((m = /^(.+?) cards? in that player's graveyard$/.exec(p))) return g ? g.zones.graveyard.filter(iid => kinds(m[1]).some(k => cardFits(g.cards[iid], singular(k)))).length : 1;
  if ((m = /^(.+?) that player controls$/.exec(p))) { const o = other || lastTables.find(t => t !== g && t.zones); return g ? (o ? permanents(o).filter(c => cardFits(c, singular(m[1]))).length : 0) : 1; }
  // Galadhrim Ambush: "where X is the number of attacking creatures" (anyone's)
  if (/^attacking creatures$/.test(p)) { const o = other || lastTables.find(t => t !== g && t.zones); return g ? creatures(g, c => c.attacking).length + (o ? creatures(o, c => c.attacking).length : 0) : 1; }
  // Shared Animosity: "for each other attacking creature that shares a creature type with it" (it: the attacker, self)
  if (/^other attacking creatures? that shares? a creature type with it$/.test(p)) {
    if (!g || !me) return 1;
    const subs = c => (isChangeling(c) ? ['*'] : (front(c.typeLine).split(/\s+[—-]\s+/)[1] || '').toLowerCase().split(/\s+/).filter(Boolean).concat(c.extraTypes || []));
    const mine = subs(me);
    return creatures(g, c => c.attacking && c !== me).filter(c => { const theirs = subs(c); return mine.includes('*') ? theirs.length > 0 : theirs.includes('*') ? mine.length > 0 : theirs.some(w => mine.includes(w)); }).length;
  }
  if (/^the total power of attacking creatures$/.test(p)) return g ? creatures(g, c => c.attacking).reduce((n, c) => n + Math.max(0, stats(c, factsOf(c, defOfCtx(ctx))).pow), 0) : 1;
  // Aura Mutation: "where X is that enchantment's mana value" (the one it just destroyed: g.lastTarget)
  if (/^that (?:enchantment|artifact|creature|permanent)'s mana value$/.test(p)) { const t = g && g.lastTarget; const c = t && t.s.cards[t.iid]; return g ? (c ? cmcOfInst(c, defOfCtx(ctx)) : 0) : 1; }
  return null;
}
// On a whole effect (before it's split into parts, so "… and you gain X life, where X is …" keeps
// it), and again on each part as it runs (so "… exiled this way" counts what the part before did).
// The X is only in its own sentence; what comes after ("Surveil X, where X is …. Then draw three
// cards.") is kept as it is.
function fillWhereX(text, g, self, ctx) {
  // Winter Soldier: "… with mana value less than or equal to Winter Soldier's power …" (1 when there's no table).
  text = String(text).replace(/\bwith mana value less than or equal to (.+?)'s power\b/i, (all, who) => {
    const me = self || (ctx && ctx.self);
    if (!me || !isSelf(who, me)) return all;
    return `with mana value ${g ? Math.max(0, stats(me, factsOf(me, defOfCtx(ctx))).pow) : 1} or less`;
  });
  const m = /^(.+?),? where x is (?:the number of )?([^.]+?)(\.(?:\s+[\s\S]*)?)?$/i.exec(String(text));
  if (!m || /^create .*\bcreature tokens?\b/i.test(m[1]) || /\.\s/.test(m[1]) || revealSpec(text)) return text; // tokens count their own X (triggerTokens)
  const n = countOf(g, m[2], self, ctx);
  return n == null ? text : m[1].replace(/\bx\b/gi, String(n)) + (m[3] && m[3].trim() !== '.' ? m[3] : '');
}
// On one part: "loses 1 life for each creature you control" → "loses 3 life".
function fillForEach(part, g, self, ctx) {
  // Killmonger: "he gets +1/+0 until end of turn for each artifact defending player controls".
  const p = /^(.+? gets?) ([+-])(\d+)\/([+-])(\d+) until end of turn for each (.+?)\.?$/i.exec(String(part));
  if (p) { const n = countOf(g, p[6], self, ctx); return n == null ? part : `${p[1]} ${p[2]}${Number(p[3]) * n}/${p[4]}${Number(p[5]) * n} until end of turn`; }
  const m = /^(?:then )?(.*?\b)(a|an|one|two|three|\d+) (.+?) for each (.+?)\.?$/i.exec(String(part));
  if (!m || /\bgets? [+-]/i.test(m[1])) return part;
  const n = countOf(g, m[4], self, ctx);
  return n == null ? part : `${m[1]}${toNumber(m[2]) * n} ${m[3].replace(/\btoken\b/i, 'tokens')}`;
}

// Does the easy parts of an ability's effect: drawing, life, counters on the card itself,
// tokens, proliferate, the monarch, untapping and extra combats. game: the table it happens on.
// ctx: { self, hitOpps(n), hitTarget(n), other } where hitOpps takes life from each opponent
// and other is the opponent's table (for proliferate). Returns the parts it couldn't do (for you to do by hand), or [].
function runEffect(game, text, ctx, times = 1) {
  // "… Do this only once each turn." (Cosmic Crucible, Nykthos Paragon, The Reaper): once a turn for its source.
  if (ONCE_EACH_TURN.test(text)) {
    const me = ctx && ctx.self;
    if (me && me.doOnceTurn === game.turn) { G.log(game, `${me.name}: already done this turn.`); return []; }
    if (me) me.doOnceTurn = game.turn;
    text = text.replace(ONCE_EACH_TURN, '');
  }
  text = fillWhereX(settleIfYouDo(text, game), game, ctx && ctx.self, ctx);
  // "You may mill two cards. If you do, …": the first half is a choice the rest depends on, so it's all yours to do.
  if (/\bif you do\b/i.test(text)) return effectParts(text);
  const left = [];
  const parts = effectParts(text);
  for (const [k, raw] of parts.entries()) {
    const part = dropThen(fillWhereX(fillForEach(raw, game, ctx && ctx.self, ctx), game, ctx && ctx.self, ctx), ctx);
    if (/^(?:create|put) 0 /i.test(part)) continue; // "a token for each …" when there are none; Priest of the Crossing's "put X … counters" with X 0
    for (let i = 0; i < times; i++) {
      const found = effectFor(part, ctx);
      const before = game.zones.battlefield.length;
      const r = found ? found[1](game, found[0].exec(part), ctx) : false;
      // Tokens this effect made ("Create X 1/1 … tokens. If X is 5 or more, destroy all other creatures.")
      if (ctx && /^create\b/i.test(part)) ctx.made = [...(ctx.made || []), ...game.zones.battlefield.slice(before)];
      if (r === false) { left.push(part); break; }
      // You're picking cards (a search, a scry): the rest of the effect waits until you have (ctx.later).
      if (r === 'pause') {
        const rest = parts.slice(k + 1);
        if (rest.length && ctx.later) ctx.later(rest.join('. '), ctx.self);
        else left.push(...rest);
        return left;
      }
    }
  }
  return left;
}

// The modes Opp (or an automatic game) picks for "Choose one —" on a trigger: ones that hit the
// opponent first, then ones it can do all of; "you lose" counts against a mode.
function autoModes(g, modes, pick, ctx) {
  const score = m => {
    const spec = cardMoveSpec(effectParts(m)[0] || '');
    return (/\bopponent\b|\btarget player\b/i.test(m) ? 3 : 0) + (canRunAll(m, ctx) ? 2 : 0)
      + (spec && moveChoices(g, ctx.other, spec).length ? 3 : 0) - (/\byou lose\b/i.test(m) ? 1 : 0);
  };
  return [...modes].sort((a, b) => score(b) - score(a)).slice(0, pick);
}
