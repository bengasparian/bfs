"""BFS player power rankings: how good is each player, by position and overall, in every sport the data can judge.

One idea for every sport. Each player's play is turned into one number per minute, snap, plate appearance or 90 minutes.
"Right now" is the level all of his recent play points to: this season counts in full, each earlier season counts less, and
the less he has played the closer he is held to what a typical part-timer does (so ten good minutes can't top the list).
"This season" is the same number from this season alone. The mixes and settings were chosen on older seasons and scored on
newer ones (research/players_*.py, results in players_model.json).

Rating: 72 is an average regular at his position. The gap is measured in standard deviations, then shrunk by how closely
the rating is known to track real talent (`acc`: how well it called the next season, divided by the most any rating could
have done given how noisy one season is), so where the data says little nobody gets an extreme rating.
Overall lists use the same scale: a player is ranked by how far he stands above the regulars at his own position.

    python -m sports.pranks            writes data/pr_<sport>.json
"""
import os, sys, re, json, math, time, datetime, unicodedata, io, traceback
import numpy as np, pandas as pd
from . import sources as S, impact as IP

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get("BFS_OUT", "data")
MODEL = json.load(open(os.path.join(HERE, "players_model.json")))
NFLV = "https://github.com/nflverse/nflverse-data/releases/download/"
CORE = "https://raw.githubusercontent.com/olbauday/FPL-Elo-Insights/main/data/"
VAAS = "https://raw.githubusercontent.com/vaastav/Fantasy-Premier-League/master/data/"
CHAD = "https://raw.githubusercontent.com/chadwickbureau/register/master/data/people-{}.csv"
LAGS = 3


def nk(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower().replace(".", " ")
    return re.sub(r"[^a-z]", "", re.sub(r"\b(jr|sr|ii|iii|iv)\b", "", s))


def num(d, c): return pd.to_numeric(d[c], errors="coerce").fillna(0) if c in d else pd.Series(0.0, index=d.index)


def grab(url, name, fresh=True, csv=False, cols=None):
    """a file from the web, with a cached copy to fall back on (past seasons are fetched once)"""
    f = os.path.join(S.CACHE, name); os.makedirs(S.CACHE, exist_ok=True)
    if not (os.path.exists(f) and (not fresh or S.OFFLINE)):
        if S.OFFLINE: return None
        try: b = S.get(url, timeout=180); open(f + ".part", "wb").write(b); os.replace(f + ".part", f)
        except Exception as e:
            S.STATS["fail"].append(f"{name}: {e}")
            if not os.path.exists(f): return None
    return pd.read_csv(f, low_memory=False) if csv else pd.read_parquet(f, columns=cols)


def seasons(sp, cur, table):
    """this season's table made fresh, past seasons' tables kept (they no longer change)"""
    out = []
    for y in range(cur - LAGS, cur + 1):
        f = os.path.join(S.CACHE, f"{'pr3' if sp == 'nfl' else 'pr1'}_{sp}_{y}.parquet")
        if y < cur and os.path.exists(f): t = pd.read_parquet(f)
        else:
            t = table(y, y == cur)
            if t is None or t.empty:
                if y == cur: raise RuntimeError(f"{sp}: no {y} data")
                print(f"  {sp}: no data for {y}"); continue
            t["season"] = y; t["pid"] = t.pid.astype(str)
            if y < cur and not S.OFFLINE or os.environ.get("BFS_KEEP"): t.to_parquet(f)
        out.append(t)
    return pd.concat(out, ignore_index=True)


def by_price(D, cols, Y):
    """Premier League only: what players at this price and position usually do ({metric: {player: level}}). The fantasy game's prices follow
    what a player is known to be able to do, so they are a better guess about someone with little playing time than the average of everybody"""
    c = D[(D.season == Y) & (D.den > 0) & D.price.gt(0)]; o = {k: {} for k in cols}
    if len(c) < 15: return o
    lp = np.log(c.price.astype(float)); lp = lp - np.average(lp, weights=c.den); lp.index = c.pid
    for k in cols:
        y = (c[k] / c.den).values; m = np.average(y, weights=c.den); b = np.average(lp.values * (y - m), weights=c.den) / max(np.average(lp.values ** 2, weights=c.den), 1e-9); o[k] = (m + b * lp).to_dict()
    return o


def level(D, cols, Y, dec, reg, prior=None, only=False, base=None):
    """each player's level per unit of playing time (D.den) going into season Y+1: seasons weighted dec^(years ago), pulled
    toward `prior` (default: the average of his position) as if he had played `reg` more units at that level"""
    h = D[D.season == Y] if only else D[(D.season <= Y) & (D.season > Y - 1 - LAGS)]
    g = h.sort_values("season").groupby("pid").grp.last(); o = {}; pick = lambda m, c: m[c] if isinstance(m, dict) else m
    for c in cols:
        w = pick(dec, c) ** (Y - h.season); n = (h.den * w).groupby(h.pid).sum()
        T = h.groupby("grp")[c].sum() / h.groupby("grp").den.sum()
        mu = g.map(prior[c] if prior and isinstance(prior.get(c), dict) else T) if not (prior and np.isscalar(prior.get(c, "x"))) else pd.Series(float(prior[c]), index=g.index)
        if base and base.get(c): mu = mu.index.to_series().map(base[c]).fillna(mu)
        o[c] = ((h[c] * w).groupby(h.pid).sum() + mu * pick(reg, c)) / (n + pick(reg, c))
    o["n_eff"] = n; o["grp"] = g
    return pd.DataFrame(o)


def prior_values(sp, L, m):
    """({player: his level going into a season}, the level of someone with no past seasons), from level()"""
    v = sum(L[c] * k for c, k in m["w"].items()); return {k: round(float(x), 3) for k, x in v.items() if x == x}, round(float(sum(m["prior"][c] * k for c, k in m["w"].items())), 3)


def save_prior(sp, D, cur):
    """for the team ratings (sports/strength.py): what past seasons alone say about every player in this one"""
    m = MODEL[sp]; v, mu = prior_values(sp, level(D, list(m["w"]), cur - 1, m["dec"], m["reg"], m["prior"]), m); now = set(D[D.season == cur].pid)
    json.dump({"season": cur, "mu": mu, "v": {k: x for k, x in v.items() if k in now or sp != "ncaam"}}, open(os.path.join(OUT, f"prior_{sp}.json"), "w"), ensure_ascii=False, separators=(",", ":"))


def nhl_so_far(t):
    """goals added in one season so far (skaters: chances made and stopped at five-on-five, finishing, passing, the power play), and goals saved above expected (goalies)"""
    t = t.assign(p=t.pid.astype(str)).drop_duplicates("p").set_index("p"); w = MODEL["nhl"]["w"]; s, g = t[t.grp != "G"], t[t.grp == "G"]
    return {"v": {k: round(float(x), 2) for k, x in (sum(s[c] * q for c, q in w.items()) / 60).items()}, "gs": {k: round(float(x), 2) for k, x in (g.gs60 / 60).items()}}


def save_prior_nhl(D, cur):
    """hockey: goals added per 60 minutes for skaters, goals saved per 60 for goalies, from last seasons only (sports/strength.py)"""
    v, g, mu = nhl_priors(D, cur - 1); r = lambda x: {k: round(float(y), 4) for k, y in x.items() if y == y}
    json.dump({"season": cur, "mu": round(mu, 4), "v": r(v), "g": r(g), "now": nhl_so_far(D[D.season == cur])}, open(os.path.join(OUT, "prior_nhl.json"), "w"), separators=(",", ":"))


def nhl_priors(D, Y):
    """levels after season Y: skaters, goalies, and what a skater with little or no past is worth (the average of those with under 400 minutes)"""
    m = MODEL["nhl"]; s = level(D[D.grp != "G"], list(m["w"]), Y, m["dec"], m["reg"]); v = sum(s[c] * k for c, k in m["w"].items())
    return v.to_dict(), level(D[D.grp == "G"], ["gs60"], Y, m["g_dec"], m["g_reg"]).gs60.to_dict(), float(v[s.n_eff < 400].mean())


def ovr(z): return 72 + 26 * math.tanh(z / 3.2)


def rate(D, Y, groups, reg_n):
    """D: every season's rows (pid, grp, den, metrics). groups: {position: {w, dec, reg, prior, min}} -> now/season z-scores"""
    R = []; info = {}
    for g, m in groups.items():
        d = D[D.grp == g].copy(); w = m["w"]; cols = list(w)
        now = level(d, cols, Y, m["dec"], m.get("preg") or m["reg"], m.get("prior"), base=by_price(d, cols, Y) if m.get("preg") else None); one = level(d, cols, Y, 1, m["reg"], m.get("prior"), only=True)
        v = sum(now[c] * k for c, k in w.items()); s = sum(one[c] * k for c, k in w.items())
        cur = d[d.season == Y].set_index("pid"); last = d[d.season == Y - 1].set_index("pid").den
        top = cur.den.nlargest(reg_n[g]).index; mu = np.average(v.reindex(top), weights=cur.den.reindex(top)) if len(top) else v.mean()
        sd = float(v.reindex(top).std()) / m["acc"]
        k = pd.DataFrame({"pid": v.index, "grp": g, "v": v.values, "v0": (v - mu).values, "s0": s.reindex(v.index).sub(mu).values, "sp": sd * m["acc"], "z": ((v - mu) / sd).values, "zs": s.reindex(v.index).sub(mu).div(sd).values, "den": cur.den.reindex(v.index).fillna(0).values, "last": last.reindex(v.index).fillna(0).values})
        R.append(k); info[g] = {"rep": m["acc"]}
    return pd.concat(R, ignore_index=True), info


def worth(D, R, Y, rep, role, acc, pool=True):
    """baseball and hockey: rank by how much a player gives over a season, not only how well he plays while he is out there. His edge per unit of
    playing time over a replacement (`rep`: how far a replacement stands below the regulars) times his playing time: for "right now" half his own
    share of a full season (recent seasons count double the one before) and half the usual share for his role, for "this season" what he has played.
    Checked in research/players_worth.py: closer to next season's value in 7 of 7 seasons in baseball, and to the award voters in both sports.
    `pool`: one scale for everybody (runs); otherwise each position is measured against its own regulars (closer to the Hart Trophy votes)"""
    e = D[(D.season <= Y) & (D.season > Y - 1 - LAGS)]; full = e.groupby(["grp", "season"]).den.max(); sh = e.den / np.array([full[k] for k in zip(e.grp, e.season)]); w = .5 ** (Y - e.season)
    pt = (sh * w).groupby(e.pid).sum() / sum(.5 ** i for i in range(e.season.nunique())); own = R.pid.map(pt).fillna(0); reg = R.den >= .3 * R.groupby("grp").den.transform("max")
    typ = own.where(reg | R["last"].gt(0)).groupby(role).transform("median"); mx = R.groupby("grp").den.transform("max"); now = (R.v0 + rep) * (own + typ) / 2; one = (R.s0 + rep) * R.den / mx
    now = now * mx; one = one * mx; o = R.copy(); g = pd.Series("all", index=R.index) if pool else R.grp
    for c, v in (("z", now), ("zs", one)): t = v[reg].groupby(g[reg]); o[c] = (v - g.map(t.mean())) / g.map(t.std()) * acc
    return o


def rosters(sp):
    """ESPN's rosters as the site last saved them: (name key, team) -> player"""
    try: R = json.load(open(os.path.join(OUT, "rosters.json")))["sports"][sp]
    except Exception: return {}, {}, {}
    A = {}; N = {}
    for p in R["players"]: A[(nk(p["n"]), p["tm"])] = p; N.setdefault(nk(p["n"]), []).append(p)
    return A, N, R["teams"]


def hurt(sp):
    try: F = json.load(open(os.path.join(OUT, f"{sp}_fantasy.json")))["players"]
    except Exception: return {}
    W = {"OUT": "Out", "INJURY_RESERVE": "Injured reserve", "SUSPENSION": "Suspended", "DAY_TO_DAY": "Day to day", "TEN_DAY_DL": "Injured list", "FIFTEEN_DAY_DL": "Injured list", "SIXTY_DAY_DL": "Injured list", "SEVEN_DAY_DL": "Injured list"}
    return {str(p["id"]): W[str(p["inj"]).upper()] for p in F if str(p.get("inj") or "").upper() in W}


def pack(sp, T, info, meta, groups, cols, overall):
    """T: one row per ranked player with pid,n,tm,grp,z,zs,den,ok and the display columns"""
    for a, b in (("zo", "z"), ("zso", "zs")):      # the league-wide list can weigh positions against each other; the position lists use z
        if a not in T: T[a] = T[b]
    T = T[T.ok & T.z.notna()].sort_values("zo", ascending=False, na_position="last").copy()
    T["zs"] = T.zs.where(T.den > 0); T["zso"] = T.zso.where(T.den > 0); P = []
    ov = T.grp.isin(overall) & T.zo.notna(); T["rk"] = np.nan; T.loc[ov, "rk"] = np.arange(1, ov.sum() + 1); T["rp"] = T.groupby("grp").z.rank(ascending=False, method="first")
    T["rks"] = T[ov].zso.where(T[ov].sq).rank(ascending=False, method="first"); T["rps"] = T.zs.where(T.sq).groupby(T.grp).rank(ascending=False, method="first")
    try: tk = json.load(open(os.path.join(OUT, f"{sp}.json")))["teams"]
    except Exception: tk = {}
    ab = {str(v.get("ab") or v.get("s")): k for k, v in tk.items()}; ab.update({k: k for k in tk}); ab.update({"MCI": ab.get("MNC"), "MUN": ab.get("MAN")} if sp == "epl" else {})      # the league and ESPN shorten the Manchester clubs differently
    iz = lambda x: None if x is None or pd.isna(x) else int(x)
    for _, r in T.iterrows():
        st = [None if v is None or (isinstance(v, float) and not math.isfinite(v)) else (v if isinstance(v, str) else round(float(v), d)) for v, d in ((r.get(c[0]), c[3]) for c in cols)]
        p = {"i": str(r.pid), "n": re.sub(r" ESPN ", " ", r.n), "t": r.tm or "", "g": r.grp, "o": round(ovr(r.zo if pd.notna(r.zo) else r.z), 2), "rk": iz(r.rk), "rp": iz(r.rp), "s": None if pd.isna(r.zs) or not r.sq else round(ovr(r.zso if pd.notna(r.zso) else r.zs), 2), "rks": iz(r.rks), "rps": iz(r.rps), "st": st}
        t = r.get("tid"); t = t if isinstance(t, str) and t in tk else ab.get(r.tm)
        if t: p["ti"] = t; p["t"] = tk[t].get("ab") or p["t"]
        for a, b in (("e", "espn"), ("p", "pos"), ("age", "age"), ("out", "out"), ("im", "img")):
            v = r.get(b)
            if v is not None and not (isinstance(v, float) and math.isnan(v)) and v != "": p[a] = int(v) if a == "age" else v
        P.append(p)
    J = {"v": 1, "sport": sp, "at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M+00:00"), "groups": [{"k": k, "n": n, "ov": k in overall, "rep": (info.get(k) or {}).get("rep")} for k, n in groups],
         "cols": [{"k": c[0], "n": c[1], "t": c[2], "d": c[3], **({"g": c[4]} if len(c) > 4 else {})} for c in cols], "test": MODEL.get("tests", {}).get(sp), **meta, "players": P}
    return J


