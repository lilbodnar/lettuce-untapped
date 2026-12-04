/*
 * The computer opponent ("Opp") for playing alone. It plays its own deck with simple rules:
 * a land each turn, the biggest spells it can afford, attacks that look safe, and blocks that
 * keep it alive. It understands creatures, mana rocks, simple removal ("destroy target creature",
 * "deals 3 damage to any target") and simple card draw. Other card text is ignored.
 *
 * Its table is a second game state (see game.js) kept in game.bot.s, so saving and Undo cover it.
 * Opp's life is game.oppLife, the same number the Opp counter has always shown.
 * No screen code lives here; app.js asks you for blocks and draws Opp's table.
 *
 * The code is in the files of simulator/js/bot/, listed in BOT_PARTS in the order they run.
 * They share one scope, the way scripts on a web page do: each file sees what the files before it
 * declared, and everything is there once the last one has run. The last one declares Bot, the part
 * the other files use.
 *   - In the browser, simulator/index.html loads them with one <script> tag each, in this order.
 *     This file isn't loaded there. (A test checks that index.html lists the same files in order.)
 *   - In Node (the tests and tools), require('./bot.js') runs them the same way and returns Bot.
 * To add a file, add it here and in simulator/index.html.
 */
const BOT_PARTS = ['01-basics', '02-deck-lines', '03-effects-1', '04-effects-2', '05-effects-3', '06-effects-4',
  '07-targets', '08-near', '09-triggers', '10-abilities', '11-limits'];

if (typeof module !== 'undefined' && module.exports) {
  const vm = require('vm');
  const fs = require('fs');
  const path = require('path');
  // What the parts read from the page's other scripts.
  if (typeof Game === 'undefined') global.Game = require('./game.js');
  if (typeof WpLines === 'undefined') global.WpLines = require('./wp-lines.js');
  if (typeof SkipLines === 'undefined') global.SkipLines = require('./skip-lines.js');
  // runInThisContext runs each file as a script of its own, in the one global scope they all share.
  for (const part of BOT_PARTS) {
    const file = path.join(__dirname, 'bot', `${part}.js`);
    vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
  }
  module.exports = vm.runInThisContext('Bot');
}
