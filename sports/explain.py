"""Analysis and teaching notes for every BFS story.

After a chart comes a sentence or two on what it shows (talk_*: written only where there is something specific to say), then a
folded "How to read this chart" worked through with that chart's own numbers. At the end, one folded box teaches the concept
the story rests on, with its key terms. Folded, so the story comes first and the lesson is there for anyone who wants it.
Everything is generated from the story's own data and the sport's data file, so every number in a note is the same number the
chart draws.

enrich(story, D) is idempotent: blocks it added before (marked "x") are removed and written again.
"""
import math, re

SOC = {"epl", "laliga", "bund", "seriea", "ligue1", "mls", "ucl"}
UNIT = {"nba": "points", "wnba": "points", "ncaam": "points", "nfl": "points", "ncaaf": "points", "nhl": "goals", "mlb": "runs"}
EDGE = {"nba": "home-court", "wnba": "home-court", "ncaam": "home-court", "nhl": "home-ice", "nfl": "home-field", "ncaaf": "home-field", "mlb": "home-field"}


def unit(sp):
    return "goals" if sp in SOC else UNIT.get(sp, "points")


def one(sp):
    return {"points": "point", "goals": "goal", "runs": "run"}[unit(sp)]


def game(sp):
    return "match" if sp in SOC else "game"


def lg(sp, D):
    return (D or {}).get("label") or {"nba": "NBA", "wnba": "WNBA", "nhl": "NHL", "mlb": "MLB", "nfl": "NFL", "ncaaf": "college football", "ncaam": "college basketball"}.get(sp, "league")


def rh(x, n=1):
    """round half away from zero (0.15 -> 0.2), the way the stories round, so a note and its story never disagree by a tenth"""
    m = 10 ** n; v = math.floor(abs(x) * m + 0.5 + 1e-9) / m
    return -v if x < 0 else v


def sg(x, n=1):
    v = rh(x, n); return f"{v:+.{n}f}".replace("-", "−") if v != 0 else f"{0:.{n}f}"


def pc(x, n=0):
    return f"{rh(100 * x, n):.{n}f}%"


def plain(x, n=1):
    return f"{rh(x, n):.{n}f}".replace("-", "−")


def draws(D):
    """the share of this season's matches that ended level (soccer), from the league's own results"""
    G = [g for g in (D or {}).get("games") or [] if g[4] is not None and g[5] is not None]
    if len(G) < 30: return ""
    d = sum(g[4] == g[5] for g in G) / len(G)
    return f" This season {pc(d)} of {(D or {}).get('label') or 'league'} matches have been draws ({len(G)} played), so a team at 55% to win is a clear favorite."


def model_test(D):
    """BFS Power's record on past seasons it never saw, against simply picking the better record"""
    t = ((D or {}).get("model") or {}).get("test") or {}
    M = t.get("methods") or {}
    b = M.get("BFS Power (final)") or M.get("BFS Power (rating + Elo)") or M.get("BFS rating")
    r = M.get("Record")
    if not b or not t.get("seasons"): return None
    return {"bfs": b.get("picked"), "rec": (r or {}).get("picked"), "games": b.get("games"), "a": t["seasons"][0], "b": t["seasons"][1]}


# ------------------------------------------------------------------------------------------------ how to read a chart
def how_line(c, s, D):
    S = [x for x in c.get("series") or [] if x.get("pts")]
    if not S: return []
    u = unit(s["sport"]); first = S[0]; d0, v0 = first["pts"][0]; d1, v1 = first["pts"][-1]
    if s.get("kind") == "chase": return []      # a player's total against the record holder's: the story brings its own guide
    if c.get("plain") and len(S) >= 2:     # running totals: actual wins against the wins BFS expected
        a, e = S[0]["pts"][-1][1], S[1]["pts"][-1][1]
        return ["Left to right is the season, game by game; up and down is a running total of wins. The "
                f"{S[0]['name'].lower()} line adds one for every win; the {S[1]['name'].lower()} line adds BFS's pregame win chance for each {game(s['sport'])} "
                "(a 70% favorite adds 0.7, a 30% underdog adds 0.3), so it climbs steadily.",
                f"Worked example: the lines end at {plain(a)} and {plain(e)}. The gap between them, {plain(abs(a - e))} wins, is how far "
                f"{'ahead of' if a > e else 'behind'} the pregame numbers they are. Lines that stay together mean the team is winning about as often as it should; "
                "a gap that keeps growing means close games or luck keep going one way (or the team is better or worse than its rating)."]
    if "Power" not in (c.get("title") or "") and "average" not in (c.get("y") or ""):
        return [f"Left to right is the calendar; up and down is {c.get('y') or 'the value'}. Each line is one {'series' if len(S) > 1 else 'measure'}"
                + (f" ({', '.join(x['name'] for x in S[:4])})" if len(S) > 1 else "") + ", and the label at its right end gives its latest value.",
                f"Worked example: {first['name']} starts at {plain(v0)} and ends at {plain(v1)}."]
    out = [f"Each line is one team, in its own color (the key names them). Left to right is the calendar; up and down is BFS Power, in {u} better (+) or worse (−) "
           f"than an average {lg(s['sport'], D)} team. The 0 line is exactly average: a team on it would be expected to play an average team to a tie on a neutral field.",
           f"Worked example: the {first['name']} line starts at {sg(v0)} and ends at {sg(v1)}. Today BFS expects them to {'lose to' if v1 < 0 else 'beat'} an average team by about "
           f"{plain(abs(v1))} {u} on a neutral field."
           + (f" The line has risen {plain(v1 - v0)} {u} since the first point: their results have been better than their rating expected, so the rating went up." if v1 - v0 > .05 * max(1, abs(v0)) + .1
              else f" The line has fallen {plain(v0 - v1)} {u} since the first point: their results have been worse than their rating expected." if v0 - v1 > .05 * max(1, abs(v0)) + .1
              else " The line is close to flat: their results have matched what BFS expected.")]
    if c.get("mark"):
        out.append(f"The marked date ({c['mark'].get('label', '')}) is where this story says the team changed. Compare the slope of the line before and after it.")
    if len(S) > 1:
        out.append("Where two lines cross, the teams swapped places in BFS Power on that date. The gap between two lines on the right edge is roughly how many "
                   f"{u} BFS would make one a favorite over the other on a neutral field.")
    return out


def how_bars(c, s, D):
    B = c.get("bars") or []
    if not B: return []
    if c.get("flow"):      # one game from start to finish (sports/stories_game.py)
        hi_, lo_ = max(B, key=lambda b: b["v"]), min(B, key=lambda b: b["v"]); y = str(c.get("y") or "the lead"); what = str(c.get("note") or "").split(". ")[0].rstrip(".")
        return [f"The game runs from left to right, and each bar is one moment in it: {y}. {what}. The taller the bar, the bigger the edge right then.",
                f"Worked example: the tallest bar is at {hi_['tip'].split(': ')[0]} ({hi_['tip'].split(': ')[-1]})" + (f", and the lowest at {lo_['tip'].split(': ')[0]} ({lo_['tip'].split(': ')[-1]})" if lo_["v"] < 0 else "") + ". Hover or tap a bar for the moment.",
                "What to look for: a place where the bars cross the middle line is a change of sides. Bars that keep growing in one direction show where the game got away."]
    if s["kind"] in ("race", "sim") or "%" in str(c.get("y") or ""):
        top = max(B, key=lambda b: b["v"])
        return ["Each bar is one team, and its height is the share of BFS's 10,000 simulated seasons in which that team finished first. Taller is likelier.",
                f"Worked example: {top['x']} at {plain(top['v'])}% finished first in about {round(top['v'] * 100):,} of the 10,000 seasons. The bars of all teams add up to 100%, "
                "because exactly one team wins each simulated season."]
    u = unit(s["sport"]); w = max(B, key=lambda b: b["v"]); l = min(B, key=lambda b: b["v"])
    yl = str(c.get("y") or "")
    if "won by" not in yl and not (s["kind"] in ("streak", "skid", "turn", "season") and "margin" in (c.get("title") or "").lower()):
        hi = [b for b in B if b.get("hi")]
        if c.get("of"):
            f = sg if l["v"] < 0 else plain
            if all(float(b["v"]).is_integer() for b in B): f = lambda v, n=0: f"{v:,.0f}"
            return [f"Each bar is one {c['of']}, and its height is {yl or 'the number in the title'}." + (" Bars above the zero line are better than average and bars below are worse." if l["v"] < 0 < w["v"] and "average" in yl else
                    " Bars above the zero line went up and bars below went down." if l["v"] < 0 < w["v"] else "") + (" The highlighted bars are the ones the story is about." if 0 < len(hi) < len(B) else ""),
                    f"Worked example: {w['x']} has the tallest bar at {f(w['v'], 2 if abs(w['v']) < 2 else 1)}; {l['x']} has the shortest at {f(l['v'], 2 if abs(l['v']) < 2 else 1)}. Hover or tap a bar for the details."] + ([c["note"]] if c.get("note") else [])
        what = (c.get("title") or "").split(": ", 1)[-1].replace(", game by game", "").replace(", every game", "")
        out = [f"Each bar is one {game(s['sport'])}, oldest on the left. Its height is {what or yl or 'the number in the title'}" + (f" ({yl})" if yl and yl not in what else "") + "."
               + (" Bars above the zero line are better than average and bars below are worse." if l["v"] < 0 < w["v"] else ""),
               (f"Worked example: the highlighted bar, {hi[0]['x']}, is also the tallest, at {plain(hi[0]['v'])}" if hi and hi[0] is w else
                f"Worked example: the highlighted bar is {hi[0]['x']}, at {plain(hi[0]['v'])}; the tallest is {w['x']} at {plain(w['v'])}"
                if hi else f"Worked example: the tallest bar is {w['x']} at {plain(w['v'])} and the shortest {l['x']} at {plain(l['v'])}")
               + ". Hover or tap a bar for the details."]
        if c.get("note"): out.append(c["note"])
        return out
    out = [f"Each bar is one {game(s['sport'])}, in date order from left to right. A bar above the middle line is a win, and its height is how many {u} they won by; "
           f"a bar below the line is a loss, and its depth is how many {u} they lost by. Tall bars are blowouts; short bars are close {game(s['sport'])}s. "
           + ("The highlighted bars are the stretch this story is about." if any(b.get("hi") for b in B) else "")]
    if w["v"] > 0 and l["v"] < 0:
        out.append(f"Worked example: the tallest bar, {w['x']} ({w.get('tip', '')}), is a {plain(w['v'], 0)}-{one(s['sport'])} win; "
                   f"the deepest, {l['x']} ({l.get('tip', '')}), is a {plain(abs(l['v']), 0)}-{one(s['sport'])} loss. "
                   "Hover or tap a bar to see the opponent and the score.")
    out.append("What to look for: a run of bars all on one side is a streak; bars getting taller over time mean a team is winning (or losing) more convincingly than before.")
    return out


