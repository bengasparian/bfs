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
from . import sources as S, races as R, impact as IP
from .pranks import nk
from .model import PARAMS

DEC = .85; REG = {"nba": 15, "wnba": 15, "ncaam": 1e9}
W = {"walk": .69, "hit_by_pitch": .72, "single": .88, "double": 1.25, "triple": 1.58, "home_run": 2.03}
HL, RP, RB = 250., 150., 200.                    # days, plate appearances
T0 = pd.Timestamp("2000-01-01", tz="UTC")


# ---------------------------------------------------------------- basketball
def priors(sp, season, folder=None, raw=False):
    """{player key: level going into the season} and the level of a player with no past seasons; None when not made for this season"""
    try: J = json.load(open(os.path.join(folder or os.environ.get("BFS_OUT", "data"), f"prior_{sp}.json")))
    except Exception: return None
    return (J if raw else (J["v"], J["mu"])) if J.get("season") == season else None


def bball(sp, d, V, live=None):
    """d: one season's player games (races.bball_games). For every team, its games in order: [(date, game, value going in, value with
    the regulars who then sat out left out, value going in on last seasons' levels alone)] and where it stands now.
    live = {"b": [one, game score, plus-minus], "reg": minutes}: a player's level moves with this season's play. His game score and the team's margin
    with him on the floor, per 36 minutes, are turned into the same scale; last seasons count as `reg` minutes against the ones he has played. The margin
    is there for what a box score misses: screens, spacing, the attention a scorer draws, defense (research/bt_roster.py)."""
    v, mu = V; k = d.pid.astype(str) if sp == "ncaam" else d.n.map(nk)
    d = d.assign(k=k.values).sort_values(["date", "gid"], kind="stable"); out = {}; tot = {}; B = {}; nm = dict(zip(d.k, d.n)); b = (live or {}).get("b"); reg = (live or {}).get("reg")
    def lv(p):
        x = tot.get(p); w = v.get(p, mu); return w if not b or not x else (w * reg + b[0] * x[0] + 36 * (b[1] * x[1] + b[2] * x[2])) / (reg + x[0])
    for dt, day in d.groupby("date", sort=True):
        G = [(tid, gid, g.k.tolist(), g.mn.tolist(), g.gs.tolist(), g.pm.tolist()) for (tid, gid), g in day.groupby(["tid", "gid"], sort=False)]
        for tid, gid, ks, *_ in G:                              # every team is rated before any of the day's games count
            T = B.setdefault(tid, {"mm": {}, "tot": 0., "rows": []}); mm = T["mm"]; L = {p: lv(p) for p in mm}
            T["rows"].append((dt, gid, value(mm, L), value(without(sp, mm, T["tot"], lambda p: p not in ks), L) if mm else None, value(mm, {p: v.get(p, mu) for p in mm})))
        for tid, gid, ks, ms, gs, pm in G:
            T = B[tid]; mm = {p: m * DEC for p, m in T["mm"].items() if m > .5}; T["tot"] = T["tot"] * DEC + 1
            for p, m, g_, q in zip(ks, ms, gs, pm): mm[p] = mm.get(p, 0) + m; o = tot.get(p, (0., 0., 0.)); tot[p] = (o[0] + m, o[1] + g_, o[2] + q)
            T["mm"] = mm
    for tid, T in B.items():
        L = {p: lv(p) for p in T["mm"]}; out[str(int(tid))] = {"rows": T["rows"], "now": value(T["mm"], L), "fixed": value(T["mm"], {p: v.get(p, mu) for p in T["mm"]}), "mm": T["mm"], "tot": T["tot"], "lv": L, "nm": {p: nm[p] for p in T["mm"]}}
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


# ---------------------------------------------------------------- hockey
NDEC, NREG = .9, 12.      # a game's minutes count 10% less with every game since; a regular plays 12+ minutes a night
_min = lambda t: (lambda m: pd.to_numeric(m[0], errors="coerce") + pd.to_numeric(m[1], errors="coerce") / 60)(t.astype(str).str.split(":", expand=True)).fillna(0)


