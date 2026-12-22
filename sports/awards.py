"""BFS award races (added to data/leaders.json by sports/leaders.py).

- Voted awards (MVPs, Heisman, Cy Young, rookies, defenders...): sports/awards_live.py, one tested model for all of them
- Awards decided by one statistic, shown exactly: the Art Ross (points), the Rocket Richard (goals) and each soccer league's
  Golden Boot (goals, with the pace over a full season)
- Winners with no race on the site (coaches, position awards): sports/award_winners.json
This file also holds small helpers other parts of the pipeline use (NFL weekly file, ids, name keys).
"""
import os, json, datetime, unicodedata, re
import numpy as np, pandas as pd
from . import sources as S

OUT = os.environ.get("BFS_OUT", "data")
HERE = os.path.dirname(os.path.abspath(__file__))
NFLV = "https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_{y}.parquet"
NFL_AB = {"LA": "LAR", "WAS": "WSH"}                                  # nflverse -> ESPN team abbreviations
NHL_AB = {"LAK": "LA", "NJD": "NJ", "SJS": "SJ", "TBL": "TB"}        # NHL API -> ESPN
SOC_GAMES = {"epl": 38, "laliga": 38, "seriea": 38, "bund": 34, "ligue1": 34, "mls": 34}


def today():
    return datetime.datetime.now(datetime.timezone.utc).date()


def load(name):
    try: return json.load(open(os.path.join(OUT, f"{name}.json")))
    except Exception: return None


def key(n):
    n = unicodedata.normalize("NFKD", str(n)).encode("ascii", "ignore").decode().lower()
    n = re.sub(r"\b(jr|sr|ii|iii|iv)\b", "", n)
    return re.sub(r"[^a-z]", "", n)


def r1(x, k=1):
    return None if x is None or x != x else round(float(x), k)


def rec(w, l, t=0):
    return f"{int(w)}-{int(l)}" + (f"-{int(t)}" if t else "")


# --------------------------------------------------------------------------------------------------------------- NFL
def nfl_season():
    d = today(); return d.year if d.month >= 9 else d.year - 1


def nfl_week_file(y):
    os.makedirs(S.CACHE, exist_ok=True); f = os.path.join(S.CACHE, f"nflv_stats_player_week_{y}.parquet")
    if not S.OFFLINE:
        try:
            b = S.get(NFLV.format(y=y), timeout=180); tmp = f + ".part"; open(tmp, "wb").write(b); os.replace(tmp, f)
        except Exception as e:
            S.STATS["fail"].append(f"nflverse week stats {y}: {e}")
    return pd.read_parquet(f) if os.path.exists(f) else None


def nfl_espn_ids():
    """nflverse's player table: NFL (gsis) id -> ESPN id, so award rows can open ESPN-based player profiles"""
    f = os.path.join(S.CACHE, "nflv_players.csv")
    if not S.OFFLINE:
        try:
            b = S.get("https://github.com/nflverse/nflverse-data/releases/download/players/players.csv", timeout=180); open(f + ".part", "wb").write(b); os.replace(f + ".part", f)
        except Exception as e:
            S.STATS["fail"].append(f"nflverse players: {e}")
    try:
        P = pd.read_csv(f, usecols=["gsis_id", "espn_id"], dtype=str).dropna()
        return {g: str(int(float(e))) for g, e in zip(P.gsis_id, P.espn_id) if str(e).replace(".0", "").isdigit()}
    except Exception:
        return {}


# --------------------------------------------------------------------------------------------------------------- NHL
def nhl_season():
    d = today(); return d.year + 1 if d.month >= 9 else d.year


def nhl():
    y = nhl_season()
    s = S.sdv("nhl_skater_boxscores", f"skater_box_{y}"); g = S.sdv("nhl_goalie_boxscores", f"goalie_box_{y}")
    if s is None or g is None or s.empty: return []
    reg = lambda x: x[x.game_id.astype(str).str[4:6] == "02"]
    s, g = reg(s), reg(g)
    if s.empty: return []
    dec = g[g.decision.isin(["W", "L", "O"])].groupby(["team_abbrev", "game_id"]).decision.first().reset_index()
    tp = dec.groupby("team_abbrev").decision.apply(lambda x: ((x == "W").sum() * 2 + (x == "O").sum()) / (2 * len(x))).to_dict()
    tr = dec.groupby("team_abbrev").decision.apply(lambda x: rec((x == "W").sum(), (x == "L").sum(), (x == "O").sum())).to_dict()
    tg = max(dec.groupby("team_abbrev").size().max(), 1)
    s = s.assign(t=pd.to_numeric(s.toi.astype(str).str.split(":").str[0], errors="coerce") + pd.to_numeric(s.toi.astype(str).str.split(":").str[1], errors="coerce") / 60)
    sk = s.groupby("player_id").agg(n=("player_name", "last"), team=("team_abbrev", "last"), pos=("position", "last"), gp=("game_id", "nunique"),
                                   pts=("points", "sum"), g=("goals", "sum"), a=("assists", "sum"), pm=("plus_minus", "sum"), t=("t", "mean")).reset_index()
    sv = g.saves.sum() / max(1, g.shots_against.sum())
    go = g.groupby("player_id").agg(n=("player_name", "last"), team=("team_abbrev", "last"), gp=("game_id", "nunique"), sa=("shots_against", "sum"),
                                   ga=("goals_against", "sum"), sav=("saves", "sum")).reset_index()
    go["gsaa"] = go.sa * (1 - sv) - go.ga
    for x in (sk, go): x["win"] = x.team.map(tp)
    # the NHL's box scores give "C. McDavid": the full name and ESPN id come from BFS's NHL fantasy list (same team, initial and last name)
    F = load("nhl_fantasy") or {}; FT, FN = {}, {}
    ik = lambda n: (key(str(n).split(" ")[0])[:1], key(" ".join(str(n).split(" ")[1:])))
    for p in F.get("players") or []:
        FT[(ik(p["n"]), p.get("tm"))] = p; FN.setdefault(ik(p["n"]), []).append(p)
    TM = {t.get("ab"): tid for tid, t in ((load("nhl") or {}).get("teams") or {}).items()}

    def base(r):
        ab = NHL_AB.get(r.team, r.team); k_ = ik(r.n); p = FT.get((k_, ab)) or (FN[k_][0] if len(FN.get(k_, [])) == 1 else None)
        return {"id": p["id"] if p else None, "n": p["n"] if p else r.n, "tm": ab, "tid": TM.get(ab), "gp": int(r.gp)}

    out = []
    by = lambda c, t: sk[sk.gp > 0].sort_values([c, t, "gp"], ascending=[False, False, True]).head(10)
    rows = [{**base(r), "line": f"{int(r.g)} G, {int(r.a)} A in {int(r.gp)} GP", "dv": str(int(r.pts))} for r in by("pts", "g").itertuples()]
    out.append({"k": "artross", "n": "Art Ross Trophy (points)", "season": f"{y - 1}-{str(y)[2:]}", "rows": rows, "score": "Points",
                "how": "The Art Ross goes to the player with the most points. Ties go to the player with more goals."})
    rows = [{**base(r), "line": f"{int(r.a)} A, {int(r.pts)} PTS in {int(r.gp)} GP", "dv": str(int(r.g))} for r in by("g", "pts").itertuples()]
    out.append({"k": "richard", "n": "Rocket Richard Trophy (goals)", "season": f"{y - 1}-{str(y)[2:]}", "rows": rows, "score": "Goals",
                "how": "The Maurice \"Rocket\" Richard Trophy goes to the NHL's top goal scorer."})
    return out


