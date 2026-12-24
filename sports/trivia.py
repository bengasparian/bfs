"""BFS trivia: a large bank of historical questions (data/trivia.json) for Trivia Blitz.

Two sources, both checked:
  1. Champions, finals and final MVPs since 1980 (World Cups since 1930), from sports/trivia_facts.py, every line of which was
     checked against the Wikipedia list for that event and the latest seasons against news reports.
  2. Season stat leaders and season awards from ESPN's own season records (sports.core.api.espn.com): for every finished season
     since 2004 in the NFL, NBA, NHL and MLB, the top five on each leaderboard and each award's winner. These never change once a
     season is over, so they are fetched once and kept in data/trivia_src.json; each run fills in what is missing (a few minutes'
     worth at most), so the bank grows by itself and picks up each new season when it ends.

Every question has exactly one right answer: options are distinct, a tie for a stat lead is skipped, and a "which year"
question is only asked when the pairing happened once. Each question has a stable id so the page can avoid repeats.
"""
import json, os, random, re, sys, time, hashlib, datetime as dt
from concurrent.futures import ThreadPoolExecutor
from . import sources as S
from . import trivia_facts as F

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("BFS_OUT") or os.path.join(HERE, "..", "data")
SRC = os.path.join(OUT, "trivia_src.json")
CORE = "https://sports.core.api.espn.com/v2/sports/"
LG = {"nfl": "football/leagues/nfl", "nba": "basketball/leagues/nba", "nhl": "hockey/leagues/nhl", "mlb": "baseball/leagues/mlb"}
NAME = {"nfl": "NFL", "nba": "NBA", "nhl": "NHL", "mlb": "MLB"}
FIRST = 2004
BUDGET = float(os.environ.get("BFS_TRIVIA_SECONDS", "300"))      # seconds of fetching per run

def season_label(sp, y):
    """ESPN numbers NBA and NHL seasons by the year they end"""
    return f"{y-1}-{str(y)[2:]}" if sp in ("nba", "nhl") else str(y)

def last_done(sp, today=None):
    """the last season that is completely over (regular season and playoffs)"""
    t = today or dt.date.today()
    if sp == "nfl": return t.year - 1 if t.month >= 3 else t.year - 2           # a season that starts in September ends in February
    if sp in ("nba", "nhl"): return t.year if t.month >= 7 else t.year - 1       # finals end in June
    return t.year if t.month >= 11 else t.year - 1                               # MLB: the World Series ends by early November

def ref_id(ref):
    m = re.search(r"/(athletes|teams)/(\d+)", ref or ""); return m.group(2) if m else None

def https(u): return (u or "").replace("http://", "https://")

# ------------------------------------------------------------------ fetching ESPN's season records (once per season)
def fetch_season(sp, y, names, teams, deadline):
    base = f"{CORE}{LG[sp]}/seasons/{y}"
    out = {"leaders": {}, "awards": []}
    js = S.get_json(f"{base}/types/2/leaders?limit=5", timeout=40)
    need_a, need_t = set(), set()
    for c in js.get("categories", []):
        rows = []
        for l in (c.get("leaders") or [])[:5]:
            a, t = ref_id((l.get("athlete") or {}).get("$ref")), ref_id((l.get("team") or {}).get("$ref"))
            if not a: continue
            rows.append([a, t, l.get("value"), l.get("displayValue")]); need_a.add(a)
            if t: need_t.add(t)
        if rows: out["leaders"][c.get("name")] = {"d": c.get("displayName"), "ab": c.get("abbreviation"), "r": rows}
    try:
        aw = S.get_json(f"{base}/awards?limit=50", timeout=40)
        for it in aw.get("items", []):
            if time.time() > deadline: raise TimeoutError
            a = S.get_json(https(it["$ref"]), timeout=40)
            for w in a.get("winners") or []:
                ai, ti = ref_id((w.get("athlete") or {}).get("$ref")), ref_id((w.get("team") or {}).get("$ref"))
                if ai:
                    out["awards"].append([a.get("name"), a.get("description"), ai, ti]); need_a.add(ai)
                    if ti: need_t.add(ti)
    except TimeoutError: raise
    except Exception as e: print(f"  {sp} {y} awards: {e}", file=sys.stderr)
    def nm(a):
        k = f"{sp}:{a}"
        if k in names: return
        d = S.get_json(f"{CORE}{LG[sp]}/athletes/{a}", timeout=30); names[k] = d.get("displayName") or d.get("fullName")
    def tm(t):
        k = f"{sp}:{y}:{t}"
        if k in teams: return
        d = S.get_json(f"{base}/teams/{t}", timeout=30); teams[k] = d.get("displayName")
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda a: _safe(nm, a), sorted(need_a))); list(ex.map(lambda t: _safe(tm, t), sorted(need_t)))
    return out

