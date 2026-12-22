"""College football: does a game's betting line make BFS's win chance better? Same question research/nfl_market.py asks of the NFL.
ESPN's lines for nearly every game exist from 2023 on (sportsdataverse, espn_cfb_betting). The weights are fitted on 2023-2024 and
scored on 2025-2026, then fitted on all four seasons for the site.
    BFS_CACHE=<folder> python research/cfb_market.py        (writes sports/params.json, ncaaf.market)"""
import sys, os, json
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..")); sys.argv = [sys.argv[0], "ncaaf"]
from sports import sources as S
from sports.model import PARAMS, add_rest, situ_row
from sports.ratings import fit
T0 = pd.Timestamp("2000-01-01", tz="UTC")
d = pd.concat([S.sdv("cfb_schedules", f"cfb_schedules_{y}", refresh=False) for y in range(2022, 2027)]); d = d[d.completed.astype(bool) & d.home_points.notna()]
b = pd.concat([S.sdv("espn_cfb_betting", f"betting_{y}", refresh=False) for y in range(2023, 2027)]).drop_duplicates("game_id").set_index("game_id").home_team_spread
G = pd.DataFrame({"gid": d.game_id.astype(int), "season": d.season.astype(int), "t": (pd.to_datetime(d.start_date, utc=True, format="ISO8601") - T0).dt.total_seconds() / 86400, "home": d.home_id.astype(str), "away": d.away_id.astype(str),
                  "margin": (d.home_points - d.away_points).astype(float), "neutral": d.neutral_site.astype(bool), "fbs": d.home_division.eq("fbs") | d.away_division.eq("fbs")})
G = add_rest(G[G.margin != 0]); G["spread"] = -G.gid.map(b); day = np.floor(G.t).values; G["X"] = np.nan
for s in range(2023, 2027):
    q = G[(G.season >= s - 1) & (G.season <= s)]; tm = sorted(set(q.home) | set(q.away))
    for dd in np.unique(day[G.season == s]):
        m = (day == dd) & (G.season == s).values; R, h = fit(q, tm, dd, PARAMS["ncaaf"]["bfs"], season=s); G.loc[m, "X"] = G.home[m].map(R) - G.away[m].map(R) + np.where(G.neutral[m], 0, h)
G = G[G.X.notna() & G.fbs]; n = {}; e = []
for s, h, a in zip(G.season, G.home, G.away): k = n.setdefault(s, {}); e.append(1 / (min(k.get(h, 0), k.get(a, 0)) + 3)); k[h] = k.get(h, 0) + 1; k[a] = k.get(a, 0) + 1
G["home1"] = 1 - G.neutral.astype(float); G["early"] = np.array(e) * G.home1; G["rest"] = [situ_row("ncaaf", a, b_)[0] for a, b_ in zip(G.rest_h, G.rest_a)]; G = G[G.spread.notna()]


def lr(A, y):
    from scipy.optimize import minimize
    s = A.std(0); s[s == 0] = 1; Z = A / s; q = 2 * y - 1
    return minimize(lambda w: (np.logaddexp(0, -q * (Z @ w)).mean() + 1e-5 * w @ w, -(Z.T @ (q / (1 + np.exp(q * (Z @ w))))) / len(y) + 2e-5 * w), np.zeros(A.shape[1]), jac=True, method="L-BFGS-B").x / s


tr, te = G[G.season <= 2024], G[G.season >= 2025]; y = (te.margin > 0).to_numpy(float); T = {}; LL = {}
for nm, c in (("BFS (current)", ["X", "home1", "early"]), ("Vegas", ["spread"]), ("BFS + spread", ["X", "spread", "home1"])):
    z = te[c].to_numpy(float) @ lr(tr[c].to_numpy(float), (tr.margin > 0).to_numpy(float)); LL[nm] = np.logaddexp(0, -(2 * y - 1) * z)
    T[nm] = {"logloss": round(float(LL[nm].mean()), 5), "brier": round(float(((1 / (1 + np.exp(-z)) - y) ** 2).mean()), 5), "picked": round(float(((z > 0) == (y > 0)).mean()), 5), "games": len(y)}
rng = np.random.default_rng(0); d = LL["BFS (current)"] - LL["BFS + spread"]; T["gain95"] = [round(float(q), 4) for q in np.quantile([d[rng.integers(0, len(d), len(d))].mean() for _ in range(2000)], [.025, .975])]
w = lr(G[["X", "spread", "home1"]].to_numpy(float), (G.margin > 0).to_numpy(float)); print(T, w)
F = os.path.join(HERE, "..", "sports", "params.json"); P = json.load(open(F)); P["ncaaf"]["market"] = {"with_spread": [round(float(w[0]), 5), 0.0, 0.0, round(float(w[1]), 5), round(float(w[2]), 5)], "test": T, "train": [2023, 2024], "seasons": [2025, 2026]}
json.dump(P, open(F, "w"), indent=1)
