"""Best Season: who is having the greatest season, whatever the voters do (one list per sport in data/leaders.json, by awards_live.py).

A season is measured only against players at the same position, on a full-season pace, two ways at once:
- history: how far his numbers stand above an ordinary top-ten season at his position in every year on file
- his own year: how far they stand above this season's other top-ten players there (leagues change; dominating your own year counts too)
Both are in standard deviations of top-ten seasons, so a receiver, a quarterback and a running back can be put in one list. Team record is
left out on purpose: that is what separates this list from the MVP race. The history (sports/best_season.json) is written by
research/best_season.py; seasons finished since then join by themselves.
"""
import os, json
import numpy as np, pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__)); TOP = {"TE": 5, "WR": 15, "D": 6, "G": 6}       # how many count as the best at a position: fewer where fewer play it
F_ = os.path.join(HERE, "best_season.json"); REF = json.load(open(F_)) if os.path.exists(F_) else {}
# per sport: position group -> (name, positions, {stat: weight}); "/" marks a stat that is already per game or a rate
SPEC = {
    "nfl": {"QB": ("quarterback", ["QB"], {"epa": .55, "td": .25, "yds": .1, "rate/": .1}), "WR": ("wide receiver", ["WR"], {"cy": .45, "epa": .3, "ctd": .15, "rec": .1}),
            "TE": ("tight end", ["TE"], {"cy": .45, "epa": .3, "ctd": .15, "rec": .1}), "RB": ("running back", ["RB", "HB", "FB"], {"scr": .55, "td": .25, "epa": .2})},
    "nba": {"P": ("player", None, {"gs/": .5, "pts/": .25, "pm/": .25})}, "wnba": {"P": ("player", None, {"gs/": .5, "pts/": .25, "pm/": .25})}, "ncaam": {"P": ("player", None, {"gs/": .5, "pts/": .25, "pm/": .25})},
    "nhl": {"F": ("forward", ["C", "L", "R", "LW", "RW", "F", "W"], {"pts": .65, "g": .25, "pm": .1}), "D": ("defenseman", ["D"], {"pts": .7, "g": .1, "pm": .2}), "G": ("goalie", ["G"], {"gsaa": .8, "w": .2})},
    "mlb": {"B": ("hitter", "bat", {"war": .7, "hr": .15, "bat": .15}), "P": ("pitcher", "pit", {"war": .8, "pk": .2})},
    "ncaaf": {"QB": ("quarterback", ["QB"], {"yds": .4, "td": .6}), "RB": ("running back", ["RB", "TB", "FB", "HB"], {"scr": .6, "td": .4}), "WR": ("receiver", ["WR", "TE"], {"cy": .7, "ctd": .3})}}


def pace(sp, g, t, full):
    """the group's regulars this season, every counting stat at a full schedule's pace"""
    ps = SPEC[sp][g][1]
    if ps == "bat": c = t[t.pa >= 2.4 * t.tg]
    elif ps == "pit": c = t[(t.ip >= .5 * t.tg) & (t.pa < 2.4 * t.tg)]
    else:
        c = t if ps is None else t[t.pos.isin(ps)]; c = c[c.gp >= (.35 if g == "G" else .6) * c.tg]
    if sp == "ncaam" and "srs" in c: c = c[c.srs >= 8]
    if sp == "ncaaf" and "power" in c: c = c[c.power > 0]                       # numbers against weak schedules don't compare
    return c, pd.DataFrame({s: c[s[:-1]].astype(float) if s[-1] == "/" else c[s].astype(float) / c.tg.clip(lower=1) * full for s in SPEC[sp][g][2]}, index=c.index)


def base(X, g):
    """mean and spread of the season's best in every stat"""
    n = TOP.get(g, 10); return {s: [float(X[s].nlargest(n).mean()), float(X[s].nlargest(n).std())] for s in X}


def score(X, w, hist, own, part=1.0):
    """half history, half his own year; both over the usual spread between the best. part: how much of a full schedule has been played: a pace
    kept up for fewer games proves less"""
    return min(1.0, part) ** .5 * sum(w[s] * ((X[s] - hist[s][0]) + (X[s] - own[s][0])) / 2 / max(hist[s][1], 1e-9) for s in w)


def rank(sp, t, full, extra=()):
    """[(player id, score, group, his place among all seasons there, how many years are on file, the first one)] for this season's best; extra: finished tables since the file was written"""
    out = []
    for g, (name, _, w) in SPEC[sp].items():
        H = (REF.get(sp) or {}).get(g); n = TOP.get(g, 10)
        if not H: continue
        def grade(x): X = pace(sp, g, x, full)[1]; return score(X, w, H["base"], base(X, g), x.tg.max() / full) if len(X) >= n else pd.Series(dtype=float)
        past = list(H["best"]) + [float(v) for x in extra for v in grade(x)]
        for i, v in grade(t).nlargest(12).items(): out.append((i, float(v), g, 1 + sum(p > v for p in past), H["years"][1] - H["years"][0] + 1 + len(extra), H["years"][0]))
    return sorted(out, key=lambda x: -x[1])
