"""Fits and tests the award models of sports/races.py.   BFS_CACHE=<season files> python research/awards_fit.py <sport> ...
The test shown on the site: the last ten votes of every award, each predicted from the votes before it only. (Baseball's data starts in 2016,
so its ten seasons are each predicted from the other nine.) Nothing is chosen by hand or by trial: every award is the average of eight fits (the
core numbers or all the numbers, held back a little or a lot, learning from the winners only or from the places behind them too), because with some 25 votes an award, choosing one best
fit was mostly choosing luck. Each of the four points of a season also learns from the other three, at SHARE of the weight, less the
further away."""
import os, sys, json, pickle
import warnings; warnings.filterwarnings("ignore")
import numpy as np, pandas as pd
from scipy.optimize import minimize
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import races as R, sources as S
S.STATS.setdefault("fail", [])
OUT = os.environ.get("AWOUT") or os.path.join(R.HERE, "awards_model.json"); VOTES = json.load(open(os.path.join(R.HERE, "award_votes.json"))); C = S.CACHE
Y0 = {"nba": 2002, "wnba": 2003, "ncaam": 2003, "nfl": 1999, "nhl": 2011, "mlb": 2016, "ncaaf": 2005}; Y1 = {"nfl": 2025}


def tables(sp):
    f = os.path.join(C, f"race_{sp}.pkl")
    if os.path.exists(f) and not os.environ.get("REBUILD"): return pickle.load(open(f, "rb"))
    from concurrent.futures import ProcessPoolExecutor
    T = {}
    with ProcessPoolExecutor(3 if sp in ("ncaam", "ncaaf") else 1) as ex:
        for t in ex.map(season, [(sp, y) for y in range(Y0[sp], Y1.get(sp, 2026) + 1)]): T.update(t)
    pickle.dump(T, open(f, "wb")); return T


def season(a):
    sp, y = a; T = {}
    if 1:
        G = {"nfl": lambda: (R.nfl_games(y), R.nfl_sched(), R.nfl_people()), "nhl": lambda: R.nhl_games(y), "mlb": lambda: R.mlb_games(y), "ncaaf": lambda: R.cfb_games(y)}.get(sp, lambda: R.bball_games(sp, y))()
        for fr in R.FR: T[y, fr] = R.TABLE[sp](sp, y, fr, G=G)
    return T


def rookies(sp, T, y):
    ys = [x for x in range(Y0[sp], y) if T.get((x, 1.0)) is not None]
    if sp == "nhl":
        gp = {x: T[x, 1.0].gp for x in ys if x >= y - 4}; s = set().union(*[set(v[v > 25].index) for v in gp.values()]) if gp else set()
        if y - 1 in gp and y - 2 in gp: s |= set(gp[y - 1][gp[y - 1] >= 6].index) & set(gp[y - 2][gp[y - 2] >= 6].index)
        return s
    if sp == "mlb":
        if not ys: return set()
        a = pd.concat([T[x, 1.0][["ab", "ip"]] for x in ys]).groupby(level=0).sum(); return set(a[(a.ab > 130) | (a.ip > 50)].index)
    return set().union(*[set(T[x, 1.0].index) for x in ys]) if ys else set()


def contests(sp, k, T, names=None):
    """[(season, frac, features, winner mask, names)]"""
    out = []; miss = []
    for y in map(int, R.HIST[sp][k]):
        if T.get((y, 1.0)) is None or (sp == "nfl" and k == "dpoy" and y < 2009): continue     # hits on the quarterback and tackles for loss were not fully recorded before 2009
        seen = rookies(sp, T, y) if k.endswith("roy") or k == "calder" else set(); P = T.get((y - 1, 1.0))
        for fr in R.FR:
            t = T[y, fr]
            if names is not None: t = t.assign(n=t.index.map(lambda i: names.get(str(i), str(i))))
            if k == "mip": H = R.bball_past([T.get((x, 1.0)) for x in range(y - 14, y)]); t = t.assign(yrs=H.yrs.reindex(t.index).fillna(0), best=H.best.reindex(t.index))
            if sp == "mlb": pw = R.won_before(sp, k, y, t.n); t["prev"] = pw
            c, F = R.CANDS[sp](sp, k, y, t, P, seen, fr, **({"P2": T.get((y - 2, 1.0))} if sp == "nfl" else {}))
            if c is None: continue
            idf = R.ikey if sp == "nhl" else R.key; ks = [idf(n) for n in c.n]
            w = c.n.map(lambda n: R.ikey(n) in {R.ikey(x) for x in R._raw(sp, k, y)} if sp == "nhl" else R.key(n) in R.names(sp, k, y)).values
            if sp == "nhl" and w.sum() > 1: w = w & (c.pts.fillna(0) + c.get("gsaa", pd.Series(0, c.index)).fillna(0) == (c.pts.fillna(0) + c.get("gsaa", pd.Series(0, c.index)).fillna(0))[w].max()).values
            if not w.any(): miss.append((y, fr, R._raw(sp, k, y)[0]))
            pl = [(ks.index(idf(n)), s) for n, s in VOTES.get(sp, {}).get(k, {}).get(str(y), []) if idf(n) in ks and not w[ks.index(idf(n))]][:5] if w.any() else []
            out.append((y, fr, F.fillna(0), w, c.n.values, pl))
    return out, miss


