"""The voted award races as they stand today, from the tested models of sports/races.py (called by sports/awards.py).

- which season: the one being played; once its schedule is over the last ladder stays up as final, next to the real winner,
  until a tenth of the next season is played
- the winners after that: sports/award_winners.json (checked by hand), else ESPN's official award list, fetched once the season
  is over; what it finds is kept in data/leaders.json, so next year's models know it without anybody typing it in
"""
import os, json, re, datetime
import numpy as np, pandas as pd
from . import sources as S, races as R, best_season as B

MODEL = json.load(open(os.path.join(R.HERE, "awards_model.json")))
OUT = os.environ.get("BFS_OUT", "data")
FULL = {"nba": 82, "wnba": 44, "ncaam": 31, "nfl": 17, "mlb": 162, "ncaaf": 12, "nhl": 84}      # the NHL plays 84 games from 2026-27
AWARDS = {"nba": [("mvp", "mvp", "MVP"), ("dpoy", "dpoy", "Defensive Player of the Year"), ("roy", "roy", "Rookie of the Year"), ("smoy", "smoy", "Sixth Man of the Year"), ("mip", "mip", "Most Improved Player")],
          "wnba": [("mvp", "mvp", "MVP"), ("dpoy", "dpoy", "Defensive Player of the Year"), ("roy", "roy", "Rookie of the Year")], "ncaam": [("poy", "poy", "Player of the Year")],
          "nfl": [("mvp", "mvp", "MVP"), ("opoy", "opoy", "Offensive Player of the Year"), ("dpoy", "dpoy", "Defensive Player of the Year"), ("oroy", "oroy", "Offensive Rookie of the Year"), ("droy", "droy", "Defensive Rookie of the Year")],
          "nhl": [("hart", "hart", "Hart Trophy"), ("vezina", "vezina", "Vezina Trophy"), ("norris", "norris", "Norris Trophy"), ("calder", "calder", "Calder Trophy")],
          "mlb": [("almvp", "mvp", "AL MVP"), ("nlmvp", "mvp", "NL MVP"), ("alcy", "cy", "AL Cy Young"), ("nlcy", "cy", "NL Cy Young"), ("alroy", "roy", "AL Rookie of the Year"), ("nlroy", "roy", "NL Rookie of the Year")],
          "ncaaf": [("heisman", "heisman", "Heisman Trophy")]}
VOTE = {"poy": "Naismith Trophy"}
WHEN = {.25: "a quarter of the way through", .5: "halfway through", .75: "three quarters of the way through", 1.0: "at the end of"}
LAB = {"gs": "all-round box score", "pts": "scoring", "pm": "plus-minus", "win": "team record", "last": "last season", "srs": "team strength", "prev": "past votes", "blk": "blocks", "stl": "steals", "drb": "defensive rebounds",
       "allow": "team defense", "mn": "minutes", "gp": "games played", "bench": "coming off the bench", "d": "improvement", "dp": "scoring jump", "dm": "bigger role", "qepa": "value per play added up", "qtd": "touchdowns", "qyd": "yards",
       "nyd": "yards from scrimmage", "ntd": "touchdowns", "nlead": "leading the league", "qb": "quarterback", "top": "top-four team", "sk": "sacks", "qbh": "QB hits", "tfl": "tackles for loss", "di": "interceptions", "pd": "passes defended",
       "ff": "forced fumbles", "tk": "tackles", "epa": "expected points added", "yds": "yards", "td": "touchdowns", "scr": "yards from scrimmage", "pick": "draft position", "g": "goals", "gsaa": "goals saved", "goalie": "goalie",
       "svp": "save percentage", "w": "wins", "t": "ice time", "dman": "defenseman", "war": "total value", "bat": "hitting value", "hr": "home runs", "rbi": "runs batted in", "avg": "batting average", "pit": "run prevention",
       "ra": "runs allowed", "fip": "strikeouts, walks and homers", "ip": "innings", "k": "strikeouts", "gw": "team wins in his starts", "hit": "hitter", "qry": "rushing", "eff": "passing efficiency", "def": "defense", "idx": "overall case", "histw": "historic receiving pace", "histr": "historic rushing and receiving pace",
       "htd": "historic touchdown pace", "lead1": "leading the league in yards", "poslead": "yards against the best at his position", "wr": "wide receiver", "nepa": "value per play added up", "hsk": "historic sack pace", "hint": "historic interception pace", "big": "all-round impact plays",
       "qint": "few interceptions", "winq": "team record", "dtd": "defensive touchdowns", "gwin": "goalie wins", "ptg": "points a game", "power": "playing in a major conference", "poll": "his team's poll ranking", "dws": "points saved on defense", "gp1": "games played", "dbest": "beating his own best season"}
