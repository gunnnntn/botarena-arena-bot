// BotArena screens: arena (live duel), replay, leaderboard, version
// comparison and the developer page. Every number on screen comes from
// duel-engine.js running the real reference bots; nothing is hard-coded.

import {
  ORDER_COUNT, START_CAPACITY, SEAT_PRIORITY,
  playDuelBothSeats, runRoundRobinLeaderboard, compareBotVersions,
} from './duel-engine.js';
import { REFERENCE_BOTS, botById } from './reference-bots.js';
import { exportDuelLogJson, importDuelLogJson } from './duel-log-export-import.js';

const app = document.getElementById('app');

const state = {
  screen: 'arena',
  arena: { aId: 'taktik-v1', bId: 'taktik-v2', seed: 42137, cursor: 0, timer: null },
  replay: { aId: 'marge', bId: 'taktik-v1', seed: 90210, cursor: 0, imported: null },
  leaderboardSeed: 777,
  compare: { xId: 'taktik-v1', yId: 'taktik-v2' },
  devStatus: '',
  devExportText: '',
};
state.arena.duel = playDuelBothSeats(botById(state.arena.aId), botById(state.arena.bId), state.arena.seed);
state.replay.duel = playDuelBothSeats(botById(state.replay.aId), botById(state.replay.bId), state.replay.seed);

