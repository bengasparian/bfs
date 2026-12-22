"""How much of an early scoring margin normally carries over? For every past season, the slope of each team's margin in games
h+1..2h on its margin in games 1..h, at several half lengths. The regression stories (sports/stories_models.py) set this
season's slope against these. Writes research/results_carry.json; the table in sports/params.json ("carry") is a copy.
  BFS_HIST=<past seasons> BFS_NFL_GAMES=<games.csv> python research/bt_carry.py"""
import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bt_power as BP
H = {"nfl": (6, 7, 8), "ncaaf": (5, 6), "nba": (12, 20, 30, 41), "wnba": (12, 17, 20), "nhl": (13, 20, 30, 41), "ncaam": (9, 12, 15), "mlb": (30, 50, 81)}
out = {}
for sp, hs in H.items():
    g = BP.load(sp); g = g[g.season >= (2002 if sp == "nfl" else 2013)]
    g = g[~((g.season == 2020) & (sp in ("mlb",)))]
    M = {}
    for s, h, a, m in zip(g.season, g.home, g.away, g.margin):
        M.setdefault((s, h), []).append(m); M.setdefault((s, a), []).append(-m)
    out[sp] = {}
    for n in hs:
        sl = []
        for s in sorted(set(g.season)):
            P = [(np.mean(v[:n]), np.mean(v[n:2 * n])) for (ss, t), v in M.items() if ss == s and len(v) >= 2 * n]
            if len(P) >= 10: sl.append(float(np.polyfit(*np.array(P).T, 1)[0]))
        if len(sl) >= 5: out[sp][str(n)] = {"avg": round(float(np.mean(sl)), 3), "lo": round(float(np.percentile(sl, 10)), 2), "hi": round(float(np.percentile(sl, 90)), 2), "seasons": len(sl)}
    print(sp, out[sp], flush=True)
json.dump(out, open(os.path.join(HERE, "results_carry.json"), "w"), indent=1)
p = os.path.join(os.path.dirname(HERE), "sports", "params.json"); J = json.load(open(p)); J["carry"] = out; json.dump(J, open(p, "w"), indent=1)