MAB = {108: "LAA", 109: "ARI", 110: "BAL", 111: "BOS", 112: "CHC", 113: "CIN", 114: "CLE", 115: "COL", 116: "DET", 117: "HOU", 118: "KC", 119: "LAD", 120: "WSH", 121: "NYM", 133: "ATH", 134: "PIT", 135: "SD", 136: "SEA", 137: "SF",
       138: "STL", 139: "TB", 140: "TEX", 141: "TOR", 142: "MIN", 143: "PHI", 144: "ATL", 145: "CHW", 146: "MIA", 147: "NYY", 158: "MIL"}
NHLA = {"LAK": "LA", "NJD": "NJ", "SJS": "SJ", "TBL": "TB"}
SITE = {"LA": "LAR", "WAS": "WSH"}


def load(n):
    try: return json.load(open(os.path.join(OUT, f"{n}.json")))
    except Exception: return None


def today(): return datetime.datetime.now(datetime.timezone.utc).date()


def season(sp):
    d = today(); return {"nfl": d.year if d.month >= 9 else d.year - 1, "ncaaf": d.year if d.month >= 8 else d.year - 1, "nba": d.year + (d.month >= 10), "nhl": d.year + (d.month >= 10), "ncaam": d.year + (d.month >= 11),
                         "wnba": d.year if d.month >= 5 else d.year - 1, "mlb": d.year if d.month >= 4 else d.year - 1}[sp]


def slab(sp, y): return f"{y - 1}-{str(y)[2:]}" if sp in ("nba", "nhl", "ncaam") else str(y)


# ------------------------------------------------------------------------------------------------------ past seasons
def past(sp, y):
    """a finished season's table: worked out once, then kept in the cache"""
    f = os.path.join(S.CACHE, f"race1_{sp}_{y}.parquet")
    if os.path.exists(f): return pd.read_parquet(f)
    T = R.TABLE[sp](sp, y)
    if T is None: return None
    T = T.drop(columns=[c for c in ("img", "eid") if c in T]); T.to_parquet(f + ".part"); os.replace(f + ".part", f); return T


def newcomers(sp, y):
    """players who are NOT rookies this season, under each league's rule as far as the data can tell"""
    if sp in ("nfl", "ncaaf", "ncaam"): return set()
    T = {x: past(sp, x) for x in range(max({"nba": 2002, "wnba": 2003, "nhl": 2011, "mlb": 2016}[sp], y - {"nba": 14, "wnba": 12, "nhl": 4, "mlb": 10}[sp]), y)}; T = {x: t for x, t in T.items() if t is not None}
    if sp == "nhl":
        s = set().union(*[set(t.index[t.gp > 25]) for t in T.values()]) if T else set()
        return s | (set(T[y - 1].index[T[y - 1].gp >= 6]) & set(T[y - 2].index[T[y - 2].gp >= 6]) if y - 1 in T and y - 2 in T else set())
    if sp == "mlb": a = pd.concat([t[["ab", "ip"]] for t in T.values()]).groupby(level=0).sum(); return set(a.index[(a.ab > 130) | (a.ip > 50)])
    return set().union(*[set(t.index) for t in T.values()])