def nhl_games(y, now=False):
    """one season's regular-season games in order: (day, game id, team abbreviation, {skater: minutes}, the goalie who played most, at home)"""
    s = S.sdv("nhl_skater_boxscores", f"skater_box_{y}", refresh=now); g = S.sdv("nhl_goalie_boxscores", f"goalie_box_{y}", refresh=now)
    if s is None or g is None: return None
    s, g = (x[x.game_id.astype(str).str[4:6] == "02"].copy() for x in (s, g))
    if s.empty: return None
    for x in (s, g): x["t"] = _min(x.toi); x["p"] = x.player_id.astype("int64").astype(str)
    s = s[s.t > 0].sort_values(["game_date", "game_id"], kind="stable"); go = g.sort_values("t").drop_duplicates(["game_id", "team_abbrev"], keep="last").set_index(["game_id", "team_abbrev"]).p.to_dict()
    ha = s.drop_duplicates(["game_id", "team_abbrev"]).set_index(["game_id", "team_abbrev"]).home_away.to_dict()
    return [(str(d)[:10], int(i), tm, dict(zip(x.p, x.t)), go.get((i, tm)), ha[i, tm] == "home") for (d, i, tm), x in s.groupby(["game_date", "game_id", "team_abbrev"], sort=False)]


def nhl(games, V):
    """V: data/prior_nhl.json, every player's level going into the season, last seasons only: a skater's goals added per 60 minutes (chances made and stopped at
    five-on-five, finishing, passing, the power play), a goalie's goals saved per 60. For every team, its games in order: (day, game, at home, [skaters, goalies
    going in], what the skaters who then sat out were worth), and where it stands now. The chances made and stopped count everybody's part, seen in the box
    score or not: they come from comparing the team's shifts with and without each player (sports/players_nhl.py)."""
    v, gv, mu = V["v"], V["g"], V["mu"]; B = {}
    for d, gid, tm, sk, go, home in games:
        T = B.setdefault(tm, {"mm": {}, "gm": {}, "n": 0., "rows": []}); mm = T["mm"]
        if mm:
            a = nhl_value(T["mm"], v, mu); here = {p: m for p, m in mm.items() if p in sk}
            T["rows"].append((d, gid, home, (a, nhl_goalies(T["gm"], gv)), (nhl_value(here, v, mu) if here else a) - a))
        T["mm"] = {p: m * NDEC for p, m in mm.items() if m > .3}; T["gm"] = {p: m * NDEC for p, m in T["gm"].items() if m > .02}; T["n"] = T["n"] * NDEC + 1
        for p, m in sk.items(): T["mm"][p] = T["mm"].get(p, 0) + m
        if go: T["gm"][go] = T["gm"].get(go, 0) + 1
    for T in B.values(): T["now"] = (nhl_value(T["mm"], v, mu), nhl_goalies(T["gm"], gv))
    return B


def nhl_value(mm, v, mu): return 5 * sum(m * v.get(p, mu) for p, m in mm.items()) / max(sum(mm.values()), 1e-9)      # five skaters at a time


def nhl_goalies(gm, gv): return sum(m * gv.get(p, 0.) for p, m in gm.items()) / sum(gm.values()) if gm else 0.


# ---------------------------------------------------------------- football
def nfl_snaps(N, pf, pos):
    """who played in each game and his share of his unit's snaps (nflverse's snap counts)"""
    N = N.assign(pid=N.pfr_player_id.map(pf), team=N.team.replace(IP.OLD)); N = N[N.pid.notna() & ((N.offense_snaps + N.defense_snaps + N.st_snaps) > 0)].copy(); N["pos"] = N.pid.map(pos); N = N[N.pos.notna()]
    N["sh"] = np.where(N.pos.isin(IP.OFF), N.offense_pct, N.defense_pct); return N


