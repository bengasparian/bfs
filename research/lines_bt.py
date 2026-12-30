"""Do betting lines make BFS's win chances better, and which picks are right at least 75% of the time?

Every game of the last ten seasons that has a line is predicted from what was known that morning: BFS's ratings (sports/ratings.py),
Elo, rest, who is on the team (sports/strength.py), and the line. The weights for a season are fitted on the OTHER seasons, never on it.
    BFS_CACHE=<folder> BFS_LINES=<folder> python research/lines_bt.py nba|wnba|ncaam|mlb|nhl|nfl|ncaaf      (writes research/results_lines_<sport>.json)
    python research/lines_bt.py save [sports]                                    (puts the weights and the tables into sports/params.json)
BFS_LINES holds the past lines, which are used only for this test and are not part of the site:
    sp_<sport>_<season>.parquet: the spread column of the open play-by-play files (sportsdataverse: nba, wnba, ncaam)
    <sport>_main.json: closing moneylines 2011-2021 (github.com/flancast90/sportsbookreview-scraper); mlb_2125.json: 2021-2025 (github.com/ArnavSaraogi/mlb-odds-scraper)
The NFL's come from nflverse, college football's from sportsdataverse (espn_cfb_betting)."""
import sys, os, json, time, glob
import numpy as np, pandas as pd
from multiprocessing import Pool
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..")); sys.path.insert(0, HERE)
from sports import sources as S, strength as ST, races as RC, pranks as K
from sports.games import from_sdv, from_nflverse, T0, ET
from sports.model import PARAMS, add_rest, elo, situ_row
from sports.ratings import fit
from sports.teams import NHL, MLB
sp = sys.argv[1] if len(sys.argv) > 1 else "save"; L = os.environ.get("BFS_LINES", "lines")
LAST = {"nba": 2026, "wnba": 2026, "ncaam": 2026, "mlb": 2026, "nhl": 2026, "nfl": 2026, "ncaaf": 2026}
MK = {"nfl": dict(cap=1e6, win_w=0., half=45, carry=.6, lam=.5)}       # the market rating: a ridge rating on earlier games' lines
MR = MK.get(sp, dict(cap=1e6, win_w=0., half=45, carry=.6, lam=.5))
lg = lambda p: np.log(p / (1 - p))


def imp(m):
    """the chance an American moneyline stands for, the bookmaker's cut included"""
    m = np.asarray(m, float); return np.where(m < 0, -m / (100 + np.abs(m)), 100 / (np.abs(m) + 100))


def fair(h, a):
    """the home team's chance from both moneylines, the cut taken out"""
    h, a = imp(h), imp(a); ok = (h + a > .98) & (h + a < 1.15); return np.where(ok, h / (h + a), np.nan)