def too_old(T, y):
    """the Calder is for players under 26 on September 15 before the season. Birthdays come from the team rosters; without one, the age today decides when it can"""
    try: P = json.load(open(os.path.join(OUT, "rosters.json")))["sports"]["nhl"]["players"]
    except Exception: return set()
    lim = f"{y - 1 - 26}-09-15"; B = {}
    for p in P: B.setdefault(R.ikey(p["n"]), []).append(p["dob"] <= lim if p.get("dob") else (p.get("age") or 0) >= 27)
    return {i for i, n in T.n.items() if (b := B.get(R.ikey(n))) and all(b)}


# ---------------------------------------------------------------------------------------------------------- winners
ESPN = {"nba": "basketball/leagues/nba", "wnba": "basketball/leagues/wnba", "nfl": "football/leagues/nfl", "nhl": "hockey/leagues/nhl", "mlb": "baseball/leagues/mlb", "ncaaf": "football/leagues/college-football", "ncaam": "basketball/leagues/mens-college-basketball"}
PAT = {"mvp": r"^(nfl |nba |wnba |ap )?(mvp|most valuable player)$", "dpoy": r"^(nfl |nba |wnba |ap )?defensive player of the year$", "roy": r"^(nba |wnba )?rookie of the year$", "smoy": r"sixth man of the year|^sixth player", "mip": r"most improved player",
       "opoy": r"^(nfl |ap )?offensive player of the year$", "oroy": r"offensive rookie of the year", "droy": r"defensive rookie of the year", "hart": r"^hart ", "vezina": r"^vezina", "norris": r"norris", "calder": r"^calder", "cy": r"cy young", "heisman": r"heisman", "poy": r"naismith"}
AUTO = {}
LATEST = {(sp, k): max(map(int, v)) for sp, A in R.HIST.items() for k, v in A.items()}                 # the history file already covers votes up to here


def learn(old):
    """winners found automatically in earlier runs, and those in ESPN's season records (data/trivia_src.json), join the history"""
    AUTO.update((old or {}).get("auto") or {})
    try:
        J = load("trivia_src") or {}
        for key, s in J.get("seasons", {}).items():
            sp, y = key.split(":")
            for nm, _, a, t in s.get("awards", []): put(sp, y, nm, J["names"].get(f"{sp}:{a}"), J["teams"].get(f"{sp}:{y}:{t}"), a)
    except Exception as e: S.STATS["fail"].append(f"award records: {e}")
    try: W = json.load(open(os.path.join(R.HERE, "award_winners.json")))
    except Exception: W = {}
    for sp in R.HIST:
        for src in (AUTO.get(sp) or {}, W.get(sp) or {}):
            for y, L in src.items():
                for w in L:
                    if w["k"] in R.HIST[sp] and y not in R.HIST[sp][w["k"]]: R.HIST[sp][w["k"]][y] = w["w"]
    return W


def put(sp, y, nm, who, team, aid):
    if not who or sp not in AWARDS: return
    for k, m, n in AWARDS[sp]:
        if not re.search(PAT[m], str(nm).strip().lower()): continue
        if sp == "mlb" and (not team or bool(re.search(r"(Angels|Orioles|Red Sox|White Sox|Guardians|Tigers|Royals|Twins|Yankees|Athletics|Mariners|Rays|Rangers|Blue Jays|Astros)$", team)) != k.startswith("al")): continue
        if int(y) <= LATEST.get((sp, k), 0): return
        if str(y) in R.HIST[sp].get(k, {}): return
        L = AUTO.setdefault(sp, {}).setdefault(str(y), [])
        if not any(w["k"] == k for w in L): L.append({"k": k, "n": n, "w": who, "tm": team, "id": str(aid), "src": ["ESPN"]})


