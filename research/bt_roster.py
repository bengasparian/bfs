"""Does knowing who is on the team make BFS's team ratings better? (sports/strength.py)

Every game of past seasons is predicted from what was known that morning, with and without the roster rating. The weights are
fitted on the training seasons, scored on the test seasons, then refitted on all of them for the site (sports/params.json).
Also scored: "rank_acc", how well the ranking at eight points of a season lines up with what teams did in the rest of it.
    BFS_CACHE=<folder> python research/bt_roster.py nba|wnba|ncaam|mlb          (writes research/results_roster_<sport>.json)
    python research/bt_roster.py save                                           (puts all four into sports/params.json)"""
import sys, os, json, time
import numpy as np, pandas as pd
from scipy.optimize import minimize
from scipy.stats import spearmanr
from multiprocessing import Pool
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, ".."))
from sports import strength as ST, races as R, pranks as K, sources as S
from sports.model import PARAMS, add_rest, elo, situ_row
from sports.ratings import fit
FIRST = {"nba": 2016, "wnba": 2016, "ncaam": 2018, "mlb": 2016}; LAST = 2026; sp = sys.argv[1]; T0 = ST.T0
TRAIN_TO = 2021
REG_LIVE = {"nba": 1500, "wnba": 800, "ncaam": 800}      # what last seasons count for against this one, in minutes (0, 400, 800, 1500, 3000 and "never update" were tried; NBA and WNBA: the best on the training seasons)


def live_fit(D, L, ys):
    """this season so far on the scale of the full player rating: level = b0 + b1 x game score per 36 minutes + b2 x his team's margin per 36 with him on the floor"""
    A, Y, W = [], [], []; w = K.MODEL[sp]["w"]
    for y, (d, _) in zip(range(FIRST[sp], LAST + 1), L):
        if y not in ys: continue
        g = d.assign(k=(d.pid.astype(str) if sp == "ncaam" else d.n.map(K.nk)).values).groupby("k")[["mn", "gs", "pm"]].sum(); q = D[D.season == y].drop_duplicates("pid").set_index("pid"); j = g.join((sum(q[c] * x for c, x in w.items()) / q.den).rename("v"), how="inner"); j = j[j.mn >= 300]
        A.append(np.c_[np.ones(len(j)), 36 * j.gs / j.mn, 36 * j.pm / j.mn]); Y.append(j.v.to_numpy(float)); W.append(j.mn.to_numpy(float) ** .5)
    A, Y, W = np.vstack(A), np.concatenate(Y), np.concatenate(W); return {"b": [round(float(x), 4) for x in np.linalg.lstsq(A * W[:, None], Y * W, rcond=None)[0]], "reg": REG_LIVE[sp]}


def prior(sp, D, y):
    m = K.MODEL[sp]; s = K.level(D, list(m["w"]), y - 1, m["dec"], m["reg"], m["prior"])
    return K.prior_values(sp, s, m)


def season_games(y):
    if sp == "mlb": return ST.mlb_games(y)
    d = R.bball_games(sp, y); t = d.drop_duplicates(["gid", "tid"]); h = t[t.ha == "home"].merge(t[t.ha == "away"], on="gid")
    return d, pd.DataFrame({"gid": h.gid, "season": y, "t": (pd.to_datetime(h.date_x, utc=True) - T0).dt.total_seconds() / 86400, "home": h.tid_x.astype(str), "away": h.tid_y.astype(str), "margin": h.tp_x - h.tp_y})


def ridge(a):
    s, G, tm = a; p = PARAMS[sp]["bfs"]; day = np.floor(G.t).values; o = {}; ck = {}; ds = np.unique(day[G.season == s]); cks = set(ds[np.linspace(len(ds) * .12, len(ds) * .82, 8).astype(int)])
    for dd in ds:
        R_, h = fit(G, tm, dd, p, season=s)
        for i in np.where((day == dd) & (G.season == s).values)[0]: o[G.index[i]] = R_[G.home.iloc[i]] - R_[G.away.iloc[i]] + h
        if dd in cks: ck[dd] = R_
    return o, ck


def lr(A, y, l=1e-4):
    s = A.std(0); s[s == 0] = 1; Z = A / s; q = 2 * y - 1
    f = lambda b: (np.logaddexp(0, -q * (Z @ b)).mean() + l * b @ b, -(Z.T @ (q / (1 + np.exp(q * (Z @ b))))) / len(y) + 2 * l * b)
    return minimize(f, np.zeros(A.shape[1]), jac=True, method="L-BFGS-B").x / s


def lrn(D, c, y):
    """a team can't be rated worse for winning: a weight on results that comes out negative is dropped and the rest fitted again"""
    w = lr(D[c].to_numpy(float), y)
    for i, k in enumerate(c):
        if k in ("X", "Xe") and w[i] < 0: q = [x for x in c if x != k]; v = dict(zip(q, lr(D[q].to_numpy(float), y))); return np.array([v.get(x, 0.) for x in c])
    return w


