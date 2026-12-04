/*
 * The computer opponent (Opp), part 1 of 11: 01-basics.js
 *
 * Keywords and card stats, combat math, and Opp's table: what it casts, how it attacks and blocks,
 * and the removal it holds for your turn. Then your cards' simple abilities, library searches
 * (search, scry, surveil), board wipes, "if …" conditions, dice and choices, and Opp's Auras.
 *
 * The parts share one scope: simulator/index.html loads them in order, and in Node (tests, tools)
 * require('../bot.js') runs them the same way (see BOT_PARTS there).
 */
'use strict';
const G = typeof Game !== 'undefined' ? Game : require('./game.js');

const KEYWORDS = ['flying', 'reach', 'vigilance', 'haste', 'deathtouch', 'trample', 'lifelink', 'first strike',
  'double strike', 'menace', 'defender', 'indestructible', 'hexproof', 'shroud', 'ward',
  'plainswalk', 'islandwalk', 'swampwalk', 'mountainwalk', 'forestwalk', 'desertwalk', 'fear', 'intimidate', 'skulk', 'shadow',
  'protection from each color',
  // Done in combat, on death or when you cast a spell (see "more abilities" below):
  'prowess', 'exalted', 'battle cry', 'infect', 'wither', 'toxic', 'annihilator', 'flanking', 'bushido', 'rampage',
  'undying', 'persist', 'afterlife', 'decayed', 'cascade', 'storm', 'unblockable', 'melee', 'dethrone', 'myriad', 'horsemanship'];
// Keywords with a number ("Toxic 2", "Annihilator 2", "Bushido 1"): stats keeps the numbers in st.n.
const NUMBERED = ['toxic', 'annihilator', 'bushido', 'rampage', 'afterlife'];

// Other keywords that share a line with the ones above ("Flying, lifelink, ward {2}"). Opp
// ignores what they do, but they mustn't hide the keywords next to them.
const OTHER_KEYWORDS = ['protection', 'flash', 'partner', 'changeling',
  'devoid', 'afflict', 'convoke', 'crew', 'cycling',
  'echo', 'evolve', 'extort', 'riot',
  'mentor', 'training', 'backup', 'enlist', 'fabricate',
  'ravenous', 'squad', 'unearth', 'dash', 'blitz', 'escape', 'evoke', 'kicker', 'madness', 'ninjutsu', 'mutate',
  'disturb', 'daybound', 'nightbound', 'for mirrodin!', 'living weapon', 'equip', 'reconfigure', 'bestow', 'morph',
  'megamorph', 'outlast', 'renown', 'soulbond', 'split second', 'suspend', 'vanishing', 'fading', 'modular',
  'graft', 'provoke', 'poisonous', 'bloodthirst', 'amplify', 'champion', 'haunt', 'scavenge', 'emerge', 'encore',
  'boast', 'foretell', 'casualty', 'compleated', 'read ahead', 'affinity', 'improvise', 'miracle', 'overload',
  'landwalk', 'aftermath', 'transmute', 'offspring', 'freerunning', 'fuse'];
// "Protection from white", "protection from white and from blue", "protection from each color":
// the keyword as stats keeps it ("protection from W U", "protection from each color"), or null.
const PRO_COLORS = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
function protectionKw(text) {
  const m = /^protection from (.+)$/i.exec(String(text).trim().toLowerCase().replace(/\.$/, ''));
  if (!m) return null;
  if (/^(each|all) colou?rs?$/.test(m[1])) return 'protection from each color';
  if (m[1] === 'multicolored') return 'protection from multicolored'; // Stonecoil Serpent (shielded)
  if (m[1] === 'monocolored') return 'protection from monocolored'; // Providence of Night (shielded)
  if (m[1] === 'ring-bearers') return 'protection from ring-bearers'; // Lord of the Nazgûl's Wraiths (shielded)
  if (/^(creature|artifact|enchantment|instant|sorcery|planeswalker)s$/.test(m[1])) return `protection from ${m[1].slice(0, -1)}`; // Spirit Mantle
  const words = m[1].split(/,\s*|\s+and\s+|\s+/).map(w => w.replace(/^from$/, '')).filter(Boolean);
  const cols = words.map(w => PRO_COLORS[w]);
  if (cols.length && cols.every(Boolean)) return `protection from ${[...new Set(cols)].join(' ')}`;
  // Reaver Titan: "protection from mana value 3 or less"; Hungry Lynx, Feline Sovereign, Cybernetica Datasmith: "from Rats/Dogs/Robots" (shielded)
  const mv = /^mana value (\d+) or less$/.exec(m[1]);
  if (mv) return `protection from mv ${mv[1]}`;
  const mvUp = /^mana value (\d+) or greater$/.exec(m[1]); // Mistmeadow Skulk
  if (mvUp) return `protection from mvup ${mvUp[1]}`;
  if (/^[a-z]+s$/.test(m[1])) return `protection from type ${m[1].replace(/s$/, '')}`;
  if (m[1] === 'kavu') return 'protection from type kavu';
  if (m[1] === 'everything') return 'protection from each color';
  if (m[1] === 'permanents with corruption counters on them') return 'protection from corruption'; // Geyadrone Dihada (not applied) // Progenitus (read as each color) // Shoreline Raider (Kavu is its own plural)
  return null;
}

// A counter you named yourself, as the keyword it gives: "flying", "double strike" (or
// "doublestrike"), "indestructible" (or "indestructable"), "protection from white". Or null.
const SPELLINGS = { indestructable: 'indestructible', indestructibe: 'indestructible' };
function counterKw(name) {
  const n = String(name).trim().toLowerCase().replace(/\s+/g, ' ');
  const pro = protectionKw(n);
  if (pro) return pro;
  const squashed = n.replace(/[\s-]/g, '');
  return KEYWORDS.find(k => k.replace(/\s/g, '') === squashed) || SPELLINGS[squashed] || null;
}

// A keyword counter's proper name ("doublestrike" → "double strike", "Protection from White" →
// "protection from white"), or null if the name isn't a keyword.
function keywordCounter(name) {
  const k = counterKw(name);
  if (!k) return null;
  return /^protection from /.test(k) && k !== 'protection from each color' ? String(name).trim().toLowerCase().replace(/\s+/g, ' ') : k;
}

const isKeyword = (p, list) => list.some(k => p === k || p.startsWith(k + ' ') || p.startsWith(k + '—'));

// "This creature can't be blocked except by two or more creatures." about itself (not "creatures you control …").
const OLD_MENACE = /^(?!(?:other|enchanted|equipped|each|all|creatures?)\b)(?!.*\byou control\b).+? can't be blocked except by two or more creatures\.?$/i;
const THREE_BLOCKERS = /^(this creature|.+?) can't be blocked except by three or more creatures\.?$/i; // Troll of Khazad-dûm
// Steward of the Harvest: "Creatures you control have all activated abilities of all land cards exiled with this creature." Their mana
// abilities: each creature taps for a color those lands make (other land abilities aren't given here).
const STEWARD = /^creatures you control have all activated abilities of all land cards exiled with this creature\.?$/i;
function stewardMana(s, defOf) {
  const colors = new Set();
  for (const w of permanents(s).filter(c => oracleLines(c, defOf).some(l => STEWARD.test(l)))) {
    s.zones.exile.map(iid => s.cards[iid]).filter(c => c.exiledWith === w.iid && G.isLand(c)).forEach(c => G.producesOf(c).forEach(k => colors.add(k)));
  }
  return colors.size ? { colors: [...colors], amount: 1, sacrifice: false } : null;
}
// Katilda, Dawnhart Prime: 'Human creatures you control have "{T}: Add one mana of any of this creature's colors."' Tazri, Stalwart
// Survivor: 'Creatures you control have "… Spend this mana only to activate an ability of a creature. Activate only if this creature has
// another activated ability."' (only those creatures get it; the spending limit isn't kept). grantedMana, game.js's sourceOf.
const OWN_COLORS_MANA = /^(?:(\w+) )?creatures you control have "\{t\}: add one mana of any of this creature's colors\.( spend this mana only to activate an ability of a creature\. activate only if this creature has another activated ability\.)?"\.?$/i;
function ownColorsMana(s, c, defOf) {
  const cols = colorsOfInst(c, defOf).filter(k => WUBRG.includes(k));
  if (!cols.length) return null;
  for (const w of permanents(s)) {
    for (const l of oracleLines(w, defOf)) {
      const m = OWN_COLORS_MANA.exec(l);
      if (!m || (m[1] && !isA(c, m[1].toLowerCase())) || (m[2] && !activatedAbilities(c, defOf).length)) continue;
      return { colors: cols, amount: 1, sacrifice: false };
    }
  }
  return null;
}
const GRAVE_CDA = /^(.+?)['’]s (power and toughness are each|power is|toughness is) equal to the number of (?:(.+?) )?cards? in (your graveyard|your opponents' graveyards|all graveyards)\.?$/i;
const SIDAR = /^creatures your opponents control without flying or reach can't block creatures with power (\d+) or less\.?$/i; // Sidar Kondo of Jamuraa
const HEX_FROM = /^(.+?) can't be the target of (white|blue|black|red|green)(?: or (white|blue|black|red|green))? spells your opponents control\.?$/i; // Fiendslayer Paladin
const STONE_IDOL =/^this spell costs \{(\d+)\} less to cast for each attacking creature\.?$/i; // Ancient Stone Idol (selfDiscount)
const TARGET_TAX =/^spells your opponents cast that target (.+?) cost \{\d+\} more to cast\.?$/i; // Syr Elenora (staticExtra: ward)
const BOAST_DISCOUNT =/^boast abilities you activate cost \{(\d+)\} less to activate for each (\w+) you control\.?$/i; // Dragonkin Berserker (activatedAbilities' lessFor)
const CHAMPION_BLOCK =/^creatures with power less than (?:this creature's|its) power can't block creatures you control\.?$/i; // Champion of Lambholt (staticExtra)
const URN = /^whenever a creature with toughness (\d+) or greater is put into your graveyard from the battlefield, you may exile it\.?$/i; // Colfenor's Urn (cardMoved)
const UNBLOCKABLE = /^(?!(?:other|enchanted|equipped|each|all|creatures?|target)\b)(?!.*\byou control\b)[^,.]+? can't be blocked\.?$/i;
// "This creature can't block.", "Goblin Roughrider can't attack or block." about itself.
const CANT = /^(?!(?:other|enchanted|equipped|each|all|creatures?|target)\b)(?!.*\byou control\b)[^,.]+? can't (attack|block|attack or block)\.?$/i;

// Keywords a card has on its own lines ("Flying, vigilance"), not ones it gives other cards.
function keywords(oracle) {
  const found = new Set();
  for (const raw of String(oracle || '').split('\n')) {
    const line = raw.replace(/\([^)]*\)/g, '').trim().toLowerCase().replace(/\.$/, '');
    const parts = line.split(/,\s*|;\s*/).map(p => p.trim()).filter(Boolean);
    if (!parts.length || !parts.every(p => isKeyword(p, KEYWORDS) || isKeyword(p, OTHER_KEYWORDS))) continue;
    parts.forEach(p => KEYWORDS.forEach(k => { if (p === k || p.startsWith(k + ' ') || p.startsWith(k + '—')) found.add(k); })); // "Ward—Pay 2 life"
    parts.forEach(p => { const pro = protectionKw(p); if (pro) found.add(pro); });
  }
  const lines = String(oracle || '').split('\n').map(l => l.replace(/\([^)]*\)/g, '').trim());
  // Menace in older words: "Goblin Glory Chaser can't be blocked except by two or more creatures."
  if (lines.some(l => OLD_MENACE.test(l))) found.add('menace');
  if (lines.some(l => UNBLOCKABLE.test(l))) found.add('unblockable'); // "This creature can't be blocked."
  if (lines.some(l => B29.VIPER.test(l))) found.add('deathtouch'); // Ohran Viper: its "destroy that creature at end of combat"
  for (const l of lines) {
    const c = CANT.exec(l);
    if (c) c[1].toLowerCase().split(' or ').forEach(w => found.add(`can't ${w}`));
  }
  return [...found];
}

// The numbers of a card's numbered keywords: "Toxic 2\nAfterlife 1" → { toxic: 2, afterlife: 1 }.
function keywordNumbers(oracle) {
  const out = {};
  for (const raw of String(oracle || '').split('\n')) {
    const line = raw.replace(/\([^)]*\)/g, '').trim().toLowerCase().replace(/\.$/, '');
    for (const part of line.split(/,\s*|;\s*/)) {
      const m = /^([a-z ]+?) (\d+)$/.exec(part.trim());
      if (m && NUMBERED.includes(m[1])) out[m[1]] = (out[m[1]] || 0) + Number(m[2]);
    }
  }
  return out;
}

