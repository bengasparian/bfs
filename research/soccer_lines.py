"""Do betting lines make BFS's win, draw and loss chances for soccer better? Big five leagues, every season predicted with weights fitted on earlier
seasons only. The lines are the average three-way odds before each match from football-data.co.uk (its files are read here and never put on the
site or in the repository); a line becomes chances by removing the bookmakers' margin, then
  z = (logit home - logit away) / 2      how far the line leans to the home side
  d = -(logit home + logit away) / 2     how wide it makes the draw
and BFS's chance is an ordered logistic model on z, d and its own rating and Elo gaps. Saves params.json soccer.lines, and the Strong Picks of soccer
with a line.
    OPENFOOTBALL=<copy of github.com/openfootball/football.json> SOCCER_ODDS=<folder of season_league.csv files, 2526_E0.csv> python research/soccer_lines.py"""
import json, os, sys
import numpy as np, pandas as pd
from multiprocessing import Pool
from scipy.optimize import minimize
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import soccer_bt as B
from soccer_strong import league
FD = {"eng.1": "E0", "esp.1": "SP1", "ger.1": "D1", "ita.1": "I1", "fra.1": "F1"}; OD = os.environ.get("SOCCER_ODDS", "")
lg_ = lambda p: np.log(p / (1 - p)); sg = lambda x: 1 / (1 + np.exp(-x))


def lines(lg):
    out = []
    for y in range(12, 27):
        f = os.path.join(OD, f"{y:02d}{y + 1:02d}_{FD[lg]}.csv")
        if not os.path.exists(f): continue
        d = pd.read_csv(f, encoding="latin-1", on_bad_lines="skip"); d = d[d.HomeTeam.notna() & d.FTHG.notna()]
        k = "Avg" if "AvgH" in d else "BbAv"; q = 1 / d[[k + "H", k + "D", k + "A"]].astype(float).to_numpy(); q = q / q.sum(1, keepdims=True)
        out.append(pd.DataFrame({"season": 2001 + y, "day": pd.to_datetime(d.Date, dayfirst=True, format="mixed").dt.normalize(), "fh": d.HomeTeam.str.strip(), "fa": d.AwayTeam.str.strip(), "hg": d.FTHG.astype(int), "ag": d.FTAG.astype(int), "qh": q[:, 0], "qd": q[:, 1], "qa": q[:, 2]}))
    return pd.concat(out)


def join(g, L):
    """the two sources spell teams differently: a name goes with the one whose results on the same days match best"""
    out = []
    for s, a in g.groupby("season"):
        b = L[L.season == s].copy()
        if not len(b): continue
        a = a.copy(); a["day"] = pd.to_datetime(a.date); V = {}
        for side, fs in (("home", "fh"), ("away", "fa")):
            m = a.merge(b, on=["day", "hg", "ag"]); m = m.groupby([side, fs]).size()
            for (o, f), n in m.items(): V[(o, f)] = V.get((o, f), 0) + n
        name, used = {}, set()
        for (o, f), n in sorted(V.items(), key=lambda x: -x[1]):
            if o not in name and f not in used: name[o] = f; used.add(f)
        a["fh"], a["fa"] = a.home.map(name), a.away.map(name); out.append(a.merge(b[["fh", "fa", "qh", "qd", "qa", "hg", "ag"]].rename(columns={"hg": "h2", "ag": "a2"}), on=["fh", "fa"], how="left"))
    o = pd.concat(out); bad = o.qh.notna() & ((o.h2 != o.hg) | (o.a2 != o.ag)); print(f"  matched {o.qh.notna().mean():.3f}, scores that differ {bad.sum()} of {len(o)}")
    o.loc[bad, ["qh", "qd", "qa"]] = np.nan; return o


def P3(th, F, D):
    z = F @ th[:F.shape[1]]; c = np.maximum(th[F.shape[1]] + th[F.shape[1] + 1] * D, .02); h, a = sg(z - c), sg(-z - c); return np.stack([h, 1 - h - a, a], 1)


def fit(F, D, o, x0):
    f = lambda th: -np.log(np.clip(P3(th, F, D)[np.arange(len(o)), o], 1e-9, 1)).mean() + 1e-4 * np.square(th).sum()
    return minimize(f, x0, method="L-BFGS-B").x


