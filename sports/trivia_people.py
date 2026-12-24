"""All-time player facts for the BFS trivia games: Guess the Player, Higher or Lower and new Trivia Blitz questions.

Who: every player who finished top five on an ESPN season leaderboard or won a season award since 2004, in the NFL, NBA, NHL and
MLB (about 2,600 people, from data/trivia_src.json), plus the Heisman winners below.
What: ESPN's own player records (sports.core.api.espn.com): where he was born, his college, his draft (year, round, pick, team),
height and weight, and his position; and from the season records, every top-five finish and award, by season.
Bios are fetched once and kept in data/people_src.json (a few hundred a run until everyone is in), so the set fills in by
itself and stays put; a missing field is simply not used. Nothing here is guessed: a clue is written only from a field ESPN gave.

Writes data/people.json: {"p": [people with their facts], "hl": [single-season stat lines for Higher or Lower]}, and adds
questions to the trivia bank (sports/trivia.py calls add_questions).
"""
import json, os, re, sys, time, random
from concurrent.futures import ThreadPoolExecutor
from . import sources as S
from .bios import verify, tname

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("BFS_OUT") or os.path.join(HERE, "..", "data")
PSRC = os.path.join(OUT, "people_src.json")
CORE = "https://sports.core.api.espn.com/v2/sports/"
LG = {"nfl": "football/leagues/nfl", "nba": "basketball/leagues/nba", "nhl": "hockey/leagues/nhl", "mlb": "baseball/leagues/mlb"}
LGN = {"nfl": "NFL", "nba": "NBA", "nhl": "NHL", "mlb": "MLB"}
BUDGET = float(os.environ.get("BFS_PEOPLE_SECONDS", "240"))

# Heisman Trophy winners since 2000 (checked against the Heisman Trust's list; 2025 and 2026 against news reports: Fernando
# Mendoza, December 13, 2025; Jeremiah Smith, December 12, 2026). Reggie Bush's 2005 award was vacated in 2010 and restored in 2024.
HEISMAN = [(2000, "Chris Weinke", "Florida State"), (2001, "Eric Crouch", "Nebraska"), (2002, "Carson Palmer", "USC"), (2003, "Jason White", "Oklahoma"),
           (2004, "Matt Leinart", "USC"), (2005, "Reggie Bush", "USC"), (2006, "Troy Smith", "Ohio State"), (2007, "Tim Tebow", "Florida"),
           (2008, "Sam Bradford", "Oklahoma"), (2009, "Mark Ingram", "Alabama"), (2010, "Cam Newton", "Auburn"), (2011, "Robert Griffin III", "Baylor"),
           (2012, "Johnny Manziel", "Texas A&M"), (2013, "Jameis Winston", "Florida State"), (2014, "Marcus Mariota", "Oregon"), (2015, "Derrick Henry", "Alabama"),
           (2016, "Lamar Jackson", "Louisville"), (2017, "Baker Mayfield", "Oklahoma"), (2018, "Kyler Murray", "Oklahoma"), (2019, "Joe Burrow", "LSU"),
           (2020, "DeVonta Smith", "Alabama"), (2021, "Bryce Young", "Alabama"), (2022, "Caleb Williams", "USC"), (2023, "Jayden Daniels", "LSU"),
           (2024, "Travis Hunter", "Colorado"), (2025, "Fernando Mendoza", "Indiana"), (2026, "Jeremiah Smith", "Ohio State")]
# awards worth a clue (ESPN's names), by league; weekly and monthly honors are left out
BIG_AW = re.compile(r"(most valuable|mvp|rookie of the year|defensive player|offensive player|comeback|cy young|hank aaron|silver slugger|gold glove|"
                    r"hart|vezina|norris|calder|selke|art ross|rocket richard|ted lindsay|lady byng|sixth man|most improved|reliever|clutch)", re.I)
SMALL_AW = re.compile(r"(of the (week|month)|all-star game|three-point|slam dunk|skills|rising stars|home run derby)", re.I)


