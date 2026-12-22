"""What lasts? For every number BFS's deep dives lean on, how well a team's first half of a season predicts its second half.

Each finished season is split in two by date for every team; the correlation between the two halves, across the league, says how much of
a number is the team and how much is the moment (1 = carries over completely, 0 = the first half tells you nothing). Correlations are
averaged over seasons (Fisher z). Also: what became of teams with an extreme PDO, and how much of a big Box Plus/Minus jump players kept.
The deep dives quote these numbers from sports/lasts.json, so "this part tends to last" is a measurement, not a feel.

Run from the repo root (downloads finished seasons once):  python research/what_lasts.py nba|nbax|nhl|nfl|bpm [seasons ...]; then: python research/what_lasts.py save
"""
import sys, os, json, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import numpy as np, pandas as pd
from sports import sources as S
HERE = os.path.dirname(os.path.abspath(__file__)); OUTF = os.path.join(HERE, "..", "sports", "lasts.json"); PART = os.path.join(S.CACHE, "lasts_{}.json")


def halves(T, fac, keys, minhalf):
    A, B_ = {}, {}
    for t, g in T.groupby("team"):
        g = g.sort_values("date"); n = len(g) // 2
        if n < minhalf: continue
        A[t], B_[t] = fac(g.iloc[:n]), fac(g.iloc[n:])
    return {k: float(np.corrcoef([A[t][k] for t in A], [B_[t][k] for t in A])[0, 1]) for k in keys} if len(A) >= 20 else None


def nba(years):
    from sports import deep_bb as B
    keys = ["ortg", "drtg", "net", "efg", "tov", "orb", "ftr", "o_efg", "o_tov", "drb", "o_ftr", "tp", "o_tp", "two", "o_two", "pace"]; out = []
    for y in years:
        def sdv(rel, name, refresh=True):
            d = S.sdv(rel, name, refresh=False)
            return d.head(400) if d is not None and "player" in rel else d
        T, _ = B.load("nba", y, sdv)
        if T is None: continue
        c = T.team.value_counts(); T = T[T.team.isin(c[c > 50].index)]
        T = pd.concat([g.sort_values("date").head(82) for _, g in T.groupby("team")])
        r = halves(T, B.factors, keys, 25)
        if r: out.append((y, r)); print(y, {k: round(v, 2) for k, v in r.items()}, flush=True)
    return {"r": out}


def nbax(years):
    """the numbers only the "hidden number" pieces use (close games, big leads lost, comebacks, bench share, paint, points off turnovers, free-throw gap),
    players' on/off, and how much a team's last ten games say beyond its season so far"""
    from sports import deep_bb as B
    out, form = [], []; big, cl = B.BIG_LEAD["nba"], B.CLOSE["nba"]
    for y in years:
        T, P = B.load("nba", y, lambda rel, name, refresh=True: S.sdv(rel, name, refresh=False))
        if T is None: continue
        c = T.team.value_counts(); T = T[T.team.isin(c[c > 50].index)]
        T = pd.concat([g.sort_values("date").head(82) for _, g in T.groupby("team")])
        bs = P[P.played].groupby(["gid", "team", "starter"]).pts.sum().unstack().fillna(0); bs.columns = ["bpts", "spts"]
        T = T.merge(bs.reset_index(), on=["gid", "team"], how="left")
        # a season only counts for a number ESPN's box scores carried that year
        has = {"paint": (T.paint > 0).mean() > .9, "ptov": (T.ptov > 0).mean() > .9, "lead": (T.lead > 0).mean() > .7, "pm": P[P.played].pm.abs().gt(0).mean() > .5}
        def fac(g):
            c = g[g.m.abs() <= cl]; f = B.factors(g); nan = float("nan")
            return {"close": (c.m > 0).mean() if len(c) >= 5 else nan, "blown": ((g.m < 0) & (g.lead >= big)).mean() if has["lead"] else nan,
                    "comeback": ((g.m > 0) & (g.o_lead >= big)).mean() if has["lead"] else nan, "bench": g.bpts.sum() / g.pts.sum(), "fta_d": f["fta_g"] - f["o_fta_g"],
                    "paint": f["paint"] if has["paint"] else nan, "ptov": f["ptov"] if has["ptov"] else nan, "tpar": f["tpar"], "o_tpar": f["o_tpar"]}
        H = [{}, {}]
        for t, g in T.groupby("team"):
            g = g.sort_values("date"); n = len(g) // 2; H[0][t], H[1][t] = fac(g.iloc[:n]), fac(g.iloc[n:])
            if len(g) >= 60:
                a, b, d = B.factors(g.iloc[:20]), B.factors(g.iloc[20:30]), B.factors(g.iloc[30:]); form.append([y, a["net"], b["net"], d["net"]])
        A, C = pd.DataFrame(H[0]).T.astype(float), pd.DataFrame(H[1]).T.astype(float); r = {}
        for k in A.columns:
            q = pd.concat([A[k], C[k]], axis=1).dropna(); r[k] = float(np.corrcoef(q.iloc[:, 0], q.iloc[:, 1])[0, 1]) if len(q) >= 20 else float("nan")
        xs, ys = [], []
        if has["pm"]:
            for t, g in T.groupby("team"):
                ids = list(g.sort_values("date").gid); n = len(ids) // 2
                a, b = B.players(T, P, t, "nba", set(ids[:n])), B.players(T, P, t, "nba", set(ids[n:]))
                if not len(a) or not len(b) or "onoff" not in a or "onoff" not in b: continue
                q = a[(a.mpg >= 22) & (a.g >= 20)].merge(b[(b.mpg >= 22) & (b.g >= 20)], on="pid"); q = q.dropna(subset=["onoff_x", "onoff_y"])
                xs += list(q.onoff_x); ys += list(q.onoff_y)
        r["onoff"] = float(np.corrcoef(xs, ys)[0, 1]) if len(xs) >= 40 else float("nan")
        out.append((y, r)); print(y, {k: round(v, 2) for k, v in r.items()}, has, flush=True)
    return {"r": out, "form": form}


