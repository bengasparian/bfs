"""Chooses the player-rating mix for each position in football, baseball, college football and the Premier League, and scores
it on later seasons it never saw. The question asked of every mix: knowing only what a player had done before a season, how
well does it line up with what he then did per play, snap, plate appearance or 90 minutes?
    BFS_CACHE=<folder> python research/players_fit.py nfl|mlb|ncaaf|epl        (writes sports/players_model.json)
Weights can't go negative (a rating shouldn't punish a player for being good at something)."""
import sys, os, json, itertools, warnings, fcntl
import numpy as np, pandas as pd
from concurrent.futures import ThreadPoolExecutor
from scipy.optimize import nnls
warnings.filterwarnings("ignore"); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
os.environ["BFS_KEEP"] = "1"
from sports import pranks as K, sources as S
MJ = os.path.join(K.HERE, "players_model.json"); sp = sys.argv[1]
OFFP = ["v_off", "receiving_yards", "receiving_first_downs", "brk"]
CONF = {
 "nfl": (range(2018, 2027), lambda: K.nfl_table(K.nfl_people()), 2023, {
   "QB": ("v_qb", ["v_qb", "cp"], 250, (.5, .7, .85), (100, 250, 500)), "RB": ("v_rb", ["v_rb", "v_off", "rushing_yards", "rushing_yards_after_contact", "receiving_yards", "brk"], 200, (.5, .7, .85), (150, 400, 1000)),
   "WR": ("v_off", OFFP, 250, (.5, .7, .85), (300, 800, 1500)), "TE": ("v_off", OFFP, 250, (.5, .7, .85), (300, 800, 1500)), "EDGE": ("v_def", ["v_def", "def_pressures", "tfl"], 250, (.5, .7, .85), (200, 500, 1000)), "IDL": ("v_def", ["v_def", "def_pressures", "tfl"], 250, (.5, .7, .85), (200, 500, 1000)),
   "LB": ("v_def", ["v_def", "def_pressures", "tfl", "cov"], 250, (.4, .6, .8), (500, 1000, 2000)), "CB": ("v_def", ["v_def", "cov", "pd", "shr"], 250, (.5, .7, .85), (400, 1000, 2000)), "S": ("v_def", ["v_def", "cov", "pd", "shr"], 250, (.4, .6, .8), (500, 1000, 2000)), "K": ("fgoe", ["fgoe"], 15, (.7, .85, 1), (30, 80, 200))}),
 "mlb": (range(2016, 2027), lambda: K.mlb_table, 2022, {"BAT": ("w", ["w", "xw"], 250, (.4, .6, .8), (100, 200, 400)), "PIT": ("w", ["w", "xw", "k_", "bb", "hr"], 200, (.4, .6, .8), (100, 200, 400))}),
 "ncaaf": (range(2018, 2027), lambda: K.cfb_table, 2023, {"QB": ("ea", ["ea"], 150, (.4, .6, .8), (60, 150, 300)), "RB": ("ea", ["ea", "ry"], 7, (.4, .6, .8), (4, 8, 16)), "WR": ("ea", ["ea", "cy"], 7, (.4, .6, .8), (4, 8, 16)), "TE": ("ea", ["ea", "cy"], 7, (.4, .6, .8), (4, 8, 16)),
   "DL": ("dv", ["dv", "sk", "tf", "tkl"], 7, (.4, .6, .8), (4, 8, 16)), "LB": ("dv", ["dv", "sk", "tf", "tkl"], 7, (.4, .6, .8), (4, 8, 16)), "DB": ("dv", ["dv", "pd", "tkl"], 7, (.4, .6, .8), (4, 8, 16))}),
 "epl": (range(2023, 2027), lambda: K.epl_table, 2025, {"GK": ("bps", ["bps", "gs"], 9, (.5, .8), (8, 16, 30)), "DEF": ("bps", ["bps", "xg", "xa", "inf"], 9, (.5, .8), (5, 10, 20)), "MID": ("bps", ["bps", "xg", "xa", "inf"], 9, (.5, .8), (5, 10, 20)), "FWD": ("bps", ["bps", "xg", "xa", "inf"], 9, (.5, .8), (5, 10, 20))}),
}
FIX = {"nba": (range(2014, 2027), lambda: K.bball_table("nba"), 600), "wnba": (range(2014, 2027), lambda: K.bball_table("wnba"), 300), "ncaam": (range(2016, 2027), lambda: K.ncaam_table, 400), "nhl": (range(2015, 2027), lambda: K.nhl_table, 400)}
if sp in FIX: ys, tb, MNF = FIX[sp]; G = {}
else: ys, tb, cut, G = CONF[sp]
fn = tb(); fn = tb()
def one(y):
    f = os.path.join(S.CACHE, f"fit_{sp}_{y}.parquet")
    if os.path.exists(f): return pd.read_parquet(f)
    t = fn(y, False); t["season"] = y; t["pid"] = t.pid.astype(str); t.to_parquet(f); return t
with ThreadPoolExecutor(4) as ex: D = pd.concat(list(ex.map(one, ys)), ignore_index=True)
if sp == "mlb": D["k_"] = -D.k          # strikeouts are good for a pitcher; every pitching number here counts what he allows
M = json.load(open(MJ)); out = {}; T = {}


