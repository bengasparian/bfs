"""Build data/{sport}.json for every team sport: BFS Power Rankings, ratings history, records, results with BFS's
pre-game odds, the games coming up with BFS's odds, and how BFS's picks have done this season.

    python -m sports.build [sport ...]          (nba nhl mlb ncaam ncaaf nfl; default all)

Everything is walk-forward: each game's odds use only games before it, so the pick record is honest.
"""
import os, sys, json, math, time, datetime, traceback
import numpy as np, pandas as pd
from . import sources as S
from .games import from_sdv, from_nflverse, espn_window, merge_espn, current_season, now_t, T0, ET
from .model import Model, add_rest, elo, elo_now, elo_at, off_def, PARAMS
from .teams import NBA, NHL, NHL_OLD, MLB, logo

OUT = os.environ.get("BFS_OUT", "data")
SPORTS = ["nba", "nhl", "mlb", "ncaam", "ncaaf", "nfl", "wnba"]
LABEL = {"nba": "NBA", "wnba": "WNBA", "nhl": "NHL", "mlb": "MLB", "ncaam": "Men's college basketball", "ncaaf": "College football", "nfl": "NFL"}
UNIT = {"nba": "points", "wnba": "points", "nhl": "goals", "mlb": "runs", "ncaam": "points", "ncaaf": "points", "nfl": "points"}


def pr(p):
    """a win chance for the page: never shown as a sure thing (0% or 100%)"""
    return None if p is None else round(min(max(float(p), 0.001), 0.999), 3)


def r1(x, n=1):
    return None if x is None or (isinstance(x, float) and (math.isnan(x) or math.isinf(x))) else round(float(x), n)


def season_label(sport, s):
    return f"{s-1}-{str(s)[2:]}" if sport in ("nba", "nhl", "ncaam") else str(s)


def team_meta(sport, g, cur, ev):
    """id -> names, colours, logo, conference"""
    meta = {}
    base = {"nba": NBA, "nhl": NHL, "mlb": MLB}.get(sport)
    if base:
        for i, m in base.items():
            if sport == "nhl" and i in NHL_OLD: continue
            meta[i] = {**m, "logo": logo(sport, i, m["ab"])}
    elif sport == "ncaam":
        d = S.sdv("espn_mens_college_basketball_schedules", f"mbb_schedule_{cur}", refresh=False)
        if d is not None:
            for side in ("home", "away"):
                for r in d[[f"{side}_id", f"{side}_display_name", f"{side}_short_display_name", f"{side}_abbreviation", f"{side}_color", f"{side}_alternate_color", f"{side}_location", f"{side}_conference_id"]].itertuples(index=False):
                    ok = lambda v, dflt: v if isinstance(v, str) and v else dflt
                    m = meta.setdefault(str(r[0]), {"ab": ok(r[3], None), "n": ok(r[1], str(r[0])), "s": ok(r[2], ok(r[6], ok(r[1], str(r[0])))), "c": ok(r[4], "555555"), "c2": ok(r[5], "999999"), "logo": logo(sport, str(r[0]))})
                    if r[7] == r[7] and r[7] is not None: m["d1"] = True       # a Division I conference member
    elif sport == "wnba":
        for y in (cur, cur - 1):
            d = S.sdv("espn_wnba_schedules", f"wnba_schedule_{y}", refresh=False)
            if d is None or not len(d): continue
            n = pd.concat([d.home_id, d.away_id]).value_counts(); real = set(n[n >= 10].index)
            for side in ("home", "away"):
                for r in d[[f"{side}_id", f"{side}_display_name", f"{side}_short_display_name", f"{side}_abbreviation", f"{side}_color", f"{side}_alternate_color", f"{side}_logo"]].itertuples(index=False):
                    if r[0] not in real: continue
                    ok = lambda v, dflt: v if isinstance(v, str) and v else dflt
                    meta.setdefault(str(r[0]), {"ab": ok(r[3], None), "n": ok(r[1], str(r[0])), "s": ok(r[2], ok(r[1], str(r[0]))), "c": ok(r[4], "555555"), "c2": ok(r[5], "999999"),
                                                "logo": ok(r[6], logo(sport, str(r[0]), r[3] if isinstance(r[3], str) else ""))})
    elif sport == "ncaaf":
        gc = g[g.season == cur]
        for side, sfx in (("home", "h"), ("away", "a")):
            for i, nm, cf, dv in zip(gc[side], gc[f"name_{sfx}"], gc[f"conf_{sfx}"], gc[f"div_{sfx}"]):
                meta.setdefault(i, {"ab": None, "n": nm, "s": nm, "c": "555555", "c2": "999999", "logo": logo(sport, i), "conf": cf, "div": dv})
    elif sport == "nfl":
        for i in set(g[g.season == cur].home) | set(g[g.season == cur].away):
            meta[i] = {"ab": i, "n": i, "s": i, "c": "555555", "c2": "999999", "logo": logo("nfl", i, {"LA": "lar", "WAS": "wsh"}.get(i, i))}
    # ESPN's own names and colours where its scoreboards had the team
    for e in ev or []:
        for side in ("home", "away"):
            x = e[side]; i = x["id"]
            if sport == "nfl": i = {"WSH": "WAS", "LAR": "LA"}.get(x["ab"], x["ab"])
            if i in meta or sport in ("ncaam", "ncaaf"):
                m = meta.setdefault(i, {"logo": logo(sport, i)})
                for k in ("ab", "n", "s", "c", "c2"):
                    if x.get(k): m[k] = x[k]
    return meta


