// Helpers the card tests share. Require it after game.js and bot.js, as the tests already do.
const assert = require('node:assert/strict');
const Bot = require('../simulator/js/bot.js');
const Coverage = require('../simulator/js/coverage.js');

// The line as the simulator reads it (wp-lines.js and bot.js's own rewrites).
const plain = l => Bot.parts.plainLine(l);

// Every card in cards ({ id: card }) is done for you: no line has a gap.
function assertAllDone(cards) {
  for (const [id, card] of Object.entries(cards)) {
    const r = Coverage.check(card);
    assert.equal(r.you, 'all', `${id}: ${JSON.stringify(r.lines.filter(l => l.gaps.length).map(l => l.gaps))}`);
  }
}

module.exports = { plain, assertAllDone };