def nhl(years):
    from sports import stories_deep_nhl as H
    keys = ["share", "sf", "sa", "sh", "svp", "pdo", "ppg", "o_ppg", "pim", "m", "gf", "ga"]; out, ext = [], []
    for y in years:
        def sdv(rel, name, refresh=True):
            d = S.sdv(rel, name, refresh=False)
            return d.head(400) if d is not None and "team" not in rel else d
        try: q = H.load(y, sdv)
        except Exception as e: print(y, "failed", repr(e)[:120]); continue
        if q is None: continue
        T = q[0]; T = T[T.gid.str[4:6] == "02"]
        r = halves(T, H.factors, keys, 20)
        if not r: continue
        out.append((y, r)); print(y, {k: round(v, 2) for k, v in r.items()}, flush=True)
        for t, g in T.groupby("team"):
            g = g.sort_values("date")
            if len(g) < 70: continue
            a, b = H.factors(g.iloc[:35]), H.factors(g.iloc[35:])
            ext.append([y, t, round(a["pdo"], 2), round(b["pdo"], 2), round(a["m"], 3), round(b["m"], 3), round(a["share"], 4), round(b["share"], 4)])
    return {"r": out, "pdo": ext}


def nfl(years):
    from sports import stories_deep_nfl as F
    out = []
    ok, dk = ["epa", "succ", "pass_epa", "rush_epa", "expl", "third", "sack", "rz", "int", "early_succ", "proe", "pen_g", "fum_rec", "go4"], ["epa", "succ", "pass_epa", "rush_epa", "expl", "third", "sack", "rz", "int", "early_succ"]
    F_off = S.OFFLINE
    for y in years:
        f = os.path.join(S.CACHE, f"nflv_pbp_{y}.parquet"); S.OFFLINE = os.path.exists(f)
        P = F.load(y, S); S.OFFLINE = F_off
        if P is None: continue
        h = P.week.max() // 2; a, b = F.team_tables(P[P.week <= h]), F.team_tables(P[P.week > h])
        r = {}
        for side, i, ks in (("o_", 0, ok), ("d_", 1, dk)):
            for k in ks:
                q = pd.concat([a[i][k], b[i][k]], axis=1).dropna()
                r[side + k] = float(np.corrcoef(q.iloc[:, 0], q.iloc[:, 1])[0, 1])
        # does the early-down rate say more about the third downs to come than the third downs so far do?
        q = pd.concat([a[0].early_succ, b[0].third], axis=1).dropna(); r["o_early_to_third"] = float(np.corrcoef(q.iloc[:, 0], q.iloc[:, 1])[0, 1])
        q = pd.concat([a[0].epa, b[0].rz], axis=1).dropna(); r["o_epa_to_rz"] = float(np.corrcoef(q.iloc[:, 0], q.iloc[:, 1])[0, 1])
        out.append((y, r)); print(y, {k: round(v, 2) for k, v in r.items()}, flush=True)
    return {"r": out}


