# Handoff: BFS as a sports site (December 28, 2026)

BFS is news, scores, rankings, odds, award races, fantasy tools and quizzes. On December 28, 2026 the owner asked for the 3D games, My Player, clubs, online play, game records,
friends, usernames, profiles, the community and the sign-up prompt to go, for a layout closer to theScore, for better formulas and articles, and for news in real time.
**The last commit with the games and the community is `628e4cb`**: everything about them (code, models, tests, research, their notes) can be read or taken back from there.

How everything works is in README.md; how each formula was fitted and tested is in research/README.md. This file is what a new session needs to know.

## What this round did
- **Removed** the games and the social side, with their models, tests, research and database rules. Kept: the quizzes (`web/bfs_quiz.js`), Pick'em, the 3D objects on the pages, and
  signing in to keep leagues, favorites, settings, quiz bests and the pick record. Deleting an account still erases what the old features stored (`tests/wipe.py`).
- **Layout.** Every box score shows one team at a time with a switch (`B.sides` in `web/bfs_core.js`), game pages have tabs, scores move day by day, Favorites is a page of its own.
- **Picks.** Betting lines join BFS's ratings where that helped on unseen seasons; Strong Picks are the ones right at least 75% of the time (`research/lines_bt.py`, `soccer_strong.py`,
  `ufc_bt.py`). The owner knows and agreed that every single game can't reach 75% in most sports.
- **Awards.** New averaged models (`research/awards_fit.py`), calibrated chances, and the separate Best Season list (`sports/best_season.py`).
- **How Accurate** (`#s/all/accuracy`, `sports/accuracy.py`): every test on one page.
- **Articles.** Record chases and award cases (`sports/stories_chase.py`). News stories count only headlines that name the player and are about the subject; the latest report leads.
- **Fast news.** The Live Desk in the browser (`web/bfs_live.js`) and `breaking.yml` (`sports/breaking.py`), started by the timer worker when ESPN publishes something.

- **What the stats miss** (December 29, 2026, at the owner's request): the effect a player has on everybody else (double teams drawn, blocks, spacing), measured in `sports/impact.py`
  and used only where it won on unseen seasons: game chances (NBA, WNBA, men's college basketball, NHL, NFL without a line), the NHL power ranking, eight award races and five NFL
  positions. The How Accurate page has the before and after. Two safeties (Derwin James, Nick Emmanwori) had been ranked as edge rushers; fixed in `nfl_people`.
- **More articles, longer ones**: game breakdowns, hidden-impact pieces, up to three previews a day in busy leagues, plays and goals in the big-game pieces, and daily pieces spread over the day.

## Left to do
- When nflverse publishes who was on the field in 2026 (about February 2027) the football numbers pick it up by themselves; `research/players_nfl_pay.py` and `awards_impact.py` can be rerun then.
- The owner's own steps are in WAITING_FOR_BEN.md (database rules, the timer worker).
- The UFC job reads betting lines and birthdays from ESPN's core API. That host can't be reached from a cloud session, so its first real check is the log of the Sports data job.

## Tried and not kept
- Averaging award models was tested against picking the best one: the same score at the end of the season, better in the middle of it. Adjusting baseball numbers for the ballpark made
  the races worse. Offense and defense as parts that add up to BFS Power were tested and not adopted (`research/off_def_split.py`).
- A home edge that follows the latest games (`research/bt_home.py`) lost to the fixed one in four sports. Making the title odds less sure (`research/bt_titles.py`) lost in all five:
  a 44% Stanley Cup favorite looks wrong but the past series say the odds are the right size.
- Hidden impact was tested and left out of: the NFL power ranking (28 of 56 checkpoints, a coin flip), NBA and WNBA MVP, Sixth Man, WNBA defender, Hart, Calder, the NFL's OPOY, DPOY and
  OROY, and the order of tight ends, edge rushers, corners and safeties. In-season player levels made the NBA and WNBA rankings worse at calling the rest of a season, so those use last
  seasons' levels. A baseball hitter gets nothing from a great one on deck (`research/bt_protection.py`). Stacked boxes, separation, contested catches and yards over expected added
  nothing to the NFL order. A ranking of offensive linemen matched pay (.66) but put durable players above the best ones, so it isn't published.
- College files miss games, so college players are left out of all-time record claims.

## Checks
```
BFS_LOCAL=1 python3 assemble.py          # writes local.html from the current sources
python3 check_page.py --local            # the same check the update job runs: if this fails, the site stops updating after a push
# .github/workflows/check.yml ("Check a change") runs that check, the data check, tests/formulas.py and tests/stories.py on GitHub after every push that changes code
python3 -m http.server 8790 &            # from the repo root; the tests below use it (Python Playwright with Chromium)
mkdir -p /tmp/bfs_tests                  # where screenshots go
python3 tests/crawl.py                   # every page at two sizes: script errors, NaN, overflow, empty pages
python3 tests/live.py; python3 tests/box.py       # the Live Desk; box scores and the team switch (ESPN stood in for)
python3 tests/site.py; python3 tests/mobile.py; python3 tests/routes.py
python3 tests/tools.py                   # playoff odds, comparison, filters, injury report, downloads (ESPN stood in for)
python3 tests/hl.py; python3 tests/wd3.py; python3 tests/sw.py
python3 tests/scroll.py                  # swipes and wheels through every page, overlay and panel
python3 tests/ob3d.py; python3 tests/speed.py      # the 3D on the pages, and what a page costs on a slow phone
python3 tests/audit.py                   # the site's records, margins, tables and pick record recomputed from the games
python3 tests/formulas.py; python3 tests/stories.py   # the shown numbers against the raw games, every stored story read for known mistakes
python3 tests/rules.py; python3 tests/wipe.py      # the database rules (Google's emulator) and deleting an account
BFS_OUT=data python3 -m sports.check     # every data file (add names to check only those)
```
Before committing, delete the untracked `bfs*.js` and `bfs*.css` files the local build leaves in the repo root (the tracked ones are the site job's own).
After pushing: run "Sports data (BFS)", wait for it, then "Update BFS". ESPN may be blocked where the tests run; it works in the workflows and in browsers.

## Rules for this project
- Accuracy first: no claim, number or formula goes on the site unless it is computed or tested. A formula changes only when it wins on seasons it was not fitted on.
- The site must keep updating itself with no manual work.
- Non-commercial: no ads, tips or real money anywhere.
- Never put personal details, passwords, keys or tokens in the repo or in any form. Firestore rules, Firebase settings, repo settings and accounts are the owner's to change.
- Articles are about real events, in plain human wording, with no forced slang. Arrests, lawsuits and private lives stay out. Every chart keeps its "How to read this chart" dropdown.
- No games beyond the quizzes and Pick'em, no points, no shop, no social features.
- Daily Grid rarity stays BFS's own estimate.
- Ask the owner before a change when it isn't clear what they want.
