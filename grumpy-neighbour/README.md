# Grumpy Neighbour

A co-operative party game for one to eight players. The party walks a street
together, and every neighbour on it is grumpy. At each house the party gets a
hint of the challenge behind the door, chooses who steps up, and the chosen
carollers perform. The neighbour stays grumpy, turns happy, or is delighted.

Built so far: the shared gameplay loop, the challenge module, the saved
neighbourhoods and the lab, 104 challenges, and a first pass of the look: the
street fills the window, and everything else lies on it.

The first four challenges are the prototypes; each shows one part of the module:

| Challenge | Input | Cast | Shows |
|---|---|---|---|
| Doorbell | The button | 1, everyone at the finale | Timing: listen to a rhythm, knock it back |
| Ho Ho Ho | Microphone loudness | 1, everyone with a microphone at the finale | A sensor: only a player whose microphone is on is cast |
| Wish List | Keyboard | 1, everyone with a keyboard at the finale | Typing; a phone is never cast |
| Statues | Camera motion | Everyone with a camera | A whole-party challenge on the same mechanic as Ho Ho Ho |

All challenges, by category (50 are played by one caroller, 54 by two or more):

| Category | Challenges |
|---|---|
| Fingers (28) | Blind Sleigh, Busy Elf, Catch the Cat, Catch the Snowball, Cocoa Pour, Doorbell, Even Lights, Finger Tangle, Follow the Robin, Gift Workshop, Heave Ho, Hoist the Star, Ice Fishing, Ice the Biscuit, Lantern Float, Pass the Beat, Pass the Lantern, Read It Out, Ring and Hide, Roast Chestnuts, Rock the Cradle, Round Snowball, Sing the Vowels, Sleigh in Tunnel, Snowball Lob, Sort the Mail, Stamp the Snow, Wish List |
| Voice (16) | Blow-Up Snowman, Chimney Shot, Clap the Word, Cuckoo Clock, Ding Dong Echo, Firework Whoosh, Giant and Mouse, Ho Ho Ho, Hold Your Note, Laa or Shh, Mountain Echo, One Note, Owl Post, Sing or Dance, Sled Run, Soft Lullaby |
| Body (16) | Chestnuts Popping, Count to Ten, Family Photo, Four Candles, Frosty Window, Herd the Reindeer, How Many Dancers, Neighbour Says, Sleeping Dog, Snow Charades, Snowball Juggle, Something Red, Star Jumps, Statues, Stir the Cocoa, Window Waves |
| Brain (44) | Bare Thermometer, Coat Check, Cocoa Pipes, Cookie Cutter, Cookie Jar, Delivery Route, Exact Change, Flag Letters, Frosted Word, Frozen Pond, Full House, Fuse Box, Garden Maze, Gate Code, Gossip Fence, Heavy Parcel, Hunt the Key, Jingle Count, Jumbled Wish, Lantern Search, Last Snowball, Mitten Heap, Mitten Pairs, No Repeats, Odd Caroller, Odd One Out, One by One, One Step Behind, Rebuild the Snowman, Right Door, Same Thought, Santa's List, Secret Note, Shovel the Yard, Snap Socks, Snowflake Fold, Snowman Line-Up, Tangled Lights, Three Hats, Two Gifts Ago, What's Missing, Whose Parcel, Window Lights, Wrong Label |

## How the code is laid out

Each layer has a rules half (pure, runs in the host's simulation and in Node
tests) and a view half (browser only). A layer imports only from layers below.

| Layer | Rules | View | Owns |
|---|---|---|---|
| `public/challenges/` | `contract.js`, `index.js`, `<id>/rules.js` | `views.js`, `<id>/view.js` | One folder per challenge |
| `public/show/` | `rules.js` | `view.js`, `meet.js` | The loop around every challenge: meet once, then walk, knock, pick, practice, brief, play, verdict |
| `public/world/` | `journey.js`, `street.js` | `view.js`, `title.js`, `looks.js` | The neighbourhood: streets, houses, levels, the saved record; the scene behind the title screen |
| `public/kit/` | `rng.js`, `mechanics/onoff.js` | `stage.js`, `motion.js`, `panel.js`, `widgets.js`, `sensors.js`, `mechanics/onoff-view.js` | Shared components: the fit to the screen, camera and display list, tweens, cards, challenge widgets, sensors, and mechanics that more than one challenge uses |
| `public/art/` | — | `theme.js`, `puppet.js`, `house.js`, `scenery.js`, `sounds.js` | Prefabs: pure functions that draw one thing (a caroller, a house, the sky, a fir, a lamp, the snowfall); the doorbell's ding-dong, computed |

