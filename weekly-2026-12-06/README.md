# Patchwork Turf

Paint paths, root to spread a cross-shaped bloom, and step onto a rooting rival to snip it before the harvest. A shared-board territory game for 2–8 friends, not a race, survival arena, auction, memory test or isolated timing challenge.

## Rules

Move one plot at a time on a 7×7 garden; every arrival paints that plot your colour. Tap Bloom to root for 18 ticks (0.6 seconds). A completed bloom paints your plot and the next two plots in each cardinal direction. While rooting you cannot move. A rival arriving on your plot snips your unfinished bloom: it is cancelled, not your life. There is no elimination, body collision or friendly immunity. Hold a direction to walk every 7 ticks; diagonals alternate axes rather than moving faster. Release Bloom between presses.

A harvest every 180 ticks (six seconds) awards one point per owned plot. There are five harvests; the fifth pays double. Painting before a harvest matters more than painting just after it. The thick clock bar and five harvest marks make that deadline prominent. First unique connected leader to 200 match points wins at round end; ties play on. The unique match leader at round start wears a leaf crown and recharges Bloom in 105 ticks instead of 75. A snipped bloom recharges in 36 ticks, so getting attacked is recoverable. Inputs on the final harvest tick count before scoring. Simultaneous arrivals share a plot neutrally (erase its owner), and simultaneous blooms contest overlapping plots neutrally, rather than favouring a seat index.

## Visual identity

- Palette: sage paper #e4eddf, evergreen ink #183d32, card #f7faef, muted fern #496451; canvas #102e26, grid #37594b, cream #f3f5da. Coral #ff897b plus scissors/cross marks means snipping only.
- Eight player colours: butter, sky, orchid, mint, apricot, lavender, pearl, lime. Every pawn also carries a seat numeral; local pawn has a double ring and triangular pointer.
- Typography: rounded system stack (`ui-rounded`, `SF Pro Rounded`, `Hiragino Maru Gothic ProN`, `Arial Rounded MT Bold`, `Trebuchet MS`, `Segoe UI`, sans-serif); monospace system stack for notebook labels and score digits.
- Layout: botanical field notebook, broad title and cross-shaped plot diagram beside a registration card. In play: garden, action line, thumb stick and Bloom button, then compact two-column ledger on phones. Thin ruled borders, organic corner radii, inset planting beds; no hazard tape or floral auction slips.
- Tone: friendly garden rivalry, with plain goal and control sentences before flavour.
- Canvas: flat coloured plots with small leaf hatching, cream grid, numbered seed-shaped pawns, growing cross-shaped bloom preview, a wide harvest clock and seed-pod harvest markers. Big actors on a fixed 560×640 board, no tiny instructional sentences. Reduced motion suppresses particles and shake.

## Input

`INTENT = { mx: -1..1, my: -1..1, bloom: 0 | 1 }`.

- `mx`: A/D or Left/Right, gamepad axis 0, thumb stick horizontal.
- `my`: W/S or Up/Down, gamepad axis 1, thumb stick vertical.
- `bloom`: Space or X, gamepad button 0, 104px Bloom touch button. Rising edge only. A refused press emits `denied`.

Missing and numeric-zero intents are neutral. Frozen intent arrays are never modified. Held Bloom is tracked during countdown, so holding through GO cannot auto-root. Enter advances the host to the next garden; Space never advances rounds.

## Snapshot

No interpolated fields: movement is discrete. Coordinates are integer cell indexes; rendering geometry derives from `opts.arena` / exported `ARENA`. No unquantised positions travel.

| Field | Type | Meaning |
|---|---|---|
| k | uint32 | Stream tick, advances on every step including countdown and after over |
| over | bool | Round ended |
| ready | uint8 | Opening countdown, 60 ticks |
| t | uint8 | Ticks until next harvest, 180…0 |
| harvest | uint8 | Completed harvests, 0…5 |
| lead | int8 | Slower-recharging crowned seat, or −1 |
| tiles | uint8 ×25 | Two owner nibbles per byte; 0 empty, 1…8 seat+1; last high nibble unused |
| cell | uint8 per player | Plot index, row-major |
| active | bool per player | Connected and participating |
| root, cd, hurt | uint8 per player | Root ticks left, bloom recharge, snip feedback ticks left |
| land | uint8 per player | Current owned plots |
| earned | uint16 per player | Points harvested this round |
| moved, planted, bloomed, snipped, denied, scored | players | One-tick action/result events |
| beep, go, bell, finished | bool | One-tick countdown beat, GO, harvest, round result |

`unpack(tiles)` reconstructs all 49 owners from a snapshot. Visible lasting effects use `root`, `cd`, `hurt`, `harvest`, `land`; one-shot particles and sounds use `ctx.events`. Events have sound mappings, own actions richer via `only: "me"`, and the harvest pitch rises with the stakes. The engine default 100 bytes/player/tick budget is unchanged.

## Round lifecycle

`startRound()` increments round, resets tick, countdown, harvest clock, painted plots, movement gates, roots, cooldowns, feedback, and earned points. Scores and disconnected flags persist. Spawn seats rotate by a seeded offset drawn only from the injected RNG; their first plot is painted. A unique connected match leader is crowned. No movement or planting occurs in the two-second countdown.

Live ticks process movement and bloom presses, resolve arrivals together, snip roots on enemy arrivals, resolve completed blooms together, then count territory and harvest. A newly planted root does not count down until the following tick. A completed bloom is snippable on its final growing tick. Bounds stop movement without wrapping. A stationary neutral intent does not repaint a plot stolen from underneath you: move or bloom to reclaim it.

