"""Who is on the team: the rating BFS adds to results in basketball and baseball (research/bt_roster.py tests it on later seasons).

A team's results say how good it has been; its roster says how good it should be. The two disagree after trades, injuries
and new signings, and early in a season, when there are few results. Everything here uses only what was known before a game.

  Basketball (NBA, WNBA, men's college): each player's level going INTO the season (data/prior_<sport>.json, made by
    sports/pranks.py from his last three seasons), averaged over the players who have been playing, each weighted by his recent
    minutes (a game's minutes count 15% less with every game since). NBA and WNBA: when a regular (15+ minutes a game) is
    out, the same average without him says how much weaker the team is that night.
  Baseball: runs a plate appearance better than average, for every hitter and pitcher, from this season and last (a day's
    result counts half as much after 250 days; few chances are pulled toward average). A team's rating adds its hitters
    (weighted by recent playing time), its bullpen and its rotation; a game with named starters uses those two instead.
"""
import os, json, math, re
import numpy as np, pandas as pd
from . import sources as S, races as R
from .pranks import nk
from .model import PARAMS

DEC = .85; REG = {"nba": 15, "wnba": 15, "ncaam": 1e9}
W = {"walk": .69, "hit_by_pitch": .72, "single": .88, "double": 1.25, "triple": 1.58, "home_run": 2.03}
HL, RP, RB = 250., 150., 200.                    # days, plate appearances
T0 = pd.Timestamp("2000-01-01", tz="UTC")


# ---------------------------------------------------------------- basketball
def priors(sp, season, folder=None):
    """{player key: level going into the season} and the level of a player with no past seasons; None when not made for this season"""
    try: J = json.load(open(os.path.join(folder or os.environ.get("BFS_OUT", "data"), f"prior_{sp}.json")))
    except Exception: return None
    return (J["v"], J["mu"]) if J.get("season") == season else None


def bball(sp, d, V):
    """d: one season's player games (races.bball_games). For every team, its games in order: [(date, value going in, value with
    the regulars who then sat out left out)] and where it stands now (value, {player: minutes}, {player: level})"""
    v, mu = V; k = d.pid.astype(str) if sp == "ncaam" else d.n.map(nk)
    d = d.assign(k=k.values, v=k.map(v).fillna(mu).astype(float).values).sort_values("date", kind="stable"); out = {}
    for tid, x in d.groupby("tid", sort=False):
        lv = dict(zip(x.k, x.v)); mm = {}; tot = 0.; rows = []
        for (dt, gid), g in x.groupby(["date", "gid"], sort=True):
            ks, ms = g.k.tolist(), g.mn.tolist(); a = value(mm, lv)
            rows.append((dt, gid, a, value(without(sp, mm, tot, lambda p: p not in ks), lv) if mm else None))
            mm = {p: m * DEC for p, m in mm.items() if m > .5}; tot = tot * DEC + 1
            for p, m in zip(ks, ms): mm[p] = mm.get(p, 0) + m
        out[str(int(tid))] = {"rows": rows, "now": value(mm, lv), "mm": mm, "tot": tot, "lv": lv, "nm": dict(zip(x.k, x.n))}
    return out


def value(mm, lv):
    t = sum(mm.values()); return sum(lv[p] * m for p, m in mm.items()) / t if t else None


def without(sp, mm, tot, gone):
    """the rotation without the regulars who are out"""
    return {p: m for p, m in mm.items() if not (gone(p) and m / max(tot, 1e-9) >= REG[sp])} or mm