`public/game.js` is the engine's entry and only re-exports. `public/client.js`
is the one `startGame` call. `public/cache.js` keeps saved neighbourhoods.

Three rules hold the design together:

- **The client measures, the host judges.** A sensor (microphone, camera,
  keyboard) turns into a few small numbers in the intent. Only the host's
  simulation scores them. No audio or video leaves a player's device.
- **The show owns the frame.** A challenge supplies only its play. The
  hint card, the pick, the practice round, the countdown, the timer, the cheer
  meter and the verdict are the show's, so every challenge feels like the same
  game.
- **A challenge is learned by playing it.** Before the real round the cast
  plays the challenge's level 0: the same rules and the same view on a short,
  easy instance that does not count. Nobody has to read how a challenge works.
- **The wire is fixed.** A challenge names its values; the show carries them in
  generic slots (six signals in the intent, six per-player and eight shared
  values in the snapshot). A new challenge changes no schema. It does change
  which houses get which challenge, so the replay fixture is recorded again
  with it: `RECORD=1 npm test`.

## Adding a challenge

1. `public/challenges/<id>/rules.js`: default-export the definition. `contract.js` validates it.

   | Field | Meaning |
   |---|---|
   | `id`, `category`, `verb` | Slug; `voice`, `body`, `fingers` or `brain`; the instruction, four words at most |
   | `cast` | How many perform: 1 to 8, or `"all"`. `scales: true` lets the finale house cast everyone |
   | `sensors` | From `tap`, `level`, `pitch`, `motion`, `arms`, `text`, `code`; decides the kit a player needs |
   | `length` | `short`, `medium` or `long`: 15, 30 or 60 seconds |
   | `timeout` | `"score"` keeps the score reached when time runs out; `"fail"` scores nothing |
   | `signals`, `player`, `shared` | Names for the slots it uses: intent signals (0 to 255), per-player values (0 to 255), shared values (0 to 65535) |
   | `setup(rng, { level, cast })` | The instance (the "spec"), from seeded randomness. Every peer rebuilds it from the seed. Level 0 is the practice: one idea, slow, at most a third of the practice time, and it must end by itself |
   | `start(spec, cast)` | The run's state |
   | `step(state, spec, input, tick)` | One tick. `input[j]` is cast member `j`: `{ act, tap, ...signals }`; `tap` is true on the tick the button went down |
   | `publish(state, out)` | Keep the spec in the state if this needs it. Writes `out.shared.<name>`, `out.player[j].<name>`, and calls `out.good(j)`, `out.bad(j)`, `out.beat()` |
   | `score(state, spec)` | 0 to 1. Happy from 0.5, delighted from 0.9 |
   | `done(state, spec)` | True ends the play early |
   | `perfect(spec, tick, j)` | What a flawless player sends: the tests, the bot and the lab's `fake=1` play through it |

