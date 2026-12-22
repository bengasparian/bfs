"""Premier League player ratings: is a player's fantasy price a better guess about him than the average of his position?

Ten seasons (2016-17 to 2025-26, github.com/vaastav/Fantasy-Premier-League and FPL-Core-Insights). For each season, players are rated on the
three seasons before it, held toward either the average of their position or what players at their price do, and compared with their
bonus-points score per 90 minutes in the next one (at least 900 minutes). The pull was chosen on the seasons up to 2021-22 and read off on
the later ones. Then the live formula is scored with and without it on the seasons its data covers (2022-23 on).

    BFS_CACHE=<folder> python research/players_price.py
"""
import os, sys, json
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sports import pranks as K
M = json.load(open("sports/players_model.json")); G = ["GK", "DEF", "MID", "FWD"]
D = []
for y in range(2017, 2027):
    t = K.epl_table(y, False); t["season"] = y; t["pid"] = t.pid.astype(str); D.append(t)
D = pd.concat(D, ignore_index=True)

def score(g, y, cols, dec, reg, price):
    d = D[D.grp == g]; L = K.level(d, list(cols), y - 1, dec, reg, base=K.by_price(d, list(cols), y - 1) if price else None); L = L[L.index.isin(d[d.season == y - 1].pid)]
    v = sum(L[c] * k for c, k in cols.items()); t = d[(d.season == y) & (d.den >= 10)].set_index("pid"); z = pd.concat([v.rename("v"), (t.bps / t.den).rename("t")], axis=1).dropna(); return z.v.corr(z.t), z

for g in G:
    B = {}
    for price in (0, 1):
        R = [(np.mean([score(g, y, {"bps": 1}, dec, reg, price)[0] for y in range(2018, 2023)]), dec, reg) for dec in (.5, .8) for reg in (5, 10, 20, 40)]; b = max(R)
        B[price] = (round(b[0], 3), round(np.mean([score(g, y, {"bps": 1}, *b[1:], price)[0] for y in range(2023, 2027)]), 3), b[1:])
    m = M["epl"][g]; live = [[round(score(g, y, m["w"], m["dec"], r, p)[0], 3) for y in (2024, 2025, 2026)] for p, r in ((0, m["reg"]), (1, m["preg"]))]
    z = [score(g, y, m["w"], m["dec"], m["preg"], 1)[1] for y in (2026,)]; d = D[D.grp == g]; a = d[(d.season == 2025) & (d.den >= 5)].set_index("pid"); t = z[0].t; l = pd.concat([(a.bps / a.den).rename("l"), t], axis=1).dropna()
    M["tests"]["epl"]["pos"][g] = {"r": round(float(z[0].v.corr(t)), 3), "last": round(float(l.l.corr(l.t)), 3), "n": len(l), "seasons": [2026, 2026]}
    print(g, "average of the position", B[0], "| by price", B[1], "| live formula 2024-26 without", live[0], "with", live[1], M["tests"]["epl"]["pos"][g])
if "save" in sys.argv: json.dump(M, open("sports/players_model.json", "w"), indent=1)
