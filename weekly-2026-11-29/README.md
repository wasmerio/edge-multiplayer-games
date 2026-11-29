# Jack & Drift

Read the wind, lob two bowls toward the jack, and beat your friends with the closer landing. A precision lawn-bowls game for 2–8 players, with solo practice supported by the simulation. Unlike the existing racers, timing stacks, broadcast dial, auctions and survival games, this is two-dimensional trajectory planning with a second-shot correction.

## Rules

Four ends make a 40-second round: a two-second opening countdown, then seven seconds to throw, one second to finish flights, and 1.5 seconds to measure on every end. Everyone throws from the same tee under the same crosswind. Left/right changes the aim; holding Space builds power from 0 to 60 over two seconds, releasing throws. Power caps rather than cycling. You can aim while charging. Each end allows two bowls; a bowl takes 30 ticks to land before the next can be thrown. The dotted ray shows direction, not a guaranteed landing. The power ruler marks the distance to the jack, before wind: correct sideways for the wind arrow. Both bowls stay on the lawn, so you can adjust the second shot using the first.

The better landing earns 5 within 24 units, 3 within 52, 1 within 86, otherwise 0. The closest connected player inside 86 units earns +2; equal distances rounded to tenths share the bonus. Ends three and four pay double, keeping a comeback possible. A shot's endpoint is tee + direction × (80 + 6 × charge) + horizontal wind (−48 to +48). The target and wind change every end using the injected RNG. Balls do not collide: precision, not seat order, decides the result. At the deadline a charged bowl is released automatically; an unstarted bowl is forfeited. All flights finish before scoring. No elimination and no early end when everyone finishes: everyone gets the same clock. First to 60 with a unique connected lead wins at round end. Guest input travels to the host, so release a little early; this is a friends game, not ranked latency compensation.

## Visual identity

- Palette: clubhouse moss `#173d32`, dark lawn `#123329`, lighter mowing stripes `#193c30`, ivory `#f5f0d9`, chartreuse `#d9e88b`, muted sage `#b9cbb8`. Coral `#ff886f` plus a notched timer is reserved for deadline danger.
- Eight bowls: butter, ice, lilac, apricot, seafoam, rose, periwinkle, porcelain; all bright on the lawn, with seat numerals, name-labelled racks, and a double local outline.
- Typeface: old-world system serif (`Iowan Old Style`, Palatino Linotype, Palatino, Georgia, Times New Roman, serif) for the club identity; neutral system sans for instructions; system monospace for measures.
- Layout: a club noticeboard, circular CSS jack diagram and registration form; during play a square lawn, instruction strip, three 96px touch pads, compact scorecards. Two-column scores on phones. No downloaded assets.
- Tone: friendly and unhurried, a slightly eccentric lawn club. Plain controls before flavour.
- Canvas: top-down striped turf, chalk target rings, wind pennant, bowed dotted flight shadows, polished numbered bowls and a bottom rack of individual player cards. No sentences on canvas. Essential states use counters; reduced motion removes decorative particles and bobbing.

## Input

`INTENT = { aim: -1..1, bowl: 0|1 }`. Missing or zero intents are neutral. Inputs are never mutated.

| Field | Keyboard | Touch / gamepad | Meaning |
|---|---|---|---|
| aim | Left/Right or A/D | Two 96px arrow buttons / axis 0 | Rotate aim by 1.2 degrees per tick, clamped to ±65 degrees from up |
| bowl | Space or J | 96px HOLD / RELEASE button / button 0 | Hold to charge, release to throw; release required after a flight or a phase boundary |

Enter starts the next round for the host, not Space. Aim and charge produce immediate state feedback and local sounds. Input after two bowls is harmless; the HUD says to watch the measurement.

## Snapshot