def espn_winners(sp, y):
    if S.OFFLINE: return
    base = f"https://sports.core.api.espn.com/v2/sports/{ESPN[sp]}/seasons/{y}"; g = lambda u: S.get_json(u.replace("http://", "https://"), timeout=30)
    try:
        for it in (g(base + "/awards?limit=60").get("items") or [])[:60]:
            a = g(it["$ref"])
            if not any(re.search(PAT[m], str(a.get("name")).strip().lower()) for _, m, _ in AWARDS[sp]): continue
            for w in a.get("winners") or []:
                p = g(w["athlete"]["$ref"]) if w.get("athlete") else {}; t = g(w["team"]["$ref"]) if w.get("team") else {}
                put(sp, y, a.get("name"), p.get("displayName") or p.get("fullName"), t.get("displayName"), p.get("id"))
    except Exception as e: S.STATS["fail"].append(f"award winners {sp} {y}: {e}")


# ------------------------------------------------------------------------------------------------------------- rows
def line(sp, k, r):
    n = lambda x: f"{int(round(x)):,}"
    if sp in ("nba", "wnba", "ncaam"):
        if k == "dpoy": return f"{r.blk:.1f} blk, {r.stl:.1f} stl, {r.drb:.1f} def. reb, team allows {r.allow:.1f} · team {r.rec}"
        if k == "smoy": return f"{r.pts:.1f} pts in {r.mn:.0f} min, off the bench in {int(r.gp - r.starts)} of {int(r.gp)} · team {r.rec}"
        if k == "mip": return f"{r.pts:.1f} pts a game, {'up' if r.pts >= r.pts0 else 'down'} from {r.pts0:.1f} last season · team {r.rec}"
        return f"{r.pts:.1f} pts, {r.reb:.1f} reb, {r.ast:.1f} ast in {int(r.gp)} games · team {r.rec}"
    if sp == "nfl":
        if k in ("dpoy", "droy"): b = [f"{n(r.tk)} tackles"] + ([f"{r.sk:g} sack{'' if r.sk == 1 else 's'}"] if r.sk else []) + [f"{n(r.tfl)} TFL"] + ([f"{n(r.di)} INT"] if r.di else []) + ([f"{n(r.ff)} FF"] if r.ff else [])
        else:
            b = [f"{n(r.py)} pass yds, {n(r.ptd)} TD, {n(r.int)} INT"] if r.py >= 300 else []
            if r.ry >= 150 or r.pos == "RB": b.append(f"{n(r.ry)} rush yds, {n(r.rtd)} TD")
            if r.cy >= 150: b.append(f"{n(r.rec)} rec, {n(r.cy)} yds, {n(r.ctd)} TD")
            b = ["; ".join(b[:2]) or f"{n(r.yds)} yards, {n(r.td)} TD"]
        return ", ".join(b) + f" · team {r.rcd}"
    if sp == "nhl":
        if r.pos == "G": return f"{r.gsaa:+.1f} goals saved above average, {r.svp:.3f}".replace(" 0.", " .") + f" SV%, {n(r.w)} wins in {n(r.gp)} GP · team {r.rcd}"
        return f"{n(r.g)} G, {n(r.a)} A, {n(r.pts)} PTS" + (f", {int(r.t)}:{int(round(r.t % 1 * 60)) % 60:02d} a night" if k == "norris" else "") + f" in {n(r.gp)} GP · team {r.rcd}"
    if sp == "mlb":
        o = round(r.outs); ip = f"{o // 3}" + (f".{o % 3}" if o % 3 else ""); h = f".{int(round(r.avg * 1000)):03d} AVG, {n(r.hr)} HR, {n(r.rbi)} RBI"; p = f"{r.ra9:.2f} runs allowed per 9, {n(r.pk)} K in {ip} IP"
        return (p if k.endswith("cy") or r.pa < 60 else h + (f"; {p}" if r.ip >= 40 else "")) + f" · team {r.rcd}"
    b = [f"{n(r.py)} pass yds, {n(r.ptd)} TD, {n(r.int)} INT"] if r.py >= 300 else []
    if r.ry >= 200: b.append(f"{n(r.ry)} rush yds, {n(r.rtd)} TD")
    if r.cy >= 200: b.append(f"{n(r.rec)} rec, {n(r.cy)} yds, {n(r.ctd)} TD")
    return "; ".join(b[:2] or [f"{n(r.yds)} yards, {n(r.td)} TD"]) + f" · team {r.rcd}"