# ------------------------------------------------------------------------------------------------------------ basketball
def bball_table(sp):
    def table(y, now):
        d = S.sdv(f"{sp}_player_impact", f"{sp}_player_impact_{y}", refresh=now); b = S.sdv(f"espn_{sp}_player_boxscores", f"player_box_{y}", refresh=now)
        if d is None or b is None: return None
        d = d[d.season_type.eq("Regular Season") & (num(d, "min") > 0)].copy(); d["k"] = d.player_name.map(nk); d = d.sort_values("min").drop_duplicates("k", keep="last")
        t = pd.DataFrame({"pid": d.k, "nm": d.player_name, "den": d["min"].astype(float), "gp": d.gp})
        for c in ("spm", "bpm", "adj_rapm", "o_adj_rapm", "d_adj_rapm"): t[c] = (d[c].astype(float).fillna(-2 if "rapm" not in c else -1) * t.den)
        b = b[b.season_type == 2].copy(); b["k"] = b.athlete_display_name.map(nk)
        for c in ("points", "rebounds", "assists", "steals", "blocks", "minutes", "field_goals_attempted", "free_throws_attempted"): b[c] = num(b, c)
        b = b[b.minutes > 0].sort_values("game_date"); q = b.groupby("k").agg(pts=("points", "mean"), reb=("rebounds", "mean"), ast=("assists", "mean"), stl=("steals", "mean"), blk=("blocks", "mean"), mpg=("minutes", "mean"),
            P=("points", "sum"), A=("field_goals_attempted", "sum"), F=("free_throws_attempted", "sum"), eid=("athlete_id", "last"), tm=("team_abbreviation", "last"), pos=("athlete_position_abbreviation", "last"))
        q["ts"] = 100 * q.P / (2 * (q.A + .44 * q.F)).replace(0, np.nan)
        return t.merge(q.drop(columns=["P", "A", "F"]), left_on="pid", right_index=True, how="left").assign(grp="ALL")
    return table


def bball(sp, cur):
    M = MODEL[sp]

    D = seasons(sp, cur, bball_table(sp)); D["grp"] = "ALL"; save_prior(sp, D, cur); L = {"nba": 82 * 48, "wnba": 44 * 40}[sp]
    m = {"ALL": {"w": M["w"], "dec": M["dec"], "reg": M["reg"], "prior": M["prior"], "acc": M["acc"]}}
    R, info = rate(D, cur, m, {"ALL": 210 if sp == "nba" else 90})
    c = D[D.season == cur].set_index("pid"); a = D.sort_values("season").drop_duplicates("pid", keep="last").set_index("pid"); T = R.join(a.drop(columns=["grp", "den", "season"]), on="pid")
    A, N, _ = rosters(sp); inj = hurt(sp); lg = c.den.nlargest(300).median()
    T["sx"] = T.pid.isin(c.index)
    for f in ("pts", "reb", "ast", "stl", "blk", "ts", "mpg", "gp"): T.loc[~T.sx, f] = np.nan
    for c_, k in (("bpm", "bpm_"), ("adj_rapm", "rapm_")): T[k] = T.pid.map(c[c_] / c.den)
    def meta(r):
        q = N.get(r.pid) or []; p = next((x for x in q if str(x["id"]) == str(r.eid).split(".")[0]), q[0] if len(q) == 1 else None)
        if p: return p["n"], p["tm"], str(p["id"]), p.get("pos"), p.get("age"), True
        return r.nm, r.tm, str(r.eid).split(".")[0] if pd.notna(r.eid) else None, r.pos, None, not N
    T[["n", "tm", "espn", "pos", "age", "on"]] = pd.DataFrame([meta(r) for r in T.itertuples()], index=T.index)
    T["grp"] = T.pos.astype(str).str[-1:].where(T.pos.astype(str).str[-1:].isin(["G", "F", "C"]), "F"); T["out"] = T.espn.map(inj).where(lambda x: x.ne("Day to day"))
    T["ok"] = T.on & ((T.den >= .35 * lg) | ((T.last >= .3 * L * .5) & T.on & (T.out.notna() | (T.den > 0)))); T["sq"] = T.den >= .35 * lg
    cols = [("gp", "GP", "games", 0), ("mpg", "MIN", "minutes per game", 1), ("pts", "PTS", "points per game", 1), ("reb", "REB", "rebounds per game", 1), ("ast", "AST", "assists per game", 1), ("stl", "STL", "steals per game", 1), ("blk", "BLK", "blocks per game", 1), ("ts", "TS%", "true shooting: scoring efficiency on every kind of shot", 1), ("bpm_", "BPM", "box plus/minus: points per 100 possessions above average, from the box score", 1), ("rapm_", "RAPM", "how much better his team does with him on the floor, adjusted for the nine others, per 100 possessions", 1)]
    return pack(sp, T, {"G": info["ALL"], "F": info["ALL"], "C": info["ALL"]}, {"season": cur, "one_scale": True}, [("G", "Guards"), ("F", "Forwards"), ("C", "Centers")], cols, ["G", "F", "C"])