`SNAPSHOT` is the complete reconstruction contract: 54 bytes with one player, 198 with eight, inside the engine's 100-byte-per-player budget. No board history outside it is needed. All position fields use fixed scale 10; aim uses fixed scale 10 in degrees. Flights are reconstructed from endpoint, tee, and age; discrete endpoint fields are deliberately not interpolated across throws. Overshot bowls remain visible at the edge with an outward chevron; scoring always uses the true endpoint.

| Field | Type | Meaning |
|---|---|---|
| k | uint32 | Tick, incremented on every step including countdown and post-round probes |
| over | bool | Round is finished |
| phase | uint8 | READY=0, AIM=1, SETTLE=2, RESULT=3, DONE=4 |
| ready | uint8 | Opening countdown remaining |
| end | uint8 | Zero-based end index, 0–3 |
| t | uint16 | Phase ticks remaining |
| tx, ty | fixed16 ×10 | Jack position |
| wind | int8 | Horizontal displacement of a full flight |
| angle | fixed16 ×10 per player | Aim relative to upward |
| charge, shots, age | uint8 per player | Current power; bowls thrown (0–2); latest flight age, capped at 30 |
| x1, y1, x2, y2 | fixed16 ×10 per player | Bowl landing positions; age determines latest bowl's current flight position |
| active, holding, closest | bool per player | Connected; currently charging; earned nearest bonus on this end |
| award, total | uint8 per player | Last measured award; points earned this round |
| turned, charged, thrown, landed, scored, missed | players | One-tick events for aim press, charge start, launch, landing, award and zero-point measurement |
| beep, go, opened, warning, measured, finished | bool | One-tick countdown, live start, new end, final-second tick, measurement and round finish events |

Event effects read `ctx.events`; lasting flight, meter, result and target visuals read counters/state. `audioMap` covers every event. The local player gets richer landing/score bursts and `only: "me"` action sounds. The round finish is the single loud flourish.

## Round lifecycle

`startRound()` increments `round`, zeros tick and per-round totals, starts 60 ticks of countdown, and sets up end zero. Scores and disconnected-seat flags persist. Every end resets charges, flights and awards and draws a fresh target and wind. The phase clock always runs, so even all-neutral play ends after 1200 ticks. `step` is O(players), and scoring uses two linear passes, not seat-priority awards. At the final result's end `roundOver` becomes true. `winner(target)` excludes disconnected players and requires a unique leader at or above the target. The host controls the result dwell with Enter or the button.

`disconnect(index)` permanently marks the seat inactive, clears its charge, and excludes both its bowls from later measurement and its score from match victory. The seat remains in every array, visibly marked left, and never reactivates in later rounds. A single connected player may still practice and score. Spectators get a seat next match.

## Design checklist / source review

- Ten-second goal and controls are first in the lobby; HUD covers countdown, charging, flight, second throw, used shots, measuring, spectator, inactive seat, and host/guest results.
- Local rack and every local bowl have double outlines; other racks carry names and bowls carry seat numbers. No red/green-only distinction.
- Actions update aim/power immediately; launches, landings, scores and misses have events and effects. The target's chalk rings and clock are the largest actionable shapes.
- Nobody is eliminated; at most the remainder of the seven-second throwing window is spent watching. Rounds are 40 seconds; later ends pay double.
- Two and eight share the same fair tee; eight names occupy separate rack cells. 640-square board keeps markers legible on phones; three touch pads fit in 328px.
- Source review completed: every intent has keyboard and touch controls; every event has a sound, with throw/landing/score/miss bursts and state-driven aim, meter, countdown and result feedback. All 22 engine roles survive exactly once, and the pinned import map is byte-identical to the scaffold's resolved map. No stick is used, so no knob is required.
- A mock Surface exercised 9,477 draw calls for 1–8 seats, spectators, active/inactive seats and phase changes, checked finite dimensions and HUD text, and validated live scoreboard rows. Host/guest round-over guidance is explicit. This is not a browser rendering test.
- CSS review: no fixed width above 328px; a definite-width stage and engine-proportioned viewport-height cap; three 96px touch pads shown only for touch; compact header and two-column phone scorecards. Main text/background pairs have at least 5.40:1 contrast, and all eight bowl colours have at least 6.71:1 against the lighter turf stripe. State shapes/numbers/words supplement colour; danger coral only marks deadline pressure.
- All section 6 design items are addressed in source. Elimination/ghost mechanics do not apply because nobody is eliminated. Browser appearance and actual human play remain pending, not inferred from static checks.

