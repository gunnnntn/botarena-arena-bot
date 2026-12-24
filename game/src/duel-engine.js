// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts each playing
// with 24 capacity, cost is 3 points per unit, a valid bid is an integer
// above cost and at or below the ceiling with enough capacity left, the
// lowest valid bid wins, ties go to the fixed seat priority (Seat A),
// the winner spends capacity and earns bid minus cost, and the same order
// sequence is played twice with seats swapped. Higher total wins the duel.

export const ORDER_COUNT = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'A'; // fixed tie-break seat, shown in the UI

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashDuelLog(text) {
  // cyrb53, rendered as short hex. Deterministic across runs and machines.
  let h1 = 0xdeadbeef ^ 0;
  let h2 = 0x41c6ce57 ^ 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const value = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return value.toString(16).padStart(12, '0').slice(-10);
}

export function createOrderSequence(seed) {
  const random = mulberry32(seed);
  const orders = [];
  for (let i = 0; i < ORDER_COUNT; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(random() * 5),        // 1..5 capacity units
      ceiling: 8 + Math.floor(random() * 21),    // 8..28 points
    });
  }
  return orders;
}

export function orderCost(order) {
  return order.size * COST_PER_UNIT;
}

export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, passed: true, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, passed: false, reason: 'bid is not an integer' };
  if (capacityLeft < order.size) return { valid: false, passed: false, reason: 'not enough capacity left' };
  if (bid <= orderCost(order)) return { valid: false, passed: false, reason: 'bid is not above cost ' + orderCost(order) };
  if (bid > order.ceiling) return { valid: false, passed: false, reason: 'bid is above ceiling ' + order.ceiling };
  return { valid: true, passed: false, reason: 'valid bid' };
}

export function resolveSealedBids(order, bidSeatA, bidSeatB, capacitySeatA, capacitySeatB) {
  const checkA = validateBid(bidSeatA, order, capacitySeatA);
  const checkB = validateBid(bidSeatB, order, capacitySeatB);
  let winnerSeat = null;
  let reason;
  if (checkA.valid && checkB.valid) {
    if (bidSeatA < bidSeatB) {
      winnerSeat = 'A';
      reason = 'Seat A bid lower (' + bidSeatA + ' < ' + bidSeatB + '), so Seat A wins the order.';
    } else if (bidSeatB < bidSeatA) {
      winnerSeat = 'B';
      reason = 'Seat B bid lower (' + bidSeatB + ' < ' + bidSeatA + '), so Seat B wins the order.';
    } else {
      winnerSeat = SEAT_PRIORITY;
      reason = 'Equal bids at ' + bidSeatA + ': fixed seat priority gives the order to Seat ' + SEAT_PRIORITY + '.';
    }
  } else if (checkA.valid) {
    winnerSeat = 'A';
    reason = 'Only Seat A made a valid bid (' + bidSeatA + '); Seat B ' + checkB.reason + '.';
  } else if (checkB.valid) {
    winnerSeat = 'B';
    reason = 'Only Seat B made a valid bid (' + bidSeatB + '); Seat A ' + checkA.reason + '.';
  } else {
    reason = 'No valid bid (Seat A ' + checkA.reason + ', Seat B ' + checkB.reason + '), so nobody wins this order.';
  }
  const winningBid = winnerSeat === 'A' ? bidSeatA : winnerSeat === 'B' ? bidSeatB : null;
  return {
    winnerSeat,
    winningBid,
    profit: winningBid === null ? 0 : winningBid - orderCost(order),
    validSeatA: checkA.valid,
    validSeatB: checkB.valid,
    reason,
  };
}

function visibleStateForBot(bot, seat, order, capacityLeft, score, ordersLeft, random) {
  // Everything a bot may see: the order, its own capacity and score.
  // The opponent bid stays hidden until both bids are revealed.
  return {
    botId: bot.id,
    seat,
    orderIndex: order.index,
    orderSize: order.size,
    ceiling: order.ceiling,
    cost: orderCost(order),
    capacityLeft,
    ordersLeft,
    score,
    random,
  };
}

export function playOnePlaying(orders, botSeatA, botSeatB, seed, playingNumber) {
  let capacitySeatA = START_CAPACITY;
  let capacitySeatB = START_CAPACITY;
  let scoreSeatA = 0;
  let scoreSeatB = 0;
  // Each bot gets its own seeded stream, so Zufall-fix stays deterministic
  // and identical no matter which seat it occupies in this playing.
  const randomSeatA = mulberry32((seed ^ 0x9e3779b9) + playingNumber * 7919);
  const randomSeatB = mulberry32((seed ^ 0x85ebca6b) + playingNumber * 104729);
  const entries = [];
  for (const order of orders) {
    const ordersLeft = ORDER_COUNT - order.index;
    const bidSeatA = botSeatA.bid(visibleStateForBot(botSeatA, 'A', order, capacitySeatA, scoreSeatA, ordersLeft, randomSeatA));
    const bidSeatB = botSeatB.bid(visibleStateForBot(botSeatB, 'B', order, capacitySeatB, scoreSeatB, ordersLeft, randomSeatB));
    const result = resolveSealedBids(order, bidSeatA, bidSeatB, capacitySeatA, capacitySeatB);
    if (result.winnerSeat === 'A') { capacitySeatA -= order.size; scoreSeatA += result.profit; }
    if (result.winnerSeat === 'B') { capacitySeatB -= order.size; scoreSeatB += result.profit; }
    entries.push({
      playing: playingNumber,
      index: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: orderCost(order),
      botSeatA: botSeatA.id,
      botSeatB: botSeatB.id,
      bidSeatA: bidSeatA ?? null,
      bidSeatB: bidSeatB ?? null,
      validSeatA: result.validSeatA,
      validSeatB: result.validSeatB,
      winnerSeat: result.winnerSeat,
      winnerBot: result.winnerSeat === 'A' ? botSeatA.id : result.winnerSeat === 'B' ? botSeatB.id : null,
      profit: result.profit,
      capacityAfterSeatA: capacitySeatA,
      capacityAfterSeatB: capacitySeatB,
      scoreAfterSeatA: scoreSeatA,
      scoreAfterSeatB: scoreSeatB,
      reason: result.reason,
    });
  }
  return { entries, scoreSeatA, scoreSeatB, capacitySeatA, capacitySeatB };
}