def _safe(f, x):
    try: f(x)
    except Exception as e: print(f"  lookup {x}: {e}", file=sys.stderr)

def update_src():
    src = {"seasons": {}, "names": {}, "teams": {}}
    if os.path.exists(SRC):
        try: src = json.load(open(SRC))
        except Exception: pass
    if S.OFFLINE: return src
    deadline = time.time() + BUDGET
    todo = [(sp, y) for y in range(FIRST, 2100) for sp in LG if y <= last_done(sp) and f"{sp}:{y}" not in src["seasons"]
            and not (sp == "nhl" and y == 2005)]                                      # 2004-05: no NHL season (lockout)
    todo.sort(key=lambda t: -t[1])                                                     # newest first
    for sp, y in todo:
        if time.time() > deadline: break
        try:
            src["seasons"][f"{sp}:{y}"] = fetch_season(sp, y, src["names"], src["teams"], deadline); print(f"  trivia source: {sp} {y}")
        except Exception as e: print(f"  {sp} {y}: {e}", file=sys.stderr)
    nba_boards(src, deadline)
    return src

QUAL = ("pointsPerGame", "assistsPerGame", "reboundsPerGame", "stealsPerGame", "blocksPerGame", "3PointsMadePerGame", "fieldGoalPercentage", "FreeThrowPct")
def nba_boards(src, deadline=1e18):
    """ESPN's NBA averages have no minimum (Joel Embiid "led" 2023-24 with 39 games), so these boards are counted from the box scores with the league's own"""
    from .qualified import boards
    q = src.setdefault("nbaq", {})
    for y in sorted({int(k[4:]) for k in src["seasons"] if k.startswith("nba:")} - {int(k) for k in q}, reverse=True):
        if time.time() > deadline: break
        try: b = boards("nba", y, missing=12, n=8)
        except Exception as e: print(f"  nba boards {y}: {e}", file=sys.stderr); continue
        o = {}
        for k in QUAL:
            E = {r[0]: float(r[2]) for r in src["seasons"][f"nba:{y}"]["leaders"].get(k, {}).get("r", []) if r[2] is not None}      # ESPN's own average for the same man, where it lists him
            L = sorted(([r[0], r[1], round(E.get(r[0], r[5]), 4), r[4], r[0] in E] for r in b.get(k, [])), key=lambda r: -r[2])[:5]
            if len(L) > 1 and not L[0][4] and L[0][2] - L[1][2] < .15: L = []                                                       # too close to call from a file that may lack a game
            for r in L: src["names"].setdefault(f"nba:{r[0]}", r[3])
            o[k] = [[r[0], r[1], r[2], f"{r[2]:.1f}"] for r in L]
        q[str(y)] = o

def rows_of(src, sp, y, cat, c):
    """a season's leaderboard: ESPN's, or for the NBA's averages the one with the league's minimum"""
    return (src.get("nbaq", {}).get(str(y), {}).get(cat) or []) if sp == "nba" and cat in QUAL else c.get("r") or []

# ------------------------------------------------------------------ building questions
def words(disp):
    """'Points Per Game' -> 'points per game', keeping acronyms (ERA, WHIP) as they are"""
    return " ".join(w if (w.isupper() and len(w) > 1) else w.lower() for w in disp.split())