2. `public/challenges/<id>/view.js`: default-export `{ id, hint(), how, button, mount(io) }`.
   `mount(io)` gets `{ def, spec, trial, role, seat, place, panel, sensors, touch, signal }` and returns
   `{ frame({ shared, cast, mine, surface, layer, time, dt, hold }), unmount() }`. The same view plays the
   practice and the real round; only `io.spec` differs. It is mounted anew for every try.
   - Draw with `kit/widgets.js`: `lane` (what happens over time, always at the top of the board), `stretch`,
     `mark`, `cursor`, `sign` (the one word for what to do now), `gauge` (a live level and the line to cross),
     `lamps` (one per performer). A challenge that draws with them reads like the others.
   - `frame` returns `{ say, key, now, poses }`: the instruction for the prompt, `key: "act"` when the button is
     the way to do it, `now: true` at the moment to act, which makes the prompt swell, and `poses`, a pose
     per performing seat: what a performer does must be seen on their caroller (Statues dances, Ho Ho Ho laughs).
   - `name` is the challenge's name on the practice card.
   - `hold` is true in the moment before a practice try starts: show the board, send nothing.
   - A sensor: `io.sensors.open(name, options)` at mount when `io.role === "cast"`, then in `frame`
     `io.sensors.status(name)` (`opening`, `ready`, `denied`, `missing`) and `io.sensors.read(name)`.
     Send its number with `io.signal(name, value)`. The show clears the signals. A sensor that was turned on
     stays on until the page closes.
   - The camera's preview: `io.sensors.element("motion")` is one mirrored picture, painted on every `read`.
     Put it in `io.panel` and remove it in `unmount`. It may be moved and removed freely: the sensor keeps
     its own video on the page, because a video that leaves the page is paused for good.
   - The kit named in `sensors` decides who can be cast: a challenge is drawn only when somebody has the
     kit on, and only they step up; everyone else jingles along. The host also takes the button for a sensor
     (as in `onoff.js`): the lab, the bot and the tests play that way, and so does a performer whose device
     is off or shows nothing, whom the view then tells to use the button.
   - Two challenges that share a mechanic share its code: `kit/mechanics/onoff.js` and `onoff-view.js` are
     Ho Ho Ho and Statues, which differ in a sensor name, a table of lengths and their words.
   - A challenge's own stylesheet sits beside its view as `style.css`, linked once with
     `sheet(new URL("./style.css", import.meta.url))` from `kit/panel.js`. Scope every rule under
     `.challenge[data-id="<id>"]`: the show sets `data-id` on the panel root.
   - The round button on a phone is the action button. A challenge played on its own panel (taps on options,
     a pad, a drawn line) needs nothing for it: when `perfect()` never sets `act`, the show hides the round
     button during the challenge and the practice card says it is played on the panel.
3. Append the definition to `public/challenges/index.js` and one line to `public/challenges/views.js`.
   The registry only grows at its end: a challenge's place in it is its id on the wire and in saves.
4. `npm test`: `test/challenges.test.mjs` runs the contract over the registry (pure rules, a view that is
   registered, one seed one instance, a flawless player delights at every level and cast size and passes
   the practice at once, an idle one stays grumpy and does not pass, values in range).
5. Look at it: `node scripts/play.mjs grumpy-neighbour --guests 0 --no-late --query "lab=<id>&fake=1" --shots <dir>`.
   Add `--fake-media` and drop `fake=1` to run a microphone or camera sensor on the browser's fake devices.

Sensors today (`kit/sensors.js`): `level` (microphone loudness, 0 to 255), `motion` (how much the camera
picture changes, 0 to 255, with a mirrored preview element; `read` also gives `picture`: `wait` while the
camera starts, `none` when it is on but sends nothing, `dark` for a black picture, `gone` when it was unplugged, `ok`), `text` (how far a target text is typed; a
phone gets an input field for its keyboard). `pitch`, `arms` and `code` are named in the contract and not built
as sensors of their own: pitch and the finer camera readings come with `level` and `motion`.

`read("level")` also gives `raw` (this frame's loudness, without the slow fall), `pitch` (a clear voice in
quarter-tones, `1 + round(24 * log2(hz / 55))`: 110 Hz is 25, 220 Hz is 49, 440 Hz is 73; 0 when not clear,
searched from 70 to 1000 Hz), `voiced` and `hiss` (0 or 1: a loud sound with and without a clear pitch) and
`claps` (a counter of sharp onsets that wraps at 256). `read("motion")` also gives `zones` (twelve values, a
4 by 3 grid of the mirrored preview, index `row * 4 + column` from the top left), `left`, `right`, `top`,
`bottom`, `centre`, `light` (mean brightness) and `red`, `green`, `blue` (the share of the picture's middle
that is strongly that colour). All are 0 to 255.