def stages(d, al):
    """the vote as a series of choices: the winner among everybody, then the runner-up among the rest, and so on (weighted by al, less for a stray vote)"""
    w, rem = d[3], ~d[3]; out = [(np.ones(len(w), bool), w, 1.0)]
    for i, s in d[5] if al else []:
        m = np.zeros(len(w), bool); m[i] = True; out.append((rem.copy(), m, al * min(1, s / .06))); rem = rem & ~m
    return out


_ST = {}


def _stack(d, al):
    k = (id(d), al)
    if k not in _ST: _ST[k] = (d, [(r, m, q) for r, m, q in stages(d, al)])
    return _ST[k][1]


SHARE = .3


def fit(D, cols, lam, al, fr):
    """D: contests; those at another point of the season than fr count SHARE or less"""
    X, W, A, n = [], [], [], []
    for d in D:
        a = 1. if d[1] == fr else SHARE * np.exp(1 - abs(d[1] - fr) / .25)
        x = d[2][cols].to_numpy(float)
        for r, m, q in _stack(d, al): X.append(x[r]); W.append(m[r]); A.append(q * a); n.append(int(r.sum()))
    X = np.vstack(X); W = np.concatenate(W).astype(float); A = np.array(A); n = np.array(n); i = np.r_[0, np.cumsum(n)[:-1]]; g_ = np.repeat(np.arange(len(n)), n); XT = X.T
    def f(b):
        s = X @ b; e = np.exp(s - np.maximum.reduceat(s, i)[g_]); p = e / np.add.reduceat(e, i)[g_]; q = p * W; t = np.maximum(np.add.reduceat(q, i), 1e-300)
        return lam * b @ b - A @ np.log(t), 2 * lam * b - XT @ (A[g_] * (q / t[g_] - p))
    return minimize(f, np.full(len(cols), .1), jac=True, method="L-BFGS-B", bounds=[(None, None) if c in R.FREE else (0, None) for c in cols], options={"maxiter": 200, "ftol": 1e-7}).x


def score(P):
    """P: [(season, rank of the winner, his chance, error on the places behind him, [was each of them in the top 10?])]"""
    n = len(P)
    if not n: return None
    o = {"n": n, "no1": sum(x[1] == 1 for x in P), "top3": sum(x[1] <= 3 for x in P), "ll": round(-float(np.mean([np.log(max(x[2], 1e-4)) for x in P])), 3)}
    q = [e for x in P for e in x[3]]; t = [e for x in P for e in x[4]]
    if t: o["place"] = round(sum(a * b for a, b in q) / sum(b for _, b in q), 3); o["in10"] = [sum(t), len(t)]
    return o


def judge(d, b, cols):
    s = d[2][cols].to_numpy(float) @ b; e = np.exp(s - s.max()); p = e / e.sum(); w = d[3]; st = stages(d, 1)[1:]
    return p, (d[0], int(1 + (s > s[w].max()).sum()), float(p[w].max()), [(-np.log(max(p[m].sum() / p[r].sum(), 1e-4)), q) for r, m, q in st], [int(1 + (s > s[m].max()).sum()) <= 10 for _, m, _ in st])


LOG = []                                                                      # every out-of-sample prediction, for the calibration step


def fits(D, sets, fr):
    """the average of the fits over sets [(cols, lam, al)], as one weight a number"""
    b = pd.Series(0., sets[-1][0])
    for s in sets: b[s[0]] += fit(D, *s, fr) / len(sets)
    return b


def walk(D, sets, ys, fr, log=None, rest=False):
    """asks about seasons ys of D, learning from earlier votes only (rest: from all the other seasons)"""
    out = []; tr_ = [c for c in D if c[3].any()]
    for t in D:
        if t[1] != fr or t[0] not in ys: continue
        if not t[3].any(): out.append((t[0], 99, 1e-4, [], [])); continue
        tr = [c for c in tr_ if (c[0] != t[0] if rest else c[0] < t[0])]
        if len({c[0] for c in tr}) < 4: continue
        b = fits(tr, sets, fr); p, r = judge(t, b.to_numpy(), list(b.index)); out.append(r)
        if log: LOG.append((log, t[0], fr, p, t[3].copy()))
    return out


