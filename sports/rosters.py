"""Current rosters for the BFS player games (Guess the Player's "current players" mode and the Daily Grid), from ESPN's team
roster pages: every rostered player's team, position, jersey number, age, height and college. Written to data/rosters.json,
once a day (rosters change, but not by the minute). Conferences and divisions are the leagues' current alignments (below).
    python -m sports.rosters
"""
import os, json, time, datetime
from concurrent.futures import ThreadPoolExecutor
from . import sources as S

OUT = os.environ.get("BFS_OUT", "data")
SITE = "https://site.api.espn.com/apis/site/v2/sports/"
PATH = {"nfl": "football/nfl", "nba": "basketball/nba", "nhl": "hockey/nhl", "mlb": "baseball/mlb"}

# current alignments (2026): conference, division, by ESPN team abbreviation
ALIGN = {
 "nfl": {**{t: ("AFC", "AFC East") for t in ("BUF", "MIA", "NE", "NYJ")}, **{t: ("AFC", "AFC North") for t in ("BAL", "CIN", "CLE", "PIT")},
         **{t: ("AFC", "AFC South") for t in ("HOU", "IND", "JAX", "TEN")}, **{t: ("AFC", "AFC West") for t in ("DEN", "KC", "LV", "LAC")},
         **{t: ("NFC", "NFC East") for t in ("DAL", "NYG", "PHI", "WSH")}, **{t: ("NFC", "NFC North") for t in ("CHI", "DET", "GB", "MIN")},
         **{t: ("NFC", "NFC South") for t in ("ATL", "CAR", "NO", "TB")}, **{t: ("NFC", "NFC West") for t in ("ARI", "LAR", "SF", "SEA")}},
 "nba": {**{t: ("East", "Atlantic") for t in ("BOS", "BKN", "NY", "PHI", "TOR")}, **{t: ("East", "Central") for t in ("CHI", "CLE", "DET", "IND", "MIL")},
         **{t: ("East", "Southeast") for t in ("ATL", "CHA", "MIA", "ORL", "WSH")}, **{t: ("West", "Northwest") for t in ("DEN", "MIN", "OKC", "POR", "UTAH")},
         **{t: ("West", "Pacific") for t in ("GS", "LAC", "LAL", "PHX", "SAC")}, **{t: ("West", "Southwest") for t in ("DAL", "HOU", "MEM", "NO", "SA")}},
 "nhl": {**{t: ("East", "Atlantic") for t in ("BOS", "BUF", "DET", "FLA", "MTL", "OTT", "TB", "TOR")},
         **{t: ("East", "Metropolitan") for t in ("CAR", "CBJ", "NJ", "NYI", "NYR", "PHI", "PIT", "WSH")},
         **{t: ("West", "Central") for t in ("CHI", "COL", "DAL", "MIN", "NSH", "STL", "UTA", "UTAH", "WPG")},
         **{t: ("West", "Pacific") for t in ("ANA", "CGY", "EDM", "LA", "SJ", "SEA", "VAN", "VGK")}},
 "mlb": {**{t: ("AL", "AL East") for t in ("BAL", "BOS", "NYY", "TB", "TOR")}, **{t: ("AL", "AL Central") for t in ("CHW", "CLE", "DET", "KC", "MIN")},
         **{t: ("AL", "AL West") for t in ("ATH", "HOU", "LAA", "SEA", "TEX")}, **{t: ("NL", "NL East") for t in ("ATL", "MIA", "NYM", "PHI", "WSH")},
         **{t: ("NL", "NL Central") for t in ("CHC", "CIN", "MIL", "PIT", "STL")}, **{t: ("NL", "NL West") for t in ("ARI", "COL", "LAD", "SD", "SF")}},
}
ALIGN["mlb"]["OAK"] = ALIGN["mlb"]["ATH"]


def teams(sp):
    j = S.get_json(f"{SITE}{PATH[sp]}/teams?limit=50", timeout=40)
    out = []
    for t in j["sports"][0]["leagues"][0]["teams"]:
        t = t["team"]; out.append({"id": t["id"], "ab": t["abbreviation"], "n": t["displayName"], "s": t.get("shortDisplayName") or t.get("name"),
                                   "logo": ((t.get("logos") or [{}])[0]).get("href")})
    return out


def roster(sp, tm):
    j = S.get_json(f"{SITE}{PATH[sp]}/teams/{tm['id']}/roster", timeout=40)
    items = []
    for a in j.get("athletes") or []:
        if isinstance(a, dict) and "items" in a: items += a["items"]       # NFL and MLB group the roster (offense, pitchers...)
        else: items.append(a)
    out = []
    for a in items:
        p = {"id": a.get("id"), "n": a.get("fullName") or a.get("displayName"), "tm": tm["ab"], "pos": (a.get("position") or {}).get("abbreviation")}
        if a.get("jersey") not in (None, ""): p["jer"] = a["jersey"]
        if a.get("age"): p["age"] = int(a["age"])
        if a.get("dateOfBirth"): p["dob"] = str(a["dateOfBirth"])[:10]                    # (the Calder Trophy has an age limit)
        if a.get("displayHeight"): p["ht"] = a["displayHeight"]
        if a.get("height"): p["hti"] = float(a["height"])
        c = a.get("college") or {}
        if c.get("name"): p["col"] = c["name"]
        bp = a.get("birthPlace") or {}
        if bp.get("country"): p["ctry"] = bp["country"]
        hs = (a.get("headshot") or {}).get("href")
        if hs: p["hs"] = hs
        if p["id"] and p["n"]: out.append(p)
    return out


def build():
    out = {"made": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "sports": {}}
    path = os.path.join(OUT, "rosters.json")
    try: old = json.load(open(path))
    except Exception: old = {}
    try:                                    # once a day is enough
        age = datetime.datetime.now(datetime.timezone.utc) - datetime.datetime.fromisoformat(old["made"])
        if age.total_seconds() < 20 * 3600 and len(old.get("sports", {})) == len(PATH) and not os.environ.get("BFS_FORCE"): print("  rosters: fresh"); return
    except Exception: pass
    for sp in PATH:
        try:
            T = teams(sp)
            with ThreadPoolExecutor(6) as ex: R = list(ex.map(lambda t: roster(sp, t), T))
            players = [p for L in R for p in L]
            if len(players) < 200: raise RuntimeError(f"only {len(players)} players")
            al = ALIGN.get(sp, {})
            out["sports"][sp] = {"teams": {t["ab"]: {"n": t["n"], "s": t["s"], "logo": t["logo"], "conf": al.get(t["ab"], (None, None))[0], "div": al.get(t["ab"], (None, None))[1]} for t in T},
                                 "players": players}
            miss = [t["ab"] for t in T if t["ab"] not in al]
            print(f"  rosters {sp}: {len(T)} teams, {len(players)} players" + (f" (no alignment for {miss})" if miss else ""), flush=True)
        except Exception as e:
            print(f"  rosters {sp}: {e}", flush=True)
            if sp in (old.get("sports") or {}): out["sports"][sp] = old["sports"][sp]      # keep yesterday's
    S.dump(out, path)


if __name__ == "__main__":
    build()
