"""The UFC win-chance formula (sports/mma.py): fits it and tests it on ten years of fights, each year predicted only from earlier ones.
Data: github.com/shortlikeafox/ultimate_ufc_dataset (every UFC fight since March 2010 with ages, reach, height and betting odds).
    UFC=/path/to/ufc-master.csv python research/ufc_bt.py        (writes sports/ufc_model.json; about a minute)"""
import os, sys, json, datetime
import numpy as np, pandas as pd
from scipy.optimize import minimize
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import mma as M

d = pd.read_csv(os.environ["UFC"], low_memory=False).copy(); d = d[d.Winner.isin(["Red", "Blue"])]; d["t"] = pd.to_datetime(d.date); d = d.iloc[::-1].sort_values("t", kind="stable").reset_index(drop=True)
bio, B, lm = {}, [], []
for r in d.itertuples():
    for n, a, x, h in ((r.R_fighter, r.R_age, r.R_Reach_cms, r.R_Height_cms), (r.B_fighter, r.B_age, r.B_Reach_cms, r.B_Height_cms)):
        q = bio.setdefault(n, {"a": []}); q["reach"] = x if x == x and x > 100 else None; q["ht"] = h if h == h and h > 100 else None
        if a == a and a > 15: q["a"].append(r.t - pd.Timedelta(days=(a + .5) * 365.25))
    f = str(r.finish).upper(); B.append({"date": str(r.t.date()), "a": {"id": r.R_fighter}, "b": {"id": r.B_fighter}, "done": True, "res": float(r.Winner == "Red"), "method": "DEC" if f[1:5] == "-DEC" or f in ("NAN", "DQ") else "FIN"})
    ok = r.R_odds == r.R_odds and r.B_odds == r.B_odds and abs(r.R_odds) >= 100 and abs(r.B_odds) >= 100; lm.append(np.log((p := M.devig(r.R_odds, r.B_odds)) / (1 - p)) if ok else np.nan)
for q in bio.values(): v = q.pop("a"); q["dob"] = str(pd.Series(v).mean().date()) if v else None
y = np.array([b["res"] for b in B]); yr = d.t.dt.year.to_numpy(); lm = np.array(lm); has = ~np.isnan(lm); YS = range(2017, yr.max() + 1)


def fit(X, y, lam=2.0):
    """logistic regression without an intercept, every fight seen from both corners, so the red corner gets no credit of its own"""
    s = X.std(0); X = np.r_[X, -X] / s; g = 2 * np.r_[y, 1 - y] - 1
    f = lambda w: (np.logaddexp(0, -g * (X @ w)).sum() + lam * (w @ w) / 2, -(X.T @ (g / (1 + np.exp(g * (X @ w))))) + lam * w); return minimize(f, np.zeros(X.shape[1]), jac=True, method="L-BFGS-B").x / s


def walkf(X, ok):
    P = np.full(len(y), np.nan)
    for q in YS: tr = (yr < q) & ok; te = (yr == q) & ok; P[te] = 1 / (1 + np.exp(-X[te] @ fit(X[tr], y[tr])))
    return P


def sc(P, m):
    s = M.scores(P[m], y[m]); return s


OWN = ["elo", "exp", "ko", "w3", "off", "new", "age", "old", "reach", "ht"]; LINE = ["lm", "age", "old"]; best = None
for K in (60, 90, 130):
    for fin in (1.25, 1.5):
        for nk in (0.0, 1.0):
            X = pd.DataFrame(M.walk(B, bio, K, fin, nk)[0]); m = (yr >= 2013) & (yr < 2017); w = fit(X[OWN].to_numpy()[yr < 2017], y[yr < 2017]); l = M.scores(1 / (1 + np.exp(-X[OWN].to_numpy()[m] @ w)), y[m])["logloss"]      # settings chosen before the test years
            if best is None or l < best[0]: best = (l, K, fin, nk, X)
_, K, fin, nk, X = best; X["lm"] = np.nan_to_num(lm); al = np.ones(len(y), bool); te = np.isin(yr, list(YS)) & has
Po = walkf(X[OWN].to_numpy(), al); Pl = walkf(X[LINE].to_numpy(), has); Pe = walkf(X[["elo"]].to_numpy(), al); Pm = 1 / (1 + np.exp(-lm)); S_ = .7
st = lambda P, m: (lambda k: [int((((P > .5) == (y == 1)) & k).sum()), int(k.sum())])(m & (np.maximum(P, 1 - P) >= S_))
T = {"years": [min(YS), int(yr.max())], "BFS with the line": sc(Pl, te), "BFS without a line": sc(Po, te), "Betting line alone": sc(Pm, te), "Rating alone": sc(Pe, te), "strong": st(Pl, te), "strong_own": st(Po, te),
     "by": [[int(q), int((m := te & (yr == q)).sum()), sc(Pl, m)["picked"], sc(Po, m)["picked"], *st(Pl, m)] for q in YS]}
wf = lambda c, ok: {k: round(float(v), 4) for k, v in zip(c, fit(X[c].to_numpy()[ok], y[ok]))}
json.dump({"K": K, "fin": fin, "newk": nk, "strong": S_, "own": wf(OWN, al), "line": wf(LINE, has), "test": T}, open(M.F_, "w"), indent=1); print(json.dumps(json.load(open(M.F_)), indent=0))
