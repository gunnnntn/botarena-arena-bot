// Reference bots shipped with BotArena. Every bot is deterministic: it
// reads only the visible state the engine hands it and returns one integer
// bid, or null to pass. Zufall-fix draws from the seeded stream in the
// state, never from an unseeded source.

function canBid(state) {
  return state.capacityLeft >= state.orderSize && state.ceiling > state.cost;
}

export function botSprintBid(state) {
  // Volume first: always the cheapest valid bid, cost + 1.
  if (!canBid(state)) return null;
  return state.cost + 1;
}

export function botMargeBid(state) {
  // Margin first: ask for most of the headroom, skip thin orders.
  if (!canBid(state)) return null;
  const headroom = state.ceiling - state.cost;
  if (headroom < 4) return null;
  return state.cost + Math.max(2, Math.round(headroom * 0.65));
}

export function botTaktikBid(state) {
  // Taktik v1: adapts the margin to remaining capacity and orders left.
  // Plenty of capacity per remaining order -> bid low and take volume.
  // Capacity getting scarce -> charge more for every unit spent.
  if (!canBid(state)) return null;
  const headroom = state.ceiling - state.cost;
  const capacityPerOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
  let fraction = 0.55;
  if (capacityPerOrder > 1.6) fraction = 0.18;
  else if (capacityPerOrder > 1.0) fraction = 0.32;
  else if (capacityPerOrder > 0.6) fraction = 0.45;
  if (state.ordersLeft <= 5) fraction = Math.min(fraction, 0.22); // spend what is left
  return state.cost + Math.max(1, Math.round(headroom * fraction));
}

export function botTaktikV2Bid(state) {
  // Taktik v2: retuned after losing to v1 on margin. Capacity is the real
  // budget (24 units for 30 orders), so v2 charges more per unit than v1,
  // guards big orders, skips thin ones, and only discounts late when
  // capacity would otherwise go to waste.
  if (!canBid(state)) return null;
  const headroom = state.ceiling - state.cost;
  if (headroom < 3 && state.ordersLeft > 6) return null; // thin order, save capacity
  const capacityPerOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
  let fraction = 0.62;
  if (capacityPerOrder > 1.4) fraction = 0.38;
  else if (capacityPerOrder > 0.9) fraction = 0.52;
  else if (capacityPerOrder > 0.55) fraction = 0.6;
  if (state.orderSize >= 4 && state.ordersLeft > 8) fraction += 0.1;
  if (state.orderSize <= 2) fraction -= 0.05;
  if (state.ordersLeft <= 6) fraction = Math.min(fraction, 0.3);
  fraction = Math.max(0.08, Math.min(0.85, fraction));
  return state.cost + Math.max(1, Math.round(headroom * fraction));
}

export function botZufallFixBid(state) {
  // Seeded pseudo-random: passes sometimes, otherwise a random valid bid.
  if (!canBid(state)) return null;
  const roll = state.random();
  if (roll < 0.15) return null;
  const headroom = state.ceiling - state.cost;
  return state.cost + 1 + Math.floor(state.random() * headroom);
}

export function botWaechterBid(state) {
  // Guard: only takes orders with real headroom, bids mid-range.
  if (!canBid(state)) return null;
  const headroom = state.ceiling - state.cost;
  if (headroom < 6) return null;
  if (state.capacityLeft < 8 && headroom < 10) return null;
  return state.cost + Math.max(2, Math.round(headroom * 0.45));
}

export const REFERENCE_BOTS = [
  { id: 'sprint', name: 'Sprint', tagline: 'bids cost+1, wins volume', color: '#ffb454', bid: botSprintBid },
  { id: 'marge', name: 'Marge', tagline: 'bids for margin, skips thin orders', color: '#7ee2a8', bid: botMargeBid },
  { id: 'taktik-v1', name: 'Taktik v1', tagline: 'adapts to capacity and orders left', color: '#6ec3ff', bid: botTaktikBid },
  { id: 'taktik-v2', name: 'Taktik v2', tagline: 'retuned: charges per unit, guards big orders', color: '#c792ff', bid: botTaktikV2Bid },
  { id: 'zufall-fix', name: 'Zufall-fix', tagline: 'seeded pseudo-random bids', color: '#ff7e9a', bid: botZufallFixBid },
  { id: 'waechter', name: 'Wächter', tagline: 'only fat orders, mid bid', color: '#ffe066', bid: botWaechterBid },
];

export function botById(id) {
  return REFERENCE_BOTS.find((bot) => bot.id === id) || REFERENCE_BOTS[0];
}
