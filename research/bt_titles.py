"""Are the title odds too sure of themselves? (December 2026: no, so nothing changed.)

A hockey team at 44% to win the Stanley Cup looks like too much, and in sim_bt.py the champions alone (ten seasons) could not say. This asks every playoff
series instead: with BFS Power as it stood a quarter, half, three quarters and nearly all of the way through a season, how good were the chances for each series
that was later played? Then the same with the gap between the teams made smaller, and with more doubt about each rating than the simulator has.
    python research/bt_titles.py nhl nba mlb nfl wnba
Log loss per series, today's simulator against the best other version, picked without the season it is scored on (+ = the other version is better):
  NHL 600 series -0.001, better in 0 of 10 seasons;  NBA 780 series -0.004, 0 of 13;  MLB 532 series -0.009, 4 of 13;  NFL 312 games -0.0003, 4 of 6;  WNBA 252 series 0, 0 of 9
Six NBA seasons alone made a smaller gap look better (5 of 6); with thirteen it was gone."""
import os, sys
import numpy as np, pandas as pd
from scipy.stats import norm
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, ".."))
import sim_bt as Z
SD = {"nba": 2.1, "wnba": 3.5, "nhl": .28, "mlb": .26, "nfl": 3.5}; Q = norm.ppf((np.arange(41) + .5) / 41); sg = lambda z: 1 / (1 + np.exp(-z)); every = Z.games


def games(sp):
    g = every(sp)
    if sp != "nba": return g
    n = pd.concat([g.home, g.away]).value_counts(); real = set(n[n >= 60].index); return g[g.home.isin(real) & g.away.isin(real)]      # the All-Star teams out


def series(sp, SN):
    g = Z.games(sp); g = g[g.done & g.margin.notna() & g.post.astype(bool)]; out = []
    for x in SN:
        p = g[g.season == x["y"]].sort_values("t"); T, M, S = x["D"]["teams"], x["D"]["model"], {}
        for h, a, m in zip(p.home, p.away, p.margin):
            if h in T and a in T: S.setdefault(frozenset((h, a)), []).append((h, a, m))
        for k, G in S.items():
            a = G[0][0]; b = next(t for t in k if t != a); w = sum((m > 0) == (h == a) for h, _, m in G); need = max(w, len(G) - w)      # a hosted first
            if sp == "nba" and need < 4: continue
            pat = [1] if sp == "nfl" or need == 1 else {2: [1, 1, 1] if sp == "mlb" else [1, 0, 1], 3: [1, 1, 0, 0, 1], 4: [1, 1, 0, 0, 0, 1, 1] if sp == "mlb" else [1, 1, 0, 0, 1, 0, 1]}[need]
            out.append((x["y"], x["f"], T[a]["P"] - T[b]["P"], M["s"], M["hfa"], pat, float(w > len(G) - w)))
    return out


def chance(gap, s, home, pat, shrink, sd):
    d = shrink * (gap + 2 ** .5 * sd * Q); need = (len(pat) + 1) // 2; st = {(0, 0): np.ones_like(d)}; win = np.zeros_like(d)
    for at in pat:
        q = sg(s * (d + (home if at else -home))); nx = {}
        for (i, j), v in st.items():
            for a, b, pr in ((i + 1, j, q), (i, j + 1, 1 - q)):
                if a == need: win = win + v * pr
                elif b < need: nx[(a, b)] = nx.get((a, b), 0) + v * pr
        st = nx
    return float(win.mean())


if __name__ == "__main__":
    Z.games = games; Z.FR = (.25, .5, .75, .97); Z.SEASONS.update(nba=range(2014, 2027), mlb=range(2014, 2027))
    for sp in sys.argv[1:] or list(SD):
        R = series(sp, Z.snaps(sp)); y = np.array([r[6] for r in R]); yr = np.array([r[0] for r in R]); f = np.array([r[1] for r in R])
        for name, C in (("a smaller gap", [(k, 1) for k in (1, .9, .8, .7, .6, .5, .4, .3)]), ("more doubt", [(1, k) for k in (1, 1.5, 2, 2.5, 3, 4, 5)])):
            L = {}
            for c in C: p = np.array([chance(*r[2:6], c[0], SD[sp] * c[1]) for r in R]); L[c] = -(y * np.log(p) + (1 - y) * np.log(1 - p))
            gain = np.array([(L[C[0]] - L[min(C, key=lambda c: L[c][yr != v].mean())])[yr == v].mean() for v in sorted(set(yr))])
            print(sp, len(R), "series,", name, {c[0] if c[0] != 1 else c[1]: round(float(l.mean()), 4) for c, l in L.items()}, "| gain on the season left out", round(gain.mean(), 4), "better in", int((gain > 0).sum()), "of", len(gain), flush=True)
