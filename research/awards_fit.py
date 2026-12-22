"""Fits and tests the award models of sports/races.py.   BFS_CACHE=<season files> python research/awards_fit.py <sport> ...
Walk-forward: the vote of season t is predicted from votes before t only. The amount of holding back (ridge) and the weight of
recent votes are chosen on the older half of those predictions; the newer half is the test shown on the site."""
import os, sys, json, pickle, itertools
import numpy as np, pandas as pd
from scipy.optimize import minimize
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import races as R, sources as S
S.STATS.setdefault("fail", [])
OUT = os.path.join(R.HERE, "awards_model.json"); C = S.CACHE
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


def contests(sp, k, T, names=None, old=False):
    """[(season, frac, features, winner mask, names)]"""
    out = []; miss = []
    for y in map(int, R.HIST[sp][k]):
        if T.get((y, 1.0)) is None or (sp == "nfl" and k == "dpoy" and y < 2009): continue     # hits on the quarterback and tackles for loss were not fully recorded before 2009
        seen = rookies(sp, T, y) if k.endswith("roy") or k == "calder" else set(); P = T.get((y - 1, 1.0))
        for fr in R.FR:
            t = T[y, fr]
            if names is not None: t = t.assign(n=t.index.map(lambda i: names.get(str(i), str(i))))
            if sp == "mlb": pw = R.won_before(sp, k, y, t.n); t["prev"] = pw
            c, F = R.CANDS[sp](sp, k, y, t, P, seen, fr, **({"old": True} if old else {}))
            if c is None: continue
            w = c.n.map(lambda n: R.ikey(n) in {R.ikey(x) for x in R._raw(sp, k, y)} if sp == "nhl" else R.key(n) in R.names(sp, k, y)).values
            if sp == "nhl" and w.sum() > 1: w = w & (c.pts.fillna(0) + c.get("gsaa", pd.Series(0, c.index)).fillna(0) == (c.pts.fillna(0) + c.get("gsaa", pd.Series(0, c.index)).fillna(0))[w].max()).values
            if not w.any(): miss.append((y, fr, R._raw(sp, k, y)[0]))
            out.append((y, fr, F.fillna(0), w, c.n.values))
    return out, miss


def fit(D, cols, lam, half, last):
    X = [d[2][cols].to_numpy(float) for d in D]; W = [d[3] for d in D]; A = [.5 ** ((last - d[0]) / half) if half else 1. for d in D]
    def f(b):
        v = lam * b @ b; g = 2 * lam * b
        for x, w, a in zip(X, W, A):
            s = x @ b; m = s.max(); e = np.exp(s - m); p = e / e.sum(); q = p * w; q = q / max(q.sum(), 1e-300); v -= a * np.log(max(p[w].sum(), 1e-300)); g -= a * (x.T @ (q - p))
        return v, g
    return minimize(f, np.full(len(cols), .1), jac=True, method="L-BFGS-B", bounds=[(None, None) if c in R.FREE else (0, None) for c in cols]).x


def score(P):
    """P: [(season, rank, chance)]"""
    n = len(P); return {"n": n, "no1": sum(r == 1 for _, r, _ in P), "top3": sum(r <= 3 for _, r, _ in P), "ll": round(-float(np.mean([np.log(max(p, 1e-4)) for *_, p in P])), 3)} if n else None


LOG = []                                                                      # every out-of-sample prediction, for the calibration step


def walk(C, cols, lam, half, ys, fr, log=None):
    out = []; D = [c for c in C if c[1] == fr and c[3].any()]; miss = {c[0]: len(c[3]) for c in C if c[1] == fr and not c[3].any()}
    for y in ys:
        if y in miss: out.append((y, 99, 1e-4)); continue
        t = next((c for c in C if c[0] == y and c[1] == fr), None); tr = [c for c in D if c[0] < y]
        if t is None or len(tr) < 4: continue
        b = fit(tr, cols, lam, half, y - 1); s = t[2][cols].to_numpy(float) @ b; e = np.exp(s - s.max()); p = e / e.sum(); w = t[3]
        if log: LOG.append((log, y, fr, p, w.copy()))
        out.append((y, int(1 + (s > s[w].max()).sum()), float(p[w].max())))
    return out


