# Handoff: the site-wide recheck and the second to seventh rounds (December 24, 2026)

> **Where it stands: the seventh round (the players started over) is finished on the branch `blender-upgrade`.** The owner said on December 24, 2026 to publish once the new
> players are done and the full check passes, and to leave the live site alone otherwise. The check
> passed (106 of 106, plus the tests in "Checks" that play every game and measure every body), and it was merged into `main` and published on December 24, 2026.
>
> **Moves, controls and contact, every game (sixth round).** `S.skill` (right stick, I J K L, or a flick on the right of the screen),
> `S.sprint` (Q, right trigger, thumb past the ring), `S.energy` and `act4` (F) live in `core.js` and `pad.js`; each game's rules decide what they do and what they cost.
> - Basketball (`trio.js`, `hands.js`; `oneone.js` for one on one): post-ups, charges, euro steps, chained moves, lunges, bumps.
> - Football (`gridiron.js`): tackles by weight and speed, stiff arm, truck, spin, dead leg, pump fakes, slides, swim moves, strips and fumbles.
> - Hockey (`rink.js`): checks that have to be lined up, dekes, toe drags, shielding, board battles, one-timers, fake shots, blocks.
> - Soccer (`pitch.js`): cuts, stepovers, roulettes, drag backs, nutmegs, hops over a slide, shielding, shoulder battles, contain, give and go, fakes, chips, curlers.
> - Boxing (`ring.js`): loaded punches, flow (timed combinations), parries, quick steps and angles, clinches and shoves. Off online: loading and clinches.
> - Baseball (`ballgame.js` works a play out again when somebody changes his mind: `to`, `sent`, `hook`, `boost`): send and hold runners, choose the throw, diving stops,
>   hook slides, bunts, checked swings, pickoffs, runners who steal on you. Off online: everything but bunts and checked swings.
> - The recorded dive was the wrong way round (feet first) in football, soccer and baseball, and baseball's fielders never showed it. Both fixed (`add=169` in `research/moves_sports.py`).
> Tools: `~/.bfs-tests/session-tools/*moves*.py` photograph every new move in the real game; `usim.ps1` runs a simulation for four kinds of player at once.

The job: recheck the whole site, make it more accurate, improve formulas where testing supports it, remove code that isn't
needed, make the articles better and more human, make the games' models, graphics and mechanics better, then run a full check
and fix every error it finds.

## Done and live
- **Accuracy.** College football and college basketball ratings rebuilt (`research/bt_college.py`, `bt_college_final.py`), no
  home edge at neutral sites, honest 80% projection ranges, NBA injury weight, ANY/A, faceoff %, the 84-game NHL season. The pro
  leagues' rating settings were searched again: nothing beat them beyond noise.
- **Code.** Spin Draft, the old 2D games, the unused headline rails and "New on BFS" removed. The page is split into files named
  after their contents (see "How the page is put together" in README.md). The News page no longer waits for scores. Deleting an
  account now deletes everything a member stored.
- **Articles.** New previews (`sports/stories_preview.py`), upsets explained from the box score, chart notes that fit each chart
  (`sports/explain.py`), textbook sections folded, headlines from the story, wrong conclusions and duplicate pieces fixed.
- **Flappy Dunk.** Every hoop can be swished at every level (`research/flappy_fair.mjs`).
- **Games.** Real human bodies (MakeHuman), motion-capture movement (CMU), cloth uniforms, arenas and crowds, new goalie and
  pitcher animation, harder and fairer mechanics, on-screen buttons on phones, keys on computers, and sideways play. Models are
  a fraction of their old size.
- **Articles.** Every deep dive, season piece, news explainer and game story reread and rebuilt. Claims about what lasts come
  from measurements (`research/what_lasts.py` -> `sports/lasts.json`, read by `sports/lasts.py`). Streaks, turning points and
  "with and without" pieces are checked against shuffled seasons. Fixed at the source: turnover points had the wrong sign,
  hockey goals against skipped empty-net goals, and goalie value was measured against the wrong average.