def ref_name(ref, cache, key="displayName"):
    if not ref: return None
    if ref in cache: return cache[ref]
    try:
        j = S.get_json(https(ref), timeout=30, tries=2); cache[ref] = j.get(key) or j.get("name") or j.get("displayName")
    except Exception: cache[ref] = None
    return cache[ref]


def https(u): return (u or "").replace("http://", "https://")


def bio(sp, aid, refs):
    """ESPN's player record, reduced to the fields BFS uses (every one optional)"""
    j = S.get_json(f"{CORE}{LG[sp]}/athletes/{aid}?lang=en&region=us", timeout=30, tries=2)
    o = {"n": j.get("fullName") or j.get("displayName")}
    pos = j.get("position") or {}
    if pos.get("displayName"): o["pos"] = pos["displayName"]
    if pos.get("abbreviation"): o["pa"] = pos["abbreviation"]
    bp = j.get("birthPlace") or {}
    if bp.get("city"): o["born"] = ", ".join(x for x in (bp.get("city"), bp.get("state") or bp.get("country")) if x)
    if bp.get("country") and bp.get("country") not in ("USA", "United States"): o["ctry"] = bp["country"]
    if j.get("dateOfBirth"): o["dob"] = j["dateOfBirth"][:10]
    if j.get("displayHeight"): o["ht"] = j["displayHeight"]
    if j.get("displayWeight"): o["wt"] = j["displayWeight"]
    col = j.get("college") or {}
    cn = ref_name(col.get("$ref"), refs, "name") if isinstance(col, dict) and col.get("$ref") else (col.get("name") if isinstance(col, dict) else None)
    if cn: o["col"] = cn
    d = j.get("draft") or {}
    if d.get("year") and d.get("round") and d.get("selection"):
        o["dr"] = [int(d["year"]), int(d["round"]), int(d["selection"])]
        tm = ref_name((d.get("team") or {}).get("$ref"), refs)
        if tm: o["dt"] = tm
    if j.get("debutYear"): o["deb"] = int(j["debutYear"])
    ex = (j.get("experience") or {}).get("years")
    if ex is not None and j.get("active"): o["exp"] = int(ex)
    o["act"] = bool(j.get("active"))
    if j.get("jersey"): o["jer"] = str(j["jersey"])
    for k in ("bats", "throws"):
        v = (j.get(k) or {}).get("displayValue")
        if v: o[k] = v
    return o


def career(sp, aid, refs):
    """the teams he played for, season by season, from ESPN's statistics log: [[season year, team name], ...]"""
    j = S.get_json(f"{CORE}{LG[sp]}/athletes/{aid}/statisticslog?lang=en&region=us", timeout=30, tries=2)
    if not CAREER_LOGGED:
        CAREER_LOGGED.append(1); print("  statisticslog sample keys:", list(j.keys())[:8], str(j.get("entries", [])[:1])[:300], flush=True)
    out = []
    for e in j.get("entries") or []:
        m = re.search(r"/seasons/(\d{4})", (e.get("season") or {}).get("$ref", ""))
        if not m: continue
        y = int(m.group(1))
        for st in e.get("statistics") or []:
            tr = (st.get("team") or {}).get("$ref")
            if tr:
                nm_ = ref_name(tr, refs)
                if nm_ and [y, nm_] not in out: out.append([y, nm_])
    return sorted(out)


CAREER_LOGGED = []


