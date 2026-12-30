"""BFS award races: one method for every voted award.

For each award BFS builds the list of serious candidates in every past season it has data for, at four points of the season
(after 25%, 50%, 75% and 100% of the schedule), and learns which numbers separated the player who went on to WIN the vote.
The model is a conditional logit (each season is one contest with one winner):
    strength = sum of weight x (how many standard deviations the candidate is above the other candidates)
    chance   = exp(strength) / sum of exp(strength) over all candidates
Where the full vote is known (sports/award_votes.json) the model also learns from second to sixth place: who came next among those left.
Weights are held toward zero (there are only 10 to 27 past votes per award) and a stat can never count against a player when
more of it is better. Every award's weights are the average of eight fits (research/awards_fit.py), tested on the last ten votes, always learning
only from seasons before the one it is asked about; the results are in sports/awards_model.json and shown on the site. The four points
of a season also learn a little from each other. This file holds the features, used the same way in the tests and live.
"""
import os, json, re, math, unicodedata
import numpy as np, pandas as pd
from . import sources as S
from .qualified import cup_ids

HERE = os.path.dirname(os.path.abspath(__file__))
FR = (.25, .5, .75, 1.0)
HIST = {k: v for k, v in json.load(open(os.path.join(HERE, "award_history.json"))).items() if k[0] != "_"}


def key(n):
    n = unicodedata.normalize("NFKD", str(n)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?", "", n))


def names(sp, k, y):
    w = HIST[sp][k].get(str(y)); return {key(x) for x in ([w] if isinstance(w, str) else w or [])}


def z(x):
    x = pd.Series(x, dtype=float); s = x.std(ddof=0); return (x - x.mean()) / s if s and s > 1e-9 else x * 0.0


def won_before(sp, k, y, n):
    """how many of the last three votes he won (voters come back to the same names, or tire of them: the data decides)"""
    c = {}
    for x in range(y - 3, y):
        for w in names(sp, k, x): c[w] = c.get(w, 0) + 1
    return n.map(key).map(c).fillna(0).astype(float)


def upto(g, frac, full):
    """each team's first `frac` of its schedule: g has one row per team and game with columns tid, gid, date"""
    g = g.sort_values("date"); i = g.groupby("tid").cumcount(); n = g.groupby("tid").gid.transform("size")
    return g[i < np.ceil(np.minimum(n, full) * frac)] if frac < 1 else g


# ------------------------------------------------------------------------------------------------------------ basketball
BB = {"nba": ("espn_nba_player_boxscores", 82), "wnba": ("espn_wnba_player_boxscores", 40), "ncaam": ("espn_mens_college_basketball_player_boxscores", 31)}


def bball_games(sp, y, now=False):
    d = S.sdv(BB[sp][0], f"player_box_{y}", refresh=now)
    if d is None: return None
    d = d[(d.season_type == 2) & (~d.did_not_play.fillna(False).astype(bool)) & (pd.to_numeric(d.minutes, errors="coerce").fillna(0) > 0)].copy()
    d = d[pd.to_numeric(d.athlete_id, errors="coerce").notna() & pd.to_numeric(d.team_id, errors="coerce").notna()]
    d = d[~pd.to_numeric(d.game_id, errors="coerce").fillna(0).astype("int64").astype(str).isin(cup_ids(sp))]      # the NBA Cup final counts for neither the standings nor a season
    if d.empty: return None
    n = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0).astype(float) if c in d else 0.0
    o = pd.DataFrame({"pid": d.athlete_id.astype(float).astype(int), "gid": d.game_id.astype(str), "tid": d.team_id.astype(int), "n": d.athlete_display_name, "date": pd.to_datetime(d.game_date), "ab": d.team_abbreviation,
                      "img": d.athlete_headshot_href, "pos": d.athlete_position_abbreviation, "opp": pd.to_numeric(d.opponent_team_id, errors="coerce"), "ha": d.home_away, "win": d.team_winner.fillna(False).astype(float),
                      "tp": n("team_score"), "op": n("opponent_team_score"), "mn": n("minutes"), "pts": n("points"), "reb": n("rebounds"), "ast": n("assists"), "stl": n("steals"), "blk": n("blocks"), "drb": n("defensive_rebounds"),
                      "fga": n("field_goals_attempted"), "fgm": n("field_goals_made"), "fta": n("free_throws_attempted"), "ftm": n("free_throws_made"), "orb": n("offensive_rebounds"), "pf": n("fouls"), "tov": n("turnovers"), "pm": n("plus_minus"), "st": d.starter.fillna(False).astype(float)})
    o["gs"] = (n("points") + .4 * n("field_goals_made") - .7 * n("field_goals_attempted") - .4 * (n("free_throws_attempted") - n("free_throws_made")) + .7 * n("offensive_rebounds") + .3 * n("defensive_rebounds")
               + n("steals") + .7 * n("assists") + .7 * n("blocks") - .4 * n("fouls") - n("turnovers"))
    k = o.drop_duplicates(["tid", "gid"]).groupby("tid").size(); return o[o.tid.isin(k[k >= k.max() * .4].index)]     # all-star and exhibition teams out


def margins(t):
    """scoring margin adjusted for every opponent and home court"""
    from scipy.sparse import csr_matrix; from scipy.sparse.linalg import lsqr
    t = t[(t.tp > 0) & (t.op > 0) & t.opp.notna()]; ids = {x: i for i, x in enumerate(sorted(set(t.tid) | set(t.opp)))}; m, n = len(t), len(ids); r = np.arange(m)
    X = csr_matrix((np.r_[np.ones(m), -np.ones(m), np.where(t.ha == "home", 1., -1.)], (np.r_[r, r, r], np.r_[t.tid.map(ids), t.opp.map(ids), np.full(m, n)])), shape=(m, n + 1))
    s = lsqr(X, (t.tp - t.op).clip(-30, 30).to_numpy(float), damp=.3)[0]; return {k: s[i] for k, i in ids.items()}


