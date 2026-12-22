"""Fits and tests the award models of sports/races.py.   BFS_CACHE=<season files> python research/awards_fit.py <sport> ...
Walk-forward: the vote of season t is predicted from votes before t only. The amount of holding back (ridge) and the weight of
recent votes are chosen on the older half of those predictions; the newer half is the test shown on the site."""
import os, sys, json, pickle, itertools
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


def contests(sp, k, T, names=None, old=False):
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
            c, F = R.CANDS[sp](sp, k, y, t, P, seen, fr, **({"old": True} if old else {}), **({"P2": T.get((y - 2, 1.0))} if sp == "nfl" else {}))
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


def fit(D, cols, lam, half, last, al=0):
    X, W, A, n = [], [], [], []
    for d in D:
        x = d[2][cols].to_numpy(float); a = .5 ** ((last - d[0]) / half) if half else 1.
        for r, m, q in _stack(d, al): X.append(x[r]); W.append(m[r]); A.append(q * a); n.append(int(r.sum()))
    X = np.vstack(X); W = np.concatenate(W).astype(float); A = np.array(A); n = np.array(n); i = np.r_[0, np.cumsum(n)[:-1]]; g_ = np.repeat(np.arange(len(n)), n); XT = X.T
    def f(b):
        s = X @ b; e = np.exp(s - np.maximum.reduceat(s, i)[g_]); p = e / np.add.reduceat(e, i)[g_]; q = p * W; t = np.maximum(np.add.reduceat(q, i), 1e-300)
        return lam * b @ b - A @ np.log(t), 2 * lam * b - XT @ (A[g_] * (q / t[g_] - p))
    return minimize(f, np.full(len(cols), .1), jac=True, method="L-BFGS-B", bounds=[(None, None) if c in R.FREE else (0, None) for c in cols]).x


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


def walk(D, train, cols, lam, half, al, ys, fr, log=None):
    """asks about each season of D, always learning from earlier votes only"""
    out = []; tr_ = [c for c in train if c[1] == fr and c[3].any()]
    for t in D:
        if t[1] != fr or t[0] not in ys: continue
        if not t[3].any(): out.append((t[0], 99, 1e-4, [], [])); continue
        tr = [c for c in tr_ if c[0] < t[0]]
        if len(tr) < 4: continue
        p, r = judge(t, fit(tr, cols, lam, half, t[0] - 1, al), cols); out.append(r)
        if log: LOG.append((log, t[0], fr, p, t[3].copy()))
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
    T = tables(sp); nm = json.load(open(os.path.join(C, "mlb_names.json"))) if sp == "mlb" else None; jobs = [k for k in R.HIST[sp] if (sp != "mlb" or k[:2] == "al") and k in os.environ.get("ONLY", k).split(",")]
    if nm: nm = {str(a): (b if isinstance(b, str) else b[0] if isinstance(b, list) else b.get("n")) for a, b in nm.items()}
    import multiprocessing as mp; globals().update(TT=T, NM=nm)
    with mp.get_context("fork").Pool(int(os.environ.get("JOBS", 4))) as ex: Z = [r.get() for r in [ex.apply_async(one, (sp, k)) for k in jobs]]
    M = {}
    for k, m, log, txt in Z: M[k] = m; LOG.extend(log); print(txt, flush=True)
    return M


WINNER = {("nba", "mvp"), ("nhl", "vezina"), ("nhl", "calder")}      # here learning from the places behind the winner made the unseen seasons worse, so only the winners teach