if __name__ == "__main__":
    with Pool(3) as P: G = P.map(league, list(B.LEAGUES))
    J = []
    for lg, g in zip(B.LEAGUES, G): print(lg, end=""); J.append(join(g[g.x.notna() & g.season.ge(2013)], lines(lg)).assign(lg=lg))
    J = pd.concat(J); J = J[J.qh.notna()].copy(); J["S"] = (lg_(J.qh) - lg_(J.qa)) / 2; J["T"] = -(lg_(J.qh) + lg_(J.qa)) / 2; out = []
    SET = {"line": ["S"], "bfs": ["S", "x", "e"], "elo": ["S", "e"]}
    for s in range(2017, int(J.season.max()) + 1):
        tr, te = J[J.season < s], J[J.season == s]; r = te[["season", "o", "lg"]].copy()
        w, c = B.fit_ord(tr[["x", "e"]].to_numpy(), tr.o.to_numpy()); r[["n0", "n1", "n2"]] = B.probs(te[["x", "e"]].to_numpy() @ w, c); r[["m0", "m1", "m2"]] = te[["qh", "qd", "qa"]].to_numpy()
        for k, cs in SET.items():
            th = fit(tr[cs].to_numpy(), tr["T"].to_numpy(), tr.o.to_numpy(), np.r_[1.0, np.zeros(len(cs) - 1), 0.0, 1.0]); r[[k + "0", k + "1", k + "2"]] = P3(th, te[cs].to_numpy(), te["T"].to_numpy())
        out.append(r)
    O = pd.concat(out); o = O.o.to_numpy(); R = {}
    for k in ("n", "m", *SET):
        p = O[[k + "0", k + "1", k + "2"]].to_numpy(); R[k] = {"picked": round(float((p.argmax(1) == o).mean()), 5), "logloss": round(float(-np.log(p[np.arange(len(o)), o]).mean()), 5), "rps": round(float(B.scores(p, o)["rps"]), 5), "games": len(o)}
        mx, ok = p.max(1), p.argmax(1) == o; print(k, R[k], " ".join(f"{t}:{ok[mx >= t].mean():.3f}/{(mx >= t).sum()}" for t in (.66, .68, .7, .72, .75)))
    d = -np.log(O[["bfs0", "bfs1", "bfs2"]].to_numpy()[np.arange(len(o)), o]) + np.log(O[["line0", "line1", "line2"]].to_numpy()[np.arange(len(o)), o]); print("bfs with line - line alone, logloss:", d.mean().round(6), "+-", (d.std() / np.sqrt(len(d))).round(6))
    # the version the site runs: the line and Elo (the best of the four), with a Strong Pick where the picks were right 76% of the time or more
    p = O[["elo0", "elo1", "elo2"]].to_numpy(); O["m"], O["r"] = p.max(1), p.argmax(1) == o; O["r0"] = O[["n0", "n1", "n2"]].to_numpy().argmax(1) == o
    at = next(t / 100 for t in range(60, 90) if O[O.m >= t / 100].r.mean() >= .76); X = O[O.m >= at]
    th = fit(J[SET["elo"]].to_numpy(), J["T"].to_numpy(), J.o.to_numpy(), np.r_[1.0, 0.0, 0.0, 1.0])
    res = {"w": {"S": round(float(th[0]), 5), "e": round(float(th[1]), 5)}, "c": [round(float(th[2]), 5), round(float(th[3]), 5)],
           "test": {"none": R["n"], "line": R["line"], "bfs": R["elo"]}, "seasons": [f"{y - 1}-{y % 100:02d}" for y in (int(O.season.min()), int(O.season.max()))], "at": at, "n": len(X), "right": int(X.r.sum()),
           "all": [int(O.r.sum()), len(O)], "by_season": {f"{y - 1}-{y % 100:02d}": [int(a.r.sum()), len(a), int(a[a.m >= at].r.sum()), int((a.m >= at).sum())] for y, a in O.groupby("season")}}
    print(json.dumps(res)); f = os.path.join(HERE, "..", "sports", "params.json"); Q = json.load(open(f)); Q["soccer"]["lines"] = res; json.dump(Q, open(f, "w"), indent=1)