# only leaderboards that rank qualified players, and that people follow (the NBA's averages come from nba_boards above; unqualified boards like player
# efficiency rating and opponent average put fringe players on top, and MLB's display value is a whole stat line, not the number)
CATS = {"nba": {"pointsPerGame": "points per game", "assistsPerGame": "assists per game", "reboundsPerGame": "rebounds per game", "stealsPerGame": "steals per game",
                "blocksPerGame": "blocks per game", "fieldGoalPercentage": "field goal percentage", "FreeThrowPct": "free throw percentage",
                "3PointsMadePerGame": "3-pointers made per game", "points": "total points"},
        "nfl": {"passingYards": "passing yards", "rushingYards": "rushing yards", "receivingYards": "receiving yards", "totalTackles": "total tackles", "sacks": "sacks",
                "interceptions": "interceptions", "passingTouchdowns": "passing touchdowns", "rushingTouchdowns": "rushing touchdowns", "receptions": "receptions",
                "receivingTouchdowns": "receiving touchdowns", "totalTouchdowns": "total touchdowns", "passesDefended": "passes defended", "totalPoints": "total points scored"},
        "nhl": {"goals": "goals", "assists": "assists", "points": "points", "plusMinus": "plus/minus", "penaltyMinutes": "penalty minutes", "wins": "goalie wins",
                "shutouts": "shutouts", "avgGoalsAgainst": "goals-against average", "savePct": "save percentage"},
        "mlb": {"avg": "batting average", "homeRuns": "home runs", "RBIs": "RBIs", "runs": "runs scored", "OPS": "OPS", "onBasePct": "on-base percentage",
                "slugAvg": "slugging percentage", "ERA": "ERA", "wins": "pitching wins", "strikeouts": "strikeouts (pitching)", "saves": "saves", "WHIP": "WHIP",
                "stolenBases": "stolen bases", "hits": "hits", "holds": "holds"}}
def fmt(sp, cat, v, dv):
    """the number itself, written the way the sport writes it"""
    if v is None: return dv
    if sp == "mlb":
        if cat in ("avg", "onBasePct", "slugAvg", "OPS"): return f"{v:.3f}".replace("0.", ".", 1) if v < 1 else f"{v:.3f}"
        if cat in ("ERA", "WHIP"): return f"{v:.2f}"
        return f"{int(round(v)):,}"
    if sp == "nba" and cat in ("fieldGoalPercentage", "FreeThrowPct"): return f"{v:.1f}%"
    if sp == "nba" and cat in QUAL: return f"{v:.1f}"
    if sp == "nhl" and cat == "savePct": return f"{v:.3f}".replace("0.", ".", 1)
    if sp == "nhl" and cat == "avgGoalsAgainst": return f"{v:.2f}"
    if float(v).is_integer(): return f"{int(v):,}"
    return f"{v:.1f}"
LG_AW = {"nfl": "NFL", "nba": "NBA", "nhl": "NHL", "mlb": "MLB"}
LEAD = {"nfl": "the NFL", "nba": "the NBA", "nhl": "the NHL", "mlb": "the majors"}

def qid(*parts): return hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest()[:10]

class Bank:
    def __init__(s): s.Q = []; s.seen = set()
    def add(s, sp, d, q, right, wrong, x, era, key):
        opts = [right] + [w for w in dict.fromkeys(wrong) if w and w != right][:3]
        if len(opts) < 4 or len(set(o.lower() for o in opts)) < 4: return
        q, x, right = (re.sub(r"\s+", " ", t).strip() for t in (q, x, right)); opts = [re.sub(r"\s+", " ", o).strip() for o in opts]
        i = qid(sp, key)
        if i in s.seen: return
        s.seen.add(i); rnd = random.Random(i); rnd.shuffle(opts)
        s.Q.append({"id": i, "sp": sp, "t": key.split(":")[0], "d": d, "q": q, "o": opts, "a": opts.index(right), "x": x, "era": era})

def near(rows, i, col, k=10):
    """the values of `col` in the rows nearest to row i, nearest first"""
    idx = sorted(range(len(rows)), key=lambda j: (abs(j - i), j))
    return [rows[j][col] for j in idx if j != i][:k * 2]

def the(t, sp):
    """"the Boston Celtics", but "Washington", "Duke", "Real Madrid\""""
    return t if sp in ("soccer", "college") or t == "Washington" else f"the {t}"