def stops(d):
    """Oliver's individual defensive rating turned into points saved a game: a blend of what his own stops (steals, blocks, defensive
    rebounds) did to the other team's possessions and how the whole team defended while he played"""
    t = d.groupby(["gid", "tid"]).agg(fga=("fga", "sum"), fgm=("fgm", "sum"), fta=("fta", "sum"), ftm=("ftm", "sum"), orb=("orb", "sum"), drb=("drb", "sum"), tov=("tov", "sum"), stl=("stl", "sum"), blk=("blk", "sum"), pf=("pf", "sum"), mn=("mn", "sum"), pts=("pts", "sum")).reset_index()
    o = t.merge(t, on="gid", suffixes=("", "_o")); o = o[o.tid != o.tid_o]; s = o.groupby("tid").sum(numeric_only=True); s["poss"] = ((s.fga + .44 * s.fta - s.orb + s.tov) + (s.fga_o + .44 * s.fta_o - s.orb_o + s.tov_o)) / 2
    q = d.groupby(["pid", "tid"]).agg(mn=("mn", "sum"), stl=("stl", "sum"), blk=("blk", "sum"), drb=("drb", "sum"), pf=("pf", "sum"), g=("gid", "nunique")).reset_index(); T = s.reindex(q.tid).reset_index(drop=True)
    dor = T.orb_o / (T.orb_o + T.drb); dfg = T.fgm_o / T.fga_o; fw = dfg * (1 - dor) / (dfg * (1 - dor) + (1 - dfg) * dor)
    s1 = q.stl + q.blk * fw * (1 - 1.07 * dor) + q.drb * (1 - fw); s2 = ((T.fga_o - T.fgm_o - T.blk) / T.mn * fw * (1 - 1.07 * dor) + (T.tov_o - T.stl) / T.mn) * q.mn + q.pf / T.pf * .4 * T.fta_o * (1 - T.ftm_o / T.fta_o) ** 2
    stop = ((s1 + s2) * T.mn / (T.poss * q.mn)).clip(0, 1); rt = 100 * T.pts_o / T.poss; sc = T.fgm_o + (1 - (1 - T.ftm_o / T.fta_o) ** 2) * T.fta_o * .4
    pr = rt + .2 * (100 * T.pts_o / sc * (1 - stop) - rt); lg = 100 * s.pts_o.sum() / s.poss.sum(); q["sv"] = (lg * 1.08 - pr) / 100 * T.poss * q.mn / T.mn; return q.groupby("pid").sv.sum() / q.groupby("pid").g.sum()


def bball(sp, y, frac=1.0, now=False, G=None):
    G = G if G is not None else bball_games(sp, y, now)
    if G is None: return None
    t = upto(G.drop_duplicates(["tid", "gid"]), frac, BB[sp][1]); d = G.merge(t[["tid", "gid"]], on=["tid", "gid"])
    a = d.groupby("pid").agg(n=("n", "last"), gp=("gid", "nunique"), tid=("tid", "last" if sp == "ncaam" else lambda x: x.value_counts().index[0]), img=("img", "last"), pos=("pos", "last"), starts=("st", "sum"),
                             **{c: (c, "mean") for c in ("mn", "pts", "reb", "ast", "stl", "blk", "drb", "tov", "pm", "gs")})
    T = t.groupby("tid"); w, g = T.win.sum(), T.size(); a["tg"] = a.tid.map(g); a["win"] = a.tid.map(w / g); a["rec"] = [f"{int(w[x])}-{int(g[x] - w[x])}" for x in a.tid]
    if sp != "ncaam":                                                             # points a night he saves his team on defense, from the box scores (Dean Oliver's "stops", measured against the league)
        a["dws"] = stops(d).reindex(a.index)
    a["allow"] = a.tid.map(T.op.mean()); a["mgp"] = g.max(); a["ab"] = a.tid.map(T.ab.last())
    if sp == "ncaam": a["srs"] = a.tid.map(margins(t))
    return a


def bball_past(L):
    """L: the finished seasons before this one, oldest first. Each player's number of seasons and the best one he has had"""
    d = pd.concat([t.loc[t.gp >= 20, ["gs"]] for t in L if t is not None]) if L else pd.DataFrame({"gs": []}); n = pd.concat([t[["gp"]] for t in L if t is not None]) if L else pd.DataFrame({"gp": []})
    return pd.DataFrame({"yrs": n.groupby(level=0).gp.size(), "best": d.groupby(level=0).gs.max()})


def bball_cands(sp, k, y, T, P, seen, frac):
    """T: this season so far, P: last season, seen: players of earlier seasons"""
    full = BB[sp][1]; T = T.copy(); last = (P.gs * (P.gp / P.mgp).clip(upper=1)) if P is not None else pd.Series(dtype=float)
    T["last"] = last.reindex(T.index).fillna(0); reg = T.gp >= .6 * T.tg
    if sp == "nba" and y >= 2024 and k in ("mvp", "dpoy", "mip"): reg &= T.gp + (full - T.tg).clip(lower=0) >= 65
    if k in ("mvp", "poy"):
        c = T[reg]; c = c.nlargest(40, "gs").copy(); F = {"gs": z(c.gs), "pts": z(c.pts), "pm": z(c.pm), "win": z(c.win), "last": z(c["last"])}
        if sp == "ncaam": F["srs"] = z(c.srs)
    elif k == "dpoy":
        c = T[reg & (T.mn >= .42 * (48 if sp == "nba" else 40))].copy(); c["s"] = z(c.blk) + z(c.stl) + z(c.drb) * .5 - z(c.allow); c = c.nlargest(60, "s")
        gd = c.pos.isin(["G", "PG", "SG"]); F = {"blk": z(c.blk), "stl": z(c.stl), "drb": z(c.drb), "allow": z(-c.allow), "pm": z(c.pm), "win": z(c.win), "mn": z(c.mn),
             "guard": gd.astype(float), "dws": z(c.dws), "scorer": z(c.pts), "stlb": pd.Series(np.where(gd, 0.0, z(c.stl)), c.index), "best3": (c.allow.rank(method="min") <= c.allow.sort_values().drop_duplicates().iloc[:3].size).astype(float) if len(c) > 5 else 0.0 * c.mn}
    elif k == "roy":
        c = T[~T.index.isin(seen) & (T.gp >= .5 * T.tg)].copy(); 
        c = c.nlargest(15, "gs"); F = {"gs": z(c.gs), "pts": z(c.pts), "gp": z(c.gp / c.tg), "mn": z(c.mn), "win": z(c.win)}
    elif k == "smoy":
        c = T[reg & (T.starts < T.gp / 2)].nlargest(30, "gs").copy(); F = {"gs": z(c.gs), "pts": z(c.pts), "mn": z(c.mn), "win": z(c.win), "bench": z(1 - c.starts / c.gp)}
    elif k == "mip":
        if P is None: return None, None
        c = T[reg].join(P[["gs", "mn", "pts", "gp"]], rsuffix="0", how="inner"); c = c[(c.gp0 >= 20) & (c.gs0 <= 16)].copy(); c["d"] = c.gs - c.gs0; c["dp"] = c.pts - c.pts0; c["dm"] = c.mn - c.mn0
        c["yrs"] = c.yrs if "yrs" in c else 5.0; c["best"] = c.best.fillna(c.gs0) if "best" in c else c.gs0
        c["s"] = z(c.d) + z(c.gs); c = c.nlargest(40, "s"); F = {"d": z(c.d), "dp": z(c.dp), "gs": z(c.gs), "pts": z(c.pts), "dm": z(c.dm), "win": z(c.win), "gp1": z(c.gp / c.tg), "soph": (c.yrs <= 1).astype(float), "third": (c.yrs == 2).astype(float), "vet": (c.yrs >= 7).astype(float), "dbest": z(c.gs - c.best), "star": ((c.pts >= 20) & (c.pts0 < 20)).astype(float), "lvl": z(c.pts * c.mn / 36)}
    if k in ("mvp", "dpoy"): F["prev"] = won_before(sp, k, y, c.n)
    return c, pd.DataFrame(F, index=c.index)