def ncaam_table(y, now):
    v = S.sdv("mbb_player_value", f"mbb_player_value_{y}", refresh=now); b = S.sdv("espn_mens_college_basketball_player_boxscores", f"player_box_{y}", refresh=now); e = S.sdv("mbb_ratings", f"mbb_ratings_{y}", refresh=now)
    if v is None or b is None or e is None: return None
    b = b.copy(); b["pid"] = pd.to_numeric(b.athlete_id, errors="coerce").fillna(0).astype("int64").astype(str)
    for c in ("points", "rebounds", "assists", "steals", "blocks", "minutes", "field_goals_attempted", "free_throws_attempted"): b[c] = num(b, c)
    b = b[b.minutes > 0].sort_values("game_date"); q = b.groupby("pid").agg(nm=("athlete_display_name", "last"), gp=("game_id", "nunique"), pts=("points", "mean"), reb=("rebounds", "mean"), ast=("assists", "mean"), stl=("steals", "mean"), blk=("blocks", "mean"), mpg=("minutes", "mean"),
        P=("points", "sum"), A=("field_goals_attempted", "sum"), F=("free_throws_attempted", "sum"), tid=("team_id", "last"), tm=("team_abbreviation", "last"), pos=("athlete_position_abbreviation", "last"), den=("minutes", "sum"))
    q["ts"] = 100 * q.P / (2 * (q.A + .44 * q.F)).replace(0, np.nan)
    v = v.assign(pid=pd.to_numeric(v.player_id, errors="coerce").fillna(0).astype("int64").astype(str)).drop_duplicates("pid").set_index("pid"); q = q.join(v[["box_bpm", "box_obpm", "box_dbpm"]], how="inner")
    em = e.assign(t=e.team_id.astype("int64").astype(str)).set_index("t"); em = em["adj_em_blend"].fillna(em.adj_em) if now and "adj_em_blend" in em else em.adj_em
    q["em"] = q.tid.astype("int64").astype(str).map(em).astype(float).fillna(-20) * q.den; q["bpm"] = q.box_bpm.astype(float).clip(-20, 25).fillna(-5) * q.den; q["tid"] = q.tid.astype(str)
    q["g"] = q.pos.astype(str).str[-1:].where(lambda x: x.isin(["G", "F", "C"]), "F"); r = q[q.den > .4 * q.den.nlargest(1500).median()]      # box scores flatter big men, so BPM is measured from the average at each position
    bp = r.groupby("g").bpm.sum() / r.groupby("g").den.sum(); q["bpa"] = q.bpm - q.g.map(bp).astype(float) * q.den; tg = b.groupby("team_id").game_id.nunique(); q["shr"] = q.den / q.tid.map({str(int(k)): v for k, v in tg.items()}).clip(lower=1) * .033 * q.den; q["tid"] = q.tid.map(lambda x: str(int(float(x))))
    return q.drop(columns=["P", "A", "F", "box_obpm", "box_dbpm", "box_bpm"]).reset_index().assign(grp="ALL")


def ncaam(cur):
    M = MODEL["ncaam"]

    D = seasons("ncaam", cur, ncaam_table); save_prior("ncaam", D, cur); m = {"ALL": {"w": M["w"], "dec": M["dec"], "reg": M["reg"], "prior": M["prior"], "acc": M["acc"]}}
    R, info = rate(D, cur, m, {"ALL": 1800}); c = D[D.season == cur].set_index("pid"); T = R.join(c.drop(columns=["grp", "den", "season"]), on="pid", how="inner"); T["bpm_"] = T.bpm / T.den
    T["n"] = T.nm; T["espn"] = T.pid; p = T.pos.astype(str).str[-1:]; T["grp"] = p.where(p.isin(["G", "F", "C"]), "F"); mid = c.den.nlargest(1500).median(); T["ok"] = T.den >= .4 * mid; T["sq"] = T.ok
    T = T.sort_values("z", ascending=False).head(600)
    cols = [("gp", "GP", "games", 0), ("mpg", "MIN", "minutes per game", 1), ("pts", "PTS", "points per game", 1), ("reb", "REB", "rebounds per game", 1), ("ast", "AST", "assists per game", 1), ("stl", "STL", "steals per game", 1), ("blk", "BLK", "blocks per game", 1), ("ts", "TS%", "true shooting: scoring efficiency on every kind of shot", 1), ("bpm_", "BPM", "box plus/minus: points per 100 possessions above average, from the box score", 1)]
    return pack("ncaam", T, {k: info["ALL"] for k in "GFC"}, {"season": cur, "one_scale": True, "cut": 600}, [("G", "Guards"), ("F", "Forwards"), ("C", "Centers")], cols, ["G", "F", "C"])


# ---------------------------------------------------------------------------------------------------------------- hockey
def nhl_table(y, now):
    from . import players_nhl as H
    L = [S.sdv(r, f"{f}_{y}", refresh=now) for r, f in (("nhl_pbp_lite", "play_by_play_lite"), ("nhl_shifts", "shifts"), ("nhl_skater_boxscores", "skater_box"), ("nhl_goalie_boxscores", "goalie_box"))]
    if any(x is None for x in L): return None
    k, g = H.season(*L, MODEL["nhl_xg"])
    k = k.rename(columns={"n": "nm", "t": "den"}); k["grp"] = k.pos.map({"D": "D"}).fillna("F")
    for c in ("xo", "xd"): k[c] = k[c] * k.den
    for c in ("gax", "a1", "ppp"): k[c] = 60 * k[c]
    g = g.rename(columns={"n": "nm", "t": "den"}); g["grp"] = "G"; g["pos"] = "G"; g["gs60"] = 60 * g.gsax
    d = pd.concat([k, g], ignore_index=True); d["pid"] = d.player_id.astype(int); return d.drop(columns="player_id").fillna({c: 0 for c in ("xo", "xd", "gax", "a1", "ppp", "gs60")})


def nhl(cur):
    M = MODEL["nhl"]

    D = seasons("nhl", cur, nhl_table); save_prior_nhl(D, cur); gm = {}
    for g in ("F", "D"): gm[g] = {"w": M["w"], "dec": M["dec"], "reg": M["reg"], "acc": M["acc"][g]}
    gm["G"] = {"w": {"gs60": 1.0}, "dec": M["g_dec"], "reg": M["g_reg"], "acc": M["acc"]["G"]}
    R, info = rate(D, cur, gm, {"F": 288, "D": 160, "G": 32})
    sk = R[R.grp != "G"]; R = pd.concat([worth(D[D.grp != "G"], sk, cur, 2 * sk.sp, sk.grp, np.mean([M["acc"]["F"], M["acc"]["D"]]), pool=False), R[R.grp == "G"]], ignore_index=True)      # skaters by goals over a season, goalies by how they stop shots
    c = D[D.season == cur].copy(); a = D.sort_values("season").drop_duplicates("pid", keep="last").set_index("pid"); T = R.join(a[["nm", "tm", "pos"]], on="pid"); c = c.set_index("pid")
    for f in ("gp", "g", "a", "sa", "ga", "gsax", "sog"): T[f] = T.pid.map(c[f])
    T["p"] = T.g + T.a; T["toi"] = T.den / T.gp
    for f in ("xo", "xd", "gax"): T[f + "_"] = T.pid.map(c[f] / c.den) if f != "gax" else T.pid.map(c.gax / 60)
    T["sv"] = 100 * (1 - T.ga / T.sa); T.loc[T.grp != "G", ["sv", "gsax"]] = np.nan; T.loc[T.grp == "G", ["g", "a", "p", "xo_", "xd_", "gax_"]] = np.nan
    from .advanced import nhl_ids
    look = nhl_ids(); A, N, tms = rosters("nhl"); inj = hurt("nhl"); by = {str(p["id"]): p for q in N.values() for p in q}
    def meta(r):
        e = look(r.nm, r.tm); p = by.get(str(e)) if e else None
        if p is None:
            last = nk(str(r.nm).split(". ", 1)[-1]); q = [x for k, v in N.items() for x in v if k.endswith(last) and k[:1] == nk(r.nm)[:1] and (x["pos"] == "G") == (r.grp == "G") and (x["pos"] == "D") == (r.grp == "D")]
            p = next((x for x in q if x["tm"] == r.tm), q[0] if len(q) == 1 else None)
        return (p["n"], p["tm"], str(p["id"]), p.get("age"), p.get("pos")) if p else (r.nm, r.tm, str(e) if e else None, None, r.pos)
    T[["n", "tm", "espn", "age", "pos"]] = pd.DataFrame([meta(r) for r in T.itertuples()], index=T.index)
    T["out"] = T.espn.map(inj).where(lambda x: x.ne("Day to day")); md = c.gp.max(); q = np.where(T.grp == "G", 14 * md, 6.5 * md)
    T["sq"] = T.den >= q; T["ok"] = T.sq | ((T.last >= np.where(T.grp == "G", 1200, 700)) & T.espn.isin(by) & (T.out.notna() | (T.den > 0)))
    cols = [("gp", "GP", "games", 0), ("g", "G", "goals", 0, "FD"), ("a", "A", "assists", 0, "FD"), ("p", "P", "points", 0, "FD"), ("toi", "TOI", "minutes per game", 1), ("xo_", "ATT", "attack: expected goals his team gains per 60 minutes at five-on-five because he is on the ice", 2, "FD"), ("xd_", "DEF", "defense: expected goals he prevents per 60 minutes at five-on-five", 2, "FD"), ("gax_", "FIN", "finishing: goals scored above what his shots were worth", 1, "FD"),
            ("sv", "SV%", "save percentage", 1, "G"), ("gsax", "GSAx", "goals saved above what an average goalie would allow on the same shots", 1, "G")]
    return pack("nhl", T, info, {"season": cur}, [("F", "Forwards"), ("D", "Defensemen"), ("G", "Goalies")], cols, ["F", "D", "G"])


# -------------------------------------------------------------------------------------------------------------- baseball
WOBA = {"walk": .69, "hit_by_pitch": .72, "single": .88, "double": 1.25, "triple": 1.58, "home_run": 2.03}
NOTPA = {"intent_walk", "sac_bunt", "catcher_interf", "stolen_base_2b", "wild_pitch", "other_out", "runner_double_play", "passed_ball", "game_advisory", "balk"}
POSADJ = {"C": 12.5, "SS": 7.5, "2B": 2.5, "3B": 2.5, "CF": 2.5, "LF": -7.5, "RF": -7.5, "1B": -12.5, "DH": -17.5}   # runs per 600 PA (Tango's fielding scale: harder positions get better fielders)
FPOS = {2: "C", 3: "1B", 4: "2B", 5: "3B", 6: "SS", 7: "LF", 8: "CF", 9: "RF"}


_PK = {}