def ml_lines(g):
    """closing moneylines -> the home team's fair chance on the logit scale, matched by day and teams (a doubleheader by order)"""
    tb = {"nhl": NHL, "mlb": MLB}[sp]; nm = {}
    for i, m in tb.items(): nm[m["s"].replace(" ", "").lower()] = i; nm[m["n"].replace(" ", "").lower()] = i; nm[m["ab"].lower()] = i
    nm.update({"nhl": {"arizonas": "Coyotes", "coyotes": "Coyotes", "phoenix": "Coyotes", "nyislanders": "Islanders", "seattlekraken": "Kraken", "st.louis": "Blues", "tampa": "Lightning", "tampabay": "Lightning", "winnipegjets": "Jets"},
               "mlb": {"indians": "Guardians", "cub": "Cubs", "kan": "Royals", "los": "Dodgers", "sdg": "Padres", "sfo": "Giants", "tam": "Rays"}}[sp])
    fix = lambda x: nm.get(str(x).replace(" ", "").lower()); full = {m["s"]: i for i, m in tb.items()}
    ident = lambda x: (lambda v: full.get(v, v))(fix(x)); rows = []
    J = json.load(open(os.path.join(L, f"{sp}_main.json")))
    if sp == "mlb":      # that file pairs each game's visitors with the home team of the game before: put the halves back together (the score has to match below)
        J = [{"date": q["date"], **{f"home_{k}": q[f"away_{k}"] for k in ("team", "final", "close_ml")}, **{f"away_{k}": r[f"home_{k}"] for k in ("team", "final", "close_ml")}} for r, q in zip(J, J[1:])]
    for r in J:
        try: p = float(fair(float(r["home_close_ml"]) or np.nan, float(r["away_close_ml"]) or np.nan)); row = (str(int(float(r["date"]))), ident(r["home_team"]), ident(r["away_team"]), float(r["home_final"]), float(r["away_final"]), p)
        except (TypeError, ValueError): continue      # an unreadable row
        if p == p: rows.append(row)
    if sp == "mlb":
        for d, gs in json.load(open(os.path.join(L, "mlb_2125.json"))).items():
            if d < "2022": continue
            for x in gs:
                v = x["gameView"]; q = [float(fair(o["currentLine"]["homeOdds"], o["currentLine"]["awayOdds"])) for o in x["odds"].get("moneyline") or [] if (o.get("currentLine") or {}).get("homeOdds") and o["currentLine"].get("awayOdds")]
                q = [z for z in q if z == z]
                if q and v["homeTeamScore"] is not None: rows.append((d.replace("-", ""), ident(v["homeTeam"]["fullName"]), ident(v["awayTeam"]["fullName"]), v["homeTeamScore"], v["awayTeamScore"], float(np.median(q))))
    D = {}
    for d, h, a, hs, as_, p in rows: D.setdefault((d, h, a), []).append((hs, as_, p))
    day = (T0 + pd.to_timedelta(g.t, unit="D")).dt.tz_convert(ET).dt.strftime("%Y%m%d"); out = []
    for d, h, a, hs, as_ in zip(day, g.home, g.away, g.hs, g.as_):      # the final score is only used to match the right row
        c = [x for x in D.get((d, h, a), []) if x[0] == hs and x[1] == as_]; out.append(lg(c[0][2]) if c else np.nan)
    return np.array(out)


def lines(g):
    """+ = the home team is favored: points, or for hockey and baseball the logit of the fair chance"""
    if sp == "nfl": return g.spread.to_numpy(float)
    if sp == "ncaaf":
        b = pd.concat([S.sdv("espn_cfb_betting", f"betting_{y}", False) for y in range(2023, 2027)]).drop_duplicates("game_id").set_index("game_id").home_team_spread; b.index = b.index.astype(str); return -g.id.map(b).to_numpy(float)
    if sp in ("nhl", "mlb"): return ml_lines(g)
    f = sorted(glob.glob(os.path.join(L, f"sp_{sp}_20*.parquet"))); b = pd.concat([pd.read_parquet(x) for x in f]); b = b[b.game_spread_available.astype(str).str.lower().eq("true")]; b["game_id"] = b.game_id.astype("int64").astype(str)
    return g.id.map(b.drop_duplicates("game_id").set_index("game_id").home_team_spread).to_numpy(float)


def ridge(a):
    """every day of a season: the rating gaps from games before it. J = the frames (margins, and one per extra rating)"""
    s, Q, tm, day, ps = a; o = []
    G = Q[0]; m0 = (G.season == s).to_numpy()
    for d in np.unique(day[m0]):
        m = m0 & (day == d); r = [G.index[m]]
        for q, p in zip(Q, ps):
            R, h = fit(q, tm, d, p, season=s); r.append(G.home[m].map(R).to_numpy() - G.away[m].map(R).to_numpy() + np.where(G.neutral[m], 0, h))
        o.append(pd.DataFrame(dict(zip(("X", "Xm", "Xs"), r[1:])), index=r[0]))
    return pd.concat(o)