def nfl_names(meta):
    """NFL names and colours (ESPN's), for the teams nflverse calls by their letters"""
    T = {"ARI": ("Arizona Cardinals", "Cardinals", "a40227"), "ATL": ("Atlanta Falcons", "Falcons", "a71930"), "BAL": ("Baltimore Ravens", "Ravens", "29126f"),
         "BUF": ("Buffalo Bills", "Bills", "00338d"), "CAR": ("Carolina Panthers", "Panthers", "0085ca"), "CHI": ("Chicago Bears", "Bears", "0b1c3a"),
         "CIN": ("Cincinnati Bengals", "Bengals", "fb4f14"), "CLE": ("Cleveland Browns", "Browns", "472a08"), "DAL": ("Dallas Cowboys", "Cowboys", "002a5c"),
         "DEN": ("Denver Broncos", "Broncos", "0a2343"), "DET": ("Detroit Lions", "Lions", "0076b6"), "GB": ("Green Bay Packers", "Packers", "204e32"),
         "HOU": ("Houston Texans", "Texans", "00143f"), "IND": ("Indianapolis Colts", "Colts", "003b75"), "JAX": ("Jacksonville Jaguars", "Jaguars", "007487"),
         "KC": ("Kansas City Chiefs", "Chiefs", "e31837"), "LV": ("Las Vegas Raiders", "Raiders", "000000"), "LAC": ("Los Angeles Chargers", "Chargers", "0080c6"),
         "LA": ("Los Angeles Rams", "Rams", "003594"), "MIA": ("Miami Dolphins", "Dolphins", "008e97"), "MIN": ("Minnesota Vikings", "Vikings", "4f2683"),
         "NE": ("New England Patriots", "Patriots", "002a5c"), "NO": ("New Orleans Saints", "Saints", "d3bc8d"), "NYG": ("New York Giants", "Giants", "003c7f"),
         "NYJ": ("New York Jets", "Jets", "115740"), "PHI": ("Philadelphia Eagles", "Eagles", "06424d"), "PIT": ("Pittsburgh Steelers", "Steelers", "000000"),
         "SF": ("San Francisco 49ers", "49ers", "aa0000"), "SEA": ("Seattle Seahawks", "Seahawks", "002a5c"), "TB": ("Tampa Bay Buccaneers", "Buccaneers", "bd1c36"),
         "TEN": ("Tennessee Titans", "Titans", "4b92db"), "WAS": ("Washington Commanders", "Commanders", "5a1414")}
    for i, m in meta.items():
        if i in T and (not m.get("n") or m["n"] == i): m["n"], m["s"], m["c"] = T[i]
        m["ab"] = {"LA": "LAR", "WAS": "WSH"}.get(i, i)


LATE = 4      # days the colleges' standings page may run behind the final scores


month = lambda t: (T0 + pd.Timedelta(days=float(t))).month


def behind(rec, own, before, odd=False):
    """college: the league's standings page can run a few hours behind the final scores (LSU stood at 12-0 there after its 13th win). True
    when the page's record is exactly BFS's own count without the last day's games. `odd`: this team's record already differed from its games
    before (a vacated win, a game listed twice), so there the league is right and BFS's count is not. The caller asks for each of the last LATE
    days in turn: on December 24, 2026 the page still had LSU at 12-0 a day and a half after its 13th win."""
    try: a = [int(v) for v in rec.split("-")]
    except (ValueError, AttributeError): return False
    if len(a) < 2 or odd: return False
    a = tuple(a + [0] * (3 - len(a)))
    return a == tuple(before) and a != tuple(own)


def stuck(rec, own, last, opp):
    """college, during the season: a standings page that has stopped moving for longer than LATE (LSU stood at 12-0 for a week after its 13th
    win on December 22, 2026). True when the page is exactly BFS's count without the team's last game and the other team's page does count
    that game. A game that shouldn't count is missing from both pages. `opp`: (the other page's record, BFS's own count for that team)."""
    f = lambda r: tuple(([int(v) for v in str(r).split("-")] + [0])[:3])
    try: a, o = f(rec), f(opp[0])
    except ValueError: return False
    was = list(own); was["WLT".index(last)] -= 1
    return a == tuple(was) and o == tuple(opp[1])


def odd_records(prev, season):
    """the teams whose record in the last saved file was not simply late: even without that file's last LATE days of games the count was higher"""
    out = set()
    if not prev or prev.get("season") != season: return out
    n = {}
    for g in prev["games"]:
        if g[1] < prev["asof"] - LATE and g[4] is not None:
            for t in (g[2], g[3]): n[t] = n.get(t, 0) + 1
    for t, m in prev["teams"].items():
        if m.get("gp", 0) < n.get(t, 0): out.add(t)
    return out


def record(gs, team, sport):
    """W-L(-T) from finished games of one season, last 10, streak, points for/against per game"""
    rows = gs[(gs.home == team) | (gs.away == team)].sort_values("t")
    res = []; pf = []; pa = []
    for h, hs, as_, m in zip(rows.home, rows.hs, rows.as_, rows.margin):
        mine = m if h == team else -m
        res.append("W" if mine > 0 else "L" if mine < 0 else "T"); pf.append(hs if h == team else as_); pa.append(as_ if h == team else hs)
    w, l, t = res.count("W"), res.count("L"), res.count("T")
    last = res[-10:]; strk = ""
    if res:
        k = 1
        while k < len(res) and res[-k - 1] == res[-1]: k += 1
        strk = f"{res[-1]}{k}"
    fmt = lambda a, b, c: f"{a}-{b}" + (f"-{c}" if c else "")
    return {"w": w, "l": l, "t": t, "gp": len(res), "rec": fmt(w, l, t), "l10": fmt(last.count("W"), last.count("L"), last.count("T")), "strk": strk,
            "pf": float(np.mean(pf)) if pf else None, "pa": float(np.mean(pa)) if pa else None, "res": res}