def run():
    t0 = time.time(); ys = list(range(FIRST[sp], LAST + 1))
    with Pool(3) as pool: L = pool.map(season_games, ys)
    if sp == "mlb":
        G = pd.concat([pd.DataFrame({"gid": g.index, "season": y, "t": g.t.values, "home": g.home_team_id.astype(str).values, "away": g.away_team_id.astype(str).values, "margin": (g.home_score - g.away_score).values}) for y, (g, *_) in zip(ys, L)], ignore_index=True)
    else: G = pd.concat([x[1] for x in L], ignore_index=True)
    G["neutral"] = False; G = add_rest(G[G.margin != 0]); E = PARAMS[sp]["elo"]; Xe, _, EH, _ = elo(G, E["K"], E["home"], E["revert"], E["mov"]); G["Xe"] = Xe / 25
    J = []
    for s in ys[1:]: q = G[(G.season >= s - 1) & (G.season <= s)]; J.append((s, q, sorted(set(q.home) | set(q.away))))
    with Pool(4) as pool: rr = pool.map(ridge, J, chunksize=1)
    G["X"] = pd.concat([pd.Series(o) for o, _ in rr]); CK = {s: c for (s, _, _), (_, c) in zip(J, rr)}; AT = {}
    if sp == "mlb":
        rows = {}; M = ST.Mlb()
        def each(r, H, A, sh, sa): rows[r.Index] = (H[0] - A[0], H[1] - A[1], H[2] - A[2], (sh - H[2]) - (sa - A[2]))
        for y, g in zip(ys, L):
            M.games(g, lambda r, H, A, sh, sa: (each(r, H, A, sh, sa), AT.setdefault(("g", y), []).append((r.t, str(r.home_team_id), H, str(r.away_team_id), A))))
        Z = np.array([rows.get(i, (0, 0, 0, 0)) for i in G.gid]); G["lin"], G["pen"], G["rot"], G["d"] = Z.T; ex = [["lin", "pen", "rot"], ["lin", "pen", "rot", "d"]]
    else:
        D = pd.concat([pd.read_parquet(os.path.join(S.CACHE, f"fit_{sp}_{y}.parquet")) for y in range(FIRST[sp] - (2 if sp != "ncaam" else 1), LAST + 1)], ignore_index=True); D["pid"] = D.pid.astype(str); D["grp"] = "ALL"; A = {}; LV = live_fit(D, L, range(FIRST[sp], TRAIN_TO + 1)); LIVE = live_fit(D, L, ys)
        if os.environ.get("FIXED"): LV = LIVE = None      # last seasons' levels only, to see what moving them with this season adds
        print(sp, "live levels", LV, LIVE, flush=True)
        for y, (d, _) in zip(ys, L):
            if y == ys[0]: continue
            B = ST.bball(sp, d, prior(sp, D, y), LV if y > TRAIN_TO else LIVE)
            for t, b in B.items():
                for dt, gid, a, aT, a0 in b["rows"]: A[gid, t] = (a, aT); AT.setdefault((t, y), []).append(((pd.Timestamp(dt, tz="UTC") - T0).total_seconds() / 86400, a0))
        g = lambda c, i: np.array([(A.get((x, t)) or (None, None))[i] for x, t in zip(G.gid, G[c])], float)
        a = g("home", 0) - g("away", 0); aT = g("home", 1) - g("away", 1); G["a"] = np.nan_to_num(a); G["d"] = np.nan_to_num(aT - a); ex = [["a"]] + ([["a", "d"]] if sp != "ncaam" else [])
    G = G[G.season > ys[0]].copy(); s_ = np.array([situ_row(sp, a, b) for a, b in zip(G.rest_h, G.rest_a)]); G["s1"], G["s2"] = s_.T; G["home1"] = 1.; B = ["X", "Xe", "s1", "s2"]
    n = {}; e = []
    for s, h, a in zip(G.season, G.home, G.away): k = n.setdefault(s, {}); e.append(1 / (min(k.get(h, 0), k.get(a, 0)) + 3)); k[h] = k.get(h, 0) + 1; k[a] = k.get(a, 0) + 1
    G["early"] = e; tail = ["home1"] + (["early"] if sp == "ncaam" else []); tr = G[G.season <= TRAIN_TO]; te = G[G.season > TRAIN_TO]; y = (te.margin > 0).to_numpy(float); out = {}; LL = {}; W = {}
    for nm, c in [("base", [])] + [("roster", x) for x in ex[:1]] + [("game", x) for x in ex[1:]]:
        c = B + c + tail; w = lrn(tr, c, (tr.margin > 0).to_numpy(float)); z = te[c].to_numpy(float) @ w; LL[nm] = np.logaddexp(0, -(2 * y - 1) * z); pr = 1 / (1 + np.exp(-z)); W[nm] = dict(zip(c, w))
        out[nm] = {"logloss": float(LL[nm].mean()), "brier": float(((pr - y) ** 2).mean()), "picked": float(((z > 0) == (y > 0)).mean()), "games": len(y), "w": {k: round(float(v), 5) for k, v in zip(c, w)}}
    G.to_pickle(os.path.join(S.CACHE, f"bt_games_{sp}.pkl"))      # every game with its parts (research/bt_early.py reads it)
    rng = np.random.default_rng(0)
    for nm in list(LL)[1:]:
        d = LL["base"] - LL[nm]; b = [d[rng.integers(0, len(d), len(d))].mean() for _ in range(2000)]; out[nm]["gain"] = [float(d.mean()), *map(float, np.quantile(b, [.025, .975]))]; out[nm]["by_season"] = {int(s): round(float(d[(te.season == s).values].mean()), 4) for s in sorted(te.season.unique())}
    # the ranking against the rest of the season
    acc = {"base": [], "roster": []}; cols = ex[0]
    for s in range(TRAIN_TO + 1, LAST + 1):
        gs = G[G.season == s]
        for dd, R_ in CK[s].items():
            rest = gs[gs.t >= dd]; m = pd.concat([rest.set_index("home").margin, -rest.set_index("away").margin]); m = m[m.groupby(level=0).transform("size") >= 5].groupby(level=0).mean(); R0 = {t: h for t, h in ((t, [r for q, r in EH.get(t, []) if q < dd]) for t in m.index) if h}
            if sp == "mlb":
                a = {}
                for t, h, H, v, V in AT["g", s]:
                    if t < dd: a[h] = H; a[v] = V
            else: a = {t: ([x for q, x in AT.get((t, s), []) if q < dd and x is not None] or [None])[-1] for t in m.index}
            use = [t for t in m.index if t in R0 and a.get(t) is not None]
            if len(use) < 8: continue
            for nm in acc:
                w = W[nm]; P = [w["X"] * R_[t] + w["Xe"] * R0[t][-1] / 25 + (0 if nm == "base" else float(np.dot([w[c] for c in cols], np.atleast_1d(a[t])))) for t in use]; acc[nm].append(spearmanr(P, m[use]).statistic)
    for nm in acc: out[nm]["rank_acc"] = round(float(np.mean(acc[nm])), 4)
    al = {}
    for c in ex: w = lrn(G, B + c + tail, (G.margin > 0).to_numpy(float)); al[len(c)] = dict(zip(B + c + tail, [round(float(x), 5) for x in w]))
    out["final"] = al[len(ex[0])]; out["final_game"] = al[len(ex[-1])]; out.update({"live": LIVE} if sp != "mlb" else {}); out["seasons"] = [TRAIN_TO + 1, LAST]; out["train"] = [ys[1], TRAIN_TO]
    json.dump(out, open(os.path.join(HERE, f"results_roster_{sp}{'_fixed' if os.environ.get('FIXED') else ''}.json"), "w"), indent=1); print(json.dumps(out)); print(sp, round(time.time() - t0), "s")