def roster(G):
    """the roster gap before the game (a) and tonight's part (d), by game id"""
    if sp == "mlb":
        rows = {}; M = ST.Mlb()
        with Pool(3) as p: Y = p.map(ST.mlb_games, range(2016, LAST[sp] + 1))
        for g in Y: M.games(g, lambda r, H, A, sh, sa: rows.__setitem__(f"mlb{r.Index}", (H[0] - A[0], H[1] - A[1], H[2] - A[2], (sh - H[2]) - (sa - A[2]))))
        Z = np.array([rows.get(i, (np.nan,) * 4) for i in G.id]); return dict(zip(("lin", "pen", "rot", "d"), Z.T))
    if sp == "nhl":
        D = pd.concat([pd.read_parquet(os.path.join(S.CACHE, f"fit_{sp}_{y}.parquet")) for y in range(2015, LAST[sp])], ignore_index=True); D["pid"] = D.pid.astype(str); A = {}
        for y in range(2016, LAST[sp] + 1):
            v, g, mu = K.nhl_priors(D, y - 1)
            for b in ST.nhl(ST.nhl_games(y), {"v": v, "g": g, "mu": mu}).values():
                for dt, gid, home, (a, ga), o in b["rows"]: A[f"nhl{gid}", home] = (a, o, ga)
        Z = np.array([[(A.get((i, True)) or (np.nan,) * 3)[j] - (A.get((i, False)) or (np.nan,) * 3)[j] for j in range(3)] for i in G.id]); return dict(zip(("a", "d", "ga"), Z.T))
    y0 = 2017 if sp != "ncaam" else 2018; ys = range(y0, LAST[sp] + 1); m = K.MODEL[sp]; A = {}
    D = pd.concat([pd.read_parquet(os.path.join(S.CACHE, f"fit_{sp}_{y}.parquet")) for y in range(y0 - (3 if sp != "ncaam" else 2), LAST[sp])], ignore_index=True); D["pid"] = D.pid.astype(str); D["grp"] = "ALL"
    for y in ys:
        s = K.level(D, list(m["w"]), y - 1, m["dec"], m["reg"], m["prior"]); B = ST.bball(sp, RC.bball_games(sp, y), K.prior_values(sp, s, m), PARAMS[sp]["roster"].get("live"))
        for t, b in B.items():
            for dt, gid, a, aT, a0 in b["rows"]: A[str(gid), t] = (a, aT)
    g = lambda c, i: np.array([(A.get((x, t)) or (None, None))[i] for x, t in zip(G.id, G[c])], float)
    a = g("home", 0) - g("away", 0); return {"a": a, "d": np.nan_to_num(g("home", 1) - g("away", 1) - a)}


def frame():
    P = PARAMS[sp]; G = from_nflverse(2026) if sp == "nfl" else from_sdv(sp, LAST[sp]); G = G[G.done & G.margin.notna() & (G.margin != 0)].sort_values("t")
    if sp in ("ncaam", "ncaaf"):       # Division I (FBS for football) only: the others appear once or twice a season
        n = pd.concat([G[["season", "home"]].set_axis(["s", "t"], axis=1), G[["season", "away"]].set_axis(["s", "t"], axis=1)]).value_counts().to_dict()
        G = G[[n[s, h] >= 12 and n[s, a] >= 12 for s, h, a in zip(G.season, G.home, G.away)]] if sp == "ncaam" else G[(G.div_h == "fbs") | (G.div_a == "fbs")]
    G = add_rest(G.reset_index(drop=True)); G["S"] = lines(G); print(sp, len(G), "games; with a line, by season:", G[G.S.notna()].groupby("season").size().to_dict(), flush=True)
    e = P["elo"]; G["Xe"] = elo(G, e["K"], e["home"], e["revert"], e["mov"])[0] / 25; G["day"] = np.floor(G.t); J = []; ps = [P["bfs"], MR]
    if sp == "nhl":
        b = pd.concat([S.sdv("nhl_team_boxscores", f"team_box_{y}", False) for y in range(2014, 2027) if S.sdv("nhl_team_boxscores", f"team_box_{y}", False) is not None]); b["s"] = pd.to_numeric(b.shots_on_goal, errors="coerce")
        q = b.pivot_table(index="game_id", columns="home_away", values="s"); q.index = "nhl" + q.index.astype("int64").astype(str); G["shots"] = G.id.map(q.home - q.away); ps.append(P["shots"]["rating"])
    for s in sorted(G.season.unique())[1:]:
        q = G[(G.season >= s - 1) & (G.season <= s)]; Q = [q, q[q.S.notna()].assign(margin=lambda x: x.S)] + ([q[q.shots.notna()].assign(margin=lambda x: x.shots)] if sp == "nhl" else [])
        J.append((s, Q, sorted(set(q.home) | set(q.away)), q.day.to_numpy(), ps))
    with Pool(4) as p: G = G.join(pd.concat(p.map(ridge, J, chunksize=1)))
    s_ = np.array([situ_row(sp, a, b) for a, b in zip(G.rest_h, G.rest_a)]); G["s1"] = s_[:, 0]; G["s2"] = s_[:, 1] if s_.shape[1] > 1 else 0.; G["home1"] = 1 - G.neutral.astype(float)
    n = {}; r = []
    for s, h, a in zip(G.season, G.home, G.away): k = n.setdefault(s, {}); r.append(1 / (min(k.get(h, 0), k.get(a, 0)) + 3)); k[h] = k.get(h, 0) + 1; k[a] = k.get(a, 0) + 1
    G["early"] = np.array(r) * G.home1
    if sp in ("nba", "wnba", "ncaam", "mlb", "nhl"):
        for k, v in roster(G).items(): G[k] = v
    return G[G.X.notna()]


