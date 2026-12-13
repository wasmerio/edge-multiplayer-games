# Copperline

Rotate copper pipes to connect the inlet to the outlet before your friends. A spatial route-building race for 2–8, not a reflex timing, memory, auction, movement or survival game.

## Rules

Three repairs make a 42-second round: a 1.5-second countdown, then twelve seconds to work and 1.5 seconds to inspect the result of each repair. Everyone receives the same scrambled 3×3 board of elbows and straight pipes. Move the square wrench cursor, rotate its tile clockwise, and trace the water from the triangular inlet on the left to the round outlet on the right. Only reciprocal pipe openings connect. Unused pipes and open ends elsewhere do not matter. A successful connection locks your board and scores automatically.

Repairs pay 3, 5 and 7 points, so the last repair can overturn the early lead. The earliest successful tick earns an extra 2 points; simultaneous first connections share that bonus. All players keep the whole twelve seconds, and nobody is eliminated. A unique connected leader with at least 30 points wins at round end. Equal scores continue into another round. The engine's host-authoritative input delay applies; this is a friendly puzzle race, not ranked latency-compensated play.

## Visual identity

- Palette: pale enamel `#e3ece5`, petrol `#103b3e`, deep tank `#092c30`, copper `#e8ad79`, water ice `#9fe9ef`, white chalk `#f7fbef`. Low-time warning is coral `#ff7667` with a striped meter; it is not a player colour.
- Eight player enamel badges: ice, honey, lavender, apricot, mint, pink, periwinkle and chalk, each paired with a seat numeral/name and a local diamond outline.
- Typography: heavy condensed system headings (Impact, Haettenschweiler, Arial Narrow Bold, Roboto Condensed, Liberation Sans Narrow, sans-serif), neutral system UI and monospace instrument numerals. No downloaded assets.
- Layout: an appliance service card, with a large typographic promise, an inset numbered pipe diagram and a room work-order slip. In play the local board dominates, with compact named rival gauges below, then the instruction line, thumb controls and ledger. Spectators inspect the leading connected player's board.
- Tone: friendly workshop instructions, short verbs, no fake terminal or generic arcade copy.
- Canvas: inset enamel tiles, thick copper pipe walls, dark bores that fill with icy water, flange bolts, a double-outline square wrench, triangular inlet and circular outlet. Decorative motion is subtle flow dots and score bubbles; no flashing full-screen effects.

## Input

| Field | Values | Meaning / sources |
|---|---|---|
| `mx` | −1..1, neutral 0 | Horizontal cursor, arrows or A/D, gamepad axis 0, thumb stick |
| `my` | −1..1, neutral 0 | Vertical cursor, arrows or W/S, gamepad axis 1, thumb stick |
| `turn` | 0 or 1 | Clockwise quarter-turn on press, Space or X, gamepad button 0, ROTATE touch button |

Directions move immediately, then repeat every 7 ticks while held; changing direction moves immediately. Horizontal wins diagonals. Edges clamp, not wrap. A held turn rotates once; release to rotate again. Missing or zero intent is neutral, including during countdown and reveal. Space is an action, so the host advances with Enter.

## Snapshot

No world positions are transmitted: the 3×3 grid and instrument positions are derived from the fixed 640×600 arena. All state is discrete; interpolation is empty. Nine two-bit rotations fit in one uint32; nine tile kinds and nine wet flags each fit in a uint16. Every snapshot contains:

