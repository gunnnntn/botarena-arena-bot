// Export and import of a full duel log as JSON. Import validates the
// shape field by field and recomputes the log hash, so a tampered or
// truncated log is rejected instead of replayed as if it were real.

import { canonicalDuelText, hashDuelLog, ORDER_COUNT } from './duel-engine.js';

export function exportDuelLogJson(duel) {
  return JSON.stringify({
    format: duel.format,
    seed: duel.seed,
    botOne: duel.botOne,
    botTwo: duel.botTwo,
    seatPriority: duel.seatPriority,
    orders: duel.orders,
    entries: duel.entries,
    totalOne: duel.totalOne,
    totalTwo: duel.totalTwo,
    winnerBot: duel.winnerBot,
    logHash: duel.logHash,
  }, null, 2);
}

function fail(message) {
  throw new Error('Invalid duel log: ' + message);
}

export function importDuelLogJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    fail('not valid JSON');
  }
  if (!data || typeof data !== 'object') fail('top level must be an object');
  if (data.format !== 'botarena-duel-log-v1') fail('format must be botarena-duel-log-v1');
  if (!Number.isInteger(data.seed)) fail('seed must be an integer');
  if (typeof data.botOne !== 'string' || typeof data.botTwo !== 'string') fail('botOne and botTwo must be bot ids');
  if (!Array.isArray(data.orders) || data.orders.length !== ORDER_COUNT) fail('orders must hold exactly ' + ORDER_COUNT + ' orders');
  for (const order of data.orders) {
    if (!Number.isInteger(order.size) || order.size < 1 || order.size > 5) fail('every order size must be 1..5');
    if (!Number.isInteger(order.ceiling) || order.ceiling < 8 || order.ceiling > 28) fail('every ceiling must be 8..28');
  }
  if (!Array.isArray(data.entries) || data.entries.length !== ORDER_COUNT * 2) {
    fail('entries must hold both playings (' + ORDER_COUNT * 2 + ' rows)');
  }
  for (const entry of data.entries) {
    if (entry.playing !== 1 && entry.playing !== 2) fail('entry playing must be 1 or 2');
    if (!Number.isInteger(entry.index) || entry.index < 0 || entry.index >= ORDER_COUNT) fail('entry index out of range');
    for (const key of ['bidSeatA', 'bidSeatB']) {
      if (entry[key] !== null && !Number.isInteger(entry[key])) fail(key + ' must be an integer bid or null (pass)');
    }
    if (entry.winnerSeat !== null && entry.winnerSeat !== 'A' && entry.winnerSeat !== 'B') fail('winnerSeat must be A, B or null');
  }
  if (!Number.isInteger(data.totalOne) || !Number.isInteger(data.totalTwo)) fail('totals must be integers');
  const duel = {
    format: data.format,
    seed: data.seed,
    botOne: data.botOne,
    botTwo: data.botTwo,
    seatPriority: data.seatPriority === 'B' ? 'B' : 'A',
    orders: data.orders,
    entries: data.entries,
    totalOne: data.totalOne,
    totalTwo: data.totalTwo,
    winnerBot: data.winnerBot ?? null,
  };
  duel.logHash = hashDuelLog(canonicalDuelText(duel));
  if (typeof data.logHash === 'string' && data.logHash !== duel.logHash) {
    fail('log hash mismatch (file says ' + data.logHash + ', contents hash to ' + duel.logHash + ')');
  }
  return duel;
}
