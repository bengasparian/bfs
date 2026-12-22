# Handoff: the site-wide recheck (December 21, 2026)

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

## Left to do
1. **Games** (`web3d/`). Go through each one while it plays (`tests/seq.py`) and improve models, lighting, animation and
   mechanics. The Home Run Derby pitcher and the hockey and soccer goalies have never had an animation pass. Each player model
   is about 3 MB; smaller files would load faster on phones.
2. **Articles.** Hockey and football deep dives (`stories_deep_nhl.py`, `stories_deep_nfl.py`), season pieces, soccer, fantasy
   form and news explainers have only been spot-checked: read published ones in full and fix what is wrong, repeated or stiff.
   News explainers use a player's first name where the last name belongs ("Who Carnell is this season").
3. **Leaderboard page** (`#s/play/lboard`). It showed only about 70 characters in the live crawl; find out whether it is just
   slow or stuck.
4. **Firestore.** `firestore.rules` in the repo is newer than what is published. Only the owner publishes rules.
5. **Full check**, last: everything under "Checks", then the live site on a phone-sized and a desktop-sized window.

## Checks
```
BFS_LOCAL=1 python3 assemble.py          # writes local.html from the current sources
python3 -m http.server 8790 &            # from the repo root; the tests below use it
mkdir -p /tmp/bfs_tests                  # where screenshots go (tests need Python Playwright with Chromium)
python3 tests/crawl.py                   # every page at two sizes: script errors, NaN, overflow, empty pages
python3 tests/mobile.py; python3 tests/site.py
python3 tests/seq.py derby 12 250        # a contact sheet of a game playing itself (hoops, penalty, fieldgoal, shootout, flappy)
python3 tests/sw.py; python3 tests/wipe.py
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
- Ask the owner before a change when it isn't clear what he wants.