## Checks and deployment

Actual checks completed from the repository root:

| Check | Result |
|---|---|
| `cd weekly-2026-11-29 && RECORD=1 node test/game.test.mjs` | PASS; fixture recorded after the final rule change, 3 full rounds / 3,600 ticks |
| `cd weekly-2026-11-29 && node test/game.test.mjs` | PASS; 14 tests including engine shape, budget/codec, deterministic replay, solo/zero input, countdown, exact release/landing tick, best-of-two ties, doubled points, deadline auto-release, all-neutral duration for 1–8 seats, disconnect and match victory |
| `node /app/check_game.mjs . weekly-2026-11-29` | PASS; engine 1.0.2, schema c9e3d1bf, maximum 54 bytes/player; fixture final scores 126/90/54/54 |
| `node scripts/conformance.mjs weekly-2026-11-29 --static` | PASS; all 18 rows; 198-byte eight-player snapshot, largest fixture snapshot 138/400 bytes, mean delta 17.7 bytes |
| `node --check weekly-2026-11-29/public/client.js` and `node --check weekly-2026-11-29/test/bot.mjs` | PASS |
| `/tmp/check-jack-drift.mjs` | PASS; scripted complete matches for 1/2/4/8 seats all end in two rounds with a unique winner; rounds exactly 1,200 ticks, scores advance. Reviewer bot also wins complete 2/8-player matches with guest snapshots delayed three ticks and input decisions every two ticks. Eight-bot final scores: 84/60/50/40/38/52/42/36. Also 9,477 mock draw/HUD/scoreboard probes pass. |
| `/tmp/audit-jack-drift.mjs` | PASS; import-map byte preservation, all original roles, script/style slots, intent touch coverage, stylesheet replacement, width and palette/text contrast audit |

Only the permitted game files were authored. Scaffold-owned server, package, deployment manifest and ignore file were not edited. Temporary probes remain under `/tmp`, not in the game.

Browser checks remain **pending** (no browser in this job): full conformance, soak, desktop and 360px screenshots, 2/8-player play, touch-only play, late spectator and local two-tab round advance. Reviewer commands from repository root:

```sh
node scripts/play.mjs weekly-2026-11-29 --phone --rounds 3 --shots /tmp/jack-drift-shots
node scripts/play.mjs weekly-2026-11-29 --guests 1 --rounds 2
node scripts/play.mjs weekly-2026-11-29 --guests 7 --phone --rounds 2 --no-late
node scripts/play.mjs weekly-2026-11-29 --no-bot --phone
node scripts/conformance.mjs weekly-2026-11-29
node scripts/soak.mjs weekly-2026-11-29 --duration 60
```

Coordinator deployment after merge: `./deploy.sh weekly-2026-11-29 super`. The coordinator registers `game-entry.json` in `public/games.json` and the automation catalogue, adds the root upload exclusion, leaves `url: null` until deployment reads the actual Wasmer URL, then redeploys the superapp. Deployment, production conformance, two-browser production play and phone invite remain **pending**. No credentials, Git configuration, engine or scaffold-owned files are changed here.


## Automated check status

The Wasmer job ran JavaScript syntax, the engine's simulation and snapshot checks, fixture replay,
the simulation tests, and the static conformance tier.
The browser conformance tier, two-browser gameplay, invite behavior, and production deployment remain pending.
The PR registers the game in public/games.json with a pending URL. Deploy the game and superapp to publish it.
Complete the repository AGENTS.md checklist before calling this game done.