# -------------------------------------------------------------------------------------------------------------- football
NV = "https://github.com/nflverse/nflverse-data/releases/download/"
NTM = {"OAK": "LV", "SD": "LAC", "STL": "LA", "SL": "LA", "ARZ": "ARI", "BLT": "BAL", "CLV": "CLE", "HST": "HOU"}


def grab(url, name, fresh):
    f = os.path.join(S.CACHE, name)
    if not S.OFFLINE and (fresh or not os.path.exists(f)):
        try: b = S.get(url, timeout=180); open(f + ".part", "wb").write(b); os.replace(f + ".part", f)
        except Exception as e: S.STATS["fail"].append(f"{name}: {e}")
    if not os.path.exists(f): return None
    return pd.read_parquet(f) if f.endswith("parquet") else pd.read_csv(f, low_memory=False)


def nfl_games(y, now=False): return grab(NV + f"stats_player/stats_player_week_{y}.parquet", f"nflv_spw_{y}.parquet", now)
def nfl_sched(now=False): return grab(NV + "schedules/games.csv", "nfl_games_nv.csv", now)
def nfl_people(now=False): return grab(NV + "players/players.parquet", "nflv_players.parquet", now)


def nfl(sp, y, frac=1.0, now=False, G=None):
    d, g, P = G if G is not None else (nfl_games(y, now), nfl_sched(now), nfl_people(now))
    if d is None or g is None: return None
    d = d[d.season_type == "REG"]; g = g[(g.season == y) & (g.game_type == "REG") & g.home_score.notna()]
    if d.empty or g.empty: return None
    full = 18 if y >= 2021 else 17; wk = g.week.max() if frac >= 1 else math.ceil(full * frac); d = d[d.week <= wk]; g = g[g.week <= wk]
    n = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0).astype(float) if c in d else pd.Series(0.0, d.index)
    e = pd.DataFrame({"pid": d.player_id, "n": d.player_display_name, "tm": d.team.replace(NTM), "pos": d.position, "week": d.week, "img": d.headshot_url, "epa": n("passing_epa") + n("rushing_epa") + n("receiving_epa"), "py": n("passing_yards"), "ptd": n("passing_tds"),
                      "int": n("passing_interceptions"), "ry": n("rushing_yards"), "rtd": n("rushing_tds"), "rec": n("receptions"), "cy": n("receiving_yards"), "ctd": n("receiving_tds"), "sk": n("def_sacks"), "qbh": n("def_qb_hits"),
                      "tfl": n("def_tackles_for_loss"), "di": n("def_interceptions"), "pd": n("def_pass_defended"), "ff": n("def_fumbles_forced"), "tk": n("def_tackles_solo") + n("def_tackle_assists"), "dtd": n("def_tds"), "att": n("attempts"), "cmp": n("completions")})
    a = e.sort_values("week").groupby("pid").agg(n=("n", "last"), tm=("tm", "last"), pos=("pos", "last"), img=("img", "last"), gp=("week", "nunique"), **{c: (c, "sum") for c in e.columns[6:]})
    W = pd.concat([pd.DataFrame({"tm": g.home_team, "r": np.sign(g.home_score - g.away_score)}), pd.DataFrame({"tm": g.away_team, "r": np.sign(g.away_score - g.home_score)})]); W["tm"] = W.tm.replace(NTM); w = W.groupby("tm").r
    a["win"] = a.tm.map((w.mean() + 1) / 2); a["tg"] = a.tm.map(w.size()); a["rcd"] = a.tm.map(w.agg(lambda r: f"{(r > 0).sum()}-{(r < 0).sum()}" + (f"-{(r == 0).sum()}" if (r == 0).any() else "")))
    a["yds"] = a.py + a.ry + a.cy; a["scr"] = a.ry + a.cy; a["td"] = a.ptd + a.rtd + a.ctd
    O = pd.concat([g[["home_team", "away_score"]].set_axis(["tm", "p"], axis=1), g[["away_team", "home_score"]].set_axis(["tm", "p"], axis=1)]); a["pa"] = a.tm.map(O.assign(tm=O.tm.replace(NTM)).groupby("tm").p.mean())       # points his team allows a game
    m = lambda x: np.clip(x, 0, 2.375); q = a.att.clip(lower=1); a["rate"] = (m((a.cmp / q - .3) * 5) + m((a.py / q - 3) * .25) + m(a.ptd / q * 20) + m(2.375 - a.int / q * 25)) / .06      # the NFL's passer rating
    P = P[P.gsis_id.notna()].drop_duplicates("gsis_id").set_index("gsis_id")
    a["rook"] = (P.rookie_season.reindex(a.index) == y).values; a["pick"] = P.draft_pick.reindex(a.index).fillna(260).values.astype(float); a["eid"] = P.espn_id.reindex(a.index).values; a["mgp"] = a.tg.max()
    return a[a.win.notna()]


OFFP = {"QB", "RB", "WR", "TE", "FB", "HB"}


AFC = {"BAL", "BUF", "CIN", "CLE", "DEN", "HOU", "IND", "JAX", "KC", "LAC", "LV", "MIA", "NE", "NYJ", "PIT", "TEN", "OAK", "SD"}


def best_in_conf(T):
    w = T.drop_duplicates("tm").set_index("tm").win; a = w.index.isin(AFC); return pd.Series(np.where(a, w[a].max() if a.any() else 1, w[~a].max() if (~a).any() else 1), w.index)


