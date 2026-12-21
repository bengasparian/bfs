"""Should the win-chance formula keep a home constant at neutral sites? (It should not.)

The old formula was z = a*X + b*Xe/25 + c.rest + d, with the constant d in every game, so at a neutral site the team that
happened to be listed first got a different chance than it would have listed second. Here d only counts when the home team
is really at home, and the weights are refit each season on the 8 seasons before it. Every test game is predicted from
earlier games and earlier seasons only. Result, log loss new minus old (negative = better), with its standard error:
  college basketball -0.00095 +- 0.00019, college football -0.00086 +- 0.00016 (both adopted, with the refit weights);
  NBA -0.00006 +- 0.00027, NFL -0.00063 +- 0.00061 (no clear change: the weights stay, only the neutral-site fix is used).
    BFS_HIST=<schedules folder> python research/bt_neutral.py ncaam ncaaf nba nfl
"""
import os, sys, math, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bt_power as BP
from sklearn.linear_model import LogisticRegression as LR
P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sports", "params.json")))


def run(sport, win=8):
    g = BP.load(sport); g = g[g.season >= (2008 if sport == "nfl" else 2013)].reset_index(drop=True)
    y = (g.margin > 0).astype(float).to_numpy(); ok = (g.margin != 0).to_numpy(); S = sorted(set(g.season)); E = P[sport]["elo"]
    X, _ = BP.walk(g, S, BP.m_bfs(g, P[sport]["bfs"])); Xe = BP.elo_run(g, E["K"], E["home"], E["revert"], E["mov"])
    home = (~g.neutral.to_numpy(bool)).astype(float); base = np.c_[X, Xe / 25, BP.situ(g, sport)]
    te = [s for s in S if s >= (2019 if sport == "nfl" else 2022)]; ok = ok & ~np.isnan(X)

    def pred(F, const, years):
        out = np.full(len(g), np.nan)
        for s in te:
            lo, hi = years(s); tr = ok & g.season.between(lo, hi).to_numpy(); m = ok & (g.season == s).to_numpy(); sd = F[tr].std(0) + 1e-9
            out[m] = LR(C=1e4, fit_intercept=const).fit(F[tr] / sd, y[tr]).predict_proba(F[m] / sd)[:, 1]
        return out
    old = pred(base, True, lambda s: (S[1], te[0] - 1)); new = pred(np.c_[base, home], False, lambda s: (max(S[1], s - win), s - 1))
    for name, m in (("all", ok), ("neutral", ok & (home == 0)), ("home", ok & (home == 1))):
        m = m & ~np.isnan(old); ll = lambda q: -(y[m] * np.log(q[m]) + (1 - y[m]) * np.log(1 - q[m])); d = ll(new) - ll(old)
        print(f"{sport} {name:8s} old {BP.scores(old[m], y[m])}\n{'':15s}new {BP.scores(new[m], y[m])}\n{'':15s}difference {d.mean():+.5f} +- {d.std() / math.sqrt(m.sum()):.5f}")
    F = np.c_[base, home]; tr = ok & g.season.between(max(S) + 1 - win, max(S)).to_numpy(); sd = F[tr].std(0) + 1e-9
    print("  weights to use now (a, b, rest..., home):", (LR(C=1e4, fit_intercept=False).fit(F[tr] / sd, y[tr]).coef_[0] / sd).round(5).tolist())


if __name__ == "__main__":
    for s in sys.argv[1:] or ["ncaam", "ncaaf", "nba", "nfl"]: run(s)
