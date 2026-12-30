"""Who is on the team, in hockey and football: does it make the win chances and the rankings better?

Hockey: every player's level from past seasons (goals added per 60 minutes, goalies' goals saved), averaged over who has been playing (sports/strength.py nhl()).
Football: every position's players by their rating and their share of the snaps, plus their hidden impact on teammates (sports/impact.py unit()). Ratings are remade
after weeks 3, 6, 9, 12 and 15; what a rating is worth on the field and the hidden impact come from the seasons before.
Each season is predicted with weights fitted on the other seasons; a ranking is checked against each team's average margin in the games still to come.
Hockey: better chances and a better ranking. Football: much better chances for games without a line, but the ranking the site already had stayed the best one: over
some weeks results already hold what the players and their hidden impact do for a team, so it isn't counted twice there.

    BFS_CACHE=<folder> BFS_KEEP=1 [BFS_LINES=<folder>] python research/bt_lineup.py nhl|nfl      (nhl: after research/players_fit.py nhl and research/lines_bt.py nhl)
    python research/bt_lineup.py save                                  (puts the weights and the results into sports/params.json)"""
import sys, os, json
import numpy as np, pandas as pd
from multiprocessing import Pool
from scipy.stats import spearmanr
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..")); sys.path.insert(0, HERE)
sp = sys.argv[1]; sys.argv = ["lines_bt.py", sp]
from lines_bt import lr, score, strong
from sports import sources as S, strength as ST, pranks as K, impact as IP
from sports.games import from_sdv, from_nflverse, T0
from sports.model import PARAMS, add_rest, elo, situ_row
from sports.ratings import fit


def leave_out(Q, sets):
    """{name: columns} -> the losses, the weights without each season, and the final ones"""
    y = (Q.margin > 0).to_numpy(float); L = {}; W = {}; O = {}
    for nm, c in sets.items():
        A = Q[c].to_numpy(float); z = np.zeros(len(Q)); pos = [i for i, k in enumerate(c) if k not in ("s1", "s2", "home1")]
        for s in Q.season.unique(): m = (Q.season == s).to_numpy(); w = lr(A[~m], y[~m], pos=pos); W[nm, s] = dict(zip(c, w)); z[m] = A[m] @ w
        L[nm] = np.logaddexp(0, -(2 * y - 1) * z); O["strong"] = strong(z, y, Q.season.to_numpy()); O["by_season"] = {int(s): score(z[(Q.season == s).to_numpy()], y[(Q.season == s).to_numpy()])["picked"] for s in Q.season.unique()}; O[nm] = {**score(z, y), "w": {k: round(float(v), 5) for k, v in zip(c, lr(A, y, pos=pos))}}
    b = L[next(iter(sets))]      # "strong" and "by_season" are those of the last set, the full formula
    for nm in list(sets)[1:]: d = b - L[nm]; g = pd.Series(d).groupby(Q.season.to_numpy()).mean(); O[nm]["gain"] = [round(float(d.mean()), 5), round(float(d.std() / len(d) ** .5), 5)]; O[nm]["seasons"] = [int((g > 0).sum()), len(g)]
    return O, W


def job(a):
    d, s, Q, tm, ps = a; return d, [fit(q[(q.t < d) & (q.season >= s - 1)], tm, d, p, season=s)[0] for q, p in zip(Q, ps)]


def checkpoints(G, extra, ps, cuts, seasons):
    """the ratings on some days of every season: {day: [results, shots or market]}"""
    Q = [G[["t", "season", "home", "away", "neutral", "margin"]], G[G[extra].notna()].assign(margin=lambda x: x[extra])[["t", "season", "home", "away", "neutral", "margin"]]]; tm = sorted(set(G.home) | set(G.away)); J = []
    for s in seasons:
        for d in cuts(G[G.season == s]): J.append((float(d), s, [q[(q.season >= s - 1) & (q.season <= s)] for q in Q], tm, ps))
    with Pool(4) as p: return {(a[1], d): r for a, (d, r) in zip(J, p.map(job, J, chunksize=2))}


