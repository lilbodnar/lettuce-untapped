// The computer opponent is split over simulator/js/bot/*.js. The browser loads them with script tags
// (simulator/index.html) and Node with simulator/js/bot.js (BOT_PARTS): both must list every file, in
// the same order.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const sim = path.join(__dirname, '..', 'simulator');
const loader = fs.readFileSync(path.join(sim, 'js', 'bot.js'), 'utf8');
const parts = JSON.parse(/BOT_PARTS\s*=\s*(\[[^\]]*\])/.exec(loader)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));

test('simulator/index.html loads every bot part, in the order bot.js runs them', () => {
  const html = fs.readFileSync(path.join(sim, 'index.html'), 'utf8');
  const tags = [...html.matchAll(/<script src="js\/bot\/([^"]+)\.js"><\/script>/g)].map(m => m[1]);
  assert.deepStrictEqual(tags, parts);
  assert.ok(!/src="js\/bot\.js"/.test(html), 'the page loads the parts, not the Node loader');
  // between skip-lines.js (which they read) and autoplay.js (which reads Bot)
  const at = s => html.indexOf(s);
  assert.ok(at('js/skip-lines.js') < at('js/bot/') && at('js/bot/11-limits.js') < at('js/autoplay.js'));
});

test('every file in simulator/js/bot is a listed part', () => {
  const files = fs.readdirSync(path.join(sim, 'js', 'bot')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)).sort();
  assert.deepStrictEqual(files, [...parts].sort());
});

test('require(bot.js) gives Bot, with what the other files use', () => {
  const Bot = require('../simulator/js/bot.js');
  for (const k of ['create', 'combatAll', 'approximations']) assert.strictEqual(typeof Bot[k], 'function', k);
  assert.strictEqual(require('../simulator/js/bot.js'), Bot, 'loaded once');
});