def nfl_cands(sp, k, y, T, P, seen, frac, P2=None):
    """P: last season, P2: the one before. "hist" features count only what lies beyond an ordinary great season on a 17-game pace
    (1,500 receiving or 1,800 rushing-back scrimmage yards, 15 touchdowns; 13 sacks, 6 interceptions), so a historic year reads as one"""
    T = T.copy(); G = np.maximum(T.tg, 1) / 17; over = lambda x, a, b: np.clip((x / G.reindex(x.index) - a) / b, 0, None); off = T.pos.isin(OFFP); reg = T.gp >= .58 * T.tg; isq = (T.pos == "QB")
    if k in ("mvp", "opoy"):
        T["last"] = P.epa.reindex(T.index).fillna(0) if P is not None else 0.0
        for a, b in (("ry", "lr"), ("cy", "lc"), ("py", "lp")): T[b] = T[a] / max(1, T[a].max())
        T["lead"] = np.where(isq, T.lp, T[["lr", "lc"]].max(axis=1)); q = T[reg & off]
        c = q.loc[q.epa.nlargest(25).index.union(q.scr.nlargest(15).index).union(q.lead.nlargest(12).index)].copy(); Q = (c.pos == "QB").astype(float); nq = c.pos != "QB"
        zz = lambda s, m: pd.Series(np.where(m, z(s.where(m)).fillna(0), 0.0), c.index)
        wr = c.pos.isin(["WR", "TE"]); hist = {"histw": over(c.scr, 1500, 300).where(wr, 0), "histr": over(c.scr, 1800, 300).where(nq & ~wr, 0), "htd": over(c.td, 15, 5).where(nq, 0)}
        F = {"qepa": zz(c.epa, Q > 0), "qtd": zz(c.td, Q > 0), "nyd": zz(c.scr, nq), "ntd": zz(c.td, nq), **hist, "qb": Q, "win": z(c.win), "last": z(c["last"]), "era": Q * (y >= (2013 if k == "mvp" else 2019)), "lead1": (nq & ((c.lr >= .999) | (c.lc >= .999))).astype(float)}      # every MVP since 2013 has been a quarterback; since 2019 voters keep the offensive award for everyone else
        qi = c.int / c.tg.clip(lower=1); F |= {"qint": -zz(qi, Q > 0), "qrush": zz(c.ry + 60 * c.rtd, Q > 0), "seed": (c.win >= c.tm.map(best_in_conf(T)) - 1e-9).astype(float), "winq": z(c.win).clip(upper=1.0), "epag": zz(c.epa / c.gp, Q > 0), "prev": won_before(sp, k, y, c.n), "qtot": zz(c.yds, Q > 0), "rate": zz(c.rate, Q > 0), "rate1": Q * (c.rate >= c.rate[Q > 0].max() - .05), "qtd1": Q * (c.td >= c.td[Q > 0].max() - .1), "qseed": Q * (c.win >= c.tm.map(best_in_conf(T)) - 1e-9)}
        if k == "opoy": F.pop("lead1"); F |= {"qyd": zz(c.yds, Q > 0), "nlead": zz(c.lead, nq), "nepa": zz(c.epa, nq), "top": (c.win >= np.sort(T.drop_duplicates("tm").win)[-4]).astype(float)}
    elif k == "dpoy":
        c = T[reg & ~T.pos.isin(OFFP | {"K", "P", "LS"})].copy()
        v = lambda Q: (Q.sk + Q.tfl * .5 + Q.di * 1.5 + Q.pd * .25 + Q.ff * .7).reindex(c.index).fillna(0) if Q is not None else pd.Series(0.0, c.index)
        c["last"] = np.maximum(v(P), .7 * v(P2))                               # his name with voters: the better of his last two seasons
        c["s"] = z(c.sk) + z(c.tfl) * .5 + z(c.di) * .7 + z(c.pd) * .4 + z(c.tk) * .3 + z(c.dtd) * .3; c = c.nlargest(60, "s"); F = {"sk": z(c.sk), "qbh": z(c.qbh), "tfl": z(c.tfl), "di": z(c.di), "pd": z(c.pd), "ff": z(c.ff), "win": z(c.win), "last": z(c["last"]), "hsk": over(c.sk, 13, 4), "hint": over(c.di, 6, 2)}
        db = c.pos.isin(["CB", "S", "SS", "FS", "DB", "SAF"]); zd = lambda s, m: pd.Series(np.where(m, z(s.where(m)).fillna(0), 0.0), c.index); F |= {"db": db.astype(float), "dbp": zd(c.di * 2 + c.pd * .5 + c.dtd * 2, db), "sk1": (c.sk >= T.sk.max() - .01).astype(float), "prev": won_before(sp, k, y, c.n), "sktfl": z(c.sk + c.tfl * .5), "dtd": z(c.dtd), "seed": (c.win >= c.tm.map(best_in_conf(T)) - 1e-9).astype(float)}
        pa = np.sort(T.drop_duplicates("tm").pa); F |= {"tdef": z(-c.pa), "topd": (c.pa <= pa[2] + 1e-9).astype(float), "dbdef": (db & (c.pa <= pa[3] + 1e-9)).astype(float)}      # how good his whole defense is
    elif k == "oroy":
        c = T[T.rook & off & (T.gp >= .35 * T.tg)].copy(); c["s"] = z(c.yds) + z(c.epa) + z(c.td); c = c.nlargest(20, "s"); F = {"epa": z(c.epa), "yds": z(c.yds), "td": z(c.td), "scr": z(c.scr), "qb": (c.pos == "QB").astype(float), "pick": z(-np.log(c.pick)), "win": z(c.win), "epag": z(c.epa / c.gp), "best1": (c.scr >= c.scr.max() - .1).astype(float), "qbw": pd.Series(np.where(c.pos == "QB", z(c.win), 0.0), c.index), "top5": (c.pick <= 5).astype(float)}
    elif k == "droy":
        c = T[T.rook & ~off & ~T.pos.isin({"K", "P", "LS"}) & (T.gp >= .35 * T.tg)].copy(); c["s"] = z(c.tk) + z(c.sk) + z(c.di) + z(c.pd) * .5 + z(c.tfl) * .5; c = c.nlargest(25, "s")
        F = {"big": z(c.sk + c.tfl * .5 + c.di * 2 + c.pd * .4 + c.tk * .12 + c.ff * .7), "tk": z(c.tk), "sk": z(c.sk), "di": z(c.di), "pick": z(-np.log(c.pick)), "pd": z(c.pd), "tfl": z(c.tfl), "win": z(c.win), "top5": (c.pick <= 5).astype(float), "db": c.pos.isin(["CB", "S", "SS", "FS", "DB", "SAF"]).astype(float), "qbh": z(c.qbh), "tdef": z(-c.pa), "pd1": (c.pd >= c.pd.max() - .1).astype(float)}
    if k == "opoy": F["prev"] = won_before(sp, k, y, c.n)
    return c, pd.DataFrame(F, index=c.index)


# ---------------------------------------------------------------------------------------------------------------- hockey
def nhl_games(y, now=False):
    s = S.sdv("nhl_skater_boxscores", f"skater_box_{y}", refresh=now); g = S.sdv("nhl_goalie_boxscores", f"goalie_box_{y}", refresh=now)
    if s is None or g is None: return None
    r = lambda x: x[x.game_id.astype(str).str[4:6] == "02"].copy(); return r(s), r(g)