def champs(B):
    def finals(sp, rows, event, ev_of, yl, mvp_name, mvp_q=None):
        five = len(rows[0]) == 5                       # Super Bowl rows carry the Roman numeral
        wc_, lc_ = (2, 3) if five else (1, 2)
        for i, r in enumerate(rows):
            y, w, l, mvp = int(r[0]), r[wc_], r[lc_], r[-1]
            ev = ev_of(r); d = 1 if y >= 2015 else 2 if y >= 1995 else 3
            nick = lambda t: t.split()[-1]                  # (the Oakland and the Las Vegas Raiders are one team: never offer it against itself)
            others = [t for t in near(rows, i, wc_) + near(rows, i, lc_) if nick(t) not in (nick(w), nick(l))]
            x = f"{w} beat {l}{f'; {mvp} was the {mvp_name}' if mvp and mvp_name else ''}."
            B.add(sp, d, f"Who won {ev}?", w, [l] + others, x, y, f"win:{ev}")
            B.add(sp, min(3, d + 1), f"Who did {the(w, sp)} beat in {ev}?", l, [t for t in others if t != w], x, y, f"lose:{ev}")
            if mvp:
                pool = [m for m in near(rows, i, len(r) - 1) if m and m != mvp]
                B.add(sp, min(3, d + 1), mvp_q(r) if mvp_q else f"Who was the {mvp_name} of {ev}?", mvp, pool, x, y, f"mvp:{ev}")
            # which year: only when this winner beat this opponent once in the list
            if sum(1 for q in rows if q[wc_] == w and q[lc_] == l) == 1:
                yrs = [str(int(q[0])) for q in rows if abs(int(q[0]) - y) <= 6 and int(q[0]) != y]
                random.Random(f"{sp}{y}").shuffle(yrs)
                B.add(sp, 3 if y < 2010 else 2, f"In which {yl} did {the(w, sp)} beat {the(l, sp)} for the {event}?", str(y), yrs, x, y, f"year:{ev}")
    sb = F.table(F.SB)
    finals("nfl", sb, "Super Bowl", lambda r: f"Super Bowl {r[1]} (the {r[0]} season)", "season", "Super Bowl MVP", lambda r: f"Who was the MVP of Super Bowl {r[1]} (the {r[0]} season)?")
    nba = F.table(F.NBA); finals("nba", nba, "NBA title", lambda r: f"the {r[0]} NBA Finals", "year", "Finals MVP", lambda r: f"Who was the Finals MVP in {r[0]}?")
    ws = F.table(F.WS); finals("mlb", ws, "World Series", lambda r: f"the {r[0]} World Series", "year", "World Series MVP", lambda r: f"Who was the World Series MVP in {r[0]}?")
    sc = F.table(F.SC); finals("nhl", sc, "Stanley Cup", lambda r: f"the {r[0]} Stanley Cup Final", "year", "Conn Smythe Trophy winner (playoff MVP)", lambda r: f"Who won the Conn Smythe Trophy as playoff MVP in {r[0]}?")
    ucl = [r + [""] for r in F.table(F.UCL)]; finals("soccer", ucl, "Champions League title", lambda r: f"the {r[0]} Champions League final", "year", "")
    nc = [r + [""] for r in F.table(F.NCAAM)]; finals("college", nc, "national title", lambda r: f"the {r[0]} NCAA men's basketball championship", "year", "")
    cf = [r + [""] for r in F.table(F.CFB)]; finals("college", cf, "college football national title", lambda r: f"the national championship game for the {r[0]} college football season", "season", "")
    wc = F.table(F.WC)
    for i, (y, w, l, host) in enumerate(wc):
        y = int(y); ev = f"the {y} World Cup"; others = [t for t in near(wc, i, 1) + near(wc, i, 2) if t not in (w, l)]
        x = f"{w} beat {l} in the final{'' if y != 1950 else ' (1950 was decided by a final round; the deciding match was Uruguay 2, Brazil 1)'}. Hosts: {host}."
        B.add("soccer", 1 if y >= 2010 else 2 if y >= 1982 else 3, f"Who won {ev}?", w, [l] + others, x, y, f"wc:{y}")
        if y != 1950: B.add("soccer", 2 if y >= 1998 else 3, f"Who lost the {y} World Cup final to {w}?", l, others + [t for t in near(wc, i, 2) if t != w], x, y, f"wcl:{y}")
        hosts = [h for h in near(wc, i, 3) if h != host]
        B.add("soccer", 2 if y >= 1994 else 3, f"Where was {ev} played?", host, hosts + ["Spain", "Germany", "Italy", "France", "Mexico"], x, y, f"wch:{y}")
        n = sum(1 for q in wc if q[1] == w and int(q[0]) <= y)
        if n >= 2: B.add("soccer", 3, f"Winning {ev} gave {w} how many World Cup titles?", str(n), [str(n + k) for k in (-1, 1, 2, 3) if n + k >= 1], x + f" That made {n}.", y, f"wcn:{y}")
    epl = F.table(F.EPL); clubs = ["Arsenal", "Chelsea", "Liverpool", "Manchester City", "Manchester United", "Tottenham Hotspur", "Newcastle United", "Leicester City", "Blackburn Rovers", "Aston Villa"]
    for i, (y, w) in enumerate(epl):
        y = int(y); lab = f"{y-1}-{str(y)[2:]}"; pool = [c for c in clubs if c != w]; random.Random(y).shuffle(pool)
        B.add("soccer", 1 if y >= 2016 else 2 if y >= 2000 else 3, f"Who won the Premier League in {lab}?", w, pool, f"{w} were champions of England in {lab}.", y, f"epl:{y}")
    # how many titles in an era (exact counts from the lists above)
    for sp, rows, what, wcol, lo in [("nfl", sb, "Super Bowls", 2, 1980), ("nba", nba, "NBA titles", 1, 1980), ("mlb", ws, "World Series titles", 1, 1980), ("nhl", sc, "Stanley Cups", 1, 1980)]:
        hi = max(int(r[0]) for r in rows); tally = {}
        for r in rows: tally[r[wcol]] = tally.get(r[wcol], 0) + 1
        span = f"from {lo} through {hi}" if sp != "nfl" else f"from the {lo} season through the {hi} season"
        for t, n in tally.items():
            if n < 2: continue
            B.add(sp, 3 if n < 4 else 2, f"How many {what} did {the(t, sp)} win {span}?", str(n), [str(n + k) for k in (-2, -1, 1, 2) if n + k >= 1], f"{t}: {n} ({', '.join(r[0] for r in rows if r[wcol] == t)}).", hi, f"count:{sp}:{t}:{hi}")

