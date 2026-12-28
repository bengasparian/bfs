"""Writes sports/records.json for Record Watch: the all-time records (typed in below and checked against the league record books), the best
seasons in BFS's own files, how leaders finished the rest of their season (sports/chase.py), and a check of the chances it gives.
    BFS_CACHE=<season files> python research/records.py"""
import os, sys, json
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import awards_fit as A
from sports import races as R, chase as Q

ALL = {"nfl": {"cy": (1964, "Calvin Johnson", 2012, 16), "rec": (149, "Michael Thomas", 2019, 16), "ctd": (23, "Randy Moss", 2007, 16), "ry": (2105, "Eric Dickerson", 1984, 16), "rtd": (28, "LaDainian Tomlinson", 2006, 16), "scr": (2509, "Chris Johnson", 2009, 16),
               "py": (5477, "Peyton Manning", 2013, 16), "ptd": (55, "Peyton Manning", 2013, 16), "sk": (23, "Myles Garrett", 2025, 17)},
       "nba": {"pts": (50.4, "Wilt Chamberlain", 1962, 80), "reb": (27.2, "Wilt Chamberlain", 1961, 79), "ast": (14.5, "John Stockton", 1990, 82), "blk": (5.56, "Mark Eaton", 1985, 82), "stl": (3.67, "Alvin Robertson", 1986, 82)},
       "nhl": {"pts": (215, "Wayne Gretzky", 1986, 80), "g": (92, "Wayne Gretzky", 1982, 80), "a": (163, "Wayne Gretzky", 1986, 80), "dpts": (139, "Bobby Orr", 1971, 78)},
       "mlb": {"hr": (73, "Barry Bonds", 2001, 162), "rbi": (191, "Hack Wilson", 1930, 154), "pk": (383, "Nolan Ryan", 1973, 162)}}
Y1 = {"nfl": 2025, "nba": 2026, "wnba": 2026, "nhl": 2026, "mlb": 2026}
N = json.load(open(os.path.join(A.C, "mlb_names.json"))); N = {str(k): (v if isinstance(v, str) else v[0] if isinstance(v, list) else v.get("n")) for k, v in N.items()}
# numbers BFS can't compute itself, with who counted them and when it was checked
NOTES = [{"sp": "nfl", "y": 2026, "n": "Jaxon Smith-Njigba", "s": "cy", "t": "Then there are the routes. Pro Football Focus, which charts every play, counted 770 routes for Johnson in 2012, good for 2.55 yards each. In mid-December it had Smith-Njigba on pace for about 511, some 260 fewer, at 3.96 yards each."}]
out = {}
for sp in Q.STAT:
    T = A.tables(sp); F = {k[0]: t for k, t in T.items() if k[1] == 1.0 and t is not None and k[0] <= Y1[sp]}; out[sp] = {}
    if sp == "nfl": F = {**{y: R.nfl("nfl", y) for y in range(1999, 2026)}}
    for s in Q.STAT[sp]:
        c = Q.col(sp, s); avg = Q.STAT[sp][s][3]; rows = []; X = []
        for y, t in F.items():
            if t.tg.max() < .6 * Q.GAMES[sp]: continue
            for i, r in Q.eligible(sp, s, t).nlargest(12, c).iterrows(): rows.append((round(float(r[c]), 2 if avg else 1), N.get(str(i), "") if sp == "mlb" else r.n, int(y), int(r.tg)))
        rows.sort(reverse=True)
        for (y, f, *_), t in T.items():      # past leaders at the half and three-quarter mark: how did they finish?
            if f in (.5, .75) and t is not None and y in F and t.tg.max() > 4:
                for i, r in Q.eligible(sp, s, t).nlargest(5, c).iterrows():
                    if i in F[y].index and (e := F[y].loc[i]).tg > r.tg:
                        if avg: p = max(1, e.gp - r.gp); X.append(((e[c] * e.gp - r[c] * r.gp) / p / r[c], p, r, e, y)) if e.gp > r.gp + 3 else None
                        else: p = e.tg - r.tg; X.append(((e[c] - r[c]) / p / max(.1, r[c] / r.tg), p, r, e, y))
        q = np.array([x[0] for x in X]); n = np.array([x[1] for x in X]); k = float(np.average(q, weights=n)); cc = float(np.sqrt(np.mean((q - k) ** 2 * n)))
        ch = []; full = lambda e: e.tg                      # chance of passing his own pace, 97% and 103% of it, against what happened
        Q.REF.setdefault(sp, {})[s] = {"fit": [k, cc]}
        for _, _, r, e, y in X:
            pc = Q.project(sp, s, r[c], r.get("gp", r.tg), r.tg, e.tg)[0]
            for m in (.9, .97, 1.03, 1.1): ch.append((Q.chance(pc * m, sp, s, r[c], r.get("gp", r.tg), r.tg, e.tg), float(e[c] > pc * m)))
        ch = np.array(ch); b = [(round(ch[z, 0].mean(), 2), round(ch[z, 1].mean(), 2), int(z.sum())) for lo, hi in ((0, .15), (.15, .4), (.4, .7), (.7, 1.01)) if (z := (ch[:, 0] >= lo) & (ch[:, 0] < hi)).sum() > 9]
        rec = ALL.get(sp, {}).get(s); out[sp][s] = {"fit": [round(k, 3), round(cc, 3)], "since": int(min(F)), "best": rows[:12], **({"rec": rec} if rec else {})}
        print(sp, s, "k", round(k, 2), "c", round(cc, 2), "best", rows[:3], "| record", rec, "| said/was", b)
