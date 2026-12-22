"""College ratings, retuned (college football and men's college basketball).

Three things were tested on top of the old formula, every game predicted from earlier games and earlier seasons only:
  1. Small-school opponents. About 500 college basketball games a season are against teams outside Division I that show up once
     or twice. BFS knew nothing about them, so it rated them near average, and beating one by 40 lifted a team's rating. Those
     games are now left out of the ratings (both the ridge rating and Elo).
  2. The ridge penalty and the other rating settings, chosen on the games the site covers (an FBS or Division I team involved).
  3. A home edge that is larger early in the season, d + d2/(n+3), where n is the fewer of the two teams' games so far: early
     home games are mostly scheduled mismatches, which ratings built on few games underrate.
Settings are chosen on seasons through 2021; 2022 on is the test. The final weights come from the last 8 seasons.
  BFS_HIST=<past seasons> python research/bt_college.py ncaaf|ncaam            (writes research/results_college_<sport>.json)
"""
import json, math, os, sys
from collections import Counter
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bt_power as BP
from sklearn.linear_model import LogisticRegression as LR
sport = sys.argv[1]; P = json.load(open(os.path.join(HERE, "..", "sports", "params.json")))[sport]; E = P["elo"]
OLD = {"ncaaf": dict(cap=70.0, win_w=0.0, half=400.0, carry=0.6, lam=1.0), "ncaam": dict(cap=50.0, win_w=0.0, half=250.0, carry=0.6, lam=1.0)}[sport]
g = BP.load(sport); g = g[g.season >= 2013].reset_index(drop=True); S = sorted(set(g.season))
if sport == "ncaam":
    C = Counter(); [C.update([(s, h), (s, a)]) for s, h, a in zip(g.season, g.home, g.away)]
    minor = np.array([C[(s, h)] < 12 or C[(s, a)] < 12 for s, h, a in zip(g.season, g.home, g.away)]); care = ~minor
else:
    minor = np.zeros(len(g), bool); care = (g.fbs_h.fillna(False).astype(bool) | g.fbs_a.fillna(False).astype(bool)).to_numpy()
y = (g.margin > 0).astype(float).to_numpy(); home = (~g.neutral.to_numpy(bool)).astype(float); sit = BP.situ(g, sport)
gp = {}; n = np.zeros(len(g))
for i, (s, h, a) in enumerate(zip(g.season, g.home, g.away)):
    n[i] = min(gp.get((s, h), 0), gp.get((s, a), 0)); gp[(s, h)] = gp.get((s, h), 0) + 1; gp[(s, a)] = gp.get((s, a), 0) + 1


def gaps(p, keep):
    """the ridge gap and the Elo gap before each game, from the games in `keep` only"""
    k = g[keep].reset_index(drop=True); X = np.full(len(g), np.nan); X[keep] = BP.walk(k, S, BP.m_bfs(k, p))[0]
    Z = np.full(len(g), np.nan); Z[keep] = BP.elo_run(k, E["K"], E["home"], E["revert"], E["mov"]) / 25; return X, Z


def pred(F, years, use):
    ok = use & ~np.isnan(F).any(1) & (g.margin != 0).to_numpy(); o = np.full(len(g), np.nan)
    for s in years:
        tr = ok & g.season.between(max(S[1], s - 8), s - 1).to_numpy(); m = ok & (g.season == s).to_numpy(); sd = F[tr].std(0) + 1e-9
        o[m] = LR(C=1e4, fit_intercept=False, max_iter=800).fit(F[tr] / sd, y[tr]).predict_proba(F[m] / sd)[:, 1]
    return o


def ll(p): return -(y * np.log(np.clip(p, 1e-9, 1)) + (1 - y) * np.log(np.clip(1 - p, 1e-9, 1)))
def feats(X, Z): return np.c_[X, Z, sit, home, home / (n + 3)]


TUNE = [s for s in S if 2017 <= s <= 2021]; TEST = [s for s in S if s >= 2022]
def score(p):
    X, Z = gaps(p, ~minor); q = pred(feats(X, Z), TUNE, care); m = ~np.isnan(q); return float(ll(q)[m].mean()), X, Z


GRID = {"lam": [.01, .03, .1, .3, 1.0], "carry": [.2, .3, .45, .6, .8], "half": [120.0, 250.0, 400.0, 700.0], "cap": [30.0, 50.0, 70.0, 110.0]}
best = dict(OLD); bs, X, Z = score(best); print("start", best, round(bs, 5), flush=True); seen = {tuple(best.values()): bs}
for rnd_ in range(2):
    before = dict(best)
    for k in ("lam", "carry", "half", "cap"):
        for v in GRID[k]:
            q = dict(best, **{k: v}); key = tuple(q.values())
            if key in seen: continue
            r = score(q); seen[key] = r[0]
            if r[0] < bs - 1e-5: best, bs, X, Z = q, r[0], r[1], r[2]; print("better", best, round(bs, 5), flush=True)
    if best == before: break
# the test seasons: the old formula against the new one, on the games the site covers
Xo, Zo = gaps(OLD, np.ones(len(g), bool)); every = np.ones(len(g), bool)
old = pred(np.c_[Xo, Zo, sit, home], TEST, every); new = pred(feats(X, Z), TEST, care); m = care & ~np.isnan(old) & ~np.isnan(new)
d = ll(new)[m] - ll(old)[m]; pk = lambda p: float(((p[m] > .5) == (y[m] > .5)).mean())
out = {"settings": best, "tune": [TUNE[0], TUNE[-1]], "test": [TEST[0], TEST[-1]], "games": int(m.sum()), "ll_old": round(float(ll(old)[m].mean()), 5), "ll_new": round(float(ll(new)[m].mean()), 5),
       "gain": round(float(d.mean()), 5), "se": round(float(d.std() / math.sqrt(m.sum())), 5), "picks_old": round(pk(old), 4), "picks_new": round(pk(new), 4),
       "by_season": {str(s): round(float(d[(g.season[m] == s).to_numpy()].mean()), 5) for s in TEST}}
f = np.maximum(new, 1 - new); w = np.where(new > .5, y, 1 - y)
out["calibration"] = [[lo, int((m & (f >= lo) & (f < lo + .1)).sum()), round(float(f[m & (f >= lo) & (f < lo + .1)].mean()), 3), round(float(w[m & (f >= lo) & (f < lo + .1)].mean()), 3)] for lo in (.5, .6, .7, .8, .9)]
F = feats(X, Z); tr = care & ~np.isnan(F).any(1) & (g.margin != 0).to_numpy() & g.season.between(max(S) - 7, max(S)).to_numpy(); sd = F[tr].std(0) + 1e-9
out["coef"] = [round(float(v), 5) for v in LR(C=1e4, fit_intercept=False, max_iter=800).fit(F[tr] / sd, y[tr]).coef_[0] / sd]
G1 = np.c_[X, home]; out["scale"] = round(float(LR(C=1e4, fit_intercept=False).fit(G1[tr], y[tr]).coef_[0][0]), 4)
if minor.any():
    q = minor & (g.margin != 0).to_numpy(); big = np.array([C[(s, h)] >= 12 for s, h in zip(g.season, g.home)]); out["minor_win"] = round(float(np.where(big, y, 1 - y)[q].mean()), 4)
json.dump(out, open(os.path.join(HERE, f"results_college_{sport}.json"), "w"), indent=1); print(json.dumps(out, indent=1))
