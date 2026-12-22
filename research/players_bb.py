"""How good is each basketball player? Which mix of numbers says it best, tested on teams.

A rating is only as good as what it predicts, so each candidate is built from seasons BEFORE a season, then added up by the
minutes players really went on to play in that season, and compared with each team's real net rating (points per 100
possessions better than its opponents). The mix is fitted on older seasons and scored on newer ones.
  BPM   box score (points, rebounds, passing, defense...), Box Plus/Minus 2.0
  RAPM  the score while he is on the floor, adjusted for the nine other players (no box score at all)
    python research/players_bb.py nba|wnba <folder with nba_imp_YYYY.parquet and nba_box_YYYY.parquet>
Data: sportsdataverse (CC BY 4.0)."""
import sys, json, itertools
import numpy as np, pandas as pd

sp, DIR = sys.argv[1], sys.argv[2]
YRS = range(2010, 2027)
KEEP = ["player_id", "player_name", "team_id", "season", "min", "gp", "o_adj_rapm", "d_adj_rapm", "adj_rapm", "rapm", "o_rapm", "d_rapm", "spm", "bpm", "obpm", "dbpm", "off_poss"]


def load():
    L = []
    for y in YRS:
        try: d = pd.read_parquet(f"{DIR}/{sp}_imp_{y}.parquet")
        except Exception: continue
        d = d[d.season_type == "Regular Season"][[c for c in KEEP if c in d]].copy(); d["season"] = y; L.append(d[d["min"].notna() & (d["min"] > 0)])
    return pd.concat(L, ignore_index=True)


def teams(D):
    """each team's real net rating from the box scores (points per 100 possessions), and each player's minutes for it"""
    T = []; M = []
    for y in YRS:
        try: b = pd.read_parquet(f"{DIR}/{sp}_box_{y}.parquet", columns=["game_id", "season_type", "athlete_display_name", "team_id", "team_abbreviation", "minutes", "team_score", "opponent_team_score",
                                 "field_goals_attempted", "free_throws_attempted", "offensive_rebounds", "turnovers"])
        except Exception: continue
        b = b[b.season_type == 2]; b["minutes"] = pd.to_numeric(b.minutes, errors="coerce").fillna(0)
        for c in ("field_goals_attempted", "free_throws_attempted", "offensive_rebounds", "turnovers"): b[c] = pd.to_numeric(b[c], errors="coerce").fillna(0)
        g = b.groupby(["game_id", "team_id"]).agg(pts=("team_score", "first"), opp=("opponent_team_score", "first"), fga=("field_goals_attempted", "sum"), fta=("free_throws_attempted", "sum"),
                                                  orb=("offensive_rebounds", "sum"), tov=("turnovers", "sum"))
        g["poss"] = g.fga + .44 * g.fta - g.orb + g.tov
        t = g.groupby("team_id").agg(m=("pts", "sum"), o=("opp", "sum"), p=("poss", "sum"), n=("pts", "size")); t = t[t.n > 20]
        t["net"] = 100 * (t.m.astype(float) - t.o.astype(float)) / t.p; t["net"] -= t.net.mean(); t["season"] = y
        T.append(t.reset_index()[["team_id", "season", "net"]])
        m = b.groupby(["team_id", "athlete_display_name"]).minutes.sum().reset_index(); m["season"] = y; M.append(m[m.team_id.isin(t.index)])
    return pd.concat(T), pd.concat(M)


def nk(s):
    import unicodedata, re
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?", "", s))


def project(D, y, col, decay, reg, prior):
    """a player's level going into season y: past seasons weighted by minutes and by decay^(years ago), pulled toward `prior`
    as if he had also played `reg` minutes at that level"""
    h = D[(D.season < y) & (D.season >= y - 4)]
    w = h["min"] * decay ** (y - 1 - h.season)
    return ((h[col] * w).groupby(h.k).sum() + prior * reg) / (w.groupby(h.k).sum() + reg)


def table(D, M, T, cols, decay, reg, prior):
    out = []
    for y in sorted(T.season.unique()):
        if y < min(D.season) + 2: continue
        m = M[M.season == y].copy(); m["sh"] = 5 * m.minutes / m.groupby("team_id").minutes.transform("sum")
        r = T[T.season == y].set_index("team_id")[["net"]].copy(); r["season"] = y
        for c in cols: r[c] = (m.k.map(project(D, y, c, decay, reg, prior[c])).fillna(prior[c]) * m.sh).groupby(m.team_id).sum()
        out.append(r)
    return pd.concat(out)


if __name__ == "__main__":
    D = load(); D["k"] = D.player_name.map(nk); D = D.groupby(["k", "season"]).apply(lambda x: x.loc[x["min"].idxmax()], include_groups=False).reset_index()
    T, M = teams(D); M["k"] = M.athlete_display_name.map(nk)
    ys = sorted(T.season.unique()); cut = 2019 if sp == "nba" else 2020
    print(sp, "seasons", ys[0], ys[-1], "| players matched by minutes:", round(M[M.season > ys[0]].k.isin(D.k).mul(M[M.season > ys[0]].minutes).sum() / M[M.season > ys[0]].minutes.sum(), 3))
    from numpy.linalg import lstsq
    def score(X, cols, detail=False):
        a, b = X[X.season <= cut], X[X.season > cut]
        A = np.c_[a[cols], np.ones(len(a))]; co = lstsq(A, a.net, rcond=None)[0]; p = np.c_[b[cols], np.ones(len(b))] @ co
        tr = np.sqrt(np.mean((A @ co - a.net) ** 2))
        return tr, np.sqrt(np.mean((p - b.net) ** 2)), np.corrcoef(p, b.net)[0, 1], co, len(b)
    sets = {"BPM": ["bpm"], "RAPM": ["adj_rapm"], "raw RAPM": ["rapm"], "BPM + RAPM": ["bpm", "adj_rapm"], "off/def split": ["obpm", "dbpm", "o_adj_rapm", "d_adj_rapm"], "SPM": ["spm"], "SPM + BPM + RAPM": ["spm", "bpm", "adj_rapm"]}
    res = {}
    for nm, cols in sets.items():
        best = None
        for decay, reg, pr in itertools.product((.35, .5, .65, .8), (200, 500, 1000, 1800), (-1.0, -2.0, -3.0)):
            X = table(D, M, T, cols, decay, reg, {c: pr * (1 if "bpm" in c or c == "spm" else .5) / (2 if c[:2] in ("ob", "db", "o_", "d_") else 1) for c in cols})
            s = score(X, cols)
            if best is None or s[0] < best[0][0]: best = (s, decay, reg, pr)
        s, d_, r_, p_ = best; res[nm] = dict(train_rmse=round(s[0], 3), test_rmse=round(s[1], 3), test_r=round(s[2], 3), coef=[round(float(x), 3) for x in s[3]], decay=d_, reg=r_, prior=p_, cols=cols, n=s[4])
        print(f"{nm:20s} chosen on <= {cut}: {res[nm]}")
    # the plain alternative: assume every team repeats last season
    z = T.merge(T.assign(season=T.season + 1), on=["team_id", "season"], suffixes=("", "_last")); z = z[z.season > cut]
    print("last season's net rating:", round(np.sqrt(np.mean((z.net - z.net_last) ** 2)), 3), round(np.corrcoef(z.net, z.net_last)[0, 1], 3), len(z))
    json.dump(res, open(f"/tmp/lab/res_{sp}.json", "w"))