def who(sp):
    """how each league's player and team ids turn into the site's: f(id, row) -> dict"""
    D = load(sp) or {}; AB = {t.get("ab"): i for i, t in (D.get("teams") or {}).items()}; good = lambda x: x if isinstance(x, str) and x else None
    if sp in ("nba", "wnba", "ncaam", "ncaaf"): return lambda i, r: {"id": str(int(i)), "n": r.n, "tm": r.ab, "tid": str(int(r.tid)), "img": good(r.get("img")) if sp != "ncaaf" else None}
    if sp == "nfl": return lambda i, r: {"id": i, "eid": str(int(float(r.eid))) if isinstance(r.get("eid"), (str, float, int)) and str(r.eid) not in ("nan", "None", "") else None, "n": r.n, "tm": SITE.get(r.tm, r.tm), "tid": AB.get(SITE.get(r.tm, r.tm)), "pos": r.pos, "img": good(r.get("img"))}
    if sp == "nhl":
        FT, FN = {}, {}
        for p in (load("nhl_fantasy") or {}).get("players") or []: k = R.ikey(p["n"]); FT[k, p.get("tm")] = p; FN.setdefault(k, []).append(p)
        def f(i, r):
            ab = NHLA.get(r.tm, r.tm); k = R.ikey(r.n); p = FT.get((k, ab)) or (FN[k][0] if len(FN.get(k, [])) == 1 else {}); return {"id": p.get("id"), "n": p.get("n") or r.n, "tm": ab, "tid": AB.get(ab), "pos": r.pos}
        return f
    M = {p["i"][1:]: p for p in (load("pr_mlb") or {}).get("players") or [] if p.get("e")}
    def g(i, r):
        p = M.get(str(int(i))) or {}; ab = MAB.get(int(r.tid)); return {"id": p.get("e"), "n": p.get("n") or r.n, "tm": ab, "tid": AB.get(ab)}
    return g


def how(sp, k, m, M, fr):
    w = M["w"]["1.0"]; top = list(dict.fromkeys(LAB[c] for c in sorted((c for c in w if w[c] > .05 and c in LAB and c not in R.FREE), key=lambda c: -w[c])))[:5]; a, b = M["votes"]
    full = f", using the full finishing order of {M['ballots']} of them" if M.get("ballots") else ""
    s = f"BFS studied every vote from {slab(sp, a)} to {slab(sp, b)} and measured what set the winner apart from the other candidates{full}. What counts most at the end of a season: " + ", ".join(top) + "."
    x = {"dpoy": " Box scores see little of shutdown defense, so a corner or a stopper without big numbers can rank too low." if sp in ("nfl", "nba", "wnba") else "", "heisman": " This is the hardest race to call: voters also weigh big moments and storylines no stat sees. BFS settled which stats to use after seeing these seasons, so expect a little less than the test shows.",
         "roy": " Rookie status comes from the games BFS has on file." if sp in ("nba", "wnba", "mlb") else "", "calder": " Rookies must be under 26 on Sept. 15; BFS checks birthdays on the team rosters.", "mip": " Second-year players and veterans of seven or more seasons rarely win it, and a season above a player's own career best counts for more than a bounce back."}.get(m, "")
    q = M.get("imp")
    if q: s += (" On top of that comes " + {"d_adj_rapm": "how much better his team defends with him on the floor, his teammates' part taken out (adjusted plus-minus), which sees the shots nobody takes against him", "adj_rapm": "how much better his team does with him on the floor, his teammates' part taken out (adjusted plus-minus)",
                "bpm": "box plus-minus, one number for everything he does", "v": "the goals he added over the season: the chances his team made and gave up because he was on the ice, plus finishing, passing and the power play", "gs": "goals saved above what an average goalie would have stopped on the same shots",
                "hid": "his hidden impact: how much better his team's passes and runs go with him on the field once everybody's own numbers are taken out"}[q["c"]]
                + f". On {q['n']} past votes, each called without knowing it, the No. 1 was right {q['no1'][1]} times with it and {q['no1'][0]} without{', and the winners were given better chances' if q['no1'][0] == q['no1'][1] else ''}. It counts more as the season goes on.")
    return s + " A win chance is a player's share of all the candidates' strength, and it already includes how much can still change this season." + x + sure(fr)