if __name__ == "__main__":
    if sp != "save": run(); sys.exit()
    F = os.path.join(HERE, "..", "sports", "params.json"); P = json.load(open(F))
    for s in sys.argv[2:] or ("nba", "wnba", "ncaam", "mlb"):
        o = json.load(open(os.path.join(HERE, f"results_roster_{s}.json"))); g = o["final_game"]; r = lambda x: {k: (round(v, 5) if isinstance(v, float) else v) for k, v in x.items() if k not in ("w", "by_season")}
        P[s]["roster"] = {"coef": [g["X"], g["Xe"], g["s1"], g["s2"], 1.0 if s == "mlb" else g["a"], g["home1"]], **({"w": [g["lin"], g["pen"], g["rot"]]} if s == "mlb" else {}), **({"out": g["d"]} if "d" in g else {}), **({"live": o["live"]} if "live" in o else {}),
                          # "rank": only used in the rankings themselves where that made them better at saying who wins the rest of the season
                          **({"home_early": g["early"]} if "early" in g else {}), "rank": o["roster"]["rank_acc"] > o["base"]["rank_acc"], "test": {"before": r(o["base"]), "roster": r(o["roster"]), **({"game": r(o["game"])} if "game" in o else {})}, "seasons": o["seasons"], "train": o["train"]}
    json.dump(P, open(F, "w"), indent=1); print({s: P[s]["roster"] for s in sys.argv[2:] or ("nba", "wnba", "ncaam", "mlb")})