def hockey():
    G = pd.read_pickle(os.path.join(S.CACHE, "lines_nhl.pkl")); G = G.dropna(subset=["X", "Xe", "Xs", "a", "d", "ga"]).reset_index(drop=True); G = G[~G.post.astype(bool)] if "post" in G else G
    T = ["home1"]; B = ["X", "Xe", "s1", "s2", "Xs"]; O, W = leave_out(G, {"before": B + T, "roster": B + ["a", "ga"] + T, "game": B + ["a", "d", "ga"] + T})
    D = pd.concat([pd.read_parquet(os.path.join(S.CACHE, f"fit_nhl_{y}.parquet")) for y in range(2015, 2026)], ignore_index=True); D["pid"] = D.pid.astype(str); V = {}; at = {i: (h, a) for i, h, a in zip(G.id, G.home, G.away)}; ys = sorted(G.season.unique())
    for y in ys:
        v, g, mu = K.nhl_priors(D, y - 1)
        for b in ST.nhl(ST.nhl_games(y), {"v": v, "g": g, "mu": mu}).values():
            for dt, gid, home, u, o in b["rows"]:
                e = at.get(f"nhl{gid}")
                if e: V.setdefault((y, e[0 if home else 1]), []).append(((pd.Timestamp(dt + " 23:00", tz="UTC") - T0).total_seconds() / 86400, u))
    A = from_sdv("nhl", 2026); A = A[A.done & A.margin.notna() & (A.margin != 0)].sort_values("t").reset_index(drop=True); A["sh"] = A.id.map(pd.read_pickle(os.path.join(S.CACHE, "lines_nhl.pkl")).set_index("id").shots)
    e = PARAMS["nhl"]["elo"]; EH = elo(A, e["K"], e["home"], e["revert"], e["mov"])[2]; cut = lambda g: (lambda d: d[np.linspace(len(d) * .12, len(d) * .82, 8).astype(int)])(np.unique(np.floor(g.t[~g.post.astype(bool)])))
    CK = checkpoints(A, "sh", [PARAMS["nhl"]["bfs"], PARAMS["nhl"]["shots"]["rating"]], cut, ys); acc = {"before": [], "game": []}
    for (s, d), (R, X) in CK.items():
        g = G[(G.season == s) & (G.t >= d)]; m = pd.concat([g.set_index("home").margin, -g.set_index("away").margin]).groupby(level=0).mean(); u = {t: [v for q, v in V.get((s, t), []) if q < d] for t in m.index}; use = [t for t in m.index if u[t]]
        for nm in acc: w = W[nm, s]; acc[nm].append(spearmanr([w["X"] * R[t] + w["Xe"] * [r for q, r in EH[t] if q < d][-1] / 25 + w["Xs"] * X[t] + w.get("a", 0) * u[t][-1][0] + w.get("ga", 0) * u[t][-1][1] for t in use], m[use]).statistic)
    x = np.array(acc["game"]) - acc["before"]; O["before"]["rank_acc"], O["game"]["rank_acc"] = (round(float(np.mean(v)), 4) for v in acc.values()); O["rank"] = [int((x > 0).sum()), len(x)]
    return {**O, "seasons_used": [int(ys[0]), int(ys[-1])]}


WK = (3, 6, 9, 12, 15); YS = range(2019, 2027)


