"""BFS stat leaders and award races for every sport (data/leaders.json).

Leaders: ESPN's league leaders (top 10 in each category) for the NBA, WNBA, NHL, MLB, NFL, college football and college
basketball, and each soccer league's scoring and assist leaders.
Award races come from sports/awards.py.
    python -m sports.leaders
"""
import os, json, datetime, math, re
from . import sources as S
from .qualified import BOX, boards

OUT = os.environ.get("BFS_OUT", "data")
V3 = {"nba": "basketball/nba", "wnba": "basketball/wnba", "nhl": "hockey/nhl", "mlb": "baseball/mlb", "nfl": "football/nfl",
      "ncaaf": "football/college-football", "ncaam": "basketball/mens-college-basketball"}
SOC = {"epl": "eng.1", "laliga": "esp.1", "bund": "ger.1", "seriea": "ita.1", "ligue1": "fra.1", "mls": "usa.1", "ucl": "uefa.champions"}
HERE = os.path.dirname(os.path.abspath(__file__))


def num(x):
    try: v = float(x); return v if math.isfinite(v) else None
    except Exception: return None


def team_of(x, a, sport=None):
    t = x.get("team") or a.get("team") or {}
    ab = t.get("abbreviation")
    if sport == "nfl": return {"tm": ab, "tid": {"WSH": "WAS", "LAR": "LA"}.get(ab, ab)}   # BFS's NFL team pages are keyed by nflverse abbreviation
    return {"tm": ab, "tid": str(t.get("id") or "") or None}


# ESPN's lists with no minimum at all (a man with one good evening "leads"), or a number nobody can explain
DROP = {"PER", "foulsPerGame", "NBARating", "quarterbackRating"}
COUNT = {"points", "doubleDouble"}
NAMES = {"3PointPct": "3-Point Percentage", "FreeThrowPct": "Free Throw Percentage", "3PointsMadePerGame": "3-Pointers Made Per Game"}
RATE3 = {"AVG", "OBP", "SLG", "OPS"}; RATE2 = {"ERA", "WHIP"}


def show(v, dv, ab):
    """ESPN's display value, unless it is a whole stat line (MLB gives "179-567, 42 HR, ..."): then the number itself"""
    if v is not None and ab in ("SACK", "PTS", "DBLDBL") and (ab == "SACK" or float(v).is_integer()): return str(int(v)) if float(v).is_integer() else f"{v:.1f}"      # half sacks stay halves, counts have no decimals
    if dv and len(str(dv)) <= 9: return dv
    if v is None: return dv
    if ab in RATE3: return f"{v:.3f}".lstrip("0") if v < 1 else f"{v:.3f}"
    if ab in RATE2: return f"{v:.2f}"
    return str(int(v)) if float(v).is_integer() else f"{v:.1f}"


def v3_leaders(sport):
    js = S.get_json(f"https://site.api.espn.com/apis/site/v3/sports/{V3[sport]}/leaders", timeout=120)
    L = js.get("leaders")
    cats = L.get("categories") if isinstance(L, dict) else L if isinstance(L, list) else []
    season = (js.get("requestedSeason") or js.get("currentSeason") or {}).get("displayName")
    out = []; Q = {}
    if sport in BOX:                                      # basketball: counted from the box scores, with the league's own minimums
        yr = num((js.get("requestedSeason") or js.get("currentSeason") or {}).get("year"))
        try: Q = boards(sport, int(yr), now=True) if yr else {}
        except Exception as e: S.STATS["fail"].append(f"qualified {sport}: {e}")
    for c in (cats or [])[:18]:
        k = c.get("name")
        if k in DROP: continue
        if sport == "mlb" and c.get("abbreviation") == "OBA": continue   # ESPN's list has no innings minimum (a 1-inning pitcher "leads")
        rows = [] if len(Q.get(k) or []) < 5 else [{"id": i, "n": n, "tm": ab, "tid": tid, "pos": pos, "v": v, "dv": f"{v:.1f}"} for i, tid, ab, pos, n, v in Q[k]]
        for x in [] if rows else (c.get("leaders") or [])[:10]:
            a = x.get("athlete") or {}
            if not a.get("id"): continue
            rows.append({"id": str(a["id"]), "n": re.sub(r"\s+ESPN\s+", " ", a.get("displayName") or ""), **team_of(x, a, sport), "pos": (a.get("position") or {}).get("abbreviation"),
                         "v": num(x.get("value")), "dv": show(num(x.get("value")), x.get("displayValue"), c.get("abbreviation"))})
        if k in ("3PointPct", "FreeThrowPct", "fieldGoalPercentage") and rows and max(r["v"] or 0 for r in rows) <= 1.0001:      # a share, not a percentage
            for r in rows: r["v"] = round(100 * (r["v"] or 0), 2); r["dv"] = f"{r['v']:.1f}"
        if rows: out.append({"k": k, "n": NAMES.get(k) or c.get("displayName") or k, "ab": c.get("abbreviation"), "rows": rows})
    return {"season": season, "cats": out}


def soccer_leaders(lg):
    js = S.get_json(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{SOC[lg]}/statistics", timeout=90)
    out = []
    for c in (js.get("stats") or [])[:6]:
        rows = []
        for x in (c.get("leaders") or [])[:10]:
            a = x.get("athlete") or {}
            if not a.get("id"): continue
            st = {s.get("name"): num(s.get("value")) for s in (a.get("statistics") or []) if s.get("name")}
            rows.append({"id": str(a["id"]), "n": a.get("displayName"), **team_of(x, a), "v": num(x.get("value")),
                         "dv": str(int(num(x.get("value")) or 0)) if num(x.get("value")) is not None else x.get("displayValue"),
                         "gp": st.get("appearances"), "g": st.get("totalGoals"), "a": st.get("goalAssists")})
        if rows: out.append({"k": c.get("name"), "n": c.get("displayName") or c.get("name"), "ab": c.get("abbreviation"), "rows": rows})
    return {"season": ((js.get("season") or {}).get("displayName")), "cats": out}


def build():
    res = {"at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "sports": {}}
    try: was = json.load(open(os.path.join(OUT, "leaders.json"))); old = was.get("sports", {})
    except Exception: was = {}; old = {}
    if S.OFFLINE: res["sports"] = old
    else:
        for sp in V3:
            try: res["sports"][sp] = v3_leaders(sp)
            except Exception as e:
                S.STATS["fail"].append(f"leaders {sp}: {e}")
                if sp in old: res["sports"][sp] = old[sp]
        for lg in SOC:
            try: res["sports"][lg] = soccer_leaders(lg)
            except Exception as e:
                S.STATS["fail"].append(f"leaders {lg}: {e}")
                if lg in old: res["sports"][lg] = old[lg]
    from . import awards
    awards.add(res, was)
    S.dump(res, os.path.join(OUT, "leaders.json"))
    print("leaders:", {k: (len(v.get("cats", [])), len(v.get("awards", []))) for k, v in res["sports"].items()}, "failures:", S.STATS["fail"][:6])
    from . import advanced
    try: advanced.build()
    except Exception as e: print("advanced stats failed:", e)


if __name__ == "__main__":
    build()
