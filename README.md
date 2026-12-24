# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/gunnnntn/botarena-arena-bot/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/gunnnntn/botarena-arena-bot/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two bot strategies bid on delivery orders in sealed-bid duels. Watch a duel
order by order, replay a loss from its seed, run a round-robin leaderboard,
and compare two versions of your bot on identical tasks.

## Open the app

No build step and no network requests. Serve the `game/` folder with any
static HTTP server, for example from this repository:

```sh
node serve.ts
```

Then open the local address it prints (http://localhost:8080).

## The duel rules

- A duel has exactly 30 delivery orders. Each order needs 1–5 capacity
  units and pays at most 8–28 points (its price ceiling).
- Each bot starts each playing with 24 capacity units.
- On every order both bots see the order size, the ceiling and their own
  remaining capacity, then submit one hidden integer bid, or pass.
- A bid is valid only if it is above the bot's cost (3 points per capacity
  unit), not above the ceiling, and the bot has enough capacity left.
- The lowest valid bid wins. On equal bids the fixed seat priority decides:
  **Seat A** wins ties. This rule is shown in the app.
- The winner spends the capacity and earns its bid minus its cost. An order
  with no valid bid goes to nobody.
- The same order sequence is played twice with seats swapped (capacity
  resets to 24). The higher total score wins the duel; equal totals draw.

The same seed and the same two bots always produce exactly the same duel
log. The seed and a short hash of the log are shown big on the arena and
replay screens.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step
   forward and back through both playings, with both bids, the winner,
   capacity left and running score visible.
2. **Replay** — open any finished duel from its seed (or an imported log)
   and step through every order, with the reason each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders), wins/draws/losses, league points (3 per win, 1 per draw) and
   average score.
4. **Version comparison** — run version X and version Y against the same
   three opponents on the same seeds; see the difference and the list of
   orders where the result changed.
5. **Developer page** — the bot interface plus JSON export/import of a full
   duel log (download, paste, or file; imports are validated and the log
   hash is recomputed before replay).

Built-in deterministic bots: Sprint (bids low for volume), Marge (bids for
margin), Taktik v1 and Taktik v2 (adapt to remaining capacity and orders
left; v2 is a retune of v1), Zufall-fix (seeded pseudo-random) and Wächter
(only fat orders).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns
an integer bid, or `null` to pass:

```js
function myBot(state) {
  // state: orderSize, ceiling, cost, capacityLeft,
  //        ordersLeft, score, seat, random (seeded stream)
  if (state.capacityLeft < state.orderSize) return null; // pass
  return state.cost + 2; // integer bid, above cost, at most ceiling
}
```

Use `state.random()` instead of any unseeded source so your bot stays
deterministic: same seed, same duel log, every time.

## Add your own bot

Write a bid function like the ones in `game/src/reference-bots.js` and add
an entry (`id`, `name`, `tagline`, `color`, `bid`) to `REFERENCE_BOTS` in
that file. It then appears in the arena, replay, leaderboard and version
comparison automatically.

## Layout

- `game/index.html` — the app page (opens as-is, no build step)
- `game/src/duel-engine.js` — orders, bid validation, sealed-bid
  resolution, both-seats duels, leaderboard, version comparison
- `game/src/reference-bots.js` — the built-in deterministic bots
- `game/src/duel-log-export-import.js` — JSON export/import with validation
- `game/src/arena-ui.js` — the five screens, driven by the engine
- `main.ts` — writes `game/`, `screenshots/` and `dossier.json` to `/output`
- `screenshots/` — arena, replay, leaderboard and version comparison

## License

MIT, see `LICENSE`.