def update(src):
    """fetch the bios still missing (newest-season people first), within the time budget"""
    P = {}
    if os.path.exists(PSRC):
        try: P = json.load(open(PSRC))
        except Exception: P = {}
    if S.OFFLINE: return P
    refs = P.setdefault("_ref", {})
    seen_recent = {}
    for key, s_ in src.get("seasons", {}).items():
        sp, y = key.split(":"); y = int(y)
        for c in s_.get("leaders", {}).values():
            for r in c.get("r", []): seen_recent[f"{sp}:{r[0]}"] = max(seen_recent.get(f"{sp}:{r[0]}", 0), y)
        for a in s_.get("awards", []):
            if a[2]: seen_recent[f"{sp}:{a[2]}"] = max(seen_recent.get(f"{sp}:{a[2]}", 0), y)
    todo = [k for k in sorted(seen_recent, key=lambda k: -seen_recent[k]) if k not in P and k.split(":")[0] in LG]
    deadline = time.time() + BUDGET; done = 0
    def one(k):
        if time.time() > deadline: return k, None
        sp, aid = k.split(":")
        try: return k, bio(sp, aid, refs)
        except Exception as e: return k, None             # not kept: tried again next run
    with ThreadPoolExecutor(8) as ex:
        for k, o in ex.map(one, todo[:1500]):
            if o is not None and o.get("n"): P[k] = o; done += 1
    print(f"  people: {done} bios fetched, {sum(1 for k in P if not k.startswith('_'))} kept, {max(0, len(todo) - done)} to go", flush=True)
    # each person's teams by season (for Guess the Player and the Daily Grid), within its own time budget
    need = [k for k in P if not k.startswith("_") and "ts" not in P[k]]
    dl2 = time.time() + float(os.environ.get("BFS_CAREER_SECONDS", "300")); got = 0
    def two(k):
        if time.time() > dl2: return k, None
        sp, aid = k.split(":")
        try: return k, career(sp, aid, refs)
        except Exception: return k, None
    with ThreadPoolExecutor(8) as ex:
        for k, ts in ex.map(two, need[:1200]):
            if ts is not None: P[k]["ts"] = ts; got += 1
    print(f"  people careers: {got} fetched, {sum(1 for k in P if not k.startswith('_') and 'ts' in P[k])} have teams by season", flush=True)
    return P


def facts(src, P):
    """each person's checkable facts: bio fields, plus season finishes and awards from ESPN's season records"""
    names = src.get("names", {})
    from .trivia import CATS, season_label, fmt, rows_of
    out = {}
    for key, s_ in src.get("seasons", {}).items():
        sp, y = key.split(":"); y = int(y); lab = season_label(sp, y)
        for cat, c in s_.get("leaders", {}).items():
            if cat not in CATS.get(sp, {}): continue
            rows = rows_of(src, sp, y, cat, c)
            for k, r in enumerate(rows[:5]):
                pid = f"{sp}:{r[0]}"
                if pid not in names: continue
                tie = any(i != k and rr[3] == r[3] for i, rr in enumerate(rows[:5]))
                out.setdefault(pid, {"lead": [], "aw": []})["lead"].append([lab, y, CATS[sp][cat], k + 1, fmt(sp, cat, r[2], r[3]), tie])
        for a in s_.get("awards", []):
            pid = f"{sp}:{a[2]}"
            if pid in names and a[0] and BIG_AW.search(a[0]) and not SMALL_AW.search(a[0]):
                out.setdefault(pid, {"lead": [], "aw": []})["aw"].append([lab, y, a[0]])
    people = []
    for pid, f in out.items():
        b = P.get(pid) or {}
        if not b or b.get("err"): continue
        n = names[pid]; sp = pid.split(":")[0]
        p = {"id": pid, "sp": sp, "n": n, **{k: v for k, v in b.items() if k not in ("n", "err")}}
        if p.get("dt") and p.get("dr"): p["dt"] = tname(p["dt"], p["dr"][0])
        p["lead"] = sorted(f["lead"], key=lambda x: (x[1], x[3])); p["aw"] = sorted(f["aw"], key=lambda x: x[1])
        ys = sorted({x[1] for x in p["lead"]} | {x[1] for x in p["aw"]})
        p["yrs"] = [ys[0], ys[-1]]
        hz = next((h for h in HEISMAN if h[1] == n and sp == "nfl" and (not b.get("col") or h[2].split()[0] in b.get("col", ""))), None)
        if hz: p["heis"] = hz[0]
        people.append(p)
    return people