def accuracy(d, w, dec, reg, prior, mn, yy):
    """how closely the rating tracks real talent: its correlation with the next season's play, over the best any rating
    could do (the square root of how well one season's play repeats)"""
    o = []; rep = []; A = d[d.den >= mn].assign(v=lambda x: sum(x[c] * k for c, k in w.items()) / x.den)
    for y in yy:
        h = d[(d.season < y) & (d.season >= y - 3)]; f = K.level(h, list(w), y - 1, dec, reg, prior); f = f[f.n_eff >= mn / 2]; p = sum(f[c] * k for c, k in w.items()); t = A[A.season == y].set_index("pid").v
        z = pd.concat([p.rename("p"), t.rename("t")], axis=1).dropna(); o.append(z - z.mean()); l = pd.concat([A[A.season == y - 1].set_index("pid").v.rename("p"), t.rename("t")], axis=1).dropna(); rep.append(l - l.mean())
    o = pd.concat(o); rep = pd.concat(rep); r = o.corr().iloc[0, 1]; q = max(rep.corr().iloc[0, 1], .05); return round(float(r), 3), round(float(q), 3), round(float(np.clip(r / np.sqrt(q), .3, .95)), 3), len(o)


if sp in FIX:
    m = M[sp]; yy = [y for y in ys if y >= min(ys) + 3]; ac = {}
    if sp == "nhl":
        for g in "FDG": w, dec, reg = ({"gs60": 1.0}, m["g_dec"], m["g_reg"]) if g == "G" else (m["w"], m["dec"], m["reg"]); r = accuracy(D[D.grp == g], w, dec, reg, None, 900 if g == "G" else MNF, yy); ac[g] = r[2]; T[g] = {"r": r[0], "last": r[1], "n": r[3], "seasons": [yy[0], yy[-1]]}
    else: r = accuracy(D, m["w"], m["dec"], m["reg"], m["prior"], MNF, yy); ac = r[2]; T["ALL"] = {"r": r[0], "last": r[1], "n": r[3], "seasons": [yy[0], yy[-1]]}
    out = {**m, "acc": ac}; print(sp, ac, T)
for g, (val, cols, mn, DEC, REG) in G.items():
    d = D[D.grp == g].copy()
    for c in {*cols, val}: d[c] = d[c].astype(float).fillna(0)
    def data(yy, dec, reg, only=False):
        o = []
        for y in yy:
            h = d[(d.season == y - 1) if only else ((d.season < y) & (d.season >= y - 3))]
            if h.empty: continue
            f = K.level(h, list(dict.fromkeys(cols + [val])), y - 1, dec, reg); t = d[(d.season == y) & (d.den >= mn)].set_index("pid"); f = f[f.n_eff >= mn / 2]
            for c in {*cols, val}: f[c] -= f[c].mean()
            f = f.join(pd.DataFrame({"y": t[val] / t.den, "yn": t.den}), how="inner")
            if f.empty: continue
            f["y"] -= np.average(f.y, weights=f.yn); f["season"] = y; o.append(f)
        return pd.concat(o)
    first = min(ys) + (1 if sp in ("epl", "ncaaf") else 2); tr = [y for y in ys if first <= y <= cut]; te = [y for y in ys if y > cut]; best = None
    def fit(a, lam=.02):
        sd = a[cols].std().replace(0, 1).values; A = a[cols].values / sd; w = np.sqrt(a.yn.values / a.yn.mean()); n = len(a)
        return nnls(np.vstack([A * w[:, None], np.sqrt(lam * n) * np.eye(len(cols))]), np.r_[a.y.values * w, np.zeros(len(cols))])[0] / sd
    for dec, reg in itertools.product(DEC, REG):
        X = data(tr, dec, reg); e = [np.corrcoef(X[X.season == y][cols].values @ fit(X[X.season != y]), X[X.season == y].y)[0, 1] for y in X.season.unique()] if X.season.nunique() > 1 else [np.corrcoef(X[cols].values @ fit(X), X.y)[0, 1]]
        e = np.nanmean(e)
        if best is None or e > best[0]: best = (e, dec, reg)
    _, dec, reg = best; w = fit(data(tr, dec, reg)); b = data(te, dec, reg); r = np.corrcoef(b[cols].values @ w, b.y)[0, 1]; o = data(te, 1, 1e-6, True); r1 = np.corrcoef(o[val], o.y)[0, 1]
    wf = fit(data(tr + te, dec, reg)); wf = wf if wf.sum() > 0 else w                                  # settings picked on old seasons, weights then refitted on every season
    out[g] = {"w": {c: round(float(x), 5) for c, x in zip(cols, wf) if x > 1e-6}, "dec": dec, "reg": reg}; out[g]["acc"] = round(float(np.clip((len(b) * min(r / np.sqrt(max(r1, .05)), .95) + 60 * .6) / (len(b) + 60), .3, .95)), 3) if np.isfinite(r) else .3      # share of the best possible score; small tests are held toward .6
    T[g] = {"r": round(float(r), 3) if np.isfinite(r) else None, "last": round(float(r1), 3) if np.isfinite(r1) else None, "n": len(b), "seasons": [min(te), max(te)]}
    print(sp, g, "TEST r", T[g]["r"], "| last season alone", T[g]["last"], "| n", len(b), out[g])
if sp == "mlb":
    out = {"bat": out["BAT"], "pit": out["PIT"]}; w = out["pit"]["w"]
    if "k_" in w: w["k"] = -w.pop("k_")
with open(MJ + ".lock", "w") as L:
    fcntl.flock(L, fcntl.LOCK_EX); M = json.load(open(MJ)); M[sp] = out; M.setdefault("tests", {}).setdefault(sp, {}).update({"kind": "next", "pos": T}); json.dump(M, open(MJ, "w"), indent=1)