def bpm(_):
    """players with a jump (or drop) of 3+ in Box Plus/Minus against their previous full seasons: where the next season landed"""
    H = json.load(open(os.path.join(HERE, "..", "data", "adv_nba.json"))); cur = H["season"]; H = H["hist"]; ix = {c: i for i, c in enumerate(H["cols"])}
    up, dn = [], []
    for rows in H["rows"].values():
        q = [(r[ix["Season"]], r[ix["BPM"]]) for r in rows if r[ix["Season"]] != cur and (r[ix["GP"]] or 0) >= 40 and (r[ix["MPG"]] or 0) >= 20 and r[ix["BPM"]] is not None]
        for i in range(1, len(q) - 1):
            base = float(np.mean([b for _, b in q[max(0, i - 3):i]])); d = q[i][1] - base
            if abs(d) >= 3: (up if d > 0 else dn).append((q[i + 1][1] - base) / d)
    print("jumps", len(up), "kept", np.mean(up), "median", np.median(up), "| drops", len(dn), "kept", np.mean(dn), np.median(dn))
    return {"up": [len(up), float(np.mean(up)), float(np.mean(np.array(up) >= .5))], "down": [len(dn), float(np.mean(dn)), float(np.mean(np.array(dn) >= .5))]}


def save():
    import glob
    out = {}
    for f in sorted(glob.glob(PART.format("*"))):
        q = json.load(open(f)); sp = os.path.basename(f).split("_")[1].split(".")[0].split("-")[0]; o = out.setdefault(sp, {"r": [], "pdo": []})
        if sp == "bpm": out[sp] = q; continue
        o["r"] += q["r"]; o["pdo"] += q.get("pdo", []); o["form"] = o.get("form", []) + q.get("form", [])
    fin = {}
    for sp, o in out.items():
        if sp == "bpm": fin["bpm"] = {k: [v[0], round(v[1], 3), round(v[2], 3)] for k, v in o.items()}; continue
        o["r"].sort(); ys = [y for y, _ in o["r"]]; keys = o["r"][0][1].keys()
        fin[sp] = {"from": ys[0], "to": ys[-1], "n": len(ys), "r": {k: round(math.tanh(np.mean([math.atanh(max(-.99, min(.99, r[k]))) for _, r in o["r"] if r[k] == r[k]])), 3) for k in keys if any(r[k] == r[k] for _, r in o["r"])}}
        if o.get("form"):
            # after 30 games: how much weight the first 20 and the last 10 deserve when predicting the other 52
            F = np.array(o["form"], float); X = np.column_stack([np.ones(len(F)), F[:, 1], F[:, 2]]); w = np.linalg.lstsq(X, F[:, 3], rcond=None)[0]
            fin[sp]["form"] = {"teams": len(F), "first20": round(float(w[1]), 3), "last10": round(float(w[2]), 3), "r_last10": round(float(np.corrcoef(F[:, 2], F[:, 3])[0, 1]), 3),
                               "r_all30": round(float(np.corrcoef((2 * F[:, 1] + F[:, 2]) / 3, F[:, 3])[0, 1]), 3)}
        if o["pdo"]:
            # teams after 35 games, then the rest of the season: [teams, PDO before, after, goal margin before, after]
            A = np.array([r[2:] for r in o["pdo"]], float); pa, pb, ma, mb, sa, sb = A.T
            g = lambda m: [int(m.sum()), round(float(pa[m].mean()), 1), round(float(pb[m].mean()), 1), round(float(ma[m].mean()), 2), round(float(mb[m].mean()), 2)]
            d = (ma - ma.mean()) / ma.std() - (sa - sa.mean()) / sa.std()          # results against shots, in standard deviations
            fin[sp]["after35"] = {"n": len(A), "hi": g(pa >= 101.2), "lo": g(pa <= 98.8), "over": g(d > 1.2), "under": g(d < -1.2)}
    json.dump(fin, open(OUTF, "w"), separators=(",", ":"))
    for sp in fin: print(sp, {k: v for k, v in fin[sp].items() if k != "pdo"}, len(fin[sp].get("pdo", [])))


if __name__ == "__main__":
    a = sys.argv[1]
    if a == "save": save()
    else:
        ys = [int(x) for x in sys.argv[2:]]
        json.dump({"nba": nba, "nbax": nbax, "nhl": nhl, "nfl": nfl, "bpm": bpm}[a](ys), open(PART.format(a + ("-" + str(ys[0]) if ys else "")), "w"))