def hl_items(src):
    """single-season stat lines for Higher or Lower: (player, season, stat, value), top-five finishes only"""
    names = src.get("names", {})
    from .trivia import CATS, season_label, fmt, rows_of
    sets = {}
    for key, s_ in src.get("seasons", {}).items():
        sp, y = key.split(":"); y = int(y)
        for cat, c in s_.get("leaders", {}).items():
            if cat not in CATS.get(sp, {}): continue
            for r in rows_of(src, sp, y, cat, c)[:5]:
                n = names.get(f"{sp}:{r[0]}")
                if not n or r[2] is None: continue
                sets.setdefault(f"{sp}|{cat}", {"lab": f"{LGN[sp]} · {CATS[sp][cat]} in a season", "items": []})["items"].append({"n": n, "sub": season_label(sp, y), "v": float(r[2]), "dv": fmt(sp, cat, r[2], r[3])})
    out = []
    for k, s_ in sets.items():
        it = sorted(s_["items"], key=lambda x: -x["v"])
        if len(it) >= 20: out.append({"lab": s_["lab"], "sp": k.split("|")[0], "items": it})
    return out


def ordinal(k): return f"{k}{'th' if 10 <= k % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(k % 10, 'th')}"


def add_questions(B, people):
    """varied Trivia Blitz questions from the facts: college, birthplace, draft, awards, Heisman, height"""
    by = {}
    for p in people: by.setdefault(p["sp"], []).append(p)
    rnd = random.Random(7)
    for sp, L in by.items():
        lg = LGN[sp]
        cols = [p["col"] for p in L if p.get("col")]
        born = [p["born"] for p in L if p.get("born") and p.get("bv")]; two = {p["n"] for p in L if sum(q["n"] == p["n"] for q in L) > 1}      # two men with one name: no question says which
        dteams = [p["dt"] for p in L if p.get("dt")]
        for p in L:
            if p["n"] in two: continue
            n = p["n"]; era = p["yrs"][1]; famous = len(p["lead"]) + 3 * len(p["aw"]) >= 6
            d = 1 if famous and era >= 2015 else 2 if famous or era >= 2015 else 3
            if p.get("col") and sp in ("nfl", "nba"):
                pool = [c for c in dict.fromkeys(rnd.sample(cols, min(40, len(cols)))) if c != p["col"]]
                B.add(sp, d, f"Where did {n} play college {'football' if sp == 'nfl' else 'basketball'}?", p["col"], pool,
                      f"{n} played at {p['col']}. Source: ESPN's player record.", era, f"col:{p['id']}")
            if p.get("born") and p.get("bv") and (famous or sp in ("nhl", "mlb")):
                pool = [b for b in dict.fromkeys(rnd.sample(born, min(40, len(born)))) if b != p["born"] and b.split(", ")[-1] != p["born"].split(", ")[-1] or rnd.random() < .3]
                B.add(sp, min(3, d + 1), f"Where was {n} born?", p["born"], pool, f"{n} was born in {p['born']}. Source: ESPN's player record.", era, f"born:{p['id']}")
            if p.get("dr") and p.get("dt") and p["dr"][2] <= 64:
                y, r, k = p["dr"]
                pool = [t for t in dict.fromkeys(rnd.sample(dteams, min(40, len(dteams)))) if t != p["dt"]]
                B.add(sp, d, f"Which team drafted {n} in {y}?", p["dt"], pool, f"The {p['dt']} took {n} in round {r}, pick {k}, in {y}. Source: ESPN's player record.", era, f"drft:{p['id']}")
                if r == 1:
                    alts = sorted({max(1, k + j) for j in (-6, -3, 3, 6, 9)} - {k})
                    B.add(sp, 3, f"{n} was a first-round pick in {y}. Which pick?", f"No. {k}", [f"No. {a}" for a in alts], f"{n} went No. {k} overall in the {y} {lg} draft. Source: ESPN's player record.", era, f"pick:{p['id']}")
            for lab, y, aw in p["aw"]:
                if re.search(r"rookie of the year", aw, re.I) and (p.get("col") if sp in ("nfl", "nba") else p.get("born") and p.get("bv")):
                    pool = [c for c in dict.fromkeys(rnd.sample(cols, min(40, len(cols)))) if c != p.get("col")]
                    B.add(sp, 3, f"The {lab} {aw} winner, {n}, went to which college?" if sp in ("nfl", "nba") else f"Where was the {lab} {aw}, {n}, born?",
                          p["col"] if sp in ("nfl", "nba") else p.get("born"), pool if sp in ("nfl", "nba") else [b for b in born if b != p.get("born")][:40],
                          f"{n}: {aw} for {lab}." + (f" College: {p['col']}." if sp in ("nfl", "nba") else f" Born in {p.get('born')}."), y, f"roycol:{p['id']}:{y}")
    # Heisman winners (the checked list above)
    H = HEISMAN
    for i, (y, n, school) in enumerate(H):
        others = [h[1] for h in sorted(H, key=lambda h: abs(h[0] - y)) if h[1] != n]
        B.add("college", 2 if y >= 2010 else 3, f"Who won the Heisman Trophy in {y}?", n, others, f"{n} ({school}) won the {y} Heisman. Source: the Heisman Trust.", y, f"heis:{y}")
        sch = [h[2] for h in sorted(H, key=lambda h: abs(h[0] - y)) if h[2] != school]
        B.add("college", 2 if y >= 2015 else 3, f"Which school did {y} Heisman winner {n} play for?", school, sch, f"{n} won it at {school} in {y}. Source: the Heisman Trust.", y, f"heiss:{y}")


