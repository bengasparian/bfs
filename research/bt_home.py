"""Does a home edge learned from the latest games beat the fixed one? (December 2026: no, so nothing changed.)

BFS's win chances, day by day, for every game since 2014 (NBA, NHL, WNBA, MLB), with and without a shift for the home team learned from the games before
that day (recent games count more; how fast they fade and how much proof the shift needs were chosen on the seasons through 2021). Scored on 2022 on.
    BFS_HIST=<folder with the schedules, see bt_power.py> python research/bt_home.py nba nhl wnba mlb
Log loss on the unseen seasons, times 10,000, + = the learned edge is better:  NBA -0.2 (+-0.6)  NHL -0.1 (+-0.6)  WNBA -1.4 (+-0.6)  MLB -0.3 (+-0.6)"""
import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, ".."))
import bt_power as B
P = json.load(open(os.path.join(HERE, "..", "sports", "params.json"))); sg = lambda z: 1 / (1 + np.exp(-z))


def ll(z, y): p = np.clip(sg(z), 1e-6, 1 - 1e-6); return -(y * np.log(p) + (1 - y) * np.log(1 - p))


def learned(z, y, home, day, H, lam):
    """the home team's shift each day: how much more (or less) home teams won than their chances said, half as much weight every H days, held back by lam"""
    A = N = 0.0; s = np.zeros(len(z)); last = day[0]; i = 0
    while i < len(z):
        j = i
        while j < len(z) and day[j] == day[i]: j += 1
        k = .5 ** ((day[i] - last) / H); A *= k; N *= k; last = day[i]; s[i:j] = A / (N + lam) * home[i:j]; p = sg(z[i:j] + s[i:j])
        A += ((y[i:j] - p + p * (1 - p) * s[i:j]) * home[i:j]).sum(); N += (p * (1 - p) * home[i:j]).sum(); i = j
    return s


if __name__ == "__main__":
    for sp in sys.argv[1:] or ["nba", "nhl", "wnba", "mlb"]:
        g = B.load(sp); q = P[sp]; e = q["elo"]; X, _ = B.walk(g, [s for s in range(2014, 2028) if (g.season == s).sum() > 50], B.m_bfs(g, q["bfs"]))
        F = np.c_[X, B.elo_run(g, e["K"], e["home"], e["revert"], e["mov"]) / 25, B.situ(g, sp)]; ok = ~np.isnan(F).any(1) & (g.margin != 0).to_numpy()
        home = (~g.neutral.to_numpy(bool)).astype(float)[ok]; y = (g.margin > 0).to_numpy(float)[ok]; se = g.season.to_numpy()[ok]; c = np.array(q["coef"])
        z = F[ok] @ c[:-1] + c[-1] * home; day = np.floor(g.t.to_numpy()[ok]); tr = (se >= 2015) & (se <= 2021); te = se >= 2022
        S = {(H, lam): learned(z, y, home, day, H, lam) for H in (60, 120, 250, 500, 1000) for lam in (25, 75, 200, 500)}; k = min(S, key=lambda k: ll(z + S[k], y)[tr].mean()); d = (ll(z, y) - ll(z + S[k], y))[te]
        print(sp, "half-life, brake", k, "gain x 10,000:", round(d.mean() * 1e4, 1), "+-", round(d.std() / len(d) ** .5 * 1e4, 1), "games", len(d), flush=True)