def mlb_parks(y, now=False):
    """how many runs each ballpark adds, by venue id (1.10 = a tenth more than an average park). One ridge regression on the final scores of the
    four seasons before y (and y itself so far, when it is this season): runs = the two teams that season + the park, the park held back as if it
    also had 60 average games. Checked on 2018-2026: it missed the next season's park effect by .078, calling every park average missed by .100"""
    if (y, now) in _PK: return _PK[y, now]
    Q = []
    for t in range(y - 4, y + (1 if now else 0)):
        g = S.sdv("mlb_schedules", f"mlb_schedule_{t}", refresh=now and t == y)
        if g is None: continue
        g = g[(g.game_type == "R") & g.detailed_state.isin(["Final", "Completed Early"])].drop_duplicates("game_pk"); r = (g.home_score + g.away_score).astype(float)
        if len(g) > 100: Q.append(pd.DataFrame({"h": g.home_team_id.astype(str) + f"_{t}", "a": g.away_team_id.astype(str) + f"_{t}", "v": g.venue_id, "x": r / r.mean() - 1}))
    if not Q: return pd.Series(dtype=float)
    q = pd.concat(Q); n = len(q); t = pd.factorize(pd.concat([q.h, q.a]))[0].reshape(2, n); v, V = pd.factorize(q.v); nt = t.max() + 1; X = np.zeros((n, nt + len(V))); i = np.arange(n); X[i, t[0]] = 1; X[i, t[1]] += 1; X[i, nt + v] = 1
    b = np.linalg.solve(X.T @ X + 60 * np.eye(X.shape[1]), X.T @ q.x.to_numpy(float)); _PK[y, now] = pd.Series(1 + b[nt:], V); return _PK[y, now]


def mlb_table(y, now):
    d = S.sdv("mlb_pbp", f"mlb_pbp_{y}", refresh=now); x = S.sdv("mlb_hitting_models", f"mlb_expected_stats_{y}", refresh=now); xe = S.sdv("mlb_pitching_models", f"mlb_xera_{y}", refresh=now)
    f = S.sdv("mlb_fielding_models", f"mlb_oaa_{y}", refresh=now); fr = S.sdv("mlb_fielding_models", f"mlb_catcher_framing_{y}", refresh=now)
    if any(v is None for v in (d, x, xe, f, fr)): return None
    d = d[d.event_type.notna()].copy(); e = d.event_type; d = d[~(e.isin(NOTPA) | e.str.startswith("pickoff") | e.str.startswith("caught_stealing"))]; e = d.event_type
    g = S.sdv("mlb_schedules", f"mlb_schedule_{y}", refresh=now)
    d["pf"] = d.game_pk.map(g.drop_duplicates("game_pk").set_index("game_pk").venue_id).map(mlb_parks(y, now)).fillna(1.0) ** .5 if g is not None else 1.0      # runs go with the square of what a plate appearance is worth
    d["w"] = e.map(WOBA).fillna(0); d["wp"] = d.w / d.pf; d["k"] = e.str.startswith("strikeout").astype(float); d["bb"] = e.eq("walk").astype(float); d["hr"] = e.eq("home_run").astype(float)
    d["h"] = e.isin(["single", "double", "triple", "home_run"]).astype(float); d["tb"] = e.map({"single": 1, "double": 2, "triple": 3, "home_run": 4}).fillna(0); d["obp"] = (d.h + e.isin(["walk", "hit_by_pitch"])).astype(float)
    d["ab"] = (~e.isin(["walk", "hit_by_pitch", "sac_fly", "sac_fly_double_play"])).astype(float)
    ag = dict(den=("w", "size"), pf=("pf", "mean"), w=("w", "sum"), k=("k", "sum"), bb=("bb", "sum"), hr=("hr", "sum"), h=("h", "sum"), tb=("tb", "sum"), ob=("obp", "sum"), ab=("ab", "sum"), gp=("game_pk", "nunique"))
    b = d.groupby("batter_id").agg(**{**ag, "w": ("wp", "sum")}); b["xw"] = x.set_index("batter").xwoba.astype(float).reindex(b.index) * b.den / b.pf; b["xw"] = b.xw.fillna(b.w); lg = d.wp.mean()          # hitters count for what they did in an average park: it called their next season on the road better in 9 of 9 tests; for pitchers it changed nothing (4 of 9)
    f = f.assign(fielder_id=f.fielder_id.astype(float).astype(int), p=f.position.astype(int).map(FPOS)); fr = fr.assign(catcher_id=fr.catcher_id.astype(float).astype(int)); fr = fr.groupby("catcher_id", as_index=False)[["framing_runs", "takes"]].sum(); o = f.groupby("fielder_id").agg(oaa=("oaa", "sum"), opp=("opportunities", "sum")); mp = f.sort_values("opportunities").drop_duplicates("fielder_id", keep="last").set_index("fielder_id").p
    b["oaa"] = o.oaa.reindex(b.index).fillna(0) * .85; b["frm"] = fr.set_index("catcher_id").framing_runs.reindex(b.index).fillna(0); caught = b.index.isin(fr[fr.takes > 1500].catcher_id)
    b["pos"] = np.where(caught, "C", mp.reindex(b.index).where(o.opp.reindex(b.index).fillna(0) >= .35 * b.den, "DH")); b["pos"] = b.pos.fillna("DH")
    nm = d.assign(nm=d.description.astype(str).str.extract(r"^([A-Z][^,:]*?) (?:strikes|walks|singles|doubles|triples|homers|grounds|flies|lines|pops|hits|hit by|reaches|called|out on|bunt|into)")[0]).groupby("batter_id").nm.agg(lambda s: s.mode().iloc[0] if s.notna().any() else None)
    b["nm"] = nm.reindex(b.index); b["grp"] = "BAT"
    first = d.sort_values(["game_pk", "at_bat_index"]).groupby(["game_pk", "half_inning"]).pitcher_id.first().value_counts()
    p = d.groupby("pitcher_id").agg(**ag); p["xw"] = xe.set_index("pitcher").x_woba.astype(float).reindex(p.index) * p.den; p["xw"] = p.xw.fillna(p.w); p["gs"] = first.reindex(p.index).fillna(0); p["era"] = xe.set_index("pitcher").x_era.reindex(p.index)
    p["pos"] = np.where(p.den / p.gp >= 13, "SP", "RP"); p["grp"] = "PIT"
    b["pid"] = "b" + b.index.astype(int).astype(str); p["pid"] = "p" + p.index.astype(int).astype(str)
    out = pd.concat([b, p], ignore_index=True); pitch = set(p.index[p.den > 60]); out = out[~((out.grp == "BAT") & out.pid.str[1:].astype(int).isin(pitch) & (out.den < 100))]
    out["lg"] = lg * out.den; return out


def mlb_names(ids):
    """MLB player id -> name, from the Chadwick Bureau's register of baseball people (ODC-BY)"""
    f = os.path.join(S.CACHE, "mlb_names.json"); K = json.load(open(f)) if os.path.exists(f) else {}
    if any(str(i) not in K for i in ids) and not S.OFFLINE:
        for h in "0123456789abcdef":
            try: c = pd.read_csv(io.BytesIO(S.get(CHAD.format(h), timeout=120)), low_memory=False, usecols=["key_mlbam", "name_first", "name_last", "name_suffix", "birth_year"])
            except Exception as e: S.STATS["fail"].append(f"register {h}: {e}"); continue
            c = c[c.key_mlbam.notna() & (c.birth_year > 1970)]
            for i, a, b in zip(c.key_mlbam.astype(int), c.name_first, c.name_last): K[str(i)] = f"{a} {b}"
        json.dump(K, open(f, "w"))
    return K


def mlb(cur):
    M = MODEL["mlb"]; D = seasons("mlb", cur, mlb_table); K = mlb_names(D.pid.str[1:].unique()); D["fb"] = (D.oaa.fillna(0) + D.frm.fillna(0)); z0 = lambda c: D[c].fillna(0)
    D["bat"] = sum(z0(c) * k for c, k in M["bat"]["w"].items()); D["pit"] = -sum(z0(c) * k for c, k in M["pit"]["w"].items()); D["spa"] = D.pos.map(POSADJ).fillna(0) * D.den / 600
    B = D[D.grp == "BAT"].copy(); Pp = D[D.grp == "PIT"].copy()
    # hitters: batting runs + fielding runs (steadier with more seasons, so held back more) + how demanding the position is
    B["runs"] = B.bat / 1.2 + .7 * B.fb + B.spa; Pp["runs"] = Pp.pit / 1.2 - np.where(Pp.pos == "RP", .009, 0) * Pp.den      # relievers face hitters once: the same line is easier to post
    X = pd.concat([B, Pp], ignore_index=True)
    R, info = rate(X, cur, {"BAT": {"w": {"runs": 1.0}, "dec": M["bat"]["dec"], "reg": M["bat"]["reg"], "acc": M["bat"]["acc"]}, "PIT": {"w": {"runs": 1.0}, "dec": M["pit"]["dec"], "reg": M["pit"]["reg"], "acc": M["pit"]["acc"]}}, {"BAT": 270, "PIT": 300})
    a = X.sort_values("season").drop_duplicates("pid", keep="last").set_index("pid"); ps = R.pid.map(a.pos); R = worth(X, R, cur, np.where(R.grp == "BAT", 20 / 600, np.where(ps == "RP", 7 / 700, 14 / 700)), ps, .8); T = R.join(a.drop(columns=["grp", "den", "season", "runs"]), on="pid"); cs = set(X[X.season == cur].pid)
    # someone who both hits and pitches is one player in the league-wide list: his two halves add up (as steps above a replacement), and his row is the one worth more
    T["zo"] = T.z; T["zso"] = T.zs; k = T.pid.str[1:]; both = T[k.duplicated(keep=False) & T.den.ge(100)]; lo = {c: T.loc[T.den.between(200, 260), c].median() for c in ("z", "zs")}
    for i, q in both.groupby(k):
        if len(q) == 2:
            a, b = q.z.idxmax(), q.z.idxmin()
            for c, o in (("z", "zo"), ("zs", "zso")): T.loc[a, o] = q[c].max() + max(q[c].min() - lo[c], 0); T.loc[b, o] = np.nan
    T["grp"] = T.pos; T["nm"] = T.pid.str[1:].map(K).fillna(T.nm); T["avg"] = T.h / T.ab; T["obp"] = T.ob / T.den; T["slg"] = T.tb / T.ab; T["ops"] = T.obp + T.slg; den = T.den.replace(0, np.nan)
    T["wo"] = T.w * T.pf / den; T["xwo"] = T.xw * T.pf / den; T["fr"] = T.fb; T["kp"] = 100 * T.k / den; T["bp"] = 100 * T.bb / den; isb = T.pid.str[0] == "b"
    for f in ("hr", "avg", "ops", "xwo", "fr"): T.loc[~isb, f] = np.nan
    T["xwa"] = (T.xw / den).where(~isb); T["xer"] = T.era.where(~isb); T["bf"] = T.den.where(~isb); T["pa"] = T.den.where(isb); T.loc[~T.pid.isin(cs), ["gp", "hr", "avg", "ops", "kp", "bp", "fr"]] = np.nan
    A, N, _ = rosters("mlb"); inj = hurt("mlb"); PIT = ("SP", "RP", "P", "CL")
    def meta(r):
        q = N.get(nk(r.nm)) or []; b = r.pid[0] == "b"; q2 = [x for x in q if (x.get("pos") not in PIT) == b] or q; p = q2[0] if len(q2) == 1 else None
        return (p["n"], p["tm"], str(p["id"]), p.get("age"), True) if p else (r.nm, "", None, None, False)
    T[["n", "tm", "espn", "age", "on"]] = pd.DataFrame([meta(r) for r in T.itertuples()], index=T.index)
    T["out"] = T.espn.map(inj).where(lambda x: x.ne("Day to day")); T["sq"] = T.den >= np.where(isb, 200, np.where(T.pos == "RP", 130, 200)); T["ok"] = T.n.notna() & (T.on | T.sq) & (T.sq | ((T.last >= np.where(isb, 300, 200)) & (T.on)))
    T["pos"] = None; nf = {k: info["BAT"] for k in FPOS.values()}; nf["DH"] = info["BAT"]; nf["SP"] = nf["RP"] = info["PIT"]
    cols = [("gp", "G", "games", 0), ("pa", "PA", "plate appearances", 0, "BAT"), ("avg", "AVG", "batting average", 3, "BAT"), ("hr", "HR", "home runs", 0, "BAT"), ("ops", "OPS", "on-base plus slugging", 3, "BAT"), ("xwo", "xwOBA", "expected weighted on-base average: what his contact, walks and strikeouts were worth", 3, "BAT"), ("fr", "FLD", "fielding runs saved: outs above average and, for catchers, pitch framing", 1, "BAT"),
            ("bf", "BF", "batters faced", 0, "PIT"), ("kp", "K%", "share of plate appearances ending in a strikeout", 1), ("bp", "BB%", "share of plate appearances ending in a walk", 1), ("xwa", "xwOBA", "expected weighted on-base average allowed", 3, "PIT"), ("xer", "xERA", "expected ERA, from the quality of the contact he allowed", 2, "PIT")]
    gr = [("SP", "Starting pitchers"), ("RP", "Relief pitchers"), ("C", "Catchers"), ("1B", "First base"), ("2B", "Second base"), ("3B", "Third base"), ("SS", "Shortstop"), ("LF", "Left field"), ("CF", "Center field"), ("RF", "Right field"), ("DH", "Designated hitter")]
    return pack("mlb", T, nf, {"season": cur, "sides": {"BAT": list(POSADJ), "PIT": ["SP", "RP"]}}, gr, cols, [g for g, _ in gr])