| Field | Type | Meaning |
|---|---|---|
| `k` | uint32 | Tick; increments on every step, even countdown and after end |
| `over` | bool | Round ended |
| `phase`, `repair`, `ready` | uint8 | Countdown/live/reveal/done (0/1/2/3), zero-based repair, ready ticks |
| `t` | uint16 | Ticks left in live or reveal phase |
| `types` | uint16 | Tile-kind bits, 1 elbow / 0 straight |
| `inlet`, `outlet` | uint8 | Left and right port rows (0–2) |
| `first` | bool | Whether any connected player has solved this repair |
| `rot` | uint32 per player | Packed rotations, 2 bits per tile |
| `cursor` | uint8 per player | Selected tile (0–8) |
| `wet` | uint16 per player | Tiles connected to the inlet |
| `done`, `active` | bool per player | Solved this repair; still connected |
| `award`, `solved`, `earned` | uint8 per player | Points this repair; repairs solved this round; total points earned this round |
| `flash` | uint8 per player | Remaining ticks of rotation response |
| `moved`, `turned`, `linked` | players | One-tick cursor, rotation and scoring events |
| `beep`, `go`, `newBoard`, `warning`, `closed`, `end` | bool | One-tick countdown, start, repair change, last-three-seconds tick, repair deadline, round-end events |

`ctx.events` drives one-shot rings/bubbles; snapshot `flash`, `done`, `wet`, `phase`, `t` and `award` preserve lasting feedback for late viewers. During reveal (and after the round), an unsolved board displays a working route derived from its tile types; the HUD explains the demonstration. `earned` gives the shift-result banner its leader and exact points. Sounds map every event. The board is generated using only the injected RNG; `ports`, `water`, `routes` and `planRoute` are deterministic helpers available to the self-contained bot via `info.game`.

## Round lifecycle

`startRound()` increments the round, resets the tick, repair, timers, per-round solve counts and input latches; preserves scores and disconnected seats; generates the first guaranteed-solvable board and begins the countdown. A random simple inlet-to-outlet path of at least five tiles establishes pipe kinds; filler pipes and initial rotations also use the injected RNG. A starting connection is explicitly broken so an idle player never scores automatically.

`step()` evaluates all players before awarding first-connection bonuses, avoiding seat-order ties. Each live window ends at exactly 360 ticks, each reveal lasts 45 ticks. Two more boards follow, then `roundOver` becomes true and emits `end`. No player can score more than once per repair. `winner(target)` excludes disconnected seats and requires a unique top score at or above target. `disconnect(index)` marks the seat inactive immediately, with stable arrays, no further input or awards, and no respawn in later rounds.

## Design review (source audit; browser review pending)

- Ten-second clarity: one goal and one control sentence; HUD covers ready, playing, connected, reveal, spectator, host/guest results and inactive seats.
- Identity: the local cursor has a double square and arrow; the local instrument badge has a diamond every frame. Other badges have abbreviated names and numerals, with full names in the ledger.
- Feedback: movement/turn events have sounds and immediate cursor/pipe changes; rotation has a six-tick pulse; connections have water, an award counter, bubbles and richer local sound.
- Hierarchy: local routing board occupies most of the canvas; thick clock meter and shaped ports identify the objective. Coral only means time running low.
- Nobody sits out: no elimination; a solved player waits at most twelve seconds. Spectators are told they join next match.
- Comeback: repairs increase from 3 to 7 points; first bonuses never outweigh the final repair.
- Short rounds: fixed 42 seconds, result remains until host advances.
- Two/eight: same large local board, up to eight named gauges arranged in two rows; two players compete on equal boards. One player is supported by the simulation.
- Colour safety: water is a bright inner line, selection is a square, completion is a check; identities have text and shape, never red/green alone.
- Phone: 640-unit board, 120-unit tiles (~61 CSS px at 328 wide), 112px stick and rotate pad; two-column ledger below controls. No fixed CSS width exceeds 328px. Arena parent has definite width and height-based max-width.
- Sound: all events mapped; own actions use `only: "me"`, warning pitch rises; one end sound per round. Playable muted from water, cursor and meter.
- Look: enamel service-card palette, condensed headlines, pipework art; not the scaffold theme.
- Source contrast audit: dark petrol on pale enamel, chalk/ice/copper on the deep canvas; all eight player badge colours are light on the deep tank. Browser rendering, real-device fit and actual playability remain unverified.

## Checks and deployment

### Recorded authoring checks