def nfl_slots(N): return N.groupby(["game_id", "team", "pos"]).sh.sum().groupby("pos").mean().to_dict()      # how many men play each position at a time


# ---------------------------------------------------------------- for sports/build.py
class Roster:
    """at(day) -> {team: roster rating before that day}; game(id, home, away) -> (roster gap, tonight's part) for a played
    game; ahead(home, away, starters) -> the same for one coming up, and the names of the regulars who are out"""
    def __init__(s, sp, season, g_done, out=None):
        s.sp = sp; s.ok = False; s.H = {}; s.G = {}; s.now = {}; s.miss = {}; s.out = {t: {nk(n) for n in v if n} for t, v in (out or {}).items()} if sp != "nhl" else {}; s.gone = out or {} if sp == "nhl" else {}; w = PARAMS[sp]["roster"]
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
        elif sp == "nhl":
            V = priors(sp, season, raw=True); d = nhl_games(season, now=True) if V else None
            if d is None: return
            s.V = V; q = lambda v: float(np.dot(w["w"], v)); at = {str(i): (h, a) for i, h, a in zip(g_done.id, g_done.home, g_done.away)}; s.B = {}
            for ab, b in nhl(d, V).items():
                tid = None
                for dt, gid, home, v, o in b["rows"]:
                    e = at.get(f"nhl{gid}")
                    if not e: continue
                    tid = e[0 if home else 1]; s.G.setdefault(f"nhl{gid}", {})[tid] = (q(v), q(v) + w["ow"] * o)
                    s.H.setdefault(tid, []).append(((pd.Timestamp(dt + " 23:00", tz="UTC") - T0).total_seconds() / 86400, q(v)))
                if tid: s.B[tid] = b; s.now[tid] = q(b["now"])
            s.ow = w["ow"]
        elif sp == "nfl":
            from . import pranks as K
            J = json.load(open(os.path.join(os.environ.get("BFS_OUT", "data"), "lineup_nfl.json")))
            if J["season"] not in (season, season - 1): return
            P = K.nfl_people(); pos = IP.positions(P); pf = P.reset_index().dropna(subset=["pfr_id"]).drop_duplicates("pfr_id").set_index("pfr_id").gsis_id
            z = {i: p[2] for i, p in J["p"].items() if p[2] is not None}; imp = {i: (IP.MIX["p"] * p[3] + IP.MIX["r"] * p[4]) / 100 for i, p in J["p"].items()}; co = J["co"]
            N = [K.grab(f"{K.NFLV}snap_counts/snap_counts_{y}.parquet", f"nflv_snaps_{y}.parquet", y == season) for y in (season - 1, season)]
            if N[1] is None: return
            N = nfl_snaps(pd.concat([x for x in N if x is not None]), pf, pos); q = lambda v: float(np.dot(w["w"], v)); at = dict(zip(g_done.id.astype(str), g_done.t)); N["t"] = N.game_id.map(at); ex = {}; last = {}
            for (t, gid, tm), x in N[N.t.notna()].sort_values("t", kind="stable").groupby(["t", "game_id", "team"], sort=False):
                if gid[:4] == str(season):
                    v = q(IP.unit(list(x.pid), {i: ex[i][0] / ex[i][1] for i in x.pid if i in ex}, pos, z, imp, co, w["slots"])); s.G.setdefault(gid, {})[tm] = (v, v); s.H.setdefault(tm, []).append((t, v))
                for i, sh in zip(x.pid, x.sh): a = ex.get(i, (0., 0.)); ex[i] = (a[0] * IP.SDEC + sh, a[1] * IP.SDEC + 1); last[i] = t
            # who can play next: on the team's list, not on injured reserve and not ruled out this week
            gone = {i for i, x in P.status.items() if x in ("RES", "PUP", "NFI", "SUS")}; t1 = max(last.values(), default=0)
            I = K.grab(f"{K.NFLV}injuries/injuries_{season}.parquet", f"nflv_inj_{season}.parquet")
            long = set(gone); s.rep = 0
            if I is not None and len(I): s.rep = int(I.week.max()); I = I[I.week == s.rep]; gone |= set(I[I.report_status.isin(["Out", "Doubtful"])].gsis_id)      # until the next report, the last one is the best guess
            e = {i: a[0] / a[1] for i, a in ex.items() if t1 - last[i] < 365}; T = P.latest_team.replace(IP.OLD); by = {}
            for i in e: by.setdefault(T.get(i), []).append(i)
            for tm in {t for _, t in zip(N.game_id, N.team)}:
                on = [i for i in by.get(tm, []) if i not in gone]
                if len(on) >= 20: s.now[tm] = q(IP.unit(on, e, pos, z, imp, co, w["slots"])); s.miss[tm] = [(str(P.display_name.get(i)), i in long) for i in sorted(by[tm], key=lambda i: -e[i]) if i in gone and e[i] >= .5 and t1 - last[i] < 60]
        else:
            V = priors(sp, season); d = R.bball_games(sp, season, now=True) if V else None
            if d is None: return
            s.B = bball(sp, d, V, w.get("live")); s.fix = {}
            for t, b in s.B.items():      # s.H and s.fix: the levels a ranking uses (last seasons' alone called the rest of a season better); s.now and s.G: the levels a game uses
                s.now[t] = b["now"]; s.fix[t] = b["fixed"]
                for dt, gid, a, aT, a0 in b["rows"]:
                    if a is not None: s.H.setdefault(t, []).append(((pd.Timestamp(dt, tz="UTC") - T0).total_seconds() / 86400, a0)); s.G.setdefault(str(gid), {})[t] = (a, aT)
        s.ok = bool(s.now)

    def at(s, day):
        """a team that has not played yet is rated average"""
        o = {t: ([v for q, v in h if q < day - .4] or [None])[-1] for t, h in s.H.items() if t} if day < max((h[-1][0] for h in s.H.values()), default=0) + 1 else dict(getattr(s, "fix", s.now))
        v = [x for x in o.values() if x is not None]; mu = float(np.mean(v)) if v else 0.; return Mean({t: mu if x is None else x for t, x in o.items()}, mu)

    def game(s, gid, h, a, day):
        g = s.G.get(str(gid))
        if s.sp == "mlb" and g: return g
        if g and h in g and a in g: return g[h][0] - g[a][0], (g[h][1] - g[h][0]) - (g[a][1] - g[a][0])
        A = s.at(day); return A.get(h) - A.get(a), 0.

    def ahead(s, h, a, sh=None, sa=None, week=None):
        A = Mean(s.now, float(np.mean([v for v in s.now.values() if v is not None] or [0.]))); names = {"h": [], "a": []}; d = [0., 0.]
        if s.sp == "mlb":
            i, j = s.pid.get(nk(sh or "")), s.pid.get(nk(sa or ""))
            for k, (t, p) in enumerate(((h, i), (a, j))):
                if i and j and t in s.ids: d[k] = s.M.starter(s.t, p) - s.M.team(s.t, s.ids[t])[2]      # only when both starters are known
        elif s.sp == "nfl": names = {k: [n for n, always in s.miss.get(t, []) if always or week == s.rep] for k, t in (("h", h), ("a", a))}      # they are already left out of the rating; a player on last week's report isn't named for a later game
        elif s.sp == "nhl":
            for k, t in enumerate((h, a)):
                b = s.B.get(t); o = s.gone.get(t)
                if not b or not o: continue
                m = {p: x for p, x in b["mm"].items() if p not in o}
                if not m or len(m) == len(b["mm"]): continue
                d[k] = s.ow * (nhl_value(m, s.V["v"], s.V["mu"]) - b["now"][0]); names["ha"[k]] = [o[p] for p in sorted(o, key=lambda p: -b["mm"].get(p, 0)) if b["mm"].get(p, 0) / b["n"] >= NREG]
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