# -------------------------------------------------------------------------------------------------------------- football
GR = {"QB": "QB", "RB": "RB", "HB": "RB", "WR": "WR", "TE": "TE", "CB": "CB", "S": "S", "SAF": "S", "FS": "S", "SS": "S", "LB": "LB", "ILB": "LB", "MLB": "LB", "OLB": "LB", "DE": "EDGE", "EDGE": "EDGE", "DT": "IDL", "NT": "IDL", "DL": "IDL", "DB": "CB", "K": "K", "PK": "K"}
NG = {"EDGE": "EDGE", "INTERIOR_LINE": "IDL", "MLB": "LB", "OLB": "EDGE", "CB": "CB", "SLOT_CB": "CB", "SAFETY": "S", "HIGH_SAFETY": "S"}
DEFP = {"CB", "S", "SAF", "FS", "SS", "DB", "LB", "ILB", "MLB", "OLB", "DE", "DT", "NT", "DL"}
FGB = ("0_19", "20_29", "30_39", "40_49", "50_59", "60_")


def nfl_people(now=True):
    P = grab(NFLV + "players/players.parquet", "nflv_players.parquet", fresh=now); P = P[P.gsis_id.notna()].drop_duplicates("gsis_id").set_index("gsis_id")
    g = P.position.map(GR); d = P.position.isin(DEFP); n = P.ngs_position.map(NG)
    n = n.mask(P.position.isin(["CB", "S", "SAF", "FS", "SS", "DB"]) & n.isin(["EDGE", "IDL", "LB"]), g.replace("CB", "S"))      # a safety who often lines up near the line (Derwin James) is still a safety
    g[d] = n[d].fillna(g[d]); return P.assign(grp=g)


def nfl_table(P):
    pf = P.reset_index().dropna(subset=["pfr_id"]).drop_duplicates("pfr_id").set_index("pfr_id").gsis_id

    def table(y, now):
        w = grab(f"{NFLV}stats_player/stats_player_week_{y}.parquet", f"nflv_spw_{y}.parquet", now); s = grab(f"{NFLV}snap_counts/snap_counts_{y}.parquet", f"nflv_snaps_{y}.parquet", now)
        if w is None or s is None: return None
        w = w[w.season_type == "REG"].copy(); w["cp"] = w.passing_cpoe * w.attempts; w = w.sort_values("week")
        C = ["completions", "attempts", "passing_yards", "passing_tds", "passing_interceptions", "sacks_suffered", "passing_epa", "carries", "rushing_yards", "rushing_tds", "rushing_epa", "receptions", "targets", "receiving_yards", "receiving_tds", "receiving_epa", "receiving_first_downs",
             "def_tackles_solo", "def_tackle_assists", "def_tackles_for_loss", "def_fumbles_forced", "def_sacks", "def_qb_hits", "def_interceptions", "def_pass_defended", "cp", "fg_att", "fg_made"] + [f"fg_{a}_{b}" for a in ("made", "missed") for b in FGB]
        a = w.groupby("player_id")[C].sum(); a["tm"] = w.groupby("player_id").team.last(); a["gp"] = w.groupby("player_id").size()
        s = s[s.game_type == "REG"].copy(); s["pid"] = s.pfr_player_id.map(pf); a = a.join(s.groupby("pid").agg(os=("offense_snaps", "sum"), ds=("defense_snaps", "sum"), op=("offense_pct", "sum"), dp=("defense_pct", "sum"), tm2=("team", "last"), g2=("offense_snaps", "size")), how="outer")
        for k, cs in {"def": ["def_targets", "def_yards_allowed", "def_receiving_td_allowed", "def_times_hurried", "def_pressures", "def_missed_tackles"], "rush": ["rushing_yards_after_contact", "rushing_broken_tackles"], "rec": ["receiving_broken_tackles"]}.items():
            q = grab(f"{NFLV}pfr_advstats/advstats_week_{k}_{y}.parquet", f"nflv_pfr_{k}_{y}.parquet", now)
            if q is None:
                for c in cs: a[c] = 0.0
                continue
            q = q[q.game_type == "REG"]; a = a.join(q.assign(pid=q.pfr_player_id.map(pf)).groupby("pid")[cs].sum())
        # quarterbacks' decisions, charted by hand by FTN since 2022: throws a defender should have caught, and sacks that were his own fault
        q = grab(f"{NFLV}ftn_charting/ftn_charting_{y}.parquet", f"nflv_ftn_{y}.parquet", now) if y >= 2022 else None; b = grab(f"{NFLV}pbp/play_by_play_{y}.parquet", f"nflv_pbp_{y}.parquet", now, cols=["game_id", "play_id", "season_type", "passer_player_id", "pass_attempt", "sack"]) if q is not None else None
        for c in ("thr", "iw", "fs"): a[c] = 0.0
        if b is not None:
            b = b[(b.season_type == "REG") & (b.pass_attempt == 1) & b.passer_player_id.notna()].merge(q.rename(columns={"nflverse_game_id": "game_id", "nflverse_play_id": "play_id"})[["game_id", "play_id", "is_interception_worthy", "is_qb_fault_sack"]], on=["game_id", "play_id"]); k = b.passer_player_id; sk = b.sack == 1
            for c, v in (("thr", (~sk).astype(float)), ("iw", -(b.is_interception_worthy.astype(float) * ~sk)), ("fs", -(b.is_qb_fault_sack.astype(float) * sk))): a[c] = v.groupby(k).sum().reindex(a.index).fillna(0.0)
        # how good each team's offense and defense were: expected points per game, in spreads of the league
        e = w.passing_epa.fillna(0) + w.rushing_epa.fillna(0); gt = w.groupby("team").week.nunique(); sc = lambda s: (s - s.mean()) / s.std()
        to = sc(e.groupby(w.team).sum() / gt); td = sc(-e.groupby(w.opponent_team).sum() / gt); a["t_off"] = a.tm.fillna(a.tm2).map(to); a["t_def"] = a.tm.fillna(a.tm2).map(td)
        a["tm"] = a.tm.fillna(a.tm2); a["gp"] = a.gp.fillna(a.g2); a = a.drop(columns=["tm2", "g2"]); nc = a.select_dtypes("number").columns; a[nc] = a[nc].fillna(0).astype(float)
        a["grp"] = P.grp.reindex(a.index); a = a[a.grp.notna()]
        a["v_qb"] = a.passing_epa + a.rushing_epa; a["v_off"] = a.rushing_epa + a.receiving_epa; a["brk"] = a.rushing_broken_tackles + a.receiving_broken_tackles
        a["v_rb"] = .5 * a.v_off + .1 * (a.rushing_yards_after_contact - 2.9 * a.carries) + .25 * a.brk + .03 * a.receiving_yards      # half results, half what the runner did himself after contact and as a receiver
        a["cov"] = .586 * a.def_targets - .099 * a.def_yards_allowed - 1.3 * a.def_receiving_td_allowed      # EPA saved in coverage: an incompletion is worth .586, a yard .099 (nflverse play-by-play, 2023-25)
        a["tfl"] = (a.def_tackles_for_loss - a.def_sacks).clip(lower=0); a["hit"] = (a.def_qb_hits - a.def_sacks).clip(lower=0); a["pd"] = (a.def_pass_defended - a.def_interceptions).clip(lower=0)
        a["v_def"] = 1.46 * a.def_sacks + .35 * a.hit + .09 * a.def_times_hurried + .85 * a.tfl + 2.2 * a.def_fumbles_forced + 3.1 * a.def_interceptions + .3 * a.pd - .45 * a.def_missed_tackles + a["cov"]
        lg = {b: a[f"fg_made_{b}"].sum() / max(1, a[f"fg_made_{b}"].sum() + a[f"fg_missed_{b}"].sum()) for b in FGB}; a["fgoe"] = 3 * sum(a[f"fg_made_{b}"] - lg[b] * (a[f"fg_made_{b}"] + a[f"fg_missed_{b}"]) for b in FGB)
        a["den"] = np.select([a.grp == "QB", a.grp == "K", a.grp.isin(["RB", "WR", "TE"])], [a.attempts + a.sacks_suffered + a.carries, a.fg_att, a.os], a.ds)
        a["shr"] = np.where(a.grp.isin(["RB", "WR", "TE"]), a.op, a.dp) / a.gp.clip(lower=1) * a.den
        a = a[a.den > 0].drop(columns=[c for c in a if c.startswith("fg_m")]); a["pid"] = a.index; return a.reset_index(drop=True)
    return table