def fits(pp):
    """False when the bio cannot be this player's (ESPN sometimes joins two people with the same name): every season must
    fall between ages 17 and 50"""
    if not pp.get("dob") or not pp.get("ts"): return True
    b0 = int(pp["dob"][:4])
    return all(17 <= y - b0 <= 50 for y, _ in pp["ts"])


def build(src):
    """bios, people and Higher or Lower sets: writes data/people.json and returns the people (for the trivia bank)"""
    P = verify(update(src))
    os.makedirs(OUT, exist_ok=True)
    json.dump(P, open(PSRC, "w"), separators=(",", ":"), ensure_ascii=False)
    people = [pp for pp in facts(src, P) if fits(pp)]
    out = {"v": 1, "made": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "p": people, "hl": hl_items(src), "heis": HEISMAN}
    json.dump(out, open(os.path.join(OUT, "people.json"), "w"), separators=(",", ":"), ensure_ascii=False)
    print(f"  people.json: {len(people)} people, {len(out['hl'])} Higher-or-Lower sets", flush=True)
    try: build_games(src, P, people)
    except Exception as e:
        import traceback; traceback.print_exc(); print(f"  pgames: {e}", flush=True)
    return people


# ================================================================================================ the player games' data
# data/pgames.json: everything Guess the Player (current / all-time / daily-year) and the Daily Grid need, per league.
POSG = {"nfl": {"QB": "QB", "RB": "RB", "FB": "RB", "WR": "WR", "TE": "TE", "OT": "OL", "G": "OL", "C": "OL", "OL": "OL", "DE": "DL", "DT": "DL", "LB": "LB",
                "CB": "DB", "S": "DB", "DB": "DB", "PK": "K", "P": "K", "LS": "K"},
        "nba": {"PG": "G", "SG": "G", "G": "G", "SF": "F", "PF": "F", "F": "F", "C": "C"},
        "nhl": {"C": "F", "LW": "F", "RW": "F", "F": "F", "D": "D", "G": "G"},
        "mlb": {"SP": "P", "RP": "P", "P": "P", "C": "C", "1B": "IF", "2B": "IF", "3B": "IF", "SS": "IF", "IF": "IF", "LF": "OF", "CF": "OF", "RF": "OF", "OF": "OF", "DH": "DH"}}