export function playDuelBothSeats(botOne, botTwo, seed) {
  const orders = createOrderSequence(seed);
  const first = playOnePlaying(orders, botOne, botTwo, seed, 1);
  const second = playOnePlaying(orders, botTwo, botOne, seed, 2); // seats swapped, capacity reset
  const totalOne = first.scoreSeatA + second.scoreSeatB;
  const totalTwo = first.scoreSeatB + second.scoreSeatA;
  const entries = first.entries.concat(second.entries);
  const duel = {
    format: 'botarena-duel-log-v1',
    seed,
    botOne: botOne.id,
    botTwo: botTwo.id,
    seatPriority: SEAT_PRIORITY,
    orders,
    entries,
    totalOne,
    totalTwo,
    winnerBot: totalOne > totalTwo ? botOne.id : totalTwo > totalOne ? botTwo.id : null,
  };
  duel.logHash = hashDuelLog(canonicalDuelText(duel));
  return duel;
}

export function canonicalDuelText(duel) {
  const core = duel.entries.map((e) => [
    e.playing, e.index, e.size, e.ceiling, e.bidSeatA, e.bidSeatB,
    e.winnerSeat, e.profit, e.capacityAfterSeatA, e.capacityAfterSeatB,
  ].join(':')).join('|');
  return duel.seed + '#' + duel.botOne + '#' + duel.botTwo + '#' + core + '#' + duel.totalOne + ':' + duel.totalTwo;
}

export function runRoundRobinLeaderboard(bots, baseSeed) {
  const table = new Map(bots.map((bot) => [bot.id, {
    botId: bot.id, name: bot.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, scoreSum: 0, averageScore: 0,
  }]));
  const duels = [];
  let pairIndex = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const seed = baseSeed + pairIndex * 101;
      pairIndex++;
      const duel = playDuelBothSeats(bots[i], bots[j], seed); // both seat orders inside
      duels.push(duel);
      const rowOne = table.get(bots[i].id);
      const rowTwo = table.get(bots[j].id);
      rowOne.played++; rowTwo.played++;
      rowOne.scoreSum += duel.totalOne;
      rowTwo.scoreSum += duel.totalTwo;
      if (duel.winnerBot === bots[i].id) {
        rowOne.wins++; rowTwo.losses++; rowOne.leaguePoints += 3;
      } else if (duel.winnerBot === bots[j].id) {
        rowTwo.wins++; rowOne.losses++; rowTwo.leaguePoints += 3;
      } else {
        rowOne.draws++; rowTwo.draws++; rowOne.leaguePoints += 1; rowTwo.leaguePoints += 1;
      }
    }
  }
  const rows = [...table.values()];
  for (const row of rows) row.averageScore = row.played ? row.scoreSum / row.played : 0;
  rows.sort((a, b) => b.leaguePoints - a.leaguePoints || b.averageScore - a.averageScore || a.name.localeCompare(b.name));
  return { baseSeed, rows, duels };
}

export function compareBotVersions(botVersionX, botVersionY, opponents, seeds) {
  const matches = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  opponents.forEach((opponent, i) => {
    const seed = seeds[i % seeds.length];
    const duelX = playDuelBothSeats(botVersionX, opponent, seed);
    const duelY = playDuelBothSeats(botVersionY, opponent, seed);
    totalX += duelX.totalOne;
    totalY += duelY.totalOne;
    matches.push({
      opponent: opponent.id, opponentName: opponent.name, seed,
      scoreX: duelX.totalOne, opponentScoreX: duelX.totalTwo,
      scoreY: duelY.totalOne, opponentScoreY: duelY.totalTwo,
      difference: duelY.totalOne - duelX.totalOne,
      hashX: duelX.logHash, hashY: duelY.logHash,
    });
    duelX.entries.forEach((entryX, k) => {
      const entryY = duelY.entries[k];
      const outcomeX = entryX.winnerBot === botVersionX.id ? 'won +' + entryX.profit : entryX.winnerBot === null ? 'nobody' : 'lost';
      const outcomeY = entryY.winnerBot === botVersionY.id ? 'won +' + entryY.profit : entryY.winnerBot === null ? 'nobody' : 'lost';
      if (outcomeX !== outcomeY) {
        changedOrders.push({
          opponentName: opponent.name, seed,
          playing: entryX.playing, index: entryX.index,
          size: entryX.size, ceiling: entryX.ceiling,
          bidX: entryX.playing === 1 ? entryX.bidSeatA : entryX.bidSeatB,
          bidY: entryY.playing === 1 ? entryY.bidSeatA : entryY.bidSeatB,
          outcomeX, outcomeY,
        });
      }
    });
  });
  return { versionX: botVersionX.id, versionY: botVersionY.id, matches, changedOrders, totalX, totalY, difference: totalY - totalX };
}