def lr(A, y, l=1e-5, pos=()):
    from scipy.optimize import minimize
    s = A.std(0); s[s == 0] = 1; Z = A / s; q = 2 * y - 1; f = lambda b: (np.logaddexp(0, -q * (Z @ b)).mean() + l * b @ b, -(Z.T @ (q / (1 + np.exp(q * (Z @ b))))) / len(y) + 2 * l * b)
    return minimize(f, np.zeros(A.shape[1]), jac=True, method="L-BFGS-B", bounds=[(0, None) if i in pos else (None, None) for i in range(A.shape[1])]).x / s


def loso(D, c, only=None):
    """each season scored with weights fitted on the other seasons (a rating or a line can't count against a team)"""
    z = np.full(len(D), np.nan); y = (D.margin > 0).to_numpy(float); A = D[c].to_numpy(float); pos = [i for i, k in enumerate(c) if k in ("X", "Xe", "Xm", "Xs", "S", "a", "lin", "pen", "rot", "d", "ga")]
    for s in D.season.unique(): m = (D.season == s).to_numpy(); z[m] = A[m] @ lr(A[~m], y[~m], pos=pos)
    return z, lr(A, y, pos=pos)


def score(z, y): return {"logloss": round(float(np.logaddexp(0, -(2 * y - 1) * z).mean()), 5), "brier": round(float(((1 / (1 + np.exp(-z)) - y) ** 2).mean()), 5), "picked": round(float(((z > 0) == (y > 0)).mean()), 5), "games": len(y)}


def strong(z, y, seas):
    """the lowest win chance (in whole percents) from which every pick up to 100% was right 75%+ of the time, over all seasons together
    AND over the games right at the edge (a band of 4 points), so a Strong Pick is a 75% pick at the bottom of the range too"""
    p = 1 / (1 + np.exp(-np.abs(z))); ok = (z > 0) == (y > 0)
    for t in range(60, 96):
        m = p >= t / 100; b = m & (p < t / 100 + .04)
        if m.sum() >= 40 and ok[m].mean() >= .75 and (b.sum() < 60 or ok[b].mean() >= .72):
            u = pd.DataFrame({"s": seas[m], "o": ok[m]}).groupby("s").o.agg(["mean", "size"]); return {"at": t / 100, "right": round(float(ok[m].mean()), 4), "games": int(m.sum()), "share": round(float(m.mean()), 4), "by_season": {int(s): [round(float(r["mean"]), 3), int(r["size"])] for s, r in u.iterrows()}}


def run():
    t0 = time.time(); G = frame(); G.to_pickle(os.path.join(S.CACHE, f"lines_{sp}.pkl")); test(G); print(sp, round(time.time() - t0), "s")