POS_LONG = {"Quarterback": "QB", "Running Back": "RB", "Wide Receiver": "WR", "Tight End": "TE", "Linebacker": "LB", "Cornerback": "CB", "Safety": "S",
            "Defensive End": "DE", "Defensive Tackle": "DT", "Place Kicker": "PK", "Punter": "P", "Guard": "G", "Center": "C", "Forward": "F",
            "Point Guard": "PG", "Shooting Guard": "SG", "Small Forward": "SF", "Power Forward": "PF", "Left Wing": "LW", "Right Wing": "RW",
            "Defenseman": "D", "Goalie": "G", "Starting Pitcher": "SP", "Relief Pitcher": "RP", "Pitcher": "P", "Catcher": "C", "First Baseman": "1B",
            "Second Baseman": "2B", "Third Baseman": "3B", "Shortstop": "SS", "Left Fielder": "LF", "Center Fielder": "CF", "Right Fielder": "RF",
            "Outfielder": "OF", "Designated Hitter": "DH", "Offensive Tackle": "OT", "Fullback": "FB", "Defensive Back": "DB", "Long Snapper": "LS"}


def franchise(sp, name, teams):
    """a team name from any season -> today's team abbreviation (by nickname, so the Oakland Raiders are the Raiders and the
    Washington Redskins are Washington). None if the franchise no longer exists under any name we know."""
    if not name: return None
    alias = {"Redskins": "Commanders", "Football Team": "Commanders", "Indians": "Guardians", "SuperSonics": "Thunder", "Bobcats": "Hornets",
             "Coyotes": "Mammoth", "Thrashers": "Jets", "Devil Rays": "Rays", "Expos": "Nationals", "Athletics": "Athletics", "Hornets": None,
             "Oilers": "Titans" if sp == "nfl" else "Oilers", "Bullets": "Wizards", "Whalers": "Hurricanes", "Nordiques": "Avalanche",
             "North Stars": "Stars", "Club": "Mammoth", "Anaheim": "Angels" if sp == "mlb" else "Ducks", "Ducks": "Ducks"}
    nick = name.split()[-1] if not name.endswith(("Football Team", "Red Sox", "White Sox", "Blue Jays", "Maple Leafs", "Red Wings", "Blue Jackets", "Golden Knights", "Trail Blazers", "Devil Rays", "North Stars")) else " ".join(name.split()[-2:])
    for ab, t in teams.items():
        if t["n"] == name: return ab
    if nick in alias and alias[nick]: nick = alias[nick]
    if sp == "nba" and name == "New Orleans Hornets": nick = "Pelicans"
    if sp == "nba" and name == "Charlotte Hornets": nick = "Hornets"
    if sp == "nhl" and "Coyotes" in name: nick = "Mammoth"
    for ab, t in teams.items():
        if t["n"].endswith(nick) or t.get("s") == nick: return ab
    return None