Which camera: the sensor asks for the camera that faces the player and for no picture size, so on a laptop the
browser gives the camera the player chose in it. A laptop at a desk often has a second camera behind a closed
lid or shutter. A camera that shows black for 2.5 seconds after it opens, or nothing for 5, gives way to the
next one; each is tried once, and if none shows a picture the browser's choice stays. A camera that has shown
a picture is never left, and a phone never looks for another: its other camera faces away. An unplugged camera
is opened again by the next view that needs it, or by "Try again" in the meeting.

## The lab

| URL | Does |
|---|---|
| `/?create=1&lab=doorbell,hohoho` | Plays the named challenges house after house with no walk and short phases. One player is enough |
| `&level=3` | Forces the level (1 to 3) |
| `&fake=1` | Plays this seat flawlessly through `perfect()`, practice included: watch a challenge without its sensor |
| `&autokit=1` | Turns the microphone and the camera on without the buttons, in any game: for `play.mjs --fake-media` |
| `&slow=1` | Normal phase lengths |
| `/?create=1&lab=kit` | The gallery: every prefab and card in every state |

The lab never reads or writes a saved neighbourhood, has no meeting, and casts anyone whatever their kit.

## Input

Per player per tick. Only changes are sent.

| Field | Values | Meaning |
|---|---|---|
| `mx`, `my` | −1 to 1 | Walk |
| `act` | 0 to 1 | The one button: ring the bell at the door, play the challenge, jingle along |
| `kit` | 0 to 7 | What this player can play with now: 1 a microphone that is on, 2 a camera that has shown a picture and still sends one, 4 a keyboard |
| `ready` | 0 to 1 | Said by the last step of the meeting. The button does not say it, so a stray press does not end the meeting |
| `s0` … `s5` | 0 to 255 | Sensor signals of the challenge being played, in the order of its `signals` |

Keyboard: WASD or arrows walk, Space is the button. Touch: a stick and one
button. The host starts the next street with Enter. In the meeting Space and
Enter both step through its card.

A press is kept on the wire for at least 100 ms from its start (`carry` in
`show/view.js`), so a tap shorter than a tick reaches the host, and reaches it once.

## Snapshot

90 bytes with one player, 174 with eight (budget: 100 per player).

| Field | Type | Meaning |
|---|---|---|
| `k` | uint 32 | Tick |
| `over` | bool | The street is finished |
| `ph` | uint 8 | Phase: 0 meet, 1 walk, 2 knock, 3 pick, 4 trial (the practice), 5 brief, 6 play, 7 verdict, 8 done |
| `t` | uint 16 | Ticks left in the phase; in the walk, ticks until the bell rings by itself, 0 until the whole party is at the gate |
| `aux` | uint 8 | Pick: how long the spots have been held. Trial: the number of the try, from 0 |
| `ct` | uint 16 | The challenge's own tick in the trial and the play: what its view and `perfect()` count by |
| `hold` | bool | Trial: before a try starts. The first try waits for the cast to say ready |
| `seed` | uint 32 | The neighbourhood. Looks, names and challenge instances are rebuilt from it |
| `street`, `house` | uint 8 | Where the party is |
| `ch`, `lvl`, `cn`, `fin` | uint 8 ×3, bool | The challenge at this house (255: none yet), its level, its cast size, finale house |
| `cheer` | uint 8 | The score so far, 0 to 255; in the trial, the score of this try |
| `hc`, `hm` | uint 8 ×4 | Per house of this street: challenge, and `(level << 2) | mood` (mood 0 not visited, 1 grumpy, 2 happy, 3 delighted) |
| `ji`, `jc`, `jm` | uint 8 | One house of an earlier street, a new one every 4 ticks (`ji` 255: none). This is how every peer learns the whole journey |
| `g` | uint 16 ×8 | The challenge's shared values |
| `x`, `y` | fixed, per player | Position; interpolated |
| `role` | uint 8, per player | 0 walking, 2 supporting, 3 gone, 8 + n cast member n |
| `kit` | uint 8, per player | The kit each device offers |
| `rest` | bool, per player | Performed at the last house; sits the next pick out |
| `ready` | bool, per player | Said ready: in the meeting, and before the first practice try |
| `p0` … `p5` | uint 8, per player | The challenge's per-player values |
| `good`, `bad` | players | Events: a hit, a miss; a supporter's jingle on the beat is a `good` |
| `beat`, `pulse`, `beep`, `go`, `ding`, `won`, `lost`, `wow` | bool | One-tick events: challenge beat, supporter pulse, countdown, start, doorbell, happy, grumpy, delighted |

