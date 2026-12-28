"""Writes sports/best_season.json (what an ordinary top-ten season looks like at each position, and the best past ones) and checks the list:
how often its No. 1 also won a big award.   BFS_CACHE=<season files> python research/best_season.py"""
import os, sys, json
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import awards_fit as A
from sports import races as R, best_season as B
from sports.awards_live import FULL

BIG = {"nfl": ["mvp", "opoy"], "nba": ["mvp"], "wnba": ["mvp"], "ncaam": ["poy"], "nhl": ["hart", "vezina", "norris"], "mlb": ["almvp", "nlmvp", "alcy", "nlcy"], "ncaaf": ["heisman"]}
LAST = {"nfl": 2025, "nba": 2026, "wnba": 2026, "ncaam": 2026, "nhl": 2026, "mlb": 2026, "ncaaf": 2025}
NM = {}


def tables(sp):
    if sp == "nfl": return {y: R.nfl("nfl", y) for y in range(1999, LAST[sp] + 1)}
    T = A.tables(sp); return {k[0]: t for k, t in T.items() if k[1] == 1.0 and t is not None and k[0] <= LAST[sp]}


out = {}; show = "-v" in sys.argv
for sp in B.SPEC:
    T = {y: t for y, t in tables(sp).items() if t is not None and t.tg.max() > 5}; full = FULL[sp]; out[sp] = {}; S = []
    if sp == "nhl": full = 82
    for g, (name, _, w) in B.SPEC[sp].items():
        X = {y: B.pace(sp, g, t, full) for y, t in T.items()}; X = {y: x for y, x in X.items() if len(x[1]) >= B.TOP.get(g, 10)}; b = {y: B.base(x, g) for y, (_, x) in X.items()}
        hist = {s: [float(np.mean([v[s][0] for v in b.values()])), float(np.mean([v[s][1] for v in b.values()]))] for s in w}
        for y, (c, x) in X.items(): v = B.score(x, w, hist, b[y], c.tg.max() / full); S.append(pd.DataFrame({"y": y, "g": g, "s": v, "n": c.n if "n" in c else ""}, index=c.index))
        q = pd.concat([s for s in S if (s.g == g).all()]); out[sp][g] = {"years": [min(X), max(X)], "base": {s: [round(v, 4) for v in hist[s]] for s in hist}, "best": [round(float(v), 3) for v in q.s.nlargest(150)]}
    S = pd.concat(S); top = S.sort_values("s", ascending=False)
    if sp == "mlb":
        N = json.load(open(os.path.join(A.C, "mlb_names.json"))); N = {str(k): (v if isinstance(v, str) else v[0] if isinstance(v, list) else v.get("n")) for k, v in N.items()}; top["n"] = [N.get(str(i), str(i)) for i in top.index]
    K = R.ikey if sp == "nhl" else R.key; won = {y: {K(R._raw(sp, k, y)[0]) for k in BIG[sp] if R._raw(sp, k, y)} for y in T}; ys = [y for y in sorted(T) if won[y]][-10:]
    lead = {y: top[top.y == y].iloc[0].n for y in ys}; hit = sum(K(lead[y]) in won[y] for y in ys); out[sp]["check"] = [hit, len(ys), ys[0], ys[-1]]
    print(sp, "leader also won a big award", hit, "of", len(ys), f"{ys[0]}-{ys[-1]}", lead)
    print("   best on file:", ", ".join(f"{r.n} {r.y} ({r.g} {r.s:.2f})" for r in top.head(14).itertuples()))
json.dump(out, open(B.F_, "w"), indent=0)