# ---------------------------------------------------------------- baseball
def mlb_games(y, now=False):
    """per game: pitchers' and hitters' runs, strikeouts, walks and homers per plate appearance, and who started"""
    d = S.sdv("mlb_pbp", f"mlb_pbp_{y}", refresh=now); g = S.sdv("mlb_schedules", f"mlb_schedule_{y}", refresh=now)
    if d is None or g is None: return None
    g = g[g.game_type.isin(list("RFDLW")) & g.status_code.astype(str).str.startswith("F")].drop_duplicates("game_pk", keep="last").set_index("game_pk")
    d = d[d.game_pk.isin(g.index) & d.event_type.notna()].sort_values(["game_pk", "at_bat_index"]); e = d.event_type
    d = d[~(e.str.startswith(R.NOTPA) | e.isin(["intent_walk", "sac_bunt", "catcher_interf"]))]; e = d.event_type
    if d.empty: return None
    d = d.assign(w=e.map(W).fillna(0), k=e.str.startswith("strikeout").astype(float), bb=e.isin(["walk", "hit_by_pitch"]).astype(float), hr=e.eq("home_run").astype(float), bh=d.half_inning.ne("top").values, n=1)
    d["pv"] = .4 * d.w - .35 * d.k + .25 * d.bb + .9 * d.hr; d["pv"] -= d.pv.mean(); d["bv"] = d.w - d.w.mean()
    p = d.groupby(["game_pk", "bh", "pitcher_id"], sort=False).agg(v=("pv", "sum"), n=("n", "sum")).reset_index()
    b = d.groupby(["game_pk", "bh", "batter_id"], sort=False).agg(v=("bv", "sum"), n=("n", "sum")).reset_index()
    st = d.groupby(["game_pk", "half_inning"]).pitcher_id.first().to_dict()
    g = g.assign(t=(pd.to_datetime(g.game_datetime, utc=True) - T0).dt.total_seconds() / 86400).sort_values("t")
    return g, p, b, st


class Mlb:
    """walks through games in order; before(t, team, starter) gives (starter, hitters, bullpen, rotation), + = good for the team"""
    def __init__(s): s.P = {}; s.B = {}; s.pen = {}; s.lin = {}; s.rot = {}; s.lm = math.log(2) / HL

    def get(s, D, i, t, r):
        x = D.get(i)
        if x is None: return 0.
        q = math.exp(-s.lm * max(t - x[2], 0)); return x[0] * q / (x[1] * q + r)

    def add(s, D, i, t, v, n):
        x = D.get(i)
        if x is None: D[i] = [v, n, t]; return
        q = math.exp(-s.lm * (t - x[2])); x[0] = x[0] * q + v; x[1] = x[1] * q + n; x[2] = t

    def mix(s, D, W_, t, r):
        n = sum(W_.values()) if W_ else 0; return sum(s.get(D, i, t, r) * m for i, m in W_.items()) / n if n else 0.

    def team(s, t, tm):
        return s.mix(s.B, s.lin.get(tm), t, RB), -s.mix(s.P, s.pen.get(tm), t, RP), -s.mix(s.P, s.rot.get(tm), t, RP)

    def starter(s, t, pid): return -s.get(s.P, pid, t, RP)

    def games(s, G, each=None):
        g, p, b, st = G; pg = dict(list(p.groupby("game_pk", sort=False))); bg = dict(list(b.groupby("game_pk", sort=False)))
        for r in g.itertuples():
            q = pg.get(r.Index)
            if q is None: continue
            t, H, A = r.t, str(r.home_team_id), str(r.away_team_id); sh, sa = st.get((r.Index, "top")), st.get((r.Index, "bottom"))
            if each: each(r, s.team(t, H), s.team(t, A), s.starter(t, sh), s.starter(t, sa))
            for D, f in ((s.pen, .93), (s.lin, .88), (s.rot, .95)):
                for tm in (H, A): D[tm] = {i: n * f for i, n in D.get(tm, {}).items() if n > .5}
            for bh, i, v, n in zip(q.bh, q.pitcher_id, q.v, q.n):
                s.add(s.P, i, t, v, n); D = (s.rot if i in (sh, sa) else s.pen)[A if bh else H]; D[i] = D.get(i, 0) + n
            q = bg[r.Index]
            for bh, i, v, n in zip(q.bh, q.batter_id, q.v, q.n):
                s.add(s.B, i, t, v, n); D = s.lin[H if bh else A]; D[i] = D.get(i, 0) + n