def aux_games(sport, g_done, season):
    """the games behind the third rating (model.py): NFL = earlier games' closing point spreads (nflverse); NHL = each
    game's shots-on-goal margin (the open NHL team box scores, this season and last). None for the other sports."""
    if sport == "nfl" and "spread" in g_done:
        ga = g_done[g_done.spread.notna()].copy(); ga["margin"] = ga.spread.astype(float)
        return ga.reset_index(drop=True)
    if sport == "nhl":
        parts = []
        for y in (season - 1, season):
            d = S.sdv("nhl_team_boxscores", f"team_box_{y}", refresh=(y == season))
            if d is None or not len(d) or "home_away" not in d: continue
            d = d[d.game_id.astype(str).str[4:6].isin(["02", "03"])]
            hb = d[d.home_away == "home"][["game_id", "shots_on_goal"]]; ab = d[d.home_away == "away"][["game_id", "shots_on_goal"]]
            m = hb.merge(ab, on="game_id", suffixes=("_h", "_a"))
            parts.append(pd.DataFrame({"id": "nhl" + m.game_id.astype("int64").astype(str),
                                       "sd": pd.to_numeric(m.shots_on_goal_h, errors="coerce") - pd.to_numeric(m.shots_on_goal_a, errors="coerce")}))
        if not parts: return None
        sd = pd.concat(parts).dropna().drop_duplicates("id").set_index("id").sd
        ga = g_done[g_done.id.isin(sd.index)].copy(); ga["margin"] = ga.id.map(sd).astype(float)
        print(f"nhl: shots on goal for {len(ga)} games", flush=True)
        return ga.reset_index(drop=True)
    return None


def out_now(sport):
    """the players listed as out, by team id: ESPN's fantasy data (NBA) or its injury report (WNBA)"""
    if sport == "wnba": return S.injuries("wnba")
    if sport == "nhl": return nhl_out()
    if sport != "nba": return {}
    try: F = json.load(open(os.path.join(os.environ.get("BFS_OUT", "data"), "nba_fantasy.json")))["players"]
    except Exception: return S.injuries("nba")
    o = {}
    for p in F:
        if str(p.get("inj") or "").upper() in ("OUT", "INJURY_RESERVE", "SUSPENSION"): o.setdefault(str(p.get("tid")), []).append(p["n"])
    return o


def nhl_out():
    """the skaters ESPN lists as out, by team id: {the league's player id: name}"""
    try: F = json.load(open(os.path.join(os.environ.get("BFS_OUT", "data"), "nhl_fantasy.json")))
    except Exception: return {}
    out = {str(p["id"]): p for p in F.get("players", []) if p.get("grp") != "g" and str(p.get("inj") or "").upper() in ("OUT", "INJURY_RESERVE", "SUSPENSION")}; o = {}
    s = S.sdv("nhl_skater_boxscores", f"skater_box_{current_season('nhl')}") if out else None
    if s is None or s.empty: return o
    from .advanced import nhl_ids
    look = nhl_ids()
    for r in s.sort_values("game_date").drop_duplicates("player_id", keep="last").itertuples():
        e = look(r.player_name, r.team_abbrev)
        if e and str(e) in out: o.setdefault(str(out[str(e)].get("tid")), {})[str(int(r.player_id))] = out[str(e)]["n"]
    return o


def nhl_missing(cur):
    """NHL: team id -> (missing skater Game Score, names) for regular skaters ESPN lists as out (research/nhl_avail_bt.py:
    on 2022-2026 games this improved log loss over Elo by 0.0018, 95% interval 0.0004 to 0.0032; goalie changes did not help)"""
    try:
        K = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "research", "results_nhl_avail.json")))["s"]["p"][2]
        F = json.load(open(os.path.join(os.environ.get("BFS_OUT", "data"), "nhl_fantasy.json")))
    except Exception:
        return None, {}
    out = {str(p["id"]): p for p in F.get("players", []) if p.get("grp") != "g" and str(p.get("inj") or "").upper() in ("OUT", "INJURY_RESERVE", "SUSPENSION")}
    if not out: return K, {}
    s = S.sdv("nhl_skater_boxscores", f"skater_box_{cur}")
    if s is None: return K, {}
    s = s[s.game_id.astype(str).str[4:6] == "02"].copy()
    if s.empty: return K, {}
    n = lambda c: pd.to_numeric(s[c], errors="coerce").fillna(0)
    s["t"] = pd.to_numeric(s.toi.astype(str).str.split(":").str[0], errors="coerce").fillna(0) + pd.to_numeric(s.toi.astype(str).str.split(":").str[1], errors="coerce").fillna(0) / 60
    s["gs"] = .75 * n("goals") + .625 * n("assists") + .075 * n("shots_on_goal") + .05 * n("blocked_shots") - .075 * n("pim") + .15 * n("plus_minus")
    tg = s.groupby("team_abbrev").game_id.nunique()
    s = s.sort_values("game_date")
    P = s.groupby("player_id").agg(gp=("game_id", "nunique"), g=("gs", "mean"), toi=("t", "mean"), team=("team_abbrev", "last"), n=("player_name", "last"))
    from .advanced import nhl_ids
    look = nhl_ids(); res = {}
    for pid, r in P.iterrows():
        if r.gp < .6 * tg.get(r.team, 99) or r.toi < 12: continue
        e = look(r.n, r.team)
        if not e or str(e) not in out: continue
        fp = out[str(e)]; v = res.setdefault(str(fp.get("tid")), [0.0, []]); v[0] += float(r.g); v[1].append(fp["n"])
    return K, res