- **Leaderboard page.** It was never stuck: it had one member on it. It now shows game records, your place and how to climb,
  and says so when it can't load (`tests/lboard.py`).
- **Published December 22** and crawled live at both sizes with no problems; every 3D game opens there.

- **Second round** (published December 22 and tested live: every page at two sizes, scrolling, the season tools and the games). NFL articles scroll again (a swipe and wheel test now covers every panel). Player power rankings, overall and by
  position, for eight leagues. Award races relearned from full voting results, with Offensive Player of the Year added; receivers
  and backs are now judged by how voters have really voted. Rosters, injuries and starting pitchers count in game chances.
  Playoff odds with "play it out yourself", team comparison, an injury report, score filters, sortable tables, downloads and
  calendar files. Games: careers, upgrades, more ways to play and a daily; BFS Football; BFS Baseball with nine innings and
  a club to build. Articles from the player rankings, deeper stat races, and no repeats within days. README explains each.
- Ideas taken from the owner's own the-football-franchise repository: the play-calling and down, distance and clock logic, and
  players who develop and age.
- **Third round.** A new look (clean and bold, the graffiti kept for the BFS logo and a few big moments) with motion on every tab.
  Online play: friends, game codes, Quick Match, an online ranking, no chat (`web/bfs_online.js`). Games rebuilt around each sport's
  big title: broadcast cameras and score bugs, new bodies, faces, gear and cloth that wrinkles (`web3d/cloth.js`), momentum in the
  movement, one start screen for every game, One on One basketball, a thumb stick on phones, the bat goes where you point and there
  are about 4.5 seconds between pitches. Award races, player ratings (hitters are adjusted for their ballpark) and the rating charts
  (college football's sat 47 points too high) corrected; `tests/audit.py` recomputes the shown numbers from the games. Articles know
  a finished trade from trade talk.
- **Fourth round** (published December 23, 2026). Player rankings are plain league places (1, 2, 3), and the NFL order was rebuilt and checked against what teams paid
  players next (`research/players_nfl_pay.py`). Every other formula was tested again. Games: recorded dribbles, dunks, jump shots,
  runs, throws, catches, pitches and swings; players of different speeds; tackles and falls from physics; nobody passes through
  anybody (`web3d/contact.js`, measured with `S.clipping()`); seasons for basketball, football, hockey and soccer (a real five-a-side match); a boxing game with a
  career up the rankings and live fights online; every sport online, baseball included; colour and light that behave like a camera's (AgX tone mapping, duller turf). The Shop is
  gone: My Player is one player a sport to dress, train and follow through the years. Seasons have full rosters, wages, a draft, free agents, trades,
  awards and history, basketball seasons are three on three, and the baseball club has you in the lineup, a draft and a farm system.
  The owner had the small arcade modes and the whole points system taken out: a game is a game against the computer, a season (or the
  boxing career), or somebody online, with a win-loss record; training points only improve your own player. Best scores exist only for the quiz games and
  Flappy Dunk (the Records page), and Pick'em keeps your record of right and wrong picks.
- **Fifth round** (December 23, 2026, on the owner's computer with Blender; not published).
  Uniforms have folds from a real cloth simulation (`research/cloth_blender.py`, 12 seconds a sport), and hockey shoulders are the right width.
  Recorded moves are back on the ground (`research/moves_ground.py`): runs, cuts and shots used to float 5 to 25 cm up. Nobody sinks into it either
  (`feet` in `core.js`; football players could start a play waist-deep), skaters bend the inside knee so both blades stay on the ice (`edges` in `contact.js`), and
  games open without players standing arms out. Cameras in one on one, boxing, hockey, soccer, football and pitching are closer and show the feet. Baseball has
  a regulation mound with the pitcher on the rubber. An incomplete pass falls and bounces like a football. Linebackers need a human moment to read a
  handoff, so runs average 3 to 5 yards at the middle and upper levels (real football's is about 4.4) where they had 1.6 to 2.8.
  Site: the light under the menu stays on its tab when the font loads, data files are asked for three times before a page gives up, new pictures on the
  game cards (Flappy Dunk has one). Articles: the luck reports never expect less than no wins or more than all of them, "now" on a rating chart is the Eastern
  date, and older streak pieces get their missing "the". No rating formula changed: nothing new was tested against unseen seasons.

- **Sixth round** (December 23, 2026, on the owner's computer; not published). README.md explains the new parts.
  - *Players and places*: photographed skin, fourteen faces with expressions, real hair, new shoes; a crowd of sixteen different fans; outdoor games by day,
    at dusk or at night; a backstop and net behind the plate, masks for the catcher and the umpire.
  - *Speed*: games open in about 3 seconds where they took 6 to 10; quality steps that go down and come back up and never touch the rules. Numbers below.
  - *Movement*: one fixed clock for rules and physics in every game, so the frame rate never changes a result. Nothing in soccer is left to a coin: a man on
    you pushes the shot away from himself, and a first-time shot is as good as its timing.
  - *Controllers*: every game, menu and page. Tested with a pretend controller only.
  - *Site*: the 3D stage, objects, cards and scores that turn over.
  - *Articles and numbers*: one story of every type in every sport read and the generators fixed; soccer previews are fuller; records are right when the standings page is a
    day late; college basketball odds corrected (`research/bt_bend.py`: better on 2,224 games of a season it was not fitted on; college football gained nothing
    from the same correction and was left alone).
  - *Found by three outside reviews and fixed, each with a test*: a three on three game never ended when its last shot was in the air at 0:00; a pump fake
    close to a defender broke off halfway; men who had been knocked down slid back to where they fell; things that were due in a second happened in a paused game.

- **Seventh round** (December 24, 2026). The owner played the games and said the players still did not look or move like people, so bodies, joints, gear and contact were
  thrown out and made again.
  - *Bodies*: ten builds from a MakeHuman sculpt (CC0), each shaped until it measures what the ANSUR II survey of real people says for that height and weight. Uniforms are cut,
    draped and fitted on that body in Blender. Hair is grown lock by lock.
  - *Joints* (`web3d/joints.js`): elbows and knees are hinges, every joint stops where a person's does, and this has the last word over recordings, poses and contact.
  - *Contact* (`web3d/contact.js`): one system for every limb against every limb. `tests/mesh.py` measures the surfaces that are drawn, not stand-in shapes.
  - *Football*: blocks are strength, feet and hands, not a timer; checked against real pass rush rates (`tests/line_sim.mjs`). The other team's levels now rise.
  - *Basketball*: the ball is gathered before a shot, shots leave the floor, dunks have hands on the rim, cuts instead of skids.
  - *Boxing*: a punch stops on the man; heads and bodies give way.
  - *Baseball*: the batter stands in the box and swings with two hands, the catcher catches, the bat falls, runners run through first, low dives, the ball is drawn larger far away.
  - *Hockey and soccer*: shots leave the blade or the boot, sticks stay in the hand, keepers save with their hands, men get up as they were recorded doing it.
  - *Found in the last check*: `research/player_glb.py` cut skin that showed (elbows, throat): it now puts back whatever a straight line out of the skin says can be seen, and stops if
    it cannot. Sleeve ends go with the arm. The goalie's pads stand clear of his thighs. One library clip (79_91: throw1, sling) had knees that bent forwards, which wrung the
    hips: `research/moves_knees.py` (`--check`). A planted foot bends its knee the way the knee already bends (`plant` in `core.js`): the pitcher used to slip off the rubber.
  - *Found by three separate checkers who had not done the work, and fixed*: with a person playing (not the self-playing mode the tests used) baseball had no batter and your own
    jump shot in three on three blacked the screen out (the second one had been live for weeks): `tests/person.py` now plays every game with real keys. Men who fell bounced and
    hung in the air at 60 pictures a second (`up0` in `ragdoll.js`, checked in `tests/fall_sim.mjs`). A keeper who caught it hung in the air. Slides are real slides (`slideFeet` in
    `core.js`, soccer and baseball). Getting up, the knee bends instead of the body hopping (`F.up`). A steal has a throw and a tag. Infielders no longer dive for balls that come to
    them. A field goal has a snap, a hold and a line that blocks (`fgLine`). After the whistle men get up and walk back. Boxing's big words are between the bars, not on the faces.
    One on one shows both men from head to foot. Skin no longer shows through the seat of the trousers.
  - *Known and not fixed*: a short throw is all arm; the guide hand drifts wide after a jump shot; a skater's lower hand sits a little off the stick and his feet cross roughly;
    the spin move floats; hands go into the dirt on some dives; the linemen's belt is wavy; gloves are thin for the sport; the goalie's head is egg-shaped; a bald head has a greenish
    tint; a dark crease shows between the batter's legs in a wide stride; no sideburn at the temple; the penalty keeper's feet sink a little; in soccer a high ball from behind can go through a man's waist;
    baseball's catcher and umpire are only drawn after contact when you bat; UFC has a trophy because there is no belt.

## Speed, measured
Frames a second on average, in the slowest 1% of frames, and the longest single frame (thousandths of a second; 17 is perfect). December 24, 2026, on the published version,
counted from the first second of play, 20 seconds a game. The laptop is the real one (Intel Iris Xe); the phone is simulated on it (processor slowed four times), not a real one.

| Game | Laptop (real) | Phone (simulated) |
|---|---|---|
| Basketball | 60 / 60 / 17 | 57 / 30 / 33 |
| One on one | 60 / 60 / 17 | 60 / 60 / 17 |
| Football | 60 / 38 / 100 | 38 / 18 / 67 |
| Baseball | 60 / 55 / 33 | 56 / 24 / 83 |
| Hockey | 60 / 60 / 17 | 59 / 30 / 33 |
| Soccer | 60 / 60 / 17 | 59 / 30 / 33 |
| Boxing | 60 / 60 / 17 | 58 / 30 / 33 |

Pages, on a simulated slow phone (processor slowed four times, 4 megabits), the version before this round against this one, both sent compressed the way GitHub does: the home page's
top story is there after 2.7 seconds (was 4.4), NFL 2.7 (was 3.9), games 2.5 (was 2.6); 1.35 MB for the home page (was 1.79); the page no longer jumps (0.01, was 1.17).
The first words are as fast as before (1.9 seconds).

**Never send a shape to the graphics chip again while a game runs.** Ropes, nets and ball trails did, and the chip stopped for up to half a second (boxing: 12 times in 160 seconds; the version
before this round up to 1.2 seconds). Taking turns between four buffers made it worse. They now bend in the vertex shader from a few numbers (`gives`, `netGives`, `tail` in `core.js`). The
basketball net still sends its shape and was measured clean (0 in 120 seconds).

What froze the picture, and what stops it now (`core.js`, `faces.js`, `built.js`): the first sound started the sound system in the middle of play (now behind the
curtain); things that came into view for the first time had their shaders built then (`prime` draws everything once before the game shows); a new batter's face was unpacked
in the middle of play (now on a thread of its own); football threw its chalk shader away after every play; and in baseball one stand-in material made the whole
preparation give up, so the page was blocked for five seconds (its Play button now shows after 0.8 seconds where it took 6). Measuring tools:
`spikes.py` (what ran inside every long frame), `late2.py` (what is built late), `loadprof.py`, `cost.py`, in `~/.bfs-tests/session-tools`. An empty page has long frames
on this computer too, so look for the same one twice.

## Left to do
Open from the sixth round:
- **The owner's own tests**: a real phone and a real controller (lists in WAITING_FOR_BEN.md). Every phone number here is simulated on the laptop.
- **A physics engine (Rapier 0.21, Apache 2.0) was tried and not taken** (`research/engine_test.mjs`, forty falls with the same men and speeds). Its joints come apart
  2.2 to 3.8 cm where BFS's do 3.1, its men sink 1 cm into the ground (BFS's: 0), up to 150 joules appear in a frame (BFS's: 4), a frame costs the same or three times as much
  depending on its settings, and it is 1.6 MB to download against 7 KB. It is not in the repository.
- **"Without him" deep dives** count games from box scores, so one missing late box score puts a team's record one game off the standings.
- The hockey "goals a game early" line in already stored stories is not corrected by `MEND`; new stories have it right.
- `tests/formulas.py` does not check streaks and last-ten records (`tests/audit.py` does the streaks).

Before the sixth round:
Nothing was open. Found and fixed in the December 22 full check: rain-shortened MLB games were left out and a suspended one counted twice (records were right, ratings
were not), and the weekly rankings story now turns into one final story when a season ends (`season_over` in `sports/stories_soccer.py`). Offense and defense
are measured apart from BFS Power and don't add up to it; a version that did was tested and not adopted (`research/off_def_split.py`). The owner published `firestore.rules` on December 22, 2026 (online play answers on the live database); the fourth round changed it again
(boxing and baseball online, no points and nothing to buy, best scores only for five games), so it has to be published once more. After any change
to that file the owner has to publish it again: Firebase console > Firestore Database > Rules > paste > Publish.

## Working on the graphics with Blender
This needs a session that runs on the owner's computer, not in the cloud. What to know before starting:
- **Cloth**: `blender --background --factory-startup --python-exit-code 1 --python research/cloth_blender.py -- <sport> <in.glb> <out.glb>`. Always start from
  the models as they were before the folds (commit 1f75ab3): pressing a pressed model doubles them. `research/glb_edit.py` reads and writes the compressed files.
- **After adding or changing a recorded move** run `python research/moves_knees.py`, then `python research/moves_ground.py` (server on 8790); `--check` says whether anything floats.
- **Players** (seventh round, from scratch): `research/player_body.py` (a MakeHuman sculpt shaped until it measures what ANSUR II says for that height and weight) ->
  `player_gear.py` (in Blender: the uniform is cut, draped and fitted on that body) -> `player_glb.py` -> `body_compress.mjs` -> `assets3d/pro_<sport or build>.glb`. Hair:
  `research/hair_build.py`, then `faces_pack.mjs`. `athlete_build.py` and `web3d/frame.js` only serve the older bodies (`pro_base.glb`).
- **Models** are in `assets3d/*.glb` (bodies, uniforms, gear, heads). A Blender
  export can replace a file as long as the skeleton's bone names, the mesh names and the scale (metres, feet at y = 0) stay the same. Keep files
  small: a phone downloads them.
- **Movement** is in `assets3d/moves_*.json`, cut from the CMU recordings by `research/moves_sports.py`. New clips made or cleaned in Blender have to be
  written in that format, one set of bone rotations per frame.
- **The stage** is `web3d/core.js` (renderer, light, tone mapping, players); places are `venue.js` and `ballpark.js`; bodies stay apart through
  `contact.js`, falls are `ragdoll.js`, balls are `flight.js`. The rules of each game have no graphics in them, so new art can't break them.
- **Look at the result** with `tests/game.html?g=<game>`, `tests/seq.py` (contact sheets), `tests/kit.py` and `tests/look.py`; then run the checks below.
- **The fans** are drawn by `research/crowd_bake.py <the sheet before it>`; **the objects on the pages** by `research/hero_blender.py`, then `ob_compress.mjs <out folder> <in.glb>`,
  and the still as a 640 pixel webp beside it in `assets3d/ob`.
- Only use art that is free to use and give credit on the Sources page. No real teams, logos or likenesses.

## Checks
```
BFS_LOCAL=1 python3 assemble.py          # writes local.html from the current sources
python3 check_page.py --local            # the same check the update job runs: if this fails, the site stops updating after a push
python3 -m http.server 8790 &            # from the repo root; the tests below use it
mkdir -p /tmp/bfs_tests                  # where screenshots go (tests need Python Playwright with Chromium)
python3 tests/crawl.py                   # every page at two sizes: script errors, NaN, overflow, empty pages
python3 tests/mobile.py; python3 tests/site.py
python3 tests/seq.py baseball 12 250        # a contact sheet of a game playing itself (hoops, soccer, football, hockey, flappy)
python3 tests/sw.py; python3 tests/wipe.py; python3 tests/lboard.py
python3 tests/controls.py                # the games' buttons, keys and sideways layout
python3 tests/modes.py                   # every game, season and career to its result screen (slow; name games to split it up)
python3 tests/scroll.py                  # swipes and wheels through every page, overlay and panel
python3 tests/tools.py                   # playoff odds, comparison, filters, injury report, downloads (ESPN stood in for)
node tests/ball_sim.mjs; node tests/drive_sim.mjs 420; node tests/street_sim.mjs   # the baseball, football and One on One rules, played out by the thousand
python3 tests/myplayer.py; python3 tests/ballclub.py; python3 tests/office.py; python3 tests/trio.py game   # your player, the clubs, three on three
for t in ring rink pitch career season club trio fall defence; do node tests/${t}_sim.mjs; done    # boxing, hockey, soccer, the boxing career, seasons, falls, football defence
python3 tests/audit.py                   # the site's records, margins, tables and pick record recomputed from the games
python3 tests/stick.py; python3 tests/bat_aim.py   # the thumb stick, and the bat going where you point
python3 tests/rules.py; python3 tests/online.py    # the database rules and two members playing each other, in Google's emulator
python3 tests/covers.py                  # retakes the pictures on the game cards
node tests/bounce_sim.mjs                # bounce, roll, slide and flight of every ball against measured ones
python3 research/moves_knees.py --check; python3 research/moves_ground.py --check    # the recordings: knees bend one way, feet on the ground
node tests/line_sim.mjs 1500              # blocks against real football's rates, and nobody held by a man who has gone elsewhere
python3 tests/mesh.py 40                 # the drawn bodies themselves, every game: how deep any part of one is in another, or in himself
node tests/clock_sim.mjs                 # the same match on five screens ends the same way, and drawing never moves anybody
python3 tests/moments.py                 # the last shot at 0:00, pauses, other windows, a controller pulled out, less motion
python3 tests/pad.py; python3 tests/pad.py --ps    # every game and page with a pretend controller
python3 tests/moves.py                   # the skill moves and the body button in every game: keys, touch and a pretend controller
python3 tests/bodies.py                  # every body in every game, picture by picture: jumps, sinking, floating
python3 tests/person.py                  # every game played with real keys, the way a person starts it: nothing missing, nothing broken, no black screen
python3 tests/ob3d.py; python3 tests/speed.py      # the 3D on the pages, and what a page costs on a slow phone
python3 tests/formulas.py; python3 tests/stories.py   # the shown numbers against the raw games, every stored story read for known mistakes
BFS_OUT=data python3 -m sports.check
```
Before committing, delete the `bfs*.js` and `bfs*.css` files the local build leaves in the repo root (the site's own job writes
and commits its own). After pushing: run the "Sports data (BFS)" workflow for data or article changes, "Update BFS" for page
changes. ESPN's sites may be blocked where the tests run; they work in the workflows.

## Rules for this project
- Accuracy first: no claim, number or formula goes on the site unless it is computed or tested. A formula changes only when it
  wins on seasons it was not fitted on.
- The site must keep updating itself with no manual work.
- Non-commercial: no ads, tips or real money anywhere.
- Never put personal details, passwords, keys or tokens in the repo or in any form. Firestore rules, Firebase settings, repo
  settings and accounts are the owner's to change.
- Articles are about real events, in plain human wording, with no forced slang. Every chart keeps its "How to read this chart"
  dropdown.
- Games kept: football, basketball (with the one on one), baseball, hockey, soccer and boxing, each as one game against the computer, a season (a
  career in boxing) and online; Flappy Dunk; the trivia and knowledge games; and Pick'em. No points, no shop, no arcade modes. Players and limbs never pass through each other, and movement follows real physics. All skill, no luck, every difficulty unlocked.
- Daily Grid rarity stays BFS's own estimate.
- Ask the owner before a change when it isn't clear what they want.