// What an equipment or aura gives the creature it's on, from lines like "Equipped creature gets
// +2/+0 and has lifelink." or "Enchanted creature has flying." Returns { pow, tou, kw }, plus
// cantAttack, cantBlock and noAbilities for "Enchanted creature can't attack or block, and its
// activated abilities can't be activated." (Arrest, Pacifism).
// Colorless cards: Equipment and Eldrazi. Equipment lines as ones attachBonus and the rest read (plainLine uses it too).
function equipText(l) {
  return String(l)
    .replace(/^(equipped creature gets [+-]\d+\/[+-]\d+ and has protection from \w+) and from (\w+)\.?$/i, '$1 and protection from $2.') // the Swords
    .replace(/^equipped creature has ward \{(\d+)\}, is an? \w+ in addition to its other types, and can't be blocked\.?$/i, "Equipped creature has ward {$1} and can't be blocked.") // Brotherhood Regalia (no Assassin type)
    .replace(/^equipped creature gets ([+-]\d+\/[+-]\d+) and has hexproof from monocolored\.?$/i, 'Equipped creature gets $1 and has hexproof.') // Dragonfire Blade (all hexproof)
    .replace(/^equipped creature gets ([+-]\d+\/[+-]\d+), has (\w+), and is an? (?:black|white|blue|red|green) \w+(?: in addition to its other colors and types)?\.?$/i, 'Equipped creature gets $1 and has $2.') // Nim Deathmantle, Angelic Armaments (no type or color)
    .replace(/^equipped creature gets ([+-]\d+\/[+-]\d+), has (\w+), and is an? \w+ in addition to its other creature types\.?$/i, 'Equipped creature gets $1 and has $2.') // Captain's Hook
    .replace(/^equipped creature gets ([+-]\d+\/[+-]\d+) and has all names of nonlegendary creature cards in addition to its name\.?$/i, 'Equipped creature gets $1.') // Spy Kit
    .replace(/^equipped creature has trample and can't be blocked by more than one creature\.?$/i, 'Equipped creature has trample.') // Vorrac Battlehorns
    .replace(/^equipped creature gets ([+-]\d+\/[+-]\d+) and has artifact landwalk\.?$/i, 'Equipped creature gets $1.') // Vectis Gloves
    .replace(/^equipped creature has menace, deathtouch, annihilator 1, and ".+"\.?$/i, 'Equipped creature has menace, deathtouch, and annihilator 1.') // Nazgûl Battle-Mace (no steal)
    .replace(/^equipped creature gets \+0\/\+2 and has hexproof and "whenever a creature with deathtouch .+"\.?$/i, 'Equipped creature gets +0/+2 and has hexproof.') // Mirror Shield
    .replace(/^equipped creature gets ([+-]\d+\/[+-]\d+) and has "(?:\{15\}, exile the dominion bracelet|whenever this creature becomes the target of a spell|whenever this creature attacks, you may sacrifice spare dagger)[^"]*"\.?$/i, 'Equipped creature gets $1.') // The Dominion Bracelet, Livewire Lash, Spare Dagger
    // Abilities the Equipment gives whose costs unattach or sacrifice it aren't offered (Heartseeker, Leonin Bola, Shuriken, …)
    .replace(/^(equipped creature (?:gets [+-]\d+\/[+-]\d+|has first strike))(?: and)? has "[^"]*(?:unattach|sacrifice) [^"]*"\.?$/i, '$1.')
    .replace(/^(equipped creature has first strike) and "[^"]*(?:unattach|sacrifice) [^"]*"\.?$/i, '$1.') // Surestrike Trident
    .replace(/^equipped creature has "[^"]*(?:unattach|sacrifice|tap fishing pole|return trusty boomerang)[^"]*"(?: and "[^"]*")?\.?$/i, 'This Equipment gives no ability here.')
    .replace(/^equipped creature has "\{[^"]*(?:aim counter|deals 1 damage to target (?:creature|player)|prevent the next 1 damage)[^"]*"(?: and "[^"]*")?\.?$/i, 'This Equipment gives no ability here.') // Hankyu, Pathway Arrows, Sorcerer's Wand, Arc Spitter, Healer's Headdress
    .replace(/^equipped creature gets ([+-]\d+\/[+-]\d+) and has "\{[^"]*prevent the next 1 damage[^"]*"\.?$/i, 'Equipped creature gets $1.') // Healer's Headdress
    .replace(/^equipped creature gets \+1\/\+0 for each blood counter on this equipment and has ".+"\.?$/i, 'Equipped creature gets +1/+0 for each blood counter on this Equipment.'); // Rakdos Riteknife
}
function attachBonus(oracle) {
  const out = { pow: 0, tou: 0, kw: [] };
  for (const raw of String(oracle || '').split('\n')) {
    const line = equipText(raw.replace(/\([^)]*\)/g, '').trim());
    // Rune of Mortality: "As long as enchanted permanent is a creature, it has deathtouch." and "…
    // is an Equipment, it has "Equipped creature has deathtouch."" (equipKw, see grantsOnce).
    const al = /^as long as enchanted permanent is an? (creature|equipment), it has (.+?)\.?$/i.exec(line);
    if (al) {
      const q = /^"equipped creature has (.+?)\.?"$/i.exec(al[2]);
      const kw = kwWords(q ? q[1] : al[2]);
      if (/^equipment$/i.test(al[1]) && q) out.equipKw = [...new Set([...(out.equipKw || []), ...kw])];
      else if (/^creature$/i.test(al[1]) && !q) kw.forEach(k => { if (!out.kw.includes(k)) out.kw.push(k); });
      continue;
    }
    // Sword of Hours, Heirloom Blade: "Whenever equipped creature attacks / deals combat damage / dies, …"
    // becomes the creature's own ability ("Whenever this creature attacks, put a +1/+1 counter on it.").
    // The Spear of Bashenga: "Whenever equipped creature attacks the monarch, destroy target tapped nonland permanent that player controls."
    const wm = /^whenever equipped creature attacks the monarch, (.+)$/i.exec(line);
    if (wm) { out.lines = [...(out.lines || []), `Whenever this creature attacks, if it's attacking the monarch, ${wm[1]}`]; continue; }
    // Songbirds' Blessing, Martial Impetus: "Whenever enchanted creature attacks, …" (an aura on your own creature).
    // Razorfield Ripper, Komainu Battle Armor: "Whenever this creature or equipped creature attacks, …" (its own: plainLine)
    const w = /^whenever (?:this creature or )?(?:equipped|enchanted) creature (attacks|deals combat damage(?: to a player)?|dies), (.+)$/i.exec(line); // Foot Chopper: "… to a player"
    if (w) { out.lines = [...(out.lines || []), `Whenever this creature ${w[1]}, ${w[2]}`]; continue; }
    const el = /^enchanted (?:land|permanent) has "(.+)"\.?$/i.exec(line);
    if (el) { out.lines = [...(out.lines || []), el[1]]; continue; }
    // Indomitable Might: "Enchanted creature's controller may have it assign its combat damage as though it weren't blocked."
    if (/^enchanted creature's controller may have it assign its combat damage as though it weren't blocked\.?$/i.test(line)) { out.kw.push(AS_UNBLOCKED); continue; }
    // Fall from Favor: "Enchanted creature doesn't untap during its controller's untap step unless that player is the monarch."
    if (/^enchanted creature doesn't untap during its controller's untap step unless that player is the monarch\.?$/i.test(line)) { out.noUntapUnlessMonarch = true; continue; }
    // Panther Habit: damage to it becomes +1/+1 counters (combat's check, creatureDamaged, applyTarget).
    if (/^if equipped creature would be dealt damage, prevent that damage and put that many \+1\/\+1 counters on it\.?$/i.test(line)) { out.kw.push(DMG_COUNTERS); continue; }
    // Kenrith's Transformation: "Enchanted creature loses all abilities and is a green Elk creature with base power and toughness 3/3."
    const lose = /^enchanted creature loses all abilities and is an? (?:(\w+) )?(\w+) creature with base power and toughness (\d+)\/(\d+)\.?$/i.exec(line);
    if (lose) { Object.assign(out, { loseAll: true, setPT: `${lose[3]}/${lose[4]}`, types: [lose[2].toLowerCase()] }); continue; }
    // Infantry Shield: "Equipped creature has menace and mobilize X, where X is its power." (mobilize: an attack trigger, see plainLine)
    const mob = /^(equipped|enchanted) creature has (.+?) and mobilize x, where x is its power\.?$/i.exec(line);
    if (mob) {
      kwWords(mob[2]).forEach(k => { if (!out.kw.includes(k)) out.kw.push(k); });
      out.lines = [...(out.lines || []), 'Whenever this creature attacks, mobilize X, where X is its power.'];
      continue;
    }
    // Fealty to the Realm: "The monarch controls enchanted creature." "Enchanted creature attacks each combat if able and can't attack you." (syncAuras)
    if (/^the monarch controls enchanted creature\.?$/i.test(line)) { out.monarchControls = true; continue; }
    if (/^enchanted creature attacks each combat if able and can't attack you\.?$/i.test(line)) { out.fealty = true; continue; }
    // Lignify: "Enchanted creature is a Treefolk with base power and toughness 0/4 and loses all abilities."
    const lig = /^enchanted creature is an? (\w+) with base power and toughness (\d+)\/(\d+) and loses all abilities\.?$/i.exec(line);
    if (lig) { Object.assign(out, { loseAll: true, setPT: `${lig[2]}/${lig[3]}`, types: [lig[1].toLowerCase()] }); continue; }
    // Imprisoned in the Moon: 'Enchanted permanent is a colorless land with "{T}: Add {C}" and loses all other card types and abilities.'
    // Swift Reconfiguration: "Enchanted permanent is a Vehicle artifact with crew 5 and it loses all other card types." (not a creature:
    // it can't attack or block; nobody crews it here)
    if (/^enchanted permanent is a colorless land with "\{t\}: add \{c\}\.?" and loses all other card types and abilities\.?$/i.test(line)) { Object.assign(out, { loseAll: true, cantAttack: true, cantBlock: true, noAbilities: true }); continue; }
    if (/^enchanted permanent is a vehicle artifact with crew \d+ and it loses all other card types\.?$/i.test(line)) { Object.assign(out, { cantAttack: true, cantBlock: true }); continue; }
    // Careful Cultivation: 'As long as enchanted permanent is a creature, it gets +1/+3 and has reach and "{T}: Add {G}{G}."'
    const cc = /^as long as enchanted permanent is a creature, it gets \+(\d+)\/\+(\d+) and has ([a-z ]+?)(?: and "(.+?)\.?")?\.?$/i.exec(line);
    if (cc) { out.pow += Number(cc[1]); out.tou += Number(cc[2]); kwWords(cc[3]).forEach(k => { if (!out.kw.includes(k)) out.kw.push(k); }); if (cc[4]) out.lines = [...(out.lines || []), cc[4]]; continue; }
    // Song of the Dryads: "Enchanted permanent is a colorless Forest land." (as Imprisoned in the Moon)
    if (/^enchanted permanent is a colorless forest land\.?$/i.test(line)) { Object.assign(out, { loseAll: true, cantAttack: true, cantBlock: true, noAbilities: true }); continue; }
    // Darksteel Mutation: "Enchanted creature is an Insect artifact creature with base power and toughness 0/1 and has indestructible, and it
    // loses all other abilities, card types, and creature types."
    const mut = /^enchanted creature is an? (\w+) artifact creature with base power and toughness (\d+)\/(\d+) and has ([a-z ]+), and it loses all other abilities, card types, and creature types\.?$/i.exec(line);
    if (mut) { Object.assign(out, { loseAll: true, setPT: `${mut[2]}/${mut[3]}`, types: [mut[1].toLowerCase()] }); kwWords(mut[4]).forEach(k => { if (!out.kw.includes(k)) out.kw.push(k); }); continue; }
    // Retro-Mutation: "Enchanted creature is a Turtle with base power and toughness 0/1. It can't attack and loses all abilities."
    const turtle = /^enchanted creature is an? (\w+) with base power and toughness (\d+)\/(\d+)\. it can't attack and loses all abilities\.?$/i.exec(line);
    if (turtle) { Object.assign(out, { loseAll: true, setPT: `${turtle[2]}/${turtle[3]}`, types: [turtle[1].toLowerCase()], cantAttack: true }); continue; }
    // Ichthyomorphosis: "Enchanted creature loses all abilities and is a blue Fish with base power and toughness 0/1."
    const fish = /^enchanted creature loses all abilities and is an? (?:white|blue|black|red|green) (\w+) with base power and toughness (\d+)\/(\d+)\.?$/i.exec(line);
    if (fish) { Object.assign(out, { loseAll: true, setPT: `${fish[2]}/${fish[3]}`, types: [fish[1].toLowerCase()] }); continue; }
    // Deep Freeze: "Enchanted creature has base power and toughness 0/4, has defender, loses all other abilities, and is a blue Wall in addition to its other colors and types."
    const freeze = /^enchanted creature has base power and toughness (\d+)\/(\d+), has ([a-z ]+), loses all other abilities, and is an? (?:white|blue|black|red|green) (\w+) in addition to its other colors and types\.?$/i.exec(line);
    if (freeze) { Object.assign(out, { loseAll: true, setPT: `${freeze[1]}/${freeze[2]}`, types: [freeze[4].toLowerCase()] }); kwWords(freeze[3]).forEach(k => { if (!out.kw.includes(k)) out.kw.push(k); }); continue; }
    // Stasis Field: "Enchanted creature has base power and toughness 0/2, has defender, and loses all other abilities."
    const stasis = /^enchanted creature has base power and toughness (\d+)\/(\d+), has ([a-z ]+), and loses all other abilities\.?$/i.exec(line);
    if (stasis) { Object.assign(out, { loseAll: true, setPT: `${stasis[1]}/${stasis[2]}` }); kwWords(stasis[3]).forEach(k => { if (!out.kw.includes(k)) out.kw.push(k); }); continue; }
    // Hulkbuster Armor: "Equipped creature has base power and toughness 9/9 and has flying."
    const base = /^(?:equipped|enchanted) creature has base power and toughness (\d+)\/(\d+)(?: and has (.+?))?\.?$/i.exec(line);
    if (base) { out.setPT = `${base[1]}/${base[2]}`; kwWords(base[3]).forEach(k => { if (!out.kw.includes(k)) out.kw.push(k); }); continue; }
    // Nettlecyst: "+1/+1 for each artifact and/or enchantment you control"; Tangleweave Armor: "+X/+X, where X is the greatest mana value among your commanders".
    const per = /^equipped creature gets \+1\/\+1 for each (.+?) you control\.?$/i.exec(line);
    if (per) { out.perEach = per[1].replace(/\s+and\/or\s+/g, ' or '); continue; }
    if (/^equipped creature gets \+x\/\+x, where x is the greatest mana value among your commanders\.?$/i.test(line)) { out.perCommanderMv = true; continue; }
    // Angelic Destiny: "… and is an Angel in addition to its other types."
    const kind = /\bis an? (\w+) in addition to its other types\b/i.exec(line);
    if (kind && /^(?:equipped|enchanted) creature\b/i.test(line)) out.types = [kind[1].toLowerCase()];
    // Its first sentence; a quoted ability keeps its own sentences (Level Up: 'has "Whenever this creature attacks, … Then if …"').
    if (/^enchanted permanent is a treasure artifact with "\{t\}, sacrifice this artifact: add one mana of any color," and it loses all other abilities\.?$/i.test(line)) { out.cantAttack = true; out.cantBlock = true; out.noAbilities = true; continue; } // Minimus Containment
    if (/^enchanted creature's activated abilities can't be activated\.?$/i.test(line)) { out.noAbilities = true; continue; } // Stupefying Touch
    if (NEAR.IN_TOO_DEEP.test(line)) { out.cantAttack = true; out.cantBlock = true; out.noAbilities = true; continue; } // In Too Deep: a Clue (read as a creature that can't attack or block)
    const m = /^(?:equipped|enchanted) (?:creature|permanent) (.+?)\.?$/i.exec(/^[^"]*"[^"]*"\.?$/.test(line) ? line : line.split('. ')[0]);
    if (!m) continue;
    if (/\bcan't attack\b/i.test(m[1])) out.cantAttack = true;
    if (/\bcan't (?:attack or )?block\b/i.test(m[1])) out.cantBlock = true;
    if (/\bactivated abilities can't be activated\b/i.test(m[1])) out.noAbilities = true;
    if (/\bis goaded\b/i.test(m[1])) out.goad = true; // Ghoulish Impetus (syncAuras)
    if (/\bhas protection from the chosen colou?r\b/i.test(m[1])) out.proChosen = true; // Flickering Ward (game.js's attach: the aura's chosenColor)
    if (/\bcan't be blocked except by two or more creatures\b/i.test(m[1])) out.kw.push('menace');
    else if (/\bcan't be blocked$/i.test(m[1])) out.kw.push('unblockable');
    const pt = /\bgets ([+-]\d+)\/([+-]\d+)/i.exec(m[1]);
    if (pt) { out.pow += Number(pt[1]); out.tou += Number(pt[2]); }
    const has = /\bhas (.+)$/i.exec(m[1]);
    // Thornbite Staff: 'Equipped creature has "{2}, {T}: This creature deals 1 damage to any target" and "…"'.
    const quoted = has ? [...has[1].matchAll(/"([^"]+)"/g)].map(q => q[1].replace(/\.$/, '')) : [];
    if (quoted.length) out.lines = [...(out.lines || []), ...quoted];
    if (has) {
      // "ward {2}" (Opp doesn't target it), "protection from creatures" (Spirit Mantle), "annihilator 2" (Eldrazi Conscription: out.n)
      has[1].toLowerCase().replace(/"[^"]*"/g, '').split(/,\s*(?:and\s+)?|\s+and\s+/).map(p => p.trim())
        .forEach(p => {
          const num = /^([a-z ]+?) (\d+)$/.exec(p);
          if (num && NUMBERED.includes(num[1])) { out.n = { ...out.n, [num[1]]: Number(num[2]) }; p = num[1]; }
          const k = /^ward \{\d+\}$/.test(p) ? 'ward' : /^can't be blocked$/.test(p) ? 'unblockable' : protectionKw(p) || p; // My Precious, Brotherhood Regalia: "… and can't be blocked"
          if ((KEYWORDS.includes(k) || /^protection from /.test(k) || k === 'unblockable') && !out.kw.includes(k)) out.kw.push(k);
        });
    }
  }
  return out;
}

// An equipment's equip cost in mana ("Equip {2}", "Equip {1}{W}"), or null when it has none
// (or only one that isn't mana, like "Equip—Pay 3 life"). A plain "Equip" line wins over
// ones like "Equip legendary creature {1}".
function equipCost(oracle) {
  const costs = [];
  for (const raw of String(oracle || '').split('\n')) {
    const m = /^(?:equip|reconfigure)( [a-z ]+?)?\s*(?:[—-]\s*pay\s*)?((?:\{[^}]+\})+)/i.exec(raw.trim()); // Gavel of the Righteous: "Equip—Pay {3} or …"; Razorfield Ripper: "Reconfigure—Pay {2} or …"
    if (m) costs.push({ plain: !m[1], cost: m[2] });
  }
  const pick = costs.find(c => c.plain) || costs[0];
  return pick ? pick.cost : null;
}

// Equip costs that aren't (only) mana: "Equip—Pay 3 life." (Nightmare Lash), "Equip—Sacrifice a creature." (Dissection Tools), "Equip—Discard a card."
// (Murderer's Axe), "Equip—Remove a charge counter from this Equipment." (Sigil of Distinction), "Equip—Pay 1 life for each card in your hand."
// (Hand of Vecna), "Equip—{2}, Pay 2 life." (My Precious). Returns { mana, life, perHand, sacrifice, discard, counter } or null. (app.js pays it.)
function equipAlt(oracle) {
  for (const raw of String(oracle || '').split('\n')) {
    const m = /^equip\s*[—-]\s*(.+?)\.?$/i.exec(raw.trim());
    if (!m) continue;
    const out = {};
    for (const part of m[1].split(/,\s*/)) {
      let c;
      if (/^(?:\{[^}]+\})+$/.test(part)) out.mana = part;
      else if ((c = /^pay (\d+) life$/i.exec(part))) out.life = Number(c[1]);
      else if (/^pay 1 life for each card in your hand$/i.test(part)) out.perHand = true;
      else if ((c = /^sacrifice an? (creature|artifact)$/i.exec(part))) out.sacrifice = c[1].toLowerCase();
      else if (/^discard a card$/i.test(part)) out.discard = true;
      else if ((c = /^remove an? (\w+) counter from this equipment$/i.exec(part))) out.counter = c[1].toLowerCase();
      else return null;
    }
    return out;
  }
  return null;
}
const NUMBER_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 }; // Halo Fountain: "fifteen"
const toNumber = w => (/^\d+$/.test(w) ? Number(w) : NUMBER_WORDS[String(w).toLowerCase()] || 0);

// What an instant or sorcery does, if it's simple enough for Opp to use:
//   { kill: true }                      destroy / exile target creature
//   { damage: n, creature, player }     deals n damage to a creature and/or a player
//   { draw: n }                         draw n cards
// Anything else returns null and Opp never casts it.
function spellEffect(oracle) {
  const text = String(oracle || '').replace(/\([^)]*\)/g, '').trim();
  const first = text.split('\n')[0].trim();
  let m;
  if (/^(destroy|exile) target (creature|nonland permanent|permanent|creature or planeswalker|creature an opponent controls|creature you don't control)\.$/i.test(first)) return { kill: true, exile: /^exile/i.test(first) };
  if ((m = first.match(/^[^.]*?deals (\w+) damage to (any target|target creature or planeswalker|target creature|target player or planeswalker|target opponent or planeswalker|target opponent|each opponent)\.$/i))) {
    const n = toNumber(m[1]);
    if (!n) return null;
    const to = m[2].toLowerCase();
    return { damage: n, creature: /any target|creature/.test(to), player: /any target|player|opponent/.test(to) };
  }
  if ((m = first.match(/^draw (\w+) cards?\.$/i)) && toNumber(m[1])) return { draw: toNumber(m[1]) };
  return null;
}

const front = typeLine => String(typeLine || '').split('//')[0];
const num = v => (/^-?\d+$/.test(String(v)) ? Number(v) : 0); // "*" counts as 0

// A two-faced card's text is kept as "Front name: …\n\nBack name: …" (scryfall.js). Its rules
// are the face that's up: the back once it's flipped (transformed), otherwise the front.
function faceOracle(oracle, name, flipped) {
  const text = String(oracle || '');
  const names = String(name || '').split(' // ');
  if (names.length < 2 || !text.includes('\n\n')) return text;
  const faces = text.split('\n\n').map((face, i) => (names[i] && face.startsWith(`${names[i]}: `) ? face.slice(names[i].length + 2) : face));
  return faces[flipped ? 1 : 0] || faces[0];
}

// Power, toughness and keywords of a creature right now, counters included.
// card is the Scryfall card for your cards, or the facts stored on Opp's cards.
function stats(inst, card) {
  card = card || {};
  let pow;
  let tou;
  // A Restless land that's a creature until end of turn (inst.becomes), a mutated creature with
  // another card on top (a boost's setPT), a token or hand-made card (custom.pt).
  const top = Object.values(inst.boosts || {}).find(b => b && b.setPT);
  // basePT: set by another card (Graaz's 5/3, Goddric's 4/4, Duplicant, Kenrith's Transformation's 3/3 via setPT).
  const ptText = (inst.becomes && inst.becomes.pt) || (top && top.setPT) || inst.basePT || (inst.retype && inst.retype.pt) || (inst.custom && inst.custom.pt);
  const pt = ptText && /^(\S+)\/(\S+)$/.exec(String(ptText).trim());
  if (pt) { pow = num(pt[1]); tou = num(pt[2]); } else { pow = num(card.power); tou = inst.baseTou != null ? inst.baseTou : num(card.toughness); } // baseTou: Tree of Redemption's exchange
  const c = inst.counters || {};
  // Any power/toughness counter: +1/+1, -1/-1, or ones you name like +2/+2 or +1/+0.
  for (const [name, n] of Object.entries(c)) {
    const m = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(String(name).trim());
    if (m && n) { pow += Number(m[1]) * n; tou += Number(m[2]) * n; }
  }
  if (inst.pump) { pow += inst.pump.pow; tou += inst.pump.tou; } // "gets +X/+X until end of turn"
  if (inst.cda && !pt) { pow += inst.cda.pow; tou += inst.cda.tou; } // */* from its own text, see refreshGrants
  if (inst.anthem) { pow += inst.anthem.pow; tou += inst.anthem.tou; } // from lords, see refreshGrants
  // Kenrith's Transformation: it "loses all abilities" (keywords from its auras and counters still count).
  const lost = Object.values(inst.boosts || {}).some(b => b && b.loseAll) || !!(inst.becomes && inst.becomes.loseAll); // Sudden Spoiling: until end of turn (becomes)
  const kw = new Set(lost ? [] : inst.swapText != null ? keywords(inst.swapText) : card.kw || keywords(faceOracle(card.oracle, card.name, inst.flipped) || (inst.custom && inst.custom.text))); // Exchange of Words: swapText
  for (const [name, n] of Object.entries(c)) { const k = n > 0 && counterKw(name); if (k) kw.add(k); }
  // Station: "8+ | Flying, vigilance" once the Spacecraft has that many charge counters.
  if (!lost && c.charge > 0) String(card.oracle || '').split('\n').forEach(l => { const st = /^(\d+)\+\s*\|\s*(.+)$/.exec(l.trim()); if (st && c.charge >= Number(st[1])) keywords(st[2]).forEach(k => kw.add(k)); });
  (inst.granted || []).forEach(k => kw.add(k)); // from lords, see refreshGrants
  (inst.extraKw || []).forEach(k => kw.add(k)); // Wall of Stolen Identity's copy "has defender"
  ((inst.retype && inst.retype.kw) || []).forEach(k => kw.add(k)); // Frodo's lifelink, Kellan's double strike
  (inst.untilNextKw || []).forEach(k => kw.add(k)); // Elspeth, Storm Slayer (game.js's nextTurn clears it)
  ((inst.becomes && inst.becomes.kw) || []).forEach(k => kw.add(k)); // Restless Anchorage's flying
  ((inst.pump && inst.pump.kw) || []).forEach(k => kw.add(k)); // "gain trample until end of turn"
  if (inst.goad && inst.goad.noBlock) kw.add("can't block"); // Taunt from the Rampart: until the goad ends
  // Equipment and auras attached to it.
  for (const b of Object.values(inst.boosts || {})) {
    pow += b.pow || 0;
    tou += b.tou || 0;
    (b.kw || []).forEach(k => kw.add(k));
    if (b.cantAttack) kw.add("can't attack");
    if (b.cantBlock) kw.add("can't block");
  }
  let n = card.n || keywordNumbers(faceOracle(card.oracle, card.name, inst.flipped) || (inst.custom && inst.custom.text));
  // Eldrazi Conscription: "annihilator 2" from an aura
  for (const b of Object.values(inst.boosts || {})) if (b && b.n) { n = { ...n }; Object.entries(b.n).forEach(([k, v]) => { n[k] = (n[k] || 0) + v; }); }
  (inst.lostKw || []).forEach(k => kw.delete(k)); // Archetype of Imagination: "… lose flying and can't have or gain flying" (refreshGrants)
  // Stormtide Leviathan: "Creatures without flying or islandwalk can't attack." (refreshGrants)
  if (inst.attackNeeds && !inst.attackNeeds.some(k => kw.has(k))) kw.add("can't attack");
  return { pow, tou, kw, n, cmc: card.cmc || 0, colors: inst.guildpact ? WUBRG : colorsOf(card), artifact: /\bartifact\b/i.test(front(inst.typeLine)), types: typeWords(inst), ringBearer: !!inst.isRingBearer, token: !!inst.token };
}

// A numbered keyword's number ("Toxic 2" → 2), 1 if it has the keyword some other way (a lord), or 0.
const kwN = (st, k) => (st.kw.has(k) ? (st.n && st.n[k]) || 1 : 0);

// A card's colors: from its mana cost (hybrid counts as both), or its color identity when it
// has no cost (tokens). card is the Scryfall card or Opp's stored facts.
function colorsOf(card) {
  if (Array.isArray(card.colors)) return card.colors;
  const cost = card.manaCost != null ? card.manaCost : card.cost || '';
  const found = G.MANA.filter(k => k !== 'C' && new RegExp(`\\{[^}]*${k}[^}]*\\}`).test(cost));
  return found.length || cost ? found : card.colorIdentity || [];
}

// "Assigns combat damage equal to its toughness rather than its power" (Arcades, Doran) and "can
// attack as though it didn't have defender": given out by grantsOnce as these words in kw.
const TOUGH_DMG = 'toughness damage';
const DEFENDER_ATTACKS = 'defender attacks';
// The combat damage a creature deals: its power, or its toughness with TOUGH_DMG.
const DOUBLE_DMG = 'double damage'; // Gratuitous Violence, given out by grantsOnce
const AS_UNBLOCKED = 'damage as though unblocked'; // Indomitable Might (attachBonus)
const DMG_COUNTERS = 'damage becomes counters'; // Panther Habit, from attachBonus
const DMG_SHRINKS = 'damage takes a counter'; // Unbreathing Horde (staticExtra): the damage is prevented and a +1/+1 counter comes off
const DMG_SHRINK_LINE = /^if (?:this creature|it) would be dealt damage, prevent that damage and remove a \+1\/\+1 counter from it\.?$/i;
const PLUS_DMG = 'damage plus 1'; // Thor, Asgard's Avenger, given out by grantsOnce to your other creatures
const hitOf = st => { const n = (st.kw.has(TOUGH_DMG) ? st.tou : st.pow) * (st.kw.has(DOUBLE_DMG) ? 2 : 1); return n > 0 && st.kw.has(PLUS_DMG) ? n + 1 : n; };
// Thor: "If another source you control would deal damage to an opponent or a permanent an opponent
// controls, it deals that much damage plus 1 instead." How much more a source named src deals (t: its table).
// Heart-Shaped Herb on table t: "If a source an opponent controls would deal damage to you, prevent 1 of that damage." (per source)
// Impact Resonance: the greatest damage dealt by one source this turn (game.bigDamage); Angel of Salvation: a shield on a player (t.preventNext)
const noteDamage = (game, n) => { if (game && n > 0 && !(game.bigDamage && game.bigDamage.turn === game.turn && game.bigDamage.n >= n)) game.bigDamage = { turn: game.turn, n }; };
const shieldTake = (t, n) => { const p = t && t.preventNext; if (!p || p.turn !== t.turn || !(n > 0) || !(p.n > 0)) return n; const k = Math.min(p.n, n); p.n -= k; return n - k; };
const preventsOne = (t, defOf) => (t ? permanents(t).filter(c => oracleLines(c, defOf).some(l => /^if a source an opponent controls would deal damage to you, prevent 1 of that damage\.?$/i.test(l))).length : 0);
const PLUS_ONE = /^if another source you control would deal damage to an opponent or a permanent an opponent controls, it deals that much damage plus 1 instead\.?$/i;
const plusDamage = (t, src, defOf) => (t ? permanents(t).filter(c => !String(src || '').includes(c.name) && oracleLines(c, defOf).some(l => PLUS_ONE.test(l))).length : 0);
// Elspeth's emblem ("Creatures you control get +2/+2 and have flying."), read like a permanent's line.
const emblemsOf = s => (s.emblems || []).map((e, i) => ({ iid: `emblem${i}`, id: null, name: `${e.from} emblem`, typeLine: 'Emblem', custom: { text: e.text }, counters: {} }));

const value = st => hitOf(st) + st.tou + st.kw.size + st.cmc / 2;

// Can this creature be one of the blockers? (Flying needs flying or reach. Menace is about how
// many block, so it's checked with legalBlock.)
// Landwalk: unblockable while the defending player controls a land of that type (forestwalk and a Forest).
const WALKS = { plainswalk: 'plains', islandwalk: 'island', swampwalk: 'swamp', mountainwalk: 'mountain', forestwalk: 'forest', desertwalk: 'desert' };
const walksPast = (attacker, defender) => !!defender && (attacker.kw.has('nonbasic landwalk') && defender.zones.battlefield.some(iid => G.isLand(defender.cards[iid]) && !/\bbasic\b/i.test(defender.cards[iid].typeLine || '')) || Object.entries(WALKS).some(([k, type]) => attacker.kw.has(k)
  && defender.zones.battlefield.some(iid => G.isLand(defender.cards[iid]) && (defender.allBasics || (defender.allIslands && type === 'island') || (defender.allForests && type === 'forest') || new RegExp(`\\b${type}\\b`, 'i').test(defender.cards[iid].typeLine || ''))))); // Stormtide Leviathan (refreshGrants)
// defender: the blocking player's table (for landwalk); optional.
// Fear: only black or artifact creatures block it. Intimidate: only artifact creatures or ones that
// share a color with it. Skulk: not creatures with greater power. Shadow only blocks and is only
// blocked by shadow.
const shares = (a, b) => (a.colors || []).some(k => (b.colors || []).includes(k));
// Protection from each color (or from white, …): creatures of that color can't block it, and
// damage from them is prevented.
const shielded = (x, from) => [...x.kw].some(k => {
  const m = /^protection from (.+)$/.exec(k);
  if (!m) return false;
  // Serra's Emissary: protection from a card type ("creature": every creature in a fight; else the
  // source's types, from.types, when they're known).
  if (CARD_TYPE_CHOICES.includes(m[1])) return m[1] === 'creature' ? from.types == null || from.types.includes('creature') : (from.types || []).includes(m[1]);
  if (m[1] === 'multicolored') return (from.colors || []).length > 1; // Stonecoil Serpent
  if (m[1] === 'ring-bearers') return !!from.ringBearer; // Lord of the Nazgûl
  const mv = /^mv (\d+)$/.exec(m[1]); // Reaver Titan
  if (mv) return (from.cmc || 0) <= Number(mv[1]);
  const mvUp = /^mvup (\d+)$/.exec(m[1]); // Mistmeadow Skulk
  if (mvUp) return (from.cmc || 0) >= Number(mvUp[1]);
  const ty = /^type (\w+)$/.exec(m[1]); // Hungry Lynx's Cats: from Rats
  if (ty) return (from.types || []).includes(ty[1]);
  return m[1] === 'each color' ? (from.colors || []).length > 0 : m[1].split(' ').some(col => (from.colors || []).includes(col));
});
// Defender (unless Arcades lets it attack anyway), or an aura like Arrest on it.
const noAttack = st => (st.kw.has('defender') && !st.kw.has(DEFENDER_ATTACKS)) || st.kw.has("can't attack");
// "Its activated abilities can't be activated" (Arrest): no abilities, mana ones included.
const silenced = inst => Object.values(inst.boosts || {}).some(b => b && b.noAbilities);
// Decayed creatures can't block; "can't be blocked" ones (unblockable) aren't.
// Steel Leaf Champion ("evade power 2": not by creatures with power 2 or less); Graaz ("evade wall").
const evades = (attacker, blocker) => [...attacker.kw].some(k => {
  // Ant-Man ("evade greater power": not by creatures with greater power than it); Speed ("evade lacking haste": only by creatures with haste).
  if (k === 'evade greater power') return blocker.pow > attacker.pow;
  if (k === 'evade token') return !!blocker.token;
  const pu = /^evade powerup (\d+)$/.exec(k); // Daxos: "can't be blocked by creatures with power 3 or greater"
  if (pu) return blocker.pow >= Number(pu[1]); // Duskwatch Hunter: "can't be blocked by tokens"
  const col = /^evade color ([WUBRG])$/.exec(k); // Skrelv, Defector Mite: "can't be blocked by creatures of that color"
  if (col) return (blocker.colors || []).includes(col[1]);
  const lack = /^evade lacking (.+)$/.exec(k);
  if (lack) return !lack[1].split('|').some(k => blocker.kw.has(k)); // Sidar Kondo: "evade lacking flying|reach"
  const tough = /^evade toughness (\d+)$/.exec(k); // Ghost of Ramirez DePietro: "can't be blocked by creatures with toughness 3 or greater"
  if (tough) return blocker.tou >= Number(tough[1]);
  if (k === 'evade nonlegendary') return !((blocker.types || []).includes('legendary') || blocker.legendary); // Midnight Pathlighter
  const only = /^evade non-(\w+)$/.exec(k); // Deluxe Dragster: "can't be blocked except by Vehicles"
  if (only) return !(blocker.types || []).includes(only[1]);
  const m = /^evade (?:power (\d+)|(\w+))$/.exec(k);
  return !!m && (m[1] ? blocker.pow <= Number(m[1]) : (blocker.types || []).includes(m[2]));
});
const canBlock = (blocker, attacker, defender) => !blocker.kw.has("can't block") && !blocker.kw.has('decayed') && !attacker.kw.has('unblockable') && !evades(attacker, blocker)
  && !(blocker.kw.has('blocks only flyers') && !attacker.kw.has('flying')) // Brazen Borrower (staticExtra)
  && ![...blocker.kw].some(k => { const u = /^blocks power under (\d+)$/.exec(k); return u && attacker.pow >= Number(u[1]); }) // Zurgo Bellstriker (staticExtra)
  && !(attacker.kw.has('horsemanship') && !blocker.kw.has('horsemanship')) // Herald of Hoofbeats
  && !(attacker.kw.has('evades smaller') && blocker.pow < attacker.pow) // Elusive Otter (staticExtra)
  && !walksPast(attacker, defender) && !shielded(attacker, blocker)
  && (!attacker.kw.has('flying') || blocker.kw.has('flying') || blocker.kw.has('reach'))
  && (!attacker.kw.has('fear') || blocker.artifact || (blocker.colors || []).includes('B'))
  && (!attacker.kw.has('intimidate') || blocker.artifact || shares(blocker, attacker))
  && (!attacker.kw.has('skulk') || blocker.pow <= attacker.pow)
  && attacker.kw.has('shadow') === blocker.kw.has('shadow');
// Is this number of blockers allowed? Menace needs none or at least two.
// Challenger Troll: "can't be blocked by more than one creature" ('one blocker').
// Troll of Khazad-dûm: "can't be blocked except by three or more creatures" ('three blockers', staticExtra).
const legalBlock = (attacker, n) => (!n || !attacker.kw.has('menace') || n >= 2) && !(n > 1 && attacker.kw.has('one blocker')) && !(n && n < 3 && attacker.kw.has('three blockers'));

// One attacker against its blockers (none, one or more), first strike and double strike included.
// The attacker puts lethal damage on each blocker in order and the rest on the last one, or with
// trample on the player. Deathtouch makes 1 damage lethal.
// Returns { a: { dead, dealt }, b: [{ dead, dealt }], player }, dealt being all the damage it did.
function combat(a, bs) {
  const firstStep = x => x.kw.has('first strike') || x.kw.has('double strike');
  const normalStep = x => !x.kw.has('first strike') || x.kw.has('double strike');
  const blank = () => ({ dmg: 0, dt: false, dead: false, dealt: 0 });
  const A = blank();
  const B = bs.map(blank);
  let player = 0;
  const lethalOn = i => (B[i].dt || B[i].dmg >= bs[i].tou ? 0 : a.kw.has('deathtouch') ? 1 : bs[i].tou - B[i].dmg);
  const check = (x, t) => { if (!x.kw.has('indestructible') && !x.kw.has(DMG_COUNTERS) && !x.kw.has(DMG_SHRINKS) && (t.dmg >= x.tou || t.dt)) t.dead = true; };
  for (const step of [firstStep, normalStep]) {
    const aHits = step(a) && !A.dead && hitOf(a) > 0;
    const bHits = bs.map((b, i) => step(b) && !B[i].dead && hitOf(b) > 0);
    if (aHits) {
      let left = hitOf(a);
      if (!bs.length || a.kw.has(AS_UNBLOCKED)) { player += left; A.dealt += bs.length ? left : 0; } // Indomitable Might: all of it to the player
      else {
        const alive = bs.map((b, i) => i).filter(i => !B[i].dead);
        alive.forEach((i, k) => {
          const n = k === alive.length - 1 && !a.kw.has('trample') ? left : Math.min(left, lethalOn(i));
          if (!n) return;
          left -= n;
          if (shielded(bs[i], a) || bs[i].kw.has(NO_COMBAT_DMG)) return; // assigned, but prevented (Seraph of the Sword)
          B[i].dmg += n;
          if (a.kw.has('deathtouch')) B[i].dt = true;
          A.dealt += n;
        });
        if (a.kw.has('trample')) player += left; // blocked with no blockers left: only trample gets through
      }
      if (!bs.length || a.kw.has('trample')) A.dealt += left;
    }
    bs.forEach((b, i) => {
      if (!bHits[i] || shielded(a, b) || a.kw.has(NO_COMBAT_DMG)) return;
      A.dmg += hitOf(b);
      B[i].dealt += hitOf(b);
      if (b.kw.has('deathtouch')) A.dt = true;
    });
    check(a, A);
    bs.forEach((b, i) => check(b, B[i]));
  }
  return { a: A, b: B, player };
}

// A whole combat: list [{ st, blockers: [{ key, st }] }], one per attacker. A creature blocking more
// than one attacker (Brave the Sands) splits its damage: lethal to each one in turn, the rest to the
// last. The damage it takes adds up over its fights, and whether it dies is only set on its last
// one. Returns combat()'s result for each attacker, in order.
// Before damage, the "becomes blocked" keywords: flanking (each blocker without flanking gets
// -1/-1), bushido N (+N/+N to an attacker that's blocked and to a blocker), rampage N (+N/+N for
// each blocker past the first). Works on copies of the stats.
function blockedStep(list) {
  const pump = (st, p, t) => ({ ...st, pow: st.pow + p, tou: st.tou + t });
  return list.map(x => {
    if (!x.blockers.length) return x;
    const n = x.blockers.length;
    const a = pump(x.st, kwN(x.st, 'bushido') + kwN(x.st, 'rampage') * (n - 1), kwN(x.st, 'bushido') + kwN(x.st, 'rampage') * (n - 1));
    const blockers = x.blockers.map(b => {
      const flank = x.st.kw.has('flanking') && !b.st.kw.has('flanking') ? -1 : 0;
      const bush = kwN(b.st, 'bushido');
      return flank || bush ? { ...b, st: pump(b.st, flank + bush, flank + bush) } : b;
    });
    return { ...x, st: a, blockers };
  });
}

function combatAll(list) {
  list = blockedStep(list);
  const fights = new Map(); // blocker key → indexes of the attackers it blocks
  list.forEach((x, i) => x.blockers.forEach(b => fights.set(b.key, [...(fights.get(b.key) || []), i])));
  const shared = key => fights.get(key).length > 1;
  const powFor = new Map(); // `${key}|${i}` → the shared blocker's damage to attacker i
  for (const [key, idx] of fights) {
    if (idx.length < 2) continue;
    const b = list[idx[0]].blockers.find(y => y.key === key).st;
    let left = Math.max(0, hitOf(b));
    idx.forEach((i, k) => {
      const lethal = b.kw.has('deathtouch') ? 1 : Math.max(0, list[i].st.tou);
      const n = k === idx.length - 1 ? left : Math.min(left, lethal);
      powFor.set(`${key}|${i}`, n);
      left -= n;
    });
  }
  const taken = new Map(); // shared blocker key → { dmg, dt }
  // Its share is already worked out, so it deals that (not its toughness, which is cut down here).
  const asShared = kw => new Set([...kw].filter(k => k !== TOUGH_DMG));
  return list.map((x, i) => {
    const bsts = x.blockers.map(b => (shared(b.key)
      ? { ...b.st, pow: powFor.get(`${b.key}|${i}`), tou: Math.max(1, b.st.tou - (taken.get(b.key) || { dmg: 0 }).dmg), kw: asShared(b.st.kw) }
      : b.st));
    const r = combat(x.st, bsts);
    x.blockers.forEach((b, j) => {
      if (!shared(b.key)) return;
      const t = taken.get(b.key) || { dmg: 0, dt: false };
      t.dmg += r.b[j].dmg;
      t.dt = t.dt || r.b[j].dt;
      taken.set(b.key, t);
      const idx = fights.get(b.key);
      r.b[j].dead = idx[idx.length - 1] === i && !b.st.kw.has('indestructible') && (t.dt || t.dmg >= b.st.tou);
    });
    return r;
  });
}

// How many attackers a creature on table s can block: 1, plus "Each creature you control can block
// an additional creature each combat" (Brave the Sands) or "This creature can block an additional
// creature each combat"; "can block any number of creatures" is no limit (Infinity).
const EXTRA_BLOCK = /^(each creature you control|.+?) can block (any number of creatures|an additional (?:(\w+) )?creatures?)(?: each combat)?\.?$/i;
function blocksAllowed(s, inst, defOf) {
  let n = 1;
  for (const src of permanents(s)) {
    for (const line of oracleLines(src, defOf)) {
      const m = EXTRA_BLOCK.exec(line);
      if (!m || !(/^each creature you control$/i.test(m[1]) || (src === inst && isSelf(m[1], inst)))) continue;
      if (/^any number/i.test(m[2])) return Infinity;
      n += m[3] ? toNumber(m[3]) || 1 : 1;
    }
  }
  return n;
}

// One attacker against one blocker. Returns { a: { dead, dealt }, b: { dead, dealt }, player }.
function fight(a, b) {
  const r = combat(a, [b]);
  return { a: r.a, b: r.b[0], player: r.player };
}
// Two permanents fight (Ezuri's Predation): each deals damage equal to its power to the other.
function fightOn(game, sa, a, sb, b, defOf) {
  const [x, y] = [stats(a, factsOf(a, defOf)), stats(b, factsOf(b, defOf))];
  const hit = (t, c, st, n, dt) => {
    if (n <= 0 || c.zone !== 'battlefield') return;
    creatureDamaged(game, t, c, n, defOf);
    if (!st.kw.has('indestructible') && ((c.damageTaken || 0) >= st.tou || dt)) G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
  };
  hit(sb, b, y, Math.max(0, hitOf(x)), x.kw.has('deathtouch'));
  hit(sa, a, x, Math.max(0, hitOf(y)), y.kw.has('deathtouch'));
  G.log(sa, `${a.name} fought ${b.name}.`);
  fought(game, sa, a, defOf);
  fought(game, sb, b, defOf);
}

// Damage an attacker deals to the player: all of it unblocked, the extra over lethal with trample.
function toPlayer(a, b, result) {
  if (!b) return combat(a, []).player;
  return (result || fight(a, b)).player;
}

const faceTypeOf = inst => { const t = String(inst.typeLine || '').split('//'); return (inst.flipped && t[1]) || t[0]; }; // the face that's up (Tamiyo transformed)
const isPlaneswalker = inst => !inst.faceDown && /\bplaneswalker\b/i.test(faceTypeOf(inst));
// A planeswalker's loyalty: its loyalty counters, or the printed number if it has none yet.
const loyaltyOf = (inst, card) => (inst.counters && inst.counters.loyalty != null ? inst.counters.loyalty : num(card && card.loyalty));

// Combat damage to a planeswalker takes off loyalty. At 0 it dies. Returns true if it died.
function damagePlaneswalker(inst, card, n) {
  const left = loyaltyOf(inst, card) - n;
  inst.counters = Object.assign({}, inst.counters, { loyalty: Math.max(0, left) });
  return left <= 0;
}

// ---------- Opp's table ----------

// The facts Opp needs about each of its cards, stored on the card so they survive saving.
function facts(card) {
  const oracle = faceOracle(card.oracle, card.name, false); // Opp plays the front face
  return {
    cost: card.manaCost || '',
    cmc: card.cmc || 0,
    power: card.power,
    toughness: card.toughness,
    loyalty: card.loyalty,
    kw: keywords(oracle),
    n: keywordNumbers(oracle),
    colors: colorsOf(card),
    spell: /\b(instant|sorcery)\b/i.test(front(card.typeLine)) ? spellEffect(oracle) || counterSpell(oracle) || plainSpell(oracle) : null,
  };
}

// An instant or sorcery runEffect can do all of ("Each opponent loses 3 life.", "Proliferate."): { effect: text }, or null.
// It only reads the text (no table), so each text's answer is kept: Opp's table works it out for every card
// it's made with, and a 100-card deck used to take seconds. A copy goes out, so no card can change another's.
const PLAIN_SPELL_CACHE = new Map();
function plainSpell(oracle) {
  const key = String(oracle || '');
  if (!PLAIN_SPELL_CACHE.has(key)) { if (PLAIN_SPELL_CACHE.size >= 50000) PLAIN_SPELL_CACHE.clear(); PLAIN_SPELL_CACHE.set(key, plainSpell0(key)); }
  const v = PLAIN_SPELL_CACHE.get(key);
  return v && { ...v };
}
function plainSpell0(oracle) {
  const text = String(oracle || '').split('\n').map(l => l.replace(/\([^)]*\)/g, '').trim()).filter(l => l && !keywords(l).length).join(' ');
  if (!text || !canRunAll(text, { hitOpps: true, other: true, target: true })) return null;
  // removal: it destroys, exiles, bounces or burns a target ("Destroy target nonblack creature.")
  const removal = effectParts(text).some(p => { const e = targetEffect(p); return !!e && ['destroy', 'exile', 'bounce', 'damage'].includes(e.action); });
  const wipe = effectParts(text).some(p => CHOOSE_WIPE.test(p) || !!wipeOf(p)); // see wipeGain
  return { effect: text, removal, wipe };
}

// deck: { name, key, rows }, defs: { scryfallId: card }. onDraw: Opp goes second.
function create(deck, defs, opts = {}) {
  const s = G.create(deck, defs, { onDraw: !!opts.onDraw });
  s.opponents = 1; // you
  s.offTurn = true; // until its first turn
  s.log = [];
  for (const inst of Object.values(s.cards)) inst.bot = facts(defs[inst.id] || {});
  G.log(s, `Opp is playing ${deck.name}${s.onDraw ? ' (on the draw)' : ' (on the play)'}.`);
  keepOrMulligan(s);
  const bot = { s, started: false, pending: null };
  if (opts.style && opts.style !== 'balanced' && STYLES.includes(opts.style)) bot.style = opts.style;
  return bot;
}

// Opp's play style (game.bot.style). Balanced is the rules the Simulator's guide describes; the others change
// when it attacks, whether it keeps instant removal for your turn, and which of your spells it counters:
//   aggressive: attacks unless a block kills its creature for nothing, never holds removal (it clears blockers
//     on its own turn, and takes smaller targets), counters only spells with mana value 4 or more.
//   careful: attacks only where no block can kill the attacker, and keeps blockers home when your creatures
//     could take half its life back.
//   controlling: attacks like careful, keeps mana open for a counterspell it holds (removal and wipes still
//     go out), takes smaller targets with removal, counters spells with mana value 2 or more.
const STYLES = ['balanced', 'aggressive', 'careful', 'controlling'];
const styleOf = game => (game && game.bot && STYLES.includes(game.bot.style) ? game.bot.style : 'balanced');

// Keeps 7 with 2 to 5 lands. Otherwise takes one mulligan and puts the worst card on the bottom.
function keepOrMulligan(s) {
  const lands = () => s.zones.hand.filter(iid => G.isLand(s.cards[iid])).length;
  const n = lands();
  if (n >= 2 && n <= 5) return;
  G.takeBackLeylines(s);
  for (const iid of s.zones.hand.splice(0)) {
    s.cards[iid].zone = 'library';
    s.zones.library.push(iid);
  }
  G.shuffleArray(s.zones.library);
  G.drawCards(s, G.drawsTurnOne(s) ? 8 : 7, true);
  s.mulligans = 1;
  const tooMany = lands() > 4;
  const worst = s.zones.hand
    .filter(iid => G.isLand(s.cards[iid]) === tooMany)
    .sort((x, y) => (s.cards[y].bot.cmc || 0) - (s.cards[x].bot.cmc || 0))[0] || s.zones.hand[0];
  G.move(s, worst, 'library', { bottom: true });
  G.log(s, `Opp mulliganed (${n} land${n === 1 ? '' : 's'} in the first hand) and put a card on the bottom.`);
  G.beginLeylines(s);
}

const botStats = inst => stats(inst, inst.bot);
const creatures = (s, pred) => s.zones.battlefield.map(iid => s.cards[iid]).filter(c => G.isCreature(c) && !c.faceDown && !c.phasedOut && (!pred || pred(c))); // phased out (Teferi's Protection): not there
const sick = (s, inst, st) => inst.enteredTurn === s.turn && !st.kw.has('haste');

// Runs an action on Opp's table with the real life totals: Opp's own life is game.oppLife,
// and "each opponent loses" on Opp's table is you. Inside one, another just runs (the totals are
// already on Opp's table), and addLife changes them there.
let oppDepth = 0;
function onOpp(game, fn) {
  const s = game.bot.s;
  if (oppDepth) return fn(s);
  s.life = game.oppLife;
  s.oppLife = game.life;
  oppDepth++;
  let out;
  try { out = fn(s); } finally { oppDepth--; }
  game.oppLife = s.life;
  game.life = s.oppLife;
  delete s.oppHits;
  delete s.notice;
  return out;
}
// Changes your life (who 'you') or Opp's ('opp') by n, even in the middle of onOpp.
function addLife(game, who, n) {
  const s = game.bot && game.bot.s;
  if (oppDepth && s) {
    if (who === 'opp') s.life += n;
    else s.oppLife += n;
  } else if (who === 'opp') game.oppLife += n;
  else game.life += n;
}
const lifeOf = (game, who) => {
  const s = game.bot && game.bot.s;
  if (oppDepth && s) return who === 'opp' ? s.life : s.oppLife;
  return who === 'opp' ? game.oppLife : game.life;
};

// Can Opp pay this cost right now? Tries it on a copy so nothing is tapped.
function affordable(s, cost, tax, spell = null) {
  if (/\{X\}/i.test(cost)) return false;
  const copy = JSON.parse(JSON.stringify({ zones: s.zones, cards: s.cards, mana: s.mana, turn: s.turn, life: 0, oppLife: 0, log: [] }));
  return !!G.autoPay(copy, cost, tax, spell);
}

// Picks the land that adds a color Opp's hand needs and doesn't have yet; untapped ones first.
// Conduit of Worlds: "You may play lands from your graveyard."
const LANDS_FROM_GRAVE = /^you may play lands from your graveyard\.?$/i;
// Serra Paragon: "Once during each of your turns, you may play a land from your graveyard or cast a permanent spell with mana value 3 or less
// from your graveyard. If you do, it gains "When this permanent is put into a graveyard from the battlefield, exile it and you gain 2 life.""
// (s.paragonTurn: used this turn; cardMoved marks it)
const PARAGON = /^once during each of your turns, you may play a land from your graveyard or cast a permanent spell with mana value (\d+) or less from your graveyard\./i;
const paragonMax = (s, defOf) => { if (s.offTurn || s.paragonTurn === s.turn) return -1; const m = permanents(s).map(c => oracleLines(c, defOf || (() => null)).map(l => PARAGON.exec(l)).find(Boolean)).find(Boolean); return m ? Number(m[1]) : -1; };
const paragonFits = (s, inst, defOf) => { const n = paragonMax(s, defOf); return n >= 0 && !!inst && (G.isLand(inst) || (!/\b(instant|sorcery)\b/i.test(front(inst.typeLine)) && cmcOfInst(inst, defOf || (() => null)) <= n)); };
// Muldrotha, the Gravetide: "During each of your turns, you may play a land and cast a permanent spell of each permanent type from your
// graveyard." The types the card could still use this turn (s.muldrotha: the ones used; cardMoved marks them).
const MULDROTHA = /^during each of your turns, you may play a land and cast a permanent spell of each permanent type from your graveyard\.?$/i;
const PERM_TYPES = ['artifact', 'creature', 'enchantment', 'land', 'planeswalker', 'battle'];
const muldrothaTypes = (s, inst, defOf) => {
  if (s.offTurn || !inst || !permanents(s).some(c => oracleLines(c, defOf || (() => null)).some(l => MULDROTHA.test(l)))) return [];
  const used = s.muldrotha && s.muldrotha.turn === s.turn ? s.muldrotha.types : [];
  return PERM_TYPES.filter(t => isA(inst, t) && !used.includes(t));
};
const landsFromGrave = (s, defOf, inst = null) => s.willTurn === s.turn || paragonMax(s, defOf) >= 0 || muldrothaTypes(s, { typeLine: 'Land' }, defOf).length > 0
  || permanents(s).some(c => oracleLines(c, defOf || (() => null)).some(l => LANDS_FROM_GRAVE.test(l)))
  || (!!inst && isDesert(inst, s, defOf) && permanents(s).some(c => oracleLines(c, defOf || (() => null)).some(l => NEAR.HAZEZON.test(l)))) // Hazezon: Deserts
  || (!!inst && isA(inst, 'forest') && permanents(s).some(c => oracleLines(c, defOf || (() => null)).some(l => NEAR.TITANIA.test(l)))) // Titania: Forests
  || (!!inst && inst.surveiledTurn === s.turn && permanents(s).some(c => oracleLines(c, defOf || (() => null)).some(l => NEAR.DUSKMANTLE.test(l)))); // Eye of Duskmantle
// Verge Rangers: "As long as an opponent controls more lands than you, you may play lands from the top of your library."
const VERGE = /^as long as an opponent controls more lands than you, you may play lands from the top of your library\.?$/i;
const LANDS_FROM_TOP = /^you may play lands from the top of your library\.?$/i;
const landsFromTop = (s, defOf) => permanents(s).some(c => oracleLines(c, defOf || lastDefOf).some(l => LANDS_FROM_TOP.test(l) || NEAR.MULTIVERSE_TOP.test(l) || (c.attachedTo && NEAR.REALITY_CHIP.test(l)) || (FORTUNE.test(l) && s.spellTurn === s.turn)))
  || (permanents(s).some(c => oracleLines(c, defOf || lastDefOf).some(l => VERGE.test(l)))
  && lastTables.some(t => t !== s && t.zones && permanents(t).filter(G.isLand).length > permanents(s).filter(G.isLand).length));
function playLand(s) {
  if (s.landPlayed) return;
  const fromGrave = s.zones.graveyard.filter(iid => G.isLand(s.cards[iid]) && landsFromGrave(s, undefined, s.cards[iid]));
  const top = s.zones.library[0];
  const fromTop = top && G.isLand(s.cards[top]) && landsFromTop(s) ? [top] : [];
  const lands = [...s.zones.hand.filter(iid => G.isLand(s.cards[iid])), ...fromGrave, ...fromTop];
  if (!lands.length) return;
  const have = new Set(G.MANA.filter(k => G.available(s).byColor[k]));
  const wanted = new Set();
  s.zones.hand.forEach(iid => (s.cards[iid].bot.cost.match(/[WUBRG]/g) || []).forEach(k => wanted.add(k)));
  const score = iid => {
    const inst = s.cards[iid];
    const makes = G.producesOf(inst);
    return makes.filter(k => wanted.has(k) && !have.has(k)).length * 3 + (makes.length ? 1 : 0) - (inst.entersTapped ? 2 : 0);
  };
  const pick = lands.sort((a, b) => score(b) - score(a))[0];
  const graveLand = s.cards[pick].zone === 'graveyard';
  const topLand = s.cards[pick].zone === 'library';
  G.move(s, pick, 'battlefield');
  if (graveLand) { s.landPlayed = true; G.log(s, `Played ${s.cards[pick].name} from the graveyard.`); }
  if (topLand) { s.landPlayed = true; G.log(s, `Played ${s.cards[pick].name} from the top of its library.`); }
  // "As this land enters, you may pay 3 life. If you don't, it enters tapped.": Opp pays while it has more than 10.
  const et = s.cards[pick].entersTapped;
  if (et && et.payLife) {
    if (s.life - et.payLife > 10) { s.life -= et.payLife; G.log(s, `Opp paid ${et.payLife} life so ${s.cards[pick].name} entered untapped.`); }
    else s.cards[pick].tapped = true;
  }
}

// Opp's fetch lands ("{T}, Pay 1 life, Sacrifice this land: Search your library for a Mountain or
// Plains card, put it onto the battlefield, then shuffle") and Evolving Wilds: used right away,
// when it can pay and keeps more than 5 life.
function crackFetches(game, defOf) {
  const s = game.bot.s;
  for (const inst of permanents(s).filter(c => G.isLand(c) && !c.tapped)) {
    const ab = activatedAbilities(inst, defOf).find(a => a.sacrifice && !a.discard && !a.remove && searchSpec(effectParts(a.effect)[0]));
    if (!ab || (ab.life && game.oppLife - ab.life <= 5) || (ab.mana && !affordable(s, ab.mana, 0))) continue;
    if (ab.mana) onOpp(game, () => G.autoPay(s, ab.mana));
    if (ab.life) game.oppLife -= ab.life;
    G.move(s, inst.iid, 'graveyard');
    runFor(game, s, inst, ab.effect, 'activated', null, defOf);
  }
}

// Opp's best target among your creatures for removal: the most valuable one it can hit.
function bestTarget(you, maxToughness) {
  return you
    .filter(c => !c.st.kw.has('hexproof') && !c.st.kw.has('shroud') && !c.st.kw.has('ward')) // Opp doesn't pay ward costs
    .filter(c => maxToughness == null || (c.st.tou <= maxToughness && !c.st.kw.has('indestructible')))
    .sort((a, b) => value(b.st) - value(a.st))[0] || null;
}

// Your creatures with their stats. defOf(id) gives the Scryfall card.
function yourCreatures(game, defOf) {
  return creatures(game).map(inst => ({ inst, st: stats(inst, defOf(inst.id)) }));
}

const oracleOf = defOf => inst => oracleText(inst, defOf);

// Opp's most common creature type, for "choose a creature type".
// choices: the only types it may name (Eclipsed Realms' eight), else any.
function commonType(s, choices = null) {
  const counts = {};
  if (choices) choices.forEach(t => { counts[t] = 0; });
  for (const inst of Object.values(s.cards)) {
    if (!G.isCreature(inst)) continue;
    (front(inst.typeLine).split('—')[1] || '').split(/\s+/).filter(t => t && (!choices || choices.includes(t))).forEach(t => { counts[t] = (counts[t] || 0) + 1; });
  }
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || null;
}

// When you play against Opp in the app, it can wait for your answer to its spells and holds some
// instants for your turn. responder(game, inst) says whether you could answer this spell (you have
// an instant you can pay for); app.js sets it. Without one (tests, automatic games) nothing waits.
let responder = null;
const setResponder = fn => { responder = fn; };
const getResponder = () => responder;

const isInstantSpeed = (inst, defOf) => /\binstant\b/i.test(front(inst.typeLine)) || /^flash\b/im.test(oracleText(inst, defOf));

// Removal and creature burn Opp saves for your turn (on an attacker, or at your end step) when
// it can answer you (game.bot.respond). Counterspells only ever answer your spells.
const heldForYourTurn = (game, inst) => !!game.bot.respond && styleOf(game) !== 'aggressive' && /\binstant\b/i.test(front(inst.typeLine)) && !!inst.bot.spell
  && !!(inst.bot.spell.kill || (inst.bot.spell.damage && inst.bot.spell.creature) || inst.bot.spell.removal);

// The first thing Opp would hit with a removal effect ({ inst, st, s } or { player }), or null.
const removalPick = (game, src, text, defOf) => {
  for (const part of effectParts(text)) {
    const eff = targetEffect(part);
    if (eff && ['destroy', 'exile', 'bounce', 'damage'].includes(eff.action)) return oppTarget(game, src, eff, defOf, true);
  }
  return null;
};

// Can Opp find a target for every targeted part of this effect?
const oppCanTargetAll = (game, src, text, defOf) => effectParts(text).every(part => {
  const eff = targetEffect(part);
  return !eff || !!oppTarget(game, src, eff, defOf, true);
});

// The spells Opp could cast right now, best first: [{ iid, inst, zone, tax, target, priority }].
// moment: 'main' (its own turn), or on your turn 'attack' (attackers: your attacking creatures,
// [{ inst, st }]) or 'end' (your end step: removal on your best creature, card draw).
function castOptions(game, defOf, moment = 'main', attackers = null) {
  const s = game.bot.s;
  const you = moment === 'attack' ? attackers || [] : yourCreatures(game, defOf);
  const options = [];
  const keepOpen = moment === 'main' ? keepOpenFor(game) : 0;
  // Thalia and the like, on either table.
  const taxes = [{ rules: tableRules(s, defOf), own: true }, { rules: tableRules(game, defOf), own: false }];
  for (const zone of moment === 'main' ? ['command', 'hand', 'graveyard', 'library', 'exile'] : ['hand']) {
    for (const iid of zone === 'library' ? s.zones.library.slice(0, 1) : s.zones[zone]) {
      const inst = s.cards[iid];
      const f = inst.bot;
      if (!f) continue;
      if (zone === 'graveyard' && !graveCast(s, inst, defOf) && !mayhemOk(s, inst, defOf) && !escapeOk(s, inst, defOf) && !flashbackOf(inst, defOf)) continue; // Ebondeath, Dracolich; mayhem; escape; flashback
      if (zone === 'exile' && !inst.playable) continue; // Expressive Iteration, Klaw, Moonstone: cards it may play from exile
      if (zone === 'library' && (!f || !topCastable(s, inst, defOf))) continue; // Thundermane Dragon
      if (castTooEarly(s, inst, defOf)) continue; // Serra Avenger
      if (!oppMayCast(game, defOf, zone, inst)) continue; // Silence, Grand Abolisher, Drannith Magistrate, Hope of Ghirapur
      if (s.noGraveCast && (zone === 'graveyard' || zone === 'exile') && !G.isCreature(inst)) continue; // Soulless Jailer
      if (!G.isCreature(inst) && (winnows(game, DOVESCAPE, defOf) || winnows(s, DOVESCAPE, defOf))) continue; // it would only be countered
      const type = front(inst.typeLine);
      if (G.isLand(inst) || /\bbattle\b/i.test(type)) continue;
      // A planeswalker: on its main phase, when it can use one of its loyalty abilities right away (oppLoyalty).
      if (/\bplaneswalker\b/i.test(type) && (moment !== 'main' || !oppWalkerUsable(game, inst, defOf))) continue;
      // An Aura: on its main phase, when there's a creature to put it on (oppAuraPlan).
      const auraPlan = /\baura\b/i.test(type) ? (moment === 'main' ? oppAuraPlan(game, inst, you, defOf) : null) : undefined;
      if (auraPlan === null) continue;
      const isSpell = /\b(instant|sorcery)\b/i.test(type);
      if (isSpell && !f.spell) continue;
      if (!isSpell && !/\b(creature|artifact|enchantment|planeswalker)\b/i.test(type)) continue;
      if (f.spell && f.spell.counter) continue; // only in answer to your spell (oppCounters)
      if (moment !== 'main' && (!isInstantSpeed(inst, defOf) || !f.spell || !(f.spell.kill || f.spell.damage || f.spell.removal || (moment === 'end' && f.spell.draw)))) continue;
      const tax = (zone === 'command' ? (inst.castCount || 0) * 2 : 0) + spellTax(taxes, inst, defOf);
      const raw = oppCost(s, inst, zone, defOf);
      const less = tax - G.discount(s, inst, oracleOf(defOf)) - selfDiscount(s, inst, defOf, game);
      // A spell with {X}: the biggest X Opp can pay (and at least 1).
      const x = /\{X\}/i.test(raw) ? oppX(s, raw, less, inst) : null;
      if (x === 0 || (x == null && !affordable(s, raw, less, inst))) continue;
      // Void Winnower (yours): "Your opponents can't cast spells with even mana values." (X counts)
      if (winnows(game, WINNOW_CAST, defOf) && (cmcOfInst(inst, defOf) + (x || 0) * ((raw.match(/\{X\}/gi) || []).length)) % 2 === 0) continue;
      let target = auraPlan && auraPlan.target ? auraPlan.target : null;
      let priority = f.cmc + (x || 0) + (G.isCreature(inst) ? 0.5 : 0) + (auraPlan ? auraPlan.priority : 0);
      const held = moment === 'main' && heldForYourTurn(game, inst);
      if (f.spell && f.spell.kill) {
        if (held) continue;
        target = bestTarget(you);
        if (!target || value(target.st) < killBar(game, moment)) continue;
        priority += 10;
      } else if (f.spell && f.spell.damage) {
        const n = f.spell.damage;
        target = f.spell.creature && !held ? bestTarget(you, n) : null;
        // At you only when it's lethal, or you're low and there's no creature worth it (and you don't have hexproof).
        if (f.spell.player && moment !== 'attack' && !playerShielded(game, 'you', defOf) && (game.life <= n || (!target && game.life <= 10 && !held))) target = 'face';
        if (!target) continue;
        priority += target === 'face' ? (game.life <= n ? 20 : -5) : 8;
      } else if (f.spell && f.spell.effect) {
        if (held || !oppCanTargetAll(game, inst, f.spell.effect, defOf)) continue;
        // A board wipe only when it takes clearly more from you than from Opp.
        if (f.spell.wipe) {
          if (wipeGain(game, f.spell.effect, defOf) < 4) continue;
          priority += 10;
        }
        // On your turn: only on an attacker worth it (when you attack), or your best creature (end step).
        if (moment !== 'main' && f.spell.removal) {
          const hit = removalPick(game, inst, f.spell.effect, defOf);
          if (!hit || !hit.inst || value(hit.st) < killBar(game, moment)) continue;
          if (moment === 'attack' && !you.some(a => a.inst === hit.inst)) continue;
          priority += 10;
        }
      }
      // Controlling: on its own turn it keeps mana open for a counterspell in hand (removal and wipes still go out).
      if (moment === 'main' && keepOpen && !(f.spell && (f.spell.kill || f.spell.removal || f.spell.wipe || f.spell.damage)) && cmcOfInst(inst, defOf) + (x || 0) > G.available(s).total - keepOpen) continue;
      options.push({ iid, inst, zone, tax, target, priority, x });
    }
  }
  return options.sort((a, b) => b.priority - a.priority);
}
// How good a creature of yours must be (value) for Opp's removal: 3 on an attacker, 4 otherwise; less for aggressive
// (it doesn't wait for your turn) and controlling.
const killBar = (game, moment) => (moment === 'attack' ? 3 : 4) - ({ aggressive: 2, controlling: 1 }[styleOf(game)] || 0);
// Controlling Opp's mana to keep open: what its cheapest counterspell in hand costs (0 when it has none or isn't controlling).
function keepOpenFor(game) {
  if (styleOf(game) !== 'controlling') return 0;
  const s = game.bot.s;
  const costs = s.zones.hand.map(iid => s.cards[iid]).filter(c => c.bot && c.bot.spell && c.bot.spell.counter).map(c => c.bot.cmc || 0);
  return costs.length ? Math.min(...costs) : 0;
}
// The biggest X (up to 20) that Opp's mana pays for in cost ({X}{X}: each one), or 0.
const withX = (cost, x) => String(cost).replace(/\{X\}/gi, `{${x}}`);
function oppX(s, cost, tax, spell) {
  let lo = 0; // paid for
  let hi = Math.min(20, G.available(s).total + Object.values(s.mana || {}).reduce((k, v) => k + (v || 0), 0)) + 1; // not paid for
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (affordable(s, withX(cost, mid), tax, spell)) lo = mid; else hi = mid;
  }
  return lo;
}

// Casts one spell if it can: removal when there's a good target, otherwise the most expensive
// thing it can afford. Returns true if it cast something, or 'wait' if the spell is on the stack
// waiting for your answer (s.stack; resolveStack finishes it).
function castOne(game, defOf, notes, moment = 'main', attackers = null) {
  const s = game.bot.s;
  const pick = castOptions(game, defOf, moment, attackers)[0];
  if (!pick) return false;
  const { iid, inst, zone, tax, target, x } = pick;
  if (x) inst.xValue = x;
  const paidFor = onOpp(game, () => G.autoPay(s, x ? withX(oppCost(s, inst, zone, defOf), x) : oppCost(s, inst, zone, defOf), tax - G.discount(s, inst, oracleOf(defOf)) - selfDiscount(s, inst, defOf, game), inst));
  if (paidFor) inst.artifactMana = paidFor.artifactMana || 0; // Coin of Mastery (creatureEntered)
  if (zone === 'exile' && inst.playable && inst.playable.free) inst.freeCast = true;
  // Escape from the graveyard: exile its cheapest other cards there too.
  if (zone === 'graveyard' && !graveCast(s, inst, defOf) && !mayhemOk(s, inst, defOf) && escapeOk(s, inst, defOf)) {
    const n = escapeOf(inst, defOf).exile;
    s.zones.graveyard.filter(i => i !== iid).sort((a, b) => cmcOfInst(s.cards[a], defOf) - cmcOfInst(s.cards[b], defOf)).slice(0, n).forEach(i => G.move(s, i, 'exile'));
    inst.escaped = true;
    G.log(s, `Opp cast ${inst.name} with escape (exiled ${n} other cards).`);
  }
  // Flashback: exiled after it resolves (and Deep Analysis's life).
  if (zone === 'graveyard' && !graveCast(s, inst, defOf) && !mayhemOk(s, inst, defOf) && !escapeOk(s, inst, defOf) && flashbackOf(inst, defOf)) {
    inst.castAftermath = true;
    s.life -= flashbackLife(inst, defOf);
    G.log(s, `Opp cast ${inst.name} with flashback.`);
  }
  // Dragon Man from the graveyard: discard its worst card too.
  if (zone === 'graveyard' && kotisOk(s, inst, defOf) && inst.graveOkTurn !== s.turn && !paragonFits(s, inst, defOf) && !muldrothaTypes(s, inst, defOf).length) payKotis(s, inst, defOf); // Kotis
  if (zone === 'graveyard' && broodOk(s, inst, defOf) && !graveCast(s, inst, defOf, true)) payBrood(s, inst, defOf); // Exploration Broodship
  if (zone === 'graveyard' && graveDiscards(inst, defOf) && inst.graveOkTurn !== s.turn) { const w = graveDiscards(inst, defOf) === 'land' ? s.zones.hand.find(iid => G.isLand(s.cards[iid])) : worstInHand(s); if (w) { G.move(s, w, 'graveyard'); G.log(s, `Opp discarded ${s.cards[w].name} to cast ${inst.name} from its graveyard.`); } }
  if (moment === 'main' && responder && responder(game, inst)) {
    s.zones[zone].splice(s.zones[zone].indexOf(iid), 1);
    inst.zone = 'stack';
    s.stack = { iid, from: zone, target: target === 'face' ? 'face' : target ? target.inst.iid : null };
    const aim = target === 'face' ? ' at you' : target ? ` on your ${target.inst.name}` : '';
    G.log(s, `Opp is casting ${inst.name}${aim}.`);
    notes.push(`is casting ${inst.name}${aim}`);
    return 'wait';
  }
  resolveCast(game, defOf, inst, target, notes);
  if (zone === 'library') topHaste(inst);
  return true;
}

// Opp's spell on the stack resolves (unless its target is gone).
function resolveStack(game, defOf, notes = []) {
  const s = game.bot.s;
  const st = s.stack;
  delete s.stack;
  const inst = st && s.cards[st.iid];
  if (!inst || inst.zone !== 'stack') return;
  inst.zone = st.from; // back where it came from, so moving it works as usual
  s.zones[st.from].push(inst.iid);
  if (st.redirect) return redirectedCast(game, s, inst, st, defOf, notes);
  let target = null;
  if (st.target === 'face') target = 'face';
  else if (st.target) {
    const t = game.cards[st.target];
    if (!t || t.zone !== 'battlefield') {
      G.log(s, `Opp's ${inst.name} has no target any more, so it does nothing.`);
      G.move(s, inst.iid, 'graveyard', { countered: true }); // fizzled: not a discard
      return;
    }
    target = { inst: t, st: stats(t, defOf(t.id)) };
  }
  resolveCast(game, defOf, inst, target, notes, true);
  if (st.from === 'library') topHaste(inst);
}

// Deflecting Swat: Opp's spell that was aimed at you or yours hits Opp's side instead: its best creature that it can kill, or Opp itself.
function redirectedCast(game, s, inst, st, defOf, notes) {
  const f = inst.bot || {};
  const spell = f.spell || {};
  const defOfC = c => factsOf(c, defOf);
  const best = list => list.sort((a, b) => value(stats(b, defOfC(b))) - value(stats(a, defOfC(a))))[0];
  let what = 'did nothing';
  if (spell.kill) {
    const pick = best(creatures(s, c => !stats(c, defOfC(c)).kw.has('indestructible')));
    if (pick) { G.move(s, pick.iid, pick.commander ? 'command' : spell.exile ? 'exile' : 'graveyard'); what = `hit Opp's own ${pick.name}`; }
  } else if (spell.damage) {
    const pick = st.target !== 'face' && best(creatures(s, c => stats(c, defOfC(c)).tou <= spell.damage && !stats(c, defOfC(c)).kw.has('indestructible')));
    if (pick) { G.move(s, pick.iid, pick.commander ? 'command' : 'graveyard'); what = `killed Opp's own ${pick.name}`; }
    else { addLife(game, 'opp', -spell.damage); what = `dealt ${spell.damage} damage to Opp`; }
  }
  G.log(s, `Opp's ${inst.name} was redirected and ${what}.`);
  notes.push(`cast ${inst.name}, which was redirected`);
  spellCast(game, s, inst, defOf, null);
  if (inst.zone !== 'graveyard') G.move(s, inst.iid, inst.commander && inst.zone === 'command' ? 'command' : 'graveyard');
}

// Your counterspell answers Opp's spell on the stack: it goes to the graveyard (a commander to the
// command zone, its tax counted). Returns its name, or null if nothing was waiting.
function counterStack(game) {
  const s = game.bot && game.bot.s;
  const st = s && s.stack;
  const inst = st && s.cards[st.iid];
  if (!inst) return null;
  permanents(game).forEach(w => { const lm = oracleLines(w, lastDefOf || (() => null)).map(l => NEAR.LULLMAGE.exec(l)).find(Boolean); if (lm) runEffect(game, lm[1], { self: w, defOf: lastDefOf }); }); // Lullmage Mentor
  permanents(game).filter(w => oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.BARAL.test(l))).forEach(() => { G.drawCards(game, 1); const w = worstInHand(game); if (w) G.move(game, w, 'graveyard'); }); // Baral
  delete s.stack;
  inst.zone = st.from;
  s.zones[st.from].push(inst.iid);
  if (st.from === 'command') inst.castCount = (inst.castCount || 0) + 1;
  else G.move(s, inst.iid, 'graveyard', { countered: true }); // not a discard
  if (st.from !== 'command' && permanents(game).some(w => oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.GUILE.test(l)))) { const mine = takeCard(s, inst.iid, game, 'graveyard', { quiet: true, defOf: lastDefOf }); if (mine) { G.move(game, mine.iid, 'exile'); mine.playable = { forever: true, free: true }; G.log(game, `Guile: ${mine.name} was exiled instead; you may play it for free.`); } } // Guile
  G.log(s, `Opp's ${inst.name} was countered.`);
  return inst.name;
}

// Dovescape (anyone's): "Whenever a player casts a noncreature spell, counter that spell. That player creates X 1/1 white and blue Bird
// creature tokens with flying, where X is the spell's mana value." Table s cast inst (not yet resolved; a commander stays in the command
// zone, anything else goes to the graveyard; move false: the caller moves it). Returns true if it was countered. Yours: app.js's casting hook.
const DOVESCAPE = /^whenever a player casts a noncreature spell, counter that spell\. that player creates x 1\/1 white and blue bird creature tokens with flying, where x is the spell's mana value\.?$/i;
function doveCounter(game, s, inst, defOf, move = true) {
  if (!inst || G.isCreature(inst) || G.isLand(inst) || inst.faceDown) return false;
  const doves = [game, game.bot && game.bot.s].filter(Boolean).flatMap(t => permanents(t)).filter(c => c !== inst && oracleLines(c, defOf).some(l => DOVESCAPE.test(l)));
  if (!doves.length || oracleLines(inst, defOf).some(l => /^this spell can't be countered\.?$/i.test(l))) return false;
  const mv = cmcOfInst(inst, defOf) + (inst.xValue || 0) * (String(factsOf(inst, defOf).manaCost || '').match(/\{X\}/gi) || []).length;
  if (move && inst.zone === 'command') inst.castCount = (inst.castCount || 0) + 1;
  else if (move && inst.zone === 'battlefield') G.move(s, inst.iid, inst.commander ? 'command' : 'graveyard');
  else if (move) { // from its hand (or graveyard, exile): not a discard
    const list = s.zones[inst.zone] || [];
    if (list.includes(inst.iid)) list.splice(list.indexOf(inst.iid), 1);
    inst.zone = 'graveyard';
    s.zones.graveyard.push(inst.iid);
  }
  G.log(s, `${inst.name} was countered by Dovescape.`);
  doves.forEach(() => { if (mv > 0) triggerTokens(s, { name: 'Dovescape', bot: s === game ? undefined : {} }, `create ${mv} 1/1 white and blue Bird creature tokens with flying`, 'effect'); });
  return true;
}

// What happens when Opp's spell resolves. noted: its "cast …" note was already added.
function resolveCast(game, defOf, inst, target, notes, noted) {
  const s = game.bot.s;
  const iid = inst.iid;
  const f = inst.bot;
  const note = text => { if (!noted) notes.push(text); };
  if (doveCounter(game, s, inst, defOf)) { note(`cast ${inst.name}, which Dovescape countered`); return; }
  if (!f.spell && G.isAura(inst)) return castOppAura(game, defOf, inst, target, note);
  if (!f.spell) {
    onOpp(game, () => G.move(s, iid, 'battlefield', inst.zone === 'graveyard' ? { cast: true } : {}));
    spellCast(game, s, inst, defOf, null); // prowess, "whenever you cast", cascade
    if (G.choosesType(oracleOf(defOf)(inst))) {
      inst.chosenType = commonType(s, G.typeChoices(oracleOf(defOf)(inst)));
      if (inst.chosenType) G.log(s, `Chose ${inst.chosenType} for ${inst.name}.`);
    }
    // "When this enters, each player discards a card": Opp drops its worst; you're asked to pick yours.
    const d = G.enterDiscard(inst.name, oracleOf(defOf)(inst));
    if (d && d.you) oppDiscards(game, d.you, d.random, inst.name);
    if (d && d.opp) youDiscard(game, d.opp, d.random, `Opp's ${inst.name}`);
    note(`cast ${inst.name}`);
    return;
  }
  if (f.spell.kill) {
    G.log(s, `Cast ${inst.name} on your ${target.inst.name}.`);
    if (f.spell.exile || !regenerates(game, target.inst, defOf, false)) moveYours(game, target.inst, f.spell.exile ? 'exile' : 'graveyard');
    note(`cast ${inst.name} on your ${target.inst.name}`);
  } else if (f.spell.damage) {
    if (target === 'face') {
      game.life -= f.spell.damage;
      G.log(s, `Cast ${inst.name}: ${f.spell.damage} damage to you.`);
      dealtDamage(game, f.spell.damage, defOf);
      note(`cast ${inst.name} for ${f.spell.damage} damage to you`);
    } else {
      G.log(s, `Cast ${inst.name}: ${f.spell.damage} damage to your ${target.inst.name}.`);
      if (!regenerates(game, target.inst, defOf, false)) moveYours(game, target.inst, 'graveyard');
      note(`cast ${inst.name} on your ${target.inst.name}`);
    }
  } else if (f.spell.draw) {
    G.log(s, `Cast ${inst.name} and drew ${f.spell.draw}.`);
    G.drawCards(s, f.spell.draw, true);
    note(`cast ${inst.name}`);
  } else if (f.spell.effect) {
    runFor(game, s, inst, fillX(f.spell.effect, inst, defOf), 'cast', null, defOf);
    note(`cast ${inst.name}`);
  }
  spellCast(game, s, inst, defOf, null);
  if (inst.zone !== 'graveyard') G.move(s, iid, 'graveyard');
}

// You cast a spell: Opp may counter it with a counterspell from its hand, if it can pay and the
// spell is worth it (mana value 3 or more, or your commander). "Unless its controller pays {N}"
// is paid for you when your untapped mana can. Returns true if your spell is countered.
function oppCounters(game, spell, defOf) {
  if (!game.bot || !game.bot.respond || !spell || spell.faceDown) return false;
  if (permanents(game).some(w => oracleLines(w, defOf).some(l => NEAR.TEFERI_SORCERY.test(l)))) return false; // Teferi, Mage of Zhalfir
  if (!G.isCreature(spell) && permanents(game).some(w => oracleLines(w, defOf).some(l => NEAR.GEIST_NO_COUNTER.test(l)))) return false; // Benevolent Geist
  if (/\b(instant|sorcery)\b/i.test(front(spell.typeLine || '')) && permanents(game).some(w => oracleLines(w, defOf).some(l => NEAR.SAMUT_SPLIT.test(l) || NEAR.FINAL_WORD.test(l)))) return false; // Samut, Sphinx of the Final Word
  if (permanents(game).some(w => oracleLines(w, defOf).some(l => { const th = NEAR.THRYX.exec(l); return th && ((defOf(spell.id) || {}).cmc || 0) >= Number(th[1]); }))) return false; // Thryx
  const s = game.bot.s;
  const cmc = (defOf(spell.id) || {}).cmc || 0;
  // Mistrise Village, Boseiju: your next spell (of that kind) this turn can't be countered.
  const nc = game.noCounter;
  if (nc && nc.turn === game.turn && spellFits(spell, nc.what, defOf)) { delete game.noCounter; return false; }
  if (game.noCounterTurn && game.noCounterTurn.turn === game.turn && spellFits(spell, game.noCounterTurn.what, defOf)) return false;
  if (cmc < ({ aggressive: 4, controlling: 2 }[styleOf(game)] || 3) && !spell.commander) return false; // worth countering (play style)
  if (!oppMayCast(game, defOf, 'hand') || game.lockNoncreature) return false; // Silence, Grand Abolisher, Hope of Ghirapur (counterspells are noncreature)
  if (/\bcan't be countered\b/i.test((defOf(spell.id) || {}).oracle || '')) return false; // "This spell can't be countered."
  if (/^split second\b/im.test((defOf(spell.id) || {}).oracle || '')) return false; // Sudden Spoiling, Krosan Grip: no responses
  // Destiny Spinner: "Creature and enchantment spells you control can't be countered."; Spellbreaker Behemoth: "… with power 5 or greater …"
  if (yourPermanents(game).some(c => oracleLines(c, defOf).some(l => { const m = B29.NO_COUNTER.exec(l); return !!m && m[1].split(/\s+and\s+/i).some(k => isA(spell, k)) && (!m[2] || stats(spell, defOf(spell.id) || {}).pow >= Number(m[2])); }))) return false;
  const creature = G.isCreature(spell);
  // Surrak Dragonclaw: "Creature spells you control can't be countered."; Chimil, the Inner Sun: "Spells you control can't be countered."
  if (yourPermanents(game).some(c => oracleLines(c, defOf).some(l => { const m = /^(creature )?spells you control can't be countered\.?$/i.exec(l); return m && (!m[1] || creature); }))) return false;
  if ([game, s].some(t => permanents(t).some(c => oracleLines(c, defOf).some(l => /^spells can't be countered\.?$/i.test(l))))) return false; // Lier (anyone's)
  const counter = s.zones.hand.map(iid => s.cards[iid]).find(c => {
    const k = c.bot && c.bot.spell && c.bot.spell.counter;
    return k && (k.what === 'spell' || spellFits(spell, k.what, defOf)) && cmc >= (k.mvMin || 0) && affordable(s, c.bot.cost, 0); // Swan Song: "enchantment, instant, or sorcery"; Disdainful Stroke"
  });
  if (!counter) return false;
  onOpp(game, () => G.autoPay(s, counter.bot.cost));
  G.move(s, counter.iid, 'graveyard');
  const unless = counter.bot.spell.counter.unless;
  if (unless) {
    const paid = G.autoPay(game, `{${unless}}`);
    if (paid) {
      G.log(game, `Opp cast ${counter.name} on your ${spell.name}; you paid {${unless}}${paid.sources.length ? ` (tapped ${paid.sources.join(', ')})` : ''}, so it resolves.`);
      return false;
    }
  }
  G.log(game, `Opp cast ${counter.name}: your ${spell.name} is countered.`);
  counterExtras(game, s, game, (defOf(counter.id) || {}).oracle, `Opp's ${counter.name}`, cmc);
  game.notice = `Opp countered your ${spell.name} with ${counter.name}.`;
  return true;
}

// Opp's instants on your turn: when you attack (on an attacker; attackers [{ inst, st }]) or at
// your end step. Returns what it did, for a message.
function oppInstantAt(game, defOf, moment, attackers) {
  if (!game.bot || !game.bot.respond || !game.bot.started) return [];
  if (moment === 'attack' && yourPermanents(game).some(c => oracleLines(c, defOf).some(l => B29.NO_COMBAT_CAST.test(l)))) return []; // Marisi
  const notes = [];
  for (let i = 0; i < 3; i++) {
    const list = moment === 'attack' ? (attackers || []).filter(a => a.inst.zone === 'battlefield') : null;
    if (!castOne(game, defOf, notes, moment, list)) break;
  }
  return notes;
}

// "Counter target spell.", "Counter target creature spell.", "Counter target noncreature spell
// unless its controller pays {3}.": { counter: { what: 'spell' | 'creature' | 'noncreature', unless } }, or null.
// Its other sentences that counterExtras knows are done too (Arcane Denial, An Offer You Can't Refuse); others are ignored.
function counterSpell(oracle) {
  const text = String(oracle || '').replace(/\([^)]*\)/g, '').trim();
  const m = /^counter target ([a-z ,-]+ )?spell(?: unless its controller pays \{(\d+)\}| with mana value (\d+) or greater)?\.?(?=\s|$)/im.exec(text);
  if (!m) return null;
  return { counter: { what: m[1] ? m[1].trim() : 'spell', unless: m[2] ? Number(m[2]) : 0, mvMin: m[3] ? Number(m[3]) : 0 } }; // Disdainful Stroke: mvMin
}

// You discard n cards because of Opp: at random right away, otherwise you're asked to pick
// (app.js shows game.mustDiscard).
function youDiscard(game, n, random, why) {
  if (!random) {
    game.mustDiscard = { n: ((game.mustDiscard || {}).n || 0) + n, why };
    return;
  }
  const gone = [];
  for (let i = 0; i < n && game.zones.hand.length; i++) {
    const iid = game.zones.hand[G.randomInt(game.zones.hand.length)];
    gone.push(game.cards[iid].name);
    G.move(game, iid, 'graveyard');
  }
  if (gone.length) G.log(game, `${why}: you discarded ${andList(gone)} at random.`);
}

// One of your cards dies: commanders go back to the command zone, everything else to the graveyard.
function moveYours(game, inst, to) {
  G.move(game, inst.iid, inst.commander && to === 'graveyard' ? 'command' : to);
}
function moveOpps(s, inst) {
  G.move(s, inst.iid, inst.commander ? 'command' : 'graveyard');
}
// Heroic Sacrifice's chosen creature on table t while it's there (t.redirect, until end of turn).
const sponge = t => { const r = t && t.redirect; const c = r && t.cards[r.iid]; return c && c.zone === 'battlefield' ? c : null; };
// n damage that would be dealt to table t's player or another of its creatures goes to the chosen
// creature instead, which dies once it's taken as much as its toughness. Returns true if it took it.
function redirected(game, t, n, why, defOf, notTo = null) {
  const c = sponge(t);
  if (!c || !(n > 0) || c === notTo) return false;
  creatureDamaged(game, t, c, n, defOf);
  const st = stats(c, factsOf(c, defOf));
  G.log(t, `${why}: ${n} damage goes to ${c.name} instead (Heroic Sacrifice).`);
  if (c.damageTaken >= st.tou && !st.kw.has('indestructible')) G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
  return true;
}
// "When that creature dies this turn, put its counters on up to one target creature you control and draw a card."
function spongeDied(t, inst, counters, defOf) {
  const r = t.redirect;
  if (!r || r.iid !== inst.iid || !r.onDeath) return;
  delete t.redirect;
  const to = creatures(t).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
  const kinds = Object.entries(counters || {}).filter(([, n]) => n > 0);
  if (to) kinds.forEach(([k, n]) => G.counter(t, to.iid, k, n, { effect: true }));
  G.drawCards(t, 1);
  G.log(t, `${inst.name} died: ${to && kinds.length ? `its counters went on ${to.name}, and ` : ''}a card was drawn.`);
}

// ---------- your cards' simple abilities, done for you ----------

const COUNT = '(a|an|one|two|three|four|five|six|seven|\\d+)';
const isSelf = (words, inst) => {
  const w = words.toLowerCase().trim();
  const name = (inst.name || '').split(' // ')[0].toLowerCase();
  const back = ((inst.name || '').split(' // ')[1] || '').toLowerCase(); // Hakka, Whispering Raven (Alrund's back face)
  const copied = (inst.copiedName || '').toLowerCase(); // Chameleon as a copy of Prowler
  return w === name || w === name.split(',')[0] || (!!back && (w === back || w === back.split(',')[0])) || (!!copied && (w === copied || w === copied.split(',')[0])) || /^(it|him|he|her|she)$/.test(w) // Hercules: "put a +1/+1 counter on him. He gains …"
    || /^this (creature|artifact|enchantment|permanent|land|card|token|spell|aura|equipment|vehicle|saga|planeswalker|battle|class|case|room|siege|spacecraft)$/.test(w)
    || (w.length >= 4 && name.startsWith(w + ' ') && /\blegendary\b/i.test(inst.typeLine || '')); // "Ashcoat" for Ashcoat of the Shadow Swarm
};

// ---------- your library: search, scry, surveil ----------

// "Search your library for a basic land card, put it onto the battlefield tapped" (", then shuffle"
// is a part of its own), "… for up to two basic land cards, reveal those cards, put one onto the
// battlefield tapped and the other into your hand" (Cultivate), "… for a card, put that card into
// your hand" (Demonic Tutor). Returns { n, what, to, tapped, rest: { to, tapped } | null } or null.
const SEARCH = new RegExp(`^search your library for (a|an|up to ${COUNT}) (.*?)\\s*cards?(?:, reveal (?:it|them|that card|those cards))?,? (?:and )?put (?:it|that card|them|those cards|(one)) (onto the battlefield|into your hand)( tapped)?(?: and the other (onto the battlefield|into your hand)( tapped)?)?$`, 'i');
const SEARCH_WORDS = /^(basic|nonbasic|land|nonland|creature|noncreature|artifact|enchantment|instant|sorcery|planeswalker|legendary|snow|aura|equipment|colorless|[A-Z][a-z]+)$/;
// Ugin, Eye of the Storms: "Search your library for any number of colorless nonland cards, exile them".
const SEARCH_EXILE = /^search your library for any number of (.*?)\s*cards?, exile (?:them|those cards)$/i;
function searchSpec(part) {
  part = String(part).trim().replace(/^then /i, '').replace(/^you may (?=search\b)/i, ''); // Wild Endeavor: "Then search your library for …"; Moon-Blessed Cleric: "you may search …"
  // Silver Surfer: "search your library for a card named Galactus, Devourer of Worlds, reveal it, put it into your hand"
  const nm = /^(?:you may )?search your library for a card named (.+?), reveal it, put it into your hand\.?$/i.exec(part);
  if (nm) return { n: 1, what: `named ${nm[1]}`, to: 'hand', tapped: false, rest: null };
  // Bilbo, Birthday Celebrant: "Search your library for any number of creature cards, put them onto the battlefield"
  const any = /^search your library for any number of (\w+) cards, put them onto the battlefield\.?$/i.exec(part);
  if (any && SEARCH_WORDS.test(any[1])) return { n: 99, what: singular(any[1]), to: 'battlefield', tapped: false, rest: null };
  // Enlightened Tutor, Mystical Tutor: "… for an artifact or enchantment card, reveal it, then shuffle and put that card on top" (joinsLast keeps it whole).
  const tp = /^(?:you may )?search your library for an? (.*?)\s*card, reveal it\. shuffle\. put that card on top\.?$/i.exec(part);
  if (tp && tp[1].split(/,\s*(?:or\s+)?|\s+or\s+|\s+/).filter(Boolean).every(w => SEARCH_WORDS.test(w))) return { n: 1, what: tp[1].trim(), to: 'top', tapped: false, rest: null };
  const x = SEARCH_EXILE.exec(part.replace(/\.$/, ''));
  if (x && x[1].split(/\s+/).filter(Boolean).every(w => SEARCH_WORDS.test(w))) return { n: 99, what: x[1].trim(), to: 'exile', tapped: false, rest: null };
  // Shield-Wall Sentinel: "… for a creature card with defender, reveal it, …" (kw).
  let text = part.replace(/\.$/, '');
  const k = /^(search your library for .*?\bcards?) with ([a-z]+(?: [a-z]+)?)(,.*)$/i.exec(text);
  const kw = k && KEYWORDS.includes(k[2].toLowerCase()) ? k[2].toLowerCase() : null;
  if (kw) text = k[1] + k[3];
  const m = SEARCH.exec(text);
  if (!m) return null;
  const what = m[3].trim();
  // Only words that name a type ("basic land", "Forest", "Plains or Island", "Dragon creature").
  if (what && !what.split(/,\s*(?:or\s+)?|\s+or\s+|\s+/).filter(Boolean).every(w => SEARCH_WORDS.test(w))) return null;
  const n = /^up to/i.test(m[1]) ? toNumber(m[2]) : 1;
  if (!n && !/^up to 0$/i.test(m[1])) return null; // Harvest Season with no tapped creatures: "up to 0" finds nothing
  return { n: m[4] ? 1 + (m[7] ? 1 : 0) : n, what, to: /battlefield/i.test(m[5]) ? 'battlefield' : 'hand', tapped: !!m[6],
    rest: m[7] ? { to: /battlefield/i.test(m[7]) ? 'battlefield' : 'hand', tapped: !!m[8] } : null, ...(kw ? { kw } : {}) };
}
// Does a card fit "basic land", "Plains or Island", "Dragon creature"? ('' fits any card.)
const searchFits = (inst, what) => !what || (/^named /i.test(what) ? inst.name.toLowerCase() === what.slice(6).toLowerCase() : what.split(/,\s*(?:or\s+)?|\s+or\s+/).map(a => a.trim()).filter(Boolean)
  .some(alt => alt.split(/\s+/).every(w => {
    const basic = /\bbasic\b/i.test(front(inst.typeLine));
    if (/^basic$/i.test(w)) return basic;
    if (/^nonbasic$/i.test(w)) return !basic;
    if (/^colorless$/i.test(w)) return !/\{[^}]*[WUBRG][^}]*\}/i.test(String((inst.bot && inst.bot.cost) || inst.cost || ''));
    const not = /^non(\w+)$/i.exec(w);
    if (not) return !typeWords(inst).includes(singular(not[1]));
    const tw = typeWords(inst);
    return tw.includes(w.toLowerCase()) || tw.includes(singular(w)); // "Plains" is its own singular
  })));
// spec.kw: a keyword it must have ("with defender"); spec.mv: its mana value (transmute).
// Aven Mindcensor (the opponent's): only the top four cards (s.searchTop, refreshGrants).
const searchable = (s, spec, defOf = () => null) => (s.searchTop ? s.zones.library.slice(0, s.searchTop) : s.zones.library).filter(iid => {
  const c = s.cards[iid];
  if (!searchFits(c, spec.what)) return false;
  if (spec.mv != null && ((c.bot ? c.bot.cmc : c.cmc) || 0) !== spec.mv) return false;
  if (spec.mvMax != null && ((c.bot ? c.bot.cmc : c.cmc) || 0) > spec.mvMax) return false; // Eldritch Evolution
  return !spec.kw || (c.bot ? c.bot.kw || [] : keywords(oracleText(c, defOf))).includes(spec.kw);
});
// Puts the found cards where the effect says: picks[0] first, the rest where "the other" goes.
function applySearch(s, spec, picks, src) {
  spoilers(s);
  if (spec.to === 'top') G.shuffle(s); // shuffled, then the card goes on top
  picks.forEach((iid, i) => {
    if (spec.to === 'top') return G.move(s, iid, 'library', { index: 0 });
    const dest = i > 0 && spec.rest ? spec.rest : spec;
    G.move(s, iid, dest.to);
    if (dest.to === 'battlefield' && dest.tapped) { s.cards[iid].tapped = true; s.cards[iid].tappedFor = null; }
  });
  s.searchesSeen = (s.searchesSeen || 0) + 1; // Archivist of Oghma (refreshGrants)
  s.lastSearched = [...picks]; // "those cards" (Ugin: "you may cast those cards without paying their mana costs")
  const names = picks.map(iid => s.cards[iid] && s.cards[iid].name).filter(Boolean);
  G.log(s, `${src}: searched the library${names.length ? ` for ${andList(names)}` : ' and found nothing'}.`);
}
// What Opp (or an automatic game) takes: lands that add colors its hand needs, else its priciest cards.
function autoSearch(s, spec, src, defOf) {
  const have = new Set(s.zones.battlefield.flatMap(iid => G.producesOf(s.cards[iid])));
  const wanted = new Set(s.zones.hand.flatMap(iid => String((s.cards[iid].bot || defOf(s.cards[iid].id) || {}).cost || (defOf(s.cards[iid].id) || {}).manaCost || '').match(/[WUBRG]/g) || []));
  const score = iid => {
    const c = s.cards[iid];
    if (G.isLand(c)) return 10 + G.producesOf(c).filter(k => wanted.has(k) && !have.has(k)).length * 3 + G.producesOf(c).length;
    return ((c.bot && c.bot.cmc) || (defOf(c.id) || {}).cmc || 0) + (G.isCreature(c) ? 0.5 : 0);
  };
  const picks = [...new Set(searchable(s, spec, defOf))].sort((a, b) => score(b) - score(a)).slice(0, spec.n);
  applySearch(s, spec, picks, src);
}

// Scry N (unwanted cards to the bottom) or surveil N (to the graveyard), the way Opp does it: lands
// stay while it has fewer than five, spells it can soon cast stay.
function autoScry(s, n, kind, src, defOf) {
  const top = s.zones.library.slice(0, n);
  const lands = s.zones.battlefield.concat(s.zones.hand).filter(iid => G.isLand(s.cards[iid])).length;
  const away = top.filter(iid => {
    const c = s.cards[iid];
    return G.isLand(c) ? lands >= 5 : ((c.bot && c.bot.cmc) || (defOf(c.id) || {}).cmc || 0) > lands + 2;
  });
  applyScry(s, kind, top, away, src);
}
// top: the cards looked at; away: the ones going to the bottom (scry) or the graveyard (surveil).
// River Song (the other side's): table s scried, surveiled or searched: a +1/+1 counter, then damage equal to its power
function spoilers(s) {
  const o = lastTables.find(t => t && t.zones && t !== s);
  for (const w of o ? permanents(o).filter(w => oracleLines(w, lastDefOf).some(l => NEAR.RIVER_SPOILERS.test(l))) : []) {
    G.counter(o, w.iid, '+1/+1', 1, { effect: true });
    const game = lastTables.find(t => t && t.bot);
    if (game) damagePlayer(game, s === game ? 'you' : 'opp', Math.max(0, stats(w, factsOf(w, lastDefOf)).pow), w.name, lastDefOf);
  }
}
function applyScry(s, kind, top, away, src) {
  spoilers(s);
  away.forEach(iid => G.move(s, iid, kind === 'surveil' ? 'graveyard' : 'library', { bottom: true }));
  G.log(s, `${src}: ${kind} ${top.length}, ${away.length} ${kind === 'surveil' ? 'into the graveyard' : 'on the bottom'}.`);
  if (kind === 'surveil') surveiled(s, away);
  if (kind === 'scry' && permanents(s).some(c => isA(c, 'island'))) s.zones.graveyard.map(iid => s.cards[iid]).filter(c => oracleLines(c, lastDefOf || (() => null)).some(l => NEAR.COUNCIL_SCRY.test(l))).forEach(c => { G.move(s, c.iid, 'exile'); G.drawCards(s, 1, !!lastTables.find(t => t && t.bot && t !== s)); }); // Council's Deliberation
  if (kind === 'scry') permanents(s).forEach(w => { const li = oracleLines(w, lastDefOf || (() => null)).map(l => NEAR.LOST_ISLE.exec(l)).find(Boolean); if (li) G.counter(s, w.iid, li[1].toLowerCase(), 1, { effect: true }); }); // Lost Isle Calling
  if (kind === 'scry' && away.length) permanents(s).filter(w => oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.TEMPORAL_ANCHOR.test(l))).forEach(w => s.zones.library.slice(-away.length).forEach(iid => { G.move(s, iid, 'exile'); s.cards[iid].exiledWith = w.iid; s.cards[iid].playable = { forever: true }; })); // The Temporal Anchor (playable any turn)
  if (kind === 'scry') permanents(s).filter(w => w.nimTurn !== s.turn && oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.NIMRODEL.test(l))).forEach(c => { c.nimTurn = s.turn; pumpBy(c, 1, 0); c.pump = { pow: 0, tou: 0, ...c.pump, kw: [...new Set([...((c.pump && c.pump.kw) || []), 'unblockable'])] }; }); // Nimrodel Watcher
  if (kind === 'scry') { const o = lastTables.find(t => t && t.zones && t !== s); if (o) permanents(s).filter(w => oracleLines(w, lastDefOf || (() => null)).some(l => NEAR.MARINER_SCRY.test(l))).forEach(() => permanents(o).filter(c => !G.isLand(c) && !c.tapped).sort((a, b) => worthOf(b, lastDefOf || (() => null)) - worthOf(a, lastDefOf || (() => null))).slice(0, top.length).forEach(c => { c.tapped = true; })); } // Elvish Mariner
  { const game = lastTables.find(t => t && t.bot); if (game) permanents(s).forEach(w => { const ss = oracleLines(w, lastDefOf || (() => null)).map(l => NEAR.SCRY_OR_SURVEIL.exec(l)).find(Boolean); if (ss) fireOn(game, s, w, `${kind}ed`, ss[1], s === game ? { other: game.bot && game.bot.s, defOf: lastDefOf } : null, lastDefOf || (() => null)); }); } // Matoya
  // Celeborn the Wise: "Whenever you scry, Celeborn gets +1/+1 until end of turn for each card looked at while scrying this way."
  if (kind !== 'scry' || !top.length) return;
  for (const w of permanents(s)) {
    const m = oracleLines(w, lastDefOf).map(l => SCRY_GROW.exec(l)).find(Boolean);
    if (!m || !isSelf(m[1], w)) continue;
    pumpBy(w, top.length, top.length);
    G.log(s, `${w.name} gets +${top.length}/+${top.length} until end of turn.`);
  }
}
const SCRY_GROW = /^whenever you scry, (.+?) gets \+1\/\+1 until end of turn for each card looked at while scrying this way\.?$/i;

// The artifact tokens cards make by name, with the text they're printed with. Treasure taps for
// mana on its own (game.js reads its mana ability); the others you use by hand.
const ARTIFACT_TOKENS = {
  treasure: '{T}, Sacrifice this artifact: Add one mana of any color.',
  food: '{2}, {T}, Sacrifice this artifact: You gain 3 life.',
  clue: '{2}, Sacrifice this artifact: Draw a card.',
  blood: '{1}, {T}, Discard a card, Sacrifice this artifact: Draw a card.',
  gold: 'Sacrifice this artifact: Add one mana of any color.',
  map: '{1}, {T}, Sacrifice this artifact: Target creature you control explores. Activate only as a sorcery.',
  powerstone: "{T}: Add {C}. This mana can't be spent to cast a nonartifact spell.",
  gingerbrute: "Haste\n{1}: This token can't be blocked this turn except by creatures with haste.\n{2}, {T}, Sacrifice this token: You gain 3 life.",
  vibranium: "Indestructible\n{T}: Add {C}. This mana can't be spent to cast a nonartifact spell.", // Wakanda Forever
  mutagen: '{1}, {T}, Sacrifice this token: Put a +1/+1 counter on target creature. Activate only as a sorcery.', // Turtle Power
  lander: '{2}, {T}, Sacrifice this token: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.', // Edge of Eternities
  junk: '{T}, Sacrifice this artifact: Exile the top card of your library. You may play that card this turn. Activate only as a sorcery.', // Break Down
};
// Role tokens (Aura — Role): what each gives the creature it's on. A Wicked Role's "When this Aura is put into a graveyard from the
// battlefield, each opponent loses 1 life." is done by cardMoved.
const ROLES = {
  wicked: 'Enchanted creature gets +1/+1.',
  monster: 'Enchanted creature gets +1/+1 and has trample.',
  royal: 'Enchanted creature gets +1/+1 and has ward {1}.',
  sorcerer: 'Enchanted creature gets +1/+1 and has "Whenever this creature attacks, scry 1."',
  'young hero': 'Enchanted creature has "Whenever this creature attacks, if its toughness is 3 or less, put a +1/+1 counter on it."',
  cursed: 'Enchanted creature has base power and toughness 1/1.',
  virtuous: 'Enchanted creature gets +1/+1.',
};
// A Role token of kind attached to host (on table s). Your other Role on it goes (one Role per player on a creature).
function makeRole(s, kind, host) {
  const text = ROLES[kind];
  if (!text || !host || host.zone !== 'battlefield') return null;
  for (const c of permanents(s).filter(c => c.roleKind && c.attachedTo === host.iid)) G.move(s, c.iid, 'graveyard');
  const name = `${kind.replace(/\b\w/g, l => l.toUpperCase())} Role`;
  const tok = G.createToken(s, { custom: true, name, typeLine: 'Token Enchantment — Aura Role', pt: '', text }, { quiet: true });
  tok.roleKind = kind;
  G.attach(s, tok.iid, host.iid, attachBonus(text));
  G.log(s, `${name} on ${host.name}.`);
  return tok;
}
const SHUFFLE_BACK = /^when (.+?) is put into a graveyard from anywhere, shuffle it into its owner's library\.?$/i;
const PLUS_THOPTER = /^if one or more artifact tokens would be created under your control, those tokens plus an additional 1\/1 colorless thopter artifact creature token with flying are created instead\.?$/i;
const PLUS_MUTAGEN = /^if one or more tokens would be created under your control, those tokens plus an? (\w+) token are created instead\.?$/i;
// Artifact tokens that are creatures too: their type line and power/toughness.
const ARTIFACT_CREATURES = { gingerbrute: { type: 'Artifact Creature — Food Golem', pt: '1/1' } };
function artifactTokens(s, src, n, kind, tapped) {
  if (/^(clue|food|treasure)$/i.test(kind) && !s.manufacturing && permanents(s).some(c => oracleLines(c, lastDefOf || (() => null)).some(l => /^if you would create a clue, food, or treasure token, instead create one of each\.?$/i.test(l)))) {
    s.manufacturing = true;
    try { ['clue', 'food', 'treasure'].forEach(k => artifactTokens(s, src, n, k, tapped)); } finally { s.manufacturing = false; }
    return;
  }
  const name = kind[0].toUpperCase() + kind.slice(1).toLowerCase();
  // Jolene, the Plunder Queen: "If you would create one or more Treasure tokens, instead create those tokens plus an additional Treasure token."
  if (/^treasure$/i.test(kind)) n += permanents(s).filter(c => oracleLines(c, lastDefOf || (() => null)).some(l => B29.JOLENE_PLUS.test(l))).length;
  const text = ARTIFACT_TOKENS[kind.toLowerCase()];
  const body = ARTIFACT_CREATURES[kind.toLowerCase()];
  const { n: made, by } = G.tokenCount(s, n, `Artifact ${body ? body.type : name}`);
  for (let i = 0; i < made; i++) {
    const tok = G.createToken(s, { custom: true, name, typeLine: `Token ${body ? body.type : `Artifact — ${name}`}`, pt: body ? body.pt : '', text, oracle: text }, { quiet: true });
    if (src && src.bot) tok.bot = facts({ typeLine: tok.typeLine, oracle: text, power: body && body.pt.split('/')[0], toughness: body && body.pt.split('/')[1] });
    if (tapped) tok.tapped = true;
  }
  G.log(s, `${src ? src.name : 'Effect'}: created ${made} ${name} token${made === 1 ? '' : 's'}${by.length ? ` (doubled by ${by.join(', ')})` : ''}.`);
}
const kwList = text => String(text || '').toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/).map(k => k.trim()).filter(Boolean);

// ---------- board wipes ----------

// "Destroy all creatures", "… with power 4 or greater", "… with power 2 or less", "… with power
// greater than or equal to 3". Expel the Interlopers: "Choose a number between 0 and 10. Destroy
// all creatures with power greater than or equal to the chosen number" (one part, see effectParts).
// Citywide Bust: "… with toughness 4 or greater".
const WIPE = /^destroy all creatures(?: with (power|toughness) (?:(\d+|the chosen number) or (greater|less)|(greater|less) than or equal to (\d+|the chosen number)))?\.?$/i;
const CHOOSE_WIPE = /^choose a number between (\d+) and (\d+)\. (destroy all .+ the chosen number)\.?$/i;
// { test(st) }: does a creature with these stats get destroyed? null if the text isn't a wipe.
function wipeOf(text) {
  const m = WIPE.exec(String(text).trim());
  if (!m) return null;
  const n = Number(m[2] || m[5]);
  const dir = (m[3] || m[4] || '').toLowerCase();
  const of = st => (/^toughness$/i.test(m[1] || '') ? st.tou : st.pow);
  return { test: st => !dir || (dir === 'greater' ? of(st) >= n : of(st) <= n) };
}
// The creatures a wipe destroys: on g (whoever's effect it is) and other (the opponent's table, if
// there is one here). Indestructible ones stay. Returns { mine, theirs }, each [{ c, st, t }].
function wipeVictims(g, other, text, defOf) {
  const w = wipeOf(text);
  const hit = t => (w && t && t.zones ? creatures(t).map(c => ({ c, t, st: stats(c, c.bot || defOf(c.id)) })).filter(x => w.test(x.st) && !x.st.kw.has('indestructible')) : []);
  return { mine: hit(g), theirs: hit(other) };
}
// The number that's best for g's side: the most value destroyed on the other side less its own
// (the highest number on a tie, which destroys the fewest). Returns { n, net, mine, theirs }.
function bestNumber(g, other, text, min, max, defOf) {
  const worth = list => list.reduce((k, x) => k + value(x.st), 0);
  let best = null;
  for (let n = max; n >= min; n--) {
    const v = wipeVictims(g, other, text.replace(/the chosen number/gi, String(n)), defOf);
    const net = worth(v.theirs) - worth(v.mine);
    if (!best || net > best.net) best = { n, net, ...v };
  }
  return best;
}
// Destroys them (a regeneration shield taps one instead). ctx.other is the opponent's table.
let noRegenNow = false; // Decree of Pain: "They can't be regenerated." (settleLotr puts it first; the next destroyAll reads it)
function destroyAll(g, ctx, text) {
  const defOf = ctx.defOf || (() => null);
  const v = wipeVictims(g, ctx.other, text, defOf);
  const names = [];
  const dead = [];
  for (const { c, t } of [...v.mine, ...v.theirs]) {
    if (c.regen > 0 && !noRegenNow) {
      c.regen--;
      if (!c.regen) delete c.regen;
      c.tapped = true;
      continue;
    }
    G.move(t, c.iid, c.commander ? 'command' : 'graveyard');
    names.push(c.name);
    if (!c.token) dead.push({ who: roleOf(t), iid: c.iid });
  }
  g.destroyedWay = dead; // Necromantic Selection: "a creature card put into a graveyard this way"
  noRegenNow = false;
  G.log(g, `${(ctx.self && ctx.self.name) || 'Effect'}: destroyed ${names.length ? andList(names) : 'no creatures'}.`);
}
// What a board wipe in Opp's spell is worth to Opp, choosing its best number.
function wipeGain(game, text, defOf) {
  let total = 0;
  for (const part of effectParts(text)) {
    const m = CHOOSE_WIPE.exec(part);
    if (m) total += bestNumber(game.bot.s, game, m[3], Number(m[1]), Number(m[2]), defOf).net;
    else if (wipeOf(part)) total += bestNumber(game.bot.s, game, part, 0, 0, defOf).net;
  }
  return total;
}

// The effects runEffect knows: [pattern, do(table, match, ctx), can(match, ctx) if it needs more than the words].
// ---------- revealing until, dice, "if …", mass removal, choices (the Commander precons) ----------

// The whole game (your table, the one with game.bot) seen from table g and a context; null online.
const gameOf = (g, ctx) => (g && g.bot ? g : ctx && ctx.other && ctx.other.bot ? ctx.other : null);
// The other side's table (Opp's, or yours when it's Opp's effect); null online.
const otherOf = (g, ctx) => (ctx && ctx.other && ctx.other.zones ? ctx.other : null);
const defOfCtx = ctx => (ctx && ctx.defOf) || (() => null);
const factsOf = (c, defOf) => c.bot || defOf(c.id) || {};
// Tokens made on Opp's table need the facts its cards keep (c.bot).
const oppsTable = (g, ctx) => !g.bot && !!gameOf(g, ctx);
function tokenFacts(g, ctx, tok, pt, colors) {
  if (!oppsTable(g, ctx)) return;
  const [p, t] = String(pt || '').split('/');
  tok.bot = { cost: '', cmc: 0, power: p || null, toughness: t || null, kw: keywords((tok.custom && tok.custom.text) || ''), n: {}, colors, spell: null, loyalty: tok.loyalty };
}
const cmcOfInst = (c, defOf) => factsOf(c, defOf).cmc || 0;
const nameOfSrc = ctx => (ctx && ctx.self && ctx.self.name) || 'Effect';
const WUBRG = ['W', 'U', 'B', 'R', 'G'];
// A card's colors right now: "Transguild Courier is all colors" and a token made "that's all
// colors" (Jared's Kavu) are all five; other tokens keep the colors they were made with.
function colorsOfInst(c, defOf) {
  if (c.allColors || c.guildpact || oracleLines(c, defOf).some(l => /^.+? is all colors\b/i.test(l))) return WUBRG;
  if (c.tokenColors) return c.tokenColors;
  return colorsOf(factsOf(c, defOf));
}
// Do two cards share a creature type? (Heirloom Blade: "a creature card that shares a creature type with it")
const creatureTypes = c => ((c.retype ? `— ${c.retype.types}` : front(c.typeLine)).split('—')[1] || '').toLowerCase().split(/\s+/).filter(Boolean).concat(c.extraTypes || []);
const sharesType = (a, b) => !!b && (isChangeling(a) || isChangeling(b) || creatureTypes(a).some(t => creatureTypes(b).includes(t)));

// Dice. Barbarian Class: "If you would roll one or more dice, instead roll that many dice plus one
// and ignore the lowest roll." Then "Whenever you roll one or more dice, …" (Vrondiss, Barbarian
// Class) on table g. Returns the rolls kept.
const DICE_PLUS = /^if you would roll one or more dice, instead roll that many dice plus one and ignore the lowest roll\.?$/i;
const ROLL_WATCH = /^whenever you roll one or more dice, (?:you may )?(.+)$/i;
function rollDice(g, n, sides, why, ctx) {
  const defOf = defOfCtx(ctx);
  const extra = permanents(g).some(c => oracleLines(c, defOf).some(l => DICE_PLUS.test(l)));
  let rolls = Array.from({ length: n + (extra ? 1 : 0) }, () => 1 + G.randomInt(sides));
  if (extra) rolls = [...rolls].sort((a, b) => b - a).slice(0, n);
  G.log(g, `${why}: rolled ${rolls.join(' and ')} (d${sides})${extra ? ', after rolling one more die and ignoring the lowest' : ''}.`);
  for (const w of permanents(g)) {
    for (const line of oracleLines(w, defOf)) {
      const m = ROLL_WATCH.exec(line);
      if (!m) continue;
      const left = runEffect(g, m[1], Object.assign({}, ctx, { self: w }));
      G.log(g, `${w.name}: a die was rolled.${left.length ? ` Do by hand: ${left.join('; ')}.` : ''}`);
    }
  }
  // Netherese Puzzle-Ward: a die's highest natural result draws a card
  if (rolls.includes(sides)) permanents(g).filter(w => oracleLines(w, defOf).some(l => NEAR.PUZZLE.test(l))).forEach(() => G.drawCards(g, 1, !!(g.bot === undefined && lastTables.find(t => t && t.bot) && g !== lastTables.find(t => t && t.bot))));
  return rolls;
}
// "1—9 | Each player sacrifices a permanent of their choice." lines on the card that rolled: the
// one for this result runs.
const ROLL_ROW = /^(\d+)(?:\s*[—–-]\s*(\d+))?\s*\|\s*(.+)$/;
function rollTable(g, result, ctx) {
  if (!ctx.self) return false;
  for (const line of oracleLines(ctx.self, defOfCtx(ctx))) {
    const m = ROLL_ROW.exec(line);
    if (!m || result < Number(m[1]) || result > Number(m[2] || m[1])) continue;
    G.log(g, `${ctx.self.name}: ${result} — ${m[3]}`);
    const left = runEffect(g, m[3], ctx);
    if (left.length) G.log(g, `${ctx.self.name}: do by hand: ${left.join('; ')}.`);
    return true;
  }
  return false;
}
const hasRollTable = (self, defOf) => !!self && oracleLines(self, defOf).some(l => ROLL_ROW.test(l));

// "If you control six or more lands, …", "if you're the monarch, …": true or false on table g, or
// null when it's a condition this doesn't know. g null: just whether it's known.
const CONDITIONS = [
  /^you(?:'re| are) the monarch$/i, /^you control (\w+) or more (.+)$/i, /^you control an? (.+?) with power (\d+) or greater$/i,
  /^you gained life this turn$/i, /^you gained (\w+) or more life this turn$/i, /^(\d+) is (\d+) or more$/i, /^that player attacked you during (?:their|his or her) last turn$/i,
  /^this is the first time this ability has resolved this turn$/i, /^(\d+|x) is (\d+) or more$/i, /^you control a commander$/i,
  /^your opponents control (\w+) or more (.+)$/i, /^the result is greater than the damage dealt or the result is (\d+)$/i,
  /^an opponent has (\w+) or more poison counters$/i, /^that (?:card|spell) was all colors$/i,
  /^creatures you control have total power (\d+) or greater$/i,
  // The FDC precons.
  /^it's an? (\w+(?: \w+)?)(?: card)?$/i, /^it was an? (\w+) card$/i, /^(?:he|she|it|this \w+) was kicked$/i, /^the gift was promised$/i,
  /^you control an? (\w+)$/i, /^you control (\w+) or more (\w+)s$/i, /^you control or have in hand an? (\w+)$/i,
  /^an opponent has more life than you$/i, /^an opponent controls more creatures than you$/i, /^an opponent controls more lands than you$/i,
  /^you have (\w+) or more creature cards in your graveyard$/i, /^there are (\w+) or more (.+?) cards in your graveyard$/i, /^a player has (\w+) or fewer cards in hand$/i, /^you control the artifact with the greatest mana value or tied for the greatest mana value$/i,
  /^you control the creature with the greatest power or tied for the greatest power$/i, /^an opponent was dealt (\d+) or more damage this turn$/i,
  /^you control three or more lands with the same name$/i, /^you have at least (\d+) life more than your starting life total$/i,
  /^you don't control another (\w+)$/i, /^you attacked with creatures with total power (\d+) or greater this combat$/i,
  /^it's attacking the player with the most life or tied for most life$/i, /^you discarded a card this way$/i, /^it had counters on it$/i,
  /^you control your commander$/i, /^you(?:'ve| have) cast a noncreature spell this turn$/i, /^you've cast an instant or sorcery spell this turn$/i,
  // The Marvel precons.
  /^it isn't that player's turn$/i, /^it was an? (\w+)$/i, /^(.+?) dealt damage to it this turn$/i,
  // The Strixhaven precons.
  /^you attacked this turn$/i, /^this creature attacked this turn$/i, /^a card left your graveyard this turn$/i, /^you created a token this turn$/i, /^it's your combat phase$/i,
  /^you don't control an? (\w+) creature token$/i, /^you control no (\w+?)s$/i, /^you control no creatures with ([a-z ]+)$/i, /^an? (\w+) card is exiled this way$/i, /^you sacrificed a permanent this way$/i,
  /^this (\w+) has no ([\w+/-]+) counters on it$/i, /^that creature has power (\d+) or greater$/i, /^a modified creature died under your control this turn$/i,
  /^(?:it|this creature) has power (\d+) or greater$/i,
  /^there is no monarch$/i, /^you cast it$/i, /^it's attacking the monarch$/i, /^you control an? (\w+) with toughness (\d+) or greater$/i, /^you control an? (\w+) with mana value (\d+) or greater$/i,
  // The Lord of the Rings precons.
  /^(?:another )?an? (\w+) entered the battlefield under your control this turn$/i, /^another (\w+) entered the battlefield under your control this turn$/i,
  /^(.+?) is your ring-bearer and the ring has tempted you (\w+) or more times this game$/i, /^you don't control an? (\w+)$/i,
  /^an opponent has more cards in hand than you$/i, /^you cast this spell during your main phase$/i, /^this spell was cast from a graveyard$/i,
  /^the discarded card was an? (\w+) card$/i, /^you attacked with (\w+) or more creatures this turn$/i, /^you have (\d+) or more life$/i,
  /^this spell wasn't cast from a graveyard$/i, /^an opponent has at least as much life as you$/i,
  /^this (\w+) has fewer than (\w+) ([\w+/-]+) counters on it$/i, // Adaptive Training Post
  /^one or more of them entered from a graveyard or was cast from a graveyard$/i, // Kotis (creatureEntered checks it)
  /^there are (\w+) or more cards in your graveyard$/i, // Cephalid Coliseum's threshold
  /^that spell's power is (\d+) or greater$/i, /^this creature has an? ([\w+/-]+) counter on it$/i, // Eshki; Skarrgan Hellkite
  // Wolfies: Nightpack Ambusher, Predator's Howl (morbid), Packsong Pup.
  /^this (\w+) has (\w+) or more ([\w+/-]+) counters on it$/i, /^you have exactly (\w+) cards in your hand$/i, /^there are (\w+) or more counters on it or you have (\w+) or more cards in hand$/i,
  /^mana from a treasure was spent to cast it$/i, /^it wasn't cast$/i, /^this creature is attacking$/i,
  /^a player was dealt combat damage by an? (\w+) this turn$/i, /^you didn't cast a spell this turn$/i, /^(?:a|no) creature died this turn$/i, /^you control another (\w+) or (\w+)$/i,
  // The SCD and MOC precons. Laboratory Drudge (castThisTurn's from; useGraveAbility's graveAbilityTurn)
  /^you've cast a spell from a graveyard or activated an ability of a card in a graveyard this turn$/i,
  /^at least one (\w+) card is milled this way$/i, // Liliana, Untouched by Death (game.js's lastMilled)
  /^you control another (\w+)$/i, // Acclaimed Contender
  /^you've cast (\w+) or more spells this turn$/i, // Xerex Strobe-Knight
  /^you have more life than an opponent$/i, // Glorious Enforcer
  /^an? (\w+) died under your control this turn$/i, // Brimaz, Blight of Oreskos
  /^(.+?) is in the command zone or on the battlefield$/i, // eminence (Sidar Jabari; attackWatch fires it from the command zone)
  /^(?:he's|she's|it's|this creature is) equipped$/i, // Whiplash, Vengeful Engineer
  /^your life total is less than or equal to half your starting life total$/i, // Cecil, Dark Knight
];
function condition(g, cond, ctx) {
  const c = String(cond).trim().replace(/\.$/, '');
  // The 16–20-cards-left precons' conditions (B29.CONDITIONS: [regex, (g, m, ctx, other, defOf) => true/false]).
  const b29 = B29.CONDITIONS.find(([re]) => re.test(c));
  if (b29) return g ? !!b29[1](g, b29[0].exec(c), ctx, otherOf(g, ctx), defOfCtx(ctx)) : true;
  if (!CONDITIONS.some(re => re.test(c))) return null;
  if (!g) return true;
  const defOf = defOfCtx(ctx);
  const other = otherOf(g, ctx);
  let m;
  if (/^you've cast a spell from a graveyard or activated an ability of a card in a graveyard this turn$/i.test(c)) {
    return (g.spellTurn === g.turn && (g.castThisTurn || []).some(x => x.from === 'graveyard')) || g.graveAbilityTurn === g.turn;
  }
  if (/^your life total is less than or equal to half your starting life total$/i.test(c)) { const game = gameOf(g, ctx); const life = game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life; return life <= (g.commander ? 20 : 10); }
  if (/^(?:he's|she's|it's|this creature is) equipped$/i.test(c)) return !!ctx && !!ctx.self && G.attachmentsOf(g, ctx.self.iid).some(iid => /\bequipment\b/i.test(front(g.cards[iid].typeLine)));
  if (/^(.+?) is in the command zone or on the battlefield$/i.test(c)) return !ctx || !ctx.self || !ctx.self.zone || ['command', 'battlefield'].includes(ctx.self.zone);
  if ((m = /^you've cast (\w+) or more spells this turn$/i.exec(c))) return g.spellTurn === g.turn && (g.castThisTurn || []).length >= (toNumber(m[1]) || 0);
  if ((m = /^at least one (\w+) card is milled this way$/i.exec(c))) return (g.lastMilled || []).some(iid => g.cards[iid] && isA(g.cards[iid], m[1]));
  if (/^you(?:'re| are) the monarch$/i.test(c)) return !!g.monarch && (!other || !other.monarch || g.monarch >= other.monarch);
  if ((m = /^you control (\w+) or more (.+)$/i.exec(c))) return permanents(g).filter(p => cardFits(p, m[2])).length >= toNumber(m[1]);
  if ((m = /^your opponents control (\w+) or more (.+)$/i.exec(c))) return !!other && permanents(other).filter(p => cardFits(p, m[2])).length >= toNumber(m[1]);
  if ((m = /^you control an? (.+?) with power (\d+) or greater$/i.exec(c))) return creatures(g).some(p => isA(p, m[1]) && stats(p, factsOf(p, defOf)).pow >= Number(m[2]));
  if (/^you gained life this turn$/i.test(c)) return g.gainTurn === g.turn;
  // Kinetic Ooze: "If X is 10 or more, …" (X filled in: "if 12 is 10 or more")
  if ((m = /^(\d+) is (\d+) or more$/i.exec(c))) return Number(m[1]) >= Number(m[2]);
  // Resplendent Angel: "if you gained 5 or more life this turn"
  if ((m = /^you gained (\w+) or more life this turn$/i.exec(c))) return g.gainTurn === g.turn && (g.gainedLife || 0) >= (toNumber(m[1]) || 0);
  if (/^that player attacked you/i.test(c)) return !!(other && other.attackedYou);
  if (/^this is the first time/i.test(c)) {
    const self = ctx && ctx.self;
    if (!self) return true;
    if (self.firstTurn === g.turn) return false;
    self.firstTurn = g.turn;
    return true;
  }
  if ((m = /^(\d+) is (\d+) or more$/i.exec(c))) return Number(m[1]) >= Number(m[2]);
  if (/^x is/i.test(c)) return false; // an X nothing filled in is 0
  if (/^you control a commander$/i.test(c)) return permanents(g).some(p => p.commander);
  if ((m = /^the result is greater than the damage dealt or the result is (\d+)$/i.exec(c))) return (ctx.roll || 0) > (ctx.dealt || 0) || ctx.roll === Number(m[1]);
  if ((m = /^an opponent has (\w+) or more poison counters$/i.exec(c))) return !!other && (other.poison || 0) >= toNumber(m[1]);
  // Jared's −6 (the card it returned, g.lastMoved) and Jenson (the spell cast, ctx.castSpell).
  if (/^that card was all colors$/i.test(c)) return !!g.lastMoved && colorsOfInst(g.lastMoved, defOf).length === 5;
  if (/^that spell was all colors$/i.test(c)) return !!ctx.castSpell && colorsOfInst(ctx.castSpell, defOf).length === 5;
  // Mosswort Bridge.
  if ((m = /^creatures you control have total power (\d+) or greater$/i.exec(c))) return creatures(g).reduce((n, p) => n + Math.max(0, stats(p, factsOf(p, defOf)).pow), 0) >= Number(m[1]);
  // The FDC precons.
  const self = (ctx && ctx.self) || {};
  const powOf = p => stats(p, factsOf(p, defOf)).pow;
  if (/^it isn't that player's turn$/i.test(c)) return true; // Vision: checked as the spell is cast (spellCast)
  if (/^there is no monarch$/i.test(c)) return !g.monarch && !(other && other.monarch); // M'Baku, The Spear of Bashenga
  if (/^you attacked this turn$/i.test(c)) return g.attackedTurn === g.turn; // Raid (Searslicer Goblin)
  if (/^a card left your graveyard this turn$/i.test(c)) return g.graveLeftTurn === g.turn; // Primary Research (game.js's move)
  if (/^this creature attacked this turn$/i.test(c)) return !!(ctx && ctx.self) && ctx.self.attackedTurn === g.turn; // Boast
  if (/^you created a token this turn$/i.test(c)) return g.tokenTurn === g.turn; // Idol of Oblivion
  if (/^it's your combat phase$/i.test(c)) return !g.offTurn && !!creatures(g).some(p => p.attacking); // Great Train Heist: while your attackers are attacking
  if ((m = /^you don't control an? (\w+) creature token$/i.exec(c))) return !creatures(g, p => p.token && isA(p, m[1])).length; // Pest Rescuer
  if ((m = /^you control no (\w+?)s$/i.exec(c))) return !permanents(g).some(p => isA(p, m[1])); // Ophiomancer
  if ((m = /^you control no creatures with ([a-z ]+)$/i.exec(c))) return !creatures(g, p => stats(p, factsOf(p, defOf)).kw.has(m[1].toLowerCase())).length; // Jadar: "with decayed"
  if ((m = /^an? (\w+) card is exiled this way$/i.exec(c))) return !!g.lastExiledCard && cardFits(g.lastExiledCard, m[1]); // Feral Appetite
  if (/^you sacrificed a permanent this way$/i.test(c)) return !!g.sacrificedThisWay; // Deadly Brew
  if (/^it's attacking the monarch$/i.test(c)) return !!other && !!other.monarch && (!g.monarch || other.monarch > g.monarch); // The Spear of Bashenga
  if ((m = /^you control an? (\w+) with mana value (\d+) or greater$/i.exec(c))) return permanents(g).some(p => isA(p, m[1]) && cmcOfInst(p, defOf) >= Number(m[2])); // W'Kabi
  if ((m = /^you control an? (\w+) with toughness (\d+) or greater$/i.exec(c))) return creatures(g).some(p => isA(p, m[1]) && stats(p, factsOf(p, defOf)).tou >= Number(m[2])); // Baxter Building
  if (/^you cast it$/i.test(c)) return !!(ctx && ctx.self && ctx.self.wasCast); // King Solomon's Frogs: "if you cast it"
  // Hawkeye: "if Hawkeye dealt damage to it this turn" (ctx.dead: the creature that died; applyTarget keeps damagedBy).
  if ((m = /^(.+?) dealt damage to it this turn$/i.exec(c))) {
    const it = ctx && ctx.dead;
    const me = ctx && ctx.self;
    return !!it && !!me && isSelf(m[1], me) && (it.damagedBy || []).some(n => n.includes(me.name.split(',')[0]));
  }
  // Cemetery Recruitment, Defy Death, Scavenging Ooze; Rundvelt Hordemaster: "it's a Goblin creature card".
  if ((m = /^it's an? (\w+(?: \w+)?)(?: card)?$|^it was an? (\w+)(?: card)?$/i.exec(c))) { const it = g.lastMoved || g.lastExiledCard; return !!it && cardFits(it, m[1] || m[2]); }
  if (/was kicked$/i.test(c)) return !!self.kicked;
  if (/^the gift was promised$/i.test(c)) return !!self.giftPromised;
  if ((m = /^you control or have in hand an? (\w+)$/i.exec(c))) return permanents(g).some(p => isA(p, m[1])) || g.zones.hand.some(iid => isA(g.cards[iid], m[1]));
  if ((m = /^you control (\w+) or more (\w+)s$/i.exec(c))) return permanents(g).filter(p => isA(p, singular(`${m[2]}s`))).length >= toNumber(m[1]);
  if ((m = /^you don't control another (\w+)$/i.exec(c))) return !permanents(g).some(p => p !== self && isA(p, m[1]));
  if ((m = /^you control an? (\w+)$/i.exec(c))) return permanents(g).some(p => isA(p, m[1]));
  // The other side's life: game.oppLife on your table, s.oppLife on Opp's while it acts (onOpp).
  if (/^an opponent has more life than you$/i.test(c)) return g.oppLife != null && g.oppLife > g.life;
  if (/^you have more life than an opponent$/i.test(c)) return g.oppLife != null && g.life > g.oppLife; // Glorious Enforcer
  if (/^an opponent has at least as much life as you$/i.test(c)) return g.oppLife == null || g.oppLife >= g.life; // The Black Gate
  if (/^one or more of them entered from a graveyard or was cast from a graveyard$/i.test(c)) return true; // Kotis: checked by creatureEntered
  if ((m = /^this (\w+) has (\w+) or more ([\w+/-]+) counters on it$/i.exec(c))) return !!ctx && !!ctx.self && (((ctx.self.counters || {})[m[3].toLowerCase()] || 0) >= toNumber(m[2]));
  if ((m = /^you have exactly (\w+) cards in your hand$/i.exec(c))) return g.zones.hand.length === toNumber(m[1]);
  if ((m = /^there are (\w+) or more counters on it or you have (\w+) or more cards in hand$/i.exec(c))) return (!!ctx && !!ctx.self && Object.values(ctx.self.counters || {}).reduce((a, b) => a + Math.max(0, b), 0) >= toNumber(m[1])) || g.zones.hand.length >= toNumber(m[2]);
  if (/^mana from a treasure was spent to cast it$/i.test(c)) return !!(ctx && ctx.castSpell && ctx.castSpell.treasureSpent);
  if (/^it wasn't cast$/i.test(c)) return !(g.lastEntered && g.lastEntered.wasCast);
  if (/^this creature is attacking$/i.test(c)) return !!(ctx && ctx.self && ctx.self.attacking);
  if ((m = /^a player was dealt combat damage by an? (\w+) this turn$/i.exec(c))) return [g, other].some(t => t && t.prowl && t.prowl.turn === t.turn && t.prowl.types.includes(m[1].toLowerCase()));
  if (/^you didn't cast a spell this turn$/i.test(c)) return !(g.spellTurn === g.turn && (g.castThisTurn || []).length);
  if ((m = /^(a|no) creature died this turn$/i.exec(c))) { const died = [g, other].some(t => t && (t.deathsThisTurn || []).length); return /^a$/i.test(m[1]) ? died : !died; }
  if ((m = /^you control another (\w+) or (\w+)$/i.exec(c))) return permanents(g).some(p => p !== (ctx && ctx.self) && (isA(p, singular(m[1])) || isA(p, singular(m[2]))));
  if ((m = /^you control another (\w+)$/i.exec(c))) return permanents(g).some(p => p !== (ctx && ctx.self) && isA(p, singular(m[1]))); // Acclaimed Contender
  if ((m = /^that spell's power is (\d+) or greater$/i.exec(c))) return !!ctx.castSpell && stats(ctx.castSpell, factsOf(ctx.castSpell, defOf)).pow >= Number(m[1]); // Eshki
  if ((m = /^this creature has an? ([\w+/-]+) counter on it$/i.exec(c))) return !!self.counters && (self.counters[m[1].toLowerCase()] || 0) > 0; // Skarrgan Hellkite
  if ((m = /^there are (\w+) or more cards in your graveyard$/i.exec(c))) return g.zones.graveyard.length >= toNumber(m[1]);
  if ((m = /^this (\w+) has fewer than (\w+) ([\w+/-]+) counters on it$/i.exec(c))) return !!ctx.self && ((ctx.self.counters || {})[m[3].toLowerCase()] || 0) < toNumber(m[2]);
  if (/^an opponent controls more (creatures|lands) than you$/i.test(c)) { const k = /creature/i.test(c) ? 'creature' : 'land'; return !!other && permanents(other).filter(p => isA(p, k)).length > permanents(g).filter(p => isA(p, k)).length; }
  if ((m = /^you have (\w+) or more creature cards in your graveyard$/i.exec(c))) return g.zones.graveyard.filter(iid => isA(g.cards[iid], 'creature')).length >= toNumber(m[1]);
  // Lorehold Archivist: "if there are three or more artifact and/or creature cards in your graveyard"
  if ((m = /^there are (\w+) or more (.+?) cards in your graveyard$/i.exec(c))) return g.zones.graveyard.filter(iid => cardFits(g.cards[iid], m[2])).length >= toNumber(m[1]);
  // Naktamun Lorespinner: "if a player has one or fewer cards in hand"
  if ((m = /^a player has (\w+) or fewer cards in hand$/i.exec(c))) return [g, other].filter(t => t && t.zones).some(t => t.zones.hand.length <= toNumber(m[1]));
  if (/^you control the artifact with the greatest mana value/i.test(c)) { const all = [g, other].filter(Boolean).flatMap(t => permanents(t).filter(p => isA(p, 'artifact')).map(p => ({ t, k: cmcOfInst(p, defOf) }))); const top = Math.max(-1, ...all.map(x => x.k)); return all.some(x => x.t === g && x.k === top); }
  if (/^you control the creature with the greatest power/i.test(c)) { const all = [g, other].filter(Boolean).flatMap(t => creatures(t).map(p => ({ t, k: powOf(p) }))); const top = Math.max(-99, ...all.map(x => x.k)); return all.some(x => x.t === g && x.k === top); }
  if ((m = /^an opponent was dealt (\d+) or more damage this turn$/i.exec(c))) return !!other && (other.lostLife || 0) >= Number(m[1]);
  if (/^you control three or more lands with the same name$/i.test(c)) { const n = {}; permanents(g).filter(G.isLand).forEach(p => { n[p.name] = (n[p.name] || 0) + 1; }); return Object.values(n).some(k => k >= 3); }
  if ((m = /^you have at least (\d+) life more than your starting life total$/i.exec(c))) return g.life >= (g.commander ? 40 : 20) + Number(m[1]);
  if ((m = /^you attacked with creatures with total power (\d+) or greater this combat$/i.exec(c))) return creatures(g, p => p.attacking).reduce((n, p) => n + Math.max(0, powOf(p)), 0) >= Number(m[1]);
  if (/^it's attacking the player with the most life/i.test(c)) return g.oppLife == null || g.oppLife >= g.life;
  if (/^you discarded a card this way$/i.test(c)) return (g.wayCount || 0) > 0;
  if (/^it had counters on it$/i.test(c)) return !!(ctx.left && ctx.left.hadCounters);
  // Level Up's: "Then if it has power 10 or greater, draw a card." (the creature itself)
  if ((m = /^(?:it|this creature) has power (\d+) or greater$/i.exec(c))) return !!ctx.self && ctx.self.zone === 'battlefield' && stats(ctx.self, factsOf(ctx.self, defOf)).pow >= Number(m[1]);
  // Intermediate Chirography: "if a modified creature died under your control this turn" (died: s.modifiedDiedTurn)
  if (/^a modified creature died under your control this turn$/i.test(c)) return g.modifiedDiedTurn === g.turn;
  if ((m = /^an? (\w+) died under your control this turn$/i.exec(c))) return g.myDeathsTurn === g.turn && (g.myDead || []).some(d => isA(d, m[1])); // Brimaz (afterDeath's myDead)
  // Yavimaya Bloomsage: "Then if that creature has power 7 or greater, …" (the creature it targeted: g.lastTarget)
  if ((m = /^that creature has power (\d+) or greater$/i.exec(c))) {
    const t = g.lastTarget;
    const p = t && t.s.cards[t.iid];
    return !!p && p.zone === 'battlefield' && stats(p, factsOf(p, defOf)).pow >= Number(m[1]);
  }
  // Mana Bloom: "if this enchantment has no charge counters on it"
  if ((m = /^this (\w+) has no ([\w+/-]+) counters on it$/i.exec(c))) return !!ctx.self && !((ctx.self.counters || {})[m[2].toLowerCase()] > 0);
  if (/^you control your commander$/i.test(c)) return permanents(g).some(p => p.commander);
  if (/noncreature spell this turn$/i.test(c)) return (g.castThisTurn || []).some(x => !/\bcreature\b/i.test(front(x.typeLine))) && g.spellTurn === g.turn;
  // Rootha, Hall of Oracles: "if you've cast an instant or sorcery spell this turn"
  if (/^you've cast an instant or sorcery spell this turn$/i.test(c)) return g.spellTurn === g.turn && (g.castThisTurn || []).some(x => /\b(instant|sorcery)\b/i.test(front(x.typeLine)));
  // The Lord of the Rings precons. Galadriel, Éowyn, Motivated Pony: "if another Elf entered the battlefield under your control this turn".
  if ((m = /^(another )?(?:an? )?(\w+) entered the battlefield under your control this turn$/i.exec(c))) return permanents(g).some(p => !(m[1] && p === self) && isA(p, m[2]) && p.enteredTurn === g.turn);
  // Frodo: "if Frodo is your Ring-bearer and the Ring has tempted you two or more times this game"
  if ((m = /^(.+?) is your ring-bearer and the ring has tempted you (\w+) or more times this game$/i.exec(c))) return !!self.iid && g.ringBearer === self.iid && (g.ringTempts || 0) >= toNumber(m[2]);
  if ((m = /^you don't control an? (\w+)$/i.exec(c))) return !permanents(g).some(p => isA(p, m[1])); // Butterbur
  if (/^an opponent has more cards in hand than you$/i.test(c)) return !!other && other.zones.hand.length > g.zones.hand.length; // Sunset Revelry
  if (/^you cast this spell during your main phase$/i.test(c)) return !g.offTurn && !creatures(g).some(p => p.attacking); // Unbreakable Formation: your turn, not in combat
  if (/^this spell was cast from a graveyard$/i.test(c)) return self.castFrom === 'graveyard'; // Increasing Devotion's flashback
  if (/^this spell wasn't cast from a graveyard$/i.test(c)) return self.castFrom !== 'graveyard';
  if ((m = /^the discarded card was an? (\w+) card$/i.exec(c))) return (g.lastDiscarded || []).some(t => new RegExp(`\\b${m[1]}\\b`, 'i').test(front(t))); // Moria Scavenger
  if ((m = /^you have (\d+) or more life$/i.exec(c))) { const game = gameOf(g, ctx); return (game ? lifeOf(game, isOpps(game, g) ? 'opp' : 'you') : g.life) >= Number(m[1]); } // Bilbo
  if ((m = /^you attacked with (\w+) or more creatures this turn$/i.exec(c))) return !!g.attackedWith && g.attackedWith.turn === g.turn && g.attackedWith.n >= toNumber(m[1]); // Windbrisk Heights
  return null;
}

// "Reveal cards from the top of your library until you reveal a creature card. Put that card onto
// the battlefield and the rest on the bottom of your library in a random order." (one part, see
// effectParts) and its kin: Jace, Nissa, Atla Palani, Bag of Tricks (the die's result), Mass
// Polymorph ("that many"), Kindred Summons (X of the chosen type), Heirloom Blade (shares a type
// with the creature that died), Jhoira (the opponent's library), Proteus Staff (the controller of
// the creature it put away), Dack Fayden (given to the opponent, goaded) and Illuna (exiled until).
const REVEAL = /^(?:then )?(target opponent |that creature's controller )?(reveal|exile)s? cards from the top of (?:your|their) library until (?:you|they) (?:reveal|exile) (a|an|that many|x|one|two|three|\d+) (.+?) cards?( of the chosen type)?( with mana value equal to the result| that shares a creature type with it)?(?:, where x is the number of (.+?))?[.,] (.+)$/i;
function revealSpec(text) {
  const m = REVEAL.exec(String(text).trim().replace(/\.$/, ''));
  if (!m) return null;
  const tail = m[8].toLowerCase();
  const to = /onto the battlefield or into your hand/.test(tail) ? 'battlefield' : /onto the battlefield/.test(tail) ? 'battlefield' : /into your hand/.test(tail) ? 'hand' : null;
  const rest = /the rest (?:of the revealed cards )?on the bottom/.test(tail) ? 'bottom' : /shuffle/.test(tail) ? 'shuffle' : /^exile/i.test(m[2]) ? 'exile' : null;
  if (!to || !rest) return null;
  return {
    theirs: /target opponent/i.test(m[1] || ''), controller: /controller/i.test(m[1] || ''), n: m[3].toLowerCase(), what: m[4].toLowerCase(),
    chosen: !!m[5], mv: /mana value/i.test(m[6] || ''), shares: /shares/i.test(m[6] || ''), xOf: m[7] || null, to, rest,
    loseMv: /lose life equal to that permanent's mana value/.test(tail), give: /each opponent gains control/.test(tail), goad: /goaded for the rest of the game/.test(tail),
  };
}
function revealUntil(g, spec, ctx) {
  const defOf = defOfCtx(ctx);
  const other = otherOf(g, ctx);
  const self = (ctx && ctx.self) || {};
  const t = spec.theirs ? other : spec.controller ? ctx.revealOn : g;
  if (!t) return false; // online: the other player's library is theirs to reveal
  let n = /^(a|an|one)$/.test(spec.n) ? 1 : spec.n === 'that many' ? g.wayCount || 0 : toNumber(spec.n);
  if (spec.n === 'x') n = /of that type$/i.test(spec.xOf || '') ? creatures(g, c => !!self.chosenType && isA(c, self.chosenType)).length : countOf(g, spec.xOf || '', self) || 0;
  const fits = c => cardFits(c, spec.what) && (!spec.chosen || (!!self.chosenType && isA(c, self.chosenType)))
    && (!spec.mv || cmcOfInst(c, defOf) === ctx.roll) && (!spec.shares || sharesType(c, ctx.dead || self));
  const shown = [];
  const hits = [];
  while (hits.length < n && t.zones.library.length) {
    const iid = t.zones.library.shift();
    shown.push(iid);
    if (fits(t.cards[iid])) hits.push(iid);
  }
  const rest = shown.filter(iid => !hits.includes(iid));
  const names = hits.map(iid => t.cards[iid].name);
  // Where the cards go: the battlefield (or a hand) on the revealing table, or yours from an opponent's library (Jhoira).
  const dest = spec.theirs ? g : t;
  for (const iid of hits) {
    let inst = t.cards[iid];
    if (dest !== t) {
      t.zones.library.unshift(iid); // takeCard takes it from its zone
      inst = takeCard(t, iid, dest, 'exile', { defOf, quiet: true });
    }
    G.move(dest, inst.iid, spec.to, { put: true });
    if (spec.loseMv) dest.life -= cmcOfInst(inst, defOf);
    if (spec.to === 'battlefield' && (spec.give || spec.goad)) giveAway(g, inst, other, spec, defOf);
  }
  if (spec.rest === 'bottom') t.zones.library.push(...G.shuffleArray(rest));
  else if (spec.rest === 'shuffle') { t.zones.library.push(...rest); G.shuffle(t); } else rest.forEach(iid => { t.zones.library.unshift(iid); G.move(t, iid, 'exile'); });
  G.log(g, `${self.name || 'Effect'}: revealed ${shown.length} card${shown.length === 1 ? '' : 's'}${names.length ? ` and put ${andList(names)} ${spec.to === 'hand' ? 'into the hand' : 'onto the battlefield'}` : `, no ${spec.what} card`}${rest.length ? `; the rest went ${spec.rest === 'bottom' ? 'on the bottom' : spec.rest === 'exile' ? 'to exile' : 'back in and were shuffled'}` : ''}.`);
  g.revealedCount = shown.length; // Audacious Reshapers: "the number of cards revealed this way"
  return hits;
}
// Dack Fayden: the creature it put onto the battlefield goes to the opponent, goaded for the rest of the game.
function giveAway(g, inst, other, spec, defOf) {
  inst.goad = { by: roleOf(g), forever: true };
  if (!spec.give) return;
  if (!other) { G.log(g, `Give ${inst.name} to an opponent (they gain control of it; do that by hand).`); return; }
  const theirs = takeCard(g, inst.iid, other, 'exile', { quiet: true, defOf });
  other.zones.exile.splice(other.zones.exile.indexOf(theirs.iid), 1);
  theirs.zone = 'battlefield';
  other.zones.battlefield.push(theirs.iid);
  G.place(other, theirs);
  theirs.enteredTurn = other.turn;
  G.log(g, `${inst.name} went to the opponent, goaded for the rest of the game.`);
}
// Goad: "Until your next turn, that creature attacks each combat if able and attacks a player other
// than you if able." (by: 'you' or 'opp', whose effect it was; forever: Dack Fayden's)
function goad(g, inst) {
  inst.goad = { by: roleOf(g), until: g.turn };
  G.log(g, `${inst.name} is goaded.`);
}
// "At the beginning of the next end step, …": game.atEnd keeps them until then (runAtEnd).
// item: { sacrifice: iid } (Venser's copies), { back: iid, to } (Avacyn, Rienne: a card returns),
// { effect, srcIid } (Synthetic Destiny). t: the table it's for.
// An aura put onto the battlefield without a creature (Ghoulish Impetus coming back, Songbirds' Blessing's find): one that hurts goes on
// the other side's best creature (yours on Opp's: aura.enchanting), any other on its controller's best creature; with none, the graveyard.
function placeAura(game, t, aura, defOf) {
  const bonus = attachBonus(oracleText(aura, defOf));
  const harmful = bonus.goad || bonus.cantAttack || bonus.cantBlock || bonus.loseAll || bonus.noAbilities || bonus.pow < 0 || bonus.monarchControls; // Fealty to the Realm: on their best one
  const best = list => list.sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
  const opp = game.bot && game.bot.s;
  if (harmful && t === game && opp) {
    const host = best(creatures(opp, c => !c.faceDown));
    if (host) {
      aura.enchanting = { pid: 'bot', iid: host.iid, name: host.name, bonus };
      syncAuras(game);
      return G.log(t, `${aura.name} is on Opp's ${host.name}.`);
    }
  }
  const host = !harmful && best(creatures(t, c => !c.faceDown && c !== aura));
  if (host) return G.attach(t, aura.iid, host.iid, bonus);
  G.move(t, aura.iid, 'graveyard');
  G.log(t, `${aura.name} had nothing to enchant and went to the graveyard.`);
}
// ---------- Opp's Auras ("Aura farming", Eriette, the Beguiler: archidekt.com/decks/27236441) ----------
// An Aura's first "Enchant …" line: which creatures it may go on ('any', 'own'), or null when it isn't a creature Aura Opp casts
// (Enchant player, land, Equipment, a creature card in a graveyard …).
function auraReach(text) {
  const m = /^enchant ([^\n(]+)$/im.exec(text || '');
  if (!m) return null;
  const what = m[1].trim().toLowerCase();
  if (/^creature you control\b/.test(what)) return 'own';
  if (/^(?:creature|permanent|nonland permanent|artifact or creature|creature or (?:planeswalker|vehicle|artifact)|creature, land, or planeswalker)$/.test(what)) return 'any';
  return null;
}
// Bad for the creature it's on: Arrest, Imprisoned in the Moon, -X/-X, goad, Necrotic Plague's "sacrifice this creature".
const auraHurts = bonus => !!(bonus.goad || bonus.cantAttack || bonus.cantBlock || bonus.loseAll || bonus.noAbilities || bonus.pow < 0 || bonus.monarchControls
  || (bonus.lines || []).some(l => /\bsacrifice this creature\b|\bdestroy this creature\b/i.test(l)));
// A table's id, kept with it (saved games too): which table Opp's Aura on "your" creature is on. In computer-vs-computer
// turns (Autoplay, pods) another computer's table plays "you", so syncAuras only applies an Aura to the table it was cast at.
let tableIds = 0;
const tableId = t => t.tableId || (t.tableId = 'T' + Date.now().toString(36) + (++tableIds));
// Eriette, the Beguiler on table t.
const hasEriette = (t, defOf) => !!t && !!t.zones && permanents(t).some(c => oracleLines(c, defOf).some(l => NEAR.ERIETTE.test(l)));
// Where Opp's Aura would go: { target: { inst, st } (your creature) | null (its own best creature), priority }, or null (nowhere worth it).
// With Eriette out, an Aura goes on your best nonland creature it would take (mana value up to the Aura's).
function oppAuraPlan(game, inst, you, defOf) {
  const s = game.bot.s;
  const text = oracleText(inst, defOf);
  const reach = auraReach(text);
  if (!reach) return null;
  const bonus = attachBonus(text);
  const own = creatures(s, c => !c.faceDown && c !== inst);
  if (reach === 'any' && hasEriette(s, defOf)) {
    const mv = cmcOfInst(inst, defOf);
    const take = bestTarget(you.filter(c => cmcOfInst(c.inst, defOf) <= mv && !G.isLand(c.inst)));
    if (take) return { target: take, priority: 6 };
  }
  if (auraHurts(bonus)) {
    if (reach !== 'any') return null;
    const hit = bestTarget(you);
    return hit && value(hit.st) >= 3 ? { target: hit, priority: 4 } : null;
  }
  return own.length ? { target: null, priority: 0 } : null;
}
// Opp's Aura resolves: on your creature (target; it stays on Opp's table with aura.enchanting = { pid: 'you', … }, see syncAuras),
// or attached to its own best creature. Eriette's steal is done by syncAuras.
function castOppAura(game, defOf, inst, target, note) {
  const s = game.bot.s;
  const bonus = attachBonus(oracleText(inst, defOf));
  onOpp(game, () => G.move(s, inst.iid, 'battlefield', inst.zone === 'graveyard' ? { cast: true } : {}));
  spellCast(game, s, inst, defOf, null); // "whenever you cast" (Pearl-Ear, Killian, enchantresses)
  if (inst.zone !== 'battlefield') return note(`cast ${inst.name}`);
  if (target && target.inst && target.inst.zone === 'battlefield' && game.cards[target.inst.iid] === target.inst) {
    inst.enchanting = { pid: 'you', iid: target.inst.iid, name: target.inst.name, bonus, table: tableId(game) };
    G.log(s, `Opp's ${inst.name} is on your ${target.inst.name}.`);
    note(`cast ${inst.name} on your ${target.inst.name}`);
    syncAuras(game);
    return;
  }
  const best = creatures(s, c => !c.faceDown && c !== inst).sort((a, b) => value(stats(b, factsOf(b, defOf))) - value(stats(a, factsOf(a, defOf))))[0];
  if (!best || auraHurts(bonus)) {
    G.move(s, inst.iid, 'graveyard');
    G.log(s, `Opp's ${inst.name} had nothing to enchant and went to the graveyard.`);
    return note(`cast ${inst.name}`);
  }
  G.attach(s, inst.iid, best.iid, bonus);
  note(`cast ${inst.name} on its ${best.name}`);
}
// Eriette, the Beguiler: "Whenever an Aura you control becomes attached to a nonland permanent an opponent controls with mana value
// less than or equal to that Aura's mana value, gain control of that permanent for as long as that Aura is attached to it."
// from: the host's table; to: the Aura's. Returns the taken permanent (now on table to, with the Aura attached), or null.
// game: your table (the one Opp's Auras on your creatures name, see tableId).
function eriettesTake(game, from, to, aura, host, defOf) {
  if (!hasEriette(to, defOf) || G.isLand(host) || cmcOfInst(host, defOf) > cmcOfInst(aura, defOf)) return null;
  const mine = switchSides(game, from, to, host, defOf);
  if (!mine) return null;
  const bonus = (aura.enchanting && aura.enchanting.bonus) || attachBonus(oracleText(aura, defOf));
  delete aura.enchanting;
  G.attach(to, aura.iid, mine.iid, bonus);
  if (mine.boosts) { delete mine.boosts['you:' + aura.iid]; delete mine.boosts['opp:' + aura.iid]; if (!Object.keys(mine.boosts).length) delete mine.boosts; }
  mine.eriette = aura.iid; // back to its owner once this Aura isn't on it (eriettesReturn)
  G.log(to, `Eriette, the Beguiler: gained control of ${mine.name} with ${aura.name}.`);
  return mine;
}
// A permanent moves from table from to table to (gainControl), and what's on it comes along: Auras of the table it leaves stay
// there, now on a creature across the table (enchanting); Auras of the table it joins that were on it across the table become
// plain attachments there; Equipment falls off. game: your table. Returns the permanent on table to, or null.
function switchSides(game, from, to, host, defOf) {
  const stay = G.attachmentsOf(from, host.iid).map(id => from.cards[id]).filter(Boolean);
  stay.forEach(a => G.detach(from, a.iid, true));
  const along = permanents(to).filter(a => a.enchanting && a.enchanting.iid === host.iid && a.enchanting.pid === (from === game ? 'you' : 'bot'));
  const keys = new Set([...stay.map(a => a.iid), ...along.flatMap(a => ['you:' + a.iid, 'opp:' + a.iid])]);
  const mine = gainControl(from, host.iid, to, defOf);
  if (!mine) return null;
  if (mine.boosts) { keys.forEach(k => delete mine.boosts[k]); if (!Object.keys(mine.boosts).length) delete mine.boosts; } // re-added as they attach
  along.forEach(a => { const b = a.enchanting.bonus || attachBonus(oracleText(a, defOf)); delete a.enchanting; G.attach(to, a.iid, mine.iid, b); });
  for (const a of stay) {
    if (!G.isAura(a)) continue; // Equipment: unattached, stays with its controller
    const b = attachBonus(oracleText(a, defOf));
    a.enchanting = to === game ? { pid: 'you', iid: mine.iid, name: mine.name, bonus: b, seen: true, table: tableId(game) } : { pid: 'bot', iid: mine.iid, name: mine.name, bonus: b, seen: true };
  }
  return mine;
}
// A permanent Eriette took goes back to table back once its Aura is gone or attached to something else. game: your table.
function eriettesReturn(game, t, back, defOf) {
  for (const iid of [...t.zones.battlefield]) {
    const c = t.cards[iid];
    if (!c || !c.eriette) continue;
    if (!c.owner) { delete c.eriette; continue; } // its owner's again (it died or was bounced and came back): nothing to give back
    const aura = t.cards[c.eriette];
    if (aura && aura.zone === 'battlefield' && aura.attachedTo === c.iid) continue;
    const home = switchSides(game, t, back, c, defOf);
    if (home) { delete home.eriette; G.log(back, `${home.name} came back: the Aura that took it with Eriette is gone.`); }
  }
}

function atNextEnd(game, t, item) {
  game.atEnd = [...(game.atEnd || []), { who: roleOf(t), ...item }];
}