# ---------------------------------------------------------------- for sports/build.py
class Roster:
    """at(day) -> {team: roster rating before that day}; game(id, home, away) -> (roster gap, tonight's part) for a played
    game; ahead(home, away, starters) -> the same for one coming up, and the names of the regulars who are out"""
    def __init__(s, sp, season, g_done, out=None):
        s.sp = sp; s.ok = False; s.H = {}; s.G = {}; s.now = {}; s.out = {t: {nk(n) for n in v if n} for t, v in (out or {}).items()}; w = PARAMS[sp]["roster"]
        if sp == "mlb":
            m = s.M = Mlb(); ids = {str(i): (h, a) for i, h, a in zip(g_done.id, g_done.home, g_done.away)}; tm = {}; q = lambda v: float(np.dot(w["w"], v)); last = 0.
            for y in (season - 1, season):
                G = mlb_games(y, now=y == season)
                if G is None:
                    if y == season: return
                    continue
                for r in G[0].itertuples():
                    e = ids.get(f"mlb{r.Index}")
                    if e: tm[str(r.home_team_id)], tm[str(r.away_team_id)] = e
                def each(r, H, A, sh, sa):
                    if r.season != season: return
                    s.G[f"mlb{r.Index}"] = (q(H) - q(A), (sh - H[2]) - (sa - A[2]))
                    for t, v in ((r.home_team_id, H), (r.away_team_id, A)): s.H.setdefault(tm.get(str(t)), []).append((r.t, q(v)))
                m.games(G, each); last = max(last, float(G[0].t.max()))
            s.t = last; s.ids = {v: k for k, v in tm.items()}; s.now = {v: q(m.team(last, k)) for k, v in tm.items()}
            try: s.pid = {nk(p["n"]): int(re.sub(r"\D", "", str(p["i"]))) for p in json.load(open(os.path.join(os.environ.get("BFS_OUT", "data"), "pr_mlb.json")))["players"] if p["g"] in ("SP", "RP", "PIT")}
            except Exception: s.pid = {}
        else:
            V = priors(sp, season); d = R.bball_games(sp, season, now=True) if V else None
            if d is None: return
            s.B = bball(sp, d, V)
            for t, b in s.B.items():
                s.now[t] = b["now"]
                for dt, gid, a, aT in b["rows"]:
                    if a is not None: s.H.setdefault(t, []).append(((pd.Timestamp(dt, tz="UTC") - T0).total_seconds() / 86400, a)); s.G.setdefault(str(gid), {})[t] = (a, aT)
        s.ok = bool(s.now)

    def at(s, day):
        """a team that has not played yet is rated average"""
        o = {t: ([v for q, v in h if q < day - .4] or [None])[-1] for t, h in s.H.items() if t} if day < max((h[-1][0] for h in s.H.values()), default=0) + 1 else dict(s.now)
        v = [x for x in o.values() if x is not None]; mu = float(np.mean(v)) if v else 0.; return Mean({t: mu if x is None else x for t, x in o.items()}, mu)

    def game(s, gid, h, a, day):
        g = s.G.get(str(gid))
        if s.sp == "mlb" and g: return g
        if g and h in g and a in g: return g[h][0] - g[a][0], (g[h][1] - g[h][0]) - (g[a][1] - g[a][0])
        A = s.at(day); return A.get(h) - A.get(a), 0.

    def ahead(s, h, a, sh=None, sa=None):
        A = Mean(s.now, float(np.mean([v for v in s.now.values() if v is not None] or [0.]))); names = {"h": [], "a": []}; d = [0., 0.]
        if s.sp == "mlb":
            i, j = s.pid.get(nk(sh or "")), s.pid.get(nk(sa or ""))
            for k, (t, p) in enumerate(((h, i), (a, j))):
                if i and j and t in s.ids: d[k] = s.M.starter(s.t, p) - s.M.team(s.t, s.ids[t])[2]      # only when both starters are known
        else:
            for k, t in enumerate((h, a)):
                b = s.B.get(t); o = s.out.get(t)
                if not b or not o or b["now"] is None: continue
                m = without(s.sp, b["mm"], b["tot"], lambda p: p in o); names["ha"[k]] = [b["nm"][p] for p in sorted(b["mm"], key=lambda p: -b["mm"][p]) if p not in m]; d[k] = value(m, b["lv"]) - b["now"]
        return A.get(h) - A.get(a), d[0] - d[1], names


class Mean(dict):
    """a team with no rating gets the average"""
    def __init__(s, d, mu): super().__init__({k: v for k, v in d.items() if v is not None}); s.mu = mu
    def get(s, k, default=None): return dict.get(s, k, s.mu)