def run(sp):
    T = tables(sp); nm = json.load(open(os.path.join(C, "mlb_names.json"))) if sp == "mlb" else None; jobs = [k for k in R.HIST[sp] if (sp != "mlb" or k[:2] == "al") and k in os.environ.get("ONLY", k).split(",")]
    if nm: nm = {str(a): (b if isinstance(b, str) else b[0] if isinstance(b, list) else b.get("n")) for a, b in nm.items()}
    import multiprocessing as mp; global TT, NM; TT, NM = T, nm      # for the forked workers
    with mp.get_context("fork").Pool(int(os.environ.get("JOBS", 4))) as ex: Z = [r.get() for r in [ex.apply_async(one, (sp, k)) for k in jobs]]
    M = {}
    for k, m, log, txt in Z: M[k] = m; LOG.extend(log); print(txt, flush=True)
    return M


def one(sp, k):
    T = TT; LOG.clear()
    if sp == "mlb": C_ = contests(sp, k, T, NM)[0] + contests(sp, "nl" + k[2:], T, NM)[0]; k = k[2:]      # both leagues' votes teach one model
    else: C_, _ = contests(sp, k, T)
    ys = sorted({c[0] for c in C_}); allc = list(C_[0][2].columns); core = [c for c in allc if c not in R.EXTRA.get((sp, k), [])]; ml = sp == "mlb"
    sets = [(c, l, a) for c in ([core, allc] if core != allc else [allc]) for l in (.3, 2.) for a in ((0, .6) if any(c[5] for c in C_) else (0,))]; te = ys[-10:]
    test = {str(fr): {**score(walk(C_, sets, te, fr, rest=ml)), "seasons": [te[0], te[-1]]} for fr in R.FR}
    W1 = {str(fr): {c: round(float(v), 3) for c, v in fits([c for c in C_ if c[3].any()], sets, fr).items() if abs(v) > .004} for fr in R.FR}      # the live model learns from every vote
    for fr in R.FR: walk(C_, sets, ys if ml else ys[5:], fr, f"{sp}-{k}", rest=ml)      # for the calibration
    m = {"votes": [ys[0], ys[-1]], "ballots": sum(1 for c in C_ if c[1] == 1 and c[5]), "test": test, "w": W1}
    nw = json.load(open(OLD)).get(sp, {}).get(k, {}).get("test", {})
    return k, m, list(LOG), f"{sp} {k}: " + " | ".join(f"{a}: {t['no1']} {t['top3']}/{t['n']} ll {t['ll']} (before {nw[a]['no1']} {nw[a]['top3']}/{nw[a]['n']} {nw[a]['ll']})" for a, t in test.items())


OLD = os.path.join(R.HERE, "awards_model.json")


def calibrate():
    """Are the win chances honest? Every out-of-sample prediction of every award, by how sure BFS was of its leader. Only the surest
    calls early in a season ran high, so there a slice of the chance is shared out among the chasers (by the square root of theirs)."""
    L = []; [L.extend(pickle.load(open(os.path.join(C, f"race_log_{sp}.pkl"), "rb"))) for sp in Y0]; J = json.load(open(OUT)); J["cal"] = {}; J["cal_test"] = {}
    ad = lambda p, m: (1 - m) * p + m * p ** .5 / (p ** .5).sum(); ll = lambda D, m: float(-np.mean([np.log(max(ad(p, m)[w].max(), 1e-4)) for *_, p, w in D]))
    for fr in R.FR:
        D = [x for x in L if x[2] == fr and x[4].any()]; best = min(ll(D, m) for m in (0, .05, .1, .15)); m = max(m for m in (0, .05, .1, .15) if ll(D, m) <= best + .006)
        q = [(float(ad(p, m).max()), bool(w[np.argmax(p)])) for *_, p, w in D]; J["cal"][str(fr)] = m
        J["cal_test"][str(fr)] = [[round(float(np.mean([p for p, _ in s])), 2), round(float(np.mean([h for _, h in s])), 2), len(s)] for lo, hi in ((0, .3), (.3, .5), (.5, .7), (.7, 1.01)) if len(s := [x for x in q if lo <= x[0] < hi]) > 9]
        print(fr, m, round(ll(D, 0), 3), round(ll(D, m), 3), J["cal_test"][str(fr)])
    json.dump(J, open(OUT, "w"), indent=1)


if __name__ == "__main__":
    if sys.argv[1:] == ["calibrate"]: calibrate(); sys.exit()
    for sp in sys.argv[1:]:
        LOG.clear(); m = run(sp); pickle.dump(LOG, open(os.path.join(C, f"race_log_{sp}.pkl"), "wb")); import fcntl
        with open(OUT + ".lock", "w") as l:
            fcntl.flock(l, fcntl.LOCK_EX); J = json.load(open(OUT)) if os.path.exists(OUT) else {}; J[sp] = m; json.dump(J, open(OUT, "w"), indent=1)