def how_dumbbell(c, s, D):
    R = c.get("rows") or []; L = c.get("legend") or ["first", "second", ""]
    if not R: return []
    r = R[0]; a, b = r.get("a"), r.get("b"); un = c.get("unit") or ""; lab = lambda v: f"{plain(v)}{un}" if un == "%" else plain(v)
    out = [f"Each row compares two numbers for the same {'team' if s['kind'] in ('home', 'market') else 'measure'}: the {re.sub('^The ', '', L[0])} value and the {re.sub('^The ', '', L[1])} value, as two dots joined by a line "
           f"(the key above the chart shows which dot is which). The longer the line, the bigger the difference."
           + (" The small tick on each row is the league average, so you can see whether a number is good or bad, not just whether it moved." if any("lg" in x for x in R) else "")]
    if a is not None and b is not None:
        if s["kind"] == "home":
            u = unit(s["sport"])
            out.append(f"Worked example: the {r['k']} row. The {L[0].lower()} dot sits at {sg(a)}: on the road they {'win' if a > 0 else 'lose'} by {plain(abs(a))} {u} a {game(s['sport'])} on average. "
                       f"The {L[1].lower()} dot sits at {sg(b)}: at home they {'win' if b > 0 else 'lose'} by {plain(abs(b))}. The distance between the dots, {plain(abs(b - a))} {u}, "
                       "is their home-road gap. A row where the home dot is to the left of the road dot is a team that has played better away from home.")
        elif s["kind"] == "market":
            out.append(f"Worked example: {r['k']}. BFS Power gives the home team {plain(a)}%, and the betting line implies {plain(b)}%. The line between the dots is the disagreement: "
                       f"{plain(abs(b - a))} percentage points.")
        else:
            gd = r.get("good"); better = (b > a) == (gd != "low")
            out.append(f"Worked example: {r['k']} went from {lab(a)} ({L[0].lower()}) to {lab(b)} ({L[1].lower()})"
                       + (f", against a league average of {lab(r['lg'])}" if r.get("lg") is not None else "") + ". "
                       + (f"For {r['k']}, {'lower' if gd == 'low' else 'higher'} is better, so this move is {'an improvement' if better else 'a step back'}." if gd in ("high", "low") and a != b else ""))
    return out