NFL_REG = {"QB": 32, "RB": 40, "WR": 80, "TE": 36, "EDGE": 80, "IDL": 80, "LB": 70, "CB": 80, "S": 68, "K": 32}
NFL_STATS = {"QB": ["passing_epa", "rushing_epa", "cp"], "RB": ["v_off", "rushing_yards", "receiving_yards", "brk", "rushing_yards_after_contact"],
             **{g: ["v_off", "receiving_yards", "receiving_first_downs", "brk", "receiving_tds"] for g in ("WR", "TE")},
             **{g: ["def_sacks", "def_pressures", "hit", "tfl", "def_interceptions", "pd", "def_fumbles_forced", "cov", "def_tackles_solo", "nmiss"] for g in ("EDGE", "IDL", "LB", "CB", "S")}}
nfl_columns = lambda g: ["v"] + ["g_" + c for c in NFL_STATS[g]] + ["shd", "u"]
nfl_hidden = lambda g: ["ip", "ir"] + (["iw", "fs"] if g == "QB" else [])      # hidden impact on the passing and the running game; a quarterback's decisions (used at the positions where the check on pay got better with them: "hid")
POS_WEIGHT = .5      # how much the price of a position counts next to how far a player stands above others at it (0: not at all, 1: in full)


def nfl_features(D, g, y, m, only=False):
    """what the ranking looks at for one position after season y (`only`: that season alone): v = his play per snap (the old rating), his stats per
    game, shd = his share of the unit's snaps when he plays, u = how good the unit was with him on the field, in spreads of the league's teams"""
    d = D[(D.grp == g) & (D.season <= y)].copy(); L = level(d, list(m["w"]), y, 1 if only else m["dec"], m["reg"], only=only); v = sum(L[c] * k for c, k in m["w"].items())
    off = g in ("QB", "RB", "WR", "TE"); d["nmiss"] = -d.def_missed_tackles; d["shd"] = d.op if off else d.dp; d["und"] = (d.t_off if off else d.t_def).fillna(0) * d.shd; d["den"] = d.gp
    for c in NFL_STATS[g]: d["g_" + c] = d[c]
    r = pd.DataFrame({"v": v}).join(level(d, ["shd", "und"], y, .5, 2., {"shd": .25, "und": 0.}, only=only)[["shd", "und"]]).join(level(d, ["g_" + c for c in NFL_STATS[g]], y, .6, 3., only=only).drop(columns=["n_eff", "grp"]))
    r["u"] = r.und / r.shd.clip(lower=.05)
    if g == "QB" and "thr" in d:
        d["den"] = d.thr; r = r.join(level(d[d.season >= 2022], ["iw", "fs"], y, .6, 200., only=only)[["iw", "fs"]]) if ((d.thr > 0) & (d.season == y if only else d.season > y - 1 - LAGS)).any() else r.assign(iw=0., fs=0.)
        for c in ("iw", "fs"): r[c] = r[c].fillna(r[c].mean())
    return r


def nfl_base(D, y):
    """{player: how far his own numbers put him above the regulars at his position after season y, in spreads}, before anything hidden (sports/impact.py takes it out first)"""
    o = {}
    for g, p in MODEL["nfl_pay"].items():
        d = D[(D.grp == g) & (D.season == y)].set_index("pid").den
        if not len(d): continue
        r = nfl_features(D, g, y, MODEL["nfl"][g]); s = ((r[nfl_columns(g)] - p["mu"]) / p["sd"]) @ np.array(p["b"]); t = s.reindex(d.nlargest(NFL_REG[g]).index); o.update(((s - t.mean()) / t.std()).clip(-3.5, 4).to_dict())
    return o


def nfl_impact(D, P, cur, past=2, now=True):
    """hidden impact after this season's games so far, or None when a file is missing: (players, what a rating is worth on the field, the ratings used)"""
    pf = P.reset_index().dropna(subset=["pfr_id"]).drop_duplicates("pfr_id").set_index("pfr_id").gsis_id; z = nfl_base(D, cur)
    def get(u, n, f): return grab(u, n, f, cols=IP.PC if "/pbp/" in u else None)
    try: r = IP.fit(cur, z, IP.positions(P), pf, get, past=past, now=now)
    except Exception as e: S.STATS["fail"].append(f"hidden impact: {e}"); r = None
    return (*r, z) if r else None


def nfl_rate(D, cur, imp=None):
    """z: how far a player stands above the regulars at his position (spreads, pulled in where the check against contracts says the data sees less);
    zo adds what the position is worth, for the league-wide list. Mixes: research/players_nfl_pay.py"""
    N = MODEL["nfl_pay2"] if imp and imp[0] is not None else MODEL["nfl_pay"]; K = MODEL["nfl"]; R, info = rate(D[D.grp == "K"], cur, {"K": K["K"]}, NFL_REG); R["zo"] = R.z; R["zso"] = R.zs; R = [R]
    for g, p in N.items():
        d = D[D.grp == g]; one = d[d.season == cur].set_index("pid").den; last = d[d.season == cur - 1].set_index("pid").den; F = nfl_columns(g) + (nfl_hidden(g) if p.get("hid") else []); z = {}
        for only in (False, True):
            r = nfl_features(D, g, cur, K[g], only); q = imp and (imp[1] if only and imp[1] is not None else imp[0])
            if q is not None: r["ip"], r["ir"] = (q[c].reindex(r.index).fillna(0.) for c in ("ip", "ir"))
            s = ((r[F] - p["mu"]) / p["sd"]) @ np.array(p["b"]); t = s.reindex(one.nlargest(NFL_REG[g]).index); z[only] = (s - t.mean()) / t.std() * p["r"]
        k = pd.DataFrame({"pid": z[False].index, "grp": g, "z": z[False].values, "zs": z[True].reindex(z[False].index).values, "den": one.reindex(z[False].index).fillna(0).values, "last": last.reindex(z[False].index).fillna(0).values})
        k["zo"] = k.z + POS_WEIGHT * p["lev"]; k["zso"] = k.zs + POS_WEIGHT * p["lev"]; R.append(k); info[g] = {"rep": p["r"]}
    return pd.concat(R, ignore_index=True), info


def save_lineup(cur, P, H):
    """for the team ratings (sports/strength.py), the MVP race and the stories: every player's rating and hidden impact (hundredths of a point a play), and what a rating
    is worth on the field by position. Kept from the last run when the files can't be read"""
    if not H: return
    try: on = IP.on_off(cur - 1, IP.positions(P), lambda u, n, f: grab(u, n, f, cols=IP.PC if "/pbp/" in u else None))
    except Exception as e: S.STATS["fail"].append(f"on and off the field: {e}"); on = {}
    q, co, z = H; r = lambda x, k: None if x is None or x != x else round(float(x), k)
    json.dump({"season": cur, "at": datetime.date.today().isoformat(), "co": {f: {g: round(v, 5) for g, v in c.items()} for f, c in co.items()},
               "p": {i: [P.display_name.get(i), a.pos, r(z.get(i), 2), r(100 * a.ip, 2), r(100 * a.ir, 2), int(a.np + a.nr)] for i, a in q.iterrows()}, "on": {i: v for i, v in on.items() if i in q.index}, "on_season": cur - 1}, open(os.path.join(OUT, "lineup_nfl.json"), "w"), ensure_ascii=False, separators=(",", ":"))