After five harvests `roundOver` is true (tick 960), retaining the final garden until the host advances. All-disconnected ends on the next step. `winner(target)` excludes disconnected seats, requires target and a unique lead. Post-round steps advance tick but cannot change scores. `disconnect(index)` marks inactive, cancels its root, clears its territory, and excludes it from all later rounds; arrays retain every seat. One-player simulations are supported even though the lobby requires two.

## Design checklist / source audit

The design addresses all twelve AGENTS.md §6 items: one-sentence goal and controls; shape marker and local row; action feedback and sound; prominent harvest deadline; no elimination; leader recharge handicap and double finale; 32-second rounds; compact 49-plot board for two or eight; numbers, shapes and names alongside colours; thumb controls; garden-like pops and harvest chimes; coherent notebook identity. Shared plots can hold multiple pawns: slightly offset numbered markers and selectively suppressed crowded names keep the board legible, with all names always in the ledger. Host authority has the usual guest latency; root previews last 0.6 seconds to give opponents readable warning.

Source audit completed: all three intent fields have keyboard bindings and touch coverage (120px stick, 104px Bloom); all ten event fields have sound mappings and event-driven effects. The local seed is drawn last with a double ring every frame. Other seeds have name labels unless co-located; the numbered ledger keeps all names available. Draw was exercised at every player count 1–8 and seat −1. HUD branches cover spectator, host/guest result, inactive seat, countdown, rooting, recharging and ready-to-bloom. No elimination state exists; inactive-seat guidance covers departure. The scoreboard returns alive/state/note from snapshots. CSS has no fixed width over 328px, hides touch controls except under data-touch, and preserves the engine sizing rule. Audited text/background pairs have at least 5.28:1 contrast; all eight player colours exceed 7.45:1 on the canvas. Snipping has a cross, roots have outlines, players have numerals, and local identity has a ring: no meaning depends on red versus green alone. Browser screenshots and play feel remain pending, not claimed verified.

## Registration and deployment

`game-entry.json` supplies metadata. The coordinator updates both catalogs; the superapp reads root **public/games.json**, with `url: null` until deployment obtains the real URL. The coordinator adds `/weekly-2026-12-06/` to root `.wasmerignore`. After merge:

```sh
./deploy.sh weekly-2026-12-06 super
```

This deploys the game, records its actual Wasmer URL and redeploys the superapp. Protected scaffold files, root catalogs, commits, pushes, PRs and deployment remain coordinator-owned.

## Checks / shared notebook

Completed in this job on 2026-12-06:

- `cd weekly-2026-12-06 && RECORD=1 node test/game.test.mjs`: recorded after the final rule change; all 18 tests passed.
- `cd weekly-2026-12-06 && node test/game.test.mjs`: 18/18 passed, including shape, replay, determinism, countdown and held inputs, neutral solo, exact walking cadence, simultaneous claims, root timing, last-tick snips, overlapping blooms, double harvest, exact round end, comeback handicap, disconnects, target ties and full codec round-trips at every count 1–8.
- `node /app/check_game.mjs . weekly-2026-12-06`: passed on engine 1.0.2, schema `d7bb29c0`; fixture has 2,883 records and three complete rounds, final tick 960, scores 182/219/221/252.
- `node scripts/conformance.mjs weekly-2026-12-06 --static`: all 18 rows passed. 22 distinct roles, one valid stick and one valid touch button. Full eight-player snapshot 149 B / 800 B. Reference peak 121 B / 400 B; mean delta 32.4 B.
- `node /tmp/patchwork-check.mjs`: supplemental headless smoke passed with the actual client configuration, renderer, scoreboard, labels and bot. At every player count 1–8, full scripted matches ended and a winner emerged; every bot scored. Two players ended in two rounds (225/270), eight in four (110/99/164/125/124/204/178/137). At eight players there were 69 completed blooms and 423 snips. Guest bots were given three-tick-delayed snapshots. Spectator and all seated draw paths executed, with 5,397,005 finite/range-checked surface calls and peak snapshot 149 B. Import map verified byte-for-byte against the resolved scaffold. Initial temporary-harness assertions incorrectly used scaffold placeholder names and treated per-player `active` as an event; these harness assertions were corrected and the whole check rerun successfully. This is not a browser, transport or visual test.
- `node /tmp/patchwork-audit.mjs`: passed the control/role/width source audit and measured the contrast ratios recorded above.

The engine-owned files and root catalogs were never edited. The import map, module script, stylesheet link and superapp link remain intact. No credentials, deployment or Git configuration were accessed.

Browser conformance, screenshots, actual touch controls, two/eight-player sessions, late spectator, soak and all production checks remain **pending**: this job has no browser and does not deploy. In particular, phone fit is designed and source-audited, not visually verified.

Reviewer commands from the repository root:

```sh
node scripts/play.mjs weekly-2026-12-06 --phone --rounds 3 --shots /tmp/patchwork-shots
node scripts/play.mjs weekly-2026-12-06 --guests 1 --rounds 2
node scripts/play.mjs weekly-2026-12-06 --guests 7 --phone --rounds 4 --no-late
node scripts/play.mjs weekly-2026-12-06 --no-bot --phone
node scripts/conformance.mjs weekly-2026-12-06
node scripts/soak.mjs weekly-2026-12-06 --duration 60
```

Open the desktop, phone, later-round, result and spectator screenshots; verify touch input separately from the keyboard-driven bot. Production health, actual URL, invitation and two-browser play are coordinator/reviewer checks after deployment.


## Automated check status

The Wasmer job ran JavaScript syntax, the engine's simulation and snapshot checks, fixture replay,
the simulation tests, and the static conformance tier.
The browser conformance tier, two-browser gameplay, invite behavior, and production deployment remain pending.
The PR registers the game in public/games.json with a pending URL. Deploy the game and superapp to publish it.
Complete the repository AGENTS.md checklist before calling this game done.
