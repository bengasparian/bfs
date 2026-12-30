"""Do voters see what a player does for his team beyond his own numbers? A last step on the award models of sports/races.py.

Each award's model gives every candidate a chance from his numbers, his team and the past votes. Here one more number goes on top: his impact on his team while he is
on the floor, the ice or the field, with his teammates' part taken out.
    NBA, WNBA    adjusted plus-minus (ridge regression on who was on the floor, sportsdataverse's open files); its defensive half for Defensive Player of the Year;
                 box plus-minus for rookies, whose on-off numbers are mostly noise
    NHL          goals added over the season: chances made and given up at five-on-five because he is on the ice, finishing, passing, the power play; goals saved above expected for goalies
    NFL          hidden impact (sports/impact.py): how much better his team's passes and runs go with him on the field once everybody's own numbers are taken out
chance' = chance x exp(b x z), z = how far his impact stands from the other candidates' (in spreads). Every past vote's chances come from a model that knew earlier votes only; b is
fitted on the other votes, never on the one being called. It is used where the winner's chance went up by more than the noise (one standard error) and the No. 1 was right at
least as often. Past files of the impact numbers in the middle of a season don't exist, so earlier in a season b is scaled by the share of it that has been played.

    BFS_CACHE=<folder> python research/awards_impact.py          (after research/awards_fit.py; writes "imp" into sports/awards_model.json)"""
import os, sys, json, pickle, warnings; warnings.filterwarnings("ignore")
import numpy as np, pandas as pd
from multiprocessing import get_context
from scipy.optimize import minimize_scalar
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import awards_fit as A
from sports import races as R, sources as S, pranks as K, impact as IP
A.Y0.update(wnba=2006)
WHAT = {"nba": {"mvp": "adj_rapm", "dpoy": "d_adj_rapm", "roy": "bpm", "smoy": "adj_rapm", "mip": "adj_rapm"}, "wnba": {"mvp": "adj_rapm", "dpoy": "d_adj_rapm", "roy": "bpm"},
        "nhl": {"hart": "v", "norris": "v", "calder": "v", "vezina": "gs"}, "nfl": {k: "hid" for k in ("mvp", "opoy", "dpoy", "oroy", "droy")}}


def past_votes(a):
    """every vote of one award from the fifth on: (season, chances, winner, names, ids), by a model fitted on earlier votes"""
    sp, k = a; C, _ = A.contests(sp, k, A.TT); ys = sorted({c[0] for c in C}); allc = list(C[0][2].columns); core = [c for c in allc if c not in R.EXTRA.get((sp, k), [])]; out = []
    sets = [(c, l, q) for c in ([core, allc] if core != allc else [allc]) for l in (.3, 2.) for q in ((0, .6) if any(c[5] for c in C) else (0,))]
    for t in C:
        if t[1] != 1. or t[0] < ys[4] or not t[3].any(): continue
        tr = [c for c in C if c[3].any() and c[0] < t[0]]
        if len({c[0] for c in tr}) >= 4: b = A.fits(tr, sets, 1.); out.append((t[0], A.judge(t, b.to_numpy(), list(b.index))[0], np.asarray(t[3], bool), list(t[4]), list(t[2].index)))
    return k, out


def impacts(sp, ys):
    """{season: {stat: {player: number}}}"""
    if sp in ("nba", "wnba"): return {y: d for y in ys if (d := R.bball_impact(sp, y))}
    if sp == "nhl":
        o = {}
        for y in ys:
            f = os.path.join(S.CACHE, f"fit_nhl_{y}.parquet")
            if os.path.exists(f): o[y] = K.nhl_so_far(pd.read_parquet(f))
        return o
    P = K.nfl_people(False); T = K.nfl_table(P); D = pd.concat([T(y, False).assign(season=y) for y in range(2016, max(ys) + 1)], ignore_index=True); D["pid"] = D.pid.astype(str); D["grp"] = D.pid.map(P.grp).fillna(D.grp)
    return {y: {"hid": IP.total(K.nfl_impact(D[D.season <= y], P, y, now=False)[0]).to_dict()} for y in ys if y >= 2018}


def loss(b, C): return [-np.log(max(R.lift(p, z, b)[w].sum(), 1e-9)) for p, w, z in C]
def best(C): return minimize_scalar(lambda b: sum(loss(b, C)) + b * b, bounds=(0, 3), method="bounded").x


if __name__ == "__main__":
    J = json.load(open(A.OUT)); RS = []
    for sp in sys.argv[1:] or WHAT:
        A.TT = A.tables(sp); jobs = [(sp, k) for k in WHAT[sp]]
        with get_context("fork").Pool(4) as ex: Z = dict(ex.map(past_votes, jobs, chunksize=1))
        I = impacts(sp, sorted({v[0] for z in Z.values() for v in z}))
        for k, V in Z.items():
            c = WHAT[sp][k]; C = []; ys = []
            for y, p, w, n, ix in V:
                if y in I: q = I[y][c]; C.append((p, w, R.zfill([q.get(K.nk(a) if sp in ("nba", "wnba") else str(i) if sp == "nfl" else str(int(i))) for a, i in zip(n, ix)]))); ys.append(y)
            J[sp][k].pop("imp", None)
            if len(C) < 7: continue
            a = np.array(loss(0., C)); bs = [best(C[:i] + C[i + 1:]) for i in range(len(C))]; e = np.array([loss(b, [x])[0] for b, x in zip(bs, C)]); d = a - e; se = d.std() / len(d) ** .5
            top = lambda b, x: bool(x[1][np.argmax(R.lift(x[0], x[2], b))]); n0, n1 = sum(top(0., x) for x in C), sum(top(b, x) for b, x in zip(bs, C)); b = best(C); ok = d.mean() > se and n1 >= n0 and b > .05
            print(f"{sp:5}{k:7}{c:11} {len(C):3} votes  b {b:.2f}  loss {a.mean():.3f} -> {e.mean():.3f} (gain {d.mean():+.3f} +- {se:.3f})  No. 1 right {n0} -> {n1}  {'USED' if ok else 'left out'}")
            RS.append({"s": sp, "k": k, "c": c, "n": len(C), "b": round(float(b), 3), "ll": [round(float(a.mean()), 3), round(float(e.mean()), 3)], "se": round(float(se), 3), "no1": [int(n0), int(n1)], "used": int(ok)})
            if ok: J[sp][k]["imp"] = {"c": c, "b": round(float(b), 3), "n": len(C), "years": [int(min(ys)), int(max(ys))], "no1": [int(n0), int(n1)], "ll": [round(float(a.mean()), 3), round(float(e.mean()), 3)]}
    json.dump(J, open(A.OUT, "w"), indent=1); json.dump(RS, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_awards_impact.json"), "w"), indent=1)