- **PASS** `RECORD=1 node test/game.test.mjs` in the game directory after the final simulation change; fixture covers 3 rounds / 3,780 ticks, ending at scores 63/45/45/45.
- **PASS** `cd weekly-2026-12-13 && node test/game.test.mjs`: 15 tests, including engine shape, snapshot round-trip/budget at 1 and 8 players, deterministic replay, one-player/zero input, frozen intents, countdown, repeat/press-edge input, reciprocal flow, simultaneous bonuses, deadline events, exact end tick, 100 generated boards and disconnect persistence.
- **PASS** `node /app/check_game.mjs . weekly-2026-12-13`: engine 1.0.2, schema `31a971bc`, reported 36 bytes/player against 100 budget.
- **PASS** `node scripts/conformance.mjs weekly-2026-12-13 --static`: all 18 rows; 22 unique page roles, touch controls for every field, pinned imports, origin scan, replay and budget. Full snapshot at eight players: 138 bytes (800 allowed); fixture maximum: 94 bytes for four players (400 allowed).
- **PASS** `node --check weekly-2026-12-13/public/client.js` and `node --check weekly-2026-12-13/test/bot.mjs`.
- **PASS** `/tmp/copperline-check.mjs`: full matches with the real bot's scripted keys at 1, 2 and 8 players, including a three-tick delayed guest view. Every round ended at tick 1,260; each match produced a winner in two rounds. Final scores: `[42]`, `[42,30]`, `[42,30,30,30,30,30,30,30]`.
- **PASS** the same temporary script imported the actual client with a captured `startGame` and mock surface, exercised 704 draw/HUD/scoreboard calls across 1–8 seats, spectators, host/guest, countdown, work, reveal and results, and checked finite drawing coordinates. This is a source-level execution check, **not** a screenshot or browser check.
- **PASS** `/tmp/copperline-audit.mjs`: import map matches the scaffold bytes, one module script, 22 unique roles, no placeholder theme/copy, no fixed CSS width above 328px. Audited text/background pairs have minimum contrast **4.85:1**; all eight badge colours against the tank have minimum **8.06:1**.
- Source audit: every intent has keyboard and touch bindings; all nine event fields have sound mappings and visual feedback; no colour-only distinction; local identity remains marked on every frame; cosmetic state resets each round. Only the allowed game files were edited; scaffold-owned server/config files and root catalogs remain untouched.

Browser conformance, screenshots, gameplay, soak, two-tab and phone invite checks are **pending**: this authoring job has no browser. Production checks and deployment are **pending** and owned by the coordinator.

After merge the coordinator runs `./deploy.sh weekly-2026-12-13 super`. It deploys the game, reads the actual Wasmer URL, updates `public/games.json`, excludes this directory in the root upload filter and redeploys the superapp. Do not guess a URL; registration remains `url: null` until deployment. The coordinator also owns the automation catalog.

```sh
cd weekly-2026-12-13 && RECORD=1 node test/game.test.mjs
cd weekly-2026-12-13 && node test/game.test.mjs
node /app/check_game.mjs . weekly-2026-12-13
node scripts/conformance.mjs weekly-2026-12-13 --static
# Reviewer, with a browser:
node scripts/play.mjs weekly-2026-12-13 --phone --rounds 3 --shots /tmp/copperline-shots
node scripts/play.mjs weekly-2026-12-13 --guests 1 --rounds 2
node scripts/play.mjs weekly-2026-12-13 --guests 7 --phone --rounds 2 --no-late
node scripts/play.mjs weekly-2026-12-13 --no-bot --phone
```


## Automated check status

The Wasmer job ran JavaScript syntax, the engine's simulation and snapshot checks, fixture replay,
the simulation tests, and the static conformance tier.
The browser conformance tier, two-browser gameplay, invite behavior, and production deployment remain pending.
The PR registers the game in public/games.json with a pending URL. Deploy the game and superapp to publish it.
Complete the repository AGENTS.md checklist before calling this game done.