## Round lifecycle

One round is one street of four houses, and one match is one round.

- `startRound()` puts the party at the start of the street and clears the
  street's houses, roles and rests. The journey carries on; cheer is counted per street.
- Before the first street of a room the party **meets**: a card in three steps
  explains the loop, then turns the microphone and the camera on, with a live
  bar to try each. The street starts when everyone has said ready on the last
  step, or after 90 seconds. A party that has met does not meet again; a
  newcomer on a new seat brings it back once. `met` is kept per seat, so a
  newcomer who takes the seat of someone who left gets no meeting: the hint card
  at a door has the buttons to turn a missing microphone or camera on.
- At each house: **walk** (every player walks their own caroller; a player at
  the door rings the bell with the button, and the bell lines the whole party
  up in front of the house; a party that stands at the gate without ringing gets the bell after
  eight seconds), **knock**
  (the hint, six seconds: category, level, kit, cast size), **pick** (stand on a glowing mat
  for a second; when time runs out the nearest are taken; whoever performed
  last rests; skipped when everyone is cast), **trial** (the practice, below),
  **brief** (3-2-1), **play** (the challenge; everyone else may jingle on the
  pulse for up to +0.1 and a little cheer of their own), **verdict**.
- The trial is the challenge's level 0, played by the cast, and it scores
  nothing. The first try waits, clock stopped, until every cast member has
  pressed ready (at most 20 seconds): that is the time to read what the
  challenge is. A try that scores 0.6 or more ends the trial; any other try
  starts again after 1.5 seconds, until 25 seconds of practice have passed. A cast that has all practised this challenge before, in
  this room, goes straight to the brief.
- The cast earns 2, 10 or 20 cheer for a grumpy, happy or delighted
  neighbour. The fourth house is the finale: a challenge with `scales` casts
  everyone.
- `roundOver` becomes true after the fourth verdict. `winner()` then returns
  the player with the most cheer, the star caroller, so the engine offers the
  next street as a new match and seats everyone connected, late joiners too.
- The level of a street is `1 + street / 2`, one higher after two delighted
  neighbours in the last three, one lower after two grumpy ones, from 1 to 3.
  The journey deals its challenges in laps: the whole registry is shuffled from
  the neighbourhood's seed, and each house takes the first kind of the lap that
  the party has the kit for and has not met in it. So every kind comes up before
  any comes again, two neighbourhoods get two orders, and a kind whose kit
  somebody turns on later still gets its turn. Only players with the kit are
  cast: "everyone" means everyone who has it.
- `disconnect(index)` marks the seat gone: it is never cast, never the star,
  and the party no longer waits for it.

## Saved neighbourhoods

A neighbourhood is a seed plus one small record per visited house (challenge,
level, mood). Every peer rebuilds that record from snapshots and stores it in
its own browser (`localStorage`, the twelve most recent). The lobby lists them;
whoever opens a room from one hosts the journey from its next street. That is
the fork: after an evening together, each player holds their own copy and can
carry it on with other people.

## The screen

The street fills the window; there is no board in a box.

- **The fit** (`kit/stage.js`, `fit`). `VIEW` (800 × 500 street units) is the
  frame every screen shows in full. The stage scales it to the window, sizes the
  engine's canvases in device pixels (`surface.setArena`, at most 2560 on the
  long side), and gives the rest of the window to the scene: a wider window
  sees more street, a taller one more snow below, and more sky above where the
  page asks for it (`layout().top`). All
  drawing above the stage is in street units, through the stage's `surface`,
  which also scales glows and keeps canvas text at 10 CSS pixels or more.
- **The glide** (`createGlide` in `kit/motion.js`). The host's positions change
  once per tick and are drawn every frame, under a camera that eases every
  frame: the view draws each caroller between the last two ticks by
  `ctx.tickFraction()`, and the camera follows that drawn position. A guest's
  positions are already blended by the engine.