CUT = 1.042      # how far a bookmaker's two chances add up past 100% (the middle of 2021-2025 baseball prices from four books)


def home_line(u, kind="spread"):
    """ESPN's line for a game, + = the home team is favored: points ("ALA -7.5"), or for hockey and baseball ("BOS -150") the home team's
    fair chance on the logit scale. None without one."""
    t = str((u.get("odds") or {}).get("line") or "").strip().split()
    if not t: return None
    if t[0].upper() in ("EVEN", "PK"): return 0.0
    try: v = float(t[-1])
    except ValueError: return None
    if kind == "ml":
        if abs(v) < 100: return None      # a puck line or a run line, not a price
        p = min(max((-v / (100 - v) if v < 0 else 100 / (v + 100)) / CUT, .02), .98); v = math.log(p / (1 - p))
    else: v = -v
    return v if t[0] == u["home"].get("ab") else -v if t[0] == u["away"].get("ab") else None


class LineLog:
    """the last line BFS saw before each game started (data/lines.json: sport -> [t, home, away, line]), so the season's record is kept with
    what the page really showed. A game under way or over never changes its line."""
    def __init__(s, sport, season0):
        s.sport = sport; s.f = os.path.join(OUT, "lines.json")
        try: s.all = json.load(open(s.f))
        except (OSError, ValueError): s.all = {}
        s.d = {}; s.near = .2 if sport == "mlb" else .6
        for t, h, a, v in s.all.get(sport, []):
            if t > season0: s.d.setdefault((h, a), []).append([t, v])

    def get(s, h, a, t):
        x = min(s.d.get((h, a), []), key=lambda q: abs(q[0] - t), default=None)
        return x[1] if x and abs(x[0] - t) < s.near else None

    def put(s, h, a, t, v):
        for x in s.d.setdefault((h, a), []):
            if abs(x[0] - t) < s.near: x[:] = [round(t, 3), round(v, 3)]; return
        s.d[h, a].append([round(t, 3), round(v, 3)])

    def save(s):
        s.all[s.sport] = sorted([t, h, a, v] for (h, a), x in s.d.items() for t, v in x); S.dump(s.all, s.f)