def old(sp, k, y, fr, T, F):
    """the formulas the site used before (their weights were fitted on 2012-2020), asked at the same moments; the winner's rank"""
    t = T.get((y, fr)); z = R.z; P = T.get((y - 1, 1.0)); seen = rookies(sp, T, y) if k in ("roy", "calder") else set(); J = lambda f: json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f)))
    if t is None: return None
    if sp in ("nba", "wnba", "ncaam"):
        if k in ("mvp", "poy"):
            e = t[t.gp >= .6 * t.tg]; r = J({"nba": "results_mvp.json", "wnba": "results_wnba_mvp.json", "ncaam": "results_ncaam_poy.json"}[sp]); i = z(e.gs) + r["w"] * z(e.win) + (r["v"] * z(e.srs) if sp == "ncaam" else 0)
        elif sp != "nba": return None
        else:
            A = J("results_nba_awards.json")[k]["p"]
            if k == "dpoy": e = t[(t.gp >= .6 * t.tg) & (t.mn >= 20)]; i = A[0] * z(e.blk) + A[1] * z(e.stl) + A[2] * z(e.drb) - A[3] * z(e.allow) + A[4] * z(e.pm)
            elif k == "roy": e = t[~t.index.isin(seen) & (t.gp >= .5 * t.tg)]; i = z(e.gs) + A[0] * z(e.gp) + A[1] * z(e.win)
            elif k == "smoy": e = t[(t.starts < t.gp / 2) & (t.gp >= .6 * t.tg)]; i = z(e.gs) + A[0] * z(e.mn) + A[1] * z(e.win)
            else: e = t[t.gp >= .6 * t.tg].join(P[["gs", "mn", "gp"]], rsuffix="0", how="inner"); e = e[(e.gp0 >= 20) & (e.gs0 <= A[2])]; i = z(e.gs - e.gs0) + A[0] * z(e.gs) + A[1] * z(e.mn - e.mn0)
    elif sp == "nfl":
        if k == "mvp": e = t[(t.gp >= .58 * t.tg) & (t.yds > 0)]; i = z(e.epa) + J("results_nfl_mvp.json")["w"] * z(e.win)
        elif k == "dpoy": r = J("results_nfl_opoy_dpoy.json")["dpoy"]; w = r["wts"]; e = t[(t.gp >= .58 * t.tg) & ~t.pos.isin(R.OFFP | {"K", "P"})]; i = w["sk"] * z(e.sk) + w["qbh"] * z(e.qbh) + w["int"] * z(e.di) + w["pd"] * z(e.pd) + w["tfl"] * z(e.tfl) + r["w"] * z(e.win)
        elif k == "oroy": a, b = J("results_nfl_rookies.json")[k]["p"]; e = t[t.rook & t.pos.isin(R.OFFP) & (t.gp >= .35 * t.tg)]; i = z(e.epa) + a * z(e.yds) + b * z(e.td)
        elif k == "droy": w = J("results_nfl_rookies.json")[k]["p"]; e = t[t.rook & ~t.pos.isin(R.OFFP | {"K", "P", "LS"}) & (t.gp >= .35 * t.tg)]; i = w[0] * z(e.tk) + w[1] * z(e.sk) + w[2] * z(e.di) + w[3] * z(e.pd) + w[4] * z(e.tfl)
        else: return None
    elif sp == "nhl":
        g = t.pos == "G"
        if k == "hart": r = J("results_nhl_hart.json"); a = t[~g & (t.gp >= .6 * t.tg)]; b = t[g & (t.gp >= .45 * t.tg)]; i = pd.concat([z(a.pts) + r["w"] * z(a.win), r["k"] * z(b.gsaa) + r["w"] * z(b.win)]); e = pd.concat([a, b])
        elif k == "vezina": w, v = J("results_nhl_awards.json")[k]["p"]; e = t[g & (t.gp >= .45 * t.tg)]; i = z(e.gsaa) + w * z(e.gp) + v * z(e.win)
        elif k == "norris": w, v, u = J("results_nhl_awards.json")[k]["p"]; e = t[(t.pos == "D") & (t.gp >= .6 * t.tg)]; i = z(e.pts) + w * z(e.t) + v * z(e.pm) + u * z(e.win)
        else: w, v = J("results_nhl_awards.json")[k]["p"]; a = t[~g & ~t.index.isin(seen) & (t.gp >= .4 * t.tg)]; b = t[g & ~t.index.isin(seen) & (t.gp >= .35 * t.tg)]; i = pd.concat([z(a.pts / a.gp) + w * z(a.gp), v * z(b.gsaa)]); e = pd.concat([a, b])
    else: return None
    w = e.n.map(lambda n: R.ikey(n) in {R.ikey(x) for x in R._raw(sp, k, y)} if sp == "nhl" else R.key(n) in R.names(sp, k, y)).values
    return int(1 + (i > i[w].max()).sum()) if w.any() else 99