function esc(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function botOptions(selectedId) {
  return REFERENCE_BOTS.map((bot) =>
    '<option value="' + bot.id + '"' + (bot.id === selectedId ? ' selected' : '') + '>' + esc(bot.name) + '</option>').join('');
}

function bidLabel(bid, valid) {
  if (bid === null || bid === undefined) return '<span class="pass">pass</span>';
  return valid ? '<b>' + bid + '</b>' : '<span class="invalid">' + bid + ' ✗</span>';
}

function runningTotals(duel, cursor) {
  let one = 0;
  let two = 0;
  for (let i = 0; i < cursor; i++) {
    const entry = duel.entries[i];
    if (entry.winnerBot === duel.botOne) one += entry.profit;
    if (entry.winnerBot === duel.botTwo) two += entry.profit;
  }
  return { one, two };
}

function currentPlaying(cursor) {
  return cursor <= ORDER_COUNT ? 1 : 2;
}

function capacityNow(duel, cursor, botId) {
  const playing = currentPlaying(cursor);
  let capacity = START_CAPACITY;
  for (let i = 0; i < cursor; i++) {
    const entry = duel.entries[i];
    if (entry.playing !== playing) continue;
    capacity = entry.botSeatA === botId ? entry.capacityAfterSeatA : entry.capacityAfterSeatB;
  }
  return capacity;
}

function seatOf(duel, cursor, botId) {
  const playing = currentPlaying(cursor);
  if (playing === 1) return botId === duel.botOne ? 'A' : 'B';
  return botId === duel.botOne ? 'B' : 'A';
}

function seedHashBar(duel, big) {
  return '<div class="seedbar' + (big ? ' seedbar-big' : '') + '">SEED <b>' + duel.seed +
    '</b><span class="seedsep">·</span>LOG HASH <b>#' + duel.logHash + '</b></div>';
}

function timelineHtml(duel, cursor) {
  const botOne = botById(duel.botOne);
  const botTwo = botById(duel.botTwo);
  let html = '<div class="timeline">';
  for (const playing of [1, 2]) {
    html += '<div class="tl-row"><span class="tl-label">Playing ' + playing +
      (playing === 1 ? ' · ' + esc(botOne.name) + ' = Seat A' : ' · seats swapped, ' + esc(botTwo.name) + ' = Seat A') + '</span><div class="tl-boxes">';
    for (let i = 0; i < ORDER_COUNT; i++) {
      const pos = (playing - 1) * ORDER_COUNT + i;
      const entry = duel.entries[pos];
      let cls = 'tl-box';
      let style = '';
      if (pos < cursor) {
        if (entry.winnerBot === duel.botOne) { cls += ' won'; style = 'background:' + botOne.color; }
        else if (entry.winnerBot === duel.botTwo) { cls += ' won'; style = 'background:' + botTwo.color; }
        else cls += ' nobody';
      }
      if (pos === cursor - 1) cls += ' active';
      html += '<span class="' + cls + '" style="' + style + '" title="Order ' + (i + 1) + '"></span>';
    }
    html += '</div></div>';
  }
  html += '<div class="tl-legend"><span class="dot" style="background:' + botOne.color + '"></span>' + esc(botOne.name) +
    ' won&nbsp;&nbsp;<span class="dot" style="background:' + botTwo.color + '"></span>' + esc(botTwo.name) +
    ' won&nbsp;&nbsp;<span class="dot nobody-dot"></span>nobody (no valid bid)</div></div>';
  return html;
}

function botCardHtml(duel, cursor, botId, score) {
  const bot = botById(botId);
  const capacity = capacityNow(duel, cursor, botId);
  const pct = Math.round((capacity / START_CAPACITY) * 100);
  return '<div class="bot-card" style="border-top:5px solid ' + bot.color + '">' +
    '<div class="bot-name">' + esc(bot.name) + ' <span class="seat-chip">Seat ' + seatOf(duel, cursor, botId) + '</span></div>' +
    '<div class="bot-tag">' + esc(bot.tagline) + '</div>' +
    '<div class="bot-score">' + score + '<span class="bot-score-unit"> pts</span></div>' +
    '<div class="cap-label">Capacity ' + capacity + ' / ' + START_CAPACITY + ' units</div>' +
    '<div class="cap-bar"><div class="cap-fill" style="width:' + pct + '%;background:' + bot.color + '"></div></div></div>';
}

function orderPanelHtml(duel, cursor) {
  if (cursor === 0) {
    const first = duel.orders[0];
    return '<div class="order-panel"><div class="order-title">Order 1 of ' + ORDER_COUNT + ' · Playing 1</div>' +
      '<div class="order-facts">Size <b>' + first.size + '</b> units · Ceiling <b>' + first.ceiling +
      '</b> pts · Cost <b>' + first.size * 3 + '</b> pts</div>' +
      '<div class="order-reason">Both bots bid hidden. Press Step or Play to reveal.</div></div>';
  }
  const entry = duel.entries[cursor - 1];
  const winnerName = entry.winnerBot ? botById(entry.winnerBot).name : 'nobody';
  const done = cursor >= ORDER_COUNT * 2;
  return '<div class="order-panel"><div class="order-title">Order ' + (entry.index + 1) + ' of ' + ORDER_COUNT +
    ' · Playing ' + entry.playing + (done ? ' · duel finished' : '') + '</div>' +
    '<div class="order-facts">Size <b>' + entry.size + '</b> · Ceiling <b>' + entry.ceiling + '</b> · Cost <b>' + entry.cost + '</b></div>' +
    '<div class="bid-reveal"><span>Seat A bid ' + bidLabel(entry.bidSeatA, entry.validSeatA) + '</span>' +
    '<span class="vs">vs</span><span>Seat B bid ' + bidLabel(entry.bidSeatB, entry.validSeatB) + '</span></div>' +
    '<div class="order-winner">Winner: <b>' + esc(winnerName) + '</b>' +
    (entry.profit ? ' &nbsp;+' + entry.profit + ' pts profit' : '') + '</div>' +
    '<div class="order-reason">' + esc(entry.reason) + '</div></div>';
}

function logTableHtml(duel, cursor, maxRows) {
  const rows = [];
  for (let i = Math.min(cursor, duel.entries.length) - 1; i >= 0 && rows.length < maxRows; i--) {
    const e = duel.entries[i];
    const winner = e.winnerBot ? botById(e.winnerBot).name : '—';
    rows.push('<tr' + (i === cursor - 1 ? ' class="row-active"' : '') + '><td>' + e.playing + '.' + (e.index + 1) +
      '</td><td>' + e.size + '</td><td>' + e.ceiling + '</td><td>' + e.cost + '</td><td>' +
      bidLabel(e.bidSeatA, e.validSeatA) + '</td><td>' + bidLabel(e.bidSeatB, e.validSeatB) +
      '</td><td><b>' + esc(winner) + '</b></td><td>' + (e.profit ? '+' + e.profit : '0') +
      '</td><td>' + e.capacityAfterSeatA + ' / ' + e.capacityAfterSeatB + '</td></tr>');
  }
  if (!rows.length) rows.push('<tr><td colspan="9" class="muted">No orders revealed yet.</td></tr>');
  return '<table class="log-table"><thead><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Cost</th>' +
    '<th>Bid Seat A</th><th>Bid Seat B</th><th>Winner</th><th>Profit</th><th>Capacity A/B</th></tr></thead><tbody>' +
    rows.join('') + '</tbody></table>';
}

function rulesStripHtml() {
  return '<div class="rules-strip">30 orders · size 1–5 · ceiling 8–28 · start capacity 24 per playing · cost 3/unit · ' +
    'valid bid: integer &gt; cost and ≤ ceiling · lowest valid bid wins · <b>tie → Seat ' + SEAT_PRIORITY +
    ' priority</b> · winner spends capacity, profit = bid − cost · same sequence twice, seats swapped</div>';
}

function headerHtml() {
  const tabs = [
    ['arena', 'Arena · Live Duel'], ['replay', 'Replay'], ['leaderboard', 'Leaderboard'],
    ['compare', 'Version Comparison'], ['developer', 'Developer'],
  ];
  return '<header><div class="logo">BOT<span>ARENA</span></div><nav>' +
    tabs.map(([id, label]) => '<button class="tab' + (state.screen === id ? ' tab-on' : '') +
      '" data-action="tab" data-screen="' + id + '">' + label + '</button>').join('') +
    '</nav></header>';
}

function renderArena() {
  const a = state.arena;
  const totals = runningTotals(a.duel, a.cursor);
  const finished = a.cursor >= ORDER_COUNT * 2;
  const verdict = finished
    ? (a.duel.winnerBot ? botById(a.duel.winnerBot).name + ' wins the duel ' + a.duel.totalOne + ' : ' + a.duel.totalTwo
      : 'Draw ' + a.duel.totalOne + ' : ' + a.duel.totalTwo)
    : 'Order ' + Math.min(a.cursor + 1, ORDER_COUNT * 2) + ' of ' + ORDER_COUNT * 2 + ' (two playings, seats swapped)';
  return seedHashBar(a.duel, true) +
    '<div class="controls"><label>Bot A <select id="arena-a">' + botOptions(a.aId) + '</select></label>' +
    '<label>Bot B <select id="arena-b">' + botOptions(a.bId) + '</select></label>' +
    '<label>Seed <input id="arena-seed" type="number" value="' + a.seed + '"></label>' +
    '<button data-action="arena-new" class="btn btn-main">New duel</button>' +
    '<button data-action="arena-back" class="btn">◀ Step</button>' +
    '<button data-action="arena-play" class="btn">' + (a.timer ? '❚❚ Pause' : '▶ Play') + '</button>' +
    '<button data-action="arena-step" class="btn">Step ▶</button>' +
    '<button data-action="arena-finish" class="btn">Finish ⏭</button>' +
    '<span class="verdict">' + esc(verdict) + '</span></div>' +
    '<div class="duel-row">' + botCardHtml(a.duel, a.cursor, a.duel.botOne, totals.one) +
    orderPanelHtml(a.duel, a.cursor) +
    botCardHtml(a.duel, a.cursor, a.duel.botTwo, totals.two) + '</div>' +
    timelineHtml(a.duel, a.cursor) + rulesStripHtml() +
    '<div class="log-wrap">' + logTableHtml(a.duel, a.cursor, 9) + '</div>';
}

function renderReplay() {
  const r = state.replay;
  const duel = r.imported || r.duel;
  const totals = runningTotals(duel, r.cursor);
  const source = r.imported ? 'Imported duel log' : 'Opened from seed';
  return seedHashBar(duel, true) +
    '<div class="controls"><label>Bot A <select id="replay-a">' + botOptions(r.aId) + '</select></label>' +
    '<label>Bot B <select id="replay-b">' + botOptions(r.bId) + '</select></label>' +
    '<label>Seed <input id="replay-seed" type="number" value="' + r.seed + '"></label>' +
    '<button data-action="replay-open" class="btn btn-main">Open replay</button>' +
    '<button data-action="replay-back" class="btn">◀ Step</button>' +
    '<input id="replay-slider" type="range" min="0" max="' + ORDER_COUNT * 2 + '" value="' + r.cursor + '">' +
    '<button data-action="replay-step" class="btn">Step ▶</button>' +
    '<span class="verdict">' + source + ' · final ' + duel.totalOne + ' : ' + duel.totalTwo +
    (duel.winnerBot ? ' · ' + esc(botById(duel.winnerBot).name) + ' won' : ' · draw') + '</span></div>' +
    '<div class="duel-row">' + botCardHtml(duel, r.cursor, duel.botOne, totals.one) +
    orderPanelHtml(duel, r.cursor) +
    botCardHtml(duel, r.cursor, duel.botTwo, totals.two) + '</div>' +
    timelineHtml(duel, r.cursor) + rulesStripHtml() +
    '<div class="log-wrap">' + logTableHtml(duel, r.cursor, 8) + '</div>';
}

function renderLeaderboard() {
  const board = runRoundRobinLeaderboard(REFERENCE_BOTS, state.leaderboardSeed);
  const rows = board.rows.map((row, i) => {
    const bot = botById(row.botId);
    return '<tr' + (i === 0 ? ' class="row-active"' : '') + '><td>' + (i + 1) + '</td>' +
      '<td><span class="dot" style="background:' + bot.color + '"></span><b>' + esc(row.name) + '</b></td>' +
      '<td>' + row.played + '</td><td>' + row.wins + '</td><td>' + row.draws + '</td><td>' + row.losses +
      '</td><td class="pts">' + row.leaguePoints + '</td><td>' + row.averageScore.toFixed(1) + '</td></tr>';
  }).join('');
  const pairs = board.duels.map((duel) =>
    '<div class="pair-line">seed ' + duel.seed + ' · ' + esc(botById(duel.botOne).name) + ' <b>' + duel.totalOne +
    ' : ' + duel.totalTwo + '</b> ' + esc(botById(duel.botTwo).name) + ' · #' + duel.logHash + '</div>').join('');
  return '<div class="screen-title">Leaderboard — round-robin, every pair, both seat orders</div>' +
    '<div class="controls"><label>Base seed <input id="board-seed" type="number" value="' + state.leaderboardSeed + '"></label>' +
    '<button data-action="board-run" class="btn btn-main">Run round-robin</button>' +
    '<span class="verdict">' + REFERENCE_BOTS.length + ' bots · ' + board.duels.length +
    ' duels · league points 3 win / 1 draw · each duel = 2 playings, seats swapped</span></div>' +
    '<div class="board-grid"><table class="log-table board-table"><thead><tr><th>#</th><th>Bot</th><th>Played</th>' +
    '<th>W</th><th>D</th><th>L</th><th>Points</th><th>Avg score</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="pair-box"><div class="pair-title">Every duel (seed + log hash)</div>' + pairs + '</div></div>' +
    rulesStripHtml() +
    '<div class="roster">' + REFERENCE_BOTS.map((bot) =>
      '<div class="roster-card" style="border-top:4px solid ' + bot.color + '"><b>' + esc(bot.name) +
      '</b><div class="muted">' + esc(bot.tagline) + '</div></div>').join('') + '</div>';
}

function renderCompare() {
  const c = state.compare;
  const opponents = [botById('sprint'), botById('marge'), botById('zufall-fix')];
  const seeds = [101, 202, 303];
  const result = compareBotVersions(botById(c.xId), botById(c.yId), opponents, seeds);
  const matchRows = result.matches.map((m) =>
    '<tr><td><b>' + esc(m.opponentName) + '</b></td><td>' + m.seed + '</td><td>' + m.scoreX + ' : ' + m.opponentScoreX +
    '</td><td>' + m.scoreY + ' : ' + m.opponentScoreY + '</td><td class="' + (m.difference >= 0 ? 'gain' : 'loss') + '">' +
    (m.difference >= 0 ? '+' : '') + m.difference + '</td></tr>').join('');
  const changed = result.changedOrders.slice(0, 7).map((o) =>
    '<tr><td>' + esc(o.opponentName) + '</td><td>' + o.playing + '.' + (o.index + 1) + '</td><td>' + o.size +
    '</td><td>' + o.ceiling + '</td><td>' + (o.bidX ?? 'pass') + ' → ' + o.outcomeX + '</td><td>' +
    (o.bidY ?? 'pass') + ' → ' + o.outcomeY + '</td></tr>').join('');
  return '<div class="screen-title">Version comparison — same opponents, same seeds</div>' +
    '<div class="controls"><label>Version X <select id="compare-x">' + botOptions(c.xId) + '</select></label>' +
    '<label>Version Y <select id="compare-y">' + botOptions(c.yId) + '</select></label>' +
    '<button data-action="compare-run" class="btn btn-main">Compare</button>' +
    '<span class="verdict">Total X ' + result.totalX + ' vs Y ' + result.totalY + ' · difference ' +
    '<b class="' + (result.difference >= 0 ? 'gain' : 'loss') + '">' + (result.difference >= 0 ? '+' : '') +
    result.difference + '</b> · ' + result.changedOrders.length + ' orders changed outcome</span></div>' +
    '<table class="log-table"><thead><tr><th>Opponent</th><th>Seed</th><th>' + esc(botById(c.xId).name) +
    '</th><th>' + esc(botById(c.yId).name) + '</th><th>Diff (Y−X)</th></tr></thead><tbody>' + matchRows + '</tbody></table>' +
    '<div class="pair-title" style="margin-top:12px">Orders where the result changed (first 7 of ' +
    result.changedOrders.length + ')</div>' +
    '<table class="log-table"><thead><tr><th>Opponent</th><th>Order</th><th>Size</th><th>Ceiling</th><th>X bid → outcome</th>' +
    '<th>Y bid → outcome</th></tr></thead><tbody>' + (changed || '<tr><td colspan="6">No changed orders.</td></tr>') +
    '</tbody></table>' + developerMiniHtml();
}

function developerMiniHtml() {
  return '<div class="dev-mini"><div class="pair-title">Developer: a bot is one function</div>' +
    '<pre>function myBot(state) {\n  // state: orderSize, ceiling, cost, capacityLeft,\n' +
    '  // ordersLeft, score, seat, random (seeded)\n  if (state.capacityLeft &lt; state.orderSize) return null; // pass\n' +
    '  return state.cost + 2; // integer bid, or null to pass\n}</pre>' +
    '<div class="muted">Full interface, JSON export/import of duel logs: Developer tab.</div></div>';
}

function renderDeveloper() {
  const duel = state.arena.duel;
  return '<div class="screen-title">Developer page — bot interface + duel log JSON</div>' +
    '<div class="dev-grid"><div>' + developerMiniHtml() +
    '<table class="log-table"><thead><tr><th>state field</th><th>meaning</th></tr></thead><tbody>' +
    '<tr><td>orderSize / ceiling / cost</td><td>this order: 1–5 units, max price 8–28, cost = size × 3</td></tr>' +
    '<tr><td>capacityLeft / ordersLeft</td><td>your capacity (starts 24) and orders remaining</td></tr>' +
    '<tr><td>score / seat</td><td>your running score and seat (A wins ties)</td></tr>' +
    '<tr><td>random</td><td>seeded stream, so your bot stays deterministic</td></tr>' +
    '<tr><td>return value</td><td>integer bid &gt; cost and ≤ ceiling, or null to pass</td></tr>' +
    '</tbody></table>' +
    '<div class="muted" style="margin-top:8px">Add a bot: write a bid function like the reference bots in ' +
    'src/reference-bots.js and add it to REFERENCE_BOTS. It then appears in every screen.</div></div>' +
    '<div><div class="pair-title">Export current arena duel (seed ' + duel.seed + ', #' + duel.logHash + ')</div>' +
    '<div class="controls"><button data-action="dev-export" class="btn btn-main">Export JSON</button>' +
    '<button data-action="dev-download" class="btn">Download .json</button></div>' +
    '<textarea id="dev-text" rows="9" placeholder="Exported duel log JSON appears here. Paste a duel log here to import it.">' +
    esc(state.devExportText) + '</textarea>' +
    '<div class="controls"><button data-action="dev-import" class="btn btn-main">Import + replay</button>' +
    '<label class="btn file-btn">Import from file<input id="dev-file" type="file" accept=".json,application/json" hidden></label></div>' +
    '<div class="dev-status">' + esc(state.devStatus) + '</div></div></div>';
}

function render() {
  const screens = {
    arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
    compare: renderCompare, developer: renderDeveloper,
  };
  app.innerHTML = headerHtml() + '<main>' + screens[state.screen]() + '</main>';
  const slider = document.getElementById('replay-slider');
  if (slider) slider.addEventListener('input', () => { state.replay.cursor = Number(slider.value); render(); });
  const file = document.getElementById('dev-file');
  if (file) file.addEventListener('change', () => {
    const chosen = file.files[0];
    if (!chosen) return;
    chosen.text().then((text) => importIntoReplay(text));
  });
}

function stopArenaTimer() {
  if (state.arena.timer) { clearInterval(state.arena.timer); state.arena.timer = null; }
}

function importIntoReplay(text) {
  try {
    const duel = importDuelLogJson(text);
    state.replay.imported = duel;
    state.replay.cursor = 0;
    state.devStatus = 'Imported duel seed ' + duel.seed + ' (#' + duel.logHash + '), hash verified. Opening replay…';
    state.screen = 'replay';
  } catch (error) {
    state.devStatus = error.message;
  }
  render();
}

app.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  const a = state.arena;
  const r = state.replay;
  if (action === 'tab') { stopArenaTimer(); state.screen = button.dataset.screen; }
  if (action === 'arena-new') {
    stopArenaTimer();
    a.aId = document.getElementById('arena-a').value;
    a.bId = document.getElementById('arena-b').value;
    a.seed = Number(document.getElementById('arena-seed').value) || 0;
    a.duel = playDuelBothSeats(botById(a.aId), botById(a.bId), a.seed);
    a.cursor = 0;
  }
  if (action === 'arena-step') a.cursor = Math.min(ORDER_COUNT * 2, a.cursor + 1);
  if (action === 'arena-back') { stopArenaTimer(); a.cursor = Math.max(0, a.cursor - 1); }
  if (action === 'arena-finish') { stopArenaTimer(); a.cursor = ORDER_COUNT * 2; }
  if (action === 'arena-play') {
    if (a.timer) stopArenaTimer();
    else {
      if (a.cursor >= ORDER_COUNT * 2) a.cursor = 0;
      a.timer = setInterval(() => {
        a.cursor++;
        if (a.cursor >= ORDER_COUNT * 2) stopArenaTimer();
        render();
      }, 650);
    }
  }
  if (action === 'replay-open') {
    r.aId = document.getElementById('replay-a').value;
    r.bId = document.getElementById('replay-b').value;
    r.seed = Number(document.getElementById('replay-seed').value) || 0;
    r.duel = playDuelBothSeats(botById(r.aId), botById(r.bId), r.seed);
    r.imported = null;
    r.cursor = 0;
  }
  if (action === 'replay-step') r.cursor = Math.min(ORDER_COUNT * 2, r.cursor + 1);
  if (action === 'replay-back') r.cursor = Math.max(0, r.cursor - 1);
  if (action === 'board-run') state.leaderboardSeed = Number(document.getElementById('board-seed').value) || 0;
  if (action === 'compare-run') {
    state.compare.xId = document.getElementById('compare-x').value;
    state.compare.yId = document.getElementById('compare-y').value;
  }
  if (action === 'dev-export') {
    state.devExportText = exportDuelLogJson(state.arena.duel);
    state.devStatus = 'Exported full duel log: seed, both bots, 30 orders, 60 entries, totals, hash.';
  }
  if (action === 'dev-download') {
    const text = exportDuelLogJson(state.arena.duel);
    const blob = new Blob([text], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'botarena-duel-seed-' + state.arena.duel.seed + '.json';
    link.click();
    URL.revokeObjectURL(link.href);
    state.devStatus = 'Downloaded duel log JSON.';
  }
  if (action === 'dev-import') {
    importIntoReplay(document.getElementById('dev-text').value);
    return;
  }
  render();
});

// Deterministic screenshot poses: ?shot=arena|replay|leaderboard|compare
// run the real engine to a fixed state so screenshots show a true duel.
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'arena') {
  state.screen = 'arena';
  state.arena.cursor = 38;
} else if (shot === 'replay') {
  state.screen = 'replay';
  state.replay.cursor = 12;
} else if (shot === 'leaderboard') {
  state.screen = 'leaderboard';
} else if (shot === 'compare') {
  state.screen = 'compare';
}
render();