def nhl(sp, y, frac=1.0, now=False, G=None):
    G = G if G is not None else nhl_games(y, now)
    if G is None or G[0].empty: return None
    s, g = G; tg = pd.concat([x[["team_abbrev", "game_id", "game_date"]] for x in (s, g)]).drop_duplicates(["team_abbrev", "game_id"]).rename(columns={"team_abbrev": "tid", "game_id": "gid", "game_date": "date"})
    t = upto(tg, frac, 82)[["tid", "gid"]].rename(columns={"tid": "team_abbrev", "gid": "game_id"}); s, g = s.merge(t), g.merge(t)
    dec = g[g.decision.isin(["W", "L", "O"])].drop_duplicates(["team_abbrev", "game_id"]); w = dec.groupby("team_abbrev").decision; win = w.agg(lambda x: ((x == "W").sum() * 2 + (x == "O").sum()) / (2 * len(x)))
    rcd = w.agg(lambda x: f"{(x == 'W').sum()}-{(x == 'L').sum()}-{(x == 'O').sum()}"); m = s.toi.astype(str).str.split(":", expand=True); s["t"] = pd.to_numeric(m[0], errors="coerce") + pd.to_numeric(m[1], errors="coerce") / 60
    a = s.groupby("player_id").agg(n=("player_name", "last"), tm=("team_abbrev", "last"), pos=("position", "last"), gp=("game_id", "nunique"), pts=("points", "sum"), g=("goals", "sum"), a=("assists", "sum"), pm=("plus_minus", "sum"), t=("t", "mean"))
    sv = g.saves.sum() / max(1, g.shots_against.sum()); b = g[g.shots_against.fillna(0) > 0].assign(w=(g.decision == "W")).groupby("player_id").agg(n=("player_name", "last"), tm=("team_abbrev", "last"), gp=("game_id", "nunique"), sa=("shots_against", "sum"), ga=("goals_against", "sum"), w=("w", "sum"))
    b = b[b.sa > 0]; b["gsaa"] = b.sa * (1 - sv) - b.ga; b["svp"] = 1 - b.ga / b.sa; b["pos"] = "G"; a = pd.concat([a[~a.index.isin(b.index)], b]); n = dec.groupby("team_abbrev").size()
    a["win"] = a.tm.map(win); a["tg"] = a.tm.map(n); a["rcd"] = a.tm.map(rcd); a["mgp"] = n.max(); return a[a.win.notna()]


def ikey(n):
    p = str(n).replace(".", ". ").split() if "." in str(n).split(" ")[0] else str(n).split(" ")
    while len(p) > 2 and len(p[1]) == 2 and p[1][1] == ".": p.pop(1)      # P.K. Subban is "P. Subban" in the older files
    return key(p[0])[:1] + "|" + key(" ".join(p[1:]))


# too old to be a rookie (the Calder is for players under 26 on September 15). The live race checks birthdays; these are the ones that mattered in the past seasons BFS learns from
OVER26 = {(2020, "n|gusev"), (2023, "a|kuzmenko")}


def hwon(k, y, n): return n.map(lambda n: sum(ikey(n) == ikey(w) for x in range(y - 3, y) for w in _raw("nhl", k, x))).astype(float)


def nhl_cands(sp, k, y, T, P, seen, frac):
    T = T.copy(); G = T.pos == "G"; zz = lambda s, m: pd.Series(np.where(m, z(s.where(m)).fillna(0), 0.0), s.index)
    if k == "hart":
        T["last"] = (P.pts.fillna(0) / P.mgp).reindex(T.index).fillna(0) if P is not None else 0.0; a = T[~G & (T.gp >= .6 * T.tg)].nlargest(40, "pts"); b = T[G & (T.gp >= .45 * T.tg)].nlargest(12, "gsaa"); c = pd.concat([a, b]); g = c.pos == "G"
        F = {"pts": zz(c.pts, ~g), "g": zz(c.g, ~g), "pm": zz(c.pm, ~g), "gsaa": zz(c.gsaa, g), "goalie": g.astype(float), "win": z(c.win), "last": zz(c["last"], ~g)}
        tg_ = T[~G].groupby("tm").g.sum(); F |= {"share": zz(c.pts / c.tm.map(tg_).clip(lower=1), ~g), "ptg": zz(c.pts / c.gp, ~g), "lead1": (~g & (c.pts >= T.pts.max() - .1)).astype(float), "ghist": zz(c.g, ~g).clip(lower=2) - 2, "gwin": zz(c.w, g), "prev": hwon(k, y, c.n)}
    elif k == "vezina":
        T["last"] = P.gsaa.reindex(T.index).fillna(0) if P is not None and "gsaa" in P else 0.0; c = T[G & (T.gp >= .4 * T.tg)].copy(); F = {"gsaa": z(c.gsaa), "svp": z(c.svp), "w": z(c.w), "gp": z(c.gp), "last": z(c["last"])}
    elif k == "norris":
        T["last"] = (P.pts.fillna(0) / P.mgp).reindex(T.index).fillna(0) if P is not None else 0.0; c = T[(T.pos == "D") & (T.gp >= .6 * T.tg)].copy(); c["s"] = z(c.pts) + z(c.t); c = c.nlargest(40, "s")
        F = {"pts": z(c.pts), "g": z(c.g), "t": z(c.t), "last": z(c["last"])}      # plus-minus and the team's record were tried: leaving them out called the ballots of later seasons better
    elif k == "calder":
        T = T[~T.n.map(lambda n: (y, ikey(n)) in OVER26)]; G = T.pos == "G"; a = T[~G & ~T.index.isin(seen) & (T.gp >= .4 * T.tg)].nlargest(25, "pts"); b = T[G & ~T.index.isin(seen) & (T.gp >= .3 * T.tg)]; c = pd.concat([a, b]); g = c.pos == "G"; dd = c.pos == "D"
        F = {"pts": zz(c.pts, ~g), "g": zz(c.g, ~g), "t": zz(c.t, ~g), "dman": dd.astype(float), "gsaa": pd.Series(np.where(g, c.gsaa.fillna(0) / 10, 0.0), c.index), "goalie": g.astype(float), "win": z(c.win), "dpts": zz(c.pts, dd), "ptg": zz(c.pts / c.gp, ~g)}
    if k in ("vezina", "norris"): F["prev"] = hwon(k, y, c.n)
    if k == "norris": F |= {"pm": z(c.pm), "win": z(c.win), "ptg": z(c.pts / c.gp), "lead1": (c.pts >= c.pts.max() - .1).astype(float)}
    return c, pd.DataFrame(F, index=c.index)