def football():
    P = K.nfl_people(False); pos = IP.positions(P); pf = P.reset_index().dropna(subset=["pfr_id"]).drop_duplicates("pfr_id").set_index("pfr_id").gsis_id; tb = K.nfl_table(P); keep = K.grab; wk = [99]
    def cut(*a, **k): d = keep(*a, **k); return d[d.week <= wk[0]] if d is not None and wk[0] < 99 and "week" in d else d
    fr = lambda t, y: t.assign(season=y, pid=t.pid.astype(str), grp=t.pid.map(P.grp).fillna(t.grp)); D = pd.concat([fr(tb(y, False), y) for y in range(2016, 2027)], ignore_index=True); Z = {}; H = {}; K.grab = cut
    for y in YS:
        Z[y, 0] = K.nfl_base(D[D.season < y], y - 1); H[y] = K.nfl_impact(D[D.season < y], P, y - 1, now=False)[:2]
        for w in WK: wk[0] = w; Z[y, w] = K.nfl_base(pd.concat([D[D.season < y], fr(tb(y, False), y)], ignore_index=True), y)
        wk[0] = 99
    K.grab = keep; N = pd.concat([K.grab(f"{K.NFLV}snap_counts/snap_counts_{y}.parquet", f"nflv_snaps_{y}.parquet", False) for y in range(2017, 2027)]); N = ST.nfl_snaps(N, pf, pos); slots = ST.nfl_slots(N)
    G = from_nflverse(2026).replace({"home": IP.OLD, "away": IP.OLD}); G = G[G.done & G.margin.notna()].sort_values("t").reset_index(drop=True); G = add_rest(G); e = PARAMS["nfl"]["elo"]; x = elo(G, e["K"], e["home"], e["revert"], e["mov"]); G["Xe"] = x[0] / 25; EH = x[2]
    week = dict(zip(G.id, G.week)); ex = {}; now = {}; LV = {}; N["t"] = N.game_id.map(dict(zip(G.id, G.t)))
    for (t, gid, tm), q in N[N.t.notna()].sort_values("t", kind="stable").groupby(["t", "game_id", "team"], sort=False):
        y = int(gid[:4])
        if y in H:
            z = Z[y, max(c for c in (0,) + WK if c < week[gid])]; q_, co = H[y]; im = now.setdefault(("imp", y), IP.total(q_).to_dict()); u = IP.unit(list(q.pid), {i: ex[i][0] / ex[i][1] for i in q.pid if i in ex}, pos, z, im, co, slots); LV[gid, tm] = u; now.setdefault((y, tm), []).append((t, u))
        for i, s in zip(q.pid, q.sh): a = ex.get(i, (0., 0.)); ex[i] = (a[0] * IP.SDEC + s, a[1] * IP.SDEC + 1)
    for j, c in enumerate(("v", "i")): G[c] = [LV.get((g, h), (np.nan, np.nan))[j] - LV.get((g, a), (np.nan, np.nan))[j] for g, h, a in zip(G.id, G.home, G.away)]
    G["s1"] = [situ_row("nfl", a, b)[0] for a, b in zip(G.rest_h, G.rest_a)]; G["home1"] = 1 - G.neutral.astype(float); ps = [PARAMS["nfl"]["bfs"], PARAMS["nfl"]["market"]["rating"]]
    first = lambda g: [g[g.week == w].t.min() - 1 for w in sorted(g.week.unique())]; CK = checkpoints(G, "spread", ps, first, YS); st = {}
    for (s, d) in CK: st.setdefault(s, []).append(d)
    X = []
    for s, t, h, a, n in zip(G.season, G.t, G.home, G.away, G.neutral):
        c = [d for d in st.get(s, []) if d <= t]
        X.append([CK[s, max(c)][k][h] - CK[s, max(c)][k][a] for k in (0, 1)] if c else [np.nan, np.nan])
    G["X"], G["Xa"] = np.array(X).T; Q = G[G.X.notna() & G.v.notna() & (G.margin != 0)].reset_index(drop=True)
    B = ["X", "Xe", "s1", "Xa"]; O, _ = leave_out(Q, {"before": B + ["home1"], "roster": B + ["v", "home1"], "game": B + ["v", "i", "home1"]}); R = []
    for (s, d), (r0, r1) in CK.items():      # the ranking: each team's margins in the games to come, its opponents' strength taken out
        g = G[(G.season == s) & (G.t >= d) & ~G.post.astype(bool)]
        w0 = g.week.min() if len(g) else 99
        if w0 not in (3, 5, 7, 9, 11, 13, 15) or g.week.nunique() < 2: continue
        q = pd.concat([pd.DataFrame({"t": g.home, "o": g.away, "m": g.margin - 1.5}), pd.DataFrame({"t": g.away, "o": g.home, "m": -g.margin + 1.5})]); q["m"] += q.o.map(r0)
        for t, m in q.groupby("t").m:
            h = [v for a, v in now.get((s, t), []) if a < d]
            if h: h = np.array(h[-4:]).mean(0); R.append((s, w0, t, m.mean(), len(m), r0[t], [v for a, v in EH[t] if a < d][-1] / 25, r1[t], h[0], h[1]))
    F = pd.DataFrame(R, columns="s w t y n X Xe Xa v i".split())
    for c in ("y", "X", "Xe", "Xa", "v", "i"): F[c] -= F.groupby(["s", "w"])[c].transform("mean")
    def rk(d, c): A = d[c].to_numpy(); sd = A.std(0); A = A / sd; W = d.n.to_numpy(); return np.clip(np.linalg.solve(A.T @ (A * W[:, None]) + 200 * np.eye(len(c)), A.T @ (W * d.y.to_numpy())) / sd, 0, None)
    acc = {}
    for nm, c in (("before", ["X", "Xe", "Xa"]), ("game", ["X", "Xe", "Xa", "v", "i"])):
        o = []
        for s in F.s.unique():
            b = rk(F[F.s != s], c); q = F[F.s == s]; q = q.assign(p=q[c].to_numpy() @ b); o += [(s, w, spearmanr(k.p, k.y).statistic) for w, k in q.groupby("w")]
        acc[nm] = pd.DataFrame(o, columns=["s", "w", "r"])
    x = acc["game"].r - acc["before"].r; O["before"]["rank_acc"], O["game"]["rank_acc"] = (round(float(v.r.mean()), 4) for v in acc.values()); O["rank"] = [int((x > 0).sum()), len(x), int((x.groupby(acc["game"].s).mean() > 0).sum()), F.s.nunique()]
    w = PARAMS["nfl"]["market"]["with_rating"]; q = F.assign(p=F.X * w[0] + F.Xe * w[1] + F.Xa * w[3]); O["rank_now"] = round(float(np.mean([spearmanr(k.p, k.y).statistic for _, k in q.groupby(["s", "w"])])), 4)      # the ranking as the site makes it: better than both
    O["slots"] = {a: round(v, 3) for a, v in slots.items()}; return {**O, "seasons_used": [YS[0], YS[-1]]}