def test(G):
    G = G[G.season > LAST[sp] - 10 - (sp != "nfl")]; rs = {"nba": ["a", "d"], "wnba": ["a", "d"], "ncaam": ["a"], "mlb": ["lin", "pen", "rot", "d"], "nhl": ["a", "d", "ga"]}.get(sp, []); B = ["X", "Xe", "s1"] + (["s2"] if sp not in ("nfl", "ncaaf") else []); T = ["home1"] + (["early"] if sp in ("ncaam", "ncaaf") else [])
    sh = ["Xs"] if sp == "nhl" else []; G = G.dropna(subset=B + rs + sh); D = G[G.S.notna() & G.Xm.notna()]; out = {"all": {}, "line": {}}; Z = {}
    for nm, c in (("ratings", B + sh + T), ("site", B + sh + rs + T)): z, w = loso(G, c); out["all"][nm] = {**score(z, (G.margin > 0).to_numpy(float)), "w": dict(zip(c, w.round(5)))}
    out["all"]["strong"] = strong(z, (G.margin > 0).to_numpy(float), G.season.to_numpy()); out["all"]["by_season"] = {int(s): score(z[(G.season == s).to_numpy()], (G.margin[G.season == s] > 0).to_numpy(float))["picked"] for s in G.season.unique()}
    y = (D.margin > 0).to_numpy(float)
    for nm, c in (("site", B + sh + rs + T), ("site + market rating", B + sh + rs + ["Xm"] + T), ("line", ["S"] + T), ("ratings + line", ["X", "S"] + T), ("site + line", B + sh + rs + ["S"] + T), ("X d line", ["X"] + [k for k in rs if k in ("a", "d", "rot", "ga")] + ["S"] + T)):
        z, w = loso(D, c); Z[nm] = z; out["line"][nm] = {**score(z, y), "w": dict(zip(c, w.round(5)))}
    ll = {k: np.logaddexp(0, -(2 * y - 1) * z) for k, z in Z.items()}; rng = np.random.default_rng(0)
    for a, b in (("site", "site + line"), ("line", "site + line"), ("line", "ratings + line"), ("site", "site + market rating")):
        d = ll[a] - ll[b]; out["line"].setdefault("gain95", {})[f"{b} over {a}"] = [round(float(v), 5) for v in (d.mean(), *np.quantile([d[rng.integers(0, len(d), len(d))].mean() for _ in range(1000)], [.025, .975]))]
    best = min((k for k in Z if k != "site + market rating"), key=lambda k: out["line"][k]["logloss"]); z = Z[best]; out["best"] = best; out["line"]["strong"] = strong(z, y, D.season.to_numpy())
    out["line"]["by_season"] = {int(s): score(z[(D.season == s).to_numpy()], y[(D.season == s).to_numpy()])["picked"] for s in D.season.unique()}; out["seasons"] = [int(D.season.min()), int(D.season.max()), int(D.season.nunique())]
    json.dump(out, open(os.path.join(HERE, f"results_lines_{sp}.json"), "w"), indent=1, default=float); print(json.dumps(out, default=float))


def save():
    """sports/params.json, "lines": the weights used when a game has a line (the best scorer of the tests above; the line alone where nothing beat it),
    the win chance from which a pick is a Strong Pick, with and without a line, and the results"""
    F = os.path.join(HERE, "..", "sports", "params.json"); P = json.load(open(F)); r = lambda x: {k: v for k, v in x.items() if k != "w"}
    for s in sys.argv[2:] or ("nfl", "ncaaf", "nba", "wnba", "ncaam", "nhl", "mlb"):
        o = json.load(open(os.path.join(HERE, f"results_lines_{s}.json"))); w = o["line"][o["best"]]["w"]
        P[s]["lines"] = {"kind": "ml" if s in ("nhl", "mlb") else "spread", "w": {k: round(v, 5) for k, v in w.items() if abs(v) > 1e-5}, "strong": o["line"]["strong"], "strong_no": o["all"]["strong"], "seasons": o["seasons"],
                         "test": {"none": r(o["line"]["site"]), "line": r(o["line"]["line"]), "bfs": r(o["line"][o["best"]])}, "all": r(o["all"]["site"]), "by_season": o["line"]["by_season"], "by_season_no": o["all"]["by_season"]}
        P[s].get("market", {}).pop("with_spread", None)
    json.dump(P, open(F, "w"), indent=1); print({s: (P[s]["lines"]["w"], P[s]["lines"]["strong"]["at"], P[s]["lines"]["strong_no"]["at"]) for s in P if "strong_no" in (P[s].get("lines") or {})})


if __name__ == "__main__" and sp == "save": save()
elif __name__ == "__main__": test(pd.read_pickle(os.path.join(S.CACHE, f"lines_{sp}.pkl"))) if "again" in sys.argv else run()