def sure(fr):
    """how often leaders BFS was this sure about went on to win, over every award"""
    near = min(R.FR, key=lambda f: abs(f - fr)); T = MODEL["cal_test"][str(near)]; n = sum(t[2] for t in T)
    return f" Checked on {n} past votes {WHEN[near]} the season: " + ", ".join(f"leaders BFS gave about {round(a * 100)}% won {round(b * 100)}% of the time" for a, b, _ in T) + "."


IMP = {"d_adj_rapm": "impact on team defense", "adj_rapm": "impact on his team", "bpm": "all-round impact", "v": "impact at both ends", "gs": "goals saved above expected", "hid": "impact beyond his own stats"}


def impact_now(sp, y):
    """{stat: {player: number}} for the season y (sports/races.py bball_impact, sports/pranks.py); {} when it isn't there: the races then run without this step"""
    try:
        if sp in ("nba", "wnba"): return R.bball_impact(sp, y, now=y == season(sp)) or {}
        J = load({"nhl": "prior_nhl", "nfl": "lineup_nfl"}.get(sp, "")) or {}
        if J.get("season") != y: return {}
        if sp == "nhl": return J.get("now") or {}
        from .impact import MIX
        return {"hid": {i: MIX["p"] * p[3] + MIX["r"] * p[4] for i, p in J["p"].items()}}
    except Exception as e: S.STATS["fail"].append(f"award impact {sp}: {type(e).__name__}: {e}"); return {}