def build(sport):
    t0 = time.time()
    cur = current_season(sport)
    M = Model(sport)
    if sport == "nfl":
        g = from_nflverse(cur)
        if g is None: raise RuntimeError("no NFL games")
        ev = []; upcoming = []
        up_rows = g[(g.season == cur) & ~g.done]
        g_done = g[g.done].copy()
    else:
        g = from_sdv(sport, cur); up_rows = None
        g_done = g[g.done].copy()
        ev, ok = espn_window(sport, g_done[g_done.season == cur])
        g_done, upcoming = merge_espn(sport, g_done, ev)
    if sport == "ncaaf" and PARAMS[sport].get("market"):      # the closing lines of this season's finished games
        try: b = S.sdv("espn_cfb_betting", f"betting_{cur}").drop_duplicates("game_id").set_index("game_id").home_team_spread; b.index = b.index.astype(str); g_done["spread"] = -g_done.id.astype(str).str.replace(r"\D", "", regex=True).map(b).astype(float)
        except Exception as e: S.STATS["fail"].append(f"ncaaf lines: {e}")
    g_done = g_done[g_done.margin.notna()].sort_values("t").reset_index(drop=True)
    tnow = now_t()
    cs = g_done[g_done.season == cur]
    # in season: a game this season in the last two weeks, or one coming up in ESPN's next few days
    in_season = len(cs) > 0 and (float(cs.t.max()) > tnow - 14 or (sport != "nfl" and len(upcoming) > 0) or (sport == "nfl" and len(up_rows) > 0))
    season = cur if (in_season or len(cs)) else cur - 1      # between seasons: the last finished one
    cs = g_done[g_done.season == season]
    meta = team_meta(sport, g if sport in ("ncaaf", "nfl") else g_done, season, ev)
    if sport == "nfl": nfl_names(meta)
    # who is ranked: the league's teams (FBS for college football, Division I for college hoops)
    st = S.standings(sport) if sport != "nfl" else {}
    if sport == "ncaaf":
        ranked = sorted(t for t, m in meta.items() if m.get("div") == "fbs")
    elif sport == "ncaam":
        ranked = sorted(set(st) & set(meta)) if len(st) > 300 else sorted(t for t, m in meta.items() if m.get("d1"))
    else:
        ranked = sorted(t for t in meta if ((cs.home == t) | (cs.away == t)).any())
    for t, s_ in st.items():
        if t in meta and s_.get("group"): meta[t]["conf"] = s_["group"]
    # ---- Elo over all history, the ridge ratings now, BFS Power
    # games against schools outside Division I (they appear once or twice a season, so nothing can be learned from them) stay out
    # of the ratings: research/bt_college.py
    minor = np.zeros(len(g_done), bool)
    if M.minor:
        cnt = pd.concat([g_done[["season", "home"]].set_axis(["s", "t"], axis=1), g_done[["season", "away"]].set_axis(["s", "t"], axis=1)]).value_counts()
        few = lambda s_, t: (t not in rk_set) if s_ == season else cnt.get((s_, t), 0) < 12
        rk_set = set(ranked); minor = np.array([few(s_, h) or few(s_, a) for s_, h, a in zip(g_done.season, g_done.home, g_done.away)], bool)
        print(f"{sport}: {int(minor[(g_done.season == season).to_numpy()].sum())} games against schools outside Division I left out of the ratings", flush=True)
    g_fit = g_done[~minor].reset_index(drop=True)
    Xf, Ef, EH, last_s = elo(g_fit, **{k: PARAMS[sport]["elo"][k] for k in ("K", "home", "revert", "mov")})
    Xe = np.zeros(len(g_done)); Xe[~minor] = Xf
    E = elo_now(Ef, last_s, season, PARAMS[sport]["elo"]["revert"])
    asof = tnow if in_season else float(cs.t.max()) + 1
    teams_all = sorted(set(g_fit.home) | set(g_fit.away))
    R, hfa = M.ratings(g_fit, teams_all, asof, season)
    # who is on the team (basketball, baseball): sports/strength.py. Without its data the sport falls back to results alone.
    RO = None
    if M.ro:
        try:
            from .strength import Roster
            RO = Roster(sport, season, g_done, out_now(sport) if in_season else {})
            if not RO.ok: RO = None
        except Exception as e: S.STATS["fail"].append(f"{sport} rosters: {e}"); traceback.print_exc()
        if RO is None: M = Model(sport, roster=False); print(f"{sport}: no roster rating this time", flush=True)
    GA = aux_games(sport, g_done, season) if M.aux else None
    aux = lambda d: (RO.at(d), 0.0) if M.aux_kind == "roster" else M.aux_ratings(GA, teams_all, d, season)
    RA, hfaA = aux(asof); who_on = lambda d: RO.at(d) if RO and M.lw else None
    P_all = M.power(R, E, teams_all, RA, who_on(asof))
    mu = float(np.mean([P_all[t] for t in ranked])) if ranked else 0.0
    P_all = {t: v - mu for t, v in P_all.items()}
    P = {t: P_all[t] for t in ranked}
    played = {}
    for h, a in zip(cs.home, cs.away): played[h] = played.get(h, 0) + 1; played[a] = played.get(a, 0) + 1
    nmed = float(np.median([played.get(t, 0) for t in ranked])) if ranked else 0      # the home edge for a typical game today
    hfaP = M.home_edge(hfa, hfaA, nmed)
    off, de = off_def(g_fit, teams_all, asof, season, M.p["half"], M.p["carry"])
    # ---- the season week by week (ranks 7 days ago, the ratings history for charts)
    start = float(cs.t.min()) if len(cs) else asof
    cps = list(np.arange(start + 7, asof - 1, 7.0)) + [asof]     # weekly, and today
    hist = {t: [] for t in ranked}; snap = {}
    for d in cps:
        Rd, _ = M.ratings(g_fit, teams_all, d, season)
        Ed = elo_at(EH, d, start, PARAMS[sport]["elo"]["revert"])
        Ad, _ = aux(d)
        Pd = M.power(Rd, Ed, ranked, Ad, who_on(d)); mud = float(np.mean(list(Pd.values()))) if Pd else 0.0
        Pd = {t: v - mud for t, v in Pd.items()}; snap[d] = Pd      # 0 = the average team that week, like the rankings themselves
        day = (T0 + pd.Timedelta(days=float(d))).tz_convert(ET).strftime("%Y-%m-%d")
        for t in ranked: hist[t].append([day, r1(Pd[t], 2)])
    def ranks(Pd): return {t: i + 1 for i, t in enumerate(sorted(ranked, key=lambda x: -Pd[x]))}
    rk = ranks(P)
    week_ago = [d for d in cps if d <= asof - 6.5]
    rk7 = ranks(snap[week_ago[-1]]) if week_ago else None
    # ---- walk-forward odds for every finished game this season, and BFS's pick record
    gw = add_rest(g_done.copy())     # g_done is already in time order; the stable sort keeps it (Xe lines up)
    gw["Xe"] = Xe
    LL = LineLog(sport, start - 40) if M.lines and sport not in ("nfl", "ncaaf") else None      # football's lines come with its schedules
    if LL: gw["spread"] = [LL.get(h, a, t) if s_ == season else None for h, a, t, s_ in zip(gw.home, gw.away, gw.t, gw.season)]; gw["spread"] = gw.spread.astype(float)
    idx = np.where(gw.season == season)[0]
    days = np.floor(gw.t.to_numpy()[idx])
    pre = {}; seen = {}; lined = set()
    for d in np.unique(days):
        Rd, hd = M.ratings(g_fit, teams_all, float(d), season)
        Ad, ha = aux(float(d))
        for i in idx[days == d]:
            h_, a_ = gw.home[i], gw.away[i]; n_ = min(seen.get(h_, 0), seen.get(a_, 0)); seen[h_] = seen.get(h_, 0) + 1; seen[a_] = seen.get(a_, 0) + 1
            if minor[i]: pre[i] = M.minor if h_ in rk_set else 1 - M.minor; continue
            x = Rd.get(gw.home[i], 0.0) - Rd.get(gw.away[i], 0.0) + (0 if gw.neutral[i] else hd)
            xa = Ad.get(gw.home[i], 0.0) - Ad.get(gw.away[i], 0.0) + (0 if gw.neutral[i] else ha)
            sp = gw.spread[i] if M.lines and "spread" in gw else float("nan")
            neu = bool(gw.neutral[i]); A_, D_ = RO.game(gw.id[i], h_, a_, float(d)) if RO else (0.0, 0.0)
            # a game with a betting line: the line plus the parts of BFS that add to it (what BFS showed before that game)
            if sp == sp: pre[i] = M.curve(M.prob_line(sp, x, gw.Xe[i], gw.rest_h[i], gw.rest_a[i], xa, A_, D_, neu, n_), month(gw.t[i]), True); lined.add(i)
            elif RO: pre[i] = M.curve(M.prob_roster(x, gw.Xe[i], gw.rest_h[i], gw.rest_a[i], A_, D_, neu, n_, xa if M.aux else 0.0), month(gw.t[i]))
            else: pre[i] = M.prob_raw(x, gw.Xe[i], gw.rest_h[i], gw.rest_a[i], xa, neu, n_)
    games = []; acc = {"all": [0, 0, 0.0, 0.0], "d7": [0, 0, 0.0, 0.0], "d30": [0, 0, 0.0, 0.0], "strong": [0, 0, 0.0, 0.0]}
    rset = set(ranked)
    for i in idx:
        if gw.home[i] not in rset and gw.away[i] not in rset: continue     # college: games with a Division I (FBS) team only
        p = pre[i]; y = gw.margin[i]
        games.append([str(gw.id[i]), r1(gw.t[i], 3), gw.home[i], gw.away[i], r1(gw.hs[i], 0), r1(gw.as_[i], 0), pr(p), int(bool(gw.post[i])), int(bool(gw.neutral[i]))])
        if y == 0: continue
        yy = 1.0 if y > 0 else 0.0
        for k, lim in (("all", 1e9), ("d7", 7), ("d30", 30), ("strong", 1e9 if M.strong(p, i in lined) else -1)):
            if asof - gw.t[i] <= lim:
                a = acc[k]; a[0] += 1; a[1] += int((p > .5) == (yy == 1)); a[2] += -(yy * math.log(max(p, 1e-9)) + (1 - yy) * math.log(max(1 - p, 1e-9))); a[3] += (p - yy) ** 2
    acc = {k: {"n": v[0], "right": v[1], "pct": r1(v[1] / v[0] * 100, 1) if v[0] else None, "ll": r1(v[2] / v[0], 4) if v[0] else None,
               "brier": r1(v[3] / v[0], 4) if v[0] else None} for k, v in acc.items()}
    # ---- the games coming up, with BFS's odds (rest counted from each team's previous game, including other upcoming ones)
    nxt = []
    if sport == "nfl":
        ups = [{"id": r.id, "t": r.t, "home": {"id": r.home}, "away": {"id": r.away}, "neutral": bool(r.neutral), "week": int(r.week),
                "spread": r1(r.spread, 1), "state": "pre"} for r in up_rows.itertuples() if r.t > tnow - 0.2][:32]
    else:
        ups = upcoming
    if ups:
        U = pd.DataFrame([{"t": u["t"], "home": u["home"]["id"], "away": u["away"]["id"], "k": j} for j, u in enumerate(ups)])
        allg = pd.concat([g_done[["t", "home", "away"]].assign(k=-1), U], ignore_index=True)
        allg = add_rest(allg)
        rest = {int(k): (rh, ra) for k, rh, ra in zip(allg.k, allg.rest_h, allg.rest_a) if k >= 0}
        KM, MISS = nhl_missing(cur) if sport == "nhl" and not RO else (None, {})      # without the roster rating: the simpler count of who is out
        for j, u in enumerate(sorted(ups, key=lambda x: x["t"])):
            h, a = u["home"]["id"], u["away"]["id"]; starters = None; has_line = False
            if M.minor and (h in rk_set) != (a in rk_set): p = M.minor if h in rk_set else 1 - M.minor
            elif h not in P_all or a not in P_all: p = None
            else:
                rh, ra = rest[ups.index(u)]
                sp = u.get("spread") if sport == "nfl" else home_line(u, M.lines["kind"]) if M.lines else None
                if LL:
                    if sp is not None and u["state"] == "pre": LL.put(h, a, u["t"], sp)
                    else: sp = LL.get(h, a, u["t"])      # under way, or ESPN shows no line right now: the last one seen before the start
                neu = u.get("neutral", False); n_ = min(played.get(h, 0), played.get(a, 0)); A_ = D_ = 0.0
                X = R.get(h, 0.0) - R.get(a, 0.0) + (0 if neu else hfa); XE = E.get(h, 1500.0) - E.get(a, 1500.0) + (0 if neu else PARAMS[sport]["elo"]["home"])
                if RO: A_, D_, who = RO.ahead(h, a, u["home"].get("sp"), u["away"].get("sp"), u.get("week")); MISS = {**MISS, h: [0.0, who["h"]], a: [0.0, who["a"]]}
                if sp is not None and sp == sp:
                    p = M.curve(M.prob_line(float(sp), X, XE, rh, ra, RA.get(h, 0.0) - RA.get(a, 0.0) + (0 if neu else hfaA) if M.aux_kind == "shots" else 0.0, A_, D_, neu, n_), month(u["t"]), True); has_line = True
                elif RO: p = M.curve(M.prob_roster(X, XE, rh, ra, A_, D_, neu, n_, RA.get(h, 0.0) - RA.get(a, 0.0) + (0 if neu else hfaA) if M.aux else 0.0), month(u["t"]))
                if RO:
                    if D_ and sport == "mlb": starters = {"h": u["home"]["sp"], "a": u["away"]["sp"]}
                elif not has_line: p = M.prob(P_all[h], P_all[a], M.home_edge(hfa, hfaA, n_), neu, rh, ra)
            mh, ma = MISS.get(str(h), [0.0, []]), MISS.get(str(a), [0.0, []])
            if KM and p is not None and not has_line and (mh[0] or ma[0]):      # (a line already knows who is out)
                z = math.log(p / (1 - p)) + KM * (ma[0] - mh[0]); p = 1 / (1 + math.exp(-z))
            row = {"id": str(u["id"]), "t": r1(u["t"], 5), "h": h, "a": a, "p": pr(p), "neu": int(bool(u.get("neutral"))), **({"ln": 1} if has_line else {}), **({"strong": 1} if M.strong(p, has_line) else {})}
            if mh[1] or ma[1]: row["out"] = {"h": mh[1][:6], "a": ma[1][:6]}
            if starters: row["sp"] = starters
            if u.get("date"): row["date"] = u["date"]
            for k in ("note", "tv", "state", "detail", "week", "spread"):
                if u.get(k): row[k] = u[k]
            if u.get("odds") and u["odds"].get("line"): row["line"] = u["odds"]["line"]
            if sport in ("ncaam", "ncaaf"):
                for side, kk in (("home", "rh"), ("away", "ra")):
                    if u[side].get("rank"): row[kk] = u[side]["rank"]
            nxt.append(row)
    if LL: LL.save()
    # ---- the rest of the regular season (for season projections in the stories): pro leagues only
    rest = []
    if in_season and sport in ("nba", "nhl", "mlb", "nfl", "wnba"):
        rr = up_rows if sport == "nfl" else g[(g.season == season) & ~g.done]
        rr = rr[(~rr.post.astype(bool)) & (rr.t > tnow - 0.2) & rr.home.isin(ranked) & rr.away.isin(ranked)]
        done_keys = [(h, a, t) for h, a, t in zip(cs.home, cs.away, cs.t)]
        dk = {}
        for h, a, t in done_keys: dk.setdefault((h, a), []).append(t)
        for r in rr.sort_values("t").itertuples():
            if any(abs(t - r.t) < 0.6 for t in dk.get((r.home, r.away), [])): continue      # finished already (ESPN had it first)
            rest.append([r1(r.t, 4), r.home, r.away, int(bool(r.neutral))])
    # ---- team table
    pyx = PARAMS[sport].get("pyth", 2.0)
    TT = {}; weakest = min(P.values()) if P else 0.0      # how a schedule counts an opponent with no rating of its own
    # records: the pro leagues' standings count only regular-season games (not the playoffs or the in-season cup final);
    # college records include the postseason (bowls, tournaments), as the schools' own records do
    if sport in ("nba", "wnba", "nhl", "mlb", "nfl"):
        keep = ~cs.post.astype(bool)
        if "xs" in cs: keep &= ~cs["xs"].fillna(False).astype(bool)
        cr = cs[keep]
    else: cr = cs
    try: odd = odd_records(json.load(open(os.path.join(OUT, f"{sport}.json"), encoding="utf-8")), season)
    except (OSError, ValueError, KeyError): odd = set()
    for t in ranked:
        m = meta.get(t, {}); rc = record(cr, t, sport)
        opp = list(cs.loc[cs.home == t, "away"]) + list(cs.loc[cs.away == t, "home"])
        sos = float(np.mean([P_all.get(o, weakest) for o in opp])) if opp else None
        pyth = None
        if rc["gp"] and rc["pf"] is not None and rc["pf"] + rc["pa"] > 0:
            pyth = rc["pf"] ** pyx / (rc["pf"] ** pyx + rc["pa"] ** pyx)
        s_ = st.get(t, {})
        if sport in ("ncaam", "ncaaf"):      # only here: the pro leagues' pages leave out the in-season cup finals on purpose
            for d in range(1, LATE + 1) if s_.get("rec") != rc["rec"] else ():
                rb = record(cr[cr.t < asof - d], t, sport)
                if behind(s_.get("rec"), (rc["w"], rc["l"], rc["t"]), (rb["w"], rb["l"], rb["t"]), t in odd): s_ = {**s_, "rec": rc["rec"]}; break
            if in_season and rc["res"] and s_.get("rec") and s_["rec"] != rc["rec"]:
                lg = cr[(cr.home == t) | (cr.away == t)].sort_values("t").iloc[-1]; o = lg.away if lg.home == t else lg.home; ro = record(cr, o, sport)
                if o in st and stuck(s_["rec"], (rc["w"], rc["l"], rc["t"]), rc["res"][-1], (st[o].get("rec"), (ro["w"], ro["l"], ro["t"]))): s_ = {**s_, "rec": rc["rec"]}
        # the league's own standings record wins when the schedule feed disagrees (a suspended game listed twice, an exhibition)
        w_, l_, t_, gp_ = rc["w"], rc["l"], rc["t"], rc["gp"]
        try:
            parts = [int(v) for v in (s_.get("rec") or "").split("-")]
            if len(parts) >= 2:
                if sport == "nhl": w_, l_, t_ = parts[0], parts[1] + (parts[2] if len(parts) > 2 else 0), 0
                else: w_, l_, t_ = parts[0], parts[1], parts[2] if len(parts) > 2 else 0
                gp_ = w_ + l_ + t_
        except ValueError: pass
        TT[t] = {k: v for k, v in {
            "ab": m.get("ab"), "n": m.get("n"), "s": m.get("s"), "c": m.get("c"), "c2": m.get("c2"), "logo": m.get("logo"), "conf": m.get("conf"),
            "P": r1(P[t], 2), "rk": rk[t], "rk7": rk7[t] if rk7 else None, "R": r1(R.get(t), 2), "E": r1(E.get(t, 1500), 0),
            "off": r1(off.get(t), 2), "def": r1(de.get(t), 2), "w": w_, "l": l_, "t": t_, "gp": gp_,
            "rec": s_.get("rec") or rc["rec"], "otl": s_.get("otl"), "l10": rc["l10"],
            "strk": f"W{w_}" if rc["strk"][:1] == "W" and int(rc["strk"][1:]) > w_ > 0 else rc["strk"],      # a vacated win counts in neither the record nor the streak
            "pf": r1(rc["pf"], 2), "pa": r1(rc["pa"], 2), "mov": r1(rc["pf"] - rc["pa"], 2) if rc["gp"] else None,
            "pyth": r1(pyth, 3), "luck": r1(w_ + t_ / 2 - pyth * gp_, 1) if pyth is not None else None, "sos": r1(sos, 2),
            "hist": hist[t]}.items() if v is not None}
    order = sorted(ranked, key=lambda x: -P[x])
    res = PARAMS[sport].get("test", {})
    # a game both teams played that the league leaves out of the standings (the NBA Cup final, the WNBA Commissioner's Cup final): flagged 2, so records,
    # streaks and win counts in stories match the official standings while ratings still learn from the game
    xs = {t: 0 for t in TT}
    for g in games:
        if g[7] == 0:
            for t in (g[2], g[3]):
                if t in xs: xs[t] += 1
    xs = {t: xs[t] - TT[t]["gp"] for t in TT}
    cup = {str(i) for i in cs.loc[cs["xs"].fillna(False).astype(bool), "id"]} if "xs" in cs else set()     # the schedule names the cup final itself; without that, the latest meeting
    for g in sorted(games, key=lambda g: (g[0] in cup, g[1]), reverse=True):
        if g[7] == 0 and (g[8] or sport == "wnba" or g[0] in cup) and xs.get(g[2], 0) > 0 and xs.get(g[3], 0) > 0:
            g[7] = 2; xs[g[2]] -= 1; xs[g[3]] -= 1
    out = {"sport": sport, "label": LABEL[sport], "unit": UNIT[sport], "season": season, "slabel": season_label(sport, season), "state": "in" if in_season else "off",
           "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "asof": r1(asof, 3),
           "model": {"s": M.s, "c": list(M.c), "hfa": r1(hfaP, 3), **({"bend": M.bend} if M.bend else {}),
                     "situ": "nfl" if sport in ("nfl", "ncaaf") else "b2b", "test": res, "w": {"a": M.a, "b": M.b, "k": M.k}, "aux": M.aux_kind, **({"ro": {k: v for k, v in M.ro.items() if k != "coef"}} if M.ro else {}),
                     "rp": {k: M.p[k] for k in ("cap", "win_w", "half", "carry", "lam")}, "elo": {k: PARAMS[sport]["elo"][k] for k in ("K", "home", "revert")},
                     **({"auxp": {k: M.aux[k] for k in ("half", "carry", "lam")}} if M.aux else {}),
                     **({"lines": M.lines} if M.lines else {}), **({"aux_games": int(len(GA))} if GA is not None else {}), **({"extra": PARAMS[sport]["market"]["test"]} if PARAMS[sport].get("market") else
                                                                                   {"extra": PARAMS[sport]["shots"]["test"]} if sport == "nhl" and PARAMS[sport].get("shots") else {})},
           "teams": TT, "order": order, "games": games, "next": nxt, "acc": acc, **({"rest": rest} if rest else {}),
           "src": {"open_data": "sportsdataverse" if sport != "nfl" else "nflverse", "espn_days": len(ev), "fail": S.STATS["fail"][-5:]}}
    if sport in ("ncaam", "ncaaf"):
        polls = S.rankings(sport)
        if polls: out["polls"] = polls
    os.makedirs(OUT, exist_ok=True)
    S.dump(out, os.path.join(OUT, f"{sport}.json"))
    print(f"{sport}: season {season} ({'in season' if in_season else 'off season'}), {len(cs)} games this season, {len(ranked)} teams ranked, "
          f"{len(nxt)} coming up, picks {acc['all']} [{time.time()-t0:.1f}s]", flush=True)
    return out


if __name__ == "__main__":
    bad = []
    for s in (sys.argv[1:] or SPORTS):
        try: build(s)
        except Exception:
            import traceback; traceback.print_exc(); bad.append(s)
    if S.STATS["fail"]: print("source problems:", *S.STATS["fail"][:20], sep="\n  ")
    if bad: print("FAILED:", bad); sys.exit(1)