def build_games(src, P, people):
    try: R = json.load(open(os.path.join(OUT, "rosters.json")))["sports"]
    except Exception: return
    from .trivia import season_label
    out = {"v": 1, "made": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    for sp in ("nfl", "nba", "nhl", "mlb"):
        if sp not in R: continue
        teams = R[sp]["teams"]
        from .rosters import ALIGN          # today's alignment, even when the rosters file is from yesterday
        al = ALIGN.get(sp, {})
        T = {ab: [t["n"], t.get("s"), t.get("conf") or al.get(ab, (None, None))[0], t.get("div") or al.get(ab, (None, None))[1], t.get("logo")] for ab, t in teams.items()}
        # current players: everyone on a roster can be guessed; the answers are the ones people know (fantasy-relevant)
        known = set()
        try:
            if sp == "nfl":
                B = json.load(open("bet_inputs.json")); known = {p["n"] for p in B["players"] if (p.get("proj") or 0) >= 6 or (p.get("fpg") or 0) >= 7}
            else:
                F = json.load(open(os.path.join(OUT, f"{sp}_fantasy.json"))); known = {p["n"] for p in F["players"] if (p.get("rk_c") or 9999) <= 260 or (p.get("own") or 0) >= 30}
        except Exception: pass
        cur = []
        for p in R[sp]["players"]:
            if not p.get("pos") or p["tm"] not in T: continue
            cur.append([p["n"], p["tm"], p["pos"], p.get("age"), p.get("jer"), 1 if p["n"] in known else 0, p.get("id")])
        # all time: every season of every player in the set (team that season, position, age that season), answers are seasons
        # with a top-five finish or an award
        seasons = []; TN = {}; bad = set()
        for pp in people:
            if pp["sp"] != sp or not pp.get("ts"): continue
            pos = POS_LONG.get(pp.get("pos", ""), pp.get("pa") or "")
            notable = {x[1] for x in pp.get("lead", [])} | {x[1] for x in pp.get("aw", [])}
            by = {}
            for y, tn in pp["ts"]: by.setdefault(y, []).append(tn)
            if pp.get("dob"):
                b0 = int(pp["dob"][:4])
                if any(not 17 <= y - b0 <= 50 for y in by): print(f"  pgames {sp}: skipped {pp['n']} (birth year {b0} does not fit seasons {min(by)}-{max(by)})", flush=True); bad.add(pp["n"]); continue
            for y, tns in by.items():
                tn = tns[-1]; ab = franchise(sp, tn, teams)
                if not ab: continue
                age = None
                if pp.get("dob"):
                    # age on the day the season ended for NBA/NHL (labelled by end year) or on July 1 of the season year (NFL/MLB)
                    by_, bm, bd = map(int, pp["dob"].split("-")); ref = (y, 2, 1) if sp in ("nba", "nhl") else (y, 9, 1)
                    age = ref[0] - by_ - (1 if (ref[1], ref[2]) < (bm, bd) else 0)
                if tn not in TN: TN[tn] = len(TN)
                seasons.append([pp["n"], y, TN[tn], ab, pos, age, 1 if y in notable else 0, 1 if len(tns) > 1 else 0])
        # the Daily Grid: what each player has done (teams by franchise, awards, league leads, college, draft, birthplace)
        grid = []
        for pp in people:
            if pp["sp"] != sp or not pp.get("ts") or pp["n"] in bad: continue
            tabs = sorted({franchise(sp, tn, teams) for _, tn in pp["ts"]} - {None})
            g = {"n": pp["n"], "t": tabs, "f": round(1 + 2 * len(pp.get("aw", [])) + len(pp.get("lead", [])) + len(pp["ts"]) / 4, 1)}
            aw = sorted({a[2] for a in pp.get("aw", []) if BIG_AW.search(a[2]) and not re.search(r"finals|conference|all-star|week|month", a[2], re.I)})
            if aw: g["aw"] = aw
            led = sorted({x[2] for x in pp.get("lead", []) if x[3] == 1 and not x[5]})
            if led: g["led"] = led
            t5 = sorted({x[2] for x in pp.get("lead", [])})
            if t5: g["t5"] = t5
            if pp.get("col") and sp in ("nfl", "nba"): g["col"] = pp["col"]
            if pp.get("dr"): g["dr"] = pp["dr"]
            if pp.get("ctry"): g["ctry"] = pp["ctry"]
            if pp.get("heis"): g["heis"] = pp["heis"]
            if pp.get("pos"): g["pos"] = POSG.get(sp, {}).get(POS_LONG.get(pp["pos"], pp.get("pa") or ""), "")
            grid.append(g)
        one = {"v": 1, "made": out["made"], "sp": sp, "teams": T, "posg": POSG.get(sp, {}), "tn": list(TN), "cur": cur, "all": seasons, "grid": grid,
               "lab": {y: season_label(sp, y) for y in sorted({x[1] for x in seasons})}}
        json.dump(one, open(os.path.join(OUT, f"pg_{sp}.json"), "w"), separators=(",", ":"), ensure_ascii=False)
        print(f"  pgames {sp}: {len(cur)} current ({sum(1 for c in cur if c[5])} answers), {len(seasons)} seasons, {len(grid)} grid players", flush=True)