# week by week of the NFL's record holders since 1999, to race a player against them
wk = {}
for s, (v, n, y, g) in ALL["nfl"].items():
    if y < 1999: continue
    d = R.nfl_games(y); cl = {"cy": ["receiving_yards"], "rec": ["receptions"], "ctd": ["receiving_tds"], "rtd": ["rushing_tds"], "scr": ["receiving_yards", "rushing_yards"], "py": ["passing_yards"], "ptd": ["passing_tds"], "sk": ["def_sacks"]}[s]
    d = d[(d.season_type == "REG") & (d.player_display_name == n)]; d = d[d.player_id == d.groupby("player_id")[cl].sum().sum(axis=1).idxmax()].sort_values("week")      # two players can share a name
    g = [round(float(sum(r[c] or 0 for c in cl)), 1) for _, r in d.iterrows()]; x = {"g": g}
    if s in ("cy", "rec", "ctd"): t = R.nfl_games(y); t = t[(t.season_type == "REG") & (t.team == d.team.iloc[-1])]; x |= {"tgt": int(d.targets.sum()), "att": int(t.attempts.sum()), "rec": int(d.receptions.sum()), "yds": int(d.receiving_yards.sum())}
    out["nfl"][s]["wk"] = x; print(s, n, sum(g), x)
# the hockey files shorten first names; the site's own player list has them in full
FULL = {R.ikey(p["n"]): p["n"] for p in json.load(open(os.path.join(os.path.dirname(Q.HERE), "data", "nhl_fantasy.json")))["players"]} | {R.ikey(n): n for n in ("Alex Ovechkin", "Joe Pavelski", "Patrice Bergeron", "Ryan Getzlaf", "Daniel Sedin", "Henrik Sedin", "Shea Weber", "P.K. Subban", "Evgeni Malkin", "Claude Giroux", "Martin St. Louis", "Jason Spezza", "Dustin Byfuglien", "Mark Giordano", "John Carlson", "Tyson Barrie", "Keith Yandle", "Mike Green", "Brian Campbell", "Dan Boyle", "Lubomir Visnovsky", "Corey Perry", "Phil Kessel", "Joe Thornton", "Nicklas Backstrom", "Johnny Gaudreau", "Ilya Kovalchuk", "Marian Gaborik")}
for s in out["nhl"].values(): s["best"] = [[v, FULL.get(R.ikey(n), n), y, g] for v, n, y, g in s["best"]]
print("short names left:", sorted({b[1] for s in out["nhl"].values() for b in s["best"] if b[1][1:2] == "."}))
out["notes"] = NOTES; json.dump(out, open(Q.F_, "w"), separators=(",", ":"))