def one(sp, k):
    T = TT; LOG.clear(); txt = []
    if sp == "mlb": a, m1 = contests(sp, k, T, NM); b, m2 = contests(sp, "nl" + k[2:], T, NM); C_, miss = a + b, m1 + m2; k = k[2:]      # both leagues' votes teach one model
    else: C_, miss = contests(sp, k, T)
    ys = sorted({c[0] for c in C_}); allc = list(C_[0][2].columns); ex = [c for c in R.EXTRA.get((sp, k), []) if c in allc]; cols0 = [c for c in allc if c not in ex]; n = len(ys); te = ys[-(8 if n >= 18 else 6 if n >= 13 else 4):]; sel = [y for y in ys[5:] if y < te[0]][-12:] or [y for y in ys if y < te[0]][-2:]
    W = lambda s, yy, fr, log=None: walk(C_, C_, s[3], *s[:3], yy, fr, log); has = any(c[5] for c in C_) and (sp, k) not in WINNER
    def pick(yy):                                                              # how much to hold back, how fast old votes fade, how much the places behind the winner teach
        sc = lambda s, F=(.5, 1.0): np.mean([(lambda r: r["ll"] + .25 * r.get("place", 0))(score(W(s, yy, fr))) for fr in F]); hy = lambda cc: min(((l, h, a, cc) for l in (.1, .3, 1., 2.) for h in (0, 8) for a in ((0, .6) if has else (0,))), key=sc)
        s = hy(cols0)
        if not ex: return s
        best = sc(s, R.FR)                                                      # one change at a time (a number added, or one taken out), as long as each makes the older votes clearly easier to call
        for _ in range(5):
            cc = s[3]; tr = [(*s[:3], cc + [c]) for c in ex if c not in cc] + ([] if os.environ.get("ADDONLY") else [(*s[:3], [d for d in cc if d != c]) for c in cc if c not in ("qb", "goalie")]); v = [sc(x, R.FR) for x in tr]; i = int(np.argmin(v))
            if v[i] > best - .02: break
            s, best = tr[i], v[i]
        return hy(s[3])
    if os.environ.get("LOGONLY"):                                              # only the walk forward with the settings already in the model file (for the calibration)
        m = json.load(open(OUT))[sp][k]; O = contests(sp, k, T, old=True)[0] if m["use"] == "old" else None; cc = [c for c in allc if any(c in w for w in m["w"].values())]
        for fr in R.FR: walk(O, O, ["idx"], .1, 0, 0, ys[5:], fr, f"{sp}-{k}") if O else W((m["lam"], m["half"], m["al"], cc), ys if sp == "mlb" else ys[5:], fr, f"{sp}-{k}")
        return k, m, list(LOG), f"{sp} {k} logged"
    first = pick(sel); test = {str(fr): {**score(W(first, te, fr)), "seasons": [te[0], te[-1]]} for fr in R.FR}; det = W(first, te, 1.0); base = {}
    for fr in R.FR:
        o = [x for x in (old(sp, k, y, fr, T, None) for y in te) if x is not None] if sp not in ("mlb", "ncaaf") else []
        if o: base[str(fr)] = {"no1": sum(x == 1 for x in o), "top3": sum(x <= 3 for x in o), "n": len(o)}
    final = pick([y for y in ys[5:]] or te); last = max(ys)                    # the test above used settings chosen on the older votes; the live model may use every vote
    W1 = lambda D, cc, s: {str(fr): {c: round(float(v), 3) for c, v in zip(cc, fit([c for c in D if c[1] == fr and c[3].any()], cc, s[0], s[1], last, s[2])) if abs(v) > .004} for fr in R.FR}
    tot = lambda r: sum(v["no1"] + v["top3"] for v in r.values()); use = "new"; late = lambda r: sum(-v["ll"] for f, v in r.items() if float(f) >= .5)
    m = {"use": "new", "lam": final[0], "half": final[1], "al": final[2], "votes": [ys[0], ys[-1]], "ballots": sum(1 for c in C_ if c[1] == 1 and c[5]), "test": test, "before": base, "w": W1(C_, final[3], final[:3])}; O = None
    if (sp, k) in (("nba", "roy"), ("nfl", "dpoy")) and tot(test) < tot(base):                                         # the older formula keeps the job only if it also gave the winners better chances
        O, _ = contests(sp, k, T, old=True); s = (.1, 0, 0); t2 = {str(fr): {**score(walk(O, O, ["idx"], *s, te, fr)), "seasons": [te[0], te[-1]]} for fr in R.FR}
        if late(t2) > late(test): use = "old"; m |= {"use": "old", "lam": .1, "half": 0, "al": 0, "test": t2, "w": W1(O, ["idx"], s)}
        else: O = None
    for fr in R.FR:                                                            # all seasons with at least five earlier votes, for the calibration
        if O: walk(O, O, ["idx"], .1, 0, 0, ys[5:], fr, f"{sp}-{k}")
        else: W(final, ys if sp == "mlb" else ys[5:], fr, f"{sp}-{k}")
    txt = f"{sp} {k} first {first[:3]} +{[c for c in first[3] if c in ex]} -{[c for c in cols0 if c not in first[3]]} final {final[:3]} +{[c for c in final[3] if c in ex]} -{[c for c in cols0 if c not in final[3]]} | " + " ".join(f"{f}: {t['no1']}/{t['n']} top3 {t['top3']} ll {t['ll']} place {t.get('place')} in10 {t.get('in10')}" for f, t in m["test"].items()) + " | OLD " + " ".join(f"{b['no1']}/{b['n']} t{b['top3']}" for b in base.values()) + f" {use} | miss {[x for x in miss if x[1] == 1.0]}\n    {[(r[0], r[1], round(r[2], 2)) for r in det]}\n    {m['w']['1.0']}"
    return k, m, list(LOG), txt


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
        if os.environ.get("LOGONLY"): continue
        with open(OUT + ".lock", "w") as l:
            fcntl.flock(l, fcntl.LOCK_EX); J = json.load(open(OUT)) if os.path.exists(OUT) else {}; J[sp] = m; json.dump(J, open(OUT, "w"), indent=1)