def races(sp, W):
    y = season(sp); T = R.TABLE[sp](sp, y, now=True); fr = float((T.drop_duplicates("tid" if "tid" in T else "tm").tg.median()) / FULL[sp]) if T is not None and len(T) else 0
    d = today(); over = {"nfl": d.month in range(1, 9), "ncaaf": d.month in (1, 2, 3, 4, 5, 6, 7) or (d.month == 12 and d.day >= 12), "nba": d.month in range(5, 10) or (d.month == 4 and d.day >= 16), "nhl": d.month in range(5, 10) or (d.month == 4 and d.day >= 20),
                         "ncaam": d.month in range(4, 11), "wnba": d.month >= 10 or d.month < 5, "mlb": d.month >= 10 or d.month < 4}[sp]
    if fr < .1:                                                                  # the new season has barely started: last season's final lists stay
        y -= 1; T = R.TABLE[sp](sp, y); over = True
        if T is None: return []
    fr = 1.0 if over else min(1.0, fr); P = past(sp, y - 1); P2 = past(sp, y - 2) if sp == "nfl" else None; seen = newcomers(sp, y) if any(m in ("roy", "calder") for _, m, _ in AWARDS[sp]) else set()
    if sp == "mlb":
        from .pranks import mlb_names
        big = T.index[(T.pa > 60) | (T.ip > 15)]; N = mlb_names(list(big)); T = T[T.index.isin(big)].assign(n=lambda t: t.index.map(lambda i: N.get(str(i), "")))
    if sp == "nhl": seen = seen | too_old(T, y)
    best = R.bball_past([past(sp, x) for x in range(max(2002, y - 14), y)]) if sp == "nba" else None                # each player's number of seasons and his best one (Most Improved)
    ident = who(sp); out = []; hist = []; I = impact_now(sp, y) if any("imp" in (MODEL[sp].get(m) or {}) for _, m, _ in AWARDS[sp]) else {}
    if not over and fr >= .35:                                                   # where the race stood earlier this season
        for f in np.arange(.25, fr - .04, max(.1, (fr - .25) / 5)):
            t = R.TABLE[sp](sp, y, float(f) if sp == "nfl" else float(f) / fr)
            if t is not None: hist.append((float(f), t.assign(n=T.n.reindex(t.index).fillna("")) if sp == "mlb" else t))
    known = {w["k"]: w for w in (AUTO.get(sp, {}).get(str(y)) or []) + (W.get(sp, {}).get(str(y)) or [])}
    if over and any(k not in known for k, _, _ in AWARDS[sp]):
        espn_winners(sp, y); known = {w["k"]: w for w in (AUTO.get(sp, {}).get(str(y)) or []) + (W.get(sp, {}).get(str(y)) or [])}
    for k, m, name in AWARDS[sp]:
        M = MODEL[sp].get(m)
        if not M: continue
        def cands(t, f):
            t = t.copy()
            if sp == "mlb": t["prev"] = R.won_before(sp, k, y, t.n)
            if m == "mip": t["yrs"] = best.yrs.reindex(t.index).fillna(0); t["best"] = best.best.reindex(t.index)
            c, F = R.CANDS[sp](sp, k, y, t, P, seen, f, **({"P2": P2} if sp == "nfl" else {}))
            if c is None or len(c) < 5: return None, None, None, None
            p, w = R.chances(F.fillna(0), M, f, MODEL.get("cal")); F = F.fillna(0); q = M.get("imp")
            if q and I.get(q["c"]):      # a last step: what he does for his team beyond his own numbers, counted by the share of the season played (research/awards_impact.py)
                from .pranks import nk
                x = R.zfill([I[q["c"]].get(nk(a) if sp in ("nba", "wnba") else str(i) if sp == "nfl" else str(int(i))) for a, i in zip(c.n, c.index)])
                p = pd.Series(R.lift(p.reindex(c.index), x, q["b"] * f), c.index); F = F.assign(_imp=x); w = {**dict(w), "_imp": q["b"] * f}
            return c, F, p, w
        try:
            c, F, p, w = cands(T, fr)
            if c is None: continue
            past_p = [(f, x[2]) for f, x in ((f, cands(t, f)) for f, t in hist) if x[2] is not None]; early = fr < .2; rows = []
            for i in p.sort_values(ascending=False).index[:10]:
                r = c.loc[i]; q = float(p[i]); parts = {}
                if "_imp" in F: parts[IMP[M["imp"]["c"]]] = float(F.at[i, "_imp"] * w["_imp"])
                for a in F.columns:                                              # numbers that say the same thing in words (two ways to look at a team's record) count together
                    if a in LAB and a not in ("idx", "era") and a not in R.FREE - {"prev"}: parts[LAB[a]] = parts.get(LAB[a], 0) + float(F.at[i, a] * w[a])
                parts = sorted(parts.items(), key=lambda x: -x[1])
                x = {**ident(i, r), "gp": int(r.gp if "gp" in c else r.gb or r.pg), "line": line(sp, k, r), "dv": "early" if early else ("99%+" if q >= .99 else f"{q * 100:.0f}%" if q >= .01 else "<1%"), "why": [a for a, v in parts[:3] if v > .25]}
                if not early: x["p"] = round(q, 4); x["h"] = [[round(f, 2), round(float(pp.get(i, 0)), 3)] for f, pp in past_p] + [[round(fr, 2), round(q, 3)]]
                rows.append(x)
            near = min(R.FR, key=lambda f: abs(f - fr)); t = M["test"][str(near)]; b = t["seasons"]; mv = VOTE.get(m, name if sp != "mlb" else {"mvp": "MVP", "cy": "Cy Young", "roy": "Rookie of the Year"}[m])
            acc = (f"Tested {WHEN[near]} the {slab(sp, b[0])} to {slab(sp, b[1])} seasons, knowing only earlier votes: its No. 1 went on to win the {mv} in {t['no1']} of {t['n']}{' votes (both leagues)' if sp == 'mlb' else ''}, and the winner was in its top 3 in {t['top3']} of {t['n']}.")
            won = known.get(k)
            if over and not won and R._raw(sp, k, y): nm = R._raw(sp, k, y)[0]; won = {"k": k, "n": name, "w": nm, "tm": next((x["tm"] for x in rows if R.key(x["n"]) == R.key(nm)), None)}
            out.append({"k": k, "n": f"{name} race", "season": slab(sp, y), "rows": rows, "score": "Win chance", "final": over, "won": won if over else None, "acc": acc, "how": how(sp, k, m, M, fr), "fr": round(fr, 3),
                        **({"note": "Too early for win chances: they start once a fifth of the season is played."} if early else {})})
        except Exception as e: S.STATS["fail"].append(f"race {sp} {k}: {type(e).__name__}: {e}")
    if fr >= .3:
        try: out.append(best_list(sp, y, T, fr, over, ident))
        except Exception as e: S.STATS["fail"].append(f"best season {sp}: {type(e).__name__}: {e}")
    out = [a for a in out if a]; return sorted(out, key=lambda a: (out.index(a) if a["k"] != "best" else .5))      # right after the first award