def _raw(sp, k, y):
    w = HIST[sp][k].get(str(y)); return [w] if isinstance(w, str) else w or []


# -------------------------------------------------------------------------------------------------------------- baseball
AL = {108, 110, 111, 114, 116, 117, 118, 133, 136, 139, 140, 141, 142, 145, 147}          # MLB's team ids; the other 15 clubs are the National League
WOBA = {"walk": .69, "hit_by_pitch": .72, "single": .88, "double": 1.25, "triple": 1.58, "home_run": 2.03}
NOTPA = ("stolen", "caught", "pickoff", "wild", "passed", "other_out", "runner", "game_adv", "balk")
POSADJ = {2: 12.5, 6: 7.5, 4: 2.5, 5: 2.5, 8: 2.5, 7: -7.5, 9: -7.5, 3: -12.5, 0: -17.5}


def mlb_games(y, now=False):
    d = S.sdv("mlb_pbp", f"mlb_pbp_{y}", refresh=now); g = S.sdv("mlb_schedules", f"mlb_schedule_{y}", refresh=now)
    if d is None or g is None: return None
    f = S.sdv("mlb_fielding_models", f"mlb_oaa_{y}", refresh=now); g = g[(g.game_type == "R") & g.detailed_state.isin(["Final", "Completed Early"])].drop_duplicates("game_pk").set_index("game_pk"); d = d[d.game_pk.isin(g.index) & d.event_type.notna()].sort_values(["game_pk", "at_bat_index"]).copy()
    top = d.half_inning.eq("top"); d["bt"] = np.where(top, d.game_pk.map(g.away_team_id), d.game_pk.map(g.home_team_id)); d["pt"] = np.where(top, d.game_pk.map(g.home_team_id), d.game_pk.map(g.away_team_id)); d["date"] = pd.to_datetime(d.game_pk.map(g.game_date))
    tot = d.away_score + d.home_score; d["runs"] = (tot - tot.groupby(d.game_pk).shift().fillna(0)).clip(lower=0); h = [d.game_pk, d.inning, d.half_inning]; d["o"] = (d.outs - d.outs.groupby(h).shift().fillna(0)).clip(lower=0)
    e = d.event_type; d["pa"] = (~e.str.startswith(NOTPA)).astype(float); d["w"] = e.map(WOBA).fillna(0); d["wd"] = d.pa * (~e.isin(["intent_walk", "sac_bunt", "catcher_interf"])); d["hr"] = e.eq("home_run").astype(float)
    d["k"] = e.str.startswith("strikeout").astype(float); d["bb"] = e.isin(["walk", "intent_walk", "hit_by_pitch"]).astype(float); d["h"] = e.isin(["single", "double", "triple", "home_run"]).astype(float)
    d["ab"] = d.pa * (~e.isin(["walk", "intent_walk", "hit_by_pitch", "sac_fly", "sac_bunt", "catcher_interf", "sac_fly_double_play"])); d["rbi"] = pd.to_numeric(d.rbi, errors="coerce").fillna(0)
    q = pd.concat([pd.DataFrame({"tid": g.home_team_id, "gid": g.index, "date": pd.to_datetime(g.game_date), "win": (g.home_score > g.away_score).astype(float)}), pd.DataFrame({"tid": g.away_team_id, "gid": g.index, "date": pd.to_datetime(g.game_date), "win": (g.away_score > g.home_score).astype(float)})])
    return d, q, f


def mlb(sp, y, frac=1.0, now=False, G=None):
    G = G if G is not None else mlb_games(y, now)
    if G is None or G[0].empty: return None
    d, q, f = G; t = upto(q, frac, 162)
    if frac < 1: last = t.groupby("tid").date.max(); d = d[d.date <= d.bt.map(last)]
    lg = d.w.sum() / d.wd.sum(); wn = t.groupby("tid").win; mode = lambda x: x.value_counts().index[0]
    b = d.groupby("batter_id").agg(tid=("bt", mode), pa=("pa", "sum"), wd=("wd", "sum"), w=("w", "sum"), hr=("hr", "sum"), h=("h", "sum"), ab=("ab", "sum"), rbi=("rbi", "sum"), gb=("game_pk", "nunique"))
    lr = d.runs.sum() / d.o.sum() * 27; p = d.groupby("pitcher_id").agg(ptid=("pt", mode), bf=("pa", "sum"), outs=("o", "sum"), ra=("runs", "sum"), pk=("k", "sum"), pbb=("bb", "sum"), phr=("hr", "sum"), pg=("game_pk", "nunique"))
    fs = d.drop_duplicates(["game_pk", "half_inning"]); W = q.set_index(["gid", "tid"]).win; fs = fs.assign(win=W.reindex(pd.MultiIndex.from_arrays([fs.game_pk, fs.pt])).fillna(0).values); p["gs"] = fs.groupby("pitcher_id").size(); p["gw"] = fs.groupby("pitcher_id").win.sum()
    a = b.join(p, how="outer"); a["tid"] = a.tid.where(a.pa.fillna(0) >= a.bf.fillna(0), a.ptid).fillna(a.ptid).fillna(a.tid); num = [c for c in a.columns if c not in ("tid", "ptid")]; a[num] = a[num].fillna(0)
    a["bat"] = (a.w - lg * a.wd) / 1.25; a["ip"] = a.outs / 3; fip = (13 * a.phr + 3 * a.pbb - 2 * a.pk) / a.ip.clip(lower=1); C = lr - (13 * a.phr.sum() + 3 * a.pbb.sum() - 2 * a.pk.sum()) / a.ip.sum(); a["fip"] = fip + C; a["ra9"] = a.ra * 9 / a.ip.clip(lower=1)
    a["pit"] = a.ip / 9 * (lr * 1.15 - .5 * (a.ra9 + a.fip)); a["fld"] = 0.0; a["fp"] = 0
    if f is not None:
        f = f.assign(i=pd.to_numeric(f.fielder_id, errors="coerce"), ps=pd.to_numeric(f.position, errors="coerce")).dropna(subset=["i", "ps"]); mp = f.sort_values("opportunities").groupby("i").ps.last(); mp.index = mp.index.astype(int); oa = f.groupby("i").oaa.sum(); oa.index = oa.index.astype(int)
        a["fp"] = mp.reindex(a.index).fillna(0).astype(int); a["fld"] = a.fp.map(POSADJ).fillna(-17.5) * a.pa / 600 + (oa.reindex(a.index).fillna(0) * .85 if frac >= 1 or now else 0)        # inside a past season, fielding totals are not known yet
    a["war"] = (a.bat + 20 * a.pa / 600 + np.where(a.pa > 50, a.fld, 0) + np.where(a.ip > 5, a.pit, 0)) / 9.8
    a["win"] = a.tid.map(wn.mean()); a["tg"] = a.tid.map(wn.size()); a["mgp"] = wn.size().max(); a["rcd"] = a.tid.map(wn.agg(lambda r: f"{int(r.sum())}-{int(len(r) - r.sum())}")); a["al"] = a.tid.isin(AL)
    a["avg"] = a.h / a.ab.clip(lower=1); return a[a.win.notna()]