# --------------------------------------------------------------------------------------------------------------- soccer
def golden_boot(lg, X):
    """the Golden Boot race from ESPN's scoring leaders, with each player's pace over a full season"""
    cats = {c.get("k"): c for c in X.get("cats") or []}
    gl = cats.get("goalsLeaders") or next((c for c in X.get("cats") or [] if (c.get("n") or "").lower() == "goals"), None)
    if not gl: return []
    ast = {r["id"]: r.get("v") for c in X.get("cats") or [] if (c.get("n") or "").lower() == "assists" for r in c["rows"]}
    D = load(lg) or {}; T = D.get("teams") or {}; full = SOC_GAMES.get(lg)
    rows = []; done = bool(full) and T and all((t.get("gp") or 0) >= full for t in T.values())
    for r in gl["rows"][:10]:
        g = r.get("v") or 0; t = T.get(str(r.get("tid"))) or {}; tgp = t.get("gp") or 0
        bits = [f"{int(r['gp'])} apps" if r.get("gp") else None, f"{int(ast[r['id']])} assists" if ast.get(r["id"]) is not None else None]
        pace = round(g * full / tgp) if full and tgp and not done else None
        if pace is not None and tgp < full: bits.append(f"on pace for {pace}")
        rows.append({"id": r["id"], "n": r["n"], "tm": r.get("tm"), "tid": r.get("tid"), "line": " · ".join(b for b in bits if b), "dv": str(int(g))})
    if not rows: return []
    nm = {"ucl": "Champions League top scorer"}.get(lg, "Golden Boot race")
    m = re.search(r"\d{4}(-\d{2})?", str(X.get("season") or ""))
    return [{"k": "boot", "n": nm, "season": m.group(0) if m else None, "rows": rows, "score": "Goals", "final": done,
             "how": "Most goals wins; the pace is goals so far × the league's full schedule ÷ the team's games played." if full else "Most goals in the competition."}]


def rest(sp, A, W):
    """winners of the season on show that have no race of their own"""
    if not A or not A[0]["final"]: return []
    y = {"nba": 5, "nhl": 5, "ncaam": 5}.get(sp); lab = A[0]["season"]; y = str(int(lab[:4]) + 1) if y else lab; got = {a["k"] for a in A}
    TM = {t.get("ab"): i for i, t in ((load(sp) or {}).get("teams") or {}).items()}
    L = [{**w, "tid": TM.get(w.get("tm"))} for w in (W.get(sp) or {}).get(y, []) if w["k"] not in got]
    return [{"k": "won", "n": f"{lab} award winners", "season": lab, "final": True, "winners": L}] if L else []


def add(res_, old=None):
    """put every award race into leaders.json's sports (keeps the last good races of a sport if it fails)"""
    from . import awards_live as AL
    old = old or {}; was = old.get("sports") or {}; W = AL.learn(old)
    for sp in AL.AWARDS:
        try: A = AL.races(sp, W)
        except Exception as e: S.STATS["fail"].append(f"awards {sp}: {type(e).__name__}: {e}"); A = []
        if not A: A = [a for a in (was.get(sp) or {}).get("awards") or [] if a.get("k") not in ("artross", "richard", "won")]
        if sp == "nhl":
            try: A = A[:1] + nhl() + A[1:]
            except Exception as e: S.STATS["fail"].append(f"awards nhl leaders: {e}")
        A = A + rest(sp, A, W)
        if A: res_["sports"].setdefault(sp, {"cats": []})["awards"] = A
    for lg, X in list(res_["sports"].items()):
        if lg in SOC_GAMES or lg == "ucl":
            try:
                A = golden_boot(lg, X)
                if A: X["awards"] = A
            except Exception as e: S.STATS["fail"].append(f"awards {lg}: {e}")
    if AL.AUTO: res_["auto"] = AL.AUTO