- **Three layers.** `sky` is painted once per street and window size. `scene`
  is the street, redrawn every frame through the camera. `hud` is a
  challenge's board; its origin is the frame's corner, so a challenge draws at
  the same coordinates on every screen. The board keeps to `BOARD` in
  `kit/widgets.js` (x 180 to 672, labels and gauge included): the room beside
  it belongs to the page.
- **The page on top** (`index.html`, `style.css`). Top left: title, street,
  one pip per house. Top right: the scores. Foot of the screen: the prompt.
  Left of the house: what the neighbour says, and a challenge's own words.
  Middle: the card before a practice round, the meeting, the recap. The client
  hands the stage the window's size (`layout`) and gets the fit back (`onFit`),
  which it publishes as `--u` (one street unit in pixels), `--top` (the
  scene's top edge), and `--left` and `--right` (the room beside the board)
  for the stylesheet to hang cards on the scene and to size the street bar and
  the scores.
- **The strip** (`.stage[data-strip]`). Where the scores do not fit beside the
  board (an upright screen, or a small window), the street bar and the scores
  lie as a strip in the sky above the scene. The client measures how much sky
  that takes and passes it as `layout().top`.
- **An upright phone** (`max-aspect-ratio: 5/4`). The street runs across the
  top; the prompt, the cards and the touch controls lie on the snow below it.
  The touch controls step aside when there is nothing to steer (the meeting,
  the hint, the recap), and during a challenge the stick goes and the
  challenge's words lie beside the button.
- **Type** scales with the scene on a large screen: one rem is ten street
  units, never under 16 pixels.
- **The title screen** is the same street, painted once by `world/title.js`
  on a surface of its own behind the lobby, with one sheet in front: a name,
  "Open a room", a code to join. In a room the sheet shows the code, the
  invite link, who is here, and for the host the saved neighbourhoods.

## How a player is told what to do

Five places say it, and they always agree:

- **The meeting** before the first street (`show/meet.js`), one step at a
  time: the loop in four lines and the keys, then the microphone, then the
  camera, each turned on and tried, with the reason when the browser keeps it
  off (a page that is not on https, a device that has none). The camera's step
  shows the picture back, and says so when the camera is on but sends no
  picture, or a black one. Back and Next
  move between the steps, Space and Enter do what Next does, and the last
  step's button says ready. The title screen carries no instructions.

- **The practice round**: the cast plays an easy instance first. It opens
  with a card that names the challenge and what it is played with, and waits
  for "ready". The screen glows teal at its edges and the bar says PRACTICE, the prompt carries a
  "Practice round · does not count" strip (gold "Real round · this one counts"
  afterwards, and NOW FOR REAL over the 3-2-1), the bar has one mark (✓ at 0.6)
  in place of ☺ and ★, and the supporters watch.
- **The prompt** at the foot of the screen (`showGuide` in `show/view.js`): one instruction with its key
  (`Space`, or the name on the round touch button), and one line of detail.
  A challenge's view supplies the instruction during practice and play by
  returning `{ say, key, now }` from `frame()`.
- **The board**: a glowing doormat and an arrow at the next door, chevrons when
  the door is off screen, a `SPACE` tag over your caroller when you can ring,
  `STAND HERE` on a free mat and a ring that fills while a volunteer holds
  still, a ring that closes on a supporter on every beat.
- **The touch button**: its label is the action (RING, the challenge's own
  word, JINGLE), and it is dimmed while a press would do nothing. A performer of a challenge played on its
  panel does not see it: their taps go to the panel.

## Design checklist notes

- Nobody sits out: non-cast players jingle on the pulse, which adds to the score.
- The leader can be caught: there is no race. Cheer is a shared journey with a
  star per street, and whoever performed rests at the next pick.
- Two and eight: one player can play alone (always cast). Eight fit the porch.
- Microphone and camera on another device need https: `node scripts/dev.mjs grumpy-neighbour 8765 --https`
  serves it on port 8766 with a self-signed certificate.
- The look is a first pass: one house shape in six colours, one caroller, firs, lamps and a snowman.