def mlb_cands(sp, k, y, T, P, seen, frac):
    T = T[T.al == k.startswith("al")].copy(); kk = k[2:]; T["last"] = (P.war / (P.mgp / 162)).reindex(T.index).fillna(0) if P is not None else 0.0
    if kk == "mvp":
        c = T[(T.pa >= 2.3 * T.tg) | (T.ip >= .8 * T.tg)].nlargest(40, "war").copy(); F = {"war": z(c.war), "bat": z(c.bat), "hr": z(c.hr), "rbi": z(c.rbi), "avg": z(c.avg.where(c.pa >= 2 * c.tg, c.avg.median())), "win": z(c.win), "last": z(c["last"]), "pit": (c.pa < 100 * frac).astype(float)}
    elif kk == "cy":
        c = T[T.ip >= .3 * T.tg].nlargest(35, "pit").copy(); F = {"pit": z(c.pit), "ra": z(-c.ra9), "fip": z(-c.fip), "ip": z(c.ip), "k": z(c.pk), "gw": z(c.gw), "last": z(c["last"])}
    else:
        c = T[~T.index.isin(seen) & ((T.pa >= 1.2 * T.tg) | (T.ip >= .22 * T.tg))].nlargest(25, "war").copy(); m = c.pa >= 1.2 * c.tg; F = {"war": z(c.war), "bat": z(c.bat), "hr": z(c.hr), "rbi": pd.Series(np.where(m, z(c.rbi.where(m)).fillna(0), 0.0), c.index), "win": z(c.win), "hit": m.astype(float), "k": z(c.pk)}
    F["prev"] = c["prev"] if "prev" in c else 0.0 * c.war
    if kk == "roy": F.pop("prev")
    return c, pd.DataFrame(F, index=c.index)


# ------------------------------------------------------------------------------------------------------ college football
def cfb_games(y, now=False):
    d = S.sdv("espn_cfb_player_box", f"player_box_{y}", refresh=now); g = S.sdv("cfb_schedules", f"cfb_schedules_{y}", refresh=now)
    return None if d is None or g is None else (d, g)


POWER = {"SEC", "Big Ten", "Big 12", "ACC", "Pac-10", "Pac-12"}


def cfb(sp, y, frac=1.0, now=False, G=None):
    G = G if G is not None else cfb_games(y, now)
    if G is None: return None
    d, g = G; g = g[g.home_points.notna() & g.away_points.notna()].copy(); g["date"] = pd.to_datetime(g.start_date, utc=True, format="ISO8601", errors="coerce"); g = g[g.date < pd.Timestamp(y, 12, 12, tz="UTC")]      # the vote closes after the conference title games
    r = [pd.DataFrame({"tid": g[f"{a}_id"], "gid": g.game_id, "date": g.date, "tp": g[f"{a}_points"], "op": g[f"{b}_points"], "opp": g[f"{b}_id"], "ha": np.where(g.neutral_site.fillna(False), "n", a), "ab": g[f"{a}_abbreviation"], "nm": g[f"{a}_team"], "rk": pd.to_numeric(g.get(f"{a}_rank"), errors="coerce")}) for a, b in (("home", "away"), ("away", "home"))]
    t = pd.concat(r, ignore_index=True); t["win"] = (t.tp > t.op).astype(float); t = t[t.tid.isin(t.groupby("tid").size().loc[lambda x: x >= min(6, x.max() * .5)].index)]; t = upto(t, frac, 13); s = margins(t)
    n = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0).astype(float) if c in d else pd.Series(0.0, d.index)
    e = pd.DataFrame({"pid": pd.to_numeric(d.athlete_id, errors="coerce"), "n": d.athlete_name, "tid": pd.to_numeric(d.team_id, errors="coerce"), "gid": d.game_id, "py": n("passingYards"), "ptd": n("passingTouchdowns"), "ry": n("rushingYards"), "rtd": n("rushingTouchdowns"), "rec": n("receptions"), "cy": n("receivingYards"), "ctd": n("receivingTouchdowns"),
                      "int": np.where(d.category.eq("passing"), n("interceptions"), 0), "di": np.where(d.category.eq("interceptions"), n("interceptions"), 0), "sk": n("sacks"), "pd": n("passesDefended"), "rt": n("kickReturnTouchdowns") + n("puntReturnTouchdowns"), "xt": np.where(d.category.eq("passing"), n("completions/passingAttempts"), 0)}).dropna(subset=["pid"])
    att = d["completions/passingAttempts"].astype(str).str.extract(r"(\d+)/(\d+)")[1].astype(float).fillna(0); e["att"] = att.reindex(e.index)
    e = e.merge(t[["tid", "gid"]].drop_duplicates(), on=["tid", "gid"]); a = e.groupby("pid").agg(n=("n", "last"), tid=("tid", "last"), gp=("gid", "nunique"), **{c: (c, "sum") for c in ("py", "ptd", "ry", "rtd", "rec", "cy", "ctd", "int", "di", "sk", "pd", "rt", "att")})
    cf = pd.concat([g[[f"{x}_id", f"{x}_conference"]].set_axis(["tid", "c"], axis=1) for x in ("home", "away")]).dropna().drop_duplicates("tid", keep="last").set_index("tid").c
    a["power"] = a.tid.map(lambda i: float(cf.get(i) in POWER or (cf.get(i) == "Big East" and y < 2013) or int(i) == 87)); a["ap"] = a.tid.map(t.sort_values("date").groupby("tid").rk.apply(lambda s: s.iloc[-1])).fillna(99)      # 87 is Notre Dame; ap: the poll going into the last game counted
    w = t.groupby("tid").win; a["win"] = a.tid.map(w.mean()); a["tg"] = a.tid.map(w.size()); a["mgp"] = w.size().max(); a["srs"] = a.tid.map(s); a["rcd"] = a.tid.map(w.agg(lambda r: f"{int(r.sum())}-{int(len(r) - r.sum())}")); a["ab"] = a.tid.map(t.groupby("tid").ab.last()); a["qb"] = (a.att >= 10 * a.gp).astype(float)
    a["pos"] = np.where(a.qb > 0, "QB", np.where(a.ry > a.cy, "RB", "WR")); a["yds"] = a.py + a.ry + a.cy; a["td"] = a.ptd + a.rtd + a.ctd + a.rt; a["eff"] = (a.py + 20 * a.ptd - 45 * a.int) / a.att.clip(lower=1); a["scr"] = a.ry + a.cy; return a