def how_cbar(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    r = max(R, key=lambda x: abs(x["v"]))
    if s["kind"] == "corr":
        return ["Each bar is one part of the game. Bars grow out from the center line: to the right means 'the better a team is at this, the bigger its scoring margin tends to be'; "
                "to the left means the opposite (for example, allowing a high shooting percentage goes with losing). The length is the correlation, from 0 (no link) to 1 (a perfect link).",
                f"Worked example: {r['k']} has a correlation of {plain(r['v'], 2)}. Square it and you get {plain(r['v'] ** 2, 2)}: on its own, this one number lines up with about "
                f"roughly {int(round(r['v'] ** 2 * 20) * 5)}% of the team-to-team differences in margin. The rest comes from everything else."]
    if s["kind"] == "sched":
        u = "wins"
        return ["Each bar is one team's remaining schedule, measured in wins. Zero (the center line) is an average schedule. A bar to the right means the games left are easier "
                f"than average and should add wins; a bar to the left means harder games that should cost wins.",
                f"Worked example: {r['k']} {sg(r['v'])}. If they keep playing exactly as well as BFS rates them now, the opponents left on their schedule are worth about "
                f"{plain(abs(r['v']))} {'more' if r['v'] > 0 else 'fewer'} {u} than the same number of games against average teams would be."]
    return ["Each bar starts at the center line (zero) and grows right for a positive number or left for a negative one. Longer bars are bigger effects."
            + (f" Here the bars are {c['title'].split(': ', 1)[-1]}." if c.get("title") else ""),
            f"Worked example: {r['k']} is {sg(r['v'], c.get('d', 2) if isinstance(c.get('d'), int) else 2)}, the biggest bar on the chart." + (f" {c['note']}" if c.get("note") else "")]


def how_scatter(c, s, D):
    R = [dict(r) for r in (c.get("pts") or c.get("rows") or [])]
    if not R: return []
    u = unit(s["sport"]); T = (D or {}).get("teams") or {}
    for r in R: r["label"] = (T.get(str(r.get("id"))) or {}).get("n") or r.get("label") or ""
    the = "the " if s["sport"] not in ("ncaam", "ncaaf") and s["sport"] not in SOC else ""
    if s["kind"] == "luck" and c.get("fit"):
        a, b = c["fit"]; r = max(R, key=lambda p: abs(p["y"] - (a + b * p["x"])))
        exp = a + b * r["x"]
        return [f"Each dot is one team. Left to right is its scoring margin (how many {u} a {game(s['sport'])} it outscores opponents by); up and down is its winning percentage. "
                "The straight line is the league-wide pattern: the winning percentage a team with that margin usually has.",
                f"How steep is the line? Each extra {one(s['sport'])} of margin a {game(s['sport'])} is worth about {plain(100 * b)} percentage points of winning percentage, "
                f"and a team with a margin of 0 sits at about {pc(a)}. The correlation r = {plain(c.get('r', 0), 2)} says the dots hug the line tightly: margin explains most of the record.",
                f"Worked example: {the}{r['label']} outscore opponents by {sg(r['x'])} a {game(s['sport'])}. The line says that margin usually comes with a {pc(exp)} winning percentage; "
                f"they are at {pc(r['y'])}. That gap ({sg(100 * (r['y'] - exp), 0)} percentage points) is the part of their record the margin does not explain: close-{game(s['sport'])} results, mostly. "
                "Dots above the line have won more than their margin suggests; dots below have won fewer."]
    if c.get("fit") and c.get("ref"):
        a, b = c["fit"]
        return [f"Each dot is one team: left to right is {c.get('x', 'the first half')}, down to up is {c.get('y', 'the second half')}. The dashed line is 'no change': "
                "a team on it played exactly as well in both halves. The solid line is the fitted regression: where teams actually ended up, on average.",
                f"The solid line is flatter than the dashed one (slope {plain(b, 2)}): teams far from average in the first half drifted back toward average in the second. "
                f"That's regression to the mean. A slope of 1 would mean no drift at all; 0 would mean the first half told us nothing. The shaded band is where about two-thirds of teams landed.",
                f"r = {plain(c.get('r', 0), 2)}: square it ({plain((c.get('r') or 0) ** 2, 2)}) for the share of the second-half differences the first half explains."]
    if s["kind"] == "quad" or isinstance(c.get("quad"), list):
        r = R[0]
        return [f"Each dot is one team. Left to right is offense: {u} scored per {game(s['sport'])} compared with an average team (right = scores more). Down to up is defense: "
                f"{u} kept off the board compared with an average team (up = allows fewer). The cross in the middle is the league average on both.",
                "That splits the chart into four corners: top right is good at both, top left wins with defense, bottom right wins with offense, bottom left struggles at both. "
                "Teams the same distance from the center but in different corners can be equally good, just built differently.",
                f"Worked example: {the}{r['label']} sit at {sg(r['x'])} on offense and {sg(r['y'])} on defense: they score about {plain(abs(r['x']))} {u} a {game(s['sport'])} "
                f"{'more' if r['x'] >= 0 else 'fewer'} than average and allow about {plain(abs(r['y']))} {'fewer' if r['y'] >= 0 else 'more'}."]
    if s["kind"] == "poll":
        r = max(R, key=lambda p: abs(p["x"] - p["y"]))
        return ["Each dot is one ranked team. Left to right is its spot in the AP poll, with No. 1 at the far right; up and down is its spot in BFS Power, with No. 1 at the top, "
                "so the best teams by both sit in the top-right corner. The diagonal line is perfect agreement: a dot on it is ranked the same by the voters and by the formula. "
                "A dot below the line is a team the voters rank higher than BFS does; above the line, BFS ranks it higher." if c.get("inv") else
                "Each dot is one ranked team, placed by its AP poll rank and its BFS Power rank. The diagonal line is perfect agreement.",
                f"Worked example: {r['label']} are No. {r['x']} in the AP poll and No. {r['y']} in BFS Power, the biggest disagreement on the chart. "
                + ("The voters like them much more than the results-and-opponents formula does." if r["y"] > r["x"] else "The formula likes them much more than the voters do.")]
    r = R[0]
    return [f"Each dot is one team, placed by two numbers: {c.get('x', 'the first')} (left to right) and {c.get('y', 'the second')} (down to up).",
            f"Worked example: {r.get('label', '')} is at {plain(r['x'])} and {plain(r['y'])}."]


def how_calib(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    r = max(R, key=lambda x: x["n"])
    return ["This chart answers one question: when BFS says a team has, say, a 70% chance, does that team really win about 70% of the time? "
            "Every game is sorted into groups by the chance BFS gave the favorite beforehand. Each dot is one group.",
            "Left to right: the chance BFS gave (on average, within the group). Down to up: how often the favorite actually won. The dashed diagonal is perfection: "
            "a dot on it means the chance and the real result matched exactly. Bigger dots stand for more games, so they are more trustworthy.",
            f"Worked example: the biggest group has {r['n']} games in which BFS gave the favorite about {pc(r['p'])}. The favorites won {pc(r['y'])} of them, "
            f"{'almost exactly on the line' if abs(r['y'] - r['p']) < .02 else 'above the line (BFS was a little too cautious)' if r['y'] > r['p'] else 'below the line (BFS was a little too confident)'}. "
            "Small misses are expected: a group of 100 games can land a few points off the line by luck alone."]


def how_range(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    r = R[0]
    if s["kind"] in ("sim", "race"):
        return ["Each row is one team. The bar shows where its final win total landed in the middle 80% of BFS's 10,000 simulated seasons: in 1 simulation out of 10 it did worse "
                "than the left end, and in 1 out of 10 it did better than the right end. The dot is the middle result (half the simulations above, half below)."
                + (" The black tick is the wins they already have." if any("cur" in x for x in R) else ""),
                f"Worked example: {r['k']}: middle projection {plain(r['mid'], 0)} wins, with 80% of simulations between {plain(r['lo'], 0)} and {plain(r['hi'], 0)}"
                + (f" (they have {plain(r['cur'], 0)} now)." if r.get("cur") is not None else ".")
                + " A wide bar means a lot of season is left or the team plays many coin-flip games; a narrow bar means the outcome is close to settled."]
    if s["kind"] == "conf":
        return [f"Each row is one conference. The dot is the average BFS Power of its teams ({unit(s['sport'])} better or worse than an average team in the country); "
                "the bar runs from its weakest team to its strongest.",
                f"Worked example: the {r['k']} average is {sg(r['mid'])}, and its teams range from {sg(r['lo'])} to {sg(r['hi'])}. Two conferences with the same dot can feel very "
                "different: a long bar means a few powers and a long tail; a short bar means a lot of similar teams."]
    return [f"Each row is one item: the bar is its range and the dot its middle. Worked example: {r['k']} runs from {plain(r['lo'])} to {plain(r['hi'])}, middle {plain(r['mid'])}."]


def how_odds(c, s, D):
    R = c.get("rows") or []
    if len(R) < 2: return []
    if len(R) == 3:
        return ["The bar is split into three parts that add up to 100%: the home win, the draw and the away win. The wider a part, the likelier that result.",
                f"Here: {R[0]['k']} {pc(R[0]['v'])}, draw {pc(R[1]['v'])}, {R[2]['k']} {pc(R[2]['v'])}. Because a draw is a real third outcome, a favorite's chance to win "
                "is lower than it would be in a sport without draws, and a draw counts as a point for each side."]
    a, b = R[0], R[1]
    return ["The bar is split into two parts that add up to 100%, one for each side. The wider a side's part, the bigger its chance.",
            f"Here: {a['k']} {pc(a['v'])} and {b['k']} {pc(b['v'])}. {pc(min(a['v'], b['v']))} is not 'no chance': it means about {round(100 * min(a['v'], b['v']))} wins "
            f"in every 100 meetings like this one."]


def how_hbar(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    return ["Each bar is one way of measuring the same player's fantasy points per game: longer bars are more points. Comparing them shows whether a hot or cold stretch "
            "is far from the player's usual level.",
            "Worked example: " + "; ".join(f"{r['k']}: {plain(r['v'])}" for r in R) + ". BFS's projection blends these, and leans on the longer record (the box at the end of the story explains how)."]


def how_versus(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    r = R[0]; L, Rt = c.get("left", "left"), c.get("right", "right")
    return [f"Each row is one measure, with {L} on the left and {Rt} on the right. The longer bar is the better number in that row (on BFS's scales, + is better than average and − worse).",
            f"Worked example: {r['k']}: {L} {sg(r['a'], 2)}, {Rt} {sg(r['b'], 2)}. "
            + (f"{L if r['a'] > r['b'] else Rt} have the edge by {plain(abs(r['a'] - r['b']), 2)} {unit(s['sport'])} a {game(s['sport'])}." if r['a'] != r['b'] else "They are level.")]


def how_fight(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    if s["kind"] == "preview":
        r = max(R, key=lambda x: abs(x["v"] - .5))
        return ["Each row is one bout on the card. The bar shows BFS's chance for the first-named fighter, measured from the 50% line in the middle: a bar reaching right means "
                "BFS favors the first-named fighter; a bar reaching left means BFS favors the opponent. The further from the middle, the clearer the favorite.",
                f"Worked example: {r['k']}: BFS gives the first-named fighter {pc(r['v'])}, so the opponent gets {pc(1 - r['v'])}. Bars close to the middle are close to coin flips."]
    r = min(R, key=lambda x: x["v"])
    return ["Each row is one bout, named winner first. The bar shows the chance BFS gave that winner before the fight, measured from the 50% line in the middle: "
            "a bar to the right of the middle means BFS picked the winner; a bar to the left means the winner was BFS's underdog (an upset by BFS's numbers).",
            f"Worked example: {r['k']}: BFS gave the winner {pc(r['v'])} before the fight."]


def how_pctl(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    hi = max(R, key=lambda x: x["v"]); lo = min(R, key=lambda x: x["v"])
    return ["Each bar is one stat category, scored as a percentile: the share of fantasy-relevant players this player beats in it. 50 is the middle; 90 means better than 90 out of 100 "
            "such players; 10 means better than only 10.",
            f"Worked example: {hi['k']} at {plain(hi['v'], 0)} is the strength; {lo['k']} at {plain(lo['v'], 0)} the weakness. In category leagues you can build around a strength and "
            "cover a weakness with another player."]


def how_waterfall(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    big = max(R, key=lambda r: abs(r["v"]))
    return ["Read it top to bottom. Each bar starts where the one above it ended: a green bar to the right adds to the total, a red bar to the left takes away. "
            f"The last, bold bar ({c.get('totalLabel', 'Total')}) is everything added up, drawn from zero."
            + (f" The dashed line marks the {c.get('actualLabel', 'actual').lower()} number, so you can see how close the parts come to the real thing." if c.get("actual") is not None else ""),
            f"Worked example: {big['k']} is the biggest piece at {sg(big['v'])}. Together the pieces come to {sg(c.get('total') if c.get('total') is not None else sum(r['v'] for r in R))}"
            + (f", against an actual {sg(c['actual'])}." if c.get("actual") is not None else ".")]


def how_box(c, s, D):
    R = [r for r in c.get("rows") or [] if r.get("vals")]
    if not R: return []
    r = R[0]; v = sorted(r["vals"]); med = v[len(v) // 2]
    out = ["Each row is a set of games. Every dot is one game. The box holds the middle half of them (from the 25th to the 75th percentile), the line inside the box is the median "
           "(half the games above, half below), and the whiskers reach the 10th and 90th percentile. A wide box means games swing a lot; a narrow one means they're consistent.",
           f"Worked example: {r['k']} has {len(v)} games with a median of {plain(med)}."]
    if any(x.get("mark") is not None for x in R):
        m = next(x for x in R if x.get("mark") is not None)
        out.append(f"The triangle marks {m.get('markLabel', 'this game').lower()} ({plain(m['mark'])}). The further right of the box it sits, the rarer the night.")
    elif len(R) >= 2:
        out.append(f"Compare the rows: if the {R[1]['k'].split(' (')[0].lower()} box sits clearly to one side of the {R[0]['k'].split(' (')[0].lower()} box, the stretch really was different, not just a few odd games.")
    return out


def how_heat(c, s, D):
    rows, cols, V = c.get("rows") or [], c.get("cols") or [], c.get("v") or []
    if not rows or not cols: return []
    i = 0; j = len(cols) - 1; v = (V[0] or [None])[-1] if V else None
    return [f"Each row is one team and each column one date; each square is the team's number on that date. Green is better than average and red worse, and the stronger "
            "the color, the further from average. Read across a row to see a team rise or fall; read down a column to compare teams on one date.",
            f"Worked example: {rows[i]} on {cols[j]}: {sg(v) if v is not None else '–'}."]


def how_dist(c, s, D):
    R = c.get("bars") or c.get("rows") or []
    if not R: return []
    lab = c.get("lab") or ["Model", "Actual"]
    out = [f"Left to right is {c.get('x', 'the outcome')}; the height of each bar is how likely that outcome is under the model ({lab[0]}). All the bars add up to 100%."]
    if c.get("ov"): out.append(f"The dots are the second set of chances ({lab[1]}). Where dots and bars match, the two agree.")
    if any(r.get("obs") for r in R):
        o = next(r for r in R if r.get("obs")); out.append(f"The outlined bar is what actually happened ({o['k']}). Highlighted bars are that result or anything more extreme: add them up and you get how surprising it is.")
    return out


HOW = {"waterfall": how_waterfall, "box": how_box, "heat": how_heat, "dist": how_dist, "line": how_line, "bars": how_bars, "dumbbell": how_dumbbell, "cbar": how_cbar, "scatter": how_scatter, "calib": how_calib, "range": how_range,
       "odds": how_odds, "odds2": how_hbar, "hbar": how_hbar, "versus": how_versus, "fight": how_fight, "pctl": how_pctl}


def how_table(t, s, D):
    cols = [str(x) for x in t.get("cols") or []]
    if s["kind"] == "power" and "Power" in cols:
        u = unit(s["sport"])
        # only the columns this table has
        say = {"Week": "Week: how many places the team moved in the last week (– means no change, or no ranking yet).",
               "Pts": "Pts: points in the table (3 for a win, 1 for a draw).", "W-D-L": "W-D-L: wins, draws and losses.",
               "Power": f"Power: BFS Power, {u} better (+) or worse (−) than an average team on a neutral field.",
               "Offense": f"Offense: {u} scored per {game(s['sport'])} compared with average, after adjusting for opponents.",
               "Defense": f"Defense: {u} kept off the board compared with average (+ is good: fewer allowed)." + " Power also learns from things these two leave out, so they won't add up to it exactly.",
               "Proj. pts": "Proj. pts: the team's average final points over BFS's 10,000 simulated seasons.",
               "Title": "Title: the share of those seasons in which it won the league.", "Playoffs": "Playoffs: the share of those seasons in which it made the playoffs."}
        return ["Each row is one team, best first. " + " ".join(say[c] for c in cols if c in say),
                "To compare two teams, subtract their Power numbers: that difference is roughly how many "
                f"{u} BFS would favor the better team by on a neutral field (the home team gets a little extra; see 'The idea behind it')."]
    if "Title" in cols and "Down" in cols:
        return ["Each row is one team, in order of projected final points. Now: its place in the table today. Pts: its points so far (3 for a win, 1 for a draw). "
                "Proj.: its average final points over BFS's 10,000 simulated seasons. Title, Top 4 and Down: the share of those seasons in which it won the league, "
                "finished in the Champions League places, or was relegated."]
    if s["kind"] in ("sim", "race") and any("range" in c.lower() for c in cols):
        return ["Each row is one team. Now: its record today. Proj.: the middle of its final totals over 10,000 simulated seasons. 80% range: where the total landed in the middle "
                "8 of every 10 simulations. The last column: in what share of the simulations the team finished first."]
    if "This season alone" in cols and "Player" in cols:
        return ["Each row is one player. Rank: his place in this list, 1 is best." .replace("this list", "the league" if "At position" in cols else "this position") + (" At position: his place among players at the same position." if "At position" in cols else " In the league: his place among all players, whatever they play.")
                + " This season alone: where he would rank if only this season counted (– means he hasn't played enough of it)."]
    if s["kind"] == "belts":
        return ["Each row is one weight class: who holds which of the four major belts (WBA, WBC, IBF, WBO). One name with all four is an undisputed champion."]
    return []


# --------------------------------------------------------------------------------------------- the idea behind each story
def c_power(s, D):
    sp = s["sport"]; u = unit(sp); L = lg(sp, D); t = model_test(D); h = ((D or {}).get("model") or {}).get("hfa")
    P = [f"A power rating answers one question: if this team played a perfectly average {L} team on a neutral field, by how many {u} would it win or lose? "
         + ("BFS Power is that number. +6 means about six points better than average; −3 means three worse. Because the scale is in points, it works like a betting spread: "
            "a +6 team against a +2 team on a neutral field should win by about 4." if u == "points" else
            f"BFS Power is that number. +1 means about one {one(sp)} a game better than average; −0.5 means half a {one(sp)} worse. To compare two teams, subtract: "
            f"a +0.8 team should beat a +0.2 team by about 0.6 {u} a game on average."),
         "Why not just use the standings? A record counts every win the same. A power rating also asks who you beat and by how much. Beating good teams by a lot says more "
         "than squeaking past bad ones, and scoring margin repeats from week to week much better than wins and losses in close games do.",
         "How it is built: BFS starts from the final score of every game this season, adjusts each margin for the opponent and for where it was played, and counts recent games "
         "more than old ones. Early in the season, when there is little to go on, it leans on a carry-over from last season."
         + (f" The home team gets {plain(h, 2)} {u} added on BFS's scale, an edge estimated from past seasons." if h else "")]
    if t and t.get("bfs"):
        P.append(f"Does it work? On {t['games']:,} games from seasons it was never fitted on ({t['a']}–{t['b']}), picking the team with the higher BFS Power (plus the home edge) "
                 f"was right {pc(t['bfs'], 1)} of the time" + (f", against {pc(t['rec'], 1)} for simply picking the team with the better record." if t.get("rec") else "."))
    return P, [["Power rating", f"how many {u} better or worse than an average team a team is on a neutral field"],
               ["Neutral field", "a game where neither team is at home, so the home edge is left out"],
               ["Offense / Defense", f"{u} scored and {u} kept off the board compared with an average team, adjusted for opponents"]]


def c_home(s, D):
    sp = s["sport"]; u = unit(sp); h = ((D or {}).get("model") or {}).get("hfa"); L = lg(sp, D)
    P = [f"Home advantage is one of the most reliable patterns in sports: across a whole season, home teams win more than half their {game(sp)}s in nearly every league. "
         "Researchers point to several causes that stack up: visitors travel and sleep in hotels, the home team knows its building, crowds lift the home side, and several studies "
         "have found small tilts in officiating toward the home team. When many games were played without fans in 2020, home edges shrank in several leagues, a sign that crowds are part of it.",
         f"BFS measures the edge in {u}. Its ratings add {plain(h, 2)} {u} to the home team on BFS's scale, a size estimated from past {L} seasons. That is the league-wide average: "
         "every team gets the same edge in BFS's game chances." if h else f"BFS measures the edge in {u}, the same for every team.",
         "Why not give each team its own home edge? Because one team's home-road split is mostly noise. With a dozen home games and a dozen road games, who a team happened to play "
         "where, injuries and a couple of blowouts can open a big gap that has nothing to do with the building. That is what the 'standard errors' in this story measure.",
         "A standard error is the typical size of a random wobble in a number. If a team truly played exactly as well at home as on the road, a home-road gap of one standard error would be common, "
         "and two standard errors would happen by luck only about once in 20 tries. So a gap of two or more is worth taking seriously; a smaller one is probably luck. "
         "Even real-looking splits tend to shrink as the season goes on: this is called regression to the mean."]
    return P, [["Home-road gap", f"average margin at home minus average margin on the road, in {u}"],
               ["Standard error", "the typical size of a random wobble; 2 or more standard errors happens by luck only about 1 time in 20"],
               ["Regression to the mean", "extreme early numbers tend to drift back toward average as more games are played"]]


def c_luck(s, D):
    sp = s["sport"]; u = unit(sp)
    P = [f"Wins are what count in the standings, but scoring margin is the better guide to how good a team is. Margin uses every {one(sp)} of every {game(sp)}; "
         f"the win-loss record throws most of that away and keeps only who was ahead at the end. A team that wins its close {game(sp)}s and loses blowouts can have a great record "
         "with an ordinary margin.",
         f"Close {game(sp)}s are close to coin flips. Over the years, teams that win an unusual share of them in one stretch tend not to keep doing it, so their record drifts back "
         "toward what their margin says. That is why 'luck' here means the gap between the record and the margin, not a claim that a team is not clutch.",
         "How to use it: a team well above the line has a record that may flatter it; a team well below it is probably better than its record. When predicting the rest of the "
         "season, BFS goes by margin and opponents (BFS Power), not by the record."]
    return P, [["Scoring margin", f"{u} scored minus {u} allowed, per {game(sp)}"],
               ["Expected winning percentage", "the record a team's margin usually produces (the line on the chart)"],
               ["Luck (here)", "wins above or below that expectation, mostly from close-game results"]]


def c_upset(s, D):
    sp = s["sport"]
    P = ["A win chance is a statement about many games, not one. If BFS gives a team 20%, it means: in a large number of games like this one, that team should win about 20 of every 100. "
         "So a 20% team winning is not proof the number was wrong; it should happen one time in five.",
         "The real test is whether upsets happen as often as the numbers say, no more and no less. BFS checks that every season in its accuracy stories (calibration): "
         "if its 20% teams won 40% of the time, the numbers would be too confident; if they won 5%, too timid.",
         f"Where the chance comes from: the gap between the two teams' BFS Power numbers, plus the home edge, turned into a probability by a formula fitted on past {lg(sp, D)} seasons. "
         "A bigger gap means a more lopsided chance, but never 0% or 100%: anything can happen in one game."]
    return P, [["Win chance", "how often a team in this spot wins over many games"], ["Upset", "the team with the lower win chance winning"],
               ["Calibration", "whether chances match reality: 70% picks should win about 70% of the time"]]

def c_preview(s, D):
    sp = s["sport"]; u = unit(sp)
    also = {"nba": " It also counts who is on the floor: each regular's level, his minutes, and who is listed as out.", "wnba": " It also counts who is on the floor: each regular's level, her minutes, and who is listed as out.",
            "ncaam": " It also counts the roster: each player's level from past seasons and this one, weighted by his minutes.", "mlb": " It also counts the lineup, the bullpen and, once they are named, the two starting pitchers.",
            "ncaaf": " When the game has a betting line, the line goes in too.", "nfl": " When the game has a betting line, the chance comes from the line. Before that it also counts who can play, player by player.", "nhl": " It also counts the roster: what every skater and goalie has been worth, weighted by his ice time, with regulars listed as out left out."}.get(sp, "")
    P = [f"BFS's chance for a {game(sp)} comes from three things: each team's BFS Power, the home edge, and a formula fitted on past seasons that turns a Power gap into a probability." + also,
         f"The comparison chart puts the two teams side by side on the same {u}-based scales: overall Power, offense and defense. The bigger the gaps, the more one-sided the chance.",
         "How to read a betting line: a point spread like 'DET −8.5' means Detroit is favored by 8.5 and has to win by 9 or more to 'cover'. A moneyline like '−115' means you would "
         "risk $115 to win $100, so the bet breaks even at a 53.5% chance (115 ÷ 215); the bookmaker's cut is built into that, so the fair chance is a little lower. '+150' means "
         "$100 wins $150, a 40% break-even (100 ÷ 250). Nothing here is betting advice (21+, for entertainment)." if sp not in SOC else
         "Soccer has three results, not two, so BFS gives a chance for the home win, the draw and the away win; they add up to 100%." + draws(D),
         "Recent form (the last ten games) is shown for context, but BFS Power already includes it: recent games count more. Form alone is a noisy guide."]
    return P, [["Spread", "how many points the favorite is expected to win by"], ["Moneyline", "betting odds written as how much you risk or win per $100"],
               ["Home edge", "the extra the home team gets in BFS's chances"]] if sp not in SOC else [["Three-way odds", "chances for home win, draw and away win, adding to 100%"]]


def c_streak(s, D):
    sp = s["sport"]; basket = sp in ("nba", "wnba", "ncaam"); hockey = sp == "nhl"
    P = ["A streak tells you what happened. The useful question is what it says about what happens next, and for that two things matter more than the wins: "
         f"how big the margins were (blowouts repeat better than close {game(sp)}s) and who the opponents were.",
         "Expected wins: before every game BFS gives each team a win chance. Adding those chances up gives the number of wins BFS expected over the stretch: four games at 60% each "
         "means 2.4 expected wins. The chance of winning all of them is the chances multiplied together: 0.6 × 0.6 × 0.6 × 0.6 ≈ 13%. A streak far above its expected wins "
         "either had luck or shows a team better than its rating."]
    if basket:
        P.append("The four factors, from the analyst Dean Oliver, break basketball down into four things a team controls on each end: shooting (effective field-goal %, where a three "
                 "counts as 1.5 makes), turnovers (turnovers per possession), offensive rebounding (the share of its own misses a team grabs back) and getting to the line "
                 "(free throws per shot). Oliver weighted them roughly 40%, 25%, 20% and 15%. If they barely moved during a streak, the results changed more than the play did.")
    if hockey:
        P.append("PDO is a team's shooting percentage plus its save percentage. Over a full season nearly every team ends close to 100, because shooting and goaltending runs "
                 "even out. A PDO far below 100 during a slump usually means bad bounces; far above 100 during a streak usually means good ones. Shot share (the percent of all shots "
                 "a team takes) is steadier: if it held up, the team was still controlling games.")
    P.append("Regression to the mean is the reason a verdict says 'part real, part bounces': the luck part of any hot or cold run tends to fade, while the real part (a better lineup, "
             "a healthy star) stays.")
    T = [["Expected wins", "the sum of the win chances BFS gave before each game"], ["Regression to the mean", "the lucky part of a run tends to fade"]]
    if basket: T.append(["Four factors", "shooting, turnovers, offensive rebounding and free throws: what decides basketball games"])
    if hockey: T.append(["PDO", "shooting % + save %; tends to finish near 100, so far from 100 usually means luck"])
    return P, T


def c_calib(s, D):
    P = ["Picking winners is only half of forecasting. A forecast also says how sure it is, and that part can be checked: of all the games where BFS said 70%, the favorite should "
         "have won about 70%. That property is called calibration. A forecaster that says 90% about everything would pick plenty of winners and still be misleading.",
         "Log loss is the single score that rewards both: it charges a big penalty for confident misses and a small one for cautious misses. Lower is better. A forecaster that knows "
         "nothing and says 50% for every game scores 0.693; every bit below that is real knowledge.",
         "Why some bands miss a little: with a hundred games in a band, luck alone moves the actual win rate a few points either way. The standard-error test in the story asks whether "
         "a miss is bigger than luck can explain."]
    return P, [["Calibration", "whether 70% chances come true about 70% of the time"], ["Log loss", "a score for probability forecasts; lower is better, 0.693 is a coin-flip guess"],
               ["Standard error", "the size of a typical random miss"]]


def c_sim(s, D):
    sp = s["sport"]
    P = [f"Nobody can know how the season ends, but BFS can play it out many times. For every {game(sp)} left, a computer draws a winner at random using BFS's win chance for that "
         f"{game(sp)} (a 70% favorite wins in about 70% of the draws). Doing the whole rest of the season 10,000 times gives 10,000 possible final standings. This is called a "
         "Monte Carlo simulation, after the casino.",
         "From those seasons come the numbers in this story: the middle final total (half of the seasons better, half worse), the 80% range (where the middle 8 of every 10 seasons "
         "landed) and how often each team finished first. A 30% chance to finish first means the team did it in about 3,000 of the 10,000 seasons.",
         "In every simulated season each team is also made a little better or worse than its rating, because no rating is exactly right. What it can't see is a specific injury or trade, so treat the ranges as "
         "'if nothing changes'."]
    return P, [["Simulation", "playing out the remaining games thousands of times with the win chances"], ["80% range", "where the middle 80% of simulated seasons ended"],
               ["Middle projection", "the median: half the simulations finished above it, half below"]]


def c_quad(s, D):
    sp = s["sport"]; u = unit(sp)
    P = [f"BFS measures the two sides of every team. Offense: how many more {u} than an average team it scores, after adjusting for the defenses it faced. Defense: how many "
         f"fewer {u} than average it allows, after adjusting for the offenses it faced. Plus is good on both.",
         "The two parts are measured separately, so the chart can show how a team wins, not just whether it does. A team built on defense and a team built on offense can be equally "
         "good overall: what counts is the distance up and to the right from the middle of the chart.",
         "Why it matters: a team's style shapes its matchups. A great offense against a great defense is the classic playoff question, and BFS's game previews use these same numbers."]
    return P, [["Offense rating", f"{u} scored per {game(sp)} vs an average team, adjusted for opponents"], ["Defense rating", f"{u} kept off the board per {game(sp)} vs average (+ is good)"]]


def c_turn(s, D):
    P = ["Teams change during a season: a trade, a new coach, a star coming back. BFS looks for the date that best splits a team's season into 'before' and 'after', the one where "
         "the average margin changes the most. That is the turning point in this story.",
         "Because BFS tries every possible date, it will always find the best-looking split even in pure noise, so the bar for calling a change real is set high: the gap must be "
         "several standard errors (several times the size of a typical random wobble).",
         "BFS Power reacts to a change, but gradually: it weighs recent games more yet still remembers the early ones. That is why a team that has truly turned a corner can still "
         "rank below where its recent play would put it."]
    return P, [["Turning point", "the date that best splits a season into two different stretches"], ["Standard error", "the size of a typical random wobble"]]


def c_sched(s, D):
    P = ["Strength of schedule is not only about what has happened. The games left matter for playoff races, and they are not equal: one team might face the league's best five "
         "times while another plays the bottom teams.",
         "BFS measures the schedule ahead in wins. For every game left it computes the team's win chance against the real opponent (and where the game is played), adds them up, and "
         "compares that with the same team playing the same number of games against an average opponent at a neutral site. The difference is how many wins the schedule itself "
         "is worth, good or bad.",
         "A swing of one or two wins can decide a playoff spot, so this is worth checking when two teams are close in the standings."]
    return P, [["Strength of schedule", "how hard a team's opponents are"], ["Wins from the schedule", "expected wins against the real opponents minus against average ones"]]


def c_market(s, D):
    P = ["A point spread can be turned into a win chance: across many past seasons, a team favored by 7 won a certain share of its games, a team favored by 3 a smaller share, and so on. "
         "BFS uses that history to read each betting line as a percentage, which puts it on the same scale as BFS Power's chance.",
         "Betting lines are very hard to beat: they move with injury news, weather and lineup changes, and BFS's own tests found the line more accurate than results-based ratings "
         "in the NFL. So when the two disagree, the useful question is 'what does the line know?', not 'which side should I bet?'.",
         "Nothing here is betting advice. Sports betting is for adults 21+ where legal; if gambling is a problem, call or text 1-800-MY-RESET."]
    return P, [["Implied probability", "the win chance a betting line stands for"], ["Point spread", "how many points the favorite is expected to win by"]]


def c_conf(s, D):
    P = ["Conference strength is hard to measure because conference teams mostly play each other: if every Big Ten team only played Big Ten teams, there would be no way to compare "
         "them with the SEC. The link comes from the non-conference games early in the season and the bowl and tournament games. BFS Power uses every one of those games, so all "
         "teams end up on one scale.",
         "The average tells you how good a typical team is. The range tells you about the top and the bottom: two great teams and a weak middle can average the same as a conference "
         "of solid teams. Both shapes matter in a playoff argument."]
    return P, [["Conference average", "the mean BFS Power of a conference's teams"], ["Non-conference games", "the games that connect conferences on one scale"]]


def c_corr(s, D):
    sp = s["sport"]
    P = ["A correlation measures how closely two things move together across teams, on a scale from −1 to +1. +1: the better a team is at it, the bigger its margin, every time. "
         "0: no link at all. −1: the better at it, the worse the margin. Squaring it gives the share of the team-to-team differences the factor lines up with: r = 0.7 squares to "
         "0.49, about half.",
         "The 'worth' numbers in the story come from a regression line: how many points of margin go with each one-point change in the factor, across the league.",
         "Correlation is not cause. A factor can track winning because good teams are good at many things at once. But when the same factors top the list season after season, "
         "they are a solid guide to what wins."]
    if sp in ("nba", "wnba", "ncaam"):
        P.append("In basketball the classic version is Dean Oliver's four factors: shooting, turnovers, offensive rebounding and free throws, which he weighted roughly 40, 25, 20 and 15%.")
    return P, [["Correlation (r)", "how closely two numbers move together, from −1 to +1"], ["r²", "the share of differences the factor lines up with"]]


def c_poll(s, D):
    P = ["The AP poll is a weekly vote of sportswriters and broadcasters. Voters see records, big wins and the eye test, and they tend to move teams only after losses. BFS Power is a "
         "formula: it only knows scores, opponents and where games were played, and it moves a little after every game, wins included.",
         "Rank correlation measures how much two rankings agree, from −1 (opposite order) to +1 (the same order). Values near +1 mean the formula and the voters mostly agree on who "
         "is good; the interesting teams are the ones far from the diagonal.",
         "Who is right? Both have blind spots. Voters can overrate unbeaten teams with easy schedules; a formula cannot see injuries or a quarterback change until the scores show it."]
    return P, [["AP poll", "a weekly vote of media members"], ["Rank correlation", "how closely two rankings agree, from −1 to +1"]]


def c_player(s, D):
    pct_ = any((b.get("chart") or {}).get("type") == "pctl" for b in s.get("blocks") or [])
    P = ["Fantasy points (ESPN's default scoring) turn a stat line into one number. A player's recent average and season average often disagree; the question is which to trust.",
         "BFS tested that on past seasons: it predicted each player's rest of season from the season average, the last 15 days and ESPN's projection, and found the mix that "
         "predicted best. Recent form deserved only a small weight; most hot and cold streaks fade, because a short stretch has a lot of luck in it (a few hot shooting nights, "
         "a soft schedule, extra minutes while a teammate sat).",
         "The percentile chart is for category leagues, where each stat is its own contest: a player at the 90th percentile in blocks helps you win blocks even with average points." if pct_ else ""]
    return P, [["Fantasy points per game", "the average of a player's fantasy scores"]] + ([["Percentile", "the share of comparable players he beats in a stat"]] if pct_ else []) + [
               ["Projection", "BFS's best guess for the rest of the season, per game"]]


def c_mma(s, D):
    P = ["BFS rates every UFC fighter with an Elo rating, a system first built for chess: every fighter starts at 1500, a win takes points from the loser, and an upset moves more points "
         "than an expected result. The gap between two ratings becomes a win chance before the fight.",
         "A pick is right when the fighter BFS gave more than 50% wins. In a sport where one punch can end a fight, even a very good system misses often; the honest test is whether "
         "its 70% favorites win about 70% of the time."]
    return P, [["Elo rating", "a number that rises with wins and falls with losses, more for surprises"], ["Upset", "the fighter BFS rated under 50% winning"]]


def c_belts(s, D):
    P = ["Men's and women's boxing has four major sanctioning bodies: the WBA, WBC, IBF and WBO. Each crowns its own champion in each weight class, so a division can have up to four "
         "different 'world champions' at once.",
         "A fighter who holds all four belts in a division is undisputed. Holding two or three is called unified. The Ring magazine also names its own champion, usually the winner "
         "of a fight between its top-ranked contenders or the fighter who beats the reigning Ring champion."]
    return P, [["Undisputed", "holding all four major belts in a division"], ["Unified", "holding two or three of them"]]


def c_soc_sim(s, D):
    P = ["Nobody knows how a season ends, but BFS can play it out many times. For every match left, a computer draws a result at random from BFS's three chances for that "
         "match: if the home side is 50% to win, 25% to draw and 25% to lose, it wins in half the simulated versions, draws in a quarter and loses in a quarter. "
         "Points are added up (3 for a win, 1 for a draw) and the season is played out 10,000 times. This is called a Monte Carlo simulation.",
         "The percentages in the story are shares of those 10,000 seasons: a 30% title chance means the team finished top in about 3,000 of them. Projected points are the average "
         "final total across all of them.",
         "What it cannot see: every team stays as good as BFS rates it today, so injuries, transfers and new managers are not in it until they show up in results."]
    return P, [["Simulation", "playing out the rest of the season thousands of times with BFS's chances"], ["Projected points", "the average final points across the simulations"]]


def c_soc_power(s, D):
    P = ["Soccer ratings work in goals: BFS rates each team by how many goals better or worse than an average team in its league it is, adjusted for opponents and home field, with "
         "recent matches counting more.",
         "Soccer has three results, so BFS turns two teams' ratings into three chances (home win, draw, away win) with a formula fitted on past seasons. Because goals are rare, "
         "one deflection or one save can decide a match, so luck plays a bigger part than in basketball and even clear favorites drop points often." + draws(D),
         "Points in the table are 3 for a win and 1 for a draw. That is why the race projections are given in points, not wins."]
    return P, [["Goal rating", "goals better or worse than an average team per match"], ["Three-way chance", "home win, draw and away win, adding to 100%"]]


CONCEPT = {"power": c_power, "home": c_home, "luck": c_luck, "upset": c_upset, "preview": c_preview, "streak": c_streak, "skid": c_streak, "calib": c_calib,
           "sim": c_sim, "quad": c_quad, "turn": c_turn, "sched": c_sched, "market": c_market, "conf": c_conf, "corr": c_corr, "poll": c_poll, "player": c_player,
           "recap": c_mma, "belts": c_belts, "race": c_sim}


# the title of the folded box at the end of a story, by kind
IDEA = {"power": "How BFS Power works", "home": "How to tell a real home edge from noise", "luck": "Why margin beats record", "upset": "What a win chance means",
        "preview": "How BFS gets its chance", "streak": "How to judge a streak", "skid": "How to judge a skid", "calib": "How to grade a forecast", "sim": "How the simulation works",
        "race": "How the simulation works", "quad": "How BFS splits offense and defense", "turn": "How BFS finds a turning point", "sched": "How BFS measures a schedule",
        "market": "How to read a betting line as a percentage", "conf": "How conferences get compared", "corr": "What a correlation tells you", "poll": "The poll and the formula",
        "player": "How much to trust a hot or cold stretch", "recap": "How BFS rates fighters", "belts": "How boxing's belts work"}


# ------------------------------------------------------------------------------------------------ what the charts say


def tname(D, x):
    T = (D or {}).get("teams") or {}
    m = T.get(str(x.get("id"))) if isinstance(x, dict) else None
    return (m or {}).get("s") or (m or {}).get("n") or (x.get("label") if isinstance(x, dict) else str(x))


def the_(sp):
    return "" if sp in SOC or sp in ("ncaam", "ncaaf") else "the "


def poss(n):
    return n + "'" if str(n).endswith("s") else n + "'s"


def vb(sp, one, many):
    """college teams are singular in American English (Duke has), pro nicknames and soccer sides plural (the Lakers have, Arsenal have)"""
    return one if sp in ("ncaam", "ncaaf") else many


def cap(t):
    return t[:1].upper() + t[1:]


def names(L):
    L = list(L)
    return L[0] if len(L) == 1 else " and ".join(L) if len(L) == 2 else ", ".join(L[:-1]) + " and " + L[-1]


def talk_scatter(c, s, D):
    P = [dict(p) for p in c.get("pts") or c.get("rows") or []]
    if len(P) < 4: return []
    sp = s["sport"]; t = the_(sp)
    for p in P: p["nm"] = tname(D, p)
    if s["kind"] == "luck" and c.get("fit"):
        a, b = c["fit"]
        for p in P:
            p["res"] = p["y"] - min(1, max(0, a + b * p["x"]));      # nobody can be expected to win less than none or more than all
            p["w"] = p.get("w")      # (an older piece without it speaks in winning percentage: its games are not today's)
        P.sort(key=lambda p: p["res"]); lo, hi = P[0], P[-1]
        far = [p for p in P if p.get("w") is not None and abs(p["w"]) >= 2]
        def off(p): return f"{plain(abs(p['w']))} wins" if p.get("w") is not None else f"{plain(100 * abs(p['res']), 0)} points of winning percentage"
        return [f"Most teams sit close to the line. {cap(t)}{hi['nm']} {vb(sp, 'is', 'are')} the furthest above it: they win {pc(hi['y'])} of the time on a {sg(hi['x'])} margin, about {off(hi)} more than that margin usually buys. "
                f"{cap(t)}{lo['nm']} {vb(sp, 'is', 'are')} the furthest below, about {off(lo)} short of what they've earned."
                + (f" In all, {len(far)} of {len(P)} teams are at least two wins from where their margin puts them." if far else "")]
    if s["kind"] == "quad":
        both = [p for p in P if p["x"] > 0 and p["y"] > 0]; o_ = [p for p in P if p["x"] > 0 >= p["y"]]; d_ = [p for p in P if p["y"] > 0 >= p["x"]]
        good = [p for p in P if p["x"] + p["y"] > 0] or P
        bal = max(P, key=lambda p: min(p["x"], p["y"])); lop = max(good, key=lambda p: abs(p["x"] - p["y"])); w = "offense" if lop["x"] > lop["y"] else "defense"
        return [(f"All {len(P)} of these teams, the best in BFS Power, are above average at both ends. " if len(both) == len(P) else f"{len(both)} of {'the top ' if sp in ('ncaaf', 'ncaam') else ''}{len(P)} teams are above average at both ends." + (" " + " and ".join(x for x in (f"{len(o_)} {'gets' if len(o_) == 1 else 'get'} by mostly on offense" if o_ else "", f"{len(d_)} mostly on defense" if d_ else "") if x) + "." if o_ or d_ else "") + " ") +
                f"{cap(t)}{bal['nm']} {vb(sp, 'has', 'have')} the fewest holes ({sg(bal['x'])} on offense, {sg(bal['y'])} on defense). {cap(t)}{lop['nm']} {vb(sp, 'is', 'are')} the most one-sided of the good teams: "
                f"{sg(lop[('x' if w == 'offense' else 'y')])} on {w}, {sg(lop[('y' if w == 'offense' else 'x')])} on the other end."]
    if s["kind"] == "poll":
        over = max(P, key=lambda p: p["y"] - p["x"]); under = max(P, key=lambda p: p["x"] - p["y"])
        out = f"The widest split is over {over['nm']}: No. {over['x']} with the voters, No. {over['y']} in BFS Power." if over["y"] - over["x"] >= under["x"] - under["y"] else \
              f"The widest split is over {under['nm']}: No. {under['x']} with the voters, No. {under['y']} in BFS Power."
        close = sum(abs(p["x"] - p["y"]) <= 3 for p in P)
        return [out + f" On {close} of the {len(P)} ranked teams, the two are within three spots of each other."]
    return []


def talk_dumbbell(c, s, D):
    R = [r for r in c.get("rows") or [] if r.get("a") is not None and r.get("b") is not None]
    if not R: return []
    sp = s["sport"]; u = unit(sp); t = the_(sp)
    if s["kind"] == "home":
        gaps = [(r["k"], r["b"] - r["a"]) for r in R]
        road = [k for k, g in gaps if g < 0]; big = max(gaps, key=lambda x: x[1])
        h = ((D or {}).get("model") or {}).get("hfa")
        return [(f"For an average team the home-road gap should be about {plain(2 * h)} {u}: the edge helps once at home and hurts once on the road. " if h else "")
                + f"{cap(t)}{big[0]} {vb(sp, 'is', 'are')} at {plain(big[1])}, the widest here."
                + (f" {cap(t)}{names(road[:3])} {'has' if len(road) == 1 and not t else 'have'} actually been better on the road, which no building explains; that's schedule and chance." if road else "")]
    if s["kind"] == "market":
        r = max(R, key=lambda r: abs(r["b"] - r["a"]))
        return [f"The biggest disagreement is {r['k']}: BFS has the home side at {plain(r['a'])}%, the line at {plain(r['b'])}%. When a gap is that wide it's usually the line that knows something, "
                "like an injury or a lineup change that BFS's scores-only rating can't see yet."]
    def rel(r):
        sd = abs(r["lg"]) * .1 if r.get("lg") else 1
        return (r["b"] - r["a"]) * (-1 if r.get("good") == "low" else 1) / (sd or 1)
    up = max(R, key=rel); dn = min(R, key=rel); un = c.get("unit") or ""
    f = lambda r: f"{PLAIN.get(r['k'], r['k'])} ({plain(r['a'])}{un} to {plain(r['b'])}{un})"
    parts = []
    if rel(dn) < -.35: parts.append(f"The biggest slip is {f(dn)}")
    if rel(up) > .35: parts.append(f"{'the biggest gain' if parts else 'The biggest gain is'} {f(up)}")
    if not parts: return ["Nothing on this chart moved much. The way they played barely changed, even though the results did."]
    return ["; ".join(parts) + ". " + ("The other rows are close to where they were." if sum(abs(rel(r)) > .35 for r in R) <= 2 else "Most of the rows moved, so this wasn't just one thing.")]


def talk_bars(c, s, D):
    B = c.get("bars") or []
    if not B: return []
    if s["kind"] in ("race", "sim"):
        B = sorted(B, key=lambda b: -b["v"]); live = [b for b in B if b["v"] >= 5]
        return [f"Only {len(live)} team{'s have' if len(live) != 1 else ' has'} better than a 1-in-20 chance." if len(live) < len(B) else (f"All {len(B)} of them are real contenders: nobody listed is under 1 in 20." if len(B) > 2 else "")]
    if "won by" not in str(c.get("y") or "") or c.get("of"): return []     # ranked bars speak for themselves; the story's own text covers them
    m = lambda L: sum(b["v"] for b in L) / len(L) if L else None
    hi = [b for b in B if b.get("hi")]
    if not hi or len(hi) == len(B): return []
    best = max(B, key=lambda b: b["v"]); worst = min(B, key=lambda b: b["v"])
    x = (worst if m(hi) < 0 else best)
    note = f"{'The low point' if m(hi) < 0 else 'The high point'} of the season, {x['x']} ({x.get('tip', '')}), {'came during this run' if x.get('hi') else 'came before this run'}." if x.get("tip") else ""
    return [note] if note else []


def talk_line(c, s, D):
    S = [x for x in c.get("series") or [] if len(x.get("pts") or []) > 1]
    if len(S) < 2 or c.get("plain") or "Power" not in (c.get("title") or ""): return []       # running totals and other lines: the story covers them
    ch = [(x["name"], x["pts"][-1][1] - x["pts"][0][1]) for x in S]; u = unit(s["sport"]); t = the_(s["sport"])
    up = max(ch, key=lambda x: x[1]); dn = min(ch, key=lambda x: x[1])
    lead = sorted(S, key=lambda x: -x["pts"][0][1])[0]["name"]; now = sorted(S, key=lambda x: -x["pts"][-1][1])[0]["name"]
    out = f"{cap(t)}{up[0]} {vb(s['sport'], 'has', 'have')} climbed the most of this group since the chart starts, {sg(up[1])} {u}." if up[1] > 0 else ""
    if dn[1] < -.05 * (10 if u == "points" else 1): out += f" {cap(t)}{dn[0]} {vb(s['sport'], 'has', 'have')} lost the most ground ({sg(dn[1])})."
    if lead != now: out += f" {cap(t)}{lead} started on top; {t}{now} {vb(s['sport'], 'is', 'are')} there now."
    return [out.strip()] if out else []


def talk_calib(c, s, D):
    R = [r for r in c.get("rows") or [] if r.get("n")]
    if not R: return []
    n = sum(r["n"] for r in R); off = sum(r["n"] * (r["y"] - r["p"]) for r in R) / n; worst = max((r for r in R if r["n"] >= 20), key=lambda r: abs(r["y"] - r["p"]), default=None)
    return [f"Across {n:,} games, BFS's favorites won {'more' if off > 0 else 'less'} often than it said, by {plain(abs(100 * off))} percentage points on average. "
            + ("That's about as close as a forecast gets." if abs(off) < .02 else "That's a lean worth watching.")
            + (f" The biggest miss with a real sample is the {pc(worst['p'])} group: {worst['n']} games, and favorites won {pc(worst['y'])} of them." if worst else "")]


# what the box score's short names mean
PLAIN = {"TOV%": "turnover rate", "ORB%": "offensive rebound rate", "FT/FGA": "free throws per shot", "eFG%": "effective field-goal percentage", "Shot share %": "share of the shots", "Shooting %": "shooting percentage", "Save %": "save percentage"}
CONF = {"Southeastern": "the SEC", "Atlantic Coast": "the ACC", "Mid-American": "the MAC", "American Athletic": "the American", "Conference USA": "Conference USA"}
def conf_(k): return CONF.get(k) or f"the {k}"


def talk_range(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    t = the_(s["sport"])
    if s["kind"] in ("sim", "race"):
        a = R[0]; over = [r["k"] for r in R[1:] if r["hi"] >= a["mid"]]
        return [f"{'The bars overlap a lot. ' if len(over) >= max(3, len(R) // 3) else ''}{cap(t)}{a['k']} are projected for {plain(a['mid'], 0)}, and {len(over)} other team{'s' if len(over) != 1 else ''} could reach that number inside their own 80% range"
                + (f" ({names([t + k for k in over[:4]])}{' among them' if len(over) > 4 else ''})." if over else ".")] if over else [f"No other team's 80% range reaches {t}{poss(a['k'])} middle projection of {plain(a['mid'], 0)}."]
    if s["kind"] == "conf":
        best = max(R, key=lambda r: r["mid"]); deep = min(R, key=lambda r: r["hi"] - r["lo"]); wide = max(R, key=lambda r: r["hi"] - r["lo"])
        return [f"{cap(conf_(best['k']))} has the best average ({sg(best['mid'])}). {cap(conf_(deep['k']))} is the most even from top to bottom, and {conf_(wide['k'])} has the biggest gap between its best team and its worst."]
    return []


def talk_cbar(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    if s["kind"] == "corr":
        top = max(R, key=lambda r: abs(r["v"])); low = min(R, key=lambda r: abs(r["v"]))
        return [f"{top['k']} lines up with winning more than anything else here (r = {plain(top['v'], 2)}). " + (f"{low['k']} barely lines up with it at all (r = {plain(low['v'], 2)})." if abs(low['v']) < .2 else f"The weakest link of the group is {low['k']} (r = {plain(low['v'], 2)}), and even that isn't nothing.")]
    if s["kind"] == "sched":
        e = max(R, key=lambda r: r["v"]); h = min(R, key=lambda r: r["v"]); t = the_(s["sport"])
        return [f"The difference between the softest schedule left ({t}{e['k']}, {sg(e['v'])} wins) and the hardest ({t}{h['k']}, {sg(h['v'])}) is {plain(e['v'] - h['v'])} wins."
                + (" That can decide a playoff spot between two teams that are equally good." if e["v"] - h["v"] >= 1.5 else "")]
    return []


def talk_odds(c, s, D):
    R = c.get("rows") or []
    if len(R) == 3 and s["kind"] not in ("upset", "recap"): return [f"No result is likelier than a draw, at {pc(R[1]['v'])}."] if R[1]["v"] >= max(R[0]["v"], R[2]["v"]) else []
    return []


def talk_versus(c, s, D):
    if s.get("own"): return []              # the preview compares them in its own words
    R = [r for r in c.get("rows") or [] if r["k"] not in ("BFS Power", "Schedule faced")]
    if not R: return []
    L, Rt = c.get("left", "left"), c.get("right", "right"); big = max(R, key=lambda r: abs(r["a"] - r["b"])); t = the_(s["sport"])
    return [f"The widest gap between them is on {big['k'].lower()}, where {t}{L if big['a'] > big['b'] else Rt} {vb(s['sport'], 'is', 'are')} {plain(abs(big['a'] - big['b']), 1 if unit(s['sport']) == 'points' else 2)} {unit(s['sport'])} better."]


def talk_fight(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    if s["kind"] == "preview":
        close = [r for r in R if abs(r["v"] - .5) < .1]
        return [f"{len(close)} of the {len(R)} bouts are between 40% and 60%, close enough to call toss-ups."] if close else ["None of these bouts is a toss-up by BFS's numbers."]
    ups = [r for r in R if r["v"] < .5]
    return [f"The surest winner by BFS's numbers was {max(R, key=lambda r: r['v'])['k'].replace(' def. ', ' over ')}, at {pc(max(r['v'] for r in R))}." + (f" The longest shot to come in was {min(ups, key=lambda r: r['v'])['k'].replace(' def. ', ' over ')}, at {pc(min(r['v'] for r in ups))}." if len(ups) > 3 else "")]


TALK = {"scatter": talk_scatter, "dumbbell": talk_dumbbell, "bars": talk_bars, "line": talk_line, "calib": talk_calib, "range": talk_range, "cbar": talk_cbar,
        "odds": talk_odds, "versus": talk_versus, "fight": talk_fight}


def enrich(s, D=None, charts_only=False):
    """add the notes to one story (in place) and return it: a line or two on what each chart shows, the folded reading guide
    under every chart and table, and one folded box at the end that teaches the idea. charts_only: just the reading guides
    (for stories that write their own analysis and teach their own concept). Safe to run again: its own blocks ("x") are redone"""
    out = []; ko = charts_only or s.get("own")
    for b in [b for b in s.get("blocks") or [] if not b.get("x")]:
        out.append(b)
        try:
            if "chart" in b:
                ty = b["chart"].get("type")
                for p in (TALK[ty](b["chart"], s, D) if ty in TALK and not ko else []):
                    if p: out.append({"p": p, "x": 1})
                p = HOW.get(ty, lambda *a: [])(b["chart"], s, D)
                if p: out.append({"learn": {"t": "How to read this chart", "p": p, "fold": True}, "x": 1})
            elif "table" in b:
                p = how_table(b["table"], s, D)
                if p: out.append({"learn": {"t": "How to read this table", "p": p, "fold": True}, "x": 1})
        except Exception: pass
    sp, kind = s.get("sport"), s.get("kind")
    fn = None if charts_only else CONCEPT.get(kind)
    if fn and sp in SOC: fn = {"power": c_soc_power, "race": c_soc_sim, "sim": c_soc_sim}.get(kind, fn)
    if fn and sp == "mma": fn = c_mma
    if fn:
        try:
            P, T = fn(s, D)
            out.append({"learn": {"t": IDEA.get("recap" if sp == "mma" else kind, "The idea behind it"), "fold": True,
                                  "p": [p for p in P if p] + ["**" + k + ":** " + v + "." for k, v in T or []]}, "x": 1})
        except Exception: pass
    s["blocks"] = out; s.pop("voice", None)
    return s
