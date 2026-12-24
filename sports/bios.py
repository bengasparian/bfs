"""Player facts checked against the leagues' own lists, because ESPN's player records have mistakes in them (a wrong state, a college he
never went to, a team name from years later). Birthplaces: MLB's and the NHL's player lists. NFL colleges: nflverse's player table.
A birthplace nobody confirms is not asked about.
    verify(P)   changes the records of data/people_src.json in place; every record gets "bv": 1 (birthplace confirmed) or 0
"""
import io, re, sys, unicodedata
from . import sources as S

CTRY = {"DOM": "Dominican Republic", "CAN": "Canada", "SWE": "Sweden", "FIN": "Finland", "RUS": "Russia", "CZE": "Czechia", "SVK": "Slovakia", "SUI": "Switzerland", "CHE": "Switzerland",
        "GER": "Germany", "DEU": "Germany", "AUT": "Austria", "LVA": "Latvia", "LAT": "Latvia", "SVN": "Slovenia", "SLO": "Slovenia", "DNK": "Denmark", "DEN": "Denmark", "NOR": "Norway",
        "BLR": "Belarus", "UKR": "Ukraine", "FRA": "France", "GBR": "Great Britain", "KAZ": "Kazakhstan", "LTU": "Lithuania", "EST": "Estonia", "CRO": "Croatia", "HRV": "Croatia",
        "BGR": "Bulgaria", "BUL": "Bulgaria", "ITA": "Italy", "AUS": "Australia", "KOR": "South Korea", "JPN": "Japan", "BRA": "Brazil", "NGA": "Nigeria", "ZAF": "South Africa", "POL": "Poland"}
# a team's name in the year of the draft, where the franchise has another one now: (today's name, last year of the old one, the old name)
WAS = [("Washington Commanders", 2020, "Washington Redskins"), ("Washington Commanders", 2021, "Washington Football Team"), ("Las Vegas Raiders", 1994, "Los Angeles Raiders"), ("Las Vegas Raiders", 2019, "Oakland Raiders"),
       ("Los Angeles Chargers", 2016, "San Diego Chargers"), ("Los Angeles Rams", 1994, "Los Angeles Rams"), ("Los Angeles Rams", 2015, "St. Louis Rams"), ("Tennessee Titans", 1996, "Houston Oilers"),
       ("Tennessee Titans", 1998, "Tennessee Oilers"), ("Oklahoma City Thunder", 2008, "Seattle SuperSonics"), ("Brooklyn Nets", 2011, "New Jersey Nets"), ("Memphis Grizzlies", 2000, "Vancouver Grizzlies"),
       ("Washington Wizards", 1996, "Washington Bullets"), ("Charlotte Hornets", 2002, "Charlotte Hornets"), ("Charlotte Hornets", 2013, "Charlotte Bobcats"), ("New Orleans Pelicans", 2012, "New Orleans Hornets"),
       ("Utah Mammoth", 1995, "Winnipeg Jets"), ("Utah Mammoth", 2013, "Phoenix Coyotes"), ("Utah Mammoth", 2023, "Arizona Coyotes"), ("Utah Mammoth", 2024, "Utah Hockey Club"),
       ("Cleveland Guardians", 2021, "Cleveland Indians"), ("Miami Marlins", 2011, "Florida Marlins"), ("Tampa Bay Rays", 2007, "Tampa Bay Devil Rays"), ("Washington Nationals", 2004, "Montreal Expos")]


def tname(name, y):
    name = re.sub(r"\s+", " ", name or "").strip()
    if name == "Atlanta Thrashers" and y >= 2011: return "Winnipeg Jets"
    if name == "Winnipeg Jets" and 1999 <= y <= 2010: return "Atlanta Thrashers"
    for now, last, was in WAS:
        if name == now and y <= last: return was
    return name


def key(n): return re.sub(r"[^a-z]", "", re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?", "", unicodedata.normalize("NFKD", n or "").encode("ascii", "ignore").decode().lower()))


def place(city, state, country):
    city = re.sub(r"\s+", " ", city or "").strip()
    if not city: return None
    c = CTRY.get(country, country) or ""
    if country in ("USA", "United States", None): return f"{city}, {state}" if state else None
    if c == "Canada" and state: return f"{city}, {state}"
    return f"{city}, {c}" if c else None


def _mlb(P, todo):
    years = sorted({y for k in todo for y, _ in (P[k].get("ts") or [])}) or list(range(2004, 2027)); L = {}
    for y in years:
        for p in S.get_json(f"https://statsapi.mlb.com/api/v1/sports/1/players?season={y}", timeout=60).get("people", []):
            b = place(p.get("birthCity"), p.get("birthStateProvince"), p.get("birthCountry"))
            if b: L.setdefault(key(p.get("fullName")), {})[p.get("birthDate")] = b
    for k in todo:
        m = L.get(key(P[k]["n"])) or {}; b = m.get(P[k].get("dob")) or (next(iter(m.values())) if len(m) == 1 else None)
        P[k]["bv"] = 1 if b else 0
        if b: P[k]["born"] = b


def _nhl(P, todo):
    L = {}
    for p in S.get_json("https://search.d3.nhle.com/api/v1/search/player?culture=en-us&limit=25000&q=*", timeout=120):
        b = place(p.get("birthCity"), p.get("birthStateProvince"), p.get("birthCountry"))
        if b and int(str(p.get("lastSeasonId") or 0)[:4] or 0) >= 2003: L.setdefault(key(p.get("name")), set()).add(b)
    for k in todo:
        m = L.get(key(P[k]["n"])) or set(); P[k]["bv"] = 1 if len(m) == 1 else 0
        if len(m) == 1: P[k]["born"] = next(iter(m))


COL = {"Mississippi": "Ole Miss", "Southern California": "USC", "Central Florida": "UCF", "Louisiana State": "LSU", "Texas Christian": "TCU", "Brigham Young": "BYU", "Southern Methodist": "SMU",
       "Nevada-Las Vegas": "UNLV", "Alabama-Birmingham": "UAB", "Miami": "Miami (FL)", "Texas-El Paso": "UTEP", "Texas-San Antonio": "UTSA"}
def college(c):
    c = re.sub(r"\s+", " ", str(c)).strip().split(";")[-1].strip()          # the last school when he went to several
    return COL.get(c, c)


def _nfl(P, todo):
    import pandas as pd
    d = pd.read_csv(io.BytesIO(S.get("https://github.com/nflverse/nflverse-data/releases/download/players/players.csv", timeout=120)), low_memory=False)
    d = d[d.espn_id.notna() & d.college_name.notna()]; C = {str(int(i)): college(c) for i, c in zip(d.espn_id, d.college_name)}
    for k in todo:
        P[k]["bv"] = 0; c = C.get(k.split(":")[1])
        if c: P[k]["col"] = c
        else: P[k].pop("col", None)


def verify(P):
    for sp, f in (("mlb", _mlb), ("nhl", _nhl), ("nfl", _nfl)):
        todo = [k for k in P if k.startswith(sp + ":") and "bv" not in P[k] and P[k].get("n")]
        if not todo: continue
        try: f(P, todo); print(f"  bios {sp}: {len(todo)} checked, {sum(P[k].get('bv', 0) for k in todo)} birthplaces confirmed", flush=True)
        except Exception as e: print(f"  bios {sp}: {e}", file=sys.stderr)
    return P