def cfb_cands(sp, k, y, T, P, seen, frac):
    T = T[(T.gp >= .6 * T.tg) & T.srs.notna()].copy(); T["last"] = (P.yds * np.where(P.qb > 0, .4, 1)).reindex(T.index).fillna(0) if P is not None else 0.0; q = T.qb > 0; T["s"] = 0.0
    T.loc[q, "s"] = z(T.yds[q]) + z(T.eff[q]) + z(T.srs[q]) * .5; T.loc[~q, "s"] = z(T.scr[~q]) + z(T.td[~q]) * .7 + z(T.srs[~q]) * .3 + z(T.di[~q]) * .2; c = pd.concat([T[q].nlargest(35, "s"), T[~q].nlargest(35, "s")]); g = c.qb > 0
    zz = lambda s, m: pd.Series(np.where(m, z(s.where(m)).fillna(0), 0.0), c.index)
    return c, pd.DataFrame({"qyd": zz(c.yds, g), "qtd": zz(c.td, g), "qry": zz(c.ry, g), "eff": zz(c.eff, g), "nyd": zz(c.scr, ~g), "ntd": zz(c.td, ~g), "wr": (c.pos == "WR").astype(float), "poslead": zz(c.scr / c.groupby("pos").scr.transform("max").clip(lower=1), ~g), "qb": g.astype(float), "srs": z(c.srs), "last": z(c["last"]), "power": c.power, "poll": ((26 - c.ap).clip(lower=0) / 25), "poll5": (c.ap <= 5).astype(float), "qint": -zz(c.int / c.gp, g), "both": ((~g) & (c.di + c.pd * .4 >= 2)).astype(float), "win": z(c.win), "lead1": (~g & (c.scr >= T.scr[~q].max() - .1)).astype(float),
                           "hqtd": np.clip((c.td / c.tg.clip(lower=1) * 13 - 42) / 8, 0, None).where(g, 0), "unb": (c.tg - c.win * c.tg <= 1.01).astype(float), "qtot": zz(c.yds + 25 * c.td, g)}, index=c.index)


# ---------------------------------------------------------------------------------------------------------- the model
FREE = {"scorer", "qb", "era", "goalie", "dman", "prev", "pit", "hit", "guard", "soph", "third", "vet", "db", "qbw"}                        # everything else can only help a candidate
TABLE = {"nba": bball, "wnba": bball, "ncaam": bball, "nfl": nfl, "nhl": nhl, "mlb": mlb, "ncaaf": cfb}
# numbers that were tried on top of the basic ones; research/awards_fit.py keeps one only where it called the OLDER votes better, and then
# checks the choice on the newer ones
EXTRA = {("nfl", "mvp"): ["qint", "qrush", "seed", "winq", "epag", "prev", "qtot", "rate", "rate1", "qtd1", "qseed"], ("nfl", "opoy"): ["qint", "qrush", "seed", "winq", "epag", "rate"], ("nfl", "dpoy"): ["db", "dbp", "sk1", "prev", "sktfl", "dtd", "seed", "tdef", "topd", "dbdef"],
         ("nfl", "oroy"): ["epag", "best1", "qbw", "top5"], ("nfl", "droy"): ["pd", "tfl", "win", "top5", "db", "qbh", "tdef", "pd1"], ("ncaaf", "heisman"): ["power", "poll", "poll5", "qint", "both", "win", "lead1", "hqtd", "unb", "qtot"],
         ("nba", "dpoy"): ["guard", "dws", "stlb", "best3", "scorer"], ("wnba", "dpoy"): ["guard", "dws", "stlb", "best3", "scorer"], ("nba", "mip"): ["soph", "third", "vet", "dbest", "star", "lvl"],
         ("nhl", "hart"): ["share", "ptg", "lead1", "ghist", "gwin", "prev"], ("nhl", "calder"): ["dpts", "ptg"], ("nhl", "norris"): ["pm", "win", "ptg", "lead1"]}
CANDS = {"nba": bball_cands, "wnba": bball_cands, "ncaam": bball_cands, "nfl": nfl_cands, "nhl": nhl_cands, "mlb": mlb_cands, "ncaaf": cfb_cands}


# ---------------------------------------------------------------- the last step: what a player does for his team beyond his own numbers (research/awards_impact.py)
def bball_impact(sp, y, now=False):
    """{stat: {name key: number}}: adjusted plus-minus, its defensive half and box plus-minus of one regular season; None when the file isn't there"""
    from .pranks import nk
    d = S.sdv(f"{sp}_player_impact", f"{sp}_player_impact_{y}", refresh=now)
    if d is None or not len(d): return None
    d = d[d.season_type.eq("Regular Season")].sort_values("min"); d = d.assign(k=d.player_name.map(nk)).drop_duplicates("k", keep="last").set_index("k")
    return {c: {k: float(v) for k, v in d[c].items() if v == v} for c in ("adj_rapm", "d_adj_rapm", "bpm")}


def zfill(v):
    """how far each number stands from the others, in spreads; a player without one is counted as average"""
    v = np.array([np.nan if x is None else x for x in v], float)
    if np.isfinite(v).sum() < 3: return np.zeros(len(v))
    return np.nan_to_num((v - np.nanmean(v)) / (np.nanstd(v) or 1))


def lift(p, x, b):
    """the chances after impact: each one times e^(b x), shared out again so they add up to 1"""
    s = np.log(np.maximum(np.asarray(p, float), 1e-9)) + b * np.asarray(x, float); e = np.exp(s - s.max()); return e / e.sum()


def chances(F, model, frac, cal=None):
    """win chances for a table of features; the weights sit between those learned at the nearest two points of the season"""
    f = min(1.0, max(FR[0], frac)); i = max(j for j, x in enumerate(FR) if x <= f); u = 0 if FR[i] == f else (f - FR[i]) / (FR[i + 1] - FR[i])
    W = model["w"]; w = {c: W[str(FR[i])].get(c, 0) * (1 - u) + (W[str(FR[i + 1])].get(c, 0) * u if u else 0) for c in F.columns}
    s = sum(F[c].fillna(0) * w[c] for c in F.columns); e = np.exp(s - s.max()); p = e / e.sum()
    if cal: m = cal[str(FR[i])] * (1 - u) + cal[str(FR[min(i + 1, len(FR) - 1)])] * u; p = (1 - m) * p + m * p ** .5 / (p ** .5).sum()       # see research/awards_fit.py calibrate()
    return p, w