def run(sp):
    T = tables(sp); nm = json.load(open(os.path.join(C, "mlb_names.json"))) if sp == "mlb" else None; M = {}
    if nm: nm = {str(a): (b if isinstance(b, str) else b[0] if isinstance(b, list) else b.get("n")) for a, b in nm.items()}
    for k in R.HIST[sp]:
        if sp == "mlb" and k[:2] == "nl": continue
        if sp == "mlb": a, m1 = contests(sp, k, T, nm); b, m2 = contests(sp, "nl" + k[2:], T, nm); C_ = a + b; miss = m1 + m2; b_ = b
        else: C_, miss = contests(sp, k, T)
        ys = sorted({c[0] for c in C_}); cols = list(C_[0][2].columns); n = len(ys); te = ys[-(8 if n >= 18 else 6 if n >= 13 else 4):]; sel = [y for y in ys[5:] if y < te[0]][-10:] or [y for y in ys if y < te[0]][-2:]
        def W(lam, half, yy, fr):
            if sp != "mlb": return walk(C_, cols, lam, half, yy, fr)
            r = []                                                             # both leagues' votes teach one model
            for L in (a, b):
                for y in yy:
                    t = next((c for c in L if c[0] == y and c[1] == fr), None); tr = [c for c in C_ if c[0] < y and c[1] == fr and c[3].any()]
                    if t is None or len(tr) < 5: continue
                    if not t[3].any(): r.append((y, 99, 1e-4)); continue
                    bb = fit(tr, cols, lam, half, y - 1); s = t[2][cols].to_numpy(float) @ bb; e = np.exp(s - s.max()); p = e / e.sum(); w = t[3]
                    if yy is ys: LOG.append((f"{sp}-{k[2:]}", y, fr, p, w.copy()))
                    r.append((y, int(1 + (s > s[w].max()).sum()), float(p[w].max())))
            return r
        best = min(((np.mean([score(W(l, h, sel, fr))["ll"] for fr in (.5, 1.0)]), l, h) for l in (.1, .3, 1., 2.) for h in (0, 6)), key=lambda x: x[0]); _, lam, half = best
        test = {str(fr): {**score(W(lam, half, te, fr)), "seasons": [te[0], te[-1]]} for fr in R.FR}; det = W(lam, half, te, 1.0); base = {}
        for fr in R.FR:
            o = [x for x in (old(sp, k, y, fr, T, None) for y in te) if x is not None] if sp not in ("mlb", "ncaaf") else []
            if o: base[str(fr)] = {"no1": sum(x == 1 for x in o), "top3": sum(x <= 3 for x in o), "n": len(o)}
        last = max(ys); w = {str(fr): {c: round(float(v), 3) for c, v in zip(cols, fit([c for c in C_ if c[1] == fr and c[3].any()], cols, lam, half, last)) if abs(v) > .004} for fr in R.FR}
        tot = lambda r: sum(v["no1"] + v["top3"] for v in r.values()); use = "new" if not base or tot(test) >= tot(base) else "old"
        M[k if sp != "mlb" else k[2:]] = {"use": use, "lam": lam, "half": half, "votes": [ys[0], ys[-1]], "test": test, "before": base, "w": w}
        if use == "old" and base:                                              # the older formula keeps the job: learn only how far ahead its leader really is
            O, _ = contests(sp, k, T, old=True); m = M[k]; m["lam"] = .1; m["test"] = {str(fr): {**score(walk(O, ["idx"], .1, 0, te, fr)), "seasons": [te[0], te[-1]]} for fr in R.FR}
            m["w"] = {str(fr): {"idx": round(float(fit([c for c in O if c[1] == fr and c[3].any()], ["idx"], .1, 0, last)[0]), 3)} for fr in R.FR}; print("   keeps the old formula:", m["test"], m["w"])
        for fr in R.FR:                                                        # all seasons with at least five earlier votes, for the calibration
            if sp == "mlb": W(lam, half, ys, fr)
            elif M[k]["use"] == "old": walk(O, ["idx"], .1, 0, ys[5:], fr, f"{sp}-{k}")
            else: walk(C_, cols, lam, half, ys[5:], fr, f"{sp}-{k}")
        print(sp, k, "lam", lam, "half", half, "|", " ".join(f"{f}: {t['no1']}/{t['n']} top3 {t['top3']} ll {t['ll']}" for f, t in test.items()), "| OLD", " ".join(f"{b['no1']}/{b['n']} t{b['top3']}" for b in base.values()), use, "| miss", [m for m in miss if m[1] == 1.0], "\n   ", [(y, r, round(p, 2)) for y, r, p in det], "\n   ", w["1.0"], flush=True)
    return M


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