def nfl(cur):
    P = nfl_people(); D = seasons("nfl", cur, nfl_table(P)); D["grp"] = D.pid.map(P.grp).fillna(D.grp); H = nfl_impact(D, P, cur); H1 = nfl_impact(D, P, cur, past=0) if H else None; R, info = nfl_rate(D, cur, (H[0], H1 and H1[0]) if H else None); save_lineup(cur, P, H)
    c = D[D.season == cur].set_index("pid"); a = D.sort_values("season").drop_duplicates("pid", keep="last").set_index("pid"); T = R.join(a[["tm"]], on="pid"); T["n"] = T.pid.map(P.display_name); T["espn"] = T.pid.map(P.espn_id).map(lambda x: None if pd.isna(x) else str(int(float(x))))
    T["tm"] = T.pid.map(P.latest_team).fillna(T.tm); bd = pd.to_datetime(T.pid.map(P.birth_date), errors="coerce"); T["age"] = ((pd.Timestamp.now() - bd).dt.days / 365.25).map(lambda x: None if pd.isna(x) else int(x))
    inj = {}
    try:
        q = grab(f"{NFLV}injuries/injuries_{cur}.parquet", f"nflv_inj_{cur}.parquet"); q = q[q.week == q.week.max()]; inj = {i: "Out" for i, s in zip(q.gsis_id, q.report_status) if s == "Out"}
        inj.update({i: "Injured reserve" for i, s in P.status.items() if s in ("RES", "PUP", "NFI")})
    except Exception as e: print("  nfl injuries:", e)
    T["out"] = T.pid.map(inj); wk = int(c.gp.max()); act = T.pid.map(P.last_season).fillna(0) >= cur
    g_ = lambda f: T.pid.map(c[f]) if f in c else np.nan
    T["gp"] = g_("gp"); isq, isr, isw, isd = T.grp == "QB", T.grp == "RB", T.grp.isin(["WR", "TE"]), T.grp.isin(["EDGE", "IDL", "LB", "CB", "S"])
    T["epa"] = np.where(isq, g_("v_qb") / T.den.replace(0, np.nan), np.nan); T["yds"] = np.select([isq, isr, isw], [g_("passing_yards"), g_("rushing_yards"), g_("receiving_yards")], np.nan); T["tds"] = np.select([isq, isr | isw], [g_("passing_tds"), g_("rushing_tds") + g_("receiving_tds")], np.nan)
    T["int"] = np.where(isq, g_("passing_interceptions"), np.nan); T["cpoe"] = np.where(isq, g_("cp") / g_("attempts").replace(0, np.nan), np.nan); T["ypc"] = np.where(isr, g_("rushing_yards") / g_("carries").replace(0, np.nan), np.nan); T["recy"] = np.where(isr, g_("receiving_yards"), np.nan)
    T["rec"] = np.where(isw, g_("receptions"), np.nan); T["yps"] = np.where(isw, g_("receiving_yards") / g_("os").replace(0, np.nan), np.nan)
    for a_, b_ in (("tk", None), ("sk", "def_sacks"), ("prs", "def_pressures"), ("tf", "def_tackles_for_loss"), ("ints", "def_interceptions"), ("pdf", "def_pass_defended"), ("mt", "def_missed_tackles")): T[a_] = np.where(isd, g_(b_) if b_ else g_("def_tackles_solo") + g_("def_tackle_assists"), np.nan)
    T["fg"] = np.where(T.grp == "K", g_("fg_made"), np.nan); T["fga"] = np.where(T.grp == "K", g_("fg_att"), np.nan); T["foe"] = np.where(T.grp == "K", g_("fgoe"), np.nan)
    T["hid"] = T.pid.map(IP.total(H[0]) * 100) if H else np.nan; T.loc[T.grp == "K", "hid"] = np.nan
    need = T.grp.map({"QB": 13, "K": .8}).fillna(14) * wk; T["sq"] = T.den >= need; T["ok"] = act & (T.sq | ((T.last >= T.grp.map({"QB": 200, "K": 15}).fillna(350)) & (T.out.notna() | (T.den > 0)))); D_ = "EDGE,IDL,LB,CB,S"
    cols = [("gp", "G", "games", 0), ("yds", "YDS", "yards (passing, rushing or receiving)", 0, "QB,RB,WR,TE"), ("tds", "TD", "touchdowns", 0, "QB,RB,WR,TE"), ("int", "INT", "interceptions thrown", 0, "QB"), ("epa", "EPA/PL", "expected points added per play, passing and running", 2, "QB"), ("cpoe", "CPOE", "completion percentage over what his throws should have had", 1, "QB"), ("ypc", "Y/C", "yards per carry", 1, "RB"), ("recy", "REC YDS", "receiving yards", 0, "RB"),
            ("rec", "REC", "catches", 0, "WR,TE"), ("yps", "Y/SNAP", "receiving yards per snap", 2, "WR,TE"), ("tk", "TKL", "tackles", 0, D_), ("sk", "SACK", "sacks", 1, D_), ("prs", "PRES", "quarterback pressures", 0, D_), ("tf", "TFL", "tackles for loss", 0, D_), ("ints", "INT", "interceptions", 0, D_), ("pdf", "PD", "passes defended", 0, D_), ("mt", "MISS", "missed tackles", 0, D_), ("fg", "FGM", "field goals made", 0, "K"), ("fga", "FGA", "field goals tried", 0, "K"), ("foe", "PTS+", "field-goal points above an average kicker from the same distances", 1, "K"),
            *([("hid", "IMPACT", "hidden impact: points his team gains per 100 plays with him on the field that his own numbers, his teammates' and the opponents' don't explain (double teams he draws, blocks, decoys, runners he holds). Small samples are held near zero, and most players are close to it", 1, "QB,RB,WR,TE," + D_)] if H else [])]
    gr = [("QB", "Quarterbacks"), ("RB", "Running backs"), ("WR", "Wide receivers"), ("TE", "Tight ends"), ("EDGE", "Edge rushers"), ("IDL", "Interior linemen"), ("LB", "Linebackers"), ("CB", "Cornerbacks"), ("S", "Safeties"), ("K", "Kickers")]
    return pack("nfl", T, info, {"season": cur}, gr, cols, [g for g, _ in gr if g != "K"])


def cfb_table(y, now):
    ps, ru, rc, box, ro = (S.sdv(a, f"{b}_{y}", refresh=now) for a, b in (("espn_cfb_adv_passing", "adv_passing"), ("espn_cfb_adv_rushing", "adv_rushing"), ("espn_cfb_adv_receiving", "adv_receiving"), ("espn_cfb_player_box", "player_box"), ("espn_cfb_rosters", "roster")))
    if ro is None: ro = grab(f"https://raw.githubusercontent.com/sportsdataverse/cfbfastR-data/main/rosters/parquet/cfb_rosters_{y}.parquet", f"cfr_rosters_{y}.parquet", now)
    rt = S.sdv("cfb_ratings", f"cfb_ratings_{y}", refresh=now)
    if any(v is None for v in (ps, ru, rc, box, ro, rt)): return None
    rt = rt.assign(t=rt.team_id.astype(int)).drop_duplicates("t").set_index("t"); dq = rt.adj_def_epa.astype(float); oq = rt.adj_off_epa.astype(float); fbs = set(rt.index); dq = dq - dq.mean(); oq = oq - oq.mean()
    op = {}
    for g, t in ps.groupby("game_id").pos_team_id.unique().items():
        t = [int(x) for x in t]
        if len(t) == 2: op[(g, t[0])] = t[1]; op[(g, t[1])] = t[0]
    box = box[box.athlete_id.notna()].copy(); box["pid"] = box.athlete_id.astype("int64"); box["k"] = box.athlete_name.map(nk); idx = box.drop_duplicates(["k", "team_id"]).set_index(["k", "team_id"]).pid.to_dict()
    def add(d, c, plays, vals):
        d = d[d.pos_team_id.isin(fbs)].copy(); d["t"] = d.pos_team_id.astype(int); d["pid"] = [idx.get((nk(n), t)) for n, t in zip(d[c], d.t)]; d = d[d.pid.notna()]; d["pl"] = d[plays].sum(axis=1).astype(float)
        d["od"] = [dq.get(op.get((g, t)), dq.max() + .05) for g, t in zip(d.game_id, d.t)]; d["ea"] = d.EPA.astype(float).fillna(0) - d.od * d.pl; o = d.groupby("pid")[["pl", "ea", *vals]].sum(); o["g"] = d.groupby("pid").game_id.nunique(); o["t"] = d.groupby("pid").t.last(); return o
    A = add(ps, "passer_player_name", ["Att", "Sck"], ["Yds", "Pass_TD", "Int", "Comp", "Att"]).add_prefix("p_"); Bb = add(ru, "rusher_player_name", ["Car"], ["Yds", "Rush_TD"]).add_prefix("r_"); C = add(rc, "receiver_player_name", ["Tar"], ["Yds", "Rec_TD", "Rec"]).add_prefix("c_")
    a = A.join(Bb, how="outer").join(C, how="outer"); box["team_id"] = box.team_id.astype(int); bx = box[box.team_id.isin(fbs)]
    for c in ("totalTackles", "sacks", "tacklesForLoss", "passesDefended", "hurries", "interceptions"): bx = bx.assign(**{c: num(bx, c)})
    df = bx[bx.category == "defensive"].copy(); df["oo"] = [oq.get(op.get((g, t)), oq.min()) for g, t in zip(df.game_id, df.team_id)]; iq = bx[bx.category == "interceptions"].groupby("pid").interceptions.sum()
    q = df.groupby("pid").agg(tkl=("totalTackles", "sum"), sk=("sacks", "sum"), tf=("tacklesForLoss", "sum"), pd=("passesDefended", "sum"), hu=("hurries", "sum"), dg=("game_id", "nunique"), oo=("oo", "sum"), t2=("team_id", "last")); a = a.join(q, how="outer"); a["di"] = iq.reindex(a.index)
    ro = ro.assign(pid=pd.to_numeric(ro.athlete_id, errors="coerce")).dropna(subset=["pid"]).drop_duplicates("pid").set_index("pid"); ps_ = ro.position.reindex(a.index); a["t"] = a.p_t.fillna(a.r_t).fillna(a.c_t).fillna(a.t2)
    nc = a.select_dtypes("number").columns; a[nc] = a[nc].fillna(0).astype(float); g = ps_.map({"QB": "QB", "RB": "RB", "FB": "RB", "WR": "WR", "TE": "TE", "DL": "DL", "DE": "DL", "DT": "DL", "NT": "DL", "EDGE": "DL", "LB": "LB", "DB": "DB", "CB": "DB", "S": "DB"})
    g = g.where(~((a.p_pl > 60) & (a.p_pl > a.r_pl)), "QB"); a["grp"] = g; a = a[a.grp.notna()].copy(); a["yr"] = ro.year.reindex(a.index)
    a["yds"] = np.select([a.grp == "QB", a.grp == "RB"], [a.p_Yds, a.r_Yds], a.c_Yds); a["td"] = np.select([a.grp == "QB"], [a.p_Pass_TD], a.r_Rush_TD + a.c_Rec_TD); a["gp"] = a[["p_g", "r_g", "c_g", "dg"]].max(axis=1)
    a["ea"] = a.p_ea + a.r_ea + np.where(a.grp == "QB", 0, a.c_ea); a["ry"] = a.r_Yds + a.c_Yds; a["cy"] = a.c_Yds
    a["dv"] = 1.5 * a.sk + .9 * (a.tf - a.sk).clip(lower=0) + .12 * a.hu + .8 * a.pd + 3.0 * a.di + .06 * a.tkl + .5 * a.oo + a.grp.map({"DL": .24, "LB": .6, "DB": .42}).fillna(0) * a.t.astype(int).map(rt.adj_net.astype(float)).fillna(rt.adj_net.min()) * a.gp      # points a defender's plays saved, plus the offenses he faced and his team's level (players who transferred to stronger teams put up fewer: research/players_cfb_moves.py)
    a["ea"] += a.grp.eq("WR") * 1.76 * a.t.astype(int).map(rt.adj_net.astype(float)).fillna(0) * a.gp
    a["den"] = np.where(a.grp == "QB", a.p_pl + a.r_pl, a.gp); a = a[a.den > 0]; a["tid"] = a.t.astype(int).astype(str); nm = box.drop_duplicates("pid", keep="last").set_index("pid").athlete_name; a["nm"] = (ro.first_name.astype(str) + " " + ro.last_name.astype(str)).reindex(a.index).fillna(nm.reindex(a.index)); a["pid"] = a.index.astype("int64")
    return a[["pid", "nm", "tid", "grp", "den", "gp", "yr", "ea", "ry", "cy", "dv", "yds", "td", "p_Int", "p_Comp", "p_Att", "c_Rec", "tkl", "sk", "tf", "pd", "di"]].reset_index(drop=True)