def best_list(sp, y, T, fr, over, ident):
    """the greatest seasons being played, next to the races voters decide (sports/best_season.py)"""
    H = B.REF.get(sp) or {}
    if not H: return None
    end = max(h["years"][1] for g, h in H.items() if g != "check"); full = 82 if sp == "nhl" else FULL[sp]; big = {"nfl": "MVP or Offensive Player of the Year", "nhl": "the Hart, Vezina or Norris", "mlb": "an MVP or a Cy Young", "ncaaf": "the Heisman", "ncaam": "the Naismith"}.get(sp, "MVP")
    L = B.rank(sp, T, full, [t for t in (past(sp, x) for x in range(end + 1, y)) if t is not None])[:10]; rows = []
    for i, v, g, place, n, y0 in L:
        r = T.loc[i]; nm = B.SPEC[sp][g][0]; k = {"WR": "opoy", "TE": "opoy", "RB": "opoy", "QB": "mvp", "D": "norris", "G": "vezina", "F": "hart", "P": "alcy" if sp == "mlb" else "mvp", "B": "almvp"}[g]
        rows.append({**ident(i, r), "gp": int(r.gp if "gp" in T else r.gb or r.pg), "line": line(sp, k, r), "s": round(v, 2), "place": place, "grp": nm, "since": y0, "dv": f"{v:+.1f}"})
    if not rows: return None
    c = H["check"]
    how = ("This list ignores votes, team records and what usually wins awards. Every player is measured against the best at his own position: half on how far his numbers, at a full-season pace, stand above an ordinary top season there in every year on file, and half on how far they stand above this year's others. "
           + "That way a receiver and a quarterback can be compared." * (sp in ("nfl", "ncaaf")) + " A pace kept up for fewer games counts for a little less. The grade is in standard deviations, the usual gap between top players at a position: 0 is an ordinary top season there, +1 is clearly better, +3 is one of the best on record.")
    return {"k": "best", "n": "Best Season", "season": slab(sp, y), "rows": rows, "score": "Grade: 0 is an ordinary top season at his position, +3 one of the best on record", "final": over, "won": None, "fr": round(fr, 3), "how": how,
            "acc": f"Who is having the greatest season, whatever the voters do. Over the last {c[1]} seasons its No. 1 also won {big} {c[0]} times."}