def save():
    F = os.path.join(HERE, "..", "sports", "params.json"); P = json.load(open(F)); r = lambda x: {k: v for k, v in x.items() if k != "w"}
    for s in ("nhl", "nfl"):
        o = json.load(open(os.path.join(HERE, f"results_lineup_{s}.json"))); w = o["game"]["w"]; t = {"before": r(o["before"]), "roster": r(o["roster"]), "game": r(o["game"])}
        if s == "nhl": P[s]["roster"] = {"coef": [w["X"], w["Xe"], w["s1"], w["s2"], 1.0, w["home1"]], "xs": w["Xs"], "w": [w["a"], w["ga"]], "out": 1.0, "ow": w["d"], "rank": True}
        else: P[s]["roster"] = {"coef": [w["X"], w["Xe"], w["s1"], 0.0, 1.0, w["home1"]], "xs": w["Xa"], "w": [w["v"], w["i"]], "out": 0.0, "rank": False, "rank_now": o["rank_now"], "slots": o["slots"]}
        if s == "nfl": P[s]["lines"]["strong_no"] = o["strong"]; P[s]["lines"]["by_season_no"].update(o["by_season"])
        P[s]["roster"].update({"test": t, "beat": o["rank"], "seasons": o["seasons_used"], "train": "every season with weights fitted on the others"})
    json.dump(P, open(F, "w"), indent=1); print({s: P[s]["roster"] for s in ("nhl", "nfl")})


if __name__ == "__main__":
    if sp == "save": save()
    else:
        o = hockey() if sp == "nhl" else football(); json.dump(o, open(os.path.join(HERE, f"results_lineup_{sp}.json"), "w"), indent=1); print(json.dumps(o))
