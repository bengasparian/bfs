"""How often is BFS's most likely soccer result right, and how sure does it have to be to be right three times in four? Walk-forward over the big
five leagues: every season's matches are predicted with weights fitted on earlier seasons only. Saves params.json soccer.strong.
    OPENFOOTBALL=<a copy of github.com/openfootball/football.json> python research/soccer_strong.py"""
import json, os, sys
from multiprocessing import Pool
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import soccer_bt as B
R = json.load(open(os.path.join(HERE, "results_soccer.json"))); p = R["bfs"]; e = R["elo"]


def league(lg):
    g = B.load(lg); seas = [s for s in sorted(set(g.season)) if s >= 2012]
    g["x"], _ = B.walk(g, seas, B.m_bfs(g, {k: p[k] for k in ("cap", "win_w", "half", "carry", "lam")}))
    g["e"] = B.elo(g, e["K"], e["home"], e["revert"], e["mov"] if "mov" in e else e["mw"]) / 25
    g["o"] = B.outcome(g.margin.to_numpy()); return g


if __name__ == "__main__":
    with Pool(3) as P: G = pd.concat(P.map(league, list(B.LEAGUES)))
    G = G[G.x.notna() & G.season.ge(2013)]; out = []
    for s in range(2017, int(G.season.max()) + 1):
        tr, te = G[G.season < s], G[G.season == s]
        w, c = B.fit_ord(tr[["x", "e"]].to_numpy(), tr.o.to_numpy()); q = B.probs(te[["x", "e"]].to_numpy() @ w, c)
        out.append(pd.DataFrame({"s": s, "m": q.max(1), "r": q.argmax(1) == te.o.to_numpy()}))
    O = pd.concat(out); at = next(t / 100 for t in range(60, 90) if O[O.m >= t / 100].r.mean() >= .76); X = O[O.m >= at]     # a point of room over 75%
    res = {"at": at, "n": len(X), "right": int(X.r.sum()), "all": [int(O.r.sum()), len(O)],
           "by_season": {f"{s - 1}-{s % 100:02d}": [int(a.r.sum()), len(a), int(a[a.m >= at].r.sum()), int((a.m >= at).sum())] for s, a in O.groupby("s")}}
    print(json.dumps(res)); f = os.path.join(HERE, "..", "sports", "params.json"); Q = json.load(open(f)); Q["soccer"]["strong"] = res
    head = open(f).read(2); json.dump(Q, open(f, "w"), indent=1 if head[1] == "\n" else None, separators=None if head[1] == "\n" else (",", ":"))