def ncaaf(cur):
    M = MODEL["ncaaf"]; D = seasons("ncaaf", cur, cfb_table); m = {g: {"w": v["w"], "dec": v["dec"], "reg": v["reg"], "acc": v["acc"]} for g, v in M.items()}
    R, info = rate(D, cur, m, {"QB": 130, "RB": 180, "WR": 330, "TE": 110, "DL": 450, "LB": 330, "DB": 480}); c = D[D.season == cur].set_index("pid"); T = R.join(c.drop(columns=["grp", "den", "season"]), on="pid", how="inner")
    try: TM = json.load(open(os.path.join(OUT, "ncaaf.json")))["teams"]
    except Exception: TM = {}
    # the numbers of a player at a strong program are harder to come by (deeper roster, better opponents): checked against seven NFL drafts, half a spread of team
    # strength found the drafted players better at every position but quarterback, where it made no difference (research/players_college_draft.py)
    rt = S.sdv("cfb_ratings", f"cfb_ratings_{cur}", refresh=True)
    if rt is not None:
        rt = rt.assign(t=rt.team_id.astype(int).astype(str)).drop_duplicates("t").set_index("t").adj_net.astype(float); up = np.where(T.grp == "QB", 0, .5) * ((T.tid.map(rt) - rt.mean()) / rt.std()).fillna(-1); T["z"] += up; T["zs"] += up
    k = T.grp.map({g: v[0] for g, v in MODEL["cfb_pos"].items()}); up = T.grp.map({g: v[1] for g, v in MODEL["cfb_pos"].items()}); T["zo"] = T.z * k + up; T["zso"] = T.zs * k + up      # a score counts as much as it says about the draft at his position, and positions are weighed so that the best 32 have the mix of positions of the first round of the NFL draft
    T["n"] = T.nm; T["espn"] = T.pid; T["tm"] = T.tid.map(lambda t: (TM.get(t) or {}).get("ab") or (TM.get(t) or {}).get("s") or ""); T = T[T.tid.isin(TM)] if TM else T
    q, d = T.grp == "QB", T.grp.isin(["DL", "LB", "DB"]); T["epa"] = np.where(q, T.ea / T.den, np.nan); T["cmp"] = np.where(q, 100 * T.p_Comp / T.p_Att.replace(0, np.nan), np.nan); T["int"] = np.where(q, T.p_Int, np.nan); T["rec"] = np.where(T.grp.isin(["WR", "TE", "RB"]), T.c_Rec, np.nan); T["eag"] = np.where(T.grp.isin(["RB", "WR", "TE"]), T.ea / T.gp, np.nan)
    for f in ("tkl", "sk", "tf", "pd", "di"): T.loc[~d, f] = np.nan
    for f in ("yds", "td"): T.loc[d, f] = np.nan
    mg = c.gp.max(); T["sq"] = T.den >= np.where(q, 13 * mg, .5 * mg); touch = np.where(T.grp == "RB", T.ry / T.gp >= 25, np.where(T.grp.isin(["WR", "TE"]), T.cy / T.gp >= 12, True)); T["ok"] = T.sq & touch & T.n.notna(); T["sq"] = T.ok
    T = T[T.ok].sort_values("z", ascending=False); T = T.groupby("grp").head(120); D_ = "DL,LB,DB"
    cols = [("gp", "G", "games", 0), ("yds", "YDS", "yards (passing, rushing or receiving)", 0, "QB,RB,WR,TE"), ("td", "TD", "touchdowns", 0, "QB,RB,WR,TE"), ("int", "INT", "interceptions thrown", 0, "QB"), ("cmp", "CMP%", "completion percentage", 1, "QB"), ("epa", "EPA/PL", "expected points added per play, adjusted for the defenses he faced", 2, "QB"), ("rec", "REC", "catches", 0, "RB,WR,TE"), ("eag", "EPA/G", "expected points added per game, adjusted for the defenses he faced", 1, "RB,WR,TE"),
            ("tkl", "TKL", "tackles", 0, D_), ("sk", "SACK", "sacks", 1, D_), ("tf", "TFL", "tackles for loss", 1, D_), ("pd", "PD", "passes defended", 0, D_), ("di", "INT", "interceptions", 0, D_)]
    gr = [("QB", "Quarterbacks"), ("RB", "Running backs"), ("WR", "Wide receivers"), ("TE", "Tight ends"), ("DL", "Defensive line"), ("LB", "Linebackers"), ("DB", "Defensive backs")]
    return pack("ncaaf", T, info, {"season": cur, "cut": 120}, gr, cols, [g for g, _ in gr])


# ---------------------------------------------------------------------------------------------------------------- soccer
EP = {1: "GK", 2: "DEF", 3: "MID", 4: "FWD", "Goalkeeper": "GK", "Defender": "DEF", "Midfielder": "MID", "Forward": "FWD"}


def epl_table(y, now):
    if y >= 2026:
        f = f"{y - 1}-{y}"; d = grab(f"{CORE}{f}/playerstats.csv", f"core_ps_{y}.csv", now, csv=True); p = grab(f"{CORE}{f}/players.csv", f"core_pl_{y}.csv", now, csv=True); t = grab(f"{CORE}{f}/teams.csv", f"core_tm_{y}.csv", now, csv=True)
        if d is None or p is None or t is None: return None
        d = d.sort_values("gw").drop_duplicates("id", keep="last").merge(p[["player_id", "player_code", "position", "team_code"]], left_on="id", right_on="player_id"); d["pid"] = d.player_code; d["grp"] = d.position.map(EP); d["tm"] = d.team_code.map(t.set_index("code").short_name)
    else:
        d = grab(f"{VAAS}{y - 1}-{y % 100:02d}/players_raw.csv", f"fpl_raw_{y}.csv", now, csv=True)
        if d is None: return None
        d["pid"] = d.code; d["grp"] = d.element_type.map(EP); d["tm"] = ""
    d = d[num(d, "minutes") > 0].copy(); o = pd.DataFrame({"pid": d.pid.astype(int), "nm": d.web_name, "full": d.first_name.astype(str) + " " + d.second_name.astype(str), "grp": d.grp, "tm": d.tm, "den": num(d, "minutes") / 90, "status": d.status if "status" in d else "a", "news": d.news if "news" in d else "", "price": num(d, "now_cost")})
    for c, k in (("bps", "bps"), ("expected_goals", "xg"), ("expected_assists", "xa"), ("goals_scored", "g"), ("assists", "a"), ("influence", "inf"), ("creativity", "cre"), ("threat", "thr"), ("goals_conceded", "gc"), ("expected_goals_conceded", "xgc"), ("saves", "sv"), ("clean_sheets", "cs"), ("defensive_contribution", "dc"), ("starts", "st"), ("yellow_cards", "yc")): o[k] = num(d, c).values
    o["gs"] = o.xgc - o.gc; o["full"] = o.full.astype(str); o["status"] = o.status.astype(str); o["news"] = o.news.fillna("").astype(str); return o[o.grp.notna()]


def epl(cur):
    M = MODEL["epl"]; D = seasons("epl", cur, epl_table); m = {g: {"w": v["w"], "dec": v["dec"], "reg": v["reg"], "acc": v["acc"], "preg": v.get("preg")} for g, v in M.items()}
    R, info = rate(D, cur, m, {"GK": 20, "DEF": 90, "MID": 100, "FWD": 30}); c = D[D.season == cur].set_index("pid"); T = R.join(c.drop(columns=["grp", "den", "season"]), on="pid", how="inner"); mx = c.den.max()
    T["n"] = T.nm; T["mins"] = 90 * T.den; T["xg90"] = T.xg / T.den; T["xa90"] = T.xa / T.den; T["dc90"] = T.dc / T.den; T["out"] = np.where(T.status == "i", "Injured", np.where(T.status == "s", "Suspended", None)); gk = T.grp == "GK"; T["b90"] = T.bps / T.den
    for f in ("xg90", "xa90", "g", "a"): T.loc[gk, f] = np.nan
    T.loc[~gk, ["sv", "gs"]] = np.nan; T.loc[~T.grp.isin(["GK", "DEF"]), "cs"] = np.nan; T["sq"] = T.den >= .3 * mx; T["ok"] = T.status.ne("u") & (T.sq | ((T["last"] >= 12) & (T.den > 0)))
    cols = [("mins", "MIN", "minutes played", 0), ("g", "G", "goals", 0, "DEF,MID,FWD"), ("a", "A", "assists", 0, "DEF,MID,FWD"), ("xg90", "xG/90", "expected goals per 90 minutes: what his chances were worth", 2, "DEF,MID,FWD"), ("xa90", "xA/90", "expected assists per 90 minutes", 2, "DEF,MID,FWD"), ("dc90", "DEF/90", "tackles, interceptions, blocks, clearances and recoveries per 90 minutes", 1, "DEF,MID,FWD"), ("cs", "CS", "clean sheets", 0, "GK,DEF"), ("sv", "SV", "saves", 0, "GK"), ("gs", "GP+", "goals prevented: expected goals against minus goals against while he played", 1, "GK"), ("b90", "BPS/90", "the Premier League's bonus points score per 90 minutes: about 30 kinds of Opta-tracked actions, good and bad", 1)]
    gr = [("GK", "Goalkeepers"), ("DEF", "Defenders"), ("MID", "Midfielders"), ("FWD", "Forwards")]
    return pack("epl", T, info, {"season": cur}, gr, cols, [g for g, _ in gr])


# --------------------------------------------------------------------------------------------------------------- driver
def cur_season(sp):
    d = datetime.date.today(); y, m = d.year, d.month
    return {"nba": y + (m >= 11 or (m == 10 and d.day > 25)), "ncaam": y + (m >= 11 and d.day > 8 or m == 12), "nhl": y + (m >= 11 or (m == 10 and d.day > 10)), "mlb": y - (m < 4), "wnba": y - (m < 6), "nfl": y - (m < 9 or (m == 9 and d.day < 12)), "ncaaf": y - (m < 9), "epl": y + (m >= 9)}[sp]


BUILD = {"nba": lambda c: bball("nba", c), "wnba": lambda c: bball("wnba", c), "ncaam": ncaam, "nhl": nhl, "mlb": mlb, "nfl": nfl, "ncaaf": ncaaf, "epl": epl}


def main(which=None, every=4.0):
    os.makedirs(OUT, exist_ok=True); bad = []
    for sp in which or BUILD:
        f = os.path.join(OUT, f"pr_{sp}.json")
        try:
            if not which and os.path.exists(f) and time.time() - datetime.datetime.fromisoformat(json.load(open(f))["at"]).timestamp() < every * 3600: continue      # the source files change once or twice a day
        except Exception: pass
        t0 = time.time()
        try:
            J = BUILD[sp](cur_season(sp)); json.dump(J, open(f, "w"), ensure_ascii=False, separators=(",", ":"), allow_nan=False)
            print(f"{sp}: {len(J['players'])} players in {time.time() - t0:.0f}s; top: " + ", ".join(f"{p['n']} {p['o']}" for p in J["players"][:6]))
        except Exception:
            bad.append(sp); print(f"{sp} FAILED"); traceback.print_exc()
    for x in S.STATS["fail"][:20]: print("  source:", x)
    return bad


if __name__ == "__main__":
    b = main(sys.argv[1:] or None); sys.exit(1 if len(b) == len(BUILD) else 0)
