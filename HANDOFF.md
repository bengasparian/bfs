# Handoff: the site-wide recheck (December 22, 2026)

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

## Left to do
0. **Publish.** The December 22 work is on the branch `claude/peaceful-cray-lnm6qw`; merge it into `main`, then run "Sports data (BFS)"
   and "Update BFS" once and crawl the live site again (the crawl of the old live version on December 22 found no problems).
1. **Firestore (owner only).** Publish `firestore.rules`: Firebase console > Firestore Database > Rules > paste > Publish.
2. **After the next data run**, look at a few new deep dives on the live site. Pieces written before December 22 are retired
   by that run (`"v": 2` in `sports/stories.py` marks the new kind).

## Checks
```
BFS_LOCAL=1 python3 assemble.py          # writes local.html from the current sources
python3 -m http.server 8790 &            # from the repo root; the tests below use it
mkdir -p /tmp/bfs_tests                  # where screenshots go (tests need Python Playwright with Chromium)
python3 tests/crawl.py                   # every page at two sizes: script errors, NaN, overflow, empty pages
python3 tests/mobile.py; python3 tests/site.py
python3 tests/seq.py derby 12 250        # a contact sheet of a game playing itself (hoops, penalty, fieldgoal, shootout, flappy)
python3 tests/sw.py; python3 tests/wipe.py; python3 tests/lboard.py
python3 tests/controls.py                # the games' buttons, keys and sideways layout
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
- Games kept: Around the World, Penalty Shootout, Home Run Derby, Field Goal, Shootout, Flappy Dunk, the trivia and knowledge
  games, and Pick'em. All skill, no luck, every difficulty unlocked.
- Daily Grid rarity stays BFS's own estimate.
- Ask the owner before a change when it isn't clear what they want.