def leaders(B, src):
    names, teams = src.get("names", {}), src.get("teams", {})
    by_cat = {}
    for key, S_ in src.get("seasons", {}).items():
        sp, y = key.split(":"); y = int(y); lab = season_label(sp, y)
        for cat, c in S_.get("leaders", {}).items():
            rows = rows_of(src, sp, y, cat, c)
            if len(rows) < 4: continue
            if cat not in CATS.get(sp, {}): continue
            nm = [names.get(f"{sp}:{r[0]}") for r in rows]
            if not all(nm) or len(set(nm)) < len(nm): continue
            v0, v1 = rows[0][2], rows[1][2]
            if v0 is None or v1 is None: continue
            f0, f1_ = fmt(sp, cat, v0, rows[0][3]), fmt(sp, cat, v1, rows[1][3])
            if f0 == f1_: continue                                                     # a tie as written: skip
            disp = CATS[sp][cat]; dl = disp
            tm = teams.get(f"{sp}:{y}:{rows[0][1]}") or ""
            # (no team names: ESPN's leaderboard links a player to his latest team, not the one he played for that season)
            x = f"{nm[0]} led with {f0}; {nm[1]} was next with {f1_}. Source: {"the box scores, players with enough games" if sp == "nba" and cat in QUAL else f"ESPN's {lab} season leaderboard"}."
            d = 2 if y >= 2015 else 3
            if y >= 2018 and cat in ("passingYards", "rushingYards", "receivingYards", "goals", "homeRuns", "points", "pointsPerGame"): d = 1
            B.add(sp, d, f"Who led {LEAD[sp]} in {dl} in {lab}?", nm[0], nm[1:], x, y, f"lead:{sp}:{y}:{cat}")
            by_cat.setdefault((sp, cat, disp), []).append((y, nm[0], f0, tm))
            try:
                val = float(rows[0][2])
                if float(val).is_integer() and val >= 20 and not (sp == "nba" and cat in QUAL) and not (sp == "mlb" and cat in ("avg", "onBasePct", "slugAvg", "OPS", "ERA", "WHIP")):
                    v = int(round(val)); alt = sorted({int(round(v * f)) for f in (0.9, 0.95, 1.05, 1.1)} - {v})
                    B.add(sp, 3, f"{nm[0]} led {LEAD[sp]} in {dl} in {lab}. How many?", f"{v:,}", [f"{a:,}" for a in alt], x, y, f"val:{sp}:{y}:{cat}")
            except Exception: pass
    for (sp, cat, disp), L in by_cat.items():
        dl = disp
        for y, n, v, tm in L:
            if sum(1 for q in L if q[1] == n) != 1: continue
            yrs = [season_label(sp, q[0]) for q in L if q[1] != n and abs(q[0] - y) <= 5]
            random.Random(f"{sp}{cat}{y}").shuffle(yrs)
            B.add(sp, 3, f"In which season did {n} lead {LEAD[sp]} in {dl} ({v})?", season_label(sp, y), yrs, f"{n} led with {v} in {season_label(sp, y)}. Source: {'the box scores, players with enough games' if sp == 'nba' and cat in QUAL else "ESPN's season leaderboard"}.", y, f"leadyr:{sp}:{cat}:{y}")
    aw = {}
    for key, S_ in src.get("seasons", {}).items():
        sp, y = key.split(":"); y = int(y)
        for a in S_.get("awards", []):
            n = names.get(f"{sp}:{a[2]}")
            if n and a[0] and not re.search(r"finals mvp|super bowl mvp|world series mvp|conn smythe", a[0], re.I):   # those come from the checked lists
                aw.setdefault((sp, a[0]), []).append((y, n, "", a[0]))
    for (sp, award), L in aw.items():
        L.sort(); per = {}
        for y, n, tm, desc in L: per.setdefault(y, []).append(n)
        for y, n, tm, desc in L:
            if len(per[y]) != 1: continue                                             # shared awards: skip
            pool = [q[1] for q in sorted(L, key=lambda q: abs(q[0] - y)) if q[1] != n]
            lab = season_label(sp, y)
            aw_ = f"the {award}" if award.upper().startswith(LG_AW[sp]) else (f"Major League Baseball's {award}" if sp == "mlb" else f"the {LG_AW[sp]}'s {award}")
            B.add(sp, 2 if y >= 2015 else 3, f"Who won {aw_} for the {lab} season?", n, pool, f"{n} won {aw_} for {lab}. Source: ESPN's season awards.", y, f"aw:{sp}:{award}:{y}")

def build():
    B = Bank(); champs(B)
    src = update_src()
    try: leaders(B, src)
    except Exception as e: print(f"  trivia leaders: {e}", file=sys.stderr)
    os.makedirs(OUT, exist_ok=True)
    # all-time player facts (birthplace, college, draft, awards, the Heisman): Guess the Player, Higher or Lower, more questions
    try:
        from . import trivia_people as TP
        TP.add_questions(B, TP.build(src))
    except Exception as e:
        import traceback; traceback.print_exc(); print(f"  trivia people: {e}", file=sys.stderr)
    if src.get("seasons"): json.dump(src, open(SRC, "w"), separators=(",", ":"), ensure_ascii=False)
    out = {"v": 1, "made": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "n": len(B.Q), "q": B.Q}
    json.dump(out, open(os.path.join(OUT, "trivia.json"), "w"), separators=(",", ":"), ensure_ascii=False)
    from collections import Counter
    print(f"  trivia: {len(B.Q)} questions", dict(Counter(q["sp"] for q in B.Q)), dict(Counter(q["d"] for q in B.Q)))
    return out

if __name__ == "__main__":
    build()
