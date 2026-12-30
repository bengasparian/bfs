"""Does hidden impact (sports/impact.py) say anything about the season after?

After every season from 2018 to 2024 the ratings and the hidden impact are worked out as the site would have had them. Then every pass and run of the next season is
predicted from who was on the field: once from the players' own ratings, once with their hidden impact added. Nothing from the next season goes into either.
    BFS_CACHE=<folder> BFS_KEEP=1 python research/impact_nfl.py           (writes research/results_impact_nfl.json)
December 29, 2026: a team's running game was easier to call in 7 of 7 seasons (play by play 6 of 7) and its passing game in 5 of 7 (play by play 4 of 7). Tested the same way or against what teams paid players
next (research/players_nfl_pay.py), and left out because they added nothing: stacked boxes, yards over expected, separation, share of the air yards, contested and
created catches, drops, catchable balls, how aggressively a quarterback throws. A cornerback's, safety's and edge rusher's hidden impact is no guide to the next season."""
import os, sys, json
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import pranks as K, impact as IP

P = K.nfl_people(False); pos = IP.positions(P); T = K.nfl_table(P); D = pd.concat([T(y, False).assign(season=y) for y in range(2016, 2026)], ignore_index=True); D["pid"] = D.pid.astype(str); D["grp"] = D.pid.map(P.grp).fillna(D.grp)
get = lambda u, n, f: K.grab(u, n, f, cols=IP.PC if "/pbp/" in u else None); out = {}
for y in range(2018, 2025):
    q, co, z = K.nfl_impact(D[D.season <= y], P, y, now=False); d = IP.lineups(y + 1, get)
    if d is None: continue
    ip, ir = q.ip.to_dict(), q.ir.to_dict(); n = len(d); own = {f: np.zeros(n) for f in "pr"}; hid = {f: np.zeros(n) for f in "pr"}
    for o, k in ((1, "offense_players"), (0, "defense_players")):
        s = d[k].str.split(";"); i = np.repeat(np.arange(n), s.str.len().values); p = np.concatenate(s.values); g = [pos.get(x) for x in p]; ok = np.array([a is not None and (a in IP.OFF) == bool(o) for a in g]); sg = 1 if o else -1
        for f, h in (("p", ip), ("r", ir)):
            own[f] += np.bincount(i[ok], [0. if a == "OL" else co[f][a] * z.get(x, IP.UNK) for a, x, c in zip(g, p, ok) if c], n); hid[f] += np.bincount(i[ok], [sg * h.get(x, 0.) for x, c in zip(p, ok) if c], n)
    ps = d["pass"].values == 1; r = {}
    for f, m in (("p", ps), ("r", ~ps)):
        y_ = d.y.values[m] - d.y.values[m].mean(); r2 = lambda x: 1 - ((y_ - (x - x.mean())) ** 2).sum() / (y_ ** 2).sum(); a, b = own[f][m], own[f][m] + hid[f][m]; r[f] = [round(100 * r2(a), 3), round(100 * r2(b), 3)]
        t = pd.DataFrame({"g": (d.game_id + d.posteam)[m], "y": y_, "h": hid[f][m], "a": a}).groupby("g").mean(); r[f + "_game"] = [round(float(np.corrcoef(t.a, t.y)[0, 1]), 3), round(float(np.corrcoef(t.a + t.h, t.y)[0, 1]), 3)]
    out[y + 1] = r; print(y + 1, r, flush=True)
for f in ("p", "r"): v = np.array([x[f] for x in out.values()]); g = np.array([x[f + "_game"] for x in out.values()]); print({"p": "passes", "r": "runs"}[f], "explained % per play", v.mean(0).round(3), "better in", int((v[:, 1] > v[:, 0]).sum()), "of", len(v), "| per team-game r", g.mean(0).round(3), "better in", int((g[:, 1] > g[:, 0]).sum()))
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_impact_nfl.json"), "w"), indent=1)
